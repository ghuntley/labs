// Runs a chapter. Scenes are generator functions; whatever they yield is waited for.
// Nothing here touches the page or the renderer, so whole chapters run in tests.
import { T } from './tuning.js';
import { World, clamp, damp, wrap, dampAngle, dist2, mulberry } from './world.js';
import { Body, Walker, Buffer, ease } from './body.js';
import { pick } from './lines.js';
import { personOf, ANIMALS } from './roster.js';
import { ONCE } from './cues.js';

const ONESHOT = new Set(ONCE);
const SEATED = /^(sit|slump|lie|sleep|recline|sprawl|kneel|drive|bonnet|fall|swim|tread|crawl)/;
export const isSeated = a => SEATED.test(a.anim);

// Something a script can wait for.
export class Wait {
  constructor(poll, o = {}) { this.poll = poll; this.done = false; this.value = undefined; Object.assign(this, o); }
  check(dt) { if (!this.done && this.poll(dt)) this.done = true; return this.done; }
  finish(v) { if (!this.done) { this.done = true; this.value = v; } return this; }
}
const now = v => new Wait(() => true).finish(v);
// Flags that can be written down: plain values and lists of them.
const plain = v => typeof v === 'boolean' || typeof v === 'string' || Number.isFinite(v) || Array.isArray(v) && v.every(x => !Array.isArray(x) && plain(x));
const copyFlags = f => { try { return structuredClone(f); } catch { return { ...f }; } };
const isGen = v => v && typeof v.next === 'function' && typeof v[Symbol.iterator] === 'function';

// A running generator.
class Task extends Wait {
  constructor(gen, d) { super(dt => this.step(dt)); this.gen = gen; this.d = d; this.cur = null; this.started = false; }
  step(dt) {
    if (this.cur) { if (!this.cur.check(dt)) return false; }
    let v = this.cur?.value, n = 0;
    for (;;) {
      const r = this.gen.next(v); this.started = true;
      if (r.done) { this.value = r.value; this.cur = null; return true; }
      this.cur = this.d.waitable(r.value);
      if (++n > 500 || !this.cur.check(0)) return false;
      v = this.cur.value;
    }
  }
  cancel() { if (this.done) return; this.done = true; this.cancelled = true; this.cur?.cancel?.(); try { this.gen.return(); } catch { /* ignore */ } }
}

// ---------------------------------------------------------------- people
export class Person {
  constructor(d, id, model, p, o = {}) {
    this.d = d; this.id = id; this.model = model; this.who = o.voice || personOf(model); this.b = new Body(p);
    this.anim = o.anim || 'idle'; this.held = o.hold || null; this.moodName = o.mood || ''; this.hidden = !!o.hidden;
    this.scale = o.scale || 1; this.gait = o.gait || 'walk'; this.eyes = !!o.eyes; this.extra = !!o.extra; this.fixed = !!o.fixed;
    this.dy = o.dy || 0; this.tilt = 0; this.roll = 0; this.rate = 1; this.lookAt = null; this.once = null; this.onceN = 0;
    this.walker = null; this.faceTo = null; this.leader = null; this.route = null; this.overlay = o.overlay || null; this.cone = null;
    this.animal = ANIMALS.has(model);
    this.grips = {}; this.paired = null; this.reacted = null; this.reactN = 0; this.seatY = o.seatY ?? null;
    if (o.free) this.b.free = true;
    if (o.follow) this.follow(o.follow);
    if (o.route) this.patrol(o.route, o.speed);
  }
  get x() { return this.b.x; } get y() { return this.b.y; } get z() { return this.b.z; } get ry() { return this.b.ry; }
  get head() { return { x: this.b.x, y: this.b.y + this.dy + (this.animal ? 0.5 : /lie|sleep|sprawl|fall/.test(this.anim) ? 0.3 : isSeated(this) ? 1.2 : 1.62) * this.scale, z: this.b.z }; }
  dist(o) { return dist2(this.b, this.d.pos(o)); }

  place(at, anim) { this.walker = null; this.faceTo = null; this.b.place(this.d.pos(at)); this.jumped = (this.jumped || 0) + 1; if (anim) this.pose(anim); return this; }
  // walk(at, {speed, run, face, anim, direct})
  walk(at, o = {}) {
    if (typeof o === 'number') o = { speed: o };
    const multi = Array.isArray(at) && Array.isArray(at[0]), to = this.d.pos(multi ? at[at.length - 1] : at), w = this.d.w;
    if (isSeated(this) || this.anim !== 'idle' && !o.keep) this.anim = 'idle';
    this.leader = null; this.route = null; this.faceTo = null;
    const pts = Array.isArray(at) && Array.isArray(at[0]) ? at.map(q => this.d.pos(q)) : o.direct ? [to] : w.path(this.b, to);
    const end = Array.isArray(at) && Array.isArray(at[0]) ? this.d.pos(at[at.length - 1]) : to;
    const wk = this.walker = new Walker(this.b, pts, o.speed || (o.run ? T.runMps : 1.5));
    wk.end = () => {
      if (o.face !== undefined) this.face(o.face); else if (typeof at === 'string' || o.turn) this.faceTo = end.ry;
      if (o.anim) this.pose(o.anim);
      if (o.exact) this.b.place({ x: end.x, y: end.y, z: end.z });
    };
    return new Wait(() => wk.done || this.walker !== wk, { skip: () => { if (this.walker === wk) { this.b.place({ x: end.x, y: end.y, z: end.z }); wk.done = true; this.walker = null; wk.end(); } } });
  }
  run(at, o = {}) { return this.walk(at, { run: true, ...o }); }
  halt() { this.walker = null; this.leader = null; this.route = null; this.b.stop(); return this; }
  face(at, snap = false) {
    const ry = typeof at === 'number' ? at : (p => Math.atan2(p.x - this.b.x, p.z - this.b.z))(this.d.pos(at));
    if (snap) { this.b.ry = ry; this.faceTo = null; } else this.faceTo = ry;
    return this;
  }
  // A held pose or looping clip. One-shot names play once and come back.
  pose(name, o = {}) {
    if (ONESHOT.has(name) && name !== 'fall') return this.act(name, o.dur, o);
    this.anim = name; this.rate = o.rate || 1; this.once = null; return this;
  }
  act(name, dur = 0.9, o = {}) {
    this.once = name; this.onceT = dur; this.onceN++; this.onceRate = o.rate || 1; const n = this.onceN;
    return new Wait(() => this.onceN !== n || !this.once);
  }
  hold(prop) { this.held = prop || null; return this; }
  mood(m) { this.moodName = m || ''; return this; }
  look(at) { this.lookAt = at === null || at === undefined ? null : at; return this; }
  show(on = true) { this.hidden = !on; return this; }
  hide() { return this.show(false); }
  wear(model) { this.model = model; return this; }
  follow(who = 'me', gap = T.followGapM) { this.leader = who; this.gap = gap; this.walker = null; this.route = null; if (isSeated(this)) this.anim = 'idle'; return this; }
  unfollow() { this.leader = null; this.walker = null; this.b.stop(); return this; }
  patrol(route, speed = 1.3) { const pts = (typeof route === 'string' ? this.d.path(route) : route).map(q => this.d.pos(q)); this.route = { pts, i: 0, speed }; this.anim = 'idle'; return this; }
  remove() { this.d.drop(this.id); }

