// Signal processing on interleaved stereo Float32 at 48 kHz.
export const SR = 48000;
export const db = g => 20 * Math.log10(Math.max(g, 1e-10));
export const lin = d => 10 ** (d / 20);
export const frames = x => x.length >> 1;
export const silence = sec => new Float32Array(Math.max(0, Math.round(sec * SR)) * 2);
export const slice = (x, from = 0, dur = Infinity) => { const a = Math.max(0, Math.round(from * SR)) * 2, b = Math.min(x.length, a + Math.round(dur * SR) * 2); return x.slice(a, Math.max(a, b)); };

export function rng(seed = 1) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function rms(x, a = 0, b = x.length) { let s = 0; a = Math.max(0, a); b = Math.min(x.length, b); for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); }
export function peak(x) { let p = 0; for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > p) p = v; } return p; }
export function gain(x, g) { if (g !== 1) for (let i = 0; i < x.length; i++) x[i] *= g; return x; }

// RMS over the active part only, so pauses do not drag a level down.
export function activeRms(x, floor = 0.1) {
  const B = 960, e = [];
  for (let i = 0; i + B * 2 <= x.length; i += B * 2) e.push(rms(x, i, i + B * 2));
  if (!e.length) return rms(x);
  const top = Math.max(...e); if (top < 1e-6) return 0;
  const act = e.filter(v => v > top * floor);
  return Math.sqrt(act.reduce((s, v) => s + v * v, 0) / act.length);
}

// ------------------------------------------------------------------ filters (RBJ biquads)
export function biquad(type, f, q = 0.707, gdb = 0) {
  const w = (2 * Math.PI * Math.min(f, SR * 0.45)) / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), A = 10 ** (gdb / 40);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else if (type === 'peak') { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
  else { const k = type === 'lowshelf' ? 1 : -1, r = 2 * Math.sqrt(A) * al; b0 = A * (A + 1 - k * (A - 1) * c + r); b1 = 2 * k * A * (A - 1 - k * (A + 1) * c); b2 = A * (A + 1 - k * (A - 1) * c - r); a0 = A + 1 + k * (A - 1) * c + r; a1 = -2 * k * (A - 1 + k * (A + 1) * c); a2 = A + 1 + k * (A - 1) * c - r; }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}
export function filter(x, co, out = x) {
  const [b0, b1, b2, a1, a2] = co;
  for (let ch = 0; ch < 2; ch++) {
    let z1 = 0, z2 = 0;
    for (let i = ch; i < x.length; i += 2) { const v = x[i], y = b0 * v + z1; z1 = b1 * v - a1 * y + z2; z2 = b2 * v - a2 * y; out[i] = y; }
  }
  return out;
}
export const lp = (x, f, n = 1) => { for (let i = 0; i < n; i++) filter(x, biquad('lp', f)); return x; };
export const hp = (x, f, n = 1) => { for (let i = 0; i < n; i++) filter(x, biquad('hp', f)); return x; };
export const band = (x, lo, hi) => lp(hp(x.slice(), lo, 2), hi, 2);

