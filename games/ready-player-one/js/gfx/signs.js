// Canvas-painted signs, posters, paintings and the live Scoreboard.
import * as THREE from 'three';
import { rng, hashStr, fmt } from '../../core/util.js';
import { patch } from './atmos.js';
import { PAINTINGS as ART } from './art.js';

const FONT = { serif: 'Georgia, "Times New Roman", serif', mono: '"Courier New", monospace', wide: 'Michroma, "Arial Black", sans-serif' };
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function fit(g, text, W, H, font, weight = 'bold') {
  const lines = text.split('\n'); let size = H / lines.length * 0.72;
  g.font = `${weight} ${size}px ${font}`;
  const mw = Math.max(...lines.map(l => g.measureText(l).width)); if (mw > W * 0.9) { size *= W * 0.9 / mw; g.font = `${weight} ${size}px ${font}`; }
  return { lines, size };
}
function write(g, text, x, y, W, H, font, color, glow) {
  const { lines, size } = fit(g, text, W, H, font);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color;
  if (glow) { g.shadowColor = color; g.shadowBlur = size * 0.3; }
  lines.forEach((l, i) => g.fillText(l, x, y + (i - (lines.length - 1) / 2) * size * 1.15));
  g.shadowBlur = 0;
}
export function drawBoard(g, W, H, rows) {
  g.fillStyle = '#05070c'; g.fillRect(0, 0, W, H); g.strokeStyle = '#c89030'; g.lineWidth = 4; g.strokeRect(4, 4, W - 8, H - 8);
  write(g, 'HIGH SCORES', W / 2, H * 0.09, W, H * 0.12, FONT.wide, '#ffc040', 1);
  g.font = `bold ${H * 0.062}px ${FONT.mono}`; g.textBaseline = 'middle';
  rows.slice(0, 10).forEach((r, i) => { const y = H * (0.2 + i * 0.078); g.fillStyle = r.me ? '#60ff90' : r.sixer ? '#ff6050' : r.live ? '#60c0ff' : '#e8e0c8'; g.textAlign = 'left'; g.fillText(`${String(i + 1).padStart(2)}. ${r.name}`, W * 0.07, y); g.textAlign = 'right'; g.fillText(fmt(r.score).padStart(7, ' '), W * 0.93, y); });
}
export function makeSign(s, rows) {
  const k = (ART[s.art] && s.w > 6 ? 1024 : 512) / Math.max(s.w, s.h), W = Math.max(64, Math.round(s.w * k)), H = Math.max(64, Math.round(s.h * k));
  const [c, g] = canvas(W, H), R = rng(hashStr(s.text + s.x + s.z));
  if (s.art === 'board') drawBoard(g, W, H, rows || []);
  else if (ART[s.art]) { const z = Math.max(W, H) / 512; g.save(); g.scale(z, z); ART[s.art](g, W / z, H / z, s, R); g.restore(); }
  else {
    if (s.bg) { g.fillStyle = s.bg; g.fillRect(0, 0, W, H); g.strokeStyle = s.c; g.lineWidth = Math.max(3, H * 0.03); g.strokeRect(g.lineWidth, g.lineWidth, W - g.lineWidth * 2, H - g.lineWidth * 2); }
    write(g, s.text, W / 2, H / 2, W, H, FONT[s.font] || '"Arial Black", "Helvetica Neue", Arial, sans-serif', s.c, s.glow > 0.5);
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const clear = (!s.bg && !s.art) || s.art === 'stained', side = THREE.FrontSide;
  const m = s.glow > 0 ? new THREE.MeshBasicMaterial({ map: tex, transparent: clear, depthWrite: !clear, side, toneMapped: true }) : patch(new THREE.MeshStandardMaterial({ map: tex, transparent: clear, roughness: 0.7, side }), 'sign');
  if (s.glow > 0) m.color.setScalar(0.6 + s.glow * 0.9);
  const geo = new THREE.PlaneGeometry(s.w, s.h), o = new THREE.Group(); o.add(new THREE.Mesh(geo, m));
  if (s.two) { const b = new THREE.Mesh(geo, m); b.rotation.y = Math.PI; o.add(b); }
  o.position.set(s.x, s.y, s.z); o.rotation.y = s.a;
  o.userData.redraw = r => { drawBoard(g, W, H, r); tex.needsUpdate = true; };
  return o;
}
