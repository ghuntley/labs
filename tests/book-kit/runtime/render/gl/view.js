// A second camera rendered into a texture, for screens, mirrors and portraits inside the scene.
// output 'scene' (default): linear light pre-exposed so that it reads correctly as a map or emissiveMap in the main view.
// output 'display': tone-mapped sRGB, for 2D canvases and UI.
import * as THREE from '../../three.gl.js';
import { Pass, target } from './pass.js';

const OUT = `uniform sampler2D tSrc; uniform vec4 k; // exposure, gain, display, 0
vec3 aces(vec3 c){ c /= 0.6; c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
  c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
  return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0); }
void main(){ vec4 s = texture2D(tSrc, vUv); vec3 c = clamp(s.rgb, 0.0, 256.0) * k.x;
  if (k.z > 0.5) c = aces(c); // the sRGB target encodes
  else c = c / (1.0 + max(max(c.r, c.g), c.b) * 0.25) * k.y;
  gl_FragColor = vec4(c, s.a); }`;

export function createView(engine, d, host) {
  const renderer = engine.renderer;
  let w = Math.max(1, Math.round(d.width || 512)), h = Math.max(1, Math.round(d.height || 512));
  const display = d.output === 'display' || !host.hdr;
  const out = target(w, h, { type: display ? THREE.UnsignedByteType : THREE.HalfFloatType, depth: !host.hdr, mips: !!d.mips, name: 'view' });
  const mid = host.hdr ? target(w, h, { depth: true, name: 'viewhdr' }) : null;
  if (display) out.texture.colorSpace = THREE.SRGBColorSpace;
  const pass = host.hdr ? new Pass(OUT, { tSrc: mid.texture, k: new THREE.Vector4() }) : null;
  const camera = d.camera || new THREE.PerspectiveCamera(d.fov || 35, w / h, 0.05, 200);
  if (!d.camera) { camera.position.fromArray(d.pos || [0, 1.5, 2]); camera.lookAt(...(d.at || [0, 1.5, 0])); }
  let n = 0, gone = false;
  const v = {
    texture: out.texture, target: out, camera, scene: d.scene || null, enabled: true, every: d.every ?? 1, exposure: d.exposure ?? null,
    env: d.env || null, lights: d.lights || [], gain: d.gain ?? 1, desc: d, display, own: null,
    get width() { return w; }, get height() { return h; },
    render() {
      if (gone) return v.texture;
      const prev = renderer.getRenderTarget();
      const r = host.drawView(v, mid || out);
      if (pass && r) { pass.u.k.value.set(r.exposure, v.gain / Math.max(r.main, 1e-3), display ? 1 : 0, 0); pass.render(renderer, out); }
      renderer.setRenderTarget(prev);
      return v.texture;
    },
    tick() { if (v.enabled && v.every > 0 && n++ % v.every === 0) v.render(); },
    resize(W, H) { w = Math.max(1, Math.round(W)); h = Math.max(1, Math.round(H)); out.setSize(w, h); mid?.setSize(w, h); if (camera.isPerspectiveCamera && !d.camera) { camera.aspect = w / h; camera.updateProjectionMatrix(); } return v; },
    dispose() { if (gone) return; gone = true; out.dispose(); mid?.dispose(); pass?.dispose(); host.onDispose(); },
  };
  v.remove = v.dispose;
  return v;
}
