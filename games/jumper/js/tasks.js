// Every kind of thing the story asks the player to do.
import { T, FEEL } from './tuning.js';
import { clamp, approach } from './util.js';
import { floorY } from './level.js';
import { itemOf } from './cast.js';

const list = s => String(s ?? '').split(',').filter(Boolean);
const hyp = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

class Task {
  constructor(g, def) {
    this.g = g; this.def = def; this.k = def.k; this.goal = def.goal; this.t = 0; this.n = 0; this.of = 1; this.lost = ''; this.over = false;
    this.snap = { x: g.p.x, y: g.p.y, face: g.p.face, carry: g.p.carry, actors: g.actors.map(a => ({ ...a })) };
    this.idle = 0; this.meter = null; this.prompt = ''; this.timer = null;
  }
  get p() { return this.g.p; }
  get L() { return this.g.L; }
  get progress() { return this.over ? 1 : clamp(this.n / this.of, 0, 1); }
  get hint() { return ''; }
  setup() {}
  goals() { return []; }
  // What each button does right now, for prompts and touch pads.
  verbs() { return { jump: this.noJump ? '' : 'Jump', act: this.prompt || '', recall: '' }; }
  // Keep to foot where Davy has not learned to hop, or where the moment calls for walking.
  afoot(always, why) {
    const q = this.q || this.to;
    const can = !q || this.L.route(this.p, q, { noJump: true });
    if ((always || !this.g.canHop) && can) { this.noJump = true; this.why = why || (this.g.canHop ? 'Go on foot' : 'You have not learned that yet'); }
  }
  step(dt, inp) { this.t += dt; this.idle += dt; this.tick(dt, inp); }
  tick() {}
  at(name) { return this.L.place(name, this.p); }
  // A place to stand beside someone.
  by(q, gap = 1.1) {
    const [l, r] = this.L.span(q.x, q.y), s = this.p.x < q.x ? -1 : 1;
    let x = clamp(q.x + s * gap, l, r); if (Math.abs(x - q.x) < 0.5) x = clamp(q.x - s * gap, l, r);
    const f = this.L.floorAt(x, q.y, 1, 1); return { x, y: f ? floorY(f, x) : q.y };
  }
  count(n = 1, label) { this.n += n; this.idle = 0; this.g.add(25, label); this.g.emit('tick', { n: this.n, of: this.of }); if (this.n >= this.of) this.finish(); }
  perfect(label = 'Perfect') { this.g.stats.perfect++; this.g.add(50, label); this.g.emit('perfect', { label }); }
  finish(quiet, forced) {
    if (this.over) return; this.over = true;
    if (quiet || forced) this.settle?.();
    this.g.finishTask(this, quiet);
  }
  jumped() { this.idle = 0; }
  // Holding a button fills a meter.
  charge(on, dt, s) {
    const p = this.p; p.charge = clamp((p.charge || 0) + (on ? dt / s : -dt * T.recallDecay), 0, 1);
    if (p.charge >= 1) { p.charge = 0; return true; }
    return false;
  }
  gesture(act = 'use') { this.p.act = act; this.p.actT = 0; }
  // ------------------------------------------------------------ helpers for threats
  foe(who, x, y, o = {}) {
    let a = this.g.actor(who);
    if (!a || a === this.p) { a = this.g.cast(who, { x, y }); a.temp = true; }
    this.g.stand(a); a.follow = false;
    Object.assign(a, { foe: true, alert: 0, state: 'watch', st: this.g.r.range(0.5, T.lookS), home: { x: a.x, y: a.y }, span: this.L.span(a.x, a.y) }, o);
    return a;
  }
  sees(a, range = T.sightM) {
    const p = this.p, dx = p.x - a.x, dy = Math.abs(p.y - a.y);
    if (Math.abs(dx) < 0.7 && dy < 1) return true;
    return Math.sign(dx) === a.face && Math.abs(dx) < range * (this.g.aid > 0 ? 0.6 : 1) && dy < T.sightConeM + Math.abs(dx) * 0.15 && this.L.sees(a.x, a.y + 1.5, p.x, p.y + 1.2);
  }
  patrol(a, dt, reach = 4) {
    a.st -= dt;
    const lo = Math.max(a.span[0], a.home.x - reach), hi = Math.min(a.span[1], a.home.x + reach);
    if (a.state === 'watch') { this.g.move(a, 0, T.patrolMps, dt); if (a.st <= 0) { a.state = 'walk'; a.face = -a.face; a.st = 8; } }
    else if (a.state === 'walk') {
      this.g.move(a, a.face, T.patrolMps, dt);
      if ((a.face > 0 && a.x >= hi) || (a.face < 0 && a.x <= lo) || a.st <= 0 || (a.speed < 0.05 && a.st < 7.5)) { a.state = 'watch'; a.st = T.lookS / this.g.k; }
    }
  }
  notice(a, dt, range) {
    const seen = this.t > (FEEL.mercy ? this.grace ?? T.mercyS : 0) && this.sees(a, range);
    a.alert = clamp(a.alert + (seen ? dt / T.noticeS * this.g.k : -dt / T.forgetS), 0, 1);
    if (seen && !a.saw) this.g.emit('notice', { a });
    a.saw = seen;
    return a.alert >= 1;
  }
  behind(a, gap = T.behindM) {
    const [l, r] = a.span || this.L.span(a.x, a.y);
    let x = a.x - a.face * gap; if (x < l - 0.01 || x > r + 0.01) x = clamp(x, l, r);
    const f = this.L.floorAt(x, a.y, 1, 1); return { x, y: f ? floorY(f, x) : a.y };
  }
  isBehind(a) { return (this.p.x - a.x) * a.face < 0.15; }
  // ------------------------------------------------------------ autopilot
  bot(b, dt) { const q = this.goals()[0]; return q ? b.reach(q, dt) : {}; }
}

// ---------------------------------------------------------------- getting somewhere
class Go extends Task {
  setup() { this.q = this.at(this.def.at); this.d0 = Math.max(1, hyp(this.q, this.p)); this.who = this.g.actors.find(a => !a.hidden && !a.follow && hyp(a, this.q) < 0.8); if (this.who) this.q = this.by(this.q, 1.3);
    if (this.k !== 'go') return;
    // a climb too long to walk is taken through the stair door
    const sw = this.L.stairwell;
    if (sw && !this.g.canHop && !this.L.route(this.p, this.q, { noJump: true })) { this.up = this.q; this.q = this.at(sw.at); this.d0 = Math.max(1, hyp(this.q, this.p)); }
    const company = this.g.actors.some(a => a.follow && !a.hidden);
    this.afoot(company || /walk|slowly/i.test(this.goal), company ? 'Walk together' : 'Go on foot');
    if (company) this.pace = T.strollMps;
  }
  get progress() { return this.over ? 1 : clamp(1 - hyp(this.q, this.p) / this.d0, 0, 0.99); }
  get hint() { return 'move'; }
  goals() { return [{ x: this.q.x, y: this.q.y, kind: 'go' }]; }
  tick() { if (this.g.near(this.q, T.goalReachM) && this.p.ground) { if (this.up) { this.g.put(this.p, this.up.x, this.up.y); this.g.emit('cut'); } if (this.who) this.p.face = Math.sign(this.who.x - this.p.x) || 1; this.finish(); } }
  settle() { const q = this.up || this.q; this.g.put(this.p, q.x, q.y); }
}

class Use extends Task {
  setup() {
    this.q = this.at(this.def.at); this.who = this.g.actors.find(a => !a.hidden && !a.follow && hyp(a, this.q) < 0.8);
    this.spot = this.who ? this.by(this.q, 1.3) : this.q; this.verb = this.who ? 'Talk' : /phone|call/i.test(this.def.at + this.goal) ? 'Call' : /look|check|study|read|watch|peek/i.test(this.goal) ? 'Look' : 'Use';
    this.afoot();
  }
  get hint() { return 'use'; }
  goals() { return [{ x: this.q.x, y: this.q.y, land: this.spot, kind: 'use' }]; }
  tick(dt, inp) {
    if (this.using !== undefined) { this.using -= dt; if (this.using <= 0) { if (this.def.at === 'fire') { this.g.fire = true; this.g.emit('fire'); } this.finish(); } return; }
    const near = this.g.near(this.q, T.reachM + (this.who ? 0.6 : 0));
    this.prompt = near ? this.verb : '';
    if (near && inp.act) {
      if (Math.abs(this.q.x - this.p.x) > 0.3) this.p.face = Math.sign(this.q.x - this.p.x);
      this.using = T.useS; this.busy = true; this.prompt = ''; this.gesture(this.who ? '' : this.verb === 'Call' ? 'phone' : 'use'); this.g.emit('use', { x: this.q.x, y: this.q.y });
    }
  }
  press(b) { if (b.aim && this.prompt && hyp(b.aim, { x: this.q.x, y: this.q.y + 1 }) < 1.6) { this.tapped = true; return true; } return false; }
  step(dt, inp) { super.step(dt, this.tapped ? { ...inp, act: true } : inp); this.tapped = false; }
  settle() { this.g.put(this.p, this.spot.x, this.spot.y); if (this.def.at === 'fire') this.g.fire = true; }
  bot(b, dt) { return this.prompt ? { act: true } : b.reach(this.spot, dt); }
}

