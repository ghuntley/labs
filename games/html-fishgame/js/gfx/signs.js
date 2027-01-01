// Hand-painted signboards, drawn into one canvas atlas.
import * as THREE from 'three';
import { rng } from '../util.js';

const SIGNS = {
  shop: [1024, 256, (g, w, h) => { board(g, w, h, '#1f6f78', 1); text(g, "SALTY MAE'S", w / 2, 92, 104, '#ffe9b0', '#0d3a40'); text(g, 'BAIT  •  TACKLE  •  AMMO', w / 2, 196, 54, '#ffb347', '#0d3a40', 'Rubik'); }],
  guns: [512, 160, (g, w, h) => { board(g, w, h, '#8a2f22', 2); text(g, 'GUNS', w / 2, 84, 100, '#fff0d0', '#3a100a'); }],
  bait: [512, 160, (g, w, h) => { board(g, w, h, '#c98a1e', 3); text(g, 'LIVE BAIT', w / 2, 84, 84, '#fff8e0', '#5a3a08'); }],
  beware: [512, 256, (g, w, h) => { board(g, w, h, '#e8dcc0', 4); text(g, 'BEWARE', w / 2, 78, 92, '#c8321e', '#f8f0e0'); text(g, 'OF FISH', w / 2, 180, 84, '#2a2a30', '#f8f0e0'); }],
  board: [768, 160, (g, w, h) => { board(g, w, h, '#6b4528', 5); text(g, 'HALL OF FINS', w / 2, 84, 92, '#ffd76a', '#2a1608'); }],
  range: [512, 160, (g, w, h) => { board(g, w, h, '#3f5a34', 6); text(g, 'GUN RANGE', w / 2, 84, 78, '#f4ecd0', '#1a2a14'); }],
  pier: [512, 128, (g, w, h) => { board(g, w, h, '#f0e6cc', 7); text(g, 'NO REFUNDS', w / 2, 68, 66, '#b8321e', '#fff'); }],
  wanted: [256, 320, (g, w, h) => {
    g.fillStyle = '#e9d7a8'; g.fillRect(0, 0, w, h); g.strokeStyle = '#7a5a30'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20);
    text(g, 'WANTED', w / 2, 52, 54, '#5a2a14', null); fishGlyph(g, w / 2, 150, 80, '#4a5a6a', true); text(g, "OL' CHOMPERS", w / 2, 240, 30, '#5a2a14', null, 'Rubik'); text(g, 'REWARD: LOADS', w / 2, 282, 24, '#a8321e', null, 'Rubik');
  }],
  open: [256, 128, (g, w, h) => { board(g, w, h, '#22282e', 8); text(g, 'OPEN', w / 2, 68, 72, '#ff6a5a', '#601010'); }],
  arrow: [512, 128, (g, w, h) => { board(g, w, h, '#a87a48', 9); text(g, 'LIGHTHOUSE →', w / 2, 68, 54, '#fff4dc', '#4a2a10', 'Rubik'); }],
  html: [512, 128, (g, w, h) => { g.fillStyle = '#10202a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#5fe3c8'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12); text(g, '<html_fishgame>', w / 2, 66, 46, '#5fe3c8', null, 'JBM'); }],
  target: [256, 256, (g, w, h) => { ['#f4f0e6', '#d8352a', '#f4f0e6', '#d8352a', '#f4f0e6'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(w / 2, h / 2, 126 - i * 25, 0, 7); g.fill(); }); }],
  menu: [256, 320, (g, w, h) => {
    g.fillStyle = '#26302c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#9a6a40'; g.lineWidth = 16; g.strokeRect(0, 0, w, h);
    text(g, 'TODAY', w / 2, 50, 40, '#ffd76a', null);
    ['Worms ..... 1¢', 'Lead ...... 5¢', 'Regret ... free', 'Ask about', 'the minigun'].forEach((t, i) => text(g, t, w / 2, 110 + i * 42, 24, '#f0f0e8', null, 'JBM'));
  }],
};

