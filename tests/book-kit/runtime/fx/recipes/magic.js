import { smoke, wisp, sparks, motes, glow, light } from './common.js';
import { sprite, card, axial, distort, arr, add, mul } from '../draw.js';
import { RSTYLE } from '../batches.js';
import { easeOut, sat, vec } from '../util.js';

const R = {};
const RUNES = ['rune0', 'rune1', 'rune2', 'rune3'];

R.portal = {
  loop: true, size: 1.5, set: 'magic', color: [0.6, 0.15, 1], color2: [0.1, 0.4, 1], tint: true, faceCamera: true, aimed: true, fadeIn: 0.9, fadeOut: 0.6, books: ['wisp'],
  build(e) {
    const c = e.color, c2 = e.o.color != null && e.o.color2 == null ? e.color : e.color2;
    return { layers: [
      { id: 'swirl', book: 'wisp', hold: true, face: 'flat', size: 1.5, gain: 0.35, spin: 0.8, opacity: 0.7, heat: 0.8 },
      { id: 'rim', book: 'wisp', rate: 10, shape: 'ring', radius: 1.5, life: [0.8, 1.4], size: [0.3, 0.5], orbit: 1.2, gain: 0.5, heat: 0.85, fadeIn: 0.3, fadeOut: 0.6, spin: [-2, 2], min: 1 },
      motes({ id: 'inflow', count: 0, rate: 40, shape: 'ring', radius: 2.3, jitter: 0.15, tall: 0.4, life: [0.8, 1.3], size: [0.05, 0.015], orbit: [1.5, 2.5], pull: 5, drag: 1.2, color: c, gain: 4, stretch: 0.06, book: 'spark' }),
      motes({ id: 'drift', count: 0, rate: 14, shape: 'disc', radius: 1.3, life: [1.5, 2.5], size: [0.04, 0.01], speed: [0.3, 1], spread: 0.8, turb: 1, color: c2, tint2: true, gain: 3, flicker: 0.5 }),
      { book: RUNES, rate: 2.5, shape: 'ring', radius: 1.9, life: [1.5, 2.2], size: [0.1, 0.14], orbit: 0.5, rot: 0, color: c, gain: 2.5, fadeIn: 0.3, fadeOut: 0.5, min: 2 },
      light({ color: c, intensity: 14, range: 10, offset: [0, 1.0, 0], flicker: 0.1, flickerRate: 0.4, radius: 1 }),
    ] };
  },
  draw(e, fx) {
    const p = arr(e.pos), n = arr(e.dir), r = e.size, open = easeOut(e.env, 3), g = 1.5 * e.intensity;
    const c2 = e.o.color != null && e.o.color2 == null ? e.color : e.color2;
    card(fx, 'portal', p, n, r * 1.35, r * 1.35, mul(e.color, g), e.opacity * Math.min(1, e.env * 3), e.age, open, [e.seed % 10, 1, 1.2, 1], [...mul(c2, g * fx.light.emit), 0.92]);
    sprite(fx, 'halo', p, r * 2.6, e.color, e.env * 0.8, { gain: 0.2, hot: 0, bias: -0.5 });
    distort(fx, 'swirl', p, r * 1.6, 0.5 * e.env);
  },
};

