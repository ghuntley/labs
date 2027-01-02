// Skinned people driven by retargeted motion (rig and clips shared with Snow Crash). Model space: +y up, facing +z.
import * as THREE from './three.js';
import { clamp, lerp, damp, wrap, smooth } from '../util.js';
import { bytes, cfg } from './assets.js';
import { inflate } from '../pack.js';
import { settings, DIRECT, U } from './materials.js';

export const LIB = { clips: null, bodies: new Map(), jobs: new Map(), B: {}, NB: 27, PAR: [] };

async function loadPack(p) {
  const u = await inflate(await bytes(p)), buf = u.buffer;
  const n = new DataView(buf).getUint32(4, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), off = 8 + n;
  const at = T => ([o, len]) => new T(buf, off + o, len);
  return { meta, u8: at(Uint8Array), i8: at(Int8Array), u16: at(Uint16Array), i16: at(Int16Array) };
}
async function loadTex(p, srgb, max) {
  const blob = new Blob([await bytes(p)], { type: 'image/webp' }), o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  let img = await createImageBitmap(blob, o);
  if (img.width > max) { try { const r = await createImageBitmap(blob, { ...o, resizeWidth: max, resizeHeight: max / 2, resizeQuality: 'medium' }); img.close(); img = r; } catch { /* keep */ } }
  const t = new THREE.Texture(img); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = cfg.aniso; t.needsUpdate = true; return t;
}

function setClips(pk) {
  const { bones, par, clips } = pk.meta;
  LIB.NB = bones.length; LIB.PAR = par; LIB.names = bones;
  LIB.B = Object.fromEntries(bones.map((b, i) => [b, i]));
  LIB.q = Float32Array.from(pk.i16(pk.meta.q), v => v / 32767);
  LIB.h = Float32Array.from(pk.i16(pk.meta.h), v => v / 32767 * 4);
  LIB.clips = clips; for (const k in clips) clips[k].name = k;
  LIB.upper = Float32Array.from(bones, b => (/^(th|sh|ft|toe|hips)/.test(b) ? 0 : b === 'spine' ? 0.5 : 1));
  for (const k of ['angry', 'nervous', 'talk2', 'idleF']) if (clips[k]) faceFront(clips[k], k === 'idleF' ? 0.5 : 0.25);
}
// Some captured performances turn away from the listener. Keep most of the gesture and little of the turn.
function faceFront(c, keep) {
  const q = new THREE.Quaternion(), fix = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < c.n; i++) for (let b = 0; b < 6; b++) {
    const o = (c.o + i) * LIB.NB * 4 + b * 4; q.fromArray(LIB.q, o);
    const yaw = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
    q.premultiply(fix.setFromAxisAngle(Y, -yaw * (1 - keep))).toArray(LIB.q, o);
  }
}
export const loadClips = () => LIB.job ||= loadPack('anim.bin').then(setClips).catch(e => { LIB.job = null; throw e; });

export function decodeBody(pk) {
  const m = pk.meta, n = m.nv;
  const P = pk.i16(m.p), N = pk.i8(m.n), J = pk.u8(m.j), W = pk.u8(m.w), I = pk.u16(m.i);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), ji = new Uint16Array(n * 4), jw = new Float32Array(n * 4);
  for (let k = 0; k < 5; k++) {
    let a = 0; const o = k * n;
    for (let i = 0; i < n; i++) {
      a += P[o + i];
      if (k < 3) pos[i * 3 + k] = m.lo[k] + a / 4095 * (m.hi[k] - m.lo[k]); else uv[i * 2 + k - 3] = a / 4095;
    }
  }
  for (let k = 0; k < 3; k++) { let a = 0; for (let i = 0; i < n; i++) { a += N[k * n + i]; nor[i * 3 + k] = a / 63; } }
  for (let i = 0; i < n; i++) {
    let t = 0;
    for (let k = 0; k < 4; k++) { ji[i * 4 + k] = J[k * n + i]; const w = k < 3 ? W[k * n + i] : 63 - t; t += w; jw[i * 4 + k] = w / 63; }
  }
  const idx = new Uint16Array(I.length); let hi = 0;
  for (let i = 0; i < I.length; i++) { const v = hi + 1 - I[i]; idx[i] = v; if (v > hi) hi = v; }
  return { pos, nor, uv, ji, jw, idx };
}

