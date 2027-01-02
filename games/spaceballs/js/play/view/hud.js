// Wordless overlay drawing, and the instrument panels at the screen edge.
import { clamp } from '../../core/util.js';

export const C = { gold: '#ffc93c', green: '#6dff7a', red: '#ff4a3a', blue: '#6cc8ff', pink: '#ff7ab0', white: '#fff8ec', dim: 'rgba(255,255,255,.18)' };
export const LANES = ['#ffc93c', '#6cc8ff', '#ff7ab0'];
export const TAU = Math.PI * 2;
export const sx = (x, w) => (x * 0.5 + 0.5) * w, sy = (y, h) => (0.5 - y * 0.5) * h;
export const hex = c => '#' + (c >>> 0).toString(16).padStart(6, '0').slice(-6);
export const unit = (w, h) => clamp(Math.min(w, h) / 720, 0.7, 1.5);

export function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); }
export function arc(c, x, y, r, u, a0 = -Math.PI / 2) { c.beginPath(); c.arc(x, y, Math.max(0, r), a0, a0 + TAU * clamp(u, 0, 1)); }
export function rrect(c, x, y, w, h, r) { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); }
// Stroke with a dark underlay so marks read on any background.
export function ink(c, path, color, lw = 3) { c.lineJoin = c.lineCap = 'round'; path(); c.strokeStyle = 'rgba(0,0,0,.55)'; c.lineWidth = lw + 3; c.stroke(); path(); c.strokeStyle = color; c.lineWidth = lw; c.stroke(); }
export function shape(c, kind, x, y, r) {
  c.beginPath();
  if (kind === 0 || kind === 'circle') c.arc(x, y, r, 0, TAU);
  else if (kind === 1 || kind === 'diamond') { c.moveTo(x, y - r * 1.2); c.lineTo(x + r * 1.2, y); c.lineTo(x, y + r * 1.2); c.lineTo(x - r * 1.2, y); c.closePath(); }
  else if (kind === 2 || kind === 'tri') { c.moveTo(x, y - r * 1.2); c.lineTo(x + r * 1.15, y + r * 0.85); c.lineTo(x - r * 1.15, y + r * 0.85); c.closePath(); }
  else if (kind === 'star') for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * 0.45 : r * 1.15; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  else if (kind === 'heart') { c.moveTo(x, y + r); c.bezierCurveTo(x - r * 1.7, y - r * 0.1, x - r * 0.8, y - r * 1.5, x, y - r * 0.5); c.bezierCurveTo(x + r * 0.8, y - r * 1.5, x + r * 1.7, y - r * 0.1, x, y + r); c.closePath(); }
  else if (kind === 'cross') { const a = r * 0.8; c.moveTo(x - a, y - a); c.lineTo(x + a, y + a); c.moveTo(x + a, y - a); c.lineTo(x - a, y + a); }
  else if (kind === 'chev') { c.moveTo(x - r, y - r * 0.5); c.lineTo(x, y + r * 0.5); c.lineTo(x + r, y - r * 0.5); }
  if (kind === 'star') c.closePath();
}
export function brackets(c, x, y, r, l = r * 0.4) { c.beginPath(); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.moveTo(x + i * r, y + j * (r - l)); c.lineTo(x + i * r, y + j * r); c.lineTo(x + i * (r - l), y + j * r); } }
// A closing timing ring: the outer ring meets the inner as u reaches 1.
export function timing(c, x, y, r, u, color, kind = 0) {
  ink(c, () => shape(c, kind, x, y, r), color, 3);
  c.globalAlpha = 0.35 + 0.65 * u; ink(c, () => shape(c, kind, x, y, r * (1 + (1 - clamp(u, 0, 1)) * 2.2)), u > 0.7 ? '#fff' : color, u > 0.7 ? 4 : 2.5); c.globalAlpha = 1;
  shape(c, kind, x, y, r * clamp(u, 0, 1)); c.fillStyle = color; c.globalAlpha = 0.35; c.fill(); c.globalAlpha = 1;
}
export function vignette(c, w, h, color, a) {
  if (a <= 0.01) return; const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.55);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, color); c.globalAlpha = clamp(a, 0, 1); c.fillStyle = g; c.fillRect(0, 0, w, h); c.globalAlpha = 1;
}
export function proj(V, p, up = 0) { const q = V.project(p.x, p.y + up, p.z); return q.behind ? null : { x: q.x, y: q.y }; }
// Pixel radius of a world-space size at p.
export function pxr(V, p, r) { const cam = V.R.cam, d = Math.hypot(p.x - cam.position.x, p.y - cam.position.y, p.z - cam.position.z) || 1; return r / d / Math.tan(cam.fov * Math.PI / 360) * V.h / 2; }
export function miniBar(c, x, y, w, v, color, lag) {
  c.fillStyle = 'rgba(0,0,0,.6)'; rrect(c, x - w / 2 - 2, y - 2, w + 4, 9, 4); c.fill();
  if (lag > v) { c.fillStyle = 'rgba(255,240,220,.8)'; c.fillRect(x - w / 2, y, w * clamp(lag, 0, 1), 5); }
  c.fillStyle = color; c.fillRect(x - w / 2, y, w * clamp(v, 0, 1), 5);
}
// Recent cues of a kind, for overlay flourishes.
export const recent = (s, k, life = 0.5) => (s.fxq || []).filter(e => e.k === k && s.t - e.t < life);
export function label(b) { const h = globalThis.__SB__?.hud; try { return h?.ctl.label(b) ?? { a: 'Space', b: 'Shift', c: 'Q' }[b]; } catch { return ''; } }
export const device = () => globalThis.__SB__?.ctl?.device || 'keys';

