// Painted advertisements for billboards, drawn once per design.
import * as THREE from '../vendor/three.js';
import { rng } from '../core/util.js';
import { hostMaterial } from './host.js';

const ADS = [
  { t: 'COLA', s: 'ICE COLD  5 CENTS', bg: ['#8a1c18', '#5a0e0c'], fg: '#f0e2c0', ac: '#e8b040', art: 'bottle' },
  { t: 'SMOKE', s: 'MILD AND MELLOW', bg: ['#1e3a5a', '#10203a'], fg: '#f0e6d0', ac: '#d84a30', art: 'pack' },
  { t: 'SOAP', s: 'WASHES WHITER', bg: ['#d8ccb0', '#b8a888'], fg: '#1e3a6a', ac: '#c83a2a', art: 'bubbles' },
  { t: 'COFFEE', s: 'FRESHLY ROASTED', bg: ['#3a2416', '#1e120a'], fg: '#f0d8a0', ac: '#e07a2a', art: 'cup' },
  { t: 'FLY', s: 'OVERNIGHT TO ANYWHERE', bg: ['#2a6a8a', '#c8a060'], fg: '#fff4e0', ac: '#f0c040', art: 'sun' },
  { t: 'DREAMS', s: 'COMING SOON', bg: ['#1a1424', '#3a1a3a'], fg: '#e8d8f0', ac: '#e8b860', art: 'spiral' },
  { t: 'RADIO', s: 'THE VOICE OF THE CITY', bg: ['#c89a30', '#8a5a18'], fg: '#1a1410', ac: '#7a1a14', art: 'waves' },
  { t: 'MOTOR OIL', s: 'FOR A SMOOTHER RIDE', bg: ['#1e4a34', '#0e2a1c'], fg: '#f0ecd8', ac: '#e0c040', art: 'drop' },
  { t: 'THE SHORE', s: 'SUN  SAND  SEA', bg: ['#3a8ab0', '#e8c890'], fg: '#b3261e', ac: '#fff0c0', art: 'sea' },
];
export const POSTERS = ADS.length;

function spiral(x, cx, cy, r, turns = 4) {
  x.beginPath(); for (let i = 0; i <= 200; i++) { const t = i / 200, a = t * turns * Math.PI * 2; x.lineTo(cx + Math.cos(a) * r * t, cy + Math.sin(a) * r * t); } x.stroke();
}

