// The six kinds of play inside the story. Pure simulation, driven at a fixed step.
import { T, FEEL } from './tuning.js';
import { clamp, damp, rng, hashStr, smooth, noise } from './util.js';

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
  lose(why) { if (this.over || this.g.god) return; this.over = 'lost'; this.why = why; }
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
        if (this.grip <= 0) { this.grip = 0; this.lose({ pull: 'Your grip slipped', resist: 'It was too strong', charge: 'The light faded', steady: 'You lost your focus' }[this.mode]); }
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
        // tapping on the enemy's beat is giving in
        if (this.off && Math.abs(d + this.beat / 2) < this.win_) { this.bad(); this.emit('miss', { why: 'That was its beat' }); }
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
      if (this.got / this.notes.length >= need || this.g.god || this.cfg.thaw) this.win(); else this.lose(this.off ? 'The rhythm took hold' : 'You lost the rhythm');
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
    if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) { if (this.after) { const f = this.after; this.after = null; f(); } } return; }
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
      this.g.stats.quiz++; this.good(q.clean ? T.scoreQuiz : T.scoreQuiz / 2, q.clean ? 'Right' : '', q.clean);
      this.emit('right', { i }); this.wait = T.quizRightS; this.after = () => this.advance();
    } else this.wrong(i);
  }
  wrong(i) {
    const q = this.q; q.clean = false; this.bad();
    if (i < 0) i = q.order.find(o => o !== 0 && !q.out.has(o)) ?? 1;
    q.out.add(i); this.emit('wrong', { i });
    if (!this.soft) {
      this.lives--; if (this.g.god) this.lives = Math.max(1, this.lives);
      if (this.lives <= 0) { this.lose(this.cfg.theme === 'it' ? 'IT clouded your mind' : 'The numbers slipped away'); return; }
      q.left = Math.max(q.left, this.limit * 0.6);
    }
    this.wait = T.quizWrongS * 0.5;
  }
  aid() { if (this.q && this.limit) this.q.left = Math.min(this.q.total, this.q.left + 1); }
  bot() { return this.t - (this.bt ??= this.t) > 1.2 && this.q && this.wait <= 0 ? (this.bt = this.t, { pick: 0 }) : {}; }
}

// ------------------------------------------------------------------ flight
// The centre line of a course, d metres along.
export function course(name, d, len) {
  const u = clamp(d / len, 0, 1);
  if (name === 'cosmos') return { x: Math.sin(d * 0.004) * 30, y: Math.sin(d * 0.006 + 1) * 12, z: -d };
  const climb = smooth((u - 0.58) / 0.42);
  return { x: Math.sin(d * 0.0035) * 22, y: 42 + Math.sin(d * 0.006) * 8 * (1 - climb) + climb * 420, z: -d };
}

