// Canvas drawing kit: shapes, text, icons, characters and props.
export const C = {
  ink: '#2a1b2d', paper: '#fff8e8', cream: '#f6e7c8', tan: '#e6cfa3',
  red: '#e5432f', redD: '#a8231f', green: '#23a36b', greenD: '#136b4a',
  gold: '#ffc23d', goldD: '#d98a1c', blue: '#3d7be0', blueD: '#27479c',
  violet: '#8a5cf0', violetD: '#5530a8', cyan: '#5ee6e0', pink: '#ff6fa3',
  spruce: '#1e5a52', wood: '#a8653f', woodD: '#74402c', woodL: '#c98452',
};
export const DISPLAY = '"Lilita One", "Arial Rounded MT Bold", "Trebuchet MS", sans-serif';
export const BODY = 'Figtree, "Segoe UI", system-ui, sans-serif';
export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const outCubic = t => 1 - (1 - clamp(t)) ** 3;
export const inCubic = t => clamp(t) ** 3;
export const outBack = t => { t = clamp(t); const c = 1.9; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
export const inOut = t => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; };

export function rr(x, X, Y, W, H, R) {
  R = Math.max(0, Math.min(R, W / 2, H / 2));
  x.beginPath();
  x.moveTo(X + R, Y);
  x.arcTo(X + W, Y, X + W, Y + H, R);
  x.arcTo(X + W, Y + H, X, Y + H, R);
  x.arcTo(X, Y + H, X, Y, R);
  x.arcTo(X, Y, X + W, Y, R);
  x.closePath();
}
export function fs(x, fill, lw = 3, stroke = C.ink) {
  if (fill) { x.fillStyle = fill; x.fill(); }
  if (lw) { x.lineWidth = lw; x.strokeStyle = stroke; x.lineJoin = 'round'; x.lineCap = 'round'; x.stroke(); }
}
export function box(x, X, Y, W, H, R, fill, lw = 3, stroke) { rr(x, X, Y, W, H, R); fs(x, fill, lw, stroke); }
export function circ(x, X, Y, R, fill, lw = 3, stroke) { x.beginPath(); x.arc(X, Y, Math.max(0, R), 0, TAU); fs(x, fill, lw, stroke); }
export function ell(x, X, Y, rx, ry, fill, lw = 3, rot = 0, stroke) { x.beginPath(); x.ellipse(X, Y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU); fs(x, fill, lw, stroke); }
export function poly(x, pts, fill, lw = 3, close = true, stroke) {
  x.beginPath(); x.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]);
  if (close) x.closePath();
  fs(x, close ? fill : null, lw, stroke);
}
export function line(x, pts, lw = 3, stroke = C.ink) { poly(x, pts, null, lw, false, stroke); }
export function curve(x, a, b, c, d, e, f, lw = 3, stroke = C.ink) {
  x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(c, d, e, f); fs(x, null, lw, stroke);
}
// Chunky slab with a drop edge.
export function slab(x, X, Y, W, H, R, fill, edge, d = 6, lw = 3) {
  box(x, X, Y + d, W, H, R, edge, lw);
  box(x, X, Y, W, H, R, fill, lw);
}

export function font(x, size, weight = 700, fam = BODY) { x.font = `${weight} ${size}px ${fam}`; }
export function text(x, s, X, Y, size, fill = C.ink, o = {}) {
  font(x, size, o.w ?? (o.d ? 400 : 700), o.d ? DISPLAY : BODY);
  x.textAlign = o.a ?? 'center';
  x.textBaseline = o.b ?? 'middle';
  if (o.max) {
    const w = x.measureText(s).width;
    if (w > o.max) font(x, size * o.max / w, o.w ?? (o.d ? 400 : 700), o.d ? DISPLAY : BODY);
  }
  if (o.shadow) { x.lineJoin = 'round'; x.lineWidth = o.sw ?? size * 0.22; x.strokeStyle = o.stroke ?? C.ink; x.strokeText(s, X, Y + o.shadow); x.fillStyle = o.stroke ?? C.ink; x.fillText(s, X, Y + o.shadow); }
  if (o.stroke) { x.lineJoin = 'round'; x.lineWidth = o.sw ?? size * 0.2; x.strokeStyle = o.stroke; x.strokeText(s, X, Y); }
  x.fillStyle = fill;
  x.fillText(s, X, Y);
}
const wraps = new Map();
export function wrap(x, s, maxW, size, weight = 700, fam = BODY) {
  const key = `${s}|${maxW | 0}|${size}|${weight}|${fam.length}`;
  let out = wraps.get(key);
  if (out) return out;
  font(x, size, weight, fam);
  out = [];
  let cur = '';
  for (const w of s.split(' ')) {
    const t = cur ? cur + ' ' + w : w;
    if (cur && x.measureText(t).width > maxW) { out.push(cur); cur = w; } else cur = t;
  }
  if (cur) out.push(cur);
  if (wraps.size > 600) wraps.clear();
  wraps.set(key, out);
  return out;
}
export const clearWraps = () => wraps.clear();
// Fit wrapped text into a box; returns the lines drawn.
export function para(x, s, X, Y, W, H, size, fill = C.ink, o = {}) {
  const lh = o.lh ?? 1.22, wt = o.w ?? 700, fam = o.d ? DISPLAY : BODY;
  let lines = wrap(x, s, W, size, wt, fam);
  while (lines.length * size * lh > H && size > (o.min ?? 9)) { size -= 1; lines = wrap(x, s, W, size, wt, fam); }
  const total = lines.length * size * lh;
  let y = o.top ? Y : Y + (H - total) / 2;
  font(x, size, wt, fam);
  x.textAlign = o.a ?? 'left'; x.textBaseline = 'middle'; x.fillStyle = fill;
  const tx = o.a === 'center' ? X + W / 2 : X;
  const res = [];
  for (const l of lines) { x.fillText(l, tx, y + size * lh / 2); res.push({ y: y + size * lh / 2, w: x.measureText(l).width }); y += size * lh; }
  return res;
}

