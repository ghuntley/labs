// What a light baker needs to know about a built set: its lamps, its glowing surfaces and the colour of every vertex.
// js/sets/stage.js puts the result on B.bake. See js/sets/README.md.
import * as THREE from '../gfx/three.js';

const lin = v => v * v * (v * 0.3 + 0.7); // the same curve the surface shader applies

// Mean linear colour and emissive coverage of each layer of a pack.
export function layerMeans(pack) {
  if (pack.means) return pack.means;
  const A = pack.u.tA.value.image, R = pack.u.tR.value.image, out = [];
  const mean = (im, l) => {
    const n = im.width * im.height, o = (im.depth > 1 ? l : 0) * n * 4, s = [0, 0, 0], step = Math.max(1, (n / 1024) | 0); let c = 0;
    for (let i = 0; i < n; i += step) { for (let k = 0; k < 3; k++) s[k] += im.data[o + i * 4 + k]; c++; }
    return s.map(v => v / c / 255);
  };
  for (let l = 0; l < pack.n; l++) {
    const a = mean(A, l).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * pack.u.uL.value[l].x);
    out.push({ a, mask: R.depth > 1 ? mean(R, l)[1] : 0.15 });
  }
  return (pack.means = out);
}

// Per-vertex albedo and emitted radiance (linear rgb) of a surface geometry.
export function surfaceOf(geo, pack, chan) {
  const C = geo.attributes.aCol.array, A = geo.attributes.aMat.array, F = geo.attributes.aFx.array, n = C.length / 4, M = layerMeans(pack);
  const albedo = new Float32Array(n * 3), emit = new Float32Array(n * 3), metal = new Float32Array(n), rough = new Float32Array(n), ch = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const j = i * 4, L = M[A[j]] || M[0], kind = F[j + 3], e = A[j + 3] / 255 * 8 * (chan ? chan[F[j + 2]] ?? 1 : 1);
    rough[i] = A[j + 1] / 255; metal[i] = A[j + 2] / 255; ch[i] = F[j + 2];
    for (let k = 0; k < 3; k++) {
      const c = lin(C[j + k] / 255);
      if (kind >= 4 && kind <= 6) { albedo[i * 3 + k] = c * 0.08; emit[i * 3 + k] = c * e * (kind === 6 ? 1 : 0.6); }
      else { albedo[i * 3 + k] = kind === 7 ? c : Math.min(1, c * L.a[k]); emit[i * 3 + k] = c * e * (kind === 2 ? L.mask : 1); }
    }
  }
  return { albedo, emit, metal, rough, ch };
}

// Gather glowing triangles into compact sources: [{ pos, normal, color, area, power, ch }].
// `color` is mean emitted radiance; `power` is its luminance times area.
export function emitters(meshes, cell = 1.5) {
  const bins = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), e = new THREE.Vector3();
  for (const { geo, surf, matrix } of meshes) {
    const P = geo.attributes.position.array, I = geo.index.array, E = surf.emit;
    for (let t = 0; t < I.length; t += 3) {
      const i = I[t]; if (E[i * 3] + E[i * 3 + 1] + E[i * 3 + 2] < 0.05) continue;
      a.fromArray(P, i * 3).applyMatrix4(matrix); b.fromArray(P, I[t + 1] * 3).applyMatrix4(matrix); c.fromArray(P, I[t + 2] * 3).applyMatrix4(matrix);
      n.subVectors(b, a).cross(e.subVectors(c, a)); const area = n.length() / 2; if (area < 1e-6) continue;
      const m = a.add(b).add(c).multiplyScalar(1 / 3), ch = surf.ch[i];
      const key = `${Math.floor(m.x / cell)},${Math.floor(m.y / cell)},${Math.floor(m.z / cell)},${ch}`;
      let o = bins.get(key); if (!o) bins.set(key, o = { pos: new THREE.Vector3(), normal: new THREE.Vector3(), color: new THREE.Color(0, 0, 0), area: 0, ch });
      o.pos.addScaledVector(m, area); o.normal.add(n); o.area += area;
      o.color.r += E[i * 3] * area; o.color.g += E[i * 3 + 1] * area; o.color.b += E[i * 3 + 2] * area;
    }
  }
  return [...bins.values()].map(o => {
    o.pos.multiplyScalar(1 / o.area); o.color.multiplyScalar(1 / o.area);
    o.spread = 1 - Math.min(1, o.normal.length() / 2 / o.area); o.normal.normalize();
    o.power = (o.color.r * 0.2126 + o.color.g * 0.7152 + o.color.b * 0.0722) * o.area; return o;
  }).filter(o => o.power > 0.01).sort((p, q) => q.power - p.power);
}

// Irradiance a hand-made fill light delivers at distance d, as the set shader computes it.
export const falloff = (l, d) => { const q = d * d / (l.r * l.r); if (q >= 1) return 0; const k = 1 - q; return k * k / (1 + d * d * l.fall); };
