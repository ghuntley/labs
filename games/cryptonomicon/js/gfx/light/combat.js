// What gunfire, blows and blasts do to the place they happen in. Each surface answers
// in its own way: sand fountains, stone sparks and chips, timber splinters, water spouts.
import * as THREE from '../three.js';
import { PK } from '../fx.js';
import { quality, finish, groundColor } from '../materials.js';
import { SURF } from '../relief.js';
import { T, FEEL } from '../../../core/tuning.js';
import { clamp } from '../../../core/util.js';

// dust: colour of the cloud. chip: colour of what breaks off. soft: how much is thrown up.
export const STUFF = {
  sand: { dust: [0.6, 0.5, 0.37], chip: [0.22, 0.17, 0.11], soft: 1, spark: 0, fire: 0.6 },
  earth: { dust: [0.36, 0.29, 0.22], chip: [0.13, 0.09, 0.06], soft: 0.9, spark: 0, fire: 0.6 },
  grass: { dust: [0.34, 0.29, 0.21], chip: [0.12, 0.1, 0.05], soft: 0.7, spark: 0, fire: 0.6, leaf: [0.1, 0.14, 0.04] },
  mud: { dust: [0.2, 0.17, 0.13], chip: [0.07, 0.055, 0.04], soft: 0.6, spark: 0, fire: 0.5 },
  snow: { dust: [0.85, 0.88, 0.95], chip: [0.8, 0.82, 0.88], soft: 1, spark: 0, fire: 0.4 },
  stone: { dust: [0.5, 0.47, 0.43], chip: [0.3, 0.28, 0.25], soft: 0.35, spark: 0.6, fire: 1 },
  brick: { dust: [0.5, 0.33, 0.26], chip: [0.3, 0.13, 0.08], soft: 0.4, spark: 0.3, fire: 1 },
  wood: { dust: [0.45, 0.37, 0.28], chip: [0.4, 0.28, 0.16], soft: 0.25, spark: 0, fire: 1, long: 1 },
  metal: { dust: [0.3, 0.3, 0.3], chip: [0.2, 0.2, 0.2], soft: 0.1, spark: 1.5, fire: 1 },
  cloth: { dust: [0.55, 0.48, 0.36], chip: [0.4, 0.33, 0.22], soft: 0.8, spark: 0, fire: 0.8 },
  water: { dust: [0.8, 0.86, 0.9], chip: [0.8, 0.86, 0.9], soft: 1, spark: 0, fire: 0.15, wet: 1 },
};
const OF = { sand: 'sand', coral: 'sand', grass: 'grass', mossrock: 'stone', forest: 'earth', dirt: 'earth', soil: 'earth', gravel: 'earth', burnt: 'earth', mud: 'mud', snow: 'snow', brick: 'brick', roof: 'brick', pebbles: 'stone', thatch: 'wood', bamboo: 'wood' };
const KIND = { stone: 'stone', wood: 'wood', metal: 'metal', plaster: 'stone', cloth: 'cloth', earth: 'earth', polish: 'stone', roof: 'stone' };
export const stuffOf = name => OF[name] || KIND[SURF[name]?.kind] || 'stone';
const PROPS = [[/truck|jeep|car|humvee|barrel$|tank|cannon|generator|compressor|turret|bollard|vent|locker|filecab|safe|pump|lamppost|hatch|wire|minecart|dakota/, 'metal'], [/sandbag|tent|sack/, 'cloth'], [/rock|rubble|headstone|fountain|obelisk/, 'stone'], [/./, 'wood']];

// What lies underfoot at (x, z).
export function underfoot(S, x, z) {
  if (!S) return 'earth';
  const fl = S.floorAt ? S.floorAt(x, z) : S.height(x, z);
  if (S.land) {
    if (fl > S.height(x, z) + 0.03) return S.floorMat ? stuffOf(S.floorMat) : 'wood';
    for (const w of S.waters || []) if (Math.abs(x - w.x) < w.w / 2 && Math.abs(z - w.z) < w.d / 2 && fl < w.y - 0.03) return 'water';
    const L = S.land.layers || ['grass', 'dirt', 'rock'], sp = S.land.splat ? S.land.splat(x, z, fl) : [0, 0];
    return stuffOf(sp[1] > 0.5 ? L[2] : sp[0] > 0.5 ? L[1] : L[0]);
  }
  if (S.name === 'sub' || S.name === 'plane' || S.name === 'hold') return 'metal';
  if (S.name === 'deck' || S.name === 'boat') return S.floorMat ? stuffOf(S.floorMat) : 'wood';
  if (S.name === 'tunnel') return 'earth';
  return S.floorMat ? stuffOf(S.floorMat) : 'stone';
}
const waterAt = (S, x, z) => { for (const w of S.waters || []) if (Math.abs(x - w.x) < w.w / 2 && Math.abs(z - w.z) < w.d / 2) return w.y; return -1e9; };

