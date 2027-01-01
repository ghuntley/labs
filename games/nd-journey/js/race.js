// One seat in the Circle. Runs the shared rules locally with computer
// rivals, and hands over to the hub when a live room is available.
import * as R from './circle.js';
import { buildWild } from './campaign.js';
import { Run } from './sim.js';
import { Bot } from './bot.js';
import { T } from './tuning.js';
import { rng, clamp, hash } from './util.js';

const { C, POSE } = R;
export const RIVALS = ['Gaz', 'Bev', 'Clive', 'Rhonda', 'Moose', 'Dev', 'Shaz', 'Kev'];
export const EMOTES = ['👋', '😂', '🤯', '🍕', '😎', '💨'];

export const raceLevel = (n, course) => buildWild(n, course, { length: n <= 5 ? 5 : 6, donuts: 0, extra: { wild: true } });

// The pie sits off the racing line, about halfway.
export function pieSpot(L) {
  const nav = L.nav, off = nav.flow(L.path), r = rng(hash(L.spec.seed, 5));
  let best = -1, bs = -1;
  const total = nav.field.dist[L.path[0]];
  for (let v = 0; v < nav.count; v++) {
    const f = 1 - nav.field.dist[v] / total;
    if (!(f > 0.3 && f < 0.7) || off.dist[v] < 6) continue;
    const s = Math.min(off.dist[v], 14) - Math.abs(f - 0.5) * 20 + r() * 4;
    if (s > bs) { bs = s; best = v; }
  }
  return nav.at(best >= 0 ? best : L.path[L.path.length >> 1]);
}

const BOT0 = 1e8; // seat numbers for computer rivals
const q = v => clamp(Math.round(v * 10), -C.coord, C.coord);

export class Race {
  // hooks: { onRound(race), onEvent(type, data) }
  constructor({ seed, now, look = 0, assist = {}, rivals = 3, hooks = {}, step = 0 }) {
    Object.assign(this, { hooks, look, assist, rivals });
    this.now = now;
    this.local = R.createCircle(seed, now, step);
    this.meId = 1; R.join(this.local, 1, now);
    this.world = this.local; this.live = false;
    this.k = 0; this.m = 0; this.o = 0;
    this.peers = new Map(); this.bots = []; this.names = new Map();
    this.roundKey = ''; this.events = [];
    this.sync(true);
  }
  emit(type, d = {}) { this.events.push({ type, ...d }); }
  get w() { return this.world; }
  entry(id = this.meId) { return this.world.players.find(p => p.id === id); }
  nameOf(id) {
    if (id === this.meId) return 'You';
    return this.names.get(id) ?? this.bots.find(b => b.id === id)?.tr.name ?? 'Someone';
  }
  get humans() { return this.live ? this.world.players.filter(p => p.on && p.id !== this.meId).length : 0; }

  // ---------- rounds ----------
  sync(first) {
    const w = this.world, key = `${w.course}:${w.step}:${w.n}`;
    if (key !== this.roundKey) { this.roundKey = key; this.startRound(first); }
    const run = this.run;
    if (w.pie && run.prize && !run.prize.taken) { run.prize.taken = w.pie; this.emit('pie', { id: w.pie, mine: w.pie === this.meId }); }
    if (w.hot && w.hots !== this.hots) this.emit('hotbox');
    this.hots = w.hots;
    run.hotbox = w.hot ? Math.max(0, (w.hot - this.now) / 1000) : 0;
    if (w.first && !this.sawFirst) { this.sawFirst = true; if (w.first !== this.meId) this.emit('first', { id: w.first }); }
    for (const p of w.players) if (p.place && !this.placed.has(p.id)) { this.placed.add(p.id); this.emit('placed', { id: p.id, place: p.place, mine: p.id === this.meId }); }
    if (w.phase !== this.phase) { this.phase = w.phase; if (w.phase === 'tally') { run.frozen = false; this.ended = true; this.emit('tally'); } }
  }

  startRound(first) {
    const w = this.world;
    this.level = raceLevel(w.n, w.course);
    const run = this.run = new Run(this.level, { shared: true, seed: w.course, prize: { p: pieSpot(this.level), taken: 0 }, clock: Math.max(0, (this.now - w.t0) / 1000) });
    const col = this.entry()?.col ?? 0;
    this.me = run.add({ id: 'me', name: RIVALS[this.look], look: this.look, assist: { ...this.assist }, offset: this.slot(col) });
    this.bots = []; this.peers.clear(); this.placed = new Set(); this.sawFirst = false; this.ended = false; this.phase = 'run'; this.c = 0; this.spar = null;
    this.hots = w.hots;
    if (!this.live) for (const p of [...this.local.players]) if (p.id !== this.meId) R.part(this.local, p.id);
    if (this.humans === 0) this.addBots();
    run.frozen = this.now < w.t0;
    this.hooks.onRound?.(this, first);
  }
  slot(i) { const a = i * 2.4 + 0.6; return i === 0 ? [0, 0] : [Math.cos(a) * 1.6, Math.sin(a) * 1.6]; }

