// Moving and one-off pieces used across the act 1 sets.
import * as THREE from '../../vendor/three.js';
import { Builder, gearOutline, soften, arc } from './geo.js';
import { motion, flashK, wob } from './set.js';
import { T } from './tune.js';
import { C, PR } from './arch.js';
import { damp, clamp } from '../../core/util.js';

const make = (c, fn, parent = c.root, o) => { const b = new Builder(c, 5); fn(b); return b.build(parent, o); };

// A hooded bulb on a flex, swinging. thing.v adds a kick.
export const swingBulb = (len = 0.9, o = {}) => c => {
  const g = new THREE.Group(); c.root.add(g); g.userData.dynamic = true;
  const col = o.color || 0xd8f0d0;
  make(c, b => {
    b.use('rubber'); b.cyl(0, -len, 0, 0.007, len, { seg: 5, open: true });
    b.use('brass'); b.cyl(0, -len - 0.06, 0, 0.018, 0.07, { seg: 10 });
    if (o.hood !== false) {
      b.use('enamel', { color: o.hoodCol || 0x26382e }); b.lathe(0, -len - 0.1, 0, [[0.2, 0], [0.19, 0.012], [0.08, 0.06], [0.03, 0.085], [0.02, 0.1]], { seg: 24 });
      b.glow(col, 1.2); b.lathe(0, -len - 0.1, 0, [[0.02, 0.08], [0.08, 0.056], [0.195, 0.002]], { seg: 24 });
    }
    b.glow(col, 7); b.lathe(0, -len - 0.17, 0, [[0, 0], [0.025, 0.01], [0.036, 0.04], [0.03, 0.07], [0.015, 0.1], [0.014, 0.12]], { seg: 12 });
  }, g, { shadow: false });
  const i = o.i ?? 14;
  const l = c.R.light({ type: 'point', pos: [0, -len - 0.2, 0], color: col, intensity: i, range: o.range || 9, shadow: o.shadow ?? true, parent: g, priority: 2, flicker: o.flicker, cast: o.cast, near: 0.15 });
  let kick = 0, ph = 0;
  return {
    update(dt) {
      if (!c.game.frozen) ph += dt;
      kick = damp(kick, c.thing ? c.thing.v : 0, 1 / T.swingSettleSec * 6, dt);
      const a = (T.swingRad * (o.amp ?? 1) + kick * T.swingKickRad) * (0.35 + 0.65 * motion(c)), w = 6.2832 / T.swingPeriodSec;
      g.rotation.z = Math.sin(ph * w) * a; g.rotation.x = Math.cos(ph * w * 0.93) * a * 0.45;
    },
    dispose: () => l?.remove(),
  };
};

// A goldfish, swimming in place or flapping on the floor.
export const goldfish = (flop = false, o = {}) => c => {
  const g = new THREE.Group(), tail = new THREE.Group(); c.root.add(g);
  const s = o.s || 1.25;
  make(c, b => {
    b.use('wax', { color: 0xff6a10, emit: 0xff4a00, emitK: 0.35, rough: 0.25 });
    b.push(0, 0, 0, 0, 0, 0, [0.65, 1, 1]); b.turn(0, 0, 0, [[0.004, -0.045], [0.012, -0.025], [0.024, 0], [0.026, 0.015], [0.02, 0.033], [0.008, 0.045], [0, 0.047]], { seg: 12 }); b.pop();
    b.at(0, 0, 0, -Math.PI / 2, () => b.extrude([[-0.02, 0.012], [0.02, 0.02], [-0.005, 0.042], [-0.025, 0.034]], 0.002, 0, 0, -0.001));
    b.use('rubber'); for (const q of [-1, 1]) b.ball(q * 0.012, 0.006, 0.03, 0.004, { seg: 6 });
  }, g, { shadow: false });
  g.add(tail); tail.position.z = -0.042;
  make(c, b => { b.use('wax', { color: 0xff8a30, emit: 0xff5a10, emitK: 0.4, side: 'double' }); b.at(0, 0, 0, Math.PI / 2, () => b.extrude([[0, 0.004], [0.05, 0.03], [0.04, 0.008], [0.055, 0], [0.04, -0.008], [0.05, -0.03], [0, -0.004]], 0.001)); }, tail, { shadow: false });
  g.scale.setScalar(s);
  const rx = o.rx || 0.14, rz = o.rz || 0.4;
  return {
    update(dt, t) {
      if (flop) {
        const burst = Math.max(0, Math.sin(t * 1.7)) ** 2, f = Math.sin(t * T.fishFlopHz * 6.28);
        g.rotation.set(0, 0.6 + f * 0.3 * burst, 1.35 + f * 0.35 * burst); g.position.y = 0.018 + Math.abs(f) * T.fishHopM * burst; tail.rotation.y = f * 0.8;
      } else {
        const a = t * T.fishSwimRadPerSec;
        g.position.set(Math.cos(a) * rx, Math.sin(a * 1.7) * 0.02, Math.sin(a) * rz);
        g.rotation.y = Math.atan2(-Math.sin(a) * rx, Math.cos(a) * rz); tail.rotation.y = Math.sin(t * 9) * 0.45;
      }
    },
  };
};