R.runes = {
  loop: true, size: 2, set: 'magic', color: [0.2, 0.6, 1], fadeIn: 1, fadeOut: 0.6,
  build: e => ({ layers: [
    motes({ count: 0, rate: 20, shape: 'disc', radius: 2, life: [1.5, 3], size: [0.04, 0.01], rise: [0.3, 0.9], turb: 0.5, color: e.color, flicker: 0.4 }),
    { book: RUNES, rate: 3, shape: 'ring', radius: 1.8, life: [2, 3], size: 0.13, rise: [0.4, 0.7], rot: 0, color: e.color, gain: 2.5, fadeIn: 0.3 },
    light({ color: e.color, intensity: 5, range: 7, offset: [0, 1.2, 0], pulse: 0.3 }),
  ] }),
  draw(e, fx) {
    const p = add(arr(e.pos), arr(e.dir), 0.03), r = e.size * 1.15, flat = e.dir.y > 0.99;
    card(fx, 'runes', p, arr(e.dir), r, r, mul(e.color, 1.5 * e.intensity), e.opacity * e.fade, e.age, e.stopping ? 1 : e.env, [(e.seed % 100) / 100, 1, 1, 0], undefined, flat ? fx.decals : fx.quads);
    if (flat) axial(fx, 'column', p, add(p, [0, 1, 0], e.size * 1.2), e.size, mul(e.color, 0.12 * e.intensity), e.env, e.age, 1, [e.seed % 10, 0.5, 1, 0.2]);
  },
};

R.heal = {
  dur: 2, size: 1, set: 'magic', color: [0.35, 1, 0.45], color2: [1, 0.9, 0.5], tint: true, books: ['wisp'],
  build(e) {
    const c = e.color, c2 = e.o.color != null ? e.color2 : [1, 0.9, 0.5];
    return { layers: [
      { book: 'wisp', rate: 14, until: 1.2, shape: 'ring', radius: 0.6, life: [0.8, 1.2], size: [0.3, 0.5], rise: [1.2, 2], orbit: 3, gain: 0.9, fadeIn: 0.3 },
      { book: 'glint', rate: 25, until: 1.3, shape: 'disc', radius: 0.8, tall: 1.5, life: [0.5, 1], size: [0.12, 0.02], rise: [0.5, 1.2], rot: 0, color: c2, tint2: true, gain: 4 },
      motes({ count: 0, rate: 40, until: 1.2, shape: 'disc', radius: 0.8, life: [0.8, 1.4], size: [0.05, 0.01], rise: [1, 2.5], orbit: 2, color: c }),
      { type: 'wave', ground: true, r0: 0.2, r1: 1.4, life: 0.8, color: c, gain: 2 },
      light({ color: c, intensity: 6, range: 6, life: 2, attack: 0.3, curve: 1, offset: [0, 1.6, 0.6] }),
    ] };
  },
  start(e) { e.state.buf = new Float32Array(40 * 3); },
  draw(e, fx) {
    const u = e.age / e.dur, env = Math.sin(Math.PI * sat(u)), p = arr(e.pos), H = e.o.height ?? 2.2 * e.scale, P = e.state.buf;
    axial(fx, 'column', p, add(p, [0, 1, 0], H * 1.3), e.size, mul(e.color, 0.4 * e.intensity), env, e.age, 1, [e.seed % 10, 1.5, 0.9, 0.3]);
    for (let k = 0; k < 3; k++) {
      for (let i = 0; i < 40; i++) {
        const t = i / 39, h = sat(u * 1.6 - 0.5 + t * 0.5), a = h * 9 + k * 2.094, r = e.size * 0.7 * (1 - h * 0.4);
        P[i * 3] = p[0] + Math.cos(a) * r; P[i * 3 + 1] = p[1] + h * H; P[i * 3 + 2] = p[2] + Math.sin(a) * r;
      }
      fx.ribbons.strip(P, 40, { width: (i, t) => 0.22 * e.scale * Math.sin(Math.min(1, t * 1.1) * 2.6), alpha: (i, t) => t * env, color: e.color, gain: 1.8 * e.intensity, style: RSTYLE.energy, uScale: 1, seed: k });
    }
  },
};

