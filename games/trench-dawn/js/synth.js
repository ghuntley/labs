// Every sound in the game except the voices is computed here, sample by sample.
// Pure functions: run in a worker, on the main thread, or offline in node.
export const SR = 32000;
const TAU = Math.PI * 2;

export function rand(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const buf = sec => new Float32Array(Math.max(1, Math.round(sec * SR)));

// ---- filters (RBJ biquad) ----
export class Biquad {
  constructor(type, f, q = 0.707, gain = 0) { this.x1 = this.x2 = this.y1 = this.y2 = 0; this.type = type; this.set(f, q, gain); }
  set(f, q = this.q, gain = 0) {
    this.q = q; f = Math.min(Math.max(f, 10), SR * 0.45);
    const w = TAU * f / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), A = Math.pow(10, gain / 40);
    let b0, b1, b2, a0, a1, a2;
    switch (this.type) {
      case 'lp': b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; break;
      case 'hp': b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; break;
      case 'bp': b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; break;
      case 'pk': b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; break;
    }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
    return this;
  }
  run(x) { const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
}
export function filt(b, type, f, q = 0.707, g = 0) {
  const bq = new Biquad(type, typeof f === 'function' ? f(0) : f, q, g);
  for (let i = 0; i < b.length; i++) { if (typeof f === 'function' && (i & 31) === 0) bq.set(f(i / SR), q, g); b[i] = bq.run(b[i]); }
  return b;
}
export function noise(sec, r, color = 'w') {
  const b = buf(sec); let p0 = 0, p1 = 0, p2 = 0, br = 0;
  for (let i = 0; i < b.length; i++) {
    const w = r() * 2 - 1;
    if (color === 'w') b[i] = w;
    else if (color === 'p') { p0 = 0.99765 * p0 + w * 0.099; p1 = 0.963 * p1 + w * 0.2965; p2 = 0.57 * p2 + w * 1.0527; b[i] = (p0 + p1 + p2 + w * 0.1848) * 0.2; }
    else { br = (br + 0.02 * w) / 1.02; b[i] = br * 3.5; }
  }
  return b;
}
export function env(b, fn) { for (let i = 0; i < b.length; i++) b[i] *= fn(i / SR, i / b.length); return b; }
const dec = (a, d) => t => (t < a ? t / a : Math.exp(-(t - a) / d));
const adsr = (a, h, rl) => t => t < a ? t / a : t < a + h ? 1 : Math.max(0, 1 - (t - a - h) / rl);
export function mix(dst, src, at = 0, g = 1) { const o = Math.round(at * SR); for (let i = 0; i < src.length && o + i < dst.length; i++) if (o + i >= 0) dst[o + i] += src[i] * g; return dst; }
function mixWrap(dst, src, at, g = 1) { const o = Math.round(at * SR), n = dst.length; for (let i = 0; i < src.length; i++) dst[(o + i) % n] += src[i] * g; return dst; }
export function norm(b, peak = 0.9) { let m = 1e-9; for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i])); const k = peak / m; for (let i = 0; i < b.length; i++) b[i] *= k; return b; }
export function drive(b, k = 2) { const n = Math.tanh(k); for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * k) / n; return b; }
function fade(b, i = 0.002, o = 0.02) { const a = Math.round(i * SR), z = Math.round(o * SR); for (let k = 0; k < a && k < b.length; k++) b[k] *= k / a; for (let k = 0; k < z && k < b.length; k++) b[b.length - 1 - k] *= k / z; return b; }
export function tone(sec, f, shape = 'sin', ph = 0) {
  const b = buf(sec); let p = ph;
  for (let i = 0; i < b.length; i++) {
    const fr = typeof f === 'function' ? f(i / SR) : f; p += fr / SR; p -= Math.floor(p);
    b[i] = shape === 'sin' ? Math.sin(p * TAU) : shape === 'saw' ? 2 * p - 1 : shape === 'tri' ? 4 * Math.abs(p - 0.5) - 1 : p < 0.5 ? 1 : -1;
  }
  return b;
}
// Struck object: a set of decaying partials [ratio, amp, decay].
function modal(sec, f0, parts, r) {
  const b = buf(sec);
  for (const [ra, a, d] of parts) {
    const w = TAU * f0 * ra / SR, k = Math.exp(-1 / (d * SR)); let e = a, ph = r ? r() * TAU : 0;
    const n = Math.min(b.length, Math.round(d * 7 * SR));
    // Rotate a phasor instead of calling sin per sample.
    let c = Math.cos(ph), s = Math.sin(ph); const cw = Math.cos(w), sw = Math.sin(w);
    for (let i = 0; i < n; i++) { b[i] += s * e; const nc = c * cw - s * sw; s = s * cw + c * sw; c = nc; e *= k; }
  }
  return b;
}
const burst = (sec, r, type, f, q, a, d, color = 'w') => env(filt(noise(sec, r, color), type, f, q), dec(a, d));

// Smooth random control signal.
function lfo(r, rate) { const pts = Array.from({ length: 256 }, () => r()); return t => { const x = t * rate, i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return pts[i & 255] * (1 - u) + pts[(i + 1) & 255] * u; }; }

