import * as THREE from '../../three.gl.js';
import { rgb } from '../params.js';
export const repack = (engine, p) => ({ a: p.map || null });
export const glass = (ctx, sh, ad, p) => new THREE.MeshStandardMaterial({ color: new THREE.Color(...rgb(p.tint ?? p.color)), roughness: p.rough ?? p.roughness ?? 0.05, transparent: !p.interior, opacity: p.interior ? 1 : p.opacity ?? 0.2, depthWrite: !!p.interior });
export const emissive = (ctx, sh, ad, p) => {
  const c = rgb(typeof p.color === 'number' && p.color < 64 ? [1, 1, 1] : p.color ?? p.emissive), k = p.intensity ?? p.emissiveIntensity ?? 3;
  const m = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color(...c), emissiveIntensity: k, emissiveMap: p.map || p.emissiveMap || null, roughness: 0.4 });
  m.userData.emit = c.map(v => v * k);
  m.userData.kit = { set(n, v) { if (n === 'intensity') m.emissiveIntensity = v; if (n === 'color') m.emissive.setRGB(...rgb(v)); }, get: n => (n === 'intensity' ? m.emissiveIntensity : undefined), setLight() {}, setBake() {} };
  return m;
};
