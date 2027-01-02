// Pieces shared by several scenes.
import { V3, THREE } from '../view.js';
import { Props, Troy, gate, shield, cavern, holo, SUN, COLD, RED, TEAL } from '../gfx/kit.js';
import { rng, clamp, damp } from '../util.js';

export const PLATES = new Set(['woods', 'farm', 'field', 'winter', 'pub', 'dinner', 'diner', 'hearing', 'con', 'studio', 'city', 'clinic', 'hangar', 'works', 'port', 'mine', 'store']);
export const ROOMS = new Set(['control', 'warroom', 'office', 'hold', 'bar', 'lounge', 'bridge', 'lair', 'cabin', 'aug']);
const ENV = { woods: 'day', farm: 'day', winter: 'overcast', port: 'overcast', field: 'night', city: 'dusk', bar: 'neon', aug: 'neon', control: 'studio', warroom: 'studio', office: 'studio', lounge: 'studio' };
const rad = d => d * Math.PI / 180;

export const isPlate = n => PLATES.has(n) || ROOMS.has(n);
// A photographed or pre-rendered backdrop.
export function plateLook(n, o = {}) {
  const room = ROOMS.has(n), night = n === 'field';
  return { kind: 'plate', src: `p/${n}.webp`, win: room ? [0, rad(-2), rad(60), rad(34)] : [0, 0, rad(75), rad(42)], env: [ENV[n] || (room ? 'hangar' : 'studio'), night ? 0.15 : 0.6],
    sun: [-0.5, 0.7, 0.5], sunCol: night ? [0.5, 0.6, 1] : room ? [1.6, 1.6, 1.7] : [3, 2.8, 2.6], key: [0.12, 0.12, 0.14, 0.8], envGain: 1.2, gain: 1, grade: { flare: 0, rays: 0, vig: 0.35, exp: 1 }, ...o };
}
// Vertical field of view that keeps the view inside the plate, allowing for an off-centre projection.
export function plateFov(S, want = 50, fill = 0.85) {
  const w = S.look?.win || [0, 0, 1, 0.6], asp = S.w / S.h, ky = 1 + 2 * Math.abs(S.shift[1]) / S.h, kx = 1 + 2 * Math.abs(S.shift[0]) / S.w;
  const tv = Math.tan(w[3] * fill) / ky, th = Math.tan(Math.min(1.4, w[2] * 0.95)) / asp / kx;
  return Math.min(want, 2 * Math.atan(Math.min(tv, th)) * 180 / Math.PI);
}

export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
export const aimAt = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z; return [yawTo(dx, dz), Math.atan2(dy, Math.hypot(dx, dz))]; };

// A beam of concentrated sunlight with a hot spot where it lands.
export function sunbeam(fx, a, b, w, k = 1, seed = 0, col = SUN) {
  fx.beam(a.x, a.y, a.z, b.x, b.y, b.z, w, col, k, seed);
  fx.sprite(b.x, b.y, b.z, w * 5, col[0] * 0.5 * k, col[1] * 0.5 * k, col[2] * 0.5 * k, 1, 6, seed);
}
// A field of drifting rocks around a point.
export function field(n, seed, r0, r1, flat = 0.3, s0 = 2, s1 = 12, c = V3()) {
  const r = rng(seed); return Array.from({ length: n }, (_, i) => { const a = r() * 6.283, d = r0 + (r1 - r0) * Math.sqrt(r()); return { v: i, x: c.x + Math.cos(a) * d, y: c.y + (r() - 0.5) * 2 * d * flat, z: c.z + Math.sin(a) * d, r: s0 + (s1 - s0) * r() ** 3, a: r() * 6, s: (r() - 0.5) * 0.2 }; });
}
export function drawField(S, F, o) { for (const f of F) S.rock(f.v, f.x, f.y, f.z, f.r, f.a + S.time * f.s, f.a * 2 + S.time * f.s, o); }

// Ships crossing the distance.
export function traffic(n, seed, names, R = 2000, c = V3()) {
  const r = rng(seed); return Array.from({ length: n }, (_, i) => ({ n: names[i % names.length], a: r() * 6.283, d: R * r.range(0.6, 1.3), y: c.y + r.range(-0.2, 0.2) * R, s: r.range(0.01, 0.03) * (r() < 0.5 ? -1 : 1), size: R * r.range(0.015, 0.04), c }));
}
export function drawTraffic(S, L) {
  for (const t of L) { const a = t.a + S.time * t.s, x = t.c.x + Math.cos(a) * t.d, z = t.c.z + Math.sin(a) * t.d, dx = -Math.sin(a) * Math.sign(t.s), dz = Math.cos(a) * Math.sign(t.s); S.ship(t.n, x, t.y, z, t.size, yawTo(dx, dz), 0, 0, { thrust: 0.8 }); }
}

// A loose swarm of mirrors facing a direction.
export function swarm(n, seed, c, spread, size) {
  const r = rng(seed); return Array.from({ length: n }, (_, i) => { const k = Math.sqrt((i + 0.5) / n) * spread, a = i * 2.39996; return { x: c.x + Math.cos(a) * k, y: c.y + Math.sin(a) * k * 0.6, z: c.z + r.range(-0.2, 0.2) * spread, r: size * r.range(0.8, 1.2), p: r() * 6 }; });
}

