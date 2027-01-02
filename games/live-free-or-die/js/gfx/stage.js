// The shared 3D stage: renderer, effects, skies and an immediate-mode pool of models.
import * as THREE from './three.js';
import { Renderer } from './renderer.js';
import { Fx } from './fx.js';
import { makeSky, makeHdri } from './sky.js';
import { surfaceMaterial, Batch, prep } from './surface.js';
import { all, tex, tiled, cube, model } from './lib.js';

export { THREE };
const U = v => ({ value: v });
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const C3 = a => new THREE.Color(a[0], a[1], a[2]);

const PAL = {
  human: { pal: [[.52, .52, .50], [.30, .31, .33], [.07, .07, .08], [.75, .32, .06], [1, 1, 1], [1, .85, .6]], glow: [3, 5, 10], win: [2.4, 1.9, 1.3], rm: [1, .25] },
  old: { pal: [[.46, .40, .32], [.26, .25, .24], [.08, .07, .07], [.55, .16, .08], [1, 1, 1], [1, .7, .4]], glow: [8, 4, 1.5], win: [2.4, 1.7, 1.0], rm: [1.15, .3] },
  navy: { pal: [[.36, .39, .43], [.22, .24, .27], [.06, .06, .07], [.12, .25, .55], [1, 1, 1], [.7, .85, 1]], glow: [3, 5, 11], win: [2, 2.1, 2.4], rm: [.95, .3] },
  black: { pal: [[.16, .16, .17], [.09, .09, .10], [.04, .04, .04], [.45, .30, .12], [1, 1, 1], [1, .6, .3]], glow: [6, 3, 9], win: [2, 1.5, 1], rm: [.9, .4] },
  rescue: { pal: [[.62, .62, .60], [.32, .33, .35], [.07, .07, .08], [.85, .25, .04], [1, 1, 1], [1, .9, .7]], glow: [3, 6, 10], win: [2.4, 2.2, 1.8], rm: [.9, .2] },
  glatun: { pal: [[.55, .58, .62], [.30, .36, .42], [.06, .08, .10], [.10, .42, .45], [1, 1, 1], [.4, 1, .9]], glow: [2, 8, 8], win: [1.2, 2.2, 2.2], rm: [.7, .35] },
  tramp: { pal: [[.42, .44, .40], [.25, .27, .27], [.07, .07, .07], [.50, .36, .12], [1, 1, 1], [.5, 1, .8]], glow: [2, 7, 6], win: [1.4, 2.2, 1.8], rm: [1, .3] },
  horvath: { pal: [[.20, .15, .17], [.12, .10, .12], [.04, .03, .04], [.40, .08, .10], [1, 1, 1], [1, .25, .2]], glow: [10, 1.6, 1.2], win: [2.6, .5, .4], rm: [.75, .45] },
  rangora: { pal: [[.27, .25, .19], [.16, .16, .13], [.05, .05, .04], [.50, .30, .06], [1, 1, 1], [1, .55, .15]], glow: [10, 4, 1], win: [2.8, 1.3, .4], rm: [.85, .4] },
  gate: { pal: [[.62, .64, .68], [.36, .38, .42], [.05, .06, .08], [.45, .50, .60], [1, 1, 1], [.6, .8, 1]], glow: [2, 5, 12], win: [1, 1, 1], rm: [.6, .6] },
  solar: { pal: [[.55, .55, .55], [.32, .33, .35], [.06, .07, .10], [.70, .52, .18], [1, 1, 1], [1, .8, .5]], glow: [8, 5, 2], win: [2, 1.8, 1.4], rm: [.8, .4] },
  iron: { pal: [[.30, .29, .28], [.20, .20, .21], [.06, .06, .06], [.55, .36, .14], [1, 1, 1], [1, .75, .45]], glow: [3, 5, 10], win: [2.4, 1.8, 1.2], rm: [.9, .5] },
  works: { pal: [[.50, .46, .44], [.30, .29, .30], [.08, .07, .08], [.55, .30, .45], [1, 1, 1], [1, .75, .85]], glow: [7, 4, 6], win: [2.4, 1.8, 1.6], rm: [1.05, .3] },
  civ: { pal: [[.20, .26, .20], [.25, .25, .25], [.03, .03, .03], [.55, .08, .05], [1, 1, 1], [1, .95, .8]], glow: [1, 1, 1], win: [0, 0, 0], rm: [1, 0] },
};
const LIVERY = { tug: 'human', monkey: 'old', tub: 'black', fury: 'navy', myrmidon: 'rescue', explorer: 'human', constitution: 'navy', freighter: 'tramp', kagongwe: 'glatun', horvath: 'horvath', raider: 'horvath', devastator: 'rangora', missile: 'horvath',
  gate: 'gate', mirror: 'solar', collector: 'solar', vda: 'solar', station: 'glatun', fabber: 'works', troyfit: 'iron', door: 'iron', sat: 'solar', crate: 'human', lifepod: 'rescue', skyhook: 'iron', yard: 'human', debris: 'horvath', claw: 'iron', atv: 'civ', truck: 'civ' };