  // Puts a hand on something real. hand: 'L' | 'R' | 'both'.
  // target: a place or [x, y, z] in the world, { on: person, part: 'shoulderL'|'back'|'chest'|'head'|'face'|'armL'|'handR'|..., off: [x,y,z] },
  // { prop: P, off: [x,y,z] }, or null to let go. o: { k: 0..1, palm: [x,y,z], curl: 0..1.4, sec }.
  touch(hand, target, o = {}) {
    for (const h of hand === 'both' ? ['L', 'R'] : [hand]) {
      if (!target) { delete this.grips[h]; continue; }
      const t = target instanceof Person || typeof target === 'string' && !this.d.has(target) ? { on: target } : target.on || target.prop ? { ...target } : { at: this.d.point(target, o.h ?? 1) };
      if (t.on) t.on = this.d.who(t.on);
      this.grips[h] = { k: 1, sec: 0.3, ...t, ...o };
    }
    return this;
  }
  // Stages two bodies together: 'embrace' 'hold' 'restrain' 'drag' 'carry' 'handshake' 'headlock' 'grapple' 'armround' 'lean'.
  // pair(null) parts them. o: { k, side }.
  pair(kind, other, o = {}) {
    const was = this.paired; if (was) { if (was.with?.paired?.with === this) was.with.paired = null; this.paired = null; }
    const w = kind && this.d.who(other); if (!w) return this;
    w.pair(null);
    this.paired = { kind, with: w, lead: true, t: 0, k: 1, ...o }; w.paired = { kind, with: this, lead: false, t: 0, k: 1, ...o };
    return this;
  }
  // A passing reaction of face and body: 'nod' 'shake' 'shrug' 'laugh' 'sigh' 'gasp' 'wince' 'startle' 'scoff' 'eyeroll' 'think' 'glance' 'recoil'.
  react(name, k = 1) { this.reacted = { name, k }; this.reactN++; return this; }

  update(dt) {
    const d = this.d, w = d.w, b = this.b;
    if (this.once && (this.onceT -= dt) <= 0) this.once = null;
    if (this.paired) this.paired.t += dt;
    if (this.leader) {
      const L = d.who(this.leader); if (!L) { this.leader = null; return; }
      const gap = dist2(b, L.b);
      if (gap > 40) { b.place(w.free({ x: L.b.x - L.b.fx * 2, y: L.b.y, z: L.b.z - L.b.fz * 2, ry: L.b.ry })); this.walker = null; }
      else if (gap > this.gap + 0.6) {
        this.repath = (this.repath || 0) - dt;
        const sp = clamp(Math.max(1.5, L.b.speed * 1.05) + (gap - this.gap - 1) * 0.8, 1.2, 8);
        if (!this.walker || this.repath <= 0) { this.repath = 0.5; this.walker = new Walker(b, w.path(b, L.b), sp); }
        this.walker.speed = sp; this.walker.update(w, dt);
      } else { this.walker = null; b.move(w, 0, 0, 2, dt, true); if (gap > 0.5 && b.speed < 0.2) b.face(L.b.x, L.b.z, dt, 3); }
      return;
    }
    if (this.route) {
      const r = this.route;
      if (!this.walker || this.walker.done) { r.i = (r.i + 1) % r.pts.length; this.walker = new Walker(b, w.path(b, r.pts[r.i]), r.speed); }
      this.walker.update(w, dt); return;
    }
    if (this.walker) { const wk = this.walker; if (wk.update(w, dt)) { this.walker = null; wk.end?.(); } return; }
    if (this.faceTo !== null) { b.ry = dampAngle(b.ry, this.faceTo, T.npcTurnPerSec, dt); if (Math.abs(wrap(this.faceTo - b.ry)) < 0.01) this.faceTo = null; }
  }
}

// ---------------------------------------------------------------- gameplay
// Base class for a piece of gameplay. Override start, update, pilot and optionally stop, draw.
//   this.g (the director), this.o (options), this.t (seconds), this.ease (0..0.6, higher is kinder)
//   controls = { move: true, act: 'Kick', alt: 'Pass', run: true, look: false }
//   Finish with this.win(score 0..1, extra) or this.lose('why').
export class Game {
  constructor(g, o = {}) { this.g = g; this.o = o; this.t = 0; this.over = false; this.result = null; this.why = ''; this.controls = { move: true, act: 'Act' }; this.ease = g.ease; this.owned = []; this.rand = g.rand; }
  start() {}
  update(dt, inp) {}
  pilot() { return { act: Math.floor(this.t * 4) !== Math.floor((this.t - 1 / 60) * 4) }; }
  stop() {}
  // Called once per frame in the browser only: draw(view, dt) with the stage's drawing kit.
  win(score = 1, extra = {}) { if (this.over) return; this.over = true; this.result = { score: clamp(score, 0, 1), won: true, ...extra }; }
  lose(why = 'That went wrong') { if (this.over) return; if (this.o.soft) { this.over = true; this.result = { score: 0.2, won: false, why }; return; } this.over = true; this.why = why; }
  own(thing) { this.owned.push(thing); return thing; }
  cleanup() { this.stop(); for (const t of this.owned) { if (t.remove) t.remove(); else t.cancel?.(); } this.owned = []; }
  // Kinder numbers as the player struggles.
  easier(v, k = 1) { return v * (1 + this.ease * k); }
  harder(v, k = 1) { return v * (1 - this.ease * k); }
}

// Games that ask for rapid pressing. Holding the button does the pressing instead.
const MASH = /again and again|repeatedly|keep (pressing|tapping|cheering|hitting)|press (fast|quickly|rapidly)|tap (fast|quickly|rapidly)|mash/i;
export const isMash = G => G.controls.mash ?? (!G.controls.move && !!G.controls.act && MASH.test(`${G.o.hint || ''} ${G.help || ''}`));

