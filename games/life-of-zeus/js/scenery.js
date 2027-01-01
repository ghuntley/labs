// Painted backdrops. Each scene is a sky plus pre-rendered parallax layers.
// Layer space: x centred on 0, y = 0 at the floor line, negative is up.
import { TAU, rng, lerp, clamp, hash } from './util.js';
import { canvas, lin, rad, rgba, mix, dark, light, glow, puff, circle, ellipse, poly, blob, line, limb, grain, INK, meander, star, keraunos } from './paint.js';

const LW = 2600, TOP = -1300, BOT = 500;

function layer(par, draw, { top = TOP, bot = BOT, w = LW, res = 0.75 } = {}) {
  const cv = canvas(w * res, (bot - top) * res), c = cv.getContext('2d');
  c.scale(res, res); c.translate(w / 2, -top);
  draw(c, w);
  return { par, cv, w, top, h: bot - top, y0: 0, y1: bot - top };
}
// Find the painted rows so empty sky is never blitted.
function trim(L) {
  const sw = 64, sh = 256, s = canvas(sw, sh), g = s.getContext('2d', { willReadFrequently: true });
  g.drawImage(L.cv, 0, 0, sw, sh); const d = g.getImageData(0, 0, sw, sh).data;
  let a = -1, b = -1;
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) if (d[(y * sw + x) * 4 + 3] > 2) { if (a < 0) a = y; b = y; break; }
  if (a < 0) return L;
  L.y0 = Math.max(0, ((a - 3) / sh) * L.h); L.y1 = Math.min(L.h, ((b + 4) / sh) * L.h);
  return L;
}

