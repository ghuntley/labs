// Run-time models for props added by chapters: g.addProp(id, { model: 'q', data: { make, v } }).
import * as THREE from '../../../vendor/three.module.min.js';
import { toObject, sharedGeo, lodOf, SHARED, loadModels, hasModel } from './scene.js';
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
// A rope or chain between data.a and data.b (world points), or actors named in data.from / data.to.
function ropeMesh(V, p) {
  if (V.fx?.rope && V.R.kit) {
    const d = p.data, end = (e, o, sock) => (typeof e === 'string' ? (sock ? () => V.g.actor(e) || [0, -100, 0] : () => { const a = V.g.actor(e); return a ? a.at(o?.[0] || 0, o?.[1] ?? a.height * 0.6, o?.[2] || 0) : [0, -100, 0]; }) : e);
    const grp = new THREE.Group(); grp.userData.fixed = true;
    const mk = k => (typeof d[k] === 'string' ? end(d[k], d[k + 'o'], d[k + 's']) : () => p.data[k]);
    const h = V.fx.rope({ from: mk('a'), to: mk('b'), fromSocket: d.as, toSocket: d.bs, kind: d.kind || (d.chain ? 'chain' : 'rope'), width: d.w ? d.w * 2 : undefined, color: d.col, slack: d.sag ?? 0.1, taut: d.sag === 0, keep: true });
    if (h?.remove) {
      if (h.rope && d.sag !== 0) grp.userData.update = () => { const P = h.rope.P, n = P.length - 3; h.rope.len = Math.max(0.1, Math.hypot(P[n] - P[0], P[n + 1] - P[1], P[n + 2] - P[2]) * (1 + (d.sag ?? 0.1) * 0.3)); };
      // add() detaches first, so only a real removal ends the rope.
      const rm = grp.removeFromParent.bind(grp); grp.removeFromParent = () => { if (grp.parent) h.remove(); return rm(); };
      return grp;
    }
  }
  const n = 12, chain = p.data.chain, geo = new THREE.CylinderGeometry(1, 1, 1, 5, n, true).translate(0, 0.5, 0), base = geo.attributes.position.array.slice();
  const mat = V.R.material(chain ? 'iron' : 'rope'), m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.castShadow = true;
  const grp = new THREE.Group(); grp.add(m); grp.userData.fixed = true; const w = p.data.w || (chain ? 0.035 : 0.025);
  const end = (e, o) => { if (typeof e === 'string') { const a = V.g.actor(e); return a ? a.at(o?.[0] || 0, o?.[1] ?? a.height * 0.6, o?.[2] || 0) : null; } return e; };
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
  if (d.file && !hasModel(d.make)) await loadModels(V.R, d.file);
  const lod = lodOf(V.q), key = d.make + JSON.stringify(d.v ?? '') + lod;
  let proto = geos.get(key);
  if (!proto) { const g = sharedGeo(d.make, d, lod); if (!g) { console.warn('no model', d.make); return new THREE.Group(); } geos.set(key, proto = toObject(V.R, g)); }
  const ob = proto.clone(); ob.traverse(n => { n.userData.own = false; });
  const grp = new THREE.Group(); grp.add(ob);
  if (d.off) ob.position.fromArray(d.off); if (d.rot) ob.rotation.set(...d.rot); if (d.s) Array.isArray(d.s) ? ob.scale.fromArray(d.s) : ob.scale.setScalar(d.s);
  if (d.spin || d.bob) { let t = 0; grp.userData.update = (dt, dd) => { t += dt; if (dd.spin) ob.rotation[dd.axis || 'y'] += dt * dd.spin; if (dd.bob) ob.position.y = (dd.off?.[1] || 0) + Math.sin(t * 3) * dd.bob; }; }
  return grp;
}
export { SHARED };
