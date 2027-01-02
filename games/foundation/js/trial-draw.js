// Draws the playfield of each set piece over the scene. Shapes only: every word
// stays in the panel at the edge.
import { rng } from '../core/galaxy.js';
import { T } from '../core/tuning.js';
import { CLAUSES, SYSTEMS, LOCK, GLINT } from '../core/trials.js';

const GOLD = '#e6c27e', CYAN = '#6fdcff', RED = '#ff6b6b', GREEN = '#7fe0b0', VIOLET = '#b9a8ff';
const rgba = (h, a) => `rgba(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)},${Math.max(0, Math.min(1, a))})`;
const TAU = Math.PI * 2;

function glow(c, x, y, r, col, a = 1) {
  if (r <= 0 || a <= 0) return;
  const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(col, a)); g.addColorStop(0.35, rgba(col, a * 0.35)); g.addColorStop(1, rgba(col, 0));
  c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
}
const ring = (c, x, y, r, col, w = 2, a0 = 0, a1 = TAU) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(x, y, Math.max(0, r), a0, a1); c.stroke(); };
const dot = (c, x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); c.fill(); };
const line = (c, x0, y0, x1, y1, col, w = 1) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };
function diamond(c, x, y, r, col, fill) { c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); if (fill) { c.fillStyle = col; c.fill(); } else { c.strokeStyle = col; c.lineWidth = 2; c.stroke(); } }
function dart(c, x, y, a, r, col) {
  c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(r, 0); c.lineTo(-r * 0.8, -r * 0.75); c.lineTo(-r * 0.35, 0); c.lineTo(-r * 0.8, r * 0.75); c.closePath();
  c.fillStyle = col; c.fill(); c.strokeStyle = 'rgba(0,0,0,.7)'; c.lineWidth = 1.5; c.stroke(); c.restore();
}

