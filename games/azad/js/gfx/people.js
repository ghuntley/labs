// Skinned cast assembled from the MakeHuman-based kit in assets/people.bin (adapted from the Player of Games pipeline).
import * as THREE from './three.js';
import { pack, tex } from './assets.js';
import { patch } from './models.js';
import { shade, light as lit } from './shade.js';
import { T as TUNE } from '../tuning.js';

let KIT = null, ANIM = null, HAIR = null, FABRIC = null;
const skins = {};
export const light = { uRim: { value: new THREE.Color(0.3, 0.35, 0.45) }, uFill: { value: new THREE.Color(0.05, 0.05, 0.05) } };

export async function loadPeople() {
  if (KIT) return;
  [KIT, ANIM, HAIR, FABRIC] = await Promise.all([pack('people.bin'), pack('anims.bin'), tex('hair.webp', { flip: false, repeat: false }), tex('fabric.webp', { srgb: false })]);
  KIT.bi = Object.fromEntries(KIT.bones.map((b, i) => [b, i]));
  ANIM.ti = ANIM.tracks.map(b => KIT.bi[b]);
}
export const loadSkin = n => skins[n] ? Promise.resolve(skins[n]) : tex(`skin_${n}.webp`, { flip: false, repeat: false }).then(t => (skins[n] = t));

const geoCache = new Map();
const KINDS = ['skin', 'cloth', 'hair', 'eye'];

function partPos(name, f) {
  const m = KIT.parts[name], v = KIT.v, S = 1 / 6000, base = v[`${name}.p.${m.frames[0]}`], d = f === m.frames[0] ? null : v[`${name}.p.${f}`];
  const out = new Float32Array(base.length);
  for (let i = 0; i < base.length; i++) out[i] = (base[i] + (d ? d[i] : 0)) * S;
  return out;
}

