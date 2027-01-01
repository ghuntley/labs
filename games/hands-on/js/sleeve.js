import * as THREE from '../../skyspine/vendor/three.module.min.js';
import * as TX from './textures.js';

/**
 * A knit sleeve with a pushed-up cuff, built around the bind-pose arm and
 * skinned to the same bones.
 */
export function sleeveGeometry(def, armGeo, { cuff = 0.42, seg = 28 } = {}) {
  const up = def.bone('upper'), f0 = def.bone('fore0');
  const S = up.head, E = f0.head, W = new THREE.Vector3();
  const flen = E.distanceTo(W), ulen = S.distanceTo(E);
  // centreline parameter s: 0 at shoulder .. 1 at elbow .. 2 at wrist
  const fdir = W.clone().sub(E).normalize(), udir = E.clone().sub(S).normalize();
  const centre = (s, o) => (s < 1 ? o.lerpVectors(S, E, s) : o.lerpVectors(E, W, s - 1));
  const tangent = (s, o) => { const k = THREE.MathUtils.smoothstep(s, 0.85, 1.15); return o.lerpVectors(udir, fdir, k).normalize(); };

  // measure the arm's cross-section along the centreline
  const P = armGeo.attributes.position, bins = 24, s0 = 0.32, s1 = 1 + cuff;
  const v = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Vector3();
  const param = p => { const a = q.subVectors(p, E).dot(fdir) / flen; return a > 0 ? 1 + a : 1 + q.subVectors(p, E).dot(udir) / ulen; };
  const acc = Array.from({ length: bins + 1 }, () => ({ n: 0, c: new THREE.Vector3(), pts: [] }));
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i); const s = param(v), b = Math.round(((s - s0) / (s1 - s0)) * bins);
    if (b < 0 || b > bins) continue;
    acc[b].n++; acc[b].c.add(v); acc[b].pts.push(v.clone());
  }
  const off = [], rad = [];
  for (let i = 0; i <= bins; i++) {
    const s = s0 + ((s1 - s0) * i) / bins; centre(s, c);
    if (acc[i].n < 4) { off.push(null); rad.push(0); continue; }
    const m = acc[i].c.divideScalar(acc[i].n), t = tangent(s, new THREE.Vector3());
    const o = m.clone().sub(c); o.addScaledVector(t, -o.dot(t)); off.push(o);
    let r = 0; for (const p of acc[i].pts) { q.subVectors(p, m); q.addScaledVector(t, -q.dot(t)); r = Math.max(r, q.length()); }
    rad.push(Math.min(r, 0.06));
  }
  for (let i = 0; i <= bins; i++) if (!off[i]) { let j = i; while (j <= bins && !off[j]) j++; let k = i; while (k >= 0 && !off[k]) k--; const src = j <= bins ? j : k; off[i] = off[src].clone(); rad[i] = rad[src]; }
  const blur = arr => arr.map((_, i) => { let a = 0, n = 0; for (let k = -2; k <= 2; k++) { const j = i + k; if (j >= 0 && j <= bins) { a += arr[j]; n++; } } return a / n; });
  const rs = blur(rad), ox = blur(off.map(o => o.x)), oy = blur(off.map(o => o.y)), oz = blur(off.map(o => o.z));
  const samp = (arr, s) => { const x = THREE.MathUtils.clamp((s - s0) / (s1 - s0), 0, 1) * bins, i = Math.min(bins - 1, Math.floor(x)); return arr[i] + (arr[i + 1] - arr[i]) * (x - i); };
  const R = s => samp(rs, s);

  // profile: [s, extra radius]
  const prof = [];
  const cuffLen = 0.16;
  prof.push([s0 - 0.02, -0.03]);
  for (let i = 0; i <= 26; i++) { const s = s0 + (s1 - cuffLen - s0) * (i / 26); prof.push([s, 0.008 + 0.003 * Math.sin(i * 1.3) * (i / 26)]); }
  // rolled cuff
  const roll = [[0, 0.010], [0.08, 0.014], [0.25, 0.016], [0.45, 0.0145], [0.6, 0.016], [0.82, 0.015], [0.95, 0.011], [1.0, 0.005], [0.98, -0.001], [0.85, -0.006]];
  for (const [k, e] of roll) prof.push([s1 - cuffLen + k * cuffLen, e]);

  const pos = [], uv = [], si = [], sw = [], idx = [];
  const t = new THREE.Vector3(), n1 = new THREE.Vector3(), n2 = new THREE.Vector3(), ref = new THREE.Vector3(0, 1, 0);
  const bi = def.idx;
  let along = 0, prev = null;
  prof.forEach(([s, e], i) => {
    centre(s, c); tangent(s, t); c.x += samp(ox, s); c.y += samp(oy, s); c.z += samp(oz, s);
    if (prev) along += prev.distanceTo(c) + 0.002; prev = c.clone();
    n1.crossVectors(t, ref).normalize(); n2.crossVectors(t, n1);
    const r = R(Math.min(s, s1)) + e;
    // weights
    let w;
    if (s < 1.15) { const k = THREE.MathUtils.smoothstep(s, 0.88, 1.12); w = [[bi.upper, 1 - k], [bi.fore0, k]]; }
    else { const a = s - 1, k1 = THREE.MathUtils.smoothstep(a, 0.15, 0.55), k2 = THREE.MathUtils.smoothstep(a, 0.5, 0.92); w = [[bi.fore0, 1 - k1], [bi.fore1, k1 * (1 - k2)], [bi.fore2, k1 * k2]]; }
    while (w.length < 4) w.push([0, 0]);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      const fold = i < 28 ? 1 + 0.035 * Math.sin(a * 3 + s * 9) + 0.02 * Math.sin(a * 5 - s * 14) : 1 + 0.012 * Math.sin(a * 4);
      v.copy(c).addScaledVector(n1, Math.cos(a) * r * fold).addScaledVector(n2, Math.sin(a) * r * fold);
      pos.push(v.x, v.y, v.z); uv.push((j / seg) * 1.5, along * 5);
      for (const [b, ww] of w) { si.push(b); sw.push(ww); }
    }
    if (i) for (let j = 0; j < seg; j++) {
      const a = (i - 1) * (seg + 1) + j, b = a + seg + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Drop arm triangles hidden inside the sleeve. */
export function trimArm(def, g, cuff = 0.42) {
  const up = def.bone('upper'), E = def.bone('fore0').head;
  const fdir = E.clone().negate().normalize(), flen = E.length(), udir = E.clone().sub(up.head).normalize(), ulen = up.len;
  const P = g.attributes.position, I = g.index.array, q = new THREE.Vector3(), keep = [];
  const hidden = new Uint8Array(P.count);
  for (let i = 0; i < P.count; i++) {
    q.fromBufferAttribute(P, i).sub(E); const a = q.dot(fdir) / flen;
    const s = a > 0 ? 1 + a : 1 + q.dot(udir) / ulen;
    hidden[i] = s < 1 + cuff - 0.08 ? 1 : 0;
  }
  for (let i = 0; i < I.length; i += 3) if (!(hidden[I[i]] && hidden[I[i + 1]] && hidden[I[i + 2]])) keep.push(I[i], I[i + 1], I[i + 2]);
  g.setIndex(keep);
  return g;
}

export function sleeveMaterial(color) {
  const k = TX.knit();
  return new THREE.MeshStandardMaterial({ color, map: k.map, normalMap: k.normal, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.95, side: THREE.DoubleSide });
}
