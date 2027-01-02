// Builds the dressed, lit set for a beat.
import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/addons.js';
import { hdr } from './assets.js';
import { Kit, loadProps, loadMaterials, T_, U, material, surface, sway, fit, lookOf, floor } from './materials.js';
import { shade, budget } from './shade.js';
import { dressSet, loadDressing, roomAge, bevelBox, column } from './dressing.js';
import { loadSky, skyDome, starDome, planet, face } from './sky.js';
import { list } from './world.js';
import { GROUND } from './layout.js';
import { rng, clamp, smooth } from './util.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;

// Lighting moods.
const MOODS = {
  day: { env: 'env_forest', envI: 0.75, sun: 0xffe2bc, sunI: 3.6, dir: [0.5, 0.7, -0.45], fog: 0x6f8270, fogD: 0.0075, top: 0x3d6a9a, hor: 0x9aaa90, bot: 0x2a2a20, photo: 'bg_forest', hemi: [0xcfe0ff, 0x4a3c28, 0.45], look: { exposure: 1.0, rays: 0.35, sat: 1.05, contrast: 0.35, tint: [1.02, 1, 0.96] } },
  dawn: { env: 'env_dusk', envI: 0.9, sun: 0xffb890, sunI: 2.6, dir: [-0.5, 0.25, -0.8], fog: 0x9a8a90, fogD: 0.014, top: 0x4a5a80, hor: 0xc8a090, bot: 0x2a2424, photo: 'bg_dusk', hemi: [0xb0c0ff, 0x403028, 0.6], look: { exposure: 1.15, rays: 0.7, rayCol: [1, 0.7, 0.5] } },
  dusk: { env: 'env_dusk', envI: 0.8, sun: 0xff9a58, sunI: 2.8, dir: [0.6, 0.22, -0.75], fog: 0x8a6a58, fogD: 0.014, top: 0x2c3a5c, hor: 0xc08058, bot: 0x201814, photo: 'bg_dusk', hemi: [0x90a0d0, 0x3a2a20, 0.6], look: { exposure: 1.15, rays: 0.8, rayCol: [1, 0.6, 0.3], tint: [1.05, 0.98, 0.92] } },
  night: { env: 'env_night', envI: 0.55, sun: 0x8aa8ff, sunI: 1.3, dir: [-0.4, 0.6, -0.6], fog: 0x0e1626, fogD: 0.018, top: 0x03060e, hor: 0x14203a, bot: 0x050608, stars: 1, hemi: [0x6080c0, 0x101018, 0.7], look: { exposure: 1.5, tint: [0.9, 0.97, 1.1], lift: [0.0, 0.01, 0.03], bloom: 0.8 } },
  fire: { env: 'env_dusk', envI: 0.6, sun: 0xffa060, sunI: 2.6, dir: [0.5, 0.5, -0.7], fog: 0x3a2620, fogD: 0.016, top: 0x120e10, hor: 0x6a3a24, bot: 0x180c08, hemi: [0xa0a0c0, 0x40200c, 0.8], look: { exposure: 1.25, rays: 0.4, rayCol: [1, 0.5, 0.2], tint: [1.04, 0.98, 0.94], bloom: 0.8, contrast: 0.35 } },
  space: { env: 'env_ship', envI: 0.35, sun: 0xfff4e8, sunI: 4, dir: [0.7, 0.35, -0.5], hemi: [0x405060, 0x204030, 0.5], look: { exposure: 1, bloom: 0.7, thresh: 1.2, contrast: 0.3 } },
  ship: { env: 'env_ship', envI: 0.7, sun: 0xdfe8ff, sunI: 1.6, dir: [0.3, 1, 0.4], fog: 0x0a0c10, fogD: 0.02, hemi: [0xb8c8e0, 0x302820, 0.6], look: { exposure: 1.25, bloom: 0.7, thresh: 0.9, aoR: 0.5 } },
  cave: { env: 'env_lab', envI: 0.45, sun: 0xffe0c0, sunI: 1.5, dir: [0.3, 1, 0.3], fog: 0x0e0c0a, fogD: 0.025, hemi: [0xb0b0b8, 0x201c18, 0.8], look: { exposure: 1.3, bloom: 0.7, thresh: 0.9, sat: 0.85 } },
};

// Weathering, rim and bounced light for each mood. Bounce is the colour the ground throws back, lit by the sun.
const AIR = {
  day: { age: 0.45, grime: 0x2c2416, dust: 0x4a5a22, dustK: 0.7, grimeH: 2.5, rim: 0xfff0d8, rimK: 0.55, bounce: 0x8a7a48, bounceK: 0.9, bounceH: 8 },
  dawn: { age: 0.45, grime: 0x2c2416, dust: 0x4a5a22, dustK: 0.7, grimeH: 2.5, rim: 0xffc0a0, rimK: 0.7, bounce: 0x8a6a50, bounceK: 0.7, bounceH: 8 },
  dusk: { age: 0.45, grime: 0x2c2416, dust: 0x4a5a22, dustK: 0.7, grimeH: 2.5, rim: 0xffa060, rimK: 0.8, bounce: 0x8a6040, bounceK: 0.7, bounceH: 8 },
  night: { age: 0.45, grime: 0x2c2416, dust: 0x4a5a22, dustK: 0.6, grimeH: 2.5, rim: 0x80a0ff, rimK: 0.7, bounce: 0x405070, bounceK: 0.5, bounceH: 8 },
  fire: { age: 0.8, grime: 0x140e0a, dust: 0x3a3430, dustK: 0.8, grimeH: 3, rim: 0xff9040, rimK: 0.9, bounce: 0xa05020, bounceK: 0.9, bounceH: 8 },
  space: { age: 0.5, grime: 0x1c1a18, dust: 0x555555, dustK: 0, grimeH: 0.01, ground: -1e4, scale: 0.5, rim: 0xa8c8ff, rimK: 0.6, bounce: 0x50806a, bounceK: 0.6, bounceH: 1e5 },
  ship: { age: 0.55, grime: 0x241c14, dust: 0x5a544c, dustK: 0.35, grimeH: 1.1, rim: 0xa8c8ff, rimK: 0.6, bounce: 0x707880, bounceK: 0.6, bounceH: 3 },
  cave: { age: 0.6, grime: 0x1e160e, dust: 0x4a3c2c, dustK: 0.5, grimeH: 2, rim: 0xffc890, rimK: 0.7, bounce: 0x806040, bounceK: 0.7, bounceH: 5 },
};

// Air that carries light: density at the ground, the height over which it thins, how broken the canopy is,
// the strength of sun shafts, ground mist and the glow around lamps.
const HAZE = {
  day: { density: 0.01, height: 14, canopy: 1, sun: 0.4, mist: 0.08, reach: 70 },
  dawn: { density: 0.012, height: 10, canopy: 0.95, sun: 0.4, mist: 0.2, reach: 70 },
  dusk: { density: 0.01, height: 12, canopy: 0.95, sun: 0.35, mist: 0.12, reach: 70 },
  night: { density: 0.012, height: 8, canopy: 0.9, sun: 0.55, mist: 0.2, reach: 60, lamps: 0.5 },
  fire: { density: 0.01, height: 12, canopy: 0.85, sun: 0.3, mist: 0.12, reach: 70, lamps: 0.5 },
  space: null,
  ship: { density: 0, lamps: 0.5 },
  cave: { density: 0.012, height: 6, canopy: 0.4, sun: 0.3, mist: 0.1, reach: 30, lamps: 0.4 },
};

const LOD = new Set(['tree0', 'tree1', 'tree2', 'deadtree']); // lighter copies for distance and for phones

