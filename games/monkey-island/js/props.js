// Larger painted set pieces and the small things Ned can carry.
import { W, H, TAU, rng, css, mix, lit, dim, col, lin, rad, poly, blob, ell, rect, line, taper, glow, haze, shade, dabs, clipped, canvas, text } from './paint.js';

// A galleon in silhouette-plus, origin at the waterline centre.
export function galleon(g, x, y, s, { hull = '#1c3a48', sail = '#5ac8b8', edge = '#b8ffe8', ghost = true, t = 0, lit: lamp = '#d8ff90' } = {}) {
  g.save(); g.translate(x, y); g.scale(s, s);
  if (ghost) glow(g, 0, -150, 330, '#30e0b0', 0.35, 0.8);
  const masts = [[-100, 250], [10, 320], [112, 240]];
  // rigging
  g.strokeStyle = css(edge, 0.35); g.lineWidth = 1.5;
  g.beginPath();
  for (const [mx, mh] of masts) { g.moveTo(mx, -mh); g.lineTo(mx - 90, -50); g.moveTo(mx, -mh); g.lineTo(mx + 90, -50); }
  g.moveTo(112, -240); g.lineTo(250, -90); g.moveTo(10, -320); g.lineTo(-100, -250); g.moveTo(10, -320); g.lineTo(112, -240);
  g.stroke();
  for (const [mx, mh] of masts) {
    line(g, [[mx, -40], [mx, -mh - 20]], hull, 7);
    const tiers = [[0.4, 50, 70], [0.66, 42, 58], [0.88, 30, 40]];
    for (const [f, hw, sh] of tiers) {
      const ty = -mh * f - sh * 0.55, wv = Math.sin(t * 1.5 + mx + f * 9) * 4;
      g.beginPath(); g.moveTo(mx - hw, ty); g.lineTo(mx + hw, ty);
      g.quadraticCurveTo(mx + hw + 16 + wv, ty + sh * 0.5, mx + hw + 4, ty + sh);
      if (ghost) { // ragged hem
        const n = 9;
        for (let i = 1; i <= n; i++) g.lineTo(mx + hw + 4 - (i / n) * (hw * 2 + 4), ty + sh + 6 * Math.sin(i / n * Math.PI) - (i % 2 ? 7 + ((i * 5 + mx + 200) % 9) : 0));
      } else g.quadraticCurveTo(mx, ty + sh + 12, mx - hw, ty + sh);
      g.quadraticCurveTo(mx - hw + 12 + wv, ty + sh * 0.5, mx - hw, ty); g.closePath();
      g.fillStyle = lin(g, mx - hw, ty, mx + hw, ty + sh, ghost ? [css(edge, 0.85), css(sail, 0.6), css(sail, 0.25)] : [lit(sail, 0.3), sail, dim(sail, 0.4)]);
      g.fill(); g.strokeStyle = css(edge, 0.5); g.lineWidth = 1.5; g.stroke();
      if (ghost) { ell(g, mx - hw * 0.3, ty + sh * 0.4, 7, 10, css(hull, 0.55)); ell(g, mx + hw * 0.35, ty + sh * 0.6, 5, 7, css(hull, 0.5)); }
      line(g, [[mx - hw - 8, ty], [mx + hw + 8, ty]], hull, 5);
    }
    const fw = Math.sin(t * 5 + mx) * 5;
    poly(g, [[mx, -mh - 22], [mx + 44, -mh - 14 + fw], [mx, -mh - 4]], ghost ? '#123038' : '#20202a');
  }
  // hull
  line(g, [[150, -62], [262, -100]], hull, 7);
  const hp = [[-190, -120], [-120, -112], [-105, -70], [90, -62], [120, -84], [185, -86], [160, -30], [120, 4], [-140, 4], [-175, -40]];
  poly(g, hp, lin(g, 0, -120, 0, 4, [mix(hull, sail, 0.35), hull, dim(hull, 0.5)]));
  line(g, hp.slice(0, 6), edge, 3);
  line(g, [[-176, -62], [165, -52]], css(edge, 0.5), 3); line(g, [[-165, -30], [150, -26]], css(edge, 0.3), 2);
  for (let i = 0; i < 8; i++) { rect(g, -130 + i * 34, -48, 13, 11, lamp); glow(g, -124 + i * 34, -42, 22, lamp, 0.4); }
  for (let i = 0; i < 3; i++) { rect(g, -176 + i * 20, -100, 11, 18, lamp); }
  glow(g, -150, -92, 60, lamp, 0.35);
  glow(g, -188, -128, 30, lamp, 0.8); ell(g, -188, -128, 5, 6, '#fff');
  g.restore();
}

