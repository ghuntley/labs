// Skinned people and animals driven by motion capture, with procedural overlays.
import { THREE, pack, unbox, tex } from './assets.js';
import { patch, G, kitMaterial, fillUniforms, FILL_HEAD, FILL } from './materials.js';
import { geometry, mesh, jointed, model } from './props.js';
import { RIGS, CAST } from '../castmeta.js';
import { tailor, TAILORED, clothMaterial, measure } from './tailor.js';

const HB = RIGS.human.map(b => b[0]), HP = RIGS.human.map(b => b[1]);
const BI = Object.fromEntries(HB.map((b, i) => [b, i]));
const NB = HB.length;
let CLIPS = null;
const bodies = new Map();

export async function loadClips() {
  if (CLIPS) return CLIPS;
  const { head, get } = await pack('anim');
  CLIPS = {};
  for (const [k, c] of Object.entries(head)) {
    const q = get(c.q), r = get(c.r);
    CLIPS[k] = { n: c.n, fps: c.fps, v: c.v, dur: (c.n - 1) / c.fps, q: Float32Array.from(q, x => x / 4095), r: Float32Array.from(r, x => x / 8000) };
  }
  return CLIPS;
}

function geo(P, h) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(unbox(P.get(h.p), h.box), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(P.get(h.n), 3, true));
  g.setAttribute('uv', new THREE.BufferAttribute(P.get(h.uv), 2, true));
  const four = a => { const n = h.p[1] / 3, k = a.length / n; if (k === 4) return a; const o = new Uint8Array(n * 4); for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) o[i * 4 + j] = a[i * k + j]; return o; };
  g.setAttribute('skinIndex', new THREE.BufferAttribute(four(P.get(h.bi)), 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(four(P.get(h.bw)), 4, true));
  g.setIndex(new THREE.BufferAttribute(P.get(h.i), 1));
  return g;
}

export function loadBody(k) {
  if (!bodies.has(k)) bodies.set(k, (async () => {
    const meta = CAST[k];
    const [P, map, nm, hair] = await Promise.all([pack('c_' + k), tex('c_' + k, { repeat: false }),
      meta.beast ? null : tex('cn_' + k, { srgb: false, repeat: false }), meta.hair ? tex('ch_' + k, { repeat: false }) : null]);
    const h = P.head, joints = [];
    for (let i = 0; i < h.P.length; i += 3) joints.push(new THREE.Vector3(h.P[i], h.P[i + 1], h.P[i + 2]));
    const b = { k, meta, joints, hi: geo(P, h.m), lo: geo(P, h.lo), hair: h.hair ? geo(P, h.hair) : null, map, nm, hairMap: hair, wear: new Map(), fat: new Map() };
    b.inv = joints.map(j => new THREE.Matrix4().makeTranslation(-j.x, -j.y, -j.z));
    return b;
  })().catch(e => { bodies.delete(k); throw e; }));
  return bodies.get(k);
}

/** Inflate the torso for heavier or thinner builds. */
function shaped(b, g, bulk, lod) {
  if (!bulk) return g;
  const key = bulk + ':' + lod; if (b.fat.has(key)) return b.fat.get(key);
  const out = g.clone(); const p = out.attributes.position, n = out.attributes.normal, si = out.attributes.skinIndex, sw = out.attributes.skinWeight;
  const amt = { 0: 1, 1: 1.3, 2: 1.1, 3: .7, 8: .5, 12: .5, 9: .3, 13: .3, 15: .6, 19: .6, 16: .25, 20: .25, 4: .3 };
  for (let i = 0; i < p.count; i++) {
    let a = 0; for (let j = 0; j < 4; j++) a += (amt[si.getComponent(i, j)] || 0) * sw.getComponent(i, j);
    const d = a * bulk * 0.07, nz = n.getZ(i);
    const belly = nz > 0 && p.getY(i) > b.meta.hip * .95 && p.getY(i) < b.meta.hip * 1.45 ? 1.6 : 1;
    p.setXYZ(i, p.getX(i) + n.getX(i) * d, p.getY(i) + n.getY(i) * d * .5, p.getZ(i) + nz * d * belly);
  }
  b.fat.set(key, out); return out;
}

