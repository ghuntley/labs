// Offline synthesiser: every sound effect is rendered to PCM here.
export const RATE = 32000;
const TAU = Math.PI * 2;
export const hz = m => 440 * 2 ** ((m - 69) / 12);
let seed = 9001;
export const reseed = s => { seed = (s * 2654435761) >>> 0 || 1; };
export const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };
const nz = () => rnd() * 2 - 1;
export const buf = sec => new Float32Array(Math.max(1, Math.ceil(sec * RATE)));

const tables = {};
function table(name, amps) {
  if (tables[name]) return tables[name];
  const N = 2048, t = new Float32Array(N + 1); let peak = 0;
  for (let i = 0; i < N; i++) { let v = 0; amps.forEach((a, k) => { v += a * Math.sin((TAU * (k + 1) * i) / N); }); t[i] = v; peak = Math.max(peak, Math.abs(v)); }
  for (let i = 0; i < N; i++) t[i] /= peak; t[N] = t[0];
  return (tables[name] = t);
}
export const WAVES = {
  sine: [1], warm: [1, 0.5, 0.3, 0.18, 0.12, 0.08, 0.05, 0.03], reed: [1, 0.05, 0.45, 0.04, 0.25, 0.02, 0.12, 0, 0.06],
  brass: [1, 0.8, 0.65, 0.5, 0.4, 0.3, 0.22, 0.16, 0.1, 0.07], buzz: [1, 0.1, 0.6, 0.1, 0.45, 0.1, 0.3, 0.1, 0.2, 0.05, 0.15],
  organ: [1, 0.7, 0.5, 0.35, 0, 0.25, 0, 0.2], flute: [1, 0.18, 0.08, 0.03], bass: [1, 0.45, 0.15, 0.05],
};

// o: {w, v, a, dec, sus, r, fm, ratio, fmDec, vib, vibHz, lp, to, curve}
export function note(out, t0, len, f, o = {}) {
  const { w = 'sine', v = 0.4, a = 0.005, dec = 4, sus = 0, r = 0.02, fm = 0, ratio = 2, fmDec = 8, vib = 0, vibHz = 5.5, lp = 0, to = 0, curve = 1 } = o;
  const tb = table(w, WAVES[w]), i0 = Math.floor(t0 * RATE), n = Math.floor(len * RATE), rn = Math.max(1, r * RATE);
  const k = lp ? 1 - Math.exp((-TAU * lp) / RATE) : 1;
  let ph = o.ph ?? 0, mp = 0, z = 0;
  const dk = Math.exp(-dec / RATE), fk = Math.exp(-fmDec / RATE); let env = 1, fe = fm;
  const an = Math.max(1, a * RATE);
  for (let i = 0; i < n; i++) {
    const j = i0 + i; if (j >= out.length) break;
    let fr = to ? f * (to / f) ** ((i / n) ** curve) : f;
    if (vib) fr *= 1 + vib * Math.sin((i / RATE) * vibHz * TAU) * Math.min(1, i / (RATE * 0.15));
    ph += fr / RATE; ph -= Math.floor(ph);
    let s;
    if (fm) { mp += (fr * ratio) / RATE; s = Math.sin(ph * TAU + fe * Math.sin(mp * TAU)); fe *= fk; }
    else { const x = ph * 2048, q = x | 0; s = tb[q] + (tb[q + 1] - tb[q]) * (x - q); }
    if (lp) { z += (s - z) * k; s = z; }
    let e;
    if (i < an) e = i / an; else { env = sus + (env - sus) * dk; e = env; }
    if (n - i < rn) e *= (n - i) / rn;
    if (j >= 0) out[j] += s * e * v;
  }
  return out;
}
// state-variable filtered noise
export function noise(out, t0, len, { v = 0.3, f = 2000, to = 0, type = 'bp', q = 1, a = 0.002, dec = 5, shape = null } = {}) {
  const i0 = Math.floor(t0 * RATE), n = Math.floor(len * RATE), damp = 1 / q; let lo = 0, bp = 0, F = 0;
  for (let i = 0; i < n; i++) {
    const j = i0 + i; if (j >= out.length) break;
    const u = i / n;
    if ((i & 15) === 0) F = Math.min(1, 2 * Math.sin((Math.PI * Math.min(7000, to ? f * (to / f) ** u : f)) / RATE));
    lo += F * bp; const hi = nz() - lo - damp * bp; bp += F * hi;
    const s = type === 'lp' ? lo : type === 'hp' ? hi : bp;
    const t = i / RATE; let e = shape ? shape(u) : (t < a ? t / a : 1) * Math.exp(-u * dec);
    if (n - i < 200) e *= (n - i) / 200;
    if (j >= 0) out[j] += s * e * v;
  }
  return out;
}
export function norm(b, peak = 0.8) { let m = 1e-6; for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i])); const g = peak / m; for (let i = 0; i < b.length; i++) b[i] *= g; return b; }