// What a wall or obstacle at a point is made of.
export function stuffAt(S, x, y, z) {
  for (const c of S.cols) if (c.tree && Math.hypot(c.x - x, c.z - z) < c.r + 0.5) return 'wood';
  let best = null, bd = 1e9;
  for (const i of S.b?.items || []) {
    const R = Math.max(i.size[0], i.size[2]) * i.s * 0.5 + 0.3, d = Math.hypot(i.x - x, i.z - z);
    if (d < R && y < i.y + i.size[1] * i.s + 0.3 && d / R < bd) { bd = d / R; best = i.name; }
  }
  if (best) return best === 'wbarrel' ? 'wood' : PROPS.find(([re]) => re.test(best))[1];
  for (const s of S.b?.slabs || []) {
    if (x < s.lo[0] - 0.4 || x > s.hi[0] + 0.4 || y < s.lo[1] - 0.4 || y > s.hi[1] + 0.4 || z < s.lo[2] - 0.4 || z > s.hi[2] + 0.4) continue;
    const m = s.P?.mat; if (!m) continue;
    if (m.isMaterial) return m.metalness > 0.4 ? 'metal' : m.roughness >= 0.9 ? 'cloth' : S.indoor ? 'wood' : 'stone';
    return stuffOf(Array.isArray(m) ? m[0] : m);
  }
  return S.name === 'sub' || S.name === 'hold' ? 'metal' : S.land ? 'stone' : 'wood';
}

// Follow a round until it meets something. Returns {x,y,z,nx,ny,nz,stuff} or null.
export function trace(S, x, y, z, dx, dy, dz, max = 60) {
  if (!S) return null;
  const B = S.block, F = S.floorAt || S.height, step = 0.3;
  for (let t = 0.8; t < max; t += step) {
    const px = x + dx * t, py = y + dy * t, pz = z + dz * t, g = Math.max(F(px, pz), S.land ? waterAt(S, px, pz) : -1e9);
    if (py <= g) {
      let a = t - step, b = t; for (let i = 0; i < 5; i++) { const m = (a + b) / 2, qx = x + dx * m, qz = z + dz * m; if (y + dy * m <= Math.max(F(qx, qz), S.land ? waterAt(S, qx, qz) : -1e9)) b = m; else a = m; }
      const hx = x + dx * b, hz = z + dz * b, st = underfoot(S, hx, hz);
      return { x: hx, y: Math.max(F(hx, hz), st === 'water' ? waterAt(S, hx, hz) : -1e9), z: hz, nx: 0, ny: 1, nz: 0, stuff: st, ground: true };
    }
    let hit = B && B.at(px, py, pz) && py > g + 0.25;
    if (!hit) for (const c of S.cols) if (c.tree && Math.abs(c.x - px) < 1 && Math.abs(c.z - pz) < 1 && Math.hypot(c.x - px, c.z - pz) < Math.max(c.r, 0.25)) { hit = true; break; }
    if (!hit && S.indoor) { const b = S.bounds; if (px < b.x0 - 0.6 || px > b.x1 + 0.6 || pz < b.z0 - 0.6 || pz > b.z1 + 0.6 || py > (S.ceil || 4)) hit = true; }
    if (hit) {
      // face the round back the way it came, squared to whichever side is open
      let nx = -dx, nz = -dz; const c = B ? B.c : 0.3;
      if (B && B.at(px, py, pz)) { const ox = !B.at(px - Math.sign(dx) * c * 1.5, py, pz), oz = !B.at(px, py, pz - Math.sign(dz) * c * 1.5); if (ox && !oz) { nx = -Math.sign(dx); nz = 0; } else if (oz && !ox) { nx = 0; nz = -Math.sign(dz); } }
      const l = Math.hypot(nx, nz) || 1;
      return { x: px - dx * 0.15, y: py, z: pz - dz * 0.15, nx: nx / l, ny: 0.1, nz: nz / l, stuff: stuffAt(S, px, py, pz) };
    }
  }
  return null;
}