function bodyMaterial(b, look) {
  const m = new THREE.MeshStandardMaterial({ map: b.map, roughness: 0.72 });
  const L = b.meta.lum || [1, 1, 1];
  const tint = (c, i) => { if (!c) return new THREE.Vector4(1, 1, 1, 0); const k = new THREE.Color(c); return new THREE.Vector4(k.r, k.g, k.b, Math.max(L[i], 0.004)); };
  const u = { uT0: { value: tint(look.top, 0) }, uT1: { value: tint(look.legs, 1) }, uT2: { value: tint(look.shoes, 2) }, uSkin: { value: new THREE.Color(look.skin || '#ffffff') },
    uDirt: { value: look.dirt || 0 }, uShine: { value: look.shine || 0 }, uLight: { value: new THREE.Color(0, 0, 0) }, uRim: { value: new THREE.Color(look.rim || '#000000') }, uStubble: { value: new THREE.Vector4(...new THREE.Color(look.beard || '#000000').toArray(), look.beard ? 1 : 0) }, uEye: { value: new THREE.Vector3(...(b.meta.eye || [0, 0, 0])) }, ...fillUniforms() };
  if (b.nm) { m.normalMap = b.nm; m.normalScale.set(0.8, 0.8); }
  patch(m, {
    key: 'body' + (b.nm ? 1 : 0), uniforms: u, light: FILL, sss: !!b.nm, sheen: true, rim: true,
    vhead: 'varying vec3 vRest;', vmain: 'vRest = position;',
    fhead: FILL_HEAD + 'uniform vec4 uT0, uT1, uT2; uniform vec3 uSkin, uLight, uRim; uniform float uDirt, uShine; uniform vec4 uStubble; uniform vec3 uEye; varying vec3 vRest;',
    albedo: b.nm ? `
      float reg = floor(texture2D(normalMap, vNormalMapUv).b * 3.0 + 0.5);
      vec4 tt = reg == 1.0 ? uT0 : reg == 2.0 ? uT1 : reg == 3.0 ? uT2 : vec4(0.0);
      float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
      if (reg == 0.0) { // skin, told from hair and eyes by its warmth
        vec3 sc = diffuseColor.rgb; float warm = (sc.r - sc.b) / max(sc.r, 1e-3);
        gSss = 0.8 * smoothstep(0.25, 0.5, warm) * smoothstep(0.03, 0.12, sc.r) * step(sc.g, sc.r) * step(sc.b, sc.g * 1.05);
        gSssC = vec3(1.0, 0.42, 0.28);
        vec3 hq = vRest - vec3(0.0, uEye.y, uEye.z);   // ears and the nose let more light through
        gThin = 0.6 * smoothstep(0.07, 0.085, abs(hq.x)) * (1.0 - smoothstep(0.02, 0.045, abs(hq.y + 0.02))) * step(hq.z, -0.06) + 0.15 * smoothstep(0.02, 0.04, hq.z) + (vRest.y < uEye.y - 0.4 ? 0.2 : 0.0);
      } else if (reg < 3.0) gSheen = 0.7;
      if (tt.a > 0.0) { float rel = lum / tt.a; rel = tt.a < 0.03 ? mix(1.0, clamp(rel, 0.3, 2.5), 0.45) : clamp(rel, 0.15, 3.0); diffuseColor.rgb = min(tt.rgb * rel, vec3(0.95)); }
      else if (reg == 0.0) { diffuseColor.rgb *= uSkin; gRough = 0.5;
        if (uStubble.a > 0.0) { vec3 q = vRest - vec3(0.0, uEye.y, uEye.z); float ax = abs(q.x), line = -0.05 + smoothstep(0.02, 0.075, ax) * 0.03;
          float lip = (1.0 - smoothstep(0.018, 0.03, ax)) * (1.0 - smoothstep(0.004, 0.012, abs(q.y + 0.072)));
          float mk = smoothstep(line + 0.012, line - 0.012, q.y) * smoothstep(-0.16, -0.13, q.y) * smoothstep(-0.11, -0.07, q.z) * (1.0 - lip);
          float sp = texture2D(uNoise, vRest.xy * 23.0 + vRest.z * 11.0).b;
          diffuseColor.rgb = mix(diffuseColor.rgb, uStubble.rgb * (0.6 + 0.8 * sp), mk * (0.45 + 0.35 * sp)); } }
      if (reg == 0.0) { float pore = texture2D(uNoise, vRest.xy * 14.0 + vRest.z * 9.0).g; gRough = mix(0.62, 0.5 + pore * 0.14, gSss); }
      if (reg > 0.0) gRough = reg == 3.0 ? mix(0.5, 0.2, uShine) : 0.85;
      if (reg == 3.0) gMetal = uShine;
      if (uDirt > 0.0) { float dn = texture2D(uNoise, vRest.xy * 1.7 + vRest.z).r; float dd = uDirt * smoothstep(0.35, 0.75, dn + (0.6 - vRest.y) * 0.6);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.45, 0.38, 0.3), dd * (reg > 0.0 ? 1.0 : 0.5)); }
      gEmit = diffuseColor.rgb * uLight;` : 'gEmit = diffuseColor.rgb * uLight; gSheen = 0.8;',
    normal: b.nm ? `vec3 nrT = texture2D(normalMap, vNormalMapUv).xyz; vec3 mapN = vec3(nrT.xy * 2.0 - 1.0, 0.0); mapN.z = sqrt(max(0.0, 1.0 - dot(mapN.xy, mapN.xy))); mapN.xy *= normalScale;
      normal = normalize(tbn * mapN);
      float rim = pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 3.0); gEmit += uRim * rim;` : '',
  });
  m.userData.u = u; return m;
}

export function ghostMaterial(color) {
  return new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color(color) }, uTime: G.uTime, uA: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `#include <common>
      #include <skinning_pars_vertex>
      varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){
      #include <skinbase_vertex>
      #include <beginnormal_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      vec4 mv = modelViewMatrix * vec4(transformed, 1.0); vN = normalize(normalMatrix * objectNormal); vV = normalize(-mv.xyz); vY = transformed.y; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uC; uniform float uTime, uA; varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0); float s = 0.75 + 0.25 * sin(vY * 40.0 - uTime * 3.0);
      gl_FragColor = vec4(uC * (0.12 + f * 1.6) * s * uA, 1.0); }`,
  });
}

function fitted(b, kind, tint, bulk, lod) {
  const key = `t:${kind}${tint}${bulk}${lod}`;
  if (!b.wear.has(key)) b.wear.set(key, tailor(b, shaped(b, lod ? b.lo : b.hi, bulk, lod), BI, kind, tint, lod));
  return b.wear.get(key);
}

