// Small helpers shared by the nature runtime. No renderer access.
import * as THREE from '../three.js';
import { clamp, lerp, smooth, rng, hash } from '../core/util.js';
export { clamp, lerp, smooth, rng, hash };

export const D2R = Math.PI / 180, R2D = 180 / Math.PI;
export const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

// Direction from [x,y,z], Vector3, {dir} or {azimuthDeg, elevationDeg}. Azimuth 0 faces +z, 90 faces +x.
export function dirOf(d, out = new THREE.Vector3()) {
  if (Array.isArray(d) || ArrayBuffer.isView(d)) return out.set(d[0], d[1], d[2]).normalize();
  if (d?.isVector3 || (d && d.x !== undefined && d.y !== undefined)) return out.set(d.x, d.y, d.z).normalize();
  if (d?.dir) return dirOf(d.dir, out);
  const az = (d?.azimuthDeg ?? 0) * D2R, el = (d?.elevationDeg ?? 30) * D2R;
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
}
export const dirArr = d => dirOf(d).toArray();
export const anglesOf = d => ({ azimuthDeg: Math.atan2(d[0], d[2]) * R2D, elevationDeg: Math.asin(clamp(d[1], -1, 1)) * R2D });

// Linear RGB from an array, THREE.Color, hex number or '#rrggbb'.
export function rgb(c, def = [1, 1, 1]) {
  if (c == null) return def.slice();
  if (Array.isArray(c) || ArrayBuffer.isView(c)) return [c[0], c[1], c[2]];
  if (c.isColor) return [c.r, c.g, c.b];
  if (c.kelvin) return kelvin(c.kelvin);
  const k = new THREE.Color(c); return [k.r, k.g, k.b];
}

// Blackbody colour, normalised so the largest channel is 1.
export function kelvin(T) {
  const t = clamp(T, 1000, 40000) / 100;
  const r = t <= 66 ? 255 : 329.698727446 * (t - 60) ** -0.1332047592;
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * (t - 60) ** -0.0755148492;
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const o = [r, g, b].map(v => { v = clamp(v, 0, 255) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const m = Math.max(...o); return o.map(v => v / m);
}

export const isObj = o => o && typeof o === 'object' && !Array.isArray(o) && !ArrayBuffer.isView(o) && !o.isVector3 && !o.isColor && !o.isTexture && !o.isObject3D && Object.getPrototypeOf(o) === Object.prototype;
export function merge(a, b) {
  const o = { ...a };
  for (const k in b || {}) {
    if (b[k] === undefined) continue;
    o[k] = isObj(a?.[k]) && isObj(b[k]) ? merge(a[k], b[k]) : b[k];
  }
  return o;
}

// ------------------------------------------------------------------ noise
export function makeNoise(seed = 1) {
  const r = rng(seed), p = new Uint8Array(512), g = new Float32Array(512);
  const perm = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
  for (let i = 0; i < 256; i++) { const a = r() * Math.PI * 2; g[i * 2] = Math.cos(a); g[i * 2 + 1] = Math.sin(a); }
  // gradient noise, about -1..1
  const n = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    let k = p[p[X] + Y] * 2; const a = g[k] * xf + g[k + 1] * yf;
    k = p[p[X + 1] + Y] * 2; const b = g[k] * (xf - 1) + g[k + 1] * yf;
    k = p[p[X] + Y + 1] * 2; const c = g[k] * xf + g[k + 1] * (yf - 1);
    k = p[p[X + 1] + Y + 1] * 2; const d = g[k] * (xf - 1) + g[k + 1] * (yf - 1);
    return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.5;
  };
  n.fbm = (x, y, oct = 4, gain = 0.5) => {
    let s = 0, a = 0.5, t = 0;
    for (let i = 0; i < oct; i++) { s += a * n(x, y); t += a; a *= gain; const nx = 1.6 * x - 1.2 * y + 17.3; y = 1.2 * x + 1.6 * y + 9.1; x = nx; }
    return s / t;
  };
  n.ridge = (x, y, oct = 5) => {
    let s = 0, a = 0.5, w = 1, t = 0;
    for (let i = 0; i < oct; i++) { let v = 1 - Math.abs(n(x, y)); v *= v; v *= w; w = clamp(v * 1.8); s += v * a; t += a; a *= 0.5; const nx = 1.6 * x - 1.2 * y + 3.1; y = 1.2 * x + 1.6 * y + 7.7; x = nx; }
    return s / t;
  };
  return n;
}

// ------------------------------------------------------------------ regions
export function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  const t = l > 0 ? clamp(((px - ax) * dx + (pz - az) * dz) / l) : 0;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}
export function inPoly(x, z, P) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, zi] = P[i], [xj, zj] = P[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
  }
  return c;
}
const xz = p => (p.length > 2 ? [p[0], p[2]] : p);

