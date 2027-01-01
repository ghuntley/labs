// Per-sector scenery: sky, light, grade, terrain, asteroids, clouds and distant fleets.
import * as THREE from './three.js';
import { makeSky } from './sky.js';
import { surfaceMaterial, Batch } from './surface.js';
import { makePuffs, makeColumns, rng32 } from './fx.js';
import { Terrain } from './terrain.js';
import { all, tex, tiled, cube, raw, model } from './lib.js';
import { SECTORS, COAST, rocksOf } from '../../core/world.js';

const U = v => ({ value: v });
const C3 = (r, g, b) => new THREE.Color(r, g, b);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

export const LOOKS = {
  coast: {
    sun: [-0.78, 0.52, -0.34], sunCol: [4.2, 3.95, 3.6], envGain: 1.4, key: [0.10, 0.12, 0.14, 0.4],
    zenith: [0.06, 0.11, 0.18], horizon: [0.22, 0.28, 0.33], fog: [0.15, 0.20, 0.24], fogSun: [0.17, 0.155, 0.13],
    fogD: 0.00015, fogFall: 0.0006,
    sea: [0.05, 0.12, 0.13], deep: [0.022, 0.048, 0.062],
    grade: { exp: 1.05, bloom: 0.05, sat: 0.9, con: 1.02, vig: 0.32, grain: 0.022, lift: [0.06, 0.08, 0.088], shadow: [0.9, 1.0, 1.08], high: [1.04, 1.02, 0.97], rays: 0.2, flare: 0.3 },
    fleet: [['destroyer', -2600, 2600, -6500, 2.2, 1.6], ['cruiser', 4200, 2200, 5200, 0.6, 1.3]],
  },
  drift: {
    sun: [-0.9, 0.4, -0.2], sunCol: [5.0, 4.5, 4.0], envGain: 2.4, key: [0.10, 0.11, 0.14, 1.2], sky: 'sky0.webp', skyMax: 3, skyGain: 0.36, skyYaw: 0.5,
    grade: { exp: 1.1, bloom: 0.07, sat: 0.92, con: 1.05, vig: 0.35, grain: 0.02, lift: [0.004, 0.006, 0.012], shadow: [0.92, 1.0, 1.1], high: [1.04, 1.0, 0.96], rays: 0.5, flare: 0.8 },
    fleet: [['destroyer', 5200, 900, -7000, 2.0, 1.2], ['frigate', -5000, -600, -6000, -1.9, 1.5]],
  },
  orbit: {
    sun: [-0.7, 0.42, 0.35], sunCol: [5.4, 5.1, 4.8], envGain: 1.5, key: [0.08, 0.10, 0.14, 1.2], sky: 'sky1.webp', skyMax: 0.6, skyGain: 0.8, skyYaw: 0,
    grade: { exp: 1.05, bloom: 0.07, sat: 1.02, con: 1.05, vig: 0.32, grain: 0.018, lift: [0.003, 0.005, 0.01], shadow: [0.92, 0.98, 1.1], high: [1.03, 1.0, 0.97], rays: 0.5, flare: 0.8 },
    fleet: [['destroyer', -6500, 1400, -8000, 2.6, 1.2], ['destroyer', 7000, 2200, -9000, 3.6, 1.2], ['cruiser', -3500, 600, 6500, -0.3, 1.2]],
  },
};

export const PALETTES = {
  empire: { pal: [[.50, .52, .55], [.40, .42, .45], [.20, .21, .22], [.5, .2, .1], [1, 1, 1], [1, .92, .8]], glow: [2.5, 5, 12], win: [2.2, 2.2, 2.1] },
  rebel: { pal: [[.50, .49, .47], [.34, .35, .37], [.1, .1, .11], [.55, .16, .08], [1, 1, 1], [1, .8, .55]], glow: [3, 6, 12], win: [2.4, 1.9, 1.3] },
};

export function hullTextures() {
  return all({ a: tiled('hull_a.webp'), m: tiled('hull_m.webp'), n: tiled('hull_n.webp'), noise: tiled('noise.webp') });
}
export async function capAssets(kind) { return all({ model: model(kind), ao: tex(kind + '_ao.webp', { flip: false }) }); }