// ---------------------------------------------------------------- primitives
function ridge(c, w, base, amp, seed, col, { rough = 1, peaks = 5, bottom = BOT, jag = 0.25 } = {}) {
  const r = rng(seed), pts = [], n = 90;
  const ph = [r() * 9, r() * 9, r() * 9];
  for (let i = 0; i <= n; i++) {
    const u = i / n, x = -w / 2 + u * w;
    let y = Math.sin(u * peaks * 3.1 + ph[0]) * 0.5 + Math.sin(u * peaks * 7.3 + ph[1]) * 0.28 * rough + Math.sin(u * 41 + ph[2]) * 0.1 * rough;
    y = base - (Math.abs(y) * 0.6 + y * 0.5 + 0.4) * amp - r() * amp * jag * 0.3;
    pts.push(x, y);
  }
  poly(c, [-w / 2, bottom, ...pts, w / 2, bottom], col);
  return pts;
}
function mountain(c, x, base, w, h, lit, shade, seed, snow, ext = 400) {
  const r = rng(seed), pk = x + (r() - 0.5) * w * 0.15;
  const L = [], Rr = [];
  for (let i = 0; i <= 8; i++) { const u = i / 8; L.push(lerp(x - w / 2, pk, u) + (r() - 0.5) * 20, lerp(base, base - h, u ** 1.25) + (i % 8 ? (r() - 0.5) * h * 0.06 : 0)); }
  for (let i = 1; i <= 8; i++) { const u = i / 8; Rr.push(lerp(pk, x + w / 2, u) + (r() - 0.5) * 20, lerp(base - h, base, 1 - (1 - u) ** 1.25) + (i < 8 ? (r() - 0.5) * h * 0.06 : 0)); }
  const all = [...L, ...Rr, x + w / 2, base + ext, x - w / 2, base + ext];
  poly(c, all, lit);
  c.save(); poly(c, all); c.clip();
  const sp = [pk, base - h - 5]; for (let i = 1; i <= 6; i++) sp.push(pk + (i % 2 ? 1 : -0.4) * w * 0.04 + i * w * 0.02, base - h + (h * i) / 6);
  poly(c, [...sp, pk + w * 0.1, base + 400, x + w, base + 400, x + w, base - h - 50], shade);
  for (let i = 0; i < 5; i++) { const sx = lerp(x - w * 0.35, pk, r()), sy = lerp(base - h * 0.6, base, r() * 0.7); poly(c, [sx, sy, sx + 30, sy + h * 0.3, sx - 10 + r() * 20, sy + h * 0.5], rgba(shade.startsWith('#') ? shade : '#000000', 0.35)); }
  if (snow) { const s = []; for (let i = 0; i <= 10; i++) s.push(pk - w * 0.3 + i * w * 0.06, base - h * (0.72 + (i % 2) * 0.08 + r() * 0.05)); poly(c, [pk - w * 0.3, base - h - 20, ...s, pk + w * 0.3, base - h - 20], snow); c.globalAlpha = 0.35; poly(c, [...sp, x + w, base, x + w, base - h - 50], shade); }
  c.restore();
  return [pk, base - h];
}
function cloud(c, x, y, s, lit, shade, seed, flat = 0.5) {
  const r = rng(seed), puffs = [];
  const n = 7 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) { const u = i / (n - 1) - 0.5; const rr = (40 + r() * 40) * (1 - Math.abs(u) * 1.1) * s; puffs.push([x + u * 300 * s, y - rr * 0.5 - r() * 20 * s * (1 - Math.abs(u)), rr]); }
  c.save();
  c.beginPath(); c.rect(x - 400 * s, y - 300 * s, 800 * s, 300 * s + 14 * s); c.clip();
  for (const [px, py, pr] of puffs) circle(c, px, py, pr, shade);
  c.beginPath(); for (const [px, py, pr] of puffs) { c.moveTo(px + pr, py); c.arc(px, py, pr, 0, TAU); } c.clip();
  for (const [px, py, pr] of puffs) circle(c, px - pr * 0.18, py - pr * (0.45 - flat * 0.3), pr * 0.92, lit);
  c.restore();
}
function cloudBank(c, w, y, s, lit, shade, seed) {
  const r = rng(seed);
  c.fillStyle = shade; c.fillRect(-w / 2, y, w, 900);
  for (let x = -w / 2; x < w / 2 + 200; x += 220 * s) cloud(c, x + r() * 80, y + 10 + r() * 20, s * (0.9 + r() * 0.6), lit, shade, seed + x);
}
function stars(c, w, top, bot, n, seed, col = '#ffffff') {
  const r = rng(seed);
  for (let i = 0; i < n; i++) { const x = (r() - 0.5) * w, y = lerp(top, bot, r() ** 1.3), s = r(); c.globalAlpha = 0.25 + r() * 0.7; circle(c, x, y, 0.7 + s * s * 2.2, col); if (s > 0.97) star(c, x, y, 9, 4, 0.15, 0, col); }
  c.globalAlpha = 1;
}
function column(c, x, base, w, h, lit, shade, { broken = 0, cap = true } = {}) {
  const top = base - h;
  c.fillStyle = lin(c, x - w / 2, 0, x + w / 2, 0, [[0, lit], [0.45, lit], [1, shade]]);
  if (broken) poly(c, [x - w / 2, base, x - w * 0.45, top + broken * 30, x - w * 0.1, top, x + w * 0.15, top + broken * 40, x + w * 0.45, top + broken * 15, x + w / 2, base]), c.fill();
  else { c.beginPath(); c.moveTo(x - w / 2, base); c.lineTo(x - w * 0.42, top); c.lineTo(x + w * 0.42, top); c.lineTo(x + w / 2, base); c.fill(); }
  c.fillStyle = rgba('#000000', 0.12);
  for (let i = 1; i < 6; i++) c.fillRect(x - w / 2 + (w * i) / 6, top + (broken ? 50 : 10), Math.max(1.5, w * 0.05), h - (broken ? 60 : 20));
  c.fillStyle = shade; c.fillRect(x - w * 0.65, base - w * 0.22, w * 1.3, w * 0.22);
  c.fillStyle = lit; c.fillRect(x - w * 0.65, base - w * 0.22, w * 0.7, w * 0.22);
  if (cap && !broken) {
    c.fillStyle = lit; c.fillRect(x - w * 0.7, top - w * 0.28, w * 1.4, w * 0.28);
    c.fillStyle = shade; c.fillRect(x + w * 0.1, top - w * 0.28, w * 0.6, w * 0.28);
    circle(c, x - w * 0.55, top - 2, w * 0.16, lit); circle(c, x + w * 0.55, top - 2, w * 0.16, shade);
  }
}
function temple(c, x, base, w, h, lit, shade, roof = shade, n = 6) {
  const ch = h * 0.62;
  c.fillStyle = shade; c.fillRect(x - w / 2, base - ch - h * 0.08, w, ch);
  c.fillStyle = rgba('#000000', 0.25); c.fillRect(x - w * 0.46, base - ch - h * 0.08, w * 0.92, ch);
  for (let i = 0; i < n; i++) { const cx = x - w / 2 + (w * (i + 0.5)) / n; c.fillStyle = lit; c.fillRect(cx - w / n / 4, base - ch - h * 0.08, w / n / 2, ch); c.fillStyle = shade; c.fillRect(cx, base - ch - h * 0.08, w / n / 4, ch); }
  c.fillStyle = lit; c.fillRect(x - w * 0.54, base - h * 0.08, w * 1.08, h * 0.08); c.fillRect(x - w * 0.53, base - h * 0.78, w * 1.06, h * 0.09);
  poly(c, [x - w * 0.56, base - h * 0.78, x, base - h, x + w * 0.56, base - h * 0.78], roof);
  poly(c, [x - w * 0.4, base - h * 0.81, x, base - h * 0.95, x + w * 0.4, base - h * 0.81], shade);
}
function cypress(c, x, base, h, col, lit) {
  blob(c, [x, base - h, x + h * 0.09, base - h * 0.6, x + h * 0.11, base - h * 0.2, x, base, x - h * 0.11, base - h * 0.2, x - h * 0.09, base - h * 0.6], col);
  if (lit) blob(c, [x, base - h, x - h * 0.02, base - h * 0.5, x - h * 0.03, base - 4, x - h * 0.1, base - h * 0.2, x - h * 0.08, base - h * 0.6], lit);
}
function olive(c, x, base, s, trunk, leaf, lit, seed) {
  const r = rng(seed);
  limb(c, x, base, x + 8 * s, base - 60 * s, 10 * s, 6 * s, trunk); limb(c, x + 6 * s, base - 50 * s, x - 30 * s, base - 90 * s, 5 * s, 3 * s, trunk); limb(c, x + 8 * s, base - 55 * s, x + 36 * s, base - 95 * s, 5 * s, 3 * s, trunk);
  const bl = []; for (let i = 0; i < 9; i++) bl.push([x + (r() - 0.5) * 110 * s, base - (95 + r() * 40) * s, (20 + r() * 16) * s]);
  for (const [a, b, q] of bl) circle(c, a, b, q, leaf);
  for (const [a, b, q] of bl) circle(c, a - q * 0.25, b - q * 0.3, q * 0.6, lit);
}
function rays(c, x, y, n, len, spread, dir, col, a, seed) {
  const r = rng(seed); c.save(); c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const an = dir + (r() - 0.5) * spread, wd = 0.02 + r() * 0.05;
    c.fillStyle = lin(c, x, y, x + Math.cos(an) * len, y + Math.sin(an) * len, [rgba(col, a), rgba(col, 0)]);
    poly(c, [x, y, x + Math.cos(an - wd) * len, y + Math.sin(an - wd) * len, x + Math.cos(an + wd) * len, y + Math.sin(an + wd) * len]); c.fill();
  }
  c.restore();
}
function rockWall(c, side, w, col, rim, seed, reach = 500, top = TOP) {
  const r = rng(seed), edge = side * (w / 2), pts = [edge, top];
  const inner = [];
  for (let y = top; y <= BOT; y += 70) { const u = (y - top) / (BOT - top); inner.push(side * (w / 2 - reach * (0.55 + 0.45 * Math.sin(u * 5 + seed) * 0.5 + 0.3 * (1 - u)) - r() * 60), y); }
  poly(c, [...pts, ...inner, edge, BOT], col);
  if (rim) { c.strokeStyle = rim; c.lineWidth = 5; c.beginPath(); for (let i = 0; i < inner.length; i += 2) c.lineTo(inner[i], inner[i + 1]); c.stroke(); }
}
function stalactites(c, w, y, n, len, col, rim, seed) {
  const r = rng(seed); c.fillStyle = col; c.fillRect(-w / 2, TOP - 10, w, y - TOP + 10);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + r()) * (w / n), sw = 20 + r() * 50, l = len * (0.3 + r());
    poly(c, [x - sw, y - 5, x - sw * 0.3, y + l * 0.6, x, y + l, x + sw * 0.4, y + l * 0.5, x + sw, y - 5], col);
    if (rim) poly(c, [x - sw, y - 5, x - sw * 0.3, y + l * 0.6, x, y + l, x - sw * 0.1, y + l * 0.5, x - sw * 0.6, y], rim);
  }
}
function chain(c, x0, y0, x1, y1, sag, col, s = 1) {
  const n = Math.floor(Math.hypot(x1 - x0, y1 - y0) / (16 * s));
  c.strokeStyle = col; c.lineWidth = 4 * s;
  for (let i = 0; i <= n; i++) { const u = i / n, x = lerp(x0, x1, u), y = lerp(y0, y1, u) + Math.sin(u * Math.PI) * sag; const a = Math.atan2(y1 - y0 + Math.cos(u * Math.PI) * sag * 3.14, x1 - x0); ellipse(c, x, y, 10 * s, (i % 2 ? 2.5 : 6) * s, null, a); c.stroke(); }
}
export { chain };

