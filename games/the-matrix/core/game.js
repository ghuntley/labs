// The simulation and the scripting context handed to every chapter beat.
// Pure JavaScript: runs identically in the browser and in node tests.
import { T } from './tuning.js';
import { CUES } from './cues.js';
import { World } from './world.js';
import { Actor, clipMeta } from './actor.js';
import { Camera } from './camera.js';
import { Input } from './input.js';
import { KITS, EMOTION_FACE, speakerName } from './vocab.js';
import { clamp, damp, dist, dist2, lerp, rng, hash, mix3, smooth, easeInOut } from './util.js';

export const lineSeconds = text => Math.max(T.lineMinSec, text.length / T.lineCharsPerSec + T.linePadSec);
// Let every pending promise continuation run.
export const flush = (() => {
  if (typeof MessageChannel !== 'undefined' && typeof window !== 'undefined') {
    const ch = new MessageChannel(), q = []; ch.port1.onmessage = () => q.shift()();
    return () => new Promise(r => { q.push(r); ch.port2.postMessage(0); });
  }
  return () => new Promise(r => setImmediate(r));
})();

export class Prop {
  constructor(g, id, d) {
    Object.assign(this, { kind: 'box', size: [1, 1, 1], yaw: 0, visible: true, state: 0, hp: 0, breakable: false, solid: false, mat: 'wood' }, d);
    this.g = g; this.id = id; this.pos = [...(d.pos || [0, 0, 0])]; this.rot = d.rot ? [...d.rot] : [0, this.yaw, 0]; this.vel = [0, 0, 0];
    this.data = { ...(d.data || {}) }; this.broken = false; this.home = { pos: [...this.pos], rot: [...this.rot], visible: this.visible, state: this.state };
    if (this.solid) this.col = g.world.add(this.collider());
  }
  collider() { const [sx, sy, sz] = this.size; return { box: [this.pos[0], this.pos[1] + sy / 2, this.pos[2], sx, sy, sz], yaw: this.rot[1], mat: this.mat, id: 'prop:' + this.id, tag: this.tag }; }
  set(o) { Object.assign(this, o); if (o.pos) this.pos = [...o.pos]; if (o.yaw !== undefined) this.rot[1] = o.yaw; this.sync(); return this; }
  sync() { this.yaw = this.rot[1]; if (this.col) { this.g.world.remove(this.col); this.col = this.visible && !this.broken && this.solid ? this.g.world.add(this.collider()) : null; } else if (this.solid && this.visible && !this.broken) this.col = this.g.world.add(this.collider()); this.rev = (this.rev || 0) + 1; }
  show(v = true) { return this.set({ visible: v }); }
  // Animate to {pos, rot, yaw, state} over dur seconds.
  to(o, dur = 1, ease = easeInOut) {
    const p0 = [...this.pos], r0 = [...this.rot], s0 = this.state, r1 = o.rot || (o.yaw !== undefined ? [r0[0], o.yaw, r0[2]] : r0);
    return this.g.tween(dur, u => { if (o.pos) this.pos = mix3(p0, o.pos, u); this.rot = mix3(r0, r1, u); this.yaw = this.rot[1]; if (o.state !== undefined) this.state = lerp(s0, o.state, u); }, ease).then(v => { this.sync(); return v; });
  }
  destroy(o = {}) { if (this.broken) return; this.broken = true; this.sync(); this.g.event('break', { prop: this, ...o }); this.g.fx(this.breakFx || (this.mat === 'glass' ? 'glass_shatter' : 'debris'), { pos: [this.pos[0], this.pos[1] + this.size[1] / 2, this.pos[2]], surface: this.mat, size: this.size, dir: o.dir, prop: this.id }); }
  reset() { Object.assign(this, { pos: [...this.home.pos], rot: [...this.home.rot], visible: this.home.visible, state: this.home.state, broken: false, vel: [0, 0, 0] }); this.sync(); }
}

export class Game {
  // env: { sets: {id: def}, combat: module, clips: {}, voice: (chapter, id) => seconds|0, loadSet?: async }
  constructor(env = {}, o = {}) {
    this.env = env; this.opts = o;
    this.seed = o.seed ?? 1; this.rand = rng(this.seed);
    this.difficulty = o.difficulty ?? 1;      // 0 story, 1 normal, 2 hard
    this.quick = !!o.quick;                   // shortened for tests
    this.auto = !!o.auto;                     // autopilot drives input
    this.input = new Input();
    this.time = 0; this.realTime = 0; this.scale = 1; this.scaleTarget = 1; this.slowT = 0; this.hitStop = 0; this.userScale = 1;
    this.events = []; this.listeners = new Map(); this.keepEvents = !o.headless;
    this.world = new World(); this.cam = new Camera(this);
    this.actors = new Map(); this.remotes = new Map(); this.props = new Map(); this.player = null;
    this.tasks = []; this.gen = 0; this.emitters = new Map(); this.emitSeq = 0;
    this.vars = {}; this.stats = { score: 0, kills: 0, deaths: 0, time: 0, perfect: 0, hits: 0, combo: 0, secrets: 0 };
    this.ui = this.blankUi();
    this.post = { fade: 0, fadeColor: [0, 0, 0], letterbox: 0, slowmo: 0, code: 0, glitch: 0, flash: 0, desat: 0, blur: 0, damage: 0, aberration: 0, vignette: 0, exposure: 0, whiteout: 0 };
    this.postTarget = {};
    this.lookId = 'neutral'; this.lookOver = {}; this.musicId = 'none'; this.musicLevel = 0.5; this.ambId = 'none';
    this.setId = null; this.setDef = null; this.variant = '';
    this.ctrl = 'none'; this.kit = new Set(); this.cine = false; this.skipping = false;
    this.state = 'idle'; this.beat = 0; this.chapter = null; this.line = null; this.loading = null;
    this.combat = env.combat ? env.combat.create(this) : null;
    this.viewHooks = [];
    this.carry = o.carry || {};               // small facts that survive from one chapter to the next
    this.errors = [];
    this.aspect = o.aspect || 16 / 9;          // shape of the screen, for framing and cursor mapping only
  }
  blankUi() { return { objective: '', marker: null, markers: [], prompt: null, hint: '', sub: null, choices: null, qte: null, banner: null, timer: null, meter: null, screen: null, boss: null, toast: null, hud: true, touch: null, caption: '' }; }