// Schroeder/Freeverb-style tail, mono.
export function reverb(b, { size = 1, decay = 0.8, wet = 0.3, damp = 0.4, tail = 1.5, pre = 0 } = {}) {
  const out = new Float32Array(b.length + Math.round(tail * SR)); out.set(b);
  const acc = new Float32Array(out.length);
  const P = Math.round(pre * SR);
  for (const len of [1116, 1188, 1277, 1356, 1422, 1491]) {
    const n = Math.round(len * size * SR / 44100), d = new Float32Array(n); let i = 0, lp = 0;
    for (let k = 0; k < out.length; k++) { const x = k >= P && k - P < b.length ? b[k - P] : 0; const y = d[i]; lp = y * (1 - damp) + lp * damp; d[i] = x + lp * decay; acc[k] += y / 6; i = (i + 1) % n; }
  }
  for (const len of [556, 441, 341]) {
    const n = Math.round(len * SR / 44100), d = new Float32Array(n); let i = 0;
    for (let k = 0; k < acc.length; k++) { const y = d[i], x = acc[k]; d[i] = x + y * 0.5; acc[k] = y - x; i = (i + 1) % n; }
  }
  for (let k = 0; k < out.length; k++) out[k] += acc[k] * wet * 2;
  return out;
}
// Make a seamless loop by crossfading an extra tail over the head.
function loopify(b, sec) {
  const n = Math.round(sec * SR), x = b.length - n, out = b.slice(0, n);
  for (let i = 0; i < x; i++) { const k = i / x; out[i] = b[i] * Math.sqrt(k) + b[n + i] * Math.sqrt(1 - k); }
  return out;
}
// A bubble: the rising sine chirp that makes water sound wet.
function bubble(f, d, rise = 1.5) { return env(tone(d * 5, t => f * (1 + rise * t / (d * 5))), dec(0.002, d)); }

// ---------------- ambience ----------------
const LOOPS = {
  rain(r) { // steady downpour on earth and water
    const S = 8, b = noise(S + 1, r, 'p');
    filt(b, 'hp', 350); filt(b, 'lp', 7000); filt(b, 'pk', 2500, 0.8, 3);
    const m = lfo(r, 0.7); env(b, t => 0.75 + 0.35 * m(t));
    const out = loopify(b, S);
    const hiss = loopify(filt(noise(S + 1, r), 'bp', 5200, 0.6), S); mix(out, hiss, 0, 0.12);
    for (let i = 0; i < 2600; i++) { // individual ticks
      const f = 1500 + r() * 5000, d = 0.002 + r() * 0.006;
      mixWrap(out, env(tone(d * 5, f), dec(0.0005, d)), r() * S, 0.02 + r() * r() * 0.12);
    }
    for (let i = 0; i < 500; i++) mixWrap(out, bubble(500 + r() * 1800, 0.006 + r() * 0.012, 0.8), r() * S, 0.03 + r() * 0.08);
    return norm(out, 0.7);
  },
  rainHeavy(r) {
    const S = 7, b = noise(S + 1, r, 'p'); filt(b, 'lp', 3200); filt(b, 'hp', 120);
    const m = lfo(r, 1.1); env(b, t => 0.6 + 0.6 * m(t));
    const out = loopify(b, S);
    for (let i = 0; i < 1800; i++) mixWrap(out, burst(0.02, r, 'bp', 600 + r() * 2500, 2, 0.001, 0.004), r() * S, 0.3 + r() * 0.8);
    // Patter on corrugated iron and helmets.
    for (let i = 0; i < 160; i++) mixWrap(out, modal(0.08, 900 + r() * 1600, [[1, 1, 0.012], [2.76, 0.5, 0.008], [5.4, 0.3, 0.005]], r), r() * S, 0.05 + r() * 0.08);
    return norm(out, 0.7);
  },
  drips(r) {
    const S = 6, out = buf(S);
    for (let i = 0; i < 46; i++) { const f = 350 + r() * 1100; mixWrap(out, bubble(f, 0.012 + r() * 0.03, 0.6 + r()), r() * S, 0.2 + r() * 0.6); }
    for (let i = 0; i < 9; i++) mixWrap(out, modal(0.3, 1300 + r() * 500, [[1, 1, 0.05], [2.4, 0.4, 0.03]], r), r() * S, 0.12);
    return norm(out, 0.6);
  },
  wind(r) {
    const S = 10, b = noise(S + 2, r, 'p'), m = lfo(r, 0.35), m2 = lfo(r, 0.9);
    filt(b, 'bp', t => 250 + 500 * m(t) + 120 * m2(t), 1.6);
    env(b, t => 0.3 + 0.9 * m(t + 3));
    const w2 = noise(S + 2, r, 'w'); filt(w2, 'bp', t => 900 + 500 * m2(t), 9); env(w2, t => Math.max(0, m(t + 7) - 0.45) * 1.5);
    mix(b, w2, 0, 0.5);
    return norm(loopify(b, S), 0.6);
  },
  rumble(r) { // the far barrage, never quite stopping
    const S = 12, out = buf(S);
    const bed = loopify(filt(noise(S + 2, r, 'b'), 'lp', 110), S); mix(out, bed, 0, 0.5);
    for (let i = 0; i < 26; i++) {
      const len = 1.5 + r() * 2.5, g = env(filt(filt(noise(len, r, 'b'), 'lp', 90 + r() * 160), 'lp', 200), t => Math.min(1, t / 0.06) * Math.exp(-t / (len / 4)));
      mixWrap(out, g, r() * S, 0.5 + r() * 1.5);
    }
    return norm(out, 0.7);
  },
  flareHiss(r) {
    const S = 3, b = filt(noise(S + 0.5, r), 'bp', 3800, 0.7), m = lfo(r, 30); env(b, t => 0.5 + m(t));
    const out = loopify(b, S);
    for (let i = 0; i < 90; i++) mixWrap(out, burst(0.01, r, 'hp', 2000, 1, 0.0005, 0.002), r() * S, 1 + r() * 2);
    return norm(out, 0.5);
  },
  fuse(r) { const S = 1, b = filt(noise(S + 0.3, r), 'hp', 3000); const m = lfo(r, 60); env(b, t => m(t) * 1.5); return norm(loopify(b, S), 0.5); },
  pour(r) { // water gushing through a breach
    const S = 4, b = filt(noise(S + 1, r, 'p'), 'bp', 700, 0.8), m = lfo(r, 12); env(b, t => 0.5 + m(t));
    const out = loopify(b, S);
    for (let i = 0; i < 400; i++) mixWrap(out, bubble(200 + r() * 700, 0.01 + r() * 0.03, 1), r() * S, 0.1 + r() * 0.2);
    return norm(out, 0.6);
  },
  gasHiss(r) { const S = 5, b = filt(noise(S + 1, r), 'bp', 1800, 0.5), m = lfo(r, 0.8); env(b, t => 0.4 + 0.6 * m(t)); const lo = filt(noise(S + 1, r, 'b'), 'lp', 160); mix(b, lo, 0, 0.8); return norm(loopify(b, S), 0.5); },
};

