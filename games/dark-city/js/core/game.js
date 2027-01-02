// The director. Runs a chapter scene by scene and beat by beat, owns the
// people and things in the scene, and speaks every line. No rendering here:
// the view reads this state and drains `events`.
import { F } from './feel.js';
import { CAST, VOICES } from './vocab.js';
import { buildSet, syncThing, thingPos } from './kit.js';
import { Actor, carry, anchor, ride, drive, tryJump, walkRoute, GAIT_SPEED } from './actor.js';
import { clamp, lerp, damp, turnTo, wrap, yawTo, dist2, EASE, rng } from './util.js';
import { TASKS } from './play.js';
import { Tuner } from './tuner.js';

export const blankInput = () => ({ mx: 0, my: 0, lx: 0, ly: 0, use: false, useP: false, tune: false, tuneP: false, jump: false, jumpP: false, run: false, sneak: false, up: 0, pick: -1, skip: false, next: false });

const list = c => (c == null ? [] : Array.isArray(c) ? c : [c]);
export const readTime = t => clamp(0.9 + t.length / F.readCharsPerSec, 1.6, 9);

// Which gift the Tune button is for each playable character.
export function giftOf(model) {
  if (!model) return 'watch';
  if (model.startsWith('john') || model.startsWith('stray')) return 'tune';
  if (model.startsWith('bumstead')) return 'inspect';
  if (model.startsWith('emma') || model === 'anna') return 'recall';
  if (model.startsWith('schreber')) return 'mix';
  return 'focus';
}

export class Game {
  constructor(o = {}) {
    this.o = o; // { sets, lines(chapter), voice: {dur(line), say(line), stop()}, assist }
    this.flags = {}; this.events = []; this.time = 0; this.score = 0; this.found = new Set(); this.notes = [];
    this.fails = 0; this.rand = rng(11); this.input = blankInput(); this.fast = false; this.ended = false;
    this.cam = { yaw: 0, pitch: 0.18, shot: null, shake: 0, n: 0 };
    this.stats = { steps: 0, perfect: 0, fails: 0, memories: 0, tuned: 0 };
    this.actors = new Map(); this.post = {}; this.ease = 0;
  }

  emit(type, d = {}) { if (!this.fast) this.events.push({ type, ...d }); }
  sfx(id, pos, vol = 1) { this.emit('sfx', { id, pos: pos && pos.slice(), vol }); }

  // ---------------------------------------------------------------- flow
  start(chapter, { scene = 0, beat = 0, flags } = {}) {
    this.chapter = chapter; this.script = this.o.lines(chapter.id);
    if (flags) this.flags = { ...flags };
    this.ended = false; this.score = 0; this.found = new Set(); this.notes = [];
    this.stats = { steps: 0, perfect: 0, fails: 0, memories: 0, tuned: 0 }; this.soul = 0;
    this.enter(clamp(scene, 0, chapter.scenes.length - 1), beat);
  }
  enter(si, beat = 0) {
    this.stopVoice();
    const sc = this.scene = this.chapter.scenes[si];
    this.si = si; this.bi = -1; this.task = null; this.runner = null; this.side = []; this.over = []; this.line = null; this.choice = null;
    this.vision = null; this.beamFx = null; this.ringing = false; this.tweens = []; this.fails = 0; this.failed = null; this.leaving = 0; this.slow = 0; this.stopT = 0;
    const def = typeof sc.set === 'string' ? this.o.sets[sc.set] : sc.set;
    if (!def) throw new Error(`${this.chapter.id}/${sc.id}: no set ${sc.set}`);
    this.setId = def.id || sc.set;
    const k = this.kit = buildSet(def, sc.opts || {});
    this.world = k.world; this.city = k.world.city; this.things = k.things;
    this.look = sc.look || k.def.look || (k.interior ? 'interior' : 'night');
    this.post = { ...(sc.post || {}) }; this.fade = 0; this.fadeColor = 0;
    this.music = sc.music || k.def.music || null; this.amb = sc.amb || k.def.amb || null; this.frozen = !!sc.frozen;
    this.intensity = 0; this.weather = sc.weather ?? k.def.weather ?? null; this.vista = {};
    if (this.city) { this.city.frozen = this.frozen; this.city.chaos = sc.chaos || 0; }
    this.actors = new Map(); this.me = null; this.watch = null;
    this.cam.shot = null; this.cam.shake = 0; this.cam.n++; this.cam.talk = null; this.cam.light = sc.light;
    this.health = F.healthMax; this.hurtT = 9; this.goal = ''; this.hint = ''; this.caption = ''; this.captionT = 0;
    this.canJump = !!sc.jump; this.canRun = sc.run ?? true; this.locked = false; this.sneaking = false;
    for (const id in sc.cast || {}) this.spawn(id, sc.cast[id]);
    if (sc.me) {
      const [model, at, o] = Array.isArray(sc.me) ? sc.me : [sc.me, sc.at, {}];
      this.me = this.actors.get(model) || this.spawn(model, [model, at || sc.at || 'start', o || sc.meo || {}]);
      this.cam.yaw = this.me.yaw; this.cam.pitch = sc.pitch ?? 0.16;
    } else { this.watch = { i: 0 }; }
    this.gift = giftOf(this.me?.model);
    this.power = sc.power ?? (this.gift === 'tune' ? this.chapter.power ?? 1 : 0);
    this.tuner = new Tuner(this);
    this.secrets = (sc.secrets || []).map((s, i) => ({ ...s, id: `${this.chapter.id}.${sc.id}.${i}`, taken: false }));
    this.sceneN = (this.sceneN || 0) + 1;
    for (const th of Object.values(this.things)) this.attach(th);
    this.emit('scene', { si });
    if (sc.init) this.runNow(sc.init);
    for (const a of this.actors.values()) this.settle(a);
    beat = clamp(beat, 0, Math.max(0, sc.beats.length - 1));
    if (beat > 0) {
      this.fast = true;
      try { for (let i = 0; i < beat; i++) { this.bi = i; this.skipBeat(sc.beats[i]); } } finally { this.fast = false; }
      this.cam.shot = null; this.fade = 0; this.line = null; this.over = []; this.side = [];
      if (this.me) this.cam.yaw = this.me.yaw;
    }
    this.bi = beat - 1; this.advance();
  }
  settle(a) {
    if (a.ride) { const th = this.things[a.ride]; if (th) ride(a, th); return; }
    if (a.fixed || a.fly) return;
    const f = this.world.floor(a.p[0], a.p[2], a.p[1], 0.6);
    if (f > -1e5 && Math.abs(f - a.p[1]) < 1.5) { a.p[1] = f; a.under = this.world.under; anchor(a); }
  }
  attach(th) {
    if (!th.on || !this.city) return;
    const b = this.city.get(th.on); if (!b) return;
    const [x, z] = b.world(th.home[0], th.home[2]);
    th.pos[0] = x; th.pos[1] = b.top + th.home[1]; th.pos[2] = z; syncThing(th);
  }