// Catmull-Rom resample of a polyline.
export function spline(points, step = 2) {
  const P = points.map(xz);
  if (P.length < 3) return P;
  const out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)];
    const n = Math.max(1, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3)));
    }
  }
  out.push(P[P.length - 1]);
  return out;
}

// Compiles a region into { at(x,z) -> 0..1, dist(x,z) -> signed distance (negative inside), box }.
export function region(r, feather = 2) {
  if (typeof r === 'function') return { at: r, dist: (x, z) => (r(x, z) > 0.5 ? -1 : 1), box: null, src: {} };
  const f = Math.max(1e-3, r.featherM ?? feather);
  let dist, box;
  if (r.polygon) {
    const P = r.polygon.map(xz);
    dist = (x, z) => { let d = Infinity; for (let i = 0, j = P.length - 1; i < P.length; j = i++) d = Math.min(d, segDist(x, z, P[j][0], P[j][1], P[i][0], P[i][1])); return inPoly(x, z, P) ? -d : d; };
    box = [Math.min(...P.map(p => p[0])), Math.min(...P.map(p => p[1])), Math.max(...P.map(p => p[0])), Math.max(...P.map(p => p[1]))];
  } else if (r.points) {
    const P = r.smooth === false ? r.points.map(xz) : spline(r.points, Math.max(1, (r.widthM ?? 3) * 0.75)), w = (r.widthM ?? 3) / 2;
    dist = (x, z) => { let d = Infinity; for (let i = 1; i < P.length; i++) d = Math.min(d, segDist(x, z, P[i - 1][0], P[i - 1][1], P[i][0], P[i][1])); return d - w; };
    box = [Math.min(...P.map(p => p[0])) - w, Math.min(...P.map(p => p[1])) - w, Math.max(...P.map(p => p[0])) + w, Math.max(...P.map(p => p[1])) + w];
  } else if (r.bounds) {
    const b = r.bounds, cx = (b[0] + b[2]) / 2, cz = (b[1] + b[3]) / 2, hx = (b[2] - b[0]) / 2, hz = (b[3] - b[1]) / 2;
    dist = (x, z) => { const dx = Math.abs(x - cx) - hx, dz = Math.abs(z - cz) - hz; return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0); };
    box = b.slice();
  } else {
    const c = xz(r.center || [r.x || 0, r.z || 0]), R = r.radiusM ?? r.r ?? 5;
    dist = (x, z) => Math.hypot(x - c[0], z - c[1]) - R;
    box = [c[0] - R, c[1] - R, c[0] + R, c[1] + R];
  }
  const B = [box[0] - f, box[1] - f, box[2] + f, box[3] + f];
  return { dist, box: B, src: r, feather: f, at: (x, z) => (x < B[0] || z < B[1] || x > B[2] || z > B[3] ? 0 : 1 - smooth(-f / 2, f / 2, dist(x, z))) };
}
export function regions(list, feather) {
  const R = (Array.isArray(list) ? list : list ? [list] : []).map(r => region(r, feather));
  const at = (x, z) => { let m = 0; for (const r of R) { const v = r.at(x, z); if (v > m) m = v; } return m; };
  at.list = R; return at;
}

