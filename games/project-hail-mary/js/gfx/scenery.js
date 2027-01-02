// Reusable scenery: rooms, cabins, open ground, planets, stars, ships and light.
import * as THREE from 'three';
import { Kit, fbm2, noise2, noiseTex, waterMat, litMat } from './kit.js';
import { atmos, look } from './atmos.js';
import { model, info } from './models.js';
import { painted } from './paint.js';
import { clearMat } from './rocky.js';
import { rng, TAU, clamp } from '../util.js';

export const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const PI = Math.PI;
/** How far behind the stage a point lies, seen from the usual camera at +z. */
export const depthOf = (x, z, yaw = 0) => -(x * Math.sin(yaw) + z * Math.cos(yaw));
/** World position from (right, back) offsets in the usual view. */
export const view = (right, back, yaw = 0, cx = 0, cz = 0) => [cx + right * Math.cos(yaw) - back * Math.sin(yaw), cz - right * Math.sin(yaw) - back * Math.cos(yaw)];

function mesh(P, C, I) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const grid = (rows, seg, I, wrap = true) => { const n = wrap ? seg : seg - 1; for (let i = 0; i < rows; i++) for (let j = 0; j < n; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg; I.push(a, b, a + seg, b, b + seg, a + seg); } return I; };

/**
 * Open ground. The middle stays flat for the cast; beyond R it rolls away into hills and haze.
 * o: { flat, amp, seed, shape(x,z,y), col(x,z,y), far, hills, back (extra rise behind), island }
 */
export function land(k, key, R, o = {}) {
  const flat = o.flat ?? R * 0.45, amp = o.amp ?? 1.5, seed = o.seed || 0, far = o.island ? R : o.far || 150, rise = o.hills ?? 10, yaw = o.yaw ?? 0;
  const edge = o.island ? a => R * (0.9 + 0.12 * noise2(Math.cos(a) * 1.5 + seed, Math.sin(a) * 1.5 + 3)) : () => far;
  const h = (x, z) => {
    const d = Math.hypot(x, z); let y = (fbm2(x * 0.08 + seed, z * 0.08) - 0.5) * 2 * amp * sm(flat, flat + 6, d);
    if (!o.island && d > R * 0.8) {
      const out = sm(R * 0.8, far * 0.7, d), behind = 0.35 + 0.65 * sm(-0.3, 0.8, depthOf(x, z, yaw) / d);
      y += out * rise * behind * (0.3 + 1.4 * fbm2(x * 0.025 + seed * 3, z * 0.025 + 5));
    }
    if (o.shape) y = o.shape(x, z, y);
    return y;
  };
  const inner = o.rings || (k.detail ? 30 : 20), outer = o.island ? 0 : 16, seg = k.detail ? 96 : 64, P = [], C = [];
  const tint = o.col || (() => [1, 1, 1]);
  for (let i = 0; i <= inner + outer; i++) for (let j = 0; j < seg; j++) {
    const a = j / seg * TAU, r = i <= inner ? (o.island ? edge(a) : R) * (i / inner) : R + (far - R) * ((i - inner) / outer) ** 1.8;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, y = h(x, z);
    P.push(x, y, z); const c = tint(x, z, y), v = 0.86 + 0.28 * fbm2(x * 0.2, z * 0.2), hue = (fbm2(x * 0.07 + 9, z * 0.07) - 0.5) * (o.vary ?? 0.25);
    C.push(c[0] * v * (1 + hue), c[1] * v, c[2] * v * (1 - hue));
  }
  k.add(key, mesh(P, C, grid(inner + outer, seg, [])), { ao: false, planar: true, cast: false, shape: { kind: 'ground' } });
  if (o.island) {
    const depth = o.depth ?? R * 0.6, S = [], SC = [], L = 7;
    for (let l = 0; l <= L; l++) for (let j = 0; j < seg; j++) {
      const a = j / seg * TAU, t = l / L, r0 = edge(a), n = noise2(j * 0.7 + l * 3.1, seed + l);
      const r = l === 0 ? r0 : r0 * (1 - t ** 1.3 * 0.92) * (0.9 + 0.2 * n), x = Math.cos(a) * r, z = Math.sin(a) * r;
      const y0 = h(Math.cos(a) * r0, Math.sin(a) * r0);
      S.push(x, l === 0 ? y0 : Math.min(y0, 0) - 0.6 - t * depth + (n - 0.5) * 1.5 * t, z); const v = 1 - t * 0.6; SC.push(v, v, v);
    }
    k.add(o.under || 'rock:#8a8078', mesh(S, SC, grid(L, seg, [])), { ao: false, shape: { kind: 'shell', smooth: 2, iso: true, test: () => false } });
  }
  k.height = h; k.land = h; k.landKey = key; k.edge = edge; k.landR = R;
  return h;
}

/** Scatter models over the land. */
export function spread(k, names, n, o = {}) {
  const r = rng(o.seed || n * 7 + names.length), h = k.height || (() => 0);
  let placed = 0; if (!k.detail) n = Math.ceil(n * 0.5);
  for (let i = 0; i < n * 5 && placed < n; i++) {
    const a = r() * TAU, d = (o.r0 ?? 6) + Math.sqrt(r()) * ((o.r1 ?? 16) - (o.r0 ?? 6)), x = Math.cos(a) * d + (o.x || 0), z = Math.sin(a) * d + (o.z || 0);
    if (k.edge && Math.hypot(x, z) > k.edge(Math.atan2(z, x)) - 0.8) continue;
    if (o.back && z > (o.back === true ? 2 : o.back)) continue; // keep the near side clear
    if (o.clump && fbm2(x * 0.15 + 3, z * 0.15) < o.clump) continue;
    const y = h(x, z); if (o.ok && !o.ok(x, z, y)) continue;
    k.many(r.pick([].concat(names)), x, y - (o.sink ?? 0.05), z, r() * TAU, r.r(o.s0 ?? 0.8, o.s1 ?? 1.25), o.mat); placed++;
  }
}

