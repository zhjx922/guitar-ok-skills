'use strict'
const {getChord,bassNote} = require('../dist/chords.js')
const {compileScore} = require('../dist/score.js')

const styles={folk:'民谣',quiet:'轻柔分解',band:'乐队扫弦'}

// Materialise newly arranged tracks so they remain editable at note level.
// The same rules run for every supported meter. A chord change always wins
// over the eighth-note grid, even at a tuplet or syncopated position.
function arrange(spec,style='folk') {
  if (!Object.hasOwn(styles,style)) throw Error('编配风格应为 folk、quiet 或 band')
  const {song}=compileScore(spec), out=structuredClone(spec)
  if (song.steps.every(s=>s.name==='N.C.')) throw Error('缺少和弦依据，请先按谱补充和声')
  const affected={guitar:[],drums:[],bass:[]}
  const quiet=style==='quiet'
  for (const [i,m] of song.score.bars.entries()) {
    const b=out.bars[i], pattern=out.patterns?.[b.pattern] || {}
    const arrangement={guitar:[],drums:[],bass:[]}
    const intro=/前奏|intro/i.test(m.label)
    const ending=/尾奏|结尾|outro/i.test(m.label)
    const build=/预副歌|pre[ -]?chorus/i.test(m.label)
    const strong=m.section==='B'
    const brush=!quiet && !intro && !ending && (strong || style==='band')
    const final=i===out.bars.length-1
    const changes=song.lines[i].marks.map(mark=>({at:song.score.starts[mark.step]-m.tick,name:song.steps[mark.step].name}))
    const times=new Set(changes.map(c=>c.at))
    for(let t=0;t<m.ticks;t+=240) times.add(t)
    const ordered=[...times].sort((a,b)=>a-b)
    const picks=m.meter==='4/4'?[0,3,2,3,1,3,2,3]:m.meter==='3/4'?[0,3,2,1,2,3]:[0,3,2,4,3,2]
    let k=0
    for(const [j,at] of ordered.entries()) {
      while(k+1<changes.length && changes[k+1].at<=at) k++
      const change=changes[k]
      if (change.name==='N.C.') continue
      const chord=getChord(change.name)
      const boundary=changes[k+1]?.at ?? m.ticks
      const end=ordered[j+1] ?? m.ticks
      const beat=Math.floor(at/m.beatTicks), on=at%m.beatTicks===0, first=at===change.at
      const cadence=final && ending && k===changes.length-1
      if (cadence && !first) continue
      const eighth=at/240, grouped=m.meter==='6/8'
      const low=6-chord.frets.findIndex(f=>f>=0)
      const gain=quiet ? -.14 : intro || ending ? -.08 : strong ? .1 : 0
      const v=n=>Math.round(n*(1+gain))
      if(cadence) {
        arrangement.guitar.push({at,dur:boundary-at,stroke:'d',velocity:v(85)})
      } else if(brush) {
        if(first || on || (grouped?eighth%3===2:eighth!==1)) {
          const stroke=first?'D':on?(style==='band' && beat%2?'x':'d'):'u'
          arrangement.guitar.push({at,stroke,dur:Math.min(boundary-at,on?360:end-at),velocity:v(first?98:on?85:64)})
        }
      } else if(first || !quiet || on || (grouped?eighth%3===2:eighth===3)) {
        const string=first?low:Math.min(picks[eighth]||low,low)
        const fret=chord.frets[6-string]
        if(fret>=0) arrangement.guitar.push({at,dur:Math.min(430,boundary-at),string,fret,velocity:v(first?91:on?83:70)})
      }
      if(!intro && (first || (on && !quiet && (strong || beat===2 || grouped)))) {
        const pitch=bassNote(chord.root,first?0:beat%2?7:12,song.capo)
        const dur=Math.min(boundary-at,quiet?m.ticks:Math.round(.88*m.beatTicks))
        arrangement.bass.push({at,dur,pitch,velocity:v(first?94:73)})
      }
      if (intro || ending || at%240!==0) continue
      const drum=(hit,velocity)=>arrangement.drums.push({at,hit,velocity:v(velocity)})
      if (on && (!quiet || !at)) drum(beat%2?1:0,!at?99:84)
      if (!quiet && (on || strong || build || style==='band')) {
        const open=end===m.ticks && (strong || build)
        drum(open?3:2,on?71:56)
        if (strong && on && beat%2===1) drum(4,61)
      }
    }
    for (const part of Object.keys(affected)) {
      if (b[part]!==undefined || pattern[part]!==undefined) continue
      b[part]=arrangement[part]
      if (b[part].length) affected[part].push(i+1)
    }
  }
  out.sources ||= []
  if(!Object.values(affected).some(list=>list.length)) {
    out.sources.push('各声部已有明确音符或休止，未新增音符。')
  } else {
    out.sources.push('AI 伴奏编配 · '+styles[style]+'。只补缺失伴奏，保留已写入的声部及休止，不增写主旋律。')
    for(const [part,label] of Object.entries({guitar:'吉他',drums:'鼓',bass:'贝斯'})) {
      const indices=affected[part]
      for(let i=0;i<indices.length;i+=80)
        out.sources.push('AI 编配'+label+' · 第 '+indices.slice(i,i+80).join('、')+' 小节')
    }
  }
  compileScore(out)
  return out
}
module.exports={arrange}
