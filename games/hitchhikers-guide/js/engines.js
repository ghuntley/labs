// The eight kinds of play inside the story. Pure simulation, driven at a fixed step.
import { T, FEEL } from './tuning.js';
import { clamp, damp, rng, hashStr, smooth, noise, wrap } from './util.js';

class Engine {
  constructor(g, def) {
    this.g = g; this.def = def; this.cfg = def.cfg; this.kind = def.engine;
    this.r = rng(hashStr(def.id) + g.fails * 31);
    this.D = g.diff;
    this.ease = FEEL.adaptive ? Math.min(0.45, g.fails * 0.15) : 0;
    this.lenient = this.D.window * (1 + this.ease);
    this.drain = this.D.drain * (1 - this.ease);
    this.pace = this.D.pace * (1 - this.ease * 0.5);
    this.t = 0; this.progress = 0; this.over = null; this.misses = 0; this.streak = 0;
  }
  get boost() { return this.g.courage > 0 ? 1 + T.courageBoost : 1; }
  emit(type, o) { this.g.emit(type, o); }
  win() { if (this.over) return; this.over = 'won'; this.progress = 1; }
  lose(why) { if (this.over || this.g.god) return; this.over = 'lost'; this.why = this.cfg.lose || why; }
  good(n, why, perfect) { this.streak++; this.g.add(n, why); if (perfect) this.g.stats.perfect++; }
  bad() { this.streak = 0; this.misses++; }
  aid() {}
}

// ------------------------------------------------------------------ hold
// Keep a wandering needle inside a band. Holding pushes it up, letting go lets it fall.
class Hold extends Engine {
  constructor(g, def) {
    super(g, def);
    const c = this.cfg;
    this.mode = c.mode || 'steady'; this.need = Math.max(c.time || 8, g.cueTime(def) * 0.85); this.plan = g.planCues(def, this.need);
    this.zone = clamp((c.zone || 0.3) * this.lenient, 0.15, 0.6);
    this.v = 0.5; this.vel = 0; this.c = 0.5; this.grip = 1; this.inside = true; this.outT = 0; this.shoveT = T.holdShoveEveryS; this.warn = 0; this.dir = 1; this.tick = 0; this.started = false;
    this.seed = this.r.int(1, 999);
  }
  get half() { return this.zone / 2 * (this.g.courage > 0 ? 1.3 : 1); }
  step(dt, inp) {
    this.t += dt;
    const drift = (this.cfg.drift || 0.6) * this.pace;
    if (inp.act) this.started = true;
    if (!this.started && this.t < 4) return;
    this.started = true; this.run = (this.run || 0) + dt;
    // the band wanders
    const wander = this.mode === 'pull' ? 0.5 : this.mode === 'charge' ? 0.7 : 1;
    const target = 0.5 + (noise(this.run * T.holdDriftPerS * 2.2 * drift, 0.5, this.seed) - 0.5) * 1.3 * wander + (this.mode === 'pull' ? Math.sin(this.run * 0.8) * 0.12 : 0);
    this.c = damp(this.c, clamp(target, this.half + 0.05, 0.95 - this.half), 2.5, dt);
    let push = inp.act ? T.holdRisePerS : -T.holdFallPerS;
    if (this.mode === 'pull') push -= 0.12 + 0.1 * Math.sin(this.run * 3);
    this.vel = damp(this.vel, push * 0.6, T.holdInertiaPerS, dt);
    this.v += this.vel * dt;
    // resistance shoves the needle, after a warning
    if (this.mode === 'resist') {
      this.shoveT -= dt * this.pace;
      if (this.shoveT < T.holdShoveWarnS && !this.warn) { this.warn = 1; this.dir = this.v > 0.5 ? -1 : 1; this.emit('warn'); }
      if (this.shoveT <= 0) { this.warn = 0; this.shoveT = T.holdShoveEveryS * this.r.range(0.8, 1.3); this.vel += this.dir * T.holdShove * 5 * Math.min(1.2, this.drain); this.emit('shove', { dir: this.dir }); }
    }
    if (this.v < 0 || this.v > 1) { this.v = clamp(this.v, 0, 1); this.vel = 0; }
    const off = Math.abs(this.v - this.c), was = this.inside;
    this.inside = off <= this.half;
    if (this.inside !== was) this.emit(this.inside ? 'in' : 'out');
    if (this.inside) {
      this.outT = 0;
      const perfect = off < this.half * T.holdPerfectFrac;
      this.progress = Math.min(1, this.progress + dt / this.need * this.boost * (perfect ? 1.15 : 1));
      this.grip = Math.min(1, this.grip + dt * 0.12);
      this.tick += dt; if (this.tick > 1) { this.tick = 0; this.good(perfect ? T.scorePerfect : T.scoreHit, '', perfect); this.emit('steady', { perfect, streak: this.streak }); }
    } else {
      this.outT += dt;
      if (this.outT > T.holdMercyS && this.run > T.holdGraceS) {
        if (this.streak) this.bad();
        this.grip -= T.holdDrainPerS * this.drain * dt;
        if (this.g.god) this.grip = Math.max(0.3, this.grip);
        if (this.grip <= 0) { this.grip = 0; this.lose({ pull: 'Your grip slipped', resist: 'It was too strong', charge: 'The charge drained away', steady: 'You lost your nerve' }[this.mode]); }
      }
    }
    if (this.progress >= 1) this.win();
  }
  aid(k) { this.grip = Math.min(1, this.grip + k * 2); }
  bot() { return { act: this.v + this.vel * 0.12 < this.c }; }
}