/** A weathered outcrop or mesa with strata. */
export function crag(k, key, x, y, z, r, h, o = {}) {
  const seg = o.seg || 28, L = o.rows || 14, P = [], C = [], I = [], seed = o.seed ?? x * 0.37 + z * 0.11, top = o.top ?? 0.55, sx = o.sx || 1, sz = o.sz || 1;
  for (let l = 0; l <= L; l++) for (let j = 0; j < seg; j++) {
    const a = j / seg * TAU, t = l / L, ca = Math.cos(a), sa = Math.sin(a);
    const n = fbm2(ca * 1.3 + seed, sa * 1.3 + t * 1.5), fine = noise2(ca * 5 + seed, sa * 5 + t * 6);
    const ledge = Math.floor(t * 5 + n) / 5, prof = 1 + (top - 1) * (t * 0.6 + ledge * 0.4) + 0.35 * (1 - sm(0, 0.25, t));
    const rr = r * prof * (0.7 + 0.6 * n) * (0.94 + 0.12 * fine) * (l === L ? 0.85 : 1);
    P.push(x + ca * rr * sx, y - 0.5 + t * (h + 0.5) + (l === L ? (n - 0.5) * r * 0.3 : 0), z + sa * rr * sz);
    const v = (0.7 + 0.3 * sm(0, 0.4, t)) * (0.85 + 0.3 * noise2(t * 9, seed)); C.push(v, v * 0.98, v * 0.96);
  }
  for (let l = 0; l < L; l++) for (let j = 0; j < seg; j++) { const a = l * seg + j, b = l * seg + (j + 1) % seg; I.push(a, a + seg, b, b, a + seg, b + seg); }
  const c = P.length / 3; P.push(x, y + h + r * 0.08, z); C.push(1.05, 1.05, 1.05);
  for (let j = 0; j < seg; j++) I.push(L * seg + j, c, L * seg + (j + 1) % seg);
  const g = mesh(P, C, I), uv = [];
  for (let i = 0; i < P.length / 3; i++) uv.push((i % seg) / seg * Math.max(1, Math.round(r * 1.3)), P[i * 3 + 1] / 5);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (k.detail && (k.q?.clutter ?? 1) > 0 && r < 8 && k.near(x, y, z, r)) {
    // fallen blocks about the foot and knobs along the brow break up the outline
    const R = rng(Math.abs(seed * 1000) | 0);
    for (let i = 0; i < 7; i++) {
      const a = R() * TAU, s = r * R.r(0.1, 0.22), brow = i > 5, d = brow ? r * top * 0.8 : r * R.r(1.15, 1.6);
      const b = new THREE.SphereGeometry(s, 9, 7), B = b.attributes.position;
      for (let v = 0; v < B.count; v++) { const f = 0.8 + 0.4 * noise2(B.getX(v) / s * 1.7 + i * 3, B.getZ(v) / s * 1.7 + B.getY(v) / s); B.setXYZ(v, B.getX(v) * f, B.getY(v) * f * 0.75, B.getZ(v) * f); }
      b.computeVertexNormals();
      k.add(key, b, { x: x + Math.cos(a) * d * sx, y: brow ? y + h - s * 0.3 : y + s * 0.1, z: z + Math.sin(a) * d * sz, ry: a, ao: false, loose: true, col: [0.85, 0.83, 0.8] });
    }
  }
  k.add(key, g, { ao: false, uv: 'keep', shape: { kind: 'shell', smooth: 2, iso: true, gain: 1.3, max: r * 0.12, test: (px, py, pz) => Math.hypot((px - x) / sx, (pz - z) / sz) < r * 0.8 } });
}

