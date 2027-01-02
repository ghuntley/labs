// One scene in play: the story runner, bodies on the ground and the jump itself.
// Deterministic for a given seed and input, and free of any drawing.
import { T, FEEL, DIFFICULTY } from './tuning.js';
import { level, hasSet, setName } from './sets.js';
import { floorY } from './level.js';
import { clamp, approach, rng, hashStr } from './util.js';
import { TASKS } from './tasks.js';
import { davyBody, itemOf } from './cast.js';

export const NO_INPUT = Object.freeze({ mx: 0, my: 0, jump: false, aim: null, act: false, actHeld: false, recall: false, recallP: false, site: -1 });

// Destinations the script names that are not places of their own.
const ALIAS = { yard: ['house', 'oak'], ceiling: ['library', 'ceiling'], cart: ['tarmac', 'cart'], lumber: ['lumber', 'start'] };
const SET_FOR = { Heliopolis: 'flight' };
const LOOK_FOR = { vault: 'lit', clinic: 'lit', cabin: 'dim', bank: 'day', office: 'day', museum: 'day', chapel: 'day', terminal: 'day', sky: 'night', stage: 'night', theater: 'night', train: 'night', times: 'night' };
export const setOf = sc => SET_FOR[sc.title] || sc.set;

export class Game {
  // o: { ch, next (set of the following scene), difficulty, auto, dur(line), hold(line), manual, seed, from }
  constructor(scene, o = {}) {
    this.scene = scene; this.o = o; this.ch = o.ch || 1;
    this.diff = DIFFICULTY[o.difficulty] || DIFFICULTY.normal;
    this.r = rng(o.seed ?? hashStr(scene.title + this.ch));
    this.home = level(setOf(scene)); this.L = this.home; this.look = scene.look || 'day'; this.homeLook = this.look;
    this.events = []; this.t = 0; this.score = 0; this.stats = { jumps: 0, perfect: 0, tasks: 0, saves: 0, chain: 0, fails: 0 };
    this.notes = []; this.auto = o.auto ?? true; this.done = false; this.loading = false;
    this.actors = []; this.items = []; this.props = [];
    this.stack = [{ body: scene.steps, i: 0 }]; this.talk = null; this.ask = null; this.task = null; this.visit = null; this.cue = null; this.cues = []; this.wait = 0;
    this.buf = null; this.chain = 0; this.chainT = 0; this.known = new Set(); this.fails = {}; this.aid = 0; this.started = false;
    const m = this.L.place(scene.at);
    this.p = this.body('davy', m, { body: davyBody(this.ch, this.L.id, scene.title), me: true });
    this.pose(this.p, scene.pose, m);
    if (scene.carry) this.p.carry = { id: scene.carry, ...itemOf(scene.carry), keep: true };
    this.shield = !!scene.shield; this.fire = !!scene.fire && !scene.steps.some(s => s.k === 'use' && s.at === 'fire');
    // Davy only learns to jump where he looks in the third chapter.
    this.canHop = o.hop ?? (this.ch > 3 || (this.ch === 3 && !['Washington Square', 'Experiments', 'Eighty-six floors up'].includes(scene.title)));
    this.remember(this.p);
    if (o.from > 0) this.skipTo(o.from);
  }

  emit(type, e = {}) { if (!this.mute) this.events.push({ type, ...e }); }
  add(n, label) { this.score += Math.round(n); if (label) this.emit('score', { n: Math.round(n), label }); }
  get k() { const f = this.fails[this.si] || 0; return this.diff.k * (FEEL.ease ? 1 - Math.min(T.easeMax, Math.max(0, f - T.easeAfter + 1) * T.easeStep) : 1); }
  get safe() { return !!this.diff.safe || !!this.god; }
  get si() { return Math.max(0, this.stack[0].i - 1); }
  get progress() { return this.done ? 1 : clamp((this.si + (this.task ? this.task.progress : 0)) / Math.max(1, this.scene.steps.length), 0, 1); }
  get mode() { return this.done ? 'done' : this.visit ? 'visit' : this.ask ? 'choice' : this.talk ? 'talk' : this.task ? (this.task.lost ? 'lost' : 'play') : 'wait'; }
  get bookmark() { return this.si; }