export function rowboat(g, x, y, s, c = '#a8553a', flip = 1) {
  g.save(); g.translate(x, y); g.scale(s * flip, s);
  ell(g, 0, 6, 150, 16, 'rgba(10,10,40,0.4)');
  const hull = () => { g.beginPath(); g.moveTo(-140, -50); g.quadraticCurveTo(0, -22, 150, -62); g.quadraticCurveTo(120, 0, 70, 6); g.lineTo(-100, 6); g.quadraticCurveTo(-130, -10, -140, -50); };
  g.beginPath(); g.moveTo(-140, -50); g.quadraticCurveTo(0, -66, 150, -62); g.quadraticCurveTo(0, -22, -140, -50); g.fillStyle = col(dim(c, 0.6)); g.fill();
  for (const bx of [-60, 10, 70]) line(g, [[bx, -54], [bx + 8, -38]], lit('#b08860', 0.1), 8);
  hull(); g.fillStyle = lin(g, 0, -60, 0, 6, [lit(c, 0.2), c, dim(c, 0.5)]); g.fill();
  clipped(g, hull, () => {
    for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(-140, -50 + i * 15); g.quadraticCurveTo(0, -22 + i * 15, 150, -62 + i * 17); g.strokeStyle = css(dim(c, 0.6), 0.6); g.lineWidth = 2.5; g.stroke(); }
    g.beginPath(); g.moveTo(-140, -42); g.quadraticCurveTo(0, -14, 150, -54); g.strokeStyle = '#f0dcb0'; g.lineWidth = 7; g.stroke();
  });
  g.beginPath(); g.moveTo(-140, -50); g.quadraticCurveTo(0, -22, 150, -62); g.strokeStyle = '#e0b888'; g.lineWidth = 6; g.stroke();
  line(g, [[-20, -44], [90, -110]], '#c8a070', 6); ell(g, 98, -115, 20, 8, '#c8a070', -0.54);
  g.restore();
}

// Cached soft fog sprite.
const fogs = {};
export function fogBank(g, t, y, { c = '#7affd8', a = 0.3, speed = 12, h = 90, seed = 3, x0 = -200, x1 = W + 200 } = {}) {
  let spr = fogs[c];
  if (!spr) {
    spr = fogs[c] = canvas(256, 128);
    const q = spr.getContext('2d'), r = rng(11);
    for (let i = 0; i < 12; i++) haze(q, 128 + r.jit(60), 64 + r.jit(14), r.range(40, 64), c, 0.35, 0.6);
  }
  const r = rng(seed), span = x1 - x0;
  g.save();
  for (let i = 0; i < 9; i++) {
    const w = r.range(380, 640), px = x0 + ((r() * span + t * speed * r.range(0.6, 1.4)) % span + span) % span;
    const edge = Math.min(1, (px - x0) / 250, (x1 - px) / 250);
    g.globalAlpha = Math.max(0, a * edge * r.range(0.6, 1));
    g.drawImage(spr, px - w / 2, y - h / 2 + r.jit(h * 0.3), w, h * 1.6);
  }
  g.restore();
}

