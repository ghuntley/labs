// Six neighbourhoods around the kitchens.
import * as THREE from 'three';
import { Kit, MAT, canvasTex, shade, mix, at, group } from './kit.js';

const TAU = Math.PI * 2;

// ------------------------------------------------------------ props
function tree(k, x, z, s, R, c1 = 0x4fae4a, c2 = 0x8fd65a) {
  k.push(x, 0, z, R() * TAU, s);
  k.cyl(0.18, 0.28, 1.6, 0, -0.2, 0, 0x8a5a3a, { seg: 8 });
  k.ball(1.1, 0, 2.1, 0, c1, { c2, ws: 12, hs: 9 });
  k.ball(0.8, 0.7, 1.7, 0.3, c1, { c2, ws: 10, hs: 8 });
  k.ball(0.75, -0.6, 1.8, -0.3, c1, { c2, ws: 10, hs: 8 });
  k.pop();
}
function bush(k, x, z, s, c = 0x4fae4a) { k.ball(0.5 * s, x, 0.25 * s, z, c, { c2: mix(c, 0xc8f08a, 0.5), sy: 0.8, ws: 10, hs: 7 }); k.ball(0.35 * s, x + 0.4 * s, 0.2 * s, z + 0.1, c, { c2: mix(c, 0xc8f08a, 0.5), ws: 8, hs: 6 }); }
function plant(k, x, y, z, s = 1) {
  k.push(x, y, z, 0, s);
  k.cyl(0.25, 0.18, 0.4, 0, 0, 0, 0xd8784a, { seg: 10 });
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; k.ball(0.2, Math.cos(a) * 0.15, 0.65, Math.sin(a) * 0.15, 0x3f9a4a, { sx: 0.5, sy: 1.6, sz: 0.9, ry: -a, rz: -0.5, c2: 0x8fd65a, ws: 8, hs: 6 }); }
  k.pop();
}
function cardboard(k, x, y, z, s, r) { k.push(x, y, z, r, s); k.box(0.8, 0.6, 0.6, 0, 0, 0, 0xc8955a, 0.03); k.box(0.82, 0.61, 0.14, 0, 0.002, 0, 0xe0c090, 0.01); k.pop(); }
function monitor(k, g, x, y, z, ry, col = 0x5ad8ff, s = 1) {
  for (const q of [k, g]) q.push(x, y, z, ry, s);
  k.box(0.3, 0.04, 0.2, 0, 0, 0, 0x3a3e4a, 0.01); k.box(0.06, 0.2, 0.06, 0, 0, -0.03, 0x3a3e4a, 0.01);
  k.box(0.8, 0.5, 0.06, 0, 0.18, 0, 0x2a2e3a, 0.03);
  g.box(0.7, 0.4, 0.02, 0, 0.23, 0.03, shade(col, 0.35), 0);
  for (let i = 0; i < 4; i++) g.box(0.2 + ((i * 37) % 5) * 0.07, 0.04, 0.01, -0.1 + (i % 2) * 0.06, 0.53 - i * 0.08, 0.045, [col, 0xff7ab8, 0x8aff9a, 0xffd23a][i], 0);
  k.pop(); g.pop();
}
function desk(k, g, x, z, ry, col) {
  k.push(x, 0, z, ry); g.push(x, 0, z, ry);
  k.box(1.8, 0.08, 0.9, 0, 0.72, 0, 0xf0e6d8, 0.03);
  for (const s of [-1, 1]) k.box(0.08, 0.72, 0.8, s * 0.8, 0, 0, 0x8a92a0, 0.02);
  monitor(k, g, -0.3, 0.8, -0.2, 0.15, col); monitor(k, g, 0.5, 0.8, -0.15, -0.3, col, 0.8);
  k.box(0.5, 0.03, 0.18, -0.2, 0.8, 0.18, 0x4a4e5a, 0.01);
  k.cyl(0.06, 0.05, 0.12, 0.6, 0.8, 0.2, 0xff5fa2, { seg: 8 });
  // chair
  k.cyl(0.04, 0.04, 0.4, 0, 0, 0.75, 0x3a3e4a, { seg: 6 }); k.box(0.5, 0.1, 0.5, 0, 0.4, 0.75, col, 0.04); k.box(0.5, 0.55, 0.1, 0, 0.5, 0.98, col, 0.04);
  k.pop(); g.pop();
}
function rack(k, g, x, z, ry, R) {
  k.push(x, 0, z, ry); g.push(x, 0, z, ry);
  k.box(1, 2.4, 0.9, 0, 0, 0, 0x2a2e3a, 0.05);
  for (let i = 0; i < 8; i++) {
    k.box(0.84, 0.2, 0.04, 0, 0.2 + i * 0.26, 0.45, 0x3e4454, 0.01);
    for (let j = 0; j < 3; j++) if (R() < 0.75) g.box(0.06, 0.05, 0.02, -0.3 + j * 0.1, 0.28 + i * 0.26, 0.475, [0x3aff8a, 0x5ad8ff, 0xffb020][Math.floor(R() * 3)], 0);
  }
  k.pop(); g.pop();
}
export function rocket(k, x, y, z, s, body = 0xd8dde6, dark = 0x2a2e38) {
  k.push(x, y, z, 0, s);
  k.lathe([[0.9, 0], [1, 0.3], [1, 7], [0.95, 7.8], [0.75, 8.8], [0.45, 9.6], [0.15, 10.1], [0, 10.2]], 0, 0, 0, body, { seg: 20, c2: 0xf4f6fa });
  k.cyl(1.01, 1.01, 0.5, 0, 4.6, 0, dark, { seg: 20 });
  for (let i = 0; i < 6; i++) k.cyl(1.012, 1.012, 0.03, 0, 1 + i * 1.1, 0, shade(body, 0.8), { seg: 20, open: true });
  for (const sd of [-1, 1]) {
    k.slab([[0, 0], [0.8, -0.2], [0.7, 1.2], [0, 2]].map(([a, b]) => [a * sd, b]), 0.12, sd * 0.95, 0.6, 0, dark);
    k.slab([[0, 0], [0.55, 0], [0.4, 0.8], [0, 1.2]].map(([a, b]) => [a * sd, b]), 0.1, sd * 0.8, 7.6, 0, dark);
  }
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; k.cyl(0.2, 0.35, 0.6, Math.cos(a) * 0.45, -0.55, Math.sin(a) * 0.45, 0x3a3a44, { seg: 10 }); }
  k.pop();
}
export function carGeo(color, kind = 0) {
  const k = new Kit();
  if (kind === 3) { // angular truck
    k.slab([[-1.1, 0.25], [1.1, 0.25], [1.1, 0.6], [-0.1, 0.95], [-1.1, 0.65]], 0.9, 0, 0, 0, 0xc0c6d0, { bev: 0.03 });
    k.slab([[-0.6, 0.72], [-0.1, 0.9], [0.5, 0.74]], 0.96, 0, 0, 0, 0x2a3040, { bev: 0.01 });
    k.box(0.04, 0.05, 0.8, 1.13, 0.55, 0, 0xffffff, 0);
  } else {
    k.box(1.9, 0.42, 0.92, 0, 0.2, 0, color, 0.16, { seg: 2 });
    k.ball(0.5, -0.1, 0.6, 0, 0x2a3448, { sx: 1.25, sy: 0.62, sz: 0.82, c2: 0x5a7090 });
    k.box(0.7, 0.06, 0.6, -0.15, 0.86, 0, color, 0.03);
    if (kind === 0) { k.box(0.3, 0.14, 0.4, -0.15, 0.9, 0, 0xffffff, 0.04); k.box(0.32, 0.05, 0.42, -0.15, 0.94, 0, 0x2a2a30, 0.01); }
    for (const s of [-1, 1]) { k.box(0.06, 0.1, 0.22, 0.94, 0.42, s * 0.28, 0xfff6c0, 0.02); k.box(0.06, 0.08, 0.24, -0.95, 0.44, s * 0.28, 0xff3a3a, 0.02); }
  }
  for (const sx of [-0.62, 0.62]) for (const s of [-1, 1]) { k.rod(0.22, 0.16, sx, 0.22, s * 0.44, 0x22242a, { rx: Math.PI / 2, seg: 12 }); k.rod(0.12, 0.18, sx, 0.22, s * 0.44, 0xb8c0cc, { rx: Math.PI / 2, seg: 8 }); }
  return k.geo();
}
function lamp(k, g, x, z, ry = 0) {
  k.push(x, 0, z, ry); g.push(x, 0, z, ry);
  k.cyl(0.07, 0.1, 3.2, 0, 0, 0, 0x3a4454, { seg: 8 });
  k.tube([[0, 3.1, 0], [0.1, 3.5, 0], [0.6, 3.5, 0]], 0.06, 0x3a4454);
  k.cone(0.3, 0.25, 0.6, 3.3, 0, 0x3a4454, { seg: 10 });
  g.ball(0.14, 0.6, 3.28, 0, 0xffe8a0);
  k.pop(); g.pop();
}
function building(k, g, x, z, w, h, d, col, R, lit = 0.5) {
  k.box(w, h, d, x, -0.5, z, col, 0.1);
  k.box(w + 0.2, 0.3, d + 0.2, x, h - 0.6, z, shade(col, 0.8), 0.05);
  for (let yy = 0.8; yy < h - 1.4; yy += 1.3) for (let xx = -w / 2 + 0.7; xx < w / 2 - 0.4; xx += 1.1) {
    const on = R() < lit;
    (on ? g : k).box(0.6, 0.75, 0.05, x + xx, yy, z + d / 2, on ? mix(0xffd88a, 0xfff4d0, R()) : shade(col, 0.6), 0);
  }
}
function rock(k, x, y, z, s, col, R) { k.add(rockGeo(), col, { x, y, z, sx: s * (0.8 + R() * 0.6), sy: s * (0.5 + R() * 0.5), sz: s, ry: R() * 6, flat: true, c2: mix(col, 0xffc090, 0.3) }); }
let _rock; const rockGeo = () => (_rock ??= new THREE.DodecahedronGeometry(1, 0));
function barrel(k, x, z, col) { k.cyl(0.35, 0.35, 0.95, x, 0, z, col, { seg: 12 }); for (const y of [0.25, 0.65]) k.cyl(0.37, 0.37, 0.06, x, y, z, shade(col, 0.7), { seg: 12 }); }
function shelf(k, x, z, ry, R, w = 2.4) {
  k.push(x, 0, z, ry);
  for (const s of [-1, 1]) k.box(0.08, 2.2, 0.5, s * w / 2, 0, 0, 0x6a7080, 0.02);
  for (let i = 0; i < 4; i++) {
    k.box(w, 0.06, 0.5, 0, 0.2 + i * 0.6, 0, 0xa8b0bc, 0.02);
    if (i < 3) for (let j = 0; j < w / 0.5 - 0.5; j++) if (R() < 0.8) { const c = [0xe8604a, 0x3a8aff, 0xffc21a, 0x5ab86a, 0xc8955a][Math.floor(R() * 5)]; const h = 0.2 + R() * 0.25; if (R() < 0.5) k.box(0.36, h, 0.34, -w / 2 + 0.35 + j * 0.5, 0.26 + i * 0.6, 0, c, 0.03); else k.cyl(0.14, 0.14, h, -w / 2 + 0.35 + j * 0.5, 0.26 + i * 0.6, 0, c, { seg: 10 }); }
  }
  k.pop();
}
// A little round helper bot.
function botGeo(col) {
  const k = new Kit();
  k.ball(0.3, 0, 0, 0, 0xf4f6fa, { sy: 0.9 });
  k.ball(0.24, 0, 0.02, 0.12, 0x22283a, { sy: 0.7 });
  for (const s of [-1, 1]) k.ball(0.05, s * 0.09, 0.04, 0.35, col, { sy: 1.3, sz: 0.5 });
  k.cyl(0.015, 0.015, 0.15, 0, 0.25, 0, 0x8a92a0, { seg: 5 }); k.ball(0.05, 0, 0.42, 0, col);
  for (const s of [-1, 1]) k.ball(0.08, s * 0.34, -0.08, 0, col);
  return k.geo();
}
function diner(k, x, z, ry, R) { // background customer
  const shirt = [0xe8604a, 0x3a8aff, 0xffc21a, 0x5ab86a, 0xb45aff, 0xff8a3a][Math.floor(R() * 6)], skin = [0xffdcc4, 0xe8b48c, 0xb87a54, 0x8a5a3a][Math.floor(R() * 4)], hair = [0x2a1a14, 0x6a4a2a, 0xd8a850, 0x1a1a1a][Math.floor(R() * 4)];
  k.push(x, 0, z, ry);
  k.box(0.5, 0.45, 0.5, 0, 0, 0, 0x8a5a3a, 0.04);
  k.ball(0.26, 0, 0.72, 0, shirt, { sy: 1.15, ws: 10, hs: 8 });
  k.ball(0.27, 0, 1.2, 0, skin, { ws: 12, hs: 9 });
  k.ball(0.29, 0, 1.27, -0.06, hair, { sy: 0.85, ws: 10, hs: 8 });
  for (const s of [-1, 1]) k.ball(0.035, s * 0.1, 1.2, 0.25, 0x221a1a, { ws: 6, hs: 4 });
  k.pop();
}
function table(k, x, z, R, cloth = 0xffffff) {
  k.cyl(0.08, 0.12, 0.7, x, 0, z, 0x5a4a44, { seg: 8 });
  k.cyl(0.7, 0.7, 0.08, x, 0.7, z, cloth, { seg: 16 });
  k.cyl(0.2, 0.16, 0.04, x - 0.25, 0.78, z, 0xffffff, { seg: 10 }); k.ball(0.1, x - 0.25, 0.84, z, 0xe8a24a, { sy: 0.6, ws: 8, hs: 6 });
  k.cyl(0.2, 0.16, 0.04, x + 0.25, 0.78, z + 0.1, 0xffffff, { seg: 10 }); k.ball(0.1, x + 0.25, 0.84, z + 0.1, 0x6cc04a, { sy: 0.6, ws: 8, hs: 6 });
  diner(k, x - 1.05, z, Math.PI / 2, R); diner(k, x + 1.05, z, -Math.PI / 2, R);
}