class Jump extends Task {
  setup() {
    this.q = this.at(this.def.at); this.range = this.def.far ? T.farRangeM : Math.max(T.jumpRangeM, Math.min(40, hyp(this.q, this.p) + 1)); this.only = !this.g.canHop;
    if (/and back/.test(this.goal)) { this.of = 2; this.home = { x: this.p.x, y: this.p.y }; }
    if (this.def.timed) this.limit = T.timedS / this.g.k;
    this.rooted = this.L.id === 'heli';
    if (this.rooted) { this.p.pose = 'sit'; this.p.lift = 0.44; }
  }
  get hint() { return 'jump'; }
  goals() { return [{ x: this.q.x, y: this.q.y, kind: 'jump', known: true, z: this.q.z }]; }
  aim(x, y) { if (hyp({ x, y }, { x: this.q.x, y: this.q.y + 0.8 }) < (this.def.far ? 5 : T.magnetM)) return { x: this.q.x, y: this.q.y, why: this.g.refuse(this.q.x, this.q.y, { known: true, force: true }) }; return null; }
  smart() { return this.g.refuse(this.q.x, this.q.y, { known: true, force: true }) ? null : { x: this.q.x, y: this.q.y, why: '' }; }
  jumped() { if (hyp(this.q, this.p) < 2.5) { if (this.home) this.q = this.home; this.count(); } }
  tick() {
    if (this.limit) { this.timer = Math.max(0, this.limit - this.t); if (this.timer <= 0) { if (this.g.safe) this.t = 0; else this.g.lose('The moment passed'); } }
  }
  settle() { this.g.put(this.p, this.q.x, this.q.y); }
  bot(b, dt) { return this.t < b.pause ? {} : this.smart() ? { jump: true } : b.reach(this.q, dt); }
}

// ---------------------------------------------------------------- remembering a place
class Recall extends Task {
  setup() { this.d = this.g.dest(this.def.to, this.def); this.noJump = true; this.still = true; this.label = this.d.local ? 'that spot' : this.d.name; }
  get hint() { return 'recall'; }
  verbs() { return { jump: '', act: '', recall: 'Recall' }; }
  goals() { return this.d.local ? [{ x: this.d.x, y: this.d.y, kind: 'recall', noLand: true }] : []; }
  tick(dt, inp) {
    if (this.gone) return;
    const on = inp.recall || inp.actHeld || inp.jumpHeld;
    if (on && !this.p.charge) this.g.emit('focus');
    if (!this.charge(on, dt, T.recallS)) return;
    const g = this.g;
    if (this.def.fail) { g.emit('fizzle'); this.gone = true; this.finish(); return; }
    if (this.def.tether) { const from = g.blink(this.p, this.d.x, this.d.y, { kind: 'recall' }); this.back = from; this.gone = true; this.yank = 0.25; return; }
    this.gone = true;
    if (this.d.local) { g.blink(this.p, this.d.x, this.d.y, { kind: this.def.eyes ? 'eyes' : 'recall' }); this.finish(); }
    else g.travel(this.d, { after: () => this.finish() });
  }
  step(dt, inp) { if (this.yank !== undefined) { if ((this.yank -= dt) <= 0) { this.g.blink(this.p, this.back.x, this.back.y, { kind: 'yank' }); this.finish(); } return; } super.step(dt, inp); }
  settle() { if (this.d.local && !this.def.tether) this.g.put(this.p, this.d.x, this.d.y); }
  bot() { return { recall: true }; }
}

const GENTLE = new Set(['teach', 'millie', 'bob', 'cop']);
class Escape extends Task {
  setup() {
    const g = this.g, who = this.def.from; this.d = g.dest(this.def.to, this.def); this.noJump = true;
    this.gentle = GENTLE.has(who) || g.ch === 1; // the first escapes cannot be failed
    this.kind = who === 'truck' ? 'truck' : who === 'alarm' ? 'alarm' : 'person';
    if (this.kind === 'person') {
      const [l, r] = this.L.span(this.p.x, this.p.y), side = r - this.p.x > this.p.x - l ? 1 : -1;
      const x = clamp(this.p.x + side * 6, l, r), f = this.L.floorAt(x, this.p.y, 2, 2);
      this.a = this.foe(who, x, f ? floorY(f, x) : this.p.y);
      const gap = hyp(this.a, this.p);
      if ((gap < 4 || gap > 12) && !this.gentle) { const dir = gap > 12 ? Math.sign(this.a.x - this.p.x) || side : side; let nx = clamp(this.p.x + dir * 5, l, r); if (Math.abs(nx - this.p.x) < 3) nx = clamp(this.p.x - dir * 5, l, r); const nf = this.L.floorAt(nx, this.p.y, 2, 2); if (nf) g.put(this.a, nx, floorY(nf, nx)); }
      // however close they start, there is always time to react
      this.rush = Math.min(T.chaseMps * g.k, Math.max(0.5, Math.abs(this.a.x - this.p.x) - T.catchM) / (T.escapeMinS / Math.sqrt(g.k)));
      this.a.face = Math.sign(this.p.x - this.a.x) || 1; this.p.face = -this.a.face;
    } else if (this.kind === 'truck') { this.truck = { m: 'pickup', x: this.p.x - 30, y: 0, z: -3.2, lights: true }; g.props.push(this.truck); }
    this.limit = (this.kind === 'alarm' ? T.alarmS : T.escapeLimitS) / g.k;
  }
  get hint() { return 'escape'; }
  verbs() { return { jump: 'Escape', act: '', recall: 'Escape' }; }
  press() { this.go(); return true; }
  go() {
    if (this.gone) return; this.gone = true; const g = this.g;
    if (this.t < 1.5) this.perfect('Quick escape');
    g.emit('escape');
    if (this.d.local) { g.blink(this.p, this.d.x, this.d.y, { kind: 'escape' }); this.finish(); }
    else g.travel(this.d, { after: () => this.finish() });
  }
  tick(dt, inp) {
    if (this.gone) return;
    if (inp.recallP || inp.recall || inp.act) return this.go();
    this.timer = Math.max(0, this.limit - this.t);
    if (this.truck) { this.truck.x = approach(this.truck.x, this.p.x - 2, dt * (this.truck.x < this.p.x - 12 ? 12 : 4)); }
    if (this.a && !this.gentle && this.t > T.chaseDelayS / this.g.k && Math.abs(this.a.y - this.p.y) < 1.5) {
      this.g.walkTo(this.a, this.p.x, this.rush, dt);
      if (Math.abs(this.a.x - this.p.x) < T.catchM) { if (this.g.safe) return this.go(); this.a.act = 'grab'; return this.g.lose('Caught'); }
    }
    if (this.timer <= 0) { if (this.g.safe || this.gentle) this.go(); else this.g.lose(this.kind === 'alarm' ? 'The alarm brought help' : 'Too slow'); }
  }
  settle() { if (this.d.local) this.g.put(this.p, this.d.x, this.d.y); }
  bot(b) { return this.t > b.pause + 0.6 ? { jump: true } : {}; }
}

