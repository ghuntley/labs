// How the gameplay camera frames a brawl: low and close on the pair trading blows,
// swung aside so neither hides the other, and wide enough to keep nearby foes in view.
import { TUNE } from './tune.js';
import { clamp, mix, follow, flat, heading, angle } from './math.js';

export class Ring {
  constructor(cam) { this.cam = cam; this.reset(); }
  reset() { Object.assign(this, { foe: null, side: 1, ox: 0, oz: 0, back: 0, held: 0, push: 0, show: 0, showOn: null, showT: 0 }); }
  // Lean in on a decisive blow for a moment.
  admire(on, sec = 0.8) { this.showOn = on; this.showT = sec; }

  pick(a, list) {
    const m = a.f?.move?.on;
    if (m?.up && list.includes(m)) { if (m !== this.foe) this.choose(a, m); return m; }
    let best = null, bs = Infinity;
    for (const f of list) {
      let s = flat(a.pos, f.pos);
      if (f === this.foe) s -= TUNE.fightStickM;
      if (f.f?.st === 'windup') s -= 1.5;
      if (f.f?.st === 'down') s += 2;
      if (s < bs) { bs = s; best = f; }
    }
    if (best !== this.foe) this.choose(a, best);
    return best;
  }
  choose(a, f) {
    this.foe = f; this.held = 0;
    if (f) { const off = angle(heading(a.pos, f.pos) - this.cam.yaw); if (Math.abs(off) > 0.15) this.side = Math.sign(off); }
  }

  // Returns { want, far, fov } for this frame and turns the camera.
  frame(a, want, far, k, rdt) {
    const c = this.cam, g = c.g, o = c.opts, list = (c.group || []).filter(f => f.up && !f.gone);
    const tall = clamp((1.3 - (g.aspect || 1.78)) / 0.7);
    let ox = 0, oz = 0, back = 0;
    this.showT -= rdt; this.held += rdt;
    const show = this.showT > 0 && this.showOn && !this.showOn.gone ? this.showOn : null;
    const foe = list.length ? this.pick(a, list) : null;
    const on = show || foe;
    if (on) {
      const d = flat(a.pos, on.pos), w = show ? 0.5 : TUNE.fightLean * clamp(1.4 - d / 8, 0.4, 1);
      ox = (on.pos[0] - a.pos[0]) * w; oz = (on.pos[2] - a.pos[2]) * w;
      const l = Math.hypot(ox, oz), cap = TUNE.fightLeanMaxM * k; if (l > cap) { ox *= cap / l; oz *= cap / l; }
      // Room for the foes close enough to matter.
      let spread = Math.min(d, 6) * 0.5;
      for (const f of list) { const e = flat(a.pos, f.pos); if (e < 7) spread = Math.max(spread, Math.hypot(f.pos[0] - a.pos[0] - ox, f.pos[2] - a.pos[2] - oz) * 0.75); }
      back = show ? -TUNE.fightShowM * k : clamp((spread - 2.2) * TUNE.fightSpread, 0, TUNE.fightBackMaxM) * k + Math.min(list.length, 5) * 0.08 * k;
      if (!show && d > 0.8 && (c.idle > 1 || g.auto) && o.fixedYaw === undefined && o.autoTurn !== false) {
        // Keep the foe off to one side of the hero.
        const off = angle(heading(a.pos, on.pos) - c.yaw), mag = Math.abs(off), lo = mix(TUNE.fightSideRad, 0.25, tall), hi = mix(TUNE.fightSideMaxRad, 0.6, tall);
        if (mag > 0.15 && Math.sign(off) !== this.side && this.held > 0.4) this.side = Math.sign(off);
        const busy = a.f && a.f.st !== 'idle' && a.f.st !== 'dodge';
        let err = 0;
        if (mag < lo) err = -(lo - mag) * this.side;
        else if (mag > hi && (mag < 2.7 || g.auto)) err = (mag - hi) * Math.sign(off);
        const rate = TUNE.fightTurnRate * (busy ? 1 : 0.6);
        c.yaw += clamp(err * rate, -1.6, 1.6) * rdt;
      }
    }
    const snap = !c.pivot || !rdt;
    this.ox = snap ? ox : follow(this.ox, ox, 3, rdt); this.oz = snap ? oz : follow(this.oz, oz, 3, rdt);
    this.back = snap ? back : follow(this.back, back, back > this.back ? 2.5 : 1.5, rdt);
    this.push = follow(this.push, 0, 9, rdt);
    const bw = c.brawling, base = o.dist ?? far * TUNE.fightDistMul;
    return {
      want: [want[0] + this.ox * bw, want[1] - (o.height === undefined ? a.h * a.size * TUNE.fightDrop : 0) * bw, want[2] + this.oz * bw],
      far: mix(far, base + this.back + tall * 0.6 * k, bw) - this.push * k,
      fov: mix(o.fov ?? TUNE.camFovDeg, o.fov ?? TUNE.fightFovDeg, bw),
    };
  }
}
