// Silhouettes that form in the smoke over the Fire of Truth. Each draws in a 100 x 100 box, y down.
const E = (c, x, y, rx, ry, a = 0) => { c.beginPath(); c.ellipse(x, y, rx, ry, a, 0, 7); c.fill(); };
const Pg = (c, ...p) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); c.fill(); };
const Ln = (c, w, ...p) => { c.lineWidth = w; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };
const Ring = (c, x, y, r, w) => { c.lineWidth = w; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); };
const cut = (c, f) => { c.globalCompositeOperation = 'destination-out'; f(); c.globalCompositeOperation = 'source-over'; };
const bird = (c, x, y, s, flap = 1) => { c.save(); c.translate(x, y); c.scale(s, s); E(c, 0, 0, 16, 9, -0.2); E(c, 15, -7, 8, 8); Pg(c, 21, -10, 31, -6, 21, -3); Pg(c, -12, -3, -32, -8, -28, 8, -12, 5); Pg(c, -8, -4, -18, -38 * flap, 2, -30 * flap, 10, -4); c.restore(); };
const person = (c, x, y, s, o = {}) => { c.save(); c.translate(x, y); c.scale(s, s); E(c, 0, -30, 9, 10); const w = o.w || 13; Pg(c, -w, -18, w, -18, w * 0.8, 12, -w * 0.8, 12); Ln(c, 8, -6, 10, -8, 40); Ln(c, 8, 6, 10, 8, 40); Ln(c, 7, -w, -15, ...(o.la || [-w - 8, 8])); Ln(c, 7, w, -15, ...(o.ra || [w + 8, 8])); if (o.ears) { Ln(c, 4, -7, -34, -15, -40); Ln(c, 4, 7, -34, 15, -40); } if (o.crown) Pg(c, -9, -38, -10, -50, -4, -44, 0, -52, 4, -44, 10, -50, 9, -38); c.restore(); };
const horse = c => { E(c, 48, 52, 24, 13); Pg(c, 60, 48, 70, 22, 80, 26, 72, 56); E(c, 80, 30, 13, 7, 0.5); for (const [x, d] of [[30, -6], [38, 4], [60, -3], [66, 10]]) Ln(c, 6, x, 58, x + d, 86); Ln(c, 7, 26, 48, 14, 58, 12, 74); Ln(c, 5, 66, 24, 58, 44); };

