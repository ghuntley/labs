// Pieces shared between sets.
import * as THREE from '../gfx/three.js';
import { tree, pine, deadTree, bush, tuft, fern, rock, terrain, fbm2, palm, broadleaf } from '../gfx/nature.js';
import { Walker, Spider, Spire, heave, heron } from './beasts.js';
import { Fleet, model } from '../gfx/models.js';
import { smooth, rng } from '../util.js';

export { THREE, tree, pine, deadTree, bush, tuft, fern, rock, terrain, fbm2, palm, broadleaf, Walker, Spider, Spire, heave, heron, Fleet, model, smooth, rng };
export const PI = Math.PI, N = PI, S_ = 0, E = PI / 2, W = -PI / 2;
export const face = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);

// Put a creature in the set.
export function beast(S, make, x, y, z, a = 0, o = {}) {
  const layer = S.cur, h = { x, y, z, a, v: o.v ?? 0.25, ...o };
  if (o.id) S.things[o.id] = h;
  S.need.add('beasts');
  S.after(() => {
    const b = h.b = make(); h.obj = b.root; b.root.position.set(x, y, z); b.root.rotation.y = a;
    (layer ? S.layers[layer].group : S.group).add(b.root);
    if (o.look) b.lookT = b.look = o.look;
    S.ticks.push((dt, t, cam, fx, g) => { if (!b.root.parent.visible) return; o.tick?.(h, dt, t, g, fx); b.update(dt, h.v); });
  });
  return h;
}
// Creatures in a reveal layer rise out of nothing.
export const rise = (depth = 60) => ({ anim: (v, g) => { g.position.y = -(1 - v * v * (3 - 2 * v)) * depth; }, rate: 0.5 });

export function woods(S, n, x0, z0, x1, z1, { avoid, kind = 'mixed', s = 1, ground = () => 0, tint, solid = true, seed = 3, far = 60, cx = 0, cz = 0 } = {}) {
  const R = rng(seed), k = S.k, m = Math.round(n * (S.dry ? 1 : Math.max(0.6, S.dens)));
  for (let i = 0; i < n; i++) {
    const x = R.range(x0, x1), z = R.range(z0, z1), sc = s * R.range(0.8, 1.3), pick = R();
    if (avoid?.(x, z)) continue;
    const near = S.L.zoneAt(x, z, 1);
    if (near && solid) S.solid(x, z, 0.6 * sc, 0.6 * sc);
    if (S.dry || (i >= m && !near)) continue;
    const y = ground(x, z), d = Math.hypot(x - cx, z - cz);
    k.far = d > far;
    const kd = kind === 'mixed' ? (pick < 0.55 ? 'pine' : 'tree') : kind;
    if (kd === 'pine') pine(k, R, x, z, sc, y, tint);
    else if (kd === 'dead') deadTree(k, R, x, z, sc, y);
    else if (kd === 'palm') palm(k, R, x, z, sc, y);
    else { const lo = k.lo; if (k.far) k.lo = true; tree(k, R, x, z, sc * 1.3, y, tint); k.lo = lo; }
    k.far = false;
  }
}
export function undergrowth(S, n, x0, z0, x1, z1, { avoid, ground = () => 0, kinds = ['tuft', 'fern', 'bush'], tint, seed = 9, s = 1 } = {}) {
  if (S.dry) return;
  const R = rng(seed), k = S.k;
  for (let i = 0; i < n * S.dens; i++) {
    const x = R.range(x0, x1), z = R.range(z0, z1), kd = R.pick(kinds), sc = s * R.range(0.7, 1.4);
    if (avoid?.(x, z)) continue;
    const y = ground(x, z);
    if (kd === 'tuft') tuft(k, R, x, z, sc, y, tint); else if (kd === 'fern') fern(k, R, x, z, sc, y, tint); else if (kd === 'broad') broadleaf(k, R, x, z, sc, y);
    else if (kd === 'rock') rock(k, R, x, y, z, sc * 0.5); else bush(k, R, x, z, sc, y, tint);
  }
}
// Flat play area with hills rising around it.
export const basin = (r0, r1, amp, f = 0.01, cx = 0, cz = 0) => (x, z) => { const d = Math.hypot(x - cx, z - cz); return smooth(r0, r1, d) * amp * (0.3 + fbm2(x * f, z * f)); };