// ---------------------------------------------------------------- floors
function floorStrip(kind, P) {
  return (c, w) => {
    const r = rng(kind.length * 7 + 1);
    c.fillStyle = lin(c, 0, 0, 0, 420, [P.top, P.mid, P.deep]); c.fillRect(-w / 2, 0, w, 520);
    if (P.style === 'tiles') {
      c.fillStyle = P.edge; c.fillRect(-w / 2, 0, w, 8);
      c.fillStyle = rgba('#000000', 0.18); for (let x = -w / 2; x < w / 2; x += 120) { c.fillRect(x, 8, 3, 40); }
      c.fillRect(-w / 2, 48, w, 3);
      if (P.trim) { c.fillStyle = rgba('#000000', 0.25); c.fillRect(-w / 2, 56, w, 34); meander(c, -w / 2, 60, w, 26, P.trim, 3.5); }
      for (let i = 0; i < 40; i++) { c.fillStyle = rgba('#ffffff', 0.04); c.fillRect((r() - 0.5) * w, 10 + r() * 30, 60 + r() * 80, 3); }
    } else if (P.style === 'cloud') {
      for (let x = -w / 2; x < w / 2; x += 46) circle(c, x + r() * 20, 22 + r() * 8, 26 + r() * 14, P.top);
      for (let x = -w / 2; x < w / 2; x += 70) circle(c, x + r() * 30, 70 + r() * 30, 40 + r() * 20, P.mid);
      c.fillStyle = lin(c, 0, 80, 0, 420, [P.mid, P.deep]); c.fillRect(-w / 2, 90, w, 430);
    } else {
      for (let i = 0; i < 160; i++) { const x = (r() - 0.5) * w, y = 14 + r() ** 1.5 * 300, s = 8 + r() * 40; poly(c, [x - s, y, x - s * 0.4, y - s * 0.4, x + s * 0.6, y - s * 0.3, x + s, y + s * 0.1, x, y + s * 0.35], r() < 0.5 ? rgba('#000000', 0.16) : rgba('#ffffff', 0.05)); }
      c.fillStyle = P.edge; c.beginPath(); c.moveTo(-w / 2, 0);
      for (let x = -w / 2; x <= w / 2; x += 30) c.lineTo(x, -2 - r() * 3);
      for (let x = w / 2; x >= -w / 2; x -= 30) c.lineTo(x, 8 + r() * 10);
      c.fill();
      if (P.grass) for (let i = 0; i < 500; i++) { const x = (r() - 0.5) * w, h = 6 + r() * 16; poly(c, [x - 4, 6, x + (r() - 0.5) * 10, -h, x + 4, 6], r() < 0.5 ? P.grass : P.edge); }
      if (P.cracks) { c.strokeStyle = P.cracks; c.lineWidth = 3; for (let i = 0; i < 26; i++) { let x = (r() - 0.5) * w, y = 20 + r() * 60; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 50; y += 12 + r() * 20; c.lineTo(x, y); } c.stroke(); } }
    }
  };
}

// ---------------------------------------------------------------- scenes
const S = {};

S.void = () => ({ sky: ['#020208', '#07060f', '#0d0a1c'], layers: [layer(0.1, (c, w) => { stars(c, w, -1300, 400, 260, 3, '#aab8ff'); for (let i = 0; i < 8; i++) puff(c, Math.sin(i * 2.4) * 700, -300 + Math.cos(i * 1.7) * 300, 400, i % 2 ? '#1a1440' : '#0e1c3a', 0.5); })], amb: 'motes', ambCol: '#8aa0ff', fog: '#000000' });

S.chamber = () => ({
  sky: ['#070a1e', '#1a1840', '#4a2a50'], amb: 'motes', ambCol: '#ffcf8a',
  layers: [
    layer(0.05, (c, w) => { stars(c, w, -1300, -200, 220, 5); glow(c, -420, -560, 380, '#6a70c0', 0.5); circle(c, -420, -560, 90, '#f4ecd8'); circle(c, -395, -580, 18, '#e0d6c0'); circle(c, -450, -530, 12, '#e0d6c0'); circle(c, -440, -600, 8, '#e0d6c0'); }),
    layer(0.15, (c, w) => { mountain(c, -700, -80, 1100, 380, '#2c2858', '#1e1a40', 4); mountain(c, 600, -80, 1300, 460, '#2c2858', '#1e1a40', 8); ridge(c, w, -40, 120, 3, '#1a1636'); }),
    layer(0.5, (c, w) => {
      // great arch of the bedchamber
      c.fillStyle = '#150f24'; c.beginPath(); c.rect(-w / 2, TOP, w, BOT - TOP);
      c.moveTo(-620, 10); c.lineTo(-620, -420); c.bezierCurveTo(-620, -900, 620, -900, 620, -420); c.lineTo(620, 10); c.closePath(); c.fill('evenodd');
      c.strokeStyle = '#3a2c58'; c.lineWidth = 26; c.beginPath(); c.moveTo(-630, 10); c.lineTo(-630, -420); c.bezierCurveTo(-630, -910, 630, -910, 630, -420); c.lineTo(630, 10); c.stroke();
      c.strokeStyle = '#8a6a3a'; c.lineWidth = 3; c.beginPath(); c.moveTo(-646, 10); c.lineTo(-646, -420); c.bezierCurveTo(-646, -930, 646, -930, 646, -420); c.lineTo(646, 10); c.stroke();
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++) column(c, s * (760 + i * 230), 10, 90, 900, '#3a2e55', '#1c1530');
        // drapes
        const x = s * 600; c.fillStyle = lin(c, x - 100, 0, x + 100, 0, ['#5a1838', '#8a2a4a', '#4a1230']);
        blob(c, [x - s * 160, -760, x + s * 60, -700, x + s * 60, 20, x - s * 40, 20, x - s * 10, -260, x - s * 60, -520], null, 0.6); c.fill();
        c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 6; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(x - s * (120 - i * 40), -720); c.quadraticCurveTo(x - s * 10, -400, x + s * (i * 22 - 30), 10); c.stroke(); }
        c.fillStyle = '#c89a48'; c.fillRect(x - 50 + s * 20, -290, 100, 14);
      }
    }),
  ],
  floor: { style: 'tiles', top: '#4a3c66', mid: '#241a38', deep: '#0c0816', edge: '#8a78b0', trim: '#a07a40' }, plat: 'marble', lights: [[-560, -200, '#ff9a50'], [560, -200, '#ff9a50']], torches: true,
});

