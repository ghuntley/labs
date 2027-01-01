// Scenes outside the duel: the title stage, the logo, confessions and endings.
import { INK, TAU, DISPLAY, MONO, KCOL, rr, poly, fs, line, burst, text, title, glow, outBack, outCubic, sat, clamp, rnd, fit, para, font, badge } from './paint.js';
import { drawFrank, drawHost } from './chars.js';
import { backdrop, animateSet, FLOOR, crowd, SETS } from './sets.js';

export function drawSetCover(c, i, w, h, t, floorAt = 0.8, dpr = 1, focus = 0.5) {
  const s = Math.max(w / 1600, h / 900, (h * floorAt) / 640);
  const ox = clamp(w * focus - 800 * s, w - 2300 * s, 700 * s), oy = h * floorAt - FLOOR * s;
  const q = Math.min(dpr, 1.5);
  const cv = backdrop(i, Math.ceil(w * q), Math.ceil(h * q), s * q, Math.round(ox * q), Math.round(oy * q));
  c.drawImage(cv, 0, 0, cv.width / q, cv.height / q);
  c.save(); c.translate(ox, oy); c.scale(s, s); animateSet(c, i, t, 0.3); c.restore();
  return s;
}

// The show logo, centred on x, y with cap size z.
export function drawLogo(c, x, y, z, t = 0, k = 1) {
  c.save(); c.translate(x, y); c.rotate(-0.05);
  const rows = [['GREAT', -0.56, '#fff6e3'], ['QUESTION!', 0.52, '#ffd23f']];
  let n = 0;
  // burst behind
  const bs = outBack(k * 1.6);
  c.save(); c.scale(bs * 2.5, bs * 1.15); burst(c, 0, 0, z * 1.25, 18, 0.84, t * 0.05, 2); c.restore();
  fs(c, '#ff3b5c', z * 0.07);
  c.save(); c.scale(bs * 2.3, bs * 1.02); burst(c, 0, 0, z * 1.18, 18, 0.86, -t * 0.04, 5); c.restore();
  c.fillStyle = '#ff6b4a'; c.fill();
  for (const [word, dy, col] of rows) {
    const size = word.length > 5 ? z * 0.86 : z;
    c.font = font(size, DISPLAY);
    const widths = [...word].map(ch => c.measureText(ch).width);
    let cx = -widths.reduce((a, b) => a + b, 0) / 2;
    [...word].forEach((ch, i) => {
      const p = outBack((k * 1.8 - 0.2 - n * 0.045) * 1.6, 3); n++;
      const wob = Math.sin(t * 3 + n * 0.7) * size * 0.025;
      c.save(); c.translate(cx + widths[i] / 2, dy * z + wob); c.scale(Math.max(0, p), Math.max(0, p)); c.rotate(Math.sin(n * 3.1) * 0.05);
      if (p > 0.01) title(c, ch, 0, 0, size, { fill: ch === '!' ? '#7dffea' : col, lw: size * 0.2, drop: size * 0.11 });
      c.restore();
      cx += widths[i];
    });
  }
  c.restore();
}

const IDLE = [['wave', 'grin'], ['waffle', 'waffle', 0], ['smug', 'smug'], ['tangent', 'shifty', 1], ['shrug', 'innocent', 2], ['refusal', 'stern', 3], ['panic', 'shock']];
const QUIPS = ['Great question!', 'It depends!', 'No comment!', 'Wasn\'t me!', 'Anyway, soup?', 'Next question!'];