// ───────── Icons, drawn in a 24-unit box centred on X,Y.
export function icon(x, name, X, Y, S, col = C.ink, lw = 2.6) {
  x.save(); x.translate(X, Y); x.scale(S / 24, S / 24);
  x.lineCap = x.lineJoin = 'round';
  const L = (...p) => line(x, p, lw, col);
  const P = (...p) => poly(x, p, col, 0);
  switch (name) {
    case 'x': L(-7, -7, 7, 7); L(7, -7, -7, 7); break;
    case 'check': L(-8, 1, -2.5, 6.5, 8, -6); break;
    case 'heart': heartPath(x, 0, 0, 11); fs(x, col, 0); break;
    case 'book':
      x.beginPath(); x.moveTo(0, -6); x.quadraticCurveTo(-5, -10, -10, -7); x.lineTo(-10, 7); x.quadraticCurveTo(-5, 4, 0, 8); x.quadraticCurveTo(5, 4, 10, 7); x.lineTo(10, -7); x.quadraticCurveTo(5, -10, 0, -6); x.lineTo(0, 8); fs(x, null, lw, col); break;
    case 'pass': L(-9, -3, 8, -3); L(3, -8, 8, -3, 3, 2); L(9, 6, -4, 6); break;
    case 'plane': P(-10, -1, 10, -9, 4, 10, 0, 3); break;
    case 'pause': box(x, -7, -8, 5, 16, 1.5, col, 0); box(x, 3, -8, 5, 16, 1.5, col, 0); break;
    case 'shield': x.beginPath(); x.moveTo(0, -10); x.lineTo(9, -6); x.quadraticCurveTo(9, 6, 0, 11); x.quadraticCurveTo(-9, 6, -9, -6); x.closePath(); fs(x, col, 0); break;
    case 'flame': x.beginPath(); x.moveTo(1, -11); x.bezierCurveTo(4, -5, 10, -2, 8, 5); x.bezierCurveTo(6, 12, -6, 12, -8, 5); x.bezierCurveTo(-9, 0, -5, -2, -4, -6); x.bezierCurveTo(-2, -4, -1, -3, -1, -2); x.bezierCurveTo(1, -5, 0, -8, 1, -11); fs(x, col, 0); break;
    case 'bolt': P(3, -11, -7, 2, -1, 2, -3, 11, 7, -2, 1, -2); break;
    case 'star': star(x, 0, 0, 11, 5, 5); fs(x, col, 0); break;
    case 'spark': star(x, 0, 0, 11, 3.2, 4); fs(x, col, 0); break;
    case 'mug': box(x, -8, -6, 13, 15, 3, col, 0); x.beginPath(); x.arc(5, 1, 4, -1.4, 1.4); fs(x, null, lw, col); break;
    case 'clock': circ(x, 0, 0, 9, null, lw, col); L(0, -5, 0, 0, 4, 3); break;
    case 'snow': for (let i = 0; i < 3; i++) { x.rotate(TAU / 6); L(0, -10, 0, 10); L(-3, -8, 0, -5, 3, -8); L(-3, 8, 0, 5, 3, 8); } break;
    case 'shred': box(x, -6, -10, 12, 8, 1, col, 0); box(x, -10, -3, 20, 6, 2, col, 0); for (let i = -6; i <= 6; i += 4) L(i, 6, i, 10); break;
    case 'stamp': circ(x, 0, -6, 4.5, col, 0); P(-2.5, -4, 2.5, -4, 4, 2, -4, 2); box(x, -10, 1, 20, 6, 2, col, 0); L(-9, 10, 9, 10); break;
    case 'pen': P(6, -10, 10, -6, -3, 7, -9, 9, -7, 3); break;
    case 'copy': box(x, -9, -9, 12, 14, 2, null, lw, col); box(x, -3, -4, 12, 14, 2, col, 0); break;
    case 'play': P(-5, -8, 8, 0, -5, 8); break;
    case 'chat': box(x, -10, -8, 20, 14, 5, col, 0); P(-5, 4, -6, 11, 2, 5); break;
    case 'sound': P(-9, -4, -5, -4, 1, -9, 1, 9, -5, 4, -9, 4); x.beginPath(); x.arc(2, 0, 6, -0.8, 0.8); fs(x, null, lw, col); break;
    case 'mute': P(-9, -4, -5, -4, 1, -9, 1, 9, -5, 4, -9, 4); L(5, -4, 11, 4); L(11, -4, 5, 4); break;
    case 'leaf': maple(x, 0, 0, 11); fs(x, col, 0); break;
    case 'people': circ(x, -4, -4, 4, col, 0); circ(x, 5, -3, 3.4, col, 0); x.beginPath(); x.arc(-4, 9, 7, Math.PI, 0); fs(x, col, 0); x.beginPath(); x.arc(6, 9, 5.5, Math.PI, 0); fs(x, col, 0); break;
    case 'up': L(-7, 4, 0, -4, 7, 4); break;
    case 'swap': L(-5, 8, -5, -8); L(-9, -4, -5, -8, -1, -4); L(5, -8, 5, 8); L(1, 4, 5, 8, 9, 4); break;
  }
  x.restore();
}
export function heartPath(x, X, Y, s) {
  x.beginPath();
  x.moveTo(X, Y + s * 0.9);
  x.bezierCurveTo(X - s * 1.5, Y - s * 0.1, X - s * 0.8, Y - s * 1.3, X, Y - s * 0.45);
  x.bezierCurveTo(X + s * 0.8, Y - s * 1.3, X + s * 1.5, Y - s * 0.1, X, Y + s * 0.9);
  x.closePath();
}
export function star(x, X, Y, R, r, n = 5, rot = -Math.PI / 2) {
  x.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + i * Math.PI / n, d = i % 2 ? r : R;
    x.lineTo(X + Math.cos(a) * d, Y + Math.sin(a) * d);
  }
  x.closePath();
}
const LEAF = [[0, -1], [.18, -.62], [.38, -.72], [.3, -.25], [.55, -.52], [.62, -.36], [.95, -.42], [.84, -.1], [1, 0], [.52, .4], [.58, .6], [.07, .52], [.07, 1]];
export function maple(x, X, Y, s) {
  x.beginPath();
  for (const [a, b] of LEAF) x.lineTo(X + a * s, Y + b * s);
  for (let i = LEAF.length - 1; i > 0; i--) x.lineTo(X - LEAF[i][0] * s, Y + LEAF[i][1] * s);
  x.closePath();
}