// ---------------------------------------------------------------- director
export class Director {
  // hooks: { load(scene, done), on(event, data), dur(line) }
  constructor(ch, hooks = {}, { games = {}, layouts = {}, seed = 7 } = {}) {
    this.ch = ch; this.h = hooks; this.games = { ...games, ...ch.games }; this.layouts = layouts;
    this.rand = mulberry(seed); this.mode = 'idle'; this.si = 0; this.score = 0; this.merit = 0; this.stake = 0; this.cleared = 0; this.flags = {}; this.assist = false; this.auto = true; this.boost = 0;
    this.cast = {}; this.props = {}; this.time = 0; this.heard = []; this.used = new Set();
  }
  emit(e, x) { this.h.on?.(e, x); }
  get ease() { return Math.min(0.6, Math.min(T.easeMax, (this.fails || 0) * T.easePerFail) + (this.assist ? T.assistEase : 0) + this.boost); }
  get sc() { return this.ch.scenes[this.si]; }

  start(si = 0) {
    this.si = clamp(si, 0, this.ch.scenes.length - 1);
    if (this.entry?.si === this.si) { this.teardown(); Object.assign(this, this.entry.n, { flags: copyFlags(this.entry.flags) }); } // a restart takes back what the scene gave
    this.enter();
  }
  // What the chapter has gathered up to the start of this scene, for resuming later.
  memo() {
    const e = this.entry, flags = {}; for (const k in e.flags) if (plain(e.flags[k])) flags[k] = e.flags[k];
    return { ch: this.ch.id, si: e.si, ...e.n, flags };
  }
  recall(m) {
    if (!m || m.ch !== this.ch.id) return false;
    const num = (v, max) => (Number.isFinite(v) ? clamp(v, 0, max) : 0);
    this.score = Math.round(num(m.score, T.scoreMax)); this.stake = num(m.stake, 1000); this.merit = num(m.merit, this.stake); this.cleared = Math.round(num(m.cleared, m.si || 0));
    this.flags = {}; if (m.flags && typeof m.flags === 'object') for (const k in m.flags) if (plain(m.flags[k])) this.flags[k] = m.flags[k];
    return true;
  }
  enter() {
    this.teardown();
    for (const k of Object.keys(this)) if (typeof Director.prototype[k] === 'function') delete this[k]; // methods a scene overrode
    this.entry = { si: this.si, n: { score: this.score, merit: this.merit, stake: this.stake, cleared: this.cleared }, flags: copyFlags(this.flags) };
    const sc = this.sc; this.mode = 'load';
    const L = this.layouts[sc.set]; if (!L) throw new Error(`No layout for set ${sc.set}`);
    this.w = new World(L); this.w.wading = !!sc.wading;
    this.cast = {}; this.props = {}; this.lights = {}; this.emitters = {}; this.throngs = {}; this.rigState = sc.rig ?? null; this.tags = new Set(sc.tags || []); this.forks = []; this.tickers = []; this.draws = [];
    this.talk = null; this.choice = null; this.voiceQ = []; this.voice = null; this.game = null; this.roam = null; this.items = []; this.focus = null;
    this.goalText = ''; this.meters = {}; this.counter = null; this.clock = null; this.widget = null; this.markers = [];
    this.camState = { mode: 'auto' }; this.camYaw = 0; this.camN = 0;
    this.lookName = sc.look; this.musicName = sc.music || null; this.ambName = sc.amb || null; this.intensity = 0.5;
    this.grades = { ...(sc.grade || {}) }; this.gradeTo = { ...this.grades }; this.fadeV = 0; this.fadeTo = 0; this.fadeRate = 1 / T.fadeSec;
    this.frozen = false; this.scaleT = 1; this.slowT = 0; this.stopT = 0; this.sceneT = 0; this.fails = 0; this.n = 0; this.skipping = false; this.buf = new Buffer(T.inputBufferMs);
    this.me = this.add(personOf(sc.me.model), sc.me.model, sc.me.at, sc.me); this.me.isMe = true; this.camYaw = this.me.b.ry;
    for (const id in sc.cast) { const c = sc.cast[id]; this.add(id, c.model, c.at, c); }
    for (const [id, p] of Object.entries(sc.props || {})) this.prop(p[0], p[1], { id, ...(p[2] || {}) });
    const go = () => { this.mode = 'play'; this.emit('scene', sc); this.main = new Task(sc.run(this), this); this.main.check(0); };
    if (this.h.load) this.h.load(sc, go); else go();
  }
  teardown() {
    if (this.game) { this.game.cleanup(); this.game = null; }
    this.main?.cancel(); for (const t of this.forks || []) t.cancel();
    this.main = null; this.forks = []; this.talk = this.choice = this.voice = null; this.voiceQ = [];
  }
  next() {
    this.score = Math.min(T.scoreMax, this.score + T.scoreScene);
    if (!this.skipped) this.cleared++; this.skipped = false;
    this.emit('cleared', this.si);
    if (this.si + 1 < this.ch.scenes.length) { this.si++; this.enter(); }
    else { this.teardown(); this.mode = 'end'; this.emit('end', { score: this.score, rating: this.rating() }); }
  }
  skipScene() { if (this.mode === 'play' || this.mode === 'fail') { this.emit('hush'); this.skipped = true; this.next(); } }
  // Every chapter is marked out of the same total, however long it is.
  rating() {
    const played = clamp(this.cleared / this.ch.scenes.length, 0, 1), skill = this.stake > 0 ? clamp(this.merit / this.stake, 0, 1) : 1;
    return Math.round(T.chapterMax * played * (T.chapterFloor + (1 - T.chapterFloor) * skill));
  }

  // ------------------------------------------------------------ the frame
  update(dt, inp = {}) {
    if (this.mode === 'fail') { this.failT += dt; return; }
    if (this.mode !== 'play') return;
    this.time += dt; this.sceneT += dt; this.inp = inp;
    // fades and grades run in real time
    this.fadeV += clamp(this.fadeTo - this.fadeV, -this.fadeRate * dt, this.fadeRate * dt);
    for (const k in this.gradeTo) this.grades[k] = damp(this.grades[k] || 0, this.gradeTo[k], this.gradeRate || 4, dt);
    this.speak(dt, inp);
    let wdt = dt;
    if (this.stopT > 0) { this.stopT -= dt; wdt = 0; }
    else if (this.slowT > 0) { this.slowT -= dt; wdt = dt * this.scaleT; if (this.slowT <= 0) this.scaleT = 1; }
    else wdt = dt * this.scaleT;
    if (this.frozen) wdt = 0;
    this.wdt = wdt;
    if (wdt > 0) {
      for (const id in this.cast) this.cast[id].update(wdt);
      for (const f of this.tickers.slice()) f(wdt);
    }
    const live = !this.talk && !this.choice;
    // presses made during a hit stop are kept for the next live step
    if (wdt <= 0 && live && !this.frozen && (inp.act || inp.alt || inp.up)) { const k = this.kept ||= {}; for (const e of ['act', 'alt', 'up']) if (inp[e]) k[e] = true; }
    else if (wdt > 0 && this.kept) { if (live) inp = { ...inp, ...this.kept }; this.kept = null; }
    if (!live) this.kept = null;
    if (this.game && !this.game.over && live && wdt > 0) {
      const G = this.game; G.t += wdt;
      if (G.mash) { G.mashT = inp.held ? (G.mashT || 0) + wdt : 0; if (G.mashT > T.mashAfterSec) { G.mashT -= 1 / T.mashPerSec; inp = { ...inp, act: true }; } }
      G.update(wdt, this.input(inp));
    }
    else if (this.roam && live && wdt > 0) this.walkAbout(wdt, this.input(inp));
    if (this.game?.over) this.settle();
    if (this.mode !== 'play') return;
    for (const t of this.forks.slice()) if (t.check(dt)) this.forks.splice(this.forks.indexOf(t), 1);
    if (this.main && this.main.check(dt) && this.mode === 'play') this.next();
  }
  // Adds world-space movement (mx, mz) to the stick.
  input(inp) {
    const x = inp.x || 0, y = inp.y || 0;
    if (inp.mx !== undefined) return { x, y, ...inp };
    const s = Math.sin(this.camYaw), c = Math.cos(this.camYaw);
    return { ...inp, x, y, mx: s * y - c * x, mz: c * y + s * x };
  }

