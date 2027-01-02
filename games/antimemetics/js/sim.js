// One scene in play: the script runner, the people in it, memory, and the hand-off to each kind of beat.
import { T, FEEL, DIFFICULTY } from './tuning.js';
import { clamp, dampAngle, wrap, rng, hash, approach } from './util.js';
import { flagsAt, applySet, test, withPick, perksOf, fatesOf } from './campaign.js';
import { BEATS } from './beats.js';

export const NO_INPUT = Object.freeze({ mx: 0, mz: 0, yaw: 0, act: false, actP: false, alt: false, altP: false, run: false, lanes: null, aim: null, assist: false });
const DISEMBODIED = new Set(['narr', 'file', 'victim', 'operator', 'rec', 'entity', 'hollow', 'hollowf', 'gua']);
export const isVoice = w => DISEMBODIED.has(w);
export const readTime = t => Math.max(T.lineMinS, 0.6 + t.length / T.readCharsPerS);
const HOLD = { wipe: T.wipeS, reveal: 1.6, show: 1.2, lift: 1.6, corrode: 1.6, glint: 0.8, enter: 0.5 };
const FX_HOLD = { black: 1.4, white: 1.2, fall: 1.6, gold: 1.2, splash: 0.8, uncanny: 1.2, shadow: 1, uv: 1, red: 0.8, orange: 0.8, quake: 0.8, green: 0.6 };
const DOWN = new Set(['fall', 'pinned', 'lie']);

export class Game {
  constructor(scene, L, o = {}) {
    this.scene = scene; this.L = L; this.o = scene.o || {};
    this.diff = DIFFICULTY[o.difficulty] || DIFFICULTY.normal;
    this.timerK = o.timer ?? 1; this.autoAct = !!o.autoAct; this.durOf = o.durOf || (() => 0); this.autoAdvance = o.autoAdvance ?? true;
    this.R = rng(hash(scene.key || scene.id) + (o.seed || 0));
    this.picks = o.picks || ''; this.flags = flagsAt(this.picks, scene.i ?? Infinity);
    this.t = 0; this.events = []; this.score = 0; this.stats = { found: 0, kept: 0, lost: 0, perfect: 0, right: 0, fails: 0, choices: 0 };
    this.perks = new Set(perksOf(this.flags).map(p => p.id));
    this.factLife = T.factLifeS * this.diff.window * (this.perks.has('anchor') ? T.perkAnchorK : 1);
    this.facts = []; this.notes = T.notesPerScene;
    // Where a wipe lies ahead, anything in mind is worth writing down.
    this.wipeAt = scene.beats.reduce((n, b, i) => (b.c === 'wipe' || b.k === 'forget' ? i : n), -1); this.doses = this.o.doses ?? 1;
    if (this.perks.has('funded') && this.doses > 0) this.doses++; this.dose = 0; this.cards = []; this.log = [];
    this.form = this.o.form || 'foot'; this.music = this.o.music || 'none';
    this.shown = new Set(); this.revealed = false; this.dark = false; this.eyes = 0; this.lift = 0; this.aid = 0;
    this.cast = {}; this.people = [];
    const st = L.spots.start || { x: 0, z: 0, a: Math.PI };
    this.p = this.person(scene.who, st); this.p.me = true;
    if (this.o.seated && !st.pose) this.p.pose = 'sit';
    if (this.form === 'fly') this.p.y = 0;
    this.seated = !!this.o.seated || !!L.seated || !!L.boat || !!L.seatedLook;
    for (const c of this.o.cast || []) { const [id, at] = c.split('@'); this.person(id, L.spots[at] || st); }
    for (const [id, at] of Object.entries(L.cast)) if (!this.cast[id]) this.person(id, L.spots[at] || st);
    this.follow = this.o.follow ? this.cast[this.o.follow] : null;
    this.stack = [{ list: scene.beats, i: 0 }];
    this.line = null; this.beat = null; this.wait = 0; this.done = false; this.failed = null; this.fails = 0; this.stop = 0; this.slow = 0;
    this.route = null; this.goal = null; this.buf = 0; this.idle = 0; this.focus = null; this.lookAt = null; this.partner = null;
    this.started = false; this.from = o.beat || 0; this.yaw = this.p.a;
  }
  emit(type, e = {}) { this.events.push({ type, ...e }); }
  add(n, why) { this.score += Math.round(n); if (why) this.emit('score', { n: Math.round(n), why }); }
  get ease() { return FEEL.adaptive ? 1 - Math.min(T.easeMax, this.fails * T.easePerFail) : 1; }
  get pressure() { return this.diff.pressure * this.ease / (this.fate || 1) * (this.aid > 0 ? 0.7 : 1) * (this.perks.has('company') ? T.perkCompanyK : 1); }
  get window() { return this.diff.window / this.ease * (this.fate || 1) * (this.aid > 0 ? 1.25 : 1) * (this.perks.has('resolve') ? T.perkResolveK : 1); }
  get index() { return this.stack[0].i; }
  // The exact place to come back to: the line being spoken, with whatever staging led into it.
  get bookmark() {
    if (!this.line || this.stack.length !== 1) return -1;
    const L = this.stack[0].list; let i = this.index - 1;
    while (i > 0 && (L[i - 1].c === 'look' || L[i - 1].c === 'anim' || L[i - 1].c === 'enter' || L[i - 1].c === 'move')) i--;
    return i;
  }
  get progress() { return this.done ? 1 : clamp(this.index / Math.max(1, this.scene.beats.length), 0, 1); }
  get mode() { return this.done ? 'done' : this.failed ? 'failed' : this.line ? 'talk' : this.beat ? this.beat.mode : 'wait'; }

