export type Section = 'A' | 'B'
/** Kick, snare, closed hat, open hat, clap. 0 = rest, 1 = hit, 2 = accent. */
export type DrumPattern = number[][]
/** D/d = accented/regular downstroke, u = upstroke, x = mute, r = lowest sounding string. */
export type GuitarStep = '-' | 'D' | 'd' | 'u' | 'x' | 'r' | '1' | '2' | '3' | '4' | '5' | '6'

export interface PatternPart {
  guitar: GuitarStep[]
  /** Semitones above the bass root, or -1 for a rest. */
  bass: number[]
  drums: DrumPattern
}

export interface RhythmPattern {
  name: string
  meter: string
  bpm: number
  beats: number
  steps: number
  A: PatternPart
  B: PatternPart
}

function symbols(line: string): string[] {
  return line.replace(/ /g, '').split('')
}

// Each space separates beats. In 6/8 the beat is a dotted quarter, six
// sixteenths long. Uppercase drum hits and downstrokes carry the accents.
const intervals: Record<string, number> = { '-': -1, r: 0, '5': 7, '8': 12 }
const velocities: Record<string, number> = { '-': 0, x: 1, X: 2 }

function part(
  guitar: string, bass: string,
  kick: string, snare: string, closed: string, open: string, clap: string,
): PatternPart {
  return {
    guitar: symbols(guitar) as GuitarStep[],
    bass: symbols(bass).map(note => intervals[note]),
    drums: [kick, snare, closed, open, clap].map(line => symbols(line).map(hit => velocities[hit])),
  }
}

function style(
  name: string, meter: '4/4' | '3/4' | '6/8', bpm: number, A: PatternPart, B: PatternPart,
): RhythmPattern {
  const beats = meter === '6/8' ? 2 : Number(meter[0])
  return { name, meter, bpm, beats, steps: meter === '4/4' ? 16 : 12, A, B }
}

