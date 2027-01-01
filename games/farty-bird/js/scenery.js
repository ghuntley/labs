// Four increasingly inappropriate places to break wind.
import { INK, TAU, canvas, circle, ellipse, rrect, poly, line, star } from './paint.js';
import { rng } from './course.js';
import { T } from './tuning.js';

export const THEMES = [
  { sky: ['#3fb4f2', '#8fdcff', '#e4f8ff'], far: '#a9dcef', gas: ['#d9f27a', '#a8d84a', '#f4ffc4'], ground: '#7ccf4a', groundDark: '#4f9e3a', dirt: '#b9773f', dirtDark: '#8f5530', accent: '#ff5d5d', hud: '#fff6d8', fog: 'rgba(255,255,255,0.35)' },
  { sky: ['#7d6be0', '#f59ac0', '#ffd9a8'], far: '#e7a6c8', gas: ['#d4f27a', '#9fd14a', '#f4ffc4'], ground: '#69c27a', groundDark: '#3f9a62', dirt: '#e9d3b4', dirtDark: '#c9a98a', accent: '#ffcf33', hud: '#fff0f6', fog: 'rgba(255,220,200,0.35)' },
  { sky: ['#1c0f2e', '#3d1745', '#6e2347'], far: '#4a1d4f', gas: ['#d4f27a', '#9fd14a', '#f4ffc4'], ground: '#b5652e', groundDark: '#7d3f22', dirt: '#5a2a22', dirtDark: '#3d1a1c', accent: '#ffc94d', hud: '#ffe9b8', fog: 'rgba(255,180,120,0.12)' },
  { sky: ['#070a24', '#141a4a', '#2c2a6e'], far: '#262c66', gas: ['#c8ff7a', '#7fe05a', '#f0ffd0'], ground: '#c9cbe0', groundDark: '#9497b8', dirt: '#7d80a6', dirtDark: '#5d6088', accent: '#7ef9ff', hud: '#e6f4ff', fog: 'rgba(120,140,255,0.15)' },
];

const TILE = 1600, LH = 760; // layer tile; bottom of tile sits at ground level

// `from` is the highest painted row; cropping empty sky saves fill cost.
function layer(scale, draw, from = 0) {
  const h = LH - from, cv = canvas(TILE * scale, h * scale), c = cv.getContext('2d');
  c.scale(scale, scale); c.translate(0, -from);
  // Draw wrapped copies so tiles loop seamlessly.
  const wrap = (x, w, fn) => { fn(x); if (x < w) fn(x + TILE); if (x > TILE - w) fn(x - TILE); };
  draw(c, wrap);
  return { cv, from, h };
}
const CROP = [[120, 490, 630], [140, 490, 610], [220, 0, 650], [0, 530, 640]];

function hills(c, base, amp, col, seed, freq = 3) {
  const r = rng(seed), ph = [r() * 6, r() * 6, r() * 6];
  c.beginPath(); c.moveTo(0, LH);
  for (let x = 0; x <= TILE; x += 16) {
    const u = (x / TILE) * TAU;
    c.lineTo(x, base - amp * (0.55 * Math.sin(u * freq + ph[0]) + 0.3 * Math.sin(u * (freq * 2 + 1) + ph[1]) + 0.15 * Math.sin(u * 7 + ph[2])));
  }
  c.lineTo(TILE, LH); c.closePath(); c.fillStyle = col; c.fill();
}
function cloud(c, x, y, s, col = '#fff', under = 'rgba(160,200,240,0.5)') {
  const puffs = [[-50, 8, 26], [-22, -8, 34], [14, -14, 38], [48, 4, 28], [0, 12, 30]];
  c.fillStyle = col;
  for (const [a, b, r] of puffs) { circle(c, x + a * s, y + b * s, r * s); c.fill(); }
  c.fillStyle = under;
  ellipse(c, x, y + 26 * s, 62 * s, 10 * s); c.fill();
}
function tree(c, x, y, s, col, dark, trunk = '#8a5a3c') {
  c.fillStyle = trunk; c.fillRect(x - 6 * s, y - 50 * s, 12 * s, 52 * s);
  c.fillStyle = dark;
  for (const [a, b, r] of [[-22, -62, 26], [22, -62, 26], [0, -88, 32]]) { circle(c, x + a * s, y + b * s, r * s); c.fill(); }
  c.fillStyle = col;
  for (const [a, b, r] of [[-24, -68, 21], [18, -68, 21], [-3, -94, 27]]) { circle(c, x + a * s, y + b * s, r * s); c.fill(); }
}

