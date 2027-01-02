// Skinned people on a shared 26-bone rig. Model space: +y up, facing +z.
import * as THREE from './three.js';
import { pack, tex, data, models, dropTex, dropPack } from './assets.js';
import { patch, modelMat, RAMA_FILL, TX, quality } from './mat.js';
import { LAYER } from './relief.js';
import { clamp, damp, lerp } from '../util.js';

let RIG = null;
const bodies = {};
export async function loadRig() {
  if (RIG) return RIG;
  const pk = await pack('cast/anim.bin'), h = pk.head;
  RIG = { bones: h.bones, par: h.par, clips: h.clips, n: h.bones.length, B: Object.fromEntries(h.bones.map((b, i) => [b, i])),
    suitJ: h.suitJ, q: Float32Array.from(pk.i16(h.q), v => v / 32767), h: Float32Array.from(pk.i16(h.h), v => v / 32767 * 4) };
  return RIG;
}

const used = {}; let era = 0;
// Release the figures not seen for a few scenes.
export function trimBodies(keep = 10) {
  era++;
  const old = Object.keys(bodies).filter(n => n !== 'suit').sort((a, b) => used[a] - used[b]);
  for (const n of old.slice(0, Math.max(0, old.length - keep))) {
    if (used[n] >= era - 1) break;
    bodies[n].then(b => b.g.dispose()).catch(() => {}); delete bodies[n];
    dropTex(`cast/${n}.webp`); dropTex(`cast/${n}_n.webp`); dropPack(`cast/${n}.bin`);
  }
}
export function loadBody(name) {
  used[name] = era;
  return bodies[name] ||= (async () => {
    await loadRig();
    if (name === 'suit') return suitBody();
    const [pk, map, nrm] = await Promise.all([pack(`cast/${name}.bin`), tex(`cast/${name}.webp`, { repeat: false, flip: false }), data(`cast/${name}_n.webp`, { repeat: false, flip: false })]);
    const m = pk.head, raw = pk.u8(m.v), dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength), n = m.n;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const o = i * 24;
      for (let k = 0; k < 3; k++) { pos[i * 3 + k] = dv.getInt16(o + k * 2, true) / 32767 * m.sc; nor[i * 3 + k] = dv.getInt8(o + 8 + k) / 127; }
      uv[i * 2] = dv.getUint16(o + 12, true) / 65535; uv[i * 2 + 1] = dv.getUint16(o + 14, true) / 65535;
      for (let k = 0; k < 4; k++) { si[i * 4 + k] = dv.getUint8(o + 16 + k); sw[i * 4 + k] = dv.getUint8(o + 20 + k) / 255; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    g.setIndex(new THREE.BufferAttribute(pk.u16(m.i).slice(), 1)); dropPack(`cast/${name}.bin`);
    return { J: m.J, f: !!m.f, g, map, nrm, s: m.s || 1, alpha: m.r[1] > 0 };
  })();
}

async function suitBody() {
  const M = models.suit;
  let n = 0, ni = 0; for (const p of M.parts) { n += p.raw.pos.length / 3; ni += p.raw.idx.length; }
  const A = { position: [new Float32Array(n * 3), 3], normal: [new Float32Array(n * 3), 3], color: [new Float32Array(n * 3), 3], aMat: [new Float32Array(n * 4), 4], aEx: [new Float32Array(n * 2), 2], skinIndex: [new Uint16Array(n * 4), 4], skinWeight: [new Float32Array(n * 4), 4] };
  const idx = new Uint16Array(ni), edge = new Uint16Array(n * 4).fill(65535); let o = 0, oi = 0;
  for (const p of M.parts) {
    const r = p.raw, c = r.pos.length / 3, b = RIG.B[p.name];
    for (let i = 0; i < c; i++) { for (let k = 0; k < 3; k++) A.position[0][(o + i) * 3 + k] = r.pos[i * 3 + k] + p.pivot[k]; A.skinIndex[0][(o + i) * 4] = b; A.skinWeight[0][(o + i) * 4] = 1; }
    A.normal[0].set(r.nor, o * 3); A.color[0].set(r.col, o * 3); A.aMat[0].set(r.mat, o * 4); A.aEx[0].set(r.ex, o * 2); if (r.edge) edge.set(r.edge, o * 4);
    for (let i = 0; i < r.idx.length; i++) idx[oi + i] = r.idx[i] + o;
    o += c; oi += r.idx.length;
  }
  const g = new THREE.BufferGeometry();
  for (const k in A) g.setAttribute(k, new THREE.BufferAttribute(A[k][0], A[k][1]));
  g.setAttribute('aEdge', new THREE.BufferAttribute(edge, 4, true));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return { J: RIG.suitJ, f: false, g, eva: true };
}

