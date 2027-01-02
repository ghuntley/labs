// Signs and pictures painted on canvas.
import { rng } from '../core/util.js';

const SERIF = 'Georgia, "Times New Roman", serif', SANS = '"Futura", "Century Gothic", "Trebuchet MS", sans-serif';

export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

// o: fg, bg, font, glow, vertical, border, sub
export function signCanvas(text, o = {}) {
  const lines = String(text).split('\n'), aspect = o.aspect || Math.max(1.5, Math.max(...lines.map(l => l.length)) * 0.62 / lines.length + 0.6);
  const H = o.px || 128 * Math.min(lines.length, 3), W = Math.min(2048, Math.round(H * aspect));
  const [c, x] = canvas(W, H);
  if (o.bg !== null) { x.fillStyle = o.bg || '#1a1512'; x.fillRect(0, 0, W, H); grime(x, W, H, 0.25); }
  if (o.border) { x.strokeStyle = o.border; x.lineWidth = H * 0.04; x.strokeRect(H * 0.07, H * 0.07, W - H * 0.14, H - H * 0.14); }
  let size = (H / lines.length) * 0.68;
  const font = s => `${o.weight || 'bold'} ${s}px ${o.font === 'serif' ? SERIF : o.font === 'hand' ? '"Comic Sans MS", "Segoe Print", cursive' : o.font || SANS}`;
  x.font = font(size);
  const wide = Math.max(...lines.map(l => x.measureText(l).width));
  if (wide > W * 0.9) { size *= W * 0.9 / wide; x.font = font(size); }
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = o.fg || '#e8dcc0';
  if (o.neon) { x.shadowColor = o.fg || '#f84'; x.shadowBlur = size * 0.4; }
  lines.forEach((l, i) => { const y = H / 2 + (i - (lines.length - 1) / 2) * (H / lines.length) * 0.92; x.fillText(l, W / 2, y); if (o.neon) { x.fillText(l, W / 2, y); x.shadowBlur = 0; x.fillStyle = 'rgba(255,255,255,.55)'; x.fillText(l, W / 2, y); x.fillStyle = o.fg; x.shadowBlur = size * 0.4; } });
  return { c, aspect: W / H };
}