  spawn(id, spec) {
    let model = id, at = spec, o = {};
    if (Array.isArray(spec) && typeof spec[0] === 'string') { [model, at, o = {}] = spec; if (typeof o === 'string') o = { pose: o }; }
    else if (spec && typeof spec === 'object' && !Array.isArray(spec)) { o = spec; model = o.is || id; at = o.at; }
    const a = new Actor(id, model, o);
    // resolve the mark first: an actor may be named after the mark it stands on
    if (at === id) this.actors.delete(id);
    const m = at != null ? this.where(at) : null;
    this.actors.set(id, a);
    if (m) a.place(m.p, o.yaw ?? m.yaw);
    if (o.face) a.yaw = yawTo(a.p, this.pos(o.face));
    if (o.asleep && !a.pose) a.pose = 'sleepStand';
    this.settle(a);
    return a;
  }

  // Resolves a mark, actor, thing, building or literal point.
  where(ref) {
    if (ref == null) return { p: [0, 0, 0], yaw: 0 };
    if (Array.isArray(ref)) return { p: ref.length === 2 ? [ref[0], this.kit.y, ref[1]] : ref.slice(0, 3), yaw: ref[3] ?? 0, raw: true };
    if (ref instanceof Actor) return { p: ref.p.slice(), yaw: ref.yaw };
    const a = ref === 'me' ? this.me : this.actors.get(ref);
    if (a) return { p: a.p.slice(), yaw: a.yaw };
    const m = this.kit.marks[ref];
    if (m) {
      if (m.b) { const b = this.city.get(m.b); const [x, z] = b.world(m.dx, m.dz); return { p: [x, b.top, z], yaw: m.yaw + b.yaw }; }
      return { p: m.p.slice(), yaw: m.yaw };
    }
    const th = this.things[ref];
    if (th) return { p: thingPos(th), yaw: th.yaw };
    const b = this.city?.get(ref);
    if (b) return { p: [b.x, b.top, b.z], yaw: b.yaw };
    throw new Error(`${this.chapter.id}/${this.scene.id}: unknown place "${ref}" in ${this.setId}`);
  }
  pos(ref) { return this.where(ref).p; }
  // The point to look or aim at.
  aim(ref) {
    if (typeof ref === 'string') {
      const a = ref === 'me' ? this.me : this.actors.get(ref);
      if (a) return a.head();
      const th = this.things[ref];
      if (th && !this.kit.marks[ref]) { const p = thingPos(th); p[1] += th.lift; return p; }
      const b = !this.kit.marks[ref] && this.city?.get(ref);
      if (b) return [b.x, b.y + Math.max(2, b.h * 0.7), b.z];
      const p = this.pos(ref); p[1] += 1; return p;
    }
    if (ref instanceof Actor) return ref.head();
    return this.pos(ref);
  }
  actor(id) {
    if (id instanceof Actor) return id;
    const a = id === 'me' ? this.me : this.actors.get(id);
    if (!a) throw new Error(`${this.chapter.id}/${this.scene.id}: no actor "${id}"`);
    return a;
  }
  thing(id) { const t = this.things[id]; if (!t) throw new Error(`${this.chapter.id}/${this.scene.id}: no thing "${id}" in ${this.setId}`); return t; }