  // ------------------------------------------------------------ plumbing
  event(type, data = {}) { const e = { type, t: this.time, ...data }; if (this.keepEvents) this.events.push(e); this.tap?.(e); const l = this.listeners.get(type); if (l) for (const f of [...l]) f(e); return e; }
  on(type, fn) { let l = this.listeners.get(type); if (!l) this.listeners.set(type, l = new Set()); l.add(fn); return () => l.delete(fn); }
  drain() { const e = this.events; this.events = []; return e; }
  clip(name) { const m = clipMeta(name, this.env.clips); if (m.missing) this.warn(`unknown clip ${name}`); return m; }
  warn(msg) { if (!this.errors.includes(msg)) this.errors.push(msg); }
  // A promise bound to the current beat. Stale beats never resume.
  promise(exec) { const gen = this.gen; return new Promise((res, rej) => exec(v => { if (gen === this.gen) res(v); }, rej)); }
  // Per-step task. fn(dt, rdt, task) returns true (or {value}) to finish.
  task(fn, o = {}) {
    return this.promise(done => { const t = { fn, done, t: 0, real: !!o.real, bot: o.bot, kind: o.kind || 'task', cancel: v => this.endTask(t, v) }; this.tasks.push(t); if (o.init) o.init(t); });
  }
  endTask(t, v) { const i = this.tasks.indexOf(t); if (i < 0) return; this.tasks.splice(i, 1); t.end?.(); t.done(v); }
  every(fn) { const t = { fn: (dt, rdt) => { fn(dt, rdt); }, done() {}, t: 0, kind: 'every' }; this.tasks.push(t); return () => { const i = this.tasks.indexOf(t); if (i >= 0) this.tasks.splice(i, 1); }; }
  wait(sec, real = false) { if (this.skipping) sec = Math.min(sec, 0.02); return this.task((dt, rdt, t) => t.t >= sec, { real, kind: 'wait' }); }
  until(fn, timeout = Infinity) { return this.task((dt, rdt, t) => (fn() ? { value: true } : t.t >= timeout ? { value: false } : false), { kind: 'until' }); }
  tween(dur, fn, ease = smooth) { if (dur <= 0 || this.skipping) { fn(1); return this.promise(r => r(true)); } fn(0); return this.task((dt, rdt, t) => { const u = this.skipping ? 1 : clamp(t.t / dur, 0, 1); fn(ease(u), u); return u >= 1; }, { kind: 'tween' }); }
  all(...ps) { return Promise.all(ps.flat()); }
  race(...ps) { return Promise.race(ps.flat()); }
  bg(fn) { const gen = this.gen; Promise.resolve().then(() => gen === this.gen && fn(this)).catch(e => this.crash(e)); }
  after(sec, fn) { this.wait(sec).then(fn); }

  // ------------------------------------------------------------ chapter flow
  async start(chapter, beat = 0) {
    this.chapter = chapter; this.lines = chapter.lines || {}; this.vars = { ...(chapter.vars || {}), ...(this.opts.vars || {}) }; this.opts.vars = null;
    this.rand = rng(this.seed ^ hash(chapter.id));
    const i = clamp(beat, 0, chapter.beats.length - 1), cue = i > 0 && CUES[chapter.id]?.[chapter.beats[i].id];
    // Entered midway: pick up the music that would have been playing.
    if (cue) this.music(cue[0], { level: cue[1] });
    this.runBeat(i);
    await flush();
  }
  clearBeat() {
    this.gen++; this.tasks = []; this.listeners.clear();
    for (const a of [...this.actors.values()]) { a.removed = true; }
    this.actors.clear(); this.player = null;
    for (const id of this.emitters.keys()) this.event('emitStop', { id });
    this.emitters.clear();
    for (const p of this.props.values()) { if (p.temp) { if (p.col) this.world.remove(p.col); this.props.delete(p.id); } else p.reset(); }
    // A combat remark that has not reached the speakers yet would only click as the beat ends.
    const bark = this.combat?.barks?.cur;
    if (bark) { this.events = this.events.filter(e => e.line !== bark); this.event('lineEnd', { line: bark }); }
    this.combat?.reset();
    const keep = this.ui.hud; this.ui = this.blankUi(); this.ui.hud = keep;
    this.line = null; this.event('lineStop', {});
    this.scale = this.scaleTarget = 1; this.slowT = 0; this.hitStop = 0;
    for (const k in this.post) if (k !== 'fade' && k !== 'fadeColor') this.post[k] = 0;
    this.postTarget = {}; this.ctrl = 'none'; this.cine = false; this.skipping = false; this.kit = new Set();
    this.cam.followOpts = {}; this.cam.assist = null; this.cam.handheld = 0; this.cam.trauma = 0; this.cam.frameOn = null; this.cam.custom = null; this.cam.s = null; this.cam.mode = 'follow'; this.cam.target = null; this.cam.light = this.cam.subject = null;
    this.input.clear(); this.viewHooks = []; this.timeScaleLock = false;
    this.event('beatReset', {});
  }
  runBeat(i) {
    this.clearBeat();
    this.beat = i; this.state = 'play'; this.beatT = 0; this.failReason = '';
    const b = this.chapter.beats[i], gen = this.gen;
    this.checkpointVars = JSON.parse(JSON.stringify(this.vars));
    this.event('beat', { index: i, id: b.id });
    (async () => {
      try {
        if (b.set) await this.stage(b.set, b.stage || {});
        if (gen !== this.gen) return;
        await b.run(this);
        if (gen !== this.gen || this.state !== 'play') return;
        this.nextBeat();
      } catch (e) { if (gen === this.gen) this.crash(e); }
    })();
  }
  nextBeat() {
    this.event('beatDone', { index: this.beat, id: this.chapter.beats[this.beat].id });
    if (this.beat + 1 < this.chapter.beats.length) this.runBeat(this.beat + 1);
    else { this.gen++; this.tasks = []; this.state = 'done'; this.ctrl = 'none'; this.ui.sub = null; this.ui.prompt = null; this.event('chapterDone', { id: this.chapter.id, stats: this.stats }); }
  }
  retry() { this.vars = JSON.parse(JSON.stringify(this.checkpointVars || {})); this.post.fade = 0; this.runBeat(this.beat); }
  skipBeat() { if (this.state === 'play') { this.post.fade = 0; this.nextBeat(); } }
  fail(reason = 'You died.') {
    if (this.state !== 'play') return new Promise(() => {});
    if (this.player && !this.player.alive && this.rescue?.(this.player)) return Promise.resolve(false);
    this.state = 'failed'; this.failReason = reason; this.stats.deaths++; this.gen++; this.tasks = []; this.ctrl = 'none';
    this.ui.prompt = this.ui.qte = this.ui.choices = this.ui.sub = null; this.line = null; this.event('lineStop', {});
    this.event('fail', { reason }); this.sfx('fail');
    return new Promise(() => {});
  }
  crash(e) { this.state = 'error'; this.error = e; this.gen++; this.tasks = []; this.event('error', { error: e }); if (!this.opts.quiet) console.error(e); }
  stop() { this.clearBeat(); this.state = 'idle'; }

