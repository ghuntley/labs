import { smoke, wisp, sparks, motes, glow, light } from './common.js';
import { projectile, makeBolt, drawBolt, beamEnds, helix } from '../behave.js';
import { sprite, billboard, arr, add, sub, mul, len, mix3, norm } from '../draw.js';
import { RSTYLE } from '../batches.js';
import { sat } from '../util.js';

const R = {};
const RED = [1, 0.16, 0.06], BLUE = [0.45, 0.6, 1];

// ------------------------------------------------------------------ impacts
R.blaster_impact = {
  dur: 1.5, size: 0.8, set: ['combat', 'scifi'], color: RED, onSurface: true, books: ['smoke_wisp', 'fireball'],
  build(e) {
    const c = e.color;
    return { layers: [
      glow({ size: [0.4, 0.7], life: 0.16, color: c, gain: 4, hot: 0.8, offset: [0, 0.1, 0] }),
      glow({ book: ['burst', 'burst2'], size: [0.6, 1.1], life: 0.1, color: c, gain: 5, hot: 1, offset: [0, 0.1, 0] }),
      glow({ book: 'flare', size: [1.2, 1.6], life: 0.14, color: c, gain: 3, rot: 0, offset: [0, 0.1, 0], min: 1 }),
      glow({ book: 'halo', size: [2, 2.5], life: 0.4, color: c, gain: 0.5, hot: 0 }),
      { type: 'wave', group: 'wave', offset: [0, 0.03, 0], r0: 0.05, r1: 0.7, life: 0.25, color: c, gain: 2, width: 0.07, noise: 1, fill: 0.05 },
      { book: 'fireball', count: 1, fixed: true, tint: true, offset: [0, 0.15, 0], life: 0.25, till: 0.6, size: [0.2, 0.4], grow: 4, heat: 1.0, gain: 0.8, cover: 0.3, fadeIn: 0.05, soft: 0.1 },
      // molten spatter
      sparks({ count: 30, speed: [1.5, 10], spread: 1.35, life: [0.2, 0.9], size: [0.025, 0.012], sizeVar: 0.6, stretch: 0.03, drag: 1.5, offset: [0, 0.05, 0], gain: 3, tint: false }),
      sparks({ count: 16, speed: [5, 14], spread: 1.1, life: [0.1, 0.3], size: [0.035, 0.02], temp: 0, color: c, gain: 5, hot: 0.8, gravity: 2, drag: 3, stretch: 0.03 }),
      motes({ count: 10, speed: [0.5, 2.5], spread: 1.2, life: [0.6, 1.4], size: [0.025, 0.01], temp: 0.8, temp1: 0.3, gravity: 1.5, flicker: 0.5, tint: false }),
      // a short puff off the wall, then a thin curl rising from the burn
      wisp({ group: 'smoke', count: 3, tint: false, life: [0.6, 1.1], size: [0.1, 0.42], sizeVar: 0.4, aspect: [0.8, 1.3], speed: [0.8, 2.2], spread: 0.6, drag: 3.5, gravity: -0.5, color: [0.24, 0.23, 0.22], opacity: [0.2, 0.35], from: [0.5, 0.8], erode: 0.5, offset: [0, 0.12, 0], delay: 0.05, soft: 0.1 }),
      wisp({ group: 'smoke', count: 6, stagger: 0.7, tint: false, life: [0.9, 1.5], size: [0.05, 0.3], sizeVar: 0.3, aspect: [1.1, 1.5], speed: [0.2, 0.5], spread: 0.5, rise: [0.3, 0.6], drag: 1, gravity: -0.7, turb: 1.5, turbF: 3, coherent: true, color: [0.24, 0.23, 0.22], opacity: [0.3, 0.45], from: [0.5, 0.8], erode: 0.45, fadeIn: 0.2, offset: [0, 0.1, 0], delay: 0.1, soft: 0.08 }),
      { type: 'debris', group: 'debris', count: 6, size: [0.012, 0.03], speed: [2, 6], spread: 1.1, hot: 0.7, cool: 0.8, life: [1.5, 2.5], color: [0.15, 0.14, 0.13] },
      { type: 'mark', group: 'mark', kind: 'blaster_scorch', size: [0.6, 0.8], heat: 1, cool: 2.5 },
      light({ color: c, intensity: 18, range: 8, life: 0.3, offset: [0, 0.5, 0], smoke: 0.3 }),
    ] };
  },
};