  // ------------------------------------------------------------ bodies
  body(who, m, o = {}) {
    const f = m.air ? null : this.L.floorAt(m.x, m.y, 0.6, 1);
    return { who, x: m.x, y: f ? floorY(f, m.x) : m.y, z: 0, f, vx: 0, vy: 0, face: m.face || 1, ground: !!f, air: 0, cd: 0, pose: '', mark: m, act: '', actT: 0, carry: null, hidden: false, speed: 0, ...o };
  }
  pose(a, pose, m = a.mark) {
    a.pose = pose === 'follow' ? '' : pose || ''; a.follow = pose === 'follow' || a.follow;
    if (pose === 'sit' || pose === 'lie') { a.z = m?.z ?? -0.4; a.lift = pose === 'sit' ? m?.seat ?? 0 : m?.bed ?? 0; if (m?.face !== undefined) a.face = m.face;
      // sitting on a bed means lying back on it, feet toward the footboard
      if (pose === 'sit' && m?.bed) { a.lift = m.bed; a.face = -(m.face || -1); }
    }
    else { a.z = a.me ? 0 : a.z || -0.5; a.lift = 0; }
  }
  stand(a) { if (a.pose) { a.pose = ''; a.lift = 0; a.z = a.me ? 0 : -0.5; if (!a.face) a.face = 1; } }
  actor(who) { return who === 'davy' || who === 'N' ? this.p : this.actors.find(a => a.who === who && !a.hidden) || null; }
  cast(who, at, pose) {
    let a = this.actors.find(q => q.who === who);
    const m = typeof at === 'string' ? this.L.place(at, this.p) : at;
    if (a) { this.actors.splice(this.actors.indexOf(a), 1); }
    a = this.body(who, m, { z: -0.5 - (this.actors.length % 3) * 0.25 });
    a.face = this.p.x < a.x ? -1 : 1;
    // nobody stands inside Davy
    if (!m.seat && !m.bed && !m.air && Math.abs(a.x - this.p.x) < 0.9 && Math.abs(a.y - this.p.y) < 1) this.nudge(a, this.p.x + (a.x >= this.p.x ? 1.4 : -1.4));
    this.pose(a, pose, m); this.actors.push(a); this.emit('cast', { a });
    return a;
  }
  nudge(a, x) {
    const [l, r] = this.L.span(a.x, a.y); let nx = clamp(x, l, r);
    if (Math.abs(nx - this.p.x) < 0.8) nx = clamp(this.p.x - (x - this.p.x), l, r);
    const f = this.L.floorAt(nx, a.y, 1, 1); if (f) this.put(a, nx, floorY(f, nx));
  }
  put(a, x, y) { a.x = x; const f = this.L.floorAt(x, y, 0.6, 0.6); a.f = f; a.y = f ? floorY(f, x) : y; a.ground = !!f; a.vx = a.vy = 0; a.air = 0; a.speed = 0; }

