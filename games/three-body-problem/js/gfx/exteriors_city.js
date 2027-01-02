// The fabric of a modern city in a single draw: curtain walls, tiled housing slabs, banded offices and
// braced towers, each with its own glazing, weathering and lit rooms.
import * as THREE from './three.js';
import { patch, FACADE, shared, LOOK } from './mats.js';
import { built } from './exteriors_assets.js';
import { Soup } from './exteriors_mesh.js';

// styles: 0 plain, 1 curtain wall, 2 housing, 3 banded office, 4 braced diagrid, 5 vertical fins, 6 louvred plant, 7 lit crown, 8 punched stone
export const F = { plain: 0, curtain: 1, flats: 2, bands: 3, brace: 4, fins: 5, plant: 6, crown: 7, stone: 8 };

function cityMat() {
  return shared('xcity' + LOOK.tier, () => {
    const hi = LOOK.tier >= 2;
    const m = new THREE.MeshStandardMaterial({ roughness: 0.7, vertexColors: true });
    patch(m, 'facade', {
      key: 'xcity' + (hi ? 'h' : ''), u: { uNight: FACADE.uNight },
      vpars: 'attribute vec4 aX; varying vec4 vX; varying vec2 vF;\n', vmain: 'vX = aX; vF = uv;',
      fpars: `uniform float uNight; varying vec4 vX; varying vec2 vF;
float band(float x, float a, float b, float w){ return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }
`,
      frag: [
        ['#include <color_fragment>', `
float st = floor(vX.x + 0.5), seed = vX.y, H = vX.z, lit = vX.w;
vec3 tintC = vColor.rgb;
vec2 f = vF; vec2 fw = max(fwidth(f), vec2(1e-4));
float night = smoothstep(0.35, 0.9, uNight);
vec3 nz = texture2D(tNoise, f * 0.02 + seed * 7.0).rgb, nz2 = texture2D(tNoise, vec2(f.x * 0.3, f.y * 0.01) + seed).rgb;
vec3 wallC = tintC * (0.9 + 0.2 * nz.r); vec3 glassC = vec3(0.05, 0.065, 0.08);
float win = 0.0, rgh = 0.8, gmet = 0.75, grgh = 0.1, ao = 1.0, glow = 0.0; vec3 glowC = vec3(1.0, 0.75, 0.45); vec2 tilt = vec2(0.0);
vec2 cell = vec2(3.0, 3.6);
if (st == 1.0) cell = vec2(1.6, 4.0); else if (st == 2.0) cell = vec2(3.6, 2.9); else if (st == 3.0) cell = vec2(3.0, 3.8); else if (st == 4.0) cell = vec2(3.0, 4.2); else if (st == 5.0) cell = vec2(2.4, 3.8); else if (st == 8.0) cell = vec2(4.0, 4.0);
vec2 g = f / cell, id = floor(g), fr = fract(g), gw = fw / cell;
float far = smoothstep(0.3, 0.9, max(gw.x, gw.y));
float r1 = h21(id + seed * 57.0), r2 = h21(id * 1.31 + seed * 13.0 + 3.0), rc = h21(vec2(id.x, seed * 31.0)), rr = h21(vec2(id.y, seed * 17.0));
float cover = 0.5;
if (st == 1.0) { // curtain wall: spandrels at each floor, fine mullions
  float sp = band(fr.y, 0.0, 0.22, gw.y), mu = 1.0 - band(fr.x, 0.04, 0.96, gw.x);
  win = (1.0 - sp) * (1.0 - mu); cover = 0.72;
  wallC = tintC * 0.45; rgh = 0.35; glassC = tintC * 0.5; gmet = 0.8; grgh = 0.12 + r1 * 0.08;
  tilt = (vec2(r1, r2) - 0.5) * 0.05;
  glow = step(0.45, rr) * step(0.3, h21(vec2(floor(id.x / 4.0), id.y) + seed)) * (0.5 + 0.5 * r2);
  glowC = mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.85, 0.65), step(0.7, fract(seed * 7.3)));
} else if (st == 2.0) { // housing: alternating windows and glazed balconies
  float bal = step(0.5, fract(floor(id.x / 2.0) * 0.5 + seed));
  float w1 = band(fr.x, 0.22, 0.78, gw.x) * band(fr.y, 0.32, 0.82, gw.y), w2 = band(fr.x, 0.06, 0.94, gw.x) * band(fr.y, 0.36, 0.9, gw.y);
  win = mix(w1, w2, bal); cover = 0.38;
  wallC *= mix(1.0, 0.82, bal * band(fr.y, 0.0, 0.36, gw.y));
  ao = 1.0 - 0.35 * band(fr.y, 0.86, 1.0, gw.y) * bal;
  // air conditioners beside the windows
  float ac = (1.0 - bal) * band(fr.x, 0.8, 0.97, gw.x) * band(fr.y, 0.12, 0.3, gw.y) * step(0.4, r2);
  wallC = mix(wallC, vec3(0.6), ac * (1.0 - far));
  glassC = mix(vec3(0.04, 0.05, 0.06), vec3(0.3, 0.28, 0.25) * (0.5 + r2), step(0.6, r1) * 0.7); gmet = 0.5; grgh = 0.15;
  glow = step(0.62, r2) * (0.4 + 0.6 * r1); glowC = mix(vec3(1.0, 0.72, 0.42), vec3(0.8, 0.9, 1.0), step(0.75, r1));
  wallC *= 1.0 - 0.18 * nz2.g * (1.0 - fr.y);
} else if (st == 3.0) { // ribbon windows
  win = band(fr.y, 0.3, 0.78, gw.y) * band(fr.x, 0.03, 0.97, gw.x); cover = 0.45;
  ao = 1.0 - 0.4 * band(fr.y, 0.7, 0.78, gw.y);
  glassC = vec3(0.06, 0.08, 0.09); glow = step(0.5, h21(vec2(floor(id.x / 3.0), id.y) + seed * 9.0)) * 0.8; glowC = vec3(0.85, 0.92, 1.0);
} else if (st == 4.0) { // irregular diagonal bracing over dark glass, denser where the loads gather
  vec2 q = vec2(f.x + f.y * 0.8, f.x - f.y * 0.8);
  float lw = max(fw.x, fw.y) * 1.2;
  float br = 0.0, P = 48.0;
  for (int i = 0; i < 3; i++) {
    vec2 id2 = floor(q / P), d2 = abs(fract(q / P + 0.5) - 0.5) * P;
    vec2 e2 = floor(q / P + 0.5);
    float zone = texture2D(tNoise, (id2 * P) * 0.0016 + seed).r;
    float keep = i == 0 ? 0.9 : i == 1 ? zone * 1.4 - 0.3 : zone * 1.6 - 0.75;
    float w = 0.6 - float(i) * 0.12;
    float on1 = step(h21(vec2(e2.x, id2.y) + float(i) * 17.0), keep), on2 = step(h21(vec2(id2.x, e2.y) + float(i) * 31.0 + 5.0), keep);
    br = max(br, max(on1 * (1.0 - smoothstep(w, w + lw, d2.x)), on2 * (1.0 - smoothstep(w, w + lw, d2.y))) * min(1.0, (w * 2.0 + lw * 0.5) / (w * 2.0 + lw)));
    P *= 0.5;
  }
  float mu = (1.0 - band(fr.y, 0.08, 1.0, gw.y)) * 0.5;
  win = (1.0 - br) * (1.0 - mu * (1.0 - far)); cover = 0.85; far *= 0.3;
  wallC = tintC * 0.7; rgh = 0.5; glassC = tintC * 0.4; gmet = 0.7; grgh = 0.14 + r1 * 0.1; tilt = (vec2(r1, r2) - 0.5) * 0.04;
  glow = step(0.55, rr) * step(0.4, r2) * 0.7; glowC = vec3(1.0, 0.85, 0.65);
} else if (st == 5.0) { // deep vertical fins
  win = band(fr.x, 0.3, 0.85, gw.x) * band(fr.y, 0.08, 0.95, gw.y); cover = 0.48;
  ao = 1.0 - 0.5 * band(fr.x, 0.3, 0.45, gw.x); wallC *= 0.85 + 0.3 * band(fr.x, 0.0, 0.15, gw.x);
  glassC = vec3(0.07, 0.08, 0.1); glow = step(0.6, r1) * step(0.3, rr) * 0.8; glowC = vec3(1.0, 0.85, 0.6);
} else if (st == 6.0) {
  float lv = band(fract(f.y / 0.8), 0.0, 0.5, fw.y / 0.8); wallC *= mix(0.6 + 0.4 * lv, 0.8, smoothstep(0.3, 1.0, fw.y / 0.8)); rgh = 0.5;
} else if (st == 8.0) {
  win = band(fr.x, 0.25, 0.75, gw.x) * band(fr.y, 0.25, 0.8, gw.y); cover = 0.28;
  ao = 1.0 - 0.4 * band(fr.y, 0.72, 0.8, gw.y) * win;
  wallC *= 1.0 - 0.2 * nz2.r * band(fr.x, 0.25, 0.75, gw.x) * (1.0 - step(0.25, fr.y));
  glow = step(0.65, r1) * 0.9;
}
vec3 room = vec3(0.0); float hasRoom = 0.0;
${hi ? `if (win > 0.01 && far < 0.99 && st != 4.0) {
  // a room behind every pane: follow the view ray into a box
  vec3 V = normalize(vW - cameraPosition), N = normalize(vWN), T = normalize(cross(vec3(0.0, 1.0, 0.0), N) + 1e-5);
  vec2 rc = st == 1.0 ? vec2(4.8, 4.0) : cell; vec2 rg = f / rc, rid = floor(rg), rf = fract(rg);
  vec3 d = vec3(dot(V, T) / rc.x, V.y / rc.y, max(-dot(V, N), 0.05) / 5.0);
  vec3 o = vec3(rf, 0.0);
  vec3 tt = (step(0.0, d) - o) / (d + vec3(1e-5));
  float t = min(min(tt.x, tt.y), tt.z); vec3 p = o + d * t;
  float q = h21(rid + seed * 23.0);
  vec3 wc = mix(vec3(0.55, 0.52, 0.48), vec3(0.45, 0.5, 0.55), q);
  if (t == tt.y) room = d.y > 0.0 ? wc * (1.0 + 1.5 * step(0.6, fract(p.x * 3.0)) * step(0.5, fract(p.z * 3.0))) : wc * 0.35;
  else if (t == tt.x) room = wc * 0.7;
  else room = wc * (0.8 + 0.3 * step(0.4, p.y)) * mix(0.5, 1.0, step(0.3, p.y) + step(0.5, fract(p.x * 2.0 + q)) * 0.5);
  room *= mix(1.0, 0.55, p.z); hasRoom = 1.0 - far;
}` : ''}
if (st > 0.0 && st != 6.0 && st != 7.0) {
  // plant floors and a blank parapet
  float plantF = (st == 2.0 || st == 4.0 || st == 8.0) ? 0.0 : step(mod(id.y + floor(seed * 10.0), 16.0), 0.5) * step(4.0, id.y);
  float top = step(H - 2.0, f.y);
  win *= (1.0 - plantF) * (1.0 - top);
  wallC *= 1.0 - plantF * 0.35;
  win = mix(win, cover * (1.0 - top), far);
  glow = mix(glow, 0.22, far);
  glassC *= 0.8 + 0.4 * r1 * (1.0 - far);
  // blinds drawn partway
  float bl = step(1.0 - r2 * 0.8, fr.y) * step(0.5, r1) * (1.0 - far);
  glow *= mix(1.0, 0.4, bl) * mix(0.6 + 0.6 * fr.y, 0.9, far);
  glow *= mix(1.0, dot(room, vec3(0.6)) * 1.3, hasRoom);
  glassC = mix(glassC, glassC * 0.7 + room * 0.05, hasRoom);
  glassC = mix(glassC, vec3(0.35, 0.34, 0.32), bl * 0.35 * step(1.5, st));
}
// grime toward the street and streaks from the roof
float foot = smoothstep(0.0, 14.0, f.y);
wallC *= (0.78 + 0.22 * foot) * (1.0 - 0.15 * smoothstep(H - 20.0, H, f.y) * nz2.r);
diffuseColor.rgb = mix(wallC, glassC, win);
float roughnessFactor = mix(rgh, grgh, win);
`],
        ['#include <roughnessmap_fragment>', ''],
        ['#include <metalnessmap_fragment>', 'float metalnessFactor = mix(st == 4.0 || st == 1.0 ? 0.4 : 0.0, gmet, win);'],
        ['#include <normal_fragment_maps>', hi ? `{ vec3 tx = normalize(cross(vec3(0.0, 1.0, 0.0), vWN) + 1e-5); normal = normalize(normal + mat3(viewMatrix) * (tx * tilt.x + vec3(0.0, tilt.y, 0.0)) * win * (1.0 - far)); }` : ''],
        ['#include <emissivemap_fragment>', `
totalEmissiveRadiance += glowC * win * glow * night * lit * 1.5;
if (st == 7.0) totalEmissiveRadiance += tintC * night * lit * 2.0;
// city glow washing up the lower storeys
totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.7, 0.45) * night * 0.12 * exp(-max(f.y, 0.0) / 18.0);`],
        ['#include <aomap_fragment>', `#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= ao; reflectedLight.directDiffuse *= mix(1.0, ao, 0.6); { // glass mirrors the darker city around it as well as the sky
    vec3 V = normalize(vW - cameraPosition), Rf = reflect(V, normalize(vWN));
    float sky = texture2D(tNoise, vec2(atan(Rf.z, Rf.x) * 1.5 + seed, 0.3)).r;
    float hor = (sky - 0.3) * 0.9 - f.y * 0.004;
    float occ = smoothstep(hor - 0.03, hor + 0.03, Rf.y);
    float blocks = 0.6 + 0.8 * texture2D(tNoise, vec2(atan(Rf.z, Rf.x) * 6.0, Rf.y * 3.0)).g;
    reflectedLight.indirectSpecular *= mix(1.0, mix(0.22 * blocks, 1.15, occ), win);
    reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(3.0)) * mix(1.0, 0.5, win);
  }`],
      ],
    });
    return m;
  });
}