function assemble(frame, list, morph) {
  const key = frame + list.join() + morph;
  if (geoCache.has(key)) return geoCache.get(key);
  const parts = list.filter(n => KIT.parts[n]?.frames.includes(frame)).sort((a, b) => KINDS.indexOf(KIT.parts[a].kind) - KINDS.indexOf(KIT.parts[b].kind));
  let nv = 0, ni = 0;
  for (const n of parts) { nv += KIT.parts[n].nv; ni += KIT.v[n + '.i'].length; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), UV = new Float32Array(nv * 2), J = new Uint16Array(nv * 4), W = new Float32Array(nv * 4), X = new Float32Array(nv * 2);
  const I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  const E = morph ? KIT.expr.map(() => new Float32Array(nv * 3)) : null;
  const g = new THREE.BufferGeometry();
  let vo = 0, io = 0, gk = -1, gs = 0;
  for (const n of parts) {
    const m = KIT.parts[n], v = KIT.v, k = KINDS.indexOf(m.kind), cnt = m.nv;
    if (k !== gk) { if (gk >= 0) g.addGroup(gs, io - gs, gk); gk = k; gs = io; }
    const p = partPos(n, frame), idx = v[n + '.i'], uv = v[n + '.uv'], j = v[n + '.j'], w = v[n + '.w'], ao = v[n + '.ao'], z = v[n + '.z'];
    P.set(p, vo * 3);
    const us = m.kind === 'cloth' ? 1 / 2000 : 1 / 65535;
    for (let i = 0; i < cnt * 2; i++) UV[vo * 2 + i] = uv[i] * us;
    for (let i = 0; i < cnt * 4; i++) { J[vo * 4 + i] = j[i]; W[vo * 4 + i] = w[i] / 255; }
    for (let i = 0; i < cnt; i++) { X[(vo + i) * 2] = ao[i] / 255; X[(vo + i) * 2 + 1] = z ? z[i] : 0; }
    for (let i = 0; i < idx.length; i++) I[io + i] = idx[i] + vo;
    const nr = v[`${n}.n.${frame}`];
    if (nr) for (let i = 0; i < cnt * 3; i++) N[vo * 3 + i] = nr[i] / 127;
    else {
      const tmp = new Float32Array(cnt * 3);
      for (let i = 0; i < idx.length; i += 3) {
        const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
        const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
        const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
        for (const o of [a, b, c]) { tmp[o] += fx; tmp[o + 1] += fy; tmp[o + 2] += fz; }
      }
      // weld normals across uv seams
      const weld = new Map();
      for (let i = 0; i < cnt; i++) {
        const h = `${Math.round(p[i * 3] * 4000)},${Math.round(p[i * 3 + 1] * 4000)},${Math.round(p[i * 3 + 2] * 4000)}`;
        let a = weld.get(h); if (!a) weld.set(h, a = [0, 0, 0]);
        a[0] += tmp[i * 3]; a[1] += tmp[i * 3 + 1]; a[2] += tmp[i * 3 + 2]; weld.set(i, a);
      }
      for (let i = 0; i < cnt; i++) {
        const a = weld.get(i), l = Math.hypot(a[0], a[1], a[2]);
        if (l > 1e-12) { N[(vo + i) * 3] = a[0] / l; N[(vo + i) * 3 + 1] = a[1] / l; N[(vo + i) * 3 + 2] = a[2] / l; } else N[(vo + i) * 3 + 1] = 1;
      }
    }
    const em = v[n + '.em'];
    if (E && em) KIT.expr.forEach((e, ei) => { const d = v[`${n}.e.${e}`]; for (let i = 0; i < em.length; i++) for (let c = 0; c < 3; c++) E[ei][(vo + em[i]) * 3 + c] = d[i * 3 + c] * 0.00025; });
    vo += cnt; io += idx.length;
  }
  if (gk >= 0) g.addGroup(gs, io - gs, gk);
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(J, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); g.setAttribute('aX', new THREE.BufferAttribute(X, 2));
  g.setIndex(new THREE.BufferAttribute(I, 1));
  if (E) { g.morphAttributes.position = E.map(e => new THREE.BufferAttribute(e, 3)); g.morphTargetsRelative = true; }
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.6);
  geoCache.set(key, g); return g;
}

const VS_PARS = 'attribute vec2 aX; varying vec2 vX; varying vec3 vRest; varying vec3 vRestN;\n';
const VS_MAIN = '\nvX = aX; vRest = position; vRestN = normal;\n';
const FS_PARS = 'varying vec2 vX; varying vec3 vRest; varying vec3 vRestN; uniform vec3 uRim, uFill;\n';
const RIM = `{ vec3 V = normalize(vViewPosition); float fr = 1.0 - saturate(dot(nonPerturbedNormal, V));
  vec3 up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz, key = (viewMatrix * vec4(uSun, 0.)).xyz;
  float side = saturate(.45 + .5 * dot(nonPerturbedNormal, up) + .5 * dot(nonPerturbedNormal, key));
  outgoingLight += uRim * RIMK * pow(fr, 3.0) * side * (0.35 + 0.65 * diffuseColor.rgb) * mix(.4, 1., vX.x) + uFill * diffuseColor.rgb; }\n`;
// Tangent frame from screen derivatives, for detail normal maps laid over the rest pose.
const BUMP = `vec3 tiltBy(vec3 n, vec2 uv, vec2 t){ vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition); vec2 d1 = dFdx(uv), d2 = dFdy(uv);
  vec3 a = cross(dp2, n), b = cross(n, dp1); vec3 T = a * d1.x + b * d2.x, B = a * d1.y + b * d2.y; float s = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
  return normalize(n + (T * t.x + B * t.y) * s); }\n`;