/** A long rock face along local x, facing +z. */
export function cliff(k, key, x, z, w, h, ry, seed, top, o = {}) {
  const g = new THREE.PlaneGeometry(w, h, Math.ceil(w / 1.5), Math.ceil(h / 1.5)), P = g.attributes.position, y0 = top ?? h / 2 - 12, C = new Float32Array(P.count * 3), rough = o.rough ?? 1;
  for (let i = 0; i < P.count; i++) {
    const u = P.getX(i), v = P.getY(i), n = fbm2(u * 0.1 + seed * 9, v * 0.07), strata = Math.sin(v * 0.9 + n * 6) * 0.25;
    P.setZ(i, ((n - 0.5) * 8 + (fbm2(u * 0.45, v * 0.45 + seed) - 0.5) * 2 + strata) * rough - 1.5);
    const s = 0.75 + 0.4 * noise2(v * 0.6 + n * 3, seed); C.set([s, s, s], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.computeVertexNormals(); k.add(key, g, { x, y: y0 - h / 2, z, ry, ao: false, uvs: 2, shape: { kind: 'sheet' } });
}

/** Hanging cloth with folds. */
export function drape(k, key, x, y, z, w, h, o = {}) {
  const g = new THREE.PlaneGeometry(w, h, 16, 4), P = g.attributes.position, C = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { const u = P.getX(i) / w + 0.5, v = P.getY(i) / h + 0.5, f = Math.sin(u * (o.folds || 5) * TAU); P.setZ(i, f * (o.amp || 0.07)); P.setX(i, P.getX(i) * (o.tie ? 0.6 + 0.4 * Math.abs(v - 0.35) * 1.5 : 1)); const s = 0.7 + 0.3 * f; C.set([s, s, s], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.computeVertexNormals();
  return k.add(key.includes(':2') || !key.startsWith('#') ? key : key + ':2', g, { x, y: y + h / 2, z, ry: o.ry || 0, ao: false, shape: { kind: 'sheet' } });
}
/** A framed picture on a wall. */
export function picture(k, name, x, y, z, w, h, ry = 0, frame = '#2a2622:satin') {
  k.at(x, y, z, ry, () => { k.box(frame, 0, -0.08, 0, w + 0.16, h + 0.16, 0.06); k.pic(name, 0, 0, 0.04, w, h); });
}
/** Tiled painted floor. */
export function tiled(k, name, x, z, w, d, rep = 4, y = 0.01, tint = '#ffffff', round = false) {
  const g = (round ? new THREE.CircleGeometry(w, 64) : new THREE.PlaneGeometry(w, d)).rotateX(-PI / 2), uv = g.attributes.uv, P = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, P.getX(i) / rep, P.getZ(i) / rep);
  k.add(`pic:${name}:${tint}`, g, { x, y, z, ao: false, shape: round ? { kind: 'flat', test: (px, _, pz) => px * px + pz * pz <= w * w } : { kind: 'flat' } });
}

/** Smooth curved wall around the far side of a round room. */
export function arcWall(k, key, r, h, o = {}) {
  const a0 = o.a0 ?? PI * 0.85, a1 = o.a1 ?? PI * 2.15, n = o.n || Math.ceil((a1 - a0) * r / 1.5), y0 = o.y || 0;
  const band = (kk, y, hh, rr, from = a0, to = a1, th = 0.4) => {
    // CylinderGeometry angles run from +z toward +x
    const seg = Math.max(2, Math.ceil((to - from) * rr / 0.8)), g = new THREE.CylinderGeometry(rr, rr, hh, seg, 1, true, PI / 2 - to, to - from);
    const idx = g.index.array; for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 2]; idx[i + 2] = t; }
    const N = g.attributes.normal, uv = g.attributes.uv; for (let i = 0; i < N.count; i++) { N.setXYZ(i, -N.getX(i), 0, -N.getZ(i)); uv.setXY(i, uv.getX(i) * (to - from) * rr / 3.5, (uv.getY(i) * hh + y) / 3.5); }
    k.add(kk, g, { y: y + hh / 2, uv: 'keep', shape: { kind: 'arc', seam: true, r: rr, a0: from, a1: to, test: (px, _, pz) => { const d = Math.hypot(px, pz); if (d < rr - 0.02 || d > rr + 0.4) return false; let a = Math.atan2(pz, px); while (a < from) a += TAU; return a <= to; } } });
    if (th) k.add(kk, new THREE.RingGeometry(rr, rr + th, seg, 1, -to, to - from).rotateX(-PI / 2), { y: y + hh, ao: false, shape: { kind: 'flat', test: (px, _, pz) => { const d = Math.hypot(px, pz); return d >= rr && d <= rr + th; } } });
  };
  if (o.win) {
    const wy = y0 + (o.winY ?? h * 0.25), wh = o.winH ?? h * 0.5, bays = o.bays || Math.max(1, Math.round(n / 2)), step = (a1 - a0) / bays, gap = step * (o.gap ?? 0.6);
    band(key, y0, wy - y0, r); band(key, wy + wh, y0 + h - wy - wh, r);
    for (let i = 0; i <= bays; i++) { const c = a0 + i * step; band(key, wy, wh, r, Math.max(a0, c - (step - gap) / 2), Math.min(a1, c + (step - gap) / 2), 0); }
    if (o.glass !== false) band(o.glass || 'glow:#c8d8e8:0.8', wy, wh, r + 0.15, a0, a1, 0);
    if (o.sill) { band(o.sill, wy - 0.08, 0.08, r - 0.08, a0, a1, 0.3); band(o.sill, wy + wh, 0.08, r - 0.08, a0, a1, 0); }
  } else band(key, y0, h, r);
  if (o.trim) band(o.trim, y0 + h - 0.25, 0.25, r - 0.06, a0, a1, 0.1);
  if (o.skirt) band(o.skirt, y0, 0.25, r - 0.05, a0, a1, 0.1);
  return band;
}
/** The inside of a dome over a round room. */
export function vault(k, key, r, y, o = {}) {
  const a0 = o.a0 ?? 0, a1 = o.a1 ?? TAU, g = new THREE.SphereGeometry(r, 48, 14, PI - a1, a1 - a0, 0, PI / 2);
  const idx = g.index.array; for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 2]; idx[i + 2] = t; }
  const N = g.attributes.normal, uv = g.attributes.uv; for (let i = 0; i < N.count; i++) { N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); uv.setXY(i, uv.getX(i) * (a1 - a0) * r / 4, uv.getY(i) * r / 3); }
  k.add(key, g, { y, sy: o.sy || 1, uv: 'keep', ao: false, cast: false, shape: { kind: 'sheet', seam: true } });
}
/** A curved rib in the plane of angle a, from the floor up and over. */
export function rib(k, key, a, r, h, o = {}) {
  const pts = [], y0 = o.y || 0, span = o.span ?? PI / 2, sy = o.sy || 1, n = o.n || 10;
  for (let i = 0; i <= n; i++) { const t = i / n * span, rr = Math.cos(t) * r; pts.push(new THREE.Vector3(Math.cos(a) * rr, y0 + h + Math.sin(t) * r * sy, Math.sin(a) * rr)); }
  if (h > 0) pts.unshift(new THREE.Vector3(Math.cos(a) * r, y0, Math.sin(a) * r));
  k.add(key, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, o.w || 0.2, k.detail ? 10 : 6), { ao: false, cast: !!o.cast, shape: { kind: 'shell', max: (o.w || 0.2) * 0.25, test: () => false } });
}

