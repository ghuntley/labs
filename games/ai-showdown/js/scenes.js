// Staged full-screen scenes: the title face-off and the victory podium.
import { INK, TAU, DISPLAY, rr, ell, poly, fs, lin, rad, glow, text, sparkle, easeOut, easeBack } from './paint.js';
import { drawChar, drawHelper, TEAM } from './chars.js';
import { gpu, trophy, miniRocket, tower } from './props.js';
import { clamp } from './tuning.js';

function rays(c, x, y, R, n, rot, col) {
  c.fillStyle = col; c.beginPath();
  for (let i = 0; i < n; i++) {
    const a = rot + i / n * TAU, w = TAU / n / 4;
    c.moveTo(x, y); c.lineTo(x + Math.cos(a - w) * R, y + Math.sin(a - w) * R); c.lineTo(x + Math.cos(a + w) * R, y + Math.sin(a + w) * R); c.closePath();
  }
  c.fill();
}
const h1 = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// Jagged split between the two camps.
function split(c, W, H, t, tilt = 0.12, at = 0.5) {
  const R = Math.hypot(W, H);
  c.fillStyle = rad(c, W * 0.2, H * 0.45, 0, R * 0.7, '#2a7bff', '#1636a8', '#0c1450'); c.fillRect(0, 0, W, H);
  c.save();
  const pts = [], n = 9;
  for (let i = 0; i <= n; i++) { const y = i / n * H, x = W * (at + tilt * (0.5 - i / n)) + (i % 2 ? 1 : -1) * W * 0.018; pts.push(x, y); }
  c.beginPath(); c.moveTo(W + 10, -10); c.lineTo(pts[0], -10);
  for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.lineTo(pts[pts.length - 2], H + 10); c.lineTo(W + 10, H + 10); c.closePath();
  c.save(); c.clip();
  c.fillStyle = rad(c, W * 0.8, H * 0.45, 0, R * 0.7, '#ff9a4a', '#d9482a', '#5a1420'); c.fillRect(0, 0, W, H);
  rays(c, W * 0.82, H * 0.5, R, 14, -t * 0.08, 'rgba(255,230,180,.10)');
  c.restore();
  c.save(); c.globalCompositeOperation = 'source-over';
  c.beginPath(); c.rect(0, 0, W, H); c.moveTo(W + 10, -10); c.lineTo(pts[0], -10);
  for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.lineTo(pts[pts.length - 2], H + 10); c.lineTo(W + 10, H + 10); c.closePath(); c.clip('evenodd');
  rays(c, W * 0.18, H * 0.5, R, 14, t * 0.08, 'rgba(160,230,255,.10)');
  c.restore();
  poly(c, pts, false); fs(c, null, Math.max(8, W * 0.012), INK); fs(c, null, Math.max(4, W * 0.006), '#fff3a0');
  c.restore();
}

function floaters(c, W, H, t, n, s, a = 1) {
  for (let i = 0; i < n; i++) {
    const sp = 0.03 + h1(i) * 0.05, k = (h1(i + 50) + t * sp) % 1;
    const x = h1(i + 9) * W + Math.sin(t + i) * 20 * s, y = H + 60 * s - k * (H + 120 * s), z = s * (0.6 + h1(i + 3) * 0.9);
    c.save(); c.globalAlpha = a * (0.35 + h1(i + 7) * 0.5); c.translate(x, y); c.rotate(Math.sin(t * 0.8 + i) * 0.5 + h1(i) * 2 - 1); c.scale(z, z);
    gpu(c, i % 5 === 0, t * 8 + i, true); c.restore();
  }
}

