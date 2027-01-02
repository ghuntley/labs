// View side of cine.js: refits framed shots to the posed skeleton and lights the subject of each shot.
import * as THREE from '../../../vendor/three.module.min.js';
import { solve, live, aperture } from '../cine.js';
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
    case 'shoulderL': return mid(B.upperArmL, B.foreArmL, out, 0.25);
    case 'shoulderR': return mid(B.upperArmR, B.foreArmR, out, 0.25);
    case 'feet': return mid(B.footL, B.footR, out);
    default: return B[part] ? W(B[part], out) : null;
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
    const s = live(g);
    if (!s) { cur = null; const L0 = g.awk && g.awk.gen === g.gen && g.awk.lit; if (L0 && g.cam.mode !== 'follow') { const a = g.actor(L0.who); const fig = a && V.figure(a); if (fig && pointOf(fig, 'eyes', P)) light(g, { h: L0.h || 1, x: 0, light: L0 }, P); else off(); } else off(); return; }
    const fresh = s !== cur; if (fresh) { cur = s; age = 0; fix = fix2 = null; }
    age += rdt;
    for (const a of s.hide) { const f = V.figure(a); if (f && f.root.visible) { f.root.visible = false; hidden.push(f); } }
    const k = fresh || age < A.rigSettleSec ? 1 : 1 - Math.exp(-(s.track ? (s.track === true ? 30 : s.track) : A.rigFollowK * 0.4) * rdt);
    fix = ease(fix, measure(s.a, s.part, s.S, s.off, v1), k);
    if (s.other) fix2 = ease(fix2, measure(s.other, s.part2, s.O, s.off2, v1), k);
    const S = fix ? s.S.map((x, i) => x + fix[i]) : s.S, O = s.O && fix2 ? s.O.map((x, i) => x + fix2[i]) : s.O;
    const r = solve(s, S, O, s.u || 0), c = g.cam, sh = V.settings?.shake ?? 1, sw = V.settings?.motion ?? 1;
    if (c.blend) { // keep the engine's blend, shifted by the correction
      const r0 = solve(s, s.S, s.O, s.u || 0); cam.position.x += r.pos[0] - r0.pos[0]; cam.position.y += r.pos[1] - r0.pos[1]; cam.position.z += r.pos[2] - r0.pos[2];
    } else {
      cam.position.set(r.pos[0] + c.shake[0] * sh, r.pos[1] + c.shake[1] * sh, r.pos[2]);
      cam.up.set(0, 1, 0); cam.lookAt(L.fromArray(r.look)); cam.rotateZ(r.roll * sw + c.shake[2] * sh);
      const fov = cam.aspect < 1.2 ? Math.min(100, r.fov * (1 + (1.2 - cam.aspect) * 0.75)) : r.fov;
      if (Math.abs(cam.fov - fov) > 1e-3) { cam.fov = fov; cam.updateProjectionMatrix(); }
    }
    cam.updateMatrixWorld();
    c.focus = r.focus; c.aperture = aperture(s.soft, r.focus, r.fov);
    light(g, s, P.fromArray(S));
  }
  V.awkRig = { update, off, hook: (dt, rdt, g) => { V.awkRig.seen = true; update(dt, rdt, g); } };
  // Lights must not linger once no beat drives the rig.
  if (full) R.onBeforeRender(() => { if (!V.awkRig.seen) off(); V.awkRig.seen = false; });
  return V.awkRig;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
