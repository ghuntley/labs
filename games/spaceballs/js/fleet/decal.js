// Lettering and markings drawn at runtime into shared canvas atlases.
import * as THREE from '../gfx/three.js';
import { adopt } from '../gfx/seams.js';
import { assetUrl } from '../app/assets.js';
import { SU, GI } from './surf.js';

const FALLBACK = { wide: '"Arial Black", sans-serif', cond: '"Arial Narrow", Impact, sans-serif', marker: '"Comic Sans MS", cursive', serif: 'Georgia, serif', retro: '"Trebuchet MS", sans-serif', term: 'monospace', script: 'cursive' };
let fonts = null;
export function loadFonts() {
  return (fonts ||= Promise.all(Object.keys(FALLBACK).map(async k => {
    try { const f = new FontFace('sbw-' + k, `url(${assetUrl(`fleet/fonts/${k}.woff2`)})`); await f.load(); document.fonts.add(f); } catch (e) { /* fall back to system fonts */ }
  })));
}
export const font = (k, px, w = '') => `${w} ${Math.max(1, px).toFixed(1)}px "sbw-${k}", ${FALLBACK[k] || 'sans-serif'}`;

// Fit and draw centred lines inside a box.
export function text(c, lines, x, y, w, h, { f = 'cond', fill = '#fff', size = 0.8, lead = 1.1, align = 'center', stroke, lw = 0.08, weight = '', track = 0 } = {}) {
  lines = [].concat(lines);
  let s = (h / (lines.length * lead)) * size;
  const set = () => { c.font = font(f, s, weight); if ('letterSpacing' in c) c.letterSpacing = track ? `${track * s}px` : '0px'; };
  set();
  const wide = Math.max(...lines.map(l => c.measureText(l).width), 1);
  if (wide > w) { s *= w / wide; set(); }
  c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = fill;
  const tx = align === 'center' ? x + w / 2 : align === 'left' ? x : x + w;
  lines.forEach((l, i) => {
    const ty = y + h / 2 + (i - (lines.length - 1) / 2) * s * lead + s * 0.04;
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = s * lw; c.lineJoin = 'round'; c.strokeText(l, tx, ty); }
    c.fillText(l, tx, ty);
  });
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  return s;
}
export function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); }
export function heart(c, x, y, s, fill = '#d02030') {
  c.fillStyle = fill; c.beginPath(); c.moveTo(x, y + s * 0.45);
  c.bezierCurveTo(x - s * 0.9, y - s * 0.1, x - s * 0.45, y - s * 0.75, x, y - s * 0.25);
  c.bezierCurveTo(x + s * 0.45, y - s * 0.75, x + s * 0.9, y - s * 0.1, x, y + s * 0.45); c.fill();
}
export function star(c, x, y, r, n = 5, k = 0.45, rot = -Math.PI / 2) {
  c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n, q = i % 2 ? r * k : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath();
}
export function hazard(c, x, y, w, h, a = '#e8b020', b = '#151515', step = h) {
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = a; c.fillRect(x, y, w, h); c.fillStyle = b;
  for (let i = -h; i < w + h; i += step * 2) { c.beginPath(); c.moveTo(x + i, y + h); c.lineTo(x + i + step, y + h); c.lineTo(x + i + step + h, y); c.lineTo(x + i + h, y); c.fill(); }
  c.restore();
}
// Speckle away some paint so markings look used.
export function scuff(c, w, h, n = 60, seed = 3, a = 0.5) {
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  c.save(); c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < n; i++) { c.fillStyle = `rgba(0,0,0,${a * r()})`; const q = (0.004 + r() * 0.02) * Math.max(w, h); c.fillRect(r() * w, r() * h, q * (1 + r() * 3), q * 0.5); }
  c.restore();
}