  // ------------------------------------------------------------ waiting
  waitable(v) {
    if (v instanceof Wait) return v;
    if (typeof v === 'number') return this.wait(v);
    if (isGen(v)) return new Task(v, this);
    if (Array.isArray(v)) return this.all(...v);
    if (typeof v === 'function') return this.until(v);
    return now(v);
  }
  wait(sec) { let t = sec; return new Wait(dt => (t -= dt) <= 0); }
  until(fn, max = Infinity) { let t = 0; return new Wait(dt => (t += dt) >= max || !!fn()); }
  all(...ws) { const L = ws.flat().map(w => this.waitable(w)); const W = new Wait(dt => { let ok = true; for (const w of L) if (!w.check(dt)) ok = false; if (ok) W.value = L.map(w => w.value); return ok; }, { cancel: () => L.forEach(w => w.cancel?.()) }); return W; }
  any(...ws) { const L = ws.flat().map(w => this.waitable(w)); const W = new Wait(dt => { const i = L.findIndex(w => w.check(dt)); if (i < 0) return false; W.value = i; L.forEach((w, j) => j !== i && w.cancel?.()); return true; }, { cancel: () => L.forEach(w => w.cancel?.()) }); return W; }
  // Runs alongside the main script.
  fork(gen) { const t = new Task(typeof gen === 'function' ? gen(this) : gen, this); this.forks.push(t); t.check(0); return t; }
  // Calls fn(dt) every step until the returned handle is removed.
  every(fn) { this.tickers.push(fn); const h = { remove: () => { const i = this.tickers.indexOf(fn); if (i >= 0) this.tickers.splice(i, 1); } }; return h; }
  after(sec, fn) { let t = sec; const h = this.every(dt => { if ((t -= dt) <= 0) { h.remove(); fn(); } }); return h; }
  // tween(sec, u => ..., 'inOut'). Runs on its own; yield it to wait.
  tween(sec, fn, how = 'inOut') {
    let t = 0; const f = typeof how === 'function' ? how : ease[how] || ease.inOut; const W = new Wait(() => t >= sec);
    fn(f(0));
    const h = this.every(dt => { t = Math.min(sec, t + dt); fn(f(sec > 0 ? t / sec : 1)); if (t >= sec) { h.remove(); W.finish(); } });
    W.remove = W.cancel = () => { h.remove(); W.finish(); };
    return W;
  }

  // ------------------------------------------------------------ places and people
  // Accepts an anchor ('bar', 'bar@1,0'), [x, z, ry?], [x, y, z, ry], {x,y,z}, a person or '@id'.
  pos(at) {
    if (at instanceof Person) return { x: at.b.x, y: at.b.y, z: at.b.z, ry: at.b.ry };
    if (typeof at === 'string') {
      const p = !this.w.L.a[at.split('@')[0]] && this.who(at.replace(/^@/, ''));
      if (p) return this.pos(p);
      return this.w.anchor(at);
    }
    if (Array.isArray(at)) return this.w.anchor(at);
    return { x: at.x, y: at.y ?? this.w.height(at.x, at.z), z: at.z, ry: at.ry || 0 };
  }
  has(anchor) { return !!this.w.L.a[anchor]; }
  path(name) { const p = this.w.L.p?.[name]; if (!p) throw new Error(`No path ${name} in ${this.sc.set}`); return p.map(([x, z]) => ({ x, z, y: this.w.height(x, z) })); }
  // A point `fwd` ahead of and `side` to the left of somewhere.
  near(at, fwd = 1, side = 0, turn = Math.PI) { const p = this.pos(at), s = Math.sin(p.ry), c = Math.cos(p.ry), x = p.x + s * fwd + c * side, z = p.z + c * fwd - s * side; return { x, y: this.w.height(x, z, p.y + 0.3), z, ry: wrap(p.ry + turn) }; }
  who(id) {
    if (!id) return null; if (id instanceof Person) return id;
    if (id === 'me') return this.me;
    if (this.cast[id]) return this.cast[id];
    for (const k in this.cast) if (this.cast[k].who === id && !this.cast[k].extra) return this.cast[k];
    return null;
  }
  add(id, model, at = 'mid', o = {}) {
    if (typeof o === 'string') o = { anim: o };
    if (!this.w.L.a[at] && typeof at === 'string' && !at.includes('@') && !this.cast[at]) throw new Error(`No anchor ${at} in ${this.sc.set}`);
    return (this.cast[id] = new Person(this, id, model || id, this.pos(at), o));
  }
  drop(id) { if (this.cast[id] && this.cast[id] !== this.me) delete this.cast[id]; }
  // Hand control to someone else in the scene.
  control(id) { const p = this.who(id); if (!p || p === this.me) return p; this.me.isMe = false; this.me.b.stop(); p.isMe = true; p.halt(); this.me = p; this.camYaw = p.b.ry; this.camN++; return p; }
  // Background people scattered over an area [x0, z0, x1, z1].
  crowd(n, area, { models = ['man', 'man2', 'woman', 'woman2', 'man3', 'woman3'], anims = ['idle', 'talk', 'idle2', 'listen'], wander = false, gap = 0.9, face } = {}) {
    const out = [], [x0, z0, x1, z1] = area; let tries = 0;
    const k = this.crowdK ?? 1; let have = 0; for (const id in this.cast) if (this.cast[id].extra) have++;
    const cap = Math.max(0, Math.min(Math.round(n * k), Math.round(T.crowdMax * k) - have));
    while (out.length < cap && tries++ < cap * 20) {
      const x = x0 + (x1 - x0) * this.rand(), z = z0 + (z1 - z0) * this.rand();
      if (this.w.blocked(x, z, 0.35) || Object.values(this.cast).some(c => Math.hypot(c.x - x, c.z - z) < gap)) continue;
      const p = this.add(`x${this.n++}`, models[out.length % models.length], [x, z, this.rand() * 6.28], { anim: anims[Math.floor(this.rand() * anims.length)], extra: true });
      if (face) p.face(face, true);
      if (wander) p.patrol([[x, z], [x0 + (x1 - x0) * this.rand(), z0 + (z1 - z0) * this.rand()]], 1 + this.rand() * 0.5);
      out.push(p);
    }
    return out;
  }

