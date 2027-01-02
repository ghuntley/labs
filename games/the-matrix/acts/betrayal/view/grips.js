// Pipework that braced climbers hold in the wet wall. Each hold is a fixed pipe, an upright riser or a
// cross pipe, and the arm is refitted after animation so that the fingers close around it.
import { THREE } from './core.js';

const v = () => new THREE.Vector3(), q = () => new THREE.Quaternion();
const S0 = v(), E0 = v(), W0 = v(), T = v(), D = v(), N = v(), E1 = v(), F = v(), X = v(), Y = v(), Z = v(), A = v(), B0 = v(), C0 = v(), P0 = v(), O = v();
const qa = q(), qb = q(), qh = q(), qp = q(), qt = q(), ID = q(), M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), AX = new THREE.Vector3(0, 0, 1);
const FINGERS = ['index', 'middle', 'ring', 'pinky'];
const PIPE = 0.021, R = PIPE, SKIN = 0.009;   // pipe radius and half the thickness of a finger

/** Turn a bone so that the world direction `from` becomes `to`. */
function swing(b, from, to) {
  qa.setFromUnitVectors(from, to);
  b.getWorldQuaternion(qb).premultiply(qa);
  b.quaternion.copy(b.parent.getWorldQuaternion(qp).invert().multiply(qb));
  b.updateMatrixWorld(true);
}

/** Where the pipe sits in the hand's frame, and the curl of each finger joint that lays it around the pipe. */
function wrapOf(B, s, side, R = PIPE) {
  const m = B['middle1' + s].position, c = new THREE.Vector3(m.x - side * 0.012, m.y - R - SKIN - 0.004, 0), rr = R + SKIN, curls = [];
  for (const f of FINGERS) {
    const j = [1, 2, 3].map(i => B[f + i + s]); if (j.some(b => !b)) continue;
    const len = [Math.abs(j[1].position.x), Math.abs(j[2].position.x)]; len.push(len[1] * 0.8);
    let x = j[0].position.x * side, y = j[0].position.y, ang = 0; const cx = c.x * side, cy = c.y;
    for (let i = 0; i < 3; i++) {
      // Turn the joint until its far end rests on the pipe.
      let a = 0;
      for (; a < 1.9; a += 0.03) { const t = ang + a; if (Math.hypot(x + Math.cos(t) * len[i] - cx, y - Math.sin(t) * len[i] - cy) <= rr) break; }
      a = a >= 1.9 ? (R > 0.04 ? 0.3 : 1.2) : Math.max(a, R > 0.04 ? 0.1 : i ? 0.4 : 0.15);
      ang += a; x += Math.cos(ang) * len[i]; y -= Math.sin(ang) * len[i];
      curls.push({ b: j[i], c: q().setFromAxisAngle(AX, -a * side), base: j[i].quaternion.clone(), out: new THREE.Quaternion(0, 0, 0, 0) });
    }
  }
  return { c, curls };
}

