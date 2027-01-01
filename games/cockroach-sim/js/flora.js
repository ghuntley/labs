// Leaf atlases and plant builders.
import * as THREE from 'three';
import { canvas, ctex, once } from './tex.js';
import { sheet, tube, merge, V, mat4 } from './geo.js';
import { rng } from './tuning.js';

// Atlas 2x2: 0 fern frond, 1 broad leaf, 2 palm frond, 3 leaf cluster. v=0 at the stem.
export const floraAtlas = () => once('floraAtlas', () => {
  const S = 1024, H = S / 2, [c, g] = canvas(S), r = rng(99);
  const cell = (i, fn) => { g.save(); g.translate((i % 2) * H, Math.floor(i / 2) * H); g.beginPath(); g.rect(0, 0, H, H); g.clip(); fn(); g.restore(); };
  const leaflet = (x, y, len, wid, ang, c1, c2, vein = true) => {
    g.save(); g.translate(x, y); g.rotate(ang);
    const gr = g.createLinearGradient(0, -wid, 0, wid); gr.addColorStop(0, c1); gr.addColorStop(0.5, c2); gr.addColorStop(1, c1);
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.4, -wid * 1.3, len, 0); g.quadraticCurveTo(len * 0.4, wid * 1.3, 0, 0); g.fill();
    if (vein) { g.strokeStyle = 'rgba(220,240,170,0.35)'; g.lineWidth = Math.max(1, wid * 0.12); g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.95, 0); g.stroke(); }
    g.restore();
  };
  // fern
  cell(0, () => {
    const n = 17;
    for (let i = 0; i < n; i++) {
      const t = i / n, y = H - 50 - t * (H - 70), len = (Math.sin(Math.PI * (0.22 + t * 0.78)) ** 0.8) * H * 0.47 * (0.92 + r() * 0.1);
      for (const s of [-1, 1]) {
        g.save(); g.translate(H / 2, y + (s > 0 ? 6 : 0)); g.scale(s, 1); g.rotate(-0.28 - t * 0.35);
        const k = Math.max(3, Math.floor(len / 17)), l = 0.8 + r() * 0.3 + t * 0.2;
        const c1 = `rgb(${(38 * l) | 0},${(70 * l) | 0},${(22 * l) | 0})`, c2 = `rgb(${(78 * l) | 0},${(118 * l) | 0},${(40 * l) | 0})`;
        leaflet(0, 0, len, 9 - t * 4, 0, c1, c2, false);
        for (let j = 0; j < k; j++) { const u = j / k, w = (13 - t * 5) * (1 - u * 0.6) + 3; leaflet(u * len, 0, w * 1.5, w * 0.62, -1.0, c1, c2, false); leaflet(u * len + 5, 0, w * 1.5, w * 0.62, 1.0, c1, c2, false); }
        g.strokeStyle = '#86a048'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(len, 0); g.stroke();
        g.restore();
      }
    }
    g.strokeStyle = '#5f6f2a'; g.lineWidth = 5; g.beginPath(); g.moveTo(H / 2, H); g.lineTo(H / 2, 16); g.stroke();
  });
  // broad leaf (heart / ovate) with veins
  cell(1, () => {
    const path = () => { g.beginPath(); g.moveTo(H / 2, H - 30); g.bezierCurveTo(H * 0.02, H * 1.02, H * 0.02, H * 0.35, H / 2, 8); g.bezierCurveTo(H * 0.98, H * 0.35, H * 0.98, H * 1.02, H / 2, H - 30); };
    const gr = g.createLinearGradient(0, 0, H, 0); gr.addColorStop(0, '#2c5418'); gr.addColorStop(0.48, '#4f8228'); gr.addColorStop(0.52, '#467626'); gr.addColorStop(1, '#284c16');
    path(); g.fillStyle = gr; g.fill(); g.save(); path(); g.clip();
    for (let i = 0; i < 500; i++) { g.fillStyle = r() < 0.5 ? 'rgba(160,200,80,0.06)' : 'rgba(0,30,0,0.08)'; g.beginPath(); g.arc(r() * H, r() * H, 4 + r() * 18, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(190,220,130,0.5)';
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const y = H - 70 - i * 48; g.lineWidth = 4 - i * 0.3; g.beginPath(); g.moveTo(H / 2, y); g.quadraticCurveTo(H / 2 + s * 110, y - 30, H / 2 + s * 230, y - 130); g.stroke(); }
    g.lineWidth = 9; g.strokeStyle = 'rgba(200,225,140,0.7)'; g.beginPath(); g.moveTo(H / 2, H); g.lineTo(H / 2, 10); g.stroke();
    g.restore();
  });
  // palm
  cell(2, () => {
    for (let i = 0; i < 34; i++) {
      const t = i / 34, y = H - 30 - t * (H - 90), len = H * (0.5 - Math.abs(t - 0.4) * 0.5);
      for (const s of [-1, 1]) { g.save(); g.translate(H / 2, y); g.scale(s, 1); leaflet(0, 0, len, 9, -0.75 - r() * 0.15, '#3d6420', '#86a845'); g.restore(); }
    }
    g.strokeStyle = '#8a8a48'; g.lineWidth = 7; g.beginPath(); g.moveTo(H / 2, H); g.lineTo(H / 2, 40); g.stroke();
  });
  // cluster
  cell(3, () => {
    g.strokeStyle = '#4a3a28'; g.lineWidth = 5;
    for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(H / 2, H); g.quadraticCurveTo(H / 2, H / 2, 80 + r() * (H - 160), 80 + r() * 200); g.stroke(); }
    for (let i = 0; i < 150; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * H * 0.4, x = H / 2 + Math.cos(a) * d, y = H / 2 + Math.sin(a) * d;
      const l = 0.6 + 0.6 * (1 - y / H) * r() + 0.2;
      const col = (k) => `rgb(${(52 * k * l) | 0},${(92 * k * l) | 0},${(26 * k * l) | 0})`;
      leaflet(x, y, 50 + r() * 30, 15 + r() * 6, a + (r() - 0.5) * 1.5, col(0.8), col(1.35));
    }
  });
  const t = ctex(c); t.anisotropy = 4;
  return t;
});