  // ------------------------------------------------------------ world
  // Enter a set. Resolves once the view has loaded it.
  stage(id, o = {}) {
    const def = this.env.sets?.[id];
    if (!def) throw new Error(`unknown set ${id}`);
    const variant = o.variant || '';
    const same = this.setId === id && this.variant === variant && !o.reload;
    if (!same) {
      for (const a of [...this.actors.values()]) if (!o.keep?.includes(a.id)) a.remove();
      if (this.player?.removed) this.player = null;
      for (const e of this.emitters.keys()) this.event('emitStop', { id: e });
      this.emitters.clear(); this.combat?.reset();
      const v = def.variants?.[variant] || {};
      if (variant && !def.variants?.[variant]) this.warn(`unknown variant ${id}/${variant}`);
      const merged = { ...def, ...v, anchors: { ...def.anchors, ...v.anchors }, props: { ...def.props, ...v.props }, colliders: [...(v.replaceColliders ? [] : def.colliders || []), ...(v.colliders || [])], env: { ...def.env, ...v.env } };
      this.setId = id; this.variant = variant; this.setDef = merged; this.world = new World(merged); this.props = new Map();
      for (const [pid, p] of Object.entries(merged.props)) if (p) this.props.set(pid, new Prop(this, pid, p));
      this.look(o.look || merged.look || 'neutral');
      this.ambience(o.ambience || merged.ambience || 'none');
      for (const e of merged.emitters || []) this.emit(e.fx, { ...e, persistent: true });
      this.event('stage', { id, variant });
      if (this.env.loadSet) {
        const gen = this.gen;
        this.loading = Promise.resolve(this.env.loadSet(this, merged, o)).catch(e => { console.error(e); this.warn(`set ${id} failed to load: ${e.message}`); });
        const L = this.loading;
        return L.then(() => { if (this.loading === L) this.loading = null; if (gen !== this.gen) return new Promise(() => {}); this.afterStage(o); });
      }
    } else {
      if (o.look) this.look(o.look); if (o.ambience) this.ambience(o.ambience);
      if (![...this.emitters.values()].some(e => e.o.persistent)) for (const e of this.setDef.emitters || []) this.emit(e.fx, { ...e, persistent: true });
    }
    this.afterStage(o);
    return this.promise(r => r(true));
  }
  afterStage(o) { if (o.fade !== false && this.post.fade > 0 && o.fadeIn !== false) this.fadeIn(o.fadeIn ?? 0.5); }
  // Resolve a target: [x,y,z,(yaw)] | 'anchor' | 'actorId' | 'propId' | Actor | Prop | {pos,yaw}
  where(t) {
    if (t == null) throw new Error('missing target');
    if (Array.isArray(t)) return t.length === 2 ? { pos: [t[0], 0, t[1]] } : { pos: [t[0], t[1], t[2]], yaw: t[3] };
    if (t instanceof Actor) return { pos: t.pos, yaw: t.yaw, actor: t };
    if (t instanceof Prop) return { pos: t.pos, yaw: t.rot[1], prop: t };
    if (typeof t === 'string') {
      if (t === 'player' && this.player) return this.where(this.player);
      const a = this.actors.get(t); if (a) return this.where(a);
      const an = this.setDef?.anchors?.[t]; if (an) return this.where(an);
      const p = this.props.get(t); if (p) return this.where(p);
      this.warn(`unknown target ${t} in ${this.setId}`); return { pos: [0, 0, 0], yaw: 0 };
    }
    return { pos: t.pos, yaw: t.yaw };
  }
  anchor(name) { const an = this.setDef?.anchors?.[name]; if (!an) { this.warn(`unknown anchor ${name} in ${this.setId}`); return [0, 0, 0, 0]; } return an; }
  prop(id) { let p = this.props.get(id); if (!p) { this.warn(`unknown prop ${id} in ${this.setId}`); p = new Prop(this, id, { temp: true, visible: false }); this.props.set(id, p); } return p; }
  addProp(id, d) { const old = this.props.get(id); if (old?.col) this.world.remove(old.col); const w = d.at ? this.where(d.at) : null; const p = new Prop(this, id, { ...(w ? { pos: w.pos, yaw: w.yaw || 0 } : {}), ...d, temp: true }); this.props.set(id, p); this.event('propAdd', { prop: p }); return p; }