// Inside Troy.
export class Bay {
  static need = ['constitution', 'tug', 'myrmidon', 'claw', 'yard', 'vda'];
  constructor(S, R = 4000) {
    this.S = S; this.R = R; this.shell = cavern(S, R); this.lit = 1;
    this.orb = new Props(S, 'ball', { col: [0.25, 0.45, 1], rough: 0.05, metal: 0.3, sss: [0.3, 0.5, 1], sssK: 2, wear: 0 }, 1);
    this.glow = shield(S, [0.25, 0.45, 1]); this.glow.scale.setScalar(R * 0.075);
    const r = rng(8);
    this.yards = Array.from({ length: 14 }, (_, i) => { const a = i / 14 * 6.283 + r() * 0.3, l = r.range(-0.3, 0.3); return { d: V3(Math.cos(a) * Math.cos(l), Math.sin(l), Math.sin(a) * Math.cos(l)), s: R * r.range(0.04, 0.08), a: r() * 6 }; });
    this.ships = traffic(S.R.q.lod > 1 ? 22 : 12, 4, ['tug', 'myrmidon', 'tug', 'constitution', 'tug'], R * 0.55);
    this.lanes = Array.from({ length: 4 }, (_, i) => { const a = i * 1.57 + 0.6; return [V3(Math.cos(a) * R * 0.5, R * (0.45 - i * 0.05), Math.sin(a) * R * 0.5), V3(Math.cos(a + 2) * R * 0.97, -R * 0.2 + i * R * 0.12, Math.sin(a + 2) * R * 0.97)]; });
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion();
  }
  draw() {
    const S = this.S, R = this.R, k = this.lit, fx = S.fx, t = S.time;
    this.shell.material.uniforms.uLit.value = 0.03 + k;
    this.orb.put(0, 0, 0, R * 0.06, R * 0.06, R * 0.06, t * 0.1, 0.3, 0, [1, 1, 1], 0.05 + 5 * k);
    S.ship('claw', 0, 0, 0, R * 0.6, 0.5);
    this.glow.material.uniforms.uK.value = k * 1.2;
    fx.sprite(0, 0, 0, R * 0.6, 0.05 * k, 0.1 * k, 0.3 * k); fx.sprite(0, 0, 0, R * 0.2, 0.5 * k, 0.9 * k, 2.2 * k, 1, 6, t * 0.05);
    if (k > 0.05) { fx.addLight(0, R * 0.1, 0, 8 * k, 11 * k, 20 * k, R * 1.2); fx.beam(0, R, 0, 0, R * 0.06, 0, R * 0.004, SUN, 0.6 * k); }
    for (const y of this.yards) {
      this.q.setFromUnitVectors(UPV, y.d.clone().negate()); this.m4.compose(y.d.clone().multiplyScalar(R * 0.975), this.q, ONE);
      S.ship('yard', 0, 0, 0, y.s, 0, 0, 0, { m: this.m4, glow: 0.2 + k });
    }
    // laser lanes strung with red marker lights
    this.lanes.forEach(([a, b], i) => {
      const [yw, pt] = aimAt(a, b); S.ship('vda', a.x, a.y, a.z, R * 0.025, yw, pt, 0, { glow: k });
      for (let j = 1; j < 16; j++) { const u = j / 16; fx.sprite(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u + 40, a.z + (b.z - a.z) * u, 22, 3, 0.2, 0.1, (0.4 + 0.6 * Math.max(0, Math.sin(t * 3 - j * 0.6))) * (0.3 + k)); }
      if (i % 2 === 0 && k > 0.5) { sunbeam(fx, a, b, 8, 0.7, i); fx.sprite(b.x * 0.99, b.y * 0.99, b.z * 0.99, 200, 2, 1, 0.4); }
    });
    drawTraffic(S, this.ships);
  }
}
const UPV = V3(0, 1, 0), ONE = V3(1, 1, 1);
export { Troy, gate, shield, holo, SUN, COLD, RED, TEAL, clamp, damp, THREE };

// One rock or cast body with its own material, so it can carry a heat field, a hot spot or a shaft.
export function body(S, o = {}, geo = S.sphere) {
  const mat = S.rockMat(o), b = S.own(geo, mat, 1), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  return { u: mat.uniforms, m, draw(x, y, z, sx, sy = sx, sz = sx, yaw = 0, pitch = 0, roll = 0, p = {}) {
    m.compose(V3(x, y, z), q.setFromEuler(e.set(pitch, yaw, roll, 'YXZ')), V3(sx, sy, sz)); const t = p.tint || [1, 1, 1];
    b.push(m, p.heat || 0, p.flash || 0, p.round || 0, p.metal || 0, t[0], t[1], t[2], p.k || 1.2);
  } };
}

// A room behind close work: the plate is softened so the subject stands out.
export async function room(sc, set, o = {}) {
  const S = sc.S; await S.setLook(plateLook(set, { blur: 2.5, gain: 0.75, fog: [0.02, 0.02, 0.025, 0.004], vol: [0, 60, 0, 0.004], ...o }));
  S.cam.near = 0.1; S.cam.far = 400; sc.plate = true;
}
// Camera distance for a w by h subject in front of a plate, keeping the view inside the plate.
export function roomCam(sc, w, h, pitch = 0.5, yaw = 0, cy = 0, cz = 0, want = 42) {
  const fov = plateFov(sc.S, want), D = sc.fit(w, h, fov);
  sc.cam(Math.sin(yaw) * Math.cos(pitch) * D, cy + Math.sin(pitch) * D, cz + Math.cos(yaw) * Math.cos(pitch) * D, 0, cy, cz, fov); return D;
}
// Scattered small parts that make a surface look used.
export function clutter(n, seed, x0, x1, z0, z1, s0, s1) { const r = rng(seed); return Array.from({ length: n }, () => ({ x: r.range(x0, x1), z: r.range(z0, z1), s: r.range(s0, s1), a: r() * 6.28, k: r(), h: r.range(0.4, 1.6) })); }
