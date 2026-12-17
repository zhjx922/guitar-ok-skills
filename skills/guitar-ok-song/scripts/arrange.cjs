'use strict'
const { getChord, transposeName, ROOTS, TUNING } = require('../dist/chords.js')
const { normalizeChord } = require('../dist/song.js')
const { RHYTHMS } = require('../dist/rhythms.js')
const { PPQ, meterInfo, compileScore, TRACKS } = require('../dist/score.js')

// Convert time-bearing chord steps without relying on visual columns. A v1
// half-bar at a line break still shares a real measure with its neighbour.
function upgrade(song) {
  const r=RHYTHMS[song.style]
  const size=meterInfo(r.meter).ticks, bars=[]
  let tick=0, leading=''
  const sources=['v1 导入。速度、和弦和小节来自原谱，缺失右手、鼓及贝斯使用所选伴奏。未添加主旋律。']
  for (const line of song.lines) {
    if (!line.marks.length) {
      if (bars.length) bars.at(-1).lyric=(bars.at(-1).lyric||'')+line.text
      else leading+=line.text
      continue
    }
    const chars=Array.from(line.text)
    for (const [j,m] of line.marks.entries()) {
      const step=song.steps[m.step]
      let remaining=step.bars*size
      let text=leading+chars.slice(j?m.offset:0,line.marks[j+1]?.offset).join('')
      const prefix=j?0:m.offset+Array.from(leading).length
      leading=''
      while (remaining>0) {
        if (tick%size===0) bars.push({section:line.label,chords:[]})
        const b=bars.at(-1)
        if (b.section!==line.label) sources.push('第 '+bars.length+' 小节中途换段，伴奏段落以小节首为准')
        b.chords.push({at:tick%size,name:step.name,offset:Array.from(b.lyric||'').length+(text?prefix:0)})
        if (text) b.lyric=(b.lyric||'')+text
        text=''
        const used=Math.min(remaining,size-tick%size)
        remaining-=used
        tick+=used
      }
    }
  }
  if (tick%size) sources.push('原谱最后半小节已按最后和弦补足一小节')
  if (song.capo) sources.push('v1 变调夹原为提示，v2 按实际夹位发声，请复核调性')
  return { title:song.title, artist:song.artist, capo:song.capo, bpm:song.bpm, meter:r.meter, ppq:PPQ, style:r.name, bars,sources }
}
function mapChords(spec,fn) {
  for (const b of spec.bars) {
    if (typeof b.chords==='string') b.chords=fn(b.chords)
    else if (b.chords) for (const c of b.chords) c.name=fn(c.name)
  }
}
function changeShape(name,shift) {
  return name==='N.C.' ? name : transposeName(normalizeChord(name),shift)
}
// Shape + capo must equal concert pitch. Explicit note pitches are ALWAYS
// concert pitches. Moving only the capo must not transpose a melody twice.
function transpose(spec,semitones,capo=spec.capo || 0) {
  if (!Number.isInteger(semitones) || Math.abs(semitones)>24 || !Number.isInteger(capo) || capo<0 || capo>12)
    throw Error('移调须为 ±24 内整数，变调夹 0–12')
  const out=structuredClone(spec)
  const original=out.capo || 0
  const shift=semitones+original-capo
  mapChords(out,name=>changeShape(name,shift))
  if (out.key) out.key=changeShape(out.key,semitones)
  for (const b of [...out.bars,...Object.values(out.patterns || {})]) {
    for (const part of ['guitar','melody','bass']) for (const e of b[part] || []) {
      if (e.pitch!==undefined) e.pitch+=semitones
      if (e.string!==undefined) {
        e.fret+=shift
        if (e.fret<0 || e.fret>15) {
          e.pitch=TUNING[6-e.string]+e.fret+capo
          delete e.string
          delete e.fret
        }
      }
    }
  }
  out.capo=capo
  ;(out.sources ||= []).push('移调 '+semitones+' 半音，夹 '+capo+' 品，超出指板的音按实音重新选弦')
  compileScore(out)
  return out
}
const easy = new Set(['C','D','E','G','A','Em','Am','Dm','Cmaj7','Fmaj7','D7','E7','G7','A7','B7','Am7','Em7','Dm7','Asus4','Dsus4'])
function recommendations(song) {
  return Array.from({length:8},(_,capo)=>{
    const names=song.steps.map(s=>changeShape(s.name,song.capo-capo)).filter(n=>n!=='N.C.')
    const difficult=names.filter(n=>!easy.has(n)).length
    return {capo,names:[...new Set(names)],difficult}
  }).sort((a,b)=>a.difficult-b.difficult || a.capo-b.capo)
}
function practiceSettings(song) {
  const {score}=song, input=score.spec.practice || {}
  const focus=input.focus?.length ? input.focus : analyze(song).sort((a,b)=>b.difficulty-a.difficulty).slice(0,3).map(e=>e.bar)
  const bpm=Math.min(song.bpm,input.bpm || Math.max(20,Math.round(song.bpm*.75)))
  const loop=input.loop || [Math.max(1,focus[0]-1),Math.min(score.bars.length,focus[0]+1)]
  return {...input,focus,bpm,loop}
}
function practiceCopy(spec) {
  const {song}=compileScore(spec)
  const best=recommendations(song)[0]
  const out=transpose(spec,0,best.capo)
  out.title=out.title.slice(0,72)+' · 练习'
  out.practice=practiceSettings(song)
  const scale=out.practice.bpm/song.bpm
  const slower=bpm=>Math.max(20,Math.round(bpm*scale))
  out.bpm=slower(out.bpm)
  const changed=new Set()
  mapChords(out,n=>{
    if(n==='N.C.') return n
    const simple=n==='F' ? 'Fmaj7' : n.replace(/maj7$|sus4$/,'').replace(/m7$/,'m')
    if(!easy.has(n) && easy.has(simple)) { changed.add(n+' → '+simple); return simple }
    return n
  })
  let meter=out.meter
  out.bars.forEach((b,i)=>{
    if(b.bpm) b.bpm=slower(b.bpm)
    meter=b.meter || meter
    const defaults=out.patterns?.[b.pattern] || {}
    const explicit=b.guitar ?? defaults.guitar
    const chords=song.lines[i].marks.map(m=>song.steps[m.step].name)
    const hasNotes=explicit?.some(e=>!e.rest)
    // Keep written rests and instrumental solos. Simplify accompaniment only.
    const sung=/主歌|副歌|桥段|verse|chorus|bridge/i.test(song.lines[i].label)
    if(!chords.includes('N.C.') && !/间奏|solo|独奏|前奏|尾奏/i.test(song.lines[i].label)
      && (explicit===undefined || (hasNotes && (sung || !!b.lyric) && !explicit.some(n=>n.rest)))) {
      const {beats,beatTicks}=meterInfo(meter)
      const positions=new Set(Array.from({length:beats},(_,j)=>j*beatTicks))
      if (Array.isArray(b.chords)) b.chords.forEach(c=>positions.add(c.at))
      b.guitar=[...positions].sort((a,b)=>a-b).map(at=>({at,dur:Math.min(360,beats*beatTicks-at),stroke:at?'d':'D'}))
    }
  })
  out.sources.push('练习改编，弹唱伴奏以正拍下扫为主。'+(changed.size?'替换和弦 '+[...changed].join('、'):'保留和弦性质。'))
  compileScore(out)
  return out
}
const { analyze, review } = require('./rhythm.cjs')
function practicePlan(song,practice=practiceCopy(song.score.spec)) {
  const score=song.score
  const {focus,bpm:target,loop}=practice.practice
  const easySong=compileScore(practice).song
  const names=[...new Set(easySong.steps.map(s=>s.name).filter(n=>n!=='N.C.'))]
  const shapes=names.map(name=>'- '+name+'　'+getChord(name).frets.map(f=>f<0?'×':f).join(' ')).join('\n')
  const band = new Set(score.events.map(e => e.track))
  const intro = score.parts.find(p=>/主歌|verse/i.test(p.label)) || score.parts[0]
  const hard = score.parts.find(p=>p.start<=focus[0] && p.end>=focus[0]) || intro
  const all = '1–'+score.bars.length
  const region = part => part.start+'–'+part.end
  const range = loop.join('–')
  const pulse = band.has(1) ? '鼓、节拍器' : '节拍器'
  const demo = band.has(0) ? '吉他' : band.has(4) ? '旋律' : band.has(2) ? '贝斯' : '鼓'
  const step = n => Math.round(target+(song.bpm-target)*n)
  const connect = score.parts.map(p=>p.label).join(' → ')
  const firstMelody = score.events.find(e=>e.track===4)
  const melodyBar = firstMelody ? score.bars.findIndex(b=> firstMelody.tick < b.tick+b.ticks) : -1
  const demoRange = melodyBar<0 ? range : region(score.parts.find(p=>p.start<=melodyBar+1 && p.end>=melodyBar+1))
  const regionNotes=score.events.filter(n=>n.track===0 && n.tick>=score.bars[loop[0]-1].tick && n.tick<(score.bars[loop[1]]?.tick ?? score.ticks))
  const positions=regionNotes.map(n=>n.fret).filter(n=>n>0)
  const practiceRhythm=analyze(song).slice(loop[0]-1,loop[1])
  const task=practiceRhythm.some(r=>r.syncopations.length || (!band.has(0) && r.parts.melody.syncopations.length)) ? '弱拍提前起音，下一拍保持不重拨'
    : positions.length && Math.max(...positions)>5 ? '先练换把，到 '+Math.max(...positions)+' 品后按原路回落'
    : practiceRhythm.some(r=>r.events.some(e=>e.action==='同拨')) ? '单独练同拨，让两弦同时起音'
    : '分句核对起音与停顿，跟着节拍器重复'
  const lesson = [
    [region(intro),target,pulse,'听'+intro.label+'并拍手数拍','连续三次重音对齐'],
    [region(hard),target,pulse,shapes?'预备下一和弦，左手无声换把':'左手按提示定位音高','三遍不迟换'],
    [region(intro),target,band.has(0)?'练习版吉他、节拍器':pulse,shapes?'按练习版弹正拍，留出休止':'慢速逐音练习','每遍停顿位置一致'],
    [range,step(.25),demo+'、节拍器',task,'三遍无漏音'],
    [demoRange,step(.5),melodyBar<0?demo:'主旋律','先独听，再关闭示范轨跟弹','关轨后可独立完成'],
    [all,step(.75),band.has(2)?'贝斯、'+pulse:pulse,'衔接 '+connect,'段落间不中断'],
    [all,song.bpm,'全曲，关闭自己弹的声部','完整演奏，记录薄弱小节','两遍从头到尾不掉拍'],
  ]
  return ['# '+song.title+' · 七天练习', '',
    '从 '+target+' BPM 开始。先练第 '+focus.join('、')+' 小节，A–B 循环选 '+range+' 小节。',
    '表中速度以首小节为基准，变速处按比例调整。连续三遍稳定，再提高 4 BPM。失误时减 6 BPM，分开练左右手。','',
    '## 分段',...score.parts.map(p=>'- '+p.label+'　'+region(p)+' 小节'),'',
    '## 每天 15 分钟','先听 3 分钟，再分手练 8 分钟，最后合练 4 分钟。','',
    '| 天 | 小节 | BPM | 打开轨道 | 任务 | 达标条件 |','|---|---|---|---|---|---|',
    ...lesson.map((row,i)=>'| '+[i+1,...row].join(' | ')+' |'),'',
    '## 练习版指法',(practice.capo?'变调夹第 '+practice.capo+' 品。':'不夹变调夹。')+'数字从 6 弦到 1 弦，× 禁弹，0 空弦。',shapes || '本谱为单音练习。',''].join('\n')
}
function report(song,warnings) {
  const score=song.score, totals={}
  for (const e of score.events) if (e.track!==3) totals[TRACKS[e.track]]=(totals[TRACKS[e.track]]||0)+1
  const rows=analyze(song)
  const hints=new Set(warnings)
  const generated=new Map()
  score.bars.forEach((b,i)=>{
    const bar=score.spec.bars[i], pattern=score.spec.patterns?.[bar.pattern]
    const missing=['guitar','bass','drums'].filter(k=>bar[k]===undefined && pattern?.[k]===undefined)
    if(missing.length && song.lines[i].marks.some(m=>song.steps[m.step].name!=='N.C.')) {
      const names={guitar:'吉他',bass:'贝斯',drums:'鼓'}
      const label=missing.map(k=>names[k]).join('、')+'由「'+RHYTHMS[b.style].name+'」编配'
      const indices=generated.get(label) || []
      indices.push(i+1)
      generated.set(label,indices)
    }
    const offsets=[...rows[i].events,...Object.values(rows[i].parts).flatMap(p=>p.events)].filter(e=>e.at % 120 !== 0)
    if(offsets.length) hints.add('第 '+(i+1)+' 小节含非十六分网格音符，保留精确时值')
  })
  for (const message of review(song,rows)) hints.add(message)
  const compact=indices=>{
    const groups=[]
    for (const i of indices) {
      if(groups.at(-1)?.[1]===i-1) groups.at(-1)[1]=i
      else groups.push([i,i])
    }
    return groups.map(([a,b])=>a===b?a:a+'–'+b).join('、')
  }
  const sources=score.spec.sources?.length ? score.spec.sources : ['材料未标明依据，需对照原谱复核']
  const pulse=part=>{
    const beats=part.events.map(e=>e.at+(e.syncopated?'切':'')+(e.accent?'重':'')).join(' ')
    return (part.held?'延 '+part.held+'　':'')+(beats || (part.held?'':'休止'))
  }
  const details=rows.map(r=>'| '+[r.bar,...['melody','bass','drums'].map(k=>pulse(r.parts[k]))].join(' | ')+' |')
  return ['# '+song.title+' · 制谱报告','',
    score.bars.length+' 小节 · '+song.steps.length+' 次和声标记 · '+score.seconds.toFixed(2)+' 秒 · 480 PPQ',
    Object.entries(totals).map(([k,n])=>({guitar:'吉他',drums:'鼓',bass:'贝斯',melody:'主旋律'})[k]+' '+n+' 音').join(' · '),'',
    '## 依据与编配',...sources.map(s=>'- '+s),
    ...[...generated].map(([name,list])=>'- 第 '+compact(list)+' 小节的'+name),'',
    '## 校验与复核','- 已检查曲谱结构、拍号、轨道事件、音高与弦品、歌词位置和曲尾时值。',
    '- 弱拍起音跨入下一拍且拍点没有重新拨弦时标记为切分候选。问号表示根据先后发声顺序推测的扫弦方向。',...[...hints].map(s=>'- '+s),
    '', '## 右手逐拍记录','| 小节 | 段落 | 拍号 | BPM | 类型 | 起点与动作（tick） |','|---|---|---|---|---|---|',
    ...rows.map(r=>'| '+[r.bar,r.section,r.meter,r.bpm,r.type,r.events.map(e=>e.at+'·'+e.action+(/^[1-6]$/.test(e.action)?'弦':'')+(e.inferred?'?':'')+(e.syncopated?'切':'')+(e.accent?'重':'')).join('　') || '休止'].join(' | ')+' |'),'',
    '## 其他声部的起点','单位为小节内的 tick。同一时刻只列一次，延表示从前一小节延续的时值，切表示切分候选，重表示重音。','',
    '| 小节 | 主旋律 | 贝斯 | 鼓 |','|---|---|---|---|',...details,''].join('\n')
}
module.exports={upgrade,transpose,recommendations,practiceCopy,analyze,practicePlan,report}
