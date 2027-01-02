// The running story. Every scene receives this object as `g`.
// Pure simulation: no DOM and no rendering, so whole chapters run in tests.
import { TUNE } from './tuning.js';
import { World } from './world.js';
import { Actor, Thing, clipInfo } from './body.js';
import { Camera } from './camera.js';
import { Input } from './input.js';
import { readTime } from './lines.js';
import { MOOD_FACE, KNACKS, nameOf } from './catalog.js';
import { clamp, mix, follow, toward, turnToward, flat, dist, headingTo, random, hash, EASES } from './math.js';

export const tick = (() => {
  if (typeof window !== 'undefined' && typeof MessageChannel !== 'undefined') {
    const ch = new MessageChannel(), q = []; ch.port1.onmessage = () => q.shift()();
    return () => new Promise(r => { q.push(r); ch.port2.postMessage(0); });
  }
  return () => new Promise(r => setImmediate(r));
})();
const never = () => new Promise(() => {});
export const FX_CHANNELS = ['bars', 'blur', 'daze', 'mono', 'flash', 'hurt', 'vignette', 'glare', 'exposure', 'cctv', 'warm'];

export class Game {
  // host: { places, games, clips, voice(chapter, id) -> sec, mouth(line) -> 0..1, load(g, def) -> promise }
  constructor(host = {}, o = {}) {
    this.host = host; this.opts = o;
    this.seed = o.seed ?? 7; this.rand = random(this.seed);
    this.auto = !!o.auto; this.quick = !!o.quick; this.easy = !!o.easy;
    this.aspect = o.aspect || 16 / 9;
    this.input = new Input(); this.world = new World(); this.cam = new Camera(this);
    this.time = 0; this.clock = 0; this.dt = 0; this.pace = 1; this.paceTo = 1; this.paceLeft = 0;
    this.actors = new Map(); this.things = new Map(); this.guests = new Map();
    this.me = null; this.party = [];
    this.jobs = []; this.gen = 0; this.events = []; this.ears = new Map(); this.loops = new Map(); this.loopN = 0;
    this.keep = !o.headless; this.warnings = [];
    this.memo = {}; this.carry = o.carry || {};
    this.stats = { score: 0, fails: 0, perfect: 0, clues: 0, photos: 0, time: 0, helped: 0 };
    this.photos = new Set(o.photos || []);
    this.fx = { fade: 0, fadeColor: [0, 0, 0] }; for (const k of FX_CHANNELS) this.fx[k] = 0; this.fxTo = {};
    this.lookId = 'neutral'; this.lookOver = {}; this.musicId = 'none'; this.energyNow = 0.5; this.ambId = 'none';
    this.state = 'idle'; this.chapter = null; this.index = 0; this.line = null; this.loading = null;
    this.placeId = null; this.variant = ''; this.placeDef = null;
    this.control = false; this.cine = false; this.skipping = false; this.ui = this.blankUi(); this.views = [];
    this.clues = [];
    this.assist = o.assist || 0;              // 0..1 helping hand from friends online
    this.holdToMash = !!o.holdToMash;         // the player prefers holding to repeated tapping
    this.shared = o.shared || null;           // Set of shareKey()s friends online have done
    this.knackWait = 0; this.pulse = 0; this.stopLeft = 0;
  }
  blankUi() { return { goal: '', pins: [], prompt: null, hint: '', sub: null, menu: null, cue: null, title: null, note: null, card: null, timer: null, meters: [], game: null, buttons: null, labels: null, show: true }; }

  // ------------------------------------------------------------ plumbing
  emit(type, d = {}) { const e = { type, ...d }; if (this.keep) this.events.push(e); this.spy?.(e); const s = this.ears.get(type); if (s) for (const f of [...s]) f(e); return e; }
  on(type, fn) { if (!this.ears.has(type)) this.ears.set(type, new Set()); const s = this.ears.get(type); s.add(fn); return () => s.delete(fn); }
  drain() { const e = this.events; this.events = []; return e; }
  warn(m) { if (!this.warnings.includes(m)) this.warnings.push(m); }
  clip(name, actor) { const c = clipInfo(name, actor, this.host.clips); if (c) return c; this.warn(`unknown clip ${name}`); return { sec: 1, loop: false, hold: false, upper: false, hit: 0.4 }; }

  // Promises belong to the scene that made them and never settle afterwards.
  promise(fn) { const gen = this.gen; return new Promise((res, rej) => fn(v => { if (gen === this.gen) res(v); }, rej)); }
  now(v) { return this.promise(r => r(v)); }
  // fn(dt, job) runs every step until it returns true or { value }.
  job(fn, o = {}) {
    return this.promise(done => {
      const j = { fn, done, t: 0, kind: o.kind || 'job', bot: o.bot, real: !!o.real, end: o.end, stop: v => this.close(j, v) };
      this.jobs.push(j); o.start?.(j);
    });
  }
  close(j, v) { const i = this.jobs.indexOf(j); if (i < 0) return; this.jobs.splice(i, 1); j.end?.(); j.done(v); }
  every(fn) { const j = { fn: (dt, j) => { fn(dt, j); }, done() {}, t: 0, kind: 'every' }; this.jobs.push(j); return () => this.close(j); }
  wait(sec) { return this.job((dt, j) => j.t >= sec || this.skipping, { kind: 'wait' }); }
  after(sec, fn) { this.wait(sec).then(() => fn(this)); }
  until(fn, limit = Infinity) { return this.job((dt, j) => (fn() ? { value: true } : j.t >= limit ? { value: false } : false), { kind: 'until' }); }
  tween(sec, fn, how = 'inOut') {
    const e = typeof how === 'function' ? how : EASES[how] || EASES.inOut;
    if (sec <= 0 || this.skipping) { fn(e(1), 1); return this.now(true); }
    fn(e(0), 0);
    return this.job((dt, j) => { const u = this.skipping ? 1 : clamp(j.t / sec); fn(e(u), u); return u >= 1; }, { kind: 'tween' });
  }
  all(...p) { return Promise.all(p.flat()); }
  race(...p) { return Promise.race(p.flat()); }
  side(fn) { const gen = this.gen; Promise.resolve().then(() => gen === this.gen && fn(this)).catch(e => { if (gen === this.gen) this.crash(e); }); }

