import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { BODY } from './layout.js';
import { clamp, damp, wobble } from './motion.js';

const V = (a) => new THREE.Vector3(...a);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _s = new THREE.Vector3();
const ONE = new THREE.Vector3(1, 1, 1);

export const LOOKS = [
  { tone: 'b', hair: 1, hairColor: 0x2a1c14, shirt: 0x7a4a3c },
  { tone: 'd', hair: 0, hairColor: 0x7a5030, shirt: 0x4a6458 },
  { tone: 'c', hair: 3, hairColor: 0x1a1412, shirt: 0x8a7048 },
  { tone: 'a', hair: 2, hairColor: 0x3a2a20, shirt: 0x4c5870 },
];

let shared;
export async function loadAvatarAssets(assets) {
  if (!assets.body) return null;
  const pk = assets.body;
  const names = Object.keys(pk.meta.meshes);
  const geos = Object.fromEntries(names.map(n => [n, pk.geometry(n)]));
  const [outfit, eyes, brows, lashes, ...hair] = await Promise.all([
    assets.tex('outfit.jpg', true), assets.tex('eyes.jpg', true), assets.tex('brows.webp', true), assets.tex('lashes.webp', true),
    ...[0, 1, 2, 3].map(i => assets.tex(`hair${i}.webp`, true))]);
  const faces = {};
  await Promise.all(['a', 'b', 'c', 'd'].map(async t => { faces[t] = await assets.tex(`face_${t}.jpg`, true); }));
  // hands only: the avatar's own sleeves cover the forearm
  const src = assets.armLo, P = src.attributes.position, I = src.index.array, keep = [];
  for (let i = 0; i < I.length; i += 3) if (P.getZ(I[i]) < 0.07 || P.getZ(I[i + 1]) < 0.07 || P.getZ(I[i + 2]) < 0.07) keep.push(I[i], I[i + 1], I[i + 2]);
  const hands = new THREE.BufferGeometry();
  for (const k in src.attributes) hands.setAttribute(k, src.attributes[k]);
  hands.setIndex(keep); hands.computeBoundingSphere();
  shared = { meta: pk.meta, geos, outfit, eyes, brows, lashes, hair, faces, hands };
  return shared;
}

function outfitMaterial(color) {
  const m = new THREE.MeshStandardMaterial({ map: shared.outfit, roughness: 0.9, side: THREE.DoubleSide });
  const tint = { value: new THREE.Color(color) };
  m.onBeforeCompile = sh => {
    sh.uniforms.uTint = tint;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float tint; varying float vTint;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = tint;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTint; varying float vTint;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= mix(vec3(1.0), uTint * 1.25, vTint);');
  };
  m.customProgramCacheKey = () => 'outfit';
  return m;
}

/** Seated body for other players. Arms follow the same IK as the hands. */
export class Avatar {
  constructor(look) {
    const S = shared, meta = S.meta;
    this.group = new THREE.Group();
    this.idx = {}; this.rest = [];
    this.bones = meta.bones.map((b, i) => { this.idx[b.name] = i; this.rest.push(V(b.pos)); const o = new THREE.Bone(); o.matrixAutoUpdate = false; return o; });
    this.world = this.bones.map(() => ({ p: new THREE.Vector3(), q: new THREE.Quaternion() }));
    const inv = this.rest.map(p => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z));
    this.skel = new THREE.Skeleton(this.bones, inv);
    const skinM = new THREE.MeshStandardMaterial({ map: S.faces[look.tone], roughness: 0.55 });
    const body = new THREE.SkinnedMesh(S.geos.body, skinM), cloth = new THREE.SkinnedMesh(S.geos.outfit, outfitMaterial(look.shirt));
    for (const b of this.bones) body.add(b);
    for (const m of [body, cloth]) { m.bind(this.skel, new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.group.add(m); }
    this.wrist = { R: V(meta.wrist.R), L: V(meta.wrist.L) };

    // rigid head parts
    this.head = new THREE.Group(); this.head.matrixAutoUpdate = false; this.group.add(this.head);
    const hp = this.rest[this.idx.head];
    const part = (g, m, cast = false) => { const o = new THREE.Mesh(g, m); o.position.copy(hp).negate(); o.castShadow = cast; o.receiveShadow = true; this.head.add(o); return o; };
    part(S.geos.eyes, new THREE.MeshStandardMaterial({ map: S.eyes, roughness: 0.15 }));
    const card = (map, color, extra = {}) => new THREE.MeshStandardMaterial({ map, color, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6, ...extra });
    part(S.geos.brows, card(S.brows, look.hairColor, { transparent: true, alphaTest: 0.05, depthWrite: false }));
    part(S.geos.lashes, card(S.lashes, 0x111111, { transparent: true, alphaTest: 0.05, depthWrite: false }));
    part(S.geos['hair' + look.hair], card(S.hair[look.hair], new THREE.Color(look.hairColor).multiplyScalar(1.6), { alphaTest: 0.35, alphaToCoverage: true }), true);

    this.eye = V(meta.eye);
    // shift so the shoulders sit where the arm rig expects them
    const sh = this.rest[this.idx.upperR];
    this.offset = new THREE.Vector3(0, BODY.shoulder[1] - sh.y, BODY.shoulder[2] - sh.z + 0.03);
    this.yaw = 0; this.pitch = 0.3; this.leanX = 0; this.leanZ = 0;
  }
  get handGeo() { return shared.hands; }
  mouth(out) { return out.copy(this.eye).add(this.offset).add(_a.set(0, -0.085, -0.035)); }