R.blaster_bolt = projectile({ speed: 70, len: 1.6, width: 0.035, color: RED, gain: 5, head: 0.25, light: 8, arrive: 'blaster_impact', tailA: 0.8 }, { set: ['combat', 'scifi'], books: ['smoke_wisp', 'fireball'] });
R.tracer = projectile({ speed: 220, len: 4, width: 0.015, color: [1, 0.6, 0.25], gain: 5, tailA: 0, range: 80, after: 0.05 }, { set: 'combat' });

R.sparks = {
  dur: 1, size: 1, set: 'combat',
  build(e) { const sp = e.o.speed ?? 6; return { layers: [sparks({ count: 30, speed: [sp * 0.4, sp * 1.4], spread: e.o.spread ?? 1, size: [0.025, 0.012] }), light({ intensity: 6, range: 5, life: 0.25 })] }; },
};

R.impact_metal = {
  dur: 0.8, size: 0.5, set: 'combat', onSurface: true, books: ['smoke_wisp'],
  layers: [
    glow({ size: [0.15, 0.25], life: 0.08, color: [1, 0.6, 0.25], gain: 4, offset: [0, 0.05, 0] }),
    glow({ book: 'burst2', size: [0.3, 0.45], life: 0.07, color: [1, 0.7, 0.4], gain: 4, offset: [0, 0.05, 0] }),
    sparks({ count: 28, speed: [3, 12], spread: 1.1, life: [0.15, 0.7], size: [0.022, 0.01], stretch: 0.03, gain: 3 }),
    wisp({ count: 2, life: [0.6, 1], size: [0.1, 0.4], speed: [0.5, 1.2], spread: 0.5, drag: 2.5, color: [0.4, 0.4, 0.4], opacity: 0.3 }),
    { type: 'mark', group: 'mark', kind: 'bullet_hole_metal', size: 0.1, heat: 0.8, cool: 0.8 },
    light({ intensity: 5, range: 5, life: 0.1, offset: [0, 0.3, 0] }),
  ],
};
R.impact_stone = {
  dur: 1.5, size: 0.5, set: 'combat', onSurface: true, books: ['smoke_puff', 'smoke_wisp'],
  layers: [
    glow({ size: [0.12, 0.2], life: 0.05, color: [1, 0.7, 0.4], gain: 3 }),
    smoke({ count: 7, offset: [0, 0.08, 0], life: [0.6, 1.5], size: [0.08, 0.38], sizeVar: 0.4, speed: [0.5, 7], spread: 0.5, drag: 4.5, gravity: 0.6, color: [0.42, 0.39, 0.35], opacity: 0.4, fadeIn: 0.03, soft: 0.1, from: [0.3, 0.6], erode: 0.35 }),
    wisp({ count: 4, offset: [0, 0.15, 0], life: [1.2, 2], size: [0.25, 0.9], speed: [0.3, 1.2], spread: 1, drag: 2, gravity: 0.3, color: [0.45, 0.42, 0.38], opacity: 0.35 }),
    { type: 'streaks', count: 4, speed: [4, 8], spread: 0.6, life: [0.15, 0.3], width: 0.05, grow: 3, linger: 0.5, drag: 4, color: [0.4, 0.38, 0.35], opacity: 0.6 },
    { book: 'grit', count: 4, lit: true, color: [0.3, 0.28, 0.25], life: [0.4, 0.7], size: [0.1, 0.35], speed: [3, 6], spread: 0.6, gravity: 9.8, drag: 1 },
    { type: 'debris', group: 'debris', count: 10, size: [0.008, 0.025], speed: [2, 7], spread: 0.9, color: [0.35, 0.33, 0.3], life: [1.5, 2.5] },
    sparks({ count: 5, speed: [3, 8], spread: 0.9, life: [0.1, 0.3], size: [0.015, 0.008] }),
    { type: 'mark', group: 'mark', kind: 'bullet_hole', size: [0.16, 0.24] },
  ],
};
R.muzzle_flash = {
  dur: 0.6, size: 0.4, set: 'combat', aimed: true, books: ['smoke_wisp'],
  layers: [
    { book: 'muzzle', count: 1, fixed: true, face: 'axis', len: 0.22, size: 0.14, offset: [0, 0.2, 0], life: 0.06, color: [1, 0.55, 0.2], gain: 6, hot: 1, fadeIn: 0, fadeOut: 0.6 },
    { book: 'muzzle', count: 2, fixed: true, face: 'axis', len: 0.12, size: 0.2, offset: [0, 0.08, 0], life: 0.05, color: [1, 0.5, 0.2], gain: 3, fadeIn: 0 },
    glow({ book: 'flash', size: [0.18, 0.25], life: 0.06, color: [1, 0.6, 0.25], gain: 5, hot: 1, offset: [0, 0.05, 0] }),
    sparks({ count: 5, speed: [8, 20], spread: 0.2, life: [0.05, 0.15], size: [0.015, 0.01], gravity: 0 }),
    wisp({ group: 'smoke', count: 3, life: [0.6, 1.2], size: [0.06, 0.4], speed: [1, 3], spread: 0.25, drag: 4, gravity: -0.5, color: [0.6, 0.6, 0.6], opacity: 0.25, offset: [0, 0.15, 0] }),
    light({ intensity: 12, range: 8, life: 0.08, offset: [0, 0.3, 0] }),
  ],
};

