// The player's gift. One button, read in context: take hold of a building or
// an object and reshape it, push back against the machines, or simply focus.
import { F } from './feel.js';
import { clamp, damp, approach, wrap, yawTo, dist2, turnTo } from './util.js';

// Bodies held by what they hang from or lie on keep their heading.
const ANCHORED = /^(hang|climb|lie|recline|carried|hostage|caged|sitBath)/;
import { syncThing, thingPos } from './kit.js';

// A handle on something shapeable. Buildings expose a key; things expose v.
export function handle(g, spec) {
  if (typeof spec === 'string') spec = g.things[spec] ? { th: spec } : { b: spec };
  if (spec.th) {
    const th = g.thing(spec.th), span = spec.span || th.span || 6;
    return { spec, th, id: spec.th, get: () => th.v, put: v => { th.v = v; syncThing(th); }, min: spec.min ?? 0, max: spec.max ?? 1,
      rate: (spec.rate || 1) / span * 2.2, tol: spec.tol ?? 0.06, aim: () => { const p = thingPos(th); p[1] += th.lift; return p; }, size: th.size, obj: th };
  }
  const b = g.city.get(spec.b); if (!b) throw new Error(`${g.chapter.id}: no building ${spec.b}`);
  const key = spec.key || b.axis || 'h', rot = key === 'yaw' || key === 'twist' || key === 'morph';
  const r = b.range?.[key];
  const min = spec.min ?? r?.[0] ?? (key === 'h' ? b.min : rot ? -3.2 : b.home[key] - 20), max = spec.max ?? r?.[1] ?? (key === 'h' ? b.max : rot ? 3.2 : b.home[key] + 20);
  return { spec, b, key, id: spec.b, get: () => b[key], put: v => { b[key] = v; }, min, max, rate: (spec.rate || 1) * (rot ? F.shapeMps * 0.08 : F.shapeMps),
    tol: spec.tol ?? (rot ? 0.08 : F.shapeTolM), size: Math.max(b.w, b.d) / 2, obj: b,
    aim: () => { const me = g.me?.p || [b.x, 0, b.z]; return [b.x, clamp(me[1] + 3, b.y + 1, Math.max(b.y + 1, b.top)), b.z]; } };
}

export class Tuner {
  constructor(g) {
    this.g = g; this.will = F.willMax; this.idle = 9; this.focus = 0; this.held = null; this.target = null; this.vel = 0;
    this.handles = []; this.strain = 0; this.cool = 0; this.charge = 0; this.beam = null; this.facing = false; this.busy = false; this.latched = false;
    this.extra = 0; // help from other players
  }
  get holding() { return !!this.held || this.busy; }
  get active() { return this.holding || this.strain > 0.05; }

  // Free-shaping handles offered by the scene or the current task.
  offer(specs) { this.handles = (specs || []).map(s => (s.get ? s : handle(this.g, s))); for (const h of this.handles) if (h.b) { h.b.tunable = true; h.b.keep = true; } }
  spend(n) { this.will = Math.max(0, this.will - n * (1 - this.g.ease * 0.6) * (1 - this.extra * 0.4)); this.idle = 0; }
  release() { if (this.held) { if (this.held.b) this.held.b.held = 0; this.held.obj.grip = 0; this.g.emit('tuneEnd'); } this.held = null; this.busy = false; this.beam = null; this.vel = 0; this.charge = 0; this.facing = false; this.strain = 0; if (this.g.me) { this.g.me.overlay = null; this.g.me.tune = 0; } }

  // Best candidate in front of the camera.
  pick(cands, range) {
    const g = this.g, me = g.me; let best = null, bs = 1e9;
    for (const h of cands) {
      if (h.done || h.off) continue;
      const p = h.aim(), d = Math.max(0, dist2(p, me.p) - (h.size || 0) * 0.7);
      const R = h.spec?.range || range || (h.b ? F.tuneRangeOutM : F.tuneRangeM);
      if (d > R) continue;
      const under = h.b && me.under === h.b;
      if (under && !h.spec?.ride) continue;
      const ang = Math.abs(wrap(yawTo(me.p, p) - g.cam.yaw));
      const cone = (h.spec?.cone || F.tuneConeRad) + Math.atan2(h.size || 0.5, Math.max(d, 1));
      if (!under && ang > cone && d > 2.5 && !h.spec?.any) continue;
      const s = (under ? 3 : ang * 4) + d * 0.05 - (h.spec?.pri || 0);
      if (s < bs) { bs = s; best = h; }
    }
    return best;
  }

