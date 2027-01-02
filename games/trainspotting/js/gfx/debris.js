// Solid things thrown about by bursts: chips, splinters, shards of glass, and sheets that flutter down.
// Each is a small lit mesh with a body of its own. Heavy pieces tumble, bounce off floors, tables and walls and come to rest;
// light sheets rock from side to side as they fall, bending as they go.
import * as THREE from './three.js';
import { patch, extend, DIRECT } from './materials.js';
import { SH } from './bursts.js';
import { R as TUNE } from './tuning.js';

const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a, rr = (a, b) => a + (b - a) * Math.random();
const seeded = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);

// ---------------------------------------------------------------- shapes, one unit across
function facets(pts, faces) {
  const pos = [], uv = [];
  for (const f of faces) for (let i = 1; i < f.length - 1; i++) for (const j of [f[0], f[i], f[i + 1]]) { const p = pts[j]; pos.push(...p); uv.push(p[0] + 0.5, p[2] + 0.5); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals(); return g;
}
// A slab with an irregular outline, lying in xz.
function slab(n, thick, jag, seed, taper = 1, bevel = 0.8) {
  const R = seeded(seed), pts = [], faces = [];
  for (let i = 0; i < n; i++) { const a = (i + (R() - 0.5) * 0.6) / n * Math.PI * 2, r = 0.5 * (1 - jag * R()); pts.push([Math.cos(a) * r, -thick / 2, Math.sin(a) * r * taper]); }
  for (let i = 0; i < n; i++) { const p = pts[i]; pts.push([p[0] * bevel, thick / 2 * (0.7 + 0.6 * R()), p[2] * bevel]); }
  faces.push([...Array(n).keys()]); faces.push([...Array(n).keys()].map(i => 2 * n - 1 - i));
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push([i, n + i, n + j, j]); }
  return facets(pts, faces);
}
function splinter() {
  const w = 0.1, t = 0.05;
  const pts = [[-0.5, 0, 0.01], [-0.3, -t, -w], [-0.3, -t, w], [-0.3, t, w], [-0.3, t, -w], [0.25, -t, -w * 0.8], [0.25, -t, w * 0.9], [0.25, t, w * 0.7], [0.25, t, -w * 0.6], [0.5, 0.01, -0.02]];
  const f = [];
  for (let i = 0; i < 4; i++) { const a = 1 + i, b = 1 + (i + 1) % 4; f.push([0, a, b], [a, a + 4, b + 4, b], [9, b + 4, a + 4]); }
  return facets(pts, f);
}
const sheet = (w, h, nx, ny) => new THREE.PlaneGeometry(w, h, nx, ny).rotateX(-Math.PI / 2);

// ---------------------------------------------------------------- materials
const HEAD = 'attribute vec4 aD; varying vec4 vD; varying vec2 vQ;';
const FHEAD = `varying vec4 vD; varying vec2 vQ; float dRough = 0.8; float dTrans = 0.0;
float dh(float n){ return fract(sin(n * 91.345) * 47453.5453); }
float dh2(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`;

function material(key, { bend = '', frag = '', rough = 0.8, trans = 0, side = THREE.FrontSide, light = '', extra = {} }) {
  const m = new THREE.MeshStandardMaterial({ roughness: rough, metalness: 0, side, ...extra });
  if (trans) m.defines = { ...m.defines, SSS: '' };
  patch(m, { key: 'debris' + key, bake: false, vol: true, vhead: HEAD, vert: `vD = aD; vQ = uv; ${bend ? 'transformed = dPos;' : ''}`, fhead: FHEAD, frag: `dRough = ${rough.toFixed(2)}; dTrans = ${trans.toFixed(2)};\n${frag}`, light });
  return extend(m, s => {
    if (bend) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\nvec3 dPos = position;\n${bend}`);
    s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = dRough;')
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${DIRECT}`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\ngTrans = dTrans;');
  });
}

// Bends a sheet along x and twists it. aD: seed, kind, bend, twist.
const BEND = `{ float x = dPos.x, z = dPos.z; float b = aD.z, tw = aD.w;
  float crease = (fract(aD.x * 7.0) - 0.5) * 0.5;
  float y = b * (x * x * 4.0 - 0.3) * 0.25 + tw * x * z * 2.0 + crease * abs(x + 0.1) * 0.4;
  dPos.y += y; dPos.x -= x * abs(b) * 0.12;
  float dx = b * 2.0 * x + tw * z * 2.0 + crease * 0.4 * sign(x + 0.1), dz = tw * x * 2.0;
  objectNormal = normalize(vec3(-dx, 1.0, -dz)); }`;

