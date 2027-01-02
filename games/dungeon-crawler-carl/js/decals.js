// Painted surface detail: grime, cracks, contact shadows, rugs and posters, batched from one atlas.
import * as THREE from './three.js';
import { patch, keepAlpha } from './atmos.js';
import { LIGHTS, withLights, lightKey } from './light.js';
import { rng, TAU } from '../core/util.js';

const N = 6, ROWS = 4, S = 256;
const CELLS = ['shade', 'stain', 'crack', 'drip', 'soot', 'scorch', 'blood', 'moss', 'rug', 'oval', 'poster1', 'poster2', 'poster3', 'smiley', 'hazard', 'goo',
  'contact', 'skirt', 'prints', 'scuff', 'grit', 'papers', 'tally', 'leak'];
let atlas = null, mat = null, matKey = -1;

function paint() {
  const c = document.createElement('canvas'); c.width = N * S; c.height = ROWS * S; const g = c.getContext('2d'), r = rng(77);
  const blob = (x, y, R, col, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(x - R, y - R, R * 2, R * 2); };
  const smudge = (col, n, a, spread = 60) => { for (let i = 0; i < n; i++) { const t = r() * TAU, d = Math.sqrt(r()) * spread; blob(128 + Math.cos(t) * d, 128 + Math.sin(t) * d, 12 + r() * 40, col, a); } };
  const crack = (x, y, a, len, w) => {
    g.strokeStyle = 'rgba(10,8,6,0.85)'; g.lineCap = 'round';
    while (len > 0 && w > 0.5) { const l = 8 + r() * 14; a += (r() - 0.5) * 0.9; const nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); if (r() < 0.25) crack(nx, ny, a + (r() < 0.5 ? 0.8 : -0.8), len * 0.5, w * 0.6); x = nx; y = ny; len -= l; w *= 0.93; }
  };
  const poster = (bg, fg, title, art) => {
    g.fillStyle = '#1a1410'; g.fillRect(28, 8, 200, 240); g.fillStyle = bg; g.fillRect(36, 16, 184, 224);
    art(); g.fillStyle = fg; g.textAlign = 'center'; g.font = '900 30px Impact, "Arial Black", sans-serif';
    const m = g.measureText(title).width; if (m > 170) g.font = `900 ${30 * 170 / m}px Impact, "Arial Black", sans-serif`;
    g.fillText(title, 128, 222);
  };
  const D = {
    shade() { const gr = g.createRadialGradient(128, 128, 20, 128, 128, 124); gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S); },
    stain() { smudge('20,14,8', 26, 0.16); },
    crack() { for (let i = 0; i < 5; i++) crack(128, 128, i * 1.3 + r(), 110, 5); blob(128, 128, 30, '10,8,6', 0.5); },
    drip() { for (let i = 0; i < 22; i++) { const x = 20 + r() * 216, l = 60 + r() * 180, w = 3 + r() * 14, gr = g.createLinearGradient(0, 0, 0, l); gr.addColorStop(0, 'rgba(15,12,8,0.4)'); gr.addColorStop(1, 'rgba(15,12,8,0)'); g.fillStyle = gr; g.fillRect(x, 4, w, l); } },
    soot() { for (let i = 0; i < 30; i++) { const t = r(); blob(128 + (r() - 0.5) * (30 + t * 90), 220 - t * 170, 20 + t * 40, '8,6,5', 0.22 * (1 - t * 0.6)); } },
    scorch() { blob(128, 128, 110, '5,4,3', 0.8); for (let i = 0; i < 24; i++) { const t = r() * TAU; for (let k = 0; k < 5; k++) blob(128 + Math.cos(t) * (40 + k * 16), 128 + Math.sin(t) * (40 + k * 16), 18 - k * 2, '5,4,3', 0.3); } },
    blood() { smudge('50,8,5', 14, 0.35, 35); for (let i = 0; i < 30; i++) { const t = r() * TAU, d = 40 + r() * 70; g.fillStyle = 'rgba(60,6,4,0.7)'; g.beginPath(); g.arc(128 + Math.cos(t) * d, 128 + Math.sin(t) * d, 1 + r() * 5, 0, TAU); g.fill(); } },
    moss() { smudge('28,36,18', 50, 0.14, 80); },
    rug() {
      g.fillStyle = '#5a1a16'; g.fillRect(16, 8, 224, 240); g.strokeStyle = '#c8a060'; g.lineWidth = 6; g.strokeRect(30, 22, 196, 212); g.strokeStyle = '#1e2a4a'; g.lineWidth = 10; g.strokeRect(46, 38, 164, 180);
      for (let i = 0; i < 3; i++) { g.fillStyle = i === 1 ? '#c8a060' : '#1e2a4a'; g.beginPath(); g.moveTo(128, 58 + i * 50); g.lineTo(170, 88 + i * 50); g.lineTo(128, 118 + i * 50); g.lineTo(86, 88 + i * 50); g.fill(); }
      smudge('30,20,10', 20, 0.12, 90);
    },
    oval() {
      for (let i = 0; i < 40; i++) { const v = 88 + (i % 2) * 10 + (i < 4 || (i > 8 && i < 11) ? -22 : 0) + r() * 8; g.fillStyle = `rgb(${v},${v * 0.98},${v * 0.95})`; g.beginPath(); g.ellipse(128, 128, 122 - i * 3, 122 - i * 3, 0, 0, TAU); g.fill(); }
      g.globalCompositeOperation = 'source-atop'; smudge('40,36,30', 40, 0.15, 100); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},0.08)`; g.fillRect(r() * S, r() * S, 3, 2); } g.globalCompositeOperation = 'source-over';
    },
    poster1() { poster('#f0c030', '#b01818', 'PROMOCJA!', () => { g.fillStyle = '#7a8aa8'; g.beginPath(); g.ellipse(128, 120, 60, 50, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(128, 150, 50, 30, 0, 0, TAU); g.fill(); g.fillStyle = '#fff'; for (const s of [-1, 1]) { g.beginPath(); g.arc(128 + s * 22, 100, 12, 0, TAU); g.fill(); } g.fillStyle = '#000'; for (const s of [-1, 1]) { g.beginPath(); g.arc(128 + s * 22, 102, 6, 0, TAU); g.arc(128 + s * 14, 150, 6, 0, TAU); g.fill(); } }); },
    poster2() { poster('#2a6ac0', '#fff', 'ZABAWKA!', () => { g.fillStyle = '#c8a070'; g.beginPath(); g.ellipse(128, 130, 26, 60, 0.3, 0, TAU); g.fill(); g.beginPath(); g.arc(146, 72, 26, 0, TAU); g.fill(); g.fillStyle = '#3a2a20'; g.fillRect(124, 64, 46, 12); g.fillStyle = '#fff'; for (const s of [-1, 1]) { g.beginPath(); g.arc(146 + s * 10, 70, 5, 0, TAU); g.fill(); } }); },
    poster3() { poster('#a82010', '#ffd060', 'HOT WINGS', () => { g.fillStyle = '#e08a30'; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(90 + (i % 3) * 38, 100 + (i > 2) * 45, 26, 18, i, 0, TAU); g.fill(); } g.fillStyle = '#ffd060'; g.beginPath(); g.moveTo(128, 30); g.quadraticCurveTo(160, 60, 128, 80); g.quadraticCurveTo(96, 60, 128, 30); g.fill(); }); },
    smiley() { g.strokeStyle = 'rgba(200,205,215,0.85)'; g.lineWidth = 12; g.lineCap = 'round'; g.shadowColor = '#ccc'; g.shadowBlur = 8; g.beginPath(); g.arc(128, 128, 90, 0.2, TAU + 0.4); g.stroke(); g.beginPath(); g.arc(128, 135, 52, 0.3, PI_ - 0.3); g.stroke(); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(128 + s * 30, 90); g.lineTo(128 + s * 30, 110); g.stroke(); } g.shadowBlur = 0; },
    hazard() { g.fillStyle = '#d8a820'; g.fillRect(0, 96, S, 64); g.fillStyle = '#151515'; g.save(); g.beginPath(); g.rect(0, 96, S, 64); g.clip(); for (let x = -64; x < S; x += 64) { g.beginPath(); g.moveTo(x, 160); g.lineTo(x + 32, 160); g.lineTo(x + 96, 96); g.lineTo(x + 64, 96); g.fill(); } g.restore(); g.globalCompositeOperation = 'destination-out'; smudge('0,0,0', 30, 0.4, 110); g.globalCompositeOperation = 'source-over'; },
    goo() { smudge('70,90,20', 24, 0.3, 55); },
    contact() { // the tight dark core where something meets the floor
      g.save(); g.shadowColor = 'rgba(0,0,0,1)'; g.shadowBlur = 26; g.shadowOffsetX = 1000; g.fillStyle = '#000';
      for (let i = 0; i < 2; i++) { g.beginPath(); g.roundRect ? g.roundRect(52 - 1000, 52, 152, 152, 40) : g.rect(52 - 1000, 52, 152, 152); g.fill(); } g.restore();
    },
    skirt() { const gr = g.createLinearGradient(0, S, 0, 0); gr.addColorStop(0, 'rgba(0,0,0,0.8)'); gr.addColorStop(0.25, 'rgba(0,0,0,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S);
      g.globalCompositeOperation = 'destination-in'; const e = g.createLinearGradient(0, 0, S, 0); e.addColorStop(0, 'rgba(0,0,0,0)'); e.addColorStop(0.12, '#000'); e.addColorStop(0.88, '#000'); e.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = e; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'source-over'; },
    prints() { for (let i = 0; i < 6; i++) { const x = 128 + (i % 2 ? 16 : -16) + (r() - 0.5) * 8, y = 232 - i * 40; g.fillStyle = `rgba(25,18,12,${0.5 - i * 0.07})`; g.beginPath(); g.ellipse(x, y - 8, 9, 13, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(x, y + 13, 7, 7, 0, 0, TAU); g.fill(); } },
    scuff() { g.lineCap = 'round'; for (let i = 0; i < 40; i++) { const x = 50 + r() * 150, y = 60 + r() * 130, l = 10 + r() * 50; g.strokeStyle = `rgba(15,12,10,${0.1 + r() * 0.3})`; g.lineWidth = 1 + r() * 5; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 8 + r() * 16, x + l, y + (r() - 0.5) * 14); g.stroke(); } },
    grit() { for (let i = 0; i < 260; i++) { const t = r() * TAU, d = Math.pow(r(), 0.8) * 115, v = 50 + r() * 70; g.fillStyle = `rgba(${v},${v * 0.92},${v * 0.82},0.9)`; g.beginPath(); g.ellipse(128 + Math.cos(t) * d, 128 + Math.sin(t) * d, 1 + r() * 4, 1 + r() * 3, r() * 3, 0, TAU); g.fill(); } },
    papers() { for (let i = 0; i < 7; i++) { g.save(); g.translate(60 + r() * 136, 60 + r() * 136); g.rotate(r() * TAU); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(-20, -26, 46, 58); g.fillStyle = `rgb(${190 + r() * 40},${185 + r() * 30},${165 + r() * 30})`; g.fillRect(-23, -29, 46, 58); g.fillStyle = 'rgba(40,40,50,0.5)'; for (let y = -22; y < 22; y += 6) g.fillRect(-17, y, 20 + r() * 14, 2); g.restore(); } },
    tally() { g.strokeStyle = 'rgba(215,210,195,0.7)'; g.lineWidth = 5; g.lineCap = 'round'; for (let k = 0; k < 6; k++) { const x = 30 + (k % 3) * 70, y = 50 + Math.floor(k / 3) * 90; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(x + i * 12, y + r() * 6); g.lineTo(x + i * 12 + (r() - 0.5) * 6, y + 60); g.stroke(); } g.beginPath(); g.moveTo(x - 8, y + 48); g.lineTo(x + 46, y + 12); g.stroke(); } },
    leak() { for (let i = 0; i < 16; i++) { const x = 70 + r() * 116, l = 80 + r() * 160, w = 4 + r() * 16, gr = g.createLinearGradient(0, 10, 0, l); gr.addColorStop(0, 'rgba(90,40,14,0.55)'); gr.addColorStop(1, 'rgba(90,40,14,0)'); g.fillStyle = gr; g.fillRect(x, 10, w, l); } blob(128, 24, 50, '80,36,12', 0.5); },
  };
  CELLS.forEach((k, i) => { g.save(); g.translate((i % N) * S, Math.floor(i / N) * S); g.beginPath(); g.rect(2, 2, S - 4, S - 4); g.clip(); D[k](); g.restore(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const PI_ = Math.PI;

function material() {
  if (mat && matKey === lightKey()) return mat;
  mat?.dispose(); matKey = lightKey(); atlas ||= paint();
  return (mat = lit(atlas, true));
}
function lit(map, vertexColors, glow = 0) {
  return keepAlpha(patch(new THREE.MeshStandardMaterial({ map, vertexColors, transparent: true, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), 'decal' + lightKey() + (glow ? 'g' : ''), sh => {
    Object.assign(sh.uniforms, LIGHTS);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = withLights(sh.fragmentShader).replace('#include <common>', `#include <common>\nvarying vec3 vW;`)
      .replace('#include <aomap_fragment>', 'practical(vW, 1.0);' + (glow ? ` reflectedLight.indirectDiffuse += diffuseColor.rgb * ${glow.toFixed(2)};` : ''));
  }));
}