// ---------------------------------------------------------------- the current of history
export function plan(c, t, F, V) {
  const X = u => F.x + u * F.w, Y = v => F.y + v * F.h, s = V.s;
  if (!V.threads) { const R = rng(4); V.threads = Array.from({ length: V.lite ? 18 : 40 }, () => ({ o: R() * 2 - 1, f: 4 + R() * 8, p: R() * 6, w: 0.5 + R() })); }
  // graticule
  for (let i = 0; i <= 10; i++) line(c, X(i / 10), F.y, X(i / 10), F.y + F.h, rgba(GOLD, 0.07));
  for (let i = 0; i <= 6; i++) line(c, F.x, Y(i / 6), F.x + F.w, Y(i / 6), rgba(GOLD, 0.07));
  c.globalCompositeOperation = 'lighter';
  // the long dark: futures left to themselves
  const spread = 0.42 * (1 - t.progress * 0.75);
  for (const th of V.threads) {
    c.strokeStyle = rgba(RED, 0.1 + 0.08 * th.w); c.lineWidth = 1; c.beginPath();
    for (let i = 0; i <= 24; i++) { const u = t.x + (1 - t.x) * i / 24, k = (u - t.x) / Math.max(0.05, 1 - t.x); const v = t.y + th.o * spread * Math.sqrt(k) * (1 - t.x * 0.6) + Math.sin(u * th.f + th.p + V.time * 0.6) * 0.012 * k; i ? c.lineTo(X(u), Y(v)) : c.moveTo(X(u), Y(v)); }
    c.stroke();
  }
  // the narrow way ahead
  const path = [[t.x, t.y], ...t.gates.slice(t.g).map(g => [g.x, g.y]), [1, t.gates.at(-1).y]];
  for (let k = 0; k < 7; k++) {
    c.strokeStyle = rgba(CYAN, 0.16); c.lineWidth = 1.2; c.beginPath(); c.moveTo(X(path[0][0]), Y(path[0][1]));
    for (let i = 1; i < path.length; i++) { const [a, b] = [path[i - 1], path[i]], m = (a[0] + b[0]) / 2, o = (k - 3) * 0.006; c.bezierCurveTo(X(m), Y(a[1] + o * 2), X(m), Y(b[1] + o), X(b[0]), Y(b[1] + o)); }
    c.stroke();
  }
  // what has been travelled
  const tr = [...t.trail, [t.x, t.y]];
  for (const [w, a] of [[10, 0.08], [5, 0.2], [2.2, 1]]) { c.strokeStyle = rgba(CYAN, a); c.lineWidth = w * s; c.lineJoin = 'round'; c.beginPath(); tr.forEach(([u, v], i) => i ? c.lineTo(X(u), Y(v)) : c.moveTo(X(u), Y(v))); c.stroke(); }
  c.globalCompositeOperation = 'source-over';
  t.gates.forEach((g, i) => {
    const x = X(g.x), h = t.half(g), y0 = Y(g.y - h), y1 = Y(g.y + h), now = i === t.g, col = g.open ? GREEN : now ? GOLD : '#8a7a60', a = g.open ? 0.5 : now ? 1 : 0.45;
    if (!g.open) { line(c, x, F.y, x, y0, rgba(col, a * 0.35), 2); line(c, x, y1, x, F.y + F.h, rgba(col, a * 0.35), 2); }
    const b = 9 * s;
    for (const [y, d] of [[y0, -1], [y1, 1]]) { c.strokeStyle = rgba(col, a); c.lineWidth = now ? 3 : 2; c.beginPath(); c.moveTo(x - b, y + d * b); c.lineTo(x - b, y); c.lineTo(x + b, y); c.lineTo(x + b, y + d * b); c.stroke(); }
    if (now) { glow(c, x, (y0 + y1) / 2, (y1 - y0) * 0.7, GOLD, 0.18 + 0.08 * Math.sin(V.time * 4)); diamond(c, x, (y0 + y1) / 2, 5 * s, rgba(GOLD, 0.8)); }
  });
  const end = t.gates.at(-1).y; glow(c, X(1), Y(end), 40 * s, GOLD, 0.3 + t.progress * 0.6); ring(c, X(1), Y(end), 12 * s, rgba(GOLD, 0.9), 2);
  const hx = X(t.x), hy = Y(t.y), col = t.back > 0 ? RED : '#ffffff';
  glow(c, hx, hy, 34 * s, t.back > 0 ? RED : CYAN, 0.7); dot(c, hx, hy, 5 * s, col);
  if (t.live && !t.won) line(c, hx, hy, hx + 26 * s, Y(t.to), rgba(CYAN, 0.5), 1.5);
}