const PRINT = `{ vec2 q = vQ; float seed = vD.x, kind = vD.y; float px = length(fwidth(vQ));
  float fine = 1.0 - smoothstep(0.02, 0.07, px);
  if (!gl_FrontFacing) q.x = 1.0 - q.x;
  vec3 c = diffuseColor.rgb;
  if (kind < 0.5) { // a printed sheet: columns of type, a heading, sometimes a photograph
    vec2 m = abs(q - 0.5); float inside = step(m.x, 0.4) * step(m.y, 0.42);
    float cols = dh(seed) > 0.5 ? 2.0 : 1.0, cx = fract((q.x - 0.1) / 0.8 * cols), col = floor((q.x - 0.1) / 0.8 * cols);
    float row = floor(q.y * 34.0), len = 0.55 + 0.45 * dh(row + col * 7.0 + seed * 40.0);
    float ink = step(0.45, fract(q.y * 34.0)) * step(cx, len * 0.92) * step(0.12, dh(floor(cx * 9.0) + row * 3.0 + seed));
    ink = mix(0.28, ink, fine) * inside * step(q.y, 0.8);
    float head = step(0.83, q.y) * step(q.y, 0.9) * step(q.x, 0.3 + 0.5 * dh(seed + 2.0)) * inside;
    float photo = step(0.55, dh(seed + 5.0)) * step(q.x, 0.48) * step(0.5, q.y) * step(q.y, 0.78) * inside;
    c *= 1.0 - 0.6 * max(ink, head); c = mix(c, vec3(0.12 + 0.25 * texture2D(uNoise, q * 0.8 + seed).r), photo * 0.85);
    if (dh(seed + 9.0) > 0.6) { float torn = texture2D(uNoise, q * 0.6 + seed * 3.0).g; if (q.x + q.y * 0.6 > 1.25 + (torn - 0.5) * 0.4) discard; }
    c *= 0.92 + 0.12 * texture2D(uNoise, q * 0.5 + seed).r;
  } else if (kind < 1.5) { // a banknote: engraved border, rosettes, a portrait and a watermark
    vec2 p = (q - 0.5) * vec2(2.0, 1.0);
    float fr = max(abs(p.x) / 0.92, abs(p.y) / 0.42);
    vec3 ink = c * vec3(0.32, 0.3, 0.34);
    float border = smoothstep(0.9, 0.93, fr) * (1.0 - smoothstep(0.98, 1.0, fr));
    vec2 r1 = p - vec2(-0.25, 0.0); float rr1 = length(r1), a1 = atan(r1.y, r1.x);
    float guil = 0.5 + 0.5 * sin(rr1 * 90.0 + sin(a1 * 12.0) * 3.0);
    float field = (1.0 - smoothstep(0.85, 0.9, fr)) * mix(0.3, guil * 0.5, fine) * (0.5 + 0.5 * sin(p.x * 5.0 + p.y * 7.0));
    vec2 f = (p - vec2(0.5, 0.0)) / vec2(0.26, 0.34); float fl = length(f);
    float oval = 1.0 - smoothstep(0.95, 1.0, fl);
    float face = (1.0 - smoothstep(0.4, 0.5, length((f - vec2(0.0, 0.2)) * vec2(1.2, 0.9)))) + (1.0 - smoothstep(0.7, 0.8, length((f - vec2(0.0, -0.85)) * vec2(0.9, 1.2))));
    float hatch = mix(0.6, 0.4 + 0.4 * sin((p.x + p.y) * 160.0), fine);
    float mark = 1.0 - smoothstep(0.8, 1.0, length((p - vec2(-0.55, 0.0)) / vec2(0.2, 0.26)));
    float num = step(abs(p.x + 0.68), 0.14) * step(abs(p.y - 0.3), 0.06) + step(abs(p.x - 0.05), 0.12) * step(abs(p.y + 0.3), 0.06);
    float k = max(max(border, field * (1.0 - mark) * (1.0 - oval)), max(oval * (1.0 - min(face, 1.0) * 0.7) * hatch, min(num, 1.0)));
    if (!gl_FrontFacing) k = max(border, field * 1.4 * (1.0 - smoothstep(0.3, 0.36, abs(p.y))) * step(abs(p.x), 0.6));
    c = mix(c * 1.05 + 0.06, ink, clamp(k, 0.0, 1.0) * 0.85);
    c *= 1.0 - 0.15 * (1.0 - smoothstep(0.0, 0.02, abs(p.x)));
    dRough = 0.7;
  } else { // confetti, some of it foil
    float foil = step(0.7, dh(seed + 1.0)); dRough = mix(0.6, 0.18, foil); dTrans *= 1.0 - foil;
  }
  diffuseColor.rgb = c; }`;