// ───────── People. Origin at the bottom centre of the torso; ~230 units tall.
export const LOOKS = [
  { skin: '#f2c09a', shade: '#d99a78', hair: '#7a3b22', hairD: '#572616', style: 'bun', top: '#e8a33a', topD: '#c27c22', extra: 'apron', acc: '#2f7d6b' },
  { skin: '#b97a52', shade: '#96603e', hair: '#231a24', hairD: '#120c14', style: 'quiff', top: '#4a86d8', topD: '#3263ad', extra: 'hood', glasses: true },
  { skin: '#f0b596', shade: '#d18f72', hair: '#b5562a', hairD: '#8a3c1a', style: 'toque', top: '#c8372d', topD: '#8f211f', extra: 'plaid', beard: true, wide: 1.18 },
  { skin: '#c98d62', shade: '#a86f48', hair: '#2b1c22', hairD: '#170e13', style: 'long', top: '#9b59b6', topD: '#743c8e', extra: 'scarf', acc: '#f2c14e' },
  { skin: '#8a5a3c', shade: '#6c432b', hair: '#e9e4dc', hairD: '#bdb5aa', style: 'puff', top: '#3aa39a', topD: '#277a74', extra: 'cardigan', glasses: 'round' },
];
export const MATE_LOOKS = [
  { skin: '#f4c7a8', shade: '#dba184', hair: '#d9d2c5', hairD: '#aaa294', style: 'bob', top: '#d9607a', topD: '#a8405a', extra: 'tie', glasses: true },
  { skin: '#a56b45', shade: '#84502f', hair: '#1f1a20', hairD: '#000', style: 'short', top: '#e08a3c', topD: '#b0652a', extra: 'tie' },
  { skin: '#f1c3a5', shade: '#d49c80', hair: '#e0b04a', hairD: '#b5862c', style: 'long', top: '#5b6fd6', topD: '#3f4fa8', extra: 'tie' },
  { skin: '#6f4630', shade: '#553322', hair: '#1a1418', hairD: '#000', style: 'short', top: '#48a868', topD: '#2f7d4a', extra: 'tie', glasses: 'round' },
];
export const SEAT_COLORS = ['#ff7a8a', '#ffa94d', '#7d9bff', '#5fd38d'];

