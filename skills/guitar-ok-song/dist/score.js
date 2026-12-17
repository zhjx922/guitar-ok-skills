"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TRACKS = exports.LIMITS = exports.PPQ = exports.HEADER = exports.VERSION = void 0;
exports.meterInfo = meterInfo;
exports.floorIndex = floorIndex;
exports.timeAt = timeAt;
exports.tickAt = tickAt;
exports.fingering = fingering;
exports.isScore = isScore;
exports.readSong = readSong;
exports.compileScore = compileScore;
const chords_1 = require("./chords");
const rhythms_1 = require("./rhythms");
const song_1 = require("./song");
exports.VERSION = '2.0.1';
exports.HEADER = '#吉他很OK曲谱 v2';
exports.PPQ = 480;
exports.LIMITS = { chars: 1500000, bars: 1024, notes: 50000, changes: 4096 };
exports.TRACKS = ['guitar', 'drums', 'bass', 'click', 'melody'];
function meterInfo(meter) {
    const beats = meter === '4/4' ? 4 : meter === '3/4' ? 3 : 2;
    const beatTicks = meter === '6/8' ? 720 : exports.PPQ;
    return { beats, beatTicks, ticks: beats * beatTicks };
}
function floorIndex(items, target, value) {
    let lo = 0, hi = items.length;
    while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (value(items[mid]) <= target + 1e-8)
            lo = mid + 1;
        else
            hi = mid;
    }
    return lo - 1;
}
function timeAt(score, tick) {
    const bar = score.bars[Math.max(0, floorIndex(score.bars, tick, b => b.tick))];
    return bar.time + (tick - bar.tick) / bar.ticks * bar.seconds;
}
function tickAt(score, time) {
    const bar = score.bars[Math.max(0, floorIndex(score.bars, time, b => b.time))];
    return bar.tick + (time - bar.time) / bar.seconds * bar.ticks;
}
function fingering(pitch, capo = 0, used = []) {
    for (let i = 5; i >= 0; i--) {
        const fret = pitch - capo - chords_1.TUNING[i];
        if (fret >= 0 && fret <= 15 && !used.includes(6 - i))
            return { string: 6 - i, fret };
    }
    return undefined;
}
function isScore(text) {
    return text.trimStart().split(/[\r\n]/, 1)[0].trim() === exports.HEADER;
}
function readSong(text) {
    if (!isScore(text))
        return (0, song_1.parseSong)(text);
    if (text.length > exports.LIMITS.chars)
        return { error: 'v2 曲谱过大，请拆分后导入' };
    try {
        const body = text.trimStart();
        return compileScore(JSON.parse(body.slice(exports.HEADER.length)));
    }
    catch (err) {
        return { error: 'v2 曲谱格式错误 · ' + err.message };
    }
}
function assert(ok, why) {
    if (!ok)
        throw new Error(why);
}
function integer(n, lo, hi) {
    return typeof n === 'number' && Number.isInteger(n) && n >= lo && n <= hi;
}
function object(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
function validText(v, max) { return typeof v === 'string' && v.trim().length > 0 && v.length <= max; }
function fields(obj, keys, where) {
    for (const key of Object.keys(obj))
        assert(keys.includes(key), where + ' 未知字段 ' + key);
}
const voices = ['guitar', 'drums', 'bass', 'melody'];
const symbols = { D: '⇣', d: '↓', u: '↑', x: '×', r: '根' };
const defaultStyle = (m) => m === '4/4' ? 1 : m === '3/4' ? 10 : 11;
/** Compile once to absolute musical ticks AND source seconds. Only playback scales time. */
function compileScore(spec) {
    assert(object(spec), '正文需要 JSON 对象');
    fields(spec, ['title', 'artist', 'key', 'capo', 'bpm', 'meter', 'ppq', 'bars', 'patterns', 'practice', 'sources', 'style'], '曲谱');
    assert(validText(spec.title, 80), '请填写歌名（最多 80 字）');
    assert(spec.artist === undefined || typeof spec.artist === 'string' && spec.artist.length <= 80, '作者无效');
    assert(spec.key === undefined || typeof spec.key === 'string' && /^[A-G][#b]?m?$/.test(spec.key), '调性无效');
    assert(spec.ppq === undefined || spec.ppq === exports.PPQ, 'ppq 必须为 480');
    assert(Array.isArray(spec.bars) && integer(spec.bars.length, 1, exports.LIMITS.bars), '小节数应为 1–1024');
    const capo = spec.capo === undefined ? 0 : spec.capo;
    assert(integer(capo, 0, 12), '变调夹应为 0–12');
    assert(spec.sources === undefined || Array.isArray(spec.sources) && spec.sources.every(s => validText(s, 500)), '来源标注无效');
    if (spec.practice !== undefined) {
        const p = spec.practice;
        assert(object(p), '练习信息无效');
        fields(p, ['level', 'bpm', 'focus', 'loop'], '练习');
        const range = (n) => integer(n, 1, spec.bars.length);
        assert(p.level === undefined || validText(p.level, 50), '练习难度无效');
        assert(p.bpm === undefined || integer(p.bpm, 20, 300), '练习速度无效');
        assert(p.focus === undefined || Array.isArray(p.focus) && p.focus.every(range), '重点小节越界');
        assert(p.loop === undefined || Array.isArray(p.loop) && p.loop.length === 2 && p.loop.every(range) && p.loop[0] <= p.loop[1], '循环区间无效');
    }
    if (spec.patterns !== undefined) {
        assert(object(spec.patterns), 'patterns 应为对象');
        for (const id of Object.keys(spec.patterns)) {
            const pattern = spec.patterns[id];
            assert(validText(id, 40) && object(pattern), '节奏型无效');
            fields(pattern, voices, id);
            for (const key of Object.keys(pattern))
                assert(Array.isArray(pattern[key]), id + ' 的音轨应为数组');
        }
    }
    const warnings = [];
    const warn = (msg) => { if (warnings.length < 200)
        warnings.push(msg); };
    const occupied = new Map();
    const score = { spec, bars: [], starts: [], events: [], ticks: 0, seconds: 0, parts: [] };
    const song = { title: spec.title, artist: spec.artist || '', bpm: spec.bpm, capo, style: 0, lines: [], steps: [], score };
    let meter = spec.meter, bpm = spec.bpm, label = '主歌', style = defaultStyle(meter);
    let lastChord = 'N.C.';
    let inspected = 0;
    const checkMeter = (m) => ['4/4', '3/4', '6/8'].includes(m);
    assert(checkMeter(meter) && integer(bpm, 20, 300), '拍号限 4/4、3/4、6/8，速度 20–300 BPM');
    if (spec.style !== undefined) {
        assert(rhythms_1.RHYTHMS.some(r => r.name === spec.style && r.meter === meter), '歌曲内置节奏与拍号不匹配');
    }
    for (let i = 0; i < spec.bars.length; i++) {
        const line = spec.bars[i], here = '第 ' + (i + 1) + ' 小节';
        assert(object(line), here + ' 无效');
        fields(line, ['section', 'lyric', 'chords', 'style', 'meter', 'bpm', 'pattern', ...voices], here);
        if (line.meter !== undefined && line.meter !== meter) {
            meter = line.meter;
            style = defaultStyle(meter);
        }
        if (line.bpm !== undefined)
            bpm = line.bpm;
        if (line.section !== undefined)
            label = line.section;
        assert(validText(label, 24) && checkMeter(meter) && integer(bpm, 20, 300), here + ' 段落、拍号或速度无效');
        const styleName = line.style !== undefined ? line.style : i === 0 && meter === spec.meter ? spec.style : undefined;
        if (styleName !== undefined) {
            style = rhythms_1.RHYTHMS.findIndex(r => r.name === styleName && r.meter === meter);
            assert(style >= 0, here + ' 内置节奏与拍号不匹配，请用 pattern 引用自定义节奏');
        }
        const section = (0, song_1.sectionOf)(label);
        const { beats, beatTicks, ticks } = meterInfo(meter);
        const bar = { tick: score.ticks, time: score.seconds, ticks, beatTicks, bpm, meter, label,
            section, style, seconds: beats * 60 / bpm, firstStep: song.steps.length, pattern: [], points: [] };
        score.bars.push(bar);
        const prev = score.parts[score.parts.length - 1];
        if (prev && prev.label === label)
            prev.end++;
        else
            score.parts.push({ label, start: i + 1, end: i + 1 });
        const lyric = line.lyric === undefined ? '' : line.lyric;
        assert(typeof lyric === 'string' && lyric.length <= 240, here + ' 歌词无效或过长');
        const length = Array.from(lyric).length;
        const chords = typeof line.chords === 'string' || line.chords === undefined
            ? [{ at: 0, name: line.chords ?? lastChord, offset: 0 }] : line.chords;
        assert(Array.isArray(chords) && chords.length && chords[0]?.at === 0, here + ' 和弦须从 0 开始');
        const marks = [];
        for (let j = 0; j < chords.length; j++) {
            const ch = chords[j];
            assert(object(ch) && integer(ch.at, 0, ticks - 1) && (!j || ch.at > chords[j - 1].at), here + ' 和弦位置错误');
            fields(ch, ['at', 'name', 'offset'], here);
            assert(validText(ch.name, 24), here + ' 和弦名错误');
            const name = ch.name === 'N.C.' ? ch.name : (0, song_1.normalizeChord)(ch.name);
            assert(name, here + ' 不认识和弦 ' + ch.name);
            if (ch.name !== name)
                warn(here + ' ' + ch.name + ' → ' + name);
            lastChord = name;
            assert(ch.offset === undefined || integer(ch.offset, 0, length || chords.length), here + ' 歌词位置错误');
            const offset = length ? (ch.offset ?? Math.floor(length * ch.at / ticks)) : j;
            assert(integer(offset, j ? marks[j - 1].offset : 0, length || chords.length), here + ' 歌词位置错误');
            marks.push({ offset, step: song.steps.length });
            song.steps.push({ name, line: i, offset, section, bars: ((chords[j + 1]?.at ?? ticks) - ch.at) / ticks });
            score.starts.push(bar.tick + ch.at);
        }
        assert(song.steps.length <= exports.LIMITS.changes, '和弦变化过多');
        song.lines.push({ kind: length ? 'lyric' : 'chords', text: lyric, label, section, marks });
        score.ticks += ticks;
        score.seconds += bar.seconds;
    }
    song.style = score.bars[0].style;
    song.bpm = score.bars[0].bpm;
    for (let i = 0; i < score.bars.length; i++) {
        const bar = score.bars[i], line = spec.bars[i], here = '第 ' + (i + 1) + ' 小节';
        const part = rhythms_1.RHYTHMS[bar.style][bar.section];
        let pattern = {};
        if (line.pattern !== undefined) {
            assert(validText(line.pattern, 40) && spec.patterns && Object.prototype.hasOwnProperty.call(spec.patterns, line.pattern), here + ' 未定义节奏 ' + line.pattern);
            pattern = spec.patterns[line.pattern];
        }
        const chordAt = (at) => song.steps[floorIndex(score.starts, bar.tick + at, x => x)].name;
        const emit = (e, track, pitch, slot, velocity, str, fret, symbol, strokeTime) => {
            const tick = bar.tick + e.at, endTick = tick + (e.dur ?? Math.min(120, bar.ticks - e.at));
            assert(endTick <= score.ticks, here + ' 延音超过全曲长度');
            assert(score.events.length < exports.LIMITS.notes, '曲谱音符数量超过 50000');
            if (track === 0 && str) {
                const reserved = occupied.get(tick) || [];
                reserved.push(str);
                occupied.set(tick, reserved);
            }
            score.events.push({ tick, endTick, time: timeAt(score, tick), end: timeAt(score, endTick), track, slot, pitch, velocity, string: str, fret, symbol,
                ...(e.stroke ? { stroke: e.stroke, strokeTime } : {}) });
        };
        for (const key of voices) {
            const given = line[key] === undefined ? pattern[key] : line[key];
            assert(given === undefined || Array.isArray(given), here + ' ' + key + ' 应为数组');
            const events = given || [];
            // Omission selects accompaniment. An explicit [] always means silence.
            if (given === undefined && key !== 'melody') {
                for (let step = 0; step < part.guitar.length; step++) {
                    const at = step * 120, name = chordAt(at);
                    if (name === 'N.C.')
                        continue;
                    const chord = (0, chords_1.getChord)(name);
                    const dur = Math.min(bar.ticks - at, 480);
                    if (key === 'guitar') {
                        const s = part.guitar[step];
                        if (s === '-')
                            continue;
                        if (Number(s)) {
                            const str = Number(s), fret = chord.frets[6 - str];
                            if (fret >= 0)
                                events.push({ at, dur, string: str, fret });
                        }
                        else
                            events.push({ at, dur, stroke: s });
                    }
                    else if (key === 'bass' && part.bass[step] >= 0) {
                        events.push({ at, dur, pitch: (0, chords_1.bassNote)(chord.root, part.bass[step], capo) });
                    }
                    else if (key === 'drums')
                        part.drums.forEach((row, hit) => {
                            if (row[step])
                                events.push({ at, hit, velocity: row[step] === 2 ? 108 : 76 });
                        });
                }
            }
            inspected += events.length;
            assert(inspected <= exports.LIMITS.notes, here + ' 展开后的音符和休止数量超过 50000');
            // Reserve explicit strings even if an inferred note is listed first.
            const used = new Map();
            for (const e of events)
                if (e && integer(e.string, 1, 6)) {
                    const group = used.get(e.at) || [];
                    group.push(e.string);
                    used.set(e.at, group);
                }
            for (const e of events) {
                const where = here + ' ' + key + ' @' + e?.at;
                assert(object(e) && integer(e.at, 0, bar.ticks - 1), where + ' 起点越界');
                fields(e, ['at', 'dur', 'velocity', 'pitch', 'string', 'fret', 'stroke', 'hit', 'rest'], where);
                assert(e.velocity === undefined || integer(e.velocity, 1, 127), where + ' 力度应为 1–127');
                assert((e.dur === undefined && key === 'drums') || integer(e.dur, 1, score.ticks - bar.tick - e.at), where + ' 时值无效或越过曲尾');
                assert(e.rest === undefined || typeof e.rest === 'boolean', where + ' 休止标志应为布尔值');
                if (e.rest === true) {
                    assert(!['pitch', 'hit', 'fret', 'string', 'stroke'].some(k => k in e), where + ' 休止不能含音高');
                    continue;
                }
                const track = exports.TRACKS.indexOf(key);
                if (key === 'drums') {
                    assert(integer(e.hit, 0, 4) && e.pitch === undefined && e.stroke === undefined && e.string === undefined && e.fret === undefined, where + ' 鼓件应为 0–4');
                    emit(e, track, e.hit, e.hit === 3 ? 2 : e.hit, e.velocity ?? 84);
                    continue;
                }
                assert(e.hit === undefined, where + ' 非鼓轨不能指定鼓件');
                const v = e.velocity ?? (e.stroke === 'D' ? 106 : e.stroke === 'u' ? 68 : 88);
                if (e.stroke !== undefined) {
                    assert(key === 'guitar' && Object.prototype.hasOwnProperty.call(symbols, e.stroke) && typeof e.stroke === 'string' &&
                        e.string === undefined && e.fret === undefined && e.pitch === undefined, where + ' 扫弦写法无效');
                    const name = chordAt(e.at);
                    assert(name !== 'N.C.', where + ' 扫弦需要和弦');
                    const frets = (0, chords_1.getChord)(name).frets;
                    let indices = [0, 1, 2, 3, 4, 5].filter(s => frets[s] >= 0);
                    if (e.stroke === 'r')
                        indices = indices.slice(0, 1);
                    if (e.stroke === 'u')
                        indices.reverse();
                    // Roll notes in score time so MIDI and both playback paths share the gesture.
                    const strokeTime = timeAt(score, bar.tick + e.at);
                    indices.forEach((s, j) => {
                        const delay = Math.min(j * 7, Math.floor((e.dur - 1) * j / 6), bar.ticks - e.at - 1);
                        const dur = e.stroke === 'x' ? Math.min(e.dur - delay, 48) : e.dur - delay;
                        emit({ at: e.at + delay, dur, stroke: e.stroke }, track, chords_1.TUNING[s] + frets[s] + capo, s, v, 6 - s, frets[s], j === 0 ? symbols[e.stroke] : '', strokeTime);
                    });
                }
                else {
                    let pitch = e.pitch, str = e.string, fret = e.fret;
                    if (str !== undefined || fret !== undefined) {
                        assert(key !== 'bass' && integer(str, 1, 6) && integer(fret, 0, 24), where + ' 请写 1–6 弦、0–24 品');
                        const note = chords_1.TUNING[6 - str] + capo + fret;
                        assert(pitch === undefined || pitch === note, where + ' 实音与弦品不匹配');
                        pitch = note;
                    }
                    assert(integer(pitch, 0, 127), where + ' 需要 MIDI 音高或弦品');
                    if (key !== 'bass') {
                        const strings = used.get(e.at) || [];
                        const pos = str === undefined && key === 'melody' ? fingering(pitch, capo, strings) : undefined;
                        if (pos) {
                            str = pos.string;
                            fret = pos.fret;
                        }
                        if ((str === undefined && key === 'melody') || fret > 15)
                            warn(where + ' 超出手机指板范围，保留实音');
                        if (pos) {
                            strings.push(pos.string);
                            used.set(e.at, strings);
                        }
                    }
                    emit(e, track, pitch, key === 'guitar' && str ? 6 - str : 10 + pitch, v, str, fret, str ? String(str) : '♪');
                }
            }
        }
        for (let at = 0; at < bar.ticks; at += bar.beatTicks)
            emit({ at }, 3, at ? 0 : 1, 0, 90);
    }
    // Pitch-only MIDI notes need a physical string assignment. Keep a still
    // ringing note on its string when another playable position is available.
    const ringing = [0, 0, 0, 0, 0, 0, 0];
    const guitar = score.events.filter(e => e.track === 0).sort((a, b) => a.tick - b.tick || b.pitch - a.pitch);
    for (const e of guitar) {
        if (e.string === undefined) {
            const reserved = occupied.get(e.tick) || [];
            const unavailable = [1, 2, 3, 4, 5, 6].filter(str => ringing[str] > e.tick || reserved.includes(str));
            const pos = fingering(e.pitch, capo, unavailable);
            if (pos) {
                e.string = pos.string;
                e.fret = pos.fret;
                e.slot = 6 - pos.string;
                e.symbol = String(pos.string);
            }
            else {
                const index = floorIndex(score.bars, e.tick, b => b.tick);
                warn('第 ' + (index + 1) + ' 小节 guitar @' + (e.tick - score.bars[index].tick) + ' 无可用弦位，保留实音');
            }
        }
        if (e.string)
            ringing[e.string] = e.endTick;
    }
    score.events.sort((a, b) => a.tick - b.tick || a.track - b.track || a.slot - b.slot);
    const slots = new Map();
    for (const event of score.events) {
        const id = event.track * 256 + event.slot, prev = slots.get(id);
        if (prev && prev.endTick > event.tick) {
            const bar = floorIndex(score.bars, event.tick, b => b.tick);
            const where = '第 ' + (bar + 1) + ' 小节 ' + exports.TRACKS[event.track] + ' @' + (event.tick - score.bars[bar].tick);
            assert(prev.tick !== event.tick, where + ' 同一音位重复发声');
            if (event.track !== 1 && (event.track !== 0 || (event.string && prev.symbol === String(event.string) && event.symbol === String(event.string) && spec.bars[bar].guitar))) {
                warn(where + ' 重拨前音，前音在此处截止');
            }
            prev.endTick = event.tick;
            prev.end = event.time;
        }
        slots.set(id, event);
        if (event.track === 0 && event.symbol) {
            const bar = score.bars[floorIndex(score.bars, event.tick, b => b.tick)];
            const offset = event.tick - bar.tick;
            bar.pattern.push(offset + '/' + event.symbol);
        }
    }
    for (const b of score.bars) {
        const signals = b.pattern.map(v => v.split('/'));
        const grid = signals.every(s => Number(s[0]) % 120 === 0) ? 120 : signals.every(s => Number(s[0]) % 160 === 0) ? 160 : 0;
        if (grid) {
            b.pattern = Array(b.ticks / grid).fill('·');
            b.points = b.pattern.map((_, j) => b.tick + j * grid);
            for (const [at, sym] of signals) {
                const idx = Number(at) / grid;
                b.pattern[idx] = b.pattern[idx] === '·' ? sym : '和';
            }
        }
        else {
            b.points = signals.map(s => Number(s[0]) + b.tick);
            b.pattern = signals.map(s => s[1]);
        }
    }
    if (!score.events.some(e => e.track !== 3))
        warn('仅有节拍，无演奏音符');
    if (!score.events.some(e => e.track === 4))
        warn('未提供主旋律，未自动创作');
    return { song, warnings };
}
