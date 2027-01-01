// Every sound effect of the duel, synthesized.
import * as S from './synth.mjs';
const { buf, gen, filt, env, gain, drive, mixIn, ad, noise, sweep, glide, saw, bell, rnd, nz, reverb, norm, fades, SR, TAU, taiko, boom, chime, brass, strings, choir } = S;
const { sin, exp, min, max, PI, pow } = Math;
const out = {};
const def = (name, f) => { out[name] = f; };

const whoosh = (len, f0, f1, f2, q = 1.5, pk = 0.4) => env(filt(noise(len), 'bp', (t) => { const k = t / len; return k < pk ? f0 + (f1 - f0) * (k / pk) : f1 + (f2 - f1) * ((k - pk) / (1 - pk)); }, q), (t) => { const k = t / len; return k < pk ? pow(k / pk, 1.5) : pow(1 - k / pk, 2); });
const thump = (len, f0, f1, d, c = 25) => env(sweep(len, f0, f1, c), ad(0.002, d));
const crack = (len, f, d, type = 'bp', q = 0.8) => env(filt(noise(len), type, f, q), ad(0.001, d));
function gravel(len, n, f0 = 800, f1 = 4000, spread = 0.6, g = 1) {
  const o = buf(len);
  for (let i = 0; i < n; i++) { const t = pow(rnd(), 1.8) * len * spread, f = f0 + rnd() * (f1 - f0), d = 0.005 + rnd() * 0.02; mixIn(o, env(filt(noise(d * 6), 'bp', f, 2 + rnd() * 3), ad(0.001, d)), t, g * (0.3 + rnd()) * (1 - t / len)); }
  return o;
}
const metal = (len, f, d = 0.3) => bell(len, f, [[1, 1], [2.32, 0.7, 0.7], [3.87, 0.5, 0.5], [5.19, 0.35, 0.35], [6.8, 0.2, 0.25]], d);
const rumble = (len, f, a, d) => env(filt(filt(noise(len), 'lp', f), 'lp', f * 1.5), ad(a, d));
const grind = (len, f = 300) => { let am = 0; return filt(gen(len, (t) => { if (rnd() < 0.004) am = rnd(); am *= 0.9993; return nz() * (0.3 + am); }), 'bp', f, 1.2); };
const room = (x, wet = 0.25, r = 0.8) => { const y = Float32Array.from(x); return mixIn(y, reverb(x, { room: r }), 0, wet * 3); };

