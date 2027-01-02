// View side of cine.js: refits framed shots to the posed skeleton and lights the subject of each shot.
import * as THREE from '../../../vendor/three.module.min.js';
import { solve, live, aperture } from '../cine.js';
import { viewFov } from '../../../core/layout.js';
import { A } from '../tuning.js';
import { local } from '../../../core/util.js';
import { economise } from './economy.js';

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
const W = (b, out) => b.getWorldPosition(out);
const mid = (a, b, out, k = 0.5) => W(a, out).lerp(W(b, v3), k);

// The frame of a posed torso, read from joint positions so twisted bones do not matter.
export function torso(fig) {
  const B = fig.bones, P = b => b.getWorldPosition(new THREE.Vector3());
  const hip = P(B.hips), up = P(B.neck).sub(hip).normalize(), left = P(B.upperArmL).sub(P(B.upperArmR));
  const out = new THREE.Vector3().crossVectors(left, up).normalize(); left.crossVectors(up, out);
  return { hip, up, out, left };
}
// The skin over a figure's navel, found once per body and kept in the hips' frame.
const navels = new WeakMap();
function navelOf(fig) {
  let n = navels.get(fig); if (n) return n;
  const B = fig.bones, k = (fig.height || 1.8) / 1.8, T = torso(fig);
  const from = T.hip.clone().addScaledVector(T.up, 0.15 * k);
  n = B.hips.worldToLocal(from.clone().addScaledVector(T.out, 0.12 * k));
  const skins = []; fig.root.traverse(o => { if (o.isSkinnedMesh && o.visible && !o.material?.transparent && !/hair|lash|eye|head|mouth|glass|awkGarment/i.test(o.name)) skins.push(o); });
  if (!skins.length) return n;
  for (const o of skins) o.computeBoundingSphere();
  const ray = new THREE.Raycaster(from.clone().addScaledVector(T.out, 0.5), T.out.clone().negate(), 0, 0.6);
  let hit = null; try { hit = ray.intersectObjects(skins, false)[0]; } catch { /* keep the estimate */ }
  if (hit) { n = B.hips.worldToLocal(hit.point.clone()); navels.set(fig, n); }
  return n;
}

// World position of a named body point on a posed figure.
export function pointOf(fig, part, out = new THREE.Vector3()) {
  const B = fig?.bones; if (!B?.head) return null;
  const k = (fig.height || 1.8) / 1.8;
  switch (part) {
    case 'eyes': return B.eyeL && B.eyeR ? mid(B.eyeL, B.eyeR, out) : B.head.localToWorld(out.set(0, 0.08 * k, 0.08 * k));
    case 'mouth': return B.head.localToWorld(out.set(0, 0.01 * k, 0.1 * k));
    case 'chest': return B.upperChest.localToWorld(out.set(0, 0, 0.08 * k));
    case 'belly': return B.spine.localToWorld(out.set(0, 0, 0.12 * k));
    case 'navel': return B.hips.localToWorld(out.copy(navelOf(fig)));
    case 'neck': return W(B.neck, out);
    case 'wristR': return W(B.handR, out);
    case 'wristL': return W(B.handL, out);
    case 'armR': return W(B.upperArmR, out);
    case 'armL': return W(B.upperArmL, out);
    case 'elbowR': return W(B.foreArmR, out);
    case 'elbowL': return W(B.foreArmL, out);
    case 'kneeR': return W(B.shinR, out);
    case 'kneeL': return W(B.shinL, out);
    case 'hips': case 'body': return W(B.hips, out);
    case 'handR': return B.handR.localToWorld(out.set(-0.08 * k, -0.02, 0));
    case 'handL': return B.handL.localToWorld(out.set(0.08 * k, -0.02, 0));
    case 'hands': mid(B.handL, B.handR, out); return out;
    case 'bladeL': { // back of the left shoulder, where a tattoo would sit
      const t = fig.root.getObjectByName('awkTattoo'); if (t) return W(t, out);
      mid(B.upperArmL, B.upperChest, out, 0.38); return out.addScaledVector(v3.set(0, 0, -1).transformDirection(B.upperChest.matrixWorld), 0.1 * k);
    }
    case 'shoulderL': return mid(B.upperArmL, B.foreArmL, out, 0.25);
    case 'shoulderR': return mid(B.upperArmR, B.foreArmR, out, 0.25);
    case 'feet': return mid(B.footL, B.footR, out);
    default: return B[part] ? W(B[part], out) : null;
  }
}

