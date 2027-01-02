// The light arriving at one moving object, and the seam through which baked light reaches materials.
// Units are three.js units: a white surface returns albedo * E / PI.
//   sh    Float32Array(12): [r0,g0,b0, rx,gx,bx, ry,gy,by, rz,gz,bz]. E(n) = max(0, c0 + cx*n.x + cy*n.y + cz*n.z), world space.
//   keys  up to MAX_KEYS { dir:[x,y,z] toward the light (world), col:[r,g,b] }, already shadowed. Excludes the sun.
//   sun   0..1 visibility of the scene sun. The sun stays a scene light.
//   spec  scale for environment reflections.
//   rim   [r,g,b] or null.
//   on    false when the place has no baked light: materials then keep the scene's own lighting.
import * as shade from '../light/shade.js';

export const MAX_KEYS = 4;
export const makeSample = () => ({ on: false, sh: new Float32Array(12), keys: [], sun: 1, spec: 1, rim: null });
export const luminance = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
export function evalSH(sh, x, y, z, out = [0, 0, 0]) { for (let c = 0; c < 3; c++) out[c] = Math.max(0, sh[c] + sh[3 + c] * x + sh[6 + c] * y + sh[9 + c] * z); return out; }
export function hemisphereSH(sky, ground, sh = new Float32Array(12)) { sh.fill(0); for (let c = 0; c < 3; c++) { sh[c] = (sky[c] + ground[c]) / 2; sh[6 + c] = (sky[c] - ground[c]) / 2; } return sh; }
export function blendSample(a, b, t) {
  if (!a.on || !b.on) t = 1;
  for (let i = 0; i < 12; i++) a.sh[i] += (b.sh[i] - a.sh[i]) * t;
  a.sun += (b.sun - a.sun) * t; a.spec += (b.spec - a.spec) * t; a.keys = b.keys; a.rim = b.rim; a.on = b.on;
  return a;
}

// The provider of the current place, installed by the light module: { sample(pos, out, opts) } or null.
export const field = { provider: null };
export function lightAt(pos, out = makeSample(), opts) {
  if (field.provider) { field.provider.sample(pos, out, opts); return out; }
  out.on = false; out.keys = []; out.sun = 1; out.spec = 1; out.rim = null; return out;
}

// Gives a built-in three material (MeshStandardMaterial / MeshPhysicalMaterial, patched or not) baked light.
//   bind(mat, { mode: 'object', kind: 'skin'|'cloth'|'hair'|'eye'|'creature'|'prop' }) -> { set(sample), uniforms }
//   bind(mat, { mode: 'map' | 'vertex' | 'volume', ... }) is used by core/set.js.
// Call it after any onBeforeCompile of your own. Your own RE_Direct wrapper keeps working.
export const bind = (mat, o = { mode: 'object' }) => shade.bind(mat, o);
// For fully custom ShaderMaterials: { glsl, uniforms, set(sample) } with
//   vec3 bsIrradiance(vec3 nWorld); int bsKeys(); void bsKey(int i, out vec3 dir, out vec3 col); float bsOn();
export const custom = () => shade.custom();