// ------------------------------------------------------------ shared overlay: low health and refusals
export function common(c, w, h, s, g, V) {
  if (s.maxHp && s.hp !== undefined && s.hp < s.maxHp * 0.3 && !s.out) vignette(c, w, h, 'rgba(200,20,10,.7)', (0.5 + 0.3 * Math.sin(s.t * 6)) * Math.max(0.4, V.opts.flash ?? 1));
}
export const overlay = fn => (c, w, h, s, g, V) => { if (!s?.q) return; common(c, w, h, s, g, V); fn?.(c, w, h, s, g, V, unit(w, h)); };

// ------------------------------------------------------------ panels
export function text(c, t, x, y, size = 12, color = C.white, align = 'center', weight = 800) { c.font = `${weight} ${size}px Rubik, system-ui, sans-serif`; c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = color; c.fillText(t, x, y); }

export const PANELS = {
  rhythm(c, w, h, P) {
    const s = P.s, n = P.n, lw = w / n, y0 = h - 30, top = 8, span = y0 - top - 10, r = Math.min(17, lw * 0.26);
    const pulse = Number.isFinite(P.pulse) ? P.pulse : 0, ph = ((pulse % 1) + 1) % 1, beat = 1 - ph;
    for (let i = 0; i < n; i++) {
      const x = lw * (i + 0.5), col = LANES[i];
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, `rgba(255,255,255,${0.08 + s.flash[i] * 0.25})`);
      c.fillStyle = g; rrect(c, x - r - 8, 0, (r + 8) * 2, h, 10); c.fill();
      if (s.flash[i] > 0) { c.globalAlpha = s.flash[i] * 0.5; c.fillStyle = col; rrect(c, x - r - 8, y0 - 70 * s.flash[i], (r + 8) * 2, 70 * s.flash[i] + 20, 10); c.fill(); c.globalAlpha = 1; }
    }
    // beat lines
    c.fillStyle = 'rgba(255,255,255,.12)';
    for (let b = Math.ceil(pulse), e = b + 16; b < e; b++) { const t = (b - pulse) * s.beat; if (!(t <= P.lead)) break; c.fillRect(6, y0 - t / P.lead * span, w - 12, b % 4 === 0 ? 2 : 1); }
    for (let i = 0; i < n; i++) {
      const x = lw * (i + 0.5); shape(c, i, x, y0, r + beat * 3 + s.flash[i] * 4); c.strokeStyle = s.flash[i] > 0.3 ? '#fff' : LANES[i]; c.lineWidth = 3; c.stroke();
      const L = label(P.btn[i]); if (L) text(c, L.slice(0, 5), x, y0 + (i === 2 ? 4 : 0), L.length > 2 ? 9 : 13, 'rgba(255,255,255,.85)');
    }
    for (let j = P.notes.length - 1; j >= 0; j--) {
      const q = P.notes[j], x = q.rest ? w / 2 : lw * (q.lane + 0.5), y = y0 - Math.max(q.on ? 0 : -0.3, q.t) / P.lead * span, a = clamp((P.lead - q.t) / 0.25, 0, 1);
      c.globalAlpha = a;
      if (q.rest) { const hh = Math.max(14, (q.hold || 0) / P.lead * span); c.fillStyle = 'rgba(255,60,50,.35)'; rrect(c, 8, y - hh + 7, w - 16, hh, 6); c.fill(); c.strokeStyle = C.red; c.lineWidth = 2; c.stroke(); shape(c, 'cross', x, y, 9); c.lineWidth = 4; c.strokeStyle = '#fff'; c.stroke(); continue; }
      const col = LANES[q.lane];
      if (q.hold) { const y1 = Math.max(0, y0 - (q.t + q.hold) / P.lead * span); c.fillStyle = col; c.globalAlpha = a * (q.on ? 0.9 : 0.55); rrect(c, x - r * 0.45, y1, r * 0.9, Math.max(0, y - y1), 5); c.fill(); c.globalAlpha = a; }
      c.shadowColor = col; c.shadowBlur = 10; shape(c, q.lane, x, y, r * 0.85); c.fillStyle = col; c.fill(); c.shadowBlur = 0;
      c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,.9)'; c.stroke();
      if (q.label) text(c, q.label, x, y + 1, 15, '#1a1020');
    }
    c.globalAlpha = 1;
    for (const j of s.judged) {
      const u = (s.t - j.t) / 0.45; if (u > 1) continue; const x = j.rest ? w / 2 : lw * (j.lane + 0.5);
      c.globalAlpha = 1 - u;
      if (j.r === 'miss') { shape(c, 'cross', x, y0, 10 + u * 4); c.strokeStyle = C.red; c.lineWidth = 4; c.stroke(); }
      else { const col = j.r === 'perfect' ? C.gold : j.r === 'good' ? C.green : '#ccc'; circle(c, x, y0, r + u * 22); c.strokeStyle = col; c.lineWidth = 4 * (1 - u) + 1; c.stroke();
        if (j.r === 'perfect') for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, d = r + u * 30; shape(c, 'star', x + Math.cos(a) * d, y0 + Math.sin(a) * d, 4); c.fillStyle = col; c.fill(); } }
    }
    c.globalAlpha = 1;
    // count-in pips
    if (s.t < s.t0) { const left = Math.ceil((s.t0 - s.t) / s.beat); for (let i = 0; i < Math.min(4, left); i++) { circle(c, w / 2 + (i - (Math.min(4, left) - 1) / 2) * 16, h * 0.4, 5 + beat * 2); c.fillStyle = C.white; c.fill(); } }
  },

  focus(c, w, h, P) {
    const s = P.s, cx = w / 2, cy = h / 2, R = w * 0.36, X = v => cx + v * R, Y = v => cy - v * R, col = s.color;
    // progress around the rim, split by stage
    const rim = w / 2 - 6, n = s.stages;
    for (let i = 0; i < n; i++) {
      const a0 = -Math.PI / 2 + i / n * TAU + 0.05, a1 = -Math.PI / 2 + (i + 1) / n * TAU - 0.05, u = clamp(s.k * n - i, 0, 1);
      c.lineCap = 'round'; c.lineWidth = 6; c.strokeStyle = C.dim; c.beginPath(); c.arc(cx, cy, rim, a0, a1); c.stroke();
      if (u > 0) { c.strokeStyle = col; c.shadowColor = col; c.shadowBlur = 8; c.beginPath(); c.arc(cx, cy, rim, a0, a0 + (a1 - a0) * u); c.stroke(); c.shadowBlur = 0; }
    }
    c.strokeStyle = 'rgba(255,255,255,.07)'; c.lineWidth = 1; for (const k of [0.4, 0.8]) { circle(c, cx, cy, R * k); c.stroke(); } c.beginPath(); c.moveTo(cx - R, cy); c.lineTo(cx + R, cy); c.moveTo(cx, cy - R); c.lineTo(cx, cy + R); c.stroke();
    const tx = X(P.tx), ty = Y(P.ty), r = P.r * R, zc = P.on ? C.green : s.warn ? C.red : col;
    const g = c.createRadialGradient(tx, ty, 0, tx, ty, r); g.addColorStop(0, zc); g.addColorStop(1, 'rgba(0,0,0,0)'); c.globalAlpha = P.on ? 0.45 : 0.25; c.fillStyle = g; circle(c, tx, ty, r); c.fill(); c.globalAlpha = 1;
    c.strokeStyle = zc; c.lineWidth = P.on ? 3.5 : 2.5; c.setLineDash(P.on ? [] : [7, 6]); c.lineDashOffset = -s.t * 20;
    if (s.style === 'dock') brackets(c, tx, ty, r * 0.85); else circle(c, tx, ty, r); c.stroke(); c.setLineDash([]);
    circle(c, tx, ty, r * 0.45); c.lineWidth = 1.5; c.globalAlpha = s.isSweet ? 1 : 0.5; c.stroke(); c.globalAlpha = 1;
    const x = X(P.x), y = Y(P.y);
    if (!P.on && Math.hypot(x - tx, y - ty) > r) { c.strokeStyle = 'rgba(255,255,255,.35)'; c.setLineDash([3, 5]); c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(tx, ty); c.stroke(); c.setLineDash([]); }
    if (s.warn || s.surge > 0) { // which way the shove comes
      const a = Math.atan2(-s.sy, s.sx); c.save(); c.translate(x, y); c.rotate(a); c.globalAlpha = s.surge > 0 ? 1 : 0.5 + 0.5 * Math.sin(s.t * 30);
      for (let i = 0; i < 2; i++) { c.beginPath(); c.moveTo(14 + i * 9, -8); c.lineTo(22 + i * 9, 0); c.lineTo(14 + i * 9, 8); c.strokeStyle = C.red; c.lineWidth = 3.5; c.stroke(); } c.restore(); c.globalAlpha = 1;
    }
    const tr = P.trail ||= []; tr.push([x, y]); if (tr.length > 12) tr.shift();
    tr.forEach(([a, b], i) => { c.globalAlpha = i / tr.length * 0.4; circle(c, a, b, 2 + i * 0.4); c.fillStyle = col; c.fill(); }); c.globalAlpha = 1;
    c.shadowColor = col; c.shadowBlur = s.holding ? 16 : 4; c.fillStyle = '#fff';
    if (s.style === 'dock') { shape(c, 'diamond', x, y, 7); c.fill(); } else if (s.style === 'romance') { shape(c, 'heart', x, y, (s.holding ? 9 : 7) + Math.max(0, Math.sin(s.t * 7)) * 2); c.fillStyle = s.isSweet ? '#fff' : '#ffc0d8'; c.fill(); } else if (s.isSweet) { c.save(); c.translate(x, y); c.rotate(s.t * 4); shape(c, 'star', 0, 0, 10); c.fill(); c.restore(); } else { circle(c, x, y, s.holding ? 7 : 5); c.fill(); }
    c.shadowBlur = 0;
    if (!s.holding) { circle(c, x, y, 11 + Math.sin(s.t * 8) * 2); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.stroke(); }
  },

  tug(c, w, h, P) {
    const s = P.s, y = h / 2 + 4, x0 = 14, x1 = w - 14, X = v => x0 + (x1 - x0) * v, j = s.kick * 2;
    const g = c.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, '#c0302a'); g.addColorStop(0.5, '#6a5a70'); g.addColorStop(1, '#e0a020');
    c.fillStyle = g; rrect(c, x0, y - 7, x1 - x0, 14, 7); c.fill();
    c.fillStyle = 'rgba(255,220,120,.55)'; rrect(c, x0, y - 7, Math.max(8, X(P.v) - x0), 14, 7); c.fill();
    c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(X(0.5) - 1, y - 11, 2, 22);
    shape(c, 'star', x1, y, 11); c.fillStyle = C.gold; c.fill(); c.strokeStyle = '#000'; c.lineWidth = 1.5; c.stroke();
    shape(c, 'cross', x0 + 2, y, 7); c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke();
    const kx = X(P.v) + (Math.random() - 0.5) * j * 2;
    c.shadowColor = C.gold; c.shadowBlur = 12; circle(c, kx, y, 11 + j); c.fillStyle = '#fff'; c.fill(); c.shadowBlur = 0; c.strokeStyle = C.gold; c.lineWidth = 3; c.stroke();
    if (P.surge) { c.globalAlpha = P.surge < 1 ? 0.4 + 0.6 * Math.abs(Math.sin(s.t * 20)) : 1; for (let i = 0; i < 3; i++) { const ax = Math.max(x0, kx - 20 - i * 11); c.beginPath(); c.moveTo(ax + 6, y - 24); c.lineTo(ax, y - 19); c.lineTo(ax + 6, y - 14); c.strokeStyle = C.red; c.lineWidth = 3; c.stroke(); } c.globalAlpha = 1; }
    else if (P.label) text(c, P.label, w / 2, 9, 12);
  },
};
import { MORE } from './panels.js';
Object.assign(PANELS, MORE);
export const SIZES = { tug: [280, 56] };
// Give a panel its custom drawing. Panels shrink on short screens.
export function skin(P) {
  if (!P || P.draw || !PANELS[P.look]) return;
  P.draw = PANELS[P.look];
  const [w, h] = P.size || SIZES[P.look] || [280, 70];
  const vh = globalThis.innerHeight || 720, vw = globalThis.innerWidth || 1280, k = Math.min(1, (vh < 500 ? 150 : 260) / h, (vw - 60) / w, vw > vh && device() === 'touch' ? (vh - 150) / h : 1);
  if (k < 0.98) { const f = P.draw; P.size = [Math.round(w * k), Math.round(h * k)]; P.draw = (c, W, H, Q) => { c.save(); c.scale(k, k); f(c, w, h, Q); c.restore(); }; }
  else P.size = [w, h];
}
