// Presents a battle: camera, bodies, weather and every effect.
import { W, H, N, AW, AN, AD, RX, idx } from './sim.js';
import { F, TECH, B } from './tuning.js';
import { Fx, GLOW, PUFF, FLAME, DOT, FLAT, STREAK } from './fx.js';
import { ELEMENTS, SLOT_COL } from './content.js';
import { clamp } from './util.js';

const VORTEX_COL = [[0.8, 0.92, 0.92], [2.6, 0.9, 0.2], [0.3, 0.6, 0.95], [0.8, 0.62, 0.4], [0.95, 0.95, 0.97], [0.8, 0.92, 1.0]];

export class View {
  constructor(R, prefs = {}) {
    this.R = R; this.prefs = prefs;
    this.fx = new Fx(F.maxParticles);
    this.fx.density = [0.35, 0.7, 1][R.quality] ?? 1;
    this.trauma = 0; this.t = 0; this.zoom = 1; this.tzoom = 1; this.cx = W / 2; this.cz = H / 2; this.tcx = this.cx; this.tcz = this.cz;
    this.yaw = 0; this.free = null; // free camera override for capture
    this.cursor = null; this.guide = null; this.routes = null; this.me = 0;
    this.inset = { top: 0, bottom: 0, left: 0, right: 0 };
    this.reset(null);
  }
  get shakeK() { return F.on.shake ? (this.prefs.shake ?? 1) : 0; }
  get flashK() { return F.on.flash ? (this.prefs.flash ?? 1) : 0; }

  reset(b) {
    this.b = b; this.fx.clear(); this.fx.seed = 99;
    this.bodies = new Map(); this.corpses = []; this.bolts = []; this.wisps = new Map();
    this.trauma = 0; this.hurt = 0; this.asc = 0; this.lastTick = -1; this.forgeFx = []; this.beams = [];
    this.zoom = this.tzoom = 1; this.cx = this.tcx = W / 2; this.cz = this.tcz = H / 2;
    this.ices = []; this.skyFlash = 0;
    if (b) { this.R.setWorld(b.sim, b.def.sky ?? 0, (b.seed % 100) + 1); this.forgeFx = b.forges.map(() => ({ hit: 0, fall: 0, hp: 1 })); }
  }

  // ------------------------------------------------------------ camera
  fitDist() {
    const R = this.R, asp = R.w / R.h, portrait = asp < 0.9;
    const vf = F.camFovDeg * Math.PI / 180, th = Math.tan(vf / 2);
    const across = portrait ? H : W, deep = portrait ? W : H;
    const usableH = Math.max(0.5, 1 - (this.inset.top + this.inset.bottom) / Math.max(1, R.cssH));
    const usableW = Math.max(0.5, 1 - (this.inset.left + this.inset.right) / Math.max(1, R.cssW));
    const pitch = this.pitch();
    const dw = (across / 2 + 3) / (th * asp * usableW);
    const dh = ((deep / 2) * Math.sin(pitch) + 9) / (th * usableH);
    return Math.max(dw, dh) + deep * 0.18;
  }
  pitch() { return (this.R.w / this.R.h < 0.9 ? 58 : F.camPitchDeg) * Math.PI / 180; }
  zoomBy(k, fx, fz) {
    const nz = clamp(this.tzoom * k, F.camMinZoom, F.camMaxZoom);
    if (fx !== undefined && nz > this.tzoom) { const m = 1 - this.tzoom / nz; this.tcx += (fx - this.tcx) * m; this.tcz += (fz - this.tcz) * m; }
    this.tzoom = nz; this.clampCam();
  }
  pan(dx, dy) { // in screen-relative world units
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    this.tcx += dx * c + dy * s; this.tcz += -dx * s + dy * c; this.clampCam();
  }
  clampCam() {
    const k = 1 - 1 / this.tzoom;
    this.tcx = clamp(this.tcx, W / 2 - W / 2 * k, W / 2 + W / 2 * k); this.tcz = clamp(this.tcz, H / 2 - H / 2 * k, H / 2 + H / 2 * k);
  }
  updateCamera(dt) {
    const R = this.R, c = R.cam;
    this.trauma = Math.max(0, this.trauma - F.traumaDecayPerS * dt);
    const sh = this.trauma * this.trauma * this.shakeK, t = this.t * 30;
    const ox = (Math.sin(t * 1.1) + Math.sin(t * 2.3 + 1)) * 0.5 * sh * F.shakeMaxC * 2, oz = (Math.sin(t * 1.3 + 2) + Math.sin(t * 2.9)) * 0.5 * sh * F.shakeMaxC * 2;
    if (this.free) { Object.assign(c, { shiftX: 0, shiftY: 0, roll: 0 }, this.free); c.sx = ox; c.sy = oz; R.updateCamera(); return; }
    const k = 1 - Math.exp(-F.camK * dt);
    this.zoom += (this.tzoom - this.zoom) * k; this.cx += (this.tcx - this.cx) * k; this.cz += (this.tcz - this.cz) * k;
    const portrait = R.w / R.h < 0.9;
    this.yaw = (portrait ? -Math.PI / 2 : 0) + (this.orbit || 0);
    c.fov = F.camFovDeg * Math.PI / 180; c.pitch = this.pitchOverride ?? this.pitch(); c.yaw = this.yaw;
    c.dist = this.fitDist() / this.zoom * (this.distK || 1);
    c.x = this.cx; c.z = this.cz; c.y = 5; c.sx = ox; c.sy = oz; c.roll = Math.sin(t * 0.7) * sh * F.shakeRollDeg * 0.01745;
    // centre in the area the HUD leaves free (proj[8], proj[9] shift the image opposite to sign)
    c.shiftX = -((this.inset.left - this.inset.right) / Math.max(1, R.cssW));
    c.shiftY = -((this.inset.bottom - this.inset.top) / Math.max(1, R.cssH));
    R.updateCamera();
  }
  shake(a) { this.trauma = Math.min(1, this.trauma + a); }
  gy(x, z) { return this.R.heightAt(x, z); }

