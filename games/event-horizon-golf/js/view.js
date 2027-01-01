// Turns simulation state into things on screen: golfers, balls, trails,
// particles, the aim preview and the camera rig.
import { K } from './fx.js';
import { model, mul, v3, rng } from './gl.js';
import { FEEL } from './tuning.js';
import { islandAt, DT } from './physics.js';

const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const damp = (k, dt) => 1 - Math.exp(-k * dt);
const easeOut = t => 1 - (1 - t) ** 3;
const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const ease = { out: easeOut, inOut: easeInOut, back: t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2 };

// ---------------------------------------------------------------- particles
export class Particles {
  constructor(seed = 1) { this.list = []; this.r = rng(seed); this.max = 900; }
  add(p) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({ vx: 0, vy: 0, vz: 0, life: 0.6, age: 0, size: 6, grow: 0, drag: 2, g: 0, c: [1, 1, 1], a: 1, k: K.glow, ...p });
  }
  burst(x, y, z, n, o = {}) {
    const r = this.r;
    for (let i = 0; i < n; i++) {
      const a = o.dir !== undefined ? o.dir + (r() - 0.5) * (o.spread ?? 1.5) : r() * TAU;
      const s = (o.speed ?? 150) * (0.35 + r() * 0.8);
      const up = o.up ?? 0.6;
      this.add({
        x, y, z, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: (o.flat ? 0 : (r() * up + (o.lift || 0)) * s),
        life: (o.life ?? 0.6) * (0.6 + r() * 0.7), size: (o.size ?? 6) * (0.6 + r() * 0.8), grow: o.grow ?? -0.6,
        drag: o.drag ?? 3, g: o.g ?? 0, c: Array.isArray(o.c?.[0]) ? o.c[i % o.c.length] : o.c || [1, 1, 1], a: o.a ?? 1, k: o.k ?? K.glow,
        streak: o.streak, rot: r() * 6, well: o.well,
      });
    }
  }
  ring(x, y, z, r0, r1, c, life = 0.5, w = 4, a = 1) { this.add({ x, y, z, ring: [r0, r1, w], c, life, a }); }
  update(dt) {
    const L = this.list; let n = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.age += dt;
      if (p.age >= p.life) continue;
      if (p.well) { // spiral inward
        const w = p.well; w.a += dt * w.w; w.r *= Math.exp(-dt * w.k); w.w += dt * 3;
        p.x = w.x + Math.cos(w.a) * w.r; p.y = w.y + Math.sin(w.a) * w.r;
      } else {
        const d = Math.exp(-p.drag * dt);
        p.vx *= d; p.vy *= d; p.vz = p.vz * d - p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      }
      L[n++] = p;
    }
    L.length = n;
  }
  draw(fx) {
    for (const p of this.list) {
      const t = p.age / p.life, a = p.a * (1 - t) * Math.min(1, t * 12 + 0.3);
      if (p.ring) { const [r0, r1, w] = p.ring; fx.ring(p.x, p.y, p.z, r0 + (r1 - r0) * easeOut(t), w * (1 - t * 0.6), p.c, a); continue; }
      const s = Math.max(0.1, p.size * (1 + p.grow * t));
      if (p.streak) fx.seg(p.x - p.vx * 0.05, p.y - p.vy * 0.05, p.z - p.vz * 0.05, p.x, p.y, p.z, s * 0.3, s, p.c, 0, a);
      else fx.spr(p.x, p.y, p.z, s, p.c, a, p.k, 0, p.k === K.spark || p.k === K.diamond ? p.rot + p.age * 3 : 0);
    }
  }
  clear() { this.list.length = 0; }
}

// ---------------------------------------------------------------- actor
const mA = new Float32Array(16), mB = new Float32Array(16);

