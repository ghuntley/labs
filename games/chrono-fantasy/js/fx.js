// Particles, spell effects, floating numbers. Purely cosmetic.
import { glowSprite } from './art.js';
import { T, feel, clamp, easeOut } from './tuning.js';

const R = Math.random, rr = (a, b) => a + R() * (b - a), pickc = a => a[(R() * a.length) | 0];
export const PAL = {
  fire: ['#fff4b0', '#ffc040', '#ff7a20', '#d83a18'], frost: ['#ffffff', '#c0f0ff', '#70c8ff', '#3a80e0'], storm: ['#ffffff', '#fff8a0', '#ffe040', '#a0a0ff'],
  light: ['#ffffff', '#fff4c0', '#ffd860', '#ffb040'], shadow: ['#f0d0ff', '#c080ff', '#8030d0', '#3a1070'], heal: ['#ffffff', '#c0ffd0', '#60e890', '#30b0a0'],
  none: ['#ffffff', '#fff0d0', '#ffc890', '#c08060'], haste: ['#ffffff', '#ffe0f0', '#ff90c0', '#e05090'], poison: ['#e0ffb0', '#a0f060', '#60b040', '#6a3a8a'], time: ['#ffffff', '#b0f8ff', '#50c0ff', '#8050ff'],
};

export class FX {
  constructor() { this.parts = []; this.fx = []; this.nums = []; this.lights = []; this.trauma = 0; this.flashA = 0; this.flashC = '#fff'; this.decals = []; this.opts = { shake: 1, flash: 1, density: 1 }; }
  clear() { this.parts.length = 0; this.fx.length = 0; this.nums.length = 0; this.lights.length = 0; this.decals.length = 0; this.trauma = 0; this.flashA = 0; }
  shake(a) { if (feel.shake) this.trauma = Math.min(1, this.trauma + a); }
  flash(c = '#fff', a = 0.6, d = 0.3) { if (!feel.flash || this.opts.flash <= 0) return; this.flashC = c; this.flashA = Math.min(0.85, a) * this.opts.flash; this.flashD = d; }
  offset(t) {
    const s = this.trauma * this.trauma * T.shakeMaxPx * this.opts.shake;
    return s < 0.05 ? [0, 0] : [Math.round(Math.sin(t * 71) * s + Math.sin(t * 37) * s * 0.5), Math.round(Math.cos(t * 63) * s)];
  }
  p(o) {
    if (!feel.particles) return;
    if (this.parts.length > 900 * this.opts.density) return;
    this.parts.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, life: 0.6, t: 0, s: 2, s1: 0, c: '#fff', add: true, ...o });
  }
  burst(x, y, n, pal, o = {}) {
    n = Math.ceil(n * this.opts.density);
    for (let i = 0; i < n; i++) {
      const a = o.dir !== undefined ? o.dir + rr(-0.7, 0.7) : rr(0, 6.283), sp = rr(0.3, 1) * (o.sp ?? 90);
      this.p({ x: x + rr(-(o.r ?? 2), o.r ?? 2), y: y + rr(-(o.r ?? 2), o.r ?? 2), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * (o.flat ?? 1) - (o.up ?? 0), drag: o.drag ?? 4, g: o.g ?? 0, life: rr(0.5, 1) * (o.life ?? 0.5), s: o.s ?? rr(1, 3), s1: o.s1 ?? 0, c: pickc(pal), add: o.add ?? true, k: o.k });
    }
  }
  light(x, y, c, r = 60, life = 0.4, a = 1) { this.lights.push({ x, y, c, r, life, t: 0, a }); }
  add(dur, draw, o = {}) { const f = { t: -(o.delay ?? 0), dur, draw, ...o }; this.fx.push(f); return f; }
  after(delay, fn) { this.fx.push({ t: -delay, dur: 0, fn }); }
  num(x, y, text, color = ['#ffffff', '#c8d0e8'], o = {}) {
    // stack numbers that land on the same spot
    let k = 0; for (const n of this.nums) if (Math.abs(n.x - x) < 14 && n.t < 0.35 && Math.abs(n.y0 - y) < 30) k++;
    this.nums.push({ x: x + (k % 2 ? 6 : k ? -6 : 0), y: y - k * 9, y0: y, text: String(text), color, t: -(o.delay ?? 0), big: o.big, life: o.life ?? T.numberRiseSec + (o.big ? 0.3 : 0), float: o.float });
  }
  ring(x, y, c, r0, r1, dur = 0.4, o = {}) { this.add(dur, (g, u) => { const r = r0 + (r1 - r0) * easeOut(u); g.globalAlpha = (1 - u) * (o.a ?? 1); g.strokeStyle = c; g.lineWidth = (o.w ?? 3) * (1 - u) + 0.5; g.beginPath(); g.ellipse(x, y, Math.max(0.1, r), Math.max(0.1, r * (o.flat ?? 0.55)), 0, 0, 7); g.stroke(); }, { add: true, ...o }); }
  glowAt(x, y, c, r, dur = 0.4, o = {}) { this.add(dur, (g, u) => { const k = o.grow ? easeOut(u) : 1 - u * 0.5; g.globalAlpha = (o.a ?? 0.9) * (u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85); const s = r * k; g.drawImage(glowSprite(c), x - s, y - s, s * 2, s * 2); }, { add: true, ...o }); this.light(x, y, c, r * 1.6, dur + (o.delay ?? 0)); }

  update(dt) {
    this.trauma = Math.max(0, this.trauma - T.shakeDecayPerSec * dt);
    if (this.flashA > 0) this.flashA = Math.max(0, this.flashA - dt / Math.max(0.05, this.flashD) * 0.85);
    const P = this.parts; let j = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i]; p.t += dt; if (p.t >= p.life) continue;
      if (p.t < 0) { P[j++] = p; continue; }
      const d = p.drag ? Math.exp(-p.drag * dt) : 1;
      p.vx *= d; p.vy = p.vy * d + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.wob) p.x += Math.sin(p.t * 5 + p.wob) * 12 * dt;
      if (p.home) { p.vx += (p.home.x - p.x) * 8 * dt; p.vy += (p.home.y - p.y) * 8 * dt; }
      P[j++] = p;
    }
    P.length = j;
    for (const f of this.fx) { f.t += dt; if (f.t >= 0 && !f.started) { f.started = true; f.fn?.(); f.start?.(); } if (f.started && f.tick) f.tick(dt, f.t / f.dur); }
    this.fx = this.fx.filter(f => f.t < f.dur || !f.started);
    for (const n of this.nums) n.t += dt;
    this.nums = this.nums.filter(n => n.t < n.life);
    for (const l of this.lights) l.t += dt;
    this.lights = this.lights.filter(l => l.t < l.life);
    for (const d of this.decals) d.t += dt;
    this.decals = this.decals.filter(d => d.t < 20);
  }
  drawLayer(g, under) {
    for (const f of this.fx) {
      if (f.t < 0 || !f.draw || !!f.under !== under) continue;
      g.save(); if (f.add) g.globalCompositeOperation = 'lighter';
      f.draw(g, clamp(f.t / f.dur), f); g.restore();
    }
  }
  drawParts(g) {
    for (let pass = 0; pass < 2; pass++) {
      g.globalCompositeOperation = pass ? 'lighter' : 'source-over';
      for (const p of this.parts) {
        if (p.t < 0 || !!p.add !== !!pass) continue;
        const u = p.t / p.life, s = Math.max(1, Math.round(p.s + (p.s1 - p.s) * u));
        g.globalAlpha = p.fade === false ? 1 : Math.min(1, (1 - u) * (p.soft ? 1 : 2.5)) * (p.a ?? 1);
        if (p.k === 'glow') { const r = s * 3; g.drawImage(glowSprite(p.c), p.x - r, p.y - r, r * 2, r * 2); continue; }
        g.fillStyle = p.c;
        const x = Math.round(p.x), y = Math.round(p.y);
        if (p.k === 'spark') { g.fillRect(x - s, y, s * 2 + 1, 1); g.fillRect(x, y - s, 1, s * 2 + 1); }
        else if (p.k === 'streak') { g.fillRect(x, y, Math.max(1, Math.round(Math.abs(p.vx) / 20)), 1); }
        else if (p.k === 'line') { g.strokeStyle = p.c; g.lineWidth = 1; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05); g.stroke(); }
        else if (p.k === 'smoke') { g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); }
        else g.fillRect(x - (s >> 1), y - (s >> 1), s, s);
      }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
}

