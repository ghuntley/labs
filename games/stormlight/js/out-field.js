// Shared groundwork for the outdoor builders: materials, the shape of the country, and strewing.
import * as THREE from './three.js';
import { fb, gn, vn, ss, clamp, lerp, col, tint, rng } from './out-kit.js';
import { landMat, upland, crag, Paint } from './out-land.js';
import { paneMat, emberMat, clothMat, scan, hideMat, moodU } from './out-mats.js';
import * as P from './out-props.js';
import { lib } from './models.js';

export const TAU = Math.PI * 2;
export const face = (x, z) => Math.atan2(-x, -z);
export const polar = (a, d) => [Math.cos(a) * d, Math.sin(a) * d];

/** Loads the surfaces most outdoor places share. */
export async function ready(O, rock = {}) {
  moodU(O); paneMat(O); emberMat(O);
  const [m] = await Promise.all([landMat({ solid: true, rtile: 7, slope: [2, 3], ...rock }), clothMat(O, 'flag', { amp: 0.22 }), clothMat(O, 'canvas', { amp: 0.06 }), clothMat(O, 'rag', { amp: 0.2, rag: true }),
    scan(O, 'crem', 'ground', { tile: 4, gain: 1.5, depth: 0.03, grow: 0.2, age: 0.6, cav: 0.4 }), hideMat(O, 'hide', { grain: 0.55, rough: 0.62 }), hideMat(O, 'vine', { tex: 'moss', grain: 0.3, rough: 0.6, sway: 0.03, sss: [0.5, 0.6, 0.25], through: 0.6, tile: 0.6 })]);
  O.mats.crag = m;
  // near-alike stuffs share one surface, and so one draw
  Object.assign(O.mats, { metal: lib.mats.iron, paper: lib.mats.plain });
}

/** Height of open country around a round arena. */
export function country(O, { flat = 4, rise = 40, amp = 10, f = 0.012, far = 260, mount = 220, mf = 0.0016, rough = 1, step = 0, shape } = {}) {
  const s = O.seed;
  return (x, z) => {
    const e = O.out(x, z), d = Math.hypot(x, z);
    let y = gn(x * 0.12 + s, z * 0.12) * 0.05;
    if (e > 0) {
      const k = ss(flat, flat + rise, e);
      let hill = k * amp * (0.55 + fb(x * f + s, z * f, 4) * 0.9) + ss(0, 8, e) * 0.25 * (fb(x * 0.08, z * 0.08 + s, 2) + 0.6) * rough;
      hill += ss(flat + rise * 0.5, 260, e) * amp * 1.6 * (0.4 + upland(x * 0.006, z * 0.006, s, 3));
      if (step) hill = lerp(hill, (Math.floor(hill / step) + ss(0.55, 0.9, (hill / step) % 1)) * step, 0.6 * ss(2, 8, hill));
      y += Math.max(hill, -2 * k);
    }
    if (mount && d > far) { const k = ss(far, far + 700, d); y += k * mount * (0.15 + upland(x * mf, z * mf, s + 3, 5) * 1.25) * (0.6 + 0.6 * (gn(x * 0.0007 + s, z * 0.0007) + 0.5)); }
    return shape ? shape(x, z, y, e, d) : y;
  };
}

export function paintFor(O, fn) { return new Paint(128, O.hi ? 256 : 160).fill(fn); }

/** Calls fn(x, z) at up to n random spots between two distances outside the arena. */
export function around(O, n, e0, e1, fn, { r = 0, tries = 6, bias = 1 } = {}) {
  const { R, L } = O; let done = 0;
  for (let i = 0; i < n; i++) for (let t = 0; t < tries; t++) {
    const a = R() * TAU, e = lerp(e0, e1, R() ** bias), x = Math.cos(a) * (L.hx + e), z = Math.sin(a) * (L.hz + e);
    if (r && !O.claim(x, z, r)) continue; if (fn(x, z, a, i) === false) { if (r) O.taken.pop(); continue; } done++; break;
  }
  return done;
}
/** Spots gathered around a few centres. */
export function clusters(O, n, per, spread, pick, fn) {
  for (let i = 0; i < n; i++) { const c = pick(i); if (!c) continue; const m = Math.max(1, Math.round(per * O.R.range(0.5, 1.5))); for (let k = 0; k < m; k++) { const a = O.R() * TAU, d = spread * Math.sqrt(-Math.log(1 - O.R() * 0.95)) * 0.7; fn(c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d, d / spread, i); } }
}
export const anywhere = (O, r0, r1) => () => polar(O.R() * TAU, Math.sqrt(lerp(r0 * r0, r1 * r1, O.R())));

