const test = require('node:test')
const assert = require('node:assert/strict')
const { compileScore } = require('../skills/guitar-ok-song/dist/score.js')
const { transcribe } = require('../skills/guitar-ok-song/scripts/transcribe.cjs')
const { analyze,review } = require('../skills/guitar-ok-song/scripts/rhythm.cjs')
const { parse } = require('../skills/guitar-ok-song/scripts/ok.cjs')
const { importMidi,exportMidi } = require('../skills/guitar-ok-song/scripts/midi.cjs')
const path = require('node:path')
const ref = file => path.join(__dirname,'../skills/guitar-ok-song/references',file)
const music = s => compileScore(s).song
const notes = (s,t) => music(s).score.events.filter(e=>e.track===t)
const example = {title:'测试',bpm:90,meter:'4/4',bars:[{}]}

test('numbered notation expands octave, accidental, dotted, tuplet, cross-bar hold and rest',()=>{
  const play=transcribe("1=G4\n| 1, #4/ 5/ 1' - | - 0/ 6/. 1:120 5:160 6:160 7:160 0/ |",'jianpu')
  assert.deepEqual(notes(play,4).map(e=>[e.pitch,e.endTick-e.tick]),[[55,480],[73,240],[74,240],[79,1440],[76,360],[67,120],[74,160],[76,160],[78,160]])
  assert.equal(play.bars[1].melody[0].at,480)
  assert.ok(play.sources.some(s=>s.includes('未给速度')))
  assert.equal(notes(play,0).length,0)
  assert.equal(parse(ref('river.jianpu')).song.score.bars.length,4)
})
test('underfilled and overfilled bars identify the location without auto-composing',()=>{
  assert.throws(()=>transcribe('1=Eb4\n|1234| 1 0 - |','jianpu'),/第 2 小节/)
  assert.throws(()=>transcribe('| 1 2 3 4 5 |','jianpu'),/越过小节末/)
  assert.throws(()=>transcribe('拍号: 3/4\n| - - - |','jianpu'),/前音/)
  assert.throws(()=>transcribe('速度: 0\n1234','jianpu'),/速度无效/)
})
test('6/8 guitar tab parses high-to-low, simultaneous strings, rests and held notes',()=>{
  const s=parse(ref('river.tab')).song
  assert.equal(s.score.bars[0].beatTicks,720)
  const first=s.score.events.filter(e=>e.track===0 && e.tick===0)
  assert.deepEqual(first.map(e=>[e.string,e.fret,e.endTick]),[[5,3,720],[1,0,720]])
  assert.deepEqual(analyze(s)[0].events[0].strings,[5,1])
  assert.equal(analyze(s)[0].events[0].inferred,undefined)
  assert.equal(s.score.events.some(e=>e.track===4),false)
})
test('tab allows two-digit frets, rejects inconsistent widths, unknown symbols and tuning order',()=>{
  const t='e|10--|\nB|----|\nG|----|\nD|----|\nA|----|\nE|----|'
  const n=notes(transcribe(t,'tab'),0)[0]
  assert.deepEqual([n.fret,n.pitch,n.endTick],[10,74,960])
  assert.throws(()=>transcribe(t.replace('B|----','B|---'),'tab'),/网格/)
  assert.throws(()=>transcribe(t.replace('10','1h'),'tab'),/奏法/)
  assert.throws(()=>transcribe(t.replace('B','A'),'tab'),/次序/)
})
test('rhythm preserves exact stroke labels, only infers ordered rolls and marks offbeat ties',()=>{
  const song=music(require(ref('demo.cjs')))
  const chorus=analyze(song)[12]
  assert.deepEqual(chorus.events.map(e=>e.action),['⇣','↓','↑','×','↑','↓','↑'])
  assert.deepEqual(chorus.inferred,[])
  assert.deepEqual(chorus.syncopations,[720])
  assert.deepEqual(analyze(song)[0].syncopations,[])
  assert.equal(chorus.events.find(n=>n.at===1200).crossesBeat,true)
  assert.deepEqual(chorus.accents,[0])
  const back=music(importMidi(exportMidi(song)))
  const recovered=analyze(back)[12]
  assert.deepEqual(recovered.events.map(e=>e.action),['↓','↓','↑','↓','↑','↓','↑'])
  assert.equal(recovered.inferred.length,7)
  assert.ok(review(back).some(s=>/第 13 小节.*推测/.test(s)))
})
test('explicit fingering takes precedence, playability warnings locate reaches and attacks',()=>{
  const spec={...example,bars:[{guitar:[{at:0,pitch:65,dur:480},{at:0,string:1,fret:12,dur:480},{at:480,string:2,fret:1,dur:480}]}]}
  const e=notes(spec,0)
  assert.deepEqual(e.map(n=>n.string),[2,1,2])
  assert.ok(review(music(spec)).some(s=>s.includes('第 1 小节 @0 同拨跨度')))
})
test('nulls, invalid option types and an unplayable chord offset cannot bypass checks',()=>{
  for(const patch of [{key:null},{capo:null},{sources:false},{practice:{level:0}},{practice:{loop:false}},
    {bars:[{lyric:null}]},{bars:[{chords:[{at:0,name:'C',offset:-1}]}]},
    {bars:[{melody:[{pitch:60,at:0,dur:10,rest:'y'}]}]}]) {
    assert.throws(()=>compileScore({...example,...patch}))
  }
})