  // ------------------------------------------------------------ actors
  spawn(id, cast, at = [0, 0, 0], o = {}) {
    const old = this.actors.get(id); if (old) old.remove();
    // Placed before it is registered, so g.spawn('guard', 'guard', 'guard') finds the anchor.
    const a = new Actor(this, id, cast, o); a.place(at, o.yaw); this.actors.set(id, a);
    if (o.held) for (const [s, p] of Object.entries(o.held)) a.hold(p, s);
    if (o.fx) Object.assign(a.fx, o.fx);
    this.event('spawn', { actor: a });
    return a;
  }
  actor(id) { if (id instanceof Actor) return id; if (id === 'player') return this.player; return this.actors.get(id) || null; }
  // Spawn (or take over) the player's character.
  hero(cast, at, o = {}) {
    const id = o.id || cast.split(':')[0];
    let a = this.actors.get(id);
    if (!a || o.respawn || (cast.includes(':') && a.costume !== cast.split(':')[1])) a = this.spawn(id, cast, at, { team: 'hero', ...o });
    else if (at != null) a.place(at, o.yaw);
    return this.possess(a, o);
  }
  possess(a, o = {}) {
    a = this.actor(a); if (this.player && this.player !== a) this.combat?.release(this.player);
    this.player = a; a.team = 'hero';
    this.abilities(o.kit || 'civilian', o);
    if (o.weapon) this.arm(a, o.weapon, o.ammo);
    this.control(o.control || 'walk');
    this.cam.follow({ snap: true, ...(o.cam || {}) });
    return a;
  }
  abilities(kit, o = {}) { this.kitName = Array.isArray(kit) ? 'custom' : kit; this.kit = new Set([...(Array.isArray(kit) ? kit : KITS[kit] || []), ...(o.add || [])]); for (const k of o.remove || []) this.kit.delete(k); if (this.player) this.combat?.possess(this.player, o); }
  can(k) { return this.kit.has(k); }
  arm(a, weapon, ammo) { a = this.actor(a); a.weapon = weapon; this.combat?.arm(a, weapon, ammo); return a; }
  // 'walk' | 'none' | custom name handled by a task
  control(mode) { this.ctrl = mode; if (mode === 'none' && this.player) { this.player.speed = 0; } this.event('control', { mode }); }
  get free() { return this.ctrl === 'walk' && !this.cine && this.state === 'play'; }

  // Scripted flight of an actor or prop along an arc, ignoring physics. o: {arc, ease, face}
  leap(who, to, dur = 1, o = {}) {
    const a = who instanceof Prop ? who : this.actor(who), p0 = [...a.pos], p1 = [...this.where(to).pos], mode = a.mode;
    if (a instanceof Actor) { a.stop(); a.mode = 'fixed'; if (o.face !== false && dist2(p0, p1) > 0.1) a.yaw = Math.atan2(p1[0] - p0[0], p1[2] - p0[2]); }
    return this.tween(dur, u => { a.pos = mix3(p0, p1, u); a.pos[1] += (o.arc || 0) * 4 * u * (1 - u); }, o.ease || (t => t)).then(r => { if (a instanceof Actor) a.mode = o.stay ? 'fixed' : mode; else a.sync(); return r; });
  }

  // ------------------------------------------------------------ presentation
  cutscene(on = true) { this.cine = on; this.postTarget.letterbox = on ? 1 : 0; if (on) { this.ui.prompt = null; if (this.player) this.player.speed = 0; } else { this.skipping = false; } this.event('cutscene', { on }); }
  // Run fn as a skippable cutscene, then hand back control.
  async scene(fn, o = {}) {
    const gen = this.gen, keep = this.cam.followOpts || {}; this.cutscene(true);
    await fn(this);
    if (gen !== this.gen) return new Promise(() => {});
    const skipped = this.skipping; this.cutscene(false);
    if (o.keepCamera !== true && this.player) this.cam.follow({ ...keep, target: keep.target && this.actor(keep.target) ? keep.target : undefined, blend: skipped ? 0 : o.blend ?? 0.6 });
    if (skipped) { this.post.fade = Math.max(this.post.fade, 0.6); this.fadeIn(0.3); }
  }
  skip() { if (this.cine && !this.skipping) { this.skipping = true; this.event('lineStop', {}); } }
  // Skipping runs only up to the next thing the player must do.
  unskip() { if (this.skipping) { this.skipping = false; this.post.fade = Math.max(this.post.fade, 0.5); this.fadeIn(0.25); } }
  look(id, over = {}, dur = 0) { if (typeof id === 'object') { over = id; id = this.lookId; } this.lookId = id; this.lookOver = over; this.event('look', { id, over, dur }); }
  // Set post-processing channels, immediately or eased.
  grade(o, now = false) { for (const k in o) { if (now) { this.post[k] = o[k]; delete this.postTarget[k]; } else this.postTarget[k] = o[k]; } }
  fade(to, dur = 0.5, color) { if (color) this.post.fadeColor = color; const f0 = this.post.fade; return this.tween(dur, u => { this.post.fade = lerp(f0, to, u); }); }
  fadeOut(d = 0.5, c = [0, 0, 0]) { return this.fade(1, d, c); }
  fadeIn(d = 0.6) { return this.fade(0, d); }
  flash(v = 1) { this.post.flash = v; this.postTarget.flash = 0; }
  shake(v = 0.4) { this.cam.addTrauma(v); this.event('shake', { v }); }
  // Slow time. dur in real seconds; omit to hold until g.slowmo(1).
  slowmo(scale, dur = 0, o = {}) { this.scaleTarget = scale; this.slowT = dur; if (o.now) this.scale = scale; this.event('slowmo', { scale, dur }); }
  freeze(sec) { this.hitStop = Math.max(this.hitStop, sec); }
  fx(name, o = {}) { if (o.at) o = { ...o, pos: [...this.where(o.at).pos] }; if (o.actor && typeof o.actor === 'string') o = { ...o, actor: this.actor(o.actor) }; if (o.actor && !o.pos) o = { ...o, pos: [...o.actor.pos], onActor: true }; return this.event('fx', { name, o }); }
  emit(name, o = {}) {
    const id = ++this.emitSeq; if (o.at) o = { ...o, pos: [...this.where(o.at).pos] };
    const e = { id, name, o, set: p => { Object.assign(e.o, p); this.event('emitSet', { id, o: e.o }); }, stop: () => { if (this.emitters.delete(id)) this.event('emitStop', { id }); } };
    this.emitters.set(id, e); this.event('emit', { id, name, o: e.o }); return e;
  }
  sfx(name, o = {}) { if (this.skipping) return; if (o.at) o = { ...o, pos: [...this.where(o.at).pos] }; this.event('sfx', { name, o }); }
  music(id, o = {}) { this.musicId = id; this.musicLevel = o.level ?? this.musicLevel; this.event('music', { id, ...o }); }
  intensity(level) { this.musicLevel = level; this.event('intensity', { level }); }
  ambience(id, o = {}) { this.ambId = id; this.event('ambience', { id, ...o }); }
  // Custom per-frame or one-off view code. fn(view, g) runs only in the browser.
  view(fn) { this.viewHooks.push(fn); this.event('view', { fn }); }
  // Named hook implemented by the current set's view module: hooks[name](args, view)
  call(name, args) { this.event('call', { name, args }); }

