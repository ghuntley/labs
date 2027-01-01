// Original compositions for Kesarabad's airwaves, rendered by the software studio.
import { Track, drums, pluck, voice, fm, reverb, echo, master, duck, mtof, reseed, filter, noise } from './synth.js';

const SC = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10],
  bhairav: [0, 1, 4, 5, 7, 8, 11], phryg: [0, 1, 4, 5, 7, 8, 10], mixo: [0, 2, 4, 5, 7, 9, 10], harm: [0, 2, 3, 5, 7, 8, 11],
};
const deg = (root, sc, d) => { const s = SC[sc], n = s.length; return root + s[((d % n) + n) % n] + 12 * Math.floor(d / n); };

// "0 . 2 4 - 3" : numbers are scale degrees, '-' holds, '.' rests. Each token is one step.
function parse(str) {
  const out = []; let i = 0;
  for (const tok of str.trim().split(/\s+/)) {
    if (tok === '|') continue;
    if (tok === '-') { if (out.length && out[out.length - 1].end === i) { out[out.length - 1].len++; out[out.length - 1].end++; } }
    else if (tok !== '.') out.push({ d: parseInt(tok), at: i, len: 1, end: i + 1, acc: tok.endsWith('!') });
    i++;
  }
  out.steps = i; return out;
}

class Song {
  constructor(bpm, bars, sr, seed = 1) {
    reseed(seed);
    this.sr = sr; this.bpm = bpm; this.beat = 60 / bpm; this.step = this.beat / 4; this.bars = bars;
    this.len = bars * 16 * this.step;
    this.bus = {}; this.cache = new Map();
  }
  b(name) { return (this.bus[name] ||= new Track(this.len, this.sr)); }
  t(step) { return step * this.step; }
  once(key, fn) { let v = this.cache.get(key); if (!v) this.cache.set(key, (v = fn())); return v; }
  hit(bus, key, fn, step, gain = 1, pan = 0, swing = 0) { this.b(bus).add(this.once(key, fn), this.t(step) + (step % 2 ? swing * this.step : 0), gain, pan); }
  /** pattern string over 16ths: x = hit, X = accent, o = ghost, . = rest */
  pat(bus, key, fn, pattern, bar, gain = 1, pan = 0, swing = 0, rep = 1) {
    const p = pattern.replace(/[\s|]/g, '');
    for (let r = 0; r < rep; r++) for (let i = 0; i < p.length; i++) {
      const c = p[i]; if (c === '.') continue;
      this.hit(bus, key, fn, bar * 16 + r * p.length + i, gain * (c === 'X' ? 1.3 : c === 'o' ? 0.45 : 1), pan, swing);
    }
  }
  mel(bus, str, bar, root, sc, inst, { gain = 1, pan = 0, div = 2, legato = 0.95, glide = false, swing = 0, oct = 0 } = {}) {
    const notes = typeof str === 'string' ? parse(str) : str;
    let prev = 0, prevEnd = -9;
    for (const n of notes) {
      const m = deg(root, sc, n.d) + oct, st = bar * 16 + n.at * div, dur = n.len * div * this.step * legato;
      const from = glide && prev && n.at - prevEnd < 0.5 && Math.abs(prev - m) <= 5 ? mtof(prev) : 0;
      const key = `${inst.name}${m}_${dur.toFixed(3)}_${from.toFixed(1)}`;
      const buf = this.once(key, () => inst(this.sr, mtof(m), dur, from));
      this.b(bus).add(buf, this.t(st) + ((n.at * div) % 4 === 2 || (div === 1 && n.at % 2) ? swing * this.step : 0), gain * (n.acc ? 1.25 : 1), pan);
      prev = m; prevEnd = n.end;
    }
    return notes.steps * div / 16;
  }
  chord(bus, midis, step, len, inst, gain = 1, spread = 0.5) {
    const dur = len * this.step;
    midis.forEach((m, i) => this.b(bus).add(this.once(`${inst.name}${m}_${dur.toFixed(3)}`, () => inst(this.sr, mtof(m), dur, 0)), this.t(step), gain, midis.length > 1 ? (i / (midis.length - 1) - 0.5) * 2 * spread : 0));
  }
  /** Level each stem to its target loudness (dB, measured only while it plays) and sum. */
  out(levels, gain = 1) {
    const o = new Track(this.len, this.sr), win = 2048;
    for (const k in this.bus) {
      const B = this.bus[k]; let sum = 0, cnt = 0, top = 0; const e = [];
      for (let i = 0; i + win <= B.n; i += win) { let s = 0; for (let j = i; j < i + win; j++) s += B.L[j] * B.L[j] + B.R[j] * B.R[j]; s /= win * 2; e.push(s); if (s > top) top = s; }
      for (const s of e) if (s > top * 0.02) { sum += s; cnt++; }
      if (!cnt) continue;
      o.mix(B, Math.min(30, 10 ** ((levels[k] ?? -24) / 20) / Math.sqrt(sum / cnt)));
    }
    return master(o, gain);
  }
}