// Remap a sheet's uv (u across, v along) into an atlas cell.
function toCell(g, i, swap = true) {
  const uv = g.attributes.uv, cx = (i % 2) * 0.5, cy = i < 2 ? 0.5 : 0;
  for (let k = 0; k < uv.count; k++) {
    let a = uv.getX(k), b = uv.getY(k);
    if (swap) [a, b] = [b, a];
    uv.setXY(k, cx + 0.004 + a * 0.492, cy + 0.004 + b * 0.492);
  }
  return g;
}

// An arching blade from the origin toward +z. Returns geometry with uv in the atlas
// and a vertex colour gradient for self-shadowing.
export function blade(cellI, len, wid, { rise = 0.8, droop = 0.6, fold = 0.15, seg = 6, twist = 0, dark = 0.45, tintc = [1, 1, 1] } = {}) {
  const pts = [];
  let y = 0, z = 0;
  for (let i = 0; i <= seg; i++) { const t = i / seg; pts.push([y, z]); const a = rise - droop * t * 2.2; y += (Math.sin(a) * len) / seg; z += (Math.cos(a) * len) / seg; }
  const g = sheet(seg, 2, (u, v, p) => {
    const [py, pz] = pts[Math.round(u * seg)], s = v * 2 - 1;
    const w = wid * 0.5;
    p.set(s * w, py + Math.abs(s) * w * fold + s * twist * u * w, pz);
  }, { flip: true, color: (u, v, c) => { const k = dark + (1 - dark) * Math.min(1, u * 1.6); c.setRGB(k * tintc[0], k * tintc[1], k * tintc[2]); } });
  // soften normals upward for nicer foliage lighting
  const n = g.attributes.normal, v3 = V();
  for (let i = 0; i < n.count; i++) { v3.fromBufferAttribute(n, i); if (v3.y < 0) v3.negate(); v3.y += 0.6; v3.normalize(); n.setXYZ(i, v3.x, v3.y, v3.z); }
  return toCell(g, cellI);
}

export function fern(seed, size = 10, count = 11, cellI = 0) {
  const r = rng(seed), list = [];
  for (let i = 0; i < count; i++) {
    const inner = i / count, a = i * 2.39996 + r();
    const len = size * (1.15 - inner * 0.45) * (0.85 + r() * 0.3);
    const k = 0.85 + r() * 0.3;
    const g = blade(cellI, len, len * (cellI === 2 ? 0.55 : 0.5), { rise: 0.95 + inner * 0.5 + r() * 0.2, droop: 0.85 - inner * 0.35, fold: 0.35, seg: 7, twist: (r() - 0.5) * 0.7, dark: 0.35, tintc: [k, k, k * 0.9] });
    g.rotateY(a); list.push(g);
  }
  return merge(list);
}