  // ---------------------------------------------------------------- people
  person(id, s) {
    let c = this.cast[id];
    if (!c) { c = { id, x: 0, y: 0, z: 0, a: 0, vx: 0, vz: 0, speed: 0, pose: '', route: null, face: null, gone: false, ghost: false, up: 0 }; this.cast[id] = c; this.people.push(c); }
    this.place(c, s); c.gone = false; return c;
  }
  place(c, s) {
    c.x = s.x; c.z = s.z; c.y = (s.fy ?? this.L.ground(s.x, s.z)) + (s.up || 0); c.up = s.up || 0;
    c.a = s.a ?? (c === this.p || !this.p ? Math.PI : Math.atan2(this.p.x - s.x, this.p.z - s.z));
    c.pose = s.pose || ''; c.fixed = !!s.fixed || !!s.pose; c.route = null; c.vx = c.vz = c.speed = 0; c.at = s.name; c.hold = s.hold ?? c.hold;
    if (s.face) c.face = s.face;
  }
  get present() { return this.people.filter(c => !c.gone && !c.me); }
  target(name) {
    const c = this.cast[name];
    if (c && !c.gone) return { name, x: c.x, z: c.z, fy: c.y, y: DOWN.has(c.pose) ? 0.3 : c.pose === 'sit' ? 1.1 : 1.45, who: c, r: this.L.spots[c.at]?.r };
    return this.L.spots[name] || null;
  }
  walkTo(c, s, speed = T.npcWalkMps, then) {
    c.pose = ''; c.fixed = false; c.up = 0;
    c.route = s.direct ? [{ x: s.x, z: s.z }] : this.L.path(c.x, c.z, s.x, s.z);
    if (s.a !== undefined || s.pose) c.route[c.route.length - 1] = { x: s.x, z: s.z };
    c.pace = speed * this.L.speed; c.dest = s; c.then = then;
  }
  stepPerson(c, dt) {
    if (c.route?.length) {
      const w = c.route[0], dx = w.x - c.x, dz = w.z - c.z, d = Math.hypot(dx, dz), st = c.pace * dt;
      if (d <= st) {
        c.x = w.x; c.z = w.z; c.route.shift();
        if (!c.route.length) { const s = c.dest; c.route = null; c.speed = 0; if (s) { if (s.a !== undefined) c.a = s.a; c.pose = s.pose || ''; c.fixed = !!s.fixed || !!s.pose; c.at = s.name; } const f = c.then; c.then = null; f?.(); }
      } else { c.x += dx / d * st; c.z += dz / d * st; c.a = dampAngle(c.a, Math.atan2(dx, dz), 8, dt); c.speed = c.pace; }
      c.y = this.L.ground(c.x, c.z);
      return;
    }
    if (c.driven) return;
    c.speed = 0;
    if (c.me || c.gone || c.fixed || DOWN.has(c.pose) || c.pose === 'puppet') return;
    const f = c.face && this.cast[c.face] && !this.cast[c.face].gone ? this.cast[c.face] : this.p;
    if (Math.hypot(f.x - c.x, f.z - c.z) < 14 * this.L.scale || c.pose === 'aim') c.a = dampAngle(c.a, Math.atan2(f.x - c.x, f.z - c.z), 4, dt);
  }
  stepFollow(dt) {
    const c = this.follow, p = this.p; if (!c || c.gone || c.driven || DOWN.has(c.pose)) return;
    const lead = this.beat?.lead;
    if (lead) {
      // walk ahead of the player along the way to the goal
      const d = Math.hypot(c.x - p.x, c.z - p.z), left = Math.hypot(lead.x - c.x, lead.z - c.z);
      if (left < 1.5) { c.route = null; return; }
      if (d > T.leadAheadM && left < Math.hypot(lead.x - p.x, lead.z - p.z)) { c.route = null; return; }
      if (!c.route) this.walkTo(c, { x: lead.x, z: lead.z }, T.walkMps * 1.05);
      c.pace = (d < 2 ? T.walkMps * 1.4 : T.walkMps * 1.05) * this.L.speed;
      return;
    }
    const d = Math.hypot(c.x - p.x, c.z - p.z);
    c.re = (c.re || 0) - dt;
    if (d > T.followGapM + 0.8 && c.re <= 0) { c.re = 0.5; this.walkTo(c, { x: p.x, z: p.z }, d > 6 ? T.runMps : T.walkMps); }
    else if (d < T.followGapM) c.route = null;
    if (d > 30) { const s = this.L.stand(p.x - Math.sin(p.a) * 1.5, p.z - Math.cos(p.a) * 1.5); this.place(c, s); }
  }

