// Order tickets, score, clock and everything pinned over the 3D kitchen.
import { T, clamp } from '../core/tuning.js';
import { INGS, PARTS, DISHES, partsOf } from '../core/menu.js';
import { rr, INK, ingIcon, dishIcon, wareBadge, flameIcon } from './icons.js';
import { CHEFS } from './chefs.js';

export const DISP = "Lilita, 'Arial Rounded MT Bold', 'Trebuchet MS', sans-serif";
export const BODY = "Nunito, system-ui, sans-serif";
const TOP = 0.62;

export function text(c, s, x, y, size, o = {}) {
  c.font = `${o.font === BODY ? (o.weight ?? 800) + ' ' : ''}${size}px ${o.font ?? DISP}`;
  c.textAlign = o.align ?? 'center'; c.textBaseline = o.base ?? 'middle';
  c.lineJoin = 'round';
  if (o.stroke !== null) { c.lineWidth = o.lw ?? Math.max(3, size * 0.22); c.strokeStyle = o.stroke ?? INK; c.strokeText(s, x, y); }
  c.fillStyle = o.fill ?? '#fff'; c.fillText(s, x, y);
}
export function star(c, x, y, r, fill = '#ffd23a', lw = 4) {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.5 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  c.closePath(); c.lineJoin = 'round';
  if (lw) { c.lineWidth = lw; c.strokeStyle = INK; c.stroke(); }
  c.fillStyle = fill; c.fill();
}
function coin(c, x, y, r) {
  c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = '#ffc21a'; c.fill(); c.lineWidth = r * 0.22; c.strokeStyle = INK; c.stroke();
  c.beginPath(); c.arc(x, y, r * 0.62, 0, 7); c.lineWidth = r * 0.14; c.strokeStyle = '#e09a00'; c.stroke();
  c.beginPath(); c.arc(x - r * 0.3, y - r * 0.35, r * 0.18, 0, 7); c.fillStyle = '#fff6c0'; c.fill();
}
function panel(c, x, y, w, h, r, fill = 'rgba(58,34,48,.82)') { rr(c, x, y, w, h, r); c.fillStyle = fill; c.fill(); }
const back = t => { const s = 1.7; t = clamp(t, 0, 1) - 1; return t * t * ((s + 1) * t + s) + 1; };

// Ingredient columns shown under a ticket.
const colsCache = new Map();
export function columns(d) {
  if (colsCache.has(d)) return colsCache.get(d);
  const D = DISHES[d];
  const cols = D.parts.map(p => { const P = PARTS[p]; return { p, ware: P.ware, ings: Array(P.n).fill(P.ing) }; });
  colsCache.set(d, cols);
  return cols;
}

export const ticketW = d => { const cols = columns(d); return cols.length === 1 && cols[0].ings.length > 1 ? 112 : Math.max(92, cols.length * 34 + 12); };

export class Hud {
  constructor(cv, view) {
    this.cv = cv; this.c = cv.getContext('2d'); this.v = view;
    this.show = true; this.world = true; this.u = 1; this.p = {};
    this.reset(null);
  }
  reset(K) {
    this.K = K; this.tickets = new Map(); this.gone = []; this.floats = []; this.bubbles = [null, null]; this.coins = [];
    this.ban = null; this.shown = K?.score ?? 0; this.bumpT = 0; this.caps = []; this.toasts = []; this.fl = null; this.hint = null; this.guide = null; this.comboT = 0; this.t = 0; this.starsSeen = K ? K.rating() : 0;
  }
  resize(w, h, dpr) {
    this.w = w; this.h = h; this.dpr = dpr;
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    const big = this.v.prefs.big ? 1.2 : 1;
    this.u = clamp(Math.min(w / 1280, h / 720), 0.62, 1.6) * big;
    if (h > w) this.u = clamp(w / 560, 0.6, 1.2) * big;
  }
  get compact() { return this.h < 500; }
  padding() {
    const u = this.u, I = this.v.insets, touch = this.v.touch;
    if (!this.show) return { t: 10, b: 10, l: 10, r: 10 };
    if (this.h > this.w * 1.1) return { t: I.t + 70 + 120 * u, b: I.b + (touch ? (this.v.duo ? 250 : 235) : 100 * u), l: 4, r: 4 };
    return { t: I.t + (this.compact ? 78 : 108) * u, b: I.b + (this.compact ? 10 : 40) * u, l: I.l + (touch ? 90 : 16), r: I.r + (touch ? 90 : 16) };
  }