// ---------------------------------------------------------------- the band
const I = {
  sitar: (sr, f, d) => pluck(sr, f, Math.max(0.9, d + 0.5), { damp: 0.9975, bright: 0.85, buzz: 0.9, pick: 0.3 }),
  tumbi: (sr, f) => pluck(sr, f, 0.35, { damp: 0.994, bright: 0.95, buzz: 0.5, pick: 0.2 }),
  santoor: (sr, f) => { const a = pluck(sr, f, 1.1, { damp: 0.997, bright: 0.8, pick: 0.25 }), b = pluck(sr, f * 1.004, 1.1, { damp: 0.997, bright: 0.7, pick: 0.4 }); for (let i = 0; i < a.length; i++) a[i] = (a[i] + b[i]) * 0.6; return a; },
  guitar: (sr, f, d) => pluck(sr, f, Math.min(1.2, d + 0.25), { damp: 0.995, bright: 0.55, pick: 0.4 }),
  muted: (sr, f) => pluck(sr, f, 0.16, { damp: 0.985, bright: 0.7, pick: 0.3 }),
  shehnai: (sr, f, d, from) => { const v = voice(sr, f, d, { wave: 'reed', a: 0.03, d: 0.1, s: 0.85, r: 0.07, cut: 3800, q: 1.6, vib: 0.012, vibHz: 6, vibDelay: 0.12, from, glide: 0.07, breath: 0.03 }); const w = filter(v.slice(), 'bp', 1500, 1.2, sr); for (let i = 0; i < v.length; i++) v[i] = v[i] * 0.45 + w[i] * 1.3; return v; },
  flute: (sr, f, d, from) => voice(sr, f, d, { wave: 'flute', a: 0.06, d: 0.15, s: 0.8, r: 0.15, cut: 5000, vib: 0.008, vibHz: 5, vibDelay: 0.2, from, glide: 0.09, breath: 0.05 }),
  strings: (sr, f, d, from) => voice(sr, f, d, { wave: 'super', detune: 0.008, a: 0.05, d: 0.2, s: 0.8, r: 0.18, cut: 3200, vib: 0.006, from, glide: 0.05 }),
  pad: (sr, f, d) => voice(sr, f, d, { wave: 'super', detune: 0.01, a: 0.35, d: 0.3, s: 0.8, r: 0.5, cut: 1300 }),
  brass: (sr, f, d, from) => voice(sr, f, d, { wave: 'super', detune: 0.006, a: 0.025, d: 0.12, s: 0.7, r: 0.08, cut: 4200, cutEnd: 1800, q: 1.2, vib: 0.006, vibDelay: 0.2, from, glide: 0.04 }),
  harmonium: (sr, f, d) => voice(sr, f, d, { wave: 'sq', pw: 0.4, a: 0.04, d: 0.1, s: 0.9, r: 0.08, cut: 1800, q: 1, trem: 0.08 }),
  bass: (sr, f, d) => voice(sr, f, d, { wave: 'saw', a: 0.005, d: 0.15, s: 0.6, r: 0.05, cut: 1400, cutEnd: 320, q: 1.4 }),
  sub: (sr, f, d, from) => voice(sr, f, d, { wave: 'tri', a: 0.005, d: 0.3, s: 0.7, r: 0.08, cut: 600, drive: 2.2, from, glide: 0.08 }),
  round: (sr, f, d) => voice(sr, f, d, { wave: 'tri', a: 0.008, d: 0.2, s: 0.5, r: 0.06, cut: 900, drive: 1.3 }),
  keys: (sr, f, d) => fm(sr, f, d + 0.4, { ratio: 1, index: 1.6, dec: 0.9, idec: 0.25 }),
  bell: (sr, f) => fm(sr, f, 1.2, { ratio: 3.5, index: 2, dec: 0.4, idec: 0.3 }),
  clav: (sr, f, d) => voice(sr, f, Math.min(d, 0.12), { wave: 'sq', pw: 0.2, a: 0.002, d: 0.08, s: 0.3, r: 0.03, cut: 5000, cutEnd: 1200, q: 2 }),
  lead: (sr, f, d, from) => voice(sr, f, d, { wave: 'super', detune: 0.012, a: 0.005, d: 0.15, s: 0.6, r: 0.1, cut: 6000, cutEnd: 2200, q: 1.3, from, glide: 0.04, vib: 0.005 }),
  drone: (sr, f, d) => voice(sr, f, d, { wave: 'super', detune: 0.004, a: 0.8, d: 0.5, s: 0.9, r: 0.8, cut: 700 }),
};
const D = (name, o) => (sr) => drums[name](sr, o);
const kit = (S) => (name, o, tag = '') => [`${name}${tag}`, () => D(name, o)(S.sr)];