// Staging adjustments laid over the animated pose, read from actor.data.bend:
// { w, add: {bone: [pitch, yaw, roll]}, head: [pitch, yaw, roll], set: {bone: [x, y, z]}, reach, hand, curl, jaw } in degrees.
// `add` turns a bone in the actor's frame (+pitch leans forward, +yaw turns left, +roll leans right);
// `head` aims the head outright in that frame; `set` replaces a bone's local rotation.
// `reach: {R: {who, part, off, at, w, elbow}}` lays a palm on a point of a posed body (or a world point `at`); `legL`/`legR` place an ankle.
// `hand: {R: {dir, palm}}` aims the fingers and the palm; `curl: {R: [index, middle, ring, pinky]}` bends fingers.
// `grip: {R: [thumb, index, middle, ring, pinky, spread, oppose, drop]}` shapes the whole hand for close-ups.
// Offsets and directions are [right, up, forward] in the frame of the actor they refer to.
const bq = new THREE.Quaternion(), bf = new THREE.Quaternion(), bp = new THREE.Quaternion(), br = new THREE.Quaternion(), be = new THREE.Euler(), bent = new Map();
const D2R = Math.PI / 180;
const inFrame = (fig, [r, u, f], out) => out.set(-r, u, f).applyQuaternion(fig.root.quaternion);
const S0 = new THREE.Vector3(), S1 = new THREE.Vector3(), S2 = new THREE.Vector3(), S3 = new THREE.Vector3(), S4 = new THREE.Vector3(), S5 = new THREE.Vector3(), S6 = new THREE.Vector3();
const bm = new THREE.Matrix4();
// Two-bone solve that brings the palm of one arm to a world point. Returns the new world rotations.
const LIMB = { L: ['upperArmL', 'foreArmL', 'handL'], R: ['upperArmR', 'foreArmR', 'handR'], legL: ['thighL', 'shinL', 'footL'], legR: ['thighR', 'shinR', 'footR'] };
function solveArm(fig, side, target, pole, out) {
  const [U, F, H] = (LIMB[side] || []).map(n => fig.bones[n]); if (!U || !F || !H) return null;
  const leg = side.length > 1, a = W(U, S0), b = W(F, S1), c = W(H, S2), l1 = a.distanceTo(b), l2 = b.distanceTo(c), k = (fig.height || 1.8) / 1.8;
  const to = S3.subVectors(target, a); let d = to.length(); if (d < 1e-4) return null; to.divideScalar(d);
  d = clamp(d - (leg ? 0 : 0.07 * k), 0.08, (l1 + l2) * 0.995);
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const p = pole ? inFrame(fig, pole, S4) : leg ? inFrame(fig, [0, 1, 0.5], S4) : inFrame(fig, [side === 'R' ? 0.5 : -0.5, -1, -0.3], S4).addScaledVector(S5.subVectors(b, a), 1.5);
  p.addScaledVector(to, -p.dot(to)).normalize();
  const e = S5.copy(a).addScaledVector(to, along).addScaledVector(p, h), w = S6.copy(a).addScaledVector(to, d);
  const q1 = new THREE.Quaternion().setFromUnitVectors(b.clone().sub(a).normalize(), e.clone().sub(a).normalize());
  const f0 = c.clone().sub(b).normalize().applyQuaternion(q1), q2 = new THREE.Quaternion().setFromUnitVectors(f0, w.clone().sub(e).normalize());
  out.u = U.getWorldQuaternion(new THREE.Quaternion()).premultiply(q1); out.f = F.getWorldQuaternion(new THREE.Quaternion()).premultiply(q1).premultiply(q2);
  return out;
}
function handAim(fig, side, { dir, palm }) {
  const x = inFrame(fig, dir, new THREE.Vector3()).normalize(), y = inFrame(fig, palm, new THREE.Vector3()).negate();
  if (side === 'R') x.negate();
  const z = new THREE.Vector3().crossVectors(x, y).normalize(); y.crossVectors(z, x);
  return new THREE.Quaternion().setFromRotationMatrix(bm.makeBasis(x, y, z));
}
// One hand shaped joint by joint, in the same terms the animator uses.
const FING = ['index', 'middle', 'ring', 'pinky'], FAN = [0.22, 0.04, -0.12, -0.3];
function grip(fig, side, c, put) {
  const s = side === 'R' ? -1 : 1, B = fig.bones, [tc, , , , , spread, opp, drop = 1] = c, ax = (q, x, y, z) => { const a = Math.hypot(x, y, z); return a < 1e-6 ? q.identity() : q.setFromAxisAngle(S1.set(x / a, y / a, z / a), a); };
  const down = (0.15 + opp * 0.75 + tc * 0.35) * drop, fwd = (spread - 0.3) * 0.5 - opp * 0.55 - tc * 0.25, roll = 0.3 + opp * 0.9;
  if (B['thumb1' + side]) put(B['thumb1' + side], bq.setFromEuler(be.set(0, -fwd * s, -down * s, 'XYZ')).multiply(ax(bf, 0.8 * roll, -0.1 * roll * s, 0.6 * roll * s)));
  [0.7, 1].forEach((k, j) => { const b = B['thumb' + (j + 2) + side], a = tc * k; if (b) put(b, ax(bq, 0.55 * a, 0.25 * a * s, -0.8 * a * s)); });
  FING.forEach((f, i) => {
    const k = c[i + 1], J = [1.45 * k * (0.55 + 0.45 * k), 1.75 * Math.min(1, k * (1.25 - 0.25 * k)), 1.15 * k];
    J.forEach((a, n) => { const b = B[f + (n + 1) + side]; if (!b) return; bq.setFromAxisAngle(S0.set(0, 0, 1), -a * s); if (!n) bq.premultiply(bf.setFromAxisAngle(S0.set(0, 1, 0), -FAN[i] * (spread - 0.15) * (1 - k * 0.8) * s)); put(b, bq); });
  });
}
let bentAt = -1;
// Apply this frame's staging adjustments. Set views call it early when they attach things to posed bodies.
export function bend(g, V, rdt) {
  if (bentAt === g.realTime) rdt = 0; bentAt = g.realTime;
  for (const [b, m] of bent) { if (b.quaternion.equals(m.out)) b.quaternion.copy(m.in); else bent.delete(b); }
  // Forget bones that are no longer adjusted, so finished figures can be collected.
  if (bent.size && rdt) for (const [b, m] of bent) if (m.at !== undefined && Math.abs(g.realTime - m.at) > 1) bent.delete(b);
  for (const a of g.actors.values()) {
    const B = a.data?.bend; if (!B || !a.visible) continue;
    if (B.tick) B.tick(B, g.realTime);
    const fig = V.figure(a); if (!fig?.bones) continue;
    if (B.jaw) { fig.setFace?.({ jaw: B.jaw, surprise: 0.6 }); fig.setMouth?.(B.jaw, 'A'); }
    const st = B.now ? (B.k = B.w ?? 1) : (B.k = (B.k ?? 0) + ((B.w ?? 1) - (B.k ?? 0)) * (1 - Math.exp(-(B.rate || 6) * rdt)));
    if (st < 0.002) { if (B.w === 0) delete a.data.bend; continue; }
    fig.root.updateMatrixWorld(true); fig.root.getWorldQuaternion(br);
    const put = (b, q) => { let m = bent.get(b); if (!m) bent.set(b, m = { in: new THREE.Quaternion(), out: new THREE.Quaternion() }); else if (!b.quaternion.equals(m.out)) m.in.copy(b.quaternion); m.at = g.realTime; b.quaternion.slerp(q, st); m.out.copy(b.quaternion); b.updateMatrixWorld(true); };
    const keep = b => { if (!bent.has(b)) bent.set(b, { in: b.quaternion.clone(), out: b.quaternion.clone() }); };
    for (const n in B.add || {}) {
      const b = fig.bones[n]; if (!b) continue; const [x, y, z] = B.add[n]; keep(b);
      b.parent.getWorldQuaternion(bp); b.getWorldQuaternion(bq);
      const d = new THREE.Quaternion().setFromEuler(be.set(x * D2R, y * D2R, z * D2R, 'YXZ')).premultiply(br).multiply(br.clone().invert());
      put(b, bp.invert().multiply(bq.premultiply(d)));
    }
    if (B.head && fig.bones.head) {
      const [x, y, z] = B.head, want = new THREE.Quaternion().setFromEuler(be.set(x * D2R, y * D2R, z * D2R, 'YXZ')).premultiply(br);
      for (const [n, k] of [['neck', 0.5], ['head', 1]]) {
        const b = fig.bones[n]; if (!b) continue; keep(b);
        b.parent.getWorldQuaternion(bp); b.getWorldQuaternion(bq).slerp(want, k);
        put(b, bp.invert().multiply(bq));
      }
    }
    for (const n in B.set || {}) { const b = fig.bones[n]; if (!b) continue; const [x, y, z] = B.set[n]; keep(b); put(b, bq.setFromEuler(be.set(x * D2R, y * D2R, z * D2R, 'YXZ'))); }
    const world = (b, q, w = 1) => { keep(b); b.parent.getWorldQuaternion(bp); bp.invert().multiply(q); if (w < 1) bp.copy(b.quaternion).slerp(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q), w); put(b, bp); };
    for (const s in B.reach || {}) {
      const R = B.reach[s], w = R.w ?? 1; if (w <= 0.01) continue;
      let t = R.at ? new THREE.Vector3().fromArray(R.at) : null;
      if (!t) { const o = R.who ? V.figure(R.who) : fig; if (!o) continue; o.root.updateMatrixWorld(true); t = pointOf(o, R.part || 'chest', new THREE.Vector3()); if (!t) continue; if (R.off) t.add(inFrame(o, R.off, new THREE.Vector3())); }
      else if (R.off) t.add(inFrame(fig, R.off, new THREE.Vector3()));
      const q = solveArm(fig, s, t, R.elbow, {}); if (!q) continue;
      world(fig.bones[LIMB[s][0]], q.u, w); world(fig.bones[LIMB[s][1]], q.f, w);
    }
    for (const s in B.hand || {}) { const b = fig.bones['hand' + s]; if (b) world(b, handAim(fig, s, B.hand[s]), B.hand[s].w ?? B.reach?.[s]?.w ?? 1); }
    for (const s in B.grip || {}) grip(fig, s, B.grip[s], (b, q) => { keep(b); put(b, q); });
    for (const s in B.curl || {}) ['index', 'middle', 'ring', 'pinky'].forEach((f, i) => {
      const c = B.curl[s][i]; if (c === undefined || c === null) return;
      [1.45, 1.75, 1.15].forEach((j, n) => { const b = fig.bones[f + (n + 1) + s]; if (!b) return; keep(b); put(b, bq.setFromAxisAngle(S0.set(0, 0, 1), j * c * (s === 'R' ? 1 : -1))); });
    });
  }
}

