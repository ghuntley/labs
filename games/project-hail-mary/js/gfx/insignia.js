// Patches sewn onto the crew's flight suits, drawn once per wearer into a small atlas:
// crest | agency emblem
// flag  | name tag
import * as THREE from 'three';

const PI = Math.PI, FONT = '"Jost", "Noto Sans", "Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif';
const disc = (g, c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, PI * 2); g.fill(); };
const ring = (g, c, w, x, y, r) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, 0, PI * 2); g.stroke(); };
const label = (g, c, s, x, y, px, max = 1e4, weight = 600) => {
  g.font = `${weight} ${px}px ${FONT}`; const w = g.measureText(s).width;
  if (w > max) g.font = `${weight} ${px * max / w}px ${FONT}`;
  g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y);
};
function arc(g, c, s, x, y, r, a0, px, step, flip) {
  const ch = [...s];
  ch.forEach((t, i) => {
    const a = a0 + (i - (ch.length - 1) / 2) * step * (flip ? -1 : 1);
    g.save(); g.translate(x + Math.cos(a) * r, y + Math.sin(a) * r); g.rotate(a + (flip ? -PI / 2 : PI / 2)); label(g, c, t, 0, 0, px); g.restore();
  });
}
function star(g, c, x, y, r, rot = 0) {
  g.fillStyle = c; g.beginPath();
  for (let i = 0; i < 10; i++) { const a = rot - PI / 2 + i * PI / 5, q = i % 2 ? r * 0.4 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  g.fill();
}

/** The mission crest: a blue band round a black field holding the Sun, the Earth and Tau Ceti. */
export function crest(g, x, y, r) {
  g.save(); g.translate(x, y); g.scale(r / 128, r / 128);
  disc(g, '#d8dce4', 0, 0, 126); disc(g, '#1f4fa8', 0, 0, 120); disc(g, '#0a0c12', 0, 0, 88); ring(g, '#e8ecf2', 3, 0, 0, 88);
  arc(g, '#f4f6fa', 'HAIL MARY', 0, 0, 104, -PI / 2, 26, 0.2); arc(g, '#f4f6fa', 'EARTH', 0, 0, 104, PI / 2, 26, 0.2, true);
  star(g, '#f4f6fa', -104, 0, 8); star(g, '#f4f6fa', 104, 0, 8);
  arc(g, '#e8ecf2', 'GRACE', 0, 0, 74, -PI / 2, 15, 0.17); arc(g, '#e8ecf2', 'ИЛЮХИНА', 0, 0, 74, PI / 2 + 0.1, 14, 0.16, true); arc(g, '#e8ecf2', '姚', 0, 0, 73, 0.05, 17, 0.2);
  g.strokeStyle = '#e8503a'; g.lineWidth = 3; g.beginPath(); g.moveTo(-22, -14); g.quadraticCurveTo(10, -50, 34, -18); g.stroke();
  disc(g, '#f2c230', -24, -12, 20); disc(g, '#0a0c12', -24, -12, 5);
  disc(g, '#3a86e0', -6, 32, 15); g.fillStyle = '#fff'; g.fillRect(-21, 30, 30, 4); g.fillRect(-8, 17, 4, 30);
  disc(g, '#f2c230', 36, -14, 13); label(g, '#0a0c12', 't', 36, -14, 20, 30, 700);
  g.restore();
}

function emblem(g, x, y, r) {
  g.save(); g.translate(x, y); g.scale(r / 128, r / 128);
  disc(g, '#1f4fa8', 0, 0, 124); disc(g, '#eef0f2', 0, 0, 114);
  g.strokeStyle = '#1f4fa8'; g.lineWidth = 7;
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const a = PI / 2 + s * (0.35 + i * 0.24); g.beginPath(); g.ellipse(Math.cos(a) * 88, Math.sin(a) * 88, 13, 6, a + s * 0.9, 0, PI * 2); g.fillStyle = '#1f4fa8'; g.fill(); }
  g.fillStyle = '#1f4fa8'; g.beginPath(); g.moveTo(0, -70); g.lineTo(48, 30); g.lineTo(0, 8); g.lineTo(-48, 30); g.fill();
  label(g, '#1f4fa8', 'TASK FORCE', 0, 52, 20, 100, 700);
  g.restore();
}

