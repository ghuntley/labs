// Synthesised sound effects: scrapes, chimes, the crowd and the pyro.
// Everything is generated into buffers once, so playback is immediate.

const SR = 32000;
function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 1073741823.5) - 1; }

// One-pole state variable filter, good enough for noise shaping.
function svf() { let lp = 0, bp = 0; return (x, f, q = 1) => { const F = 2 * Math.sin(Math.PI * Math.min(f, SR / 6.5) / SR); lp += F * bp; const hp = x - lp - bp / q; bp += F * hp; return [lp, bp, hp]; }; }
function make(sec, fn) { const n = Math.floor(sec * SR), d = new Float32Array(n); fn(d, n); let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(d[i])); const fade = Math.min(n, 200); for (let i = 0; i < n; i++) d[i] = d[i] / (pk || 1) * 0.9 * (i > n - fade ? (n - i) / fade : 1); return d; }

function bell(d, at, f, amp, dec = 0.4) {
  const i0 = Math.floor(at * SR);
  for (let i = i0; i < d.length; i++) { const t = (i - i0) / SR, e = Math.exp(-t / dec) * Math.min(1, t / 0.003); if (e < 0.001 && t > 0.1) break; d[i] += amp * e * (Math.sin(6.2832 * f * t) + 0.4 * Math.sin(6.2832 * f * 2.76 * t) * Math.exp(-t / (dec * 0.3)) + 0.2 * Math.sin(6.2832 * f * 5.4 * t) * Math.exp(-t / 0.05)); }
}
function noise(d, at, sec, amp, f0, f1, { q = 1, att = 0.005, mode = 1, seed = 3, shape = 2 } = {}) {
  const r = rng(seed), F = svf(), i0 = Math.floor(at * SR), n = Math.floor(sec * SR);
  for (let i = 0; i < n && i0 + i < d.length; i++) { const u = i / n, t = i / SR; d[i0 + i] += amp * F(r(), f0 * (f1 / f0) ** u, q)[mode] * Math.min(1, t / att) * (1 - u) ** shape; }
}
function thump(d, at, f0, f1, sec, amp) { let ph = 0; const i0 = Math.floor(at * SR), n = sec * SR; for (let i = 0; i < n && i0 + i < d.length; i++) { const u = i / n; ph += 6.2832 * (f1 + (f0 - f1) * Math.exp(-u * 6)) / SR; d[i0 + i] += amp * Math.sin(ph) * (1 - u) ** 2 * Math.min(1, i / 60); } }

// A crowd is many short claps over a formant-filtered roar.
function crowd(sec, { claps = 300, roar = 1, up = true, seed = 5, att = 0.25 }) {
  return make(sec, (d, n) => {
    const r = rng(seed), R = () => r() * 0.5 + 0.5;
    const env = u => Math.min(1, u * sec / att) * (1 - u) ** 1.3;
    const fs = [svf(), svf(), svf(), svf()], fr = up ? [700, 1150, 2500, 500] : [420, 800, 300, 600];
    for (let i = 0; i < n; i++) {
      const u = i / n, x = r(), wob = 1 + 0.06 * Math.sin(i / SR * 5) + (up ? 0.1 * u : -0.15 * u);
      let v = 0; for (let k = 0; k < 4; k++) v += fs[k](x, fr[k] * wob, k === 2 ? 1.5 : 3)[1] * (k === 2 ? 0.5 : 1);
      d[i] += v * env(u) * roar * 0.5;
    }
    // individual whoops
    for (let k = 0; k < (up ? 14 : 10); k++) {
      const st = Math.floor(R() * 0.4 * n), len = Math.floor((0.4 + R() * 0.8) * SR), f = up ? 300 + R() * 500 : 130 + R() * 120, F = svf(); let ph = 0;
      for (let i = 0; i < len && st + i < n; i++) { const u = i / len; ph += (f * (up ? 1 + 0.5 * Math.sin(u * 2.5) : 1.1 - 0.3 * u) * (1 + 0.01 * Math.sin(i / 300))) / SR; const s = (ph % 1) * 2 - 1; d[st + i] += F(s, up ? 1200 : 500, 2)[1] * Math.sin(u * Math.PI) * 0.05 * env((st + i) / n) * roar; }
    }
    for (let k = 0; k < claps; k++) {
      const u = R() ** 1.3, st = Math.floor(u * n), F = svf(), f = 900 + R() * 1800, a = (0.3 + R() * 0.7) * env(u);
      for (let i = 0; i < 500 && st + i < n; i++) d[st + i] += F(r(), f, 1.2)[1] * Math.exp(-i / 90) * a;
    }
  });
}

