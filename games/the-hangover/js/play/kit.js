// Shared pieces of every set piece.
import { P, FEEL } from './tuning.js';
import { clamp, sub, unit, length, along } from '../core/math.js';
export { P, FEEL };

// How generous windows are right now.
export const ease = (g, spec = {}, misses = 0) => ((g.easy || spec.easy) ? P.easyScale : 1) * (1 + (g.assist || 0) * P.assistScale) * (1 + (FEEL.mercy ? Math.min(P.mercyMax, misses * P.mercyPerMiss) : 0));
export const holding = g => g.holdToMash || g.easy;

export function begin(g, spec, text, hint) {
  const t = spec.text ?? text; if (t) g.goal(t, null, { hint: spec.lateHint });
  const h = spec.hint ?? hint; if (h) g.hint(h, 6);
  return () => { if (t && g.ui.goal === t) g.goal(''); g.ui.hint = ''; g.ui.meters = []; g.ui.timer = null; g.offer(null); };
}
export function done(g, grade = 1, extra = {}) {
  grade = clamp(grade);
  g.points(100 + 200 * grade, 'game');
  if (grade > 0.85) { g.stats.perfect++; g.emit('feat', { kind: 'piece', n: 1 }); }
  g.sound(grade > 0.85 ? 'win' : 'good');
  return { won: true, grade, ...extra };
}
export function lose(g, spec, why, extra = {}) {
  if (spec.noFail) { g.sound('fail'); return { won: false, grade: 0, why, ...extra }; }
  return g.fail(spec.fail || why);
}
export function good(g, perfect, at) {
  g.sound(perfect ? 'perfect' : 'good');
  if (perfect) { g.points(40, 'perfect'); g.emit('feat', { kind: 'perfect', n: 1 }); }
  if (at) g.effect('sparkle', { pos: at, color: perfect ? 0xffd27a : 0xffffff, scale: perfect ? 1 : 0.6 });
}
export const bad = g => g.sound('miss');
export function impact(g, pos, k = 1) {
  g.shake(0.35 * k); if (FEEL.hitStop) g.hitStop(P.hitStopSec * k);
  g.effect('hit', { pos, scale: k });
}
export const actor = (g, id) => (id == null ? null : g.find(id, true));

// Put the camera back behind the player after a set piece moved it.
export function keepCam(g) {
  const was = g.cam.mode === 'chase' ? { ...g.cam.opts } : null;
  return () => { if (was && g.me && g.cam.mode !== 'chase') g.cam.chase({ ...was, blend: 0.5 }); };
}
// How many bystanders stand between a camera and what it looks at.
export function inTheWay(g, pos, look, skip = []) {
  const dx = look[0] - pos[0], dz = look[2] - pos[2], l2 = dx * dx + dz * dz || 1; let n = 0;
  for (const a of g.actors.values()) {
    if (!a.visible || skip.includes(a) || a.ride) continue;
    const u = clamp(((a.pos[0] - pos[0]) * dx + (a.pos[2] - pos[2]) * dz) / l2);
    if (Math.hypot(pos[0] + dx * u - a.pos[0], pos[2] + dz * u - a.pos[2]) < 0.7) n++;
  }
  return n;
}
// The first of several camera positions with a clear view of `look`.
export function clearView(g, from, list, look, skip) {
  let best = null, bs = Infinity;
  list.forEach((p, i) => {
    const d = sub(p, from), l = length(d), hit = g.world.ray(from, unit(d), l), q = hit ? along(from, unit(d), Math.max(0.6, hit.t - 0.2)) : p;
    const s = i * 0.1 + (hit ? 3 * (1 - hit.t / l) + 0.5 : 0) + inTheWay(g, q, look, skip) * 2;
    if (s < bs) { bs = s; best = q; }
  });
  return best;
}
// A side-on view of two bodies.
export function duelCam(g, a, b, o = {}) {
  if (!a || !b || o.cam === false) return;
  g.cam.manual((c, dt) => {
    const mx = (a.pos[0] + b.pos[0]) / 2, mz = (a.pos[2] + b.pos[2]) / 2, my = a.pos[1];
    const dx = b.pos[0] - a.pos[0], dz = b.pos[2] - a.pos[2], d = Math.hypot(dx, dz) || 1;
    const side = o.side ?? 1, r = Math.max(o.dist || 3.6, d * 1.5) * (g.aspect < 1 ? 1.5 : 1);
    let nx = (-dz / d) * side, nz = (dx / d) * side;
    if (o.back) { nx = nx * 0.6 - (dx / d) * o.back; nz = nz * 0.6 - (dz / d) * o.back; const l = Math.hypot(nx, nz); nx /= l; nz /= l; }
    const from = [mx, my + 1.3, mz], hit = g.world.ray(from, [nx, 0, nz], r + 0.3), rr = hit ? Math.max(1.2, hit.t - 0.3) : r;
    const want = [mx + nx * rr, my + (o.up || 1.6), mz + nz * rr], k = dt ? 1 - Math.exp(-5 * dt) : 1;
    c.pos = c.pos.map((v, i) => v + (want[i] - v) * k); c.look = [mx, my + 1.1, mz]; c.fov = o.fov || 45;
  }, 0.4);
}

