export interface Chord {
  name: string
  /** Pitch class, C = 0 */
  root: number
  quality: string
  /** Low E to high e. -1 mutes a string, 0 plays it open. */
  frets: number[]
}

export const TUNING = [40, 45, 50, 55, 59, 64]
export const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
export const QUALITIES = ['', 'm', '7', 'm7', 'maj7', 'sus4']

function pitchClass(note: number): number {
  return ((note % 12) + 12) % 12
}

// Movable shapes keep the root in the bass and the four treble strings
// playable in every key. Each column follows QUALITIES above.
const SHAPES = [
  { root: 2, forms: ['xx0232', 'xx0231', 'xx0212', 'xx0211', 'xx0222', 'xx0233'] },
  { root: 4, forms: ['022100', '022000', '020100', '020000', '021100', '022200'] },
  { root: 9, forms: ['x02220', 'x02210', 'x02020', 'x02010', 'x02120', 'x02230'] },
]

// Prefer familiar open fingerings for the common sing-along chords.
const OPEN: Record<string, string> = {
  C: 'x32010', Cmaj7: 'x32000', Csus4: 'x33011',
  Fmaj7: 'xx3210',
  G: '320003', G7: '320001', Gmaj7: '320002', Gsus4: '3x0013',
  B7: 'x21202',
}

export const CHORDS: Chord[] = []
for (let root = 0; root < ROOTS.length; root++) {
  // Pick the shape requiring the lowest barre for this root.
  const shape = SHAPES.reduce((best, candidate) =>
    pitchClass(root - candidate.root) < pitchClass(root - best.root) ? candidate : best)
  QUALITIES.forEach((quality, index) => {
    const name = ROOTS[root] + quality
    const offset = OPEN[name] ? 0 : pitchClass(root - shape.root)
    const form = OPEN[name] || shape.forms[index]
    const frets = form.split('').map(fret => fret === 'x' ? -1 : Number(fret) + offset)
    CHORDS.push({ name, root, quality, frets })
  })
}

const byName = new Map(CHORDS.map(chord => [chord.name, chord]))

export function getChord(name: string): Chord {
  return byName.get(name) || CHORDS[0]
}

export function transposeName(name: string, offset: number): string {
  const chord = getChord(name)
  return ROOTS[pitchClass(chord.root + offset)] + chord.quality
}

export const DEFAULT_CHORDS = ['C', 'G', 'Am', 'F', 'Dm', 'Em', 'D', 'G7']

export function recommendChords(key: number): string[] {
  return DEFAULT_CHORDS.map(name => transposeName(name, key))
}

/** Anchor roots to E1–Eb2, then move the complete bass line with the guitar. */
export function bassNote(root: number, interval: number, transpose: number): number {
  return 28 + pitchClass(root - 4) + interval + transpose
}