function common(sh, pars, color, extra = '', rim = 1, scatter = false) {
  Object.assign(sh.uniforms, light);
  lit(sh, { scatter: scatter && shade.tier > 0, bounce: 1.2, head: BUMP });
  sh.vertexShader = VS_PARS + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + VS_MAIN);
  sh.fragmentShader = FS_PARS + pars + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + color)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + extra)
    .replace('#include <opaque_fragment>', RIM.replace('RIMK', rim.toFixed(2)) + '#include <opaque_fragment>');
}

function skinMat(t, tint) {
  const P = { map: t, color: tint || 0xffffff, roughness: 0.5 };
  const m = shade.rich ? new THREE.MeshPhysicalMaterial({ ...P, sheen: 0.35, sheenRoughness: 0.6, sheenColor: new THREE.Color(0.9, 0.45, 0.35), specularIntensity: 0.8 }) : new THREE.MeshStandardMaterial(P);
  // roughness and pore relief follow the skin map; baked occlusion dims ambient light
  return patch(m, 'skin', sh => {
    common(sh, 'uniform sampler2D tFab;\n', 'diffuseColor.rgb *= mix(0.7, 1.0, vX.x); float pore = texture2D(tFab, vRest.xy * 9.0 + vRest.z * 3.0).r; float lum = dot(diffuseColor.rgb, vec3(.33)); vec2 puv = vRest.xy * 6. + vRest.z * 2.; azScatter = vec3(1., .38, .22); azThin = .25;',
      'roughnessFactor = clamp(roughnessFactor + (pore - .5) * .25 + (.5 - lum) * .15, .3, .8);', 1, true);
    sh.uniforms.tFab = { value: FABRIC };
    sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix(.5, 1., vX.x); reflectedLight.indirectSpecular *= vX.x;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = tiltBy(normal, puv, (texture(tWear, vec3(puv * .5, 3.)).rb - .5) * .05 + (vec2(pore, texture2D(tFab, puv * 1.3).g) - .5) * .12);`);
  });
}
function clothMat(c) {
  const col = k => new THREE.Color(c[k]);
  const U = { uC: { value: ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'visor', 'hairCol', 'exo'].map(col) }, tFab: { value: FABRIC }, uSheen: { value: c.sheen ?? 0 } };
  const m = shade.rich ? new THREE.MeshPhysicalMaterial({ roughness: 0.8, side: THREE.DoubleSide, sheen: 0.6, sheenRoughness: 0.55, sheenColor: new THREE.Color(c.c1).lerp(new THREE.Color(1, 1, 1), 0.35) }) : new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide });
  return patch(m, 'cloth', sh => {
    Object.assign(sh.uniforms, U);
    common(sh, 'uniform vec3 uC[10]; uniform sampler2D tFab; uniform float uSheen;\n', `
      int zi = int(vX.y + 0.5);
      vec3 bw = pow(abs(normalize(vRestN)), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);
      vec3 fab = texture2D(tFab, vRest.zy * 5.0).rgb * bw.x + texture2D(tFab, vRest.xz * 5.0).rgb * bw.y + texture2D(tFab, vRest.xy * 5.0).rgb * bw.z;
      float wr = texture2D(tFab, vRest.xy * vec2(1.3, 0.8) + vRest.z).g;
      vec3 base = uC[0];
      for (int i = 1; i < 10; i++) if (i == zi) base = uC[i];
      float zr = 0.85, zm = 0.0;
      if (zi == 5) { base = mix(base, uC[4], fab.b * 0.3); zm = fab.b * 0.3; zr = mix(0.7, 0.35, fab.b); }
      else if (zi == 2) { base *= 0.85 + 0.3 * fab.b; zr = 0.55; zm = 0.2; }
      else if (zi == 3) { zr = 0.45; }
      else if (zi == 4) { zr = 0.3; zm = 1.0; }
      else if (zi == 7) { zr = 0.08; zm = 0.9; }
      else if (zi == 8) { zr = 0.6; base *= 0.6 + 0.8 * fab.g; }
      else if (zi == 9) { zr = 0.38; zm = 0.85; }
      else { zr = mix(0.85, 0.4, uSheen); }
      if (zm < 0.8) base *= (0.9 + 0.2 * fab.r) * (0.86 + 0.24 * wr);
      // dust at the hem, shine where cloth and metal have been handled
      vec3 wa = wearA(vRest.xy * 1.7 + vRest.z);
      if (zm < 0.8) { base = mix(base, base * uGrime * 1.3, (1. - smoothstep(0., .45, vRest.y + (wa.r - .5) * .3)) * uAge.x * .6); zr += (wa.g - .5) * .15; }
      else { zr += (wa.g - .5) * .2 + wa.b * .2; base *= .9 + .2 * wa.r; }
      if (zm < 0.5) { azScatter = vec3(.5, .4, .35); azThin = .15; }
      diffuseColor.rgb = base * mix(0.6, 1.0, vX.x);`, 'roughnessFactor = clamp(zr + (fab.r - .5) * .2, .05, 1.);', 0.6, true);
    sh.fragmentShader = sh.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = zm;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_SHEEN\nmaterial.sheenColor *= 1. - zm;\n#endif')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (zm < 0.8) { float hgt = wr * 0.006 + fab.r * 0.0002; vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition);
        vec3 r1 = cross(dp2, normal), r2 = cross(normal, dp1); float det = dot(dp1, r1);
        vec3 grad = sign(det) * (dFdx(hgt) * r1 + dFdy(hgt) * r2); normal = normalize(abs(det) * normal - grad); }
      { vec2 wuv = vRest.xy * 14. + vRest.z * 5.; vec2 weave = vec2(sin(wuv.x * 90.), sin(wuv.y * 90.)) * .08 * (1. - smoothstep(1.5, 5., length(vViewPosition)));
        normal = tiltBy(normal, wuv, weave * (1. - zm)); }`);
  });
}
function hairMat(c) {
  const m = new THREE.MeshStandardMaterial({ map: HAIR, color: new THREE.Color(c).multiplyScalar(1.3), roughness: 0.7, alphaTest: 0.35, side: THREE.DoubleSide });
  return patch(m, 'hair', sh => {
    common(sh, '', '', 'roughnessFactor = clamp(.55 + (diffuseColor.a - .8) * .5, .4, .8);', 0.15);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
  });
}
let eyeMat;
const getEye = () => eyeMat ||= patch(new THREE.MeshPhysicalMaterial({ map: HAIR, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03 }), 'eye');

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _l = new THREE.Vector3();

