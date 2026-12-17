const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { spawnSync } = require('node:child_process')
const root = path.join(__dirname, '../skills/guitar-ok-song')
const { compileScore, readSong, HEADER } = require(root+'/dist/score.js')
const { parse,format } = require(root+'/scripts/ok.cjs')
const { exportMidi,importMidi } = require(root+'/scripts/midi.cjs')
const { upgrade,transpose,practiceCopy,practicePlan } = require(root+'/scripts/arrange.cjs')
const demo = require(root+'/references/demo.cjs')
function run(t,...args) {
  const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'gok-test-'))
  t.after(()=>fs.rmSync(cwd,{force:true,recursive:true}))
  return spawnSync(process.execPath,[root+'/scripts/ok.cjs',...args],{cwd,encoding:'utf8',env:{PATH:process.env.PATH}})
}
const notes = song=>song.score.events.filter(e=>e.track!==3).map(e=>[e.tick,e.endTick,e.pitch,e.velocity,e.track,e.string,e.fret])
test('demo pack works with no app or dependencies, refuses to replace existing output',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gok-pack-'))
  t.after(()=>fs.rmSync(dir,{force:true,recursive:true}))
  const input=path.join(dir,'sample.json'), out=path.join(dir,'pack')
  fs.writeFileSync(input,JSON.stringify(demo))
  const first=run(t,'pack',input,out)
  assert.equal(first.status,0,first.stderr)
  assert.equal(fs.readdirSync(out).length,5)
  const source=parse(path.join(out,demo.title+'.txt')).song
  const midi=parse(path.join(out,demo.title+'.mid')).song
  const slow=parse(path.join(out,'练习版.txt')).song
  assert.equal(source.score.bars.length,24)
  assert.equal(notes(source).length,650)
  assert.deepEqual(notes(midi),notes(source))
  assert.equal(slow.bpm,64)
  assert.equal(run(t,'pack',input,out).status,1)
  assert.equal(run(t,'check',root+'/references/example.txt',input).status,0)
})
test('6/8 dotted beat, 3/4, 4/4 and different tempi survive MIDI export',()=>{
  const spec={title:'变拍',bpm:72,meter:'6/8',bars:[
    {chords:'G',melody:[{at:240,pitch:67,dur:1600}]},
    {chords:'D',meter:'3/4',bpm:96},{chords:'Am',meter:'4/4',bpm:110},
  ]}
  const source=compileScore(spec).song
  const back=compileScore(importMidi(exportMidi(source))).song
  assert.deepEqual(notes(back),notes(source))
  assert.equal(back.score.seconds,source.score.seconds)
  assert.equal(back.score.bars[1].time,120/72)
})
test('CLI checker catches malformed input with location',t=>{
  assert.match(readSong(HEADER+'\n{}').error,/歌名/)
  assert.throws(()=>format({...demo,practice:undefined,bars:[{chords:'G',guitar:[{at:0,string:1,fret:0,pitch:65,dur:120}]}]}),/第 1 小节/)
  assert.throws(()=>format({...demo,practice:undefined,bars:[{chords:'C',guitar:[{at:1920,stroke:'d',dur:120}]}]}),/起点越界/)
  assert.equal(run(t,'check','missing.txt').status,1)
})
test('standard MIDI type 0 with running status and no harmony never invents a band',()=>{
  const b=Buffer.from('4d546864000000060000000101e04d54726b0000001400903c4083603c000040408360400000ff2f00','hex')
  b.writeUInt32BE(b.length-22,18)
  const imported=importMidi(b)
  const song=compileScore(imported).song
  assert.equal(song.steps[0].name,'N.C.')
  assert.deepEqual(notes(song).map(e=>e[2]),[60,64])
  assert.throws(()=>importMidi(b.subarray(0,-1)),/截断/)
  assert.throws(()=>importMidi(b.subarray(0,5)),/截断/)
})
test('changing capo preserves concert notes, transposing shifts notes exactly once',()=>{
  const spec={title:'夹位',bpm:90,key:'C',meter:'4/4',capo:2,bars:[{chords:'C',guitar:[{at:0,string:1,fret:0,dur:480}],melody:[{at:0,pitch:66,dur:480}],bass:[{at:0,pitch:42,dur:480}],drums:[]}]}
  const compare=s=>notes(compileScore(s).song).map(e=>e[2])
  assert.deepEqual(compare(transpose(spec,0,4)),compare(spec))
  assert.deepEqual(compare(transpose(spec,-2,4)),compare(spec).map(p=>p-2))
  assert.equal(transpose(spec,0,4).bars[0].chords,'Bb')
})
test('no tune is added on upgrade and a practice plan refers to actual sections',()=>{
  const old=readSong('#吉他很OK曲谱 v1\n节奏: 六八拍抒情\n[主歌]\n[C]一\n[副歌]\n| G D |').song
  const spec=upgrade(old)
  const song=compileScore(spec).song
  assert.ok(!song.score.events.some(e=>e.track===4))
  assert.equal(spec.bars[1].chords[1].at,720)
  const plan=practicePlan(song)
  assert.doesNotMatch(plan,/间奏/)
  assert.equal(plan.split('\n').filter(line=>/^\| \d \|/.test(line)).length,7)
  spec.bars[0].guitar=[]
  assert.deepEqual(practiceCopy(spec).bars[0].guitar,[])
})

