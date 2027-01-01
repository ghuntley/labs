// A tiny notation and arranger for writing the soundtrack by hand.
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function midi(n) {
  if (typeof n === 'number') return n;
  const m = /^([A-G])([#b]*)(-?\d)$/.exec(n);
  if (!m) throw new Error('bad note ' + n);
  let v = PC[m[1]] + 12 * (+m[3] + 1);
  for (const c of m[2]) v += c === '#' ? 1 : -1;
  return v;
}
const QUAL = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], m9: [0, 3, 7, 10, 14], maj9: [0, 4, 7, 11, 14], add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], dim: [0, 3, 6], dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], aug: [0, 4, 8], sus4: [0, 5, 7], sus2: [0, 2, 7], '7sus4': [0, 5, 7, 10], 9: [0, 4, 7, 10, 14], '7b9': [0, 4, 7, 10, 13], 5: [0, 7], mmaj7: [0, 3, 7, 11] };
const pcOf = s => { let v = PC[s[0]]; for (const c of s.slice(1)) v += c === '#' ? 1 : -1; return (v + 12) % 12; };
export function chord(name) {
  const m = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(name);
  if (!m || !QUAL[m[2]]) throw new Error('bad chord ' + name);
  const root = pcOf(m[1]);
  return { root, iv: QUAL[m[2]], bass: m[3] ? pcOf(m[3]) : root, name };
}
// "E5:1 G5:.5 A5 r:.5 [C4 E4]:2 D5:.5!"  — durations persist; ! accent, ? soft, ~ tenuto
export function parse(src) {
  const out = []; let t = 0, d = 1;
  const toks = src.replace(/\|/g, ' ').match(/\[[^\]]*\][^\s]*|\S+/g) ?? [];
  for (let tok of toks) {
    let v = 1, gate = 0;
    for (;;) { const c = tok[tok.length - 1]; if (c === '!') v = 1.25; else if (c === '?') v = 0.65; else if (c === '~') gate = 1.05; else if (c === "'") gate = 0.45; else break; tok = tok.slice(0, -1); }
    const ci = tok.lastIndexOf(':');
    if (ci > 0) { const ds = tok.slice(ci + 1); d = ds.includes('/') ? ds.split('/')[0] / ds.split('/')[1] : +ds; tok = tok.slice(0, ci); if (!(d > 0)) throw new Error('bad dur ' + ds); }
    if (tok !== 'r') {
      const ns = tok[0] === '[' ? tok.slice(1, tok.indexOf(']')).trim().split(/\s+/) : [tok];
      for (const n of ns) out.push({ t, d, m: midi(n), v, gate });
    }
    t += d;
  }
  return { notes: out, len: t };
}