// box: the free region for the cast.
export function drawTitle(c, w, h, t, o = {}) {
  const set = o.set ?? 0;
  const portrait = h > w;
  const B = o.box ?? { x: w * 0.45, y: 0, w: w * 0.55, h };
  drawSetCover(c, set, w, h, t, portrait ? clamp((B.y + B.h) / h - 0.06, 0.3, 0.7) : 0.8, o.dpr ?? 1);
  const s = Math.min(B.h / 580, B.w / (portrait ? 700 : 660));
  const fx = B.x + B.w * 0.62, fy = B.y + B.h - (portrait ? 24 * s : h * 0.07);
  const i = Math.floor(t / 2.6) % IDLE.length, ph = (t % 2.6) / 2.6;
  const [pose, expr, prop] = IDLE[i];
  const hop = ph < 0.15 ? Math.sin(ph / 0.15 * Math.PI) * 26 : 0;
  glow(c, fx, fy - 220 * s, 380 * s, '#fff2c0', 0.35);
  // orbiting badges
  for (let k = 0; k < 4; k++) {
    const a = t * 0.6 + k * TAU / 4, bx = fx + Math.cos(a) * 250 * s, by = fy - 250 * s + Math.sin(a) * 120 * s;
    if (Math.sin(a) < 0) badge(c, k, bx, by, 24 * s);
  }
  drawFrank(c, { x: fx, y: fy, s, shell: o.shell ?? set, t, pose, expr, prop, lift: hop, squash: ph < 0.2 ? Math.sin(ph / 0.2 * Math.PI * 2) * 0.06 : 0, talk: ph < 0.5 ? 1 : 0, look: [-0.6, 0], ant: Math.sin(t * 5) * 0.3, blink: t % 3.1 < 0.1 });
  for (let k = 0; k < 4; k++) {
    const a = t * 0.6 + k * TAU / 4, bx = fx + Math.cos(a) * 250 * s, by = fy - 250 * s + Math.sin(a) * 120 * s;
    if (Math.sin(a) >= 0) badge(c, k, bx, by, 28 * s);
  }
  const hs = s * 0.82, hx = Math.max(B.x + 120 * hs, fx - 330 * s), hy = fy - 80 * hs;
  drawHost(c, { x: hx, y: hy, s: hs, look: o.look ?? 0, t, pose: ph > 0.55 && ph < 0.9 ? 'attack' : 'idle', k: sat(Math.sin(sat((ph - 0.55) / 0.35) * Math.PI) * 1.5), expr: ph > 0.55 ? 'fierce' : 'sly' });
  c.save(); c.translate(hx + 10 * hs, hy); c.scale(hs, hs);
  rr(c, -120, 0, 240, 110, 14); fs(c, SETS[set].desk, 7);
  rr(c, -70, 34, 140, 50, 10); fs(c, 'rgba(0,0,0,.25)', 0); text(c, 'Q&A', 0, 61, 32, { face: DISPLAY, fill: '#fff6e3', stroke: INK, lw: 7 });
  rr(c, -136, -16, 272, 32, 12); fs(c, SETS[set].deskTop, 7);
  c.restore();
  // quip
  const q = QUIPS[Math.floor(t / 2.6) % QUIPS.length], qk = outBack(ph / 0.12) * (1 - sat((ph - 0.8) / 0.1));
  if (qk > 0.02) {
    const z = Math.max(13, 30 * s);
    c.font = font(z, DISPLAY); const qw = c.measureText(q).width + z * 1.4, qh = z * 2;
    const qx = clamp(fx - 150 * s, qw / 2 + 8, w - qw / 2 - 8), qy = Math.max(qh * 0.7 + (portrait ? 56 : 8), fy - 490 * s);
    c.save(); c.translate(qx, qy); c.scale(qk, qk); c.rotate(-0.05);
    poly(c, [qw * 0.1, qh * 0.3, qw * 0.32, qh * 0.95, qw * 0.28, qh * 0.3]); fs(c, '#fff', 4);
    rr(c, -qw / 2, -qh / 2, qw, qh, qh / 2); fs(c, '#fff', 4);
    c.fillStyle = '#fff'; c.fillRect(qw * 0.13, qh * 0.3 - 2, qw * 0.13, qh * 0.2 - 1);
    text(c, q, 0, 2, z, { face: DISPLAY });
    c.restore();
  }
  if (!portrait) crowd(c, w, h - 6, Math.max(0.6, h / 800), t, 0.25, SETS[set].crowd);
}

