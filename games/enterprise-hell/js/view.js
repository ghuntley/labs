// Canvas renderer for the tower: camera, lighting, actors, effects and in-world prompts.
import { T, FEEL } from './tuning.js';
import { W, FH, FLOORS, EXEC, LOBBY, BASE, LIFT_X, SPOT, floorY, floorDept, floorTitle, FLOOR_NAMES, route } from './building.js';
import { DEPTS, SAAS } from './content.js';
import { makeRng } from './rng.js';
import { INK, lookFor, drawPerson, shade, mix } from './people.js';
import { paintFloor, paintFront, THEMES, themeOf, FEET, TOP, box, circ, poly, line, text, desk, chair, mammoth, windowsOf, RACKS, FURNACE, DISPLAY, SANS, MONO } from './art.js';
import { drawIcon } from './icons.js';
import { tier, clamp } from './sim.js';

const H = FH * FLOORS;
const fy = f => floorY(f) + FEET;
const ease = u => 1 - (1 - u) ** 3;
const SKY = [[0, '#8ec9f0', '#ffe2b8'], [0.35, '#4aa3e8', '#cdeeff'], [0.7, '#5b8fd6', '#ffe0a8'], [0.88, '#6a5aa8', '#ff9e6b'], [1, '#2c2a5e', '#e8705a']];
function skyAt(u) { for (let i = 1; i < SKY.length; i++) if (u <= SKY[i][0]) { const [a, A1, A2] = SKY[i - 1], [b, B1, B2] = SKY[i], k = (u - a) / (b - a); return [mix(A1, B1, k), mix(A2, B2, k)]; } return SKY[4].slice(1); }
const GAIN = { impact: ['#ffcf3f', 'Impact', 'bolt'], vis: ['#7fd4ff', 'Visibility', 'eye'], standing: ['#8ee08e', 'Security', 'shield'], energy: ['#ffab5e', 'Energy', 'cup'], favors: ['#ff9ecb', 'Favor', 'hand2'] };

export const npcLook = n => lookFor(n.look, { role: n.role, kind: DEPTS[n.dept]?.id, color: DEPTS[n.dept]?.color });
export const playerLook = s => lookFor(s.look, { role: 'player', rank: s.rank, kind: s.start === 3 ? 'hoodie' : '' });

export class View {
  constructor(canvas) {
    this.cv = canvas; this.c = canvas.getContext('2d');
    this.opts = { shake: 1, flash: 1, motion: 1, text: 1, hints: true, hud: true };
    this.floors = []; this.cam = { x: W / 2, y: H / 2, z: 0.6 }; this.camOverride = null;
    this.inset = { l: 0, r: 0, t: 0, b: 0 };
    this.reset();
    const r = makeRng(42);
    this.city = [0, 1, 2].map(l => Array.from({ length: 46 }, (_, i) => ({ x: -1800 + i * 130 + r.range(-30, 30), w: r.range(80, 150), h: r.range(200, 900) * (1 - l * 0.22), k: r.int(0, 3), ant: r.chance(0.25) })));
    this.clouds = Array.from({ length: 14 }, () => ({ x: r.range(-1500, 3500), y: r.range(-500, 900), s: r.range(0.7, 1.8), v: r.range(4, 14) }));
    this.extras = Array.from({ length: FLOORS }, (_, f) => Array.from({ length: f === EXEC ? 0 : f === BASE ? 1 : 2 }, (_, i) => ({ x: (f === BASE ? [490] : [345, 480])[i] + r.range(-6, 6), look: lookFor(900 + f * 10 + i, { kind: DEPTS[floorDept(f)]?.id ?? 'sales', color: DEPTS[floorDept(f)]?.color ?? '#c98f62' }), ph: r.f() * 9 })));
  }
  reset() { this.parts = []; this.floaters = []; this.bubbles = []; this.trauma = 0; this.time = 0; this.anim = new Map(); this.squash = 0; this.sqv = 0; this.look = 0; this.flashA = 0; this.flashC = '#fff'; this.rng = makeRng(99); this.snap = true; this.moodT = 0; this.mood = null; this.overview = false; this.kick = 0; this.decals = []; this.stop = 0; this.celebrate = 0; }
  bind(w) { this.w = w; this.reset(); }
  resize(w, h, dpr) {
    this.W = w; this.H = h; this.dpr = dpr;
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    const want = this.forceScale ?? clamp(Math.round(this.baseZoom() * dpr * 4) / 4, 0.75, 1.5);
    if (want !== this.fscale) { this.fscale = want; this.floors = []; }
  }
  baseZoom() {
    const w = this.W, h = this.H;
    // about two and a half floors on desktop; never fewer than ~600 units across on a phone
    if (h < 500 && w > h) return clamp(h / (FH * 1.75), 0.6, 1.2);
    if (w < 600) return clamp(w / 580, 0.5, 1);
    return clamp(Math.min(h / (FH * 2.55), w / 1250), 0.5, 1.9);
  }
  floorImg(f) { return (this.floors[f] ??= paintFloor(f, this.fscale)); }
  toWorld(sx, sy) { const { x, y, z } = this.cam, [cx, cy] = this.center(); return { x: (sx - cx) / z + x, y: (sy - cy) / z + y }; }
  toScreen(x, y) { const [cx, cy] = this.center(); return [(x - this.cam.x) * this.cam.z + cx, (y - this.cam.y) * this.cam.z + cy]; }
  center() { const i = this.inset; return [i.l + (this.W - i.l - i.r) / 2, i.t + (this.H - i.t - i.b) / 2]; }
  pick(sx, sy) {
    const p = this.toWorld(sx, sy), f = FLOORS - 1 - Math.floor(p.y / FH);
    if (f < 0 || f >= FLOORS || p.x < 0 || p.x > W) return null;
    return { f, x: p.x, y: p.y - floorY(f) };
  }

  // ---------- effects ----------
  shake(a) { if (FEEL.shake) this.trauma = Math.min(1, this.trauma + a); }
  burst(x, y, n, o = {}) {
    if (!FEEL.particles) return; const r = this.rng;
    for (let i = 0; i < n; i++) {
      if (this.parts.length > 500) this.parts.shift();
      const a = (o.a ?? -Math.PI / 2) + r.range(-1, 1) * (o.spread ?? Math.PI), v = r.range(0.4, 1) * (o.v ?? 300);
      this.parts.push({ x: x + r.range(-1, 1) * (o.jit ?? 0), y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: o.g ?? 700, life: 0, max: r.range(0.6, 1) * (o.life ?? 0.7), size: r.range(0.6, 1.3) * (o.size ?? 6), col: Array.isArray(o.col) ? r.pick(o.col) : o.col ?? '#fff', k: o.k ?? 'dot', rot: r.f() * 6, vr: r.range(-10, 10), drag: o.drag ?? 1.5 });
    }
  }
  float(x, y, s, col = '#fff', o = {}) {
    const size = o.size ?? 22, hgt = (size + (o.sub ? 18 : 0)) * 1.25 * Math.min(this.ui, 1.4);
    // push older floaters up out of the way
    let ceil = y - hgt / 2;
    for (const f of this.floaters.filter(f => Math.abs(f.x - x) < 170 && Math.abs(f.y - y) < 260).sort((p, q) => q.y - p.y)) { if (f.y + f.h / 2 > ceil) f.y = ceil - f.h / 2; ceil = f.y - f.h / 2; }
    const yy = y;
    this.floaters.push({ x, y: yy, h: hgt, s, sub: o.sub, col, life: 0, max: o.max ?? 1.4, size, icon: o.icon });
    if (this.floaters.length > 8) this.floaters.shift();
  }
  bubble(key, s, o = {}) { this.bubbles = this.bubbles.filter(b => b.key !== key); this.bubbles.push({ key, s, life: 0, max: o.max ?? clamp(1.6 + s.length * 0.05, 2.2, 4.5), tone: o.tone }); if (this.bubbles.length > 4) this.bubbles.shift(); }
  confetti(x, y, n = 80) { this.burst(x, y, n, { col: ['#ffcf3f', '#ff5d73', '#3fb8af', '#6c8cff', '#ffffff', '#7cc35a'], v: 750, spread: 1.1, g: 600, life: 2.2, size: 8, k: 'conf', drag: 2.2 }); }