// ------------------------------------------------------------------ shaping
export function fade(x, fi = 0, fo = 0, curve = 1) {
  const n = frames(x), a = Math.min(n, Math.round(fi * SR)), b = Math.min(n, Math.round(fo * SR));
  for (let i = 0; i < a; i++) { const g = i / a; x[2 * i] *= g; x[2 * i + 1] *= g; }
  for (let i = 0; i < b; i++) { const g = (i / b) ** curve, j = 2 * (n - 1 - i); x[j] *= g; x[j + 1] *= g; }
  return x;
}
export function pan(x, p) { if (!p) return x; const l = Math.min(1, 1 - p), r = Math.min(1, 1 + p); for (let i = 0; i < x.length; i += 2) { x[i] *= l; x[i + 1] *= r; } return x; }
export function reverse(x) { const n = frames(x), o = new Float32Array(x.length); for (let i = 0; i < n; i++) { o[2 * i] = x[2 * (n - 1 - i)]; o[2 * i + 1] = x[2 * (n - 1 - i) + 1]; } return o; }
export function resample(x, rate) {
  if (!rate || Math.abs(rate - 1) < 1e-4) return x;
  const n = frames(x), m = Math.floor((n - 1) / rate), o = new Float32Array(Math.max(0, m) * 2);
  for (let i = 0; i < m; i++) { const p = i * rate, k = p | 0, f = p - k; o[2 * i] = x[2 * k] + (x[2 * k + 2] - x[2 * k]) * f; o[2 * i + 1] = x[2 * k + 1] + (x[2 * k + 3] - x[2 * k + 1]) * f; }
  return o;
}
export function loop(x, from, dur) {
  const n = frames(x), m = Math.round(dur * SR), o = new Float32Array(m * 2); if (!n) return o;
  let k = ((Math.round(from * SR) % n) + n) % n;
  for (let i = 0; i < m; i++) { o[2 * i] = x[2 * k]; o[2 * i + 1] = x[2 * k + 1]; if (++k === n) k = 0; }
  return o;
}
export function mixInto(dst, src, t, g = 1) {
  let at = Math.round(t * SR) * 2, i = 0;
  if (at < 0) { i = -at; at = 0; }
  const n = Math.min(src.length - i, dst.length - at);
  for (let k = 0; k < n; k++) dst[at + k] += src[i + k] * g;
  return dst;
}
// Multiplies by a gain curve given as [[t, g], ...] in timeline seconds.
export function automate(x, keys, t0 = 0) {
  if (!keys?.length) return x;
  const n = frames(x); let k = 0;
  for (let i = 0; i < n; i++) {
    const t = t0 + i / SR;
    while (k < keys.length - 1 && t > keys[k + 1][0]) k++;
    const [ta, a] = keys[k], [tb, b] = keys[Math.min(k + 1, keys.length - 1)];
    const g = t <= ta ? a : t >= tb ? b : a + ((b - a) * (t - ta)) / (tb - ta || 1);
    x[2 * i] *= g; x[2 * i + 1] *= g;
  }
  return x;
}

// Feed-forward compressor, stereo linked.
export function compress(x, { threshold = -18, ratio = 3, attack = 0.005, release = 0.12, makeup = 0, knee = 6 } = {}) {
  const th = threshold, att = Math.exp(-1 / (attack * SR)), rel = Math.exp(-1 / (release * SR)), mk = lin(makeup), det = Math.exp(-1 / (0.005 * SR));
  let env = 0, gr = 0;
  for (let i = 0; i < x.length; i += 2) {
    const p = Math.max(x[i] * x[i], x[i + 1] * x[i + 1]); env = det * env + (1 - det) * p;
    const over = 10 * Math.log10(env + 1e-12) - th;
    let want = 0;
    if (over > knee / 2) want = over * (1 - 1 / ratio); else if (over > -knee / 2) want = ((over + knee / 2) ** 2 / (2 * knee)) * (1 - 1 / ratio);
    const c = want > gr ? att : rel; gr = c * gr + (1 - c) * want;
    const g = (gr > 0.01 ? Math.exp(-gr * 0.115129) : 1) * mk;
    x[i] *= g; x[i + 1] *= g;
  }
  return x;
}

// Schroeder/Freeverb style reverb. Returns wet only, extended by `tail` seconds.
export function reverb(x, { size = 0.8, damp = 0.4, tail = 2 } = {}) {
  const n = frames(x), m = n + Math.round(tail * SR), o = new Float32Array(m * 2), k = SR / 44100;
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617], aps = [556, 441, 341, 225];
  for (let ch = 0; ch < 2; ch++) {
    const C = combs.map(l => ({ b: new Float32Array(Math.round((l + ch * 23) * k)), i: 0, f: 0 })), A = aps.map(l => ({ b: new Float32Array(Math.round((l + ch * 23) * k)), i: 0 }));
    const fb = 0.7 + size * 0.28;
    for (let i = 0; i < m; i++) {
      const v = i < n ? (x[2 * i] + x[2 * i + 1]) * 0.015 : 0; let s = 0;
      for (const c of C) { const y = c.b[c.i]; c.f = y * (1 - damp) + c.f * damp; c.b[c.i] = v + c.f * fb; if (++c.i === c.b.length) c.i = 0; s += y; }
      for (const a of A) { const y = a.b[a.i]; a.b[a.i] = s + y * 0.5; if (++a.i === a.b.length) a.i = 0; s = y - s; }
      o[2 * i + ch] = s;
    }
  }
  return o;
}
export function withReverb(x, amount, o) { const w = gain(reverb(hp(x.slice(), 200), o), amount); mixInto(w, x, 0); return w; }