export class Actor {
  constructor(color = 0, name = '') {
    this.ci = color; this.name = name;
    this.x = 0; this.y = 0; this.z = 0;
    this.trail = []; this.path = [];
    this.mode = 'rest'; // rest | fly | sink | gone | hidden
    this.t = 0; this.alpha = 1;
    this.g = { x: 0, y: 0, face: 0, swing: 0, vis: 1, hop: 0, look: 0, swingT: -1, power: 0, cheer: 0, sad: 0 };
    this.aim = 0; this.power = 0; this.squash = 0; this.stretch = 0;
    this.pad = 0; this.onPad = false; this.lift = 0; this.ball = null;
  }
  place(c, x, y, face, instant = true) {
    this.x = x; this.y = y; this.z = 0; this.mode = 'rest'; this.t = 0; this.ball = null; this.lift = 0;
    this.aim = face; this.power = 0; this.trail.length = 0;
    this.onPad = islandAt(c, x, y, 1) < 0;
    this.padX = x; this.padY = y;
    if (instant) { this.g.face = face; this.pad = this.onPad ? 1 : 0; this.g.vis = 1; this.snapGolfer(); }
    this.g.swingT = -1; this.g.swing = 0; this.g.cheer = 0; this.g.sad = 0;
    this.appear = instant ? 1 : 0;
  }
  golferSpot(face) {
    // Stand to the left of the line of play, facing the ball.
    const d = (21 * FEEL.golferScale + 1) * (this.scale || 1);
    return [this.padX - Math.sin(face) * d, this.padY + Math.cos(face) * d];
  }
  snapGolfer() { [this.g.x, this.g.y] = this.golferSpot(this.g.face); }
  strike(ball, power) {
    this.ball = ball; this.mode = 'fly'; this.t = 0; this.trail.length = 0; this.path = [[ball.x, ball.y, 0]];
    this.g.swingT = 0; this.g.power = power; this.g.club = ball.club;
    this.flyT = 0; this.est = Math.max(0.3, ball.carry0); this.squash = 1; this.speed = 0;
    this.lastPortal = 0;
  }
  // Called after each sim step for this actor's ball.
  sample(b) {
    if (b.portals !== this.lastPortal) { this.lastPortal = b.portals; this.trail.push(null); this.path.push(null); }
    if (b.n % 2 === 0) {
      this.trail.push({ x: b.x, y: b.y, z: this.z, t: this.flyT });
      if (b.n % 6 === 0) this.path.push([b.x, b.y, this.z]);
    }
    this.flyT += DT;
  }
  update(dt, alpha = 1) {
    this.t += dt;
    const g = this.g;
    this.appear = Math.min(1, (this.appear ?? 1) + dt * 4);
    this.squash = Math.max(0, this.squash - dt * 5);
    this.boost = Math.max(0, (this.boost || 0) - dt * 1.2);
    if (this.mode === 'fly' && this.ball) {
      const b = this.ball;
      this.x = b.px + (b.x - b.px) * alpha; this.y = b.py + (b.y - b.py) * alpha;
      this.speed = Math.hypot(b.vx, b.vy);
      let target = 0;
      if (b.mode === 'fly') {
        const used = 1 - b.carry / Math.max(0.01, b.carry0);
        const h = FEEL.flightLiftU * clamp(b.carry0 / 1.6, 0.35, 1.2);
        target = h * Math.sin(Math.PI * clamp(0.08 + used * 0.92, 0, 1)) ;
        target = Math.max(target, 6 * (1 - used));
      } else if (b.mode === 'fall') target = 10;
      this.z += (target - this.z) * damp(b.mode === 'roll' || b.mode === 'brake' ? 22 : 10, dt);
      if (this.speed > 1) this.heading = Math.atan2(b.vy, b.vx);
    }
    const life = this.trailSec || FEEL.trailSec;
    while (this.trail.length && (!this.trail[0] || this.flyT - this.trail[0].t > life)) this.trail.shift();
    if (this.mode !== 'fly') this.flyT = (this.flyT || 0) + dt;

    // golfer
    if (this.mode === 'rest') {
      let d = this.aim - g.face; d = Math.atan2(Math.sin(d), Math.cos(d));
      g.face += d * damp(18, dt);
      this.snapGolfer();
      const back = this.power * (this.club === 1 ? 0.7 : 2.1);
      g.swing += (back - g.swing) * damp(25, dt);
      g.vis = Math.min(1, g.vis + dt * 4);
      this.pad += ((this.onPad ? 1 : 0) - this.pad) * damp(10, dt);
    } else {
      if (g.swingT >= 0) {
        g.swingT += dt;
        const end = -(g.club === 1 ? 0.6 : 2.3) * (0.5 + g.power * 0.5);
        g.swing += (end - g.swing) * damp(g.swingT < 0.3 ? 30 : 4, dt);
        if (g.swingT > 1.2 && this.mode === 'fly') g.swing *= 1 - damp(3, dt);
      }
      if (this.mode === 'fly' && this.t > 1.6) { g.vis = Math.max(0, g.vis - dt * 2.5); this.pad = Math.max(0, this.pad - dt * 2.5); }
    }
    g.hop = g.cheer > 0 ? Math.abs(Math.sin(this.t * 9)) * 12 * Math.min(1, g.cheer) : 0;
  }