// ---------------------------------------------------------------- solid debris
class Debris {
  constructor(max) {
    this.max = max; this.list = [];
    const g = new THREE.IcosahedronGeometry(1, 0), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 0.75 + 0.35 * Math.abs(Math.sin(x * 12.9 + y * 78.2 + z * 37.7)); P.setXYZ(i, x * k, y * k * 0.8, z * k); }
    g.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(g, finish(new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true })), max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.setColorAt(0, new THREE.Color()); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.castShadow = (quality().detail || 0) > 1; this.mesh.userData.own = true;
    const c = new THREE.CylinderGeometry(0.008, 0.008, 0.05, 6);
    this.brass = new THREE.InstancedMesh(c, finish(new THREE.MeshStandardMaterial({ color: 0xd8a848, roughness: 0.3, metalness: 1 })), 40);
    this.brass.count = 0; this.brass.frustumCulled = false; this.brass.userData.own = true; this.shells = [];
    this.M = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(); this.c = new THREE.Color();
  }
  add(o) { const L = o.brass ? this.shells : this.list; if (L.length >= (o.brass ? 40 : this.max)) L.shift(); L.push({ rx: Math.random() * 6, ry: Math.random() * 6, spin: 10, t: 0, life: 4, long: 1, rest: false, ...o }); }
  step(L, mesh, dt, ground) {
    let n = 0;
    for (const d of L) {
      d.t += dt; if (d.t > d.life) continue;
      if (!d.rest) {
        d.vy -= 14 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.rx += d.spin * dt; d.ry += d.spin * 0.7 * dt;
        const g = ground(d.x, d.z) + d.s * 0.5;
        if (d.y < g) { d.y = g; if (d.vy < -2) { d.vy *= -0.3; d.vx *= 0.5; d.vz *= 0.5; d.spin *= 0.5; } else { d.rest = true; if (d.brass) d.rx = Math.PI / 2; } }
      }
      const k = Math.min(1, (d.life - d.t) * 2) * d.s;
      this.q.setFromEuler(this.e.set(d.rx, d.ry, 0)); this.M.compose(this.p.set(d.x, d.y, d.z), this.q, d.brass ? this.s.setScalar(k) : this.s.set(k * (d.long > 1 ? 0.4 : 1), k * (d.long > 1 ? 0.4 : 1), k * d.long));
      mesh.setMatrixAt(n, this.M); if (!d.brass) mesh.setColorAt(n, this.c.setRGB(d.c[0], d.c[1], d.c[2]));
      L[n++] = d;
    }
    L.length = n; mesh.count = n; mesh.visible = n > 0;
    if (n) { mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
  }
  update(dt, ground) { if (this.list.length || this.mesh.count) this.step(this.list, this.mesh, dt, ground); if (this.shells.length || this.brass.count) this.step(this.shells, this.brass, dt, ground); }
  clear() { this.list = []; this.shells = []; this.mesh.count = this.brass.count = 0; }
}

const _v = new THREE.Vector3();
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

export class Combat {
  constructor(world) {
    this.w = world; this.later = []; this.nades = new Map(); this.jets = [];
    const q = quality(); this.q = q.parts || 1; this.lite = !!q.lite;
    this.debris = new Debris(Math.round(160 * this.q)); this.debris.mesh.visible = this.debris.brass.visible = false;
    world.dyn.add(this.debris.mesh, this.debris.brass);
  }
  get fx() { return this.w.fx; }
  get r() { return this.w.fx.r; }
  ground = (x, z) => (this.w.set ? this.w.set.floorAt(x, z) : 0);
  n(k) { return Math.max(1, Math.round(k * this.q)); }
  after(t, f) { this.later.push({ t, f }); }
  stuff(x, z) { return underfoot(this.w.set, x, z); }
  // dust takes some of the colour of the ground it came from
  tone(name) {
    const s = STUFF[name], S = this.w.set;
    if (!S?.land || !['sand', 'earth', 'grass', 'mud'].includes(name)) return s;
    const key = name; this.tones ||= {};
    if (!this.tones[key]) { const g = groundColor(S.land.layers?.[0] || 'grass', S.land.albedo), l = (g[0] + g[1] + g[2]) / 3 || 0.1, t = g.map(v => v / l * 0.4); this.tones[key] = { ...s, dust: mixc(s.dust, name === 'grass' ? s.dust : t, 0.35) }; }
    return this.tones[key];
  }

  // where a held gun's barrel ends
  muzzleOf(a, x, z, dx, dz, out = _v) {
    const it = a?.item;
    if (it && a.ready && it.parent === a.root && it.geometry?.boundingBox) {
      const b = it.geometry.boundingBox; a.root.updateMatrixWorld(true);
      out.set(0, b.max.y - 0.04, b.max.z); it.localToWorld(out);
      if (Math.hypot(out.x - x, out.z - z) < 1.6 && out.y - a.y > 0.8) return out;
    }
    return out.set(x + dx * 0.8 - dz * 0.15, this.w.h(x, z) + 1.4, z + dz * 0.8 + dx * 0.15);
  }