  // ------------------------------------------------------------ events
  banner(title, sub, color, sec = 1.6, small = false) { this.ban = { title, sub, color, t: 0, sec, small }; }
  toast(s) { this.toasts.push({ s, t: 0 }); if (this.toasts.length > 3) this.toasts.shift(); }
  caption(s, x) { if (this.caps.some(c => c.k === s)) return; this.caps.push({ k: s, s: (x < 0.35 ? '◀ ' : '') + s + (x > 0.65 ? ' ▶' : ''), t: 0 }); if (this.caps.length > 2) this.caps.shift(); }
  bubble(i, s, sec) { this.bubbles[i] = { s, t: 0, sec }; }
  float(x, y, z, s, color = '#fff', sec = 1.2, key, size = 22) {
    if (key) this.floats = this.floats.filter(f => f.key !== key);
    this.floats.push({ x, y, z, s, color, t: 0, sec, key, size });
  }
  added(id) { this.tickets.set(id, { x: null, t: 0 }); }
  served(e, x, z) {
    const tk = this.tickets.get(e.o);
    if (tk) { this.gone.push({ ...tk, d: e.d, t: 0 }); this.tickets.delete(e.o); }
    x = clamp(x, 1.5, this.K.w - 1.5);
    this.float(x, 1.8, z, `+${e.pts}`, '#ffd23a', 1.5, null, 38);
    this.float(x, 1.8, z, e.as ? `tip ${e.tip} · teamwork!` : `tip ${e.tip}`, '#fff', 1.5, null, 20);
    this.floats[this.floats.length - 1].dy = 30;
    if (!e.ok) { this.float(x, 1.8, z, 'out of order', '#ffb0a0', 1.5, null, 18); this.floats[this.floats.length - 1].dy = 54; }
    const p = this.v.project(x, 1, z);
    for (let i = 0; i < 6; i++) this.coins.push({ x: p.x, y: p.y, t: -i * 0.06, ox: (i % 3 - 1) * 40, oy: -40 - (i * 17) % 40 });
    this.comboT = 1;
  }
  failed(e) {
    const tk = this.tickets.get(e.o); if (tk) tk.fail = 1;
    if (e.lost) this.float(this.K.w / 2, 1, this.K.h / 2, `-${e.lost}`, '#ff6a5a', 1.4, null, 36);
    this.toast(`Too slow! ${DISHES[e.d].name} expired`);
    this.hurt = 1;
  }
  flash(color, a) { this.fl = { color, a, t: 0 }; }

  update(dt) {
    const K = this.K; if (!K) return;
    this.t += dt;
    const diff = K.score - this.shown;
    if (Math.abs(diff) < 1) this.shown = K.score; else this.shown += diff * (1 - Math.exp(-8 * dt)) + Math.sign(diff) * Math.min(Math.abs(diff), 20 * dt);
    if ((diff > 0 && this.shown > K.score) || (diff < 0 && this.shown < K.score)) this.shown = K.score;
    this.bumpT = Math.max(0, this.bumpT - dt * 4); this.comboT = Math.max(0, this.comboT - dt * 2.5); this.hurt = Math.max(0, (this.hurt ?? 0) - dt * 2);
    for (const l of [this.floats, this.gone, this.caps, this.toasts, this.coins]) for (const f of l) f.t += dt;
    this.floats = this.floats.filter(f => f.t < f.sec); this.gone = this.gone.filter(f => f.t < 0.6);
    this.caps = this.caps.filter(f => f.t < 2.5); this.toasts = this.toasts.filter(f => f.t < 2.6);
    this.coins = this.coins.filter(f => { if (f.t > 0.6) { this.bumpT = 1; this.v.onCoin?.(); return false; } return true; });
    this.bubbles = this.bubbles.map(b => (b && (b.t += dt) < b.sec ? b : null));
    if (this.ban && (this.ban.t += dt) > this.ban.sec) this.ban = null;
    if (this.fl && (this.fl.t += dt) > 0.5) this.fl = null;
    const r = K.rating();
    if (r > this.starsSeen) { this.starT = 1; this.v.onStar?.(r); if (!this.ban || this.ban.small) this.banner('★'.repeat(r), ['', 'One star!', 'Two stars!', 'Three stars!'][r], '#ffd23a', 1.4, true); }
    this.starsSeen = r; this.starT = Math.max(0, (this.starT ?? 0) - dt * 2);
  }