/** Carried kit is fitted to each body and skinned to the nearest bones. */
function garment(b, name, tint, bulk) {
  const key = name + tint + bulk; if (b.wear.has(key)) return b.wear.get(key);
  const g = geometry(name, { tint }); const p = g.attributes.position;
  const M = b.M || (b.M = measure(b, b.hi, BI)), y = b.joints[BI.chest].y, bk = 1 + Math.max(0, bulk) * 0.16;
  const sy = b.joints[BI.neck].y / 1.52, front = M.at(y, 0) * bk, back = M.at(y, Math.PI) * bk, side = M.at(b.joints[0].y + 0.05, Math.PI / 2) * bk;
  const sx = Math.max(0.8, Math.min(1.1, side / 0.19)), zc = M.zc + (front - back) / 2 - 0.012, sz = Math.max(0.85, Math.min(1.2, (front + back) / 0.26));
  const si = new Uint8Array(p.count * 4), sw = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ws = name === 'b_bag' ? [[BI.hips, .5], [BI.spine, .5]] : [[BI.upper, .7], [BI.chest, .3]];
    ws.forEach(([j, v], k) => { si[i * 4 + k] = j; sw[i * 4 + k] = v; });
    p.setXYZ(i, x * sx, y * sy, z * sz + zc);
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  b.wear.set(key, g); return g;
}

/** Fine spectacles fitted to one face: rounded rims, a bridge over the nose and temples back to the ears. */
function spectacles(b, fem) {
  if (b.wear.has('specs')) return b.wear.get('specs');
  const e = b.meta.eye, p = b.hi.attributes.position, ex = Math.max(Math.abs(e[0]), 0.026), k = ex / 0.032;
  let front = e[2] + 0.008, nose = e[2] + 0.01, wide = 0.07 * k;
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(p.getX(i)), y = p.getY(i) - e[1], z = p.getZ(i);
    if (Math.abs(y) > 0.03 * k || z < e[2] - 0.12) continue;
    if (Math.abs(x - ex) < 0.016 * k && Math.abs(y) < 0.016 * k) front = Math.max(front, z);
    if (x < 0.008 && Math.abs(y) < 0.008) nose = Math.max(nose, z);
    if (Math.abs(y) < 0.015 && z < e[2] - 0.03 && z > e[2] - 0.08) wide = Math.max(wide, x);
  }
  wide = Math.min(wide, 0.085 * k);
  const z0 = Math.min(front + 0.011 * k, e[2] + 0.03 * k) - e[2], rx = 0.0235 * k, ry = (fem ? 0.0185 : 0.0165) * k, cx = ex + 0.002 * k, wire = 0.0013 * k;
  const parts = [], V = (x, y, z) => new THREE.Vector3(x, y, z);
  const tube = (pts, r, closed = false, n = 12) => parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), n, r, 5, closed));
  const bend = x => z0 - Math.max(0, Math.abs(x) - cx) * 0.25;
  for (const s of [1, -1]) {
    const ring = [];
    for (let i = 0; i < 20; i++) {
      const a = i / 20 * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), q = 0.62;
      const x = s * (cx + rx * Math.sign(c) * Math.abs(c) ** q * (d < 0 ? 0.94 : 1)), y = -0.002 * k + ry * Math.sign(d) * Math.abs(d) ** q;
      ring.push(V(x, y, bend(x)));
    }
    tube(ring, wire, true, 32);
    const hx = s * (cx + rx), hy = 0.006 * k;
    tube([V(hx, hy, bend(hx)), V(s * Math.max(wide * 0.97, cx + rx + 0.008), hy, z0 - 0.025 * k), V(s * (wide + 0.002), hy, -0.05 * k), V(s * (wide + 0.001), hy - 0.006 * k, -0.1 * k)], wire * 0.9, false, 10);
  }
  const bz = Math.max(z0, Math.min(nose - e[2] + 0.004, z0 + 0.01));
  tube([V(-(cx - rx), 0.004 * k, z0), V(0, 0.008 * k, bz), V(cx - rx, 0.004 * k, z0)], wire * 0.9, false, 6);
  const pos = [], nrm = [], idx = [];
  for (const g of parts) { const o = pos.length / 3; pos.push(...g.attributes.position.array); nrm.push(...g.attributes.normal.array); for (const i of g.index.array) idx.push(i + o); g.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setIndex(idx);
  b.wear.set('specs', g); return g;
}

const FEM = { idle: 'fidle', idle2: 'fidle', talk: 'ftalk', talk2: 'ftalk', talksad: 'ftalk', talkangry: 'fangry', walk: 'fwalk', walkslow: 'fwalk', sit: 'fsit', sittable: 'fsittable', sitthink: 'fsittable', wave: 'fwave', clap: 'fclap', look: 'fidle', nervous: 'fidle', sad: 'fidle' };
// Procedural poses layered over (or replacing) a clip.
const POSES = {
  lie: { clip: 'idle2', lie: 1 }, lieSide: { clip: 'idle2', lie: 2 }, sitGround: { clip: 'sit', drop: 0.5 }, surrender: { clip: 'idle', arms: 'up' },
  surrenderWalk: { clip: 'walkslow', arms: 'up' }, carry: { clip: 'idle', arms: 'front' }, carryWalk: { clip: 'walkslow', arms: 'front' },
  hold: { clip: 'idle', arms: 'hold' }, holdWalk: { clip: 'walk', arms: 'hold' }, reach: { clip: 'idle', arms: 'reach' }, hang: { clip: 'idle', arms: 'hang' },
  gaze: { clip: 'idle2', head: -0.45 }, mourn: { clip: 'sad', head: 0.4 }, skate: { clip: 'idle', arms: 'skate', legs: 'skate', lean: 0.16 }, dig: { clip: 'work', arms: 'dig' },
  fight: { clip: 'angry', arms: 'guard' }, sing: { clip: 'idle2', head: -0.12, sway: 1 }, lean: { clip: 'idle2', head: -0.5 }, frozen: { clip: 'idle', still: 1 },
  exercise: { clip: 'idle', arms: 'jacks' }, type: { clip: 'sittable', arms: 'type' }, drive: { clip: 'sit', arms: 'front' }, play: { clip: 'sittable', arms: 'type' },
  pushWalk: { clip: 'walkslow', arms: 'front' }, float: { clip: 'idle2', arms: 'drift', legs: 'drift', lie: 3 }, cower: { clip: 'crouch', head: 0.5 },
};
export const poseNames = () => [...Object.keys(CLIPS || {}), ...Object.keys(POSES)];