// instruments ---------------------------------------------------------
export const I = {
  rhodes: (b, t, m, len, v) => { note(b, t, len + 0.25, hz(m), { fm: 1.6, ratio: 1, fmDec: 7, v, dec: 2.6, r: 0.2 }); note(b, t, 0.25, hz(m), { fm: 0.8, ratio: 14, fmDec: 30, v: v * 0.12, dec: 14 }); },
  vibes: (b, t, m, len, v) => { note(b, t, Math.max(0.7, len + 0.4), hz(m), { fm: 0.9, ratio: 4, fmDec: 18, v, dec: 3.2, r: 0.2 }); note(b, t, 0.5, hz(m) * 4, { v: v * 0.08, dec: 12 }); },
  marimba: (b, t, m, len, v) => note(b, t, 0.4, hz(m), { fm: 1.4, ratio: 4, fmDec: 40, v: v * 1.2, dec: 11 }),
  pizz: (b, t, m, len, v) => note(b, t, 0.28, hz(m), { w: 'warm', v, dec: 16, lp: 2200, a: 0.003 }),
  bass: (b, t, m, len, v) => { note(b, t, len, hz(m), { w: 'bass', v, dec: 3, sus: 0.35, a: 0.008, r: 0.05 }); note(b, t, 0.08, hz(m) * 2, { v: v * 0.2, dec: 40 }); },
  sbass: (b, t, m, len, v) => note(b, t, len, hz(m), { w: 'brass', v: v * 0.8, dec: 7, sus: 0.3, lp: 900, r: 0.03 }),
  flute: (b, t, m, len, v) => { note(b, t, len + 0.05, hz(m), { w: 'flute', v: v * 0.8, a: 0.04, dec: 2, sus: 0.7, vib: 0.006, r: 0.07 }); noise(b, t, Math.min(len, 0.2), { f: hz(m) * 2, q: 3, v: v * 0.12, a: 0.02 }); },
  clar: (b, t, m, len, v) => note(b, t, len + 0.03, hz(m), { w: 'reed', v: v * 0.7, a: 0.025, dec: 3, sus: 0.65, vib: 0.004, lp: 2400, r: 0.05 }),
  brass: (b, t, m, len, v) => { for (const d of [-0.07, 0.07]) note(b, t, len + 0.05, hz(m + d), { w: 'brass', v: v * 0.42, a: 0.02, dec: 4, sus: 0.6, lp: 2800, r: 0.06, vib: len > 0.4 ? 0.004 : 0 }); },
  organ: (b, t, m, len, v) => note(b, t, len + 0.05, hz(m), { w: 'organ', v: v * 0.6, a: 0.01, dec: 1, sus: 0.8, vib: 0.004, vibHz: 6.5, r: 0.05 }),
  pad: (b, t, m, len, v) => { for (const d of [-0.1, 0.1]) note(b, t, len + 0.3, hz(m + d), { w: 'warm', v: v * 0.4, a: Math.min(0.3, len / 2), dec: 0.5, sus: 0.8, lp: 1100, r: 0.35 }); },
  guitar: (b, t, m, len, v) => note(b, t, Math.min(0.9, len + 0.3), hz(m), { w: 'warm', v, dec: 6, lp: 1800, a: 0.003, r: 0.08 }),
  bell: (b, t, m, len, v) => note(b, t, Math.max(0.8, len), hz(m), { fm: 2.2, ratio: 3.5, fmDec: 6, v: v * 0.7, dec: 4, r: 0.2 }),
  clav: (b, t, m, len, v) => note(b, t, Math.min(len, 0.18), hz(m), { w: 'buzz', v: v * 0.6, dec: 18, lp: 3000, a: 0.002 }),
};
export const D = {
  kick: (b, t, v) => { note(b, t, 0.25, 150, { to: 45, curve: 0.35, v, dec: 12 }); },
  snare: (b, t, v) => { noise(b, t, 0.18, { f: 1900, q: 0.7, v: v * 0.7, dec: 6 }); note(b, t, 0.1, 220, { to: 160, v: v * 0.5, dec: 30 }); },
  rim: (b, t, v) => { note(b, t, 0.05, 820, { fm: 2, ratio: 1.7, fmDec: 80, v: v * 0.6, dec: 70 }); noise(b, t, 0.03, { f: 3000, v: v * 0.4, dec: 6 }); },
  hat: (b, t, v) => noise(b, t, 0.045, { f: 6500, type: 'hp', v: v * 0.45, dec: 6 }),
  ohat: (b, t, v) => noise(b, t, 0.22, { f: 6000, type: 'hp', v: v * 0.35, dec: 5 }),
  shaker: (b, t, v) => noise(b, t, 0.07, { f: 5200, q: 1.2, v: v * 0.4, a: 0.02, dec: 5 }),
  brush: (b, t, v) => noise(b, t, 0.2, { f: 3500, q: 0.6, v: v * 0.35, a: 0.04, dec: 4 }),
  clap: (b, t, v) => { for (let i = 0; i < 3; i++) noise(b, t + i * 0.012, i === 2 ? 0.14 : 0.02, { f: 1400, q: 1.1, v: v * 0.9, dec: 6 }); },
  crash: (b, t, v) => noise(b, t, 1.4, { f: 5000, type: 'hp', v: v * 0.4, dec: 4 }),
  tom: (b, t, v) => note(b, t, 0.25, 160, { to: 90, v, dec: 12 }),
};

