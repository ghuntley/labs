// Hand-painted surfaces (signs, banners, crests, posters, stage flats) packed into one atlas per set.
import * as THREE from '../../../vendor/three.module.min.js';
import { rng } from '../../../core/math.js';

export const TITLE = '"Royal", Georgia, serif', BODY = '"Storybook", "Trebuchet MS", sans-serif';
export async function fonts() { try { await Promise.race([Promise.all([document.fonts.load('800 40px Royal'), document.fonts.load('700 40px Storybook')]), new Promise(r => setTimeout(r, 1500))]); } catch { /* fallback faces */ } }

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

export class Atlas {
  constructor(size = 2048) { this.size = size; this.k = size / 2048; this.items = new Map(); this.quads = []; this.pages = []; }
  // Returns a handle; w,h in pixels at full quality.
  add(key, w, h, draw, o = {}) {
    let it = this.items.get(key); if (it) return it;
    it = { key, w: Math.max(8, Math.round(w * this.k)), h: Math.max(8, Math.round(h * this.k)), W: w, H: h, draw, o };
    this.items.set(key, it); return it;
  }
  // Place art in the world. Corners counter-clockwise from bottom left.
  quad(it, a, b, c, d, o = {}) { this.quads.push({ it, pts: [a, b, c, d], ...o }); return this; }
  // Upright rectangle centred at (x,y,z) facing yaw.
  rect(it, x, y, z, w, h, yaw = 0, o = {}) {
    const rx = Math.cos(yaw) * w / 2, rz = -Math.sin(yaw) * w / 2, t = o.tilt || 0, fx = Math.sin(yaw) * Math.sin(t) * h / 2, fz = Math.cos(yaw) * Math.sin(t) * h / 2, uy = Math.cos(t) * h / 2;
    return this.quad(it, [x - rx + fx, y - uy, z - rz + fz], [x + rx + fx, y - uy, z + rz + fz], [x + rx - fx, y + uy, z + rz - fz], [x - rx - fx, y + uy, z - rz - fz], o);
  }
  // Place using a Geo's current transform: rectangle in local XY facing +Z.
  on(g, it, x, y, z, w, h, o = {}) { return this.quad(it, g.w(x - w / 2, y - h / 2, z), g.w(x + w / 2, y - h / 2, z), g.w(x + w / 2, y + h / 2, z), g.w(x - w / 2, y + h / 2, z), o); }
  // Subdivided hanging cloth in a Geo's frame, top edge at y.
  hang(g, it, x, y, z, w, h, o = {}) {
    const nu = o.nu || 6, nv = o.nv || 8, grid = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, wave = Math.sin(u * 9 + (o.ph || 0)) * (o.wave ?? 0.04) * (0.3 + v) + (o.billow || 0) * Math.sin(v * Math.PI) * Math.sin(u * Math.PI); grid.push([g.w(x + (u - 0.5) * w, y - v * h, z + wave), u, 1 - v, (o.wind ?? 0.6) * v * v]); }
    this.quads.push({ it, grid, nu, nv, ...o, cloth: true }); return this;
  }
  pack() {
    const items = [...this.items.values()].sort((a, b) => b.h - a.h), S = this.size, pad = 4;
    let page = null, x = 0, y = 0, row = 0;
    const fresh = () => { page = { c: canvas(S, S), items: [] }; this.pages.push(page); x = y = pad; row = 0; };
    for (const it of items) {
      if (!page) fresh();
      if (x + it.w + pad > S) { x = pad; y += row + pad; row = 0; }
      if (y + it.h + pad > S) fresh();
      it.x = x; it.y = y; it.page = page; page.items.push(it); x += it.w + pad; row = Math.max(row, it.h);
      const c = page.c.getContext('2d'); c.save(); c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip(); c.translate(it.x, it.y); c.scale(this.k, this.k);
      it.draw(c, it.W, it.H, rng(it.key.length * 977 + it.W)); c.restore();
    }
    this.packed = true;
  }
  uv(it, u, v) { const S = this.size; return [(it.x + 1 + u * (it.w - 2)) / S, 1 - (it.y + 1 + (1 - v) * (it.h - 2)) / S]; }
  material(R, page, kind) {
    page.tex ||= Object.assign(new THREE.CanvasTexture(page.c), { colorSpace: THREE.SRGBColorSpace, anisotropy: 4 });
    const key = 'm' + kind; if (page[key]) return page[key];
    const m = new THREE.MeshStandardMaterial({ map: page.tex, roughness: kind === 'cloth' ? 0.85 : 0.7, alphaTest: 0.4, side: THREE.DoubleSide });
    if (kind === 'lit' || kind === 'soft') { m.emissive = new THREE.Color(1, 1, 1); m.emissiveMap = page.tex; m.emissiveIntensity = kind === 'lit' ? 1.1 : 0.35; m.color.setScalar(kind === 'lit' ? 0.5 : 0.8); }
    if (kind === 'decal') { m.alphaTest = 0; m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
    if (kind === 'cloth' && R.patch) R.patch(m, { key: 'qcloth', vHead: 'attribute float sway;', vWorld: 's3w.xyz += windAt(s3w.xyz, sway * 1.4);', fSurf: 'gSheen = .6; gSss = .35; gThin = .6; gSssC = vec3(1., .95, .9); gRim = .4;' });
    else R.shade(m, kind === 'cloth' ? { kind: 'cloth', fill: 0.2 } : { kind: 'default', grime: kind === 'lit' || kind === 'soft' ? 0 : 0.15, rim: 0.1 });
    return (page[key] = m);
  }
  geometry(quads) {
    const P = [], U = [], W = [], I = [];
    for (const q of quads) {
      const b = P.length / 3;
      if (q.grid) { for (const [p, u, v, w] of q.grid) { P.push(...p); U.push(...this.uv(q.it, u, v)); W.push(w); } for (let j = 0; j < q.nv; j++) for (let i = 0; i < q.nu; i++) { const k = b + j * (q.nu + 1) + i; I.push(k, k + q.nu + 1, k + q.nu + 2, k, k + q.nu + 2, k + 1); } }
      else { const [u0, v0, u1, v1] = q.sub || [0, 0, 1, 1]; [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].forEach(([u, v], i) => { P.push(...q.pts[i]); U.push(...this.uv(q.it, u, v)); W.push(0); }); I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('sway', new THREE.Float32BufferAttribute(W, 1)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  group(R, quads) {
    if (!this.packed) this.pack();
    const grp = new THREE.Group(), by = new Map();
    for (const q of quads) { const kind = q.lit === 'soft' ? 'soft' : q.lit ? 'lit' : q.decal ? 'decal' : q.cloth ? 'cloth' : 'flat', k = this.pages.indexOf(q.it.page) + kind; if (!by.has(k)) by.set(k, { page: q.it.page, kind, l: [] }); by.get(k).l.push(q); }
    for (const { page, kind, l } of by.values()) { const m = new THREE.Mesh(this.geometry(l), this.material(R, page, kind)); m.receiveShadow = true; m.castShadow = kind === 'cloth' || kind === 'flat'; m.userData.own = true; if (kind === 'decal') m.renderOrder = 2; grp.add(m); }
    return grp;
  }
  // A standalone piece for moving props, centred, facing +Z.
  piece(R, it, w, h, o = {}) {
    const y0 = o.base ? 0 : -h / 2, q = [{ it, pts: [[-w / 2, y0, 0], [w / 2, y0, 0], [w / 2, y0 + h, 0], [-w / 2, y0 + h, 0]], ...o }];
    if (this.packed) return this.group(R, q);
    const holder = new THREE.Group(); (this.late ||= []).push(() => holder.add(this.group(R, q))); return holder;
  }
  build(R) {
    if (!this.quads.length && !this.late) return null;
    if (!this.packed) this.pack(); for (const f of this.late || []) f();
    const g = this.group(R, this.quads), first = g.children[0];
    if (first) { const d = first.geometry.dispose.bind(first.geometry); first.geometry.dispose = () => { d(); for (const p of this.pages) { p.tex?.dispose(); for (const k of ['mflat', 'mlit', 'msoft', 'mdecal', 'mcloth']) p[k]?.dispose(); } }; }
    return g;
  }
}

// ------------------------------------------------------------------ brushes
export function speckle(c, w, h, r, n = 400, a = 0.08, col = '0,0,0', s = 3) { for (let i = 0; i < n; i++) { c.fillStyle = `rgba(${col},${a * r()})`; const q = s * (0.4 + r() * 1.6); c.fillRect(r() * w, r() * h, q, q); } }
export function blotch(c, w, h, r, n = 12, a = 0.12, col = '60,40,20') { for (let i = 0; i < n; i++) { const x = r() * w, y = r() * h, R = (0.1 + r() * 0.3) * Math.max(w, h), g = c.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, `rgba(${col},${a * r()})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(x - R, y - R, R * 2, R * 2); } }
export function vignette(c, w, h, a = 0.4, col = '40,20,5') { const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.72); g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(1, `rgba(${col},${a})`); c.fillStyle = g; c.fillRect(0, 0, w, h); }
export function planksBg(c, w, h, r, base = '#7a5230', n = 4) {
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) { const y = i * h / n; c.fillStyle = `rgba(${r() < .5 ? '255,220,170' : '30,15,5'},${r() * 0.12})`; c.fillRect(0, y, w, h / n); c.fillStyle = 'rgba(25,12,4,.6)'; c.fillRect(0, y, w, 2.5); }
  c.lineWidth = 1.5; for (let i = 0; i < 70; i++) { const y = r() * h, x = r() * w, L = w * (0.1 + r() * 0.4); c.strokeStyle = `rgba(30,15,5,${0.08 + r() * 0.15})`; c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + L / 3, y + r() * 6 - 3, x + L * 0.6, y + r() * 6 - 3, x + L, y); c.stroke(); }
  vignette(c, w, h, 0.35);
}
export function paperBg(c, w, h, r, base = '#ecd9ae') { c.fillStyle = base; c.fillRect(0, 0, w, h); blotch(c, w, h, r, 14, 0.16, '140,90,40'); speckle(c, w, h, r, 300, 0.1, '90,60,30', 2); vignette(c, w, h, 0.45, '110,70,30'); }
export function clothBg(c, w, h, r, base) { c.fillStyle = base; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 4) { c.fillStyle = `rgba(0,0,0,${0.03 + 0.05 * (0.5 + 0.5 * Math.sin(x / w * 18))})`; c.fillRect(x, 0, 2, h); } for (let y = 0; y < h; y += 4) { c.fillStyle = 'rgba(255,255,255,.025)'; c.fillRect(0, y, w, 1); } blotch(c, w, h, r, 8, 0.12, '0,0,0'); }
// Fit text into a box.
export function text(c, s, x, y, maxW, size, o = {}) {
  const lines = String(s).split('\n'), face = o.face || TITLE, wt = o.weight || 800; let px = size;
  const set = () => { c.font = `${o.italic ? 'italic ' : ''}${wt} ${px}px ${face}`; }; set();
  const widest = () => Math.max(...lines.map(l => c.measureText(l).width));
  while (widest() > maxW && px > 8) { px *= 0.94; set(); }
  c.textAlign = o.align || 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  const lh = px * (o.lh || 1.05);
  lines.forEach((l, i) => { const yy = y + (i - (lines.length - 1) / 2) * lh;
    if (o.shadow) { c.fillStyle = o.shadow; c.fillText(l, x + px * 0.05, yy + px * 0.07); }
    if (o.stroke) { c.strokeStyle = o.stroke; c.lineWidth = px * (o.sw || 0.14); c.strokeText(l, x, yy); }
    c.fillStyle = o.fill || '#f3d27a'; c.fillText(l, x, yy); });
  return px;
}
export function frame(c, w, h, m, col, lw = 4) { c.strokeStyle = col; c.lineWidth = lw; c.strokeRect(m, m, w - 2 * m, h - 2 * m); }
export function starPath(c, x, y, r, r2 = r * 0.45, n = 5, rot = -Math.PI / 2) { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n, q = i % 2 ? r2 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); }
export function crownPath(c, x, y, s) { c.beginPath(); c.moveTo(x - s, y + s * 0.5); c.lineTo(x - s * 1.1, y - s * 0.5); c.lineTo(x - s * 0.5, y); c.lineTo(x, y - s * 0.75); c.lineTo(x + s * 0.5, y); c.lineTo(x + s * 1.1, y - s * 0.5); c.lineTo(x + s, y + s * 0.5); c.closePath(); }
export function shieldPath(c, x, y, w, h) { c.beginPath(); c.moveTo(x - w / 2, y - h / 2); c.lineTo(x + w / 2, y - h / 2); c.lineTo(x + w / 2, y); c.quadraticCurveTo(x + w / 2, y + h * 0.35, x, y + h / 2); c.quadraticCurveTo(x - w / 2, y + h * 0.35, x - w / 2, y); c.closePath(); }
export function heartPath(c, x, y, s) { c.beginPath(); c.moveTo(x, y + s * 0.8); c.bezierCurveTo(x - s * 1.4, y - s * 0.1, x - s * 0.6, y - s * 1.1, x, y - s * 0.35); c.bezierCurveTo(x + s * 0.6, y - s * 1.1, x + s * 1.4, y - s * 0.1, x, y + s * 0.8); c.closePath(); }
// Simple heraldic charges.
export function charge(c, kind, x, y, s, col) {
  c.save(); c.fillStyle = c.strokeStyle = col; c.lineCap = c.lineJoin = 'round'; c.lineWidth = s * 0.16;
  const circ = (a, b, r) => { c.beginPath(); c.arc(x + a * s, y + b * s, r * s, 0, 7); c.fill(); };
  switch (kind) {
    case 'crown': crownPath(c, x, y, s * 0.8); c.fill(); circ(-0.88, -0.45, 0.12); circ(0, -0.65, 0.12); circ(0.88, -0.45, 0.12); break;
    case 'star': starPath(c, x, y, s); c.fill(); break;
    case 'heart': heartPath(c, x, y, s * 0.9); c.fill(); break;
    case 'sun': circ(0, 0, 0.45); starPath(c, x, y, s, s * 0.5, 12); c.fill(); break;
    case 'moon': c.beginPath(); c.arc(x, y, s * 0.85, 0.6, 5.68); c.quadraticCurveTo(x - s * 0.3, y, x + Math.cos(0.6) * s * 0.85, y + Math.sin(0.6) * s * 0.85); c.fill(); break;
    case 'tower': c.fillRect(x - s * 0.45, y - s * 0.4, s * 0.9, s * 1.3); for (let i = 0; i < 3; i++) c.fillRect(x - s * 0.6 + i * s * 0.45, y - s * 0.85, s * 0.3, s * 0.5); c.fillRect(x - s * 0.6, y - s * 0.55, s * 1.2, s * 0.25); break;
    case 'swords': for (const d of [-1, 1]) { c.save(); c.translate(x, y); c.rotate(d * 0.75); c.beginPath(); c.moveTo(0, -s * 1.1); c.lineTo(s * 0.1, -s * 0.85); c.lineTo(s * 0.1, s * 0.5); c.lineTo(-s * 0.1, s * 0.5); c.lineTo(-s * 0.1, -s * 0.85); c.fill(); c.fillRect(-s * 0.35, s * 0.45, s * 0.7, s * 0.13); c.fillRect(-s * 0.07, s * 0.5, s * 0.14, s * 0.4); c.restore(); } break;
    case 'tree': c.fillRect(x - s * 0.12, y, s * 0.24, s); circ(0, -0.35, 0.55); circ(-0.45, 0, 0.4); circ(0.45, 0, 0.4); break;
    case 'fleur': c.beginPath(); c.moveTo(x, y - s); c.quadraticCurveTo(x + s * 0.45, y - s * 0.4, x + s * 0.1, y + s * 0.3); c.lineTo(x - s * 0.1, y + s * 0.3); c.quadraticCurveTo(x - s * 0.45, y - s * 0.4, x, y - s); c.fill();
      for (const d of [-1, 1]) { c.beginPath(); c.moveTo(x + d * s * 0.15, y + s * 0.25); c.bezierCurveTo(x + d * s * 0.2, y - s * 0.7, x + d * s * 1.1, y - s * 0.4, x + d * s * 0.7, y + s * 0.2); c.quadraticCurveTo(x + d * s * 0.6, y - s * 0.15, x + d * s * 0.3, y + s * 0.25); c.fill(); }
      c.fillRect(x - s * 0.45, y + s * 0.25, s * 0.9, s * 0.16); c.beginPath(); c.moveTo(x - s * 0.3, y + s * 0.4); c.lineTo(x + s * 0.3, y + s * 0.4); c.lineTo(x, y + s * 0.95); c.fill(); break;
    case 'book': for (const d of [-1, 1]) { c.beginPath(); c.moveTo(x + d * s * 0.06, y - s * 0.45); c.quadraticCurveTo(x + d * s * 0.5, y - s * 0.7, x + d * s, y - s * 0.5); c.lineTo(x + d * s, y + s * 0.5); c.quadraticCurveTo(x + d * s * 0.5, y + s * 0.3, x + d * s * 0.06, y + s * 0.55); c.fill(); } break;
    case 'skull': circ(0, -0.15, 0.6); c.fillRect(x - s * 0.32, y + s * 0.2, s * 0.64, s * 0.45); c.globalCompositeOperation = 'destination-out'; circ(-0.24, -0.12, 0.16); circ(0.24, -0.12, 0.16); break;
    case 'knot': c.lineWidth = s * 0.13; for (let i = 0; i < 3; i++) { c.save(); c.translate(x, y); c.rotate(i * 2.094); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(s * 0.75, -s * 0.45, 0, -s); c.quadraticCurveTo(-s * 0.75, -s * 0.45, 0, 0); c.stroke(); c.restore(); } c.beginPath(); c.arc(x, y, s * 0.55, 0, 7); c.stroke(); break;
    case 'chevron': c.lineWidth = s * 0.3; c.lineCap = 'butt'; c.beginPath(); c.moveTo(x - s, y + s * 0.5); c.lineTo(x, y - s * 0.4); c.lineTo(x + s, y + s * 0.5); c.stroke(); break;
    case 'cross': c.fillRect(x - s * 0.18, y - s, s * 0.36, s * 2); c.fillRect(x - s, y - s * 0.18, s * 2, s * 0.36); break;
    case 'anchor': c.beginPath(); c.moveTo(x, y - s * 0.7); c.lineTo(x, y + s * 0.9); c.moveTo(x - s * 0.45, y - s * 0.35); c.lineTo(x + s * 0.45, y - s * 0.35); c.stroke(); c.beginPath(); c.arc(x, y + s * 0.2, s * 0.7, 0.2, 2.94); c.stroke(); c.beginPath(); c.arc(x, y - s * 0.85, s * 0.16, 0, 7); c.stroke(); break;
    default: text(c, kind, x, y, s * 2.2, s * 1.8, { fill: col });
  }
  c.restore();
}

// ------------------------------------------------------------------ ready-made pieces
export const sign = (s, o = {}) => (c, w, h, r) => {
  if (o.bg) { c.fillStyle = o.bg; c.fillRect(0, 0, w, h); blotch(c, w, h, r, 10, 0.15); speckle(c, w, h, r, 300, 0.12); vignette(c, w, h, 0.3); } else planksBg(c, w, h, r, o.wood || '#6e4626', o.planks || 3);
  if (o.border !== false) { frame(c, w, h, h * 0.07, o.border || 'rgba(230,180,80,.8)', Math.max(3, h * 0.025)); }
  text(c, s, w / 2, h * (o.sub ? 0.42 : 0.52), w * 0.84, h * (o.size || 0.5), { fill: o.fill || '#f0c860', shadow: 'rgba(20,8,0,.7)', stroke: o.stroke, face: o.face });
  if (o.sub) text(c, o.sub, w / 2, h * 0.76, w * 0.8, h * 0.17, { fill: o.fill2 || '#f3e2c0', face: BODY, weight: 700 });
};
export const notice = (title, body, o = {}) => (c, w, h, r) => {
  paperBg(c, w, h, r, o.bg);
  if (o.border) frame(c, w, h, w * 0.05, o.border, w * 0.02);
  text(c, title, w / 2, h * (o.ty || 0.2), w * 0.84, h * (o.size || 0.16), { fill: o.ink || '#7a1e14', face: o.face });
  if (o.icon) charge(c, o.icon, w / 2, h * 0.52, w * 0.2, o.ink2 || '#4a3020');
  if (body) text(c, body, w / 2, h * (o.by || (o.icon ? 0.82 : 0.6)), w * 0.82, h * (o.bsize || 0.085), { fill: o.ink2 || '#3a2616', face: BODY, weight: 700, lh: 1.25 });
  else if (!o.icon) for (let i = 0; i < 7; i++) { c.fillStyle = 'rgba(60,40,20,.5)'; c.fillRect(w * 0.14, h * (0.4 + i * 0.07), w * (0.4 + r() * 0.32), h * 0.018); }
};
// Hanging banner with a swallowtail or point.
export const banner = (bg, fg, icon = 'crown', o = {}) => (c, w, h, r) => {
  c.save(); c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0);
  if (o.tail === 'flat') { c.lineTo(w, h); c.lineTo(0, h); } else if (o.tail === 'point') { c.lineTo(w, h * 0.82); c.lineTo(w / 2, h); c.lineTo(0, h * 0.82); } else { c.lineTo(w, h); c.lineTo(w / 2, h * 0.86); c.lineTo(0, h); }
  c.closePath(); c.clip(); clothBg(c, w, h, r, bg);
  if (o.split) { c.fillStyle = o.split; c.globalAlpha = 0.9; c.fillRect(w / 2, 0, w / 2, h); c.globalAlpha = 1; }
  c.strokeStyle = fg; c.lineWidth = w * 0.07; c.stroke(); c.lineWidth = w * 0.015; c.strokeRect(w * 0.09, w * 0.09, w * 0.82, h * 0.74);
  if (icon) charge(c, icon, w / 2, h * (o.iy || 0.4), w * 0.28, fg);
  if (o.text) text(c, o.text, w / 2, h * 0.66, w * 0.74, w * 0.2, { fill: fg });
  c.restore();
};
export const crest = (bg, fg, icon = 'crown', o = {}) => (c, w, h, r) => {
  c.save(); shieldPath(c, w / 2, h / 2, w * 0.92, h * 0.94); c.clip(); c.fillStyle = bg; c.fillRect(0, 0, w, h);
  if (o.quarter) { c.fillStyle = o.quarter; c.fillRect(w / 2, 0, w / 2, h / 2); c.fillRect(0, h / 2, w / 2, h / 2); }
  blotch(c, w, h, r, 8, 0.2); speckle(c, w, h, r, 200, 0.15);
  charge(c, icon, w / 2, h * 0.45, w * 0.26, fg); c.strokeStyle = o.rim || '#d8a840'; c.lineWidth = w * 0.1; shieldPath(c, w / 2, h / 2, w * 0.92, h * 0.94); c.stroke(); c.restore();
};
// A soft round stain or scorch for decals.
export const stain = (col = '30,20,10', a = 0.5) => (c, w, h, r) => { for (let i = 0; i < 9; i++) { const x = w / 2 + (r() - .5) * w * 0.35, y = h / 2 + (r() - .5) * h * 0.35, R = w * (0.15 + r() * 0.17), g = c.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(0, 0, w, h); } };