export function capMaterial(R, H, kind, A, extra = {}) {
  const P = PALETTES[kind === 'cruiser' ? 'rebel' : 'empire'];
  return surfaceMaterial(R.env, 'hull', { ...H, ...P, shadows: R.shadows, detail: R.q.detail, scale: kind === 'destroyer' ? 200 : kind === 'cruiser' ? 160 : 110, aoMap: A?.ao, aoBox: A?.model.marks.ao, ...extra });
}

export function envAssets(si) {
  const id = SECTORS[si].id, L = LOOKS[id];
  const spec = { noise: tiled('noise.webp'), hull: hullTextures() };
  for (const f of L.fleet) spec['cap_' + f[0]] = capAssets(f[0]);
  if (id === 'coast') Object.assign(spec, {
    coastH: raw('coast.bin'), coastA: tex('coast_a.webp', { srgb: true, flip: false }), coastN: tex('coast_n.webp', { flip: false }), coastM: tex('coast_m.webp', { flip: false }),
    ground: tiled('ground.webp'), rockA: tiled('rock_a.webp', true), rockN: tiled('rock_n.webp'), wave: tiled('wave.webp'), dome: tex('dome.webp'), plume: tex('plume.webp'), smoke: tex('smoke.webp'),
  });
  else {
    spec.sky = cube(L.sky);
    if (id === 'drift') Object.assign(spec, { plA: tex('giant.webp', { srgb: true, repeat: true }), plM: tex('moon.webp'), ring: tex('ring.png', { mips: false }), rocks: model('rocks'), rockA: tiled('rock_a.webp', true), rockN: tiled('rock_n.webp'), smoke: tex('smoke.webp') });
    else Object.assign(spec, { plA: tex('planet_a.webp', { srgb: true }), plM: tex('planet_m.webp') });
  }
  return all(spec);
}

export function applyGrade(R, g) {
  const u = R.post.grade;
  u.uExp.value = g.exp; u.uBloom.value = g.bloom; u.uLook.value.set(g.sat, g.con, g.vig, g.grain);
  u.uLift.value.set(...g.lift); u.uShadowTint.value.set(...g.shadow); u.uHighTint.value.set(...g.high);
  u.uFx2.value.w = g.flare; u.uFx2.value.z = 0.2; R.rayGain = g.rays;
}

export class Env {
  constructor(R, si, A) {
    this.R = R; this.si = si; this.S = SECTORS[si]; this.L = LOOKS[this.S.id]; this.A = A;
    this.group = new THREE.Group(); this.statics = []; this.disposables = [];
    const L = this.L, e = R.env;
    e.uSunDir.value.set(...L.sun).normalize(); e.uSunCol.value.setRGB(...L.sunCol); e.uKey.value.set(...L.key);
    if (this.S.air) this.buildAir(); else this.buildSpace();
    this.group.add(this.sky);
    R.scene.add(this.group);
    R.captureEnv(this.sky, L.envGain);
    applyGrade(R, L.grade);
    R.post.grade.uSunCol.value.setRGB(L.sunCol[0] / 5, L.sunCol[1] / 5, L.sunCol[2] / 5);
    this.buildFleet();
    if (A.rocks) this.buildRocks();
  }

