// Marks laid over surfaces: cracks, stains, scorch, moss, leaves, footprints, painted stencils
// and the soft occlusion where things meet the floor. One atlas, one draw call per place.
import * as THREE from './three.js';
import { rng } from '../util.js';

export const DECALS = ['crack', 'stain', 'scorch', 'moss', 'leaves', 'prints', 'hazard', 'stencil', 'grate', 'drips', 'oil', 'glyph', 'scuff', 'puddle', 'contact', 'ring'];
const N = 4, C = 256;

let atlas;
function makeAtlas() {
  if (atlas) return atlas;
  const cv = document.createElement('canvas'); cv.width = cv.height = N * C;
  const x = cv.getContext('2d'), r = rng(99);
  const blob = (cx, cy, rad, col, a) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(0.6, `rgba(${col},${a * 0.6})`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2); };
  const smudge = (col, n, spread, rad, a) => { for (let i = 0; i < n; i++) { const t = r() * 6.28, d = Math.sqrt(r()) * spread; blob(128 + Math.cos(t) * d, 128 + Math.sin(t) * d, rad * r.range(0.5, 1.2), col, a); } };
  const branch = (px, py, a, len, w, depth) => {
    x.lineCap = 'round';
    for (let i = 0; i < len; i++) {
      a += r.range(-0.5, 0.5); const nx = px + Math.cos(a) * 7, ny = py + Math.sin(a) * 7;
      if (Math.hypot(nx - 128, ny - 128) > 118) return;
      x.lineWidth = Math.max(0.6, w * (1 - i / len)); x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke(); px = nx; py = ny;
      if (depth && r() < 0.18) branch(px, py, a + r.pick([-1, 1]) * r.range(0.5, 1.1), len * 0.5, w * 0.6, depth - 1);
    }
  };
  const draw = {
    crack() { x.strokeStyle = 'rgba(10,8,6,.85)'; for (let i = 0; i < 5; i++) branch(128, 128, i * 1.26 + r(), 16, 4, 2); },
    stain() { smudge('40,30,20', 26, 60, 50, 0.12); smudge('30,22,15', 10, 40, 25, 0.12); },
    scorch() { smudge('8,6,5', 30, 55, 60, 0.25); x.strokeStyle = 'rgba(8,6,5,.35)'; for (let i = 0; i < 40; i++) { const a = r() * 6.28, l = r.range(70, 120); x.lineWidth = r.range(2, 8); x.beginPath(); x.moveTo(128, 128); x.lineTo(128 + Math.cos(a) * l, 128 + Math.sin(a) * l); x.stroke(); } },
    moss() { smudge('50,70,20', 30, 70, 40, 0.3); for (let i = 0; i < 900; i++) { const t = r() * 6.28, d = r() ** 0.8 * 105; x.fillStyle = `rgba(${r.int(50, 110)},${r.int(80, 130)},${r.int(15, 40)},.7)`; x.fillRect(128 + Math.cos(t) * d, 128 + Math.sin(t) * d, 3, 3); } },
    leaves() { for (let i = 0; i < 45; i++) { const t = r() * 6.28, d = r() * 105; x.save(); x.translate(128 + Math.cos(t) * d, 128 + Math.sin(t) * d); x.rotate(r() * 6.28); x.fillStyle = `rgba(${r.int(90, 170)},${r.int(50, 100)},${r.int(15, 35)},.95)`; x.beginPath(); x.ellipse(0, 0, 11, 5, 0, 0, 6.3); x.fill(); x.strokeStyle = 'rgba(40,25,10,.6)'; x.beginPath(); x.moveTo(-11, 0); x.lineTo(11, 0); x.stroke(); x.restore(); } },
    prints() { for (let i = 0; i < 4; i++) { const px = 128 + (i % 2 ? 22 : -22), py = 30 + i * 62; x.fillStyle = 'rgba(20,18,16,.55)'; x.beginPath(); x.ellipse(px, py, 13, 24, 0, 0, 6.3); x.fill(); x.fillStyle = 'rgba(20,18,16,.4)'; for (let k = -3; k <= 3; k++) x.fillRect(px - 11, py + k * 6, 22, 3); } },
    hazard() { x.save(); x.beginPath(); x.rect(8, 100, 240, 56); x.clip(); x.fillStyle = 'rgba(220,160,20,.9)'; x.fillRect(8, 100, 240, 56); x.fillStyle = 'rgba(15,15,15,.9)'; for (let i = -60; i < 260; i += 48) { x.beginPath(); x.moveTo(i, 160); x.lineTo(i + 24, 160); x.lineTo(i + 84, 96); x.lineTo(i + 60, 96); x.fill(); } x.restore(); },
    stencil() { x.fillStyle = 'rgba(230,230,220,.8)'; x.font = 'bold 74px monospace'; x.textAlign = 'center'; x.fillText('C-Z', 128, 120); x.font = 'bold 30px monospace'; x.fillText('07 // 3015', 128, 165); for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(80 + i * 36, 185); x.lineTo(104 + i * 36, 203); x.lineTo(80 + i * 36, 221); x.lineTo(92 + i * 36, 221); x.lineTo(116 + i * 36, 203); x.lineTo(92 + i * 36, 185); x.fill(); } },
    grate() { x.fillStyle = 'rgba(60,62,66,.95)'; x.fillRect(28, 28, 200, 200); x.fillStyle = 'rgba(6,6,8,1)'; for (let i = 0; i < 10; i++) x.fillRect(42, 42 + i * 18, 172, 10); x.fillStyle = 'rgba(140,140,140,1)'; for (const [a, b] of [[35, 35], [221, 35], [35, 221], [221, 221]]) { x.beginPath(); x.arc(a, b, 4, 0, 6.3); x.fill(); } },
    drips() { for (let i = 0; i < 40; i++) { const px = r.range(20, 236), l = r.range(60, 230), w = r.range(2, 10), g = x.createLinearGradient(0, 10, 0, 10 + l); g.addColorStop(0, 'rgba(50,35,22,.5)'); g.addColorStop(1, 'rgba(50,35,22,0)'); x.fillStyle = g; x.fillRect(px, 10, w, l); } },
    oil() { smudge('5,5,8', 18, 45, 55, 0.35); for (let i = 0; i < 8; i++) blob(128 + r.range(-40, 40), 128 + r.range(-40, 40), 30, r.pick(['80,30,120', '20,90,110', '110,90,20']), 0.12); },
    glyph() { x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 3; for (const R of [110, 100, 60]) { x.beginPath(); x.arc(128, 128, R, 0, 6.3); x.stroke(); } x.beginPath(); for (let i = 0; i <= 10; i++) { const a = i * 2.513; x.lineTo(128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100); } x.stroke(); for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283; x.fillStyle = 'rgba(255,255,255,.8)'; if (r() < 0.7) x.fillRect(126 + Math.cos(a) * 118, 126 + Math.sin(a) * 118, 4, 4); } },
    scuff() { for (let i = 0; i < 60; i++) { const px = r.range(40, 200), py = r.range(50, 206); x.strokeStyle = r() < 0.5 ? 'rgba(220,220,220,.25)' : 'rgba(10,10,10,.3)'; x.lineWidth = r.range(0.6, 2); x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + 20, py + r.range(-10, 10), px + r.range(15, 40), py + r.range(-8, 8)); x.stroke(); } },
    puddle() { smudge('15,20,28', 22, 55, 55, 0.4); },
    contact() { const g = x.createRadialGradient(128, 128, 0, 128, 128, 124); g.addColorStop(0, 'rgba(0,0,0,.9)'); g.addColorStop(0.45, 'rgba(0,0,0,.7)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); },
    ring() { x.strokeStyle = 'rgba(230,200,120,.8)'; x.lineWidth = 8; x.setLineDash([30, 14]); x.beginPath(); x.arc(128, 128, 110, 0, 6.3); x.stroke(); x.setLineDash([]); x.lineWidth = 3; x.beginPath(); x.arc(128, 128, 94, 0, 6.3); x.stroke(); },
  };
  DECALS.forEach((k, i) => {
    x.save(); x.translate((i % N) * C, Math.floor(i / N) * C); x.beginPath(); x.rect(2, 2, C - 4, C - 4); x.clip(); draw[k]();
    // paint wears away in patches
    if (['hazard', 'stencil', 'ring', 'glyph'].includes(k)) { x.globalCompositeOperation = 'destination-out'; for (let j = 0; j < 160; j++) blob(r() * 256, r() * 256, r.range(2, 14), '0,0,0', r.range(0.3, 0.9)); }
    x.restore();
  });
  atlas = new THREE.CanvasTexture(cv); atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 4;
  return atlas;
}