const S = (len, fn, peak = 0.7, sd = 1) => () => { reseed(sd); const b = buf(len); fn(b); return norm(b, peak); };
const V = (n, len, fn, peak) => Array.from({ length: n }, (_, i) => S(len, b => fn(b, i), peak, i + 11));
const arp = (b, ins, ns, gap, v = 0.4, len = 0.2, t0 = 0) => ns.forEach((m, i) => I[ins](b, t0 + i * gap, m, len, v));

function babble(base, n, sd) {
  return S(n * 0.075 + 0.06, b => {
    const F = [[730, 1090], [530, 1840], [300, 2200], [570, 840], [440, 1020], [660, 1700]];
    for (let s = 0; s < n; s++) {
      const [f1, f2] = F[Math.floor(rnd() * 6)], p = base * (0.9 + rnd() * 0.25), i0 = Math.floor(s * 0.072 * RATE), N = Math.floor(0.068 * RATE);
      const A = 2 * Math.sin((Math.PI * f1) / RATE), B = 2 * Math.sin((Math.PI * f2) / RATE); let ph = 0, l1 = 0, b1 = 0, l2 = 0, b2 = 0;
      for (let i = 0; i < N; i++) { ph = (ph + (p * (1 + 0.06 * Math.sin((i / N) * 3))) / RATE) % 1; const x = ph * 2 - 1; l1 += A * b1; b1 += A * (x - l1 - 0.2 * b1); l2 += B * b2; b2 += B * (x - l2 - 0.25 * b2); b[i0 + i] += (b1 + b2 * 0.5) * Math.sin((Math.PI * i) / N); }
    }
  }, 0.5, sd);
}

