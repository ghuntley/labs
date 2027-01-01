// A computer traveller. Plays through the same inputs as a person.
import { T } from './tuning.js';
import { fits } from './space.js';
import { hazardAt } from './level.js';
import { route } from './nav.js';
import { hazardHits } from './sim.js';
import { rng, clamp } from './util.js';

export class Bot {
  constructor(run, tr, o = {}) {
    this.run = run; this.tr = tr;
    this.skill = o.skill ?? 0.8;
    this.r = rng(o.seed ?? 99);
    this.wait = o.delay ?? this.r.range(0.2, 1.2);
    this.field = run.level.nav.field;
    this.hold = 0; this.think = 0; this.stuck = 0; this.lastNode = -1; this.sameT = 0;
    this.perfect = !!o.perfect;
    this.detour = null; this.greed = o.greed ?? 0.3;
    this.wobble = this.r() * 10;
    this.tmp = new Array(run.n);
    this.pace = o.pace ?? 1;
    if (!this.perfect) tr.speedMul = (0.72 + this.skill * 0.36) * this.pace;
    this.base = tr.speedMul;
    this.visited = new Set();
  }

  update(dt) {
    const { run, tr } = this, nav = run.level.nav, inp = tr.input;
    if (tr.done || run.frozen) { inp.x = inp.y = 0; inp.rip = false; return; }

    // Rip when running low.
    if (this.hold > 0) {
      this.hold -= dt; inp.rip = this.hold > 0;
    } else {
      inp.rip = false;
      if (tr.lift < 2.5 && !(run.hotbox > 0) && tr.cool <= 0 && tr.stun <= 0 && !tr.assist.free) {
        const good = this.perfect || this.r() < this.skill * 0.7;
        this.hold = good ? 0.75 : this.r() < 0.08 ? 2 : this.r.range(0.4, 1.1);
        if (this.perfect && tr.lift <= 0 && this.instant) { tr.lift = T.liftFullSec; this.hold = 0; }
        else inp.rip = true;
      }
    }
    if (this.wait > 0) { this.wait -= dt; inp.x = inp.y = 0; return; }
    if (tr.shift) { inp.x *= 0.5; inp.y *= 0.5; return; }

    // Occasional greed for a donut or the prize.
    if (!this.perfect && (this.think -= dt) <= 0) {
      this.think = 1;
      // Now and then stop to take in the majesty of it all.
      if (this.dawdle) {
        // Keep roughly to an unhurried schedule, unless the player is pulling away.
        let due = tr.time / this.aim; if (this.refP !== undefined) due = Math.max(due, Math.min(this.refP - 0.04, due + 0.25));
        const over = tr.progress - due;
        if ((over > 0.06 && this.r() < 0.75) || this.r() < 0.03) { this.wait = T.botDawdleSec * this.r.range(0.6, 1.4) * (over > 0.15 ? 1.5 : 1); if (this.r() < 0.3) run.emit('dawdle', tr); }
      }
      if (!this.detour) {
        const opts = [];
        if (run.prize && !run.prize.taken && !this.visited.has('pie') && !run.prize.claimed?.has(tr.id)) opts.push({ p: run.prize.p, prize: true, w: this.dawdle ? 0.12 : 0.5 });
        run.level.donuts.forEach((p, i) => { if (!tr.gotD[i] && !this.visited.has(i)) opts.push({ p, i, w: this.greed * 0.25 }); });
        for (const o of opts) {
          if (this.r() > o.w) continue;
          const v = nav.nearest(o.p); if (v < 0) continue;
          const f = this.fieldTo(v);
          if (f.dist[tr.node] < (o.prize ? 50 : 26)) { this.detour = { ...o, f, t: 16 }; this.visited.add(o.prize ? 'pie' : o.i); break; }
        }
      }
    }
    if (this.detour) {
      const d = this.detour; d.t -= dt;
      if (d.t <= 0 || (d.prize ? !run.prize || run.prize.taken || run.prize.claimed?.has(tr.id) : tr.gotD[d.i])) this.detour = null;
    }
    const field = this.detour ? this.detour.f : this.field;
    let v = nav.nearest(tr.p, field);
    if (v < 0) { this.detour = null; v = tr.node; }
    if (v === this.lastNode) this.sameT += dt; else { this.sameT = 0; this.lastNode = v; }

    if (this.rv !== v || this.rf !== field) { this.rv = v; this.rf = field; this.rt = route(nav, v, 8, field); }
    const rt = this.rt, w = rt.length > 1 ? rt[1] : -1;
    let tx, ty;
    if (w < 0) {
      const g = this.detour ? this.detour.p : run.level.goal; tx = g[0]; ty = g[1];
    } else {
      const [k, dir] = nav.stepAxis(v, w);
      const here = nav.at(v, this.tmp);
      if (k >= 2) {
        const dh = Math.hypot(here[0] - tr.p[0], here[1] - tr.p[1]);
        const dest = run.landing(tr.p, k, dir);
        if (dest && (dh < 1.3 || this.sameT > 0.5)) {
          inp.x = inp.y = 0;
          if (!tr.lifted) return;
          const end = run.ride(tr.p, k, dir, dest).dest;
          if ((this.brave ?? 0) <= 0 && this.danger(end, 0.35)) { this.held = (this.held ?? 0) + dt; if (this.held > 2.5) { this.brave = 1.5; this.held = 0; } return; }
          tr.focus = k;
          if (run.shiftBy(tr, k, dir) && !this.perfect) {
            const g = tr.ahead(field);
            if (!(g && g.steps === 0 && g.axis === k)) this.wait = tr.shift.dur + (1 - this.skill) * this.r.range(0.4, 1.8) * (this.lag ?? 1);
          }
          return;
        }
        tx = here[0]; ty = here[1];
      } else {
        // Aim a few cells down the path while it stays on this floor.
        let e = w; const path = [w];
        for (let i = 2; i < Math.min(rt.length, 6); i++) { const x = rt[i]; if (nav.stepAxis(e, x)[0] >= 2) break; e = x; path.push(x); }
        let tgt = nav.at(path[0]);
        const cut = run.space.slice(tr.p);
        for (let i = path.length - 1; i > 0; i--) { const q = nav.at(path[i]); if (clearLine(cut, tr.p, q)) { tgt = q; break; } }
        if (field.next[e] < 0 && !this.detour && clearLine(cut, tr.p, run.level.goal)) tgt = run.level.goal;
        tx = tgt[0]; ty = tgt[1];
        if (this.sameT > 1.5) { const q = nav.at(w); tx = q[0]; ty = q[1]; }
      }
    }
    let dx = tx - tr.p[0], dy = ty - tr.p[1];
    const d = Math.hypot(dx, dy) || 1;
    dx /= d; dy /= d;
    if (!this.perfect) {
      const wob = Math.sin(run.t * 1.3 + this.wobble) * 0.25 * (1.1 - this.skill);
      const c = Math.cos(wob), s = Math.sin(wob);
      [dx, dy] = [dx * c - dy * s, dx * s + dy * c];
    }
    // Hesitate before a buzzkill.
    if (run.hazards.length && (this.perfect || this.skill > 0.5)) {
      const q = tr.p.slice(); q[0] += dx * 1.6; q[1] += dy * 1.6;
      if ((this.danger(q, 0.25) || this.danger(q, 0.5)) && !this.danger(tr.p, 0.3) && (this.brave ?? 0) <= 0) {
        this.held = (this.held ?? 0) + dt;
        if (this.held > 2.5) { this.brave = 1.5; this.held = 0; }
        inp.x = inp.y = 0; return;
      }
      this.brave = (this.brave ?? 0) - dt;
      if (this.brave < -1) this.held = 0;
    }
    const slow = d < 0.6 ? Math.max(0.35, d / 0.6) : 1;
    inp.x = dx * slow; inp.y = dy * slow;
  }