// ---------------------------------------------------------------- the treaty, boiled down
export function logic(c, t, F, V) {
  const s = V.s, w = Math.min(F.w * 0.9, F.h * 1.1), h = Math.min(F.h * 0.92, w * 1.25), x0 = F.x + (F.w - w) / 2, y0 = F.y + (F.h - h) / 2;
  if (!V.rows) { const R = rng(12); V.rows = CLAUSES.map(() => Array.from({ length: 3 }, (_, j) => { const out = []; let u = 0; const end = j === 2 ? 0.4 + R() * 0.4 : 1; while (u < end) { const l = Math.min(end - u, 0.04 + R() * 0.12); out.push([u, l, R()]); u += l + 0.025; } return out; })); V.fade = CLAUSES.map(() => 0); }
  const g = c.createLinearGradient(x0, y0, x0 + w, y0 + h); g.addColorStop(0, 'rgba(40,32,20,.72)'); g.addColorStop(1, 'rgba(14,12,12,.72)');
  c.fillStyle = g; c.fillRect(x0, y0, w, h); c.strokeStyle = rgba(GOLD, 0.5); c.lineWidth = 1.5; c.strokeRect(x0, y0, w, h); c.strokeStyle = rgba(GOLD, 0.2); c.strokeRect(x0 + 6, y0 + 6, w - 12, h - 12);
  const pad = w * 0.1, rh = (h - pad * 2.2) / CLAUSES.length, kept = t.cut.map((k, i) => i).filter(i => t.cut[i] === 2);
  V.close = (V.close || 0) + ((t.won ? 1 : 0) - (V.close || 0)) * (1 - Math.exp(-3 * V.dt));
  // a scanning beam
  if (!t.won) { const sy = y0 + ((V.time * 0.25) % 1) * h, sg = c.createLinearGradient(0, sy - 30, 0, sy); sg.addColorStop(0, rgba(CYAN, 0)); sg.addColorStop(1, rgba(CYAN, 0.18)); c.fillStyle = sg; c.fillRect(x0, sy - 30, w, 30); line(c, x0, sy, x0 + w, sy, rgba(CYAN, 0.5)); }
  CLAUSES.forEach((_, i) => {
    const k = t.cut[i]; V.fade[i] += ((k === 1 ? 1 : 0) - V.fade[i]) * (1 - Math.exp(-4 * V.dt));
    const f = V.fade[i]; if (f > 0.98) return;
    let y = y0 + pad * 0.8 + i * rh; if (k === 2) y += (y0 + h * 0.3 + kept.indexOf(i) * rh * 1.5 - y) * V.close;
    const col = k === 2 ? GREEN : i === V.hover || i === t.mark ? '#ffffff' : GOLD;
    if (i === V.hover || i === t.mark) { c.fillStyle = rgba(CYAN, 0.12); c.fillRect(x0 + pad * 0.5, y - 4, w - pad, rh); }
    diamond(c, x0 + pad * 0.75, y + rh * 0.3, 4 * s, rgba(col, 1 - f), k === 2);
    V.rows[i].forEach((row, j) => row.forEach(([u, l, r]) => {
      const bx = x0 + pad * 1.1 + u * (w - pad * 2.1), by = y + j * rh * 0.24 + rh * 0.1, bw = l * (w - pad * 2.1), bh = Math.max(2, rh * 0.1);
      if (k === 2) { // reduced to symbols
        const n = Math.max(1, Math.round(bw / (bh * 3))); for (let q = 0; q < n; q++) { const cx = bx + (q + 0.5) * bw / n; (q + j) % 2 ? ring(c, cx, by, bh, rgba(col, 0.9), 1.5) : diamond(c, cx, by, bh * 1.2, rgba(col, 0.9), true); }
      } else { c.fillStyle = rgba(f > 0.01 ? RED : col, (0.55 + r * 0.3) * (1 - f)); c.fillRect(bx + (r - 0.5) * f * 80, by - f * (20 + r * 60), bw * (1 - f * 0.7), bh); }
    }));
  });
  const sx = x0 + w - pad * 1.1, sy = y0 + h - pad * 0.9; ring(c, sx, sy, pad * 0.5, rgba(GOLD, 0.7), 2); ring(c, sx, sy, pad * 0.36, rgba(GOLD, 0.4), 1);
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; line(c, sx + Math.cos(a) * pad * 0.12, sy + Math.sin(a) * pad * 0.12, sx + Math.cos(a) * pad * 0.3, sy + Math.sin(a) * pad * 0.3, rgba(GOLD, 0.7), 1.5); }
}