// ---------------------------------------------------------------- staying unseen
class Sneak extends Go {
  setup() {
    super.setup(); this.pace = T.sneakMps; this.strict = true; this.foes = [];
    const sleeper = this.g.actors.find(a => a.pose === 'lie' && !a.hidden);
    if (sleeper) { this.sleeper = sleeper; this.noise = 0; this.noJump = true; this.meter = { v: 0, label: 'Noise', bad: true }; return; }
    this.range = T.sneakRangeM; this.hide = 0; this.rest = 0; this.grace = T.graceS;
    // Watchers stand along the way, far enough off that Davy starts unseen.
    const r = this.way(this.p) || this.L.route(this.p, this.q, { blind: true, range: 30 }) || [this.q];
    const pts = [this.p, ...r]; let len = 0; for (let i = 1; i < pts.length; i++) len += hyp(pts[i - 1], pts[i]);
    this.sight = clamp(len * 0.4, 4.5, 6.5);
    const clear = Math.min(this.sight + 1, Math.max(4, len * 0.5)), n = len > 34 ? 2 : 1, cands = [];
    for (let u = 0.2; u <= 0.92; u += 0.03) {
      let want = len * u, q = null;
      for (let i = 1; i < pts.length && !q; i++) { const A = pts[i - 1], B = pts[i], d = hyp(A, B); if (want <= d) { const k = want / (d || 1); q = { x: A.x + (B.x - A.x) * k, y: A.y + (B.y - A.y) * k, dir: Math.sign(B.x - A.x) || 1 }; } want -= d; }
      if (!q) continue;
      const f = this.L.floorAt(q.x, q.y, 1.5, 1.5);
      if (!f || f.kind === 'stairs' || f.kind === 'perch' || f.x1 - f.x0 < 3) continue;
      q.y = floorY(f, q.x); q.u = u;
      if (Math.abs(q.y - this.p.y) < 2.5 && Math.abs(q.x - this.p.x) < clear) continue;
      cands.push(q);
    }
    const spots = [];
    for (let i = 0; i < n; i++) {
      const want = n === 1 ? 0.62 : 0.35 + i * 0.4, cost = c => Math.abs(c.u - want) + (hyp(c, this.q) < 3 ? 1 : 0) + Math.max(0, 7 - hyp(c, this.q)) * 0.05;
      const c = cands.filter(q => spots.every(s => hyp(s, q) > 13)).sort((a, b) => cost(a) - cost(b))[0];
      if (c) spots.push(c);
    }
    if (!spots.length) {
      // a short way: the watcher waits just past the goal
      const [l, rr] = this.L.span(this.q.x, this.q.y), dir = Math.sign(this.q.x - this.p.x) || 1;
      let x = clamp(this.q.x + dir * 3, l, rr); if (Math.abs(x - this.q.x) < 1.5) x = clamp(this.q.x - dir * 2.5, l, rr);
      const f = this.L.floorAt(x, this.q.y, 1, 1);
      if (f && (Math.abs(x - this.p.x) > 3 || Math.abs(this.q.y - this.p.y) > 2.5)) spots.push({ x, y: floorY(f, x), dir });
    }
    spots.forEach((q, i) => {
      const a = this.g.cast(this.L.watcher + (i ? '#' + i : ''), { x: q.x, y: q.y }); a.temp = true;
      this.foe(a.who, q.x, q.y);
      // each begins by watching the way Davy comes from
      a.dir = q.dir; a.passed = false; a.face = -q.dir; a.state = 'watch'; a.st = T.sweepS * (0.8 + i * 0.5);
      if (Math.abs(q.y - this.p.y) < 3.5) this.sight = Math.min(this.sight, Math.max(2.5, Math.abs(q.x - this.p.x) - 1.5));
      this.foes.push(a);
    });
    this.meter = { v: 0, label: 'Suspicion', bad: true };
  }
  get hint() { return this.sleeper ? 'quiet' : 'sneak'; }
  goals() { return [{ x: this.q.x, y: this.q.y, kind: 'go', known: false }]; }
  get guards() { return this.foes.filter(a => !a.passed); }
  way(from) {
    const w = this.L.route(from, this.q, { noJump: true });
    if (w) { let len = 0, a = from; for (const b of w) { len += hyp(a, b); a = b; } if (len < hyp(from, this.q) * 1.6 + 6) return w; }
    return this.L.route(from, this.q, { range: T.sneakRangeM });
  }
  danger(q, pad = 0) { return this.guards.some(a => Math.abs(a.y - q.y) < T.sightConeM && (q.x - a.x) * a.face > -0.7 - pad && Math.abs(q.x - a.x) < this.sight + pad); }
  // Is q on the far side of this watcher?
  beyond(a, q) { return hyp(q, this.q) < 1.5 || (q.x - a.home.x) * a.dir > 0.8 || (Math.abs(q.y - a.y) > 2.5 && (q.y - a.y) * (this.q.y - a.y) > 0 && Math.abs(q.x - this.q.x) < Math.abs(a.home.x - this.q.x)); }
  // Nobody slips past a watcher who is looking their way.
  barred(q) { return this.guards.some(a => a.face === -a.dir && Math.abs(this.p.x - a.x) < T.sneakRangeM + 8 && this.beyond(a, q)); }
  onJump(q) {
    if (this.sleeper || this.g.safe) return;
    if (this.barred(q)) { this.g.emit('deny', { why: 'Wait for them to look away', x: q.x, y: q.y }); return false; }
    if (this.guards.some(a => !this.beyond(a, q) && Math.abs(a.y - q.y) < T.sightConeM && (q.x - a.x) * a.face > 0 && Math.abs(q.x - a.x) < this.sight)) { this.g.emit('deny', { why: 'They would see you arrive', x: q.x, y: q.y }); return false; }
  }
  // A watcher left behind stays fooled.
  pass() { for (const a of this.guards) if (this.beyond(a, this.p)) { a.passed = true; a.alert = 0; a.saw = a.warn = false; a.foe = false; this.g.add(25, 'Unseen'); this.idle = 0; } }
  jumped() { this.idle = 0; if (!this.sleeper) this.pass(); }
  // One press takes Davy as far along the way as is safe right now.
  smart(mx, my) {
    if (this.sleeper || Math.abs(my) > 0.5) return null;
    const dir = Math.abs(mx) > 0.2 ? Math.sign(mx) : 0;
    if (dir && Math.sign(this.q.x - this.p.x) !== dir && Math.abs(this.q.x - this.p.x) > 1.5) return null;
    const r = this.way(this.p) || [];
    const s = this.safeHop(r);
    if (s) return { x: s.x, y: s.y, why: '' };
    return r.length && this.guards.length ? { x: this.p.x, y: this.p.y, why: 'Wait for them to look away' } : null;
  }
  // The furthest safe landing along a route.
  safeHop(r) {
    const g = this.g, G = this.guards;
    if (hyp(this.q, this.p) > T.minJumpM && !this.barred(this.q) && !g.refuse(this.q.x, this.q.y)) return this.q;
    const pts = [this.p, ...r], cands = []; let len = 0;
    for (let i = 1; i < pts.length; i++) {
      const A = pts[i - 1], B = pts[i], d = hyp(A, B), n = Math.max(1, Math.floor(d));
      for (let k = 1; k <= n; k++) {
        const x = A.x + (B.x - A.x) * k / n, y = A.y + (B.y - A.y) * k / n, tol = k < n && B.jump ? 1.5 : 0.6, f = this.L.floorAt(x, y, tol, tol);
        if (f && this.L.clear(x, floorY(f, x))) cands.push({ x, y: floorY(f, x), u: len + d * k / n });
      }
      len += d;
    }
    for (const a of G) for (const d of [2, 3.5]) {
      const x = a.home.x + a.dir * d, f = this.L.floorAt(x, a.y, 0.6, 0.6); if (!f || x < a.span[0] || x > a.span[1]) continue;
      let near = null; for (const c of cands) if (Math.abs(c.y - a.y) < 1 && (!near || Math.abs(c.x - x) < Math.abs(near.x - x))) near = c;
      if (near) cands.push({ x, y: floorY(f, x), u: near.u });
    }
    cands.sort((a, b) => a.u - b.u);
    let risky = null;
    for (let i = cands.length - 1; i >= 0; i--) {
      const c = cands[i];
      if (c.u <= 2.5 || hyp(c, this.p) <= 2.5 || this.barred(c) || g.refuse(c.x, c.y)) continue;
      const left = G.filter(a => !this.beyond(a, c) && Math.abs(a.y - c.y) < T.sightConeM + 1);
      if (left.some(a => (c.x - a.x) * a.face > -1 && Math.abs(c.x - a.x) < this.sight + 0.5)) continue;
      if (left.some(a => Math.abs(c.x - a.home.x) < this.sight + 2)) { risky ||= c; continue; }
      return c;
    }
    // with no safe step left, close in while they look away
    return risky && (G.every(a => a.face === a.dir && a.st > 1) || G.some(a => Math.abs(this.p.x - a.home.x) < this.sight + 2 && Math.abs(a.y - this.p.y) < 3)) ? risky : null;
  }
  verbs() { return this.sleeper ? { jump: '', act: '', recall: '' } : { jump: 'Jump', act: this.rest <= 0 ? 'Duck' : '', recall: '' }; }
  tick(dt, inp) {
    if (this.sleeper) {
      // creaking boards: keep moving in short bursts
      const moving = this.p.speed > 0.5;
      this.creak = (this.t % 3.2) > 2.0;
      this.noise = clamp(this.noise + (moving ? (this.creak ? 0.9 : 0.12) * this.g.k : -0.35) * dt, 0, 1);
      this.meter.v = this.noise; this.meter.label = this.creak ? 'He stirs. Hold still' : 'Noise';
      if (this.noise >= 1) { if (this.g.safe) this.noise = 0.5; else return this.g.lose('He woke up'); }
      return super.tick();
    }
    this.rest -= dt;
    if (inp.act && this.rest <= 0) { this.hide = T.hideS; this.rest = T.hideS + T.hideRestS; this.g.emit('duck'); }
    this.hide -= dt; if (this.hide > 0 && this.p.speed > 1) this.hide = 0;
    this.p.act = this.hide > 0 ? 'duck' : '';
    let m = 0;
    this.pass();
    for (const a of this.guards) {
      // a steady sweep, with a warning before each turn
      if (a.alert < 0.25) {
        a.st -= dt; a.warn = a.st < T.sweepWarnS;
        const out = (a.x - a.home.x) * a.face > (this.sight < 5 ? 0.4 : 1.5); this.g.move(a, a.warn || out ? 0 : a.face * 0.6, T.patrolMps, dt);
        if (a.st <= 0) { a.face = -a.face; a.st = T.sweepS / Math.sqrt(this.g.k); a.warn = false; this.g.emit('turn', { a }); }
      } else this.g.move(a, 0, 2, dt);
      if (this.hide > 0) { a.alert = Math.max(0, a.alert - dt); a.saw = false; }
      else if (this.notice(a, dt, this.sight)) { if (this.g.safe) a.alert = 0.6; else return this.g.lose('Spotted'); }
      m = Math.max(m, a.alert);
    }
    this.meter.v = m; this.meter.label = this.hide > 0 ? 'Hidden' : 'Suspicion';
    super.tick();
  }
  bot(b, dt) {
    if (this.sleeper) return this.creak ? {} : { ...b.reach(this.q, dt, true) };
    if (this.t < b.pause) return {};
    const g = this.g, soon = q => this.guards.some(a => Math.abs(a.y - q.y) < 2.5 && Math.abs(q.x - a.x) < this.sight + 1);
    if (this.hide > 0) return {};
    if (this.t > 40) { g.blink(this.p, this.q.x, this.q.y); return {}; }
    this.re = (this.re || 0) - dt;
    if (this.re <= 0 && this.p.cd <= 0) {
      this.re = 0.25;
      const s = this.safeHop(this.way(this.p) || []);
      if (s && (hyp(s, this.p) > 3 || hyp(s, this.q) < 1)) { b.path = null; return { aim: { x: s.x, y: s.y + 0.1 } }; }
    }
    if (this.danger(this.p, 0.5) && this.rest <= 0) return { act: true };
    const inp = b.reach(this.q, dt, true);
    if (inp.jump || inp.aim) return {};
    if (inp.mx && soon({ x: this.p.x + Math.sign(inp.mx) * 2.5, y: this.p.y }) && !this.danger(this.p)) { b.stuck = 0; return {}; }
    return inp;
  }
}

