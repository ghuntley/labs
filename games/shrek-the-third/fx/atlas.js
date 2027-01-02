// Sprite atlas for particles, painted once at start-up. 8 x 8 cells.
import * as THREE from '../vendor/three.module.min.js';
import { rng } from '../core/math.js';

export const SPRITES = ['glow', 'dot', 'puff0', 'puff1', 'puff2', 'puff3', 'flame0', 'flame1',
  'streak', 'sparkle', 'star', 'ring', 'heart', 'note', 'notes', 'leaf',
  'petal', 'feather', 'drop', 'bubble', 'shard', 'chip', 'burst', 'slash',
  'zee', 'anger', 'bulb', 'coin', 'confetti', 'straw', 'snow', 'splat',
  'swirl', 'wisp', 'bird0', 'bird1', 'fly0', 'fly1', 'bug', 'crown',
  'rune', 'bang', 'flare', 'rock', 'arc', 'square', 'cloud', 'rays',
  'scorch', 'crack', 'print', 'mud', 'foam', 'shock', 'ember', 'maple',
  'disc', 'beam', 'spiral', 'skull', 'sweat', 'cross', 'fire0', 'fire1'];
export const S = Object.fromEntries(SPRITES.map((n, i) => [n, i]));
export const GRID = 8;

// value noise for puffs
function noiseFn(seed) {
  const r = rng(seed), N = 64, g = Float32Array.from({ length: N * N }, r);
  const at = (x, y) => g[((y & 63) * N) + (x & 63)];
  const n = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; };
  return (x, y, o = 4) => { let s = 0, a = 0.5, t = 0; for (let k = 0; k < o; k++) { s += n(x, y) * a; t += a; x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; a *= 0.5; } return s / t; };
}
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function makeAtlas(cell = 128) {
  const W = cell * GRID, cv = document.createElement('canvas'); cv.width = cv.height = W;
  const c = cv.getContext('2d', { willReadFrequently: true }), N = noiseFn(5), r = rng(21), h = cell / 2;

  const pix = (i, fn) => {
    const im = c.createImageData(cell, cell), d = im.data;
    for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) {
      const u = (x + 0.5) / h - 1, v = (y + 0.5) / h - 1, o = fn(u, v), k = (y * cell + x) * 4;
      const l = typeof o === 'number' ? 1 : o[0], a = typeof o === 'number' ? o : o[1];
      const edge = sm(1, 0.92, Math.max(Math.abs(u), Math.abs(v)));
      d[k] = d[k + 1] = d[k + 2] = Math.max(0, Math.min(255, l * 255)); d[k + 3] = Math.max(0, Math.min(255, a * edge * 255));
    }
    c.putImageData(im, (i % GRID) * cell, ((i / GRID) | 0) * cell);
  };
  const draw = (name, fn) => {
    const i = S[name]; c.save(); c.beginPath(); c.rect((i % GRID) * cell, ((i / GRID) | 0) * cell, cell, cell); c.clip();
    c.translate((i % GRID) * cell + h, ((i / GRID) | 0) * cell + h); c.scale(h / 50, h / 50);
    c.fillStyle = c.strokeStyle = '#fff'; c.lineCap = c.lineJoin = 'round'; fn(c); c.restore();
  };
  const poly = (pts, close = true) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); if (close) c.closePath(); };
  const star = (n, R, q, rot = -Math.PI / 2) => poly(Array.from({ length: n * 2 }, (_, i) => { const a = rot + (i * Math.PI) / n, k = i % 2 ? q : R; return [Math.cos(a) * k, Math.sin(a) * k]; }));
  const inked = (w = 5, shade = '#8a8a8a') => { c.lineWidth = w; c.strokeStyle = shade; c.stroke(); c.fillStyle = '#fff'; c.fill(); };
  const circ = (x, y, R) => { c.beginPath(); c.arc(x, y, R, 0, 7); };

  pix(S.glow, (u, v) => { const d = Math.hypot(u, v); return Math.max(0, 1 - d) ** 2.2; });
  pix(S.dot, (u, v) => sm(0.9, 0.55, Math.hypot(u, v)));
  pix(S.disc, (u, v) => sm(0.95, 0.2, Math.hypot(u, v)));
  for (let k = 0; k < 4; k++) {
    const lobes = Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * 6.28 + r(); const d = i ? 0.3 + r() * 0.12 : 0; return [Math.cos(a) * d, Math.sin(a) * d, i ? 0.3 + r() * 0.15 : 0.5]; });
    const den = (u, v) => { let s = 0; for (const [x, y, R] of lobes) s = Math.max(s, 1 - Math.hypot(u - x, v - y) / R); return s; };
    pix(S.puff0 + k, (u, v) => {
      const n = N(u * 3 + k * 9, v * 3 + k * 5), d = den(u, v) + (n - 0.5) * 0.7;
      const a = sm(0.0, 0.45, d) * sm(1, 0.75, Math.hypot(u, v));
      const l = 0.62 + 0.38 * sm(-0.3, 0.5, den(u - 0.12, v - 0.18) * -0.6 + 0.35 - v * 0.35 + (n - 0.5) * 0.8);
      return [l, a * 0.95];
    });
  }
  for (let k = 0; k < 2; k++) pix(S.flame0 + k, (u, v) => {
    const t = (v + 1) / 2, w = (t < 0.7 ? 0.6 * (t / 0.7) ** 0.8 : 0.6 * Math.sqrt(Math.max(0, 1 - ((t - 0.7) / 0.28) ** 2))) + 0.01, n = N(u * 2.5 + k * 4, v * 1.6 + k * 8);
    const x = u + (n - 0.5) * 0.6 * (1 - t) + Math.sin(v * 4 + k * 2) * 0.1 * (1 - t);
    const d = 1 - Math.abs(x) / w; return Math.max(0, Math.min(1, (d + (n - 0.5) * 0.7 * (1.1 - t)) * 1.3)) * (0.45 + 0.55 * sm(0, 0.7, t)) * sm(0.98, 0.85, v);
  });
  for (let k = 0; k < 2; k++) pix(S.fire0 + k, (u, v) => { const n = N(u * 2.5 + 20 + k * 7, v * 2.5 + 3, 5), d = 1 - Math.hypot(u, v); return Math.max(0, Math.min(1, (d * 1.5 + (n - 0.5) * 1.8 - 0.25) * 1.1)) * sm(1, 0.8, Math.hypot(u, v)); });
  pix(S.streak, (u, v) => Math.max(0, 1 - Math.abs(u) * 2.2) ** 1.5 * Math.max(0, 1 - Math.abs(v)) ** 0.7);
  pix(S.beam, (u, v) => Math.max(0, 1 - Math.abs(u)) ** 2 * sm(1, 0.3, Math.abs(v)));
  pix(S.ember, (u, v) => Math.max(sm(0.5, 0.2, Math.hypot(u, v)), Math.max(0, 1 - Math.hypot(u, v)) ** 2 * 0.7));
  pix(S.sparkle, (u, v) => { const a = Math.abs(u), b = Math.abs(v); return Math.min(1, Math.max(0, 1 - (Math.sqrt(a) + Math.sqrt(b)) * 1.02) * 3 + Math.max(0, 1 - Math.hypot(u, v) * 1.6) ** 2 * 0.7); });
  pix(S.flare, (u, v) => { const d = Math.hypot(u, v), a = Math.atan2(v, u); return Math.min(1, Math.max(0, 1 - d) ** 3 + (Math.max(0, 1 - Math.abs(v) * 14) * (1 - Math.abs(u)) + Math.max(0, 1 - Math.abs(u) * 14) * (1 - Math.abs(v))) * 0.8 + Math.max(0, Math.cos(a * 6)) ** 20 * Math.max(0, 1 - d) * 0.3); });
  pix(S.ring, (u, v) => { const d = Math.hypot(u, v); return sm(0.16, 0, Math.abs(d - 0.8)); });
  pix(S.shock, (u, v) => { const d = Math.hypot(u, v); return d < 0.95 ? sm(0.5, 0.88, d) ** 2.5 * sm(0.95, 0.87, d) : 0; });
  pix(S.rays, (u, v) => { const d = Math.hypot(u, v), a = Math.atan2(v, u); return (Math.max(0, Math.sin(a * 9)) ** 6) * sm(0.3, 0.55, d) * sm(1, 0.7, d); });
  pix(S.wisp, (u, v) => { const n = N(u * 2 + 40, v * 4 + 9); return [0.9, sm(1, 0.1, Math.hypot(u, v * 1.6)) * sm(0.3, 0.7, n)]; });
  pix(S.foam, (u, v) => { const n = N(u * 6 + 3, v * 6 + 30, 3); return sm(1, 0.3, Math.hypot(u, v)) * sm(0.35, 0.6, n); });
  pix(S.scorch, (u, v) => { const a = Math.atan2(v, u), n = N(Math.cos(a) * 2 + 50, Math.sin(a) * 2 + 50), m = N(u * 5, v * 5 + 60); return sm(0.95, 0.2, Math.hypot(u, v) + (n - 0.5) * 0.8) * (0.6 + 0.4 * m); });
  pix(S.cloud, (u, v) => { const n = N(u * 1.8 + 70, v * 1.8); return [1, sm(1, 0, Math.hypot(u, v)) * (0.4 + n)]; });

  draw('star', () => { star(5, 42, 19); inked(8, '#b08040'); });
  draw('heart', () => { c.beginPath(); c.moveTo(0, 38); c.bezierCurveTo(-60, -2, -30, -52, 0, -20); c.bezierCurveTo(30, -52, 60, -2, 0, 38); inked(6, '#a0a0a0'); c.fillStyle = 'rgba(255,255,255,1)'; });
  draw('note', () => { c.beginPath(); c.ellipse(-12, 24, 15, 11, -0.4, 0, 7); c.fill(); c.fillRect(-2, -38, 7, 62); c.beginPath(); c.moveTo(0, -40); c.quadraticCurveTo(30, -28, 26, -4); c.quadraticCurveTo(20, -20, 2, -22); c.fill(); });
  draw('notes', () => { for (const x of [-22, 16]) { c.beginPath(); c.ellipse(x, x < 0 ? 26 : 18, 13, 10, -0.4, 0, 7); c.fill(); } c.fillRect(-14, -28, 6, 54); c.fillRect(24, -38, 6, 56); poly([[-14, -30], [30, -40], [30, -26], [-14, -16]]); c.fill(); });
  draw('leaf', () => { c.beginPath(); c.moveTo(0, -44); c.quadraticCurveTo(36, 0, 0, 44); c.quadraticCurveTo(-36, 0, 0, -44); c.fill(); c.strokeStyle = '#999'; c.lineWidth = 3; poly([[0, -36], [0, 44]], false); c.stroke(); for (let i = -2; i < 3; i++) { poly([[-12, i * 13 - 8], [0, i * 13], [12, i * 13 - 8]], false); c.lineWidth = 2; c.stroke(); } });
  draw('maple', () => { const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, k = i % 2 ? 16 : i === 4 || i === 6 ? 30 : 44; p.push([Math.cos(a) * k, Math.sin(a) * k]); } poly(p); c.lineWidth = 8; c.stroke(); c.fill(); c.lineWidth = 4; poly([[0, 0], [0, 44]], false); c.stroke(); });
  draw('petal', () => { c.beginPath(); c.moveTo(0, 40); c.bezierCurveTo(-40, 10, -30, -40, -8, -38); c.lineTo(0, -30); c.lineTo(8, -38); c.bezierCurveTo(30, -40, 40, 10, 0, 40); const g = c.createLinearGradient(0, 40, 0, -40); g.addColorStop(0, '#bbb'); g.addColorStop(1, '#fff'); c.fillStyle = g; c.fill(); });
  draw('feather', () => { c.rotate(0.5); c.beginPath(); c.moveTo(0, -44); c.bezierCurveTo(24, -20, 18, 20, 0, 30); c.bezierCurveTo(-18, 20, -22, -20, 0, -44); c.fill(); c.strokeStyle = '#aaa'; c.lineWidth = 3; poly([[0, -40], [0, 46]], false); c.stroke(); });
  draw('drop', () => { c.beginPath(); c.moveTo(0, -42); c.bezierCurveTo(10, -15, 26, 5, 26, 18); c.arc(0, 18, 26, 0, Math.PI); c.bezierCurveTo(-26, 5, -10, -15, 0, -42); c.fillStyle = '#ccc'; c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.ellipse(-10, 16, 6, 10, 0.3, 0, 7); c.fill(); });
  draw('sweat', () => { c.beginPath(); c.moveTo(0, -40); c.bezierCurveTo(10, -15, 24, 5, 24, 18); c.arc(0, 18, 24, 0, Math.PI); c.bezierCurveTo(-24, 5, -10, -15, 0, -40); inked(7, '#7090b0'); });
  draw('bubble', () => { circ(0, 0, 40); c.fillStyle = 'rgba(255,255,255,.15)'; c.fill(); c.lineWidth = 5; c.stroke(); c.beginPath(); c.arc(0, 0, 28, 3.6, 4.5); c.lineWidth = 7; c.stroke(); });
  draw('shard', () => { poly([[-10, -44], [26, 10], [4, 44], [-24, 6]]); c.fillStyle = 'rgba(255,255,255,.7)'; c.fill(); c.lineWidth = 4; c.stroke(); });
  draw('chip', () => { poly([[-8, -44], [10, -30], [12, 30], [-2, 44], [-12, 20]]); c.fill(); c.fillStyle = '#aaa'; poly([[2, -36], [10, -30], [12, 30], [-2, 44]]); c.fill(); });
  draw('rock', () => { poly([[-30, -20], [-5, -40], [30, -25], [38, 10], [10, 38], [-32, 22]]); c.fillStyle = '#bbb'; c.fill(); c.fillStyle = '#fff'; poly([[-30, -20], [-5, -40], [30, -25], [0, 0]]); c.fill(); c.fillStyle = '#888'; poly([[0, 0], [38, 10], [10, 38]]); c.fill(); });
  draw('burst', () => { const p = []; for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283, k = i % 2 ? 20 + r() * 6 : 34 + r() * 9; p.push([Math.cos(a) * k, Math.sin(a) * k]); } poly(p); inked(9, '#d06020'); });
  draw('slash', () => { c.beginPath(); c.arc(-10, 0, 46, -1.4, 1.4); c.arc(-26, 0, 44, 1.05, -1.05, true); c.closePath(); c.fill(); });
  draw('arc', () => { c.lineWidth = 7; c.beginPath(); c.arc(-30, 0, 60, -0.6, 0.6); c.stroke(); });
  draw('zee', () => { poly([[-28, -30], [28, -30], [-28, 30], [28, 30]], false); c.lineWidth = 20; c.strokeStyle = '#6070a0'; c.stroke(); c.lineWidth = 11; c.strokeStyle = '#fff'; c.stroke(); });
  draw('anger', () => { c.lineWidth = 11; for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.beginPath(); c.moveTo(10, -38); c.quadraticCurveTo(10, -10, 38, -10); c.stroke(); } });
  draw('bulb', () => { c.beginPath(); c.arc(0, -10, 24, Math.PI * 0.75, Math.PI * 2.25); c.lineTo(10, 22); c.lineTo(-10, 22); c.closePath(); inked(6, '#b08030'); c.fillStyle = '#888'; c.fillRect(-10, 24, 20, 12); c.strokeStyle = '#fff'; c.lineWidth = 5; for (let i = 0; i < 7; i++) { const a = Math.PI * (0.9 + i * 0.2); poly([[Math.cos(a) * 33, -10 + Math.sin(a) * 33], [Math.cos(a) * 42, -10 + Math.sin(a) * 42]], false); c.stroke(); } });
  draw('coin', () => { circ(0, 0, 40); c.fillStyle = '#c8a060'; c.fill(); circ(0, 0, 32); c.fillStyle = '#fff'; c.fill(); star(5, 20, 9); c.fillStyle = '#c8a060'; c.fill(); });
  draw('confetti', () => c.fillRect(-22, -36, 44, 72));
  draw('square', () => c.fillRect(-36, -36, 72, 72));
  draw('straw', () => { c.lineWidth = 6; poly([[-6, -46], [4, 0], [0, 46]], false); c.stroke(); });
  draw('snow', () => { c.lineWidth = 6; for (let i = 0; i < 6; i++) { c.rotate(Math.PI / 3); poly([[0, 0], [0, -40]], false); c.stroke(); poly([[-10, -32], [0, -22], [10, -32]], false); c.stroke(); } });
  const blob = (n, R, j) => { c.beginPath(); for (let i = 0; i <= 48; i++) { const a = (i / 48) * 6.283, k = R * (1 + j * Math.sin(a * n) * 0.5 + j * 0.4 * Math.sin(a * 3 + 1)); c.lineTo(Math.cos(a) * k, Math.sin(a) * k); } c.fill(); };
  draw('splat', () => { blob(7, 26, 0.5); for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = 34 + r() * 8; circ(Math.cos(a) * d, Math.sin(a) * d, 2 + r() * 4); c.fill(); } });
  draw('mud', () => { blob(5, 30, 0.35); for (let i = 0; i < 12; i++) { const a = r() * 6.28, d = 30 + r() * 13; circ(Math.cos(a) * d, Math.sin(a) * d, 1.5 + r() * 5); c.fill(); } });
  draw('swirl', () => { c.lineWidth = 6; c.beginPath(); for (let i = 0; i < 80; i++) { const a = i * 0.16, k = 4 + i * 0.5; c.lineTo(Math.cos(a) * k, Math.sin(a) * k); } c.stroke(); });
  draw('spiral', () => { for (let k = 0; k < 3; k++) { c.rotate(2.094); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(40, -10, 30, -36); c.quadraticCurveTo(30, -14, 0, 8); c.fill(); } });
  for (const [n, s] of [['bird0', -1], ['bird1', 1]]) draw(n, () => { c.beginPath(); c.ellipse(0, 4, 7, 12, 0, 0, 7); c.fill(); for (const m of [-1, 1]) { c.beginPath(); c.moveTo(0, -4); c.quadraticCurveTo(m * 22, s * 26 - 8, m * 46, s * 22); c.quadraticCurveTo(m * 24, s * 6 + 10, 0, 10); c.fill(); } });
  for (const [n, s] of [['fly0', 1], ['fly1', 0.4]]) draw(n, () => { for (const m of [-1, 1]) { c.beginPath(); c.ellipse(m * 20 * s, -12, 20 * s, 22, m * 0.4, 0, 7); c.ellipse(m * 14 * s, 18, 13 * s, 15, -m * 0.3, 0, 7); c.fill(); } c.fillStyle = '#333'; c.fillRect(-3, -24, 6, 52); });
  draw('bug', () => { c.fillStyle = 'rgba(255,255,255,.5)'; for (const m of [-1, 1]) { c.beginPath(); c.ellipse(m * 18, -8, 18, 10, m * 0.5, 0, 7); c.fill(); } c.fillStyle = '#222'; circ(0, 4, 13); c.fill(); });
  pix(S.crown, (u, v) => { // a sheet of thrown water
    const t = (v + 0.8) / 1.6, half = 0.95 - t * 0.5, x = u / half, col = N(x * 5 + 10, 3.3, 2), top = 0.05 + (col - 0.3) * 1.6;
    const body = sm(1, 0.8, Math.abs(x)) * sm(top, top + 0.35, t) * sm(1.05, 0.8, t), st = N(x * 9 + 4, t * 1.5, 2);
    return [0.8 + 0.2 * st, body * (0.35 + 0.9 * st)];
  });
  draw('rune', () => { c.lineWidth = 3; circ(0, 0, 44); c.stroke(); circ(0, 0, 36); c.stroke(); star(6, 36, 20); c.stroke(); star(3, 36, 18, 0); c.stroke(); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; circ(Math.cos(a) * 40, Math.sin(a) * 40, 2); c.fill(); } });
  draw('bang', () => { poly([[-11, -42], [11, -42], [6, 14], [-6, 14]]); inked(7, '#904020'); circ(0, 32, 10); inked(7, '#904020'); });
  draw('crack', () => { const br = (x, y, a, L, w, d) => { c.lineWidth = w; c.beginPath(); c.moveTo(x, y); for (let i = 0; i < 5; i++) { a += (r() - 0.5) * 0.8; x += (Math.cos(a) * L) / 5; y += (Math.sin(a) * L) / 5; c.lineTo(x, y); if (d < 1 && i === 2) { c.stroke(); br(x, y, a + (r() < 0.5 ? 0.7 : -0.7), L * 0.5, w * 0.6, d + 1); c.lineWidth = w; c.beginPath(); c.moveTo(x, y); } } c.stroke(); }; for (let i = 0; i < 7; i++) br(0, 0, i * 0.9 + r() * 0.5, 30 + r() * 14, 5, 0); });
  draw('print', () => { c.beginPath(); c.ellipse(0, -12, 16, 26, 0, 0, 7); c.ellipse(0, 28, 12, 13, 0, 0, 7); c.fill(); });
  draw('skull', () => { circ(0, -8, 30); c.fill(); c.fillRect(-16, 10, 32, 26); c.globalCompositeOperation = 'destination-out'; circ(-12, -6, 9); c.fill(); circ(12, -6, 9); c.fill(); });
  draw('cross', () => { c.lineWidth = 14; poly([[-28, -28], [28, 28]], false); c.stroke(); poly([[28, -28], [-28, 28]], false); c.stroke(); });

  // keep colour under transparent texels so mips don't fringe
  const im = c.getImageData(0, 0, W, W), d = new Uint8Array(im.data.buffer.slice(0));
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] === 0) d[i] = d[i + 1] = d[i + 2] = 255;
  const t = new THREE.DataTexture(d, W, W); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