// ---------------------------------------------------------------- 1. Dhol Boulevard: bhangra house
function bhangra(sr, v = 0) {
  const S = new Song(124, 16, sr, 11 + v), K = kit(S);
  const root = v ? 62 : 57, sc = v ? 'dorian' : 'phryg';
  const kick = K('kick', { f0: 160, f1: 50, dec: 0.3 }), dha = K('dha', { f: 90 }), dha2 = K('dha', { f: 110, dec: 0.25 }, '2'), tak = K('tak', {}), tak2 = K('tak', { f: 560, dec: 0.06 }, '2');
  const clap = K('clap'), hat = K('hat', { dec: 0.05 }), shk = K('shaker');
  const kicks = [];
  const prog = v ? [0, 0, 3, 4] : [0, 0, 1, 0];
  for (let bar = 0; bar < 16; bar++) {
    const intro = bar < 2, fill = bar % 4 === 3, brk = bar === 8 || bar === 9;
    if (!brk) { S.pat('drm', ...kick, 'x...x...x...x...', bar, 0.9); for (let i = 0; i < 4; i++) kicks.push(S.t(bar * 16 + i * 4)); }
    // the galloping chaal
    S.pat('dhol', ...dha, 'X..x..x.X..x..x.', bar, 0.75, -0.15, 0.12);
    S.pat('dhol', ...tak, fill ? '..x.x.xx..x.xxxx' : '..X..x.x..X..x.x', bar, 0.5, 0.25, 0.12);
    S.pat('dhol', ...tak2, '.o.o.o.o.o.o.o.o', bar, 0.5, 0.4, 0.12);
    if (fill) S.pat('dhol', ...dha2, '........x.x.xxxx', bar, 0.6, -0.2);
    if (!intro) { S.pat('drm', ...clap, '....x.......x...', bar, 0.55); S.pat('drm', ...hat, '..x...x...x...x.', bar, 0.35, 0.3); }
    S.pat('drm', ...shk, 'xoxoxoxoxoxoxoxo', bar, 0.25, -0.4);
    const c = prog[bar % 4];
    if (!intro && !brk) S.mel('bass', `${c} . ${c} ${c + 7} . ${c} . ${c} ${c} . ${c} ${c + 7} . ${c} ${c + 4} .`, bar, root - 24, sc, I.bass, { div: 1, gain: 0.8, legato: 0.9 });
    if (bar >= 4) S.chord('pad', [0, 2, 4].map((d) => deg(root, sc, c + d)), bar * 16, 15, I.pad, 0.16);
  }
  // tumbi riff, the one-string hook
  const riff = v ? '7 . 7 9 . 7 6 . 7 . 4 . 6 . 4 .' : '7 . 7 8 . 7 9 . 7 . 8 7 . 6 4 .';
  const riff2 = v ? '7 . 7 9 . 10 9 . 7 . 6 . 4 . 2 .' : '9 . 9 10 . 9 8 . 7 . 8 7 . 8 7 .';
  for (let bar = 0; bar < 16; bar++) if (bar < 8 || bar >= 10) S.mel('riff', bar % 2 ? riff2 : riff, bar, root, sc, I.tumbi, { div: 1, gain: 0.5, pan: -0.3, swing: 0.1 });
  const A = v ? '4 - 4 5 7 - 6 5 | 4 - 2 - 3 2 1 - | 3 - 3 4 5 - 7 - | 8 - 7 6 4 - - .' : '4 - 4 5 4 - 2 1 | 2 - 4 - - - . . | 4 5 7 - 8 7 5 4 | 5 - 4 2 1 - 0 -';
  const B = v ? '7 - 9 - 10 9 7 - | 6 - 7 - 4 - - . | 5 5 7 - 8 7 5 4 | 6 - - 7 8 - - .' : '7 - 7 8 9 - 8 7 | 8 - 7 - 5 - - . | 5 6 7 8 7 5 4 2 | 4 - - - 4 . 4 .';
  S.mel('lead', A, 4, root, sc, I.shehnai, { gain: 0.5, glide: true, pan: 0.1 });
  S.mel('lead', v ? '2 - 4 - - - - - | 3 - 1 - - - - -' : '1 - 2 - 4 - - - | 5 - 4 - 2 - 1 -', 8, root, sc, I.flute, { gain: 0.5, glide: true, oct: 12 });
  S.mel('lead', B, 10, root, sc, I.shehnai, { gain: 0.5, glide: true, pan: 0.1 });
  S.mel('lead', B, 10, root, sc, I.lead, { gain: 0.16, oct: 12, pan: -0.2 });
  S.mel('lead', '7 . 7 . 9 - 7 - | 8 - 7 - 4 - - -', 14, root, sc, I.brass, { gain: 0.3 });
  S.hit('drm', 'crash', () => drums.crash(sr), 64, 0.3); S.hit('drm', 'crash', () => drums.crash(sr), 160, 0.3);
  duck(S.b('pad'), kicks, 0.6); duck(S.b('bass'), kicks, 0.4, 0.12);
  echo(S.b('riff'), S.beat * 0.75, 0.3, 0.25);
  reverb(S.b('lead'), { wet: 0.5 }); reverb(S.b('dhol'), { wet: 0.18, size: 0.5 });
  return S.out({ drm: -17, dhol: -16, bass: -20, pad: -29, riff: -22, lead: -19 });
}