// ---------------------------------------------------------------- things to carry
function spread(task, ids, avoid = []) {
  const L = task.L, g = task.g, out = [], used = [...avoid, task.p];
  const pool = L.spots.filter(s => hyp(s, task.p) < 45);
  for (const id of ids) {
    let q = L.itemSpots?.[id] && { x: L.itemSpots[id][0], y: L.itemSpots[id][1] };
    if (!q) {
      let best = null, bs = -1;
      for (const s of pool.length ? pool : L.spots) { const d = Math.min(...used.map(u => hyp(u, s))) + g.r() * 3 - Math.max(0, hyp(s, task.p) - 25); if (d > bs) { bs = d; best = s; } }
      q = { x: best.x, y: best.y };
    }
    used.push(q); out.push({ id, ...itemOf(id), x: q.x, y: q.y });
  }
  return out;
}

class Gather extends Task {
  setup() { this.g.items = spread(this, list(this.def.items)); this.of = this.g.items.length; this.afoot(this.g.items.every(i => i.spot)); }
  get hint() { return 'gather'; }
  goals() { return this.g.items.filter(i => !i.got).map(i => ({ x: i.x, y: i.y, kind: 'item', item: i })); }
  tick(dt, inp) {
    const it = this.g.items.find(i => !i.got && this.g.near(i, T.reachM));
    this.prompt = it ? (it.spot ? 'Look' : 'Take') : '';
    if (it && (inp.act || (!it.spot && this.g.near(it, 0.7)))) this.take(it);
  }
  take(it) { it.got = true; this.gesture(); this.g.emit('pick', { item: it }); this.count(); }
  bot(b, dt) { if (this.prompt) return { act: true }; const q = this.goals().sort((a, c) => hyp(a, this.p) - hyp(c, this.p))[0]; return q ? b.reach(q, dt) : {}; }
}

// Fetch: pick things up one at a time and deliver them, here or somewhere else.
class Fetch extends Task {
  setup() {
    const g = this.g, d = this.def; this.ids = list(d.items); this.of = this.ids.length;
    this.src = d.from ? g.dest(d.from, d) : null; this.d = g.dest(d.to, d);
    if (this.d.local) { this.to = { x: this.d.x, y: this.d.y }; const who = g.actors.find(a => !a.hidden && hyp(a, this.to) < 0.8); if (who) this.to = this.by(this.to, 1.2); }
    if (!this.src) g.items = spread(this, this.ids, this.to ? [this.to] : []);
    // what was fetched from elsewhere is handed over on return
    this.handOver = !!this.src && !!this.to && hyp(this.to, this.p) < 4;
    this.left = this.ids.slice();
    if (!g.canHop && !this.src) { this.afoot(); }
  }
  get hint() { return this.phase === 'go' ? 'recall' : this.phase === 'get' ? 'gather' : this.to || this.g.away ? (this.g.away ? 'recall' : 'deliver') : 'recall'; }
  get phase() { return this.p.carry && !this.p.carry.keep ? 'bring' : this.src && !this.g.away ? 'go' : 'get'; }
  verbs() {
    const ph = this.phase, rec = ph === 'go' || (ph === 'bring' && (this.g.away || !this.to));
    return { jump: this.noJump ? '' : 'Jump', act: this.prompt || '', recall: rec ? (ph === 'go' ? 'Recall' : this.g.away ? 'Return' : 'Deliver') : '' };
  }
  get label() { return this.phase === 'go' ? this.src.name : this.g.away ? this.g.home.name : this.d.name; }
  goals() {
    if (this.phase === 'get') return this.g.items.filter(i => !i.got).map(i => ({ x: i.x, y: i.y, kind: 'item', item: i }));
    if (this.phase === 'bring' && this.to && !this.g.away) return [{ x: this.to.x, y: this.to.y, kind: 'drop' }];
    return [];
  }
  tick(dt, inp) {
    const g = this.g, ph = this.phase; this.prompt = '';
    if (ph === 'go') {
      if (this.charge(inp.recall || inp.actHeld, dt, T.recallS * 0.8)) g.travel(this.src, { stay: true, then: () => {
        const ids = this.left;
        if (this.def.person) { const q = spread(this, ids)[0]; const a = g.cast(this.def.person, q); g.items = [{ id: ids[0], person: a, x: a.x, y: a.y, label: 'passenger' }]; }
        else g.items = spread(this, ids);
      } });
      return;
    }
    if (ph === 'get') {
      const it = g.items.find(i => !i.got && g.near(i, T.reachM));
      if (it) { this.prompt = it.person ? 'Take along' : 'Pick up'; if (inp.act || (!it.person && g.near(it, 0.7))) { it.got = true; if (it.person) it.person.hidden = true; this.p.carry = it; this.gesture(); g.emit('pick', { item: it }); this.idle = 0; } }
      return;
    }
    if (g.away) { if (this.charge(inp.recall || inp.actHeld, dt, T.recallS * 0.8)) { g.comeBack(); if (this.handOver) { this.p.face = Math.sign(this.d.x - this.p.x) || 1; this.deliver(); } } return; }
    if (this.to) {
      if (g.near(this.to, T.reachM + 0.4)) { this.prompt = 'Set down'; if (inp.act || g.near(this.to, 1.0)) this.deliver(); }
      return;
    }
    if (this.charge(inp.recall || inp.actHeld, dt, T.recallS * 0.8)) {
      // later loads on a long haul go straight through
      if (this.n === 0 || (this.n === this.of - 1 && this.of <= 3)) g.travel(this.d, { s: T.visitS * 0.8, back: this.n < this.of - 1, then: () => { this.p.carry = null; }, after: () => this.deliver() });
      else { g.emit('send', { x: this.p.x, y: this.p.y }); this.deliver(); }
    }
  }
  deliver() {
    const it = this.p.carry; this.p.carry = null; this.left.shift();
    this.g.emit('deliver', { item: it, x: this.p.x, y: this.p.y });
    this.count();
  }
  settle() { if (this.to) this.g.put(this.p, this.to.x, this.to.y); }
  bot(b, dt) {
    const v = this.verbs(); if (v.recall) return { recall: true };
    if (this.prompt) return { act: true };
    const q = this.goals().sort((a, c) => hyp(a, this.p) - hyp(c, this.p))[0]; return q ? b.reach(q, dt) : {};
  }
}
class Carry extends Fetch {
  constructor(g, def) { super(g, { ...def, items: def.item }); }
  setup() {
    super.setup();
    const it = this.g.items[0];
    if (!this.L.itemSpots?.[it.id]) { const [l, r] = this.L.span(this.p.x, this.p.y); const x = clamp(this.p.x + (r - this.p.x > 3 ? 2.5 : -2.5), l, r); it.x = x; const f = this.L.floorAt(x, this.p.y, 1, 1); it.y = f ? floorY(f, x) : this.p.y; }
  }
}

// ---------------------------------------------------------------- patience
class Hold extends Task {
  setup() { this.noJump = this.rooted = true; this.v = 0; this.calm = this.def.kind === 'calm'; this.pos = 0; this.vel = 0; this.need = T.holdS * (this.calm ? 1.5 : 1) + (this.def.cues?.length > 1 ? 5 : 0); this.meter = { v: 0, label: this.calm ? 'Calm' : 'Stillness' }; }
  get progress() { return this.over ? 1 : clamp(this.v / this.need, 0, 0.99); }
  get hint() { return this.calm ? 'calm' : 'still'; }
  verbs() { return { jump: '', act: this.calm ? '' : 'Hold still', recall: '' }; }
  tick(dt, inp) {
    if (this.calm) {
      // keep the needle in the middle while anger pushes it about
      const push = Math.sin(this.t * 1.3) * 0.7 + Math.sin(this.t * 2.9 + 1) * 0.5;
      const steer = inp.mx || (inp.actHeld ? -Math.sign(this.pos) * 0.8 : 0);
      if (steer) this.began = true;
      if (this.began || this.t > 3) {
        this.vel = approach(this.vel, push * T.calmDrift * this.g.k * 1.6 + steer * T.calmPush, dt * 4);
        this.pos = clamp(this.pos + this.vel * dt, -1, 1);
        this.inside = Math.abs(this.pos) < T.calmBand;
        this.v = Math.max(0, this.v + (this.inside ? dt : -dt * 0.3));
      }
      this.meter.needle = this.pos; this.meter.band = T.calmBand;
    } else {
      const on = inp.actHeld || inp.recall || inp.jumpHeld;
      this.v = clamp(this.v + (on ? dt : -dt * 0.5), 0, this.need); this.p.act = on ? 'still' : '';
    }
    this.meter.v = this.v / this.need;
    if (this.v >= this.need) this.finish();
  }
  bot() { return this.calm ? { mx: clamp(-this.pos * 4 - this.vel, -1, 1) || 0.01 } : { actHeld: true }; }
}