export const BANK = {
  step: V(4, 0.07, (b, i) => { noise(b, 0, 0.06, { f: 500 + i * 90, type: 'lp', v: 0.8, dec: 7 }); note(b, 0, 0.05, 120 + i * 12, { to: 70, v: 0.5, dec: 50 }); }, 0.3),
  ui: S(0.08, b => note(b, 0, 0.07, 660, { to: 990, v: 0.5, dec: 40 }), 0.35),
  back: S(0.09, b => note(b, 0, 0.08, 700, { to: 440, v: 0.5, dec: 40 }), 0.3),
  open: S(0.16, b => { noise(b, 0, 0.12, { f: 1500, to: 4000, v: 0.4, shape: u => Math.sin(u * Math.PI) }); note(b, 0.02, 0.1, 520, { to: 780, v: 0.3, dec: 25 }); }, 0.3),
  refuse: S(0.22, b => { note(b, 0, 0.09, 155, { w: 'buzz', lp: 1200, dec: 8, sus: 0.5 }); note(b, 0.1, 0.11, 147, { w: 'buzz', lp: 1200, dec: 8, sus: 0.5 }); }, 0.4),
  dash: V(2, 0.3, (b, i) => { noise(b, 0, 0.28, { f: 500 + i * 150, to: 2800, q: 1.4, v: 0.8, shape: u => Math.sin(u * Math.PI) ** 1.5 }); }, 0.45),
  stairs: S(0.4, b => { for (let i = 0; i < 5; i++) { noise(b, i * 0.075, 0.05, { f: 700 + i * 60, type: 'lp', v: 0.8, dec: 7 }); note(b, i * 0.075, 0.05, 140 + i * 10, { to: 90, dec: 50 }); } }, 0.4),
  ding: S(1.3, b => { I.bell(b, 0, 88, 1.2, 0.5); I.bell(b, 0.28, 84, 1.0, 0.5); note(b, 0, 1, hz(76), { v: 0.15, dec: 4 }); }, 0.5),
  lift: S(0.6, b => { noise(b, 0, 0.55, { f: 300, to: 900, q: 2, v: 0.5, shape: u => Math.sin(u * Math.PI) }); note(b, 0, 0.55, 80, { to: 130, w: 'warm', v: 0.3, a: 0.15, sus: 0.8, dec: 1, r: 0.2, lp: 400 }); }, 0.3),
  key: V(5, 0.06, (b, i) => { noise(b, 0, 0.025, { f: 2500 + i * 400, q: 1.5, v: 0.9, dec: 8 }); note(b, 0.004, 0.04, 300 + i * 45, { to: 180, v: 0.5, dec: 80 }); }, 0.4),
  hit: S(0.4, b => { I.marimba(b, 0, 72, 0.2, 0.6); noise(b, 0, 0.03, { f: 3000, v: 0.5 }); }, 0.55),
  perfect: S(0.7, b => { I.marimba(b, 0, 72, 0.2, 0.6); I.vibes(b, 0.03, 79, 0.3, 0.35); I.vibes(b, 0.06, 84, 0.3, 0.3); }, 0.6),
  miss: S(0.2, b => { note(b, 0, 0.16, 200, { to: 110, w: 'reed', v: 0.5, dec: 14, lp: 900 }); noise(b, 0, 0.08, { f: 600, v: 0.5 }); }, 0.4),
  flow: S(1.0, b => { arp(b, 'marimba', [60, 64, 67, 72, 76, 79, 84], 0.05, 0.4); noise(b, 0, 0.8, { f: 400, to: 5000, v: 0.3, shape: u => Math.sin(u * Math.PI) }); I.bell(b, 0.35, 96, 0.6, 0.3); }, 0.65),
  paper: V(3, 0.22, (b, i) => { noise(b, 0, 0.2, { f: 2500 + i * 500, to: 5000, q: 0.8, v: 0.6, shape: u => Math.sin(u * Math.PI) * (0.6 + 0.4 * Math.sin(u * 40)) }); }, 0.35),
  page: S(0.4, b => { noise(b, 0, 0.08, { f: 3500, v: 0.4 }); I.vibes(b, 0, 84, 0.2, 0.4); }, 0.45),
  data: S(0.8, b => { note(b, 0, 0.08, 180, { to: 90, v: 0.7, dec: 30 }); noise(b, 0, 0.05, { f: 1800, v: 0.6 }); arp(b, 'clav', [72, 76, 79, 84, 88], 0.045, 0.6, 0.1, 0.08); I.bell(b, 0.3, 91, 0.5, 0.3); }, 0.65),
  learn: S(0.7, b => { I.vibes(b, 0, 79, 0.3, 0.5); I.vibes(b, 0.09, 86, 0.4, 0.5); }, 0.5),
  good: S(0.7, b => arp(b, 'marimba', [72, 76, 79, 84], 0.06, 0.5), 0.55),
  stamp: S(0.5, b => { note(b, 0, 0.18, 160, { to: 50, v: 1, dec: 20 }); noise(b, 0, 0.1, { f: 1200, type: 'lp', v: 1, dec: 6 }); I.bell(b, 0.1, 88, 0.4, 0.2); }, 0.75),
  wrong: S(0.9, b => { [0, 0.2].forEach((t, i) => note(b, t, i ? 0.6 : 0.18, hz(i ? 55 : 58), { to: hz(i ? 52 : 57.5), w: 'brass', v: 0.5, lp: 1400, a: 0.02, sus: 0.7, dec: 3, r: 0.1, vib: i ? 0.02 : 0 })); }, 0.6),
  heart: S(0.5, b => { note(b, 0, 0.12, 500, { to: 900, v: 0.4, dec: 20 }); I.vibes(b, 0.06, 88, 0.2, 0.3); }, 0.4),
  tier: S(1.0, b => { arp(b, 'vibes', [76, 79, 83, 88], 0.08, 0.4); arp(b, 'bell', [100, 103], 0.1, 0.12, 0.5, 0.3); }, 0.55),
  bad: S(0.4, b => { note(b, 0, 0.15, hz(64), { w: 'reed', lp: 1500, dec: 8 }); note(b, 0.13, 0.25, hz(60), { w: 'reed', lp: 1500, dec: 8 }); }, 0.45),
  pour: S(0.7, b => { noise(b, 0, 0.6, { f: 600, to: 1800, q: 4, v: 0.7, shape: u => Math.sin(u * Math.PI) * (0.7 + 0.3 * Math.sin(u * 70)) }); noise(b, 0, 0.3, { f: 5000, type: 'hp', v: 0.15 }); }, 0.4),
  sip: S(0.45, b => { noise(b, 0, 0.18, { f: 1200, to: 2600, q: 3, v: 0.5, shape: u => Math.sin(u * Math.PI) }); note(b, 0.24, 0.1, 300, { to: 600, v: 0.6, dec: 25 }); }, 0.4),
  ping: S(0.8, b => { I.bell(b, 0, 81, 0.5, 0.4); I.bell(b, 0.12, 86, 0.6, 0.4); }, 0.45), // calendar reminder
  invite: S(0.6, b => { [76, 72, 79].forEach((m, i) => note(b, i * 0.09, 0.25, hz(m + 12), { fm: 1, ratio: 2, v: 0.4, dec: 12 })); }, 0.5),
  ring: S(0.9, b => { for (let k = 0; k < 2; k++) for (let i = 0; i < 8; i++) note(b, k * 0.45 + i * 0.04, 0.04, i % 2 ? 1320 : 1660, { w: 'flute', v: 0.4, dec: 10, sus: 0.5, r: 0.005 }); }, 0.35),
  buzzword: S(0.6, b => { arp(b, 'brass', [67, 72, 76], 0.06, 0.5, 0.12); I.bell(b, 0.15, 96, 0.4, 0.2); }, 0.55),
  prompt: S(0.25, b => note(b, 0, 0.2, 880, { to: 1320, v: 0.4, dec: 18, curve: 0.5 }), 0.3),
  glare: S(0.5, b => { note(b, 0, 0.45, hz(50), { w: 'brass', lp: 900, v: 0.6, a: 0.05, sus: 0.8, dec: 2, r: 0.1 }); note(b, 0, 0.45, hz(56), { w: 'brass', lp: 900, v: 0.5, a: 0.05, sus: 0.8, dec: 2, r: 0.1 }); }, 0.5),
  ahem: S(0.4, b => { for (const t of [0, 0.17]) { note(b, t, 0.13, 170, { to: 130, w: 'brass', lp: 900, v: 0.6, a: 0.02, dec: 10 }); noise(b, t, 0.12, { f: 900, q: 2, v: 0.5 }); } }, 0.5),
  ship: S(1.6, b => { note(b, 0, 0.15, 150, { to: 50, v: 0.9, dec: 20 }); noise(b, 0, 0.08, { f: 1500, type: 'lp', v: 0.8 }); arp(b, 'brass', [60, 64, 67], 0.08, 0.5, 0.1, 0.1); [72, 76, 79, 84].forEach(m => I.brass(b, 0.34, m, 0.6, 0.35)); arp(b, 'bell', [84, 88, 91, 96], 0.06, 0.2, 0.8, 0.34); noise(b, 0.3, 1.0, { f: 5000, type: 'hp', v: 0.12, dec: 4 }); }, 0.8),
  cash: S(0.8, b => { noise(b, 0, 0.06, { f: 3000, v: 0.6 }); I.bell(b, 0.05, 93, 0.7, 0.4); I.bell(b, 0.11, 98, 0.6, 0.4); }, 0.45),
  promote: S(3.2, b => {
    [[67, 0, 0.12], [67, 0.14, 0.12], [67, 0.28, 0.12], [72, 0.42, 0.5], [70, 0.95, 0.14], [72, 1.1, 0.14], [76, 1.26, 1.5]].forEach(([m, t, l]) => { I.brass(b, t, m, l, 0.5); I.brass(b, t, m - 12, l, 0.3); });
    [[48, 0.42, 0.5], [46, 0.95, 0.28], [48, 1.26, 1.5]].forEach(([m, t, l]) => { I.bass(b, t, m - 12, l, 0.6); [0, 4, 7, 11, 14].forEach(i => I.brass(b, t, m + 12 + i, l, 0.16)); D.kick(b, t, 0.8); });
    D.crash(b, 0.42, 0.6); D.crash(b, 1.26, 0.8); for (let i = 0; i < 8; i++) D.snare(b, 0.95 + i * 0.038, 0.15 + i * 0.04);
    arp(b, 'bell', [84, 88, 91, 95, 96, 100], 0.07, 0.2, 1, 1.3);
  }, 0.9),
  alarm: S(1.1, b => { for (let i = 0; i < 3; i++) { note(b, i * 0.34, 0.3, 520, { to: 880, w: 'brass', lp: 2200, v: 0.4, a: 0.03, sus: 0.8, dec: 2, r: 0.05 }); } }, 0.5),
  vendor: S(1.2, b => { arp(b, 'bell', [84, 88, 91, 96, 100], 0.05, 0.3, 0.8); [61, 65, 68, 72].forEach(m => I.rhodes(b, 0.25, m, 0.6, 0.25)); note(b, 0.25, 0.8, hz(37), { w: 'brass', lp: 500, v: 0.5, sus: 0.6, dec: 2, r: 0.2 }); }, 0.6),
  shred: S(2.0, b => {
    note(b, 0, 1.0, 110, { to: 28, v: 1, dec: 3 }); noise(b, 0, 0.8, { f: 3000, to: 150, type: 'lp', v: 0.9, dec: 4 });
    for (let i = 0; i < 26; i++) noise(b, 0.1 + i * 0.035, 0.04, { f: 1500 + (i % 5) * 500, q: 2, v: 0.6 * (1 - i / 30), dec: 4 });
    note(b, 0.1, 0.95, 95, { w: 'buzz', lp: 1500, v: 0.35, sus: 0.8, dec: 1, vib: 0.08, vibHz: 28, r: 0.2 });
    [67, 66, 65, 64].forEach((m, i) => note(b, 0.9 + i * 0.2, i === 3 ? 0.5 : 0.2, hz(m - 12), { to: hz(m - 12 - (i === 3 ? 2 : 0.3)), w: 'brass', lp: 1300, v: 0.4, a: 0.02, sus: 0.7, dec: 3, r: 0.08, vib: i === 3 ? 0.03 : 0 }));
  }, 0.9),
  poof: S(0.7, b => { noise(b, 0, 0.4, { f: 2000, to: 300, v: 0.8, dec: 5 }); arp(b, 'marimba', [67, 72, 76, 79], 0.06, 0.5, 0.2, 0.1); }, 0.65),
  fired: S(1.4, b => { [62, 61, 60].forEach((m, i) => I.clar(b, i * 0.28, m, i === 2 ? 0.7 : 0.26, 0.5)); I.pad(b, 0, 46, 1, 0.4); }, 0.45),
  hired: S(0.8, b => arp(b, 'flute', [72, 76, 79], 0.1, 0.4, 0.15), 0.4),
  ticket: S(0.6, b => { for (let i = 0; i < 10; i++) noise(b, i * 0.035, 0.03, { f: 2200, q: 3, v: 0.7, dec: 5 }); note(b, 0.38, 0.15, 1200, { v: 0.3, dec: 20 }); }, 0.4),
  dayEnd: S(1.8, b => { [72, 76, 79, 83].forEach((m, i) => I.vibes(b, i * 0.12, m, 0.8, 0.35)); [48, 55, 64, 71].forEach(m => I.rhodes(b, 0.5, m, 1, 0.3)); }, 0.6),
  dayStart: S(1.2, b => { arp(b, 'marimba', [65, 69, 72, 77], 0.08, 0.4); I.bell(b, 0.32, 89, 0.8, 0.25); }, 0.5),
  lose: S(2.6, b => { [67, 66, 65, 64].forEach((m, i) => note(b, i * 0.45, i === 3 ? 1.2 : 0.42, hz(m - 12), { w: 'brass', lp: 1100, v: 0.5, a: 0.04, sus: 0.7, dec: 2, r: 0.15, vib: i === 3 ? 0.025 : 0.005, vibHz: 6 })); }, 0.7),
  tick: S(0.04, b => note(b, 0, 0.035, 1500, { v: 0.4, dec: 90 }), 0.25),
  cheer: S(1.8, b => { for (let k = 0; k < 6; k++) noise(b, k * 0.02, 1.6, { f: 600 + k * 300, q: 2.5, v: 0.4, shape: u => Math.min(1, u * 6) * (1 - u) ** 1.5 * (0.75 + 0.25 * Math.sin(u * 60 + k)) }); for (let i = 0; i < 50; i++) noise(b, rnd() * 1.4, 0.02, { f: 1600, v: 0.5, dec: 5 }); }, 0.5),
  ...Object.fromEntries([120, 150, 185, 220, 260, 310].map((f, i) => [`v${i}`, [0, 1, 2].map(k => babble(f, 4 + k, i * 10 + k + 1))])),
};
