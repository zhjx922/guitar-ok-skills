"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_CHORDS = exports.CHORDS = exports.QUALITIES = exports.ROOTS = exports.TUNING = void 0;
exports.getChord = getChord;
exports.transposeName = transposeName;
exports.recommendChords = recommendChords;
exports.bassNote = bassNote;
exports.TUNING = [40, 45, 50, 55, 59, 64];
exports.ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
exports.QUALITIES = ['', 'm', '7', 'm7', 'maj7', 'sus4'];
function pitchClass(note) {
    return ((note % 12) + 12) % 12;
}
// Movable shapes keep the root in the bass and the four treble strings
// playable in every key. Each column follows QUALITIES above.
const SHAPES = [
    { root: 2, forms: ['xx0232', 'xx0231', 'xx0212', 'xx0211', 'xx0222', 'xx0233'] },
    { root: 4, forms: ['022100', '022000', '020100', '020000', '021100', '022200'] },
    { root: 9, forms: ['x02220', 'x02210', 'x02020', 'x02010', 'x02120', 'x02230'] },
];
// Prefer familiar open fingerings for the common sing-along chords.
const OPEN = {
    C: 'x32010', Cmaj7: 'x32000', Csus4: 'x33011',
    Fmaj7: 'xx3210',
    G: '320003', G7: '320001', Gmaj7: '320002', Gsus4: '3x0013',
    B7: 'x21202',
};
exports.CHORDS = [];
for (let root = 0; root < exports.ROOTS.length; root++) {
    // Pick the shape requiring the lowest barre for this root.
    const shape = SHAPES.reduce((best, candidate) => pitchClass(root - candidate.root) < pitchClass(root - best.root) ? candidate : best);
    exports.QUALITIES.forEach((quality, index) => {
        const name = exports.ROOTS[root] + quality;
        const offset = OPEN[name] ? 0 : pitchClass(root - shape.root);
        const form = OPEN[name] || shape.forms[index];
        const frets = form.split('').map(fret => fret === 'x' ? -1 : Number(fret) + offset);
        exports.CHORDS.push({ name, root, quality, frets });
    });
}
const byName = new Map(exports.CHORDS.map(chord => [chord.name, chord]));
function getChord(name) {
    return byName.get(name) || exports.CHORDS[0];
}
function transposeName(name, offset) {
    const chord = getChord(name);
    return exports.ROOTS[pitchClass(chord.root + offset)] + chord.quality;
}
exports.DEFAULT_CHORDS = ['C', 'G', 'Am', 'F', 'Dm', 'Em', 'D', 'G7'];
function recommendChords(key) {
    return exports.DEFAULT_CHORDS.map(name => transposeName(name, key));
}
/** Anchor roots to E1–Eb2, then move the complete bass line with the guitar. */
function bassNote(root, interval, transpose) {
    return 28 + pitchClass(root - 4) + interval + transpose;
}
