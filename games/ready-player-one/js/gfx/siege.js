// The hosts gathered before Castle Anorak: thousands of soldiers, a sky full of ships,
// and the fire they trade once the shield falls. Everything moves on the GPU.
import * as THREE from 'three';
import { Geo } from './geo.js';
import { lib, surface, mat } from './materials.js';
import { shared, FINITE_GLSL } from './atmos.js';
import { kitGeo, KIT } from './kit.js';
import { rng, fbm, clamp, smoothstep } from '../../core/util.js';

const PI = Math.PI, TAU = PI * 2;
export const FLEET = ['xwing', 'viper', 'gunship', 'tie', 'ufo', 'shuttle', 'vonnegut', 'dread'];

// ---------------------------------------------------------------- bodies
// Joints: 0 trunk, 1 and 2 legs, 3 weapon arm, 4 off arm, 5 cloth.
class Body extends Geo {
  constructor() { super(1); this.j = []; this.jt = [0, 0, 0, 0]; }
  /** joint, share of the soldier's own colour, glow, metal */
  set(j, tint, col, glow = 0, metal = 0) { this.jt = [j, tint, glow, metal]; this.col = col; return this; }
  vert(...a) { this.j.push(...this.jt); return super.vert(...a); }
  /** Tapered limb from a to b. */
  limb(a, b, r0, r1, seg = 5) { return this.tube([a, b], u => (u ? r1 : r0), seg); }
  /** Squashed ellipsoid-ish mass. */
  mass(x, y, z, rx, ry, rz, seg = 6, rows = 3) {
    const p = []; for (let i = 0; i <= rows; i++) { const a = -PI / 2 + i / rows * PI; p.push([Math.max(0.001, Math.cos(a)), Math.sin(a)]); }
    this.push(x, y, z, 0, 0, 0, [rx, ry, rz]); this.lathe(p, seg, 0, TAU, { smooth: true }); return this.pop();
  }
  /** Vertical tapered column, flattened front to back. */
  col_(x, y, z, r0, r1, h, flat = 0.65, seg = 6, cap = false) {
    this.push(x, y, z, 0, 0, 0, [1, 1, flat]); this.lathe(cap ? [[r0, 0, 0.8], [r1, h], [0.001, h * 1.04]] : [[r0, 0, 0.8], [r1, h]], seg); return this.pop();
  }
  sheet(a, b, c, d) { this.quad(a, b, c, d); return this.quad(b, a, d, c); }
  build() { const g = super.build(); g.setAttribute('aJ', new THREE.Float32BufferAttribute(this.j, 4)); g.deleteAttribute('uv'); return g; }
}
const SKIN = [0.45, 0.28, 0.2], STEEL = [0.42, 0.43, 0.46], DARK = [0.05, 0.045, 0.04], LEATHER = [0.14, 0.08, 0.045], W = [1, 1, 1], W2 = [0.55, 0.55, 0.55], GOLD = [0.8, 0.55, 0.18];

function legs(B, tint, col, metal = 0) { for (const s of [-1, 1]) { B.set(s < 0 ? 1 : 2, tint, col, 0, metal).limb([s * 0.12, 0.95, 0], [s * 0.16, 0.45, 0.03], 0.12, 0.09); B.limb([s * 0.16, 0.47, 0.03], [s * 0.17, 0.02, 0], 0.09, 0.075); B.set(s < 0 ? 1 : 2, 0, DARK).box(s * 0.17, 0, 0.05, 0.15, 0.14, 0.28); } }
function arms(B, tint, col, metal = 0, hand = SKIN) {
  B.set(3, tint, col, 0, metal).limb([-0.27, 1.42, 0], [-0.36, 1.15, 0.08], 0.095, 0.075); B.limb([-0.36, 1.15, 0.08], [-0.36, 1.12, 0.34], 0.075, 0.06); B.set(3, 0, hand).mass(-0.36, 1.12, 0.38, 0.07, 0.07, 0.07, 4, 2);
  B.set(4, tint, col, 0, metal).limb([0.27, 1.42, 0], [0.36, 1.15, 0.05], 0.095, 0.075); B.limb([0.36, 1.15, 0.05], [0.3, 1.1, 0.28], 0.075, 0.06); B.set(4, 0, hand).mass(0.3, 1.1, 0.32, 0.07, 0.07, 0.07, 4, 2);
}
function trunk(B, col = W, metal = 0.2, wide = 1.15) { B.set(0, 1, col, 0, metal).col_(0, 0.88, 0, 0.17 * wide, 0.19 * wide, 0.25); B.col_(0, 1.12, 0, 0.19 * wide, 0.26 * wide, 0.34, 0.62, 6, true); B.set(0, 0, LEATHER).col_(0, 0.95, 0, 0.19 * wide, 0.19 * wide, 0.08); }