  // ------------------------------------------------------------ events
  handle(e) {
    const fx = this.fx, b = this.b; if (!b) return;
    const y = e.x !== undefined ? this.gy(e.x, e.y) : 0, x = e.x, z = e.y;
    switch (e.k) {
      case 'cast': {
        const el = ELEMENTS[TECH[e.tech].el], c = el.rgb, big = e.big ? 1.5 : 1;
        fx.ring(x, y, z, 0.5, TECH[e.tech].r * 1.3 * big, c, 0.35, 0.9);
        fx.glow(x, y + 1, z, 2.5 * big, c, 0.25, 0.5 * Math.max(0.3, this.flashK));
        if (e.tech === 2) { fx.debris(x, y, z, 16); for (let i = 0; i < 6; i++) fx.dust(x, y, z, 1.6); this.shake(0.28); }
        if (e.tech === 3) { fx.debris(x, y, z, 14, [0.35, 0.27, 0.2]); for (let i = 0; i < 6; i++) fx.dust(x, y, z, 1.5); this.shake(0.25); }
        if (e.tech === 0) fx.splash(x, y, z, 18, 1.1);
        if (e.tech === 4 || e.tech === 5) { fx.spark(x, y + 0.5, z, 14); for (let i = 0; i < 6; i++) fx.flame(x + fx.r(-1.5, 1.5), y, z + fx.r(-1.5, 1.5), 1.5); }
        if (e.tech === 1) for (let i = 0; i < 10; i++) fx.spark(x, y + 0.5, z, 1, [0.8, 1.6, 2.4], 7);
        if (e.tech === 7) this.shake(0.15);
        break;
      }
      case 'kill': {
        const body = this.bodies.get(e.id);
        this.corpses.push({ kind: e.kind, x, z, y: y + (e.z || 0), rot: body ? body.rot : 0, t: 0, cause: e.cause, s: body?.s || 1.3, vy: e.cause === 'fling' || e.cause === 'crush' ? 6 : 2, vx: fx.r(-2, 2), vz: fx.r(-2, 2) });
        if (this.corpses.length > 40) this.corpses.shift();
        const big = e.kind === 'golem';
        if (e.cause === 'drown') { fx.splash(x, y, z, 10); fx.ring(x, y, z, 0.4, 2.5, [0.6, 0.9, 1.2], 0.6, 0.6); }
        else if (e.cause === 'burn' || e.cause === 'lava') { for (let i = 0; i < 5; i++) fx.ember(x, y + 1, z, 3); fx.smoke(x, y + 1, z, 1, 0.1, 0.5, 1.5); if (e.cause === 'lava') fx.spark(x, y + 0.5, z, 10); }
        else if (e.cause === 'shatter' || e.cause === 'freeze') { fx.debris(x, y + 0.5, z, 12, [0.7, 0.9, 1.1], 0.8); fx.spark(x, y + 1, z, 8, [0.8, 1.5, 2.5], 8); }
        else fx.dust(x, y, z, 1);
        // a mote of spirit leaves for the bender
        const w = this.wisps.get(e.o);
        if (w && e.cause !== 'raw') fx.add(GLOW, x, y + 1, z, 0, 6, 0, 0.7, 0.5, 0.2, 0.6, 1.6, 2.2, -1, { drag: 2 });
        if (big) { this.explode(x, y, z, 1.2); this.shake(0.6); }
        break;
      }
      case 'shatter': fx.debris(x, y + (e.z || 0) + 0.5, z, 10, [0.7, 0.9, 1.1], 0.8); fx.glow(x, y + 1, z, 2.5, [0.6, 1.2, 2], 0.2, 0.7); break;
      case 'frozen': fx.ring(x, y, z, 0.3, 1.8, [0.6, 1.2, 2], 0.4, 0.8); break;
      case 'land': if (e.hard) { fx.dust(x, y, z, 1.1); fx.debris(x, y, z, 4, undefined, 0.6); } break;
      case 'impact':
        if (e.kind === 2) { fx.debris(x, y + 0.5, z, 14, [0.7, 0.9, 1.1], 1); fx.spark(x, y + 1, z, 10, [0.8, 1.5, 2.5], 8); fx.mist(x, y + 0.5, z, 2.5, [0.75, 0.9, 1.1], 0.4); break; }
        if (e.wet) fx.splash(x, y, z, 24, 1.5); else { fx.debris(x, y, z, 14, undefined, 1.2); for (let i = 0; i < 5; i++) fx.dust(x, y, z, 1.8); }
        if (e.kind === 1) { fx.spark(x, y, z, 20); fx.glow(x, y + 1, z, 5, [3, 1, 0.2], 0.4); }
        fx.ring(x, y, z, 1, 5, [1.2, 0.9, 0.6], 0.4, 0.6); this.shake(0.25); break;
      case 'bolt': this.bolt(x, y, z); break;
      case 'zap': this.bolts.push({ pts: this.jag(x, y + 1, z, e.x2, this.gy(e.x2, e.y2) + 1, e.y2, 6, 0.8), t: 0, life: 0.25, w: 0.12 }); break;
      case 'leak': if (e.dmg > 0) { this.hurt = Math.min(1, this.hurt + 0.35 + e.dmg * 0.03); this.shake(0.2); fx.spark(x, y + 1.5, z, 10, [3, 0.5, 0.3]); fx.glow(x, y + 1.5, z, 3, [2.5, 0.3, 0.2], 0.3); } break;
      case 'plate': this.explode(x, y + 3, z, 1); fx.ring(x, y, z, 3, 16, [1.5, 1.2, 2.5], 0.8, 1, 0.08); this.shake(0.6);
        for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28; fx.add(PUFF, x + Math.cos(a) * 4, y + 1, z + Math.sin(a) * 4, Math.cos(a) * 14, 1, Math.sin(a) * 14, 1.2, 1.5, 4, 0.9, 0.9, 0.95, 0.5, { drag: 2, lit: 0.8 }); }
        break;
      case 'razed': this.explode(x, y + 3, z, 2.2); this.shake(1); if (this.forgeFx[e.i]) this.forgeFx[e.i].fall = 0.001;
        for (let i = 0; i < 3; i++) fx.ring(x, y, z, 2, 18 + i * 8, [3, 1.4, 0.4], 0.7 + i * 0.3, 1, 0.08);
        break;
      case 'fshock': fx.debris(x, y + 3, z, 30, [0.75, 0.9, 1.1], 1.6); fx.spark(x, y + 4, z, 30, [1.5, 2, 3], 16, 0.7); fx.glow(x, y + 4, z, 10, [1.5, 2, 3], 0.4, this.flashK); fx.ring(x, y, z, 2, 12, [1, 1.8, 3], 0.5); this.shake(0.5); break;
      case 'unward': fx.ring(x, y, z, 9, 3, [1.5, 0.6, 0.4], 0.6, 0.8); break;
      case 'ascend': { const T = b.temple, ty = this.gy(T.x, T.y); for (let i = 0; i < 3; i++) fx.ring(T.x, ty + 1, T.y, 2, 14 + i * 7, [0.6, 1.2, 2.2], 0.9 + i * 0.25, 0.7, 0.04); this.beams.push({ x: T.x, y: ty, z: T.y, t: 0 }); this.shake(0.4); break; }
      case 'rx': this.rxFx(RX[e.r], x, y, z); break;
      case 'link': {
        const c1 = ELEMENTS[e.e1]?.rgb || [2, 2, 1], c2 = ELEMENTS[e.e2]?.rgb || [2, 2, 1];
        fx.ring(x, y, z, 1, 11, c1, 0.6, 1, 0.1); fx.ring(x, y, z, 1, 8, c2, 0.8, 1, 0.14);
        fx.glow(x, y + 2, z, 7, [2, 1.8, 1.2], 0.4, Math.max(0.25, this.flashK));
        fx.spark(x, y + 1, z, 18, c1, 14, 0.7); fx.spark(x, y + 1, z, 18, c2, 14, 0.7);
        for (let i = 0; i < 24; i++) { const c = i % 2 ? c1 : c2; fx.add(GLOW, x, y + 0.5, z, 0, 14, 0, 0.9, 0.7, 0.2, c[0] * 1.5, c[1] * 1.5, c[2] * 1.5, -1, { swirl: { x, y: z }, ang: i * 0.5, om: 8, rad: 1 + i * 0.15, vr: 3 }); }
        this.shake(0.35); break;
      }
      case 'dig': fx.debris(x, y + 0.5, z, 3, undefined, 0.6); break;
      case 'torch': for (let i = 0; i < 4; i++) fx.flame(x, y + 0.8, z, 0.8, fx.r(-4, 4), fx.r(-4, 4)); break;
    }
  }
  rxFx(k, x, y, z) {
    const fx = this.fx;
    if (k === 'steam' || k === 'obsidian') for (let i = 0; i < 4; i++) fx.steam(x + fx.r(-2, 2), y, z + fx.r(-2, 2), 1.5, 0.35);
    if (k === 'obsidian' || k === 'glass') fx.spark(x, y + 0.5, z, 12, k === 'glass' ? [0.6, 2.4, 1.8] : [1.6, 0.8, 2.6], 8);
    if (k === 'landslide' || k === 'mudslide') { for (let i = 0; i < 5; i++) fx.dust(x + fx.r(-2, 2), y, z + fx.r(-2, 2), 1.8); fx.debris(x, y, z, 8); }
    if (k === 'bloom') for (let i = 0; i < 10; i++) fx.add(GLOW, x + fx.r(-3, 3), y + 0.5, z + fx.r(-3, 3), 0, fx.r(1, 3), 0, 1.4, 0.35, 0.1, 0.5, 2, 0.5, -0.8);
    if (k === 'ice') fx.spark(x, y + 0.5, z, 8, [0.8, 1.6, 2.4], 5);
  }
  explode(x, y, z, s) {
    const fx = this.fx;
    fx.glow(x, y, z, 9 * s, [3, 1.5, 0.5], 0.5, Math.max(0.25, this.flashK));
    for (let i = fx.many(26 * s); i > 0; i--) fx.add(FLAME, x + fx.r(-2, 2) * s, y + fx.r(-1, 2) * s, z + fx.r(-2, 2) * s, fx.r(-8, 8) * s, fx.r(2, 12) * s, fx.r(-8, 8) * s, fx.r(0.5, 1.1), 2.2 * s, 0.8, 2.6, 1.1, 0.3, -1, { r1: 1.2, g1: 0.2, b1: 0.03, drag: 2.5 });
    for (let i = fx.many(14 * s); i > 0; i--) fx.add(PUFF, x + fx.r(-3, 3) * s, y + fx.r(0, 3), z + fx.r(-3, 3) * s, fx.r(-4, 4) * s, fx.r(3, 8) * s, fx.r(-4, 4) * s, fx.r(2, 4), 2 * s, 5 * s, 0.1, 0.09, 0.09, 0.6, { drag: 1.2, wind: 0.5, lit: 1, spin: 0.4 });
    fx.spark(x, y, z, 40 * s, [3, 1.5, 0.4], 18 * s, 1);
    fx.debris(x, y, z, 24 * s, [0.15, 0.14, 0.14], 1.6 * s);
  }
  jag(x0, y0, z0, x1, y1, z1, n, amp) {
    const pts = [[x0, y0, z0]];
    for (let i = 1; i < n; i++) { const t = i / n; pts.push([x0 + (x1 - x0) * t + this.fx.r(-amp, amp), y0 + (y1 - y0) * t, z0 + (z1 - z0) * t + this.fx.r(-amp, amp)]); }
    pts.push([x1, y1, z1]); return pts;
  }
  bolt(x, y, z) {
    const pts = this.jag(x + this.fx.r(-6, 6), y + 40, z + this.fx.r(-6, 6), x, y, z, 12, 2.2);
    this.bolts.push({ pts, t: 0, life: 0.4, w: 0.5 });
    for (let i = 0; i < 2; i++) { const p = pts[3 + i * 4]; this.bolts.push({ pts: this.jag(p[0], p[1], p[2], p[0] + this.fx.r(-8, 8), p[1] - 10, p[2] + this.fx.r(-8, 8), 5, 1.2), t: 0, life: 0.25, w: 0.18 }); }
    this.fx.glow(x, y + 1, z, 7, [1.2, 1.5, 2.6], 0.3, Math.max(0.2, this.flashK) * 0.7);
    this.fx.spark(x, y, z, 20, [1.5, 2, 3], 12); this.fx.ring(x, y, z, 1, 7, [1.2, 1.6, 3], 0.4);
    this.skyFlash = 0.16 * this.flashK; this.shake(0.3);
  }

  // ------------------------------------------------------------ ambient emission from sim state
  emitWorld(dt) {
    const s = this.b.sim, fx = this.fx, q = fx.density;
    // random-sample cells; scale so each burning cell gets a fair share
    const samples = Math.floor(2600 * dt * 10 * (0.5 + q * 0.5));
    for (let n = 0; n < samples; n++) {
      const i = (fx.rnd() * N) | 0, x = i % W + fx.rnd(), z = ((i / W) | 0) + fx.rnd();
      const f = s.fire[i];
      if (f > 0) {
        const y = s.h[i] + (s.veg[i] > 0.4 ? fx.r(0, 2.2) : 0), tall = 0.8 + s.veg[i] * 1.3 + f * 0.5;
        if (fx.rnd() < 0.45 * q + 0.15) fx.flame(x, y, z, tall * fx.r(0.7, 1.3));
        if (fx.rnd() < 0.06 * q) fx.smoke(x, y + 3.5, z, 1.6, 0.1, 0.4, 3.5);
        if (fx.rnd() < 0.08 * q) fx.ember(x, y + 1, z);
        continue;
      }
      if (s.lava[i] > 0.05) {
        const y = s.h[i] + s.lava[i];
        if (fx.rnd() < 0.05 * q) fx.ember(x, y, z, 1);
        if (fx.rnd() < 0.012 * q) fx.smoke(x, y + 1, z, 1.4, 0.2, 0.22, 3);
        if (fx.rnd() < 0.01 * q) fx.spark(x, y, z, 3, [3, 1, 0.2], 4, 0.7);
        continue;
      }
      const d = s.w[i];
      if (d > 0.15) {
        const sp = Math.abs(s.vx[i]) + Math.abs(s.vy[i]);
        if (sp > 9 && fx.rnd() < 0.12 * q) { const y = s.h[i] + s.ice[i] + d; fx.add(DOT, x, y, z, s.vx[i] * 0.6, fx.r(2, 5), s.vy[i] * 0.6, 0.6, 0.16, 0.05, 0.85, 0.95, 1, 0.8, { grav: 16, lit: 0.7, stretch: 0.03 }); if (fx.rnd() < 0.15) fx.mist(x, y + 0.5, z, 1.2, [0.9, 0.95, 1], 0.18, 0.9); }
      } else if (s.t[i] > 300 && fx.rnd() < 0.03) fx.smoke(x, s.h[i], z, 0.8, 0.3, 0.2, 1.5);
      if (s.slide[i] > 0.5 && fx.rnd() < 0.3) fx.dust(x, s.h[i], z, 1.2);
    }
    // atmosphere
    const na = Math.ceil(AN * dt * 6);
    for (let n = 0; n < na; n++) {
      const a = (fx.rnd() * AN) | 0, x = (a % AW + fx.rnd()) * AD, z = (((a / AW) | 0) + fx.rnd()) * AD;
      const st = s.steam[a], cl = s.cloud[a], du = s.dust[a], sm = s.smoke[a];
      if (st > 0.4 && fx.rnd() < Math.min(0.4, st * 0.22) * q) fx.steam(x, this.gy(x, z) + fx.r(0, 2), z, 1.5 + Math.min(1.6, st * 0.4), Math.min(0.28, 0.12 + st * 0.05));
      if (cl > 0.4 && fx.rnd() < Math.min(0.5, cl * 0.2) * q) {
        const dark = clamp(1.05 - cl * 0.22, 0.45, 0.95);
        fx.add(PUFF, x, 27 + fx.r(0, 4), z, s.wu[a] * 0.5, 0.1, s.wv[a] * 0.5, fx.r(3, 5), 4, 7 + cl, dark, dark, dark * 1.05, Math.min(0.3, 0.1 + cl * 0.1), { wind: 0.5, lit: 0.7, fin: 0.3, spin: 0.1 });
      }
      if (cl > 0.55) {
        const cold = s.amb(idx(x, z)) < 2, y = this.gy(x, z);
        for (let k = fx.many(cl * 5); k > 0; k--) {
          const rx = x + fx.r(-3, 3), rz = z + fx.r(-3, 3);
          if (cold) fx.add(DOT, rx, y + fx.r(4, 16), rz, 0, -3, 0, 3, 0.13, 0.13, 1, 1, 1, 0.9, { wind: 1, floor: y, fin: 0.1 });
          else fx.add(STREAK, rx, y + fx.r(8, 20), rz, s.wu[a] * 0.5, -38, s.wv[a] * 0.5, 0.6, 0.05, 0.05, 0.6, 0.7, 0.9, 0.45, { stretch: 0.035, floor: y, fin: 0.05 });
        }
      }
      if (du > 0.5 && fx.rnd() < du * 0.08 * q) fx.dust(x, this.gy(x, z), z, 1.6, [0.6, 0.45, 0.3], 0.22);
      if (sm > 1.5 && fx.rnd() < 0.04 * q) fx.smoke(x, this.gy(x, z) + 9, z, 3, 0.12, 0.16, 4);
      // visible wind
      const gu = s.wu[a] - s.windU, gv = s.wv[a] - s.windV, g = Math.hypot(gu, gv);
      if ((g > 7 && fx.rnd() < 0.5 * q) || fx.rnd() < 0.004 * q) {
        const y = this.gy(x, z) + fx.r(1, 4);
        fx.add(STREAK, x, y, z, s.wu[a] * 1.3 - 0.01, 0, s.wv[a] * 1.3, fx.r(0.5, 1), g > 7 ? 0.13 : 0.07, 0.05, 0.95, 1.1, 1.05, g > 7 ? 0.55 : 0.18, { stretch: g > 7 ? 0.12 : 0.5, wind: 2, fin: 0.3 });
      }
    }
    // weather of the valley
    const look = this.b.def.sky;
    if (look === 2) for (let k = fx.many(dt * 60); k > 0; k--) fx.add(DOT, fx.r(0, W), 24, fx.r(0, H), 0, -3.5, 0, 7, 0.12, 0.12, 1, 1, 1, 0.8, { wind: 1.5, fin: 0.1 });
    if ((look === 0 || look === 5 || look === 1) && fx.rnd() < dt * 6 * q) { const x = fx.r(5, W - 5), z = fx.r(5, H - 5), i = idx(x, z); if (s.veg[i] > 0.5) fx.add(DOT, x, s.h[i] + 3, z, 0, -0.8, 0, 4, 0.13, 0.1, look === 1 ? 0.9 : 1, look === 1 ? 0.45 : 0.7, look === 1 ? 0.15 : 0.8, 0.9, { wind: 1.5, lit: 1 }); }
  }

  // ------------------------------------------------------------ per-frame
  frame(dt, alpha = 1) {
    const b = this.b, R = this.R; if (!b) return;
    this.t += dt; R.time = this.t;
    if (b.tick !== this.lastTick || this.dirty) { if (b.tick - this.lastTick >= (this.bakeEvery || 1) || this.dirty || b.tick < this.lastTick) { R.bake(); this.lastTick = b.tick; this.dirty = false; } }
    this.updateCamera(dt);
    R.begin();
    const s = b.sim, fx = this.fx;
    if (dt > 0 && F.on.particles) this.emitWorld(dt);

    // temple
    const T = b.temple, ty = s.sites.temple;
    const hurt = T.hurt > 0 ? T.hurt * 2 : 0;
    R.model('temple', T.x, ty, T.y, 1, this.templeRot ?? 0, 0, 0, 0, 1 + hurt * 0.6, 1 - hurt * 0.3, 1 - hurt * 0.3, 0, 0, 0, 0);
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 2);
    const orbY = ty + 12 + Math.sin(this.t * 1.5) * 0.4, asc = b.ascend > 0;
    R.model('crystal', T.x, orbY, T.y, 0.9 + (asc ? 0.5 : 0), this.t, 0, 0, 0, 0.5, 1.3, 1.8);
    R.sprite(T.x, orbY, T.y, 3 + pulse * 0.6 + this.asc * 4, 0.3, 0.8, 1.4, -(0.3 + this.asc * 0.3));
    if (T.hp < T.max * 0.5 && dt > 0 && fx.rnd() < dt * 8) fx.smoke(T.x + fx.r(-2, 2), ty + 5, T.y + fx.r(-2, 2), 1.5, 0.15, 0.4);

    // foundries
    b.forges.forEach((f, i) => {
      const fy = s.sites.forges[i], st = this.forgeFx[i] ||= { hit: 0, fall: 0, hp: f.hp };
      if (f.hp < st.hp - 0.5) st.hit = Math.min(1, st.hit + (st.hp - f.hp) / 60);
      st.hp = f.hp; st.hit = Math.max(0, st.hit - dt * 3);
      if (f.dead) {
        if (st.fall === 0) st.fall = 1;
        st.fall = Math.min(1, st.fall + dt * 1.5);
        if (st.fall < 1) R.model('forge' + (i % 4), f.x + fx.r(-0.3, 0.3), fy - st.fall * 7, f.y, 1, 0.4 + i, st.fall * 0.4, 0, 0, 0.6, 0.5, 0.5, 0, 1, 0, 0);
        R.model('ruin', f.x, fy - (1 - st.fall) * 2, f.y, 1.05, i);
        if (dt > 0 && fx.rnd() < dt * 5) fx.smoke(f.x + fx.r(-2, 2), fy + 1, f.y + fx.r(-2, 2), 1.8, 0.12, 0.4, 4);
        if (dt > 0 && fx.rnd() < dt * 10) fx.flame(f.x + fx.r(-1.5, 1.5), fy + 0.5, f.y + fx.r(-1.5, 1.5), 1.1);
        return;
      }
      const cold = clamp(-f.heat + (f.chillMark > 0 ? 0.5 : 0), 0, 1), hot = clamp(f.heat + (f.hotMark > 0 ? 0.4 : 0), 0, 1);
      const jit = st.hit * 0.15 + (f.purge && f.ward > f.wardMax - 1.5 ? 0.2 : 0);
      const dmg = 1 - f.hp / f.max;
      R.model('forge' + (i % 4), f.x + Math.sin(this.t * 60) * jit, fy - dmg * 0.8, f.y, 1.1, 0.4 + i * 1.3, dmg * 0.08, 0, 0, 1.25, 1.2, 1.2, st.hit * 0.25, hot * 0.8 + (f.hurtBy === 'fire' || f.hurtBy === 'lava' ? 0.5 : 0), cold, 0);
      // chimney smoke
      const rot = 0.4 + i * 1.3, chx = f.x + (0.3 * Math.cos(rot) + 0.2 * Math.sin(rot)) * 1.1, chz = f.y + (0.3 * Math.sin(rot) - 0.2 * Math.cos(rot)) * 1.1;
      if (dt > 0) {
        if (fx.rnd() < dt * 7) fx.smoke(chx, fy + 9.3 - dmg, chz, 1.5, 0.13, 0.5, 4);
        if (fx.rnd() < dt * 4) fx.ember(chx, fy + 9.3, chz, 1);
        if (dmg > 0.3 && fx.rnd() < dt * 12 * dmg) fx.flame(f.x + fx.r(-2.5, 2.5), fy + fx.r(2, 5), f.y + fx.r(-2.5, 2.5), 1.4);
        if (f.purge && f.ward > f.wardMax - 5 && fx.rnd() < dt * 14) { const a = fx.r(0, 6.28); fx.steam(f.x + Math.cos(a) * 6, fy, f.y + Math.sin(a) * 6, 1.5, 0.3); }
      }
      R.sprite(f.x, fy + 3, f.y, 6, 1.6, 0.5, 0.12, -(0.12 + 0.04 * Math.sin(this.t * 7 + i)));
      if (f.ward > 0) {
        const k = Math.min(1, f.ward * 2), fl = f.blocked > 0 ? 1.8 : 1;
        R.mark(f.x, f.y, 8, 1, 1.4 * fl, 0.5 * fl, 0.5, 0.8 * k);
        for (let r = 0; r < 3; r++) R.sprite(f.x, fy + 2 + r * 3, f.y, 8 - r * 1.8, 1.3, 0.4, 0.45, -(0.3 * k * fl), FLAT, this.t + r, 0, 0.035);
        R.sprite(f.x, fy + 4, f.y, 7, 1.0, 0.25, 0.2, -(0.08 * k * fl));
      } else if (f.chillMark > 0 || f.hotMark > 0) {
        const c = f.chillMark > 0;
        R.mark(f.x, f.y, 7 + pulse, 0, c ? 0.5 : 2, c ? 1.3 : 0.8, c ? 2.5 : 0.2, 0.9);
      }
    });

    this.drawUnits(dt, alpha);
    this.drawStrokes(dt);
    this.drawVortices(dt);

    // sim bodies
    for (const k of s.rocks) {
      const back = (1 - alpha) * 0.05, r = { x: k.x - k.vx * back, y: k.y - k.vy * back, z: k.z - k.vz * back, size: k.size, life: k.life + back, kind: k.kind };
      if (r.kind === 2) R.model('crystal', r.x, r.z, r.y, r.size * 1.2, r.life * 5, r.life * 3, 0, 0, 0.3, 0.5, 0.65);
      else R.model('boulder', r.x, r.z, r.y, r.size * 0.9, r.life * 5, r.life * 3, 0, 0, r.kind === 1 ? 2.2 : 1, r.kind === 1 ? 0.7 : 1, r.kind === 1 ? 0.3 : 1, 0, r.kind === 1 ? 1 : 0, 0);
      if (r.kind === 1) { R.sprite(r.x, r.z, r.y, 3, 2, 0.6, 0.1, -0.5); R.streak(r.x, r.z, r.y, 0.8, k.vx, k.vz, k.vy, 0.12, 2.2, 0.7, 0.15, -0.7); }
      if (dt > 0) { if (r.kind === 1) { fx.flame(r.x, r.z - 0.5, r.y, 1.1 * r.size); if (fx.rnd() < 0.4) fx.smoke(r.x, r.z, r.y, 0.9, 0.15, 0.35, 1.2); } else if (r.kind === 2) fx.add(GLOW, r.x, r.z, r.y, 0, 0, 0, 0.4, 0.6, 0, 0.8, 1.6, 2.6, -1); else if (fx.rnd() < 0.5) fx.dust(r.x, r.z, r.y, 0.6); }
    }
    for (const e of s.embers) R.sprite(e.x, e.z, e.y, 0.35, 3, 1.2, 0.3, -1);

    // guides and route previews
    if (this.routes) for (const rt of this.routes) this.drawPath(rt, [1.8, 0.3, 0.2], 0.8, 3, 0.5);
    if (this.guide) {
      const c = ELEMENTS[TECH[this.guide.tech].el].rgb, [sx, sz] = this.guide.path[0];
      R.mark(sx, sz, 2.5 + pulse * 0.8, 0, c[0], c[1], c[2], 1);
    }
    for (const m of this.pings || []) R.mark(m.x, m.y, 2 + (this.t * 3 % 1) * 4, 0, m.c[0] * 2, m.c[1] * 2, m.c[2] * 2, 1);

    // cursor
    const cu = this.cursor;
    if (cu && cu.on) { const c = cu.bad ? [1.5, 0.3, 0.3] : ELEMENTS[TECH[cu.tech].el].rgb; R.cursor = [cu.x, cu.y, cu.r, cu.a ?? 0.9]; R.cursorCol = [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8, 1]; }
    else R.cursor[3] = 0;

    fx.update(dt, s);
    fx.draw(R);
    this.drawBolts(dt);

    // grade
    this.hurt = Math.max(0, this.hurt - dt * 1.5);
    this.asc += ((asc ? 1 : 0) - this.asc) * Math.min(1, dt * 4);
    this.skyFlash = Math.max(0, (this.skyFlash || 0) - dt * 1.5);
    R.post.hurt = this.hurt * (0.4 + 0.6 * this.flashK) + (T.hp < T.max * 0.25 && !b.over ? 0.25 + 0.15 * pulse : 0);
    R.post.ascend = this.asc; R.post.flash = this.flashK;
    R.post.over = [0.8, 0.85, 1, this.skyFlash * 0.5];
    if (!this.mute) R.draw();
  }

  drawPath(pts, c, a, gap, size) {
    let acc = (this.t * 6) % gap;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], l = Math.hypot(x1 - x0, z1 - z0);
      for (; acc < l; acc += gap) { const x = x0 + (x1 - x0) * acc / l, z = z0 + (z1 - z0) * acc / l; this.R.sprite(x, this.gy(x, z) + 0.5, z, size, c[0], c[1], c[2], -a, FLAT); this.R.sprite(x, this.gy(x, z) + 0.6, z, size * 0.9, c[0], c[1], c[2], -a * 0.6); }
      acc -= l;
    }
  }

  drawBolts(dt) {
    const R = this.R;
    this.bolts = this.bolts.filter(b => (b.t += dt) < b.life);
    for (const b of this.bolts) {
      const k = (1 - b.t / b.life) * (0.4 + 0.6 * this.flashK);
      for (let i = 0; i < b.pts.length - 1; i++) {
        const p = b.pts[i], q = b.pts[i + 1], dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2];
        R.streak((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, b.w, dx, dy, dz, 0.55, 2, 2.4, 4, -k);
        R.streak((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, b.w * 5, dx, dy, dz, 0.55, 0.4, 0.5, 1.2, -k * 0.5);
      }
    }
    this.beams = this.beams.filter(b => (b.t += dt) < 1.6);
    for (const b of this.beams) { const k = 1 - b.t / 1.6; R.streak(b.x, b.y + 20, b.z, 3.5 * k + 1, 0, 40, 0, 0.5, 0.5, 1.0, 2.0, -k * 0.6); R.streak(b.x, b.y + 20, b.z, 1.0 * k + 0.3, 0, 40, 0, 0.5, 1.6, 2, 2.6, -k * 0.8); }
  }

  drawUnits(dt, alpha) {
    const R = this.R, b = this.b, s = b.sim, fx = this.fx, seen = this.seen ||= new Set();
    seen.clear();
    const zk = (this.free ? clamp(0.6 + R.cam.dist / 110, 1, 1.75) : clamp(1.75 / Math.sqrt(this.zoom), 1.15, 1.75)) * (this.unitK || 1);
    for (const u of b.units) {
      seen.add(u.id);
      let o = this.bodies.get(u.id);
      const ux = u.px !== undefined ? u.px + (u.x - u.px) * alpha : u.x, uz = u.py !== undefined ? u.py + (u.y - u.py) * alpha : u.y;
      if (!o) { o = { x: ux, z: uz, rot: Math.atan2(u.fy, u.fx), ph: u.id, y: 0, born: 0, s: 1 }; o.y = R.groundAt(ux, uz); this.bodies.set(u.id, o); }
      const k = Math.min(1, dt * 18);
      const mx = ux - o.x, mz = uz - o.z;
      if (dt > 0) { o.x += mx * (u.px !== undefined ? 1 : k); o.z += mz * (u.px !== undefined ? 1 : k); }
      const sp = dt > 0 ? Math.hypot(mx, mz) / Math.max(dt, 0.001) : 0;
      o.sp = (o.sp || 0) + (Math.min(sp, 12) - (o.sp || 0)) * Math.min(1, dt * 8);
      o.born = Math.min(1, o.born + dt * 4);
      const want = Math.atan2(u.fy, u.fx); let dr = want - o.rot; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
      o.rot += dr * Math.min(1, dt * 10);
      const i = idx(o.x, o.z), g = R.groundAt(o.x, o.z), wl = g + s.w[i];
      const U = u.d, uk = U.mass > 5 ? 0.6 + zk * 0.25 : U.flies ? zk * 0.7 : zk;
      const full = U.size * uk, size = full * (F.on.squash ? 0.3 + 0.7 * o.born + Math.sin(o.born * Math.PI) * 0.25 : 1);
      o.s = full;
      let y = g;
      if (U.flies) y = Math.max(g, wl, 6) + u.z;
      else { if (s.w[i] > 0.8) y = Math.max(g, wl - 1.1 * size); if (u.state === 1) y -= 0.35; y += u.z; }
      o.y = Math.abs(y - o.y) > 4 || u.air ? y : o.y + (y - o.y) * Math.min(1, dt * 20);
      const moving = clamp(o.sp / 3, 0, 1);
      if (!(u.frozen > 0)) o.ph += dt * (U.flies ? 9 : u.state >= 2 ? 10 : 4 + o.sp * 2.4) * (U.mass > 5 ? 0.5 : 1);
      const tilt = u.air ? Math.sin(o.ph * 0.2) * 0.5 + (o.spin = (o.spin || 0) + dt * 9) : u.swim ? -0.5 : -0.12 * moving;
      if (!u.air) o.spin = 0;
      const bob = U.flies ? 0 : Math.abs(Math.sin(o.ph)) * 0.12 * moving;
      R.model(u.kind, o.x, o.y + bob, o.z, size, o.rot, tilt, o.ph, u.frozen > 0 ? 0 : Math.max(moving, u.state >= 2 || U.flies ? 1 : 0.1),
        1.15, 1.1, 1.1, u.hitT > 0.1 && u.frozen <= 0 && (this.t * 10 + u.id) % 3 < 1 ? 0.3 : 0, u.burn > 0 ? 0.9 : 0, u.frozen > 0 ? 1 : u.chill * 0.5, 0, U.mass > 5 ? 1.5 : 0);
      // contact shadow and a hostile ring so bodies read against any ground
      {
        R.sprite(o.x, Math.max(g, s.w[i] > 0.8 ? wl : g) + 0.3, o.z, (U.r + 0.3) * uk, 0, 0, 0, 0.4, FLAT);
        if (this.rings !== false && !U.flies) R.sprite(o.x, (s.w[i] > 0.8 ? wl : g) + 0.35, o.z, (U.r * 0.9 + 0.3) * uk, 1.0, 0.16, 0.08, 0.75, FLAT, 0, 0, 0.13);
      }
      if (u.frozen > 0) R.model('crystal', o.x, o.y + size * 0.8, o.z, size * 0.9, o.rot, 0.2, 0, 0, 0.25, 0.45, 0.6);
      if (dt > 0) {
        if (u.burn > 0 && fx.rnd() < dt * 20) fx.flame(o.x, o.y + size * 0.6, o.z, 0.7);
        if (u.swim && fx.rnd() < dt * 4) fx.splash(o.x, wl, o.z, 2, 0.5);
        if (u.state === 2 && fx.rnd() < dt * 5) fx.dust(o.x + u.fx, o.y + 0.5, o.z + u.fy, 0.7);
        if (U.flies && fx.rnd() < dt * 15) fx.add(GLOW, o.x - u.fx, o.y, o.z - u.fy, 0, 0, 0, 0.4, 0.4, 0.1, 2, 0.8, 0.3, -0.6);
      }
    }
    for (const id of this.bodies.keys()) if (!seen.has(id)) this.bodies.delete(id);
    this.corpses = this.corpses.filter(c => (c.t += dt) < 1.6);
    for (const c of this.corpses) {
      const g = this.gy(c.x, c.z);
      if (c.cause === 'shatter') continue;
      if (c.cause === 'drown' || c.cause === 'lava') { c.y -= dt * 1.5; }
      else { c.vy -= 25 * dt; c.y = Math.max(g, c.y + c.vy * dt); if (c.y > g) { c.x += c.vx * dt; c.z += c.vz * dt; } }
      const ch = c.cause === 'burn' || c.cause === 'lava' ? 0.25 : 0.8, sink = Math.max(0, c.t - 1) * 2;
      R.model(c.kind, c.x, c.y - sink + 0.2, c.z, c.s, c.rot, Math.min(1.5, c.t * 6), 0, 0, ch, ch, ch, Math.max(0, 0.6 - c.t * 4), c.cause === 'burn' ? 1 - c.t / 1.6 : 0, c.cause === 'freeze' ? 1 : 0);
    }
  }

  // Each bender is present as a hovering adept; strokes leave trails of their element.
  drawStrokes(dt) {
    const b = this.b, R = this.R, fx = this.fx;
    for (const p of b.players.values()) {
      let w = this.wisps.get(p.id);
      const mine = p.id === this.me;
      const st = p.s;
      let tx = st ? st.x : p.x, tz = st ? st.y : p.y;
      if (mine && this.cursor?.on && !st) { tx = this.cursor.x; tz = this.cursor.y; }
      if (mine && this.cursor?.on && st && this.cursor.live) { tx = this.cursor.x; tz = this.cursor.y; }
      if (!w) { w = { x: tx, z: tz + 6, y: this.gy(tx, tz) + 8, rot: 0, trail: [], lx: tx, lz: tz, act: 0 }; this.wisps.set(p.id, w); }
      w.seen = this.t;
      const col = SLOT_COL[p.slot % 4] || SLOT_COL[0];
      // hover off to one side of the stroke so the work stays in view
      const side = p.slot % 2 ? -1 : 1, ang = R.cam.yaw + side * 1.9, back = 9;
      const hx = tx + Math.sin(ang) * back, hz = tz + Math.cos(ang) * back;
      const k = 1 - Math.exp(-(st ? 7 : 3.5) * dt);
      const ox = w.x, oz = w.z;
      w.x += (clamp(hx, 2, W - 2) - w.x) * k; w.z += (clamp(hz, 2, H - 2) - w.z) * k;
      w.y += (Math.max(this.gy(w.x, w.z), this.gy(tx, tz)) + 7 + Math.sin(this.t * 2 + p.slot) * 0.5 - w.y) * k;
      const want = Math.atan2(tz - w.z, tx - w.x); let dr = want - w.rot; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); w.rot += dr * Math.min(1, dt * 8);
      w.act += ((st ? 1 : 0) - w.act) * Math.min(1, dt * 10);
      const showAdept = this.adepts !== false && (!mine || this.showMine !== false);
      const el = st ? ELEMENTS[TECH[st.tech].el].rgb : [col[0] * 1.5, col[1] * 1.5, col[2] * 1.5];
      if (showAdept) {
        const sp = Math.hypot(w.x - ox, w.z - oz) / Math.max(dt, 1e-3);
        const sc = (this.free ? clamp(0.8 + R.cam.dist / 120, 1.1, 1.7) : 1.7) * (b.ascend > 0 ? 1.25 : 1);
        R.model('adept', w.x, w.y, w.z, sc, w.rot, -Math.min(0.35, sp * 0.02) - w.act * 0.15, this.t * 8, 0.4 + w.act, col[0] * 1.1, col[1] * 1.1, col[2] * 1.1, 0, 0, 0, 0, -1);
        R.sprite(w.x, w.y - 0.2, w.z, 2.2, el[0], el[1], el[2], -0.5, FLAT, this.t * 3, 0, 0.15);
        R.sprite(w.x, w.y + 1.5, w.z, b.ascend > 0 ? 6 : 3, el[0] * 0.5, el[1] * 0.5, el[2] * 0.5, -(0.12 + w.act * 0.2));
        if (b.ascend > 0) for (let e = 0; e < 4; e++) { const a = this.t * 3 + e * 1.571, c = ELEMENTS[e].rgb; R.sprite(w.x + Math.cos(a) * 3, w.y + 1.8 + Math.sin(a * 2) * 0.5, w.z + Math.sin(a) * 3, 0.9, c[0] * 1.5, c[1] * 1.5, c[2] * 1.5, -1); }
      }
      if (st) {
        const ty = this.gy(tx, tz);
        const last = w.trail[w.trail.length - 1];
        if (!last || Math.hypot(last[0] - tx, last[2] - tz) > 0.6) w.trail.push([tx, ty + 0.8, tz, this.t, st.tech]);
        if (showAdept && w.act > 0.1) this.drawStream(w, tx, ty, tz, st.tech, el);
        if (st.tech === 0 && (st.dx || st.dy)) this.drawWave(st, tx, ty, tz, w.act);
        if (dt > 0) this.strokeFx(st, tx, ty, tz, w, dt);
        if (!mine && !this.free) R.mark(tx, tz, TECH[st.tech].r, 1, col[0] * 1.5, col[1] * 1.5, col[2] * 1.5, 0.6);
      }
      w.lx = tx; w.lz = tz;
      while (w.trail.length && (this.t - w.trail[0][3] > 0.6 || w.trail.length > 60)) w.trail.shift();
      for (let i = 1; i < w.trail.length; i++) {
        const a = w.trail[i - 1], c = w.trail[i], life = 1 - (this.t - c[3]) / 0.6, cc = ELEMENTS[TECH[c[4]].el].rgb;
        const dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2];
        if (dx * dx + dz * dz > 100) continue;
        R.streak((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2, 0.7 * life + 0.2, dx, dy, dz, 0.75, cc[0], cc[1], cc[2], -(c[4] === 0 ? 0.25 : 0.6) * life);
      }
    }
    for (const [id, w] of this.wisps) if (w.seen !== this.t) this.wisps.delete(id);
  }

  // A ribbon of element arcing from the adept's hands to the ground.
  drawStream(w, tx, ty, tz, tech, c) {
    const R = this.R, el = TECH[tech].el, n = 14;
    const sx = w.x + Math.cos(w.rot) * 1.2, sy = w.y + 2.4, sz = w.z + Math.sin(w.rot) * 1.2;
    let px = sx, py = sy, pz = sz;
    for (let i = 1; i <= n; i++) {
      const t = i / n, arc = Math.sin(t * Math.PI) * 3;
      const wob = Math.sin(t * 9 - this.t * 14) * 0.7 * Math.sin(t * Math.PI);
      const nx = -Math.sin(w.rot) * wob, nz = Math.cos(w.rot) * wob;
      const x = sx + (tx - sx) * t + nx, y = sy + (ty + 0.5 - sy) * t + arc, z = sz + (tz - sz) * t + nz;
      const mx = (x + px) / 2, my = (y + py) / 2, mz = (z + pz) / 2, dx = x - px, dy = y - py, dz = z - pz;
      const wd = (0.25 + t * 0.6) * w.act;
      if (el === 1) { if (i % 3 === 0) R.model('boulder', x, y, z, 0.35 + (i % 2) * 0.2, this.t * 4 + i, i, 0, 0); R.streak(mx, my, mz, wd, dx, dy, dz, 0.8, c[0], c[1], c[2], -0.25); }
      else if (el === 0) { R.streak(mx, my, mz, wd * 0.8, dx, dy, dz, 0.8, tech === 1 ? 0.6 : 0.08, tech === 1 ? 0.8 : 0.4, tech === 1 ? 1.0 : 0.8, 0.8 * w.act, 7, 0.6, i * 0.1); R.streak(mx, my, mz, wd * 0.3, dx, dy, dz, 0.8, 0.8, 1.3, 1.8, -0.4); }
      else if (el === 2) { R.streak(mx, my, mz, wd * 1.5, dx, dy, dz, 0.8, 1.8, 0.45, 0.08, -0.6); R.streak(mx, my, mz, wd * 0.5, dx, dy, dz, 0.8, 2.4, 1.4, 0.5, -0.6); }
      else R.streak(mx, my, mz, wd * 0.8, dx, dy, dz, 0.8, c[0], c[1], c[2], -0.3);
      px = x; py = y; pz = z;
    }
  }

  // The curling crest of a driven wave.
  drawWave(st, x, y, z, act) {
    const R = this.R, dx = st.dx, dz = st.dy, big = (st.src ? 1 : 0.55) * (st.power > 1 ? 1.3 : 1) * act;
    const half = 4.2 * (0.6 + big * 0.5), n = 12;
    for (let i = 0; i <= n; i++) {
      const u = i / n * 2 - 1, env = Math.sqrt(Math.max(0, 1 - u * u)), back = u * u * 2.5;
      const cx = x - dz * u * half - dx * back, cz = z + dx * u * half - dz * back, hgt = (4.2 + Math.sin(this.t * 9 + i) * 0.4) * env * big;
      let px = cx - dx * 3 * big, py = y, pz = cz - dz * 3 * big;
      for (let k = 1; k <= 4; k++) {
        const t = k / 4, a = t * 2.6, f = -3 + Math.sin(a) * 3.4 + t, up = (1 - Math.cos(a)) * 0.55;
        const qx = cx + dx * f * big, qy = y + up * hgt * 1.3, qz = cz + dz * f * big;
        const crest = t > 0.7;
        R.streak((px + qx) / 2, (py + qy) / 2, (pz + qz) / 2, (1.0 - t * 0.35) * (0.5 + big * 0.6), qx - px, qy - py, qz - pz, 0.75,
          crest ? 0.6 : 0.02 + t * 0.1, crest ? 0.72 : 0.14 + t * 0.25, crest ? 0.85 : 0.4 + t * 0.25, 0.8 * Math.min(1, act) * (0.35 + env * 0.65), 7, 0.6, i * 0.13);
        px = qx; py = qy; pz = qz;
      }
    }
  }

  strokeFx(st, x, y, z, w, dt) {
    const fx = this.fx, r = TECH[st.tech].r * (st.power > 1 ? B.ascendRadius : 1), n = k => fx.many(k * dt * (st.power > 1 ? 1.5 : 1));
    const rx = () => x + fx.r(-r, r) * 0.7, rz = () => z + fx.r(-r, r) * 0.7;
    const dx = st.dx || 0, dz = st.dy || 0;
    switch (st.tech) {
      case 0:
        for (let i = n(st.src ? 60 : 50); i > 0; i--) { const wh = fx.rnd() < 0.2; fx.add(DOT, rx(), y + 0.5, rz(), dx * 12 + fx.r(-3, 3), fx.r(4, 11), dz * 12 + fx.r(-3, 3), 0.7, fx.r(0.15, 0.32), 0.08, wh ? 0.85 : 0.3, wh ? 0.95 : 0.62, wh ? 1 : 0.95, 0.85, { grav: 26, stretch: 0.035, lit: 0.7, floor: y - 1 }); }
        for (let i = n(st.src ? 16 : 10); i > 0; i--) fx.add(PUFF, rx(), y + 0.8, rz(), dx * 10, 2, dz * 10, 0.7, 0.9, 2.0, 0.35, 0.65, 0.95, 0.4, { drag: 2, lit: 0.8 });
        for (let i = n(5); i > 0; i--) fx.add(PUFF, rx(), y + 1.4, rz(), dx * 8, 1.5, dz * 8, 0.8, 0.8, 2.0, 0.85, 0.93, 1, 0.25, { drag: 2, lit: 0.8 });
        break;
      case 1:
        for (let i = n(30); i > 0; i--) fx.mist(rx(), y + 0.6, rz(), 1.8, [0.75, 0.9, 1.1], 0.35, 1);
        for (let i = n(50); i > 0; i--) fx.add(GLOW, rx(), y + fx.r(0.3, 3), rz(), 0, -1, 0, 0.6, 0.35, 0, 0.8, 1.6, 2.6, -1);
        if (fx.rnd() < dt * 12) this.shards(rx(), rz());
        break;
      case 2: case 3:
        for (let i = n(40); i > 0; i--) fx.debris(rx(), y, rz(), 1, [0.42, 0.35, 0.28], 0.9);
        for (let i = n(22); i > 0; i--) fx.dust(rx(), y, rz(), 1.5);
        this.trauma = Math.max(this.trauma, 0.12 * (st.o === this.me ? 1 : 0));
        break;
      case 4:
        for (let i = n(80); i > 0; i--) fx.flame(rx(), y, rz(), fx.r(1.2, 2.2), dx * 8, dz * 8);
        for (let i = n(30); i > 0; i--) fx.ember(rx(), y + 1, rz(), 4);
        break;
      case 5:
        for (let i = n(26); i > 0; i--) fx.flame(rx(), y, rz(), fx.r(0.8, 1.5));
        for (let i = n(40); i > 0; i--) fx.spark(x, y + 0.5, z, 1, [3, 1.4, 0.3], 9, 0.7);
        for (let i = n(10); i > 0; i--) fx.smoke(rx(), y + 1, rz(), 1.3, 0.15, 0.35, 2);
        this.R.sprite(x, y + 1, z, 4.5, 2, 0.6, 0.1, -0.35);
        break;
      case 6:
        for (let i = n(110); i > 0; i--) {
          const a = fx.r(0, 6.28), gx = dx || dz ? dx : Math.cos(a), gz = dx || dz ? dz : Math.sin(a), sp = fx.r(24, 38);
          fx.add(STREAK, x + fx.r(-r, r) - gx * 6, y + fx.r(0.6, 5), z + fx.r(-r, r) - gz * 6, gx * sp, fx.r(-1, 1.5), gz * sp, fx.r(0.5, 0.8), fx.r(0.12, 0.26), 0.06, 0.95, 1.15, 1.1, 0.75, { stretch: 0.13, fin: 0.3 });
        }
        for (let i = n(16); i > 0; i--) fx.add(STREAK, rx() - dx * 4, y + fx.r(1, 4), rz() - dz * 4, dx * 26 + 0.1, 0.5, dz * 26, 0.7, 0.9, 1.4, 0.9, 1.05, 1.05, 0.22, { stretch: 0.12, fin: 0.3 });
        for (let i = n(30); i > 0; i--) fx.add(DOT, rx(), y + 0.5, rz(), dx * 20 + fx.r(-3, 3), fx.r(2, 7), dz * 20 + fx.r(-3, 3), 0.9, 0.16, 0.1, 0.45, 0.5, 0.22, 1, { grav: 8, drag: 0.8, lit: 1 });
        for (let i = n(12); i > 0; i--) fx.add(PUFF, rx(), y + 0.5, rz(), dx * 16, 0.5, dz * 16, 1, 1, 2.5, 0.75, 0.72, 0.64, 0.2, { drag: 1, lit: 1 });
        break;
    }
  }
  shards(x, z) { (this.ices ||= []).push({ x, z, y: this.gy(x, z), t: 0, r: this.fx.r(0, 6), s: this.fx.r(0.5, 1.1), tilt: this.fx.r(-0.5, 0.5) }); }

  drawVortices(dt) {
    const R = this.R, fx = this.fx, s = this.b.sim;
    if (this.ices) {
      this.ices = this.ices.filter(c => (c.t += dt) < 1.4);
      for (const c of this.ices) { const k = Math.min(1, c.t * 8) * Math.min(1, (1.4 - c.t) * 3); R.model('crystal', c.x, c.y + 0.4 * k, c.z, c.s * k + 0.01, c.r, c.tilt, 0, 0, 0.3, 0.5, 0.65); }
    }
    for (const sv of s.vortices) {
      // glide between simulation ticks
      const cen = sv._c ||= { x: sv.x, y: sv.y, age: 0 }, g = 1 - Math.exp(-22 * dt);
      cen.x += (sv.x - cen.x) * g; cen.y += (sv.y - cen.y) * g; cen.age += dt;
      const v = { x: cen.x, y: cen.y, kind: sv.kind, life: sv.life, power: sv.power };
      const y = this.gy(v.x, v.y), c = VORTEX_COL[v.kind] || VORTEX_COL[0], fire = v.kind === 1;
      const grow = Math.min(1, 0.25 + cen.age * 2.5);
      const k = Math.min(1, v.life / 0.8) * (v.power || 1) * (1 - (1 - grow) * (1 - grow)), hgt = 15 * k;
      // a funnel wound from helical ribbons around a dense core
      const kk = Math.min(1, k), arms = 5, segs = 22;
      const at = (t, arm) => {
        const a = this.t * 8 - t * 11 + arm * 6.283 / arms, rad = (0.7 + t * t * 4.6 + t * 1.2) * k;
        return [v.x + Math.cos(a) * rad + Math.sin(this.t * 2 + t * 3) * t * 1.4, y + t * hgt, v.y + Math.sin(a) * rad + Math.cos(this.t * 1.7 + t * 2) * t * 0.8, a, rad];
      };
      for (let i = 0; i < 12; i++) {
        const t = i / 12, q = at(t, 0), cx = v.x + Math.sin(this.t * 2 + t * 3) * t * 1.4, cz = v.y + Math.cos(this.t * 1.7 + t * 2) * t * 0.8;
        if (fire) R.sprite(cx, q[1] + 0.8, cz, q[4] * 1.1 + 0.6, 1.9, 0.75 - t * 0.45, 0.1, -0.9 * kk, FLAME, 0, i * 0.37 + Math.floor(this.t * 3) * 0.11);
        else R.sprite(cx, q[1] + 0.6, cz, q[4] * 1.25 + 0.5, c[0] * 0.72, c[1] * 0.72, c[2] * 0.75, (v.kind ? 0.4 : 0.18) * kk * (1 - t * 0.5), PUFF, this.t * 3 + i * 2, i * 0.21, 0.05, 0.8);
      }
      for (let arm = 0; arm < arms; arm++) {
        let p0 = at(0, arm);
        for (let i = 1; i <= segs; i++) {
          const t = i / segs, p1 = at(t, arm), dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
          const mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2, mz = (p0[2] + p1[2]) / 2, fade = kk * (1 - t * t * 0.8);
          if (fire) R.streak(mx, my, mz, 0.5 + t * 0.9, dx, dy, dz, 0.8, c[0] * 0.8, c[1] * (0.9 - t * 0.6), c[2] * 0.5, -0.45 * fade);
          else {
            R.streak(mx, my, mz, 0.4 + t * 0.8, dx, dy, dz, 0.8, c[0] * 0.85, c[1] * 0.85, c[2] * 0.85, (v.kind ? 0.42 : 0.2) * fade, 7, 0.8, arm * 0.3);
            if (arm % 2 === 0) R.streak(mx, my + 0.3, mz, 0.14 + t * 0.1, dx, dy, dz, 0.8, 1, 1.15, 1.15, -0.6 * fade);
          }
          p0 = p1;
        }
      }
      if (fire) R.sprite(v.x, y + 5, v.y, 8, 2, 0.6, 0.1, -0.2 * k);
      R.sprite(v.x, y + 0.4, v.y, 7 * k, 0, 0, 0, 0.3, FLAT);
      if (dt <= 0) continue;
      for (let i = fx.many(dt * 70); i > 0; i--) {
        const o = { swirl: cen, ang: fx.r(0, 6.28), om: fx.r(5, 8), rad: fx.r(1, 3.5) * k, vr: fx.r(2, 4) };
        if (fire) fx.add(FLAME, v.x, y, v.y, 0, fx.r(8, 16), 0, 1, 1.6, 0.8, 2.6, 1, 0.25, -0.8, { ...o, r1: 1.3, g1: 0.2, b1: 0.05 });
        else if (v.kind === 2) fx.add(DOT, v.x, y, v.y, 0, fx.r(8, 16), 0, 1, 0.25, 0.15, 0.7, 0.88, 1, 0.8, { ...o, lit: 0.7 });
        else if (fx.rnd() < 0.3) fx.add(PUFF, v.x, y + fx.r(0, 1.5), v.y, 0, fx.r(1, 5), 0, 1.0, 1.0, 2.2, c[0] * 0.8, c[1] * 0.8, c[2] * 0.8, v.kind ? 0.3 : 0.16, { ...o, rad: fx.r(1.5, 4) * k, vr: fx.r(1, 2.5), lit: 0.9 });
        else fx.add(DOT, v.x, y, v.y, 0, fx.r(6, 14), 0, 1, 0.14, 0.1, v.kind === 5 ? 1 : 0.4, v.kind === 5 ? 1 : 0.36, v.kind === 5 ? 1 : 0.25, 0.9, o);
      }
    }
  }
}