// ------------------------------------------------------------------ rhythm
class Rhythm extends Engine {
  constructor(g, def) {
    super(g, def);
    const c = this.cfg;
    this.beat = 60 / (c.bpm || 90); this.off = c.mode === 'off';
    const n = Math.max(c.beats || 20, Math.ceil(g.cueTime(def) * 0.9 / this.beat));
    this.lead = T.leadBeats * this.beat;
    this.notes = Array.from({ length: n }, (_, i) => ({ i, t: this.lead + (i + (this.off ? 0.5 : 0)) * this.beat, st: 0 }));
    this.win_ = Math.min(this.beat * 0.42, T.hitWindowMs / 1000 * this.lenient); this.perf = T.perfectWindowMs / 1000 * this.lenient;
    this.len = this.lead + (n + 1) * this.beat; this.got = 0; this.b = -1; this.i = 0;
    this.plan = g.planCues(def, this.len - this.lead);
  }
  // 1 on each beat of the world, decaying after.
  get pulse() { const f = (this.t / this.beat) % 1; return Math.exp(-f * 5); }
  get next() { return this.notes[this.i]; }
  step(dt, inp) {
    this.t += dt;
    const b = Math.floor(this.t / this.beat);
    if (b !== this.b) { this.b = b; this.emit('beat', { b, lead: this.t < this.lead }); }
    let n = this.next;
    if (inp.actP && n) {
      const d = this.t - n.t;
      if (Math.abs(d) <= this.win_ * (this.g.courage > 0 ? 1.2 : 1)) {
        const perfect = Math.abs(d) <= this.perf; n.st = 1; this.i++; this.got++;
        this.good(perfect ? T.scorePerfect : T.scoreHit, '', perfect); this.emit('note', { perfect, streak: this.streak, i: n.i });
      } else if (this.t > this.lead - this.beat && d < 0 && this.t - (this.lastTap || -9) > 0.1) {
        // tapping on the marked beat is giving in
        if (this.off && Math.abs(d + this.beat / 2) < this.win_) { this.bad(); this.emit('miss', { why: 'Too early' }); }
        else this.emit('tap');
      }
      this.lastTap = this.t;
    }
    n = this.next;
    while (n && this.t - n.t > this.win_) {
      n.st = -1; this.i++;
      if (FEEL.firstGrace && n.i < T.rhythmGraceBeats) this.got += 0.5; else this.bad();
      this.emit('miss', { why: n.i < T.rhythmGraceBeats ? 'Find the beat' : 'Missed' });
      n = this.next;
    }
    this.progress = clamp((this.t - this.lead) / (this.len - this.lead - this.beat), 0, 0.999);
    if (this.t >= this.len) {
      const need = T.rhythmPassFrac / this.lenient;
      if (this.got / this.notes.length >= need || this.g.god) this.win(); else this.lose('You lost the rhythm');
    }
  }
  aid() { this.got = Math.min(this.i, this.got + 0.25); }
  bot() { const n = this.next; return { actP: !!n && this.t >= n.t - 0.01 }; }
}

// ------------------------------------------------------------------ quiz
class Quiz extends Engine {
  constructor(g, def) {
    super(g, def);
    this.soft = !!this.cfg.soft; this.limit = (this.cfg.time || 0) * this.lenient;
    this.lives = this.maxLives = Math.max(2, T.quizLives + this.D.lives + g.fails);
    this.k = -1; this.wait = 0; this.advance(true);
  }
  advance(quiet) {
    this.k++;
    if (this.k >= this.def.asks.length) { this.q = null; this.win(); return; }
    const a = this.def.asks[this.k], order = a.a.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = this.r.int(0, i); [order[i], order[j]] = [order[j], order[i]]; }
    this.q = { line: a, order, out: new Set(), left: this.limit + this.g.lineTime(a) * 0.6, clean: true };
    this.q.total = this.q.left;
    this.progress = this.k / this.def.asks.length;
    if (!quiet) this.emit('ask', { line: a });
  }
  step(dt, inp) {
    this.t += dt;
    if (this.wait > 0) {
      if (this.g.cue || this.g.cueQ.length) { if (inp.actP || inp.pick >= 0) { if (this.t - this.saidAt > T.skipGuardS * 2) this.g.skipCue(); } return; }
      this.wait -= dt; if (this.wait <= 0) { if (this.after) { const f = this.after; this.after = null; f(); } } return;
    }
    if (!this.q) return;
    if (this.limit && !this.soft) {
      this.q.left -= dt * (this.g.courage > 0 ? 0.5 : 1);
      if (this.q.left <= 0) { this.q.left = 0; this.wrong(-1); return; }
    }
    if (inp.pick !== undefined && inp.pick >= 0) this.answer(inp.pick);
  }
  // i is the index in the authored list; 0 is right.
  answer(i) {
    const q = this.q; if (!q || this.wait > 0 || this.over || q.out.has(i) || i >= q.line.a.length) return;
    if (i === 0) {
      this.g.stats.quiz++; this.good(q.clean ? T.scoreQuiz : T.scoreQuiz / 2, q.clean ? 'Nicely put' : '', q.clean);
      this.emit('right', { i }); this.wait = this.reply(i) ? T.quizReplyS : T.quizRightS; this.after = () => this.advance();
    } else this.wrong(i);
  }
  // What is said in answer to a choice.
  reply(i) {
    const r = this.q.line.r?.[i]; if (!r?.length) return false;
    this.g.cueQ.push(...r); this.saidAt = this.t; return true;
  }
  wrong(i) {
    const q = this.q; q.clean = false; this.bad();
    if (i < 0) i = q.order.find(o => o !== 0 && !q.out.has(o)) ?? 1;
    q.out.add(i); this.emit('wrong', { i });
    const said = this.reply(i);
    if (!this.soft) {
      this.lives--; if (this.g.god) this.lives = Math.max(1, this.lives);
      if (this.lives <= 0) { this.wait = T.quizWrongS; this.after = () => this.lose('You ran out of things to say'); return; }
      q.left = Math.max(q.left, this.limit * 0.6);
    }
    this.wait = said ? T.quizReplyS : T.quizWrongS * 0.5;
  }
  aid() { if (this.q && this.limit) this.q.left = Math.min(this.q.total, this.q.left + 1); }
  bot() { return this.t - (this.bt ??= this.t) > 1.2 && this.q && this.wait <= 0 ? (this.bt = this.t, { pick: 0 }) : {}; }
}