// A single court shoe.
export function heel(b, c = 0x5a1014) {
  b.use('leather', { color: c, rough: 0.3, coat: 0.6 });
  const P = [[-0.12, 0.085], [-0.125, 0.14], [-0.1, 0.15], [-0.03, 0.1], [0.04, 0.055], [0.11, 0.035], [0.135, 0.012], [0.12, 0], [0.03, 0], [-0.04, 0.07], [-0.09, 0.085]];
  b.at(0, 0, 0, -Math.PI / 2, () => {
    b.extrude(soften(P, 2), 0.07, 0, 0, -0.035);
    b.extrude([[-0.118, 0.09], [-0.085, 0.088], [-0.1, 0], [-0.112, 0]], 0.03, 0, 0, -0.015);
    b.use('leather', { color: 0x8a6a50 }); b.extrude(soften([[-0.11, 0.142], [-0.03, 0.104], [0.04, 0.06], [-0.02, 0.09], [-0.1, 0.13]], 1), 0.05, 0, 0.004, -0.025);
  });
}

// A body under a sheet, head toward -Z. The cloth is dropped over a rough figure and left to settle.
export function shroud(b, o = {}) {
  const nu = b.level > 1 ? 48 : b.level ? 26 : 12, nv = Math.round(nu * 1.5), Wd = 1.5, L = 2.3, ph = o.ph ?? 1.3;
  // capsules of the figure beneath: [x0, z0, x1, z1, r, h]
  const F = [[0, -0.74, 0.01, -0.7, 0.1, 0.19], [0, -0.62, 0, -0.55, 0.06, 0.12], [-0.17, -0.48, 0.17, -0.5, 0.09, 0.17], [0, -0.45, 0.01, -0.2, 0.15, 0.21], [0.01, -0.2, 0.02, 0.02, 0.15, 0.18],
    [-0.09, 0.05, -0.12, 0.45, 0.075, 0.14], [-0.12, 0.45, -0.14, 0.82, 0.055, 0.1], [-0.14, 0.84, -0.17, 0.86, 0.05, 0.19],
    [0.11, 0.05, 0.2, 0.42, 0.075, 0.14], [0.2, 0.42, 0.16, 0.8, 0.055, 0.1], [0.16, 0.82, 0.2, 0.84, 0.05, 0.18],
    [-0.22, -0.46, -0.27, -0.18, 0.05, 0.1], [-0.27, -0.18, -0.12, -0.08, 0.045, 0.2], [0.22, -0.48, 0.36, -0.28, 0.05, 0.09], [0.36, -0.28, 0.5, -0.42, 0.045, 0.07]];
  const G = new Float32Array((nu + 1) * (nv + 1)), dx = Wd / nu, dz = L / nv;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const x = i * dx - Wd / 2, z = j * dz - L / 2; let h = 0;
    for (const [x0, z0, x1, z1, r, hh] of F) { const ex = x1 - x0, ez = z1 - z0, t = clamp(((x - x0) * ex + (z - z0) * ez) / (ex * ex + ez * ez), 0, 1), d = Math.hypot(x - x0 - ex * t, z - z0 - ez * t) / (r * 1.25); if (d < 1) h = Math.max(h, hh * Math.sqrt(1 - d * d)); }
    G[j * (nu + 1) + i] = h;
  }
  // cloth cannot fall steeper than this
  const fall = 1.25, at = (i, j) => j * (nu + 1) + i;
  for (let pass = 0; pass < 2; pass++) for (let dir = 0; dir < 2; dir++) for (let jj = 0; jj <= nv; jj++) for (let ii = 0; ii <= nu; ii++) {
    const i = dir ? nu - ii : ii, j = dir ? nv - jj : jj, s = dir ? 1 : -1; let h = G[at(i, j)];
    if (i + s >= 0 && i + s <= nu) h = Math.max(h, G[at(i + s, j)] - dx * fall);
    if (j + s >= 0 && j + s <= nv) { h = Math.max(h, G[at(i, j + s)] - dz * fall); for (const q of [-1, 1]) if (i + q >= 0 && i + q <= nu) h = Math.max(h, G[at(i + q, j + s)] - Math.hypot(dx, dz) * fall); }
    G[at(i, j)] = h;
  }
  for (let pass = 0; pass < 2; pass++) for (let j = 1; j < nv; j++) for (let i = 1; i < nu; i++) { const k = at(i, j); G[k] = (G[k] * 4 + G[k - 1] + G[k + 1] + G[k - nu - 1] + G[k + nu + 1]) / 8; }
  b.use('fabric', { color: o.color || 0x8c887c, grime: 1.2 });
  b.grid(nu, nv, (u, v) => {
    const i = Math.round(u * nu), j = Math.round(v * nv), h = G[at(i, j)];
    let x = (u - 0.5) * Wd, z = (v - 0.5) * L;
    // the hem is drawn in where the cloth climbs
    // the hem follows the figure loosely and is drawn in at the corners
    const ex = (u - 0.5) * 2, ez = (v - 0.5) * 2, rr = Math.hypot(ex, ez) || 1, sq = Math.max(Math.abs(ex), Math.abs(ez));
    const round = 1 + (sq / rr - 1) * 0.75 * sq, taper = 0.78 + 0.22 * Math.exp(-(((z + 0.3) / 0.6) ** 2));
    const wav = 1 + (Math.sin(Math.atan2(ez, ex) * 7 + ph) * 0.05 + Math.sin(Math.atan2(ez, ex) * 3 + 1) * 0.05) * sq;
    x *= round * taper * wav * (x > 0 ? 1.08 : 0.95); z *= (1 + (round - 1) * 0.5) * 0.97;
    const ang = Math.atan2(z, x * 1.6), fold = Math.sin(ang * 13 + ph + h * 9) * 0.6 + Math.sin(x * 19 + z * 11 + ph * 2) * 0.4;
    const loose = clamp(1 - h / 0.2, 0, 1), edge = Math.min(1, Math.min(u, 1 - u, v, 1 - v) * 14);
    const y = 0.008 + h + (fold * 0.5 + 0.5) * (0.006 + 0.022 * loose * clamp(h * 12 + 0.25, 0, 1)) * edge;
    return [x, y, z, 0.62 + 0.38 * clamp(0.35 + h * 4, 0, 1) + fold * 0.05 * loose];
  }, { flip: true });
}

