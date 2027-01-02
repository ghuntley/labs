// Follow-through on ears, tails, capes, skirts, hair and bellies: damped springs driven by the body's motion.
import { clamp, damp } from '../core/util.js';
import { A } from './tune.js';

class Spring {
  constructor(hz = A.springHz, z = A.springDamp) { this.x = 0; this.v = 0; this.w = hz * Math.PI * 2; this.z = z; }
  step(to, dt, push = 0) {
    const n = Math.max(1, Math.ceil(dt / 0.017)), h = dt / n; this.v += push;
    for (let i = 0; i < n; i++) { this.v += ((to - this.x) * this.w * this.w - 2 * this.z * this.w * this.v) * h; this.x += this.v * h; }
    return this.x;
  }
}

export class Secondary {
  constructor(extra, meta = {}) {
    this.X = extra; this.meta = meta; this.chains = []; this.prev = [0, 0, 0]; this.wagT = 0; this.wag = 0; this.ears = 0; this.drift = [0, 0, 0];
    const groups = {};
    for (const n in extra) { const m = /^(tail|ear[LR]|cape|skirt|hair|jiggle|belly|drip|ant|flap|lock)([A-Za-z]*?)(\d*)$/.exec(n); if (m) (groups[m[1] + m[2]] ||= { kind: m[1], bones: [] }).bones.push(extra[n]); }
    for (const [n, g] of Object.entries(groups)) {
      const soft = g.kind === 'cape' || g.kind === 'skirt' || g.kind === 'hair' || g.kind === 'lock';
      g.name = n; g.side = g.kind === 'earL' ? 1 : -1;
      g.a = g.bones.map((_, i) => new Spring((soft ? 1.8 : g.kind === 'tail' ? 2.6 : 3.5) * (1 - i * 0.1), soft ? 0.5 : 0.3));
      g.b = g.bones.map((_, i) => new Spring((soft ? 1.8 : 3) * (1 - i * 0.1), soft ? 0.5 : 0.3));
      this.chains.push(g);
    }
  }
  // vel: body velocity in its own frame [left, up, forward]; acc-like inputs from the hips too.
  update(dt, an, d, hipV) {
    if (dt <= 0) return;
    const v = an.vel, k = 1 / Math.max(0.5, an.legM / 0.9);
    const vx = clamp(v[0] * k, -8, 8), vy = clamp(v[1] * k + hipV, -8, 8), vz = clamp(v[2] * k, -8, 8);
    const ax = clamp((vx - this.prev[0]) / dt, -40, 40), ay = clamp((vy - this.prev[1]) / dt, -40, 40), az = clamp((vz - this.prev[2]) / dt, -40, 40);
    this.prev = [vx, vy, vz];
    const t = an.t, spin = clamp(an.spin, -8, 8);
    this.wag = damp(this.wag, d.wag || 0, 4, dt); this.ears = damp(this.ears, clamp(d.ears || 0, -1, 1), 8, dt);
    this.wagT += dt * A.wagHz * (0.6 + this.wag * 0.8) * Math.PI * 2;
    const low = an.loop === 'lie' || an.loop === 'faint' || an.loop === 'sleep', seated = /^(sit|drive|type|eat|tied|lounge)$/.test(an.loop);
    for (const g of this.chains) {
      const n = g.bones.length;
      g.bones.forEach((b, i) => {
        const f = (i + 1) / n; let x = 0, y = 0, z = 0;
        switch (g.kind) {
          case 'tail': {
            const amp = A.wagRad * (0.15 + this.wag * 0.85) * (0.6 + f * 0.6);
            y = g.a[i].step(Math.sin(this.wagT - i * 0.9) * amp - spin * 0.06 - vx * 0.05 + (d.swipe || 0) * 0.6, dt, -ax * 0.01);
            // +x rotation lifts a tail that points backward
            x = g.b[i].step((this.ears < 0 ? this.ears * 0.25 : this.wag * 0.08) + (seated ? 0.25 : 0) - Math.min(0.3, Math.abs(vz) * 0.03), dt, ay * 0.02);
            break;
          }
          case 'earL': case 'earR': {
            const s = g.side, tw = Math.max(0, Math.sin(t * 0.9 + s) - 0.97) * 12;
            x = g.a[i].step(-Math.max(0, -this.ears) * 0.5 * (i ? 0.6 : 1) + Math.max(0, this.ears) * 0.15 - vz * 0.05 + (i ? 0.15 * (1 - Math.max(0, this.ears)) : 0), dt, (ay * 0.05 + az * 0.03) * (0.5 + f));
            z = g.b[i].step(-s * (Math.max(0, -this.ears) * 0.45 - Math.max(0, this.ears) * 0.1 + tw * 0.3) + spin * 0.03, dt, ax * 0.03);
            break;
          }
          case 'cape': {
            x = g.a[i].step(low ? 0 : clamp(vz * 0.09, -0.05, 0.5) * (i ? 0.6 : 1) + Math.max(0, -vy) * 0.08 + Math.sin(t * 1.7 + i) * 0.015 + (seated && !i ? 0.1 : 0), dt, az * 0.004);
            x = Math.max(-0.03, x); z = g.b[i].step(clamp(-vx * 0.06 - spin * 0.05, -0.3, 0.3), dt);
            break;
          }
          case 'skirt': case 'hair': case 'lock': case 'flap': case 'drip': case 'ant': {
            const m = g.kind === 'skirt' ? 0.4 : 1;
            x = g.a[i].step(clamp(vz * 0.04, -0.2, 0.3) * m + Math.sin(t * 2 + i + g.name.length) * 0.02 * m, dt, (az * 0.02 + ay * 0.02) * m);
            z = g.b[i].step(clamp(-vx * 0.04 - spin * 0.04, -0.25, 0.25) * m, dt, ax * 0.02 * m);
            break;
          }
          default: { // jiggle, belly
            x = g.a[i].step(0, dt, ay * 0.03 + az * 0.01); z = g.b[i].step(Math.sin(t * 1.3) * 0.01, dt, ax * 0.02);
            const s = 1 + clamp(x, -0.3, 0.3) * 0.3; b.scale.set(s, 2 - s, s);
          }
        }
        b.rotation.set(x, y, z);
      });
    }
    // loose cloth in the shader
    const K = A.clothTrail, D = this.drift;
    D[0] = damp(D[0], clamp(-vx * K - spin * 0.012, -0.15, 0.15), 5, dt); D[2] = damp(D[2], clamp(-vz * K, -0.22, 0.12), 5, dt);
    D[1] = damp(D[1], clamp(Math.abs(vz) * K * 0.25 - vy * K, -0.06, 0.12), 5, dt);
  }
}