  // e: {x,z,tx,tz,mine,ally,hit}. `a` is the shooter.
  shot(e, a, heavy = false) {
    const w = this.w, r = this.r, S = w.set; let dx = e.tx - e.x, dz = e.tz - e.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    const m = this.muzzleOf(a, e.x, e.z, dx, dz).clone();
    let tx = e.tx, ty = w.h(e.tx, e.tz) + (e.hit ? r.range(1.05, 1.45) : 1.2), tz = e.tz, hit = null;
    if (!e.hit) {
      // a miss carries on into whatever lies behind, or kicks up the ground nearby
      const reach = e.mine ? r.range(14, 40) : L + r.range(-3, 7), gx = e.x + dx * reach, gz = e.z + dz * reach;
      const drop = e.mine ? (r() < 0.6 ? r.range(0, 0.6) : r.range(1, 2.2)) : r() < 0.8 ? 0 : r.range(0.5, 1.6);
      let vx = gx - m.x, vy = this.ground(gx, gz) + drop - m.y, vz = gz - m.z; const l = Math.hypot(vx, vy, vz); vx /= l; vy /= l; vz /= l;
      hit = trace(S, m.x, m.y, m.z, vx, vy, vz, 60);
      if (hit) { tx = hit.x; ty = hit.y; tz = hit.z; } else { tx = m.x + vx * 60; ty = m.y + vy * 60; tz = m.z + vz * 60; }
    } else { tx -= dx * 0.2; tz -= dz * 0.2; }
    let ux = tx - m.x, uy = ty - m.y, uz = tz - m.z; const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
    const small = a?.held === 'pistol';
    this.fx.muzzle(m.x, m.y, m.z, ux, uy, uz, small ? 0.7 : heavy ? 1.3 : 1);
    this.count = (this.count || 0) + 1;
    const friend = e.mine || e.ally, show = !friend || heavy ? this.count % 2 === 0 || !e.mine : this.count % 3 === 0 || small;
    const col = friend ? [9, 5, 1.8] : [10, 2.6, 0.9];
    const t = show ? this.fx.tracer(m.x, m.y, m.z, tx, ty, tz, col, T.tracerMps) : (this.fx.tracer(m.x, m.y, m.z, tx, ty, tz, scale(col, 0.12), T.tracerMps));
    if (hit) this.after(t, () => this.impact(hit, ux, uy, uz));
    if (e.hit) this.lastDir = [ux, uz];
    // spent brass
    if (!this.lite && a && (e.mine || r() < 0.5) && Math.hypot(m.x - w.cam.position.x, m.z - w.cam.position.z) < 20) {
      const bx = m.x - ux * 0.5, bz = m.z - uz * 0.5;
      this.debris.add({ brass: true, x: bx, y: m.y, z: bz, vx: -uz * r.range(1.5, 2.5) - ux * 0.3, vy: r.range(1.8, 2.8), vz: ux * r.range(1.5, 2.5) - uz * 0.3, s: 1.3, life: 6, spin: 25 });
    }
    return hit;
  }

  chips(x, y, z, nx, ny, nz, n, s, speed, size, life = 5) {
    const r = this.r; if (s.wet) return;
    for (let i = 0; i < this.n(n); i++) {
      const v = speed * r.range(0.4, 1.1), c = s.leaf && r() < 0.4 ? s.leaf : scale(s.chip, r.range(0.7, 1.3));
      this.debris.add({ x, y, z, vx: (nx + r.range(-0.6, 0.6)) * v, vy: (ny + r.range(0, 0.7)) * v, vz: (nz + r.range(-0.6, 0.6)) * v, s: size * r.range(0.5, 1.4), c, long: s.long ? 4 : 1, life: life * r.range(0.6, 1.3), spin: r.range(6, 16) });
    }
  }
  sparks(x, y, z, nx, ny, nz, n, speed = 7) {
    const r = this.r, g = this.ground(x, z);
    for (let i = 0; i < this.n(n); i++) { const v = speed * r.range(0.4, 1.3); this.fx.spawn({ k: PK.spark, x, y, z, vx: (nx + r.range(-0.7, 0.7)) * v, vy: (ny + r.range(-0.2, 0.8)) * v, vz: (nz + r.range(-0.7, 0.7)) * v, s: 0.02, s1: 0.01, life: r.range(0.2, 0.5), c: [12, 6, 2], g: 12, drag: 1.5, floor: g, streak: 0.03 }); }
  }
  plume(x, y, z, ax, ay, az, len, wid, c, life = 0.6, a = 0.8) {
    const l = Math.hypot(ax, ay, az) || 1;
    this.fx.spawn({ k: PK.plume, x, y, z, ax: [ax / l, ay / l, az / l], len: len * 0.5, len1: len, s: wid * 0.7, s1: wid, ease: true, life, c, a, fin: 0.04, hold: 0.4 });
  }

