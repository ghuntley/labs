// Placeholder gl backend. Replaced by the render owner.
import * as THREE from '../three.gl.js';
import { Engine, registerMaterial } from '../core/engine.js';

registerMaterial('gl', 'standard', p => new THREE.MeshStandardMaterial({ color: p.color ?? 0xffffff, map: p.map || null, normalMap: p.normalMap || null, roughness: p.roughness ?? 0.7, metalness: p.metalness ?? 0 }));

export async function create(o) {
  const r = new THREE.WebGLRenderer({ canvas: o.canvas, antialias: true, preserveDrawingBuffer: !!o.fixedStep });
  r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true;
  const e = new Engine({ ...o, backend: 'gl', renderer: r });
  const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = e.q.shadow > 0;
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  e.scene.add(sun, sun.target, hemi);
  e.impl = {
    resize(w, h, dpr) { r.setPixelRatio(dpr); r.setSize(w, h, false); },
    render() {
      const v = e.env; sun.position.copy(v.sunDir).multiplyScalar(50); sun.color.copy(v.sunColor); sun.intensity = v.sunIntensity;
      hemi.color.setRGB(...v.sky); hemi.groundColor.setRGB(...v.ground); r.toneMappingExposure = v.exposure;
      r.render(e.scene, e.camera);
    },
    dispose() { r.dispose(); },
  };
  return e;
}
export async function attach(o) { return new Engine({ ...o, backend: 'gl', embedded: true, impl: {} }); }