function bodyMat(b, dye, ghost, worn = 0) {
  if (b.eva) return modelMat({ accent: dye ?? 0xd8641e, rim: 1.5, ground: false, age: 0.6 });
  if (ghost) return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `#include <common>\n#include <skinning_pars_vertex>\nvarying vec3 vN; varying vec3 vV; varying float vY; void main(){\n#include <skinbase_vertex>\n#include <beginnormal_vertex>\n#include <skinnormal_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\n#include <project_vertex>\nvN = normalize(normalMatrix * objectNormal); vV = -mvPosition.xyz; vY = transformed.y; }`,
    fragmentShader: `varying vec3 vN; varying vec3 vV; varying float vY; void main(){ float f = 1. - abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(vec3(.3, .6, 1.) * (.12 + f * 1.2) * (.8 + .2 * sin(vY * 200.)), 1.); }` });
  const m = new THREE.MeshStandardMaterial({ map: b.map, roughness: 0.7, metalness: 0, alphaTest: b.alpha ? 0.45 : 0, side: b.alpha ? THREE.DoubleSide : THREE.FrontSide });
  const det = quality.detail && TX.relief;
  return patch(m, {
    key: 'body', uniforms: { tD: { value: b.nrm }, tRel: { value: TX.relief || null }, uWorn: { value: worn } },
    fhead: `uniform sampler2D tD; uniform float uWorn;${det ? 'uniform highp sampler2DArray tRel;' : ''}\n`,
    // below .4 in the blue channel is skin; above it, the roughness of whatever is worn
    color: `vec3 dt_ = texture2D(tD, vMapUv).rgb;
float skin = 1. - smoothstep(.38, .48, dt_.b);
float hairK = step(.5, vMapUv.x) * step(.6667, vMapUv.y);
float cloth = (1. - skin) * (1. - hairK) * step(vMapUv.y, .6667);
vec2 weave = vec2(0.);
${det ? `{ vec2 q = vMapUv * vec2(14., 21.); weave = (texture(tRel, vec3(q, ${LAYER.cloth}.)).xy * 2. - 1.) * cloth;
  // field kit picks up dust about the boots and knees
  float grimeK = uWorn * cloth * (1. - smoothstep(.1, .75, vOP.y)) * (.5 + texture2D(tGrime, vMapUv * 3.).b);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.62, .58, .54), sat(grimeK)); }` : ''}
// cloth is never a perfect white
{ float hi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)); diffuseColor.rgb *= mix(1., .85, skin) * mix(1., 1. / (1. + max(hi - .3, 0.) * .9), 1. - skin); }
gSSS = mix(vec3(.12), vec3(.55, .22, .12), skin); gThru = mix(.08, .35, skin); gRim = 1.3;`,
    pbr: 'roughnessFactor = mix(clamp(dt_.b, .4, .95), .38 + dt_.b * .6, skin);',
    light: RAMA_FILL + `
// a soft sheen on cloth at grazing angles
reflectedLight.indirectDiffuse += (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse * .3) * cloth * pow(1. - sat(dot(normal, geometryViewDir)), 3.) * .8;`,
    normal: `{ vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition); vec2 du1 = dFdx(vMapUv), du2 = dFdy(vMapUv);
  vec3 p2 = cross(dp2, normal), p1 = cross(normal, dp1); vec3 T = p2 * du1.x + p1 * du2.x, B = p2 * du1.y + p1 * du2.y;
  float im = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-14)); vec2 nn = (dt_.rg * 2. - 1.) * .9 + vec2(weave.x, -weave.y) * .35;
  normal = normalize(normal + (T * nn.x - B * nn.y) * im); }`,
  });
}

