// Small movable things for the puzzles, assembled from bevelled parts.
import * as THREE from 'three';
import { patch, pars, atmos } from './atmos.js';
import { finish, FINISH_GLSL, LAYER } from './finish.js';
import { chamferBox, chamferCyl } from './shape.js';
import { model } from './models.js';
import { sized, halo, sun, planet, breeder, rockGeo, hailMary, beetle, display, stream } from './scenery.js';
import { xenoball, clearMat } from './rocky.js';
import { rng, TAU, hash } from '../util.js';

const PI = Math.PI;
// kind: roughness, metalness, relief layer, bump, scattering
const KINDS = { matte: [0.8, 0, LAYER.paint, 0.5, 0], satin: [0.4, 0, LAYER.paint, 0.3, 0.1], gloss: [0.15, 0, LAYER.polish, 0.15, 0], metal: [0.32, 1, LAYER.brushed, 0.5, 0], panel: [0.45, 0.5, LAYER.panel, 0.8, 0],
  wood: [0.6, 0, LAYER.wood, 0.7, 0], rock: [0.85, 0, LAYER.rock, 1.2, 0], stone: [0.6, 0.3, LAYER.stone, 1, 0], cloth: [0.95, 0, LAYER.weave, 0.8, 0.3], flesh: [0.35, 0, LAYER.skin, 0.5, 0.8], rubber: [0.7, 0, LAYER.cloth, 0.4, 0] };
const mats = new Map();
/** A physically based finish with handled imperfections, fine relief, rim light and scattering. */
export function mat(col, kind = 'satin', o = {}) {
  const key = `${col}|${kind}|${o.emit || 0}|${o.alpha || 1}`;
  if (!o.own && mats.has(key)) return mats.get(key);
  const [rough, metal, layer, bump, sss] = KINDS[kind] || KINDS.satin;
  const m = new THREE.MeshStandardMaterial({ color: col, roughness: rough, metalness: metal });
  if (o.emit) { m.emissive.set(col); m.emissiveIntensity = o.emit; }
  if (o.alpha) { m.transparent = true; m.opacity = o.alpha; m.depthWrite = false; }
  const U = { uK: { value: new THREE.Vector4(layer, bump, sss, o.scale || 3) } };
  patch(m, 'thing', sh => {
    Object.assign(sh.uniforms, U, finish);
    sh.vertexShader = 'varying vec3 vTP, vTN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTP = position; vTN = normal;');
    pars(sh, 'uniform vec4 uK; varying vec3 vTP, vTN;\n' + FINISH_GLSL);
    sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', `
      vec3 tA = abs(normalize(vTN)); vec2 tuv = (tA.y > tA.x && tA.y > tA.z ? vTP.xz : tA.x > tA.z ? vTP.zy : vTP.xy) * uK.w;
      vec3 tR = texture(tRelief, vec3(tuv, uK.x)).rgb; vec3 tW = texture2D(tWear, tuv * 0.37).rgb;
      float roughnessFactor = clamp(roughness + (tR.b - 0.5) * 0.2 + (tW.r - 0.5) * 0.25 + tW.g * 0.15, 0.05, 1.0);
      diffuseColor.rgb *= 1.0 + (tR.b - 0.5) * 0.22 * uK.y;`)
      .replace('#include <normal_fragment_maps>', `{ vec3 rn = reliefN(tR.xy, uK.y * 0.6); vec3 tt = normalize(cross(normal, vec3(0.31, 0.9, 0.27))); normal = normalize(normal + (tt * rn.x + cross(normal, tt) * rn.y) * 0.6); }
      gSSS = diffuseColor.rgb * uK.z + uK.z * 0.2; gThin = uK.z * 0.6; gRim = 0.5;`);
  }, { sss: true, rim: true });
  if (!o.own) mats.set(key, m);
  return m;
}
export const glow = (col, k = 2) => { const c = new THREE.Color(col).multiplyScalar(k); return new THREE.MeshBasicMaterial({ color: c }); };
const glows = new Map();
const glowS = (col, k) => { const key = col + k; if (!glows.has(key)) glows.set(key, glow(col, k)); return glows.get(key); };
let glassS; const glass = () => (glassS ||= clearMat('#c8e0f0', 0.16));

const geos = new Map();
const geo = (key, make) => { if (!geos.has(key)) geos.set(key, make()); return geos.get(key); };
const r3 = v => Math.round(v * 1000) / 1000;

/** Builder: every call adds a part and returns the mesh. Units are metres; y is up. */
export class B {
  constructor(g) { this.g = g || new THREE.Group(); }
  m(c) { return c.isMaterial ? c : c[0] === '!' ? glowS(c.slice(1, 8), +(c.slice(9) || 2)) : c === 'glass' ? glass() : mat(...c.split(':')); }
  add(g, c, x = 0, y = 0, z = 0, o) {
    const m = new THREE.Mesh(g, this.m(c)); m.position.set(x, y, z);
    const soft = m.material.transparent || m.material.isMeshBasicMaterial; m.castShadow = !soft; m.receiveShadow = !soft; if (m.material.transparent) m.renderOrder = 5;
    if (o) { if (o.r) m.rotation.set(o.r[0] || 0, o.r[1] || 0, o.r[2] || 0); if (o.s) Array.isArray(o.s) ? m.scale.set(...o.s) : m.scale.setScalar(o.s); }
    this.g.add(m); return m;
  }
  /** box centred at x,y,z */
  box(c, x, y, z, w, h, d, o) { return this.add(geo(`b${r3(w)},${r3(h)},${r3(d)}`, () => chamferBox(w, h, d, Math.min(0.02, Math.min(w, h, d) * 0.2))), c, x, y, z, o); }
  cyl(c, x, y, z, r, h, r1 = r, seg = 20, o) { return this.add(geo(`c${r3(r)},${r3(h)},${r3(r1)},${seg}`, () => chamferCyl(r1, r, h, seg, Math.min(0.01, r * 0.15, h * 0.2), { round: true, circ: 1, vk: 1 / h, uk: 1 })), c, x, y, z, o); }
  ball(c, x, y, z, r, o) { return this.add(geo('s' + r3(r), () => new THREE.SphereGeometry(r, 20, 14)), c, x, y, z, o); }
  ring(c, x, y, z, R, r, o, arc = TAU) { return this.add(geo(`t${r3(R)},${r3(r)},${r3(arc)}`, () => new THREE.TorusGeometry(R, r, 8, 32, arc)), c, x, y, z, o); }
  lathe(c, x, y, z, prof, seg = 20) { return this.add(geo('l' + prof.join() + seg, () => new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0], p[1])), seg)), c, x, y, z); }
  tube(c, pts, r) { const m = this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), pts.length * 6, r, 6), c); m.userData.ownGeo = true; return m; }
  rock(c, x, y, z, r, seed = 1, flat = 0.7) { return this.add(geo(`r${r3(r)},${seed},${flat}`, () => rockGeo(r, seed, flat, 1)), c, x, y, z); }
  put(o, x = 0, y = 0, z = 0, ry = 0, s = 1) { o.position.set(x, y, z); o.rotation.y = ry; o.scale.multiplyScalar(s); this.g.add(o); return o; }
  sub(x = 0, y = 0, z = 0) { const b = new B(); b.g.position.set(x, y, z); this.g.add(b.g); return b; }
}
export const build = fn => { const b = new B(); fn(b); return b.g; };

/** Free what a built thing owns. */
export function scrap(o) { o.traverse(c => { if (c.userData.ownGeo) c.geometry.dispose(); if (c.userData.ownMat) c.material.dispose(); if (c.isInstancedMesh) c.dispose(); }); o.removeFromParent(); }

/** A flat marker ring lying in the xz plane (or upright). */
export function marker(r, col = '#ffc060', o = {}) {
  const g = new THREE.PlaneGeometry(2, 2); if (!o.up) g.rotateX(-PI / 2);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: !!o.test, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uC: { value: new THREE.Color(col) }, uA: { value: o.a ?? 1 }, uTime: atmos.uTime, uKind: { value: o.kind || 0 }, uW: { value: o.w || 0.06 } },
    vertexShader: 'varying vec2 vP; void main(){ vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uC; uniform float uA, uTime, uKind, uW; varying vec2 vP;
void main(){ float d = length(vP), a = atan(vP.y, vP.x); float v;
  if (uKind < 0.5) v = smoothstep(uW, 0.0, abs(d - 0.85)) + smoothstep(0.9, 0.0, d) * 0.12;                       // ring
  else if (uKind < 1.5) v = smoothstep(uW, 0.0, abs(d - 0.85)) * step(0.35, fract(a * 1.2732 + uTime * 0.3));      // turning dashes
  else if (uKind < 2.5) { vec2 q = abs(vP); float e = max(q.x, q.y); v = step(0.9 - uW, e) * step(e, 0.95) * step(0.55, min(q.x, q.y)) + step(e, 0.9) * 0.08; } // corner brackets
  else if (uKind < 3.5) v = exp(-d * d * 4.0) * step(d, 1.0);                                                      // soft disc
  else if (uKind < 4.5) { float f = fract(uTime * 0.8); v = smoothstep(0.08, 0.0, abs(d - f)) * (1.0 - f) + smoothstep(0.08, 0.0, abs(d - fract(f + 0.5))) * (1.0 - fract(f + 0.5)) + smoothstep(0.25, 0.1, d); } // sonar
  else if (uKind < 5.5) { vec2 q = abs(vP) - 0.7; float e = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.2; v = smoothstep(uW, 0.0, abs(e)) + step(e, 0.0) * (0.06 + 0.12 * smoothstep(-0.6, 0.0, e)); } // rounded square
  else if (uKind < 6.5) { float c = abs(vP.x) * 0.9 + vP.y; v = step(abs(c - 0.2), 0.22) * step(abs(vP.x), 0.8); }                    // chevron
  else if (uKind < 7.5) { vec2 q = abs(vP); float e = max(q.x, q.y); v = smoothstep(uW, 0.0, abs(e - 0.9)) + step(e, 0.9) * step(0.5, fract((vP.x + vP.y) * 3.0)) * 0.22; } // hatched hazard
  else { vec2 q = abs(vP); float e = max(q.x, q.y); v = smoothstep(uW, 0.0, abs(e - 0.95)) * (0.35 + 0.65 * step(0.7, min(q.x, q.y))) + step(e, 0.95) * (0.03 + 0.25 * smoothstep(0.06, 0.0, abs(vP.y - sin(uTime * 1.5) * 0.9))); } // search sector
  gl_FragColor = vec4(uC * v * uA, 1.0); }` }));
  m.scale.setScalar(r); m.renderOrder = 9; m.userData.ownGeo = m.userData.ownMat = true; m.userData.U = m.material.uniforms; return m;
}