S.cave = () => ({
  sky: ['#0a1838', '#1f4a78', '#e89a6a'], amb: 'fireflies', ambCol: '#ffe08a', dawn: ['#2a5a9a', '#f0a070', '#ffe0a0'],
  layers: [
    layer(0.05, (c, w) => { stars(c, w, -1300, -500, 120, 11); glow(c, 150, -250, 500, '#ff9a5a', 0.55); circle(c, 150, -250, 70, '#ffe2b0'); }),
    layer(0.12, (c, w) => {
      c.fillStyle = lin(c, 0, -230, 0, 100, ['#e0a080', '#3a6a98', '#1a3a60']); c.fillRect(-w / 2, -230, w, 700);
      const r = rng(4); for (let i = 0; i < 160; i++) { const y = -225 + r() ** 1.5 * 260, x = 150 + (r() - 0.5) * (200 + (y + 230) * 5); c.fillStyle = rgba('#ffe0b0', 0.5 - (y + 230) / 700); c.fillRect(x, y, 20 + r() * 60, 2.5); }
      mountain(c, -420, -228, 600, 130, '#6a6a98', '#4a4a78', 21, null, 0); mountain(c, 480, -228, 420, 80, '#7a6a98', '#5a4a78', 22, null, 0);
    }),
    layer(0.3, (c, w) => { ridge(c, w, -60, 110, 8, '#2a4a5a'); for (let i = 0; i < 12; i++) cypress(c, -900 + i * 170 + hash(i) * 60, -90, 120 + hash(i + 3) * 90, '#22404e', '#3a6070'); olive(c, -250, -70, 1.3, '#1e3440', '#2a5058', '#4a7a78', 3); }),
    layer(0.6, (c, w) => {
      // the cave mouth
      const r = rng(17); c.fillStyle = '#1c1626'; c.beginPath(); c.rect(-w / 2, TOP, w, BOT - TOP);
      const pts = []; for (let i = 0; i <= 40; i++) { const a = Math.PI + (i / 40) * Math.PI, rx = 640 + r() * 50, ry = 560 + r() * 50; pts.push(Math.cos(a) * rx, -60 + Math.sin(a) * ry); }
      c.moveTo(-660, 60); for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.lineTo(660, 60); c.closePath(); c.fill('evenodd');
      c.save(); c.clip('evenodd');
      c.strokeStyle = '#4a3a50'; c.lineWidth = 90; c.beginPath(); for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.stroke();
      c.strokeStyle = '#7a5a60'; c.lineWidth = 26; c.stroke();
      for (let i = 0; i < 90; i++) { const x = (r() - 0.5) * w, y = -r() * 1000; poly(c, [x, y, x + 80, y + 20, x + 50, y + 90, x - 30, y + 60], r() < 0.5 ? 'rgba(255,200,180,0.04)' : 'rgba(0,0,0,0.2)'); }
      c.restore();
      // hanging vines
      for (let i = 0; i < 26; i++) { const k = 6 + Math.floor(r() * 28), x = pts[k * 2], y = pts[k * 2 + 1], l = 40 + r() * 130; c.strokeStyle = '#2e5a3a'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y - 10); c.quadraticCurveTo(x + 10, y + l / 2, x, y + l); c.stroke(); for (let j = 10; j < l; j += 16) ellipse(c, x + (j % 32 > 16 ? 6 : -4), y + j, 8, 4, j % 3 ? '#3e7a48' : '#5a9a58', j); }
      stalactites(c, w, -760, 40, 160, '#140f1c', '#2a2034', 5);
    }),
  ],
  floor: { top: '#5a4a48', mid: '#2e2430', deep: '#120c16', edge: '#6a8a4a', grass: '#4a7a40' }, plat: 'rock',
});

S.hall = () => ({
  sky: ['#1a0c10', '#3a1a18', '#6a3020'], amb: 'embers', ambCol: '#ffb060',
  layers: [
    layer(0.2, (c, w) => {
      for (let i = -6; i <= 6; i++) {
        const x = i * 230; c.fillStyle = lin(c, 0, -700, 0, -100, ['#ffcf80', '#e0703a', '#7a2a20']);
        c.beginPath(); c.moveTo(x - 70, -120); c.lineTo(x - 70, -560); c.arc(x, -560, 70, Math.PI, 0); c.lineTo(x + 70, -120); c.fill();
        c.fillStyle = 'rgba(60,20,20,0.6)'; c.fillRect(x - 4, -630, 8, 520); c.fillRect(x - 70, -400, 140, 8);
      }
      c.fillStyle = lin(c, 0, -300, 0, 0, ['rgba(58,26,24,0)', '#2a1214']); c.fillRect(-w / 2, -300, w, 800);
    }),
    layer(0.45, (c, w) => {
      c.fillStyle = '#24100f'; c.fillRect(-w / 2, TOP, w, 560);
      c.fillStyle = '#4a2420'; c.fillRect(-w / 2, -760, w, 70); meander(c, -w / 2, -748, w, 44, '#c8903a', 6);
      for (let i = -5; i <= 5; i++) {
        const x = i * 300 + 150; column(c, x, 10, 100, 680, '#8a5a40', '#3a1c18');
        if (i % 2 === 0) { const bx = x + 150; poly(c, [bx - 60, -690, bx + 60, -690, bx + 60, -380, bx, -330, bx - 60, -380], '#7a1424'); poly(c, [bx + 10, -690, bx + 60, -690, bx + 60, -380, bx + 10, -340], 'rgba(0,0,0,0.25)');
          c.strokeStyle = '#d8a040'; c.lineWidth = 5; c.beginPath(); c.arc(bx, -540, 34, 0, TAU); c.stroke(); c.beginPath(); c.arc(bx + 8, -548, 26, 1.2, 4.4); c.lineWidth = 8; c.stroke(); line(c, bx - 60, -670, bx + 60, -670, '#d8a040', 6); }
      }
    }),
  ],
  floor: { style: 'tiles', top: '#7a4a34', mid: '#3a1e1a', deep: '#140808', edge: '#d8a060', trim: '#c8903a' }, plat: 'bronze', lights: [[-600, -260, '#ff8a3a'], [0, -300, '#ff8a3a'], [600, -260, '#ff8a3a']], torches: true,
});