// ------------------------------------------------------------------ flight
// Each course: height, sway, and how much of the usual steering room it allows.
export const COURSES = {
  cosmos: { y: 0, ax: 30, ay: 12, k: 1.2 },
  hyper: { y: 0, ax: 40, ay: 24, f: 1.6, k: 1.1 },
  raid: { y: 0, ax: 40, ay: 18, k: 1.1 },
  war: { y: 0, ax: 36, ay: 16, k: 1.1 },
  sea: { y: 2.2, ax: 50, ay: 0, f: 0.8, k: 1.1, flat: true, calm: true },
  orbit: { y: 120, ax: 50, ay: 20, k: 1.1 },
  fall: { y: 0, ax: 30, ay: 6, k: 0.9, drop: 900, even: true },
  tunnel: { y: 0, ax: 50, ay: 20, f: 1.1, k: 0.45 },
  factory: { y: 0, ax: 50, ay: 24, f: 0.7, k: 1.2 },
  ocean: { y: 1.5, ax: 30, ay: 0, k: 0.8, flat: true },
  square: { y: 30, ax: 20, ay: 4, f: 1.2, k: 0.6, drop: 10, calm: true },
};
// The centre line of a course, d metres along.
export function course(name, d, len) {
  const c = COURSES[name] || COURSES.cosmos, f = c.f || 1, u = clamp(d / len, 0, 1), ease = smooth(d / 150) * (c.calm ? 1 - smooth((d - len + 300) / 300) : 1);
  return { x: Math.sin(d * 0.004 * f) * c.ax * ease, y: c.y + Math.sin(d * 0.006 * f + 1) * c.ay * ease - (c.drop || 0) * (c.even ? clamp(d / len, 0, 1.1) : smooth(u)), z: -d };
}

class Fly extends Engine {
  constructor(g, def) {
    super(g, def);
    const c = this.cfg, n = c.gates || 12;
    this.name = c.course || 'cosmos'; this.C = COURSES[this.name] || COURSES.cosmos; this.speed = this.cruise = c.speed || 40;
    this.sx = T.flySpanX * this.C.k; this.sy = this.C.flat ? 0 : T.flySpanY * this.C.k;
    const dur = Math.max(n * T.flyPerGateS, g.cueTime(def) + 4);
    const F = g.L.flight || { len: 2000 };
    this.len = F.fixed ? F.len : Math.min(F.len, dur * this.cruise);
    if (F.fixed || dur * this.cruise > this.len) this.speed = this.cruise = clamp(this.len / dur, this.cruise * 0.5, this.cruise * 1.3);
    this.d = 0; this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.kick = 0; this.got = 0; this.slow = 0; this.mercy = 0;
    const gr = T.gateRadiusM * Math.max(0.75, this.C.k);
    this.gates = Array.from({ length: n }, (_, i) => {
      const d = this.len * (0.06 + 0.9 * i / Math.max(1, n - 1)), a = i * 1.3 + this.r() * 0.5, k = i === 0 ? 0 : 0.5 + this.r() * 0.4;
      return { i, d, ox: Math.cos(a) * this.sx * k, oy: Math.sin(a * 1.3) * this.sy * k * 0.8, r: gr, st: 0, word: def.words?.[i] || '' };
    });
    for (const q of this.gates) Object.assign(q, this.at(q.d, q.ox, q.oy));
    // obstacles between the gates, never on the line joining two of them
    this.rocks = [];
    if (c.rocks) {
      this.lives = this.maxLives = Math.max(2, T.flyLives + this.D.lives + g.fails);
      const per = Math.max(1, Math.round(c.rocks * 4 * (this.D.pace < 1 ? 0.6 : 1) * (1 - this.ease)));
      for (let i = 1; i < n - 1; i++) {
        const A = this.gates[i], B = this.gates[i + 1];
        for (let j = 0; j < per; j++) {
          const u = 0.3 + 0.4 * (j + this.r() * 0.6) / per, lx = A.ox + (B.ox - A.ox) * u, ly = A.oy + (B.oy - A.oy) * u, r = T.rockRadiusM * Math.max(0.7, this.C.k);
          let ox, oy, tries = 0;
          do { ox = this.r.range(-1, 1) * this.sx; oy = this.r.range(-1, 1) * this.sy; } while (Math.hypot(ox - lx, oy - ly) < r + gr * 0.9 && ++tries < 20);
          if (tries >= 20) continue;
          const d = A.d + (B.d - A.d) * u;
          this.rocks.push({ i: this.rocks.length, d, ox, oy, r, st: 0, ...this.at(d, ox, oy) });
        }
      }
    }
    this.plan = g.planCues(def, this.len / this.cruise);
    this.place();
  }
  at(d, ox, oy) { const c = course(this.name, d, this.g.L.flight?.len || this.len); return { x: c.x + ox, y: c.y + oy, z: c.z }; }
  get next() { return this.gates.find(q => !q.st); }
  place() { const p = this.g.p, q = this.at(this.d, this.x, this.y); p.x = q.x; p.y = q.y; p.z = q.z; p.yaw = Math.PI; }
  step(dt, inp) {
    this.t += dt; this.mercy -= dt; this.slow = Math.max(0, this.slow - dt);
    const sp = T.flySteerMps * Math.max(0.7, this.C.k);
    let tx = (inp.mx || 0) * sp, ty = this.sy ? (inp.mz || 0) * sp * 0.8 : 0;
    const n = this.next;
    if (FEEL.assist && n && n.d - this.d < 80 && (inp.assist || this.g.courage > 0)) { const k = T.flyAssist * (this.g.courage > 0 ? 2 : 1); tx += (n.ox - this.x) * k; ty += (n.oy - this.y) * k; }
    this.vx = damp(this.vx, tx, T.flyAccelPerS, dt); this.vy = damp(this.vy, ty, T.flyAccelPerS, dt);
    this.x = clamp(this.x + this.vx * dt, -this.sx * 1.2, this.sx * 1.2); this.y = clamp(this.y + this.vy * dt, -this.sy * 1.2, this.sy * 1.2);
    this.kick = Math.max(0, this.kick - dt);
    const boost = (!!inp.act || this.kick > 0) && this.slow <= 0;
    this.boosting = boost;
    this.speed = damp(this.speed, this.cruise * (this.slow > 0 ? T.rockSlowK : boost ? T.flyBoostK : 1), 3, dt);
    this.d = Math.min(this.len, this.d + this.speed * dt);
    this.place();
    for (const q of this.gates) if (!q.st && q.d <= this.d) {
      const off = Math.hypot(q.ox - this.x, q.oy - this.y);
      if (off < q.r * T.gateK * Math.sqrt(this.lenient)) { q.st = 1; this.got++; this.g.stats.gates++; this.kick = T.flyBoostS; const perfect = off < q.r * 0.4; this.good(T.scoreGate + (perfect ? T.scorePerfect : 0), '', perfect); this.emit('gate', { q, streak: this.streak, perfect }); }
      else { q.st = -1; this.bad(); this.emit('missgate', { q }); }
    }
    for (const o of this.rocks) if (!o.st && o.d <= this.d) {
      o.st = 1;
      if (this.mercy <= 0 && Math.hypot(o.ox - this.x, o.oy - this.y) < o.r * T.hurtK + 1) {
        o.st = 2; this.mercy = T.mercyS; this.slow = T.rockSlowS; this.kick = 0; this.bad();
        if (!this.g.god) this.lives--;
        if (FEEL.hitStop) this.g.stopT = T.hitStopMs / 1000;
        this.emit('hurt', { why: 'Collision', o });
        if (this.lives <= 0) { this.lose('You took one knock too many'); return; }
      }
    }
    this.progress = Math.min(0.999, this.d / this.len);
    if (this.d >= this.len) this.win();
  }
  aid() { this.kick = Math.max(this.kick, 0.3); }
  bot() {
    const n = this.next; if (!n) return {};
    let tx = n.ox, ty = n.oy;
    for (const o of this.rocks) if (!o.st && o.d - this.d < 70 && Math.hypot(o.ox - this.x, o.oy - this.y) < o.r + 5) { tx = this.x + Math.sign(this.x - o.ox || 1) * 12; }
    return { mx: clamp((tx - this.x) * 0.15, -1, 1), mz: clamp((ty - this.y) * 0.2, -1, 1) };
  }
}

