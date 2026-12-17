'use strict'
// Standard MIDI files. No network, native addons, audio assets or DAW required.
const { PPQ, meterInfo, floorIndex, compileScore } = require('../dist/score.js')
const { TUNING } = require('../dist/chords.js')
const kits = [36,38,42,46,39]
function integer(n, size) {
  const out = Buffer.alloc(size)
  out.writeUIntBE(n,0,size)
  return out
}
function vlq(value) {
  if (!Number.isInteger(value) || value < 0 || value > 0xfffffff) throw Error('MIDI 时间超出范围')
  const bytes = [value & 127]
  while ((value >>>= 7)) bytes.unshift(128 | (value & 127))
  return Buffer.from(bytes)
}
function chunk(id, bytes) { return Buffer.concat([Buffer.from(id), integer(bytes.length,4),bytes]) }
function meta(kind, bytes) {
  const body = Buffer.from(bytes)
  return Buffer.concat([Buffer.from([255,kind]),vlq(body.length),body])
}
function buildTrack(events,end) {
  const data = []
  let last = 0
  for (const [at, , bytes] of events.sort((a,b) => a[0]-b[0] || a[1]-b[1])) {
    data.push(vlq(at-last), Buffer.from(bytes))
    last = at
  }
  data.push(vlq(end-last), meta(47,[]))
  return chunk('MTrk',Buffer.concat(data))
}
function exportMidi(song) {
  const score = song.score
  const conductor = [[0,0,meta(3,song.title)], [0,0,meta(1,'GOK '+JSON.stringify({ key:score.spec.key, capo:song.capo, artist:song.artist }))]]
  score.bars.forEach((b,i) => {
    const last = score.bars[i-1]
    if (b.meter !== last?.meter) {
      const [n,d] = b.meter.split('/').map(Number)
      conductor.push([b.tick,1,meta(88,[n,Math.log2(d),d===8?36:24,8])])
    }
    if (b.bpm !== last?.bpm || b.beatTicks !== last?.beatTicks)
      conductor.push([b.tick,1,meta(81,integer(Math.round(60000000 * PPQ/b.beatTicks/b.bpm),3))])
    if (b.label !== last?.label) conductor.push([b.tick,1,meta(6,b.label)])
    if (song.lines[i].text) conductor.push([b.tick,2,meta(5,song.lines[i].text)])
  })
  song.steps.forEach((s,i) => conductor.push([score.starts[i],2,meta(1,'Chord '+s.name+' '+s.offset)]))
  const tracks = [buildTrack(conductor,score.ticks)]
  // One channel per guitar string preserves independently released unisons.
  for (const [index,title,channel,program] of [[4,'Melody',0,73],[0,'Guitar',1,25],[2,'Bass',7,33],[1,'Drums',9,0]]) {
    const messages = [[0,0,meta(3,title)]]
    if (index !== 1) for (let ch=channel; ch<channel+(index===0?6:1); ch++) messages.push([0,1,[192+ch,program]])
    if (index === 0 && score.events.some(e=>e.track===0 && !e.string)) messages.push([0,1,[200,program]])
    for (const e of score.events) if (e.track === index) {
      const ch = index === 0 ? (e.string || 8) : channel
      const pitch = index === 1 ? kits[e.pitch] : e.pitch
      messages.push([e.tick,3,[144+ch,pitch,e.velocity]], [e.endTick,2,[128+ch,pitch,0]])
    }
    tracks.push(buildTrack(messages,score.ticks))
  }
  return Buffer.concat([chunk('MThd', Buffer.concat([integer(1,2), integer(tracks.length,2),integer(PPQ,2)])), ...tracks])
}

