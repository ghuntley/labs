// Light arriving at one moving object. Units are three.js units: a white Lambert surface
// returns albedo * E / PI, for irradiance E and for a key light of colour*intensity `col`.
//   sh    Float32Array(12): [r0,g0,b0, rx,gx,bx, ry,gy,by, rz,gz,bz]. E(n) = max(0, c0 + cx*n.x + cy*n.y + cz*n.z). Indirect only.
//   keys  up to 4 { dir:[x,y,z] toward the light, col:[r,g,b] }, already shadowed. Excludes the sun.
//   sun   0..1 visibility of the scene sun here. The sun itself stays a scene light.
//   spec  scale for environment reflections.
//   rim   [r,g,b] or null to derive from sh.
export const MAX_KEYS = 4;
export const makeSample = () => ({ sh: new Float32Array(12), keys: [], sun: 1, spec: 1, rim: null });
export const luminance = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

export function evalSH(sh, x, y, z, out = [0, 0, 0]) {
  for (let c = 0; c < 3; c++) out[c] = Math.max(0, sh[c] + sh[3 + c] * x + sh[6 + c] * y + sh[9 + c] * z);
  return out;
}

// Sky above, ground below. Colours are irradiance on an upward and a downward facing surface.
export function hemisphereSH(sky, ground, sh = new Float32Array(12)) {
  sh.fill(0);
  for (let c = 0; c < 3; c++) { sh[c] = (sky[c] + ground[c]) / 2; sh[6 + c] = (sky[c] - ground[c]) / 2; }
  return sh;
}

export function blendSample(a, b, t) {
  for (let i = 0; i < 12; i++) a.sh[i] += (b.sh[i] - a.sh[i]) * t;
  a.sun += (b.sun - a.sun) * t; a.spec += (b.spec - a.spec) * t;
  a.keys = b.keys; a.rim = b.rim;
  return a;
}