  // ------------------------------------------------------------ chapters
  async start(chapter, index = 0) {
    this.chapter = chapter; this.lines = chapter.lines || {};
    this.memo = { ...(chapter.memo || {}), ...(this.opts.memo || {}) }; this.opts.memo = null;
    if (this.opts.stats) Object.assign(this.stats, this.opts.stats);
    this.clues = [];
    this.rand = random(this.seed ^ hash(chapter.id));
    for (const c of chapter.clues || []) if ((c.scene ?? 0) < index) this.clues.push(c);
    this.enter(clamp(index, 0, chapter.scenes.length - 1));
    await tick();
  }
  clear() {
    this.gen++;
    for (const j of this.jobs) if (j.kind === 'game') { try { j.end?.(); } catch (e) { this.warn(String(e)); } }
    this.jobs = []; this.ears.clear();
    for (const a of this.actors.values()) a.gone = true;
    this.actors.clear(); this.me = null; this.party = [];
    for (const id of this.loops.keys()) this.emit('loopStop', { id });
    this.loops.clear();
    for (const t of [...this.things.values()]) { if (t.temp) { t.gone = true; t.sync(); this.things.delete(t.id); } else t.reset(); }
    const show = this.ui.show; this.ui = this.blankUi(); this.ui.show = show;
    this.line = null; this.emit('hush');
    for (const k of FX_CHANNELS) this.fx[k] = 0;
    this.fxTo = {}; this.pace = this.paceTo = 1; this.paceLeft = 0;
    this.control = this.cine = this.skipping = false; this.canSwap = true; this.gaitLimit = null;
    this.cam.reset(); this.shotLight = undefined; this.input.clear(); this.views = []; this.buffered = 0; this.swapWait = 0; this.pulse = 0; this.stopLeft = 0; this.ownKnack = false; this.secret = [];
    this.emit('clear');
  }
  enter(i) {
    this.clear();
    this.index = i; this.state = 'play'; this.sceneT = 0; this.why = '';
    this.saved = JSON.parse(JSON.stringify(this.memo)); this.savedClues = [...this.clues]; this.savedStats = { ...this.stats };
    const s = this.chapter.scenes[i], gen = this.gen;
    this.emit('scene', { index: i, id: s.id });
    (async () => {
      try {
        if (s.place) await this.go(s.place, s.with || {});
        if (gen !== this.gen) return;
        await s.run(this);
        if (gen === this.gen && this.state === 'play') this.next();
      } catch (e) { if (gen === this.gen) this.crash(e); }
    })();
  }
  get scene() { return this.chapter?.scenes[this.index]; }
  next() {
    this.emit('sceneDone', { index: this.index, id: this.scene.id });
    if (this.index + 1 < this.chapter.scenes.length) return this.enter(this.index + 1);
    this.gen++; this.jobs = []; this.state = 'done'; this.control = false; this.ui.sub = this.ui.prompt = null; this.ui.pins = [];
    this.emit('chapterDone', { id: this.chapter.id, stats: this.stats });
  }
  retry() { const f = this.stats.fails, t = this.stats.time; this.memo = JSON.parse(JSON.stringify(this.saved)); this.clues = [...this.savedClues]; Object.assign(this.stats, this.savedStats, { fails: f, time: t }); this.fx.fade = 0; this.enter(this.index); }
  skipScene() { if (this.state === 'play' || this.state === 'failed') { this.fx.fade = 0; this.stats.skipped = (this.stats.skipped || 0) + 1; this.next(); } }
  fail(why = 'That did not go well.') {
    if (this.state !== 'play') return never();
    this.state = 'failed'; this.why = why; this.stats.fails++; this.gen++;
    for (const j of this.jobs) if (j.kind === 'game') { try { j.end?.(); } catch {} }
    this.jobs = []; this.control = false; this.line = null;
    Object.assign(this.ui, { prompt: null, cue: null, menu: null, sub: null, game: null, buttons: null, pins: [] });
    this.emit('hush'); this.emit('fail', { why }); this.sound('fail');
    return never();
  }
  crash(e) { this.state = 'error'; this.error = e; this.gen++; this.emit('error', { error: e }); if (!this.opts.quiet) console.error(e); }
  stop() { this.clear(); this.state = 'idle'; }

  // ------------------------------------------------------------ places
  // Move to a place. o: { variant, look, amb, keep: [ids], fade }
  go(id, o = {}) {
    const def = this.host.places?.[id];
    if (!def) throw new Error(`unknown place ${id}`);
    const variant = o.variant || '';
    const arrive = () => { if (this.fx.fade > 0 && o.fade !== false) this.fadeIn(o.fade ?? 0.5); return true; };
    if (this.placeId === id && this.variant === variant && !o.fresh) {
      if (o.look) this.look(o.look); if (o.amb) this.ambience(o.amb);
      if (![...this.loops.values()].some(l => l.o.fixed)) for (const l of this.placeDef.loops || []) this.loop(l.fx, { ...l, fixed: true });
      return this.now(arrive());
    }
    if (variant && !def.variants?.[variant]) this.warn(`unknown variant ${id}/${variant}`);
    for (const a of [...this.actors.values()]) if (!o.keep?.includes(a.id)) a.remove();
    for (const k of this.loops.keys()) this.emit('loopStop', { id: k });
    this.loops.clear();
    const v = def.variants?.[variant] || {};
    const m = { ...def, ...v, id, variant, marks: { ...def.marks, ...v.marks }, things: { ...def.things, ...v.things }, solids: [...(v.onlySolids ? [] : def.solids || []), ...(v.solids || [])], env: { ...def.env, ...v.env } };
    this.placeId = id; this.variant = variant; this.placeDef = m; this.world = new World(m); this.things = new Map();
    for (const [tid, d] of Object.entries(m.things)) if (d) this.addThing(tid, d, false);
    this.look(o.look || m.look || 'neutral'); this.ambience(o.amb || m.amb || 'none');
    for (const l of m.loops || []) this.loop(l.fx, { ...l, fixed: true });
    this.emit('place', { id, variant });
    if (!this.host.load) return this.now(arrive());
    const gen = this.gen;
    const L = this.loading = Promise.resolve().then(() => this.host.load(this, m)).catch(e => { console.error(e); this.warn(`place ${id} failed to load: ${e.message}`); })
      .then(() => { if (this.loading === L) this.loading = null; });
    return L.then(() => (gen === this.gen ? arrive() : never()));
  }
  // Resolve [x,y,z,h] | [x,z] | 'mark' | 'id' | 'me' | body.
  where(t) {
    if (t == null) throw new Error('missing target');
    if (Array.isArray(t)) return t.length === 2 ? { pos: [t[0], this.world.floor ?? 0, t[1]] } : { pos: [t[0], t[1], t[2]], heading: t[3] };
    if (t instanceof Actor || t instanceof Thing) return { pos: t.pos, heading: t.heading, body: t };
    if (typeof t === 'string') {
      const b = this.find(t, true), m = this.placeDef?.marks?.[t];
      // A thing sent to its own name means the mark of that name.
      if (b && !(m && b === this.mover)) return this.where(b);
      if (m) return this.where(m);
      this.warn(`unknown target ${t} in ${this.placeId}`); return { pos: [0, 0, 0], heading: 0 };
    }
    return { pos: t.pos, heading: t.heading };
  }
  // Resolve a destination for `body`.
  dest(body, t) { const was = this.mover; this.mover = body; try { return this.where(t); } finally { this.mover = was; } }
  spot(name) { const m = this.placeDef?.marks?.[name]; if (!m) { this.warn(`unknown mark ${name} in ${this.placeId}`); return [0, 0, 0, 0]; } return m; }
  find(id, quiet) {
    if (id instanceof Actor || id instanceof Thing) return id;
    const b = id === 'me' ? this.me : this.actors.get(id) || this.things.get(id);
    if (!b && !quiet) this.warn(`nobody called ${id}`);
    return b || null;
  }
  addThing(id, d, temp = true) {
    const old = this.things.get(id); if (old) { old.gone = true; old.sync(); }
    const t = new Thing(this, id, { ...d, temp });
    const w = d.at !== undefined ? this.dest(t, d.at) : { pos: d.pos || [0, 0, 0] };
    t.pos = [...w.pos]; t.heading = d.heading ?? w.heading ?? 0;
    this.things.set(id, t); t.sync(); t.remember();
    return t;
  }
  thing(id, d) {
    if (d) return this.addThing(id, d);
    let t = this.things.get(id);
    if (!t) { this.warn(`unknown thing ${id} in ${this.placeId}`); t = this.addThing(id, { visible: false }); }
    return t;
  }
  car(id, model, at, o = {}) { return this.addThing(id, { model, at, ...o }); }
  drop(b) {
    if (b instanceof Thing) { if (this.things.get(b.id) === b) { if (b.temp) this.things.delete(b.id); else { b.gone = false; b.hide(); } } return; }
    if (this.actors.get(b.id) === b) this.actors.delete(b.id);
    this.party = this.party.filter(a => a !== b); if (this.me === b) { this.me = null; this.control = false; }
  }

