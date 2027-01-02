// One atlas of wear and fittings laid over walls and floors: cracks, leaks, stains, scuffs, vents and drains.
// Every mark in a set shares this material, so they cost a single draw.
import * as THREE from './three.js';
import { rng } from '../util.js';
import { patch, shared } from './mats.js';
import { tier } from './relief.js';

const N = 4, C = 256;
const blob = (x, X, Y, r, col, a) => { const g = x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(0.6, `rgba(${col},${a * 0.6})`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(X - r, Y - r, r * 2, r * 2); };
function crack(x, R, X, Y, a, len, w, depth = 0) {
  x.lineCap = 'round'; x.lineJoin = 'round';
  let px = X, py = Y; const pts = [[px, py]];
  for (let s = 0; s < len; s += 8) { a += (R() - 0.5) * 0.9; px += Math.cos(a) * 8; py += Math.sin(a) * 8; if (px < 10 || py < 10 || px > 246 || py > 246) break; pts.push([px, py]); if (depth < 2 && R() < 0.12) crack(x, R, px, py, a + (R() < 0.5 ? 0.8 : -0.8), len * 0.45, w * 0.6, depth + 1); }
  for (let i = 1; i < pts.length; i++) {
    const t = 1 - i / pts.length;
    x.strokeStyle = 'rgba(255,250,240,.18)'; x.lineWidth = w * t + 0.6; x.beginPath(); x.moveTo(pts[i - 1][0] + 1.5, pts[i - 1][1] + 1.5); x.lineTo(pts[i][0] + 1.5, pts[i][1] + 1.5); x.stroke();
    x.strokeStyle = 'rgba(18,15,12,.85)'; x.lineWidth = w * t + 0.5; x.beginPath(); x.moveTo(...pts[i - 1]); x.lineTo(...pts[i]); x.stroke();
  }
}
function patchy(x, R, col, a, n = 40, spread = 60, r0 = 14, r1 = 44) { for (let i = 0; i < n; i++) { const t = R() * 6.28, d = Math.sqrt(R()) * spread; blob(x, 128 + Math.cos(t) * d, 128 + Math.sin(t) * d, r0 + R() * (r1 - r0), col, a); } }
function drips(x, R, col, a, n = 34) {
  for (let i = 0; i < n; i++) {
    const X = 30 + R() * 196, edge = 1 - Math.abs(X - 128) / 110, l = (40 + R() * 190) * (0.4 + edge * 0.6), w = 3 + R() * 16, g = x.createLinearGradient(0, 8, 0, 8 + l);
    g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g;
    x.beginPath(); x.moveTo(X - w / 2, 8); x.lineTo(X + w / 2, 8); x.lineTo(X + w * 0.1, 8 + l); x.lineTo(X - w * 0.1, 8 + l); x.fill();
  }
  for (let i = 0; i < 12; i++) blob(x, 50 + R() * 156, 22, 20, col, a * 0.5);
}
function plate(x, X, Y, w, h, fill, edge = 'rgba(0,0,0,.5)') { x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(X + 4, Y + 5, w, h); x.fillStyle = fill; x.fillRect(X, Y, w, h); x.strokeStyle = edge; x.lineWidth = 3; x.strokeRect(X, Y, w, h); x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect(X, Y, w, 3); }

const CELLS = {
  crack: (x, R) => { crack(x, R, 128, 14, 1.57, 260, 4); crack(x, R, 120, 90, 0.4, 120, 2.5, 1); },
  crack2: (x, R) => { for (let i = 0; i < 6; i++) crack(x, R, 128, 128, i * 1.05 + R() * 0.5, 110, 3.5, 1); blob(x, 128, 128, 26, '20,18,15', 0.5); },
  leak: (x, R) => drips(x, R, '40,30,18', 0.32),
  rustleak: (x, R) => drips(x, R, '110,50,18', 0.4, 22),
  damp: (x, R) => { patchy(x, R, '50,40,25', 0.09, 50); x.strokeStyle = 'rgba(70,50,25,.25)'; x.lineWidth = 3; for (let k = 0; k < 3; k++) { x.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40 * 6.283, r = 60 + k * 14 + Math.sin(t * 3 + k) * 9 + Math.sin(t * 7) * 4; x.lineTo(128 + Math.cos(t) * r, 128 + Math.sin(t) * r * 0.85); } x.stroke(); } },
  oil: (x, R) => { patchy(x, R, '8,8,10', 0.12, 40, 55, 16, 50); for (let i = 0; i < 14; i++) blob(x, 40 + R() * 176, 40 + R() * 176, 3 + R() * 6, '8,8,10', 0.6); },
  dirt: (x, R) => { patchy(x, R, '45,36,26', 0.1, 60, 70); for (let i = 0; i < 300; i++) { const t = R() * 6.28, d = R() * 100; x.fillStyle = `rgba(40,32,24,${0.2 + R() * 0.4})`; x.fillRect(128 + Math.cos(t) * d, 128 + Math.sin(t) * d, 1 + R() * 3, 1 + R() * 3); } },
  scuff: (x, R) => { x.lineCap = 'round'; for (let i = 0; i < 26; i++) { const X = 40 + R() * 130, Y = 80 + R() * 100, l = 15 + R() * 50; x.strokeStyle = `rgba(20,18,16,${0.1 + R() * 0.3})`; x.lineWidth = 1 + R() * 4; x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + l / 2, Y - 6 + R() * 12, X + l, Y + (R() - 0.5) * 14); x.stroke(); } },
  tyre: (x, R) => { for (const o of [70, 186]) for (let y = 10; y < 246; y += 4) { const f = Math.sin(y / 256 * 3.14); x.fillStyle = `rgba(10,10,10,${0.22 * f * (0.6 + R() * 0.4)})`; x.fillRect(o - 18 + Math.sin(y / 60) * 6, y, 36, 4); } },
  moss: (x, R) => { for (let i = 0; i < 500; i++) { const t = R() * 6.28, d = R() ** 0.7 * 105; blob(x, 128 + Math.cos(t) * d, 128 + Math.sin(t) * d * 0.8, 3 + R() * 9, R() < 0.5 ? '52,70,24' : '70,84,30', 0.5 * (1 - d / 120)); } },
  leaves: (x, R) => { for (let i = 0; i < 46; i++) { const t = R() * 6.28, d = R() * 105; x.save(); x.translate(128 + Math.cos(t) * d, 128 + Math.sin(t) * d); x.rotate(R() * 6.28); x.fillStyle = R.pick(['#6a4a22', '#8a5a24', '#5a4020', '#7a6a30', '#4a3420']); x.beginPath(); x.ellipse(0, 0, 9, 4.5, 0, 0, 7); x.fill(); x.strokeStyle = 'rgba(0,0,0,.3)'; x.lineWidth = 1; x.beginPath(); x.moveTo(-9, 0); x.lineTo(9, 0); x.stroke(); x.restore(); } },
  vent: (x) => { plate(x, 28, 58, 200, 140, '#8c8e8c'); x.fillStyle = '#1a1b1c'; x.fillRect(42, 72, 172, 112); for (let y = 76; y < 180; y += 13) { x.fillStyle = '#7a7c7a'; x.fillRect(42, y, 172, 7); x.fillStyle = 'rgba(255,255,255,.2)'; x.fillRect(42, y, 172, 2); } x.fillStyle = '#333'; for (const [a, b] of [[35, 65], [221, 65], [35, 191], [221, 191]]) { x.beginPath(); x.arc(a, b, 3, 0, 7); x.fill(); } },
  drain: (x) => { x.fillStyle = 'rgba(0,0,0,.4)'; x.beginPath(); x.arc(128, 128, 112, 0, 7); x.fill(); x.fillStyle = '#3c3c3a'; x.beginPath(); x.arc(128, 128, 100, 0, 7); x.fill(); x.strokeStyle = '#222'; x.lineWidth = 6; x.stroke(); x.fillStyle = '#151515'; for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) if (Math.hypot(i, j) < 6.3) x.fillRect(124 + i * 14, 124 + j * 14, 8, 8); },
  hatch: (x) => { plate(x, 40, 30, 176, 196, '#9a9a94'); x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 3; x.strokeRect(54, 44, 148, 168); x.fillStyle = '#444'; x.fillRect(180, 118, 10, 22); x.fillStyle = '#c8a020'; x.beginPath(); x.moveTo(128, 90); x.lineTo(156, 138); x.lineTo(100, 138); x.fill(); x.fillStyle = '#111'; x.fillRect(126, 106, 4, 18); x.fillRect(126, 128, 4, 4); },
  soot: (x, R) => { patchy(x, R, '10,9,8', 0.1, 60, 65, 20, 56); },
  chips: (x, R) => { for (let i = 0; i < 40; i++) { const t = R() * 6.28, d = R() * 100, X = 128 + Math.cos(t) * d, Y = 128 + Math.sin(t) * d, s = 2 + R() * 7; x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(X + 2, Y + 2, s, s * 0.8); const g = 70 + R() * 50 | 0; x.fillStyle = `rgb(${g},${g - 4},${g - 10})`; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + s, Y + s * 0.2); x.lineTo(X + s * 0.7, Y + s); x.lineTo(X - 1, Y + s * 0.7); x.fill(); } },
};
const NAMES = Object.keys(CELLS);