export class Stage {
  constructor(gfx, L, b, ch) {
    this.gfx = gfx; this.L = L; this.b = b; this.ch = ch; this.q = gfx.q;
    this.scene = new THREE.Scene(); this.root = new THREE.Group(); this.scene.add(this.root);
    this.R = rng(L.seed ^ 0x9e37); this.ticks = []; this.own = []; this.batch = {}; this.ground = () => 0;
    this.camBox = null; this.emitters = []; this.crowd = []; this.stage = { x: 0, z: 0, r: 2.2 }; this.props = list(b.p.props);
    this.far = 900; this.lamps = []; this.look = { gi: 1, contact: 1, air: null, exposure: 1, bloom: 0.5, thresh: 1, ao: 0.8, aoR: 0.8, sat: 1.05, contrast: 0.25, vig: 0.45, tint: [1, 1, 1], lift: [0, 0, 0], rays: 0, rayCol: [1, 0.9, 0.7] };
    this.clearing = !['explore', 'run', 'hunt', 'fight'].includes(b.mode); this.shadowR = 22; this.lights = 0; this.ambient = null;
  }
  rnd(a = 0, b = 1) { return a + (b - a) * this.R(); }
  n(c) { return Math.max(1, Math.round(c * this.q.density)); }
  keep(o) { this.own.push(o); return o; }
  async load(props, mats = [], sky = []) {
    sky = [...sky, 'moon', 'giant'];
    const [p, , s] = await Promise.all([loadProps([...new Set(props.flatMap(n => (LOD.has(n) ? [n, n + '_lo'] : [n])))], this.q.lowTex), loadMaterials([...mats, 'brushed', 'grain'], this.q.lowTex), loadSky(['noise', 'puff', ...sky]), loadDressing(this.q.lowTex)]);
    this.P = p; this.S = s; this.kit = new Kit(p, this.pal ?? {});
  }
  async mood(name, o = {}) {
    const M = this.M = { ...MOODS[name], ...o }; this.moodName = name;
    const e = await hdr(M.env); this.scene.environment = this.gfx.env(M.env, e); this.scene.environmentIntensity = M.envI;
    this.sunDir = V3(...M.dir).normalize();
    const s = this.sun = new THREE.DirectionalLight(M.sun, M.sunI); this.scene.add(s, s.target);
    if (this.q.shadow) { s.castShadow = true; s.shadow.mapSize.set(this.q.shadow, this.q.shadow); s.shadow.bias = -0.0006; s.shadow.normalBias = 0.05; this.setShadow(this.shadowR); }
    this.hemi = new THREE.HemisphereLight(...M.hemi); this.scene.add(this.hemi);
    if (M.fog !== undefined) { this.scene.fog = new THREE.FogExp2(M.fog, M.fogD); this.scene.background = new THREE.Color(M.fog); } else this.scene.background = new THREE.Color(0x000000);
    Object.assign(this.look, M.look, o.look2);
    this.look.air = o.haze === null ? null : (HAZE[name] || o.haze) ? { ...HAZE[name], ...o.haze } : null;
    this.lighting = { ...AIR[name], bounce2: M.sun, bounce2K: 0.08 * M.sunI, bounceDir: V3(-this.sunDir.x, 0.15, -this.sunDir.z).normalize(), ...o.air };
    this.follow(V3(0, 0, 0));
  }
  setShadow(r) { const c = this.sun.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = r * 6; c.updateProjectionMatrix(); this.shadowR = r; }
  follow(p) { const r = this.shadowR, t = (r * 2) / (this.q.shadow || 1024); this.sun.target.position.set(Math.round(p.x / t) * t, p.y, Math.round(p.z / t) * t); this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, r * 3); }
  async sky(o = {}) {
    const M = this.M; let photo = null; if (M.photo) photo = (await loadSky([M.photo]))[M.photo];
    this.dome = skyDome({ top: M.top, hor: M.fog ?? M.hor, bot: M.bot, sun: this.sunDir, sunCol: M.sun, photo, photoK: 0.8, stars: M.stars ?? 0, noise: this.S.noise, rot: this.rnd(), ...o });
    this.scene.add(this.dome);
    if (M.stars || this.moodName === 'dusk') { // a moon and the outer giant hang over the world
      const far = new THREE.Group(); this.scene.add(far);
      const moon = planet(this.S, { kind: 'moon', r: 22, sun: V3(0.8, 0.3, 0.5), seg: 32 }); moon.position.set(-260, 260, -600); far.add(moon);
      if (this.ch.part >= 3) { const g = planet(this.S, { kind: 'giant', r: 40, sun: V3(-0.8, 0.3, 0.4), atmo: [0.6, 0.5, 0.4], seg: 32 }); g.position.set(330, 200, -600); far.add(g); }
      this.ticks.push((dt, t, cam) => far.position.copy(cam.position));
    }
  }
  stars(o = {}) { this.dome = starDome({ noise: this.S.noise, sun: this.sunDir, ...o }); this.scene.add(this.dome); }
  light(c, i, x, y, z, d = 20) {
    if (this.lights >= this.q.lights) return null; this.lights++;
    const l = new THREE.PointLight(c, i, d, 1.6); l.position.set(x, y, z); this.root.add(l); this.lamps.push(l); return l;
  }
  put(name, x, y, z, s = 1, ry = 0, o) { const m = this.kit.mesh(name, o); m.position.set(x, y, z); m.scale.setScalar(s); m.rotation.y = ry; this.root.add(m); return m; }
  // queued instancing
  add(name, x, y, z, s = 1, ry = this.rnd(0, TAU), cast = true, tilt = 0) {
    if (LOD.has(name) && (this.q.density < 1 || this.far > 2000 || this.out(x, z) > 24)) name += '_lo';
    const k = name + (cast ? '' : '|n'); const m = new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, ry, tilt * 0.7, 'YXZ')), typeof s === 'number' ? V3(s, s, s) : s);
    (this.batch[k] ??= []).push(m);
  }
  flush() { for (const [k, ms] of Object.entries(this.batch)) { const [n, c] = k.split('|'); this.root.add(this.kit.inst(n, ms, { cast: !c })); } this.batch = {}; }
  mesh(geo, mat, x = 0, y = 0, z = 0, { cast = false, recv = true } = {}) { fit(geo, mat); this.keep(geo); this.keep(mat); const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv; this.root.add(m); return m; }
  // distance outside the play area (negative inside)
  out(x, z) {
    const L = this.L;
    if (L.shape === 'disc') return Math.hypot(x, z) - L.r;
    if (L.shape === 'lane') return Math.max(Math.abs(x) - L.w, z - L.z0, L.z1 - z);
    return Math.max(Math.abs(x) - L.w, Math.abs(z - L.cz) - L.d);
  }
  get cz() { return this.L.shape === 'lane' ? -this.L.len / 2 : 0; }
  get ext() { return this.L.shape === 'lane' ? this.L.len / 2 + 10 : this.L.r ?? Math.max(this.L.w, this.L.d); }
  // random point whose distance outside the play area lies in [a, b]
  around(a, b) {
    const L = this.L;
    if (L.shape === 'lane') { const s = this.R() < 0.5 ? -1 : 1; if (this.R() < 0.12) return [this.rnd(-20, 20), this.R() < 0.5 ? L.z1 - this.rnd(a, b) : L.z0 + this.rnd(a, b)]; return [s * (L.w + this.rnd(a, b)), this.rnd(L.z1 - 10, L.z0 + 10)]; }
    const t = this.rnd(0, TAU), r = this.ext + this.rnd(a, b); return [Math.cos(t) * r, Math.sin(t) * r];
  }
  scatter(name, n, a, b, s0, s1, { cast = true, y = 0, tilt = 0, sink = 0 } = {}) {
    const k = this.L.shape === 'lane' ? 1.6 : 1;
    for (let i = this.n(n * k); i--;) { const [x, z] = this.around(a, b); const s = this.rnd(s0, s1); if (this.clearing && Math.hypot(x, z) < 6) continue; this.add(name, x, this.ground(x, z) + y - sink * s, z, s, undefined, cast, tilt ? this.rnd(-tilt, tilt) : 0); }
  }
  update(dt, t, cam, fx) { for (const f of this.ticks) f(dt, t, cam, fx); }
  dispose() {
    this.kit?.dispose(); for (const o of this.own) o.dispose?.();
    this.scene.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.material?.isShaderMaterial) { o.material.dispose(); o.geometry.dispose(); } });
    this.sun?.shadow.map?.dispose();
  }
}

// ---------- shared pieces
// How deep the ground is carved, as a share of one tile. Fine litter takes less than rutted mud.
const SOIL = { ground: 0.014, litter: 0.012, moss: 0.012, grass: 0.012, mud: 0.016 };
export function terrain(st, a, b, { size = 260, scale = 0.25, hill = 8, tint = 0xffffff, rough = 1, seg = 128, flat = 0, metal = 0, cz = st.cz } = {}) {
  const ph = st.rnd(0, 100);
  const h = (x, z) => { const o = st.out(x, z); if (o <= 1) return 0; const k = smooth((o - 1) / 40);
    return k * hill * (0.5 + 0.5 * Math.sin(x * 0.045 + ph) * Math.cos(z * 0.05 + ph * 2) + 0.25 * Math.sin(x * 0.13 + z * 0.11 + ph)) + smooth(o / 6) * 0.15 * Math.sin(x * 0.7 + z * 0.5); };
  st.ground = flat ? () => 0 : h;
  const g = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2).translate(0, 0, cz);
  const P = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); P.setY(i, st.ground(x, z)); uv.setXY(i, x * scale, z * scale); }
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ map: T_[a], normalMap: T_[a + '_n'] ?? null, roughnessMap: T_[a + '_r'] ?? null, roughness: rough, color: tint, metalness: metal });
  if (metal && T_[a + '_r']) m.metalnessMap = T_[a + '_r'];
  if (m.normalMap) m.normalScale.set(1, -1);
  if (budget.level && T_[a + '_n']) {
    const tb = k => ({ value: T_[b + k] ?? T_[a + k] });
    const pom = !!(budget.steps && T_[a + '_h']);
    const S = (t, uv, k = '1.0') => (pom ? `textureGrad(${t}, ${uv}, sDx * ${k}, sDy * ${k})` : `texture2D(${t}, ${uv})`);
    st.soil = { h: T_[a + '_h'], scale };
    // Up close a finer copy of the same ground is laid over it, so the floor underfoot stays crisp.
    const fine = pom && budget.level >= 3, dk = Math.max(2.5, 0.8 / scale).toFixed(2);
    shade(m, { height: T_[a + '_h'], terrain: true, world: Math.min(0.1, (SOIL[a] ?? 0.015) / scale), graze: 0.22, centre: 0.5, cavity: 0.35, anchored: false, imp: 0.4, age: 0.2, scale: 0.5, hooks: {
      key: 'terrain' + (fine ? dk : ''), uniforms: { tB: tb(''), tN: { value: st.S.noise }, tBN: tb('_n'), tBR: tb('_r'), sHeight2: tb('_h') },
      fpars: 'uniform sampler2D tB, tN, tBN, tBR;',
      pre: `float nz = texture2D(tN, vSUv * 0.043).r, nz2 = texture2D(tN, vSUv * 0.21).g, nz3 = texture2D(tN, vSUv * 0.017 + 0.5).r;
        float bl0 = smoothstep(0.4, 0.6, nz + (nz2 - 0.5) * 0.5);` + (pom ? 'sBlend = bl0;' : ''),
      map: `vec2 w = sUv, w2 = w * 0.83 + 0.3; vec4 ca = ${S('map', 'w')}; vec4 cb = ${S('tB', 'w2', '0.83')};
        ${pom ? `float ha = ${S('sHeight', 'w')}.r, hb = ${S('sHeight2', 'w2', '0.83')}.r;
        float bl = smoothstep(-0.3, 0.3, (bl0 - 0.5) * 1.6 + (hb - ha) * 0.8 * (1.0 - abs(bl0 * 2.0 - 1.0)));` : `float bl = smoothstep(0.42, 0.58, nz + (nz2 - 0.5) * 0.5 + (ca.g - 0.2) * 0.4);`}
        diffuseColor *= mix(ca, cb, bl) * (0.7 + 0.6 * nz3);
        ${fine ? `float fk = 1.0 - smoothstep(3.0, 11.0, -sP.z); vec2 wf = w.yx * ${dk} + 0.37, fx = sDx.yx * ${dk}, fy = sDy.yx * ${dk};
        if (fk > 0.0) { vec3 cf = mix(textureGrad(map, wf, fx, fy).rgb / max(textureLod(map, wf, 7.0).rgb, vec3(0.02)), textureGrad(tB, wf, fx, fy).rgb / max(textureLod(tB, wf, 7.0).rgb, vec3(0.02)), bl);
          diffuseColor.rgb *= mix(vec3(1.0), clamp(cf, 0.45, 2.0), fk * 0.75); }` : ''}`,
      rough: `vec4 tr = mix(${S('roughnessMap', 'w')}, ${S('tBR', 'w2', '0.83')}, bl); float roughnessFactor = roughness * tr.g;`,
      surf: 'sOcc *= 0.75 + 0.3 * tr.r;',
      normal: `vec3 mapN = mix(${S('normalMap', 'w')}.xyz, ${S('tBN', 'w2', '0.83')}.xyz, bl) * 2.0 - 1.0; mapN.xy *= normalScale;
        ${fine ? `if (fk > 0.0) { vec2 nf = (mix(textureGrad(normalMap, wf, fx, fy).xy, textureGrad(tBN, wf, fx, fy).xy, bl) * 2.0 - 1.0) * normalScale; mapN.xy += nf.yx * fk * 0.8; }` : ''}
        normal = normalize(tbn * mapN);`,
    } });
    return st.mesh(g, m);
  }
  m.onBeforeCompile = sh => {
    sh.uniforms.tB = { value: T_[b] ?? T_[a] }; sh.uniforms.tN = { value: st.S.noise };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tB, tN;')
      .replace('#include <map_fragment>', `vec2 w = vMapUv; float nz = texture2D(tN, w * 0.043).r, nz2 = texture2D(tN, w * 0.21).g;
        vec4 ca = texture2D(map, w); vec4 cb = texture2D(tB, w * 0.83 + 0.3);
        float bl = smoothstep(0.42, 0.58, nz + (nz2 - 0.5) * 0.5 + (ca.g - 0.2) * 0.4);
        diffuseColor *= mix(ca, cb, bl) * (0.7 + 0.6 * texture2D(tN, w * 0.017 + 0.5).r);`);
  };
  m.customProgramCacheKey = () => 'terrain';
  return st.mesh(g, m);
}

