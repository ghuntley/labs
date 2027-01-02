// The light baked for a set once it is built: bounce off the floor, occlusion at the foot of things, and lit air.
import * as THREE from '../gfx/three.js';
import { U } from '../gfx/mats.js';
import { BOUNDS } from '../gfx/modelindex.js';
import { albedoOf, applyBake } from '../gfx/bake.js';
import { ageOf, SCORCHED } from './dress.js';
import { clamp } from '../util.js';

const rect = s => ({ x: s.c[0], z: s.c[2], hw: s.h[0], hd: s.h[2], a: Math.atan2(s.ax[2][0], s.ax[2][2]) });
const AIRY = new Set(['rug', 'canopy', 'fence', 'lamp', 'bollard', 'keypad', 'door', 'bicycle', 'telescope', 'oldscope', 'floorlamp', 'wheat', 'banner', 'redflag', 'loudspeaker', 'ironpost', 'candles', 'sapling', 'soldier', 'bigdish', 'midish', 'watchtower', 'pillar', 'swing', 'monument', 'blackboard', 'weaponrack', 'trunk', 'cart', 'groundcab', 'stove']);
const LEGGY = new Set(['desk', 'table', 'longtable', 'trestle', 'chair', 'officechair', 'gardenchair', 'parkbench', 'bench3', 'gurney', 'cot', 'plant', 'workbench', 'woodtable', 'wooddesk', 'stool', 'woodchair', 'plankbed', 'bunk', 'roundtable', 'darkbench', 'brazier', 'lowtable', 'pooltable']);

