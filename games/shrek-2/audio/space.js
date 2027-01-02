// Rooms and voice treatments. Impulse responses are synthesised, so no files are needed.

// sec: decay, wet: send level, pre: predelay s, damp: Hz where the tail darkens, early: [s, gain] reflections, bright: tail colour
export const ROOMS = {
  none: null,
  outdoor: { sec: 0.5, wet: 0.07, pre: 0.03, damp: 3000, early: [[0.09, 0.25], [0.17, 0.12]], tail: 0.5 },
  forest: { sec: 1.1, wet: 0.13, pre: 0.025, damp: 2600, early: [[0.05, 0.2], [0.11, 0.18], [0.19, 0.12]], tail: 0.8 },
  street: { sec: 0.9, wet: 0.13, pre: 0.02, damp: 4000, early: [[0.04, 0.4], [0.075, 0.3], [0.13, 0.2]] },
  room: { sec: 0.45, wet: 0.14, pre: 0.006, damp: 4500, early: [[0.008, 0.5], [0.014, 0.4], [0.023, 0.3]] },
  cottage: { sec: 0.35, wet: 0.13, pre: 0.005, damp: 2800, early: [[0.007, 0.5], [0.012, 0.35], [0.02, 0.3]] },
  hall: { sec: 1.9, wet: 0.2, pre: 0.025, damp: 4200, early: [[0.03, 0.35], [0.05, 0.3], [0.08, 0.25]] },
  cathedral: { sec: 3.4, wet: 0.24, pre: 0.04, damp: 3500, early: [[0.05, 0.3], [0.09, 0.25], [0.14, 0.2]] },
  cave: { sec: 2.6, wet: 0.24, pre: 0.03, damp: 2200, early: [[0.06, 0.45], [0.13, 0.35], [0.21, 0.25]] },
  dungeon: { sec: 1.4, wet: 0.22, pre: 0.015, damp: 2500, early: [[0.02, 0.5], [0.045, 0.4], [0.07, 0.3]] },
  factory: { sec: 1.6, wet: 0.18, pre: 0.02, damp: 6000, early: [[0.025, 0.45], [0.05, 0.4], [0.075, 0.35], [0.1, 0.3]] },
  barn: { sec: 0.8, wet: 0.16, pre: 0.012, damp: 2600, early: [[0.015, 0.45], [0.03, 0.35], [0.05, 0.25]] },
  carriage: { sec: 0.18, wet: 0.12, pre: 0.002, damp: 2500, early: [[0.003, 0.6], [0.006, 0.4]] },
  magic: { sec: 2.6, wet: 0.22, pre: 0.03, damp: 9000, early: [[0.12, 0.2], [0.24, 0.15]], shimmer: true },
};

const BY_AMBIENCE = { room: 'room', cottage: 'cottage', palace: 'hall', palace_night: 'hall', dining: 'hall', ballroom: 'hall', forest: 'forest', forest_dark: 'forest',
  swamp: 'forest', swamp_night: 'forest', city: 'street', city_night: 'street', crowd: 'street', crowd_cheer: 'street', redcarpet: 'street', party: 'street',
  carriage: 'carriage', tavern: 'barn', factory: 'factory', factory_alarm: 'factory', magic: 'magic', dungeon: 'dungeon', keep: 'cathedral', forge: 'cave',
  lava: 'cave', barn: 'barn', bakery: 'room', none: 'none' };

/** -> { kind, wet } for a stage definition and the ambience now playing. */
export function roomFor(def, amb) {
  const env = def?.env || {}, r = env.reverb;
  let kind = BY_AMBIENCE[amb] || BY_AMBIENCE[def?.ambience] || 'outdoor';
  if (env.interior && (kind === 'outdoor' || kind === 'street' || kind === 'forest' || kind === 'none')) kind = 'room';
  if (!env.interior && env.interior === false && kind === 'room') kind = 'outdoor';
  if (typeof r === 'string' && r in ROOMS) kind = r;
  else if (typeof r === 'number') return { kind: kind === 'none' ? 'room' : kind, wet: Math.max(0, Math.min(1, r)) * 0.4 };
  else if (r && typeof r === 'object') { if (r.kind in ROOMS) kind = r.kind; if (typeof r.wet === 'number') return { kind, wet: Math.max(0, Math.min(1, r.wet)) }; }
  return { kind, wet: ROOMS[kind]?.wet || 0 };
}