/** Strews one family of instanced shapes. */
export function strew(O, fam, T, nv, x, z, s, o = {}) {
  const k = Math.floor(O.R() * nv), y = (o.y ?? O.h(x, z)) - (o.sink ?? 0.1) * s;
  O.put(fam + k + (o.tag || ''), T(k), x, y, z, o.ry ?? O.R() * TAU, s, o.c, { shadow: o.shadow, sy: o.sy, tilt: o.tilt, merge: o.merge, keep: o.keep });
}
export const grey = (R, a = 0.8, b = 1.1) => { const v = R.range(a, b); return [v, v * R.range(0.97, 1.02), v * R.range(0.95, 1.02)]; };

/** Pebbles, flat stones and chips over the ground. */
export function gravel(O, { n = 600, r = 45, slabs = 0.15, c, mask, big = 1 } = {}) {
  const { R } = O;
  clusters(O, Math.round((n * O.k) / 8), 8, 2.5, anywhere(O, 0, r), (x, z, d) => {
    if (mask && R() > mask(x, z)) return;
    const slab = R() < slabs, s = (slab ? R.range(0.2, 0.5) : R.range(0.05, 0.16) * (R() < 0.1 ? 1.8 : 1)) * big, inside = O.out(x, z) < 0;
    const cc = c ? tint(c, R.range(0.75, 1.15)) : grey(R);
    if (slab) strew(O, 'slab', P.slabT, 3, x, z, s, { c: cc, sink: 0.06, sy: inside ? 0.7 : 1, tilt: [R.range(-0.12, 0.12), R.range(-0.12, 0.12)] });
    else strew(O, s > 0.2 ? 'stone' : 'chip', s > 0.2 ? P.stoneT : P.chipT, 3, x, z, s, { c: cc, sink: 0.15 });
  });
}
/** Colonies of rockbuds. */
export function buds(O, { n = 30, per = 6, r0 = 6, r1 = 60, s = 1, mask, vines = true, inner = 0.55, pick } = {}) {
  const { R } = O;
  clusters(O, Math.round(n * Math.max(0.5, O.k)), per * Math.min(1, O.k + 0.2), 2.6, pick || anywhere(O, r0, r1), (x, z, d) => {
    if ((mask && R() > mask(x, z)) || !O.open(x, z, 0.2)) return;
    const e = O.out(x, z), far = Math.hypot(x, z) > 55 || !O.hi, k = (e < 0 ? inner : 1) * s * R.range(0.6, 1.25) * (1.15 - d * 0.4);
    strew(O, `bud${vines}${far}`, q => P.budT(q, vines, far), 4, x, z, k, { c: grey(R, 0.85, 1.1), sink: 0.05, sy: e < 0 ? 0.75 : 1, keep: true });
  });
}
/** Replaces the layout's boulders with fractured rock of the same footing. */
export function boulders(O, c) {
  for (const s of O.take('boulder', 'boulder2')) {
    const long = s.model === 'boulder2', k = Math.floor(O.R() * 3);
    O.g.at(s.x, O.h(s.x, s.z) - 0.15, s.z, s.ry, long ? 1.05 : 1.1).stamp(long ? P.longRockT(k) : P.rockT(k), c || grey(O.R, 0.9, 1.05));
    O.foot(s.x, s.z, long ? 2.3 : 1.5, 1.3, s.ry, 0.6, true);
    for (let i = 0; i < 8 * O.k; i++) { const a = O.R() * TAU, d = s.r + O.R.range(0, 1.2); strew(O, 'stone', P.stoneT, 3, s.x + Math.cos(a) * d, s.z + Math.sin(a) * d, O.R.range(0.1, 0.3), { c: c || grey(O.R) }); }
  }
  O.g.at(0, 0, 0);
}
/** Draws the layout's loose stones as our own. */
export function looseStones(O, c) {
  O.take('rocks', 'rock');
  for (const d of O.decor('rocks', 'rock')) for (let i = 0; i < (d.model === 'rock' ? 1 : 5); i++) strew(O, 'stone', P.stoneT, 4, d.x + O.R.range(-0.7, 0.7) * (i ? 1 : 0), d.z + O.R.range(-0.7, 0.7) * (i ? 1 : 0), (i ? O.R.range(0.12, 0.25) : 0.38) * d.s, { c: c || grey(O.R), sy: 0.8 });
}
/** Groups of rock towers standing out in the country. */
export function stacks(O, n, e0, e1, { h = [10, 30], r = [3, 7], skip, top = [0.3, 0.7], c, lean = 0.1, ...rest } = {}) {
  const { R } = O;
  around(O, n, e0, e1, (x, z) => {
    if (skip?.(x, z)) return false;
    const H = R.range(...h), rr = R.range(...r), m = R.int(1, 3), farK = Math.hypot(x, z) > 120;
    for (let i = 0; i < m; i++) {
      const a = R() * TAU, d = i ? rr * 1.3 : 0, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, k = i ? R.range(0.4, 0.7) : 1;
      const g = O.at(px, pz, R() * TAU, 1, -1);
      crag(g, { r: rr * k, h: H * k, seed: R.int(1, 999), top: R.range(...top), lean: [R.range(-lean, lean), R.range(-lean, lean)], sx: R.range(0.8, 1.5), beds: R.range(1.8, 3.5), c: c || grey(R, 0.85, 1.05), sink: 4, seg: farK || !O.hi ? 14 : 24, rings: farK || !O.hi ? 12 : 22, ...rest });
    }
    O.taken.push([x, z, rr * 1.5]);
  });
  O.g.at(0, 0, 0);
}
/** Mid-sized rocks gathered outside the arena. */
export function outcrops(O, n, e0, e1, { s = [0.8, 2.5], c, skip } = {}) {
  const { R } = O;
  around(O, Math.round(n * Math.max(0.6, O.k)), e0, e1, (x, z) => {
    if (skip?.(x, z) || !O.free(x, z, 1)) return false;
    const k = R.range(...s), near = Math.hypot(x, z) < 60;
    strew(O, near ? 'lrock' : 'stoneB', near ? P.longRockT : q => P.stoneT(q + 4), 3, x, z, near ? k * 0.7 : k * 1.6, { c: c || grey(R), sink: 0.2, shadow: near, tag: near ? 'n' : 'f' });
    if (near) { O.foot(x, z, k, k, 0, 0.5, true); for (let i = 0; i < 4; i++) strew(O, 'stone', P.stoneT, 3, x + R.range(-2, 2) * k, z + R.range(-2, 2) * k, R.range(0.2, 0.5) * k, { c: c || grey(R) }); }
  });
}
export { col, tint, rng, clamp, vn, ss, fb, THREE };

/** Returns a function that stands a living creature in the scene, idling where it is put. */
export async function beasts(O, name = 'chull') {
  const { loadBeast, Beast } = await import('./beasts.js'), { lib } = await import('./models.js'), B = await loadBeast(name);
  return (x, z, ry, s = 1) => {
    const y = O.h(x, z);
    if (!B) { O.B.add(name, x, y - 0.05, z, ry, s); return; }
    const b = new Beast(B, s), root = new THREE.Group(); root.position.set(x, y, z); root.rotation.y = ry; root.add(b.group); O.W.add(root); root.updateMatrixWorld(true);
    b.mesh.userData.shared = true; b.mesh.userData.noBake = true;
    let t = O.R() * 20, last = lib.time.value;
    for (let i = 0; i < 4; i++) b.update(0.05, (t += 0.05), 0, 0, false, root);
    b.mesh.onBeforeRender = () => { const now = lib.time.value, dt = now - last; if (dt > 0.03 || dt < 0) { last = now; if (dt > 0) b.update(Math.min(dt, 0.1), (t += Math.min(dt, 0.1)), 0, 0, false, root); } };
    // the geometry is shared with every other creature of its kind and outlives this world
    O.W.root.addEventListener('removed', () => b.dispose());
  };
}