// ------------------------------------------------------------------ textures
export function dataTex(data, w, h, { format = THREE.RGBAFormat, type = THREE.UnsignedByteType, repeat = false, linear = true, mips = false, srgb = false } = {}) {
  const t = new THREE.DataTexture(data, w, h, format, type);
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.magFilter = linear ? THREE.LinearFilter : THREE.NearestFilter;
  t.minFilter = mips ? THREE.LinearMipmapLinearFilter : t.magFilter;
  t.generateMipmaps = mips;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

// Equirect RGB float (row 0 = zenith) -> half-float DataTexture in three.js orientation (row 0 = nadir).
export function equirectTexture(img, tex = null, mips = false) {
  const { width: w, height: h, data } = img;
  let a = tex?.image?.data;
  if (!a || tex.image.width !== w || tex.image.height !== h) { a = new Uint16Array(w * h * 4); tex = null; }
  const one = THREE.DataUtils.toHalfFloat(1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = (y * w + x) * 3, d = ((h - 1 - y) * w + x) * 4;
    a[d] = THREE.DataUtils.toHalfFloat(Math.min(60000, data[s])); a[d + 1] = THREE.DataUtils.toHalfFloat(Math.min(60000, data[s + 1])); a[d + 2] = THREE.DataUtils.toHalfFloat(Math.min(60000, data[s + 2])); a[d + 3] = one;
  }
  if (tex) { tex.needsUpdate = true; return tex; }
  tex = dataTex(a, w, h, { type: THREE.HalfFloatType, mips });
  tex.wrapS = THREE.RepeatWrapping; tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}

export function equirectDir(u, v, out = [0, 0, 0]) {
  const phi = (u - 0.5) * Math.PI * 2, th = (v - 0.5) * Math.PI, c = Math.cos(th);
  out[0] = Math.cos(phi) * c; out[1] = Math.sin(th); out[2] = Math.sin(phi) * c; return out;
}

// L1 irradiance SH (core/lighting.js layout) of an equirect image with row 0 up.
export function shFromEquirect({ width: w, height: h, data }, sh = new Float32Array(12)) {
  const acc = new Float64Array(12), d = [0, 0, 0]; let wsum = 0;
  const step = Math.max(1, Math.floor(w / 128));
  for (let y = 0; y < h; y += step) {
    const v = 1 - (y + 0.5) / h, wt = Math.cos((v - 0.5) * Math.PI);
    for (let x = 0; x < w; x += step) {
      equirectDir((x + 0.5) / w, v, d); const i = (y * w + x) * 3; wsum += wt;
      for (let c = 0; c < 3; c++) { const L = data[i + c] * wt; acc[c] += L; acc[3 + c] += L * d[0]; acc[6 + c] += L * d[1]; acc[9 + c] += L * d[2]; }
    }
  }
  const k = 4 * Math.PI / wsum;
  // E(n) = (L0 integral)/4 + (2/3)*(3/4)*(integral of L*d) . n
  for (let c = 0; c < 3; c++) { sh[c] = acc[c] * k / 4; for (let j = 1; j < 4; j++) sh[j * 3 + c] = acc[j * 3 + c] * k * 0.5; }
  return sh;
}

export function encodeRGBE(data) {
  const n = data.length / 3, o = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2], m = Math.max(r, g, b);
    if (m < 1e-32) continue;
    const e = Math.floor(Math.log2(m)) + 1, s = 256 / 2 ** e;
    o[i * 4] = Math.min(255, r * s); o[i * 4 + 1] = Math.min(255, g * s); o[i * 4 + 2] = Math.min(255, b * s); o[i * 4 + 3] = e + 128;
  }
  return o;
}
export function decodeRGBE(a, scale = 1) {
  const n = a.length / 4, o = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const e = a[i * 4 + 3]; if (!e) continue; const s = 2 ** (e - 136) * scale; o[i * 3] = (a[i * 4] + 0.5) * s; o[i * 3 + 1] = (a[i * 4 + 1] + 0.5) * s; o[i * 3 + 2] = (a[i * 4 + 2] + 0.5) * s; }
  return o;
}

export function disposeTree(root) {
  root.traverse(o => { o.geometry?.dispose(); const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(x => x.dispose()); if (o.isInstancedMesh) o.dispose(); });
}
export function countTris(root) {
  let tris = 0, calls = 0;
  root.traverseVisible(o => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry, n = Math.min(g.index ? g.index.count : g.attributes.position?.count || 0, g.drawRange.count);
    const inst = o.isInstancedMesh ? o.count : g.isInstancedBufferGeometry ? g.instanceCount : 1;
    if (!inst || !isFinite(inst)) return;
    tris += n / 3 * inst; calls += Array.isArray(o.material) ? Math.max(1, g.groups.length) : 1;
  });
  return { tris: Math.round(tris), calls };
}