export function own(k, m) { m.userData.ownGeo = m.userData.ownMat = true; k?.root.add(m); return m; }

export function sea(k, y, col = '#14485c', size = 400) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(Math.max(size, 400) / 2, 48).rotateX(-Math.PI / 2), waterMat(col, { opacity: 0.94 }));
  m.position.y = y; m.receiveShadow = true; m.userData.ownGeo = m.userData.ownMat = true; k.root.add(m); (k.waters ||= []).push({ x: 0, z: 0, y, r: 1e4 }); return m;
}


/**
 * A shaft of light hanging from its origin down local -y. The view ray is marched
 * through the cone, gathering light from drifting dust, so it has real depth.
 */
export function shaft(w, h, col = '#ffe0b0', a = 0.12) {
  const steps = [0, 6, 12, 18][look.tier];
  const U = { uC: { value: new THREE.Color(col).multiplyScalar(a) }, uTime: atmos.uTime, tN: { value: noiseTex() }, uDim: { value: new THREE.Vector2(w, h) } };
  if (!steps) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.5, w, h, 16, 1, true).translate(0, -h / 2, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: U,
      vertexShader: 'varying vec3 vU; varying float vF; void main(){ vU = vec3(uv, 0.0); vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 uC; uniform float uTime; uniform sampler2D tN; varying vec3 vU; varying float vF; void main(){ float n = 0.6 + 0.8 * texture2D(tN, vec2(vU.x * 2.0 + uTime * 0.01, vU.y * 0.3)).r; gl_FragColor = vec4(uC * 0.5 * n * pow(vF, 2.0) * vU.y * vU.y * smoothstep(1.0, 0.8, vU.y), 1.0); }' }));
    m.userData.ownGeo = m.userData.ownMat = true; m.renderOrder = 6; return m;
  }
  const m = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.55, w * 1.05, h, 12, 1, false).translate(0, -h / 2, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide, uniforms: U,
    vertexShader: `varying vec3 vP, vO; void main(){ vP = position; vO = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uC; uniform float uTime; uniform vec2 uDim; uniform sampler2D tN; varying vec3 vP, vO;
void main(){
  vec3 rd = normalize(vP - vO); float W = uDim.x, H = uDim.y;
  // leave the bounding cylinder
  float A = dot(rd.xz, rd.xz), B = dot(vP.xz, rd.xz), C = dot(vP.xz, vP.xz) - W * W * 1.1;
  float tEnd = A > 1e-6 ? (-B + sqrt(max(B * B - A * C, 0.0))) / A : H;
  if (abs(rd.y) > 1e-4) tEnd = min(tEnd, ((rd.y > 0.0 ? 0.0 : -H) - vP.y) / rd.y);
  tEnd = clamp(tEnd, 0.0, H);
  float dt = tEnd / ${steps}.0, j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), acc = 0.0;
  for (int i = 0; i < ${steps}; i++) {
    vec3 p = vP + rd * (float(i) + j) * dt;
    float t = clamp(-p.y / H, 0.0, 1.0), R = W * mix(0.5, 1.0, t);
    vec2 q = p.xz / R; float r = length(q);
    float body = 1.0 - smoothstep(0.35, 1.0, r);
    // streaks run the length of the beam; dust drifts across it
    float rays = textureLod(tN, q * 0.35 + 0.5 + uTime * 0.004, 0.0).g;
    float dust = textureLod(tN, vec2(q.x * 0.3 + q.y * 0.2 + uTime * 0.01, t * 0.6 - uTime * 0.015), 0.0).r;
    float fall = (1.0 - t * t) * (1.0 - t * 0.6) * smoothstep(0.0, 0.12, t);
    acc += body * fall * (0.5 + 1.6 * rays * rays) * (0.6 + 0.8 * dust);
  }
  gl_FragColor = vec4(uC * acc * dt / W * 1.5, 1.0);
}` }));
  m.userData.ownGeo = m.userData.ownMat = true; m.renderOrder = 6; return m;
}
/** Light falling in through the windows of the last room built. */
export function beams(k, col = '#ffe8c0', a = 0.1, len = 9, tilt = 0.75) {
  for (const w of k.windows || []) { const s = shaft(w.w * 0.8, len, col, a); s.position.set(w.x, w.y, w.z); s.rotation.order = 'YXZ'; s.rotation.set(-tilt, w.ry, 0); k.root.add(s); }
}
/** A pool of light, or of shadow, lying on a surface. */
export function glowPool(k, x, y, z, w, d, col = '#ffb060', a = 0.3, o = {}) {
  const dark = o.dark, tex = o.tex ? painted(o.tex) : null;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: dark ? THREE.NormalBlending : THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { uC: { value: new THREE.Color(col) }, uA: { value: a }, tM: { value: tex || noiseTex() }, uT: { value: tex ? 1 : 0 }, uD: { value: dark ? 1 : 0 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uC; uniform float uA, uT, uD; uniform sampler2D tM; varying vec2 vU; void main(){ float f = smoothstep(0.5, 0.0, length(vU - 0.5)); vec3 c = uT > 0.5 ? texture2D(tM, vU).rgb * uC : uC * f * f; gl_FragColor = uD > 0.5 ? vec4(0.0, 0.0, 0.0, f * uA) : vec4(c * uA, 1.0); }' }));
  m.position.set(x, y, z); m.rotation.y = o.ry || 0; if (o.upright) { m.rotation.order = 'YXZ'; m.rotation.x = PI / 2; }
  m.renderOrder = 3; return own(k, m);
}

export function holoPanel(k, x, y, z, w, h, ry = 0, col = '#60b0ff', a = 1, name = 'screen') {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { tM: { value: painted(name) }, uC: { value: new THREE.Color(col).multiplyScalar(a) }, uTime: atmos.uTime },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D tM; uniform vec3 uC; uniform float uTime; varying vec2 vU; void main(){ vec3 c = texture2D(tM, vU).rgb; float l = 0.8 + 0.2 * sin(vU.y * 160.0 + uTime * 4.0); float s = smoothstep(0.06, 0.0, abs(fract(vU.y - uTime * 0.15) - 0.5)); gl_FragColor = vec4((c * 1.6 + 0.03 + s * 0.06) * uC * l * (0.93 + 0.07 * sin(uTime * 23.0)), 1.0); }' }));
  m.position.set(x, y, z); m.rotation.y = ry; m.renderOrder = 5; return own(k, m);
}
/** Drifting banks of mist. */
export function mist(k, n, o = {}) {
  const r = rng(o.seed || 4), mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { tN: { value: noiseTex() }, uTime: atmos.uTime, uC: { value: new THREE.Color(o.col || '#c0c8d0') }, uA: { value: o.a ?? 0.25 } },
    vertexShader: 'varying vec2 vU; varying float vS; void main(){ vU = uv; vS = modelMatrix[3].x * 0.13 + modelMatrix[3].z * 0.07; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D tN; uniform float uTime, uA; uniform vec3 uC; varying vec2 vU; varying float vS; void main(){ float n = texture2D(tN, vU * vec2(0.8, 0.4) + vec2(uTime * 0.01 + vS, vS)).r; float e = smoothstep(0.5, 0.1, length(vU - 0.5)); gl_FragColor = vec4(uC, e * smoothstep(0.2, 0.8, n) * uA); }' });
  const g = new THREE.PlaneGeometry(1, 1); k.own.push(() => { g.dispose(); mat.dispose(); });
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(g, mat), [x, z] = view(r.r(-1, 1) * (o.w || 30), r.r(o.b0 ?? 10, o.b1 ?? 40), o.yaw ?? 0);
    m.position.set(x, (o.y ?? 1) + r.r(0, 1.5), z); m.rotation.y = o.yaw ?? 0; m.scale.set(r.r(14, 26), r.r(4, 7) * (o.tall || 1), 1); m.renderOrder = 4; k.root.add(m);
  }
}