// Broad-leaf plant: stems + leaves. Returns {leaves, stems}.
export function leafy(seed, size = 12, count = 9, o = {}) {
  const r = rng(seed), leaves = [], stems = [];
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996 + r() * 0.5, h = size * (0.35 + r() * 0.65), out = size * (0.2 + r() * 0.35);
    const tip = V(Math.sin(a) * out, h, Math.cos(a) * out);
    stems.push(tube([[0, 0, 0], [tip.x * 0.3, h * 0.6, tip.z * 0.3], tip], t => size * 0.018 * (1 - t * 0.5) + 0.05, 5, 4));
    const len = size * (o.leaf ?? 0.5) * (0.7 + r() * 0.5), k = 0.8 + r() * 0.4;
    const g = blade(1, len, len * (o.wide ?? 0.8), { rise: 0.5 - r() * 0.4, droop: 0.45, fold: 0.3, seg: 5, twist: (r() - 0.5) * 0.6, dark: 0.6, tintc: o.tint ? o.tint.map(c => c * k) : [k, k, k] });
    g.applyMatrix4(mat4(tip.x, tip.y, tip.z, 0, a, 0));
    leaves.push(g);
  }
  return { leaves: merge(leaves), stems: merge(stems) };
}

// Crossed cluster cards filling an ellipsoid: tree crowns and shrubs.
export function crown(seed, rx, ry, rz, count, card, o = {}) {
  const r = rng(seed), list = [];
  for (let i = 0; i < count; i++) {
    const u = r() * 2 - 1, a = r() * 6.283, s = Math.sqrt(1 - u * u), d = 0.55 + 0.45 * Math.sqrt(r());
    const dir = V(s * Math.cos(a), u, s * Math.sin(a));
    const p = V(dir.x * rx * d, dir.y * ry * d, dir.z * rz * d);
    const sz = card * (0.7 + r() * 0.6);
    const g = new THREE.PlaneGeometry(sz, sz);
    toCell(g, o.cell ?? 3, false);
    g.applyMatrix4(mat4(p.x, p.y, p.z, (r() - 0.5) * 2.4, r() * 6.283, (r() - 0.5) * 1.5));
    const n = g.attributes.normal, pos = g.attributes.position, col = new Float32Array(n.count * 3), q = V();
    const k0 = (0.35 + 0.65 * Math.min(1, Math.max(0, (u * 0.5 + 0.5) * 0.7 + (d - 0.55)))) * (0.85 + r() * 0.3);
    for (let j = 0; j < n.count; j++) {
      q.fromBufferAttribute(pos, j).divide(V(rx, ry, rz)).normalize(); q.y += 0.3; q.normalize();
      n.setXYZ(j, q.x, q.y, q.z);
      const t = o.tint || [1, 1, 1]; col.set([k0 * t[0], k0 * t[1], k0 * t[2]], j * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    list.push(g);
  }
  return merge(list);
}

export function grassTuft(seed, h = 4, count = 9, color = [0.25, 0.4, 0.1]) {
  const r = rng(seed), list = [];
  for (let i = 0; i < count; i++) {
    const a = r() * 6.283, len = h * (0.5 + r() * 0.7), lean = 0.2 + r() * 0.6, w = h * 0.06 + 0.08, k = 0.7 + r() * 0.6;
    const g = sheet(3, 1, (u, v, p) => p.set((v - 0.5) * w * 2 * (1 - u), u * len, lean * u * u * len), {
      color: (u, v, c) => c.setRGB(color[0] * k * (0.3 + u), color[1] * k * (0.3 + u), color[2] * k * (0.3 + u * 0.8)) });
    const uv = g.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getY(j), uv.getX(j));
    const n = g.attributes.normal; for (let j = 0; j < n.count; j++) n.setXYZ(j, 0, 1, 0.2);
    g.rotateY(a); g.translate(Math.cos(a) * h * 0.1, 0, Math.sin(a) * h * 0.1);
    list.push(g);
  }
  return merge(list);
}