export function drawTitle(c, W, H, t, o = {}) {
  const portrait = H > W * 1.08, s = Math.min(W / 1280, H / 720);
  split(c, W, H, t, portrait ? 0.3 : 0.16);
  floaters(c, W, H, t, 16, Math.max(0.6, portrait ? W / 500 : s), 0.8);
  // centre scrim for the menu
  if (!o.clean) {
    c.fillStyle = portrait ? lin(c, 0, H * 0.3, 0, H * 0.62, 'rgba(16,8,40,0)', 'rgba(16,8,40,.78)') : rad(c, W / 2, H / 2, 50 * s, 420 * s, 'rgba(16,8,40,.82)', 'rgba(16,8,40,0)');
    c.fillRect(0, 0, W, H);
  }
  const cyc = t % 8, beat = Math.floor(t / 4) % 4;
  const ePose = ['hips', 'wave', 'idle', 'cheer'][beat], dPose = ['idle', 'think', 'cast', 'shrug'][beat];
  const eMood = ['smug', 'grin', 'grin', 'cheer'][beat], dMood = ['calm', 'focus', 'shout', 'worry'][beat];
  let ex, dx, y, k;
  if (portrait) {
    const room = o.room ?? H * 0.36;
    k = Math.max(0.5, Math.min(W / 300, (room - 50) / 165)); y = room - 16 * k; ex = W * 0.24; dx = W * 0.76;
  } else {
    k = Math.min(s * 3.1, (W - 420) / 2 / 120); k = Math.max(k, s * 1.6);
    y = H * 0.9; ex = Math.max(W * 0.16, 60 * k); dx = W - ex;
    if (o.clean) { k = s * 3.3; y = H * 0.86; ex = W * 0.2; dx = W * 0.8; }
    if (!o.clean && W / H > 1.9 && H < 520) { k = s * 2.6; ex = 50 * k; dx = W - 50 * k; }
  }
  const enter = o.enter ?? 1;
  ex -= (1 - easeOut(enter)) * W * 0.4; dx += (1 - easeOut(enter)) * W * 0.4;
  if (!portrait) {
    miniRocket(c, ((t * 0.07) % 1) * W * 0.5 - 60, H * (0.75 - ((t * 0.07) % 1) * 0.8), -0.9, s * 2.2, t);
    for (let i = 0; i < (o.clean ? 1 : 2); i++) drawHelper(c, { x: dx + (i ? 58 : -66) * k * 0.9, y: y + 6 * k, s: k * 0.62, dir: -1, t: t + i, mood: beat === 3 ? 'sad' : beat === 2 ? 'cheer' : '' });
  }
  for (const [x, i] of [[ex, 0], [dx, 1]]) {
    glow(c, x, y - 70 * k, 110 * k, i ? '#ffb070' : '#60c8ff', 0.45);
    ell(c, x, y + 2 * k, 52 * k, 11 * k); fs(c, TEAM[i].dark, 3 * Math.max(1, k * 0.6));
    ell(c, x, y, 44 * k, 8 * k); fs(c, TEAM[i].main, 0);
  }
  const hop = beat === 3 ? Math.abs(Math.sin(t * 7)) * 8 * k : 0;
  drawChar(c, { who: 'elon', x: ex, y: y - hop, s: k, dir: 1, t, pose: o.ePose ?? ePose, mood: o.eMood ?? eMood, look: o.look ?? 0, talk: cyc % 4 < 0.8 && beat === 1 ? t : 0 });
  drawChar(c, { who: 'dario', x: dx, y, s: k, dir: -1, t: t + 0.7, pose: o.dPose ?? dPose, mood: o.dMood ?? dMood, seed: 2 });
  // the contested golden GPU
  if (portrait || o.clean) {
    const gx = W / 2, gy = y - 70 * k + Math.sin(t * 3) * 5 * k;
    glow(c, gx, gy, 70 * k, '#ffc020', 0.8);
    c.save(); c.translate(gx, gy); c.rotate(Math.sin(t * 2) * 0.15); c.scale(k * 0.75, k * 0.75); gpu(c, true, t * 10); c.restore();
    sparkle(c, gx + 22 * k, gy - 16 * k, (5 + 3 * Math.sin(t * 6)) * k);
  }
}