export class Song {
  constructor(bpm, o = {}) { this.chords = []; this.bpm = bpm; this.ev = []; this.bar = o.bar ?? 4; this.o = o; this.cur = 0; this.swing = o.swing ?? 0; }
  sw(t) { if (!this.swing) return t; const b = Math.floor(t + 1e-6), f = t - b; return Math.abs(f - 0.5) < 0.01 ? b + 0.5 + this.swing : t; }
  n(i, t, d, m, v = 0.8, x = {}) { this.ev.push({ i, t: this.sw(t), d, m: midi(m), v, ...x }); return this; }
  // melody
  mel(i, at, src, o = {}) {
    const { notes, len } = parse(src), tr = o.tr ?? 0, vel = o.v ?? 0.8, gate = o.gate ?? 0.92;
    if (o.len && Math.abs(len - o.len) > 0.01) throw new Error(`${this.o.name}: phrase at ${at} is ${len} beats, expected ${o.len}`);
    let prev = null;
    for (const n of notes) {
      const e = { i, t: this.sw(at + n.t), d: n.d * (n.gate || gate) * (o.stretch ?? 1), m: n.m + tr, v: Math.min(1.2, vel * n.v * (1 + ((n.t * 7.3) % 1 - 0.5) * 0.08)), pan: o.pan ?? 0 };
      if (o.g) e.g = o.g;
      e.lead = 1;
      if (o.glide && prev && Math.abs(prev.t + prev.d - n.t) < 0.01 && Math.abs(prev.m - n.m) <= 7) e.from = prev.m + tr;
      this.ev.push(e); prev = n;
    }
    return at + len;
  }
  // chords: "Am F:2 G:2 C" → [{t,d,c}]
  prog(at, src, per = this.bar) {
    const out = []; let t = at;
    for (const tok of src.replace(/\|/g, ' ').trim().split(/\s+/)) { const [nm, d] = tok.split(':'); const dd = d ? +d : per; if (nm !== 'r') out.push({ t, d: dd, c: chord(nm) }); t += dd; }
    out.end = t; this.chords.push(...out); return out;
  }
  // voice-led close position around `center`
  voicing(c, center = 60, n = 3, prev) {
    const pcs = c.iv.map(i => (c.root + i) % 12);
    let use = pcs.slice(0, Math.max(n, Math.min(pcs.length, 4)));
    if (pcs.length > n) use = n === 3 && pcs.length >= 4 ? [pcs[0], pcs[1], pcs[3]] : pcs.slice(pcs.length - n);
    if (pcs.length === 5 && n === 4) use = [pcs[1], pcs[2], pcs[3], pcs[4]];
    let best = null, bs = 1e9;
    for (let inv = 0; inv < use.length; inv++) for (const base of [center - 12, center - 5, center]) {
      const v = []; let last = base - 1;
      for (let k = 0; k < use.length; k++) { const pc = use[(inv + k) % use.length]; let m = last + 1; while (m % 12 !== pc) m++; v.push(m); last = m; }
      const avg = v.reduce((a, b) => a + b) / v.length;
      let s = Math.abs(avg - center) * 1.0; if (prev) s = Math.abs(avg - center) * 0.5 + v.reduce((a, m, k) => a + Math.abs(m - (prev[k] ?? m)), 0);
      if (s < bs) { bs = s; best = v; }
    }
    return best;
  }
  pad(i, prog, o = {}) { let prev; for (const { t, d, c } of prog) { const v = this.voicing(c, o.at ?? 60, o.n ?? 3, prev); prev = v; v.forEach((m, k) => this.n(i, t, d * (o.gate ?? 1), m, (o.v ?? 0.5), { pan: (o.pan ?? 0) + (k - (v.length - 1) / 2) * (o.spread ?? 0.3) })); } return this; }
  bassNote(c, lo = 36) { let m = lo; while (m % 12 !== c.bass) m++; return m; }
  // pattern over each chord: array of [beat, dur, interval] ; interval 'c' root, 7 fifth, 12 octave, 't' third
  bass(i, prog, pat, o = {}) {
    const per = o.per ?? this.bar;
    for (const { t, d, c } of prog) {
      const r = this.bassNote(c, o.lo ?? 36);
      for (let b = 0; b < d - 1e-6; b += per) for (const [bt, du, iv = 0, vv = 1] of pat) {
        if (b + bt >= d - 1e-6) continue;
        const off = iv === 't' ? c.iv[1] : iv === 'f' ? c.iv[2] ?? 7 : iv === 's' ? c.iv[3] ?? 12 : iv;
        this.n(i, t + b + bt, Math.min(du, d - b - bt + 0.01) * (o.gate ?? 0.9), r + off, (o.v ?? 0.7) * vv, { pan: o.pan ?? 0 });
      }
    }
    return this;
  }
  // arpeggio: idx sequence into stacked chord tones
  arp(i, prog, seq, step = 0.5, o = {}) {
    for (const { t, d, c } of prog) {
      let r = o.lo ?? 48; while (r % 12 !== c.root) r++;
      const tones = []; for (let k = 0; k < 12; k++) { const iv = c.iv.slice(0, o.n ?? 4); tones.push(r + iv[k % iv.length] + 12 * Math.floor(k / iv.length)); }
      if (c.bass !== c.root) { tones[0] = this.bassNote(c, (o.lo ?? 48) - 3); }
      const cnt = Math.round(d / step);
      for (let k = 0; k < cnt; k++) { const s = seq[k % seq.length]; if (s === null || s === '.') continue; this.n(i, t + k * step, (o.hold ?? step * 1.5), tones[s], (o.v ?? 0.5) * (k % (o.acc ?? 4) === 0 ? 1.15 : 0.9), { pan: (o.pan ?? 0) + ((s % 3) - 1) * 0.15 }); }
    }
    return this;
  }
  // rhythmic chord stabs: "x..x..x." per step
  stab(i, prog, pat, step = 0.5, o = {}) {
    let prev; const P = pat.replace(/\s/g, '');
    for (const { t, d, c } of prog) {
      const v = this.voicing(c, o.at ?? 60, o.n ?? 3, prev); prev = v;
      const cnt = Math.round(d / step), g0 = Math.round((t - (o.origin ?? 0)) / step);
      for (let k = 0; k < cnt; k++) {
        const ch = P[(g0 + k) % P.length]; if (ch === '.' || ch === '-') continue;
        let len = 1; while (P[(g0 + k + len) % P.length] === '-' && k + len < cnt) len++;
        v.forEach((m, j) => this.n(i, t + k * step + (o.strum ? j * o.strum : 0), len * step * (o.gate ?? 0.8), m, (o.v ?? 0.5) * (ch === 'X' ? 1.25 : ch === 'o' ? 0.6 : 1), { pan: (o.pan ?? 0) + (j - 1) * 0.2 }));
      }
    }
    return this;
  }
  // drums: { kick: 'x...x...', snare: '....x...' }
  drums(at, beats, kit, step = 0.5, v = 0.8) {
    for (const [name, pat] of Object.entries(kit)) {
      const P = pat.replace(/[\s|]/g, ''), cnt = Math.round(beats / step);
      for (let k = 0; k < cnt; k++) { const ch = P[k % P.length]; if (ch === '.') continue; const vel = { X: 1.2, x: 0.9, o: 0.55, g: 0.3 }[ch] ?? 0.8; this.ev.push({ drum: name, t: this.sw(at + k * step), d: step, v: vel * v }); }
    }
    return this;
  }
  hit(name, t, v = 0.8) { this.ev.push({ drum: name, t, d: 1, v }); return this; }
  roll(i, t, d, m, v0 = 0.3, v1 = 0.9, rate = 0.125) { for (let x = 0; x < d; x += rate) { const v = v0 + (v1 - v0) * (x / d); if (m === null) this.hit(i, t + x, v); else this.n(i, t + x, rate * 2, m, v); } return this; }
  done(beats, loop = 0) { return { chart: this.chords, bpm: this.bpm, beats, loop, events: this.ev.filter(e => e.t < beats), gain: this.o.gain ?? 1, lead: this.o.lead, acc: this.o.acc, drums: this.o.drums, room: this.o.room, wet: this.o.wet, name: this.o.name }; }
}