// ---------------------------------------------------------------- 2. Retro Raja: 70s filmi funk
function filmi(sr, v = 0) {
  const S = new Song(v ? 108 : 116, 16, sr, 23 + v), K = kit(S);
  const root = v ? 60 : 64, sc = v ? 'mixo' : 'harm';
  const kick = K('kick', { f0: 120, f1: 55, dec: 0.22 }), sn = K('snare', { dec: 0.14 }), hat = K('hat', { dec: 0.03 }), oh = K('hat', { dec: 0.15 }, 'o');
  const na = K('na', { f: mtof(root + 12) > 400 ? mtof(root) : mtof(root + 12), dec: 0.3 }), ge = K('ghe', { f: 100 }), tin = K('na', { f: 300, dec: 0.12, open: 0.5 }, 't');
  const prog = v ? [0, 6, 3, 0, 0, 6, 3, 4] : [0, 0, 3, 4, 0, 5, 3, 4];
  for (let bar = 0; bar < 16; bar++) {
    const c = prog[bar % 8], lite = bar >= 8 && bar < 10;
    if (!lite) {
      S.pat('drm', ...kick, 'x.....x.x.x.....', bar, 0.9);
      S.pat('drm', ...sn, bar % 4 === 3 ? '....X..o....XoXX' : '....X..o.o..X..o', bar, 0.6);
      S.pat('drm', ...hat, 'xoxoxoxoxoxoxo..', bar, 0.35, 0.3); S.pat('drm', ...oh, '..............x.', bar, 0.3, 0.3);
    }
    S.pat('perc', ...na, 'x..x..x...x..x..', bar, 0.35, -0.5); S.pat('perc', ...ge, 'x.....x.x.......', bar, 0.5, -0.4); S.pat('perc', ...tin, '..x..x.x...x..xx', bar, 0.3, -0.5);
    const r = c > 4 ? c - 7 : c;
    S.mel('bass', lite ? `${r} - - - - - ${r + 4} -` : `${r} . ${r + 7} ${r} . ${r} ${r + 4} . ${r} . . ${r + 7} . ${r + 6} ${r + 4} ${r + 2}`, bar, root - 24, sc, I.round, { div: lite ? 2 : 1, gain: 1 });
    const ch = [0, 2, 4, 6].map((d) => deg(root, sc, c + d - (c > 3 ? 7 : 0)));
    if (!lite) for (const st of [2, 3, 6, 10, 11, 14]) S.chord('gtr', ch.slice(0, 3).map((m) => m), bar * 16 + st, 1, st % 4 === 2 ? I.clav : I.muted, 0.22, 0.6);
    S.chord('str', ch.slice(0, 3).map((m) => m + 12), bar * 16, 16, I.pad, lite ? 0.2 : 0.11);
    if (bar % 2 === 1 && !lite) { S.chord('brass', ch.slice(0, 3), bar * 16 + 12, 1.5, I.brass, 0.16); S.chord('brass', ch.slice(0, 3), bar * 16 + 14, 2, I.brass, 0.2); }
  }
  const A = v ? '4 . 4 5 4 2 0 - | 1 - 2 - 1 . -1 - | 3 . 3 4 5 - 4 3 | 2 - - - . . 2 3 | 4 . 4 5 7 - 6 4 | 6 - 5 - 4 . 3 - | 3 4 5 3 2 - 1 - | 1 - - - - - . .'
    : '0 2 4 - 4 . 5 4 | 3 2 1 2 0 - - . | 3 3 5 - 7 . 6 5 | 4 - - 6 8 - - . | 7 . 7 6 7 4 - 2 | 5 - 4 5 7 - 5 - | 3 4 5 3 2 1 2 3 | 4 - - - - - . .';
  S.mel('lead', A, 0, root, sc, I.strings, { gain: 0.42, glide: true });
  S.mel('lead', A, 0, root, sc, I.brass, { gain: 0.14, oct: -12, pan: 0.3 });
  const B = v ? '7 - - 6 4 - - - | 3 - 4 - 6 - - - | 5 4 3 - 2 - 3 4 | 4 - - - . . . . | 2 4 7 - 6 - 4 - | 3 - 6 - 8 - - - | 7 6 5 4 3 2 3 - | 4 - - - 6 - - -'
    : '4 - - - 5 4 2 - | 1 - 2 - - - - - | 3 - 2 3 5 - - 3 | 4 - - - - - . . | 7 6 7 - 9 - 8 7 | 7 - 5 - - - 4 5 | 5 - 3 - 5 - 7 - | 6 - - - 8 - 6 -';
  const half = parse(B), first = Object.assign(half.filter((n) => n.at < 32), { steps: 32 });
  S.mel('lead', first, 8, root, sc, I.flute, { gain: 0.5, glide: true, oct: 12 });
  const rest = Object.assign(half.filter((n) => n.at >= 32).map((n) => ({ ...n, at: n.at - 32, end: n.end - 32 })), { steps: 32 });
  S.mel('lead', rest, 12, root, sc, I.sitar, { gain: 0.55 });
  S.mel('lead', rest, 12, root, sc, I.strings, { gain: 0.25, oct: 12 });
  S.hit('drm', 'crash', () => drums.crash(sr), 0, 0.3); S.hit('drm', 'crash', () => drums.crash(sr), 160, 0.3);
  reverb(S.b('lead'), { wet: 0.55, size: 0.85 }); reverb(S.b('brass'), { wet: 0.4 }); reverb(S.b('drm'), { wet: 0.12, size: 0.4 });
  return S.out({ drm: -18, perc: -24, bass: -19, gtr: -25, str: -29, brass: -23, lead: -18 });
}