function textPlane(W, own, lines, o = {}) {
  const { w = 512, h = 256, bg = '#2a3a34', fg = '#fff', font = 'Lilita', size = 64, border = '#8a5a3a', width = 3 } = o;
  const t = own(canvasTex(w, h, c => {
    c.fillStyle = border; c.beginPath(); c.roundRect(0, 0, w, h, 24); c.fill();
    c.fillStyle = bg; c.beginPath(); c.roundRect(12, 12, w - 24, h - 24, 14); c.fill();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    lines.forEach((l, i) => {
      const [txt, col, sz] = Array.isArray(l) ? l : [l, fg, size];
      c.fillStyle = col ?? fg; c.font = `${font === 'Lilita' ? '' : '800 '}${sz ?? size}px ${font}, sans-serif`;
      c.fillText(txt, w / 2, h * (i + 0.5) / lines.length * 0.86 + h * 0.07, w - 50);
    });
  }));
  const m = new THREE.Mesh(own(new THREE.PlaneGeometry(width, width * h / w)), own(new THREE.MeshBasicMaterial({ map: t, transparent: true })));
  W.root.add(m);
  return m;
}
function ground(W, own, col, y = -0.02, size = 120, col2) {
  const g = own(new THREE.CircleGeometry(size / 2, 40).rotateX(-Math.PI / 2));
  const m = new THREE.Mesh(g, own(new THREE.MeshLambertMaterial({ color: col })));
  m.position.set(W.cx, y, W.cz); m.receiveShadow = true; W.root.add(m);
  return m;
}
function skyDome(W, own, top, mid, bot) {
  const g = own(new THREE.SphereGeometry(90, 24, 16));
  const c = [], a = new THREE.Color(top), b = new THREE.Color(mid), d = new THREE.Color(bot), t = new THREE.Color();
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 90; if (y > 0) t.copy(b).lerp(a, Math.min(1, y * 1.8)); else t.copy(b).lerp(d, Math.min(1, -y * 4)); c.push(t.r, t.g, t.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  const m = new THREE.Mesh(g, own(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })));
  m.position.set(W.cx, 0, W.cz); m.renderOrder = -10; W.root.add(m);
}
function floater(W, own, geo, x, y, z, amp = 0.2, sp = 1.5, ph = 0) {
  const m = new THREE.Mesh(geo, MAT.char); m.position.set(x, y, z); m.castShadow = true; W.root.add(m);
  W.anim.push(t => { m.position.y = y + Math.sin(t * sp + ph) * amp; m.rotation.y = Math.sin(t * 0.7 + ph) * 0.6; });
  return m;
}