export function drawPoster(i, W = 1024, o = {}) {
  const A = { ...ADS[((i % ADS.length) + ADS.length) % ADS.length], ...(o.title ? { t: o.title } : {}), ...(o.sub !== undefined ? { s: o.sub } : {}) };
  const H = Math.round(W * 0.4), c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), r = rng(i * 31 + 7), k = W / 1024;
  x.scale(k, k); const w = 1024, h = H / k;
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, A.bg[0]); g.addColorStop(1, A.bg[1]); x.fillStyle = g; x.fillRect(0, 0, w, h);
  const cx = 230, cy = h / 2;
  x.fillStyle = A.ac; x.strokeStyle = A.ac; x.lineCap = 'round';
  // sunburst behind everything
  if (A.art !== 'sea' && A.art !== 'spiral') { x.globalAlpha = 0.12; x.fillStyle = A.fg; for (let j = 0; j < 18; j++) { const a = j / 18 * Math.PI * 2; x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, 1200, a, a + 0.17); x.fill(); } x.globalAlpha = 1; x.fillStyle = A.ac; }
  switch (A.art) {
    case 'bottle': x.fillStyle = '#2a0e08'; x.beginPath(); x.moveTo(cx - 18, 50); x.lineTo(cx + 18, 50); x.bezierCurveTo(cx + 20, 140, cx + 70, 150, cx + 60, 230); x.bezierCurveTo(cx + 50, 280, cx + 70, 320, cx + 60, 370); x.lineTo(cx - 60, 370); x.bezierCurveTo(cx - 70, 320, cx - 50, 280, cx - 60, 230); x.bezierCurveTo(cx - 70, 150, cx - 20, 140, cx - 18, 50); x.fill();
      x.fillStyle = A.fg; x.fillRect(cx - 60, 210, 120, 60); x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect(cx - 40, 150, 12, 200); break;
    case 'pack': x.save(); x.translate(cx, cy); x.rotate(-0.15); x.fillStyle = A.fg; x.fillRect(-90, -130, 180, 260); x.fillStyle = A.ac; x.beginPath(); x.arc(0, 10, 65, 0, 7); x.fill(); x.fillStyle = A.bg[0]; x.fillRect(-90, -130, 180, 50); x.restore(); break;
    case 'bubbles': x.lineWidth = 8; for (let j = 0; j < 14; j++) { x.beginPath(); x.arc(cx + r.range(-150, 150), cy + r.range(-150, 150), r.range(15, 70), 0, 7); x.stroke(); } x.fillStyle = '#f4f0e4'; x.fillRect(cx - 100, cy - 50, 200, 110); break;
    case 'cup': x.fillStyle = A.fg; x.beginPath(); x.moveTo(cx - 110, cy - 20); x.lineTo(cx + 110, cy - 20); x.quadraticCurveTo(cx + 100, cy + 130, cx, cy + 130); x.quadraticCurveTo(cx - 100, cy + 130, cx - 110, cy - 20); x.fill();
      x.strokeStyle = A.fg; x.lineWidth = 18; x.beginPath(); x.arc(cx + 115, cy + 40, 36, -1.5, 1.5); x.stroke(); x.fillRect(cx - 150, cy + 135, 300, 14);
      x.strokeStyle = A.ac; x.lineWidth = 10; for (let j = -1; j <= 1; j++) { x.beginPath(); x.moveTo(cx + j * 50, cy - 50); x.bezierCurveTo(cx + j * 50 - 40, cy - 90, cx + j * 50 + 40, cy - 120, cx + j * 50, cy - 170); x.stroke(); } break;
    case 'sun': x.beginPath(); x.arc(cx, cy + 60, 130, 0, 7); x.fill(); x.fillStyle = A.fg; x.beginPath(); x.moveTo(80, 150); x.lineTo(400, 90); x.lineTo(260, 140); x.lineTo(230, 220); x.lineTo(210, 145); x.fill(); break;
    case 'spiral': x.lineWidth = 14; spiral(x, cx, cy, 180, 5); break;
    case 'waves': x.lineWidth = 14; for (let j = 1; j < 6; j++) { x.beginPath(); x.arc(cx, cy + 150, j * 60, -2.4, -0.74); x.stroke(); } x.beginPath(); x.moveTo(cx, cy - 60); x.lineTo(cx + 60, h); x.lineTo(cx - 60, h); x.fill(); break;
    case 'drop': x.beginPath(); x.moveTo(cx, 40); x.bezierCurveTo(cx + 40, 140, cx + 130, 200, cx + 120, 270); x.arc(cx, 260, 120, 0.1, Math.PI - 0.1); x.bezierCurveTo(cx - 130, 200, cx - 40, 140, cx, 40); x.fill(); break;
    case 'sea': x.fillStyle = A.ac; x.beginPath(); x.arc(cx, 150, 80, 0, 7); x.fill(); x.fillStyle = '#2a7a90'; x.fillRect(0, 220, w, 110); x.fillStyle = '#e0c890'; x.beginPath(); x.moveTo(0, 300); x.quadraticCurveTo(500, 260, w, 340); x.lineTo(w, h); x.lineTo(0, h); x.fill();
      x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 4; for (let j = 0; j < 30; j++) { const px = r() * w, py = 230 + r() * 60; x.beginPath(); x.moveTo(px, py); x.lineTo(px + 30, py); x.stroke(); } break;
  }
  // lettering
  const fit = (t, size, max, font) => { x.font = `bold ${size}px ${font}`; const m = x.measureText(t).width; if (m > max) x.font = `bold ${Math.floor(size * max / m)}px ${font}`; };
  x.textAlign = 'center'; x.textBaseline = 'middle';
  fit(A.t, 170, 540, 'Georgia, "Times New Roman", serif');
  x.fillStyle = 'rgba(0,0,0,.35)'; x.fillText(A.t, 716, h * 0.42 + 8); x.fillStyle = A.fg; x.fillText(A.t, 710, h * 0.42);
  if (A.s) { fit(A.s, 44, 520, '"Arial Narrow", Arial, sans-serif'); x.fillText(A.s, 710, h * 0.74); }
  x.strokeStyle = A.fg; x.lineWidth = 6; x.strokeRect(14, 14, w - 28, h - 28);
  // sheet joins, fading, streaks, torn corners
  x.fillStyle = 'rgba(0,0,0,.10)'; for (let j = 1; j < 8; j++) x.fillRect(j * w / 8, 0, 2, h); for (let j = 1; j < 3; j++) x.fillRect(0, j * h / 3, w, 2);
  for (let j = 0; j < 40; j++) { const px = r() * w, l = r.range(40, 300), gg = x.createLinearGradient(0, 0, 0, l); gg.addColorStop(0, 'rgba(30,24,16,.22)'); gg.addColorStop(1, 'rgba(30,24,16,0)'); x.fillStyle = gg; x.fillRect(px, 0, r.range(4, 30), l); }
  const wear = o.wear ?? r.range(0.2, 0.8);
  for (let j = 0; j < wear * 7; j++) {
    const px = r() * w, py = r() * h, s = r.range(20, 90); x.fillStyle = j % 2 ? 'rgba(190,180,160,.85)' : 'rgba(90,80,70,.8)'; x.beginPath();
    for (let q = 0; q < 12; q++) { const a = q / 12 * 6.283, d = s * r.range(0.5, 1.1); x.lineTo(px + Math.cos(a) * d * 1.3, py + Math.sin(a) * d); } x.fill();
  }
  x.fillStyle = 'rgba(120,110,90,.18)'; x.fillRect(0, 0, w, h);
  return c;
}

