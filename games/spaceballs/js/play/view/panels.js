// Instrument panels for balancing, winding tape, checklists and mashing.
import { clamp } from '../../core/util.js';
import { C, TAU, circle, rrect, shape, text } from './hud.js';

const chev = (c, x, y, dir, r, col, lw = 3.5) => { c.beginPath(); c.moveTo(x - dir * r * 0.5, y - r); c.lineTo(x + dir * r * 0.5, y); c.lineTo(x - dir * r * 0.5, y + r); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = c.lineJoin = 'round'; c.stroke(); };

export const MORE = {
  balance(c, w, h, P) {
    const s = P.s, cx = w / 2, v = clamp(s.v, -1, 1), m = Math.abs(v), col = m > 0.7 ? C.red : m > 0.4 ? C.gold : C.green;
    text(c, P.label || '', 8, 9, 12, C.white, 'left');
    // brace charge
    if (s.canSteady) { const k = s.steady > 0 ? 1 : clamp(1 - s.steadyCd / 5, 0, 1); c.fillStyle = C.dim; rrect(c, w - 58, 5, 50, 8, 4); c.fill(); c.fillStyle = k >= 1 ? C.blue : 'rgba(108,200,255,.5)'; rrect(c, w - 58, 5, Math.max(4, 50 * k), 8, 4); c.fill(); }
    // the gauge
    const y = h - 14, x0 = 16, x1 = w - 16, X = u => cx + u * (x1 - x0) / 2;
    const g = c.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, '#ff4a3a'); g.addColorStop(0.15, '#ffb040'); g.addColorStop(0.3, '#6dff7a'); g.addColorStop(0.7, '#6dff7a'); g.addColorStop(0.85, '#ffb040'); g.addColorStop(1, '#ff4a3a');
    c.globalAlpha = 0.75; c.fillStyle = g; rrect(c, x0, y - 5, x1 - x0, 10, 5); c.fill(); c.globalAlpha = 1;
    for (const d of [-1, 1]) { shape(c, 'cross', X(d * 0.92), y, 3.5); c.strokeStyle = '#300'; c.lineWidth = 2; c.stroke(); }
    c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(cx - 1, y - 5, 2, 10);
    // the tilting load
    const py = y - 10, jit = m > 0.7 ? Math.sin(s.t * 50) * 0.03 : 0;
    c.save(); c.translate(cx, py); c.rotate(v * 0.75 + jit); c.lineJoin = 'round'; c.lineWidth = 2; c.strokeStyle = '#120c10';
    const icon = s.L.icon;
    const box = (x, yy, bw, bh, f) => { rrect(c, x, yy, bw, bh, 3); c.fillStyle = f; c.fill(); c.stroke(); };
    if (icon === 'stack') { box(-17, -13, 34, 13, '#b88a5a'); box(-14 + v * 2, -24, 28, 11, '#a04a5a'); box(-11 + v * 4, -34, 22, 10, '#d8c8a8'); box(-8 + v * 7, -44, 16, 10, '#e8a8b8'); }
    else if (icon === 'tray') { box(-22, -22, 44, 5, '#d0d8e0'); c.fillStyle = '#e0b090'; c.fillRect(-3, -18, 6, 18); for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(i * 13 - 5, -40); c.lineTo(i * 13 + 5, -40); c.lineTo(i * 13, -30); c.closePath(); c.fillStyle = '#f0c860'; c.fill(); c.stroke(); c.fillStyle = '#fff'; c.fillRect(i * 13 - 1, -30, 2, 8); } }
    else if (icon === 'cup') { c.fillStyle = '#e0b090'; c.fillRect(-3, -16, 6, 16); c.strokeStyle = '#f0e8e0'; c.lineWidth = 4; circle(c, 13, -27, 7); c.stroke(); c.strokeStyle = '#120c10'; c.lineWidth = 2; box(-13, -40, 26, 26, '#f0e8e0'); box(-13, -42, 26, 6, '#6a3a1a'); }
    else if (icon === 'grip') { c.strokeStyle = '#aab'; c.lineWidth = 5; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -34); c.stroke(); circle(c, 0, -38, 9); c.fillStyle = col; c.fill(); c.strokeStyle = '#120c10'; c.lineWidth = 2; c.stroke(); }
    else { c.strokeStyle = '#120c10'; c.lineWidth = 11; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, -4); c.lineTo(0, -26); c.moveTo(-14, -24); c.lineTo(14, -24); c.stroke(); c.strokeStyle = col; c.lineWidth = 7; c.stroke(); circle(c, 0, -37, 8); c.fillStyle = col; c.fill(); c.strokeStyle = '#120c10'; c.lineWidth = 2; c.stroke(); }
    c.restore();
    if (s.steady > 0) { circle(c, cx, py - 22, 30); c.strokeStyle = C.blue; c.lineWidth = 3; c.stroke(); }
    // incoming gust
    if (s.next && s.big) { const d = Math.sign(s.next), bx = cx - d * 95; c.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(s.t * 18)); for (let i = 0; i < 3; i++) chev(c, bx + d * (i * 12 + s.warn * 10), py - 24, d, 9, C.red); c.globalAlpha = 1; }
    // which way to push
    else if (m > 0.55) { const d = -Math.sign(v); for (let i = 0; i < 2; i++) chev(c, cx + d * (80 + i * 13 + ((s.t * 30) % 8)), py - 24, d, 10, '#fff'); }
    c.shadowColor = col; c.shadowBlur = 10; circle(c, X(v), y, 9); c.fillStyle = '#fff'; c.fill(); c.shadowBlur = 0; c.strokeStyle = col; c.lineWidth = 3; c.stroke();
  },

  scrub(c, w, h, P) {
    const s = P.s, x0 = 18, x1 = w - 18, X = v => x0 + (x1 - x0) * v, y = h - 24, sp = s.speed || 0, tape = s.style === 'tape';
    const jx = s.wob > 0.05 ? Math.sin(s.t * 70) * 5 * s.wob : 0;
    c.save(); c.translate(jx, 0);
    const col = s.wob > 0.3 ? C.red : P.on ? C.green : C.white;
    // transport state
    const gx = 26, gy = 22;
    c.fillStyle = col; c.beginPath();
    if (Math.abs(P.dir || 0) > 0.1) { const d = Math.sign(P.dir); for (const o of [-6, 6]) { c.moveTo(gx + o - d * 6, gy - 9); c.lineTo(gx + o + d * 6, gy); c.lineTo(gx + o - d * 6, gy + 9); } c.fill(); }
    else { c.fillRect(gx - 8, gy - 9, 6, 18); c.fillRect(gx + 2, gy - 9, 6, 18); }
    text(c, (P.label || s.D.label).slice(0, 22), 48, 14, 13, col, 'left');
    if (tape) { const t = Math.floor(s.v * (s.o.length || 5760)), f = n => String(n).padStart(2, '0'); c.font = '700 15px ui-monospace, monospace'; c.textAlign = 'left'; c.fillStyle = P.on ? C.green : '#9fd0ff'; c.fillText(`${Math.floor(t / 3600)}:${f(Math.floor(t / 60) % 60)}:${f(t % 60)}`, 48, 33); }
    else { c.font = '700 15px ui-monospace, monospace'; c.textAlign = 'left'; c.fillStyle = P.on ? C.green : '#9fd0ff'; c.fillText(s.style === 'scan' ? String(Math.round(s.v * 999)).padStart(3, '0') : s.style === 'safe' ? String(Math.round(s.v * 99)).padStart(2, '0') : (88 + s.v * 20).toFixed(1), 48, 33); }
    // reels, or a signal scope
    if (tape) for (const [i, rx] of [[0, w - 92], [1, w - 36]]) {
      const r = 8 + 11 * (i ? s.v : 1 - s.v); circle(c, rx, 26, r); c.fillStyle = '#3a2a24'; c.fill(); c.strokeStyle = '#6a5040'; c.lineWidth = 1.5; c.stroke();
      circle(c, rx, 26, 7); c.fillStyle = '#ddd'; c.fill(); c.strokeStyle = '#333'; c.lineWidth = 2; c.beginPath(); for (let k = 0; k < 3; k++) { const a = s.reel + k * TAU / 3; c.moveTo(rx, 26); c.lineTo(rx + Math.cos(a) * 7, 26 + Math.sin(a) * 7); } c.stroke();
    } else {
      const bx = w - 130; c.fillStyle = 'rgba(0,0,0,.35)'; rrect(c, bx, 6, 120, 40, 6); c.fill();
      c.beginPath(); for (let i = 0; i <= 56; i++) { const u = i / 56, n = (1 - (P.heat || 0)); const yy = 26 + Math.sin(u * 18 + s.t * 8) * 12 * (P.heat || 0) + (Math.random() - 0.5) * 26 * n; i ? c.lineTo(bx + 4 + i * 2, yy) : c.moveTo(bx + 4, yy); } c.strokeStyle = P.on ? C.green : '#7ad8ff'; c.lineWidth = 2; c.stroke();
    }
    // the track
    c.fillStyle = 'rgba(255,255,255,.14)'; rrect(c, x0, y - 7, x1 - x0, 14, 5); c.fill();
    c.fillStyle = `rgba(109,255,122,${0.15 + (P.heat || 0) * 0.6})`; rrect(c, x0, y - 7, Math.max(6, X(s.v) - x0), 14, 5); c.fill();
    c.fillStyle = 'rgba(255,255,255,.3)'; for (let i = 0; i <= 20; i++) c.fillRect(X(i / 20), y + 10, 1, i % 5 ? 4 : 8);
    for (const f of s.found) { circle(c, X(f), y, 4); c.fillStyle = C.green; c.fill(); }
    for (const mk of P.marks || []) {
      const tw = Math.max(5, (P.tol || 0.035) * (x1 - x0));
      c.fillStyle = P.on ? 'rgba(109,255,122,.6)' : 'rgba(255,201,60,.45)'; c.fillRect(X(mk) - tw, y - 10, tw * 2, 20);
      c.strokeStyle = P.on ? C.green : C.gold; c.lineWidth = 2; c.strokeRect(X(mk) - tw, y - 10, tw * 2, 20);
      const b = Math.sin(s.t * 8) * 2; c.beginPath(); c.moveTo(X(mk) - 7, y - 21 + b); c.lineTo(X(mk) + 7, y - 21 + b); c.lineTo(X(mk), y - 12 + b); c.fillStyle = P.on ? C.green : C.gold; c.fill();
    }
    if (Math.abs(sp) > 0.05) { c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2; c.beginPath(); for (let i = 0; i < 3; i++) { const yy = y - 5 + i * 5, l = clamp(sp * 80, 0, 30) * Math.sign(sp); c.moveTo(X(s.v), yy); c.lineTo(X(s.v) - l * (0.6 + i * 0.2), yy); } c.stroke(); }
    c.shadowColor = col; c.shadowBlur = P.on ? 12 : 4; c.fillStyle = col; rrect(c, X(s.v) - 3, y - 15, 6, 30, 3); c.fill(); c.shadowBlur = 0;
    if (s.flash !== undefined && s.t - s.flash < 0.4) { const u = (s.t - s.flash) / 0.4; c.globalAlpha = 1 - u; circle(c, X(s.v), y, 10 + u * 20); c.strokeStyle = C.green; c.lineWidth = 3; c.stroke(); c.globalAlpha = 1; }
    c.restore();
  },

  list(c, w, h, P) {
    const s = P.s, n = s.list.length, start = clamp(s.i - 3, 0, Math.max(0, n - 8));
    for (let r = 0; r < Math.min(8, n); r++) {
      const i = start + r, q = s.list[i], y = 17 + r * 22, ok = !s.left.includes(i), cur = i === s.i && !ok;
      rrect(c, 6, y - 7, 14, 14, 3); c.strokeStyle = ok ? C.green : cur ? C.gold : 'rgba(255,255,255,.4)'; c.lineWidth = 2; c.stroke();
      if (ok) { c.beginPath(); c.moveTo(9, y); c.lineTo(12, y + 4); c.lineTo(18, y - 4); c.lineWidth = 3; c.stroke(); }
      else if (cur && s.v > 0) { c.fillStyle = C.gold; c.fillRect(8, y + 5 - 10 * clamp(s.v, 0, 1), 10, 10 * clamp(s.v, 0, 1)); }
      let t = q.short || q.label || ''; if (t.length > 26) t = t.slice(0, 25) + '…';
      text(c, t, 28, y + 1, 12, ok ? 'rgba(255,255,255,.45)' : cur ? C.gold : 'rgba(255,255,255,.8)', 'left', cur ? 800 : 600);
    }
  },

  mash(c, w, h, P) {
    const s = P.s, col = s.o.color || C.gold, k = s.kick, x0 = 10, x1 = w - 10, y = 34;
    text(c, P.label, w / 2, 11, 13 + k * 2, C.white);
    const n = 16, seg = (x1 - x0) / n;
    for (let i = 0; i < n; i++) { const on = (i + 0.5) / n <= P.v, hh = 14 + (i / n) * 10 + (on ? k * 4 : 0); c.fillStyle = on ? col : C.dim; if (on && k > 0.3) { c.shadowColor = col; c.shadowBlur = 8; } rrect(c, x0 + i * seg + 1, y + 12 - hh, seg - 3, hh, 3); c.fill(); c.shadowBlur = 0; }
  },
};