for (let i = 0; i < 3; i++) def('swing' + i, () => { const o = buf(0.32); mixIn(o, whoosh(0.26, 500 + i * 120, 2600 + i * 300, 700, 1.8, 0.3), 0, 1.5); mixIn(o, whoosh(0.2, 3000, 6000, 3000, 4, 0.3), 0.01, 0.5); return o; });
def('swing_heavy', () => { const o = buf(0.5); mixIn(o, whoosh(0.42, 250, 1800, 300, 1.4, 0.3), 0, 1.6); mixIn(o, whoosh(0.35, 2000, 5000, 1500, 4, 0.3), 0.02, 0.5); return o; });
for (let i = 0; i < 3; i++) def('strike' + i, () => {
  const o = buf(0.7);
  mixIn(o, thump(0.4, 190 + i * 20, 60, 0.08), 0, 1.2);
  mixIn(o, crack(0.2, 1800 + i * 300, 0.025), 0, 1.6);
  mixIn(o, crack(0.3, 600, 0.05), 0, 1.4);
  mixIn(o, metal(0.7, 620 + i * 90, 0.12), 0, 0.22);
  mixIn(o, gravel(0.5, 18, 1200, 5000, 0.6), 0.01, 0.8);
  return room(drive(o, 1.5), 0.12);
});
def('strike_heavy', () => {
  const o = buf(1.3);
  mixIn(o, thump(0.8, 160, 42, 0.2, 18), 0, 1.5); mixIn(o, crack(0.4, 1400, 0.05), 0, 1.8); mixIn(o, crack(0.6, 400, 0.12, 'lp'), 0, 2);
  mixIn(o, metal(1.2, 440, 0.3), 0, 0.3); mixIn(o, gravel(1, 40, 600, 4000, 0.7), 0.02, 1);
  return room(drive(o, 1.8), 0.2);
});
def('riposte', () => {
  const o = out.strike_heavy(); const p = buf(1.6); mixIn(p, o);
  mixIn(p, chime(86, 1.6), 0, 0.35); mixIn(p, chime(93, 1.6), 0.03, 0.25); mixIn(p, crack(0.5, 5000, 0.12, 'hp'), 0, 0.5);
  return room(p, 0.2);
});
def('clank', () => { const o = buf(0.6); mixIn(o, metal(0.6, 1150, 0.12), 0, 0.6); mixIn(o, metal(0.4, 1730, 0.06), 0, 0.4); mixIn(o, crack(0.1, 3500, 0.01), 0, 1); mixIn(o, thump(0.15, 300, 150, 0.03), 0, 0.5); return room(o, 0.15); });
def('roll', () => { const o = buf(0.5); mixIn(o, whoosh(0.35, 300, 1100, 300, 1, 0.25), 0, 1.4); mixIn(o, thump(0.2, 140, 70, 0.05), 0.16, 0.6); mixIn(o, gravel(0.3, 10, 2000, 5000, 0.8), 0.05, 0.35); for (let i = 0; i < 3; i++) mixIn(o, metal(0.1, 2500 + rnd() * 1500, 0.02), 0.05 + i * 0.08, 0.08); return o; });
def('perfect', () => {
  const o = buf(1.6);
  mixIn(o, env(filt(noise(0.5), 'bp', (t) => 6000 - 5000 * min(1, t * 2.5), 2), ad(0.01, 0.15)), 0, 1);
  mixIn(o, thump(0.8, 120, 40, 0.25, 8), 0, 0.8);
  [81, 88, 93, 100].forEach((m, i) => mixIn(o, chime(m, 1.4), i * 0.035, 0.3));
  return room(o, 0.35, 0.88);
});
def('hurt', () => {
  const o = buf(0.9);
  mixIn(o, thump(0.6, 150, 45, 0.15), 0, 1.6); mixIn(o, crack(0.4, 900, 0.06), 0, 1.8); mixIn(o, metal(0.6, 310, 0.15), 0, 0.5); mixIn(o, metal(0.5, 523, 0.1), 0.01, 0.3);
  mixIn(o, env(filt(saw(0.5, (t) => 160 - t * 120), 'lp', 900), ad(0.01, 0.12)), 0.02, 0.5);
  return room(drive(o, 2.2), 0.15);
});
def('heal', () => { const o = buf(1.6); [74, 78, 81, 86].forEach((m, i) => mixIn(o, chime(m, 1.3), i * 0.08, 0.4)); return room(o, 0.3); });
def('tread', () => { const o = buf(0.15); mixIn(o, crack(0.12, 1200, 0.02), 0, 1); mixIn(o, thump(0.1, 160, 90, 0.02), 0, 0.6); mixIn(o, gravel(0.12, 5, 2500, 6000), 0, 0.5); return o; });
def('footfall', () => { const o = buf(1.0); mixIn(o, thump(0.8, 90, 34, 0.18, 20), 0, 1.6); mixIn(o, rumble(0.8, 300, 0.005, 0.15), 0, 3); mixIn(o, gravel(0.6, 16, 500, 2500), 0.02, 0.6); return room(drive(o, 1.6), 0.15); });
def('windup', () => {
  const o = buf(1.1), e = (t) => min(1, t / 0.5) * min(1, (1.1 - t) / 0.3);
  mixIn(o, env(grind(1.1, 260), e), 0, 2.5); mixIn(o, env(grind(1.1, 700), e), 0, 1);
  mixIn(o, env(filt(saw(1.1, (t) => 45 + t * 30), 'lp', (t) => 150 + t * 500, 2), e), 0, 0.7);
  mixIn(o, gravel(1.1, 30, 400, 2000, 0.9), 0, 0.5);
  return room(o, 0.2);
});
def('warn', () => {
  // a rising, unmistakable charge that peaks as the blow lands (0.7 s)
  const o = buf(0.85), e = (t) => t < 0.7 ? 0.25 + 0.75 * pow(t / 0.7, 1.5) : max(0, 1 - (t - 0.7) / 0.1);
  mixIn(o, env(glide(0.85, (t) => 220 * pow(2, t * 1.6), (p) => sin(p) + 0.4 * sin(2 * p) + 0.2 * sin(3.01 * p)), (t) => e(t) * (0.7 + 0.3 * sin(t * TAU * (10 + t * 20)))), 0, 0.5);
  mixIn(o, env(filt(noise(0.85), 'bp', (t) => 800 + t * 4000, 3), e), 0, 0.8);
  mixIn(o, metal(0.3, 880, 0.08), 0, 0.35);
  return o;
});
const slam = (len, big) => {
  const o = buf(len);
  mixIn(o, thump(len, 130, 30, 0.35 * big, 14), 0, 1.8); mixIn(o, crack(0.5, 1500, 0.05), 0, 1.8); mixIn(o, crack(1.2, 500, 0.2, 'lp'), 0, 3);
  mixIn(o, rumble(len, 180, 0.01, 0.6 * big), 0, 5); mixIn(o, gravel(len, 90 * big, 400, 3500, 0.7), 0.03, 1.1);
  return room(drive(o, 2), 0.25, 0.86);
};
def('slam', () => slam(2.2, 1));
def('quake', () => { const o = slam(3, 1.4); mixIn(o, env(filt(noise(2.5), 'bp', (t) => 200 + 300 * sin(min(t, 2) * 1.5), 0.8), ad(0.2, 0.7)), 0.1, 1.2); return o; });
def('leap', () => { const o = slam(3, 1.5); mixIn(o, boom(1, 2.5), 0, 0.8); return o; });
def('sweep', () => { const o = buf(1.1); mixIn(o, whoosh(0.7, 150, 900, 150, 1, 0.2), 0, 2.5); mixIn(o, whoosh(0.6, 600, 2500, 500, 1.5, 0.2), 0, 1); mixIn(o, thump(0.5, 100, 40, 0.15), 0.05, 1); mixIn(o, env(grind(0.8, 500), ad(0.05, 0.25)), 0, 1.5); return room(drive(o, 1.5), 0.2); });
def('fissure', () => {
  const o = slam(2.4, 0.9);
  for (let i = 0; i < 12; i++) { mixIn(o, crack(0.2, 700 + rnd() * 2000, 0.03), i * 0.025 + rnd() * 0.02, 1.2); mixIn(o, thump(0.2, 200, 70, 0.05), i * 0.03, 0.5); }
  mixIn(o, env(filt(noise(1.5), 'hp', 2500), ad(0.05, 0.4)), 0.05, 0.25);
  return o;
});
def('ember', () => { const o = buf(1.4); mixIn(o, thump(0.8, 140, 40, 0.18), 0, 1.4); mixIn(o, crack(1.2, 900, 0.25, 'lp'), 0, 2.5); mixIn(o, crack(0.3, 2500, 0.04), 0, 1); mixIn(o, gravel(1.2, 50, 1500, 6000, 0.8), 0.02, 0.8); return room(drive(o, 1.8), 0.2); });
def('wave', () => { const o = buf(1.6); mixIn(o, env(filt(noise(1.6), 'bp', (t) => 250 + 500 * exp(-t * 2), 0.9), ad(0.08, 0.5)), 0, 2); mixIn(o, rumble(1.6, 150, 0.05, 0.5), 0, 4); return o; });
function roar(len, f, g = 1) {
  const e = (t) => min(1, t / 0.25) * min(1, max(0, (len - t) / (len * 0.45)));
  const F = (t) => f * (0.8 + 0.35 * sin(min(1, t / len) * PI)) * (1 + 0.04 * sin(t * 47) + 0.03 * sin(t * 13));
  const src = buf(len); mixIn(src, saw(len, F), 0, 0.6); mixIn(src, saw(len, (t) => F(t) * 1.49), 0, 0.3); mixIn(src, saw(len, (t) => F(t) * 0.503), 0, 0.5); mixIn(src, noise(len), 0, 0.5);
  env(src, (t) => 0.65 + 0.35 * sin(t * TAU * 31 + sin(t * 7) * 3));
  const o = buf(len);
  for (const [ff, a] of [[320, 1.4], [640, 1], [1100, 0.6], [2300, 0.25]]) mixIn(o, filt(Float32Array.from(src), 'bp', (t) => ff * (0.8 + 0.4 * sin(min(1, t / len) * PI)), 2.5), 0, a);
  mixIn(o, filt(Float32Array.from(src), 'lp', 160), 0, 1);
  return env(drive(o, 2.5 * g), e);
}
def('roar', () => { const o = buf(3.2); mixIn(o, roar(2.4, 62)); mixIn(o, rumble(3, 200, 0.3, 0.8), 0, 3); mixIn(o, gravel(2.5, 60, 300, 2000, 0.9), 0, 0.5); return room(o, 0.35, 0.9); });
def('shift', () => { const o = buf(2.5); mixIn(o, out.strike_heavy(), 0, 1); for (let i = 0; i < 8; i++) mixIn(o, crack(0.2, 1000 + rnd() * 2500, 0.03), 0.1 + i * 0.11, 0.8); mixIn(o, env(filt(saw(1.2, (t) => 50 + t * t * 120), 'lp', (t) => 200 + t * 2000, 2), (t) => t / 1.2), 0, 0.5); mixIn(o, boom(1, 1.4), 1.1, 0.9); return room(o, 0.25); });
def('kill', () => {
  const o = buf(5); mixIn(o, out.strike_heavy(), 0, 1); mixIn(o, boom(1, 4), 0, 1.2); mixIn(o, chime(62, 4), 0, 0.5); mixIn(o, chime(74, 3), 0, 0.3);
  mixIn(o, roar(1.6, 50), 0.3, 0.5);
  for (let i = 0; i < 9; i++) mixIn(o, slam(1.2, 0.5), 1.3 + i * 0.13 + rnd() * 0.1, 0.35 + rnd() * 0.3);
  mixIn(o, gravel(3, 150, 300, 3000, 0.8), 1.2, 1);
  return room(o, 0.3, 0.9);
});
def('open', () => { const o = buf(0.8); mixIn(o, chime(81, 0.8), 0, 0.5); mixIn(o, chime(88, 0.7), 0.06, 0.35); return room(o, 0.25); });
def('begin', () => { const o = buf(2.5); mixIn(o, taiko(1, 55, 2), 0, 1); mixIn(o, bell(2.5, 110, [[1, 1], [2.0, 0.5], [2.76, 0.5, 0.7], [4.07, 0.3, 0.5], [5.4, 0.2, 0.3]], 0.8), 0, 0.5); mixIn(o, whoosh(0.5, 2000, 7000, 4000, 3, 0.2), 0, 0.4); mixIn(o, metal(1.5, 1900, 0.4), 0.05, 0.12); return room(o, 0.3, 0.9); });
def('victory', () => {
  const m = new S.Mix(6);
  [[62, 0, 0.25], [62, 0.3, 0.12], [69, 0.45, 0.4], [74, 0.9, 3]].forEach(([n, t, l]) => { m.add(brass(n, l, { cut: 2600 }), t, 0.5); m.add(brass(n - 12, l), t, 0.35); });
  for (const n of [50, 57, 62, 66, 69]) { m.add(strings(n, 3.2, { a: 0.3, r: 1.5 }), 0.9, 0.25, (n - 60) / 20, 0.5); m.add(choir(n + 12, 3, { r: 1.5 }), 0.9, 0.12, 0, 0.6); }
  m.add(taiko(1, 60), 0, 0.8); m.add(taiko(1, 60), 0.45, 0.7); m.add(boom(1, 3), 0.9, 0.8); m.add(S.cymbal(3.5), 0.9, 0.25);
  return m.done({ wet: 1.2 });
});
def('defeat', () => {
  const m = new S.Mix(4.5);
  [[57, 0], [56, 0.6], [53, 1.2], [50, 1.8]].forEach(([n, t], i) => { m.add(brass(n - 12, i == 3 ? 1.6 : 0.55, { cut: 900, a: 0.1, r: 0.6 }), t, 0.5, 0, 0.5); m.add(strings(n, i == 3 ? 1.6 : 0.6, { a: 0.15, r: 0.8, cut: 1200 }), t, 0.3, 0, 0.5); });
  m.add(taiko(1, 48, 2), 0, 0.9); m.add(taiko(0.8, 45, 2), 1.8, 0.8);
  return m.done({ wet: 1.2 });
});

