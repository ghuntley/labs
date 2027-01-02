// Pictures and surfaces of our own: canvases painted at load, packed into one sheet per set,
// and image files from assets/act1/.
import * as THREE from '../../vendor/three.js';
import { tex, bytes } from '../../core/assets.js';
import { rng } from '../../core/util.js';

export const FONT = {
  deco: 'Deco, "Copperplate", Georgia, serif', geo: 'Geo, "Futura", "Century Gothic", sans-serif', type: 'Type, "Courier New", monospace',
  serif: 'A1serif, Georgia, "Times New Roman", serif', sans: '"Arial Narrow", "Helvetica Neue", Arial, sans-serif', hand: 'A1hand, "Bradley Hand", "Segoe Print", cursive',
  script: 'A1script, "Brush Script MT", cursive', cond: 'A1cond, Impact, "Arial Narrow", sans-serif', scrawl: 'A1scrawl, "Bradley Hand", cursive', child: 'A1child, "Comic Sans MS", cursive', cursive: 'A1cursive, "Brush Script MT", cursive',
};
const OWN = ['hand', 'scrawl', 'serif', 'cond', 'script', 'child', 'cursive'];
let fonts;
export function loadFonts() {
  if (typeof document === 'undefined' || !document.fonts) return Promise.resolve();
  const mine = typeof FontFace === 'undefined' ? [] : OWN.map(n => bytes(`act1/${n}.woff`).then(b => new FontFace('A1' + n, b).load()).then(f => document.fonts.add(f)));
  return (fonts ||= Promise.race([Promise.allSettled([...mine, ...['20px Deco', '20px Geo', '600 20px Geo', '20px Type'].map(f => document.fonts.load(f))]), new Promise(r => setTimeout(r, 4000))]));
}