/** Stereo impulse response as two Float32Arrays. */
export function impulse(kind, rate) {
  const R = ROOMS[kind]; if (!R) return null;
  const n = Math.floor(rate * (R.sec + R.pre)), pre = Math.floor(rate * R.pre);
  let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2147483648 - 1);
  return [0, 1].map(c => {
    const d = new Float32Array(n); let lp = 0, hp = 0, e = 0;
    const a0 = 1 - Math.exp((-2 * Math.PI * R.damp) / rate), ah = 1 - Math.exp((-2 * Math.PI * 160) / rate), k = Math.exp(-6.9 / (R.sec * rate));
    let g = 1;
    for (let i = pre; i < n; i++) {
      const u = (i - pre) / (n - pre), a = a0 * (1 - 0.75 * u);
      lp += (rnd() - lp) * a; hp += (lp - hp) * ah;
      let v = (lp - hp) * g * Math.min(1, (i - pre) / (rate * 0.02)) * (R.tail ?? 1);
      if (R.shimmer) v *= 0.75 + 0.25 * Math.sin(i / rate * 2 * Math.PI * (5 + c));
      d[i] = v; g *= k;
    }
    for (const [t, gain] of R.early) { const i = Math.floor((t * (c ? 1.13 : 1)) * rate); if (i < n) for (let j = 0; j < 24 && i + j < n; j++) d[i + j] += gain * 0.5 * rnd() * (1 - j / 24) + (j ? 0 : gain * 0.3); }
    for (let i = 0; i < n; i++) e += d[i] * d[i];
    const s = 1 / Math.sqrt(e || 1); for (let i = 0; i < n; i++) d[i] *= s;
    return d;
  });
}

export function impulseBuffer(ctx, kind) {
  const ch = impulse(kind, ctx.sampleRate); if (!ch) return null;
  const b = ctx.createBuffer(2, ch[0].length, ctx.sampleRate);
  ch.forEach((d, i) => b.getChannelData(i).set(d)); return b;
}

const bq = (ctx, type, f, q = 0.7, gain = 0) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.gain.value = gain; return n; };
const gn = (ctx, v) => { const n = ctx.createGain(); n.gain.value = v; return n; };
const chain = (...n) => { for (let i = 1; i < n.length; i++) n[i - 1].connect(n[i]); return n[n.length - 1]; };

/** A treatment between a voice and the bus. -> { input, output, send, stop() } or null for a dry voice. */
export function voiceFilter(ctx, kind, verb) {
  if (!kind) return null;
  const input = gn(ctx, 1), output = gn(ctx, 1), oscs = [];
  const echo = (from, sec, fb, mix, hz = 3000) => { const d = ctx.createDelay(1), f = gn(ctx, fb), m = gn(ctx, mix), l = bq(ctx, 'lowpass', hz); d.delayTime.value = sec; chain(from, d, l, f, d); chain(l, m, output); return d; };
  const wobble = (from, hz, depth, mix, base = 0.012) => { const d = ctx.createDelay(0.1), o = ctx.createOscillator(), a = gn(ctx, depth); d.delayTime.value = base; o.frequency.value = hz; chain(o, a); a.connect(d.delayTime); o.start(); oscs.push(o); chain(from, d, gn(ctx, mix), output); };
  let send = 1;
  switch (kind) {
    case 'mirror': { // glassy, doubled, ringing
      const f = chain(input, bq(ctx, 'highpass', 180), bq(ctx, 'peaking', 2600, 1.2, 4)); chain(f, gn(ctx, 0.85), output);
      echo(f, 0.011, 0.45, 0.35, 6000); echo(f, 0.16, 0.3, 0.22, 4000); wobble(f, 0.7, 0.002, 0.4); send = 2.2; break; }
    case 'intercom': { // small tinny speaker
      const w = ctx.createWaveShaper(), c = new Float32Array(257); for (let i = 0; i < 257; i++) c[i] = Math.tanh((i / 128 - 1) * 2.5) / Math.tanh(2.5); w.curve = c;
      chain(input, bq(ctx, 'highpass', 450, 1), bq(ctx, 'lowpass', 3200, 1), bq(ctx, 'peaking', 1600, 1.5, 6), gn(ctx, 0.8), w, gn(ctx, 0.75), output); send = 0.6; break; }
    case 'magic': {
      const f = chain(input, bq(ctx, 'highshelf', 4000, 0.7, 3)); chain(f, gn(ctx, 0.9), output);
      wobble(f, 1.3, 0.003, 0.35); wobble(f, 0.9, 0.004, 0.3, 0.02); echo(f, 0.21, 0.35, 0.2, 6000);
      if (verb) chain(f, gn(ctx, 0.35), verb('magic')); send = 1.2; break; }
    case 'memory': {
      const f = chain(input, bq(ctx, 'highpass', 220), bq(ctx, 'lowpass', 4200)); chain(f, gn(ctx, 0.8), output);
      echo(f, 0.28, 0.35, 0.25, 2200); if (verb) chain(f, gn(ctx, 0.5), verb('cathedral')); send = 0; break; }
    case 'muffled': chain(input, bq(ctx, 'lowpass', 650, 0.8), bq(ctx, 'lowpass', 900), bq(ctx, 'lowshelf', 250, 0.7, 3), gn(ctx, 1.25), output); send = 0.5; break;
    case 'far': { const f = chain(input, bq(ctx, 'highpass', 300), bq(ctx, 'lowpass', 2800)); chain(f, gn(ctx, 0.5), output); echo(f, 0.19, 0.25, 0.18, 1800); send = 3; break; }
    default: return null;
  }
  return { input, output, send, stop() { for (const o of oscs) try { o.stop(); } catch {} try { output.disconnect(); input.disconnect(); } catch {} } };
}
