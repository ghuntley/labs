// Layer types other than sprites.
import { SHAPES } from './batches.js';
import { card, billboard, axial, distort, arr, add, mul } from './draw.js';
import { RSTYLE } from './batches.js';
import { makeBolt, drawBolt, beamEnds, trailStep, trailSmooth, streaks, streaksStep, streaksDraw } from './behave.js';
import { easeOut, sat } from './util.js';
import { TUNE } from './tuning.js';

const where = (e, L, s) => {
  if (s?.from) return [s.from.x, s.from.y, s.from.z];
  const o = L.offset || [0, 0, 0]; return L.world ? add(arr(e.pos), o, e.scale) : e.at(o[0], o[1], o[2]);
};
const col = (e, L, d = [1, 1, 1]) => (e.tinted && e.color && L.tint !== false ? e.color : L.color || e.color || d);
const V3 = a => ({ x: a[0], y: a[1], z: a[2] });
const drawer = (e, f) => (e.draws ||= []).push(f);

export const LAYERS = {
  light(fx, e, L, s) {
    const S = e.scale, c = col(e, L, [1, 0.6, 0.3]), I = (L.intensity ?? 20) * S ** 1.6, range = (L.range ?? 8) * S ** 0.8;
    const o = { prio: L.prio ?? 1, attack: L.attack, curve: L.curve, smoke: L.smoke, radius: (L.radius ?? 0.3) * S, pos: V3(where(e, { offset: [0, 0.5, 0], ...L }, s)) };
    if (e.loop && L.life == null) { const l = e.addLight(c, I, e.o.range ?? range, Infinity, o); if (l) { l.layer = L; if (L.self === false) e.selfLight = l; } }
    else e.addLight(c, I, range, (L.life ?? 0.3) * e.stretchT, o);
  },

  debris(fx, e, L, s) {
    if (!e.k('debris')) return;
    const R = e.rand, S = e.scale, n = R.count(R.val(L.count, 8) * (s.k ?? 1) * Math.min(1.3, fx.q.density + 0.2));
    const o = where(e, L, s), shape = Math.max(0, SHAPES.indexOf(L.mesh || 'rock'));
    for (let i = 0; i < n; i++) {
      const d = R.cone(e.dir.x, e.dir.y, e.dir.z, L.spread ?? 1.2), sp = R.val(L.speed, 6) * Math.sqrt(S) * (L.speedScale ? S : 1);
      const sz = R.val(L.size, [0.04, 0.12]) * S * (R() < 0.15 ? 1.6 : 1), c = L.colors ? R.pick(L.colors) : L.color || [0.25, 0.23, 0.2], j = 1 + R.sym(0.25);
      const st = L.stretchBy || [1, 1, 1], r0 = (L.radius || 0) * S * R();
      const spin = L.spin ?? 12;
      const piece = fx.debris.add({ x: o[0] + d[0] * r0, y: o[1] + Math.abs(d[1]) * r0 * 0.5, z: o[2] + d[2] * r0, vx: d[0] * sp, vy: d[1] * sp + (L.rise || 0), vz: d[2] * sp,
        rx: R() * 6, ry: R() * 6, rz: R() * 6, wx: R.sym(spin), wy: R.sym(spin), wz: R.sym(spin),
        sx: sz * st[0] * R.range(0.7, 1.3), sy: sz * st[1] * R.range(0.7, 1.3), sz: sz * st[2] * R.range(0.7, 1.3),
        r: c[0] * j, g: c[1] * j, b: c[2] * j, shape, life: R.val(L.life, [4, 7]), heat: R() < (L.hot ?? 0) ? R.range(0.6, 1) : 0, cool: L.cool ?? 0.5,
        bounce: L.bounce ?? 0.3, grav: L.gravity ?? TUNE.gravityMps2, drag: L.drag ?? 0.15, owner: e, age: -(L.stagger ? R() * L.stagger : 0), glow: L.glow ? col(e, L) : null });
      if (piece && L.trail && (L.trailAll || piece.heat > 0 || R() < (L.trailChance ?? 0))) {
        const T = L.trail, stop = R.range(0.5, 1.4);
        piece.trail = { rate: (T.rate || 20) * Math.min(1, fx.q.density + 0.2), fn: p => { if (p.age > stop || !e.alive) { p.trail = null; return; } e.spawn(T, 0, 1, 1, p); } };
      }
    }
  },

  mark(fx, e, L, s) {
    if (!e.k('mark')) return;
    const p = where(e, L, s); let n = arr(e.o.normal ? e.normal : e.dir);
    if (L.ground) { const g = fx.groundFn(p[0], p[2]); if (!(p[1] - g < (L.reach ?? 2) * e.scale)) return; p[1] = g; n = [0, 1, 0]; }
    fx.mark(L.kind || 'scorch', { pos: p, normal: n, size: e.rand.val(L.size, 1) * e.scale, heat: L.heat || 0, cool: L.cool, hot: L.hot || (L.tintHot && e.color ? mul(e.color, 3) : null),
      color: L.color, opacity: L.opacity, life: L.life, grow: L.grow, _light: e.light, rot: e.rand() * 6.283 });
  },

  spawn(fx, e, L, s) {
    const n = e.rand.count(e.rand.val(L.count, 1));
    for (let i = 0; i < n; i++) {
      const p = where(e, L, s);
      if (L.radius) { const a = e.rand() * 6.283, r = L.radius * e.scale * Math.sqrt(e.rand()); p[0] += Math.cos(a) * r; p[2] += Math.sin(a) * r; }
      e.child(L.name, { pos: p, scale: e.scale * e.rand.val(L.scale, 1), delay: L.stagger ? e.rand() * L.stagger : 0, ...(L.inheritDir ? { dir: arr(e.dir) } : {}), ...(e.o.color != null && L.tint !== false ? { color: e.o.color } : {}), ...L.opts });
    }
  },

  screen(fx, e, L) {
    if (!e.k('screen')) return;
    let k = (L.amount ?? 0.5) * e.k('screen');
    if (L.reach) k *= sat(1 - e.pos.distanceTo(fx.camPos) / (L.reach * e.scale));
    if (k > 0.01) fx.screen(L.kind || 'exposure', k, { dur: L.life ?? 0.4, color: L.color, pos: e.pos, radius: L.radius && L.radius * e.scale });
  },

  // Expanding ring or shock front.
  wave(fx, e, L, s) {
    if (!e.k('wave')) return;
    const t0 = e.age, life = (L.life ?? 0.6) * e.stretchT, p = where(e, L, s), c = col(e, L), S = e.scale, seed = e.rand() * 10;
    const r0 = (L.r0 ?? 0.2) * S, r1 = (L.r1 ?? 4) * S;
    let n = L.ground ? [0, 1, 0] : L.facing ? null : arr(e.dir);
    if (L.ground) { const g = fx.groundFn(p[0], p[2]); if (Number.isFinite(g) && p[1] - g < 3 * S) p[1] = g + 0.05; else if (L.onlyGround) return; }
    drawer(e, () => {
      const u = (e.age - t0) / life; if (u >= 1 || u < 0) return;
      const r = (r0 + (r1 - r0) * easeOut(u, L.ease ?? 3)) * 1.11, a = (1 - u) ** (L.fadePow ?? 1.5) * (L.opacity ?? 1) * e.opacity;
      const cc = mul(c, (L.gain ?? 2) * e.intensity), w = (L.width ?? 0.12);
      if (L.glow !== false) {
        if (n) card(fx, 'ring', p, n, r, r, cc, a, u, w, [seed, L.noise ?? 0.5, L.fill ?? 0.2, 0], undefined, L.ground ? fx.decals : fx.quads);
        else billboard(fx, 'ring', p, r, cc, a, u, w, [seed, L.noise ?? 0.5, L.fill ?? 0.2, 0]);
      }
      if (L.distort) distort(fx, 'wave', p, r * 1.1, L.distort * (1 - u) * TUNE.distortGain, w, [seed]);
    });
  },

  // Heat haze or a lens, for the life of the effect or `life` seconds.
  distort(fx, e, L) {
    if (!fx.distorts.max) return;
    const t0 = e.age, seed = e.rand() * 10, life = L.life ? L.life * e.stretchT : Infinity;
    drawer(e, () => {
      const t = e.age - t0; if (t > life) return;
      const k = (life < Infinity ? Math.sin(Math.PI * t / life) : e.env) * (L.strength ?? 1) * TUNE.distortGain;
      distort(fx, L.kind || 'haze', where(e, L), (L.size ?? 1) * e.scale, k, L.aspect ?? 1, [seed, L.speed ?? 1, L.freq ?? 1, 0]);
    });
  },

  call(fx, e, L, s) { L.fn(e, fx, s); },
};

