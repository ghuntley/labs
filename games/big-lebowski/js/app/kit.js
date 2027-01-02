// Helpers for graphics built at run time by a scene's own module.
import * as THREE from '../gfx/three.js';
import { surface, patch, avgColor, SURF, matQuality, linkFog, G, clearGlass } from '../gfx/materials.js';
import { toGeometry } from '../gfx/geo.js';
import { propMesh, carMesh, loadProps } from '../gfx/view.js';
import { signMesh } from '../gfx/land.js';
import { tex, url, bytes, texture } from '../gfx/assets.js';
import { POSES, mirror, both, ARMS_DOWN } from '../cast/actor.js';
import * as Cast from '../cast/index.js';

export { THREE, propMesh, carMesh, loadProps, signMesh, tex, url, bytes, G, linkFog, patch, clearGlass, surface, SURF, matQuality, POSES, mirror, both, ARMS_DOWN, Cast };

// An image of your own under assets/, e.g. image('x/early/sky.webp'). o: { srgb, repeat, max }.
export const image = async (f, o) => texture(await bytes(f), o);

// A plain lit material that takes the room's baked light.
export function lit(color = '#888888', o = {}) {
  const { glow, ...rest } = o;
  if (glow) return linkFog(new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(glow), ...rest }));
  let m;
  if (matQuality.level === 0) { const { roughness, metalness, normalMap, roughnessMap, ...r } = rest; m = new THREE.MeshLambertMaterial({ color, ...r }); }
  else m = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0, ...rest });
  return patch(m, { key: 'kit', bake: false, vol: true });
}

// Dresses any three.js geometry in one of the physically based surfaces (js/gfx/surfaces.js).
export async function pbr(geo, name, tint = '#ffffff') {
  const S = SURF[name] || SURF.matte, g = geo, n = g.attributes.position.count;
  if (!g.attributes.normal) g.computeVertexNormals();
  const pos = Float32Array.from(g.attributes.position.array), nor = Float32Array.from(g.attributes.normal.array), uv = new Float32Array(n * 2);
  const k = S.tile || 1, c = new THREE.Color(tint), avg = S.plain || S.unlit ? [1, 1, 1] : avgColor(name);
  const col = new Float32Array(n * 3), bake = new Float32Array(n * 4), edge = new Float32Array(n * 4).fill(160);
  for (let i = 0; i < n; i++) {
    if (S.tile === 0 && g.attributes.uv) { uv[i * 2] = g.attributes.uv.getX(i); uv[i * 2 + 1] = g.attributes.uv.getY(i); }
    else { const ax = Math.abs(nor[i * 3]), ay = Math.abs(nor[i * 3 + 1]), az = Math.abs(nor[i * 3 + 2]); const [u, v] = ax >= ay && ax >= az ? [2, 1] : ay >= az ? [0, 2] : [0, 1]; uv[i * 2] = pos[i * 3 + u] / k; uv[i * 2 + 1] = pos[i * 3 + v] / k; }
    col[i * 3] = Math.min(12, c.r / Math.max(avg[0], 0.004)); col[i * 3 + 1] = Math.min(12, c.g / Math.max(avg[1], 0.004)); col[i * 3 + 2] = Math.min(12, c.b / Math.max(avg[2], 0.004));
    bake[i * 4] = 1; bake[i * 4 + 3] = 0.55;
  }
  const idx = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i);
  const m = new THREE.Mesh(toGeometry({ pos, nor, uv, col, bake, edge, idx }), await surface(name));
  m.castShadow = !S.unlit; m.receiveShadow = !S.unlit; return m;
}

// A texture painted with the 2D canvas: canvasTex(512, 256, (ctx, w, h) => {...}).
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.redraw = fn => { (fn || draw)(x, w, h); t.needsUpdate = true; }; return t;
}
// A flat picture w x h metres facing +Z.
export function card(w, h, draw, { glow = 0, px = 512, side = THREE.DoubleSide, transparent = false } = {}) {
  const map = canvasTex(px, Math.max(8, Math.round(px * h / w)), draw);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glow ? lit('#ffffff', { map, glow, side, transparent }) : lit('#ffffff', { map, side, transparent, roughness: 0.7 }));
  m.userData.tex = map; return m;
}
export const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = !mat.isMeshBasicMaterial; return m; };
// Frees geometry made at run time. Pass mats=true to free its materials and their canvas textures too.
export function dispose(o, mats = false) {
  o.traverse(c => {
    if (c.userData.keep || c.userData.m) return;
    c.geometry?.dispose();
    if (mats) for (const m of [].concat(c.material || [])) { m.map?.isCanvasTexture && m.map.dispose(); m.dispose(); }
  });
  o.removeFromParent();
}
