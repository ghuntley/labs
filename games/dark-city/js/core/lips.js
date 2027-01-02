// Reads the movement of a mouth out of recorded speech: how far the jaw drops,
// and whether the lips are rounded or spread.
export const LIPS_HZ = 60;

// A two-pole band-pass filter, run sample by sample.
function band(f, q, rate) {
  const w = 2 * Math.PI * f / rate, al = Math.sin(w) / (2 * q), a0 = 1 + al;
  const b0 = al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return x => { const y = b0 * (x - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
}
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
function pct(a, p) { const s = Float32Array.from(a).sort(); return s[Math.min(s.length - 1, Math.floor(s.length * p))] || 0; }

// Returns { open, round, wide, stress }, one value per 1/LIPS_HZ second, each 0..1.
export function lipTrack(d, rate) {
  // speech shape lives below 5 kHz, so a lower rate is plenty
  const step = Math.max(1, Math.floor(rate / 11000)), r = rate / step, hop = r / LIPS_HZ, n = Math.max(1, Math.ceil(d.length / step / hop));
  const lo = band(380, 1.2, r), mid = band(850, 1.3, r), hi = band(2100, 1.3, r);
  const E = new Float32Array(n), L = new Float32Array(n), M = new Float32Array(n), H = new Float32Array(n);
  let i = 0;
  for (let k = 0; k < n; k++) {
    const end = Math.min(d.length / step, Math.floor((k + 1) * hop)); let e = 0, l = 0, m = 0, h = 0; const c = Math.max(1, end - i);
    for (; i < end; i++) {
      let x = 0; for (let j = 0; j < step; j++) x += d[i * step + j]; x /= step;
      const a = lo(x), b = mid(x), f = hi(x); l += a * a; m += b * b; h += f * f; e += a * a + 1.5 * b * b + f * f;
    }
    E[k] = Math.sqrt(e / c); L[k] = l / c; M[k] = m / c; H[k] = h / c;
  }
  const top = Math.max(pct(E, 0.95), 1e-4);
  // the balance of each voice differs, so judge vowels against this speaker's own average
  const voiced = []; for (let k = 0; k < n; k++) if (E[k] > top * 0.3) voiced.push(k);
  const f1 = k => Math.log((M[k] + 1e-9) / (L[k] + 1e-9)), f2 = k => Math.log((H[k] + 1e-9) / (L[k] + M[k] + 1e-9));
  const mean = f => voiced.reduce((s, k) => s + f(k), 0) / Math.max(1, voiced.length), m1 = mean(f1), m2 = mean(f2);
  const open = new Float32Array(n), round = new Float32Array(n), wide = new Float32Array(n), stress = new Float32Array(n);
  const raw = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    // measure against the loudest moment nearby, so that quiet phrases still move and syllables part
    let near = top * 0.45; for (let j = Math.max(0, k - 12); j < Math.min(n, k + 12); j++) near = Math.max(near, E[j]);
    const v = clamp((E[k] / near - 0.15) / 0.65);
    raw[k] = v ** 0.8 * (0.8 + 0.2 * clamp(E[k] / top));
  }
  let o = 0, ro = 0, wi = 0, slow = 0.35, fast = 0;
  for (let k = 0; k < n; k++) {
    const v = raw[Math.min(n - 1, k + 2)]; // lips lead the sound a little
    o += (v - o) * (v > o ? 0.55 : 0.4);
    if (E[k] > top * 0.2) {
      const a = f1(k) - m1, b = f2(k) - m2;
      ro += (clamp((-b - 0.1) / 1.0) * clamp(1 - a / 1.5) - ro) * 0.3; wi += (clamp((b - 0.1) / 1.0) - wi) * 0.3;
    } else { ro *= 0.9; wi *= 0.9; }
    const lv = clamp(E[k] / top); fast += (lv - fast) * 0.12; slow += (lv - slow) * 0.02;
    open[k] = o; round[k] = ro; wide[k] = wi; stress[k] = clamp((fast - slow * 0.9) * 2.5);
  }
  return { open, round, wide, stress };
}

// The mouth at time t of a track.
export function lipsAt(tr, t, out = {}) {
  const k = Math.floor(t * LIPS_HZ), ok = k >= 0 && k < tr.open.length;
  out.open = ok ? tr.open[k] : 0; out.round = ok ? tr.round[k] : 0; out.wide = ok ? tr.wide[k] : 0; out.stress = ok ? tr.stress[k] : 0;
  return out;
}