/** Returns update(g, {actorId: [rightPoint, leftPoint]}, dt). A point whose fourth entry is 1 lies on a cross pipe. */
export function grips(S) {
  const src = S.node('fg_riser'); let mat = null, iron = null;
  if (src) { src.visible = false; src.traverse(o => { if (o.isMesh) { if (/rust|iron/.test(o.material.name)) mat = o.material; else iron = o.material; } }); }
  const own = (m, c, k) => { const o = m ? m.clone() : new THREE.MeshStandardMaterial({ color: c }); Object.assign(o, o.roughnessMap ? { vertexColors: false, roughness: 1.15 } : { vertexColors: false, roughness: 0.62, metalness: 0.2 }); if (o.map) o.color.setRGB(k * 0.92, k, k * 0.95); return o; };
  const pipeMat = own(mat, 0x6a5a48, 0.85), ringMat = own(iron, 0x3a3a38, 0.3);
  // Pipe along Y, centred on the origin, with texture coordinates to scale.
  const length = L => { const t = new THREE.CylinderGeometry(R, R, L, 14, 1, true), uv = t.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.12, uv.getY(i) * L / 1.2); return t; };
  const RUN = 2.4, run = length(RUN), cross = length(1.6), stub = length(0.9), ring = new THREE.CylinderGeometry(R * 1.3, R * 1.3, 0.06, 14), elbow = new THREE.SphereGeometry(R * 1.35, 12, 8);
  const pool = new Map();
  const make = isCross => {
    const g = new THREE.Group(), H = Math.PI / 2;
    const add = (geo, m, x, y, turn = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, 0); o.rotation.z = turn; o.userData.noGI = true; o.receiveShadow = true; g.add(o); return o; };
    if (isCross) { add(cross, pipeMat, 0, 0, H); for (const x of [-0.45, 0.5]) add(ring, ringMat, x, 0, H); }
    else {
      // Long enough to leave the frame, then elbowed into the nearer wall clear of the other climbers.
      add(run, pipeMat, 0, 0); for (const y of [-0.55, 0.7]) add(ring, ringMat, 0, y);
      for (const y of [-RUN / 2, RUN / 2]) { add(elbow, ringMat, 0, y); add(stub, pipeMat, 0.45, y, H); }
    }
    S.root.add(g); return { g, cross: isCross, at: null, w: 0, base: [q(), q(), q()], out: [0, 1, 2].map(() => new THREE.Quaternion(0, 0, 0, 0)), bones: null, wrap: null };
  };
  // The animator rewrites fingers only when their pose changes, so give them back.
  const release = h => { if (h.wrap) for (const k of h.wrap.curls) if (k.b.quaternion.equals(k.out)) k.b.quaternion.copy(k.base); h.wrap = h.bones = null; };

  const fit = (h, f, a, s, p, axis, w) => {
    const B = f.bones, up = B['upperArm' + s], lo = B['foreArm' + s], hand = B['hand' + s];
    if (!up || !lo || !hand || !B['middle3' + s]) return;
    const bones = [up, lo, hand], side = s === 'L' ? 1 : -1;
    if (h.bones !== B) { release(h); h.bones = B; h.wrap = wrapOf(B, s, side, h.r); }
    // Start from the animated pose, even when the animator skipped this frame.
    bones.forEach((b, i) => { if (b.quaternion.equals(h.out[i])) b.quaternion.copy(h.base[i]); else h.base[i].copy(b.quaternion); });
    for (const k of h.wrap.curls) { if (!k.b.quaternion.equals(k.out)) k.base.copy(k.b.quaternion); k.b.quaternion.slerpQuaternions(k.base, k.c, w); k.out.copy(k.b.quaternion); }
    up.updateMatrixWorld(true);
    up.getWorldPosition(S0); lo.getWorldPosition(E0); hand.getWorldPosition(W0);
    P0.set(p[0], p[1], p[2]);
    const l1 = S0.distanceTo(E0), l2 = E0.distanceTo(W0);
    const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw); O.set(fz * side, 0, -fx * side);   // outward from the body
    // The fingers carry on from the forearm, square to the pipe, with the thumb along `axis`.
    F.subVectors(P0, S0).addScaledVector(O, -0.12); if (h.fwd) F.copy(h.fwd);
    for (let it = 0; it < 3; it++) {
      F.addScaledVector(axis, -F.dot(axis));
      if (F.lengthSq() < 1e-4) { F.set(fx, 0, fz).addScaledVector(O, -0.5); F.addScaledVector(axis, -F.dot(axis)); }
      F.normalize();
      X.copy(F).multiplyScalar(side); Z.copy(axis); Y.crossVectors(Z, X);
      qh.setFromRotationMatrix(M.makeBasis(X, Y, Z));
      T.copy(h.wrap.c).applyQuaternion(qh).negate().add(P0);
      // Two-bone reach with the elbow hanging down and a little out.
      D.subVectors(T, S0); let d = D.length() || 1e-3; D.divideScalar(d); d = Math.min(Math.max(d, 0.12), (l1 + l2) * 0.99);
      N.set(O.x * 0.3 - fx * 0.1, -1, O.z * 0.3 - fz * 0.1); N.addScaledVector(D, -N.dot(D));
      if (N.lengthSq() < 1e-4) { N.copy(O); N.addScaledVector(D, -N.dot(D)); }
      N.normalize();
      const k0 = (l1 * l1 - l2 * l2 + d * d) / (2 * d), k = Math.sqrt(Math.max(0, l1 * l1 - k0 * k0));
      E1.copy(S0).addScaledVector(D, k0).addScaledVector(N, k); T.copy(S0).addScaledVector(D, d);
      F.subVectors(T, E1).normalize();
      if (h.fwd) F.copy(h.fwd); else if (h.cross) F.set(F.x + fx * 0.35, F.y + 0.3, F.z + fz * 0.35); else F.addScaledVector(O, -0.25).add(C0.set(fx * 0.3, 0, fz * 0.3));
    }
    swing(up, B0.subVectors(E0, S0).normalize(), C0.subVectors(E1, S0).normalize());
    hand.getWorldPosition(W0);
    swing(lo, B0.subVectors(W0, E1).normalize(), C0.subVectors(T, E1).normalize());
    hand.quaternion.copy(lo.getWorldQuaternion(qp).invert().multiply(qh));
    bones.forEach((b, i) => { if (w < 1) b.quaternion.slerpQuaternions(h.base[i], qt.copy(b.quaternion), w); h.out[i].copy(b.quaternion); });
    // Share the twist along the forearm.
    const H = hand.quaternion, tl = Math.hypot(H.x, H.w) || 1; qt.set(H.x / tl, 0, 0, H.w / tl);
    for (const c of lo.children) if (c.name.startsWith('faTwist')) c.quaternion.slerpQuaternions(ID, qt, c.name[7] / 3);
    up.updateMatrixWorld(true);
  };

  const update = (g, list, dt = 0) => {
    for (const h of pool.values()) h.g.visible = false;
    if (list) for (const id in list) {
      const a = g.actors.get(id), f = a && a.visible ? S.V.figure(a) : null;
      list[id].forEach((p, i) => {
        if (!p) return;
        const s = i ? 'L' : 'R', isCross = p[3] === 1, key = id + s + (isCross ? 'x' : ''), on = a?.ik?.['hand' + s] === p;
        let h = pool.get(key); if (!h) pool.set(key, h = make(isCross));
        if (h.at !== p) { h.at = p; h.w = on ? 1 : 0; }
        h.w = Math.min(1, Math.max(0, h.w + (on ? 5 : -6) * dt));
        h.g.visible = true;
        if (isCross) h.g.position.set(0, p[1], p[2]);
        else { h.g.position.set(p[0], p[1], p[2]); h.g.rotation.y = p[0] > 0.15 ? 0 : Math.PI; }
        if (!f?.bones || h.w <= 0) { release(h); return; }
        // On a cross pipe the thumb points in toward the body.
        if (isCross) A.set(a.pos[0] > p[0] ? 1 : -1, 0, 0); else A.copy(UP);
        fit(h, f, a, s, p, A, h.w);
      });
    }
    for (const h of pool.values()) if (!h.g.visible && h.wrap) release(h);
  };
  // Hands closed around another body: `by` holds `on` by the throat and `on` clutches the wrists.
  const body = [0, 1, 2, 3].map(i => ({ r: i < 2 ? 0.062 : 0.03, fwd: v(), base: [q(), q(), q()], out: [0, 1, 2].map(() => new THREE.Quaternion(0, 0, 0, 0)), bones: null, wrap: null }));
  const n0 = v(), n1 = v(), ax = v(), fw = v(), sd = v(), pt = v(), w0 = v(), w1 = v(), ax2 = v(), P3 = [0, 0, 0];
  update.hold = (g, o) => {
    const a = o && g.actors.get(o.by), b = o && g.actors.get(o.on), fa = a && S.V.figure(a), fb = b && S.V.figure(b);
    if (!fa?.bones?.neck || !fb?.bones?.neck) { for (const h of body) if (h.wrap) { h.base.forEach((k, i) => { const bn = h.bones[['upperArm', 'foreArm', 'hand'][i] + h.s]; if (bn.quaternion.equals(h.out[i])) bn.quaternion.copy(k); }); release(h); } return; }
    fb.bones.neck.getWorldPosition(n0); fb.bones.head.getWorldPosition(n1);
    ax.subVectors(n1, n0).normalize(); fw.set(Math.sin(a.yaw), 0, Math.cos(a.yaw)); sd.set(fw.z, 0, -fw.x);   // sd: the holder's left
    for (let i = 0; i < 2; i++) {
      const h = body[i], k = i ? 1 : -1; h.s = i ? 'L' : 'R';
      pt.lerpVectors(n0, n1, o.up ?? 0.45).addScaledVector(sd, k * (o.apart ?? 0.012)).addScaledVector(fw, o.fwd ?? 0);
      h.fwd.copy(fw).multiplyScalar(o.reach ?? 0.9).addScaledVector(sd, k * (o.out ?? 0.45)).normalize();
      fit(h, fa, a, h.s, pt.toArray(P3), ax, 1);
    }
    for (let i = 0; i < 2; i++) {
      const h = body[2 + i], other = i ? 'R' : 'L'; h.s = i ? 'L' : 'R';
      fa.bones['foreArm' + other].getWorldPosition(w0); fa.bones['hand' + other].getWorldPosition(w1);
      ax2.subVectors(w1, w0).normalize(); pt.lerpVectors(w0, w1, 0.62);
      h.fwd.set(0, 1, 0).addScaledVector(sd, i ? -0.8 : 0.8).normalize();
      fit(h, fb, b, h.s, pt.toArray(P3), ax2, 1);
    }
  };
  update.mats = [pipeMat, ringMat];
  update.dispose = () => { for (const o of [run, cross, stub, ring, elbow, pipeMat, ringMat]) o.dispose(); };
  return update;
}