// ---------------------------------------------------------------- 3. Monsoon Lo-fi
function lofi(sr, v = 0) {
  const S = new Song(78, 12, sr, 37 + v), K = kit(S);
  const root = v ? 62 : 65, sc = v ? 'major' : 'dorian';
  const kick = K('kick', { f0: 100, f1: 46, dec: 0.3, click: 0.1 }), sn = K('snare', { dec: 0.12, f: 170 }), hat = K('hat', { dec: 0.025 });
  const na = K('na', { f: mtof(root), dec: 0.4 }), ge = K('ghe', { f: 85, rise: 0.35 });
  const prog = v ? [0, 5, 3, 4] : [0, 3, 6, 4];
  const sw = 0.28;
  for (let bar = 0; bar < 12; bar++) {
    const c = prog[bar % 4], r = c > 3 ? c - 7 : c;
    if (bar >= 1) {
      S.pat('drm', ...kick, 'x......x..x.....', bar, 0.9, 0, sw); S.pat('drm', ...sn, '....x.......x..o', bar, 0.4, 0, sw); S.pat('drm', ...hat, 'x.o.x.o.x.o.x.oo', bar, 0.3, 0.3, sw);
    }
    S.pat('perc', ...na, '..x..x....x..x.x', bar, 0.22, 0.5, sw); S.pat('perc', ...ge, 'x.....x.........', bar, 0.35, 0.4, sw);
    const ch = [0, 2, 4, 6, 8].map((d) => deg(root - 12, sc, c + d) - (c > 3 ? 12 : 0));
    ch.forEach((m, i) => S.chord('keys', [m], bar * 16 + i * 0.35, 10, I.keys, 0.2));
    S.chord('keys', ch.slice(1, 4), bar * 16 + 11, 4, I.keys, 0.12);
    S.mel('bass', `${r} - - . . . ${r} - - - . . ${r + 4} - . .`, bar, root - 24, sc, I.sub, { div: 1, gain: 0.55 });
    if (bar % 2 === 0) for (let i = 0; i < 6; i++) S.chord('sant', [deg(root + 12, sc, r + [0, 2, 4, 7, 4, 2][i])], bar * 16 + 8 + i, 2, I.santoor, 0.1);
  }
  const A = v ? '. . 4 - 5 4 2 - | - - 1 - 2 - - . | . . 3 4 5 - 7 - | 6 - - 4 - - . . | . . 4 - 5 7 9 - | 8 - 7 - 5 - - . | 3 - 4 5 4 - 2 - | 1 - - - - - . .'
    : '. 4 - 3 4 - 6 - | 5 - - - 3 - . . | . 3 4 - 6 - 8 7 | 6 - - - - - . . | . 7 - 6 4 - 3 4 | 5 - 3 - 2 - - . | 1 2 3 - 4 - 3 1 | 0 - - - - - . .';
  S.mel('lead', A, 2, root, sc, v ? I.sitar : I.flute, { gain: v ? 0.5 : 0.42, glide: !v, oct: v ? 0 : 12 });
  S.mel('lead', '4 - 2 - 4 - 7 - | 6 - - - 4 - - -', 10, root, sc, I.sitar, { gain: 0.4 });
  // rain and crackle
  const nz = S.b('noise'), n = nz.n;
  for (let i = 0; i < n; i++) { nz.L[i] = noise() * 0.05; nz.R[i] = noise() * 0.05; }
  filter(nz.L, 'bp', 2500, 0.4, sr); filter(nz.R, 'bp', 2200, 0.4, sr);
  for (let i = 0; i < n; i += 1) if (noise() > 0.9993) { const a = noise() * 0.5; for (let k = 0; k < 30 && i + k < n; k++) nz.L[i + k] += a * Math.exp(-k / 6); }
  for (const ch of [S.b('drm').L, S.b('drm').R]) filter(ch, 'lp', 5000, 0.7, sr);
  echo(S.b('lead'), S.beat * 0.75, 0.35, 0.3);
  reverb(S.b('lead'), { wet: 0.7, size: 0.95 }); reverb(S.b('keys'), { wet: 0.4 }); reverb(S.b('sant'), { wet: 0.6 });
  return S.out({ drm: -20, perc: -27, keys: -21, bass: -22, sant: -28, lead: -20, noise: -42 }, 0.85);
}