const WEAR = { old: 1, tramp: 0.9, works: 0.8, iron: 0.8, black: 0.6, glatun: 0.15, gate: 0.1, solar: 0.25 };
// Lighting shared by each family of looks: HDRI and its weight, bounce, rim, haze.
const FAMILY = {
  earth: { env: ['studio', 0.12], bounce: [0.10, 0.16, 0.28], rim: [0.10, 0.16, 0.28, 3] },
  bare: { env: ['studio', 0.12], bounce: [0.16, 0.16, 0.16], rim: [0.12, 0.13, 0.16, 3] },
  giant: { env: ['studio', 0.12], bounce: [0.16, 0.16, 0.22], rim: [0.14, 0.14, 0.22, 3] },
  void: { env: ['studio', 0.16], bounce: [0.05, 0.05, 0.07], rim: [0.10, 0.13, 0.20, 3] },
  air: { env: ['day', 0.5], bounce: [0.12, 0.10, 0.07], rim: [0.08, 0.09, 0.1, 3], vol: [0.0003, 1500, 0.06, 0.004] },
  plate: { env: ['hangar', 0.5], bounce: [0.06, 0.05, 0.04], rim: [0.12, 0.12, 0.14, 3], fog: [0.02, 0.02, 0.025, 0.002], vol: [0, 500, 0, 0.004] },
};
const G = (o = {}) => ({ exp: 1.05, bloom: 0.055, sat: 1.0, con: 1.05, vig: 0.34, grain: 0.018, lift: [0.003, 0.005, 0.01], shadow: [0.93, 0.98, 1.08], high: [1.04, 1.0, 0.96], rays: 0.4, flare: 0.7, ...o });
// lon/lat in degrees to a direction in planet space
export const geoDir = (lon, lat) => { const a = lon * Math.PI / 180, b = lat * Math.PI / 180; return V3(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)); };