// ---------------- one-shots ----------------
function gunshot(r, { dist = 0, weight = 1 } = {}) {
  const b = buf(2.6);
  mix(b, burst(0.03, r, 'hp', 1500, 0.7, 0.0003, 0.006), 0, 1.6);           // crack
  mix(b, burst(0.5, r, 'lp', t => 5000 * Math.exp(-t * 18) + 300, 0.8, 0.001, 0.07), 0, 2.2);
  mix(b, env(tone(0.5, t => 50 + 110 * Math.exp(-t * 30)), dec(0.001, 0.09)), 0, 1.3 * weight);
  mix(b, burst(0.4, r, 'bp', 900, 0.8, 0.001, 0.05), 0, 1.2);
  drive(norm(b, 1), 3);
  // Rolling echoes off the empty country.
  const tail = env(filt(noise(2.4, r, 'p'), 'lp', t => 1400 * Math.exp(-t * 1.5) + 200), t => Math.min(1, t / 0.03) * Math.exp(-t / 0.55));
  const m = lfo(r, 9); env(tail, t => 0.5 + m(t));
  mix(b, tail, 0.02, 0.55);
  for (const [d, g] of [[0.23, 0.25], [0.41, 0.16], [0.77, 0.1]]) mix(b, burst(0.4, r, 'lp', 900, 0.7, 0.005, 0.08), d + r() * 0.05, g * 2);
  if (dist) { filt(b, 'lp', 2400 - dist * 1700); filt(b, 'hp', 80); }
  return fade(norm(b, 0.95), 0.0005, 0.3);
}
function explosion(r, size = 1, dist = 0) {
  const len = 4.5, b = buf(len);
  mix(b, burst(0.2, r, 'hp', 600, 0.7, 0.0005, 0.03), 0, 1.2 * (1 - dist));
  mix(b, env(filt(noise(3, r, 'b'), 'lp', t => 1800 * Math.exp(-t * 5) + 120), dec(0.004, 0.5 * size)), 0, 3);
  mix(b, env(filt(noise(2, r, 'p'), 'lp', t => 3000 * Math.exp(-t * 6) + 200), dec(0.002, 0.25)), 0, 2.5);
  mix(b, env(tone(1.6, t => 28 + 60 * Math.exp(-t * 9)), dec(0.003, 0.4 * size)), 0, 1.6);
  drive(norm(b, 1), 4);
  const m = lfo(r, 5);
  mix(b, env(filt(noise(len, r, 'b'), 'lp', 220), t => Math.min(1, t / 0.2) * Math.exp(-t / 1.3) * (0.4 + m(t))), 0, 1.6);
  if (dist < 0.5) for (let i = 0; i < 160; i++) { // earth raining down
    const t = 0.5 + Math.pow(r(), 1.5) * 2.6;
    mix(b, r() < 0.3 ? bubble(300 + r() * 900, 0.015, 1) : burst(0.05, r, 'bp', 300 + r() * 2000, 1.5, 0.001, 0.012), t, (0.1 + r() * 0.35) * (1.2 - t / 3.5));
  }
  if (dist) { filt(b, 'lp', 1200 - dist * 900); filt(b, 'lp', 1500 - dist * 1000); }
  return fade(norm(b, 0.95), 0.001, 0.8);
}
function click(r, f = 2500, d = 0.01, body = 1) {
  const b = buf(0.15);
  mix(b, burst(0.05, r, 'bp', f, 1.2, 0.0003, d * 0.5), 0, 1.5);
  mix(b, modal(0.15, f * 0.6, [[1, 1, d * 1.5], [1.52, 0.7, d], [2.31, 0.5, d * 0.8], [3.1, 0.3, d * 0.5]], r), 0, 0.5);
  mix(b, env(tone(0.08, 180), dec(0.001, 0.012)), 0, 0.5 * body);
  return b;
}
const scrape = (r, len, f = 3000) => { const m = lfo(r, 80); return env(filt(noise(len, r), 'bp', t => f * (1 + t / len * 0.4), 2), (t, k) => Math.sin(k * Math.PI) * (0.4 + m(t))); };
function slosh(r, len = 0.6, f = 500, n = 14) {
  const b = buf(len + 0.2), m = lfo(r, 14);
  mix(b, env(filt(noise(len, r, 'p'), 'bp', t => f * (0.7 + 0.8 * Math.sin(t / len * Math.PI)), 1.1), (t, k) => Math.sin(k * Math.PI) ** 1.5 * (0.5 + m(t))), 0, 1.5);
  for (let i = 0; i < n; i++) mix(b, bubble(180 + r() * 700, 0.01 + r() * 0.025, 0.5 + r()), r() * len, 0.08 + r() * 0.15);
  return b;
}
function squelch(r, len = 0.4) {
  const b = buf(len + 0.1), m = lfo(r, 40);
  mix(b, env(filt(noise(len, r, 'p'), 'bp', t => 300 + 900 * (t / len) + 300 * m(t), 5), (t, k) => Math.sin(k * Math.PI) * (0.3 + m(t * 1.3))), 0, 2);
  for (let i = 0; i < 6; i++) mix(b, bubble(120 + r() * 300, 0.02, 2), r() * len * 0.8, 0.3);
  mix(b, burst(len, r, 'lp', 400, 1, 0.01, 0.06, 'p'), 0, 1);
  return b;
}
// Breath and non-verbal voice through formant filters.
const VOWELS = { a: [750, 1150, 2500], o: [500, 850, 2500], u: [350, 700, 2400], e: [500, 1700, 2500], i: [300, 2100, 2900] };
function formant(src, v, q = 6) { const out = new Float32Array(src.length); VOWELS[v].forEach((f, i) => mix(out, filt(src.slice(), 'bp', f, q), 0, [1, 0.6, 0.25][i])); return out; }
function breath(r, len, inhale, v = 'a', rough = 0) {
  const src = noise(len, r, 'p');
  const b = formant(src, v, 3); mix(b, filt(noise(len, r), 'bp', inhale ? 2200 : 1400, 0.8), 0, 0.25);
  const m = lfo(r, 35);
  return env(b, (t, k) => Math.sin(Math.PI * Math.pow(k, inhale ? 1.4 : 0.6)) ** 1.5 * (1 - rough + rough * m(t) * 1.6));
}
function glottal(len, f, r, jit = 0.02) { const m = lfo(r, 25); return filt(tone(len, t => (typeof f === 'function' ? f(t) : f) * (1 + (m(t) - 0.5) * jit * 2), 'saw'), 'lp', 3000); }
function cough(r) {
  const b = buf(1.3); let t = 0; const n = 2 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const len = 0.16 + r() * 0.1, src = mix(noise(len, r, 'p'), glottal(len, 130 + r() * 60 - i * 10, r, 0.15), 0, 0.5);
    const c = env(formant(src, i % 2 ? 'o' : 'a', 3), dec(0.012, 0.06));
    mix(b, c, t, 1 - i * 0.15); mix(b, burst(0.1, r, 'bp', 1800, 1, 0.003, 0.03), t, 0.25);
    t += len + 0.06 + r() * 0.08;
  }
  mix(b, breath(r, 0.35, true, 'e', 0.6), Math.min(t, 0.9), 0.5);
  return fade(norm(b, 0.8));
}
function cloth(r, len = 0.4) { const m = lfo(r, 30); return env(filt(noise(len, r, 'p'), 'bp', 1200 + r() * 800, 0.7), (t, k) => Math.sin(k * Math.PI) * m(t)); }
function thud(r, f = 90, d = 0.08) { const b = buf(d * 6); mix(b, env(tone(d * 6, t => f * (1 + Math.exp(-t * 40))), dec(0.002, d)), 0, 1); mix(b, burst(d * 5, r, 'lp', 600, 0.8, 0.002, d * 0.6, 'p'), 0, 1.5); return b; }
function creak(r, len, f) { // stick-slip pulses through a wooden body
  const b = buf(len); let t = 0; const m = lfo(r, 6);
  while (t < len - 0.01) { b[Math.floor(t * SR)] = 0.5 + r() * 0.5; t += 1 / (f * (0.6 + 0.8 * m(t)) * (0.8 + 0.4 * Math.sin(t / len * Math.PI))); }
  const o = filt(b.slice(), 'bp', 500, 6); mix(o, filt(b.slice(), 'bp', 1150, 8), 0, 0.7); mix(o, filt(b, 'bp', 2300, 8), 0, 0.3);
  return env(o, (t, k) => Math.sin(k * Math.PI));
}

