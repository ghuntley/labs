import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { rbox, lathe, smoothProfile, tube, merge, mat4, mesh } from './geo.js';
import { materials, boxUV, contactShadow } from './props.js';
import * as TX from './textures.js';
import { TABLE_Y, TABLE_R, SEAT_R, SEATS, SEAT_ANGLES } from './layout.js';
import { rng } from './motion.js';

const RW = 3.6, RD = 3.4, RH = 3.0; // half width (x), half depth (z), height

/** Collects static parts and merges them per material. */
class Batch {
  constructor() { this.parts = new Map(); }
  add(mat, geo, m, color) { if (!this.parts.has(mat)) this.parts.set(mat, []); this.parts.get(mat).push({ geo, m, color }); }
  box(mat, w, h, d, x, y, z, { r = 0, ry = 0, rx = 0, rz = 0, color, uv = 1 } = {}) {
    const g = r > 0 ? rbox(w, h, d, r, 2) : new THREE.BoxGeometry(w, h, d);
    if (mat.map) boxUV(g, uv);
    this.add(mat, g, mat4(x, y, z, rx, ry, rz), color);
  }
  cyl(mat, rt, rb, h, x, y, z, { seg = 20, color, rx = 0, rz = 0, ry = 0 } = {}) { this.add(mat, new THREE.CylinderGeometry(rt, rb, h, seg), mat4(x, y, z, rx, ry, rz), color); }
  build(parent, { cast = false, receive = true } = {}) {
    for (const [mat, list] of this.parts) {
      const m = new THREE.Mesh(merge(list), mat); m.castShadow = cast; m.receiveShadow = receive; m.matrixAutoUpdate = false; parent.add(m);
    }
  }
}