R.frost_impact = {
  dur: 2.5, size: 2, set: 'magic', color: [0.35, 0.7, 1], books: ['smoke_puff', 'smoke_wisp', 'wisp'],
  build(e) {
    const c = e.color;
    return { layers: [
      glow({ size: [1.2, 2.2], life: 0.25, color: c, gain: 3, hot: 0.8, offset: [0, 0.6, 0] }),
      glow({ book: 'burst', size: [1.5, 2.4], life: 0.15, color: c, gain: 3, offset: [0, 0.6, 0] }),
      { type: 'wave', group: 'wave', ground: true, r0: 0.3, r1: 2.8, life: 0.45, color: c, gain: 1.8, width: 0.08, noise: 0.8, fill: 0.05 },
      { book: 'wisp', count: 6, tint: true, shape: 'ring', radius: 0.6, even: true, radial: true, offset: [0, 0.5, 0], speed: [3, 5], drag: 3.5, life: [0.5, 0.8], size: [0.5, 1.1], gain: 0.6, fadeIn: 0.1 },
      { book: 'shard', count: 36, offset: [0, 0.5, 0], speed: [3, 10], spread: 1.4, life: [0.4, 1.0], size: [0.07, 0.03], sizeVar: 0.6, gravity: 9.8, drag: 0.8, spin: [-10, 10], color: c, gain: 2, collide: 'bounce' },
      sparks({ count: 20, temp: 0, color: c, gain: 3, offset: [0, 0.5, 0], speed: [5, 12], spread: 1.4, life: [0.2, 0.4], drag: 3, gravity: 3 }),
      { type: 'debris', group: 'debris', mesh: 'splinter', count: 16, offset: [0, 0.5, 0], speed: [3, 8], spread: 1.3, size: [0.04, 0.09], color: [0.5, 0.7, 0.9], hot: 1, glow: true, cool: 0.8, life: [1.5, 2.5] },
      smoke({ book: 'smoke_wisp', count: 10, shape: 'ring', radius: 0.5, even: true, radial: true, offset: [0, 0.45, 0], speed: [3, 6], rise: [0, 1], drag: 3, life: [1.4, 2.4], size: [0.5, 1.3], color: [0.55, 0.7, 0.85], opacity: 0.25, tint: false, fadeIn: 0.1, soft: 0.3, bias: -0.5, erode: 0.4 }),
      smoke({ count: 4, radius: 0.4, offset: [0, 0.6, 0], speed: [1, 3], spread: 1, drag: 3, life: [1.0, 1.8], size: [0.4, 1.1], color: [0.6, 0.75, 0.9], opacity: 0.2, tint: false, fadeIn: 0.1, from: [0.4, 0.7], erode: 0.4, bias: -0.5 }),
      { book: 'glint', count: 24, radius: 1.8, shape: 'hemi', stagger: 0.9, life: [0.3, 0.8], size: [0.12, 0.02], rot: 0, color: c, gain: 4 },
      { type: 'mark', group: 'mark', kind: 'frost', ground: true, size: 4.5, grow: 0.3, life: 8 },
      light({ color: c, intensity: 30, range: 10, life: 0.8, offset: [0, 1.2, 0], smoke: 0.15 }),
    ] };
  },
  // ice spikes thrust out of the ground and sink back
  start(e) {
    const R = e.rand, S = e.scale, g = e.fx.groundFn(e.pos.x, e.pos.z); if (!(e.pos.y - g < 1.5 * S)) return;
    const n = Math.round(16 * Math.min(1, e.fx.q.density + 0.3));
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + R.sym(0.3), d = (i < 4 ? R.range(0, 0.4) : R.range(0.6, 1.7)) * S, h = (1.1 - d / S * 0.4) * R.range(0.6, 1.2) * S, w = h * R.range(0.5, 0.8);
      const tilt = 0.2 + d / S * 0.4;
      const ax = Math.cos(a) * Math.sin(tilt), ay = Math.cos(tilt), az = Math.sin(a) * Math.sin(tilt); // long axis of the splinter is z
      e.fx.debris.add({ x: e.pos.x + Math.cos(a) * d + ax * h * 0.3, y: g + ay * h * 0.3, z: e.pos.z + Math.sin(a) * d + az * h * 0.3, rx: Math.atan2(-ay, az), ry: Math.asin(ax), rz: R() * 3,
        sx: w * 1.5, sy: w * 1.5, sz: h * 0.45, r: 0.45, g: 0.65, b: 0.85, shape: 2, rest: true, age: -d / S * 0.08, life: R.range(1.8, 2.6), heat: 0.8, cool: 0.4, glow: e.color, owner: e, grow: 0.12 });
    }
  },
};