// A work lamp on a tripod, aimed along +Z.
export function workLamp(b, h = 1.9, tilt = 0.5, o = {}) {
  b.use('iron');
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; b.rod([0, 0.7, 0], [Math.sin(a) * 0.4, 0, Math.cos(a) * 0.4], 0.012, { seg: 5 }); b.rod([0, 0.45, 0], [Math.sin(a) * 0.2, 0.35, Math.cos(a) * 0.2], 0.006, { seg: 4 }); }
  b.cyl(0, 0.4, 0, 0.016, h - 0.55, { seg: 6 }); b.cyl(0, 1.1, 0, 0.025, 0.05, { seg: 8 });
  for (const q of [-1, 1]) b.box(q * 0.19, h - 0.17, 0, 0.015, 0.2, 0.03);
  b.box(0, h - 0.18, 0, 0.4, 0.015, 0.03);
  b.at(0, h, 0, 0, () => {
    b.use('painted', { color: 0x2a2c2c, seam: false });
    b.turn(0, 0, -0.15, [[0, 0], [0.1, 0], [0.14, 0.08], [0.16, 0.26], [0.17, 0.28], [0.15, 0.28]], { seg: 16 });
    for (let i = 0; i < 4; i++) b.at(0, 0, 0.13, 0, () => b.at(0, 0.17, 0, 0, () => b.box(0, 0, 0.06, 0.24, 0.006, 0.13, { bev: 0 }), -0.5), 0, i * Math.PI / 2);
    b.glow(o.color || 0xfff0d8, 6); b.disc(0, 0, 0.11, 0.145, { seg: 16 });
  }, tilt);
  b.use('rubber'); b.tube([[0, h - 0.1, -0.12], [0.05, h * 0.6, -0.1], [0.02, 0.3, -0.05], [0.2, 0.01, -0.4], [0.6, 0.01, -1.2], [0.4, 0.01, -2.2]], 0.008);
}
// A press camera on a wooden tripod with a flash reflector.
export function pressCamera(b) {
  b.use('wood');
  for (let i = 0; i < 3; i++) { const a = i * 2.094; b.beam([0, 1.25, 0], [Math.sin(a) * 0.38, 0, Math.cos(a) * 0.38], 0.03, 0.02); }
  b.use('leather', { color: 0x1a1a1a }); b.box(0, 1.25, 0, 0.16, 0.18, 0.1);
  for (let i = 0; i < 5; i++) b.box(0, 1.28 + (i % 2) * 0.005, 0.06 + i * 0.025, 0.12 - i * 0.006, 0.12 - i * 0.006, 0.02, { bev: 0 });
  b.use('chrome'); b.turn(0, 1.34, 0.17, [[0.045, 0], [0.045, 0.05], [0.035, 0.05]], { seg: 12 });
  b.cyl(0.13, 1.25, 0, 0.018, 0.25, { seg: 8 });
  b.turn(0.13, 1.52, 0, [[0, 0], [0.05, 0.01], [0.1, 0.05], [0.1, 0.055], [0.05, 0.02], [0, 0.012]], { seg: 16 });
  b.use('porcelain'); b.ball(0.13, 1.52, 0.04, 0.025);
  b.use('rubber'); b.disc(0, 1.34, 0.221, 0.035, { seg: 12 });
}
// Numbered evidence tent.
export function tent(b, x, z, name, yaw = 0) {
  b.at(x, 0, z, yaw, () => { for (const q of [1, -1]) b.at(0, 0, 0, q > 0 ? 0 : Math.PI, () => b.card(name, 0, 0.055, 0.025, 0.1, 0.12, { rx: -0.4 })); });
}