// ---------------------------------------------------------------- four fleets around Terminus
export function balance(c, t, F, V) {
  const s = V.s, H = V.at(t.home);
  V.shown ||= t.k.map(k => k.r);
  glow(c, H.x, H.y, 46 * s, CYAN, 0.5); ring(c, H.x, H.y, 16 * s, rgba(CYAN, 0.9), 2);
  ring(c, H.x, H.y, 22 * s, rgba(GREEN, 0.9), 3, -Math.PI / 2, -Math.PI / 2 + TAU * t.progress);
  t.k.forEach((k, i) => {
    const P = V.at(k.id), col = V.color(k.id); V.shown[i] += (k.r - V.shown[i]) * (1 - Math.exp(-6 * V.dt));
    const r = V.shown[i], dx = H.x - P.x, dy = H.y - P.y, L = Math.hypot(dx, dy) || 1, a = Math.atan2(dy, dx), u = 0.12 + r * 0.8;
    const fx = P.x + dx * u, fy = P.y + dy * u;
    c.setLineDash([4, 6]); line(c, P.x, P.y, H.x, H.y, rgba(col, 0.35), 1.5); c.setLineDash([]);
    line(c, P.x, P.y, fx, fy, rgba(k.push ? RED : col, k.push ? 0.9 : 0.5), k.push ? 3.5 : 2);
    const ready = !k.push && k.cool <= 0 && !t.won && t.threats.length > 0;
    glow(c, P.x, P.y, 34 * s, col, ready ? 0.45 : 0.2);
    ring(c, P.x, P.y, 18 * s, rgba(k.push ? RED : col, ready || k.push ? 1 : 0.4), ready ? 3 : 2);
    if (k.cool > 0) ring(c, P.x, P.y, 18 * s, rgba('#ffffff', 0.8), 3, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - k.cool / T.balanceCoolSec));
    if (ready && (t.assist || t.checks === 0) && i === t.best()) ring(c, P.x, P.y, (24 + 4 * Math.sin(V.time * 5)) * s, rgba(GOLD, 0.9), 2);
    if (k.push) { const p = (V.time * 1.5) % 1; ring(c, fx, fy, (10 + p * 18) * s, rgba(RED, 1 - p), 2); }
    glow(c, fx, fy, 20 * s, k.push ? RED : col, 0.6);
    for (const o of [-1, 0, 1]) { const ox = -dy / L * o * 9 * s - dx / L * Math.abs(o) * 7 * s, oy = dx / L * o * 9 * s - dy / L * Math.abs(o) * 7 * s; dart(c, fx + ox, fy + oy, a, 7 * s, k.push ? RED : col); }
    V.spots[i] = [P.x, P.y, fx, fy];
  });
  for (const b of V.beams || []) { const A = V.spots[b.i], B = V.spots[b.on]; if (A && B) { line(c, A[2], A[3], B[2], B[3], rgba(GOLD, b.a), 3 * s); glow(c, B[2], B[3], 30 * s, GOLD, b.a); } }
}

// ---------------------------------------------------------------- the relay locking on
export function curse(c, t, F, V) {
  const s = V.s, pts = SYSTEMS.map((_, i) => V.hull(i));
  for (let i = 1; i < pts.length; i++) { c.setLineDash([3, 6]); line(c, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], rgba(i <= t.i ? GOLD : '#ffffff', i <= t.i ? 0.6 : 0.2), 1.5); c.setLineDash([]); }
  pts.forEach(([x, y], i) => {
    if (i < t.i || i > t.i || t.rest > 0) dot(c, x, y, 11 * s, 'rgba(4,5,10,.6)');
    if (i < t.i) { diamond(c, x, y, 7 * s, rgba(GOLD, 0.8)); line(c, x - 5 * s, y - 5 * s, x + 5 * s, y + 5 * s, rgba(GOLD, 0.9), 2); line(c, x + 5 * s, y - 5 * s, x - 5 * s, y + 5 * s, rgba(GOLD, 0.9), 2); }
    else if (i > t.i || t.rest > 0) diamond(c, x, y, 5 * s, rgba('#ffffff', 0.6));
  });
  if (t.won || t.rest > 0) return;
  const [x, y] = pts[t.i], R0 = 20 * s, span = 90 * s, r = R0 + (LOCK - t.p) / LOCK * span, on = t.inside;
  const win = t.window() / t.sweep / LOCK * span;
  const bg = c.createRadialGradient(x, y, 0, x, y, R0 + span); bg.addColorStop(0, 'rgba(4,5,10,.75)'); bg.addColorStop(0.5, 'rgba(4,5,10,.45)'); bg.addColorStop(1, 'rgba(4,5,10,0)');
  c.fillStyle = bg; c.fillRect(x - R0 - span, y - R0 - span, (R0 + span) * 2, (R0 + span) * 2);
  c.strokeStyle = rgba(on ? GREEN : GOLD, on ? 0.4 : 0.18); c.lineWidth = win * 2; c.beginPath(); c.arc(x, y, R0, 0, TAU); c.stroke();
  ring(c, x, y, R0, on ? GREEN : GOLD, 2.5);
  for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + Math.PI / 4; line(c, x + Math.cos(a) * (R0 + 4), y + Math.sin(a) * (R0 + 4), x + Math.cos(a) * (R0 + 12 * s), y + Math.sin(a) * (R0 + 12 * s), on ? GREEN : GOLD, 2); }
  glow(c, x, y, R0 * 1.6, on ? GREEN : CYAN, on ? 0.6 : 0.3);
  if (r > 2) { const a = Math.min(1, t.p * 6) * (t.p > LOCK ? Math.max(0, 1 - (t.p - LOCK) * 6) : 1); ring(c, x, y, r, `rgba(0,0,0,${0.6 * a})`, 6); ring(c, x, y, r, rgba(on ? GREEN : '#ffffff', a), on ? 4 : 2.5); ring(c, x, y, r + 5, rgba(CYAN, a * 0.3), 5); }
  dot(c, x, y, 4 * s, '#ffffff');
}

