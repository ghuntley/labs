// The tumbleweed's motion along a course. Pure, so that its timing can be checked headless.
import { clamp, damp } from '../../core/world.js';
import { K } from './tuning.js';

export const WIDE = new Set(['log', 'kerb']);

export class Weed {
  // run: { half, obs: [[d, off, kind, r, h]], gusts: [[d, off]] }; ground(d, off) -> height
  constructor(run, len, ground, o = {}) {
    Object.assign(this, { run, len, ground, speed: o.speed || K.weedSpeedMps, ease: o.ease || 1 });
    this.d = o.d || 0; this.off = 0; this.vx = 0; this.v = this.speed * 0.6; this.vy = 0; this.h = 0; this.lift = 0;
    this.y = ground(this.d, 0); this.grounded = true; this.coyote = 0; this.buf = -1; this.hopping = false;
    this.gust = 0; this.mercy = 0; this.spin = 0; this.bob = 0; this.t = 0; this.squash = 0;
    this.grav = 2 * K.weedHopM / (K.weedHopSec * K.weedHopSec); this.launch = 2 * K.weedHopM / K.weedHopSec;
    this.obs = run.obs.map(([d, off, kind, r, h]) => ({ d, off, kind, r, h, wide: WIDE.has(kind), done: false }));
    this.gusts = run.gusts.map(([d, off]) => ({ d, off, got: false }));
    this.events = [];
  }
  hop() { this.vy = this.launch; this.grounded = false; this.hopping = true; this.coyote = 0; this.buf = -1; this.cut = false; this.events.push({ k: 'hop' }); }
  // inp: { x, y, press, held }. Returns the events of this step.
  step(dt, inp = {}) {
    this.events = []; this.t += dt;
    if (inp.press) this.buf = K.bufferMs / 1000; else this.buf -= dt;
    this.coyote = this.grounded ? K.weedCoyoteMs / 1000 : this.coyote - dt;
    if (this.buf > 0 && this.coyote > 0 && !this.hopping) this.hop();
    // pace
    this.gust = Math.max(0, this.gust - dt); this.mercy = Math.max(0, this.mercy - dt);
    const slope = (this.ground(this.d - 2, this.off) - this.ground(this.d + 2, this.off)) / 4;
    let want = this.speed * (this.mul || 1) * (1 + clamp(inp.y || 0, -1, 1) * (inp.y > 0 ? 0.25 : 0.3)) * (1 + clamp(slope, -0.2, 0.3) * 0.6);
    if (this.gust > 0) want = Math.max(want, this.speed * K.weedGustMul);
    this.v = damp(this.v, want, K.weedAccelPerSec, dt);
    // steering
    const half = this.run.half;
    this.vx = damp(this.vx, (inp.x || 0) * K.weedSteerMps, K.weedSteerPerSec, dt);
    this.off += this.vx * dt;
    if (Math.abs(this.off) > half) { this.off = Math.sign(this.off) * half; this.vx *= -0.3; }
    const dd = this.v * dt; this.d = Math.min(this.len, this.d + dd); this.spin += dd / K.weedRadiusM;
    // flight
    const gy = this.ground(this.d, this.off);
    if (this.grounded) {
      if (gy < this.y - 0.35) { this.grounded = false; this.vy = 0; } else this.y = gy;
    }
    if (!this.grounded) {
      if (this.hopping && !this.cut && !inp.held && this.vy > 0 && this.vy < this.launch * 0.8) { this.vy *= K.weedCutMul; this.cut = true; }
      this.vy -= this.grav * (this.vy < 0 ? K.weedFallMul : 1) * dt; this.y += this.vy * dt;
      if (this.y <= gy) {
        const hit = -this.vy; this.y = gy; this.squash = clamp(hit / 10, 0.2, 1);
        this.events.push({ k: 'land', v: hit });
        this.rebound = this.hopping ? K.weedBounce : 0; this.rt = 0;
        this.vy = 0; this.grounded = true; this.hopping = false;
      }
    }
    // the light skitter of a rolling weed
    this.bob += dd * 0.9; this.squash = Math.max(0, this.squash - dt * 5);
    this.rt = (this.rt || 0) + dt; const rb = this.rt < 0.4 ? Math.sin(this.rt / 0.4 * Math.PI) * (this.rebound || 0) : 0;
    this.lift = this.grounded ? Math.max(rb, Math.abs(Math.sin(this.bob)) * 0.12 * Math.min(1, this.v / 8)) : 0;
    this.h = this.y - gy;
    // things in the way
    for (const o of this.obs) {
      if (o.done || o.d > this.d + 1.5) continue;
      if (o.d < this.d - 1.5) { o.done = true; if (o.near) this.events.push({ k: 'clear', o }); continue; }
      const across = Math.abs(o.off - this.off), along = Math.abs(o.d - this.d);
      const reach = o.r + K.weedRadiusM * K.hurtMul, depth = (o.wide ? 0.25 : o.r) + K.weedRadiusM * 0.5;
      if (across < reach && along < depth) {
        if (this.h < o.h * 0.85) {
          if (this.mercy > 0) continue;
          o.done = true; this.mercy = K.mercySec; this.v *= K.weedBumpKeep; this.gust = 0;
          if (!o.wide) this.vx = (this.off >= o.off ? 1 : -1) * 5;
          this.events.push({ k: 'bump', o });
        } else o.near = true;
      }
    }
    for (const q of this.gusts) if (!q.got && Math.abs(q.d - this.d) < 1.5 && Math.abs(q.off - this.off) < K.weedRadiusM * K.weedPickMul * 1.6 * this.ease) { q.got = true; this.gust = K.weedGustSec; this.events.push({ k: 'gust', q }); }
    return this.events;
  }
  // What a careful player would do.
  auto() {
    const look = this.v * 1.6, ahead = this.obs.filter(o => !o.done && o.d > this.d - 1 && o.d < this.d + look);
    const q = this.gusts.find(q => !q.got && q.d > this.d && q.d < this.d + 30);
    let tx = q ? q.off : this.off * 0.9;
    for (const o of ahead) if (!o.wide && Math.abs(o.off - tx) < o.r + 1.4) tx = o.off + (o.off > 0 ? -1 : 1) * (o.r + 1.8);
    tx = clamp(tx, -this.run.half, this.run.half);
    const w = ahead.find(o => (o.wide ? Math.abs(o.off - this.off) < o.r + 0.5 : Math.abs(o.off - this.off) < o.r + 0.3) && o.d - this.d < this.v * 0.3 && o.d > this.d);
    if (w && this.grounded) this.autoHold = 0.5;
    this.autoHold = (this.autoHold || 0) - 1 / 60;
    return { x: clamp((tx - this.off) * 0.8, -1, 1), press: !!w && this.grounded, held: this.autoHold > 0 };
  }
}
