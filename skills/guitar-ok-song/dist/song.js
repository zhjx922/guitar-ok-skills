"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SONG_LIMITS = exports.SONG_HEADER = void 0;
exports.normalizeChord = normalizeChord;
exports.sectionOf = sectionOf;
exports.parseSong = parseSong;
exports.songBars = songBars;
exports.songPads = songPads;
exports.songProgression = songProgression;
exports.nextChange = nextChange;
const chords_1 = require("./chords");
const rhythms_1 = require("./rhythms");
/**
 * Legacy v1 chord and lyric sheets. readSong in score.ts dispatches both
 * v1 and the note-accurate v2 format without migrating user storage.
 */
exports.SONG_HEADER = '#吉他很OK曲谱 v1';
exports.SONG_LIMITS = { chars: 30000, lines: 200, steps: 400, songs: 20 };
const B_SECTIONS = ['副歌', '桥段', '高潮', 'chorus', 'bridge', 'hook'];
const KNOWN_SECTIONS = ['前奏', '主歌', '预副歌', '间奏', '尾奏', '结尾', 'intro', 'verse', 'pre-chorus', 'interlude', 'outro', ...B_SECTIONS];
const FIELDS = {
    标题: 'title', 歌名: 'title', title: 'title',
    作者: 'artist', 原唱: 'artist', 歌手: 'artist', artist: 'artist',
    速度: 'bpm', bpm: 'bpm',
    节奏: 'style', 节奏型: 'style', style: 'style',
    拍号: 'meter', meter: 'meter',
    变调夹: 'capo', capo: 'capo',
};
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
// Every spelling maps to one of the six playable qualities.
const QUALITY = {
    '': '', maj: '', M: '', major: '', sus2: '', add9: '', add2: '', '2': '', '5': '', '6': '', '69': '', aug: '', '+': '',
    m: 'm', min: 'm', '-': 'm', minor: 'm', dim: 'm', dim7: 'm', '°': 'm', o: 'm', m7b5: 'm', 'ø': 'm', madd9: 'm',
    '7': '7', '9': '7', '11': '7', '13': '7', '7sus4': '7', dom7: '7',
    m7: 'm7', min7: 'm7', '-7': 'm7', m9: 'm7', m11: 'm7', m6: 'm7',
    maj7: 'maj7', M7: 'maj7', ma7: 'maj7', 'Δ': 'maj7', 'Δ7': 'maj7', maj9: 'maj7', M9: 'maj7',
    sus4: 'sus4', sus: 'sus4',
};
/** Map any common chord spelling onto the 72 chords the app can play. */
function normalizeChord(raw) {
    const match = /^([A-Ga-g])([#♯b♭]?)([^/]*)(?:\/.*)?$/.exec(raw.trim());
    if (!match)
        return undefined;
    const [, letter, accidental, rest] = match;
    const quality = QUALITY[rest] ?? QUALITY[rest.toLowerCase()];
    if (quality === undefined)
        return undefined;
    const shift = accidental === '#' || accidental === '♯' ? 1 : accidental ? -1 : 0;
    const name = chords_1.ROOTS[(NOTE[letter.toUpperCase()] + shift + 12) % 12] + quality;
    return (0, chords_1.getChord)(name).name === name ? name : undefined;
}
function sectionOf(label) {
    const lower = label.toLowerCase();
    if (/预副歌|pre[ -]?chorus/.test(lower))
        return 'A';
    return B_SECTIONS.some(word => lower.includes(word)) ? 'B' : 'A';
}
function styleIndex(name) {
    const plain = (text) => text.replace(/\s/g, '').toLowerCase();
    return rhythms_1.RHYTHMS.findIndex(r => plain(r.name) === plain(name));
}
function parseSong(input) {
    const text = String(input || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
    if (text.length > exports.SONG_LIMITS.chars)
        return { error: `曲谱超过 ${exports.SONG_LIMITS.chars / 1000}K 字，请拆分后导入` };
    const rows = text.split('\n');
    const first = rows.findIndex(row => row.trim());
    if (first < 0)
        return { error: '内容为空' };
    const head = rows[first].trim().replace(/\s+/g, ' ');
    if (!head.startsWith('#吉他很OK曲谱'))
        return { error: '不是吉他很OK曲谱：第一行应为「' + exports.SONG_HEADER + '」' };
    if (head !== exports.SONG_HEADER)
        return { error: '曲谱版本不支持：' + head.slice(1) + '，请更新小程序或重新生成' };
    const warnings = [];
    const converted = new Map();
    const song = { title: '', artist: '', bpm: 0, style: -1, capo: 0, lines: [], steps: [] };
    let meter = '';
    let label = '主歌';
    let section = 'A';
    let body = false;
    const chord = (raw, row) => {
        const name = normalizeChord(raw);
        if (!name)
            throw new Error(`第 ${row} 行：不认识的和弦「${raw}」`);
        if (name !== raw.trim())
            converted.set(raw.trim(), name);
        return name;
    };
    const length = (raw, row, fallback = 1) => {
        if (raw === undefined || raw === '')
            return fallback;
        const bars = Number(raw);
        if (!(bars >= 0.5 && bars <= 8 && Number.isInteger(bars * 2))) {
            throw new Error(`第 ${row} 行：小节数「${raw}」应为 0.5–8 之间 0.5 的倍数`);
        }
        return bars;
    };
    const step = (name, bars, offset, marks) => {
        marks.push({ offset, step: song.steps.length });
        song.steps.push({ name, bars, line: song.lines.length, offset, section });
    };
    try {
        for (let i = first + 1; i < rows.length; i++) {
            const row = i + 1;
            const line = rows[i].trim();
            if (!line || line.startsWith('#'))
                continue;
            const field = !body && /^([^:：[|]+)[:：]\s*(.*)$/.exec(line);
            const key = field && (FIELDS[field[1].trim()] ?? FIELDS[field[1].trim().toLowerCase()]);
            if (field && key) {
                const value = field[2].replace(/\s+#.*$/, '').trim();
                if (key === 'title' || key === 'artist')
                    song[key] = value.slice(0, 40);
                else if (key === 'meter')
                    meter = value;
                else if (key === 'style') {
                    song.style = styleIndex(value);
                    if (song.style < 0)
                        warnings.push(`节奏型「${value}」不存在，已改用经典民谣`);
                }
                else {
                    const number = Number(value);
                    if (key === 'bpm' && !(number >= 40 && number <= 200))
                        warnings.push(`速度「${value}」超出 40–200，已用节奏型推荐速度`);
                    else if (key === 'capo' && !(Number.isInteger(number) && number >= 0 && number <= 12))
                        warnings.push(`变调夹「${value}」无效，已忽略`);
                    else if (key === 'bpm' || key === 'capo')
                        song[key] = Math.round(number);
                }
                continue;
            }
            body = true;
            const heading = /^\[([^\]]+)\]$/.exec(line);
            const known = heading && KNOWN_SECTIONS.some(word => heading[1].toLowerCase().includes(word));
            // A bracket alone is a chord when it starts like one, otherwise a section heading.
            if (heading && (known || !/^[A-G]/.test(heading[1]))) {
                label = heading[1].trim().slice(0, 12);
                section = sectionOf(label);
                if (!known)
                    warnings.push(`第 ${row} 行：段落「${label}」按主歌伴奏`);
                continue;
            }
            if (song.lines.length >= exports.SONG_LIMITS.lines)
                throw new Error(`歌词超过 ${exports.SONG_LIMITS.lines} 行`);
            const marks = [];
            if (line.startsWith('|')) {
                // Chord-only bars: | G | D:2 | Em C |, two bare chords share one bar.
                let offset = 0;
                for (const cell of line.split('|').map(c => c.trim()).filter(Boolean)) {
                    const tokens = cell.split(/\s+/);
                    for (const token of tokens) {
                        const [raw, bars] = token.split(':');
                        step(chord(raw, row), length(bars, row, tokens.length === 2 ? 0.5 : 1), offset++, marks);
                    }
                }
                song.lines.push({ kind: 'chords', text: '', label, section, marks });
            }
            else {
                let lyric = '';
                let last = 0;
                const tags = /\[([^\]\s:]+)(?::([^\]\s]*))?\]/g;
                for (let tag = tags.exec(line); tag; tag = tags.exec(line)) {
                    lyric += line.slice(last, tag.index);
                    last = tag.index + tag[0].length;
                    step(chord(tag[1], row), length(tag[2], row), Array.from(lyric).length, marks);
                }
                lyric += line.slice(last);
                song.lines.push({ kind: 'lyric', text: lyric.trim() ? lyric : '', label, section, marks });
            }
            if (song.steps.length > exports.SONG_LIMITS.steps)
                throw new Error(`和弦超过 ${exports.SONG_LIMITS.steps} 个`);
        }
    }
    catch (err) {
        return { error: err.message };
    }
    if (!song.steps.length)
        return { error: '没有找到和弦，请用 [G] 标在歌词里或写成 | G | D | 的和弦行' };
    if (song.style < 0)
        song.style = styleIndex('经典民谣');
    if (!song.bpm)
        song.bpm = rhythms_1.RHYTHMS[song.style].bpm;
    if (meter && meter !== rhythms_1.RHYTHMS[song.style].meter)
        warnings.push(`拍号 ${meter} 与节奏型「${rhythms_1.RHYTHMS[song.style].name}」的 ${rhythms_1.RHYTHMS[song.style].meter} 不同`);
    song.title = song.title || '未命名歌曲';
    for (const [from, to] of converted)
        warnings.push(`${from} → ${to}`);
    return { song, warnings };
}
function songBars(song) {
    return song.steps.reduce((sum, step) => sum + step.bars, 0);
}
/** The eight most used chords, padded with common chords of the key the song ends in. */
function songPads(song) {
    const counts = new Map();
    for (const { name } of song.steps)
        if (name !== 'N.C.')
            counts.set(name, (counts.get(name) || 0) + 1);
    const pads = [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a)).slice(0, 8);
    const home = (0, chords_1.getChord)(song.steps[song.steps.length - 1].name);
    for (const name of (0, chords_1.recommendChords)(home.quality === 'm' ? (home.root + 3) % 12 : home.root)) {
        if (pads.length < 8 && !pads.includes(name))
            pads.push(name);
    }
    return pads;
}
/** The song from a step on, as a chord loop the band can follow bar by bar. */
function songProgression(song, from = 0) {
    return { preset: -1, steps: song.steps.slice(from).map(({ name, bars }) => ({ name, bars })) };
}
/** First step after the run of steps sharing this step's chord, or -1 at the end. */
function nextChange(song, step) {
    const name = song.steps[step].name;
    for (let i = step + 1; i < song.steps.length; i++)
        if (song.steps[i].name !== name)
            return i;
    return -1;
}