const glows = {};
export function glowSprite(c) {
  if (!glows[c]) { const s = (glows[c] = canvas(128, 128)); const q = s.getContext('2d'); q.fillStyle = rad(q, 64, 64, 0, 64, [[0, css(c, 1)], [0.25, css(c, 0.5)], [0.6, css(c, 0.14)], [1, css(c, 0)]]); q.fillRect(0, 0, 128, 128); }
  return glows[c];
}
export function lamp(g, x, y, r, c, a, sy = 1) {
  const o = g.globalCompositeOperation, oa = g.globalAlpha;
  g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.max(0, Math.min(1, a * oa));
  g.drawImage(glowSprite(c), x - r, y - r * sy, r * 2, r * 2 * sy);
  g.globalCompositeOperation = o; g.globalAlpha = oa;
}
export const flicker = (t, k = 0) => 0.86 + Math.sin(t * 9 + k) * 0.06 + Math.sin(t * 23 + k * 3) * 0.05 + Math.sin(t * 3.1 + k) * 0.04;

export function shimmer(g, t, x0, x1, y0, y1, c, n = 40, seed = 5, cx = null) {
  const r = rng(seed);
  g.fillStyle = c;
  for (let i = 0; i < n; i++) {
    const d = r(), y = y0 + d * (y1 - y0);
    const x = cx == null ? x0 + r() * (x1 - x0) : cx + (r() + r() - 1) * (x1 - x0) * (0.3 + d);
    const ph = r() * TAU, a = Math.sin(t * r.range(1, 2.6) + ph);
    if (a < 0.2) continue;
    g.globalAlpha = (a - 0.2) * 0.8;
    const w = (8 + d * 34) * (0.6 + a * 0.4);
    g.fillRect(x + Math.sin(t * 0.7 + ph) * 8 - w / 2, y, w, 1.5 + d * 2.5);
  }
  g.globalAlpha = 1;
}

export function motes(g, t, n, box, c, { seed = 2, size = 10, drift = 20, rise = 0 } = {}) {
  const r = rng(seed), [x, y, w, h] = box;
  for (let i = 0; i < n; i++) {
    const ph = r() * TAU, sp = r.range(0.2, 0.6);
    const px = x + ((r() * w + Math.sin(t * sp + ph) * drift) % w + w) % w;
    const py = y + (((r() * h - t * rise * (0.5 + sp) + Math.cos(t * sp * 1.3 + ph) * drift) % h) + h) % h;
    lamp(g, px, py, size * r.range(0.6, 1.3), c, 0.35 + 0.65 * Math.max(0, Math.sin(t * 1.7 + ph * 3)));
  }
}

export function signboard(g, x, y, w, h, label, { c = '#6a4030', ink = '#f6d890', size = 30, rot = 0, chains = 0 } = {}) {
  g.save(); g.translate(x, y); g.rotate(rot);
  if (chains) for (const s of [-0.35, 0.35]) line(g, [[s * w, -h / 2 - chains], [s * w, -h / 2]], '#2a2030', 4);
  const p = [[-w / 2, -h / 2 + 4], [-w / 4, -h / 2 - 2], [w / 2, -h / 2 + 2], [w / 2 + 4, 0], [w / 2 - 2, h / 2], [0, h / 2 + 3], [-w / 2 + 2, h / 2 - 2], [-w / 2 - 4, 0]];
  blob(g, p, lin(g, 0, -h / 2, 0, h / 2, [lit(c, 0.2), c, dim(c, 0.35)]), true, 0.3);
  g.strokeStyle = col(dim(c, 0.6)); g.lineWidth = 4; g.stroke();
  g.strokeStyle = css(ink, 0.45); g.lineWidth = 2; g.strokeRect(-w / 2 + 8, -h / 2 + 8, w - 16, h - 16);
  const lines = label.split('\n');
  lines.forEach((l, i) => text(g, l, 0, (i - (lines.length - 1) / 2) * size * 1.05 + size * 0.08, size, ink, { stroke: dim(c, 0.7), sw: 5 }));
  g.restore();
}