// ---------------------------------------------------------------- 4. Gully 808: desi trap
function trap(sr, v = 0) {
  const S = new Song(140, 16, sr, 51 + v), K = kit(S);
  const root = v ? 61 : 58, sc = v ? 'bhairav' : 'harm';
  const kick = K('kick', { f0: 180, f1: 45, dec: 0.25 }), sn = K('clap'), sn2 = K('snare', { dec: 0.18, f: 210 }), hat = K('hat', { dec: 0.025 }), dha = K('dha', { f: 75, dec: 0.4 }), tak = K('tak', { f: 480 });
  const prog = v ? [0, 0, 5, 4] : [0, 5, 3, 4];
  for (let bar = 0; bar < 16; bar++) {
    const c = prog[bar % 4], r = c > 3 ? c - 7 : c, drop = bar >= 4 && !(bar === 11);
    if (drop) {
      S.pat('drm', ...kick, bar % 2 ? 'x......x..x..x..' : 'x......x.x......', bar, 0.8);
      S.pat('drm', ...sn, '........X.......', bar, 0.7); S.pat('drm', ...sn2, '........x......o', bar, 0.4);
      S.pat('drm', ...hat, bar % 4 === 3 ? 'x.x.x.x.xxxx....' : bar % 2 ? 'x.x.xxx.x.x.x.xx' : 'x.x.x.x.x.xxx.x.', bar, 0.4, 0.2);
      if (bar % 4 === 3) for (let i = 0; i < 8; i++) S.b('drm').add(S.once('hat', hat[1]), S.t(bar * 16 + 12 + i * 0.5), 0.25 + i * 0.02, -0.2);
      S.pat('dhol', ...dha, 'x..x..x.........', bar, 0.5, -0.3); S.pat('dhol', ...tak, '...x..x....x.x..', bar, 0.35, 0.3);
      S.mel('bass', bar % 2 ? `${r} - - - - - . ${r} - - ${r + 7} - - ${r} - -` : `${r} - - - - - . ${r} - ${r} - - - - . .`, bar, root - 24, sc, I.sub, { div: 1, gain: 0.8, glide: true });
    }
    S.chord('pad', [0, 2, 4].map((d) => deg(root - 12, sc, c + d)), bar * 16, 16, I.pad, 0.16);
    const arp = [0, 2, 4, 7, 4, 2, 4, 6];
    for (let i = 0; i < 8; i++) if (i !== 3 || bar % 2) S.chord('arp', [deg(root + 12, sc, r + arp[(i + (bar % 2) * 2) % 8])], bar * 16 + i * 2 + (i % 4 === 3 ? 1 : 0), 2, I.bell, 0.12);
  }
  const A = v ? '0 1 2 - 2 . 3 2 | 4 - - 3 2 1 0 - | 5 - 4 5 7 - 5 4 | 4 - - - 6 - 4 - ' : '4 . 4 5 4 2 . 1 | 0 - - 2 0 -1 . . | 3 . 3 5 3 2 . 0 | 1 - - - -1 - 1 2';
  const B = v ? '7 - 8 7 6 - 4 . | 4 5 4 3 2 - - . | 5 5 7 - 9 - 8 7 | 6 - - - - - . .' : '7 . 7 6 7 - 9 . | 9 - 8 7 5 - - . | 5 . 5 7 8 7 5 3 | 4 - 6 - 8 - - -';
  S.mel('lead', A, 0, root, sc, I.sitar, { gain: 0.55 });
  S.mel('lead', A, 4, root, sc, I.sitar, { gain: 0.5 }); S.mel('lead', A, 4, root, sc, I.shehnai, { gain: 0.22, glide: true, oct: 12 });
  S.mel('lead', B, 8, root, sc, I.shehnai, { gain: 0.36, glide: true });
  S.mel('lead', A, 12, root, sc, I.sitar, { gain: 0.5 }); S.mel('lead', B, 12, root, sc, I.lead, { gain: 0.13 });
  S.hit('drm', 'crash', () => drums.crash(sr), 64, 0.35);
  echo(S.b('arp'), S.beat * 0.75, 0.4, 0.35);
  reverb(S.b('lead'), { wet: 0.45 }); reverb(S.b('arp'), { wet: 0.5 });
  return S.out({ drm: -17, dhol: -22, bass: -18, pad: -28, arp: -26, lead: -19 });
}