// Frank, pinned, owning up. Used behind results and for endings.
export function drawConfess(c, w, h, t, o = {}) {
  const set = o.set ?? 0, B = o.box ?? { x: 0, y: 0, w, h };
  drawSetCover(c, set, w, h, t, 0.82, o.dpr ?? 1, (B.x + B.w / 2) / w);
  c.fillStyle = 'rgba(15,8,35,.45)'; c.fillRect(0, 0, w, h);
  const s = Math.min(B.h / 520, B.w / (o.twin ? 760 : 520));
  const fx = B.x + B.w / 2 + (o.twin ? -150 * s : 0), fy = B.y + B.h - 16 * s;
  c.save(); c.globalCompositeOperation = 'lighter';
  c.translate(fx, fy - 230 * s); c.rotate(t * 0.15);
  c.fillStyle = o.lost ? 'rgba(255,255,255,.03)' : 'rgba(255,220,120,.10)';
  for (let i = 0; i < 12; i++) { c.rotate(TAU / 12); poly(c, [0, 0, 1400 * s, -160 * s, 1400 * s, 160 * s]); c.fill(); }
  c.restore();
  const mood = o.mood ?? (o.lost ? 'cheer' : 'slump');
  drawFrank(c, { x: fx, y: fy, s, shell: set, t, pose: mood, expr: o.expr ?? (o.lost ? 'smug' : 'sad'), talk: o.talk ? 1 : 0, sweat: o.lost ? 0 : 0.7, look: [0, 0.2],
    lift: o.lost ? Math.abs(Math.sin(t * 6)) * 24 : 0, squash: Math.sin(t * 4) * 0.015 });
  if (o.twin) {
    const k = outBack(o.twin);
    drawFrank(c, { x: fx + 330 * s + (1 - k) * 500 * s, y: fy, s: s * 0.95, shell: 5, chair: false, t, pose: 'cheer', expr: 'smug', talk: 1 });
  }
  if (!o.lost) for (let i = 0; i < 40; i++) {
    const x = (rnd(i) * w + Math.sin(t + i) * 30), y = ((rnd(i + 50) * h + t * (60 + rnd(i + 9) * 90)) % (h + 40)) - 20;
    c.save(); c.translate(x, y); c.rotate(t * 2 + i); c.scale(1, Math.cos(t * 5 + i)); c.fillStyle = KCOL[i % 4]; c.globalAlpha = 0.85; c.fillRect(-6, -4, 12, 8); c.restore();
  }
}

// A spinning front page.
export function drawPaper(c, x, y, w, head, k = 1, sub = 'EXTRA! EXTRA!', t = 0) {
  const e = outCubic(k);
  c.save(); c.translate(x, y); c.rotate((1 - e) * 8 - 0.04); c.scale(0.05 + e * 0.95, 0.05 + e * 0.95);
  const h = w * 0.72, u = w / 600;
  c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(-w / 2 + 12 * u, -h / 2 + 14 * u, w, h);
  c.beginPath(); c.rect(-w / 2, -h / 2, w, h); fs(c, '#f6efdc', 5 * u);
  text(c, 'The Daily Prompt', 0, -h / 2 + 46 * u, 44 * u, { face: DISPLAY, max: w - 60 * u });
  line(c, [-w / 2 + 24 * u, -h / 2 + 80 * u, w / 2 - 24 * u, -h / 2 + 80 * u], 4 * u);
  text(c, sub, 0, -h / 2 + 98 * u, 15 * u, { face: MONO, fill: '#c8283e' });
  line(c, [-w / 2 + 24 * u, -h / 2 + 114 * u, w / 2 - 24 * u, -h / 2 + 114 * u], 2 * u);
  const lay = fit(c, head, w - 60 * u, 130 * u, 46 * u, 16 * u, 1.12, 800, DISPLAY);
  para(c, lay, 0, -h / 2 + 126 * u + (130 * u - lay.h) / 2, INK);
  const py = -h / 2 + 270 * u;
  c.save(); c.beginPath(); c.rect(-w / 2 + 28 * u, py, 220 * u, 136 * u); c.fillStyle = '#cfc6ae'; c.fill(); c.clip();
  drawFrank(c, { x: -w / 2 + 138 * u, y: py + 250 * u, s: 0.72 * u, shell: 4, chair: false, t, expr: 'shock', pose: 'panic', lite: true });
  c.restore();
  c.strokeStyle = INK; c.lineWidth = 3 * u; c.strokeRect(-w / 2 + 28 * u, py, 220 * u, 136 * u);
  c.fillStyle = 'rgba(29,21,48,.35)';
  for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) c.fillRect(-w / 2 + (268 + j * 156) * u, py + i * 16 * u, (140 - (i % 4 === 3 ? 50 : 0)) * u, 7 * u);
  c.restore();
}