// Collects decals and builds them as one lit mesh.
export class Decals {
  constructor(ground) { this.ground = ground; this.P = []; this.N = []; this.T = []; this.C = []; this.I = []; }
  // kind, centre, size, turn. `up` lays it on the floor; otherwise it hangs on a wall facing `ry`.
  add(kind, x, y, z, size, { ry = 0, a = 1, tint = 0xffffff, wall = false, aspect = 1 } = {}) {
    const i = DECALS.indexOf(kind); if (i < 0) return;
    const u0 = (i % N) / N, v0 = 1 - (Math.floor(i / N) + 1) / N, c = Math.cos(ry), s = Math.sin(ry), col = new THREE.Color(tint), base = this.P.length / 3;
    const seg = !wall && this.ground && size > 1 ? 4 : 1, hw = size / 2, hh = size * aspect / 2;
    for (let j = 0; j <= seg; j++) for (let k = 0; k <= seg; k++) {
      const fu = k / seg, fv = j / seg, lx = (fu * 2 - 1) * hw, ly = (fv * 2 - 1) * hh;
      if (wall) { this.P.push(x + lx * c + s * 0.03, y + ly, z - lx * s + c * 0.03); this.N.push(s, 0, c); }
      else { const wx = x + lx * c - ly * s, wz = z - lx * s - ly * c; this.P.push(wx, (y ?? this.ground(wx, wz)) + 0.025, wz); this.N.push(0, 1, 0); }
      this.T.push(u0 + fu / N, v0 + fv / N); this.C.push(col.r, col.g, col.b, a);
    }
    for (let j = 0; j < seg; j++) for (let k = 0; k < seg; k++) { const o = base + j * (seg + 1) + k, p = o + seg + 1; this.I.push(o, o + 1, p + 1, o, p + 1, p); }
  }
  build() {
    if (!this.I.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 4)); g.setIndex(this.I);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: makeAtlas(), vertexColors: true, transparent: true, depthWrite: false, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    m.receiveShadow = true; m.renderOrder = 2; m.userData.own = m.userData.ownMat = true;
    return m;
  }
}