  drawSolid(r) {
    if (this.mode === 'hidden') return;
    const G = r.golfer(this.ci), g = this.g, S = FEEL.golferScale * (this.scale || 1);
    const R = FEEL.ballDrawU * (this.scale || 1);
    if (this.pad > 0.02 && (this.crowd || 0) < 0.5) {
      const [gx, gy] = [g.x, g.y];
      const px = (gx + this.padX) / 2, py = (gy + this.padY) / 2;
      r.draw(G.pad, px, py, -0.5 + Math.sin(r.time * 2 + this.ci) * 0.8, r.time * 0.4, easeOut(clamp(this.pad, 0, 1)) * 1.25 * (this.scale || 1));
    }
    const gv = g.vis * (1 - (this.crowd || 0));
    if (gv > 0.02) {
      const s = S * ease.back(clamp(gv, 0, 1));
      const yaw = g.face - Math.PI / 2; // face the ball
      const breathe = 1 + Math.sin(r.time * 2.4 + this.ci) * 0.012;
      const z = g.hop + (this.onPad ? 0 : 0);
      const twist = g.swing * 0.28;
      const base = model(new Float32Array(16), g.x, g.y, z, yaw, s);
      const lean = g.sad > 0 ? 0.25 : 0.1;
      r.drawMat(G.body, mul(base, model(mA, 0, 0, 0, twist, [1, 1, breathe], 0, lean * 0.5)));
      // head looks down at the ball, then follows the shot
      let look = 0, nod = 0.28;
      if (this.mode !== 'rest') { look = clamp(1.3, -1.3, 1.3) * clamp(this.t * 3, 0, 1) * (g.club === 1 ? 0.8 : 1); nod = 0.05; if (g.swingT < 0) look = 0; }
      else look = Math.sin(r.time * 0.7 + this.ci) * 0.15 + (this.idleLook || 0);
      if (g.cheer > 0) { look = Math.sin(this.t * 5) * 0.5; nod = -0.2; }
      if (g.sad > 0) nod = 0.5;
      r.drawMat(G.head, mul(base, model(mA, 2, 0, 42 * breathe, look + twist, 1, 0, nod)));
      // swing about the axis running from chest to ball
      const sw = g.cheer > 0 ? 2.6 + Math.sin(this.t * 9) * 0.3 : g.swing;
      const sh = mul(base, model(mA, 1, 0, 29, twist * 0.6, 1, 0, 0));
      r.drawMat(G.arms, mul(sh, model(mB, 0, 0, 0, 0, 1, -sw, 0)));
    }
    if ((this.crowd || 0) > 0.5 && this.mode === 'rest') return;
    if (this.mode === 'rest' || this.mode === 'fly' || this.mode === 'sink') {
      let s = R * (this.mode === 'rest' ? ease.back(this.appear) : 1), z = this.z + R;
      if (this.mode === 'sink') { const t = clamp(this.t / 0.25, 0, 1); z = R - t * R * 2.2; s = R * (1 - t * 0.5); if (t >= 1) return; }
      const col = this.ci === 0 && !this.tinted ? [1, 1, 1] : v3.mix([1, 1, 1], G.color, 0.55);
      r.tint(col[0], col[1], col[2], 0.05);
      const q = this.squash * 0.3;
      const st = this.mode === 'fly' ? clamp((this.speed - 300) / 1500, 0, 0.35) : 0;
      if (st > 0.01) r.draw(r.models.ball, this.x, this.y, z, this.heading || 0, [s * (1 + st), s * (1 - st * 0.4), s * (1 - st * 0.4)]);
      else r.draw(r.models.ball, this.x, this.y, z - q * R * 0.5, 0, [s * (1 + q), s * (1 + q), s * (1 - q)]);
      r.tint();
    }
  }