  advance() {
    const beats = this.scene.beats;
    for (;;) {
      this.bi++;
      if (this.bi >= beats.length) { this.task = null; this.goal = ''; this.leaving = 0.001; this.emit('leave'); return; }
      const b = beats[this.bi];
      if (b.when && !this.test(b.when)) continue;
      this.begin(b); return;
    }
  }
  test(w) { return typeof w === 'function' ? w(this) : w[0] === '!' ? !this.flags[w.slice(1)] : !!this.flags[w]; }
  begin(b) {
    const T = TASKS[b.k];
    if (!T) throw new Error(`unknown beat ${b.k}`);
    this.ease = Math.min(F.easeMax, this.fails * F.easePerFail) + (this.o.assist ? 0.4 : 0);
    this.goal = b.goal || ''; this.hint = b.hint || ''; this.beatT = 0; this.health = F.healthMax;
    this.task = new T(this, b);
    this.task.start?.();
    if (b.pre) this.runSide(b.pre);
    if (b.over) this.sayOver(b.over);
    if (b.k !== 'cut') this.emit('beat', { si: this.si, bi: this.bi });
  }
  finish(bonus = 0) {
    const b = this.scene.beats[this.bi], t = this.task;
    t?.end?.();
    if (t?.after) return this.advance();
    if (b.k !== 'cut' && b.k !== 'do') { this.stats.steps++; this.score += F.scoreStep + bonus; this.emit('deed', { k: b.k }); }
    this.fails = 0; this.task = null; this.goal = ''; this.hint = '';
    this.tuner.release();
    if (b.then) { this.task = new TASKS.cut(this, { k: 'cut', cmds: list(b.then), free: b.free }); this.task.after = true; this.task.start(); return; }
    this.advance();
  }
  fail(why) {
    if (this.failed) return;
    this.failed = { why, t: 0 }; this.stats.fails++; this.fails++;
    this.emit('fail', { why }); this.sfx('sting');
  }
  retry() {
    const fails = this.fails, score = this.score, stats = this.stats, found = this.found, notes = this.notes;
    this.enter(this.si, this.bi);
    Object.assign(this, { score, stats, found, notes, fails });
    for (const s of this.secrets) if (found.has(s.id)) s.taken = true;
    this.task?.end?.(); this.side = []; this.over = []; this.stopVoice(); this.line = null;
    this.begin(this.scene.beats[this.bi]);
  }
  // Applies the outcome of a beat at once.
  skipBeat(b) {
    if (b.when && !this.test(b.when)) return;
    if (b.pre) this.runNow(b.pre);
    const T = TASKS[b.k];
    if (b.k === 'cut' || b.k === 'do') this.runNow(b.cmds);
    else { const t = new T(this, b); t.skip(); t.end?.(); }
    if (b.then) this.runNow(b.then);
    for (const a of this.actors.values()) this.settle(a);
  }
  skip() {
    if (!this.task || this.leaving) return;
    const b = this.scene.beats[this.bi], after = this.task.after;
    this.task.end?.(); this.task = null; this.stopVoice(); this.line = null; this.choice = null; this.over = []; this.side = []; this.failed = null;
    this.tuner.release(); this.tweens.forEach(t => t(1e9)); this.tweens = [];
    this.fast = true;
    try {
      if (after) this.runNow(b.then); else this.skipBeat(b);
    } finally { this.fast = false; }
    this.cam.shot = null; this.cam.talk = null; this.fade = 0; this.locked = false; this.vision = null; this.beamFx = null; this.ringing = false;
    if (this.me) this.cam.yaw = this.me.yaw;
    this.emit('resync');
    this.advance();
  }

  // ---------------------------------------------------------------- commands
  runNow(cmds) { const was = this.fast; this.fast = true; try { const r = this.seq(cmds); let n = 0; while (!r(1e3) && n++ < 500); } finally { this.fast = was; } }
  runSide(cmds) { if (this.fast) return this.runNow(cmds); const r = this.seq(cmds); if (!r(0)) this.side.push(r); }
  // Returns tick(dt) -> finished.
  seq(cmds) {
    const c = list(cmds); let i = 0, cur = null;
    return dt => {
      for (;;) {
        if (cur) { if (!cur(dt)) return false; cur = null; dt = 0; }
        if (i >= c.length) return true;
        cur = this.exec(c[i++]) || null;
        if (cur && this.fast) { let n = 0; while (!cur(1e3) && n++ < 200); cur = null; }
      }
    };
  }
  timer(s) { let t = 0; return dt => (t += dt) >= s; }
  tween(dur, fn, ease = 'inOut') {
    if (this.fast || !(dur > 0)) { fn(1); return null; }
    let t = 0; const e = EASE[ease] || EASE.inOut;
    return dt => { t += dt; const u = Math.min(1, t / dur); fn(e(u)); return u >= 1; };
  }
  // A command that may run in the background.
  bg(c, tick) { if (tick && c.bg) { if (this.fast) { while (!tick(1e3)); } else this.tweens.push(tick); return null; } return tick; }

  exec(c) {
    if (c == null) return null;
    if (typeof c === 'string') return this.speak(c);
    if (typeof c === 'number') return this.fast ? null : this.timer(c);
    if (typeof c === 'function') return c(this) || null;
    if (Array.isArray(c)) return this.seq(c);
    const C = COMMANDS;
    for (const key in c) if (C[key]) return this.bg(c, C[key](this, c[key], c));
    throw new Error(`${this.chapter.id}: unknown command ${JSON.stringify(c)}`);
  }

  // ---------------------------------------------------------------- speech
  group(g) {
    if (Array.isArray(g)) return g;
    const [name, range] = g.split(':');
    const L = this.script[name];
    if (!L) throw new Error(`${this.chapter.id}: no lines "${g}"`);
    if (!range) return L;
    const [a, b] = range.split('-').map(Number);
    return L.slice(a - 1, b || a);
  }
  speakerOf(l) {
    const alias = this.scene.voices?.[l.who];
    if (alias !== undefined) return alias ? this.actors.get(alias) || null : null;
    if (/^(phone|radio|pa|echo|wall)$/.test(l.fx)) return null;
    const a = this.actors.get(l.who);
    if (a && a.show) return a;
    const base = l.who.split('_')[0];
    for (const x of this.actors.values()) if (x.show && x.model.split('_')[0] === base) return x;
    return a || null;
  }
  nameOf(l) {
    const n = this.scene.names?.[l.who] ?? this.chapter.names?.[l.who];
    if (n !== undefined) return n;
    return CAST[l.who]?.[0] || VOICES[l.who] || '';
  }
  startLine(l, over = false) {
    const a = this.speakerOf(l), dur = this.o.voice?.dur(l) || 0;
    const inner = l.fx === 'mind';
    this.line = { l, a, t: 0, dur: dur || readTime(l.text), voiced: !!dur, over, inner, name: this.nameOf(l) };
    if (a) { a.mood = l.mood; a.moodT = 6; }
    this.o.voice?.say(l);
    this.emit('line', { line: this.line });
    return this.line;
  }
  stopVoice() { if (this.line) { if (this.line.a) this.line.a.talk = 0; this.o.voice?.stop(); this.line = null; } }
  speak(g, c = {}) {
    const L = this.group(g);
    if (this.fast) { for (const l of L) { const h = c.on?.[L.indexOf(l) + 1]; if (h) this.runNow(h); } return null; }
    let i = -1, gap = 0;
    if (!c.keep) this.over = []; this.stopVoice();
    const next = () => {
      i++;
      if (i >= L.length) { this.cam.talk = null; return true; }
      const h = c.on?.[i + 1]; if (h) this.runSide(h);
      const ln = this.startLine(L[i]);
      if (!c.free) this.cam.talk = { a: ln.a, i, lines: L, fixed: c.cam, light: c.light, subject: c.subject };
      return false;
    };
    if (next()) return null;
    return dt => {
      if (gap > 0) { gap -= dt; if (gap > 0) return false; return next(); }
      const ln = this.line;
      if (!ln) return next();
      if (ln.t >= ln.dur || (this.input.next && ln.t > F.lineMinSec) || this.skipTalk) {
        const hurried = ln.t < ln.dur; this.input.next = false;
        this.stopVoice();
        if (hurried) return next();
        gap = c.gap ?? F.lineGapSec;
      }
      return false;
    };
  }
  sayOver(g) { if (this.fast) return; this.over.push(...this.group(g)); }