// p: { t, mood: 'idle'|'happy'|'worry'|'shock'|'cheer'|'sad', look:[-1..1], talk, bounce, arm }
export function person(x, X, Y, s, L, p = {}) {
  const t = p.t ?? 0, mood = p.mood ?? 'idle', look = p.look ?? 0, lookY = p.lookY ?? 0;
  const br = Math.sin(t * 2.2) * 2;
  const sq = p.squash ?? 0;
  const w = L.wide ?? 1;
  x.save();
  x.translate(X, Y - (p.hop ?? 0));
  x.scale(s * (1 + sq), s * (1 - sq));
  x.rotate(p.lean ?? 0);
  const lw = 4;
  const hy = -150 + br + (p.nod ?? 0);

  // back hair
  if (L.style === 'long') { x.beginPath(); x.moveTo(-58, hy); x.bezierCurveTo(-66, hy + 60, -60, hy + 80, -40, hy + 92); x.lineTo(40, hy + 92); x.bezierCurveTo(60, hy + 80, 66, hy + 60, 58, hy); x.closePath(); fs(x, L.hairD, lw); }
  if (L.style === 'bob') box(x, -60, hy - 40, 120, 92, 40, L.hairD, lw);
  if (L.style === 'bun') { circ(x, 8, hy - 66, 24, L.hair, lw); curve(x, -4, hy - 74, 8, hy - 82, 20, hy - 70, 3, L.hairD); }
  if (L.style === 'puff') {
    const puffs = [[-50, 14, 20], [50, 14, 20], [-54, -14, 26], [54, -14, 26], [-36, -42, 28], [36, -42, 28], [0, -54, 32]];
    for (const [a, b, r] of puffs) circ(x, a, hy + b, r + 2, C.ink, 0);
    for (const [a, b, r] of puffs) circ(x, a, hy + b, r - 2, L.hair, 0);
    circ(x, 0, hy - 10, 56, L.hair, 0);
  }

  // raised arms behind
  const cheer = mood === 'cheer';
  const armUp = cheer ? 1 : (p.arm ?? 0);
  if (armUp > 0.05) for (const d of [-1, 1]) {
    const wv = Math.sin(t * 14 + d) * 6;
    const ex = d * (70 + 18 * armUp) * w, ey = -60 - 90 * armUp + wv;
    curve(x, d * 40 * w, -70, d * 85 * w, -70, ex, ey, 30, C.ink);
    curve(x, d * 40 * w, -70, d * 85 * w, -70, ex, ey, 22, L.top);
    circ(x, ex, ey - 6, 14, L.skin, lw);
  }

  // torso
  x.beginPath();
  x.moveTo(-62 * w, 10); x.bezierCurveTo(-64 * w, -60, -50 * w, -92 + br, 0, -94 + br); x.bezierCurveTo(50 * w, -92 + br, 64 * w, -60, 62 * w, 10); x.closePath();
  fs(x, L.top, 0);
  x.save(); x.clip();
  x.fillStyle = L.topD; x.fillRect(22 * w, -100, 80, 120);
  if (L.extra === 'plaid') {
    x.fillStyle = 'rgba(40,10,20,.35)';
    for (let i = -80; i < 90; i += 26) { x.fillRect(i, -100, 10, 120); x.fillRect(-90, i + 10, 180, 10); }
    x.fillStyle = 'rgba(255,220,180,.18)';
    for (let i = -67; i < 90; i += 26) x.fillRect(i, -100, 3, 120);
  }
  if (L.extra === 'apron') { box(x, -32, -62, 64, 90, 8, L.acc, lw); line(x, [-26, -60, -34, -95], 8, L.acc); line(x, [26, -60, 34, -95], 8, L.acc); box(x, -14, -36, 28, 18, 4, '#256656', 0); }
  if (L.extra === 'hood') { box(x, -30, -30, 60, 40, 14, L.topD, 3); line(x, [-10, -80, -12, -52], 3, C.paper); line(x, [10, -80, 12, -52], 3, C.paper); }
  if (L.extra === 'cardigan' || L.extra === 'tie') {
    poly(x, [-22, -96, 22, -96, 0, L.extra === 'tie' ? -40 : 10], C.paper, 3);
    if (L.extra === 'tie') poly(x, [-6, -84, 6, -84, 9, -50, 0, -40, -9, -50], C.red, 3);
    else for (let i = 0; i < 3; i++) circ(x, 16 - i * 4, -50 + i * 20, 3.5, C.gold, 0);
  }
  x.restore();
  x.beginPath();
  x.moveTo(-62 * w, 10); x.bezierCurveTo(-64 * w, -60, -50 * w, -92 + br, 0, -94 + br); x.bezierCurveTo(50 * w, -92 + br, 64 * w, -60, 62 * w, 10);
  fs(x, null, lw);
  if (L.extra === 'scarf') { box(x, 14, -92, 22, 56, 6, L.acc, lw); box(x, -38, -104 + br, 76, 24, 12, L.acc, lw); line(x, [18, -46, 32, -46], 3, '#c9962e'); }
  else box(x, -14, -108 + br, 28, 26, 8, L.shade, lw);

  // head
  x.save();
  x.translate(look * 4, hy);
  x.rotate((p.tilt ?? 0) + look * 0.04);
  circ(x, -50, 6, 11, L.skin, lw); circ(x, 50, 6, 11, L.skin, lw);
  x.beginPath(); x.ellipse(0, 0, 52, 56, 0, 0, TAU); fs(x, L.skin, 0);
  x.save(); x.clip(); ell(x, 30, 30, 50, 50, 'rgba(160,70,50,.13)', 0); x.restore();
  ell(x, 0, 0, 52, 56, null, lw);

  const fx = look * 9, fy = lookY * 5;
  if (L.beard) {
    x.beginPath(); x.moveTo(-52, 4); x.bezierCurveTo(-56, 70, -20, 84, 0, 84); x.bezierCurveTo(20, 84, 56, 70, 52, 4);
    x.bezierCurveTo(40, 26, 24, 18, fx, 20); x.bezierCurveTo(-24, 18, -40, 26, -52, 4); fs(x, L.hair, lw);
  }
  // cheeks
  ell(x, fx - 31, fy + 16, 9, 6, 'rgba(255,90,90,.28)', 0); ell(x, fx + 31, fy + 16, 9, 6, 'rgba(255,90,90,.28)', 0);

  // eyes
  const blink = (t + (L.skin.charCodeAt(3) % 7)) % 3.7 < 0.12;
  for (const d of [-1, 1]) {
    const ex = fx + d * 19, ey = fy + 2;
    if (mood === 'happy' || mood === 'cheer') curve(x, ex - 8, ey + 3, ex, ey - 9, ex + 8, ey + 3, 4.5);
    else if (blink && mood === 'idle') line(x, [ex - 7, ey + 2, ex + 7, ey + 2], 4);
    else if (mood === 'shock') { circ(x, ex, ey, 11, '#fff', 3.5); circ(x, ex + look * 2, ey, 4, C.ink, 0); }
    else {
      ell(x, ex, ey, 6.5, mood === 'worry' ? 9 : 8.5, C.ink, 0);
      circ(x, ex + 2, ey - 3, 2.4, '#fff', 0);
    }
    // brows
    const by = ey - 17 - (mood === 'shock' ? 6 : 0);
    const inner = mood === 'worry' || mood === 'sad' ? -6 : mood === 'cross' ? 6 : 0;
    const bc = L.style === 'puff' ? '#8d857c' : L.hairD;
    line(x, [ex - d * 9, by + inner, ex + d * 9, by + (inner ? 1 : -1)], 5, bc);
    if (L.glasses) {
      if (L.glasses === 'round') circ(x, ex, ey, 14, 'rgba(255,255,255,.15)', 3.5);
      else box(x, ex - 15, ey - 12, 30, 24, 7, 'rgba(255,255,255,.15)', 3.5);
    }
  }
  if (L.glasses) line(x, [fx - 5, fy, fx + 5, fy], 3.5);
  // nose
  curve(x, fx - 2, fy + 8, fx + 6, fy + 15, fx - 2, fy + 17, 3.5, L.shade === '#553322' ? '#3d2416' : 'rgba(90,40,30,.55)');
  // mouth
  const my = fy + (L.beard ? 34 : 30), open = p.talk ? Math.abs(Math.sin(t * 16)) : 0;
  if (L.beard) ell(x, fx, my + 6, 17, 12, '#5a2412', 0);
  if (mood === 'cheer' || mood === 'happy') {
    x.beginPath(); x.moveTo(fx - 14, my - 4); x.quadraticCurveTo(fx, my - 1, fx + 14, my - 4); x.quadraticCurveTo(fx + 10, my + 16, fx, my + 15); x.quadraticCurveTo(fx - 10, my + 16, fx - 14, my - 4);
    fs(x, '#7a1f2b', 3.5);
    ell(x, fx, my + 9, 6, 3.5, '#ff7b7b', 0);
  } else if (mood === 'shock') ell(x, fx, my + 4, 8, 11, '#7a1f2b', 3.5);
  else if (mood === 'worry') { x.beginPath(); x.moveTo(fx - 12, my + 4); x.bezierCurveTo(fx - 6, my - 4, fx - 2, my + 8, fx + 2, my + 2); x.quadraticCurveTo(fx + 7, my - 3, fx + 12, my + 4); fs(x, null, 3.5); }
  else if (mood === 'sad' || mood === 'cross') curve(x, fx - 11, my + 6, fx, my - 5, fx + 11, my + 6, 4);
  else if (open > 0.1) ell(x, fx, my + 2, 9, 3 + open * 6, '#7a1f2b', 3.5);
  else curve(x, fx - 11, my - 1, fx, my + 10, fx + 11, my - 1, 4, L.beard ? '#ffd9c9' : C.ink);
  if (L.beard) { x.save(); x.translate(0, -6); x.beginPath(); x.moveTo(fx, my - 10); x.quadraticCurveTo(fx - 16, my - 16, fx - 22, my - 2); x.quadraticCurveTo(fx - 10, my - 2, fx, my - 5); x.quadraticCurveTo(fx + 10, my - 2, fx + 22, my - 2); x.quadraticCurveTo(fx + 16, my - 16, fx, my - 10); fs(x, L.hair, 3); x.restore(); }

  // front hair
  const cap = (fringe) => {
    x.beginPath(); x.moveTo(-55, 6);
    x.bezierCurveTo(-64, -78, 64, -78, 55, 6);
    fringe(); x.closePath(); fs(x, L.hair, lw);
  };
  if (L.style === 'bun' || L.style === 'long') {
    cap(() => { x.quadraticCurveTo(46, -30, 14, -36); x.quadraticCurveTo(-6, -14, -40, -18); x.quadraticCurveTo(-50, -10, -55, 6); });
    curve(x, -30, -40, -10, -52, 14, -48, 4, 'rgba(255,255,255,.22)');
  } else if (L.style === 'bob') {
    cap(() => { x.lineTo(46, -18); x.quadraticCurveTo(0, -28, -46, -18); });
  } else if (L.style === 'quiff') {
    x.beginPath(); x.moveTo(-54, 0); x.bezierCurveTo(-62, -50, -40, -70, -10, -70); x.bezierCurveTo(10, -92, 60, -80, 58, -44); x.bezierCurveTo(60, -30, 56, -10, 54, 0);
    x.lineTo(46, -24); x.quadraticCurveTo(10, -40, -30, -28); x.lineTo(-46, -22); x.closePath(); fs(x, L.hair, lw);
    curve(x, 0, -64, 24, -76, 42, -60, 4, 'rgba(255,255,255,.2)');
  } else if (L.style === 'short') {
    cap(() => { x.lineTo(46, -22); x.quadraticCurveTo(0, -40, -46, -22); });
  } else if (L.style === 'puff') {
    const fr = [[-44, -22, 13], [-30, -38, 16], [-10, -46, 17], [12, -46, 17], [31, -38, 16], [45, -22, 13]];
    for (const [a, b, r] of fr) circ(x, a, b, r + 2, C.ink, 0);
    circ(x, 0, -62, 26, L.hair, 0);
    for (const d of [-1, 1]) { circ(x, d * 34, -52, 22, L.hair, 0); circ(x, d * 54, -30, 16, L.hair, 0); }
    for (const [a, b, r] of fr) circ(x, a, b, r - 2, L.hair, 0);
  } else if (L.style === 'toque') {
    circ(x, 0, -84, 15, C.paper, lw);
    x.beginPath(); x.moveTo(-56, -22); x.bezierCurveTo(-56, -100, 56, -100, 56, -22); x.closePath(); fs(x, '#2f6f4f', lw);
    x.save(); x.clip(); x.fillStyle = C.paper; x.fillRect(-60, -56, 120, 10); x.restore();
    box(x, -60, -36, 120, 24, 10, '#3f8a62', lw);
    for (let i = -44; i <= 44; i += 11) line(x, [i, -31, i, -17], 2.5, 'rgba(0,0,0,.2)');
  }
  if (mood === 'worry' || mood === 'shock') {
    const d = (t * 30) % 14;
    x.beginPath(); x.moveTo(58, -30 + d); x.quadraticCurveTo(68, -14 + d, 58, -12 + d); x.quadraticCurveTo(48, -14 + d, 58, -30 + d); fs(x, '#8fd8ff', 3);
  }
  x.restore();

  // hands in front
  if (armUp <= 0.05 && p.hands !== false) {
    const hold = p.phone;
    if (hold) {
      const px = -34 + look * 10, py = -58 + Math.sin(t * 3) * 2;
      curve(x, -52 * w, -50, -60 * w, -10, px, py + 14, 28); curve(x, -52 * w, -50, -60 * w, -10, px, py + 14, 20, L.top);
      x.save(); x.translate(px, py); x.rotate(-0.2 + (p.jiggle ?? 0));
      box(x, -15, -26, 30, 50, 6, '#3a3550', 3.5); circ(x, -6, -17, 3, '#8a86a8', 0);
      x.restore();
      circ(x, px + 4, py + 18, 13, L.skin, lw);
    } else {
      circ(x, -36 * w, -14, 14, L.skin, lw); circ(x, 36 * w, -14, 14, L.skin, lw);
    }
  }
  x.restore();
}

