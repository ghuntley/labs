// Crowds without a screen.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from '../../../games/dark-city/js/vendor/three.js';
import { tier } from '../../../games/dark-city/js/core/quality.js';

globalThis.fetch = async u => { const p = fileURLToPath(String(u).split('?')[0]); return fs.existsSync(p) ? new Response(fs.readFileSync(p)) : new Response('', { status: 404 }); };
globalThis.createImageBitmap = async (src, o = {}) => ({ width: o.resizeWidth || 2048, height: o.resizeHeight || 2048, close() {} });
export { THREE };
export const ASSETS = new URL('../../../games/dark-city/assets/crowd/', import.meta.url);

export function renderer(q = 'high', o = {}) {
  const scene = new THREE.Scene(), world = new THREE.Group(); scene.add(world);
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 500); camera.position.set(0, 1.7, 0); camera.updateMatrixWorld();
  const R = { THREE, renderer: {}, q: tier(q), capture: true, taa: true, settings: { shake: 1, flash: 1, motion: 1 }, camera, scene, world, shaders: [], ...o };
  R.extend = (m, key, fn, opt) => {
    const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
    fn(sh); R.shaders.push({ key, sh, opt });
    if (opt?.shadow) { const d = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader, shadowPass: true }; fn(d); R.shaders.push({ key, sh: d, opt }); }
    return m;
  };
  R.look = (pos, at) => { camera.position.set(...pos); camera.lookAt(...at); camera.updateMatrixWorld(); };
  return R;
}

// An amphitheatre of places facing the middle.
export function arena(rows = 8, r0 = 8) {
  const out = [];
  for (let j = 0; j < rows; j++) { const r = r0 + j * 1.15, n = Math.floor((r * 6.28) / 0.8); for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832; out.push([Math.sin(a) * r, j * 0.6, Math.cos(a) * r, a + Math.PI]); } }
  return out;
}