// ------------------------------------------------------------------ arena
// Gather what matters while dodging what threatens it.
class Arena extends Engine {
  constructor(g, def) {
    super(g, def);
    const c = this.cfg, L = g.L, p = g.p;
    this.theme = c.theme || 'chase'; this.count = c.count || 6; this.R = c.radius || 10;
    this.C = L.arena ? { ...L.arena } : c.at ? { x: c.at[0], z: c.at[1] } : { x: p.x, z: p.z }; this.home = { x: p.x, z: p.z, yaw: p.yaw };
    this.words = def.words || [];
    this.lives = this.maxLives = Math.max(2, T.arenaLives + this.D.lives + g.fails);
    this.got = 0; this.picks = []; this.haz = []; this.waves = []; this.strikes = []; this.mercy = 0; this.dash = 0; this.dashCd = 0; this.spawnT = T.firstGraceS; this.id = 0; this.kx = this.kz = 0;
    this.gap = clamp(g.cueTime(def) * 1.1 / this.count, g.quick > 1 ? 0.3 : 2.6, 5);
    g.placeAt(p, this.C.x, this.C.z + this.R * 0.5, Math.PI); p.pose = 'idle';
    // onlookers step back to the edge
    this.aside = [];
    for (const a of g.actors) {
      if (a === p || a.hidden || (a.fixed && !c.hide) || (a.pose !== 'idle' && !c.hide)) continue;
      if (c.hide?.includes(a.id)) { a.hidden = true; (this.gone ||= []).push(a); continue; }
      if (a.fixed || a.pose !== 'idle') continue;
      const d = Math.hypot(a.x - this.C.x, a.z - this.C.z), edge = this.R + a.r + 0.6; if (d > edge) continue;
      this.aside.push({ a, x: a.x, z: a.z, yaw: a.yaw });
      let best = null;
      for (let i = 0; i < 24 && !best; i++) {
        const an = Math.atan2(a.x - this.C.x, a.z - this.C.z) + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.26, x = this.C.x + Math.sin(an) * edge, z = this.C.z + Math.cos(an) * edge, q = L.confine({ x, z }, a.r);
        if (Math.hypot(q.x - x, q.z - z) < 0.05 && !g.actors.some(o => o !== a && !o.hidden && Math.hypot(o.x - x, o.z - z) < o.r + a.r + 0.3)) best = q;
      }
      if (best) g.placeAt(a, best.x, best.z, Math.atan2(this.C.x - best.x, this.C.z - best.z));
    }
    const nh = Math.max(1, Math.round((c.hazards || 3) * (this.D.pace < 1 ? 0.7 : 1) * (1 - this.ease)));
    if (this.theme === 'strike') this.nh = nh;
    else if (this.theme === 'crowd') for (let i = 0; i < nh; i++) { // patrols sweep across in straight lanes
      const dir = i % 2 ? 1 : -1, lane = (i + 0.5) / nh * 1.3 - 0.75;
      this.haz.push({ id: ++this.id, x: this.C.x + this.r.range(-0.9, 0.9) * this.R, z: this.C.z + lane * this.R, a: dir * Math.PI / 2, r: 0.9, kind: 0, march: dir, t: 0 });
    }
    else for (let i = 0; i < nh; i++) { const q = this.spot(Math.min(6, this.R * 0.7)); this.haz.push({ id: ++this.id, ...q, a: this.r() * 6.28, r: T.hazardRadiusM * (this.R < 8 ? 0.75 : 1), kind: this.theme === 'drift' ? 0 : i % 2, t: 0 }); }
    this.spawn(); this.pend = this.gap;
  }
  free(x, z, pad = 0.6) { return Math.hypot(x - this.C.x, z - this.C.z) < this.R && !this.g.L.blocked(x, z, pad); }
  spot(min = 4) {
    const p = this.g.p; let q;
    for (let i = 0; i < 40; i++) {
      const a = this.r() * 6.283, d = Math.sqrt(this.r()) * (this.R - 1); q = { x: this.C.x + Math.cos(a) * d, z: this.C.z + Math.sin(a) * d };
      if (this.free(q.x, q.z, 0.8) && Math.hypot(q.x - p.x, q.z - p.z) > min && !this.picks.some(k => Math.hypot(k.x - q.x, k.z - q.z) < 3)) return q;
    }
    return { x: this.C.x, z: this.C.z };
  }
  spawn() {
    const i = this.got + this.picks.length; if (i >= this.count) return;
    this.picks.push({ id: ++this.id, ...this.spot(Math.min(4, this.R * 0.5)), word: this.words[i % (this.words.length || 1)] || '', t: 0 });
  }
  hurt(dx, dz, why) {
    if (this.mercy > 0 || this.iframes > 0) return;
    this.mercy = T.mercyS; this.bad();
    const l = Math.hypot(dx, dz) || 1; this.kx = dx / l * T.knockMps; this.kz = dz / l * T.knockMps;
    if (!this.g.god) this.lives--;
    if (FEEL.hitStop) this.g.stopT = T.hitStopMs / 1000;
    this.emit('hurt', { why });
    if (this.lives <= 0) this.lose(why);
  }
  step(dt, inp) {
    const g = this.g, p = g.p; this.t += dt;
    this.mercy -= dt; this.dashCd -= dt; this.iframes = (this.iframes || 0) - dt;
    const [mx, mz] = g.dirOf(inp); const m = Math.hypot(mx, mz);
    if (inp.actP) this.buf = T.bufferMs / 1000; else this.buf = (this.buf || 0) - dt;
    if ((inp.actP || (FEEL.buffer && this.buf > 0)) && this.dashCd <= 0) {
      this.buf = 0; this.dash = T.dashS; this.iframes = T.dashIFramesS; this.dashCd = T.dashCooldownS;
      this.dx = m > 0.1 ? mx / m : Math.sin(p.yaw); this.dz = m > 0.1 ? mz / m : Math.cos(p.yaw); this.emit('dash');
    }
    if (this.dash > 0) { this.dash -= dt; p.vx = this.dx * T.dashMps; p.vz = this.dz * T.dashMps; }
    else g.drive(p, mx * T.arenaMps * this.boost, mz * T.arenaMps * this.boost, dt);
    p.x += (p.vx + this.kx) * dt; p.z += (p.vz + this.kz) * dt;
    this.kx = damp(this.kx, 0, 8, dt); this.kz = damp(this.kz, 0, 8, dt);
    const ox = p.x - this.C.x, oz = p.z - this.C.z, od = Math.hypot(ox, oz);
    if (od > this.R) { p.x = this.C.x + ox / od * this.R; p.z = this.C.z + oz / od * this.R; }
    g.settle(p, dt);

    // pickups
    this.pend = (this.pend || 0) - dt;
    if (this.picks.length < 3 && this.pend <= 0) { this.spawn(); this.pend = this.gap; }
    for (const k of this.picks) {
      k.t += dt; const d = Math.hypot(k.x - p.x, k.z - p.z);
      if (FEEL.magnetism && d < T.magnetM && d > 0.01) { const s = Math.min(d, 10 * dt); k.x += (p.x - k.x) / d * s; k.z += (p.z - k.z) / d * s; }
      if (d < T.pickupM) { k.done = true; this.got++; this.good(T.scorePick, ''); this.emit('pick', { k, streak: this.streak }); }
    }
    this.picks = this.picks.filter(k => !k.done);
    this.progress = Math.min(0.999, this.got / this.count);
    if (this.got >= this.count) { this.win(); return; }

    const live = this.t > (FEEL.firstGrace ? T.firstGraceS : 0), sp = T.hazardMps * this.pace * (g.courage > 0 ? 0.6 : 1);
    for (const h of this.haz) {
      h.t += dt; const dx = p.x - h.x, dz = p.z - h.z, d = Math.hypot(dx, dz);
      if (h.march) {
        h.v = sp * 1.1; h.x += h.march * h.v * dt; if (Math.abs(h.x - this.C.x) > this.R + 6) h.x = this.C.x - h.march * (this.R + 6);
        if (live && d < h.r * T.hurtK + 0.2) this.hurt(dx, dz, 'A patrol caught you');
        continue;
      }
      // drifters wander; seekers lean toward the player
      if (h.kind && live) { const want = Math.atan2(dx, dz); h.a += clamp(Math.atan2(Math.sin(want - h.a), Math.cos(want - h.a)), -1.2 * dt, 1.2 * dt); }
      else h.a += Math.sin(h.t * 0.7 + h.id) * 0.8 * dt;
      const v = sp * (h.kind ? 0.85 : 1);
      h.x += Math.sin(h.a) * v * dt; h.z += Math.cos(h.a) * v * dt;
      if (!this.free(h.x, h.z, 0.3)) { h.a = Math.atan2(this.C.x - h.x, this.C.z - h.z) + this.r.range(-0.6, 0.6); h.x += Math.sin(h.a) * 0.1; h.z += Math.cos(h.a) * 0.1; }
      if (live && d < h.r * T.hurtK + 0.2) this.hurt(dx, dz, 'You were caught');
    }
    if (this.theme === 'strike') {
      this.spawnT -= dt * this.pace;
      if (this.spawnT <= 0) {
        this.spawnT = T.hazardEveryS * (1.4 - this.progress * 0.5) * (6 / Math.max(3, this.nh));
        this.n = (this.n || 0) + 1;
        const core = g.L.core || this.C;
        if (this.n % 3 === 0) { this.waves.push({ id: ++this.id, x: core.x, z: core.z, r: 3, t: -T.hazardWarnS }); this.emit('warn'); }
        else for (let i = 0; i < (this.progress > 0.5 ? 3 : 2); i++) {
          const q = i === 0 ? { x: p.x + p.vx * 0.4, z: p.z + p.vz * 0.4 } : this.spot(0);
          this.strikes.push({ id: ++this.id, ...q, r: 2, t: 0, warn: T.hazardWarnS * 1.3 * Math.sqrt(this.lenient) });
        }
      }
      for (const w of this.waves) { w.t += dt; if (w.t < 0) continue; w.r += T.waveMps * this.pace * dt; const d = Math.hypot(p.x - w.x, p.z - w.z); if (Math.abs(d - w.r) < T.waveWidthM * T.hurtK) this.hurt(p.x - w.x, p.z - w.z, 'Caught in the blast'); }
      this.waves = this.waves.filter(w => w.r < 30);
      for (const s of this.strikes) {
        s.t += dt;
        if (s.t >= s.warn && !s.hit) { s.hit = true; this.emit('strike', { s }); if (Math.hypot(p.x - s.x, p.z - s.z) < s.r * T.hurtK + 0.2) this.hurt(p.x - s.x, p.z - s.z, 'Caught in the blast'); }
      }
      this.strikes = this.strikes.filter(s => !s.hit);
    }
  }
  end() { const g = this.g; g.placeAt(g.p, this.home.x, this.home.z, this.home.yaw); for (const o of this.aside) g.placeAt(o.a, o.x, o.z, o.yaw); for (const a of this.gone || []) a.hidden = false; }
  aid() { this.mercy = Math.max(this.mercy, 0.4); }
  bot() {
    const p = this.g.p; let k = null, bd = 1e9;
    for (const q of this.picks) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; k = q; } }
    let x = k ? (k.x - p.x) / bd : 0, z = k ? (k.z - p.z) / bd : 0, actP = false;
    for (const h of this.haz) { const dx = p.x - h.x, dz = p.z - h.z, d = Math.hypot(dx, dz); if (d < 3.5) { x += dx / d * (3.5 - d); z += dz / d * (3.5 - d); if (d < 1.8) actP = true; } }
    for (const s of this.strikes) { const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz) || 0.1; if (d < s.r + 0.8) { x += dx / d * 3; z += dz / d * 3; } }
    for (const w of this.waves) { const d = Math.hypot(p.x - w.x, p.z - w.z) - w.r; if (w.t > 0 && d > 0 && d < 1.6) actP = true; }
    const m = Math.hypot(x, z) || 1;
    return { mx: -x / m, mz: z / m, yaw: 0, actP };
  }
}