function grime(x, W, H, k = 0.3, seed = 1) {
  const r = rng(seed + W);
  for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '120,100,70'},${r() * k * 0.3})`; x.beginPath(); x.arc(r() * W, r() * H, r() * H * 0.3, 0, 7); x.fill(); }
}
const grad = (x, y0, y1, ...cs) => { const g = x.createLinearGradient(0, y0, 0, y1); cs.forEach((c, i) => g.addColorStop(i / (cs.length - 1), c)); return g; };
function spiral(x, cx, cy, R, turns = 5, wob = 0, r = Math.random) {
  x.beginPath();
  for (let i = 0; i <= 400; i++) { const t = i / 400, a = t * turns * 6.283, d = t * R + (r() - 0.5) * wob; x.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d); }
  x.stroke();
}
function person(x, px, py, s, col = '#222', hat = false) {
  x.fillStyle = col; x.beginPath(); x.arc(px, py - s * 0.86, s * 0.11, 0, 7); x.fill();
  x.beginPath(); x.moveTo(px - s * 0.16, py - s * 0.72); x.lineTo(px + s * 0.16, py - s * 0.72); x.lineTo(px + s * 0.2, py - s * 0.2); x.lineTo(px - s * 0.2, py - s * 0.2); x.fill();
  x.fillRect(px - s * 0.1, py - s * 0.25, s * 0.08, s * 0.25); x.fillRect(px + s * 0.02, py - s * 0.25, s * 0.08, s * 0.25);
  if (hat) { x.fillRect(px - s * 0.18, py - s * 0.95, s * 0.36, s * 0.04); x.fillRect(px - s * 0.1, py - s * 1.06, s * 0.2, s * 0.12); }
}
function seaside(x, W, H, r, o = {}) {
  x.fillStyle = grad(x, 0, H * 0.55, '#2f7fc8', '#8cc8ec', '#f4e8c8'); x.fillRect(0, 0, W, H);
  const sg = x.createRadialGradient(W * 0.75, H * 0.2, 2, W * 0.75, H * 0.2, H * 0.35); sg.addColorStop(0, 'rgba(255,255,230,1)'); sg.addColorStop(0.15, 'rgba(255,245,200,.9)'); sg.addColorStop(1, 'rgba(255,240,200,0)'); x.fillStyle = sg; x.fillRect(0, 0, W, H);
  x.fillStyle = 'rgba(255,255,255,.8)'; for (let i = 0; i < 14; i++) { x.beginPath(); x.ellipse(r() * W, H * (0.1 + r() * 0.25), W * (0.04 + r() * 0.07), H * 0.025, 0, 0, 7); x.fill(); }
  x.fillStyle = '#5d8a6a'; x.beginPath(); x.moveTo(0, H * 0.52); x.quadraticCurveTo(W * 0.15, H * 0.3, W * 0.38, H * 0.52); x.fill();
  x.fillStyle = '#eee'; x.fillRect(W * 0.16, H * 0.3, W * 0.02, H * 0.12); x.fillStyle = '#c33'; x.fillRect(W * 0.16, H * 0.33, W * 0.02, H * 0.025);
  x.fillStyle = grad(x, H * 0.5, H * 0.8, '#1f6f9a', '#3fa7b8', '#a8dcd0'); x.fillRect(0, H * 0.5, W, H * 0.35);
  x.strokeStyle = 'rgba(255,255,255,.6)'; x.lineWidth = H * 0.006;
  for (let i = 0; i < 50; i++) { const y = H * (0.52 + r() * 0.26), px = r() * W; x.beginPath(); x.moveTo(px, y); x.lineTo(px + W * (0.02 + r() * 0.05), y); x.stroke(); }
  x.fillStyle = grad(x, H * 0.7, H, '#f0dcae', '#d8b880'); x.beginPath(); x.moveTo(0, H * 0.72); x.bezierCurveTo(W * 0.3, H * 0.68, W * 0.6, H * 0.85, W, H * 0.78); x.lineTo(W, H); x.lineTo(0, H); x.fill();
  x.fillStyle = '#6a4a30'; for (let i = 0; i < 9; i++) x.fillRect(W * (0.55 + i * 0.05), H * 0.56, W * 0.008, H * 0.08); x.fillRect(W * 0.54, H * 0.55, W * 0.46, H * 0.018);
  if (o.umbrella !== false) for (let i = 0; i < 3; i++) { const px = W * (0.15 + i * 0.3 + r() * 0.1), py = H * 0.86; x.fillStyle = '#543'; x.fillRect(px, py - H * 0.1, 3, H * 0.12); x.fillStyle = ['#d44', '#e93', '#38a'][i]; x.beginPath(); x.arc(px, py - H * 0.09, H * 0.07, Math.PI, 0); x.fill(); }
}
function photo(x, W, H, draw) { draw(); x.globalCompositeOperation = 'saturation'; x.fillStyle = 'rgba(128,128,128,.55)'; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'multiply'; x.fillStyle = '#f0d8b0'; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'source-over'; const g = x.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.7); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(40,20,0,.6)'); x.fillStyle = g; x.fillRect(0, 0, W, H); }
function label(x, t, px, py, s, col, font = SERIF, w = 'bold') { x.font = `${w} ${s}px ${font}`; x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, px, py); }
function paper(x, W, H, col = '#d8ccb0') { x.fillStyle = col; x.fillRect(0, 0, W, H); grime(x, W, H, 0.4); }
function scribble(x, W, y0, y1, r, col = 'rgba(40,30,30,.6)') { x.strokeStyle = col; x.lineWidth = 2; for (let y = y0; y < y1; y += 16) { x.beginPath(); let px = W * 0.1; x.moveTo(px, y); const e = W * (0.5 + r() * 0.4); while (px < e) { px += 5; x.lineTo(px, y + (r() - 0.5) * 7); } x.stroke(); } }
function face(x, cx, cy, s, hair = '#2a1a14', long = false) {
  x.fillStyle = hair; x.beginPath(); x.ellipse(cx, cy + (long ? s * 0.2 : -s * 0.1), s * 0.62, s * (long ? 0.85 : 0.62), 0, 0, 7); x.fill();
  x.fillStyle = '#3a3030'; x.beginPath(); x.ellipse(cx, cy + s * 1.5, s * 1.1, s * 0.7, 0, Math.PI, 0); x.fill();
  x.fillStyle = '#c8a088'; x.fillRect(cx - s * 0.15, cy + s * 0.4, s * 0.3, s * 0.5); x.beginPath(); x.ellipse(cx, cy, s * 0.42, s * 0.55, 0, 0, 7); x.fill();
  x.fillStyle = '#2a2020'; x.fillRect(cx - s * 0.22, cy - s * 0.08, s * 0.12, s * 0.05); x.fillRect(cx + s * 0.1, cy - s * 0.08, s * 0.12, s * 0.05);
  x.fillStyle = '#8a3030'; x.fillRect(cx - s * 0.12, cy + s * 0.25, s * 0.24, s * 0.05);
  x.fillStyle = hair; x.beginPath(); x.ellipse(cx, cy - s * 0.42, s * 0.48, s * 0.22, 0, 0, 7); x.fill();
}

export const PICTURES = {
  beach: (x, W, H, r) => seaside(x, W, H, r),
  postcard: (x, W, H, r) => { seaside(x, W, H, r); label(x, 'Greetings from', W / 2, H * 0.12, H * 0.09, '#fff', SERIF, 'italic'); x.lineWidth = 6; x.strokeStyle = '#fff'; x.font = `bold ${H * 0.17}px ${SERIF}`; x.strokeText('SHELL BEACH', W / 2, H * 0.27); label(x, 'SHELL BEACH', W / 2, H * 0.27, H * 0.17, '#c8281e'); x.strokeStyle = '#f4ecd8'; x.lineWidth = 14; x.strokeRect(0, 0, W, H); },
  billboard: (x, W, H, r) => {
    seaside(x, W, H, r, { umbrella: false });
    label(x, 'Come to', W * 0.36, H * 0.16, H * 0.12, '#fff', SERIF, 'italic bold'); label(x, 'SHELL BEACH', W * 0.36, H * 0.33, H * 0.2, '#b3261e'); label(x, 'The water is fine!', W * 0.36, H * 0.9, H * 0.1, '#1d4f7a', SERIF, 'italic bold');
    const px = W * 0.82; x.fillStyle = '#e0b090'; x.beginPath(); x.ellipse(px, H * 0.75, H * 0.13, H * 0.3, 0, 0, 7); x.fill(); x.fillStyle = '#c8281e'; x.fillRect(px - H * 0.13, H * 0.62, H * 0.26, H * 0.3);
    face(x, px, H * 0.4, H * 0.16, '#e8c060', true); x.fillStyle = '#c8281e'; x.fillRect(px - H * 0.13, H * 0.62, H * 0.26, H * 0.38);
    grime(x, W, H, 0.8, 4); x.strokeStyle = 'rgba(60,40,20,.25)'; x.lineWidth = 2; for (let i = 1; i < 8; i++) { x.beginPath(); x.moveTo(W * i / 8, 0); x.lineTo(W * i / 8, H); x.stroke(); }
  },
  mural: (x, W, H, r) => { seaside(x, W, H, r, { umbrella: false }); label(x, 'SHELL BEACH', W / 2, H * 0.14, H * 0.13, '#b3261e'); grime(x, W, H, 1, 9); x.fillStyle = 'rgba(70,40,30,.85)'; for (let i = 0; i < 26; i++) { const e = r() < 0.5; x.fillRect(e ? r() * W : (r() < 0.5 ? 0 : W - 60), e ? (r() < 0.5 ? 0 : H - 30) : r() * H, 30 + r() * 50, 14 + r() * 20); } },
  spiral: (x, W, H) => { x.strokeStyle = 'rgba(20,16,14,.85)'; x.lineWidth = W * 0.025; spiral(x, W / 2, H / 2, W * 0.45, 6); },
  print: (x, W, H, r) => { paper(x, W, H, '#e4e0d4'); x.save(); x.translate(W / 2, H / 2); x.scale(0.75, 1); x.strokeStyle = '#1a1a22'; x.lineWidth = 4; spiral(x, 0, 0, H * 0.4, 14, 2, r); x.restore(); },
  scrawl: (x, W, H, r) => {
    x.strokeStyle = 'rgba(15,12,10,.8)';
    for (let i = 0; i < 9; i++) { x.lineWidth = 2 + r() * 4; spiral(x, r() * W, r() * H, 30 + r() * 90, 4 + r() * 4, 3, r); }
    for (let i = 0; i < 7; i++) person(x, r() * W, H * (0.4 + r() * 0.6), 80 + r() * 80, 'rgba(10,10,10,.8)', true);
    const words = ['NO WAY OUT', 'THEY WATCH', 'ROUND AND ROUND', 'WHO AM I', 'MIDNIGHT', 'AN ILLUSION'];
    words.forEach((w, i) => { x.save(); x.translate(W * (0.2 + (i % 3) * 0.3), H * (0.2 + Math.floor(i / 3) * 0.5 + r() * 0.1)); x.rotate((r() - 0.5) * 0.4); label(x, w, 0, 0, 34 + r() * 16, 'rgba(90,10,10,.85)', SANS); x.restore(); });
  },
  drawing: (x, W, H, r) => {
    paper(x, W, H, '#eeeae0'); x.lineCap = 'round';
    const fig = (px, py, s, col) => { x.strokeStyle = col; x.lineWidth = 9; x.beginPath(); x.arc(px, py - s, s * 0.18, 0, 7); x.moveTo(px - s * 0.3, py - s * 1.15); x.lineTo(px + s * 0.3, py - s * 1.15); for (let i = 0; i < 8; i++) { x.moveTo(px + (r() - 0.5) * s * 0.4, py - s * 0.8); x.lineTo(px + (r() - 0.5) * s * 0.6, py); } x.stroke(); };
    fig(W * 0.2, H * 0.85, H * 0.5, '#111'); fig(W * 0.42, H * 0.85, H * 0.55, '#111'); fig(W * 0.6, H * 0.85, H * 0.28, '#111'); fig(W * 0.82, H * 0.85, H * 0.45, '#c9a020');
  },
  news: (x, W, H, r) => { paper(x, W, H, '#cfc6ae'); label(x, 'EVENING STAR', W / 2, H * 0.08, H * 0.07, '#222'); label(x, ['KILLER STRIKES', 'MANHUNT', 'SIXTH VICTIM', 'CITY IN FEAR'][Math.floor(r() * 4)], W / 2, H * 0.2, H * 0.075, '#111'); x.fillStyle = '#555'; x.fillRect(W * 0.1, H * 0.28, W * 0.45, H * 0.25); x.fillStyle = 'rgba(30,30,30,.5)'; for (let y = H * 0.57; y < H * 0.95; y += 7) for (let c = 0; c < 3; c++) x.fillRect(W * (0.08 + c * 0.29), y, W * 0.26, 3); },
  letter: (x, W, H, r) => { paper(x, W, H); scribble(x, W, H * 0.15, H * 0.9, r); },
  blank: (x, W, H) => paper(x, W, H, '#e8e0cc'),
  guide: (x, W, H, r) => { paper(x, W, H, '#e8e0cc'); x.lineWidth = 6; x.strokeStyle = '#2a6ac0'; for (let i = 0; i < 4; i++) { x.beginPath(); for (let k = 0; k <= 20; k++) x.lineTo(W * (0.1 + k * 0.04), H * (0.6 + i * 0.08) + Math.sin(k) * 8); x.stroke(); } x.strokeStyle = '#e0a020'; x.beginPath(); x.arc(W * 0.75, H * 0.25, H * 0.1, 0, 7); x.stroke(); label(x, 'SHELL BEACH', W * 0.35, H * 0.2, H * 0.09, '#c03020', SANS); x.strokeStyle = '#333'; spiral(x, W * 0.3, H * 0.42, H * 0.08, 3, 2, r); },
  guideCover: (x, W, H, r) => { paper(x, W, H, '#b89a6a'); label(x, 'A Guide to', W / 2, H * 0.3, H * 0.12, '#2a3a6a', SERIF, 'italic'); label(x, 'Shell Beach', W / 2, H * 0.48, H * 0.16, '#2a3a6a', SERIF, 'italic bold'); label(x, 'by Johnny Murdoch', W / 2, H * 0.72, H * 0.09, '#2a3a6a', SERIF, 'italic'); x.strokeStyle = '#2a3a6a'; x.lineWidth = 4; x.strokeRect(W * 0.06, H * 0.08, W * 0.88, H * 0.84); },
  portrait: (x, W, H, r) => photo(x, W, H, () => { x.fillStyle = grad(x, 0, H, '#6a6058', '#2a2420'); x.fillRect(0, 0, W, H); face(x, W / 2, H * 0.42, H * 0.3, '#1a1210', r() < 0.6); }),
  emma: (x, W, H) => photo(x, W, H, () => { x.fillStyle = grad(x, 0, H, '#7a6a60', '#2a2020'); x.fillRect(0, 0, W, H); face(x, W / 2, H * 0.42, H * 0.3, '#1a1210', true); }),
  couple: (x, W, H) => photo(x, W, H, () => { x.fillStyle = grad(x, 0, H, '#8a8070', '#3a3430'); x.fillRect(0, 0, W, H); face(x, W * 0.36, H * 0.4, H * 0.26, '#1a1210'); face(x, W * 0.64, H * 0.48, H * 0.24, '#1a1210', true); }),
  slideBoy: (x, W, H, r) => photo(x, W, H, () => { seaside(x, W, H, r); person(x, W * 0.45, H * 0.95, H * 0.5, '#b04a30'); face(x, W * 0.45, H * 0.52, H * 0.09, '#3a2414'); x.fillStyle = '#b04a30'; x.fillRect(W * 0.45 - H * 0.1, H * 0.62, H * 0.2, H * 0.2); }),
  slideSign: (x, W, H, r) => photo(x, W, H, () => { seaside(x, W, H, r); x.fillStyle = '#f4ecd8'; x.fillRect(W * 0.25, H * 0.25, W * 0.5, H * 0.25); label(x, 'WELCOME TO', W / 2, H * 0.31, H * 0.06, '#1d4f7a'); label(x, 'SHELL BEACH', W / 2, H * 0.42, H * 0.1, '#b3261e'); }),
  slideBoat: (x, W, H, r) => photo(x, W, H, () => { seaside(x, W, H, r, { umbrella: false }); x.fillStyle = '#eee'; x.beginPath(); x.moveTo(W * 0.2, H * 0.7); x.lineTo(W * 0.8, H * 0.7); x.lineTo(W * 0.7, H * 0.85); x.lineTo(W * 0.3, H * 0.85); x.fill(); person(x, W * 0.42, H * 0.72, H * 0.4, '#345'); person(x, W * 0.58, H * 0.72, H * 0.38, '#753', true); }),
  slideFamily: (x, W, H, r) => photo(x, W, H, () => { seaside(x, W, H, r); person(x, W * 0.35, H, H * 0.7, '#345'); person(x, W * 0.65, H, H * 0.65, '#a54'); person(x, W * 0.5, H, H * 0.42, '#c93'); }),
  slideMother: (x, W, H, r) => photo(x, W, H, () => { seaside(x, W, H, r); face(x, W / 2, H * 0.45, H * 0.32, '#5a3a20', true); }),
  slideScar: (x, W, H, r) => photo(x, W, H, () => { seaside(x, W, H, r); person(x, W * 0.5, H * 1.1, H * 0.9, '#467'); x.fillStyle = '#d8a888'; x.fillRect(W * 0.5 + H * 0.15, H * 0.5, H * 0.1, H * 0.4); x.fillStyle = '#a33'; x.beginPath(); x.ellipse(W * 0.5 + H * 0.2, H * 0.68, H * 0.035, H * 0.09, 0.3, 0, 7); x.fill(); }),
  map: (x, W, H, r) => {
    paper(x, W, H, '#d9d2bc'); x.lineWidth = 12; x.lineCap = 'round';
    const L = [['#2a5aa8', [[0.1, 0.2], [0.4, 0.2], [0.5, 0.5], [0.8, 0.5], [0.9, 0.8]]], ['#2a8a4a', [[0.15, 0.85], [0.3, 0.6], [0.5, 0.5], [0.6, 0.25], [0.85, 0.15]]], ['#b33', [[0.5, 0.95], [0.5, 0.5], [0.2, 0.45]]]];
    for (const [c, p] of L) { x.strokeStyle = c; x.beginPath(); p.forEach(([a, b]) => x.lineTo(a * W, b * H)); x.stroke(); for (const [a, b] of p) { x.fillStyle = '#fff'; x.strokeStyle = '#222'; x.lineWidth = 4; x.beginPath(); x.arc(a * W, b * H, 10, 0, 7); x.fill(); x.stroke(); x.lineWidth = 12; } }
    label(x, 'SHELL BEACH', W * 0.82, H * 0.07, H * 0.06, '#1a5a2a', SANS); label(x, 'CITY TRANSIT', W * 0.2, H * 0.08, H * 0.05, '#333', SANS);
  },
  citymap: (x, W, H, r) => { paper(x, W, H); x.strokeStyle = 'rgba(60,50,40,.5)'; x.lineWidth = 2; for (let i = 0; i < 30; i++) { x.beginPath(); const a = r() * W; x.moveTo(a, 0); x.lineTo(a + (r() - 0.5) * 80, H); x.stroke(); x.beginPath(); const b = r() * H; x.moveTo(0, b); x.lineTo(W, b + (r() - 0.5) * 80); x.stroke(); } x.strokeStyle = '#a22'; x.lineWidth = 5; for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(r() * W, r() * H, 20 + r() * 30, 0, 7); x.stroke(); } },
  board: (x, W, H, r) => { x.fillStyle = '#6a5038'; x.fillRect(0, 0, W, H); grime(x, W, H, 1); const P = []; for (let i = 0; i < 12; i++) { const px = W * (0.08 + (i % 6) * 0.16), py = H * (0.12 + Math.floor(i / 6) * 0.45) + r() * 20; x.fillStyle = i % 3 ? '#ddd6c4' : '#555'; x.fillRect(px, py, W * 0.1, H * 0.28); P.push([px + W * 0.05, py + 8]); } x.strokeStyle = '#b22'; x.lineWidth = 3; x.beginPath(); for (let i = 0; i < 12; i++) x.lineTo(...P[(i * 5) % 12]); x.stroke(); },
  chalk: (x, W, H, r) => { x.fillStyle = '#1e2a24'; x.fillRect(0, 0, W, H); grime(x, W, H, 0.6); x.strokeStyle = 'rgba(230,230,220,.7)'; x.lineWidth = 4; spiral(x, W * 0.25, H / 2, H * 0.35, 5, 2, r); label(x, 'KNOW THYSELF', W * 0.68, H * 0.35, H * 0.1, '#ddd', SANS); label(x, 'Never talk to strangers', W * 0.68, H * 0.6, H * 0.07, '#ccc', SANS); },
  painting: (x, W, H, r) => { x.fillStyle = grad(x, 0, H, `hsl(${r() * 60 + 10},30%,25%)`, '#1a1410'); x.fillRect(0, 0, W, H); for (let i = 0; i < 8; i++) { x.fillStyle = `hsla(${r() * 360},25%,${20 + r() * 30}%,.5)`; x.beginPath(); x.ellipse(r() * W, r() * H, W * 0.3 * r(), H * 0.3 * r(), r() * 3, 0, 7); x.fill(); } },
  neptune: (x, W, H, r) => { x.fillStyle = grad(x, 0, H, '#0c4a5a', '#06202c'); x.fillRect(0, 0, W, H); x.fillStyle = '#3a9a6a'; x.beginPath(); x.arc(W / 2, H * 0.5, H * 0.28, 0, 7); x.fill(); x.fillStyle = '#e8c040'; x.beginPath(); x.moveTo(W * 0.38, H * 0.3); for (let i = 0; i <= 6; i++) x.lineTo(W * (0.38 + i * 0.04), H * (i % 2 ? 0.22 : 0.1)); x.lineTo(W * 0.62, H * 0.3); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(W * 0.45, H * 0.45, 14, 0, 7); x.arc(W * 0.55, H * 0.45, 14, 0, 7); x.fill(); label(x, "NEPTUNE'S KINGDOM", W / 2, H * 0.9, H * 0.1, '#f0d070'); },
  clock: (x, W, H) => { x.fillStyle = '#d8d0b8'; x.beginPath(); x.arc(W / 2, H / 2, W * 0.48, 0, 7); x.fill(); x.strokeStyle = '#111'; x.lineWidth = W * 0.03; x.stroke(); for (let i = 0; i < 60; i++) { const a = i / 60 * 6.283, l = i % 5 ? 0.42 : 0.37; x.lineWidth = i % 5 ? 2 : W * 0.015; x.beginPath(); x.moveTo(W / 2 + Math.cos(a) * W * l, H / 2 + Math.sin(a) * W * l); x.lineTo(W / 2 + Math.cos(a) * W * 0.45, H / 2 + Math.sin(a) * W * 0.45); x.stroke(); } },
  stars: (x, W, H, r) => { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(255,255,255,${r()})`; const s = r() * 2.5; x.fillRect(r() * W, r() * H, s, s); } },
  window: (x, W, H, r) => { x.fillStyle = '#0a0e12'; x.fillRect(0, 0, W, H); for (let i = 0; i < 160; i++) { x.fillStyle = `rgba(255,${180 + r() * 60},${90 + r() * 80},${0.2 + r() * 0.6})`; x.fillRect(Math.floor(r() * 32) * W / 32, H * 0.2 + Math.floor(r() * 20) * H / 25, W / 60, H / 40); } },
  fire: (x, W, H, r) => { x.fillStyle = grad(x, 0, H, '#100404', '#501008', '#c04a10'); x.fillRect(0, 0, W, H); x.fillStyle = '#0a0504'; x.fillRect(W * 0.3, H * 0.45, W * 0.4, H * 0.4); x.beginPath(); x.moveTo(W * 0.25, H * 0.47); x.lineTo(W / 2, H * 0.25); x.lineTo(W * 0.75, H * 0.47); x.fill(); x.globalCompositeOperation = 'lighter'; for (let i = 0; i < 70; i++) { const px = W * (0.25 + r() * 0.5), py = H * (0.3 + r() * 0.55), s = 20 + r() * 60, g = x.createRadialGradient(px, py, 0, px, py, s); g.addColorStop(0, 'rgba(255,170,60,.7)'); g.addColorStop(1, 'rgba(255,60,0,0)'); x.fillStyle = g; x.fillRect(px - s, py - s, s * 2, s * 2); } x.globalCompositeOperation = 'source-over'; },
  ferry: (x, W, H, r) => { x.fillStyle = grad(x, 0, H, '#05070c', '#101828', '#05080c'); x.fillRect(0, 0, W, H); x.fillStyle = '#1a1c22'; x.fillRect(W * 0.2, H * 0.5, W * 0.6, H * 0.12); x.fillRect(W * 0.28, H * 0.4, W * 0.44, H * 0.1); x.fillRect(W * 0.36, H * 0.32, W * 0.28, H * 0.08); x.fillRect(W * 0.48, H * 0.2, W * 0.04, H * 0.12); for (let i = 0; i < 160; i++) { const row = Math.floor(r() * 3), px = W * (0.22 + row * 0.08 + r() * (0.56 - row * 0.16)), py = H * (0.55 - row * 0.09); x.fillStyle = '#ffd890'; x.fillRect(px, py, 5, 7); x.fillStyle = 'rgba(255,200,120,.25)'; x.fillRect(px, H * 0.64 + r() * H * 0.25, 4, 10); } },
  knife: (x, W, H, r) => { x.fillStyle = grad(x, 0, H, '#200', '#600', '#100'); x.fillRect(0, 0, W, H); x.strokeStyle = 'rgba(255,220,200,.8)'; x.lineWidth = 10; spiral(x, W / 2, H / 2, H * 0.4, 5, 6, r); x.fillStyle = '#ddd'; x.beginPath(); x.moveTo(W * 0.3, H * 0.8); x.quadraticCurveTo(W * 0.6, H * 0.6, W * 0.75, H * 0.15); x.quadraticCurveTo(W * 0.55, H * 0.5, W * 0.28, H * 0.72); x.fill(); },
  shadowKiss: (x, W, H) => { x.fillStyle = grad(x, 0, H, '#c8a070', '#402818'); x.fillRect(0, 0, W, H); x.fillStyle = 'rgba(255,240,200,.5)'; x.fillRect(W * 0.3, H * 0.1, W * 0.4, H * 0.8); person(x, W * 0.46, H * 1.05, H * 0.85, '#0a0604'); person(x, W * 0.55, H * 1.05, H * 0.78, '#0a0604'); },
  cardback: (...a) => PICTURES.letter(...a), directory: (...a) => PICTURES.news(...a), slideBook: (...a) => PICTURES.slideBoy(...a), may: (...a) => PICTURES.portrait(...a),
  dark: (x, W, H, r) => { x.fillStyle = '#050608'; x.fillRect(0, 0, W, H); for (let i = 0; i < 9; i++) person(x, W * (0.1 + i * 0.1), H * (0.9 + r() * 0.1), H * (0.5 + r() * 0.2), '#000', true); x.globalCompositeOperation = 'destination-over'; x.fillStyle = grad(x, 0, H, '#1a2430', '#4a5a68'); x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'source-over'; },
  tank: (x, W, H, r) => { x.fillStyle = grad(x, 0, H, '#2a9aa8', '#0c4a60', '#062430'); x.fillRect(0, 0, W, H); x.fillStyle = 'rgba(180,255,240,.08)'; for (let i = 0; i < 8; i++) { const a = r() * W; x.beginPath(); x.moveTo(a, 0); x.lineTo(a + 40, 0); x.lineTo(a + 120, H); x.lineTo(a + 20, H); x.fill(); } x.fillStyle = '#8a7a58'; x.fillRect(0, H * 0.9, W, H * 0.1); x.strokeStyle = '#2a6a3a'; x.lineWidth = 8; for (let i = 0; i < 12; i++) { const a = r() * W; x.beginPath(); x.moveTo(a, H); x.bezierCurveTo(a + 30, H * 0.8, a - 30, H * 0.7, a + 10, H * (0.4 + r() * 0.3)); x.stroke(); } },
};