const KINDS = {
  knight(B) {
    legs(B, 0.3, STEEL, 0.8); trunk(B, W, 0.6); arms(B, 0.4, STEEL, 0.8, STEEL);
    for (const s of [-1, 1]) B.set(0, 0.5, STEEL, 0, 0.8).mass(s * 0.28, 1.45, 0, 0.14, 0.1, 0.14);
    B.set(0, 0, STEEL, 0, 0.9).mass(0, 1.66, 0, 0.13, 0.16, 0.15); B.set(0, 0, DARK).box(0, 1.64, 0.13, 0.16, 0.03, 0.04); B.set(0, 1, W).box(0, 1.78, -0.02, 0.04, 0.14, 0.26);
    B.set(5, 1, W2).sheet([-0.24, 1.45, -0.17], [0.24, 1.45, -0.17], [0.36, 0.3, -0.36], [-0.36, 0.3, -0.36]);
    B.set(3, 0, STEEL, 0, 1).box(-0.36, 1.2, 0.38, 0.07, 0.95, 0.02); B.set(3, 0, GOLD, 0, 1).box(-0.36, 1.18, 0.38, 0.24, 0.04, 0.05);
    B.set(4, 1, W, 0, 0.4); B.push(0.36, 1.1, 0.4, 0.3, PI / 2); B.lathe([[0.3, 0], [0.22, 0.05], [0.001, 0.09]], 8); B.pop();
    B.set(4, 0, GOLD, 0, 1).mass(0.38, 1.1, 0.48, 0.07, 0.07, 0.05, 5, 2);
  },
  mage(B) {
    B.set(0, 1, W).col_(0, 0.02, 0, 0.36, 0.18, 1.05, 0.85, 7); B.col_(0, 1.05, 0, 0.18, 0.24, 0.42, 0.65, 6, true);
    B.set(0, 0, GOLD, 0, 0.8).col_(0, 1.0, 0, 0.2, 0.2, 0.07, 0.85, 7);
    arms(B, 1, W);
    B.set(0, 0, SKIN).mass(0, 1.63, 0.02, 0.11, 0.14, 0.12); B.set(0, 1, W2).mass(0, 1.68, -0.03, 0.15, 0.17, 0.16); B.col_(0, 1.75, -0.03, 0.13, 0.001, 0.4, 1, 6);
    B.set(5, 1, W2).sheet([-0.3, 1.45, -0.14], [0.3, 1.45, -0.14], [0.42, 0.15, -0.4], [-0.42, 0.15, -0.4]);
    B.set(3, 0, LEATHER).limb([-0.36, 0.1, 0.38], [-0.36, 2.05, 0.38], 0.025, 0.03, 4); B.set(3, 1, [1.6, 1.6, 1.6], 1).mass(-0.36, 2.15, 0.38, 0.11, 0.13, 0.11, 6, 3);
  },
  trooper(B) {
    legs(B, 0.8, W, 0.3); trunk(B, W, 0.4, 1.25); arms(B, 0.8, W, 0.3, DARK);
    for (const s of [-1, 1]) B.set(0, 0.6, [0.8, 0.8, 0.8], 0, 0.4).box(s * 0.3, 1.38, 0, 0.2, 0.14, 0.26);
    B.set(0, 0.7, W, 0, 0.4).mass(0, 1.66, 0, 0.15, 0.16, 0.17); B.set(0, 0, [1, 0.25, 0.1], 0.8).box(0, 1.64, 0.15, 0.2, 0.05, 0.05);
    B.set(0, 0, DARK, 0, 0.5).box(0, 1.05, -0.22, 0.34, 0.42, 0.16);
    B.set(3, 0, [0.08, 0.08, 0.09], 0, 0.7).box(-0.3, 1.1, 0.55, 0.08, 0.13, 0.8); B.set(3, 0, [1, 0.3, 0.15], 0.8).box(-0.3, 1.14, 0.97, 0.05, 0.05, 0.06);
  },
  brute(B) {
    legs(B, 0, LEATHER); B.set(0, 1, W).col_(0, 0.9, 0, 0.24, 0.36, 0.6, 0.7, 6, true); B.set(0, 0, LEATHER).col_(0, 0.7, 0, 0.3, 0.25, 0.3, 0.75);
    arms(B, 1, W, 0, LEATHER);
    B.set(0, 0, STEEL, 0, 0.8).mass(0.32, 1.5, 0, 0.2, 0.14, 0.2); B.set(0, 1, W).mass(0, 1.66, 0.06, 0.15, 0.16, 0.16);
    for (const s of [-1, 1]) B.set(0, 0, [0.7, 0.65, 0.55]).limb([s * 0.12, 1.74, 0.05], [s * 0.3, 2.0, 0.1], 0.05, 0.005, 4);
    B.set(3, 0, LEATHER).limb([-0.36, 0.8, 0.38], [-0.36, 2.0, 0.38], 0.035, 0.035, 4); B.set(3, 0, STEEL, 0, 0.9).box(-0.36, 1.65, 0.52, 0.04, 0.4, 0.3);
  },
  bearer(B) {
    legs(B, 0, DARK); trunk(B); arms(B, 1, W2); B.set(0, 0, SKIN).mass(0, 1.64, 0, 0.12, 0.15, 0.13); B.set(0, 0, STEEL, 0, 0.8).mass(0, 1.72, 0, 0.14, 0.1, 0.15);
    B.set(0, 0, LEATHER).limb([-0.36, 0, 0.38], [-0.36, 4.6, 0.38], 0.035, 0.03, 4); B.set(0, 0, GOLD, 0, 1).mass(-0.36, 4.65, 0.38, 0.08, 0.12, 0.08, 4, 2);
    B.set(6, 1, W); for (let i = 0; i < 4; i++) { const a = -0.36 + i * 0.35, b = a + 0.35; B.sheet([a, 3.5, 0.38], [b, 3.5, 0.38], [b, 4.5, 0.38], [a, 4.5, 0.38]); }
  },
  lancer(B) {
    legs(B, 0, DARK); trunk(B, W, 0.3); arms(B, 0.6, W);
    B.set(0, 0, SKIN).mass(0, 1.64, 0, 0.12, 0.15, 0.13); B.set(0, 1, W2, 0, 0.5).col_(0, 1.68, 0, 0.16, 0.02, 0.25, 1, 6);
    B.set(3, 0, LEATHER).limb([-0.36, 0.2, 0.38], [-0.36, 2.5, 0.38], 0.025, 0.025, 4); B.set(3, 1, [1.8, 1.8, 1.8], 0.9).col_(-0.36, 2.5, 0.38, 0.06, 0.001, 0.5, 0.4, 4);
    B.set(5, 1, W2).sheet([-0.2, 1.45, -0.16], [0.2, 1.45, -0.16], [0.25, 0.6, -0.4], [-0.25, 0.6, -0.4]);
  },
};
const bodies = {};
const body = k => bodies[k] ||= (() => { const B = new Body(); KINDS[k](B); return B.build(); })();