const BUILDERS = [
  // ---------- Bean County Fair ----------
  {
    far(c, wrap) {
      const r = rng(11);
      for (let i = 0; i < 7; i++) { const x = r() * TILE, y = 180 + r() * 260, s = 0.6 + r() * 0.8; wrap(x, 120, X => cloud(c, X, y, s, 'rgba(255,255,255,0.92)')); }
      hills(c, 560, 70, '#b5e3e0', 3, 2);
      hills(c, 610, 50, '#a4dcb8', 5, 3);
    },
    mid(c, wrap) {
      hills(c, 650, 34, '#8fd18a', 8, 4);
      // patchwork fields
      c.save(); c.globalAlpha = 0.5;
      for (let i = 0; i < 10; i++) { c.fillStyle = i % 2 ? '#c9e58a' : '#f2dc8a'; poly(c, [i * 160, 700, i * 160 + 150, 690, i * 160 + 190, 760, i * 160 + 20, 760]); c.fill(); }
      c.restore();
      // barn + silo
      wrap(300, 200, x => {
        c.fillStyle = '#c8d3dc'; c.fillRect(x + 90, 520, 54, 180);
        c.fillStyle = '#aab7c4'; c.fillRect(x + 124, 520, 20, 180);
        c.beginPath(); c.arc(x + 117, 522, 27, Math.PI, 0); c.fillStyle = '#8fa0b3'; c.fill();
        poly(c, [x - 80, 700, x - 80, 600, x - 50, 560, x, 540, x + 50, 560, x + 80, 600, x + 80, 700]); c.fillStyle = '#e07a6a'; c.fill();
        c.fillStyle = '#c9655a'; c.fillRect(x + 40, 590, 40, 110);
        c.beginPath(); c.moveTo(x - 88, 604); c.lineTo(x - 54, 556); c.lineTo(x, 534); c.lineTo(x + 54, 556); c.lineTo(x + 88, 604);
        c.strokeStyle = '#fff4e6'; c.lineWidth = 9; c.lineJoin = 'round'; c.stroke();
        c.fillStyle = '#b5524c'; c.fillRect(x - 28, 630, 56, 70);
        c.strokeStyle = '#fff4e6'; c.lineWidth = 5; c.strokeRect(x - 28, 630, 56, 70);
        line(c, x - 28, 630, x + 28, 700, 5, '#fff4e6'); line(c, x + 28, 630, x - 28, 700, 5, '#fff4e6');
        circle(c, x, 590, 14); c.fillStyle = '#fff4e6'; c.fill();
      });
      // striped fair tents
      for (const [tx, col] of [[820, '#ff9aa2'], [1010, '#8ec5ff'], [1420, '#ffd27f']]) wrap(tx, 120, x => {
        c.fillStyle = '#fff6ea'; c.fillRect(x - 60, 630, 120, 90);
        for (let i = 0; i < 6; i++) {
          c.fillStyle = i % 2 ? '#fff6ea' : col;
          c.fillRect(x - 60 + i * 20, 630, 20, 90);
          poly(c, [x, 560, x - 75 + i * 25, 635, x - 50 + i * 25, 635]); c.fill();
        }
        line(c, x, 562, x, 535, 3, '#a08070'); poly(c, [x, 535, x + 22, 542, x, 549]); c.fillStyle = col; c.fill();
        c.fillStyle = 'rgba(120,70,80,0.35)'; poly(c, [x - 16, 720, x, 670, x + 16, 720]); c.fill();
      });
      const r = rng(4);
      for (let i = 0; i < 9; i++) { const x = 80 + i * 175 + r() * 60; if (Math.abs(x - 320) > 150) wrap(x, 60, X => tree(c, X, 715, 0.8 + (i % 3) * 0.15, '#7cc576', '#62ad68')); }
    },
    near(c, wrap) {
      hills(c, 715, 14, '#74c25e', 21, 5);
      // fence
      c.fillStyle = '#f3e2c0';
      c.fillRect(0, 712, TILE, 7); c.fillRect(0, 730, TILE, 7);
      for (let x = 10; x < TILE; x += 50) { rrect(c, x, 700, 11, 60, 4); c.fill(); }
      // hay bales and a cow
      for (const hx of [180, 250, 1100]) wrap(hx, 50, x => {
        circle(c, x, 728, 32); c.fillStyle = '#f0c75e'; c.fill();
        c.strokeStyle = '#d6a43e'; c.lineWidth = 4; c.beginPath();
        for (let a = 0; a < 16; a += 0.3) c.lineTo(x + Math.cos(a) * a * 1.8, 728 + Math.sin(a) * a * 1.8); c.stroke();
      });
      for (const cx of [640, 1380]) wrap(cx, 80, x => cow(c, x, 752));
      // bunting
      for (let k = 0; k < 4; k++) {
        const x0 = k * 400;
        c.strokeStyle = 'rgba(120,80,60,0.5)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x0, 640); c.quadraticCurveTo(x0 + 200, 690, x0 + 400, 640); c.stroke();
        line(c, x0, 636, x0, 760, 5, '#c9a27a');
        for (let i = 1; i < 10; i++) {
          const u = i / 10, x = x0 + 400 * u, y = 640 + 100 * u * (1 - u);
          poly(c, [x - 11, y, x + 11, y, x, y + 22]); c.fillStyle = ['#ff8a80', '#ffd166', '#8ecae6', '#b5e48c'][i % 4]; c.fill();
        }
      }
    },
  },
  // ---------- Royal Garden Party ----------
  {
    far(c, wrap) {
      const r = rng(12);
      for (let i = 0; i < 6; i++) { const x = r() * TILE, y = 200 + r() * 220, s = 0.7 + r() * 0.7; wrap(x, 120, X => cloud(c, X, y, s, 'rgba(255,226,236,0.85)', 'rgba(240,150,190,0.35)')); }
      // palace
      wrap(560, 420, x => {
        const col = '#d99ac4', dk = '#c585b6', roof = '#a98ad6';
        c.fillStyle = col; c.fillRect(x - 300, 520, 600, 240);
        c.fillStyle = dk; c.fillRect(x - 300, 520, 600, 14);
        for (const [o, h, w] of [[-300, 150, 70], [300, 150, 70], [-150, 110, 54], [150, 110, 54], [0, 200, 120]]) {
          c.fillStyle = col; c.fillRect(x + o - w / 2, 560 - h, w, 400);
          if (o === 0) { c.beginPath(); c.arc(x, 362, 64, Math.PI, 0); c.fillStyle = roof; c.fill(); line(c, x, 300, x, 250, 5, roof); poly(c, [x, 250, x + 40, 262, x, 274]); c.fillStyle = '#ffd27f'; c.fill(); }
          else { poly(c, [x + o - w / 2 - 8, 562 - h, x + o, 562 - h - w * 1.2, x + o + w / 2 + 8, 562 - h]); c.fillStyle = roof; c.fill(); }
        }
        c.fillStyle = '#ffe2b8';
        for (let i = -6; i <= 6; i++) for (let j = 0; j < 2; j++) { rrect(c, x + i * 44 - 9, 560 + j * 60, 18, 34, 9); c.fill(); }
        for (let j = 0; j < 3; j++) { rrect(c, x - 12, 390 + j * 50, 24, 34, 12); c.fill(); }
      });
      hills(c, 680, 30, '#c7a3d6', 9, 3);
    },
    mid(c, wrap) {
      hills(c, 690, 16, '#9fc7a8', 2, 4);
      for (let i = 0; i < 8; i++) wrap(100 + i * 200, 80, x => {
        if (i % 2) { // cypress
          ellipse(c, x, 610, 30, 110); c.fillStyle = '#6fae8e'; c.fill();
          ellipse(c, x - 8, 600, 16, 90); c.fillStyle = '#86c29c'; c.fill();
        } else { // topiary balls
          c.fillStyle = '#a58a8a'; c.fillRect(x - 5, 560, 10, 160);
          [[670, 38], [605, 29], [555, 20]].forEach(([y, r]) => { circle(c, x, y, r); c.fillStyle = '#6fae8e'; c.fill(); circle(c, x - r * 0.2, y - r * 0.2, r * 0.75); c.fillStyle = '#86c29c'; c.fill(); });
        }
      });
      // marquee
      wrap(800, 200, x => {
        c.fillStyle = '#fff1f1'; c.fillRect(x - 130, 610, 260, 120);
        for (let i = 0; i < 8; i++) { poly(c, [x, 530, x - 150 + i * 37.5, 615, x - 112 + i * 37.5, 615]); c.fillStyle = i % 2 ? '#fff1f1' : '#f7a8c4'; c.fill(); }
        for (let i = 0; i < 10; i++) { circle(c, x - 135 + i * 30, 616, 15); c.fillStyle = i % 2 ? '#fff1f1' : '#f7a8c4'; c.fill(); }
      });
    },
    near(c, wrap) {
      // hedge
      c.fillStyle = '#4fa877'; c.fillRect(0, 700, TILE, 60);
      for (let x = 0; x <= TILE; x += 40) { circle(c, x, 704, 26); c.fill(); }
      c.fillStyle = '#63bd84';
      for (let x = 0; x <= TILE; x += 40) { circle(c, x - 4, 700, 18); c.fill(); }
      const r = rng(5);
      for (let i = 0; i < 90; i++) { circle(c, r() * TILE, 700 + r() * 50, 5); c.fillStyle = ['#ffb3cf', '#fff', '#ff8fab'][i % 3]; c.fill(); }
      for (const fx of [400, 1200]) wrap(fx, 100, x => { // fountain
        c.fillStyle = '#f4e6f0';
        rrect(c, x - 80, 725, 160, 40, 10); c.fill();
        c.fillRect(x - 9, 650, 18, 80);
        ellipse(c, x, 680, 46, 11); c.fill(); ellipse(c, x, 648, 26, 8); c.fill();
        c.strokeStyle = 'rgba(190,235,255,0.9)'; c.lineWidth = 4;
        for (const d of [-1, 1]) { c.beginPath(); c.moveTo(x, 640); c.quadraticCurveTo(x + d * 50, 600, x + d * 62, 722); c.stroke(); }
      });
    },
  },
  // ---------- Grand Opera House ----------
  {
    far(c, wrap) {
      // back wall arches and boxes
      for (let i = 0; i < 4; i++) {
        const x = i * 400 + 200;
        c.beginPath(); c.moveTo(x - 150, LH); c.lineTo(x - 150, 380); c.arc(x, 380, 150, Math.PI, 0); c.lineTo(x + 150, LH); c.fillStyle = '#4c1a4c'; c.fill();
        c.strokeStyle = 'rgba(255,200,110,0.28)'; c.lineWidth = 8; c.stroke();
        for (let row = 0; row < 3; row++) {
          const y = 400 + row * 120;
          c.fillStyle = '#2a0f30'; rrect(c, x - 120, y - 60, 240, 90, 40); c.fill();
          for (let k = 0; k < 6; k++) { circle(c, x - 95 + k * 38, y + 6 + ((k * 7 + row) % 3) * 5, 14); c.fillStyle = '#5e2a5c'; c.fill(); ellipse(c, x - 95 + k * 38, y + 30, 20, 16); c.fill(); }
          c.fillStyle = '#7a2c55'; c.fillRect(x - 135, y + 22, 270, 34);
          c.fillStyle = 'rgba(255,200,110,0.5)'; c.fillRect(x - 135, y + 22, 270, 6);
          for (let k = 0; k < 9; k++) { circle(c, x - 120 + k * 30, y + 42, 5); c.fill(); }
        }
      }
    },
    mid(c, wrap) {
      // painted backdrop: a moonlit seascape flat, theatre style
      for (let k = 0; k < 3; k++) {
        c.beginPath(); c.moveTo(0, LH);
        for (let x = 0; x <= TILE; x += 10) c.lineTo(x, 600 + k * 45 + Math.sin((x / TILE) * TAU * 12 + k) * 12);
        c.lineTo(TILE, LH); c.fillStyle = ['#5b3478', '#4a2c6c', '#3a2560'][k]; c.fill();
      }
      // curtains
      for (const cx of [0, 800]) wrap(cx, 200, x => {
        for (const d of [-1, 1]) {
          c.beginPath(); c.moveTo(x, 0); c.lineTo(x + d * 170, 0); c.quadraticCurveTo(x + d * 150, 380, x + d * 40, 520); c.quadraticCurveTo(x + d * 90, 640, x + d * 110, LH); c.lineTo(x, LH); c.closePath();
          c.fillStyle = '#8e1f3f'; c.fill();
          c.strokeStyle = 'rgba(40,0,20,0.35)'; c.lineWidth = 10;
          for (let k = 1; k < 5; k++) { c.beginPath(); c.moveTo(x + d * k * 34, 0); c.quadraticCurveTo(x + d * k * 30, 380, x + d * k * 8, 520); c.quadraticCurveTo(x + d * k * 16, 640, x + d * k * 22, LH); c.stroke(); }
        }
        rrect(c, x - 52, 508, 104, 22, 10); c.fillStyle = '#d9a441'; c.fill();
      });
    },
    near(c, wrap) {
      // footlights glow handled live; orchestra silhouettes
      const r = rng(8);
      for (let i = 0; i < 20; i++) {
        const x = i * 80 + 40, y = 735 + r() * 8;
        c.fillStyle = '#24102a';
        circle(c, x, y - 22, 15); c.fill(); ellipse(c, x, y + 14, 28, 28); c.fill();
        if (i % 4 === 1) { line(c, x + 18, y, x + 34, y - 70, 6, '#24102a'); ellipse(c, x + 22, y - 4, 14, 22); c.fill(); }
        if (i % 4 === 3) { rrect(c, x - 22, y - 62, 44, 26, 3); c.fillStyle = '#3a1c3c'; c.fill(); c.fillStyle = 'rgba(255,230,180,0.35)'; c.fillRect(x - 18, y - 58, 36, 18); }
      }
    },
  },
  // ---------- Moon Cheese Gala ----------
  {
    far(c, wrap) {
      const r = rng(31);
      for (let i = 0; i < 260; i++) {
        const x = r() * TILE, y = r() * LH, s = r();
        c.fillStyle = `rgba(255,255,255,${0.25 + s * 0.7})`;
        circle(c, x, y, 0.6 + s * 1.8); c.fill();
        if (s > 0.96) { star(c, x, y, 1.5, 8, 4); c.fill(); }
      }
      for (const [x, y, rad, col] of [[300, 330, 260, '120,60,200'], [1100, 420, 300, '40,120,200']]) {
        const g = c.createRadialGradient(x, y, 0, x, y, rad);
        g.addColorStop(0, `rgba(${col},0.35)`); g.addColorStop(1, `rgba(${col},0)`);
        c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      // ringed planet
      const px = 1180, py = 330;
      c.save(); c.translate(px, py); c.rotate(-0.3);
      c.strokeStyle = 'rgba(255,200,160,0.5)'; c.lineWidth = 10; c.beginPath(); c.ellipse(0, 0, 120, 26, 0, Math.PI, TAU); c.stroke();
      circle(c, 0, 0, 66); c.fillStyle = '#e58fb1'; c.fill();
      c.save(); c.clip(); c.fillStyle = '#c56fa6'; for (let i = -3; i < 4; i++) c.fillRect(-70, i * 20, 140, 8);
      circle(c, 26, 20, 66); c.fillStyle = 'rgba(30,10,70,0.4)'; c.fill(); c.restore();
      c.strokeStyle = 'rgba(255,210,170,0.8)'; c.beginPath(); c.ellipse(0, 0, 120, 26, 0, 0, Math.PI); c.stroke();
      c.restore();
    },
    mid(c, wrap) {
      hills(c, 640, 50, '#3b3f80', 14, 3);
      // domes
      for (const [dx, s] of [[250, 1], [420, 0.6], [1050, 1.2]]) wrap(dx, 150, x => {
        c.beginPath(); c.arc(x, 700, 100 * s, Math.PI, 0); c.fillStyle = 'rgba(126,249,255,0.16)'; c.fill();
        c.strokeStyle = 'rgba(126,249,255,0.45)'; c.lineWidth = 3; c.stroke();
        c.beginPath(); c.ellipse(x, 700, 45 * s, 100 * s, 0, Math.PI, TAU); c.stroke();
        c.fillStyle = '#565aa0'; c.fillRect(x - 50 * s, 650, 30 * s, 60); c.fillRect(x, 630 + (1 - s) * 40, 40 * s, 90);
        c.fillStyle = '#ffe08a'; for (let k = 0; k < 6; k++) c.fillRect(x - 44 * s + (k % 3) * 9 * s + (k > 2 ? 52 * s : 0), 664 + (k % 2) * 14, 5, 7);
        line(c, x, 700 - 100 * s, x, 660 - 100 * s, 3, '#8a8fd0'); circle(c, x, 658 - 100 * s, 5); c.fillStyle = '#ff7a9a'; c.fill();
      });
      hills(c, 700, 22, '#4b4f94', 4, 5);
    },
    near(c, wrap) {
      hills(c, 728, 12, '#6a6eae', 6, 6);
      const r = rng(77);
      for (let i = 0; i < 14; i++) { const x = r() * TILE; ellipse(c, x, 745, 20 + r() * 20, 5); c.fillStyle = '#565a9a'; c.fill(); }
      for (const fx of [500, 1300]) wrap(fx, 60, x => {
        line(c, x, 750, x, 650, 4, '#c9cbe0');
        poly(c, [x, 652, x + 54, 652, x + 54, 686, x, 686]); c.fillStyle = '#ffcf4d'; c.fill();
        circle(c, x + 16, 664, 6); circle(c, x + 16, 664, 6); c.fillStyle = '#e0a020'; c.fill(); circle(c, x + 38, 674, 7); c.fill();
      });
    },
  },
];

function cow(c, x, y) {
  c.fillStyle = '#6b5a6a';
  for (const o of [-26, -14, 14, 26]) c.fillRect(x + o - 4, y - 26, 8, 26);
  rrect(c, x - 38, y - 62, 76, 42, 16); c.fillStyle = '#fbf7f0'; c.fill();
  c.fillStyle = '#6b5a6a'; ellipse(c, x - 14, y - 48, 13, 10); c.fill(); ellipse(c, x + 16, y - 36, 9, 8); c.fill();
  rrect(c, x - 62, y - 72, 32, 34, 11); c.fillStyle = '#fbf7f0'; c.fill();
  rrect(c, x - 66, y - 52, 26, 16, 8); c.fillStyle = '#f5b5c0'; c.fill();
  circle(c, x - 50, y - 60, 3); c.fillStyle = '#4a3a4a'; c.fill();
  ellipse(c, x - 32, y - 68, 8, 4, 0.4); c.fillStyle = '#6b5a6a'; c.fill();
}

const glows = new Map();
export function glowSprite(rgb, a) {
  const key = rgb + a;
  let s = glows.get(key);
  if (!s) {
    s = canvas(128, 128); const c = s.getContext('2d'), g = c.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g; c.fillRect(0, 0, 128, 128); glows.set(key, s);
  }
  return s;
}

const cache = new Map();
export function scenery(i, q = 1) {
  const key = i + ':' + q;
  if (cache.has(key)) return cache.get(key);
  const b = BUILDERS[i];
  const k = CROP[i];
  const s = { far: layer(q * 0.6, b.far, k[0]), mid: layer(q * 0.75, b.mid, k[1]), near: layer(q, b.near, k[2]) };
  if (cache.size > 3) cache.delete(cache.keys().next().value);
  cache.set(key, s);
  return s;
}

// Draw the backdrop for camera x. `top` is the world y of the screen top.
export function drawBackdrop(c, i, camX, viewW, top, bottom, t, alpha = 1) {
  const th = THEMES[i], sc = scenery(i);
  c.save();
  c.globalAlpha = alpha;
  const skyTop = Math.min(top, -100);
  if (!sc.sky || sc.skyTop !== skyTop) {
    sc.sky = c.createLinearGradient(0, skyTop, 0, T.skyU); sc.skyTop = skyTop;
    sc.sky.addColorStop(0, th.sky[0]); sc.sky.addColorStop(0.55, th.sky[1]); sc.sky.addColorStop(1, th.sky[2]);
  }
  c.fillStyle = sc.sky; c.fillRect(-20, top, viewW + 40, Math.min(bottom, T.skyU + 400) - top);

  if (i === 0 || i === 1) {
    const sx = viewW * 0.78, sy = i ? 330 : 120;
    c.drawImage(glowSprite(i ? '255,240,200' : '255,255,230', 0.9), sx - 320, sy - 320, 640, 640);
    c.save(); c.translate(sx, sy); c.rotate(t * 0.03);
    c.fillStyle = 'rgba(255,255,255,0.07)'; c.beginPath();
    for (let k = 0; k < 12; k++) { const a = (k * TAU) / 12; c.moveTo(0, 0); c.arc(0, 0, 900, a - 0.085, a + 0.085); c.closePath(); }
    c.fill();
    c.restore();
    circle(c, sx, sy, i ? 70 : 48); c.fillStyle = i ? '#fff0c9' : '#fffbe0'; c.fill();
  }
  if (i === 3) {
    // Earth
    const ex = viewW * 0.22, ey = 150;
    c.drawImage(glowSprite('100,180,255', 0.9), ex - 130, ey - 130, 260, 260);
    circle(c, ex, ey, 58); c.fillStyle = '#3d8bff'; c.fill();
    c.save(); c.clip(); c.fillStyle = '#6fd08c';
    ellipse(c, ex - 20, ey - 14, 24, 18, 0.5); c.fill(); ellipse(c, ex + 22, ey + 18, 18, 26, 0.3); c.fill(); ellipse(c, ex - 8, ey + 30, 12, 8); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.7)'; ellipse(c, ex + 10, ey - 30, 30, 6); c.fill(); ellipse(c, ex - 26, ey + 12, 20, 5); c.fill();
    circle(c, ex + 30, ey + 16, 62); c.fillStyle = 'rgba(10,10,50,0.45)'; c.fill(); c.restore();
    if (top < -100) { // extra stars for tall screens
      const r = rng(3); c.fillStyle = 'rgba(255,255,255,0.6)';
      for (let k = 0; k < 80; k++) { c.fillRect(r() * viewW, top + r() * (-100 - top), 2, 2); }
    }
  }

  const tile = (L, par) => {
    let x = -(((camX * par) % TILE) + TILE) % TILE;
    for (; x < viewW; x += TILE) c.drawImage(L.cv, x, T.skyU - L.h + 4, TILE + 1, L.h);
  };
  tile(sc.far, 0.08);
  if (i === 0) ferris(c, camX, viewW, t);
  if (i === 1) balloon(c, camX, viewW, t);
  tile(sc.mid, 0.22);
  if (i === 2) { chandelier(c, camX, viewW, top, t); spots(c, camX, viewW, top, t); }
  if (i === 3) ufo(c, camX, viewW, t);
  tile(sc.near, 0.45);
  c.restore();
}