const SHOTS = {
  rifle: [3, r => gunshot(r)],
  rifleNear: [3, r => gunshot(r, { dist: 0.35, weight: 0.8 })],
  rifleFar: [3, r => { const b = gunshot(r, { dist: 0.9, weight: 0.6 }); return norm(fade(reverb(b, { size: 1.6, decay: 0.85, wet: 0.5, tail: 1 }), 0.002, 0.5), 0.8); }],
  mg: [2, r => {
    const b = buf(3.2), one = gunshot(r, { dist: 0.6, weight: 0.7 }).slice(0, SR * 0.5); fade(one, 0.001, 0.2);
    for (let i = 0; i < 12; i++) mix(b, one, i * 0.115 + r() * 0.01, 0.7 + r() * 0.3);
    return norm(fade(reverb(b, { size: 1.5, decay: 0.85, wet: 0.4, tail: 0.8 }), 0.001, 0.5), 0.85);
  }],
  mgFar: [2, r => { const b = buf(4); const one = burst(0.2, r, 'lp', 500, 1, 0.002, 0.03, 'p'); let t = 0; for (let k = 0; k < 3; k++) { const n = 5 + Math.floor(r() * 10); for (let i = 0; i < n; i++) { mix(b, one, t, 1); t += 0.12; } t += 0.4 + r() * 0.5; if (t > 3) break; } return norm(fade(reverb(b, { size: 1.8, decay: 0.88, wet: 0.8, tail: 1 }), 0.01, 0.5), 0.7); }],
  boom: [3, r => explosion(r, 1, 0)],
  boomMid: [3, r => explosion(r, 1, 0.55)],
  boomFar: [4, r => { const len = 4, m = lfo(r, 4); const b = env(filt(filt(noise(len, r, 'b'), 'lp', 160 + r() * 100), 'hp', 25), t => Math.min(1, t / 0.04) * Math.exp(-t / 0.9) * (0.5 + m(t))); mix(b, env(tone(1.5, t => 32 + 25 * Math.exp(-t * 8)), dec(0.02, 0.35)), 0, 0.25); return norm(fade(b, 0.005, 0.8), 0.9); }],
  bomb: [1, r => explosion(r, 0.6, 0.1)],
  thunder: [2, r => {
    const len = 7, b = buf(len), m = lfo(r, 3), m2 = lfo(r, 11);
    mix(b, env(filt(noise(len, r, 'b'), 'lp', t => 500 * Math.exp(-t) + 130), t => Math.min(1, t / 0.3) * Math.exp(-t / 2.2) * (0.3 + m(t) * 1.2) * (0.7 + 0.5 * m2(t))));
    mix(b, env(filt(noise(3, r, 'p'), 'bp', 400, 0.7), t => Math.min(1, t / 0.1) * Math.exp(-t / 0.6) * m2(t * 2)), 0.1, 0.5);
    return norm(fade(b, 0.01, 1.5), 0.9);
  }],
  incoming: [3, (r, i) => { // descending shriek, 1.7 s
    const len = 1.75, f0 = 1500 + i * 250 + r() * 200;
    const f = t => f0 * (1 - 0.62 * Math.pow(t / len, 0.8)) * (1 + 0.006 * Math.sin(t * 50));
    const b = env(filt(noise(len, r), 'bp', f, 14), (t, k) => 0.05 + k * k * 1.2);
    mix(b, env(tone(len, f), (t, k) => k * k * 0.12));
    mix(b, env(filt(noise(len, r, 'p'), 'bp', t => f(t) * 0.5, 2), (t, k) => k * k * k * 0.8));
    return norm(fade(b, 0.05, 0.01), 0.8);
  }],
  bolt: [2, r => { const b = buf(0.75); mix(b, click(r, 2200, 0.008), 0.0, 0.8); mix(b, scrape(r, 0.1, 2600), 0.1, 0.5); mix(b, click(r, 1700, 0.012), 0.2, 1); mix(b, scrape(r, 0.1, 3200), 0.3, 0.5); mix(b, click(r, 2000, 0.012), 0.4, 1); mix(b, click(r, 2800, 0.01), 0.52, 0.9); return norm(b, 0.7); }],
  casing: [3, r => { const b = buf(0.6); const f = 3200 + r() * 900; for (let i = 0; i < 3; i++) mix(b, modal(0.25, f, [[1, 1, 0.05], [1.48, 0.6, 0.04], [2.1, 0.4, 0.03]], r), [0, 0.13, 0.21][i] + r() * 0.02, 1 / (i + 1.5)); return norm(b, 0.4); }],
  reload: [1, r => { const b = buf(2.3); mix(b, cloth(r, 0.4), 0, 0.5); mix(b, click(r, 2200, 0.01), 0.05); mix(b, scrape(r, 0.12), 0.15, 0.5); mix(b, click(r, 1700, 0.012), 0.28);
    for (let i = 0; i < 4; i++) mix(b, click(r, 4000 + r() * 1500, 0.006, 0), 0.55 + i * 0.07 + r() * 0.03, 0.4);
    mix(b, click(r, 3000, 0.01), 0.95, 0.8);
    for (let i = 0; i < 5; i++) mix(b, click(r, 2400 - i * 100, 0.008), 1.15 + i * 0.09, 0.6);
    mix(b, scrape(r, 0.45, 1800), 1.12, 0.4); mix(b, scrape(r, 0.1, 3200), 1.9, 0.5); mix(b, click(r, 2000, 0.012), 2.0); mix(b, click(r, 2800, 0.01), 2.12); return norm(b, 0.7); }],
  dry: [1, r => norm(click(r, 3000, 0.006, 0.5), 0.6)],
  rounds: [1, r => { const b = buf(0.7); for (let i = 0; i < 9; i++) mix(b, modal(0.15, 2500 + r() * 2500, [[1, 1, 0.03], [1.6, 0.5, 0.02]], r), r() * 0.4, 0.3 + r() * 0.5); return norm(b, 0.5); }],
  crack: [3, r => { // a bullet passing close: supersonic snap then whine
    const b = buf(1.2); mix(b, burst(0.02, r, 'hp', 2500, 0.7, 0.0002, 0.003), 0, 2);
    const f0 = 2500 + r() * 1500; mix(b, env(filt(noise(0.5, r), 'bp', t => f0 * (1 - t * 1.3), 10), dec(0.005, 0.12)), 0.005, 2.5);
    mix(b, thud(r, 140, 0.04), 0.03, 0.8); mix(b, burst(0.3, r, 'bp', 1200, 1, 0.002, 0.06), 0.03, 0.8);
    mix(b, gunshot(r, { dist: 1 }).slice(0, SR * 0.8), 0.35, 0.35);
    return norm(fade(b, 0.0005, 0.2), 0.9);
  }],
  zip: [3, r => norm(env(filt(noise(0.25, r), 'bp', t => 3500 - t * 9000, 6), (t, k) => Math.sin(k * Math.PI) ** 2), 0.5)],
  flarePop: [1, r => { const b = buf(1.6); mix(b, env(tone(0.3, t => 120 + 300 * Math.exp(-t * 40)), dec(0.001, 0.05))); mix(b, burst(0.3, r, 'bp', 800, 1, 0.001, 0.04), 0, 1.5);
    mix(b, env(filt(noise(1.2, r), 'bp', t => 1500 + t * 1500, 3), (t, k) => Math.sin(k * Math.PI) * 0.5), 0.05, 0.6); mix(b, burst(0.2, r, 'bp', 1500, 1, 0.001, 0.03), 1.1, 0.5); return norm(fade(b, 0.001, 0.2), 0.8); }],
  wade: [5, r => norm(fade(slosh(r, 0.45 + r() * 0.3, 350 + r() * 300, 16)), 0.6)],
  splash: [3, r => { const b = slosh(r, 0.5, 900, 20); mix(b, burst(0.5, r, 'bp', 1800, 0.7, 0.003, 0.1), 0, 1.2); mix(b, thud(r, 120, 0.05), 0, 0.5); return norm(fade(b), 0.7); }],
  splashFar: [2, r => norm(fade(filt(slosh(r, 0.4, 700, 10), 'lp', 1500)), 0.6)],
  mud: [5, r => { const b = squelch(r, 0.3 + r() * 0.2); mix(b, cloth(r, 0.35), 0, 0.25); return norm(fade(b), 0.6); }],
  step: [3, r => { const b = buf(0.6); mix(b, thud(r, 110, 0.05)); mix(b, modal(0.2, 160 + r() * 60, [[1, 1, 0.04], [2.3, 0.5, 0.03]], r), 0, 0.5); mix(b, cloth(r, 0.4), 0, 0.4); mix(b, click(r, 3000, 0.006, 0), 0.12, 0.15); return norm(fade(b), 0.6); }],
  cloth: [3, r => norm(cloth(r, 0.3 + r() * 0.3), 0.4)],
  pump: [2, r => { const b = buf(0.9); mix(b, creak(r, 0.35, 90 + r() * 40), 0, 1); mix(b, filt(creak(r, 0.3, 300), 'bp', 1800, 3), 0.02, 0.8);
    mix(b, click(r, 900, 0.02), 0.36, 0.5); mix(b, slosh(r, 0.45, 600, 25), 0.36, 0.9); mix(b, thud(r, 80, 0.06), 0.36, 0.5); return norm(fade(b), 0.7); }],
  gong: [1, r => { const b = buf(4); const parts = [[1, 1, 1.1], [2.32, 0.8, 0.8], [2.76, 0.5, 0.7], [4.1, 0.5, 0.45], [5.4, 0.35, 0.3], [6.8, 0.2, 0.2]];
    for (let i = 0; i < 6; i++) { const h = modal(2.5, 620, parts, r); mix(h, burst(0.02, r, 'hp', 2000, 1, 0.0005, 0.004), 0, 1); mix(b, h, i * 0.24 + (i % 2) * 0.02, i % 2 ? 0.7 : 1); }
    return norm(fade(b, 0.001, 0.8), 0.8); }],
  clink: [4, r => { const b = buf(0.8); const n = 1 + Math.floor(r() * 3); for (let i = 0; i < n; i++) mix(b, modal(0.5, 1100 + r() * 1800, [[1, 1, 0.08], [2.41, 0.6, 0.06], [3.9, 0.4, 0.04], [5.2, 0.2, 0.02]], r), i * (0.08 + r() * 0.15), 1 - i * 0.25); return norm(fade(b, 0.001, 0.1), 0.6); }],
  wire: [3, r => { const b = buf(1.4); // twang of a struck strand plus rattling barbs
    const f = 90 + r() * 60; for (let h = 1; h < 14; h++) mix(b, env(tone(1.2, t => f * h * (1 + 0.002 * h * h) * (1 + 0.03 * Math.exp(-t * 10))), dec(0.002, 0.5 / Math.sqrt(h))), 0, 0.5 / h);
    for (let i = 0; i < 14; i++) mix(b, modal(0.1, 2000 + r() * 3000, [[1, 1, 0.02], [1.7, 0.5, 0.015]], r), r() * 0.9, 0.3 * r() + 0.1);
    return norm(fade(b, 0.001, 0.2), 0.6); }],
  wirewind: [2, r => { const len = 3.5, m = lfo(r, 1.5), b = buf(len); // aeolian moaning in the wire
    for (const [f, g] of [[420, 1], [630, 0.5], [845, 0.3]]) mix(b, filt(noise(len, r), 'bp', t => f * (0.85 + 0.3 * m(t)), 40), 0, g);
    mix(b, formant(filt(noise(len, r, 'p'), 'bp', 500, 4), 'o', 8), 0, 0.3);
    return norm(env(b, (t, k) => Math.sin(k * Math.PI) ** 2), 0.6); }],
  plop: [3, r => { const b = buf(1.5); mix(b, env(tone(0.4, t => 70 + 160 * Math.exp(-t * 25)), dec(0.003, 0.07))); mix(b, burst(0.4, r, 'lp', 500, 1, 0.003, 0.06, 'p'), 0, 1.5);
    mix(b, env(filt(noise(1.3, r), 'bp', 3000, 0.8), t => Math.min(1, t / 0.1) * Math.exp(-t / 0.4)), 0.1, 0.12); return norm(fade(b, 0.001, 0.2), 0.8); }],
  gasIn: [1, r => { const len = 1.2; return norm(env(filt(noise(len, r), 'bp', t => 500 + 300 * t, 3), (t, k) => k * k), 0.5); }], // soft flutter, no shriek
  maskOn: [1, r => { const b = buf(0.9); mix(b, cloth(r, 0.5), 0, 1); mix(b, creak(r, 0.15, 200), 0.3, 0.3); mix(b, burst(0.05, r, 'bp', 1500, 1, 0.001, 0.01), 0.55, 1.5); mix(b, thud(r, 150, 0.03), 0.55, 0.6); return norm(fade(b), 0.6); }],
  maskOff: [1, r => { const b = buf(0.8); mix(b, cloth(r, 0.35)); mix(b, breath(r, 0.5, true, 'a'), 0.25, 1.2); return norm(fade(b), 0.6); }],
  maskBreath: [3, r => { // hollow breathing inside the facepiece, with the valve fluttering
    const b = buf(2.2); const i = filt(breath(r, 0.8, true, 'o'), 'pk', 600, 3, 10); mix(b, i, 0, 0.8);
    const ex = filt(breath(r, 1.0, false, 'u'), 'pk', 450, 3, 10); env(ex, t => 0.6 + 0.4 * Math.sin(t * TAU * 38)); mix(b, ex, 1.0, 1.2);
    filt(b, 'lp', 2500); return norm(fade(b), 0.6); }],
  breath: [4, r => { const b = buf(1.5); mix(b, breath(r, 0.5, true, 'e', 0.3), 0, 0.7); mix(b, breath(r, 0.7, false, 'a', 0.4), 0.6, 1); return norm(fade(b), 0.5); }],
  cough: [4, cough],
  heart: [1, r => { const b = buf(0.7); const th = f => env(tone(0.25, t => f * (1 + 0.5 * Math.exp(-t * 30))), dec(0.008, 0.05)); mix(b, th(52), 0, 1); mix(b, th(46), 0.24, 0.7); return norm(drive(b, 1.5), 0.9); }],
  hurt: [3, r => { const b = buf(0.7); mix(b, thud(r, 70, 0.1), 0, 1.2); const g = env(formant(mix(glottal(0.35, t => 150 - t * 120, r, 0.06), noise(0.35, r, 'p'), 0, 0.4), 'a', 5), dec(0.02, 0.1)); mix(b, g, 0.04, 0.9); return norm(fade(b), 0.8); }],
  strike: [3, r => { const b = buf(0.6); mix(b, env(filt(noise(0.15, r, 'p'), 'bp', t => 500 + t * 5000, 2), (t, k) => k * k), 0, 0.8); mix(b, thud(r, 90, 0.07), 0.13, 1.5); mix(b, modal(0.2, 300 + r() * 100, [[1, 1, 0.03], [2.7, 0.6, 0.02]], r), 0.13, 0.6); mix(b, click(r, 2500, 0.01), 0.14, 0.3); return norm(fade(drive(norm(b), 2)), 0.8); }],
  bodyfall: [2, r => { const b = buf(1); mix(b, thud(r, 60, 0.1)); mix(b, squelch(r, 0.4), 0.02, 0.6); mix(b, click(r, 2000, 0.01), 0.1, 0.2); return norm(fade(b), 0.7); }],
  scramble: [2, r => { const b = buf(1.6); for (let i = 0; i < 6; i++) { mix(b, squelch(r, 0.25), i * 0.22 + r() * 0.05, 0.8); mix(b, thud(r, 100, 0.04), i * 0.22, 0.4); } mix(b, cloth(r, 1.2), 0, 0.5); return norm(fade(b), 0.7); }],
  whistle: [2, r => { const len = 1.3, f = 2700 + r() * 300; const b = tone(len, t => f * (1 + 0.04 * Math.sin(t * TAU * 28))); env(b, t => (0.6 + 0.4 * Math.sin(t * TAU * 28)) * adsr(0.03, len - 0.2, 0.15)(t)); mix(b, env(filt(noise(len, r), 'bp', f, 5), adsr(0.03, len - 0.2, 0.15)), 0, 0.8); return norm(fade(reverb(filt(b, 'lp', 3500), { size: 1.7, decay: 0.86, wet: 0.6, tail: 1.5 }), 0.01, 0.5), 0.6); }],
  bandage: [2, r => { const b = buf(1.2); mix(b, env(filt(noise(0.35, r), 'bp', 2500, 1), t => (Math.sin(t * 400) > 0 ? 1 : 0.3) * Math.sin(t / 0.35 * Math.PI)), 0, 0.6); for (let i = 0; i < 3; i++) mix(b, cloth(r, 0.25), 0.4 + i * 0.25, 1); return norm(fade(b), 0.5); }],
  crate: [2, r => { const b = buf(1.2); mix(b, creak(r, 0.4, 60), 0, 1); for (let i = 0; i < 4; i++) { mix(b, thud(r, 130 + r() * 60, 0.04), 0.4 + i * 0.17 + r() * 0.05, 0.6); mix(b, modal(0.2, 220 + r() * 200, [[1, 1, 0.04], [2.2, 0.5, 0.03]], r), 0.4 + i * 0.17, 0.4); } return norm(fade(b), 0.6); }],
  sandbag: [3, r => { const b = buf(0.6); mix(b, thud(r, 65, 0.08), 0, 1.5); mix(b, burst(0.4, r, 'bp', 700, 0.7, 0.005, 0.08, 'p'), 0, 1.2); return norm(fade(b), 0.7); }],
  collapse: [1, r => { const b = buf(2.5); mix(b, creak(r, 0.5, 50), 0, 0.8); mix(b, burst(0.1, r, 'bp', 1200, 1, 0.001, 0.03), 0.4, 2); mix(b, env(filt(noise(2, r, 'b'), 'lp', 400), dec(0.05, 0.5)), 0.45, 2); mix(b, slosh(r, 1.5, 600, 60), 0.6, 1.5); return norm(fade(b, 0.01, 0.4), 0.8); }],
  tinnitus: [1, () => norm(env(mix(tone(4, 3400), tone(4, 3413), 0, 0.5), t => Math.min(1, t / 0.05) * Math.exp(-t / 1.2)), 0.25)],
  refuse: [1, r => norm(mix(thud(r, 120, 0.03), click(r, 800, 0.01), 0, 0.3), 0.35)],
  tick: [1, r => norm(mix(click(r, 1800, 0.006, 0.3), buf(0.15)), 0.3)],
  // Watch ticking for the last and first moments.
  watch: [1, r => { const b = buf(0.1); mix(b, click(r, 5000, 0.003, 0).slice(0, b.length)); return norm(fade(b), 0.3); }],
  // Non-verbal human sounds.
  moan: [3, r => { const len = 1.6 + r(); const f0 = 140 + r() * 60; const src = mix(glottal(len, t => f0 * (1 + 0.25 * Math.sin(t / len * Math.PI)) * (1 - t * 0.08), r, 0.04), noise(len, r, 'p'), 0, 0.25);
    const b = env(formant(src, r() < 0.5 ? 'o' : 'u', 6), (t, k) => Math.sin(k * Math.PI) ** 1.5); return norm(b, 0.6); }],
  sob: [2, r => { const b = buf(1.6); for (let i = 0; i < 4; i++) mix(b, breath(r, 0.14, true, 'i', 0.5), i * 0.2, 1); mix(b, env(formant(glottal(0.6, t => 220 - t * 80, r, 0.05), 'u'), (t, k) => Math.sin(k * Math.PI)), 0.9, 0.25); return norm(fade(b), 0.5); }],
  // Stand-in cry if a recorded voice is missing.
  cry: [3, r => { const len = 1.1, f0 = 190 + r() * 50; const src = glottal(len, t => f0 * (1 + 0.3 * Math.sin(Math.min(1, t / len * 1.3) * Math.PI)), r, 0.03); mix(src, noise(len, r, 'p'), 0, 0.2);
    const a = formant(src, 'e', 6), o = formant(src, 'a', 6); for (let i = 0; i < a.length; i++) { const k = i / a.length; a[i] = (a[i] * (1 - k) + o[i] * k) * Math.sin(k * Math.PI); } return norm(a, 0.6); }],
  // Dawn: a lark, far off, and drips slowing.
  lark: [3, r => { const b = buf(4); let t = 0.05; while (t < 3.4) { const n = 2 + Math.floor(r() * 7), f = 2800 + r() * 2500, d = 0.03 + r() * 0.06, sw = (r() - 0.5) * 2500;
    for (let i = 0; i < n && t < 3.6; i++) { mix(b, env(tone(d, x => f + sw * x / d + 300 * Math.sin(x * 300)), (x, k) => Math.sin(k * Math.PI) ** 2), t, 0.5 + r() * 0.5); t += d + 0.015 + r() * 0.02; } t += r() * 0.25; }
    return norm(fade(reverb(b, { wet: 0.3, tail: 0.8, size: 1.3 }), 0.01, 0.5), 0.4); }],
  sting: [1, r => { const b = buf(4); mix(b, env(tone(4, t => 41 + 20 * Math.exp(-t * 6)), dec(0.01, 1.2))); mix(b, env(filt(noise(4, r, 'b'), 'lp', 200), dec(0.01, 0.8)), 0, 0.8); return norm(fade(b, 0.002, 1), 0.9); }],
};

export const SOUND_NAMES = [...Object.keys(SHOTS), ...Object.keys(LOOPS)];
export const variants = name => SHOTS[name]?.[0] ?? 1;
export const isLoop = name => name in LOOPS;
export function render(name, i = 0) {
  let h = 7; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const r = rand(h + i * 101);
  for (let k = 0; k < 5; k++) r();
  return LOOPS[name] ? LOOPS[name](r) : SHOTS[name][1](r, i);
}
