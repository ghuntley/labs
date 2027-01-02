// The light and exposure of the set, published for whatever stands in it.
import * as THREE from './three.js';
import { G, IND_PARS, INDIRECT, VOL_PARS } from './materials.js';
import { hook, SHARED } from './hooks.js';
import { blocked } from './sources.js';

// exposure: what the frame is multiplied by before the tone curve (which doubles it). base: the same without the scene's trim.
// sun, sky, bounce: irradiance. Colours are linear [r, g, b].
export const SCENE = {
  exposure: 1, base: 1, indoor: false, night: false, place: '',
  sunDir: [0, 1, 0], sun: [0, 0, 0], sky: [0, 0, 0], bounce: [0, 0, 0], tint: [1, 1, 1],
  at: (p, n, o) => lightAt(view, p, n, o),
};
let view = null;

const c3 = (c, k = 1) => (c.isColor ? [c.r * k, c.g * k, c.b * k] : [c.x * k, c.y * k, c.z * k]);
const _p = new THREE.Vector3(), _q = new THREE.Vector3();

function skyOf(v) {
  const e = v.scene.environmentIntensity ?? 1, h = v.hemi.color;
  if (v.indoor) return G.uProbe.value.w > 0.5 ? c3(G.uFillL.value) : c3(G.uProbeE.value, Math.PI * G.uAmb.value);
  return v.look?.night ? [0.02 * e * Math.PI, 0.027 * e * Math.PI, 0.045 * e * Math.PI] : c3(h, e * Math.PI);
}

export function publish(v) {
  view = v;
  const base = v.exposure || 1;
  SCENE.base = base; SCENE.exposure = base * (v.grade.exp ?? 1);
  SHARED.gfxS.value.z = SCENE.exposure;
  SCENE.indoor = !!v.indoor; SCENE.night = v.indoor ? (v.ins?.bakeI ?? 1) < 0.8 : !!v.look?.night; SCENE.place = v.set?.name || '';
  SCENE.sunDir = v.sunDir.toArray(); SCENE.sun = c3(v.sun.color, v.sun.intensity);
  SCENE.sky = skyOf(v); SCENE.bounce = c3(G.uBounce.value);
  if (v.post) SCENE.tint = c3(v.post.u.uTint.value);
}

function dirAt(x, y, z) {
  const im = G.tDir.value?.image; if (!im?.data || im.width < 2) return [0, 0, 0];
  const lo = G.uVolLo.value, k = G.uVolK.value, { width: nx, height: ny, depth: nz, data: D } = im;
  const i = (a, l, s, n) => Math.min(n - 1, Math.max(0, Math.floor((a - l) * s * n)));
  const o = ((i(z, lo.z, k.z, nz) * ny + i(y, lo.y, k.y, ny)) * nx + i(x, lo.x, k.x, nx)) * 4;
  return [D[o] / 127.5 - 1, D[o + 1] / 127.5 - 1, D[o + 2] / 127.5 - 1];
}

