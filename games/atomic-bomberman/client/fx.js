// Pre-baked procedural effect sprites: flames, glows, smoke, shadows.
import { canvas } from './art.js';

export const FLAME_FRAMES = 12;
const S = 64, PAD = 2, C = S + PAD * 2;

function radial(size, stops) {
  const c = canvas(size, size), x = c.getContext('2d'), r = size / 2;
  const g = x.createRadialGradient(r, r, 0, r, r, r);
  for (const [o, col] of stops) g.addColorStop(o, col);
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  return c;
}

// Fire colour ramp.
const RAMP = [[0, 150, 20, 0, 0], [0.12, 220, 40, 0, 0.85], [0.3, 255, 100, 0, 1], [0.5, 255, 170, 20, 1], [0.72, 255, 230, 90, 1], [0.95, 255, 255, 225, 1], [1, 255, 255, 240, 1]];
const GOLD = [[0, 160, 70, 0, 0], [0.12, 240, 130, 0, 0.9], [0.35, 255, 195, 20, 1], [0.6, 255, 240, 120, 1], [1, 255, 255, 255, 1]];
function ramp(R, v, out, i) {
  v = Math.max(0, Math.min(1, v));
  let k = 0;
  while (k < R.length - 2 && v > R[k + 1][0]) k++;
  const a = R[k], b = R[k + 1], t = (v - a[0]) / (b[0] - a[0]);
  out[i] = a[1] + (b[1] - a[1]) * t; out[i + 1] = a[2] + (b[2] - a[2]) * t; out[i + 2] = a[3] + (b[3] - a[3]) * t;
  out[i + 3] = 255 * (a[4] + (b[4] - a[4]) * t);
}
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, y, period) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const w = n => ((n % period) + period) % period;
  const a = hash(w(xi), yi), b = hash(w(xi + 1), yi), c = hash(w(xi), yi + 1), d = hash(w(xi + 1), yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// Rows: 0 core, 1 beam, 2 rounded tip, 3 blunt end, 4 outer half beam. Beams run toward +x.
// Each frame has a 2px gutter copied from its edge so filtering never seams.
function flameSheet(R) {
  const rows = 5, SW = C * FLAME_FRAMES;
  const sheet = canvas(SW, C * rows), ctx = sheet.getContext('2d');
  const img = ctx.createImageData(SW, C * rows);
  for (let f = 0; f < FLAME_FRAMES; f++) {
    const t = f / (FLAME_FRAMES - 1);
    const width = t < 0.12 ? 0.7 + (t / 0.12) * 0.3 : t < 0.6 ? 1 - 0.04 * Math.sin(t * 30) : 1 - ((t - 0.6) / 0.4) * 0.75;
    const heat = t < 0.55 ? 1.05 : 1.05 - (t - 0.55) * 1.2;
    const half = 0.4 * width;
    for (let shape = 0; shape < rows; shape++) {
      for (let py = -PAD; py < S + PAD; py++) for (let px = -PAD; px < S + PAD; px++) {
        const qx = Math.max(0, Math.min(S - 1, px)), qy = Math.max(0, Math.min(S - 1, py));
        const u = shape === 4 ? 0.5 + (qx + 0.5) / S / 2 : (qx + 0.5) / S, v = (qy + 0.5) / S - 0.5;
        const n = vnoise(u * 4 - f / 3, v * 5 + 10, 4) * 0.6 + vnoise(u * 8 - f / 1.5, v * 10, 8) * 0.4;
        let val;
        const beam = (hw) => (hw <= 0.01 ? -1 : 1 - Math.abs(v) / hw);
        if (shape === 1 || shape === 4) val = beam(half);
        else if (shape === 2) val = beam(half * (u < 0.4 ? 1 : Math.sqrt(Math.max(0, 1 - ((u - 0.4) / 0.58) ** 2))));
        else if (shape === 3) val = beam(half * (u < 0.75 ? 1 : Math.sqrt(Math.max(0, 1 - ((u - 0.75) / 0.3) ** 2)) * 0.6 + 0.4));
        else {
          const r = Math.hypot(u - 0.5, v), ang = Math.atan2(v, u - 0.5);
          val = 1 - r / (0.46 * width * (0.92 + 0.08 * Math.cos(ang * 8 + t * 8)));
        }
        val += (n - 0.5) * 0.4 * Math.min(1, Math.max(0, val + 0.6));
        if (val <= 0) continue;
        const i = ((shape * C + py + PAD) * SW + f * C + px + PAD) * 4;
        ramp(R, (val * 1.15 + 0.06) * heat + (shape === 0 ? 0.15 : 0), img.data, i);
        if (t > 0.75) img.data[i + 3] *= Math.max(0.15, (1 - t) / 0.25);
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return sheet;
}
export function flamePiece(ctx, sheet, f, row, x, y, w, h) {
  ctx.drawImage(sheet, f * C + PAD, row * C + PAD, S, S, x, y, w, h);
}

export const fx = {};
export function initFx() {
  if (fx.flame) return;
  fx.flame = flameSheet(RAMP);
  fx.goldFlame = flameSheet(GOLD);
  fx.glow = radial(64, [[0, 'rgba(255,200,90,1)'], [0.4, 'rgba(255,120,30,.45)'], [1, 'rgba(255,60,0,0)']]);
  fx.white = radial(64, [[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,255,255,.5)'], [1, 'rgba(255,255,255,0)']]);
  fx.shadow = radial(64, [[0, 'rgba(0,0,0,.55)'], [0.6, 'rgba(0,0,0,.35)'], [1, 'rgba(0,0,0,0)']]);
  fx.smoke = radial(64, [[0, 'rgba(90,85,90,.8)'], [0.5, 'rgba(70,65,70,.5)'], [1, 'rgba(60,60,60,0)']]);
  fx.puff = radial(64, [[0, 'rgba(255,255,255,.9)'], [0.6, 'rgba(240,240,240,.6)'], [1, 'rgba(255,255,255,0)']]);
  fx.scorch = radial(64, [[0, 'rgba(20,10,5,.5)'], [0.6, 'rgba(20,10,5,.25)'], [1, 'rgba(20,10,5,0)']]);
  fx.tints = {};
}
export function tintGlow(hex) {
  return (fx.tints[hex] ??= radial(64, [[0, hex], [0.35, hex + '88'], [1, hex + '00']]));
}