class Fly extends Engine {
  constructor(g, def) {
    super(g, def);
    const c = this.cfg, n = c.gates || 12;
    this.name = c.course || 'uriel'; this.speed = this.cruise = c.speed || 40;
    let dur = Math.max(n * T.flyPerGateS, g.cueTime(def) + 4);
    // Lines meant for before the climb should be over when the air thins.
    if (c.breath !== undefined && g.quick === 1) {
      const span = f => def.cues.filter(f).reduce((s, q) => s + g.lineTime(q) + T.cueGapS, 0);
      dur = Math.max(dur, span(q => q.at < c.breath) / c.breath + 1, span(q => q.at >= c.breath) / (1 - c.breath));
    }
    this.len = Math.min(g.L.flight?.len || 2000, dur * this.cruise);
    if (dur * this.cruise > this.len) this.speed = this.cruise = this.len / dur;
    this.d = 0; this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.kick = 0; this.air = 1; this.got = 0; this.breathing = false; this.thin = false;
    this.gates = Array.from({ length: n }, (_, i) => {
      const d = this.len * (0.06 + 0.9 * i / Math.max(1, n - 1)), a = i * 1.3 + this.r() * 0.5, k = i === 0 ? 0 : 0.5 + this.r() * 0.4;
      return { i, d, ox: Math.cos(a) * T.flySpanX * k, oy: Math.sin(a * 1.3) * T.flySpanY * k * 0.8, r: T.gateRadiusM * (this.name === 'cosmos' ? 1.2 : 1), st: 0 };
    });
    for (const q of this.gates) Object.assign(q, this.at(q.d, q.ox, q.oy));
    this.plan = g.planCues(def, this.len / this.cruise);
    this.place();
  }
  at(d, ox, oy) { const c = course(this.name, d, this.len); return { x: c.x + ox, y: c.y + oy, z: c.z }; }
  get next() { return this.gates.find(q => !q.st); }
  place() { const p = this.g.p, q = this.at(this.d, this.x, this.y); p.x = q.x; p.y = q.y; p.z = q.z; p.yaw = Math.PI; }
  step(dt, inp) {
    this.t += dt;
    const u = this.d / this.len, thin = this.cfg.breath !== undefined && u > this.cfg.breath;
    if (thin !== this.thin) { this.thin = thin; this.emit('thin'); }
    this.breathing = thin && !!inp.act;
    if (thin) {
      this.air = clamp(this.air + (this.breathing ? T.breathFillPerS : -T.breathDrainPerS * this.drain) * dt, 0, 1);
      if (this.air <= 0) { if (this.g.god) this.air = 0.5; else { this.lose('The air grew too thin'); return; } }
    }
    const sp = T.flySteerMps * (this.name === 'cosmos' ? 1.3 : 1) * (this.air < 0.3 ? 0.75 : 1);
    let tx = (inp.mx || 0) * sp, ty = (inp.mz || 0) * sp * 0.8;
    const n = this.next;
    if (FEEL.assist && n && n.d - this.d < 80 && (inp.assist || this.g.courage > 0)) { const k = T.flyAssist * (this.g.courage > 0 ? 2 : 1); tx += (n.ox - this.x) * k; ty += (n.oy - this.y) * k; }
    this.vx = damp(this.vx, tx, T.flyAccelPerS, dt); this.vy = damp(this.vy, ty, T.flyAccelPerS, dt);
    this.x = clamp(this.x + this.vx * dt, -T.flySpanX * 1.2, T.flySpanX * 1.2); this.y = clamp(this.y + this.vy * dt, -T.flySpanY * 1.2, T.flySpanY * 1.2);
    this.kick = Math.max(0, this.kick - dt);
    const boost = (!thin && inp.act) || this.kick > 0;
    this.boosting = boost;
    this.speed = damp(this.speed, this.cruise * (boost ? T.flyBoostK : 1), 3, dt);
    this.d = Math.min(this.len, this.d + this.speed * dt);
    this.place();
    for (const q of this.gates) if (!q.st && q.d <= this.d) {
      const off = Math.hypot(q.ox - this.x, q.oy - this.y);
      if (off < q.r * T.gateK * Math.sqrt(this.lenient)) { q.st = 1; this.got++; this.g.stats.gates++; this.kick = T.flyBoostS; const perfect = off < q.r * 0.4; this.good(T.scoreGate + (perfect ? T.scorePerfect : 0), '', perfect); this.emit('gate', { q, streak: this.streak, perfect }); }
      else { q.st = -1; this.bad(); this.emit('missgate', { q }); }
    }
    this.progress = Math.min(0.999, this.d / this.len);
    if (this.d >= this.len) this.win();
  }
  aid() { this.air = Math.min(1, this.air + 0.1); this.kick = Math.max(this.kick, 0.3); }
  bot() {
    const n = this.next; if (!n) return { act: this.thin && this.air < 0.8 };
    return { mx: clamp((n.ox - this.x) * 0.15, -1, 1), mz: clamp((n.oy - this.y) * 0.2, -1, 1), act: this.thin && (this.air < 0.6 || (this.breathing && this.air < 0.95)) };
  }
}

