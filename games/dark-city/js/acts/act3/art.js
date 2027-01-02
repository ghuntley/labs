// Pictures painted ahead of time by tests/dark-city/act3/art.py.
import * as THREE from '../../vendor/three.js';

// A finish showing one picture file. o: lit, rough
export async function sheet(D, name, o = {}) {
  const t = await D.tex(name + '.webp');
  const lit = o.lit || 0;
  const m = new THREE.MeshStandardMaterial({ map: t, vertexColors: true, roughness: o.rough ?? 0.6, metalness: 0, emissive: lit ? 0xffffff : 0, emissiveMap: lit ? t : null, emissiveIntensity: lit, ...(o.clear ? { alphaTest: 0.5, side: THREE.DoubleSide } : {}) });
  m.name = 'act3:' + name; m.userData.finish = { kind: 'paper', grime: 0.3, wear: 0 };
  return D.own('img_' + name, m, { plain: true, noShadow: true });
}
// Cell i of a sheet laid out in cols x rows, counted from the top left.
export const cell = (i, cols, rows, pad = 0.004) => { const c = i % cols, r = Math.floor(i / cols) % rows; return [c / cols + pad, 1 - (r + 1) / rows + pad, (c + 1) / cols - pad, 1 - r / rows - pad]; };
export const uvs = ([u0, v0, u1, v1] = [0, 0, 1, 1]) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
// Draws a picture from a sheet on the XY plane.
export const show = (g, f, x, y, z, w, h, crop) => g.use(f, () => g.rect(x, y, z, w, h, { uv: uvs(crop) }));