  fieldTo(v) {
    const c = this.run.fields ??= new Map();
    if (!c.has(v)) c.set(v, this.run.level.nav.flow([v]));
    return c.get(v);
  }

  danger(q, ahead) {
    const { run, tr } = this;
    for (let i = 0; i < run.hazards.length; i++) {
      if (tr.dazzle[i] > ahead) continue;
      const h = run.hazards[i];
      if (Math.abs(h.c[0] - q[0]) > 14 || Math.abs(h.c[1] - q[1]) > 14) continue;
      const save = h.p; h.p = hazardAt(h, run.clock + ahead, this.tmpH ??= new Array(run.n));
      const hit = hazardHits(h, q); h.p = save;
      if (hit) return true;
    }
    return false;
  }

  // Gentle rubber banding against a reference traveller.
  band(ref) {
    if (this.perfect || !ref) return;
    this.refP = ref.progress;
    const gap = clamp((ref.progress - this.tr.progress) * 4, -1, 1);
    const fade = this.tr.progress > 0.85 ? 0.3 : 1;
    this.tr.speedMul = this.base * (1 + gap * T.botBand * fade);
  }
}

export function clearLine(cut, a, b) {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(d / 0.5);
  for (let i = 1; i < n; i++) if (!fits(cut, a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)) return false;
  return true;
}