// A gear wheel in the XY plane.
export function cog(b, R, teeth = 16, d = 0.08, spokes = 5) {
  const holes = [];
  if (b.level && R > 0.15) for (let i = 0; i < spokes; i++) { const a = i / spokes * 6.2832, w = 6.2832 / spokes; holes.push([...arc(0, 0, R * 0.7, a + 0.18, a + w - 0.18, 5), ...arc(0, 0, R * 0.28, a + w - 0.4, a + 0.4, 3)]); }
  b.extrude(gearOutline(R, b.level ? teeth : Math.min(teeth, 10), 0.14), d, 0, 0, -d / 2, { holes, crease: 0.3 });
  b.turn(0, 0, -d * 0.8, [[R * 0.16, 0], [R * 0.16, d * 1.6], [0, d * 1.6]], { seg: 12 });
}
// Turning cogs: [[x, y, z, R, speed, teeth], ...]
export const cogs = (list, o = {}) => c => {
  const G = list.map(([x, y, z, R, sp, teeth]) => { const g = make(c, b => { b.use(o.mat || ['iron', { color: 0x4a4038 }]); cog(b, R, teeth || Math.round(R * 22) + 8, o.d || R * 0.18); }); g.position.set(x, y, z); g.userData.dynamic = true; return { g, sp }; });
  let k = 1;
  return { update(dt) { const want = c.game.frozen ? 0 : o.drive ? o.drive(c) : c.thing ? 0.4 + c.thing.v * 5 : 1; k = damp(k, want, 3, dt); for (const q of G) q.g.rotation.z += q.sp * T.gearRadPerSec * k * dt; } };
};

// A ceiling fan.
export const ceilingFan = (o = {}) => c => {
  const drop = o.drop || 0.5, R = o.r || 0.7;
  make(c, b => { b.use('brass'); b.cyl(0, -drop, 0, 0.015, drop, { seg: 6 }); b.lathe(0, -drop - 0.16, 0, [[0, 0], [0.08, 0.02], [0.12, 0.08], [0.1, 0.14], [0.03, 0.17]], { seg: 14 }); b.cyl(0, -0.06, 0, 0.04, 0.06, { r2: 0.08 }); if (o.glow) { b.glow(o.glow, 2); b.ball(0, -drop - 0.2, 0, 0.08, { sy: 0.7 }); } }, c.root, { shadow: false });
  const g = make(c, b => { b.use('woodDark'); for (let i = 0; i < 4; i++) b.at(0, 0, 0, i * Math.PI / 2, () => b.box(R * 0.55, 0, 0, R * 0.85, 0.012, 0.15, { rx: 0.2, c: true })); }, c.root, { shadow: !!o.shadow });
  g.position.y = -drop - 0.08; g.userData.dynamic = true;
  return { update(dt) { if (!c.game.frozen) g.rotation.y += dt * T.fanRadPerSec * (o.speed || 1) * (0.3 + 0.7 * motion(c)); } };
};

export const place = (x, y, z, fn, yaw = 0) => c => { c.root.position.set(x, y, z); c.root.rotation.y = yaw; return fn(c); };