  // a round striking the world
  impact(h, dx, dy, dz) {
    const fx = this.fx, r = this.r, s = this.tone(h.stuff), { x, y, z, nx, ny, nz } = h;
    // thrown back off the surface and along the round's path
    const d = dx * nx + dy * ny + dz * nz, rx = dx - 2 * d * nx, ry = dy - 2 * d * ny, rz = dz - 2 * d * nz;
    let ox = nx + rx * 0.5, oy = ny + Math.max(ry, 0) * 0.5 + 0.3, oz = nz + rz * 0.5; const l = Math.hypot(ox, oy, oz); ox /= l; oy /= l; oz /= l;
    if (s.wet) {
      this.plume(x, y, z, ox * 0.3, 1, oz * 0.3, r.range(1.2, 2), 0.35, s.dust, 0.7, 0.85);
      for (let i = 0; i < this.n(10); i++) fx.spawn({ k: PK.drop, x, y, z, vx: r.range(-1.2, 1.2), vy: r.range(2.5, 5.5), vz: r.range(-1.2, 1.2), s: 0.02, life: 0.8, c: [0.9, 0.95, 1], a: 0.7, g: 12 });
      fx.spawn({ k: PK.ring, flat: true, add: true, x, y: y + 0.03, z, s: 0.1, s1: 0.9, life: 1, c: [0.3, 0.33, 0.35], hold: 0, ease: true });
      return;
    }
    if (s.spark) { this.sparks(x, y, z, ox, oy, oz, 10 * s.spark, 7); fx.spawn({ x, y, z, s: 0.3, s1: 0.15, life: 0.08, c: [8, 4.5, 1.8], hold: 0, fin: 0.01 }); if (r() < 0.25 * s.spark) fx.tracer(x, y, z, x + rx * 12 + r.range(-3, 3), y + Math.abs(ry) * 12 + r.range(1, 5), z + rz * 12 + r.range(-3, 3), [6, 3, 1], 120); }
    const k = 0.5 + s.soft;
    if (s.soft > 0.2) {
      const core = h.stuff === 'snow' ? s.dust : mixc(s.chip, s.dust, 0.45);
      this.plume(x, y, z, ox, oy + 0.6, oz, r.range(1.1, 1.7) * k, 0.5 * k, core, r.range(0.6, 0.9), 1);
      if (s.soft > 0.6) this.plume(x, y, z, ox + r.range(-0.5, 0.5), oy + 0.4, oz + r.range(-0.5, 0.5), r.range(0.8, 1.2) * k, 0.4 * k, s.dust, 0.7, 0.9);
    }
    for (let i = 0; i < this.n(2 + 2 * s.soft); i++) { const v = r.range(0.8, 2.6); fx.spawn({ k: PK.smoke, x: x + nx * 0.1, y: y + ny * 0.15, z: z + nz * 0.1, vx: ox * v + r.range(-0.4, 0.4) + 0.3, vy: oy * v + 0.2, vz: oz * v + r.range(-0.4, 0.4), drag: 2.5, s: 0.15, s1: r.range(0.6, 1.1) * k, ease: true, life: r.range(1.2, 2.4), c: s.dust, a: 0.75 * Math.min(1, 0.5 + s.soft), thick: true, spin: r.range(-0.8, 0.8) }); }
    this.chips(x, y + 0.05, z, ox, oy, oz, 3 + 5 * s.soft, s, 4, s.long ? 0.03 : 0.035);
    if (h.ground && FEEL.decals) fx.spawn({ k: PK.pit, x, y: y + 0.03, z, s: 0.16 + 0.14 * s.soft, life: 25, c: scale(s.dust, 0.7), a: 0.85, fin: 0.002, hold: 0.8 });
  }

  // a round or a blow landing on someone: dust beaten out of their clothes
  struck(x, y, z, melee, power = 1) {
    const fx = this.fx, r = this.r, [dx, dz] = this.lastDir || [0, 1], yy = y + r.range(1.1, 1.45);
    if (melee) {
      for (let i = 0; i < this.n(16 * power); i++) fx.spawn({ k: PK.drop, x: x - dx * 0.2, y: yy + 0.1, z: z - dz * 0.2, vx: dx * r.range(1, 4) + r.range(-1.8, 1.8), vy: r.range(0, 3), vz: dz * r.range(1, 4) + r.range(-1.8, 1.8), s: 0.02, life: r.range(0.3, 0.55), c: [1.6, 1.6, 1.6], a: 1, g: 10, streak: 0.03 });
      for (let i = 0; i < this.n(4); i++) fx.spawn({ k: PK.smoke, x: x + dx * 0.1, y: yy, z: z + dz * 0.1, vx: dx * 2.5 + r.range(-1.2, 1.2), vy: r.range(-0.4, 1.2), vz: dz * 2.5 + r.range(-1.2, 1.2), drag: 4, s: 0.2, s1: 0.6 * power, ease: true, life: 0.6, c: [0.75, 0.7, 0.62], a: 0.45, thick: true });
      fx.spawn({ x: x - dx * 0.25, y: yy, z: z - dz * 0.25, s: 0.35, s1: 0.7 * power, life: 0.14, c: [2, 1.7, 1.3], a: 0.45 * this.w.flashK, hold: 0, fin: 0.01 });
      this.scuff(x, z, 0.35 * power, dx, dz);
      return;
    }
    this.plume(x - dx * 0.15, yy, z - dz * 0.15, -dx * 0.6 + r.range(-0.4, 0.4), 0.5, -dz * 0.6 + r.range(-0.4, 0.4), 0.8, 0.3, [0.5, 0.45, 0.38], 0.4, 0.9);
    for (let i = 0; i < this.n(3); i++) fx.spawn({ k: PK.smoke, x: x - dx * 0.2, y: yy, z: z - dz * 0.2, vx: dx * r.range(-1, 2.5) + r.range(-0.6, 0.6), vy: r.range(0, 1), vz: dz * r.range(-1, 2.5) + r.range(-0.6, 0.6), drag: 4, s: 0.1, s1: 0.45, ease: true, life: r.range(0.4, 0.7), c: [0.55, 0.5, 0.42], a: 0.7, thick: true });
    for (let i = 0; i < this.n(5); i++) fx.spawn({ k: PK.flake, x, y: yy, z, vx: dx * r.range(1, 4) + r.range(-1.5, 1.5), vy: r.range(0, 3), vz: dz * r.range(1, 4) + r.range(-1.5, 1.5), s: 0.018, life: 0.5, c: [0.3, 0.27, 0.2], g: 10, spin: 12 });
    fx.spawn({ x: x - dx * 0.25, y: yy, z: z - dz * 0.25, s: 0.16, s1: 0.25, life: 0.07, c: [3, 2.2, 1.4], a: 0.6, hold: 0, fin: 0.01 });
  }