  on(e) {
    const w = this.w, p = w.s.p, X = p.x, Y = fy(p.f), head = Y - 150;
    switch (e.type) {
      case 'dash': this.burst(X, Y - 6, 10, { a: e.dir > 0 ? Math.PI : 0, spread: 0.5, v: 260, g: -50, col: '#fff8', size: 9, life: 0.45, k: 'puff' }); this.sqv -= 3; break;
      case 'bump': this.shake(0.15); this.sqv += 3; break;
      case 'arrive': this.sqv += 2.5; this.burst(X, Y - 4, 5, { spread: 1.5, v: 120, g: 0, col: '#fff6', size: 7, life: 0.4, k: 'puff' }); break;
      case 'gain': { const g = GAIN[e.kind]; if (!g) break; const neg = e.v < 0; this.float(X, head, `${neg ? '−' : '+'}${Math.abs(e.v)} ${g[1]}`, neg ? '#ff6b6b' : g[0], { icon: g[2], size: Math.abs(e.v) >= 25 ? 26 : 21, sub: e.why && (neg || (Math.abs(e.v) >= 8 && !/^Shipped/.test(e.why))) ? e.why : null }); if (neg) { this.mood = 'sad'; this.moodT = 1.2; } break; }
      case 'aff': this.float(e.x, fy(e.f) - 150, `${e.v > 0 ? '+' : '−'}${Math.abs(e.v)}`, e.v > 0 ? '#ff8fb8' : '#ff6b6b', { icon: 'heart' }); if (e.v > 0) this.burst(e.x, fy(e.f) - 120, 5, { col: '#ff6b9a', k: 'heart', v: 160, spread: 0.8, g: -60, size: 9, life: 0.9 }); break;
      case 'tier': { const n = w.npc(e.id); if (n) { this.burst(n.x, fy(n.f) - 90, 16, { col: ['#ff6b9a', '#ffc2d6'], k: 'heart', v: 320, g: 100, size: 11, life: 1.2 }); } break; }
      case 'speak': this.bubble(e.peer ? `p${e.peer}` : e.id, e.text); break;
      case 'hit': this.burst(X + 50, Y - 80, e.perfect ? 12 : 6, { col: e.perfect ? ['#ffcf3f', '#fff'] : ['#8fd3ff', '#fff'], v: 280, spread: 1.2, size: 5, k: 'spark' }); this.float(X + 40, Y - 130, e.perfect ? 'PERFECT' : ['</>', '+1', '✓', 'SENT', 'LGTM', '{ }'][e.combo % 6], e.perfect ? '#ffcf3f' : '#bfe9ff', { size: e.perfect ? 22 : 16, max: 0.7 }); this.kick = 1; if (e.perfect && FEEL.hitStop) this.stop = T.hitStopSec * 0.6; break;
      case 'miss': this.float(X + 30, Y - 130, 'typo', '#ff8a8a', { size: 16, max: 0.6 }); this.shake(0.12); break;
      case 'flow': this.float(X, head - 20, 'IN THE ZONE!', '#ff9f1c', { size: 32, max: 1.6 }); this.burst(X, Y - 60, 30, { col: ['#ff9f1c', '#ffcf3f', '#ff5d3b'], v: 420, size: 8 }); break;
      case 'built': this.burst(X, Y - 80, 26, { col: ['#8ee08e', '#fff', '#ffcf3f'], v: 420, size: 7, k: 'conf', life: 1.2 }); this.float(X, head - 10, 'BUILD COMPLETE', '#8ee08e', { size: 26 }); this.mood = 'happy'; this.moodT = 1.5; break;
      case 'data': { const col = DEPTS[e.dept].color; this.burst(X, Y - 70, 22, { col: [col, '#fff', '#ffe066'], v: 380, size: 7, k: 'conf', life: 1 }); this.float(X, head, 'DATA ACQUIRED', '#fff', { size: 24, icon: 'key' }); this.sqv -= 3; break; }
      case 'learn': if (e.why !== 'memory' && e.why !== 'peer') this.float(X, head, `It’s in ${DEPTS[e.dept].name}!`, '#ffe066', { size: 22, icon: 'doc' }); break;
      case 'shipped': this.confetti(X, Y - 100, 50 + e.size * 30); this.float(X, head - 40, e.late ? 'SHIPPED (LATE)' : e.early ? 'SHIPPED EARLY!' : 'SHIPPED!', e.late ? '#ffd0a0' : '#8ee08e', { size: 38, max: 1.8 }); this.mood = 'cheer'; this.moodT = 1.1; this.shake(0.25); this.sqv -= 4; break;
      case 'promoted': this.confetti(X, Y - 100, 160); this.confetti(X - 200, Y - 60, 60); this.confetti(X + 200, Y - 60, 60); this.celebrate = 2.5; this.flash('#fff3c4', 0.5); this.shake(0.4); break;
      case 'wrong': this.float(X, head, 'WRONG DOCS!', '#ff6b6b', { size: 30, icon: 'x' }); this.shake(0.35); this.mood = 'shock'; this.moodT = 1.5; break;
      case 'denied': case 'refuse': this.mood = this.mood ?? 'angry'; this.moodT = Math.max(this.moodT, 0.6); break;
      case 'caught': case 'caughtTyping': this.shake(0.4); this.flash('#ff3b3b', 0.25); this.mood = 'shock'; this.moodT = 1.5; if (e.text) this.bubble(0, e.text); break;
      case 'cancelled': this.shake(0.9); this.flash('#ff4b2b', 0.45); this.burst(X, Y - 90, 70, { col: ['#ffffff', '#f1ead8', '#ffe066'], v: 800, g: 250, drag: 3, life: 2.4, size: 11, k: 'paper' }); this.burst(X, Y - 60, 24, { col: ['#ff7b2b', '#ffcf3f', '#ff3b2b'], v: 400, g: -200, size: 14, k: 'puff', life: 0.9 }); this.mood = 'shock'; this.moodT = 2.5; if (FEEL.hitStop) this.stop = 0.12; for (let i = 0; i < 8; i++) this.decals.push({ x: X + this.rng.range(-220, 220), f: p.f, r: this.rng.range(-1, 1), life: 0 }); if (this.decals.length > 40) this.decals.splice(0, 8); break;
      case 'page': this.burst(e.x, fy(e.f) - 50, 8, { col: '#fff', v: 200, size: 5 }); this.float(e.x, fy(e.f) - 110, `+${Math.max(1, e.v)}`, '#ffcf3f', { size: 18, max: 0.8, icon: 'bolt' }); break;
      case 'pour': case 'drink': this.burst(X + 15, Y - 80, 6, { col: '#fff', v: 80, g: -120, spread: 0.4, size: 6, k: 'puff' }); break;
      case 'vendorOut': this.burst(e.x, fy(e.f) - 60, 26, { col: ['#cfd6e6', '#fff', '#9fb4ff'], v: 300, g: -50, size: 16, k: 'puff', life: 0.8 }); this.float(e.x, fy(e.f) - 160, 'VENDOR NEUTRALISED', '#8ee08e', { size: 26, max: 1.8 }); break;
      case 'dodged': this.float(X, head, 'DODGED!', '#7fd4ff', { size: 24 }); break;
      case 'ambushWarn': this.bubble(e.id, e.text, { tone: 'warn', max: 1.2 }); break;
      case 'buzz': this.burst(X, Y - 120, 10, { col: ['#7fd4ff', '#fff'], v: 260, size: 6, k: 'spark' }); break;
      case 'fixed': case 'signed': case 'verified': case 'fetch': case 'handover': case 'favorDone': case 'covered': this.burst(X, Y - 90, 14, { col: ['#8ee08e', '#fff'], v: 280, size: 6 }); this.float(X, head, { fixed: 'DOCS FIXED', signed: 'APPROVED', verified: 'DOCS CHECK OUT', fetch: 'GOT IT', handover: 'KNOWLEDGE TRANSFER', favorDone: 'FAVOR DONE', covered: 'COVERED' }[e.type], '#8ee08e', { size: 22, icon: 'check' }); break;
      case 'saved': this.burst(X, Y - 90, 24, { col: ['#ff6b9a', '#8ee08e', '#fff'], k: 'heart', v: 320, g: 100, size: 11, life: 1.2 }); this.float(X, head - 20, 'JOB SAVED!', '#8ee08e', { size: 28 }); break;
      case 'ticket': this.float(X, head, 'TICKET RAISED', '#cfd6e6', { size: 20, icon: 'ticket' }); break;
      case 'party': for (let i = 0; i < 5; i++) this.confetti(X + (i - 2) * 220, Y - 200, 40); break;
      case 'assist': case 'unblocked': case 'kudos': this.burst(X, Y - 90, 18, { col: ['#c3a6ff', '#fff', '#7fd4ff'], v: 320, size: 7, k: 'spark' }); break;
      case 'helpInc': this.burst(e.x, fy(e.f) - 60, 10, { col: ['#bfe9ff', '#fff'], v: 300, size: 7 }); this.kick = 1; break;
      case 'fired': { const n = w.npc(e.id); if (n) this.bubble(n.id, e.quit ? 'I quit!' : 'I’ve been… let go.', { tone: 'sad', max: 3.5 }); break; }
    }
  }
  flash(col, a) { this.flashC = col; this.flashA = a; }

  // ---------- per frame ----------
  update(dt) {
    const w = this.w; if (!w) return;
    this.time += dt; this.kick = Math.max(0, this.kick - dt * 5);
    this.trauma = Math.max(0, this.trauma - T.shakeDecayPerSec * dt); this.flashA = Math.max(0, this.flashA - dt * 1.8);
    if ((this.moodT -= dt) <= 0) this.mood = null; this.celebrate -= dt;
    this.sqv += (-this.squash * 260 - this.sqv * 16) * dt; this.squash = clamp(this.squash + this.sqv * dt, -0.25, 0.25);
    for (const p of this.parts) { p.life += dt; p.vy += p.g * dt; const d = Math.exp(-p.drag * dt); p.vx *= d; if (p.k === 'conf' || p.k === 'paper' || p.k === 'puff') p.vy *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; }
    this.parts = this.parts.filter(p => p.life < p.max);
    for (const f of this.floaters) { f.life += dt; f.y -= 34 * dt; }
    this.floaters = this.floaters.filter(f => f.life < f.max);
    for (const b of this.bubbles) b.life += dt; this.bubbles = this.bubbles.filter(b => b.life < b.max);
    for (const d of this.decals) d.life += dt;
    // walk cycles
    const stepA = (k, x, f) => { let a = this.anim.get(k); if (!a) this.anim.set(k, (a = { x, f, ph: 0, v: 0 })); const d = a.f === f ? x - a.x : 0; a.v += ((Math.abs(d) / Math.max(dt, 1e-3)) - a.v) * (1 - Math.exp(-18 * dt)); a.ph += Math.abs(d) * 0.045; a.x = x; a.f = f; return a; };
    const pa = stepA(0, w.s.p.x, w.s.p.f);
    this.stepAcc = (this.stepAcc ?? 0) + pa.v * dt; if (this.stepAcc > 150 && !w.travel) { this.stepAcc = 0; this.burst(w.s.p.x, fy(w.s.p.f) - 3, 1, { v: 40, g: -20, col: '#ffffff55', size: 6, life: 0.35, k: 'puff' }); }
    for (const n of w.s.npcs) stepA(n.id, n.x, n.f);
    for (const p of w.peers) stepA(`p${p.id}`, p.x, p.f);
    if (w.s.vendor) { const v = w.vendorPos(); stepA('v', v.x, v.f); }
    if (w.work?.flow > 0 && this.rng.f() < 0.5) this.burst(w.s.p.x + this.rng.range(-25, 25), fy(w.s.p.f) - 40, 1, { v: 160, spread: 0.3, g: -100, col: ['#ff9f1c', '#ffcf3f'], size: 7, life: 0.6, k: 'puff' });
    this.camera(dt);
  }
  camera(dt) {
    const w = this.w, p = w.s.p;
    let z = this.baseZoom(), tx, ty;
    const vw = this.W - this.inset.l - this.inset.r, vh = this.H - this.inset.t - this.inset.b;
    if (this.camOverride) { const o = this.camOverride; tx = o.x ?? p.x; ty = o.y ?? fy(w.pf) - 110; z = o.z ?? z; if (o.follow !== false && o.x == null) tx = p.x + (o.dx ?? 0); }
    else if (this.overview) { z = Math.min(vw / (W + 80), vh / (H + 80)); tx = W / 2; ty = H / 2; }
    else {
      if ((w.mode === 'meet' || w.mode === 'work') && this.opts.motion) z *= 1.12;
      const wantLook = FEEL.lookAhead && Math.abs(w.vx) > 50 ? Math.sign(w.vx) * T.camLookAheadU * Math.min(1, vw / z / 1400) : this.look * 0.98;
      this.look += (wantLook - this.look) * (1 - Math.exp(-2.5 * dt));
      const dock = this.dockH ?? 0;
      tx = p.x + this.look + (w.mode === 'meet' && p.f !== LOBBY ? -110 : 0); ty = fy(w.pf) - 105 + dock / z / 2;
      const hw = vw / z / 2, hh = vh / z / 2, m = 60;
      tx = hw * 2 > W + m * 2 ? W / 2 : clamp(tx, hw - m, W - hw + m);
      ty = hh * 2 > H + 200 ? H / 2 : clamp(ty, hh - 150, Math.max(hh - 150, H - hh + 40 + Math.max(dock, this.footH ?? 0) / z));
    }
    const k = this.snap || this.camOverride?.snap ? 1 : 1 - Math.exp(-(this.camOverride?.k ?? T.camLerp) * dt);
    this.cam.x += (tx - this.cam.x) * k; this.cam.y += (ty - this.cam.y) * k; this.cam.z += (z - this.cam.z) * (this.snap ? 1 : Math.min(1, k * 0.8 + (this.camOverride?.snap ? 1 : 0)));
    this.snap = false;
  }