  // ---------------------------------------------------------------- frame
  update(dt, input) {
    this.input = input || blankInput();
    if (this.ended) return;
    if (this.stopT > 0) { this.stopT -= dt; return; }
    if (this.slow > 0) { this.slow -= dt; dt *= F.slowMoScale; }
    this.time += dt; this.beatT += dt;
    const inp = this.input;

    if (this.leaving) {
      this.leaving += dt; this.fade = Math.min(1, this.leaving / 0.5);
      if (this.leaving > 0.55) {
        if (this.si + 1 < this.chapter.scenes.length) this.enter(this.si + 1);
        else { this.ended = true; this.score += F.scoreChapter; this.stopVoice(); this.emit('end'); }
      }
      return;
    }
    if (this.failed) {
      this.failed.t += dt;
      if (this.failed.t > F.retrySec || (this.failed.t > 0.5 && inp.useP)) this.retry();
      return;
    }

    // speech
    if (this.line) {
      const ln = this.line; ln.t += dt;
      if (ln.a && !ln.inner) ln.a.talk = ln.t < ln.dur ? 1 : 0;
      if (ln.over && ln.t > ln.dur + F.lineGapSec) this.stopVoice();
    } else if (this.over.length) this.startLine(this.over.shift(), true);
    if (this.captionT > 0) { this.captionT -= dt; if (this.captionT <= 0) this.caption = ''; }

    // world
    if (this.city) { this.churn(dt); this.city.update(dt); }
    for (let i = this.tweens.length - 1; i >= 0; i--) if (this.tweens[i](dt)) this.tweens.splice(i, 1);
    for (const th of Object.values(this.things)) { if (th.on) this.attach(th); if (th.tick) th.tick(th, dt, this); }
    for (const a of this.actors.values()) carry(a, this.world);

    for (let i = this.side.length - 1; i >= 0; i--) if (this.side[i]?.(dt)) this.side.splice(i, 1);

    // control
    this.cam.yaw -= inp.lx; this.cam.pitch = clamp(this.cam.pitch + inp.ly, F.pitchMin, F.pitchMax);
    const t = this.task;
    if (t) {
      const free = t.free && !this.locked;
      if (this.me) {
        this.tuner.update(dt, inp, free);
        if (free && !t.moves) this.walk(dt, inp);
        else if (!t.moves) this.walk(dt, blankInput());
      }
      if (free) this.secretsStep(inp);
      if (this.task === t && t.update(dt, inp) && this.task === t && !this.failed) this.finish(t.bonus || 0);
    }

    for (const a of this.actors.values()) this.live(a, dt);
    this.hurtT += dt;
    if (this.hurtT > F.regenDelaySec && this.health < F.healthMax) this.health = Math.min(F.healthMax, this.health + F.regenPerSec * dt);
    this.cam.shake = Math.max(0, this.cam.shake - F.shakeDecay * dt);
  }

  // Background restlessness of the city while the machines work.
  churn(dt) {
    const c = this.city; if (!c.churn) return;
    c.churnT = (c.churnT || 0) - dt;
    if (c.churnT > 0) return;
    c.churnT = 1.2 / c.churn;
    const pool = c.list.filter(b => !b.fixed && !b.tunable && !b.anim && !b.goal && !b.keep);
    if (!pool.length) return;
    const b = this.rand.pick(pool), r = this.rand;
    const to = { h: clamp(b.home.h * r.range(0.5, 1.7), 4, 140) };
    if (r() < 0.3) to.twist = r.range(-0.8, 0.8);
    if (r() < 0.25 && !b.style2) { to.style2 = r.pick(['deco', 'gothic', 'victorian', 'tenement', 'mansion']); to.morph = 1; }
    c.to(b, to, r.range(4, 8), { ease: 'grind' });
  }

  walk(dt, inp) {
    const a = this.me;
    if (a.route || a.ride || a.fixed) return;
    let mx = inp.mx, my = inp.my; const mag = Math.min(1, Math.hypot(mx, my));
    const busy = this.tuner.holding;
    if (busy || this.choice) { mx = my = 0; }
    const yaw = this.cam.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw);
    // screen right is (-cos, sin)
    let wx = fx * my - fz * mx, wz = fz * my + fx * mx;
    const L = Math.hypot(wx, wz) || 1;
    const running = (inp.run || this.task?.run) && this.canRun && !this.sneaking;
    let sp = this.sneaking || inp.sneak ? F.sneakMps : running ? F.runMps : this.kit.interior ? F.walkMps : F.walkOutMps;
    if (a.gait === 'limp') sp = Math.min(sp, 1.6);
    sp *= (this.task?.pace || 1) * (mag > 0 ? Math.min(1, mag * 1.15) : 0);
    wx = wx / L * sp; wz = wz / L * sp;
    if (mag > 0.1 && a.pose && !this.task?.keepPose) a.pose = null;
    if (mag > 0.1) a.faceTo = null;