// ------------------------------------------------------------ themes
export const THEMES = {
  garage: { floor: ['#e6c79a', '#dcb98a', '#b8946a'], floorKind: 'wood', mat: [0x3f7f7a, 0x5aa098], body: 0x3f8f8a, door: 0x52aaa2, top: 0xf0d2a0, handle: 0xfff0d0, accent: 0xff6a4a,
    bg: 0x9fd4f0, sky: [0x4a9ae8, 0xbfe6ff, 0x8ac07a], hemi: [0xe8f4ff, 0x8a7058, 1.5], sun: [0xfff0d8, 2.4], fog: [0xbfe6ff, 40, 90],
    prop: (k) => k.box(0.9, 1, 0.9, 0, 0, 0, 0xc8955a) },
  office: { floor: ['#c99a6a', '#bd8e60', '#9a7048'], floorKind: 'wood', mat: [0x6a6a88, 0x8484a0], body: 0x5a5f8a, door: 0x7076a8, top: 0xf4f1ec, handle: 0xffc531, accent: 0xff5fa2,
    bg: 0x2a3050, sky: [0x1a2a5a, 0xf0a080, 0x3a3050], hemi: [0xeef0ff, 0x6a5a70, 1.55], sun: [0xffe8d0, 2.2], fog: [0x8a7aa0, 45, 100],
    prop: (k) => k.box(0.9, 1, 0.9, 0, 0, 0, 0x888888) },
  factory: { floor: ['#8d96a3', '#858e9b', '#6c7480'], floorKind: 'plate', body: 0xc8402e, door: 0xe0553e, top: 0xd8dde4, handle: 0x2a2e38, accent: 0xffb020, serveBody: 0x4a505e,
    bg: 0x30343e, sky: [0x2a2e38, 0x4a505e, 0x30343e], hemi: [0xf0f4ff, 0x5a5048, 1.6], sun: [0xfff4e4, 2.3], fog: [0x3a3e48, 35, 80],
    prop: (k, g, t) => {
      k.box(0.96, 1.1, 0.96, 0, 0, 0, 0xffb020, 0.08);
      k.box(1.0, 0.16, 1.0, 0, 0.1, 0, 0x2a2e38, 0.03);
      k.box(0.7, 0.5, 0.7, 0, 1.1, 0, 0x4a505e, 0.06);
      g.box(0.5, 0.12, 0.72, 0, 1.3, 0, t.x < 6 ? 0x3aff8a : 0xff5a3a, 0.02);
      g.box(0.72, 0.12, 0.5, 0, 1.3, 0, t.x < 6 ? 0x3aff8a : 0xff5a3a, 0.02);
      k.cyl(0.15, 0.2, 0.3, 0, 1.6, 0, 0x8a92a0, { seg: 10 });
    } },
  street: { floor: ['#f0e2c8', '#e0a888', '#b8a890'], floorKind: 'check', body: 0xe8a030, door: 0xf4b848, top: 0xfff4e0, handle: 0x8a4a2a, accent: 0x2ab8a0,
    bg: 0xf0b890, sky: [0x5a7ad8, 0xffc8a0, 0x8a7a80], hemi: [0xfff0e8, 0x7a6878, 1.5], sun: [0xffdcb0, 2.5], fog: [0xf0c0a8, 40, 95],
    prop: (k) => k.box(0.9, 1, 0.9, 0, 0, 0, 0x888888) },
  barge: { floor: ['#7d8794', '#77818e', '#5c6470'], floorKind: 'plate', body: 0x2f6fb8, door: 0x4a8ad0, top: 0xeef2f6, handle: 0xffc21a, accent: 0xff7a2a, gate: 0xa8b0bc, serveBody: 0x3a4454,
    bg: 0x3a8ad0, sky: [0x2a7ae0, 0xc8ecff, 0x2a7ab8], hemi: [0xe0f4ff, 0x4a6a8a, 1.55], sun: [0xfff4e0, 2.5], fog: [0xbfe4ff, 45, 110],
    prop: (k) => k.box(0.9, 1, 0.9, 0, 0, 0, 0x888888) },
  mars: { floor: ['#d8d0c8', '#cfc6bd', '#b0a59c'], floorKind: 'plate', body: 0xe8e4e0, door: 0xd86a3a, top: 0x6a7080, handle: 0xffffff, accent: 0xff7a2a, gate: 0x9aa0ac, serveBody: 0x8a8f9a,
    bg: 0xd8885a, sky: [0x8a4a5a, 0xf0b088, 0xb85a3a], hemi: [0xfff0e4, 0x8a4a3a, 1.5], sun: [0xfff0e0, 2.4], fog: [0xe8a080, 40, 100],
    prop: (k) => k.box(0.9, 1, 0.9, 0, 0, 0, 0x888888) },
};

function plinth(k, W, col, depth = 0.6, pad = 0.15, lip) {
  for (const I of W.islands) {
    const w = I.x1 - I.x0, d = I.z1 - I.z0, x = (I.x0 + I.x1) / 2, z = (I.z0 + I.z1) / 2;
    k.box(w + pad * 2, depth, d + pad * 2, x, -depth - 0.005, z, col, 0.06);
    if (lip) k.box(w + pad * 2 + 0.06, 0.1, d + pad * 2 + 0.06, x, -0.14, z, lip, 0.04);
  }
}