  addBots() {
    const r = rng(hash(this.world.course, 9));
    const looks = r.shuffle([0, 1, 2, 3, 4, 5, 6, 7].filter(i => i !== this.look));
    // Offline, rivals hold real seats. Alone in a live room they are sparring partners kept on this side.
    this.spar = this.live ? this.mirror() : null;
    const ref = this.spar ?? this.local;
    for (let i = 0; i < this.rivals; i++) {
      const id = BOT0 + i, look = looks[i];
      R.join(ref, id, this.now);
      const tr = this.run.add({ id, name: RIVALS[look], look, bot: true, offset: this.slot(i + 1) });
      const bot = new Bot(this.run, tr, { skill: T.botSkill[i % 3] + r.range(-0.04, 0.04), seed: hash(this.world.course, i), pace: T.botPace, greed: 0.4 });
      bot.lag = T.botLag; bot.dawdle = true; bot.aim = this.level.par * T.botPar[i % 3] * r.range(0.95, 1.08);
      this.bots.push({ id, tr, bot, k: 0, m: 0, o: 0, c: 0 });
      this.names.set(id, tr.name);
    }
  }
  mirror() {
    const w = this.world, s = R.createCircle(1, w.t0, w.step);
    Object.assign(s, { t0: w.t0, ends: w.ends + 60000, round: w.round, n: w.n });
    R.join(s, this.meId, this.now); return s;
  }
  dropBots() {
    if (!this.bots.length) return;
    for (const b of this.bots) { b.tr.gone = true; this.run.travellers.splice(this.run.travellers.indexOf(b.tr), 1); }
    this.run.clouds = this.run.clouds.filter(c => !(c.owner >= BOT0));
    if (this.run.prize.taken >= BOT0) this.run.prize.taken = 0;
    this.bots = []; this.spar = null;
    this.emit('botsLeft');
  }

  // ---------- per step ----------
  wire(tr, st) {
    const s = (tr.charge >= 0 ? POSE.inhale : 0) | (tr.shift ? POSE.shift : 0) | (tr.stun > 0 ? POSE.stun : 0) | (tr.cough > 0 ? POSE.cough : 0) |
      (tr.lifted ? POSE.lifted : 0) | (Math.hypot(tr.vx, tr.vy) > 1 ? POSE.moving : 0);
    return { r: this.world.round, p: tr.p.map(q), f: ((Math.round(tr.face / (Math.PI * 2) * 64) % 64) + 64) % 64, s, g: Math.round(tr.progress * 1000),
      k: st.k, c: st.c && !(this.run.prize.taken >= BOT0 && st === this && this.live) ? 1 : 0, d: tr.done ? 1 : 0, m: st.m, o: Number.isInteger(st.o) ? st.o : 0, b: Math.min(C.bonusCap, tr.snacks * 5) };
  }
  state() { return this.wire(this.me, this); }
  get canSend() { return this.live && !this.adopting; }
  adoptState() { return { r: 0, p: [this.local.seed, clamp(Math.round(this.now - this.local.t0), 0, 600000), this.local.step], f: 0, s: 0, g: 0, k: this.k, c: 0, d: 0, m: this.m, o: 0, b: 0 }; }

  // Called with each sim event before it is cleared.
  observe(e) {
    const mine = e.who === this.me, st = mine ? this : this.bots.find(b => b.tr === e.who);
    if (!st) return;
    if (e.type === 'exhale') { st.k = Math.min(1e6, st.k + 1); this.urgent = true; }
    if (e.type === 'prize') { st.c = 1; this.urgent = true; }
    if (e.type === 'arrive') this.urgent = true;
    if (e.type === 'contact') { st.m = Math.min(1e6, st.m + 1); st.o = e.owner === 'me' ? this.meId : e.owner; }
  }

