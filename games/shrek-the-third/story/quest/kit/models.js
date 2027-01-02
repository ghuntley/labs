// Run-time models for props added by chapters: g.addProp(id, { model: 'q', data: { make, v } }).
import * as THREE from '../../../vendor/three.module.min.js';
import { liveRig, toObject, claimSlots, sharedGeo, lodOf, SHARED, loadModels, hasModel } from './scene.js';
import { heroPack, loadPack, heroMat } from './hero.js';
import './props.js';
import './things.js';

const geos = new Map();
function ringMesh(p) {
  const r = p.size[0] / 2, grp = new THREE.Group(), col = p.data.col || 0xff4020;
  const mk = (geo, o) => { const m = new THREE.Mesh(geo.rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide })); m.renderOrder = 5; m.position.y = 0.08; grp.add(m); return m; };
  mk(new THREE.RingGeometry(r * 0.9, r, 40), 0.9); const fill = mk(new THREE.CircleGeometry(r, 40), 0.35);
  grp.userData.update = (dt, d) => { const u = Math.max(0.02, d.u ?? 1); fill.scale.set(u, 1, u); };
  return grp;
}
const LINES = { string: ['#e8e0d0', 0.008], hair: ['#e8c060', 0.05] };
// A rope or chain between data.a and data.b: world points or actor ids, with offsets ao/bo or sockets as/bs.
function ropeMesh(V, p) {
  // Taut lines are drawn straight here; simulated ropes lag behind a fast swing.
  if (V.fx?.rope && V.R.kit && p.data.sag !== 0) {
    const d = p.data, grp = new THREE.Group(); grp.userData.fixed = true;
    // Ends are read every frame, so a chapter may move or re-tie them.
    const mk = k => () => {
      const D = p.data, e = D[k]; if (typeof e !== 'string') return e;
      const a = V.g.actor(e), o = D[k + 'o']; if (!a) return [0, -100, 0];
      return D[k + 's'] ? a : a.at(o?.[0] || 0, o?.[1] ?? a.height * 0.6, o?.[2] || 0);
    };
    const h = V.fx.rope({ from: mk('a'), to: mk('b'), fromSocket: d.as, toSocket: d.bs, kind: d.kind || (d.chain ? 'chain' : 'rope'), width: d.w ? d.w * 2 : undefined, color: d.col, slack: d.sag ?? 0.1, keep: true });
    if (h?.remove) {
      if (h.rope) grp.userData.update = () => { const P = h.rope.P, n = P.length - 3; h.rope.len = Math.max(0.1, Math.hypot(P[n] - P[0], P[n + 1] - P[1], P[n + 2] - P[2]) * (1 + (d.sag ?? 0.1) * 0.3)); };
      // add() detaches first, so only a real removal ends the rope.
      const rm = grp.removeFromParent.bind(grp); grp.removeFromParent = () => { if (grp.parent) h.remove(); return rm(); };
      return grp;
    }
  }
  const taut = p.data.sag === 0, n = taut ? 1 : 12, chain = p.data.chain, geo = new THREE.CylinderGeometry(1, 1, 1, 6, n, true).translate(0, 0.5, 0), base = geo.attributes.position.array.slice();
  const look = LINES[p.data.kind] || (chain ? ['#5a5a5e', 0.035] : ['#b89a68', 0.03]), col = p.data.col || look[0];
  const mat = V.R.kit ? V.R.material(chain ? 'iron' : 'linen', { tint: col }) : V.R.material(chain ? 'iron' : 'rope'), m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.castShadow = true;
  const grp = new THREE.Group(); grp.add(m); grp.userData.fixed = true; const w = p.data.w || look[1];
  const end = (e, o, s) => {
    if (typeof e !== 'string') return e; const a = V.g.actor(e); if (!a) return null;
    const sock = s && V.figure?.(a)?.socket?.(s); if (sock) return sock.getWorldPosition(new THREE.Vector3()).toArray();
    return a.at(o?.[0] || 0, o?.[1] ?? a.height * 0.6, o?.[2] || 0);
  };
  if (taut) {
    const A = new THREE.Vector3(), B = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    grp.userData.update = (dt, d) => {
      const a = end(d.a, d.ao, d.as), b = end(d.b, d.bo, d.bs); m.visible = !!(a && b); if (!m.visible) return;
      A.fromArray(a); B.fromArray(b).sub(A); const l = B.length() || 1e-3;
      m.position.copy(A); m.quaternion.setFromUnitVectors(Y, B.divideScalar(l)); m.scale.set(w, l, w);
    };
    grp.userData.update(0, p.data);
    return grp;
  }
  grp.userData.update = (dt, d) => {
    const a = end(d.a, d.ao), b = end(d.b, d.bo); m.visible = !!(a && b); if (!a) return; if (!b) return;
    const P = geo.attributes.position.array, sag = d.sag ?? 0.2;
    for (let i = 0; i < P.length; i += 3) { const t = base[i + 1], k = chain ? w * (1 + 0.5 * Math.sin(t * 60)) : w; P[i] = a[0] + (b[0] - a[0]) * t + base[i] * k; P[i + 1] = a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t) + base[i + 2] * k; P[i + 2] = a[2] + (b[2] - a[2]) * t + base[i + 2] * k; }
    geo.attributes.position.needsUpdate = true;
  };
  return grp;
}
export const SPECIAL = { ring: (V, p) => ringMesh(p), rope: ropeMesh };

export async function build(V, p) {
  const d = p.data || {};
  if (SPECIAL[d.make]) return SPECIAL[d.make](V, p);
  const hp = heroPack(d.hero || (d.file ? d.make : ''));
  if (hp) {
    const pack = await loadPack(V.R, hp), rig = liveRig(), key = hp + (rig ? rig.key : '');
    let e = heroMats.get(hp);
    if (!e || e.rig !== rig || e.a !== pack.a) { e?.mat.dispose(); heroMats.set(hp, e = { rig, a: pack.a, key, mat: heroMat(V.R, pack, {}, rig) }); }
    const mesh = new THREE.Mesh(pack.models.get(d.hero || d.make).geo, e.mat); mesh.castShadow = mesh.receiveShadow = true;
    return dress(mesh, d);
  }
  if (d.file && !hasModel(d.make)) await loadModels(V.R, d.file);
  const lod = lodOf(V.q), g = sharedGeo(d.make, d, lod);
  if (!g) { console.warn('no model', d.make); return new THREE.Group(); }
  const map = claimSlots(V.R, g), key = d.make + JSON.stringify(d.v ?? '') + lod + (map?.key || '');
  let proto = geos.get(key);
  if (!proto) geos.set(key, proto = toObject(V.R, g, { map }));
  const ob = proto.clone(); ob.traverse(n => { n.userData.own = false; });
  liveRig()?.apply(ob);
  return dress(ob, d);
}
const heroMats = new Map();
function dress(ob, d) {
  const grp = new THREE.Group(); grp.add(ob);
  if (d.off) ob.position.fromArray(d.off); if (d.rot) ob.rotation.set(...d.rot); if (d.s) Array.isArray(d.s) ? ob.scale.fromArray(d.s) : ob.scale.setScalar(d.s);
  if (d.spin || d.bob) { let t = 0; grp.userData.update = (dt, dd) => { t += dt; if (dd.spin) ob.rotation[dd.axis || 'y'] += dt * dd.spin; if (dd.bob) ob.position.y = (dd.off?.[1] || 0) + Math.sin(t * 3) * dd.bob; }; }
  return grp;
}
export { SHARED };