  // ------------------------------------------------------------ draw
  draw() {
    const c = this.c, K = this.K;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.cv.width, this.cv.height);
    if (!K) return;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.world) this.drawWorld(c, K);
    if (this.show) this.drawHud(c, K);
    this.overlay?.(c, this);
  }

  bar(c, x, y, f, col, w = 54) {
    const u = this.u, W = w * u, H = 11 * u;
    rr(c, x - W / 2 - 2.5, y - H / 2 - 2.5, W + 5, H + 5, H); c.fillStyle = INK; c.fill();
    rr(c, x - W / 2, y - H / 2, W, H, H / 2); c.fillStyle = '#6a5a66'; c.fill();
    if (f > 0.02) { rr(c, x - W / 2, y - H / 2, Math.max(H, W * f), H, H / 2); c.fillStyle = col; c.fill(); rr(c, x - W / 2 + 3, y - H / 2 + 2, Math.max(2, W * f - 6), H * 0.3, 2); c.fillStyle = 'rgba(255,255,255,.4)'; c.fill(); }
  }
  chips(c, x, y, list, slots = 0) {
    const u = this.u, s = 24 * u, n = Math.max(list.length, slots);
    if (!n) return;
    const w = n * s + 6 * u;
    panel(c, x - w / 2, y - s / 2 - 3 * u, w, s + 6 * u, 9 * u, 'rgba(255,248,232,.92)');
    c.lineWidth = 2 * u; c.strokeStyle = INK; c.stroke();
    for (let i = 0; i < n; i++) {
      const cx = x - w / 2 + 3 * u + i * s;
      if (list[i] !== undefined) c.drawImage(ingIcon(list[i]), cx, y - s / 2, s, s);
      else { c.beginPath(); c.arc(cx + s / 2, y, s * 0.3, 0, 7); c.fillStyle = 'rgba(58,34,48,.18)'; c.fill(); }
    }
  }
  warnIcon(c, x, y, s) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.beginPath(); c.moveTo(0, -18); c.lineTo(18, 14); c.lineTo(-18, 14); c.closePath(); c.lineJoin = 'round';
    c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); c.fillStyle = '#ffcc22'; c.fill();
    text(c, '!', 0, 3, 24, { fill: INK, stroke: null });
    c.restore();
  }
  check(c, x, y, s) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.beginPath(); c.arc(0, 0, 13, 0, 7); c.fillStyle = '#3ac85a'; c.fill(); c.lineWidth = 3.5; c.strokeStyle = INK; c.stroke();
    c.beginPath(); c.moveTo(-6, 0); c.lineTo(-2, 5); c.lineTo(7, -5); c.lineWidth = 4; c.lineCap = c.lineJoin = 'round'; c.strokeStyle = '#fff'; c.stroke();
    c.restore();
  }

  drawWorld(c, K) {
    const v = this.v, u = this.u, p = this.p;
    const itemInfo = (it, x, y, z, onStove) => {
      v.project(x, y, z, p);
      if (it.k === 'ing' && it.p > 0 && !it.c) this.bar(c, p.x, p.y - 22 * u, it.p, '#6ad84a');
      else if (it.k === 'ware' && it.n) {
        const P = PARTS[INGS[it.g].cook[it.w]];
        if (it.bn) { text(c, 'BURNT', p.x, p.y, 15 * u, { fill: '#ffb0a0' }); return; }
        this.chips(c, p.x, p.y + 4 * u, Array(it.n).fill(it.g), P.n);
        const by = p.y - 20 * u;
        if (it.ck < 1) { if (onStove || it.ck > 0) this.bar(c, p.x, by, it.ck, it.n < P.n ? '#c8c0a0' : '#6ad84a'); }
        else {
          const burn = it.ck - 1;
          if (burn > T.warnAt && onStove) { const on = Math.sin(this.t * (14 + burn * 20)) > -0.2; this.warnIcon(c, p.x + Math.sin(this.t * 50) * 2, by - 8 * u, u * (on ? 1.15 : 0.95)); this.bar(c, p.x, by + 12 * u - 4 * u, 1 - (burn - T.warnAt) / (1 - T.warnAt), '#ff4a3a', 44); }
          else this.check(c, p.x, by - 4 * u + Math.sin(this.t * 5) * 2, u);
        }
      } else if (it.k === 'plate' && it.m) {
        const ps = partsOf(it.m);
        if (K.orderFor(it.m) >= 0) this.check(c, p.x, p.y - 6 * u + Math.sin(this.t * 5) * 2, u);
        else this.chips(c, p.x, p.y, ps.map(q => PARTS[q].ing));
      } else if (it.k === 'dirty' && it.n > 1) text(c, '×' + it.n, p.x + 18 * u, p.y + 8 * u, 17 * u);
    };
    if (this.show || this.info) {
      for (const t of K.solidList) {
        if (t.fire > 0) { v.project(t.x + 0.5, TOP + 1.3, t.z + 0.5, p); const s = 30 * u * (1 + Math.sin(this.t * 10) * 0.1); c.drawImage(flameIcon(), p.x - s / 2, p.y - s / 2, s, s); continue; }
        if (t.item) itemInfo(t.item, t.x + 0.5, TOP + 0.75, t.z + 0.5, t.k === 'stove');
        if (t.k === 'sink' && t.n) { v.project(t.x + 0.5, TOP + 0.9, t.z + 0.5, p); if (t.prog > 0) this.bar(c, p.x, p.y, t.prog, '#5ac8ff'); text(c, String(t.n), p.x + 36 * u, p.y, 17 * u, { fill: '#bfe8ff' }); }
      }
      for (const ch of K.chefs) if (ch.held && ch.fall <= 0 && (ch.held.k === 'plate' || ch.held.k === 'ware')) itemInfo(ch.held, ch.x + ch.fx * 0.4, 0.25, ch.z + ch.fz * 0.4 + 0.3, false);
      // traffic warnings
      for (const car of K.cars) if (car.warn > 0) { v.project(car.x, 0.5, car.dir > 0 ? 0.3 : K.h - 0.3, p); this.warnIcon(c, p.x, p.y, u * (1.2 + Math.sin(this.t * 16) * 0.15)); }
      for (const [gi, g] of K.gates.entries()) if (g.warn) { const ts = K.tiles.filter(t => t.gate === gi); const mx = ts.reduce((s, t) => s + t.x + 0.5, 0) / ts.length, mz = ts.reduce((s, t) => s + t.z + 0.5, 0) / ts.length; v.project(mx, 0.4, mz, p); this.warnIcon(c, p.x, p.y, u * 1.1); }
    }
    // guide arrow
    if (this.guide && this.show) {
      const g = this.guide; v.project(g.x, g.y ?? 1.5, g.z, p);
      const b = Math.abs(Math.sin(this.t * 5)) * 12 * u;
      c.save(); c.translate(p.x, p.y - b - 10 * u); c.scale(u, u);
      c.beginPath(); c.moveTo(-16, -22); c.lineTo(16, -22); c.lineTo(16, -6); c.lineTo(26, -6); c.lineTo(0, 18); c.lineTo(-26, -6); c.lineTo(-16, -6); c.closePath();
      c.lineJoin = 'round'; c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); c.fillStyle = '#ffe14a'; c.fill();
      c.restore();
    }
    // name tags, prompts, bubbles
    K.chefs.forEach((ch, i) => {
      if (ch.fall > 0 && !this.bubbles[i]) { if (this.show) { const s = K.spawns[i]; v.project(s.x + 0.5, 0.5, s.z + 0.5, p); text(c, String(Math.ceil(ch.fall)), p.x, p.y, 34 * u, { fill: CHEFS[i].color }); } return; }
      v.project(ch.x, this.bubbleY ?? (v.mode === 'play' ? 1.95 : 1.75), ch.z, p);
      const tag = v.names[i];
      if (tag && this.show && ch.fall <= 0) {
        c.font = `800 ${13 * u}px ${BODY}`; const w = c.measureText(tag).width + 14 * u;
        panel(c, p.x - w / 2, p.y - 10 * u, w, 20 * u, 10 * u, CHEFS[i].dark); text(c, tag, p.x, p.y + 0.5, 13 * u, { font: BODY, stroke: null });
      }
      const pr = this.prompts?.[i];
      if (pr && this.show && !this.bubbles[i]) {
        c.font = `800 ${14 * u}px ${BODY}`;
        const kw = pr.key ? Math.max(22 * u, c.measureText(pr.key).width + 10 * u) : 0, tw = c.measureText(pr.label).width, w = kw + tw + 18 * u;
        const y = p.y - (tag ? 30 : 12) * u, x = p.x - w / 2;
        panel(c, x, y - 14 * u, w, 28 * u, 14 * u);
        if (pr.key) { panel(c, x + 4 * u, y - 10 * u, kw, 20 * u, 6 * u, '#fff6e4'); text(c, pr.key, x + 4 * u + kw / 2, y + 1, 12 * u, { font: BODY, fill: INK, stroke: null, weight: 900 }); }
        text(c, pr.label, x + kw + 10 * u, y + 1, 14 * u, { font: BODY, align: 'left', stroke: null });
      }
      const b = this.bubbles[i];
      if (b) this.drawBubble(c, p.x, p.y - (tag && this.show ? 16 : 4) * u, b, i);
    });
    for (const f of this.floats) {
      if (!this.show && !this.info) break;
      v.project(f.x, f.y, f.z, p);
      const k = f.t / f.sec, s = back(f.t / 0.25);
      c.globalAlpha = clamp((1 - k) * 4, 0, 1);
      c.font = `${f.size * u}px ${DISP}`;
      const half = c.measureText(f.s).width / 2 + 8;
      text(c, f.s, clamp(p.x, half, this.w - half), p.y - k * 40 * u + (f.dy ?? 0) * u, f.size * u * s, { fill: f.color });
      c.globalAlpha = 1;
    }
  }
  drawBubble(c, x, y, b, i) {
    const u = this.u * (this.bubbleScale ?? 1), s = back(b.t / 0.2);
    c.font = `800 ${16 * u}px ${BODY}`;
    const w = c.measureText(b.s).width + 24 * u, h = 32 * u;
    y = Math.max(y, h + 16 * u); x = clamp(x, 16, this.w - 16);
    const bx = clamp(x - w / 2, 6, this.w - w - 6), by = y - h - 10 * u;
    c.save(); c.globalAlpha = clamp((b.sec - b.t) * 5, 0, 1);
    c.translate(x, y); c.scale(s, s); c.translate(-x, -y);
    c.beginPath(); c.moveTo(x - 8 * u, by + h - 2); c.lineTo(x, by + h + 10 * u); c.lineTo(x + 8 * u, by + h - 2);
    c.fillStyle = '#fff'; c.fill(); c.lineWidth = 3 * u; c.strokeStyle = INK; c.lineJoin = 'round'; c.stroke();
    rr(c, bx, by, w, h, 14 * u); c.fill(); c.stroke();
    c.fillRect(x - 7 * u, by + h - 4 * u, 14 * u, 6 * u);
    text(c, b.s, bx + w / 2, by + h / 2 + 1, 16 * u, { font: BODY, fill: i ? '#1d4f96' : '#a02a66', stroke: null });
    c.restore();
  }

  ticket(c, d, x, y, s, frac, o = {}) {
    const cols = columns(d), cw = 34, n = cols.length;
    const w = ticketW(d);
    c.save(); c.translate(x, y); c.scale(s, s);
    if (o.rot) c.rotate(o.rot);
    // ingredient strips
    const sx = (w - n * cw) / 2;
    if (n === 1 && cols[0].ings.length > 1) {
      const q = cols[0], sw = q.ings.length * 26 + 30;
      rr(c, (w - sw) / 2, 60, sw, 50, 8); c.fillStyle = '#ffe2c4'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
      c.drawImage(wareBadge(q.ware), (w - sw) / 2 + 4, 80, 24, 24);
      q.ings.forEach((g, i) => c.drawImage(ingIcon(g), (w - sw) / 2 + 27 + i * 26, 78, 28, 28));
    } else cols.forEach((q, i) => {
      const hh = q.ings.length * 30 + (q.ware >= 0 ? 26 : 0) + 10, cx = sx + i * cw;
      rr(c, cx + 1, 60, cw - 2, hh + 14, 7); c.fillStyle = q.ware >= 0 ? '#ffe2c4' : '#e4f4d8'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
      let yy = 78;
      if (q.ware >= 0) { c.drawImage(wareBadge(q.ware), cx + 5, yy - 2, 24, 24); yy += 24; }
      for (const g of q.ings) { c.drawImage(ingIcon(g), cx + 2, yy, 30, 30); yy += 30; }
    });
    rr(c, 0, 4, w, 74, 12); c.fillStyle = 'rgba(0,0,0,.25)'; c.fill();
    rr(c, 0, 0, w, 74, 12); c.fillStyle = o.fail ? '#ffb0a0' : o.done ? '#c8f7b0' : '#fff8e8'; c.fill(); c.lineWidth = 3.5; c.strokeStyle = INK; c.stroke();
    c.drawImage(dishIcon(d), w / 2 - 31, 0, 62, 62);
    rr(c, 8, 60, w - 16, 8, 4); c.fillStyle = '#e0d4c0'; c.fill();
    if (frac > 0) { rr(c, 8, 60, Math.max(8, (w - 16) * frac), 8, 4); c.fillStyle = frac > 0.5 ? '#5ac85a' : frac > 0.25 ? '#ffb020' : '#ff4a3a'; c.fill(); }
    if (o.ready) this.check(c, w - 8, 10, 0.9);
    c.restore();
    return w * s;
  }

  // Where score and clock sit, clear of thumbs and the corner buttons.
  layout() {
    const u = this.u, I = this.v.insets, W = this.w, H = this.h, portrait = H > W * 1.1;
    if (portrait) {
      const room = W - I.l - I.r - 130, hu = Math.min(u * 1.15, room / 300);
      const y = I.t + 33, sx = I.l + 10;
      return { u: hu, y, sx, cx: sx + room - 62 * hu, stars: [W / 2 - 36 * hu, H - I.b - (this.v.touch ? (this.v.duo ? 236 : 222) : 84 * u)], low: H - I.b - (this.v.touch ? (this.v.duo ? 254 : 240) : 100 * u) };
    }
    if (this.v.touch) {
      const hu = u * 1.1;
      if (this.v.duo) { const y = I.t + 33; return { u: hu, y, sx: W - I.r - 124 - 300 * hu, cx: W - I.r - 124 - 62 * hu, stars: [W - I.r - 124 - 290 * hu, y + 38 * hu], low: H - I.b - 10, top: 310 * hu }; }
      const y = H - I.b - 30 * hu;
      return { u: hu, y, sx: W / 2 - 200 * hu, cx: W / 2 + 138 * hu, stars: [W / 2 - 30 * hu, y], low: y - 34 * hu };
    }
    const y = H - I.b - 41 * u, sx = I.l + 14 * u;
    return { u, y, sx, cx: W - I.r - 76 * u, stars: [sx + 170 * u, y - 9 * u], bar: true, low: W < 1000 ? y - 36 * u : y + 14 * u };
  }

  drawHud(c, K) {
    const u = this.u, I = this.v.insets, W = this.w, H = this.h;
    if (this.fl) { c.globalAlpha = this.fl.a * (1 - this.fl.t / 0.5) * (this.v.prefs.flash ?? 1); c.fillStyle = this.fl.color; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
    const left = K.left;
    if (left < 10 && K.t > 0 && !K.over) {
      const a = (0.5 + 0.5 * Math.sin(this.t * 6.28)) * 0.22 * (this.v.prefs.flash ?? 1);
      const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.max(W, H) * 0.7);
      g.addColorStop(0, 'rgba(255,40,40,0)'); g.addColorStop(1, `rgba(255,40,40,${a})`); c.fillStyle = g; c.fillRect(0, 0, W, H);
    }
    // tickets
    const portrait = H > W * 1.1;
    let ts = u * (this.compact ? 0.95 : portrait ? 1.15 : 1);
    const totalW = K.orders.reduce((s, o) => s + ticketW(o.d) + 10, 0);
    const avail = W - I.l - I.r - 30 - (portrait ? 0 : 130 + (this.layout().top ?? 0));
    if (totalW * ts > avail) ts = Math.max(0.45, avail / totalW);
    const top = I.t + (portrait ? 66 : 10);
    let x = I.l + 12 + 8 * ts;
    const ready = new Set();
    for (const it of K.items.values()) if (it.k === 'plate' && it.m) ready.add(it.m);
    const now = this.t, step = Math.min(0.05, now - (this.lastDraw ?? now)); this.lastDraw = now;
    K.orders.forEach((o, i) => {
      let tk = this.tickets.get(o.id);
      if (!tk) { tk = { x: null, t: 1 }; this.tickets.set(o.id, tk); }
      tk.t += step; tk.fail = Math.max(0, (tk.fail || 0) - step);
      if (tk.x === null) tk.x = x + 60;
      tk.x += (x - tk.x) * (1 - Math.exp(-12 * step));
      const frac = clamp(o.t / o.max, 0, 1);
      const shakeX = (frac < 0.25 ? Math.sin(this.t * 40) * 1.5 : 0) + (tk.fail ? Math.sin(this.t * 60) * 6 * tk.fail : 0);
      const drop = (1 - back(tk.t / 0.35)) * -120;
      tk.y = top; tk.s = ts;
      const isReady = ready.has(DISHES[o.d].mask);
      if (isReady) ready.delete(DISHES[o.d].mask);
      x += this.ticket(c, o.d, tk.x + shakeX, top + drop, ts, frac, { fail: tk.fail > 0, ready: isReady }) + 10 * ts;
      if (i === 0 && K.combo > 0 && K.orders.length > 0) {
        const s = 1 + this.comboT * 0.5;
        c.save(); c.translate(tk.x + 6, top + drop + 8); c.scale(ts * s, ts * s); c.rotate(-0.15);
        c.beginPath(); c.arc(0, 0, 17, 0, 7); c.fillStyle = '#ff7a2a'; c.fill(); c.lineWidth = 3.5; c.strokeStyle = INK; c.stroke();
        text(c, '×' + K.combo, 0, 1, 18, { lw: 4 }); c.restore();
      }
    });
    for (const g of this.gone) { if (g.x == null) continue; const k = g.t / 0.6; c.globalAlpha = 1 - k; this.ticket(c, g.d, g.x, g.y - k * k * 160 + Math.sin(k * 3) * 20, g.s * (1 + k * 0.1), 1, { done: true }); c.globalAlpha = 1; }

    // score and clock
    const L = this.layout();
    const hu = L.u, bs = 1 + this.bumpT * 0.12;
    c.save(); c.translate(L.sx + 26 * hu, L.y); c.scale(bs, bs);
    panel(c, -10 * hu, -22 * hu, 140 * hu, 44 * hu, 22 * hu);
    coin(c, 4 * hu, 0, 24 * hu);
    text(c, String(Math.round(this.shown)), 36 * hu, 2 * hu, 32 * hu, { align: 'left', fill: this.hurt > 0 ? '#ff8a7a' : '#fff' });
    c.restore();
    this.coinAt = [L.sx + 30 * hu, L.y];
    const r = K.rating(), nextS = K.stars[Math.min(2, r)], prevS = r ? K.stars[r - 1] : 0;
    const [ox, oy] = L.stars;
    for (let i = 0; i < 3; i++) star(c, ox + i * 26 * hu + 10 * hu, oy, (11 + (i === r - 1 ? (this.starT ?? 0) * 8 : 0)) * hu, i < r ? '#ffd23a' : 'rgba(58,34,48,.55)', 3.5 * hu);
    if (L.bar) {
      const f = r >= 3 ? 1 : clamp((K.score - prevS) / (nextS - prevS), 0, 1);
      this.bar(c, ox + 36 * hu, oy + 24 * hu, f, '#ffd23a', 70);
      if (r < 3) text(c, String(nextS), ox + 80 * hu, oy + 25 * hu, 15 * hu, { align: 'left' });
    }
    for (const k of this.coins) {
      if (k.t < 0) continue;
      const q = k.t / 0.6, e = q * q;
      const mx = k.x + k.ox * u, my = k.y + k.oy * u;
      const ax = k.x + (mx - k.x) * q, ay = k.y + (my - k.y) * q, bx = mx + (this.coinAt[0] - mx) * e, byy = my + (this.coinAt[1] - my) * e;
      coin(c, ax + (bx - ax) * q, ay + (byy - ay) * q, 9 * u);
    }
    const secs = Math.ceil(left), urgent = left <= 10 && !K.over && K.t > 0;
    const pulse = urgent ? 1 + Math.max(0, Math.sin((left % 1) * Math.PI)) * 0.1 : 1;
    c.save(); c.translate(L.cx, L.y); c.scale(pulse, pulse);
    panel(c, -62 * hu, -22 * hu, 124 * hu, 44 * hu, 22 * hu, urgent ? 'rgba(200,40,40,.9)' : left < T.rushSec ? 'rgba(150,70,20,.88)' : undefined);
    c.beginPath(); c.arc(-40 * hu, 0, 15 * hu, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 3.5 * hu; c.strokeStyle = INK; c.stroke();
    c.beginPath(); c.moveTo(-40 * hu, 0); c.arc(-40 * hu, 0, 12 * hu, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (left / K.len)); c.closePath(); c.fillStyle = urgent ? '#ff4a3a' : '#ffb020'; c.fill();
    text(c, `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`, 16 * hu, 2 * hu, 30 * hu);
    c.restore();

    // net status
    if (this.v.net) {
      c.font = `800 ${14 * u}px ${BODY}`; const w = c.measureText(this.v.net.label).width + 34 * u;
      const nx = portrait ? W / 2 - w / 2 : W - I.r - w - 12, ny = portrait ? L.low - 30 * u : I.t + 66;
      if (portrait) L.low -= 36 * u;
      panel(c, nx, ny, w, 28 * u, 14 * u);
      c.beginPath(); c.arc(nx + 14 * u, ny + 14 * u, 5 * u, 0, 7); c.fillStyle = { live: '#5ae07a', open: '#5ac8ff', joining: '#ffc21a', offline: '#aa9aa0' }[this.v.net.st]; c.fill();
      text(c, this.v.net.label, nx + 25 * u, ny + 14.5 * u, 14 * u, { font: BODY, align: 'left', stroke: null });
    }

    // hint
    if (this.hint && !K.over) {
      const fs = (this.v.touch ? 21 : 18) * u; c.font = `800 ${fs}px ${BODY}`;
      const lines = wrap(c, this.hint, Math.min(W - 40, (this.v.touch && !portrait ? 520 : 600) * u) - 30 * u);
      const w = Math.max(...lines.map(l => c.measureText(l).width)) + 32 * u, h = lines.length * fs * 1.3 + 16 * u;
      const hy = L.low - h;
      panel(c, W / 2 - w / 2, hy, w, h, 16 * u, 'rgba(58,34,48,.88)');
      c.lineWidth = 2.5 * u; c.strokeStyle = '#ffe14a'; c.stroke();
      lines.forEach((l, i) => text(c, l, W / 2, hy + 8 * u + fs * 0.65 + i * fs * 1.3, fs, { font: BODY, stroke: null }));
    }
    this.caps.forEach((cp, i) => {
      const y = H * 0.72 + i * 34 * u; c.font = `800 ${18 * u}px ${BODY}`; const w = c.measureText(cp.s).width + 24 * u;
      panel(c, W / 2 - w / 2, y - 15 * u, w, 30 * u, 6, 'rgba(0,0,0,.8)'); text(c, cp.s, W / 2, y, 18 * u, { font: BODY, stroke: null });
    });
    this.toasts.forEach((t, i) => {
      c.globalAlpha = clamp((2.6 - t.t) * 3, 0, 1);
      text(c, t.s, W / 2, H * 0.3 + i * 30 * u + 60 * u, 22 * u, { fill: '#ffe0d0' }); c.globalAlpha = 1;
    });

    // countdown and banners
    if (K.t < 0 && !this.noCount) {
      const n = Math.ceil(-K.t), f = 1 - (-K.t - (n - 1));
      const label = n > 1 ? 'READY?' : 'SET…';
      const s = back(f / 0.3) * (this.countScale ?? 1);
      if (this.title && K.t < -1) { text(c, this.title, W / 2, H * 0.36, 44 * u * Math.min(1, W / 700 + 0.3), { fill: '#fff' }); if (this.sub) { c.font = `800 ${20 * u}px ${BODY}`; wrap(c, this.sub, W - 60).forEach((l, i) => text(c, l, W / 2, H * 0.36 + 44 * u + i * 26 * u, 20 * u, { font: BODY, lw: 5 })); } }
      text(c, n > 2 ? String(n) : label, W / 2, H * 0.56, 96 * u * s, { fill: n > 1 ? '#fff' : '#ffd23a', lw: 16 * u });
    }
    if (this.ban) {
      const b = this.ban, s = back(b.t / 0.3), out = clamp((b.sec - b.t) / 0.25, 0, 1);
      c.save(); c.globalAlpha = out; c.translate(W / 2, H * (b.small ? 0.3 : 0.48)); c.scale(s, s); c.rotate(b.small ? 0 : -0.05);
      if (b.title[0] === '★') { const n = b.title.length; for (let i = 0; i < n; i++) star(c, (i - (n - 1) / 2) * 64 * u, 0, 30 * u, '#ffd23a', 8 * u); }
      else { let fs = (b.small ? 48 : 110) * u; c.font = `${fs}px ${DISP}`; const mw = c.measureText(b.title).width; if (mw > W * 0.9) fs *= W * 0.9 / mw; text(c, b.title, 0, 6 * u, fs, { fill: INK, lw: fs * 0.2 }); text(c, b.title, 0, 0, fs, { fill: b.color, lw: fs * 0.16 }); }
      if (b.sub) text(c, b.sub, 0, (b.small ? 50 : 80) * u, 26 * u);
      c.restore();
    }
  }
}
export function wrap(c, s, max) {
  const out = []; let line = '';
  for (const w of s.split(' ')) { const t = line ? line + ' ' + w : w; if (c.measureText(t).width > max && line) { out.push(line); line = w; } else line = t; }
  if (line) out.push(line);
  return out;
}