const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), eul = new THREE.Euler();
export class Person {
  constructor(body, { dye = null, ghost = false, scale = 1, worn = 0 } = {}) {
    this.b = body; this.root = new THREE.Group();
    const J = body.J; this.leg = J[1];
    this.bones = RIG.bones.map((n, i) => { const b = new THREE.Bone(); b.name = n; return b; });
    this.bones.forEach((b, i) => {
      const p = RIG.par[i];
      if (p < 0) b.position.set(J[0], J[1], J[2]);
      else { b.position.set(J[i * 3] - J[p * 3], J[i * 3 + 1] - J[p * 3 + 1], J[i * 3 + 2] - J[p * 3 + 2]); this.bones[p].add(b); }
    });
    this.mesh = new THREE.SkinnedMesh(body.g, bodyMat(body, dye, ghost, worn));
    this.mesh.add(this.bones[0]); this.mesh.bind(new THREE.Skeleton(this.bones));
    this.mesh.castShadow = !ghost; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    this.root.add(this.mesh); this.root.scale.setScalar(scale * (body.s || 1));
    this.clip = body.f ? 'idleF' : 'idle'; this.t = Math.random() * 3; this.prev = null; this.pt = 0; this.fade = 1; this.rate = 1;
    this.look = 0; this.lookT = 0; this.over = null; this.phase = Math.random();
    this.pose(0);
  }
  play(c, rate = 1) { if (c !== this.clip) { this.prev = this.clip; this.pt = this.t; this.clip = c; this.t = 0; this.fade = 0; } this.rate = rate; }
  // Choose locomotion by ground speed.
  move(speed, idle) {
    const f = this.b.f, v = speed / this.leg;
    if (speed < 0.3) return this.play(idle || (f ? 'idleF' : 'idle'));
    const c = v < 2.6 ? (f ? 'walkF' : 'walk') : v < 5.5 ? (f ? 'jogF' : 'jog') : (f ? 'runF' : 'run');
    this.play(c, clamp(v / RIG.clips[c].v, 0.5, 1.6));
  }
  sample(name, t, w) {
    const c = RIG.clips[name] || RIG.clips.idle, N = RIG.n;
    const u = c.l ? ((t / c.d) % 1 + 1) % 1 : clamp(t / c.d, 0, 1), x = u * (c.n - 1), i = Math.min(c.n - 2, x | 0), f = x - i;
    const a = (c.o + i) * N * 4, Q = RIG.q;
    for (let k = 0; k < N; k++) {
      const o = a + k * 4; qa.fromArray(Q, o); qb.fromArray(Q, o + N * 4); qa.slerp(qb, f);
      if (w >= 1) this.bones[k].quaternion.copy(qa); else this.bones[k].quaternion.slerp(qa, w);
    }
    const h = (c.o + i) * 3, H = RIG.h, L = this.leg;
    const hx = lerp(H[h], H[h + 3], f) * L, hy = lerp(H[h + 1], H[h + 4], f) * L, hz = lerp(H[h + 2], H[h + 5], f) * L + this.b.J[2];
    const P = this.bones[0].position;
    if (w >= 1) P.set(hx, hy, hz); else P.set(lerp(P.x, hx, w), lerp(P.y, hy, w), lerp(P.z, hz, w));
  }
  rot(n, x, y, z) { this.bones[RIG.B[n]].quaternion.multiply(qa.setFromEuler(eul.set(x, y, z))); }
  set(n, x, y, z) { this.bones[RIG.B[n]].quaternion.setFromEuler(eul.set(x, y, z, 'YZX')); }
  pose(dt) {
    this.t += dt * this.rate; this.pt += dt;
    if (this.fade < 1 && this.prev) { this.fade = Math.min(1, this.fade + dt / 0.3); this.sample(this.prev, this.pt, 1); this.sample(this.clip, this.t, this.fade); }
    else this.sample(this.clip, this.t, 1);
    this.look = damp(this.look, this.lookT, 4, dt);
    if (Math.abs(this.look) > 0.01) { this.rot('neck', 0, this.look * 0.4, 0); this.rot('head', 0, this.look * 0.6, 0); }
    this.over?.(this);
  }
}