// State colours shared by every instrument.
export const STATE = { '': '#5a6a80', on: '#50e0a0', bad: '#ff4030', dim: '#ffb040', dark: '#202020', gone: '#404040' };

// ------------------------------------------------------------------ bench objects, about 0.5 m, standing on y = 0
const STEEL = '#a8aeb4:metal', DARK = '#2a2e34:satin', WHITE = '#d8d8d4:satin', BRASS = '#b08a50:metal', XEN = '#8a7458:stone';
function vessel(b, r, h, fill = 0.6) {
  b.lathe('glass', 0, 0, 0, [[0, 0], [r, 0], [r, h], [r * 1.08, h + 0.01]]);
  const f = b.cyl(mat('#3a4a58', 'gloss', { own: true, emit: 0.2 }), 0, h * fill / 2 + 0.005, 0, r * 0.9, h * fill); f.userData.ownMat = true; return f;
}
function gaugeFace(b, x, y, z, r) {
  b.cyl(STEEL, x, y, z, r, 0.06, r, 24, { r: [PI / 2] }); b.cyl('#e8e4d8:matte', x, y, z + 0.03, r * 0.86, 0.01, r * 0.86, 24, { r: [PI / 2] });
  for (let i = 0; i < 9; i++) { const a = -2.2 + i * 0.55; b.box(DARK, x + Math.sin(a) * r * 0.7, y + Math.cos(a) * r * 0.7, z + 0.037, 0.008, r * 0.15, 0.004, { r: [0, 0, -a] }); }
  const n = b.sub(x, y, z + 0.042); n.box('#d03020:satin', 0, r * 0.3, 0, 0.012, r * 0.65, 0.005); n.g.rotation.z = 1.8; return n.g;
}
function beadRing(b, x, y, n, R, c) { for (let i = 0; i < n; i++) { const a = i / n * TAU; b.ball(c, x + Math.cos(a) * R, y + Math.sin(a) * R, 0, 0.028); } b.ring('#605040:metal', x, y, 0, R, 0.005); }
function spectrum(b, lines) {
  b.box(DARK, 0, 0.3, 0, 0.62, 0.36, 0.05); b.box(STEEL, 0, 0.06, 0, 0.06, 0.12, 0.06); b.box(STEEL, 0, 0.01, 0, 0.3, 0.02, 0.2);
  const cols = ['#6020c0', '#2040ff', '#20a0ff', '#20e080', '#c0e020', '#ffb020', '#ff5020', '#c01010'];
  cols.forEach((c, i) => b.box('!' + c + ':1.2', -0.245 + i * 0.07, 0.3, 0.027, 0.07, 0.22, 0.004));
  for (const [x, w] of lines) b.box('#050505', x, 0.3, 0.031, w, 0.23, 0.004);
}
const fit = (name, s, ry = 0, o) => { const g = sized(name, s, { ground: true, ...o }); g.rotation.y = ry; return g; };