test('unknown string assignments preserve overlapping note ends and round-trip alternate positions',()=>{
  const song=compileScore({title:'重叠',meter:'4/4',bpm:120,bars:[{guitar:[
    {at:0,pitch:64,dur:960},{at:240,pitch:67,dur:960},{at:480,pitch:69,dur:960}
  ]}]}).song
  const voices=song.score.events.filter(e=>e.track===0)
  assert.deepEqual(voices.map(e=>e.endTick),[960,1200,1440])
  assert.equal(new Set(voices.map(e=>e.string)).size,3)
  assert.deepEqual(notes(compileScore(importMidi(exportMidi(song))).song),notes(song))
})
test('SMF 0 channel overrides supersede track mappings and reject impossible channels',()=>{
  const b=Buffer.from('4d546864000000060000000101e04d54726b0000001400903c40009141408360803c000081410000ff2f00','hex')
  b.writeUInt32BE(b.length-22,18)
  const s=importMidi(b,{'0':'ignore','0:1':'melody','0:2':'guitar'})
  assert.equal(s.bars[0].melody[0].pitch,60)
  assert.equal(s.bars[0].guitar[0].pitch,65)
  assert.throws(()=>importMidi(b,{'0:17':'guitar'}),/映射/)
  assert.throws(()=>importMidi(b,{'1':'guitar'}),/不存在/)
})
test('the generated practice metadata and plan agree on loop, capo and ease of fingering',()=>{
  const spec={title:'轻松',bpm:90,meter:'4/4',bars:[{bpm:120,chords:'C'},{chords:'F'},{chords:'G'},{chords:'Am'}]}
  const easy=practiceCopy(spec)
  const plan=practicePlan(compileScore(spec).song,easy)
  assert.equal(easy.bars[0].bpm,90)
  assert.equal(easy.practice.bpm,90)
  assert.ok(easy.practice.focus.length)
  assert.ok(plan.includes(easy.practice.loop.join('–')))
  for(const b of easy.bars) assert.ok(plan.includes('- '+b.chords+'　'))
})

test('360 full and simplified arrangements keep meter, timing, notes and MIDI bytes on reimport',()=>{
  const { arrange } = require(root+'/scripts/backing.cjs')
  const chords=['Am','Dm','G7','C','Fmaj7','G','Cmaj7','Em','D','E','Am7','D7','Gm']
  const sections=['前奏','主歌','预副歌','副歌','间奏','桥段','尾奏']
  const pick=(a,n)=>a[n%a.length]
  // A deterministic matrix, including changes outside the eighth-note grid.
  for (let i=0;i<60;i++) {
    const bars=sections.map((section,j)=>({
      section, meter:pick(['3/4','4/4','6/8'],j+i), bpm:20+(i*7+j*29)%281,
      chords:[{name:pick(chords,i+j),at:0},{name:pick(chords,i+3+j),at:j%2?720:320}],
      lyric:'音'+j+'节',
      melody:[{pitch:60+i%12,at:0,dur:320},{pitch:60+(i+j)%12,at:320,dur:570,velocity:70},
        {pitch:67+i%12,at:1040,dur:400}]
    }))
    const source={title:'验证'+i,meter:'4/4',bpm:91,bars,capo:i%9,artist:'练习'}
    for (const style of ['folk','band','quiet']) {
      const full=arrange(source,style)
      for (const spec of [full,practiceCopy(full)]) {
        const song=compileScore(spec).song, bytes=exportMidi(song)
        const other=compileScore(importMidi(bytes)).song
        const label=spec.title+' · '+style+' · capo '+spec.capo
        assert.equal(other.score.seconds,song.score.seconds,label)
        assert.deepEqual(notes(other),notes(song),label)
        assert.ok(bytes.equals(exportMidi(other)),label)
      }
    }
  }
})