  drawFx(r, c) {
    if (this.mode === 'hidden' || ((this.crowd || 0) > 0.5 && this.mode === 'rest')) return;
    const fx = r.fx, G = r.golfer(this.ci), col = G.color, R = FEEL.ballDrawU * (this.scale || 1);
    const hot = v3.mix(col, [1, 1, 1], 0.25).map(v => v * 1.6);
    // shadow
    if ((this.mode === 'rest' || this.mode === 'fly') && (this.onPad && this.mode === 'rest' || islandAt(c, this.x, this.y) >= 0)) {
      fx.flat(this.x + 3 + this.z * 0.3, this.y + 2 + this.z * 0.2, 0.8, R * 1.5, [0, 0, 0], 0.55 * (1 - this.z / 120), K.smoke);
    }
    if (this.g.vis > 0.1 && !this.onPad) fx.flat(this.g.x + 5, this.g.y + 4, 0.8, 20 * FEEL.golferScale, [0, 0, 0], 0.45 * this.g.vis, K.smoke);
    if (this.pad > 0.05) fx.spr((this.g.x + this.padX) / 2, (this.g.y + this.padY) / 2, -18, 46, col, 0.5 * this.pad);

    // trail
    const T = this.trail;
    if (T.length > 1) {
      let prev = null;
      for (let i = 0; i <= T.length; i++) {
        const p = i < T.length ? T[i] : this.mode === 'fly' ? { x: this.x, y: this.y, z: this.z, t: this.flyT } : null;
        if (p && prev) {
          const life = this.trailSec || FEEL.trailSec;
          const u0 = clamp(1 - (this.flyT - prev.t) / life, 0, 1), u1 = clamp(1 - (this.flyT - p.t) / life, 0, 1);
          const w = R * (this.trailW || 1.5) * (1 + (this.boost || 0) * 0.8);
          fx.seg(prev.x, prev.y, prev.z + R, p.x, p.y, p.z + R, w * u0, w * u1, hot, u0 * 0.8, u1 * 0.8, K.ribbon);
        }
        prev = p;
      }
    }
    if (this.mode === 'fly') {
      const sp = clamp(this.speed / 700, 0.2, 1.2);
      fx.spr(this.x, this.y, this.z + R, R * (3.2 + sp * 2), col, 0.55);
      r.fxTop.spr(this.x, this.y, this.z + R, R * 1.3, [1, 1, 1], 0.35);
      if (this.z > 8) fx.flat(this.x, this.y, 0, R * 1.2, col, 0.25, K.ring, 0.25);
    } else if (this.mode === 'rest') {
      fx.spr(this.x, this.y, R, R * 3, col, 0.28 + 0.08 * Math.sin(r.time * 4));
    }
    if (this.mode === 'gone' && this.fate) this.drawFate(r, col);
  }

