// Mouth shapes over time. Pure, so that it can be tested without a renderer.

export const VIS = ['rest', 'aa', 'ee', 'oh', 'oo', 'mm', 'ff', 'ss', 'ch', 'dd'];
export const SHAPE = [null, 'vA', 'vE', 'vO', 'vU', 'vM', 'vF', 'vS', 'vC', 'vD'];
// Per shape: how strongly it holds its ground against its neighbours, how far ahead the lips prepare it,
// how long it lingers (seconds), and the least it shows however quietly it is said.
const DOM = [0.5, 1, 0.9, 1.1, 1.2, 4, 3, 1.2, 1.4, 0.6];
const LEAD = [0.06, 0.07, 0.07, 0.11, 0.13, 0.05, 0.05, 0.06, 0.1, 0.05];
const LAG = [0.08, 0.08, 0.08, 0.1, 0.1, 0.04, 0.05, 0.06, 0.08, 0.05];
const FLOOR = [0, 0.35, 0.4, 0.45, 0.6, 0.9, 0.85, 0.7, 0.7, 0.4];
const GAIN = [0, 1.0, 0.85, 0.95, 0.9, 1, 1, 0.8, 0.85, 0.8];
const N = 10;

// Turns a track of (shape << 4 | openness) into overlapping curves, one weight per shape and frame,
// plus `energy` (how loud, smoothed) and `stress` (onsets of stressed syllables).
export function articulate(track) {
  if (track.curves) return track.curves;
  const { d, hz } = track, n = d.length, map = (track.vis || VIS).map(v => Math.max(0, VIS.indexOf(v)));
  const vis = new Uint8Array(n), op = new Float32Array(n);
  for (let i = 0; i < n; i++) { vis[i] = map[d[i] >> 4] || 0; op[i] = (d[i] & 15) / 15; }
  // runs of one shape
  const seg = [];
  for (let i = 0; i < n;) {
    let j = i, peak = 0; while (j < n && vis[j] === vis[i]) peak = Math.max(peak, op[j++]);
    seg.push({ v: vis[i], a: i / hz, b: j / hz, peak }); i = j;
  }
  // a brief gap inside a phrase is carried by what surrounds it
  for (let i = 1; i < seg.length - 1; i++) if (!seg[i].v && seg[i].b - seg[i].a < 0.13) seg[i].gap = true;
  const W = new Float32Array(n * N), sum = new Float32Array(n);
  for (const s of seg) {
    if (s.gap) continue;
    const v = s.v, lead = LEAD[v], lag = LAG[v], amp = v ? Math.max(FLOOR[v], 0.3 + 0.8 * s.peak) * GAIN[v] : 0;
    const i0 = Math.max(0, Math.floor((s.a - lead * 2.5) * hz)), i1 = Math.min(n - 1, Math.ceil((s.b + lag * 2.5) * hz));
    for (let i = i0; i <= i1; i++) {
      const t = (i + 0.5) / hz, x = t < s.a ? (s.a - t) / lead : t > s.b ? (t - s.b) / lag : 0;
      const w = DOM[v] * Math.exp(-x * x);
      sum[i] += w; if (v) W[i * N + v] += w * amp * (v <= 4 ? 0.65 + 0.35 * Math.min(1, op[i] * 1.5 + 0.2) : 1);
    }
  }
  for (let i = 0; i < n; i++) if (sum[i] > 1e-4) for (let v = 1; v < N; v++) W[i * N + v] = Math.min(1.1, W[i * N + v] / sum[i]);
  // loudness, slow and quick
  const energy = new Float32Array(n), stress = new Float32Array(n); let slow = 0, fast = 0, last = -1;
  for (let i = 0; i < n; i++) {
    fast += (op[i] - fast) * 0.5; slow += (op[i] - slow) * 0.06; energy[i] = slow;
    if (fast - slow > 0.4 && fast > 0.7 && vis[i] >= 1 && vis[i] <= 4 && i - last > hz * 0.9) { stress[i] = 1; last = i; }
  }
  let e = 0; for (let i = 0; i < n; i++) { e = Math.max(stress[i], e * Math.exp(-1 / (hz * 0.35))); stress[i] = e; }
  // stresses are anticipated
  const pre = Math.round(hz * 0.12), st = new Float32Array(n); let r = 0;
  for (let i = 0; i < n; i++) { r += ((stress[Math.min(n - 1, i + pre)]) - r) * 0.35; st[i] = r; }
  return (track.curves = { W, energy, stress: st, n, hz });
}

