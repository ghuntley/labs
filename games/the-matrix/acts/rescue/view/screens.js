// What the Agents' monitors show: neural traces, cortex scans and the prisoner's vitals.
import { canvasTex, cached, rng } from './kit.js';

const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const p = hash(i, j), q = hash(i + 1, j), r = hash(i, j + 1), s = hash(i + 1, j + 1);
  return p + (q - p) * a + (r - p) * b + (p - q - r + s) * a * b;
}
const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1 + 7, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3 + 3) * 0.15;

// A slice through a head: skull, folded cortex, ventricles.
function scan(x, cx, cy, rx, ry, seed, side) {
  const w = Math.ceil(rx * 2), h = Math.ceil(ry * 2), im = x.createImageData(w, h), d = im.data;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const u = (i / w) * 2 - 1, v = (j / h) * 2 - 1;
    let r = Math.hypot(u, v);
    if (side) r = Math.hypot(u * (v > 0.3 ? 1.1 : 1), v > 0 ? v * 1.25 : v);
    let k = 0;
    if (r < 1) {
      const warp = fbm(u * 3 + seed, v * 3) * 2.5;
      const fold = Math.abs(Math.sin((u * 7 + warp * 2.2) * 1.6) * Math.cos((v * 6 - warp * 2) * 1.5));
      const grain = fbm(u * 14 + seed, v * 14);
      k = 0.55 + 0.4 * grain;
      if (r > 0.45) k *= 0.35 + 0.65 * Math.min(1, fold * 2.2);
      if (!side) {
        if (Math.abs(u) < 0.025 + 0.02 * Math.abs(v)) k *= 0.15;
        const vent = Math.hypot((Math.abs(u) - 0.13 - v * 0.05) * 2.6, (v - 0.02) * 1.1);
        if (vent < 0.3) k *= 0.12 + vent;
      } else if (Math.hypot((u + 0.05) * 1.2, (v - 0.1 + u * u) * 3) < 0.35) k *= 0.25;
      if (r > 0.86) k = r > 0.92 ? 1 : 0.1;
      k *= Math.min(1, (1 - r) * 30);
    }
    const o = (j * w + i) * 4;
    d[o] = 10 + 150 * k * k; d[o + 1] = 30 + 225 * k; d[o + 2] = 32 + 215 * k; d[o + 3] = r < 1 ? 255 : 0;
  }
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(im, 0, 0);
  x.drawImage(c, cx - rx, cy - ry);
}