  // A mass of background people, drawn cheaply and taking no part in the simulation.
  // throng(n, { area: [x0,z0,x1,z1] | path: 'name' | [[x,z],...] | at: [[x,z,ry,anim],...], models, anims, face, gap, speed, width, y, clear: [[x,z,r],...], groups, tint, seed })
  // Returns a handle: change `anim`, `speed`, `face`, `k` (share shown, 0..1) or `hidden` as it runs; `remove()` ends it.
  throng(n, o = {}) {
    const id = `t${this.n++}`, path = typeof o.path === 'string' ? this.path(o.path).map(p => [p.x, p.z]) : o.path;
    const T_ = this.throngs[id] = { models: ['man', 'man2', 'woman', 'woman2', 'man3', 'woman3'], anims: ['idle', 'talk', 'idle2', 'listen'], gap: 0.8, speed: 1.3, width: 2, k: 1, seed: this.n * 7 + 1, ...o, id, n, path };
    if (T_.face && typeof T_.face !== 'number') T_.face = this.pos(T_.face);
    T_.remove = () => { delete this.throngs[id]; };
    return T_;
  }

  // ------------------------------------------------------------ speech
  lines(ref) { const L = pick(this.ch.lines, ref); for (const l of L) this.used.add(l.id); return L; }
  durOf(l) { return this.h.dur?.(l) || Math.max(T.readMinSec, l.text.length / T.readCharsPerSec); }
  speaker(l) { return l.vo ? null : this.who(l.who); }
  // A conversation that holds the action. o: { cam: false | shot, on: { index: fn }, gap }
  say(ref, o = {}) {
    const L = this.lines(ref); if (!L.length) return now();
    if (this.talk) this.endTalk();
    this.hush();
    const W = new Wait(() => false);
    this.talk = { L, i: -1, o, W, t: 0 };
    this.me.b.stop();
    W.cancel = () => { if (this.talk?.W === W) this.endTalk(); };
    this.nextLine();
    return W;
  }
  nextLine() {
    const k = this.talk; k.i++;
    if (k.i >= k.L.length) return this.endTalk();
    k.line = k.L[k.i]; k.t = 0; k.dur = this.durOf(k.line); k.by = this.speaker(k.line);
    this.heard.push(k.line); k.o.on?.[k.i]?.(this, k.line);
    if (this.talk === k) this.emit('line', { line: k.line, by: k.by, talk: true, cam: k.o.cam });
  }
  endTalk() { const k = this.talk; if (!k) return; this.talk = null; this.emit('hush'); this.emit('talkEnd'); k.W.finish(); }
  skipTalk() { const k = this.talk; if (!k) return; for (let i = k.i + 1; i < k.L.length; i++) { this.heard.push(k.L[i]); k.o.on?.[i]?.(this, k.L[i]); } this.endTalk(); }
  // Lines heard over the action. o: { now: true } cuts in.
  over(ref, o = {}) {
    const L = this.lines(ref);
    if (o.now) { this.voiceQ = []; if (this.voice) { this.voice.W?.finish(); this.voice = null; this.emit('hush'); } }
    const W = new Wait(() => false);
    L.forEach((line, i) => this.voiceQ.push({ line, W: i === L.length - 1 ? W : null, on: o.on?.[i] }));
    W.all = this.voiceQ.slice(-L.length);
    W.cancel = () => { this.voiceQ = this.voiceQ.filter(q => !W.all.includes(q)); W.finish(); };
    if (!L.length) W.finish();
    return W;
  }
  // Says one line over the action only if nobody is talking.
  bark(ref) { const L = this.lines(ref); if (this.voice || this.talk || this.voiceQ.length || !L.length) return false; this.over(L[Math.floor(this.rand() * L.length)]); return true; }
  hush() { for (const q of this.voiceQ) q.W?.finish(); this.voice?.W?.finish(); this.voiceQ = []; this.voice = null; this.emit('hush'); }
  get speaking() { return this.talk ? (this.talk.t < this.talk.dur ? this.talk : null) : this.voice; }
  speak(dt, inp) {
    const k = this.talk;
    if (k) {
      k.t += dt; const gap = k.o.gap ?? T.lineGapSec;
      if ((inp.act || inp.next) && k.t * 1000 > T.dialogueMinMs || (this.auto || inp.skipAll) && k.t >= k.dur + gap) this.nextLine();
      return;
    }
    if (this.choice) {
      const c = this.choice; c.t += dt;
      if (inp.pick !== undefined && inp.pick !== null && c.t * 1000 >= T.chooseGuardMs) this.choose_(inp.pick);
      else if (c.limit && c.t >= c.limit) this.choose_(c.fallback);
      return;
    }
    if (this.voice) { this.voice.t += dt; if (this.voice.t >= this.voice.dur + T.lineGapSec) { this.voice.W?.finish(); this.voice = null; } }
    if (!this.voice && this.voiceQ.length) {
      const q = this.voiceQ.shift(); this.voice = { ...q, t: 0, dur: this.durOf(q.line), by: this.speaker(q.line) };
      this.heard.push(q.line); q.on?.(this, q.line); this.emit('line', { line: q.line, by: this.voice.by, talk: false });
    }
  }
  // choose('What now?', ['Run', { text: 'Stay', say: 'stay' }], { limit, fallback, best }) -> index
  // An option given as { say: 'ref' } shows and speaks that line.
  choose(q, opts, o = {}) {
    if (this.choice) this.choice.W.finish(this.choice.fallback);
    const W = new Wait(() => false);
    const list = opts.map(v => { const c = typeof v === 'string' ? { text: v } : { ...v }; if (c.say) { c.lines = this.lines(c.say); c.text ||= c.lines[0].text; } return c; });
    this.choice = { q, list, t: 0, W, limit: o.limit ? o.limit * (1 + this.ease) : 0, fallback: o.fallback ?? 0, best: o.best ?? 0, cam: o.cam };
    this.me.b.stop(); this.emit('choose', this.choice);
    W.cancel = () => { if (this.choice?.W === W) this.choice = null; };
    return W;
  }
  choose_(i) {
    const c = this.choice; if (!c || !c.list[i]) return;
    this.choice = null; this.emit('chose', i);
    const opt = c.list[i];
    if (opt.flag) this.flags[opt.flag] = true;
    if (opt.lines) { const w = this.say(opt.lines, { cam: c.cam }); c.W.poll = dt => { if (w.check(dt)) { c.W.value = i; return true; } return false; }; }
    else c.W.finish(i);
  }

