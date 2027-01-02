// Turns a Layout into a scene: batches, instanced props, ambience.
import * as THREE from 'three';
import { loadMats, setOf, mat, lib } from './materials.js';
import { loadKit, kitGeo, model, KIT } from './kit.js';
import { MODELS, PACKS } from '../../core/models.js';
import { Batch, isArch, arch, archMats, room, facadeNight } from './arch.js';
import { buildTerrain, terrainMats, buildTrees, buildHedges, buildRocks, Grass, loadFoliage, waterMat, rockGeo, rockMat } from './nature.js';
import { hasRange, buildRange, rangeOf } from './range.js';
import { Siege, FLEET } from './siege.js';
import { makeSign } from './signs.js';
import { COL } from './fx.js';
import { shared } from './atmos.js';
import { Geo } from './geo.js';
import { setAge } from './aging.js';
import { dress, loadDecals } from './clutter.js';
import { rng } from '../../core/util.js';

const NIGHT = { neon: 1, blade: 0.8, moonlit: 1, winter: 0.5, kaiju: 0.5, stacks: 0.5, frobozz: 0.4 };
const glowMat = (c, k = 3) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });

function shader(frag, u = {}, o = {}) {
  return new THREE.ShaderMaterial({ uniforms: { uTime: shared.uTime, tNoise: { value: lib.noise }, ...u }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vUv = uv; vP = position; vec4 w = modelMatrix * vec4(position,1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'uniform float uTime; uniform sampler2D tNoise; uniform vec3 uC; uniform float uA; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP;\n' + frag, ...o });
}
export const domeMat = (c, a) => shader(`void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.5);
  vec2 g = vUv * vec2(80.0, 40.0); vec2 h = abs(fract(g) - 0.5); float hex = smoothstep(0.46, 0.5, max(h.x, h.y));
  float n = texture2D(tNoise, vUv * 3.0 + vec2(0.0, uTime * 0.02)).r; float band = smoothstep(0.0, 0.05, abs(fract(vUv.y * 2.0 - uTime * 0.1) - 0.5));
  gl_FragColor = vec4(uC * (f * 1.5 + hex * 0.25 * (0.3 + f * 2.0) + n * 0.15 + (1.0 - band) * 0.5) * uA * 2.0, 1.0); }`, { uC: { value: new THREE.Color(c) }, uA: { value: a } });
// The Orb of Osuvox: a honeycomb of force over the castle.
const shieldMat = (c, a) => shader(`float hexd(vec2 p){ p = abs(p); return max(dot(p, vec2(0.5, 0.866)), p.x); }
void main(){ vec3 n = normalize(vN); float f = pow(1.0 - abs(dot(n, normalize(vV))), 2.2);
  vec3 w = pow(abs(n), vec3(6.0)); w /= w.x + w.y + w.z; float line = 0.0, cell = 0.0;
  for (int i = 0; i < 3; i++) { vec2 uv = (i == 0 ? vP.zy : i == 1 ? vP.xz : vP.xy) / 9.0; float wi = i == 0 ? w.x : i == 1 ? w.y : w.z;
    vec2 r = vec2(1.0, 1.732), h = r * 0.5, a = mod(uv, r) - h, b = mod(uv - h, r) - h, g = dot(a, a) < dot(b, b) ? a : b, id = uv - g;
    float e = 0.5 - hexd(g), aa = fwidth(uv.x) * 1.2 + 0.01;
    line += wi * smoothstep(0.04 + aa, 0.0, e) * (1.0 - smoothstep(0.1, 0.4, aa) * 0.7);
    cell += wi * fract(sin(dot(floor(id * 2.0 + 0.5), vec2(12.99, 78.23))) * 43758.5); }
  float nz = texture2D(tNoise, vUv * 3.0 + vec2(uTime * 0.01, uTime * 0.02)).r;
  float sweep = exp(-abs(fract(vUv.y * 1.5 - uTime * 0.08) - 0.5) * 14.0);
  float tw = smoothstep(0.93, 1.0, sin(cell * 80.0 + uTime * 1.5) * 0.5 + 0.5);
  float foot = exp(-vP.y * 0.12);
  gl_FragColor = vec4(uC * (f * 1.3 + line * (0.12 + f * 1.2 + sweep * 0.8 + foot) + tw * 0.12 + nz * 0.12 + sweep * 0.12 + foot * 0.5) * uA * 2.0, 1.0); }`, { uC: { value: new THREE.Color(c) }, uA: { value: a } });
export const portalMat = c => shader(`void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p); if (r > 1.0) discard; float a = atan(p.y, p.x);
  float n = texture2D(tNoise, vec2(a / 6.283 * 2.0 + r * 0.8 - uTime * 0.3, r * 0.5 - uTime * 0.2)).r; float m = texture2D(tNoise, vec2(a / 6.283 * 3.0 - uTime * 0.1, r - uTime * 0.4)).g;
  float v = (n * 1.4 + m * 0.6) * smoothstep(1.0, 0.7, r) + smoothstep(0.6, 0.95, r) * smoothstep(1.0, 0.95, r) * 1.5 + (1.0 - r) * 0.4;
  gl_FragColor = vec4(uC * v * 1.6, 1.0); }`, { uC: { value: new THREE.Color(c) }, uA: { value: 1 } });
const shaftMat = (c, a) => shader(`void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float n = texture2D(tNoise, vec2(vUv.x * 2.0, vUv.y * 0.3 + uTime * 0.03)).r;
  gl_FragColor = vec4(uC * pow(f, 2.0) * (0.4 + n) * smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.7, vUv.y) * uA, 1.0); }`, { uC: { value: new THREE.Color(c) }, uA: { value: a } });

/** Every standing fire in a zone, drawn as layered tongues of flame that turn to the eye. */
function flames(list, gain) {
  const A = [], S = [];
  list.forEach((f, i) => {
    const n = f.s > 0.9 ? 5 : 3;
    for (let j = 0; j < n; j++) {
      const a = j * 2.4 + i, r = j ? 0.22 * f.s : 0, k = j ? 0.7 : 1;
      A.push(f.x + Math.cos(a) * r, f.y - 0.12 * f.s, f.z + Math.sin(a) * r, f.s * k); S.push((i * 7.31 + j * 3.17) % 10);
    }
  });
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(S), 1));
  g.instanceCount = S.length;
  const m = new THREE.ShaderMaterial({ uniforms: { uTime: shared.uTime, tNoise: { value: lib.noise }, uGain: { value: gain } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 iA; attribute float iB; varying vec3 vQ; varying float vF;
void main(){ vec3 to = cameraPosition - iA.xyz; float d = length(to); vec3 side = normalize(vec3(to.z, 0.0, -to.x) + 1e-5);
  vec3 w = iA.xyz + side * position.x * 0.62 * iA.w + vec3(0.0, position.y * 1.7 * iA.w, 0.0);
  vQ = vec3(position.xy, iB); vF = smoothstep(160.0, 90.0, d) * smoothstep(0.3, 1.2, d);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: `uniform float uTime, uGain; uniform sampler2D tNoise; varying vec3 vQ; varying float vF;
void main(){ float y = vQ.y, t = uTime + vQ.z * 13.0; vec2 uv = vec2(vQ.x * 0.22 + vQ.z, y * 0.3);
  float n = texture2D(tNoise, uv - vec2(0.0, t * 0.55)).r, n2 = texture2D(tNoise, uv * 2.1 - vec2(0.1, t * 1.3)).g;
  float x = vQ.x + (n - 0.5) * 1.3 * y + (n2 - 0.5) * 0.5 * y;
  float w = 0.75 * (1.0 - y) * smoothstep(0.0, 0.18, y) + 0.05;
  float body = (1.0 - abs(x) / w) - y * 0.55 + (n2 - 0.5) * 0.9 * (0.3 + y) + (n - 0.5) * 0.6;
  body *= smoothstep(1.0, 0.8, abs(vQ.x)) * smoothstep(1.0, 0.75, y);
  float a = smoothstep(0.0, 0.45, body) * smoothstep(0.0, 0.08, y) * vF; if (a < 0.004) discard;
  vec3 c = mix(vec3(1.6, 0.28, 0.03), vec3(3.0, 1.15, 0.18), smoothstep(0.1, 0.6, body)); c = mix(c, vec3(3.6, 2.4, 1.0), smoothstep(0.6, 1.2, body));
  gl_FragColor = vec4(c * a * 0.6 * uGain, 1.0); }` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 19; return o;
}

export async function preload(L) {
  const mats = new Set(terrainMats(L)), packs = new Set(['items']); let trees = !!L.terrain?.grass;
  for (const t of L.items) {
    if (t.k === 'prop') packs.add(PACKS[MODELS[t.m][0]]);
    else if (t.k === 'tree') { trees = true; mats.add('bark'); }
    else if (t.k === 'rock') mats.add(setOf(t.mat));
    else if (t.k === 'box' || t.k === 'cyl') { mats.add(setOf(t.mat)); if (t.mat === 'hedge') trees = true; }
    else if (t.k === 'asteroid') mats.add('rock');
    else if (t.k === 'orb' || t.k === 'globe') mats.add('plate');
    else if (t.k === 'falls') mats.add('rock');
    else for (const m of archMats(t)) mats.add(setOf(m));
  }
  for (const f of L.fx) if (f.m) packs.add(PACKS[MODELS[f.m][0]]);
  if (L.fx.some(f => f.k === 'birds')) packs.add('giants');
  if (L.fx.some(f => f.k === 'siege')) for (const m of FLEET) packs.add(PACKS[MODELS[m][0]]);
  await Promise.all([loadMats([...mats]), ...[...packs].map(loadKit), trees && loadFoliage(), lib.q.clutter && loadDecals()]);
}

export class World {
  constructor(stage, L, o = {}) {
    this.S = stage; this.L = L; this.g = new THREE.Group(); this.tags = {}; this.anim = []; this.emit = []; this.boards = []; this.t = 0; this.R = rng(77);
    setAge(L, stage);
    const ground = L.void ? null : L.indoor ? (x, y, z) => (L.roomAt(x, z)?.y ?? 0) : (x, y, z) => (this.groundAt ? this.groundAt(x, z) : L.height(x, z));
    const q = stage.q, B = new Batch(ground, L.r), trees = [], rocks = [], hedges = [], inst = new Map(), groups = {};
    facadeNight.value = NIGHT[L.look] ?? 0.15;
    if (L.terrain) {
      const ground = buildTerrain(L, q); this.groundAt = ground.userData.at; this.g.add(ground); if (hasRange(L)) this.g.add(buildRange(L, q, stage.look));
      const hard = L.items.filter(t => t.k === 'plaza' || t.k === 'road' || (t.k === 'box' && t.h < 1) || t.k === 'stadium' || t.k === 'rotunda');
      L.noGrass = (x, z) => hard.some(t => (t.r ? Math.hypot(x - t.x, z - t.z) < t.r + (t.k === 'stadium' ? 9 : 2.5) : Math.abs((x - t.x) * Math.cos(t.a || 0) - (z - t.z) * Math.sin(t.a || 0)) < t.w / 2 && Math.abs((x - t.x) * Math.sin(t.a || 0) + (z - t.z) * Math.cos(t.a || 0)) < t.d / 2));
      if (L.terrain.grass && q.grass) { this.grass = new Grass(L, q); if (this.grass.mesh) this.g.add(this.grass.mesh); }
      if (L.terrain.water !== undefined) { const w = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2), waterMat(stage.look)); w.position.y = L.terrain.water; w.userData.own = true; this.g.add(w); }
    }
    const home = t => { // where a tagged piece of scenery lives
      if (!t.tag) return [B, this.g];
      if (!groups[t.tag]) { groups[t.tag] = [new Batch(ground), new THREE.Group()]; this.g.add(groups[t.tag][1]); this.tag(t.tag, groups[t.tag][1]); }
      return groups[t.tag];
    };
    for (const t of L.items) {
      const [B] = home(t);
      switch (t.k) {
        case 'box': { if (t.mat === 'hedge') { hedges.push(t); break; } const G = B.c(t.mat, t.c); if (t.a || t.rx || t.rz) { G.push(t.x, t.y, t.z, t.a, t.rx || 0, t.rz || 0); G.box(0, 0, 0, t.w, t.h, t.d, { bottom: t.y > 0.5 }); G.pop(); } else G.box(t.x, t.y, t.z, t.w, t.h, t.d, { bottom: t.y > 0.5, lo: t.h > 2 ? 0.8 : 1 }); break; }
        case 'cyl': B.c(t.mat, t.c).cyl(t.x, t.y, t.z, t.r, t.r2, t.h, t.seg || (t.r > 5 ? 32 : 14), { open: t.open }); break;
        case 'room': room(B, t, L.signs); break;
        case 'tree': trees.push(t); break;
        case 'rock': rocks.push(t); break;
        case 'prop':
          if (t.spin || t.anim || KIT[t.m].parts.length > 1 && t.m === 'turbine') this.single(t);
          else { const k = (t.tag || '') + '|' + t.m + JSON.stringify(t.tint || '') + (Math.floor(t.x / 150)) + ',' + Math.floor(t.z / 150); if (!inst.has(k)) inst.set(k, []); inst.get(k).push(t); }
          break;
        default: if (isArch(t.k)) arch(B, t); else this.special(t, B);
      }
    }
    B.build(this.g, { noShadow: L.indoor }); for (const k in groups) groups[k][0].build(groups[k][1], { noShadow: L.indoor });
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), Sc = new THREE.Vector3();
    for (const list of inst.values()) {
      const t0 = list[0], d = KIT[t0.m], im = new THREE.InstancedMesh(kitGeo(t0.m, -1, t0.tint), mat('prop'), list.length);
      list.forEach((t, i) => im.setMatrixAt(i, M.compose(P.set(t.x, t.y, t.z), Q.setFromEuler(E.set(t.rx || 0, t.a, t.rz || 0, 'YXZ')), Sc.setScalar(t.s))));
      const size = (d.hi[1] - d.lo[1]) * t0.s; im.castShadow = size > 0.4; im.receiveShadow = true; im.computeBoundingSphere(); im.userData.shared = true; home(t0)[1].add(im);
    }
    this.g.add(dress(L, q, this.groundAt || ((x, z) => L.height(x, z))));
    this.g.add(buildTrees(trees, L, q), buildHedges(hedges, q), buildRocks(rocks, L, q));
    for (const s of L.signs) { const o2 = makeSign(s, o.rows); this.g.add(o2); if (s.art === 'board') this.boards.push(o2); if (s.tag) this.tag(s.tag, o2); }
    for (const f of L.fx) this.effect(f);
    const fires = {}; for (const f of L.fx) if (f.k === 'fire') (fires[f.tag || ''] ||= []).push(f);
    for (const k in fires) home(fires[k][0])[1].add(flames(fires[k], 1 / Math.sqrt(stage.look?.exp || 1)));
    this.groups = groups; stage.scene.add(this.g); stage.lampSpots = L.lamps;
    stage.setExtent(L.giant ? 160 : L.indoor ? 20 : 40);
  }
  tag(k, o) { (this.tags[k] ||= []).push(o); }
  show(k, on) {
    if (k === 'war') this.siege?.setWar(on);
    for (const o of this.tags[k] || []) o.visible = on;
    if (this.groups[k]) this.S.lampSpots = this.L.lamps.filter(l => !l.tag || this.lit(l));
  }
  lit(f) { return !f.tag || (f.tag === 'war' ? !!this.siege?.war : !this.groups[f.tag] || this.groups[f.tag][1].visible); }
  single(t) {
    const o = model(t.m, { tint: t.tint, split: true }); o.position.set(t.x, t.y, t.z); o.rotation.set(t.rx || 0, t.a, t.rz || 0, 'YXZ'); o.scale.setScalar(t.s); this.g.add(o);
    if (t.tag) this.tag(t.tag, o);
    if (t.spin) this.anim.push(dt => { o.rotation.y += dt; o.position.y = t.y + Math.sin(this.t * 2) * 0.08; });
    if (t.anim === 'open') { let u = 0; this.anim.push(dt => { u = this.tags.stars?.[0].visible ? Math.min(1, u + dt * 0.4) : 0; const e = u * u * (3 - 2 * u), { p1, p2 } = o.userData; p1.scale.x = p2.scale.x = 1 - e * 0.92; p1.position.x = -1.6 - e * 0.2; p2.position.x = 1.6 + e * 0.2; }); }
    if (t.anim === 'hover') this.anim.push(() => { o.position.y = t.y + Math.sin(this.t + t.x) * 0.3; });
    if (t.m === 'turbine') this.anim.push(dt => { o.userData.p1.rotation.z += dt * 1.2; });
    return o;
  }
  add(geo, m, x, y, z) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.userData.own = true; this.g.add(o); return o; }
  special(t, B) {
    const R = this.R;
    switch (t.k) {
      case 'ring': {
        const o = this.add(new THREE.TorusGeometry(t.r, Math.max(0.03, t.r * 0.012), 6, 96), glowMat(t.c || '#ff6020'), t.x, t.y, t.z);
        if (!t.up) o.rotation.x = Math.PI / 2; if (t.tilt) o.rotation.x = 1.1;
        if (t.spin) this.anim.push(dt => { o.rotation.y += dt * 0.2 * t.spin; o.rotation.x = 1.3 + Math.sin(this.t * 0.3 * t.spin) * 0.3; });
        break;
      }
      case 'orb': {
        const g = new THREE.SphereGeometry(t.r, 48, 32); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
        const o = this.add(t.ring ? new THREE.TorusGeometry(t.r, t.r * 0.22, 24, 96) : g, mat(t.mat), t.x, t.y, t.z);
        if (t.ring) { o.material = new THREE.MeshStandardMaterial({ color: 0xc0c8d8, metalness: 1, roughness: 0.15 }); this.add(new THREE.TorusGeometry(t.r, t.r * 0.23, 4, 96), glowMat('#4080ff', 2), t.x, t.y, t.z).scale.set(1, 1, 0.08); }
        if (t.spin) this.anim.push(dt => { o.rotation.y += dt * 0.5; });
        break;
      }
      case 'globe': {
        this.add(new THREE.SphereGeometry(t.r, 64, 40), new THREE.MeshStandardMaterial({ color: 0x1838c0, metalness: 0.9, roughness: 0.12, emissive: 0x081860 }), t.x, t.y, t.z);
        const w = this.add(new THREE.IcosahedronGeometry(t.r * 1.01, 3), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.8, 3), wireframe: true }), t.x, t.y, t.z);
        const r = this.add(new THREE.TorusGeometry(t.r * 1.25, 0.4, 6, 128), glowMat('#ff40c0'), t.x, t.y, t.z); r.rotation.x = 1.3;
        this.anim.push(dt => { w.rotation.y += dt * 0.05; r.rotation.z += dt * 0.1; });
        break;
      }
      case 'dome': { const o = this.add(new THREE.SphereGeometry(t.r, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2), (t.hex ? shieldMat : domeMat)(t.c, t.a), t.x, t.y, t.z); o.renderOrder = 10; if (t.tag) this.tag(t.tag, o); break; }
      case 'asteroid': { const o = new THREE.Mesh(rockGeo(R.int(6)), rockMat('rock')); o.position.set(t.x, t.y, t.z); o.scale.set(t.s, t.s * 0.8, t.s); o.rotation.set(R() * 6, R() * 6, 0); o.userData.shared = true; this.g.add(o); break; }
      case 'water': this.add(new THREE.CircleGeometry(t.r, 40).rotateX(-Math.PI / 2), waterMat(this.S.look), t.x, t.y, t.z); break;
      case 'falls': {
        const grp = new THREE.Group(); grp.position.set(t.x, t.y, t.z); grp.rotation.y = t.a; this.g.add(grp);
        for (let i = 0; i < 9; i++) { const r = new THREE.Mesh(rockGeo(i), rockMat('rock')); r.position.set((i - 4) * 6, 0, -10 - (i % 2) * 3); r.scale.set(9, t.h * (1.1 + (i % 3) * 0.15), 9); r.castShadow = r.receiveShadow = true; r.userData.shared = true; grp.add(r); }
        const f = new THREE.Mesh(new THREE.PlaneGeometry(t.w, t.h + 4), waterMat(this.S.look, { fall: 1 })); f.position.set(0, t.h / 2, 0.5); f.userData.own = true; grp.add(f);
        this.emit.push({ k: 'mist', x: t.x + Math.sin(t.a) * 2, y: t.y, z: t.z + Math.cos(t.a) * 2 });
        break;
      }
      case 'dancefloor': this.add(new THREE.PlaneGeometry(t.w, t.w).rotateX(-Math.PI / 2), shader(`void main(){ vec2 g = vUv * 15.0; vec2 id = floor(g), f = abs(fract(g) - 0.5); float b = floor(uTime * 2.1);
        float h = fract(sin(dot(id, vec2(12.9, 78.2)) + b) * 43758.5); vec3 c = 0.5 + 0.5 * cos(6.28 * (h + vec3(0.0, 0.33, 0.67))); float e = step(max(f.x, f.y), 0.45);
        gl_FragColor = vec4(c * e * step(0.45, h) * (1.0 - fract(uTime * 2.1) * 0.7) * 1.2, 1.0); }`, { uC: { value: new THREE.Color() }, uA: { value: 1 } }), t.x, t.y, t.z); break;
      case 'vtube': {
        this.add(new THREE.CylinderGeometry(t.r, t.r, t.h, 24, 6, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 2.4, 0.6), wireframe: true }), t.x, t.y + t.h / 2, t.z);
        this.add(new THREE.CylinderGeometry(t.r * 0.98, t.r * 0.98, t.h, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide }), t.x, t.y + t.h / 2, t.z);
        this.add(new THREE.CylinderGeometry(t.r * 0.9, t.r * 0.9, t.h * 3, 32, 1, true), shaftMat('#30ff70', 0.5), t.x, t.y + t.h * 1.5, t.z); break;
      }
      case 'vshape': {
        const geo = [new THREE.ConeGeometry(t.s, t.s * 1.5, 4), new THREE.BoxGeometry(t.s * 1.3, t.s * 1.3, t.s * 1.3), new THREE.CylinderGeometry(t.s * 0.5, t.s, t.s * 2, 6), new THREE.IcosahedronGeometry(t.s, 2)][t.kind];
        const y = t.y + (t.kind === 3 ? 0 : t.s * [0.75, 0.65, 1][t.kind]);
        const o = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: new THREE.Color(0.3, 3, 0.8) })); o.position.set(t.x, y, t.z); o.rotation.y = t.a || 0; o.userData.own = true; this.g.add(o);
        const fill = this.add(geo, new THREE.MeshBasicMaterial({ color: 0x000000, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }), t.x, y, t.z); fill.rotation.y = t.a || 0;
        if (t.kind === 3) this.anim.push(dt => { o.rotation.y += dt * 0.03; });
        break;
      }
    }
  }
  effect(f) {
    const R = this.R, q = this.S.q;
    switch (f.k) {
      case 'portal': { const o = this.add(new THREE.PlaneGeometry(f.r * 2, f.r * 2), portalMat(f.c), f.x, f.y, f.z); o.rotation.y = f.a; if (f.tag) this.tag(f.tag, o); break; }
      case 'shaft': this.add(new THREE.CylinderGeometry(f.r * 0.6, f.r, f.h, 24, 1, true), shaftMat('#fff0d0', 0.35), f.x, f.y + f.h / 2, f.z); break;
      case 'holo': { const s = f.s || 1; const o = this.add(new THREE.IcosahedronGeometry(0.4 * s, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.6, 2.6), wireframe: true, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }), f.x, f.y + 0.8 * s, f.z); this.add(new THREE.CylinderGeometry(0.6 * s, 0.4 * s, 1.2 * s, 16, 1, true), shaftMat('#40c0ff', 0.4), f.x, f.y + 0.6 * s, f.z); this.anim.push(dt => { o.rotation.y += dt * 0.6; }); break; }
      case 'flyby': { const o = model(f.m, { shadow: false }); o.scale.setScalar(f.s || 1.5); this.g.add(o); const dir = f.o % 2 > 1 ? -1 : 1; this.anim.push(() => { const a = f.o + this.t * f.sp * dir; o.position.set(f.x + Math.sin(a) * f.r, f.y + Math.sin(this.t * 0.5 + f.o) * 3, f.z + Math.cos(a) * f.r); o.rotation.set(0, a + dir * Math.PI / 2, dir * 0.3, 'YXZ'); }); break; }
      case 'traffic': { const o = model(f.m, { shadow: false }); o.rotation.y = f.dir * Math.PI / 2; this.g.add(o); this.anim.push(() => { o.position.set((((this.t * 25 + f.o * 1.3) % 600) - 300) * f.dir, f.y, f.z); }); break; }
      case 'birds': for (let i = 0; i < f.n; i++) { const o = model('bird', { split: true, shadow: false, tint: { 1: '#202020' } }); o.scale.setScalar(2); this.g.add(o); const r = 40 + i * 6, ph = i * 0.7; this.anim.push(() => { const a = this.t * 0.12 + ph; o.position.set(f.x + Math.sin(a) * r, f.y + (i % 3) * 4, f.z + Math.cos(a) * r); o.rotation.y = a + Math.PI / 2; const w = Math.sin(this.t * 9 + i) * 0.6; o.userData.p1.rotation.z = w; o.userData.p2.rotation.z = -w; }); } break;
      case 'lasers': for (let i = 0; i < 8; i++) { const o = this.add(new THREE.CylinderGeometry(0.05, 1.5, 40, 12, 1, true).translate(0, -20, 0), shaftMat(['#ff30c0', '#30c0ff', '#40ff80', '#a040ff'][i % 4], 0.5), (i - 3.5) * 6, f.y, -20 + (i % 2) * 30); this.anim.push(() => { o.rotation.set(Math.sin(this.t * 0.7 + i) * 0.6, 0, Math.cos(this.t * 0.9 + i * 2) * 0.6); }); } break;
      case 'siege': {
        const G = hasRange(this.L) ? rangeOf(this.L, q) : null;
        this.siege = new Siege(f, q, (x, z) => (G ? G.ground(x, z) : this.L.height(x, z))); this.g.add(this.siege.g); this.tag('army', this.siege.g); this.tags.war = []; break;
      }
      case 'fountain': {
        const G = new Geo(1), jets = [], s = f.s, P = (a, r, y) => [f.x + Math.sin(a) * r * s, f.y + y * s, f.z + Math.cos(a) * r * s];
        const jet = (a, r0, y0, r1, y1, lift, w) => {
          const pts = []; for (let i = 0; i <= 10; i++) { const u = i / 10; pts.push(P(a, r0 + (r1 - r0) * u, y0 + (y1 - y0) * u * u + lift * u * (1 - u))); }
          G.tube(pts, u => w * s * (0.8 + u * 0.6), 5); jets.push(pts[10]);
        };
        for (let i = 0; i < 3; i++) jet(f.a + i * Math.PI * 2 / 3, 2.75, 1.68, 3.3, 0.66, 0.3, 0.04);
        for (let i = 0; i < 18; i++) jet(f.a + 0.17 + i * Math.PI / 9, 1.74, 3.08, 2.15, 0.66, 0.2, 0.018);
        for (let i = 0; i < 8; i++) jet(i * Math.PI / 4, 0.9, 3.98, 1.25, 3.06, 0.15, 0.02);
        for (let i = 0; i < 6; i++) jet(i * Math.PI / 3, 0.02, 4.25, 0.6, 3.97, 2.6, 0.025);
        const o = this.add(G.build(), waterMat(this.S.look, { fall: 1, jet: 1 }), 0, 0, 0); o.renderOrder = 8;
        this.emit.push({ ...f, jets }); break;
      }
      case 'trap': break;
      default: this.emit.push(f);
    }
  }
  setBoard(rows) { for (const b of this.boards) b.userData.redraw(rows); }
  update(dt, focus) {
    this.t += dt; for (const a of this.anim) a(dt);
    this.grass?.update(focus);
    this.siege?.update(this.t, focus, !!this.tags.shield?.[0]?.visible, this.S.fx.flashK);
    const fx = this.S.fx, R = Math.random, cam = this.S.camera.position;
    const rate = n => { const v = n * dt * fx.k; return Math.floor(v) + (R() < v % 1 ? 1 : 0); };
    for (const f of this.emit) {
      if (f.amb) { this.ambient(f, rate, cam); continue; }
      if (f.tag && !this.lit(f)) continue;
      const d = Math.hypot(f.x - cam.x, f.z - cam.z);
      if (f.k === 'smoke') { if (d < 900) for (let i = rate(f.s > 10 ? 3 : 2); i--;) { fx.alpha.add(f.x + (R() - 0.5) * f.s, f.y, f.z + (R() - 0.5) * f.s, f.s * 0.3, f.s * 0.8, 0, 8, f.s, f.s * 4, ...(f.c || [0.12, 0.11, 0.11]), 0.35, 1); if (f.fire) fx.add.add(f.x, f.y, f.z, 0, f.s, 0, 1.5, f.s * 1.5, f.s * 0.5, 4, 1.3, 0.3, 0.8, 3); } continue; }
      if (d > 70) continue;
      if (f.k === 'fire') { for (let i = rate(4); i--;) fx.glow(f.x, f.y + 0.3 * f.s, f.z, COL.fire, 1.1 * f.s, 0.5, 0.06); if (R() < dt * 4) fx.add.add(f.x, f.y, f.z, (R() - 0.5), 2 + R() * 2, (R() - 0.5), 1.5, 0.05, 0.02, 5, 1.6, 0.3, 1, 0); }
      else if (f.k === 'motes') fx.motes(f.x, f.y, f.z, COL[f.c] || COL.cyan, rate(12), f.r, 1.5, 1.5, 0.1);
      else if (f.k === 'fountain') for (let i = rate(40); i--;) { const j = f.jets[(R() * f.jets.length) | 0]; fx.alpha.add(j[0], j[1], j[2], (R() - 0.5) * 1.2, 0.8 + R(), (R() - 0.5) * 1.2, 0.3, 0.04, 0.07, 0.85, 0.92, 1, 0.6, 7, 0, 9.8); }
      else if (f.k === 'mist') for (let i = rate(8); i--;) fx.alpha.add(f.x + (R() - 0.5) * 10, f.y, f.z + (R() - 0.5) * 10, (R() - 0.5) * 2, 1.5, (R() - 0.5) * 2, 3, 3, 7, 0.8, 0.85, 0.9, 0.2, 1, 0.5);
    }
  }
  ambient(f, rate, c) {
    const fx = this.S.fx, R = Math.random, at = (r = 20) => [c.x + (R() - 0.5) * r * 2, c.z + (R() - 0.5) * r * 2];
    if (f.k === 'rain') for (let i = rate(500); i--;) { const [x, z] = at(16); fx.add.add(x, c.y + 10, z, 1, -24, 0, 0.6, 0.025, 0.025, 0.25, 0.3, 0.45, 0.6, 2, 0, 0, 0.03); }
    else if (f.k === 'snow') for (let i = rate(220); i--;) { const [x, z] = at(18); fx.alpha.add(x, c.y + 8, z, 0.5 + R() * 0.5, -1.6 - R(), 0.2, 7, 0.06, 0.06, 0.9, 0.9, 0.95, 0.9, 7); }
    else if (f.k === 'ash') for (let i = rate(80); i--;) { const [x, z] = at(18); fx.alpha.add(x, c.y + 6, z, 0.6, -0.8, 0.3, 8, 0.06, 0.06, 0.3, 0.3, 0.3, 0.8, 6); }
    else if (f.k === 'leaves') for (let i = rate(10); i--;) { const [x, z] = at(18); fx.alpha.add(x, c.y + 7, z, 1 + R(), -1.2, 0.4, 8, 0.09, 0.09, 0.6 + R() * 0.3, 0.2 + R() * 0.2, 0.03, 1, 6); }
    else if (f.k === 'motes') for (let i = rate(14); i--;) { const [x, z] = at(16); const k = COL[f.c]; fx.add.add(x, c.y + R() * 5 - 1, z, (R() - 0.5) * 0.3, 0.1, (R() - 0.5) * 0.3, 5, 0.05, 0.03, k[0] * 0.5, k[1] * 0.5, k[2] * 0.5, 1, 0); }
  }
  dispose() {
    this.g.removeFromParent(); if (this.siege) { this.siege.g.removeFromParent(); this.siege.g.traverse(o => o.isInstancedMesh && o.dispose()); this.siege.dispose(); }
    this.g.traverse(o => {
      if (o.isInstancedMesh) o.dispose();
      if (o.userData.shared || !o.geometry) return;
      if (o.userData.bits) { o.geometry.dispose(); return; }
      if (o.material === mat('prop')) return;
      o.geometry.dispose();
      const m = o.material; if (m && (m.isShaderMaterial || m.isMeshBasicMaterial && !m.vertexColors || m.isLineBasicMaterial || m.map?.isCanvasTexture)) { if (m.map?.isCanvasTexture) m.map.dispose(); m.dispose(); }
    });
    this.grass?.mesh.geometry.dispose();
  }
}