const {arrange}=require('../skills/guitar-ok-song/scripts/backing.cjs')
test('folk, quiet and band write only absent accompaniment and respect off-grid chord changes',()=>{
  for (const meter of ['6/8','3/4','4/4']) {
    const source={...example,meter,patterns:{手写:{guitar:[],drums:[{at:0,hit:4}]}},bars:[
      {section:'主歌',chords:'C',pattern:'手写',melody:[{at:240,dur:840,pitch:64}]},
      {section:'主歌',chords:[{at:0,name:'G'},{at:320,name:'Am'}],bass:[]},
      {section:'预副歌',chords:'Fmaj7'},
      {section:'副歌',chords:'G'}, {section:'尾奏',chords:'C'}
    ]}
    for(const style of ['folk','band','quiet']) {
      const out=arrange(source,style), s=music(out)
      assert.equal(out.bars[0].guitar,undefined)
      assert.deepEqual(out.patterns,source.patterns)
      assert.deepEqual(out.bars[0].melody,source.bars[0].melody)
      assert.ok(out.bars[1].guitar.some(e=>e.at===320))
      assert.deepEqual(out.bars[1].bass,[])
      assert.equal(s.score.events.filter(n=>n.track===4).length,1)
      assert.equal(s.score.events.filter(n=>n.track===0 && n.time<s.score.bars[1].time).length,0)
      assert.equal(out.bars[3].guitar.some(n=>n.stroke==='D'),style!=='quiet')
      assert.equal(out.bars[1].guitar.some(n=>n.string),style!=='band')
      const again=arrange(out,style)
      assert.deepEqual(again.bars,out.bars)
      assert.deepEqual(source.bars[3],{section:'副歌',chords:'G'})
    }
  }
  assert.throws(()=>arrange(example),/缺少和弦/)
  assert.throws(()=>arrange(example,'other'),/风格/)
})

test('rhythm distinguishes melody timing, accompaniment and holds across a meter change',()=>{
  const bars=[
    {chords:'C',melody:[{at:240,pitch:60,dur:720,velocity:108},{at:1440,pitch:64,dur:960}],
      drums:[{at:480,hit:0},{at:480,hit:2}]},
    {meter:'6/8',chords:'N.C.',melody:[{at:720,pitch:62,dur:720}],guitar:[]}
  ]
  const [a,b]=analyze(music({...example,bars}))
  assert.equal(a.source.startsWith('默认'),true)
  assert.equal(a.parts.melody.source,'小节事件')
  assert.equal(a.parts.drums.events[0].notes.length,2)
  assert.deepEqual(a.parts.melody.accents,[240])
  assert.deepEqual(a.parts.melody.syncopations,[240])
  assert.deepEqual(a.parts.melody.rests,[{at:0,dur:240},{at:960,dur:480}])
  assert.equal(b.parts.melody.held,480)
  assert.equal(b.parts.melody.events[0].beat,2)
  assert.equal(b.parts.drums.source,'未写入')
  assert.deepEqual(b.parts.melody.rests,[{at:480,dur:240}])
  assert.deepEqual(b.parts.bass.rests,[{at:0,dur:1440}])
  const melody=analyze(music(transcribe('1=C4\n| 1:160 2:160 3:160 4 5 6 |','jianpu')))[0]
  assert.equal(melody.events.length,0)
  assert.equal(melody.source,'未写入')
  assert.deepEqual(melody.parts.melody.events.map(e=>e.at),[0,160,320,480,960,1440])
})

test('muted rolls carry articulation on all strings without multiplying rhythm symbols',()=>{
  const score = music({...example, bars:[{chords:'G', guitar:[
    {at:480,dur:120,stroke:'x'}, {at:720,dur:48,string:3,fret:0}
  ]}]}).score
  const events = score.events.filter(e=>e.track===0)
  assert.equal(events.length,7)
  const muted = events.slice(0,6)
  assert.ok(muted.every(n=>n.stroke==='x' && n.strokeTime===muted[0].time && n.endTick-n.tick===48))
  assert.equal(muted.filter(e=>e.symbol==='×').length,1)
  assert.equal(events[6].stroke,undefined)
})
