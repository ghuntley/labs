import { TAU, clamp, random, poly, line, oval, glow, gradient, star } from './art.js';
import { effects } from './tuning.js';

const edge = '#0c1b25',
  steel = ['#243440', '#a4b5b7', '#f2e5c6', '#7c939a', '#273746', '#536576'];
function box(c, x, y, w, h, tint, outline = 0) {
  c.fillStyle = Array.isArray(tint) ? gradient(c, x, y, x, y + h, tint) : tint;
  c.fillRect(x, y, w, h);
  if (outline) {
    c.strokeStyle = edge;
    c.lineWidth = outline;
    c.strokeRect(x, y, w, h);
  }
}
function screw(c, x, y, r) {
  oval(c, edge, x, y, r + 1.5);
  oval(c, '#aab1ad', x, y, r);
  line(c, edge, 1.7, x - r * 0.7, y + r * 0.7, x + r * 0.7, y - r * 0.7);
}
function bench(c) {
  box(c, 0, 0, 480, 250, ['#11202b', '#485054']);
  for (let i = 0; i < 31; i++) for (let j = 0; j < 12; j++) oval(c, '#0b1726ab', i * 16, j * 16, 2);
  for (const x of [37, 61, 89, 409, 437]) {
    const len = 56 + (x % 41);
    line(c, edge, 9, x, 27, x, len);
    oval(c, edge, x, 26, 10);
    oval(c, '#394245', x, 26, 4);
    oval(c, edge, x, len, 10);
    box(c, x - 5, len, 10, 11, '#343c40');
    screw(c, x, 24, 2.5);
  }
  for (let i = 0; i < 3; i++) {
    const x = 10 + i * 4;
    box(c, x, 218 - i * 24, 211, 24, steel, 1);
    oval(c, '#839195', x + 211, 230 - i * 24, 5, 12);
    oval(c, edge, x + 211, 230 - i * 24, 3, 9);
  }
  box(c, 0, 185, 480, 65, ['#aa6534', '#6e3b24', '#251f23']);
  for (let i = 0; i < 4; i++) box(c, 352 + i * 3, 217 - i * 7, 98, 7, steel, 1);
  box(c, 57, 214, 281, 19, steel, 3);
  box(c, 75, 197, 238, 16, '#38424d', 3);
  for (let i = 0; i < 10; i++)
    poly(c, '#f6ad19', 82 + i * 23, 199, 94 + i * 23, 199, 85 + i * 23, 211, 73 + i * 23, 211);
}
function vise(c) {
  box(c, 60, 155, 90, 37, ['#608199', '#1d3a57', '#173249'], 3);
  box(c, 97, 175, 43, 44, ['#325778', '#102536'], 3);
  box(c, 78, 126, 84, 43, ['#4586a0', '#224661'], 4);
  box(c, 77, 124, 86, 12, steel, 2);
  box(c, 49, 147, 24, 16, steel, 1);
  line(c, '#b8c6c6', 5, 46, 126, 54, 190);
  oval(c, edge, 46, 125, 5);
  oval(c, edge, 54, 192, 5);
  screw(c, 119, 153, 9);
}
function sparkShower(c, t, x, y, weld) {
  if (effects.reduced) return;
  const r = random(37);
  const tint = weld ? '#6ceaff' : '#ffb016';
  c.save();
  c.globalCompositeOperation = 'lighter';
  glow(c, x, y, 100, ['#fff', tint + '6e', tint + '00']);
  for (let i = 0; i < 85; i++) {
    const p = (r() + t * (1.4 + r())) % 1;
    const a = weld ? r() * TAU : (r() - 0.42) * 2.3;
    const dx = Math.cos(a) * (r() * 130 + 24),
      dy = Math.sin(a) * (r() * 94 + 11);
    const b = x + p * dx,
      d = y + p * dy + p * p * 56;
    line(c, i % 4 ? tint : '#fffae3', 1 + r(), b, d, b - dx * 0.13, d - dy * 0.13 - p * 6);
  }
  star(c, x, y, 25 + Math.sin(TAU * effects.sparkPulseHz * t) * 14, '#fff');
  c.restore();
}
function cut(c, p, active, t) {
  box(c, 20, 132, 426, 27, steel, 3);
  oval(c, '#aeb9b8', 445, 145.5, 7, 14);
  oval(c, edge, 445, 145.5, 5, 10);
  poly(c, edge, 116, 192, 140, 41, 193, 32, 173, 190);
  const y = active || p ? 80 + p * 26 : 65;
  c.save();
  c.translate(240, y);
  c.scale(0.78, 0.74);
  oval(c, edge, 0, 0, 74);
  oval(c, '#94a0a2', 0, 0, 71);
  oval(c, '#445260', 0, 0, 66);
  c.save();
  if (!effects.reduced) c.rotate(p * 63);
  for (let i = 0; i < 40; i++) {
    c.rotate(TAU / 40);
    poly(c, '#c1c3b5', -2, -70, 6, -75, 5, -68);
    if (i % 5 === 0) line(c, '#879199', 3, -3, -33, 3, -62);
  }
  c.restore();
  c.beginPath();
  c.arc(0, 0, 79, Math.PI, TAU);
  c.fillStyle = '#d53614';
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = edge;
  c.stroke();
  poly(c, '#fe811f', -76, -7, -61, -45, -31, -69, 6, -76, 33, -69, -26, -58, -53, -38);
  box(c, -84, -12, 168, 14, ['#ff8421', '#bb250f'], 3);
  poly(c, edge, 54, -46, 74, -47, 127, -19, 115, -1, 66, -19);
  screw(c, 0, 0, 14);
  c.restore();
  vise(c);
  if (active) sparkShower(c, t, 248, 135 + p * 22, false);
}
function weld(c, p, active, t) {
  box(c, 208, 99, 30, 112, steel, 3);
  box(c, 160, 185, 138, 15, steel, 3);
  box(c, 20, 79, 422, 30, steel, 3);
  oval(c, '#c3d4c9', 442, 94, 8, 16);
  oval(c, edge, 442, 94, 5, 11);
  box(c, 284, 79, 5, 30, '#0e1c23');
  const first = p < 0.62;
  const x = first ? 196 + 85 * p : 287,
    y = first ? 110 : 110 - (p - 0.62) * 82;
  for (let i = 0; i < p * 58; i++)
    oval(c, i % 2 ? '#faf4c6' : '#c38e62', i < 36 ? 196 + i * 1.46 : 287, i < 36 ? 110 : 110 - (i - 36) * 1.41, 3);
  c.save();
  c.translate(x + 3, y - 3);
  c.rotate(-0.78);
  line(c, '#f7e3b2', 4, 0, 0, 19, 0);
  box(c, 14, -6, 29, 12, ['#f68d37', '#914125'], 2);
  box(c, 42, -9, 40, 18, steel, 3);
  box(c, 77, -16, 123, 32, ['#298c9e', '#142b49'], 4);
  box(c, 85, 15, 36, 9, '#e54314', 2);
  for (let i = 0; i < 5; i++) box(c, 129 + 10 * i, -14, 5, 28, edge);
  c.restore();
  vise(c);
  if (active) sparkShower(c, t, x, y, true);
}
function blueprint(c, job) {
  const { next, part, phase, age } = job,
    start = next.length - part.length;
  box(c, 0, 0, 480, 250, ['#123c53', '#0c283e']);
  for (let i = 0; i < 480; i += 16) {
    line(c, '#78e7ff22', 1, i, 0, i, 250);
    line(c, '#78e7ff22', 1, 0, i, 480, i);
  }
  const first = Math.max(0, start - 98),
    x = (z) => 32 + ((z - first) / (next.length - first)) * 416;
  const y = (z) => 154 - (z - first) * 0.48 + (next.x(z) - next.x(first)) * 0.72;
  const tree = (a, b) =>
    poly(
      c,
      '#63c1bd66',
      a,
      b,
      a - 8,
      b,
      a - 3,
      b - 7,
      a - 6,
      b - 7,
      a,
      b - 18,
      a + 6,
      b - 7,
      a + 3,
      b - 7,
      a + 8,
      b
    );
  for (let j = 0; j < 26; j++) tree(17 + ((j * 74) % 446), j % 2 ? 43 + (j % 30) : 221 - (j % 17));
  const progress = phase === 'install' ? 0 : clamp(age * 1.45);
  c.lineCap = 'round';
  for (let z = first; z < next.length; z++) {
    const placed = z < start + progress * part.length;
    const color = z < start ? '#f3f4d5' : '#ffdb24';
    if (placed || z % 6 < 3) line(c, color, placed ? 5 : 2, x(z), y(z), x(z + 1), y(z + 1));
    if ((z - start) % 12 === 0 && placed) line(c, color, 2, x(z) - 4, y(z) - 10, x(z) + 4, y(z) + 10);
  }
  for (const z of [start, next.length]) {
    const a = x(z),
      b = y(z);
    oval(c, '#ffc418', a, b, 10);
    screw(c, a, b, 6);
    c.font = '900 18px Arial';
    c.fillStyle = '#fff';
    c.textAlign = 'center';
    c.fillText(z + ' FT', Math.min(a, 432), b + 38);
  }
  if (!effects.reduced && progress > 0 && progress < 1) {
    const z = start + progress * part.length;
    glow(c, x(z), y(z), 48, ['#ffeb5588', '#ffc41800']);
    star(c, x(z), y(z), 22);
  }
}
export function drawGarage(canvas, job, active, time) {
  const c = canvas.getContext('2d');
  c.save();
  c.scale(2, 2);
  if (job.phase === 'cut' || job.phase === 'weld') {
    bench(c);
    (job.phase === 'cut' ? cut : weld)(c, job.progress, active, time);
  } else blueprint(c, job);
  c.restore();
}