  // Loss animations.
  perish(cause, c, b) {
    this.mode = 'gone'; this.t = 0; this.ball = null;
    const o = b && b.hole >= 0 ? c.bodies[b.hole] : null;
    this.fate = { cause, x: this.x, y: this.y, o, a: o ? Math.atan2(this.y - o.y, this.x - o.x) : 0, vx: b?.vx || 0, vy: b?.vy || 0 };
    if (o) { const cr = (this.x - o.x) * this.fate.vy - (this.y - o.y) * this.fate.vx; this.fate.dir = cr >= 0 ? 1 : -1; }
  }
  drawFate(r, col) {
    const f = this.fate, t = this.t, fx = r.fxTop;
    if (f.cause === 'horizon' && f.o) {
      // spaghettification: a stretched strand winding inward, reddening as it goes
      const o = f.o, life = 1.3, u = clamp(t / life, 0, 1);
      if (u >= 1) return;
      const n = 18; let prev = null;
      for (let i = 0; i <= n; i++) {
        const s = i / n;
        const k = clamp(u * 1.25 - s * (0.25 + u * 0.5), 0, 1);
        const rr = o.r * (1.25 - k * 0.75), a = f.a + f.dir * (k * k * 5 + s * 0.2);
        const p = [o.x + Math.cos(a) * rr, o.y + Math.sin(a) * rr];
        if (prev) {
          const cc = v3.mix(v3.mix(col, [1, 1, 1], 0.5), [1.6, 0.25, 0.08], clamp(k * 1.4, 0, 1));
          fx.seg(prev[0], prev[1], 8, p[0], p[1], 8, 9 * (1 - u) * (1 - s * 0.7) + 1, 9 * (1 - u) * (1 - s * 0.7) + 1, cc, (1 - u) * 1.2, (1 - u) * 1.2);
        }
        prev = p;
      }
    }
  }
}