  step(dt, now) {
    this.now = now;
    const run = this.run, w = this.world;
    run.frozen = now < w.t0 && w.phase === 'run';
    if (this.ended) { for (const t of run.travellers) { t.input.x = t.input.y = 0; t.input.rip = false; } }
    else for (const b of this.bots) { b.bot.band(this.me); b.bot.update(dt); }
    // keep hazards on the shared clock
    const target = Math.max(0, (now - w.t0) / 1000);
    if (Math.abs(run.clock - target) > 0.25) run.clock = target;
    run.step(dt);
    run.hotbox = w.hot ? Math.max(0, (w.hot - now) / 1000) : 0;
    for (const e of run.events) if (!e.seen) { e.seen = true; this.observe(e); }
    this.refT = (this.refT ?? 0) - dt;
    if (this.refT <= 0 || this.urgent) {
      this.refT = 0.1;
      const ref = this.live ? this.spar : this.local;
      if (ref) {
        for (const b of this.bots) R.apply(ref, b.id, this.wire(b.tr, b), now);
        R.apply(ref, this.meId, this.state(), now);
        if (this.spar) this.mergeSpar();
      }
      if (!this.live) this.urgent = false;
    }
    if (!this.live) R.advance(this.local, now);
    if (this.adopting && now > this.adopting.until && this.lastView) this.goLive(this.lastView, this.liveId);
    this.sync(false);
    for (const p of this.peers.values()) this.follow(p, dt);
  }

  // Sparring partners can't write to the hub; their pie and placings stay local.
  mergeSpar() {
    const s = this.spar, run = this.run;
    s.ends = Math.max(s.ends, this.now + 5000); s.phase = 'run';
    if (s.pie >= BOT0 && !run.prize.taken && !this.world.pie) { run.prize.taken = s.pie; this.emit('pie', { id: s.pie, mine: false }); }
    for (const p of s.players) if (p.id >= BOT0 && p.place && !this.placed.has(p.id)) { this.placed.add(p.id); this.emit('placed', { id: p.id, place: p.place, mine: false }); }
  }

  // Standings including any local sparring partners.
  table() {
    const w = this.world;
    const rows = w.players.filter(p => p.on || p.place).map(p => ({ ...p, me: p.id === this.meId, name: this.nameOf(p.id), bot: !this.live && p.id !== this.meId }));
    const mine = rows.find(r => r.me); if (mine && !mine.place && w.phase === 'run') mine.g = Math.round(this.me.progress * 1000);
    for (const r of rows) { const tr = r.bot ? this.bots.find(b => b.id === r.id)?.tr : this.peers.get(r.id); if (tr && !r.place && w.phase === 'run') r.g = tr.g ?? Math.round(tr.progress * 1000); if (tr) r.look = tr.look; }
    if (mine) mine.look = this.look;
    if (this.spar) {
      for (const b of this.bots) { const p = this.spar.players.find(x => x.id === b.id); rows.push({ ...p, g: Math.round(b.tr.progress * 1000), name: b.tr.name, bot: true, look: b.tr.look, total: 0 }); }
      const fin = rows.filter(r => r.place).sort((a, b) => a.ms - b.ms); fin.forEach((r, i) => { r.place = i + 1; });
      if (w.phase === 'tally') for (const r of rows) r.pts = (r.place ? C.places[Math.min(r.place, 6) - 1] : Math.round(r.g / 1000 * C.dnf)) + r.b + r.sh * C.share + (this.run.prize.taken === r.id ? C.pie : 0);
    }
    return rows.sort((a, b) => (a.place || 99) - (b.place || 99) || b.g - a.g);
  }