// ---------------------------------------------------------------- the transmuter's gauge
export function gold(c, t, F, V) {
  const s = V.s, h = Math.min(F.h * 0.8, 460), w = 22 * Math.max(0.8, s), x = F.x + F.w - w - 22, y0 = F.y + (F.h - h) / 2, Y = v => y0 + h * (1 - v);
  if (t.won) return;
  c.fillStyle = 'rgba(6,8,14,.72)'; c.fillRect(x - 8, y0 - 8, w + 16, h + 16); c.strokeStyle = rgba(GOLD, 0.5); c.lineWidth = 1; c.strokeRect(x - 8, y0 - 8, w + 16, h + 16);
  const hi = Math.min(1, t.mid + t.band), lo = Math.max(0, t.mid - t.band);
  c.fillStyle = rgba(RED, 0.18 + t.burn * 0.5); c.fillRect(x, y0, w, Y(hi) - y0);
  c.save(); c.beginPath(); c.rect(x, y0, w, Y(hi) - y0); c.clip(); for (let k = -w; k < h; k += 8) line(c, x, y0 + k, x + w, y0 + k + w, rgba(RED, 0.35)); c.restore();
  c.fillStyle = rgba(GREEN, t.inside ? 0.55 : 0.3); c.fillRect(x, Y(hi), w, Y(lo) - Y(hi));
  c.strokeStyle = GREEN; c.lineWidth = 2; c.strokeRect(x - 3, Y(hi), w + 6, Y(lo) - Y(hi));
  const g = c.createLinearGradient(0, Y(0), 0, Y(1)); g.addColorStop(0, '#4a7dff'); g.addColorStop(0.6, '#ffd27a'); g.addColorStop(1, RED);
  c.fillStyle = g; c.globalAlpha = t.stall > 0 ? 0.4 : 0.95; c.fillRect(x + w * 0.3, Y(t.v), w * 0.4, Y(0) - Y(t.v)); c.globalAlpha = 1;
  const ny = Y(t.v), col = t.inside ? GREEN : t.v > hi ? RED : '#ffffff';
  glow(c, x + w / 2, ny, 26 * s, col, 0.6); line(c, x - 6, ny, x + w + 6, ny, '#ffffff', 3);
  c.fillStyle = col; c.beginPath(); c.moveTo(x - 8, ny); c.lineTo(x - 20, ny - 8); c.lineTo(x - 20, ny + 8); c.fill();
  // transmutation so far
  const px = x + w + 14; c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(px, y0, 5, h); c.fillStyle = '#ffc94d'; c.fillRect(px, Y(t.fill), 5, h * t.fill);
}