// ---------- carryable things, drawn in a 100 x 100 box centred on 0 ----------
const INK = '#1e1226';
function P(g, pts, fill, k = 1, ink = 4) { blob(g, pts, fill, true, k); if (ink) { g.strokeStyle = INK; g.lineWidth = ink; g.lineJoin = 'round'; g.stroke(); } }
function Q(g, pts, fill, ink = 4) { poly(g, pts, fill); if (ink) { g.strokeStyle = INK; g.lineWidth = ink; g.lineJoin = 'round'; g.stroke(); } }
function O(g, x, y, rx, ry, fill, ink = 4, rot = 0) { ell(g, x, y, rx, ry, fill, rot); if (ink) { g.strokeStyle = INK; g.lineWidth = ink; g.stroke(); } }
function L(g, pts, c, w, ink = 4) { line(g, pts, INK, w + ink * 2, pts.length > 2); line(g, pts, c, w, pts.length > 2); }

function lanternIcon(g, core, power) {
  if (core) glow(g, 0, 8, 50 + power * 14, core, 0.5 + power * 0.3);
  g.beginPath(); g.arc(0, -34, 11, Math.PI, 0); g.strokeStyle = INK; g.lineWidth = 9; g.stroke(); g.strokeStyle = '#c8a050'; g.lineWidth = 4; g.stroke();
  Q(g, [[-24, -16], [24, -16], [20, 32], [-20, 32]], core ? rad(g, 0, 8, 2, 34, ['#ffffff', core, mix(core, '#203060', 0.6)]) : lin(g, -24, 0, 24, 0, ['#8aa0c0', '#4a5478', '#39405a']));
  if (core) { P(g, [[-11, 12], [0, -2], [11, 12]], '#eaffff', 1, 2.5); rect(g, -3, 12, 6, 12, '#eaffff'); }
  else line(g, [[-14, -8], [-12, 20]], 'rgba(255,255,255,0.5)', 4);
  for (const s of [-1, 1]) L(g, [[s * 24, -16], [s * 20, 32]], '#c8a050', 4, 2.5);
  P(g, [[-30, -14], [-12, -32], [12, -32], [30, -14]], lin(g, -30, 0, 30, 0, ['#f0d080', '#b08030', '#704818']), 0.3);
  P(g, [[-28, 30], [28, 30], [22, 42], [-22, 42]], lin(g, -30, 0, 30, 0, ['#f0d080', '#b08030', '#704818']), 0.3);
  if (power > 0.6) for (let i = 0; i < 4; i++) { const a = i * 1.7 + 0.4; star(g, Math.cos(a) * 40, 6 + Math.sin(a) * 36, 8, '#ffffff'); }
}
export function star(g, x, y, r, c) {
  poly(g, [[x, y - r], [x + r * 0.25, y - r * 0.25], [x + r, y], [x + r * 0.25, y + r * 0.25], [x, y + r], [x - r * 0.25, y + r * 0.25], [x - r, y], [x - r * 0.25, y - r * 0.25]], c);
}