class Wait extends Task {
  setup() { this.q = this.at(this.def.at); this.of = this.def.n || 2; this.noJump = true; this.cool = 0; }
  get hint() { return 'wait'; }
  goals() { return [{ x: this.q.x, y: this.q.y, kind: 'use', noLand: true }]; }
  tick(dt, inp) {
    this.cool -= dt;
    const near = this.g.near(this.q, 2.2);
    this.prompt = near && this.cool <= 0 ? 'Wait' : '';
    if (this.prompt && (inp.act || inp.jump)) { this.cool = T.waitS; this.g.emit('wait', { n: this.n }); if (this.def.at === 'phone') this.g.emit('sfx', { name: 'ring' }); this.count(); }
  }
  bot(b, dt) { return this.prompt ? { act: true } : b.reach(this.q, dt, true); }
}

// Fixing a place in memory, on foot or from a distance.
class Mark extends Task {
  setup() { this.qs = list(this.def.at).map(n => ({ ...this.at(n), id: n })); for (const q of this.qs) q.shut = !q.air && !this.def.far && !this.L.route(this.p, q); this.of = this.qs.length; this.range = this.def.far ? T.farRangeM : T.jumpRangeM; if (/hike/i.test(this.goal)) this.afoot(true, 'Walk and take it in'); }
  get hint() { return 'mark'; }
  // A mark behind bars, up in the air or far off is studied from where Davy stands.
  remote(q) { return !!(this.def.far || q.air || q.shut); }
  inReach(q) { return this.remote(q) ? hyp(q, this.p) < (this.def.far ? T.farRangeM : T.markRangeM) && (this.def.far || this.L.sees(this.p.x, this.p.y + 1.5, q.x, q.y + 1.2)) : this.g.near(q, 2); }
  goals() { return this.qs.filter(q => !q.done).map(q => ({ x: q.x, y: q.y, kind: 'mark', noLand: this.remote(q), q })); }
  tick(dt, inp) {
    const q = this.qs.find(q => !q.done && this.inReach(q));
    this.prompt = q ? (this.def.rec ? 'Record' : 'Memorize') : '';
    const on = !!q && (inp.actHeld || inp.recall);
    this.p.act = on ? (this.def.rec || this.def.far ? 'look' : 'focus') : ''; this.still = true;
    if (on && Math.abs(q.x - this.p.x) > 0.5) this.p.face = Math.sign(q.x - this.p.x);
    if (this.charge(on, dt, this.def.far ? T.markFarS : T.markS)) { q.done = true; this.p.act = ''; this.g.emit('marked', { x: q.x, y: q.y }); this.count(); }
  }
  bot(b, dt) {
    if (this.prompt) return { actHeld: true };
    const g = this.goals()[0]; if (!g) return {};
    if (g.noLand) { const n = this.L.nodes.filter(n => hyp(n, g) < 10 && this.L.sees(n.x, n.y + 1.5, g.x, g.y + 1.2) && this.L.route(this.p, n)).sort((a, c) => hyp(a, this.p) - hyp(c, this.p))[0]; return n ? b.reach(n, dt) : {}; }
    return b.reach(g, dt);
  }
}

// ---------------------------------------------------------------- taking hold of people
class Take extends Task {
  setup() {
    const g = this.g, d = this.def; this.friend = !!d.friend; this.d = d.to ? g.dest(d.to, d) : null;
    let a = g.actor(d.who);
    if (!a) a = g.cast(d.who, 'near2');
    this.a = a; a.follow = false;
    if (!this.friend) { this.foe(d.who, a.x, a.y); a.face = Math.sign(this.p.x - a.x) || 1; a.st = T.turnS; this.need = d.heavy ? T.heavyS : T.liftS * 0.6; }
    else this.need = 0.3;
    this.lift = 0;
  }
  get hint() { return this.held ? 'recall' : this.friend ? 'friend' : 'take'; }
  verbs() { return { jump: this.held ? '' : 'Jump', act: this.prompt || '', recall: this.held ? 'Jump together' : '' }; }
  goals() { if (this.held) return []; const a = this.a; return [{ x: a.x, y: a.y, land: this.friend ? this.by(a, 1) : this.behind(a), kind: this.friend ? 'friend' : 'foe', known: true }]; }
  smart() { const q = this.goals()[0]; return q && !this.g.refuse(q.land.x, q.land.y, { known: true }) ? { ...q.land, why: '' } : null; }
  jumped() { if (!this.friend) { this.p.face = Math.sign(this.a.x - this.p.x) || 1; this.a.st = Math.max(this.a.st, 1.4 / this.g.k); } }
  tick(dt, inp) {
    const g = this.g, a = this.a; this.prompt = '';
    if (this.gone) return;
    if (this.held) {
      if (this.charge(inp.recall || inp.actHeld || inp.jumpHeld, dt, T.recallS * 0.7) || inp.jump) this.go();
      return;
    }
    const near = g.near(a, T.grabM), ok = this.friend || this.isBehind(a) || g.safe && this.t > 10;
    if (!this.friend) {
      a.st -= dt;
      if (a.st <= 0 && this.lift <= 0) { a.face = near || g.r() < 0.6 ? Math.sign(this.p.x - a.x) || 1 : -a.face; a.st = T.turnS * g.r.range(0.7, 1.3); g.emit('turn', { a }); }
      a.alert = clamp(a.alert + (near && !ok && this.t > T.graceS * 2 ? dt * 0.5 * g.k : -dt), 0, 1);
      if (a.alert >= 1) { if (g.safe) { a.alert = 0; a.face = -a.face; a.st = 3; } else { a.act = 'grab'; return g.lose('He saw you coming'); } }
      this.meter = a.alert > 0.02 ? { v: a.alert, label: 'Get behind him', bad: true } : null;
    }
    if (near && ok) {
      this.prompt = this.friend ? 'Take arm' : this.def.disarm ? 'Disarm' : 'Grab';
      if (inp.act) this.lifting = true;
      if (this.lifting) {
        this.lift += dt; this.busy = true; this.p.act = 'grab'; this.p.face = Math.sign(a.x - this.p.x) || 1;
        if (this.need > 0.5) this.meter = { v: this.lift / this.need, label: this.def.heavy ? 'Heave' : 'Hold on' };
        if (this.lift >= this.need) {
          this.busy = false; this.meter = null; g.emit('grab', { a });
          if (this.def.disarm) { a.act = 'hurt'; a.actT = 0; g.emit('disarm', { a }); return this.finish(); }
          this.held = true; a.held = true; this.noJump = this.rooted = true; g.stand(a); a.x = this.p.x + this.p.face * 0.6; a.z = -0.2;
        }
      }
    } else { this.lift = 0; this.lifting = false; this.busy = false; if (this.p.act === 'grab') this.p.act = ''; }
  }
  go() {
    const g = this.g, a = this.a; this.gone = true; this.held = false;
    g.stats.saves += this.friend ? 1 : 0; a.hidden = true; this.p.act = '';
    g.emit('took', { a, friend: this.friend });
    if (this.d.local) { g.blink(this.p, this.d.x, this.d.y, { kind: 'recall' }); a.hidden = false; a.held = false; g.beside(a, true); return this.finish(); }
    g.travel(this.d, { then: () => { if (g.away) { const c = g.cast(a.who, { x: this.p.x + 1, y: this.p.y }); c.temp = true; if (!this.friend) g.pose(c, 'ground', {}); } }, after: () => this.finish() });
  }
  press() { if (this.held) { this.go(); return true; } return false; }
  settle() { if (!this.def.disarm) this.a.hidden = true; }
  bot(b, dt) {
    if (this.held) return { recall: true };
    if (this.prompt) return { act: true };
    const q = this.goals()[0]; if (this.t < b.pause) return {};
    if (!this.g.refuse(q.land.x, q.land.y, { known: true })) return { jump: true };
    return b.reach(q.land, dt);
  }
}

