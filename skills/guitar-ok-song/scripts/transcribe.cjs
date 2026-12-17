'use strict'
// Inputs are plain-text transcriptions, not OCR. The assistant normalises
// notation variants and checks ambiguous layouts against the source.
const { PPQ, meterInfo, compileScore } = require('../dist/score.js')
const { normalizeChord } = require('../dist/song.js')
const { getChord } = require('../dist/chords.js')
const letters = {C:0,D:2,E:4,F:5,G:7,A:9,B:11}
const acc = symbol => !symbol ? 0 : ['#','♯'].includes(symbol)?1:-1
function linesOf(text) {
  return text.replace(/^\uFEFF/,'').split(/\r\n?|\n/).map(s=>s.trim()).filter(s=>s && !s.startsWith('//'))
}
function cells(line) {
  const body=line.replace(/｜/g,'|').replace(/^\|/,'').replace(/\|$/,'')
  return body.split('|').map(s=>s.trim())
}
function transcribe(text,kind) {
  const numbered=kind==='jianpu'
  if(!numbered && kind!=='tab') throw Error('输入类型应为 jianpu 或 tab')
  const lines=linesOf(text)
  const bars=[],sources=[numbered?'按用户提供的数字简谱录入，横线合并为前音延时。':'按六线谱从高到低录入，标准调弦。每格独立计时，~ 表示延音。']
  const spec={title:numbered?'简谱练习':'六线谱练习',ppq:PPQ,bars,sources}
  let section='主歌', tonic, grid, harmony, last, lastStrings=[], meter, bpm
  function fail(why) { throw Error('第 '+(bars.length+1)+' 小节 · '+why) }
  function prepare() {
    if (!meter) { meter='4/4'; sources.push('原文未给拍号，从第 1 小节暂按 4/4，请复核') }
    if (!bpm) { bpm=90; sources.push('原文未给速度，从第 1 小节建议 90 BPM，请复核') }
    if (!['4/4','3/4','6/8'].includes(meter)) fail('不支持的拍号 '+meter)
    spec.meter ||= meter
    spec.bpm ||= bpm
    if(numbered && tonic===undefined) {
      tonic=60
      spec.key='C'
      sources.push('未写 1 的音高，第 1 小节起暂按 1=C4，请确认调性')
    }
    if(bars.length>=1024) fail('超过小节上限')
    return meterInfo(meter).ticks
  }
  function measureNumber(body) {
    const size=prepare(), melody=[], chords=[]
    const b={section,bpm,meter,melody}
    let at=0
    const atoms=body.split(/\s+/).flatMap(s=>/^[0-7-]+$/.test(s)?[...s]:[s])
    for (const atom of atoms) {
      const chord=/^\[([^\]]+)\]$/.exec(atom)
      if (chord) {
        if (!chords.length && at!==0) fail('首个和弦应写在小节开头')
        chords.push({at,name:chord[1]})
        continue
      }
      const match=/^([#♯b♭]?)([0-7-])([',]*)(\/{0,3})(\.?)(?::(\d+))?$/.exec(atom)
      if (!match) fail('无法识别简谱 '+atom)
      const [,alter,num,oct,flags,dot,exact]=match
      if (exact && (flags||dot)) fail('不能同时给定 tick 和附点或减时线')
      const dur=exact?Number(exact):PPQ/(2**flags.length)*(dot?1.5:1)
      if (!dur || dur+at>size) fail('时值越过小节末 @'+at+' · '+atom)
      if (['-','0'].includes(num) && (oct||alter)) fail('延音或休止不能指定音高')
      if (oct.includes("'") && oct.includes(',')) fail('八度方向冲突')
      if (num==='-') {
        if (!last) fail('延音没有可连接的前音')
        last.dur+=dur
      } else {
        if (num==='0') last={at,dur,rest:true}
        else {
          const pitch=tonic+[0,2,4,5,7,9,11][Number(num)-1]+acc(alter)+12*oct.length*(oct.startsWith(',')?-1:1)
          last={at,dur,pitch}
        }
        melody.push(last)
      }
      at+=dur
    }
    if (at!==size) fail('写入 '+at+' tick，拍号需要 '+size+'，请检查弱起、休止或时值')
    if (chords.length) b.chords=chords
    bars.push(b)
  }
  function row(line,index) {
    const pos=line.search(/[|｜]/)
    const label=line.slice(0,pos).trim()
    if (pos<0 || (label && label!==String(index+1) && label.toUpperCase()!=='EBGDAE'[index]))
      fail('第 '+(index+1)+' 弦次序不符，需从高音 e 到低音 E')
    return cells(line.slice(pos))
  }
  function tabGroup(block) {
    if (block.length!==6) fail('六线谱必须有六行')
    const rows=block.map(row)
    if (rows.some(r=>r.length!==rows[0].length) || (harmony && harmony.length!==rows[0].length))
      fail('各弦与和弦行的小节数不一致')
    for (let j=0;j<rows[0].length;j++) {
      const size=prepare(), guitar=[]
      const b={section,bpm,meter,guitar}
      if (harmony) {
        b.chords=harmony[j].split(/\s+/).map(s=>{
          const [name,at='0']=s.split('@')
          return {at:Number(at),name}
        })
      }
      const spaced=rows.some(r=>/\s/.test(r[j]))
      const tokens=rows.map(r=>{
        if (spaced) return r[j].split(/\s+/)
        // Compact ASCII uses one column per character. A two-digit fret
        // occupies the next column too. Spaced format has no such padding.
        return (r[j].match(/\d{1,2}|./g)||[]).flatMap(token=>token.length===2?[token,'~']:[token])
      })
      const width=tokens[0].length
      const unit=grid || size/width
      if (!width || !Number.isInteger(unit) || unit*width!==size || tokens.some(r=>r.length!==width))
        fail('六行网格必须对齐，并且正好占满一小节')
      for (const [s,values] of tokens.entries()) {
        for (const [col,value] of values.entries()) {
          if (value==='~') {
            if(!lastStrings[s]) fail('第 '+(s+1)+' 弦没有可延长的音')
            lastStrings[s].dur+=unit
          } else if (/^[-.]$/.test(value)) lastStrings[s]=undefined
          else {
            if (!/^\d{1,2}$/.test(value)) fail('第 '+(s+1)+' 弦出现未知奏法 '+value+'，请先核对')
            const note={at:col*unit,string:s+1,fret:Number(value),dur:unit}
            guitar.push(note)
            lastStrings[s]=note
          }
        }
      }
      guitar.sort((a,b)=>a.at-b.at || b.string-a.string)
      bars.push(b)
    }
    harmony=undefined
  }
  for (let i=0;i<lines.length;i++) {
    const line=lines[i]
    const heading=/^\[([^\]]+)\]$/.exec(line)
    if (heading) { section=heading[1]; continue }
    const key=/^1\s*=\s*([A-G])([b#♭♯]?)([0-8]?)$/.exec(line)
    if (key) {
      if (bars.length) fail('段落转调请先按实音转换为 v2')
      const name=normalizeChord(key[1]+key[2])
      if (!name || getChord(name).quality) fail('调名无效')
      tonic=12*(1+Number(key[3]||4))+letters[key[1]]+acc(key[2])
      spec.key=name
      if(!key[3]) sources.push('1 未标八度，按 '+name+'4 录入，请检查音域')
      continue
    }
    const field=/^(标题|作者|速度|拍号|变调夹|每格|和弦|依据)\s*[:：]\s*(.+)$/.exec(line)
    if (field) {
      const [,k,v]=field
      if(k==='标题') spec.title=v
      if(k==='作者') spec.artist=v
      if(k==='拍号') meter=v
      if(k==='速度') {
        bpm=Number(v)
        if (!Number.isInteger(bpm) || bpm<20 || bpm>300) fail('速度无效')
      }
      if(k==='变调夹') {
        if (bars.length) fail('中途换夹需先按实音重新录入')
        spec.capo=Number(v)
      }
      if(k==='依据') sources.push(v)
      if(k==='每格') {
        grid=Number(v)
        if (numbered || !Number.isInteger(grid) || grid<1) fail('每格应为正整数，仅六线谱可用')
      }
      if(k==='和弦') {
        if (numbered || harmony) fail('简谱应使用 [和弦]，六线谱每组六行只写一行和弦')
        harmony=cells(v)
      }
      continue
    }
    if (numbered) cells(line).forEach(measureNumber)
    else { tabGroup(lines.slice(i,i+6)); i+=5 }
  }
  if(harmony) fail('和弦后缺少六线谱')
  if (bars.some(b=>b.chords)) sources.push('有和弦处的缺失伴奏由曲谱内置节奏编配。')
  compileScore(spec)
  return spec
}
module.exports={transcribe}