function landmarkX(camX, viewW, par, every, off) {
  const span = Math.max(every, viewW + 600);
  const x = ((((off - camX * par) % span) + span) % span) - 300;
  return x;
}
function ferris(c, camX, viewW, t) {
  const x = landmarkX(camX, viewW, 0.15, 1500, 900), y = 400, R = 130;
  c.save(); c.globalAlpha *= 0.7;
  c.strokeStyle = '#f4fbff'; c.lineWidth = 7;
  c.beginPath(); c.moveTo(x - 80, 660); c.lineTo(x, y); c.lineTo(x + 80, 660); c.stroke();
  c.lineWidth = 5; circle(c, x, y, R); c.stroke(); circle(c, x, y, R - 22); c.lineWidth = 3; c.stroke();
  for (let k = 0; k < 10; k++) {
    const a = t * 0.15 + (k * TAU) / 10, px = x + Math.cos(a) * R, py = y + Math.sin(a) * R;
    line(c, x, y, px, py, 2.5, '#e9f4fb');
    rrect(c, px - 12, py, 24, 20, 7); c.fillStyle = ['#ffb3b3', '#ffe29a', '#b8f0c8', '#d7c4ff', '#ffc9a3'][k % 5]; c.fill();
  }
  circle(c, x, y, 12); c.fillStyle = '#ffb3b3'; c.fill();
  c.restore();
}
function balloon(c, camX, viewW, t) {
  const x = landmarkX(camX - t * 30, viewW, 0.12, 1400, 500), y = 190 + Math.sin(t * 0.7) * 10;
  c.save(); c.globalAlpha *= 0.85;
  line(c, x - 14, y + 40, x - 9, y + 66, 2, '#a07090'); line(c, x + 14, y + 40, x + 9, y + 66, 2, '#a07090');
  c.beginPath(); c.moveTo(x - 14, y + 44); c.bezierCurveTo(x - 80, y - 10, x - 40, y - 70, x, y - 66); c.bezierCurveTo(x + 40, y - 70, x + 80, y - 10, x + 14, y + 44); c.closePath();
  c.fillStyle = '#ffe6a8'; c.fill(); c.save(); c.clip();
  c.fillStyle = '#c7b0ff'; ellipse(c, x, y - 10, 30, 80); c.fill(); c.fillStyle = '#ff9fb8'; ellipse(c, x, y - 10, 12, 80); c.fill(); c.restore();
  rrect(c, x - 11, y + 64, 22, 16, 3); c.fillStyle = '#c08a6a'; c.fill();
  c.restore();
}
function chandelier(c, camX, viewW, top, t) {
  const every = 700;
  for (let x = -((camX * 0.3) % every) + 200; x < viewW + 100; x += every) {
    const y = 120 + Math.sin(t + x) * 0;
    c.drawImage(glowSprite('255,210,130', 0.45), x - 170, y - 170, 340, 340);
    line(c, x, top, x, y, 3, '#b8863b');
    c.strokeStyle = '#d9a441'; c.lineWidth = 5;
    for (const w of [70, 44]) { c.beginPath(); c.ellipse(x, y + (w === 70 ? 10 : -14), w, 14, 0, 0, Math.PI); c.stroke(); }
    for (let k = -3; k <= 6 - 3; k++) {
      const cx = x + k * 22, cy = y + 18 - Math.abs(k) * 3;
      c.fillStyle = '#fff1d0'; c.fillRect(cx - 2.5, cy - 14, 5, 14);
      circle(c, cx, cy - 18, 4 + Math.sin(t * 9 + k) * 0.8); c.fillStyle = '#ffd36b'; c.fill();
      poly(c, [cx, cy + 6, cx + 4, cy + 14, cx, cy + 22, cx - 4, cy + 14]); c.fillStyle = 'rgba(220,240,255,0.7)'; c.fill();
    }
  }
}
function spots(c, camX, viewW, top, t) {
  c.save();
  for (let k = 0; k < 3; k++) {
    const x = ((k + 0.5) / 3) * viewW, sway = Math.sin(t * 0.6 + k * 2) * 160;
    const g = c.createLinearGradient(0, top, 0, T.skyU);
    g.addColorStop(0, 'rgba(255,220,170,0.16)'); g.addColorStop(1, 'rgba(255,220,170,0.02)');
    c.fillStyle = g; poly(c, [x - 15, top, x + 15, top, x + sway + 130, T.skyU, x + sway - 130, T.skyU]); c.fill();
  }
  c.restore();
}
function ufo(c, camX, viewW, t) {
  const x = landmarkX(camX + t * 60, viewW, 0.15, 1300, 700), y = 260 + Math.sin(t * 1.3) * 14;
  c.fillStyle = 'rgba(160,255,200,0.10)'; poly(c, [x - 16, y, x + 16, y, x + 70, y + 200, x - 70, y + 200]); c.fill();
  c.beginPath(); c.arc(x, y - 6, 20, Math.PI, 0); c.fillStyle = 'rgba(160,240,255,0.7)'; c.fill();
  ellipse(c, x, y, 48, 13); c.fillStyle = '#9aa0d8'; c.fill();
  for (let k = -2; k <= 2; k++) { circle(c, x + k * 16, y + 2, 3.5); c.fillStyle = (Math.floor(t * 4) + k) % 2 ? '#ffe066' : '#ff7aa8'; c.fill(); }
}

