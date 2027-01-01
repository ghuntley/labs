// Set dressing for the inside of the shell: the pet's squat among the
// circuitry. Painted once per scene and size.
import { T } from './tuning.js';
import { INK, ell, circ, fs, line, poly, rr, vgrad, canvas, PIX } from './paint.js';
import { rng } from './rng.js';

export function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }

const PAL = {
  bedroom: { far: '#8fc79a', near: '#6fb08a', board: '#2f8a62', trace: '#e8c860', glow: '#fff6c8' },
  class: { far: '#8cc4c0', near: '#5fa3a8', board: '#2c7f6c', trace: '#e8c860', glow: '#f0ffd8' },
  lounge: { far: '#e8b48a', near: '#d8946c', board: '#3d8460', trace: '#f0c860', glow: '#fff3c0' },
  night: { far: '#4a55a8', near: '#3a4490', board: '#1f5a62', trace: '#c9a84a', glow: '#9fd8ff' },
  show: { far: '#d8a8d8', near: '#b888cc', board: '#2f8a62', trace: '#f0c860', glow: '#fff6c8' },
};

// x0..x1, y0..y1 in world units.
export function paintSet(id, S, W, iconY, x0, x1, y0, y1, k) {
  const P = PAL[id] ?? PAL.bedroom, night = id === 'night', F = T.floorY;
  const railY = iconY - T.iconH - 22;
  const cv = canvas((x1 - x0) * k, (y1 - y0) * k), c = cv.getContext('2d');
  c.scale(k, k); c.translate(-x0, -y0);
  const r = rng(21);

  // frosted LCD behind the play area
  const g = c.createLinearGradient(0, railY - 30, 0, F);
  const lcd = night ? '#39408f' : S.lcd;
  g.addColorStop(0, hexA(lcd, 0)); g.addColorStop(0.22, hexA(lcd, night ? 0.5 : 0.5)); g.addColorStop(0.6, hexA(lcd, 0.86)); g.addColorStop(1, hexA(night ? '#6a78c8' : S.lcd, 0.97));
  c.fillStyle = g; c.fillRect(x0, railY - 30, x1 - x0, F - railY + 30);

  // backlight bloom
  c.save(); c.beginPath(); c.rect(x0, railY, x1 - x0, F - railY); c.clip();
  const bl = c.createRadialGradient(W / 2, F, 20, W / 2, F, W * 0.6); bl.addColorStop(0, hexA(P.glow, night ? 0.35 : 0.75)); bl.addColorStop(1, hexA(P.glow, 0));
  c.fillStyle = bl; c.fillRect(x0, railY, x1 - x0, F - railY);

  // pixel wallpaper: two parallax-free layers of a very cheap landscape
  const px = 10;
  const hills = (amp, base, f, ph, col, a) => {
    c.fillStyle = hexA(col, a); c.beginPath();
    for (let x = Math.floor(x0 / px) * px; x < x1; x += px) { const hh = Math.round((base + Math.sin(x * f + ph) * amp + Math.sin(x * f * 2.3 + ph * 2) * amp * 0.4) / px) * px; c.rect(x, F - hh, px + 0.5, hh); }
    c.fill();
  };
  const sprite = (rows, gx, gy, col, s = px) => { c.fillStyle = col; rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === '#') c.fillRect(gx + i * s, gy - (rows.length - j) * s, s + 0.4, s + 0.4); })); };
  const cloud = ['...####.....', '..######.##.', '.###########', '############'];
  if (id === 'bedroom' || id === 'lounge') for (let i = 0; i < 6; i++) sprite(cloud, x0 + ((i * 397) % (x1 - x0)), F - 150 - (i % 3) * 22, night ? 'rgba(180,200,255,.18)' : 'rgba(255,255,255,.6)', 8);
  if (night) for (let i = 0; i < 30; i++) { c.fillStyle = 'rgba(255,255,220,.5)'; c.fillRect(x0 + r() * (x1 - x0), railY + 60 + r() * 120, 5, 5); }
  hills(26, 92, 0.008, 1, P.far, 0.55);
  const tree = ['..#..', '.###.', '.###.', '#####', '#####', '..#..', '..#..'];
  const house = ['....#....', '...###...', '..#####..', '.#######.', '#########', '.#######.', '.#..###.#', '.#..###.#', '.######.#'];
  const DECOR = {
    bedroom: [tree, house, tree],
    // stacked books, a pencil, a ruler of digits
    class: [['#########', '#.......#', '#########', '.#######.', '.#.....#.', '.#######.', '#########'], ['..#..', '.###.', '.#.#.', '.#.#.', '.#.#.', '.#.#.', '.#.#.', '.#.#.', '.###.', '.###.'], ['.###...###.', '#...#.#...#', '...#.....#.', '..#.....#..', '.#.......#.', '#####.####.']],
    lounge: [['####....', '#..#....', '#..#####', '#####..#', '#..##..#', '#..#####', '####....'], ['..###..', '.#####.', '#######', '#######', '.#####.', '..###..', '...#...', '....#..', '...#...'], ['#...#...#', '##.###.##', '#########', '#.#.#.#.#', '#########', '###...###', '###...###']],
    night: [['..####.', '.##....', '##.....', '##.....', '##.....', '.##....', '..####.'], ['#.....#', '##.#.##', '#######', '.#####.', '..#.#..'], ['...#...', '..###..', '..###..', '.#####.', '.#####.', '#######', '...#...']],
    show: [['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'], ['..#####', '..#...#', '..#...#', '..#...#', '###.###', '###.###'], ['#######', '#.###.#', '.#####.', '..###..', '...#...', '..###..', '.#####.']],
  }[id] ?? [tree, house, tree];
  const floaty = id === 'night' || id === 'show';
  let di = 0;
  for (let x = Math.floor(x0 / 170) * 170 + 30; x < x1; x += 170, di++) {
    const spr = DECOR[di % 3], up = floaty && !(id === 'night' && di % 3 === 2);
    sprite(spr, x + (di % 2) * 30, up ? F - 120 - (di % 3) * 26 : F - 44 - (di % 2) * 8, hexA(up && id === 'night' ? '#c8d4ff' : P.near, up ? 0.4 : 0.6), di % 2 ? 7 : 9);
  }
  hills(14, 40, 0.013, 4, P.near, 0.75);
  // LCD grid
  c.fillStyle = night ? 'rgba(10,10,50,.13)' : 'rgba(40,80,50,.075)'; c.beginPath();
  for (let x = Math.floor(x0 / px) * px; x < x1; x += px) c.rect(x, railY + 50, 1.2, F - railY);
  for (let y = F; y > railY + 50; y -= px) c.rect(x0, y, x1 - x0, 1.2);
  c.fill();
  c.restore();

  // ---- the squat: homely junk made of components, kept low contrast ----
  const ink = night ? 'rgba(15,15,50,.55)' : 'rgba(50,60,70,.42)';
  c.save(); c.globalAlpha = night ? 0.75 : 0.62;
  const lx = 26, rx = W - 26;
  // matchbox bed
  c.save(); c.translate(lx + 70, F);
  rr(c, -58, -44, 116, 44, 6); fs(c, '#e86a5a', 3, ink); rr(c, -48, -36, 96, 26, 3); fs(c, '#ffe9b0', 2, ink);
  c.fillStyle = '#c0392b'; c.font = `700 13px ${PIX}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('HOME', 0, -22);
  rr(c, -62, -58, 124, 18, 9); fs(c, '#8fb8ff', 3, ink); rr(c, -56, -70, 36, 18, 9); fs(c, '#fff', 3, ink);
  c.restore();
  // capacitor lamp
  c.save(); c.translate(rx - 150, F);
  line(c, [-6, 0, -6, -40], 3, ink); line(c, [6, 0, 6, -40], 3, ink);
  rr(c, -17, -92, 34, 56, 7); fs(c, '#4a6ad0', 3, ink); c.fillStyle = '#b8c8ff'; c.fillRect(6, -88, 7, 48); ell(c, 0, -92, 17, 5); fs(c, '#d0d8f0', 3, ink);
  c.restore();
  // potted sprout in a thimble
  c.save(); c.translate(rx - 60, F);
  for (const d of [-1, 0, 1]) { c.save(); c.translate(0, -34); c.rotate(d * 0.6); ell(c, 0, -20, 9, 20); fs(c, '#58b868', 3, ink); c.restore(); }
  poly(c, [-20, -36, 20, -36, 15, 0, -15, 0]); fs(c, '#c8ccd8', 3, ink);
  for (let i = 0; i < 6; i++) { circ(c, -10 + (i % 3) * 10, -26 + Math.floor(i / 3) * 12, 2); fs(c, ink, 0); }
  c.restore();
  // a stray resistor
  c.save(); c.translate(W * 0.36, F - 12); line(c, [-40, 6, 40, 6], 3, ink); rr(c, -20, -4, 40, 18, 9); fs(c, '#e8c890', 3, ink);
  ['#c0392b', '#7a3f1d', '#f0a020'].forEach((col, i) => { c.fillStyle = col; c.fillRect(-12 + i * 10, -3, 5, 16); }); c.restore();
  c.restore();

  // ---- outside the walls: raw guts of the toy ----
  for (const d of [-1, 1]) {
    const edge = d < 0 ? 0 : W, span = d < 0 ? -x0 : x1 - W;
    if (span < 150) continue;
    c.save(); c.translate(edge, 0); c.scale(d, 1);
    const top = railY - 10;
    c.beginPath(); c.moveTo(0, F + 2); c.lineTo(0, top + 40); c.quadraticCurveTo(0, top, 40, top); c.lineTo(span + 50, top); c.lineTo(span + 50, F + 2); c.closePath();
    c.fillStyle = vgrad(c, top, F, S.shell[1], shadeHex(S.shell[1], -0.35)); c.fill();
    c.save(); c.clip();
    // board
    rr(c, 22, top + 46, span + 60, F - top, 10); fs(c, P.board, 4, 'rgba(30,15,50,.6)');
    c.strokeStyle = hexA(P.trace, 0.55); c.lineWidth = 3; c.lineJoin = 'round';
    for (let i = 0; i < 9; i++) { const y = top + 70 + i * 26, a = 30 + r() * 60; c.beginPath(); c.moveTo(24, y); c.lineTo(a + 20, y); c.lineTo(a + 40, y + 20); c.lineTo(span + 60, y + 20); c.stroke(); circ(c, a + 20, y, 5); fs(c, P.trace, 0); }
    if (d < 0) { // coin cell
      const cx = Math.min(span / 2 + 20, 130), cy = F - 110;
      circ(c, cx, cy, 74); fs(c, '#aab0c0', 5); circ(c, cx, cy, 62); fs(c, vgrad(c, cy - 60, cy + 60, '#f0f2f8', '#b8bccc'), 3, '#888ca0');
      c.save(); c.translate(cx, cy); c.scale(-1, 1); c.fillStyle = '#7a7e94'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 22px ${PIX}`; c.fillText('CR2032', 0, -8); c.font = `700 16px ${PIX}`; c.fillText('3V  +', 0, 20); c.restore();
    } else { // epoxy blob chip and a piezo
      const cx = Math.min(span / 2 + 20, 130), cy = F - 150;
      circ(c, cx, cy, 52); fs(c, '#d8b04a', 5); circ(c, cx, cy, 36); fs(c, '#f0f0f0', 3, '#a88a3a');
      rr(c, cx - 50, F - 76, 100, 50, 6); fs(c, '#2a2638', 4);
      for (let i = 0; i < 6; i++) { c.fillStyle = '#c8ccd8'; c.fillRect(cx - 42 + i * 16, F - 86, 7, 10); c.fillRect(cx - 42 + i * 16, F - 26, 7, 10); }
    }
    // screw boss
    circ(c, 44, top + 26, 13); fs(c, shadeHex(S.shell[0], -0.1), 4); line(c, [37, top + 26, 51, top + 26], 4); line(c, [44, top + 19, 44, top + 33], 4);
    c.restore();
    c.beginPath(); c.moveTo(0, F + 2); c.lineTo(0, top + 40); c.quadraticCurveTo(0, top, 40, top); c.lineTo(span + 50, top); fs(c, null, 6);
    line(c, [8, F - 10, 8, top + 50], 4, 'rgba(255,255,255,.25)');
    c.restore();
  }

  // ---- floor ----
  c.fillStyle = vgrad(c, F, F + 120, P.board, shadeHex(P.board, -0.5)); c.fillRect(x0, F, x1 - x0, y1 - F + 10);
  c.fillStyle = night ? '#a8c0ff' : '#f4ffe0'; c.fillRect(x0, F, x1 - x0, 10);
  c.fillStyle = night ? '#7088d8' : hexA(P.near, 1); for (let x = Math.floor(x0 / 20) * 20; x < x1; x += 20) c.fillRect(x, F + 6, 10, 4);
  c.fillStyle = INK; c.fillRect(x0, F - 2, x1 - x0, 3.5); c.fillRect(x0, F + 10, x1 - x0, 3.5);
  c.fillStyle = hexA(P.trace, 0.8);
  for (let x = Math.floor(x0 / 60) * 60; x < x1; x += 60) { c.fillRect(x, F + 20, 34, 4); c.fillRect(x + 30, F + 20, 4, 16); c.fillRect(x + 30, F + 33, 40, 4); circ(c, x, F + 22, 4.5); c.fill(); }
  return { cv, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export function shadeHex(hex, k) {
  const n = parseInt(hex.slice(1), 16), f = v => Math.round(clamp8(k < 0 ? v * (1 + k) : v + (255 - v) * k));
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(v => f(v).toString(16).padStart(2, '0')).join('');
}
const clamp8 = v => Math.max(0, Math.min(255, v));