const FOLIAGE = `{ vec2 q = vQ * 2.0 - 1.0; float seed = vD.x, px = length(fwidth(vQ)) * 2.0;
  if (vD.y < 3.5) { // a leaf
    float y = q.y, x = q.x + 0.08 * y * y;
    float w = 0.8 * pow(max(1.0 - y * y, 0.0), 0.75) * (1.0 + 0.08 * sin(y * 22.0 + seed * 9.0));
    if (abs(x) > w) discard;
    float rib = 1.0 - smoothstep(0.0, 0.06, abs(x));
    float vein = (1.0 - smoothstep(0.0, 0.12, abs(fract((y - abs(x) * 0.7) * 5.0) - 0.5))) * (1.0 - smoothstep(0.05, 0.15, px));
    diffuseColor.rgb *= (0.75 + 0.5 * texture2D(uNoise, vQ * 0.7 + seed * 5.0).r) * (1.0 + 0.3 * rib + 0.15 * vein);
  } else { // a feather
    float y = q.y, x = q.x - 0.25 * (y * y - 0.3);
    float w = 0.75 * sin(clamp((y + 0.75) / 1.75, 0.0, 1.0) * 3.1416) * (x > 0.0 ? 1.0 : 0.7);
    float barb = (y - abs(x) * 0.9) * 16.0;
    float gap = step(0.62, texture2D(uNoise, vec2(floor(barb * 0.5) * 0.13, seed * 3.0)).g) * step(0.35, abs(x) / max(w, 0.01));
    float fluff = y < -0.4 ? step(texture2D(uNoise, vQ * 1.3 + seed).g, 0.5) : 0.0;
    bool quill = abs(x) < 0.05 && abs(y) < 0.97;
    if (!quill && (abs(x) > w || gap > 0.5 || fluff > 0.5)) discard;
    diffuseColor.rgb *= 0.85 + 0.15 * sin(barb * 6.283) * (1.0 - smoothstep(0.03, 0.1, px)) + (quill ? 0.1 : 0.0);
  } }`;

// ---------------------------------------------------------------- kinds
// s scales the size asked for; thick is the half height at rest; fall is the terminal speed of a sheet.
const KINDS = {
  [SH.chunk]: { mesh: 'chip', s: 1.25, thick: 0.22, vary: 0.35, bounce: 0.3 },
  [SH.splinter]: { mesh: 'splinter', s: 1.4, thick: 0.04, vary: 0.3, bounce: 0.3 },
  [SH.shard]: { mesh: 'shard', s: 0.9, thick: 0.02, vary: 0.5, bounce: 0.25 },
  [SH.paper]: { mesh: 'sheet', kind: 0, s: 1.05, fall: 0.75, rock: 1.0, rate: 5, bend: 0.5, tumble: 0.4 },
  [SH.note]: { mesh: 'sheet', kind: 1, s: 0.95, fall: 0.85, rock: 0.9, rate: 7, bend: 0.6, tumble: 0.5 },
  [SH.scrap]: { mesh: 'scrap', kind: 2, s: 0.95, fall: 0.8, rock: 0.5, rate: 11, bend: 0.3, tumble: 0.7 },
  [SH.leaf]: { mesh: 'leaf', kind: 3, s: 0.75, fall: 1.2, rock: 1.0, rate: 6, bend: 0.5, tumble: 0.3 },
  [SH.feather]: { mesh: 'leaf', kind: 4, s: 1.15, fall: 0.45, rock: 0.8, rate: 3.5, bend: 0.4, tumble: 0.3 },
};
export const solid = sh => !!KINDS[sh];

