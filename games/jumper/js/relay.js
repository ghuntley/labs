// Rescue Relay as one player sees it. The round itself lives in rules.js, run here when alone
// and on the hub when others join.
import { Game } from './sim.js';
import { Task } from './tasks.js';
import { T } from './tuning.js';
import { R, relay, mapOf, savedIn, patrolAt } from './rules.js';
import { clamp } from './util.js';
import { peerLook } from './cast.js';

const FOLK = ['man', 'lady', 'girl', 'man2', 'clerkf', 'suit', 'girl2', 'clerk'];
const CREW = ['Wren', 'Ash', 'Kit'];
export const crewName = k => CREW[k % CREW.length];
const hyp = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const pt = ([x, y]) => ({ x, y });

class Rescue extends Task {
  setup() { this.range = T.relayRangeM; this.of = R.people; this.strict = true; this.stun = 0; this.alert = 0; this.grace = 2; }
  get progress() { return savedIn(this.g.w) / R.people; }
  get hint() { return this.g.held >= 0 ? 'relayCarry' : 'relay'; }
  get goal() { const g = this.g; return g.w.over ? (g.w.won ? 'Everyone is safe' : 'Time is up') : g.held >= 0 ? (this.canHome() ? 'Jump home to the safe zone' : 'Reach a jump site with them') : `Rescue the stranded · ${savedIn(g.w)}/${R.people}`; }
  set goal(v) {}
  verbs() { return { jump: 'Jump', act: this.prompt || '', recall: this.canHome() ? 'Safe zone' : '' }; }
  far() { return hyp(this.p, this.g.safeZone) > (this.g.held >= 0 ? T.relaySafeM : 8); }
  // With a passenger, the long jump home starts only from a remembered site.
  canHome() { const g = this.g; return this.far() && (g.held < 0 || hyp(this.p, g.safeZone) < T.relayHomeM || g.M.sites.some((s, i) => i && g.w.sites & (1 << i) && hyp(pt(s), this.p) < 3.5)); }
  exit() { const g = this.g; return g.M.sites.map(pt).sort((a, b) => hyp(a, this.p) - hyp(b, this.p))[0]; }
  goals() {
    const g = this.g; if (g.w.over) return [];
    if (g.held >= 0) return [{ ...(this.canHome() ? g.safeZone : this.exit()), kind: 'drop', known: false }];
    return g.folk.filter((a, i) => g.w.who[i] === 0).map(a => ({ x: a.x, y: a.y, kind: 'friend', known: false }));
  }
  smart(mx, my) {
    if (Math.abs(my) > 0.5) return null;
    const dir = Math.abs(mx) > 0.2 ? Math.sign(mx) : 0;
    const q = this.goals().filter(q => (!dir || Math.sign(q.x - this.p.x) === dir) && hyp(q, this.p) > 2 && !this.g.refuse(q.x, q.y)).sort((a, b) => hyp(a, this.p) - hyp(b, this.p))[0];
    return q ? { x: q.x, y: q.y, why: '' } : null;
  }
  toSite(i) {
    const g = this.g;
    if (g.held >= 0 && !(i === 0 && this.canHome())) { g.emit('deny', { why: 'Carry them to a jump site first', x: this.p.x, y: this.p.y }); return; } if (!(g.w.sites & (1 << i))) { g.emit('deny', { why: 'Nobody remembers that site yet', x: this.p.x, y: this.p.y }); return; }
    const s = pt(g.M.sites[i]); if (hyp(s, this.p) < 2) return;
    g.blink(this.p, s.x + (i ? 0 : g.r.range(-1.5, 1.5)), s.y, { kind: 'recall' }); this.grace = 1; this.alert = 0;
  }
  tick(dt, inp) {
    const g = this.g, w = g.w, p = this.p; this.prompt = '';
    this.n = savedIn(w); this.timer = Math.max(0, (w.end - g.now()) / 1000);
    if (w.over) { this.busy = true; this.meter = null; this.timer = null; return; }
    if (this.stun > 0) { this.stun -= dt; this.busy = this.stun > 0; this.meter = { v: 1 - this.stun / T.relayStunS, label: 'Shaken', bad: true }; if (!this.busy) { p.act = ''; this.grace = 1.5; } return; }
    this.busy = false; this.grace -= dt;
    // patrols
    let seen = false;
    for (const a of g.guards) { a.saw = this.grace <= 0 && this.sees(a, T.sightM); seen ||= a.saw; }
    if (seen && !this.seen) g.emit('notice', {});
    this.seen = seen;
    this.alert = clamp(this.alert + (seen ? dt / (T.noticeS * 1.3) : -dt / T.forgetS), 0, 1);
    for (const a of g.guards) a.alert = a.saw ? this.alert : 0;
    this.meter = this.alert > 0.02 ? { v: this.alert, label: 'Patrol', bad: true } : null;
    if (this.alert >= 1) { this.alert = 0; this.freeing = null; this.stun = T.relayStunS; this.busy = true; p.act = 'hurt'; p.actT = 0; p.charge = 0; g.release(); g.emit('stunned'); g.say(6); return; }
    // learning sites
    g.M.sites.forEach((s, i) => { if (!(w.sites & (1 << i)) && g.near(pt(s), 3)) g.learn(i); });
    if (inp.site >= 0) this.toSite(inp.site);
    const want = inp.recall || (g.held >= 0 && inp.actHeld && this.far());
    if (this.charge(want && this.canHome(), dt, T.relayRecallS)) this.toSite(0);
    if (g.held >= 0) { if (g.near(g.safeZone, T.relaySafeM)) g.deliver(); return; }
    if (this.freeing) {
      const f = this.freeing; f.t += dt; this.busy = true; this.meter = { v: f.t / T.relayFreeS, label: 'Helping them up' };
      if (w.who[f.i] !== 0 || f.t >= T.relayFreeS) { this.freeing = null; this.busy = false; p.act = ''; this.meter = null; if (w.who[f.i] === 0) g.take(f.i); }
      return;
    }
    const i = g.folk.findIndex((a, i) => w.who[i] === 0 && g.near(a, T.grabM + 0.4));
    if (i >= 0) { this.prompt = 'Rescue'; if (inp.act && !this.freeing) { this.freeing = { i, t: 0 }; this.gesture('grab'); } }
  }
  bot(b, dt) {
    const g = this.g; if (g.w.over || this.stun > 0) return {};
    if (g.held >= 0) return this.canHome() ? { recall: true } : b.reach(this.exit(), dt);
    if (this.prompt) return { act: true };
    const q = this.goals().sort((a, c) => hyp(a, this.p) - hyp(c, this.p))[0]; if (!q) return {};
    // start from whichever known site is closest
    let best = -1, bd = hyp(q, this.p) - 10;
    g.M.sites.forEach((s, i) => { const d = hyp(pt(s), q); if (g.w.sites & (1 << i) && d < bd) { bd = d; best = i; } });
    if (best >= 0) return { site: best };
    return b.reach(q, dt);
  }
}