function skyTexture() {
  return TX.canvas(1024, 640, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#1d2b55'); g.addColorStop(0.35, '#5a4a7e'); g.addColorStop(0.58, '#d9776a'); g.addColorStop(0.72, '#ffb56b'); g.addColorStop(1, '#ffd9a0');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    const r = rng(12);
    // sun glow
    const sg = c.createRadialGradient(w * 0.62, h * 0.66, 5, w * 0.62, h * 0.66, 320);
    sg.addColorStop(0, 'rgba(255,240,200,1)'); sg.addColorStop(0.08, 'rgba(255,210,150,.9)'); sg.addColorStop(0.4, 'rgba(255,150,90,.35)'); sg.addColorStop(1, 'rgba(255,120,90,0)');
    c.fillStyle = sg; c.fillRect(0, 0, w, h);
    // clouds
    for (let i = 0; i < 46; i++) {
      const x = r() * w, y = h * (0.15 + r() * 0.45), cw = 60 + r() * 200, ch = 4 + r() * 12;
      const k = y / h;
      c.fillStyle = `rgba(${255},${150 + k * 120},${150 - k * 40},${0.10 + r() * 0.22})`;
      c.beginPath(); c.ellipse(x, y, cw, ch, 0, 0, 7); c.fill();
    }
    for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(255,255,255,${r() * 0.6})`; c.fillRect(r() * w, r() * h * 0.25, 1.5, 1.5); }
    // skyline layers
    const layers = [['#8a5a78', 0.60, 0.10, 0], ['#4e3a5e', 0.66, 0.16, 0.25], ['#2a2340', 0.74, 0.2, 0.5]];
    for (const [col, base, amp, lit] of layers) {
      let x = -10;
      while (x < w) {
        const bw = 24 + r() * 60, bh = h * (amp * (0.2 + r() * r() * 1.6)), top = h * base - bh + 40;
        c.fillStyle = col; c.fillRect(x, top, bw, h - top);
        if (r() < 0.2) c.fillRect(x + bw / 2 - 1, top - 25, 2, 25);
        if (lit) for (let wy = top + 6; wy < h; wy += 9) for (let wx = x + 4; wx < x + bw - 5; wx += 7)
          if (r() < lit * 0.5) { c.fillStyle = r() < 0.8 ? `rgba(255,${190 + r() * 50},120,${0.5 + r() * 0.5})` : 'rgba(160,210,255,.7)'; c.fillRect(wx, wy, 3.5, 4.5); }
        x += bw + r() * 6;
      }
    }
  });
}

function artTexture(seed, pal) {
  return TX.canvas(256, 340, (c, w, h) => {
    const r = rng(seed);
    c.fillStyle = pal[0]; c.fillRect(0, 0, w, h);
    const kind = seed % 3;
    if (kind === 0) { // sun over hills
      c.fillStyle = pal[1]; c.beginPath(); c.arc(w * 0.5, h * 0.42, 70, 0, 7); c.fill();
      for (let i = 0; i < 3; i++) { c.fillStyle = pal[2 + (i % 2)]; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 16) c.lineTo(x, h * (0.58 + i * 0.13) + Math.sin(x * 0.02 + i * 2 + seed) * 18); c.lineTo(w, h); c.fill(); }
    } else if (kind === 1) { // bauhaus blocks
      c.fillStyle = pal[1]; c.fillRect(30, 30, 120, 160);
      c.fillStyle = pal[2]; c.beginPath(); c.arc(160, 200, 70, 0, 7); c.fill();
      c.fillStyle = pal[3]; c.fillRect(60, 230, 170, 70);
      c.fillStyle = pal[0]; c.beginPath(); c.arc(90, 110, 30, 0, 7); c.fill();
    } else { // arches
      for (let i = 0; i < 5; i++) { c.strokeStyle = pal[1 + (i % 3)]; c.lineWidth = 16; c.beginPath(); c.arc(w / 2, h * 0.7, 100 - i * 20, Math.PI, 0); c.lineTo(w / 2 + 100 - i * 20, h); c.moveTo(w / 2 - 100 + i * 20, h * 0.7); c.lineTo(w / 2 - 100 + i * 20, h); c.stroke(); }
    }
    for (let i = 0; i < 3000; i++) { c.fillStyle = `rgba(0,0,0,${r() * 0.05})`; c.fillRect(r() * w, r() * h, 2, 2); }
  });
}

function rugTexture() {
  return TX.canvas(1024, 1024, (c, w) => {
    const m = w / 2, r = rng(5);
    const ring = (rad, col) => { c.fillStyle = col; c.beginPath(); c.arc(m, m, rad * m, 0, 7); c.fill(); };
    ring(1, '#5b4a40'); ring(0.97, '#b8a58c'); ring(0.955, '#3d4a4c'); ring(0.86, '#b8a58c'); ring(0.85, '#8a6a55'); ring(0.62, '#a89478'); ring(0.61, '#6f5a4c');
    c.strokeStyle = 'rgba(230,215,190,.35)'; c.lineWidth = 4;
    for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2; c.beginPath(); c.moveTo(m + Math.cos(a) * m * 0.875, m + Math.sin(a) * m * 0.875); c.lineTo(m + Math.cos(a + 0.04) * m * 0.94, m + Math.sin(a + 0.04) * m * 0.94); c.lineTo(m + Math.cos(a + 0.087) * m * 0.875, m + Math.sin(a + 0.087) * m * 0.875); c.stroke(); }
    c.strokeStyle = 'rgba(60,40,30,.18)'; c.lineWidth = 3;
    for (let k = 0; k < 6; k++) { c.beginPath(); c.arc(m, m, m * (0.65 + k * 0.035), 0, 7); c.stroke(); }
    for (let i = 0; i < 60000; i++) { c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.10)' : 'rgba(255,255,255,.07)'; c.fillRect(r() * w, r() * w, 3, 2); }
  });
}

function leafGeo(len, wid, bend = 0.3, n = 6) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, w = Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.05)) ** 0.8 * wid;
    const y = t * len, z = bend * t * t * len;
    for (let j = -1; j <= 1; j++) { pos.push(j * w, y, z + Math.abs(j) * w * 0.25); uv.push(j * 0.5 + 0.5, t); }
    if (i) { const a = (i - 1) * 3; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export function buildRoom(scene, { quality = 2 } = {}) {
  const M = materials(), root = new THREE.Group(); scene.add(root);
  const r = rng(2024);
  const std = (color, roughness = 0.7, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...o });
  const fab = TX.fabric();
  const vc = std(0xffffff, 0.6, { vertexColors: true });            // vertex-coloured odds and ends
  const vcGloss = std(0xffffff, 0.25, { vertexColors: true });
  const vcMetal = std(0xffffff, 0.35, { vertexColors: true, metalness: 0.9 });
  const cloth = std(0xffffff, 0.95, { vertexColors: true, map: fab.map });
  const leaves = std(0xffffff, 0.55, { vertexColors: true, side: THREE.DoubleSide });
  const glowM = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const woodM = std(0xffffff, 0.55, { map: M.walnut.map });
  const oakM = std(0xffffff, 0.6, { map: M.oak.map });
  const B = new Batch(), G = new Batch();

  // ---------------- shell
  const floorM = std(0xffffff, 0.5, { map: TX.tiled('floor', 3.2, 3.2), normalMap: TX.tiled('floor_n', 3.2, 3.2) });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(RW * 2, RD * 2).rotateX(-Math.PI / 2), floorM); floor.receiveShadow = true; root.add(floor);
  const wallM = std(0x3f5a5c, 0.92, { map: TX.tiled('plaster', 3, 1.5), normalMap: TX.tiled('plaster_n', 3, 1.5), normalScale: new THREE.Vector2(0.5, 0.5) });
  const wall2M = std(0xb9a48c, 0.92, { map: TX.tiled('plaster', 3, 1.5) });
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(RW * 2, RD * 2).rotateX(Math.PI / 2), std(0x8c8078, 1)); ceil.position.y = RH; root.add(ceil);

  const wall = (w, x, z, ry, m = wallM) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, RH), m); o.position.set(x, RH / 2, z); o.rotation.y = ry; o.receiveShadow = true; root.add(o); return o; };
  // back wall (-z) with a wide window opening
  const win = { x0: -1.9, x1: 1.9, y0: 0.75, y1: 2.55 };
  {
    const s = new THREE.Shape(); s.moveTo(-RW, 0); s.lineTo(RW, 0); s.lineTo(RW, RH); s.lineTo(-RW, RH); s.closePath();
    const hole = new THREE.Path(); hole.moveTo(win.x0, win.y0); hole.lineTo(win.x0, win.y1); hole.lineTo(win.x1, win.y1); hole.lineTo(win.x1, win.y0); hole.closePath(); s.holes.push(hole);
    const g = new THREE.ShapeGeometry(s); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 7, uv.getY(i) / 3);
    const o = new THREE.Mesh(g, wallM); o.position.z = -RD; root.add(o);
  }
  wall(RD * 2, -RW, 0, Math.PI / 2); wall(RD * 2, RW, 0, -Math.PI / 2, wall2M); wall(RW * 2, 0, RD, Math.PI);

  // window
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), new THREE.MeshBasicMaterial({ map: skyTexture(), color: new THREE.Color(1.25, 1.2, 1.2), fog: false }));
  sky.position.set(0.5, 1.6, -RD - 5); root.add(sky);
  const fz = -RD - 0.06, fc = 0x1e2226;
  const ww = win.x1 - win.x0, wh = win.y1 - win.y0, wy = (win.y0 + win.y1) / 2;
  B.box(vc, ww + 0.1, 0.07, 0.2, 0, win.y1, fz, { color: fc }); B.box(vc, ww + 0.1, 0.07, 0.2, 0, win.y0, fz, { color: fc });
  for (let i = 0; i <= 4; i++) B.box(vc, i % 4 ? 0.04 : 0.08, wh, i % 4 ? 0.06 : 0.2, win.x0 + (ww * i) / 4, wy, fz, { color: fc });
  B.box(vc, ww, 0.04, 0.06, 0, win.y1 - 0.5, fz, { color: fc });
  B.box(woodM, ww + 0.3, 0.04, 0.3, 0, win.y0 - 0.02, -RD + 0.08);
  // curtains
  const curtain = (x0, dir) => {
    const g = new THREE.PlaneGeometry(0.7, 2.75, 40, 8), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, Math.sin(x * 38) * 0.035 + Math.sin(x * 17 + y) * 0.015); }
    g.computeVertexNormals();
    B.add(cloth, g, mat4(x0, 1.42, -RD + 0.16), 0xc9b79c);
  };
  cloth.side = THREE.DoubleSide;
  curtain(win.x0 - 0.15, 1); curtain(win.x1 + 0.15, -1);
  B.cyl(vcMetal, 0.015, 0.015, ww + 1.3, 0, 2.82, -RD + 0.16, { rz: Math.PI / 2, color: 0xb08d57 });

  // skirting + beams
  for (const [w, x, z, ry] of [[RW * 2, 0, -RD + 0.01, 0], [RW * 2, 0, RD - 0.01, 0], [RD * 2, -RW + 0.01, 0, Math.PI / 2], [RD * 2, RW - 0.01, 0, Math.PI / 2]]) B.box(vc, w, 0.12, 0.02, x, 0.06, z, { ry, color: 0x2b2522 });
  for (let i = -2; i <= 2; i++) B.box(woodM, 0.16, 0.2, RD * 2, i * 1.5, RH - 0.1, 0);

  // ---------------- slatted wood feature on the left wall with shelves
  for (let i = 0; i < 44; i++) B.box(woodM, 0.03, RH, 0.07, -RW + 0.02, RH / 2, -2.6 + i * 0.12, { uv: 0.7 });
  // low credenza under... on left wall
  const credenza = (x, z, ry, len) => {
    const T = (lx, ly, lz) => new THREE.Vector3(lx, ly, lz).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry).add(new THREE.Vector3(x, 0, z));
    const bx = (m, w, h, d, lx, ly, lz, o = {}) => { const p = T(lx, ly, lz); B.box(m, w, h, d, p.x, p.y, p.z, { ...o, ry: ry + (o.ry || 0) }); };
    bx(woodM, len, 0.5, 0.45, 0, 0.45, 0, { r: 0.01 });
    const n = Math.round(len / 0.5);
    for (let i = 0; i < n; i++) { const cx = -len / 2 + (i + 0.5) * (len / n); bx(oakM, len / n - 0.03, 0.42, 0.02, cx, 0.45, 0.228, { r: 0.005 }); bx(vcMetal, 0.1, 0.012, 0.02, cx, 0.6, 0.245, { color: 0xc9a063 }); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = T(sx * (len / 2 - 0.1), 0.1, sz * 0.15); B.cyl(vc, 0.02, 0.012, 0.2, p.x, p.y, p.z, { color: 0x2b2522 }); }
    return T;
  };
  const bookCols = [0x8c3b2e, 0x2f4f5f, 0xc9a25a, 0x4d6b4a, 0xd8cbb5, 0x5a4a6a, 0xa85a32, 0x30343a];
  const books = (T, ry, x0, x1, y, z, depth = 0.16) => {
    let x = x0;
    while (x < x1) {
      if (r() < 0.08) { x += 0.08 + r() * 0.1; continue; }
      const bw = 0.02 + r() * 0.035, bh = 0.17 + r() * 0.1, p = T(x + bw / 2, y + bh / 2, z + (r() - 0.5) * 0.02);
      B.box(vc, bw * 0.94, bh, depth * (0.8 + r() * 0.2), p.x, p.y, p.z, { ry, color: new THREE.Color(bookCols[Math.floor(r() * 8)]).multiplyScalar(0.7 + r() * 0.4) });
      x += bw;
    }
  };
  const vase = (p, s, col) => B.add(vcGloss, lathe(smoothProfile([[0, 0], [0.05, 0], [0.08, 0.08], [0.06, 0.17], [0.03, 0.22], [0.035, 0.26], [0.028, 0.26]], 14), 20), mat4(p.x, p.y, p.z, 0, 0, 0, s), col);

  const plant = (x, y, z, s = 1, kind = 0) => {
    B.add(vc, lathe([[0, 0], [0.13, 0], [0.17, 0.3], [0.18, 0.32], [0.16, 0.32], [0.15, 0.28], [0, 0.28]], 24), mat4(x, y, z, 0, 0, 0, s), kind ? 0xd8cfc0 : 0xb5654a);
    B.cyl(vc, 0.155 * s, 0.155 * s, 0.01, x, y + 0.285 * s, z, { color: 0x2a1d14 });
    const top = y + 0.28 * s;
    const green = () => new THREE.Color().setHSL(0.25 + r() * 0.07, 0.38, 0.13 + r() * 0.1);
    const stem = (a, b, rad, col = 0x4d5a2c) => {
      const d = new THREE.Vector3().subVectors(b, a), len = d.length();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      B.add(vc, new THREE.CylinderGeometry(rad * 0.7, rad, len, 5), new THREE.Matrix4().compose(a.clone().lerp(b, 0.5), q, new THREE.Vector3(1, 1, 1)), col);
    };
    const leaf = (p, len, wid, yaw, pitch, bend = 0.35) => B.add(leaves, leafGeo(len, wid, bend), mat4(p.x, p.y, p.z, pitch, yaw, (r() - 0.5) * 0.6), green());
    const V3 = (a, b, c) => new THREE.Vector3(a, b, c);
    if (kind === 1) { // snake plant
      for (let i = 0; i < 16; i++) { const a = i * 2.4; leaf(V3(x + Math.cos(a) * 0.08 * s * r(), top, z + Math.sin(a) * 0.08 * s * r()), (0.45 + r() * 0.45) * s, 0.04 * s, a, 0.05 + r() * 0.2, 0.1); }
    } else if (kind === 2) { // small rosette
      for (let i = 0; i < 14; i++) { const a = i * 2.4, k = i / 14; leaf(V3(x, top, z), (0.35 - k * 0.15) * s, 0.09 * s, a, 1.2 - k * 0.9, 0.3); }
    } else { // fiddle-leaf style tree
      const n = 5;
      for (let b = 0; b < n; b++) {
        const a = b * 2.4 + r(), hgt = (0.75 + r() * 0.6) * s, lean = (0.1 + r() * 0.22) * s;
        const p0 = V3(x, top, z), p1 = V3(x + Math.sin(a) * lean, top + hgt, z + Math.cos(a) * lean);
        stem(p0, p1, 0.012 * s, 0x5a4632);
        const cnt = 9;
        for (let i = 0; i < cnt; i++) {
          const t = 0.35 + (0.65 * i) / (cnt - 1), p = p0.clone().lerp(p1, t), len = (0.2 + r() * 0.1) * s * (1.1 - t * 0.3);
          leaf(p, len, len * 0.33, a + i * 2.4, 1.25 - t * 0.7 + (r() - 0.5) * 0.3);
        }
      }
    }
  };

  // left wall: credenza, shelves, records
  {
    const ry = Math.PI / 2, T = credenza(-RW + 0.3, 0, ry, 2.6);
    for (const [i, y] of [1.35, 1.8, 2.25].entries()) {
      const p = T(0, y, -0.1); B.box(oakM, 2.4, 0.04, 0.26, p.x, p.y, p.z, { ry });
      if (i === 0) { books(T, ry, -1.15, -0.2, y + 0.02, -0.1); vase(T(0.3, y + 0.02, -0.1), 1, 0xd9d2c5); vase(T(0.55, y + 0.02, -0.1), 0.7, 0x2f4f5f); books(T, ry, 0.75, 1.15, y + 0.02, -0.1); }
      if (i === 1) { books(T, ry, 0.1, 1.15, y + 0.02, -0.1); const q = T(-0.7, y + 0.02, -0.1); plant(q.x, q.y, q.z, 0.45, 2); vase(T(-0.25, y + 0.02, -0.1), 0.9, 0xa8553a); }
      if (i === 2) { books(T, ry, -1.1, 0.3, y + 0.02, -0.1); for (let k = 0; k < 3; k++) { const q = T(0.75, y + 0.04 + k * 0.04, -0.1); B.box(vc, 0.26, 0.038, 0.19, q.x, q.y, q.z, { ry: ry + k * 0.1, color: bookCols[k * 2] }); } }
      // warm strip under each shelf
      const s = T(0, y - 0.025, -0.02); G.box(glowM, 2.2, 0.008, 0.02, s.x, s.y, s.z, { ry, color: new THREE.Color(1.8, 1.2, 0.7) });
    }
    // turntable + speakers
    let p = T(-0.2, 0.74, 0); B.box(vc, 0.45, 0.08, 0.36, p.x, p.y, p.z, { ry, r: 0.01, color: 0x3a3a3e });
    p = T(-0.24, 0.785, 0); B.cyl(vcGloss, 0.15, 0.15, 0.012, p.x, p.y, p.z, { seg: 32, color: 0x0c0c0e }); B.cyl(vc, 0.05, 0.05, 0.014, p.x, p.y, p.z, { color: 0xd9622b });
    for (const sx of [-1, 1]) { p = T(sx * 1.0, 0.86, -0.02); B.box(woodM, 0.22, 0.32, 0.24, p.x, p.y, p.z, { ry, r: 0.01 }); const q = T(sx * 1.0, 0.86, 0.101); B.box(cloth, 0.19, 0.28, 0.01, q.x, q.y, q.z, { ry, color: 0x2a2a2c }); }
    p = T(0.45, 0.7, 0); plant(p.x, p.y, p.z, 0.5, 1);
  }

  // right wall: sofa, art, floor lamp
  {
    const x = RW - 0.55, z = 0.2, col = 0x7d5a48, col2 = 0x8a6652;
    B.box(cloth, 0.95, 0.22, 2.3, x, 0.25, z, { r: 0.06, color: col });
    B.box(cloth, 0.25, 0.6, 2.3, x + 0.36, 0.6, z, { r: 0.1, color: col });
    for (const s of [-1, 1]) {
      B.box(cloth, 0.95, 0.42, 0.22, x, 0.42, z + s * 1.15, { r: 0.09, color: col });
      B.box(cloth, 0.7, 0.16, 1.02, x - 0.1, 0.43, z + s * 0.52, { r: 0.07, color: col2 });
      B.box(cloth, 0.2, 0.45, 1.0, x + 0.17, 0.72, z + s * 0.52, { r: 0.09, rz: -0.15, color: col2 });
      B.box(cloth, 0.14, 0.38, 0.38, x - 0.02, 0.7, z + s * 0.78, { r: 0.07, rz: -0.3, ry: s * 0.4, color: s > 0 ? 0xd9b45a : 0x3f6a6a });
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.cyl(vc, 0.025, 0.015, 0.14, x + sx * 0.38, 0.07, z + sz * 1.1, { color: 0x2b2522 });
    // gallery
    const pals = [['#e9dcc6', '#d9622b', '#2f4f5f', '#c9a25a'], ['#27404a', '#e0b060', '#c8553d', '#e9dcc6'], ['#e6d5c3', '#6f8f5a', '#d9a05a', '#7a3b2e']];
    [[-0.75, 1.75, 0.6], [0.15, 1.85, 0.8], [1.05, 1.7, 0.55]].forEach(([dz, y, s], i) => {
      B.box(vc, 0.04, s * 1.33 + 0.06, s + 0.06, RW - 0.02, y, z + dz, { color: 0x1f1a17 });
      const a = new THREE.Mesh(new THREE.PlaneGeometry(s, s * 1.33), std(0xffffff, 0.8, { map: artTexture(i + 3, pals[i]) }));
      a.position.set(RW - 0.042, y, z + dz); a.rotation.y = -Math.PI / 2; root.add(a);
    });
    // arc floor lamp
    const lx = RW - 0.4, lz = z - 1.65;
    B.cyl(vc, 0.16, 0.18, 0.05, lx, 0.025, lz, { color: 0x222222 });
    B.add(vcMetal, tube([[lx, 0, lz], [lx, 1.5, lz], [lx - 0.2, 1.95, lz + 0.2], [lx - 0.6, 1.95, lz + 0.6]], 0.012, 30, 8), mat4(), 0xc9a063);
    B.add(vcMetal, lathe(smoothProfile([[0.2, -0.12], [0.17, -0.02], [0.08, 0.05], [0, 0.06]], 10), 28), mat4(lx - 0.6, 1.9, lz + 0.6), 0xc9a063);
    G.add(glowM, new THREE.CircleGeometry(0.19, 28).rotateX(Math.PI / 2), mat4(lx - 0.6, 1.785, lz + 0.6), new THREE.Color(3, 2, 1.1));
    plant(RW - 0.5, 0, 2.5, 1.15, 0);
  }

  // front wall (+z, behind the player): tall bookcase and a print
  {
    const T = (lx, ly, lz) => new THREE.Vector3(-lx + 1.2, ly, RD - 0.2 - lz), ry = Math.PI;
    for (const sx of [-0.9, 0, 0.9]) { const p = T(sx, 1.1, 0); B.box(woodM, 0.04, 2.2, 0.34, p.x, p.y, p.z); }
    for (let i = 0; i < 6; i++) {
      const y = 0.05 + i * 0.42, p = T(0, y, 0); B.box(woodM, 1.84, 0.035, 0.34, p.x, p.y, p.z);
      if (i < 5) { books(T, ry, -0.86, i % 2 ? -0.3 : -0.04, y + 0.018, 0); if (i % 2) vase(T(-0.16, y + 0.018, 0), 1, bookCols[i]); books(T, ry, i % 2 ? 0.04 : 0.35, 0.86, y + 0.018, 0); if (!(i % 2)) vase(T(0.18, y + 0.018, 0), 1.1, 0xd9d2c5); }
    }
    B.box(vc, 1.0, 1.3, 0.04, -1.4, 1.6, RD - 0.02, { color: 0x1f1a17 });
    const a = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 1.22), std(0xffffff, 0.8, { map: artTexture(7, ['#e9dcc6', '#2f6f8f', '#d9622b', '#27404a']) }));
    a.position.set(-1.4, 1.6, RD - 0.042); a.rotation.y = Math.PI; root.add(a);
  }

  // under the window: a long low bench with cushions, plants either side
  B.box(woodM, 3.4, 0.06, 0.5, 0, 0.42, -RD + 0.3, { r: 0.01 });
  B.box(woodM, 3.3, 0.4, 0.44, 0, 0.2, -RD + 0.28);
  for (let i = 0; i < 3; i++) B.box(cloth, 1.08, 0.1, 0.46, -1.12 + i * 1.12, 0.5, -RD + 0.31, { r: 0.04, color: 0x6d7f6a });
  [[-1.3, 0xd9a05a], [-0.95, 0xa8553a], [1.25, 0xd8cbb5]].forEach(([x, c], i) => B.box(cloth, 0.4, 0.38, 0.14, x, 0.74, -RD + 0.2, { r: 0.07, rx: -0.2, ry: (i - 1) * 0.2, rz: (i - 1) * 0.1, color: c }));
  plant(-2.8, 0, -RD + 0.55, 1.25, 0); plant(2.85, 0, -RD + 0.5, 1.4, 1);
  plant(-1.2, win.y0, -RD + 0.1, 0.4, 2); vase(new THREE.Vector3(1.3, win.y0, -RD + 0.1), 0.8, 0x2f4f5f); vase(new THREE.Vector3(1.45, win.y0, -RD + 0.12), 0.55, 0xd9d2c5);
  for (let k = 0; k < 4; k++) B.box(vc, 0.24, 0.035, 0.17, 0.5, win.y0 + 0.018 + k * 0.036, -RD + 0.12, { ry: k * 0.15 - 0.2, color: bookCols[k + 1] });

  // festoon lights across the window
  const bulbs = [];
  {
    const pts = [], n = 36;
    for (let i = 0; i <= n; i++) { const t = i / n; pts.push([-2.6 + t * 5.2, 2.74 - Math.abs(Math.sin(t * Math.PI * 3)) * 0.24, -RD + 0.3]); }
    B.add(vc, tube(pts, 0.004, 80, 4), mat4(), 0x111111);
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
    for (let i = 1; i < 34; i++) { const p = curve.getPointAt(i / 34); p.y -= 0.03; bulbs.push(p); G.add(glowM, new THREE.SphereGeometry(0.018, 8, 6), mat4(p.x, p.y, p.z), new THREE.Color(4, 2.4, 1.0)); }
  }

  // ---------------- rug, table, chairs
  const rug = new THREE.Mesh(new THREE.CircleGeometry(1.9, 64).rotateX(-Math.PI / 2), std(0xffffff, 1, { map: rugTexture() }));
  rug.position.y = 0.008; rug.receiveShadow = true; root.add(rug);
  const rugEdge = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.008, 64, 1, true), std(0x4a3c34, 1)); rugEdge.position.y = 0.004; root.add(rugEdge);

  const tableM = new THREE.MeshPhysicalMaterial({ map: TX.tiled('walnut', 0.75, 0.75, 0.5), normalMap: TX.tiled('walnut_n', 0.75, 0.75, 0.5), normalScale: new THREE.Vector2(0.35, 0.35), roughnessMap: TX.tiled('walnut_r', 0.75, 0.75, 0.5), roughness: 1.0, color: 0xcfc4bc, clearcoat: quality > 0 ? 0.12 : 0, clearcoatRoughness: 0.5 });
  const topG = new THREE.CircleGeometry(TABLE_R - 0.008, 96).rotateX(-Math.PI / 2);
  const top = mesh(topG, tableM, 0, TABLE_Y, 0, root); top.castShadow = false;
  const edgeM = std(0x6a4630, 0.45, { map: M.walnut.map });
  mesh(lathe([[0, TABLE_Y - 0.04], [TABLE_R - 0.03, TABLE_Y - 0.04], [TABLE_R - 0.004, TABLE_Y - 0.03], [TABLE_R, TABLE_Y - 0.015], [TABLE_R - 0.002, TABLE_Y - 0.004], [TABLE_R - 0.008, TABLE_Y]], 96), edgeM, 0, 0, 0, root);
  mesh(lathe(smoothProfile([[0.36, 0], [0.36, 0.02], [0.2, 0.06], [0.09, 0.2], [0.07, 0.45], [0.1, 0.62], [0.3, TABLE_Y - 0.04]], 20), 48), edgeM, 0, 0, 0, root);
  const ts = contactShadow(1.3, 0.7); ts.position.y = 0.012; root.add(ts);

  // inlaid centre ring marking the flight arena
  const inlay = new THREE.Mesh(new THREE.RingGeometry(0.395, 0.402, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc9a063, metalness: 1, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  inlay.position.y = TABLE_Y + 0.0005; inlay.receiveShadow = true; root.add(inlay);

  // chairs
  const chair = new Batch();
  const seatY = 0.47;
  for (let i = 0; i < SEATS; i++) {
    const a = SEAT_ANGLES[i], base = mat4(Math.sin(a) * (SEAT_R + 0.06), 0, Math.cos(a) * (SEAT_R + 0.06), 0, a, 0);
    const put = (m, g, l, color) => chair.add(m, g, base.clone().multiply(l), color);
    put(cloth, rbox(0.46, 0.07, 0.44, 0.03, 3), mat4(0, seatY - 0.035, 0), 0x35504f);
    put(woodM, boxUV(rbox(0.44, 0.03, 0.42, 0.01, 2), 1.5), mat4(0, seatY - 0.085, 0));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(woodM, new THREE.CylinderGeometry(0.02, 0.014, seatY - 0.09, 10), mat4(sx * 0.19, (seatY - 0.09) / 2, sz * 0.18, sz * -0.06, 0, sx * 0.06));
    for (const sx of [-1, 1]) put(woodM, new THREE.CylinderGeometry(0.016, 0.02, 0.46, 10), mat4(sx * 0.19, seatY + 0.14, 0.215, 0.12, 0, 0));
    const backG = new THREE.CylinderGeometry(0.42, 0.42, 0.16, 20, 1, true, -0.55, 1.1); backG.translate(0, 0, -0.42);
    put(chairBack, backG, mat4(0, seatY + 0.33, 0.25, 0.12, 0, 0));
  }
  chair.build(root, { cast: quality > 1 });

  // pendant lamp
  const py = 2.12;
  B.cyl(vc, 0.005, 0.005, RH - py, 0, (RH + py) / 2 + 0.1, 0, { seg: 6, color: 0x111111 });
  const shadeM = new THREE.MeshStandardMaterial({ color: 0x1f3b3a, roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide });
  const pend = new THREE.Group(); pend.position.y = py; root.add(pend);
  mesh(lathe(smoothProfile([[0.30, -0.06], [0.27, 0.0], [0.16, 0.09], [0.05, 0.14], [0.03, 0.2]], 16), 48), shadeM, 0, 0, 0, pend).castShadow = false;
  mesh(new THREE.TorusGeometry(0.30, 0.006, 8, 64).rotateX(Math.PI / 2), M.brass, 0, -0.06, 0, pend).castShadow = false;
  const diff = new THREE.Mesh(new THREE.CircleGeometry(0.285, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.3, 1.4), toneMapped: false }));
  diff.position.y = -0.045; pend.add(diff);

  B.build(root); G.build(root, { receive: false });

  // glow sprites for the festoon and pendant
  const glowTex = TX.glowDot();
  const gp = new Float32Array(bulbs.length * 3); bulbs.forEach((b, i) => gp.set([b.x, b.y, b.z], i * 3));
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(gp, 3));
  const glows = new THREE.Points(gg, new THREE.PointsMaterial({ map: glowTex, color: 0xffa850, size: 0.22, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
  root.add(glows);

  // dust motes drifting in the light
  const NM = quality > 0 ? 90 : 0, mp = new Float32Array(NM * 3), ms = [];
  for (let i = 0; i < NM; i++) { ms.push([r() * 6.28, 0.2 + r() * 1.3, 0.9 + r() * 1.2, r()]); }
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
  const motes = new THREE.Points(mg, new THREE.PointsMaterial({ map: glowTex, color: 0xffd9a8, size: 0.012, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  motes.frustumCulled = false; root.add(motes);

  return {
    root, pendant: pend, table: top,
    update(t) {
      for (let i = 0; i < NM; i++) {
        const [a, rad, y, s] = ms[i], aa = a + t * 0.02 * (s - 0.5) * 4;
        mp[i * 3] = Math.cos(aa) * rad + Math.sin(t * 0.3 + s * 9) * 0.05; mp[i * 3 + 1] = y + Math.sin(t * 0.2 + s * 20) * 0.1; mp[i * 3 + 2] = Math.sin(aa) * rad;
      }
      if (NM) mg.attributes.position.needsUpdate = true;
    },
  };
}
const chairBack = new THREE.MeshStandardMaterial({ color: 0x5a3a26, roughness: 0.5, side: THREE.DoubleSide });

/** Image-based lighting captured from a stand-in of the room. */
export function buildEnvironment(renderer) {
  const s = new THREE.Scene();
  const box = new THREE.Mesh(new THREE.BoxGeometry(8, 3.2, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.10, 0.10, 0.10), side: THREE.BackSide }));
  box.position.y = 0.6; s.add(box);
  const panel = (w, h, x, y, z, c, k, ry = 0, rx = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0, 'YXZ'); s.add(m); };
  panel(8, 8, 0, -0.95, 0, 0x6a4a30, 0.5, 0, -Math.PI / 2);       // floor
  panel(8, 8, 0, 2.1, 0, 0x8c8078, 0.35, 0, Math.PI / 2);         // ceiling
  panel(4, 1.0, 0, 0.4, -3.9, 0xff9a5a, 3.0);                     // window low
  panel(4, 0.9, 0, 1.3, -3.9, 0x7a6aa8, 1.6);                     // window high
  panel(2.4, 0.12, -3.9, 0.5, 0, 0xffb060, 5, Math.PI / 2); panel(2.4, 0.12, -3.9, 1.0, 0, 0xffb060, 5, Math.PI / 2);
  panel(3, 2, 3.9, 0.6, 0, 0xb9a48c, 0.6, -Math.PI / 2);
  panel(0.8, 0.8, 0, 1.2, 0, 0xffd0a0, 14, 0, Math.PI / 2);       // pendant
  panel(1.5, 1.0, 1.5, 1.2, 3.5, 0xffe0c0, 1.5);                  // bounce card behind the player
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(s, 0.03); pm.dispose();
  return rt.texture;
}
