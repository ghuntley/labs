// Liquids: sea, lake, swamp, moat, river, lava, potion, milk and mud.
import * as THREE from '../vendor/three.module.min.js';
import { install } from './surface.js';
import { toColor, toVec3 } from './shared.js';
import { MIRROR_PARS } from './effects.js';
import { num } from './materials.js';

const u = value => ({ value });
// deep, shallow colours; clarity in metres; wave height (m), length (m), speed; chop of ripples; foam; flow m/s
export const WATERS = {
  sea: { deep: '#0c4a6e', shallow: '#48b0b0', clarity: 2.5, amp: 0.3, len: 12, speed: 1, chop: 0.8, foam: 0.8, rough: 0.08, scale: 1, refl: 1 },
  lake: { deep: '#143c40', shallow: '#4e7a62', clarity: 1.6, amp: 0.03, len: 5, speed: 0.6, chop: 0.45, foam: 0.25, rough: 0.05, scale: 0.6, refl: 1 },
  pond: { deep: '#1a3028', shallow: '#5a7050', clarity: 1.2, amp: 0.01, len: 3, speed: 0.5, chop: 0.3, foam: 0.1, rough: 0.05, scale: 0.4, refl: 1 },
  swamp: { deep: '#1c1c0c', shallow: '#4a4020', clarity: 0.5, amp: 0.008, len: 3, speed: 0.3, chop: 0.2, foam: 0, rough: 0.08, scale: 0.5, refl: 1, scum: 0.35, scumC: '#4e5420' },
  moat: { deep: '#14282a', shallow: '#3e5a50', clarity: 1, amp: 0.03, len: 4, speed: 0.6, chop: 0.5, foam: 0.3, rough: 0.07, scale: 0.5, refl: 1, scum: 0.15, scumC: '#4a5a30' },
  river: { deep: '#143a40', shallow: '#6a9a88', clarity: 1.5, amp: 0.04, len: 3, speed: 1, chop: 0.9, foam: 0.7, rough: 0.08, scale: 0.45, refl: 1, flow: 1.5 },
  fountain: { deep: '#2a6a80', shallow: '#80c0c8', clarity: 1.5, amp: 0.01, len: 1, speed: 1.2, chop: 0.8, foam: 0.3, rough: 0.05, scale: 0.2, refl: 1 },
  lava: { deep: '#ff3c08', shallow: '#ffa030', clarity: 0, amp: 0.05, len: 6, speed: 0.2, chop: 1, foam: 0, rough: 0.8, scale: 1, mode: 1, glow: 3, flow: 0.25 },
  potion: { deep: '#30d870', shallow: '#a0ffb8', clarity: 0, amp: 0.01, len: 0.8, speed: 0.8, chop: 0.5, foam: 0, rough: 0.15, scale: 0.15, mode: 2, glow: 1, swirl: 1 },
  milk: { deep: '#f2ece0', shallow: '#fffaf0', clarity: 0, amp: 0.01, len: 1, speed: 1, chop: 0.5, foam: 0.6, rough: 0.25, scale: 0.2, mode: 3, bubbles: 1 },
  mud: { deep: '#3a2a1a', shallow: '#5a4430', clarity: 0, amp: 0.005, len: 1.5, speed: 0.3, chop: 0.5, foam: 0, rough: 0.3, scale: 0.3, mode: 3, bubbles: 0.5 },
};
const ALIAS = { ocean: 'sea', water: 'lake', stream: 'river', brook: 'river', creek: 'river', pool: 'pond', marsh: 'swamp', bog: 'swamp', magma: 'lava', cauldron: 'potion', goo: 'potion', slime: 'potion' };

const WAVES = [[1, 0, 1, 1], [0.8, 0.6, 0.63, 0.6], [0.6, -0.8, 0.41, 0.4], [-0.3, 0.95, 0.27, 0.25]];