S.tartarus = () => ({
  sky: ['#07040a', '#1e0a14', '#7a1e14'], amb: 'embers', ambCol: '#ff7a3a',
  layers: [
    layer(0.08, (c, w) => { glow(c, 0, 0, 1100, '#ff4a1a', 0.5, 0.5); ridge(c, w, -150, 500, 31, '#3a1220', { peaks: 9, jag: 1 }); c.fillStyle = lin(c, 0, -400, 0, 0, ['rgba(255,80,30,0)', 'rgba(255,90,30,0.35)']); c.fillRect(-w / 2, -400, w, 900); }),
    layer(0.25, (c, w) => {
      const r = rng(8);
      for (let i = 0; i < 12; i++) { const x = -1200 + i * 220 + r() * 80, h = 300 + r() * 500, bw = 50 + r() * 70; poly(c, [x - bw, 300, x - bw * 0.6, -h * 0.7, x - bw * 0.1, -h, x + bw * 0.5, -h * 0.8, x + bw, 300], '#220c16'); poly(c, [x - bw, 300, x - bw * 0.6, -h * 0.7, x - bw * 0.1, -h, x - bw * 0.3, -h * 0.6, x - bw * 0.6, 300], '#4a1a22'); }
      // river of fire
      c.fillStyle = lin(c, 0, -90, 0, 40, ['#ffcf5a', '#ff5a1a', '#a01a10']); c.fillRect(-w / 2, -70, w, 500);
      for (let i = 0; i < 80; i++) { c.fillStyle = r() < 0.5 ? 'rgba(255,240,160,0.6)' : 'rgba(120,20,10,0.5)'; c.fillRect((r() - 0.5) * w, -66 + r() * 70, 30 + r() * 90, 4); }
      ridge(c, w, -60, 60, 12, '#1a0a12', { peaks: 14 });
    }),
    layer(0.55, (c, w) => {
      for (let i = 0; i < 9; i++) { const x = -1100 + i * 280; chain(c, x, -1000, x + 60 - (i % 3) * 60, -380 - (i % 4) * 90, 10, '#120810', 1.6); }
      chain(c, -1300, -700, -200, -760, 220, '#160a12', 1.8); chain(c, 200, -780, 1300, -680, 240, '#160a12', 1.8);
      // bronze gate
      c.strokeStyle = '#2a1418'; c.lineWidth = 30; for (const s of [-1, 1]) { c.strokeRect(s * 1000 - 150, -620, 300, 640); for (let i = 1; i < 5; i++) line(c, s * 1000 - 150 + i * 60, -620, s * 1000 - 150 + i * 60, 0, '#2a1418', 14); }
      stalactites(c, w, -820, 46, 240, '#0e060c', '#3a1420', 9);
    }),
  ],
  floor: { top: '#3a2228', mid: '#1e1016', deep: '#0a0408', edge: '#8a4a3a', cracks: 'rgba(255,110,40,0.55)' }, plat: 'basalt',
});

S.war = () => ({
  sky: ['#1c1030', '#8a2e3a', '#f5a04a'], amb: 'ash', ambCol: '#ffcf90', storm: ['#0c0818', '#3a1838', '#a8402e'],
  layers: [
    layer(0.04, (c, w) => { glow(c, 0, -260, 700, '#ffb060', 0.7); circle(c, 0, -260, 120, '#ffe0a0'); rays(c, 0, -260, 16, 1300, 3.2, -Math.PI / 2, '#ffb070', 0.12, 4);
      for (let i = 0; i < 9; i++) cloud(c, -1200 + i * 300, -620 - (i % 3) * 130, 1.5, '#c8605a', '#5a2440', 40 + i); }),
    layer(0.1, (c, w) => {
      const [ox, oy] = mountain(c, -720, -60, 1200, 640, '#c88a8a', '#6a4a78', 51, '#fff0e8');
      temple(c, ox, oy + 40, 150, 90, '#fff4e0', '#c8a0b0', '#f0c060'); glow(c, ox, oy, 200, '#fff0c0', 0.5);
      const [tx, ty] = mountain(c, 760, -60, 1200, 600, '#7a4a5a', '#3a2238', 52);
      for (let i = 0; i < 5; i++) { const x = tx - 90 + i * 45, h = 80 + ((i * 37) % 70); poly(c, [x - 22, ty + 90, x - 18, ty + 60 - h, x, ty + 30 - h, x + 18, ty + 60 - h, x + 22, ty + 90], '#2a1424'); c.fillStyle = '#ff7a3a'; c.fillRect(x - 3, ty + 70 - h, 6, 14); }
      glow(c, tx, ty, 220, '#ff4a2a', 0.4);
    }),
    layer(0.22, (c, w) => { ridge(c, w, -80, 200, 61, '#6a3448', { peaks: 6 }); c.fillStyle = lin(c, 0, -260, 0, 0, ['rgba(245,160,74,0)', 'rgba(245,140,74,0.5)']); c.fillRect(-w / 2, -260, w, 700); }),
    layer(0.45, (c, w) => {
      ridge(c, w, -20, 90, 62, '#3a1c2c', { peaks: 8 });
      const r = rng(5);
      // distant phalanx
      for (let i = 0; i < 160; i++) { const x = (r() - 0.5) * w, y = -40 - r() * 30; c.fillStyle = '#2e1626'; c.fillRect(x, y - 26, 7, 30); circle(c, x + 3, y - 30, 5, '#2e1626'); line(c, x + 8, y, x + 12, y - 70 - r() * 20, '#2e1626', 2); }
      for (let i = 0; i < 7; i++) { const x = -1100 + i * 360 + r() * 100; column(c, x, 20, 60, 150 + r() * 220, '#6a3a48', '#2e1626', { broken: 1 }); }
    }),
  ],
  floor: { top: '#6a4038', mid: '#3a2024', deep: '#160a10', edge: '#c88a5a' }, plat: 'rock',
});