// ------------------------------------------------------------ primitives
function bolt(g, x0, y0, x1, y1, c, w = 2, seed = 0, jag = 8) {
  const n = Math.max(3, Math.floor(Math.hypot(x1 - x0, y1 - y0) / 10)), pts = [[x0, y0]];
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280 - 0.5);
  for (let i = 1; i < n; i++) pts.push([x0 + (x1 - x0) * i / n + rnd() * jag * 2, y0 + (y1 - y0) * i / n + rnd() * jag * 0.6]);
  pts.push([x1, y1]);
  for (const [lw, col, a] of [[w * 4, c, 0.25], [w * 2, c, 0.6], [w * 0.8, '#ffffff', 1]]) {
    g.globalAlpha = a * (g._a ?? 1); g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
  }
}
function slash(fx, x, y, ang, len, c = '#ffffff', o = {}) {
  fx.add(o.dur ?? 0.22, (g, u) => {
    const L = len * easeOut(Math.min(1, u * 2.2)), w = (o.w ?? 4) * (1 - u);
    g.translate(x, y); g.rotate(ang);
    g.fillStyle = c; g.globalAlpha = 0.5; g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(0, -w * 3 - (o.bend ?? 4), L, 0); g.quadraticCurveTo(0, -w * 0.2 - (o.bend ?? 4) * 0.6, -L, 0); g.fill();
    g.fillStyle = '#ffffff'; g.globalAlpha = 1 - u * 0.6; g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(0, -w * 1.4 - (o.bend ?? 4), L, 0); g.quadraticCurveTo(0, -(o.bend ?? 4) * 0.7, -L, 0); g.fill();
  }, { add: true, delay: o.delay });
}
function pillar(fx, x, y, c, w, h, dur, o = {}) {
  fx.add(dur, (g, u) => {
    const k = u < 0.2 ? easeOut(u / 0.2) : 1 - (u - 0.2) / 0.8, W = w * k;
    for (const [m, col, a] of [[1.8, c, 0.25], [1, c, 0.55], [0.4, '#ffffff', 0.9]]) { g.globalAlpha = a * Math.min(1, k * 1.5); g.fillStyle = col; g.fillRect(Math.round(x - W * m / 2), y - h, Math.round(W * m), h); }
    g.globalAlpha = 0.7 * k; g.drawImage(glowSprite(c), x - w * 2, y - w, w * 4, w * 2);
  }, { add: true, delay: o.delay });
  fx.light(x, y - 10, c, w * 5, dur);
}
function orb(fx, x0, y0, x1, y1, c, dur, o = {}) {
  const arc = o.arc ?? 0, pal = o.pal ?? [c, '#ffffff'];
  let lx = x0, ly = y0;
  fx.add(dur, (g, u) => {
    const e = u;
    const x = x0 + (x1 - x0) * e, y = y0 + (y1 - y0) * e - Math.sin(e * Math.PI) * arc; lx = x; ly = y;
    const r = o.r ?? 8; g.drawImage(glowSprite(c), x - r * 1.5, y - r * 1.5, r * 3, r * 3); g.fillStyle = '#fff'; g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
  }, { add: true, delay: o.delay, tick: () => { for (let i = 0; i < (o.trail ?? 2); i++) fx.p({ x: lx + rr(-2, 2), y: ly + rr(-2, 2), vx: rr(-15, 15), vy: rr(-15, 15), life: rr(0.15, 0.35), s: rr(1.5, 3.5), c: pickc(pal) }); } });
}
function beam(fx, x0, y0, x1, y1, c, w, dur, o = {}) {
  fx.add(dur, (g, u) => {
    const k = u < 0.15 ? u / 0.15 : 1 - Math.max(0, (u - 0.5) / 0.5), ext = Math.min(1, u * 6);
    const ex = x0 + (x1 - x0) * ext, ey = y0 + (y1 - y0) * ext;
    g.lineCap = 'round'; g.lineJoin = 'round';
    const n = 12, nx = -(y1 - y0), ny = x1 - x0, L = Math.hypot(nx, ny) || 1;
    for (const [m, col, a] of [[2, c, 0.22], [1.1, c, 0.6], [0.45, o.core ?? '#ffffff', 0.95]]) {
      g.globalAlpha = a * Math.min(1, k * 1.4); g.strokeStyle = col; g.lineWidth = Math.max(0.5, w * m * k);
      g.beginPath(); g.moveTo(x0, y0);
      for (let i = 1; i <= n; i++) { const t = i / n, wob = Math.sin(t * 14 - u * 40) * (o.wob ?? 1.5) * t; g.lineTo(x0 + (ex - x0) * t + nx / L * wob, y0 + (ey - y0) * t + ny / L * wob); }
      g.stroke();
    }
  }, { add: true, delay: o.delay });
}
function spikes(fx, x, y, n, c, h, o = {}) {
  for (let i = 0; i < n; i++) {
    const sx = x + rr(-(o.r ?? 12), o.r ?? 12), sy = y + rr(-4, 5), hh = h * rr(0.5, 1.1), lean = rr(-5, 5), w = rr(2.5, 4.5);
    fx.add(o.dur ?? 0.6, (g, u) => {
      const k = u < 0.2 ? easeOut(u / 0.2) : 1; g.globalAlpha = u > 0.7 ? (1 - u) / 0.3 : 0.95;
      g.fillStyle = c[2]; g.beginPath(); g.moveTo(sx - w, sy); g.lineTo(sx + lean * k, sy - hh * k); g.lineTo(sx + w, sy); g.fill();
      g.fillStyle = c[1]; g.beginPath(); g.moveTo(sx - w, sy); g.lineTo(sx + lean * k, sy - hh * k); g.lineTo(sx, sy); g.fill();
      g.fillStyle = c[0]; g.fillRect(Math.round(sx - w / 2 + lean * 0.3), Math.round(sy - hh * k * 0.5), 1, Math.round(hh * k * 0.4));
    }, { delay: (o.delay ?? 0) + i * (o.stag ?? 0.03) });
  }
}
function explosion(fx, x, y, pal, s = 1) {
  fx.glowAt(x, y, pal[2], 34 * s, 0.5); fx.glowAt(x, y, pal[1], 18 * s, 0.3);
  fx.ring(x, y + 6, pal[1], 4, 34 * s, 0.4, { w: 4 });
  fx.burst(x, y, 26 * s, pal, { sp: 150 * s, life: 0.6, s: 3, drag: 3.5 });
  for (let i = 0; i < 6 * s; i++) fx.p({ x: x + rr(-8, 8) * s, y: y + rr(-6, 6) * s, vx: rr(-20, 20), vy: rr(-40, -10), life: rr(0.5, 1), s: 3 * s, s1: 8 * s, c: '#3a3040', add: false, k: 'smoke', a: 0.45, soft: true, drag: 1 });
  fx.decals.push({ x, y: y + 10, r: 12 * s, t: 0 }); if (fx.decals.length > 24) fx.decals.shift();
}
function swirl(fx, x, y, pal, r, dur, n = 30, o = {}) {
  let acc = 0;
  fx.add(dur, null, { delay: o.delay, tick: dt => { acc += dt * n / dur * fx.opts.density; while (acc >= 1) { acc--; const a = rr(0, 6.28), rad = r * rr(0.6, 1.1), pull = o.inward ? 90 : -10; fx.p({ x: x + Math.cos(a) * rad, y: y + Math.sin(a) * rad * (o.inward ? 0.8 : 0.5), vx: -Math.sin(a) * 70 * (o.spin ?? 1) - Math.cos(a) * pull, vy: Math.cos(a) * 30 - Math.sin(a) * pull * 0.7 - (o.up ?? 50), life: rr(0.3, 0.7), s: rr(1.5, 3.5), c: pickc(pal), drag: 1 }); } } });
}
function strike(fx, x, y, c = '#ffe860', o = {}) {
  const seed = (R() * 1000) | 0, top = y - (o.h ?? 180), x0 = x + rr(-20, 20);
  fx.add(o.dur ?? 0.35, (g, u) => { g._a = 1 - u; const fr = Math.floor(u * 8); bolt(g, x0, top, x, y, c, o.w ?? 2, seed + (fr >> 1), 9); if (fr % 2 === 0) bolt(g, x0 + (x - x0) * 0.5, top + (y - top) * 0.5, x + 25, y - 30, c, 1, seed + 7, 6); g._a = 1; }, { add: true, delay: o.delay, start: () => { fx.burst(x, y, 14, PAL.storm, { sp: 120, k: 'line' }); fx.glowAt(x, y, c, 30, 0.3); } });
}
function wave(fx, x0, x1, y, h, pal, dur) {
  fx.add(dur, (g, u) => {
    const x = x0 + (x1 - x0) * u, a = u > 0.8 ? (1 - u) * 5 : 1, d = Math.sign(x1 - x0);
    for (let i = 0; i < 4; i++) { g.globalAlpha = a * (0.35 + i * 0.15); g.fillStyle = pal[3 - i]; g.beginPath(); g.moveTo(x - d * (60 - i * 12), y + h / 2); g.quadraticCurveTo(x + d * 10, y, x - d * (6 + i * 3), y - h / 2 + i * 8); g.quadraticCurveTo(x + d * (22 - i * 5), y, x + d * (8 - i * 6), y + h / 2); g.fill(); }
  }, { add: true, tick: (dt, u) => { const x = x0 + (x1 - x0) * u; for (let i = 0; i < 4; i++) fx.p({ x: x + rr(-10, 10), y: y + rr(-h / 2, h / 2), vx: (x1 - x0) * 0.3, vy: rr(-60, 0), g: 200, life: 0.5, s: rr(1, 3), c: pickc(pal) }); } });
}
function magicCircle(fx, x, y, c, r, dur) {
  fx.add(dur, (g, u) => {
    const k = easeOut(Math.min(1, u * 4)); g.globalAlpha = u > 0.75 ? (1 - u) * 4 : 0.9;
    g.translate(x, y); g.scale(1, 0.45); g.rotate(u * 3); g.strokeStyle = c; g.lineWidth = 1.5;
    g.beginPath(); g.arc(0, 0, r * k, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, r * 0.75 * k, 0, 7); g.stroke();
    for (let t = 0; t < 2; t++) { g.beginPath(); for (let i = 0; i <= 3; i++) { const a = i * 2.0944 + t * 1.0472; g.lineTo(Math.cos(a) * r * 0.75 * k, Math.sin(a) * r * 0.75 * k); } g.stroke(); }
  }, { add: true, under: true });
}
function meteor(fx, x, y, pal, delay, s = 1, done) {
  const sx = x + 90, sy = y - 150;
  orb(fx, sx, sy, x, y, pal[2], 0.4, { delay, r: 10 * s, pal, trail: 4 });
  fx.after(delay + 0.4, () => { explosion(fx, x, y, pal, s); fx.shake(0.25 * s); done?.(); });
}
function notes(fx, x, y, pal, n = 8) { for (let i = 0; i < n; i++) fx.p({ x: x + rr(-14, 14), y: y + rr(-6, 6), vx: rr(-10, 10), vy: rr(-40, -20), life: rr(0.8, 1.3), s: 2, s1: 2, c: pickc(pal), k: 'spark', wob: rr(1, 6), t: -i * 0.06 }); }
function rise(fx, x, y, pal, n = 18, r = 10) { for (let i = 0; i < n * fx.opts.density; i++) fx.p({ x: x + rr(-r, r), y: y + rr(-4, 8), vy: rr(-60, -25), life: rr(0.5, 1.1), s: rr(1, 2.4), s1: 0.5, c: pickc(pal), k: R() < 0.4 ? 'spark' : undefined, t: -R() * 0.3 }); }