export function makeWater(d, ctx) {
  const { mats, q, def, mirrors } = ctx;
  const kind = WATERS[d.kind] ? d.kind : ALIAS[d.kind] || 'lake', K = { ...WATERS[kind] };
  const mode = K.mode || 0;
  const pos = toVec3(d.pos || [0, typeof def?.water === 'number' ? def.water : typeof def?.env?.water === 'number' ? def.env.water : 0, 0]);
  if (d.y !== undefined) pos.y = d.y;
  let sx, sz, radius = d.radius ?? d.r;
  if (d.bounds) { const b = d.bounds.length === 6 ? [d.bounds[0], d.bounds[2], d.bounds[3], d.bounds[5]] : d.bounds; sx = b[2] - b[0]; sz = b[3] - b[1]; pos.x = (b[0] + b[2]) / 2; pos.z = (b[1] + b[3]) / 2; }
  else if (radius) sx = sz = radius * 2;
  else if (typeof d.size === 'number') sx = sz = d.size;
  else if (d.size) [sx, sz] = d.size.length === 3 ? [d.size[0], d.size[2]] : d.size;
  else if (def?.bounds && !d.path) { const b = def.bounds; sx = b[3] - b[0]; sz = b[5] - b[2]; if (!d.pos) { pos.x = (b[0] + b[3]) / 2; pos.z = (b[2] + b[5]) / 2; } }
  else sx = sz = kind === 'sea' ? 2000 : 100;
  if (d.shape === 'circle' || d.shape === 'round' || d.shape === 'disc') radius ||= sx / 2;

  const span = Math.max(sx, sz);
  const fit = Math.min(1, Math.max(0.08, span / 30));
  const amp = num(d.waves ?? d.amp, K.amp * (kind === 'sea' ? Math.min(1, span / 100 + 0.2) : 1));
  const len = num(d.wavelength, Math.min(K.len, Math.max(0.5, span / 3)));
  const scale = num(d.scale, 1) * (mode >= 2 ? Math.max(0.08, Math.min(1, span / 6)) : kind === 'sea' || d.path ? K.scale : Math.min(K.scale, Math.max(0.15, fit)));
  const infinite = d.infinite ?? (kind === 'sea' && span >= 400);

  // ---- geometry, with depth below the surface per vertex
  const ground = d.ground || d.height || ctx.groundAt || def?.terrain || null;
  const fixedDepth = num(d.depth, kind === 'sea' ? 8 : mode ? 1 : 2);
  let g, flow = d.flow ?? d.dir;
  const maxSeg = [16, 32, 64, 96, 128][q.level] ?? 96;
  const segFor = s => (amp < 0.015 ? 1 : Math.max(4, Math.min(maxSeg, Math.ceil(s / Math.max(0.5, Math.min(len / 4, 2))))));
  let depthAt = () => fixedDepth;
  let useGround = typeof ground === 'function' && d.depth === undefined && !d.geometry;
  if (useGround && !d.ground && !d.height && !d.path) {
    // trust the stage's ground only if this water actually lies in it
    let wet = 0, dry = 0; for (let i = 0; i < 64; i++) { const h = pos.y - ground(pos.x + ((i % 8) / 7 - 0.5) * sx * 0.95, pos.z + ((i >> 3) / 7 - 0.5) * sz * 0.95); if (h > 0.02) wet++; else dry++; }
    useGround = wet > 0 && kind !== 'fountain' && !(radius && !dry);
  }
  if (useGround && !d.path) depthAt = (x, z, y = pos.y) => y - ground(x, z);
  else if (radius && !mode) depthAt = (x, z) => fixedDepth * Math.min(1, (1 - Math.hypot(x - pos.x, z - pos.z) / radius) * 4 + 0.15);

  if (d.geometry) g = d.geometry;
  else if (d.path) {
    const pts = d.path.map(p => (p.length === 2 ? new THREE.Vector3(p[0], pos.y, p[1]) : new THREE.Vector3(p[0], p[1], p[2])));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), L = curve.getLength(), n = Math.min(600, Math.max(8, Math.ceil(L / 1))), m = 6;
    const P = [], UV = [], F = [], I = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, c = curve.getPointAt(t), T = curve.getTangentAt(t), w = (typeof d.width === 'function' ? d.width(t) : d.width || 4) / 2, l = Math.hypot(T.x, T.z) || 1;
      for (let j = 0; j <= m; j++) { const s = j / m * 2 - 1, x = c.x - T.z / l * s * w, z = c.z + T.x / l * s * w; P.push(x, c.y, z); UV.push(s * w, t * L); F.push(T.x / l, T.z / l, useGround ? c.y - ground(x, z) : fixedDepth * (1 - s * s * 0.95), Math.abs(s)); }
      if (i < n) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j; I.push(a, a + 1, a + m + 1, a + 1, a + m + 2, a + m + 1); }
    }
    g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('s2Wat', new THREE.Float32BufferAttribute(F, 4)); g.setIndex(I);
    g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { g.setIndex(I.reverse()); g.computeVertexNormals(); }
    pos.set(0, 0, 0);
  } else {
    let nx = segFor(sx), nz = segFor(sz);
    if (radius) {
      const rings = Math.max(useGround ? 2 : 8, Math.min(24, nx >> 2)), segs = 48; const P = [0, 0, 0], I = [];
      for (let r = 1; r <= rings; r++) for (let s = 0; s < segs; s++) { const a = s / segs * Math.PI * 2, rr = radius * r / rings; P.push(Math.cos(a) * rr, 0, Math.sin(a) * rr * (sz / sx)); }
      for (let s = 0; s < segs; s++) I.push(0, 1 + (s + 1) % segs, 1 + s);
      for (let r = 1; r < rings; r++) for (let s = 0; s < segs; s++) { const a = 1 + (r - 1) * segs + s, b = 1 + (r - 1) * segs + (s + 1) % segs; I.push(a, b, a + segs, b, b + segs, a + segs); }
      g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    } else {
      g = new THREE.PlaneGeometry(sx, sz, nx, nz).rotateX(-Math.PI / 2);
      if (infinite) { // crowd vertices toward the middle, where the camera will be
        const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = v => Math.sign(v) * (Math.abs(v) * 0.15 + 0.85 * Math.abs(v) ** 3); p.setX(i, f(p.getX(i) / (sx / 2)) * sx / 2); p.setZ(i, f(p.getZ(i) / (sz / 2)) * sz / 2); }
      }
    }
  }
  let fd = [1, 0], fs = K.flow || 0;
  if (typeof flow === 'number') fs = flow; else if (flow) { const v = flow.length === 3 ? [flow[0], flow[2]] : flow; const l = Math.hypot(v[0], v[1]) || 1; fd = [v[0] / l, v[1] / l]; fs = d.speed ?? (K.flow || 1); }
  else if (!d.path && K.flow && kind === 'river') fd = sx > sz ? [1, 0] : [0, 1];
  if (d.speed !== undefined && K.flow) fs = d.speed;
  if (!g.attributes.s2Wat) {
    const p = g.attributes.position, F = new Float32Array(p.count * 4), yaw = d.yaw || 0, c = Math.cos(yaw), s = Math.sin(yaw);
    for (let i = 0; i < p.count; i++) {
      const lx = p.getX(i), lz = p.getZ(i), x = pos.x + lx * c + lz * s, z = pos.z - lx * s + lz * c;
      F[i * 4] = fd[0]; F[i * 4 + 1] = fd[1]; F[i * 4 + 2] = Math.max(-1, Math.min(50, depthAt(x, z)));
      F[i * 4 + 3] = radius ? Math.hypot(lx / (sx / 2), lz / (sz / 2)) : d.geometry ? 0 : Math.max(Math.abs(lx) / (sx / 2), Math.abs(lz) / (sz / 2));
    }
    g.setAttribute('s2Wat', new THREE.BufferAttribute(F, 4));
  }
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  g.userData.s2Metric = true; g.computeBoundingSphere(); g.boundingSphere.radius += amp * 2;

  // depth over the ground, finer than the mesh
  let dmap = null; const drect = new THREE.Vector4(0, 0, 1, 1);
  if (useGround && !d.path && !mode) {
    let [ax, az, bx, bz] = [pos.x - sx / 2, pos.z - sz / 2, pos.x + sx / 2, pos.z + sz / 2];
    if (d.yaw) { const r = Math.hypot(sx, sz) / 2; [ax, az, bx, bz] = [pos.x - r, pos.z - r, pos.x + r, pos.z + r]; }
    const lim = ctx.groundBounds || (def?.bounds && [def.bounds[0], def.bounds[2], def.bounds[3], def.bounds[5]]);
    if (lim && Math.max(bx - ax, bz - az) > 300) { ax = Math.max(ax, lim[0] - 40); az = Math.max(az, lim[1] - 40); bx = Math.min(bx, lim[2] + 40); bz = Math.min(bz, lim[3] + 40); }
    if (bx > ax && bz > az) {
      const n = q.level > 1 ? 192 : 96, cell = Math.max(0.25, Math.max(bx - ax, bz - az) / n), w = Math.max(2, Math.ceil((bx - ax) / cell)), h = Math.max(2, Math.ceil((bz - az) / cell)), data = new Uint8Array(w * h * 4);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const v = Math.sqrt(Math.min(1, Math.max(0, (pos.y - ground(ax + (i + 0.5) / w * (bx - ax), az + (j + 0.5) / h * (bz - az)) + 0.5) / 16))); data[(j * w + i) * 4] = Math.round(v * 255); }
      dmap = new THREE.DataTexture(data, w, h); dmap.magFilter = dmap.minFilter = THREE.LinearFilter; dmap.needsUpdate = true; drect.set(ax, az, 1 / (bx - ax), 1 / (bz - az));
    }
  }

  // ---- material
  const deep = toColor(d.color ?? d.tint ?? K.deep), shallow = d.shallow ? toColor(d.shallow) : d.color || d.tint ? deep.clone().lerp(new THREE.Color(1, 1, 1), mode ? 0.45 : 0.25).multiplyScalar(mode ? 1 : 1.6) : toColor(K.shallow);
  const clarity = num(d.clarity, K.clarity), clear = !mode && d.opaque !== true && q.level > 0;
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: num(d.rough, K.rough), metalness: 0, transparent: clear, depthWrite: true, side: d.under ? THREE.DoubleSide : THREE.FrontSide });
  mat.name = 'gfx:water:' + kind; mat.userData.gfx = 'water';
  const glow = num(d.glow, K.glow || 0), speed = num(d.waveSpeed, K.speed);
  const wdir = Math.atan2(fd[1], fd[0]) + (K.flow ? 0 : 0.6);
  const uni = {
    ...mats.lightUniforms({ sss: mode === 3 ? 0.6 : 0, sssC: new THREE.Color(1, 0.9, 0.8), kind: 'food', rim: 0, bounce: 0.3 }),
    s2Deep: u(deep), s2Shal: u(shallow), s2Scum: u(toColor(d.scumColor || K.scumC || '#556622')),
    s2W1: u(new THREE.Vector4(amp, len, speed, num(d.chop, K.chop))),
    s2W2: u(new THREE.Vector4(Math.max(clarity, 0.05), num(d.foam, K.foam), fs, scale)),
    s2W3: u(new THREE.Vector4(glow, num(d.scum, K.scum || 0), num(d.bubbles, K.bubbles ?? (mode === 2 ? 1 : 0)), num(d.swirl, K.swirl || 0))),
    s2W4: u(new THREE.Vector4(Math.cos(wdir), Math.sin(wdir), Math.max(sx, sz) / 2, d.edgeFoam ?? (!ground && !mode && d.edge ? 1 : 0))),
    s2WC: u(new THREE.Vector3()), s2Rip: ctx.ripples, s2DM: u(dmap), s2DR: u(drect),
  };
  const wv = WAVES.map(([a, b, l, h], i) => `{ vec2 dd = mat2(s2W4.x, s2W4.y, -s2W4.y, s2W4.x) * vec2(${a.toFixed(2)}, ${b.toFixed(2)}); float k = 6.2832 / (s2W1.y * ${l.toFixed(2)}); float ph = dot(dd, p) * k - t * sqrt(9.8 * k) * s2W1.z + ${(i * 1.7).toFixed(1)}; float A = s2W1.x * ${(h * 0.5).toFixed(3)}; o.x += A * sin(ph); o.yz += A * k * cos(ph) * dd; }`).join('\n');
  const common = `uniform vec4 s2W1, s2W2, s2W3, s2W4; uniform vec3 s2WC;
vec3 waves(vec2 p, float t){ vec3 o = vec3(0.); ${wv} return o; }`;
  const detail = q.detail, path = !!d.path;
  const NW = detail > 1 ? 3 : detail ? 2 : 1;

  const fpars = `${common}
uniform sampler2D s2Water; uniform vec3 s2Deep, s2Shal, s2Scum; uniform vec4 s2Rip[4];
varying vec4 vWat; varying vec2 vWuv;
${mode === 1 ? 'uniform sampler2D s2LavaC, s2LavaM, s2LavaN;' : ''}
${!mode ? MIRROR_PARS : ''}${dmap ? 'uniform sampler2D s2DM; uniform vec4 s2DR;' : ''}
vec3 wN; float wA = 1., wFoam = 0., wR = .1, wDepth = 1.; vec3 wE = vec3(0.);
vec3 wTap(vec2 p){ vec3 t = texture2D(s2Water, p).xyz; return vec3(t.x * 2. - 1., -(t.y * 2. - 1.), t.z); }
float wCells(vec2 p, float t, out float id){
  vec2 i = floor(p), f = fract(p); float best = 0.; id = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = i + vec2(x, y); float h = s2Hash(c); float life = fract(t * (.3 + h * .5) + h * 7.);
    vec2 o = vec2(x, y) + .2 + .6 * vec2(s2Hash(c + 1.3), s2Hash(c + 2.9)) - f;
    float r = (.15 + .3 * h) * sin(life * 3.1416) * step(.4, s2Hash(c + floor(t * (.3 + h * .5) + h * 7.)));
    float b = r > .01 ? 1. - length(o) / r : 0.; if (b > best) { best = b; id = h; }
  }
  return best;
}`;
  const head = `
vec3 wp = vS2W; vec3 toC = cameraPosition - wp; float dist = length(toC); vec3 V = toC / dist;
float t = s2Time; vec2 fl = normalize(vWat.xy + 1e-5); wDepth = vWat.z;${dmap ? ' { vec2 du = (wp.xz - s2DR.xy) * s2DR.zw; if (du.x > 0. && du.y > 0. && du.x < 1. && du.y < 1.) { float e = texture2D(s2DM, du).r; wDepth = e * e * 16. - .5; } }' : ''}
vec2 p = ${path ? 'vWuv' : 'wp.xz'}; vec2 fdir = ${path ? 'vec2(0., 1.)' : 'fl'};
float sc = 1. / (s2W2.w * 6.);
`;
  let body;
  if (mode === 0) body = `{${head}
  vec2 q = p * sc; float near = 1. - smoothstep(30., 250., dist * sc * 4.);
  vec3 a;
  if (s2W2.z > 0.) {
    // two phases of the same flow, cross-faded
    float ph0 = fract(t * .25), ph1 = fract(t * .25 + .5), wgt = abs(ph0 * 2. - 1.);
    vec2 mv = fdir * s2W2.z * 4. * sc;
    a = mix(wTap(q - mv * ph0), wTap(q * 1.13 - mv * ph1 + .37), wgt);
    ${NW > 1 ? 'a.xy += mix(wTap(q * 2.3 - mv * ph0 * 2.3 + .5), wTap(q * 2.1 - mv * ph1 * 2.1), wgt).xy * .6;' : ''}
  } else {
    vec2 dr = s2W4.xy * t * .02 * s2W1.z;
    a = wTap(q + dr);
    ${NW > 1 ? 'vec3 b = wTap(mat2(.8, .6, -.6, .8) * q * 1.7 - dr * 1.3 + .3); a.xy = a.xy + b.xy * .8; a.z = max(a.z, b.z * .8);' : ''}
    ${NW > 2 ? 'a.xy += wTap(q * .23 + dr * .4).xy * .7;' : ''}
  }
  ${path ? 'vec2 pert = vec2(-fl.y, fl.x) * a.x + fl * a.y;' : 'vec2 pert = a.xy;'}
  pert *= s2W1.w * .55 * mix(.35, 1., near) * (.6 + .4 * min(s2Wind.z, 2.5));
  vec3 w = waves(wp.xz, t) * smoothstep(0., 1.5, wDepth + .3);
  // rain rings and ripples from bodies
  if (s2Env.y > .5 && dist < 30.) { float id; float c = wCells(wp.xz * 2.5, t * 3., id); pert += (fract(wp.xz * 2.5) - .5) * smoothstep(.0, .2, c) * (1. - smoothstep(.2, .4, c)) * 1.5; }
  float ring = 0.;
  for (int i = 0; i < 4; i++) { vec4 r = s2Rip[i]; if (r.w <= 0.) continue; vec2 o = wp.xz - r.xy; float l = length(o); float e = exp(-l / (r.z * 2.5)) * r.w; float s = sin(l * 14. / max(r.z * 2., .6) - t * 7.); pert += o / max(l, 1e-3) * s * e * .5; ring += e * smoothstep(r.z * 1.6, r.z * .6, l); }
  wN = normalize(vec3(pert.x - w.y, 1., pert.y - w.z));
  float dd = max(wDepth, 0.);
  float through = dd / max(V.y, .25);
  float absorb = 1. - exp(-through / s2W2.x);
  vec3 col = mix(s2Shal, s2Deep, absorb);
  // light through crests
  wE = s2Shal * s2SunColor * .04 * s2Sat(w.x / max(s2W1.x, .01) + .3) * pow(s2Sat(dot(-V, s2SunDir) * .5 + .5), 3.);
  float nz = texture2D(s2Noise, wp.xz * .08 + t * .003).r;
  float foamN = a.z * .7 + texture2D(s2Noise, q * 3. + t * .02).g * .5;
  float shore = 1. - smoothstep(0., .12 + .25 * s2W2.w + s2W1.x, dd);
  float lap = .5 + .5 * sin(dd * 9. - t * 1.6 + nz * 8.);
  wFoam = s2W2.y * (smoothstep(.35, .75, shore * (.55 + lap * .6) * (.5 + foamN)) + smoothstep(.75, 1.2, w.x / max(s2W1.x, .05) + foamN * .6 - .2) * step(.1, s2W1.x) * .7);
  wFoam += s2W2.y * step(.01, s2W2.z) * smoothstep(.75, 1.1, foamN + nz * .3) * .6;
  wFoam += s2W4.w * smoothstep(.9, 1., vWat.w) * foamN;
  wFoam = s2Sat(wFoam + ring * foamN * .8);
  float scum = s2W3.y > 0. ? smoothstep(.6, .7, (texture2D(s2Noise, wp.xz * .11).r - .5) * 1.2 + (texture2D(s2Noise, wp.xz * .7).g - .5) * .6 + (texture2D(s2Noise, wp.xz * 3.).b - .5) * .4 + .3 + s2W3.y * .6 + shore * .12) : 0.;
  col = mix(col, s2Scum * (.6 + .8 * texture2D(s2Noise, wp.xz * 2.3).b), scum);
  col = mix(col, vec3(.9), wFoam);
  float cover = max(wFoam, scum);
  wN = normalize(mix(wN, vec3(0., 1., 0.), cover * .7));
  wR = mix(roughness + (1. - near) * .12, .8, cover);
  wA = max(mix(.12, .97, absorb), cover) * smoothstep(0., .1, wDepth);
  diffuseColor.rgb = col;
}`;
  else if (mode === 1) body = `{${head}
  vec2 q = p / (s2W2.w * 7.); vec2 mv = fdir * s2W2.z * .05 * t;
  float n = texture2D(s2Noise, q * .5 + mv * .5).r, n2 = texture2D(s2Noise, q * 1.3 - mv + n * .3).g;
  vec2 wq = q + (vec2(n, n2) - .5) * .25 - mv;
  vec3 c = texture2D(s2LavaC, wq).rgb; float crust = texture2D(s2LavaM, wq).b; vec3 nn = texture2D(s2LavaN, wq).xyz;
  float heat = s2Sat(crust * 1.2 + (n - .5) * 1.1 + (n2 - .5) * .45 + .02);
  float pulse = .8 + .4 * sin(t * 1.2 + n * 10.);
  vec3 hot = mix(s2Deep * .5, s2Deep, smoothstep(0., .5, heat)); hot = mix(hot, s2Shal, smoothstep(.55, 1., heat));
  wE = hot * heat * heat * s2W3.x * pulse * 1.1 + s2Deep * (.02 + .06 * heat) * s2W3.x;
  diffuseColor.rgb = mix(vec3(.02, .015, .015), c * .2, .5) * (1. - heat);
  wN = normalize(vec3((nn.x * 2. - 1.), 1.2, -(nn.y * 2. - 1.)));
  wR = mix(.9, .6, heat);
}`;
  else body = `{${head}
  vec2 rel = (wp.xz - s2WC.xz) / max(s2W4.z, .1); float r = length(rel);
  float ang = s2W3.z * t * .35; mat2 rot = mat2(cos(ang), sin(ang), -sin(ang), cos(ang));
  vec2 q = (s2W3.z > 0. ? rot * rel * .5 : p * sc) - fdir * s2W2.z * t * sc;
  float n = texture2D(s2Noise, q * .5 + t * .015).r; n = texture2D(s2Noise, q * .7 + n * .35 - t * .01).r; float n2 = texture2D(s2Noise, q * 1.1 - t * .02 + n * .4).g;
  vec3 a = wTap(q - fdir * t * .05);
  float id = 0., b = s2W3.z > 0. ? wCells(wp.xz * sc * 9., t, id) * s2W3.z : 0.;
  vec2 pert = a.xy * s2W1.w * .5;
  ${detail ? 'if (b > 0.) { float e = .02; float i2; vec2 gq = wp.xz * sc * 9.; pert -= vec2(wCells(gq + vec2(e, 0.), t, i2) - b / max(s2W3.z, .01), wCells(gq + vec2(0., e), t, i2) - b / max(s2W3.z, .01)) * 6.; }' : ''}
  wN = normalize(vec3(pert.x, 1., pert.y));
  float sw = smoothstep(.3, .75, n * .6 + n2 * .5);
  ${mode === 2 ? `
  vec3 rich = s2Deep * s2Deep / max(max(s2Deep.r, s2Deep.g), max(s2Deep.b, .01));
  vec3 col = mix(rich * .5, s2Deep, sw);
  float veins = smoothstep(.04, 0., abs(n2 - .5));
  float rimB = b > 0. ? (1. - smoothstep(0., .35, b)) * .7 + .15 : 0.;
  wE = (col * (.25 + .55 * sw) + mix(s2Deep, s2Shal, .5) * (veins * .25 + rimB * .45)) * s2W3.x * (.7 + .3 * (1. - min(r * r, 1.) * .5)) * (.9 + .1 * sin(t * 2. + r * 4.));
  diffuseColor.rgb = col * .12; wR = roughness;` : `
  float froth = s2Sat(s2W2.y * (smoothstep(.55, .9, a.z + n2 * .4) + smoothstep(.8, 1., vWat.w) * .8 + step(.001, b) * (1. - smoothstep(0., .3, b))));
  diffuseColor.rgb = mix(mix(s2Deep, s2Shal, sw * .5), min(s2Shal * 1.05 + .03, vec3(1.)), froth);
  wE = s2Deep * s2W3.x; wR = mix(roughness, .7, froth);`}
}`;
  if (mode === 1) { uni.s2LavaC = u(null); uni.s2LavaM = u(null); uni.s2LavaN = u(null); mats.use('lava', S => { uni.s2LavaC.value = S.c; uni.s2LavaM.value = S.m === mats.flatM ? S.c : S.m; uni.s2LavaN.value = S.n; }, mat); }

  const mesh = new THREE.Mesh(g, mat);
  mesh.position.copy(pos); mesh.rotation.y = d.path ? 0 : d.yaw || 0; mesh.name = 'water:' + kind; mesh.receiveShadow = true;
  if (clear) mesh.renderOrder = -2;
  let entry = null;
  if (!mode) {
    const want = d.reflect ?? (d.mirror ?? (K.refl && span >= 6 && q.level >= 3 && !d.path));
    if (want && mirrors?.size) entry = mirrors.entry(mesh, { normal: [0, 1, 0], world: true, water: true, strength: typeof want === 'number' ? want : 1, distort: 0.06 });
    Object.assign(uni, entry ? entry.uni : { s2Mirror: u(null), s2MirrorM: u(new THREE.Matrix4()), s2MirrorP: u(new THREE.Vector4()) });
  }
  install(mat, {
    lite: 1, sss: mode === 3 ? 1 : 0,
    vpars: `attribute vec4 s2Wat; varying vec4 vWat; varying vec2 vWuv; uniform float s2Time; ${common}`,
    vbegin: `vWat = s2Wat; vWuv = uv; ${amp > 0.012 ? `{ vec3 w0 = (modelMatrix * vec4(transformed, 1.)).xyz; float fade = 1. - smoothstep(150., 600., length(w0 - cameraPosition)); transformed.y += waves(w0.xz, s2Time).x * smoothstep(0., 1.5, s2Wat.z + .3) * fade; }` : ''}`,
    fpars, map: body, rough: 'roughnessFactor = wR;',
    normal: 'normal = normalize((viewMatrix * vec4(wN, 0.)).xyz); if (!gl_FrontFacing) normal = -normal;',
    emit: 'totalEmissiveRadiance += wE;',
    maps2: mode ? '' : `if (s2MirrorP.z > 0.) { vec4 mc = s2MirrorM * vec4(vS2W, 1.); vec2 muv = clamp(mc.xy / mc.w + wN.xz * s2MirrorP.y * 2., .002, .998); radiance = mix(radiance, textureLod(s2Mirror, muv, 1. + wR * 10.).rgb, s2MirrorP.x * (1. - wFoam)); }`,
    out: clear ? `{ float fr = .02 + .98 * pow(1. - s2Sat(dot(normal, geometryViewDir)), 5.); float a = wA + (1. - wA) * fr * step(.001, wA);
      outgoingLight = (totalDiffuse * wA + min(totalSpecular, vec3(40.)) + totalEmissiveRadiance) / max(a, .02); diffuseColor.a = a; }` : 'outgoingLight = min(outgoingLight, vec3(60.));',
  }, uni);

  const tmp = new THREE.Vector3();
  mesh.onBeforeRender = (r, s, cam) => {
    if (infinite && !d.path) { const snap = 8; mesh.position.x = Math.round(cam.position.x / snap) * snap; mesh.position.z = Math.round(cam.position.z / snap) * snap; mesh.updateMatrixWorld(); }
    uni.s2WC.value.setFromMatrixPosition(mesh.matrixWorld);
  };
  if (infinite) mesh.frustumCulled = false;
  const cw = Math.cos(wdir), sw = Math.sin(wdir);
  Object.assign(mesh.userData, {
    gfx: 'water', kind, level: pos.y, color: deep,
    // surface height at a world point, matching the drawn waves
    heightAt(x, z, t = ctx.time()) {
      let y = 0; if (amp > 0.012) WAVES.forEach(([a, b, l, h], i) => { const dx = cw * a - sw * b, dz = sw * a + cw * b, k = 6.2832 / (len * l); y += amp * h * 0.5 * Math.sin((dx * x + dz * z) * k - t * Math.sqrt(9.8 * k) * speed + i * 1.7); });
      return mesh.getWorldPosition(tmp).y + y;
    },
    contains(x, z) { if (infinite) return true; if (d.path) return false; mesh.getWorldPosition(tmp); return radius ? Math.hypot(x - tmp.x, z - tmp.z) < radius : Math.abs(x - tmp.x) < sx / 2 && Math.abs(z - tmp.z) < sz / 2; },
    set(o) { if (o.color !== undefined) { toColor(o.color, deep); shallow.copy(deep).lerp(new THREE.Color(1, 1, 1), 0.4); } if (o.glow !== undefined) uni.s2W3.value.x = o.glow; if (o.flow !== undefined) uni.s2W2.value.z = o.flow; if (o.waves !== undefined) uni.s2W1.value.x = o.waves; },
    dispose() { entry?.remove(); dmap?.dispose(); g.dispose(); mat.dispose(); mats.release(mat); },
  });
  return mesh;
}