// Where skin may show: 1 across the face in the head's quarter of the atlas, 0.5 on the hands.
function skinOf(d) {
  const n = d.uv.length / 2, out = new Float32Array(n), hand = new Set(['handL', 'handR', 'fingL', 'fingR', 'fing2L', 'fing2R'].map(b => LIB.B[b]));
  for (let i = 0; i < n; i++) {
    const u = d.uv[i * 2], v = d.uv[i * 2 + 1];
    if (u >= 0.5 && u < 0.875 && v < 0.75 * 0.74) out[i] = 1;
    else if (u < 0.5 && hand.has(d.ji[i * 4])) out[i] = 0.5;
  }
  return out;
}

export function loadBody(name) {
  if (LIB.jobs.has(name)) return LIB.jobs.get(name);
  const job = Promise.all([loadClips(), loadPack(`cast/${name}.bin`), loadTex(`cast/${name}.webp`, true, settings.detail ? 2048 : 1024),
    loadTex(`cast/${name}_n.webp`, false, settings.detail ? 1024 : 512)]).then(([, pk, map, nmap]) => {
    const d = decodeBody(pk), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(d.nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(d.ji, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(d.jw, 4));
    g.setAttribute('aSkin', new THREE.BufferAttribute(skinOf(d), 1));
    g.setIndex(new THREE.BufferAttribute(d.idx, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2);
    const def = { name, g, map, nmap, J: pk.meta.J, leg: pk.meta.J[1], female: !!pk.meta.f, eye: pk.meta.eye, top: pk.meta.top };
    LIB.bodies.set(name, def); return def;
  });
  job.catch(() => LIB.jobs.delete(name));
  LIB.jobs.set(name, job);
  return job;
}
export function trimBodies(keep, max = 16) {
  for (const [n, d] of LIB.bodies) {
    if (LIB.bodies.size <= max) break;
    if (keep.has(n)) continue;
    d.g.dispose(); d.map.dispose(); d.map.image.close?.(); d.nmap?.dispose(); d.nmap?.image.close?.();
    LIB.bodies.delete(n); LIB.jobs.delete(n);
  }
}

export const look = { rim: { value: new THREE.Color(0.1, 0.1, 0.12) }, fill: { value: new THREE.Color(0.05, 0.05, 0.05) } };

function bodyMaterial(def, o) {
  const u = { uFx: { value: new THREE.Vector4(o.holo ? 1 : 0, 0, 0, 0) }, uFlash: { value: new THREE.Color(0, 0, 0) }, uTint: { value: new THREE.Color(o.tint ?? 0xffffff) }, uHolo: { value: new THREE.Color(o.holo || 0x4090ff) } };
  const m = new THREE.MeshStandardMaterial({ map: def.map, normalMap: def.nmap, roughness: def.nmap ? 1 : 0.7, metalness: def.nmap ? 1 : 0, alphaTest: 0.5 });
  m.normalScale.set(1, -1);
  m.userData.u = u;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uRim: look.rim, uFill: look.fill, uBounce: U.uBounce });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSkin; varying float vSkin;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin = aSkin;');
    s.fragmentShader = '#define SCATTER\n' + s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uFx; uniform vec3 uFlash, uTint, uRim, uFill, uHolo, uBounce; varying float vSkin;')
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + DIRECT)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        // Light sinks into skin and leaves it reddened. Bare hands are told from gloves by their warmth.
        vec3 sk = diffuseColor.rgb / max(diffuseColor.r + diffuseColor.g + diffuseColor.b, 1e-3);
        float warm = smoothstep(.36, .42, sk.r) * smoothstep(.2, .26, sk.g) * smoothstep(.34, .28, sk.b);
        float skin = (1. - isMet) * (1. - isGlow) * (vSkin > .75 ? 1. - smoothstep(.56, .62, roughnessFactor) : step(.25, vSkin) * max(warm * step(.6, roughnessFactor), 1. - smoothstep(.5, .53, roughnessFactor)));
        skin *= smoothstep(.01, .05, dot(diffuseColor.rgb, vec3(.33)));
        gScatter = vec3(.8, .32, .22) * skin; gThrough = skin * .3;`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse += material.diffuseColor * uBounce * saturate(.5 - inverseTransformDirection(normal, viewMatrix).y * .6);')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= uTint;\nvec3 nT = vec3(.5,.5,.78);\n' + (def.nmap ? 'nT = texture2D(normalMap, vNormalMapUv).xyz;' : ''))
      .replace('#include <roughnessmap_fragment>', 'float isGlow = step(nT.b, .05), isMet = step(.07, nT.b) * step(nT.b, .225);\nfloat roughnessFactor = mix(clamp((nT.b - .25) / .75, .2, 1.), clamp((nT.b - .1) * 10., .15, .8), isMet);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = isMet * .85;')
      .replace('#include <normal_fragment_maps>', def.nmap ? '{ vec3 mapN; mapN.xy = (nT.xy * 2.0 - 1.0) * normalScale; mapN.z = sqrt(max(0.05, 1.0 - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN); }' : '')
      .replace('#include <opaque_fragment>', `{
        float nv = saturate(dot(normal, normalize(vViewPosition))), fr = pow(1. - nv, 3.);
        float key = saturate(dot(normal, normalize(vec3(-.5, .6, .65))) * .6 + .4);
        vec3 base = diffuseColor.rgb + .035 * (1. - saturate(dot(diffuseColor.rgb, vec3(6.))));
        outgoingLight += base * uFill * key * (1. - metalnessFactor * .5);
        outgoingLight += uRim * fr * (.5 + .5 * normal.y) + uFlash * (.12 + fr * 1.6);
        outgoingLight = mix(outgoingLight, diffuseColor.rgb * 4., isGlow);
        if (uFx.x > 0.) { float scan = .7 + .3 * sin(gl_FragCoord.y * 1.3 + uFx.y * 6.);
          outgoingLight = uHolo * (.2 + 1.8 * fr + dot(diffuseColor.rgb, vec3(.33)) * 1.6) * scan; }
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'actor' + (def.nmap ? 1 : 0);
  return m;
}

