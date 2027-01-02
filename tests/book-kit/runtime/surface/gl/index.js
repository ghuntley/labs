import * as THREE from '../../three.gl.js';
import { rgb } from '../params.js';
export function create(ctx) {
  const update = rec => {
    const e = ctx.tex.get(rec.id), m = rec.mat, p = rec.p;
    if (e?.a) { const t = e.a.clone(); t.repeat.set(...p.uvScale); t.needsUpdate = true; m.map = t; m.color.setRGB(...p.tint); } else m.color.setRGB(...p.avg);
    m.roughness = p.rough; m.metalness = p.metal >= 0 ? p.metal : p.metalConst; m.needsUpdate = true;
  };
  return {
    make(rec) { rec.mat = new THREE.MeshStandardMaterial(); update(rec); return rec.mat; }, update,
    custom: p => new THREE.MeshStandardMaterial({ map: p.map || null, normalMap: p.normalMap || null }),
    glass: p => new THREE.MeshStandardMaterial({ color: new THREE.Color(...rgb(p.tint)), roughness: p.rough ?? 0.05, transparent: true, opacity: p.opacity ?? 0.2 }),
    emissive: p => new THREE.MeshStandardMaterial({ color: 0, emissive: new THREE.Color(...rgb(p.color)), emissiveIntensity: p.intensity ?? 3 }),
  };
}
