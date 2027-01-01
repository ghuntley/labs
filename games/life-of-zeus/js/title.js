// The title tableau: Zeus enthroned in storm light above Olympus.
import { TAU, clamp, hash, easeOut } from './util.js';
import { lin, rad, glow, circle, poly, star, lightning, text, SERIF, SANS, goldFill, laurel, meander, rgba, keraunos, INK } from './paint.js';
import { getScene, drawSky, drawLayer } from './scenery.js';
import { figure } from './props.js';
import { LOOKS } from './rig.js';

export function drawLogo(c, x, y, s, t = 0, a = 1) {
  // Stacked wordmark, about 700*s wide.
  c.save(); c.translate(x, y); c.scale(s, s); c.globalAlpha *= a;
  glow(c, 0, -40, 380, '#3a7aff', 0.35, 0.6);
  text(c, 'LONG LIVE', 0, -128, { size: 54, font: SERIF, weight: 700, col: '#f4e6c8', spacing: 16, stroke: 'rgba(10,8,24,0.85)', sw: 8 });
  c.font = `700 54px ${SERIF}`; const half = c.measureText('LONG LIVE').width / 2 + 72 + 22;
  for (const d of [-1, 1]) { c.fillStyle = lin(c, d * half, 0, d * (half + 110), 0, ['#e8b85a', 'rgba(232,184,90,0)']); c.fillRect(d > 0 ? half : -half - 110, -148, 110, 3); }
  const o = { size: 210, font: SERIF, weight: 900, spacing: 6 };
  text(c, 'ZEUS', 0, 62, { ...o, col: '#120a1e', stroke: '#120a1e', sw: 26 });
  for (let i = 8; i > 0; i -= 2) text(c, 'ZEUS', 0, 50 + i, { ...o, col: '#7a4a14' });
  text(c, 'ZEUS', 0, 50, { ...o, col: '#120a1e', stroke: '#3a2008', sw: 8 });
  text(c, 'ZEUS', 0, 50, { ...o, col: lin(c, 0, -110, 0, 55, [[0, '#fffbe6'], [0.35, '#f8d878'], [0.52, '#c8862a'], [0.7, '#f0c060'], [1, '#fff0b8']]) });
  // a living bolt for an accent
  const fl = 0.75 + 0.25 * Math.sin(t * 9) * Math.sin(t * 3.1);
  c.save(); c.translate(372, -30); c.rotate(-1.3); glow(c, 0, 0, 150, '#58b8ff', fl);
  keraunos(c, 230, 30); c.lineJoin = 'miter'; c.strokeStyle = '#0e2a6a'; c.lineWidth = 10; c.stroke(); c.fillStyle = '#bfe6ff'; c.fill(); keraunos(c, 180, 14); c.fillStyle = '#fff'; c.fill(); c.restore();
  c.restore();
}