// ---------- ground ----------
export function drawGround(c, i, camX, viewW, bottom) {
  const th = THEMES[i], y = T.skyU, h = Math.max(40, bottom - y + 20);
  c.fillStyle = th.dirt; c.fillRect(0, y, viewW, h);
  const off = m => -(((camX % m) + m) % m);
  c.fillStyle = th.dirtDark;
  if (i === 2) {
    for (let x = off(160); x < viewW; x += 160) c.fillRect(x, y + 20, 4, h);
    for (let r = 0; r * 46 + 60 < h; r++) c.fillRect(0, y + 60 + r * 46, viewW, 3);
  } else if (i === 1) {
    for (let r = 0; r * 34 < h; r++) for (let x = off(80) + (r % 2) * 40 - 80; x < viewW; x += 80) { rrect(c, x + 3, y + 30 + r * 34, 74, 28, 8); c.fill(); }
  } else {
    const base = Math.floor(camX / 90);
    for (let k = -1; k < viewW / 90 + 2; k++) {
      const n = base + k, x = n * 90 - camX, hsh = Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1;
      for (let r = 0; r * 70 < h; r++) {
        const yy = y + 52 + r * 70 + ((hsh * (r + 3) * 7) % 1) * 30;
        ellipse(c, x + hsh * 50, yy, i === 3 ? 26 : 14 + hsh * 8, i === 3 ? 8 : 7); c.fill();
      }
    }
  }
  c.fillStyle = th.groundDark; c.fillRect(0, y, viewW, 30);
  c.fillStyle = th.ground; c.fillRect(0, y, viewW, 20);
  if (i === 0 || i === 1) {
    for (let x = off(36); x < viewW + 36; x += 36) { circle(c, x, y + 24, 13); c.fillStyle = th.groundDark; c.fill(); }
    c.fillStyle = th.ground;
    for (let x = off(36); x < viewW + 36; x += 36) { circle(c, x, y + 18, 11); c.fill(); }
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(0, y + 3, viewW, 5);
  } else if (i === 2) {
    c.fillStyle = '#e0a050'; c.fillRect(0, y + 2, viewW, 5);
    for (let x = off(120); x < viewW + 60; x += 120) {
      c.drawImage(glowSprite('255,220,140', 0.5), x - 60, y - 60, 120, 60);
      rrect(c, x - 14, y + 8, 28, 12, 5); c.fillStyle = '#ffe2a0'; c.fill();
    }
  } else {
    c.fillStyle = th.groundDark;
    for (let x = off(140); x < viewW + 60; x += 140) { ellipse(c, x, y + 12, 22, 5); c.fill(); }
  }
  c.fillStyle = INK; c.fillRect(0, y - 2, viewW, 4);
}