// ------------------------------------------------------------------ lightning
R.lightning = {
  dur: 0.9, size: 30, set: ['scifi', 'magic', 'weather'], color: [0.55, 0.65, 1], scaleByRadius: false, priority: 2, books: ['smoke_puff'],
  build(e) {
    const sky = !e.target;
    const L = sky ? [
      glow({ size: [3, 5], life: 0.4, color: e.color, gain: 2.5, hot: 1, offset: [0, 0.5, 0] }),
      glow({ book: 'halo', size: [18, 22], life: 0.6, color: e.color, gain: 0.6, hot: 0, offset: [0, 2, 0] }),
      sparks({ count: 60, speed: [6, 22], spread: 1.3, life: [0.4, 1.2], size: [0.08, 0.04], stretch: 0.04, gain: 3, tint: false }),
      { type: 'wave', group: 'wave', ground: true, r0: 0.5, r1: 7, life: 0.5, gain: 2.5, color: e.color },
      { type: 'debris', group: 'debris', count: 16, size: [0.04, 0.12], speed: [5, 12], spread: 1, hot: 0.5, color: [0.15, 0.14, 0.13] },
      smoke({ group: 'smoke', count: 6, tint: false, radius: 1, life: [2, 3.5], size: [0.8, 2.5], speed: [1, 3], spread: 1.2, drag: 1.5, gravity: -0.8, color: [0.2, 0.2, 0.2], opacity: 0.5, delay: 0.1 }),
      { type: 'mark', group: 'mark', kind: 'scorch', ground: true, size: 5, heat: 1, cool: 3 },
      { type: 'screen', kind: 'exposure', amount: 0.8, life: 0.4, reach: 150 },
    ] : [glow({ size: [1, 1.5], life: 0.4, color: e.color, gain: 4 })];
    return { layers: L };
  },
  start(e) {
    const s = e.state, sky = !e.target, H = e.o.height ?? 45 * e.scale;
    s.b = sky ? arr(e.pos) : arr(e.to);
    s.a = sky ? add(s.b, [e.rand.sym(H * 0.2), H, e.rand.sym(H * 0.2)]) : arr(e.pos);
    s.L = len(sub(s.b, s.a));
    const det = e.fx.q.detail;
    s.bolt = makeBolt(e.seed, s.a, s.b, { depth: det > 1 ? 7 : 6, jag: 0.14, branches: Math.round((e.o.branches ?? 9) * (det > 1 ? 1 : 0.5)), reach: 0.45 });
    // return strokes; fewer when flashes are reduced
    const calm = (e.fx.engine.comfort?.flash ?? 1) < 0.5;
    s.strokes = calm ? [[0.06, 0.7]] : [[0.06, 1], [0.2 + e.rand() * 0.05, 0.8], [0.42 + e.rand() * 0.1, 0.6]];
    const mid = mix3(s.a, s.b, 0.8);
    s.light = e.addLight(e.color, 0.5 * s.L * s.L, s.L * 2.5, Infinity, { pos: { x: mid[0], y: mid[1], z: mid[2] }, prio: 4, radius: 2 });
    s.k = 0;
  },
  update(e) {
    const s = e.state, t = e.age / e.stretchT; let k = 0;
    for (const [t0, a] of s.strokes) if (t >= t0) k = Math.max(k, a * Math.exp(-(t - t0) * 9));
    s.k = t < 0.06 ? 0.25 : Math.max(k, 0.12 * sat(1 - t / 0.9));
    if (s.light) s.light.k = s.k * e.intensity;
  },
  draw(e, fx) {
    const s = e.state, t = e.age / e.stretchT, w = (e.o.width ?? s.L * 0.035);
    drawBolt(fx, s.bolt, { width: w, color: e.color, gain: 5 * e.intensity, alpha: Math.min(1, s.k * 1.3) * e.opacity, grow: t < 0.06 ? t / 0.06 : 1.3, fork: t < 0.2 ? 1 : 0.35, fadeTop: !e.target });
    if (!e.target) { sprite(fx, 'halo', s.a, s.L * 0.7, e.color, s.k, { gain: 0.5, hot: 0 }); sprite(fx, 'halo', mix3(s.a, s.b, 0.5), s.L * 0.5, e.color, s.k, { gain: 0.12, hot: 0 }); }
    else sprite(fx, 'glow', s.b, s.L * 0.08, e.color, s.k, { gain: 4, hot: 1 });
  },
};