// Strands of beads that part when someone walks through. Drawn across local X.
export const beadCurtain = (w = 1, h = 2.1, cols = [0x8a1a1a, 0xc08a30, 0x5a1010], o = {}) => c => {
  const lv = c.R.q.level, n = Math.round(w / (lv > 1 ? (o.gap || 0.055) : lv ? 0.09 : 0.16)), per = lv > 1 ? (o.per || 34) : lv ? 18 : 10;
  make(c, b => { b.use('woodDark'); b.box(0, h, 0, w + 0.06, 0.05, 0.05); });
  const geo = lv > 1 ? new THREE.IcosahedronGeometry(1, 0) : new THREE.OctahedronGeometry(1, 0), mat = new THREE.MeshStandardMaterial({ roughness: 0.2, metalness: 0.1, emissive: o.glow || 0x000000, emissiveIntensity: 1 });
  const im = new THREE.InstancedMesh(geo, mat, n * per); im.userData.own = im.userData.ownMat = true; im.frustumCulled = false;
  const col = new THREE.Color(), M = new THREE.Matrix4(), S = [];
  for (let i = 0; i < n; i++) { S.push({ x: (i / (n - 1) - 0.5) * w, a: 0, v: 0, len: h - 0.08 - ((i * 7) % 5) * 0.012 }); for (let j = 0; j < per; j++) im.setColorAt(i * per + j, col.set(o.mix ? cols[(j * 7 + i * 3) % 5 < 3 ? 0 : (j + i) % cols.length] : cols[(Math.floor(j / 4) + (i % 2)) % cols.length])); }
  c.root.add(im);
  const inv = new THREE.Matrix4(), p = new THREE.Vector3(), sz = Math.min(0.03, (h / per) * 0.42), br = o.r || 0.014;
  let init = false;
  const lay = () => { S.forEach((s, i) => { for (let j = 0; j < per; j++) { const d = (j + 0.5) / per * s.len, a = s.a * (0.6 + 0.6 * j / per); M.makeScale(br, j % 3 ? sz : br * 1.3, br).setPosition(s.x, h - Math.cos(a) * d, Math.sin(a) * d); im.setMatrixAt(i * per + j, M); } }); im.instanceMatrix.needsUpdate = true; };
  lay();
  return {
    update(dt, t) {
      if (!init) { c.root.updateWorldMatrix(true, false); inv.copy(c.root.matrixWorld).invert(); init = true; }
      let moved = false;
      for (const a of c.game.actors.values()) {
        if (!a.show) continue; p.set(a.p[0], a.p[1], a.p[2]).applyMatrix4(inv);
        if (Math.abs(p.z) > T.beadReachM || Math.abs(p.x) > w / 2 + 0.3) continue;
        for (const s of S) { const k = Math.max(0, 1 - Math.abs(s.x - p.x) / 0.4) * (1 - Math.abs(p.z) / T.beadReachM); if (k > 0) s.v -= Math.sign(p.z || 1) * k * 9 * dt * (a.speed > 0.1 ? 1.5 : 0.4); }
      }
      for (const s of S) { if (Math.abs(s.a) + Math.abs(s.v) < 1e-3) continue; s.v += (-s.a * 14 - s.v * T.beadDampPerSec) * dt; s.a = clamp(s.a + s.v * dt, -T.beadSwingRad * 1.6, T.beadSwingRad * 1.6); moved = true; }
      if (moved) lay();
    },
  };
};

// A glowing mesh whose brightness can be steered.
export function glowMesh(c, fn, color, k = 3) {
  const b = new Builder(c, 2), m = c.R.glow(color, k, { unique: true }); m.userData.noShadow = true;
  b.use(m); fn(b); const g = b.build(c.root, { shadow: false });
  const base = m.color.clone();
  return { g, m, set: v => m.color.copy(base).multiplyScalar(v) };
}
export { wob, flashK };