  // ---------------------------------------------------------------- the player on foot
  steer(dt, I, speed, o = {}) {
    const p = this.p, k = this.L.speed;
    let mx = I.mx, mz = I.mz; const m = Math.hypot(mx, mz);
    let wx = 0, wz = 0;
    if (m > 0.05) {
      this.route = null; this.goal = null;
      const n = m > 1 ? 1 / m : 1, s = Math.sin(I.yaw), c = Math.cos(I.yaw);
      // forward is (sin, cos) of the camera yaw; screen right is (-cos, sin)
      wx = (s * mz - c * mx) * n; wz = (c * mz + s * mx) * n;
    } else if (this.route?.length) {
      const w = this.route[0], dx = w.x - p.x, dz = w.z - p.z, d = Math.hypot(dx, dz);
      if (d < 0.2 * this.L.scale) { this.route.shift(); if (!this.route.length) this.route = null; }
      else { wx = dx / d; wz = dz / d; }
      this.stuck = (this.stuck || 0) + (p.speed < 0.2 * k ? dt : -dt); this.stuck = Math.max(0, this.stuck);
      if (this.stuck > 1.5) { this.route = null; this.stuck = 0; }
    }
    const sp = speed * k * (o.mult ?? 1);
    const tx = wx * sp, tz = wz * sp, moving = wx || wz;
    const rate = sp / (moving ? T.accelS : T.stopS) * dt;
    p.vx = approach(p.vx, tx, Math.max(rate, 0.01)); p.vz = approach(p.vz, tz, Math.max(rate, 0.01));
    const ox = p.x, oz = p.z;
    if (Math.abs(p.vx) + Math.abs(p.vz) > 1e-4) this.L.move(p, p.vx * dt, p.vz * dt);
    p.speed = dt > 0 ? Math.hypot(p.x - ox, p.z - oz) / dt : 0;
    if (moving) { p.a = dampAngle(p.a, Math.atan2(wx, wz), T.turnRate, dt); this.idle = 0; if (p.pose && !o.keepPose) p.pose = ''; }
    if (!o.ghost) for (const c of this.people) {
      if (c.me || c.gone || DOWN.has(c.pose) || c.driven) continue;
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), r = 0.55 * this.L.scale;
      if (d < r && d > 1e-4) this.L.move(p, dx / d * (r - d), dz / d * (r - d));
    }
    return !!moving;
  }
  halt() { this.p.vx = this.p.vz = this.p.speed = 0; this.route = null; this.goal = null; }
  goTo(x, z, goal = null) { this.route = this.L.path(this.p.x, this.p.z, x, z); this.goal = goal; this.stuck = 0; }
  dist(s) { return Math.hypot(s.x - this.p.x, s.z - this.p.z); }
  faceTo(c, s) { if (!c.fixed || c.me && !this.seated) c.a = Math.atan2(s.x - c.x, s.z - c.z); }

  // ---------------------------------------------------------------- memory
  learn(text, fragile) {
    if (!text) return;
    const f = { text, life: fragile ? this.factLife : Infinity, kept: false, lost: false, fragile: !!fragile };
    this.facts.push(f); this.emit('fact', { f }); return f;
  }
  get mind() { return this.facts.filter(f => !f.lost); }
  atRisk(f) { return !f.kept && !f.lost && (f.fragile || this.index <= this.wipeAt); }
  write(f) {
    if (!f || f.kept || f.lost) return false;
    if (this.notes <= 0) { this.emit('deny', { why: 'No room left on the page' }); return false; }
    this.notes--; f.kept = true; f.life = Infinity; this.stats.kept++; this.add(100, 'Written down'); this.emit('note', { f }); return true;
  }
  // Jot down whichever fact is closest to slipping away.
  jot() {
    const open = this.facts.filter(f => !f.kept && !f.lost).sort((a, b) => a.life - b.life);
    if (!open.length) { this.emit('deny', { why: 'Nothing new to write down' }); return false; }
    return this.write(open[0]);
  }
  takeDose(free) {
    if (!free) { if (this.doses <= 0) { this.emit('deny', { why: 'No mnestics left' }); return false; } this.doses--; }
    this.dose = this.doseMax = T.doseS * Math.max(1, this.window) * (this.perks.has('funded') ? T.perkFundedK : 1);
    for (const f of this.facts) if (!f.lost && !f.kept && f.fragile) f.life = this.factLife;
    this.emit('dose'); return true;
  }
  wipe() {
    let n = 0; for (const f of this.facts) if (!f.kept && !f.lost) { f.lost = true; n++; }
    this.stats.lost += n; this.dose = 0; return n;
  }
  stepMemory(dt) {
    if (this.dose > 0) { this.dose = Math.max(0, this.dose - dt); if (!this.dose) this.emit('doseEnd'); }
    if (!this.beat || this.beat.mode !== 'walk' || this.dose > 0) return;
    for (const f of this.facts) if (!f.lost && !f.kept && f.fragile) { f.life -= dt * Math.min(1.2, this.diff.pressure); if (f.life <= 0) { f.lost = true; this.stats.lost++; this.emit('forgot', { f }); } }
  }

  // ---------------------------------------------------------------- script
  begin() {
    this.started = true;
    if (this.from > 0) { this.skipTo(this.from); this.emit('resumed'); }
    else if (FEEL.establish && this.L.cams.open && !this.noIntro) { this.wait = T.establishS; this.intro = true; this.emit('intro'); }
    if (!this.wait) this.next();
  }
  // Fast-forward staging up to a saved beat.
  skipTo(n) {
    const top = this.stack[0]; this.quiet = true;
    while (top.i < Math.min(n, top.list.length)) {
      const b = top.list[top.i++];
      if (b.if && !test(b.if, this.flags)) continue;
      if (b.c) this.command(b);
      else if (b.card) this.cards.push(b);
      else if (b.k === 'choice') {
        const i = this.picks.charCodeAt(b.n) - 49, it = b.items[i];
        if (it) { if (it.set) applySet(this.flags, it.set); for (const x of it.beats) if (x.c && test(x.if, this.flags)) this.command(x); }
      } else if (b.k) BEATS[b.k]?.skip?.(this, b);
    }
    this.quiet = false; this.wait = 0; this.events.length = 0;
  }
  next() {
    while (!this.done) {
      const fr = this.stack[this.stack.length - 1];
      if (fr.i >= fr.list.length) {
        if (this.stack.length === 1) { this.finish(); return; }
        this.stack.pop(); if (fr.then) { fr.then(); if (this.beat || this.line || this.wait > 0) return; }
        continue;
      }
      const b = fr.list[fr.i++];
      if (b.if && !test(b.if, this.flags)) continue;
      if (b.w) {
        // warn of what an earlier choice is about to change, while there is time to read it
        if (this.stack.length === 1) { const nx = fr.list.slice(fr.i).find(x => (x.w || x.k) && test(x.if, this.flags)); if (nx?.k) this.foretell(fatesOf(this.flags, this.scene.key).filter(x => x.beat === nx.k)); }
        this.say(b); return;
      }
      if (b.card) { if (!this.cards.includes(b)) { this.cards.push(b); this.emit('card', { b }); } continue; }
      if (b.c) { const h = this.command(b); if (h > 0) { this.wait = h; return; } continue; }
      if (b.k) {
        if (this.stack.length === 1) this.emit('checkpoint', { i: fr.i - 1 });
        this.start(b); if (this.beat) return;
      }
    }
  }
  run(list, then) { this.stack.push({ list, i: 0, then }); this.next(); }
  say(b) {
    const d = this.durOf(b.id) || 0;
    this.line = { b, t: 0, dur: d || readTime(b.t), voiced: !!d, thought: !!b.th };
    this.log.push(b); if (this.log.length > 60) this.log.shift();
    const c = this.cast[b.w];
    if (c && !c.gone) {
      if (!c.me) this.partner = c;
      else if (!this.partner || this.partner.gone) this.partner = this.nearestPerson();
      // turn to face whoever is being spoken to
      const other = c.me ? this.partner : this.p;
      if (other && c.me && !this.seated && !c.pose && this.form === 'foot' && this.dist(other) < 8) c.turnTo = Math.atan2(other.x - c.x, other.z - c.z);
    }
    this.emit('line', { b, line: this.line });
  }
  nearestPerson() { let best = null, bd = 12 * this.L.scale; for (const c of this.present) { const d = this.dist(c); if (d < bd && !DOWN.has(c.pose)) { bd = d; best = c; } } return best; }
  advance(force) {
    if (this.wait > 0 && this.intro) { this.wait = 0; this.intro = false; this.next(); return; }
    if (!this.line || (!force && this.line.t + (this.line.heldT || 0) < T.skipGuardS)) return;
    this.emit('lineEnd', { b: this.line.b }); this.line = null; this.lookAt = null; this.next();
  }
  // Skip ahead to the next thing the player must do.
  skipTalk() {
    let n = 0;
    while (!this.done && !this.beat && n++ < 400) {
      if (this.line) this.advance(true); else if (this.wait > 0) { this.wait = 0; this.intro = false; this.next(); } else break;
    }
    this.emit('skipped');
  }
  command({ c, a }) {
    const [x, y] = a, who = this.cast[x];
    let hold = HOLD[c] || 0;
    switch (c) {
      case 'enter': {
        let s = this.L.spots[y];
        if (x === this.p.id) break;
        if (y === 'behindyou' || !s) {
          const back = y === 'behindyou' ? Math.PI : 0, d = y === 'behindyou' ? 2.2 : 2.5;
          s = this.L.stand(this.p.x + Math.sin(this.p.a + back) * d, this.p.z + Math.cos(this.p.a + back) * d);
        }
        const n = this.person(x, s); n.ghost = false; n.driven = false; this.partner = n;
        if (s.to && this.L.spots[s.to]) this.walkTo(n, this.L.spots[s.to], s.pace || T.npcWalkMps);
        else if (y === 'behindyou' && !this.quiet) this.p.turnTo = Math.atan2(n.x - this.p.x, n.z - this.p.z);
        break;
      }
      case 'move': if (who && this.L.spots[y]) { if (this.quiet) this.place(who, this.L.spots[y]); else this.walkTo(who, this.L.spots[y], this.L.spots[y].pace); } break;
      case 'exit': if (who) {
        const out = this.L.spots.exitFor;
        if (this.quiet) who.gone = true;
        else if (out) this.walkTo(who, out, T.npcWalkMps, () => { who.gone = true; });
        else if (who.route) who.then = () => { who.gone = true; };
        else who.gone = true;
        if (this.partner === who) this.partner = null;
      } break;
      case 'anim': if (who) {
        if (x && (y === 'aim' || y === 'fall' || y === 'pinned' || y === 'puppet' || y === 'attack')) { if (who.route && who.dest) this.place(who, who.dest); who.pose = y; who.fixed = y !== 'aim' && y !== 'attack'; }
        else if (y === 'idle') { who.pose = ''; who.fixed = false; }
        if (y === 'aim') who.hold = 'pistol'; else if (y === 'idle' && who.hold === 'pistol') who.hold = null;
        if (y === 'fall') hold = 0.9;
      } break;
      case 'look': this.lookAt = x; if (this.L.spots[x]?.show) this.shown.add(this.L.spots[x].show); break;
      case 'wipe': this.wipe(); break;
      case 'ghost': if (who) who.ghost = true; break;
      case 'music': this.music = x; break;
      case 'reveal': this.revealed = true; break;
      case 'show': this.shown.add(x); break;
      case 'lift': this.lift = 1; this.shown.add('lift'); break;
      case 'aim': this.p.hold = 'pistol'; this.p.pose = 'aim'; break;
      case 'fx': hold = FX_HOLD[x] || 0; if (x === 'black') this.dark = true; if (x === 'fall') { this.p.pose = 'lie'; this.shown.add('fall'); } if (x === 'uncanny') this.shown.add('uncanny'); break;
      case 'corrode': this.shown.add('corrode'); break;
    }
    if (this.quiet) { if (c === 'enter' && who === undefined) { const n = this.cast[x]; if (n?.route) this.place(n, n.dest); } return 0; }
    this.emit('cmd', { c, a });
    return hold;
  }

  // ---------------------------------------------------------------- beats
  start(b, again) {
    const def = BEATS[b.k];
    if (!def) throw new Error('unknown beat ' + b.k);
    this.halt(); this.p.turnTo = undefined; this.idle = 0; this.buf = 0;
    if (!again) { this.fails = 0; this.snap = this.people.map(c => ({ ...c })); }
    const beat = this.beat = { b, k: b.k, def, t: 0, mode: def.mode || 'act', goal: b.g || '', prog: 0 };
    const fates = fatesOf(this.flags, this.scene.key).filter(x => x.beat === b.k);
    this.fate = clamp(fates.reduce((k, x) => k * x.k, 1), T.fateMin, T.fateMax);
    def.init?.(this, beat);
    if (beat.mode === 'walk' && beat.seated) beat.mode = 'look';
    else if (beat.mode === 'walk' || beat.mode === 'run') { if (this.seated && !this.L.boat) { this.seated = false; if (this.p.pose === 'sit') { this.p.pose = ''; this.p.fixed = false; } } }
    if (this.beat === beat) { this.emit('beat', { beat }); if (!again) this.foretell(fates); }
  }
  foretell(fates) { if (fates.length && this.told !== fates[0]) { this.told = fates[0]; this.emit('fate', { fates }); } }
  // Leave the current beat to play some lines, then come back to it.
  interject(list, then) {
    const beat = this.beat; if (!list?.length) { then?.(); return; }
    this.beat = null; this.halt();
    this.run(list, () => { this.beat = beat; beat.resume = 0.3; this.emit('beat', { beat, back: true }); then?.(); });
  }
  complete(points = 100) {
    const beat = this.beat; if (!beat) return;
    this.beat = null; this.halt(); this.eyes = 0;
    beat.def.end?.(this, beat); this.fate = 1;
    if (points) this.add(points);
    this.emit('beatEnd', { beat });
    this.wait = beat.after ?? 0.25;
  }
  fail(why) {
    if (this.failed || !this.beat) return;
    this.failed = why; this.failT = 0; this.fails++; this.stats.fails++; this.halt();
    this.emit('fail', { why });
  }
  retry() {
    const b = this.beat.b; this.failed = null; this.beat.def.end?.(this, this.beat, true); this.beat = null; this.eyes = 0;
    for (const s of this.snap) Object.assign(this.cast[s.id], s, { route: null, then: null });
    for (const c of this.people) if (!this.snap.some(s => s.id === c.id)) c.gone = true;
    this.emit('retry'); this.start(b, true);
  }
  skipBeat() { if (!this.beat) return; if (this.failed) this.retry(); const beat = this.beat; if (beat.def.auto) beat.def.auto(this, beat); else { beat.def.skip?.(this, beat.b); this.complete(0); } }
  finish() {
    if (this.done) return;
    this.done = true; this.halt();
    const left = this.facts.filter(f => !f.lost && !f.kept).length; this.stats.kept += left; this.add(left * 40);
    this.emit('done');
  }
  choose(i) { if (this.beat?.def.choose && !this.failed) return this.beat.def.choose(this, this.beat, i); return false; }
  pick(b, i) {
    const it = b.items[i];
    this.picks = withPick(this.picks, b.n, i);
    if (it.set) applySet(this.flags, it.set);
    this.stats.choices++;
    const had = this.perks; this.perks = new Set(perksOf(this.flags).map(p => p.id));
    this.emit('chose', { b, i, it, gained: [...this.perks].filter(p => !had.has(p)) });
  }
  // Click or tap on a thing in the world.
  touch(target) { if (this.beat && !this.failed) this.beat.def.touch?.(this, this.beat, target); }
  assist() { this.aid = T.aidS; for (const f of this.facts) if (!f.lost && f.fragile && !f.kept) f.life = this.factLife; if (this.beat?.hp !== undefined) this.beat.hp = Math.min(T.hpMax, this.beat.hp + 30); this.emit('aid'); }

  // A colleague in the same scene found something. Clues are numbered through the scene.
  clueId(t) { const B = this.beat; return B?.k === 'find' ? this.scene.beats.filter(b => b.k === 'find').indexOf(B.b) * 8 + B.targets.indexOf(t) : -1; }
  share(id) {
    (this.shared ||= new Set()).add(id);
    const B = this.beat; if (B?.k !== 'find') return null;
    const t = B.targets.find(t => !t.done && this.clueId(t) === id); if (!t) return null;
    t.shared = true; t.noticed = true; return t;
  }
  // The lines most likely to be heard next, so their audio can be ready.
  upcoming(n = 3) {
    const out = [];
    const scan = (list, i) => { for (; i < list.length && out.length < n; i++) { const b = list[i]; if (b.w) out.push(b.id); else if (b.items) { for (const it of b.items) { const l = it.beats.find(x => x.w); if (l) out.push(l.id); } return; } } };
    for (let k = this.stack.length - 1; k >= 0 && out.length < n; k--) scan(this.stack[k].list, this.stack[k].i);
    return out;
  }

  clearInput() { this.buf = 0; }

  step(dt, I = NO_INPUT) {
    if (!this.started) this.begin();
    if (this.stop > 0) { this.stop -= dt; if (I.actP) this.buf = T.strikeBufferS; return; }
    if (this.slow > 0) { this.slow -= dt; dt *= T.slowMoScale; }
    this.t += dt; this.aid = Math.max(0, this.aid - dt); this.buf = Math.max(0, this.buf - dt);
    if (I.yaw !== undefined && I !== NO_INPUT) this.yaw = I.yaw;
    this.stepFollow(dt);
    for (const c of this.people) if (!c.me) this.stepPerson(c, dt);
    if (this.p.turnTo !== undefined) { this.p.a = dampAngle(this.p.a, this.p.turnTo, 6, dt); if (Math.abs(wrap(this.p.turnTo - this.p.a)) < 0.02) this.p.turnTo = undefined; }
    if (this.done) return;
    if (this.failed) { this.failT += dt; if (this.failT > T.retryS || (I.actP && this.failT > 0.6)) this.retry(); return; }
    if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) { this.wait = 0; this.intro = false; this.next(); } return; }
    if (this.line) {
      const l = this.line; if (!l.held) l.t += dt; else l.heldT = (l.heldT || 0) + dt;
      if (I.actP) { this.advance(); return; }
      if ((this.autoAdvance || l.voiced) && l.t > l.dur + T.lineGapS) this.advance(true);
      return;
    }
    const beat = this.beat;
    if (!beat) { this.next(); return; }
    beat.t += dt; this.idle += dt;
    if (beat.resume > 0) { beat.resume -= dt; I = { ...NO_INPUT, yaw: I.yaw }; }
    this.stepMemory(dt);
    beat.def.step?.(this, beat, dt, I);
  }
  hitStop(s = T.hitStopS) { if (FEEL.hitStop) this.stop = s; }
  slowMo(s = T.slowMoS) { if (FEEL.slowMo) this.slow = s; }
}
