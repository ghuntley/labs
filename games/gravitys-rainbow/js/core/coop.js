// The We-System as one agent sees it. The round lives in rules.js, run here when alone and on the hub with others.
import { Game, IDLE } from './game.js';
import { Task } from './tasks.js';
import { T } from './tuning.js';
import { R, HOME, coop, spotOf, wiredIn, sweepsAt, LATER, HIDDEN, FOUND, WIRED } from './rules.js';
import { clamp, dist, approach, dampAngle } from './util.js';

const CREW = ['Moth', 'Wicket', 'Tallow'];
export const crewName = k => CREW[k % CREW.length];
const CALL = { open: 8, wired: 9, joined: 10, sweep: 11, won: 12, lost: 13, aid: 14, surge: 15 };
export const heading = yaw => clamp(Math.round((((yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) * 100), 0, 628);

class Network extends Task {
  constructor(g) {
    super(g, { k: 'coop', goal: 'Find the hidden relays and wire them together' });
    this.ctl = { act: 'Wire', hold: true, alt: 'Suspect', dash: 'Dash' }; this.fill = 0; this.stun = 0; this.at = -1; this.alert = 0;
  }
  get progress() { return wiredIn(this.g.w) / R.nodes; }
  get count() { return `${wiredIn(this.g.w)}/${R.nodes}`; }
  get meter() {
    const g = this.g;
    if (this.at >= 0) return { label: g.helpers(this.at) > 1 ? 'Wiring together' : 'Wiring the relay', v: this.fill };
    return { label: 'Network integrity', v: g.w.hp / R.integrity, danger: g.w.hp <= 4 };
  }
  prompt() { return this.near >= 0 && this.at < 0 ? 'Hold to wire the relay' : ''; }
  goalPoint() {
    const g = this.g; let b = null;
    for (const n of g.nodes) if ((n.st === FOUND || (n.st === HIDDEN && this.idle > 12)) && (!b || (n.st > b.st) || (n.st === b.st && dist(g.p, n) < dist(g.p, b)))) b = n;
    return b;
  }
  speed(I) { return this.stun > 0 ? 0.6 : this.at >= 0 ? 0 : I.run ? T.runMps : T.walkMps * 1.15; }
  tick(dt, I) {
    const g = this.g, p = g.p, w = g.w;
    this.stun = Math.max(0, this.stun - dt); g.canDash = this.stun <= 0 && !w.over;
    if (w.over) { this.at = this.near = -1; return; }
    // uncover
    for (const n of g.nodes) if (n.st === HIDDEN) { const d = dist(p, n); if (d < T.coopBumpM || (g.suspect > 0.5 && d < T.coopFindM)) { g.uncover(n.i); this.idle = 0; } }
    // wire
    const n = g.nodes.find(n => n.st === FOUND && dist(p, n) < T.coopWireM);
    this.near = n ? n.i : -1;
    if (n && (I.actHeld || I.act) && this.stun <= 0) {
      if (this.at !== n.i) { this.at = n.i; this.fill = 0; g.hold(n.i); g.emit('wireStart', { o: n }); }
      this.fill = Math.min(1, this.fill + dt / T.coopWireS * (1 + 0.6 * (g.helpers(n.i) - 1)) * (g.assist ? 1.3 : 1));
      if (this.fill >= 1) g.finish(n.i);
    } else if (this.at >= 0) { this.at = -1; this.fill = 0; g.hold(-1); }
    else if (I.act && !n) g.emit('nope');
    // sweeps
    let danger = 0;
    for (const s of g.sweeps) {
      const inside = dist(p, s) < R.sweepR;
      if (inside && !s.hit) danger = Math.max(danger, s.k);
      if (s.hit && !g.struck.has(s.id)) { g.struck.add(s.id); g.emit('impact', { o: s, search: true }); if (inside && dist(p, s) < R.sweepR * 0.9 && this.stun <= 0) { this.stun = T.coopStunS; g.suffer(); g.emit('hurt', { why: 'sweep' }); } }
    }
    this.alert = danger;
  }
}

export class Coop extends Game {
  // o: layout, barks, clock() ms, now() hub ms, send(state)
  constructor(o) {
    super({ n: 0, title: 'The We-System', scenes: [{ title: 'The We-System', set: 'london', at: 'street', as: 'agent', music: 'coop', steps: [{ k: 'go', at: 'street', goal: '', cues: [], items: [] }] }] }, o);
    this.coop = true; this.events = []; this.clock = o.clock || (() => Date.now());
    const w = coop.initial(o.seed ?? Math.floor(Math.random() * 997));
    coop.presence(w, [{ seatId: 1, online: true }], this.clock());
    this.local = this.w = w; this.me = 1; this.linked = false; this.v = 0; this.h = 0; this.n = 0; this.found = 0; this.said = {};
    this.task = new Network(this); this.mode = 'play'; this.canDash = true;
    this.home = this.world.nearest(...HOME); this.crew = [];
    this.open();
  }
  now() { return this.linked && this.o.now ? this.o.now() : this.clock(); }
  get progress() { return wiredIn(this.w) / R.nodes; }
  get left() { return Math.max(0, (this.w.end - this.now()) / 1000); }
  open() {
    this.round = this.w.r; this.ended = false; this.mine = 0; this.points = 0; this.n = 0; this.found = 0; this.struck = new Set(); this.sweeps = []; this.said = {}; this.crew = [];
    this.nodes = this.w.at.map((_, i) => { const [x, z] = spotOf(this.w, i), q = this.world.nearest(x, z, 0.6); return { i, id: i, x: q.x, y: 0.6, z: q.z, st: this.w.st[i], label: 'Relay' }; });
    this.task.targets = this.nodes; this.task.at = this.task.near = -1; this.task.stun = 0; this.task.idle = 0; this.task.fill = 0;
    const a = (this.me % 6) * 1.05, q = this.world.nearest(this.home.x + Math.cos(a) * 1.5, this.home.z + Math.sin(a) * 1.5);
    Object.assign(this.p, { x: q.x, z: q.z, yaw: Math.PI, pitch: 0, vx: 0, vz: 0 });
    this.emit('round', { r: this.round }); this.hint('Hold Suspect to uncover hidden relays, then hold Wire beside one. Stay off marked ground.');
    this.call('open', true);
  }
  call(k, force) {
    const l = this.o.barks?.[CALL[k]]; if (!l || (this.said[k] && !force)) return;
    if (!force && (this.cur || this.barks.length)) return;
    this.said[k] = true; this.bark(l, !!force);
  }
  helpers(i) { return Math.max(1, this.w.seats.filter(p => p.w === i + 1).length + this.w.bots.filter(b => b.i === i && b.ph === 2).length); }

  // ------------------------------------------------------------ link
  keeps(w, seat) { return !this.w.over && this.now() - this.w.t0 > 8000 && !w.seats.some(p => p.id !== seat && p.on); }
  link(w, seat) { this.linked = true; this.me = seat; this.w = w; this.open(); }
  unlink() {
    if (!this.linked) return;
    const off = this.clock() - this.now(), w = JSON.parse(JSON.stringify(this.w)), sh = t => (t ? t + off : t);
    w.t0 = sh(w.t0); w.end = sh(w.end); w.over = sh(w.over);
    for (const b of w.bots) { b.t = sh(b.t); b.t0 = sh(b.t0); }
    const mine = w.seats.find(p => p.id === this.me);
    w.seats = [{ id: 1, on: 1, n: mine?.n || 0, w: mine?.w || 0, t: sh(mine?.t || 0), hit: 0 }];
    this.linked = false; this.me = 1; this.local = this.w = w; this.prev = null;
  }
  sync(w) { if (!this.linked) return; this.w = w; if (w.r !== this.round) this.open(); }
  state() {
    const p = this.p, c = v => clamp(Math.round(v * 10), -R.lim, R.lim);
    return { r: this.w.r, x: c(p.x), z: c(p.z), a: heading(p.yaw), f: (p.speed > 0.5 ? 1 : 0) | (this.n ? 2 : 0) | (this.task.stun > 0 ? 4 : 0), o: this.found, n: this.n, v: this.v, h: this.h };
  }
  push() {
    const s = this.state();
    if (this.linked) this.o.send?.(s); else { coop.reduce(this.local, s, this.prev, { seatId: 1, now: this.clock() }); this.prev = s; }
  }
  uncover(i) { if (this.found === i + 1) return; this.found = i + 1; this.push(); }
  hold(i) { this.n = i + 1; this.heldAt = this.now(); this.push(); }
  finish(i) {
    const me = this.w.seats.find(p => p.id === this.me);
    if (!me || me.w !== i + 1) { if (this.now() - this.heldAt > 1500) this.hold(i); return; }
    if (this.now() - me.t < R.minWireMs + 150 || this.now() - (this.sentAt || 0) < 600) return;
    this.sentAt = this.now(); this.v++; this.push();
  }
  suffer() { this.h++; this.push(); }
  skipRound() { if (!this.linked && this.local.over) this.local.over = this.clock() - R.breakMs; }

  // ------------------------------------------------------------ step
  step(dt, I = IDLE) {
    this.time += dt;
    const now = this.now();
    if (!this.linked) { coop.tick(this.local, now); if (this.local.r !== this.round) this.open(); }
    const w = this.w;
    for (const n of this.nodes) {
      const st = w.st[n.i]; if (st === n.st) continue;
      n.st = st; this.task.idle = 0;
      if (st === FOUND) { this.score(50); this.emit('reveal', { o: n }); }
      else if (st === WIRED) {
        const mine = w.by === this.me || this.task.at === n.i; if (mine) this.mine++;
        this.score(mine ? 250 : 75); this.emit('wired', { o: n, mine, by: w.by });
        if (this.task.at === n.i) { this.task.at = -1; this.task.fill = 0; this.n = 0; }
        if (wiredIn(w) < R.nodes && (mine || wiredIn(w) % 3 === 0)) this.call('wired', true);
      } else if (st === HIDDEN && n.i === R.wave) this.emit('wave');
    }
    if (this.found && w.st[this.found - 1] !== HIDDEN) this.found = 0;
    const before = this.sweeps.length;
    this.sweeps = w.over ? [] : sweepsAt(w, now - w.t0);
    if (this.sweeps.length && !before) { this.emit('warn', { o: this.sweeps[0] }); if (this.sweeps.some(s => dist(s, this.p) < 8)) this.call('sweep'); }
    if (w.over && !this.ended) {
      this.ended = true; this.n = 0;
      if (w.won && this.mine) this.score(Math.round(Math.max(0, w.end - w.over) / 1000) * 10 + w.hp * 25);
      this.call(w.won ? 'won' : 'lost', true);
      this.emit('roundOver', { won: !!w.won, wired: wiredIn(w), mine: this.mine, score: this.points });
    }
    this.stepCrew(now, dt);
    if (this.cur && (this.cur.t += dt) > this.cur.dur + 0.25) { this.cur = null; this.emit('barkEnd'); }
    if (!this.cur && this.barks.length) { const l = this.barks.shift(); this.cur = { line: l, t: 0, dur: this.lineLen(l) }; this.emit('bark', { line: l, dur: this.cur.dur }); }
    const want = !w.over && I.altHeld, was = this.suspect > 0.5;
    this.suspect = approach(this.suspect, want ? 1 : 0, dt / (want ? T.suspectInS : T.suspectOutS));
    if (was !== this.suspect > 0.5) this.emit(was ? 'suspectOut' : 'suspectIn');
    this.turn(dt, I);
    this.task.step(dt, w.over ? IDLE : I);
  }
  // Fill-in agents walk the timetable the referee keeps.
  stepCrew(now, dt) {
    const w = this.w; this.crew.length = Math.min(this.crew.length, w.bots.length);
    const spot = i => (i >= 0 ? this.nodes[i] : this.home);
    for (const b of w.bots) {
      let a = this.crew[b.k];
      if (!a) a = this.crew[b.k] = { id: -2 - b.k, name: crewName(b.k), x: this.home.x + b.k - 1, z: this.home.z + 1, yaw: 0, speed: 0, crew: true };
      let tx = a.x, tz = a.z;
      if (b.ph === 1) {
        const key = b.i + ':' + b.t0, to = spot(b.i);
        if (a.key !== key) { a.key = key; a.route = [{ x: a.x, z: a.z }, ...(this.world.path(a.x, a.z, to.x + 0.9, to.z + 0.4) || [to])]; a.len = a.route.slice(1).reduce((s, q, i) => s + dist(a.route[i], q), 0); }
        let d = clamp((now - b.t0) / (b.t - b.t0), 0, 1) * a.len;
        for (let i = 1; i < a.route.length; i++) { const A = a.route[i - 1], B = a.route[i], l = dist(A, B); if (d <= l || i === a.route.length - 1) { const u = l ? Math.min(1, d / l) : 1; tx = A.x + (B.x - A.x) * u; tz = A.z + (B.z - A.z) * u; break; } d -= l; }
      }
      const m = Math.hypot(tx - a.x, tz - a.z);
      if (m > 1e-4) a.yaw = dampAngle(a.yaw, Math.atan2(tx - a.x, tz - a.z), 8, dt);
      else if (b.ph === 2) { const to = spot(b.i); a.yaw = dampAngle(a.yaw, Math.atan2(to.x - a.x, to.z - a.z), 5, dt); }
      a.speed += ((dt > 0 ? m / dt : 0) - a.speed) * Math.min(1, dt * 8); a.x = tx; a.z = tz; a.busy = b.ph === 2;
    }
  }
}
export { LATER, HIDDEN, FOUND, WIRED };