export const LOOKS = {
  earth: { kind: 'earth', sun: [-0.7, 0.45, 0.3], sunCol: [5.4, 5.1, 4.8], planet: { dir: [0.2, -1, -0.5], dist: 1.22, face: [-75, 38] } },
  earthnight: { kind: 'earth', sun: [1, 0.1, -0.75], sunCol: [5.4, 5.0, 4.6], planet: { dir: [0.0, -0.3, -1], dist: 2.4, face: [20, 25] }, city: 6, grade: { exp: 1.3, flare: 0.2 } },
  orbit: { kind: 'earth', sun: [-0.8, 0.5, 0.5], sunCol: [5.4, 5.1, 4.8], planet: { dir: [0, -1, -0.9], dist: 2.3, face: [-60, 25] } },
  high: { kind: 'earth', sun: [-0.6, 0.5, 0.6], sunCol: [5.4, 5.1, 4.8], planet: { dir: [0.5, -0.6, -1], dist: 4.5, face: [-40, 20] } },
  gate: { kind: 'earth', sun: [-0.8, 0.35, 0.45], sunCol: [5.2, 5.0, 4.8], planet: { dir: [0.75, 0.12, -1], dist: 16, face: [-70, 20] }, moon: { dir: [0.45, 0.2, -1], size: 0.012 } },
  deep: { kind: 'void', sun: [-0.8, 0.4, 0.2], sunCol: [5.2, 4.9, 4.6], sky: 1.6 },
  rock: { kind: 'void', sun: [-0.9, 0.35, -0.1], sunCol: [6, 5.4, 4.7], sunSize: 0.02, sky: 1.2, grade: { high: [1.06, 1.0, 0.93] } },
  moon: { kind: 'bare', sun: [0.8, 0.3, 0.5], sunCol: [5.4, 5.2, 5.0], tint: [0.5, 0.5, 0.5], planet: { dir: [0.1, -1, -0.55], dist: 1.35, face: [0, 10] } },
  belt: { kind: 'void', sun: [-0.8, 0.45, 0.35], sunCol: [4.8, 4.5, 4.2], sunSize: 0.005, sky: 1.8 },
  station: { kind: 'giant', sun: [-0.8, 0.4, 0.4], sunCol: [5.0, 4.6, 4.4], planet: { dir: [0.6, -0.25, -1], dist: 3.2, face: [40, 10] }, tint: [1.1, 0.85, 0.8], sky: 1.5 },
  wolf: { kind: 'giant', sun: [-0.9, 0.3, 0.2], sunCol: [5.6, 3.6, 2.6], sunGlow: [1, 0.55, 0.35], sunSize: 0.03, planet: { dir: [0.4, -0.5, -1], dist: 2.2, face: [100, 15] }, sky: 1.6, grade: { high: [1.06, 0.98, 0.92] } },
  system: { kind: 'void', sun: [0.3, 0.8, 0.5], sunCol: [3.5, 3.3, 3.1], sunGlow: [0, 0, 0], sky: 1.3, key: [0.16, 0.17, 0.2, 1.0], grade: { flare: 0, rays: 0 } },
  wolfsys: { kind: 'void', sun: [0.3, 0.8, 0.5], sunCol: [3.8, 2.9, 2.5], sunGlow: [0, 0, 0], sky: 1.3, key: [0.18, 0.15, 0.16, 1.0], grade: { flare: 0, rays: 0 } },
  troy: { kind: 'earth', sun: [-0.75, 0.4, -0.5], sunCol: [5.4, 5.1, 4.8], planet: { dir: [-0.7, 0.25, 1], dist: 14, face: [-70, 20] } },
  bay: { kind: 'void', env: ['hangar', 0.25], fog: [0.02, 0.03, 0.06, 0.00012], fogP: [0, 0.6, 200, 0.6], sun: [0.3, 0.9, 0.3], sunCol: [1.6, 1.9, 2.6], sunGlow: [0, 0, 0], sky: 0, key: [0.10, 0.12, 0.18, 1.2], grade: { flare: 0, rays: 0, bloom: 0.08, exp: 1.1 } },
  day: { kind: 'air', sun: [-0.6, 0.6, 0.4], sunCol: [4.2, 3.9, 3.5], zenith: [0.12, 0.25, 0.6], horizon: [0.6, 0.7, 0.85], ground: [0.15, 0.13, 0.1], fog: [0.55, 0.65, 0.8, 0.00012], fogSun: [0.3, 0.25, 0.2, 0.0004], key: [0.05, 0.05, 0.06, 0.5], envGain: 1, grade: { flare: 0.2, rays: 0.2 } },
  winter: { kind: 'air', env: ['dusk', 0.5], bounce: [0.2, 0.2, 0.24], sun: [-0.7, 0.28, -0.5], sunCol: [4.0, 3.3, 2.8], zenith: [0.10, 0.18, 0.42], horizon: [0.75, 0.68, 0.68], ground: [0.5, 0.52, 0.6], cloud: 0.35, fog: [0.62, 0.64, 0.72, 0.0005], fogSun: [0.5, 0.35, 0.25, 0.002], key: [0.08, 0.09, 0.12, 0.5], envGain: 1, grade: { flare: 0.3, rays: 0.3, exp: 0.95 } },
  night: { kind: 'air', env: ['night', 0.05], bounce: [0.01, 0.012, 0.02], vol: [0, 3000, 0, 0.005], sun: [-0.5, 0.6, 0.4], sunCol: [0.5, 0.65, 1.0], sunGlow: [0.2, 0.25, 0.4], zenith: [0.005, 0.01, 0.03], horizon: [0.03, 0.05, 0.1], ground: [0.01, 0.012, 0.02], cloud: 0.2, stars: 1, fog: [0.03, 0.05, 0.1, 0.0002], key: [0.06, 0.08, 0.12, 0.6], envGain: 2, grade: { flare: 0, rays: 0, exp: 1.6 } },
  desert: { kind: 'air', bounce: [0.2, 0.14, 0.09], sun: [-0.6, 0.5, -0.3], sunCol: [4.6, 4.1, 3.5], zenith: [0.10, 0.24, 0.6], horizon: [0.75, 0.72, 0.7], ground: [0.3, 0.22, 0.15], cloud: 0.15, fog: [0.7, 0.66, 0.62, 0.00025], fogSun: [0.3, 0.25, 0.2, 0.0005], key: [0.06, 0.06, 0.06, 0.5], envGain: 1, grade: { flare: 0.3, rays: 0.2 } },
  holo: { kind: 'void', env: ['neon', 0.2], sun: [0.3, 0.8, 0.5], sunCol: [2.5, 2.7, 3.0], sunGlow: [0, 0, 0], sky: 0.5, stars: 0.3, key: [0.14, 0.16, 0.2, 1.2], grade: { flare: 0, rays: 0, bloom: 0.1, lift: [0.01, 0.015, 0.025] } },
};