  draw() {
    const c = this.c, w = this.w; if (!w) return;
    const d = this.dpr, s = w.s;
    c.setTransform(d, 0, 0, d, 0, 0); c.globalAlpha = 1;
    const u = clamp(s.t / T.dayMin, 0, 1);
    const [s1, s2] = skyAt(this.skyU ?? u);
    const g = c.createLinearGradient(0, 0, 0, this.H); g.addColorStop(0, s1); g.addColorStop(1, s2); c.fillStyle = g; c.fillRect(0, 0, this.W, this.H);
    const [cx, cy] = this.center(), z = this.cam.z;
    const tr = this.trauma * this.trauma * this.opts.shake * T.shakeMaxU, tt = this.time * 40;
    const ox = (Math.sin(tt) + Math.sin(tt * 1.7)) * 0.5 * tr, oy = (Math.cos(tt * 1.3) + Math.sin(tt * 2.1)) * 0.5 * tr;
    this.drawSky(c, u, s1, s2);
    c.save(); c.translate(cx + ox, cy + oy); if (tr > 0.1) c.rotate(Math.sin(tt * 0.7) * 0.012 * this.trauma * this.opts.shake); c.scale(z, z); c.translate(-this.cam.x, -this.cam.y);
    const x0 = this.cam.x - cx / z - 50, x1 = this.cam.x + (this.W - cx) / z + 50, y0 = this.cam.y - cy / z - 50, y1 = this.cam.y + (this.H - cy) / z + 50;
    this.vis = { x0, x1, y0, y1 };
    this.drawShell(c, u);
    const goal = this.opts.hud && s.phase === 'play' && !w.dialog ? w.focusGoal() : null; this.goal = goal;
    for (let f = 0; f < FLOORS; f++) { const top = floorY(f); if (top > y1 || top + FH < y0) continue; this.drawFloor(c, f, u); }
    this.drawCabin(c);
    // actors riding between floors
    if (w.travel) this.drawPlayer(c);
    this.drawParts(c);
    if (this.opts.hud || this.opts.chatter) this.drawOverlay(c);
    c.restore();
    // grade: warm at dusk, plus a vignette
    if (u > 0.7) { c.fillStyle = `rgba(255,120,60,${(u - 0.7) * 0.22})`; c.fillRect(0, 0, this.W, this.H); }
    if (w.s.vendor && this.opts.hud) { const a = 0.16 + Math.sin(this.time * 5) * 0.06 * this.opts.flash; const vg = c.createRadialGradient(this.W / 2, this.H / 2, this.H * 0.45, this.W / 2, this.H / 2, this.H); vg.addColorStop(0, '#ff2a0000'); vg.addColorStop(1, `rgba(255,40,20,${a + 0.1})`); c.fillStyle = vg; c.fillRect(0, 0, this.W, this.H); }
    if (!this.vig || this.vigK !== `${this.W}x${this.H}`) { this.vigK = `${this.W}x${this.H}`; this.vig = c.createRadialGradient(this.W / 2, this.H / 2, Math.min(this.W, this.H) * 0.5, this.W / 2, this.H / 2, Math.max(this.W, this.H) * 0.75); this.vig.addColorStop(0, '#1a0f2a00'); this.vig.addColorStop(1, '#1a0f2a66'); }
    c.fillStyle = this.vig; c.fillRect(0, 0, this.W, this.H);
    if (this.flashA > 0 && this.opts.flash > 0) { c.globalAlpha = this.flashA * this.opts.flash; c.fillStyle = this.flashC; c.fillRect(0, 0, this.W, this.H); c.globalAlpha = 1; }
    if (this.opts.hud) this.drawEdge(c);
    if (this.overlay) { c.save(); this.overlay(c, this); c.restore(); }
  }
  drawSky(c, u, s1, s2) {
    const z = this.cam.z, [cx, cy] = this.center(), su = this.skyU ?? u;
    // sun travels across the day
    const sx = this.W * (0.15 + su * 0.7), sy = this.H * (0.55 - Math.sin(su * Math.PI) * 0.42);
    const sg = c.createRadialGradient(sx, sy, 10, sx, sy, 260); sg.addColorStop(0, '#fff6d8cc'); sg.addColorStop(1, '#fff6d800'); c.fillStyle = sg; c.fillRect(sx - 260, sy - 260, 520, 520);
    circ(c, sx, sy, 38, su > 0.8 ? '#ffd29a' : '#fff8e0');
    const ground = cy + (floorY(LOBBY) + FH - this.cam.y) * z;
    c.fillStyle = '#ffffffaa';
    for (const k of this.clouds) { const px = (((k.x + this.time * k.v * this.opts.motion - this.cam.x * 0.1) % 4000) + 4000) % 4000 - 1000, x = px * 0.6 * Math.max(z, 0.5) , y = cy + (k.y - this.cam.y) * 0.25 * z + 100; if (x < -300 || x > this.W + 300) continue; const s = k.s * Math.max(0.5, z); c.globalAlpha = 0.75; c.beginPath(); c.arc(x, y, 30 * s, 0, 7); c.arc(x + 36 * s, y - 14 * s, 38 * s, 0, 7); c.arc(x + 78 * s, y, 28 * s, 0, 7); c.rect(x, y, 78 * s, 28 * s); c.fill(); }
    c.globalAlpha = 1;
    const cols = [mix(s2, s1, 0.55), mix(mix(s2, s1, 0.5), '#4a4a7a', 0.35), mix(mix(s2, s1, 0.4), '#2e2c50', 0.6)];
    this.city.forEach((layer, l) => {
      const par = 0.15 + l * 0.15, zz = Math.max(0.35, z) * (0.6 + l * 0.15);
      c.fillStyle = cols[l];
      for (const b of layer) { const x = cx + (b.x - this.cam.x * par + 600) * zz - 300, bw = b.w * zz, bh = b.h * zz * 1.3; if (x > this.W || x + bw < 0) continue; const top = ground - bh + 40; c.fillRect(x, top, bw, bh + 400); if (b.k === 1) c.fillRect(x + bw * 0.2, top - 20 * zz, bw * 0.6, 30 * zz); if (b.k === 2) { c.beginPath(); c.moveTo(x, top); c.lineTo(x + bw / 2, top - 50 * zz); c.lineTo(x + bw, top); c.fill(); } if (b.ant) c.fillRect(x + bw / 2 - 2, top - 70 * zz, 4, 80 * zz);
        if (l === 2) { c.fillStyle = su > 0.75 ? '#ffd98a99' : '#ffffff22'; for (let r = 0, yy = top + 14; yy < Math.min(ground, this.H); r++, yy += 26 * zz) for (let q = 0, xx = x + 8; xx < x + bw - 12; q++, xx += 20 * zz) if (((b.x * 7 + q * 5 + r * 11) | 0) % 3) c.fillRect(xx, yy, 9 * zz, 12 * zz); c.fillStyle = cols[l]; } }
    });
  }
  drawShell(c, u) {
    const gy = floorY(LOBBY) + FH;
    // earth
    const L = this.vis.x0 - 100, R = this.vis.x1 + 100;
    if (this.vis.y1 > gy) {
      c.fillStyle = '#4a3340'; c.fillRect(L, gy, R - L, 1200);
      const g = c.createLinearGradient(0, gy, 0, H + 300); g.addColorStop(0, '#5b3d45'); g.addColorStop(0.6, '#3a1f2e'); g.addColorStop(1, '#7a1f1f'); c.fillStyle = g; c.fillRect(L, gy, R - L, 1400);
      c.fillStyle = '#00000022'; for (let i = 0; i < 60; i++) { const x = ((i * 397) % 4000) - 1000, y = gy + 40 + ((i * 151) % 420); c.beginPath(); c.ellipse(x, y, 30 + (i % 5) * 8, 10 + (i % 3) * 4, 0, 0, 7); c.fill(); }
      // brimstone beneath the basement: where decommissioned servers go
      if (this.vis.y1 > H) {
        const t = this.time * (this.opts.motion ? 1 : 0), top = H + 10;
        const lg = c.createLinearGradient(0, top, 0, top + 420); lg.addColorStop(0, '#2a1220'); lg.addColorStop(0.45, '#6e1a22'); lg.addColorStop(1, '#e8501e'); c.fillStyle = lg; c.fillRect(L, top, R - L, 420);
        c.fillStyle = '#ff7a2a'; c.fillRect(L, top + 418, R - L, 1400);
        const x0 = Math.floor(L / 160) * 160;
        c.fillStyle = '#3a1424'; c.beginPath(); c.moveTo(x0, top); for (let x = x0; x <= R + 160; x += 80) { const h = 30 + ((x * 7919) % 97 + 97) % 70; c.lineTo(x + 40, top + h + 20); c.lineTo(x + 80, top + 10); } c.lineTo(R + 200, top); c.fill();
        for (let x = Math.floor(L / 420) * 420; x < R; x += 420) { const k = Math.abs((x / 420) | 0); c.save(); c.translate(x + 200, top + 250 + (k % 3) * 30); c.rotate(((k % 5) - 2) * 0.12); c.globalAlpha = 0.55; box(c, -34, -70, 68, 150, '#1c0c16', 6); for (let i = 0; i < 6; i++) { box(c, -24, -58 + i * 20, 48, 12, '#4a1c26', 2); if ((i + k + Math.floor(t * 2)) % 3 === 0) box(c, -18, -54 + i * 20, 6, 4, '#ffb347'); } c.restore(); }
        for (let l = 0; l < 2; l++) { c.fillStyle = l ? '#ffb52e' : '#ff6a2a'; c.beginPath(); c.moveTo(x0, top + 460); c.lineTo(Math.floor(L / 90) * 90, top + 380); for (let x = Math.floor(L / 90) * 90; x <= R + 160; x += 90) { const h = 90 - l * 40 + Math.sin(x * 0.05 + t * 5 + l) * 26 + Math.sin(x * 1.7 + l) * 20, sway = Math.sin(t * 3 + x) * 10; c.quadraticCurveTo(x + 30, top + 400 - h * 0.5, x + 45 + sway, top + 400 - h); c.quadraticCurveTo(x + 60, top + 400 - h * 0.5, x + 90, top + 380 + l * 10); } c.lineTo(R + 300, top + 460); c.fill(); }
        c.fillStyle = '#ffcf6a'; for (let i = Math.floor(L / 60); i * 60 < R; i++) { const ex = i * 60 + ((i * 37) % 50), ey = top + 400 - (((t * (30 + Math.abs(i % 7) * 8) + Math.abs(i) * 97)) % 380); c.globalAlpha = 0.7; c.fillRect(ex + Math.sin(t + i) * 12, ey, 5, 5); } c.globalAlpha = 1;
        if (this.cam.z > 0.6) text(c, 'SUB-BASEMENT · LEGACY SYSTEMS', 1000, top + 150, 26, '#ff9a6a88', { font: DISPLAY });
      }
      box(c, L, gy - 4, R - L, 22, '#8d8798'); box(c, L, gy - 6, R - L, 7, '#b9b3c4');
      // street lamps & trees
      for (const x of [-160, -520, W + 160, W + 520]) { box(c, x - 4, gy - 190, 8, 190, '#3a3142'); circ(c, x, gy - 195, 14, u > 0.75 ? '#ffe9a0' : '#e8e4f0', 4, '#3a3142'); }
      for (const x of [-340, W + 340, -760, W + 760]) { box(c, x - 9, gy - 110, 18, 110, '#6b4a3a'); circ(c, x, gy - 150, 62, '#4f9a5e'); circ(c, x - 40, gy - 120, 42, '#468c55'); circ(c, x + 42, gy - 124, 44, '#5aa868'); }
    }
    // outer shell + roof
    c.fillStyle = '#2a2232'; c.beginPath(); c.roundRect(-16, -10, W + 32, H + 30, 6); for (let f = 0; f < FLOORS; f++) for (const [x, y, ww, hh] of windowsOf(f)) c.rect(x + ww, floorY(f) + y, -ww, hh); c.fill('evenodd');
    if (this.vis.y0 < 0) {
      box(c, -30, -34, W + 60, 36, '#3a3142', 4); box(c, -30, -34, W + 60, 8, '#574b60', 4);
      // rooftop sign
      for (const x of [640, 1000, 1360]) box(c, x - 6, -120, 12, 90, '#3a3142');
      box(c, 560, -210, 880, 110, '#7a2e2e', 14, 6); box(c, 572, -198, 856, 86, '#8f3a35', 8);
      mammoth(c, 650, -152, 1.05, '#f2c14e');
      text(c, 'MAMMOTH GLOBAL', 1050, -152, 62, '#ffd76a', { font: DISPLAY, max: 700, stroke: '#4a1515', sw: 8 });
      // antenna
      box(c, 1700, -260, 8, 230, '#3a3142'); circ(c, 1704, -264, 9, Math.sin(this.time * 4) > 0 ? '#ff4b4b' : '#7a2a2a');
      box(c, 220, -110, 160, 80, '#8d8798', 6, 4); for (let i = 0; i < 4; i++) box(c, 236, -98 + i * 16, 128, 7, '#6d6780', 3);
    }
  }