const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

function sample(c, t, outQ, outR, w) {
  const f = ((t % c.dur) + c.dur) % c.dur * c.fps, i = Math.min(c.n - 2, Math.floor(f)), a = f - i;
  for (let b = 0; b < NB; b++) {
    qa.fromArray(c.q, (i * NB + b) * 4); qb.fromArray(c.q, ((i + 1) * NB + b) * 4); qa.slerp(qb, a);
    if (w >= 1) outQ[b].copy(qa); else outQ[b].slerp(qa, w);
  }
  v1.fromArray(c.r, i * 3).lerp(v2.fromArray(c.r, i * 3 + 3), a);
  if (w >= 1) outR.copy(v1); else outR.lerp(v1, w);
}

export class Person {
  constructor(body, look = {}, { lod = false, ghost = null } = {}) {
    this.b = body; this.look = look; this.fem = !!look.f;
    this.root = new THREE.Group(); this.pivot = new THREE.Group(); this.root.add(this.pivot);
    this.bones = HB.map((n, i) => { const o = new THREE.Bone(); o.name = n; return o; });
    this.bones.forEach((o, i) => { const p = HP[i]; o.position.copy(body.joints[i]); if (p >= 0) { o.position.sub(body.joints[p]); this.bones[p].add(o); } });
    this.rest = this.bones.map(o => o.position.clone());
    this.skel = new THREE.Skeleton(this.bones, body.inv);
    this.pivot.add(this.bones[0]);
    this.mat = ghost ? ghostMaterial(ghost) : bodyMaterial(body, look);
    const add = (g, m) => { const s = new THREE.SkinnedMesh(g, m); s.bind(this.skel, new THREE.Matrix4()); s.castShadow = !ghost; s.receiveShadow = !ghost; s.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.6); this.pivot.add(s); return s; };
    this.skin = add(shaped(body, lod ? body.lo : body.hi, look.bulk || 0, lod), this.mat);
    this.own = [];
    if (!ghost) {
      const u = this.mat.userData.u; this.fill = { uFillD: u.uFillD, uFillC: u.uFillC, uFillB: u.uFillB };
      const hb = look.donor || body;
      if (hb.hair && !lod && !look.noHair) {
        const hm = patch(new THREE.MeshStandardMaterial({ map: hb.hairMap, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6, color: look.hair || '#ffffff' }), { key: 'hair', uniforms: this.fill, fhead: FILL_HEAD, light: FILL, rim: true, albedo: 'gRimK = 0.6;' });
        this.own.push(hm); add(hb.hair, hm);
      }
      this.dress(look, add, lod);
    }
    const sc = (look.h || body.meta.h) / body.meta.h; this.scale = sc; this.pivot.scale.set(sc * (look.w || 1), sc, sc * (look.w || 1));
    this.height = body.meta.h * sc;
    this.q = HB.map(() => new THREE.Quaternion()); this.r = new THREE.Vector3(0, 1, 0);
    this.wq = HB.map(() => new THREE.Quaternion());
    this.cur = null; this.prev = null; this.fade = 1; this.t = Math.random() * 5; this.pt = 0; this.seed = Math.random() * 10;
    this.talk = 0; this.lookAt = null; this.lookW = 0; this.yawL = 0; this.pitchL = 0; this.speed = 0; this.gait = look.gait || 'walk'; this.rate = 1;
    this.play(look.pose || 'idle', 0);
  }
  dress(look, add, lod) {
    const b = this.b, e = b.meta.eye, hj = b.joints[BI.head], hs = b.meta.h < 1.5 ? 0.88 : this.fem ? 0.95 : 1;
    const kit = () => this.kit || (this.own.push(this.kit = kitMaterial({ weather: false, fill: this.fill })), this.kit);
    const onHead = (name, tint, dy = 0, dz = 0, s = 1) => { const m = mesh(name, { tint, cast: !lod, material: kit() }); m.position.set(-hj.x, e[1] - hj.y + dy, e[2] - hj.z + dz); m.scale.setScalar(hs * s); this.bones[BI.head].add(m); return m; };
    if (look.hat) onHead('h_' + look.hat, look.hatC, 0.012, -0.085 * hs, 1.02);
    if (look.glasses && !lod) {
      const gold = !this.fem && (look.top || '').charCodeAt(2) % 2 === 0;
      const sm = patch(new THREE.MeshStandardMaterial({ color: gold ? '#8a6c40' : '#3a2618', roughness: 0.35, metalness: gold ? 0.6 : 0.1 }), { key: 'specs', uniforms: this.fill, fhead: FILL_HEAD, light: FILL });
      this.own.push(sm); const m = new THREE.Mesh(spectacles(b, this.fem), sm); m.position.set(-hj.x, e[1] - hj.y, e[2] - hj.z); this.bones[BI.head].add(m);
    }
    if (look.scarf) onHead('g_scarf', look.scarf, 0, -0.01);
    for (const w of look.wear || []) {
      const [n, c] = w.split(':');
      if (n === 'muff') { this.held = mesh('b_muff', { material: kit() }); this.held.position.set(0, 0, 0); this.pivot.add(this.held); this.holdMid = true; continue; }
      if (TAILORED.has(n)) { const m = clothMaterial(this.fill, n); this.own.push(m); add(fitted(b, n, c, look.bulk || 0, lod), m); if (n === 'sling') this.sling = true; continue; }
      add(garment(b, 'b_' + n, c, look.bulk || 0), kit());
    }
    if (look.prop) this.hold(look.prop);
  }
  hold(name, o = {}) {
    if (this.held) { this.held.removeFromParent(); this.held = null; this.holdMid = false; }
    if (!name) return;
    this.held = mesh(name, o); this.held.scale.setScalar(o.s || 1); this.pivot.add(this.held); this.holdMid = !!o.mid; this.holdRot = o.rot || [0, 0, 0]; this.holdOff = o.off || [0, -0.05, 0.05];
  }
  clipFor(name) { const p = POSES[name]; let c = p ? p.clip : name; if (this.fem && FEM[c]) c = FEM[c]; return CLIPS[c] || CLIPS.idle; }
  play(name, fade = 0.3) {
    if (this.cur?.name === name) return;
    const c = this.clipFor(name);
    if (this.cur && fade > 0) { this.prev = this.cur; this.pt = this.t; this.fade = 0; this.fadeDur = fade; } else { this.prev = null; this.fade = 1; }
    this.cur = { name, c, p: POSES[name] || {} };
    if (c.v) this.t = this.prev?.c.v ? (this.pt / this.prev.c.dur) * c.dur : 0; else if (!this.started) this.t = this.seed; else this.t = this.seed % 2;
    this.started = true;
  }
  /** Choose locomotion from ground speed. */
  move(speed, idle = 'idle') {
    this.speed = speed;
    if (speed < 0.15) { this.play(idle); this.rate = 1; return; }
    let g = this.gait;
    if (g === 'walk' || g === 'walkslow' || g === 'limp') g = speed > 3.2 ? 'run' : speed > (this.jogAt || 2.1) ? 'jog' : g === 'walk' && speed < 0.8 ? 'walkslow' : g;
    this.play(g, 0.2);
    this.rate = Math.min(2.2, Math.max(0.5, speed / (this.cur.c.v * this.scale * 1.15)));
  }
  setLight(c) { if (this.mat.userData.u) this.mat.userData.u.uLight.value.copy(c); }
  setFill(d, c, back, k) { setFill(this.fill, d, c, back, k); }

  // Aim a bone so that its rest direction points along `dir` in character space.
  aim(i, child, dir, w = 1) {
    const rest = v1.subVectors(this.b.joints[child], this.b.joints[i]).normalize();
    const want = qa.setFromUnitVectors(rest, v2.copy(dir).normalize());
    const pw = this.wq[HP[i]];
    qb.copy(pw).invert().multiply(want);
    this.bones[i].quaternion.slerp(qb, w);
    this.wq[i].multiplyQuaternions(pw, this.bones[i].quaternion);
  }
  fk() { for (let i = 0; i < NB; i++) { if (HP[i] < 0) this.wq[i].copy(this.bones[i].quaternion); else this.wq[i].multiplyQuaternions(this.wq[HP[i]], this.bones[i].quaternion); } }
  turn(i, axis, a) { // rotate bone about a character-space axis
    const pw = this.wq[HP[i]];
    qc.setFromAxisAngle(axis, a); qb.copy(pw).invert().multiply(qc).multiply(pw);
    this.bones[i].quaternion.premultiply(qb); this.fk();
  }
  arms(kind, t) {
    for (const [s, k] of [['L', 1], ['R', -1]]) {
      const A = BI['arm' + s], F = BI['fore' + s], H = BI['hand' + s];
      let a, f;
      switch (kind) {
        case 'up': a = [k * 1, 0.35, 0.1]; f = [-k * 0.75, 0.65, -0.15]; break;
        case 'front': a = [k * 0.15, -0.8, 0.55]; f = [-k * 0.1, 0.05, 1]; break;
        case 'hold': a = [k * 0.1, -0.9, 0.4]; f = [-k * 0.8, 0.15, 0.6]; break;
        case 'reach': if (k > 0) continue; a = [-0.1, -0.1, 1]; f = [0.05, 0.1, 1]; break;
        case 'hang': a = [k * 0.25, 1, 0.15]; f = [-k * 0.1, 1, 0.05]; break;
        case 'skate': { const ph = Math.sin(this.stride || 0) * k * (this.pace || 0); a = [k * 0.55, -0.8, ph * 0.55]; f = [k * 0.35, -0.55 + ph * 0.3, 0.45 + ph * 0.6]; break; }
        case 'drift': { const ph = Math.sin(t * 1.3 + k * 1.2); a = [k * 0.7, 0.1 + ph * 0.25, 0.25]; f = [k * 0.45, 0.75 + ph * 0.2, 0.45 - ph * 0.2]; break; }
        case 'guard': a = [k * 0.3, -0.6, 0.7]; f = [-k * 0.3, 0.8, 0.5]; break;
        case 'dig': { const ph = Math.sin(t * 4); a = [k * 0.2, -0.7 + ph * 0.3, 0.6]; f = [-k * 0.4, -0.4 + ph * 0.5 + (k > 0 ? 0.3 : 0), 0.8]; break; }
        case 'jacks': { const ph = 0.35 + ((Math.sin(t * 6) + 1) / 2) * 2.2; a = [k * Math.sin(ph), -Math.cos(ph), 0.12]; f = [k * Math.sin(ph + 0.15), -Math.cos(ph + 0.15), 0.15]; break; }
        case 'type': a = [k * 0.15, -0.9, 0.4]; f = [-k * 0.25, 0.05 + Math.sin(t * 17 + k * 2) * 0.06, 1]; break;
        default: continue;
      }
      this.aim(A, F, v3.set(...a)); this.aim(F, H, v3.set(...f));
      this.bones[H].quaternion.identity(); this.fk();
    }
  }
  legs(kind, t, hip) {
    for (const [s, k] of [['L', 1], ['R', -1]]) {
      let a, f;
      if (kind === 'skate') { // one leg pushes out and back while the other glides
        const push = Math.max(0, Math.sin(this.stride) * k) * this.pace;
        a = [k * (0.08 + push * 0.4), -1, 0.5 - push * 0.85]; f = [k * push * 0.4, -1, -0.35 - push * 0.4];
      } else { const ph = Math.sin(t * 1.1 + k * 1.6); a = [k * 0.18, -1, 0.35 + ph * 0.3]; f = [k * 0.1, -1, -0.35 + ph * 0.25]; }
      this.aim(BI['thigh' + s], BI['shin' + s], v3.set(...a)); this.aim(BI['shin' + s], BI['foot' + s], v3.set(...f));
      this.fk();
      if (kind === 'skate') { this.wq[BI['foot' + s]].identity(); this.bones[BI['foot' + s]].quaternion.copy(this.wq[BI['shin' + s]]).invert(); }
    }
    if (kind === 'skate') { this.bones[0].position.y = hip * 0.9; this.turn(BI.spine, X, 0.12); this.turn(BI.chest, Y, Math.sin(this.stride) * 0.15 * this.pace); this.turn(BI.head, X, -0.2); }
  }
  update(dt) {
    const cur = this.cur, p = cur.p;
    if (!p.still) this.t += dt * this.rate;
    this.clock = (this.clock || this.seed) + dt;
    if (this.prev) { this.pt += dt; this.fade = Math.min(1, this.fade + dt / this.fadeDur); sample(this.prev.c, this.pt, this.q, this.r, 1); sample(cur.c, this.t, this.q, this.r, this.fade * this.fade * (3 - 2 * this.fade)); if (this.fade >= 1) this.prev = null; }
    else sample(cur.c, this.t, this.q, this.r, 1);
    for (let i = 0; i < NB; i++) this.bones[i].quaternion.copy(this.q[i]);
    const hip = this.b.joints[0].y;
    this.bones[0].position.set(this.r.x * hip, this.r.y * hip - (p.drop || 0) * hip, this.r.z * hip + this.b.joints[0].z);
    this.bones[BI.jaw].quaternion.identity();
    // whole-body placement
    const pv = this.pivot; pv.rotation.set(0, 0, 0); pv.position.set(0, 0, 0);
    if (p.lie === 1) { pv.rotation.x = -Math.PI / 2; pv.position.set(0, 0.1, hip * this.scale); }
    else if (p.lie === 2) { pv.rotation.set(-Math.PI / 2, 0, 0); pv.rotateY(Math.PI / 2 * 0.9); pv.position.set(0, 0.18, hip * this.scale); }
    else if (p.lie === 3) { pv.rotation.set(-0.55 + Math.sin(this.clock * 0.8) * 0.12, 0, Math.sin(this.clock * 0.6) * 0.1); }
    else if (p.legs === 'skate') {
      this.pace = (this.pace || 0) + (Math.min(1, (this.glide || 0) / 3) - (this.pace || 0)) * (1 - Math.exp(-5 * dt));
      this.stride = (this.stride || 0) + dt * (2 + this.pace * 3.5);
      pv.rotation.set(p.lean * (0.4 + this.pace * 0.6), 0, Math.sin(this.stride) * 0.07 * this.pace);
    }
    else if (p.lean) pv.rotation.x = p.lean;
    else if (this.look.bob && cur.c.v) { const ph = (this.t / cur.c.dur) * Math.PI * 2; pv.position.y = Math.max(0, Math.sin(ph)) * 0.06; pv.rotation.z = Math.sin(ph) * 0.05; }
    if (p.sway) pv.rotation.z = Math.sin(this.clock * 1.6) * 0.04;
    const needFk = this.sling || p.arms || p.head || p.lie || this.lookAt || this.lookW > 0.01 || this.talk > 0.01 || this.look.stoop || p.drop;
    if (needFk) {
      this.fk();
      if (p.legs) this.legs(p.legs, this.clock, hip);
      if (p.lie && !p.arms) { for (const [s, k] of [['L', 1], ['R', -1]]) { this.aim(BI['arm' + s], BI['fore' + s], v3.set(k * 0.25, -1, 0.05)); this.aim(BI['fore' + s], BI['hand' + s], v3.set(-k * 0.5, -0.6, 0.6)); } this.fk(); }
      if (p.lie === 2) for (const s of 'LR') { this.aim(BI['thigh' + s], BI['shin' + s], v3.set(0, -0.6, 0.8)); this.aim(BI['shin' + s], BI['foot' + s], v3.set(0, -1, -0.3)); }
      if (p.drop) for (const [s, k] of [['L', 1], ['R', -1]]) { this.aim(BI['thigh' + s], BI['shin' + s], v3.set(k * 0.2, 0.55, 1)); this.aim(BI['shin' + s], BI['foot' + s], v3.set(0, -1, 0.35)); }
      if (this.look.stoop) { this.turn(BI.chest, X, this.look.stoop); this.turn(BI.neck, X, -this.look.stoop * 0.6); }
      if (p.arms) this.arms(p.arms, this.clock);
      if (this.sling && !p.lie) { this.aim(BI.armR, BI.foreR, v3.set(-0.12, -0.95, 0.3)); this.aim(BI.foreR, BI.handR, v3.set(0.95, 0.25, 0.25)); this.bones[BI.handR].quaternion.identity(); this.fk(); }
      if (p.head) { this.turn(BI.neck, X, p.head * 0.4); this.turn(BI.head, X, p.head * 0.6); }
      // gaze
      let ty = 0, tp = 0;
      if (this.lookAt && !p.lie) {
        v1.copy(this.lookAt); this.root.worldToLocal(v1); v1.y -= this.height * 0.92;
        ty = Math.atan2(v1.x, v1.z); tp = -Math.atan2(v1.y, Math.hypot(v1.x, v1.z));
        if (Math.abs(ty) > 2.0) { ty = 0; tp = 0; }
        ty = Math.max(-1.1, Math.min(1.1, ty)); tp = Math.max(-0.5, Math.min(0.5, tp));
      }
      const k = 1 - Math.exp(-6 * dt);
      this.lookW += ((this.lookAt && !p.lie ? 1 : 0) - this.lookW) * k; this.yawL += (ty - this.yawL) * k; this.pitchL += (tp - this.pitchL) * k;
      if (this.lookW > 0.01) { this.turn(BI.neck, Y, this.yawL * 0.4 * this.lookW); this.turn(BI.head, Y, this.yawL * 0.6 * this.lookW); this.turn(BI.head, X, this.pitchL * this.lookW); }
      if (this.talk > 0.01) {
        const o = this.mouth ?? (Math.sin(this.clock * 13) * 0.5 + 0.5) * (Math.sin(this.clock * 5.3) * 0.5 + 0.5);
        this.bones[BI.jaw].quaternion.setFromAxisAngle(X, o * 0.16 * this.talk);
        this.turn(BI.head, X, Math.sin(this.clock * 3.1) * 0.03 * this.talk);
      }
    }
    if (this.held) {
      this.pivot.updateMatrixWorld(true);
      const r = this.bones[BI.handR].getWorldPosition(v1); this.pivot.worldToLocal(r);
      if (this.holdMid) { const l = this.pivot.worldToLocal(this.bones[BI.handL].getWorldPosition(v2)); r.lerp(l, 0.5); r.z += 0.08; r.y -= 0.02; this.held.position.copy(r); }
      else { this.held.position.set(r.x + this.holdOff[0], r.y + this.holdOff[1], r.z + this.holdOff[2]); this.held.rotation.set(...this.holdRot); }
    }
  }
  headPos(out = new THREE.Vector3()) { this.root.updateMatrixWorld(true); return this.bones[BI.head].getWorldPosition(out); }
  dispose() { this.root.removeFromParent(); this.skel.dispose(); this.mat.dispose(); for (const m of this.own) m.dispose(); }
}