function importMidi(input, trackMap = {}) {
  if (!Buffer.isBuffer(input) || input.length > 16777216) throw Error('MIDI 文件无效或超过 16 MiB')
  const roles = ['guitar','bass','melody','drums','ignore']
  if (!trackMap || Array.isArray(trackMap) || typeof trackMap!=='object' ||
      Object.entries(trackMap).some(([id,part])=>!/^\d+(?::(?:[1-9]|1[0-6]))?$/.test(id) || !roles.includes(part)))
    throw Error('音轨映射无效，请使用轨号或 轨号:通道号')
  let off = 0, limit = input.length
  function read(n) {
    if (off+n>limit) throw Error('MIDI 内容截断 @'+off)
    const b = input.subarray(off,off+n)
    off += n
    return b
  }
  const uint = n => read(n).readUIntBE(0,n)
  function variable() {
    let v = 0
    for (let i=0; i<4; i++) {
      const b = uint(1)
      v = v*128+(b&127)
      if (b<128) return v
    }
    throw Error('非法 MIDI 可变长数')
  }
  if (read(4).toString() !== 'MThd') throw Error('缺少 MThd')
  const header = uint(4)
  if (header < 6) throw Error('MIDI 文件头不完整')
  const format = uint(2), count = uint(2), division = uint(2)
  if (format>1 || (format===0 && count!==1) || !count || count>256 || !division || division & 0x8000) throw Error('仅支持 PPQ 计时的 MIDI 0/1')
  if (Object.keys(trackMap).some(id=>Number(id.split(':')[0])>=count)) throw Error('指定音轨不存在')
  read(header-6)
  const notes = [], changes = [], warnings = new Set()
  function warn(s) { if (warnings.size<60) warnings.add(s) }
  let length = 0, title, props = {}, ours = false, noteCount=0
  for (let i=0; i<count; i++) {
    if (read(4).toString() !== 'MTrk') throw Error('缺少 MTrk '+i)
    const size = uint(4)
    limit = off+size
    if (limit>input.length) throw Error('MIDI 轨道截断')
    const held = new Map(), programs = Array(16).fill(0)
    let ticks = 0, status = 0, name = ''
    while (off<limit) {
      ticks += variable()
      const tick = Math.round(ticks*PPQ/division)
      length = Math.max(length,tick)
      if (input[off] >= 128) status = uint(1)
      if (status === 255) {
        const kind = uint(1), payload = read(variable())
        if (kind===81 && (payload.length!==3 || !payload.readUIntBE(0,3))) throw Error('MIDI 速度事件无效 @'+tick)
        if (kind===88 && payload.length<2) throw Error('MIDI 拍号事件无效 @'+tick)
        if (kind === 81) changes.push({tick, tempo:payload.readUIntBE(0,3)})
        else if (kind === 88) changes.push({tick,meter:payload[0]+'/'+(2**payload[1])})
        else if (kind === 6) changes.push({tick,section:payload.toString().slice(0,24)})
        else if (kind === 5) changes.push({tick,lyric:payload.toString()})
        else if (kind === 3) {
          name = payload.toString()
          if (!i && name) title = name.slice(0,80)
        } else if (kind === 1) {
          const text = payload.toString()
          const chord = /^Chord (\S+) (\d+)$/.exec(text)
          if (chord) changes.push({ tick, chord:chord[1], offset:Number(chord[2]) })
          if (!i && text.startsWith('GOK ')) {
            const obj = JSON.parse(text.slice(4))
            props = { artist:obj.artist, key:obj.key, capo:obj.capo }
            ours = true
          }
        }
        status = 0
        continue
      }
      if (status === 240 || status === 247) { read(variable()); status=0; continue }
      if (status < 128 || status >= 240) throw Error('不支持的 MIDI 状态 @'+off)
      const type = status >> 4, ch = status & 15
      const pitch = uint(1), velocity = type === 12 || type === 13 ? 0 : uint(1)
      if (pitch>127 || velocity>127) throw Error('非法 MIDI 数据字节')
      if (type===12) programs[ch]=pitch
      if (type===14 || (type===11 && pitch===64)) warn('轨道 '+i+' 含弯音或踏板，保留按键时值，请人工复核')
      if (type!==8 && type!==9) continue
      const id = ch*128 + pitch
      const queue = held.get(id) || []
      if (type===9 && velocity>0) {
        const program = programs[ch]
        if (++noteCount>100000) throw Error('MIDI 原始音符过多，请先分段')
        const choice=trackMap[i+':'+(ch+1)] || trackMap[i]
        const part = choice || (ch===9 ? 'drums' : (program>=32 && program<40) || /bass|贝斯/i.test(name) ? 'bass'
          : (program>=24 && program<32) || /guitar|吉他/i.test(name) ? 'guitar' : 'melody')
        if(choice) warn('轨道 '+i+' / 通道 '+(ch+1)+' 由用户指定为 '+choice)
        if (!ours && !choice) warn('轨道 '+i+' / 通道 '+(ch+1)+' 推断为 '+part+'，弦位和声部需核对')
        queue.push({tick,pitch,velocity,ch,part})
        held.set(id,queue)
      } else if (queue.length) {
        const n = queue.shift()
        if (n.part !== 'ignore') {
          if (tick<=n.tick) warn('量化后不足 1 tick 的短音按 1 tick 处理')
          notes.push({...n,end:Math.max(n.tick+1,tick)})
          if (notes.length > 50000) throw Error('MIDI 音符过多')
        }
      } else warn('轨道 '+i+' 存在孤立的音符结束事件')
    }
    if ([...held.values()].some(q=>q.length)) throw Error('轨道 '+i+' 存在未结束的音符，请先修正 MIDI')
    limit=input.length
  }
  if (!notes.length) throw Error('未找到可导入的音符')
  changes.sort((a,b)=>a.tick-b.tick)
  notes.sort((a,b)=>a.tick-b.tick || b.pitch-a.pitch)
  length = notes.reduce((max,n)=>Math.max(max,n.end),length)
  const bars = [], starts = []
  let meter = '4/4', micro = 500000, section = '主歌', i=0
  if (!changes.some(x=>x.meter)) warn('未提供拍号，按 4/4 处理')
  if (!changes.some(x=>x.tempo)) warn('未提供速度，按四分音符 120 BPM 处理')
  for (let at=0;at<length;) {
    if (bars.length>=1024) throw Error('超过 1024 小节')
    const b = { guitar:[], drums:[], bass:[], melody:[] }
    let size = meterInfo(meter).ticks
    while (i<changes.length && changes[i].tick<at+size) {
      const c = changes[i++]
      if (c.meter) {
        if (at!==c.tick || !['4/4','3/4','6/8'].includes(c.meter)) throw Error('拍号不支持或未在小节线变拍 @'+c.tick)
        meter = c.meter
        size = meterInfo(meter).ticks
      }
      if (c.tempo!==undefined) {
        if (at!==c.tick) warn('第 '+(bars.length+1)+' 小节内变速，按该小节最后一个速度近似')
        micro=c.tempo
      }
      if (c.section) section=c.section
      if (c.lyric) b.lyric=(b.lyric || '')+c.lyric
      if (c.chord) (b.chords ||= []).push({at:c.tick-at,name:c.chord,offset:c.offset})
    }
    b.section=section
    b.meter=meter
    b.bpm=Math.round(60000000*PPQ/meterInfo(meter).beatTicks/micro)
    starts.push(at)
    bars.push(b)
    at+=size
  }
  let unmapped=0
  for (const n of notes) {
    const index=floorIndex(starts,n.tick,x=>x)
    const e={at:n.tick-starts[index],dur:n.end-n.tick,velocity:n.velocity}
    if (n.part==='drums') {
      e.hit = kits.indexOf(n.pitch)
      if (e.hit<0) {
        const aliases={ 35:0,37:1,40:1,44:2,49:3,51:3,57:3 }
        if (aliases[n.pitch]===undefined) { unmapped++; continue }
        e.hit=aliases[n.pitch]
        warn('鼓音 '+n.pitch+' 已映射为 '+kits[e.hit])
      }
    } else {
      e.pitch=n.pitch
      if (ours && n.part==='guitar' && n.ch>=1 && n.ch<=6) {
        const fret=n.pitch-TUNING[6-n.ch]-(props.capo || 0)
        if (fret>=0 && fret<=24) { e.string=n.ch; e.fret=fret }
      }
    }
    bars[index][n.part].push(e)
  }
  if (!bars.some(b=>b.bass.length || b.guitar.length || b.melody.length || b.drums.length)) throw Error('没有可映射的演奏音符')
  if (unmapped) warn('跳过 '+unmapped+' 个未支持的打击乐音，请检查鼓谱')
  if (!bars.some(b=>b.chords)) warn('没有显式和弦，保留 N.C.，请按谱补充和弦')
  const spec={ title:title || 'MIDI 导入', ...props, ppq:PPQ, meter:bars[0].meter,bpm:bars[0].bpm,bars,
    sources:['MIDI 按键事件，量化至 480 PPQ', ...warnings] }
  compileScore(spec)
  return spec
}
module.exports={exportMidi,importMidi}