export function drawTitle(c, W, H, t, o = {}) {
  const s = getScene('pantheon'), tall = H > W;
  const z = Math.max(W / 1700, H / 1000) * (tall ? 0.8 : 1);
  const cam = { x: 800 + Math.sin(t * 0.1) * 60 * (o.motion ?? 1), y: H * (tall ? 0.62 : 0.9), z, W: 1600 };
  drawSky(c, s, W, H, cam.y, ['#070a24', '#1e2a6a', '#c86a6a'], 0.75);
  // storm light
  const k = Math.floor(t / 2.6), u = (t % 2.6) / 2.6, fl = (o.flash ?? 1);
  const strike = (o.zap != null && t - o.zap < 0.5) ? 1 - (t - o.zap) / 0.5 : u < 0.14 && hash(k) < 0.75 ? (1 - u / 0.14) : 0;
  s.layers.forEach((L, i) => {
    drawLayer(c, L, cam, W, H);
    if (i === 0) {
      c.fillStyle = 'rgba(10,14,50,0.45)'; c.fillRect(0, 0, W, H);
      if (strike > 0 && fl > 0) { const bx = W * (0.15 + hash(k + 3) * 0.7); glow(c, bx, H * 0.2, H * 0.7, '#6a9aff', strike * 0.5 * fl); lightning(c, bx, -20, bx + (hash(k + 9) - 0.5) * 300, cam.y - 100 * z, { seed: k + Math.floor(u * 30 > 2 ? 1 : 0), w: 4 * Math.max(1, z), a: strike * fl, branches: 4 }); }
    }
    if (i === 1) { c.fillStyle = 'rgba(14,12,44,0.4)'; c.fillRect(0, 0, W, H); }
  });
  c.fillStyle = lin(c, 0, 0, 0, H, ['rgba(8,8,30,0.5)', 'rgba(8,8,30,0)', 'rgba(8,8,30,0.75)']); c.fillRect(0, 0, W, H);

  // hero
  const hx = o.hx ?? (tall ? W * 0.5 : W * 0.72), hy = o.hy ?? (tall ? H * 0.56 : H * 0.93), hs = o.hs ?? (tall ? Math.min(W / 330, H / 620) : H / 290);
  if (!o.noHero) {
    glow(c, hx, hy - 90 * hs, 190 * hs, '#4a8aff', 0.45 + strike * 0.3);
    c.save(); c.globalCompositeOperation = 'lighter'; c.translate(hx, hy - 100 * hs); c.rotate(t * 0.05);
    for (let i = 0; i < 14; i++) { c.rotate(TAU / 14); poly(c, [0, -4, 260 * hs, -26 * hs, 260 * hs, 26 * hs, 0, 4], 'rgba(255,220,150,0.045)'); } c.restore();
    c.strokeStyle = 'rgba(255,220,150,0.35)'; c.lineWidth = 2; circle(c, hx, hy - 128 * hs, 46 * hs); c.stroke(); circle(c, hx, hy - 128 * hs, 52 * hs); c.stroke();
    // crag
    c.fillStyle = lin(c, 0, hy, 0, hy + 120 * hs, ['#3a3260', '#0c0a1c']);
    poly(c, [hx - 150 * hs, H + 400, hx - 120 * hs, hy + 40 * hs, hx - 70 * hs, hy + 6 * hs, hx - 40 * hs, hy, hx + 50 * hs, hy, hx + 90 * hs, hy + 14 * hs, hx + 130 * hs, hy + 60 * hs, hx + 170 * hs, H + 400]); c.fill();
    c.fillStyle = '#8a7ac0'; poly(c, [hx - 70 * hs, hy + 6 * hs, hx - 40 * hs, hy, hx + 50 * hs, hy, hx + 90 * hs, hy + 14 * hs, hx + 40 * hs, hy + 5 * hs, hx - 40 * hs, hy + 5 * hs]); c.fill();
    const look = o.cape ? { ...LOOKS.zeus, cape: o.cape } : LOOKS.zeus;
    const zapping = o.zap != null && t - o.zap < 0.9;
    const raise = zapping || !!o.raise;
    if (raise) { const q = Math.floor(t * 14); lightning(c, hx + 40 * hs, -20, hx + 30 * hs, hy - 200 * hs, { seed: q, w: 3.5 * hs * 0.6, a: 0.5 + 0.5 * fl, branches: 3, col: o.bolt || '#58b8ff' }); }
    figure(c, look, hx, hy, -1, { t, act: raise ? 'raise' : '', k: 1 }, { s: hs, wind: 0.35 + Math.sin(t * 1.3) * 0.1, boltCol: o.bolt });
  }
  // drifting embers
  if (o.motion ?? 1) for (let i = 0; i < 40; i++) { const px = (hash(i) * W + Math.sin(t * 0.5 + i) * 30), py = H - ((hash(i + 40) + t * (0.02 + hash(i + 80) * 0.04)) % 1) * H; c.globalAlpha = 0.3 + 0.5 * hash(i + 7); circle(c, px, py, 1 + hash(i + 3) * 2.2, i % 3 ? '#ffd890' : '#8fd4ff'); }
  c.globalAlpha = 1;
  if (!tall && !o.noShade) { c.fillStyle = lin(c, 0, 0, W * 0.6, 0, ['rgba(6,6,22,0.82)', 'rgba(6,6,22,0.5)', 'rgba(6,6,22,0)']); c.fillRect(0, 0, W, H); }
  if (tall && !o.noShade) { c.fillStyle = lin(c, 0, H * 0.5, 0, H, ['rgba(6,6,22,0)', 'rgba(6,6,22,0.9)']); c.fillRect(0, H * 0.5, W, H * 0.5); }
}