  fk(name, parent, localQ) {
    const i = this.idx[name], w = this.world[i];
    if (parent == null) { w.p.copy(this.rest[i]).add(this.offset); w.q.copy(localQ); return; }
    const j = this.idx[parent], pw = this.world[j];
    w.p.subVectors(this.rest[i], this.rest[j]).applyQuaternion(pw.q).add(pw.p);
    w.q.multiplyQuaternions(pw.q, localQ);
  }

  /** Pose the torso and head; call before solving the arms. */
  pose(dt, actor, lookAt) {
    const t = actor.time;
    // lean toward whatever the hands are doing
    const hx = (actor.R.out.pos.x + actor.L.out.pos.x) / 2, hz = Math.min(actor.R.out.pos.z, actor.L.out.pos.z);
    const reachZ = clamp((-hz - 0.25) * 0.9, 0, 0.22);
    this.leanZ = damp(this.leanZ, 0.10 + reachZ + (actor.sipK || 0) * -0.08, 4, dt);
    this.leanX = damp(this.leanX, clamp(-hx * 0.8 - actor.lean.x * 2, -0.15, 0.15), 4, dt);
    const br = Math.sin(t * 1.5) * 0.008;
    this.fk('hips', null, _q.identity());
    this.fk('spine', 'hips', _q.setFromEuler(_e.set(-this.leanZ * 0.5, 0, this.leanX * 0.5)));
    this.fk('chest', 'spine', _q.setFromEuler(_e.set(-this.leanZ * 0.5 + br, this.yaw * 0.25, this.leanX * 0.5)));

    const head = this.world[this.idx.chest];
    _a.subVectors(lookAt, _b.copy(this.eye).add(this.offset));
    const yaw = clamp(Math.atan2(-_a.x, -_a.z), -1.0, 1.0), pitch = clamp(Math.atan2(-_a.y, Math.hypot(_a.x, _a.z)), -0.3, 0.75);
    const sip = actor.sipK || 0;
    this.yaw = damp(this.yaw, yaw * (1 - sip) + wobble(t * 0.3, actor.seed) * 0.06, 5, dt);
    this.pitch = damp(this.pitch, lerpN(pitch, -0.18, sip), 5, dt);
    void head;
    const p = this.pitch - this.leanZ;
    this.fk('neck', 'chest', _q.setFromEuler(_e.set(-p * 0.4, this.yaw * 0.3, -this.leanX * 0.5, 'YXZ')));
    this.fk('head', 'neck', _q.setFromEuler(_e.set(-p * 0.6, this.yaw * 0.45, -this.leanX * 0.3, 'YXZ')));
    for (const s of ['R', 'L']) {
      const h = actor[s], lift = clamp((h.out.pos.y - 0.8) * 0.6, 0, 0.15), fwd = clamp((-h.out.pos.z - 0.25) * 0.8, 0, 0.2), k = s === 'R' ? 1 : -1;
      this.fk('clav' + s, 'chest', _q.setFromEuler(_e.set(0, fwd * k, lift * k)));
      this.fk('upper' + s, 'clav' + s, _q.identity());
    }
  }
  shoulder(side, out) { return out.copy(this.world[this.idx[side > 0 ? 'upperR' : 'upperL']].p); }

  /** After the arm IK: fit the body's arm bones to it and upload. */
  finish(arms) {
    for (const arm of arms) {
      const s = arm.side > 0 ? 'R' : 'L';
      const S = _a.copy(arm.shoulder), E = _b.copy(arm.elbow), W = _c.copy(arm.wrist);
      S.x *= arm.side; E.x *= arm.side; W.x *= arm.side;
      this.limb('upper' + s, this.rest[this.idx['fore' + s]], S, E);
      this.limb('fore' + s, this.wrist[s], E, W);
    }
    for (const n of ['hips', 'spine', 'chest', 'neck', 'head', 'clavR', 'clavL']) { const i = this.idx[n]; this.bones[i].matrix.compose(this.world[i].p, this.world[i].q, ONE); }
    for (const b of this.bones) b.matrixWorldNeedsUpdate = true;
    this.head.matrix.copy(this.bones[this.idx.head].matrix); this.head.matrixWorldNeedsUpdate = true;
  }
  limb(name, restEnd, from, to) {
    const i = this.idx[name], r0 = _d.subVectors(restEnd, this.rest[i]), l0 = r0.length(); r0.divideScalar(l0);
    const dir = _s.subVectors(to, from), l1 = dir.length(); dir.divideScalar(l1);
    _q2.setFromUnitVectors(r0, dir);
    // stretch along the bone axis: M = T * S(along dir) * R
    const k = l1 / l0 - 1, { x, y, z } = dir;
    _m.set(1 + k * x * x, k * x * y, k * x * z, 0, k * x * y, 1 + k * y * y, k * y * z, 0, k * x * z, k * y * z, 1 + k * z * z, 0, 0, 0, 0, 1);
    this.bones[i].matrix.makeRotationFromQuaternion(_q2).premultiply(_m).setPosition(from);
  }
}
const lerpN = (a, b, t) => a + (b - a) * t;