// Each maker fills b and may return { tint: mesh whose colour follows state, needle, spin, on(state) }.
/** A counter watching one stream of the Petrova line. */
function counter(b, dir) {
  b.box(DARK, 0, 0.06, 0, 0.7, 0.12, 0.3); b.box('#50565e:panel', 0, 0.34, -0.05, 0.66, 0.44, 0.12); b.box('#0a0c10:gloss', 0, 0.36, 0.012, 0.58, 0.34, 0.01);
  const flow = b.sub(0, 0.42, 0.03), dots = [];
  for (let i = 0; i < 9; i++) dots.push(flow.ball('!#ff4020:2', 0, ((i * 7) % 5 - 2) * 0.025, 0, 0.014));
  const bar = b.sub(-0.25, 0.25, 0.03); bar.box(dir > 0 ? '!#ffb060:1.4' : '!#60c0ff:1.4', 0.24, 0, 0, 0.48, 0.04, 0.01); bar.g.scale.x = 0.02;
  for (const s of [-1, 1]) b.box('!#e0e0e0:1', dir * 0.22, 0.42 + s * 0.05, 0.03, 0.14, 0.015, 0.01, { r: [0, 0, -dir * s * 0.7] });
  let goal = 0.02;
  return { on: s => { goal = s === 'on' ? (dir > 0 ? 1 : 0.99) : 0.02; }, tick: (dt, t) => { dots.forEach((d, i) => { const u = (t * 0.35 + i * 0.137) % 1; d.position.x = (u - 0.5) * 0.5 * dir; }); bar.g.scale.x += (goal - bar.g.scale.x) * Math.min(1, dt * 3); } };
}
const THINGS = {
  tube: b => { b.box('#6a5040:wood', 0, 0.03, 0, 0.4, 0.06, 0.14); b.box('#6a5040:wood', 0, 0.25, 0, 0.4, 0.03, 0.14); for (const s of [-1, 1]) b.box('#6a5040:wood', s * 0.18, 0.14, 0, 0.03, 0.24, 0.12); let t; for (let i = 0; i < 3; i++) { const s = b.sub(-0.1 + i * 0.1, 0.06, 0); t = vessel(s, 0.035, 0.36, 0.5 + i * 0.1); } return { tint: t }; },
  watch: b => { const n = gaugeFace(b, 0, 0.22, 0, 0.2); b.cyl(STEEL, 0, 0.46, 0, 0.03, 0.08); b.ring(STEEL, 0, 0.52, 0, 0.05, 0.01); b.box(DARK, 0, 0.02, -0.05, 0.2, 0.04, 0.15); return { needle: n }; },
  tape: b => { b.box('#e0b020:satin', 0, 0.14, 0, 0.28, 0.28, 0.14); b.cyl(DARK, 0, 0.14, 0.072, 0.08, 0.01, 0.08, 20, { r: [PI / 2] }); b.box('#f0d040:metal', 0.3, 0.02, 0, 0.4, 0.005, 0.07); },
  pendulum: b => { b.box(STEEL, 0, 0.02, 0, 0.4, 0.04, 0.2); b.box(STEEL, -0.18, 0.35, 0, 0.03, 0.7, 0.03); b.box(STEEL, -0.05, 0.69, 0, 0.3, 0.03, 0.03); const s = b.sub(0.05, 0.68, 0); s.cyl('#dddddd', 0, -0.22, 0, 0.004, 0.44, 0.004, 4); s.ball(BRASS, 0, -0.46, 0, 0.06); return { tick: (dt, t) => { s.g.rotation.z = Math.sin(t * 3) * 0.35; } }; },
  ring: b => { b.cyl(DARK, 0, 0.02, 0, 0.12, 0.04); b.cyl(STEEL, 0, 0.1, 0, 0.015, 0.16); const s = b.sub(0, 0.38, 0); s.ring('!#60c0ff:1.5', 0, 0, 0, 0.22, 0.015); s.ball(WHITE, 0.22, 0, 0, 0.05); s.ball(STEEL, -0.22, 0, 0, 0.05); s.box(STEEL, 0, 0, 0, 0.44, 0.01, 0.01); return { tick: dt => { s.g.rotation.z += dt; } }; },
  anchor: b => { b.cyl('#70767c:panel', 0, 0.03, 0, 0.25, 0.06); b.ring('#d8a818:metal', 0, 0.25, 0, 0.2, 0.06); },
  pole: b => { b.put(sun(0.12, '#ffb050', { k: 1.3, halo: 4 }), 0, 0.3, 0); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const r = b.ring('!#ff5030:1.2', s * 0.14, 0.3, 0, 0.16, 0.006, { r: [0, i * 1.05, 0], s: [0.8, 1.3, 1] }); r.position.set(s * 0.13 * Math.cos(i * 1.05), 0.3, -s * 0.13 * Math.sin(i * 1.05)); } },
  dots: b => {
    b.cyl(DARK, 0, 0.03, 0, 0.3, 0.06, 0.3, 32); b.cyl('!#c8d8e0:0.9', 0, 0.062, 0, 0.26, 0.005, 0.26, 32);
    const r = rng(5), ds = []; for (let i = 0; i < 12; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 0.2; ds.push({ m: b.ball('#000000:gloss', Math.cos(a) * d, 0.075, Math.sin(a) * d, 0.018), x: Math.cos(a) * d, z: Math.sin(a) * d, p: r() * 6 }); }
    const g = b.put(halo(0.7, '#ff3020', 0), 0, 0.1, 0); let live = 0;
    return { on: s => { live = s === 'on' ? 1 : 0; g.material.uniforms.uA.value = live * 0.8; }, tick: (dt, t) => { for (const d of ds) { d.m.position.x = d.x + Math.sin(t * 1.3 + d.p) * 0.04 * live; d.m.position.z = d.z + Math.cos(t * 1.1 + d.p * 2) * 0.04 * live; } } };
  },
  vial: b => { b.cyl(DARK, 0, 0.02, 0, 0.14, 0.04); const s = b.sub(0, 0.04, 0); const t = vessel(s, 0.08, 0.4, 0.65); b.cyl('#c04030:satin', 0, 0.46, 0, 0.085, 0.05); return { tint: t }; },
  gauge: b => { b.box(DARK, 0, 0.08, 0, 0.3, 0.16, 0.2); b.cyl(STEEL, 0, 0.2, 0, 0.03, 0.1); return { needle: gaugeFace(b, 0, 0.4, 0, 0.18) }; },
  beetle: b => { b.cyl(DARK, 0, 0.02, 0, 0.15, 0.04); b.cyl(STEEL, 0, 0.1, 0, 0.015, 0.15); const m = b.put(beetle(), 0, 0.3, 0, 0.9, 0.36); return { on: s => m.userData.thrust(s === 'on' ? 1 : 0), body: m }; },
  countout: b => counter(b, 1),
  countin: b => counter(b, -1),
  chip: b => { b.box('#1c5a3a:satin', 0, 0.03, 0, 0.5, 0.03, 0.4); b.box(DARK, 0, 0.07, 0, 0.2, 0.05, 0.2); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) b.box(BRASS, -0.08 + i * 0.032, 0.055, s * 0.12, 0.015, 0.01, 0.05); b.box(STEEL, 0.17, 0.08, 0.1, 0.08, 0.08, 0.1); },
  ship: b => { b.cyl(DARK, 0, 0.02, 0, 0.15, 0.04); b.cyl(STEEL, 0, 0.15, 0, 0.012, 0.25); const m = b.put(hailMary(), 0, 0.4, 0, 1.2, 0.016); return { on: s => m.userData.thrust(s === 'on' ? 1 : 0), body: m }; },
  star: b => { b.put(sun(0.18, '#ffb050', { k: 1.4, halo: 5 }), 0, 0.35, 0); },
  planet: b => { const p = b.put(planet(0.2, 'venus'), 0, 0.35, 0); return { tick: dt => { p.userData.spin.rotation.y += dt * 0.3; } }; },
  lamp: b => { b.cyl(DARK, 0, 0.03, 0, 0.12, 0.06); b.cyl(STEEL, 0, 0.15, 0, 0.02, 0.2); const t = b.ball(mat('#ffe0a0', 'gloss', { own: true, emit: 0.3 }), 0, 0.34, 0, 0.12); t.userData.ownMat = true; return { tint: t, warm: '#ffd890' }; },
  switch: b => { b.box('#50565e:panel', 0, 0.25, 0, 0.34, 0.5, 0.14); b.box(DARK, 0, 0.25, 0.075, 0.08, 0.3, 0.02); const s = b.sub(0, 0.25, 0.08); s.box(STEEL, 0, 0, 0.1, 0.04, 0.04, 0.2); s.ball('#d03020:gloss', 0, 0, 0.21, 0.05); s.g.rotation.x = 0.6; return { on: st => { s.g.rotation.x = st === 'on' ? -0.6 : 0.6; } }; },
  cable: b => { for (const s of [-1, 1]) b.cyl('#c08020:satin', s * 0.15, 0.22, 0, 0.22, 0.03, 0.22, 24, { r: [0, 0, PI / 2] }); b.cyl('#c8b080:cloth', 0, 0.22, 0, 0.15, 0.28, 0.15, 20, { r: [0, 0, PI / 2] }); for (let i = 0; i < 7; i++) b.ring('#a89868:cloth', -0.12 + i * 0.04, 0.22, 0, 0.15, 0.015, { r: [0, PI / 2] }); },
  engine: b => { b.box(DARK, 0, 0.05, 0, 0.4, 0.1, 0.3); b.lathe(STEEL, 0, 0.3, 0, [[0.08, 0], [0.1, 0.1], [0.2, 0.3], [0.19, 0.3], [0.09, 0.1]]).rotation.z = -PI / 2; b.cyl('#70767c:panel', -0.1, 0.3, 0, 0.12, 0.25, 0.12, 20, { r: [0, 0, PI / 2] }); const t = b.cyl(mat('#ff5020', 'satin', { own: true, emit: 0.2 }), 0.15, 0.3, 0, 0.1, 0.02, 0.1, 20, { r: [0, 0, PI / 2] }); t.userData.ownMat = true; return { tint: t, warm: '#ff6030' }; },
  orrery: b => { b.cyl(DARK, 0, 0.02, 0, 0.12, 0.04); const m = b.put(fit('starmap', 0.55), 0, 0.05, 0); return { tick: dt => { m.rotation.y += dt * 0.3; } }; },
  rotor: b => {
    // a clear three-sided prism turning about its axis, seen three-quarters on
    b.box(DARK, 0, 0.04, 0, 0.95, 0.08, 0.6);
    const rig = b.sub(0, 0, 0); rig.g.rotation.y = -0.3;
    for (const s of [-1, 1]) { rig.box('#70767c:metal', s * 0.36, 0.28, 0, 0.05, 0.44, 0.12); rig.cyl(STEEL, s * 0.32, 0.48, 0, 0.04, 0.12, 0.04, 12, { r: [0, 0, PI / 2] }); }
    const s = rig.sub(0, 0.48, 0), R = 0.3;
    const prism = s.add(geo('prism3', () => new THREE.CylinderGeometry(R, R, 0.5, 3).toNonIndexed()), 'glass', 0, 0, 0, { r: [0, 0, PI / 2] }); prism.geometry.computeVertexNormals();
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU, y = Math.sin(a) * R, z = Math.cos(a) * R; s.cyl(STEEL, 0, y, z, 0.012, 0.52, 0.012, 6, { r: [0, 0, PI / 2] }); for (const e of [-1, 1]) { const a2 = a + TAU / 3, y2 = Math.sin(a2) * R, z2 = Math.cos(a2) * R; s.tube(STEEL, [[e * 0.25, y, z], [e * 0.25, y2, z2]], 0.012); } }
    const fa = TAU / 6, face = s.box('#141414:satin', 0, Math.sin(fa) * R * 0.5, Math.cos(fa) * R * 0.5, 0.44, R * 1.5, 0.012, { r: [-fa] });
    s.g.rotation.x = -fa + 0.3;
    // emitter above, exhaust in front
    rig.box('#50565e:panel', 0, 0.95, 0.08, 0.4, 0.1, 0.2); rig.box('#50565e:panel', 0, 0.5, -0.4, 0.06, 0.9, 0.06); rig.box('#50565e:panel', 0, 0.97, -0.2, 0.06, 0.06, 0.45);
    const lamp = rig.box(mat('#ff4020', 'satin', { own: true, emit: 0.2 }), 0, 0.895, 0.08, 0.34, 0.015, 0.14); lamp.userData.ownMat = true;
    const g = b.put(halo(1.3, '#ff4020', 0), 0.1, 0.48, 0.3); let goal = s.g.rotation.x, n = 0, heat = 0;
    return { on: st => { face.visible = st === 'on'; if (st !== 'on') { n = 0; heat = 0; } },
      use: () => { n++; if (n === 2) goal += TAU / 3; if (n === 3) heat = 1; },
      tick: (dt, t) => { s.g.rotation.x += (goal - s.g.rotation.x) * Math.min(1, dt * 6); heat = Math.max(0, heat - dt * 0.5); g.material.uniforms.uA.value = heat * 1.6; lamp.material.emissiveIntensity = n === 1 ? 1.2 : 0.1 + heat * 5; } };
  },
  beads8: b => { beadRing(b, -0.13, 0.35, 8, 0.11, '#d06050:gloss'); beadRing(b, 0.13, 0.35, 8, 0.11, '#d06050:gloss'); b.box('#605040:metal', 0, 0.35, 0, 0.06, 0.012, 0.012); },
  beads7: b => { beadRing(b, 0, 0.38, 7, 0.1, '#5080d0:gloss'); for (const a of [-0.4, -1.57, -2.7]) { b.ball('#e8e8e8:gloss', Math.cos(a) * 0.22, 0.38 + Math.sin(a) * 0.22, 0, 0.028); b.box('#605040:metal', Math.cos(a) * 0.16, 0.38 + Math.sin(a) * 0.16, 0, 0.12, 0.008, 0.008, { r: [0, 0, a] }); } },
  beadsmany: b => { for (let i = 0; i < 29; i++) { const x = -0.36 + (i % 6) * 0.1, y = 0.15 + Math.floor(i / 6) * 0.1; b.ball('#5080d0:gloss', x, y, 0, 0.028); for (let j = 0; j < 3; j++) b.ball('#e8e8e8:gloss', x + Math.cos(j * 2.1 + 0.5) * 0.036, y + Math.sin(j * 2.1 + 0.5) * 0.036, 0, 0.013); } b.ball('#d06050:gloss', 0.32, 0.35, 0, 0.045); b.ball('#d06050:gloss', 0.41, 0.35, 0, 0.045); },
  plate: b => { b.box(DARK, 0, 0.03, 0, 0.4, 0.06, 0.15); b.box('#c0c6cc:metal', 0, 0.33, 0, 0.5, 0.55, 0.015); },
  board: b => { b.box(DARK, 0, 0.03, 0, 0.4, 0.06, 0.15); b.box('#a07a50:wood', 0, 0.33, 0, 0.5, 0.55, 0.04); },
  foam: b => { b.box(DARK, 0, 0.03, 0, 0.4, 0.06, 0.2); b.box('#3a3c44:rubber', 0, 0.33, 0, 0.5, 0.55, 0.12); for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) b.cyl('#44464e:rubber', -0.2 + i * 0.1, 0.13 + j * 0.1, 0.08, 0.05, 0.05, 0.005, 4, { r: [PI / 2, PI / 4] }); },
  frame: b => { b.box(STEEL, 0, 0.04, 0, 0.95, 0.08, 0.62); b.box('#6a7078:metal', 0, 0.082, 0, 0.86, 0.01, 0.54); const f = b.box('#0a0a0a:matte', 0, 0.09, 0, 0.86, 0.01, 0.54), g = b.box(mat('#c0d8e8', 'satin', { alpha: 0.25 }), 0, 0.15, 0, 0.9, 0.012, 0.58); const rim = b.sub(); for (const s of [-1, 1]) { rim.box(STEEL, 0, 0.12, s * 0.29, 0.93, 0.08, 0.03); rim.box(STEEL, s * 0.45, 0.12, 0, 0.03, 0.08, 0.6); } return { on: s => { f.visible = !!s; g.visible = rim.g.visible = s === 'on'; } }; },
  ball: b => { const m = b.put(xenoball(0.3), 0, 0.32, 0); return { tick: dt => { m.rotation.y += dt * 0.4; } }; },
  lines1: b => spectrum(b, [[-0.12, 0.05], [0.15, 0.06], [0.02, 0.02]]),
  lines2: b => spectrum(b, [[-0.2, 0.025], [0.06, 0.03]]),
  lines3: b => spectrum(b, [[0.2, 0.01], [-0.05, 0.008]]),
  tank: b => { const m = b.put(breeder('#3a6a80'), 0, 0, 0, 0, 0.75); return { tint: m.userData.fluid, body: m }; },
  box: b => { const m = b.put(fit('glovebox', 0.75), 0, 0, 0); b.box('glass', 0, 0.28, 0, 0.7, 0.42, 0.4); return { body: m }; },
  plastic: b => { b.cyl(DARK, 0, 0.03, 0, 0.26, 0.06, 0.26, 6); b.cyl('#0c0c0c:gloss', 0, 0.07, 0, 0.22, 0.02, 0.22, 6); b.cyl(mat('#d8e0e8', 'satin', { alpha: 0.55 }), 0, 0.12, 0, 0.25, 0.06, 0.25, 6); },
  fuel: b => { b.cyl(DARK, 0, 0.03, 0, 0.2, 0.06); b.cyl(WHITE, 0, 0.32, 0, 0.17, 0.52, 0.17, 24); b.ball(WHITE, 0, 0.58, 0, 0.17, { s: [1, 0.5, 1] }); for (const y of [0.14, 0.5]) b.ring(STEEL, 0, y, 0, 0.172, 0.012, { r: [PI / 2] }); const t = b.cyl(mat('#3a4a58', 'gloss', { own: true, emit: 0.2 }), 0, 0.32, 0, 0.175, 0.12, 0.175, 24); t.userData.ownMat = true; b.cyl(STEEL, 0, 0.68, 0, 0.04, 0.06); return { tint: t }; },
  gen: b => { b.put(fit('gen', 0.6, 0.3)); },
  flask: b => { b.lathe('glass', 0, 0, 0, [[0, 0], [0.17, 0], [0.18, 0.03], [0.05, 0.3], [0.05, 0.45], [0.06, 0.46]]); const t = b.lathe(mat('#3a6a80', 'gloss', { own: true, emit: 0.2 }), 0, 0.01, 0, [[0, 0], [0.16, 0], [0.1, 0.15], [0, 0.15]]); t.userData.ownMat = true; return { tint: t }; },
  dish: b => { b.cyl('glass', 0, 0.04, 0, 0.3, 0.08, 0.3, 32); const t = b.cyl(mat('#4a8a70', 'flesh', { own: true, emit: 0.2 }), 0, 0.03, 0, 0.28, 0.04, 0.28, 32); t.userData.ownMat = true; const r = rng(3); for (let i = 0; i < 14; i++) { const a = r() * 6, d = r() * 0.22; b.ball('#c8e0c0:flesh', Math.cos(a) * d, 0.055, Math.sin(a) * d, r.r(0.01, 0.03), { s: [1, 0.4, 1] }); } return { tint: t, base: '#4a8a70' }; },
  heater: b => { b.box('#70767c:panel', 0, 0.22, 0, 0.5, 0.44, 0.2); const t = b.box(mat('#ff6020', 'satin', { own: true, emit: 0.2 }), 0, 0.22, 0.1, 0.4, 0.3, 0.01); t.userData.ownMat = true; for (let i = 0; i < 6; i++) b.box(DARK, 0, 0.09 + i * 0.052, 0.11, 0.42, 0.015, 0.015); return { tint: t, warm: '#ff6020' }; },
  vent: b => { b.box('#70767c:panel', 0, 0.25, 0, 0.5, 0.5, 0.1); b.cyl(DARK, 0, 0.25, 0.05, 0.2, 0.01, 0.2, 24, { r: [PI / 2] }); const s = b.sub(0, 0.25, 0.065); for (let i = 0; i < 5; i++) s.box(STEEL, Math.cos(i * 1.256) * 0.1, Math.sin(i * 1.256) * 0.1, 0, 0.16, 0.07, 0.01, { r: [0.4, 0, i * 1.256] }); let sp = 0; return { on: st => { sp = st === 'on' ? 12 : 0; }, tick: dt => { s.g.rotation.z += dt * sp; } }; },
  farm: b => { b.box(DARK, 0, 0.03, 0, 0.64, 0.06, 0.44); for (let i = 0; i < 3; i++) b.put(model('minifarm'), -0.19 + i * 0.19, 0.15, 0, 0, 1.25); },
  disc: b => { b.cyl(DARK, 0, 0.03, 0, 0.26, 0.06, 0.26, 6); const t = b.cyl(mat('#0c0c0c', 'gloss', { own: true, emit: 0 }), 0, 0.07, 0, 0.22, 0.02, 0.22, 6); t.userData.ownMat = true; b.cyl(mat('#c8a878', 'gloss', { alpha: 0.4 }), 0, 0.12, 0, 0.25, 0.06, 0.25, 6); return { tint: t, base: '#0c0c0c' }; },
  screen: b => { b.box(DARK, 0, 0.35, 0, 0.8, 0.5, 0.05); b.box(STEEL, 0, 0.05, 0, 0.08, 0.1, 0.08); b.box(STEEL, 0, 0.01, 0, 0.35, 0.02, 0.2); b.put(display('radar', 0.74, 0.44), 0, 0.35, 0.03); },
  wrench: b => { b.put(fit('toolbox', 0.45, 0.4)); const w = b.put(sized('wrench', 0.35), 0.02, 0.36, 0.05, 0.4); w.rotation.z = PI / 2; },
  valve: b => { b.cyl(STEEL, 0, 0.2, 0, 0.07, 0.6, 0.07, 16, { r: [0, 0, PI / 2] }); b.box('#70767c:metal', 0, 0.2, 0, 0.18, 0.18, 0.18); b.put(model('valve'), 0, 0.2, 0.2, 0, 1.4); b.box(DARK, 0, 0.06, 0, 0.2, 0.12, 0.15); },
  cooler: b => { b.box('#50565e:panel', 0, 0.05, 0, 0.5, 0.1, 0.3); for (let i = 0; i < 9; i++) b.box('#b8c8d8:metal', -0.2 + i * 0.05, 0.28, 0, 0.015, 0.36, 0.26); b.cyl('#b06a40:metal', 0, 0.3, 0, 0.03, 0.5, 0.03, 10, { r: [0, 0, PI / 2] }); },
  filter: b => { b.cyl(STEEL, 0, 0.04, 0, 0.17, 0.08); b.cyl('#d8d0b8:cloth', 0, 0.27, 0, 0.14, 0.38, 0.14, 12); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; b.box('#c0b8a0:cloth', Math.cos(a) * 0.14, 0.27, Math.sin(a) * 0.14, 0.02, 0.38, 0.04, { r: [0, -a] }); } b.cyl(STEEL, 0, 0.5, 0, 0.17, 0.08); },
  // things found along a path
  bed: b => { b.put(fit('bunk', 0.9, 0.3)); },
  shroud: b => { b.put(fit('bunk', 0.9, 0.3)); b.put(fit('shroud', 0.65, 0.3), 0, 0.24, 0); },
  arms: b => { b.cyl(DARK, 0, 0.03, 0, 0.15, 0.06); const s = b.sub(0, 0.06, 0); s.put(model('arm_seg'), 0, 0, 0, 0, 0.6); s.g.rotation.z = 0.4; const t = s.sub(0, 0.45, 0); t.put(model('arm_seg'), 0, 0, 0, 0, 0.5); t.put(model('arm_hand'), 0, 0.38, 0, 0, 0.7); t.g.rotation.z = -1.6; },
  sick: b => { b.put(sun(0.16, '#c04030', { k: 1.1, halo: 5, glow: 0.8 }), 0, 0.32, 0); },
  book: b => { b.box('#8a2a24:cloth', 0, 0.04, 0, 0.3, 0.08, 0.4, { r: [0, 0.3] }); b.box('#e8e0c8:matte', 0.01, 0.04, 0, 0.29, 0.06, 0.38, { r: [0, 0.3] }); },
  pouch: b => { b.ball('#c0c4c8:metal', 0, 0.08, 0, 0.18, { s: [0.8, 0.3, 1.2] }); b.box('#c06020:satin', 0, 0.13, 0, 0.16, 0.01, 0.14); },
  suit: b => { b.box('#6f9fd6:cloth', 0, 0.07, 0, 0.4, 0.14, 0.32, { r: [0, 0.4] }); b.box('#27406a:cloth', 0, 0.145, 0, 0.4, 0.01, 0.05, { r: [0, 0.4] }); },
  scope: b => { b.put(fit('scope', 0.6, 0.6)); },
  printer: b => { b.put(fit('printer', 0.8, 0.3)); },
  bag: b => { b.put(fit('duffel', 0.7, 1.2)); },
  green: b => { b.put(planet(0.2, 'adrian'), 0, 0.4, 0); },
  sampler: b => { b.put(fit('sampler', 0.55)); },
  sludge: b => { b.cyl('#70767c:panel', 0, 0.15, 0, 0.36, 0.3, 0.36, 20); b.ring(STEEL, 0, 0.3, 0, 0.34, 0.03, { r: [PI / 2] }); const t = b.cyl(mat('#15100c', 'gloss', { own: true, emit: 0 }), 0, 0.305, 0, 0.3, 0.02); t.userData.ownMat = true; const g = b.sub(); for (let i = 0; i < 6; i++) g.ball('#2a2014:gloss', Math.cos(i * 2) * 0.15, 0.32, Math.sin(i * 2) * 0.15, 0.07, { s: [1, 0.5, 1] }); return { tint: t, base: '#15100c', on: s => { g.g.visible = s !== 'on'; } }; },
  mount: b => { b.cyl('#50565e:panel', 0, 0.04, 0, 0.35, 0.08, 0.35, 6); b.ring('!#ffb040:1.5', 0, 0.09, 0, 0.25, 0.015, { r: [PI / 2] }); for (let i = 0; i < 3; i++) b.box(STEEL, Math.cos(i * 2.09) * 0.3, 0.15, Math.sin(i * 2.09) * 0.3, 0.06, 0.2, 0.06); },
  gems: b => { ['#3a8a7a', '#a04a6a', '#c08a30', '#4a6aa0'].forEach((c, i) => b.rock(c + ':gloss', Math.cos(i * 1.7) * 0.15, 0.12 + (i === 3 ? 0.15 : 0), Math.sin(i * 1.7) * 0.15, 0.16, i, 0.9)); },
  bench: b => { b.box('#7a7068:rock', 0, 0.3, 0, 0.8, 0.1, 0.35); for (const s of [-1, 1]) b.box('#6a6058:rock', s * 0.28, 0.13, 0, 0.12, 0.26, 0.3); },
  // goals
  hatch: b => { const m = b.put(model('hatch'), 0, 0.05, 0, 0, 0.6); m.rotation.x = -PI / 2; },
  cyl: b => { const m = b.put(model('canister'), 0, 0.4, 0, 0, 1.8); return { tick: (dt, t) => { m.rotation.set(t, t * 0.7, 0); } }; },
  winch: b => { b.put(fit('winch', 0.8)); },
  ladder: b => { for (const s of [-1, 1]) b.cyl(STEEL, s * 0.2, 0.6, 0, 0.025, 1.2, 0.025, 8); for (let i = 0; i < 4; i++) b.cyl(STEEL, 0, 0.2 + i * 0.28, 0, 0.018, 0.4, 0.018, 8, { r: [0, 0, PI / 2] }); },
  dot: b => { b.ball('#050505:gloss', 0, 0.3, 0, 0.18); b.put(halo(1, '#ff3020', 1), 0, 0.3, 0); },
  door: b => { for (const s of [-1, 1]) b.box(XEN, s * 0.35, 0.5, 0, 0.15, 1, 0.2); b.box(XEN, 0, 1.05, 0, 0.9, 0.15, 0.25); b.box('!#c88848:0.7', 0, 0.5, 0, 0.55, 0.98, 0.03); },
  sun: b => { b.put(sun(0.22, '#ffe0a0', { k: 1.6, halo: 6, spots: 0 }), 0, 0.35, 0); },
  coin: b => { b.cyl('#c0c6cc:metal', 0, 0.4, 0, 0.2, 0.03, 0.2, 24, { r: [1.2, 0, 0.3] }); },
};
export const THING_LOOKS = Object.keys(THINGS);