  drawFloor(c, f, u) {
    const w = this.w, s = w.s, top = floorY(f), id = themeOf(f), th = THEMES[id], Y = top + FEET, t = this.time;
    const img = this.floorImg(f);
    // blit only the visible slice
    const k = img.width / W, sx = clamp(Math.floor(this.vis.x0), 0, W), ex = clamp(Math.ceil(this.vis.x1), 0, W);
    if (ex <= sx) return;
    c.drawImage(img, sx * k, 0, (ex - sx) * k, img.height, sx, top, ex - sx, FH);
    c.save(); c.translate(0, top);
    const di = floorDept(f), D = DEPTS[di], dk = w.desk;
    // ambient life ------------------------------------------------
    if (f === BASE) {
      for (const x of RACKS) for (let i = 0; i < 8; i++) for (let k = 0; k < 3; k++) if (Math.sin(t * (2 + k) + i * 7 + x + k * 3) > 0.2) { c.fillStyle = k === 2 ? '#ffb703' : '#6fffc8'; c.fillRect(x + 12 + k * 8, 113 + i * 13.5, 4, 4); }
      const fl = 0.8 + Math.sin(t * 7) * 0.1 + Math.sin(t * 13) * 0.08, fg = c.createRadialGradient(FURNACE, 195, 5, FURNACE, 195, 190);
      fg.addColorStop(0, `rgba(255,120,40,${0.55 * fl})`); fg.addColorStop(1, 'rgba(255,80,20,0)'); c.fillStyle = fg; c.fillRect(FURNACE - 190, TOP, 380, FH - TOP);
      box(c, FURNACE - 34, 172, 68, 44, '#2a1010', [18, 18, 3, 3], 3);
      for (let i = 0; i < 5; i++) { const h = 16 + Math.sin(t * 11 + i * 2.3) * 8 + 6, x = FURNACE - 24 + i * 12; c.beginPath(); c.moveTo(x - 9, 214); c.quadraticCurveTo(x - 6, 214 - h * 0.6, x + Math.sin(t * 8 + i) * 3, 214 - h - 6); c.quadraticCurveTo(x + 8, 214 - h * 0.5, x + 9, 214); c.fillStyle = i % 2 ? '#ffcf3f' : '#ff6a2a'; c.fill(); }
      for (let i = -1; i <= 1; i++) box(c, FURNACE + i * 16 - 2, 174, 4, 42, '#2a1c1c');
    }
    // ceiling lamps
    const lampOn = 0.10 + (u > 0.7 ? (u - 0.7) * 0.5 : 0) + (f === BASE || f === EXEC ? 0.08 : 0);
    for (const lx of f === LOBBY ? [250, 700, 1120, 1460, 1820] : f === BASE ? [250, 760, 1185, 1500, 1700] : [250, 790, 1185, 1500, 1700]) {
      if (lx < this.vis.x0 - 150 || lx > this.vis.x1 + 150) continue;
      c.fillStyle = th.light; c.globalAlpha = lampOn; c.beginPath(); c.moveTo(lx - 26, TOP + 12); c.lineTo(lx + 26, TOP + 12); c.lineTo(lx + 120, FEET); c.lineTo(lx - 120, FEET); c.fill(); c.globalAlpha = 1;
      box(c, lx - 32, TOP, 64, 12, f === EXEC ? '#e8b84a' : '#fffbe8', [0, 0, 8, 8], 2.5);
    }
    // meeting screens
    const inRoom = s.npcs.filter(n => !n.hidden && n.f === f && (n.act === 'meet' || n.act === 'hall') && !n.moving);
    const live = inRoom.length > 0 || (w.meet && s.p.f === f);
    if (f !== LOBBY) {
      const sx = f === EXEC ? SPOT.roomL + 92 : SPOT.roomL + 102, sy = f === EXEC ? 73 : 77, sw = f === EXEC ? 166 : 146;
      if (live) { const k = Math.floor(t / 3 + f); for (let i = 0; i < 5; i++) { const h = 14 + ((i * 37 + k * 11) % 40); box(c, sx + 14 + i * 18, sy + 68 - h, 12, h, i === 4 ? '#ff5d73' : th.trim, 2); } circ(c, sx + sw - 26, sy + 30, 16, '#ffd166'); c.beginPath(); c.moveTo(sx + sw - 26, sy + 30); c.arc(sx + sw - 26, sy + 30, 16, t, t + 2); c.fillStyle = '#ef476f'; c.fill(); }
      else { text(c, f === EXEC ? '5-YEAR PLAN' : 'AVAILABLE', sx + sw / 2, sy + 40, 15, f === EXEC ? '#e8b84a' : '#9aa5b8', { weight: 900 }); }
      paintFront(c, f);
    } else {
      // revolving door spin
      c.save(); c.beginPath(); c.rect(200, 110, 100, 124); c.clip(); for (let i = 0; i < 3; i++) { const a = t * 1.2 + i * 2.1, ex = 250 + Math.cos(a) * 50; c.fillStyle = '#8fc7e866'; c.fillRect(Math.min(250, ex), 110, Math.abs(ex - 250), 124); line(c, [[ex, 110], [ex, 234]], '#6b4a3a', 3); } c.restore(); line(c, [[250, 84], [250, 234]], '#6b4a3a', 5);
      // Gladys
      const gl = lookFor(4242, { role: 'x', kind: 'hr', color: '#d9573b' }); gl.style = 4; gl.hair = '#cfc8d8'; gl.glasses = true;
      drawPerson(c, gl, 480, 232, { t, face: s.p.f === LOBBY && s.p.x < 480 ? -1 : 1, noShadow: true });
      box(c, 395, 172, 170, 66, '#7a2e2e', 6, 3); box(c, 388, 164, 184, 14, '#f2c14e', 4, 3); text(c, 'RECEPTION', 480, 204, 15, '#ffe9b0', { weight: 900 });
      // stage light
      if (live) { poly(c, [[1440, TOP], [1480, TOP], [1560, 230], [1360, 230]], '#fff6c033'); }
    }
    // background extras at far desks, faded so they never read as interactive
    if (D || f === EXEC) {
      for (const e of this.extras[f]) {
        let ex = e.x; if (dk.f === f && Math.abs(ex - dk.x - 20) < 90) continue; if (f === BASE && ex < 420) continue;
        if (ex < this.vis.x0 - 80 || ex > this.vis.x1 + 80) continue;
        c.save(); c.globalAlpha = 0.55; c.translate(ex, 228); c.scale(0.72, 0.72);
        chair(c, -8, 0, '#777'); if (u < 0.9) drawPerson(c, e.look, 0, 0, { t: t + e.ph, pose: Math.sin(t * 0.5 + e.ph) > -0.3 ? 'type' : 'sit', noShadow: true });
        desk(c, 40, 2, { w: 84, glow: th.light, top: '#cdbfa8' }); c.restore();
      }
    }
    // furniture ------------------------------------------------------
    if (D) {
      // silo status
      const owner = w.staff(di, 'steward'), want = w.openNeeds().some(q => q.n.lead === di), open = w.hasPass(di);
      const hx = SPOT.silo + 2, hy = 232 - 32;
      if (want) { const a = 0.35 + Math.sin(t * 5) * 0.2; const gg = c.createRadialGradient(SPOT.silo + 20, 150, 30, SPOT.silo + 20, 150, 150); gg.addColorStop(0, `rgba(255,230,120,${a + 0.2})`); gg.addColorStop(1, 'rgba(255,230,120,0)'); c.fillStyle = gg; c.fillRect(SPOT.silo - 140, 0, 320, 270); }
      circ(c, hx, hy, 17, open ? '#8ee08e' : want ? '#ffcf3f' : '#e9e4d8', 3); drawIcon(c, open ? 'check' : 'lock', hx, hy, 20, INK, 3);
      for (let i = 2; i < 4; i++) this.workstation(c, SPOT.desks[i], i, th, s.npcs.some(n => n.dept === di && n.slot === i && !n.out));
      chair(c, SPOT.boss - 8, 244, '#6b3e46', 1, true);
    }
    if (f === EXEC) { for (const x of [420, 640]) { chair(c, x - 8, 244, '#7a2e3e', 1, true); } chair(c, 1692, 244, '#f3efe6', 1, true); c.fillStyle = '#b3202e'; c.globalAlpha = 0.5; c.beginPath(); c.ellipse(1720, 250, 190, 12, 0, 0, 7); c.fill(); c.globalAlpha = 1; }
    if (dk.f === f) this.myDesk(c, dk.x);
    if (f !== LOBBY) for (let i = 0; i < 6; i++) { const x = i < 5 ? SPOT.roomL + 52 + i * 52 : SPOT.roomR - 45; box(c, x - 16, 160, 32, 50, f === EXEC ? '#5a1f2e' : '#59607a', 8, 2); }
    for (const d of this.decals) if (d.f === f) { c.save(); c.translate(d.x, 256 + d.r * 6); c.scale(1, 0.4); c.rotate(d.r * 3); c.globalAlpha = 0.6; box(c, -10, -7, 20, 14, '#fff', 1, 1.5); c.restore(); }
    c.restore();

    this.drawLift(c, f);
    // actors ---------------------------------------------------------
    const actors = [];
    for (const n of s.npcs) if (n.f === f && !n.hidden && !(n.lift > 0)) actors.push(n);
    if (f === LOBBY) actors.sort((p, q) => (p.id % 3) - (q.id % 3));
    for (const n of actors) if (n.x > this.vis.x0 - 80 && n.x < this.vis.x1 + 80) this.drawNpc(c, n);
    // desks in front of seated staff
    c.save(); c.translate(0, top);
    if (D) { desk(c, SPOT.boss + 44, 250, { w: 100, top: '#9c6644', leg: '#5e3b28', glow: '#ffe8a8', mug: D.color }); if (!w.staff(di, 'boss')) this.vacant(c, SPOT.boss + 30); }
    if (f === EXEC) { desk(c, 464, 250, { w: 100, top: '#6b3a2a', leg: '#3a1f1a', glow: '#ffe8a8' }); desk(c, 684, 250, { w: 100, top: '#6b3a2a', leg: '#3a1f1a', glow: '#ffe8a8' }); desk(c, 1760, 252, { w: 150, top: '#4a2418', leg: '#c9a24a', glow: '#ffe8a8', screens: 1 }); box(c, 1700, 208, 120, 40, '#5e2f20', 3, 2.5); text(c, 'CEO', 1760, 229, 18, '#f2c14e', { font: DISPLAY }); }
    if (f !== LOBBY) { box(c, SPOT.roomL + 30, 204, 290, 12, f === EXEC ? '#6b3a2a' : '#e9d3b0', 5, 2.5); box(c, SPOT.roomL + 70, 216, 8, 30, '#5b5566'); box(c, SPOT.roomL + 272, 216, 8, 30, '#5b5566'); if (live) for (let i = 0; i < 4; i++) { const x = SPOT.roomL + 78 + i * 60; poly(c, [[x, 204], [x + 22, 204], [x + 26, 188], [x + 4, 188]], '#c9d1dc', 2); } }
    else for (const x of [1060, 1200]) { box(c, x - 4, 214, 8, 36, '#5b5566'); c.beginPath(); c.ellipse(x, 212, 40, 8, 0, 0, 7); c.fillStyle = '#fff6e6'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke(); }
    if (dk.f === f) this.myDeskFront(c, dk.x);
    c.restore();

    // pickups
    for (const pg of s.pages) if (pg.f === f) { const b = Math.sin(t * 4 + pg.id) * 6, age = Math.min(1, (w.time - pg.born) * 2); c.save(); c.translate(pg.x, Y - 46 - b - (1 - age) * 80); c.rotate(Math.sin(t * 3 + pg.id) * 0.25); circ(c, 0, 0, 24, '#ffe06655'); box(c, -11, -14, 22, 28, '#fff', 2, 2.5); for (let i = 0; i < 4; i++) box(c, -7, -9 + i * 6, 14 - (i % 2) * 5, 2.5, '#e8452c'); c.restore(); }
    for (const n of s.npcs) if (n.favor?.taken && !n.favor.ready && DEPTS[n.favor.dept].floor === f) { const b = Math.sin(t * 5) * 5; circ(c, n.favor.x, Y - 50 + b, 28, '#ff9ecb66'); box(c, n.favor.x - 16, Y - 64 + b, 32, 26, '#ff9ecb', 4, 3); box(c, n.favor.x - 16, Y - 56 + b, 32, 5, '#c94f86'); }
    const inc = w.ext?.incident; if (inc && inc.f === f) this.drawIncident(c, inc, Y);
    for (const p of w.peers) if (p.f === f) this.drawPeer(c, p);
    if (s.vendor) { const v = w.vendorPos(); if (v.f === f) this.drawVendor(c, v); }
    if (!w.travel && s.p.f === f) this.drawPlayer(c);

    // locked exec floor veil
    if (f === EXEC && !w.canEnter(EXEC) && s.p.f !== EXEC && this.opts.hud) { c.fillStyle = '#1a0f2a55'; c.fillRect(20, top + TOP, W - 40, FH - TOP); }
  }
  vacant(c, x) { box(c, x - 34, 150, 68, 22, '#fff', 3, 2); text(c, 'VACANT', x, 162, 13, '#c1121f', { weight: 900 }); }
  workstation(c, x, i, th, used) {
    chair(c, x - 8, 244, shade(th.trim, -0.2));
    desk(c, x + 40, 246, { w: 84, glow: used ? '#a8dcff' : '#555', bare: !used, screens: 1, mug: ['#fff', '#ff6b6b', '#ffd166', '#8ee08e'][i] });
    if (!used) { box(c, x + 14, 176, 44, 18, '#d8b98a', 2, 2); }
  }
  myDesk(c, x) {
    const s = this.w.s, t = this.time;
    const g = c.createRadialGradient(x + 20, 200, 10, x + 20, 200, 110); g.addColorStop(0, '#fff2b066'); g.addColorStop(1, '#fff2b000'); c.fillStyle = g; c.fillRect(x - 100, 90, 240, 180);
    if (s.rank === 0) { box(c, x - 22, 214, 30, 8, '#e8452c', 3, 2.5); line(c, [[x - 18, 222], [x - 20, 246]], INK, 4); line(c, [[x + 4, 222], [x + 6, 246]], INK, 4); }
    else chair(c, x - 8, 246, s.rank >= 3 ? '#7a2e3e' : '#e8452c', 1, s.rank >= 3);
  }
  myDeskFront(c, x) {
    const w = this.w, s = w.s, k = this.kick * 2;
    const working = w.mode === 'work';
    desk(c, x + 42, 250, { w: 88 + Math.min(3, s.rank) * 6, top: s.rank >= 4 ? '#6b3a2a' : s.rank >= 3 ? '#b07a50' : '#f0e2c8', leg: s.rank >= 4 ? '#c9a24a' : '#5b5566', screens: s.rank >= 2 ? 2 : 1, glow: working ? (w.work.flow > 0 ? '#ffcf3f' : '#c8f7c5') : '#8fd3ff' });
    // the pile of work grows visibly
    const task = w.task(w.work?.id) ?? w.focusTask();
    const n = task ? Math.floor((task.work / task.need) * 10) : 0;
    for (let i = 0; i < n; i++) box(c, x + 66 + ((i * 7) % 3) - 1 + (i === n - 1 ? k : 0), 192 - i * 5, 24, 5, i % 2 ? '#fff' : '#f1ead8', 1, 1.5);
    if (s.rank >= 1) { box(c, x + 2, 186, 9, 12, '#e8452c', 2, 2); }
    if (s.promos >= 2 || s.rank >= 3) { // trophy
      box(c, x + 20, 192, 12, 6, '#6b3a2a', 1, 1.5); poly(c, [[x + 19, 176], [x + 33, 176], [x + 29, 190], [x + 23, 190]], '#ffcf3f', 2); }
    box(c, x + 22, 214, 44, 15, '#ffcf3f', 3, 2); text(c, 'YOU', x + 44, 222, 11, INK, { weight: 900 });
  }
  drawNpc(c, n) {
    const w = this.w, a = this.anim.get(n.id) ?? { ph: 0, v: 0 }, Y = fy(n.f) - 4;
    const moving = !!n.moving && a.v > 20;
    const [pf, px] = w.post(n), atPost = !moving && n.f === pf && Math.abs(n.x - px) < 8;
    let pose = moving ? 'walk' : 'idle', mood, hold, face = n.face;
    const talking = this.bubbles.some(b => b.key === n.id && b.life < 1.5) || w.dialog?.who === n.id;
    if (n.out) { pose = 'carry'; mood = 'sad'; }
    else if (!moving) {
      if (n.act === 'meet') { pose = 'sit'; face = n.x < SPOT.room ? 1 : (n.x > SPOT.room + 60 ? -1 : 1); if (Math.sin(this.time * 0.7 + n.id * 3) > 0.93) mood = 'sleep'; }
      else if (n.act === 'hall') { pose = 'idle'; face = 1; if (n.role === 'ceo') { pose = 'talk'; face = -1; mood = 'happy'; } }
      else if (atPost && n.role !== 'steward') { pose = (n.act === 'focus' || Math.sin(this.time * 0.8 + n.id) > -0.5) ? 'type' : 'sit'; face = 1; }
      else if (n.act === 'coffee') hold = 'coffee';
      else if (n.act === 'lunch') { hold = 'coffee'; face = n.id % 2 ? 1 : -1; }
      if (n.hold > 0 || talking) { pose = atPost && n.role !== 'steward' && !talking ? 'sit' : talking ? 'talk' : 'idle'; face = Math.sign(w.s.p.x - n.x) || 1; if (n.aff >= 50) mood = 'happy'; }
      if (n.amb) { pose = 'wave'; mood = 'happy'; face = n.face; }
    }
    const yOff = n.act === 'meet' && !moving ? -6 : (n.act === 'lunch' || n.act === 'hall') && !moving ? -14 + (n.id % 3) * 8 : 0;
    drawPerson(c, npcLook(n), n.x, Y + yOff, { t: this.time + n.id, pose, ph: a.ph, face, mood, hold, moving, talk: talking && pose !== 'carry', lanyard: n.role === 'peer' || n.role === 'steward' ? DEPTS[n.dept].color : null });
  }
  drawPeer(c, p) {
    const a = this.anim.get(`p${p.id}`) ?? { ph: 0, v: 0 }, Y = fy(p.f) + 6, D = DEPTS[p.dept] ?? DEPTS[0];
    const L = lookFor(p.look ?? 0, { role: 'player', rank: Math.max(1, p.rank) });
    const key = `peer${p.look}|${p.dept}|${p.rank}`; this.peerLooks ??= new Map();
    let PL = this.peerLooks.get(key); if (!PL) { PL = { ...L, shirt: p.rank >= 3 ? '#fff' : mix(D.color, '#ffffff', 0.3), coat: D.dark, tie: D.color }; this.peerLooks.set(key, PL); }
    const moving = a.v > 30;
    c.globalAlpha = 0.95;
    c.strokeStyle = '#c3a6ff'; c.lineWidth = 4; c.beginPath(); c.ellipse(p.x, Y, 28, 7, 0, 0, 7); c.stroke();
    drawPerson(c, PL, p.x, Y, { t: this.time + p.id, pose: moving ? (p.a === 6 ? 'run' : 'walk') : p.a === 2 || p.a === 5 ? 'talk' : p.a === 3 ? 'idle' : 'idle', hold: !moving && (p.a === 2 || p.a === 5) ? 'laptop' : null, ph: a.ph, face: p.face, talk: this.bubbles.some(b => b.key === `p${p.id}` && b.life < 1.5) });
    c.globalAlpha = 1;
  }
  drawVendor(c, v) {
    const V = this.w.s.vendor, a = this.anim.get('v') ?? { ph: 0, v: 0 }, Y = fy(v.f) + 4, t = this.time;
    const g = c.createRadialGradient(v.x, Y - 60, 10, v.x, Y - 60, 120); g.addColorStop(0, '#ff4b3b88'); g.addColorStop(1, '#ff4b3b00'); c.fillStyle = g; c.fillRect(v.x - 120, Y - 180, 240, 240);
    const L = lookFor(1, { role: 'vendor' });
    drawPerson(c, L, v.x, Y, { t, pose: a.v > 15 ? 'walk' : 'talk', ph: a.ph * 1.5 + t * (a.v > 15 ? 4 : 0), face: v.face, hold: 'case', scale: 1.08 });
    // hovering product cloud
    const cy = Y - 178 + Math.sin(t * 3) * 5;
    c.font = `16px ${DISPLAY}`; const nm = SAAS[V.saas][0], tw = Math.max(110, c.measureText(nm).width + 50);
    box(c, v.x - tw / 2, cy - 20, tw, 40, '#fff', 20, 3.5, '#e8452c'); drawIcon(c, 'cloud', v.x - tw / 2 + 22, cy, 22, '#e8452c', 2.6); text(c, nm, v.x + 12, cy + 1, 16, '#3b2a8c', { font: DISPLAY });
    const left = this.w.vendorLeft() / V.fuse; box(c, v.x - tw / 2 + 10, cy + 25, tw - 20, 9, INK, 5); box(c, v.x - tw / 2 + 12, cy + 27, (tw - 24) * left, 5, '#ff4b3b', 3);
  }
  drawIncident(c, inc, Y) {
    const t = this.time, x = inc.x;
    const g = c.createRadialGradient(x, Y - 50, 10, x, Y - 50, 130); g.addColorStop(0, '#c3a6ff88'); g.addColorStop(1, '#c3a6ff00'); c.fillStyle = g; c.fillRect(x - 130, Y - 180, 260, 240);
    if (inc.k === 0) { box(c, x - 36, Y - 60, 72, 56, '#d9dde6', 6, 3); box(c, x - 24, Y - 74, 48, 16, '#fff', 2, 2.5); box(c, x - 26, Y - 40, 52, 8, INK, 2); for (let i = 0; i < 5; i++) { const h = 30 + Math.sin(t * 12 + i * 2) * 12; c.beginPath(); const fx = x - 28 + i * 14; c.moveTo(fx - 12, Y - 66); c.quadraticCurveTo(fx - 8, Y - 80 - h / 2, fx + Math.sin(t * 9 + i) * 5, Y - 70 - h); c.quadraticCurveTo(fx + 10, Y - 84, fx + 12, Y - 66); c.fillStyle = i % 2 ? '#ffb703' : '#fb5607'; c.fill(); } }
    else if (inc.k === 1) { box(c, x - 28, Y - 110, 56, 106, '#2b2d3a', 5, 3); for (let i = 0; i < 6; i++) box(c, x - 20, Y - 100 + i * 16, 40, 10, Math.sin(t * 10 + i) > 0 ? '#ff4b4b' : '#5a1f2e', 2); if (Math.sin(t * 20) > 0.3) line(c, [[x + 30, Y - 100], [x + 44, Y - 84], [x + 34, Y - 80], [x + 50, Y - 60]], '#ffe066', 4); }
    else if (inc.k === 2) { for (const k of [-1, 1]) drawPerson(c, lookFor(77 + k, { role: 'vp' }), x + k * 26, Y - 2, { t: t + k, face: -k, pose: 'talk', mood: 'angry', hold: 'folder', folder: '#ccc' }); }
    else { for (let i = 0; i < 9; i++) { const a = t * 2 + i * 0.7, r = 30 + (i % 3) * 18; c.save(); c.translate(x + Math.cos(a) * r, Y - 70 + Math.sin(a * 1.3) * r * 0.8); c.rotate(Math.sin(a) * 0.5); box(c, -14, -10, 28, 20, '#fff', 2, 2.5); line(c, [[-13, -8], [0, 2], [13, -8]], INK, 2); c.restore(); } }
    const bw = 150; box(c, x - bw / 2, Y - 168, bw, 16, INK, 8); box(c, x - bw / 2 + 3, Y - 165, (bw - 6) * (inc.hp / inc.need), 10, '#c3a6ff', 5);
    text(c, inc.name.toUpperCase(), x, Y - 184, 17, '#fff', { stroke: '#3b2a8c', sw: 6, weight: 900 });
  }
  drawPlayer(c) {
    const w = this.w, s = w.s, p = s.p, a = this.anim.get(0) ?? { ph: 0, v: 0 };
    let x = p.x, Y = fy(w.pf) + 6, alpha = 1;
    const tr = w.travel;
    if (tr?.kind === 'stairs') { const u = clamp(tr.t / tr.len, 0, 1); x += Math.sin(u * Math.PI) * 50; alpha = u < 0.5 ? 1 - u * 1.6 : (u - 0.5) * 1.6 + 0.2; }
    if (tr?.kind === 'lift' && tr.phase !== 'in') Y -= 12;
    const moving = Math.abs(w.vx) > 30 || tr?.kind === 'stairs';
    let pose = moving ? (w.dashT > 0 || Math.abs(w.vx) > 700 ? 'run' : 'walk') : 'idle', hold = null, mood = this.mood;
    const talking = this.bubbles.some(b => b.key === 0 && b.life < 1.4);
    if (w.mode === 'work') { pose = 'type'; Y -= 8; if (w.work.flow > 0) mood = 'happy'; }
    else if (w.mode === 'meet') { pose = w.meet.stance === 'multi' ? 'type' : p.f === LOBBY ? 'idle' : 'sit'; Y -= 8; if (w.meet.stance === 'nod') mood = 'sleep'; if (w.meet.glare) mood = 'shock'; }
    else if (w.mode === 'busy') { const k = w.busy.kind; pose = k === 'sneak' ? 'sneak' : k === 'chat' || k === 'eat' ? 'talk' : 'idle'; hold = k === 'type' ? 'laptop' : k === 'form' || k === 'dig' ? 'folder' : k === 'eat' ? 'coffee' : null; if (k === 'sneak') mood = 'focus'; }
    else if (w.mode === 'wait') mood = 'sleep';
    else if (!moving && this.mood === 'cheer' || this.celebrate > 0) { pose = 'cheer'; mood = 'cheer'; }
    else if (this.mood === 'shock' && !moving) pose = 'shock';
    if (!hold && pose !== 'type' && pose !== 'sit') { if (s.tasks.some(t => w.stage(t) === 'deliver')) hold = 'folder'; else if (p.coffees > 0 && w.mode === 'walk') hold = 'coffee'; }
    if (w.mode === 'wait' || (s.p.energy < 15 && !mood)) mood = mood ?? 'sad';
    // marker ring
    if (!tr) { c.fillStyle = '#ffcf3f55'; c.strokeStyle = '#ffcf3f'; c.lineWidth = 3.5; c.beginPath(); c.ellipse(x, Y, 30, 8, 0, 0, 7); c.fill(); c.stroke(); }
    if (w.dashT > 0 && this.opts.motion) for (let i = 1; i <= 3; i++) { c.globalAlpha = 0.18 * (4 - i) / 1.5; drawPerson(c, playerLook(s), x - p.face * i * 26, Y, { t: this.time, pose: 'run', ph: a.ph - i, face: p.face, noShadow: true }); }
    c.globalAlpha = clamp(alpha, 0, 1);
    drawPerson(c, playerLook(s), x, Y, { t: this.time * (w.work?.flow > 0 ? 1.6 : 1), pose, ph: tr ? this.time * 14 : a.ph, face: p.face, mood: mood === 'cheer' && pose !== 'cheer' ? 'happy' : mood ?? undefined, hold, folder: '#8ee08e', squash: FEEL.squash ? this.squash + this.kick * 0.04 : 0, lean: clamp(Math.abs(w.vx) / 4000, 0, 0.1) * (moving ? 1 : 0), lanyard: s.rank < 3 ? DEPTS[s.dept].color : null, talk: talking, sweat: !!s.vendor, scale: 1.06 });
    c.globalAlpha = 1;
  }
  // doors sit behind anyone walking past
  drawLift(c, f) {
    const w = this.w, L = w.lift, riding = w.travel?.kind === 'lift' && w.travel.t >= 0;
    {
      const top = floorY(f);
      const here = Math.abs(L.y - f) < 0.05;
      const open = riding && here ? w.travel.phase !== 'ride' : 0;
      text(c, w.liftOk ? FLOOR_NAMES[Math.round(L.y)] : '×', LIFT_X, top + 60, 17, w.liftOk ? '#ffb703' : '#ff4b4b', { font: MONO, weight: 700 });
      if (!(riding && w.travel.phase === 'ride')) {
        const gap = here && (open || (!w.travel && w.s.p.f === f && Math.abs(w.s.p.x - LIFT_X) < 110 && w.liftOk)) ? 1 : 0;
        this.doors ??= {}; const dv = (this.doors[f] = (this.doors[f] ?? 0) + (gap - (this.doors[f] ?? 0)) * 0.2);
        if (here) { box(c, LIFT_X - 46, top + 88, 92, 148, '#e9d8b4'); box(c, LIFT_X - 46, top + 88, 92, 20, '#fff3d6'); }
        const dw = 46 * (1 - dv * 0.85);
        box(c, LIFT_X - 46, top + 88, dw, 148, '#aab2c2', 0, 2); box(c, LIFT_X + 46 - dw, top + 88, dw, 148, '#9aa2b4', 0, 2);
      }
      if (!w.liftOk) { c.save(); c.translate(LIFT_X, top + 160); c.rotate(-0.2); box(c, -70, -14, 140, 28, '#ffcf3f', 2, 3); text(c, 'OUT OF ORDER', 0, 1, 15, INK, { weight: 900 }); c.restore(); }
    }
  }
  drawCabin(c) {
    const w = this.w, L = w.lift, riding = w.travel?.kind === 'lift' && w.travel.t >= 0;
    if (riding && w.travel.phase === 'ride') { const y = floorY(L.y); box(c, LIFT_X - 50, y + 84, 100, 156, '#e9d8b4', 4, 5); box(c, LIFT_X - 44, y + 90, 88, 14, '#fff8e0'); line(c, [[LIFT_X, 0], [LIFT_X, y + 84]], INK, 4); }
  }
  drawParts(c) {
    for (const p of this.parts) {
      const u = p.life / p.max, s = p.size * (p.k === 'puff' ? 1 + u : 1 - u * 0.5);
      c.globalAlpha = p.k === 'conf' || p.k === 'paper' ? Math.min(1, (1 - u) * 3) : 1 - u; c.fillStyle = p.col;
      if (p.k === 'conf' || p.k === 'paper') { c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.scale(1, Math.cos(p.rot * 1.3)); c.fillRect(-s, -s * 0.65, s * 2, s * 1.3); if (p.k === 'paper') { c.fillStyle = '#0003'; c.fillRect(-s * 0.6, -2, s * 1.2, 2); } c.restore(); }
      else if (p.k === 'heart') { c.save(); c.translate(p.x, p.y); c.scale(s / 10, s / 10); c.beginPath(); c.moveTo(0, 8); c.bezierCurveTo(-14, -2, -8, -14, 0, -6); c.bezierCurveTo(8, -14, 14, -2, 0, 8); c.fill(); c.restore(); }
      else if (p.k === 'spark') { line(c, [[p.x, p.y], [p.x - p.vx * 0.04, p.y - p.vy * 0.04]], p.col, s * 0.7); }
      else { c.beginPath(); c.arc(p.x, p.y, Math.max(0.1, s), 0, 7); c.fill(); }
    }
    c.globalAlpha = 1;
  }