// ------------------------------------------------------------------ fold
// A grid of paths. Turning tiles joins one end to the other.
// Sides: 0 north, 1 east, 2 south, 3 west.
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
export const opens = t => t.sides.map(s => (s + t.rot) % 4);

export function makeFold(r, n) {
  // a random walk from the left edge to the right edge
  for (let tries = 0; ; tries++) {
    const y0 = r.int(0, n - 1), path = [[0, y0]], seen = new Set([y0 * n]);
    let ok = false;
    while (path.length < n * n) {
      const [x, y] = path[path.length - 1];
      if (x === n - 1 && (path.length >= n + 2 || tries > 50)) { ok = true; break; }
      const opts = [0, 1, 1, 2, 3].filter(s => { const a = x + DX[s], b = y + DY[s]; return a >= 0 && b >= 0 && a < n && b < n && !seen.has(b * n + a); });
      if (!opts.length) break;
      const s = r.pick(opts); path.push([x + DX[s], y + DY[s]]); seen.add((y + DY[s]) * n + x + DX[s]);
    }
    if (!ok) continue;
    const tiles = Array.from({ length: n * n }, (_, i) => ({ x: i % n, y: (i / n) | 0, sides: r() < 0.5 ? [0, 1] : [0, 2], rot: r.int(0, 3), sol: null }));
    const side = (a, b) => DX.findIndex((dx, s) => a[0] + dx === b[0] && a[1] + DY[s] === b[1]);
    path.forEach((c, i) => {
      const a = i ? side(c, path[i - 1]) : 3, b = i < path.length - 1 ? side(c, path[i + 1]) : 1, t = tiles[c[1] * n + c[0]];
      const straight = (a + 2) % 4 === b;
      t.sides = straight ? [0, 2] : [0, 1];
      t.sol = straight ? a % 2 : ((a + 1) % 4 === b ? a : b);
      t.rot = (t.sol + (straight ? r.pick([1, 3]) : r.int(1, 3))) % 4;
      t.order = i;
    });
    return { n, tiles, y0, y1: path[path.length - 1][1], path };
  }
}
export function trace(F) {
  const lit = new Set(); let x = 0, y = F.y0, from = 3;
  for (let i = 0; i <= F.n * F.n; i++) {
    if (x === F.n && y === F.y1) return { lit, done: true };
    if (x < 0 || y < 0 || x >= F.n || y >= F.n) break;
    const k = y * F.n + x, o = opens(F.tiles[k]);
    if (!o.includes(from) || lit.has(k)) break;
    lit.add(k); const out = o[0] === from ? o[1] : o[0];
    x += DX[out]; y += DY[out]; from = (out + 2) % 4;
  }
  return { lit, done: false };
}