// Buried nonsense for tall screens.
export function drawUndersoil(c, i, camX, viewW, bottom) {
  const y0 = T.skyU + 70;
  if (bottom - y0 < 50) return;
  const cell = 230, first = Math.floor(camX / cell) - 1;
  c.save(); c.globalAlpha = 0.55;
  for (let n = first; n * cell - camX < viewW + cell; n++) {
    const r = rng(n * 7 + 1013 + i), x = n * cell - camX + r() * 120, y = y0 + 20 + r() * Math.max(10, Math.min(160, bottom - y0 - 50)), k = (r() * 3) | 0;
    c.save(); c.translate(x, y); c.rotate((r() - 0.5) * 1.2);
    const ink = THEMES[i].dirtDark;
    if (i === 0) {
      if (k === 0) { for (const d of [-1, 1]) for (const e of [-1, 1]) { circle(c, d * 18, e * 5, 7); c.fillStyle = '#f3e3c3'; c.fill(); } c.fillRect(-18, -5, 36, 10); }
      else if (k === 1) { poly(c, [-10, -16, 10, -16, 0, 22]); c.fillStyle = '#ff9a3c'; c.fill(); line(c, 0, -16, -6, -28, 5, '#6fbf4a'); line(c, 0, -16, 6, -28, 5, '#6fbf4a'); }
      else { c.beginPath(); c.moveTo(-20, 0); c.bezierCurveTo(-10, -14, 0, 14, 10, 0); c.quadraticCurveTo(16, -8, 22, -2); c.strokeStyle = '#f2a0a8'; c.lineWidth = 8; c.lineCap = 'round'; c.stroke(); }
    } else if (i === 1) { circle(c, 0, 0, 12); c.fillStyle = '#f2c14e'; c.fill(); circle(c, 0, 0, 6); c.fillStyle = ink; c.fill(); }
    else if (i === 2) { ellipse(c, 0, 8, 9, 7); c.fillStyle = '#c98a50'; c.fill(); c.fillRect(6, -18, 4, 26); c.fillRect(6, -18, 14, 6); }
    else { poly(c, [0, -20, 12, 0, 0, 20, -12, 0]); c.fillStyle = k ? '#7ef9ff' : '#c7a0ff'; c.fill(); }
    c.restore();
  }
  c.restore();
}