function paint(x) {
  const r = rng(12), C = '#38d8d0', D = 'rgba(56,216,208,0.35)', F = 'rgba(56,216,208,0.12)', G = '#58e0a0';
  const box = (a, b, w, h) => { x.fillStyle = 'rgba(20,90,90,0.18)'; x.fillRect(a, b, w, h); x.strokeStyle = D; x.lineWidth = 1.5; x.strokeRect(a, b, w, h); };
  const grid = (a, b, w, h, s = 16) => { x.fillStyle = F; for (let i = s; i < w; i += s) x.fillRect(a + i, b, 1, h); for (let j = s; j < h; j += s) x.fillRect(a, b + j, w, 1); };
  const text = (t, a, b, s = 11, c = C) => { x.fillStyle = c; x.font = `${s}px monospace`; x.fillText(t, a, b); };
  const rows = (a, b, w, n, s = 9) => { x.fillStyle = D; for (let i = 0; i < n; i++) { x.fillRect(a, b + i * s, w * (0.3 + r() * 0.5), 3); x.fillRect(a + w * 0.85, b + i * s, w * 0.15, 3); } };
  const trace = (a, b, w, amp, f, c = C, lw = 1.6) => { x.strokeStyle = c; x.lineWidth = lw; x.beginPath(); for (let t = 0; t <= w; t += 2) x.lineTo(a + t, b - f(t) * amp); x.stroke(); };
  const eeg = s => t => (fbm(t * 0.08 + s, s) - 0.5) * 2.2 + Math.sin(t * 0.9 + s) * 0.15 + (r() - 0.5) * 0.3;
  const ecg = p => t => { const u = (t % p) / p; return u > 0.3 && u < 0.32 ? -0.2 : u >= 0.32 && u < 0.35 ? 1 : u >= 0.35 && u < 0.38 ? -0.35 : u > 0.5 && u < 0.65 ? Math.sin((u - 0.5) / 0.15 * 3.14) * 0.25 : u > 0.15 && u < 0.23 ? Math.sin((u - 0.15) / 0.08 * 3.14) * 0.12 : 0; };
  const bars = (a, b, n, h, w = 6) => { for (let i = 0; i < n; i++) { const v = h * (0.15 + 0.85 * fbm(i * 0.3, a)); x.fillStyle = i % 7 === 3 ? '#c8f8f0' : C; x.fillRect(a + i * (w + 2), b - v, w, v); } };
  const cell = (i, fn) => {
    x.save(); x.translate((i % 2) * 512, (i >> 1) * 512);
    const bg = x.createRadialGradient(256, 256, 20, 256, 256, 380); bg.addColorStop(0, '#06201f'); bg.addColorStop(1, '#010807'); x.fillStyle = bg; x.fillRect(0, 0, 512, 512);
    x.fillStyle = 'rgba(56,216,208,0.25)'; x.fillRect(16, 18, 480, 18);
    fn();
    x.fillStyle = 'rgba(0,0,0,0.28)'; for (let j = 0; j < 512; j += 4) x.fillRect(0, j, 512, 1.5);
    x.restore();
  };
  // 0: banks of neural traces
  cell(0, () => {
    text('NEURAL INTERFACE  //  SUBJECT 0x3F2A', 24, 31, 12, '#c8fff8'); text('REC', 460, 31, 12, '#ffb050');
    box(18, 46, 110, 300); for (let i = 0; i < 10; i++) { text('CH' + String(i + 1).padStart(2, '0'), 26, 66 + i * 29); x.fillStyle = C; x.fillRect(64, 58 + i * 29, 10 + r() * 46, 8); }
    box(136, 46, 358, 300); grid(136, 46, 358, 300, 15);
    for (let i = 0; i < 10; i++) trace(140, 62 + i * 29, 350, 11, eeg(i * 3.1), i % 3 ? G : C);
    box(18, 356, 150, 136); rows(28, 370, 130, 13);
    box(176, 356, 200, 136); grid(176, 356, 200, 136, 20); bars(184, 486, 23, 110);
    box(384, 356, 110, 136); scan(x, 439, 424, 40, 50, 4);
  });
  // 1: twin cortex scans
  cell(1, () => {
    text('CORTEX TOMOGRAPHY', 24, 31, 12, '#c8fff8'); text('SLICE 044 / 128', 370, 31, 12, '#c8fff8');
    box(18, 46, 234, 320); box(260, 46, 234, 320); grid(18, 46, 234, 320, 26); grid(260, 46, 234, 320, 26);
    scan(x, 135, 206, 92, 118, 1.3); scan(x, 377, 200, 104, 96, 8.1, true);
    x.strokeStyle = D; x.beginPath(); x.moveTo(135, 60); x.lineTo(135, 350); x.moveTo(30, 206); x.lineTo(240, 206); x.stroke();
    text('AXIAL', 26, 358); text('SAGITTAL', 268, 358);
    box(18, 376, 150, 116); bars(28, 484, 16, 90);
    box(176, 376, 318, 116); grid(176, 376, 318, 116, 20); trace(180, 420, 310, 22, eeg(2)); trace(180, 462, 310, 16, eeg(9), G);
  });
  // 2: vitals
  cell(2, () => {
    text('PHYSIOLOGICAL MONITOR', 24, 31, 12, '#c8fff8');
    const ch = [['HR', '142', ecg(90), G], ['RESP', '31', t => Math.sin(t * 0.045), C], ['EEG', '0.87', eeg(5), '#a0f0e8'], ['BP', '168', t => Math.pow(Math.sin((t % 90) / 90 * 3.14), 3) - 0.4, '#e0c060']];
    ch.forEach(([n, v, f, c], i) => {
      const y = 46 + i * 112; box(18, y, 350, 104); grid(18, y, 350, 104, 20); trace(22, y + 62, 342, 34, f, c, 2.6); text(n, 26, y + 16, 13, c);
      box(376, y, 118, 104); text(n, 386, y + 20, 13, c); x.font = 'bold 46px monospace'; x.fillStyle = c; x.fillText(v, 384, y + 76);
    });
  });
  // 3: scope
  cell(3, () => {
    text('SIGNAL ANALYSIS', 24, 31, 12, '#c8fff8');
    box(24, 50, 464, 330); grid(24, 50, 464, 330, 29);
    trace(28, 200, 456, 90, t => Math.sin(t * 0.05) * (0.6 + 0.4 * Math.sin(t * 0.013)), G, 3);
    trace(28, 260, 456, 50, eeg(1), C, 2);
    for (let i = 0; i < 4; i++) { box(24 + i * 118, 396, 110, 90); text(['FREQ', 'AMP', 'PHASE', 'GAIN'][i], 32 + i * 118, 416); text((r() * 90 + 10).toFixed(1), 32 + i * 118, 460, 30); }
  });
}

export const screens = () => cached('office-screens', () => { const t = canvasTex(1024, 1024, paint); t.flipY = false; t.anisotropy = 8; return t; });