const olympus = (dusk = false) => () => {
  const K = dusk ? { sky: ['#141432', '#5a4a7a', '#d89a8a'], lit: '#c8b0c8', sh: '#6a5a88', far: '#8a7aa8', m1: '#b8a8c0', m2: '#6e6488', sun: '#ffb0a0' }
    : { sky: ['#1e5ab8', '#6ab0e8', '#ffe8c0'], lit: '#ffffff', sh: '#b8c8ec', far: '#8aa8d8', m1: '#fffaf0', m2: '#c8c0d0', sun: '#fff0c0' };
  return {
    sky: K.sky, amb: dusk ? 'ash' : 'motes', ambCol: dusk ? '#c8b8e0' : '#fff4c0', storm: ['#12080e', '#4a1418', '#c8502a'],
    layers: [
      layer(0.04, (c, w) => { const sy = dusk ? -230 : -560; glow(c, -300, sy, 700, K.sun, 0.6); circle(c, -300, sy, dusk ? 110 : 70, '#fffaf0'); rays(c, -300, sy, 18, 1400, TAU, 0, K.sun, dusk ? 0.05 : 0.1, 7); if (dusk) stars(c, w, -1300, -600, 160, 77); }),
      layer(0.1, (c, w) => { for (let i = 0; i < 8; i++) cloud(c, -1200 + i * 340, -520 - ((i * 97) % 260), 1.1 + (i % 3) * 0.3, K.lit, K.sh, 70 + i); }),
      layer(0.2, (c, w) => {
        // floating sanctuaries
        const isl = (x, y, s, seed) => {
          const r = rng(seed), rk = dusk ? '#5e5478' : '#a898b0', rl = dusk ? '#84789a' : '#d8c8c8';
          const under = [x - 210 * s, y]; for (let i = 1; i < 12; i++) { const u = i / 12; under.push(x + (u - 0.5) * 420 * s, y + (Math.sin(u * Math.PI) ** 1.5 * 190 + r() * 40) * s + 10); } under.push(x + 210 * s, y);
          poly(c, under, rk);
          c.save(); poly(c, under); c.clip(); for (let i = 0; i < 6; i++) { const ux = x - 200 * s + i * 45 * s; poly(c, [ux, y, ux + 40 * s, y, ux + 60 * s, y + 220 * s, ux + 30 * s, y + 200 * s], i % 2 ? rl : mix(rl, rk, 0.5)); } c.restore();
          if (!dusk) { c.fillStyle = 'rgba(220,240,255,0.7)'; c.fillRect(x + 90 * s, y, 14 * s, 260 * s); c.fillStyle = 'rgba(255,255,255,0.8)'; c.fillRect(x + 94 * s, y, 4 * s, 260 * s); }
          if (dusk) for (let i = 0; i < 5; i++) column(c, x - 120 * s + i * 60 * s, y, 26 * s, (60 + r() * 120) * s, K.m1, K.m2, { broken: 1 });
          else { temple(c, x, y - 4, 250 * s, 180 * s, K.m1, K.m2, '#f0c860'); cypress(c, x - 165 * s, y, 130 * s, '#3a7a5a', '#5a9a6a'); cypress(c, x + 165 * s, y, 110 * s, '#3a7a5a', '#5a9a6a'); }
          for (let i = 0; i <= 14; i++) ellipse(c, x + (i / 14 - 0.5) * 410 * s, y + 2, 26 * s, (10 + r() * 8) * s, dusk ? '#5a6a6a' : i % 2 ? '#7ab86a' : '#68a85e');
        };
        isl(-650, -330, 1.1, 1); isl(620, -420, 0.9, 2); isl(80, -560, 0.5, 3); isl(-1150, -480, 0.7, 4); isl(1150, -300, 0.8, 5);
        cloudBank(c, w, -170, 1.3, mix(K.lit, K.far, 0.3), mix(K.sh, K.far, 0.5), 81);
      }),
      layer(0.4, (c, w) => { cloudBank(c, w, -70, 1.1, K.lit, K.sh, 82); }),
    ],
    floor: dusk ? { style: 'tiles', top: '#8a80a0', mid: '#4a4262', deep: '#1a1630', edge: '#c8c0d8', trim: '#8a7a9a' } : { style: 'tiles', top: '#e6dccb', mid: '#9a94b4', deep: '#3e4a7a', edge: '#fffaf0', trim: '#c8962e' },
    plat: dusk ? 'marble' : 'cloud',
  };
};
S.olympus = olympus(false);
S.dusk = olympus(true);
S.pantheon = () => {
  const s = olympus(false)();
  s.sky = ['#1a1450', '#7a3a8a', '#ffa070']; s.amb = 'embers'; s.ambCol = '#ffd890';
  s.layers = [
    layer(0.04, (c, w) => { stars(c, w, -1300, -500, 200, 91); glow(c, 0, -380, 800, '#ff9a70', 0.5); rays(c, 0, -380, 22, 1500, TAU, 0, '#ffc090', 0.08, 3);
      c.strokeStyle = 'rgba(255,220,160,0.35)'; c.lineWidth = 3; for (const r of [260, 300, 420]) { circle(c, 0, -380, r); c.stroke(); }
      for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; line(c, Math.cos(a) * 300, -380 + Math.sin(a) * 300, Math.cos(a) * (i % 2 ? 330 : 420), -380 + Math.sin(a) * (i % 2 ? 330 : 420), 'rgba(255,220,160,0.35)', 3); } }),
    layer(0.15, (c, w) => { for (let i = 0; i < 8; i++) cloud(c, -1200 + i * 340, -480 - ((i * 97) % 200), 1.3, '#e88a8a', '#7a3a7a', 90 + i); mountain(c, -800, -100, 900, 420, '#8a4a8a', '#4a2a6a', 5); mountain(c, 850, -100, 900, 460, '#8a4a8a', '#4a2a6a', 6); }),
    layer(0.35, (c, w) => { for (let i = -5; i <= 5; i++) if (Math.abs(i) > 1) column(c, i * 240, -40, 70, 460, '#c89ab0', '#5a3a70', { broken: i % 3 === 0 ? 1 : 0 }); cloudBank(c, w, -60, 1.2, '#f0a8a0', '#8a4a88', 93); }),
  ];
  s.floor = { style: 'tiles', top: '#e8c8c0', mid: '#8a6a90', deep: '#2a1a40', edge: '#fff0e0', trim: '#e8b050' }; s.plat = 'marble';
  return s;
};

S.loom = () => ({
  sky: ['#04030c', '#120c2a', '#2a1a48'], amb: 'motes', ambCol: '#ffe08a',
  layers: [
    layer(0.05, (c, w) => {
      stars(c, w, -1300, 0, 400, 101, '#d8d0ff');
      for (let i = 0; i < 10; i++) puff(c, Math.sin(i * 2.1) * 900, -400 + Math.cos(i * 1.3) * 250, 380, ['#3a1a6a', '#1a2a6a', '#5a1a5a'][i % 3], 0.45);
      // constellations
      const r = rng(3); c.strokeStyle = 'rgba(200,190,255,0.25)'; c.lineWidth = 1.5;
      for (let k = 0; k < 9; k++) { let x = (r() - 0.5) * 2000, y = -300 - r() * 600; c.beginPath(); c.moveTo(x, y); for (let i = 0; i < 5; i++) { circle(c, x, y, 3.5, '#ffffff'); c.lineTo(x, y); x += (r() - 0.5) * 160; y += (r() - 0.5) * 120; c.lineTo(x, y); c.moveTo(x, y); } c.stroke(); }
    }),
    layer(0.2, (c, w) => {
      // the great wheel of the spindle
      c.strokeStyle = 'rgba(240,200,110,0.22)';
      for (const [r, lw] of [[520, 10], [480, 3], [360, 6], [200, 3]]) { c.lineWidth = lw; circle(c, 0, -420, r); c.stroke(); }
      for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU; line(c, Math.cos(a) * 480, -420 + Math.sin(a) * 480, Math.cos(a) * (i % 4 ? 500 : 520), -420 + Math.sin(a) * (i % 4 ? 500 : 520), 'rgba(240,200,110,0.3)', 3); }
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; line(c, Math.cos(a) * 200, -420 + Math.sin(a) * 200, Math.cos(a) * 360, -420 + Math.sin(a) * 360, 'rgba(240,200,110,0.15)', 3); }
    }),
    layer(0.4, (c, w) => { const r = rng(12); for (let i = 0; i < 70; i++) { const x = (r() - 0.5) * w; c.fillStyle = lin(c, 0, -1100, 0, 0, ['rgba(240,200,110,0)', `rgba(240,200,110,${0.08 + r() * 0.22})`, 'rgba(240,200,110,0.02)']); c.fillRect(x, -1100, 1 + r() * 2.5, 1100); } }),
  ],
  floor: { style: 'tiles', top: '#2e2650', mid: '#161030', deep: '#05040c', edge: '#f0c860', trim: 'rgba(240,200,110,0.5)' }, plat: 'glass',
});
S.endcard = () => ({ sky: ['#000000', '#000000', '#050408'], layers: [], amb: null });

