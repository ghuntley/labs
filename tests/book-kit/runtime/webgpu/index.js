// Placeholder gpu backend. Replaced by the webgpu owner.
import { Engine, registerMaterial } from '../core/engine.js';

export async function supported(o, forced) { return !!forced && typeof navigator !== 'undefined' && !!navigator.gpu && !!(await navigator.gpu.requestAdapter()); }

export async function create(o) {
  const THREE = await import('../three.gpu.js');
  registerMaterial('gpu', 'standard', p => new THREE.MeshStandardNodeMaterial({ color: p.color ?? 0xffffff, map: p.map || null, normalMap: p.normalMap || null, roughness: p.roughness ?? 0.7, metalness: p.metalness ?? 0 }));
  const r = new THREE.WebGPURenderer({ canvas: o.canvas, antialias: true });
  await r.init();
  r.toneMapping = THREE.ACESFilmicToneMapping;
  const e = new Engine({ ...o, backend: 'gpu', renderer: r });
  const sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  e.scene.add(sun, hemi);
  e.impl = {
    resize(w, h, dpr) { r.setPixelRatio(dpr); r.setSize(w, h, false); },
    render() { const v = e.env; sun.position.copy(v.sunDir).multiplyScalar(50); sun.intensity = v.sunIntensity; hemi.color.setRGB(...v.sky); hemi.groundColor.setRGB(...v.ground); r.render(e.scene, e.camera); },
    dispose() { r.dispose(); },
  };
  return e;
}