function build(name) {
  switch (name) {
    case 'chip': return [slab(6, 0.45, 0.45, 11, 0.8, 0.65), material('chip', { frag: 'diffuseColor.rgb *= 0.7 + 0.6 * texture2D(uNoise, vQ * 0.8 + vD.x * 7.0).g;', rough: 0.85 })];
    case 'splinter': return [splinter(), material('wood', { frag: 'diffuseColor.rgb *= 0.7 + 0.5 * texture2D(uNoise, vec2(vQ.x * 0.2, vQ.y * 3.0) + vD.x).r;', rough: 0.75, side: THREE.DoubleSide })];
    case 'shard': return [slab(4, 0.04, 0.6, 5, 0.7, 0.9), material('glass', { rough: 0.06, side: THREE.DoubleSide,
      frag: 'diffuseColor.rgb = vec3(0.16, 0.2, 0.2);',
      // glass shows mostly by what it mirrors, and flashes as a face swings through the light
      light: `{ vec3 gN = inverseTransformDirection(normal, viewMatrix); float fr = pow(1.0 - saturate(dot(normal, geometryViewDir)), 3.0);
        vec3 amb = max(gE * RECIPROCAL_PI + irradiance * RECIPROCAL_PI * 0.5, vec3(0.08));
        float flash = pow(saturate(dot(gN, normalize(vec3(sin(vD.x * 40.0), 0.8, cos(vD.x * 40.0))))), 16.0);
        reflectedLight.indirectSpecular += amb * (2.0 + 5.0 * fr + 40.0 * flash * vD.z) * vec3(0.9, 1.0, 1.0); }` })];
    case 'sheet': return [sheet(1, 1, 6, 3), material('sheet', { bend: BEND, frag: PRINT, trans: 0.5, side: THREE.DoubleSide })];
    case 'scrap': return [sheet(1, 0.6, 2, 1), material('sheet', { bend: BEND, frag: PRINT, trans: 0.5, side: THREE.DoubleSide })];
    default: return [sheet(0.6, 1, 2, 4), material('leaf', { bend: BEND, frag: FOLIAGE, rough: 0.6, trans: 0.7, side: THREE.DoubleSide })];
  }
}

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _c = new THREE.Color();

// The height of whatever lies beneath a point, and walls in its way.
export class Ground {
  constructor() { this.w = null; this.land = null; }
  at(x, z, y, fallback) {
    const w = this.w; if (!w) return this.land ? this.land.h(x, z) : fallback;
    let h = w.height(x, z, y - 0.4); if (h > y + 0.3) h = fallback;
    for (const c of this.cols || []) {
      if (c.h <= h || c.h > y + 0.05) continue;
      if (this.inside(c, x, z)) h = c.h;
    }
    return h;
  }
  inside(c, x, z) {
    const dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz > c.r * c.r) return false;
    if (!c.box) return true;
    return Math.abs(dx * c.c - dz * c.s) < c.hx && Math.abs(dx * c.s + dz * c.c) < c.hz;
  }
}

export class Debris {
  constructor(view, ground) {
    this.v = view; this.ground = ground; this.pools = {}; this.max = Math.round(160 * Math.max(0.4, view.q.fx));
    this.group = new THREE.Group(); this.group.name = 'debris'; view.scene.add(this.group);
  }
  pool(name) {
    let P = this.pools[name]; if (P) return P;
    const [g, m] = build(name), max = name === 'scrap' ? this.max * 2 : this.max;
    const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aD', a);
    const mesh = new THREE.InstancedMesh(g, m, max); mesh.frustumCulled = false; mesh.count = 0; mesh.visible = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.setColorAt(0, _c.setRGB(1, 1, 1)); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.receiveShadow = true; mesh.castShadow = this.v.q.mat >= 3 && (name === 'sheet' || name === 'chip' || name === 'splinter');
    this.group.add(mesh);
    return (this.pools[name] = { mesh, a, list: [], max });
  }
  clear() { for (const k in this.pools) { const P = this.pools[k]; P.list.length = 0; P.mesh.count = 0; P.mesh.visible = false; } }