// What crawlers have sprayed around the dungeon: lines, arrow direction, and what Carl does to it.
const SPRAYS = {
  'Graffiti': { lines: ['2 CROSSROADS EAST', '3 SOUTH', 'STAIRS + PEOPLE'], arrow: 1 },
  'Warning': { lines: ['THIS ROAD IS SAFE', '1.5 MILES THIS WAY', 'DO NOT GO DEEPER!'], arrow: 1, floor: true },
  'Painted arrow': { lines: ['PEOPLE', 'THIS WAY'], arrow: -1, after: 'blot' },
  'Second sign': { lines: ['2 BLOCKS', 'SOUTH'], arrow: 1, after: '12' },
};
/** Hand-sprayed lettering on a wall or the floor. `userData.mark()` applies Carl's alteration. */
export function makeSpray(label, floor) {
  const S = SPRAYS[label] || { lines: ['STAIRS'], arrow: 1 }, W = 768, H = floor ? 512 : 448;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const draw = marked => {
    const r = rng(label.length * 31 + 5); g.clearRect(0, 0, W, H);
    const ink = (col, blur = 6) => { g.fillStyle = g.strokeStyle = g.shadowColor = col; g.shadowBlur = blur; g.lineCap = g.lineJoin = 'round'; };
    const red = 'rgba(235,40,30,0.97)'; ink(red);
    const stroke = (pts, w) => { g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x + (r() - 0.5) * 8, y + (r() - 0.5) * 8) : g.moveTo(x, y)); g.stroke(); };
    const drips = (x0, x1, y, n) => { if (floor) return; for (let i = 0; i < n; i++) { const x = x0 + r() * (x1 - x0), l = 14 + r() * 50; g.lineWidth = 2 + r() * 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y + l); g.stroke(); } };
    const row = (H - 150) / S.lines.length, size = Math.min(104, row * 0.82);
    S.lines.forEach((t, i) => {
      if (marked && S.after === '12' && i === 0) t = '1' + t;
      const font = k => `900 ${k}px "Marker Felt", "Chalkboard SE", "Comic Sans MS", Impact, "Arial Black", sans-serif`;
      g.font = font(size); let w = g.measureText(t).width * 1.08; const k = Math.min(1, (W - 90) / w); g.font = font(size * k); w *= k;
      let x = (W - w) / 2; const y = 30 + row * (i + 0.8);
      for (const ch of t) { g.save(); g.translate(x, y + (r() - 0.5) * 10 - (x - W / 2) * 0.03); g.rotate((r() - 0.5) * 0.16); g.fillText(ch, 0, 0); g.restore(); x += g.measureText(ch).width * 1.08; }
      drips((W - w) / 2, (W + w) / 2, y - 6, 5);
    });
    const y = H - 70, d = S.arrow, a = W / 2 - d * 230, b = W / 2 + d * 230;
    stroke([[a, y + 6], [W / 2, y - 4], [b, y]], 22); stroke([[b - d * 70, y - 42], [b, y], [b - d * 64, y + 40]], 22); drips(W / 2 - 220, W / 2 + 220, y + 8, 7);
    g.shadowBlur = 0; g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${0.15 + r() * 0.4})`; g.fillRect(r() * W, r() * H, 2 + r() * 7, 1 + r() * 3); }
    g.globalCompositeOperation = 'source-over';
    if (marked && S.after === 'blot') { ink('rgba(14,13,14,0.97)', 14); const pts = []; for (let i = 0; i < 16; i++) pts.push([i % 2 ? W - 120 - r() * 110 : 120 + r() * 110, 60 + i * 22 + (r() - 0.5) * 50]); stroke(pts, 46); drips(120, W - 120, H - 110, 10); g.shadowBlur = 0; }
    tex.needsUpdate = true;
  };
  draw(false);
  const w = floor ? 3.4 : 2.6, geo = new THREE.PlaneGeometry(w, w * H / W);
  if (floor) geo.rotateX(-Math.PI / 2).translate(0, 0.03, 0); else geo.translate(0, 1.75, 0);
  const m = new THREE.Mesh(geo, lit(tex, false, 0.35)); m.renderOrder = 2; m.receiveShadow = true;
  m.userData.mark = () => { if (S.after && !m.userData.marked) { m.userData.marked = true; draw(true); } };
  m.userData.free = () => { geo.dispose(); tex.dispose(); m.material.dispose(); };
  return m;
}

export class Decals {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; this.owned = []; this.owner = null; }
  /** Hides the shadows cast by whatever stood where `test` holds. */
  remove(test) {
    for (const o of this.owned) if (test(o)) for (let k = 0; k < 4; k++) this.c[(o.b + k) * 4 + 3] = 0;
    this.owned = this.owned.filter(o => !test(o));
    if (this.geo) { this.geo.attributes.color.array.set(this.c); this.geo.attributes.color.needsUpdate = true; }
  }
  quad(k, o, u, v, n, a, col) {
    const i = CELLS.indexOf(k), x0 = (i % N) / N, y0 = 1 - (Math.floor(i / N) + 1) / ROWS, e = 1 / N, ev = 1 / ROWS, b = this.p.length / 3, cc = col ? new THREE.Color(col) : { r: 1, g: 1, b: 1 };
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      this.p.push(o[0] + u[0] * s + v[0] * t, o[1] + u[1] * s + v[1] * t, o[2] + u[2] * s + v[2] * t); this.n.push(...n);
      this.uv.push(x0 + (s + 1) / 2 * e, y0 + (t + 1) / 2 * ev); this.c.push(cc.r, cc.g, cc.b, a);
    }
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
    if (this.owner) this.owned.push({ ...this.owner, b });
  }
  /** On the floor, w across and d along the heading ry. */
  floor(k, x, z, w, d = w, ry = 0, a = 1, col = null, y = 0.012) { const c = Math.cos(ry), s = Math.sin(ry); this.quad(k, [x, y, z], [c * w / 2, 0, -s * w / 2], [-s * d / 2, 0, -c * d / 2], [0, 1, 0], a, col); }
  /** On a wall whose face looks along ry. */
  wall(k, x, y, z, ry, w, h = w, a = 1, col = null) { const c = Math.cos(ry), s = Math.sin(ry); this.quad(k, [x + s * 0.015, y, z + c * 0.015], [c * w / 2, 0, -s * w / 2], [0, h / 2, 0], [s, 0, c], a, col); }
  build() {
    if (!this.i.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 4)); g.setIndex(this.i);
    this.geo = g;
    const m = new THREE.Mesh(g, material()); m.receiveShadow = true; m.renderOrder = 1; return m;
  }
}
