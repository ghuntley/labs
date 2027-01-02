// Every sound effect and music layer is synthesised here into plain sample arrays.
import { rng } from '../core/util.js';

export const SR = 32000;
const TAU = Math.PI * 2;
let R = rng(99);
const nz = () => R() * 2 - 1;
const buf = s => new Float32Array(Math.ceil(s * SR));

// state-variable filter, one sample at a time
class SVF {
  constructor() { this.a = 0; this.b = 0; }
  run(x, f, q = 0.7) {
    const g = Math.tan(Math.PI * Math.min(f, SR * 0.45) / SR), k = 1 / q, a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2;
    const v3 = x - this.b, v1 = a1 * this.a + a2 * v3, v2 = this.b + a2 * this.a + a3 * v3;
    this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b; this.lp = v2; this.bp = v1; this.hp = x - k * v1 - v2; return v2;
  }
}
function norm(b, peak = 0.9) { let m = 1e-6; for (const v of b) m = Math.max(m, Math.abs(v)); const k = peak / m; for (let i = 0; i < b.length; i++) b[i] *= k; const f = Math.min(200, b.length >> 2); for (let i = 0; i < f; i++) b[b.length - 1 - i] *= i / f; return b; }
const sat = (x, k = 2) => Math.tanh(x * k);

// Layer helpers write into b.
function tone(b, { at = 0, dur, f0, f1 = f0, curve = 1, amp = 1, att = 0.002, dec = 4, type = 'sin', drive = 0, fm = 0, fmr = 2 }) {
  const s0 = Math.floor(at * SR), n = Math.min(b.length - s0, Math.floor(dur * SR)); let ph = 0, pm = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, k = i / n, f = f0 * Math.pow(f1 / f0, Math.pow(k, curve));
    ph += f / SR; pm += f * fmr / SR;
    const p = ph + (fm ? Math.sin(pm * TAU) * fm * (1 - k) : 0), w = p - Math.floor(p);
    let v = type === 'sin' ? Math.sin(w * TAU) : type === 'saw' ? w * 2 - 1 : type === 'sq' ? (w < 0.5 ? 0.7 : -0.7) : 1 - 4 * Math.abs(w - 0.5);
    if (drive) v = sat(v, drive);
    b[s0 + i] += v * amp * Math.min(1, t / att) * Math.exp(-dec * k) * Math.min(1, (n - i) / 100);
  }
}
function noise(b, { at = 0, dur, f0 = 1000, f1 = f0, q = 0.7, amp = 1, att = 0.002, dec = 4, mode = 'lp', drive = 0, grain = 0, hold = 0 }) {
  const s0 = Math.floor(at * SR), n = Math.min(b.length - s0, Math.floor(dur * SR)), F = new SVF(); let g = 1;
  for (let i = 0; i < n; i++) {
    const t = i / SR, k = i / n;
    if (grain && i % 256 === 0) g = 1 - grain + grain * R() * 1.6;
    F.run(nz(), f0 * Math.pow(f1 / f0, k), q);
    let v = F[mode]; if (drive) v = sat(v, drive);
    const e = k < hold ? 1 : Math.exp(-dec * (k - hold) / (1 - hold));
    b[s0 + i] += v * amp * g * Math.min(1, t / att) * e * Math.min(1, (n - i) / 200);
  }
}
function echo(b, taps = [[0.11, 0.3], [0.23, 0.2], [0.41, 0.12]]) {
  const src = b.slice();
  for (const [d, g] of taps) { const o = Math.floor(d * SR); let l = 0; for (let i = o; i < b.length; i++) { l += (src[i - o] - l) * 0.25; b[i] += l * g; } }
  return b;
}
function loopify(b, x = 0.25) { const n = Math.floor(x * SR), out = b.slice(0, b.length - n); for (let i = 0; i < n; i++) { const k = i / n; out[i] = b[i] * k + b[out.length + i] * (1 - k); } return out; }
const midi = m => 440 * Math.pow(2, (m - 69) / 12);

