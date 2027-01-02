// Props whose look is driven every frame: crowds and ropes.
export async function crowd(V, p) {
  const d = p.data, n = Math.max(1, Math.round(d.n * (V.q.crowd ?? 1)));
  const c = await V.people.crowd(n, { kind: d.kind, area: d.area, y: d.y || 0, mood: d.mood, face: d.face });
  const g = new V.THREE.Group(); if (!c?.object) return g;
  g.add(c.object); let m = d.mood; c.mood?.(m);
  g.userData.fixed = true;
  g.userData.update = (dt, data) => { if (data.mood !== m) { m = data.mood; c.mood?.(m); } c.update?.(dt); };
  g.addEventListener('removed', () => c.dispose?.());
  return g;
}
const end = e => (typeof e === 'function' ? e() : e.uid ? e.chest : e.pos || e);
export function rope(V, p) {
  const T = V.THREE, d = p.data, g = new T.Group(), n = d.n || 1, seg = d.sag ? 8 : 1;
  const geo = new T.CylinderGeometry(1, 1, 1, 5, 1, true).translate(0, 0.5, 0), mat = new T.MeshStandardMaterial({ color: d.color, roughness: 0.9 });
  const mesh = new T.InstancedMesh(geo, mat, n * seg); mesh.frustumCulled = false; g.add(mesh);
  const a = new T.Vector3(), b = new T.Vector3(), u = new T.Vector3(), v = new T.Vector3(), dir = new T.Vector3(), Y = new T.Vector3(0, 1, 0), q = new T.Quaternion(), m = new T.Matrix4(), sc = new T.Vector3();
  g.userData.fixed = true;
  const pt = (t, o, k) => { o.lerpVectors(a, b, t); o.y -= (d.sag || 0) * 4 * t * (1 - t); if (n > 1) { const an = (k / n) * 6.283; o.x += Math.cos(an) * d.spread * (0.4 + t); o.z += Math.sin(an) * d.spread * (0.4 + t); } return o; };
  g.userData.update = () => {
    a.fromArray(end(d.a)); b.fromArray(end(d.b)); let i = 0;
    for (let k = 0; k < n; k++) for (let s = 0; s < seg; s++) { pt(s / seg, u, k); pt((s + 1) / seg, v, k); dir.subVectors(v, u); const l = dir.length() || 1e-3; q.setFromUnitVectors(Y, dir.divideScalar(l)); mesh.setMatrixAt(i++, m.compose(u, q, sc.set(d.width, l, d.width))); }
    mesh.instanceMatrix.needsUpdate = true;
  };
  g.userData.update();
  return g;
}
