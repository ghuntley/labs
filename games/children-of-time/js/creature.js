// Rigged arthropods with procedural gait, two-bone leg IK and expressive poses.
import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { pack, tex } from './assets.js';
import { loadMaterials, surface, lamp } from './materials.js';
import { shade, prepare, budget } from './shade.js';

const SKIN = { portia: 'portia', portia_lo: 'portia', tarantula: 'tarantula', scytodes: 'scytodes', beetle: 'beetle' };
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3(), _k = new THREE.Vector3(), _pole = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3();
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

const skins = new Map();
export async function loadCreature(name) {
  const skin = SKIN[name] ?? 'ant';
  const [p, map, nmap, rmap] = await Promise.all([pack(name), tex(skin, { srgb: true, repeat: false }), tex(skin + '_n', { repeat: false }), tex(skin + '_r', { repeat: false })]);
  const hmap = budget.steps && !name.endsWith('_lo') ? await tex(skin + '_h', { repeat: false }) : null;
  if (hmap) prepare(p.geo, p.geo.groups.filter((g, i) => p.mats[i] === 'main' || p.mats[i] === 'skin'), { panels: false });
  skins.set(name, { p, map, nmap, rmap, hmap });
  return skins.get(name);
}
const gear = new Map();
export async function loadGear(low = false) {
  await Promise.all([loadMaterials(['bark2', 'silk', 'brushed', 'grain'], low), ...['g_armor', 'g_shell', 'g_hood', 'g_astro', 'g_mask', 'g_shield', 'g_launcher'].map(async g => { const p = await pack(g); gear.set(g, p); if (budget.level >= 2) prepare(p.geo, undefined, { panels: false }); })]);
}

// Fine hairs laid along each limb and over the body, seen only up close. Limbs sit in the lowest strip of the atlas.
const SETAE = { key: 'setae',
  fpars: `float sH2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float sN2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(sH2(i), sH2(i + vec2(1, 0)), f.x), mix(sH2(i + vec2(0, 1)), sH2(i + vec2(1, 1)), f.x), f.y); }`,
  map: `vec4 sampledDiffuseColor = textureGrad(map, sUv, sDx, sDy); diffuseColor *= sampledDiffuseColor;
    bool limb = vSUv.y > 0.8; vec2 hk = limb ? vec2(520.0, 300.0) : vec2(800.0, 300.0), hq = sUv * hk;
    float hFade = (1.0 - smoothstep(0.5, 1.4, max(length(sDx * hk), length(sDy * hk)) * 0.6)) * (limb ? 1.0 : 0.6);
    float hA = 0.5, hB = 0.5;
    if (hFade > 0.0) { hq.x += sN2(hq * vec2(0.1, 0.5)) * 3.0; hA = sN2(hq) * 0.6 + sN2(hq * vec2(2.1, 1.7) + 7.0) * 0.4; hB = sN2(hq + vec2(0.6, 0.0));
      diffuseColor.rgb *= mix(1.0, 0.5 + 1.05 * hA, hFade); }`,
  normal: `vec3 mapN = textureGrad(normalMap, sUv, sDx, sDy).xyz * 2.0 - 1.0; mapN.xy *= normalScale;
    mapN.x += (hA - hB) * 1.2 * hFade; normal = normalize(tbn * mapN);` };

// Living surfaces: fur clumps and chitin plates stand in relief, light scatters under the cuticle and rims the outline.
function living(mat, S, fur, name) {
  const big = !name.endsWith('_lo');
  return shade(mat, {
    body: true, geo: !!S.hmap, height: S.hmap, clip: true, atlas: 0.75, depth: fur ? 0.014 : 0.012, max: 0.5, bend: fur ? 0.1 : 0.07, inflate: 0.4, cavity: fur ? 0.4 : 0.3, scale: 3,
    imp: fur ? 0.3 : 0.7, rim: big ? 1 : 0.7,
    sss: fur ? [1, 0.6, 0.4, 0.6] : [1, 0.45, 0.2, 0.8], through: fur ? 0.5 : 0.35,
    hooks: fur ? { key: 'fur', ...(big && budget.level >= 3 ? SETAE : {}), emit: `float rimF = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.0);
      totalEmissiveRadiance += diffuseColor.rgb * rimF * 0.35;` } : undefined,
  });
}
const GEAR = { body: true, scale: 3, rim: 0.6, age: 0.3, clip: false, inflate: 0 };