// Clear a place of captors one at a time, or scatter agents across the world.
class Drop extends Task {
  setup() {
    const g = this.g, ids = list(this.def.who); this.of = ids.length; this.hard = !!this.def.hard; this.foes = []; this.grace = T.graceS;
    const posts = (this.L.posts || []).map(([x, y]) => ({ x, y }));
    ids.forEach((id, i) => {
      let q = posts[i];
      if (!q || hyp(q, this.p) < 4) q = spread(this, ids.map((_, k) => 'post' + k))[i];
      if (hyp(q, this.p) < 4) { const [l, r] = this.L.span(this.p.x, this.p.y); q = { x: clamp(this.p.x + (r - this.p.x > this.p.x - l ? 7 : -7), l, r), y: this.p.y }; }
      const a = this.foe(id, q.x, q.y); a.face = (Math.sign(this.p.x - a.x) || 1) * (hyp(q, this.p) < 11 ? -1 : 1); a.st = 2 + i * 0.7; this.foes.push(a);
    });
  }
  get hint() { return 'drop'; }
  get live() { return this.foes.filter(a => !a.hidden); }
  goals() { return this.live.map(a => ({ x: a.x, y: a.y, land: this.behind(a), kind: 'foe', a, known: hyp(a, this.p) < this.g.range + 4 })); }
  smart(mx) {
    const dir = Math.abs(mx) > 0.2 ? Math.sign(mx) : 0;
    const gs = this.goals().filter(q => (!dir || Math.sign(q.x - this.p.x) === dir) && hyp(q.land, this.p) > 1.5 && q.known).sort((a, b) => hyp(a, this.p) - hyp(b, this.p));
    return gs[0] ? { ...gs[0].land, why: '' } : null;
  }
  jumped() { const a = this.live.find(a => this.g.near(a, T.grabM)); if (a) { this.p.face = Math.sign(a.x - this.p.x) || 1; a.st = Math.max(a.st, (this.hard ? 0.9 : 1.5) / this.g.k); a.state = 'watch'; } for (const f of this.live) if (f.state === 'wind' || f.state === 'chase') { f.state = 'watch'; f.st = 1; f.act = ''; f.alert = 0; } }
  tick(dt, inp) {
    const g = this.g; this.prompt = '';
    if (this.grip) { this.grip.t -= dt; if (this.grip.t <= 0) { const a = this.grip.a; this.grip = null; this.busy = false; this.p.act = ''; this.take(a); } return; }
    for (const a of this.live) {
      const near = g.near(a, T.grabM);
      if (a.state === 'wind') {
        a.st -= dt; g.move(a, 0, 2, dt);
        if (a.st <= 0) { a.state = 'watch'; a.st = T.recoverS; a.act = ''; a.alert = 0; g.emit('strike', { a }); if (g.near(a, T.grabM + 0.6) && !g.safe) return g.lose('He was faster'); }
      } else if (a.state === 'chase') {
        a.st -= dt; g.walkTo(a, this.p.x, T.alertMps * g.k, dt);
        if (near) this.wind(a); else if (a.st <= 0 || Math.abs(a.y - this.p.y) > 1.5) { a.state = 'watch'; a.st = 1; a.alert = 0; a.act = ''; }
      } else {
        if (this.hard) { a.st -= dt; g.move(a, 0, 2, dt); if (a.st <= 0) { a.face = -a.face; a.st = g.r.range(1.6, 2.8); g.emit('turn', { a }); } }
        else this.patrol(a, dt, 2.5);
        // at most two come for Davy at once
        if (this.notice(a, dt, this.hard ? 10 : 7)) { if (this.live.filter(f => f.state === 'wind' || f.state === 'chase').length >= 2) { a.alert = 0.9; continue; } if (near) this.wind(a); else { a.state = 'chase'; a.st = 4; g.emit('spotted', { a }); } }
      }
      if (near && (this.isBehind(a) || a.state === 'watch' && a.alert < 0.5 || g.safe) && !this.prompt) {
        this.prompt = this.k === 'scatter' ? 'Send away' : 'Grab';
        if (inp.act) { this.grip = { a, t: T.grabS }; this.busy = true; this.gesture('grab'); g.emit('grab', { a }); return; }
      }
    }
  }
  wind(a) { a.state = 'wind'; a.st = T.windupS / this.g.k; a.wind = a.st; a.act = 'wind'; a.actT = 0; a.face = Math.sign(this.p.x - a.x) || 1; this.g.emit('wind', { a }); }
  take(a) {
    const g = this.g; a.hidden = true; this.p.cd = T.dropGapS; g.emit('took', { a, sea: !!this.def.sea, scatter: this.k === 'scatter' });
    if (a.alert < 0.1) this.perfect('Unseen');
    // the first of each kind is seen arriving
    if (this.n === 0 && !this.def.sea) {
      const to = g.dest(this.k === 'scatter' ? 'tarmac' : 'pit');
      return g.travel(to, { s: 1.1, back: true, look: 'day', then: () => { if (!g.away) return; const c = g.cast(a.who, { x: this.p.x + 1.2, y: this.p.y }); c.temp = true; g.pose(c, 'ground', {}); }, after: () => this.count() });
    }
    this.count();
  }
  settle() { for (const a of this.foes) a.hidden = true; }
  bot(b, dt) {
    if (this.prompt) return { act: true };
    if (this.p.cd > -b.pause) return {};
    const s = this.smart(0); if (s) return { jump: true };
    const q = this.goals().sort((a, c) => hyp(a, this.p) - hyp(c, this.p))[0];
    return q ? b.reach(q.land, dt) : {};
  }
}

// Appear behind someone again and again.
class Haunt extends Task {
  setup() { this.of = this.def.n || 2; const a = this.g.actor(this.def.who) || this.g.cast(this.def.who, 'near2'); this.a = this.foe(a.who, a.x, a.y); a.face = Math.sign(this.p.x - a.x) || 1; a.st = T.graceS + 1; this.cool = 0; }
  get hint() { return 'haunt'; }
  goals() { const a = this.a; return [{ x: a.x, y: a.y, land: this.behind(a, 1.8), kind: 'foe' }]; }
  smart() { const q = this.goals()[0].land; return { x: q.x, y: q.y, why: '' }; }
  aim(x, y) { const q = this.goals()[0].land; return hyp({ x, y }, { x: this.a.x, y: this.a.y + 1 }) < 4 ? { x: q.x, y: q.y, why: '' } : null; }
  jumped() {
    const a = this.a;
    if (this.cool <= 0 && this.isBehind(a) && this.g.near(a, 4)) { this.p.face = Math.sign(a.x - this.p.x) || 1; a.act = 'hurt'; a.actT = 0; a.state = 'shook'; a.st = 0.8; this.cool = 0.9; this.g.emit('haunt', { a }); this.count(); }
  }
  tick(dt) {
    const a = this.a; this.cool -= dt; a.st -= dt;
    if (a.state === 'shook') { if (a.st <= 0) { a.face = Math.sign(this.p.x - a.x) || 1; a.state = 'watch'; a.act = ''; a.st = T.hauntS / this.g.k + 0.6; } return; }
    if (a.state === 'watch') { a.face = Math.sign(this.p.x - a.x) || 1; this.g.walkTo(a, this.p.x - a.face * 2.5, 1.6, dt); if (a.st <= 0) { a.state = 'wind'; a.st = a.wind = T.windupS * 1.3 / this.g.k; a.act = 'wind'; a.actT = 0; this.g.emit('wind', { a }); } }
    else if (a.state === 'wind') { this.g.move(a, 0, 2, dt); if (a.st <= 0) { a.state = 'watch'; a.act = ''; a.st = 1.6; this.g.emit('strike', { a }); if (!this.g.safe && this.isBehind(a) === false && (hyp(a, this.p) < 6 || this.def.who === 'matar')) this.g.lose('Too slow. Get behind him'); } }
  }
  bot(b) { return this.cool <= 0 && this.a.state !== 'shook' && (this.a.state === 'wind' || this.t > 1 + b.pause * 2) && this.p.cd < -b.pause ? { jump: true } : {}; }
}

// Lead a pursuer on, then vanish where they cannot follow.
class Evade extends Task {
  setup() {
    const g = this.g; this.of = 2; this.phase = 'lead'; this.start = { x: this.p.x, y: this.p.y };
    const [l, r] = this.L.span(this.p.x, this.p.y), s = r - this.p.x > this.p.x - l ? -1 : 1;
    let a = g.actor(this.def.who);
    if (a && (hyp(a, this.p) > 12 || hyp(a, this.p) < 3)) g.put(a, clamp(this.p.x + s * 6, l, r), this.p.y);
    this.foes = [this.foe(this.def.who, clamp(this.p.x + s * 6, l, r), this.p.y)];
    if (this.def.who === 'agent') { const a0 = this.foes[0], d = Math.sign(a0.x - this.p.x) || 1; this.foes.push(this.foe('a2', clamp(a0.x + d * 3, l, r), this.p.y)); }
    this.noJump = true; this.n = 0; this.free = 0;
  }
  get hint() { return this.phase === 'lead' ? 'lead' : 'evade'; }
  verbs() { return { jump: this.noJump ? '' : 'Vanish', act: '', recall: '' }; }
  goals() { return this.phase === 'lead' ? [] : (this.L.perches || []).filter(q => hyp(q, this.p) < this.g.range).map(q => ({ x: q.x, y: q.y, kind: 'jump' })); }
  smart() {
    let best = null, bs = -1;
    for (const n of [...(this.L.perches || []), ...this.L.nodes]) { if (this.g.refuse(n.x, n.y, { known: true }) || hyp(n, this.p) > this.g.range) continue; const s = Math.min(...this.foes.map(a => hyp(a, n) + Math.abs(a.y - n.y) * 3)); if (s > bs) { bs = s; best = n; } }
    return best && { x: best.x, y: best.y, why: '' };
  }
  tick(dt) {
    const g = this.g;
    for (const a of this.foes) {
      if (this.t < 1.5) continue;
      if (Math.abs(a.y - this.p.y) < 1.5) { g.walkTo(a, this.p.x, (this.phase === 'lead' ? 2.6 : 3.4) * Math.min(1.15, g.k), dt); if (Math.abs(a.x - this.p.x) < T.catchM && this.t > 1.5) { if (g.safe) { g.put(a, a.home.x, a.home.y); } else return g.lose('They caught up'); } }
      else g.move(a, 0, 2, dt);
    }
    if (this.phase === 'lead') {
      const d = Math.abs(this.p.x - this.start.x); this.meter = { v: clamp(d / T.leadM, 0, 1), label: 'Draw them after you' };
      if (d >= T.leadM || this.t > 6) { this.phase = 'lose'; this.noJump = false; this.n = 1; g.emit('phase', { text: 'Now vanish' }); }
    } else {
      const clear = this.foes.every(a => Math.abs(a.y - this.p.y) > 2 || Math.abs(a.x - this.p.x) > T.evadeM);
      this.free = clear ? this.free + dt : 0; this.meter = { v: clamp(this.free / T.evadeS, 0, 1), label: clear ? 'Losing them' : 'Get out of reach' };
      if (this.free >= T.evadeS) { g.emit('evaded'); this.finish(); }
    }
  }
  bot() {
    if (this.phase === 'lead') { const a = this.foes[0], [l, r] = a.span; let d = Math.sign(this.p.x - a.x) || 1; if ((d > 0 ? r - this.p.x : this.p.x - l) < 1) d = -d; return { mx: d }; }
    return this.free > 0 ? {} : { jump: true };
  }
}