function cardGeo(quad, w, h, cross = 2) {
  const qu = (quad % 2) * 0.5, qv = Math.floor(quad / 2) * 0.5, gs = [];
  for (let i = 0; i < cross; i++) {
    const g = new THREE.PlaneGeometry(w, h).translate(0, h / 2 - 0.05, 0).rotateY(i * Math.PI / cross);
    const uv = g.attributes.uv, n = g.attributes.normal;
    for (let j = 0; j < uv.count; j++) { uv.setXY(j, qu + uv.getX(j) * 0.5, qv + (1 - uv.getY(j)) * 0.5); n.setXYZ(j, 0, 1, 0); }
    gs.push(g);
  }
  return mergeGeometries(gs);
}
export function tufts(st, quad, n, a, b, s0, s1, tint = 0xffffff) {
  const g = st.keep(cardGeo(quad, 1.4, 1.2));
  const m = st.keep(sway(surface('foliage', { alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8, bump: 0.5, color: tint }), 0.06, 'leaf'));
  const N = st.n(n * (st.L.shape === 'lane' ? 1.8 : 1)), im = new THREE.InstancedMesh(g, m, N), M = new THREE.Matrix4(), c = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const [x, z] = st.around(a, b), s = st.rnd(s0, s1) * (st.clearing && Math.hypot(x, z) < 6 ? 0 : 1);
    M.makeRotationY(st.rnd(0, TAU)).scale(V3(s, s, s)).setPosition(x, st.ground(x, z), z); im.setMatrixAt(i, M); im.setColorAt(i, c.setScalar(st.rnd(0.7, 1.2)));
  }
  im.receiveShadow = true; im.computeBoundingSphere(); st.root.add(im); return im;
}

// Many silk lines in one draw.
export function ropes(st, segs, r = 0.03, mat) {
  if (!segs.length) return null;
  const g = st.keep(new THREE.CylinderGeometry(1, 1, 1, 4, 1, true).translate(0, 0.5, 0));
  const im = new THREE.InstancedMesh(g, mat ?? st.kit.mat('rope'), segs.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V3(0, 1, 0);
  segs.forEach(([a, b, k = 1], i) => { const d = b.clone().sub(a), l = d.length(); q.setFromUnitVectors(up, d.normalize()); M.compose(a, q, V3(r * k, l, r * k)); im.setMatrixAt(i, M); });
  im.computeBoundingSphere(); st.root.add(im); return im;
}
export function sag(segs, a, b, drop, n = 6, k = 1) { let p = a; for (let i = 1; i <= n; i++) { const t = i / n, c = a.clone().lerp(b, t); c.y -= Math.sin(t * Math.PI) * drop; segs.push([p, c, k]); p = c; } }

export function glowMat(c, i = 2, o = {}) { return new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), ...o }); }
export function sprite(st, c, s, x, y, z, a = 1) {
  const m = new THREE.Sprite(st.keep(new THREE.SpriteMaterial({ map: st.S.puff, color: c, transparent: true, opacity: a, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })));
  m.position.set(x, y, z); m.scale.setScalar(s); st.root.add(m); return m;
}

// Soft shafts of light slanting through the canopy.
function shafts(st, n, c = 0xffe0b0, a = 0.07) {
  if (st.q.every) return;
  if (st.q.density < 0.5) n = Math.ceil(n / 2);
  if (st.q.vol) a *= 0.6; // marched light carries the rest
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; const g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 128);
  g.globalCompositeOperation = 'destination-in'; const g2 = g.createLinearGradient(0, 0, 0, 128); g2.addColorStop(0, 'rgba(0,0,0,0)'); g2.addColorStop(0.4, 'rgba(0,0,0,1)'); g2.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = g2; g.fillRect(0, 0, 64, 128);
  const t = st.keep(new THREE.CanvasTexture(cv));
  const m = st.keep(new THREE.MeshBasicMaterial({ map: t, color: c, transparent: true, opacity: a, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  const geo = st.keep(new THREE.PlaneGeometry(1, 1)), grp = new THREE.Group(); st.root.add(grp);
  for (let i = 0; i < n; i++) {
    const [x, z] = st.around(-st.ext * 0.8, 15); const s = new THREE.Mesh(geo, m); s.position.set(x, 9, z); s.scale.set(st.rnd(2, 6), 26, 1);
    s.quaternion.setFromUnitVectors(V3(0, 1, 0), st.sunDir); s.rotateY(st.rnd(0, 3)); grp.add(s);
  }
  st.ticks.push((dt, t) => { m.opacity = a * (0.8 + 0.2 * Math.sin(t * 0.4)); });
}

function fires(st, pts, s = 1) {
  st.emitters.push(...pts.map(([x, y, z]) => ({ kind: 'fire', x, y, z, s })));
  pts.slice(0, 2).forEach(([x, y, z], i) => { const l = st.light(0xff8030, 30 * s, x, y + 3, z, 25 * s); if (l) st.ticks.push((dt, t) => { l.intensity = 30 * s * (0.8 + 0.2 * Math.sin(t * 13 + i) * Math.sin(t * 7.3)); }); });
}

function obstacles(st, names, k = 1, o = {}) {
  st.L.obstacles.forEach((ob, i) => { const n = names[i % names.length]; const bb = st.P[n].geo.boundingBox; const w = o.w?.[n] ?? Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2; st.add(n, ob.x, (o.y ?? 0), ob.z, ob.r / w * k); });
}

// A domed shell of silk or membrane.
function shell(st, r, h, mat, { open = 0, seg = 40 } = {}) {
  const g = new THREE.SphereGeometry(r, seg, 16, 0, TAU, open, Math.PI / 2 - open + 0.05); g.scale(1, h / r, 1);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 8, uv.getY(i) * 3);
  const S = mat.userData.shade?.U; if (S) { S.sSurf.value.w = 0; S.sSss.value.w *= 0.4; } // seen from within, a dome has no rim
  return st.mesh(g, mat);
}
function disc(st, r, tex, { tint = 0xffffff, rep = 0.25, rough = 0.8, y = 0, o = {} } = {}) {
  const g = new THREE.CircleGeometry(r, 64).rotateX(-Math.PI / 2); const uv = g.attributes.uv, P = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, P.getX(i) * rep, P.getZ(i) * rep);
  return st.mesh(g, surface(tex, { color: tint, roughness: rough, look: floor(Math.min(0.12, (lookOf(tex)?.depth ?? 0.03) / rep)), ...o }), 0, y, 0);
}
function flatWeb(st, r, y = 0.03, x = 0, z = 0, a = 0.8) {
  const m = st.mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: T_.web, transparent: true, opacity: a, depthWrite: false, emissive: 0x111111, color: 0xaaaaaa, roughness: 0.4, side: THREE.DoubleSide }), x, y, z);
  m.renderOrder = 2; return m;
}

// ---------- builders
const NATURE = ['tree0', 'tree1', 'tree2', 'fern0', 'fern1', 'plant0', 'plant1', 'broadleaf0', 'rocks0', 'rocks1', 'rocks2', 'stump0', 'log0', 'twigs0', 'twigs1'];
const moodOf = st => (st.b.p.fx === 'fire' ? 'fire' : st.b.p.time ?? 'day');

function undergrowth(st, k = 1, macro = 1) {
  st.scatter('fern0', 14 * k, -st.ext * 0.9, 0, 0.7, 1.3, { cast: false });
  st.scatter('fern0', 24 * k, 0, 14, 1.2 * macro, 2.6 * macro, { cast: false });
  st.scatter('fern1', 24 * k, -2, 14, 1.5 * macro, 3.2 * macro, { cast: false });
  st.scatter('plant0', 16 * k, 0, 12, 1.5 * macro, 3 * macro, { cast: false });
  st.scatter('plant1', 16 * k, -1, 10, 1.2 * macro, 2.4 * macro, { cast: false });
  st.scatter('broadleaf0', 12 * k, 1, 12, 2 * macro, 4 * macro);
  st.scatter('twigs0', 14 * k, -st.ext, 6, 0.8, 1.6, { cast: false }); st.scatter('twigs1', 14 * k, -st.ext, 4, 1, 2, { cast: false });
  st.scatter('rocks1', 8 * k, 2, 20, 1, 2.5, { sink: 0.3 });
  st.scatter('log0', 4 * k, 1, 10, 1.5, 3, { sink: 0.05 });
  tufts(st, 2, 160 * k, -st.ext, 0, 0.3, 0.6); tufts(st, 2, 200 * k, 0, 22, 0.6 * macro, 1.2 * macro);
  tufts(st, 3, 90 * k, 0, 25, 1.2 * macro, 2.6 * macro);
  tufts(st, 0, 120 * k, 6, 30, 3, 6);
}
function woods(st, n = 40, a = 4, b = 70, s = 1, names = ['tree0', 'tree1', 'tree2']) {
  names.forEach((t, i) => { st.scatter(t, n * 0.4 / names.length * 1.5, a, a + 18, 0.8 * s, 1.3 * s); st.scatter(t, n / names.length, a + 15, b, 1 * s, 1.6 * s, { cast: i === 0 }); });
}
function forestAir(st) {
  const m = st.moodName;
  if (m === 'night') st.ambient = { c: [1.5, 2.2, 0.6], n: 3, size: 0.12, glow: true };
  else if (m === 'fire') st.ambient = { c: [5, 1.8, 0.4], n: 14, size: 0.1, glow: true, rise: 2 };
  else { st.ambient = { c: [1.6, 1.4, 1], n: 5, size: 0.06, glow: true }; shafts(st, st.L.shape === 'lane' ? 26 : 14); }
  if (st.b.p.fx === 'plague') { st.ambient = { c: [0.9, 1.1, 0.4], n: 10, size: 0.1, glow: true }; st.look.sat = 0.7; st.look.tint = [0.98, 1.04, 0.9]; }
}