// Irradiance reaching a point as a surface of the set would receive it.
// p: [x, y, z] or Vector3. n: optional facing. Returns { ambient, dir, lamps, sun, sunVis }.
// `sunVis` casts a ray through the set, so ask a few times a second at most; pass { sun: false } to skip it.
export function lightAt(v, p, n, o = {}) {
  const out = { ambient: [0, 0, 0], dir: [0, 0, 0], lamps: [0, 0, 0], sun: [0, 0, 0], sunVis: 0 };
  if (!v?.look) return out;
  if (Array.isArray(p)) _p.set(p[0], p[1], p[2]); else _p.set(p.x, p.y, p.z);
  const N = n ? (Array.isArray(n) ? n : [n.x, n.y, n.z]) : null;
  const sky = skyOf(v), vol = v.set?.vol;
  if (v.indoor) {
    let E = [0, 0, 0], f = 1;
    if (vol && G.uWear.value.w > 0.5) {
      const [a, b] = vol.sample(_p.x, _p.y, _p.z), A = G.uBake.value, B = G.uBake2.value;
      E = [A.r * a + B.r * b, A.g * a + B.g * b, A.b * a + B.b * b]; out.dir = dirAt(_p.x, _p.y, _p.z);
      const dl = Math.hypot(...out.dir);
      if (N && dl > 1e-3) { const d = (N[0] * out.dir[0] + N[1] * out.dir[1] + N[2] * out.dir[2]) / dl; f = 1 + (0.45 + 1.1 * Math.min(1, Math.max(0, d * 0.6 + 0.4)) - 1) * dl; }
    }
    out.ambient = E.map((e, i) => e * f + sky[i]);
  } else {
    const b = c3(G.uBounce.value, N ? Math.min(1, Math.max(0, 0.55 - 0.5 * N[1])) : 0.55);
    out.ambient = sky.map((s, i) => s + b[i]); out.dir = [0, 0.5, 0];
  }
  for (const l of v.pool) {
    if (!(l.intensity > 0) || l.userData.spill) continue;
    _q.subVectors(l.position, _p); const d = _q.length() || 1e-3; if (l.distance > 0 && d > l.distance) continue;
    let k = l.intensity / Math.max(Math.pow(d, l.decay), 0.01);
    if (l.distance > 0) { const w = Math.max(0, 1 - (d / l.distance) ** 4); k *= w * w; }
    if (N) k *= Math.max(0, (_q.x * N[0] + _q.y * N[1] + _q.z * N[2]) / d);
    out.lamps[0] += l.color.r * k; out.lamps[1] += l.color.g * k; out.lamps[2] += l.color.b * k;
  }
  if (v.sun.intensity > 0.01 && o.sun !== false) {
    out.sunVis = !v.q.shadow ? (v.indoor ? 0.5 : 1) : blocked(v.world, _q.copy(_p).addScaledVector(v.sunDir, 0.2), v.sunDir, v.indoor ? 25 : 40) ? 0 : 1;
    const f = N ? Math.max(0, N[0] * v.sunDir.x + N[1] * v.sunDir.y + N[2] * v.sunDir.z) : 1;
    out.sun = c3(v.sun.color, v.sun.intensity * out.sunVis * f);
  }
  return out;
}

// Gives any standard material the indirect light the set's own surfaces get.
export function sceneLit(vs, fs) {
  if (!vs.includes('#include <project_vertex>') || !fs.includes('#include <lights_fragment_end>') || !fs.includes('#include <lights_physical_pars_fragment>')) return null;
  if (/\bgE\b/.test(fs)) return null; // it reads that light already
  const has = (name, decl) => (new RegExp(`uniform[^;]*\\b${name}\\b`).test(vs) ? '' : decl);
  return {
    vs: vs.replace('#include <common>', () => `#include <common>\n${VOL_PARS}${has('uBake', 'uniform vec3 uBake;')}${has('uBake2', 'uniform vec3 uBake2;')}${has('uWear', 'uniform vec4 uWear;')}\nvarying vec3 vGfxE; varying vec3 vGfxL;`)
      .replace('#include <project_vertex>', () => `#include <project_vertex>
vGfxE = vec3(0.0); vGfxL = vec3(0.0);
if (uWear.w > 0.5) { vec4 wp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  wp = instanceMatrix * wp;
  #endif
  vec3 q = volAt((modelMatrix * wp).xyz + inverseTransformDirection(transformedNormal, viewMatrix) * 0.15);
  vec2 b = texture(tVol, q).xy; vGfxE = uBake * b.x + uBake2 * b.y; vGfxL = texture(tDir, q).xyz * 2.0 - 1.0; }`),
    fs: fs.replace('#include <lights_physical_pars_fragment>', () => `#include <lights_physical_pars_fragment>\n${IND_PARS}\nuniform vec4 uWear; uniform float uAmb; varying vec3 vGfxE; varying vec3 vGfxL;`)
      .replace('#include <lights_fragment_end>', () => `vec3 gP = cameraPosition + (-vViewPosition) * mat3(viewMatrix); vec3 gE = vGfxE; vec3 gL = vGfxL; float gAO = 1.0;
${INDIRECT}
#include <lights_fragment_end>`),
  };
}

export function installSceneLight() {
  const wants = m => !!m.isMeshStandardMaterial && !!m.userData.sceneLight;
  hook({
    name: 'scenelight',
    key: m => (wants(m) ? 'sl' : ''),
    compile(p, m) {
      if (!wants(m)) return;
      const s = sceneLit(p.vertexShader, p.fragmentShader); if (!s) return;
      p.vertexShader = s.vs; p.fragmentShader = s.fs;
      for (const k in G) p.uniforms[k] ||= G[k];
    },
  });
}