// ------------------------------------------------------------------ building blocks
/** A separate piece of built scenery that can move, appear or vanish. */
export function sub(k, fn, x = 0, y = 0, z = 0, ry = 0) {
  const s = new Kit(); s.detail = k.detail; s.q = k.q; s.floorY = -5; s.unit = k.unit;
  fn(s); s.root.position.set(x, y, z); s.root.rotation.y = ry;
  (k.pending ||= []).push(s.build()); k.own.push(() => s.dispose());
  for (const t of s.ticks) k.tick(t);
  k.obj(s.root); return s.root;
}
/** Register a prop the script can show and hide. */
export function prop(k, name, obj, on) { (k.props ||= {})[name] = { obj, on }; if (obj) obj.visible = false; return obj; }
/** A named place for an actor. o: { y, pose, lock, clip, lie: [x,y,z,yaw], sit: [x,y,z,yaw] } */
export function spot(k, name, x, z, ry = 0, o = {}) { k.spots[name] = { x, z, ry, y: 0, ...o }; }
/** A thing adrift in free fall. */
export function adrift(k, obj, x, y, z, o = {}) {
  const ph = o.ph ?? x * 3.1 + z * 1.7, a = o.a ?? 0.06, sp = o.sp ?? 0.25;
  obj.position.set(x, y, z); obj.userData.loose = true; k.root.add(obj);
  const r0 = obj.rotation.clone();
  k.tick((dt, t) => { obj.position.set(x + Math.sin(t * 0.3 + ph) * a, y + Math.sin(t * 0.4 + ph * 2) * a, z + Math.cos(t * 0.27 + ph) * a); obj.rotation.set(r0.x + t * sp * 0.6 + ph, r0.y + t * sp, r0.z + Math.sin(t * 0.2 + ph) * 0.4); });
  return obj;
}

/**
 * A three-walled room open toward the camera (+z). The back wall stands at z = -d/2.
 * o: { h, floor, wall, trim, win: [{x,w,h,y,side}], view, viewK, wains, ceil, lights }
 */
