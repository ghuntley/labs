// Things people carry and wear. Every prop in view is transformed on the CPU into one shared mesh,
// so all of them cost a single draw.
import * as THREE from '../vendor/three.module.min.js';
import { B } from './rig.js';
import { ROW_W } from './shaders.js';
import { shape } from './shapes.js';
import { TUNE } from './tuning.js';

// at: how it is carried. alts: other shapes dealt in its place. swing: how freely it swings. load: how still it holds the arm.
export const PROPS = {
  briefcase: { at: 'hand', cols: ['#2a1e18', '#1c1c1e', '#4a2e1c', '#3a261a', '#5a3a26', '#24201e'], alts: ['briefcase', 'briefcase', 'satchel'], swing: 0.6, load: 0.8 },
  handbag: { at: 'hand', sex: 'f', cols: ['#1e1a1a', '#4a2e1e', '#6a4a34', '#2e2e36', '#7a6650', '#4a2226'], alts: ['handbag', 'handbag', 'hobo'], swing: 1, load: 0.65, crook: 0.4 },
  shopping: { at: 'hand', cols: ['#b4b4ac', '#98a4a4', '#a89878', '#4a6288', '#b09a58', '#a0544c', '#7a8a70'], alts: ['shopping', 'shopping2', 'shopping3', 'shopping2', 'shopping3', 'paperbag', 'basket'], swing: 1.2, load: 0.65, out: 0.02 },
  tote: { at: 'hand', cols: ['#b0a488', '#3e4650', '#6e5c4a', '#4e604c', '#8a4a3a'], alts: ['tote', 'tote2'], swing: 1.1, load: 0.6 },
  newspaper: { at: 'hand', cols: ['#ffffff'], alts: ['newspaper', 'roll'], swing: 0.3, load: 0.4 },
  folder: { at: 'grip', cols: ['#b09a68', '#3a4a68', '#b09a68', '#7a3a30', '#c8c0a8'] },
  parcel: { at: 'both', cols: ['#ffffff'] },
  phone: { at: 'grip', cols: ['#ffffff'] },
  cup: { at: 'grip', cols: ['#ffffff'] },
  glass: { at: 'grip', cols: ['#ffffff'] },
  umbrella: { at: 'up', cols: ['#18191c', '#18191c', '#222c44', '#303034', '#4a2222', '#24382e'] },
  backpack: { at: 'back', cols: ['#2a3038', '#4a3a36', '#34463a', '#5a4c3c', '#222224', '#3a4a66'] },
  shoulder: { at: 'hip', cols: ['#3a2a1e', '#1e1e1e', '#5a4630', '#44443c'] },
  cap: { at: 'head', cols: ['#2e3648', '#6a3028', '#444444', '#7a6c50', '#3a4a3a'], alts: ['cap', 'cap', 'beanie'] },
  hat: { at: 'head', cols: ['#34343a', '#5a4e42', '#26262a'] },
  shades: { at: 'eyes', cols: ['#ffffff'] },
};
const KRAFT = [0.36, 0.22, 0.11];
const BOTH = { market: ['crate', 'grocer', 'bouquet', 'crate', 'grocer'], city: ['parcel', 'bouquet', 'grocer'] };