S.rome = () => ({
  sky: ['#2a5aa8', '#e89a78', '#ffdca0'], amb: 'motes', ambCol: '#fff0c0',
  layers: [
    layer(0.05, (c, w) => { glow(c, 300, -380, 600, '#ffd090', 0.6); circle(c, 300, -380, 80, '#fff4d8'); for (let i = 0; i < 7; i++) cloud(c, -1100 + i * 360, -560 - (i % 2) * 120, 1.2, '#fff0e0', '#e0a0a0', i + 3); }),
    layer(0.15, (c, w) => {
      ridge(c, w, -120, 160, 5, '#d8a0a0');
      c.fillStyle = '#c89098'; c.fillRect(-w / 2, -250, w, 26); for (let x = -w / 2; x < w / 2; x += 90) { c.fillRect(x, -230, 22, 400); c.beginPath(); c.moveTo(x, -226); c.lineTo(x + 90, -226); c.lineTo(x + 90, -190); c.arc(x + 56, -190, 34, 0, Math.PI, true); c.fill(); }
      const cx = 380; c.fillStyle = '#b87a80'; c.beginPath(); c.moveTo(cx - 400, 100); c.lineTo(cx - 400, -470); c.lineTo(cx + 120, -470); c.lineTo(cx + 200, -400); c.lineTo(cx + 260, -410); c.lineTo(cx + 400, -300); c.lineTo(cx + 400, 100); c.fill();
      for (let rI = 0; rI < 3; rI++) { c.fillStyle = '#d8a0a0'; c.fillRect(cx - 400, -350 - rI * 0 + -rI * 115 + 115 - 10, rI === 2 ? 560 : 800, 8);
        for (let i = 0; i < 13; i++) { const x = cx - 385 + i * 61, y = -170 - rI * 115; if ((rI === 2 && i > 8) || (rI === 1 && i > 11)) continue; c.fillStyle = '#7a4a68'; c.beginPath(); c.moveTo(x, y + 50); c.lineTo(x, y); c.arc(x + 18, y, 18, Math.PI, 0); c.lineTo(x + 36, y + 50); c.fill(); } }
    }),
    layer(0.4, (c, w) => {
      const r = rng(9); c.fillStyle = '#6a7a58'; c.fillRect(-w / 2, -60, w, 500);
      for (let i = 0; i < 16; i++) cypress(c, -1250 + i * 170 + r() * 50, -20, 200 + r() * 140, '#3a5a48', '#5a7a58');
      temple(c, -250, -10, 560, 400, '#f8ead6', '#b89a98', '#d8a060', 8);
      c.fillStyle = '#7a2a2a'; c.font = '900 22px Cinzel, serif'; c.textAlign = 'center'; c.fillText('IOVI OPTIMO MAXIMO', -250, -296);
    }),
  ],
  floor: { style: 'tiles', top: '#d8c0a8', mid: '#8a6a68', deep: '#3a2a38', edge: '#fff0dc', trim: '#a3202e' }, plat: 'marble',
});
S.museum = () => ({
  sky: ['#1e1010', '#5a2424', '#3a1a1a'], amb: 'motes', ambCol: '#ffe0b0',
  layers: [
    layer(0.5, (c, w) => {
      c.fillStyle = lin(c, 0, -900, 0, 0, ['#2a1414', '#7a2e2e', '#5a2222']); c.fillRect(-w / 2, TOP, w, BOT - TOP);
      c.fillStyle = 'rgba(255,200,150,0.04)'; for (let x = -w / 2; x < w / 2; x += 60) c.fillRect(x, -760, 30, 760);
      c.fillStyle = '#2e1a16'; c.fillRect(-w / 2, TOP, w, 540); c.fillStyle = '#c8a060'; c.fillRect(-w / 2, -770, w, 14); c.fillRect(-w / 2, -750, w, 4);
      c.fillStyle = '#3a2420'; c.fillRect(-w / 2, -150, w, 400); c.fillStyle = '#c8a060'; c.fillRect(-w / 2, -156, w, 8);
      for (let x = -w / 2; x < w / 2; x += 160) { c.strokeStyle = '#5a3a2a'; c.lineWidth = 4; c.strokeRect(x + 16, -130, 128, 100); }
      let k = 0;
      for (let x = -1200; x <= 1200; x += 400, k++) {
        if (x === 0) continue;
        glow(c, x, -560, 300, '#ffd8a0', 0.3);
        c.fillStyle = '#8a6a30'; c.fillRect(x - 125, -610, 250, 320); c.fillStyle = '#e0b860'; c.fillRect(x - 118, -603, 236, 306);
        c.save(); c.beginPath(); c.rect(x - 100, -585, 200, 270); c.clip();
        c.fillStyle = lin(c, 0, -585, 0, -315, [['#2a4a6a', '#3a2a4a', '#4a5a3a'][k % 3], '#c89060']); c.fillRect(x - 100, -585, 200, 270);
        cloud(c, x, -330, 0.7, '#f0d8b0', '#b08868', k);
        blob(c, [x - 70, -320, x - 50, -440, x, -460, x + 50, -440, x + 70, -320], ['#a3202e', '#2c56b5', '#e8e0d0'][k % 3]);
        circle(c, x, -490, 30, '#e8b890'); circle(c, x - 4, -508, 30, '#f4f0e8'); circle(c, x + 4, -488, 24, '#e8b890');
        blob(c, [x - 20, -482, x + 28, -482, x + 20, -440, x + 4, -420, x - 12, -440], '#f4f0e8');
        circle(c, x - 4, -494, 3, INK); circle(c, x + 14, -494, 3, INK);
        c.translate(x + 62, -480); c.rotate(-1.2 + k); keraunos(c, 110, 12); c.fillStyle = '#ffe070'; c.fill(); c.restore();
        c.fillStyle = '#e8dcc0'; c.fillRect(x - 40, -270, 80, 26); c.fillStyle = '#6a5a4a'; c.fillRect(x - 30, -262, 60, 3); c.fillRect(x - 30, -254, 40, 3);
      }
    }),
  ],
  floor: { style: 'tiles', top: '#8a5a3a', mid: '#4a2a1e', deep: '#1a0e0a', edge: '#c89060' }, plat: 'marble',
});
S.now = () => ({
  sky: ['#050820', '#1c1a50', '#8a3a80'], amb: 'motes', ambCol: '#80e0ff',
  layers: [
    layer(0.05, (c, w) => { stars(c, w, -1300, -500, 150, 8); circle(c, -450, -680, 55, '#f0f0ff'); glow(c, -450, -680, 240, '#8080ff', 0.4); }),
    layer(0.18, (c, w) => { const r = rng(5); for (let x = -w / 2; x < w / 2; x += 70) { const h = 250 + r() * 450, bw = 60 + r() * 50; c.fillStyle = r() < 0.5 ? '#231f55' : '#2c2766'; c.fillRect(x, -h, bw, h + 400); if (r() < 0.3) { c.fillRect(x + bw / 2 - 2, -h - 70, 4, 70); circle(c, x + bw / 2, -h - 70, 5, '#ff4060'); }
      for (let y = -h + 16; y < -40; y += 26) for (let i = 8; i < bw - 10; i += 16) if (r() < 0.3) { c.fillStyle = r() < 0.7 ? 'rgba(255,210,120,0.75)' : 'rgba(120,220,255,0.75)'; c.fillRect(x + i, y, 7, 11); } } }),
    layer(0.5, (c, w) => {
      const r = rng(19);
      for (let x = -w / 2; x < w / 2; x += 280) {
        const h = 300 + r() * 260; c.fillStyle = '#14122c'; c.fillRect(x, -h, 262, h + 300); c.fillStyle = '#1e1b40'; c.fillRect(x, -h, 262, 12);
        for (let yy = -h + 34; yy < -200; yy += 64) for (let i = 0; i < 4; i++) { c.fillStyle = r() < 0.4 ? '#f0b860' : '#24214a'; c.fillRect(x + 22 + i * 58, yy, 40, 42); }
        const nc = ['#ff4fa0', '#40e0ff', '#ffd040', '#80ff90'][Math.floor(r() * 4)];
        c.fillStyle = '#0c0a1e'; c.fillRect(x + 16, -170, 230, 170); glow(c, x + 130, -170, 160, nc, 0.35, 0.5); c.fillStyle = nc; c.fillRect(x + 16, -176, 230, 8);
        c.fillStyle = lin(c, 0, -150, 0, -20, ['rgba(255,220,160,0.55)', 'rgba(255,160,120,0.2)']); c.fillRect(x + 30, -150, 130, 110); c.fillStyle = '#2a2650'; c.fillRect(x + 180, -150, 50, 150);
      }
      const bx = 250; c.fillStyle = '#0a0a18'; c.fillRect(bx - 150, -420, 16, 200); c.fillRect(bx + 130, -420, 16, 200);
      glow(c, bx, -540, 420, '#7a4aff', 0.5, 0.6);
      c.fillStyle = '#0a0a18'; c.fillRect(bx - 250, -670, 500, 250); c.fillStyle = lin(c, bx - 240, 0, bx + 240, 0, ['#2a3ad0', '#b02ad0']); c.fillRect(bx - 238, -658, 476, 226);
      c.save(); c.translate(bx - 150, -545); c.rotate(-1.1); glow(c, 0, 0, 130, '#80d0ff', 0.8); keraunos(c, 190, 26); c.fillStyle = '#fff'; c.fill(); c.restore();
      c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = '900 64px Cinzel, serif'; c.fillText('ZEUS', bx - 70, -560); c.font = '800 36px Cinzel, serif'; c.fillStyle = '#ffe070'; c.fillText('ENERGY', bx - 66, -512); c.font = '700 22px Alegreya, sans-serif'; c.fillStyle = '#fff'; c.fillText('Now with 20% more thunder', bx - 66, -474);
    }),
  ],
  floor: { style: 'tiles', top: '#3a3858', mid: '#1e1c34', deep: '#0a0a16', edge: '#8a88c0' }, plat: 'marble',
});
S.stars = () => ({
  sky: ['#020208', '#0a0a24', '#241a50'], amb: 'motes', ambCol: '#ffe08a',
  layers: [
    layer(0.05, (c, w) => { for (let i = 0; i < 14; i++) puff(c, -1200 + i * 190, -700 + i * 40 + Math.sin(i) * 80, 300, ['#2a1a6a', '#1a3a7a', '#4a1a5a'][i % 3], 0.5); stars(c, w, -1300, 300, 600, 55); }),
    layer(0.3, (c, w) => cloudBank(c, w, -10, 1.2, '#3a3470', '#1a1640', 12)),
  ],
  floor: { style: 'cloud', top: '#6a60b0', mid: '#3a3278', deep: '#120e30' }, plat: 'glass',
});

