// Baked bone motion for instanced crowds.
// Layout: one texture row per frame, three RGBA texels per bone holding the rows of a 3x4
// skinning matrix that takes a bind-space point to its posed model-space position.
import * as THREE from '../three.js';
import { BONES, BONE, PARENTS } from '../core/rig.js';
import { KIT, OWNER, B, Pose, Skel, REF_JOINTS } from './skeleton.js';
import { TIERS } from './tuning.js';

export function bakeCrowd(sys, names, o = {}) {
  const tier = sys.tier || TIERS.high, fps = o.fps || tier.crowdFps;
  let joints = o.joints ? Float32Array.from(o.joints.length && o.joints[0]?.length ? o.joints.flat() : o.joints) : null;
  if (!joints) {
    const k = (o.height || 1.75) / 1.75; joints = new Float32Array(BONES.length * 3);
    for (let i = 0; i < BONES.length; i++) for (let d = 0; d < 3; d++) joints[i * 3 + d] = REF_JOINTS[OWNER[i] * 3 + d] * k;
  }
  const sk = new Skel(joints);
  const bones = (o.bones || KIT).map(b => (typeof b === 'string' ? BONE[b] : b));
  const col = new Map(bones.map((b, i) => [b, i]));
  // every kit bone follows its nearest baked ancestor
  const remap = new Uint8Array(Math.max(BONES.length, ...bones.map(b => b + 1)));
  for (let i = 0; i < remap.length; i++) {
    let j = i < BONES.length ? i : 0;
    while (j >= 0 && !col.has(j)) j = PARENTS[j];
    remap[i] = col.has(i) ? col.get(i) : col.get(j) ?? 0;
  }
  const clips = {}, list = []; let rows = 0;
  for (const n of names) {
    const r = sys.lib.find(n, o.sex); if (!r) { sys.lib.warn(n); continue; }
    const c = r.clip, frames = Math.max(2, Math.round(c.dur * fps) + (c.loop ? 0 : 1));
    clips[n] = { row: rows, frames, dur: c.dur, loop: c.loop, speed: (c.m.speed || 0) * sk.k, clip: c.name };
    list.push({ r, frames, row: rows }); rows += frames;
  }
  const width = bones.length * 3, height = Math.max(1, rows), data = new Float32Array(width * height * 4);
  const pose = new Pose(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), A = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), t = new THREE.Matrix4();
  const put = (row, c, b) => {
    q.fromArray(sk.wq, b * 4); if (sk.fixed) q.multiply(A.fromArray(sk.A, b * 4));
    m.compose(p.fromArray(sk.wp, b * 3), q, one).multiply(t.makeTranslation(-sk.bind[b * 3], -sk.bind[b * 3 + 1], -sk.bind[b * 3 + 2]));
    const e = m.elements, at = (row * width + c * 3) * 4;
    for (let i = 0; i < 3; i++) { data[at + i * 4] = e[i]; data[at + i * 4 + 1] = e[4 + i]; data[at + i * 4 + 2] = e[8 + i]; data[at + i * 4 + 3] = e[12 + i]; }
  };
  for (const { r, frames, row } of list) {
    const c = r.clip;
    for (let f = 0; f < frames; f++) {
      c.sample((f / (c.loop ? frames : frames - 1)) * c.dur, pose, true, false);
      if (r.mirror) pose.mirror();
      sk.fk(sk.fit(pose));
      for (let i = 0; i < bones.length; i++) put(row + f, i, bones[i] < BONES.length ? OWNER[bones[i]] : 0);
    }
  }
  if (!rows) for (let i = 0; i < bones.length; i++) { data[i * 12] = data[i * 12 + 5] = data[i * 12 + 10] = 1; }
  const half = o.half ?? false;
  let tex;
  if (half) { const h = new Uint16Array(data.length); for (let i = 0; i < data.length; i++) h[i] = THREE.DataUtils.toHalfFloat(data[i]); tex = new THREE.DataTexture(h, width, height, THREE.RGBAFormat, THREE.HalfFloatType); }
  else tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType);
  tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true; tex.name = 'anim-crowd';
  return { texture: tex, data, width, height, bones, remap, clips, fps, skel: sk, bytes: width * height * (half ? 8 : 16), dispose() { tex.dispose(); } };
}