// ---------------------------------------------------------------- preview
export function drawPreview(r, pv, o) {
  if (!pv || !pv.path) return;
  const fx = r.fxTop, P = pv.path, M = pv.modes;
  const upp = r.cam.upp; // keep widths stable on screen
  const w = Math.max(2.0, upp * 3.0) * (o.width || 1);
  const lost = pv.state === 'lost', sunk = pv.state === 'sunk';
  const base = o.color || [1, 1, 1];
  const danger = [1.5, 0.28, 0.2], gold = [1.6, 1.25, 0.4];
  const spacing = Math.max(FEEL.previewDotsU, upp * 13) * (o.spacing || 1);
  let total = pv.total;
  if (total === undefined) { total = 0; for (let i = 2; i < P.length; i += 2) if (!isNaN(P[i]) && !isNaN(P[i - 2])) total += Math.hypot(P[i] - P[i - 2], P[i + 1] - P[i - 1]); pv.total = total; }
  const limit = o.limit ?? Infinity;
  const shown = Math.min(total, Math.max(limit, 1));
  const cut = limit < total;
  let run = 0, next = (r.time * 60) % spacing;
  const alpha = o.alpha ?? 1;
  const z = 6;
  for (let i = 2; i < P.length; i += 2) {
    const x0 = P[i - 2], y0 = P[i - 1], x1 = P[i], y1 = P[i + 1];
    if (isNaN(x0) || isNaN(x1)) continue;
    const L = Math.hypot(x1 - x0, y1 - y0); if (L <= 0) continue;
    if (run > shown) break;
    const u = run / Math.max(1, shown);
    const fade = (cut ? clamp((1 - u) * 2.5, 0, 1) : o.land && M[i / 2] === 2 ? 0.6 : 1) * alpha;
    let col = base;
    if (lost && o.verdict !== false) col = v3.mix(base, danger, clamp(u * 1.6 + 0.2, 0, 1));
    else if (sunk && o.verdict !== false) col = v3.mix(base, gold, clamp(u * 1.5, 0, 1));
    else if (M[i / 2] === 1) col = [1.4, 0.8, 0.35];
    const ground = M[i / 2] === 2;
    if (ground) {
      // a dark casing keeps the roll line legible on bright turf
      fx.seg(x0, y0, z, x1, y1, z, w * 1.5, w * 1.5, [0.02, 0.05, 0.03], 0.55 * fade, 0.55 * fade, K.hard, 1, true);
      fx.seg(x0, y0, z, x1, y1, z, w * 0.8, w * 0.8, col, fade, fade, K.hard, 0.8, true);
    } else {
      fx.seg(x0, y0, z, x1, y1, z, w * 1.6, w * 1.6, [0, 0, 0], 0.22 * fade, 0.22 * fade, K.hard, 1, true);
      fx.seg(x0, y0, z, x1, y1, z, w * 2.4, w * 2.4, col, 0.2 * fade, 0.2 * fade, K.ribbon, 0, true);
    }
    if (!ground) while (next <= run + L) {
      const t = (next - run) / L;
      const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      fx.spr(x, y, z, w * 1.9, [0, 0, 0], 0.35 * fade, K.soft);
      fx.spr(x, y, z, w * 1.25, col, fade, K.disc);
      next += spacing;
    }
    if (ground) next = Math.max(next, run + L);
    run += L;
  }
  const s = Math.max(1, upp / 1.3) * (o.width || 1), pulse = 1 + Math.sin(r.time * 6) * 0.08;
  if (o.land) {
    fx.ring(pv.landX, pv.landY, z, 17 * s * pulse, 3.4 * s, [0, 0, 0], 0.45 * alpha);
    fx.ring(pv.landX, pv.landY, z, 16 * s * pulse, 2.4 * s, [0.6, 1.6, 1.0], alpha);
    fx.flat(pv.landX, pv.landY, z, 5 * s, [0.6, 1.6, 1.0], alpha, K.disc);
    return;
  }
  if (limit < total || o.verdict === false) return;
  const ex = pv.x, ey = pv.y;
  if (pv.landAt > 0 && !lost) fx.ring(pv.landX, pv.landY, z, 9 * s, 2 * s, base, 0.6 * alpha);
  if (lost) {
    const q = 13 * s * pulse;
    for (const d of [-1, 1]) {
      const R = r.cam.right, U = r.cam.up;
      const ax = (R[0] + U[0] * d) * q * 0.7, ay = (R[1] + U[1] * d) * q * 0.7, az = (R[2] + U[2] * d) * q * 0.7;
      fx.seg(ex - ax, ey - ay, z - az, ex + ax, ey + ay, z + az, 5 * s, 5 * s, [0, 0, 0], 0.6 * alpha, 0.6 * alpha, K.hard, 1);
      fx.seg(ex - ax, ey - ay, z - az, ex + ax, ey + ay, z + az, 3 * s, 3 * s, danger, alpha, alpha, K.hard, 1);
    }
  } else if (pv.state === 'rest' || sunk) {
    const col = sunk ? gold : base;
    fx.ring(ex, ey, z, 17 * s * pulse, 3.2 * s, [0, 0, 0], 0.4 * alpha);
    fx.ring(ex, ey, z, 16 * s * pulse, 2.4 * s, col, alpha);
    fx.flat(ex, ey, z, 6 * s, col, alpha, K.disc);
  }
}

