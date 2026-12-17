import { getChord, transposeName } from './chords'

export interface ChordProgression {
  /** A custom sequence has no preset and keeps its own chord names. */
  preset: number
  steps: { name: string; bars: number }[]
}

const presets = [
  ['C', 'G', 'Am', 'F'],
  ['C', 'Am', 'F', 'G'],
  ['Am', 'F', 'C', 'G'],
  ['C', 'Em', 'F', 'G'],
]

export function builtin(index: number, key: number): ChordProgression {
  const preset = Number.isInteger(index) && presets[index] ? index : 0
  const offset = Number.isInteger(key) ? key : 0
  return {
    preset,
    steps: presets[preset].map(name => ({ name: transposeName(name, offset), bars: 1 })),
  }
}

export function restoreProgression(raw: unknown, key: number): ChordProgression {
  const fallback = () => builtin(0, key)
  if (!raw || typeof raw !== 'object') return fallback()
  const { preset, steps } = raw as Partial<ChordProgression>
  if (typeof preset !== 'number' || !Number.isInteger(preset) ||
      preset < -1 || preset >= presets.length ||
      !Array.isArray(steps) || steps.length < 1 || steps.length > 8) return fallback()
  const result: ChordProgression = { preset, steps: [] }
  for (const step of steps) {
    if (!step || getChord(step.name).name !== step.name ||
        ![0.5, 1, 2].includes(step.bars)) return fallback()
    result.steps.push({ name: step.name, bars: step.bars })
  }
  return result
}

/** Half bars keep boundaries integral for 4/4, 3/4 and compound 6/8 alike. */
export function loopIndex(progression: ChordProgression, halfBars: number): number {
  const total = progression.steps.reduce((sum, step) => sum + step.bars * 2, 0)
  let offset = ((halfBars % total) + total) % total
  for (let i = 0; i < progression.steps.length; i++) {
    offset -= progression.steps[i].bars * 2
    if (offset < 0) return i
  }
  return 0
}