  // dust scuffed up by feet or a falling body
  scuff(x, z, k = 1, dx = 0, dz = 0) {
    const name = this.stuff(x, z), s = this.tone(name), y = this.ground(x, z), r = this.r, fx = this.fx;
    if (s.wet) { for (let i = 0; i < this.n(8 * k); i++) fx.spawn({ k: PK.drop, x, y: waterAt(this.w.set, x, z), z, vx: r.range(-1.5, 1.5) + dx, vy: r.range(1.5, 3.5), vz: r.range(-1.5, 1.5) + dz, s: 0.02, life: 0.6, c: [0.9, 0.95, 1], a: 0.6, g: 12 }); fx.spawn({ k: PK.ring, flat: true, add: true, x, y: waterAt(this.w.set, x, z) + 0.03, z, s: 0.2, s1: 1, life: 0.9, c: [0.25, 0.28, 0.3], hold: 0, ease: true }); return; }
    const amt = name === 'grass' ? 0.5 : Math.max(s.soft, name === 'metal' ? 0.15 : 0.4);
    for (let i = 0, n = this.n(9 * k * (0.5 + amt)); i < n; i++) {
      const a = r() * 6.28, v = r.range(0.6, 1.8) * k;
      fx.spawn({ k: PK.smoke, x: x + Math.cos(a) * 0.3, y: y + 0.15, z: z + Math.sin(a) * 0.3, vx: Math.cos(a) * v + dx * 1.5, vy: r.range(0.2, 0.7), vz: Math.sin(a) * v + dz * 1.5, drag: 2.5, s: 0.3, s1: r.range(0.7, 1.2) * (0.6 + k * 0.5), ease: true, life: r.range(0.9, 1.7), c: s.dust, a: 0.5 * Math.min(1, amt + 0.2), thick: true, spin: r.range(-0.6, 0.6) });
    }
    if (s.soft > 0.6 && k >= 0.8) this.chips(x, y + 0.1, z, dx * 0.5, 0.8, dz * 0.5, 5 * k, s, 2.5, 0.025, 2);
  }
  fell(x, z, a) { this.after(T.bodyFallS, () => { const e = a?.ready ? a.eyes() : null; if (e) this.scuff((e.x + a.x) / 2, (e.z + a.z) / 2, 1.2); else this.scuff(x, z, 1.2); }); }