export function room(k, w, d, o = {}) {
  const H = o.h || 3.2, fl = o.floor || 'laminate', wl = o.wall || 'plaster', t = 0.25, trim = o.trim || '#d8d4cc:smooth', ext = o.ext ?? 8;
  k.box(fl, 0, -0.4, ext / 2, w + 2 * t, 0.4, d + ext, { ao: false });
  k.windows = [];
  const sides = [['n', 0, -d / 2 - t / 2, w, 0, 0], ['w', -w / 2 - t / 2, ext / 2, d + ext, PI / 2, ext / 2], ['e', w / 2 + t / 2, ext / 2, d + ext, -PI / 2, -ext / 2]];
  for (const [id, x, z, len, ry, off] of sides) {
    if (o.open?.includes(id)) continue;
    const hs = (o.win || []).filter(q => (q.side || 'n') === id).map(q => ({ w: 1.6, h: 1.5, y: 0.95, ...q, x: q.x + off }));
    k.at(x, 0, z, ry, () => {
      const key = (id !== 'n' && o.side) || wl;
      k.wall(key, 0, 0, len + (id === 'n' ? 2 * t : 0), H, t, 0, hs);
      if (o.trim !== false) { k.box(trim, 0, 0, t / 2 + 0.015, len, 0.12, 0.03); k.box(trim, 0, H - 0.1, t / 2 + 0.02, len, 0.1, 0.04, { ao: false }); }
      if (o.wains) { k.box(o.wains, 0, 0, t / 2 + 0.01, len, o.wainsH || 0.9, 0.02); k.box(trim, 0, o.wainsH || 0.9, t / 2 + 0.025, len, 0.05, 0.05); }
      for (const q of hs) {
        const f = o.frame || trim;
        if (q.door) { k.box(o.doorKey || '#6a5040:wood', q.x, 0, -0.05, q.w, q.h, 0.06); k.ball('#b0a080:steel', q.x + q.w * 0.38, 1.0, 0.02, 0.035); }
        else if (q.view !== false) k.pic(`${q.view || o.view || 'pane'}:${o.viewTint || '#ffffff'}:${o.viewK ?? 1.1}`, q.x, q.y, -0.1, q.w, q.h);
        if (q.view === false && q.glass !== false) k.box('glass:#a0c0d0:0.15', q.x, q.y, 0, q.w, q.h, 0.02);
        for (const s of [-1, 1]) k.box(f, q.x + s * (q.w / 2 + 0.03), q.y, t / 2, 0.07, q.h, 0.08);
        k.box(f, q.x, q.y + q.h, t / 2, q.w + 0.13, 0.07, 0.08);
        if (!q.door) {
          k.box(f, q.x, q.y - 0.05, t / 2 + 0.03, q.w + 0.2, 0.05, 0.16);
          const bars = q.bars ?? Math.max(0, Math.round(q.w / 1.1) - 1);
          for (let i = 1; i <= bars; i++) k.box(f, q.x - q.w / 2 + q.w * i / (bars + 1), q.y, -0.04, 0.05, q.h, 0.06);
          if (q.grille) for (let i = 1; i < 6; i++) k.cyl('#30343a:steel', q.x - q.w / 2 + q.w * i / 6, q.y, 0.02, 0.015, q.h, { seg: 6 });
          if (o.drape) for (const s of [-1, 1]) drape(k, o.drape, q.x + s * (q.w / 2 + 0.2), 0.05, t / 2 + 0.12, 0.5, q.y + q.h + 0.2);
          const wx = id === 'n' ? q.x : x, wz = id === 'n' ? z : id === 'w' ? z - q.x : z + q.x;
          k.windows.push({ x: wx, z: wz, y: q.y + q.h * 0.75, w: q.w, ry });
        }
      }
    });
  }
  if (o.ceil !== false) k.floor(o.ceil || 'ceiling', 0, ext / 2, w + 2 * t, d + ext, H, { rx: PI, cast: false });
  for (const [lx, lz] of o.lights || []) { k.box('#c8c8c8:smooth', lx, H - 0.06, lz, 1.3, 0.06, 0.4, { cast: false }); k.box(`glow:${o.lightC || '#fff4e4'}:2`, lx, H - 0.07, lz, 1.2, 0.02, 0.3); }
  k.height = () => 0; k.room = { w, d, h: H };
}