  // ------------------------------------------------------------ dialogue
  lineDef(id) {
    if (typeof id === 'object') return id;
    const l = this.lines[id]; if (!l) { this.warn(`unknown line ${id}`); return { who: 'narrator', text: '…', id }; }
    return { id, ...l };
  }
  lineDur(l) { return (l.id && this.env.voice?.(this.chapter?.id, l.id)) || l.dur || lineSeconds(l.text); }
  speaker(l, o) { return this.actor(o.actor || l.actor || l.who) || [...this.actors.values()].find(a => a.cast === l.who && !l.vo) || null; }
  mouth(a) { const L = a?.speaking || this.line; if (!L) return 0; if (this.env.mouth) { const m = this.env.mouth(L); if (m != null) return m; } const t = L.t * 13; return clamp(0.5 + 0.5 * Math.sin(t) * Math.sin(t * 0.37 + 1), 0, 1) * (L.t < L.dur - 0.2 ? 1 : 0); }
  // Speak one line. opts: {actor, vo, radio, wait:false, cam, gesture, gap}
  say(id, o = {}) {
    const l = this.lineDef(id);
    if (this.skipping) { this.tap?.({ type: 'lineSkipped', line: { ...l, name: l.name || speakerName(l.who) } }); return this.promise(r => r(true)); }
    if (this.line) this.endLine();
    const a = l.vo || o.vo ? null : this.speaker(l, o);
    const dur = this.quick ? Math.min(0.15, this.lineDur(l)) : this.lineDur(l);
    const L = this.line = { ...l, who: l.who, name: l.name || speakerName(l.who), t: 0, dur, actorRef: a, radio: o.radio ?? l.radio ?? false };
    this.ui.sub = { who: L.name, id: l.who, text: l.text, radio: L.radio || !!l.vo };
    if (a) {
      a.speaking = L; a.prevFace = a.face; const f = l.face || EMOTION_FACE[l.emo]; if (f && f !== 'neutral') a.emote(f, 0.4 + 0.6 * (l.int ?? 0.6));
      if (o.to) a.look(o.to);
      const gest = o.gesture ?? l.anim; if (gest) a.anim(gest, { upper: this.clip(gest).upper });
    }
    this.event('line', { line: L, chapter: this.chapter?.id });
    const p = this.task((dt, rdt, t) => {
      L.t = t.t;
      if (this.skipping) return true;
      if (o.skippable !== false && this.cine && t.t > 0.25 && (this.input.consume('interact') || this.input.consume('jump'))) return true;
      return t.t >= dur + (o.gap ?? 0);
    }, { real: true, kind: 'line', init: t => { L.task = t; t.end = () => { if (this.line === L) this.clearLine(); }; } });
    return o.wait === false ? (this.promise(r => r(true))) : p;
  }
  clearLine() { const L = this.line; if (!L) return; const a = L.actorRef; if (a) { a.speaking = null; if (!L.keepFace) a.emote(a.prevFace === a.face ? a.face : 'neutral'); } this.line = null; this.ui.sub = null; this.event('lineEnd', { line: L }); }
  endLine() { if (this.line?.task) this.endTask(this.line.task, true); else this.clearLine(); }
  // Speak several lines. With cam:true (default inside cutscenes) coverage is automatic.
  // ids may be a list, or a prefix string matching `${prefix}1`, `${prefix}2`... or `${prefix}_*`.
  async talk(ids, o = {}) {
    if (typeof ids === 'string') ids = Object.keys(this.lines).filter(k => k.startsWith(ids + '.') || k.startsWith(ids + '_'));
    const camOn = o.cam ?? this.cine; let n = o.n || 0, prev = null;
    const cast = [...new Set(ids.map(i => this.speaker(this.lineDef(i), {})).filter(Boolean))];
    for (const id of ids) {
      if (typeof id === 'function') { await id(this); continue; }
      if (typeof id === 'number') { await this.wait(id); continue; }
      const l = this.lineDef(id), a = l.vo ? null : this.speaker(l, {});
      const other = (l.to && this.actor(l.to)) || (prev && prev !== a ? prev : cast.find(c => c !== a)) || (a !== this.player ? this.player : null);
      if (a && other && o.look !== false) { a.look(other); if (other !== a) other.look(a); if (o.turn) a.turn(other); }
      if (camOn && a) {
        const kinds = o.kinds || ['ots', 'close', 'medium', 'ots', 'two', 'close'];
        let kind = l.cam || kinds[n % kinds.length]; if ((kind === 'ots' || kind === 'two') && !other) kind = 'medium';
        if (other && dist(a.pos, other.pos) > 4.5 && (kind === 'ots' || kind === 'two')) kind = 'medium';
        this.cam.frame(a, kind, { from: other, side: o.side ?? 1, dur: this.lineDur(l) + 0.5, push: 0.06 });
      }
      n++;
      await this.say(id, { gap: o.gap ?? (this.quick ? 0 : T.lineGapSec) });
      if (a) prev = a;
    }
    if (o.look !== false && o.keepLook !== true) for (const c of cast) c.look(null);
  }
  // Offer choices. Each: string | {text, line, value}. Resolves with value (or index).
  choose(opts, o = {}) {
    this.unskip();
    const list = opts.map((c, i) => { c = typeof c === 'string' ? { text: c } : c; const text = c.text || this.lineDef(c.line).text; return { ...c, text, value: c.value ?? i }; });
    this.ui.choices = { prompt: o.prompt || '', items: list.map(c => c.text), t: 0, limit: o.limit || 0 };
    this.event('choices', {});
    return this.task((dt, rdt, t) => {
      this.ui.choices.t = t.t; let c = this.input.choice;
      if (c < 0 && t.t > 0.3 && this.input.consume('interact') && o.quickPick) c = 0;
      if (c < 0 && o.limit && t.t >= o.limit) c = o.timeout ?? list.length - 1;
      if (c >= 0 && c < list.length && (t.t > 0.2 || this.auto)) return { value: c };
      return false;
    }, { real: true, kind: 'choose', bot: inp => { inp.choice = o.auto ?? 0; }, init: t => { t.end = () => { this.ui.choices = null; }; } })
      .then(async i => { this.sfx('ui_ok'); const c = list[i]; if (c.line) await this.say(c.line); if (o.key) this.vars[o.key] = c.value; return c.value; });
  }