// ---------------------------------------------------------------- camera rig
export class Rig {
  constructor() {
    this.x = 0; this.y = 0; this.span = 1000; this.yaw = 0; this.pitch = (FEEL.camPitchDeg * Math.PI) / 180;
    this.fov = (FEEL.camFovDeg * Math.PI) / 180;
    this.goal = { x: 0, y: 0, dist: 2000 };
    this.dist = 2000; this.trauma = 0; this.kick = 0; this.t = 0;
    this.inset = { l: 0, r: 0, t: 0, b: 0 };
    this.override = null;
  }
  // Find the target and distance that fit a ground rectangle inside the free viewport.
  solveFit(r, cx, cy, hw, hh) {
    const tv = Math.tan(this.fov / 2), th = tv * (r.cw / r.ch);
    const I = this.inset;
    const fw = Math.max(0.3, 1 - (I.l + I.r) / r.cw), fh = Math.max(0.3, 1 - (I.t + I.b) / r.ch);
    const cs = Math.cos(this.yaw), sn = Math.sin(this.yaw);
    // ground axes as seen by the camera: right = (cs, sn), forward = (-sn, cs)
    const ex = Math.abs(hw * cs) + Math.abs(hh * sn), ey = Math.abs(hw * sn) + Math.abs(hh * cs);
    const sp = Math.sin(this.pitch), cp = Math.cos(this.pitch);
    // proj shift recentres on the free area; NDC half-extents available:
    const Y = fh, X = fw;
    // For a ground point at forward offset f (from target) and lateral l:
    // depth = d + f*cp ; up = f*sp
    let off = 0, d = 1000;
    for (let it = 0; it < 6; it++) {
      const fn = -ey - off, ff = ey - off; // near and far edge relative to target
      // distance so that both edges fit vertically and the near-ish width fits
      const dN = (-fn * sp) / (Y * tv) - fn * cp, dF = (ff * sp) / (Y * tv) - ff * cp;
      const fm = fn * 0.6; // width measured nearer than centre; content rarely fills the corners
      const dW = ex / (X * th) - fm * cp;
      d = Math.max(dN, dF, dW);
      const yN = (fn * sp) / ((d + fn * cp) * tv), yF = (ff * sp) / ((d + ff * cp) * tv);
      const mid = (yN + yF) / 2;
      off += (mid * d * tv) / sp;
    }
    return { x: cx - sn * off, y: cy + cs * off, dist: d };
  }
  fit(r, cx, cy, hw, hh) { return this.solveFit(r, cx, cy, hw, hh).dist; }
  frame(r, cx, cy, hw, hh, snap) {
    Object.assign(this.goal, this.solveFit(r, cx, cy, hw, hh));
    if (snap) { this.x = this.goal.x; this.y = this.goal.y; this.dist = this.goal.dist; }
  }
  shake(a) { this.trauma = Math.min(1, this.trauma + a); }
  update(r, dt, shakeK = 1) {
    this.t += dt;
    const k = damp(FEEL.camFollowPerSec, dt), kz = damp(FEEL.camZoomPerSec, dt);
    this.x += (this.goal.x - this.x) * k; this.y += (this.goal.y - this.y) * k;
    this.dist += (this.goal.dist - this.dist) * kz;
    this.trauma = Math.max(0, this.trauma - FEEL.shakeDecayPerSec * dt);
    this.apply(r, shakeK);
  }
  apply(r, shakeK = 1) {
    const o = this.override;
    let at, eye, fov = this.fov, up = [0, 0, 1];
    if (o) { at = o.at; eye = o.eye; fov = o.fov || fov; if (o.up) up = o.up; }
    else {
      const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      at = [this.x, this.y, 0];
      eye = [this.x + Math.sin(this.yaw) * cp * this.dist, this.y - Math.cos(this.yaw) * cp * this.dist, sp * this.dist];
    }
    const s = this.trauma * this.trauma * shakeK;
    let sx = o ? 0 : -((this.inset.l - this.inset.r) / r.cw), sy = o ? (o.shiftY || 0) : -((this.inset.b - this.inset.t) / r.ch);
    if (o?.shiftX) sx = o.shiftX;
    if (s > 0) {
      const t = this.t * 38, n = a => Math.sin(t * a) * 0.6 + Math.sin(t * a * 1.73 + 1) * 0.4;
      sx += n(1) * s * FEEL.shakeMaxFrac * 2; sy += n(1.31) * s * FEEL.shakeMaxFrac * 2;
      const roll = n(0.77) * s * (FEEL.shakeRollDeg * Math.PI) / 180;
      up = v3.norm([Math.cos(this.yaw) * roll * 3, Math.sin(this.yaw) * roll * 3, 1]);
    }
    r.setCamera(eye, at, fov, up, sx, sy);
  }
}
