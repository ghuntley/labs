// The score: a tense D-minor battle theme in two intensities and a quiet air for the title.
import * as S from './synth.mjs';
const { Mix, taiko, frame, snare, shaker, anvil, cymbal, boom, strings, stacc, brass, choir, sub, chime, pluck, mtof, rnd } = S;

const cache = new Map();
const C = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
// i - VI - iv - V, i - VI - bII - V
const PROG = [[50, [50, 53, 57]], [46, [50, 53, 58]], [43, [50, 55, 58]], [45, [49, 52, 57]], [50, [50, 53, 57]], [46, [50, 53, 58]], [51, [51, 55, 58]], [45, [49, 52, 57]]];
const THEME = [ // [beat, midi, beats] over 8 bars
  [0, 62, 1.5], [1.5, 62, 0.5], [2, 65, 1], [3, 64, 1], [4, 62, 3], [7, 58, 1], [8, 67, 1.5], [9.5, 65, 0.5], [10, 62, 1], [11, 58, 1], [12, 61, 2], [14, 64, 2],
  [16, 69, 1.5], [17.5, 69, 0.5], [18, 70, 1], [19, 69, 1], [20, 65, 3], [23, 62, 1], [24, 63, 1.5], [25.5, 67, 0.5], [26, 70, 2], [28, 69, 3], [31, 61, 1]];
const THEME2 = [[0, 74, 2], [2, 72, 1], [3, 69, 1], [4, 70, 2], [6, 74, 2], [8, 70, 1.5], [9.5, 69, 0.5], [10, 67, 2], [12, 69, 2], [14, 73, 2],
  [16, 74, 1.5], [17.5, 76, 0.5], [18, 77, 2], [20, 77, 1], [21, 74, 1], [22, 70, 2], [24, 75, 2], [26, 74, 1], [27, 70, 1], [28, 73, 4]];

export function battle(m, t0, bars, { bpm = 132, fury = false, from = 0, lead = true, drums = 1, full = 1 } = {}) {
  const B = 60 / bpm, s16 = B / 4;
  for (let bar = 0; bar < bars; bar++) {
    const n = bar + from, [root, ch] = PROG[n % 8], T = t0 + bar * 4 * B, sect = Math.floor(n / 8) % 2;
    // ostinato in 3+3+2
    const pat = fury ? [0, 12, 7, 0, 12, 7, 0, 12, 0, 12, 7, 0, 12, 7, 10, 12] : [0, -1, 0, 12, -1, 0, 7, -1, 0, -1, 0, 12, -1, 0, 7, 12];
    pat.forEach((iv, i) => {
      if (iv < 0) return;
      let note = root + 12 + iv; if (iv === 10 || (iv === 7 && root === 51)) note = ch[2] + 12; if (iv === 7) note = ch.find((c) => (c - root + 24) % 12 === 7) ? root + 19 : ch[1] + 12;
      const acc = [0, 3, 6, 8, 11, 14].includes(i) ? 1 : 0.6;
      m.add(C(`st${note}`, () => stacc(note, 0.14, 2600)), T + i * s16, 0.32 * acc * full, -0.35, 0.25);
      if (fury || sect) m.add(C(`sh${note}`, () => stacc(note + 12, 0.1, 3500)), T + i * s16, 0.13 * acc * full, 0.4, 0.3);
    });
    for (const i of [0, 3, 6, 8, 11, 14]) m.add(C(`lo${root}`, () => stacc(root - 12 < 36 ? root : root - 12, 0.2, 1200)), T + i * s16, 0.5 * full, 0, 0.1);
    m.add(C(`sub${root}${bpm}`, () => sub(root - 12 < 33 ? root : root - 12, 4 * B * 0.95, 0.02)), T, 0.16 * full, 0, 0);
    ch.forEach((c, i) => {
      m.add(C(`pad${c}${bpm}`, () => strings(c + 12, 4 * B, { a: 0.25, r: 0.4, cut: 1800 })), T, 0.13 * full, (i - 1) * 0.5, 0.5);
      if (fury || sect) m.add(C(`ch${c}${bpm}`, () => choir(c + 12, 4 * B, { a: 0.3, r: 0.5 })), T, (fury ? 0.2 : 0.13) * full, (i - 1) * 0.6, 0.6);
    });
    if (fury) for (const i of [0, 6, 12]) ch.forEach((c) => m.add(C(`bs${c}`, () => brass(c, 0.18, { a: 0.015, r: 0.12, cut: 2500 })), T + i * s16, 0.13, 0.2, 0.3));
    // drums
    const K = (i, v, f = 62) => m.add(C(`tk${f}`, () => taiko(1, f)), T + i * s16, v * 0.75 * drums, (f - 70) / 40, 0.3);
    K(0, 1); K(3, 0.6, 70); K(6, 0.8); K(8, 0.9); K(11, 0.6, 70); K(14, fury ? 0.8 : 0.5, 78);
    if (fury) { K(10, 0.5, 84); for (let i = 0; i < 16; i += 2) m.add(C('shk', () => shaker(1)), T + (i + 1) * s16, 0.12 * drums, 0.5, 0.1); }
    for (const i of [4, 12]) m.add(C(fury ? 'sn' : 'fr', () => fury ? snare(1) : frame(1, 200)), T + i * s16, (fury ? 0.32 : 0.35) * drums, 0.15, 0.4);
    for (const i of [2, 7, 10, 15]) m.add(C('fr2', () => frame(1, 260)), T + i * s16, 0.16 * drums, -0.4, 0.2);
    if (n % 4 === 3) for (let i = 12; i < 16; i++) K(i, 0.45 + (i - 12) * 0.12, 90 - (i - 12) * 8);
    if (n % 8 === 0) { m.add(C('cym', () => cymbal(3)), T, 0.16 * drums, 0.3, 0.4); if (fury) m.add(C('boom', () => boom(1, 2.5)), T, 0.5 * drums, 0, 0.2); }
    if (fury && n % 2 === 1) m.add(C('anv', () => anvil(1, 587)), T + 14 * s16, 0.08, 0.6, 0.5);
    if (lead && n % 8 === 0 || (lead && bar === 0)) {
      const th = sect ? THEME2 : THEME, off = (n % 8) * 4;
      for (const [b, note, l] of th) {
        if (b < off || (b - off) >= (bars - bar) * 4) continue;
        const at = T + (b - off) * B, len = l * B * 0.95, lo = sect ? note - 12 : note;
        m.add(brass(lo, len, { cut: fury ? 2800 : 2000 }), at, 0.3, -0.1, 0.45);
        m.add(brass(lo - 12, len, { cut: 1200 }), at, 0.2, 0.15, 0.4);
        if (fury || sect) m.add(strings(lo + 12, len, { a: 0.05, cut: 4000 }), at, 0.16, 0.3, 0.5);
      }
    }
  }
  return bars * 4 * B;
}