export function marksMat() {
  return shared('marks', () => {
    const c = document.createElement('canvas'); c.width = c.height = N * C; const x = c.getContext('2d');
    NAMES.forEach((n, i) => { x.save(); x.translate((i % N) * C, (i / N | 0) * C); x.beginPath(); x.rect(2, 2, C - 4, C - 4); x.clip(); CELLS[n](x, rng(i * 31 + 7)); x.restore(); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, transparent: true, depthWrite: false, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const o = { key: 'marks', tiered: true }, all = [
        ['#include <color_fragment>', 'diffuseColor.a *= vColor.r;'],
        ['#include <roughnessmap_fragment>', 'float roughnessFactor = vColor.g;'],
        // relief from the mark itself
        ['#include <normal_fragment_maps>', `{ vec2 e = vec2(1.5 / 1024.0, 0.0);
          #define MH(o) dot(texture2D(map, vMapUv + o), vec4(0.3, 0.5, 0.2, 0.6))
          float hx = MH(e.xy) - MH(-e.xy), hy = MH(e.yx) - MH(-e.yx);
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vMapUv), s1 = dFdy(vMapUv);
          vec3 p1 = cross(q1, normal), p0 = cross(normal, q0);
          vec3 T = p1 * s0.x + p0 * s1.x, B = p1 * s0.y + p0 * s1.y; float k = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
          normal = normalize(normal - (T * hx + B * hy) * k * 1.5 * vColor.b); }`],
        // stains and soot take on the light of what they lie on and add little sheen of their own
        ['#include <aomap_fragment>', '#include <aomap_fragment>\n{ float sheen = mix(0.25, 1.0, vColor.b); reflectedLight.directSpecular *= sheen; reflectedLight.indirectSpecular *= sheen; }'],
    ];
    Object.defineProperty(o, 'frag', { get: () => (tier().wear > 1 ? all : [all[0], all[1], all[3]]) });
    patch(m, 'decal', o);
    m.userData.noShadow = true; return m;
  });
}

// Texture rectangle of one mark. Vertex colour carries opacity, roughness and how solid the mark is.
export function markUV(name) {
  const i = NAMES.indexOf(name), u = (i % N) / N, v = 1 - ((i / N | 0) + 1) / N, s = 1 / N, e = 0.004;
  return [u + e, v + e, u + s - e, v + e, u + s - e, v + s - e, u + e, v + s - e];
}

const _k = new THREE.Color();
function key(k) { k.custom.marks ||= marksMat(); return 'marks'; }
const SOLID = { vent: 0.5, drain: 0.6, hatch: 0.5, chips: 0.9, leaves: 0.8, moss: 0.95 };
const tint = (name, o) => _k.setRGB(o, SOLID[name] ?? (name === 'oil' ? 0.55 : 0.95), SOLID[name] ? 1 : name.startsWith('crack') ? 0.6 : 0);
// On the floor, centred at (x,y,z).
export function floorMark(k, name, x, y, z, w, d = w, a = 0, o = 1) {
  const m = key(k); k.push(x, y + 0.01, z, a);
  k.quad(m, tint(name, o), [-w / 2, 0, d / 2], [w / 2, 0, d / 2], [w / 2, 0, -d / 2], [-w / 2, 0, -d / 2], markUV(name)); k.pop();
}
// On a wall, centred at (x,y,z) and facing along `a`.
export function wallMark(k, name, x, y, z, w, h = w, a = 0, o = 1) {
  const m = key(k); k.push(x, y, z, a); const f = 0.008;
  k.quad(m, tint(name, o), [-w / 2, -h / 2, f], [w / 2, -h / 2, f], [w / 2, h / 2, f], [-w / 2, h / 2, f], markUV(name)); k.pop();
}
export function ceilMark(k, name, x, y, z, w, d = w, a = 0, o = 1) {
  const m = key(k); k.push(x, y - 0.01, z, a);
  k.quad(m, tint(name, o), [-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [w / 2, 0, d / 2], [-w / 2, 0, d / 2], markUV(name)); k.pop();
}