class Fold extends Engine {
  constructor(g, def) { super(g, def); this.levels = this.cfg.levels || 3; this.theme = this.cfg.theme || 'circuit'; this.plan = def.cues.map(c => Math.min(c.at, 0.99)); this.lv = -1; this.moves = 0; this.undo = []; this.advance(); }
  advance() {
    this.lv++; if (this.lv >= this.levels) { this.win(); return; }
    const base = 3;
    this.F = makeFold(this.r, Math.min(5, base + this.lv - (this.D.pace < 1 && this.lv ? 1 : 0)));
    this.cur = this.F.y0 * this.F.n; this.undo = []; this.wait = 0; this.rep = 0; this.idle = 0; this.par = (this.par || 0) + this.F.tiles.reduce((s, t) => s + (t.sol === null ? 0 : (t.sol - t.rot + 4) % 4), 0);
    this.progress = this.lv / this.levels; this.check(); this.emit('level', { lv: this.lv });
  }
  check() { const r = trace(this.F); this.lit = r.lit; this.solved = r.done; }
  turn(k, d = 1) {
    if (this.solved || this.over || !this.F.tiles[k]) return;
    const t = this.F.tiles[k], before = this.lit.size; this.cur = k;
    t.rot = (t.rot + d + 4) % 4; t.spin = (t.spin || 0) + d; this.moves++; this.idle = 0; this.undo.push([k, d]);
    this.check(); this.emit('turn', { k, more: this.lit.size > before });
    if (this.solved) this.finish();
  }
  back() { if (this.solved || !this.undo.length) return; const [k, d] = this.undo.pop(), t = this.F.tiles[k]; t.rot = (t.rot - d + 4) % 4; t.spin -= d; this.check(); this.emit('turn', { k }); }
  finish() { this.good(T.scoreQuiz, this.theme === 'fjord' ? 'Carved' : 'Connected'); this.wait = T.foldDoneS; this.emit('folded', { lv: this.lv }); }
  // Set the next wrong tile on the way right.
  help() {
    if (this.solved) return;
    const ts = this.F.tiles.filter(t => t.sol !== null).sort((a, b) => a.order - b.order);
    const t = ts.find(t => (t.sides[1] === 2 ? (t.rot - t.sol) % 2 !== 0 : t.rot !== t.sol)); if (!t) return;
    const d = (t.sol - t.rot + 4) % 4; t.rot = t.sol; t.spin = (t.spin || 0) + d; this.cur = t.y * this.F.n + t.x; this.check(); this.emit('turn', { k: this.cur, more: true });
    if (this.solved) this.finish();
  }
  step(dt, inp) {
    this.t += dt;
    if (this.solved) { this.wait -= dt; if (this.wait <= 0) this.advance(); return; }
    this.idle += dt;
    const n = this.F.n, mx = Math.abs(inp.mx || 0) > 0.5 ? Math.sign(inp.mx) : 0, my = Math.abs(inp.mz || 0) > 0.5 ? -Math.sign(inp.mz) : 0;
    if (mx || my) {
      this.rep -= dt;
      if (this.rep <= 0) { const x = clamp(this.cur % n + mx, 0, n - 1), y = clamp(((this.cur / n) | 0) + my, 0, n - 1); this.cur = y * n + x; this.rep = this.held ? 0.12 : 0.25; this.held = true; this.emit('cursor'); }
    } else { this.rep = 0; this.held = false; }
    if (inp.tile !== undefined && inp.tile >= 0) this.turn(inp.tile, inp.back ? -1 : 1);
    else if (inp.actP) this.turn(this.cur, inp.back ? -1 : 1);
    if (inp.altP) this.back();
    if (inp.helpP || (this.idle > T.hintAfterS && this.D.pace < 1)) { this.idle = 0; this.misses++; this.help(); }
  }
  aid(k) { this.credit = (this.credit || 0) + k; if (this.credit > 0.2) { this.credit = 0; this.help(); } }
  bot() { this.bt = (this.bt || 0) + 1 / 60; if (this.bt > 0.35) { this.bt = 0; this.help(); } return {}; }
}

