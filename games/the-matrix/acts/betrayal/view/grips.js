// Pipework fitted to braced hands in the wet wall. A stub runs through each fist along the knuckles,
// turns outward and joins a riser, so the hold looks gripped however the arm happens to lie.
import { THREE } from './core.js';

/** Returns update(g, {actorId: [rightPoint, leftPoint]}). */
export function grips(S) {
  const src = S.node('fg_riser'); let mat = null;
  if (src) { src.visible = false; src.traverse(o => { if (o.isMesh && !mat) mat = o.material; }); }
  mat = mat ? mat.clone() : new THREE.MeshStandardMaterial();
  Object.assign(mat, { vertexColors: false, roughness: 0.7, metalness: 0.3 }); mat.color.setRGB(1.0, 1.0, 1.0); if (!mat.map) mat.color.set(0x8a7460);
  const tube = new THREE.CylinderGeometry(0.024, 0.024, 1, 12, 1, true), knot = new THREE.SphereGeometry(0.034, 10, 8);
  const pool = new Map(), UP = new THREE.Vector3(0, 1, 0), v = () => new THREE.Vector3();
  const I = v(), P = v(), C = v(), A = v(), O = v(), E = v(), F = v(), D = v(), Q = v(), R = v();
  const span = (m, a, b) => { D.subVectors(b, a); const l = D.length() || 1e-3; m.position.addVectors(a, b).multiplyScalar(0.5); m.scale.set(1, l, 1); m.quaternion.setFromUnitVectors(UP, D.divideScalar(l)); };
  const make = () => {
    const g = new THREE.Group();
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(i < 3 ? tube : knot, mat); m.userData.noGI = true; m.receiveShadow = true; g.add(m); }
    S.root.add(g); return { g, at: null, c: v(), ax: v(), fit: false };
  };
  const update = (g, list) => {
    for (const h of pool.values()) h.g.visible = false;
    if (!list) return;
    for (const id in list) {
      const a = g.actors.get(id), B = a && S.V.figure(a)?.bones;
      list[id].forEach((p, i) => {
        if (!p) return;
        const s = i ? 'L' : 'R', key = id + s; let h = pool.get(key); if (!h) pool.set(key, h = make());
        h.g.visible = true;
        if (h.at !== p) { h.at = p; h.fit = false; h.c.fromArray(p); h.ax.set(1, 0, 0); }
        const t = a?.ik?.['hand' + s];
        if (t === p && B?.['index1' + s] && B['middle3' + s]) {
          B['index1' + s].getWorldPosition(I); B['pinky1' + s].getWorldPosition(P);
          B['middle1' + s].getWorldPosition(C).add(B['middle3' + s].getWorldPosition(Q)).add(B['hand' + s].getWorldPosition(Q)).multiplyScalar(1 / 3);
          A.subVectors(I, P).normalize();
          if (C.distanceTo(Q.fromArray(p)) < 0.2) {
            if (!h.fit || h.c.distanceTo(C) > 0.1) { h.c.copy(C); h.ax.copy(A); h.fit = true; } else { h.c.lerp(C, 0.25); h.ax.lerp(A, 0.15).normalize(); }
          }
        }
        // Lead the stub away from the body.
        O.set(h.c.x - (a ? a.pos[0] : 0), 0, h.c.z - (a ? a.pos[2] : 0)); if (O.lengthSq() < 1e-4) O.set(1, 0, 0); O.normalize();
        A.copy(h.ax); if (A.x * O.x + A.z * O.z < 0) A.negate();
        const [stub, link, riser, k0, k1, k2] = h.g.children;
        const high = a && p[1] - a.pos[1] > a.height * 0.95;
        link.visible = riser.visible = k0.visible = k1.visible = k2.visible = !high;
        if (high) {
          // Overhead, the pipe crosses the whole shaft, kept nearly level to clear the face.
          if (Math.abs(A.x) < 0.5) A.x = A.x < 0 ? -0.5 : 0.5;
          A.y = Math.max(-0.12, Math.min(0.12, A.y)); A.z = Math.max(-0.6, Math.min(0.6, A.z)); A.normalize();
          const wall = x => (x - h.c.x) / A.x;
          span(stub, E.copy(h.c).addScaledVector(A, wall(-0.7)), F.copy(h.c).addScaledVector(A, wall(0.7)));
          return;
        }
        E.copy(h.c).addScaledVector(A, -0.1); F.copy(h.c).addScaledVector(A, 0.2);
        R.set(O.x < 0 ? -0.3 : 0.6, F.y, F.z);
        span(stub, E, F); span(link, F, R); k0.position.copy(F); k1.position.copy(R); k2.position.copy(E); k2.scale.setScalar(0.85);
        span(riser, E.set(R.x, 4.5, R.z), F.set(R.x, 27, R.z));
      });
    }
  };
  update.dispose = () => { tube.dispose(); knot.dispose(); mat.dispose(); };
  return update;
}