// Default subject lighting per look: key and rim strength (1 = a normally exposed face). Keys sit well off
// the lens axis so that half of each face falls away.
const MOOD = {
  'matrix-noir': { key: 0.6, rim: 1.2, color: '#e4e8d0', rimColor: '#8fd8c8' },
  'matrix-night': { key: 0.6, rim: 1.3, color: '#d8e8d8', rimColor: '#80d8c8' },
  'matrix-rain': { key: 0.65, rim: 1.4, color: '#c0e8dc', rimColor: '#60e0c8' },
  club: { key: 0.55, rim: 1.5, color: '#d8e8d0', rimColor: '#60d8b8' },
  'matrix-interior': { key: 0.3, rim: 0.4 }, office: { key: 0.3, rim: 0.5, color: '#e8f8f4', rimColor: '#a0f0e8' },
  interrogation: { key: 0.3, rim: 0.3, color: '#f4fff0' }, 'matrix-day': { key: 0.2, rim: 0.4 },
};

// How faces sit in a scene's light: { level, balance, tint: [r, g, b], lift }, on a shot's light, g.awk or its mood. The cast draws every face toward
// one brightness and neutral colour; a dark, strongly coloured room asks for less of that. The cast rewrites
// these values before each frame. What it wrote is kept, so a second call never compounds and the values
// go back as soon as no beat asks for them.
let skin = null, skinBase = null, skinOut = null;
function seatFaces(o) {
  if (!skin?.uSkinG?.value || !skin.uSkinC?.value || !skin.uEyeG?.value) return;
  const U3 = [skin.uSkinG.value, skin.uSkinC.value, skin.uEyeG.value], [s, c, e] = U3;
  if (skinOut && U3.every((u, i) => u.equals(skinOut[i]))) U3.forEach((u, i) => u.copy(skinBase[i]));
  skinOut = null;
  if (!o) return;
  skinBase = U3.map(u => u.clone());
  if (o.level) s.x *= o.level;
  if (o.balance !== undefined) s.w *= o.balance;
  if (o.lift) e.w = 1 + (e.w - 1) * o.lift;
  if (o.tint) { const [r, g, b] = o.tint; c.x *= r; c.y *= g; c.z *= b; e.x *= 1 + (r - 1) * 0.6; e.y *= 1 + (g - 1) * 0.6; e.z *= 1 + (b - 1) * 0.6; }
  skinOut = U3.map(u => u.clone());
}