const shuffle = (r, a) => { for (let i = a.length - 1; i > 0; i--) { const j = r.int(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ------------------------------------------------------------------ mix
// Build something in order. The recipe is shown, then covered; a slip uncovers it again.
class Mix extends Engine {
  constructor(g, def) {
    super(g, def);
    this.rounds = this.cfg.rounds; this.levels = this.rounds.length; this.theme = this.cfg.theme || 'cocktail';
    this.total = this.rounds.reduce((s, r) => s + r.need.length, 0); this.done = 0; this.lv = -1; this.advance();
  }
  advance() {
    this.lv++; if (this.lv >= this.levels) { this.win(); return; }
    const R = this.rounds[this.lv];
    this.R = R; this.n = 0; this.wait = 0; this.idle = 0; this.slips = 0;
    this.items = shuffle(this.r, [...R.need.map((t, i) => ({ t, i, used: false, bad: 0 })), ...(R.decoy || []).map(t => ({ t, i: -1, used: false, bad: 0 }))]);
    this.show = (T.mixShowS + T.mixShowPerItemS * R.need.length) * this.lenient; this.showMax = this.show; this.fresh = true;
    this.emit('level', { lv: this.lv });
  }
  get open() { return this.show > 0 || this.D.pace < 1 || this.slips >= 2 || !FEEL.memory; }
  choose(k) {
    const it = this.items[k]; if (!it || it.used || this.wait > 0 || this.over) return;
    this.idle = 0;
    if (it.i === this.n) {
      it.used = true; this.n++; this.done++; this.fresh = false; this.show = Math.min(this.show, 0.6);
      this.good(T.scorePick, '', !this.slips); this.emit('mix', { k, n: this.n, streak: this.n });
      this.progress = Math.min(0.999, this.done / this.total);
      if (this.n >= this.R.need.length) { this.good(T.scoreQuiz, this.R.name); this.wait = T.foldDoneS; this.emit('folded', { lv: this.lv }); }
    } else {
      it.bad = 0.5; this.slips++; this.bad(); this.show = T.mixPeekS; this.emit('wrong', { i: k });
    }
  }
  step(dt, inp) {
    this.t += dt;
    for (const it of this.items) if (it.bad > 0) it.bad -= dt;
    if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) this.advance(); return; }
    this.show = Math.max(0, this.show - dt); this.idle += dt;
    if (inp.helpP || this.idle > T.hintAfterS * 0.6) { this.idle = 0; this.show = T.mixPeekS; }
    if (inp.pick !== undefined && inp.pick >= 0) this.choose(inp.pick);
  }
  aid() { this.show = Math.max(this.show, 1); }
  bot() { this.bt = (this.bt || 0) + 1 / 60; if (this.bt > 0.7 && this.wait <= 0) { this.bt = 0; return { pick: this.items.findIndex(i => i.i === this.n) }; } return {}; }
}

// ------------------------------------------------------------------ align
// Turn each ring until its marks meet the fixed ones. Later levels couple the rings.
class Align extends Engine {
  constructor(g, def) {
    super(g, def);
    this.levels = this.cfg.levels || 1; this.theme = this.cfg.theme || 'signal'; this.lv = -1; this.advance();
  }
  advance() {
    this.lv++; if (this.lv >= this.levels) { this.win(); return; }
    const n = Math.min(4, (this.cfg.layers || 3) + (this.lv && this.D.pace >= 1 ? 1 : 0));
    this.rings = Array.from({ length: n }, (_, i) => ({ i, a: (this.r() < 0.5 ? -1 : 1) * this.r.range(1.1, 2.8), lock: false, seed: this.r.int(1, 9999), v: 0 }));
    this.cur = 0; this.wait = 0; this.idle = 0; this.solved = false; this.couple = this.lv > 0 ? T.alignCouple : 0;
    this.emit('level', { lv: this.lv });
  }
  get tol() { return T.alignTolRad * this.lenient * (this.g.courage > 0 ? 1.4 : 1); }
  get ring() { return this.rings[this.cur]; }
  // How close the whole figure is, 0..1.
  get fit() { return this.rings.reduce((s, r) => s + (r.lock ? 1 : 1 - Math.abs(r.a) / Math.PI), 0) / this.rings.length; }
  spin(d) {
    const r = this.ring; if (!r || r.lock || this.solved || !d) return;
    r.a = wrap(r.a + d); this.idle = 0;
    if (this.couple) { const o = this.rings.find(q => !q.lock && q !== r); if (o) o.a = wrap(o.a - d * this.couple); }
    this.tickA = (this.tickA || 0) + Math.abs(d); if (this.tickA > 0.25) { this.tickA = 0; this.emit('turn', { k: r.i }); }
  }
  lock() {
    const r = this.ring; r.lock = true; r.a = 0; r.v = 0;
    this.good(T.scorePick, '', true); this.emit('mix', { k: r.i, n: this.rings.filter(q => q.lock).length, streak: 1 });
    const left = this.rings.findIndex(q => !q.lock);
    this.progress = Math.min(0.999, (this.lv + this.rings.filter(q => q.lock).length / this.rings.length) / this.levels);
    if (left < 0) { this.solved = true; this.good(T.scoreQuiz, 'Aligned'); this.wait = T.foldDoneS; this.emit('folded', { lv: this.lv }); }
    else this.cur = left;
  }
  step(dt, inp) {
    this.t += dt;
    if (this.solved) { this.wait -= dt; if (this.wait <= 0) this.advance(); return; }
    this.idle += dt;
    const r = this.ring;
    if (inp.tile !== undefined && inp.tile >= 0 && this.rings[inp.tile] && !this.rings[inp.tile].lock) { this.cur = inp.tile; return; }
    const my = Math.abs(inp.mz || 0) > 0.6 ? -Math.sign(inp.mz) : 0;
    if (my && !this.heldY) { const n = this.rings.length; for (let i = 1; i <= n; i++) { const j = (this.cur + my * i + n * 2) % n; if (!this.rings[j].lock) { this.cur = j; break; } } this.emit('cursor'); }
    this.heldY = !!my;
    if (inp.spin) this.spin(inp.spin);
    const mx = Math.abs(inp.mx || 0) > 0.15 ? inp.mx : 0;
    // fine control close to the mark
    const fine = Math.abs(r.a) < 0.5 ? 0.55 : 1;
    r.v = damp(r.v, mx * T.alignRadPerS * fine, 14, dt);
    if (Math.abs(r.v) > 0.01) this.spin(r.v * dt);
    if (inp.helpP || (this.idle > T.hintAfterS && this.D.pace < 1)) { this.idle = 0; this.misses++; this.auto = true; }
    if (this.auto) { this.spin(-Math.sign(r.a) * Math.min(Math.abs(r.a), 3 * dt)); }
    const still = !mx && !inp.spin && !inp.drag;
    if (Math.abs(r.a) < this.tol && (still || this.auto || inp.actP)) { this.auto = false; this.lock(); }
    else if (inp.actP) { this.bad(); this.emit('deny'); }
  }
  aid(k) { const r = this.ring; if (r && !r.lock) r.a *= 1 - Math.min(0.5, k); }
  bot() { const r = this.ring; return r && !r.lock ? { spin: -Math.sign(r.a) * Math.min(Math.abs(r.a), 2.4 / 60) } : {}; }
}

export const ENGINES = { hold: Hold, rhythm: Rhythm, quiz: Quiz, fly: Fly, arena: Arena, fold: Fold, mix: Mix, align: Align };
export const makeEngine = (g, def) => new ENGINES[def.engine](g, def);