// Procedural overrides.
export const POSES = {
  pedal: (ph) => p => { // seated on the sky-bike
    p.bones[0].position.set(0, 0.1, 0); p.set('hips', -0.5, 0, 0); p.set('spine', 0.15, 0, 0); p.set('chest', 0.1, 0, 0); p.set('chest2', 0.1, 0, 0); p.set('neck', 0.1, 0, 0); p.set('head', 0.05, 0, 0);
    for (const [s, o, k] of [['L', 0, 1], ['R', Math.PI, -1]]) {
      const a = ph.v + o; p.set('th' + s, -1.2 + 0.35 * Math.sin(a), 0, 0); p.set('sh' + s, 0.9 + 0.5 * Math.cos(a), 0, 0); p.set('ft' + s, 0, 0, 0);
      p.set('clav' + s, 0, 0, 0); p.set('ua' + s, 0, -k * 0.7, -k * 1.1); p.set('fa' + s, 0, -k * 0.6, 0);
    }
  },
  dive: p => { // arms overhead, legs together
    for (const [s, k] of [['L', 1], ['R', -1]]) { p.set('ua' + s, 0, 0, k * 1.35); p.set('fa' + s, 0, 0, 0); p.set('th' + s, 0, 0, 0); p.set('sh' + s, 0, 0, 0); }
  },
  rail: (lean) => p => { // astride the handrail, leaning back
    const t = p.t + p.phase * 20, sp = lean.sp ?? 0.5, sw = Math.sin(t * 2.3) * 0.08 * sp, jit = Math.sin(t * 31) * 0.012 * sp;
    p.bones[0].position.set(0, Math.abs(Math.sin(t * 9)) * 0.015 * sp, 0); p.set('hips', -0.1 - lean.v * 0.35 + Math.sin(t * 1.7) * 0.06 * sp + jit, 0, sw); p.set('spine', 0.15, 0, -sw * 0.5); p.set('chest', 0.12, Math.sin(t * 1.3) * 0.08, 0); p.set('chest2', 0.1, 0, 0); p.set('neck', 0.1, Math.sin(t * 0.9) * 0.15, 0); p.set('head', 0.1 + lean.v * 0.2 + jit, Math.sin(t * 0.9) * 0.25, 0);
    for (const [s, k] of [['L', 1], ['R', -1]]) {
      const w = Math.sin(t * 3.4 + k) * sp;
      p.set('th' + s, -1.0 + w * 0.12, 0, k * (0.22 + 0.05 * w)); p.set('sh' + s, 1.0 - w * 0.2, 0, 0); p.set('ft' + s, 0.2, 0, 0);
      p.set('clav' + s, 0, 0, 0); p.set('ua' + s, 0, -k * 0.9, -k * (1.15 + 0.06 * w)); p.set('fa' + s, 0, -k * 0.7, 0);
    }
  },
  flail: p => { // tumbling off the cliff, limbs searching for balance
    const t = p.t; p.rot('spine', 0.1 * Math.sin(t * 5), 0.15 * Math.sin(t * 3.7), 0); p.rot('head', 0.3, 0.3 * Math.sin(t * 2.9), 0);
    for (const [s, k] of [['L', 1], ['R', -1]]) {
      const a = t * 8 + k * 1.6, b = t * 6.5 + k * 1.2;
      p.set('clav' + s, 0, 0, 0); p.set('ua' + s, 0, -k * (0.3 + 0.4 * Math.sin(a)), k * (0.25 + 0.4 * Math.cos(a))); p.set('fa' + s, 0, -k * (0.5 + 0.35 * Math.sin(a + 1)), 0);
      p.set('th' + s, -0.5 - 0.45 * Math.sin(b), 0, k * 0.2); p.set('sh' + s, 0.8 + 0.5 * Math.cos(b), 0, 0); p.set('ft' + s, 0.3, 0, 0);
    }
  },
  seated: (ph, k = 1) => p => { // a passenger looking about and riding the swell
    const t = p.t + ph * 37;
    p.lookT = (Math.sin(t * 0.45) * 0.7 + Math.sin(t * 1.1 + 2) * 0.25) * k;
    p.rot('spine', 0.04 * Math.sin(t * 1.3), 0.1 * Math.sin(t * 0.45) * k, 0.04 * Math.sin(t * 1.1 + 1));
    p.rot('chest', 0.02 * Math.sin(t * 1.9), 0, 0); p.rot('head', -0.08 + 0.1 * Math.sin(t * 0.7), 0, 0);
  },
  hold: p => { // arms up, gripping the shirt, legs working against the rush of air
    const t = p.t; p.rot('spine', -0.06 + 0.04 * Math.sin(t * 2.3), 0.08 * Math.sin(t * 1.7), 0); p.rot('head', 0.25, 0.3 * Math.sin(t * 0.9), 0);
    for (const [s, k] of [['L', 1], ['R', -1]]) {
      const w = Math.sin(t * 3.1 + k * 1.4), w2 = Math.sin(t * 4.3 + k);
      p.set('clav' + s, 0, 0, 0); p.set('ua' + s, 0, -k * 0.15, k * (1.25 + 0.04 * w2)); p.set('fa' + s, 0, 0, k * 0.3);
      p.set('th' + s, -0.25 - 0.2 * w, 0, k * (0.12 + 0.05 * w2)); p.set('sh' + s, 0.45 + 0.25 * w, 0, 0); p.set('ft' + s, 0.4, 0, 0);
    }
  },
  spear: p => { // rigid, hands over mouth and nose
    for (const [s, k] of [['L', 1], ['R', -1]]) { p.set('clav' + s, 0, 0, 0); p.set('ua' + s, 0, -k * 1.2, -k * 0.75); p.set('fa' + s, 0, -k * 0.4, k * 1.9); p.set('th' + s, 0, 0, 0); p.set('sh' + s, 0, 0, 0); p.set('ft' + s, 0.5, 0, 0); }
  },
  wave: (t) => p => { p.set('uaR', 0, 0, -1.0 + 0.1 * Math.sin(t.v * 8)); p.set('faR', 0, 0, -0.5 + 0.3 * Math.sin(t.v * 8)); },
  climb: (ph) => p => { // hand over hand on a ladder
    const s = Math.sin(ph);
    for (const [k, n, o] of [[1, 'L', 1], [-1, 'R', -1]]) {
      p.set('clav' + n, 0, 0, 0); p.set('ua' + n, 0, -k * 0.5, k * (0.5 + 0.35 * s * o)); p.set('fa' + n, 0, -k * 0.9, 0);
      p.set('th' + n, -0.5 - 0.35 * s * o, 0, k * 0.1); p.set('sh' + n, 0.9 + 0.4 * s * o, 0, 0);
    }
  },
  hands: p => { for (const [s, k] of [['L', 1], ['R', -1]]) { p.set('ua' + s, 0, -k * 0.9, -k * 0.5); p.set('fa' + s, 0, -k * 0.3, k * 1.2); } },
};