export function installRig(V) {
  if (V.awkRig) return V.awkRig;
  const R = V.R, cam = R.camera;
  const full = !!R.fxAddLight;
  const mk = () => (full && V.q.detail > 0 ? R.fxAddLight({ type: 'spot', pos: [0, -500, 0], target: [0, -501, 0], intensity: 0, range: 6, angle: 0.7, penumbra: 0.9, only: 'chars', volumetric: 0, radius: 0.25, priority: 4, specular: 0.35 }) : null);
  const key = mk(), rim = mk();
  // Lamps a shot brings with it, as a film crew relights between setups: [{ from, at, k, angle, soft, color,
  // only, shadow, rel, range }]. `k` 1 lights a surface at `at` normally. With `rel`, from and at are
  // [right, up, toward the lens] offsets from the subject. Read from light.lamps, g.awk.lamps or mood.lamps.
  const lamps = key ? [0, 1, 2].map(() => R.fxAddLight({ type: 'spot', pos: [0, -500, 0], target: [0, -501, 0], intensity: 0, range: 8, angle: 0.5, penumbra: 0.7, volumetric: 0, radius: 0.1, priority: 5 })) : [];
  let cur = null, age = 0, fix = null, fix2 = null, hidden = [];
  const P = new THREE.Vector3(), L = new THREE.Vector3(), F = new THREE.Vector3(), Rt = new THREE.Vector3(), U = new THREE.Vector3(0, 1, 0);

  const measure = (a, part, est, off, out, max = A.rigMaxFixM) => {
    const fig = a && a.visible && V.figure(a); if (!fig) return null;
    fig.root.updateMatrixWorld(true);
    if (!pointOf(fig, part, out)) return null;
    let p = out.toArray(); if (off) p = local(p, a.yaw, ...off);
    const d = [p[0] - est[0], p[1] - est[1], p[2] - est[2]], l = Math.hypot(...d);
    return l > max ? d.map(x => x * max / l) : d;
  };
  const ease = (f, d, k) => (!f ? d : !d ? f : f.map((x, i) => x + (d[i] - x) * k));
  const off = () => { if (key) key.intensity = rim.intensity = 0; };
  const dark = () => { for (const l of lamps) l.intensity = 0; };
  const Fw = new THREE.Vector3(), Rw = new THREE.Vector3();
  function place(list, S) {
    if (!lamps.length) return;
    const unit = 2.2 / (R.fxLight?.sceneExposure || 1);
    if (list?.length && S) { Fw.subVectors(S, cam.position); Fw.y = 0; Fw.normalize(); Rw.crossVectors(Fw, U); }
    lamps.forEach((l, i) => {
      const d = list?.[i]; if (!d || d.rel && !S) { l.intensity = 0; return; }
      const put = (o, p) => (d.rel ? o.copy(S).addScaledVector(Rw, p[0]).addScaledVector(U, p[1]).addScaledVector(Fw, -p[2]) : o.fromArray(p));
      put(l.position, d.from); put(l.target.position, d.at || (d.rel ? [0, 0, 0] : [d.from[0], d.from[1] - 1, d.from[2]])); l.target.updateMatrixWorld();
      const dist = Math.max(0.3, l.position.distanceTo(l.target.position));
      l.color.set(d.color || '#ffffff'); l.angle = d.angle ?? 0.5; l.penumbra = d.soft ?? 0.7; l.distance = d.range ?? dist * 2.2 + 1;
      l.only = d.only || null; l.specular = d.spec ?? 0.6; l.radius = d.radius ?? 0.1; l.castShadow = !!d.shadow && V.q.detail > 1;
      l.intensity = unit * (d.k ?? 1) * dist * dist;
    });
  }

  function light(g, s, S) {
    if (!key) return;
    const m = { ...(MOOD[g.lookId] || { key: 0.4, rim: 0.6 }), ...(g.awk?.mood || {}), ...(s?.light || {}) };
    if (!s || s.light === false || m.off || s.h > 3.5 && !s.light) return off();
    const ex = R.fxLight?.sceneExposure || 1, unit = 2.2 / ex;
    F.subVectors(S, cam.position).normalize(); Rt.crossVectors(F, U).normalize();
    const side = m.side ?? (s.x > 0.05 ? -1 : 1), wide = clamp(s.h, 0.6, 2.5), d = 1.2 + wide * 0.6;
    const ka = (m.ang ?? A.keyAngleDeg) * Math.PI / 180 * side, ke = (m.el ?? A.keyElevDeg) * Math.PI / 180;
    // key: swung off the lens axis toward one side
    v1.copy(F).negate().applyAxisAngle(U, ka); v1.y = 0; v1.normalize().multiplyScalar(Math.cos(ke)); v1.y = Math.sin(ke);
    // `from` ties the key to the source that motivates it, such as a monitor or a window.
    if (m.from) v1.fromArray(m.from).sub(S).normalize();
    key.position.copy(S).addScaledVector(v1, d); key.target.position.copy(S); key.target.position.y -= wide * 0.2;
    key.color.set(m.color || '#ffffff'); key.intensity = unit * m.key * d * d; key.distance = d + (m.reach ?? 3 + wide);
    v2.copy(F).applyAxisAngle(U, (m.rimAng ?? 40) * Math.PI / 180 * side); v2.y = 0; v2.normalize(); v2.y = 0.55; v2.normalize();
    rim.position.copy(S).addScaledVector(v2, d); rim.target.position.copy(S); rim.target.position.y -= wide * 0.25;
    rim.color.set(m.rimColor || '#d0f0ff'); rim.intensity = unit * m.rim * d * d; rim.distance = d + (m.reach ?? 3 + wide);
    key.only = rim.only = m.world ? null : 'chars'; key.specular = m.spec ?? 0.3; rim.specular = m.spec ?? 0.5;
  }

  function update(dt, rdt, g) {
    for (const f of hidden) f.root.visible = true; hidden = [];
    bend(g, V, rdt); economise(V);
    const s = live(g);
    const st = g.awk && g.awk.gen === g.gen ? g.awk : null, base = st && g.cam.mode !== 'follow' ? st.lamps || st.mood?.lamps : null;
    if (!s) { cur = null; const L0 = st && st.lit; if (L0 && (g.cam.mode !== 'follow' || L0.follow)) { const a = g.actor(L0.who); const fig = a && V.figure(a); if (fig && pointOf(fig, L0.part || 'eyes', P)) { light(g, { h: L0.h || 1, x: 0, light: L0 }, P); place(L0.lamps || base, P); } else { off(); place(base); } } else { off(); place(base); } return; }
    const fresh = s !== cur; if (fresh) { cur = s; age = 0; fix = fix2 = null; }
    age += rdt;
    for (const a of s.hide) { const f = V.figure(a); if (f && f.root.visible) { f.root.visible = false; hidden.push(f); } }
    const k = fresh || age < A.rigSettleSec ? 1 : 1 - Math.exp(-(s.track ? (s.track === true ? 30 : s.track) : A.rigFollowK * 0.4) * rdt);
    fix = ease(fix, measure(s.a, s.part, s.S, s.off, v1, s.fixMax), k);
    if (s.other) fix2 = ease(fix2, measure(s.other, s.part2, s.O, s.off2, v1), k);
    const S = fix ? s.S.map((x, i) => x + fix[i]) : s.S, O = s.O && fix2 ? s.O.map((x, i) => x + fix2[i]) : s.O;
    const r = solve(s, S, O, s.u || 0, cam.aspect), c = g.cam, sh = V.settings?.shake ?? 1, sw = V.settings?.motion ?? 1;
    if (c.blend) { // keep the engine's blend, shifted by the correction
      const r0 = solve(s, s.S, s.O, s.u || 0, cam.aspect); cam.position.x += r.pos[0] - r0.pos[0]; cam.position.y += r.pos[1] - r0.pos[1]; cam.position.z += r.pos[2] - r0.pos[2];
    } else {
      cam.position.set(r.pos[0] + c.shake[0] * sh, r.pos[1] + c.shake[1] * sh, r.pos[2]);
      cam.up.set(0, 1, 0); cam.lookAt(L.fromArray(r.look)); cam.rotateZ(r.roll * sw + c.shake[2] * sh);
      const fov = viewFov(r.fov, cam.aspect);
      if (Math.abs(cam.fov - fov) > 1e-3) { cam.fov = fov; cam.updateProjectionMatrix(); }
    }
    cam.updateMatrixWorld();
    // A clean single shot from inside or behind the partner drops the partner, as a film crew would.
    if (s.clean && !s.hide.includes(s.clean)) {
      const o = s.clean.pos, dx = S[0] - cam.position.x, dz = S[2] - cam.position.z, l2 = dx * dx + dz * dz || 1, u = ((o[0] - cam.position.x) * dx + (o[2] - cam.position.z) * dz) / l2;
      const off = Math.hypot(o[0] - cam.position.x - dx * u, o[2] - cam.position.z - dz * u);
      if (fresh) s.cut = u < 0.8 && u > -0.4 && off < 0.42;
      if (s.cut) { const f = V.figure(s.clean); if (f && f.root.visible) { f.root.visible = false; hidden.push(f); } }
    }
    c.focus = r.focus; c.aperture = aperture(s.soft, r.focus, r.fov);
    light(g, s, P.fromArray(S)); place(s.light?.lamps || base, P);
  }
  // `late` on a set view runs once the camera and poses for the frame are final.
  V.awkRig = { update, off, hook: (dt, rdt, g) => { V.awkRig.seen = true; update(dt, rdt, g); V.set?.late?.(dt, rdt, g); } };
  // Lights must not linger once no beat drives the rig.
  if (full) {
    R.onBeforeRender(() => { if (!V.awkRig.seen) { off(); dark(); } V.awkRig.seen = false; });
    import('../../../cast/exposure.js').then(m => { skin = m.EXPOSURE; R.onBeforeRender(() => { const g = V.g, s = g?.awk; seatFaces(s && s.gen === g.gen ? live(g)?.light?.faces || s.faces || s.mood?.faces : null); }); }).catch(() => {});
  }
  return V.awkRig;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