export class Relay extends Game {
  // o.clock() gives milliseconds; o.send(state) forwards input to the hub while linked.
  constructor(o = {}) {
    const seed = o.seed ?? Math.floor(Math.random() * 997), w = relay.initial(seed);
    const clock = o.clock || (() => Date.now());
    relay.presence(w, [{ seatId: 1, online: true }], clock());
    const M = mapOf(w);
    super({ title: 'Rescue Relay', set: M.set, look: M.look, at: 'start', steps: [], music: 'drive' }, { ...o, ch: 20, hop: true, seed });
    this.relay = true; this.clock = clock; this.local = w; this.w = w; this.me = 1; this.linked = false;
    this.v = 0; this.h = 0; this.m = 0; this.held = -1; this.mine = 0; this.calls = o.calls || []; this.said = {}; this.pending = 0;
    this.p.body = 'davy'; this.started = true;
    this.task = new Rescue(this, { k: 'relay', goal: '' }); this.task.setup();
    this.open(true);
  }
  now() { return this.linked && this.o.now ? this.o.now() : this.clock(); }
  get progress() { return savedIn(this.w) / R.people; }
  get mode() { return this.w.over ? 'over' : 'play'; }

  open(first) {
    const M = this.M = mapOf(this.w); this.round = this.w.r;
    this.held = -1; this.h = 0; this.m = 0; this.mine = 0; this.said = {}; this.ended = false; this.p.carry = null; this.roundScore = 0;
    this.safeZone = pt(M.sites[0]);
    if (!first && this.L.id !== M.set) this.enter(M.set, M.look, this.safeZone);
    this.put(this.p, this.safeZone.x, this.safeZone.y); this.p.safe = { ...this.safeZone }; this.p.act = '';
    this.task.stun = 0; this.task.freeing = null; this.task.alert = 0; this.task.grace = 2; this.task.busy = false;
    this.folk = M.people.map((q, i) => { const a = this.body('folk' + i, pt(q), { body: FOLK[i % FOLK.length], z: -0.6, folk: true }); a.face = i % 2 ? 1 : -1; a.act = i % 3 ? 'wave' : 'cower'; return a; });
    this.guards = M.patrols.map((_, i) => this.body('guard' + i, pt([M.patrols[i][0], M.patrols[i][2]]), { body: 'guard', z: -0.3, foe: true, alert: 0 }));
    this.crew = [];
    this.actors = [...this.folk, ...this.guards];
    this.seenW = { who: this.w.who.slice(), sites: this.w.sites, wave: this.w.wave };
    this.emit('round', { M }); this.say(M.call, true); this.say(11);
  }
  say(i, force) {
    const l = this.calls[i]; if (!l || this.said[i] && !force) return;
    if (!force && this.cues.length > 1) return;
    this.said[i] = true; this.cues.push({ ...l, at: 0 });
  }