export function calm(m, t0, bars, bpm = 60) {
  const B = 60 / bpm;
  const prog = [PROG[0], PROG[1], PROG[0], PROG[3], PROG[0], PROG[1], PROG[6], PROG[3]];
  for (let bar = 0; bar < bars; bar++) {
    const [root, ch] = prog[bar % 8], T = t0 + bar * 4 * B;
    m.add(strings(root - 12 < 36 ? root : root - 12, 4 * B, { a: 1.2, r: 1.5, cut: 500 }), T, 0.35, 0, 0.4);
    ch.forEach((c, i) => m.add(choir(c, 4 * B, { a: 1.5, r: 1.5, vowel: 1 }), T, 0.16, (i - 1) * 0.6, 0.8));
    m.add(C('tk50', () => taiko(1, 50, 2)), T, 0.4, 0, 0.6);
    if (bar % 2) m.add(C('tk50', () => taiko(1, 50, 2)), T + 2.5 * B, 0.22, 0.2, 0.6);
    [0, 1.5, 2, 3].forEach((b, i) => { if ((bar + i) % 3 !== 2) m.add(pluck(2.5, mtof(ch[(i + bar) % 3] + 12), 0.997, 0.35), T + b * B, 0.3, i % 2 ? 0.4 : -0.4, 0.6); });
  }
  [[4, 69, 2], [6, 70, 1], [7, 69, 1], [8, 65, 3], [12, 64, 3], [20, 74, 2], [22, 72, 1], [23, 70, 1], [24, 70, 2], [26, 67, 2], [28, 69, 4]].forEach(([b, n, l]) => { if (b < bars * 4) m.add(S.flute(n, l * B * 0.95), t0 + b * B, 0.12, 0.1, 0.8); });
  return bars * 4 * B;
}

function loop(name, len, fill, meta) {
  const m = new Mix(len + 6); fill(m);
  const ch = m.done({ wrap: len, wet: 1.1, level: 0.8 });
  const pad = Math.round(0.25 * S.SR);
  const padded = ch.map((c) => { const o = new Float32Array(c.length + pad * 2); o.set(c.subarray(c.length - pad), 0); o.set(c, pad); o.set(c.subarray(0, pad), pad + c.length); return o; });
  S.mp3(`assets/sound/${name}.mp3`, padded, '128k');
  meta[name] = ch[0].length / S.SR;
  console.log(name, meta[name]);
}
if (process.argv[1].endsWith('music.mjs')) {
  const which = process.argv[2], meta = {};
  S.reseed(7);
  if (which === 'calm') loop('music_calm', 32, (m) => calm(m, 0, 8), meta);
  if (which === 'battle') loop('music_battle', 16 * 4 * 60 / 132, (m) => battle(m, 0, 16), meta);
  if (which === 'fury') loop('music_fury', 16 * 4 * 60 / 144, (m) => battle(m, 0, 16, { bpm: 144, fury: true }), meta);
}