export function pictureCanvas(kind, aspect = 1.5, seed = 1, px = 512) {
  const W = aspect >= 1 ? px : Math.round(px * aspect), H = aspect >= 1 ? Math.round(px / aspect) : px;
  const [c, x] = canvas(Math.max(8, W), Math.max(8, H));
  (typeof kind === 'function' ? kind : PICTURES[String(kind).split('#')[0]] || PICTURES.painting)(x, c.width, c.height, rng(seed));
  return c;
}

// Image files standing in for painted pictures, filled in by story/content.js.
export const IMAGES = {};
// `kind` may carry a variant as 'kind#2'. An entry is a path, a list of paths chosen by seed, or
// { src, tall, wide, seen, over, fit } where tall and wide suit the frame and seen is what a vision shows.
export function imageFor(kind, seed = 1, aspect = 0, vision = false) {
  if (typeof kind !== 'string') return null;
  const [name, pick] = kind.split('#'), e = IMAGES[name]; if (!e) return null;
  const src = (vision && pick === undefined && e.seen) || (aspect && aspect < 1 && e.tall) || (aspect >= 1 && e.wide) || e.src || e.wide || e.tall || e.seen || e, list = Array.isArray(src) ? src : [src];
  return { src: list[Math.abs(Math.floor(pick !== undefined ? +pick : seed)) % list.length], over: e.over, fit: e.fit };
}
// Draws a decoded image to cover the frame, or whole inside it with fit 'contain'.
export function imageCanvas(img, aspect, seed, px, over, fit) {
  const W = aspect >= 1 ? px : Math.round(px * aspect), H = aspect >= 1 ? Math.round(px / aspect) : px;
  const [c, x] = canvas(Math.max(8, W), Math.max(8, H));
  const iw = img.width, ih = img.height, k = (fit === 'contain' ? Math.min : Math.max)(c.width / iw, c.height / ih);
  if (fit === 'contain') { x.fillStyle = '#d8ccb0'; x.fillRect(0, 0, c.width, c.height); }
  x.imageSmoothingQuality = 'high';
  if (fit === 'stretch') x.drawImage(img, 0, 0, c.width, c.height); else x.drawImage(img, (c.width - iw * k) / 2, (c.height - ih * k) / 2, iw * k, ih * k);
  over?.(x, c.width, c.height, rng(seed));
  return c;
}