const HOST_VS = `
attribute vec4 aJ; attribute vec4 iP; attribute vec4 iQ; attribute vec3 iC;
uniform float uTime, uWar; uniform vec3 uHero; varying vec3 vJ;
vec3 rotX(vec3 p, vec3 o, float a) { p -= o; float c = cos(a), s = sin(a); return o + vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }
vec3 rotZ(vec3 p, vec3 o, float a) { p -= o; float c = cos(a), s = sin(a); return o + vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); }`;
// iP: place and heading. iQ: size, phase, eagerness, drill (1 = Sixer discipline, 2 = airborne).
const HOST_MOVE = `
float ph = iQ.y * 6.283, eager = iQ.z, drill = step(0.5, iQ.w) * step(iQ.w, 1.5), air = step(1.5, iQ.w);
float live = mix(1.0, 0.25, drill * (1.0 - uWar));
float beat = uTime * mix(5.0, 7.5, uWar) * (0.8 + 0.4 * fract(iQ.y * 7.0)) + ph;
float cheer = max(0.0, sin(uTime * 1.3 + iP.x * 0.03 + iP.z * 0.02 + ph * 0.3));
float hop = abs(sin(beat)) * mix(0.16 * cheer * eager, 0.07, uWar) * live;
float swing = sin(beat) * mix(0.25 + 0.5 * cheer * eager, 0.9, uWar) * live;
float stride = sin(beat) * mix(0.08, 0.55, uWar);
vec3 hp = position; vec3 hn = normal; float j = aJ.x;
if (j > 0.5 && j < 2.5) { float a = (j < 1.5 ? stride : -stride) + air * 0.25; hp = rotX(hp, vec3(0.0, 0.95, 0.0), a); hn = rotX(hn, vec3(0.0), a); }
else if (j > 2.5 && j < 3.5) { float a = -mix(0.5 * eager * cheer * live + 0.3, 0.1, max(drill, step(0.5, fract(iQ.y * 3.0)) * (1.0 - uWar))) - swing * 0.7 - uWar * 0.3; hp = rotX(hp, vec3(-0.27, 1.42, 0.0), a); hn = rotX(hn, vec3(0.0), a); }
else if (j > 3.5 && j < 4.5) { float a = swing * 0.35 - (1.0 - uWar) * cheer * step(0.6, eager) * 1.6 * live; hp = rotX(hp, vec3(0.27, 1.42, 0.0), a); hn = rotX(hn, vec3(0.0), a); }
else if (j > 4.5 && j < 5.5) { float k = clamp(1.45 - hp.y, 0.0, 1.5); hp.z -= k * (0.12 + 0.1 * sin(uTime * 4.0 + ph + hp.y * 3.0) + uWar * 0.2); hp.x += k * 0.06 * sin(uTime * 3.0 + ph); }
else if (j > 5.5) { float k = hp.x + 0.36; hp.z += sin(k * 4.0 - uTime * 7.0 + ph) * 0.16 * k; }
// lean into the charge
float lean = mix(0.03 * sin(beat * 0.5), 0.16 + 0.1 * sin(beat), uWar) + air * 0.5;
if (j < 0.5 || j > 2.5) hp = rotX(hp, vec3(0.0, 0.9, 0.0), lean);
hp.y += hop;
vec3 at = iP.xyz; float yaw = iP.w;
vec2 fwd = vec2(sin(yaw), cos(yaw));
// surge back and forth; in battle each soldier runs a short charge and wheels about
float run = sin(uTime * (0.5 + 0.4 * fract(iQ.y * 5.0)) + ph);
at.xz += fwd * mix(run * 0.5 * live, run * 5.0 * (0.4 + eager), uWar);
at.y += air * sin(uTime * 0.8 + ph) * 3.0;
if (air > 0.5) { float o = uTime * 0.12 * (0.6 + eager) + ph; at.xz += vec2(cos(o), sin(o)) * 25.0; yaw = atan(-sin(o), cos(o)); }
// make way for giants
vec2 away = at.xz - uHero.xz; float gap = length(away); float room = 16.0;
at.xz += away / max(gap, 0.01) * max(0.0, room - gap) * (1.0 - air) * step(abs(uHero.y - at.y), 30.0);
float cy = cos(yaw), sy = sin(yaw);
mat3 turnM = mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy);
float near = smoothstep(4.0, 14.0, distance(cameraPosition, at));
vec3 hostP = at + turnM * hp * iQ.x * near;`;