  // Shows effort on the body and in the air.
  exert(dt, at, k = 1, pose = 'tune') {
    const g = this.g, me = g.me; this.strain = damp(this.strain, k, 10, dt); this.exerting = true;
    if (!me) return;
    me.tune = this.g.gift === 'tune' ? this.strain : 0;
    me.overlay = g.gift === 'tune' ? pose : g.gift === 'inspect' ? 'examine' : g.gift === 'mix' ? 'work' : 'think';
    if (at) { if (dist2(at, me.p) > 0.5 && !ANCHORED.test(me.pose || '')) me.yaw = turnTo(me.yaw, yawTo(me.p, at), 8 * dt); this.facing = true; if (g.gift === 'tune') this.beam = { from: me.head(), to: at, power: this.strain, kind: 'tune' }; }
  }

  update(dt, inp, free) {
    const g = this.g, me = g.me;
    this.exerting = false; this.beam = null; this.facing = false; this.cool -= dt; this.idle += dt;
    if (this.idle > F.willRegenDelaySec) this.will = Math.min(F.willMax, this.will + F.willRegenPerSec * (1 + this.extra) * dt);
    let down = free && inp.tune;
    if (g.o.toggle && free) { if (inp.tuneP) this.latched = !this.latched; down = this.latched; }
    this.down = down;
    const task = g.task;
    const cands = free ? (task?.handles || this.handles) : [];
    for (const h of this.handles) if (h.b) h.b.glow = damp(h.b.glow, 0, 4, dt);
    if (!this.held) this.target = cands.length ? this.pick(cands) : null;
    if (this.target?.b) this.target.b.glow = 1;

    if (free && task?.tune?.(dt, inp, down)) { /* the task consumed it */ }
    else if (this.held) {
      if (!down || this.held.done) { this.drop(); }
      else this.shape(dt, inp);
    } else if (down && this.target && (inp.tuneP || g.o.toggle || this.wantGrab)) {
      this.grab(this.target);
    } else if (down && free) {
      this.focus = approach(this.focus, 1, dt * 3);
      if (g.gift === 'tune' && g.power >= 2) this.exert(dt, null, 0.3);
    }
    if (!down) { this.focus = approach(this.focus, 0, dt * 2); this.wantGrab = false; } else this.wantGrab = !this.held;
    if (!this.exerting) {
      this.strain = damp(this.strain, 0, 8, dt);
      if (me) { me.tune = g.gift === 'tune' ? this.strain : 0; if (/^(tune|examine|work|think)/.test(me.overlay || '')) me.overlay = null; }
    }
  }
  grab(h) {
    this.held = h; this.vel = 0; h.obj.grip = 1;
    if (h.b) { h.b.held = 1; this.g.city.stop(h.b); }
    this.g.sfx('tuneStart', h.aim()); this.g.emit('tuneStart', { h }); this.g.emit('fx', { name: 'ripple', pos: h.aim(), scale: h.b ? 6 : 1 });
  }
  drop() { const h = this.held; if (!h) return; if (h.b) h.b.held = 0; h.obj.grip = 0; this.held = null; this.g.sfx('tuneRelease', h.aim(), 0.6); this.g.emit('tuneEnd'); if (this.g.o.toggle) this.latched = false; }

  shape(dt, inp) {
    const h = this.held, s = h.spec, g = this.g;
    let dir = Math.abs(inp.my) > Math.abs(inp.mx) ? inp.my : (s.side ? inp.mx : 0);
    if (inp.up) dir = inp.up;
    if (s.flip) dir = -dir;
    // Guided handles, and every handle in story mode, travel to their goal while held.
    if ((s.guided || g.o.assist || s.auto) && s.to !== undefined) dir = Math.sign(s.to - h.get());
    this.dir = dir;
    const mul = (h.snag > 0 ? F.snagMul : h.boost > 0 ? F.heaveBoost : 1);
    this.vel = damp(this.vel, dir * h.rate * mul * (1 + this.extra * 0.5), 1 / F.shapeAccelSec * 1.5, dt);
    let v = h.get() + this.vel * dt;
    if ((s.guided || g.o.assist) && s.to !== undefined && Math.sign(s.to - v) !== Math.sign(s.to - h.get())) v = s.to;
    // a handle with a goal catches there, so that pushing through cannot overshoot it
    if (s.to !== undefined && !s.loose && (s.to - h.get()) * (s.to - v) <= 0) { v = s.to; this.vel = 0; }
    v = clamp(v, h.min, h.max);
    h.put(v);
    if (s.also) for (const [k, f] of Object.entries(s.also)) h.b[k] = f(v, h.b);
    if (F.shapeWillPerSec) this.spend(F.shapeWillPerSec * dt);
    this.exert(dt, h.aim(), h.snag > 0 ? 1 : 0.5 + 0.5 * Math.min(1, Math.abs(this.vel) / h.rate), h.snag > 0 ? 'tuneStrain' : dir > 0.1 ? 'tuneUp' : dir < -0.1 ? 'tunePush' : 'tune');
    if (h.b && Math.abs(this.vel) > 1) g.cam.shake = Math.max(g.cam.shake, 0.12);
  }
}