  // ------------------------------------------------------------ link
  // A round already under way alone is not thrown away for an empty room.
  keeps(w, seat) { return !this.w.over && this.now() - this.w.t0 > 8000 && !w.seats.some(p => p.id !== seat && p.on); }
  link(w, seat) { const was = this.w; this.linked = true; this.me = seat; this.w = w; this.h = 0; this.held = -1; this.p.carry = null; this.pending = 0; if (was !== w) this.open(false); }
  unlink() {
    if (!this.linked) return;
    // carry on alone from where the shared round stood
    const off = this.clock() - this.now(), w = JSON.parse(JSON.stringify(this.w));
    const sh = t => (t ? t + off : t);
    w.t0 = sh(w.t0); w.end = sh(w.end); w.over = sh(w.over);
    for (const b of w.bots) { b.t = sh(b.t); b.t0 = sh(b.t0); }
    w.who = w.who.map(x => (x === this.me ? 1 : x > 0 ? 0 : x));
    const mine = w.seats.find(p => p.id === this.me);
    w.seats = [{ id: 1, on: 1, n: mine?.n || 0, at: sh(mine?.at || 0) }];
    this.linked = false; this.me = 1; this.local = this.w = w; this.prev = null; this.seenW.who = w.who.slice();
  }
  sync(w) { if (!this.linked) return; this.w = w; if (w.r !== this.round) this.open(false); }
  state() { const p = this.p, c = v => clamp(Math.round(v * 10), -R.lim, R.lim); return { r: this.w.r, x: c(p.x), y: c(p.y), f: (p.face < 0 ? 1 : 0) | (p.speed > 0.5 ? 2 : 0) | (this.held >= 0 ? 4 : 0) | (this.task.stun > 0 ? 8 : 0), h: this.h, v: this.v, m: this.m }; }
  push() {
    const s = this.state();
    if (this.linked) this.o.send?.(s);
    else { relay.reduce(this.local, s, this.prev, { seatId: 1, now: this.clock() }); this.prev = s; }
  }
  take(i) { this.h = i + 1; this.held = i; this.pending = 1.5; this.p.carry = { person: this.folk[i] }; this.emit('grab', { a: this.folk[i] }); this.push(); }
  release() { if (this.held < 0) return; this.h = 0; this.held = -1; this.p.carry = null; this.push(); }
  deliver() { if (this.w.who[this.held] !== this.me || this.now() - (this.w.seats.find(p => p.id === this.me)?.at || 0) < R.minCarryMs + 100) return; this.v++; this.h = 0; this.held = -1; this.p.carry = null; this.push(); }
  learn(i) { if (this.m === i + 1) return; this.m = i + 1; this.push(); }