    if (a.fly) {
      const wy = (inp.jump ? 1 : 0) * 8 + (inp.up || 0) * 8 - Math.sin(this.cam.pitch - 0.15) * my * 10;
      const s = F.flyMps * (inp.run ? 1.6 : 1);
      drive(a, this.world, fx * my * s - fz * mx * s, fz * my * s + fx * mx * s, dt, { wy, keepYaw: true });
      a.yaw = turnTo(a.yaw, yaw, 6 * dt); a.pose = 'float';
      return;
    }
    // dodge
    a.dodgeCd = (a.dodgeCd || 0) - dt;
    if (this.task?.dodge && inp.jumpP && a.dodgeCd <= 0) {
      a.dodge = F.dodgeSec; a.dodgeCd = F.dodgeCooldownSec;
      const d = mag > 0.1 ? [wx / (sp || 1), wz / (sp || 1)] : [-Math.sin(a.yaw), -Math.cos(a.yaw)];
      a.dodgeDir = d; this.sfx('whoosh', a.p, 0.6); this.emit('act', { a, name: 'stumble' });
    }
    if (a.dodge > 0) { a.dodge -= dt; drive(a, this.world, a.dodgeDir[0] * F.dodgeMps, a.dodgeDir[1] * F.dodgeMps, dt, { instant: true, keepYaw: true, jump: this.canJump }); return; }

    if (this.canJump && tryJump(a, inp.jumpP, inp.jump, dt)) this.emit('act', { a, name: 'jump' });
    if (a.pose && mag <= 0.1 && !a.knock[0]) { a.v[0] = a.v[2] = 0; a.speed = 0; if (a.ground) return; }
    drive(a, this.world, wx, wz, dt, { jump: this.canJump, keepYaw: busy || this.tuner.facing });
    if (a.landed) { if (a.landed > 6) { this.emit('fx', { name: 'dust', pos: a.p.slice(), scale: 0.6 }); this.sfx('thud', a.p, 0.5); } a.landed = 0; }
    if (a.ground) {
      a.safeT = (a.safeT || 0) + dt;
      if (a.safeT > 0.5) { a.safeT = 0; const u = a.under; if (!u || !u.vel || u.contains(a.p[0], a.p[2], -1.5)) { a.safe = a.p.slice(); a.safeOn = u && u.vel ? { b: u, l: u.local(a.p[0], a.p[2]) } : null; } }
      a.stride += a.speed * dt;
      const st = a.speed > 3 ? F.runStrideM : F.strideM;
      if (a.stride > st) { a.stride = 0; this.sfx(this.kit.surface, a.p, a.speed > 3 ? 0.7 : 0.45); }
    } else if (a.p[1] < a.safe[1] - (this.scene.fall ?? F.fallResetM) || a.p[1] < -200) this.rescue();
  }
  rescue() {
    const a = this.me; let p = a.safe;
    if (a.safeOn) { const [x, z] = a.safeOn.b.world(...a.safeOn.l); p = [x, a.safeOn.b.top, z]; }
    a.place(p); this.settle(a); this.emit('blink'); this.hurt(8, true);
  }
  hurt(n, force) {
    if (!force && (this.hurtT < F.mercySec || this.me?.dodge > 0)) return false;
    n *= 1 - this.ease * 0.8;
    if (this.health < F.healthMax * F.lastSliver) n *= F.lastSliverMul;
    this.health -= n; this.hurtT = 0; this.shake(0.35);
    this.emit('hurt', { n }); this.emit('act', { a: this.me, name: 'hit' }); this.sfx('punch', this.me?.p);
    if (this.health <= 0) { this.health = 0; this.fail(this.task?.b.lost || 'You were overcome.'); }
    return true;
  }
  shake(k) { this.cam.shake = Math.min(1, this.cam.shake + k); }
  hitStop(ms = F.hitStopMs) { this.stopT = ms / 1000; }
  note(text, s = 4) { this.caption = text; this.captionT = s; }

  live(a, dt) {
    if (a.ride) { const th = this.things[a.ride]; if (th) ride(a, th); a.speed = 0; }
    else if (a.route) walkRoute(a, this.world, dt);
    else {
      if (a !== this.me && !a.driven) {
        a.speed = 0;
        if (a.follow && a.show) {
          const t = this.actor(a.follow), d = dist2(a.p, t.p);
          if (d > 3) { const pts = this.world.path(a.p, t.p, { limit: 1500 }); const last = pts[pts.length - 1]; const k = Math.max(0, 1 - 1.8 / Math.max(d, 2)); if (pts.length === 1) { last[0] = lerp(a.p[0], last[0], k); last[2] = lerp(a.p[2], last[2], k); } a.route = { pts, i: 0, speed: d > 7 ? 4.5 : 1.8 }; }
        }
        if (Math.abs(a.knock[0]) + Math.abs(a.knock[1]) > 0.05) drive(a, this.world, 0, 0, dt, { keepYaw: true });
        else a.knock[0] = a.knock[1] = 0;
      }
      if (a.faceTo != null) { a.yaw = turnTo(a.yaw, a.faceTo, 5 * dt); if (Math.abs(a.yaw - a.faceTo) < 0.01) a.faceTo = null; }
    }
    if (a.moodT > 0) { a.moodT -= dt; if (a.moodT <= 0) a.mood = a.baseMood || 'calm'; }
    if (a !== this.me || !this.tuner.active) a.tune = damp(a.tune, a.tuning || 0, 6, dt);
    // eyes
    let look = null;
    if (!a.asleep && a.show) {
      if (a.lookAt) { const o = a.lookAt === 'me' ? this.me : a.lookAt instanceof Actor ? a.lookAt : this.actors.get(a.lookAt); look = o ? o.face() : this.aim(a.lookAt); }
      else if (this.line?.a && this.line.a !== a && !this.line.inner && dist2(a.p, this.line.a.p) < 8) look = this.line.a.face();
      else if (this.line?.a === a && this.cam.talk) { const o = this.partner(a); if (o) look = o.face(); }
      else if (a !== this.me && this.me && !a.driven && dist2(a.p, this.me.p) < 4) look = this.me.face();
      // someone held from behind, or holding them, looks past to whoever faces them
      if (look && !a.lookAt && Math.abs(wrap(yawTo(a.p, look) - a.yaw)) > 1.6 && dist2(a.p, look) < 1.2) look = this.me && a !== this.me && this.me.show && Math.abs(wrap(yawTo(a.p, this.me.p) - a.yaw)) < 1.2 ? this.me.face() : null;
    }
    a.look = look;
    anchor(a);
  }
  // Whom a speaker is addressing.
  partner(a) {
    const L = this.cam.talk?.lines || [];
    let best = null, bd = 12;
    for (const l of L) { const o = this.speakerOf(l); if (o && o !== a && o.show) { const d = dist2(o.p, a.p); if (d < bd) { bd = d; best = o; } } }
    if (!best && this.me && this.me !== a && dist2(this.me.p, a.p) < 10) best = this.me;
    return best;
  }

  // Hidden fragments of memory, revealed by holding Focus.
  secretsStep() {
    if (!this.me) return;
    for (const s of this.secrets) {
      if (s.taken) continue;
      const p = s.p ||= this.aim(s.at);
      s.d = dist2(p, this.me.p);
      s.seen = s.d < 14 && (this.tuner.focus > 0.2 || s.d < 3 || s.open);
      if (s.d < 1.6 && Math.abs(p[1] - 1 - this.me.p[1]) < 2.5 && (s.seen || s.found)) this.collect(s);
    }
  }
  collect(s) {
    s.taken = true; this.found.add(s.id); this.stats.memories++; this.score += F.scoreMemory;
    this.notes.push({ title: s.title, text: s.text });
    this.note(`${s.title}. ${s.text}`, 6); this.sfx('found'); this.emit('fx', { name: 'memoryFlash', pos: s.p || this.aim(s.at), scale: 0.5 });
    this.emit('memory', { id: s.id, title: s.title });
    this.tuner.will = F.willMax;
  }

  moveTo(a, to, o = {}) {
    const m = Array.isArray(to) && typeof to[0] === 'string' ? null : typeof to === 'string' && this.kit.paths[to] ? null : this.where(to);
    let pts;
    if (!m) pts = (typeof to === 'string' ? this.kit.paths[to] : to.map(r => this.pos(r))).map(p => p.slice());
    else pts = o.direct || o.free || this.fast ? [m.p] : this.world.path(a.p, m.p);
    const end = pts[pts.length - 1], yaw = o.yaw ?? (m && !m.raw && typeof to === 'string' && this.kit.marks[to] ? m.yaw : null);
    if (this.fast) { a.place(end, yaw ?? yawTo(a.p, end)); if (o.pose !== undefined) a.pose = o.pose; this.settle(a); return null; }
    const gait = o.gait || a.gait || 'walk';
    a.pose = null; a.faceTo = null; a.walkGait = gait;
    const r = a.route = { pts, i: 0, speed: o.speed || GAIT_SPEED[gait] || 1.5, yaw, pose: o.pose, free: !!o.free };
    return () => r.done || a.route !== r;
  }
}