// ------------------------------------------------------------------ arena
// Gather what matters while dodging what threatens it.
class Arena extends Engine {
  constructor(g, def) {
    super(g, def);
    const c = this.cfg, L = g.L, p = g.p;
    this.theme = c.theme || 'light'; this.count = c.count || 6; this.R = c.radius || 10;
    this.C = c.at ? { x: c.at[0], z: c.at[1] } : { ...(L.arena || { x: p.x, z: p.z }) }; this.home = { x: p.x, z: p.z, yaw: p.yaw };
    this.words = def.words || [];
    this.lives = this.maxLives = Math.max(2, T.arenaLives + this.D.lives + g.fails);
    this.got = 0; this.picks = []; this.haz = []; this.waves = []; this.strikes = []; this.mercy = 0; this.dash = 0; this.dashCd = 0; this.spawnT = T.firstGraceS; this.id = 0; this.kx = this.kz = 0;
    this.gap = clamp(g.cueTime(def) * 1.1 / this.count, g.quick > 1 ? 0.3 : 2.6, 5);
    g.placeAt(p, this.C.x, this.C.z + this.R * 0.5, Math.PI);
    // onlookers step back to the edge
    this.aside = [];
    for (const a of g.actors) {
      if (a === p || a.hidden || a.fixed || a.pose !== 'idle' || a.model === 'brain') continue;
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
    if (this.theme === 'resist') this.nh = nh;
    else if (this.theme === 'crowd') for (let i = 0; i < nh; i++) { // citizens march in straight files across the square
      const dir = i % 2 ? 1 : -1, lane = (i + 0.5) / nh * 1.3 - 0.75;
      this.haz.push({ id: ++this.id, x: this.C.x + this.r.range(-0.9, 0.9) * this.R, z: this.C.z + lane * this.R, a: dir * Math.PI / 2, r: 0.9, kind: 0, march: dir, t: 0 });
    }
    else for (let i = 0; i < nh; i++) { const q = this.spot(6); this.haz.push({ id: ++this.id, ...q, a: this.r() * 6.28, r: T.hazardRadiusM, kind: i % 2, t: 0 }); }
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
    this.picks.push({ id: ++this.id, ...this.spot(), word: this.words[i % (this.words.length || 1)] || '', t: 0 });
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
        if (live && d < h.r * T.hurtK + 0.2) this.hurt(dx, dz, 'The crowd swept you apart');
        continue;
      }
      // drifters wander; seekers lean toward the player
      if (h.kind && live) { const want = Math.atan2(dx, dz); h.a += clamp(Math.atan2(Math.sin(want - h.a), Math.cos(want - h.a)), -1.2 * dt, 1.2 * dt); }
      else h.a += Math.sin(h.t * 0.7 + h.id) * 0.8 * dt;
      const v = sp * (h.kind ? 0.85 : 1);
      h.x += Math.sin(h.a) * v * dt; h.z += Math.cos(h.a) * v * dt;
      if (!this.free(h.x, h.z, 0.3)) { h.a = Math.atan2(this.C.x - h.x, this.C.z - h.z) + this.r.range(-0.6, 0.6); h.x += Math.sin(h.a) * 0.1; h.z += Math.cos(h.a) * 0.1; }
      if (live && d < h.r * T.hurtK + 0.2) this.hurt(dx, dz, this.theme === 'light' ? 'The shadow closed over you' : 'Appearances led you astray');
    }
    if (this.theme === 'resist') {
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
      for (const w of this.waves) { w.t += dt; if (w.t < 0) continue; w.r += T.waveMps * this.pace * dt; const d = Math.hypot(p.x - w.x, p.z - w.z); if (Math.abs(d - w.r) < T.waveWidthM * T.hurtK) this.hurt(p.x - w.x, p.z - w.z, 'IT overwhelmed you'); }
      this.waves = this.waves.filter(w => w.r < 30);
      for (const s of this.strikes) {
        s.t += dt;
        if (s.t >= s.warn && !s.hit) { s.hit = true; this.emit('strike', { s }); if (Math.hypot(p.x - s.x, p.z - s.z) < s.r * T.hurtK + 0.2) this.hurt(p.x - s.x, p.z - s.z, 'IT overwhelmed you'); }
      }
      this.strikes = this.strikes.filter(s => !s.hit);
    }
  }
  end() { const g = this.g; g.placeAt(g.p, this.home.x, this.home.z, this.home.yaw); for (const o of this.aside) g.placeAt(o.a, o.x, o.z, o.yaw); }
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
// A grid of folded paths. Turning tiles joins one mark to the other.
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
  constructor(g, def) { super(g, def); this.levels = this.cfg.levels || 3; this.theme = this.cfg.theme || 'cloth'; this.plan = def.cues.map(c => Math.min(c.at, 0.99)); this.lv = -1; this.moves = 0; this.undo = []; this.advance(); }
  advance() {
    this.lv++; if (this.lv >= this.levels) { this.win(); return; }
    const base = this.theme === 'atoms' ? 4 : 3;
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
  finish() { this.good(T.scoreQuiz, 'Folded'); this.wait = T.foldDoneS; this.emit('folded', { lv: this.lv }); }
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

export const ENGINES = { hold: Hold, rhythm: Rhythm, quiz: Quiz, fly: Fly, arena: Arena, fold: Fold };
export const makeEngine = (g, def) => new ENGINES[def.engine](g, def);