function hostMat(U) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  surface(m, 'host', sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + HOST_VS)
      .replace('#include <beginnormal_vertex>', HOST_MOVE + '\nvec3 objectNormal = turnM * hn;')
      .replace('#include <begin_vertex>', 'vec3 transformed = hostP; vJ = vec3(aJ.z * (0.75 + 0.25 * sin(uTime * 6.0 + ph)), aJ.w, 0.55 + 0.45 * smoothstep(0.0, 1.4, position.y));')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = color.rgb * mix(vec3(1.0), iC, aJ.y);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vJ;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.75, 0.35, vJ.y);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vJ.y * 0.8;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * vJ.x * 3.0;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vJ.z; reflectedLight.directDiffuse *= mix(1.0, vJ.z, 0.6);');
  });
  return m;
}

function host(kind, list, m) {
  const src = body(kind), g = new THREE.InstancedBufferGeometry();
  for (const k in src.attributes) g.setAttribute(k, src.attributes[k]);
  g.setIndex(src.index);
  const n = list.length, P = new Float32Array(n * 4), Q = new Float32Array(n * 4), C = new Float32Array(n * 3);
  list.forEach((s, i) => { P.set([s.x, s.y, s.z, s.a], i * 4); Q.set([s.s, s.ph, s.e, s.d], i * 4); C.set(s.c, i * 3); });
  g.setAttribute('iP', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('iQ', new THREE.InstancedBufferAttribute(Q, 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(C, 3));
  g.instanceCount = n;
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.userData.shared = true; return o;
}

// ---------------------------------------------------------------- the field
const CLANS = [[0.42, 0.06, 0.05], [0.07, 0.15, 0.42], [0.1, 0.26, 0.1], [0.55, 0.36, 0.1], [0.25, 0.1, 0.36], [0.5, 0.5, 0.52], [0.06, 0.28, 0.3], [0.5, 0.2, 0.06], [0.14, 0.13, 0.13], [0.3, 0.2, 0.12]];
const SIXER = [0.05, 0.09, 0.24];

// ---------------------------------------------------------------- the far ranks, drawn as cards
let cards = null;
function cardAtlas() {
  if (cards) return cards;
  const w = 64, h = 128, n = 8, cv = document.createElement('canvas'); cv.width = w * n; cv.height = h;
  const g = cv.getContext('2d', { willReadFrequently: true });
  // red: shade, green: share of the clan colour, blue: glow
  const ink = (s, t = 0, e = 0) => `rgb(${s * 255 | 0},${t * 255 | 0},${e * 255 | 0})`;
  const poly = (c, ...p) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.fill(); };
  const disc = (c, x, y, rx, ry = rx) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); };
  const bar = (c, x0, y0, x1, y1, lw) => { g.strokeStyle = c; g.lineWidth = lw; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  const man = (o = {}) => {
    const b = o.b || 1;
    if (o.cape) poly(ink(0.5, 1), 22, 52, 42, 52, 50, 112, 14, 112);
    if (o.robe) poly(ink(0.8, 1), 24, 70, 40, 70, 47, 126, 17, 126);
    else { bar(ink(0.35, 0.4), 28, 84, 25, 123, 8 * b); bar(ink(0.3, 0.4), 36, 84, 39, 123, 8 * b); }
    poly(ink(0.9, 1), 32 - 12 * b, 52, 32 + 12 * b, 52, 32 + 8 * b, 88, 32 - 8 * b, 88);
    poly(ink(0.55, 1), 34, 52, 32 + 12 * b, 52, 32 + 8 * b, 88, 34, 88);
    poly(ink(0.25), 24, 78, 40, 78, 40, 82, 24, 82);
    bar(ink(0.75, 1), 32 - 12 * b, 56, 32 - 17 * b, o.up ? 40 : 80, 6 * b); bar(ink(0.5, 1), 32 + 12 * b, 56, 32 + 16 * b, 80, 6 * b);
    disc(ink(0.6, 0.1), 32, 44, 6.5 * b, 8 * b);
  };
  const draw = [
    () => { man({ cape: 1 }); disc(ink(0.8), 32, 41, 7.5, 7); bar(ink(0.9, 1), 32, 30, 32, 36, 4); bar(ink(1), 14, 84, 12, 40, 3.5); disc(ink(0.7, 1), 48, 74, 10, 13); disc(ink(0.9), 48, 74, 3); },
    () => { man({ robe: 1, up: 1 }); poly(ink(0.7, 1), 23, 42, 41, 42, 33, 20); bar(ink(0.3), 14, 126, 14, 30, 3); disc(ink(1, 1, 1), 14, 26, 6); },
    () => { man({ b: 1.15 }); disc(ink(0.7, 0.8), 32, 43, 8, 8.5); bar(ink(1, 0, 1), 28, 44, 36, 44, 3); bar(ink(0.3), 12, 76, 50, 62, 6); },
    () => { man({ b: 1.4 }); bar(ink(0.9), 25, 38, 16, 26, 4); bar(ink(0.9), 39, 38, 48, 26, 4); bar(ink(0.3), 10, 100, 10, 40, 4); poly(ink(0.9), 10, 40, 0, 34, 0, 60, 10, 54); },
    () => { man({ cape: 1 }); bar(ink(0.4), 14, 126, 14, 14, 3); poly(ink(1, 1, 0.9), 10, 18, 18, 18, 14, 0); },
    () => { man({ up: 1 }); bar(ink(1, 0.6, 1), 14, 42, 8, 6, 4); disc(ink(0.4), 32, 40, 7, 5); },
    () => { man(); bar(ink(0.3), 14, 126, 14, 4, 3); poly(ink(0.9, 1), 14, 6, 56, 10, 50, 22, 56, 34, 14, 36); },
    () => { man({ up: 1, cape: 1 }); poly(ink(0.6, 1), 20, 56, 0, 30, 6, 80); poly(ink(0.5, 1), 44, 56, 64, 30, 58, 80); },
  ];
  draw.forEach((d, i) => { g.save(); g.translate(i * w, 0); g.beginPath(); g.rect(1, 0, w - 2, h); g.clip(); d(); g.restore(); });
  const src = g.getImageData(0, 0, w * n, h).data, out = new Uint8Array(src.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w * n; x++) { const i = (y * w * n + x) * 4, o = ((h - 1 - y) * w * n + x) * 4; if (src[i + 3] < 8) { out[o] = 150; out[o + 1] = 200; } else out.set(src.subarray(i, i + 4), o); }
  cards = new THREE.DataTexture(out, w * n, h); cards.generateMipmaps = true; cards.minFilter = THREE.LinearMipmapLinearFilter; cards.magFilter = THREE.LinearFilter; cards.needsUpdate = true;
  return cards;
}