// ---------------------------------------------------------------- 5. Sufi Sunset: qawwali-tinged groove
function sufi(sr, v = 0) {
  const S = new Song(v ? 96 : 100, 16, sr, 71 + v), K = kit(S);
  const root = v ? 60 : 62, sc = v ? 'minor' : 'dorian';
  const dha = K('dha', { f: 100, dec: 0.25, bend: 1.3 }), tak = K('tak', { f: 380, dec: 0.1 }), clap = K('clap'), na = K('na', { f: mtof(root), dec: 0.3 }), ge = K('ghe', { f: 90 }), bell = K('bell', { f: 3200, dec: 0.08 });
  S.chord('drone', [root - 24, root - 17, root - 12], 0, 16 * 16 - 8, I.drone, 0.12);
  for (let bar = 0; bar < 16; bar++) {
    const full = bar >= 4;
    // keherwa
    S.pat('perc', ...ge, 'X.....x.x.......', bar, 0.6, -0.2); S.pat('perc', ...na, 'x.x...x...x.x.x.', bar, 0.35, 0.2); S.pat('perc', ...tak, '...x.x.x.x.x...x', bar, 0.22, 0.3);
    if (full) { S.pat('drm', ...dha, 'x..x..x...x..x..', bar, 0.6); S.pat('drm', ...clap, '..x...x...x.x.x.', bar, 0.4, 0.1); S.pat('drm', ...clap, '....x.......x...', bar, 0.3, -0.4); }
    S.pat('perc', ...bell, '..x...x...x...x.', bar, 0.25, 0.6);
    if (bar % 8 === 7) S.pat('perc', ...na, '........xxxxxxxx', bar, 0.3);
    const c = [0, 0, 6, 0, 3, 3, 4, 0][bar % 8], r = c > 4 ? c - 7 : c;
    if (full) S.mel('bass', `${r} - . ${r} . . ${r + 4} . ${r} - . . ${r + 2} . ${r + 4} .`, bar, root - 24, sc, I.round, { div: 1, gain: 0.8 });
    S.chord('harm', [0, 2, 4].map((d) => deg(root - 12, sc, c + d)), bar * 16, 15, I.harmonium, 0.07);
  }
  const A = v ? '0 1 2 - 2 2 3 2 | 4 - - - 3 2 1 - | 1 2 3 - 3 - 2 1 | 2 - 1 - 0 - - . | 4 4 5 - 4 - 3 4 | 5 - 6 5 4 - - . | 4 5 6 5 4 3 2 3 | 2 1 0 - - - - .'
    : '2 3 4 - 4 4 3 4 | 6 - 5 - 4 - - . | 3 4 3 2 1 - 2 3 | 2 - - - - - . . | 5 5 5 6 7 - 6 5 | 7 - - - 6 5 4 . | 4 6 5 4 3 2 3 4 | 1 - 2 1 0 - - .';
  const fast = v ? '7 8 7 6 7 - 4 - 4 5 6 5 4 - - - | 3 4 5 4 3 4 3 2 1 - 2 - 0 - - -' : '7 6 7 8 7 - 6 - 4 - 5 6 4 - - - | 6 5 4 3 4 5 4 3 2 - 3 2 1 - 0 -';
  S.mel('lead', fast, 0, root, sc, I.santoor, { div: 1, gain: 0.4 }); S.mel('lead', fast, 2, root, sc, I.santoor, { div: 1, gain: 0.4 });
  S.mel('lead', A, 4, root, sc, I.flute, { gain: 0.45, glide: true, oct: 12 });
  S.mel('lead', A, 4, root, sc, I.harmonium, { gain: 0.12, pan: -0.3 });
  S.mel('lead', fast, 12, root, sc, I.sitar, { div: 1, gain: 0.45 }); S.mel('lead', fast, 14, root, sc, I.shehnai, { div: 1, gain: 0.25, glide: true });
  S.mel('lead', fast, 14, root, sc, I.santoor, { div: 1, gain: 0.3, oct: 12 });
  reverb(S.b('lead'), { wet: 0.5, size: 0.9 }); reverb(S.b('drm'), { wet: 0.3 }); reverb(S.b('perc'), { wet: 0.25 });
  return S.out({ drone: -30, perc: -20, drm: -20, bass: -22, harm: -29, lead: -19 });
}