  // ---------- live ----------
  // Returns a state to send first, if any.
  attach(view, id, now) {
    this.now = now;
    const others = view.players.filter(p => p.on && p.id !== id).length;
    const adopt = !this.live && others === 0 && view.round === 1 && this.local.phase === 'run' && !this.me.done;
    this.liveId = id;
    this.lastView = view;
    if (adopt) { this.adopting = { until: now + 2500, course: this.local.course }; return this.adoptState(); }
    this.goLive(view, id);
    return null;
  }
  goLive(view, id) {
    const same = `${view.course}:${view.step}:${view.n}` === this.roundKey;
    this.live = true; this.meId = id; this.world = view; this.adopting = null;
    if (same) {
      // carry on in the same round under a new seat number
      if (this.bots.length) {
        this.spar = this.mirror();
        if (this.run.prize.taken >= BOT0) this.spar.pie = this.run.prize.taken;
        for (const b of this.bots) { R.join(this.spar, b.id, this.now); b.o = 0; }
      }
      this.o = 0;
      this.placed = new Set([...this.placed].filter(x => x >= BOT0));
    }
    this.sync(false);
    if (this.humans > 0) this.dropBots();
  }
  update(view, members, now) {
    this.now = now; this.lastView = view;
    for (const m of members) if (m.seatId !== undefined) this.names.set(m.seatId, m.name);
    if (this.adopting) {
      if (view.course === this.adopting.course || now > this.adopting.until || view.players.length > 1) this.goLive(view, this.liveId);
      else return;
    }
    if (!this.live) return;
    this.world = view;
    this.sync(false);
    if (this.humans > 0 && this.bots.length) this.dropBots();
    const seen = new Set();
    for (const m of members) {
      if (m.seatId === this.meId || !m.online || !m.state || m.state.r !== view.round || m.state.p.length !== this.run.n) continue;
      seen.add(m.seatId);
      this.hear(m.seatId, m.state, m.name);
    }
    for (const [id, p] of this.peers) if (!seen.has(id)) { p.gone = true; this.peers.delete(id); }
  }
  hear(id, s, name) {
    let p = this.peers.get(id);
    const pos = s.p.map(v => v / 10);
    if (!p) {
      const col = this.entry(id)?.col ?? 0;
      p = { id, name, human: true, look: (this.look + 1 + col) % 8, n: pos.length, p: pos.slice(), to: pos, vx: 0, vy: 0, face: 0, charge: -1, shift: null, stun: 0, cough: 0, lift: 0, done: false, k: s.k, g: 0, buf: [] };
      this.peers.set(id, p);
    }
    p.buf.push({ t: this.now, p: pos }); if (p.buf.length > 6) p.buf.shift();
    p.to = pos; p.face = s.f / 64 * Math.PI * 2; p.g = s.g;
    const was = p.s ?? 0; p.s = s.s;
    p.charge = s.s & POSE.inhale ? Math.max(p.charge, 0) : -1;
    p.stun = s.s & POSE.stun ? 1 : 0; p.cough = s.s & POSE.cough ? 1 : 0; p.lift = s.s & POSE.lifted ? 1 : 0;
    if (s.s & POSE.shift && !(was & POSE.shift)) p.shift = { t: 0, dur: T.shiftSec, k: 2 };
    p.done = !!s.d; p.moving = !!(s.s & POSE.moving);
    if (s.k > p.k) { p.k = s.k; this.run.addCloud(pos, id, 0.8); this.run.emit('exhale', p, { grade: 'full', power: 0.7, p: pos }); this.run.events.at(-1).seen = true; }
    if (p.done && !p.cheered) { p.cheered = true; this.run.emit('arrive', p, {}); this.run.events.at(-1).seen = true; }
  }
  follow(p, dt) {
    // Render about 120 ms behind, between the two nearest samples.
    const t = this.now - 130, b = p.buf; if (!b.length) return;
    let i = b.length - 1; while (i > 0 && b[i - 1].t > t) i--;
    const A = b[Math.max(0, i - 1)], B = b[i], f = B.t > A.t ? clamp((t - A.t) / (B.t - A.t)) : 1;
    const ox = p.p[0], oy = p.p[1];
    for (let k = 0; k < p.n; k++) { const v = A.p[k] + (B.p[k] - A.p[k]) * f; p.p[k] += (v - p.p[k]) * (1 - Math.exp(-20 * dt)); if (Math.abs(v - p.p[k]) > 12) p.p[k] = v; }
    if (dt > 0) { const kk = 1 - Math.exp(-10 * dt); p.vx += ((p.p[0] - ox) / dt - p.vx) * kk; p.vy += ((p.p[1] - oy) / dt - p.vy) * kk; }
    if (p.charge >= 0) p.charge = Math.min(1.2, p.charge + dt);
    if (p.shift && (p.shift.t += dt) > p.shift.dur) p.shift = null;
  }
  // Lost the room: carry on alone from here on a local copy of the same round.
  detach(now) {
    this.adopting = null;
    if (!this.live) return;
    const w = this.world, old = this.meId;
    for (const p of this.peers.values()) p.gone = true;
    this.peers.clear();
    const L = this.local = R.createCircle(hash(w.course, 1), now, w.step);
    Object.assign(L, { round: w.round, course: w.course, n: w.n, t0: w.t0, ends: w.ends, phase: w.phase, heat: w.heat, hot: w.hot, hots: w.hots, arrived: 0 });
    this.meId = 1; R.join(L, 1, now);
    const mine = w.players.find(p => p.id === old), me = L.players[0];
    if (mine) Object.assign(me, { total: mine.total, wins: mine.wins, rounds: mine.rounds, g: mine.g, b: mine.b, pts: mine.pts, place: mine.place ? 1 : 0, ms: mine.ms });
    if (me.place) { L.arrived = 1; L.first = 1; }
    L.pie = w.pie === old ? 1 : 0;
    if (this.run.prize.taken) this.run.prize.taken = w.pie === old ? 1 : this.run.prize.taken;
    for (const b of this.bots) { const sp = this.spar?.players.find(p => p.id === b.id); const np = R.join(L, b.id, now); if (sp?.place) { np.place = ++L.arrived; np.ms = sp.ms; np.g = 1000; } }
    if (this.run.prize.taken >= BOT0) L.pie = this.run.prize.taken;
    this.spar = null; this.live = false; this.world = L; this.placed = new Set(L.players.filter(p => p.place).map(p => p.id)); this.sawFirst = !!L.first;
    this.run.clouds = this.run.clouds.filter(c => c.owner === 'me');
  }
}