// Everyone has their own figure in assets/cast (built by tests/rendezvous-with-rama/art/roster.py).
// Crew also have field coveralls and an accent colour for their pressure suit.
export const CAST = {
  norton: 0xd8641e, mercer: 0x3f8f4f, calvert: 0x2f7fd0, myron: 0xc9a020, ernst: 0xc03030, rodrigo: 0x8a8f98,
  rousseau: 0x9050b0, jimmy: 0xe04040, barnes: 0x20a0a0, mcandrews: 0x7a8a9a, kirchoff: 0x4060c0, crew: 0x808890,
  ...Object.fromEntries(['bose', 'davidson', 'price', 'perera', 'solomons', 'taylor', 'sands', 'mackay', 'hermian', 'delegate1', 'delegate2', 'delegate3'].map(k => [k, 0])),
};
export const NAMES = { Norton: 'norton', Mercer: 'mercer', Calvert: 'calvert', Myron: 'myron', Ernst: 'ernst', Rodrigo: 'rodrigo', Rousseau: 'rousseau', Jimmy: 'jimmy', Barnes: 'barnes', McAndrews: 'mcandrews', Kirchoff: 'kirchoff', Sergeant: 'crew',
  Bose: 'bose', Davidson: 'davidson', Price: 'price', Perera: 'perera', Solomons: 'solomons', Taylor: 'taylor', Sands: 'sands', Mackay: 'mackay', Hermian: 'hermian' };

// outfit: 'civil' | 'field' | 'eva'
export async function person(id, outfit = 'civil') {
  if (!Object.hasOwn(CAST, id)) id = 'crew';
  const c = CAST[id];
  if (outfit === 'eva') return new Person(await loadBody('suit'), { dye: c || 0xd8641e });
  if (outfit === 'field' && c) return new Person(await loadBody(id + '_f'), { worn: 0.8 });
  return new Person(await loadBody(id), { ghost: id === 'sands' });
}