/** A lit display in a bezel. (x,y,z) is its centre. */
export function screen(k, name, x, y, z, w, ry = 0, o = {}) {
  const h = o.h || w * 0.5625;
  k.at(x, y, z, ry, () => {
    k.box(o.bezel || '#1c1e22:smooth', 0, -h / 2 - 0.04, -0.03, w + 0.08, h + 0.08, 0.06, { ao: false });
    if (o.off) k.box('#0a0c10:gloss', 0, -h / 2, 0.0, w, h, 0.01, { ao: false });
    else k.pic(`${name}:${o.tint || '#ffffff'}:${o.k ?? 1.3}`, 0, -h / 2, 0.006, w, h);
  });
}
/** A free-standing display that can be switched. */
export function display(name, w, h = w * 0.5625, k = 1.2) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: painted(name), color: new THREE.Color(k, k, k) }));
  m.userData.ownGeo = m.userData.ownMat = true; return m;
}
/** Pipes running along a line. */
export function pipes(k, a, b, n = 3, o = {}) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), step = new THREE.Vector3(...(o.step || [0, 0.12, 0]));
  const cols = o.cols || ['#8a9098:steel', '#a05a3a:steel', '#5a6a7a:smooth', '#c8c8c0:smooth'];
  for (let i = 0; i < n; i++) { const r = (o.r || 0.035) * (1 + (i % 2) * 0.5); k.beam(cols[i % cols.length], A.clone().addScaledVector(step, i).toArray(), B.clone().addScaledVector(step, i).toArray(), r, { seg: 8 }); }
  const L = A.distanceTo(B), m = Math.max(1, Math.floor(L / 1.5));
  for (let j = 0; j <= m; j++) { const p = A.clone().lerp(B, (j + 0.5) / (m + 1)).addScaledVector(step, (n - 1) / 2), s = step.length() * n + 0.08; k.box('#40444a:steel', p.x, p.y - (step.y ? s / 2 : 0.06), p.z, step.x ? s : 0.05 + (step.y ? 0 : 0.07), step.y ? s : 0.12, step.z ? s : 0.12, { ao: false }); }
}
/** A sagging cable. */
export function cable(k, pts, r = 0.015, key = '#1a1a1c:smooth') {
  return k.add(key, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), pts.length * 6, r, 5), { ao: false, loose: true });
}
export function ladder(k, x, z, h, ry = 0, y = 0, key = '#b8bcc0:steel') {
  k.at(x, y, z, ry, () => { for (const s of [-1, 1]) k.cyl(key, s * 0.22, 0, 0, 0.025, h, { seg: 8 }); for (let v = 0.3; v < h; v += 0.3) k.beam(key, [-0.22, v, 0], [0.22, v, 0], 0.016); });
}
/** A simple table. */
export function table(k, x, z, w, d, o = {}) {
  const h = o.h || 0.76, top = o.top || 'oak', leg = o.leg || '#30343a:steel';
  k.at(x, 0, z, o.ry || 0, () => {
    k.box(top, 0, h - 0.05, 0, w, 0.05, d);
    if (o.solid) k.box(o.solid, 0, 0, 0, w - 0.1, h - 0.05, d - 0.1);
    else for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(leg, sx * (w / 2 - 0.08), 0, sz * (d / 2 - 0.08), 0.05, h - 0.05, 0.05);
  });
}
/** Shelving with books or boxes. */
export function shelves(k, x, z, w, h, ry = 0, o = {}) {
  k.at(x, 0, z, ry, () => {
    const key = o.key || 'walnut', n = Math.round(h / 0.4);
    for (const s of [-1, 1]) k.box(key, s * w / 2, 0, 0, 0.04, h, 0.32);
    k.box(key, 0, 0, -0.15, w, h, 0.02);
    for (let i = 0; i <= n; i++) { const y = i * h / n; k.box(key, 0, y, 0, w, 0.03, 0.32); if (i < n) k.pic(o.pic || 'books', 0, y + 0.03, 0.08, w - 0.06, h / n - 0.05); }
  });
}
/** A hanging pendant lamp. */
export function pendant(k, x, y, z, top, col = '#ffc080', i = 6) {
  k.cyl('#151515', x, y + 0.15, z, 0.008, top - y - 0.15, { seg: 4, cast: false });
  k.cyl('#2a2a2a:steel', x, y, z, 0.22, 0.18, { r1: 0.05, seg: 16, cast: false });
  k.ball(`glow:${col}:3`, x, y, z, 0.07);
  if (i) k.lamp(x, y - 0.2, z, col, i, 7);
}

/**
 * One deck of the Hail Mary: a round cabin cut away toward the camera.
 * Returns helpers for placing things against the wall. Angle 0 is straight back, positive to the right.
 */
export function cabin(k, R = 3, H = 3.1, o = {}) {
  const wall = o.wall || '#d6d6d2:plastic', trim = o.trim || '#8c9298:hull', a0 = -PI / 2 - (o.span || 2.25), a1 = -PI / 2 + (o.span || 2.25);
  k.cyl(o.floor || 'rubber', 0, -0.3, 0, R + 0.3, 0.3, { seg: 48, ao: false });
  k.cyl(trim, 0, -0.9, 0, R + 0.32, 0.6, { seg: 48 });
  const band = arcWall(k, wall, R, H, { a0, a1, trim, skirt: trim });
  band(o.band || '#b8bcc0:hull', 0.95, 0.08, R - 0.04, a0, a1, 0.05);
  band(trim, H - 0.7, 0.12, R - 0.12, a0, a1, 0.14);
  if (o.light !== false) band(`glow:${o.light || '#e8f0ff'}:${o.lightK || 2.2}`, H - 0.78, 0.07, R - 0.1, a0 + 0.05, a1 - 0.05, 0.1);
  band(trim, 0.25, 0.06, R - 0.08, a0, a1, 0.1);
  // ceiling over the back half
  k.add(o.ceil || '#c4c6c8:plastic', new THREE.CircleGeometry(R + 0.4, 40, a0, a1 - a0).rotateX(PI / 2), { y: H, cast: false, ao: false, shape: { kind: 'sheet' } });
  const C = {
    R, H, band,
    /** position on the wall: angle from straight back, inset from the wall */
    at: (ang, inset = 0) => [Math.sin(ang) * (R - inset), -Math.cos(ang) * (R - inset), -ang],
    put(name, ang, inset = 0.3, y = 0, s = 1, m) { const [x, z, ry] = C.at(ang, inset); return k.put(name, x, y, z, ry, s, m); },
    on(ang, inset, fn) { const [x, z, ry] = C.at(ang, inset); k.at(x, 0, z, ry, fn); },
    screen(name, ang, y, w, so) { const [x, z, ry] = C.at(ang, 0.08); screen(k, name, x, y, z, w, ry, so); },
    pic(name, ang, y, w, h, inset = 0.03) { const [x, z, ry] = C.at(ang, inset); k.pic(name, x, y, z, w, h, { ry }); },
  };
  const n = o.ribs || 9;
  for (let i = 0; i <= n; i++) {
    const ang = -2.2 + 4.4 * i / n;
    C.on(ang, 0.05, () => { k.box(trim, 0, 0, 0, 0.12, H, 0.12); k.box(trim, 0, H - 0.12, 0.6, 0.1, 0.12, 1.2, { cast: false }); });
  }
  k.height = () => 0; k.round = R; k.ceil = H;
  return C;
}

