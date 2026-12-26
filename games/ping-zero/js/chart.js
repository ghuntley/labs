import { TAU } from './tuning.js';

export function surface(canvas, w, h) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(w * dpr));
  canvas.height = Math.max(1, Math.round(h * dpr));
  const c = canvas.getContext('2d');
  c.scale(dpr, dpr);
  return c;
}

function seed(n) {
  return () => ((n = Math.imul(n, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;
}

// Two hand-cut rows on a common 398-unit measure. Keep the lettering sharp
// when the instrument folds into its single-line portrait layout.
const rows = [
  [
    'M0 0H90L108 18V57L90 75H30V100H0ZM30 24V51H73L78 46V29L73 24Z',
    'M120 0H152V100H120Z',
    'M166 0H195L247 56V0H276V100H247L195 44V100H166Z',
    'M306 0H380L398 18V34H368V28L363 23H325L319 29V71L325 77H369V64H346V44H398V100H306L288 82V18Z',
  ],
  [
    'M0 0H92V22L41 76H92V100H0V78L51 24H0Z',
    'M103 0H186V23H132V38H180V60H132V77H186V100H103Z',
    'M198 0H275L293 18V51L278 66L298 100H265L247 69H227V100H198ZM227 23V47H258L264 41V29L258 23Z',
    'M322 0H380L398 18V82L380 100H322L304 82V18ZM337 23L332 28V72L337 77H365L370 72V28L365 23Z',
    'M323 77L369 15H381L335 77Z',
  ],
];
export function paintLogo(canvas) {
  const { width: w, height: h } = canvas.getBoundingClientRect();
  if (!w || !h) return;
  const c = surface(canvas, w, h), line = w / h > 3;
  c.save();
  c.scale(w / (line ? 821 : 398), h / (line ? 100 : 211));
  for (let i = 0; i < 2; i++) {
    const grad = c.createLinearGradient(0, 0, 0, 100);
    grad.addColorStop(0, i ? '#72ffda' : '#f0fff9');
    grad.addColorStop(1, i ? '#27e9b8' : '#d3f4ea');
    c.fillStyle = grad;
    for (const d of rows[i]) c.fill(new Path2D(d), 'evenodd');
    c.translate(line ? 423 : 0, line ? 0 : 111);
  }
  c.restore();
  c.globalCompositeOperation = 'source-atop';
  const rand = seed(807);
  c.fillStyle = '#02251c33';
  for (let i = 0; i < w * h * 0.07; i++) c.fillRect(w * rand(), h * rand(), rand() * 1.6, 0.8);
}

export function line(c, x, y, u, v) {
  c.beginPath(); c.moveTo(x, y); c.lineTo(u, v); c.stroke();
}
export function circle(c, x, y, r, fill = false) {
  c.beginPath(); c.arc(x, y, r, 0, TAU);
  if (fill) c.fill(); else c.stroke();
}
export function glow(c, x, y, radius, color, strength = 1) {
  const halo = c.createRadialGradient(x, y, 0, x, y, radius);
  halo.addColorStop(0, color);
  halo.addColorStop(1, color + '00');
  c.save(); c.globalAlpha *= strength; c.fillStyle = halo;
  c.fillRect(x - radius, y - radius, radius * 2, radius * 2); c.restore();
}

// Fold a family of depth contours together, then cache the result. The same
// ridges continue outside the CRT, beneath the registration grid.
export function ridge(c, x, y, rx, ry, angle, color) {
  c.save(); c.translate(x, y); c.rotate(angle);
  c.strokeStyle = color;
  for (let i = 0; i < 23; i++) {
    const r = 0.13 + i / 24;
    c.beginPath();
    for (let n = 0; n < 460; n++) {
      const a = n / 460 * TAU;
      const h = r + Math.sin(3 * a + r) * .055 + Math.sin(5 * a - r * 2) * .042 +
        Math.sin(9 * a + r * 3) * .028 + Math.sin(18 * a + r * 4) * .014 + Math.cos(37 * a - r) * .005;
      const u = rx * h * Math.cos(a), v = ry * h * Math.sin(a);
      c.lineTo(u + Math.sin(v / ry * 6) * rx * .15, v + Math.sin(u / rx * 7) * ry * .12);
    }
    c.closePath();
    c.lineWidth = i % 5 ? .8 : 1.65;
    c.stroke();
  }
  c.restore();
}
export function flecks(c, x, y, w, h, count) {
  const rand = seed(313);
  for (let i = 0; i < count; i++) {
    const s = .35 + rand() ** 4 * 1.5;
    c.fillRect(x + w * rand(), y + h * rand(), s, s);
  }
}
export function paintChart(canvas) {
  const w = canvas.clientWidth, h = canvas.clientHeight, size = Math.max(w, h);
  const c = surface(canvas, w, h);
  c.fillStyle = '#031715'; c.fillRect(0, 0, w, h);
  glow(c, w * .72, h * .5, size * .53, '#064134', .5);
  const field = '#298c7545';
  ridge(c, w * .05, -size * .08, size * .36, size * .16, -.23, field);
  ridge(c, -size * .055, h * .78, size * .275, size * .16, -.61, field);
  ridge(c, w * .41, h + size * .1, size * .31, size * .17, -.52, field);
  ridge(c, w * .83, -size * .01, size * .32, size * .24, .46, field);
  ridge(c, w + size * .12, h * .74, size * .34, size * .22, -.98, field);
  glow(c, w * .23, h * .48, size * .43, '#02110f', .94);
  const grid = Math.max(52, Math.round(size / 17));
  c.strokeStyle = '#73ffd611'; c.lineWidth = .8;
  for (let x = w / 2 % grid; x < w; x += grid) line(c, x, 0, x, h);
  for (let y = h / 2 % grid; y < h; y += grid) line(c, 0, y, w, y);
  c.strokeStyle = '#73ffd64d';
  for (let y = h / 2 % (grid * 2); y < h; y += grid * 2) {
    for (let x = w / 2 % (grid * 2); x < w; x += grid * 2) {
      line(c, x - 4, y, x + 4, y); line(c, x, y - 4, x, y + 4);
    }
  }
  c.fillStyle = '#88ffdf25'; flecks(c, 0, 0, w, h, w * h / 83);
  const shade = c.createRadialGradient(w / 2, h / 2, size * .2, w / 2, h / 2, Math.hypot(w, h) * .52);
  shade.addColorStop(0, '#000b0a00'); shade.addColorStop(1, '#00080691');
  c.fillStyle = shade; c.fillRect(0, 0, w, h);
}