const SFX = {
  power() { const b = buf(2.2); // the 20 cm powergun: crack, falling bolt, chest thump, rolling tail
    noise(b, { dur: 0.08, f0: 9000, f1: 2000, amp: 1.4, dec: 5, mode: 'hp' });
    tone(b, { dur: 0.5, f0: 2400, f1: 70, curve: 0.45, amp: 0.7, dec: 4, type: 'saw', fm: 1.5, fmr: 1.51, drive: 2 });
    tone(b, { dur: 0.35, f0: 3600, f1: 200, curve: 0.5, amp: 0.35, dec: 5, fm: 3, fmr: 0.5 });
    tone(b, { dur: 0.9, f0: 130, f1: 32, curve: 0.5, amp: 1.5, dec: 4, drive: 3 });
    noise(b, { dur: 1.8, f0: 3000, f1: 120, amp: 1.1, dec: 5, drive: 2 });
    noise(b, { at: 0.05, dur: 0.9, f0: 5000, f1: 1500, q: 3, amp: 0.25, dec: 4, mode: 'bp', grain: 0.8 });
    return norm(echo(b, [[0.17, 0.25], [0.39, 0.15]]), 0.95); },
  tri() { const b = buf(0.16); tone(b, { dur: 0.12, f0: 1900 + R() * 300, f1: 260, curve: 0.6, amp: 0.8, dec: 5, type: 'saw', fm: 0.8 }); noise(b, { dur: 0.05, f0: 6000, f1: 2000, amp: 0.6, mode: 'bp', q: 1 }); tone(b, { dur: 0.1, f0: 160, f1: 60, amp: 0.7 }); return norm(b, 0.6); },
  etri() { const b = buf(0.18); tone(b, { dur: 0.15, f0: 1100 + R() * 200, f1: 180, curve: 0.6, amp: 0.8, dec: 5, type: 'sq', fm: 0.5 }); noise(b, { dur: 0.06, f0: 3000, amp: 0.5, mode: 'bp' }); return norm(b, 0.5); },
  tracer() { const b = buf(0.2); noise(b, { dur: 0.15, f0: 4000, f1: 500, amp: 1, dec: 7, drive: 3 }); tone(b, { dur: 0.08, f0: 180, f1: 70, amp: 0.8 }); return norm(b, 0.5); },
  rail() { const b = buf(1.4); noise(b, { dur: 0.05, f0: 8000, amp: 1.5, mode: 'hp' }); tone(b, { dur: 0.6, f0: 900, f1: 880, amp: 0.3, dec: 6, fm: 2, fmr: 2.76 }); tone(b, { dur: 0.5, f0: 200, f1: 40, amp: 1.2, drive: 3 }); noise(b, { dur: 1.2, f0: 2500, f1: 150, amp: 0.8, dec: 5 }); return norm(echo(b), 0.8); },
  coil() { const b = buf(2); noise(b, { dur: 0.1, f0: 7000, f1: 1000, amp: 1.5 }); tone(b, { dur: 0.8, f0: 600, f1: 50, curve: 0.5, amp: 0.8, type: 'saw', fm: 2, fmr: 0.51, drive: 3 }); tone(b, { dur: 1, f0: 100, f1: 28, amp: 1.5, drive: 3 }); noise(b, { dur: 1.8, f0: 2000, f1: 100, amp: 1, dec: 5 }); return norm(echo(b), 0.9); },
  laser() { const b = buf(1); tone(b, { dur: 0.6, f0: 1400, f1: 500, amp: 0.6, type: 'saw', fm: 1, fmr: 3.01, dec: 3 }); tone(b, { dur: 0.6, f0: 1410, f1: 520, amp: 0.5, type: 'sq', dec: 3 }); noise(b, { dur: 0.7, f0: 5000, f1: 2000, amp: 0.4, mode: 'bp', q: 2 }); return norm(b, 0.6); },
  cannon() { const b = buf(1.8); tone(b, { dur: 0.6, f0: 110, f1: 35, curve: 0.5, amp: 1.5, drive: 4 }); noise(b, { dur: 0.1, f0: 5000, f1: 800, amp: 1.2, drive: 3 }); noise(b, { dur: 1.6, f0: 1500, f1: 90, amp: 1.2, dec: 5, drive: 2 }); return norm(echo(b), 0.85); },
  boom() { const b = buf(2.6); tone(b, { dur: 1, f0: 90 + R() * 20, f1: 25, curve: 0.5, amp: 1.5, drive: 3, dec: 4 }); noise(b, { dur: 0.25, f0: 6000, f1: 600, amp: 1.2, drive: 3, dec: 5 }); noise(b, { dur: 2.5, f0: 1800, f1: 70, amp: 1.6, dec: 4.5, drive: 2.5, grain: 0.5 });
    for (let i = 0; i < 14; i++) noise(b, { at: 0.2 + R() * 1.4, dur: 0.04, f0: 2000 + R() * 3000, amp: 0.15 * R(), mode: 'bp', q: 2, dec: 6 });
    return norm(b, 0.95); },
  bigboom() { const b = buf(4); tone(b, { dur: 1.8, f0: 70, f1: 20, curve: 0.5, amp: 1.6, drive: 3, dec: 3 }); noise(b, { dur: 0.4, f0: 5000, f1: 400, amp: 1.3, drive: 3 }); noise(b, { dur: 3.9, f0: 1400, f1: 50, amp: 1.8, dec: 4, drive: 3, grain: 0.6 });
    for (let i = 0; i < 4; i++) noise(b, { at: 0.25 + i * 0.22, dur: 1, f0: 1500, f1: 100, amp: 0.8, drive: 2 });
    return norm(b, 0.98); },
  impact() { const b = buf(1.2); noise(b, { dur: 0.2, f0: 7000, f1: 800, amp: 1.2, drive: 2 }); tone(b, { dur: 0.5, f0: 140, f1: 40, amp: 1.2, drive: 2 }); noise(b, { dur: 1.1, f0: 4000, f1: 1200, amp: 0.3, mode: 'bp', q: 1.5, grain: 0.9 }); tone(b, { dur: 0.4, f0: 420, f1: 400, amp: 0.2, fm: 2, fmr: 2.41, dec: 6 }); return norm(b, 0.8); },
  hitmark() { const b = buf(0.12); tone(b, { dur: 0.08, f0: 1800, f1: 1500, amp: 0.6, dec: 6, type: 'tri' }); noise(b, { dur: 0.03, f0: 5000, amp: 0.5, mode: 'bp', q: 2 }); return norm(b, 0.4); },
  killmark() { const b = buf(0.7); for (const [i, m] of [74, 81].entries()) { tone(b, { at: i * 0.07, dur: 0.5, f0: midi(m), amp: 0.5, dec: 6, type: 'tri' }); tone(b, { at: i * 0.07, dur: 0.3, f0: midi(m + 12), amp: 0.2, dec: 7 }); } noise(b, { dur: 0.05, f0: 4000, amp: 0.4, mode: 'bp' }); return norm(b, 0.5); },
  hurt() { const b = buf(1.3); tone(b, { dur: 0.6, f0: 120, f1: 35, amp: 1.5, drive: 4 }); noise(b, { dur: 0.5, f0: 3000, f1: 200, amp: 1.3, drive: 3 }); for (const f of [187, 263, 391, 577]) tone(b, { dur: 1.1, f0: f * (0.95 + R() * 0.1), amp: 0.25, dec: 5, fm: 0.6, fmr: 1.41 }); return norm(b, 0.9); },
  tink() { const b = buf(0.2); tone(b, { dur: 0.15, f0: 900 + R() * 900, amp: 0.5, dec: 7, fm: 1, fmr: 2.7 }); noise(b, { dur: 0.03, f0: 4000, amp: 0.6, mode: 'bp' }); return norm(b, 0.35); },
  missile() { const b = buf(1.6); noise(b, { dur: 1.5, f0: 600, f1: 2500, amp: 0.8, att: 0.03, dec: 3, mode: 'bp', q: 0.8, grain: 0.3 }); tone(b, { dur: 1.4, f0: 140, f1: 190, amp: 0.5, type: 'saw', att: 0.05, dec: 3, fm: 0.4, fmr: 0.21 }); tone(b, { dur: 0.2, f0: 120, f1: 50, amp: 0.8 }); return norm(b, 0.6); },
  whistle() { const b = buf(1.3); tone(b, { dur: 1.25, f0: 1800, f1: 500, amp: 0.3, att: 0.8, dec: 0.5 }); noise(b, { dur: 1.25, f0: 1500, f1: 500, amp: 0.6, att: 0.9, dec: 0.5, mode: 'bp', q: 3 }); return norm(b, 0.4); },
  ads() { const b = buf(0.6); noise(b, { dur: 0.3, f0: 6000, f1: 500, amp: 1.2, drive: 3, dec: 6 }); tone(b, { dur: 0.2, f0: 200, f1: 60, amp: 1 }); noise(b, { at: 0.05, dur: 0.4, f0: 3000, amp: 0.3, mode: 'bp', grain: 0.9 }); return norm(b, 0.7); },
  jink() { const b = buf(0.9); noise(b, { dur: 0.8, f0: 300, f1: 1800, amp: 1, att: 0.04, dec: 4, mode: 'bp', q: 1.2 }); tone(b, { dur: 0.6, f0: 90, f1: 220, amp: 0.5, type: 'saw', att: 0.03, dec: 4 }); return norm(b, 0.6); },
  dodge() { const b = buf(0.6); tone(b, { dur: 0.5, f0: midi(86), amp: 0.4, dec: 5 }); tone(b, { at: 0.05, dur: 0.5, f0: midi(93), amp: 0.3, dec: 5 }); noise(b, { dur: 0.4, f0: 3000, f1: 600, amp: 0.5, mode: 'bp', q: 2, att: 0.1 }); return norm(b, 0.45); },
  sweep() { const b = buf(1.8); tone(b, { dur: 1.2, f0: midi(81), amp: 0.6, dec: 5 }); tone(b, { dur: 0.8, f0: midi(93), f1: midi(92), amp: 0.2, dec: 6 }); tone(b, { dur: 0.5, f0: 300, f1: 1500, amp: 0.2, dec: 3 }); return norm(echo(b, [[0.25, 0.4], [0.5, 0.25], [0.75, 0.12]]), 0.5); },
  reveal() { const b = buf(0.3); tone(b, { dur: 0.1, f0: midi(88), amp: 0.5, type: 'sq', dec: 3 }); tone(b, { at: 0.1, dur: 0.15, f0: midi(93), amp: 0.5, type: 'sq', dec: 4 }); return norm(b, 0.3); },
  warn() { const b = buf(0.5); for (let i = 0; i < 3; i++) tone(b, { at: i * 0.14, dur: 0.1, f0: 1320, amp: 0.5, type: 'sq', dec: 1 }); return norm(b, 0.3); },
  charge() { const b = buf(1); tone(b, { dur: 1, f0: 200, f1: 1600, curve: 1.5, amp: 0.5, att: 0.7, dec: 0.2, type: 'saw', fm: 0.5 }); return norm(b, 0.3); },
  deny() { const b = buf(0.18); tone(b, { dur: 0.07, f0: 150, amp: 0.6, type: 'sq', dec: 2 }); tone(b, { at: 0.09, dur: 0.08, f0: 120, amp: 0.6, type: 'sq', dec: 2 }); return norm(b, 0.3); },
  heat() { const b = buf(1.6); noise(b, { dur: 1.5, f0: 7000, f1: 3000, amp: 0.8, att: 0.02, dec: 3, mode: 'hp' }); for (let i = 0; i < 2; i++) tone(b, { at: i * 0.25, dur: 0.2, f0: 440, f1: 330, amp: 0.4, type: 'sq', dec: 1 }); return norm(b, 0.5); },
  radio() { const b = buf(0.25); noise(b, { dur: 0.08, f0: 2500, amp: 0.6, mode: 'bp', q: 1.5, dec: 2 }); tone(b, { at: 0.08, dur: 0.08, f0: 1200, amp: 0.4, dec: 3 }); return norm(b, 0.3); },
  objective() { const b = buf(1.6); [62, 69, 74].forEach((m, i) => { tone(b, { at: i * 0.1, dur: 1.2, f0: midi(m), amp: 0.4, dec: 4, type: 'tri' }); tone(b, { at: i * 0.1, dur: 0.8, f0: midi(m + 12), amp: 0.12, dec: 5 }); }); return norm(echo(b), 0.5); },
  secure() { const b = buf(0.8); [69, 74, 78].forEach((m, i) => tone(b, { at: i * 0.07, dur: 0.5, f0: midi(m), amp: 0.4, dec: 5, type: 'tri' })); return norm(b, 0.45); },
  smash() { const b = buf(1.8); noise(b, { dur: 1.7, f0: 1200, f1: 150, amp: 1.5, dec: 4, grain: 0.9, drive: 2 }); for (let i = 0; i < 20; i++) noise(b, { at: R() * 1.2, dur: 0.08, f0: 500 + R() * 2000, amp: 0.5, mode: 'bp', q: 1.5, dec: 5 }); tone(b, { dur: 0.5, f0: 80, f1: 30, amp: 1 }); return norm(b, 0.8); },
  bump() { const b = buf(0.5); tone(b, { dur: 0.4, f0: 90, f1: 40, amp: 1, drive: 2 }); noise(b, { dur: 0.2, f0: 800, amp: 0.8 }); return norm(b, 0.6); },
  warp() { const b = buf(1.2); tone(b, { dur: 1.1, f0: 300, f1: 1200, amp: 0.5, att: 0.5, dec: 2, fm: 2, fmr: 1.5 }); tone(b, { dur: 1.1, f0: 1200, f1: 300, amp: 0.3, att: 0.3, dec: 3 }); return norm(echo(b), 0.4); },
  thunder() { const b = buf(4); noise(b, { dur: 0.5, f0: 3000, f1: 300, amp: 0.8 }); noise(b, { dur: 3.9, f0: 400, f1: 60, amp: 2, att: 0.2, dec: 3.5, grain: 0.8, drive: 2 }); return norm(b, 0.7); },
  click() { const b = buf(0.06); tone(b, { dur: 0.04, f0: 900, f1: 700, amp: 0.5, dec: 5, type: 'tri' }); noise(b, { dur: 0.01, f0: 3000, amp: 0.3, mode: 'bp' }); return norm(b, 0.25); },
  confirm() { const b = buf(0.3); tone(b, { dur: 0.12, f0: midi(74), amp: 0.5, type: 'tri' }); tone(b, { at: 0.06, dur: 0.2, f0: midi(81), amp: 0.5, type: 'tri' }); return norm(b, 0.3); },
  surge() { const b = buf(2.2); [50, 57, 62, 66, 69].forEach((m, i) => tone(b, { at: i * 0.06, dur: 1.8, f0: midi(m), amp: 0.3, type: 'saw', att: 0.05, dec: 3 })); const F = new SVF(); for (let i = 0; i < b.length; i++) b[i] = F.run(b[i], 2500 - i / b.length * 2000); return norm(echo(b), 0.6); },
  win() { const b = buf(3.5); [[50, 57, 62], [53, 60, 65], [55, 62, 67], [57, 62, 66, 69]].forEach((c, i) => c.forEach(m => brass(b, i * 0.32, i === 3 ? 2.4 : 0.4, midi(m), 0.3))); drum(b, 0.96, 1); return norm(reverb(b, 0.3), 0.7); },
  lose() { const b = buf(3); [[57, 60, 64], [53, 57, 60], [50, 53, 57]].forEach((c, i) => c.forEach(m => brass(b, i * 0.5, i === 2 ? 1.9 : 0.6, midi(m - 12), 0.3))); return norm(reverb(b, 0.3), 0.6); },
};

