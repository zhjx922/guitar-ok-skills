'use strict'
const { RHYTHMS } = require('../dist/rhythms.js')
const strokes = new Set(['↓','↑','⇣','×','根'])

// MIDI generally has no right-hand direction. Suggest a direction only for a
// short monotonic roll, never for notes starting at the very same tick.
function actions(group, bar, onsets) {
  const result = []
  for (let i=0; i<group.length;) {
    const n = group[i]
    const cluster = [n]
    const single = n => n.string && !strokes.has(n.symbol)
    if (single(n)) for (let j=i+1; j<group.length && cluster.length<6; j++) {
      const next = group[j], prev = cluster.at(-1)
      if (!single(next) || next.time-n.time > .085 || cluster.some(x => x.string === next.string)) break
      if (cluster.length>1 && (next.tick===n.tick)!==(prev.tick===n.tick)) break
      if (prev.tick!==n.tick && (next.tick===prev.tick || (next.string-prev.string)*(prev.string-n.string)<0)) break
      cluster.push(next)
    }
    const same = cluster.every(e=>e.tick===n.tick)
    const roll = !same && cluster.length>=3
    if (!same && !roll) cluster.splice(1)
    const strings = cluster.map(e=>e.string).filter(Boolean)
    const at = n.tick-bar.tick, beat = Math.floor(at/bar.beatTicks)
    const action = roll ? (strings[0]>strings.at(-1)?'↓':'↑') : cluster.length>1 ? '同拨' : n.symbol
    const velocity = Math.max(...cluster.map(e=>e.velocity))
    const dur = Math.max(...cluster.map(e=>e.endTick))-n.tick
    const nextBeat=(beat+1)*bar.beatTicks
    const crossesBeat=at%bar.beatTicks!==0 && at+dur>nextBeat
    const detail = {at,beat:beat+1,action,velocity,dur,strings,crossesBeat,
      accent:velocity>=100 || action==='⇣',offbeat:at%bar.beatTicks!==0,
      // Overlapping fingerpicked notes often ring under a fresh attack.
      // Only flag a syncopation if the next pulse has no new right-hand attack.
      syncopated:crossesBeat && !onsets.has(bar.tick+nextBeat)}
    if (roll) {
      detail.inferred = true
      detail.reason = strings.join('→')+' 弦先后发声，相距 '+Math.round((cluster.at(-1).time-n.time)*1000)+' ms，可能是快速分解'
    }
    result.push(detail)
    i+=cluster.length
  }
  return result
}
// Each instrument has its own pulse. A bass attack cannot cancel a tied
// melody syncopation, and a held note through a bar line is not a rest.
function layerSummary(group,bar,onsets,end,source) {
  const events=[]
  const rests=[]
  const start=bar.tick, stop=start+bar.ticks
  const held=Math.max(0,Math.min(stop,end)-start)
  for (const note of group) {
    const at=note.tick-start, dur=note.endTick-note.tick
    if (Math.max(start,end)<note.tick) rests.push({at:Math.max(start,end)-start,dur:note.tick-Math.max(start,end)})
    const beat=Math.floor(at/bar.beatTicks)+1
    const last=events.at(-1)
    const hit=last?.at===at ? last : {at,beat,notes:[],accent:false,syncopated:false}
    if (hit!==last) events.push(hit)
    const pitch=note.track===1 ? {hit:note.pitch} : {pitch:note.pitch}
    hit.notes.push({...pitch,velocity:note.velocity,dur})
    if (note.velocity>=100) hit.accent=true
    if (note.track!==1 && at%bar.beatTicks && at+dur>beat*bar.beatTicks &&
        !onsets.has(start+beat*bar.beatTicks)) hit.syncopated=true
    end=Math.max(end,note.endTick)
  }
  if (Math.max(end,start)<stop) rests.push({at:Math.max(end,start)-start,dur:stop-Math.max(end,start)})
  return {end,layer:{source,held,events,rests,
    accents:events.filter(e=>e.accent).map(e=>e.at),
    syncopations:events.filter(e=>e.syncopated).map(e=>e.at)}}
}
function analyze(song) {
  const score=song.score
  const grouped=score.bars.map(()=>[]), onsets=new Set()
  const voices=['melody','bass','drums']
  const layers=voices.map(()=>({onsets:new Set(),bars:score.bars.map(()=>[]),end:0}))
  let index=0
  for (const e of score.events) {
    while (index+1<score.bars.length && score.bars[index+1].tick<=e.tick) index++
    if(e.track===0 && e.symbol) { grouped[index].push(e); onsets.add(e.tick) }
    if(e.track!==0 && e.track!==3) {
      const layer=layers[e.track===4?0:e.track===2?1:2]
      layer.onsets.add(e.tick)
      layer.bars[index].push(e)
    }
  }
  const known=new Map()
  return score.bars.map((bar,i)=>{
    const events=actions(grouped[i],bar,onsets), raw=score.spec.bars[i]
    const names=events.map(e=>e.action)
    const inferred=events.filter(e=>e.inferred).map(e=>e.at)
    const type=!events.length?'休止':names.some(s=>strokes.has(s) && s!=='根')?'扫弦或混合':
      names.every(s=>s==='同拨')?'同时拨弦':'分解或单音'
    const origin=part=>raw[part]!==undefined?'小节事件':
      raw.pattern && score.spec.patterns?.[raw.pattern]?.[part]!==undefined?'自定义 '+raw.pattern:
        part==='melody' || song.lines[i].marks.every(m=>song.steps[m.step].name==='N.C.')?'未写入':'默认 '+RHYTHMS[bar.style].name
    const parts={}
    for (const [k,voice] of voices.entries()) {
      const state=layers[k]
      const {end,layer}=layerSummary(state.bars[i],bar,state.onsets,state.end,origin(voice))
      state.end=end
      parts[voice]=layer
    }
    const lead=parts.melody.events.length ? parts.melody : parts.bass.events.length ? parts.bass : parts.drums
    const difficulty=(events.length?0:lead.events.length+lead.syncopations.length*2)+song.lines[i].marks.length*2+events.reduce((n,e)=>n+1+Number(e.offbeat)+Number(e.syncopated)+Number(e.strings.length>=2),0)+
      grouped[i].filter(e=>e.fret>5).length
    const source=origin('guitar')
    const key=bar.meter+'|'+events.map(e=>e.at+':'+e.action+':'+Number(e.accent)+':'+e.strings.join('')).join(',')
    const repeat=known.get(key)
    if (!repeat) known.set(key,i+1)
    return {bar:i+1,section:bar.label,meter:bar.meter,bpm:bar.bpm,beatTicks:bar.beatTicks,
      type,source,rhythm:bar.pattern.join(' '),events,parts,
      accents:events.filter(e=>e.accent).map(e=>e.at), syncopations:events.filter(e=>e.syncopated).map(e=>e.at),
      inferred,repeat,difficulty}
  })
}
// Structural validation is strict in the compiler. These are playable but
// demanding passages for the performer to review against the original.
function review(song,rows=analyze(song)) {
  const score=song.score, hints=new Set()
  let index=0, tick=-1, frets=[], previous
  for (const e of score.events) {
    if(e.track!==0 || !e.string) continue
    while(index+1<score.bars.length && score.bars[index+1].tick<=e.tick) index++
    const at=e.tick-score.bars[index].tick
    const where='第 '+(index+1)+' 小节 @'+at
    if (tick!==e.tick) { frets=[]; tick=e.tick }
    if (e.fret>0) {
      if(frets.some(f=>Math.abs(f-e.fret)>4)) hints.add(where+' 同拨跨度超过四品，请检查指法')
      if(previous && previous.fret && e.time-previous.time>.01 && e.time-previous.time<.15 && Math.abs(e.fret-previous.fret)>=6)
        hints.add(where+' 快速移动六品以上，建议改弦或慢练')
      frets.push(e.fret)
    }
    if(e.symbol) previous=e
  }
  for(const row of rows) for(const e of row.events) {
    if(e.inferred) hints.add('第 '+row.bar+' 小节 @'+e.at+' 推测 '+e.action+'，'+e.reason)
  }
  return [...hints]
}
module.exports = {analyze,review}