function board(g, w, h, c, seed) {
  const R = rng(seed * 31);
  g.fillStyle = c; g.fillRect(0, 0, w, h);
  const n = Math.max(2, Math.round(h / 64));
  for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${R() * 0.08})`; g.fillRect(0, (i * h) / n, w, h / n); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, (i * h) / n, w, 3); }
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(${R() < 0.6 ? '40,20,5' : '255,240,220'},${R() * 0.12})`; g.fillRect(R() * w, R() * h, 20 + R() * 120, 1 + R() * 3); }
  g.strokeStyle = 'rgba(40,22,8,.8)'; g.lineWidth = 12; g.strokeRect(6, 6, w - 12, h - 12);
  g.fillStyle = '#2a2a2a'; for (const [x, y] of [[22, 22], [w - 22, 22], [22, h - 22], [w - 22, h - 22]]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
}
function text(g, t, x, y, size, fill, stroke, font = 'Shrikhand') {
  g.font = `${font === 'Shrikhand' ? '' : '800 '}${size}px ${font}, "Arial Black", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (stroke) { g.lineJoin = 'round'; g.strokeStyle = stroke; g.lineWidth = size * 0.16; g.strokeText(t, x, y + size * 0.05); }
  g.fillStyle = fill; g.fillText(t, x, y);
}
export function fishGlyph(g, x, y, s, c, teeth) {
  g.fillStyle = c; g.beginPath(); g.ellipse(x, y, s, s * 0.55, 0, 0, 7); g.fill();
  g.beginPath(); g.moveTo(x - s * 0.8, y); g.lineTo(x - s * 1.4, y - s * 0.55); g.lineTo(x - s * 1.4, y + s * 0.55); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(x + s * 0.45, y - s * 0.15, s * 0.14, 0, 7); g.fill();
  g.fillStyle = '#000'; g.beginPath(); g.arc(x + s * 0.5, y - s * 0.15, s * 0.07, 0, 7); g.fill();
  if (teeth) { g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 5; i++) { g.lineTo(x + s * (0.2 + i * 0.16), y + s * (i % 2 ? 0.32 : 0.15)); } g.lineTo(x + s * 0.9, y + s * 0.1); g.lineTo(x + s * 0.2, y + s * 0.1); g.fill(); }
}

export class Signs {
  constructor() {
    const W = 2048, H = 1024, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'); this.uv = {}; let x = 0, y = 0, row = 0;
    const list = Object.entries(SIGNS).sort((a, b) => b[1][1] - a[1][1]);
    for (const [id, [w, h, fn]] of list) {
      if (x + w > W) { x = 0; y += row; row = 0; }
      const c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d');
      // shrink overlong text to fit
      const mt = q.fillText.bind(q), st = q.strokeText.bind(q);
      q.fillText = (t, a, b) => mt(t, a, b, w - 50); q.strokeText = (t, a, b) => st(t, a, b, w - 50);
      fn(q, w, h); g.drawImage(c, x, y);
      this.uv[id] = { u0: x / W, v0: 1 - (y + h) / H, u1: (x + w) / W, v1: 1 - y / H, aspect: w / h };
      x += w; row = Math.max(row, h);
    }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    this.mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.P = []; this.N = []; this.T = []; this.I = [];
  }
  // place a sign of width w in the kit's current frame, facing +z
  add(k, id, x, y, z, w, ry = 0, rx = 0) {
    const s = this.uv[id], h = w / s.aspect;
    k.push(x, y, z, ry, rx);
    const b = this.P.length / 3, n = new THREE.Vector3(0, 0, 1).transformDirection(k.m);
    for (const [px, py, u, v] of [[-w / 2, -h / 2, s.u0, s.v0], [w / 2, -h / 2, s.u1, s.v0], [w / 2, h / 2, s.u1, s.v1], [-w / 2, h / 2, s.u0, s.v1]]) {
      const p = new THREE.Vector3(px, py, 0).applyMatrix4(k.m); this.P.push(p.x, p.y, p.z); this.N.push(n.x, n.y, n.z); this.T.push(u, v);
    }
    this.I.push(b, b + 1, b + 2, b, b + 2, b + 3); k.pop();
    return h;
  }
  // sign with a wooden backing
  backed(k, id, x, y, z, w, ry = 0, both = false) {
    const h = w / this.uv[id].aspect;
    k.push(x, y, z, ry); k.mat('#5a3a20', 'wood').box(0, 0, 0, w + 0.08, h + 0.08, 0.06);
    this.add(k, id, 0, 0, 0.035, w); if (both) this.add(k, id, 0, 0, -0.035, w, Math.PI); k.pop();
    return h;
  }
  mesh() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.T, 2)); g.setIndex(this.I);
    const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; return m;
  }
}