// ---------- loops
const LOOPS = {
  engine() { const b = buf(2.25), F = new SVF(), H = new SVF();
    for (let i = 0; i < b.length; i++) { const t = i / SR; let v = 0; for (const [f, a] of [[48, 1], [96.5, 0.5], [144, 0.3], [72.5, 0.4]]) v += Math.sin(t * f * TAU) * a; v = sat(v * 0.6, 2) * (0.85 + 0.15 * Math.sin(t * 12 * TAU));
      F.run(nz(), 500); H.run(nz(), 1800, 4); b[i] = v * 0.5 + F.lp * 0.8 + H.bp * 0.12 + Math.sin(t * 610 * TAU) * 0.03 + Math.sin(t * 917 * TAU) * 0.015; }
    return norm(loopify(b), 0.6); },
  wind() { const b = buf(6.5), F = new SVF(); for (let i = 0; i < b.length; i++) { const t = i / SR; F.run(nz(), 350 + 200 * Math.sin(t * 1.05) + 80 * Math.sin(t * 2.7), 1.2); b[i] = F.bp * (0.6 + 0.4 * Math.sin(t * 1.05 + 1)); } return norm(loopify(b, 0.5), 0.5); },
  rain() { const b = buf(4.5), F = new SVF(), L = new SVF(); for (let i = 0; i < b.length; i++) { F.run(nz(), 3500, 0.5); L.run(nz(), 400); b[i] = F.bp * 0.5 + L.lp * 0.6 + (R() < 0.002 ? nz() * 2 : 0); } return norm(loopify(b, 0.5), 0.5); },
  battle() { const b = buf(8.5); for (let i = 0; i < 9; i++) noise(b, { at: R() * 6.5, dur: 1.8, f0: 220, f1: 60, amp: 0.5 + R(), att: 0.05, dec: 4 }); for (let i = 0; i < 5; i++) { const a = R() * 7; for (let k = 0; k < 6; k++) noise(b, { at: a + k * 0.11, dur: 0.08, f0: 700, amp: 0.25, mode: 'bp' }); } return norm(loopify(b, 0.5), 0.5); },
  fire() { const b = buf(4.5), F = new SVF(); for (let i = 0; i < b.length; i++) b[i] = F.run(nz(), 300) * 0.6; for (let i = 0; i < 90; i++) noise(b, { at: R() * 4.3, dur: 0.02, f0: 1500 + R() * 3000, amp: R(), mode: 'bp', q: 2 }); return norm(loopify(b, 0.5), 0.5); },
};