  // Move a body along the ground, or let it fall.
  move(a, mx, top, dt, prefer = 0) {
    const L = this.L, want = mx * top;
    const rate = !a.ground ? top / T.accelS * T.airControl : !mx ? top / T.stopS : top / T.accelS * (want * a.vx < 0 ? T.turnBoost : 1);
    if (a.ground || mx) a.vx = approach(a.vx, want, rate * dt);
    if (Math.abs(mx) > 0.1) a.face = Math.sign(mx);
    let nx = clamp(a.x + a.vx * dt, L.x0 + 0.2, L.x1 - 0.2);
    if (a.free) nx = a.x + a.vx * dt;
    if (nx !== a.x + a.vx * dt) a.vx = 0;
    const w = L.blocked(a.x, nx, a.y); if (w) { nx = a.x; a.vx = 0; }
    if (a.ground) {
      const f = L.stepTo(a.x, a.y, nx, a.f, prefer);
      if (f) { a.x = nx; a.f = f; a.y = floorY(f, nx); }
      else if (a.ledge !== false && !a.me) { a.vx = 0; }
      else { a.x = nx; a.ground = false; a.f = null; a.air = 0; a.vy = 0; a.from = { x: a.x - a.vx * dt, y: a.y }; }
    } else {
      a.x = nx; a.air += dt; a.vy = Math.max(-T.fallCapMps, a.vy - T.gravity * dt);
      const ny = a.y + a.vy * dt, f = a.ghost ? null : L.floorAt(a.x, a.y, 0.05, a.y - ny + 0.01);
      if (f) { const drop = (a.from?.y ?? a.y) - floorY(f, a.x); a.y = floorY(f, a.x); a.f = f; a.ground = true; a.vy = 0; a.air = 0; if (a.me) this.landed(drop); }
      else a.y = ny;
    }
    a.speed = Math.abs(a.vx);
  }
  landed(drop) {
    this.emit('land', { drop });
    if (this.task?.onLand?.(drop)) return;
    if (drop > T.safeFallM) this.rescue();
  }
  // Instinct takes over before a hard landing.
  rescue() {
    const s = this.p.safe || this.L.place(this.L.home);
    if (this.task?.onFall?.()) return;
    this.blink(this.p, s.x, s.y, { kind: 'instinct' });
  }
  walkTo(a, x, top, dt, prefer = 0) {
    const d = x - a.x;
    if (Math.abs(d) < 0.08) { this.move(a, 0, top, dt); return true; }
    this.move(a, clamp(d * 3, -1, 1), top, dt, prefer); return false;
  }