// ---------------------------------------------------------------- pose maths
const newPose = () => ({ q: new Float32Array(LIB.NB * 4), h: new Float32Array(3) });
export function sample(c, t, out) {
  const u = c.l ? ((t / c.d) % 1 + 1) % 1 : clamp(t / c.d, 0, 1);
  const x = u * (c.n - 1), i = Math.min(c.n - 2, x | 0), f = x - i, N4 = LIB.NB * 4;
  const Q = LIB.q, H = LIB.h, a = (c.o + i) * N4, b = a + N4, o = out.q;
  for (let k = 0; k < N4; k++) o[k] = Q[a + k] + (Q[b + k] - Q[a + k]) * f;
  const ha = (c.o + i) * 3; for (let k = 0; k < 3; k++) out.h[k] = H[ha + k] + (H[ha + 3 + k] - H[ha + k]) * f;
  return out;
}
function blend(d, s, w, mask) {
  if (w <= 0.001) return d;
  const a = d.q, b = s.q;
  for (let i = 0; i < LIB.NB; i++) {
    const k = mask ? w * mask[i] : w; if (k <= 0.001) continue;
    const o = i * 4, sg = a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3] < 0 ? -1 : 1;
    const x = a[o] + (b[o] * sg - a[o]) * k, y = a[o + 1] + (b[o + 1] * sg - a[o + 1]) * k, z = a[o + 2] + (b[o + 2] * sg - a[o + 2]) * k, ww = a[o + 3] + (b[o + 3] * sg - a[o + 3]) * k;
    const l = 1 / (Math.hypot(x, y, z, ww) || 1); a[o] = x * l; a[o + 1] = y * l; a[o + 2] = z * l; a[o + 3] = ww * l;
  }
  if (!mask) for (let k = 0; k < 3; k++) d.h[k] += (s.h[k] - d.h[k]) * w;
  return d;
}
function qmul(o, oo, ax, ay, az, aw, bx, by, bz, bw) {
  o[oo] = aw * bx + ax * bw + ay * bz - az * by; o[oo + 1] = aw * by - ax * bz + ay * bw + az * bx;
  o[oo + 2] = aw * bz + ax * by - ay * bx + az * bw; o[oo + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
// Rotate a bone about an axis in its own frame (post) or its parent's (pre).
export function turn(P, b, x, y, z, ang, pre = false) {
  if (!ang) return;
  const s = Math.sin(ang / 2), w = Math.cos(ang / 2), q = P.q, o = (typeof b === 'number' ? b : LIB.B[b]) * 4;
  if (pre) qmul(q, o, x * s, y * s, z * s, w, q[o], q[o + 1], q[o + 2], q[o + 3]);
  else qmul(q, o, q[o], q[o + 1], q[o + 2], q[o + 3], x * s, y * s, z * s, w);
}
export function setRot(P, b, x = 0, y = 0, z = 0) {
  const q = P.q, o = LIB.B[b] * 4; q[o] = q[o + 1] = q[o + 2] = 0; q[o + 3] = 1;
  turn(P, b, 0, 1, 0, y); turn(P, b, 1, 0, 0, x); turn(P, b, 0, 0, 1, z);
}
export function rest(P) { P.q.fill(0); for (let i = 0; i < LIB.NB; i++) P.q[i * 4 + 3] = 1; P.h[0] = 0; P.h[1] = 1; P.h[2] = 0; return P; }

// Procedural full-body poses for things no clip covers.
// Arm: left arm points +x in rest. rz<0 lowers the left arm, ry<0 swings it forward.
export function arm(P, s, down, fwd, elbow, twist = 0) {
  const g = s === 'L' ? 1 : -1;
  setRot(P, 'clav' + s);
  setRot(P, 'ua' + s, 0, -g * fwd, 0); turn(P, 'ua' + s, 0, 0, 1, -g * down); turn(P, 'ua' + s, 1, 0, 0, twist);
  setRot(P, 'fa' + s, 0, -g * elbow, 0); setRot(P, 'hand' + s);
}
export function leg(P, s, fwd, knee, out = 0, foot = 0) {
  const g = s === 'L' ? 1 : -1;
  setRot(P, 'th' + s, 0, 0, 0); turn(P, 'th' + s, 0, 0, 1, g * out); turn(P, 'th' + s, 1, 0, 0, -fwd);
  setRot(P, 'sh' + s, knee); setRot(P, 'ft' + s, fwd - knee + foot); setRot(P, 'toe' + s);
}
export function grip(P, s, k = 1) {
  const g = s === 'L' ? 1 : -1;
  setRot(P, 'fing' + s, 0, 0, -g * 1.3 * k); setRot(P, 'fing2' + s, 0, 0, -g * 1.4 * k);
}

export const POSES = {
  // One knee down, head bowed.
  kneel(P, a) {
    rest(P); P.h[1] = 0.56;
    setRot(P, 'spine', 0.12); setRot(P, 'chest', 0.08); setRot(P, 'head', 0.35);
    leg(P, 'L', 1.5, 1.5, 0.12); leg(P, 'R', -0.05, 1.65, 0.1, 0.6);
    arm(P, 'L', 1.0, 0.7, 0.9); arm(P, 'R', 1.3, 0.1, 0.3);
  },
  // Right fist raised to a crowd.
  hail(P, a) {
    sample(LIB.clips.idle, a.t, P);
    arm(P, 'R', -1.25, 0.25, 0.25); grip(P, 'R', 1);
  },
  // A hand held out, palm up.
  offer(P, a) { sample(LIB.clips.cast, a.t, P); },
  stand(P, a) { sample(LIB.clips[a.clip || 'idle'], a.t, P); },
};

let TMP, TMP2;
const _v = new THREE.Vector3();
const [_t, _a, _b, _c, _d, _pl, _nb, _u, _w] = Array.from({ length: 9 }, () => new THREE.Vector3());
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
function aim(bone, from, to) {
  _q1.setFromUnitVectors(from, to);
  bone.getWorldQuaternion(_q2); bone.parent.getWorldQuaternion(_q3).invert();
  bone.quaternion.copy(_q3.multiply(_q1.multiply(_q2)));
  bone.updateMatrixWorld(true);
}

export class Actor {
  constructor(name, o = {}) {
    const def = this.def = LIB.bodies.get(name);
    if (!def) throw new Error('body not loaded: ' + name);
    TMP ||= newPose(); TMP2 ||= newPose();
    this.o = o; this.name = name;
    this.root = new THREE.Group(); this.inner = new THREE.Group(); this.root.add(this.inner);
    this.mat = bodyMaterial(def, o); this.u = this.mat.userData.u;
    const mesh = this.mesh = new THREE.SkinnedMesh(def.g, this.mat);
    mesh.castShadow = !o.holo && o.shadow !== false; mesh.receiveShadow = false;
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.2, 0), 2.4);
    const J = def.J; this.bones = [];
    for (let i = 0; i < LIB.NB; i++) {
      const b = new THREE.Bone(), p = LIB.PAR[i]; b.name = LIB.names[i];
      if (p < 0) { b.position.set(J[0], J[1], J[2]); mesh.add(b); }
      else { b.position.set(J[i * 3] - J[p * 3], J[i * 3 + 1] - J[p * 3 + 1], J[i * 3 + 2] - J[p * 3 + 2]); this.bones[p].add(b); }
      this.bones.push(b);
    }
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(this.bones));
    this.inner.add(mesh);
    if (o.scale) this.inner.scale.setScalar(o.scale);
    if (o.width) { this.inner.scale.x *= o.width; this.inner.scale.z *= o.width; }
    this.height = (def.eye[1] + 0.12) * (o.scale || 1); this.voice = -1;
    this.cur = newPose(); this.from = newPose(); this.tgt = newPose();
    this.t = o.seed ?? Math.random() * 5; this.phase = (o.seed ?? 0) % 1;
    this.base = o.idle || (def.female ? 'idleF' : 'idle'); this.state = ''; this.fade = 1; this.fadeT = 0.2;
    this.act = null; this.speed = 0; this.sp = 0; this.move = 0; this.look = 0; this.lookT = 0; this.talk = 0; this.talkT = 0;
    this.pose = null; this.pa = {}; this.flash = 0; this.lean = 0; this.held = {}; this.over = null; this.overW = 0;
    this.rate = 1; this.acc = 0; this.skip = 0;
    this.update(0);
  }
  bone(n) { return this.bones[LIB.B[n]]; }
  clip(n) { return LIB.clips[n] || LIB.clips.idle; }

  // Switch the looping base clip.
  set(n, fade = 0.25) { if (n && n !== this.base) { this.base = n; this.cross(fade); } }
  cross(t = 0.15) { this.from.q.set(this.cur.q); this.from.h.set(this.cur.h); this.fade = t > 0 ? 0 : 1; this.fadeT = t; }
  // One-shot. `hit` rescales so contact lands after `hit` seconds.
  play(n, { dur, hit, fade = 0.08, hold = false, upper = false, next = null, from = 0, speed = 1 } = {}) {
    const c = this.clip(n);
    let rate = speed, t = from;
    if (hit && c.hit) { rate = clamp(c.hit / hit, 0.6, 3); t = Math.max(0, c.hit - hit * rate); }
    else if (dur) rate = (c.d - from) / dur;
    this.cross(fade);
    this.act = { c, t, rate, hold, upper, next, w: 1 };
    return this.act;
  }
  stop(fade = 0.2) { if (this.act) { this.act = null; this.cross(fade); } }
  setPose(n, fade = 0.2) { if (n !== this.pose) { this.pose = n; this.cross(fade); } }

  hold(obj, s = 'R', { pos, rot } = {}) {
    this.drop(s); if (!obj) return null;
    const g = new THREE.Group(), k = s === 'L' ? 1 : -1, sc = this.def.leg / 0.9;
    // Held props are modelled with the grip at the origin and the business end along +y.
    g.position.set(k * 0.085 * sc, -0.035 * sc, 0);
    if (pos) g.position.add(_v.set(...pos));
    g.rotation.set(Math.PI / 2, 0, 0);
    if (rot) obj.rotation.set(...rot);
    g.add(obj); this.bone('hand' + s).add(g); this.held[s] = g; return g;
  }
  drop(s) { const g = this.held[s]; if (g) { g.removeFromParent(); delete this.held[s]; } }
  attach(obj, bone, pos = [0, 0, 0], rot = [0, 0, 0]) { obj.position.set(...pos); obj.rotation.set(...rot); this.bone(bone).add(obj); return obj; }

  loco(P, dt) {
    const C = LIB.clips, F = this.def.female;
    sample(this.clip(this.base), this.t, P);
    this.sp = damp(this.sp, Math.abs(this.speed), 12, dt);
    this.move = damp(this.move, smooth((Math.abs(this.speed) - 0.15) / 0.75), 14, dt);
    if (this.move < 0.01) return;
    const v = this.sp / (this.def.leg * (this.o.scale || 1));
    let a = C[F ? 'walkF' : 'walk'], b = C[F ? 'jogF' : 'jog'], k = 0;
    const run = C[F ? 'runF' : 'run'];
    if (this.gait || this.o.gait) { a = b = C[this.gait || this.o.gait]; }
    else if (v > run.v) { a = run; b = C.sprint; k = clamp((v - run.v) / (C.sprint.v - run.v), 0, 0.7); }
    else if (v > b.v) { a = b; b = run; k = (v - a.v) / (run.v - a.v); }
    else k = clamp((v - a.v * 1.3) / (b.v * 0.9 - a.v * 1.3), 0, 1);
    const stride = lerp(a.v * a.d, b.v * b.d, k);
    this.phase += (this.speed < 0 ? -1 : 1) * dt * Math.min(v, 12) / stride;
    sample(a, this.phase * a.d, TMP);
    if (k > 0.01) blend(TMP, sample(b, this.phase * b.d, TMP2), k);
    blend(P, TMP, this.move);
  }

  update(dt) {
    this.t += dt * this.rate;
    const P = this.tgt;
    if (this.pose) { this.pa.t = this.t; POSES[this.pose](P, this.pa); }
    else this.loco(P, dt);
    if (this.over) { this.overW = damp(this.overW, 1, 12, dt); blend(P, sample(this.clip(this.over), this.t, TMP), this.overW, LIB.upper); }
    const A = this.act;
    if (A) {
      A.t += dt * A.rate;
      if (A.t >= A.c.d) {
        if (A.next) { const n = A.next; this.act = null; this.play(n, { fade: 0.05 }); }
        else if (!A.hold) { this.act = null; this.cross(0.18); }
      }
      if (this.act) blend(P, sample(this.act.c, this.act.t, TMP), 1, this.act.upper ? LIB.upper : null);
    }
    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / this.fadeT);
      this.cur.q.set(this.from.q); this.cur.h.set(this.from.h);
      blend(this.cur, P, this.fade * this.fade * (3 - 2 * this.fade));
    } else { this.cur.q.set(P.q); this.cur.h.set(P.h); }
    const Q = this.cur;
    // additive layers on a scratch copy
    const O = TMP; O.q.set(Q.q); O.h.set(Q.h);
    this.look = damp(this.look, clamp(wrap(this.lookT), -1.2, 1.2), 6, dt);
    if (Math.abs(this.look) > 0.01) { turn(O, 'chest', 0, 1, 0, this.look * 0.2, true); turn(O, 'neck', 0, 1, 0, this.look * 0.35, true); turn(O, 'head', 0, 1, 0, this.look * 0.45, true); }
    this.talk = damp(this.talk, this.talkT, 10, dt); this.u.uFx.value.y = this.t;
    if (this.talk > 0.02) {
      const j = this.voice >= 0 ? (this.jawV = damp(this.jawV || 0, Math.min(1, this.voice * 1.2), 25, dt)) * 0.8 : Math.max(0, Math.sin(this.t * 13) * 0.6 + Math.sin(this.t * 7.3 + 1) * 0.5);
      turn(O, 'jaw', 1, 0, 0, j * 0.16 * this.talk);
      turn(O, 'head', 1, 0, 0, Math.sin(this.t * 3.1) * 0.03 * this.talk);
    }
    if (this.lean) turn(O, 'spine', 1, 0, 0, this.lean);
    if (!this.pose) for (const s in this.held) grip(O, s, 0.95);
    if (this.mod) this.mod(O, this);
    const q = O.q;
    for (let i = 0; i < LIB.NB; i++) this.bones[i].quaternion.set(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]).normalize();
    const L = this.def.leg; this.bones[0].position.set(O.h[0] * L, O.h[1] * L, O.h[2] * L);
    if (this.ik) for (const s in this.ik) { const t = this.ik[s]; if (t && t.w > 0.01) this.reach(s, t); }
    if (this.flash > 0) { this.flash = Math.max(0, this.flash - dt * 6); this.u.uFlash.value.setScalar(this.flash * (this.flashK ?? 0.2)); }
  }
  // Two-bone reach toward a point given in the actor's root space (or a world-space Object3D).
  reach(s, t) {
    const limb = s[0] === 'f', side = s[s.length - 1];
    const A = this.bone((limb ? 'th' : 'ua') + side), B = this.bone((limb ? 'sh' : 'fa') + side), C = this.bone((limb ? 'ft' : 'hand') + side);
    this.root.updateMatrixWorld(true);
    const target = t.obj ? t.obj.getWorldPosition(_t) : this.inner.localToWorld(_t.copy(t.p));
    const a = A.getWorldPosition(_a), b = B.getWorldPosition(_b), c = C.getWorldPosition(_c);
    target.lerp(c, 1 - t.w);
    const l1 = a.distanceTo(b), l2 = b.distanceTo(c);
    const dir = _d.subVectors(target, a); let d = dir.length(); dir.divideScalar(d || 1); d = clamp(d, 0.05, (l1 + l2) * 0.999);
    const pole = _pl.set(...(t.pole || (limb ? [0, 0, 1] : [side === 'L' ? 0.6 : -0.6, -1, -0.3]))).transformDirection(this.inner.matrixWorld);
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const nb = _nb.copy(a).addScaledVector(dir, x).addScaledVector(pole, h);
    aim(A, _u.subVectors(b, a).normalize(), _w.subVectors(nb, a).normalize());
    B.getWorldPosition(b); C.getWorldPosition(c);
    aim(B, _u.subVectors(c, b).normalize(), _w.copy(a).addScaledVector(dir, d).sub(b).normalize());
  }
  ikTo(s, x, y, z, w = 1, pole) { this.ik ||= {}; const t = this.ik[s] ||= { p: new THREE.Vector3(), w: 0 }; t.p.set(x, y, z); t.w = w; t.obj = null; t.pole = pole; return t; }
  dispose() { this.root.removeFromParent(); this.mat.dispose(); this.mesh.skeleton.dispose(); }
}