export const SFX = {
  // bow crunching on a muted string
  scrape0: () => scrape(1), scrape1: () => scrape(2), scrape2: () => scrape(3), scrape3: () => scrape(4),
  tick: () => make(0.05, d => { thump(d, 0, 1800, 1200, 0.03, 0.5); noise(d, 0, 0.02, 0.4, 3000, 3000); }),
  knock: () => make(0.12, d => { thump(d, 0, 900, 700, 0.08, 1); noise(d, 0, 0.03, 0.5, 2200, 1500, { q: 3 }); }),
  hover: () => make(0.06, d => bell(d, 0, 1320, 0.5, 0.02)),
  select: () => make(0.5, d => { bell(d, 0, 880, 0.6, 0.12); bell(d, 0.06, 1318.5, 0.6, 0.18); }),
  back: () => make(0.3, d => { bell(d, 0, 880, 0.6, 0.08); bell(d, 0.05, 659.3, 0.6, 0.1); }),
  refuse: () => make(0.18, d => { thump(d, 0, 180, 140, 0.08, 1); thump(d, 0.08, 150, 120, 0.09, 0.8); }),
  chime: () => make(1.2, d => { [0, 7, 12, 16, 19, 24].forEach((s, i) => bell(d, i * 0.045, 587.3 * 2 ** (s / 12), 0.5, 0.35)); noise(d, 0, 0.8, 0.15, 4000, 5000, { att: 0.1 }); }),
  ready: () => make(1.0, d => { [0, 4, 7, 12].forEach((s, i) => bell(d, i * 0.07, 880 * 2 ** (s / 12), 0.5, 0.3)); }),
  mult: () => make(0.5, d => { bell(d, 0, 1174.7, 0.6, 0.15); bell(d, 0.05, 1760, 0.4, 0.2); }),
  star: () => make(1.0, d => { bell(d, 0, 1568, 0.7, 0.3); bell(d, 0.08, 2093, 0.6, 0.4); thump(d, 0, 300, 150, 0.15, 0.5); }),
  boom: () => make(2.2, d => { thump(d, 0, 140, 38, 1.4, 1.4); noise(d, 0, 1.8, 0.9, 3000, 200, { mode: 0, att: 0.01 }); noise(d, 0, 1.2, 0.25, 5000, 3000, { mode: 2 }); [0, 7, 12, 16, 24].forEach((s, i) => bell(d, 0.02 + i * 0.03, 293.7 * 2 ** (s / 12), 0.25, 0.7)); }),
  whoosh: () => make(0.5, (d, n) => { const r = rng(4), F = svf(); for (let i = 0; i < n; i++) { const u = i / n; d[i] = F(r(), 400 + 2500 * Math.sin(u * Math.PI), 1.5)[1] * Math.sin(u * Math.PI) ** 2; } }),
  fizzle: () => make(0.7, d => { noise(d, 0, 0.7, 0.6, 3000, 200, { q: 2 }); thump(d, 0, 400, 80, 0.5, 0.4); }),
  snap: () => make(0.4, (d, n) => { let ph = 0; for (let i = 0; i < n; i++) { const t = i / SR; ph += (220 * Math.exp(-t * 5) + 50) / SR; d[i] = ((ph % 1) * 2 - 1) * Math.exp(-t / 0.1) * 0.6; } noise(d, 0, 0.05, 1, 3000, 2000); }),
  cheer: () => crowd(2.6, { claps: 500 }),
  cheerS: () => crowd(1.4, { claps: 160, seed: 8, roar: 0.8 }),
  ovation: () => crowd(4.5, { claps: 1400, seed: 12, att: 0.4 }),
  boo: () => crowd(2.2, { claps: 0, up: false, seed: 4, att: 0.3 }),
};
function scrape(seed) {
  return make(0.22, (d, n) => {
    const r = rng(seed * 31), F = svf(), G = svf(), f = 140 + seed * 47; let ph = 0, jit = 0;
    for (let i = 0; i < n; i++) {
      const u = i / n; if (i % 200 === 0) jit = r() * 0.3; ph += f * (1 + jit + u * 0.4) / SR;
      const stick = ((ph % 1) < 0.3 ? 1 : -0.4) + r() * 0.8;
      d[i] = (F(stick, 900 + seed * 300, 4)[1] + G(stick, 2600, 5)[1] * 0.6) * Math.min(1, i / 150) * (1 - u) ** 1.5;
    }
  });
}
export const SFX_RATE = SR;