const NL = 9;
function surfaces(img) {
  const S = img ? img.width / 4 : 4, d = new Uint8Array(S * S * 4 * NL).fill(128);
  if (img) {
    const c = typeof document !== 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(img.width, img.height);
    c.width = img.width; c.height = img.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const src = g.getImageData(0, 0, c.width, c.height).data, rows = Math.min(NL - 1, img.height / S);
    for (let l = 0; l < rows; l++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const o = ((l * S + y) * S + x) * 4, i = ((l * S + y) * S * 4 + x) * 4;
      for (let k = 0; k < 4; k++) d[o + k] = src[i + k * S * 4];
    }
  }
  const t = new THREE.DataArrayTexture(d, S, S, NL);
  t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export class PropLayer {
  constructor(R, tier, lib) {
    this.R = R; this.tier = tier; this.max = tier.props ? [0, 12, 30, 80, 140][tier.detail] : 0;
    if (tier.name === 'handheld') this.max = 16;
    this.nearM = tier.detail >= 3 && tier.name !== 'handheld' ? 9 : 4;
    this.U = { tSurf: { value: surfaces(null) } };
    if (this.max && lib) lib.track(lib.image('assets/crowd/props.webp').then(im => { if (im && !this.gone) { this.U.tSurf.value.dispose(); this.U.tSurf.value = surfaces(im); } }).catch(e => console.warn('crowd: props', e)));
    const m = this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });
    m.name = 'crowd-props'; m.userData.finish = false; m.userData.character = true;
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSurf; varying vec4 vSurf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vSurf; uniform highp sampler2DArray tSurf;')
        .replace('#include <color_fragment>', `#include <color_fragment>
vec4 pS = texture(tSurf, vSurf.xyz);
float pM = step(1.5, vSurf.w);
diffuseColor.rgb *= clamp(pS.r * 2.0, 0.2, 1.8);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vSurf.w - 2.0 * pM + (pS.a - 0.5) * 0.6, 0.06, 1.0);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = pM;')
        .replace('#include <normal_fragment_maps>', `{
  vec3 P = -vViewPosition, q0 = dFdx(P), q1 = dFdy(P); vec2 uv = vec2(vSurf.x, -vSurf.y), s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 a = cross(q1, normal), b = cross(normal, q0), T = a * s0.x + b * s1.x, Bt = a * s0.y + b * s1.y;
  float d = max(dot(T, T), dot(Bt, Bt)); float k = d == 0.0 ? 0.0 : inversesqrt(d);
  vec2 n = (pS.gb - 0.502) * 1.25;
  normal = normalize(normal + (T * n.x + Bt * n.y) * k);
}`);
    };
    m.customProgramCacheKey = () => 'crowd-props';
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), m); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.receiveShadow = true; this.mesh.name = 'crowd-props';
    Object.assign(this.mesh.userData, { noGI: true, noAO: true, character: true, keepGpu: true, contact: false, velocity: false });
    this.alloc(8192, 32768);
  }
  alloc(nv, ni) {
    const g = new THREE.BufferGeometry(), old = this.g;
    const mk = (n, k, name) => { const a = new THREE.BufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage); if (old) a.array.set(old.attributes[name].array); g.setAttribute(name, a); return a; };
    this.P = mk(nv, 3, 'position'); this.N = mk(nv, 3, 'normal'); this.C = mk(nv, 3, 'color'); this.Sf = mk(nv, 4, 'aSurf');
    this.I = new THREE.BufferAttribute(new Uint32Array(ni), 1).setUsage(THREE.DynamicDrawUsage); if (old) this.I.array.set(old.index.array); g.setIndex(this.I);
    this.nv = nv; this.ni = ni; this.g = g; this.mesh.geometry = g; old?.dispose();
  }
  begin(cr) { this.cr = cr; if (!this.mesh.parent) cr.root.add(this.mesh); this.v = 0; this.i = 0; this.count = 0; }

  // transform of a rest-space point by bone b of the current row
  pt(b, x, y, z, o) { const D = this.D, k = this.at + b * 12; o[0] = D[k] * x + D[k + 1] * y + D[k + 2] * z + D[k + 3]; o[1] = D[k + 4] * x + D[k + 5] * y + D[k + 6] * z + D[k + 7]; o[2] = D[k + 8] * x + D[k + 9] * y + D[k + 10] * z + D[k + 11]; return o; }
  dir(b, x, y, z, o) { const D = this.D, k = this.at + b * 12; o[0] = D[k] * x + D[k + 1] * y + D[k + 2] * z; o[1] = D[k + 4] * x + D[k + 5] * y + D[k + 6] * z; o[2] = D[k + 8] * x + D[k + 9] * y + D[k + 10] * z; const l = Math.hypot(o[0], o[1], o[2]) || 1; o[0] /= l; o[1] /= l; o[2] /= l; return o; }

  emit(id, col, X, Y, Z, O, s = 1, sy = s, sz = s) {
    const S = shape(id, this.far);
    while (this.v + S.n > this.nv || this.i + S.idx.length > this.ni) this.alloc(this.nv * 2, this.ni * 2);
    const P = this.P.array, N = this.N.array, C = this.C.array, I = this.I.array, v0 = this.v;
    const x0 = X[0], x1 = X[1], x2 = X[2], y0 = Y[0], y1 = Y[1], y2 = Y[2], z0 = Z[0], z1 = Z[1], z2 = Z[2], o0 = O[0], o1 = O[1], o2 = O[2];
    for (let i = 0; i < S.n; i++) {
      const a = i * 3, o = (v0 + i) * 3, x = S.pos[a] * s, y = S.pos[a + 1] * sy, z = S.pos[a + 2] * sz, nx = S.nrm[a], ny = S.nrm[a + 1], nz = S.nrm[a + 2];
      P[o] = o0 + x0 * x + y0 * y + z0 * z; P[o + 1] = o1 + x1 * x + y1 * y + z1 * z; P[o + 2] = o2 + x2 * x + y2 * y + z2 * z;
      N[o] = x0 * nx + y0 * ny + z0 * nz; N[o + 1] = x1 * nx + y1 * ny + z1 * nz; N[o + 2] = x2 * nx + y2 * ny + z2 * nz;
      if (S.tint[i]) { C[o] = col[0] * S.col[a]; C[o + 1] = col[1] * S.col[a + 1]; C[o + 2] = col[2] * S.col[a + 2]; }
      else { C[o] = S.col[a]; C[o + 1] = S.col[a + 1]; C[o + 2] = S.col[a + 2]; }
    }
    this.Sf.array.set(S.uv, v0 * 4);
    for (let i = 0; i < S.idx.length; i++) I[this.i + i] = v0 + S.idx[i];
    this.v += S.n; this.i += S.idx.length; this.count++;
  }

  add(p, row, level, fade) {
    if (row < 0 || level > 1 && p.d > this.tier.props * 0.6 || p.d > this.tier.props || this.count >= this.max || (fade > 0 && fade < 0.5)) return;
    const A = p.anim, held = A.held(), own = p.prop;
    if (!held && !own && !p.wear) return;
    this.far = p.zd > this.nearM;
    this.D = this.cr.data; this.at = row * ROW_W * 4;
    const rig = A.rig, meta = p.body.meta;
    if (p.wear) for (const w of p.wear) this.worn(p, w, rig, meta);
    let id = null, hand = 'R';
    if (held === 'umbrella') { id = 'umbrella'; hand = 'L'; }
    else if (held === 'phone') id = 'phone';
    else if (held === 'cup') id = p.kind === 'club' ? (p.k < 0.5 ? 'bottle' : 'glass') : p.kind === 'restaurant' ? 'glass' : 'cup';
    else if (held === 'folder') id = 'folder';
    if (id) this.inHand(p, id, hand, own?.id === id ? own.col : p.propCol || WHITE, rig);
    if (!own || own.id === id) return;
    const at = PROPS[own.id].at, look = own.look || own.id, col = look === 'paperbag' ? KRAFT : own.col;
    const on = A.ocur && A.ow > 0.5 ? A.ocur : null;
    if (A.cur?.g === 'cower' || A.cur?.g === 'crouch') { if (look !== 'bouquet') this.ground(p, look, col); return; }
    if (at === 'both') {
      if (on === 'cradle') this.between(p, look, col, rig);
      else if (on === 'crook') { this.grip(rig, 'R', _o); const fx = Math.sin(p.wyaw), fz = Math.cos(p.wyaw); _x[0] = fz; _x[1] = 0; _x[2] = -fx; _z[0] = fx; _z[1] = 0; _z[2] = fz; _o[1] -= 0.06; this.emit(look, col, _x, UP, _z, _o, 1.2); }
      return;
    }
    if (own.hold === 'clutch') { if (on === 'clutch') this.clutched(p, look, col, rig); return; }
    if (at !== 'hand') return;
    if (on === 'crook') { this.crooked(p, look, col, rig); return; }
    // the free hand takes the bag when the right one is busy
    let h = own.hand || 'R';
    if (id && h === hand) h = h === 'R' ? 'L' : 'R';
    const up = A.cur?.up; if (up && up.includes(h)) { if (up.length > 1) return; h = h === 'R' ? 'L' : 'R'; }

    this.inHand(p, look, h, col, rig, own);
  }
  grip(rig, hand, o) {
    const b = hand === 'L' ? B.handL : B.handR, [f, , n] = rig.hand[hand], J = rig.J;
    return this.pt(b, J[b * 3] + f[0] * 0.085 + n[0] * 0.03, J[b * 3 + 1] + f[1] * 0.085 + n[1] * 0.03, J[b * 3 + 2] + f[2] * 0.085 + n[2] * 0.03, o);
  }
  // set down beside someone crouching
  ground(p, id, col) {
    const fx = Math.sin(p.wyaw), fz = Math.cos(p.wyaw), S = shape(id, this.far);
    if (S.low === undefined) { S.low = 0; for (let i = 1; i < S.pos.length; i += 3) S.low = Math.min(S.low, S.pos[i]); }
    _x[0] = fz; _x[1] = 0; _x[2] = -fx; _z[0] = fx; _z[1] = 0; _z[2] = fz;
    _o[0] = p.wx - fz * 0.45; _o[1] = p.wy - S.low; _o[2] = p.wz + fx * 0.45;
    this.emit(id, col, _x, UP, _z, _o);
  }
  between(p, id, col, rig) {
    const l = this.grip(rig, 'L', _a), r = this.grip(rig, 'R', _b);
    for (let c = 0; c < 3; c++) { _o[c] = (l[c] + r[c]) / 2; _x[c] = l[c] - r[c]; }
    _x[1] = 0; nrmz(_x); _y[0] = 0; _y[1] = 1; _y[2] = 0; cross(_x, _y, _z);
    this.emit(id, col, _x, _y, _z, _o);
  }
  clutched(p, id, col, rig) {
    // flat against the chest, under the right hand
    this.grip(rig, 'R', _o);
    this.dir(B.upperChest, 0, 0, 1, _x); this.dir(B.upperChest, 0.35, 1, 0, _y); cross(_x, _y, _z); nrmz(_z); cross(_z, _x, _y);
    for (let c = 0; c < 3; c++) _o[c] += _y[c] * 0.08 - _x[c] * 0.025;
    this.emit(id, col, _x, _y, _z, _o);
  }
  crooked(p, id, col, rig) {
    const J = rig.J, e = B.foreArmR * 3, w = B.handR * 3;
    this.pt(B.foreArmR, J[e] * 0.4 + J[w] * 0.6, J[e + 1] * 0.4 + J[w + 1] * 0.6, J[e + 2] * 0.4 + J[w + 2] * 0.6, _o);
    this.dir(B.foreArmR, J[w] - J[e], J[w + 1] - J[e + 1], J[w + 2] - J[e + 2], _x);
    _x[1] = 0; nrmz(_x); _o[1] += 0.02;
    this.hang(p, _x[0], _x[2], 0.7);
    // hang() leaves +Z along the given direction; the handle should cross the forearm
    this.emit(id, col, _z, _y, _x, _o, 0.9);
  }
  /** Set _x, _y, _z for something hanging plumb along (zx, zz), swung by the motion of the hand. */
  hang(p, zx, zz, k) {
    const S = p.sway ||= { x: 0, z: 0, vx: 0, vz: 0, px: _o[0], pz: _o[2], t: p.anim.clock, mx: 0, mz: 0 };
    const t = p.anim.clock, dt = t - S.t;
    if (dt > 0.25 || dt < 0 || Math.hypot(_o[0] - S.px, _o[2] - S.pz) > 1) { S.x = S.z = S.vx = S.vz = S.mx = S.mz = 0; S.px = _o[0]; S.pz = _o[2]; S.t = t; }
    else if (dt > 1e-4) {
      const mx = (_o[0] - S.px) / dt, mz = (_o[2] - S.pz) / dt, e = Math.min(1, dt * 12);
      const ax = (mx - S.mx) * e, az = (mz - S.mz) * e; S.mx += ax; S.mz += az;
      // a damped pendulum driven by changes in the hand's velocity
      const w = TUNE.swingHz * 6.283, g = TUNE.swingGain * k * w;
      S.vx -= ax * g; S.vz -= az * g;
      S.vx += (-w * w * S.x - 2 * TUNE.swingDamp * w * S.vx) * dt; S.vz += (-w * w * S.z - 2 * TUNE.swingDamp * w * S.vz) * dt;
      S.x = Math.max(-0.3, Math.min(0.3, S.x + S.vx * dt)); S.z = Math.max(-0.3, Math.min(0.3, S.z + S.vz * dt));
      S.px = _o[0]; S.pz = _o[2]; S.t = t;
    }
    // mostly fore and aft; the leg stops it swinging inward
    const f = S.x * zx + S.z * zz, s = (S.x * zz - S.z * zx) * 0.4;
    _y[0] = -(zx * f + zz * s); _y[1] = 1; _y[2] = -(zz * f - zx * s); nrmz(_y);
    _z[0] = zx; _z[1] = 0; _z[2] = zz; cross(_y, _z, _x); nrmz(_x); cross(_x, _y, _z);
  }
  inHand(p, id, hand, col, rig, hang) {
    const b = hand === 'L' ? B.handL : B.handR, [f, a, n] = rig.hand[hand];
    const O = this.grip(rig, hand, _o), F = this.dir(b, f[0], f[1], f[2], _a), A = this.dir(b, a[0], a[1], a[2], _b), N = this.dir(b, n[0], n[1], n[2], _c);
    const at = hang ? 'hand' : PROPS[id]?.at || 'grip';
    if (at === 'hand') {
      // hangs plumb, turned with the knuckles
      let zx = A[0], zz = A[2]; const l = Math.hypot(zx, zz);
      const fx = Math.sin(p.wyaw), fz = Math.cos(p.wyaw);
      if (l < 0.3) { zx = fx; zz = fz; } else { zx /= l; zz /= l; if (zx * fx + zz * fz < 0) { zx = -zx; zz = -zz; } zx = zx * 0.5 + fx * 0.5; zz = zz * 0.5 + fz * 0.5; const m = Math.hypot(zx, zz) || 1; zx /= m; zz /= m; }
      this.hang(p, zx, zz, PROPS[hang.id]?.swing ?? 1);
      // +X of the model faces away from the body
      if (hand === 'R') { for (let c = 0; c < 3; c++) { _x[c] = -_x[c]; _z[c] = -_z[c]; } }
      const out = PROPS[hang.id]?.out || 0; for (let c = 0; c < 3; c++) O[c] += _x[c] * out;
      this.emit(id, col, _x, _y, _z, O);
    } else if (at === 'up') {
      // lean the canopy back over the head
      const J = rig.J; this.pt(B.head, J[15], J[16] + 0.1, J[17], _h);
      let yx = (_h[0] - O[0]) * 0.9, yy = 1, yz = (_h[2] - O[2]) * 0.9; const l = Math.hypot(yx, yy, yz); _y[0] = yx / l; _y[1] = yy / l; _y[2] = yz / l;
      basis(_y, [Math.sin(p.wyaw), 0, Math.cos(p.wyaw)]);
      this.emit(id, col, _x, _y, _z, O);
    } else if (id === 'phone') {
      // lies in the palm, long axis from the heel of the hand toward the index finger
      for (let c = 0; c < 3; c++) _y[c] = F[c] * 0.75 + A[c] * 0.65;
      nrmz(_y); basis(_y, N);
      this.emit(id, col, _x, _y, _z, O);
    } else if (id === 'folder') {
      for (let c = 0; c < 3; c++) { _z[c] = F[c]; _y[c] = A[c]; O[c] += F[c] * 0.06; }
      cross(_y, _z, _x); nrmz(_x); cross(_z, _x, _y);
      this.emit(id, col, _x, _y, _z, O);
    } else {
      // cups stay mostly upright
      for (let c = 0; c < 3; c++) { _y[c] = A[c] * 0.5 + (c === 1 ? 0.5 : 0); O[c] += N[c] * 0.02; }
      nrmz(_y); basis(_y, F);
      this.emit(id, col, _x, _y, _z, O);
    }
  }
  worn(p, w, rig, m) {
    const at = PROPS[w.id].at, J = rig.J, g = p.girth || 1;
    let b, x, y, z, s = p.s, sy = s, sz = s;
    if (at === 'back') { b = B.upperChest; x = 0; y = J[10] - 0.06; z = m.chest[1] + 0.01; sz = s * Math.max(0.8, (m.chest[2] - m.chest[1]) / 0.25) * g; }
    else if (at === 'hip') { b = B.chest; x = m.hip[0] - 0.01; z = (m.chest[1] + m.chest[2]) / 2; y = J[22] + 0.06 - 0.54; sz = s * Math.max(0.8, (m.chest[2] - m.chest[1]) / 0.22) * g; }
    else if (at === 'head') { m = p.hd?.meta || m; b = B.head; x = 0; y = rig.eye[1] + 0.045; z = (m.skull[2] + m.skull[3]) / 2; s = p.s * Math.min(1.25, Math.max(0.9, m.skull[0] / 0.085)); sy = s; sz = p.s * Math.min(1.3, Math.max(0.9, (m.skull[3] - m.skull[2]) / 0.21)); }
    else { b = B.head; [x, y, z] = rig.eye; x = 0; }
    this.pt(b, x, y, z, _o); this.dir(b, 1, 0, 0, _x); this.dir(b, 0, 1, 0, _y); this.dir(b, 0, 0, 1, _z);
    this.emit(w.look || w.id, w.col, _x, _y, _z, _o, s * p.w, sy, sz * p.w);
  }
  end() {
    this.mesh.visible = this.i > 0; if (!this.i) return;
    for (const a of [this.P, this.N, this.C, this.Sf]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.v * a.itemSize); a.needsUpdate = true; }
    this.I.clearUpdateRanges(); this.I.addUpdateRange(0, this.i); this.I.needsUpdate = true;
    this.g.setDrawRange(0, this.i); this.cr.stats.tris += this.i / 3;
  }
  clear() { this.mesh.visible = false; }
  dispose() { this.gone = true; this.U.tSurf.value.dispose(); this.g.dispose(); this.mat.dispose(); this.mesh.removeFromParent(); }
}

/** Choose the look and manner of carrying for one item. */
export function outfitProp(id, r, kind) {
  const P = PROPS[id];
  if (id === 'parcel') { const look = r.pick(BOTH[kind] || ['parcel']); return { look, hold: look === 'bouquet' ? 'crook' : 'cradle' }; }
  let look = P.alts ? r.pick(P.alts) : id;
  if (id === 'shopping' && kind !== 'market' && (look === 'basket' || look === 'shopping2')) look = 'paperbag';
  return { look, hold: P.crook && r() < P.crook ? 'crook' : null };
}
const WHITE = [0.05, 0.05, 0.06], UP = [0, 1, 0];
const _o = [0, 0, 0], _a = [0, 0, 0], _b = [0, 0, 0], _c = [0, 0, 0], _x = [0, 0, 0], _y = [0, 0, 0], _z = [0, 0, 0], _h = [0, 0, 0];
function nrmz(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return v; }
function cross(a, b, o) { const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0]; o[0] = x; o[1] = y; o[2] = z; return o; }
function basis(Y, hint) { cross(Y, hint, _x); if (Math.hypot(_x[0], _x[1], _x[2]) < 1e-3) cross(Y, [1, 0, 0], _x); nrmz(_x); cross(_x, Y, _z); }