  // ------------------------------------------------------------ step
  step(dt, inp) {
    if (this.loading) return;
    this.t += dt; this.chainT -= dt; this.p.actT += dt; this.p.cd -= dt;
    const now = this.now();
    if (!this.linked) { relay.tick(this.local, now); if (this.local.r !== this.round) this.open(false); if (this.loading) return; }
    const w = this.w, ms = now - w.t0;
    // reconcile what was asked with what the referee holds
    const real = w.who.indexOf(this.me);
    if (this.held >= 0 && real !== this.held) { this.pending -= dt; if (this.pending <= 0 || w.who[this.held] !== 0) { this.held = -1; this.h = 0; this.p.carry = null; this.emit('deny', { why: 'Someone else reached them first', x: this.p.x, y: this.p.y }); } }
    w.who.forEach((v, i) => {
      const was = this.seenW.who[i]; if (v === was) return;
      if (v === -1) {
        const mine = was === this.me; if (mine) { this.mine++; this.add(200, 'Rescued'); } else this.add(50);
        this.roundScore += mine ? 200 : 50;
        this.emit('rescued', { mine, by: was, i });
        const n = savedIn(w); if (n < R.people && (mine || n % 4 === 0)) this.say([3, 4, 13][n % 3], true);
      }
    });
    if (w.sites !== this.seenW.sites) { for (let i = 1; i < 4; i++) if ((w.sites & ~this.seenW.sites) & (1 << i)) { this.emit('site', { i, ...pt(this.M.sites[i]) }); this.add(25); } }
    if (w.wave > this.seenW.wave) { this.emit('wave', { n: w.wave }); this.say(w.wave === 1 ? 12 : 5, true); }
    this.seenW = { who: w.who.slice(), sites: w.sites, wave: w.wave };
    if (!w.over) {
      if (w.end - now < 60000) this.say(8, true);
    } else if (!this.ended) {
      this.ended = true; this.held = -1; this.h = 0; this.p.carry = null; this.cues = []; this.cue = null;
      const bonus = w.won ? Math.round(Math.max(0, w.end - w.over) / 1000) * 10 : 0; this.add(bonus); this.roundScore += bonus;
      this.say(w.won ? 9 : 10, true);
      this.emit('roundOver', { won: !!w.won, saved: savedIn(w), mine: this.mine, score: this.roundScore });
    }
    this.guards.forEach((a, i) => { const q = patrolAt(this.M, i, ms); a.x = q.x; a.y = q.y; a.face = q.face; a.speed = q.moving && !w.over ? 1.6 : 0; a.hidden = !!w.over; });
    this.folk.forEach((a, i) => { a.hidden = w.who[i] !== 0 || this.held === i; });
    this.stepCrew(now);
    this.stepCues(dt);
    this.control(dt, inp); this.task.step(dt, this.late ? { ...inp, act: true } : inp); this.late = false;
  }
  // Fill-in rescuers hop toward their charge along the timetable the referee keeps.
  stepCrew(now) {
    const w = this.w;
    while (this.crew.length > w.bots.length) { const a = this.crew.pop(); this.actors.splice(this.actors.indexOf(a), 1); }
    for (const b of w.bots) {
      let a = this.crew[b.k];
      if (!a) { a = this.crew[b.k] = this.body('crew' + b.k, this.safeZone, { ...peerLook(b.k + 3), z: -0.9, name: crewName(b.k), crew: true }); this.put(a, this.safeZone.x + 1 + b.k, this.safeZone.y); this.actors.push(a); }
      const home = { x: this.safeZone.x + 1 + b.k * 0.8, y: this.safeZone.y };
      let q = home;
      if (b.ph === 1) {
        const to = pt(this.M.people[b.i]), key = b.i + ':' + b.t0;
        if (a.key !== key) { a.key = key; const r = (this.L.route(home, to, { range: T.relayRangeM, hasty: true }) || [to]); a.hops = r.filter((s, i) => s.jump || i % 3 === 2 || i === r.length - 1); }
        const u = clamp((now - b.t0) / (b.t - b.t0), 0, 1), k = Math.floor(u * a.hops.length);
        q = k ? a.hops[k - 1] : home;
      } else if (b.ph === 2) q = pt(this.M.people[b.i]);
      a.carry = b.ph === 2 ? { person: this.folk[b.i] } : null;
      if (hyp(a, q) > 0.5) this.blink(a, q.x, q.y, { kind: 'peer' });
    }
  }
  end() {}
}