// Soft cones of light in smoky air, all in one draw: [[from, to, r0, r1, color, k], ...]
export function cones(c, list, o = {}) {
  const P = [], N = [], C = [], A = [], I = [], n = c.R.q.level > 1 ? 20 : 12, rows = 6, col = new THREE.Color();
  const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), d = new THREE.Vector3(), v = new THREE.Vector3(), m = new THREE.Vector3();
  list.forEach(([a, b, r0, r1, color, k = 1], s) => {
    d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = d.length(); q.setFromUnitVectors(up, d.normalize()); col.set(color).multiplyScalar(k);
    const s0 = P.length / 3, sl = (r1 - r0) / L;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= n; i++) {
      const t = j / rows, an = i / n * 6.2832, r = r0 + (r1 - r0) * t, cx = Math.cos(an), cz = Math.sin(an);
      v.set(cx * r, t * L, cz * r).applyQuaternion(q); m.set(cx, -sl, cz).normalize().applyQuaternion(q);
      P.push(a[0] + v.x, a[1] + v.y, a[2] + v.z); N.push(m.x, m.y, m.z); C.push(col.r, col.g, col.b); A.push(t, s * 1.7);
      if (j < rows && i < n) { const e = s0 + j * (n + 1) + i; I.push(e, e + 1, e + n + 2, e, e + n + 2, e + n + 1); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('col', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('along', new THREE.Float32BufferAttribute(A, 2)); g.setIndex(I);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uK: { value: o.k ?? 0.05 }, uT: { value: 0 } },
    vertexShader: 'attribute vec3 col; attribute vec2 along; varying vec3 vC; varying vec2 vA; varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ vC=col; vA=along; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 mv=viewMatrix*w; vV=-mv.xyz; vN=normalMatrix*normal; gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform float uK; uniform float uT; varying vec3 vC; varying vec2 vA; varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ float d=length(vV); float f=abs(dot(normalize(vN),vV/d)); f=f*f*(3.-2.*f); float t=vA.x; float fall=smoothstep(0.,.06,t)*pow(1.-t,1.6); vec3 p=vW*1.3+vec3(uT*.12,-uT*.05,uT*.08); float s=.72+.28*sin(p.x*2.1+sin(p.y*1.7+p.z))*sin(p.z*2.6+p.y*1.3+vA.y); gl_FragColor=vec4(vC*uK*f*fall*s*smoothstep(.3,2.,d),1.); }' });
  const mesh = new THREE.Mesh(g, mat); mesh.userData.own = mesh.userData.ownMat = true; mesh.userData.noShadow = true; mesh.renderOrder = 5; mesh.frustumCulled = false;
  (o.parent || c.root).add(mesh);
  const base = o.k ?? 0.05;
  return { mesh, set: v => { mat.uniforms.uK.value = base * v; mesh.visible = v > 0.01; }, update(dt, t) { mat.uniforms.uT.value = t; } };
}

// Halos that face the camera, all in one draw: [[x, y, z, size, color, k], ...]
export function halos(c, list, o = {}) {
  const P = [], Q = [], C = [], I = [], col = new THREE.Color();
  list.forEach(([x, y, z, s, color, k = 1], i) => {
    col.set(color).multiplyScalar(k);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x, y, z); Q.push(a, b, s); C.push(col.r, col.g, col.b); }
    I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('col', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  const base = o.k ?? 0.12;
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uK: { value: base } },
    vertexShader: 'attribute vec3 q; attribute vec3 col; varying vec2 vQ; varying vec3 vC; void main(){ vQ=q.xy; vec4 mv=modelViewMatrix*vec4(position,1.); float d=length(mv.xyz); mv.xyz+= -mv.xyz/max(d,.01)*min(q.z*.6,.35); mv.xy+=q.xy*q.z; vC=col*smoothstep(.2,1.2,d); gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform float uK; varying vec2 vQ; varying vec3 vC; void main(){ float r=max(0.,1.-length(vQ)); gl_FragColor=vec4(vC*uK*(r*r*r*.7+pow(r,8.)*.8),1.); }' });
  const mesh = new THREE.Mesh(g, mat); mesh.userData.own = mesh.userData.ownMat = true; mesh.userData.noShadow = true; mesh.renderOrder = 6; mesh.frustumCulled = false;
  (o.parent || c.root).add(mesh);
  return { mesh, set: v => { mat.uniforms.uK.value = base * v; mesh.visible = v > 0.01; } };
}

