#!/usr/bin/env node
'use strict'
const fs=require('node:fs')
const path=require('node:path')
const { readSong, compileScore, HEADER, LIMITS, VERSION }=require('../dist/score.js')
const { upgrade, transpose, recommendations, practiceCopy, analyze, practicePlan, report }=require('./arrange.cjs')
const { exportMidi, importMidi }=require('./midi.cjs')
const { review }=require('./rhythm.cjs')

function parse(file,map,notation) {
  const midi=/\.midi?$/i.test(file)
  if (fs.statSync(file).size > (midi?16777216:LIMITS.chars*4)) throw Error('谱面过大，请先按段拆分')
  if (midi) return compileScore(importMidi(fs.readFileSync(file),map))
  const text=fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')
  const kind=notation || /\.(tab|jianpu)$/i.exec(file)?.[1]?.toLowerCase()
  if (kind) return compileScore(require('./transcribe.cjs').transcribe(text,kind))
  if (text.trimStart().startsWith('{')) return compileScore(JSON.parse(text))
  const parsed=readSong(text)
  if (parsed.error) throw Error(parsed.error)
  return parsed
}
function asScore(parsed) {
  if (parsed.song.score) return parsed
  const spec=upgrade(parsed.song)
  spec.sources.push(...parsed.warnings)
  return compileScore(spec)
}
function format(spec) {
  const text=HEADER+'\n'+JSON.stringify(spec)+'\n'
  if (text.length>LIMITS.chars) throw Error('曲谱超过手机单曲限制，请按段拆分')
  const parsed=readSong(text)
  if(parsed.error) throw Error(parsed.error)
  return text
}
function create(file,data) {
  if (!file) throw Error('请指定输出路径')
  fs.mkdirSync(path.dirname(file),{recursive:true})
  fs.writeFileSync(file,data,{flag:'wx'})
  console.log('已生成 '+path.resolve(file))
}
function pack(parsed,out) {
  if (!out) throw Error('请指定新的输出目录')
  const {song,warnings}=asScore(parsed)
  const spec=song.score.spec
  const base=song.title.replace(/[\x00-\x1f/\\:*?"<>|]/g,'_').replace(/^\.+$/,'歌曲')
  const practice=practiceCopy(spec)
  const files=[
    [base+'.txt',format(spec)], [base+'.mid',exportMidi(song)],
    [base==='练习版'?'简化练习版.txt':'练习版.txt',format(practice)],
    ['练习计划.md',practicePlan(song,practice)], ['制谱报告.md',report(song,[...warnings,practice.sources.at(-1)])],
  ]
  for (const [name] of files) if (fs.existsSync(path.join(out,name))) throw Error('文件已存在，请使用新的目录 · '+name)
  for (const [name,data] of files) create(path.join(out,name),data)
}
function check(files) {
  if(!files.length) throw Error('请指定输入曲谱')
  for(const file of files) {
    try {
      const original=parse(file)
      let parsed
      try {
        parsed=asScore(original)
        format(parsed.song.score.spec)
      } catch (err) {
        if (original.song.score) throw err
        console.log('✔ '+file+' · '+original.song.title+' · v1 可播放')
        console.log('  提示 · 转为 v2 前需调整 · '+err.message)
        continue
      }
      const {song,warnings}=parsed
      const score=song.score
      console.log('✔ '+file+' · '+song.title+' · '+(original.song.score?'v2':'v1'))
      console.log('  '+original.song.lines.length+' 行 · '+original.song.steps.length+' 个和弦 · '+score.bars.length+' 小节 · '+score.seconds.toFixed(2)+' 秒')
      console.log('  '+score.parts.map(p=>p.label+' '+p.start+'–'+p.end).join(' → '))
      console.log('  '+score.events.filter(e=>e.track!==3).length+' 个演奏音符 · '+song.bpm+' BPM')
      const {songPads}=require('../dist/song.js')
      console.log('  和弦键 '+songPads(original.song).join(' '))
      for (const warning of new Set([...original.warnings,...warnings,...review(song),...(/\.midi?$/i.test(file)?score.spec.sources:[])])) console.log('  提示 · '+warning)
    } catch(e) {
      console.error('✖ '+file+' · '+e.message)
      process.exitCode=1
    }
  }
}
const usage='吉他很 OK '+VERSION+' · node ok.cjs\n'+
  '  check 曲谱...\n  build 输入.json|v1.txt 输出.txt\n  pack 输入 输出目录\n  rhythm 输入\n  capo 输入\n'+
  '  transpose 输入 半音 输出.txt [变调夹]\n  practice 输入 输出.txt\n  import-jianpu 简谱.txt 输出.txt\n  import-tab 六线谱.txt 输出.txt\n  arrange 输入 输出.txt [folk|quiet|band]\n  export-midi 输入 输出.mid\n  import-midi 输入.mid 输出.txt [轨道映射.json]'
function main(args) {
  const [cmd,file,out,arg,capo]=args
  if (!cmd || cmd==='--help') return console.log(usage)
  if (cmd==='check') return check(args.slice(1))
  if (!file) throw Error(usage)
  const map=cmd==='import-midi' && arg ? JSON.parse(fs.readFileSync(arg,'utf8')) : {}
  const notation=cmd==='import-jianpu'?'jianpu':cmd==='import-tab'?'tab':undefined
  const parsed=asScore(parse(file,map,notation))
  const song=parsed.song, spec=song.score.spec
  switch (cmd) {
    case 'build': case 'import-midi': case 'import-tab': case 'import-jianpu': return create(out,format(spec))
    case 'arrange': return create(out,format(require('./backing.cjs').arrange(spec,arg)))
    case 'pack': return pack(parsed,out)
    case 'rhythm': return console.log(JSON.stringify(analyze(song),null,2))
    case 'capo': return console.log(JSON.stringify(recommendations(song),null,2))
    case 'practice': return create(out,format(practiceCopy(spec)))
    case 'export-midi': return create(out,exportMidi(song))
    case 'transpose': return create(arg,format(transpose(spec,Number(out),capo===undefined?undefined:Number(capo))))
    default: throw Error(usage)
  }
}
if (require.main===module) {
  try { main(process.argv.slice(2)) } catch(e) { console.error('✖ '+e.message); process.exitCode=1 }
}
module.exports={parse,format,check,pack}