export const SHAPES = {
  pram: c => { c.beginPath(); c.moveTo(18, 45); c.lineTo(78, 45); c.quadraticCurveTo(76, 70, 48, 70); c.quadraticCurveTo(20, 70, 18, 45); c.fill(); c.beginPath(); c.moveTo(18, 45); c.arc(44, 45, 26, Math.PI, Math.PI * 1.5); c.lineTo(44, 45); c.fill(); Ln(c, 5, 76, 48, 88, 30, 95, 30); Ring(c, 29, 84, 9.5, 4.5); Ring(c, 67, 84, 9.5, 4.5); Ln(c, 3.5, 34, 77, 40, 68); Ln(c, 3.5, 62, 77, 56, 68); },
  bird: c => bird(c, 50, 58, 1.45),
  cage: c => { c.beginPath(); c.lineWidth = 4; c.moveTo(22, 85); c.lineTo(22, 45); c.arc(50, 45, 28, Math.PI, 0); c.lineTo(78, 85); c.closePath(); c.stroke(); for (const x of [32, 41, 50, 59, 68]) Ln(c, 3, x, 85, x, 45 - Math.sqrt(784 - (x - 50) ** 2)); c.fillRect(16, 83, 68, 7); Ring(c, 50, 11, 5, 3); E(c, 50, 66, 9, 11); E(c, 54, 55, 6, 6); },
  father: c => { person(c, 38, 50, 1.05, { w: 17, ears: 1, ra: [30, 4] }); person(c, 74, 72, 0.55, { la: [-24, -22] }); },
  family: c => { person(c, 26, 52, 0.95, { w: 16, ears: 1, ra: [26, 6] }); person(c, 74, 54, 0.9, { ears: 1, la: [-26, 6] }); person(c, 50, 78, 0.42); },
  ogre: c => person(c, 50, 52, 1.1, { w: 20, ears: 1 }),
  baby: c => { E(c, 50, 36, 22, 20); Ln(c, 6, 32, 26, 20, 16); Ln(c, 6, 68, 26, 80, 16); E(c, 50, 70, 18, 18); E(c, 34, 86, 9, 7); E(c, 66, 86, 9, 7); Ln(c, 8, 36, 62, 22, 54); Ln(c, 8, 64, 62, 78, 54); cut(c, () => { E(c, 42, 36, 3.5, 4.5); E(c, 58, 36, 3.5, 4.5); }); },
  waffle: c => { c.beginPath(); c.roundRect ? c.roundRect(14, 14, 72, 72, 14) : c.rect(14, 14, 72, 72); c.fill(); cut(c, () => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) c.fillRect(22 + i * 15, 22 + j * 15, 10, 10); }); },
  cake: c => { c.fillRect(16, 58, 68, 28); c.fillRect(28, 36, 44, 20); c.fillRect(38, 20, 24, 14); E(c, 50, 13, 6, 6); cut(c, () => { for (let i = 0; i < 6; i++) E(c, 22 + i * 11, 70, 3, 3); c.fillRect(28, 45, 44, 3); }); },
  unicorn: c => { horse(c); Pg(c, 74, 22, 92, 2, 80, 25); },
  horse: c => horse(c),
  nest: c => { bird(c, 36, 48, 0.75, 0.3); c.save(); c.translate(100, 0); c.scale(-1, 1); bird(c, 36, 48, 0.75, 0.3); c.restore(); c.beginPath(); c.ellipse(50, 60, 40, 26, 0, 0, Math.PI); c.fill(); cut(c, () => { for (let i = 0; i < 4; i++) Ln(c, 2.5, 18 + i * 4, 66 + i * 5, 82 - i * 4, 68 + i * 4); }); },
  chick: c => { E(c, 50, 58, 20, 22); E(c, 50, 32, 15, 14); Pg(c, 45, 36, 55, 36, 50, 45); Pg(c, 32, 52, 8, 30, 14, 50, 30, 64); Pg(c, 68, 52, 92, 30, 86, 50, 70, 64); Ln(c, 4, 42, 78, 38, 94); Ln(c, 4, 58, 78, 62, 94); cut(c, () => { E(c, 44, 29, 3, 3.5); E(c, 56, 29, 3, 3.5); }); },
  crown: c => { Pg(c, 14, 78, 8, 30, 30, 52, 50, 18, 70, 52, 92, 30, 86, 78); for (const [x, y] of [[8, 28], [50, 16], [92, 28]]) E(c, x, y, 6, 6); cut(c, () => { c.fillRect(14, 66, 72, 3); E(c, 50, 54, 5, 6); }); },
  heart: c => { c.beginPath(); c.moveTo(50, 88); c.bezierCurveTo(-10, 48, 20, -2, 50, 30); c.bezierCurveTo(80, -2, 110, 48, 50, 88); c.fill(); },
  castle: c => { c.fillRect(25, 45, 50, 45); c.fillRect(12, 35, 16, 55); c.fillRect(72, 35, 16, 55); c.fillRect(42, 25, 16, 30); Pg(c, 9, 36, 20, 14, 31, 36); Pg(c, 69, 36, 80, 14, 91, 36); Pg(c, 39, 26, 50, 4, 61, 26); cut(c, () => { c.fillRect(43, 70, 14, 20); E(c, 50, 70, 7, 7); }); },
  sword: c => { Pg(c, 50, 4, 57, 16, 57, 66, 43, 66, 43, 16); c.fillRect(28, 66, 44, 7); c.fillRect(46, 73, 8, 16); E(c, 50, 92, 6, 6); },
  ship: c => { Pg(c, 10, 66, 90, 66, 76, 86, 24, 86); Ln(c, 4, 50, 8, 50, 66); Pg(c, 54, 12, 84, 58, 54, 58); Pg(c, 46, 18, 46, 58, 20, 58); },
  tree: c => { c.fillRect(44, 55, 12, 38); E(c, 50, 36, 28, 24); E(c, 30, 48, 18, 15); E(c, 70, 48, 18, 15); },
  star: c => { const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * 0.6283, r = i % 2 ? 18 : 44; p.push(50 + Math.cos(a) * r, 52 + Math.sin(a) * r); } Pg(c, ...p); },
  moon: c => { E(c, 50, 50, 38, 38); cut(c, () => E(c, 66, 40, 32, 32)); },
  dragon: c => { E(c, 48, 58, 20, 12, -0.3); Ln(c, 10, 62, 52, 74, 34, 80, 30); E(c, 84, 32, 10, 6, 0.3); Ln(c, 7, 32, 64, 16, 76, 8, 70); Pg(c, 44, 50, 20, 8, 40, 18, 48, 6, 58, 22, 58, 50); Ln(c, 7, 42, 66, 40, 88); Ln(c, 7, 58, 64, 64, 88); },
  donkey: c => { E(c, 46, 56, 24, 14); Pg(c, 60, 50, 68, 32, 78, 36, 72, 60); E(c, 78, 42, 14, 9, 0.6); E(c, 66, 18, 4, 14, -0.3); E(c, 76, 18, 4, 14, 0.3); for (const x of [30, 38, 56, 64]) Ln(c, 6, x, 64, x, 88); Ln(c, 4, 22, 52, 14, 70); },
  key: c => { Ring(c, 28, 50, 16, 8); Ln(c, 8, 44, 50, 92, 50); Ln(c, 7, 80, 50, 80, 66); Ln(c, 7, 90, 50, 90, 64); },
  house: c => { c.fillRect(22, 48, 56, 42); Pg(c, 12, 50, 50, 14, 88, 50); c.fillRect(64, 20, 10, 20); cut(c, () => { c.fillRect(43, 64, 14, 26); c.fillRect(28, 58, 10, 10); }); },
  question: c => { c.lineWidth = 13; c.beginPath(); c.arc(50, 32, 18, Math.PI, Math.PI * 2.4); c.lineTo(50, 62); c.stroke(); E(c, 50, 84, 8, 8); },
  skull: c => { E(c, 50, 42, 32, 30); c.fillRect(32, 60, 36, 26); cut(c, () => { E(c, 37, 46, 9, 10); E(c, 63, 46, 9, 10); Pg(c, 50, 56, 45, 66, 55, 66); }); },
  butterfly: c => { E(c, 30, 36, 22, 20, 0.5); E(c, 70, 36, 22, 20, -0.5); E(c, 35, 68, 14, 16); E(c, 65, 68, 14, 16); E(c, 50, 52, 5, 30); },
};
export const ALIAS = { stroller: 'pram', carriage: 'pram', pony: 'unicorn', torte: 'cake', dad: 'father', parent: 'bird', king: 'crown', home: 'house', swamp: 'house', love: 'heart' };