// ───────── The chatbot. Origin at centre; ~160 units wide.
export function robot(x, X, Y, s, p = {}) {
  const t = p.t ?? 0, mood = p.mood ?? 'smug';
  const body = p.body ?? '#f1edff', shade = p.shade ?? '#c9bff0', glow = p.glow ?? C.cyan, trim = p.trim ?? C.violet;
  x.save();
  x.translate(X, Y + Math.sin(t * 2.4) * 6 * s);
  const sq = p.squash ?? 0;
  x.scale(s * (1 + sq), s * (1 - sq));
  x.rotate((p.tilt ?? 0) + Math.sin(t * 1.3) * 0.04);
  const lw = 4.5;
  // thruster
  const fl = 18 + Math.sin(t * 30) * 5;
  x.beginPath(); x.moveTo(-16, 92); x.quadraticCurveTo(0, 110 + fl * 1.6, 16, 92); fs(x, glow, 0);
  // body
  x.beginPath(); x.moveTo(-40, 50); x.lineTo(40, 50); x.quadraticCurveTo(36, 98, 0, 100); x.quadraticCurveTo(-36, 98, -40, 50); fs(x, shade, lw);
  circ(x, 0, 74, 10, trim, 3.5);
  if (p.crown) poly(x, [-8, 66, 8, 66, 0, 74, 8, 84, -8, 84, 0, 74], C.gold, 0);
  // hands
  const g = p.gesture ?? 0;
  for (const d of [-1, 1]) {
    const hx = d * (66 + g * 14), hy = 66 - g * (d > 0 ? 50 : 20) + Math.sin(t * 3 + d) * 5;
    circ(x, hx, hy, 14, body, lw);
  }
  // antenna
  const wob = Math.sin(t * 5) * 5 + (p.wobble ?? 0);
  curve(x, 0, -56, wob * 0.3, -74, wob, -88, 6);
  circ(x, wob, -92, 16, glow + '55', 0);
  circ(x, wob, -92, 10, mood === 'hurt' ? C.red : glow, lw);
  if (p.crown) {
    poly(x, [-50, -52, -58, -96, -28, -72, 0, -70, 28, -72, 58, -96, 50, -52], C.gold, lw);
  }
  // ears
  box(x, -94, -22, 20, 44, 8, trim, lw); box(x, 74, -22, 20, 44, 8, trim, lw);
  // head
  box(x, -80, -60, 160, 120, 44, shade, 0);
  x.save(); rr(x, -80, -60, 160, 120, 44); x.clip(); box(x, -84, -66, 156, 112, 44, body, 0); x.restore();
  box(x, -80, -60, 160, 120, 44, null, lw);
  box(x, -62, -42, 124, 84, 30, '#1d1838', lw);
  curve(x, -48, -26, -44, -34, -32, -35, 4, 'rgba(255,255,255,.25)');
  const ex = (p.look ?? 0) * 8;
  const eye = mood === 'hurt' || mood === 'angry' ? '#ff6b6b' : glow;
  for (const d of [-1, 1]) {
    const cx = ex + d * 26, cy = -6;
    if (mood === 'hurt') { line(x, [cx - 9, cy - 9, cx + 9, cy + 9], 6, eye); line(x, [cx + 9, cy - 9, cx - 9, cy + 9], 6, eye); }
    else if (mood === 'happy') curve(x, cx - 11, cy + 5, cx, cy - 14, cx + 11, cy + 5, 7, eye);
    else if (mood === 'angry') poly(x, [cx - d * 12, cy - 2, cx + d * 12, cy - 14, cx + d * 12, cy + 10, cx - d * 12, cy + 10], eye, 0);
    else if (mood === 'dead') line(x, [cx - 10, cy + 4, cx + 10, cy + 4], 5, eye);
    else if (mood === 'charge') { star(x, cx, cy, 16, 5, 4, t * 6); fs(x, eye, 0); }
    else {
      const bl = t % 4.1 < 0.12 ? 0.15 : 1;
      box(x, cx - 9, cy - 13 * bl, 18, 26 * bl, 9, eye, 0);
      if (mood === 'smug' && bl === 1) poly(x, [cx - 13, cy - 18, cx + 13, cy - 18, cx + 13, cy - (d > 0 ? 2 : 8), cx - 13, cy - (d > 0 ? 8 : 2)], '#1d1838', 0);
    }
  }
  if (p.talk) { for (let i = -2; i <= 2; i++) { const h = 4 + Math.abs(Math.sin(t * 18 + i * 1.7)) * 12; box(x, ex + i * 9 - 3, 24 - h / 2, 6, h, 3, eye, 0); } }
  else if (mood === 'hurt' || mood === 'dead') line(x, [ex - 16, 26, ex - 8, 20, ex, 26, ex + 8, 20, ex + 16, 26], 4.5, eye);
  else if (mood === 'angry') curve(x, ex - 14, 28, ex, 16, ex + 14, 28, 5, eye);
  else curve(x, ex - 14, 20, ex + 4, 32, ex + 18, 16, 5.5, eye);
  if (p.crack) line(x, [40, -60, 30, -44, 42, -34, 34, -20], 3.5, C.ink);
  x.restore();
}