/** Clear xenonite enclosure with a faceted frame. */
export function enclosure(k, x, y, z, w, h, d, o = {}) {
  const g = new THREE.Group(); g.position.set(x, y + h / 2, z); g.rotation.y = o.ry || 0;
  const geo = o.round ? new THREE.CylinderGeometry(w / 2, w / 2, h, 8) : o.ball ? new THREE.IcosahedronGeometry(w / 2, 1) : new THREE.BoxGeometry(w, h, d);
  const glass = new THREE.Mesh(geo, clearMat(o.col || '#d8c8b0', o.a ?? 0.07)); glass.renderOrder = 5; glass.userData.ownGeo = glass.userData.ownMat = true; g.add(glass);
  const E = new THREE.EdgesGeometry(geo, 1).attributes.position, key = o.frame || '#8a7458:xeno';
  k.at(x, y + h / 2, z, o.ry || 0, () => { for (let i = 0; i < E.count; i += 2) k.beam(key, [E.getX(i), E.getY(i), E.getZ(i)], [E.getX(i + 1), E.getY(i + 1), E.getZ(i + 1)], o.r || 0.025, { seg: 5, loose: true }); });
  k.obj(g); return g;
}
/** A pane of clear xenonite. */
export function pane(k, x, y, z, w, h, ry = 0, o = {}) {
  const geo = o.sides ? new THREE.CircleGeometry(w / 2, o.sides) : new THREE.PlaneGeometry(w, h);
  const m = new THREE.Mesh(geo, clearMat(o.col || '#d0c8b8', o.a ?? 0.06)); m.position.set(x, y, z); m.rotation.y = ry; m.renderOrder = 5; return own(k, m);
}
/** A breeder tank with fluid inside. */
export function breeder(col = '#3a8a78', fill = 0.8) {
  const g = model('btank', { tint: col });
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.5, 6, 1, true), clearMat('#c8d8d8', 0.12)); glass.position.y = 0.37; glass.renderOrder = 5;
  const fluid = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.48, 6).translate(0, 0.24, 0), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35, roughness: 0.2, transparent: true, opacity: 0.85 }));
  fluid.position.y = 0.12; fluid.scale.y = fill; fluid.renderOrder = 4;
  for (const m of [glass, fluid]) { m.userData.ownGeo = m.userData.ownMat = true; g.add(m); }
  g.userData.fluid = fluid; return g;
}
/** The nannybot: two jointed arms hanging from the ceiling. */
export function nannybot(k, x, y, z) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.add(model('arm_base'));
  const arms = [-1, 1].map(s => {
    const a = new THREE.Group(), b = new THREE.Group(), c = new THREE.Group();
    a.position.set(s * 0.15, -0.1, 0); a.add(model('arm_seg')); b.position.y = 0.75; b.add(model('arm_seg')); c.position.y = 0.75; c.add(model('arm_hand'));
    a.add(b); b.add(c); g.add(a); return { a, b, c, s };
  });
  g.userData.stir = 0;
  k.tick((dt, t) => {
    g.userData.stir = Math.max(0, g.userData.stir - dt * 0.4); const e = 0.08 + g.userData.stir;
    for (const { a, b, c, s } of arms) { a.rotation.set(PI + Math.sin(t * 1.3 + s) * 0.3 * e, 0, s * (0.5 + Math.sin(t * 2 + s) * 0.3 * e)); b.rotation.z = -s * (1.3 - g.userData.stir * 0.7 + Math.sin(t * 2.3) * 0.2 * e); c.rotation.y = t * e; }
  });
  k.root.add(g); return g;
}

export * from './cosmos.js';

/** A model scaled so its longest side is `size`, centred on the origin. */
export function sized(name, size, o = {}) {
  const e = info(name), m = model(name, o), g = new THREE.Group();
  if (e) { const ext = Math.max(e.hi[0] - e.lo[0], e.hi[1] - e.lo[1], e.hi[2] - e.lo[2]), s = size / ext; m.scale.setScalar(s); m.position.set(-(e.lo[0] + e.hi[0]) / 2 * s, (o.ground ? -e.lo[1] : -(e.lo[1] + e.hi[1]) / 2) * s, -(e.lo[2] + e.hi[2]) / 2 * s); g.userData.h = (e.hi[1] - e.lo[1]) * s; }
  g.add(m); g.userData.m = m; return g;
}
/** A lumpy rock. */
export function rockGeo(r, seed = 1, flat = 0.7, detail = 2) {
  const g = new THREE.IcosahedronGeometry(r, detail), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i) / r, y = P.getY(i) / r, z = P.getZ(i) / r, f = 0.72 + 0.5 * fbm2(x * 1.3 + seed * 7.1 + y, z * 1.3 + seed * 3.3 - y * 0.7); P.setXYZ(i, x * r * f, y * r * f * flat, z * r * f); }
  g.computeVertexNormals(); return g;
}
export { litMat };