const B = {
  async forest(st) {
    const macro = st.L.look === 'macro';
    await st.load([...NATURE, 'orbweb', 'cocoon', 'tent0', 'deadtree'], ['ground', 'litter', 'moss', 'foliage', 'web']);
    await st.mood(moodOf(st)); await st.sky({ mixK: 0.85 });
    terrain(st, macro ? 'litter' : 'ground', macro ? 'ground' : 'moss', { scale: macro ? 0.2 : 0.22, size: st.ext * 2 + 220 });
    woods(st, 60, 3.5, 70, macro ? 1.6 : 1);
    undergrowth(st, 1, macro ? 1.5 : 1);
    obstacles(st, ['rocks0', 'stump0', 'rocks2'], 1.1, { y: -0.15 });
    forestAir(st);
  },
  async canopy(st) {
    await st.load(['bough', 'tree0', 'tree1', 'tree2', 'orbweb'], ['ground', 'moss', 'foliage', 'web']);
    await st.mood(moodOf(st), { fogD: 0.008, haze: { base: -32, height: 30, density: 0.008, reach: 90 }, air: { ground: -32, bounceH: 40 } }); await st.sky({ mixK: 0.85 });
    const z0 = st.L.shape === 'lane' ? 10 : 14, z1 = st.L.shape === 'lane' ? st.L.z1 - 10 : -14;
    // The branch is walked along at a low angle, so its bark is laid evenly and carved less deeply than a trunk's.
    const bg = st.P.bough.geo;
    if (!bg.userData.even) {
      bg.userData.even = true; const uv = bg.attributes.uv, B = bg.attributes.aSB, seen = new Set();
      for (const v of bg.index.array.subarray(0, bg.groups[0].count)) if (!seen.has(v)) { seen.add(v); uv.setY(v, uv.getY(v) * 2.2); if (B) B.setY(v, B.getY(v) / 1.5); }
    }
    const bark = st.keep(material('bark', {}, { depth: 0.045, max: 0.1, bend: 0.05, cavity: 0.35 }));
    for (let z = z0 + 40; z > z1 - 60; z -= 118) { const o = st.put('bough', 0, 0, z - 40); o.material[0] = bark; }
    const g = st.mesh(new THREE.PlaneGeometry(500, 500).rotateX(-Math.PI / 2), surface('moss', { color: 0x556644, roughness: 1, look: false }), 0, -32, st.cz);
    g.geometry.attributes.uv.array.forEach((v, i, a) => a[i] = v * 60);
    for (let i = st.n(70); i--;) { const s = i % 2 ? 1 : -1; st.add(['tree0', 'tree1', 'tree2'][i % 3], s * st.rnd(16, 90), -32 - st.rnd(0, 14), st.rnd(z1 - 80, z0 + 60), st.rnd(1.5, 2.4), undefined, i < 12); }
    st.add('tree1', 0, -32, z1 - 6, 2.2);
    for (let i = 0; i < 6; i++) { const w = st.put('orbweb', (i % 2 ? 1 : -1) * st.rnd(12, 18), st.rnd(-6, 4), st.rnd(z1, z0), 1.2, st.rnd(0, 3)); w.castShadow = false; }
    forestAir(st);
  },
  async plantation(st) {
    await st.load([...NATURE, 'wartree', 'mound', 'deadtree'], ['mud', 'ground', 'foliage']);
    await st.mood(moodOf(st), { fogD: 0.009 }); await st.sky({ mixK: 0.7 });
    terrain(st, 'mud', 'ground', { tint: 0xc8b8a0, hill: 4, size: st.ext * 2 + 260 });
    for (let x = -84; x <= 84; x += 7) for (let z = -84; z <= 84 + st.ext; z += 7) { const Z = z + st.cz - st.ext / 2; if (st.out(x, Z) > 2 && (st.out(x, Z) < 25 || (st.q.density > 0.5 ? (x / 7 + z / 7) % 2 === 0 : (x / 7) % 3 === 0))) st.add('wartree', x, st.ground(x, Z), Z, st.rnd(1.1, 1.6), undefined, st.out(x, Z) < 16); }
    obstacles(st, ['stump0', 'wartree'], 1, { w: { wartree: 1.3 } });
    st.scatter('log0', 14, -st.ext * 0.5, 10, 1.5, 2.5); st.scatter('stump0', 12, 0, 6, 1, 1.6);
    tufts(st, 2, 120, -st.ext, 20, 0.4, 0.8, 0xc8c090);
    st.put('mound', 30, -2, st.cz - st.ext - 70, 1.8);
    woods(st, 20, 60, 90, 1.3);
    forestAir(st);
    st.crowd.push({ c: 'ant_lo', n: 10, ring: [st.ext + 1, st.ext + 6], walk: true });
  },
  async ants(st) {
    await st.load(['mound', 'wartree', 'rocks0', 'rocks1', 'rocks2', 'stump0', 'deadtree', 'crystal', 'tree2', 'twigs0'], ['mud', 'ground', 'foliage', 'rock']);
    await st.mood(moodOf(st), { fogD: 0.01 }); await st.sky({ mixK: 0.5, photo: null, clouds: 0.5 });
    terrain(st, 'mud', 'ground', { tint: 0xb09880, hill: 10, size: st.ext * 2 + 260 });
    const mz = -st.ext - 26; st.put('mound', 0, -2, mz, 1.5, 0.4);
    const c = st.put('crystal', 0, 41, mz, 5); st.ticks.push(dt => c.rotation.y += dt * 0.3); sprite(st, 0x80c0ff, 24, 0, 42, mz, 0.4);
    st.scatter('mound', 14, 5, 50, 0.15, 0.45); st.scatter('deadtree', 10, 15, 60, 0.6, 1);
    st.scatter('wartree', 30, 20, 70, 1, 1.6, { cast: false });
    obstacles(st, ['rocks0', 'rocks1', 'rocks2'], 1.1, { y: -0.2 });
    st.scatter('rocks2', 16, 0, 20, 1, 3, { sink: 0.3 }); st.scatter('twigs0', 20, -st.ext, 5, 1, 2, { cast: false });
    forestAir(st);
    st.crowd.push({ c: 'ant_lo', n: 14, ring: [st.ext + 1, st.ext + 8], walk: true });
  },
  async fortress(st) {
    await st.load([ 'rocks0', 'rocks1', 'deadtree', 'cocoon'], ['mud', 'ground', 'soil', 'foliage']);
    await st.mood(moodOf(st), { fogD: 0.02 }); await st.sky();
    terrain(st, 'mud', 'ground', { hill: 3, size: st.ext * 2 + 200, tint: 0x908880 });
    // living walls of interlocked ants
    const { loadCreature } = await import('./creature.js'); const A = await loadCreature('ant_lo');
    const mat = st.keep(shade(new THREE.MeshStandardMaterial({ map: A.map, normalMap: st.q.lowTex ? null : A.nmap, roughnessMap: A.rmap, aoMap: A.rmap, aoMapIntensity: 0.6, vertexColors: true, roughness: 0.87, metalness: 0.1 }), { rim: 0.5, sss: [1, 0.45, 0.2, 0.6], through: 0.3 }));
    mat.normalScale.set(1, -1);
    const geo = st.keep(A.p.geo.clone()); geo.clearGroups();
    const N = st.n(2600), im = new THREE.InstancedMesh(geo, mat, N), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const walls = [];
    const nw = Math.round(st.ext * 1.1); for (let i = 0; i < nw; i++) { const a = i / nw * TAU, d = st.ext + st.rnd(5, 9); walls.push([Math.cos(a) * d, Math.sin(a) * d, st.rnd(5, 8), st.rnd(7, 16)]); }
    st.L.obstacles.forEach(o => walls.push([o.x, o.z, o.r * 1.2, 3]));
    const core = surface('soil', { color: 0x8a4030, roughness: 0.6 });
    const cg = st.keep(new THREE.SphereGeometry(1, 16, 10)); st.keep(core); fit(cg, core);
    for (const [x, z, r, h] of walls) { const m = new THREE.Mesh(cg, core); m.position.set(x, 0, z); m.scale.set(r * 0.9, h * 0.95, r * 0.9); m.castShadow = m.receiveShadow = true; st.root.add(m); }
    for (let i = 0; i < N; i++) {
      const [x, z, r, h] = walls[i % walls.length], a = st.rnd(0, TAU), t = Math.acos(st.rnd(0, 1));
      const n = V3(Math.cos(a) * Math.sin(t), Math.cos(t), Math.sin(a) * Math.sin(t));
      q.setFromUnitVectors(V3(0, 1, 0), n).multiply(new THREE.Quaternion().setFromEuler(e.set(0, st.rnd(0, TAU), 0)));
      M.compose(V3(x + n.x * r * 0.92, n.y * h * 0.96, z + n.z * r * 0.92), q, V3(1.8, 1.8, 1.8)); im.setMatrixAt(i, M);
    }
    im.receiveShadow = true; im.computeBoundingSphere(); st.root.add(im);
    st.ticks.push((dt, t) => { im.position.y = Math.sin(t * 2) * 0.03; });
    st.scatter('deadtree', 14, 20, 60, 1, 1.5, { cast: false });
    st.light(0xff9060, 120, 0, 10, -st.ext * 0.6, 50); st.light(0xffa070, 100, 12, 10, 8, 50); st.light(0x8090ff, 100, -14, 10, 0, 50);
    forestAir(st);
  },
  async battle(st) {
    st.pal = { glow: [[3, 3, 3], [2.5, 1.2, 0.4], [4, 1.2, 0.3]] };
    await st.load(['deadtree', 'rocks0', 'rocks1', 'rocks2', 'stump0', 'log0', 'tent0', 'tent1', 'pillar', 'mound'], ['mud', 'litter', 'foliage']);
    const md = moodOf(st); await st.mood(md === 'day' ? 'dusk' : md, { fogD: 0.014 }); await st.sky({ mixK: 0.4 });
    terrain(st, 'mud', 'litter', { hill: 6, size: st.ext * 2 + 240, tint: 0x9a9088 });
    st.scatter('deadtree', 30, 4, 60, 0.6, 1.2); st.scatter('stump0', 14, 0, 20, 1, 2); st.scatter('log0', 10, 0, 15, 2, 3.5);
    obstacles(st, ['rocks0', 'stump0', 'rocks2'], 1.1, { y: -0.15 });
    // sharpened stakes along the front
    const segs = []; for (let i = 0; i < 60; i++) { const [x, z] = st.around(1, 5); const y = st.ground(x, z); segs.push([V3(x, y - 0.3, z), V3(x * 1.05 + st.rnd(-1, 1), y + st.rnd(1.5, 3), z * 1.05), st.rnd(0.7, 1.3)]); }
    const r = ropes(st, segs, 0.12, st.keep(surface('grain', { color: 0x4a3828, roughness: 0.9, look: { geo: false, depth: 0, sss: null } }))); r.castShadow = true;
    for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 14, z = st.ext + 30 + st.rnd(0, 10); st.add('pillar', x, 0, z, 1.6); st.add(i % 2 ? 'tent0' : 'tent1', x + 5, st.rnd(8, 24), z, 1.6); }
    st.put('mound', -20, -2, -st.ext - 80, 1.6);
    tufts(st, 2, 100, -st.ext, 20, 0.4, 0.8, 0x908060);
    const pts = []; for (let i = 0; i < (md === 'fire' ? 12 : 4); i++) { const [x, z] = st.around(2, 16); pts.push([x, st.ground(x, z), z]); }
    fires(st, pts, md === 'fire' ? 2.2 : 1.4);
    forestAir(st); if (md !== 'fire') st.ambient = { c: [4, 1.6, 0.4], n: 5, size: 0.08, glow: true, rise: 1.5 };
    st.crowd.push({ c: 'ant_lo', n: 16, ring: [st.ext + 6, st.ext + 16], walk: true });
  },
  async crash(st) {
    await st.load([...NATURE, 'wreck', 'deadtree'], ['mud', 'ground', 'foliage']);
    await st.mood(moodOf(st), { fog: 0x1c1a14, fogD: 0.022, hor: 0x1c1a14 }); await st.sky();
    terrain(st, 'mud', 'ground', { size: 280 });
    woods(st, 40, 6, 70, 1.1);
    undergrowth(st, 0.6, 0.8);
    obstacles(st, ['rocks0', 'stump0'], 1.1, { y: -0.15 });
    const w = st.put('wreck', 4, -0.4, -st.ext - 9, 1.5, 0.5); w.rotation.z = 0.15;
    fires(st, [[3, 1, -st.ext - 11], [-6, 0, -st.ext - 6], [10, 0, -st.ext - 6]], 1.6);
    st.ambient = { c: [4, 1.8, 0.5], n: 8, size: 0.08, glow: true, rise: 1.5 };
    st.torch = true;
  },
  async city(st) {
    const look = st.L.look, poor = look === 'poor', metro = look === 'metro' || look === 'landing', ruins = look === 'ruins', land = look === 'landing';
    const md = moodOf(st), night = md === 'night' || md === 'dusk';
    st.pal = { glow: [[3, 3, 3], ruins ? [0.1, 0.1, 0.1] : metro ? (night ? [0.6, 2.6, 2.2] : [0.4, 1.4, 1.3]) : night ? [3, 1.8, 0.7] : [1.6, 1.1, 0.6], [3, 1.2, 0.3]],
      silk: ruins ? 0x8a8478 : poor ? 0xb8a890 : 0xeee6d6, silkE: night && !ruins ? (metro ? 0x0a2a28 : 0x2a1a0a) : 0x000000, leaf: ruins ? 0x9a9070 : 0xffffff };
    await st.load([...NATURE, 'tent0', 'tent1', 'tent2', 'pillar', 'cocoon', 'orbweb', 'deadtree', 'capsule', 'transmitter', 'vats', 'wartree'], [land ? 'grass' : 'ground', land ? 'ground' : 'moss', 'foliage', 'web', 'silk']);
    await st.mood(md, { fogD: 0.006 }); await st.sky({ mixK: 0.6 });
    terrain(st, land ? 'grass' : 'ground', land ? 'ground' : 'moss', { tint: land ? 0xa8b8a0 : 0xffffff, hill: 5, size: st.ext * 2 + 300 });
    const segs = [], tops = [];
    const nT = Math.max(14, st.n(land ? 18 : 34));
    for (let i = 0; i < nT; i++) {
      let [x, z] = st.around(land ? 22 : 4, i < nT / 2 ? (land ? 40 : 22) : 70); const y = st.ground(x, z) - 0.5;
      const big = i % 3 === 0; st.add(ruins ? 'deadtree' : big ? (i % 2 ? 'tree1' : 'tree0') : 'pillar', x, y, z, big ? 1.5 : st.rnd(1.3, 2), undefined, i < 12);
      const levels = ruins ? 1 : metro ? 4 : poor ? 2 : 3;
      for (let j = 0; j < levels; j++) {
        const a = st.rnd(0, TAU), d = st.rnd(3, 7), p = V3(x + Math.cos(a) * d, y + 2.5 + j * st.rnd(5, 8) + st.rnd(0, 2), z + Math.sin(a) * d);
        if (st.out(p.x, p.z) < 2.5) { p.x = x; p.z = z; }
        st.add(['tent0', 'tent1', 'tent2'][(i + j) % 3], p.x, p.y, p.z, st.rnd(1, 1.8) * (poor ? 0.8 : 1), undefined, i < 14, ruins ? 0.5 : 0);
        segs.push([V3(x, p.y + 4, z), p, 1.5]); tops.push(p);
        if (j && !ruins && st.R() < 0.5) { const c = p.clone().add(V3(st.rnd(-3, 3), -3, st.rnd(-3, 3))); st.add('cocoon', c.x, c.y, c.z, st.rnd(0.6, 1.2), 0, false); segs.push([p, c]); }
      }
    }
    for (let i = 0; i < tops.length; i++) for (let j = i + 1; j < tops.length; j++) { const d = tops[i].distanceTo(tops[j]); if (d < 26 && d > 8 && st.R() < (ruins ? 0.15 : 0.5)) { sag(segs, tops[i], tops[j], d * 0.08, 6, 2); if (st.R() < 0.3) sag(segs, tops[i].clone().setY(tops[i].y + 1.5), tops[j].clone().setY(tops[j].y + 1.5), d * 0.06, 6, 1); } }
    // lines crossing high over the square
    for (let i = 0; i < (ruins ? 3 : 10) && tops.length > 2; i++) { const a = tops[Math.floor(st.rnd(0, tops.length))], b = tops[Math.floor(st.rnd(0, tops.length))]; if (a.y > 9 && b.y > 9) sag(segs, a, b, 2, 10, 2); }
    if (!land && !ruins && st.L.shape === 'disc') for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.4, d = st.ext * 0.55; const p = V3(Math.cos(a) * d, st.rnd(9, 13), Math.sin(a) * d); st.add(i % 2 ? 'tent0' : 'tent2', p.x, p.y, p.z, 1.1); for (let j = 0; j < 3; j++) { const b = a + (j - 1) * 0.7; sag(segs, p, V3(Math.cos(b) * (st.ext + 8), 16, Math.sin(b) * (st.ext + 8)), 1, 6, 1.5); } }
    ropes(st, segs, 0.03);
    woods(st, 24, 40, 90, 1.6);
    for (let i = 0; i < 8; i++) { const [x, z] = st.around(4, 20); st.add('orbweb', x, st.rnd(5, 14), z, st.rnd(0.8, 1.5), undefined, false); }
    if (!land) { const [x, z] = [0, (st.L.shape === 'lane' ? st.L.z1 : -st.ext) - 16]; st.put('tree1', x, 0, z, 2.6); if (!ruins) for (let i = 0; i < 7; i++) st.add('tent1', x + Math.cos(i * 2.4) * 9, 14 + i * 6, z + Math.sin(i * 2.4) * 9, 2.2); }
    if (metro && !land) { st.scatter('transmitter', 5, 2, 12, 1, 1.5); st.scatter('vats', 4, 2, 10, 1, 1.3); }
    if (metro || st.props.includes('capsules')) for (let i = 0; i < 3; i++) {
      const y = 12 + i * 5, z = st.cz - 20 + i * 18, a = V3(-80, y, z - 20), b = V3(80, y + 4, z + 20); ropes(st, [[a, b, 2]], 0.04);
      for (let j = 0; j < 3; j++) { const c = st.put('capsule', 0, 0, 0, 1.3); c.lookAt(b.clone().sub(a)); const o = st.rnd(); st.ticks.push((dt, t) => { c.position.lerpVectors(a, b, (o + t * 0.03) % 1); c.position.y -= 1.5; }); }
    }
    undergrowth(st, land ? 0.5 : 0.35, 1);
    if (land) tufts(st, 2, 500, -st.ext, 30, 0.4, 0.8);
    obstacles(st, ['stump0', 'rocks1'], 1.1, { y: -0.1 });
    forestAir(st);
    if (night && !ruins) { st.light(metro ? 0x40e0c0 : 0xffa050, 60, -10, 8, -10, 40); st.light(metro ? 0x60a0ff : 0xff8040, 50, 12, 7, 4, 40); }
    if (!ruins && st.L.shape === 'disc') st.crowd.push({ c: 'portia_lo', n: 8, ring: [st.ext + 1, st.ext + 6], walk: true });
  },
  async temple(st) {
    const ch = st.L.look === 'chamber', r = st.L.r, md = moodOf(st), night = md === 'night';
    st.pal = { glow: [[3, 3, 3], ch ? [3, 1.8, 0.8] : [1.2, 2, 3.5], [3, 1.4, 0.4]], silkE: ch ? 0x1a1008 : 0x0a0c14 };
    await st.load(['pillar', 'crystal', 'cocoon', 'tent0', 'tent1', 'tree1', 'orbweb', 'transmitter', 'vats'], ['silk', 'web', 'weave', 'bark']);
    await st.mood(ch ? 'cave' : md, ch ? { fog: 0x1a120c, fogD: 0.02, sun: 0xffc890, hemi: [0xffd8b0, 0x302018, 0.9] } : { fogD: 0.008, haze: { reach: 30, sun: 0.25 } }); // the silk walls write no depth, so the air stops at them
    if (!ch) await st.sky({ mixK: 0.5, clouds: night ? 0 : 0.4 });
    disc(st, r + 3, 'weave', { tint: ch ? 0x9a8060 : 0x8a8070, rep: 0.16, rough: 0.7 });
    flatWeb(st, r + 2, 0.03, 0, 0, 0.3);
    st.mesh(column(3, r + 3, 30, { seg: 40, rows: 20, tile: 5, rough: 0.06 }), surface('bark', { roughness: 1 }), 0, -15.05, 0);
    const segs = [], n = ch ? 8 : 12, R = r + 2;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU, p = V3(Math.cos(a) * R, 0, Math.sin(a) * R); st.add('pillar', p.x, 0, p.z, V3(0.6, ch ? 0.4 : 0.6, 0.6));
      const top = V3(p.x, ch ? 9 : 14, p.z), apex = V3(0, ch ? 11 : 20, 0);
      sag(segs, top, apex, 1, 6, 1.5);
      const b = (i + 1) / n * TAU, q = V3(Math.cos(b) * R, top.y, Math.sin(b) * R); sag(segs, top, q, 2, 5);
      for (let k = 1; k < 5; k++) { const f = k / 5; segs.push([top.clone().lerp(apex, f), q.clone().lerp(apex, f), 0.6]); }
      if (i % 2) st.add('cocoon', p.x * 0.8, top.y - 1, p.z * 0.8, 0.5, 0, false);
    }
    ropes(st, segs, 0.035);
    if (ch) {
      shell(st, r + 4, 12, surface('silk', { color: 0xd8c0a0, side: THREE.BackSide, roughness: 0.8, emissive: 0x201408 }));
      st.light(0xffb070, 50, 0, 7, 0, 25); st.light(0x80a0ff, 20, -5, 3, -4, 15);
      st.put('vats', -r + 1, 0, -3, 0.7); st.stage = { x: 0, z: 0, r: 2.2 };
      st.camBox = { r: r + 2, h: 7 };
    } else {
      shell(st, r + 3, 20, surface('silk', { roughness: 0.7, color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: budget.level ? 0.22 : 0.35, depthWrite: false }), { open: 0.5 });
      for (let i = 0; i < 14; i++) { const a = st.rnd(0, TAU), d = st.rnd(40, 90); st.add('tree1', Math.cos(a) * (d + 30), -50, Math.sin(a) * d, 2, undefined, false); st.add('tent1', Math.cos(a) * d * 0.8, st.rnd(-15, 5), Math.sin(a) * d * 0.8, 2.5, undefined, false); }
      st.mesh(new THREE.CircleGeometry(400, 32).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1e2a18, roughness: 1 }), 0, -44, 0);
      // the crystal at the heart
      st.mesh(column(1.3, 0.8, 1.2, { seg: 24, rows: 6, tile: 1.5, rough: 0.07 }), st.keep(material('bark')), 0, 0.6, -4, { cast: true }).material.vertexColors = false;
      st.mesh(new THREE.CircleGeometry(0.86, 24).rotateX(-Math.PI / 2), surface('bark2', { roughness: 0.9, color: 0xc8b090 }), 0, 1.2, -4);
      const c = st.put('crystal', 0, 2.4, -4, 1.8); st.ticks.push((dt, t) => { c.rotation.y += dt * 0.4; c.position.y = 2.4 + Math.sin(t) * 0.1; });
      st.light(0x70b0ff, 40, 0, 3.5, -3, 20); sprite(st, 0x4080ff, 6, 0, 2.6, -4, 0.5);
      st.stage = { x: 0, z: 1.5, r: 2.6 };
      // the Messenger crossing the sky
      const s = sprite(st, new THREE.Color(3, 3, 4), 14, 0, 120, -300); st.ticks.push((dt, t) => { s.position.x = ((t * 6) % 400) - 200; });
      st.ambient = { c: [1, 1.5, 2.5], n: 4, size: 0.08, glow: true, rise: 0.3 };
    }
  },
  async cave(st) {
    const look = st.L.look, r = st.L.r;
    const tint = look === 'prison' ? [0.6, 0.8, 3] : look === 'kern' ? [0.8, 2.4, 3] : [0.8, 2.4, 1.4];
    st.pal = { glow: [[2.5, 2.8, 3.2], tint, [3, 1.3, 0.3]] };
    await st.load(['cave', 'vats', 'cocoon', 'orbweb', 'rocks0', 'rocks1', 'transmitter', 'crystal', 'sensor', 'console'], ['mud', 'soil', 'web', 'silk']);
    await st.mood('cave', look ? { sun: 0x90b0ff, fog: 0x080c14, hemi: [0x8090c0, 0x101018, 0.8] } : {});
    st.put('cave', 0, 0, 0, 1.15, 0, { cast: false });
    disc(st, 22, 'mud', { rep: 0.3, tint: 0x8a8480 });
    st.camBox = { r: 13.5, h: 6.5 };
    const segs = [];
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * TAU + 0.3, d = r + 2.2, x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (!look && i % 2 === 0) st.add('vats', x, 0, z, 0.9);
      else if (look === 'kern') { st.add('sensor', x, 0, z, 1.5); if (i % 3 === 0) st.add('console', x, 0, z, 1.3, -a - Math.PI / 2); }
      else st.add(i % 2 ? 'rocks0' : 'rocks1', x, -0.2, z, 1.4);
      st.add('cocoon', x * 0.8, 7.5, z * 0.8, st.rnd(0.5, 0.9), 0, false);
      sag(segs, V3(x, 8, z), V3(-x * 0.7, 7, -z), 2.5, 8);
    }
    ropes(st, segs, 0.02);
    for (let i = 0; i < 5; i++) { const a = i * 1.3; st.add('orbweb', Math.cos(a) * (r + 3), 4, Math.sin(a) * (r + 3), 0.7, -a + Math.PI / 2, false); }
    const c = new THREE.Color(...tint).multiplyScalar(0.4);
    st.light(c, 50, -6, 4, -5, 22); st.light(look ? 0x6060ff : 0xff9040, 40, 6, 4, 3, 22); st.light(c, 30, 4, 5, -8, 20);
    if (look === 'kern') {
      flatWeb(st, r, 0.03, 0, 0, 0.22); const k = st.put('crystal', 0, 3, -5, 2.5); st.ticks.push(dt => k.rotation.y += dt * 0.5); sprite(st, 0x40a0ff, 8, 0, 3.4, -5, 0.6);
      st.crowd.push({ c: 'ant_lo', n: 18, ring: [5, 9], walk: true }); st.stage = { x: 0, z: 0, r: 2 };
    }
    if (look === 'prison') st.crowd.push({ c: 'ant_lo', n: 5, ring: [6.5, 8], walk: true });
    st.ambient = { c: tint, n: 3, size: 0.07, glow: true, rise: 0.2 };
  },
  async hull(st) {
    const k = st.L.human ? 1 : 1.8;
    await st.load(['hullbit', 'sensor', 'gilgamesh', 'webnode', 'orbweb', 'cover0', 'cover1', 'cover2'], ['hull', 'plate', 'web'], ['planet', 'planet_m']);
    await st.mood('space', { dir: [0.7, 0.45, -0.3], envI: 0.4, sunI: 2.6, air: { ground: 0, grimeH: 0.8, bounceH: 8, bounce: 0x808890, bounceK: 0.5, bounce2: 0x60a080, bounce2K: 0.5, bounceDir: V3(-0.3, 0.2, -1).normalize(), dustK: 0.2, scale: 0.6 } }); st.stars(); st.far = 6000;
    const g = new THREE.PlaneGeometry(160 * k, 600, 40, 60).rotateX(-Math.PI / 2), P = g.attributes.position, uv = g.attributes.uv, R = 90 * k;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i); P.setY(i, Math.abs(x) < 24 ? 0 : -(Math.sqrt(R * R) - Math.sqrt(Math.max(0, R * R - (Math.abs(x) - 24) ** 2)))); uv.setXY(i, x * 0.08 / k, P.getZ(i) * 0.08 / k); }
    g.computeVertexNormals();
    const hm = material('hull', {}, floor(0.1, { scale: 0.4, hooks: undefined })); hm.vertexColors = false; hm.color.set(0x8a8c90); hm.metalness = 0.3; st.mesh(g, hm);
    // raised plating, conduit runs and equipment outside the play area
    const pm = st.keep(material('hull')); pm.vertexColors = false; pm.color.set(0x7c7e82); pm.metalness = 0.3; const bg = st.keep(bevelBox(1, 1, 1, 0.04));
    fit(bg, pm); const im = new THREE.InstancedMesh(bg, pm, 120), M = new THREE.Matrix4(), COV = ['cover0', 'cover1', 'cover2'];
    for (let i = 0; i < 120; i++) { const [x, z] = st.around(2, 60); const zz = z * 2.5, h = st.rnd(0.2, 1.6) * k, X = clamp(x, -40, 40); M.makeScale(st.rnd(1.5, 6) * k, h, st.rnd(1.5, 8) * k).setPosition(X, h / 2 - 0.3, zz); im.setMatrixAt(i, M);
      if (i % 3 === 0 && Math.abs(x) < 40) st.add(COV[i % 9 / 3], X, h - 0.3, zz, k * st.rnd(0.8, 1.6), (i % 2) * Math.PI / 2, false); }
    im.castShadow = im.receiveShadow = true; st.root.add(im);
    const pipes = []; for (const s of [-1, 1]) for (let j = 0; j < 3; j++) { const x = s * (21.5 + j * 0.7); pipes.push([V3(x, 0.25 * k, 300), V3(x, 0.25 * k, -300), 1 - j * 0.2]); }
    ropes(st, pipes, 0.25 * k, st.keep(surface('brushed', { color: 0x6a625a, metalness: 0.7, roughness: 0.45, look: { geo: false } })));
    for (let i = 0; i < 12; i++) { const [x, z] = st.around(5, 30); st.add('hullbit', clamp(x, -35, 35), -0.3, z * 1.5, k * st.rnd(0.8, 1.5)); }
    st.L.obstacles.forEach((o, i) => st.add(COV[i % 3], o.x, 0, o.z, V3(o.r * 1.05, o.r * 1.1, o.r * 1.05), o.k * 6));
    const pl = planet(st.S, { r: 1800, sun: st.sunDir, lights: 0.6 }); pl.position.set(-700, -1250, -2400); face(pl, undefined, 3); st.root.add(pl);
    st.put('gilgamesh', 0, -60, -420, 2.2, 0, { cast: false });
    for (let i = 0; i < 6; i++) st.add('webnode', st.rnd(-600, 600), st.rnd(150, 400), st.rnd(-900, -400), st.rnd(1, 2.5), undefined, false);
    st.ambient = { c: [1, 1, 1], n: 3, size: 0.08, glow: true };
  },
  async web(st) {
    st.pal = { glow: [[3, 3, 3], st.b.p.fx === 'alarm' ? [3.5, 0.8, 0.4] : [0.6, 2.4, 2], [3, 1, 0.3]], rope: 0xd8d8d0 };
    await st.load(['webnode', 'gilgamesh', 'orbweb'], ['weave', 'web', 'silk'], ['planet', 'planet_m']);
    await st.mood('space', { dir: [0.5, 0.6, -0.3], envI: 0.6, air: { ground: 0, bounceH: 8, age: 0.3 } }); st.stars(); st.far = 6000;
    const L = st.L, len = L.shape === 'lane' ? L.len + 80 : 80, w = (L.w ?? 4) + 1;
    const g = new THREE.PlaneGeometry(w * 2, len, 8, 80).rotateX(-Math.PI / 2), P = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); P.setX(i, x * (1 + 0.15 * Math.sin(z * 0.3))); P.setY(i, -0.3 * (x / w) ** 2); uv.setXY(i, x * 0.2, z * 0.2); }
    g.computeVertexNormals();
    st.mesh(g, surface('weave', { roughness: 0.6, side: THREE.DoubleSide, color: 0x8a867e, look: floor(0.04) }), 0, 0, st.cz);
    const segs = [], nodes = [];
    for (const s of [-1, 1]) for (let j = 0; j < 3; j++) segs.push([V3(s * (w + j * 0.8), j * 0.6, st.cz + len / 2), V3(s * (w + j * 0.8), j * 0.6, st.cz - len / 2), 2 - j * 0.5]);
    for (let z = st.cz + len / 2; z > st.cz - len / 2; z -= 6) for (const s of [-1, 1]) segs.push([V3(s * w, 0, z), V3(s * (w + 1.6), 1.2, z - 6), 0.7]);
    for (let i = 0; i < 16; i++) { const p = V3((i % 2 ? 1 : -1) * st.rnd(30, 160), st.rnd(-50, 50), st.cz + st.rnd(-250, 120)); nodes.push(p); st.add('webnode', p.x, p.y, p.z, st.rnd(0.5, 1.4), undefined, false); if (i < 8) segs.push([p, V3(Math.sign(p.x) * w, 0, p.z), 3]); }
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) if (nodes[i].distanceTo(nodes[j]) < 150) segs.push([nodes[i], nodes[j], 4]);
    ropes(st, segs, 0.03, st.keep(shade(new THREE.MeshStandardMaterial({ color: 0x9a9a94, roughness: 0.6 }), { rim: 0.3, sss: [1, 0.9, 0.75, 0.5], through: 0.5 })));
    st.add('webnode', 0, -4, st.cz - len / 2 - 10, 1.2);
    const pl = planet(st.S, { r: 1600, sun: st.sunDir, lights: 0.6 }); pl.position.set(300, -1900, -900); face(pl, undefined, 5); st.root.add(pl);
    st.put('gilgamesh', -250, 80, -600, 1, 0.8, { cast: false });
    if (st.b.p.fx === 'alarm') st.lasers = nodes;
  },
  async voyager(st) {
    st.pal = { glow: [[2, 2.6, 3], [0.6, 2.2, 1.6], [3, 1.6, 0.6]] };
    await st.load(['console', 'cocoon', 'crystal', 'vats', 'sensor'], ['membrane', 'weave', 'web', 'silk']);
    await st.mood('cave', { env: 'env_lab', envI: 0.7, sun: 0xfff0e0, fog: 0x14181a, fogD: 0.015, hemi: [0xd0e8ff, 0x403830, 1] });
    const r = st.L.r;
    disc(st, r + 5, 'weave', { tint: 0x7a6e62, rep: 0.25, rough: 0.6 });
    shell(st, r + 5, 9, surface('membrane', { side: THREE.BackSide, color: 0xa08870, roughness: 0.5, emissive: 0x100c08 }));
    const segs = [];
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; let p = V3(Math.cos(a) * (r + 4.5), 0, Math.sin(a) * (r + 4.5)); for (let j = 1; j <= 8; j++) { const t = j / 8 * 1.5, q = V3(Math.cos(a) * (r + 4.5) * Math.cos(t), 8.8 * Math.sin(t), Math.sin(a) * (r + 4.5) * Math.cos(t)); segs.push([p, q]); p = q; }
      if (i % 2) st.add('console', Math.cos(a) * (r + 1.5), 0, Math.sin(a) * (r + 1.5), 1, -a - Math.PI / 2); else { st.add('cocoon', Math.cos(a) * (r + 1), 5.2, Math.sin(a) * (r + 1), 0.6, 0, false); segs.push([V3(Math.cos(a) * (r + 1), 5.2, Math.sin(a) * (r + 1)), V3(Math.cos(a) * (r + 1), 6.4, Math.sin(a) * (r + 1)), 0.3]); } }
    ropes(st, segs, 0.15, st.keep(surface('grain', { color: 0x8a7060, roughness: 0.5, look: { geo: false, depth: 0 } })));
    const core = st.mesh(new THREE.SphereGeometry(1, 24, 16), glowMat(0x80c0ff, 4), 0, 6.5, 0); st.ticks.push((dt, t) => core.scale.setScalar(1 + Math.sin(t * 3) * 0.05));
    for (let i = 0; i < 3; i++) { const t = st.mesh(new THREE.TorusGeometry(1.6 + i * 0.4, 0.05, 8, 48), surface('brushed', { color: 0xc8a060, metalness: 1, roughness: 0.3 }), 0, 6.5, 0); st.ticks.push(dt => { t.rotation.x += dt * (0.5 + i * 0.3); t.rotation.y += dt * 0.4; }); }
    st.light(0x80c0ff, 60, 0, 5, 0, 25); st.light(0xffb080, 30, 6, 3, 5, 18);
    st.camBox = { r: r + 2.5, h: 5.5 };
  },
  async mind(st) {
    await st.load(['barrel', 'drone', 'brin', 'pod', 'gilgamesh', 'orbweb'], ['web'], ['planet', 'planet_m']);
    await st.mood('space', { envI: 0.6, sun: 0x80c0ff, sunI: 2, hemi: [0x4080ff, 0x000010, 1], look2: { bloom: 1.1, thresh: 0.6, ao: 0 } });
    st.stars({ nebula: 0x183c80, gain: 0.8 }); st.far = 3000;
    const m = new THREE.ShaderMaterial({ uniforms: { time: U.time, noise: { value: st.S.noise } }, transparent: true, depthWrite: false,
      vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying vec3 vP; uniform float time; uniform sampler2D noise; void main(){ vec2 p = vP.xz; float r = length(p), a = atan(p.y, p.x);
        float g = max(smoothstep(0.96, 1., abs(fract(r * 0.5) * 2. - 1.)), smoothstep(0.97, 1., abs(fract(a * 3.82) * 2. - 1.)));
        float w = 0.5 + 0.5 * sin(r * 0.8 - time * 2.); float n = texture2D(noise, p * 0.02 + time * 0.01).r;
        vec3 c = vec3(0.1, 0.4, 1.) * (g * (0.15 + w * 0.6) + n * 0.2); gl_FragColor = vec4(c, smoothstep(60., 10., r)); }` });
    st.mesh(new THREE.CircleGeometry(60, 64).rotateX(-Math.PI / 2), m);
    const segs = [], pts = Array.from({ length: 70 }, () => { const a = st.rnd(0, TAU), d = st.rnd(22, 70); return V3(Math.cos(a) * d, st.rnd(-10, 40), Math.sin(a) * d); });
    pts.forEach((p, i) => pts.slice(i + 1).forEach(q => { if (p.distanceTo(q) < 22) segs.push([p, q]); }));
    const net = ropes(st, segs, 0.05, st.keep(glowMat(0x3080ff, 1.5, { transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })));
    st.ticks.push(dt => net.rotation.y += dt * 0.01);
    const holo = (n, x, y, z, s) => { const o = st.put(n, x, y, z, s, 0, { cast: false }); o.material = st.keep(glowMat(0x50a0ff, 1.2, { wireframe: true, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false })); st.ticks.push(dt => o.rotation.y += dt * 0.1); return o; };
    holo('brin', -30, 14, -40, 0.3); holo('gilgamesh', 45, 16, -40, 0.12); holo('barrel', 10, 12, -45, 0.8); holo('pod', -40, 10, 20, 0.5);
    const pl = planet(st.S, { r: 60, sun: st.sunDir }); pl.position.set(0, -20, -160); st.root.add(pl);
    st.ambient = { c: [0.5, 1.2, 3], n: 10, size: 0.1, glow: true, rise: 0.6 };
    st.holo = true;
  },
  async edge(st) {
    // aboard the balloon gondola at the top of the sky
    await st.load(['capsule'], ['membrane', 'weave', 'bark2', 'web'], ['planet', 'planet_m']);
    await st.mood('space', { dir: [0.6, 0.3, -0.6], envI: 0.6, env: 'env_sky', hemi: [0x6080c0, 0x406050, 0.8], air: { age: 0.3, scale: 1 } });
    st.dome = skyDome({ top: 0x000004, hor: 0x16305e, bot: 0x203848, sun: st.sunDir, sunCol: 0xfff4e0, stars: 1, noise: st.S.noise }); st.scene.add(st.dome); st.far = 8000;
    const pl = planet(st.S, { r: 3000, sun: V3(0.5, 0.8, 0.2) }); pl.position.set(0, -3000, -1800); face(pl, undefined, 2); st.root.add(pl);
    disc(st, 4, 'weave', { tint: 0x8a7a66, rep: 0.4 });
    st.mesh(new THREE.SphereGeometry(4.2, 32, 16, 0, TAU, Math.PI / 2, Math.PI / 2).scale(1, 0.6, 1), surface('bark2', { side: THREE.DoubleSide, roughness: 0.8 }));
    st.mesh(new THREE.TorusGeometry(4.1, 0.15, 8, 48).rotateX(Math.PI / 2), surface('grain', { color: 0x6a5040, roughness: 0.7 }), 0, 0.1, 0);
    const env = st.mesh(new THREE.SphereGeometry(16, 48, 32), surface('membrane', { roughness: 0.5 }), 0, 52, 0); env.scale.set(1, 1.35, 1);
    const segs = []; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; segs.push([V3(Math.cos(a) * 4, 0, Math.sin(a) * 4), V3(Math.cos(a) * 12, 40, Math.sin(a) * 12)]); } ropes(st, segs, 0.03);
    st.put('capsule', 3, -3.5, -6, 1);
    st.stage = { x: 0, z: 0, r: 1.8 };
  },
  room: roomSet, corridor: roomSet,
};

const ROOMS = { set_comms: [5.6, 4.6, 3.3], set_cryo: [4.1, 5.6, 3], set_small: [3.2, 3.2, 2.8], set_cabin: [1.9, 4.2, 2.4], set_window: [5.6, 4.1, 4.2], set_hall: [11.5, 11.5, 6.6], set_corridor: [2.1, 999, 3.1] };
const LOOKS = {
  brin: { env: 'env_lab', envI: 1, sun: 0xf0f4ff, sunI: 2, glow: [[3, 3.2, 3.5], [0.5, 2, 3], [3, 1.5, 0.5]], key: 0xcfe0ff, screen: 'planet' },
  cold: { sun: 0xa8c8ff, glow: [[1.8, 2.6, 3.6], [0.3, 1.6, 3], [3, 1, 0.3]], key: 0x70a8ff },
  warm: { sun: 0xffe0c0, glow: [[3.4, 2.8, 2.2], [2.6, 1.6, 0.6], [3, 1, 0.3]], key: 0xffc890 },
  pod: { sun: 0xc0d0ff, glow: [[2, 2.4, 3], [0.5, 1.8, 3], [3, 1, 0.3]], key: 0x80b0ff, screen: 'planet' },
  dim: { sun: 0xffd0a0, sunI: 1, envI: 0.45, glow: [[2.4, 1.8, 1.2], [2.4, 1.4, 0.5], [3, 0.8, 0.2]], key: 0xffb070 },
  station: { sun: 0xa0e0d0, sunI: 1, envI: 0.45, glow: [[1.2, 2.4, 2.2], [0.4, 2.6, 1.8], [3, 1, 0.3]], key: 0x60d0c0, fog: 0x06100e },
  quarters: { sun: 0xfff0e0, glow: [[3, 2.8, 2.6], [0.6, 2.2, 2], [3, 1.4, 0.5]], key: 0xffe0c0 },
  shanty: { sun: 0xffc890, sunI: 1.1, envI: 0.5, glow: [[2.2, 1.6, 1], [2.6, 1.5, 0.6], [4, 1.8, 0.5]], key: 0xffa860, fog: 0x140e0a },
  wreck: { sun: 0xffb080, sunI: 0.9, envI: 0.4, glow: [[2, 1.2, 0.7], [2.6, 1.2, 0.4], [3.5, 0.8, 0.2]], key: 0xff9050, fog: 0x120c08 },
  shrine: { sun: 0xffc080, sunI: 0.9, envI: 0.4, glow: [[2.4, 1.6, 0.9], [3, 1.6, 0.5], [4, 1.8, 0.5]], key: 0xffa050 },
};

async function roomSet(st) {
  const L = st.L, b = st.b, k = L.k ?? 1, look = LOOKS[L.look] ?? {}, room = L.room, fx = b.p.fx;
  let glow = look.glow ?? [[3, 3.2, 3.6], [0.5, 2.2, 2.6], [3.5, 1.2, 0.3]];
  if (fx === 'alarm') glow = [[3.2, 0.7, 0.4], [3.5, 0.5, 0.2], [4, 1, 0.2]];
  if (fx === 'dim') glow = glow.map(c => c.map(v => v * 0.55));
  const cast = list(b.p.cast);
  const screen = cast.includes('kernface') ? 'face' : fx === 'alarm' ? 'alarm' : b.p.shot === 'moon' ? 'moon' : b.p.shot === 'station' ? 'grey' : look.screen ?? (st.ch.part >= 2 && st.ch.part <= 3 || st.ch.part === 7 ? (L.seed % 2 ? 'planet' : 'data') : 'data');
  st.pal = { glow, screen };
  const outside = room === 'set_window';
  await st.load([room, 'crate0', 'drum0', 'console', 'cryopod', 'shanty', 'shuttle', 'table', 'cage', 'uploader', 'embryos', 'sensor', 'orbweb', 'cabinet0', ...(L.look === 'quarters' ? ['station'] : [])], ['plate', 'web'], outside ? ['planet', 'planet_m', 'greyworld'] : []);
  const dimK = fx === 'dim' ? 0.6 : 1;
  st.shadowR = room === 'set_hall' ? 16 * k : 9;
  await st.mood('ship', { env: look.env ?? 'env_ship', envI: (look.envI ?? 0.7) * dimK, sun: fx === 'alarm' ? 0xff7050 : look.sun ?? 0xdfe8ff, sunI: (look.sunI ?? 1.6) * dimK, fog: look.fog ?? 0x0a0c10, fogD: room === 'set_corridor' ? 0.035 : 0.012,
    ...(fx === 'alarm' ? { hemi: [0xff6040, 0x200808, 0.7] } : {}),
    air: { age: roomAge(L.look, st.ch.part), dustK: L.look === 'brin' ? 0 : 0.15 + roomAge(L.look, st.ch.part) * 0.3, grimeH: 1.1 * k, scale: 1 / k, rim: look.key ?? 0x90c0ff, rimK: 0.7, bounce: look.key ?? 0x90a0b0, bounceK: 0.35, bounceH: 3 * k },
    haze: { lamps: room === 'set_hall' ? 0.25 : 0.5 } });
  if (room === 'set_corridor') {
    const z0 = (L.shape === 'lane' ? L.z0 : L.d) + 12, z1 = (L.shape === 'lane' ? L.z1 : -L.d) - 24;
    st.roomK = k; st.mods = [];
    for (let z = z0; z > z1; z -= 12 * k) { const f = Math.round(z / 12) & 1; st.add('set_corridor', 0, 0, z, k, f ? Math.PI : 0, false); st.mods.push([z, f ? -1 : 1]); }
    st.camBox = { x: 2 * k, z: 999, h: 3 * k };
    for (let z = z0; z > z1; z -= st.rnd(8, 16)) st.add(st.R() < 0.5 ? 'crate0' : 'drum0', (st.R() < 0.5 ? -1 : 1) * 2.05 * k, 0, z, k * (L.look === 'wreck' ? 1 : 0.8));
  } else {
    // A hall that is played in is built larger, so its shelters and gantries stay clear of the floor and the camera.
    const s = room === 'set_hall' && GROUND.has(b.mode) ? k * 1.45 : k;
    st.roomK = s; st.put(room, 0, 0, 0, s, 0, { cast: false });
    if (room === 'set_brin') st.camBox = { r: 7.2, h: 4.2 }; else { const [x, z, h] = ROOMS[room]; st.camBox = { x: (s > k ? 9.6 : x) * s, z: z * s, h: h * s }; }
  }
  const key = fx === 'alarm' ? 0xff4020 : look.key ?? 0x90c0ff;
  const big = room === 'set_hall' ? 4 : 1;
  const l1 = st.light(key, 14 * big * k * dimK, -1.5 * big, 2.6 * (big > 1 ? 2 : 1) * k, -1.5 * big, 14 * big * k);
  const l2 = st.light(fx === 'alarm' ? 0xff3010 : 0xffd8b0, 8 * big * k * dimK, 2 * big, 2.4 * (big > 1 ? 2 : 1) * k, 2.5 * big, 14 * big * k);
  if (room === 'set_corridor') st.ticks.push((dt, t, cam) => { if (l1) l1.position.set(0, 2.8 * k, cam.position.z - 8 * k); if (l2) l2.position.set(0.5, 2.6 * k, cam.position.z - 1); });
  if (fx === 'alarm') st.ticks.push((dt, t) => { const p = 0.55 + 0.45 * Math.sin(t * 4); if (l1) l1.intensity = 22 * big * k * p; st.kit.mat('glow').emissive.setRGB(3.2 * p, 0.7 * p, 0.4 * p); });
  if (L.look === 'wreck' || L.look === 'station') st.ticks.push((dt, t) => { if (l2) l2.intensity = 8 * big * k * (Math.sin(t * 23) * Math.sin(t * 3.1) > 0.8 ? 0.2 : 1); });
  st.stage = { set_comms: { x: 0, z: 0.6, r: 1.7 }, set_cryo: { x: 0, z: 0, r: 1.1 }, set_small: { x: 0, z: 0.2, r: 1.25 }, set_cabin: { x: 0, z: 0.6, r: 1.3, line: true }, set_window: { x: 0, z: -1.2, r: 1.5 }, set_hall: { x: 0, z: 2, r: 1.9 }, set_brin: { x: 0, z: 4, r: 1.7 }, set_corridor: { x: 0, z: 0, r: 1.2 } }[room];
  if (room === 'set_brin') { const h = planet((await loadSky(['planet', 'planet_m', 'noise'])), { r: 0.7, sun: V3(1, 0.5, 0.5), seg: 48 }); h.position.set(0, 2, 0); st.root.add(h); st.ticks.push(dt => h.rotation.y += dt * 0.1); }
  if (outside) {
    st.stars(); st.far = 6000; const grey = L.look === 'quarters';
    const pl = planet(st.S, { kind: grey ? 'greyworld' : 'planet', r: 900, sun: V3(0.8, 0.4, 0.3), atmo: grey ? [0.6, 0.6, 0.6] : undefined }); pl.position.set(250, -500, -1500); st.root.add(pl);
    st.scene.fog = null; st.ticks.push(dt => pl.rotation.y += dt * 0.005);
    if (grey) { const o = st.put('station', -260, 40, -800, 1.2, 1.1, { cast: false }); o.rotation.z = 0.3; }
  }
  if (room === 'set_hall') {
    const shanty = L.look === 'shanty' || L.look === 'wreck' || st.props.includes('cage') || st.props.includes('uploader') || (st.ch.id === '5.7');
    const open_ = GROUND.has(b.mode), edge = (open_ ? 14.2 : 10) * k, dais = st.ch.id === '5.7' && b.mode === 'fight';
    if (shanty) {
      for (const s of [-1, 1]) for (const z of open_ ? [-9, 0, 9] : [-6, 5]) st.add('shanty', s * edge, 0, z * k, k, s * -Math.PI / 2);
      if (!st.props.includes('uploader') && !dais) for (const x of open_ ? [-5, 5] : [0]) st.add('shanty', x * k, 0, -edge, k, 0);
    } else if (L.look === 'bay') st.put('shuttle', -5, 0, -6, 0.9, 0.9);
    if (dais) { st.put('uploader', 0, 0, -13, 0.8); st.light(0x80c0ff, 50, 0, 5, -9, 18); }
    for (const o of L.obstacles) for (let i = 0; i < 4; i++) st.add(i % 2 ? 'crate0' : 'drum0', o.x + Math.cos(i * 1.6) * o.r * 0.6, 0, o.z + Math.sin(i * 1.6) * o.r * 0.6, 1.3 * k);
    const wall = (open_ ? 15.5 : 10.6) * k;
    for (let i = 0; i < 14; i++) { const s = i % 2 ? 1 : -1; st.add(i % 3 ? 'crate0' : 'drum0', s * (wall + st.rnd(0, 0.6) * k), 0, st.rnd(-1, 1) * wall, 1.2 * k); }
  }
  if (L.giant && room !== 'set_hall') for (let i = 0; i < 8; i++) st.add('orbweb', (i % 2 ? 1 : -1) * (st.camBox.x - 0.3), 2.5 * k, st.rnd(-1, 1) * Math.min(st.camBox.z, 16), 0.35 * k, Math.PI / 2 + st.rnd(-0.5, 0.5), false);
  if (L.look === 'shrine') { st.put('cryopod', 0, 0, -2.2, 1, Math.PI / 2); for (let i = 0; i < 9; i++) st.mesh(new THREE.SphereGeometry(0.04, 8, 6), glowMat(0xffa040, 5), -1.2 + i * 0.3, 0.05, -1.5 + st.rnd(-0.1, 0.1)); st.stage = { x: 0, z: 0.6, r: 1.1 }; }
  if (room === 'set_small' && L.look === 'dim') { st.add('cabinet0', 2.9, 0, 1.6, 1.3, -Math.PI / 2); st.add('cabinet0', 2.9, 0, 2.4, 1.3, -Math.PI / 2); }
  if (L.look === 'pod') st.put('cryopod', -1.6, 0, -2.3, 0.9, Math.PI / 2 + 0.3);
  st.ambient = { c: [0.8, 0.8, 0.8], n: 1.5, size: 0.025, glow: true };
}

// Story props placed around the stage.
async function dress(st) {
  const S = st.stage, has = p => st.props.includes(p), L = st.L;
  const need = { airship: 'airship', cage: 'cage', coffin: 'cryopod', machine: 'transmitter', shuttle2: 'shuttle', table: 'table', uploader: 'uploader', embryos: 'embryos', crystal: 'crystal', web: 'orbweb', webs: 'orbweb', pen: 'pillar' };
  const names = st.props.map(p => need[p]).filter(n => n && !st.P[n]);
  if (has('webs')) names.push('cocoon', 'tent2');
  if (names.length) { Object.assign(st.P, await loadProps(names, st.q.lowTex)); }
  if (has('web') || has('webs') || has('pen') || has('sculpture')) await loadMaterials(['web', 'silk'], st.q.lowTex);
  if (has('airship')) { const a = st.put('airship', 0, 45, (L.z1 ?? -40) - 60, 1.2, 0.6, { cast: false }); const segs = []; for (let i = 0; i < 12; i++) segs.push([V3(st.rnd(-15, 15), 25, a.position.z + st.rnd(-15, 15)), V3(st.rnd(-10, 10), 0, (L.z1 ?? -40) - st.rnd(2, 20))]); ropes(st, segs, 0.05); }
  if (has('ants')) st.crowd.push({ c: 'ant_lo', n: 14, ring: [5, 12], walk: true });
  if (has('beetles')) st.crowd.push({ c: 'beetle', n: 4, ring: [4, 7], walk: true });
  if (has('crowd')) st.crowd.push(L.human ? { h: true, n: 10, ring: [4.5, 9] } : { c: 'portia_lo', n: 22, ring: L.mode === 'explore' ? [L.r - 2, L.r + 4] : [5, Math.min(11, (L.r ?? 12) - 0.5)] });
  if (has('cage')) { st.put('cage', S.x, 0, S.z); st.caged = true; }
  if (has('coffin')) { st.put('cryopod', 0, 0, -3.5, 1.1); st.light(0x60ffd0, 10, 0, 2, -3, 8); }
  if (has('embryos')) { st.put('embryos', 0, 0, -2.9); st.stage = { x: 0, z: 0.3, r: 1.1 }; }
  if (has('table')) { st.put('table', S.x, 0, S.z); st.stage = { ...S, r: 1.25 }; }
  if (has('uploader')) { st.put('uploader', 0, 0, -4); st.stage = { x: 0, z: 1.5, r: 1.9 }; st.light(0x80c0ff, 60, 0, 5, -2, 20); }
  if (has('machine')) { const z = L.env === 'temple' ? -4 : -5; st.put('transmitter', L.env === 'temple' ? 4 : 0, 0, z, 0.8); st.light(0x60e0c0, 30, L.env === 'temple' ? 4 : 0, 3, z + 1.5, 14); if (L.env !== 'temple') st.stage = { x: 0, z: 0, r: 2.4 }; }
  if (has('shuttle2') && L.env !== 'crash') st.put('shuttle', -9, 0, -(L.r ?? 15) - 9, 1.8, 0.9);
  if (has('web')) { flatWeb(st, L.mode === 'fight' ? L.r : 6, 0.04, S.x, S.z, 0.55); const segs = []; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, r = L.mode === 'fight' ? L.r : 6; segs.push([V3(S.x + Math.cos(a) * r * 0.8, 0.05, S.z + Math.sin(a) * r * 0.8), V3(S.x + Math.cos(a) * (r + 14), 8, S.z + Math.sin(a) * (r + 14))]); } ropes(st, segs.filter(s => s[0].z < S.z), 0.012); }
  if (has('webs')) { for (let i = 0; i < 12; i++) { const [x, z] = st.around(-4, 10); st.add('orbweb', x, st.rnd(3, 8), z, st.rnd(0.6, 1.2), undefined, false); } st.scatter('cocoon', 8, 0, 8, 0.6, 1, { y: 7, cast: false }); st.scatter('tent2', 4, 2, 8, 1, 1.4, { y: 6 }); }
  if (has('pen')) st.pen = (x, z) => { const segs = []; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, b = (i + 1) / 10 * TAU, p = V3(x + Math.cos(a) * 2.6, 0, z + Math.sin(a) * 2.6), q = V3(x + Math.cos(b) * 2.6, 0, z + Math.sin(b) * 2.6); segs.push([p, p.clone().setY(4), 3]); for (const y of [1, 2, 3, 4]) segs.push([p.clone().setY(y), q.clone().setY(y)]); } ropes(st, segs, 0.03);
    st.mesh(new THREE.CylinderGeometry(2.6, 2.6, 4, 20, 1, true), surface('silk', { roughness: 0.6, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }), x, 2, z); };
  if (has('sculpture')) {
    const pts = []; for (let i = 0; i < 400; i++) { const t = i / 400 * TAU * 6; pts.push(V3(Math.cos(t) * (3 + Math.sin(t * 0.37) * 1.5), 6 + Math.sin(t * 0.5) * 3 + i / 100, Math.sin(t) * 3 - 8)); }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 600, 0.025, 4); const m = st.mesh(g, glowMat(0x80ffe0, 1.1), 0, -2, -10); g.translate(0, 0, 8); m.scale.setScalar(0.8);
    st.ticks.push(dt => m.rotation.y += dt * 0.15); st.light(0x60ffd0, 25, 0, 5, -7, 20);
  }
}

export async function buildStage(gfx, L, b, ch) {
  const st = new Stage(gfx, L, b, ch);
  await B[L.env](st);
  await dress(st);
  dressSet(st);
  st.flush();
  return st;
}
