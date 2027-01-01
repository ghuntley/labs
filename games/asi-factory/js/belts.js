// Pre-rendered belt tiles. Drawn once per style into a sheet of animation frames.
import { mk } from './gfx.js';
import { DX, DY } from './sim.js';

export const FRAMES = 8;
const S = 64;

// Position along a lane in tile-local coords (0..1).
export function lanePos(l, p, out) {
  const d = l.d;
  if (l.curve) {
    const f = l.from;
    // arc centre
    const ox = 0.5 - DX[f] * 0.5 + DX[d] * 0.5, oy = 0.5 - DY[f] * 0.5 + DY[d] * 0.5;
    const a = p * Math.PI * 0.5, ca = Math.cos(a), sa = Math.sin(a);
    // start offset from arc centre is -D*0.5, end offset is +F*0.5
    out.x = ox + (-DX[d] * ca + DX[f] * sa) * 0.5; out.y = oy + (-DY[d] * ca + DY[f] * sa) * 0.5;
  } else { out.x = 0.5 + DX[d] * (p - 0.5); out.y = 0.5 + DY[d] * (p - 0.5); }
  return out;
}

export function bakeBelts(accent, fast) {
  // rows: 0-3 straight, 4-11 curves (d*2 + turn), cols: frames. plus extras row 12.
  const sheet = mk(S * FRAMES, S * 13), c = sheet.getContext('2d');
  const body = fast ? '#2b3350' : '#30323f', rail = fast ? '#8fa8d8' : '#8a8798', tread = fast ? '#3d4a78' : '#41434f';
  for (let fr = 0; fr < FRAMES; fr++) {
    const ph = fr / FRAMES;
    for (let d = 0; d < 4; d++) {
      c.save(); c.translate((fr + 0.5) * S, (d + 0.5) * S); c.rotate((d * Math.PI) / 2);
      c.beginPath(); c.rect(-S / 2, -S / 2, S, S); c.clip();
      straight(c, ph, body, rail, tread, accent);
      c.restore();
      for (let t = 0; t < 2; t++) {
        // t=0: came from direction (d+1)%4 ... define f
        const f = t === 0 ? (d + 1) % 4 : (d + 3) % 4;
        c.save(); c.translate((fr + 0.5) * S, (4 + d * 2 + t + 0.5) * S);
        c.beginPath(); c.rect(-S / 2, -S / 2, S, S); c.clip();
        curve(c, ph, f, d, body, rail, tread, accent);
        c.restore();
      }
    }
  }
  // extras: end cap shadow, bridge
  for (let d = 0; d < 4; d++) {
    c.save(); c.translate((d + 0.5) * S, 12.5 * S); c.rotate((d * Math.PI) / 2);
    c.fillStyle = 'rgba(5,5,15,.45)'; c.fillRect(-S / 2, -S * 0.36, S, S * 0.86);
    c.restore();
  }
  for (let d = 0; d < 2; d++) { // overpass
    c.save(); c.translate((4 + d + 0.5) * S, 12.5 * S); c.rotate((d * Math.PI) / 2);
    c.fillStyle = 'rgba(0,0,10,.5)'; c.fillRect(-S / 2, -S * 0.3, S, S * 0.78);
    c.fillStyle = body; c.fillRect(-S / 2, -S * 0.36, S, S * 0.72);
    c.fillStyle = tread; for (let i = 0; i < 4; i++) c.fillRect(-S / 2 + i * 16 + 2, -S * 0.3, 10, S * 0.6);
    c.fillStyle = '#c9c4b8'; c.fillRect(-S / 2, -S * 0.42, S, 7); c.fillRect(-S / 2, S * 0.42 - 7, S, 7);
    c.fillStyle = accent; c.fillRect(-S / 2, -S * 0.42 + 2, S, 2.5); c.fillRect(-S / 2, S * 0.42 - 4.5, S, 2.5);
    c.restore();
  }
  return sheet;
}
const HW = S * 0.4;
function chevron(c, x, col) {
  c.strokeStyle = col; c.lineWidth = 4; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(x - 6, -11); c.lineTo(x + 5, 0); c.lineTo(x - 6, 11); c.stroke();
}
function straight(c, ph, body, rail, tread, accent) {
  c.fillStyle = body; c.fillRect(-S / 2, -HW, S, HW * 2);
  c.fillStyle = tread;
  for (let i = -1; i < 5; i++) c.fillRect(-S / 2 + (i + (ph * 2) % 1) * 16 + (0), -HW + 5, 9, HW * 2 - 10);
  c.globalAlpha = 0.55;
  for (let i = -1; i < 3; i++) chevron(c, -S / 2 + (i + ph) * 32 + 16, accent);
  c.globalAlpha = 1;
  rails(c, rail);
}
function rails(c, rail) {
  for (const s of [-1, 1]) {
    c.fillStyle = '#14151f'; c.fillRect(-S / 2, s * HW - 4, S, 8);
    c.fillStyle = rail; c.fillRect(-S / 2, s * HW - 2.5, S, 5);
    c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(-S / 2, s * HW - 2.5, S, 1.5);
  }
}
function curve(c, ph, f, d, body, rail, tread, accent) {
  const ox = (-DX[f] + DX[d]) * S * 0.5, oy = (-DY[f] + DY[d]) * S * 0.5;
  const a0 = Math.atan2(-DY[d], -DX[d]);
  let da = Math.atan2(DY[f], DX[f]) - a0;
  if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2;
  const R0 = S / 2, arc = (r, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(ox, oy, r, a0 - Math.sign(da) * 0.02, a0 + da + Math.sign(da) * 0.02, da < 0); c.stroke(); };
  c.lineCap = 'butt';
  arc(R0, HW * 2, body);
  for (let i = -1; i < 5; i++) {
    const t = (i + ((ph * 2) % 1)) / 4, a = a0 + da * t;
    c.strokeStyle = tread; c.lineWidth = HW * 2 - 10; c.beginPath(); c.arc(ox, oy, R0, a, a + da * 0.13, da < 0); c.stroke();
  }
  c.globalAlpha = 0.55;
  for (let i = -1; i < 3; i++) {
    const t = (i + ph + 0.5) / 2, a = a0 + da * t;
    c.save(); c.translate(ox + Math.cos(a) * R0, oy + Math.sin(a) * R0); c.rotate(a + (Math.sign(da) * Math.PI) / 2); chevron(c, 0, accent); c.restore();
  }
  c.globalAlpha = 1;
  for (const s of [-1, 1]) { arc(R0 + s * HW, 8, '#14151f'); arc(R0 + s * HW, 5, rail); }
}

export function drawBelt(c, sheet, l, x, y, fr) {
  const row = l.curve ? 4 + l.d * 2 + (l.from === (l.d + 1) % 4 ? 0 : 1) : l.d;
  c.drawImage(sheet, fr * S, row * S, S, S, x - 0.005, y - 0.005, 1.01, 1.01);
}
export function drawBeltShadow(c, sheet, d, x, y) { c.drawImage(sheet, d * S, 12 * S, S, S, x + 0.06, y + 0.08, 1, 1); }
export function drawBridge(c, sheet, d, x, y) { c.drawImage(sheet, (4 + (d % 2)) * S, 12 * S, S, S, x, y - 0.12, 1, 1); }
