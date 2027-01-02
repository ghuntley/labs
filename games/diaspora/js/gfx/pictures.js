// The images the orphan finds in the Konishi library, painted into one atlas.
import * as THREE from './three.js';
import { rng } from '../util.js';

const W = 320, H = 228, COLS = 4, ROWS = 3;
let atlas;
export const pictureCell = i => [(i % COLS) / COLS, 1 - (Math.floor(i / COLS) + 1) / ROWS, 1 / COLS, 1 / ROWS];

export function pictures() {
  if (atlas) return atlas;
  const cv = document.createElement('canvas'); cv.width = W * COLS; cv.height = H * ROWS;
  const x = cv.getContext('2d'), r = rng(5);
  const sky = (a, b, c) => { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, a); g.addColorStop(0.6, b); g.addColorStop(1, c || b); x.fillStyle = g; x.fillRect(0, 0, W, H); };
  const disc = (cx, cy, rad, c, sx = 1, sy = 1) => { x.fillStyle = c; x.beginPath(); x.ellipse(cx, cy, rad * sx, rad * sy, 0, 0, 6.3); x.fill(); };
  const orb = (cx, cy, rad, a, b) => { const g = x.createRadialGradient(cx - rad * 0.35, cy - rad * 0.35, rad * 0.05, cx, cy, rad); g.addColorStop(0, a); g.addColorStop(1, b); disc(cx, cy, rad, g); };
  const poly = (pts, c) => { x.fillStyle = c; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.fill(); };
  const stroke = (pts, c, w) => { x.strokeStyle = c; x.lineWidth = w; x.lineCap = x.lineJoin = 'round'; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); };
  const stars = n => { for (let i = 0; i < n; i++) disc(r() * W, r() * H, r() * 1.3 + 0.3, `rgba(255,255,255,${r()})`); };
  const grass = (y, c) => { for (let i = 0; i < 160; i++) { const px = r() * W, py = y + r() * (H - y); stroke([[px, py], [px + r.range(-4, 6), py - r.range(5, 14)]], c, 1.5); } };
  const beast = (cx, cy, s, c, mane) => {
    x.save(); x.translate(cx, cy); x.scale(s, s);
    for (const [lx, a] of [[-30, -0.5], [-22, 0.4], [22, -0.6], [30, 0.5]]) stroke([[lx, 5], [lx + a * 20, 22], [lx + a * 34, 36]], c, 8);
    disc(0, 0, 40, c, 1, 0.42); stroke([[-38, -4], [-58, -14], [-66, -4]], c, 4);
    if (mane) disc(40, -10, 20, mane); disc(48, -10, 12, c); disc(58, -6, 7, c, 1.2, 0.8); x.restore();
  };
  const face = (cx, cy, s, a, b, eye) => {
    orb(cx, cy + 70 * s, 60 * s, a, b); orb(cx, cy, 34 * s, a, b);
    disc(cx - 12 * s, cy - 4 * s, 4 * s, eye); disc(cx + 12 * s, cy - 4 * s, 4 * s, eye); stroke([[cx - 10 * s, cy + 14 * s], [cx, cy + 18 * s], [cx + 10 * s, cy + 14 * s]], eye, 3 * s);
  };
  const draw = [
    () => { // a lion
      sky('#e8a050', '#f0c880', '#a07030'); disc(250, 60, 30, '#fff0c0');
      for (let i = 0; i < 70; i++) { const a = r() * 6.28, d = r.range(50, 88); orb(160 + Math.cos(a) * d, 118 + Math.sin(a) * d, r.range(16, 28), '#a0602a', '#4a2410'); }
      orb(160, 122, 58, '#e8b070', '#a06a30'); disc(122, 76, 14, '#b07a40'); disc(198, 76, 14, '#b07a40');
      disc(146, 146, 20, '#f0d8b0'); disc(174, 146, 20, '#f0d8b0'); poly([[146, 124], [174, 124], [160, 140]], '#3a1c14');
      stroke([[160, 140], [160, 154], [146, 162]], '#3a1c14', 3); stroke([[160, 154], [174, 162]], '#3a1c14', 3);
      for (const s of [-1, 1]) { disc(160 + s * 22, 108, 9, '#f0c030', 1.2, 0.8); disc(160 + s * 22, 108, 4.5, '#100804'); stroke([[160 + s * 10, 98], [160 + s * 34, 96]], '#6a3a18', 4); }
    },
    () => { // circles
      sky('#101830', '#203050'); orb(70, 70, 40, '#fff8c0', '#f08020'); orb(230, 150, 50, '#80c0ff', '#102060');
      x.strokeStyle = '#e0d0a0'; x.lineWidth = 5; x.beginPath(); x.ellipse(230, 150, 80, 16, -0.3, 0, 6.3); x.stroke();
      disc(240, 55, 40, '#f8f4f0', 1.3, 0.7); orb(240, 55, 22, '#60c080', '#104030'); disc(240, 55, 10, '#000'); disc(234, 49, 4, '#fff');
      orb(80, 170, 32, '#ff8060', '#800810'); stroke([[80, 140], [86, 124]], '#503010', 5); disc(98, 130, 12, '#40a030', 1, 0.5);
    },
    () => { sky('#302040', '#604060'); face(70, 100, 1, '#e8b090', '#8a5038', '#201008'); face(160, 90, 1.1, '#e0e8f0', '#505860', '#40c0ff'); face(250, 100, 1, '#c0ffff', '#2080c0', '#ffffff'); },
    () => { // Mars
      sky('#c08050', '#e0a070', '#803018'); for (let i = 0; i < 6; i++) disc(i * 70, 190 + (i % 2) * 15, 90, i % 2 ? '#a04820' : '#b85a28', 1, 0.4);
      disc(60, 150, 70, '#f0e8e0', 1.4, 0.2); for (let i = 0; i < 50; i++) disc(200 + r.range(-90, 90), 110 + r.range(-50, 50), r.range(15, 40), 'rgba(210,120,70,.18)');
    },
    () => { sky('#02040c', '#060c1c'); stars(80); orb(130, 120, 80, '#c0f4f4', '#3a8a98'); x.strokeStyle = 'rgba(200,230,240,.5)'; x.lineWidth = 2; x.beginPath(); x.ellipse(130, 120, 20, 120, 0.2, 0, 6.3); x.stroke();
      for (let i = 0; i < 6; i++) { const px = 290 - i * 16, py = 30 + i * 12; stroke([[px, py], [px + 30, py - 22]], 'rgba(180,220,255,.4)', 5); disc(px, py, 4 - i * 0.4, '#fff'); } },
    () => { // the Moon
      sky('#000', '#050508'); stars(60); orb(250, 50, 22, '#80c0ff', '#103070'); x.fillStyle = '#808084'; x.fillRect(0, 150, W, 80);
      for (let i = 0; i < 12; i++) disc(r() * W, 160 + r() * 60, r.range(6, 20), '#606064', 1.6, 0.4);
      x.fillStyle = '#e8e8e8'; x.fillRect(120, 90, 40, 50); x.fillRect(122, 140, 15, 36); x.fillRect(143, 140, 15, 36); x.fillRect(106, 94, 14, 40); x.fillRect(160, 94, 14, 40); disc(140, 76, 20, '#f0f0f0'); orb(142, 78, 13, '#ffe080', '#806010');
      disc(230, 200, 16, '#404044', 0.6, 1); for (let i = 0; i < 5; i++) stroke([[222, 190 + i * 5], [238, 190 + i * 5]], '#707074', 2);
    },
    () => { // the chase
      sky('#70a0d0', '#f0d8a0', '#b08840'); x.fillStyle = '#b89048'; x.fillRect(0, 130, W, 100); grass(140, '#806020');
      for (let i = 0; i < 30; i++) disc(r.range(20, 160), r.range(150, 190), r.range(10, 30), 'rgba(230,200,150,.25)');
      beast(120, 160, 0.9, '#c08840', '#6a3a18'); beast(240, 140, 0.6, '#806040'); beast(270, 175, 0.55, '#705030');
      for (let i = 0; i < 9; i++) { const px = 60 + r() * 200, py = 20 + r() * 60; stroke([[px - 8, py - 3], [px, py + 2], [px + 8, py - 3]], '#202028', 2); }
    },
    () => { sky('#102040', '#4060a0', '#203040'); for (let i = 0; i < 5; i++) poly([[i * 80 - 40, 228], [i * 80 + 20, 80 + r() * 60], [i * 80 + 90, 228]], `hsl(220,30%,${20 + i * 6}%)`); },
    () => { sky('#000810', '#002030'); for (let i = 0; i < 12; i++) { x.strokeStyle = `hsla(${160 + i * 10},80%,60%,.6)`; x.lineWidth = 3; x.beginPath(); for (let k = 0; k <= W; k += 8) x.lineTo(k, 114 + Math.sin(k * 0.03 + i * 0.5) * (20 + i * 6)); x.stroke(); } },
    () => { sky('#200818', '#601830'); for (let i = 0; i < 40; i++) orb(r() * W, r() * H, r.range(5, 25), '#ffc0a0', '#a02040'); },
    () => { sky('#082010', '#206030'); for (let i = 0; i < 14; i++) { const px = r() * W; stroke([[px, 228], [px + r.range(-20, 20), 60]], '#302010', 8); disc(px, 70 + r() * 40, 40, `hsl(${100 + r() * 50},50%,${20 + r() * 20}%)`); } },
    () => { sky('#080818', '#181838'); for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) { x.fillStyle = `hsla(${(i + j) * 25},70%,${30 + r() * 30}%,.8)`; x.fillRect(i * 40 + 4, j * 38 + 4, 32, 30); } },
  ];
  draw.forEach((f, i) => { x.save(); x.translate((i % COLS) * W, Math.floor(i / COLS) * H); x.beginPath(); x.rect(0, 0, W, H); x.clip(); f(); x.restore(); });
  atlas = new THREE.CanvasTexture(cv); atlas.colorSpace = THREE.SRGBColorSpace;
  return atlas;
}