  // ---------- in-world UI ----------
  get ui() { return clamp(0.95 / this.cam.z, 0.8, 1.7) * this.opts.text; }
  tag(c, x, y, s, o = {}) {
    const k = o.k ?? this.ui, size = (o.size ?? 15) * k;
    c.font = `800 ${size}px ${SANS}`; const iw = o.icon ? size * 1.25 : 0, tw = c.measureText(s).width + size * 1.1 + iw, th = size * 1.75;
    box(c, x - tw / 2, y - th / 2 + 3 * k, tw, th, '#0005', th / 2); box(c, x - tw / 2, y - th / 2, tw, th, o.bg ?? INK, th / 2, o.edge ? 2.5 * k : 0, o.edge);
    if (o.icon) drawIcon(c, o.icon, x - tw / 2 + size * 0.6 + iw / 2 - 2, y, size * 1.05, o.fg ?? '#fff', 2.8);
    text(c, s, x + iw / 2, y + size * 0.05, size, o.fg ?? '#fff');
    return tw;
  }
  drawOverlay(c) {
    const w = this.w, s = w.s, p = s.p, t = this.time, k = this.ui, far = this.cam.z < 0.55;
    const inView = (x, f) => x > this.vis.x0 - 100 && x < this.vis.x1 + 100 && fy(f) > this.vis.y0 - 50 && fy(f) - 300 < this.vis.y1;
    const Y = fy(w.pf);
    if (!this.opts.hud) { this.tgt = this.promptBox = null; if (this.opts.chatter === 'busy') this.drawBusy(c, Y); for (const q of w.peers) if (this.opts.names && inView(q.x, q.f)) this.tag(c, q.x, fy(q.f) - 146 - (q.lift ?? 0), q.name, { size: 12, bg: '#5b3fb0' }); return this.drawChatter(c); }
    if (far) {
      for (let f = 0; f < FLOORS; f++) { const D = DEPTS[floorDept(f)]; this.tag(c, 560, floorY(f) + 70, `${FLOOR_NAMES[f]}  ${floorTitle(f)}`, { bg: D?.dark ?? (f === EXEC ? '#a8843a' : '#7a2e2e'), size: 15, icon: f === EXEC && !w.canEnter(f) ? 'lock' : D?.icon }); }
    }
    const target = w.mode === 'walk' && !w.travel && !w.dialog && s.phase === 'play' ? w.target() : null; this.tgt = target;
    // npc markers
    const boss = w.boss();
    for (const n of s.npcs) {
      if (n.hidden || n.lift > 0 || !inView(n.x, n.f)) continue;
      const Y = fy(n.f) - (n.moving ? 142 : (n.act === 'meet' || (Math.abs(n.x - w.post(n)[1]) < 8 && n.role !== 'steward')) ? 132 : 142);
      const urgent = w.urgentFor(n), isGoal = this.goal?.npc === n.id;
      let ic = null, bg = '#fff', fg = INK;
      if (n.out) { if (!n.said) { ic = 'box'; bg = '#ffb3b3'; } }
      else if (n.marked === s.day) { ic = 'warn'; bg = '#ff8a7a'; }
      else if (urgent) { ic = n.favor?.ready ? 'hand2' : s.tasks.some(q => q.needs.some(m => !m.got && m.lead < 0 && m.seek === n.id)) ? 'q' : 'star'; bg = '#ffcf3f'; }
      else if (n === boss && w.canPromote()) { ic = 'up'; bg = '#8ee08e'; }
      else if (w.ambush?.id === n.id) { ic = 'warn'; bg = '#ff9f1c'; }
      else if (n.act === 'meet' || n.act === 'hall') { if (!far && n.id === this.goal?.npc) { ic = 'clock'; bg = '#cfd6e6'; } }
      else if (n.favor && !n.favor.taken && !far) { ic = 'hand2'; bg = '#ffd6e7'; }
      else if (n.hired === s.day && !far) { ic = 'star'; bg = '#bfe9ff'; }
      else if (n.act === 'focus' && !far) { ic = 'laptop'; bg = '#e0dbe8'; }
      const near = n.f === p.f && Math.abs(n.x - p.x) < 260;
      if (ic && !(isGoal && !far)) { const b = urgent ? Math.abs(Math.sin(t * 5)) * 7 : 0, r = (urgent ? 15 : 12) * Math.min(k, 1.5) * (far ? 1.3 : 1); circ(c, n.x, Y - 8 - b, r, bg, 3); drawIcon(c, ic, n.x, Y - 8 - b, r * 1.25, fg, 3); }
      if (!far && (near || isGoal || this.hover === n.id) && !(target?.id === n.id && target.kind === 'npc') && n.act !== 'meet') {
        const tr = tier(n.aff); this.tag(c, n.x, fy(n.f) + 12, `${n.first}${n === boss ? ' ★' : ''}`, { size: 12, bg: n.out ? '#7a2e2e' : ['#2a1c2ecc', '#2a1c2ecc', '#a8326a', '#d6336c'][tr], icon: tr >= 2 ? 'heart' : null });
      }
    }
    for (const q of w.peers) { if (!inView(q.x, q.f)) continue; const Y = fy(q.f); if (!far) { q.lift = w.peers.some(o => o !== q && o.f === q.f && o.id < q.id && Math.abs(o.x - q.x) < 110 && !o.lift) ? 24 : 0; this.tag(c, q.x, Y - 146 - q.lift, q.name, { size: 12, bg: '#5b3fb0' }); } else circ(c, q.x, Y - 60, 22, '#c3a6ff', 5); if (q.ask >= 0) { const b = Math.sin(t * 5) * 4; circ(c, q.x, Y - 182 + b, 17 * Math.min(k, 1.6), DEPTS[q.ask].color, 3); drawIcon(c, 'silo', q.x, Y - 182 + b, 20 * Math.min(k, 1.6), '#fff', 2.8); } }
    // goal beacon
    const g = this.goal;
    if (g && g.f != null && w.mode !== 'meet') {
      let gx = g.x; const gy = fy(g.f); const col = g.urgent ? '#ff5d5d' : g.promo ? '#8ee08e' : '#ffcf3f';
      if (!(w.mode === 'work' && g.kind === 'desk')) {
        const b = Math.sin(t * 6) * 7, same = target && ((g.npc && target.id === g.npc) || (g.st && target.id === g.st) || target.kind === g.kind && Math.abs(target.x - gx) < 60);
        if (!same || far) {
          const ay = gy - (g.npc ? 160 : g.kind === 'vendor' ? 225 : g.kind === 'silo' ? 150 : 150) - b, sc = far ? 2.6 : Math.min(1.5, k);
          if (!far) { const gr = c.createLinearGradient(0, gy - 200, 0, gy); gr.addColorStop(0, col + '00'); gr.addColorStop(1, col + '66'); c.fillStyle = gr; c.fillRect(gx - 34, gy - 200, 68, 204); c.strokeStyle = col; c.lineWidth = 4; c.beginPath(); c.ellipse(gx, gy + 4, 36 + Math.sin(t * 6) * 5, 9, 0, 0, 7); c.stroke(); }
          c.save(); c.translate(gx, ay); c.scale(sc, sc); poly(c, [[-11, -26], [11, -26], [11, -8], [24, -8], [0, 16], [-24, -8], [-11, -8]], col, 4); c.restore();
        }
        // breadcrumb toward the right shaft
        if (!far && g.f !== p.f && !w.travel && w.mode === 'walk' && this.opts.hints) { const via = route(p, g, w.liftOk); if (via && Math.abs(via.x - p.x) > 130) { const dir = Math.sign(via.x - p.x); for (let i = 0; i < 3; i++) { const cx = p.x + dir * (60 + i * 26), a = 1 - Math.abs(((t * 3) % 3) - i) / 1.5; c.globalAlpha = clamp(a, 0.25, 1); line(c, [[cx - dir * 7, fy(p.f) - 62], [cx + dir * 5, fy(p.f) - 50], [cx - dir * 7, fy(p.f) - 38]], INK, 10); line(c, [[cx - dir * 7, fy(p.f) - 62], [cx + dir * 5, fy(p.f) - 50], [cx - dir * 7, fy(p.f) - 38]], col, 5); } c.globalAlpha = 1; } }
      }
    }
    if (far) { c.strokeStyle = '#ffcf3f'; c.lineWidth = 10; c.beginPath(); c.arc(p.x, fy(w.pf) - 60, 70 + Math.sin(t * 6) * 8, 0, 7); c.stroke(); return; }
    // destination pip
    if (w.auto && !w.auto.npc) { c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.ellipse(w.auto.x, fy(w.auto.f) + 6, 16 + Math.sin(t * 8) * 3, 5, 0, 0, 7); c.stroke(); }
    // interaction prompt
    if (target && !w.auto) {
      const ty = Y - (target.kind === 'npc' || target.kind === 'peer' ? 168 : target.kind === 'vendor' ? 232 : target.kind === 'incident' ? 215 : 160) - (target.kind === 'peer' ? 30 : 0);
      const key = this.keyLabel ?? 'E'; const size = 16 * k; c.font = `800 ${size}px ${SANS}`;
      const tw = c.measureText(target.label).width + size * 3.1, th = size * 2.1, tx = clamp(target.kind === 'room' ? p.x : target.x, this.vis.x0 + tw / 2 + 60, this.vis.x1 - tw / 2 - 60);
      box(c, tx - tw / 2, ty - th / 2 + 4, tw, th, '#0006', 10 * k); box(c, tx - tw / 2, ty - th / 2, tw, th, '#fffaf0', 10 * k, 3, INK);
      poly(c, [[tx - 8, ty + th / 2 - 1], [tx + 8, ty + th / 2 - 1], [tx, ty + th / 2 + 9]], '#fffaf0');
      box(c, tx - tw / 2 + 5 * k, ty - th / 2 + 5 * k, th - 10 * k, th - 10 * k, '#e8452c', 6 * k); text(c, key, tx - tw / 2 + th / 2, ty + 1, size * (key.length > 1 ? 0.62 : 1), '#fff', { weight: 900 });
      text(c, target.label, tx + th / 2 - 2, ty + 1, size, INK);
      this.promptBox = { x: tx - tw / 2, y: ty - th / 2, w: tw, h: th };
    } else {
      this.promptBox = null;
      if (!target && w.mode === 'walk' && !w.travel && w.nearShaft() && this.opts.hints && !this.touch) this.tag(c, p.x, Y - 160, `${this.upLabel ?? 'W'} / ${this.downLabel ?? 'S'}  ${w.nearShaft() === 'lift' ? 'Ride lift' : 'Stairs'}`, { size: 13 });
    }
    this.drawBusy(c, Y);
    this.drawChatter(c);
  }
  drawBusy(c, Y) {
    const w = this.w, p = w.s.p, k = this.ui;
    if (w.mode === 'busy') { const b = w.busy, bw = 190 * k, bx = clamp(p.x, bw, W - bw), by = Y - 168; this.tag(c, bx, by - 22 * k, b.label, { size: 14 }); box(c, bx - bw / 2, by, bw, 16 * k, INK, 8 * k); box(c, bx - bw / 2 + 3, by + 3, Math.max(8, (bw - 6) * clamp(b.t / b.len, 0, 1)), 16 * k - 6, b.kind === 'sneak' ? '#c3a6ff' : '#ffcf3f', 6 * k); }
    if (w.mode === 'wait') this.tag(c, p.x, Y - 165, 'Waiting…', { size: 14, icon: 'clock' });
  }
  drawChatter(c) {
    const w = this.w, p = w.s.p, k = this.ui;
    const placed = [];
    for (const b of this.bubbles) {
      let who = b.key === 0 ? { x: p.x, f: w.pf } : typeof b.key === 'string' ? w.peers.find(q => `p${q.id}` === b.key) : w.npc(b.key);
      if (!who || who.hidden) continue;
      const a = Math.min(1, b.life * 8, (b.max - b.life) * 4), pop = 0.7 + 0.3 * ease(Math.min(1, b.life * 6));
      const size = 15 * k; c.font = `700 ${size}px ${SANS}`;
      const lines = wrap(c, b.s, 210 * k), lw = Math.max(...lines.map(l => c.measureText(l).width)) + size * 1.4, lh = lines.length * size * 1.25 + size * 0.9;
      let bx = clamp(who.x, Math.max(lw / 2 + 10, this.vis.x0 + lw / 2 + 70), Math.min(W - lw / 2 - 10, this.vis.x1 - lw / 2 - 70)); if (this.vis.x1 - this.vis.x0 < lw + 160) bx = who.x;
      let by = fy(who.f) - (b.key === 0 && (w.mode === 'busy' || this.promptBox) ? 200 : typeof b.key === 'string' ? 170 : this.promptBox && Math.abs(who.x - p.x) < 200 ? 200 : 150) - lh - (w.mode === 'meet' || w.mode === 'work' ? 10 : 0);
      for (const q of placed) if (Math.abs(q.x - bx) < (q.w + lw) / 2 && Math.abs(q.y - by) < (q.h + lh) / 2 + 4) by = q.y - q.h / 2 - lh - 6;
      placed.push({ x: bx, y: by + lh / 2, w: lw, h: lh });
      c.save(); c.globalAlpha = clamp(a, 0, 1); c.translate(bx, by + lh); c.scale(pop, pop);
      const bg = b.tone === 'warn' ? '#ffcf3f' : b.tone === 'sad' ? '#dfe6f5' : typeof b.key === 'string' ? '#efe6ff' : '#ffffff';
      const tx = clamp(who.x - bx, -lw / 2 + 14, lw / 2 - 14);
      poly(c, [[tx - 9, -4], [tx + 9, -4], [tx * 1.0 + (who.x - bx - tx) * 0.3, 13]], bg, 3);
      box(c, -lw / 2, -lh, lw, lh, bg, 12 * k, 3); c.fillStyle = bg; c.fillRect(tx - 7, -6, 14, 6);
      lines.forEach((l, i) => text(c, l, 0, -lh + size * 0.45 + size * 0.65 + i * size * 1.25, size, INK, { weight: 700 }));
      c.restore();
    }
    // floaters rise clear of any speech bubble beneath them
    for (const f of this.floaters) for (const q of placed) if (Math.abs(q.x - f.x) < q.w / 2 + 50 && f.y + f.h / 2 > q.y - q.h / 2 && f.y - f.h / 2 < q.y + q.h / 2) { const d = f.y - (q.y - q.h / 2 - f.h / 2 - 6); for (const o of this.floaters) if (Math.abs(o.x - f.x) < 170 && o.y <= f.y) o.y -= d; }
    for (const f of this.floaters) {
      const u = f.life / f.max, sc = u < 0.12 ? 0.6 + (u / 0.12) * 0.6 : u < 0.2 ? 1.2 - ((u - 0.12) / 0.08) * 0.2 : 1, size = f.size * Math.min(k, 1.4) * sc;
      c.globalAlpha = clamp((1 - u) * 4, 0, 1);
      const big = f.size >= 24; c.font = big ? `${size}px ${DISPLAY}` : `900 ${size}px ${SANS}`;
      const tw = c.measureText(f.s).width, fx = clamp(f.x, tw / 2 + 30, W - tw / 2 - 30);
      if (f.icon) { circ(c, fx - tw / 2 - size * 0.2, f.y, size * 0.62, INK); drawIcon(c, f.icon, fx - tw / 2 - size * 0.2, f.y, size * 0.85, f.col, 3); }
      text(c, f.s, fx + (f.icon ? size * 0.5 : 0), f.y, size, f.col, { font: big ? DISPLAY : SANS, weight: 900, stroke: INK, sw: Math.max(4, size * 0.24) });
      if (f.sub) text(c, f.sub, fx, f.y + size * 0.95, 15 * Math.min(k, 1.4), '#fff', { weight: 800, stroke: INK, sw: 4 });
    }
    c.globalAlpha = 1;
  }
  // arrow on the screen edge when the goal is out of view
  drawEdge(c) {
    const g = this.goal, w = this.w; if (!g || g.f == null || w.mode === 'meet' || this.overview || this.noEdge) return;
    const [sx, sy] = this.toScreen(g.x, fy(g.f) - 70), i = this.inset, m = 48;
    const L = i.l + m, R = this.W - i.r - m, T0 = i.t + m + (this.edgeTop ?? 0), B = this.H - i.b - m - 16;
    if (sx > L - m && sx < R + m && sy > T0 - m && sy < B + m) return;
    const [cx, cy] = this.toScreen(w.s.p.x, fy(w.pf) - 70);
    const ox = clamp(cx, L, R), oy = clamp(cy, T0, B), dx = sx - ox, dy = sy - oy;
    const sc = Math.min(dx > 0 ? (R - ox) / dx : dx < 0 ? (L - ox) / dx : 1e9, dy > 0 ? (B - oy) / dy : dy < 0 ? (T0 - oy) / dy : 1e9);
    const x = ox + dx * sc, y = oy + dy * sc, a = Math.atan2(dy, dx), col = g.urgent ? '#ff5d5d' : g.promo ? '#8ee08e' : '#ffcf3f';
    c.save(); c.translate(x, y); const pz = 1 + Math.sin(this.time * 6) * 0.06; c.scale(pz, pz);
    c.save(); c.rotate(a); poly(c, [[34, 0], [16, -14], [16, 14]], col, 3.5); c.restore();
    circ(c, 0, 0, 21, col, 3.5); drawIcon(c, g.kind === 'vendor' ? 'cloud' : g.kind === 'room' ? 'cal' : g.promo ? 'up' : g.kind === 'silo' ? 'silo' : g.npc ? 'people' : g.kind === 'desk' ? 'laptop' : 'doc', 0, 0, 22, INK, 2.8);
    c.restore();
    if (g.f !== w.s.p.f) { const lab = FLOOR_NAMES[g.f], ly = y > this.H / 2 ? y - 44 : y + 26; box(c, x - 17, ly, 34, 18, INK, 9); text(c, lab, x, ly + 10, 12, '#fff', { weight: 900 }); }
    this.edge = { x, y };
  }
}
export function wrap(c, s, max) {
  const out = []; let cur = '';
  for (const word of String(s).split(' ')) { const t = cur ? `${cur} ${word}` : word; if (c.measureText(t).width > max && cur) { out.push(cur); cur = word; } else cur = t; }
  if (cur) out.push(cur); return out;
}