// A strip of road or path following the ground.
export function ribbon(S, mat, c, pts, w, ground = () => 0, lift = 0.03) {
  if (S.dry) return;
  const k = S.k, curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1]))), len = curve.getLength(), n = Math.ceil(len / 3);
  const was = k.ground; k.ground = true;
  const b = k.begin(mat, pts[0][0], pts[0][1], c), base = b.k;
  for (let i = 0; i <= n; i++) {
    const p = curve.getPointAt(i / n), t = curve.getTangentAt(i / n);
    for (const s of [-1, 1]) { const x = p.x - t.z * w / 2 * s, z = p.z + t.x * w / 2 * s; k.vert(b, x, ground(x, z) + lift, z, 0, 1, 0, (s + 1) / 2 * w / 4, i * 3 / 4, k._c); }
    if (i) { const q = base + i * 2; b.i.push(q - 2, q - 1, q, q - 1, q + 1, q); }
  }
  k.ground = was;
}

export function house(S, x, z, a, { w = 10, d = 8, h = 3.2, wall = 'siding', wc = 0xd8d0c0, roof = 0x777777, lit = 0, two = false, y = 0, door = 0x5a2a20, solid = true, porch = false } = {}) {
  const k = S.k, H = two ? 5.8 : h, R = rng(Math.round(x * 13 + z * 7) + 1000);
  if (solid) S.solid(x, z, w, d, a);
  if (S.dry) return;
  k.at(x, y, z, a, () => {
    k.box(wall, wc, 0, -0.5, 0, w, H + 0.5, d, { skip: 'bt' });
    k.gable('roof', roof, 0, H, 0, w, 2.6, d, wall, wc, 0.45);
    k.box('brick', 0xaaaaaa, w * 0.3, H, -1, 0.8, 3.2, 0.8);
    if (!k.lo) {
      const D = rng(Math.round(x * 31 + z * 17) + 77);
      k.box('concrete', 0x999999, w * 0.3, H + 3.2, -1, 0.95, 0.12, 0.95, { skip: '' });
      for (const s of [-0.18, 0.18]) k.cyl('matte', 0x8a4a30, w * 0.3 + s, H + 3.32, -1, 0.11, 0.4, { r2: 0.09 });
      k.box('concrete', 0x777770, 0, -0.5, 0, w + 0.08, 0.85, d + 0.08, { skip: 'b' }); // plinth
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('satin', 0xcfcac0, sx * w / 2, 0.35, sz * d / 2, 0.14, H - 0.35, 0.14);
      for (const sx of [-1, 1]) k.rod('satin', 0x3a3a3a, [sx * (w / 2 - 0.3), 0, d / 2 + 0.08], [sx * (w / 2 - 0.3), H, d / 2 + 0.08], 0.045, 6);
      for (const sz of [-1, 1]) k.rod('satin', 0x3a3a3a, [-w / 2 - 0.45, H - 0.12, sz * (d / 2 + 0.52)], [w / 2 + 0.45, H - 0.12, sz * (d / 2 + 0.52)], 0.07, 6);
      if (!porch) {
        k.box('roof', roof, 0, 2.45, d / 2 + 0.4, 1.9, 0.1, 0.8, { skip: '' }); // door canopy
        if (two) k.box('satin', 0xcfcac0, 0, 3.05, 0, w + 0.1, 0.12, d + 0.1, { skip: '' });
      }
      if (D() < 0.5) { const ax = -w * 0.25; k.rod('metal', 0x777777, [ax, H + 2, 0.3], [ax, H + 4.2, 0.3], 0.025, 4); for (let i = 0; i < 4; i++) k.rod('metal', 0x777777, [ax - 0.5 + i * 0.08, H + 3.4 + i * 0.22, 0.3], [ax + 0.5 - i * 0.08, H + 3.4 + i * 0.22, 0.3], 0.012, 3); }
    }
    const win = (wx, wy, wz, r) => k.at(wx, wy, wz, r, () => {
      k.box('satin', 0xe8e8e0, 0, -0.08, 0, 1.4, 1.6, 0.1, { skip: '' });
      const on = R() < lit; k.panel(on ? 1.6 : 'glass', on ? 0xffc880 : 0x506070, 0, 0, 0.06, 1.2, 1.44);
      k.box('satin', 0xe8e8e0, 0, 0, 0.07, 0.05, 1.44, 0.03); k.box('satin', 0xe8e8e0, 0, 0.7, 0.07, 1.2, 0.05, 0.03);
      k.box('satin', 0xcccccc, 0, -0.14, 0.08, 1.55, 0.07, 0.2, { skip: '' });
      if (!k.lo) { if (!porch) k.box('satin', 0xcccccc, 0, 1.52, 0.05, 1.6, 0.12, 0.16, { skip: '' }); for (const s of [-1, 1]) k.box('satin', 0xe0e0d8, s * 0.65, 0, 0.07, 0.08, 1.44, 0.06, { skip: 'k' }); }
    });
    for (const wx of [-w * 0.3, w * 0.3]) { win(wx, 1, d / 2, 0); win(wx, 1, -d / 2, PI); if (two) { win(wx, 3.7, d / 2, 0); win(wx, 3.7, -d / 2, PI); } }
    win(w / 2, 1, 0, PI / 2); win(-w / 2, 1, 0, -PI / 2);
    k.box('satin', 0xe8e8e0, 0, 0, d / 2, 1.25, 2.3, 0.1); k.box('satin', door, 0, 0, d / 2 + 0.03, 1.0, 2.15, 0.1);
    k.box('concrete', 0xaaaaaa, 0, -0.3, d / 2 + 0.6, 2.2, 0.45, 1.2);
    if (porch) { k.box('planks', 0xbbbbbb, 0, -0.3, d / 2 + 1.2, w, 0.5, 2.4); k.box('roof', roof, 0, 2.8, d / 2 + 1.2, w + 0.4, 0.15, 2.8, { skip: '' }); for (const px of [-w / 2 + 0.2, -1.2, 1.2, w / 2 - 0.2]) k.box('satin', 0xdddddd, px, 0.2, d / 2 + 2.3, 0.14, 2.6, 0.14); }
    if (lit) k.box(4, 0xffc080, 0.9, 2.1, d / 2 + 0.12, 0.14, 0.22, 0.14);
  });
}
// Concrete office or industrial block.
export function block(S, x, z, w, d, h, { a = 0, style = 0, c = 0x9a9890, y = 0, solid = true, mat } = {}) {
  if (solid) S.solid(x, z, w, d, a);
  if (S.dry) return;
  const k = S.k;
  k.at(x, y, z, a, () => {
    k.box(mat || 'fac' + style, c, 0, 0, 0, w, h, d, { top: 'concrete', topC: 0x555555 });
    k.box('concrete', 0x888888, 0, h, 0, w + 0.3, 0.5, d + 0.3);
    k.box('concrete', 0x777777, 0, 0, 0, w + 0.2, 0.6, d + 0.2);
    if (h > 6) { k.box('steel', 0x888888, w * 0.2, h + 0.5, 0, 3, 1.8, 2.5); k.box('steel', 0x777777, -w * 0.25, h + 0.5, d * 0.2, 2, 1.2, 2); }
    if (!k.lo && h > 4 && S.L.scale === 1) {
      // plant on the roof and bands on the walls break the outline
      const D = rng(Math.round(x * 7 + z * 13 + h) + 99), top = h + 0.5;
      for (let i = 0, n = D.int(2, 5); i < n; i++) {
        const px = D.range(-w * 0.4, w * 0.4), pz = D.range(-d * 0.4, d * 0.4), q = D();
        if (q < 0.35) { const r = D.range(0.2, 0.5), t = D.range(1, 3); k.cyl('steel', 0x808080, px, top, pz, r, t); k.cyl('metal', 0x666666, px, top + t + 0.1, pz, r * 1.5, r, { r2: 0.05 }); }
        else if (q < 0.6) { k.box('concrete', 0x808080, px, top, pz, D.range(2, 4), D.range(0.6, 1.4), D.range(1.5, 3)); }
        else if (q < 0.8) { k.rod('metal', 0x666666, [px, top, pz], [px, top + D.range(4, 9), pz], 0.06, 5); }
        else { k.cyl('steel', 0x8a8478, px, top + 1.5, pz, 1.3, 2.4, { n: 14 }); k.cyl('steel', 0x6a665e, px, top + 3.9, pz, 1.4, 0.8, { r2: 0.1, n: 14 }); for (const [i2, j2] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.rod('metal', 0x444444, [px + i2, top, pz + j2], [px + i2 * 0.9, top + 1.6, pz + j2 * 0.9], 0.07, 4); }
      }
      if (!mat) for (let y = 3.6 * (style === 2 ? 0.89 : 1); y < h - 1; y += style === 2 ? 6.4 : 7.2) k.box('concrete', 0x8a8884, 0, y, 0, w + 0.24, 0.22, d + 0.24, { skip: '' });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('concrete', 0x84827e, sx * w / 2, 0.6, sz * d / 2, 0.4, h - 0.6, 0.4, { skip: 'bt' });
    }
  });
}
// Plant and openings on the face of an industrial block that looks toward the road.
export function works(S, x, z, d, h, a, seed, lit = 0.4) {
  if (S.dry) return;
  const R = rng(seed), k = S.k, n = Math.max(2, Math.round(d / 6)), bay = d / n;
  k.at(x, 0, z, a, () => {
    for (let i = 0; i <= n; i++) k.box('concrete', 0x6e6e6c, -d / 2 + i * bay, 0, 0.25, 0.7, h, 0.5, { skip: 'bk' });
    k.box('concrete', 0x777775, 0, 5.2, 0.2, d, 0.5, 0.4, { skip: 'k' });
    for (let i = 0; i < n; i++) {
      const u = -d / 2 + (i + 0.5) * bay, r = R();
      if (r < 0.4) { k.panel('corrugated', 0x5a6068, u, 0, 0.05, bay * 0.7, 4.4); k.box('satin', 0x333333, u, 4.4, 0.2, bay * 0.76, 0.5, 0.4, { skip: 'k' }); k.box(3, 0xffc890, u, 4.95, 0.3, 0.8, 0.15, 0.2, { skip: 'k' }); }
      else if (r < 0.65) { k.panel('satin', 0x3a4048, u - 1, 0, 0.05, 1.2, 2.3); k.box('concrete', 0x777777, u - 1, 2.6, 0.6, 2.2, 0.15, 1.2, { skip: 'k' }); k.box(2, 0x60ff90, u - 1, 2.35, 0.08, 0.5, 0.18, 0.06, { skip: 'k' }); }
      else { k.box('steel', 0x808488, u, 0, 0.7, bay * 0.6, 2.4, 1.3, { skip: 'bk' }); for (let j = 0; j < 4; j++) k.panel('matte', 0x1a1a1a, u, 0.5 + j * 0.4, 1.36, bay * 0.5, 0.2); }
      for (let y = 7; y < h - 2.5; y += 4.5) {
        const on = R() < lit; k.box('satin', 0x2a2c30, u, y - 0.1, 0.08, bay * 0.72, 1.5, 0.16, { skip: 'k' });
        k.panel(on ? 1.4 : 'glass', on ? R.pick([0xffd8a0, 0xc8e0ff, 0xffe8c8]) : 0x303840, u, y, 0.17, bay * 0.66, 1.3);
        for (const o of [-1, 0, 1]) k.panel('matte', 0x1c1c1e, u + o * bay * 0.17, y, 0.19, 0.1, 1.3);
      }
    }
    const px = -d / 2 + bay * (1 + R.int(0, n - 2)) + 0.9;
    k.rod('steel', 0x8a8a88, [px, 0, 0.7], [px, h + 1, 0.7], 0.35, 8); k.rod('rust', 0x8a6a5a, [px + 0.8, 0, 0.6], [px + 0.8, h * 0.7, 0.6], 0.22, 6);
    k.rod('steel', 0x7a7e80, [-d / 2, 6.2, 0.8], [d / 2, 6.2, 0.8], 0.25, 6);
    if (h > 14) { k.cyl('steel', 0x666666, d * 0.3, h, -4, 0.2, 12, { r2: 0.08 }); k.box(6, 0xff2010, d * 0.3, h + 12, -4, 0.5, 0.5, 0.5, { skip: '' }); }
  });
}
export function skyline(S, cx, cz, r0, r1, n, { y = 0, h0 = 15, h1 = 80, arc = [-PI, PI], seed = 5 } = {}) {
  if (S.dry) return; const R = rng(seed);
  for (let i = 0; i < n; i++) { const a = R.range(...arc), r = R.range(r0, r1), w = R.range(14, 34); const m = 'fac' + R.int(0, 2), c = R.pick([0x9a948a, 0x7a8088, 0xb0a898, 0x60666e, 0x8a7a6a]), h = R.range(h0, h1), d = w * R.range(0.7, 1.3), ry = R() * 0.3, X = cx + Math.sin(a) * r, Z = cz + Math.cos(a) * r;
    S.k.box(m, c, X, y, Z, w, h, d, { ry });
    if (S.k.lo) continue;
    const q = (i * 0.618) % 1; // setbacks, crowns and masts
    if (q < 0.4) S.k.box(m, c, X, y + h, Z, w * 0.6, h * 0.18, d * 0.6, { ry });
    else if (q < 0.6) { S.k.box('concrete', 0x555555, X, y + h, Z, w * 0.4, h * 0.08, d * 0.4, { ry, raw: true }); S.k.cyl('concrete', 0x555555, X, y + h, Z, w * 0.03, h * 0.35, { r2: 0.1, n: 5 }); }
    else if (q < 0.8) S.k.box('concrete', 0x666666, X, y + h, Z, w + 1.5, 1.5, d + 1.5, { ry, raw: true }); }
}
export function fenceRun(S, x0, z0, x1, z1, solid = true) {
  const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 4)), a = Math.atan2(-(z1 - z0), x1 - x0);
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; S.prop('fence', x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, a, undefined, { solid: false }); }
  if (solid) S.solid((x0 + x1) / 2, (z0 + z1) / 2, len, 0.3, a);
}
export function streetlamp(S, x, z, a, on = true, c = 0xffb070) {
  S.prop('lamp', x, z, a, undefined, { solid: false, glow: on ? 1.5 : 0 }); S.solid(x, z, 0.3, 0.3);
  if (on) S.light(x + Math.sin(a) * 1.5, 5.8, z + Math.cos(a) * 1.5, c, 13, 1.3, { p: 45 });
}
// Shaft of light.
export function shaft(S, a, b, w, c = 0xfff0d0, gain = 0.08) { S.tick((dt, t, cam, fx) => fx?.beam(a[0], a[1], a[2], b[0], b[1], b[2], w, c, gain, 2)); }
export function motes(S, x0, y0, z0, x1, y1, z1, c = 0xffe8c0, rate = 6, size = 0.012) {
  const R = rng(21);
  S.tick((dt, t, cam, fx) => { if (fx && R() < dt * rate * fx.k) fx.emit({ x: R.range(x0, x1), y: R.range(y0, y1), z: R.range(z0, z1), vx: R.range(-0.05, 0.05), vy: R.range(-0.03, 0.05), vz: R.range(-0.05, 0.05), life: 6, size, col: c, gain: 1.5, a: 0.6, fadeIn: 0.3 }); });
}
export function smoke(S, x, y, z, { size = 0.4, rate = 3, col = 0x888888, a = 0.25, life = 4, up = 0.8 } = {}) {
  const R = rng(8);
  S.tick((dt, t, cam, fx) => { if (fx && R() < dt * rate) fx.emit({ add: false, kind: 1, x, y, z, vx: R.range(-0.1, 0.3), vy: up, vz: R.range(-0.1, 0.1), life, size, grow: 4, col, a, fadeIn: 0.2 }); });
}