// A coin telephone on the wall.
export function payphone(b) {
  b.use('woodDark', { color: 0x2c1c14 }); b.box(0, 1.0, 0.015, 0.5, 0.9, 0.03); b.box(0, 1.0, 0.12, 0.5, 0.03, 0.24);
  C.gloss(b, 0x141414); b.box(0, 1.15, 0.1, 0.24, 0.56, 0.14, { bev: 0.015 }); b.box(0, 1.15, 0.18, 0.22, 0.2, 0.06, { bev: 0.01 });
  b.use('chrome', { color: 0xb0b4b8 }); b.turn(0, 1.5, 0.17, [[0.06, 0], [0.06, 0.015], [0.02, 0.02], [0, 0.02]], { seg: 16 }); b.box(0, 1.62, 0.175, 0.14, 0.05, 0.01);
  for (let i = 0; i < 3; i++) b.box(-0.06 + i * 0.06, 1.71, 0.1, 0.03, 0.03, 0.05);
  C.gloss(b, 0x141414); b.rod([-0.17, 1.38, 0.12], [-0.17, 1.58, 0.12], 0.018); b.ball(-0.17, 1.6, 0.12, 0.035); b.ball(-0.17, 1.36, 0.12, 0.035);
  b.use('rubber'); b.tube([[-0.17, 1.33, 0.12], [-0.2, 1.1, 0.14], [-0.14, 1.08, 0.12], [-0.1, 1.2, 0.1]], 0.007, { n: 10 });
  C.paper(b, 0x8a8070); b.box(0.05, 1.03, 0.14, 0.22, 0.06, 0.16, { yaw: 0.2 });
}
// A clock face with moving hands, facing +Z. Stands still while the world is frozen.
// Draw the dial with ART.clock({ hands: false }).
export const clockFace = (s, r, o = {}) => async c => {
  await s.piece(b => {
    const uv = b.pic(o.pic || 'dial'); b.disc(0, 0, 0, r, { uv, seg: 40 });
    b.use(o.mat || ['woodDark', { color: 0x3a2618 }]); b.turn(0, 0, -0.04, [[r * 1.25, 0], [r * 1.28, 0.04], [r * 1.2, 0.09], [r * 1.1, 0.1], [r * 1.04, 0.08], [r, 0.04]], { seg: 40 });
    b.use('brass'); b.ring(0, 0, 0.045, r * 1.03, r * 0.03, { seg: 40 });
  })(c);
  const hand = (len, w, z, mat, tail = 0.15) => { let g; return s.piece(b => { b.use(mat); b.extrude([[-w, -len * tail], [w, -len * tail], [w * 0.6, len * 0.8], [0, len], [-w * 0.6, len * 0.8]], 0.004, 0, 0, z); }, { shadow: false, then: q => { g = q; } })(c).then(() => g); };
  const dark = ['rubber', {}];
  const [hh, mm, ss] = await Promise.all([hand(r * 0.5, r * 0.045, 0.01, dark), hand(r * 0.78, r * 0.03, 0.016, dark), hand(r * 0.82, r * 0.012, 0.022, ['enamel', { color: 0xa02018 }], 0.3)]);
  let t = o.t ?? 0;
  const lay = () => { const sec = Math.floor(t / T.clockTickSec); ss.rotation.z = -sec / 60 * 6.2832; mm.rotation.z = -t / 3600 * 6.2832; hh.rotation.z = -t / 43200 * 6.2832; };
  lay();
  return { update(dt) { if (!c.game.frozen) { t += dt; lay(); } } };
};