// ---------------------------------------------------------------- the recording and its lens
export function record(c, t, F, V) {
  const s = V.s, b = 26 * s, m = 8;
  V.zoom = (V.zoom || 0) + ((t.won ? 1 : 0) - (V.zoom || 0)) * (1 - Math.exp(-3 * V.dt));
  c.globalAlpha = 1 - V.zoom;
  // scan lines and the frame of the record
  if (!V.lite) { c.fillStyle = 'rgba(160,150,255,.035)'; for (let y = F.y + (V.time * 12) % 4; y < F.y + F.h; y += 4) c.fillRect(F.x, y, F.w, 1); }
  c.strokeStyle = rgba(VIOLET, 0.8); c.lineWidth = 2;
  for (const [x, y, dx, dy] of [[F.x + m, F.y + m, 1, 1], [F.x + F.w - m, F.y + m, -1, 1], [F.x + m, F.y + F.h - m, 1, -1], [F.x + F.w - m, F.y + F.h - m, -1, -1]]) { c.beginPath(); c.moveTo(x, y + dy * b); c.lineTo(x, y); c.lineTo(x + dx * b, y); c.stroke(); }
  if (V.flat) flatRecord(c, t, F, V);
  if (t.phase === 0) {
    const T = V.track(F), X = u => T.x + u * T.w;
    c.fillStyle = 'rgba(6,6,16,.7)'; c.fillRect(T.x - 14, T.y - 22, T.w + 28, 44);
    for (let i = 0; i <= 40; i++) line(c, X(i / 40), T.y - (i % 5 ? 4 : 9), X(i / 40), T.y + (i % 5 ? 4 : 9), rgba(VIOLET, i % 5 ? 0.35 : 0.7));
    line(c, T.x, T.y, X(t.pos), T.y, VIOLET, 3);
    if (t.shown || t.assist) { c.fillStyle = rgba(GOLD, 0.5); c.fillRect(X(GLINT - t.window), T.y - 12, t.window * 2 * T.w, 24); }
    if (t.glint > 0) { glow(c, X(t.pos), T.y, 60, CYAN, t.glint); ring(c, X(t.pos), T.y, 10 + 16 * t.glint, rgba(CYAN, t.glint), 2.5); }
    line(c, X(t.pos), T.y - 18, X(t.pos), T.y + 18, '#ffffff', 3); diamond(c, X(t.pos), T.y - 18, 6, '#ffffff', true);
  } else {
    const X = u => F.x + u * F.w, Y = v => F.y + v * F.h, r = t.reach * F.h * 0.75;
    for (const q of t.clues) {
      if (t.seen.has(q.id)) { line(c, X(q.x) - 7, Y(q.y) - 7, X(q.x) + 7, Y(q.y) + 7, rgba(RED, 0.8), 2); line(c, X(q.x) + 7, Y(q.y) - 7, X(q.x) - 7, Y(q.y) + 7, rgba(RED, 0.8), 2); }
      else if ((t.shown || t.assist) && q.id === 'hand') ring(c, X(q.x), Y(q.y), r * (0.8 + 0.1 * Math.sin(V.time * 5)), GOLD, 2.5);
    }
    const x = X(t.lx), y = Y(t.ly), near = t.near(), col = near ? GOLD : '#ffffff';
    c.fillStyle = 'rgba(4,4,12,.35)'; c.beginPath(); c.rect(F.x, F.y, F.w, F.h); c.arc(x, y, r, 0, TAU, true); c.fill();
    ring(c, x, y, r, col, 2.5);
    for (let k = 0; k < 4; k++) { const a = k * TAU / 4; line(c, x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8, x + Math.cos(a) * (r + 8), y + Math.sin(a) * (r + 8), col, 2); }
  }
  c.globalAlpha = 1;
}
// Stand-in figures should the models fail to load.
function flatRecord(c, t, F, V) {
  const X = u => F.x + u * F.w, Y = v => F.y + v * F.h, k = Math.min(1, t.pos / GLINT);
  const fig = (u, v, col) => { dot(c, X(u), Y(v), F.h * 0.05, col); c.fillStyle = col; c.beginPath(); c.moveTo(X(u) - F.h * 0.06, Y(v + 0.07)); c.lineTo(X(u) + F.h * 0.06, Y(v + 0.07)); c.lineTo(X(u) + F.h * 0.1, Y(0.9)); c.lineTo(X(u) - F.h * 0.1, Y(0.9)); c.fill(); };
  fig(0.3, 0.4, 'rgba(150,140,200,.7)'); fig(0.75 - 0.165 * k, 0.36, 'rgba(220,70,70,.8)'); fig(0.9 - 0.06 * k, 0.42, 'rgba(110,130,200,.7)');
  dot(c, X(0.2), Y(0.16), 8, GOLD); const hx = 0.75 - 0.165 * k + 0.075 * k, hy = 0.6 - 0.33 * k;
  line(c, X(0.75 - 0.165 * k), Y(0.45), X(hx), Y(hy), 'rgba(220,70,70,.8)', 8); line(c, X(0.3), Y(0.5), X(0.4), Y(0.5), '#ccc', 5); dot(c, X(0.84), Y(0.52), 5, GOLD);
  glow(c, X(hx), Y(hy), 30 * V.s, CYAN, t.glint);
}

