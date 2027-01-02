// CPU-side sun visibility read back from the shadow cascades, for effects and gameplay queries.
import * as THREE from '../../three.gl.js';
import { Pass, target, targetBytes } from './pass.js';

const N = 128;
// The atlas only answers comparisons, so depth is found by bisection and packed into 16 bits.
const FRAG = `uniform highp sampler2DShadow tShadow; uniform vec4 rect;
void main(){ vec2 uv = rect.xy + vUv * rect.zw; float lo = 0.0, hi = 1.0;
  for (int i = 0; i < 14; i++) { float m = 0.5 * (lo + hi); if (texture(tShadow, vec3(uv, m)) > 0.5) lo = m; else hi = m; }
  float v = floor(0.5 * (lo + hi) * 65535.0); gl_FragColor = vec4(floor(v / 256.0) / 255.0, mod(v, 256.0) / 255.0, 0.0, 1.0); }`;

export function createSunProbe(renderer, shadows) {
  let pass = null, rt = null, busy = false, wanted = false, age = 1e9, maps = [];
  const v = new THREE.Vector3();
  const P = {
    // Visibility 0..1 at a point, or -1 when unknown.
    at(x, y, z) {
      wanted = true;
      for (const m of maps) {
        v.set(x, y, z).applyMatrix4(m.matrix);
        if (v.x < 0.02 || v.y < 0.02 || v.x > 0.98 || v.y > 0.98 || v.z > 1 || v.z < 0) continue;
        const i = Math.min(N - 1, Math.floor(v.x * N)), j = Math.min(N - 1, Math.floor(v.y * N)); let s = 0, c = 0;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
          const o = (Math.min(N - 1, Math.max(0, j + b)) * N + Math.min(N - 1, Math.max(0, i + a))) * 4;
          s += v.z - m.bias <= (m.buf[o] * 256 + m.buf[o + 1]) / 65535 ? 1 : 0; c++;
        }
        return s / c;
      }
      return -1;
    },
    get wanted() { return wanted; },
    // Called after shadows are drawn. `sync` reads now.
    update(sync, force) {
      age++;
      const cs = shadows.cascades; if (!wanted || busy || !shadows.atlas || !cs.length || !cs.every(t => t.drawn)) return;
      if (age < 8 && !force && maps.length) return;
      age = 0;
      pass ||= new Pass(FRAG, { tShadow: null, rect: new THREE.Vector4() }, { name: 'kit:sunprobe' });
      rt ||= target(N, N, { type: THREE.UnsignedByteType, filter: THREE.NearestFilter, name: 'sunprobe' });
      const use = cs.length > 1 ? [cs[0], cs[cs.length - 1]] : [cs[0]], out = [], jobs = [];
      const prev = renderer.getRenderTarget(), A = shadows.atlas;
      pass.u.tShadow.value = A.depthTexture;
      for (const t of use) {
        pass.u.rect.value.set(t.rect[0] / A.width, t.rect[1] / A.height, t.rect[2] / A.width, t.rect[2] / A.height);
        pass.render(renderer, rt);
        const m = { buf: new Uint8Array(N * N * 4), matrix: t.matrix.clone(), bias: Math.max(0.4, (t.cam.right * 2) / N) / (t.cam.far - t.cam.near) }; // clears the body around a query point
        out.push(m);
        if (sync || !renderer.readRenderTargetPixelsAsync) renderer.readRenderTargetPixels(rt, 0, 0, N, N, m.buf);
        else jobs.push(renderer.readRenderTargetPixelsAsync(rt, 0, 0, N, N, m.buf));
      }
      renderer.setRenderTarget(prev);
      if (!jobs.length) maps = out;
      else { busy = true; Promise.all(jobs).then(() => { maps = out; busy = false; }, () => { busy = false; }); }
    },
    clear() { maps = []; age = 1e9; },
    bytes: () => targetBytes(rt),
    dispose() { rt?.dispose(); pass?.dispose(); },
  };
  return P;
}
