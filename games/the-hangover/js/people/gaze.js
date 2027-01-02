// How eyes move and lids blink. Saccades are ballistic: their length in time grows with their size, and
// they land with a slight overshoot. Between them the gaze holds, scanning a face from eye to eye to mouth.
import { clamp, damp } from './rig.js';
import { FEEL } from './tuning.js';

// Where eyes rest on another face, in metres from between the eyes: left eye, right eye, mouth, nose.
const SCAN = [[0.032, 0, 0.36], [-0.032, 0, 0.36], [0, -0.07, 0.16], [0, -0.03, 0.12]];

export class Gaze {
  constructor(r) {
    this.r = r; this.x = this.y = 0; this.fx = this.fy = this.tx = this.ty = 0;
    this.t = 1; this.dur = 0.05; this.hold = 0.4 + r() * 0.8; this.spot = 0; this.away = false; this.jumped = 0;
    this.mx = this.my = 0; this.micro = 0.3;
    this.blink = -1; this.blinkT = 1 + r() * 3; this.depth = 1; this.pace = 1; this.again = false; this.lid = 0;
  }
  // Starts a saccade to (x, y) radians off the line of sight.
  jump(x, y) {
    const a = Math.hypot(x - this.x, y - this.y);
    this.fx = this.x; this.fy = this.y; this.tx = x; this.ty = y; this.t = 0;
    this.dur = FEEL.saccadeBaseSec + FEEL.saccadeSecPerRad * a; this.jumped = a;
    return a;
  }
  // o: { dist (metres to someone looked at, or 0), away (chance of glancing off), rate, still }
  move(dt, dist, away, rate = 1) {
    const r = this.r; this.jumped = 0;
    if ((this.hold -= dt * rate) <= 0) {
      this.hold = FEEL.dartEverySec * (0.35 - Math.log(1 - r() * 0.95) * 0.7);
      if (this.away) { this.away = false; this.jump(0, 0); }
      else if (away && r() < away * 0.5) {
        // gathering a thought: off to one side and a little up or down
        this.away = true; this.hold = 0.4 + r() * 0.7;
        this.jump((r() < 0.5 ? -1 : 1) * (0.15 + r() * 0.15), (r() - 0.55) * 0.22);
      } else if (dist > 0) {
        let u = r(), i = 0; while (i < SCAN.length - 1 && (u -= SCAN[i][2]) > 0) i++;
        if (i === this.spot) i = i ^ 1;
        this.spot = i; const d = Math.max(dist, 0.5);
        this.jump((SCAN[i][0] + (r() - 0.5) * 0.012) / d, (SCAN[i][1] + (r() - 0.5) * 0.012) / d);
      } else if (r() < 0.35) this.jump(0, 0);
      else {
        const big = r() < 0.2 ? 2.5 : 1, a = FEEL.dartRad * big;
        this.jump(clamp(this.tx * 0.4 + (r() - 0.5) * 2 * a, -0.3, 0.3), clamp(this.ty * 0.4 + (r() - 0.5) * a, -0.15, 0.15));
      }
    }
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / this.dur);
      // quick start, soft landing a hair past the mark
      const u = this.t, e = 1 - (1 - u) ** 3 + Math.sin(u * Math.PI) * 0.04 * u;
      this.x = this.fx + (this.tx - this.fx) * e; this.y = this.fy + (this.ty - this.fy) * e;
    } else if ((this.micro -= dt) <= 0) {
      this.micro = 0.25 + r() * 0.6; const m = FEEL.microSaccadeRad;
      this.mx = (r() - 0.5) * 2 * m; this.my = (r() - 0.5) * 2 * m;
    }
    this.ox = damp(this.ox || 0, this.mx, 40, dt); this.oy = damp(this.oy || 0, this.my, 40, dt);
  }
  get dx() { return this.x + (this.ox || 0); }
  get dy() { return this.y + (this.oy || 0); }

  startBlink(depth = 1) { if (this.blink < 0) { this.blink = 0; this.depth = depth; this.pace = 0.85 + this.r() * 0.3; } }
  // Lids fall fast, rest shut for a moment and rise more slowly. Returns closure 0..1.
  lids(dt, rate = 1, slow = 1) {
    const r = this.r;
    if (this.blink < 0) {
      if ((this.blinkT -= dt * rate) <= 0) this.startBlink(r() < 0.12 ? 0.6 + r() * 0.25 : 1);
      else return (this.lid = 0);
    }
    const close = FEEL.blinkCloseSec * this.pace * slow, hold = FEEL.blinkHoldSec * slow, open = FEEL.blinkOpenSec * this.pace * slow;
    this.blink += dt; const t = this.blink; let b;
    if (t < close) { const u = t / close; b = u * u * (3 - 2 * u); }
    else if (t < close + hold) b = 1;
    else { const u = Math.min(1, (t - close - hold) / open); b = (1 - u) ** 2; }
    if (t >= close + hold + open) {
      this.blink = -1;
      if (!this.again && r() < 0.12) { this.again = true; this.blinkT = 0.12 + r() * 0.1; }
      else { this.again = false; this.blinkT = FEEL.blinkEverySec * (0.4 - Math.log(1 - r() * 0.93) * 0.65); }
    }
    return (this.lid = b * this.depth);
  }
}