// ---------- music
function brass(b, at, dur, f, amp) {
  const s0 = Math.floor(at * SR), n = Math.floor(dur * SR), F = new SVF(); let p1 = R(), p2 = R(), p3 = R();
  for (let i = 0; i < n; i++) {
    const t = i / SR, e = Math.min(1, t / 0.06) * Math.min(1, (dur - t) / Math.min(0.4, dur * 0.4));
    p1 += f / SR; p2 += f * 1.004 / SR; p3 += f * 0.996 / SR;
    const v = ((p1 % 1) + (p2 % 1) + (p3 % 1)) * 0.66 - 1;
    b[(s0 + i) % b.length] += F.run(v, f * (1.5 + 4 * e * Math.exp(-t * 2) + 1), 0.9) * e * amp;
  }
}
function pad(b, at, dur, f, amp, bright = 3) {
  const s0 = Math.floor(at * SR), n = Math.floor(dur * SR), F = new SVF(); let p1 = R(), p2 = R();
  for (let i = 0; i < n; i++) {
    const t = i / SR, e = Math.sin(Math.PI * Math.min(1, t / dur)) ** 0.8;
    p1 += f * 1.003 / SR; p2 += f * 0.997 / SR;
    b[(s0 + i) % b.length] += F.run((p1 % 1) + (p2 % 1) - 1, f * bright, 0.7) * e * amp;
  }
}
function pluck(b, at, dur, f, amp, cut = 6) {
  const s0 = Math.floor(at * SR), n = Math.floor(dur * SR), F = new SVF(); let p = 0;
  for (let i = 0; i < n; i++) { const k = i / n; p += f / SR; b[(s0 + i) % b.length] += F.run((p % 1) * 2 - 1, f * (1 + cut * (1 - k) ** 2), 1.2) * amp * (1 - k) ** 1.5 * Math.min(1, i / 60); }
}
function drum(b, at, amp, f = 110) {
  const s0 = Math.floor(at * SR), n = Math.floor(0.7 * SR), F = new SVF(); let p = 0;
  for (let i = 0; i < n; i++) { const t = i / SR; p += (f * 0.4 + f * Math.exp(-t * 25)) / SR; b[(s0 + i) % b.length] += (sat(Math.sin(p * TAU) * 1.5) * Math.exp(-t * 7) + F.run(nz(), 900) * Math.exp(-t * 30) * 0.8) * amp; }
}
function snare(b, at, amp) {
  const s0 = Math.floor(at * SR), n = Math.floor(0.25 * SR), F = new SVF();
  for (let i = 0; i < n; i++) { const t = i / SR; F.run(nz(), 2200, 0.8); b[(s0 + i) % b.length] += (F.bp * 1.4 * Math.exp(-t * 22) + Math.sin(t * 190 * TAU) * Math.exp(-t * 35) * 0.6) * amp; }
}
function hat(b, at, amp) { const s0 = Math.floor(at * SR), n = Math.floor(0.05 * SR); let l = 0; for (let i = 0; i < n; i++) { const x = nz(); b[(s0 + i) % b.length] += (x - l) * amp * Math.exp(-i / SR * 90); l = x; } }
function reverb(b, wet, wrapA = false) {
  const out = new Float32Array(b.length);
  for (const d of [1557, 1617, 1491, 1422, 1277, 1356]) {
    const n = Math.floor(d * SR / 44100 * 1.6), c = new Float32Array(n); let j = 0, l = 0;
    for (let pass = wrapA ? 0 : 1; pass < 2; pass++) for (let i = 0; i < b.length; i++) { const y = c[j]; l = y * 0.7 + l * 0.3; c[j] = b[i] + l * 0.86; if (++j >= n) j = 0; if (pass) out[i] += y; }
  }
  for (let i = 0; i < b.length; i++) b[i] += out[i] * wet * 0.3;
  return b;
}