const _c = new THREE.Color();
// Collects city geometry for a kit.
export class City {
  constructor(k) { this.k = k; this.s = new Soup(); this.M = [0, 0, 0, 1, 0]; this.seed = 0.5; this.lit = 1; this.H = 100; }
  at(x, y, z, ry, f) { const o = this.M; const [X, Y, Z] = this.w(x, y, z); const a = Math.atan2(o[4], o[3]) + ry; this.M = [X, Y, Z, Math.cos(a), Math.sin(a)]; f(this); this.M = o; return this; }
  w(x, y, z) { const [X, Y, Z, c, s] = this.M; return [X + x * c + z * s, Y + y, Z - x * s + z * c]; }
  // One face. uvs in metres along and up.
  quad(a, b, c, d, st, col, uv, shade = 1) {
    const A = this.w(...a), B = this.w(...b), C = this.w(...c), D = this.w(...d);
    let ux = C[0] - A[0], uy = C[1] - A[1], uz = C[2] - A[2], vx = D[0] - B[0], vy = D[1] - B[1], vz = D[2] - B[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    _c.set(col); const i = this.s.k, P = [A, B, C, D];
    for (let j = 0; j < 4; j++) { const sh = Array.isArray(shade) ? shade[j] : shade; this.s.v(P[j][0], P[j][1], P[j][2], nx, ny, nz, uv[j * 2], uv[j * 2 + 1], _c.r * sh, _c.g * sh, _c.b * sh, st, this.seed, this.H, this.lit); }
    this.s.quad(i, i + 1, i + 2, i + 3);
  }
  // Extrude a plan (list of [x,z], any winding) from y0 to y1. `top` may scale or shift the upper ring.
  prism(pts, y0, y1, st, col, { k = 1, kx = k, kz = k, ox = 0, oz = 0, cap = 0x55534f, under = false, v0 = y0, smooth = false } = {}) {
    let area = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
    const P = area > 0 ? pts.slice().reverse() : pts, n = P.length;
    let cx = 0, cz = 0; for (const p of P) { cx += p[0] / n; cz += p[1] / n; }
    const U = P.map(p => [cx + (p[0] - cx) * kx + ox, cz + (p[1] - cz) * kz + oz]);
    let len = 0;
    if (smooth) {
      _c.set(col); const base = this.s.k, c = this.M[3], s = this.M[4];
      for (let i = 0; i <= n; i++) {
        const j = i % n, a = P[(j + n - 1) % n], b = P[(j + 1) % n];
        let nx = -(b[1] - a[1]), nz = b[0] - a[0]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
        const ny = (1 - k) * Math.hypot(P[j][0] - cx, P[j][1] - cz) / (y1 - y0);
        const wx = nx * c + nz * s, wz = -nx * s + nz * c;
        if (i) len += Math.hypot(P[j][0] - P[i - 1][0], P[j][1] - P[i - 1][1]);
        const A = this.w(P[j][0], y0, P[j][1]), B = this.w(U[j][0], y1, U[j][1]);
        this.s.v(A[0], A[1], A[2], wx, ny, wz, len, v0, _c.r, _c.g, _c.b, st, this.seed, this.H, this.lit);
        this.s.v(B[0], B[1], B[2], wx, ny, wz, len, v0 + y1 - y0, _c.r, _c.g, _c.b, st, this.seed, this.H, this.lit);
        if (i) { const q = base + i * 2; this.s.quad(q - 2, q, q + 1, q - 1); }
      }
    } else for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, l = Math.hypot(P[j][0] - P[i][0], P[j][1] - P[i][1]), v1 = v0 + y1 - y0;
      this.quad([P[i][0], y0, P[i][1]], [P[j][0], y0, P[j][1]], [U[j][0], y1, U[j][1]], [U[i][0], y1, U[i][1]], st, col, [len, v0, len + l, v0, len + l, v1, len, v1]);
      len += l + 0.0;
    }
    const lid = (R, y, up, colr) => {
      _c.set(colr); const T = THREE.ShapeUtils.triangulateShape(R.map(p => new THREE.Vector2(p[0], p[1])), []), base = this.s.k;
      for (const p of R) { const A = this.w(p[0], y, p[1]); this.s.v(A[0], A[1], A[2], 0, up ? 1 : -1, 0, p[0], p[1], _c.r, _c.g, _c.b, 0, this.seed, 1e4, 0); }
      for (const [a, b, c] of T) { const cr = (R[b][0] - R[a][0]) * (R[c][1] - R[a][1]) - (R[b][1] - R[a][1]) * (R[c][0] - R[a][0]); if ((cr < 0) === up) this.s.tri(base + a, base + b, base + c); else this.s.tri(base + a, base + c, base + b); }
    };
    if (cap !== null && kx > 0.01) lid(U, y1, true, cap);
    if (under) lid(P, y0, false, new THREE.Color(col).multiplyScalar(0.5).getHex());
    return this;
  }
  box(x, y, z, w, h, d, st, col, o) { return this.prism(rect(x, z, w, d), y, y + h, st, col, o); }
  // A thin member between two points.
  strut(a, b, r, col, st = 0) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), t = B.clone().sub(A).normalize();
    const u = new THREE.Vector3(0, 1, 0); if (Math.abs(t.y) > 0.9) u.set(1, 0, 0); u.cross(t).normalize().multiplyScalar(r); const v = t.clone().cross(u);
    const C = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => u.clone().multiplyScalar(i).addScaledVector(v, j));
    for (let i = 0; i < 4; i++) { const p = C[i], q = C[(i + 1) % 4]; this.quad(A.clone().add(p).toArray(), A.clone().add(q).toArray(), B.clone().add(q).toArray(), B.clone().add(p).toArray(), st, col, [0, 50, 1, 50, 1, 51, 0, 51]); }
    return this;
  }
}
export const rect = (x, z, w, d) => [[x - w / 2, z + d / 2], [x + w / 2, z + d / 2], [x + w / 2, z - d / 2], [x - w / 2, z - d / 2]];
export const chamfer = (x, z, w, d, c) => { const a = w / 2, b = d / 2; return [[-a + c, b], [a - c, b], [a, b - c], [a, -b + c], [a - c, -b], [-a + c, -b], [-a, -b + c], [-a, b - c]].map(p => [x + p[0], z + p[1]]); };
export const ngon = (x, z, r, n, rz = r, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + i / n * Math.PI * 2; return [x + Math.sin(a) * r, z + Math.cos(a) * rz]; });

export function cityOf(k) {
  if (k.city) return k.city;
  const C = k.city = new City(k);
  built(k, (g, o) => { if (C.s.k) { const m = C.s.mesh(cityMat(), { name: 'city', cast: o.shadow !== false, receive: true }); g.add(m); } k.city = null; });
  return C;
}