function setFill(f, d, c, back, k) {
  if (!f) return;
  f.uFillD.value.copy(d); f.uFillC.value.setRGB(c.r * k, c.g * k, c.b * k); f.uFillB.value.setRGB(back[0] * k, back[1] * k, back[2] * k);
}

/** Four-legged animals and the sparrow, animated procedurally. */
export class Beast {
  constructor(body, look = {}) {
    this.b = body; this.look = look; const rig = body.k === 'sparrow' ? RIGS.bird : RIGS.beast;
    this.root = new THREE.Group(); this.pivot = new THREE.Group(); this.root.add(this.pivot);
    this.J = {};
    const bones = rig.map(([n]) => (this.J[n] = Object.assign(new THREE.Bone(), { name: n })));
    rig.forEach(([n, p], i) => { bones[i].position.copy(body.joints[i]); if (p >= 0) { bones[i].position.sub(body.joints[p]); bones[p].add(bones[i]); } });
    this.hipY = bones[0].position.y;
    this.skel = new THREE.Skeleton(bones, body.inv); this.pivot.add(bones[0]);
    this.mat = bodyMaterial(body, look); if (look.tint) this.mat.color.set(look.tint);
    const s = new THREE.SkinnedMesh(body.hi, this.mat); s.bind(this.skel, new THREE.Matrix4()); s.castShadow = s.receiveShadow = true; s.frustumCulled = false; s.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, this.hipY, 0), 3); this.pivot.add(s);
    this.scale = look.s || 1; this.pivot.scale.setScalar(this.scale); this.height = body.meta.h * this.scale;
    this.t = Math.random() * 9; this.ph = 0; this.speed = 0; this.pose = 'idle'; this.w = 0; this.talk = 0; this.bird = body.k === 'sparrow';
  }
  play(n) { this.pose = n; }
  move(sp) { this.speed = sp; }
  setLight(c) { this.mat.userData.u.uLight.value.copy(c); }
  setFill(d, c, back, k) { setFill(this.mat.userData.u, d, c, back, k); }
  hold() {}
  update(dt) {
    this.t += dt; const J = this.J, t = this.t;
    if (this.bird) { J.head.rotation.set(Math.sin(t * 3) * 0.15 - this.talk * 0.3 * Math.abs(Math.sin(t * 12)), Math.sin(Math.floor(t * 1.3) * 7) * 0.7, 0); J.tail.rotation.x = Math.sin(t * 5) * 0.1; return; }
    this.w += ((this.speed > 0.1 ? 1 : 0) - this.w) * (1 - Math.exp(-8 * dt));
    const stride = this.b.meta.h * this.scale * 0.9; this.ph += dt * this.speed / stride * Math.PI * 2;
    const w = this.w, A = 0.38 * w;
    const legs = [['armL', 'foreL', 'handL', 0, 1], ['armR', 'foreR', 'handR', Math.PI, 1], ['thighL', 'shinL', 'footL', Math.PI * 0.5 + Math.PI, -1], ['thighR', 'shinR', 'footR', Math.PI * 0.5, -1]];
    for (const [a, b, c, o, d] of legs) {
      const s = Math.sin(this.ph + o), lift = Math.max(0, Math.cos(this.ph + o)) * w;
      J[a].rotation.x = -s * A; J[b].rotation.x = (d > 0 ? -0.3 : 0.5) * lift; J[c].rotation.x = (d > 0 ? 0.9 : -0.5) * lift;
    }
    J.hips.position.y = this.hipY + Math.abs(Math.sin(this.ph)) * 0.02 * this.b.meta.h * w;
    const low = this.pose === 'mourn' || this.pose === 'sad' || this.pose === 'graze' ? 0.45 : this.pose === 'cower' ? 0.25 : 0;
    this.low = (this.low || 0) + (low - (this.low || 0)) * (1 - Math.exp(-3 * dt));
    J.neck.rotation.set(this.low + Math.sin(this.ph * 2) * 0.05 * w + Math.sin(t * 0.7) * 0.03, Math.sin(t * 0.4) * 0.15 * (1 - w), 0);
    J.head.rotation.x = -this.low * 0.4 + (this.talk > 0 ? Math.sin(t * 14) * 0.1 : 0);
    const wag = this.b.k === 'horse' ? 1.5 : 9;
    J.tail.rotation.set(this.pose === 'cower' ? -0.5 : 0, Math.sin(t * wag) * 0.25, 0); J.tail2.rotation.y = Math.sin(t * wag - 1) * 0.3;
    this.pivot.position.y = 0; this.pivot.rotation.z = 0;
    if (this.pose === 'lie') { this.pivot.rotation.z = 1.3; this.pivot.position.y = this.b.meta.h * 0.15; }
    if (this.pose === 'cower') this.pivot.position.x = Math.sin(t * 40) * 0.004;
  }
  headPos(out = new THREE.Vector3()) { this.root.updateMatrixWorld(true); return this.J.head.getWorldPosition(out); }
  dispose() { this.root.removeFromParent(); this.skel.dispose(); this.mat.dispose(); }
}