  // ------------------------------------------------------------ jumping
  get range() { return (this.task?.range || T.jumpRangeM) * (this.aid > 0 ? 1.25 : 1); }
  remember(a) { if (a.f) this.known.add(a.f.room ?? 'f' + a.f.i); }
  knows(f) { return !!f && (this.L.familiar || this.known.has(f.room ?? 'f' + f.i)); }
  get blind() { return !!this.L.familiar && !this.task?.strict; }
  // Why a jump cannot be made, or '' if it can.
  refuse(x, y, o = {}) {
    const p = this.p, d = Math.hypot(x - p.x, y - p.y), t = this.task;
    if (t?.noJump) return t.why || 'Not now';
    if (d < T.minJumpM && !o.force) return 'Too close';
    if (t?.rise && y - p.y > t.rise) return 'Too high at once. Go in stages';
    if (o.known) return d > Math.max(T.knownM, this.range) ? 'Too far' : '';
    if (t?.only) return 'Jump to the marked spot';
    if (d > this.range + 0.01) return 'Too far';
    const f = this.L.floorAt(x, y, 0.3, 0.3);
    if (!o.blind && !this.L.sight(p.x, p.y, x, y) && !(this.knows(f) && !t?.strict)) return 'Out of sight';
    return '';
  }
  // Resolve an aimed point into a landing, pulled toward goals.
  target(x, y) {
    const t = this.task;
    if (t?.aim) { const r = t.aim(x, y); if (r) return r; }
    if (FEEL.magnet && t) {
      let best = null, bd = T.magnetM;
      for (const g of t.goals()) { const q = g.land || g, d = Math.hypot(q.x - x, q.y + 0.8 - y); if (d < bd && !g.noLand) { bd = d; best = g; } }
      if (best) { const q = best.land || best, why = this.refuse(q.x, q.y, { known: this.opens(q, best), force: true }); if (!why) return { x: q.x, y: q.y, why, goal: best }; }
    }
    const l = this.L.landing(clamp(x, this.L.x0 + 0.3, this.L.x1 - 0.3), y);
    if (!l) return { x, y, why: 'Nowhere to land' };
    return { x: l.x, y: l.y, why: this.refuse(l.x, l.y) };
  }
  // The jump a single button makes: toward the goal if there is one that way, else a hop.
  smart(mx, my) {
    const p = this.p, t = this.task, dir = Math.abs(mx) > 0.2 ? Math.sign(mx) : 0;
    if (t?.smart) { const r = t.smart(mx, my); if (r) return r; }
    if (t?.noJump) return { x: p.x, y: p.y, why: t.why || 'Not now' };
    if (FEEL.smart && t && Math.abs(my) < 0.5) {
      const gs = t.goals().filter(g => !g.noLand).sort((a, b) => this.dist(a) - this.dist(b));
      for (const g of gs.slice(0, 4)) {
        const q = g.land || g, d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < 2.2 || (dir && Math.sign(q.x - p.x) !== dir && Math.abs(q.x - p.x) > 1.5)) continue;
        if (!this.refuse(q.x, q.y, { known: this.opens(q, g) })) return { x: q.x, y: q.y, why: '', goal: g };
        if (!dir || Math.sign(q.x - p.x) === dir) { const hop = this.hopToward(q); if (hop) return hop; break; }
      }
    }
    const face = dir || p.face || 1;
    if (Math.abs(my) > 0.5) {
      let best = null, bs = Infinity;
      for (const n of this.L.nodes) {
        const dy = (n.y - p.y) * Math.sign(my), dx = n.x - p.x; if (dy < 1.5) continue;
        if (dir && dx * dir < -1) continue;
        const s = Math.abs(dx - dir * 4) + dy * 0.5;
        if (s < bs && !this.refuse(n.x, n.y)) { bs = s; best = n; }
      }
      if (best) return { x: best.x, y: best.y, why: '' };
      return { x: p.x, y: p.y, why: 'Nowhere to land that way' };
    }
    for (let d = Math.min(T.hopM, this.range); d >= 2; d -= 1) {
      const x = p.x + face * d; if (x < this.L.x0 + 0.3 || x > this.L.x1 - 0.3) continue;
      const l = this.L.landing(x, p.y + 0.5, 3);
      if (l && !this.refuse(l.x, l.y)) return { x: l.x, y: l.y, why: '' };
    }
    return { x: p.x + face * 3, y: p.y, why: 'No clear landing' };
  }
  // A goal that cannot be walked or hopped to in the usual way is open to a direct jump.
  opens(q, g) {
    if (g.known !== undefined) return g.known;
    const t = this.task; if (t.noJump || t.strict) return false;
    if (!this.refuse(q.x, q.y)) return false;
    if (Math.hypot(q.x - this.p.x, q.y - this.p.y) > T.knownM) return false;
    const key = `${Math.round(q.x)},${Math.round(q.y)},${this.p.f?.i},${this.L.id}`;
    t.shut ||= new Map();
    if (!t.shut.has(key)) t.shut.set(key, !this.L.route(this.p, q, { range: this.range }));
    return t.shut.get(key);
  }
  hopToward(q) {
    const r = this.L.route(this.p, q, { range: this.range, hasty: true, rise: this.task?.rise, blind: this.blind });
    if (!r) {
      // no seen route: close the distance along the ground
      const d = q.x - this.p.x, l = this.L.landing(this.p.x + Math.sign(d) * Math.min(Math.abs(d), this.range * 0.8), this.p.y + 0.5, 3);
      return l && !this.refuse(l.x, l.y) ? { x: l.x, y: l.y, why: '' } : null;
    }
    let best = null;
    for (const s of r) { if (Math.hypot(s.x - this.p.x, s.y - this.p.y) > 2.5 && !this.refuse(s.x, s.y)) best = s; else if (s.jump && best) break; }
    return best && { x: best.x, y: best.y, why: '' };
  }
  dist(q) { return Math.hypot(q.x - this.p.x, q.y - this.p.y); }
  near(q, r = T.reachM) { return Math.abs(q.x - this.p.x) <= r && Math.abs(q.y - this.p.y) <= T.goalLevelM; }

  blink(a, x, y, o = {}) {
    const from = { x: a.x, y: a.y, fall: -a.vy };
    this.stand(a);
    if (o.air) { a.x = x; a.y = y; a.f = null; a.ground = false; a.vx = a.vy = 0; a.air = 0; a.from = { x, y }; a.speed = 0; }
    else { this.put(a, x, y); if (a.me) a.safe = { x: a.x, y: a.y }; }
    if (Math.abs(x - from.x) > 0.5 && !o.keep) a.face = Math.sign(x - from.x);
    a.cd = T.jumpCooldownS;
    this.emit('jump', { a, from, to: { x: a.x, y: a.y }, kind: o.kind || 'hop', chain: this.chain });
    if (a.me) {
      this.stats.jumps++; this.remember(a);
      this.chain = this.chainT > 0 ? Math.min(T.chainMax, this.chain + 1) : 1; this.chainT = T.chainS;
      if (FEEL.chain && this.chain > 1) { this.stats.chain = Math.max(this.stats.chain, this.chain); this.add(5 * this.chain); }
      for (const f of this.actors) if (f.follow && !f.hidden && !f.held) this.beside(f, true);
    }
    return from;
  }
  beside(f, jump) {
    const [l, r] = this.L.span(this.p.x, this.p.y);
    let x = clamp(this.p.x - this.p.face * 1.2, l, r); if (Math.abs(x - this.p.x) < 0.6) x = clamp(this.p.x + this.p.face * 1.2, l, r);
    const fl = this.L.floorAt(x, this.p.y, 1, 1), y = fl ? floorY(fl, x) : this.p.y;
    if (jump) this.blink(f, x, y, { kind: 'carry' }); else this.put(f, x, y);
    f.face = this.p.face;
  }
  tryJump(q) {
    if (q.why) { this.emit('deny', { why: q.why, x: q.x, y: q.y }); return false; }
    if (this.task?.onJump?.(q) === false) return false;
    const from = this.blink(this.p, q.x, q.y, { air: q.air, kind: q.kind });
    this.task?.jumped?.(from, q);
    return true;
  }

  // ------------------------------------------------------------ other places
  // Where a destination in the script leads.
  dest(name, task) {
    if (!name) return null;
    if (name === 'yard' && task?.from) name = 'lumber';
    if (this.home.marks[name] || name.startsWith('near')) return { set: this.home.id, local: true, ...this.home.place(name, this.p), name: this.home.name };
    const [set, mark] = ALIAS[name] || [name, null];
    if (!hasSet(set)) return { set: null, name: name === 'photo' ? 'the photograph' : name };
    const L = level(set), m = L.place(mark || L.home);
    return { set, x: m.x, y: m.y, name: setName(set) };
  }
  // Is nothing left in this scene after the current step?
  get last() {
    const rest = this.stack.flatMap(s => s.body.slice(s.i));
    return rest.every(s => s.c === 'note');
  }
  // Show another place for a moment. `then` runs on arrival; with `stay` the player acts there until back() is called.
  travel(d, o = {}) {
    if (!d?.set || d.local) { o.then?.(); o.after?.(); return; }
    if (this.mute) { o.then?.(); o.after?.(); return; }
    const ends = !o.stay && !o.back && this.last;
    if (ends && this.o.next === d.set) { this.exit = d.set; this.emit('leave', { set: d.set }); o.then?.(); o.after?.(); return; }
    if (this.L !== this.home) { o.then?.(); return; }
    const back = { x: this.p.x, y: this.p.y, face: this.p.face, actors: this.actors, items: this.items, look: this.look, carry: this.p.carry };
    this.away = { back, d, o };
    this.enter(d.set, o.look || LOOK_FOR[d.set] || (['dark', 'dim', 'lit', 'storm', 'snow', 'rain'].includes(this.homeLook) ? 'day' : this.homeLook), d);
    this.visit = o.stay ? null : { t: o.s ?? T.visitS };
    o.then?.();
    this.emit('arrive', { name: d.name });
  }
  enter(set, look, m) {
    this.L = level(set); this.look = look; this.actors = []; this.items = []; this.known = new Set(); this.buf = null;
    this.stand(this.p); this.put(this.p, m.x, m.y); this.p.safe = { x: m.x, y: m.y }; this.p.ghost = this.p.free = false;
    this.swap();
  }
  swap() { this.emit('layout', { set: this.L.id }); if (this.o.manual && !this.mute) this.loading = true; }
  loaded() { this.loading = false; }
  comeBack() {
    const A = this.away; if (!A) return;
    this.away = null; this.visit = null; this.L = this.home; this.look = A.back.look; this.actors = A.back.actors; this.items = A.back.items; this.buf = null; this.known = new Set();
    this.stand(this.p); this.put(this.p, A.o.x ?? A.back.x, A.o.y ?? A.back.y); this.p.face = A.back.face; this.p.safe = { x: this.p.x, y: this.p.y }; this.remember(this.p);
    this.swap(); this.emit('arrive', { name: this.home.name, back: true });
    A.o.after?.();
  }

  // ------------------------------------------------------------ story
  run(skip = false) {
    this.talk = null; this.ask = null;
    for (let guard = 0; guard < 500; guard++) {
      const fr = this.stack.at(-1);
      if (fr.i >= fr.body.length) { if (this.stack.length > 1) { this.stack.pop(); continue; } return this.end(); }
      const s = fr.body[fr.i++];
      if (s.t) {
        if (skip || this.mute) continue;
        const dur = this.o.dur?.(s) || Math.max(T.lineMinS, s.t.length / T.readCps);
        this.talk = { l: s, t: 0, dur, who: s.fx ? null : this.actor(s.w) };
        this.face(this.talk.who);
        this.emit('line', { l: s, who: this.talk.who }); return;
      }
      if (s.ask) { if (this.mute) { this.stack.push({ body: s.opts[0].body, i: 0 }); continue; } this.ask = s; this.emit('choice', { ask: s }); return; }
      if (s.k) { this.begin(s); if (this.mute) { this.task.finish(true); continue; } return; }
      this.command(s);
      if (this.wait > 0 && !skip && !this.mute) return;
      this.wait = 0;
    }
  }
  face(who) {
    if (!who) return;
    const other = who === this.p ? (this.prevWho && !this.prevWho.hidden && this.prevWho !== this.p ? this.prevWho : this.actors.filter(a => !a.hidden).sort((a, b) => this.dist(a) - this.dist(b))[0]) : this.p;
    if (who !== this.p) this.prevWho = who;
    if (!other || this.talk.l.w === 'N') return;
    for (const [a, b] of [[who, other], [other, who]]) if (!a.pose && !a.goal && Math.abs(b.x - a.x) > 0.3) a.face = Math.sign(b.x - a.x);
  }
  command(s) {
    const [a0, a1] = s.a || [];
    switch (s.c) {
      case 'cast': this.cast(s.who, s.at, s.pose); break;
      case 'note': this.notes.push({ title: s.title, text: s.text }); this.emit('note', { title: s.title, text: s.text }); break;
      case 'sfx': this.emit('sfx', { name: a0 }); break;
      case 'look': this.look = this.homeLook = a0; this.emit('look', { look: a0 }); break;
      case 'fade': this.emit('fade'); this.wait = 1.2; break;
      case 'pose': { const a = a1 ? this.actor(a0) : this.p; if (a) { const ps = a1 || a0; if (ps === 'stand') this.stand(a); else this.pose(a, ps, a.mark?.seat || a.mark?.bed ? a.mark : { z: a.z || -0.3 }); } break; }
      case 'hide': { const a = this.actor(a0); if (a && a !== this.p) { a.hidden = true; this.emit('hide', { a }); } break; }
      case 'leave': { const a = this.actor(a0); if (a && a !== this.p) { if (this.mute) a.hidden = true; else { const [l, r] = this.L.span(a.x, a.y); this.stand(a); a.goal = a.x - l > r - a.x ? Math.max(l, a.x - 14) : Math.min(r, a.x + 14); a.leaving = true; } } break; }
      case 'walk': { const a = this.actor(a0); if (a) { const m = this.L.place(a1); let x = m.x; if (a !== this.p && Math.abs(x - this.p.x) < 1.4 && Math.abs(m.y - this.p.y) < 1) x = this.p.x + (Math.sign(a.x - this.p.x) || 1) * 1.6; if (this.mute) this.put(a, x, m.y); else a.goal = x; } break; }
    }
  }
  advance() { if (this.talk) { this.emit('hush'); this.run(); } }
  choose(i) { if (!this.ask?.opts[i]) return; this.stack.push({ body: this.ask.opts[i].body, i: 0 }); this.emit('chose', { i }); this.run(); }
  skipTalk() { if (!this.talk) return; this.settle(); this.emit('hush'); this.run(true); this.settle(); }
  settle() { for (const a of this.actors) if (a.goal !== undefined && a.goal !== null) { if (a.leaving) a.hidden = true; else this.put(a, a.goal, a.y); a.goal = null; } }
  // Replay the scene silently up to a saved step.
  skipTo(n) {
    this.mute = true; this.started = true;
    const top = this.stack[0], full = top.body; top.body = full.slice(0, n);
    this.run(); top.body = full; this.done = false; this.exit = null; this.mute = false; this.started = false;
    this.score = 0; this.stats = { jumps: 0, perfect: 0, tasks: 0, saves: 0, chain: 0, fails: 0 }; this.chain = 0; this.chainT = 0;
    this.notes = [];
  }
  end() { if (this.mute) return; this.done = true; this.task = null; this.emit('done'); }

  begin(def) {
    const K = TASKS[def.k]; if (!K) throw new Error('No such task: ' + def.k);
    this.settle(); this.buf = null; this.actBuf = 0;
    // the first jump of all happens straight off the bed
    if (!(def.k === 'escape' && this.p.pose === 'sit' && this.p.mark?.bed && !this.mute)) this.stand(this.p);
    if (this.p.carry?.keep && def.k !== 'go' && def.k !== 'jump' && def.k !== 'use') this.p.carry = null;
    this.p.safe = { x: this.p.x, y: this.p.y };
    this.task = new K(this, def); this.task.setup();
    if (!this.mute) { this.cues = (def.cues || []).slice(); this.emit('task', { task: this.task }); }
  }
  finishTask(task, quiet) {
    if (this.task !== task) return;
    this.task = null; this.items = []; this.props = []; this.buf = null;
    this.p.ghost = this.p.free = false; this.p.act = ''; this.p.charge = 0;
    if (this.p.pose && this.p.mark?.bed) this.stand(this.p);
    if (this.p.carry && !this.p.carry.keep) this.p.carry = null;
    this.actors = this.actors.filter(a => !a.temp && !a.hidden);
    for (const a of this.actors) { a.held = false; a.act = ''; a.alert = 0; a.foe = false; a.ghost = false; }
    if (!this.p.ground && this.L.id !== 'sky') { const s = this.p.safe; this.put(this.p, s.x, s.y); }
    if (quiet) return;
    this.stats.tasks++; this.add(100 + (this.fails[this.si] ? 0 : 50));
    this.emit('taskDone', { task });
    this.wait = this.cues.length || this.cue ? 0.2 : T.outroS;
  }
  lose(why) {
    const t = this.task; if (!t || t.lost || t.over) return;
    if (this.safe) return;
    this.fails[this.si] = (this.fails[this.si] || 0) + 1; this.stats.fails++;
    t.lost = why; t.lostT = 0; this.buf = null; this.actBuf = 0; this.emit('lost', { why, n: this.fails[this.si] });
  }
  retry() {
    const t = this.task; if (!t) return;
    const { def, snap } = t, cues = this.cues;
    if (this.away) { this.away.o.after = null; this.comeBack(); }
    this.actors = snap.actors.map(s => ({ ...s })); this.put(this.p, snap.x, snap.y); this.p.face = snap.face; this.p.carry = snap.carry; this.p.ghost = this.p.free = false; this.p.act = ''; this.p.charge = 0;
    this.items = []; this.props = []; this.task = null;
    this.begin(def); this.cues = cues; this.emit('retry');
  }
  forgo() {
    const t = this.task; if (!t) return;
    if (this.away) { this.away.o.after = null; this.comeBack(); }
    t.lost = ''; this.cues = []; this.score -= 150; t.finish(false, true); this.score = Math.max(0, this.score);
  }
  clearInput() { this.buf = null; this.actBuf = 0; this.p.charge = 0; }

  // ------------------------------------------------------------ step
  step(dt, inp = NO_INPUT) {
    if (this.done || this.loading) return;
    if (!this.started) { this.started = true; this.run(); return; }
    this.t += dt; this.chainT -= dt; this.aid = Math.max(0, this.aid - dt);
    for (const a of this.actors) {
      a.actT += dt; a.cd -= dt;
      if (a.goal !== undefined && a.goal !== null) { if (this.walkTo(a, a.goal, a.leaving ? 2.6 : T.walkMps, dt) || (a.stuck = a.speed < 0.05 ? (a.stuck || 0) + dt : 0) > 1) { a.goal = null; a.stuck = 0; if (a.leaving) { a.hidden = true; this.emit('hide', { a }); } else a.face = Math.sign(this.p.x - a.x) || 1; } }
      else if (a.follow && !a.hidden && !a.held) {
        const d = this.p.x - a.x;
        if ((Math.abs(this.p.y - a.y) > 1.5 || Math.abs(d) > 14) && this.p.ground) this.beside(a, true);
        else this.move(a, Math.abs(d) > 1.8 ? clamp((d - Math.sign(d) * 1.4), -1, 1) : 0, T.runMps, dt, Math.sign(this.p.y - a.y));
      }
    }
    this.p.actT += dt; this.p.cd -= dt;
    if (this.visit) { this.visit.t -= dt; if (this.visit.t <= 0) this.comeBack(); return; }
    if (this.talk) {
      const k = this.talk; k.t += dt;
      if (this.auto && k.t > k.dur + T.lineGapS && !(this.o.hold?.(k.l) && k.t < k.dur + 3)) this.run();
      return;
    }
    if (this.ask) return;
    this.stepCues(dt);
    if (this.task) {
      const t = this.task;
      if (t.lost) { t.lostT += dt; if (t.lostT > T.retryS && (this.fails[this.si] < T.skipAfter || this.o.autoRetry)) this.retry(); return; }
      this.control(dt, inp);
      if (this.task === t && !this.visit) t.step(dt, this.late ? { ...inp, act: true } : inp);
      this.late = false;
      return;
    }
    if (this.p.ground) this.move(this.p, 0, T.runMps, dt);
    if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0 && (this.cue || this.cues.length)) this.wait = 0.1; return; }
    this.run();
  }
  stepCues(dt) {
    if (this.cue) { this.cue.t += dt; if (this.cue.t > this.cue.dur && !(this.o.hold?.(this.cue.l) && this.cue.t < this.cue.dur + 3)) { this.cue = null; this.emit('cueEnd'); } return; }
    const c = this.cues[0];
    if (c && (!this.task || this.task.progress >= c.at || this.task.t > 6 + c.at * 30)) {
      this.cues.shift();
      this.cue = { l: c, t: 0, dur: this.o.dur?.(c) || Math.max(T.lineMinS, c.t.length / T.readCps), who: c.fx ? null : this.actor(c.w) };
      this.emit('cue', { l: c, who: this.cue.who });
    }
  }
  control(dt, inp) {
    const p = this.p, t = this.task;
    if (t.control?.(dt, inp)) return;
    if (p.pose && p.mark?.bed && Math.abs(inp.mx) > 0.2) this.stand(p);
    const busy = t.busy || p.charge > 0.05 && t.still;
    const top = (p.carry && !p.carry.keep ? T.carryMps : t.pace || T.runMps) * (inp.walk ? 0.45 : 1);
    if (!t.rooted) this.move(p, busy ? 0 : inp.mx, top, dt, Math.abs(inp.my) > 0.4 ? Math.sign(inp.my) : t.prefer || 0);
    if (p.ground && this.task === t) { this.remember(p); if ((this.safeT = (this.safeT || 0) - dt) < 0) { this.safeT = 0.5; const [l, r] = [this.L.floorAt(p.x - 0.6, p.y, 0.5, 0.5), this.L.floorAt(p.x + 0.6, p.y, 0.5, 0.5)]; if (l && r) p.safe = { x: p.x, y: p.y }; } }
    if (p.y < this.L.kill) { this.rescue(); return; }
    // a press of Act just before arriving still counts
    if (inp.act && FEEL.buffer && !t.prompt) this.actBuf = T.bufferS;
    else if (this.actBuf > 0) { this.actBuf -= dt; if (t.prompt) { this.actBuf = 0; this.late = true; } }
    // one queued jump survives the cooldown
    if (inp.jump || inp.aim) this.buf = { aim: inp.aim, mx: inp.mx, my: inp.my, t: FEEL.buffer ? T.bufferS : 0 };
    if (this.buf) {
      if (p.cd <= 0 && !t.busy) { const b = this.buf; this.buf = null; if (!t.press?.(b)) this.tryJump(b.aim ? this.target(b.aim.x, b.aim.y) : this.smart(b.mx, b.my)); }
      else if ((this.buf.t -= dt) < 0) this.buf = null;
    }
  }
}