export function scenery(K, W, k, g, R, q, own) {
  const w = K.w, h = K.h, th = W.th;
  W.cx = w / 2; W.cz = h / 2;
  skyDome(W, own, ...th.sky);
  const S = BUILD[K.L.theme];
  S(K, W, k, g, R, q, own, w, h);
}

const BUILD = {
  garage(K, W, k, g, R, q, own, w, h) {
    ground(W, own, 0x7cc060, -0.05);
    k.box(w + 3, 0.1, h + 2.5, w / 2, -0.12, h / 2, 0xb8b0a4, 0.04);
    k.box(5, 0.06, 20, w / 2, -0.1, h + 11, 0xa8a094, 0.02);
    // back wall with an open roller door
    k.box(w + 3, 3.6, 0.4, w / 2, 0, -1.6, 0xf0dcc0, 0.05);
    k.box(w + 3.1, 0.5, 0.45, w / 2, 0, -1.6, 0xc87a5a, 0.04);
    k.box(w + 3.6, 0.35, 1.2, w / 2, 3.6, -1.7, 0xb8503a, 0.08);
    for (const s of [-1, 1]) k.box(0.4, 3.6, 5, s < 0 ? -1.7 : w + 1.7, 0, 0.7, 0xe8d0b0, 0.05);
    // pegboard + tools
    k.box(3, 1.4, 0.06, 2.2, 1.3, -1.38, 0xc8955a, 0.02);
    for (let i = 0; i < 7; i++) { k.box(0.08, 0.5 + (i % 3) * 0.15, 0.06, 1.1 + i * 0.36, 1.6, -1.33, [0xe8452c, 0x3a8aff, 0x8a92a0, 0xffc21a][i % 4], 0.02); k.box(0.22, 0.14, 0.08, 1.1 + i * 0.36, 2.15 + (i % 3) * 0.1, -1.32, 0x8a92a0, 0.02); }
    const wb = textPlane(W, own, [['ROADMAP', '#e8452c', 60], ['v0.1  chop onion', '#2a3a5a', 44], ['v1.0  serve soup', '#2a3a5a', 44], ['v2.0  lunch on Mars', '#2a8a4a', 44]], { bg: '#fbfbf6', border: '#a8b0bc', font: 'Nunito', w: 512, h: 300, width: 3 });
    wb.position.set(6.5, 1.9, -1.38);
    shelf(k, 10.6, -1.1, 0, R, 2.6);
    // string lights
    for (let i = 0; i <= 26; i++) { const x = -1 + i * (w + 2) / 26; g.ball(0.07, x, 3.25 - Math.abs(Math.sin(i / 26 * Math.PI * 3)) * 0.3, -1.3, [0xffd23a, 0xff7a6a, 0x7ad8ff, 0x9aff8a][i % 4]); }
    // left: workbench with old computer, boxes
    k.push(-3.6, 0, 4.5, Math.PI / 2); g.push(-3.6, 0, 4.5, Math.PI / 2);
    k.box(2.2, 0.1, 1, 0, 0.75, 0, 0xa87a4a); for (const s of [-1, 1]) k.box(0.1, 0.75, 0.9, s, 0, 0, 0x6a4a2a);
    k.box(0.7, 0.6, 0.6, -0.3, 0.85, -0.1, 0xe8dcc0, 0.06); g.box(0.5, 0.38, 0.02, -0.3, 0.98, 0.2, 0x2a6a4a, 0); g.box(0.3, 0.05, 0.01, -0.35, 1.2, 0.215, 0x8aff9a, 0); g.box(0.2, 0.05, 0.01, -0.4, 1.1, 0.215, 0x8aff9a, 0);
    k.box(0.6, 0.05, 0.22, -0.3, 0.85, 0.35, 0xd8ccb0, 0.02);
    for (let i = 0; i < 4; i++) k.box(0.6, 0.07, 0.6, 0.6, 0.85 + i * 0.075, 0, i % 2 ? 0xf4f0e8 : 0xe8dcc8, 0.01, { ry: i * 0.3 });
    k.pop(); g.pop();
    cardboard(k, -3, 0, 7, 1.1, 0.3); cardboard(k, -3.1, 0.66, 7, 0.8, -0.2); cardboard(k, -4.2, 0, 6.6, 1, 0.8);
    // right: diners in the yard, a parked roadster
    table(k, w + 3.4, 3, R, 0xffe0d0); table(k, w + 3.6, 6.2, R, 0xffe0d0);
    const car = new THREE.Mesh(own(carGeo(0xd8202a, 1)), MAT.char); car.position.set(-4.5, -0.05, 10.5); car.rotation.y = 0.5; car.scale.setScalar(1.5); car.castShadow = true; W.root.add(car);
    for (let i = 0; i < 14; i++) { const a = Math.PI * (0.95 + i / 13 * 1.1); tree(k, w / 2 + Math.cos(a) * (15 + R() * 6), 4 + Math.sin(a) * (10 + R() * 5), 1.2 + R() * 0.8, R); }
    tree(k, -8, 3, 1.5, R); tree(k, w + 8.5, 1, 1.6, R); tree(k, w + 9, 9, 1.3, R); tree(k, -9, 8, 1.2, R);
    for (let i = 0; i < 16; i++) { const x = -10 + R() * (w + 20), z = h + 2 + R() * 6; if (Math.abs(x - w / 2) > 3.5) bush(k, x, z, 0.8 + R() * 0.6); }
    for (let i = 0; i < 40; i++) { const x = -12 + R() * (w + 24), z = -2 + R() * 18; if (x > -2 && x < w + 2 && z < h + 1.5) continue; k.ball(0.08, x, 0.02, z, [0xffffff, 0xffd23a, 0xff8ab8][i % 3], { ws: 6, hs: 4 }); }
    // fence
    for (let i = 0; i < 12; i++) for (const s of [-1, 1]) k.box(0.5, 1.1, 0.1, s < 0 ? -2.5 - i * 0.7 : w + 2.5 + i * 0.7, 0, -1.6, 0xfff4e4, 0.03);
    for (const s of [-1, 1]) k.box(8.5, 0.12, 0.08, s < 0 ? -6.3 : w + 6.3, 0.6, -1.68, 0xf0e0c8, 0.02);
    plant(k, -0.9, 0, -0.8, 1.2); plant(k, w + 0.9, 0, -0.8, 1.2);
    // a hand-built server rack and a stack of pizza boxes by the wall
    k.push(-0.9, 0, 1.2, Math.PI / 2, 0.6); g.push(-0.9, 0, 1.2, Math.PI / 2, 0.6); rack(k, g, 0, 0, 0, R); k.pop(); g.pop();
    for (let i = 0; i < 5; i++) k.box(0.6, 0.07, 0.6, -0.8, i * 0.075, h - 0.6, i % 2 ? 0xf4f0e8 : 0xe0c8a0, 0.01, { ry: i * 0.4 });
    cardboard(k, w + 1.0, 0, h + 0.3, 0.9, 0.4);
    for (let i = 0; i < 9; i++) k.box(0.9, 0.04, 0.5, 0.6 + i * 1.35, -0.06, h + 1.7, 0xcfc6b8, 0.02);
  },

  office(K, W, k, g, R, q, own, w, h) {
    ground(W, own, 0x4a5070, -0.06);
    k.box(w + 16, 0.1, h + 12, w / 2, -0.12, h / 2 + 2, 0x6a7090, 0.02);
    plinth(k, W, 0x8a6040, 0.2, 0.1);
    // window wall with skyline
    k.box(w + 24, 1, 0.4, w / 2, 0, -3, 0x3a4060, 0.04);
    for (let x = -10; x <= w + 10; x += 3.5) k.box(0.2, 8, 0.3, x, 0, -3, 0x2a2e48, 0.03);
    k.box(w + 24, 0.3, 0.4, w / 2, 5, -3, 0x2a2e48, 0.03);
    for (let i = 0; i < 26; i++) building(k, g, -30 + i * 3 + R() * 2, -14 - R() * 18, 2.5 + R() * 2, 4 + R() * 12, 3, [0x4a4a7a, 0x5a5488, 0x3e4a70][i % 3], R, 0.45);
    // desks
    const cols = [0x5ad8ff, 0xff7ab8, 0x8aff9a, 0xffb020];
    for (let i = 0; i < 3; i++) { desk(k, g, -3.2, 0.5 + i * 3, Math.PI / 2, cols[i]); desk(k, g, -6.5, 1 + i * 3, Math.PI / 2, cols[(i + 1) % 4]); }
    for (let i = 0; i < 4; i++) rack(k, g, 0.2 + i * 1.1, -2.3, 0, R);
    const sign = textPlane(W, own, [['PRs merged today', '#aab4d8', 40], ['1,337', '#8aff9a', 110], ['revert rate: 0.0%', '#ff7ab8', 34]], { bg: '#161a2e', border: '#3a4060', font: 'Nunito', w: 512, h: 280, width: 3.2 });
    sign.position.set(7, 1.9, -2.6);
    k.box(3.4, 2, 0.15, 7, 0.9, -2.7, 0x2a2e48, 0.05); k.box(0.3, 1, 0.3, 7, 0, -2.75, 0x2a2e48);
    const memo = textPlane(W, own, [['useMemo(soup)', '#5ad8ff', 54], ['// do not re-boil', '#8a92b8', 36]], { bg: '#161a2e', border: '#3a4060', font: 'Nunito', w: 512, h: 200, width: 3 });
    memo.position.set(11.6, 1.8, -2.6); k.box(3.2, 1.4, 0.15, 11.6, 1.1, -2.7, 0x2a2e48, 0.05); k.box(0.3, 1.2, 0.3, 11.6, 0, -2.75, 0x2a2e48);
    // lounge on the right
    k.cyl(2.6, 2.6, 0.03, w + 3.8, -0.02, 4, 0xff8ab8, { seg: 28 });
    table(k, w + 3.6, 2.8, R); table(k, w + 3.8, 5.6, R);
    k.box(1, 0.5, 3, w + 7, 0, 4, 0x3ab8a8, 0.15); k.box(0.35, 1.1, 3, w + 7.5, 0, 4, 0x2aa898, 0.15);
    for (const [x, z] of [[-1, -1.5], [w + 1, -1.5], [-1.2, h + 1], [w + 1.2, h + 1], [4.8, -2.3], [14.5, -2.2]]) plant(k, x, 0, z, 1.5);
    // beanbags
    k.ball(0.7, 2, 0.3, h + 2.6, 0xffb020, { sy: 0.6 }); k.ball(0.7, 4, 0.3, h + 3, 0xb45aff, { sy: 0.6 });
    // helper bots: a little swarm
    const bg = own(botGeo(0x5ad8ff)), bg2 = own(botGeo(0xff7ab8));
    for (let i = 0; i < 6; i++) floater(W, own, i % 2 ? bg : bg2, i < 3 ? -2 - i * 1.8 : w + 1.5 + (i - 3) * 1.8, 2.2 + (i % 2) * 0.5, i < 3 ? 1.5 + i * 2.6 : -0.5 + (i - 3) * 4, 0.2, 2, i);
  },

  factory(K, W, k, g, R, q, own, w, h) {
    ground(W, own, 0x555a64, -0.04);
    for (let i = -12; i < w + 12; i += 1) { k.box(0.5, 0.02, 0.25, i, -0.04, h + 0.8, 0xffb020, 0); k.box(0.5, 0.02, 0.25, i + 0.5, -0.04, h + 0.8, 0x2a2e38, 0); }
    k.box(w + 40, 12, 0.5, w / 2, 0, -6, 0xd8dce4, 0.05);
    k.box(w + 40, 1.2, 0.6, w / 2, 0, -6, 0xc8402e, 0.05);
    for (let x = -14; x < w + 16; x += 5) { k.box(0.5, 12, 0.6, x, 0, -5.6, 0x8a92a0, 0.05); g.box(3, 1.2, 0.05, x + 2.5, 5, -5.72, 0xcfe8ff, 0); }
    const sign = textPlane(W, own, [['PRODUCTION', '#ffffff', 70], ['burgers per hour: ludicrous', '#ffd23a', 38]], { bg: '#c8402e', border: '#2a2e38', w: 640, h: 200, width: 5.5 });
    sign.position.set(w / 2, 3.4, -5.6);
    // assembly line behind with car bodies
    k.box(w + 40, 0.4, 2.2, w / 2, 0, -3.2, 0x3a3e4a, 0.05);
    const geos = [0xd8202a, 0xf4f6fa, 0x2a5ad8, 0x2a2e38].map((c, i) => own(carGeo(c, i === 3 ? 3 : 1)));
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(geos[i % 4], MAT.char); m.scale.setScalar(1.4); m.castShadow = q > 1; W.root.add(m);
      W.anim.push(t => { m.position.set(((i * 5 + t * 0.8) % 45) - 15, 0.4, -3.2); });
    }
    // robot arms
    const arm = (x, z, ph, flip) => {
      k.cyl(0.5, 0.6, 0.5, x, 0, z, 0x3a3e4a, { seg: 12 });
      const a = own(new Kit().ball(0.35, 0, 0, 0, 0xe8452c).box(0.35, 1.6, 0.35, 0, 0, 0, 0xff6a3a, 0.1).ball(0.28, 0, 1.6, 0, 0x3a3e4a).geo());
      const b = own(new Kit().box(0.28, 1.4, 0.28, 0, 0, 0, 0xff6a3a, 0.08).box(0.5, 0.2, 0.3, 0, 1.4, 0, 0x3a3e4a, 0.05).box(0.08, 0.3, 0.2, -0.18, 1.55, 0, 0xc8d0da, 0.02).box(0.08, 0.3, 0.2, 0.18, 1.55, 0, 0xc8d0da, 0.02).geo());
      const base = at(group(), x, 0.6, z), j1 = group(new THREE.Mesh(a, MAT.main)), j2 = at(group(new THREE.Mesh(b, MAT.main)), 0, 1.6, 0);
      j1.children[0].castShadow = j2.children[0].castShadow = true;
      j1.add(j2); base.add(j1); W.root.add(base);
      W.anim.push(t => { base.rotation.y = flip + Math.sin(t * 0.9 + ph) * 0.9; j1.rotation.z = -0.4 + Math.sin(t * 1.8 + ph) * 0.25; j2.rotation.z = -1.5 + Math.sin(t * 1.8 + ph + 1) * 0.4; });
    };
    arm(-2.2, 1.5, 0, 0); arm(-2.4, 6, 2, 0.5); arm(w + 2.4, 7.5, 4, Math.PI);
    // battery stacks and crates
    for (let i = 0; i < 4; i++) { k.box(1.4, 2.2, 0.8, -5.5, 0, i * 2.2, 0xf0f2f6, 0.1); g.box(0.05, 1.4, 0.1, -4.78, 0.4, i * 2.2, 0x3aff8a, 0); }
    for (let i = 0; i < 6; i++) cardboard(k, w + 4.5 + (i % 2), Math.floor(i / 4) * 0.72, 0.5 + (i % 4 >> 1) * 1.1 + 7, 1.2, R());
    barrel(k, -1.5, h + 1.8, 0x3a8aff); barrel(k, -2.3, h + 2.2, 0xe8452c); barrel(k, w + 1, -1, 0xffb020);
    table(k, w + 3.5, 3.6, R, 0xd8dde4);
    // pallets and floor markings
    for (const [x, z] of [[1, h + 2.2], [5, h + 2.6], [10, h + 2.2], [w + 5, 0]]) { k.box(1.6, 0.15, 1.2, x, 0, z, 0xb88a5a, 0.02); cardboard(k, x - 0.35, 0.15, z, 1, 0.1); cardboard(k, x + 0.4, 0.15, z + 0.1, 0.9, -0.2); }
    for (let i = 0; i < 8; i++) k.box(0.12, 0.02, 1, -1 - 0, -0.04, i * 1.2 - 0.5, 0xf0f0f0, 0);
  },

  street(K, W, k, g, R, q, own, w, h) {
    ground(W, own, 0x9a948e, -0.3);
    plinth(k, W, 0xc8c0b4, 0.4, 0.0, 0xe0d8cc);
    const rx = K.lanes[0].x;
    k.box(60, 0.4, 120, rx - 30, -0.43, h / 2, 0xc4b4a8, 0.02); k.box(60, 0.4, 120, rx + 32, -0.43, h / 2, 0xc4b4a8, 0.02);
    for (const s of [-1, 1]) {
      const ex = s < 0 ? rx : rx + 2;
      k.box(0.25, 0.06, 120, ex + s * 0.125, -0.04, h / 2, 0xe8e0d8, 0.01);
      for (let z = -20; z < 30; z += 1.5) k.box(16, 0.01, 0.04, ex + s * 8.3, -0.03, z, 0xa89890, 0);
      for (let i = 1; i < 10; i++) k.box(0.04, 0.01, 50, ex + s * i * 1.5, -0.03, 5, 0xa89890, 0);
    }
    k.box(2, 0.3, 120, rx + 1, -0.31, h / 2, 0x44464f, 0);
    for (let z = -50; z < 60; z += 2) k.box(0.1, 0.02, 1, rx + 1, -0.01, z, 0xffd23a, 0);
    for (let z = 2; z < h - 2; z += 0.7) for (const o of [0.5, 1.5]) k.box(0.7, 0.02, 0.35, rx + o, -0.01, z + 0.3, 0xd8d8d8, 0);
    for (const s of [0.04, 1.96]) k.box(0.06, 0.02, 120, rx + s, -0.01, 0, 0xd8d8d8, 0);
    // buildings
    const pal = [0xe88a6a, 0x6aa8c8, 0xf0c060, 0x9a7ac8, 0x6ac0a0, 0xe87a9a];
    let x = -22;
    for (let i = 0; x < w + 22; i++) {
      const bw = 3.5 + R() * 2.5;
      if (x + bw > rx - 0.8 && x < rx + 2.8) { x = rx + 3; continue; }
      const bh = 4 + R() * 6, col = pal[i % pal.length];
      building(k, g, x + bw / 2, -6.5 - R(), bw - 0.2, bh, 4, col, R, 0.35);
      for (let j = 0; j < 6; j++) k.cbox(bw / 6, 0.08, 1.2, x + (j + 0.5) * bw / 6, 2.3, -3.9 + 0.4 - 0.6, j % 2 ? 0xffffff : shade(col, 0.7), 0.02, { rx: 0.35 });
      x += bw;
    }
    for (let i = 0; i < 16; i++) { const bx = -30 + i * 5; if (Math.abs(bx - rx) > 4) building(k, g, bx, -22 - R() * 10, 4, 10 + R() * 14, 4, 0x8a86b0, R, 0.3); }
    const sign = textPlane(W, own, [['FULL SELF SERVING', '#2a1a3a', 62]], { bg: '#ffd23a', border: '#2a1a3a', w: 640, h: 110, width: 5 });
    sign.position.set(rx + 5.2, 2.3, -2.6); sign.scale.setScalar(0.8); k.box(0.15, 2.2, 0.15, rx + 3.6, 0, -2.7, 0x3a4454); k.box(0.15, 2.2, 0.15, rx + 6.8, 0, -2.7, 0x3a4454);
    lamp(k, g, rx - 0.6, -6, 0); lamp(k, g, rx + 2.6, -8, Math.PI);
    for (const [x, z] of [[1, -1.2], [3, -1.3], [5, -1.1]]) { k.box(1.4, 0.5, 0.7, x, 0, z, 0x9a6a4a, 0.05); bush(k, x - 0.3, z, 0.7); k.ball(0.4, x + 0.2, 0.7, z, 0x4fae4a, { c2: 0x9ae06a, ws: 8, hs: 6 }); k.ball(0.35, x - 0.35, 0.65, z, 0x4fae4a, { c2: 0x9ae06a, ws: 8, hs: 6 }); for (let j = 0; j < 4; j++) k.ball(0.09, x - 0.5 + j * 0.33, 1.0 - (j % 2) * 0.1, z + 0.2, [0xff6a8a, 0xffd23a][j % 2], { ws: 6, hs: 4 }); }
    // charging posts and a market stall
    for (let i = 0; i < 3; i++) { k.box(0.4, 1.3, 0.3, -2, 0, 1 + i * 2.5, 0xf4f6fa, 0.1); g.box(0.42, 0.5, 0.12, -2, 0.6, 1 + i * 2.5, 0x3aff8a, 0.02); }
    const parked = new THREE.Mesh(own(carGeo(0x3a8aff, 1)), MAT.char); parked.position.set(-4, 0, 3.5); parked.rotation.y = Math.PI / 2; parked.scale.setScalar(1.5); parked.castShadow = true; W.root.add(parked);
    table(k, w + 3, 2.5, R, 0xfff0d0); table(k, w + 3.2, 5.8, R, 0xfff0d0);
    for (const [tx, tz] of [[w + 3, 2.5], [w + 3.2, 5.8]]) { k.cyl(0.04, 0.04, 2.4, tx, 0, tz, 0xeeeeee, { seg: 6 }); k.cone(1.4, 0.6, tx, 2.2, tz, tz < 4 ? 0xff6a4a : 0x2ab8a0, { seg: 10 }); }
    for (let i = 0; i < 6; i++) { tree(k, -7 - R() * 6, -1 + i * 3, 1 + R() * 0.4, R); tree(k, w + 7 + R() * 6, -1 + i * 3, 1 + R() * 0.4, R); }
    for (let i = 0; i < 5; i++) { bush(k, 0.5 + i * 1.2, h + 2.2, 0.8); bush(k, rx + 3.5 + i * 1.2, h + 2.2, 0.8); }
    // hydrant
    k.cyl(0.18, 0.2, 0.6, rx - 0.7, 0, h + 1, 0xe8352a, { seg: 10 }); k.dome(0.18, rx - 0.7, 0.6, h + 1, 0xe8352a);
  },

  barge(K, W, k, g, R, q, own, w, h) {
    const sea = own(new THREE.PlaneGeometry(160, 160, q > 0 ? 64 : 1, q > 0 ? 64 : 1).rotateX(-Math.PI / 2));
    const mat = own(new THREE.MeshPhongMaterial({ color: 0x1f7ac0, shininess: 90, specular: 0x88bbdd, flatShading: true }));
    const uni = { value: 0 };
    mat.onBeforeCompile = sh => {
      sh.uniforms.uT = uni;
      sh.vertexShader = 'uniform float uT;\nvarying float vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float wv = sin(position.x*0.45+uT*1.3)*0.18 + sin(position.z*0.6+uT*1.1+position.x*0.2)*0.14 + sin((position.x+position.z)*1.3+uT*2.0)*0.05;
        transformed.y += wv; vW = wv;`);
      sh.fragmentShader = 'varying float vW;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb*0.8, vec3(0.35,0.75,0.9), smoothstep(0.05,0.4,vW)*0.6);');
    };
    const water = new THREE.Mesh(sea, mat); water.position.set(w / 2, -1.1, h / 2); water.receiveShadow = true; W.root.add(water);
    W.anim.push(t => { uni.value = t; });
    for (const I of W.islands) {
      const iw = I.x1 - I.x0, id = I.z1 - I.z0, x = (I.x0 + I.x1) / 2, z = (I.z0 + I.z1) / 2;
      const out = I.x0 === 0 ? -0.3 : 0.3;
      k.box(iw + 0.6, 1.6, id + 5, x + out, -1.62, z - 2, 0x2e3440, 0.15);
      k.box(iw + 0.66, 0.25, id + 5.06, x + out, -0.9, z - 2, 0xc8402e, 0.05);
      k.box(iw + 0.5, 0.1, id + 4.9, x + out, -0.11, z - 2, 0x4a525e, 0.03);
      // landing target behind the kitchen
      k.cyl(2, 2, 0.02, x, -0.02, -2.3, 0xf0f0f0, { seg: 32 }); k.cyl(1.8, 1.8, 0.03, x, -0.02, -2.3, 0x4a525e, { seg: 32 });
      for (const s of [-1, 1]) k.cbox(2.6, 0.03, 0.25, x, 0.01, -2.3, 0xf0f0f0, 0, { ry: s * 0.78 });
      for (const sx of [-1, 1]) for (const sz of [-4.2]) { k.box(0.5, 0.5, 0.5, x + sx * (iw / 2), 0, sz, 0xffc21a, 0.06); g.ball(0.12, x + sx * (iw / 2), 0.6, sz, 0xff5a3a); }
    }
    // landed booster on the left barge
    const L = W.islands[0], Rr = W.islands[1] ?? L;
    const bx = (L.x0 + L.x1) / 2;
    k.push(bx, 0.9, -2.4, 0, 0.75);
    k.cyl(0.8, 0.8, 9, 0, 0, 0, 0xf4f4f0, { seg: 18, c2: 0xffffff });
    k.cyl(0.81, 0.81, 2.5, 0, 0, 0, 0x8a8478, { seg: 18, c2: 0xf4f4f0 });
    k.cyl(0.82, 0.82, 1.2, 0, 9, 0, 0x2a2e38, { seg: 18 });
    for (let i = 0; i < 4; i++) { k.push(0, 0, 0, i * Math.PI / 2 + 0.78); k.cbox(0.18, 3, 0.4, 1.5, 0.2, 0, 0x2a2e38, 0.05, { rz: 0.6 }); k.box(0.7, 0.1, 0.7, 1.15, 9.6, 0, 0x5a5e68, 0.02); k.pop(); }
    k.pop();
    // containers and a tug-side diner deck on the right
    const rx = (Rr.x0 + Rr.x1) / 2;
    k.box(2.6, 1.3, 1.3, rx - 1, 0, -3.3, 0xff7a2a, 0.05); k.box(2.6, 1.3, 1.3, rx - 1, 1.3, -3.3, 0x2ab8a0, 0.05); k.box(1.3, 1.3, 2.0, rx + 1.8, 0, -3, 0xe8452c, 0.05);
    const sign = textPlane(W, own, [['OF COURSE I STILL', '#ffffff', 50], ['LOVE PASTA', '#ffd23a', 74]], { bg: '#2e3440', border: '#ffc21a', w: 512, h: 200, width: 3.6 });
    sign.position.set(rx + 0.2, 1.5, -1.0); sign.scale.setScalar(0.8);
    for (const s of [-1.1, 1.1]) k.box(0.1, 1.2, 0.1, rx + 0.2 + s, 0, -1.1, 0x3a3e4a, 0.02);
    // distant ships, buoys, islands, clouds
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI + Math.PI; k.ball(8 + R() * 6, w / 2 + Math.cos(a) * 60, -3, Math.sin(a) * 50 - 5, 0x5a9a6a, { sy: 0.5, c2: 0x8ac07a }); }
    const ck = new Kit(); for (let i = 0; i < 5; i++) ck.ball(2 + (i % 3) * 0.6, i * 2 - 4, (i % 2) * 0.6, 0, 0xffffff, { sy: 0.7, ws: 10, hs: 8 });
    const cg = own(ck.geo()), cm = own(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x8899aa }));
    for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(cg, cm); const x0 = -50 + i * 16, y = 12 + (i % 3) * 4, z = -40 - (i % 4) * 6; W.root.add(m); W.anim.push(t => m.position.set(((x0 + 60 + t * 0.6) % 130) - 60, y, z)); }
    const buoy = own(new Kit().cyl(0.4, 0.5, 0.6, 0, -0.3, 0, 0xe8452c).cyl(0.3, 0.4, 0.4, 0, 0.3, 0, 0xffffff).cone(0.3, 0.6, 0, 0.7, 0, 0xe8452c).geo());
    for (let i = 0; i < 6; i++) { const m = floater(W, own, buoy, i % 2 ? w + 3 + i * 0.7 : -3 - i * 0.7, -1.1, -2 + i * 2.4, 0.15, 1.6, i * 2); m.castShadow = false; }
    // tugboat
    const tk = new Kit(); tk.box(4, 1, 1.8, 0, -0.4, 0, 0xe8452c, 0.4); tk.box(1.6, 1.2, 1.3, -0.3, 0.6, 0, 0xffffff, 0.1); tk.box(1.7, 0.3, 1.35, -0.3, 1.2, 0, 0x2a3448, 0.05); tk.cyl(0.25, 0.3, 1, 0.9, 0.6, 0, 0x2a2e38);
    const tug = new THREE.Mesh(own(tk.geo()), MAT.main); W.root.add(tug);
    W.anim.push(t => { tug.position.set(w + 7, -1 + Math.sin(t * 1.3) * 0.1, 3 + Math.sin(t * 0.1) * 3); tug.rotation.set(Math.sin(t) * 0.04, 1.3, 0); });
    // gulls
    const gull = own(new Kit().ball(0.15, 0, 0, 0, 0xffffff, { sx: 2 }).cbox(0.25, 0.03, 0.7, 0, 0.1, 0.35, 0xf0f0f0, 0.01, { rx: -0.3 }).cbox(0.25, 0.03, 0.7, 0, 0.1, -0.35, 0xf0f0f0, 0.01, { rx: 0.3 }).geo());
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(gull, MAT.main); W.root.add(m); W.anim.push(t => { const a = t * 0.4 + i * 1.7; m.position.set(w / 2 + Math.cos(a) * (10 + i), 4 + i * 0.6, 2 + Math.sin(a) * 6 - 3); m.rotation.y = -a - Math.PI / 2; }); }
  },

  mars(K, W, k, g, R, q, own, w, h) {
    // canyon floor and mesas
    ground(W, own, 0x8a3a24, -6);
    for (const s of [-1, 1]) {
      const edge = s < 0 ? W.islands[0].x1 : W.islands[W.islands.length - 1].x0;
      const cx = edge + s * 40;
      k.box(80, 8, 120, cx, -8.05, 0, 0x9a4028, 0.3, { c2: 0xc8683e });
      for (let z = -30; z < 30; z += 2.2) rock(k, edge + s * 0.3, -1.5 - R() * 3, z + R(), 1.2 + R(), 0xa84a2e, R);
    }
    plinth(k, W, 0x8a8f9a, 0.5, 0.25, 0xe8e4e0);
    for (const I of W.islands) for (const x of [I.x0 + 0.5, I.x1 - 0.5]) for (const z of [I.z0 + 0.5, I.z1 - 0.5]) k.cyl(0.25, 0.35, 1, x, -1.2, z, 0x5a5e68, { seg: 8 });
    // habitat domes
    const glass = own(new THREE.MeshPhongMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.3, shininess: 100, specular: 0xffffff, depthWrite: false }));
    const dome = (x, z, r) => {
      k.cyl(r + 0.2, r + 0.4, 0.6, x, -0.1, z, 0xe8e4e0, { seg: 24 });
      for (let i = 0; i < 6; i++) { const a = i * 2.4; bush(k, x + Math.cos(a) * r * 0.5, z + Math.sin(a) * r * 0.5, 1); }
      k.cyl(0.5, 0.5, 1.5, x, 0.4, z, 0xffffff, { seg: 10 }); g.cyl(0.52, 0.52, 0.2, x, 1.3, z, 0x7ad8ff, { seg: 10 });
      const m = new THREE.Mesh(own(new THREE.SphereGeometry(r, 20, 10, 0, TAU, 0, Math.PI / 2)), glass); m.position.set(x, 0.45, z); W.root.add(m);
      for (let i = 0; i < 4; i++) k.ring(r, 0.05, x, 0.45, z, 0xf4f0ea, { rx: 0, ry: i * Math.PI / 4, arc: Math.PI, ts: 20, rs: 4 });
    };
    dome(-5, -4, 3); dome(1.5, -7, 2.6); dome(w + 5, -5, 3.2);
    k.rod(0.6, 5, -2, 0.6, -5.6, 0xd8d4d0, { rz: Math.PI / 2, ry: 0.45 });
    rocket(k, w + 1, 0.8, -13, 1.5);
    k.box(5, 1, 5, w + 1, -0.2, -13, 0x6a6e78, 0.1);
    // tower
    for (let i = 0; i < 8; i++) k.box(1.4, 0.15, 1.4, w + 4.5, i * 2, -13, 0x4a4e5a, 0.02);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(0.18, 16, 0.18, w + 4.5 + a * 0.65, 0, -13 + b * 0.65, 0x4a4e5a, 0.02);
    for (const s of [-1, 1]) k.box(3.5, 0.3, 0.3, w + 2.6, 11, -13 + s * 1.9 + (s > 0 ? 0 : 0), 0x3a3e4a, 0.05);
    const sign = textPlane(W, own, [['OCCUPY LUNCH', '#ffffff', 84]], { bg: '#d8502a', border: '#3a2230', w: 640, h: 130, width: 4.6 });
    sign.position.set(3.4, 1.7, -2.2); sign.scale.setScalar(0.85);
    for (const s of [-1.5, 1.5]) k.box(0.14, 1.6, 0.14, 3.4 + s, 0, -2.3, 0x8a8f9a, 0.02);
    // solar panels
    for (let i = 0; i < 6; i++) { const x = -4 - (i % 2) * 2.6, z = 1.5 + Math.floor(i / 2) * 2.6; k.cyl(0.08, 0.1, 0.8, x, 0, z, 0x8a8f9a, { seg: 6 }); k.cbox(2.2, 0.08, 1.5, x, 0.9, z, 0x2a4a9a, 0.03, { rx: 0.4 }); for (let j = -1; j <= 1; j++) k.cbox(0.04, 0.1, 1.5, x + j * 0.55, 0.9, z, 0x9ab8e8, 0, { rx: 0.4 }); }
    table(k, w + 3.2, 3.5, R, 0xe8e4e0);
    // rover
    const rv = new Kit(); rv.box(1.6, 0.4, 1, 0, 0.4, 0, 0xf0ece4, 0.08); rv.box(1.4, 0.05, 1.2, -0.1, 0.82, 0, 0x2a4a9a, 0.02); rv.cyl(0.04, 0.04, 0.7, 0.6, 0.8, 0, 0x8a8f9a); rv.box(0.25, 0.2, 0.4, 0.6, 1.45, 0, 0xffffff, 0.04);
    for (const x of [-0.6, 0, 0.6]) for (const s of [-1, 1]) rv.rod(0.25, 0.2, x, 0.25, s * 0.6, 0x3a3a40, { rx: Math.PI / 2 });
    const rover = new THREE.Mesh(own(rv.geo()), MAT.char); rover.castShadow = true; W.root.add(rover);
    W.anim.push(t => { const a = t * 0.25; rover.position.set(w + 6 + Math.cos(a) * 2, 0, 8 + Math.sin(a) * 2); rover.rotation.y = -a - Math.PI / 2; });
    // rocks and mesas
    for (let i = 0; i < 40; i++) { const x = -14 + R() * (w + 28), z = -10 + R() * 26; if ((x > -1 && x < w + 1 && z > -1 && z < h + 1) || (x > 5.5 && x < 10.5)) continue; k.cyl(0.6 + R() * 1.5, 1, 0.02, x, -0.06, z, R() < 0.5 ? 0xb85a36 : 0xd47a4c, { seg: 9 }); }
    for (let i = 0; i < 70; i++) { const x = -25 + R() * (w + 50), z = -25 + R() * 45; if ((x > -1.5 && x < w + 1.5 && z > -1.5 && z < h + 1.5) || (x > 5 && x < 11)) continue; rock(k, x, 0, z, 0.2 + R() * R() * 1.4, 0xb8502e, R); }
    for (let i = 0; i < 12; i++) { const x = -50 + i * 10 + R() * 5, z = -35 - R() * 15, s = 5 + R() * 6; k.cyl(s * 0.7, s, s * 1.4, x, -2, z, 0xa84a2e, { seg: 7, flat: true, c2: 0xe08a5a }); }
    // greenhouse potato patch: the Martian classic
    for (let i = 0; i < 3; i++) { k.box(3, 0.3, 0.8, 2.5, 0, h + 1.8 + i * 1.2, 0x6a4a3a, 0.05); for (let j = 0; j < 6; j++) k.ball(0.2, 1.3 + j * 0.48, 0.4, h + 1.8 + i * 1.2, 0x4fae4a, { ws: 8, hs: 6, c2: 0x8fd65a }); }
    const bg = own(botGeo(0xffa02a));
    floater(W, own, bg, -1.5, 2, 0, 0.2, 2, 0); floater(W, own, bg, w + 1.5, 2.2, 0.5, 0.2, 2, 2);
    // little blue Earth
    const earth = new THREE.Mesh(own(new THREE.SphereGeometry(1.2, 16, 12)), own(new THREE.MeshBasicMaterial({ color: 0x6ab8ff, fog: false })));
    earth.position.set(w / 2 - 25, 30, -70); W.root.add(earth);
  },
};