/** Jointed Blender creatures. */
export class Critter {
  constructor(kind, look = {}) {
    this.kind = kind; this.look = look; this.root = new THREE.Group(); this.t = Math.random() * 9; this.speed = 0; this.ph = 0; this.talk = 0; this.pose = 'idle'; this.w = 0;
    if (kind === 'tralf') { this.m = jointed('tralf', ['neck', 'wrist']); const { neck, wrist } = this.m.userData.j; wrist.position.sub(neck.position); neck.add(wrist); this.height = 0.65; }
    else if (kind === 'giraffe') { this.m = jointed('giraffe', ['neck', 'leg0', 'leg1', 'leg2', 'leg3']); this.height = 5; }
    else { this.m = mesh(kind); this.m.userData.j = {}; this.height = model(kind)?.meta.b[4] || 1; }
    const s = look.s || (kind === 'tralf' ? 1.6 : 1); this.m.scale.setScalar(s); this.height *= s; this.root.add(this.m);
    if (kind === 'tralf') { this.fill = fillUniforms(); const m = this.km = kitMaterial({ fill: this.fill, weather: false }); this.m.traverse(o => { if (o.isMesh) o.material = m; }); }
  }
  play(n) { this.pose = n; } move(s) { this.speed = s; } setLight() {} hold() {}
  setFill(d, c, back, k) {
    if (!this.fill) { this.fill = fillUniforms(); const m = this.km = kitMaterial({ fill: this.fill }); this.m.traverse(o => { if (o.isMesh) o.material = m; }); }
    setFill(this.fill, d, c, back, k * 0.7);
  }
  update(dt) {
    this.t += dt; const t = this.t, j = this.m.userData.j;
    this.w += ((this.speed > 0.1 ? 1 : 0) - this.w) * (1 - Math.exp(-6 * dt));
    if (this.kind === 'tralf') {
      j.neck.rotation.set(Math.sin(t * 1.3) * 0.12 + this.w * 0.2, 0, Math.sin(t * 1.7) * 0.12);
      const shut = this.pose === 'shut' ? 1 : this.pose === 'clap' || this.pose === 'cheer' ? (Math.sin(t * 14) + 1) / 2 : 0;
      this.shut = (this.shut || 0) + (shut - (this.shut || 0)) * (1 - Math.exp(-20 * dt));
      j.wrist.scale.set(1 - this.shut * 0.45, 1 - this.shut * 0.35, 1 + this.shut); j.wrist.rotation.x = this.shut * 0.5 + Math.sin(t * 9) * 0.08 * this.talk;
      this.m.position.y = Math.abs(Math.sin(t * 8)) * 0.08 * this.w;
    } else if (this.kind === 'giraffe') {
      this.ph += dt * this.speed * 2.6;
      [0, Math.PI, 0.4, Math.PI + 0.4].forEach((o, i) => { j['leg' + i].rotation.x = Math.sin(this.ph + o) * 0.3 * this.w; });
      j.neck.rotation.set(Math.sin(t * 0.8) * 0.06 + (this.pose === 'eat' ? -0.15 + Math.sin(t * 3) * 0.05 : 0) + Math.sin(this.ph) * 0.04 * this.w, Math.sin(t * 0.5) * 0.25, this.pose === 'lean' ? 0.2 : 0);
    }
  }
  headPos(out = new THREE.Vector3()) { return this.root.getWorldPosition(out).setY(this.root.position.y + this.height * 0.9); }
  dispose() { this.root.removeFromParent(); this.km?.dispose(); }
}

export async function makeActor(look, o = {}) {
  if (look.critter) return new Critter(look.critter, look);
  const b = await loadBody(look.body);
  if (b.meta.beast) return new Beast(b, look);
  return new Person(b, look.wig && !o.lod && !o.ghost ? { ...look, donor: await loadBody(look.wig) } : look, o);
}
