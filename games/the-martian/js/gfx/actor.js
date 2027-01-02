// Skinned characters with cross-faded motion capture.
import * as THREE from './three.js';
import { pack, tex, geometry, pbr, cfg } from './assets.js';
import { patch, variant } from './shade.js';
import { T } from '../../core/tuning.js';

// who -> [body, display name, role]
export const CAST = {
  watney: ['watney', 'Mark Watney', 'Botanist, Ares 3'], lewis: ['lewis', 'Melissa Lewis', 'Commander, Ares 3'], martinez: ['martinez', 'Rick Martinez', 'Pilot'],
  johanssen: ['johanssen', 'Beth Johanssen', 'Sysop'], vogel: ['vogel', 'Alex Vogel', 'Chemist'], beck: ['beck', 'Chris Beck', 'Flight surgeon'],
  venkat: ['venkat', 'Venkat Kapoor', 'Director of Mars Operations'], teddy: ['teddy', 'Teddy Sanders', 'NASA Administrator'], annie: ['annie', 'Annie Montrose', 'Media relations'],
  mindy: ['mindy', 'Mindy Park', 'SatCon'], bruce: ['bruce', 'Bruce Ng', 'Director, JPL'], mitch: ['mitch', 'Mitch Henderson', 'Flight director'],
  rich: ['rich', 'Rich Purnell', 'Astrodynamicist'], cathy: ['cathy', 'Cathy Warner', 'CNN anchor'],
  chuck: ['mitch', 'Chuck', 'NASA engineer'], morris: ['teddy', 'Morris', 'NASA engineer'], reporter: ['rich', 'Reporter', ''],
  tim: ['rich', 'Tim', 'JPL engineer'], jack: ['mitch', 'Jack Trevor', 'JPL software'], jpl: [null, 'JPL', ''], norm: ['rich', 'Norm Toshi', 'JPL'],
  maurice: ['teddy', 'Maurice Stein', 'Pad leader'], keller: ['mitch', 'Dr. Keller', 'Ares 3 flight surgeon'],
  guo: ['bruce', 'Guo Ming', 'Director, CNSA'], zhu: ['teddy', 'Zhu Tao', 'Under Director, CNSA'], su: ['rich', 'Su Bin Bao', 'Translator'],
  robert: [null, 'Robert Lewis', 'On the line'], helena: [null, 'Helena Vogel', 'On the line'], marissa: [null, 'Marissa Martinez', 'On the line'], dad: [null, "Johanssen's father", 'On the line'],
  randall: ['rich', 'Randall Carter', 'Martian meteorologist'], control: [null, 'Launch Control', ''], lander: [null, 'Pathfinder', ''], narr: [null, '', ''],
};
const FEMALE = new Set(['lewis', 'johanssen', 'annie', 'mindy', 'cathy']);
export const nameOf = (w) => CAST[w]?.[1] ?? w;

let RIG = null;
export async function loadRig() {
  if (RIG) return RIG;
  const A = await pack('c/anim.bin');
  const clips = {};
  for (const k in A.clips) {
    const c = A.clips[k], q = A.buf[k + '.q'], nb = A.bones.length, out = new Float32Array(q.length);
    for (let b = 0; b < nb; b++) for (let i = 0; i < 4; i++) for (let f = 0; f < c.n; f++) out[(f * nb + b) * 4 + i] = q[(b * 4 + i) * c.n + f] / 4096;
    clips[k] = { ...c, q: out, r: A.buf[k + '.r'], dur: c.n / c.fps };
  }
  RIG = { bones: A.bones, parent: A.parent, clips, index: Object.fromEntries(A.bones.map((b, i) => [b, i])) };
  return RIG;
}