  // ------------------------------------------------------------ on foot
  // Gives the player their legs until `done()` is true.
  free(goal, done, o = {}) {
    this.goal(goal);
    const R = this.roam = { ...o, target: o.target };
    if (!isSeated(this.me) || o.stand !== false) { if (this.me.anim !== 'idle' && !o.keep) this.me.anim = 'idle'; }
    this.me.walker = null; this.me.faceTo = null;
    if (!o.keepCam) this.cam({ mode: 'follow', ...(o.cam || {}) });
    const W = new Wait(() => { if (done()) { end(); return true; } return false; });
    const end = () => { if (this.roam === R) { this.roam = null; this.order = false; this.buf.clear(); this.items = []; this.focus = null; this.me.b.stop(); this.goal(''); } };
    W.cancel = end; this.emit('roam', R);
    return W;
  }
  goto(at, goal, o = {}) {
    const p = this.pos(at), r = o.r || (this.w.indoor ? T.arriveM : T.arriveM * 1.8);
    const W = this.free(goal, () => dist2(this.me.b, typeof at === 'string' || Array.isArray(at) ? p : this.pos(at)) < r, { ...o, target: () => (at instanceof Person ? at.b : p) });
    if (o.mark !== false) this.items = [{ at, p, label: goal, mark: true, r }];
    return W;
  }
  // tasks(goal, [{ at, label, say, over, run: function*, take, prop, act, opt, need }], { need, order, limit })
  tasks(goal, list, o = {}) {
    const items = list.map((it, i) => ({ r: this.w.indoor ? T.reachM : T.reachOutdoorM, ...it, i, p: this.pos(it.at), done: false }));
    const req = items.filter(i => !i.opt), need = o.need ?? req.length;
    let busy = false, got = 0;
    const count = () => { if (need > 1) this.count(got, need, o.unit || ''); };
    const W = this.free(goal, () => got >= need && !busy, { ...o, target: () => this.open().find(i => !i.opt)?.p });
    this.items = items; this.order = !!o.order; count();
    for (const it of items) if (it.prop) it.obj = this.prop(it.prop, it.propAt || it.at, it.propOpts || {});
    this.useItem = it => {
      it.done = true; busy = true; const R = this.roam; if (R) R.busy = true; if (!it.opt) got++;
      this.me.face(it.p); this.me.b.stop(); this.sfx(it.sfx || (it.take ? 'pickup' : 'tick'));
      if (it.act || it.take) this.me.act(it.act || 'pick', 0.8);
      if (it.take && it.obj) it.obj.remove();
      if (it.tag) this.tag(it.tag, !!it.show);
      this.emit('use', it); if (!o.quiet) this.award(T.scoreTask); count();
      const self = this;
      this.fork((function* () {
        if (it.over) self.over(it.over, { now: true });
        if (it.say) yield self.say(it.say);
        if (it.run) yield it.run(self, it);
        busy = false; if (R) R.busy = false; self.buf.clear();
      })());
    };
    const fin = W.poll; W.poll = dt => { const r = fin(dt); if (r) { this.count(null); W.value = got; } return r; };
    return W;
  }
  open() { const L = this.items.filter(i => !i.done); if (!this.order) return L; const f = L.find(i => !i.opt); return L.filter(i => i.opt || i === f); }
  // One thing to walk up to and use.
  use(at, label, o = {}) { return this.tasks(o.goal || label, [{ at, label, ...o }], o); }
  get walking() { return !!this.roam && !this.talk && !this.choice; }
  steer(inp, dt, o = {}) {
    const me = this.me, ind = this.w.indoor;
    const sp = o.speed || (o.sneak ? T.sneakMps : inp.run || o.run ? (ind ? T.indoorRunMps : T.runMps) : ind ? T.indoorWalkMps : T.walkMps);
    me.gait = o.sneak ? 'sneak' : o.gait || 'walk';
    return me.b.move(this.w, inp.mx || 0, inp.mz || 0, sp * (o.mul || 1), dt, o.ghost);
  }
  walkAbout(dt, inp) {
    const R = this.roam;
    if (R.busy) { this.focus = null; this.buf.clear(); this.me.b.stop(); return; }
    this.steer(inp, dt, R);
    R.tick?.(dt, inp);
    if (this.roam !== R) return;
    this.focus = null; let best = 1e9; const ms = this.time * 1000;
    for (const it of this.open()) {
      if (it.at instanceof Person || typeof it.at === 'string' && this.cast[it.at] && !this.has(it.at)) it.p = this.pos(it.at);
      if (it.mark) continue;
      const d = dist2(this.me.b, it.p); if (d < it.r && d < best) { best = d; this.focus = it; }
    }
    if (inp.act) this.buf.press(ms);
    if (this.focus && this.buf.take(ms)) { const it = this.focus; this.focus = null; this.useItem(it); }
    else if (inp.act && !this.focus && this.items.some(i => !i.mark)) this.emit('nothing');
  }

  // ------------------------------------------------------------ gameplay
  play(name, o = {}) {
    const C = typeof name === 'function' ? name : this.games[name];
    if (!C) throw new Error(`No game called ${name}`);
    const W = new Wait(() => false);
    this.pending = { C, o, W, name: typeof name === 'string' ? name : C.id || C.name };
    // a game played in the middle of a walk hands the walk back afterwards
    if (this.roam) { this.pending.outer = { R: this.roam, items: this.items, order: this.order, goal: this.goalText, counter: this.counter, meters: this.meters, markers: this.markers }; this.items = []; this.order = false; this.counter = null; this.meters = {}; this.markers = []; this.focus = null; }
    this.fails = 0; this.begin();
    W.cancel = () => { if (this.pending?.W === W) { this.clearGame(); this.restore(this.pending); this.pending = null; } };
    return W;
  }
  begin() {
    const { C, o, name } = this.pending;
    this.me.halt(); this.kept = null;
    const was = this.me.anim;
    if (isSeated(this.me) && !o.seated && !C.seated) this.me.anim = 'idle';
    this.cam({ mode: 'follow' });
    const G = this.game = new C(this, o); G.name = name; G.tries = this.fails; G.was = was;
    G.start(); if (o.goal) this.goal(o.goal);
    if (isMash(G)) { G.mash = true; G.help = `${(o.hint || G.help || '').trim()} Or just hold the button.`.trim(); }
    this.emit('game', G);
  }
  clearGame() {
    const G = this.game; if (!G) return;
    G.cleanup(); this.game = null; this.goal(''); this.meters = {}; this.counter = null; this.clock = null; this.widget = null; this.markers = []; this.items = []; this.focus = null;
    this.me.b.stop(); this.me.gait = 'walk'; this.scaleT = 1; this.slowT = 0; this.order = false; this.emit('gameEnd', G);
  }
  restore(P) { const O = P.outer; if (!O || this.roam !== O.R) return; this.items = O.items; this.order = O.order; this.goalText = O.goal; this.counter = O.counter; this.meters = O.meters; this.markers = O.markers; }
  settle() {
    const G = this.game, P = this.pending;
    if (G.result) {
      const r = { ...G.result, tries: this.fails };
      const w = P.o.weight ?? 1; this.award(Math.round(T.scoreGame * r.score * w));
      if (w > 0) { this.stake += w; this.merit += w * Math.max(0, r.score - (r.skipped ? 0 : this.fails * T.retryCost)); }
      this.clearGame(); this.restore(P); this.pending = null; this.cam(this.roam ? { mode: 'follow', ...(this.roam.cam || {}) } : { mode: 'auto' }); this.emit(P.o.weight === 0 || P.o.quiet ? 'settled' : 'won', r); P.W.finish(r);
    } else { this.mode = 'fail'; this.failT = 0; this.failWhy = G.why; this.fails++; this.emit('fail', G.why); }
  }
  retry() { if (this.mode !== 'fail') return; this.clearGame(); this.mode = 'play'; this.emit('retry'); this.begin(); }
  pass() { if (this.mode !== 'fail') return; this.mode = 'play'; this.game.result = { score: 0, won: false, skipped: true }; this.settle(); }
  award(n) { this.score = Math.min(T.scoreMax, this.score + Math.max(0, Math.round(n))); }

