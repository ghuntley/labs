// An autopilot that plays through the same inputs a person uses. Drives tests, attract mode and ?quick=1.
import { IDLE } from './game.js';
import { T } from './tuning.js';
import { dist, wrap, clamp } from './util.js';

export class Bot {
  constructor(g, { talkS = 0.2, sloppy = 0 } = {}) { this.g = g; this.talkS = talkS; this.route = null; this.cool = 0; this.sloppy = sloppy; this.waited = 0; }
  goTo(I, to, stop = 0.3) {
    const g = this.g, p = g.p;
    if (dist(p, to) <= stop) return true;
    if (!this.route || this.goal !== to && dist(this.goal, to) > 0.5 || (this.age -= 1) < 0) { this.route = g.world.path(p.x, p.z, to.x, to.z) || [to]; this.goal = { x: to.x, z: to.z }; this.age = 90; }
    while (this.route.length > 1 && dist(p, this.route[0]) < 0.25) this.route.shift();
    const q = this.route[0], d = dist(p, q) || 1; I.wx = (q.x - p.x) / d; I.wz = (q.z - p.z) / d; I.my = 1;
    if (this.route.length === 1 && d < 0.15) { I.wx = I.wz = I.my = 0; return true; }
    this.lookAt(I, { x: q.x + I.wx * 2, y: p.y + 1.5, z: q.z + I.wz * 2 }, 0.08);
    return false;
  }
  lookAt(I, o, k = 0.2) {
    const g = this.g, e = g.eye(), yaw = Math.atan2(o.x - e.x, o.z - e.z), pitch = clamp(Math.atan2((o.y ?? 1) - e.y, Math.hypot(o.x - e.x, o.z - e.z)), -1.3, 1.3);
    I.lookX = -clamp(wrap(yaw - g.p.yaw) * k, -0.2, 0.2); I.lookY = -(pitch - g.p.pitch) * k;
    return g.angleTo(o);
  }
  input(dt) {
    const g = this.g, I = { ...IDLE }; this.cool -= dt;
    if (g.mode === 'talk') { if (g.lineT >= this.talkS) g.next(); return I; }
    if (g.mode === 'choice') { if ((this.ct = (this.ct || 0) + dt) >= this.talkS) { this.ct = 0; g.choose(0); } return I; }
    if (g.mode === 'lost') { if ((this.ct = (this.ct || 0) + dt) > 1) { this.ct = 0; g.retry(); } return I; }
    if (g.mode === 'between') { g.proceed(); return I; }
    const t = g.task; if (!t || g.mode !== 'play') return I;
    if (t !== this.task) { this.task = t; this.route = null; this.cool = 0.3; this.waited = 0; }
    const press = (o) => { if (this.cool > 0) return; this.cool = 0.35; I.act = true; if (o) I.pick = o.id; };
    const p = g.p;
    switch (t.kind) {
      case 'go': this.goTo(I, t.to); break;
      case 'find': {
        const o = t.targets.filter(o => !o.off).sort((a, b) => dist(p, a) - dist(p, b))[0]; if (!o) break;
        if (!o.seen) I.altHeld = true;
        if (t.d.look) { this.lookAt(I, o); I.actHeld = true; break; }
        if ((o.it.watch && dist(p, o) < T.watchNearM - 1) || this.goTo(I, o, 1.8)) { if (this.lookAt(I, o) < 0.25 && o.seen) press(o); }
        break;
      }
      case 'link': {
        const pr = t.pairs.find(q => !q.on); if (!pr) break;
        const k = t.from ? pr.ab.find(k => k !== t.from.key) : pr.ab[0], o = t.targets.find(o => o.key === k);
        if (this.lookAt(I, o) < 0.2 || this.cool < -1) press(o); break;
      }
      case 'song': { const n = t.notes.find(n => !n.hit && Math.abs(n.t - t.t - dt) < dt * 0.75 + this.sloppy); if (n) I.lane = n.lane; break; }
      case 'sneak': {
        this.goTo(I, t.to);
        const danger = (x, z) => t.watchers.some(w => w.notice({ x, z }, g.world, t.range + 1.5) > 0 || dist(w, { x, z }) < 2.2);
        const ahead = danger(p.x + I.wx * 1.5, p.z + I.wz * 1.5), here = danger(p.x, p.z);
        if ((ahead || here) && t.decoy <= 0 && (this.waited > 2.5 || t.alert > 0.2)) press();
        if (here && t.alert > 0.25) { I.run = true; if (t.alert > 0.55) I.dash = true; }
        else if (ahead && !here && this.waited < 8) { I.wx = I.wz = 0; I.my = 0; this.waited += dt; }
        else if (!ahead) this.waited = Math.max(0, this.waited - dt * 0.5);
        break;
      }
      case 'grid': if (t.live[0] && t.live[0].t > 0.4) press(t.live[0]); else if (t.hist) press(); break;
      case 'seance': I.actHeld = t.v + t.vel * 0.15 < t.centre; break;
      case 'lure': {
        const goal = t.goalPoint(), o = t.o; if (!goal) break;
        if (o.state === 'warn') { const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz) || 1; I.wx = -dz / d + dx / d * 0.5; I.wz = dx / d + dz / d * 0.5; if (!g.world.free(p.x + I.wx, p.z + I.wz)) { I.wx = -I.wx; I.wz = -I.wz; } I.my = 1; if (o.t > 0.5) I.dash = true; break; }
        const d = dist(p, o); I.actHeld = true;
        // stand a little beyond the goal so the octopus crosses it
        const gx = goal.x - o.x, gz = goal.z - o.z, gl = Math.hypot(gx, gz) || 1;
        let tgt = g.world.nearest(goal.x + gx / gl * 2.5, goal.z + gz / gl * 2.5);
        if (d > 7.5) tgt = { x: o.x + (p.x - o.x) / d * 5, z: o.z + (p.z - o.z) / d * 5 };
        else if (d < 3.6 && dist(p, tgt) < 1) tgt = g.world.nearest(p.x - gz / gl * 3, p.z + gx / gl * 3);
        if (d > 4.5 && d < 7.5 && gl > 3 && dist(p, goal) < gl) { this.lookAt(I, { x: o.x, y: 0.8, z: o.z }); if (d < 5.5) this.goTo(I, tgt, 0.4); break; }
        this.goTo(I, tgt, 0.4); this.lookAt(I, { x: o.x, y: 0.8, z: o.z });
        break;
      }
      case 'ride': {
        const ahead = t.obs.filter(o => !o.gone && o.kind !== 'paper' && o.s > t.s - 0.5 && o.s < t.s + 22);
        if (!ahead.length) break; const s0 = Math.min(...ahead.map(o => o.s)), row = ahead.filter(o => o.s < s0 + 3);
        if (row[0].kind === 'beam') { if (s0 - t.s < t.v * 0.3) I.act = true; break; }
        const bad = new Set(row.map(o => o.lane));
        if (bad.has(t.lane) && this.cool <= 0) { const free = [0, 1, 2].filter(l => !bad.has(l)).sort((a, b) => Math.abs(a - t.lane) - Math.abs(b - t.lane))[0]; I.dir = [Math.sign(free - t.lane), 0]; this.cool = 0.12; }
        break;
      }
      case 'fling': {
        const a = this.lookAt(I, t.lead(), 0.25); I.assist = true;
        if (a < 0.08 && t.cool <= 0 && t.pl.state !== 'pass') { I.act = true; }
        if ((t.pl.state === 'warn' && t.pl.t > T.strafeWarnS * t.easy - 0.1) || (t.pl.state === 'pass' && t.pl.t < 0.7)) I.dash = t.lean <= 0.3;
        break;
      }
      case 'circuit': {
        if (t.hop || this.cool > 0) break; this.cool = 0.25;
        const m = t.steps(t.at), im = t.insp ? t.steps(t.insp.at) : null;
        const w = t.nodes.filter(n => n.want).sort((a, b) => m.get(a) - m.get(b));
        let best = null, bs = 1e9;
        if (!im) { if (w[0]) I.pick = t.toward(t.at, w[0]).id; break; }
        // shortest way to any waiting socket that keeps clear of the inspector
        for (const keep of [1, 0]) {
          const seen = new Set([t.at]), q = t.at.nb.filter(b => im.get(b) > keep).map(b => [b, b]);
          for (const [b] of q) seen.add(b);
          while (q.length && !best) { const [n, first] = q.shift(); if (n.want) best = first; for (const b of n.nb) if (!seen.has(b) && im.get(b) > keep) { seen.add(b); q.push([b, first]); } }
          if (best) break;
        }
        if (!best) for (const b of t.at.nb) if (-im.get(b) < bs) { bs = -im.get(b); best = b; }
        if (best) I.pick = best.id; break;
      }
      case 'coop': {
        if (g.w.over) break;
        const live = g.sweeps.filter(h => !h.hit), threat = live.find(h => dist(h, p) < 4.6);
        if (threat) {
          let best = null, bs = -1;
          for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, x = p.x + Math.cos(a) * 3, z = p.z + Math.sin(a) * 3; if (!g.world.clear(p.x, p.z, x, z)) continue; const s = Math.min(...live.map(h => Math.hypot(h.x - x, h.z - z))); if (s > bs) { bs = s; best = a; } }
          if (best != null) { I.wx = Math.cos(best); I.wz = Math.sin(best); I.my = 1; I.run = true; if (threat.k > 0.5) I.dash = true; }
          this.route = null; break;
        }
        if (t.near >= 0) { I.actHeld = true; this.lookAt(I, g.nodes[t.near], 0.1); break; }
        const n = g.nodes.filter(n => n.st === 0 || n.st === 1).sort((a, b) => dist(p, a) - dist(p, b))[0];
        if (n) { this.goTo(I, n, 1.5); if (n.st === 0 && dist(p, n) < 12) I.altHeld = true; else I.run = true; }
        break;
      }
      case 'dodge': {
        const live = t.haz.filter(h => !h.hit), threat = live.find(h => dist(h, p) < h.r + 0.6);
        if (threat) {
          let best = null, bs = -1;
          for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, x = p.x + Math.cos(a) * 2.8, z = p.z + Math.sin(a) * 2.8; if (!g.world.clear(p.x, p.z, x, z)) continue; const s = Math.min(...live.map(h => Math.hypot(h.x - x, h.z - z))) - (t.home ? dist({ x, z }, t.home) * 0.05 : 0); if (s > bs) { bs = s; best = a; } }
          if (best != null) { I.wx = Math.cos(best); I.wz = Math.sin(best); I.my = 1; I.run = true; if (threat.t > threat.warn * 0.5) I.dash = true; }
        } else if (t.home) this.goTo(I, t.home);
        break;
      }
    }
    return I;
  }
}