// ---------------------------------------------------------------- set pieces
class Climb extends Task {
  setup() {
    const all = this.L.climbs || [[]], n = this.def.n || 3;
    const c = all.find(c => c.length === n) || all[0];
    this.qs = c.map(([x, y]) => ({ x, y })); this.of = this.qs.length;
    // begin near the foot of the climb
    const q0 = this.qs[0];
    if (q0 && !this.def.far && hyp(q0, this.p) > 30) {
      const n = this.L.nodes.filter(n => n.y < q0.y - 2 && hyp(n, q0) > 8 && hyp(n, q0) < 24).sort((a, b) => hyp(a, this.p) - hyp(b, this.p))[0];
      if (n) { this.g.put(this.p, n.x, n.y); this.p.face = Math.sign(q0.x - n.x) || 1; this.p.safe = { x: n.x, y: n.y }; this.g.emit('cut'); }
    }
    this.range = this.def.far ? T.farRangeM : Math.max(T.jumpRangeM, 26); this.rise = this.def.far ? 0 : T.riseLimitM;
    if (this.def.far) this.range = Math.max(this.range, 40);
  }
  get hint() { return 'climb'; }
  get q() { return this.qs[Math.min(this.n, this.of - 1)]; }
  goals() { return [{ ...this.q, kind: 'jump' }]; }
  aim(x, y) { const q = this.q; return hyp({ x, y }, { x: q.x, y: q.y + 1 }) < (this.def.far ? 7 : 4) ? { x: q.x, y: q.y, why: this.g.refuse(q.x, q.y, { known: true, force: true }) } : null; }
  smart() { const q = this.q; return this.g.refuse(q.x, q.y, { known: true, force: true }) ? null : { x: q.x, y: q.y, why: '' }; }
  tick() { if (Math.abs(this.p.y - this.q.y) < 0.5 && Math.abs(this.p.x - this.q.x) < 8 && this.p.ground) { this.g.emit('stage', { n: this.n }); this.count(); } }
  settle() { const q = this.qs.at(-1); if (q) this.g.put(this.p, q.x, q.y); }
  bot(b, dt) { if (this.p.cd > -b.pause || this.t < b.pause) return {}; return this.smart() ? { jump: true } : b.reach(this.q, dt); }
}

class Fall extends Task {
  setup() {
    this.of = this.def.n || 1; this.D = this.L.drop || { x: this.p.x, y: this.p.y, dir: 1, floor: this.p.y - 10 };
    this.g.put(this.p, this.D.x, this.D.y); this.p.face = this.D.dir; this.p.safe = { x: this.D.x, y: this.D.y }; this.p.free = true;
    this.need = Math.min(T.fallMinM + 1, (this.D.y - this.D.floor) * 0.3);
  }
  get hint() { return !this.p.ground ? 'falling' : this.def.air ? 'air' : 'fall'; }
  get sky() { const A = this.L.air || [{ x: this.D.x + 5, y: this.D.y }]; return A[this.n % A.length]; }
  verbs() { return { jump: !this.p.ground ? 'Jump clear' : this.def.air ? 'Into the air' : 'Step off', act: '', recall: '' }; }
  goals() { return !this.p.ground ? [] : this.def.air ? [{ ...this.sky, kind: 'air' }] : [{ x: this.D.x + this.D.dir * 3, y: this.D.y, kind: 'go', noLand: true }]; }
  press() {
    const p = this.p, g = this.g;
    if (p.ground) { if (this.def.air) { const s = this.sky; g.blink(p, s.x, s.y, { air: true }); p.ghost = true; this.top = s.y; } else { p.vx = this.D.dir * 5; this.leap = 1.5; } return true; }
    const fell = (this.top ?? this.D.y) - p.y, left = p.y - this.D.floor;
    if (fell < this.need) { g.emit('deny', { why: 'Wait. Let yourself fall', x: p.x, y: p.y }); return true; }
    p.ghost = false; g.blink(p, this.D.x, this.D.y, { kind: 'escape', keep: true }); p.face = this.D.dir; this.top = undefined;
    if (left < T.fallWindowM + 1.5) this.perfect('Close call');
    this.count(); return true;
  }
  control(dt, inp) {
    if (this.leap > 0 && this.p.ground) { this.leap -= dt; this.g.move(this.p, this.D.dir, 5, dt); return true; }
    this.leap = 0; return false;
  }
  onLand() { this.crash(); return true; }
  onFall() { this.crash(); return true; }
  crash() {
    const g = this.g; this.p.ghost = false; this.top = undefined;
    g.emit(this.D.water ? 'splash' : 'thud', { x: this.p.x, y: this.D.floor });
    g.blink(this.p, this.D.x, this.D.y, { kind: 'instinct', keep: true }); this.p.face = this.D.dir;
    if (g.safe) this.count(); else g.emit('deny', { why: 'Instinct saved you. Try it on purpose', x: this.p.x, y: this.p.y });
  }
  tick() { if (!this.p.ground && this.p.y <= this.D.floor + 0.3) this.crash(); }
  settle() { this.g.put(this.p, this.D.x, this.D.y); }
  bot(b) {
    if (this.p.ground) return this.p.cd > -b.pause - 0.3 || this.t < b.pause ? {} : this.def.air ? { jump: true } : { mx: this.D.dir };
    return (this.top ?? this.D.y) - this.p.y > this.need + 1.5 ? { jump: true } : {};
  }
}

// Travelling: hop along a moving train, or keep pace with the journey.
class Ride extends Task {
  setup() {
    this.of = this.def.n || 3; this.stops = this.L.rideStops?.map(([x, y]) => ({ x, y }));
    if (this.stops) { this.of = this.stops.length; this.range = 40; return; }
    this.noJump = this.rooted = true; this.gap = 1; this.open = 0;
    if (this.L.id === 'flight') { this.p.pose = 'sit'; this.p.lift = 0.44; }
    else { const m = this.def.goal.includes('bus') ? 'bus' : 'sedan2'; this.car = { m, x: this.p.x, y: 0, z: -3.5 }; this.g.props.push(this.car); this.p.hidden = true; for (const a of this.g.actors) a.hidden = true; this.g.emit('ride', { on: true }); }
  }
  get hint() { return this.stops ? 'jump' : 'ride'; }
  verbs() { return this.stops ? super.verbs() : { jump: 'Press on', act: 'Press on', recall: '' }; }
  goals() { return this.stops && this.n < this.of ? [{ ...this.stops[this.n], kind: 'jump' }] : []; }
  smart() { const q = this.stops?.[this.n]; return q ? { ...q, why: '' } : null; }
  aim(x, y) { const q = this.stops?.[this.n]; return q && hyp({ x, y }, q) < 6 ? { ...q, why: '' } : null; }
  tick(dt, inp) {
    if (this.stops) { const q = this.stops[this.n]; if (q && this.g.near(q, 3)) this.count(); return; }
    if (this.car) { this.car.x += dt * 9; this.p.x = this.car.x; if (this.p.x > this.L.x1) { this.p.x = this.car.x = this.L.x0 + 5; this.g.emit('cut'); } }
    const hit = inp.jump || inp.act || inp.aim || inp.recallP, win = T.rideWindowS / this.g.k;
    if (this.open > 0) {
      this.open -= dt; this.meter = { v: this.open / win, label: 'Now!' };
      if (hit) { if (win - this.open < T.drillPerfectS) this.perfect(); this.open = 0; this.gap = T.rideGapS + 0.6; this.meter = null; this.g.emit('leg', { n: this.n }); this.count(); }
      else if (this.open <= 0) { this.gap = 0.6; this.meter = null; if (this.g.safe) this.count(); else this.g.emit('miss'); }
    } else { this.gap -= dt; this.meter = { v: 1 - clamp(this.gap / 1.2, 0, 1), label: 'Get ready', wait: true }; if (this.gap <= 0) { this.open = win; this.g.emit('signal'); } }
  }
  finish(q, f) { if (this.car) { this.p.hidden = false; for (const a of this.g.actors) a.hidden = false; this.g.put(this.p, clamp(this.p.x, this.L.x0 + 2, 15), 0); for (const a of this.g.actors) this.g.beside(a); this.g.emit('ride', { on: false }); } super.finish(q, f); }
  bot(b) { if (this.stops) return this.p.cd < -b.pause - 0.2 && this.t > b.pause ? { jump: true } : {}; return this.open > 0 && this.open < T.rideWindowS / this.g.k - 0.25 ? { jump: true } : {}; }
}

