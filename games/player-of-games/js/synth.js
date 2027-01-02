// Procedural sound effects, rendered to mono PCM. The trailer mix uses the same set.
export const SR = 24000;
const TAU = Math.PI * 2;
let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };
const hz = m => 440 * 2 ** ((m - 69) / 12);

/** A mixing buffer with a few layer primitives. */
class Mix {
  constructor(len) { this.b = new Float32Array(Math.ceil(len * SR)); }
  each(at, len, fn) { const o = Math.floor(at * SR), n = Math.min(Math.floor(len * SR), this.b.length - o); for (let i = 0; i < n; i++) this.b[o + i] += fn(i / SR, i / n); return this; }
  /** Pitched sweep with exponential decay. */
  tone(at, len, f0, f1 = f0, g = 1, dec = 5, o = {}) {
    let ph = 0; const att = o.att || 0.004, h = o.h || 0, vib = o.vib || 0;
    return this.each(at, len, (t, u) => {
      const f = (f0 * (f1 / f0) ** (o.curve ? 1 - (1 - u) ** o.curve : u)) * (1 + vib * Math.sin(t * 38));
      ph += f / SR * TAU;
      const e = Math.min(1, t / att) * (o.hold ? Math.sin(Math.PI * u) ** 0.7 : Math.exp(-t * dec)) * Math.min(1, (1 - u) * 12);
      return (Math.sin(ph) + h * Math.sin(ph * 2) + h * 0.5 * Math.sin(ph * 3) + (o.fm ? Math.sin(ph * 1.41 + Math.sin(ph * 2.3) * o.fm) * 0.5 : 0)) * e * g;
    });
  }
  /** Filtered noise sweep. mode: 'lo' | 'bp' | 'hi' */
  noise(at, len, f0, f1 = f0, g = 1, dec = 8, mode = 'bp', q = 1, o = {}) {
    let lo = 0, bp = 0; const att = o.att || 0.003;
    return this.each(at, len, (t, u) => {
      const F = 2 * Math.sin(Math.PI * Math.min(f0 * (f1 / f0) ** u, 3800) / SR);
      lo += F * bp; const hi = rnd() - lo - bp / q; bp += F * hi;
      const e = Math.min(1, t / att) * (o.hold ? Math.sin(Math.PI * u) ** (o.hold) : Math.exp(-t * dec)) * Math.min(1, (1 - u) * 10);
      return (mode === 'lo' ? lo : mode === 'hi' ? hi : bp) * e * g;
    });
  }
  bell(at, m, g = 0.5, len = 1, dec = 5) { const f = hz(m); this.tone(at, len, f, f, g, dec); this.tone(at, len * 0.6, f * 2.76, f * 2.76, g * 0.25, dec * 2); return this.tone(at, len * 0.4, f * 5.4, f * 5.4, g * 0.1, dec * 3); }
  knock(at, f = 180, g = 1) { this.tone(at, 0.12, f * 1.5, f, g, 40); this.tone(at, 0.06, f * 3.1, f * 3, g * 0.35, 70); return this.noise(at, 0.03, 2500, 1500, g * 0.5, 120); }
  thud(at, f = 90, g = 1, len = 0.35) { this.tone(at, len, f * 2.2, f * 0.6, g, 4 / len, { curve: 3 }); return this.noise(at, len * 0.6, 900, 150, g * 0.8, 8 / len, 'lo'); }
  arp(at, notes, gap, g = 0.4, len = 0.8) { notes.forEach((m, i) => this.bell(at + i * gap, m, g, len)); return this; }
  out(g = 0.8, wet = 0.15) {
    let b = this.b;
    if (wet) {
      const o = new Float32Array(b.length + SR * 0.5); o.set(b); const r = new Float32Array(o.length);
      for (const d of [839, 1069, 1277, 1499]) { const c = new Float32Array(d); let k = 0, l = 0; for (let i = 0; i < o.length; i++) { const y = c[k]; l += (y - l) * 0.4; c[k] = o[i] + l * 0.74; r[i] += y * 0.25; k = (k + 1) % d; } }
      for (let i = 0; i < o.length; i++) o[i] += r[i] * wet; b = o;
    }
    let m = 1e-6; for (const v of b) m = Math.max(m, Math.abs(v));
    for (let i = 0; i < b.length; i++) b[i] *= g / m;
    for (let i = 0; i < 300 && i < b.length; i++) b[b.length - 1 - i] *= i / 300;
    return b;
  }
}
const X = len => new Mix(len);