// ---------------------------------------------------------------- cache & draw
const cache = new Map();
export function getScene(id) {
  let s = cache.get(id);
  if (!s) {
    s = (S[id] || S.void)(); s.id = id;
    if (s.floor) s.floorL = layer(1, floorStrip(id, s.floor), { top: -40, bot: 520, w: 3200, res: 0.8 });
    // a whisper of grain keeps gradients from banding
    for (const L of s.layers) { trim(L); const c = L.cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop'; grain(c, L.cv.width, L.cv.height, 0.05); c.globalCompositeOperation = 'source-over'; }
    cache.set(id, s);
    if (cache.size > 4) { const k = cache.keys().next().value; if (k !== id) cache.delete(k); }
  }
  return s;
}

// cam: { x (world centre), y (screen y of floor), z (zoom), W }
export function drawSky(c, s, w, h, horizon, alt, k) {
  let cols = s.sky;
  if (alt && k > 0) cols = cols.map((q, i) => mix(q, alt[i], k));
  c.fillStyle = lin(c, 0, Math.min(0, horizon - 900), 0, horizon, [[0, cols[0]], [0.6, cols[1]], [1, cols[2]]]);
  c.fillRect(0, 0, w, h);
}
export function drawLayer(c, L, cam, w, h) {
  const zz = L.par >= 1 ? cam.z : Math.max(cam.z * (cam.bgK || 1), (w / L.w) * 1.25);
  const fy = cam.y + (L.par >= 1 ? 0 : (cam.lift || 0) * (1 - L.par) + (cam.bgDy || 0));
  const x0 = w / 2 - ((cam.x - cam.W / 2) * L.par + L.w / 2) * zz;
  const y0 = fy + L.top * zz;
  // crop to the visible source rect
  const sx = Math.max(0, -x0 / zz), sw = Math.min(L.w - sx, w / zz + 2), sy = Math.max(L.y0, -y0 / zz), yEnd = Math.min(L.y1, (h - y0) / zz + 2, cam.clipY != null ? (cam.clipY - y0) / zz : Infinity), sh = yEnd - sy;
  if (sw <= 0 || sh <= 0) return;
  const k = L.cv.width / L.w;
  c.drawImage(L.cv, sx * k, sy * k, sw * k, sh * k, x0 + sx * zz, y0 + sy * zz, sw * zz, sh * zz);
}

// Low quality: every layer flattened into one wide strip, rebuilt only when the tint changes.
export function flatLayers(s, alt, k, tint) {
  const key = `${Math.round(k * 8)}|${tint || ''}`;
  if (s.flat?.key === key) return s.flat;
  const w = 2400, top = -1100, h = 1300, res = 0.5;
  const cv = s.flat?.cv ?? canvas(w * res, h * res), c = cv.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
  drawSky(c, s, cv.width, cv.height, -top * res, alt, k);
  s.layers.forEach((L, i) => {
    c.drawImage(L.cv, ((w - L.w) / 2) * res, (L.top - top) * res, L.w * res, L.h * res);
    if (tint && i >= 1) { c.globalCompositeOperation = 'multiply'; c.fillStyle = tint; c.fillRect(0, 0, cv.width, cv.height); c.globalCompositeOperation = 'source-over'; }
  });
  return (s.flat = { key, cv, w, top, h, par: 0.3, y0: 0, y1: h });
}