export function drawVictory(c, W, H, t, o = {}) {
  const portrait = H > W;
  c.fillStyle = rad(c, W / 2, H * 0.4, 0, Math.hypot(W, H) * 0.6, '#3a8bff', '#3a2aa8', '#140c3a'); c.fillRect(0, 0, W, H);
  rays(c, W / 2, H * 0.42, Math.hypot(W, H), 18, t * 0.15, 'rgba(255,240,180,.10)');
  // Fit the group into the space the results card leaves free.
  const box = o.box ?? (portrait ? { x: 0, y: 0, w: W, h: H * 0.45 } : { x: 0, y: 0, w: W * 0.6, h: H });
  const withTower = !portrait && box.w > box.h * 0.85;
  const left = withTower ? 150 : 78, span = left + 165;
  const k = Math.max(0.5, Math.min(box.w * 0.94 / span, box.h * (portrait ? 0.92 : 0.8) / 245));
  const y = box.y + box.h - 36 * k - (portrait ? 0 : box.h * 0.08);
  const cx = o.cx ?? box.x + (box.w - span * k) / 2 + left * k;
  if (withTower) tower(c, 0, cx - 118 * k, y + 26 * k, 38 * k, 140 * k, 1, t);
  // podium
  rr(c, cx - 70 * k, y - 30 * k, 140 * k, 60 * k, 6 * k); fs(c, '#ffcf33', 0);
  c.save(); c.clip(); c.fillStyle = '#e8a010'; c.fillRect(cx + 36 * k, y - 30 * k, 40 * k, 60 * k); c.fillStyle = '#fff1a8'; c.fillRect(cx - 70 * k, y - 30 * k, 140 * k, 7 * k); c.restore();
  rr(c, cx - 70 * k, y - 30 * k, 140 * k, 60 * k, 6 * k); fs(c, null, Math.max(3, 2 * k));
  text(c, '1', cx, y, 34 * k, { fill: '#fff', stroke: INK, lw: 6 * k * 0.6 });
  const hop = Math.abs(Math.sin(t * 5)) * 10 * k;
  glow(c, cx + 68 * k, y - 150 * k - hop, 80 * k, '#ffc020', 0.7);
  drawChar(c, { who: 'elon', x: cx, y: y - 30 * k - hop, s: k, t, pose: 'lift', mood: 'cheer', look: o.look ?? 0, turn: 0.3,
    hold: (g, x, y) => { g.save(); g.translate(x + 2, y + 4); g.rotate(0.14 + Math.sin(t * 5) * 0.06); trophy(g, 0, 0, 0.7, t); g.restore(); } });
  drawChar(c, { who: 'dario', x: cx + 122 * k, y: y + 26 * k, s: k * 0.8, dir: -1, t, pose: 'clap', mood: 'happy' });
  confetti(c, W, H, t, 90);
}
export function confetti(c, W, H, t, n = 80) {
  const cols = ['#22c8ff', '#ffe14d', '#ff5fd2', '#7dff6a', '#ffffff', '#ff7a45'], s = Math.max(0.7, Math.min(W, H) / 720);
  for (let i = 0; i < n; i++) {
    const sp = 0.12 + h1(i) * 0.15, k = (h1(i + 20) + t * sp) % 1;
    const x = h1(i + 40) * W + Math.sin(t * 2 + i) * 30 * s, y = k * (H + 40) - 20;
    c.save(); c.translate(x, y); c.rotate(t * 3 + i); c.scale(1, Math.cos(t * 6 + i));
    c.fillStyle = cols[i % 6]; c.fillRect(-6 * s, -4 * s, 12 * s, 8 * s); c.restore();
  }
}

// Canvas version of the logo, for capture and cards.
export function drawLogo(c, x, y, size, k = 1) {
  c.save(); c.translate(x, y); c.rotate(-0.07); const sc = easeBack(clamp(k, 0, 1)); c.scale(sc, sc);
  const row = (str, yy, z, cols) => {
    c.font = `400 ${z}px ${DISPLAY}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.lineWidth = z * 0.2; c.strokeStyle = INK; c.fillStyle = INK;
    for (let i = 6; i >= 0; i--) { c.strokeText(str, 0, yy + i * z * 0.022); }
    c.fillStyle = lin(c, 0, yy - z * 0.45, 0, yy + z * 0.45, ...cols); c.fillText(str, 0, yy);
  };
  row('LUDICROUS', -size * 0.5, size, ['#fff7b0', '#ffd23f', '#ff9d1f']);
  row('COMPUTE', size * 0.52, size * 1.1, ['#e0f8ff', '#5fd6ff', '#2a8cff']);
  c.restore();
}