/** A bench object. Returns a group with userData.set(state), .tick(dt,t), .use(). */
export function thing(look, o = {}) {
  const b = new B(), inner = b.sub();
  const h = (THINGS[look] || THINGS.box)(inner) || {};
  const g = b.g;
  let lamp = null;
  if (o.lamp !== false) { lamp = b.ring(glow('#5a6a80', 1.2), 0, 0.012, 0, o.r || 0.36, 0.009, { r: [PI / 2] }); lamp.userData.ownMat = true; }
  let goal = 1.8;
  g.userData = {
    inner: inner.g, h,
    set(s = '') {
      g.userData.state = s;
      const c = STATE[s] ?? STATE[''];
      if (lamp) lamp.material.color.set(c).multiplyScalar(s ? 1.6 : 0.9);
      if (h.tint) {
        const col = s === 'on' ? h.warm || '#40d0a0' : s === 'bad' ? '#c03020' : s === 'dim' ? '#c08a30' : s === 'dark' ? '#101010' : h.base || (h.warm ? '#403830' : '#3a4a58');
        h.tint.material.color.set(col); h.tint.material.emissive.set(col); h.tint.material.emissiveIntensity = s === 'on' ? (h.warm ? 2.5 : 0.8) : s === 'bad' ? 0.8 : s === 'dim' ? 0.4 : 0.1;
      }
      if (h.needle) goal = s === 'on' ? -1.2 : s === 'bad' ? -2.1 : s ? 0 : 1.8;
      h.on?.(s);
      g.userData.gone = s === 'gone';
    },
    use() { h.use?.(); g.userData.pop = 1; },
    tick(dt, t) {
      h.tick?.(dt, t);
      if (h.needle) h.needle.rotation.z += (goal - h.needle.rotation.z) * Math.min(1, dt * 5);
      const u = g.userData; u.pop = Math.max(0, (u.pop || 0) - dt * 3);
      u.k = (u.k ?? 1) + ((u.gone ? 0 : 1) - (u.k ?? 1)) * Math.min(1, dt * 5);
      inner.g.scale.setScalar(Math.max(0.001, u.k * (1 + Math.sin(u.pop * PI) * 0.15))); inner.g.visible = u.k > 0.02;
      if (u.gone) inner.g.position.y = (1 - u.k) * 0.5; else inner.g.position.y = 0;
    },
  };
  return g;
}

