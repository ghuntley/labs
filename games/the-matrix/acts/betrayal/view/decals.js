// Signage, graffiti and pictures, painted on canvas at load time.
import * as THREE from '../../../vendor/three.module.min.js';
import { rng, hash } from '../../../core/util.js';

const cache = new Map();
export function canvasTex(w, h, fn, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); fn(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = !!o.flip; t.anisotropy = 4; if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
export const once = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const onTrim = [];
export const whenTrimmed = f => onTrim.push(f);
function free(v) {
  if (v?.isObject3D) v.traverse(o => o.geometry?.dispose());
  else if (v?.isTexture) { v.dispose(); if (v.image?.getContext) v.image.width = v.image.height = 1; }
  else { if (v?.map?.isTexture) free(v.map); v?.dispose?.(); }
}
export function dropCached(k) { if (cache.has(k)) { free(cache.get(k)); cache.delete(k); } }
/** Forget every cached texture, material and shape. */
export function trimCache() { for (const v of cache.values()) free(v); cache.clear(); for (const f of onTrim) f(); }
const SERIF = 'Georgia, "Times New Roman", serif', SANS = 'Impact, "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
function fit(c, text, x, y, maxW, px, font = SANS, weight = 700) { c.font = `${weight} ${px}px ${font}`; const w = c.measureText(text).width; if (w > maxW) c.font = `${weight} ${Math.floor(px * maxW / w)}px ${font}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, x, y); }
function grime(c, w, h, r, n = 300, a = 0.12) { for (let i = 0; i < n; i++) { c.fillStyle = `rgba(${r() < 0.7 ? '20,15,10' : '255,250,230'},${r() * a})`; const s = r() * w * 0.05 + 1; c.fillRect(r() * w, r() * h, s, s * (0.3 + r())); } }
function board(bg, fg, text, o = {}) {
  return { glow: o.glow || 0, tex: (r) => canvasTex(o.w || 512, o.h || 128, (c, w, h) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = fg; c.lineWidth = h * 0.04; c.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h - h * 0.14);
    c.fillStyle = fg; if (o.glow) { c.shadowColor = fg; c.shadowBlur = 12; }
    fit(c, text, w / 2, o.sub ? h * 0.42 : h * 0.53, w * 0.86, h * (o.sub ? 0.5 : 0.62), o.font); c.shadowBlur = 0;
    if (o.sub) fit(c, o.sub, w / 2, h * 0.78, w * 0.8, h * 0.17, SANS, 600);
    if (!o.glow) grime(c, w, h, r);
  }) };
}
const TAGS = ['ZEK', 'KROW', 'VEXA', 'SMOG', 'RUSH', 'ONYX', 'DREK', 'FLUX', 'WAKE UP', 'NO EXIT'];
function spray(c, w, h, r, cols, n = 3) {
  c.lineCap = c.lineJoin = 'round';
  for (let k = 0; k < n; k++) {
    const col = cols[(k + (r() * 9 | 0)) % cols.length], word = TAGS[(r() * TAGS.length) | 0], px = h * (k ? 0.16 + r() * 0.12 : 0.34);
    c.save(); c.translate(w * (k ? 0.2 + r() * 0.6 : 0.5), h * (k ? 0.15 + r() * 0.7 : 0.5)); c.rotate((r() - 0.5) * 0.35); c.transform(1, 0, -0.25, 1, 0, 0);
    c.font = `italic 900 ${px}px ${SANS}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    const tw = Math.min(c.measureText(word).width, w * 0.8);
    c.shadowColor = col; c.shadowBlur = 8; c.globalAlpha = 0.85;
    if (!k) { c.lineWidth = px * 0.16; c.strokeStyle = 'rgba(15,15,15,.8)'; c.strokeText(word, 0, 0, tw); c.fillStyle = col; c.fillText(word, 0, 0, tw); c.shadowBlur = 0; c.lineWidth = px * 0.03; c.strokeStyle = 'rgba(255,255,255,.5)'; c.strokeText(word, -2, -2, tw); }
    else { c.lineWidth = px * 0.07; c.strokeStyle = col; c.strokeText(word, 0, 0, tw); }
    c.strokeStyle = col; c.lineWidth = px * 0.06; c.beginPath(); c.moveTo(-tw / 2, px * 0.5); c.quadraticCurveTo(0, px * 0.75, tw / 2 + px * 0.2, px * 0.35); c.stroke();
    c.lineWidth = 2; for (let i = 0; i < 7; i++) { const x = (r() - 0.5) * tw; c.beginPath(); c.moveTo(x, px * 0.3); c.lineTo(x, px * 0.3 + r() * px * 0.6); c.stroke(); }
    c.restore();
  }
}
function shopWindow(i) {
  const [bg, glow] = [['#ffb860', 1.1], ['#c8d8d0', 0.6], ['#e8d0a0', 0.7], ['#90b0b8', 0.6]][i];
  return { glow, tex: r => canvasTex(256, 128, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, bg); g.addColorStop(1, '#3a3028'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let y = 30; y < 110; y += 26) { c.fillStyle = 'rgba(40,30,20,.6)'; c.fillRect(0, y + 18, w, 3); for (let x = 4; x < w; x += 8 + r() * 10) { c.fillStyle = `hsla(${r() * 360},40%,${30 + r() * 40}%,.8)`; const s = 8 + r() * 10; c.fillRect(x, y + 18 - s, 6 + r() * 6, s); } }
    for (let k = 0; k < 3; k++) { const x = r() * w; c.fillStyle = 'rgba(20,20,20,.55)'; c.beginPath(); c.arc(x, 62, 9, 0, 7); c.fill(); c.fillRect(x - 13, 72, 26, 60); }
    c.fillStyle = 'rgba(255,255,255,.12)'; c.beginPath(); c.moveTo(60, 0); c.lineTo(110, 0); c.lineTo(50, h); c.lineTo(0, h); c.fill();
    c.fillStyle = '#1a1a1a'; for (let x = 0; x <= w; x += 64) c.fillRect(x - 2, 0, 4, h); c.fillRect(0, 0, w, 5);
  }) };
}
const tagDef = cols => ({ alpha: true, tex: r => canvasTex(512, 320, (c, w, h) => spray(c, w, h, r, cols)) });
function rabbit(c, x, y, s, col = '#fff') {
  c.fillStyle = col; c.beginPath(); c.ellipse(x, y, s, s * 0.7, 0, 0, 7); c.fill(); c.beginPath(); c.arc(x + s * 0.8, y - s * 0.5, s * 0.45, 0, 7); c.fill();
  c.beginPath(); c.ellipse(x + s * 0.7, y - s * 1.3, s * 0.13, s * 0.55, -0.2, 0, 7); c.ellipse(x + s * 0.98, y - s * 1.25, s * 0.13, s * 0.55, 0.25, 0, 7); c.fill();
  c.beginPath(); c.arc(x - s, y - s * 0.1, s * 0.25, 0, 7); c.fill();
}
function painting(i) {
  const skies = [['#c8a878', '#6a7a5a'], ['#8aa0a8', '#4a5a48'], ['#d8b890', '#7a4a3a'], ['#a8b0a0', '#3a4a4a'], ['#e0c090', '#8a6a40'], ['#708090', '#2a3038']];
  return { tex: r => canvasTex(256, 256, (c, w, h) => {
    const [a, b] = skies[i % 6]; c.fillStyle = '#d8d0b8'; c.fillRect(0, 0, w, h); c.save(); c.beginPath(); c.rect(22, 22, w - 44, h - 44); c.clip();
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, w, h);
    if (i % 3 === 0) { for (let k = 0; k < 40; k++) { c.fillStyle = ['#b84a3a', '#e0b050', '#e8e0d0', '#c86a80'][k % 4]; c.globalAlpha = 0.8; c.beginPath(); c.arc(128 + (r() - .5) * 130, 100 + (r() - .5) * 90, 8 + r() * 14, 0, 7); c.fill(); } c.globalAlpha = 1; c.fillStyle = '#3a5a6a'; c.fillRect(105, 150, 46, 70); }
    else if (i % 3 === 1) { for (let k = 0; k < 4; k++) { c.fillStyle = `rgba(${50 + k * 10},${70 - k * 8},${60 - k * 10},0.6)`; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 16) c.lineTo(x, 110 + k * 28 + Math.sin(x * 0.03 + k * 2 + i) * 18 + r() * 6); c.lineTo(w, h); c.fill(); } c.fillStyle = 'rgba(255,240,200,.7)'; c.beginPath(); c.arc(170, 70, 16, 0, 7); c.fill(); }
    else { for (let k = 0; k < 14; k++) { c.fillStyle = ['#8a3a2a', '#2a4a6a', '#c8a040', '#3a3a3a', '#d8c8a8'][k % 5]; c.globalAlpha = 0.75; c.fillRect(r() * w, r() * h, 30 + r() * 90, 20 + r() * 90); } c.globalAlpha = 1; }
    for (let k = 0; k < 500; k++) { c.fillStyle = `rgba(${r() < .5 ? '0,0,0' : '255,255,255'},0.06)`; c.fillRect(r() * w, r() * h, 6, 2); }
    c.restore();
  }) };
}
function poster(i) {
  const P = [['#c8a030', '#7a1a14', 'COLOR TV', 'NOW IN STOCK'], ['#2a4a6a', '#e8e0c8', 'HI-FI', 'STEREO SOUND'], ['#d8d0b8', '#222', 'REPAIRS', 'ALL MAKES'], ['#8a2a20', '#f0d8a0', 'TUBES', 'TESTED FREE']][i % 4];
  return { tex: r => canvasTex(192, 256, (c, w, h) => {
    c.fillStyle = P[0]; c.fillRect(0, 0, w, h); c.fillStyle = P[1]; fit(c, P[2], w / 2, 40, w - 24, 40); fit(c, P[3], w / 2, 226, w - 30, 20);
    c.strokeStyle = P[1]; c.lineWidth = 6; c.strokeRect(46, 90, 100, 80); c.beginPath(); c.moveTo(96, 90); c.lineTo(70, 64); c.moveTo(96, 90); c.lineTo(124, 66); c.stroke();
    for (let k = 0; k < 3; k++) { c.fillStyle = ['#c33', '#3a3', '#36c'][k]; c.globalAlpha = .6; c.fillRect(56 + k * 28, 100, 26, 60); } c.globalAlpha = 1; grime(c, w, h, r, 500, 0.2);
  }) };
}
const SHOPS = [['#1e3a2e', '#e8d8a0', 'DELI'], ['#e8e0c8', '#8a1a14', 'LAUNDRY'], ['#1a2a4a', '#f0f0f0', 'PHARMACY'], ['#6a1a14', '#f0c860', 'LIQUORS'], ['#222', '#e0e0e0', 'BOOKS'], ['#c8a020', '#222', 'PAWN & LOAN'], ['#f0f0e8', '#1a5a8a', 'DINER'], ['#3a2a20', '#e8c8a0', 'HARDWARE']];
const DEF = {
  delivery: board('#2e4a3a', '#e8e4d0', 'HOTEL DELIVERY', { w: 512, h: 142 }),
  keepclear: board('#d8d4c4', '#1a1a1a', 'KEEP CLEAR', { w: 512, h: 108 }),
  noparking: board('#e8e8e0', '#b01a14', 'NO PARKING', { w: 192, h: 256, sub: 'TOW AWAY' }),
  freight: board('#c8c4b4', '#2a3a4a', 'MIDTOWN FREIGHT CO.', { w: 768, h: 128 }),
  tvrepair: board('#7a1a14', '#f8e0a0', 'TV & RADIO REPAIR', { w: 768, h: 112, glow: 0.8 }),
  storage: board('#6a2a20', '#e8dcc0', 'COLD STORAGE & ICE', { w: 768, h: 128 }),
  st_franklin: board('#1e5a3a', '#f0f0e8', 'FRANKLIN AVE', { w: 512, h: 110 }),
  st_erie: board('#1e5a3a', '#f0f0e8', 'ERIE ST', { w: 512, h: 110 }),
  tvblade: { glow: 1.2, tex: () => canvasTex(128, 320, (c, w, h) => { c.fillStyle = '#1a0a08'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ff5030'; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16); c.fillStyle = '#ffb080'; c.shadowColor = '#ff4020'; c.shadowBlur = 14; ['T', 'V'].forEach((t, i) => fit(c, t, w / 2, 95 + i * 130, 100, 120)); }) },
  onsale: board('#a81a14', '#fff0d0', 'SALE', { w: 256, h: 100 }),
  repairs: board('#d8d0b0', '#2a3a30', 'SERVICE DEPT', { w: 384, h: 118 }),
  noodles: board('#f0b020', '#a81a10', 'GOLDEN NOODLE', { w: 640, h: 128, glow: 1.3, sub: 'OPEN LATE' }),
  club: board('#080808', '#40ffb0', 'NEBULA', { w: 384, h: 132, glow: 2 }),
  office: board('#1a2226', '#d8e4e8', 'MERIDIAN DATA', { w: 768, h: 136, glow: 0.8 }),
  tag1: tagDef(['#b8201a', '#1a1a1a', '#2a7a4a']), tag2: tagDef(['#2a8a4a', '#c8c8c0', '#7a2a8a']), tag3: tagDef(['#2a5ab8', '#3a8ad8', '#222']),
  rabbit: { alpha: true, tex: r => canvasTex(512, 384, (c, w, h) => { spray(c, w, h, r, ['#b8201a', '#2a5ab8'], 2); c.shadowColor = '#fff'; c.shadowBlur = 8; rabbit(c, 250, 230, 46); }) },
  plaque: { tex: r => canvasTex(512, 112, (c, w, h) => {
    c.fillStyle = '#5a2e1c'; c.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(30,10,0,${r() * .25})`; c.fillRect(0, r() * h, w, 1 + r() * 3); }
    c.strokeStyle = '#3a7a5a'; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16); c.fillStyle = '#1a0c06'; fit(c, 'Temet Nosce', w / 2 + 2, h / 2 + 3, w - 60, 70, SERIF, 'italic 700'); c.fillStyle = '#5aa07a'; fit(c, 'Temet Nosce', w / 2, h / 2, w - 60, 70, SERIF, 'italic 700');
  }) },
  calendar: { tex: r => canvasTex(160, 192, (c, w, h) => { c.fillStyle = '#ece8dc'; c.fillRect(0, 0, w, h); c.fillStyle = '#333'; fit(c, 'APRIL', w / 2, 22, 120, 22, SERIF); c.strokeStyle = '#777'; for (let i = 0; i < 35; i++) { const x = 10 + (i % 7) * 20, y = 44 + (i / 7 | 0) * 26; c.strokeRect(x, y, 20, 26); if (r() < 0.2) { c.fillStyle = '#b22'; c.beginPath(); c.arc(x + 10, y + 13, 6, 0, 7); c.fill(); } } }) },
  notice: { tex: r => canvasTex(192, 256, (c, w, h) => { c.fillStyle = '#8a6a48'; c.fillRect(0, 0, w, h); for (let i = 0; i < 6; i++) { c.save(); c.translate(50 + (i % 2) * 90, 50 + (i / 2 | 0) * 78); c.rotate((r() - .5) * .3); c.fillStyle = ['#eee', '#e8e0a0', '#c8d8e8', '#e8c0c0'][i % 4]; c.fillRect(-36, -34, 72, 68); c.fillStyle = '#555'; for (let k = 0; k < 7; k++) c.fillRect(-28, -24 + k * 8, 30 + r() * 26, 3); c.restore(); } }) },
  playbill: { tex: r => canvasTex(192, 280, (c, w, h) => { c.fillStyle = '#c8b890'; c.fillRect(0, 0, w, h); c.fillStyle = '#4a1a14'; fit(c, 'HOTEL', w / 2, 40, 150, 30, SERIF); fit(c, 'LAFAYETTE', w / 2, 80, 170, 34, SERIF); fit(c, 'Grand Ballroom', w / 2, 130, 160, 22, SERIF, 'italic 400'); fit(c, 'DANCING NIGHTLY', w / 2, 180, 160, 18); fit(c, '1971', w / 2, 230, 100, 30, SERIF); grime(c, w, h, r, 900, 0.3); }) },
  pinup: { tex: r => canvasTex(384, 540, (c, w, h) => {
    // A glossy centre spread: the woman in the red dress against a blurred street.
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#c8d0c4'); g.addColorStop(0.6, '#8c968a'); g.addColorStop(1, '#4a5048'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    // Out-of-focus passers-by: only their blurred shadows land on the page (ctx.filter is missing in Safari).
    c.save(); c.shadowBlur = 14; c.shadowOffsetX = w * 2;
    for (let i = 0; i < 16; i++) { const x = r() * w - w * 2, y = 150 + r() * 120, k = 0.6 + r() * 0.8; c.shadowColor = `rgba(${30 + r() * 60 | 0},${36 + r() * 50 | 0},${34 + r() * 40 | 0},.7)`; c.beginPath(); c.arc(x, y, 16 * k, 0, 7); c.rect(x - 26 * k, y + 16 * k, 52 * k, 260); c.fill(); }
    c.restore();
    const cx = w / 2, path = (pts, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(cx + pts[0][0], pts[0][1]); for (let i = 1; i < pts.length - 1; i += 2) c.quadraticCurveTo(cx + pts[i][0], pts[i][1], cx + pts[i + 1][0], pts[i + 1][1]); c.closePath(); c.fill(); };
    const both = (pts, col) => { path(pts, col); path(pts.map(([x, y]) => [-x, y]), col); };
    path([[-46, 250], [-70, 110], [0, 92], [70, 110], [46, 250], [0, 262], [-46, 250]], '#c89a48');
    both([[40, 232], [66, 236], [70, 270], [84, 330], [78, 400], [70, 404], [64, 396], [60, 330], [44, 290], [40, 260], [40, 232]], '#d8a888');
    path([[-14, 180], [-14, 215], [-50, 228], [-56, 250], [-30, 262], [0, 270], [30, 262], [56, 250], [50, 228], [14, 215], [14, 180], [0, 176], [-14, 180]], '#d8a888');
    c.fillStyle = '#e2b494'; c.beginPath(); c.ellipse(cx, 158, 30, 40, 0, 0, 7); c.fill();
    path([[-40, 170], [-44, 100], [4, 104], [46, 104], [40, 176], [30, 140], [8, 128], [-20, 130], [-40, 170]], '#d8aa58');
    c.fillStyle = '#3a2a20'; c.fillRect(cx - 18, 156, 10, 3); c.fillRect(cx + 8, 156, 10, 3);
    c.fillStyle = '#a01018'; c.beginPath(); c.ellipse(cx, 180, 9, 4, 0, 0, 7); c.fill();
    const red = c.createLinearGradient(cx - 60, 0, cx + 60, 0); red.addColorStop(0, '#6a080e'); red.addColorStop(0.45, '#d01c24'); red.addColorStop(1, '#5a060c');
    path([[-44, 250], [-20, 262], [0, 290], [20, 262], [44, 250], [50, 290], [32, 350], [70, 420], [84, 540], [0, 540], [-84, 540], [-70, 420], [-32, 350], [-50, 290], [-44, 250]], red);
    both([[30, 256], [34, 236], [36, 224], [40, 224], [42, 226], [40, 240], [40, 254], [35, 256], [30, 256]], '#b0141c');
    c.fillStyle = '#fff4e0'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'italic 700 64px Georgia, serif'; c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 8; c.fillText('Siren', cx, 50); c.shadowBlur = 0;
    c.font = '700 18px Arial, sans-serif'; c.textAlign = 'left'; c.fillText('THE ONE', 18, 440); c.fillText('IN RED', 18, 462);
    c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 2; c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.stroke();
    c.strokeStyle = '#e8e0d0'; c.lineWidth = 14; c.strokeRect(0, 0, w, h); grime(c, w, h, r, 120, 0.06);
  }) },
};
/** Signs an area module brings along. A key ending in `*` matches a prefix and passes the rest to `make(rest)`. */
const more = [];
export function addDecals(table) { for (const [k, v] of Object.entries(table)) if (k.endsWith('*')) more.push([k.slice(0, -1), v]); else DEF[k] = v; }
export const paint = { fit, grime, board, spray, SERIF, SANS };
function def(name) {
  for (const [p, make] of more) if (name.startsWith(p)) return make(name.slice(p.length));
  if (DEF[name]) return DEF[name];
  let m;
  if ((m = /^win(\d)/.exec(name))) return shopWindow(+m[1]);
  if ((m = /^art(\d)/.exec(name))) return painting(+m[1]);
  if ((m = /^poster(\d)/.exec(name))) return poster(+m[1]);
  if ((m = /^shop(\d)/.exec(name))) return board(...SHOPS[+m[1]], { glow: +m[1] % 3 === 0 ? 0.6 : 0 });
  if ((m = /^num(\d+)/.exec(name))) return board('#b89a50', '#1a1408', m[1], { w: 128, h: 64, font: SERIF });
  if ((m = /^abc(\d)/.exec(name))) return board('#e8d8b0', ['#c83a2a', '#2a6ac8', '#c89010', '#3a9a4a', '#e07a20'][+m[1]], 'NEOAB'[+m[1]], { w: 64, h: 64, font: SERIF });
  if ((m = /^drawing(\d)/.exec(name))) return { tex: r => canvasTex(96, 120, (c, w, h) => { c.fillStyle = '#f4f0e4'; c.fillRect(0, 0, w, h); c.lineWidth = 4; for (let i = 0; i < 6; i++) { c.strokeStyle = ['#d33', '#36c', '#3a3', '#eb2', '#a3a'][(i + +m[1]) % 5]; c.beginPath(); c.arc(r() * w, r() * h, 8 + r() * 20, 0, r() * 7); c.stroke(); } }) };
  return board('#444', '#ccc', name);
}
export function decalMat(name) {
  return once('d:' + name, () => {
    const d = def(name), map = d.tex(rng(hash(name)));
    const m = new THREE.MeshStandardMaterial({ map, roughness: 0.7, vertexColors: !d.glow, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    if (d.alpha) Object.assign(m, { transparent: true, depthWrite: false });
    if (d.glow) { m.emissive = new THREE.Color(1, 1, 1); m.emissiveMap = map; m.emissiveIntensity = d.glow; }
    if (d.gloss ?? /^(pinup|art|num)/.test(name)) m.userData.gloss = true;
    m.userData.finish = d.finish || (/^(poster|playbill|calendar|drawing|notice)/.test(name) ? { kind: 'organic', sss: 0.15 } : name === 'plaque' ? { kind: 'wood' } : /^num/.test(name) ? { kind: 'metal' } : { kind: 'painted' });
    return m;
  });
}