  // ------------------------------------------------------------ people
  // add('stu', at) or add('guard2', 'man:worker', at, opts)
  add(id, who, at, o) {
    const short = typeof who !== 'string' || at === undefined || (at && typeof at === 'object' && !Array.isArray(at) && !at.pos);
    if (short) { o = at; at = who; who = id; }
    o ||= {};
    this.actors.get(id)?.remove();
    const a = new Actor(this, id, who, o);
    const w = this.where(at ?? [0, 0, 0]);
    a.place([w.pos[0], w.pos[1], w.pos[2]], o.heading ?? w.heading ?? 0);
    this.actors.set(id, a); this.emit('enter', { actor: a });
    return a;
  }
  // Put the player in control of someone.
  lead(who, at, o = {}) {
    const id = o.id || who.split(':')[0];
    let a = this.actors.get(id);
    if (!a || (who.includes(':') && a.look !== who.split(':')[1])) a = this.add(id, who, at ?? a?.pos, o);
    else if (at != null) a.place(at, o.heading);
    if (!this.party.includes(a)) this.party.unshift(a);
    this.gaitLimit = o.pace || null;
    return this.become(a, { snap: true, ...o.cam });
  }
  // The player plus friends who tag along: g.pack(['phil:rough', 'stu:rough', 'alan:rough'], 'door')
  pack(list, at, o = {}) {
    const me = this.lead(list[0], at, o);
    list.slice(1).forEach((who, i) => {
      const id = who.split(':')[0], side = i % 2 ? -1 : 1, spot = o.spots?.[i] ?? [...this.world.free(me.at(side * 0.9, 0, -1.1 - (i >> 1) * 0.9)), me.heading];
      const a = this.actors.get(id) || this.add(id, who, spot, o.each?.[id] || {});
      this.join(a);
    });
    if (o.swap === false) this.canSwap = false;
    return me;
  }
  join(a) { a = this.find(a); if (!this.party.includes(a)) this.party.push(a); this.regroup(); return a; }
  leave(a) { a = this.find(a); this.party = this.party.filter(p => p !== a); a.trail(null); return a; }
  regroup() { let i = 0; for (const p of this.party) if (p !== this.me && !p.fixed && !p.stay && !p.trip && !p.guest) { p.trail(this.me, { side: i % 2 ? -0.9 : 0.9, gap: TUNE.followGapM + (i >> 1) * 0.8 }); i++; } }
  become(a, cam = { blend: 0.35 }) {
    a = this.find(a); if (!a) return null;
    const old = this.me;
    if (old && old !== a) { old.drive = null; old.speed = 0; }
    a.guest = null;
    a.stop(); this.me = a; a.drive = (b, dt) => this.steer(b, dt);
    this.control = true; this.regroup(); this.cam.chase(cam);
    if (old && old !== a) this.emit('swap', { actor: a, from: old });
    return a;
  }
  get free() { return this.control && !this.cine && this.state === 'play' && !!this.me; }
  hold(on = true) { this.control = !on; if (on && this.me) this.me.speed = 0; }

