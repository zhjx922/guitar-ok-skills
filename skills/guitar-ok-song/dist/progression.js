"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.builtin = builtin;
exports.restoreProgression = restoreProgression;
exports.loopIndex = loopIndex;
const chords_1 = require("./chords");
const presets = [
    ['C', 'G', 'Am', 'F'],
    ['C', 'Am', 'F', 'G'],
    ['Am', 'F', 'C', 'G'],
    ['C', 'Em', 'F', 'G'],
];
function builtin(index, key) {
    const preset = Number.isInteger(index) && presets[index] ? index : 0;
    const offset = Number.isInteger(key) ? key : 0;
    return {
        preset,
        steps: presets[preset].map(name => ({ name: (0, chords_1.transposeName)(name, offset), bars: 1 })),
    };
}
function restoreProgression(raw, key) {
    const fallback = () => builtin(0, key);
    if (!raw || typeof raw !== 'object')
        return fallback();
    const { preset, steps } = raw;
    if (typeof preset !== 'number' || !Number.isInteger(preset) ||
        preset < -1 || preset >= presets.length ||
        !Array.isArray(steps) || steps.length < 1 || steps.length > 8)
        return fallback();
    const result = { preset, steps: [] };
    for (const step of steps) {
        if (!step || (0, chords_1.getChord)(step.name).name !== step.name ||
            ![0.5, 1, 2].includes(step.bars))
            return fallback();
        result.steps.push({ name: step.name, bars: step.bars });
    }
    return result;
}
/** Half bars keep boundaries integral for 4/4, 3/4 and compound 6/8 alike. */
function loopIndex(progression, halfBars) {
    const total = progression.steps.reduce((sum, step) => sum + step.bars * 2, 0);
    let offset = ((halfBars % total) + total) % total;
    for (let i = 0; i < progression.steps.length; i++) {
        offset -= progression.steps[i].bars * 2;
        if (offset < 0)
            return i;
    }
    return 0;
}