export function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(w)); c.height = Math.max(2, Math.round(h)); return [c, c.getContext('2d')]; }
export function canvasTex(c, o = {}) {
  const t = new THREE.CanvasTexture(c); if (o.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4; if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// ---------------------------------------------------------------- materials
// A lit material with our own maps. kind names how it ages (paper, glaze, paint, cloth, metal, wood, none).
export function own(map, o = {}) {
  const m = new THREE.MeshStandardMaterial({ map, color: o.color ?? 0xffffff, roughness: o.rough ?? 0.7, metalness: o.metal ?? 0, vertexColors: true, side: o.two ? THREE.DoubleSide : THREE.FrontSide });
  if (o.normal) { m.normalMap = o.normal; m.normalScale.setScalar(o.bump ?? 1); }
  if (o.orm) { m.roughnessMap = o.orm; m.aoMap = o.orm; if (o.metalMap) { m.metalnessMap = o.orm; m.metalness = 1; } m.roughness = o.rough ?? 1; }
  if (o.lit) { m.emissive.set(o.emit ?? 0xffffff); m.emissiveMap = o.emitMap || map; m.emissiveIntensity = o.lit; }
  if (o.alpha === 'cut') m.alphaTest = 0.5;
  else if (o.alpha) Object.assign(m, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  if (o.opacity !== undefined) Object.assign(m, { transparent: true, opacity: o.opacity, depthWrite: false });
  m.userData.a1own = true; m.userData.finish = { kind: o.kind || 'paper', grime: o.grime ?? 0.4, wear: o.wear ?? 0.2, ...(o.finish || {}) };
  if (o.pom && o.orm) m.userData.pom = { depth: o.pom, map: o.orm, channel: 'r' };
  if (o.alpha && o.alpha !== 'cut') { m.userData.order = 1; m.userData.noShadow = true; }
  m.name = o.name || 'own';
  return m;
}
// An unlit picture: backdrops, lit windows, neon.
export function lit(map, k = 1, o = {}) {
  const m = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(o.color ?? 0xffffff).multiplyScalar(k), vertexColors: true, fog: o.fog ?? true, side: o.two ? THREE.DoubleSide : THREE.FrontSide });
  if (o.alpha === 'cut') m.alphaTest = 0.5; else if (o.alpha) Object.assign(m, { transparent: true, depthWrite: false });
  if (o.add) Object.assign(m, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  if (o.opacity !== undefined) Object.assign(m, { transparent: true, opacity: o.opacity, depthWrite: false });
  m.userData.glow = true; m.userData.noShadow = true; m.userData.a1own = true; m.name = o.name || 'lit';
  return m;
}

// ---------------------------------------------------------------- files
const file = n => `act1/${n.includes('.') ? n : n + '.webp'}`;
export const image = (n, o = {}, level = 2) => tex(file(n), { ...o, max: level < 2 ? (o.low || 512) : level < 3 ? (o.mid || 1024) : 0 }).catch(e => { console.warn('act1', e.message); return null; });
// A tiling surface made for this act: <n>.webp colour, <n>_n.webp normal, <n>_m.webp (height or occlusion, roughness, metal).
export async function surface(n, o = {}, level = 2) {
  if (!level) { const m = own(null, { ...o, color: o.flat ?? 0x555555, pom: 0 }); return m; }
  const [map, normal, orm] = await Promise.all([image(n, { repeat: true }, level), image(n + '_n', { repeat: true, srgb: false }, level), o.orm === false ? null : image(n + '_m', { repeat: true, srgb: false }, level)]);
  const m = own(map, { ...o, normal, orm, name: n, pom: level >= 2 ? o.pom : 0 });
  if (orm && o.pom) m.aoMap = null;
  m.userData.tile = o.tile || 1;
  return m;
}
export { bytes };

// A shared photograph or document from assets/pictures/, decoded for drawing into a sheet.
const photos = new Map();
export function photo(name) {
  if (!photos.has(name)) photos.set(name, (async () => {
    if (typeof createImageBitmap !== 'function') return null;
    try { return await createImageBitmap(new Blob([await bytes(`pictures/${name}.webp`)], { type: 'image/webp' })); } catch { return null; }
  })());
  return photos.get(name);
}
// Draws a picture to cover the rectangle.
export function cover(g, im, x, y, w, h, fy = 0.5) {
  if (!im) { g.fillStyle = '#6a6458'; g.fillRect(x, y, w, h); return; }
  const k = Math.max(w / im.width, h / im.height), sw = w / k, sh = h / k;
  g.drawImage(im, (im.width - sw) / 2, (im.height - sh) * fy, sw, sh, x, y, w, h);
}

// ---------------------------------------------------------------- sheet
// Many small pictures on one canvas. add(name, w, h, draw) in pixels; uv(name) after pack().
export class Sheet {
  constructor(size = 1024, o = {}) { this.size = size; this.items = []; this.rects = {}; this.o = o; }
  add(name, w, h, draw, needs) { if (!this.rects[name]) { this.rects[name] = { name, w, h, draw, needs }; this.items.push(this.rects[name]); } return name; }
  async load() { for (const it of this.items) if (it.needs && !it.got) it.got = await Promise.all(it.needs.map(photo)); }
  pack(k = 1) {
    const S = this.size, pad = 6;
    let scale = 1;
    for (let tries = 0; tries < 12; tries++) {
      let x = pad, y = pad, row = 0, ok = true;
      for (const it of [...this.items].sort((a, b) => b.h - a.h)) {
        const w = Math.ceil(it.w * scale), h = Math.ceil(it.h * scale);
        if (x + w + pad > S) { x = pad; y += row + pad; row = 0; }
        if (y + h + pad > S) { ok = false; break; }
        Object.assign(it, { x, y, pw: w, ph: h }); x += w + pad; row = Math.max(row, h);
      }
      if (ok) break; scale *= 0.88;
    }
    const [c, g] = canvas(S * k, S * k); this.canvas = c;
    if (this.o.bg) { g.fillStyle = this.o.bg; g.fillRect(0, 0, c.width, c.height); }
    for (const it of this.items) {
      g.save(); g.setTransform(k * it.pw / it.w, 0, 0, k * it.ph / it.h, it.x * k, it.y * k);
      g.beginPath(); g.rect(0, 0, it.w, it.h); g.clip();
      try { it.draw(g, it.w, it.h, rng(it.name), ...(it.got || [])); } catch (e) { console.warn('act1 art', it.name, e.message); }
      g.restore();
      const e = 1.5 / S;
      it.uv = [it.x / S + e, 1 - (it.y + it.ph) / S + e, (it.x + it.pw) / S - e, 1 - it.y / S - e];
    }
    this.tex = canvasTex(c);
    return this;
  }
  uv(name) { return this.rects[name]?.uv || [0, 0, 0.01, 0.01]; }
  aspect(name) { const r = this.rects[name]; return r ? r.w / r.h : 1; }
}

// ---------------------------------------------------------------- brushes
export const rgba = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;
export function fill(g, w, h, c) { g.fillStyle = c; g.fillRect(0, 0, w, h); }
export function vgrad(g, x, y, w, h, ...cs) { const q = g.createLinearGradient(0, y, 0, y + h); cs.forEach((c, i) => q.addColorStop(i / (cs.length - 1), c)); g.fillStyle = q; g.fillRect(x, y, w, h); }
export function hgrad(g, x, y, w, h, ...cs) { const q = g.createLinearGradient(x, 0, x + w, 0); cs.forEach((c, i) => q.addColorStop(i / (cs.length - 1), c)); g.fillStyle = q; g.fillRect(x, y, w, h); }
export function blob(g, x, y, r, c, c1 = 'rgba(0,0,0,0)') { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(1, c1); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
export function age(g, w, h, r, k = 1) {
  for (let i = 0; i < 14; i++) blob(g, r() * w, r() * h, (0.1 + r() * 0.3) * Math.max(w, h), `rgba(90,60,25,${0.12 * k * r()})`, 'rgba(90,60,25,0)');
  const e = Math.min(w, h) * 0.12, c = `rgba(70,45,20,${0.35 * k})`, z = 'rgba(70,45,20,0)';
  vgrad(g, 0, 0, w, e, c, z); vgrad(g, 0, h - e, w, e, z, c); hgrad(g, 0, 0, e, h, c, z); hgrad(g, w - e, 0, e, h, z, c);
  g.fillStyle = `rgba(40,30,20,${0.25 * k})`; for (let i = 0; i < w * h / 900; i++) g.fillRect(r() * w, r() * h, 1.5, 1.5);
}
export function speckle(g, w, h, r, n, c, s = 2) { g.fillStyle = c; for (let i = 0; i < n; i++) g.fillRect(r() * w, r() * h, s * (0.5 + r()), s * (0.5 + r())); }
// Text fitted to a width.
export function text(g, s, x, y, size, o = {}) {
  const f = z => `${o.style || ''} ${o.weight || ''} ${z}px ${FONT[o.font] || o.font || FONT.serif}`.trim();
  g.font = f(size);
  if (o.max) { const w = g.measureText(s).width; if (w > o.max) { size *= o.max / w; g.font = f(size); } }
  g.textAlign = o.align || 'center'; g.textBaseline = o.base || 'middle';
  if (o.glow) { g.shadowColor = o.glow; g.shadowBlur = o.blur ?? size * 0.5; }
  if (o.stroke) { g.lineJoin = 'round'; g.lineWidth = o.lw || size * 0.12; g.strokeStyle = o.stroke; g.strokeText(s, x, y); }
  g.fillStyle = o.color || '#222'; g.fillText(s, x, y);
  if (o.glow) { g.fillText(s, x, y); g.shadowBlur = 0; g.shadowColor = 'transparent'; }
  return size;
}
// Rows of print too small to read.
export function lines(g, x, y, w, h, r, o = {}) {
  const step = o.step || 7, th = o.th || Math.max(1, step * 0.38); g.fillStyle = o.color || 'rgba(30,25,20,.55)';
  for (let yy = y; yy < y + h; yy += step) {
    const end = x + w * (r() < 0.15 ? 0.3 + r() * 0.5 : 0.92 + r() * 0.08);
    for (let xx = x + (r() < 0.1 ? step * 2 : 0); xx < end;) { const l = Math.min(end - xx, step * (0.8 + r() * 3)); g.fillRect(xx, yy, l, th); xx += l + step * 0.5; }
  }
}
export function hand(g, x, y, w, r, o = {}) {
  g.strokeStyle = o.color || 'rgba(25,30,70,.8)'; g.lineWidth = o.lw || 1.6; const a = o.amp || 4; g.beginPath(); g.moveTo(x, y);
  let px = x;
  while (px < x + w) { const n = 3 + r() * 8; for (let i = 0; i < n && px < x + w; i++) { const up = r() < 0.2 ? a * 2 : a; g.quadraticCurveTo(px + a * 0.5, y - up * (0.6 + r()), px + a * 0.7, y); px += a * (0.7 + r() * 0.5); g.lineTo(px, y - r() * a * 0.3); } px += a * 1.8; g.moveTo(px, y); }
  g.stroke();
}
export function spiral(g, x, y, R, turns = 5, o = {}) {
  g.beginPath(); const n = Math.ceil(turns * 60), ph = o.ph || 0, r = o.r;
  for (let i = 0; i <= n; i++) { const t = i / n, a = ph + t * turns * 6.2832 * (o.dir || 1), d = R * (o.r0 || 0) + (R * (1 - (o.r0 || 0))) * t + (r ? (r() - 0.5) * (o.wob || 0) : 0) + (o.wob ? Math.sin(a * 1.3) * o.wob : 0); g.lineTo(x + Math.cos(a) * d * (o.sx || 1), y + Math.sin(a) * d); }
  g.stroke();
}
export function paper(g, w, h, r, c = '#d9cfb4', k = 1) { fill(g, w, h, c); age(g, w, h, r, k); }

// ---------------------------------------------------------------- common pictures
export const ART = {
  typed: (title = 'MEMORANDUM', o = {}) => (g, w, h, r) => {
    paper(g, w, h, r, o.bg || '#d8d0b8', 0.8);
    text(g, title, w / 2, h * 0.1, h * 0.06, { font: 'type', max: w * 0.8, color: '#2a2622' });
    g.fillStyle = '#2a2622'; g.fillRect(w * 0.12, h * 0.15, w * 0.76, 1.5);
    lines(g, w * 0.12, h * 0.2, w * 0.76, h * 0.6, r, { step: h / 34 });
    hand(g, w * 0.5, h * 0.88, w * 0.3, r);
    if (o.stamp) { g.save(); g.translate(w * 0.6, h * 0.6); g.rotate(-0.25); g.strokeStyle = 'rgba(150,30,25,.7)'; g.lineWidth = 3; g.strokeRect(-w * 0.28, -h * 0.05, w * 0.56, h * 0.1); text(g, o.stamp, 0, 0, h * 0.06, { color: 'rgba(150,30,25,.75)', font: 'sans', weight: 'bold', max: w * 0.5 }); g.restore(); }
  },
  note: (words, o = {}) => (g, w, h, r) => {
    paper(g, w, h, r, o.bg || '#ddd5bd', 0.7);
    g.fillStyle = 'rgba(60,90,140,.25)'; for (let y = h * 0.2; y < h; y += h / 12) g.fillRect(0, y, w, 1);
    if (words) words.split('\n').forEach((s, i) => text(g, s, w * 0.1, h * (0.25 + i * 0.17), h * 0.13, { font: 'hand', align: 'left', max: w * 0.8, color: o.ink || '#27305a' }));
    else for (let i = 0; i < 8; i++) hand(g, w * 0.1, h * (0.2 + i / 12), w * (0.5 + r() * 0.3), r, { amp: h / 50 });
  },
  news: (head = 'CITY IN FEAR', mast = 'THE EVENING STAR') => (g, w, h, r) => {
    paper(g, w, h, r, '#cfc6ad', 1);
    text(g, mast, w / 2, h * 0.07, h * 0.065, { font: 'serif', weight: 'bold', max: w * 0.9 });
    g.fillStyle = '#222'; g.fillRect(w * 0.05, h * 0.115, w * 0.9, 2);
    text(g, head, w / 2, h * 0.19, h * 0.09, { font: 'sans', weight: '900', max: w * 0.9, color: '#151515' });
    const px = w * (0.06 + (r() < 0.5 ? 0 : 0.45));
    vgrad(g, px, h * 0.27, w * 0.43, h * 0.3, '#77736a', '#3a3833'); g.fillStyle = '#2a2825';
    for (let i = 0; i < 7; i++) { const bh = h * (0.06 + r() * 0.18); g.fillRect(px + i * w * 0.062, h * 0.57 - bh, w * 0.05, bh); }
    lines(g, px === w * 0.06 ? w * 0.53 : w * 0.06, h * 0.27, w * 0.41, h * 0.3, r, { step: 6 });
    for (let i = 0; i < 4; i++) lines(g, w * (0.06 + i * 0.225), h * 0.61, w * 0.2, h * 0.34, r, { step: 6 });
  },
  label: (s, o = {}) => (g, w, h, r) => {
    if (o.bg !== null) { fill(g, w, h, o.bg || '#d8ccb0'); if (o.age !== 0) age(g, w, h, r, o.age ?? 0.6); }
    if (o.border) { g.strokeStyle = o.border; g.lineWidth = Math.max(2, h * 0.04); g.strokeRect(h * 0.08, h * 0.08, w - h * 0.16, h * 0.84); }
    const L = s.split('\n');
    L.forEach((l, i) => text(g, l, w / 2, h * (i + 0.5) / L.length + h * 0.02, (h / L.length) * (o.k || 0.62) * (i && o.sub ? o.sub : 1), { font: o.font || 'geo', weight: o.weight ?? '600', color: o.fg || '#1e1a16', max: w * 0.86, style: o.style, glow: o.glow }));
  },
  neon: (s, c = '#ff5a40', o = {}) => (g, w, h) => {
    const L = o.vertical ? [...s] : s.split('\n');
    L.forEach((l, i) => {
      const y = h * (i + 0.5) / L.length, z = (h / L.length) * (o.k || 0.7);
      const size = text(g, l, w / 2, y, z, { font: o.font || 'geo', weight: o.weight ?? '600', style: o.style, color: c, glow: c, blur: z * 0.35, max: w * 0.9 });
      text(g, l, w / 2, y, size, { font: o.font || 'geo', weight: o.weight ?? '600', style: o.style, color: 'rgba(255,245,235,.55)' });
    });
    if (o.border) { g.strokeStyle = o.border; g.shadowColor = o.border; g.shadowBlur = 12; g.lineWidth = 5; g.strokeRect(10, 10, w - 20, h - 20); g.shadowBlur = 0; }
  },
  clock: (o = {}) => (g, w, h, r) => {
    const c = w / 2; g.fillStyle = o.bg || '#d9d0b4'; g.beginPath(); g.arc(c, c, c, 0, 7); g.fill();
    blob(g, c, c, c, 'rgba(0,0,0,0)', 'rgba(80,60,30,.5)');
    g.strokeStyle = '#1c1a18';
    for (let i = 0; i < 60; i++) { const a = i / 60 * 6.2832, l = i % 5 ? 0.05 : 0.1; g.lineWidth = i % 5 ? 1.5 : 4; g.beginPath(); g.moveTo(c + Math.sin(a) * c * 0.92, c - Math.cos(a) * c * 0.92); g.lineTo(c + Math.sin(a) * c * (0.92 - l), c - Math.cos(a) * c * (0.92 - l)); g.stroke(); }
    const R = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; text(g, o.roman ? R[i] : String(i || 12), c + Math.sin(a) * c * 0.68, c - Math.cos(a) * c * 0.68, c * 0.2, { font: o.roman ? 'serif' : 'deco', weight: o.roman ? 'bold' : '' }); }
    if (o.hands !== false) { g.lineCap = 'round'; g.lineWidth = c * 0.06; g.beginPath(); g.moveTo(c, c); g.lineTo(c - c * 0.02, c - c * 0.42); g.stroke(); g.lineWidth = c * 0.035; g.beginPath(); g.moveTo(c, c + c * 0.1); g.lineTo(c, c - c * 0.75); g.stroke(); }
    age(g, w, h, r, 0.5);
  },
  poster: (title, sub, c1 = '#8a2a20', c2 = '#d8c8a0', motif = 0) => (g, w, h, r) => {
    paper(g, w, h, r, c2, 0.5);
    g.fillStyle = c1; g.fillRect(w * 0.06, h * 0.05, w * 0.88, h * 0.6);
    g.save(); g.beginPath(); g.rect(w * 0.06, h * 0.05, w * 0.88, h * 0.6); g.clip();
    g.strokeStyle = c2; g.fillStyle = c2; g.lineWidth = w * 0.02;
    if (motif === 0) { spiral(g, w / 2, h * 0.35, w * 0.36, 5); }
    else if (motif === 1) { for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283; g.beginPath(); g.moveTo(w / 2, h * 0.6); g.arc(w / 2, h * 0.6, h, a, a + 0.17); g.fill(); } }
    else if (motif === 2) { for (let i = 0; i < 9; i++) { const bh = h * (0.1 + r() * 0.35); g.fillRect(w * (0.06 + i * 0.1), h * 0.65 - bh, w * 0.085, bh); } g.beginPath(); g.arc(w * 0.7, h * 0.18, w * 0.1, 0, 7); g.fill(); }
    else { g.beginPath(); g.arc(w / 2, h * 0.3, w * 0.2, 0, 7); g.fill(); g.fillStyle = c1; g.beginPath(); g.arc(w * 0.56, h * 0.28, w * 0.17, 0, 7); g.fill(); g.fillStyle = c2; for (let i = 0; i < 5; i++) g.fillRect(w * 0.1, h * (0.48 + i * 0.03), w * 0.8, h * 0.012); }
    g.restore();
    text(g, title, w / 2, h * 0.75, h * 0.11, { font: 'deco', color: c1, max: w * 0.86 });
    text(g, sub, w / 2, h * 0.86, h * 0.045, { font: 'geo', weight: '600', color: '#2a2420', max: w * 0.8 });
    lines(g, w * 0.2, h * 0.91, w * 0.6, h * 0.04, r, { step: 6 });
    age(g, w, h, r, 1.4);
    g.fillStyle = 'rgba(60,40,20,.18)'; g.fillRect(w / 2, 0, 2, h); g.fillRect(0, h / 2, w, 2);
  },
  calendar: () => (g, w, h, r) => {
    paper(g, w, h, r, '#d6ccb2');
    vgrad(g, w * 0.08, h * 0.05, w * 0.84, h * 0.35, '#5a6a70', '#8a8470', '#3a4a40');
    text(g, 'NOVEMBER', w / 2, h * 0.46, h * 0.06, { font: 'geo', weight: '600', color: '#7a2018' });
    for (let i = 0; i < 30; i++) { const x = w * (0.14 + (i % 7) * 0.12), y = h * (0.55 + Math.floor(i / 7) * 0.085); text(g, String(i + 1), x, y, h * 0.04, { font: 'sans' }); if (i < 17) { g.strokeStyle = 'rgba(140,20,20,.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 8, y - 8); g.lineTo(x + 8, y + 8); g.moveTo(x + 8, y - 8); g.lineTo(x - 8, y + 8); g.stroke(); } }
  },
  // The city at night through a window.
  city: (o = {}) => (g, w, h, r) => {
    vgrad(g, 0, 0, w, h, o.top || '#070b0e', o.mid || '#141c1c', o.low || '#3a3524');
    for (let layer = 0; layer < 3; layer++) {
      const dark = [34, 20, 9][layer], base = h * (0.75 + layer * 0.15);
      for (let x = -20; x < w;) {
        const bw = w * (0.06 + r() * 0.12) * (1 + layer * 0.5), bh = h * (0.25 + r() * 0.55) * (o.tall || 1), top = base - bh;
        g.fillStyle = rgba(dark, dark * 1.1, dark * 1.05); g.fillRect(x, top, bw, h);
        if (r() < 0.5) { g.fillRect(x + bw * 0.2, top - bh * 0.12, bw * 0.6, bh * 0.13); g.fillRect(x + bw * 0.38, top - bh * 0.22, bw * 0.24, bh * 0.11); if (r() < 0.5) g.fillRect(x + bw * 0.48, top - bh * 0.4, bw * 0.04, bh * 0.2); }
        const s = Math.max(2, w / 220) * (1 + layer * 0.8);
        for (let yy = top + s * 2; yy < h; yy += s * 3) for (let xx = x + s; xx < x + bw - s * 1.5; xx += s * 2.2) if (r() < (o.density ?? 0.16)) { const t = r(); g.fillStyle = t < 0.7 ? rgba(255, 190 + r() * 40, 100 + r() * 50, 0.5 + r() * 0.5) : t < 0.9 ? rgba(170, 220, 190, 0.6) : rgba(255, 90, 60, 0.7); g.fillRect(xx, yy, s, s * 1.5); }
        x += bw + r() * w * 0.02;
      }
      vgrad(g, 0, h * 0.4, w, h * 0.6, 'rgba(60,60,40,0)', `rgba(70,64,40,${0.22 - layer * 0.07})`);
    }
    for (const [s, c, x, y] of o.signs || []) { blob(g, x * w, y * h, h * (o.signK || 0.09) * 3, c + '44'); text(g, s, x * w, y * h, h * (o.signK || 0.09), { font: 'geo', weight: '600', color: c, glow: c }); }
  },
  // Frosted or wired glass with light behind.
  frost: (c = '#c8c0a0', o = {}) => (g, w, h, r) => {
    fill(g, w, h, c); blob(g, w * 0.5, h * 0.4, Math.max(w, h) * 0.7, 'rgba(255,255,240,.5)', 'rgba(0,0,0,.45)');
    speckle(g, w, h, r, w * h / 30, 'rgba(255,255,255,.08)', 3); speckle(g, w, h, r, w * h / 40, 'rgba(0,0,0,.08)', 3);
    if (o.wire) { g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1; for (let i = -h; i < w + h; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.moveTo(i, 0); g.lineTo(i - h, h); g.stroke(); } }
    if (o.words) o.words.split('\n').forEach((s, i, L) => text(g, s, w / 2, h * (0.4 + i * 0.14), h * (i ? 0.07 : 0.1), { font: o.font || 'serif', weight: 'bold', color: o.ink || '#15120e', max: w * 0.84 }));
    age(g, w, h, r, 0.8);
  },
  glow: (c = '255,220,170') => (g, w, h) => { const q = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); q.addColorStop(0, `rgba(${c},1)`); q.addColorStop(0.25, `rgba(${c},.35)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(0, 0, w, h); },
  // A dark soft patch for contact shade and grime in corners.
  shade: () => (g, w, h) => { const q = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); q.addColorStop(0, 'rgba(0,0,0,.8)'); q.addColorStop(0.5, 'rgba(0,0,0,.45)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); },
};