// ------------------------------------------------------------------ loudness (ITU-R BS.1770-4)
const K1 = [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585];
const K2 = [1.0, -2.0, 1.0, -1.99004745483398, 0.99007225036621];
export function loudness(x) {
  const y = filter(filter(x, K1, new Float32Array(x.length)), K2);
  const hop = SR / 10, n = Math.floor(frames(y) / hop), e = new Float64Array(n);
  for (let b = 0; b < n; b++) { let s = 0; for (let i = b * hop * 2; i < (b + 1) * hop * 2; i++) s += y[i] * y[i]; e[b] = s / hop; }
  const blocks = [];
  for (let b = 0; b + 4 <= n; b++) blocks.push((e[b] + e[b + 1] + e[b + 2] + e[b + 3]) / 4);
  if (!blocks.length && n) blocks.push(e.reduce((a, b) => a + b, 0) / n);
  const L = v => -0.691 + 10 * Math.log10(v + 1e-20), avg = a => a.reduce((s, v) => s + v, 0) / (a.length || 1);
  const g1 = blocks.filter(v => L(v) > -70); if (!g1.length) return -Infinity;
  const rel = L(avg(g1)) - 10;
  return L(avg(g1.filter(v => L(v) > rel)));
}

// 4x oversampled peak per sample block.
const OS = (() => { const taps = 12, ph = []; for (let p = 1; p < 4; p++) { const h = []; for (let k = -taps / 2 + 1; k <= taps / 2; k++) { const t = k - p / 4; h.push((Math.sin(Math.PI * t) / (Math.PI * t)) * (0.5 + 0.5 * Math.cos((Math.PI * t) / (taps / 2 + 0.5)))); } ph.push(h); } return ph; })();
export function truePeaks(x, B = 48, floor = 0) {
  const n = frames(x), nb = Math.ceil(n / B), out = new Float32Array(nb);
  for (let b = 0; b < nb; b++) {
    let p = 0; const a = b * B, z = Math.min(n, a + B);
    for (let i = a * 2; i < z * 2; i++) { const v = Math.abs(x[i]); if (v > p) p = v; }
    if (p > floor) for (let i = Math.max(5, a); i < Math.min(n - 7, z); i++) for (let ch = 0; ch < 2; ch++) for (const h of OS) { let s = 0; for (let k = 0; k < 12; k++) s += h[k] * x[2 * (i - 5 + k) + ch]; s = Math.abs(s); if (s > p) p = s; }
    out[b] = p;
  }
  return out;
}
export const truePeak = x => { const sp = peak(x); let p = sp; for (const v of truePeaks(x, 48, sp * 0.5)) if (v > p) p = v; return db(p); };