  // Takes a particle as bursts.js describes it, with its own colour in `alb`.
  spawn(o, alb, cols) {
    const K = KINDS[o.sh], P = this.pool(K.mesh);
    if (P.list.length >= P.max) P.list.shift();
    const s = o.s * K.s, seed = Math.random();
    const push = K.fall ? (K.kind === 4 ? 1.1 : 1.3) : 1.15;
    const b = { K, x: o.x, y: o.y, z: o.z, vx: (o.vx || 0) * push, vy: o.vy || 0, vz: (o.vz || 0) * push, t: 0, wait: o.wait || 0, seed, s, cols, floor: (o.floor ?? 0) - 0.03, rest: false, c: alb,
      q: new THREE.Quaternion().setFromEuler(_e.set(rr(0, 6.3), rr(0, 6.3), rr(0, 6.3))) };
    if (K.fall) {
      b.life = o.life + TUNE.debrisLingerSec * (K.mesh === 'scrap' ? 0.6 : 1);
      b.yaw = rr(0, 6.3); b.ph = rr(0, 6.3); b.rate = K.rate * rr(0.8, 1.25); b.fall = K.fall * rr(0.8, 1.25); b.spinY = rnd(1.5);
      b.tumble = Math.random() < (K.tumble ?? 0.25); b.roll = rr(0, 6.3); b.rollV = rr(4, 9) * (Math.random() < 0.5 ? -1 : 1);
      b.sx = K.kind === 0 ? 0.75 : 1; b.sz = K.kind === 1 ? 0.5 : K.kind === 0 ? 1.05 : 1; b.sy = 1; b.thick = 0.004 + seed * 0.006;
      if (K.kind === 1) b.c = alb.map(v => v * 0.6); else if (K.kind === 0) b.c = alb.map(v => v * 0.68); else if (K.kind === 4) b.c = alb.map(v => v * 0.8);
    } else {
      b.life = o.life + TUNE.debrisLingerSec * 0.7;
      b.axis = new THREE.Vector3(rnd(), rnd(), rnd()).normalize(); b.w = rr(6, 18);
      b.sx = 1 + rnd(K.vary); b.sy = 1 + rnd(K.vary); b.sz = 1 + rnd(K.vary); b.thick = K.thick * s * b.sy; b.bounce = o.bounce ?? K.bounce;
      if (K.mesh === 'chip' || K.mesh === 'splinter') b.c = alb.map(v => Math.min(0.8, v * 1.3 + 0.03));
    }
    // something thrown from inside a collider leaves it freely
    if (cols) for (const c of cols) if (c.h > b.y && this.ground.inside(c, b.x, b.z)) { b.cols = cols.filter(d => !(d.h > b.y && this.ground.inside(d, b.x, b.z))); break; }
    P.list.push(b);
    return b;
  }

  move(b, dt) {
    const nx = b.x + b.vx * dt, nz = b.z + b.vz * dt;
    if (b.cols) for (const c of b.cols) if (c.h > b.y + 0.02 && this.ground.inside(c, nx, nz)) {
      if (this.ground.inside(c, nx, b.z)) b.vx *= -0.3; else if (this.ground.inside(c, b.x, nz)) b.vz *= -0.3; else { b.vx *= -0.3; b.vz *= -0.3; }
      b.y += b.vy * dt; return;
    }
    b.x = nx; b.z = nz; b.y += b.vy * dt;
  }

  heavy(b, dt) {
    b.vy -= 9.8 * dt; const dr = Math.exp(-0.3 * dt); b.vx *= dr; b.vz *= dr;
    const was = b.y; this.move(b, dt);
    _q.setFromAxisAngle(b.axis, b.w * dt); b.q.premultiply(_q);
    this.ground.cols = b.cols; const g = this.ground.at(b.x, b.z, Math.max(was, b.y), b.floor);
    if (b.y - b.thick < g) {
      b.y = g + b.thick;
      if (b.vy < -0.8) { b.vy *= -b.bounce * rr(0.6, 1.2); b.vx = b.vx * 0.55 + rnd(0.3); b.vz = b.vz * 0.55 + rnd(0.3); b.w *= 0.6; b.axis.set(rnd(), rnd(), rnd()).normalize(); }
      else { b.vy = 0; const f = Math.exp(-8 * dt); b.vx *= f; b.vz *= f; b.w *= f; if (Math.hypot(b.vx, b.vz) < 0.08) b.rest = true; b.settle = true; }
    } else if (b.y - b.thick > g + 0.05) b.settle = false;
    if (b.settle) this.flatten(b, 1 - Math.exp(-14 * dt));
  }
  flatten(b, k) {
    _e.setFromQuaternion(b.q, 'YXZ'); const flip = Math.abs(_e.x) > Math.PI / 2 || Math.abs(_e.z) > Math.PI / 2;
    _q.setFromEuler(_e.set(flip ? Math.PI : 0, _e.y, 0, 'YXZ')); b.q.slerp(_q, k);
  }