  // ------------------------------------------------------------ objectives and interaction
  objective(text, target = null, o = {}) { this.ui.objective = text || ''; this.ui.marker = target == null ? null : { target, label: o.label || '' }; this.objT = 0; this.stuckHint = o.hint || '';
    // A hint given in the same breath as the objective belongs to it.
    if (!(this.realTime - (this.hintAt ?? -9) < T.hintCarrySec)) this.ui.hint = ''; if (text) { this.event('objective', { text }); } }
  hint(text, dur = 5) { this.ui.hint = text || ''; this.hintT = text ? dur : 0; this.hintAt = this.realTime; }
  banner(title, sub = '', dur = 3) { this.ui.banner = { title, sub, t: 0, dur }; this.event('banner', { title, sub }); }
  toast(text, dur = 2.5) { this.ui.toast = { text, t: 0, dur }; }
  score(n, why) { this.stats.score = Math.max(0, Math.round(this.stats.score + n)); this.event('score', { n, why }); }
  // 2D overlay drawn by the shell or a set-specific painter: {kind, ...}. null clears.
  screen(s) { this.ui.screen = s ? { t0: this.realTime, ...s } : null; this.event('screen', { s: this.ui.screen }); return this.ui.screen; }
  meter(label, v, o = {}) { this.ui.meter = label == null ? null : { label, v: clamp(v, 0, 1), ...o }; }
  countdown(sec, onEnd, label = '') {
    if (sec == null) { this.ui.timer = null; return () => {}; }
    const tm = this.ui.timer = { left: sec, label };
    const stop = this.every(dt => { if (this.ui.timer !== tm) return stop(); tm.left -= dt; if (tm.left <= 0) { tm.left = 0; this.ui.timer = null; stop(); onEnd ? onEnd() : this.fail('Out of time.'); } });
    return () => { stop(); if (this.ui.timer === tm) this.ui.timer = null; };
  }
  // Wait until the player reaches a target.
  reach(target, o = {}) {
    if (typeof o === 'string') o = { text: o };
    if (o.text !== undefined || !this.ui.objective) this.objective(o.text ?? this.ui.objective, target, o); else this.ui.marker = { target, label: o.label || '' };
    const r = o.r ?? T.gotoRadiusM;
    return this.task(() => { const p = this.where(target).pos, a = this.player; return a && dist2(a.pos, p) <= r && Math.abs(a.pos[1] - p[1]) < (o.dy ?? 2.5); },
      { kind: 'reach', bot: (inp, t) => this.botWalk(target, t), init: t => { t.end = () => { this.ui.marker = null; if (o.keep !== true) this.ui.objective = ''; }; } });
  }
  // Wait until the player presses interact near a target. target null = anywhere.
  interact(target, label = 'Interact', o = {}) {
    if (o.text) this.objective(o.text, target, o); else if (target != null && o.marker !== false) this.ui.marker = { target, label: '' };
    const r = o.r ?? T.interactRadiusM, act = o.action || 'interact';
    return this.task((dt, rdt, t) => {
      const a = this.player, near = target == null || (a && dist2(a.pos, this.where(target).pos) <= r && Math.abs(a.pos[1] - this.where(target).pos[1]) < 3);
      if (near) { this.ui.prompt = { action: act, label }; t.shown = true; if (t.t > 0.15 && this.input.consume(act)) { this.sfx(o.sfx || 'ui_ok'); return true; } }
      else if (t.shown) { this.ui.prompt = null; t.shown = false; }
      return false;
    }, { kind: 'interact', bot: (inp, t) => { if (target != null && dist2(this.player.pos, this.where(target).pos) > r * 0.8) this.botWalk(target, t); else if (t.t > 0.2) inp.tap(act); },
      init: t => { t.end = () => { this.ui.prompt = null; this.ui.marker = null; if (o.text) this.ui.objective = ''; }; } });
  }
  // Several simultaneous interactions; resolves with the chosen key. {key: {at, label}}
  interactAny(map, o = {}) {
    const keys = Object.keys(map); this.ui.markers = keys.map(k => ({ target: map[k].at, label: map[k].label }));
    if (o.text) this.objective(o.text);
    return this.task((dt, rdt, t) => {
      let best = null, bd = o.r ?? T.interactRadiusM;
      for (const k of keys) { const d = dist2(this.player.pos, this.where(map[k].at).pos); if (d <= (map[k].r ?? bd)) { bd = d; best = k; } }
      this.ui.prompt = best ? { action: 'interact', label: map[best].label } : null;
      if (best && t.t > 0.15 && this.input.consume('interact')) { this.sfx('ui_ok'); return { value: best }; }
      return false;
    }, { kind: 'interact', bot: (inp, t) => { const at = map[o.auto ?? keys[0]].at; if (dist2(this.player.pos, this.where(at).pos) > 1.2) this.botWalk(at, t); else if (t.t > 0.2) inp.tap('interact'); },
      init: t => { t.end = () => { this.ui.prompt = null; this.ui.markers = []; if (o.text) this.ui.objective = ''; }; } });
  }
  // Timed prompt. kind: 'press' | 'mash' | 'hold'. Resolves 'perfect' | 'good' | 'miss'.
  // By default a miss retries (retry:false to accept it, or fail:'reason').
  qte(o = {}) {
    this.unskip();
    const kind = o.kind || 'press', action = o.action || 'interact';
    const win = (o.window ?? T.qteWindowSec) * (this.difficulty === 0 ? 1.6 : this.difficulty === 2 ? 0.8 : 1) * (kind === 'press' ? 1 : 2);
    const need = o.count ?? 8;
    const q = this.ui.qte = { kind, action, label: o.label || '', t: 0, dur: win, p: 0 };
    this.sfx('qte_ready'); if (o.slow) this.slowmo(o.slow);
    return this.task((dt, rdt, t) => {
      q.t = t.t; const hit = this.input.consume(action);
      if (kind === 'press') { q.p = t.t / win; if (hit && t.t > 0.1) return { value: Math.abs(t.t - win * 0.6) < Math.min(T.qtePerfectSec, win * 0.18) ? 'perfect' : 'good' }; }
      else if (kind === 'mash') { if (hit) q.p = Math.min(1, q.p + 1 / need); if (this.opts.autoMash && this.input.down[action]) q.p = Math.min(1, q.p + rdt * 0.8); q.p = Math.max(0, q.p - rdt * 0.08); if (q.p >= 0.999 || q.p + 1 / need > 1 && hit) return { value: t.t < win * 0.6 ? 'perfect' : 'good' }; }
      else if (kind === 'hold') { q.p = clamp(q.p + (this.input.down[action] ? rdt / (o.holdSec ?? 1) : -rdt), 0, 1); if (q.p >= 1) return { value: 'good' }; }
      if (t.t >= win) return { value: this.difficulty === 0 && o.retry !== false ? 'good' : 'miss' };
      return false;
    }, { real: true, kind: 'qte', bot: (inp, t) => { if (kind === 'hold') inp.press(action); else if (kind === 'mash') { if (Math.floor(t.t * 12) !== t.k) { t.k = Math.floor(t.t * 12); inp.tap(action); } } else if (t.t >= win * 0.6) inp.tap(action); },
      init: t => { t.end = () => { this.ui.qte = null; this.input.release(action); if (o.slow) this.slowmo(1); }; } })
      .then(r => {
        if (r === 'miss') { this.sfx('qte_miss'); if (o.fail) return this.fail(o.fail); if (o.onMiss) o.onMiss(); if (o.retry !== false) return this.qte(o); return r; }
        this.sfx('qte_hit'); this.score(r === 'perfect' ? 150 : 75, 'qte'); if (r === 'perfect') this.stats.perfect++; return r;
      });
  }
  // Custom mechanic. def: {init(s,g), update(s,dt,g,input) -> undefined | result, bot(s,input,g), end(s,g), touch:[actions], labels:{action:'Boost'}, tap:true}
  // While active, s is exposed as g.ui.activity for the HUD or a view painter.
  activity(def) {
    if (this.skipping && def.bot !== undefined) this.unskip();
    const s = { t: 0, ...(def.state || {}) }; const prev = this.ctrl;
    if (def.control !== undefined) this.control(def.control); 
    this.ui.activity = s; s.kind = def.kind || 'custom'; if (def.touch) this.ui.touch = def.touch; this.ui.labels = def.labels || null; this.ui.tap = !!def.tap;
    this.input.ax = this.input.ay = 0; def.init?.(s, this);
    return this.task((dt, rdt) => { if (!this.auto) this.input.steer(rdt); s.t += def.real ? rdt : dt; const r = def.update(s, def.real ? rdt : dt, this, this.input); return r === undefined || r === false || r === null ? false : { value: r }; },
      { real: def.real, kind: 'activity', bot: (inp, t) => def.bot ? def.bot(s, inp, this) : t.cancel(def.autoResult ?? true),
        init: t => { t.end = () => { def.end?.(s, this); this.ui.activity = null; this.ui.touch = null; this.ui.labels = null; this.ui.tap = false; this.ui.prompt = null; if (def.control !== undefined) this.control(prev); }; } });
  }
  // Combat encounter, implemented by combat/. See combat/README.md.
  fight(spec) { if (!this.combat) throw new Error('no combat module'); this.unskip(); return this.combat.fight(spec); }