// ───────── Props
export function shredder(x, X, Y, s, chomp = 0, t = 0, fill = 0.3) {
  x.save(); x.translate(X + (chomp > 0 ? Math.sin(t * 90) * 3 * chomp : 0), Y); x.scale(s * (1 + chomp * 0.06), s * (1 - chomp * 0.06));
  // bin
  x.beginPath(); x.moveTo(-52, -70); x.lineTo(52, -70); x.lineTo(44, 0); x.lineTo(-44, 0); x.closePath(); fs(x, '#4b4560', 4);
  box(x, -34, -56, 68, 44, 8, '#2c2740', 3);
  x.save(); rr(x, -34, -56, 68, 44, 8); x.clip();
  const top = -14 - fill * 40;
  for (let i = 0; i < 16; i++) { const px = -34 + i * 4.6; line(x, [px, -10, px + Math.sin(i * 7) * 6, top + Math.sin(i * 3) * 6], 3.5, i % 3 ? C.paper : '#f3b7a8'); }
  x.restore();
  box(x, -62, -100, 124, 36, 12, '#f4ecdc', 4);
  box(x, -54, -95, 108, 8, 4, 'rgba(255,255,255,.25)', 0);
  box(x, -44, -104, 88, 10, 5, C.ink, 0);
  circ(x, 44, -80, 5, chomp > 0 ? C.gold : '#3fdc84', 2.5);
  for (let i = 0; i < 4; i++) line(x, [-44 + i * 12, -80, -38 + i * 12, -80], 4, '#b9aec0');
  x.restore();
}