export class Stage {
  constructor(canvas, level) {
    this.R = new Renderer(canvas, level); this.cam = this.R.cam; this.cam.near = 1; this.cam.far = 60000;
    this.pool = new Map(); this.extra = new THREE.Group(); this.R.scene.add(this.extra);
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(0, 0, 0, 'YXZ'); this.s = V3(); this.p = V3();
    this.time = 0; this.models = {}; this.look = null; this.w = 1; this.h = 1; this.shift = [0, 0];
    this.sphere = prep(new THREE.SphereGeometry(1, 64, 40));
  }
  async init() {
    this.T = await all({ a: tiled('hull_a.webp'), m: tiled('hull_m.webp'), n: tiled('hull_n.webp'), h: tiled('hull_h.webp'), decal: tiled('t/decals.webp'), rockH: tiled('rock_h.webp'), noise: tiled('noise.webp'), melt: tiled('melt.webp'), rockA: tiled('rock_a.webp', true), rockN: tiled('rock_n.webp'), ironA: tiled('iron_a.webp'), ironN: tiled('iron_n.webp'), ironH: tiled('iron_h.webp'),
      smoke: tex('smoke.webp'), blast: tex('blast.webp'), sky: cube('sky.webp'), rocks: model('m/rocks') });
    this.fx = new Fx(this.R, this.T);
  }
  async need(names) { await Promise.all([...new Set(names)].filter(n => n && !this.models[n]).map(async n => { this.models[n] = await model('m/' + n); })); }