export class Person {
  /** look: { frame, skin, tint, hair, hairCol, brow, beard, wear:[...], c1..c7, scale, lo } */
  constructor(look, o = {}) {
    this.look = look;
    const lo = !!o.lo;
    const list = [lo ? 'body_lo' : 'body', 'eyes'];
    if (!look.wear?.includes('helmet')) {
      list.push(look.brow === 0 ? '' : look.brow || 'brow');
      if (look.hair) list.push('hair_' + look.hair);
      if (look.beard) list.push(...[].concat(look.beard));
    }
    list.push(...(look.wear || []));
    this.morph = !lo;
    const g = assemble(look.frame, list.filter(Boolean), this.morph);
    const c = { c1: '#555a66', c2: '#2c2a2e', c3: '#a08a5a', c4: '#2a1c14', c5: '#c9a24a', c6: look.c2 || '#5a2030', c7: '#cfc6b4', visor: '#1a2230', hairCol: '#2a1c14', exo: '#5c6066', ...look };
    if (!look.c6) c.c6 = c.c2;
    this.mats = [skinMat(skins[look.skin] || null, look.tint), clothMat(c), hairMat(c.hairCol), getEye()];
    if (!skins[look.skin]) loadSkin(look.skin).then(t => { this.mats[0].map = t; this.mats[0].needsUpdate = true; });
    this.mesh = new THREE.SkinnedMesh(g, this.mats);
    this.mesh.castShadow = !lo || !!o.shadow; this.mesh.receiveShadow = true;
    const J = KIT.v['j.' + look.frame];
    this.bones = KIT.bones.map((n, i) => { const b = new THREE.Bone(); b.name = n; return b; });
    KIT.bones.forEach((n, i) => {
      const p = KIT.parents[i], b = this.bones[i];
      b.position.set(J[i * 3] - (p >= 0 ? J[p * 3] : 0), J[i * 3 + 1] - (p >= 0 ? J[p * 3 + 1] : 0), J[i * 3 + 2] - (p >= 0 ? J[p * 3 + 2] : 0));
      if (p >= 0) this.bones[p].add(b);
    });
    this.hipH = J[1];
    this.mesh.add(this.bones[0]);
    this.mesh.bind(new THREE.Skeleton(this.bones));
    this.root = new THREE.Group(); this.root.add(this.mesh);
    this.height = KIT.frames[look.frame].h * (look.scale || 1);
    this.mesh.scale.setScalar(look.scale || 1);
    this.b = n => this.bones[KIT.bi[n]];
    this.clip = null; this.prev = null; this.t = Math.random() * 3; this.fade = 1; this.speed = 1;
    this.talk = 0; this.talking = false; this.mood = ''; this.moodK = 0; this.blinkT = 1 + Math.random() * 3; this.time = Math.random() * 10;
    this.lookAt = null; this.yaw = 0; this.pitch = 0; this.pose = null; this.stoop = look.stoop || 0;
    this.play(o.clip || 'idle', 0);
    this.update(0);
  }
  play(name, fade = 0.3, restart = false) {
    if (!ANIM.clips[name]) name = 'idle';
    if (this.clip === name && !restart) return;
    if (this.clip && fade > 0) { this.prev = { clip: this.clip, t: this.t }; this.fade = 0; this.fadeDur = fade; } else { this.prev = null; this.fade = 1; }
    this.clip = name; this.t = ANIM.clips[name].loop && !restart ? this.time % 2 : 0;
  }
  get done() { const c = ANIM.clips[this.clip]; return !c.loop && this.t >= (c.frames - 1) / c.fps; }
  sample(name, t, w) {
    const c = ANIM.clips[name], R = ANIM.v.rot, root = ANIM.v.root, nt = ANIM.ti.length;
    let f = t * c.fps;
    f = c.loop ? ((f % c.frames) + c.frames) % c.frames : Math.min(f, c.frames - 1);
    const i0 = Math.floor(f), i1 = c.loop ? (i0 + 1) % c.frames : Math.min(i0 + 1, c.frames - 1), u = f - i0;
    const a = c.start + i0, b = c.start + i1;
    for (let k = 0; k < nt; k++) {
      const oa = (a * nt + k) * 4, ob = (b * nt + k) * 4;
      _q.set(R[oa] / 32767, R[oa + 1] / 32767, R[oa + 2] / 32767, R[oa + 3] / 32767);
      _q2.set(R[ob] / 32767, R[ob + 1] / 32767, R[ob + 2] / 32767, R[ob + 3] / 32767);
      _q.slerp(_q2, u);
      const bone = this.bones[ANIM.ti[k]];
      if (w >= 1) bone.quaternion.copy(_q); else bone.quaternion.slerp(_q, w);
    }
    const h = this.hipH, x = (root[a * 3] + (root[b * 3] - root[a * 3]) * u) * h, y = (root[a * 3 + 1] + (root[b * 3 + 1] - root[a * 3 + 1]) * u) * h, z = (root[a * 3 + 2] + (root[b * 3 + 2] - root[a * 3 + 2]) * u) * h;
    const hp = this.bones[0].position;
    hp.set(hp.x + (x - hp.x) * w, hp.y + (y - hp.y) * w, hp.z + (z - hp.z) * w);
  }
  bend(n, x, y, z) { this.b(n).quaternion.multiply(_q.setFromEuler(_e.set(x, y, z))); }
  update(dt) {
    this.time += dt; this.t += dt * this.speed;
    if (this.prev) {
      this.prev.t += dt; this.fade = Math.min(1, this.fade + dt / this.fadeDur);
      this.sample(this.prev.clip, this.prev.t, 1); this.sample(this.clip, this.t, this.fade * this.fade * (3 - 2 * this.fade));
      if (this.fade >= 1) this.prev = null;
    } else this.sample(this.clip, this.t, 1);
    const br = Math.sin(this.time * 1.6) * 0.012;
    this.bend('chest', br + this.stoop * 0.5, 0, 0); this.bend('upperChest', this.stoop * 0.5, 0, 0);
    if (this.stoop) this.bend('neck', -this.stoop * 0.6, 0, 0);
    if (this.pose) this.pose(this, dt);
    // head tracking
    let ty = 0, tp = 0;
    if (this.lookAt) {
      const host = this.root.parent || this.root; host.updateWorldMatrix(true, false); _l.copy(this.lookAt); host.worldToLocal(_l);
      const a = Math.atan2(_l.x, _l.z), dy = _l.y - this.height * 0.92;
      if (Math.abs(a) < 2.2) { ty = Math.max(-1.1, Math.min(1.1, a)); tp = Math.max(-0.5, Math.min(0.5, -Math.atan2(dy, Math.hypot(_l.x, _l.z)))); }
    }
    const k = 1 - Math.exp(-6 * dt);
    this.yaw += (ty - this.yaw) * k; this.pitch += (tp - this.pitch) * k;
    const nod = this.talk * (this.level != null ? 0.02 + (this.jaw || 0) * 0.05 : 0.05) * Math.sin(this.time * 5);
    this.bend('neck', this.pitch * 0.4, this.yaw * 0.4, 0); this.bend('head', this.pitch * 0.6 + nod, this.yaw * 0.6, 0);
    this.talk += ((this.talking ? 1 : 0) - this.talk) * (1 - Math.exp(-10 * dt));
    if (this.morph) {
      const inf = this.mesh.morphTargetInfluences, t = this.time;
      if (this.level != null) { this.jaw = (this.jaw || 0) + (this.level - (this.jaw || 0)) * (1 - Math.exp(-TUNE.lipEasePerS * dt)); inf[0] = this.jaw; }
      else inf[0] = this.talk * Math.max(0, 0.45 + 0.4 * Math.sin(t * 13) + 0.3 * Math.sin(t * 7.3 + 1));
      this.blinkT -= dt; if (this.blinkT < -0.14) this.blinkT = 2 + Math.random() * 4;
      inf[1] = this.blinkT < 0 ? 1 : 0;
      this.moodK += ((this.mood ? 1 : 0) - this.moodK) * (1 - Math.exp(-5 * dt));
      if (this.mood) this.lastMood = this.mood;
      inf[2] = this.lastMood === 'smile' ? this.moodK : 0; inf[3] = this.lastMood === 'frown' ? this.moodK : 0;
    }
  }
  /** Attach an object to a bone, in rest-pose model space. */
  attach(obj, bone) {
    const i = KIT.bi[bone], J = KIT.v['j.' + this.look.frame];
    obj.position.x -= J[i * 3]; obj.position.y -= J[i * 3 + 1]; obj.position.z -= J[i * 3 + 2];
    this.bones[i].add(obj); return obj;
  }
  joint(bone) { const i = KIT.bi[bone], J = KIT.v['j.' + this.look.frame]; return new THREE.Vector3(J[i * 3], J[i * 3 + 1], J[i * 3 + 2]); }
  dispose() { for (const m of this.mats.slice(0, 3)) m.dispose(); this.mesh.skeleton.dispose(); this.root.removeFromParent(); }
}