// Gives bass-heavy blows a body that small speakers can play: overtones of the low end and a crunch that follows it.
const HEAVY = new Set(['strike0', 'strike1', 'strike2', 'strike_heavy', 'riposte', 'hurt', 'footfall', 'slam', 'quake', 'leap', 'fissure', 'ember', 'shift', 'kill']);
export function body(x, amount = 1) {
  const n = x.length, p = S.peak(x) || 1, o = Float32Array.from(x, (v) => v / p);
  const low = filt(Float32Array.from(o), 'lp', 180);
  const over = Float32Array.from(low, (v) => Math.tanh(v * 9) + 0.5 * Math.abs(Math.tanh(v * 6)));
  filt(over, 'hp', 260); filt(over, 'hp', 260); filt(over, 'lp', 1600);
  const crunch = filt(filt(noise(n / SR + 0.01), 'bp', 650, 0.6), 'hp', 250);
  let e = 0, g = 1;
  const rms = (a) => { let s = 0; for (let i = 0; i < n; i++) s += a[i] * a[i]; return Math.sqrt(s / n) || 1e-6; };
  const mid = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.abs(low[i]); e += (a - e) * (a > e ? 0.02 : 0.0008);
    if (rnd() < 0.003) g = 0.4 + rnd() * 1.4;
    mid[i] = crunch[i] * e * g;
  }
  const ko = 1 / rms(over), km = 1 / rms(mid), kl = rms(low);
  for (let i = 0; i < n; i++) o[i] = o[i] - low[i] * 0.45 + (over[i] * ko * 0.45 + mid[i] * km * 0.6) * kl * amount;
  return drive(o, 1.3);
}

const LEVEL = { tread: 0.5, swing0: 0.6, swing1: 0.6, swing2: 0.6, warn: 0.55, open: 0.5, roll: 0.7, clank: 0.6 };
if (process.argv[1].endsWith('sfx.mjs')) {
  let i = 0;
  for (const [name, f] of Object.entries(out)) {
    S.reseed(100 + i++);
    let x = f(); if (HEAVY.has(name)) x = body(x); const ch = Array.isArray(x) ? x : [x];
    for (const c of ch) { filt(c, 'hp', 25); fades(c, 0.002, min(0.3, c.length / SR / 4)); }
    const p = max(...ch.map(S.peak)); for (const c of ch) gain(c, (LEVEL[name] ?? 0.85) / p);
    S.mp3(`assets/sound/${name}.mp3`, ch, ch.length > 1 ? '128k' : '96k');
  }
  console.log(Object.keys(out).join(' '));
}
export const SFX = out;
export const voiced = (name) => (HEAVY.has(name) ? body(out[name]()) : out[name]());