  resize(w, h, dpr) { this.w = w; this.h = h; this.R.resize(w, h, dpr); this.setShift(...this.shift); }
  // Moves the centre of projection so the subject sits in the part of the screen the panels leave free.
  setShift(x, y) {
    this.shift = [x, y];
    if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5) this.cam.clearViewOffset(); else this.cam.setViewOffset(this.w, this.h, -x, -y, this.w, this.h);
    this.cam.aspect = this.w / this.h; this.cam.updateProjectionMatrix();
  }

  // ------------------------------------------------------------ skies
  async setLook(name, over = {}) {
    const key = JSON.stringify([name, over]); if (this.lookKey === key) return;
    const L0 = typeof name === 'object' ? name : { ...LOOKS[name], ...over }, F = FAMILY[L0.kind] || FAMILY.plate;
    const L = { fog: [0.012, 0.016, 0.026, 0.00004], fogP: [0, 0.5, 400, 0.6], fogSun: [0.02, 0.018, 0.015, 0.00001], vol: [0, 20000, 0, 0.002], ...F, ...L0 };
    if (L0.fog && !L0.fogP) L.fogP = [0, 1, 0, 0.6];
    const A = { env: await tex(`t/env_${L.env[0]}.webp`, { flip: false, mips: false }) };
    if (L.kind === 'earth') Object.assign(A, await all({ a: tex('earth.webp', { srgb: true }), m: tex('earth_m.webp'), moon: tex('moon.webp') }));
    else if (L.kind === 'bare') A.a = await tex('moon.webp', { srgb: true });
    else if (L.kind === 'giant') A.a = await tex('giant.webp', { srgb: true });
    else if (L.kind === 'plate' || L.kind === 'pano') A.a = await tex(L.src);
    if (A.a) { A.a.wrapS = THREE.RepeatWrapping; if (A.m) A.m.wrapS = THREE.RepeatWrapping; }
    this.lookKey = key; this.look = L;
    if (this.sky) { this.R.scene.remove(this.sky); this.sky.material.dispose(); }
    const e = this.R.env;
    e.uSunDir.value.set(...(L.sun || [0.3, 0.8, 0.5])).normalize(); e.uSunCol.value.setRGB(...(L.sunCol || [2, 2, 2])); e.uKey.value.set(...(L.key || [0.09, 0.10, 0.13, 1.1]));
    e.uFog.value.set(...(L.fog || [0, 0, 0, 0])); e.uFogSun.value.set(...(L.fogSun || [0, 0, 0, 0.0005])); e.uFogP.value.set(0, 1, 0, 0.6);
    const rot = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationY(L.yaw || 0));
    if (L.fogP) e.uFogP.value.set(...L.fogP);
    if (L.kind === 'air') {
      this.sky = makeSky(e, 'air', { uZenith: U(C3(L.zenith)), uHorizon: U(C3(L.horizon)), uGround: U(C3(L.ground || L.horizon)), uAir: U(new THREE.Vector4(L.cloud ?? 0.4, L.stars || 0, 1, 1)), uSunGlow: U(C3(L.sunGlow || [1, 0.9, 0.8])), tNoise: U(this.T.noise) }, this.R.q);
    } else if (L.kind === 'plate' || L.kind === 'pano') {
      this.sky = makeSky(e, L.kind, { tPano: U(A.a), uSkyRot: U(rot), uTint: U(C3(L.tint || [1, 1, 1])), uPano: U(new THREE.Vector4(L.gain || 1, L.blur || 0, 0, 0)), uWin: U(new THREE.Vector4(...(L.win || [0, 0, 1, 0.6]))), tNoise: U(this.T.noise) }, this.R.q);
    } else {
      const u = { tSky: U(this.T.sky), uSkyMax: U(0.16), uSkyGain: U(L.sky ?? 1), uSkyRot: U(new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.5, 1.2, 0.3)))), uStars: U(L.stars ?? 1),
        tPlA: U(A.a || null), tPlM: U(A.m || null), tMoon: U(A.moon || null), uPlTint: U(C3(L.tint || [1, 1, 1])), uFill: U(C3([0.004, 0.006, 0.012])), tNoise: U(this.T.noise),
        uSunGlow: U(C3(L.sunGlow || [1, 0.95, 0.88])), uSunSize: U(L.sunSize || 0.008), uCity: U(L.city ?? 2.5), uCloud: U(0.3), uDark: U([0, 1, 2, 3].map(() => new THREE.Vector4())),
        uPlanet: U(new THREE.Vector4(0, -1e9, 0, 1)), uPlRot: U(new THREE.Matrix3()), uAtmo: U(L.kind === 'giant' ? V3(0.03, 0.05, 0.1) : V3(0.035, 0.08, 0.2)), uAtmoP: U(new THREE.Vector4(L.kind === 'giant' ? 0.05 : 0.035, L.kind === 'giant' ? 0.03 : 0.008, 4, 0)) };
      if (L.planet) {
        const P = L.planet, rad = 2e6, dir = V3(...P.dir).normalize(), c = dir.clone().multiplyScalar(rad * P.dist);
        u.uPlanet.value.set(c.x, c.y, c.z, rad);
        // turn the wanted longitude toward the middle of the visible cap
        const toV = dir.clone().negate(); if (P.dist < 2) toV.add(V3(0, 0.5, 0)).normalize();
        const f = geoDir(...P.face);
        const basis = (fw, up) => { const z = fw.clone().normalize(), x = V3().crossVectors(up, z).normalize(), y = V3().crossVectors(z, x); return new THREE.Matrix4().makeBasis(x, y, z); };
        const upW = Math.abs(toV.y) > 0.95 ? V3(0, 0, -1) : V3(0, 1, 0);
        const m = basis(f, V3(0, 1, 0)).multiply(basis(toV, upW).invert());
        u.uPlRot.value.setFromMatrix4(m);
      }
      if (L.moon) { const d = V3(...L.moon.dir).normalize().multiplyScalar(1e7); u.uMoon = U(new THREE.Vector4(d.x, d.y, d.z, 1e7 * L.moon.size)); }
      this.sky = makeSky(e, L.kind, u, this.R.q);
    }
    this.R.scene.add(this.sky);
    const eg = L.envGain ?? (L.kind === 'void' ? 3 : 1.6), hd = makeHdri(A.env, L.env[1] / eg, L.envYaw || 0.6, true);
    this.R.captureEnv(this.sky, eg, hd); hd.material.dispose();
    e.uBounce.value.set(...L.bounce, 1); e.uRim.value.set(...L.rim);
    if (L.planet) e.uBounceDir.value.set(...L.planet.dir).normalize(); else e.uBounceDir.value.set(0, -1, 0);
    const [density, reach, sun, points] = L.vol; this.R.post.volume = { density, reach, sun, points };
    if (L.kind === 'void' || L.amb) { const a = L.amb || [0.05, 0.055, 0.07]; e.uSH.value[0].add(V3(a[0] / 0.28 / 2, a[1] / 0.28 / 2, a[2] / 0.28 / 2)); }
    this.grade(G(L.grade));
    if (L.planet) { const d = V3(...L.planet.dir).normalize(); if (Math.acos(Math.min(1, d.dot(e.uSunDir.value))) < Math.asin(1 / L.planet.dist) + 0.02) { this.R.rayGain = 0; this.R.post.grade.uFx2.value.w = 0; } }
    const sc = L.sunCol || [5, 5, 5]; this.R.post.grade.uSunCol.value.setRGB(sc[0] / 5, sc[1] / 5, sc[2] / 5);
  }
  get skyU() { return this.sky.material.uniforms; }
  grade(g) {
    const u = this.R.post.grade;
    u.uExp.value = g.exp; u.uBloom.value = g.bloom; u.uLook.value.set(g.sat, g.con, g.vig, g.grain);
    u.uLift.value.set(...g.lift); u.uShadowTint.value.set(...g.shadow); u.uHighTint.value.set(...g.high);
    u.uFx2.value.w = g.flare; u.uFx2.value.z = 0.2; this.R.rayGain = g.rays; this.g = g;
  }

  // ------------------------------------------------------------ models
  hullMat(name, livery, o = {}) {
    const M = this.models[name], P = PAL[livery || LIVERY[name] || 'human'];
    return surfaceMaterial(this.R.env, 'hull', { ...this.T, ...P, shadows: this.R.shadows, detail: this.R.q.detail, pom: this.R.q.pom, scale: Math.max(30, M.marks.radius * 0.45), double: true, wear: WEAR[livery || LIVERY[name] || 'human'] ?? 0.45, decals: ['glatun', 'horvath', 'rangora', 'gate', 'tramp'].includes(livery || LIVERY[name]) ? 0 : 1, ...o });
  }
  rockMat(o = {}) { return surfaceMaterial(this.R.env, 'rock', { a: this.T.rockA, n: this.T.rockN, h: this.T.rockH, melt: this.T.melt, pom: this.R.q.pom, noise: this.T.noise, shadows: this.R.shadows, detail: this.R.q.detail, nstr: 0.9, ...o }); }
  batch(key, make, max = 64) {
    let b = this.pool.get(key);
    if (!b) { const [geo, mat] = make(); b = new Batch(geo, mat, max); this.pool.set(key, b); this.R.scene.add(b.mesh); }
    return b;
  }
  own(geo, mat, max = 1) { const b = new Batch(geo, mat, max); this.extra.add(b.mesh); (this.owned ||= []).push(b); return b; }
  clear() {
    for (const b of this.owned || []) { b.dispose(); b.mesh.material.dispose(); }
    this.owned = []; this.R.casters = [];
    for (const c of [...this.extra.children]) { this.extra.remove(c); if (!c.userData.keep) { c.traverse?.(o => { if (o.userData.free) { o.geometry?.dispose(); o.material?.dispose(); } }); } }
    this.fx.clear(); this.fx.air = false; this.fx.smoke.mat.uniforms.uAmb.value.setRGB(0, 0, 0);
    if (this.sky?.material.uniforms.uDark) this.skyU.uDark.value.forEach(v => v.set(0, 0, 0, 0));
  }
  mat4(x, y, z, yaw = 0, pitch = 0, roll = 0, s = 1) { this.e.set(pitch, yaw, roll, 'YXZ'); return this.m4.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e), this.s.set(s, s, s)); }

  // Draws a model whose bounding radius is `r` world units. Returns its matrix (shared scratch).
  ship(name, x, y, z, r, yaw = 0, pitch = 0, roll = 0, o = NONE) {
    const M = this.models[name]; if (!M) return this.m4.identity();
    const s = r / M.marks.radius, m = o.m ? this.m4.copy(o.m).scale(this.s.set(s, s, s)) : this.mat4(x, y, z, yaw, pitch, roll, s);
    const far = M.geos[1] && (this.R.q.lod < 2 || this.cam.position.distanceTo(this.p.setFromMatrixPosition(m)) > r * 14);
    const liv = o.livery || '';
    const b = this.batch(name + liv + (far ? 'L' : ''), () => [M.geos[far ? 1 : 0], this.hullMat(name, o.livery)], o.max || 48);
    const t = o.tint || WHITE;
    b.push(m, 0, o.flash || 0, o.dmg || 0, o.glow ?? 1, t[0], t[1], t[2], o.seed || 0);
    const th = o.thrust ?? 0;
    if (th > 0 && M.marks.engines.length) {
      const c = (PAL[o.livery || LIVERY[name]] || PAL.human).glow;
      for (const g of M.marks.engines) {
        const p = this.p.set(g[0], g[1], g[2]).applyMatrix4(m), px = p.x, py = p.y, pz = p.z, e = m.elements, d = V.d.set(e[8] / s, e[9] / s, e[10] / s), er = g[3] * s;
        this.fx.sprite(px, py, pz, er * 2.4, c[0] * 0.25, c[1] * 0.25, c[2] * 0.25, th, 7);
        if (th > 0.3) this.fx.plume(px, py, pz, d.x, d.y, d.z, er * 4 * th, er * 1.0, c[0] * 0.16, c[1] * 0.16, c[2] * 0.16, g[0] * 0.01);
      }
    }
    return m;
  }
  // World position of a model-space mark under the last matrix.
  mark(name, key, out = V3()) { const k = this.models[name]?.marks[key]; return k ? out.set(k[0], k[1], k[2]).applyMatrix4(this.m4) : out; }
  rock(v, x, y, z, r, rx = 0, ry = 0, o = NONE) {
    v &= 3; const lo = this.cam.position.distanceTo(this.p.set(x, y, z)) > r * (this.R.q.lod < 2 ? 5 : 12) ? 1 : 0;
    const b = this.batch('rock' + v + lo + (o.snow ? 's' : ''), () => [this.T.rocks.geos[v * 2 + lo], this.rockMat(o.snow ? { snow: 1 } : {})], 400);
    const t = o.tint || WHITE;
    b.push(this.mat4(x, y, z, ry, rx, rx * 0.7, r), o.heat || 0, o.flash || 0, o.round || 0, o.metal || 0, t[0], t[1], t[2], o.k || 0.9);
  }
  ball(x, y, z, r, o = NONE) {
    const b = this.batch('ball', () => [this.sphere, this.rockMat()], 64), t = o.tint || WHITE;
    b.push(o.m || this.mat4(x, y, z, o.ry || 0, o.rx || 0, 0, r), o.heat || 0, o.flash || 0, 0, o.metal || 0, t[0], t[1], t[2], o.k || 0.9);
  }

  begin(dt) { this.time += dt; this.R.env.uTime.value = this.time; for (const b of this.pool.values()) b.begin(); for (const b of this.owned || []) b.begin(); this.fx.update(dt); this.fx.begin(); }
  end(focus, focusR) {
    for (const b of this.pool.values()) b.end(); for (const b of this.owned || []) b.end();
    this.fx.end(this.cam);
    if (focus) { this.R.casters.length = 0; for (const b of this.pool.values()) if (b.n && !b.noShadow) this.R.casters.push(b.mesh); for (const b of this.owned || []) if (b.n) this.R.casters.push(b.mesh); }
    this.R.render(focus, focusR);
  }
  // Screen position of a world point; z > 1 means behind.
  project(x, y, z, out = {}) {
    const v = V.p.set(x, y, z).applyMatrix4(this.cam.matrixWorldInverse), behind = v.z > 0;
    v.applyMatrix4(this.cam.projectionMatrix);
    out.x = (v.x * 0.5 + 0.5) * this.w; out.y = (-v.y * 0.5 + 0.5) * this.h; out.behind = behind;
    if (behind) { out.x = this.w - out.x; out.y = this.h - out.y; }
    return out;
  }
  // Pixels per world unit at a point.
  scaleAt(x, y, z) { const d = Math.max(1e-3, -V.p.set(x, y, z).applyMatrix4(this.cam.matrixWorldInverse).z); return this.cam.projectionMatrix.elements[5] * this.h * 0.5 / d; }
  ray(sx, sy) { const rc = this.rc || (this.rc = new THREE.Raycaster()); rc.setFromCamera({ x: sx / this.w * 2 - 1, y: -(sy / this.h) * 2 + 1 }, this.cam); return rc.ray; }
  onPlane(sx, sy, y = 0) { const r = this.ray(sx, sy); if (Math.abs(r.direction.y) < 1e-4) return null; const t = (y - r.origin.y) / r.direction.y; return t > 0 ? r.at(t, V3()) : null; }
  setQuality(l) {
    this.R.setQuality(l); this.fx.density = this.R.q.fx;
    for (const b of this.pool.values()) { this.R.scene.remove(b.mesh); b.dispose(); b.mesh.material.dispose(); }
    this.pool.clear(); this.lookKey = null;
  }
}
const NONE = {}, WHITE = [1, 1, 1], V = { d: V3(), p: V3() };