  light(b, dt) {
    const K = b.K;
    // the throw dies away quickly; then the sheet sinks at its own pace
    const dr = Math.exp(-(b.t < 0.5 ? 2.2 : 3) * dt);
    b.vx *= dr; b.vz *= dr;
    b.vy -= 9.8 * 0.45 * dt; if (b.vy > 0) b.vy *= Math.exp(-1.8 * dt);
    if (b.vy < -b.fall) b.vy += (-b.fall - b.vy) * (1 - Math.exp(-14 * dt));
    const air = Math.min(1, Math.max(0, -b.vy / b.fall + 0.3));
    b.ph += b.rate * dt; b.yaw += b.spinY * dt;
    const sw = Math.sin(b.ph), cw = Math.cos(b.ph), glide = K.rock * cw * air;
    const gx = Math.cos(b.yaw), gz = -Math.sin(b.yaw);
    const vy = b.vy; b.vy *= 1 - 0.45 * Math.abs(sw) * air; // it hangs at each end of the swing
    b.vx += gx * glide; b.vz += gz * glide;
    const was = b.y; this.move(b, dt);
    b.vx -= gx * glide; b.vz -= gz * glide; b.vy = vy;
    if (b.tumble) { b.roll += b.rollV * dt; _q.setFromEuler(_e.set(b.roll, b.yaw, sw * 0.4, 'YXZ')); }
    else _q.setFromEuler(_e.set(0.7 * Math.sin(b.ph * 0.5 + b.seed * 9), b.yaw, sw * 1.0, 'YXZ'));
    b.q.slerp(_q, 1 - Math.exp(-(b.tumble ? 30 : 8) * dt));
    this.ground.cols = b.cols; const g = this.ground.at(b.x, b.z, Math.max(was, b.y), b.floor);
    if (b.y - b.thick <= g && b.vy < 0) { b.y = g + b.thick; b.rest = true; b.vx = b.vy = b.vz = 0; }
  }

  update(dt) {
    for (const name in this.pools) {
      const P = this.pools[name], L = P.list; if (!L.length && !P.mesh.count) continue;
      const A = P.a.array, C = P.mesh.instanceColor.array; let n = 0;
      for (let i = 0; i < L.length; i++) {
        const b = L[i];
        if (b.wait > 0) { b.wait -= dt; L[n++] = b; continue; }
        b.t += dt; if (b.t >= b.life) continue;
        if (dt > 0) {
          if (!b.rest) { if (b.K.fall) this.light(b, dt); else this.heavy(b, dt); }
          else if (!b.flat) { b.flatT = (b.flatT || 0) + dt; this.flatten(b, 1 - Math.exp(-12 * dt)); if (b.flatT > 0.5) b.flat = true; }
        }
        L[n++] = b;
      }
      L.length = n; let m = 0;
      for (const b of L) {
        if (b.wait > 0) continue;
        const k = Math.min(1, (b.life - b.t) / 0.4) * b.s;
        _m.compose(_p.set(b.x, b.y, b.z), b.q, _s.set(k * b.sx, k * b.sy, k * b.sz)); _m.toArray(P.mesh.instanceMatrix.array, m * 16);
        C[m * 3] = b.c[0]; C[m * 3 + 1] = b.c[1]; C[m * 3 + 2] = b.c[2];
        A[m * 4] = b.seed; A[m * 4 + 1] = b.K.kind || 0;
        if (b.K.fall) { const live = b.rest ? 0.25 : 1; A[m * 4 + 2] = b.K.bend * live * (b.rest ? 1 : Math.cos(b.ph) * 0.8 + 0.4); A[m * 4 + 3] = b.rest ? 0 : Math.sin(b.ph * 1.3) * 0.5 * b.K.bend; }
        else { A[m * 4 + 2] = b.rest ? 0.15 : 1; A[m * 4 + 3] = 0; }
        m++;
      }
      P.mesh.count = m; P.mesh.visible = m > 0;
      if (m) P.mesh.instanceMatrix.needsUpdate = P.mesh.instanceColor.needsUpdate = P.a.needsUpdate = true;
    }
  }
}