  buildSpace() {
    const { R, L, A } = this, e = R.env;
    e.uFog.value.set(0, 0, 0, 0); e.uFogSun.value.set(0, 0, 0, 0.001);
    const rot = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationY(L.skyYaw));
    const u = { tSky: U(A.sky), uSkyMax: U(L.skyMax), uSkyGain: U(L.skyGain), uSkyRot: U(rot), uStars: U(1), tPlA: U(A.plA), tPlM: U(A.plM), tRing: U(A.ring || null),
      uPlTint: U(C3(1, 1, 1)), uFill: U(C3(0.002, 0.003, 0.006)), uRing: U(new THREE.Vector4(0, 1, 0, 0)), tNoise: U(A.noise), uSunGlow: U(C3(1, 0.95, 0.88)), uSunSize: U(0.008) };
    if (this.S.id === 'drift') {
      const rad = 1e6, dir = V3(0.45, 0.16, -1).normalize(), dist = rad * 3.8;
      const c = dir.clone().multiplyScalar(dist);
      // tilt the pole toward the viewer so the rings open up
      const pole = V3(-0.35, 1, 0.32).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), pole);
      const m = new THREE.Matrix4().makeRotationFromQuaternion(q).multiply(new THREE.Matrix4().makeRotationY(1.0)).invert();
      Object.assign(u, { uPlanet: U(new THREE.Vector4(c.x, c.y, c.z, rad)), uPlRot: U(new THREE.Matrix3().setFromMatrix4(m)),
        uAtmo: U(V3(0.03, 0.06, 0.12)), uAtmoP: U(new THREE.Vector4(0.05, 0.03, 5, 0.6)), uRing: U(new THREE.Vector4(1.35, 2.4, 0.8, 0)), uFill: U(C3(0.01, 0.012, 0.02)) });
      const md = V3(-0.75, 0.35, -0.6).normalize().multiplyScalar(1e7);
      u.uMoon = U(new THREE.Vector4(md.x, md.y, md.z, 3.2e5));
      this.sky = makeSky(e, 'giant', u, R.q);
      this.buildDust();
    } else {
      const rad = 2e6, c = V3(0.25, -1, -0.42).normalize().multiplyScalar(rad * 1.16);
      const toV = c.clone().negate().normalize();
      // face the detailed patch toward the visible limb region
      const face = toV.clone().add(V3(0, 0.25, 0.45)).normalize();
      const m = new THREE.Matrix4().lookAt(face, V3(0, 0, 0), V3(1, 0, 0)).invert();
      Object.assign(u, { uPlanet: U(new THREE.Vector4(c.x, c.y, c.z, rad)), uPlRot: U(new THREE.Matrix3().setFromMatrix4(m)),
        uAtmo: U(V3(0.035, 0.08, 0.2)), uAtmoP: U(new THREE.Vector4(0.04, 0.008, 4, 0.75)) });
      this.sky = makeSky(e, 'space', u, R.q);
    }
  }

  buildAir() {
    const { R, L, A } = this, e = R.env;
    e.uFog.value.set(...L.fog, L.fogD); e.uFogSun.value.set(...L.fogSun, L.fogFall); e.uFogP.value.set(0, 1, 0, 0.7);
    A.dome.wrapS = THREE.RepeatWrapping;
    this.sky = makeSky(e, 'air', {
      uZenith: U(C3(...L.zenith)), uHorizon: U(C3(...L.horizon)), uSea: U(C3(...L.sea)), uSeaDeep: U(C3(...L.deep)),
      uCloudP: U(new THREE.Vector4(0.14, 1.0, 1.0, 0)), tWave: U(A.wave), tCloud: U(A.dome), tShore: U(A.coastM),
      uShore: U(new THREE.Vector4(-COAST.size / 2, -COAST.size / 2, COAST.size, 0)),
      tNoise: U(A.noise), uSunGlow: U(C3(1, 0.9, 0.75)), uSunSize: U(0.012),
    }, R.q);
    this.terrain = new Terrain(R, A, COAST); this.group.add(this.terrain.group);
    const r = rng32(77);
    // smoke columns over the burning shore
    this.cols = makeColumns(e, A.plume, A.noise, 9); this.cols.mesh.renderOrder = 16;
    this.cols.mat.uniforms.uLit.value = 0.25; this.cols.mat.uniforms.uAmb.value.setRGB(0.03, 0.03, 0.035);
    this.group.add(this.cols.mesh);
    this.fires = COAST.fires.map((f, i) => ({ f, i, s: 550 + r() * 300, d: 0 }));
    // low drifting mist inside the arena
    const nm = [0, 4, 6, 8, 10][R.q.lod]; this.mist = [];
    for (let i = 0; i < nm; i++) {
      const a = r() * 6.283, d = 600 + r() * 3500, x = 300 + Math.cos(a) * d, z = 500 + Math.sin(a) * d, s = 300 + r() * 350;
      let g = 0; for (let k = 0; k < 9; k++) g = Math.max(g, this.terrain.height(x + Math.cos(k) * s * (k ? 1 : 0), z + Math.sin(k) * s * (k ? 1 : 0)));
      this.mist.push({ x, y: g + s * 0.7 + r() * 500, z, s, f: i % 4, rot: r() * 6.28 });
    }
    this.puffs = makePuffs(e, A.smoke, Math.max(1, nm)); this.puffs.mesh.renderOrder = 15;
    this.puffs.mat.uniforms.uLit.value = 0.12; this.puffs.mat.uniforms.uAmb.value.setRGB(0.06, 0.07, 0.08); this.puffs.mat.uniforms.uSeaFade.value.set(0, 300);
    this.group.add(this.puffs.mesh);
  }

  buildDust() {
    // faint nebula wisps inside the arena for parallax
    const r = rng32(5), n = [0, 8, 14, 20, 26][this.R.q.lod];
    if (!n) return;
    this.wisps = [];
    for (let i = 0; i < n; i++) {
      const a = r() * 6.283, d = 1500 + r() * 5000;
      this.wisps.push({ x: Math.cos(a) * d, y: (r() - 0.5) * 2400, z: Math.sin(a) * d, s: 700 + r() * 1200, f: i % 4, rot: r() * 6.28, c: r() < 0.6 ? [0.25, 0.6, 0.9] : [0.9, 0.35, 0.3] });
    }
    this.puffs = makePuffs(this.R.env, this.A.smoke, n); this.puffs.mesh.renderOrder = 15;
    this.puffs.mat.uniforms.uLit.value = 0.05; this.puffs.mat.uniforms.uAmb.value.setRGB(0.25, 0.25, 0.3);
    this.group.add(this.puffs.mesh);
  }

  buildFleet() {
    this.fleet = [];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (const [kind, x, y, z, yaw, s] of this.L.fleet) {
      const A = this.A['cap_' + kind];
      const mat = capMaterial(this.R, this.A.hull, kind, A, { shadows: false, detail: false });
      const b = new Batch(A.model.geos[1] || A.model.geos[0], mat, 1);
      m4.compose(V3(x, y, z), q.setFromAxisAngle(V3(0, 1, 0), yaw), V3(s, s, s));
      b.begin(); b.push(m4); b.end();
      this.group.add(b.mesh); this.disposables.push(mat, b.geo);
      this.fleet.push({ m: m4.clone(), engines: A.model.marks.engines, s, kind });
    }
  }

  buildRocks() {
    const { R, A } = this, list = rocksOf(this.si), r = rng32(11);
    const mat = surfaceMaterial(R.env, 'rock', { a: A.rockA, n: A.rockN, noise: A.noise, shadows: R.shadows, detail: R.q.detail, nstr: 0.9 });
    this.disposables.push(mat);
    const small = [40, 90, 150, 220, 320][R.q.lod];
    this.rockB = [];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler();
    const items = list.map(o => ({ ...o, solid: true }));
    for (let i = 0; i < small; i++) {
      // gravel drifting in the ring plane, mostly outside the fight
      const a = r() * 6.283, d = 800 + Math.pow(r(), 0.7) * 9000, x = Math.cos(a) * d, z = Math.sin(a) * d;
      const rad = (d < 3000 ? 1.5 + r() * 5 : 6 + r() ** 3 * 90);
      items.push({ x, y: -x * 0.12 + (r() + r() + r() - 1.5) * (120 + d * 0.06) - (d < 3000 ? 500 : 0), z, r: rad, v: i % 4, seed: r() * 100 });
    }
    for (let v = 0; v < 4; v++) {
      const mine = items.filter(o => o.v === v);
      const hi = new Batch(A.rocks.geos[v * 2], mat, mine.length), lo = new Batch(A.rocks.geos[v * 2 + 1], mat, mine.length);
      for (const o of mine) {
        q.setFromEuler(eu.set(r() * 6.3, r() * 6.3, r() * 6.3));
        o.m = m4.compose(V3(o.x, o.y, o.z), q, V3(o.r, o.r, o.r)).clone();
        const t = 0.95 + r() * 0.4; o.tint = [t, t, t * 1.02];
      }
      hi.begin(); for (const o of mine) if (o.solid) hi.push(o.m, o.seed, 0, 0, 1, ...o.tint, 0.9); hi.end();
      this.statics.push(hi.mesh);
      this.group.add(hi.mesh, lo.mesh); this.disposables.push(hi.geo, lo.geo);
      this.rockB.push({ hi, lo, mine });
    }
    this.rockLod = [4, 6, 9, 14, 20][R.q.lod];
  }

  update(cam, t, fx) {
    const cp = cam.position;
    if (this.terrain) this.terrain.update(cam);
    if (this.rockB) for (const { hi, lo, mine } of this.rockB) {
      hi.begin(); lo.begin();
      for (const o of mine) {
        const d = Math.hypot(o.x - cp.x, o.y - cp.y, o.z - cp.z);
        (d < o.r * this.rockLod ? hi : lo).push(o.m, o.seed, 0, 0, 1, o.tint[0], o.tint[1], o.tint[2], 0.9);
      }
      hi.end(); lo.end();
    }
    if (this.fires) {
      const D = (x, y, z) => (x - cp.x) ** 2 + (y - cp.y) ** 2 + (z - cp.z) ** 2;
      for (const c of this.fires) c.d = D(c.f[0], c.f[1] + c.s, c.f[2]);
      this.fires.sort((a, b) => b.d - a.d);
      this.cols.begin();
      for (const c of this.fires) {
        const [x, y, z] = c.f, near = Math.min(1, Math.max(0, (Math.hypot(x - cp.x, z - cp.z) - 60) / 300));
        this.cols.push(x, y - 30, z, c.s, 0.16, 0.145, 0.135, 0.8 * near, c.i * 0.37, c.i % 3, 0, 0.8 + 0.2 * Math.sin(t * 6 + c.i), 1.1, 0, 0.5, 0);
        if (fx) fx.sprite(x, y + 15, z, 45 + 8 * Math.sin(t * 7 + c.i), 3, 0.9, 0.2, 0.3);
      }
      this.cols.end();
      for (const m of this.mist) { m.cx = m.x + Math.sin(t * 0.01 + m.rot) * 200; m.d = D(m.cx, m.y, m.z); }
      this.mist.sort((a, b) => b.d - a.d);
      this.puffs.begin();
      for (const m of this.mist) {
        const near = Math.min(1, Math.max(0, (Math.sqrt(m.d) - m.s * 0.3) / (m.s * 1.5)));
        if (near > 0) this.puffs.push(m.cx, m.y, m.z, m.s, 0.8, 0.8, 0.8, 0.06 * near, m.rot, m.f, 0, 0);
      }
      this.puffs.end();
    }
    if (this.wisps) {
      for (const c of this.wisps) c.d = (c.x - cp.x) ** 2 + (c.y - cp.y) ** 2 + (c.z - cp.z) ** 2;
      this.wisps.sort((a, b) => b.d - a.d);
      this.puffs.begin();
      for (const c of this.wisps) {
        const near = Math.min(1, Math.max(0, (Math.sqrt(c.d) - c.s * 0.5) / (c.s * 2)));
        if (near > 0) this.puffs.push(c.x, c.y, c.z, c.s, c.c[0], c.c[1], c.c[2], 0.07 * near, c.rot, c.f, 0, 0);
      }
      this.puffs.end();
    }
    if (fx) {
      const v = this.v || (this.v = V3(0, 0, 0));
      for (const f of this.fleet) for (const g of f.engines) { v.set(g[0], g[1], g[2] + g[3] * 0.3).applyMatrix4(f.m); fx.sprite(v.x, v.y, v.z, g[3] * f.s * 2.6, 0.5, 1.0, 2.4, 0.8); }
    }
  }

  dispose() {
    this.R.scene.remove(this.group);
    this.sky.material.dispose(); this.terrain?.dispose();
    for (const p of [this.puffs, this.cols]) if (p) { p.geo.dispose(); p.mat.dispose(); }
    for (const d of this.disposables) d.dispose();
  }
}