export const RHYTHMS: RhythmPattern[] = [
  style('入门四拍', '4/4', 80,
    part(
      'D--- d--- d--- d---', 'r--- ---- 5--- ----',
      'X--- ---- x--- ----',
      '---- x--- ---- x---',
      'x--- x--- x--- x---',
      '---- ---- ---- ----',
      '---- ---- ---- ----',
    ),
    part(
      'D--- d-u- D--- d-u-', 'r--- 5--- 8--- 5---',
      'X--- ---- X-x- ----',
      '---- X--- ---- X---',
      'X-x- x-x- X-x- x---',
      '---- ---- ---- --x-',
      '---- x--- ---- x---',
    )),
  style('经典民谣', '4/4', 90,
    part(
      'D--- d-u- --u- d-u-', 'r--- ---- 5--- --5-',
      'X--- ---- x--- --x-',
      '---- x--- ---- x---',
      'X-x- x-x- X-x- x-x-',
      '---- ---- ---- ----',
      '---- ---- ---- ----',
    ),
    part(
      'D-u- d-ud --u- D-u-', 'r--- --5- 8--- 5-8-',
      'X--- --x- X--- --x-',
      '---- X--- ---- X--x',
      'X-x- x--- X-x- x---',
      '---- --x- ---- --X-',
      '---- x--- ---- x---',
    )),
  style('流行弹唱', '4/4', 100,
    part(
      'D--u x-u- d--u x-u-', 'r--- --5- 8--- --5-',
      'X--- --x- x--- ----',
      '---- X--- ---- X---',
      'x-X- x-X- x-X- x---',
      '---- ---- ---- --x-',
      '---- ---- ---- x---',
    ),
    part(
      'D-du x-u- D-ud x-du', 'r-8- --5- r--5 8-5-',
      'X-x- --x- X--x --x-',
      '---- X--- ---x X---',
      'X-xx x--- X-xx x-x-',
      '---- --X- ---- ---x',
      '---- X--- ---- X---',
    )),
  style('抒情分解', '4/4', 72,
    part(
      'r--- 3-2- 1--- 2-3-', 'r--- ---- 5--- ----',
      'x--- ---- ---- --x-',
      '---- ---- x--- ----',
      'x--- --x- x--- --x-',
      '---- ---- ---- ----',
      '---- ---- ---- ----',
    ),
    part(
      'r-3- 2-1- d-1- 2-3-', 'r--- --5- 8--- --5-',
      'X--- --x- ---- --x-',
      '---- x--- ---- X---',
      'x-x- x-x- x-x- x---',
      '---- ---- ---- --x-',
      '---- ---- ---- x---',
    )),
  style('八分音符分解', '4/4', 84,
    part(
      'r-3- 2-3- 1-3- 2-3-', 'r--- 5--- 8--- 5---',
      'X--- ---- x-x- ----',
      '---- x--- ---- x---',
      'x-x- x-x- x-x- x-x-',
      '---- ---- ---- ----',
      '---- ---- ---- ----',
    ),
    part(
      'r-32 1-3- D-3- 2-31', 'r-5- 8--- 5-8- r-5-',
      'X-x- ---- X-x- ---x',
      '---- X--- ---- X-x-',
      'X-x- x-xx X-x- x---',
      '---- ---- ---- --x-',
      '---- x--- ---- x---',
    )),
  style('轻摇滚', '4/4', 110,
    part(
      'D-d- x-u- D--- x-u-', 'r-r- ---- 5--- r---',
      'X-x- ---- X--- --x-',
      '---- X--- ---- X---',
      'X-x- X-x- X-x- X---',
      '---- ---- ---- --x-',
      '---- ---- ---- ----',
    ),
    part(
      'D-du D-u- D-d- D-du', 'r-r- 5-5- 8-5- r-8-',
      'X-x- --x- X-x- --x-',
      '---- X--- ---- X-xx',
      'X-x- X--- X-x- X---',
      '---- --X- ---- --X-',
      '---- x--- ---- x---',
    )),
  style('摇滚强拍', '4/4', 128,
    part(
      'D-d- D-d- D-d- D-d-', 'r-r- r-r- 5-5- 8-5-',
      'X-x- ---- X-x- --x-',
      '---- X--- ---- X---',
      'X-x- X-x- X-x- X---',
      '---- ---- ---- --X-',
      '---- ---- ---- ----',
    ),
    part(
      'D-du D-d- D-du D-Du', 'r-r- 8-r- 5-5- 8-85',
      'X-xx --x- X-xx --x-',
      '---- X--- ---- X-XX',
      '--x- X-x- --x- X---',
      'X--- ---- X--- --X-',
      '---- X--- ---- X---',
    )),
  style('Funk 切分', '4/4', 105,
    part(
      'D-xu x--u -ud- x-xu', 'r--8 --5- -8-- --5-',
      'X--x --x- -x-- --x-',
      '---- X--x ---- X---',
      'X-xx x-xx X-xx x-x-',
      '---- ---- ---- ---x',
      '---- ---- ---- x---',
    ),
    part(
      'Duxu x-du -uDx xudu', 'r-58 --5r -8-5 --58',
      'X-xx --x- -x-x --xx',
      '---x X--x ---x X-x-',
      'Xxxx x-x- Xxxx x-x-',
      '---- ---X ---- ---X',
      '---- X--- ---- X---',
    )),
  style('Reggae 反拍', '4/4', 85,
    part(
      '--d- --d- --d- --d-', 'r--- --5- 8--- ----',
      '---- ---- X--- ----',
      '---- ---- X--- ----',
      '--X- --X- --X- --X-',
      '---- ---- ---- ----',
      '---- ---- ---- ----',
    ),
    part(
      '--Du --dx --Du --dx', 'r-8- --5- r--- -85-',
      '---- --x- X--- ---x',
      '---- ---- X--- --xx',
      'x-X- x--- x-X- x---',
      '---- --X- ---- --X-',
      '---- ---- x--- ----',
    )),
  style('Bossa Nova', '4/4', 120,
    part(
      'r--u --d- r-u- --u-', 'r--5 ---- 5--r ----',
      'X--x ---- x--x ----',
      'x--- --x- ---- x---',
      'x-x- x-x- x-x- x-x-',
      '---- ---- ---- ----',
      '---- ---- ---- ----',
    ),
    part(
      'r-du --D- r-ud -uD-', 'r--5 --8- 5--r --5-',
      'X--x --x- X--x ----',
      'x--- --X- ---- X--x',
      'x-xx x-x- x-xx x---',
      '---- ---- ---- --x-',
      '---- ---- ---- x---',
    )),
  style('华尔兹', '3/4', 96,
    part(
      'r--- d--- d---', 'r--- 5--- ----',
      'X--- ---- ----',
      '---- x--- x---',
      'X--- x--- x---',
      '---- ---- ----',
      '---- ---- ----',
    ),
    part(
      'D-u- d-u- d-u-', 'r--- 5--- 8-5-',
      'X--- ---- --x-',
      '---- X--- x-x-',
      'X-x- x-x- x---',
      '---- ---- --x-',
      '---- x--- x---',
    )),
  style('六八拍抒情', '6/8', 68,
    part(
      'r-3-2- 1-2-3-', 'r----- 5-----',
      'X----- ----x-',
      '------ x-----',
      'X-x-x- x-x-x-',
      '------ ------',
      '------ ------',
    ),
    part(
      'D-d-ud D-duu-', 'r---5- 8---5-',
      'X---x- --x-x-',
      '------ X---xx',
      'X-x-x- X-x---',
      '------ ----x-',
      '------ X-----',
    )),
]