// A shelf-packed atlas. add(key, aspect, draw, px) reserves and paints a cell.
export class Atlas {
  constructor(size = 2048) {
    this.size = size; this.c = document.createElement('canvas'); this.c.width = this.c.height = size;
    this.x = this.c.getContext('2d'); this.cells = new Map(); this.cx = 0; this.cy = 0; this.row = 0; this.pad = 4;
    this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
  }
  add(key, aspect, draw, px = 256) {
    if (this.cells.has(key)) return this.cells.get(key);
    let w = Math.round(aspect >= 1 ? px : px * aspect), h = Math.round(aspect >= 1 ? px / aspect : px);
    w = Math.max(8, Math.min(w, this.size - 8)); h = Math.max(8, h);
    const p = this.pad;
    if (this.cx + w + p * 2 > this.size) { this.cx = 0; this.cy += this.row; this.row = 0; }
    if (this.cy + h + p * 2 > this.size) { console.warn('atlas full', key); return this.cells.values().next().value; }
    const X = this.cx + p, Y = this.cy + p; this.cx += w + p * 2; this.row = Math.max(this.row, h + p * 2);
    const S = this.size, cell = { x: X, y: Y, w, h, uv: [X / S, 1 - (Y + h) / S, (X + w) / S, 1 - Y / S] };
    this.cells.set(key, cell); this.paint(cell, draw);
    return cell;
  }
  paint(cell, draw) {
    const c = this.x; c.save(); c.beginPath(); c.rect(cell.x, cell.y, cell.w, cell.h); c.clip(); c.clearRect(cell.x, cell.y, cell.w, cell.h);
    c.translate(cell.x, cell.y); draw(c, cell.w, cell.h); c.restore(); this.tex.needsUpdate = true;
  }
  dispose() { this.tex.dispose(); }
}

// Collects quads that sample an atlas. glow > 0 makes the quad self lit.
export class Quads {
  constructor() { this.P = []; this.N = []; this.T = []; this.C = []; this.I = []; }
  // centre, half-extent vectors x and y
  add(cell, p, x, y, { glow = 0, tint = [1, 1, 1], a = 1, lift = 0 } = {}) {
    const n = new THREE.Vector3().crossVectors(x, y).normalize(), b = this.P.length / 3, [u0, v0, u1, v1] = cell.uv;
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      this.P.push(p.x + x.x * i + y.x * j + n.x * lift, p.y + x.y * i + y.y * j + n.y * lift, p.z + x.z * i + y.z * j + n.z * lift);
      this.N.push(n.x, n.y, n.z); this.T.push(i < 0 ? u0 : u1, j < 0 ? v0 : v1); this.C.push(tint[0], tint[1], tint[2], glow > 0 ? glow : -a);
    }
    this.I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    return this;
  }
  get empty() { return !this.I.length; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.T, 2)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(this.C, 4)); g.setIndex(this.I);
    g.computeBoundingSphere(); return g;
  }
}

// Lit paint and self-lit panels in one transparent pass.
export function decalMaterial(tex, { rough = 0.55, amb = 0, side = THREE.FrontSide, extra = null } = {}) {
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: rough, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side });
  const u = { sGlow: SU.sGlow, uQ: { value: new THREE.Vector4(1, 1, amb, 0) }, ...(extra?.uniforms || {}) };
  m.userData.u = u;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aQ; varying vec4 vQ;' + (extra ? ' varying vec3 vW;' : '')).replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = aQ;');
    if (extra) sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vQ; uniform vec4 uQ; uniform float sGlow;\n' + (extra ? `${extra.defs}\n${GI}\nvarying vec3 vW; ${extra.fhead}` : ''))
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 qc = diffuseColor.rgb * vQ.rgb; float qg = max(vQ.a, 0.);
        if (vQ.a < 0.) diffuseColor.a *= -vQ.a;
        diffuseColor.a *= uQ.y; if (diffuseColor.a < .01) discard;
        diffuseColor.rgb = qg > 0. ? qc * .15 : qc;`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += qc * (qg * uQ.x * sGlow + (qg > 0. ? 0. : uQ.z));');
    if (extra) sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `{ float sAO = 1., pomZ = 0.; vec3 rT = vec3(0.), base = diffuseColor.rgb, wN = inverseTransformDirection(normal, viewMatrix);
      float ambK = mix(${extra.amb.toFixed(3)}, 1., sGi); reflectedLight.indirectDiffuse *= ambK; reflectedLight.indirectSpecular *= ambK;
      ${extra.light}
      if (qg > 0.) { reflectedLight.indirectDiffuse *= .3; reflectedLight.directDiffuse *= .3; } }`);
  };
  m.customProgramCacheKey = () => 'wdecal' + (extra ? extra.key + extra.amb : '');
  adopt(m, 'surf');
  return m;
}