function cardMat(U) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.7 });
  surface(m, 'cards', sh => {
    Object.assign(sh.uniforms, U, { tCards: { value: cardAtlas() } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 iP; attribute vec4 iQ; attribute vec3 iC; uniform float uTime, uWar; uniform vec3 uHero; varying vec2 vCard; varying vec3 vTint;`)
      .replace('#include <beginnormal_vertex>', `
float ph = iQ.y * 6.283, drill = step(9.5, iQ.w), cell = floor(iQ.w + 0.5) - drill * 10.0;
float live = mix(1.0, 0.2, drill * (1.0 - uWar)), eager = iQ.z;
float beat = uTime * mix(5.0, 7.5, uWar) * (0.8 + 0.4 * fract(iQ.y * 7.0)) + ph;
float cheer = max(0.0, sin(uTime * 1.3 + iP.x * 0.03 + iP.z * 0.02 + ph * 0.3));
vec3 at = iP.xyz; vec2 fwd = vec2(sin(iP.w), cos(iP.w));
float run = sin(uTime * (0.5 + 0.4 * fract(iQ.y * 5.0)) + ph);
at.xz += fwd * mix(run * 0.5 * live, run * 5.0 * (0.4 + eager), uWar);
vec2 away = at.xz - uHero.xz; float gap = length(away);
at.xz += away / max(gap, 0.01) * max(0.0, 16.0 - gap) * step(abs(uHero.y - at.y), 30.0);
vec3 toEye = cameraPosition - at; float dist = length(toEye);
vec3 side = normalize(vec3(toEye.z, 0.0, -toEye.x) + 1e-5);
float sz = iQ.x * smoothstep(12.0, 40.0, dist);
float hop = abs(sin(beat)) * mix(0.16 * cheer * eager, 0.1, uWar) * live;
float sway = sin(beat) * mix(0.04, 0.16, uWar) * live * position.y;
vec3 cardP = at + (side * (position.x * 0.68 + sway) + vec3(0.0, position.y * 3.0 + hop, 0.0)) * sz;
vec3 objectNormal = normalize(normalize(vec3(toEye.x, 0.0, toEye.z) + 1e-5) + side * position.x * 0.9 + vec3(0.0, 0.35, 0.0));
vCard = vec2((cell + 0.5 + position.x * (fract(iQ.y * 13.0) > 0.5 ? 0.48 : -0.48)) / 8.0, position.y); vTint = iC;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = cardP;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tCards; varying vec2 vCard; varying vec3 vTint;')
      .replace('#include <map_fragment>', `vec4 cd = texture2D(tCards, vCard); float lod = max(0.0, log2(max(length(fwidth(vCard * vec2(512.0, 128.0))), 1.0)));
if (cd.a * (1.0 + lod * 0.35) < 0.45) discard;
diffuseColor.rgb = mix(vec3(0.3, 0.27, 0.25), vTint * 0.85, cd.g) * cd.r * (0.4 + 0.6 * vCard.y);`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = mix(vec3(1.0, 0.3, 0.15), vTint * 2.5, cd.g) * cd.b * 3.0;');
  });
  return m;
}

function cardHost(list, m) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const n = list.length, P = new Float32Array(n * 4), Q = new Float32Array(n * 4), C = new Float32Array(n * 3);
  list.forEach((s, i) => { P.set([s.x, s.y, s.z, s.a], i * 4); Q.set([s.s, s.ph, s.e, s.cell + (s.d ? 10 : 0)], i * 4); C.set(s.c, i * 3); });
  g.setAttribute('iP', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('iQ', new THREE.InstancedBufferAttribute(Q, 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(C, 3));
  g.instanceCount = n;
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.userData.shared = true; return o;
}

/** How far outside the giants' clearing a point lies (negative inside). */
const clearing = (x, z, rx, rz) => Math.min((Math.hypot(x / rx, (z - 110) / rz) - 1) * rx, z > 100 ? Math.abs(x) - 20 : 1e3, Math.hypot(x + 60, z - 320) - 14);

export class Siege {
  /** f: castle centre; f.r shield radius. ground(x, z) gives the height of the land. */
  constructor(f, q, ground) {
    this.f = f; this.g = new THREE.Group(); this.muster = new THREE.Group(); this.battle = new THREE.Group(); this.g.add(this.muster, this.battle);
    this.U = { uTime: shared.uTime, uWar: { value: 0 }, uHero: { value: new THREE.Vector3(0, -1e3, 0) }, uFlash: { value: 1 } };
    this.m = hostMat(this.U); this.cm = cardMat(this.U); this.own = [];
    const R = rng(2112), k = clamp(q.crowd, 0.25, 1.2), cx = f.x, cz = f.z;
    const fill = (grp, lists, far) => { for (const kind in lists) grp.add(host(kind, lists[kind], this.m)); if (far.length) grp.add(cardHost(far, this.cm)); };
    const one = (x, z, a, o = {}) => ({ x, y: o.y ?? ground(x, z) - 0.1, z, a, s: o.s || R.range(1.6, 2.2), ph: R(), e: o.e ?? R(), d: o.d || 0, c: o.c || SIXER, cell: o.cell ?? 2 });
    const face = (x, z) => Math.atan2(cx - x, cz - z);
    const clans = Array.from({ length: 90 }, () => { const a = R() * TAU, d = R.range(150, 560); return { x: cx + Math.sin(a) * d, z: cz + Math.cos(a) * d, c: R.pick(CLANS) }; });
    const hue = (x, z) => { let b = clans[0], bd = 1e9; for (const o of clans) { const d = (o.x - x) ** 2 + (o.z - z) ** 2; if (d < bd) { bd = d; b = o; } } const c = R() < 0.65 ? b.c : R.pick(CLANS), v = R.range(0.6, 1.25); return [c[0] * v, c[1] * v, c[2] * v]; };
    const KIND = ['knight', 'mage', 'trooper', 'brute', 'lancer', 'knight', 'bearer', 'lancer'];
    const pickKind = () => { const r = R(); return r < 0.03 ? 6 : r < 0.08 ? 7 : [0, 0, 1, 2, 3, 4, 5][R.int(7)]; };
    // Fill a field on a jittered grid; those nearest the road get real bodies.
    const muster = (grp, gap, detail, test) => {
      const pts = [], st = gap / Math.sqrt(Math.max(0.5, k));
      for (let x = -520; x < 520; x += st) for (let z = -560; z < 460; z += st) {
        const px = x + R() * st, pz = z + R() * st, o = test(px, pz); if (o) pts.push([o.x ?? px, o.z ?? pz, o, Math.hypot(px * 1.2, (pz - 190) * 0.8) + R() * 70]);
      }
      pts.sort((p, q2) => p[3] - q2[3]);
      const lists = {}, far = [];
      pts.forEach(([x, z, o], i) => {
        const id = o.d ? 2 : pickKind(), big = R() < 0.006;
        const s = one(x, z, o.a, { ...o, cell: id, c: o.c || hue(x, z), s: o.s || (big ? R.range(3.5, 5) : undefined) });
        if (i < detail) (lists[big ? 'brute' : KIND[id]] ||= []).push(s); else far.push(s);
      });
      fill(grp, lists, far);
    };
    const edge = (x, z) => fbm(x / 30, z / 30, 3, 2) * 16;

    // before noon: Sixers drilled inside the shield, everyone else packed around it
    muster(this.muster, 4.6, Math.round(1100 * k), (x, z) => {
      const d = Math.hypot(x - cx, z - cz), a = Math.atan2(x - cx, z - cz);
      if (d < f.r) {
        if (d < 80 || d > f.r - 8 || (Math.abs(x) < 24 && z > cz)) return null;
        const row = Math.round(d / 6) * 6, n = Math.floor(row * TAU / 4.5), i = Math.round(a / TAU * n);
        if (((i % 12) + 12) % 12 > 9 || R() < 0.3) return null;
        const b = i / n * TAU; return { x: cx + Math.sin(b) * row, z: cz + Math.cos(b) * row, a: b, d: 1, s: 1.9, e: 0.3, c: SIXER };
      }
      if (d < f.r + 12 || d > 560 || clearing(x, z, 92, 88) < edge(x, z)) return null;
      const keep = 1 - smoothstep(300, 560, d) * 0.75 - (z < cz - 60 ? 0.5 : 0);
      if (R() > keep || fbm(x / 45, z / 45, 8, 2) < -0.2) return null;
      return { a: face(x, z) + R.range(-0.4, 0.4) };
    });

    // after noon: the hosts meet along a ragged front on both flanks
    const front = this.front = a => 195 + fbm(Math.sin(a) * 3, Math.cos(a) * 3, 5, 2) * 80;
    muster(this.battle, 5.2, Math.round(1000 * k), (x, z) => {
      const d = Math.hypot(x - cx, z - cz), a = Math.atan2(x - cx, z - cz), off = d - front(a);
      if (d < 85 || Math.abs(off) > 170 || clearing(x, z, 88, 90) < edge(x, z)) return null;
      if (R() > 1 - smoothstep(60, 170, Math.abs(off)) * 0.85 - (z < cz - 60 ? 0.5 : 0)) return null;
      return off + R.range(-25, 25) < 0 ? { a: a + R.range(-0.5, 0.5), d: 1, s: R() < 0.008 ? 4 : 1.9, c: [0.06, 0.11, 0.3] } : { a: a + PI + R.range(-0.5, 0.5) };
    });

    // fliers
    const air = {};
    for (let i = 0; i < 160 * k; i++) {
      const a = R.range(-2.4, 2.4), d = R.range(180, 480), x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d, y = R.range(40, 170);
      if (Math.abs(x) < 130 && z > -20 && y < 110) continue;
      (air[KIND[i % 2 ? 1 : 5]] ||= []).push(one(x, z, 0, { y, d: 2, c: R.pick(CLANS), s: R.range(1.8, 2.6) }));
    }
    fill(this.g, air, []);
    this.fleet(R, k);
    this.fire(R, k);
    this.setWar(false);
  }

  fleet(R, k) {
    const f = this.f, mix = [['xwing', 26, 1.3], ['viper', 40, 1.5], ['gunship', 22, 1.2], ['tie', 30, 1.6], ['ufo', 12, 1.6], ['shuttle', 24, 1.4], ['vonnegut', 6, 1.3], ['dread', 3, 1.5]];
    this.ships = [];
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), c = new THREE.Color();
    for (const [name, n, s] of mix) {
      if (!KIT[name]) continue;
      const count = Math.max(1, Math.round(n * Math.max(0.4, k))), im = new THREE.InstancedMesh(kitGeo(name), mat('prop'), count), list = [];
      let lead;
      for (let i = 0; i < count; i++) {
        const big = name === 'dread';
        if (big || i % 4 === 0) { const r = big ? R.range(520, 700) : R.range(230, 750); lead = { r, y: big ? R.range(330, 420) : R.range(130, 380), a: big ? i * 2.1 + 2.4 : R() * TAU, w: (big ? 0.012 : R.range(40, 80) / r) * (R() < 0.5 ? -1 : 1), ox: R.range(-150, 150), oz: R.range(-100, 200) }; }
        const w = i % 4;
        list.push({ ...lead, r: lead.r + (w ? (w % 2 ? 1 : -1) * 22 * Math.ceil(w / 2) : 0), y: lead.y + w * 5, a: lead.a - Math.sign(lead.w) * (big ? 0 : w * 18 / lead.r), ph: R() * 6 });
        im.setColorAt(i, c.setScalar(R.range(0.7, 1.2)));
      }
      im.frustumCulled = false; im.userData.shared = true; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.g.add(im);
      this.ships.push({ im, list, s });
    }
    this.fly = t => {
      for (const { im, list, s } of this.ships) {
        list.forEach((o, i) => {
          const a = o.a + t * o.w, dir = Math.sign(o.w);
          P.set(f.x + o.ox + Math.sin(a) * o.r, o.y + Math.sin(t * 0.4 + o.ph) * 6, f.z + o.oz + Math.cos(a) * o.r);
          im.setMatrixAt(i, M.compose(P, Q.setFromEuler(E.set(0, a + dir * PI / 2, Math.abs(o.w) < 0.02 ? 0 : dir * 0.35, 'YXZ')), S.setScalar(s)));
        });
        im.instanceMatrix.needsUpdate = true;
      }
    };
  }

  /** Tracers, spell bolts and bursts along the front, and the odd flier zapped by the shield. */
  fire(R, k) {
    const f = this.f, quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
    const make = (rows, vs, fs, grp) => {
      const g = quad(), n = rows.length;
      ['iA', 'iB', 'iC'].forEach((nm, i) => g.setAttribute(nm, new THREE.InstancedBufferAttribute(new Float32Array(rows.flatMap(r => r.slice(i * 4, i * 4 + 4))), 4)));
      g.instanceCount = n;
      const m = new THREE.ShaderMaterial({ uniforms: { ...this.U, tNoise: { value: lib.noise } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        vertexShader: `uniform float uTime, uFlash; attribute vec4 iA, iB, iC; varying vec2 vQ; varying vec4 vC; varying float vK;
float hsh(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
` + vs,
        fragmentShader: `uniform sampler2D tNoise; uniform float uTime; varying vec2 vQ; varying vec4 vC; varying float vK;\n${FINITE_GLSL}\n` + fs });
      const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 18; grp.add(o); this.own.push(o); return o;
    };
    const at = (a, off, y = 3) => { const d = this.front(a) + off; return [f.x + Math.sin(a) * d, y, f.z + Math.cos(a) * d]; };
    const SPELL = [[0.3, 1.2, 3], [3, 1.2, 0.2], [0.4, 2.6, 0.8], [1.8, 0.5, 3], [3, 2.2, 0.6]], RED = [3, 0.35, 0.2];
    const bolts = [], bursts = [];
    const side = () => (R() < 0.5 ? -1 : 1) * R.range(0.6, 2.0);
    for (let i = 0; i < 260 * Math.max(0.4, k); i++) {
      const a = side(), sky = i % 4 === 0, out = R() < 0.45;
      let p = at(a, R.range(20, 110), 3), q = at(a + R.range(-0.15, 0.15), R.range(-90, -10), 3);
      if (sky) { p = at(a, R.range(-60, 120), R.range(120, 300)); q = at(a + R.range(-0.4, 0.4), R.range(-100, 100), R() < 0.5 ? 2 : R.range(100, 280)); }
      if (out) [p, q] = [q, p];
      const c = out ? RED : R.pick(SPELL);
      bolts.push([...p, R.range(0.5, 1.1), ...q, R.range(1.5, 5), ...c, R() * 100]);
    }
    for (let i = 0; i < 46 * Math.max(0.4, k); i++) {
      const a = side(), sky = i % 5 === 0, p = at(a, R.range(-60, 60), sky ? R.range(120, 260) : 4), c = R() < 0.7 ? [3, 1.1, 0.25] : R.pick(SPELL);
      bursts.push([...p, R.range(9, 18) * (sky ? 1.5 : 1), R.range(1.0, 1.8), R.range(2.5, 6), R() * 100, 30, ...c, 0]);
    }
    const BOLT_VS = `void main(){
  float t = uTime / iB.w + iC.w, cyc = floor(t), u = fract(t) * iB.w / iA.w;
  vec3 jit = (vec3(hsh(cyc + iC.w), 0.0, hsh(cyc * 1.7 + iC.w)) - vec3(0.5, 0.0, 0.5)) * 40.0;
  vec3 a = iA.xyz + jit, b = iB.xyz - jit.zyx;
  float len = distance(a, b); vec3 dir = (b - a) / len;
  vec3 head = mix(a, b, clamp(u, 0.0, 1.0)); float tail = min(len * 0.3, 26.0);
  vec3 p = head - dir * tail * (0.5 - position.y * 0.5);
  vec3 toEye = cameraPosition - p; float d = length(toEye);
  vec3 sd = normalize(cross(dir, toEye) + 1e-5);
  p += sd * position.x * max(0.6, d * 0.003);
  vQ = position.xy; vK = u; vC = vec4(iC.rgb, step(u, 1.0) * smoothstep(20.0, 80.0, d) * (1.0 - smoothstep(700.0, 1400.0, d) * 0.6));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
    const BOLT_FS = `void main(){ float x = 1.0 - abs(vQ.x); float a = x * x * (vQ.y * 0.5 + 0.5) * vC.a; if (a < 0.003) discard; gl_FragColor = vec4((vC.rgb + x * x * x * 0.8) * a, 1.0); }`;
    const BURST_VS = `void main(){
  float t = uTime / iB.y + iB.z, cyc = floor(t), u = fract(t) * iB.y / iB.x;
  vec3 c = iA.xyz + (vec3(hsh(cyc + iB.z), 0.0, hsh(cyc * 1.3 + iB.z)) - vec3(0.5, 0.0, 0.5)) * iB.w * 2.0;
  float k = clamp(u, 0.0, 1.0), s = iA.w * (0.35 + 0.65 * (1.0 - (1.0 - k) * (1.0 - k)));
  c.y += k * iA.w * 0.5;
  vec4 mv = viewMatrix * vec4(c, 1.0); float d = -mv.z;
  mv.xy += position.xy * min(s, d * 0.12);
  vQ = position.xy; vK = k + floor(hsh(cyc + iB.z) * 50.0);
  vC = vec4(iC.rgb, step(u, 1.0) * smoothstep(40.0, 120.0, d) * (0.35 + 0.65 * uFlash));
  gl_Position = projectionMatrix * mv; }`;
    const BURST_FS = `void main(){
  float k = fract(vK), seed = floor(vK) * 0.173, r = length(vQ);
  float n = texture2D(tNoise, vQ * 0.3 + seed - vec2(0.0, k * 0.15)).r * 0.6 + texture2D(tNoise, vQ * 0.6 + seed).g * 0.4;
  float heat = clamp((1.0 - r) * 1.5 + (n - 0.5) * 1.8 - 0.25 - k * 1.1, 0.0, 1.2) * smoothstep(1.0, 0.8, r);
  float a = smoothstep(0.0, 0.4, heat) * vC.a; if (a < 0.004) discard;
  gl_FragColor = vec4(finite3((vC.rgb * (0.3 + heat) + vec3(1.0, 0.8, 0.5) * smoothstep(0.6, 1.1, heat)) * a * 0.7, vec3(0.0)), 1.0); }`;
    make(bolts, BOLT_VS, BOLT_FS, this.battle); make(bursts, BURST_VS, BURST_FS, this.battle);
    // hapless fliers meeting the shield
    const zaps = [];
    for (let i = 0; i < 8; i++) { const a = R.range(-1.6, 1.6), e = R.range(0.25, 1.1); zaps.push([f.x + Math.sin(a) * Math.cos(e) * f.r, Math.sin(e) * f.r, f.z + Math.cos(a) * Math.cos(e) * f.r, R.range(8, 14), 0.8, R.range(5, 11), R() * 100, 4, 0.8, 1.6, 3.2, 0]); }
    this.zaps = make(zaps, BURST_VS, BURST_FS, this.muster);
  }

  setWar(on) { this.war = on; this.U.uWar.value = on ? 1 : 0; this.muster.visible = !on; this.battle.visible = on; }
  update(t, hero, shield, flash) { if (!this.g.visible) return; this.U.uHero.value.copy(hero); this.U.uFlash.value = flash; this.zaps.visible = shield; this.fly(t); }
  dispose() { this.m.dispose(); this.cm.dispose(); for (const o of this.own) { o.geometry.dispose(); o.material.dispose(); } this.g.traverse(o => { const g = o.geometry; if (!g?.attributes.iP) return; if (g.attributes.aJ) { g.setIndex(null); for (const k of ['position', 'normal', 'color', 'aJ']) g.deleteAttribute(k); } g.dispose(); }); }
}