const bodies = new Map();
function body(name) {
  if (!bodies.has(name)) bodies.set(name, (async () => {
    await loadRig();
    const P = await pack(`c/${name}.bin`), geo = geometry(P, P.mesh);
    let mats;
    if (P.suit) mats = [await pbr('c/suit', true, {}, { rim: 0.8, wear: 0.5 })];
    else {
      const [map, nrm, mask] = await Promise.all([tex(`c/${name}.webp`), P.normal && cfg.normals ? tex(`c/${name}_n.webp`, { srgb: false }) : null, tex(`c/${name}_m.webp`, { srgb: false })]);
      // light scatters under skin and glows through ears and fingers; cloth keeps a soft sheen
      const skin = patch(new THREE.MeshStandardMaterial({ map, normalMap: nrm, roughness: 0.62, metalness: 0 }), {
        key: 'skin', rim: 1, sss: 1, trans: 0.8, scatter: [1, 0.36, 0.22], uniforms: { tK: { value: mask } },
        pars: 'uniform sampler2D tK; vec3 skinK;',
        light: `reflectedLight.indirectDiffuse += material.diffuseColor * 0.04;
          { float sh = 1.0 - clamp(dot(normal, geometryViewDir), 0.0, 1.0); reflectedLight.indirectDiffuse += reflectedLight.indirectDiffuse * sh * sh * sh * 0.8 * (1.0 - skinK.r); }`,
        frag: (f) => f.replace('#include <roughnessmap_fragment>', 'skinK = texture2D(tK, vMapUv).rgb; tmSSS = skinK.r; tmThin = skinK.b; float roughnessFactor = skinK.g;'),
      });
      const hair = patch(new THREE.MeshStandardMaterial({ map, roughness: 0.55, alphaTest: 0.4, side: THREE.DoubleSide }), { key: 'hair', rim: 0.8, sss: 0.4, trans: 0.3, scatter: [1, 0.7, 0.5] });
      geo.addGroup(0, P.solid, 0);
      if (geo.index.count > P.solid) geo.addGroup(P.solid, geo.index.count - P.solid, 1);
      mats = [skin, hair];
    }
    const P3 = [], Q = [];
    for (let i = 0; i < RIG.bones.length; i++) { P3.push(new THREE.Vector3().fromArray(P.P, i * 3)); Q.push(new THREE.Quaternion().fromArray(P.Q, i * 4).normalize()); }
    const I = RIG.index, leg = P3[I['L Thigh']].distanceTo(P3[I['L Calf']]) + P3[I['L Calf']].distanceTo(P3[I['L Foot']]);
    return { name, geo, mats, P: P3, Q, leg, suit: !!P.suit };
  })());
  return bodies.get(name);
}

const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion(), va = new THREE.Vector3(), vb = new THREE.Vector3();