// ------------------------------------------------------------ the catalogue
// c: { fx, src:{x,y}, tgt:[{x,y}], mid:{x,y}, el, hit(i), sfx(name), side }
// Returns seconds until impact. Positions are feet positions; we aim at the chest.
export function play(name, c) {
  const { fx, src, tgt } = c, pal = PAL[c.el] ?? PAL.none, sfx = c.sfx ?? (() => {});
  const ch = t => ({ x: t.x, y: t.y - (t.h ?? 28) * 0.5 });
  const S = ch(src), M = ch(c.mid ?? tgt[0] ?? src), dir = M.x < S.x ? -1 : 1;
  const each = (fn, stag = 0.06, d0 = 0) => tgt.forEach((t, i) => fx.after(d0 + i * stag, () => fn(ch(t), t, i)));
  const col = pal[2];
  switch (name) {
    case 'slash': case 'claw': {
      const t = ch(tgt[0]); sfx('slash');
      if (name === 'claw') for (let i = -1; i <= 1; i++) slash(fx, t.x + i * 5, t.y + i * 2, dir < 0 ? 2.0 : 1.1, 13, '#ff8060', { delay: (i + 1) * 0.03, w: 2.5, bend: 2 });
      else slash(fx, t.x, t.y, dir < 0 ? 2.5 : 0.64, 18, c.color ?? '#a0d0ff');
      return 0.05;
    }
    case 'shot': case 'arrow': { sfx('shoot'); const t = ch(tgt[0]); const d = 0.14; fx.add(d, (g, u) => { const x = S.x + (t.x - S.x) * u, y = S.y + (t.y - S.y) * u; g.strokeStyle = name === 'arrow' ? '#fff0c0' : '#ffb060'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x - (t.x - S.x) * 0.15, y - (t.y - S.y) * 0.15); g.stroke(); }, { add: true }); fx.glowAt(S.x + dir * 8, S.y, '#ffc060', 10, 0.12); return d; }
    case 'cyclone': { sfx('whirl'); const t = tgt[0]; fx.add(0.5, (g, u) => { for (let i = 0; i < 4; i++) { g.globalAlpha = (1 - u) * 0.9; g.strokeStyle = i % 2 ? '#ffffff' : '#80f0e0'; g.lineWidth = 3 - i * 0.5; g.beginPath(); const a = u * 18 + i * 1.57; g.ellipse(t.x, t.y - 8 - i * 5, 26 + i * 5, 10 + i * 2, 0, a, a + 2.2); g.stroke(); } }, { add: true }); swirl(fx, t.x, t.y - 6, ['#ffffff', '#a0fff0', '#60d0c0'], 30, 0.45, 40, { up: 30, spin: 2 }); return 0.2; }
    case 'cleave': case 'valor': { const t = ch(tgt[0]); sfx('heavy'); const cc = name === 'valor' ? '#70ff90' : '#ffd070'; slash(fx, t.x, t.y - 4, 1.57, 34, cc, { w: 8, dur: 0.35, bend: 3 }); fx.after(0.08, () => { fx.ring(t.x, tgt[0].y, cc, 4, 40, 0.4, { w: 5 }); fx.burst(t.x, tgt[0].y, 20, [cc, '#ffffff', '#c0a080'], { sp: 130, up: 60, g: 300 }); fx.shake(0.45); }); if (name === 'valor') pillar(fx, t.x, tgt[0].y, cc, 16, 160, 0.6); return 0.1; }
    case 'rush': { const t = ch(tgt[0]); for (let i = 0; i < 7; i++) fx.after(i * 0.055, () => { const x = t.x + rr(-9, 9), y = t.y + rr(-10, 10); sfx('punch'); fx.ring(x, y, '#ffd080', 2, 12, 0.15, { flat: 1, w: 3 }); fx.burst(x, y, 5, PAL.fire, { sp: 90, life: 0.2 }); }); return 0.12; }
    case 'verdict': case 'l_bram': { const t = ch(tgt[0]), n = name === 'l_bram' ? 12 : 7, cc = name === 'l_bram' ? '#70ffa0' : c.el === 'shadow' ? '#c080ff' : '#b0c0ff'; for (let i = 0; i < n; i++) fx.after(i * 0.07, () => { slash(fx, t.x + rr(-6, 6), t.y + rr(-6, 6), rr(0, 3.14), 26, cc, { w: 5 }); sfx('slash'); }); const e = n * 0.07 + 0.1; fx.after(e, () => { sfx('crit'); fx.glowAt(t.x, t.y, cc, 50, 0.5); fx.ring(t.x, t.y, cc, 5, 50, 0.4, { flat: 1 }); fx.burst(t.x, t.y, 40, [cc, '#ffffff'], { sp: 180 }); fx.shake(0.5); if (name === 'l_bram') { pillar(fx, t.x, tgt[0].y, cc, 26, 220, 0.8); fx.flash(cc, 0.4); } }); return e; }
    case 'd_cross': { const t = ch(tgt[0]); fx.after(0.15, () => { sfx('heavy'); slash(fx, t.x, t.y, 0.78, 46, '#ff9050', { w: 9, dur: 0.5, bend: 0 }); }); fx.after(0.3, () => { sfx('heavy'); slash(fx, t.x, t.y, 2.36, 46, '#70f090', { w: 9, dur: 0.5, bend: 0 }); fx.flash('#ffffff', 0.35); fx.burst(t.x, t.y, 40, ['#ffffff', '#ffd0a0', '#a0ffc0'], { sp: 200 }); fx.glowAt(t.x, t.y, '#ffe0c0', 50, 0.5); fx.shake(0.6); }); return 0.32; }
    case 'volley': case 'd_rocket': { const far = { x: S.x + (M.x - S.x) * 1.8, y: S.y + (M.y - S.y) * 1.8 }; if (name === 'volley') { for (let i = 0; i < 6; i++) fx.after(i * 0.05, () => { sfx('shoot'); orb(fx, S.x, S.y + rr(-4, 4), far.x, far.y + rr(-8, 8), '#ffd080', 0.3, { r: 4, trail: 1 }); }); return 0.18; } sfx('rocket'); orb(fx, S.x, S.y, far.x, far.y, '#ff8030', 0.5, { r: 16, pal: PAL.fire, trail: 6 }); beam(fx, S.x, S.y, far.x, far.y, '#ff6020', 8, 0.6); each(t => explosion(fx, t.x, t.y, PAL.fire, 0.8), 0.08, 0.25); fx.after(0.3, () => fx.shake(0.5)); return 0.3; }
    case 'fireline': case 'iceline': case 'd_steam': {
      const far = { x: S.x + (M.x - S.x) * 1.7, y: S.y + (M.y - S.y) * 1.7 }, fy = d => ({ x: src.x + (far.x - src.x) * d, y: src.y + ((c.mid ?? tgt[0]).y - src.y) * 1.7 * d });
      if (name === 'iceline') { sfx('ice'); for (let i = 1; i < 12; i++) { const q = fy(i / 7); spikes(fx, q.x, q.y, 2, PAL.frost, 22, { delay: i * 0.03, r: 6 }); } return 0.22; }
      const P2 = name === 'd_steam' ? ['#ffffff', '#e0f8ff', '#a0d8f0', '#80a0c0'] : PAL.fire;
      sfx(name === 'd_steam' ? 'steam' : 'fire'); beam(fx, S.x, S.y, far.x, far.y, P2[2], name === 'd_steam' ? 12 : 6, 0.6, { core: P2[0], wob: 3 });
      for (let i = 1; i < 8; i++) fx.glowAt(S.x + (far.x - S.x) * i / 8, S.y + (far.y - S.y) * i / 8, P2[2], 16, 0.4, { delay: i * 0.02, a: 0.6 });
      fx.add(0.5, null, { tick: () => { for (let i = 0; i < 9; i++) { const d = R(); fx.p({ x: S.x + (far.x - S.x) * d, y: S.y + (far.y - S.y) * d + rr(-5, 5), vx: rr(-20, 20), vy: rr(-60, -10), life: rr(0.3, 0.6), s: rr(2, 5), c: pickc(P2), k: name === 'd_steam' ? 'smoke' : undefined, a: name === 'd_steam' ? 0.4 : 1, s1: name === 'd_steam' ? 9 : 0 }); } } });
      return 0.2;
    }
    case 'fire': { sfx('fire'); const t = ch(tgt[0]); orb(fx, S.x, S.y - 6, t.x, t.y, col, 0.22, { pal, arc: 14 }); fx.after(0.22, () => { explosion(fx, t.x, t.y, pal, 0.7); rise(fx, t.x, t.y + 8, pal, 20); }); return 0.24; }
    case 'frost': { sfx('ice'); const t = tgt[0]; spikes(fx, t.x, t.y, 7, PAL.frost, 28, { r: 11 }); fx.glowAt(t.x, t.y - 12, col, 28, 0.5); fx.after(0.3, () => fx.burst(t.x, t.y - 12, 18, PAL.frost, { sp: 80, k: 'spark' })); return 0.2; }
    case 'spark': { sfx('bolt'); strike(fx, tgt[0].x, tgt[0].y - 6); fx.flash('#ffffc0', 0.15, 0.15); return 0.08; }
    case 'shade': case 'ink': { sfx('dark'); each((t, f) => { swirl(fx, t.x, t.y, PAL.shadow, 22, 0.35, 26, { inward: 1, up: 0 }); fx.after(0.25, () => { fx.glowAt(t.x, t.y, '#9040ff', 30, 0.4); fx.burst(t.x, t.y, 18, name === 'ink' ? ['#402060', '#201030', '#8050c0'] : PAL.shadow, { sp: 90, add: name !== 'ink', s: 3 }); }); }, 0.05); if (name === 'ink') wave(fx, src.x, M.x + dir * 60, c.mid.y - 10, 70, ['#c0a0ff', '#7040c0', '#402080', '#200c40'], 0.6); return 0.28; }
    case 'gleam': { sfx('holy'); pillar(fx, tgt[0].x, tgt[0].y, '#ffe080', 12, 200, 0.5); rise(fx, tgt[0].x, tgt[0].y - 6, PAL.light, 16); return 0.15; }
    case 'holy': case 'l_lyra': { sfx('holy'); const big = name === 'l_lyra'; magicCircle(fx, (c.mid ?? tgt[0]).x, (c.mid ?? tgt[0]).y, '#ffd860', big ? 80 : 36, 1.1); if (big) { fx.flash('#fff0c0', 0.5, 0.8); for (let i = 0; i < 9; i++) pillar(fx, M.x + rr(-60, 60), (c.mid.y) + rr(-30, 30), '#ffd860', 10, 240, 0.6, { delay: 0.2 + i * 0.07 }); wings(fx, S.x, S.y - 10, 1.4); } each((t, f) => { pillar(fx, f.x, f.y, '#ffe9a0', 26, 240, 0.8); fx.ring(f.x, f.y, '#ffe080', 5, 50, 0.6); rise(fx, f.x, f.y, PAL.light, 30, 20); }, 0.08, big ? 0.6 : 0.3); fx.after(big ? 0.7 : 0.35, () => { fx.shake(0.5); sfx('boom'); }); return big ? 0.75 : 0.4; }
    case 'bomb': case 'rocket': { const t = ch(tgt[0]), big = name === 'rocket'; sfx(big ? 'rocket' : 'throw'); orb(fx, S.x, S.y - 8, t.x, t.y, '#ff8030', big ? 0.5 : 0.38, { arc: big ? 70 : 36, pal: PAL.fire, r: big ? 12 : 6, trail: big ? 5 : 1 }); const d = big ? 0.5 : 0.38; fx.after(d, () => { sfx('boom'); explosion(fx, t.x, t.y, PAL.fire, big ? 1.6 : 1.1); fx.shake(big ? 0.7 : 0.4); if (big) fx.flash('#ffb060', 0.35); }); return d; }
    case 'l_tam': { for (let i = 0; i < 12; i++) { const t = tgt[i % tgt.length], x = t.x + rr(-25, 25), y = t.y + rr(-14, 10); fx.after(i * 0.07, () => sfx('shoot')); orb(fx, S.x, S.y - 10, x, y - 8, '#ffb040', 0.35, { delay: i * 0.07, arc: rr(20, 70), pal: PAL.fire, r: 6 }); fx.after(i * 0.07 + 0.35, () => { explosion(fx, x, y - 8, PAL.fire, 0.7); if (i % 3 === 0) { sfx('boom'); fx.shake(0.3); } }); } return 0.6; }
    case 'inferno': case 'nova': case 'd_fire': { sfx('fire'); const m = c.mid ?? tgt[0]; if (name === 'd_fire' || name === 'nova') { const o = name === 'nova' ? src : m; for (let i = 0; i < 3; i++) fx.ring(o.x, o.y - 6, PAL.fire[1 + i], 6, name === 'nova' ? 180 : 60, 0.7, { delay: i * 0.1, w: 8 }); swirl(fx, m.x, m.y - 10, PAL.fire, 40, 0.7, 90, { up: 70, spin: 2.5 }); } else magicCircle(fx, m.x, m.y, '#ff7030', 50, 0.9); each((t, f) => { for (let i = 0; i < 26; i++) fx.p({ x: f.x + rr(-12, 12), y: f.y, vx: rr(-10, 10), vy: rr(-160, -60), life: rr(0.3, 0.7), s: rr(3, 6), c: pickc(PAL.fire), drag: 1.5 }); fx.glowAt(t.x, t.y, '#ff7020', 36, 0.6); }, 0.07, 0.2); fx.after(0.3, () => { sfx('boom'); fx.shake(0.4); fx.flash('#ff8030', 0.2); }); return 0.35; }
    case 'storm': case 's_storm': { const big = name === 's_storm'; sfx('thunder'); tgt.forEach((t, i) => { strike(fx, t.x, t.y - 4, '#ffe860', { delay: 0.1 + i * 0.1, w: big ? 4 : 2.5 }); if (big) strike(fx, t.x + 8, t.y, '#a0c0ff', { delay: 0.5 + i * 0.08, w: 3 }); }); if (big) for (let i = 0; i < 6; i++) strike(fx, M.x + rr(-70, 70), c.mid.y + rr(-30, 30), '#c0c0ff', { delay: i * 0.12 }); fx.after(0.1, () => { fx.flash('#ffffd0', big ? 0.5 : 0.25, 0.3); fx.shake(big ? 0.7 : 0.35); }); return 0.2; }
    case 'coil': case 'd_pile': { sfx('bolt'); const t = ch(tgt[0]); fx.add(0.5, (g, u) => { g._a = 1 - u; for (let i = 0; i < 4; i++) bolt(g, S.x, S.y, t.x + rr(-8, 8), t.y + rr(-8, 8), '#ffe860', 1.5, ((u * 20) | 0) + i * 31, 10); for (let i = 0; i < 5; i++) { const a = i * 1.256 + u * 4; bolt(g, t.x, t.y, t.x + Math.cos(a) * 34, t.y + Math.sin(a) * 22, '#a0c0ff', 1, i + ((u * 15) | 0), 5); } g._a = 1; }, { add: true }); fx.glowAt(t.x, t.y, '#ffe860', 40, 0.5); if (name === 'd_pile') { strike(fx, t.x, tgt[0].y, '#ffe860', { delay: 0.3, w: 5 }); fx.after(0.32, () => { fx.shake(0.8); sfx('thunder'); fx.ring(t.x, tgt[0].y, '#ffe860', 5, 60, 0.5, { w: 6 }); fx.flash('#ffffc0', 0.4); }); return 0.34; } return 0.15; }
    case 'tide': { sfx('wave'); wave(fx, src.x, M.x + dir * 90, (c.mid ?? tgt[0]).y - 14, 80, PAL.frost, 0.75); return 0.4; }
    case 'blizzard': case 's_rime': { const big = name === 's_rime'; sfx('blizzard'); const m = c.mid ?? tgt[0]; fx.add(big ? 1.4 : 0.9, null, { tick: () => { for (let i = 0; i < 6; i++) fx.p({ x: m.x - dir * 90 + rr(-30, 30), y: m.y + rr(-70, 30), vx: dir * rr(160, 260), vy: rr(10, 60), life: 0.7, s: rr(1, 3), c: pickc(PAL.frost), k: R() < 0.3 ? 'spark' : undefined }); } }); each((t, f) => { spikes(fx, f.x, f.y, big ? 9 : 5, PAL.frost, big ? 44 : 26, { r: 14 }); fx.glowAt(t.x, t.y, '#60b0ff', 34, 0.6); }, 0.08, 0.3); fx.after(big ? 1 : 0.65, () => { sfx('shatter'); each(t => fx.burst(t.x, t.y, 16, PAL.frost, { sp: 120, g: 200 })); if (big) fx.shake(0.5); }); return 0.45; }
    case 'quake': case 'd_quake': { const big = name === 'd_quake', m = c.mid ?? tgt[0]; sfx('quake'); fx.shake(big ? 1 : 0.6); for (let i = 0; i < (big ? 4 : 2); i++) fx.ring(m.x, m.y, '#e0c090', 6, big ? 110 : 50, 0.6, { delay: i * 0.12, w: 5 }); each((t, f) => { spikes(fx, f.x, f.y, 5, ['#e8d0b0', '#b89870', '#7a6048'], big ? 30 : 20, { r: 14 }); for (let i = 0; i < 14; i++) fx.p({ x: f.x + rr(-14, 14), y: f.y, vx: rr(-50, 50), vy: rr(-160, -60), g: 420, life: 0.7, s: rr(2, 4), s1: 2, c: pickc(['#8a7058', '#a08868', '#5a4838']), add: false }); }, 0.05); return 0.12; }
    case 'heal': case 'raise': case 'song': case 'steam': case 'd_hymn': case 'l_isolde': case 's_grove': {
      const P2 = name === 'song' || name === 'l_isolde' || name === 'd_hymn' ? ['#ffffff', '#ffd0f0', '#c0a0ff', '#ffe080'] : name === 'steam' ? ['#ffffff', '#e0f4ff', '#b0e0d0'] : name === 'raise' ? PAL.light : PAL.heal;
      sfx(name === 'song' || name === 'l_isolde' || name === 'd_hymn' ? 'song' : 'heal');
      const big = name === 'l_isolde' || name === 's_grove';
      if (big) { fx.flash(P2[1], 0.35, 0.8); magicCircle(fx, M.x, (c.mid ?? src).y, P2[2], 60, 1.4); }
      each((t, f) => { rise(fx, f.x, f.y - 4, P2, big ? 30 : 16); fx.ring(f.x, f.y, P2[2], 16, 4, 0.5); fx.glowAt(t.x, t.y, P2[2], 22, 0.6, { a: 0.6 }); if (name === 'raise' || big) pillar(fx, f.x, f.y, P2[2], 14, 160, 0.7); if (P2[1] === '#ffd0f0') notes(fx, t.x, t.y, P2, big ? 10 : 5); if (name === 'steam') for (let i = 0; i < 8; i++) fx.p({ x: f.x + rr(-8, 8), y: f.y - 4, vy: -30, vx: rr(-10, 10), life: 0.8, s: 3, s1: 8, c: '#ffffff', k: 'smoke', a: 0.3, add: false, soft: true }); }, 0.06);
      return 0.3;
    }
    case 'haste': case 'shell': case 'ward': case 'ascend': {
      const P2 = name === 'haste' ? PAL.haste : name === 'ascend' ? ['#ffffff', '#ffc0f0', '#ff70c0', '#ffa040'] : name === 'ward' ? ['#ffffff', '#e0d0ff', '#a080ff'] : ['#ffffff', '#c0e0ff', '#6090ff'];
      sfx(name === 'ascend' ? 'ascend' : 'buff');
      each((t, f) => { swirl(fx, f.x, f.y - 6, P2, 14, 0.5, 30, { up: 60, spin: 2 }); fx.ring(f.x, f.y, P2[2], 4, 20, 0.5); if (name === 'shell' || name === 'ward') fx.add(0.6, (g, u) => { g.globalAlpha = Math.sin(u * 3.14) * 0.7; g.strokeStyle = P2[1]; g.lineWidth = 1.5; g.beginPath(); for (let i = 0; i <= 6; i++) { const a = i * 1.0472 + u; g.lineTo(t.x + Math.cos(a) * 16, t.y + Math.sin(a) * 19); } g.stroke(); g.globalAlpha *= 0.3; g.fillStyle = P2[2]; g.fill(); }, { add: true }); if (name === 'haste') fx.add(0.6, (g, u) => { g.globalAlpha = 1 - u; g.strokeStyle = P2[1]; g.lineWidth = 1; g.beginPath(); g.arc(t.x, t.y - 22, 7, 0, 7); g.moveTo(t.x, t.y - 22); g.lineTo(t.x + Math.cos(u * 12) * 6, t.y - 22 + Math.sin(u * 12) * 6); g.stroke(); }, { add: true }); });
      if (name === 'ascend') { pillar(fx, src.x, src.y, '#ff80c0', 22, 200, 0.9); fx.flash('#ffc0e0', 0.35, 0.5); fx.after(0.3, () => fx.burst(S.x, S.y, 40, P2, { sp: 140 })); }
      return 0.3;
    }
    case 'filch': { const t = ch(tgt[0]); sfx('coin'); for (let i = 0; i < 8; i++) fx.p({ x: t.x, y: t.y, vx: rr(-60, 60), vy: rr(-120, -40), g: 300, life: 0.6, s: 2, s1: 2, c: '#ffd840', k: 'spark' }); slash(fx, t.x, t.y, 0.3, 12, '#ffe080', { w: 2 }); return 0.08; }
    case 'heave': case 'l_hob': { const big = name === 'l_hob', d = big ? 1.0 : 0.62, f = tgt[0]; if (big) { sfx('rocket'); pillar(fx, f.x, f.y, '#80d0ff', 20, 260, 0.5); } else sfx('throw'); fx.after(d, () => { sfx('quake'); fx.shake(big ? 1 : 0.6); fx.ring(f.x, f.y, '#ffe0b0', 6, big ? 90 : 46, 0.5, { w: 6 }); fx.burst(f.x, f.y, big ? 60 : 26, ['#ffffff', '#e0c8a0', '#a08868'], { sp: big ? 220 : 140, up: 50, g: 300, flat: 0.6 }); if (big) { fx.flash('#ffffff', 0.5); explosion(fx, f.x, f.y - 10, PAL.storm, 1.5); } }); return d; }
    case 'comet': case 'meteor': { const big = name === 'meteor'; sfx('rocket'); const n = big ? 7 : 3; for (let i = 0; i < n; i++) { const t = tgt[i % tgt.length]; meteor(fx, t.x + (i < tgt.length ? 0 : rr(-30, 30)), t.y - 6, i % 2 ? PAL.fire : ['#ffffff', '#ffd0a0', '#ff6040', '#a02040'], i * 0.1, big ? 1 : 0.9, i % 2 ? null : () => sfx('boom')); } return 0.45; }
    case 'd_anti': { const t = ch(tgt[0]); sfx('charge'); orb(fx, t.x - 50, t.y - 30, t.x, t.y, '#ff7030', 0.4, { pal: PAL.fire, r: 10, arc: 20 }); orb(fx, t.x + 50, t.y - 30, t.x, t.y, '#50b0ff', 0.4, { pal: PAL.frost, r: 10, arc: -20 }); fx.after(0.4, () => { sfx('dark'); sfx('boom'); fx.add(0.6, (g, u) => { g.globalAlpha = 1 - u; g.fillStyle = '#10001c'; g.beginPath(); g.arc(t.x, t.y, 30 * easeOut(u), 0, 7); g.fill(); }); fx.ring(t.x, t.y, '#c080ff', 5, 60, 0.6, { flat: 1, w: 6 }); fx.burst(t.x, t.y, 50, [...PAL.shadow, '#ff8040', '#60c0ff'], { sp: 180 }); fx.shake(0.6); }); return 0.42; }
    case 'd_aurora': case 's_aurenne': case 'trinity': {
      const m = c.mid ?? tgt[0], cols = name === 's_aurenne' ? ['#fff0c0', '#ffd080', '#ffb0a0'] : ['#ff80c0', '#80ffd0', '#80b0ff', '#ffe080'];
      sfx('holy'); magicCircle(fx, m.x, m.y, cols[0], 70, 1.3); magicCircle(fx, src.x, src.y, cols[1], 40, 1.3);
      fx.add(1.2, (g, u) => { for (let i = 0; i < 6; i++) { g.globalAlpha = Math.sin(u * 3.14) * 0.16; g.fillStyle = cols[i % cols.length]; g.beginPath(); for (let x = -120; x <= 120; x += 8) g.lineTo(m.x + x, m.y - 90 + i * 9 + Math.sin(x / 30 + u * 6 + i) * 12); for (let x = 120; x >= -120; x -= 8) g.lineTo(m.x + x, m.y - 60 + i * 9 + Math.sin(x / 24 + u * 5 + i) * 10); g.fill(); } }, { add: true });
      if (name === 'trinity') { const P3 = [0, 1, 2].map(i => ({ x: m.x + Math.cos(i * 2.094 - 1.57) * 60, y: m.y - 20 + Math.sin(i * 2.094 - 1.57) * 44 })); P3.forEach((q, i) => { const n = P3[(i + 1) % 3]; beam(fx, q.x, q.y, n.x, n.y, ['#ff8060', '#60e0ff', '#ffe060'][i], 5, 0.9, { delay: i * 0.12 }); pillar(fx, q.x, q.y + 20, '#ffffff', 8, 200, 0.6, { delay: i * 0.12 }); }); }
      if (name === 's_aurenne') wings(fx, m.x, m.y - 60, 1.6);
      each((t, f) => { pillar(fx, f.x, f.y, pickc(cols), 22, 240, 0.7); fx.burst(t.x, t.y, 24, cols, { sp: 140, k: 'spark' }); }, 0.08, 0.55);
      fx.after(0.55, () => { sfx('boom'); fx.flash(cols[0], 0.45, 0.6); fx.shake(0.7); });
      return 0.6;
    }
    case 's_ember': { const m = c.mid; sfx('fire'); fx.add(1.2, null, { tick: (dt, u) => { for (let i = 0; i < 8; i++) fx.p({ x: m.x + rr(-80, 80), y: m.y + rr(-10, 30), vy: rr(-200, -80), vx: rr(-20, 20), life: rr(0.4, 0.9), s: rr(3, 7), c: pickc(PAL.fire), drag: 1 }); } }); for (let i = 0; i < 6; i++) fx.after(0.3 + i * 0.1, () => explosion(fx, m.x + rr(-50, 50), m.y + rr(-30, 20), PAL.fire, 1)); fx.after(0.4, () => { sfx('boom'); fx.flash('#ff9040', 0.45, 0.6); fx.shake(0.7); }); return 0.5; }
    case 's_dusk': case 'finale': case 'discord': {
      const m = c.mid ?? tgt[0], big = name !== 'discord'; sfx(name === 'discord' ? 'discord' : 'dark');
      if (name === 'discord') { for (let i = 0; i < 5; i++) fx.ring(S.x, S.y, i % 2 ? '#ff60c0' : '#60ffa0', 5, 150, 0.7, { delay: i * 0.08, w: 3, flat: 0.7 }); notes(fx, M.x, M.y, ['#ff60c0', '#60ffa0', '#ffe060'], 14); return 0.4; }
      fx.add(1.3, (g, u) => { const k = Math.sin(Math.min(1, u) * 3.14); g.globalAlpha = 0.85 * Math.min(1, k * 2); g.fillStyle = '#07000e'; g.beginPath(); g.arc(M.x, M.y - 20, 46 * k, 0, 7); g.fill(); g.strokeStyle = name === 'finale' ? '#ff4080' : '#c090ff'; g.lineWidth = 3; g.stroke(); });
      swirl(fx, M.x, M.y - 20, name === 'finale' ? ['#ff4080', '#ffe060', '#60ffa0', '#c080ff'] : PAL.shadow, 70, 1, 120, { inward: 1, up: 0, spin: 2 });
      if (name === 'finale') for (let i = 0; i < 8; i++) fx.after(0.2 + i * 0.08, () => { const a = i * 0.785; beam(fx, M.x + Math.cos(a) * 160, M.y + Math.sin(a) * 120, M.x, M.y - 20, pickc(['#ff4080', '#ffe060', '#60ffa0']), 5, 0.4); });
      fx.after(0.8, () => { sfx('boom'); fx.flash('#c090ff', 0.5, 0.5); fx.shake(0.9); fx.burst(M.x, M.y - 20, 70, PAL.shadow, { sp: 240, life: 0.8 }); if (big) fx.ring(m.x, m.y, '#c090ff', 10, 140, 0.6, { w: 8 }); });
      return 0.82;
    }
    case 'spores': { sfx('poison'); each(t => { for (let i = 0; i < 16; i++) fx.p({ x: t.x + rr(-16, 16), y: t.y + rr(-10, 14), vx: rr(-15, 15), vy: rr(-25, -5), life: rr(0.6, 1.1), s: 3, s1: 7, c: pickc(PAL.poison), k: 'smoke', a: 0.35, add: false, soft: true }); }); return 0.3; }
    case 'needles': { sfx('shoot'); each(t => { for (let i = 0; i < 5; i++) orb(fx, S.x + rr(-10, 10), S.y - 20 + rr(-10, 10), t.x + rr(-6, 6), t.y + rr(-6, 6), '#ff8060', 0.25, { delay: i * 0.04, r: 4, arc: rr(-10, 30), trail: 1 }); }, 0.03); return 0.3; }
  }
  // fallback
  sfx('hit'); fx.burst(M.x, M.y, 16, pal, { sp: 100 }); return 0.1;
}
function wings(fx, x, y, dur) {
  fx.add(dur, (g, u) => {
    const k = easeOut(Math.min(1, u * 3)), a = u > 0.7 ? (1 - u) / 0.3 : 1;
    for (const d of [-1, 1]) for (let i = 0; i < 9; i++) {
      const ang = -1.3 + i * 0.24 + Math.sin(u * 8) * 0.08, L = (70 - i * 5) * k;
      g.globalAlpha = a * 0.5; g.strokeStyle = i % 2 ? '#fff0c0' : '#ffc860'; g.lineWidth = 5 - i * 0.3; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x + d * 4, y); g.quadraticCurveTo(x + d * Math.cos(ang - 0.4) * L * 0.6, y + Math.sin(ang - 0.4) * L * 0.6, x + d * Math.cos(ang) * L, y + Math.sin(ang) * L); g.stroke();
    }
  }, { add: true });
}
export { bolt, wings, slash, pillar, orb, beam, explosion, swirl, rise, magicCircle, notes, strike };