  // Autopilot steering toward a target.
  botWalk(target, t, run = true) {
    const a = this.player; if (!a) return; const p = this.where(target).pos;
    t.stuck = (t.stuck || 0) + T.stepSec;
    if (!t.wp || t.repath-- <= 0) { t.wp = this.world.path(a.pos, p, a.radius); t.repath = 45; }
    while (t.wp.length > 1 && dist2(a.pos, t.wp[0]) < 0.4) t.wp.shift();
    const w = t.wp[0] || p, dx = w[0] - a.pos[0], dz = w[2] - a.pos[2], l = Math.hypot(dx, dz) || 1;
    this.setMove(dx / l, dz / l); if (run && dist2(a.pos, p) > 4) this.input.down.sprint = true; else this.input.down.sprint = false;
    if (t.lastP && dist(t.lastP, a.pos) > 0.5) { t.stuck = 0; t.lastP = [...a.pos]; } else if (!t.lastP) t.lastP = [...a.pos];
    if (t.stuck > 3 || this.quick && t.t > 1.5) {
      // A real player would be stranded here, so say so.
      if (!this.cine && !this.skipping && (this.ctrl === 'none' && !a.goal || t.stuck > 3 && !this.quick)) this.warn(`cannot walk to ${typeof target === 'string' ? target : p.map(v => v.toFixed(1)).join(',')} in ${this.setId} (${this.chapter?.beats[this.beat]?.id}, control ${this.ctrl})`);
      a.place(p); t.stuck = 0;
    }
  }
  // Express a world-space direction as stick input.
  setMove(x, z) { const y = this.cam.yaw, f = [Math.sin(y), Math.cos(y)], r = [-Math.cos(y), Math.sin(y)]; this.input.my = x * f[0] + z * f[1]; this.input.mx = x * r[0] + z * r[1]; }
  moveVec() { const y = this.cam.yaw, { mx, my } = this.input; let x = Math.sin(y) * my - Math.cos(y) * mx, z = Math.cos(y) * my + Math.sin(y) * mx; const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; } return [x, 0, z]; }

  // ------------------------------------------------------------ stepping
  step(rdt = T.stepSec) {
    if (this.loading || this.state === 'idle' || this.state === 'error') return;
    if (this.auto && this.state === 'play') { this.input.mx = this.input.my = 0; this.input.down.sprint = false; for (const t of [...this.tasks]) if (t.bot) t.bot(this.input, t); if (this.cine && this.opts.autoSkip) this.skip(); }
    if (this.slowT > 0) { this.slowT -= rdt; if (this.slowT <= 0) { this.scaleTarget = 1; this.event('slowmo', { scale: 1, dur: 0 }); } }
    this.scale = damp(this.scale, this.scaleTarget, T.slowEaseK, rdt); if (Math.abs(this.scale - this.scaleTarget) < 0.002) this.scale = this.scaleTarget;
    let dt = rdt * this.scale * this.userScale;
    if (this.hitStop > 0) { this.hitStop -= rdt; dt *= 0.05; }
    if (this.skipping) dt = rdt * 4;
    this.dt = dt; this.rdt = rdt; this.time += dt; this.realTime += rdt;
    if (this.state === 'play') { this.stats.time += rdt; this.beatT += rdt; }
    this.post.slowmo = damp(this.post.slowmo, clamp(1 - this.scale, 0, 1), 8, rdt);
    for (const k in this.postTarget) { const v = damp(this.post[k], this.postTarget[k], k === 'flash' ? 6 : 5, rdt); this.post[k] = Math.abs(v - this.postTarget[k]) < 0.003 ? this.postTarget[k] : v; }
    if (this.combat) this.combat.update(dt, rdt);
    for (const a of [...this.actors.values()]) if (!a.removed) a.update(dt);
    for (const a of this.remotes.values()) a.update(rdt);
    const gen = this.gen; let spoke = false;
    for (const t of [...this.tasks]) {
      if (gen !== this.gen) break; if (!this.tasks.includes(t)) continue;
      // Let whoever was speaking start the next line before `until(() => !g.line)` looks.
      if (spoke && t.kind === 'until') { t.t += t.real && !this.skipping ? rdt : dt; continue; }
      t.t += t.real && !this.skipping ? rdt : dt;
      if (this.skipping && t.kind === 'wait') t.t = 1e9;
      let r; try { r = t.fn(dt, rdt, t); } catch (e) { this.crash(e); return; }
      if (r) { if (t.kind === 'line') spoke = true; this.endTask(t, r === true ? true : r.value); }
    }
    // skipping fast-forwards movement and animation
    if (this.skipping) { for (const a of this.actors.values()) { if (a.goal && a.path) { a.pos = [...a.path[a.path.length - 1]]; const G = a.goal; a.goal = a.path = null; if (G.yaw !== undefined) a.yaw = G.yaw; G.done?.(true); } if (a.act && !a.act.loop) a.act.t = a.act.dur; } if (this.cam.s) this.cam.s.t = 1e6; }
    const u = this.ui;
    for (const k of ['banner', 'toast']) if (u[k] && (u[k].t += rdt) > u[k].dur) u[k] = null;
    if (this.hintT > 0 && (this.hintT -= rdt) <= 0) u.hint = '';
    if (u.objective && this.free && this.opts.hints !== false) { this.objT += rdt; if (this.stuckHint && this.objT > T.hintAfterSec) { this.hint(this.stuckHint, 7); this.objT = 0; } }
    this.cam.update(dt, rdt);
    this.input.endStep(rdt);
  }
  async advance(n = 1, dt = T.stepSec) { for (let i = 0; i < n; i++) { if (this.loading) await this.loading; this.step(dt); await flush(); } }
}