export class Actor {
  static async create(who, { suit = false, tint } = {}) {
    const name = suit ? 'suit' : CAST[who]?.[0] || who;
    return new Actor(await body(name), who, tint);
  }
  constructor(B, who, tint) {
    this.B = B; this.who = who; this.g = FEMALE.has(B.name) ? 'f_' : 'm_';
    const nb = (this.nb = RIG.bones.length);
    this.bones = RIG.bones.map((n) => { const b = new THREE.Bone(); b.name = n; return b; });
    this.bones.forEach((b, i) => {
      const p = RIG.parent[i];
      if (p < 0) { b.position.copy(B.P[i]); b.quaternion.copy(B.Q[i]); return; }
      const inv = B.Q[p].clone().invert();
      b.position.copy(B.P[i]).sub(B.P[p]).applyQuaternion(inv); b.quaternion.copy(inv).multiply(B.Q[i]);
      this.bones[p].add(b);
    });
    let mat = B.mats.length > 1 ? B.mats : B.mats[0];
    if (tint) { mat = variant(B.mats[0]); mat.userData.U.uTint.value.set(...tint); }
    this.mesh = new THREE.SkinnedMesh(B.geo, mat);
    this.mesh.add(this.bones[0]); this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(this.bones));
    this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    this.root = new THREE.Group(); this.inner = new THREE.Group(); this.inner.add(this.mesh); this.root.add(this.inner);
    this.cur = null; this.prev = null; this.fade = 1; this.fadeDur = 0.25; this.rate = 1;
    this.pose = new Float32Array(nb * 4); this.pose2 = new Float32Array(nb * 4);
    this.look = 0; this.lookT = 0; this.lean = 0; this.hold = 0; this.holdT = 0;
    this.play('idle', 0);
  }
  clip(n) { return RIG.clips[this.g + n] || RIG.clips['m_' + n] || RIG.clips.m_idle; }
  bone(n) { return this.bones[RIG.index[n]]; }
  play(n, fade = 0.3, offset) {
    if (this.cur?.name === n) return;
    const c = this.clip(n);
    if (this.cur && fade > 0) { this.snap = this.pose.slice(); this.snapR = this.bones[0].position.clone(); this.fade = 0; this.fadeDur = fade; } else this.fade = 1;
    this.cur = { name: n, c, t: offset ?? (c.speed ? 0 : Math.random() * c.dur) };
    if (fade === 0) this.update(0);
  }
  get anim() { return this.cur.name; }
  sample(st, out, root) {
    const c = st.c, f = ((st.t * c.fps) % c.n + c.n) % c.n, i = f | 0, j = (i + 1) % c.n, u = f - i, nb = this.nb;
    for (let b = 0; b < nb; b++) {
      qa.fromArray(c.q, (i * nb + b) * 4); qb.fromArray(c.q, (j * nb + b) * 4);
      qa.slerp(qb, u).toArray(out, b * 4);
    }
    root.fromArray(c.r, i * 3).lerp(vb.fromArray(c.r, j * 3), u).multiplyScalar(this.B.leg / c.leg);
  }
  // Choose a gait for a ground speed.
  loco(speed, hurt) {
    if (speed < 0.25) { this.play(this.idle || 'idle', 0.25); this.rate = 1; return; }
    const n = hurt ? 'limp' : speed > 2.3 ? 'run' : 'walk';
    this.play(n, 0.2);
    this.rate = Math.min(2.2, Math.max(0.6, speed / (this.cur.c.speed * (this.B.leg / this.cur.c.leg))));
  }
  // Rotate a bone about an axis given in character space.
  twist(name, axis, ang) {
    if (!ang) return;
    const i = RIG.index[name]; qc.identity();
    const chain = []; for (let p = RIG.parent[i]; p >= 0; p = RIG.parent[p]) chain.push(p);
    for (let k = chain.length - 1; k >= 0; k--) qc.multiply(this.bones[chain[k]].quaternion);
    qa.setFromAxisAngle(axis, ang);
    qb.copy(qc).invert().multiply(qa).multiply(qc);
    this.bones[i].quaternion.premultiply(qb);
  }
  update(dt) {
    const st = this.cur; st.t += dt * this.rate;
    this.sample(st, this.pose, va);
    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / this.fadeDur); const u = this.fade * this.fade * (3 - 2 * this.fade);
      for (let b = 0; b < this.nb; b++) { qa.fromArray(this.snap, b * 4); qb.fromArray(this.pose, b * 4); qa.slerp(qb, u).toArray(this.pose, b * 4); }
      va.lerpVectors(this.snapR, va, u);
    }
    for (let b = 0; b < this.nb; b++) this.bones[b].quaternion.fromArray(this.pose, b * 4);
    this.bones[0].position.copy(va);
    const k = 1 - Math.exp(-6 * dt);
    this.look += (this.lookT - this.look) * k; this.hold += (this.holdT - this.hold) * k;
    if (Math.abs(this.look) > 0.01) { this.twist('Neck', Y, this.look * 0.4); this.twist('Head', Y, this.look * 0.6); }
    if (this.lean) this.twist('Spine1', X, this.lean);
    if (this.hold > 0.01) { // arms forward around a carried load
      for (const s of ['L', 'R']) { this.aim(`${s} UpperArm`, `${s} Forearm`, vb.set(s === 'L' ? 0.15 : -0.15, -0.8, 0.55), this.hold); this.aim(`${s} Forearm`, `${s} Hand`, vb.set(s === 'L' ? -0.25 : 0.25, 0.1, 1), this.hold); }
    }
    if (this.talk) {
      if (this.voice) { this.jaw = (this.jaw || 0) + (this.voice() - (this.jaw || 0)) * (1 - Math.exp(-28 * dt)); this.twist('MJaw', X, this.jaw * T.voiceJawRad); }
      else this.twist('MJaw', X, (Math.sin(this.cur.t * 13) * 0.5 + 0.5) * (Math.sin(this.cur.t * 3.1) > -0.3 ? 0.07 : 0));
    }
    this.extra?.(this, dt);
  }
  worldQ(i, out) { out.identity(); const ch = []; for (let p = i; p >= 0; p = RIG.parent[p]) ch.push(p); for (let k = ch.length - 1; k >= 0; k--) out.multiply(this.bones[ch[k]].quaternion); return out; }
  // Swing a bone so that the segment to its child points along dir (character space).
  aim(a, b, dir, w) {
    const i = RIG.index[a], j = RIG.index[b];
    const W = this.worldQ(i, new THREE.Quaternion()), P = this.worldQ(RIG.parent[i], new THREE.Quaternion());
    const cur = this.bones[j].position.clone().applyQuaternion(W).normalize();
    const d = new THREE.Quaternion().setFromUnitVectors(cur, dir.clone().normalize());
    const target = P.invert().multiply(d.multiply(W));
    this.bones[i].quaternion.slerp(target, w);
  }
  dispose() { this.mesh.skeleton.dispose(); this.root.removeFromParent(); }
}
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