// ---- drawing
export const TAU = Math.PI * 2;
export function ring(c, x, y, r, col, w = 3, fill) { c.beginPath(); c.arc(x, y, Math.max(0.1, r), 0, TAU); if (fill) { c.fillStyle = fill; c.fill(); } if (col) { c.strokeStyle = col; c.lineWidth = w; c.stroke(); } }
export function arc(c, x, y, r, u, col, w = 5) { c.beginPath(); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(u)); c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.stroke(); c.lineCap = 'butt'; }
export function rr(c, x, y, w, h, r, fill, stroke, lw = 2) {
  c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h);
  if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}
export function chevron(c, x, y, s, dir, col, w = 5) {
  c.save(); c.translate(x, y); c.rotate(dir); c.beginPath(); c.moveTo(-s * 0.4, -s); c.lineTo(s * 0.5, 0); c.lineTo(-s * 0.4, s);
  c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = w + 4; c.lineJoin = c.lineCap = 'round'; c.stroke(); c.strokeStyle = col; c.lineWidth = w; c.stroke(); c.restore();
}
export function pips(c, ui, side, n, of, col = ui.ink.gold, shape = 'dot') {
  const s = ui.px * 0.9, b = ui.dock(side, of * s * 1.5 + 16, s + 12); ui.panel(b);
  for (let i = 0; i < of; i++) {
    const x = b.x + 8 + s * 0.75 + i * s * 1.5, on = i < n;
    if (shape === 'diamond') { c.save(); c.translate(x, b.cy); c.rotate(Math.PI / 4); rr(c, -s * 0.36, -s * 0.36, s * 0.72, s * 0.72, 2, on ? col : null, on ? null : 'rgba(255,255,255,.4)'); c.restore(); }
    else ring(c, x, b.cy, s * 0.42, on ? null : 'rgba(255,255,255,.4)', 2, on ? col : null);
  }
  return b;
}
// A horizontal track with a target band and a marker.
export function track(c, ui, label, v, lo, hi, o = {}) {
  const b = ui.dock(o.side || 'bottom', Math.min(o.w || 420, ui.w * 0.86), ui.px * 3.4); ui.panel(b, ui.ink.panel, 12);
  ui.font(0.95, 700); c.fillStyle = ui.ink.text; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(label, b.x + 14, b.y + ui.px * 1.05, b.w * 0.65);
  if (o.text) { c.textAlign = 'right'; c.fillStyle = o.textCol || ui.ink.gold; c.fillText(o.text, b.x + b.w - 14, b.y + ui.px * 1.05, b.w * 0.4); }
  const x = b.x + 14, w = b.w - 28, y = b.y + ui.px * 2.05, h = ui.px * 0.7;
  rr(c, x, y, w, h, h / 2, 'rgba(255,255,255,.14)');
  if (lo !== undefined) {
    rr(c, x + w * clamp(lo), y - 2, Math.max(2, w * (clamp(hi) - clamp(lo))), h + 4, 4, o.band || 'rgba(111,211,199,.55)');
    if (o.core) { const m = (lo + hi) / 2, k = (hi - lo) * o.core / 2; rr(c, x + w * (m - k), y - 2, w * k * 2, h + 4, 3, ui.ink.gold); }
  } else rr(c, x, y, Math.max(h, w * clamp(v)), h, h / 2, o.col || ui.ink.gold);
  if (lo !== undefined) { const mx = x + w * clamp(v); rr(c, mx - 3, y - 7, 6, h + 14, 3, '#fff', 'rgba(0,0,0,.6)', 1.5); }
  return b;
}
export const money = n => '$' + Math.round(n).toLocaleString('en-US');
// Pointer position in 0..1 with y down.
export const ptr = p => p && { x: p.x * 0.5 + 0.5, y: 0.5 - p.y * 0.5 };
// Hold and release to let fly. A quick tap starts the charge and the next tap lets go,
// so that a click or a nervous thumb is not wasted. Returns true on release.
export function windUp(s, inp, dt, tapOnly) {
  const hit = inp.take('use');
  if (tapOnly) { s.on = true; return hit; }
  if (s.on && s.latch) return hit;
  if (hit) { s.on = true; s.held = 0; return false; }
  if (!s.on) return false;
  s.held += dt;
  if (inp.held.use) return false;
  if (s.held < P.tapSec) { s.latch = true; return false; }
  return true;
}
export function letGo(s) { s.on = s.latch = false; s.held = 0; }
// The same control worked by a bot.
export function windUpBot(s, inp, ready, tapOnly) {
  if (tapOnly || s.latch) { if (ready) inp.tap('use'); } else if (!s.on || !ready) inp.press('use'); else inp.release('use');
}
// Direction pressed this step, once per push.
export function flick(s, inp) {
  const d = Math.abs(inp.x) > 0.5 ? (inp.x > 0 ? 'r' : 'l') : Math.abs(inp.y) > 0.5 ? (inp.y > 0 ? 'u' : 'd') : '';
  const out = d && d !== s._fl ? d : ''; s._fl = d; return out;
}