R.shock_bolt = {
  dur: 0.5, size: 0.1, set: ['magic', 'scifi'], color: BLUE, scaleByRadius: false,
  start(e) { const [a, b] = beamEnds(e, 6); const m = mix3(a, b, 0.5); e.addLight(e.color, 25, 10, e.dur, { pos: { x: m[0], y: m[1], z: m[2] }, curve: 1 }); },
  draw(e, fx) {
    const [a, b] = beamEnds(e, 6), u = e.age / e.dur, k = Math.floor(e.age * 20), L = len(sub(b, a));
    if (e.state.k !== k) { e.state.k = k; e.state.bolts = [0, 1].map(i => makeBolt(e.seed + k * 7 + i, a, b, { depth: 6, jag: 0.1 + i * 0.06, branches: 4, reach: 0.3 })); }
    const env = (1 - u * u) * e.opacity, w = (e.o.width ?? Math.max(0.25, L * 0.07));
    drawBolt(fx, e.state.bolts[0], { width: w, color: e.color, gain: 4 * e.intensity, alpha: env, taper: 0 });
    drawBolt(fx, e.state.bolts[1], { width: w * 0.6, color: e.color, gain: 3 * e.intensity, alpha: env * 0.6, taper: 0 });
    for (const p of [a, b]) sprite(fx, 'glow', p, w * 2.5, e.color, env, { gain: 3, hot: 1 });
  },
};
R.arc = {
  loop: true, size: 0.05, set: 'scifi', color: BLUE, scaleByRadius: false, fadeIn: 0.05, fadeOut: 0.1,
  layers: [sparks({ rate: 12, speed: [1, 4], spread: 3, life: [0.2, 0.5], size: [0.015, 0.008], init(p, e) { if (e.target) { p.x = e.to.x; p.y = e.to.y; p.z = e.to.z; } } })],
  start(e) { e.state.l = e.addLight(e.color, 10, 7); },
  update(e) { const l = e.state.l; if (l) { const [a, b] = beamEnds(e, 2); l.pos.set(...mix3(a, b, 0.5)); l.k = e.level * (0.7 + 0.3 * Math.sin(e.age * 50)); } },
  draw(e, fx) {
    const [a, b] = beamEnds(e, 2), k = Math.floor(e.age * 18), n = e.o.count ?? 2, L = len(sub(b, a));
    if (e.state.k !== k) { e.state.k = k; e.state.bolts = Array.from({ length: n }, (_, i) => makeBolt(e.seed + k * 13 + i, a, b, { depth: 5, jag: 0.14, branches: 2, reach: 0.3 })); }
    for (const s of e.state.bolts) drawBolt(fx, s, { width: e.o.width ?? Math.max(0.15, L * 0.1), color: e.color, gain: 3.5 * e.intensity, alpha: e.env, taper: 0 });
    for (const p of [a, b]) sprite(fx, 'glow', p, 0.3 * e.scale, e.color, e.env, { gain: 3, hot: 1 });
  },
};