// Shell fur: every layer lives in one merged geometry, pushed out along the normal.
const shellCache = new Map();
function shellGeo(name, S, layers) {
  const key = name + layers; if (shellCache.has(key)) return shellCache.get(key);
  const g = S.p.geo, gi = g.groups[S.p.mats.indexOf('skin')];
  const idx = g.index.array.subarray(gi.start, gi.start + gi.count);
  const remap = new Map(), src = [];
  for (const i of idx) if (!remap.has(i)) { remap.set(i, src.length); src.push(i); }
  const n = src.length, pos = new Float32Array(n * layers * 3), nor = new Float32Array(n * layers * 3), uv = new Float32Array(n * layers * 2), col = new Float32Array(n * layers * 3);
  const si = new Uint16Array(n * layers * 4), sw = new Float32Array(n * layers * 4), sh = new Float32Array(n * layers), out = new Uint32Array(idx.length * layers);
  const A = g.attributes;
  for (let l = 0; l < layers; l++) {
    const h = (l + 1) / layers, o = l * n;
    for (let i = 0; i < n; i++) {
      const j = src[i], k = o + i;
      for (let c = 0; c < 3; c++) { pos[k * 3 + c] = A.position.array[j * 3 + c]; nor[k * 3 + c] = A.normal.getComponent(j, c); col[k * 3 + c] = A.color.getComponent(j, c) * (0.7 + 0.6 * h); }
      uv[k * 2] = A.uv.array[j * 2]; uv[k * 2 + 1] = A.uv.array[j * 2 + 1];
      si[k * 4] = A.skinIndex.array[j * 4]; sw[k * 4] = 1; sh[k] = h;
    }
    for (let i = 0; i < idx.length; i++) out[l * idx.length + i] = remap.get(idx[i]) + o;
  }
  const G = new THREE.BufferGeometry();
  G.setAttribute('position', new THREE.BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  G.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); G.setAttribute('color', new THREE.BufferAttribute(col, 3));
  G.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); G.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  G.setAttribute('shell', new THREE.BufferAttribute(sh, 1)); G.setIndex(new THREE.BufferAttribute(out, 1));
  shellCache.set(key, G); return G;
}
function shellMat(map, tint, len) {
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, color: tint, roughness: 0.85 });
  m.onBeforeCompile = sh => {
    sh.uniforms.furLen = { value: len };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float shell; varying float vShell; varying vec3 vRest; uniform float furLen;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vShell = shell; vRest = position;
        float legK = uv.y > 0.8 ? 0.7 : 1.0;
        transformed += normal * shell * furLen * legK + vec3(0.0, -0.25, -0.6) * shell * shell * furLen * legK;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying float vShell; varying vec3 vRest;
        float fh(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 cell = vRest * 190.0; vec3 ci = floor(cell); float r = fh(ci);
        float dd = length(fract(cell) - 0.5);
        if (r < vShell * 0.9 || dd > 0.75 - vShell * 0.45) discard;`);
  };
  m.customProgramCacheKey = () => 'shell';
  return m;
}

function gearMat(kind, tint) {
  switch (kind) {
    case 'wood': return surface('bark2', { vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, color: new THREE.Color(tint ?? 0xffffff).multiplyScalar(1.5), look: GEAR });
    case 'shell': return surface('grain', { vertexColors: true, roughness: 0.45, metalness: 0.1, bump: 0.5, side: THREE.DoubleSide, color: 0x8a8478, look: GEAR });
    case 'chitin': return surface('grain', { physical: true, vertexColors: true, roughness: 0.38, bump: 0.4, clearcoat: 0.7, clearcoatRoughness: 0.3, side: THREE.DoubleSide, look: GEAR });
    case 'metal': return surface('brushed', { vertexColors: true, roughness: 0.35, metalness: 0.9, bump: 0.5, look: GEAR });
    case 'glow': return lamp(0.6, 2.4, 3);
    case 'glass': return new THREE.MeshStandardMaterial({ color: 0xbfd8e8, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.35, depthWrite: false });
    default: return surface('silk', { map: null, color: 0xd8d2c4, roughness: 0.6, look: { rim: 0.6 } });
  }
}

export class Creature {
  constructor(name, { tint = 0xffffff, scale = 1, glow = 0xff7a20, wear = [], palp = 0x8c857a, low = false, shells = 0 } = {}) {
    const S = skins.get(name); const { p } = S;
    this.name = name; this.head = p.head; this.scale = scale;
    this.root = new THREE.Group(); this.root.scale.setScalar(scale);
    const fur = p.head.kind === 'spider' && !name.startsWith('scytodes');
    this.skin = new THREE.MeshStandardMaterial({ map: S.map, normalMap: low ? null : S.nmap, roughnessMap: S.rmap, aoMap: S.rmap, aoMapIntensity: 0.6, vertexColors: true, color: tint, roughness: 1, metalness: fur ? 0 : 0.15 });
    this.skin.normalScale.set(1.2, -1.2);
    living(this.skin, S, fur && !low, name);
    const mats = p.mats.map(m => {
      switch (m) {
        case 'skin': return this.skin;
        case 'bristle': return (this.hair = shade(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7, color: new THREE.Color(tint).multiplyScalar(0.4) }), { rim: 0.6, sss: [1, 0.7, 0.5, 0.6], through: 0.8 }));
        case 'hair': return (this.hair = new THREE.MeshStandardMaterial({ map: S.map, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.8, color: tint, vertexColors: true }));
        case 'hairw': return new THREE.MeshStandardMaterial({ map: S.map, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.9, color: new THREE.Color(palp).multiplyScalar(1.9) });
        case 'palp': return shade(new THREE.MeshStandardMaterial({ color: new THREE.Color(palp).multiplyScalar(0.7), roughness: 0.95, normalMap: S.nmap, normalScale: new THREE.Vector2(2, -2) }), { rim: 0.4, sss: [1, 0.7, 0.5, 0.6], through: 0.6 });
        case 'eye': return new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.06, metalness: 0.4, envMapIntensity: 2.2 });
        case 'claw': return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.2 });
        case 'metal': return surface('brushed', { vertexColors: true, color: 0xb8b0a8, roughness: 0.32, metalness: 1, bump: 0.5, side: THREE.DoubleSide, look: { ...GEAR, geo: false } });
        case 'glow': return (this.glowMat = new THREE.MeshStandardMaterial({ color: 0x331100, emissive: glow, emissiveIntensity: 2.2, roughness: 0.2, map: S.map }));
        default: return this.skin;
      }
    });
    if (low && this.hair) this.hair.visible = false;
    this.bones = p.head.bones.map(([n]) => { const b = new THREE.Bone(); b.name = n; return b; });
    this.rest = p.head.bones.map(([, , q]) => new THREE.Vector3(...q));
    this.B = {};
    p.head.bones.forEach(([n, par], i) => {
      const b = this.bones[i]; this.B[n] = b;
      b.position.copy(this.rest[i]);
      if (par >= 0) { b.position.sub(this.rest[par]); this.bones[par].add(b); }
    });
    this.mesh = new THREE.SkinnedMesh(p.geo, mats);
    this.mesh.add(this.bones[0]);
    this.mesh.bind(new THREE.Skeleton(this.bones));
    this.mesh.castShadow = true; this.mesh.receiveShadow = !low; this.mesh.frustumCulled = false;
    this.root.add(this.mesh);
    if (fur && shells > 0) {
      this.fur = new THREE.SkinnedMesh(shellGeo(name, S, shells), shellMat(S.map, tint, name === 'tarantula' ? 0.045 : 0.024));
      this.fur.bind(this.mesh.skeleton, this.mesh.bindMatrix); this.fur.frustumCulled = false; this.fur.receiveShadow = true;
      this.mesh.add(this.fur);
    }
    this.legs = p.head.legs.map(l => {
      const hip = new THREE.Vector3(...l.hip), knee = new THREE.Vector3(...l.knee), foot = new THREE.Vector3(...l.foot);
      const u = knee.clone().sub(hip), w = foot.clone().sub(knee);
      const pole = u.clone().normalize();
      return { ...l, A: this.bones[l.a], Bn: this.bones[l.b], hip, knee, foot, l1: u.length(), l2: w.length(), u: u.normalize(), w: w.normalize(), pole,
        grp: (l.i + (l.side > 0 ? 0 : 1)) % 2, at: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1, cur: foot.clone() };
    });
    this.stride = this.legs[1].foot.distanceTo(this.legs[1].hip) * 0.55;
    for (const g of wear) this.wear(g);
    this.time = Math.random() * 10; this.placed = false;
    this.pose = { crouch: 0, rear: 0, talk: 0, air: 0, dead: 0, lunge: 0, pitch: 0, roll: 0, look: 0 };
    this.want = { ...this.pose };
    this.vel = new THREE.Vector3(); this.last = new THREE.Vector3(); this.flash = 0; this.stepGrp = 0; this.bob = 0;
  }
  wear(g) {
    const [id, tint] = g.split(':'); const G = gear.get('g_' + id); if (!G) return;
    const mk = () => { const m = new THREE.Mesh(G.geo, G.mats.map(k => gearMat(k, tint ? new THREE.Color('#' + tint) : null))); m.castShadow = true; return m; };
    const on = (bone, off) => { const m = mk(); const i = this.bones.indexOf(this.B[bone]); if (off) m.position.set(...off); else m.position.sub(this.rest[i]); this.B[bone].add(m); return m; };
    if (id === 'shield') { for (const s of ['L', 'R']) { const m = on('palp' + s, [s === 'L' ? 0.1 : -0.1, 0.02, 0.12]); m.rotation.y = s === 'L' ? 0.9 : -0.9; m.scale.setScalar(0.8); } }
    else on(id === 'mask' || id === 'launcher' || id === 'hood' ? 'body' : 'abdomen');
    if (id === 'shell') this.wear('hood');
  }
  setFlash(v, c = 0xffe0c0) { this.skin.emissive.set(c).multiplyScalar(v * 0.4); if (this.fur) this.fur.material.emissive.copy(this.skin.emissive); }

  solve(l, target) {
    // target in body space
    const hip = l.A.position;
    _d.subVectors(target, hip); let dist = _d.length();
    const maxd = (l.l1 + l.l2) * 0.995; dist = Math.min(Math.max(dist, 0.05), maxd); _d.normalize();
    const a = (l.l1 * l.l1 - l.l2 * l.l2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, l.l1 * l.l1 - a * a));
    _pole.copy(l.pole); _pole.y += 0.6; _pole.addScaledVector(_d, -_pole.dot(_d)).normalize();
    _k.copy(_d).multiplyScalar(a).addScaledVector(_pole, h);
    _w.copy(_d).multiplyScalar(dist).sub(_k).normalize();
    _k.normalize();
    l.A.quaternion.setFromUnitVectors(l.u, _k);
    _q.setFromUnitVectors(l.w, _w);
    l.Bn.quaternion.copy(_q2.copy(l.A.quaternion).invert()).multiply(_q);
  }

  update(dt, ground) {
    this.time += dt; const t = this.time, P = this.pose, W = this.want;
    for (const k in W) P[k] = damp(P[k], W[k], k === 'lunge' ? 18 : k === 'dead' ? 5 : 9, dt);
    const root = this.root; root.updateMatrixWorld();
    if (!this.placed || this.last.distanceTo(root.position) > 4 * this.scale) {
      for (const l of this.legs) { l.at.copy(l.foot); root.localToWorld(l.at); if (ground) l.at.y = ground(l.at.x, l.at.z); l.t = 1; }
      this.last.copy(root.position); this.placed = true; this.vel.set(0, 0, 0);
    }
    if (dt > 0) { _v.subVectors(root.position, this.last).divideScalar(dt); this.vel.lerp(_v, 1 - Math.exp(-12 * dt)); }
    this.last.copy(root.position);
    const sp = this.vel.length() / this.scale;
    const body = this.bones[0], r0 = this.rest[0];
    this.bob = damp(this.bob, Math.min(1, sp / 4), 8, dt);
    const spider = this.head.kind === 'spider';
    const breathe = Math.sin(t * 2.2) * 0.006;
    body.position.set(r0.x, r0.y + breathe - P.crouch * 0.1 + P.rear * 0.06 + Math.sin(t * 18) * 0.012 * this.bob - P.dead * r0.y * 0.55 + Math.abs(Math.sin(t * 9)) * 0.012 * P.talk, r0.z + P.lunge * 0.18);
    body.rotation.set(-P.rear * 0.45 + P.pitch + P.lunge * 0.15, P.look * 0.3, P.roll + P.dead * 0.25);
    body.updateMatrix();
    const ab = this.B.abdomen;
    if (ab) {
      const s = 1 + Math.sin(t * (2.4 + this.bob * 4)) * 0.025;
      ab.scale.set(s, s, 1);
      ab.rotation.set((spider ? 0.05 : 0) * Math.sin(t * 1.3) + P.rear * 0.3 - P.air * 0.15 + Math.sin(t * 14) * 0.05 * P.talk, Math.sin(t * 0.9) * 0.05 - P.roll, 0);
    }
    if (this.B.head) this.B.head.rotation.set(Math.sin(t * 3) * 0.05 + P.lunge * 0.2, Math.sin(t * 1.7) * 0.12 + P.look, 0);
    for (const [s, k] of [['L', 1], ['R', -1]]) {
      const pb = this.B['palp' + s], fb = this.B['fang' + s];
      if (pb) {
        const idle = Math.sin(t * 2.1 + k) * 0.08, tk = P.talk * (0.5 + 0.5 * Math.sin(t * 11 + k * 1.7));
        if (spider) pb.rotation.set(-idle - tk * 0.9 - P.rear * 0.6, k * tk * 0.3, k * (tk * 0.4));
        else pb.rotation.set(Math.sin(t * 5 + k) * 0.2, k * Math.sin(t * 3.3 + k * 2) * 0.25, 0);
      }
      if (fb) { const o = Math.max(P.rear, P.lunge); if (spider) fb.rotation.set(-o * 0.6, 0, k * o * 0.3); else fb.rotation.set(0, k * (o * 0.6 + Math.sin(t * 6) * 0.06), 0); }
    }
    // gait
    const stride = this.stride * this.scale;
    const stepDur = Math.max(0.07, Math.min(0.22, stride / Math.max(0.5, this.vel.length()) * 0.9));
    _m.copy(body.matrix).invert();
    let moving = [false, false];
    for (const l of this.legs) if (l.t < 1) moving[l.grp] = true;
    const free = Math.max(P.air, P.dead);
    for (const l of this.legs) {
      _v.copy(l.foot); root.localToWorld(_v);
      _v.addScaledVector(this.vel, stepDur * 0.9);
      if (ground) _v.y = ground(_v.x, _v.z);
      if (free > 0.5) { l.at.copy(_v); l.t = 1; }
      else if (l.t >= 1) {
        const err = l.at.distanceTo(_v);
        if ((err > stride * 0.5 && !moving[1 - l.grp]) || err > stride * 1.3) { l.from.copy(l.at); l.to.copy(_v); l.t = 0; moving[l.grp] = true; }
      }
      if (l.t < 1) {
        l.t = Math.min(1, l.t + dt / stepDur); l.to.lerp(_v, 0.2);
        l.at.lerpVectors(l.from, l.to, l.t * l.t * (3 - 2 * l.t)); l.at.y += Math.sin(l.t * Math.PI) * stride * 0.35;
      }
      const c = l.cur.copy(l.at); root.worldToLocal(c); c.applyMatrix4(_m);
      // raised forelegs for threat and speech
      const front = l.i === 0 ? 1 : l.i === 1 && spider ? 0.6 : 0;
      const lift = front * Math.max(P.rear, spider && l.i === 0 ? P.talk * 0.35 * (0.5 + 0.5 * Math.sin(t * 7 + l.side * 2)) : 0);
      if (lift > 0.01) { _s.set(l.foot.x * 1.25, l.hip.y + 0.35 + Math.sin(t * 8 + l.side) * 0.05, l.foot.z * 1.05); c.lerp(_s, Math.min(1, lift)); }
      if (P.air > 0.01) { _s.set(l.foot.x * 0.8, l.hip.y - 0.12, l.foot.z * (l.i < 2 ? 1.25 : 1.15)); c.lerp(_s, P.air); }
      if (P.dead > 0.01) { _s.set(l.hip.x * 1.6 + l.side * 0.08, l.hip.y - 0.12, l.hip.z * 0.9); c.lerp(_s, P.dead); }
      this.solve(l, c);
    }
  }
  dispose() { this.mesh.skeleton.dispose(); }
}