class Drill extends Task {
  setup() { this.of = this.def.n || 3; this.noJump = this.rooted = true; this.gap = 1.5; this.open = 0; this.d = this.g.dest(this.def.to, this.def); this.coach = this.g.actors.find(a => !a.hidden); }
  get hint() { return 'drill'; }
  verbs() { return { jump: 'React', act: 'React', recall: 'React' }; }
  tick(dt, inp) {
    const hit = inp.jump || inp.act || inp.aim || inp.recallP, win = T.drillWindowS / this.g.k, g = this.g;
    if (this.open > 0) {
      this.open -= dt; const rt = win - this.open;
      if (hit) {
        this.open = 0; this.meter = null; if (this.coach) this.coach.act = '';
        if (rt < T.drillPerfectS) this.perfect(`${Math.round(rt * 1000)} ms`); else g.add(20, `${Math.round(rt * 1000)} ms`);
        this.gap = g.r.range(T.drillGapMinS, T.drillGapMaxS);
        g.emit('react', { rt });
        if (this.n === 0 || this.n === this.of - 1) g.travel(this.d, { s: 0.7, back: true, after: () => this.count() }); else { g.emit('send', { x: this.p.x, y: this.p.y }); this.count(); }
      } else if (this.open <= 0) { this.meter = null; if (this.coach) this.coach.act = ''; this.gap = 1.2; g.emit('deny', { why: 'Too late', x: this.p.x, y: this.p.y }); if (g.safe) this.count(); }
      return;
    }
    if (hit) { this.gap = Math.max(this.gap, 1); g.emit('deny', { why: 'Too soon. Wait for the signal', x: this.p.x, y: this.p.y }); }
    this.meter = { v: 0, label: 'Wait for it', wait: true };
    if ((this.gap -= dt) <= 0) { this.open = win; this.meter = { v: 1, label: 'Bang! Jump!', bad: true }; if (this.coach) { this.coach.act = 'point'; this.coach.actT = 0; } g.emit('signal', { bang: true }); }
  }
  bot() { return this.open > 0 && this.open < T.drillWindowS / this.g.k - 0.3 ? { jump: true } : {}; }
}

// Stand between two captors and move the instant one turns.
class Bait extends Task {
  setup() { this.foes = list(this.def.who).map(w => { const a = this.g.actor(w) || this.g.cast(w, 'near'); return this.foe(w, a.x, a.y); }); this.of = this.foes.length; this.gap = T.baitGapS; this.rooted = true; this.cur = null; this.foes.forEach(a => { a.face = Math.sign(this.p.x - a.x) || 1; }); }
  get hint() { return 'bait'; }
  verbs() { return { jump: 'Move', act: 'Move', recall: '' }; }
  press() { this.hit = true; return true; }
  tick(dt, inp) {
    const hit = this.hit || inp.act || inp.recallP; this.hit = false; const g = this.g;
    if (!this.cur) {
      this.meter = { v: 0, label: 'Hold your ground', wait: true };
      if (hit) { g.emit('deny', { why: 'Not yet', x: this.p.x, y: this.p.y }); this.gap = Math.max(this.gap, 0.8); }
      if ((this.gap -= dt) <= 0) { const a = this.cur = this.foes[this.n]; a.st = a.wind = T.baitS / g.k; a.act = 'wind'; a.actT = 0; a.alert = 1; g.emit('wind', { a }); }
      return;
    }
    const a = this.cur; a.st -= dt; this.meter = { v: a.st / a.wind, label: 'Move now!', bad: true };
    if (hit) {
      a.face = Math.sign(this.p.x - a.x) || 1; const b = this.behind(a, 1);
      g.blink(this.p, b.x, b.y, { kind: 'escape' }); this.p.face = Math.sign(a.x - this.p.x) || 1;
      if (a.wind - a.st < 0.5) this.perfect();
      a.act = ''; a.alert = 0; g.pose(a, 'ground', {}); a.foe = false; g.emit('strike', { a }); g.emit('took', { a, quiet: true });
      this.cur = null; this.gap = T.baitGapS; this.meter = null; this.count();
    } else if (a.st <= 0) { a.act = ''; a.alert = 0; this.cur = null; this.gap = 1; g.emit('strike', { a }); if (!g.safe) g.lose('He fired first'); }
  }
  bot() { return this.cur && this.cur.wind - this.cur.st > 0.35 ? { jump: true } : {}; }
}

// Freefall over the city.
class Catch extends Task {
  setup() {
    this.a = this.g.actor(this.def.who) || this.g.cast(this.def.who, { x: 5, y: -12, air: true });
    this.of = 4; this.p.ghost = this.a.ghost = true; this.p.ground = this.a.ground = false; this.p.act = 'dive'; this.a.act = 'flail'; this.noJump = false;
    this.a.x = this.p.x + 3.5; this.a.y = this.p.y - T.catchGapM; this.limit = T.catchLimitS / this.g.k; this.meter = { v: 0, label: 'Closing in' };
  }
  get hint() { return 'catch'; }
  verbs() { return { jump: this.p.y - this.a.y < T.catchReachM ? 'Catch' : 'Dive', act: '', recall: '' }; }
  goals() { return [{ x: this.a.x, y: this.a.y, kind: 'friend', noLand: true }]; }
  control(dt, inp) {
    const p = this.p, a = this.a, v = T.catchMps;
    p.y -= v * dt; a.y -= v * dt;
    p.vx = approach(p.vx, inp.mx * T.catchSteer, dt * 40); p.x = clamp(p.x + p.vx * dt, -9, 9);
    a.x = this.drift !== undefined && Math.abs(a.x - this.drift) > 0.1 && p.y - a.y > T.catchReachM ? approach(a.x, this.drift, 7 * dt) : clamp(a.x + Math.sin(this.t * 0.9) * 2 * dt * this.g.k, -7, 7);
    const lined = Math.abs(p.x - a.x) < 2.5;
    if (this.drift !== undefined && Math.abs(a.x - this.drift) <= 0.1) this.drift = undefined;
    a.y += (lined ? (p.y - a.y > (this.n < 3 ? 4.2 : 2) ? 0.9 : 0) : -0.8) * dt; if (a.y < p.y - 10) a.y = p.y - 10;
    const gap = p.y - a.y;
    if ((inp.jump || inp.aim || inp.act) && p.cd <= 0) {
      if (gap < T.catchReachM && this.n >= 3 && Math.abs(p.x - a.x) < 3.5) this.grab();
      else if (Math.abs(p.x - a.x) < 3.5) { this.g.blink(p, a.x, a.y + Math.max(this.n < 2 ? 4.4 : 2.6, gap - T.catchDiveM), { air: true }); p.cd = 1.0; this.n = Math.min(3, this.n + 1); this.drift = clamp(a.x + (a.x > 0 ? -5 : 5), -7, 7); }
      else this.g.emit('deny', { why: 'Line up above him', x: p.x, y: p.y });
    }
    return true;
  }
  grab() { this.g.emit('grab', { a: this.a }); this.g.emit('caught', { a: this.a }); this.g.stats.saves++; this.a.hidden = true; this.p.act = ''; this.finish(); }
  tick() {
    const gap = this.p.y - this.a.y; this.meter.v = clamp(1 - (gap - 2.5) / 7, 0, 1); this.meter.label = gap < T.catchReachM ? 'Catch him!' : 'Closing in';
    this.timer = Math.max(0, this.limit - this.t);
    if (this.timer <= 0) { if (this.g.safe) this.grab(); else this.g.lose('The wind tore you apart'); }
  }
  settle() { this.a.hidden = true; }
  bot() { const dx = this.a.x - this.p.x; return { mx: clamp(dx, -1, 1), jump: Math.abs(dx) < 2 && this.p.cd <= 0 && this.t > 1 }; }
}

class Throw extends Task {
  setup() { this.of = this.def.n || 3; this.noJump = this.rooted = true; this.cool = 0; this.p.face = 1; }
  get hint() { return 'throw'; }
  verbs() { return { jump: 'Throw', act: 'Throw', recall: '' }; }
  tick(dt, inp) {
    this.cool -= dt;
    if ((inp.act || inp.jump || inp.aim) && this.cool <= 0) {
      this.cool = T.throwGapS; this.gesture('throw');
      const [x, y] = this.L.pond || [this.p.x + 10, this.p.y];
      this.g.emit('throw', { from: { x: this.p.x, y: this.p.y + 1.6 }, to: { x: Math.max(x, this.p.x + 6) + this.n * 1.5, y } });
      this.count();
    }
  }
  bot() { return this.cool <= 0 && this.t > 0.5 ? { act: true } : {}; }
}

export const TASKS = { go: Go, use: Use, jump: Jump, recall: Recall, escape: Escape, sneak: Sneak, gather: Gather, fetch: Fetch, carry: Carry, hold: Hold, wait: Wait, mark: Mark,
  take: Take, drop: Drop, scatter: Drop, haunt: Haunt, evade: Evade, climb: Climb, fall: Fall, ride: Ride, drill: Drill, bait: Bait, catch: Catch, throw: Throw };
export { Task };