// ---------------------------------------------------------------- the blockade of Korell
export function embargo(c, t, F, V) {
  const s = V.s, K = V.at(t.foe), H = V.at(t.home), R0 = 34 * s;
  glow(c, K.x, K.y, R0 * 2, '#ff9a6a', 0.15 + 0.5 * t.korell);
  c.setLineDash([8, 6]); c.lineDashOffset = -V.time * 8; ring(c, K.x, K.y, R0, rgba(RED, 0.9), 2.5); c.setLineDash([]); c.lineDashOffset = 0;
  ring(c, K.x, K.y, R0 + 7, rgba('#ffb070', 0.9), 4, -Math.PI / 2, -Math.PI / 2 + TAU * t.korell);
  for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i / 3 * TAU; line(c, K.x + Math.cos(a) * (R0 + 3), K.y + Math.sin(a) * (R0 + 3), K.x + Math.cos(a) * (R0 + 13), K.y + Math.sin(a) * (R0 + 13), '#ffffff', 2); }
  glow(c, H.x, H.y, 40 * s, CYAN, 0.2 + 0.4 * t.resolve); ring(c, H.x, H.y, 18 * s, rgba(t.resolve < 0.3 ? RED : CYAN, 0.95), 3, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0, t.resolve));
  if (t.demand > 0) { c.setLineDash([10, 8]); c.lineDashOffset = -V.time * 40; line(c, H.x, H.y, K.x, K.y, rgba(RED, 0.5 + 0.3 * Math.sin(V.time * 6)), 3); c.setLineDash([]); c.lineDashOffset = 0; }
  for (const i of t.from) { const P = V.at(i); c.setLineDash([2, 7]); line(c, P.x, P.y, K.x, K.y, rgba(GOLD, 0.25), 1.5); c.setLineDash([]); dot(c, P.x, P.y, 4, rgba(GOLD, 0.8)); }
  V.spots = {};
  for (const sh of t.ships) {
    const P = V.at(sh.from), dx = K.x - P.x, dy = K.y - P.y, L = Math.hypot(dx, dy) || 1, end = 1 - R0 / L, u = 0.08 + sh.u * (end - 0.08);
    const x = P.x + dx * u, y = P.y + dy * u, a = Math.atan2(dy, dx) + (sh.back ? Math.PI : 0), col = sh.back ? GREEN : sh.u > 0.7 ? RED : GOLD;
    line(c, x - Math.cos(a) * 30 * s, y - Math.sin(a) * 30 * s, x, y, rgba(col, 0.5), 2);
    glow(c, x, y, 22 * s, col, 0.6); if (!sh.back) ring(c, x, y, 15 * s, rgba(col, 0.7), 1.5);
    dart(c, x, y, a, 9 * s, col);
    if (!sh.back) V.spots[sh.n] = [x, y];
  }
}

export const DRAW = { plan, logic, balance, curse, gold, record, embargo };

// Bursts and rings left by hits and slips.
export function sparks(c, list, dt) {
  c.globalCompositeOperation = 'lighter';
  for (const p of list) {
    p.t += dt / p.life; if (p.t >= 1) continue;
    if (p.ring) { ring(c, p.x, p.y, p.r * (1 - (1 - p.t) ** 3), rgba(p.c, 1 - p.t), 3 * (1 - p.t) + 0.5); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.exp(-3 * dt); p.vy *= Math.exp(-3 * dt);
    dot(c, p.x, p.y, p.r * (1 - p.t), rgba(p.c, 1 - p.t));
  }
  c.globalCompositeOperation = 'source-over';
  return list.filter(p => p.t < 1);
}
export const PALETTE = { GOLD, CYAN, RED, GREEN, VIOLET };