  steer(a, dt) {
    if (a.trip || a.fixed) return false;
    if (!this.free) { a.speed = toward(a.speed, 0, 20 * dt); if (a.facing !== null) return false; a.settle(); return true; }
    // Stay put while a prompt is up.
    const [mx, mz] = this.ui.cue && !this.ui.game ? [0, 0] : this.moveDir(), mag = Math.hypot(mx, mz), inp = this.input;
    const lim = this.gaitLimit, base = lim === 'sneak' ? TUNE.sneakMps : lim === 'walk' ? TUNE.walkMps * 1.15 : this.placeDef?.indoor ? TUNE.strollMps : TUNE.jogMps;
    const top = (inp.held.run && lim !== 'sneak' && lim !== 'walk' ? TUNE.runMps : base) * mag;
    a.speed = toward(a.speed, top, (top > a.speed ? TUNE.runMps / TUNE.speedUpSec : TUNE.runMps / TUNE.slowDownSec) * 0.7 * dt);
    if (mag > 0.05) { a.dirX = mx / mag; a.dirZ = mz / mag; a.heading = turnToward(a.heading, Math.atan2(mx, mz), TUNE.turnRadPerSec * dt); a.facing = null; if (a.act && !a.act.upper && !a.act.hold) a.rest(); }
    a.vel = [(a.dirX || 0) * a.speed, 0, (a.dirZ || 0) * a.speed];
    a.pos[0] += a.vel[0] * dt; a.pos[2] += a.vel[2] * dt;
    if (TUNE.feel.bodyPush) for (const b of this.actors.values()) {
      if (b === a || !b.solid || !b.visible || b.leader) continue;
      const dx = a.pos[0] - b.pos[0], dz = a.pos[2] - b.pos[2], d = Math.hypot(dx, dz), m = a.radius + b.radius;
      if (d < m && d > 1e-4) { a.pos[0] += dx / d * (m - d); a.pos[2] += dz / d * (m - d); }
    }
    this.world.push(a.pos, a.radius, a.height); a.settle();
    return true;
  }
  moveDir() { const y = this.cam.yaw, { x, y: f } = this.input; let mx = Math.sin(y) * f - Math.cos(y) * x, mz = Math.cos(y) * f + Math.sin(y) * x; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } return [mx, mz]; }
  // Autopilot: push the stick toward a world direction.
  push(dx, dz) { const y = this.cam.yaw, l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; this.input.y = dx * Math.sin(y) + dz * Math.cos(y); this.input.x = -dx * Math.cos(y) + dz * Math.sin(y); }
  // Autopilot: walk to a target. Returns true once within `near`.
  botGo(t, j, near = 0.8) {
    const a = this.me; if (!a) return false; const p = this.where(t).pos, d = flat(a.pos, p);
    if (d <= near) return true;
    const dt = this.dt || TUNE.stepSec;
    if (!j.route || (j.repath -= dt) <= 0) { j.route = this.world.route(a.pos, p, a.radius); j.repath = 1; }
    while (j.route.length > 1 && flat(a.pos, j.route[0]) < 0.35) j.route.shift();
    const w = j.route[0]; this.push(w[0] - a.pos[0], w[2] - a.pos[2]); if (d > 6) this.input.held.run = true;
    if (!j.mark || dist(j.mark, a.pos) > 0.4) { j.mark = [...a.pos]; j.stuck = 0; } else j.stuck += dt;
    j.walked = (j.walked || 0) + dt;
    if (j.stuck > 2.5 || (this.quick && j.walked > 1)) {
      if (!this.quick || !this.free) this.warn(`cannot walk to ${typeof t === 'string' ? t : p.map(v => v.toFixed(1)).join(',')} in ${this.placeId}/${this.scene?.id}${this.free ? '' : ' (no control)'}`);
      a.place(this.world.free(p)); j.stuck = 0; j.walked = 0; j.route = null;
    }
    return false;
  }

  // ------------------------------------------------------------ presentation
  // A skippable cutscene.
  async cut(fn, o = {}) {
    const gen = this.gen, keep = this.cam.mode === 'chase' ? { ...this.cam.opts } : {};
    this.cine = true; this.fxTo.bars = o.bars === false ? 0 : 1; this.ui.prompt = null;
    for (const p of this.party) if (p.leader) p.stop();
    if (this.me) this.me.speed = 0;
    this.emit('cut', { on: true });
    const r = await fn(this);
    if (gen !== this.gen) return never();
    const skipped = this.skipping; this.cine = this.skipping = false; this.fxTo.bars = 0;
    this.regroup();
    if (!o.keepCam && this.me) this.cam.chase({ ...keep, blend: skipped ? 0 : o.blend ?? 0.6 });
    if (skipped) { this.fx.fade = Math.max(this.fx.fade, 0.7); this.fadeIn(0.3); }
    this.emit('cut', { on: false });
    return r;
  }
  skip() { if (this.cine && !this.skipping) { this.skipping = true; this.emit('hush'); } }
  unskip() { if (this.skipping) { this.skipping = false; this.fx.fade = Math.max(this.fx.fade, 0.6); this.fadeIn(0.25); } }
  look(id, over = {}, sec = 0) { this.lookId = id; this.lookOver = over; this.emit('look', { id, over, sec }); }
  // Screen treatment: { daze, mono, blur, flash, hurt, vignette, glare, exposure, cctv, warm, bars }
  grade(o, snap) { for (const k in o) { if (snap || this.skipping) { this.fx[k] = o[k]; delete this.fxTo[k]; } else this.fxTo[k] = o[k]; } }
  fade(to, sec = 0.5, color) { if (color) this.fx.fadeColor = color; const f = this.fx.fade; return this.tween(sec, u => { this.fx.fade = mix(f, to, u); }, 'ease'); }
  fadeOut(sec = 0.5, color = [0, 0, 0]) { return this.fade(1, sec, color); }
  fadeIn(sec = 0.6) { return this.fade(0, sec); }
  flash(v = 1) { this.fx.flash = v; this.fxTo.flash = 0; }
  shake(v = 0.4) { this.cam.shake(v); this.emit('shake', { v }); }
  slow(k, sec = 0) { this.paceTo = k; this.paceLeft = sec; }
  effect(name, o = {}) { if (this.skipping) return; if (o.at !== undefined) o = { ...o, pos: [...this.where(o.at).pos] }; this.emit('effect', { name, o }); }
  loop(name, o = {}) {
    if (o.at !== undefined) o = { ...o, pos: [...this.where(o.at).pos] };
    const id = ++this.loopN, l = { id, name, o, set: p => { Object.assign(l.o, p); this.emit('loopSet', { id, o: l.o }); }, stop: () => { if (this.loops.delete(id)) this.emit('loopStop', { id }); } };
    this.loops.set(id, l); this.emit('loop', { id, name, o: l.o }); return l;
  }
  // A held sound from HUMS. o: { at, pos, vol, rate, load, follow: body }. Returns { set(o), stop() }.
  hum(name, o = {}) { if (o.follow) o = { ...o, follow: this.find(o.follow) }; return this.loop(name, { ...o, audio: true }); }
  // Freeze the action for an instant on a heavy hit.
  hitStop(sec = 0.08) { if (TUNE.feel.hitStop && !this.skipping) this.stopLeft = Math.max(this.stopLeft, Math.min(0.25, sec)); }
  sound(name, o = {}) { if (this.skipping) return; if (o.at !== undefined) o = { ...o, pos: [...this.where(o.at).pos] }; this.emit('sound', { name, o }); }
  music(id, o = {}) { this.musicId = id; if (o.energy !== undefined) this.energyNow = o.energy; this.emit('music', { id, ...o }); }
  energy(v) { this.energyNow = clamp(v); this.emit('energy', { v: this.energyNow }); }
  ambience(id) { this.ambId = id; this.emit('ambience', { id }); }
  // Browser-only extras. fn(view, g) may return update(dt). Never affects outcomes.
  view(fn) { this.views.push(fn); this.emit('view', { fn }); }
  // Call a named hook in the current place's view.
  cue(name, arg) { this.emit('cue', { name, arg }); }

  // ------------------------------------------------------------ dialogue
  lineOf(id) { const l = this.lines[id]; if (!l) { this.warn(`unknown line ${id}`); return { id, who: 'narrator', text: '…', mood: 'neutral', power: 1 }; } return { id, ...l }; }
  group(prefix) { const ids = Object.keys(this.lines).filter(k => k.startsWith(prefix + '.')); if (!ids.length) this.warn(`unknown line group ${prefix}`); return ids; }
  length(l) { return this.host.voice?.(this.chapter?.id, l.id) || readTime(l.text); }
  speaker(l, o = {}) {
    if (l.off || o.off || ((l.phone || o.phone) && !l.actor && !o.actor)) return null;
    return this.actors.get(o.actor || l.actor || l.who) || [...this.actors.values()].find(a => a.who === l.who && a.visible) || null;
  }
  mouthOf(L) { const m = this.host.mouth?.(L); if (m != null) return m; const t = L.t * 14; return L.t < L.sec - 0.25 ? clamp(0.5 + 0.5 * Math.sin(t) * Math.sin(t * 0.41 + 1)) : 0; }
  say(id, o = {}) {
    const l = this.lineOf(id);
    if (l.sfx) this.sound(l.sfx);
    if (this.skipping) { this.spy?.({ type: 'skipped', line: l }); return this.now(true); }
    if (this.line) this.hush();
    const a = this.speaker(l, o), full = this.length(l), sec = this.quick ? Math.min(0.1, full) : full;
    const L = this.line = { ...l, chapter: this.chapter?.id, name: l.name ?? nameOf(l.who), t: 0, sec, body: a, phone: !!(o.phone ?? l.phone) };
    this.ui.sub = { who: L.who, name: L.name, text: l.text, phone: L.phone || !!l.radio };
    if (a) {
      a.line = L; a.was = [a.face, a.faceW];
      const f = l.face || MOOD_FACE[l.mood]; if (f && f !== 'neutral') a.emote(f, 0.35 + 0.22 * (l.power || 2));
      const to = o.to || l.to; if (to && this.find(to, true)) a.watch(to);
      const gs = o.gesture || l.gesture; if (gs) a.play(gs, { upper: true });
    }
    this.emit('line', { line: L, chapter: this.chapter?.id });
    const p = this.job((dt, j) => {
      L.t = j.t;
      if (this.skipping) return true;
      if ((this.cine || o.skippable) && !this.auto && j.t > TUNE.lineSkipAfterSec && this.input.take('use')) return true;
      return j.t >= sec + (this.quick ? 0 : o.gap ?? 0);
    }, { real: true, kind: 'line', start: j => { L.job = j; }, end: () => { if (this.line === L) this.endLine(); } });
    return o.wait === false ? this.now(true) : p;
  }
  endLine() { const L = this.line; if (!L) return; const a = L.body; if (a) { a.line = null; if (a.was) a.emote(...a.was); } this.line = null; this.ui.sub = null; this.emit('lineEnd', { line: L }); }
  hush() { if (this.line?.job) this.close(this.line.job, true); else this.endLine(); }
  // Speak a group or a list of ids. Functions and numbers in a list run or pause in between.
  // Inside a cutscene the camera covers the speakers unless cam is false.
  async talk(ids, o = {}) {
    if (typeof ids === 'string') ids = this.group(ids);
    const cover = o.cam ?? this.cine, kinds = o.shots || ['over', 'close', 'medium', 'two', 'close', 'over'];
    const cast = [...new Set(ids.filter(i => typeof i === 'string').map(i => this.speaker(this.lineOf(i))).filter(Boolean))];
    let n = o.n || 0, prev = null;
    for (const id of ids) {
      if (typeof id === 'function') { await id(this); continue; }
      if (typeof id === 'number') { await this.wait(id); continue; }
      const l = this.lineOf(id), a = this.speaker(l);
      const b = (l.to && this.actors.get(l.to)) || (prev && prev !== a ? prev : cast.find(c => c !== a)) || (a && a !== this.me ? this.me : null);
      if (a && b && b !== a && o.gaze !== false) { a.watch(b); b.watch(a); if (o.turn) { a.turn(b); b.turn(a); } }
      if (cover && a && !this.skipping) {
        let k = l.cam || kinds[n % kinds.length];
        if ((k === 'over' || k === 'two') && (!b || b === a || flat(a.pos, b.pos) > 4.5)) k = 'medium';
        this.cam.frame(a, k, { with: b !== a ? b : null, side: o.side ?? 1, sec: this.length(l) + 0.4 });
      }
      n++;
      await this.say(id, { gap: o.gap ?? TUNE.lineGapSec });
      if (a) prev = a;
    }
    if (o.gaze !== false) for (const c of [...cast, this.me]) c?.watch(null);
  }
  // Background chatter that never blocks and yields to nothing: plays only while nobody else talks.
  chatter(ids, o = {}) { const list = typeof ids === 'string' ? this.group(ids) : ids; this.side(async () => { for (const id of list) { await this.until(() => !this.line); await this.say(id, { gap: o.gap ?? 0.3 }); } }); }

  // Offer a choice. Items: 'text' | { text, line, value, need, tag }. Resolves with value or index.
  async choose(items, o = {}) {
    this.unskip();
    const list = items.map((c, i) => { c = typeof c === 'string' ? { text: c } : { ...c }; c.text ||= this.lineOf(c.line).text; c.value ??= i; if (c.need && !c.tag) c.tag = KNACKS[c.need]?.label || nameOf(c.need); return c; });
    const i = await this.menu(list.map(c => ({ text: c.text, tag: c.tag, who: c.need, off: c.off })), o);
    const c = list[i];
    if (o.key) this.memo[o.key] = c.value;
    if (c.line) await this.say(c.line);
    return c.value;
  }
  // Low-level list picker. Resolves with an index.
  menu(items, o = {}) {
    this.unskip();
    const m = this.ui.menu = { title: o.title || '', items, t: 0, limit: o.limit || 0, kind: o.kind || 'talk' };
    const first = Math.max(0, items.findIndex(c => !c.off));
    this.emit('menu');
    return this.job((dt, j) => {
      m.t = j.t; let c = this.input.pick;
      if (c < 0 && m.limit && j.t >= m.limit) c = o.timeout ?? first;
      return c >= 0 && c < items.length && !items[c].off && (j.t > 0.25 || this.auto) ? { value: c } : false;
    }, { real: true, kind: 'menu', bot: inp => { inp.pick = o.auto ?? first; }, end: () => { if (this.ui.menu === m) this.ui.menu = null; } }).then(i => { this.sound('ui_ok'); return i; });
  }

  // Non-blocking list for use inside a minigame. Read the choice from input.pick; pass null to close.
  offer(items, o = {}) { this.ui.menu = items ? { title: o.title || '', items: items.map(c => (typeof c === 'string' ? { text: c } : c)), t: 1, limit: 0, kind: o.kind || 'talk', live: true } : null; return this.ui.menu; }

  // ------------------------------------------------------------ goals
  goal(text, at, o = {}) { this.ui.goal = text || ''; this.ui.pins = at == null ? [] : [{ at }]; this.goalT = 0; this.lateHint = o.hint || ''; if (text) this.emit('goal', { text }); }
  hint(text, sec = 5) { this.ui.hint = text || ''; this.hintT = text ? sec : 0; }
  title(text, sub = '', sec = 3.2) { this.ui.title = { text, sub, t: 0, sec }; }
  note(text, sec = 2.6, kind = '') { this.ui.note = { text, t: 0, sec, kind }; }
  // A small evidence card at the edge of the screen: { title, text, kind, art }
  card(c) { this.ui.card = c ? { ...c, t: 0 } : null; }
  points(n, why = '') { n = Math.round(n); this.stats.score = clamp(this.stats.score + n, 0, TUNE.maxChapterScore); this.emit('points', { n, why }); }
  // Record a clue on the case board. { id, title, text, time }
  clue(c) {
    if (typeof c === 'string') { const d = this.chapter.clues?.find(k => k.id === c); if (!d) { this.warn(`unknown clue ${c}`); return; } c = d; }
    if (this.clues.some(k => k.id === c.id)) return;
    this.clues.push(c); this.stats.clues++; this.points(TUNE.pointsClue, 'clue');
    this.sound('clue'); this.note(c.title, 3, 'clue'); this.emit('clue', { clue: c });
  }
  meter(id, label, v, o = {}) {
    const i = this.ui.meters.findIndex(m => m.id === id);
    if (label === null) { if (i >= 0) this.ui.meters.splice(i, 1); return; }
    const m = { id, label, v: clamp(v), ...o }; if (i >= 0) this.ui.meters[i] = m; else this.ui.meters.push(m);
  }
  timer(sec, onEnd, label = '') {
    const t = this.ui.timer = { left: sec, total: sec, label };
    const stop = this.every(dt => { if (this.ui.timer !== t) return stop(); t.left -= dt; if (t.left <= 0) { t.left = 0; this.ui.timer = null; stop(); onEnd ? onEnd() : this.fail('Out of time.'); } });
    return () => { stop(); if (this.ui.timer === t) this.ui.timer = null; };
  }
  near(t, r) { return !!this.me && flat(this.me.pos, this.where(t).pos) <= r && Math.abs(this.me.pos[1] - this.where(t).pos[1]) < 3; }
  pressed(a = 'use') { if (this.input.take(a)) { this.buffered = 0; return true; } if (a === 'use' && this.buffered > 0) { this.buffered = 0; return true; } return false; }

  // Walk somewhere.
  reach(t, text, o = {}) {
    if (typeof text === 'object') { o = text; text = o.text; }
    this.unskip(); if (text !== undefined) this.goal(text, t, o); else this.ui.pins = [{ at: t }];
    const r = o.r ?? TUNE.arriveRadiusM;
    return this.job(() => this.near(t, r), { kind: 'reach', bot: (i, j) => this.botGo(t, j, r * 0.6), end: () => { this.ui.pins = []; if (text !== undefined && !o.keep) this.ui.goal = ''; } });
  }
  // Use something. t = null works anywhere. o: { text, r, need, act, auto }
  async use(t, label = 'Look', o = {}) {
    await this.pick({ only: { at: t, label, ...o } }, o);
    return true;
  }
  // Several things to use; resolves with the chosen key.
  // item: { at, label, r, need: 'stu', deny: lineId, act: clip, hidden }
  pick(items, o = {}) {
    this.unskip();
    const keys = Object.keys(items);
    if (o.text !== undefined) this.goal(o.text, null, o);
    const pins = this.ui.pins = keys.filter(k => items[k].at != null && !items[k].hidden).map(k => ({ at: items[k].at, key: k, need: items[k].need, extra: !!items[k].extra, up: items[k].up, spotted: items[k].spotted }));
    const secret = this.secret = keys.filter(k => items[k].at != null && items[k].hidden).map(k => ({ at: items[k].at, key: k, need: items[k].need, extra: !!items[k].extra, up: items[k].up, found: true }));
    let shown = null;
    return this.job((dt, j) => {
      if (o.interrupt?.()) return { value: null };
      if (!this.me || this.cine) return false;
      let best = null, bd = Infinity;
      for (const k of keys) {
        const it = items[k]; if (it.off) continue;
        if (it.at == null) { if (!best) best = k; continue; }
        const p = this.where(it.at).pos, d = flat(this.me.pos, p);
        if (d <= (it.r ?? TUNE.useRadiusM) && d < bd && Math.abs(p[1] - this.me.pos[1]) < 3) { bd = d; best = k; }
      }
      const it = items[best], wrong = it?.need && this.me.who !== it.need && this.me.id !== it.need;
      shown = this.ui.prompt = it ? { action: 'use', label: it.label || 'Look', need: wrong ? it.need : null } : null;
      if (it && j.t > 0.1 && this.pressed()) {
        if (wrong) {
          const f = this.party.find(p => p.who === it.need || p.id === it.need);
          if (it.deny) this.say(it.deny, { wait: false });
          if (f && this.canSwap && !f.fixed) { this.become(f); this.sound('swap'); this.note(`${f.name} takes over`); j.route = null; }
          else { this.sound('ui_no'); if (!it.deny) this.note(`This needs ${nameOf(it.need)}`); }
          return false;
        }
        return { value: best };
      }
      return false;
    }, {
      kind: 'use',
      bot: (inp, j) => {
        const k = o.auto && items[o.auto] ? o.auto : keys.find(k => !items[k].extra && !items[k].off) ?? keys[0], it = items[k];
        if (it.need && this.me.who !== it.need) { const f = this.party.find(p => p.who === it.need); if (f) { this.become(f); j.route = null; } }
        if (it.at == null || this.botGo(it.at, j, (it.r ?? TUNE.useRadiusM) * 0.7)) { if (j.t > 0.15) inp.tap('use'); }
      },
      end: () => { if (this.ui.prompt === shown) this.ui.prompt = null; if (this.ui.pins === pins) this.ui.pins = []; if (this.secret === secret) this.secret = []; if (o.text !== undefined && !o.keep) this.ui.goal = ''; },
    }).then(async k => {
      if (k === null) return null;
      const it = items[k]; this.sound(it.sound || 'ui_ok'); this.emit('used', { key: k, id: it.id || (typeof it.at === 'string' ? it.at : k) });
      if (it.at != null && this.me && !this.me.fixed && this.where(it.at).body !== this.me) this.me.turn(this.where(it.at).pos);
      if (it.act) await this.me.play(it.act);
      return k;
    });
  }
  // Do every item in any order. item.run(g, key) plays when used; `extra` items are optional.
  // o: { text, count, onEach }
  async gather(items, o = {}) {
    const left = { ...items }, need = o.count ?? Object.values(items).filter(i => !i.extra).length; let n = 0;
    while (n < need && Object.keys(left).length) {
      // keys friends online have already done; the pack may connect after this starts
      const theirs = k => o.share !== false && n < need && (this.shared || this.sharedHas) && (this.shared?.has(this.shareKey(k)) || this.sharedHas?.(this.shareKey(k))) && !left[k].extra && !left[k].spotted;
      for (const k of Object.keys(left)) if (theirs(k)) {
        const it = left[k]; this.stats.helped++;
        // A find with a moment of its own is pointed out, so that nobody misses it.
        if ((it.run || it.solo) && !it.shared && !o.onShared) {
          left[k] = { ...it, spotted: true, hidden: false, r: (it.r ?? TUNE.useRadiusM) * TUNE.spottedReach };
          this.note(`Your pack spotted this: ${it.label || 'a clue'}`, 2.6, 'pack'); this.sound('cheer', { vol: 0.5 });
          if (it.at != null && this.me) this.emit('trail', { from: this.me, to: it.at, color: '#5ad1ff' });
          continue;
        }
        delete left[k]; n++; if (it.clue) this.clue(it.clue); await (it.shared || o.onShared)?.(k, this);
      }
      if (n >= need || !Object.keys(left).some(k => !left[k].extra)) break;
      const label = o.text ? (need > 1 ? `${o.text} (${n}/${need})` : o.text) : undefined;
      const k = await this.pick(left, { ...o, text: label, keep: true, interrupt: () => !!(this.shared || this.sharedHas) && Object.keys(left).some(theirs) });
      if (k === null) continue;
      const it = left[k]; delete left[k];
      if (it.extra) this.points(TUNE.pointsExtra, 'extra'); else { n++; this.emit('shared', { key: this.shareKey(k) }); if (it.spotted) this.points(TUNE.pointsSpotted, 'teamwork'); }
      if (it.run) await it.run(this, k);
      if (it.clue) this.clue(it.clue);
      await o.onEach?.(k, n);
    }
    if (o.text) this.ui.goal = '';
    return n;
  }
  shareKey(k) { return `${this.chapter?.id}/${this.scene?.id}/${k}`; }
  // A hidden snapshot from the lost night. Optional; runs alongside the scene.
  photo(id, at, o = {}) {
    const key = `${this.chapter.id}/${id}`; if (this.photos.has(key)) return;
    o = { ...(this.chapter.photos?.find(p => p.id === id) || {}), ...o };
    const t = this.addThing('photo:' + id, { model: 'snapshot', at, size: [0.15, 0.02, 0.1], solid: false });
    const pin = { at: t, photo: true, up: 0.4 };
    const stop = this.every(() => {
      if (!this.free || this.ui.game) return;
      const d = flat(this.me.pos, t.pos);
      if ((d < 6 || (this.pulse > 0 && d < 25)) && !this.ui.pins.includes(pin)) this.ui.pins.push(pin);
      if (d < (o.r ?? 1.3)) {
        stop(); t.remove(); this.ui.pins = this.ui.pins.filter(p => p !== pin);
        this.photos.add(key); this.stats.photos++; this.points(TUNE.pointsPhoto, 'photo'); this.sound('photo'); this.flash(0.25);
        this.note(o.title || o.text || 'Lost photo found', 3, 'photo'); this.emit('photo', { key, title: o.title || '', text: o.text || '' });
      }
    });
  }

  // The current friend's knack: lights up everything worth a look, hidden things included.
  // A set piece that wants the button for itself sets g.ownKnack = true and listens for 'knack'.
  knack() {
    const a = this.me; if (!a) return;
    const k = KNACKS[a.who]; this.emit('knack', { actor: a, knack: k?.id });
    if (this.ownKnack || this.ui.game) return;
    if (this.knackWait > 0) { this.sound('ui_no'); return; }
    if (this.host.knack?.(this, a, k?.id) === true) return;
    this.knackWait = TUNE.knackCooldownSec; this.pulse = TUNE.knackPulseSec;
    this.sound('knack'); this.effect('sparkle', { pos: a.chest, color: 0xffd27a });
    a.play({ phil: 'look_around', stu: 'think', alan: 'sniff', doug: 'look_around' }[a.who] || 'look_around', { upper: true });
    for (const p of this.secret || []) if (!this.ui.pins.includes(p)) this.ui.pins.push(p);
    const near = this.ui.pins.filter(p => !p.photo).sort((p, q) => a.distTo(p.at) - a.distTo(q.at))[0];
    if (near) { a.watch(near.at); this.after(1.5, () => a.watch(null)); this.note(near.need && near.need !== a.who ? `${nameOf(near.need)} should see that` : `${k?.label || 'Hunch'}: over there`, 2); }
    else this.note('Nothing else catches your eye', 1.6);
  }

  // A timed press. kind: 'tap' | 'mash' | 'hold'. Resolves 'perfect' | 'good' | 'miss'.
  // Misses repeat unless o.once or o.fail is set.
  async react(o = {}) {
    this.unskip();
    const kind = o.kind || 'tap', action = o.action || 'use';
    const tries = o.tries || 0, mercy = 1 + Math.min(TUNE.promptMercyMax, tries * TUNE.promptMercy);
    const win = (o.sec ?? TUNE.promptWindowSec) * (this.easy ? 1.6 : 1) * (1 + this.assist * 0.3) * (kind === 'tap' ? 1 : 2.2) * mercy;
    const c = this.ui.cue = { kind, action, label: o.label || '', t: 0, sec: win, p: 0, zone: 0.65 };
    this.sound('tick'); if (o.slow) this.slow(o.slow);
    const r = await this.job((dt, j) => {
      c.t = j.t; const hit = this.input.take(action);
      if (kind === 'tap') { c.p = j.t / win; if (hit && j.t > 0.08) return { value: Math.abs(j.t - win * c.zone) <= TUNE.promptPerfectSec ? 'perfect' : 'good' }; }
      if (kind === 'mash') { if (hit) c.p += mercy / (o.count || 8); if ((this.holdToMash || this.easy) && this.input.held[action]) c.p += dt * 0.7; c.p = clamp(c.p - dt * 0.06); if (c.p >= 0.97) return { value: j.t < win * 0.6 ? 'perfect' : 'good' }; }
      if (kind === 'hold') {
        // Tapping instead of holding gets there too, more slowly.
        if (hit) c.p += TUNE.promptTapShare * mercy;
        c.p = clamp(c.p + (this.input.held[action] || (this.holdToMash && (c.on ||= hit)) ? dt * mercy / (o.hold ?? 1) : -dt * TUNE.promptDrain)); if (c.p >= 1) return { value: 'good' };
      }
      return j.t >= win ? { value: this.easy && !o.once ? 'good' : 'miss' } : false;
    }, {
      real: true, kind: 'react',
      bot: (inp, j) => { if (kind === 'hold') inp.press(action); else if (kind === 'mash') { if (Math.floor(j.t * 10) !== j.k) { j.k = Math.floor(j.t * 10); inp.tap(action); } } else if (j.t >= win * c.zone) inp.tap(action); },
      end: () => { this.ui.cue = null; this.input.release(action); if (o.slow) this.slow(1); },
    });
    if (r === 'miss') { this.sound('miss'); if (o.fail) return this.fail(o.fail); await o.onMiss?.(); return o.once ? r : this.react({ ...o, tries: tries + 1 }); }
    this.sound(r); this.points(r === 'perfect' ? TUNE.pointsPerfect : TUNE.pointsGood, 'react'); if (r === 'perfect') { this.stats.perfect++; this.emit('feat', { kind: 'perfect', n: 1 }); }
    return r;
  }

  // ------------------------------------------------------------ set pieces
  // Run a shared set piece from js/play: await g.play('drive', { ... }).
  play(kind, spec = {}) {
    const f = this.host.games?.[kind];
    if (!f) { this.warn(`unknown set piece ${kind}`); return this.now({ grade: 1, won: true }); }
    this.unskip();
    this.emit('piece', { kind, on: true });
    return Promise.resolve(f(this, spec)).then(r => { this.emit('piece', { kind, on: false, result: r }); return r; });
  }
  // The building block for set pieces.
  // def: { kind, state, setup(s,g), step(s,dt,g,input) -> result | undefined, bot(s,input,g,dt), end(s,g),
  //        buttons: ['use','alt'], labels: {use:'Hit'}, walk: keep walking, draw(ctx,w,h,s,ui) }
  minigame(def) {
    this.unskip();
    const s = { t: 0, kind: def.kind || 'custom', ...(def.state || {}) }, had = this.control;
    s.draw = def.draw; s.def = def;
    if (!def.walk) this.hold(true);
    this.ui.game = s; this.ui.buttons = def.buttons || ['use']; this.ui.labels = def.labels || {}; this.ui.stick = def.stick ?? true;
    this.emit('game', { kind: s.kind, on: true });
    def.setup?.(s, this);
    let over = false;
    return this.job((dt, j) => { s.t = j.t; const r = def.step(s, dt, this, this.input); return r === undefined || r === null ? false : { value: r }; }, {
      kind: 'game', real: def.real,
      bot: (inp, j) => (def.bot ? def.bot(s, inp, this, this.dt || TUNE.stepSec) : j.t > 0.5 && j.stop(def.autoResult ?? { grade: 1, won: true })),
      end: () => { if (over) return; over = true; def.end?.(s, this); if (this.ui.game === s) { this.ui.game = null; this.ui.buttons = this.ui.labels = null; this.ui.prompt = null; } if (!def.walk) this.control = had; this.input.held = {}; this.emit('game', { kind: s.kind, on: false }); },
    });
  }

  // ------------------------------------------------------------ stepping
  step(rdt = TUNE.stepSec) {
    if (this.loading || this.state === 'idle' || this.state === 'error') return;
    const inp = this.input;
    if (this.auto && this.state === 'play') {
      inp.x = inp.y = 0; inp.held.run = false;
      for (const j of [...this.jobs]) if (j.bot && this.jobs.includes(j)) { try { j.bot(inp, j); } catch (e) { return this.crash(e); } }
      if (this.cine && this.opts.autoSkip) this.skip();
    }
    if (this.paceLeft > 0 && (this.paceLeft -= rdt) <= 0) this.paceTo = 1;
    this.pace = follow(this.pace, this.paceTo, 8, rdt);
    let dt = this.skipping ? rdt * 4 : rdt * this.pace;
    if (this.stopLeft > 0) { this.stopLeft -= rdt; if (!this.skipping) dt *= 0.05; }
    this.dt = dt; this.time += dt; this.clock += rdt;
    if (this.state === 'play') { this.stats.time += rdt; this.sceneT += rdt; }
    for (const k in this.fxTo) { const v = follow(this.fx[k], this.fxTo[k], k === 'flash' ? 7 : 4, rdt); if (Math.abs(v - this.fxTo[k]) < 0.004) { this.fx[k] = this.fxTo[k]; delete this.fxTo[k]; } else this.fx[k] = v; }

    // switching friends
    this.swapWait -= rdt;
    if (inp.hit.swap && this.free && !this.auto) {
      const opts = this.party.filter(p => !p.fixed && p.visible), i = opts.indexOf(this.me);
      if (this.canSwap && opts.length > 1 && this.swapWait <= 0) { this.become(opts[(i + 1) % opts.length]); this.swapWait = TUNE.swapCooldownMs / 1000; this.sound('swap'); }
      else if (opts.length > 1 || this.party.length > 1) this.sound('ui_no');
    }
    this.knackWait -= rdt;
    if (this.pulse > 0 && (this.pulse -= rdt) <= 0) { this.pulse = 0; this.ui.pins.splice(0, this.ui.pins.length, ...this.ui.pins.filter(p => !p.found)); }
    if (inp.hit.clue && this.state === 'play' && (this.free || this.ui.game)) { try { this.knack(); } catch (e) { return this.crash(e); } }

    for (const t of this.things.values()) t.update(dt);
    for (const a of [...this.actors.values()]) if (!a.gone) a.update(dt);
    for (const a of this.guests.values()) a.update(rdt);

    const gen = this.gen; let spoke = false;
    for (const j of [...this.jobs]) {
      if (gen !== this.gen) break;
      if (!this.jobs.includes(j)) continue;
      j.t += j.kind === 'line' && !this.skipping ? rdt / (this.opts.rate || 1) : j.real && !this.skipping ? rdt : dt;
      if (spoke && j.kind === 'until') continue;
      let r; try { r = j.fn(j.real && !this.skipping ? rdt : dt, j); } catch (e) { return this.crash(e); }
      if (r) { if (j.kind === 'line') spoke = true; this.close(j, r === true ? true : r.value); }
    }
    // Jobs may have moved a car after its riders were placed.
    for (const t of this.things.values()) if (t.ride) t.follow();
    for (const a of this.actors.values()) if (a.ride) a.follow();
    // remember an early press briefly
    this.buffered = Math.max(0, this.buffered - rdt);
    if (TUNE.feel.buffer && inp.hit.use && this.free && !this.ui.game) this.buffered = TUNE.useBufferMs / 1000;

    const u = this.ui;
    for (const k of ['title', 'note']) if (u[k] && (u[k].t += rdt) > u[k].sec) u[k] = null;
    if (u.card) u.card.t += rdt;
    if (u.menu?.live) u.menu.t += rdt;
    if (this.hintT > 0 && (this.hintT -= rdt) <= 0) u.hint = '';
    if (u.goal && this.free && TUNE.feel.lateHints && this.lateHint && (this.goalT += rdt) > TUNE.hintAfterSec) { this.hint(this.lateHint, 7); this.goalT = 0; }
    this.cam.update(this.skipping ? dt : rdt);
    inp.end(rdt);
  }
  async run(n = 1, dt = TUNE.stepSec) { for (let i = 0; i < n; i++) { if (this.loading) await this.loading; this.step(dt); await tick(); } }
}