  // ------------------------------------------------------------ interface
  goal(text) { this.goalText = text || ''; }
  // meter('nerve', 'Nerve', 0..1, { kind: 'good'|'bad'|'warn', text }) ; meter(id, null) removes it.
  meter(id, label, v, o = {}) { if (label === null) delete this.meters[id]; else this.meters[id] = { label, v: clamp(v, 0, 1), ...o }; }
  count(n, of, unit = '') { this.counter = n === null ? null : { n, of, unit }; }
  timer(sec) { this.clock = sec === null || sec === undefined ? null : Math.max(0, sec); }
  toast(text, kind = '') { this.emit('toast', { text, kind }); }
  hint(text) { this.emit('hint', text); }
  // A title at the edge of the screen.
  card(title, sub = '', sec = T.cardSec) { this.emit('card', { title, sub, sec }); return this.wait(sec); }
  // Gauges drawn at the screen edge by the HUD:
  //  { k: 'timing', v, lo, hi, label }  a sweeping cursor and its target zone
  //  { k: 'balance', v (-1..1), zone, label, left, right }
  //  { k: 'power', v, lo, hi, label }
  //  { k: 'beats', list: [{ t, lane, hit }], lanes, now }  rhythm lane
  //  { k: 'keys', list: ['act','left',...], at }  a sequence to press
  //  { k: 'grid', cols, cells: [{ text, on, mark }], at }  bingo and the like
  //  { k: 'score', a, b, an, bn }
  show(w) { this.widget = w; }
  mark(list) { this.markers = list || []; }

  // ------------------------------------------------------------ camera
  // cam({ mode: 'follow', dist, height, yaw, pitch, fixed }) | { mode: 'shot', pos, at, fov, to, atTo, dur, blend, dof, roll, track }
  // | { mode: 'frame', on: person|[people]|prop|point, kind, side } | { mode: 'fn', fn: (dt) => ({pos, at, fov, dof, focus}) } | { mode: 'auto' }
  // Frame kinds (core/lens.js): tight close mcu mid full wide low top profile ots insert two fisheye tele.
  // Frame options: side (radians off their facing), abs (world bearing), over (whose shoulder, for ots), part (bone, for insert),
  //   fov, size (frame height in m), zoom, lift, lead, x, eye, push, drift, roll, track (1 rides along, 0 holds), free, fixed, clear.
  // Any camera: handheld 0..1, dof, focus (metres, a person, a prop or a point), pull (focus speed), rig.
  cam(c) { this.camState = c || { mode: 'auto' }; this.camN++; this.camT = 0; if (c?.yaw !== undefined) this.camYaw = c.yaw; return this.camState; }
  // A point for the camera: [x,y,z], {x,y,z}, a person (their head) or an anchor lifted by h.
  point(p, h = 1.5) {
    if (Array.isArray(p) && p.length === 3) return { x: p[0], y: p[1], z: p[2] };
    const who = p instanceof Person ? p : typeof p === 'string' && !this.has(p) ? this.who(p) : null;
    if (who) return who.head;
    if (p && p.x !== undefined && p.y !== undefined && !p.b) return { x: p.x, y: p.y, z: p.z };
    const q = this.pos(p); return { x: q.x, y: q.y + h, z: q.z };
  }
  shot(pos, at, o = {}) { this.cam({ mode: 'shot', pos, at, fov: 45, ...o }); return o.dur ? this.wait(o.dur) : now(); }
  frame(on, kind = 'mid', o = {}) { this.cam({ mode: 'frame', on, kind, ...o }); return o.dur ? this.wait(o.dur) : now(); }
  follow(o = {}) { this.cam({ mode: 'follow', ...o }); }
  autoCam() { this.cam({ mode: 'auto' }); }

