// Finds close-up viewpoints in a loaded set for reviewing relief. Runs in the page.
//   graze  along a surface with relief
//   edge   across a convex edge that is cut, or worn
//   wear   a worn convex edge
//   base   where a wall meets the floor
//   sss    a surface that scatters light, seen against the light
import { Space } from '../../../games/the-matrix/relief/space.js';
import { occupy } from '../../../games/the-matrix/relief/meshes.js';

export function findViews(T, o = {}) {
  const V = T.V, R = V.R, THREE = V.THREE, X = R.ext, root = V.root, def = T.app.g.setDef;
  root.updateMatrixWorld(true);
  const anchors = Object.values(def.anchors || {}).filter(a => a?.length >= 3).map(a => new THREE.Vector3(a[0], a[1], a[2]));
  if (!anchors.length) anchors.push(new THREE.Vector3());
  const box = new THREE.Box3(); for (const a of anchors) box.expandByPoint(a); box.expandByScalar(14);
  const S = new Space(1, [box.min.x, box.min.y - 4, box.min.z, box.max.x, box.max.y, box.max.z]);
  const meshes = [];
  root.traverseVisible(m => {
    if (!m.isMesh || m.isSkinnedMesh || !m.geometry?.attributes.position) return;
    const mat = [].concat(m.material)[0]; if (!mat || mat.isShaderMaterial || mat.blending === THREE.AdditiveBlending || (mat.transparent && !mat.depthWrite)) return;
    meshes.push(m); occupy(S, m, meshes.length - 1, 20000);
  });
  const clear = (a, b) => { const d = b.clone().sub(a), l = d.length(); d.normalize(); return !S.any(a.x, a.y, a.z, d.x, d.y, d.z, l - 0.05); };
  const free = p => [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].every(d => !S.any(p.x, p.y, p.z, ...d, 0.25));
  const nearA = p => { let b = anchors[0], d = 1e9; for (const a of anchors) { const k = a.distanceTo(p); if (k < d) { d = k; b = a; } } return [b, d]; };
  const light = (p, n) => { const l = R.lightAt?.(p.toArray(), n.toArray()) || [1, 1, 1]; return l[0] * 0.2 + l[1] * 0.7 + l[2] * 0.1; };
  let seed = o.seed || 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const up = new THREE.Vector3(0, 1, 0);
  const cands = { graze: [], edge: [], base: [], wear: [], sss: [] };
  const sun = def.env?.sun?.dir ? new THREE.Vector3().fromArray(def.env.sun.dir).normalize() : null;

  meshes.forEach((m, mi) => {
    const mat = [].concat(m.material)[0], pom = X.info(mat), fin = X.finish(mat);
    if (!pom && !fin) return;
    if (o.mat && !new RegExp(o.mat).test(mat.name)) return;
    const G = X.geometry(m), g = G?.stand || m.geometry, P = g.attributes.position, I = g.index;
    const M = m.matrixWorld.clone(); if (m.isInstancedMesh) { if (!m.count) return; const t = new THREE.Matrix4(); m.getMatrixAt(0, t); M.multiply(t); }
    const nt = ((I ? I.count : P.count) / 3) | 0, A = g.attributes.rlA, B = g.attributes.rlB, Sl = g.attributes.rlS;
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], ix = [0, 0, 0];
    const n = Math.min(nt, G?.clipping ? 6000 : 500);
    for (let s = 0; s < n; s++) {
      const t = G?.clipping ? Math.floor((s * nt) / n) : Math.floor(rnd() * nt);
      for (let k = 0; k < 3; k++) { ix[k] = I ? I.getX(t * 3 + k) : t * 3 + k; v[k].fromBufferAttribute(P, ix[k]).applyMatrix4(M); }
      const e1 = v[1].clone().sub(v[0]), e2 = v[2].clone().sub(v[0]), N = e1.clone().cross(e2), area = N.length() / 2; if (area < 1e-4) continue; N.normalize();
      const c = v[0].clone().add(v[1]).add(v[2]).multiplyScalar(1 / 3);
      const [a, d] = nearA(c); if (d > 12 || c.y < a.y - 0.3 || c.y > a.y + 3) continue;
      const name = mat.name;
      if (fin?.sss > 0.2 && area > 0.02 && c.y > a.y + 0.3) cands.sss.push({ c, N, a, name, score: fin.sss * 2 + Math.min(area, 2) + (sun ? Math.abs(sun.dot(N)) : 0) - d * 0.15 + rnd() });
      if (pom && area > 0.3 && N.y > -0.5 && (N.y < 0.7 ? c.y > a.y + 0.5 && c.y < a.y + 2.2 : Math.abs(c.y - a.y) < 0.4)) cands.graze.push({ c, N, a, name, score: Math.min(pom.depth, 0.03) * 100 + Math.min(area, 6) * 0.3 - d * 0.15 + rnd() });
      if (A) for (let j = 0; j < 4; j++) {
        const ds = ix.map(i => A.getComponent(i, j)); if (Math.min(...ds) > 0.03 || Math.max(...ds) < 0.08) continue;
        const cut = Sl && Sl.getComponent(ix[0], j) * 16 < 8;
        const lo = [0, 1, 2].filter(k => ds[k] < 0.03); if (lo.length < 2) continue;
        const p = v[lo[0]].clone().lerp(v[lo[1]], 0.5), dir = v[lo[1]].clone().sub(v[lo[0]]); const len = dir.length(); if (len < 0.25) continue; dir.normalize();
        const inward = c.clone().sub(p); inward.addScaledVector(dir, -inward.dot(dir)).normalize();
        const w = B.getW(ix[0]);
        if (cut) { if (p.y > a.y + 0.3 && p.y < a.y + 2.4) cands.edge.push({ c: p, N, dir, inward, a, name, score: Math.min(pom.depth, 0.03) * 100 + Math.min(len, 2) * 0.5 - d * 0.15 + rnd() }); break; }
        else if (fin?.wear > 0.2 && w > 0.1 && w < 1.5 && p.y > a.y + 0.4 && p.y < a.y + 2) cands.wear.push({ c: p, N, dir, inward, a, name, score: fin.wear * 2 + (fin.style === 1 || fin.style === 3 || fin.style === 5 ? 1 : 0) - d * 0.2 + rnd() });
        break;
      }
      if (B && fin?.weather > 0.2 && Math.abs(N.y) < 0.3 && area > 0.4) {
        const h = B.getZ(ix[0]); if (h > 20) continue;
        const p = c.clone(); p.y = v[0].y - h + 0.6;
        if (Math.abs(p.y - 0.6 - a.y) > 0.6 || Math.min(v[0].y, v[1].y, v[2].y) > p.y) continue;
        cands.base.push({ c: p, N, a, name, score: fin.weather + Math.min(area, 4) * 0.3 - d * 0.2 + rnd() });
      }
    }
  });

  const place = (kind, k) => {
    const { c, N } = k, side = new THREE.Vector3().crossVectors(N, Math.abs(N.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : up).normalize();
    const tries = [];
    if (kind === 'graze') {
      if (N.y > 0.7) { const to = k.a.clone().sub(c).setY(0); if (to.lengthSq() < 0.01) to.set(1, 0, 0); to.normalize(); for (const r of [0, 1.2, -1.2, 2.5]) tries.push([c.clone().addScaledVector(to.clone().applyAxisAngle(up, r), 1.6).addScaledVector(N, 0.55), c.clone()]); }
      else for (const s of [1, -1]) tries.push([c.clone().addScaledVector(side, 1.7 * s).addScaledVector(N, 0.6), c.clone()]);
    } else if (kind === 'edge' || kind === 'wear') {
      if (kind === 'edge') {
        // Look across this face so the edge stands against whatever lies behind it.
        for (const [s, back, lift] of [[0.5, 0.55, 0.4], [-0.5, 0.55, 0.4], [0.15, 0.6, 0.45], [0.7, 0.4, 0.25], [-0.7, 0.4, 0.25]]) {
          const eye = c.clone().addScaledVector(k.inward, back).addScaledVector(N, lift).addScaledVector(k.dir, s);
          const through = c.clone().sub(eye).normalize(), o2 = c.clone().addScaledVector(N, 0.05).addScaledVector(k.inward, -0.06);
          if (S.any(o2.x, o2.y, o2.z, through.x, through.y, through.z, 1.2)) continue;
          // the far face must fall away from the eye
          if (through.dot(k.inward) > -0.3) continue;
          tries.push([eye, c.clone().addScaledVector(k.inward, 0.08)]);
        }
      } else {
        const out = N.clone().addScaledVector(k.inward, -0.9).normalize();
        for (const s of [0.5, -0.5, 0]) { const eye = c.clone().addScaledVector(out, 1.0).addScaledVector(k.dir, s); eye.y = Math.max(eye.y, k.a.y + 0.8); tries.push([eye, c.clone()]); }
      }
    } else if (kind === 'sss') {
      const away = sun ? sun.clone().negate().setY(0) : k.a.clone().sub(c).setY(0);
      if (away.lengthSq() < 0.01) away.set(0, 0, 1); away.normalize();
      for (const r of [0, 0.6, -0.6, 1.3, -1.3, 3.1]) { const eye = c.clone().addScaledVector(away.clone().applyAxisAngle(up, r), 1.8); eye.y = Math.max(k.a.y + 0.8, Math.min(c.y, k.a.y + 1.7)); tries.push([eye, c.clone()]); }
    } else for (const s of [0.6, -0.6, 0]) tries.push([c.clone().addScaledVector(N, 2.0).addScaledVector(side, s * 1.5).addScaledVector(up, 0.5), c.clone()]);
    for (const [eye, at] of tries) {
      const probe = kind === 'edge' || kind === 'wear' ? c.clone().addScaledVector(N, 0.06).addScaledVector(k.inward, 0.04) : kind === 'sss' ? c.clone().lerp(eye, 0.15) : c.clone().addScaledVector(N, 0.08);
      if (!free(eye) || !clear(eye, probe)) continue;
      const eyeA = k.a.clone().add(new THREE.Vector3(0, 1.5, 0));
      if (!clear(eyeA, eye)) continue;
      return { kind, name: k.name, pos: eye.toArray().map(x => +x.toFixed(2)), look: at.toArray().map(x => +x.toFixed(2)), fov: kind === 'edge' ? 45 : 50 };
    }
    return null;
  };
  const out = [];
  for (const kind of o.kinds || ['graze', 'edge', 'wear', 'base']) {
    const L = cands[kind].sort((p, q) => q.score - p.score).slice(0, 150);
    for (const k of L) k.score += Math.min(1.5, Math.log2(1 + light(k.c.clone().addScaledVector(k.N, 0.3), k.N) * 20) * 0.5);
    L.sort((p, q) => q.score - p.score);
    const got = [];
    for (const k of L) {
      if (got.some(g => g.distanceTo(k.c) < (kind === 'edge' ? 0.8 : 1.5))) continue;
      const v = place(kind, k); if (v) { out.push(v); got.push(k.c); if (got.length >= (o.per || 1)) break; }
    }
  }
  return out;
}