  // a charge bursting on the ground
  blast(x, z, k = 0.7) {
    const fx = this.fx, r = this.r, name = this.stuff(x, z), s = this.tone(name), y = s.wet ? waterAt(this.w.set, x, z) : this.ground(x, z), K = k * 1.5;
    if (s.wet) {
      fx.flash(x, y + 1, z, 40, 0.3, 0xffc090, 14);
      for (let i = 0; i < this.n(7); i++) this.plume(x + r.range(-0.5, 0.5), y, z + r.range(-0.5, 0.5), r.range(-0.25, 0.25), 1, r.range(-0.25, 0.25), r.range(5, 9) * K, 1.6 * K, s.dust, r.range(1.2, 1.8), 0.9);
      fx.burst(x, y + 1, z, 50, { k: PK.drop, speed: 9, up: 0.9, s: 0.04, s1: 0.03, life: 1.6, c: [0.9, 0.95, 1], a: 0.7, g: 12 });
      fx.burst(x, y + 2, z, 10, { k: PK.smoke, speed: 3, up: 0.5, s: 1, s1: 3.5, ease: true, life: 2.5, c: s.dust, a: 0.5, drag: 1.5 });
      for (let i = 0; i < 3; i++) fx.spawn({ k: PK.ring, flat: true, add: true, x, y: y + 0.05, z, s: 0.5, s1: 4 + i * 2, life: 1.5 + i * 0.5, c: [0.4, 0.45, 0.5], hold: 0, ease: true });
      return;
    }
    const earthy = s.soft > 0.5, soot = earthy ? mixc(scale(s.dust, 0.55), [0.08, 0.07, 0.06], name === 'snow' ? 0.25 : 0.45) : [0.07, 0.062, 0.056];
    fx.explode(x, y, z, k, { dust: s.dust, clod: s.chip, fire: s.fire, soot, bare: true });
    // the ground itself goes up in a crown of dark jets
    const jets = this.n(earthy ? 9 : 6), dark = name === 'snow' ? s.dust : mixc(s.chip, s.dust, 0.25);
    for (let i = 0; i < jets; i++) {
      const a = i / jets * 6.28 + r(), lean = i ? r.range(0.15, 0.7) : 0;
      this.plume(x + Math.cos(a) * 0.4, y, z + Math.sin(a) * 0.4, Math.cos(a) * lean, 1, Math.sin(a) * lean, r.range(3.5, 7) * K * (earthy ? 1 : 0.7), r.range(1.4, 2.4) * K, i % 3 ? dark : s.dust, r.range(1.1, 1.8), 1);
    }
    // a column that hangs and drifts
    for (let i = 0, n = this.n(8); i < n; i++) { const h = i / n; fx.spawn({ k: PK.smoke, x: x + r.range(-0.6, 0.6), y: y + 0.5 + h * 3 * K, z: z + r.range(-0.6, 0.6), vx: r.range(-0.8, 0.8) + 0.6, vy: r.range(1, 3) * (0.5 + h), vz: r.range(-0.8, 0.8), drag: 0.8, s: 0.8 * K, s1: r.range(2.2, 3.4) * K, ease: true, life: r.range(4, 6.5), c: mixc(s.dust, soot, r.range(0.3, 0.9)), a: 0.85, thick: true, fin: 0.06, hold: 0.35, spin: r.range(-0.3, 0.3) }); }
    this.chips(x, y + 0.3, z, 0, 1.1, 0, earthy ? 40 : 26, s, 9 * K, 0.06, 10);
    this.chips(x, y + 0.3, z, 0, 1.2, 0, 8, s, 7 * K, 0.11, 14);
    if (FEEL.decals) fx.spawn({ k: PK.pit, x, y: y + 0.05, z, s: 2.4 * K, life: 60, c: scale(s.dust, 0.5), a: 0.8, fin: 0.003, hold: 0.85 });
    // smoke seeps from the crater for a while
    if (name !== 'snow') this.jets.push({ x, y: y + 0.2, z, t: 5, acc: 0, kind: 'seep', c: soot });
  }

  // scalding steam from a split pipe
  steam(x, z, warn = false) {
    const y = this.ground(x, z), r = this.r, a = r() * 6.28;
    this.jets.push({ x, y: y + (warn ? 0.3 : 0.6), z, t: warn ? 1.3 : 1.1, acc: 0, kind: warn ? 'hiss' : 'steam', dx: Math.cos(a) * 0.5, dz: Math.sin(a) * 0.5 });
    if (!warn) { this.sparks(x, y + 0.6, z, 0, 1, 0, 14, 5); this.fx.flash(x, y + 1, z, 10, 0.2, 0xffd0a0, 6); }
  }
  // something heavy on its way down
  incoming(x, z, t) {
    const y = this.ground(x, z), fall = Math.min(0.4, t), r = this.r, a = r() * 6.28, h = 30, off = 10;
    this.after(t - fall, () => {
      const sx = x + Math.cos(a) * off, sz = z + Math.sin(a) * off, L = Math.hypot(off, h), ax = [(x - sx) / L, -h / L, (z - sz) / L], v = L / fall;
      this.fx.spawn({ k: PK.tracer, x: sx - ax[0] * 8, y: y + h - ax[1] * 8, z: sz - ax[2] * 8, vx: ax[0] * v, vy: ax[1] * v, vz: ax[2] * v, ax, len: 8, s: 0.09, life: fall, c: [8, 4, 1.6], hold: 0.95, fin: 0.01 });
      for (let i = 0; i < this.n(10); i++) { const d = i / 10 * L; this.after(d / v, () => this.fx.spawn({ k: PK.smoke, x: sx + ax[0] * d, y: y + h + ax[1] * d, z: sz + ax[2] * d, s: 0.15, s1: 0.6, life: 1.2, c: [0.5, 0.48, 0.46], a: 0.5, thick: true })); }
    });
  }

