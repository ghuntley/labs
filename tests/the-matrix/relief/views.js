// Finds close-up viewpoints in a loaded set for reviewing relief. Runs in the page.
//   graze  along a surface with relief
//   edge   across a convex edge or a curve whose outline is cut
//   wear   a worn convex edge
//   base   where a wall meets the floor
//   sss    a surface that scatters light, seen against the light
import { Space } from '../../../games/the-matrix/relief/space.js';
import { occupy } from '../../../games/the-matrix/relief/meshes.js';

export function findViews(T, o = {}) {
  const V = T.V, R = V.R, THREE = V.THREE, X = R.ext, root = V.root, def = T.app.g.setDef;
  root.updateMatrixWorld(true);
  const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const anchors = Object.values(def.anchors || {}).filter(a => a?.length >= 3).map(a => vec(a[0], a[1], a[2]));
  if (!anchors.length) anchors.push(vec());
  const box = new THREE.Box3(); for (const a of anchors) box.expandByPoint(a); box.expandByScalar(o.far || 16);
  const S = new Space(1, [box.min.x, box.min.y - 4, box.min.z, box.max.x, box.max.y, box.max.z]);
  const meshes = [];
  root.traverseVisible(m => {
    if (!m.isMesh || m.isSkinnedMesh || !m.geometry?.attributes.position) return;
    const mat = [].concat(m.material)[0]; if (!mat || mat.isShaderMaterial || mat.blending === THREE.AdditiveBlending || (mat.transparent && !mat.depthWrite)) return;
    meshes.push(m); occupy(S, m, meshes.length - 1, 20000);
  });
  const cast = (a, d, l) => S.ray(a.x, a.y, a.z, d.x, d.y, d.z, l);
  const clear = (a, b) => { const d = b.clone().sub(a), l = d.length(); d.normalize(); return !S.any(a.x, a.y, a.z, d.x, d.y, d.z, l - 0.05); };
  const free = p => [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].every(d => !S.any(p.x, p.y, p.z, ...d, 0.2));
  const nearA = p => { let b = anchors[0], d = 1e9; for (const a of anchors) { const k = a.distanceToSquared(p); if (k < d) { d = k; b = a; } } return [b, Math.sqrt(d)]; };
  const light = (p, n) => { const l = R.lightAt?.(p.toArray(), n.toArray()) || [1, 1, 1]; return l[0] * 0.2 + l[1] * 0.7 + l[2] * 0.1; };
  let seed = o.seed || 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const up = vec(0, 1, 0);
  const cands = { graze: [], edge: [], base: [], wear: [], sss: [] };
  const st = R.sys?.state, sun = st?.sunDir && st.sunI > 0.3 && !st.interior ? st.sunDir.clone().normalize() : null;
  const lamps = (R.sys?.lights?.active || []).filter(l => l.r > 0 && l.c);
  const sunlit = (p, n) => !!sun && sun.dot(n) > 0.15 && !S.any(p.x + n.x * 0.1, p.y + n.y * 0.1, p.z + n.z * 0.1, sun.x, sun.y, sun.z, 25);
  const lampFor = p => { let best = null, w = 0; for (const l of lamps) { const q = vec(l.x, l.y, l.z), d = q.distanceTo(p); if (d > l.r || d < 0.2) continue; const e = (l.c[0] + l.c[1] + l.c[2]) / (1 + d * d); if (e > w) { w = e; best = q; } } return best; };
  const reachE = o.far ? o.far - 2 : 14, highE = o.high || 3;
  const want = new Set(o.kinds || ['graze', 'edge', 'wear', 'base']);

  meshes.forEach(m => {
    const mat = [].concat(m.material)[0], pom = X.info(mat), fin = X.finish(mat);
    if (!pom && !fin) return;
    if (o.mat && !new RegExp(o.mat).test(mat.name)) return;
    const G = X.geometry(m), g = G?.stand || m.geometry, P = g.attributes.position, I = g.index;
    const cutting = !!G?.clipping && !!pom;
    const M = m.matrixWorld.clone();
    if (m.isInstancedMesh) {
      // the instance nearest to where play happens
      if (!m.count) return; const t = new THREE.Matrix4(); let best = 1e9, at = null;
      for (let i = 0; i < Math.min(m.count, 200); i++) { m.getMatrixAt(i, t); t.premultiply(m.matrixWorld); const d = nearA(vec().setFromMatrixPosition(t))[1]; if (d < best) { best = d; at = t.clone(); } }
      if (at) M.copy(at);
    }
    const nt = ((I ? I.count : P.count) / 3) | 0, A = g.attributes.rlA, B = g.attributes.rlB, Sl = g.attributes.rlS, K = g.attributes.rlK, K2 = g.attributes.rlK2;
    const v = [vec(), vec(), vec()], ix = [0, 0, 0];
    const n = Math.min(nt, cutting && want.has('edge') ? 40000 : 1500);
    const name = mat.name, depth = pom ? Math.min(pom.depth, 0.03) : 0;
    for (let s = 0; s < n; s++) {
      const t = n === nt ? s : cutting ? Math.floor((s * nt) / n) : Math.floor(rnd() * nt);
      for (let k = 0; k < 3; k++) { ix[k] = I ? I.getX(t * 3 + k) : t * 3 + k; v[k].fromBufferAttribute(P, ix[k]).applyMatrix4(M); }
      const e1 = v[1].clone().sub(v[0]), e2 = v[2].clone().sub(v[0]), N = e1.clone().cross(e2), area = N.length() / 2; if (area < 1e-4) continue; N.normalize();
      // On large triangles take a point near play instead of their distant centre.
      let c = v[0].clone().add(v[1]).add(v[2]).multiplyScalar(1 / 3);
      let [a, d] = nearA(c);
      if (area > 2 && d > 3) {
        const tri = new THREE.Triangle(v[0], v[1], v[2]), q = vec();
        const goal = anchors[Math.floor(rnd() * anchors.length)].clone(); goal.y += 1.2;
        tri.closestPointToPoint(goal, q); q.lerp(c, 0.15);
        const [a2, d2] = nearA(q); if (d2 < d) { c = q; a = a2; d = d2; }
      }
      const h = c.y - a.y;
      if (want.has('sss') && fin?.sss > 0.2 && area > 0.005 && d < 12 && h > 0.4 && h < 3.2) cands.sss.push({ c, N, a, name, score: fin.sss * 2 + fin.thin + Math.min(area, 1) - d * 0.15 + rnd() });
      if (want.has('graze') && pom && area > 0.2 && d < 12 && N.y > -0.5 && (N.y < 0.7 ? h > 0.6 && h < 2 : Math.abs(h) < 0.4)) cands.graze.push({ c, N, a, name, score: depth * 120 + Math.min(area, 6) * 0.3 - d * 0.15 + rnd() });
      if (want.has('edge') && cutting && K && K.getW(ix[0]) > 0.3 && K2.getY(ix[0]) > 1 && d < reachE && h > 0.3 && h < highE && Math.abs(N.y) < 0.5)
        cands.edge.push({ c, N, a, name, round: true, score: depth * 120 - d * 0.1 + rnd() });
      if (A && (want.has('wear') || (want.has('edge') && cutting))) for (let j = 0; j < 4; j++) {
        const cut = cutting && Sl && Sl.getComponent(ix[0], j) * 16 < 8;
        if (cut ? !want.has('edge') : !want.has('wear')) continue;
        const ds = ix.map(i => A.getComponent(i, j)), lo0 = Math.min(...ds), hi0 = Math.max(...ds);
        // Bevelled faces start a little inside the line where their planes meet.
        if (lo0 > 0.07 || hi0 - lo0 < 0.08) continue;
        const lo = [0, 1, 2].filter(k => ds[k] < lo0 + 0.01); if (lo.length !== 2) continue;
        const p0 = v[lo[0]], p1 = v[lo[1]], dir = p1.clone().sub(p0), len = dir.length(); if (len < 0.2) continue; dir.normalize();
        const far = v[[0, 1, 2].find(k => !lo.includes(k))];
        const inward = far.clone().sub(p0); inward.addScaledVector(dir, -inward.dot(dir)); const reach = inward.length(); inward.normalize();
        const w = B.getW(ix[0]);
        const parts = Math.min(8, Math.max(1, Math.floor(len / 1.5)));
        for (let q = 0; q < parts; q++) {
          const p = p0.clone().lerp(p1, (q + 0.5) / parts), [pa, pd] = nearA(p), ph = p.y - pa.y;
          if (cut) { if (pd < reachE && ph > 0.15 && ph < highE) cands.edge.push({ c: p, N, dir, inward, reach, a: pa, name, score: depth * 120 + Math.min(len, 2) * 0.6 + Math.min(reach, 1) - pd * 0.1 + rnd() }); }
          else if (fin?.wear > 0.2 && w > 0.1 && w < 2 && pd < 12 && ph > 0.4 && ph < 1.8) cands.wear.push({ c: p, N, dir, inward, reach, a: pa, name, score: fin.wear * 2 + (fin.style === 1 || fin.style === 3 || fin.style === 5 ? 1 : 0) - pd * 0.2 + rnd() });
        }
      }
      if (want.has('base') && B && fin?.weather > 0.2 && Math.abs(N.y) < 0.3 && area > 0.4 && d < 12) {
        const hb = B.getZ(ix[0]); if (hb > 20) continue;
        const p = c.clone(); p.y = v[0].y - hb + 0.6;
        if (Math.abs(p.y - 0.6 - a.y) > 0.6 || Math.min(v[0].y, v[1].y, v[2].y) > p.y) continue;
        cands.base.push({ c: p, N, a, name, score: fin.weather + Math.min(area, 4) * 0.3 - d * 0.2 + rnd() });
      }
    }
  });

  // Whether the first thing seen along eye->at is the surface itself.
  const sees = (eye, at, tol) => { const d = at.clone().sub(eye), l = d.length(); d.normalize(); const t = cast(eye, d, l + tol); return t >= 0 && t > l - tol; };

  const place = (kind, k) => {
    const { c, N } = k, side = vec().crossVectors(N, Math.abs(N.y) > 0.9 ? vec(1, 0, 0) : up).normalize();
    const tries = [];
    let fov = 50;
    if (kind === 'graze') {
      if (N.y > 0.7) { const to = k.a.clone().sub(c).setY(0); if (to.lengthSq() < 0.01) to.set(1, 0, 0); to.normalize(); for (const r of [0, 1.2, -1.2, 2.5]) tries.push([c.clone().addScaledVector(to.clone().applyAxisAngle(up, r), 1.5).addScaledVector(N, 0.55), c.clone(), c]); }
      else for (const s of [1, -1]) tries.push([c.clone().addScaledVector(side, 1.5 * s).addScaledVector(N, 0.55), c.clone(), c]);
    } else if (kind === 'edge' && k.round) {
      fov = 40;
      for (const s of [1, -1]) {
        const eye = c.clone().addScaledVector(side, 0.9 * s).addScaledVector(N, 0.03);
        const through = c.clone().sub(eye).normalize();
        if (S.any(c.x + N.x * 0.05, c.y, c.z + N.z * 0.05, through.x, through.y, through.z, 1)) continue;
        tries.push([eye, c.clone().addScaledVector(N, -0.08), c.clone().addScaledVector(side, 0.05 * s)]);
      }
    } else if (kind === 'edge') {
      // Look across this face so the edge stands against whatever lies behind it.
      fov = 40;
      const back = Math.max(0.4, Math.min(0.6, k.reach + 0.2));
      for (const [s, b, lift] of [[0.45, 1, 0.4], [-0.45, 1, 0.4], [0.1, 1, 0.5], [0.6, 0.7, 0.3], [-0.6, 0.7, 0.3], [0.2, 0.8, 0.7], [0.5, 0.6, 0.5], [-0.5, 0.6, 0.5]]) {
        const eye = c.clone().addScaledVector(k.inward, back * b).addScaledVector(N, lift).addScaledVector(k.dir, s);
        if (eye.y < k.a.y + 0.2) continue;
        const through = c.clone().sub(eye).normalize(), o2 = c.clone().addScaledVector(N, 0.04).addScaledVector(k.inward, -0.08);
        if (through.dot(k.inward) > -0.3) continue;
        if (S.any(o2.x, o2.y, o2.z, through.x, through.y, through.z, 0.6)) continue;
        tries.push([eye, c.clone().addScaledVector(k.inward, 0.08), c.clone().addScaledVector(k.inward, Math.min(0.12, k.reach * 0.5))]);
      }
    } else if (kind === 'wear') {
      const out = N.clone().addScaledVector(k.inward, -0.9).normalize();
      for (const s of [0.4, -0.4, 0]) { const eye = c.clone().addScaledVector(out, 0.9).addScaledVector(k.dir, s); eye.y = Math.max(eye.y, k.a.y + 0.8, c.y + 0.1); tries.push([eye, c.clone()]); }
    } else if (kind === 'sss') {
      const L = st?.sunDir && st.sunI > 0.3 ? st.sunDir.clone() : lampFor(c)?.sub(c).normalize() || c.clone().sub(k.a).normalize();
      const away = L.clone().negate().setY(0); if (away.lengthSq() < 0.01) away.set(0, 0, 1); away.normalize();
      for (const r of [0, 0.6, -0.6, 1.3, -1.3]) { const eye = c.clone().addScaledVector(away.clone().applyAxisAngle(up, r), 1.6); eye.y = Math.max(k.a.y + 0.8, Math.min(c.y, k.a.y + 1.7)); tries.push([eye, c.clone()]); }
    } else for (const s of [0.6, -0.6, 0]) tries.push([c.clone().addScaledVector(N, 2.0).addScaledVector(side, s * 1.5).addScaledVector(up, 0.5), c.clone()]);
    for (const [eye, at, on] of tries) {
      if (!free(eye)) continue;
      if (on) { if (!sees(eye, on, kind === 'graze' ? 0.04 : 0.1)) continue; }
      else {
        const probe = kind === 'wear' ? c.clone().addScaledVector(N, 0.06).addScaledVector(k.inward, 0.04) : kind === 'sss' ? c.clone().lerp(eye, 0.2) : c.clone().addScaledVector(N, 0.08);
        if (!clear(eye, probe)) continue;
      }
      if (!o.far && !clear(k.a.clone().add(vec(0, 1.5, 0)), eye)) continue;
      return { kind, name: k.name, pos: eye.toArray().map(x => +x.toFixed(2)), look: at.toArray().map(x => +x.toFixed(2)), fov };
    }
    return null;
  };
  const out = [];
  for (const kind of want) {
    const L = cands[kind].sort((p, q) => q.score - p.score);
    // Thin out crowded candidates before judging their light.
    const cells = new Set(), few = [];
    for (const k of L) { const key = k.name + k.c.toArray().map(x => Math.round(x / 0.7)).join() + k.N.toArray().map(Math.round).join(); if (cells.has(key)) continue; cells.add(key); few.push(k); if (few.length > 250) break; }
    const ls = few.map(k => light(k.c.clone().addScaledVector(k.N, 0.3), k.N)), top = Math.max(1e-4, ls.slice().sort((p, q) => p - q)[Math.floor(ls.length * 0.95)] || 0);
    few.forEach((k, i) => { k.score += Math.min(1, ls[i] / top) * 2 + (kind !== 'sss' && sunlit(k.c, k.N) ? 1.5 : 0); });
    few.sort((p, q) => q.score - p.score);
    const got = [], used = {};
    for (const pass of [0, 1]) for (const k of few) {
      if (got.length >= (o.per || 1)) break;
      if (k.tried || (!pass && used[k.name] >= 2)) continue;
      if (got.some(g => g.distanceTo(k.c) < (kind === 'edge' ? 1 : 1.5))) continue;
      k.tried = true;
      const v = place(kind, k); if (v) { out.push(v); got.push(k.c); used[k.name] = (used[k.name] || 0) + 1; }
    }
  }
  return out;
}