// ---------------------------------------------------------------- command table
const pair = v => (Array.isArray(v) ? v : [v]);
export const COMMANDS = {
  say: (g, v, c) => g.speak(v, c),
  over: (g, v) => { g.sayOver(v); },
  wait: (g, v) => (g.fast ? null : g.timer(v)),
  all: (g, v) => { const rs = v.map(c => g.seq(c)).filter(r => !r(0)); return rs.length ? dt => { for (let i = rs.length - 1; i >= 0; i--) if (rs[i](dt)) rs.splice(i, 1); return !rs.length; } : null; },
  seq: (g, v) => g.seq(v),
  side: (g, v) => { g.runSide(v); },
  fn: (g, v) => v(g) || null,
  flag: (g, v, c) => { g.flags[v] = c.v ?? true; },
  soul: (g, v, c) => { const k = 'soul.' + (c.id || g.chapter.id + g.si + '.' + g.bi); if (g.flags[k] === undefined) { g.flags[k] = v; g.soul = (g.soul || 0) + v; g.emit('soul', { v }); } },
  if: (g, v, c) => g.seq(g.test(v) ? c.then : c.else),

  move: (g, [who, to], c) => g.moveTo(g.actor(who), to, c),
  place: (g, [who, to], c) => { const a = g.actor(who), m = g.where(to); a.ride = null; a.place(m.p, c.yaw ?? m.yaw); if (c.pose !== undefined) a.pose = c.pose; g.settle(a); if (a === g.me) { g.cam.yaw = a.yaw; g.cam.n++; } },
  face: (g, [who, to]) => { const a = g.actor(who), y = typeof to === 'number' ? to : yawTo(a.p, g.pos(to)); if (g.fast) a.yaw = y; else a.faceTo = y; },
  look: (g, [who, to]) => { g.actor(who).lookAt = to || null; },
  pose: (g, [who, p]) => { g.actor(who).pose = p || null; },
  upper: (g, [who, p]) => { g.actor(who).overlay = p || null; },
  gait: (g, [who, p]) => { g.actor(who).gait = p || null; },
  mood: (g, [who, m]) => { const a = g.actor(who); a.mood = a.baseMood = m; },
  act: (g, [who, name], c) => { const a = g.actor(who); g.emit('act', { a, name, hold: c.hold, rate: c.rate, at: c.at, o: c.o }); if (c.then) a.pose = c.then; return c.dur && !g.fast ? g.timer(c.dur) : null; },
  hold: (g, [who, item]) => { g.actor(who).held = item || null; },
  show: (g, v, c) => { for (const id of pair(v)) { const a = id === 'me' ? g.me : g.actors.get(id); if (a) { a.show = true; if (c.at) { const m = g.where(c.at); a.place(m.p, m.yaw); g.settle(a); } } else { const t = g.thing(id); t.show = true; syncThing(t); } } },
  hide: (g, v) => { for (const id of pair(v)) { const a = id === 'me' ? g.me : g.actors.get(id); if (a) { a.show = false; a.route = null; } else { const t = g.thing(id); t.show = false; syncThing(t); } } },
  spawn: (g, [id, spec]) => { g.spawn(id, spec); },
  swap: (g, [who, model]) => { const a = g.actor(who); a.model = model; a.h = CAST[model]?.[2] || a.h; a.warped++; },
  sleep: (g, v, c) => { for (const id of v === '*' ? [...g.actors.keys()].filter(k => g.actors.get(k) !== g.me) : pair(v)) { const a = g.actor(id); a.asleep = true; a.route = null; a.pose = c.pose || (/^sit/.test(a.pose || '') ? 'sleepSlump' : 'sleepStand'); } },
  wake: (g, v, c) => { for (const id of v === '*' ? [...g.actors.keys()] : pair(v)) { const a = g.actor(id); if (!a.asleep) continue; a.asleep = false; a.pose = c.pose ?? (a.pose === 'sleepSlump' ? 'sit' : null); } },
  ride: (g, [who, th, seat], c) => { const a = g.actor(who); a.ride = th; a.seat = seat || [0, 0, 0]; if (c.pose !== undefined) a.pose = c.pose; if (th) ride(a, g.thing(th)); else { a.warped++; } },
  follow: (g, [who, to]) => { g.actor(who).follow = to || null; },
  tuning: (g, [who, k]) => { g.actor(who).tuning = k; },
  actor: (g, [who, props]) => { Object.assign(g.actor(who), props); },
  // How a body meets the world: free-form data read by js/perform/. null lets go.
  touch: (g, [who, spec]) => { g.actor(who).touch = spec || null; },
  // Light for the faces in frame until changed: free-form data read by js/gfx/, false for none, null for the default.
  shotLight: (g, v) => { g.cam.light = v ?? undefined; },
  // Hands control to another actor in the scene.
  control: (g, who, c) => { g.me = who ? g.actor(who) : null; g.gift = giftOf(g.me?.model); g.power = c.power ?? (g.gift === 'tune' ? g.chapter.power ?? 1 : 0); if (g.me) { g.me.follow = null; g.cam.yaw = g.me.yaw; } g.cam.n++; },
  power: (g, v) => { g.power = v; },

  cam: (g, v, c) => {
    if (g.fast) return null;
    if (!v) { g.cam.shot = null; g.cam.freed = (g.cam.freed || 0) + 1; if (g.me && c.behind !== false) g.cam.yaw = c.yaw ?? g.me.yaw; g.cam.n++; return null; }
    const s = typeof v === 'string' ? g.kit.shots[v] : v;
    if (!s) throw new Error(`${g.chapter.id}: no shot "${v}" in ${g.setId}`);
    g.cam.shot = { ...s, ...c, cam: undefined, t: 0, n: ++g.cam.n };
    return c.stay ? g.timer(c.stay) : null;
  },
  behind: (g, v) => { g.cam.freed = (g.cam.freed || 0) + 1; if (g.me) { g.cam.yaw = typeof v === 'number' ? v : g.me.yaw; g.cam.n++; } },

  set: (g, [id, v], c) => { const t = g.thing(id), v0 = t.v; if (c.sfx) g.sfx(c.sfx, t.pos); return g.tween(c.dur ?? 0.6, u => { t.v = lerp(v0, v, u); syncThing(t); }, c.ease); },
  shift: (g, [id, to], c) => {
    const t = g.thing(id), p0 = t.pos.slice(), p1 = g.pos(to), y0 = t.yaw, y1 = c.yaw ?? y0;
    return g.tween(c.dur ?? 1, u => { for (let i = 0; i < 3; i++) t.pos[i] = lerp(p0[i], p1[i], u); if (c.arc) t.pos[1] += Math.sin(u * Math.PI) * c.arc; t.yaw = lerp(y0, y1, u); syncThing(t); }, c.ease);
  },
  // Moves a thing along a path of points, facing the way it goes.
  along: (g, [id, path], c) => {
    const t = g.thing(id), pts = [t.pos.slice(), ...(typeof path === 'string' ? g.kit.paths[path] : path.map(r => g.pos(r)))];
    const seg = []; let L = 0; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]); seg.push(d); L += d; }
    return g.tween(c.dur ?? L / (c.speed || 8), u => {
      let d = u * L, i = 0; while (i < seg.length - 1 && d > seg[i]) d -= seg[i++];
      const k = seg[i] ? Math.min(1, d / seg[i]) : 1, a = pts[i], b = pts[i + 1];
      for (let j = 0; j < 3; j++) t.pos[j] = lerp(a[j], b[j], k);
      if (c.turn !== false && seg[i] > 0.01) { const y = yawTo(a, b); t.yaw = g.fast || u >= 1 ? y : turnTo(t.yaw, y, 0.08); }
      syncThing(t);
    }, c.ease || 'linear');
  },
  prop: (g, [id, props]) => { const t = g.thing(id); Object.assign(t, props); syncThing(t); },

  city: (g, [id, to], c) => {
    const ids = id === '*' ? g.city.list.filter(b => !b.fixed).map(b => b.id) : pair(id);
    let left = 0;
    ids.forEach((i, n) => {
      const b = g.city.get(i); if (!b) throw new Error(`${g.chapter.id}: no building ${i}`);
      const tgt = typeof to === 'function' ? to(b, n) : to;
      if (g.fast) { g.city.to(b, tgt, 0); return; }
      left++; g.city.to(b, tgt, c.dur ?? 4, { ease: c.ease || 'grind', delay: (c.delay || 0) + (c.stagger || 0) * n, done: () => left-- });
    });
    if (!g.fast && c.sfx !== null) g.sfx(c.sfx || 'rumble', null, 0.8);
    if (c.shake) g.shake(c.shake);
    let t = 0; const max = (c.dur ?? 4) + (c.delay || 0) + (c.stagger || 0) * ids.length + 0.1;
    return left ? dt => (t += dt) > max || left <= 0 : null;
  },
  chaos: (g, v, c) => { if (g.city) { g.city.chaos = v; g.city.churn = c.churn ?? v; } },
  freeze: (g, v) => { g.frozen = v; if (g.city) g.city.frozen = v; g.emit('freeze', { on: v }); },
  vista: (g, v, c) => { const from = { ...g.vista }; return g.tween(c.dur ?? 0, u => { for (const k in v) g.vista[k] = lerp(from[k] ?? 0, v[k], u); }); },

  music: (g, v) => { g.music = v; },
  amb: (g, v) => { g.amb = v; },
  heat: (g, v) => { g.intensity = v; },
  sfx: (g, v, c) => { g.sfx(v, c.at ? g.aim(c.at) : null, c.vol ?? 1); },
  fx: (g, [name, at], c) => { if (g.fast) return; const { fx, scale, color, to, dir, ...o } = c; g.emit('fx', { name, pos: g.aim(at), scale: scale || 1, color, dir, to: to && g.aim(to), o }); },
  debris: (g, at, c) => { if (g.fast) return; const { debris, kind, count, size, ...o } = c; g.emit('debris', { pos: g.aim(at), kind: kind || 'brick', count: count || 16, size: size || 0.2, o }); },
  shatter: (g, id, c) => { const t = g.thing(id), { shatter, kind, force, ...o } = c; g.emit('shatter', { id, kind: kind || 'glass', force, o }); t.show = false; t.broken = true; syncThing(t); },
  beam: (g, v) => { g.beamFx = v; },
  grade: (g, v, c) => { g.look = v; g.lookT = c.dur ?? 1.5; },
  weather: (g, v) => { g.weather = v; },
  post: (g, v, c) => { const from = { ...g.post }; return g.tween(c.dur ?? 0.5, u => { for (const k in v) g.post[k] = typeof v[k] === 'number' ? lerp(from[k] ?? (k === 'exposure' ? 1 : 0), v[k], u) : v[k]; }); },
  fade: (g, v, c) => { const f0 = g.fade; if (c.color !== undefined) g.fadeColor = c.color; return g.tween(c.dur ?? 0.6, u => { g.fade = lerp(f0, v, u); }); },
  flash: (g, v, c) => { g.emit('flash', { k: v, color: c.color }); },
  shake: (g, v) => { g.shake(v); },
  slowmo: (g, v) => { if (!g.fast) g.slow = v; },
  note: (g, v, c) => { if (!g.fast) g.note(v, c.dur || 4); },
  clue: (g, [title, text]) => { if (!g.notes.some(n => n.title === title)) g.notes.push({ title, text }); if (!g.fast) { g.emit('clue', { title, text }); g.sfx('clue'); } },
  jump: (g, v) => { g.canJump = v; },
  vision: (g, v, c) => { if (!g.fast) { g.vision = v; g.inset = !!c.inset; } },
  lift: (g, [who, y], c) => { const a = g.actor(who), y0 = a.p[1]; a.fixed = true; a.under = null; const end = () => { if (c.land) { a.fixed = false; g.settle(a); } }; const t = g.tween(c.dur ?? 1.2, u => { a.p[1] = lerp(y0, y, u); if (u >= 1) end(); }, c.ease); return t; },
  hush: g => { g.ringing = false; },
  // Waits for lines spoken over play to finish.
  heard: g => (g.fast ? null : () => {
    if (g.skipTalk) { g.over = []; g.stopVoice(); return true; }
    if (g.input.next && g.line?.over && g.line.t > F.lineMinSec) { g.input.next = false; g.stopVoice(); }
    return !g.over.length && !g.line;
  }),
  // Carries an actor through the air, keeping their pose.
  glide: (g, [who, to], c) => {
    const a = g.actor(who), p0 = a.p.slice(), p1 = g.pos(to); a.fixed = true; a.under = null; a.route = null;
    return g.tween(c.dur ?? 1.5, u => { for (let i = 0; i < 3; i++) a.p[i] = lerp(p0[i], p1[i], u); if (c.arc) a.p[1] += Math.sin(u * Math.PI) * c.arc; if (u >= 1 && c.land) { a.fixed = false; g.settle(a); } }, c.ease);
  },
  fly: (g, [who, on]) => { const a = g.actor(who); a.fly = !!on; a.fixed = false; a.under = null; a.air = !!on; a.ground = !on; a.pose = on ? 'float' : null; if (!on) g.settle(a); },
  gift: (g, v, c) => { g.gift = v; if (c.power !== undefined) g.power = c.power; },
  until: (g, v) => (g.fast ? null : () => v(g)),
};

// Input from the autopilot.
export function botInput(g) {
  const inp = blankInput();
  if (g.failed) { inp.useP = true; return inp; }
  g.task?.bot(inp);
  return inp;
}