// Samples the curves at t seconds into `out` (10 weights). Returns [energy, stress].
export function sampleCurves(c, t, out, info = [0, 0]) {
  const f = t * c.hz - 0.5;
  if (f < -1 || f >= c.n) { out.fill(0); info[0] = info[1] = 0; return info; }
  const i = Math.max(0, Math.min(c.n - 1, Math.floor(f))), j = Math.min(c.n - 1, i + 1), u = Math.max(0, Math.min(1, f - i));
  for (let v = 0; v < N; v++) out[v] = c.W[i * N + v] + (c.W[j * N + v] - c.W[i * N + v]) * u;
  info[0] = c.energy[i] + (c.energy[j] - c.energy[i]) * u; info[1] = c.stress[i] + (c.stress[j] - c.stress[i]) * u;
  return info;
}

// ------------------------------------------------------------------ from text, when no track exists
const I = Object.fromEntries(VIS.map((v, i) => [v, i]));
const TWO = { th: 'dd', sh: 'ch', ch: 'ch', ph: 'ff', wh: 'oo', ck: 'dd', ng: 'dd', qu: 'oo', oo: 'oo', ou: 'aa', ow: 'oh', ee: 'ee', ea: 'ee', ai: 'ee', ay: 'ee', oa: 'oh', oi: 'oh', au: 'oh', aw: 'oh', er: 'ch', ir: 'ch', ur: 'ch', zh: 'ch' };
const ONE = { a: 'aa', e: 'ee', i: 'ee', y: 'ee', o: 'oh', u: 'oo', w: 'oo', m: 'mm', b: 'mm', p: 'mm', f: 'ff', v: 'ff', s: 'ss', z: 'ss', c: 'dd', x: 'ss', j: 'ch', r: 'ch', g: 'dd', h: '' };
export function spell(word) {
  const w = word.toLowerCase().replace(/[^a-z]/g, ''), out = [];
  for (let i = 0; i < w.length; i++) {
    const two = TWO[w.slice(i, i + 2)]; let v;
    if (two) { v = two; i++; }
    else {
      const c = w[i]; if (c === w[i - 1]) continue;
      if (c === 'e' && i === w.length - 1 && w.length > 3 && out.length > 2) continue; // silent e
      v = c === 'c' && 'eiy'.includes(w[i + 1] || '-') ? 'ss' : ONE[c] ?? 'dd';
    }
    if (v && out[out.length - 1] !== I[v]) out.push(I[v]);
  }
  return out;
}
// A plausible track for written words, stretched over `dur` seconds when that is known.
export function fromText(text, dur = 0, hz = 25) {
  const toks = String(text || '').replace(/\[.*?\]/g, ' ').match(/[A-Za-z'’]+|\d+|[,.;:!?—–-]+/g) || [];
  const seq = [[0, 0.08, 0]]; let h = 7;
  for (const t of toks) {
    if (/^[,;:—–-]+$/.test(t)) { seq.push([0, 0.22, 0]); continue; }
    if (/^[.!?]+$/.test(t)) { seq.push([0, 0.4, 0]); continue; }
    const ph = /\d/.test(t) ? [1, 9, 2, 9] : spell(t); h = (h * 31 + t.length * 7 + t.charCodeAt(0)) % 997;
    const loud = t.length > 4 ? 0.75 + (h % 25) / 100 : 0.55 + (h % 20) / 100;
    for (const v of ph) seq.push([v, v <= 4 ? 0.11 : v === 5 ? 0.07 : 0.06, v <= 4 ? loud : loud * 0.6]);
    if (h % 5 === 0) seq.push([0, 0.04, 0]);
  }
  const total = seq.reduce((a, s) => a + s[1], 0), k = dur > 0.2 ? Math.min(2, Math.max(0.5, (dur - 0.15) / total)) : 1;
  const d = []; let t = 0;
  for (const [v, len, a] of seq) {
    const end = t + len * k, n0 = d.length;
    while (d.length / hz < end || (v && d.length === n0)) { const u = (d.length / hz - t) / (len * k); d.push((v << 4) | (v ? Math.round(15 * a * (0.6 + 0.4 * Math.sin(Math.PI * Math.min(1, Math.max(0, u))))) : 0)); }
    t = Math.max(end, d.length / hz - 1 / hz);
  }
  return { d: Uint8Array.from(d), hz, gesture: '', vis: VIS, guessed: true };
}