// A card carrying one advertisement, lit from the lamps above it. Shared per design.
// lib is a Models store. o.image may be a canvas, an image or a texture.
export function posterCard(lib, face, i, o = {}) {
  const C = lib.posters ||= new Map(), img = o.image;
  const key = img ? null : `${i}|${o.title || ''}|${o.sub ?? ''}|${o.lit ?? 1}`;
  let mat = key && C.get(key);
  const own = [];
  if (!mat) {
    let map = img?.isTexture ? img : null;
    if (!map) {
      let c = img;
      if (c && !c.getContext) { c = document.createElement('canvas'); c.width = Math.min(1024, img.width || 512); c.height = Math.round(c.width * 0.4); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); }
      map = new THREE.CanvasTexture(c || drawPoster(i, lib.level >= 3 ? 1024 : lib.level ? 512 : 128, o));
      map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = lib.level >= 3 ? 8 : 2; own.push(map);
    }
    mat = hostMaterial(lib.R, 'poster', {
      uniforms: { tPoster: { value: map }, uKW: lib.U.uKW, uPK: { value: 0.9 * (o.lit ?? 1) } },
      vhead: 'varying vec2 vPU;', vafter: 'vPU = uv;',
      fhead: 'varying vec2 vPU; uniform sampler2D tPoster; uniform vec4 uKW; uniform float uPK;',
      surface: `{ vec3 c = texture(tPoster, vPU).rgb; diffuseColor.rgb = c * 0.8;
        float x = (fract(vPU.x * 3.0) - 0.5) * 2.0, y = 1.0 - vPU.y;
        float wash = 0.35 + 1.1 * exp(-y * 1.6) * exp(-x * x * (2.2 - y * 1.6));
        totalEmissiveRadiance = c * vec3(1.0, 0.82, 0.6) * wash * uPK * uKW.y; }`,
    }, { units: 1, lambert: lib.level === 0, params: { roughness: 0.8 } });
    own.push(mat);
    if (key) { C.set(key, mat); lib.own.push(...own.splice(0)); }
  }
  const gk = `card${face[3]}x${face[4]}`;
  let geo = C.get(gk); if (!geo) { geo = new THREE.PlaneGeometry(face[3], face[4]); C.set(gk, geo); lib.own.push(geo); }
  const m = new THREE.Mesh(geo, mat); m.position.set(face[0], face[1], face[2]); m.name = 'poster'; m.receiveShadow = (lib.R.q?.shadows || 0) > 0;
  m.userData.free = () => own.forEach(d => d.dispose());
  return m;
}