const FLAGS = {
  us(g, w, h) { for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? '#f2f2f2' : '#b22234'; g.fillRect(0, i * h / 13, w, h / 13 + 1); } g.fillStyle = '#2c3a6e'; g.fillRect(0, 0, w * 0.42, h * 7 / 13); for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) disc(g, '#fff', (i + 0.5) * w * 0.07, (j + 0.5) * h * 7 / 65, 3); },
  cn(g, w, h) { g.fillStyle = '#d42a20'; g.fillRect(0, 0, w, h); star(g, '#ffde00', w / 6, h / 4, h * 0.15); for (const [a, b] of [[10, 2], [12, 4], [12, 7], [10, 9]]) star(g, '#ffde00', w * a / 30, h * b / 20, h * 0.05, 0.4); },
  ru(g, w, h) { ['#f2f2f2', '#1c3fa0', '#d52b1e'].forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * h / 3, w, h / 3 + 1); }); },
};

const cache = new Map();
/** o: { name, flag } */
export function insignia({ name, flag }) {
  const key = name + flag; if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  crest(g, 128, 128, 124); emblem(g, 384, 128, 124);
  if (FLAGS[flag]) { g.save(); g.translate(16, 304); g.fillStyle = '#c8a040'; g.fillRect(-6, -6, 236, 172); FLAGS[flag](g, 224, 160); g.restore(); }
  g.fillStyle = '#16233e'; g.fillRect(260, 340, 248, 88); g.strokeStyle = '#d8dce4'; g.lineWidth = 4; g.strokeRect(266, 346, 236, 76);
  label(g, '#f4f6fa', name, 384, 386, 52, 210);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.flipY = false;
  cache.set(key, t); return t;
}

/** Where patches sit on a body in its rest pose. */
export function insigniaFrame(rest) {
  const sh = rest[7], el = rest[8], d = new THREE.Vector3().subVectors(el, sh), len = d.length(); d.normalize();
  // outward from the upper arm, leaning forward so that the patches read from the front
  const out = new THREE.Vector3(-d.y, d.x, 0).normalize().add(new THREE.Vector3(0, 0, 0.75)).normalize();
  out.addScaledVector(d, -out.dot(d)).normalize();
  return { uArmA: { value: new THREE.Vector4(sh.x, sh.y, sh.z, len) }, uArmD: { value: d }, uArmO: { value: out } };
}

export const INSIGNIA_PARS = `uniform sampler2D tIns; uniform vec4 uArmA; uniform vec3 uArmD, uArmO; uniform float uIns;
vec4 insAt(vec2 cell, vec2 q) { // q in -1..1, y up
  if (abs(q.x) > 1.0 || abs(q.y) > 1.0) return vec4(0.0);
  vec2 uv = (cell + vec2(q.x, -q.y) * 0.5 + 0.5) * 0.5;
  return textureLod(tIns, uv, 0.0);
}
vec4 insignia(vec3 p, vec3 n) {
  if (uIns < 0.5) return vec4(0.0);
  float side = p.x > 0.0 ? 1.0 : -1.0; vec3 m = vec3(abs(p.x), p.y, p.z), mn = vec3(n.x * side, n.yz);
  vec3 r = m - uArmA.xyz; float t = dot(r, uArmD); vec3 rad = r - uArmD * t;
  if (t > 0.0 && t < uArmA.w && length(rad) < 0.11) {
    float face = dot(normalize(rad), uArmO); if (face < 0.3) return vec4(0.0);
    vec3 across = cross(uArmO, uArmD) * side; float u = dot(rad, across);
    if (side > 0.0) { vec4 a = insAt(vec2(0.0), vec2(u, 0.085 - t) / 0.043); return a.a > 0.0 ? a : insAt(vec2(0.0, 1.0), vec2(u, 0.165 - t) / 0.036); }
    return insAt(vec2(1.0, 0.0), vec2(u, 0.09 - t) / 0.04);
  }
  if (n.z > 0.3) return insAt(vec2(1.0), (p.xy - vec2(0.095, uArmA.y - 0.075)) / 0.052);
  return vec4(0.0);
}
`;
export const BLANK_INS = new THREE.DataTexture(new Uint8Array(4), 1, 1); BLANK_INS.needsUpdate = true;