export const BPM = 96;
const PROG = [[50, 57, 62, 65], [46, 53, 58, 62], [43, 50, 58, 62], [45, 52, 57, 61], [50, 57, 62, 65], [41, 53, 57, 60], [48, 55, 60, 64], [45, 52, 57, 61]];
const THEME = [[0, 69, 1.5], [1.5, 74, 0.5], [2, 72, 1], [3, 69, 1], [4, 70, 2], [6, 65, 2], [8, 67, 1.5], [9.5, 70, 0.5], [10, 74, 2], [12, 73, 3], [16, 74, 1.5], [17.5, 76, 0.5], [18, 77, 2], [20, 76, 1], [21, 72, 1], [22, 69, 2], [24, 67, 1.5], [25.5, 72, 0.5], [26, 76, 2], [28, 73, 2], [30, 69, 2]];
// Three layers of equal length that stack as the fighting heats up.
export const LAYERS = {
  calm() { R = rng(5); const q = 60 / BPM, b = buf(q * 32);
    PROG.forEach((c, i) => { c.forEach((m, j) => pad(b, i * 4 * q, 5.5 * q, midi(m), j ? 0.12 : 0.2, 2.5)); pad(b, i * 4 * q, 5 * q, midi(c[0] - 12), 0.2, 2); for (let k = 0; k < 4; k++) if ((i + k) % 3 === 0) pluck(b, (i * 4 + k + 0.5) * q, 1.2, midi(c[1 + (k % 3)] + 12), 0.07, 3); });
    return fin(reverb(b, 0.6, true), 0.5); },
  drive() { R = rng(6); const q = 60 / BPM, b = buf(q * 32);
    PROG.forEach((c, i) => { const o = i * 4 * q;
      for (let k = 0; k < 8; k++) pluck(b, o + k * q / 2, q * 0.45, midi(c[0] - 12 + (k === 3 || k === 7 ? 12 : 0)), k % 2 ? 0.22 : 0.32, 5);
      for (const [s, a] of [[0, 1], [1.5, 0.6], [2.5, 0.8], [3, 0.5]]) drum(b, o + s * q, a * 0.7, s ? 130 : 100);
      for (let k = 0; k < 16; k++) if ([4, 12, 7, 10, 14, 15].includes(k) || (i % 4 === 3 && k > 8)) snare(b, o + k * q / 4, k === 4 || k === 12 ? 0.35 : 0.13);
    });
    return fin(reverb(b, 0.25, true), 0.6); },
  fury() { R = rng(7); const q = 60 / BPM, b = buf(q * 32);
    PROG.forEach((c, i) => { const o = i * 4 * q; c.slice(1).forEach(m => { brass(b, o, q * 1.4, midi(m), 0.1); brass(b, o + 1.5 * q, q * 0.9, midi(m), 0.08); brass(b, o + 2.5 * q, q * 1.4, midi(m), 0.09); });
      for (let k = 0; k < 16; k++) { hat(b, o + k * q / 4, k % 2 ? 0.05 : 0.09); pluck(b, o + k * q / 4, q * 0.3, midi(c[1 + (k * 2 + (k >> 2)) % 3] + 12), 0.06, 4); }
      drum(b, o + q, 0.5, 160); drum(b, o + 3.5 * q, 0.5, 150); });
    for (const [s, m, d] of THEME) { brass(b, s * q, d * q, midi(m), 0.16); brass(b, s * q, d * q, midi(m - 12), 0.12); }
    return fin(reverb(b, 0.35, true), 0.6); },
};
function fin(b, peak) { let m = 1e-6; for (const v of b) m = Math.max(m, Math.abs(v)); for (let i = 0; i < b.length; i++) b[i] *= peak / m; return b; }

export const SFX_NAMES = Object.keys(SFX), LOOP_NAMES = Object.keys(LOOPS);
export const VARIANTS = { tri: 3, etri: 2, tracer: 2, boom: 3, tink: 3, hurt: 2 };
export function makeSfx(name, v = 0) { R = rng(name.length * 131 + v * 17 + name.charCodeAt(0)); return SFX[name](); }
export function makeLoop(name) { R = rng(77); return LOOPS[name](); }
export const makeLayer = name => LAYERS[name]();