export const ICONS = {
  lens(g) {
    L(g, [[12, 12], [38, 40]], '#8a4a2a', 11);
    L(g, [[10, 10], [18, 18]], '#e0b040', 13, 3);
    O(g, -8, -8, 30, 30, '#e0b040');
    O(g, -8, -8, 22, 22, rad(g, -14, -16, 2, 30, ['#f0fcff', '#a8d8f0', '#6890c0']), 3);
    g.beginPath(); g.arc(-8, -8, 15, 3.5, 4.5); g.strokeStyle = '#fff'; g.lineWidth = 5; g.lineCap = 'round'; g.stroke();
  },
  mitt(g) {
    g.rotate(0.15);
    P(g, [[-22, 30], [-26, -10], [-18, -36], [4, -42], [20, -28], [20, -8], [34, -18], [42, -6], [24, 22], [20, 32]], lin(g, -25, 0, 40, 0, ['#f06a50', '#d03a34', '#902030']), 0.9);
    clipped(g, () => blob(g, [[-22, 30], [-26, -10], [-18, -36], [4, -42], [20, -28], [20, -8], [34, -18], [42, -6], [24, 22], [20, 32]], null, true, 0.9), () => {
      for (let i = -60; i < 60; i += 14) { line(g, [[i, -50], [i + 60, 40]], 'rgba(255,220,200,0.35)', 2.5); line(g, [[i + 40, -50], [i - 20, 40]], 'rgba(255,220,200,0.35)', 2.5); }
    });
    P(g, [[-27, 26], [25, 26], [25, 44], [-27, 44]], '#f6e6c8', 0.3);
  },
  gauntlet(g) {
    glow(g, 0, 0, 56, '#50ffd8', 0.55);
    const c = lin(g, -30, -40, 30, 40, ['#e0fff8', '#70d8d0', '#2a8090']);
    for (let i = 0; i < 4; i++) L(g, [[-15 + i * 10, -6], [-19 + i * 12.5, -36 + Math.abs(i - 1.5) * 6]], '#90e8e0', 8, 3.5);
    L(g, [[14, 10], [34, -8]], '#80d8d0', 9, 3.5);
    P(g, [[-22, -12], [22, -12], [22, 18], [-20, 18]], c, 0.6);
    Q(g, [[-20, 16], [22, 16], [30, 44], [-28, 44]], lin(g, -30, 0, 30, 0, ['#b0fff0', '#48a8b0', '#206070']));
    line(g, [[-24, 36], [26, 36]], '#f0ffb0', 4);
    for (const [x, y] of [[-34, -26], [34, -32], [-36, 14]]) star(g, x, y, 8, '#fff');
  },
  cutlass(g) {
    g.rotate(-0.78);
    g.beginPath(); g.moveTo(-22, -7); g.quadraticCurveTo(20, -10, 56, -16); g.quadraticCurveTo(36, 14, -22, 8); g.closePath();
    g.fillStyle = lin(g, 0, -12, 0, 10, ['#ffffff', '#c0cce0', '#7080a0']); g.fill(); g.strokeStyle = INK; g.lineWidth = 4; g.stroke();
    L(g, [[-46, 0], [-24, 0]], '#7a4028', 9, 3.5);
    g.beginPath(); g.ellipse(-34, 6, 15, 13, 0, 0, Math.PI); g.strokeStyle = INK; g.lineWidth = 11; g.stroke(); g.strokeStyle = '#f0c040'; g.lineWidth = 5; g.stroke();
    O(g, -22, 0, 6, 15, '#f0c040', 3.5); O(g, -49, 0, 6, 6, '#f0c040', 3);
  },
  favor(g) { // Lorenzo's plumed hat
    taper(g, 4, -14, -6, -58, -50, -34, 24, 6, INK); taper(g, 4, -14, -6, -54, -47, -34, 17, 2, '#ff5a7a');
    P(g, [[-22, 6], [-18, -24], [4, -30], [22, -20], [24, 6]], '#7a3aa0');
    rect(g, -20, -6, 43, 9, '#f0c040');
    P(g, [[-48, 10], [-20, 2], [24, 2], [48, -10], [44, 12], [10, 22], [-30, 20]], lin(g, 0, 0, 0, 22, ['#9a5ac0', '#5a2a80']));
    line(g, [[-42, 12], [0, 16], [42, 2]], '#f0c040', 3.5, true);
  },
  knot(g) { // champion's rosette
    Q(g, [[-14, 6], [-26, 46], [-12, 38], [-4, 48], [2, 8]], '#c02a3a');
    Q(g, [[14, 6], [26, 46], [12, 38], [4, 48], [-2, 8]], '#e04a4a');
    const pts = []; for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, r = i % 2 ? 25 : 31; pts.push([Math.cos(a) * r, -10 + Math.sin(a) * r]); }
    P(g, pts, '#e8344a');
    O(g, 0, -10, 17, 17, rad(g, -5, -16, 2, 22, ['#fff6c0', '#f0c040', '#b07818']), 3.5);
    line(g, [[-8, -2], [8, -18]], '#8a5410', 4); line(g, [[-9, -11], [1, -1]], '#8a5410', 4);
  },
  sardine(g) {
    g.rotate(-0.3);
    Q(g, [[26, 0], [50, -20], [44, 0], [50, 20]], '#6a90c0');
    P(g, [[-48, 2], [-24, -17], [8, -15], [32, 0], [8, 15], [-24, 16]], lin(g, 0, -16, 0, 16, ['#4a78b8', '#b8d0e8', '#f4f8ff']));
    line(g, [[-30, -4], [24, -2]], 'rgba(60,90,150,0.6)', 3);
    line(g, [[-22, -12], [-18, 0], [-22, 12]], INK, 2.5, true);
    O(g, -33, -3, 6, 6, '#fff', 2.5); ell(g, -34, -3, 3, 3, INK);
  },
  feather(g) {
    g.rotate(0.6);
    P(g, [[0, -50], [16, -30], [17, 0], [8, 24], [0, 28], [-10, 22], [-17, -4], [-13, -32]], lin(g, -16, 0, 16, 0, ['#ffffff', '#e4e8f4', '#a8b0c8']), 1, 3.5);
    clipped(g, () => blob(g, [[0, -50], [16, -30], [17, 0], [8, 24], [0, 28], [-10, 22], [-17, -4], [-13, -32]]), () => { rect(g, -20, -54, 40, 22, '#4a4a5e'); for (let i = -30; i < 25; i += 10) { line(g, [[0, i + 8], [18, i - 4]], 'rgba(120,130,160,0.6)', 2); line(g, [[0, i + 8], [-18, i - 4]], 'rgba(120,130,160,0.6)', 2); } });
    L(g, [[0, 48], [1, 0], [0, -40]], '#f0e0c0', 3, 2);
  },
  cake(g) {
    P(g, [[-42, 24], [-40, -12], [-20, -28], [20, -28], [40, -12], [42, 24], [0, 32]], lin(g, -40, -20, 40, 30, ['#b8743a', '#8a4a24', '#5a2c18']), 0.6);
    P(g, [[-41, -8], [-22, -28], [22, -28], [41, -8], [30, 2], [22, -6], [10, 8], [0, -6], [-14, 6], [-24, -6], [-32, 2]], '#f4e8d8', 0.8, 3.5);
    for (const [x, y, c] of [[-24, 14, '#e83a4a'], [-6, 20, '#58b848'], [14, 16, '#f0b030'], [28, 12, '#e83a4a'], [-32, 22, '#f0b030']]) O(g, x, y, 4.5, 4.5, c, 2);
    O(g, 0, -32, 9, 9, '#e8283a', 3.5); ell(g, -3, -35, 3, 2, '#fff');
    line(g, [[0, -40], [4, -48], [10, -50]], INK, 3, true);
  },
  lantern: g => lanternIcon(g, null, 0),
  glowlantern: g => lanternIcon(g, '#48c8e8', 0.2),
  wisp: g => lanternIcon(g, '#70ffc8', 1),
  glowcap(g) {
    glow(g, 0, -6, 54, '#40d8ff', 0.6);
    const one = (x, y, s) => {
      g.save(); g.translate(x, y); g.scale(s, s);
      P(g, [[-7, 0], [7, 0], [9, 34], [-9, 34]], '#d8f4ff', 0.6);
      P(g, [[-32, 6], [-22, -20], [0, -30], [22, -20], [32, 6], [0, 10]], rad(g, -6, -16, 2, 38, ['#f0ffff', '#60d8ff', '#2878d8']), 0.9);
      for (const [a, b, r] of [[-14, -8, 5], [4, -18, 4], [15, -5, 5.5]]) ell(g, a, b, r, r * 0.8, '#f0ffff');
      g.restore();
    };
    one(24, 18, 0.6); one(-6, 2, 1.1);
  },
  idol(g) {
    glow(g, 0, 0, 58, '#ffc840', 0.55);
    const gold = lin(g, -36, -40, 36, 44, ['#fff4b0', '#f4c030', '#b8701a']);
    O(g, -34, -6, 12, 14, gold); O(g, 34, -6, 12, 14, gold);
    P(g, [[-30, 44], [-24, 18], [24, 18], [30, 44]], gold, 0.4);
    P(g, [[-32, -8], [-24, -36], [0, -44], [24, -36], [32, -8], [26, 18], [0, 28], [-26, 18]], gold);
    blob(g, [[-22, -8], [-12, -24], [0, -16], [12, -24], [22, -8], [20, 12], [0, 22], [-20, 12]], '#ffe680');
    g.strokeStyle = '#a0601a'; g.lineWidth = 2.5; g.stroke();
    for (const s of [-1, 1]) line(g, [[s * 17, -8], [s * 11, -14], [s * 5, -8]], '#6a3a10', 4, true);
    P(g, [[-17, 0], [17, 0], [10, 14], [-10, 14]], '#7a2a14', 0.8, 3);
    rect(g, -12, 1, 24, 4, '#fff');
    O(g, 0, -34, 5, 5, '#30d8a0', 2.5);
    star(g, 30, -34, 10, '#fff');
  },
  biscuit(g) {
    glow(g, 0, 0, 52, '#60ffd0', 0.45);
    P(g, [[-36, -26], [0, -34], [36, -26], [40, 4], [34, 30], [0, 36], [-34, 30], [-40, 2]], lin(g, -30, -30, 30, 30, ['#e8fff0', '#a8d8b8', '#5a9a90']), 0.7);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) ell(g, i * 18 + (j % 2) * 3, j * 16, 3.5, 3.5, '#3a6a70');
    line(g, [[-36, 12], [-22, 8], [-18, 18]], '#3a6a70', 2.5);
  },
  coin(g) {
    O(g, 0, 0, 34, 34, rad(g, -10, -12, 3, 44, ['#fff6c0', '#f0c040', '#b07018']), 5);
    O(g, 0, 0, 24, 24, 'rgba(0,0,0,0)', 0); g.strokeStyle = '#b07018'; g.lineWidth = 4; g.stroke();
    text(g, '8', 0, 3, 36, '#9a5c14');
  },
  bottle(g) {
    g.rotate(0.9);
    P(g, [[-18, 40], [-20, -6], [-8, -22], [-8, -38], [8, -38], [8, -22], [20, -6], [18, 40]], lin(g, -20, 0, 20, 0, ['#b8f0d8', '#58b898', '#2a7868']), 0.6);
    P(g, [[-10, 30], [-10, -4], [10, -4], [10, 30]], '#f8e8c0', 0.3, 2.5);
    line(g, [[-10, 12], [10, 12]], '#d83a3a', 4);
    Q(g, [[-7, -48], [7, -48], [7, -37], [-7, -37]], '#b88050', 3);
    line(g, [[-13, 0], [-13, 30]], 'rgba(255,255,255,0.7)', 3);
  },
};

export function icon(g, id, x, y, size, rot = 0) {
  const f = ICONS[id];
  if (!f) return;
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(size / 100, size / 100); f(g); g.restore();
}
const iconCache = {};
export function iconURL(id) {
  if (!iconCache[id]) {
    const c = canvas(128, 128), g = c.getContext('2d');
    icon(g, id, 64, 64, 104);
    iconCache[id] = c.toDataURL();
  }
  return iconCache[id];
}
