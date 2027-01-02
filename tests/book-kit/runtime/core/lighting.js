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
  a.keys = b.keys; a.rim = b.rim; if (b.live !== undefined || a.live !== undefined) a.live = !!b.live;
  return a;
}

export function copySample(a, out = makeSample()) {
  out.sh.set(a.sh); out.keys = (a.keys || []).map(k => ({ dir: [...k.dir], col: [...k.col] }));
  out.sun = a.sun ?? 1; out.spec = a.spec ?? 1; out.rim = a.rim ? [...a.rim] : null; out.live = !!a.live;
  return out;
}
// Mean irradiance level of a sample, keys included.
export const sampleLevel = s => luminance(s.sh[0], s.sh[1], s.sh[2]) + (s.keys || []).reduce((t, k) => t + luminance(k.col[0], k.col[1], k.col[2]) * 0.25, 0);
// Adds a distant light of irradiance `col` arriving from `dir` to L1 coefficients.
export function addLobe(sh, dir, col, k = 1) {
  for (let c = 0; c < 3; c++) { const e = col[c] * k * 0.25; sh[c] += e; sh[3 + c] += 2 * e * dir[0]; sh[6 + c] += 2 * e * dir[1]; sh[9 + c] += 2 * e * dir[2]; }
  return sh;
}