export const SFX = {
  ui: () => X(0.15).knock(0, 420, 0.6).tone(0, 0.12, hz(81), hz(81), 0.3, 30).out(0.35, 0.05),
  hover: () => X(0.06).tone(0, 0.05, 1400, 1300, 1, 80).out(0.08, 0),
  back: () => X(0.15).knock(0, 300, 0.6).tone(0, 0.12, hz(74), hz(72), 0.3, 30).out(0.3, 0.05),
  page: () => X(0.25).noise(0, 0.2, 1200, 3200, 1, 0, 'bp', 1.2, { hold: 1.5 }).out(0.16, 0),
  deny: () => X(0.25).tone(0, 0.1, 150, 140, 1, 20, { h: 0.6 }).tone(0.1, 0.12, 120, 110, 1, 20, { h: 0.6 }).out(0.35, 0),
  select: () => X(0.4).knock(0, 500, 0.5).bell(0, 86, 0.4, 0.35, 12).out(0.35, 0.1),
  step: () => X(0.15).knock(0, 170).out(0.4, 0.08),
  heavy: () => X(0.3).thud(0, 80, 1, 0.25).knock(0, 120, 0.5).out(0.55, 0.1),
  foot: () => X(0.12).noise(0, 0.1, 700, 300, 1, 35, 'lo').out(0.18, 0),
  place: () => X(0.25).knock(0, 260).knock(0.05, 300, 0.3).out(0.5, 0.12),
  flip: () => X(0.12).knock(0, 700, 0.7).tone(0, 0.08, 1800, 2200, 0.3, 50).out(0.3, 0.08),
  attack: () => X(0.3).noise(0, 0.25, 400, 2400, 1, 0, 'bp', 1.5, { hold: 1 }).out(0.35, 0.05),
  hit: () => X(0.6).thud(0, 110, 1, 0.4).noise(0, 0.2, 3000, 1200, 0.8, 25).tone(0, 0.5, 620, 600, 0.25, 10, { fm: 3 }).out(0.75, 0.15),
  block: () => X(0.5).tone(0, 0.45, 880, 870, 0.6, 12, { fm: 4 }).tone(0, 0.3, 1310, 1300, 0.3, 16).knock(0, 300, 0.8).out(0.5, 0.15),
  take: () => { const m = X(0.7).thud(0, 70, 1, 0.5).noise(0, 0.5, 2500, 400, 0.6, 9); for (let i = 0; i < 7; i++) m.knock(0.05 + i * 0.06 + rnd() * 0.02, 300 + rnd() * 150, 0.3); return m.out(0.7, 0.2); },
  premise: () => X(2.2).thud(0, 50, 1.2, 1.4).noise(0, 1.8, 2000, 100, 1, 2.5, 'lo').bell(0, 50, 0.6, 2, 2).bell(0.02, 57, 0.3, 2, 2).out(0.9, 0.35),
  convert: () => X(1).arp(0, [74, 78, 81, 86], 0.06, 0.4, 0.7).out(0.45, 0.25),
  spawn: () => X(0.6).tone(0, 0.3, 200, 500, 0.6, 8).bell(0.08, 74, 0.4, 0.5, 8).out(0.4, 0.2),
  grow: () => X(1).arp(0, [69, 74, 76, 81, 86], 0.07, 0.35, 0.6).noise(0, 0.5, 800, 3000, 0.2, 0, 'bp', 2, { hold: 1 }).out(0.45, 0.25),
  trap: () => X(0.7).thud(0, 100, 1).tone(0, 0.5, 300, 290, 0.5, 8, { fm: 6 }).tone(0.08, 0.5, 424, 400, 0.4, 8, { fm: 5 }).out(0.65, 0.2),
  reveal: () => X(0.8).arp(0, [81, 88], 0.08, 0.5, 0.6).out(0.4, 0.25),
  card: () => X(0.25).noise(0, 0.14, 1500, 3500, 1, 0, 'bp', 1, { hold: 1 }).knock(0.12, 350, 0.4).out(0.35, 0.05),
  seal: () => X(0.7).thud(0, 120, 0.8, 0.2).bell(0.05, 62, 0.5, 0.6, 6).out(0.45, 0.25),
  surge: () => X(0.9).tone(0, 0.7, hz(50), hz(57), 0.8, 0, { h: 0.8, hold: 1 }).tone(0, 0.7, hz(57), hz(62), 0.5, 0, { h: 0.8, hold: 1 }).noise(0, 0.7, 300, 2000, 0.5, 0, 'bp', 1, { hold: 1 }).out(0.55, 0.2),
  dread: () => X(1.2).tone(0, 1.1, 220, 90, 0.8, 0, { h: 0.5, hold: 1, vib: 0.02 }).tone(0, 1.1, 233, 95, 0.6, 0, { hold: 1 }).noise(0, 1, 900, 200, 0.5, 0, 'bp', 3, { hold: 1 }).out(0.55, 0.3),
  fire: () => { const m = X(1.3).noise(0, 1.2, 300, 1200, 1, 3, 'lo', 1, { att: 0.08 }).noise(0, 1, 1500, 600, 0.5, 3, 'bp', 0.8, { att: 0.05 }).thud(0, 60, 0.7, 0.6); for (let i = 0; i < 18; i++) m.noise(0.1 + (rnd() + 1) * 0.5, 0.02, 3000, 2500, 0.6, 150, 'hi'); return m.out(0.7, 0.15); },
  water: () => { const m = X(1.2).noise(0, 1.1, 2500, 500, 1, 3.5, 'bp', 0.7, { att: 0.05 }); for (let i = 0; i < 12; i++) { const f = 500 + (rnd() + 1) * 500; m.tone(0.05 + (rnd() + 1) * 0.4, 0.07, f, f * 1.8, 0.25, 40); } return m.out(0.6, 0.2); },
  earth: () => { const m = X(1.2).noise(0, 1.1, 250, 80, 1.5, 3, 'lo', 1, { att: 0.05 }).thud(0, 55, 1, 0.8); for (let i = 0; i < 10; i++) m.knock(0.05 + (rnd() + 1) * 0.35, 150 + rnd() * 60, 0.4); return m.out(0.75, 0.15); },
  air: () => X(0.9).noise(0, 0.8, 300, 1800, 1, 0, 'bp', 2.5, { hold: 1.5 }).noise(0.1, 0.7, 900, 3000, 0.4, 0, 'bp', 4, { hold: 1.5 }).out(0.45, 0.2),
  dice: () => { const m = X(0.5); for (let i = 0; i < 6; i++) m.knock(i * 0.06 + rnd() * 0.015, 900 + rnd() * 300, 1 - i * 0.12); return m.out(0.35, 0.1); },
  turn: () => X(1).bell(0, 74, 0.5, 0.9, 5).bell(0.1, 81, 0.4, 0.9, 5).out(0.35, 0.25),
  end: () => X(0.6).knock(0, 200).bell(0.02, 62, 0.5, 0.55, 7).out(0.4, 0.2),
  undo: () => X(0.3).noise(0, 0.2, 2500, 600, 0.6, 0, 'bp', 1.5, { hold: 1 }).tone(0, 0.2, 700, 400, 0.5, 12).out(0.3, 0.1),
  shoot: () => X(0.4).tone(0, 0.3, 1800, 180, 1, 12, { h: 0.6, curve: 3, fm: 2 }).noise(0, 0.1, 3000, 1000, 0.5, 40).out(0.5, 0.15),
  gun: () => X(0.6).noise(0, 0.5, 3500, 300, 1.4, 14, 'lo').thud(0, 120, 1, 0.25).out(0.7, 0.25),
  zap: () => X(0.5).tone(0, 0.4, 900, 2400, 0.7, 7, { fm: 8, vib: 0.08 }).noise(0, 0.3, 3000, 3000, 0.4, 12, 'hi').out(0.45, 0.2),
  boom: () => X(1.3).thud(0, 55, 1.2, 1).noise(0, 1.2, 3000, 90, 1.6, 4, 'lo').noise(0, 0.1, 3000, 2000, 0.6, 30, 'hi').out(0.85, 0.2),
  hurt: () => X(0.35).thud(0, 130, 1, 0.25).noise(0, 0.12, 1200, 500, 0.8, 30).out(0.6, 0.08),
  shield: () => X(0.7).tone(0, 0.6, 300, 600, 0.6, 0, { hold: 1, vib: 0.03 }).bell(0.1, 88, 0.3, 0.5, 8).out(0.4, 0.25),
  pickup: () => X(0.8).arp(0, [79, 86, 91], 0.06, 0.4, 0.6).out(0.4, 0.25),
  dash: () => X(0.35).noise(0, 0.3, 500, 2000, 1, 0, 'bp', 1.2, { hold: 1 }).out(0.35, 0.05),
  learn: () => X(1.4).arp(0, [62, 69, 74, 78, 81], 0.08, 0.4, 1).out(0.45, 0.3),
  coin: () => X(0.6).bell(0, 93, 0.5, 0.3, 14).bell(0.07, 98, 0.5, 0.5, 10).out(0.3, 0.15),
  tick: () => X(0.05).tone(0, 0.04, 1200, 1200, 1, 90).out(0.15, 0),
  lore: () => X(1).bell(0, 86, 0.4, 0.9, 5).bell(0.12, 93, 0.25, 0.8, 6).out(0.25, 0.3),
  thunder: () => X(2.5).noise(0, 0.4, 3000, 500, 0.8, 8, 'lo').noise(0.1, 2.3, 400, 70, 1.5, 1.8, 'lo', 1, { att: 0.15 }).noise(0.6, 1.5, 300, 80, 1, 2.5, 'lo', 1, { att: 0.2 }).out(0.8, 0.3),
  horn: () => X(2).tone(0, 1.8, hz(45), hz(45), 1, 0, { h: 1, hold: 1 }).tone(0, 1.8, hz(52), hz(52), 0.6, 0, { h: 1, hold: 1 }).out(0.6, 0.35),
  glass: () => { const m = X(0.8).noise(0, 0.4, 3500, 3000, 1, 12, 'hi'); for (let i = 0; i < 14; i++) { const f = 2500 + rnd() * 1500; m.tone((rnd() + 1) * 0.2, 0.2, f, f, 0.3, 25); } return m.out(0.55, 0.2); },
  warn: () => X(0.8).tone(0, 0.7, hz(45), hz(45), 1, 4, { h: 0.8, att: 0.03 }).tone(0, 0.7, hz(46), hz(46), 0.6, 4, { h: 0.8, att: 0.03 }).out(0.5, 0.25),
  chapter: () => X(2.4).bell(0, 50, 0.8, 2.3, 1.8).bell(0.01, 62, 0.4, 2, 2.5).bell(0.4, 69, 0.2, 1.8, 3).out(0.5, 0.35),
  voice: () => X(0.08).tone(0, 0.07, 300, 280, 1, 40, { h: 0.5 }).out(0.08, 0),
  drone: () => X(0.2).tone(0, 0.08, 900, 1200, 1, 25).tone(0.07, 0.1, 1300, 1100, 0.8, 25).out(0.12, 0.1),
  sword: () => X(0.7).noise(0, 0.3, 2000, 3800, 0.8, 0, 'bp', 3, { hold: 1 }).tone(0.1, 0.6, 2400, 2380, 0.4, 7, { fm: 3 }).out(0.45, 0.2),
};