export function tray(x, X, Y, s, bump = 0, stack = 0) {
  x.save(); x.translate(X, Y); x.scale(s * (1 + bump * 0.08), s * (1 - bump * 0.08));
  box(x, -60, -62, 120, 50, 8, '#1b6e50', 4);
  const n = Math.min(8, 2 + stack);
  for (let i = 0; i < n; i++) box(x, -48 + (i % 2) * 4, -30 - i * 6, 94, 10, 2, i % 2 ? C.paper : C.cream, 2.5);
  x.beginPath(); x.moveTo(-66, -40); x.lineTo(-24, -40); x.quadraticCurveTo(-18, -26, 0, -26); x.quadraticCurveTo(18, -26, 24, -40); x.lineTo(66, -40); x.lineTo(60, 0); x.lineTo(-60, 0); x.closePath();
  fs(x, C.green, 4);
  box(x, -20, -18, 40, 10, 3, C.paper, 2);
  x.restore();
}

export function mug(x, X, Y, s, t) {
  x.save(); x.translate(X, Y); x.scale(s, s);
  for (let i = 0; i < 2; i++) {
    const o = (t * 0.7 + i * 0.5) % 1;
    x.globalAlpha = Math.sin(o * Math.PI) * 0.5;
    curve(x, -6 + i * 12, -44 - o * 20, 4 + i * 12 + Math.sin(t * 3 + i) * 6, -54 - o * 20, -6 + i * 12, -64 - o * 20, 4, '#fff');
  }
  x.globalAlpha = 1;
  x.beginPath(); x.arc(18, -20, 10, -1.5, 1.5); fs(x, null, 9); x.beginPath(); x.arc(18, -20, 10, -1.5, 1.5); fs(x, null, 4, C.red);
  box(x, -18, -40, 36, 40, 7, C.red, 3.5);
  maple(x, 0, -20, 10); fs(x, C.paper, 0);
  x.restore();
}
