// The balance between sun and sky under the open air.
import * as THREE from './three.js';
import { fullscreen } from './post.js';

export const lum = (r, g, b) => r * 0.2126 + g * 0.7152 + b * 0.0722;

let meter;
// Mean radiance of the environment toward each of the six axes: +x -x +y -y +z -z.
export function measureEnv(R) {
  if (!R.floatOK || !R.envRT) { const L = R.env.L, h = L.hor, z = L.zen; return [h, h, z, h.clone().multiplyScalar(0.35), h, h].map(c => [c.r, c.g, c.b]); }
  if (!meter) {
    const fs = fullscreen(), rt = new THREE.WebGLRenderTarget(6, 1, { type: THREE.FloatType, depthBuffer: false });
    fs.mesh.material = new THREE.ShaderMaterial({ uniforms: { tE: { value: null }, uL: { value: 5 } }, depthTest: false, depthWrite: false, vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `uniform samplerCube tE; uniform float uL; void main(){ int i=int(gl_FragCoord.x); float s=(i/2*2==i)?1.:-1.; vec3 d=i<2?vec3(s,0,0):i<4?vec3(0,s,0):vec3(0,0,s); gl_FragColor=vec4(textureLod(tE,d,uL).rgb,1.); }` });
    meter = { fs, rt, buf: new Float32Array(24) };
  }
  const { fs, rt, buf } = meter, r = R.r, prev = r.getRenderTarget();
  fs.mesh.material.uniforms.tE.value = R.envRT.texture; fs.mesh.material.uniforms.uL.value = Math.max(0, (R.envRT.texture.mipmaps.length || 8) - 1);
  r.setRenderTarget(rt); r.render(fs.mesh, fs.cam); r.readRenderTargetPixels(rt, 0, 0, 6, 1, buf); r.setRenderTarget(prev);
  return [0, 1, 2, 3, 4, 5].map(i => [0, 1, 2].map(c => (Number.isFinite(buf[i * 4 + c]) ? Math.max(0, buf[i * 4 + c]) : 0)));
}

// ratio: sunlight on a facing surface over skylight from above. el: least elevation of the light, in radians.
// soft: width of shadow edges. keep: share of the old brightness kept. sat: colour of the skylight.
// fog, vol: scale of fog and scattered light. sky: brightness of the visible sky. meter: exposure target and strength.
// turn: how far the sun may be moved round to reach the ground people walk on.
export const AIR = {
  clear: { ring: 0.8, aerial: 0.00035, ratio: 3.8, el: 0.4, soft: 1.6, keep: 1.05, sat: 1.0, fog: 0.7, vol: 0.8, sky: 0.75, meter: [0.22, 0.75, -1, 1.5], turn: 3.2, side: 2.1 },
  haze: { ring: 0.35, aerial: 0.0002, ratio: 2.6, el: 0.45, soft: 3, keep: 1.0, sat: 1.0, fog: 0.8, vol: 0.8, sky: 0.85, meter: [0.19, 0.7, -1, 1.2], turn: 3.2, side: 1.7 },
  low: { ring: 0.7, aerial: 0.0003, ratio: 2.6, el: 0.27, soft: 2.2, keep: 1.0, sat: 0.9, fog: 0.75, vol: 0.8, sky: 0.8, meter: [0.16, 0.65, -1, 1.2], turn: 0.7, side: 1.2 },
  dusk: { ring: 0.6, aerial: 0.0003, ratio: 1.8, el: 0.32, soft: 3, keep: 1.05, sat: 0.85, fog: 0.8, vol: 0.8, sky: 0.95, meter: [0.1, 0.6, -1, 1.1], turn: 1.2, side: 1.4 },
  grey: { ring: 0.7, aerial: 0.0003, ratio: 0.8, el: 0.7, soft: 6, keep: 1.0, sat: 0.9, fog: 0.85, vol: 0.6, sky: 0.9, meter: [0.18, 0.65, -1, 1.2], turn: 0, side: 1.5 },
  night: { ring: 0.5, aerial: 0.0002, ratio: 1.7, el: 0.45, soft: 2.5, keep: 1.0, sat: 0.8, fog: 0.85, vol: 0.8, sky: 1.0, meter: [0.065, 0.5, -0.8, 0.9], turn: 0, side: 1.5 },
};

export function airOf(o) {
  if (o.air === false || o.noSky || o.sky === 'space' || o.sky === 'void') return null;
  const k = o.air || ({ day: 'clear', golden: 'low', overcast: 'grey', night: 'night' })[o.sky] || ((o.lamp ?? 0) >= 1 && (o.power ?? 2.6) < 2.2 ? 'night' : 'low');
  const A = typeof k === 'object' ? { ...AIR[k.as || 'clear'], ...k } : AIR[k];
  return A ? { ...A, kind: typeof k === 'object' ? k.as : k, ...(o.airK || {}), ...(globalThis.__AIR || {}) } : null;
}

// Scales for sun and sky that reach the wanted ratio while a typical surface stays about as bright.
// sun: irradiance facing the sun; sky: irradiance from above; y: sine of the sun's elevation.
export function balance(sun, sky, y, A) {
  if (sun <= 1e-4 || sky <= 1e-4) return { sun: 1, sky: 1 };
  const now = sun / sky, want = Math.max(now, A.ratio);
  const w = 0.45 + 0.4 * Math.max(0.2, y); // how much of the sun a typical view catches
  const total = (sky + sun * w) * A.keep, s2 = total / (1 + want * w);
  return { sun: Math.min(3, s2 * want / sun), sky: Math.max(0.35, s2 / sky) };
}

// Choose a bearing for the sun that reaches the ground people walk on and rakes across the opening view.
// lit(dx, dy, dz) -> share of sample points in sunlight. view: bearing the opening view looks along.
export function placeSun(az, el, view, A, lit) {
  if (!A.turn) return { az, el };
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const score = (a, e, moved) => {
    const c = Math.cos(e), l = lit(Math.cos(a) * c, Math.sin(e), Math.sin(a) * c), off = Math.abs(wrap(a - view));
    return Math.min(l, 0.8) * 3 - Math.abs(off - A.side) * 0.5 - Math.abs(moved) * 0.12 - (e - el) * 1.5;
  };
  let best = { az, el, s: score(az, el, 0) + 0.25 };
  const N = 16;
  for (const up of A.turn > 2 ? [0, 0.15, 0.3] : [0, 0.1]) for (let i = 0; i <= N; i++) {
    const m = (i / N * 2 - 1) * Math.min(A.turn, Math.PI); if (i === N && A.turn >= Math.PI) continue;
    const e = Math.min(1.15, el + up), s = score(az + m, e, m);
    if (s > best.s) best = { az: wrap(az + m), el: e, s };
  }
  return best;
}