/** Seamless ambience beds. */
export const AMB = {
  rain: () => bed(4, 2500, 'bp', 0.5, 0.2, 40),
  wind: () => bed(6, 400, 'bp', 1.5, 0.7),
  fire: () => bed(4, 500, 'lo', 0.8, 0.4, 14),
  sea: () => bed(8, 700, 'lo', 0.7, 0.9),
  hum: () => { const m = X(4); m.each(0, 4, t => Math.sin(t * TAU * 55) * 0.5 + Math.sin(t * TAU * 110.25) * 0.25 + Math.sin(t * TAU * 165) * 0.1 * (1 + Math.sin(t * TAU / 4))); return m.out(0.5, 0); },
  crowd: () => bed(6, 600, 'bp', 2, 0.5, 0, 9),
};
function bed(len, f, mode, q, swell, drops = 0, voices = 1) {
  const m = X(len + 0.5);
  for (let v = 0; v < voices; v++) {
    let lo = 0, bp = 0; const ph = v * 1.7;
    m.each(0, len + 0.5, t => {
      const w = 0.5 + 0.5 * Math.sin(t * TAU / len * (voices > 1 ? 3 + v : 1) + ph), F = 2 * Math.sin(Math.PI * Math.min(3800, f * (0.7 + 0.6 * w) * (1 + v * 0.08)) / SR);
      lo += F * bp; const hi = rnd() - lo - bp / q; bp += F * hi;
      return (mode === 'lo' ? lo : bp) * (1 - swell + swell * w);
    });
  }
  for (let i = 0; i < drops * len; i++) m.noise((rnd() + 1) / 2 * len, 0.015, 2500 + rnd() * 1000, 2000, 0.5, 200, 'hi');
  const n = len * SR, x = SR / 2, o = m.b.slice(0, n);
  for (let i = 0; i < x; i++) { const k = i / x; o[i] = m.b[i] * k + m.b[n + i] * (1 - k); }
  let mx = 1e-6; for (const v of o) mx = Math.max(mx, Math.abs(v));
  for (let i = 0; i < n; i++) o[i] *= 0.6 / mx;
  return o;
}