// The folding lattice gate of a lift, drawn from x = 0 to x = w.
export function lattice(b, w, h, o = {}) {
  const n = Math.max(3, Math.round(w / 0.14)), step = w / n;
  b.use(o.mat || ['brass', { color: 0x7a6034 }]);
  for (let i = 0; i <= n; i++) b.box(i * step, 0.02, 0, i === 0 || i === n ? 0.04 : 0.018, h - 0.04, 0.025, { bev: 0 });
  if (!b.level) return;
  const rows = Math.round(h / 0.4), rh = (h - 0.1) / rows;
  for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
    const x = i * step, y = 0.05 + j * rh;
    b.beam([x, y, 0], [x + step, y + rh, 0], 0.012, 0.008, { bev: 0 }); b.beam([x + step, y, 0.008], [x, y + rh, 0.008], 0.012, 0.008, { bev: 0 });
  }
}
// A lift car behind an opening in the wall at z = 0, its floor at y = 0.
export function liftCar(b, w = 1.6, h = 2.4, d = 1.6, o = {}) {
  const wood = o.wood || ['woodDark', { color: 0x3a261a }], metal = o.metal || ['brass', { color: 0x7a6034 }];
  b.use(['floorboards', { color: 0x3a2a1e }]); b.flat(0, 0.005, -d / 2 - 0.2, w + 0.2, d);
  b.use(wood);
  b.at(0, 0, -d - 0.2, 0, () => { b.face(0, h / 2, 0, w + 0.2, h); b.box(0, 0.9, 0.03, w, 0.05, 0.05); for (const q of [-0.4, 0.4]) b.frame(PR.casing(0.05, 0.02), q * w / 1.6, 1.6, 0, 0.55, 1.0); });
  for (const q of [-1, 1]) b.at(q * (w / 2 + 0.1), 0, -d / 2 - 0.2, -q * Math.PI / 2, () => { b.face(0, h / 2, 0, d, h); b.frame(PR.casing(0.05, 0.02), 0, 1.6, 0, d * 0.6, 1.0); b.with(metal, () => b.rod([-d * 0.4, 0.95, 0.06], [d * 0.4, 0.95, 0.06], 0.02)); });
  b.flat(0, h, -d / 2 - 0.2, w + 0.2, d, { down: true });
  b.use(metal); b.box(w / 2 + 0.08, 1.1, -0.45, 0.03, 0.4, 0.16);
  b.glow(o.glow || 0xffd8a0, 2.5); b.box(0, h - 0.04, -d / 2 - 0.2, 0.5, 0.04, 0.5);
  b.use(metal); for (let i = -1; i <= 1; i++) b.box(i * 0.15, h - 0.06, -d / 2 - 0.2, 0.02, 0.02, 0.56, { bev: 0 });
}
// The surround and floor dial of a lift on the wall face.
export function liftFront(b, w = 1.6, h = 2.4, o = {}) {
  const metal = o.metal || ['brass', { color: 0x7a6034 }];
  b.use(o.trim || ['woodDark', { color: 0x3a261a }]); b.frame(PR.deco(0.2, 0.07), 0, h / 2, 0, w, h, { open: true });
  b.use(metal); b.box(0, h - 0.06, -0.08, w, 0.06, 0.08); b.box(0, 0, -0.1, w, 0.012, 0.2, { bev: 0 });
  const y = h + 0.3;
  b.extrude(arc(0, y, 0.42, 0, Math.PI, 16), 0.04); b.use(['porcelain', { color: 0xb8ae90 }]); b.extrude(arc(0, y + 0.03, 0.35, 0, Math.PI, 16), 0.01, 0, 0, 0.04);
  b.use('rubber'); for (let i = 0; i <= 8; i++) { const a = 0.2 + i / 8 * 2.74; b.box(Math.cos(a) * 0.29, y + 0.03 + Math.sin(a) * 0.29, 0.052, 0.015, 0.06, 0.005, { rz: a - Math.PI / 2, c: true, bev: 0 }); }
  b.box(w / 2 + 0.36, 1.15, 0.01, 0.1, 0.2, 0.02); b.use(metal); b.box(w / 2 + 0.36, 1.14, 0.008, 0.12, 0.22, 0.016); b.glow(0xffb060, 3); b.ball(w / 2 + 0.36, 1.25, 0.02, 0.02, { seg: 8 });
}
// Two halves of a lattice gate that fold aside as v goes to 1.
export const liftGate = (s, w = 1.6, h = 2.4, o = {}) => async c => {
  const G = [];
  for (const q of [-1, 1]) await s.piece(b => lattice(b, w / 2, h - 0.06, o), { at: [q * w / 2, 0, -0.08], yaw: q > 0 ? Math.PI : 0, then: g => { G.push(g); } })(c);
  let needle; await s.piece(b => { b.use('rubber'); b.extrude([[-0.015, 0], [0.015, 0], [0, 0.3]], 0.006); }, { at: [0, h + 0.33, 0.058], then: g => { needle = g; } })(c);
  const rest = o.needle ?? 1.2; needle.rotation.z = o.from ?? rest;
  return { set: v => { for (const g of G) g.scale.x = 1 - v * 0.85; if (v > 0) needle.rotation.z = rest; }, update(dt) { needle.rotation.z = damp(needle.rotation.z, rest, 0.8, dt); } };
};

// A gooseneck desk lamp; the shade hangs over +Z.
export function deskLamp(b, o = {}) {
  b.with(o.mat || ['enamel', { color: 0x1e2422 }], () => {
    b.lathe(0, 0, 0, [[0.09, 0], [0.09, 0.02], [0.03, 0.04], [0.012, 0.05]], { seg: 14 });
    b.tube([[0, 0.04, 0], [0, 0.3, -0.02], [0, 0.46, 0.06], [0, 0.44, 0.18]], 0.011, { n: 12 });
    b.at(0, 0.36, 0.22, 0, () => b.lathe(0, 0, 0, [[0.1, 0], [0.09, 0.03], [0.05, 0.08], [0.02, 0.1], [0, 0.1]], { seg: 16 }), 0.35);
  });
  b.keep(() => { b.glow(o.glow || 0xffd8a0, 3); b.at(0, 0.36, 0.22, 0, () => b.disc(0, 0.005, 0, 0.095, { up: true, back: true, seg: 14 }), 0.35); });
}
// A banker's lamp with a green glass shade.
export function bankLamp(b, o = {}) {
  b.with('brass', () => { b.lathe(0, 0, 0, [[0.08, 0], [0.08, 0.015], [0.02, 0.04], [0.012, 0.3], [0, 0.31]], { seg: 12 }); b.rod([0, 0.3, 0], [0, 0.33, 0.06], 0.01); });
  b.keep(() => { b.at(0, 0.32, 0.07, Math.PI / 2, () => { b.glow(o.glow || 0x40a060, 0.9); b.push(0, 0, 0, 0, Math.PI / 2); b.lathe(0, -0.13, 0, [[0.07, 0], [0.075, 0.02], [0.075, 0.24], [0.07, 0.26]], { seg: 10, arc: Math.PI, a0: -Math.PI / 2 }); b.pop(); }); b.glow(0xffe0a0, 3); b.box(0, 0.315, 0.07, 0.22, 0.01, 0.1); });
}