export function lightSet(S, R) {
  const M = S.M, k = S.k, sc = S.L.scale, Z = S.L.zones;
  const age = ageOf(S);
  const moss = S.inside ? 0 : ['rain', 'gloom', 'overcast', 'crater'].includes(S.mood) ? 0.6 : SCORCHED.includes(S.mood) || S.barren ? 0 : S.moss ?? 0.25;
  U.uAgeW.value.set(age, moss, S.inside ? 0 : 1, 0);

  const boxes = k.built || k.boxes, floors = [];
  let base = [0.2, 0.2, 0.2], big = 0;
  for (const l of k.lands) { base = albedoOf(l.mat, l.col); big = Infinity; }
  const y0 = Z.length ? Math.min(...Z.map(q => Math.min(q.y0, q.y1))) : 0, y1 = Z.length ? Math.max(...Z.map(q => Math.max(q.y0, q.y1))) : 0;
  for (const s of [...k.slabs, ...boxes]) {
    if (!s.col || s.slab === -1 || s.ax[1][1] < 0.99) continue;
    const top = s.hi[1]; if (Math.abs(top - y0) > 0.3 * sc || (!s.slab && s.h[0] * s.h[2] < 4)) continue;
    const alb = albedoOf(s.top || s.mat, s.topC || s.col), area = s.h[0] * s.h[2];
    floors.push({ ...rect(s), alb, area, top });
    if (area > big) { big = area; base = alb; }
  }
  floors.sort((a, b) => a.top - b.top || b.area - a.area);
  const sun = new THREE.Color(M.sun).multiplyScalar(M.sunK * Math.max(0.2, Math.sin(M.el * Math.PI / 180)));
  const pad = 10 * sc; let b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const q of Z) b = [Math.min(b[0], q.x0 - pad), Math.min(b[1], q.z0 - pad), Math.max(b[2], q.x1 + pad), Math.max(b[3], q.z1 + pad)];
  const level = Z.length && y1 - y0 < 1.5 * sc && !S.L.boat && Math.max(b[2] - b[0], b[3] - b[1]) < 400 * sc;
  if (!level) {
    applyBake(null); U.uOccP.value.z = y0; U.uOccP.value.w = sc;
    U.uBounce.value.set(sun.r * base[0], sun.g * base[1], sun.b * base[2]).multiplyScalar(Z.length ? 0.8 : 0);
  } else {
    U.uBounce.value.set(0, 0, 0);
    const ground = (x, z) => S.L.ground(x, z);
    const blocks = [];
    for (const s of [...boxes, ...k.slabs]) {
      if (s.slab || s.ax[1][1] < 0.9) continue;
      const g = ground(s.c[0], s.c[2]), h = s.hi[1] - g;
      if (s.lo[1] > g + 0.25 * sc || h < 0.12 * sc) continue;
      blocks.push({ ...rect(s), h, k: Math.min(1, 0.4 + h / sc) });
    }
    for (const c of k.rounds) { const g = ground(c.x, c.z); if (c.y < g + 0.3 && c.h > 0.5 && c.r > 0.08) blocks.push({ x: c.x, z: c.z, hw: c.r * 0.8, hd: c.r * 0.8, h: c.h, k: 0.8 }); }
    for (const p of S.props) {
      if (p.layer || p.live || AIRY.has(p.name) || p.rx || p.rz) continue;
      const B = BOUNDS[p.name], s = p.s, h = B[4] * s, g = ground(p.x, p.z);
      if (h < 0.25 || p.y > g + 0.3 * sc + 0.2 || p.y < g - 3 * s) continue;
      const cx = (B[0] + B[3]) / 2 * s, cz = (B[2] + B[5]) / 2 * s, co = Math.cos(p.ry), si = Math.sin(p.ry), leg = LEGGY.has(p.name), f = leg ? 0.8 : 0.92;
      blocks.push({ x: p.x + cx * co + cz * si, z: p.z - cx * si + cz * co, hw: (B[3] - B[0]) / 2 * s * f, hd: (B[5] - B[2]) / 2 * s * f, a: p.ry, h, k: leg ? 0.55 : 0.95 });
    }
    const sunIn = S.inside ? 0.5 : 0.8;
    applyBake({ bounds: b, y: y0, scale: sc, floors, blocks, lights: k.lights, base, gain: (S.over.field ?? M.field) * 1.6, sun: [sun.r * sunIn, sun.g * sunIn, sun.b * sunIn], res: R.q.detail ? 512 : 256 }, 1, 0.75);
  }
  // how much the air shows the light passing through it
  const fog = M.fog;
  R.air = S.inside
    ? { lamps: 0.0007 * Math.min(1.6, 0.6 + fog * 30) * (S.haze ?? 1), gi: 0.6, y: y0 }
    : { sun: (M.sunK > 1.5 && (M.disc ?? 1) > 0.3 || S.L.sky) && sc === 1 ? Math.min(0.0009, 0.0004 + fog * 0.1) : 0, lamps: S.night || S.L.sky ? 0.0005 : 0, gi: 0.4, y: y0, outside: 1 };
}

const KA = new THREE.Vector3(), KB = new THREE.Vector3(), KC = new THREE.Vector3();
export function faceKey(V, g, S, R) {
  // soft key on faces in dark places
  const M = R.mood || S.M, dark = S.inside || (M.night ?? 0) > 0.6 || M.sunK < 2;
  if (dark && g.form === 'foot' && !(V.shot?.still)) {
    const f = V.shot && !V.cine ? V.camLook : KB.set(g.p.x, g.p.y + 1.4, g.p.z);
    KC.subVectors(V.camPos, f); const d = Math.min(KC.length(), 4); KC.normalize();
    KA.set(f.x + KC.x * d * 0.6 + KC.z * 0.8, f.y + 0.5, f.z + KC.z * d * 0.6 - KC.x * 0.8);
    // never inside or hard against a wall, where it would burn a spot
    if (S.inside) { V.fit(f, KA); KA.lerp(f, 0.25); }
    V.key.x = KA.x; V.key.y = KA.y; V.key.z = KA.z;
    V.key.p = (!S.inside && (M.night ?? 0) > 0.6 ? 3.2 : 2) * (S.inside ? clamp(KA.distanceTo(f) / 1.6, 0.35, 1) : 1); V.lights.push(V.key);
  }
}