const cache = new Map();
function paint(shape, R, pad = 0) {
  const cv = document.createElement('canvas'); cv.width = cv.height = R; const c = cv.getContext('2d', { willReadFrequently: true });
  c.translate(pad, pad); c.scale((R - 2 * pad) / 100, (R - 2 * pad) / 100); c.fillStyle = c.strokeStyle = '#fff'; c.lineCap = c.lineJoin = 'round';
  const name = typeof shape === 'string' ? shape.toLowerCase() : '';
  if (typeof shape === 'function') shape(c, 100);
  else if (SHAPES[ALIAS[name] || name]) SHAPES[ALIAS[name] || name](c);
  else if (typeof shape === 'string' && /^[Mm]\s*-?[\d.]/.test(shape)) c.fill(new Path2D(shape));
  else if (shape && (shape.width || shape.videoWidth)) c.drawImage(shape, 0, 0, 100, 100);
  else if (name) { c.font = `bold ${Math.min(60, 150 / Math.max(1, shape.length))}px Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(shape, 50, 52, 96); }
  else SHAPES.question(c);
  return c;
}
function blur(src, R, r) {
  const a = Float32Array.from(src), b = new Float32Array(R * R);
  for (let pass = 0; pass < 2; pass++) for (const [from, to, s, t] of [[a, b, 1, R], [b, a, R, 1]]) for (let y = 0; y < R; y++) {
    let acc = 0; const o = y * t;
    for (let x = -r; x <= r; x++) acc += from[o + Math.min(R - 1, Math.max(0, x)) * s];
    for (let x = 0; x < R; x++) { to[o + x * s] = acc / (2 * r + 1); acc += from[o + Math.min(R - 1, x + r + 1) * s] - from[o + Math.max(0, x - r) * s]; }
  }
  return a;
}
// RGBA mask: r crisp silhouette, g soft halo, b wide haze. Rows run bottom up.
export function shapeMask(shape, R = 128) {
  const key = typeof shape === 'string' ? 'm' + shape + R : null;
  if (key && cache.has(key)) return cache.get(key);
  const d = paint(shape, R, R * 0.14).getImageData(0, 0, R, R).data, m = new Float32Array(R * R);
  for (let i = 0; i < R * R; i++) m[i] = d[i * 4 + 3] / 255;
  const s1 = blur(m, R, 1), s2 = blur(m, R, 2), s3 = blur(m, R, 8), out = new Uint8Array(R * R * 4);
  for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) { const i = y * R + x, o = ((R - 1 - y) * R + x) * 4; out[o] = s1[i] * 255; out[o + 1] = s2[i] * 255; out[o + 2] = Math.min(255, s3[i] * 400); out[o + 3] = 255; }
  if (key) cache.set(key, out);
  return out;
}
// Points in -0.5..0.5 (y up) filling the named shape, an SVG path, a short word, an image or a draw function.
export function shapePoints(shape, n = 260) {
  if (Array.isArray(shape)) return shape;
  const key = typeof shape === 'string' ? shape + n : null;
  if (key && cache.has(key)) return cache.get(key);
  const R = 96, c = paint(shape, R);
  const d = c.getImageData(0, 0, R, R).data, inside = [], edge = [];
  const at = (x, y) => x >= 0 && y >= 0 && x < R && y < R && d[(y * R + x) * 4 + 3] > 127;
  for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) if (at(x, y)) (!at(x - 3, y) || !at(x + 3, y) || !at(x, y - 3) || !at(x, y + 3) ? edge : inside).push([x / R - 0.5, 0.5 - y / R]);
  const out = [], pick = (L, m) => { for (let i = 0; i < m && L.length; i++) out.push(L[Math.floor(((i * 0.618034) % 1) * L.length)]); };
  pick(edge, Math.round(n * 0.6)); pick(inside.length ? inside : edge, n - out.length);
  if (!out.length) for (let i = 0; i < n; i++) out.push([Math.cos(i) * 0.3 * ((i * 0.37) % 1), Math.sin(i) * 0.3 * ((i * 0.37) % 1)]);
  if (key) cache.set(key, out);
  return out;
}
