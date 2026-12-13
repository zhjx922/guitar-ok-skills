#!/usr/bin/env node
// Validate a song file with the mini program's own parser (miniprogram/music/song.ts).
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

// The skill may be a symlink into a separate repository, so find the mini program from
// GUITAR_OK_ROOT or the working directory, not from this file's location.
function findRoot() {
  const marker = path.join('miniprogram', 'music', 'song.ts')
  if (process.env.GUITAR_OK_ROOT) {
    const root = path.resolve(process.env.GUITAR_OK_ROOT)
    if (fs.existsSync(path.join(root, marker))) return root
    console.error(`GUITAR_OK_ROOT=${root} 下没有 ${marker}`)
    process.exit(2)
  }
  for (let dir = process.cwd(); ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, marker))) return dir
    if (path.dirname(dir) === dir) break
  }
  console.error('找不到小程序项目：请在小程序项目根目录运行，或设置 GUITAR_OK_ROOT')
  process.exit(2)
}
const files = process.argv.slice(2)
if (!files.length) {
  console.error('用法：node .claude/skills/guitar-ok-song/scripts/check_song.cjs <曲谱.txt> [...]')
  process.exit(2)
}
const root = findRoot()
const tsc = path.join(root, 'node_modules/.bin/tsc')
if (!fs.existsSync(tsc)) {
  console.error('缺少 TypeScript，请先在项目根目录运行 npm ci')
  process.exit(2)
}
execFileSync(tsc, ['--rootDir', 'miniprogram', '--outDir', '.test-build'], { cwd: root, stdio: 'inherit' })
const { parseSong, songBars, songPads } = require(path.join(root, '.test-build/music/song.js'))
const { RHYTHMS } = require(path.join(root, '.test-build/music/rhythms.js'))

let failed = false
for (const file of files) {
  const result = parseSong(fs.readFileSync(path.resolve(file), 'utf8'))
  if (result.error) {
    failed = true
    console.log(`✖ ${file}\n  ${result.error}`)
    continue
  }
  const { song, warnings } = result
  console.log(`✔ ${file}`)
  console.log(`  ${song.title}${song.artist ? ' · ' + song.artist : ''}`)
  const rhythm = RHYTHMS[song.style]
  const seconds = Math.round(songBars(song) * rhythm.beats * 60 / song.bpm)
  console.log(`  ${song.lines.length} 行 · ${song.steps.length} 个和弦（${new Set(song.steps.map(step => step.name)).size} 种）`)
  console.log(`  伴奏：${rhythm.name} ${rhythm.meter} · ${song.bpm} BPM · ${songBars(song)} 小节 · 约 ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`)
  const sections = []
  for (const step of song.steps) {
    const label = song.lines[step.line].label || '（无段落）'
    const last = sections.at(-1)
    if (last && last.label === label) last.bars += step.bars
    else sections.push({ label, bars: step.bars })
  }
  console.log(`  段落：${sections.map(({ label, bars }) => `${label} ${bars}`).join(' → ')}（小节）`)
  console.log(`  和弦键：${songPads(song).join(' ')}`)
  for (const warning of warnings) console.log(`  提示：${warning}`)
}
process.exit(failed ? 1 : 0)