// ------------------------------------------------------------------ beams and generic energy
R.energy_beam = {
  loop: true, size: 0.3, set: 'scifi', color: [0.12, 0.5, 1], scaleByRadius: false, fadeIn: 0.15, fadeOut: 0.25,
  build(e) {
    const c = e.color;
    return { layers: [
      motes({ count: 0, rate: 40, shape: 'span', speed: [0.5, 2], spread: 3.14, life: [0.3, 0.8], size: [0.05, 0.01], color: c }),
      sparks({ rate: 40, temp: 0, color: c, gain: 4, speed: [3, 9], spread: 3.14, life: [0.2, 0.6], size: [0.03, 0.015], init(p, e) { if (e.target) { p.x = e.to.x; p.y = e.to.y; p.z = e.to.z; } } }),
    ] };
  },
  start(e) { e.state.l = e.addLight(e.color, 14, 10); e.state.buf = new Float32Array(96 * 3); },
  update(e) { const l = e.state.l; if (l) { const [a, b] = beamEnds(e); l.pos.set(...add(b, norm(sub(a, b)), 0.8)); l.k = e.level * e.env; } },
  draw(e, fx) {
    const [a, b] = beamEnds(e), L = len(sub(b, a)), w = (e.o.width ?? 0.3 * e.scale) * (0.4 + 0.6 * e.env) * (1 + 0.06 * Math.sin(e.age * 40)), g = 2 * e.intensity, c = e.color;
    fx.ribbons.seg(...a, ...b, { width: w * 2.4, color: c, gain: g, alpha: e.env, style: RSTYLE.beam, uScale: 0.3 / w, seed: e.seed % 7 });
    fx.ribbons.seg(...a, ...b, { width: w * 3.2, color: c, gain: g * 0.5, alpha: e.env, style: RSTYLE.energy, uScale: 0.25 / w, seed: 3 });
    fx.ribbons.seg(...a, ...b, { width: w * 6, color: c, gain: g * 0.12, alpha: e.env, style: RSTYLE.glow });
    if (fx.q.detail > 0) for (let i = 0; i < 3; i++) {
      const P = helix(a, b, 96, w * (0.7 + i * 0.2), L / (w * (10 + i * 4)), -e.age * (9 + i * 3) + i * 2.1, e.state.buf, 0.5);
      fx.ribbons.strip(P, 96, { width: w * 0.35, color: e.color2, gain: g * 1.2, alpha: (j, t) => e.env * 0.7 * Math.max(0, Math.sin(t * 9 - e.age * 8 + i * 2)), style: RSTYLE.energy, uScale: 0.5 / w, seed: i });
    }
    for (const p of [a, b]) { billboard(fx, 'orb', p, w * 3.5, mul(c, g * 0.6), e.env, e.age, 1, [e.seed % 9, 0.7, 0.3]); sprite(fx, 'halo', p, w * 8, c, e.env, { gain: 0.3, hot: 0 }); }
  },
};
R.laser = {
  loop: true, size: 0.03, set: 'scifi', color: RED, scaleByRadius: false, fadeIn: 0.03, fadeOut: 0.08,
  draw(e, fx) {
    const [a, b] = beamEnds(e, 20), w = e.o.width ?? 0.03 * e.scale;
    fx.ribbons.seg(...a, ...b, { width: w * 5, color: e.color, gain: 4 * e.intensity, alpha: e.env, style: RSTYLE.bolt, minPx: 5 });
    for (const p of [a, b]) sprite(fx, 'glow', p, w * 8, e.color, e.env, { gain: 3, hot: 1 });
  },
};

R.energy_burst = {
  dur: 1, size: 1.5, set: 'core', color: [1, 0.7, 0.35],
  build(e) {
    const o = e.o, sp = o.speed ?? 5, life = o.life ?? 0.7, s = o.size ?? 0.05, c = e.color;
    return { dur: life, layers: [
      motes({ count: o.count ?? 24, fixed: false, speed: [sp * 0.4, sp * 1.3], spread: o.spread ?? (o.dir ? 0.8 : 3.14), life: [life * 0.5, life * 1.3], size: [s, s * 0.3], gravity: o.gravity ?? 0, drag: o.gravity ? 0.8 : 2.5, color: c, gain: 3, stretch: sp > 4 ? 0.03 : 0, book: sp > 4 ? 'spark' : 'mote' }),
      glow({ size: [s * 10, s * 16], life: 0.2, color: c, gain: 2 }),
      light({ color: c, intensity: 10, range: 6, life: 0.25 }),
    ] };
  },
};
R.flash = { dur: 0.4, size: 2, set: 'core', color: [1, 0.9, 0.8], build: e => ({ layers: [glow({ size: [1.5, 2.5], life: 0.4, color: e.color, gain: 4 }), light({ color: e.color, intensity: 40, range: 12, life: 0.4, offset: [0, 0, 0] })] }) };
R.energy_ring = { dur: 0.8, size: 4, set: 'core', color: [0.4, 0.7, 1], build: e => ({ layers: [{ type: 'wave', r0: 0.3, r1: 4, life: 0.8, color: e.color, gain: 3, width: 0.12, facing: !!e.o.facing }] }) };
R.shockwave = { dur: 1, size: 6, set: 'combat', color: [1, 0.9, 0.8], layers: [{ type: 'wave', r0: 0.5, r1: 6, life: 0.8, gain: 0.6, opacity: 0.5, width: 0.1, noise: 0.8, fill: 0.1, distort: 1.5 }] };

export default R;