  // ------------------------------------------------------------ staging
  prop(model, at, o = {}) {
    const p = this.pos(at), id = o.id || `p${this.n++}`;
    const P = this.props[id] = { id, model, x: p.x + (o.dx || 0), y: (o.y ?? p.y) + (o.dy || 0), z: p.z + (o.dz || 0), ry: o.ry ?? p.ry, rx: o.rx || 0, rz: o.rz || 0, s: o.s || 1, hidden: !!o.hidden, v: 0, glow: o.glow || 0, tint: o.tint, on: o.on || null };
    P.remove = () => { if (this.props[id] === P) delete this.props[id]; if (P.col) this.w.remove(P.col); };
    if (o.solid) P.col = this.w.addBox(P.x, P.z, o.solid[0], o.solid[1], P.ry, o.solid[2] || 1.5);
    return P;
  }
  // Glide a prop to a place.
  glide(P, to, sec, o = {}) {
    const a = { x: P.x, y: P.y, z: P.z, ry: P.ry }, b = { ...a, ...(to.x !== undefined && !to.b ? to : this.pos(to)) }, arc = o.arc || 0;
    return this.tween(sec, u => { P.x = a.x + (b.x - a.x) * u; P.z = a.z + (b.z - a.z) * u; P.y = a.y + (b.y - a.y) * u + arc * 4 * u * (1 - u); P.ry = a.ry + wrap(b.ry - a.ry) * u; if (o.spin) P.rx = u * o.spin; }, o.ease || 'inOut');
  }
  tag(t, on = true) { if (on) this.tags.add(t); else this.tags.delete(t); }
  // o: { k, h, to: aim (makes it a spot), angle (radians), soft: 0..1, shadow: true|false }
  light(at, c = '#ffb070', i = 1, r = 8, o = {}) { const p = this.point(at, o.h ?? 2), id = `l${this.n++}`; const L = this.lights[id] = { p: [p.x, p.y, p.z], c, i, r, k: o.k || 'lamp' };
    if (o.to) { const q = this.point(o.to, 1.2); L.to = [q.x, q.y, q.z]; L.angle = o.angle ?? 0.6; L.soft = o.soft ?? 0.5; } if (o.shadow !== undefined) L.shadow = o.shadow;
    L.remove = () => delete this.lights[id]; return L; }
  // Shapes the light set on the people in shot. rig({ side: -1|1, angle, lift, key, fill, rim, color, rimColor, on }) | rig(false) | rig(null) for automatic.
  // The same object may ride on any camera as `rig`.
  rig(o) { this.rigState = o ?? this.sc.rig ?? null; return this.rigState; }
  emitter(k, at, o = {}) { const p = this.point(at, o.h ?? 0), id = `e${this.n++}`; const E = this.emitters[id] = { k, p: [p.x, p.y, p.z], ...o }; E.remove = () => delete this.emitters[id]; return E; }
  burst(kind, at, n = 12, s = 1, h = 1) { const p = this.point(at, h); this.emit('burst', { kind, p: [p.x, p.y, p.z], n, s }); }
  // Custom drawing in the browser: fn(kit) may return { update(dt), dispose() }. Never called in tests.
  gfx(fn) { const h = { fn, remove: () => { const i = this.draws.indexOf(h); if (i >= 0) this.draws.splice(i, 1); } }; this.draws.push(h); return h; }

  sfx(name, v = 1, r = 1) { this.emit('sfx', { name, v, r }); }
  music(name) { this.musicName = name || null; }
  amb(name) { this.ambName = name || null; }
  relight(name) { this.lookName = name; }
  // grade({ haze: 0.6 }, perSec)
  grade(o, rate = 4) { Object.assign(this.gradeTo, o); this.gradeRate = rate; if (rate === 0) { Object.assign(this.grades, o); this.gradeRate = 4; } }
  ungrade(rate = 4) { const o = {}; for (const k in this.gradeTo) o[k] = this.sc.grade?.[k] || 0; this.grade(o, rate); }
  fade(to = 1, sec = T.fadeSec) { this.fadeTo = to; this.fadeRate = sec > 0 ? 1 / sec : 1e9; if (sec <= 0) this.fadeV = to; return this.until(() => this.fadeV === to); }
  shake(k = 0.4) { this.emit('shake', k); }
  flash(k = 0.5) { this.emit('flash', k); }
  hitstop(ms = T.hitStopMs) { this.stopT = Math.max(this.stopT, ms / 1000); }
  slowmo(scale = 0.3, sec = 1) { this.scaleT = scale; this.slowT = sec; }
  // The film's signature: hold the frame and stamp a name on it.
  *freeze(title, sub = '', o = {}) {
    this.frozen = true; this.sfx('freeze'); this.flash(0.25); this.grade({ freeze: 1 }, 0);
    const before = this.camState;
    if (o.on) this.frame(o.on, o.kind || 'mid', { side: o.side, snap: true });
    this.emit('card', { title, sub, sec: o.sec || 2.2, stamp: true });
    if (o.say) yield this.say(o.say, { cam: false }); else yield this.wait(o.sec || 2.2);
    this.frozen = false; this.grade({ freeze: 0 }, 0); this.emit('card', null);
    if (o.on) this.cam(o.then || (this.game ? before : { mode: this.roam ? 'follow' : 'auto' }));
  }
  // Cut through black to a new arrangement.
  *cut(fn, sec = 0.3) { yield this.fade(1, sec); fn?.(this); this.camN++; yield this.fade(0, sec); }
}

// ---------------------------------------------------------------- autopilot
// Plays whatever is in front of it. Used by tests, attract mode and the trailer.
export function autopilot(d, { talk = false } = {}) {
  const inp = { x: 0, y: 0 };
  if (d.mode !== 'play') return inp;
  if (d.talk) { if (!talk) inp.act = true; else inp.skipAll = true; return inp; }
  if (d.choice) { inp.pick = d.choice.best; return inp; }
  if (d.game && !d.game.over) return { ...inp, ...d.game.pilot() };
  if (d.roam && !d.roam.busy) {
    if (d.focus) { inp.act = true; return inp; }
    const t = d.roam.target?.(); if (!t) return inp;
    return { ...inp, ...walkTo(d, t), run: true };
  }
  return inp;
}
// Stick input that walks the player to a point.
export function walkTo(d, t, who = d.me) {
  const b = who.b; let n = who.nav;
  if (!n || Math.hypot(n.t.x - t.x, n.t.z - t.z) > 1 || d.time - n.at > 2) n = who.nav = { t: { x: t.x, z: t.z }, at: d.time, pts: d.w.path(b, t) };
  while (n.pts.length > 1 && dist2(b, n.pts[0]) < 0.4) n.pts.shift();
  if (n.pts.length === 1 && dist2(b, n.pts[0]) < 0.3) n.pts[0] = { x: t.x, z: t.z };
  const p = n.pts[0] || t, l = dist2(b, p) || 1;
  return { mx: (p.x - b.x) / l, mz: (p.z - b.z) / l, x: 0, y: 1 };
}

// Runs a scene ahead in silence to learn which people and props it will bring in later.
export function rehearse(d, budgetMs = 120) {
  const models = new Set(), props = new Set(), t0 = Date.now(); let first = true;
  if (d.ch.live || d.sc.id === 'title') return { models: [], props: [] };
  const note = r => { for (const id in r.throngs) for (const m of r.throngs[id].models) models.add(m); for (const id in r.cast) { const a = r.cast[id]; models.add(a.model); if (a.held) props.add(a.held); } for (const id in r.props) props.add(r.props[id].model); };
  try {
    const r = new Director(d.ch, { load: (s, go) => { if (first) { first = false; go(); } }, on: e => { if (e === 'game' || e === 'use') note(r); } }, { games: d.games, layouts: d.layouts });
    r.rehearsal = true; r.flags = structuredClone(d.flags); r.start(d.si); note(r);
    for (let n = 0; n < 4000 && (r.mode === 'play' || r.mode === 'fail'); n++) {
      if (r.mode === 'fail') r.pass();
      r.update(1 / 15, autopilot(r));
      if (n % 6 === 0) { if (r.mode === 'play') note(r); if (Date.now() - t0 > budgetMs) break; }
    }
    r.teardown();
  } catch { /* the real run will say what is wrong */ }
  return { models: [...models], props: [...props] };
}