  // thrown charges, tumbling end over end
  lob(list) {
    for (const n of list) {
      let o = this.nades.get(n);
      if (!o) {
        if (!this.nadeG) { this.nadeG = new THREE.SphereGeometry(0.06, 10, 8).scale(1, 1.3, 1); this.nadeM = finish(new THREE.MeshStandardMaterial({ color: 0x3c4430, roughness: 0.6, metalness: 0.3 })); }
        o = new THREE.Mesh(this.nadeG, this.nadeM); o.castShadow = true; o.userData.shared = true; o.scale.setScalar(1.8); this.w.dyn.add(o); this.nades.set(n, o);
      }
      const at = (t, v) => { const x = n.x + (n.tx - n.x) * t, z = n.z + (n.tz - n.z) * t; return v.set(x, this.w.h(x, z) + 1.5 * (1 - t) + Math.sin(t * Math.PI) * 4 + 0.1, z); };
      const t0 = o.userData.t ?? n.t; o.userData.t = n.t; at(n.t, o.position); o.rotation.set(n.t * 14, n.t * 5, 0);
      const steps = Math.min(6, Math.ceil((n.t - t0) / 0.012));
      for (let i = 1; i <= steps; i++) { const v = at(t0 + (n.t - t0) * i / steps, _v); this.fx.spawn({ k: PK.smoke, x: v.x, y: v.y, z: v.z, s: 0.07, s1: 0.2, life: 0.4, c: [0.7, 0.7, 0.7], a: 0.25, thick: true }); }
      if (steps) { const v = o.position; this.fx.spawn({ k: PK.spark, x: v.x, y: v.y, z: v.z, vx: this.r.range(-1, 1), vy: this.r.range(-1, 1), vz: this.r.range(-1, 1), s: 0.025, s1: 0.01, life: 0.15, c: [8, 4, 1.2] }); }
    }
    if (this.nades.size) for (const [n, o] of this.nades) if (!list.includes(n)) { o.removeFromParent(); this.nades.delete(n); }
  }

  update(dt) {
    if (this.later.length) { const due = []; this.later = this.later.filter(l => ((l.t -= dt) <= 0 ? (due.push(l), false) : true)); for (const l of due) l.f(); }
    if (this.jets.length) {
      const fx = this.fx, r = this.r;
      for (const j of this.jets) {
        j.t -= dt; const rate = { seep: 5, hiss: 14, steam: 45 }[j.kind] * this.q; j.acc += dt * rate;
        while (j.acc > 1) {
          j.acc--;
          if (j.kind === 'seep') fx.spawn({ k: PK.smoke, x: j.x + r.range(-0.6, 0.6), y: j.y, z: j.z + r.range(-0.6, 0.6), vx: 0.5, vy: r.range(0.8, 1.6), s: 0.4, s1: 1.8, life: 3, c: mixc(j.c, [0.3, 0.3, 0.3], 0.4), a: 0.35 * clamp(j.t / 3, 0, 1), fin: 0.2, spin: 0.3 });
          else {
            const big = j.kind === 'steam', v = big ? r.range(6, 11) : r.range(1.5, 3), sp = big ? 0.45 : 0.15;
            fx.spawn({ k: PK.smoke, x: j.x, y: j.y, z: j.z, vx: (j.dx + r.range(-sp, sp)) * v, vy: v * (big ? 0.7 : 1), vz: (j.dz + r.range(-sp, sp)) * v, drag: big ? 3.5 : 2, s: big ? 0.25 : 0.08, s1: big ? r.range(1.4, 2.2) : 0.6, ease: true, life: big ? r.range(1, 1.8) : 0.8, c: [0.9, 0.92, 0.95], a: big ? 0.6 : 0.4, thick: true, spin: r.range(-1, 1) });
            if (big && r() < 0.5) { const a = r() * 6.28; fx.spawn({ k: PK.smoke, x: j.x, y: j.y - 0.3, z: j.z, vx: Math.cos(a) * 5, vy: 0.5, vz: Math.sin(a) * 5, drag: 3, s: 0.3, s1: 1.4, ease: true, life: 1.3, c: [0.85, 0.87, 0.9], a: 0.4 }); }
            if (big && r() < 0.4) fx.spawn({ k: PK.drop, x: j.x, y: j.y, z: j.z, vx: r.range(-3, 3), vy: r.range(2, 6), vz: r.range(-3, 3), s: 0.015, life: 0.6, c: [1, 1, 1], a: 0.6, g: 10 });
          }
        }
      }
      this.jets = this.jets.filter(j => j.t > 0);
    }
    this.debris.update(dt, this.ground);
  }
  dispose() { this.nadeG?.dispose(); this.nadeM?.dispose(); this.later = []; this.jets = []; }
}
