// View side of cine.js: refits framed shots to the posed skeleton and lights the subject of each shot.
import * as THREE from '../../../vendor/three.module.min.js';
import { solve, live, aperture } from '../cine.js';
import { viewFov } from '../../../core/layout.js';
import { A } from '../tuning.js';
import { local } from '../../../core/util.js';

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
const W = (b, out) => b.getWorldPosition(out);
const mid = (a, b, out, k = 0.5) => W(a, out).lerp(W(b, v3), k);

// World position of a named body point on a posed figure.
export function pointOf(fig, part, out = new THREE.Vector3()) {
  const B = fig?.bones; if (!B?.head) return null;
  const k = (fig.height || 1.8) / 1.8;
  switch (part) {
    case 'eyes': return B.eyeL && B.eyeR ? mid(B.eyeL, B.eyeR, out) : B.head.localToWorld(out.set(0, 0.08 * k, 0.08 * k));
    case 'mouth': return B.head.localToWorld(out.set(0, 0.01 * k, 0.1 * k));
    case 'chest': return B.upperChest.localToWorld(out.set(0, 0, 0.08 * k));
    case 'belly': return B.spine.localToWorld(out.set(0, 0, 0.12 * k));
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
// { w, add: {bone: [pitch, yaw, roll]}, head: [pitch, yaw, roll], set: {bone: [x, y, z]} } in degrees.
// `add` turns a bone in the actor's frame (+pitch leans forward, +yaw turns left, +roll leans right);
// `head` aims the head outright in that frame; `set` replaces a bone's local rotation.
const bq = new THREE.Quaternion(), bp = new THREE.Quaternion(), br = new THREE.Quaternion(), be = new THREE.Euler(), bent = new Map();
const D2R = Math.PI / 180;
function bend(g, V, rdt) {
  for (const [b, m] of bent) { if (b.quaternion.equals(m.out)) b.quaternion.copy(m.in); else bent.delete(b); }
  for (const a of g.actors.values()) {
    const B = a.data?.bend; if (!B || !a.visible) continue;
    const fig = V.figure(a); if (!fig?.bones) continue;
    const st = B.now ? (B.k = B.w ?? 1) : (B.k = (B.k ?? 0) + ((B.w ?? 1) - (B.k ?? 0)) * (1 - Math.exp(-(B.rate || 6) * rdt)));
    if (st < 0.002) { if (B.w === 0) delete a.data.bend; continue; }
    fig.root.updateMatrixWorld(true); fig.root.getWorldQuaternion(br);
    const put = (b, q) => { let m = bent.get(b); if (!m) bent.set(b, m = { in: new THREE.Quaternion(), out: new THREE.Quaternion() }); else if (!b.quaternion.equals(m.out)) m.in.copy(b.quaternion); b.quaternion.slerp(q, st); m.out.copy(b.quaternion); b.updateMatrixWorld(true); };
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
  }
}

// Default subject lighting per look: key and rim strength (1 = a normally exposed face).
const MOOD = {
  'matrix-noir': { key: 0.7, rim: 1.1, color: '#e8e4cc', rimColor: '#8fd8c8' },
  'matrix-night': { key: 0.7, rim: 1.2, color: '#d8e8d8', rimColor: '#80d8c8' },
  'matrix-rain': { key: 0.75, rim: 1.3, color: '#c0e8dc', rimColor: '#60e0c8' },
  club: { key: 0.7, rim: 1.3, color: '#f0d8c0', rimColor: '#60d8b8' },
  'matrix-interior': { key: 0.3, rim: 0.4 }, office: { key: 0.3, rim: 0.5, color: '#e8f8f4', rimColor: '#a0f0e8' },
  interrogation: { key: 0.35, rim: 0.3, color: '#f4fff0' }, 'matrix-day': { key: 0.2, rim: 0.4 },
};

export function installRig(V) {
  if (V.awkRig) return V.awkRig;
  const R = V.R, cam = R.camera;
  const full = !!R.fxAddLight;
  const mk = () => (full && V.q.detail > 0 ? R.fxAddLight({ type: 'spot', pos: [0, -500, 0], target: [0, -501, 0], intensity: 0, range: 6, angle: 0.7, penumbra: 0.9, only: 'chars', volumetric: 0, radius: 0.4, priority: 4, specular: 0.35 }) : null);
  const key = mk(), rim = mk();
  let cur = null, age = 0, fix = null, fix2 = null, hidden = [];
  const P = new THREE.Vector3(), L = new THREE.Vector3(), F = new THREE.Vector3(), Rt = new THREE.Vector3(), U = new THREE.Vector3(0, 1, 0);

  const measure = (a, part, est, off, out) => {
    const fig = a && a.visible && V.figure(a); if (!fig) return null;
    fig.root.updateMatrixWorld(true);
    if (!pointOf(fig, part, out)) return null;
    let p = out.toArray(); if (off) p = local(p, a.yaw, ...off);
    const d = [p[0] - est[0], p[1] - est[1], p[2] - est[2]], l = Math.hypot(...d);
    return l > A.rigMaxFixM ? d.map(x => x * A.rigMaxFixM / l) : d;
  };
  const ease = (f, d, k) => (!f ? d : !d ? f : f.map((x, i) => x + (d[i] - x) * k));
  const off = () => { if (key) key.intensity = rim.intensity = 0; };

  function light(g, s, S) {
    if (!key) return;
    const m = { ...(MOOD[g.lookId] || { key: 0.4, rim: 0.6 }), ...(g.awk?.mood || {}), ...(s?.light || {}) };
    if (!s || s.light === false || m.off || s.h > 3.5 && !s.light) return off();
    const ex = R.fxLight?.sceneExposure || 1, unit = 2.2 / ex;
    F.subVectors(S, cam.position).normalize(); Rt.crossVectors(F, U).normalize();
    const side = m.side ?? (s.x > 0.05 ? -1 : 1), wide = clamp(s.h, 0.6, 2.5), d = 1.2 + wide * 0.6;
    const ka = (m.ang ?? 50) * Math.PI / 180 * side, ke = (m.el ?? 28) * Math.PI / 180;
    // key: swung off the lens axis toward one side
    v1.copy(F).negate().applyAxisAngle(U, ka); v1.y = 0; v1.normalize().multiplyScalar(Math.cos(ke)); v1.y = Math.sin(ke);
    key.position.copy(S).addScaledVector(v1, d); key.target.position.copy(S); key.target.position.y -= wide * 0.2;
    key.color.set(m.color || '#ffffff'); key.intensity = unit * m.key * d * d; key.distance = d + 3 + wide;
    v2.copy(F).applyAxisAngle(U, (m.rimAng ?? 40) * Math.PI / 180 * side); v2.y = 0; v2.normalize(); v2.y = 0.55; v2.normalize();
    rim.position.copy(S).addScaledVector(v2, d); rim.target.position.copy(S); rim.target.position.y -= wide * 0.25;
    rim.color.set(m.rimColor || '#d0f0ff'); rim.intensity = unit * m.rim * d * d; rim.distance = d + 3 + wide;
    key.only = rim.only = m.world ? null : 'chars'; key.specular = m.spec ?? 0.3; rim.specular = m.spec ?? 0.5;
  }

  function update(dt, rdt, g) {
    for (const f of hidden) f.root.visible = true; hidden = [];
    bend(g, V, rdt);
    g.awkAspect = cam.aspect;
    const s = live(g);
    if (!s) { cur = null; const L0 = g.awk && g.awk.gen === g.gen && g.awk.lit; if (L0 && g.cam.mode !== 'follow') { const a = g.actor(L0.who); const fig = a && V.figure(a); if (fig && pointOf(fig, 'eyes', P)) light(g, { h: L0.h || 1, x: 0, light: L0 }, P); else off(); } else off(); return; }
    const fresh = s !== cur; if (fresh) { cur = s; age = 0; fix = fix2 = null; }
    age += rdt;
    for (const a of s.hide) { const f = V.figure(a); if (f && f.root.visible) { f.root.visible = false; hidden.push(f); } }
    const k = fresh || age < A.rigSettleSec ? 1 : 1 - Math.exp(-(s.track ? (s.track === true ? 30 : s.track) : A.rigFollowK * 0.4) * rdt);
    fix = ease(fix, measure(s.a, s.part, s.S, s.off, v1), k);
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
    light(g, s, P.fromArray(S));
  }
  V.awkRig = { update, off, hook: (dt, rdt, g) => { V.awkRig.seen = true; update(dt, rdt, g); } };
  // Lights must not linger once no beat drives the rig.
  if (full) R.onBeforeRender(() => { if (!V.awkRig.seen) off(); V.awkRig.seen = false; });
  return V.awkRig;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