// ------------------------------------------------------------------ data-driven forms of the behaviours
Object.assign(LAYERS, {
  // { type:'streaks', count, speed, spread, life, width, grow, linger, color, glow }
  streaks(fx, e, L, s) {
    if (!e.state.streaks) { (e.ups ||= []).push(d => streaksStep(e, d)); drawer(e, () => streaksDraw(e, fx)); }
    streaks(e, { ...L, count: (L.count ?? 8) * (s.k ?? 1), from: where(e, L, s), glow: L.glow && e.tinted && e.color && L.tint !== false ? e.color : L.glow });
  },
  // { type:'bolt', from, to, width, life, color, gain, jag, branches, flicker }
  bolt(fx, e, L) {
    const t0 = e.age, life = L.life ? L.life * e.stretchT : e.loop ? Infinity : 0.4, seed = e.rand.int(1e6); let cache = null, key = -1;
    drawer(e, () => {
      const t = e.age - t0; if (t > life) return;
      const [a0, b0] = beamEnds(e, 3), a = L.from ? e.at(...L.from) : a0, b = L.to ? e.at(...L.to) : b0;
      const k = Math.floor(t * (L.flicker ?? 15));
      if (k !== key) { key = k; cache = makeBolt(seed + k, a, b, { depth: L.depth ?? 5, jag: L.jag ?? 0.15, branches: L.branches ?? 2 }); }
      const env = life < Infinity ? 1 - t / life : e.env;
      drawBolt(fx, cache, { width: (L.width ?? 0.3) * e.scale, color: col(e, L, [0.5, 0.65, 1]), gain: (L.gain ?? 3) * e.intensity, alpha: env * e.opacity });
    });
  },
  // { type:'beam', width, color, gain, style, life }
  beam(fx, e, L) {
    const t0 = e.age, life = L.life ? L.life * e.stretchT : e.loop ? Infinity : e.dur, seed = e.rand() * 10;
    drawer(e, () => {
      const t = e.age - t0; if (t > life) return;
      const [a, b] = beamEnds(e), env = life < Infinity ? 1 - (t / life) ** 2 : e.env;
      fx.ribbons.seg(...a, ...b, { width: (e.o.width ?? (L.width ?? 0.2) * e.scale) * (0.3 + 0.7 * env), color: col(e, L), gain: (L.gain ?? 3) * e.intensity, alpha: env, style: RSTYLE[L.style || 'beam'], seed, uScale: 1 });
    });
  },
  // { type:'ribbon', width, life, color, gain, style } trails the effect's position
  ribbon(fx, e, L) {
    const life = L.life ?? 0.5, seed = e.rand() * 10;
    (e.ups ||= []).push(() => trailStep(e, () => where(e, L), life));
    drawer(e, () => {
      const T = e.state.trail; if (!T || T.length < 2) return;
      const { P, ts, n } = trailSmooth(T, 0, 2), w = (L.width ?? 0.1) * e.scale;
      fx.ribbons.strip(P, n, { width: i => w * (1 - sat((e.age - ts[i]) / life)), alpha: i => (1 - sat((e.age - ts[i]) / life)) * e.opacity, color: col(e, L), gain: (L.gain ?? 2) * e.intensity, style: RSTYLE[L.style || 'glow'], seed, uScale: 1 });
    });
  },
  // { type:'shape', kind:'orb'|'runes'|'portal'|'column'|'flare'|'ring', size, color, gain, face:'camera'|'flat'|'ground', life, q, r }
  shape(fx, e, L) {
    const t0 = e.age, life = L.life ? L.life * e.stretchT : e.loop ? Infinity : e.dur, seed = e.rand() * 10;
    drawer(e, () => {
      const t = e.age - t0; if (t > life) return;
      const u = life < Infinity ? t / life : 0, env = life < Infinity ? Math.min(1, u * 8) * (1 - u * u) : e.env;
      const p = where(e, L), s = (L.size ?? 1) * e.scale, c = mul(col(e, L), (L.gain ?? 2) * e.intensity), k = L.kind || 'orb';
      const p0 = k === 'ring' || k === 'ripple' ? u : k === 'flare' ? 1 : t, p1 = L.p1 ?? (k === 'runes' || k === 'portal' ? env : k === 'orb' ? 1 : 0.1);
      const q = L.q || { orb: [seed, 0.6, 0.3], runes: [seed, 1, 1], portal: [seed, 1, 1, 1], column: [seed, 1, 0.7, 0.3], ring: [seed, 0.5, 0.2] }[k] || [seed];
      const r = L.r || [...mul(e.color2 || col(e, L), (L.gain ?? 2) * e.intensity), 0.9];
      if (k === 'column' || k === 'plume') axial(fx, k, p, add(p, arr(e.dir), (L.length ?? 4) * e.scale), s, c, env, p0, p1, q, r);
      else if (L.face === 'ground') card(fx, k, p, [0, 1, 0], s, s, c, env, p0, p1, q, r, fx.decals);
      else if (L.face === 'flat') card(fx, k, p, arr(e.dir), s, s, c, env, p0, p1, q, r);
      else billboard(fx, k, p, s, c, env, p0, p1, q, r);
    });
  },
});