// ---------------------------------------------------------------- pursuit score, layered over the radio when the heat is on
function chase(sr) {
  const S = new Song(150, 8, sr, 99), K = kit(S), root = 57, sc = 'phryg';
  const kick = K('kick', { f0: 170, f1: 48 }), dha = K('dha', { f: 85 }), tak = K('tak', { f: 450 }), sn = K('snare', {});
  for (let bar = 0; bar < 8; bar++) {
    S.pat('drm', ...kick, 'x...x...x...x...', bar, 0.8); S.pat('drm', ...dha, 'x..x..x.x..x..x.', bar, 0.7); S.pat('drm', ...tak, bar % 4 === 3 ? 'xxxxxxxxXXXXXXXX' : 'x.xxx.xxx.xxx.xx', bar, 0.4, 0.3); S.pat('drm', ...sn, '....x.......x...', bar, 0.5);
    const c = [0, 0, 1, 0, 0, 0, 5, 4][bar], r = c > 3 ? c - 7 : c;
    S.mel('bass', Array.from({ length: 16 }, (_, i) => (i % 4 === 2 ? r + 7 : r)).join(' '), bar, root - 24, sc, I.bass, { div: 1, gain: 0.6, legato: 0.7 });
    S.mel('str', [0, 1, 2, 1, 0, 1, 4, 1, 0, 1, 2, 1, 5, 4, 2, 1].map((d) => d + r).join(' '), bar, root, sc, I.strings, { div: 1, gain: 0.3, legato: 0.6 });
    if (bar % 2 === 0) S.chord('brass', [0, 4, 7].map((d) => deg(root, sc, d)), bar * 16, 3, I.brass, 0.25);
    S.chord('brass', [0, 2, 4].map((d) => deg(root, sc, r + d)), bar * 16 + 10, 2, I.brass, 0.2);
  }
  S.mel('lead', '7 - - 8 7 - - - | 9 - 8 - 7 - - - | 8 - - 7 8 - 10 - | 9 - - - - - . .', 4, root, sc, I.shehnai, { gain: 0.35, glide: true });
  reverb(S.b('brass'), { wet: 0.4 }); reverb(S.b('lead'), { wet: 0.4 });
  return S.out({ drm: -16, bass: -21, str: -23, brass: -21, lead: -20 });
}

export const SONGS = { bhangra, filmi, lofi, trap, sufi, chase };
export function renderSong(id, variant = 0, sr = 32000) { const t = SONGS[id](sr, variant); return { L: t.L, R: t.R, sr }; }
