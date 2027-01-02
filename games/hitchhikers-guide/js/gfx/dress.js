// The small things that make a place look lived in: decals, procedural clutter and surface greebles.
import * as THREE from './three.js';
import { patch } from './materials.js';
import { bevelBox, paint, edges, toColor, tube } from './shapes.js';
import { rng } from '../util.js';

// ------------------------------------------------------------------ decals
export const DECALS = ['stain', 'crack', 'scorch', 'hazard', 'stencil', 'arrow', 'drip', 'puddle', 'moss', 'vent', 'warn', 'scuff', 'glyph', 'ring', 'poster', 'steps'];
const GLOSSY = new Set(['puddle', 'stain']);
let atlas = null;

function drawAtlas() {
  const C = 256, c = document.createElement('canvas'); c.width = c.height = C * 4;
  const g = c.getContext('2d'), r = rng(77);
  const blob = (x, y, R, col, a) => { const q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(0.6, `rgba(${col},${a * 0.6})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.fillRect(x - R, y - R, R * 2, R * 2); };
  const branch = (x, y, a, len, w, depth) => {
    g.lineWidth = w; g.beginPath(); g.moveTo(x, y);
    for (let i = 0; i < 8; i++) { a += r.range(-0.5, 0.5); x += Math.cos(a) * len / 8; y += Math.sin(a) * len / 8; g.lineTo(x, y); if (depth && r() < 0.25) { g.stroke(); branch(x, y, a + r.range(-1.2, 1.2), len * 0.5, w * 0.6, depth - 1); g.lineWidth = w; g.beginPath(); g.moveTo(x, y); } }
    g.stroke();
  };
  const wear = n => { g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n; i++) blob(r() * C, r() * C, r.range(3, 22), '0,0,0', r.range(0.3, 0.9)); g.globalCompositeOperation = 'source-over'; };
  const D = {
    stain() { for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = r() * 60; blob(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, r.range(15, 60), '40,30,20', 0.16); } },
    crack() { g.strokeStyle = 'rgba(15,12,10,.85)'; g.lineCap = 'round'; for (let i = 0; i < 4; i++) branch(128, 128, i * 1.6 + r(), 110, 3.5, 2); },
    scorch() { blob(128, 128, 120, '8,6,5', 0.9); g.strokeStyle = 'rgba(10,8,6,.5)'; for (let i = 0; i < 40; i++) { const a = r() * 6.28; g.lineWidth = r.range(2, 9); g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(a) * r.range(70, 120), 128 + Math.sin(a) * r.range(70, 120)); g.stroke(); } blob(128, 128, 50, '0,0,0', 1); },
    hazard() { g.save(); g.beginPath(); g.rect(8, 88, 240, 80); g.clip(); g.fillStyle = '#e8b020'; g.fillRect(0, 80, 256, 100); g.fillStyle = '#181818'; for (let x = -80; x < 300; x += 60) { g.beginPath(); g.moveTo(x, 170); g.lineTo(x + 30, 170); g.lineTo(x + 110, 86); g.lineTo(x + 80, 86); g.fill(); } g.restore(); wear(30); },
    stencil() { g.fillStyle = '#e8e4d8'; g.font = 'bold 120px Impact, Arial Black, sans-serif'; g.textAlign = 'center'; g.fillText('42', 128, 150); g.font = 'bold 30px Arial, sans-serif'; g.fillText('SECTOR 7G', 128, 200); g.fillRect(30, 40, 196, 8); wear(40); },
    arrow() { g.fillStyle = '#e8c040'; for (let i = 0; i < 2; i++) { const y = 40 + i * 90; g.beginPath(); g.moveTo(128, y); g.lineTo(210, y + 70); g.lineTo(210, y + 105); g.lineTo(128, y + 40); g.lineTo(46, y + 105); g.lineTo(46, y + 70); g.fill(); } wear(30); },
    drip() { for (let i = 0; i < 30; i++) { const x = r.range(30, 226), l = r.range(60, 240), w = r.range(2, 12), q = g.createLinearGradient(0, 8, 0, l); q.addColorStop(0, 'rgba(50,36,20,.55)'); q.addColorStop(1, 'rgba(50,36,20,0)'); g.fillStyle = q; g.fillRect(x, 8, w, l); } },
    puddle() { g.fillStyle = 'rgba(20,24,28,.7)'; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(128 + r.range(-45, 45), 128 + r.range(-40, 40), r.range(30, 70), r.range(22, 50), r() * 3, 0, 7); g.fill(); } },
    moss() { for (let i = 0; i < 160; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 100; blob(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, r.range(6, 24), r() < 0.5 ? '60,80,30' : '90,100,40', 0.35); } },
    vent() { g.fillStyle = '#2a2c2e'; g.fillRect(40, 60, 176, 136); g.fillStyle = '#0c0c0c'; for (let i = 0; i < 8; i++) g.fillRect(52, 72 + i * 15, 152, 8); g.fillStyle = '#6a6c6e'; for (const [x, y] of [[46, 66], [210, 66], [46, 190], [210, 190]]) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); } },
    warn() { g.fillStyle = '#e8b020'; g.strokeStyle = '#181818'; g.lineWidth = 12; g.lineJoin = 'round'; g.beginPath(); g.moveTo(128, 36); g.lineTo(226, 210); g.lineTo(30, 210); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#181818'; g.fillRect(119, 96, 18, 62); g.fillRect(119, 170, 18, 18); wear(25); },
    scuff() { g.lineCap = 'round'; for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(20,18,16,${r.range(0.08, 0.3)})`; g.lineWidth = r.range(1, 5); const x = r.range(40, 180), y = r.range(60, 196); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 20, y - 8, x + r.range(15, 50), y + r.range(-6, 6)); g.stroke(); } },
    glyph() { g.strokeStyle = 'rgba(220,190,120,.85)'; g.lineWidth = 7; g.beginPath(); g.arc(128, 128, 100, 0, 7); g.stroke(); g.beginPath(); g.ellipse(128, 128, 110, 34, -0.3, 0, 7); g.stroke(); g.beginPath(); g.arc(128, 128, 36, 0, 7); g.stroke(); for (let i = 0; i < 12; i++) { const a = i * 0.5236; g.beginPath(); g.moveTo(128 + Math.cos(a) * 70, 128 + Math.sin(a) * 70); g.lineTo(128 + Math.cos(a) * (i % 3 ? 82 : 94), 128 + Math.sin(a) * (i % 3 ? 82 : 94)); g.stroke(); } wear(50); },
    ring() { g.strokeStyle = 'rgba(70,40,15,.4)'; for (let i = 0; i < 3; i++) { g.lineWidth = r.range(4, 9); g.beginPath(); g.arc(100 + i * 30, 110 + i * 20, 50, r() * 2, 4.5 + r() * 2); g.stroke(); } },
    poster() { g.fillStyle = '#e6dcc0'; g.fillRect(58, 28, 140, 200); g.fillStyle = '#a83020'; g.fillRect(58, 28, 140, 44); g.fillStyle = '#f0e8d0'; g.font = 'bold 24px Arial, sans-serif'; g.textAlign = 'center'; g.fillText('NOTICE', 128, 59); g.fillStyle = '#403830'; for (let i = 0; i < 11; i++) g.fillRect(72, 88 + i * 12, r.range(60, 112), 5); wear(14); },
    steps() { g.fillStyle = 'rgba(50,36,22,.4)'; for (let i = 0; i < 4; i++) { const x = 108 + (i % 2) * 40, y = 220 - i * 58; g.beginPath(); g.ellipse(x, y, 11, 17, 0, 0, 7); g.ellipse(x, y + 26, 9, 8, 0, 0, 7); g.fill(); } },
  };
  DECALS.forEach((k, i) => { g.save(); g.translate((i % 4) * C, Math.floor(i / 4) * C); g.beginPath(); g.rect(0, 0, C, C); g.clip(); D[k](); g.restore(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// d: { k, x, y, z, s, w, h, ry, floor, spin, a, tint }
export function decalMesh(list, height) {
  if (!list.length) return null;
  atlas ||= drawAtlas();
  const P = [], N = [], T = [], C = [], I = [], m = new THREE.Matrix4(), e = new THREE.Euler(), v = new THREE.Vector3(), n = new THREE.Vector3();
  for (const d of list) {
    const i = Math.max(0, DECALS.indexOf(d.k)), w = (d.w ?? d.s ?? 1) / 2, h = (d.h ?? d.s ?? 1) / 2, col = toColor(d.tint) || new THREE.Color(1, 1, 1);
    e.set(d.floor ? -Math.PI / 2 : 0, d.ry || 0, d.spin || 0, 'YXZ'); m.makeRotationFromEuler(e); n.set(0, 0, 1).applyMatrix4(m);
    const seg = d.floor && height ? 4 : 1, o = P.length / 3, u0 = (i % 4) / 4, v0 = 1 - (Math.floor(i / 4) + 1) / 4;
    for (let b = 0; b <= seg; b++) for (let a = 0; a <= seg; a++) {
      v.set((a / seg * 2 - 1) * w, (b / seg * 2 - 1) * h, 0).applyMatrix4(m);
      const x = d.x + v.x, z = d.z + v.z;
      P.push(x + n.x * 0.006, (d.floor && height && d.y === undefined ? height(x, z) + 0.02 : d.y + v.y) + n.y * 0.006, z + n.z * 0.006);
      N.push(n.x, n.y, n.z); T.push(u0 + (0.01 + a / seg * 0.98) / 4, v0 + (0.01 + b / seg * 0.98) / 4);
      C.push(col.r, col.g, col.b, d.a ?? 0.8);
    }
    for (let b = 0; b < seg; b++) for (let a = 0; a < seg; a++) { const k = o + b * (seg + 1) + a; I.push(k, k + 1, k + seg + 2, k, k + seg + 2, k + seg + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I);
  const gloss = list.every(d => GLOSSY.has(d.k));
  const mat = new THREE.MeshStandardMaterial({ map: atlas, vertexColors: true, transparent: true, depthWrite: false, roughness: gloss ? 0.12 : 0.85, metalness: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
  patch(mat, 'decal', { fill: false });
  // patch() moves vertex alpha into occlusion; decals keep it as opacity
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = sh => { base(sh); sh.vertexShader = sh.vertexShader.replace('vAO = vColor.a; vColor.a = 1.;', ''); };
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.renderOrder = 1; mesh.userData.own = mesh.userData.ownMat = true;
  return mesh;
}
export const splitDecals = list => [list.filter(d => !GLOSSY.has(d.k)), list.filter(d => GLOSSY.has(d.k))];

// ------------------------------------------------------------------ clutter
const cache = new Map();
function piece(kind, mat, tint) {
  const k = kind + mat + tint; if (cache.has(k)) return cache.get(k);
  const uv = (p, ax) => (ax === 0 ? [p[2], p[1]] : ax === 1 ? [p[0], p[2]] : [p[0], p[1]]);
  const box = (w, h, d, b = 0.006) => bevelBox(w, h, d, b, 1, uv).translate(0, h / 2, 0);
  const cyl = (r, r2, h, n = 10) => new THREE.CylinderGeometry(r2, r, h, n).translate(0, h / 2, 0);
  const lathe = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 10);
  let g;
  switch (kind) {
    case 'book': g = box(0.16, 0.04, 0.23, 0.004); break;
    case 'sheet': g = new THREE.BoxGeometry(0.21, 0.004, 0.29).translate(0, 0.003, 0); break;
    case 'confetti': g = new THREE.BoxGeometry(0.04, 0.004, 0.03).translate(0, 0.004, 0); break;
    case 'cup': g = lathe([[0, 0], [0.035, 0], [0.042, 0.1], [0.036, 0.1], [0.03, 0.02], [0, 0.02]]); break;
    case 'bottle': g = lathe([[0, 0], [0.04, 0], [0.04, 0.17], [0.015, 0.23], [0.014, 0.3], [0, 0.3]]); break;
    case 'can': g = cyl(0.035, 0.035, 0.12); break;
    case 'carton': g = box(0.4, 0.3, 0.32, 0.01); break;
    case 'case': g = box(0.5, 0.22, 0.35, 0.025); break;
    case 'drum': g = lathe([[0, 0], [0.2, 0], [0.22, 0.03], [0.22, 0.25], [0.23, 0.27], [0.22, 0.29], [0.22, 0.55], [0.2, 0.58], [0, 0.58]]); break;
    case 'brick': g = box(0.22, 0.07, 0.1, 0.008); break;
    case 'chunk': g = indexed(new THREE.DodecahedronGeometry(0.12, 0)); g.scale(1.3, 0.6, 1).translate(0, 0.04, 0); break;
    case 'plank': g = box(0.9, 0.025, 0.12, 0.004); break;
    case 'pipe': g = cyl(0.04, 0.04, 0.7, 8).translate(0, -0.35, 0).rotateZ(Math.PI / 2).translate(0, 0.04, 0); break;
    case 'bolt': g = cyl(0.02, 0.02, 0.02, 6); break;
    case 'scroll': g = cyl(0.035, 0.035, 0.5, 8).translate(0, -0.25, 0).rotateZ(Math.PI / 2).translate(0, 0.035, 0); break;
    case 'cloth': g = new THREE.SphereGeometry(0.2, 8, 5).scale(1.2, 0.3, 1).translate(0, 0.03, 0); break;
    case 'plate': g = lathe([[0, 0], [0.08, 0], [0.13, 0.02], [0.08, 0.008], [0, 0.008]]); break;
    case 'gem': g = indexed(new THREE.OctahedronGeometry(0.1, 0)).scale(1, 1.6, 1).translate(0, 0.1, 0); break;
    case 'cable': { const pts = []; for (let i = 0; i <= 10; i++) pts.push([i * 0.18 - 0.9, 0.02, Math.sin(i * 0.9) * 0.25]); g = tube(pts, 0.018, { n: 5, mat, inside: false }); break; }
    case 'greeble': g = box(1, 1, 1, 0.08).translate(0, -0.5, 0); break;
    case 'knob': g = cyl(0.5, 0.5, 1, 8).translate(0, -0.5, 0).rotateX(Math.PI / 2); break;
    default: g = box(0.1, 0.1, 0.1);
  }
  if (!g.attributes.aEdge) edges(g, mat, false);
  paint(g, tint);
  const md = { name: 'clutter', parts: [{ name: mat, geo: g, mat: null }] };
  cache.set(k, md); return md;
}
function indexed(g) {
  if (g.index) return g;
  const n = g.attributes.position.count; g.setIndex(Array.from({ length: n }, (_, i) => i)); return g;
}

const BOOKS = [0x7a2a20, 0x2a4a6a, 0x3a5a30, 0x8a6a30, 0x4a3040];
// [kind, material, tints, weight]
const STYLES = {
  home: [['book', 'plain', BOOKS, 3], ['sheet', 'plain', [0xe8e0cc], 3], ['cloth', 'linen', [0x8090a0, 0xa08070, 0x708060], 2], ['cup', 'gloss', [0xe0d8c8, 0xc05030], 1], ['carton', 'plain', [0xa08060], 1]],
  pub: [['bottle', 'gloss', [0x2a4a20, 0x5a3010], 2], ['cup', 'gloss', [0xd8c8a0], 1], ['carton', 'plain', [0x9a7a58], 1], ['sheet', 'plain', [0xd8d0b8], 1]],
  cafe: [['cup', 'gloss', [0xf0ece2, 0x80a0b8], 2], ['plate', 'gloss', [0xf0ece2], 2], ['sheet', 'plain', [0xe8e4d8], 1]],
  vogon: [['can', 'steel', [0x8a8a70, 0x707860], 3], ['bottle', 'gloss', [0x3a4a18], 2], ['cloth', 'linen', [0x6a5a40, 0x50583a], 2], ['drum', 'rust', [0xb0a080, 0x808870], 1], ['pipe', 'steel', [0x606058], 2], ['bolt', 'steel', [0x808080], 3], ['cable', 'plain', [0x1c1c1c, 0x502018], 1], ['case', 'paint', [0x5a6048, 0x6a6040], 1]],
  works: [['case', 'paint', [0x606a74, 0x8a6a30], 2], ['cable', 'plain', [0x181818, 0x203048], 2], ['bolt', 'steel', [0x909090], 3], ['pipe', 'steel', [0x808890], 1], ['drum', 'paint', [0x4a5a6a, 0x7a3a28], 1]],
  ship: [['case', 'gloss', [0xe8e8e4, 0xe08030], 2], ['cup', 'gloss', [0xf0f0f0, 0xe08030], 2], ['carton', 'plain', [0xe8e8e0], 1], ['can', 'steel', [0xd0b060], 1]],
  study: [['book', 'plain', BOOKS, 5], ['sheet', 'plain', [0xece6d4, 0xd8ccb0], 6], ['scroll', 'plain', [0xd8ccb0, 0xc8b898], 2], ['cup', 'gloss', [0xc8c0b0], 1]],
  lab: [['sheet', 'plain', [0xf0f0f0], 4], ['confetti', 'plain', [0xe04040, 0x40a0e0, 0xf0c020, 0x60c060], 14], ['cup', 'gloss', [0xd03030, 0xf0f0f0], 2], ['bottle', 'gloss', [0x2a5a30, 0x6a4020], 1], ['carton', 'plain', [0xb09070], 1], ['cable', 'plain', [0x202020], 1]],
  ancient: [['chunk', 'plain', [0x6a645a, 0x58544c, 0x7a7266], 5], ['brick', 'plain', [0x6e665a], 1]],
  rubble: [['brick', 'plain', [0x8a4a38, 0x7a4030, 0x9a5a44], 5], ['chunk', 'plain', [0x8a847c, 0x6a645c], 3], ['plank', 'plain', [0x8a6a48, 0x6a5038], 2]],
  wreck: [['chunk', 'plain', [0x2a2a2c, 0x3a3a3c], 4], ['bolt', 'steel', [0x606060], 3], ['cable', 'plain', [0x151515], 2], ['pipe', 'steel', [0x404040], 1]],
  feast: [['cup', 'gloss', [0xe0c060, 0xe8eef0], 2], ['plate', 'gloss', [0xf0f0f0], 3], ['gem', 'gloss', [0xe04030, 0xf0a020, 0x80c030], 3], ['cloth', 'linen', [0xf0f0f0], 1]],
  gems: [['gem', 'gloss', [0xc040e0, 0x40c0e0, 0xe04080, 0xf0c040], 1]],
  gold: [['chunk', 'gold', [0xffc860, 0xe8b048], 3], ['brick', 'gold', [0xffc860], 1], ['gem', 'gold', [0xffd070], 2]],
};
export const clutterMats = style => [...new Set((STYLES[style] || []).map(s => s[1]))];

const M4 = new THREE.Matrix4(), QT = new THREE.Quaternion(), EU = new THREE.Euler(), SC = new THREE.Vector3(), PS = new THREE.Vector3();

// spec: { style, n, area:[x0,x1,z0,z1], edge, y, s, skip }
export function scatterClutter(L, spec, share, batch, MT) {
  const style = STYLES[spec.style]; if (!style) return;
  const r = rng(L.seed + Math.round(spec.area[0] * 31 + spec.area[2] * 17) + 101), total = style.reduce((s, q) => s + q[3], 0);
  const [x0, x1, z0, z1] = spec.area, n = Math.round((spec.n || 30) * share), clusters = [];
  const spot = () => {
    let x = r.range(x0, x1), z = r.range(z0, z1);
    if (spec.edge) { // things gather along walls
      const d = r() * spec.edge, side = r.int(0, 3);
      if (side === 0) x = x0 + d; else if (side === 1) x = x1 - d; else if (side === 2) z = z0 + d; else z = z1 - d;
    }
    return [x, z];
  };
  for (let i = 0; i < Math.max(2, n / 6); i++) clusters.push(spot());
  for (let i = 0, placed = 0; i < n * 4 && placed < n; i++) {
    let [x, z] = spot();
    if (r() < 0.7) { const c = r.pick(clusters), sp = spec.spread ?? 0.6; x = Math.min(x1, Math.max(x0, c[0] + r.range(-sp, sp))); z = Math.min(z1, Math.max(z0, c[1] + r.range(-sp, sp))); }
    let w = r() * total, q = style[0]; for (const s of style) { w -= s[3]; if (w <= 0) { q = s; break; } }
    const tint = r.pick(q[2]), ry = r() * 6.283, s = (spec.s || 1) * r.range(0.8, 1.25);
    if (spec.y === undefined && (L.near(x, z, 0.7) || L.blocked(x, z, 0.05))) continue;
    if (spec.skip?.(x, z)) continue;
    const y = spec.y ?? L.ground(x, z), md = piece(q[0], q[1], tint); md.parts[0].mat = MT[q[1]];
    const stack = q[0] === 'book' ? r.int(1, 5) : q[0] === 'sheet' ? r.int(1, 3) : 1;
    for (let k = 0; k < stack; k++) {
      const m2 = k ? piece(q[0], q[1], r.pick(q[2])) : md; m2.parts[0].mat = MT[q[1]];
      EU.set(0, ry + k * 0.4, 0); QT.setFromEuler(EU);
      batch.add(m2, new THREE.Matrix4().compose(PS.set(x, y + k * (q[0] === 'book' ? 0.04 : 0.004) * s, z), QT, SC.setScalar(s)));
    }
    placed++;
  }
}

// Raised fittings that break up a flat wall or hull. spec: { x, y, z, w, h, ry, n, mat, tints, s, floor }
export function greebles(L, spec, share, batch, MT) {
  const r = rng(L.seed + Math.round(spec.x * 13 + spec.z * 7 + spec.y * 3)), mat = spec.mat || 'paint', tints = spec.tints || [spec.tint ?? 0x808080];
  const frame = new THREE.Matrix4().makeRotationFromEuler(EU.set(spec.floor ? -Math.PI / 2 : spec.ceil ? Math.PI / 2 : 0, spec.ry || 0, 0, 'YXZ')).setPosition(spec.x, spec.y, spec.z);
  const n = Math.round((spec.n || 20) * Math.max(0.4, share)), S = spec.s || 1, cells = [];
  for (let i = 0, placed = 0; i < n * 4 && placed < n; i++) {
    const kind = r(), long = kind < 0.25, knob = kind > 0.85;
    const w = (long ? r.range(0.8, 2.2) : knob ? r.range(0.08, 0.2) : r.range(0.15, 0.6)) * S, h = long ? r.range(0.04, 0.1) * S : knob ? w : r.range(0.12, 0.5) * S, d = (long ? h : r.range(0.03, 0.14) * S);
    const x = r.range(-0.5, 0.5) * Math.max(0, spec.w - w), y = r.range(-0.5, 0.5) * Math.max(0, spec.h - h);
    if (cells.some(c => Math.abs(c[0] - x) < (c[2] + w) / 2 && Math.abs(c[1] - y) < (c[3] + h) / 2)) continue;
    cells.push([x, y, w, h]); placed++;
    const md = piece(knob ? 'knob' : 'greeble', mat, r.pick(tints)); md.parts[0].mat = MT[mat];
    M4.makeScale(w, h, d * 2).setPosition(x, y, 0);
    batch.add(md, new THREE.Matrix4().multiplyMatrices(frame, M4));
  }
}