// Look-ahead true-peak limiter.
export function limit(x, ceilDb = -1.5, { release = 0.12, look = 5 } = {}) {
  const ceil = lin(ceilDb), B = 48, pk = truePeaks(x, B, ceil * 0.5), nb = pk.length;
  const g = new Float32Array(nb); for (let i = 0; i < nb; i++) g[i] = pk[i] > ceil ? ceil / pk[i] : 1;
  const m = new Float32Array(nb);
  for (let i = 0; i < nb; i++) { let v = 1; for (let k = Math.max(0, i - look); k <= Math.min(nb - 1, i + look); k++) if (g[k] < v) v = g[k]; m[i] = v; }
  const rel = Math.exp(-1 / (release * 1000)); let v = 1;
  for (let i = 0; i < nb; i++) { v = Math.min(m[i], 1 - (1 - v) * rel); m[i] = v; }
  // Two box passes over the held minimum give a smooth attack that still reaches every dip.
  const box = (src, w) => { const o = new Float32Array(nb); let s = 0; const at = i => src[Math.max(0, Math.min(nb - 1, i))]; for (let i = -w; i <= w; i++) s += at(i); for (let i = 0; i < nb; i++) { o[i] = s / (2 * w + 1); s += at(i + w + 1) - at(i - w); } return o; };
  const w = Math.max(1, look >> 1), s = box(box(m, w), look - w);
  const o = new Float32Array(x.length), n = frames(x);
  for (let i = 0; i < n; i++) {
    const p = (i - B / 2) / B, k = Math.max(0, Math.min(nb - 1, Math.floor(p))), k2 = Math.min(nb - 1, k + 1), f = Math.max(0, Math.min(1, p - k));
    const gg = Math.min(1, s[k] + (s[k2] - s[k]) * f);
    o[2 * i] = x[2 * i] * gg; o[2 * i + 1] = x[2 * i + 1] * gg;
  }
  return o;
}

// Brings a mix to a target loudness under a true-peak ceiling.
export function master(x, { target = -14, ceiling = -1.8, maxGain = 30 } = {}) {
  const I0 = loudness(x);
  if (!Number.isFinite(I0)) return { pcm: x, lufs: I0, peak: -Infinity, gain: 0, silent: true };
  let g = Math.min(maxGain, target - I0), y, I;
  for (let i = 0; i < 8; i++) {
    y = limit(gain(x.slice(), lin(g)), ceiling);
    I = loudness(y);
    if (Math.abs(I - target) < 0.08 || g >= maxGain) break;
    g = Math.min(maxGain, g + (target - I) * 1.15);
  }
  return { pcm: y, lufs: I, peak: truePeak(y), gain: g, input: I0 };
}

// ------------------------------------------------------------------ tempo
export function onsets(x, hop = 480) {
  const n = Math.floor(frames(x) / hop), e = new Float32Array(n), y = x.slice();
  let prev = 0;
  for (let b = 0; b < n; b++) { let s = 0; for (let i = b * hop; i < (b + 1) * hop; i++) { const v = y[2 * i] + y[2 * i + 1]; s += v * v; } const l = Math.log(1e-6 + s / hop); e[b] = Math.max(0, l - prev); prev = l; }
  e[0] = 0; return e;
}
// Estimates tempo and the offset of the first beat.
export function detectTempo(x, { min = 70, max = 170 } = {}) {
  const hop = 480, fps = SR / hop, e = onsets(x.subarray(0, Math.min(x.length, SR * 2 * 90)), hop), n = e.length;
  if (n < fps * 4) return { bpm: 120, offset: 0, confidence: 0 };
  const mean = e.reduce((a, b) => a + b, 0) / n; for (let i = 0; i < n; i++) e[i] -= mean;
  const ac = lag => { const l0 = Math.floor(lag), f = lag - l0; let s = 0; for (let i = 0; i + l0 + 1 < n; i++) s += e[i] * (e[i + l0] * (1 - f) + e[i + l0 + 1] * f); return s / (n - l0); };
  let best = 0, bpm = 120, sum = 0, cnt = 0;
  for (let b = min; b <= max; b += 0.5) {
    const lag = (60 / b) * fps; let s = 0;
    for (let k = 1; k <= 4; k++) if (lag * k < n / 2) s += ac(lag * k) / k ** 0.3;
    s *= Math.exp(-0.5 * (Math.log2(b / 115) / 0.9) ** 2);
    sum += Math.max(0, s); cnt++;
    if (s > best) { best = s; bpm = b; }
  }
  const lag = (60 / bpm) * fps; let bo = 0, bs = -Infinity;
  for (let o = 0; o < lag; o++) { let s = 0; for (let p = o; p < n - 1; p += lag) s += e[Math.round(p)]; if (s > bs) { bs = s; bo = o; } }
  return { bpm, offset: +(bo / fps).toFixed(3), confidence: +(best / (sum / cnt || 1)).toFixed(2) };
}