// ------------------------------------------------------------------ things seen in a search field, about 1 unit across, facing +z
function blobGeo(seed, amp = 0.15) {
  return geo('blob' + seed + amp, () => { const g = new THREE.SphereGeometry(0.4, 28, 18), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(y, x), f = 1 + amp * Math.sin(a * 3 + seed) + amp * 0.6 * Math.sin(a * 5 + seed * 2); P.setXYZ(i, x * f, y * f, z * 0.6); } g.computeVertexNormals(); return g; });
}
const SPEC = {
  mote: (b, r) => { b.rock('#6a5a50:rock', 0, 0, 0, r.r(0.1, 0.17), r.i(5), 1); },
  dot: b => { b.ball('#020202:matte', 0, 0, 0, 0.24); b.put(halo(1.1, '#ff2a10', 0.7, { core: 0 }), 0, 0, -0.3); },
  spot: (b, r) => { const at = [[0, 0, 0.42], [0.55, 0.12, 0.24], [-0.5, -0.15, 0.2], [0.3, -0.35, 0.14], [-0.25, 0.32, 0.12]]; for (const [x, y, s] of at) { b.add(blobGeo(r.i(4), 0.15), '#5a1c06:matte', x, y, 0, { s: [s * 3.4, s * 3.2, 0.1] }); b.add(blobGeo(r.i(4), 0.2), '#0c0402:matte', x, y, 0.05, { s: [s * 2.1, s * 2, 0.1] }); } },
  flare: b => { b.put(halo(1.6, '#fff0c0', 1.2, { core: 0.6 })); },
  bubble: b => { b.ball('glass', 0, 0, 0, 0.32); b.ring('!#a0d8e0:0.7', 0, 0, 0, 0.32, 0.012); b.ball('!#ffffff:1', -0.12, 0.13, 0.3, 0.04); },
  ember: b => { b.put(halo(1.3, '#ff5020', 1.8)); b.ball('!#ffb080:3', 0, 0, 0, 0.07); },
  noise: (b, r) => { const g = b.sub(); for (let i = 0; i < 6; i++) g.box('!#c04040:0.9', r.r(-0.25, 0.25), r.r(-0.25, 0.25), 0, r.r(0.04, 0.12), 0.04, 0.01); return t => { g.g.visible = Math.sin(t * 13 + r.p) + Math.sin(t * 7.1 + r.p * 3) > -0.3; }; },
  plating: (b, r) => { b.box(r.pick(['#b8bcc0:panel', '#a8a8a0:metal', '#c0a060:metal']), 0, 0, 0, r.r(0.6, 0.9), r.r(0.4, 0.7), 0.12); for (const x of [-1, 1]) for (const y of [-1, 1]) b.ball(DARK, x * 0.25, y * 0.15, 0.07, 0.025); },
  arc: b => { const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push([-2.5 + t * 5, Math.sin(t * PI) * 1.2 - 0.6, 0]); } b.tube('!#ff3020:2.5', pts, 0.05); b.put(stream(pts, 0.12, 0.45, '#ff3020', { a: 1.4 })); },
  cut: b => { const pts = []; for (let i = 0; i <= 6; i++) { const t = i / 10; pts.push([-2.5 + t * 5, Math.sin(t * PI) * 1.2 - 0.6, 0]); } b.tube('!#ff3020:2.5', pts, 0.05); b.put(stream(pts, 0.12, 0.3, '#ff3020', { a: 1.4 })); b.put(halo(3.5, '#ff3020', 0.5, { core: 0 }), 1.2, 0.5, -0.3); b.add(geo('cutsil', () => new THREE.OctahedronGeometry(0.7)), '#000000:matte', 1.2, 0.5, 0.2, { s: [1.3, 0.9, 0.3] }); },
  flash: b => { const h = b.put(halo(2.2, '#ff6040', 2, { rays: 1 })); return t => { h.material.uniforms.uA.value = 1.2 + Math.sin(t * 6) * 0.8; }; },
  flare2: b => { const h = b.put(halo(1.8, '#ff4020', 2, { rays: 0.8 })); b.box('!#ff5030:1.5', -0.5, 0, 0, 1, 0.04, 0.01); return t => { h.material.uniforms.uA.value = 1.8 + Math.sin(t * 9) * 0.3; }; },
  blink: (b, r) => { const h = b.put(halo(1.8, '#ffc8a0', 2, { rays: 1 })); return t => { const u = (t + r.p) % 1.4; h.material.uniforms.uA.value = 0.3 + 2.4 * Math.exp(-u * 4); }; },
  star: (b, r) => { b.put(halo(r.r(0.7, 1.2), r.pick(['#c0d0ff', '#fff0e0', '#ffd0b0']), 1.3, { rays: 0.4 })); },
  linked: b => { b.put(halo(1.6, '#ffc080', 1.8, { rays: 0.8 })); b.ball('!#ffe0b0:3', 0, 0, 0, 0.1); },
  hex0: b => { b.cyl('glass', 0, 0, 0, 0.5, 0.1, 0.5, 6, { r: [PI / 2] }); b.cyl('!#ffb070:1.1', 0, 0, -0.12, 0.44, 0.02, 0.44, 6, { r: [PI / 2] }); b.ring('!#ffe0b0:0.8', -0.12, 0.12, 0.06, 0.2, 0.012, {}, 1.2); },
  hex1: (b, r) => { b.cyl(r.pick(['#9a7440:metal', '#8a5a38:metal', '#a08a60:metal']), 0, 0, 0, 0.5, 0.14, 0.45, 6, { r: [PI / 2] }); b.cyl('#6a4a28:metal', 0, 0, 0.075, 0.3, 0.02, 0.28, 6, { r: [PI / 2] }); },
  hex2: (b, r) => { b.cyl(r.pick(['#6e6e72:rock', '#5a5650:stone', '#847c70:rock']), 0, 0, 0, 0.5, 0.18, 0.44, 6, { r: [PI / 2] }); },
  hex3: (b, r) => { b.cyl(r.pick(['#4a7a68:gloss', '#4a5a80:gloss', '#6a4a6a:gloss']), 0, 0, 0, 0.5, 0.12, 0.46, 6, { r: [PI / 2] }); b.cyl('#2a3a38:gloss', 0, 0, 0.065, 0.2, 0.02, 0.2, 6, { r: [PI / 2] }); },
  gap: b => { for (const s of [-1, 1]) b.box(XEN, 0, s * 0.45, 0, 0.5, 0.1, 0.3); for (let i = 0; i < 3; i++) b.box('!#80c0ff:2', 0, -0.22 + i * 0.22, 0.05, 0.9, 0.03, 0.02); const f = b.sub(); f.box('#141414:gloss', 0, 0, 0.05, 0.55, 0.95, 0.35); f.g.visible = false; b.g.userData.fill = f.g; },
  block: b => { b.box('#141414:gloss', 0, 0, 0, 0.55, 0.95, 0.35); b.box(XEN, -0.3, 0, 0, 0.12, 1.0, 0.4); for (const s of [-1, 1]) b.box(XEN, 0, s * 0.3, 0.18, 0.5, 0.05, 0.03); },
  rock: (b, r) => { b.put(planet(0.4, 'rock', undefined, { seed: r() * 10 })); },
  green: b => { b.put(planet(0.45, 'adrian')); },
  swimmer: (b, r) => { const c = r.pick(['#60c0a0', '#80b0e0', '#c0a0e0']); b.ball(mat(c, 'flesh', { emit: 0.18 }), 0, 0, 0, 0.3, { s: [1.4, 0.8, 0.7] }); b.ball('#2a4a50:flesh', 0.08, 0, 0.14, 0.1); const pts = []; for (let i = 0; i < 10; i++) pts.push([-0.4 - i * 0.08, Math.sin(i * 1.3) * 0.08, Math.cos(i * 1.3) * 0.08]); const tail = b.tube(mat(c, 'flesh', { emit: 0.18 }), pts, 0.022); return t => { tail.rotation.x = t * 12; b.g.rotation.z = r.p + Math.sin(t + r.p) * 0.5; }; },
  spiral: (b, r) => { const pts = []; for (let i = 0; i <= 30; i++) { const a = i * 0.7; pts.push([-0.5 + i / 30, Math.cos(a) * 0.14, Math.sin(a) * 0.14]); } const s = b.sub(); s.tube(mat('#e0a060', 'flesh', { emit: 0.18 }), pts, 0.05); return t => { s.g.rotation.x = t * 3; b.g.rotation.z = r.p + Math.sin(t * 0.5) * 0.4; }; },
  cluster: (b, r) => { for (let i = 0; i < 7; i++) { const a = i * 1.05, d = i ? 0.24 : 0; b.ball(mat('#a0c060', 'flesh', { emit: 0.15 }), Math.cos(a) * d, Math.sin(a) * d, r.r(-0.05, 0.05), 0.14); b.ball('#4a6a20:flesh', Math.cos(a) * d, Math.sin(a) * d, 0.12, 0.04); } return t => { b.g.rotation.z = t * 0.3 + r.p; }; },
  amoeba: (b, r) => { const m = b.add(blobGeo(r.i(4), 0.2), mat('#90b8d8', 'flesh', { alpha: 0.7, emit: 0.12 })); b.ball('#5a60b0:flesh', 0.05, 0.03, 0.08, 0.12); for (let i = 0; i < 4; i++) b.ball('#c0d8f0:flesh', Math.cos(i * 1.7) * 0.22, Math.sin(i * 1.7) * 0.2, 0.1, 0.035); return t => { const k = 1 + Math.sin(t * 2 + r.p) * 0.08; m.scale.set(k, 2 - k, 1); }; },
  feeding: (b, r) => { const m = b.add(blobGeo(2, 0.25), mat('#a0d0b8', 'flesh', { alpha: 0.7, emit: 0.15 })); m.scale.setScalar(1.4); b.ball('#5a60b0:flesh', -0.2, 0.1, 0.1, 0.13); const d = b.ball('#020202:gloss', 0.3, 0, 0.3, 0.16); b.put(halo(2, '#80ffc0', 0.4, { core: 0 }), 0, 0, -0.4); return t => { const u = (t * 0.4) % 1; d.position.x = 0.8 - u * 0.7; d.scale.setScalar(1 - u * 0.6); m.scale.set(1.4 + Math.sin(t * 2.5) * 0.1, 1.3, 1); }; },
  breach: b => { b.add(blobGeo(3, 0.3), '#0a0808:matte', 0, 0, 0, { s: [1.3, 1.1, 0.15] }); b.add(blobGeo(1, 0.3), '!#ff4010:2', 0, 0, 0.05, { s: [0.8, 0.7, 0.1] }); const h = b.put(halo(2.6, '#ff4020', 1.6), 0, 0, 0.3); for (let i = 0; i < 8; i++) b.box('#6a6a6a:metal', Math.cos(i * 0.8) * 0.48, Math.sin(i * 0.8) * 0.42, 0.1, 0.25, 0.14, 0.03, { r: [0.6, 0.5, i * 0.8] }); return t => { h.material.uniforms.uA.value = 1.3 + Math.sin(t * 11) * 0.4; }; },
  lever: b => { lever(b); },
  twitch: (b, r) => { const s = lever(b); return t => { const on = Math.sin(t * 2.2) > -0.2 ? 1 : 0.25; s.rotation.x = Math.sin(t * 19) * 0.3 * on; s.rotation.y = Math.sin(t * 23) * 0.12 * on; }; },
  hatchp: b => { b.box('#5a6068:panel', 0, 0, 0, 0.95, 0.95, 0.1); const d = b.sub(-0.42, 0, 0.07); d.box('#a8acb0:satin', 0.42, 0, 0, 0.84, 0.84, 0.05); d.box(DARK, 0.72, 0, 0.04, 0.05, 0.25, 0.04); for (let i = 0; i < 3; i++) d.box('#70767c:metal', 0.3, 0.2 - i * 0.07, 0.028, 0.3, 0.025, 0.01); d.box('#c08a20:satin', 0.3, -0.25, 0.028, 0.25, 0.06, 0.01); b.box('#101418', 0, 0, 0.052, 0.8, 0.8, 0.01); for (let i = 0; i < 4; i++) b.box('!#50e0a0:1.3', -0.2 + i * 0.13, 0, 0.06, 0.06, 0.4 - (i % 2) * 0.15, 0.01); b.g.userData.door = d.g; },
  clearslide: (b, r) => { b.box(DARK, 0, 0, 0, 1, 0.42, 0.06); b.box('!#b8d0e0:0.8', 0.08, 0, 0.035, 0.72, 0.3, 0.01); b.box('#e8e4d8:matte', -0.38, 0, 0.036, 0.16, 0.3, 0.01); b.cyl('glass', 0.1, 0, 0.05, 0.13, 0.01, 0.13, 16, { r: [PI / 2] }); b.ring('#6080a0:gloss', 0.1, 0, 0.05, 0.13, 0.008); },
};
function lever(b) { b.box('#50565e:panel', 0, 0, 0, 0.7, 0.9, 0.1); b.box('#101010', 0, 0, 0.055, 0.1, 0.6, 0.01); const s = b.sub(0, 0, 0.06); s.box(STEEL, 0, 0, 0.25, 0.06, 0.06, 0.5); s.ball('#d04030:gloss', 0, 0, 0.52, 0.11); return s.g; }
export const SPEC_LOOKS = Object.keys(SPEC);
export function specimen(look, seed = 1) {
  const b = new B(), r = rng(seed * 31 + hash(look)); r.p = r() * 6;
  const tick = (SPEC[look] || SPEC.dot)(b, r);
  b.g.userData.tick = tick || null; b.g.userData.look = look;
  return b.g;
}