// ------------------------------------------------------------------ shields
R.force_field = {
  loop: true, size: 2, set: 'scifi', color: [0.2, 0.55, 1], fadeIn: 0.5, fadeOut: 0.4,
  start(e) {
    e.state.s = e.fx.shell(e.o.shape === 'dome' ? 'dome' : 'sphere', { family: 'shield', params: { color: e.color, cells: e.o.cells ?? 7, pattern: e.o.pattern || 'hex', hitScale: e.size * 0.55, intensity: 1.2 } });
    e.state.s.pos.copy(e.pos); e.state.s.scale.setScalar(e.size);
  },
  update(e) { const s = e.state.s; s.pos.copy(e.pos); s.scale.setScalar(e.size * (0.85 + 0.15 * easeOut(e.env))); s.set('opacity', e.env * e.opacity); s.set('intensity', 1.2 * e.intensity); s.hidden = e.hidden; },
  onSet(e, o) { if (o.color != null) e.state.s?.set('color', e.color); },
  onHit(e, p, k) { e.state.s?.hit(p, k * 1.5); e.child('shield_hit', { pos: p, center: e.pos.clone(), scale: e.size / 2.5, color: e.color, intensity: k, shell: false }); },
  dispose(e) { e.fx.dropShell(e.state.s); },
};

R.shield_hit = {
  dur: 0.8, size: 0.8, set: 'scifi', color: [0.25, 0.6, 1],
  build(e) {
    if (e.o.center && !e.o.dir && !e.o.normal) { e.dir.subVectors(e.pos, vec(e.o.center)).normalize(); e.rebase(); }
    const c = e.color;
    return { layers: [
      glow({ size: [0.35, 0.6], life: 0.2, color: c, gain: 3.5, hot: 0.8 }),
      glow({ book: 'flare', size: [1, 1.4], life: 0.15, color: c, gain: 2.5, rot: 0, min: 1 }),
      ...(e.o.shell === false || e.fx.backend ? [] : [{ type: 'wave', r0: 0.1, r1: 0.9, life: 0.45, color: c, gain: 1.5, width: 0.06, noise: 0.3, fill: 0.05 }]),
      sparks({ count: 18, temp: 0, color: c, gain: 4, hot: 0.8, speed: [2, 7], spread: 1.4, gravity: 0, drag: 4, life: [0.2, 0.5], size: [0.03, 0.015] }),
      light({ color: c, intensity: 15, range: 6, life: 0.3, offset: [0, 0.3, 0] }),
    ] };
  },
  start(e) {
    if (e.o.shell === false) return;
    // a patch of hex lattice around the hit
    const R0 = e.o.center ? e.pos.distanceTo(vec(e.o.center)) : 3 * e.scale;
    e.state.s = e.fx.shell('patch', { family: 'shield', params: { color: e.color, cells: 4 * R0 / e.scale, rim: 0, hitScale: 0.9 * e.scale, intensity: 1.5 * e.intensity, patch: true } });
    const s = e.state.s; s.pos.copy(e.pos).addScaledVector(e.dir, -R0); s.scale.setScalar(R0); s.quat.setFromUnitVectors(vec([0, 0, 1]), e.dir);
    s.hit(e.pos, 1.2);
  },
  update(e) { e.state.s?.set('opacity', sat((e.dur - e.age) / 0.3) * e.opacity); },
  dispose(e) { e.fx.dropShell(e.state.s); },
};

export default R;
