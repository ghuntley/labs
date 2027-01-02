// The simulation and the scripting context (`g`) handed to every scene.
// Pure JavaScript: runs the same in the browser and in node tests.
import { T } from './tuning.js';
import { Collide } from './collide.js';
import { Actor, clipMeta } from './actor.js';
import { Camera } from './camera.js';
import { moveFor } from './coverage.js';
import { Input } from './input.js';
import { EMOTION_FACE, speakerName } from './vocab.js';
import { clamp, damp, dist, dist2, lerp, rng, hash, mix3, smooth, easeInOut, linear } from './math.js';

export const lineSeconds = text => Math.max(T.lineMinSec, text.length / T.lineCharsPerSec + T.linePadSec);
export const flush = (() => {
  if (typeof MessageChannel !== 'undefined' && typeof window !== 'undefined') {
    const ch = new MessageChannel(), q = []; ch.port1.onmessage = () => q.shift()();
    return () => new Promise(r => { q.push(r); ch.port2.postMessage(0); });
  }
  return () => new Promise(r => setImmediate(r));
})();
const never = () => new Promise(() => {});
export const POST = { fade: 0, bars: 0, flash: 0, desat: 0, blur: 0, hurt: 0, vignette: 0, exposure: 0, whiteout: 0, dream: 0, dizzy: 0, speed: 0, sepia: 0, iris: 0, glow: 0 };

export class Prop {
  constructor(g, id, d) {
    Object.assign(this, { kind: 'crate', size: [1, 1, 1], yaw: 0, visible: true, state: 0, hp: 0, breakable: false, solid: false, mat: 'wood', scale: 1 }, d);
    this.g = g; this.id = id; this.pos = [...(d.pos || [0, 0, 0])]; this.rot = d.rot ? [...d.rot] : [0, this.yaw, 0]; this.yaw = this.rot[1]; this.vel = [0, 0, 0];
    this.data = { ...(d.data || {}) }; this.broken = false; this.rev = 0;
    this.home = { pos: [...this.pos], rot: [...this.rot], visible: this.visible, state: this.state, scale: this.scale, hp: this.hp, data: { ...this.data } };
    if (this.solid && this.visible) this.col = g.world.add(this.collider());
  }
  collider() { const [sx, sy, sz] = this.size; return { box: [this.pos[0], this.pos[1] + sy / 2, this.pos[2], sx, sy, sz], yaw: this.rot[1], mat: this.mat, id: 'prop:' + this.id, tag: this.tag, cam: this.cam }; }
  get center() { return [this.pos[0], this.pos[1] + this.size[1] / 2, this.pos[2]]; }
  set(o) { Object.assign(this, o); if (o.pos) this.pos = [...o.pos]; if (o.yaw !== undefined) this.rot[1] = o.yaw; this.sync(); return this; }
  sync() { this.yaw = this.rot[1]; if (this.col) { this.g.world.remove(this.col); this.col = null; } if (this.solid && this.visible && !this.broken) this.col = this.g.world.add(this.collider()); this.rev++; }
  show(v = true) { return this.set({ visible: v }); }
  to(o, dur = 1, ease = easeInOut) {
    const p0 = [...this.pos], r0 = [...this.rot], s0 = this.state, k0 = this.scale, r1 = o.rot || (o.yaw !== undefined ? [r0[0], o.yaw, r0[2]] : r0);
    return this.g.tween(dur, u => { if (o.pos) this.pos = mix3(p0, o.pos, u); this.rot = mix3(r0, r1, u); this.yaw = this.rot[1]; if (o.state !== undefined) this.state = lerp(s0, o.state, u); if (o.scale !== undefined) this.scale = lerp(k0, o.scale, u); }, ease).then(v => { this.sync(); return v; });
  }
  destroy(o = {}) {
    if (this.broken) return; this.broken = true; this.sync();
    this.g.event('break', { prop: this, ...o });
    this.g.fx(this.breakFx || (this.mat === 'glass' ? 'shatter' : this.mat === 'wood' ? 'splinters' : 'debris'), { pos: this.center, surface: this.mat, size: this.size, dir: o.dir, prop: this.id });
    this.g.sfx(this.breakSfx || (this.mat === 'glass' ? 'glass_break' : this.mat === 'wood' ? 'wood_break' : 'stone_break'), { pos: this.pos });
    if (this.coins) this.g.spill(this.center, this.coins);
    this.onBreak?.(this.g, this);
  }
  remove() { if (this.col) this.g.world.remove(this.col); this.col = null; this.g.props.delete(this.id); }
  reset() { const h = this.home; Object.assign(this, { pos: [...h.pos], rot: [...h.rot], visible: h.visible, state: h.state, scale: h.scale, hp: h.hp, data: { ...h.data }, broken: false, vel: [0, 0, 0] }); this.sync(); }
}

export class Game {
  // env: { sets, models, play, clips, voice(chapter,id)->sec, mouth(line), loadSet(g,def,o) }
  constructor(env = {}, o = {}) {
    this.env = env; this.opts = o;
    this.seed = o.seed ?? 1; this.rand = rng(this.seed);
    this.difficulty = o.difficulty ?? 1; this.quick = !!o.quick; this.auto = !!o.auto;
    this.input = new Input();
    this.time = 0; this.realTime = 0; this.dt = this.rdt = T.stepSec; this.scale = 1; this.scaleTarget = 1; this.slowT = 0; this.hitStop = 0; this.userScale = 1;
    this.events = []; this.listeners = new Map(); this.keepEvents = !o.headless;
    this.world = new Collide(); this.cam = new Camera(this);
    this.actors = new Map(); this.remotes = new Map(); this.props = new Map(); this.player = null;
    this.tasks = []; this.gen = 0; this.emitters = new Map(); this.pickups = new Map(); this.seq = 0;
    this.vars = {}; this.stats = { score: 0, kos: 0, falls: 0, time: 0, perfect: 0, coins: 0, combo: 0, secrets: 0 };
    this.found = new Set(o.found || []);
    this.ui = this.blankUi();
    this.post = { ...POST, fadeColor: [0, 0, 0], flashColor: [1, 1, 1] }; this.postTarget = {};
    this.lookId = 'neutral'; this.lookOver = {}; this.musicId = 'none'; this.musicLevel = 0.5; this.ambId = 'none';
    this.setId = null; this.setDef = null; this.variant = '';
    this.ctrl = 'none'; this.cine = false; this.skipping = false;
    this.state = 'idle'; this.beat = 0; this.chapter = null; this.line = null; this.loading = null; this.lines = {};
    this.viewHooks = []; this.carry = o.carry || {}; this.errors = []; this.aspect = o.aspect || 16 / 9;
    this.play = env.play ? env.play.create(this) : null;
  }
  blankUi() { return { objective: '', marker: null, markers: [], prompt: null, hint: '', sub: null, choices: null, qte: null, banner: null, timer: null, meter: null, counter: null, screen: null, boss: null, toast: null, hud: true, touch: null, labels: null, tap: false, pointer: false, activity: null, caption: '' }; }

  // ------------------------------------------------------------ plumbing
  event(type, data = {}) { const e = { type, t: this.time, ...data }; if (this.keepEvents) this.events.push(e); this.tap?.(e); const l = this.listeners.get(type); if (l) for (const f of [...l]) f(e); return e; }
  on(type, fn) { let l = this.listeners.get(type); if (!l) this.listeners.set(type, l = new Set()); l.add(fn); return () => l.delete(fn); }
  drain() { const e = this.events; this.events = []; return e; }
  clip(name) { const m = clipMeta(name, this.env.clips); if (m.missing) this.warn(`unknown clip ${name}`); return m; }
  warn(msg) { if (!this.errors.includes(msg)) this.errors.push(msg); }
  promise(exec) { const gen = this.gen; return new Promise((res, rej) => exec(v => { if (gen === this.gen) res(v); }, rej)); }
  // fn(dt, rdt, task) -> true | {value} to finish. o: {real, bot(input, task), kind, end}
  task(fn, o = {}) { return this.promise(done => { const t = { fn, done, t: 0, real: !!o.real, bot: o.bot, kind: o.kind || 'task', end: o.end, cancel: v => this.endTask(t, v) }; this.tasks.push(t); o.init?.(t); }); }
  endTask(t, v) { const i = this.tasks.indexOf(t); if (i < 0) return; this.tasks.splice(i, 1); t.end?.(); t.done(v); }
  every(fn) { const t = { fn: (dt, rdt) => { fn(dt, rdt); }, done() {}, t: 0, kind: 'every' }; this.tasks.push(t); return () => { const i = this.tasks.indexOf(t); if (i >= 0) this.tasks.splice(i, 1); }; }
  wait(sec, real = false) { if (this.skipping) sec = 0; return this.task((dt, rdt, t) => t.t >= sec, { real, kind: 'wait' }); }
  until(fn, timeout = Infinity) { return this.task((dt, rdt, t) => (fn() ? { value: true } : t.t >= timeout ? { value: false } : false), { kind: 'until' }); }
  tween(dur, fn, ease = smooth) { if (dur <= 0 || this.skipping) { fn(1, 1); return this.promise(r => r(true)); } fn(0, 0); return this.task((dt, rdt, t) => { const u = this.skipping ? 1 : clamp(t.t / dur); fn(ease(u), u); return u >= 1; }, { kind: 'tween' }); }
  all(...ps) { return Promise.all(ps.flat()); }
  race(...ps) { return Promise.race(ps.flat()); }
  bg(fn) { const gen = this.gen; Promise.resolve().then(() => gen === this.gen && fn(this)).catch(e => { if (gen === this.gen) this.crash(e); }); }
  after(sec, fn) { this.wait(sec).then(() => fn(this)); }
  // Shortens long durations in automated runs.
  dur(sec, q = 1.5) { return this.quick ? Math.min(sec, q) : sec; }

  // ------------------------------------------------------------ chapter flow
  async start(chapter, beat = 0) {
    this.chapter = chapter; this.lines = chapter.lines || {}; this.vars = { ...(chapter.vars || {}), ...(this.opts.vars || {}) }; this.opts.vars = null;
    this.rand = rng(this.seed ^ hash(chapter.id));
    this.runBeat(clamp(beat, 0, chapter.beats.length - 1)); await flush();
  }
  clearBeat() {
    this.gen++; this.tasks = []; this.listeners.clear();
    for (const a of this.actors.values()) a.removed = true;
    this.actors.clear(); this.player = null; this.pickups.clear();
    for (const id of this.emitters.keys()) this.event('emitStop', { id });
    this.emitters.clear();
    for (const p of [...this.props.values()]) { if (p.temp) p.remove(); else p.reset(); }
    for (const c of this.world.cols) c.off = !!c.src.off;
    this.play?.reset();
    const keep = this.ui.hud; this.ui = this.blankUi(); this.ui.hud = keep; this.hintT = 0; this.stuckHint = '';
    this.line = null; this.event('lineStop', {});
    this.scale = this.scaleTarget = 1; this.slowT = this.hitStop = 0;
    for (const k in POST) if (k !== 'fade') this.post[k] = 0;
    this.postTarget = {}; this.ctrl = 'none'; this.cine = this.skipping = false;
    if (this.setDef) { this.look(this.setDef.look || 'neutral'); }
    this.cam.reset(); this.input.clear(); this.viewHooks = [];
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
    else { this.gen++; this.tasks = []; this.state = 'done'; this.ctrl = 'none'; this.ui.sub = this.ui.prompt = null; this.event('chapterDone', { id: this.chapter.id, stats: this.stats }); }
  }
  retry() { this.vars = JSON.parse(JSON.stringify(this.checkpointVars || {})); this.post.fade = 0; this.runBeat(this.beat); }
  skipBeat() { if (this.state === 'play' || this.state === 'failed' || this.state === 'error') { this.state = 'play'; this.post.fade = 0; this.nextBeat(); } }
  fail(reason = 'That did not go to plan.') {
    if (this.state !== 'play') return never();
    if (this.player && !this.player.alive && this.rescue?.(this.player)) return this.promise(r => r(false));
    this.state = 'failed'; this.failReason = reason; this.stats.falls++; this.gen++; this.tasks = []; this.ctrl = 'none';
    this.ui.prompt = this.ui.qte = this.ui.choices = this.ui.sub = null; this.line = null; this.event('lineStop', {});
    this.event('fail', { reason }); this.sfx('fail');
    return never();
  }
  crash(e) { this.state = 'error'; this.error = e; this.gen++; this.tasks = []; this.event('error', { error: e }); if (!this.opts.quiet) console.error(e); }
  stop() { this.clearBeat(); this.state = 'idle'; }

  // ------------------------------------------------------------ world
  stage(id, o = {}) {
    const def = this.env.sets?.[id]; if (!def) throw new Error(`unknown set ${id}`);
    const variant = o.variant || '';
    if (this.setId !== id || this.variant !== variant || o.reload) {
      for (const a of [...this.actors.values()]) if (!o.keep?.includes(a.id)) a.remove();
      if (this.player?.removed) this.player = null;
      for (const e of this.emitters.keys()) this.event('emitStop', { id: e });
      this.emitters.clear(); this.pickups.clear(); this.play?.reset();
      if (this.player) this.play?.possess(this.player, this.heroOpts || {});
      const v = def.variants?.[variant] || {};
      if (variant && !def.variants?.[variant]) this.warn(`unknown variant ${id}/${variant}`);
      const m = { ...def, ...v, marks: { ...def.marks, ...v.marks }, props: { ...def.props, ...v.props }, colliders: [...(v.replaceColliders ? [] : def.colliders || []), ...(v.colliders || [])], env: { ...def.env, ...v.env } };
      this.setId = id; this.variant = variant; this.setDef = m; this.world = new Collide(m); this.props = new Map();
      for (const [pid, p] of Object.entries(m.props)) if (p) this.props.set(pid, new Prop(this, pid, p));
      this.look(o.look || m.look || 'neutral'); this.ambience(o.ambience || m.ambience || 'none');
      for (const e of m.emitters || []) this.emit(e.fx, { ...e, persistent: true });
      this.event('stage', { id, variant });
      if (this.env.loadSet) {
        const gen = this.gen, L = this.loading = Promise.resolve(this.env.loadSet(this, m, o)).catch(e => { console.error(e); this.warn(`set ${id} failed to load: ${e.message}`); });
        return L.then(() => { if (this.loading === L) this.loading = null; if (gen !== this.gen) return never(); this.afterStage(o); });
      }
    } else {
      if (o.look) this.look(o.look);
      this.ambience(o.ambience || this.setDef.ambience || 'none');
      if (![...this.emitters.values()].some(e => e.o.persistent)) for (const e of this.setDef.emitters || []) this.emit(e.fx, { ...e, persistent: true });
    }
    this.afterStage(o);
    return this.promise(r => r(true));
  }
  afterStage(o) { if (this.post.fade > 0 && o.fadeIn !== false) this.fadeIn(o.fadeIn ?? 0.5); }
  // [x,y,z,yaw?] | [x,z] (on the ground) | mark | actor id | prop id | 'player' | Actor | Prop
  where(t) {
    if (t == null) throw new Error('missing target');
    if (Array.isArray(t)) return t.length === 2 ? { pos: [t[0], this.world.height(t[0], t[1]), t[1]] } : { pos: [t[0], t[1], t[2]], yaw: t[3] };
    if (t instanceof Actor) return { pos: t.pos, yaw: t.yaw, actor: t };
    if (t instanceof Prop) return { pos: t.pos, yaw: t.rot[1], prop: t };
    if (typeof t === 'string') {
      if (t === 'player' && this.player) return this.where(this.player);
      const a = this.actors.get(t); if (a) return this.where(a);
      const m = this.setDef?.marks?.[t]; if (m) return this.where(m);
      const p = this.props.get(t); if (p) return this.where(p);
      this.warn(`unknown target ${t} in ${this.setId}`); return { pos: [0, this.world.height(0, 0), 0], yaw: 0 };
    }
    return { pos: t.pos, yaw: t.yaw };
  }
  mark(name) { const m = this.setDef?.marks?.[name]; if (!m) { this.warn(`unknown mark ${name} in ${this.setId}`); return [0, 0, 0, 0]; } const w = this.where(m); return [...w.pos, w.yaw || 0]; }
  ground(x, z) { return [x, this.world.height(x, z), z]; }
  prop(id) { let p = this.props.get(id); if (!p) { this.warn(`unknown prop ${id} in ${this.setId}`); p = new Prop(this, id, { temp: true, visible: false }); this.props.set(id, p); } return p; }
  addProp(id, d) { this.props.get(id)?.remove(); const w = d.at ? this.where(d.at) : null; const p = new Prop(this, id, { ...(w ? { pos: w.pos, yaw: w.yaw || 0 } : {}), ...d, temp: true }); this.props.set(id, p); this.event('propAdd', { prop: p }); return p; }

  // ------------------------------------------------------------ actors
  // g.spawn('donkey', 'door') or g.spawn('guard2', 'knight:evil', [x,y,z], opts)
  spawn(id, cast, at, o = {}) {
    if (at === undefined || (at && typeof at === 'object' && !Array.isArray(at) && !(at instanceof Actor) && !(at instanceof Prop))) { o = at || {}; at = cast; cast = id; }
    this.actors.get(id)?.remove();
    const a = new Actor(this, id, cast, o), m = typeof at === 'string' && this.setDef?.marks?.[at];
    a.place(m || at, o.yaw); this.actors.set(id, a);
    if (typeof o.held === 'string') a.hold(o.held); else if (o.held) for (const [s, p] of Object.entries(o.held)) a.hold(p, s);
    if (o.fx) Object.assign(a.fx, o.fx);
    if (o.follow) a.follow(o.follow);
    this.event('spawn', { actor: a });
    return a;
  }
  // Several extras: g.extras('guard', 'knight', [marks...], o)
  extras(prefix, cast, spots, o = {}) { return spots.map((s, i) => this.spawn(`${prefix}${i + 1}`, Array.isArray(cast) ? cast[i % cast.length] : cast, s, { seed: i + 1, ...o })); }
  actor(id) { if (id instanceof Actor) return id; if (id === 'player') return this.player; return this.actors.get(id) || null; }
  hero(cast, at, o = {}) {
    const [base, costume] = cast.split(':'), id = o.id || base;
    let a = this.actors.get(id);
    if (!a || o.respawn || a.cast !== base) a = this.spawn(id, cast, at, { team: 'hero', ...o });
    else { if (costume) a.wear(costume); if (at != null) a.place(at, o.yaw); }
    return this.possess(a, o);
  }
  possess(a, o = {}) {
    a = this.actor(a); if (this.player && this.player !== a) this.play?.release(this.player);
    this.player = a; a.team = 'hero'; this.heroOpts = o;
    this.play?.possess(a, o);
    this.control(o.control || 'walk');
    this.cam.follow({ snap: true, ...(o.cam || {}) });
    return a;
  }
  kit(name, o = {}) { this.heroOpts = { ...this.heroOpts, ...o, kit: name }; if (this.player) this.play?.possess(this.player, this.heroOpts); }
  control(mode) { this.ctrl = mode; if (mode === 'none' && this.player) this.player.speed = 0; this.event('control', { mode }); }
  get free() { return this.ctrl === 'walk' && !this.cine && this.state === 'play'; }
  // Scripted arc for an actor or prop.
  leap(who, to, dur = 0.8, o = {}) {
    const a = who instanceof Prop ? who : this.actor(who), p0 = [...a.pos], p1 = [...this.where(to).pos], isA = a instanceof Actor, mode = a.mode;
    if (isA) { a.stop(); a.mode = 'fixed'; if (o.face !== false && dist2(p0, p1) > 0.1) a.yaw = Math.atan2(p1[0] - p0[0], p1[2] - p0[2]); if (o.clip) a.anim(o.clip, { dur }); }
    const arc = o.arc ?? 1;
    return this.tween(dur, u => { a.pos = mix3(p0, p1, u); a.pos[1] += arc * 4 * u * (1 - u); if (o.spin) { if (isA) a.pitch = o.spin * u * Math.PI * 2; else a.rot[0] = o.spin * u * Math.PI * 2; } }, o.ease || linear)
      .then(r => { if (isA) { a.mode = o.stay ? 'fixed' : mode; if (o.spin) a.pitch = 0; } else a.sync(); return r; });
  }

  // ------------------------------------------------------------ pickups
  // Collectible floating in the world. kind: coin | secret | heart | any HELD id or custom name.
  pickup(at, o = {}) {
    const id = o.id || 'pk' + ++this.seq, w = this.where(at), kind = o.kind || 'coin';
    const p = { r: T.pickupRadiusM, value: kind === 'secret' ? T.secretValue : T.coinValue, vel: null, ...o, id, kind, t: 0, got: false, pos: o.pos ? [...o.pos] : [w.pos[0], w.pos[1] + (o.lift ?? (kind === 'coin' ? 0.8 : 1)), w.pos[2]] };
    if (kind === 'secret') { p.key = `${this.chapter?.id}:${o.id || this.beat}`; if (this.found.has(p.key)) p.again = true; }
    this.pickups.set(id, p); return p;
  }
  coins(points, o = {}) { return points.map(p => this.pickup(p, o)); }
  coinLine(a, b, n = 5, o = {}) { const A = this.where(a).pos, B = this.where(b).pos; return this.coins(Array.from({ length: n }, (_, i) => { const u = n > 1 ? i / (n - 1) : 0, p = mix3(A, B, u); p[1] += (o.arc || 0) * 4 * u * (1 - u); return p; }), o); }
  coinRing(c, r = 3, n = 8, o = {}) { const C = this.where(c).pos; return this.coins(Array.from({ length: n }, (_, i) => [C[0] + Math.sin(i / n * 6.283) * r, C[1], C[2] + Math.cos(i / n * 6.283) * r]), o); }
  // A hidden golden onion. One or two per chapter; `id` must be unique in the chapter.
  secret(id, at, text = 'You found a golden onion!') { return this.pickup(at, { id, kind: 'secret', text }); }
  spill(pos, n = 5) { for (let i = 0; i < n; i++) { const a = this.rand() * 6.283, s = this.rand.range(1.5, 3.5); this.pickup(pos, { pos, vel: [Math.sin(a) * s, this.rand.range(4, 7), Math.cos(a) * s], delay: 0.4, magnet: 4 }); } }
  collect(p) {
    if (p.got) return; p.got = true; this.pickups.delete(p.id);
    if (p.kind === 'coin') { this.stats.coins++; this.streak = this.realTime - (this.coinAt ?? -9) < 0.8 ? Math.min(7, (this.streak || 0) + 1) : 0; this.coinAt = this.realTime; this.sfx('coin', { rate: 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][this.streak] / 12), vol: 0.6 }); this.score(p.value, 'coin'); }
    else if (p.kind === 'secret') { this.found.add(p.key); this.stats.secrets++; this.sfx('secret'); this.toast(p.text, 3); this.score(p.value, 'secret'); this.fx('sparkle', { pos: p.pos, scale: 1.5 }); }
    else if (p.kind === 'heart') { this.play?.heal(p.heal ?? 30); this.sfx('heal'); }
    else { this.sfx(p.sfx || 'pickup'); if (p.value) this.score(p.value, 'pickup'); }
    this.fx('pickup', { pos: p.pos, kind: p.kind });
    this.event('pickup', { pickup: p }); p.onGet?.(this, p);
  }
  stepPickups(dt) {
    const a = this.player;
    for (const p of this.pickups.values()) {
      p.t += dt;
      if (p.vel) { p.vel[1] -= 18 * dt; for (let i = 0; i < 3; i++) p.pos[i] += p.vel[i] * dt; const gy = (this.world.ground(p.pos[0], p.pos[1], p.pos[2])?.y ?? -1e3) + 0.5; if (p.pos[1] < gy) { p.pos[1] = gy; if (p.vel[1] < -3) { p.vel = [p.vel[0] * 0.5, -p.vel[1] * 0.4, p.vel[2] * 0.5]; } else p.vel = null; } }
      if (!a || this.cine || p.t < (p.delay || 0) || p.locked) continue;
      const c = [a.pos[0], a.pos[1] + Math.min(1, a.height * 0.5), a.pos[2]], d = dist(c, p.pos), r = p.r + a.radius * 0.6;
      const mag = p.magnet ?? (p.kind === 'coin' ? 2.6 : 0);
      if (mag && (d < mag + a.radius || p.pulled)) { p.pulled = true; p.vel = null; p.pos = mix3(p.pos, c, Math.min(1, dt * 10 + 0.02)); if (d < 0.6) this.collect(p); }
      else if (dist2(c, p.pos) < r && Math.abs(c[1] - p.pos[1]) < Math.max(1.6, a.height)) this.collect(p);
    }
  }

  // ------------------------------------------------------------ presentation
  cutscene(on = true) { this.cine = on; this.postTarget.bars = on ? 1 : 0; if (on) { this.ui.prompt = null; if (this.player) this.player.speed = 0; } else this.skipping = false; this.event('cutscene', { on }); }
  async scene(fn, o = {}) {
    const gen = this.gen, keep = this.cam.opts || {}; this.cutscene(true);
    await fn(this);
    if (gen !== this.gen) return never();
    const skipped = this.skipping; this.cutscene(false);
    if (!o.keepCamera && this.player) this.cam.follow({ ...keep, target: keep.target && this.actor(keep.target) && !this.actor(keep.target).removed ? keep.target : undefined, blend: skipped ? 0 : o.blend ?? 0.6 });
    if (skipped) { this.post.fade = Math.max(this.post.fade, 0.6); this.fadeIn(0.3); }
  }
  skip() { if (this.cine && !this.skipping) { this.skipping = true; this.event('lineStop', {}); } }
  unskip() { if (this.skipping) { this.skipping = false; this.post.fade = Math.max(this.post.fade, 0.5); this.fadeIn(0.25); } }
  look(id, over = {}, dur = 0) { if (typeof id === 'object') { over = id; id = this.lookId; } this.lookId = id; this.lookOver = over; this.event('look', { id, over, dur }); }
  grade(o, now = false) { for (const k in o) { if (now || Array.isArray(o[k])) { this.post[k] = o[k]; delete this.postTarget[k]; } else this.postTarget[k] = o[k]; } }
  fade(to, dur = 0.5, color) { if (color) this.post.fadeColor = color; const f0 = this.post.fade; return this.tween(dur, u => { this.post.fade = lerp(f0, to, u); }); }
  fadeOut(d = 0.5, c = [0, 0, 0]) { return this.fade(1, d, c); }
  fadeIn(d = 0.6) { return this.fade(0, d); }
  // Fade out, change set, and let the caller stage actors before it fades back in.
  async cut(id, o = {}) { await this.fadeOut(o.out ?? 0.35); await this.stage(id, o); }
  flash(v = 0.8, color = [1, 1, 1]) { this.post.flashColor = color; this.post.flash = v; this.postTarget.flash = 0; }
  shake(v = 0.4) { this.cam.addTrauma(v); this.event('shake', { v }); }
  slowmo(scale, dur = 0, o = {}) { this.scaleTarget = scale; this.slowT = dur; if (o.now) this.scale = scale; this.event('slowmo', { scale, dur }); }
  freeze(sec) { this.hitStop = Math.max(this.hitStop, sec); }
  fx(name, o = {}) {
    if (o.at != null) { const w = this.where(o.at); o = { ...o, pos: [...w.pos], actor: o.actor || w.actor }; }
    if (typeof o.actor === 'string') o = { ...o, actor: this.actor(o.actor) };
    if (o.actor && !o.pos) o = { ...o, pos: [...o.actor.pos], onActor: true };
    if (o.to != null && !(Array.isArray(o.to) && o.to.length === 3)) { const w = this.where(o.to); o = { ...o, to: w.actor ? w.actor.chest : [...w.pos] }; }
    return this.event('fx', { name, o });
  }
  emit(name, o = {}) {
    const id = ++this.seq;
    if (o.at != null) { const w = this.where(o.at); o = { ...o, pos: [...w.pos], ...(w.actor ? { actor: w.actor } : w.prop ? { prop: w.prop } : {}) }; }
    if (typeof o.actor === 'string') o = { ...o, actor: this.actor(o.actor) };
    const e = { id, name, o, set: p => { Object.assign(e.o, p); this.event('emitSet', { id, o: e.o }); return e; }, stop: () => { if (this.emitters.delete(id)) this.event('emitStop', { id }); } };
    this.emitters.set(id, e); this.event('emit', { id, name, o: e.o }); return e;
  }
  // o: {at|pos, vol, rate, surface, delay}. Looping: sfx(name, {loop:true, key:'k'}) then sfx(name, {stop:'k'}).
  sfx(name, o = {}) { if (this.skipping && !o.stop) return; if (o.at != null) o = { ...o, pos: [...this.where(o.at).pos] }; this.event('sfx', { name, o }); }
  music(id, o = {}) { this.musicId = id; this.musicLevel = o.level ?? 0.6; this.event('music', { id, ...o, level: this.musicLevel }); }
  intensity(level) { this.musicLevel = level; this.event('intensity', { level }); }
  ambience(id, o = {}) { this.ambId = id; this.event('ambience', { id, ...o }); }
  view(fn) { this.viewHooks.push(fn); this.event('view', { fn }); }
  call(name, args) { this.event('call', { name, args }); }

  // ------------------------------------------------------------ dialogue
  lineDef(id) { if (typeof id === 'object') return id; const l = this.lines[id]; if (!l) { this.warn(`unknown line ${id}`); return { who: 'narrator', text: '…', id }; } return { id, ...l }; }
  lineDur(l) { return (l.id && this.env.voice?.(l.pack || this.chapter?.id, l.id)) || l.dur || lineSeconds(l.text); }
  speaker(l, o = {}) {
    const want = o.actor || l.actor; if (want) return this.actor(want);
    for (const x of this.actors.values()) if (x.data.voice === l.who) return x;
    const a = this.actors.get(l.who); if (a && !a.data.voice) return a;
    for (const x of this.actors.values()) if (x.cast === l.who && !x.data.voice) return x;
    return null;
  }
  mouth(a) { const L = a?.speaking; if (!L) return 0; const m = this.env.mouth?.(L); if (m != null) return m; const t = L.t * 13; return L.t < L.dur - 0.2 ? clamp(0.5 + 0.5 * Math.sin(t) * Math.sin(t * 0.37 + 1)) : 0; }
  say(id, o = {}) {
    const l = this.lineDef(id);
    if (this.skipping) { this.tap?.({ type: 'lineSkipped', line: { ...l, name: l.name || speakerName(l.who) } }); return this.promise(r => r(true)); }
    if (this.line) this.endLine();
    const a = l.vo || o.vo ? null : this.speaker(l, o);
    const dur = this.quick ? Math.min(0.12, this.lineDur(l)) : this.lineDur(l);
    const L = this.line = { ...l, name: l.name || speakerName(l.who), t: 0, dur, actorRef: a };
    this.ui.sub = { who: L.name, id: l.who, text: l.text, vo: !!(l.vo || o.vo), sung: l.emo === 'singing' };
    if (a) {
      a.speaking = L; a.prevFace = a.face; const f = l.face || EMOTION_FACE[l.emo]; if (f && f !== 'neutral') a.emote(f, 0.45 + 0.55 * (l.int ?? 0.6));
      if (o.to || l.to) { const t = o.to || l.to; if (this.actor(t) || this.setDef?.marks?.[t]) a.look(t); }
      const gest = o.anim ?? l.anim; if (gest) a.anim(gest);
    }
    this.event('line', { line: L, chapter: this.chapter?.id });
    const p = this.task((dt, rdt, t) => {
      L.t = t.t; if (this.skipping) return true;
      if (o.skippable !== false && this.cine && t.t > 0.25 && (this.input.consume('use') || this.input.consume('jump'))) return true;
      return t.t >= dur + (o.gap ?? 0);
    }, { real: true, kind: 'line', init: t => { L.task = t; }, end: () => { if (this.line === L) this.clearLine(); } });
    return o.wait === false ? this.promise(r => r(true)) : p;
  }
  clearLine() { const L = this.line; if (!L) return; const a = L.actorRef; if (a) { a.speaking = null; if (!L.keepFace) a.emote(a.prevFace || 'neutral'); } this.line = null; this.ui.sub = null; this.event('lineEnd', { line: L }); }
  endLine() { if (this.line?.task) this.endTask(this.line.task, true); else this.clearLine(); }
  group(prefix) { const ids = Object.keys(this.lines).filter(k => k.startsWith(prefix + '.')); if (!ids.length) this.warn(`no lines in group ${prefix}`); return ids; }
  // Speak a group ('prefix') or a list of ids, functions and pauses. Auto coverage inside cutscenes.
  async talk(ids, o = {}) {
    if (typeof ids === 'string') ids = this.group(ids);
    const camOn = o.cam ?? this.cine; let n = o.n || 0, prev = null;
    const cast = [...new Set(ids.filter(i => typeof i === 'string').map(i => { const l = this.lineDef(i); return l.vo ? null : this.speaker(l); }).filter(Boolean))];
    for (const id of ids) {
      if (typeof id === 'function') { await id(this); continue; }
      if (typeof id === 'number') { await this.wait(id); continue; }
      const l = this.lineDef(id), a = l.vo ? null : this.speaker(l);
      const other = (l.to && this.actor(l.to)) || (prev && prev !== a ? prev : cast.find(c => c !== a)) || (a !== this.player ? this.player : null);
      if (a && other && other !== a && o.look !== false) { a.look(other); other.look(a); if (o.turn) a.turn(other); }
      if (camOn && a && !this.skipping) {
        const kind = l.cam || this.cam.pick(l, a, other, { kinds: o.kinds, n }), dur = this.lineDur(l);
        if (kind !== 'keep') {
          const side = o.side && other && other !== a ? this.cam.axis(a, other, o.side) : o.side, opt = { from: other, side, dur: dur + 0.5, light: o.light, ...moveFor(l, kind, dur) };
          this.cam.cover(a, kind, opt);
          // On a long line, glance at the listener.
          if (o.react !== false && !l.cam && !o.kinds && other && other !== a && dur > T.coverReactMinSec && kind !== 'two' && !this.quick) {
            const s = this.cam.s; this.after(dur * T.coverReactAtFrac, () => { if (this.cam.s === s && this.line?.id === id && !this.skipping) this.cam.cover(other, 'mcu', { from: a, side: side && -side, dur: dur * (1 - T.coverReactAtFrac) + 0.5, move: 'push', push: 0.03, light: o.light }); });
          }
        }
      }
      n++;
      await this.say(id, { gap: o.gap ?? (this.quick ? 0 : T.lineGapSec) });
      if (a) prev = a;
    }
    if (o.look !== false && !o.keepLook) for (const c of cast) c.look(null);
  }
  // A short incidental remark from another pack (default 'barks'). Never interrupts story dialogue.
  bark(id, def, o = {}) {
    if (this.line || this.skipping || this.cine || (this.barking && this.realTime < this.barking)) return false;
    const pack = o.pack || 'barks', dur = this.env.voice?.(pack, id) || lineSeconds(def.text), a = this.actor(o.actor) || this.speaker(def);
    const L = { id, ...def, pack, bark: true, name: def.name || speakerName(def.who), t: 0, dur, actorRef: a };
    this.barking = this.realTime + dur + 0.5; this.event('bark', { line: L, chapter: pack });
    if (a) { a.speaking = L; const stop = this.every((dt, rdt) => { L.t += rdt; if (L.t >= dur || a.speaking !== L) { if (a.speaking === L) a.speaking = null; stop(); } }); }
    return true;
  }
  // Background chatter during play.
  chatter(ids, o = {}) { this.bg(g => g.talk(ids, { cam: false, look: false, ...o })); }
  choose(opts, o = {}) {
    this.unskip();
    const list = opts.map((c, i) => { c = typeof c === 'string' ? (this.lines[c] ? { line: c } : { text: c }) : c; return { ...c, text: c.text || this.lineDef(c.line).text, value: c.value ?? i }; });
    this.ui.choices = { prompt: o.prompt || '', items: list.map(c => c.text), t: 0, limit: o.limit || 0 };
    this.event('choices', {});
    return this.task((dt, rdt, t) => {
      this.ui.choices.t = t.t; let c = this.input.choice;
      if (c >= 0 && c < list.length) t.pick = c; else c = t.pick ?? -1;   // an early answer waits out the guard
      if (c < 0 && o.limit && t.t >= o.limit) c = o.timeout ?? 0;
      return c >= 0 && c < list.length && (t.t > 0.25 || this.auto) ? { value: c } : false;
    }, { real: true, kind: 'choose', bot: inp => { inp.choice = o.auto ?? 0; }, end: () => { this.ui.choices = null; } })
      .then(async i => { this.sfx('ui_ok'); const c = list[i]; if (c.line) await this.say(c.line); if (o.key) this.vars[o.key] = c.value; return c.value; });
  }

  // ------------------------------------------------------------ objectives
  objective(text, target = null, o = {}) { this.ui.objective = text || ''; this.ui.marker = target == null ? null : { target, label: o.label || '' }; this.objT = 0; this.stuckHint = o.hint || ''; if (!(this.realTime - (this.hintAt ?? -9) < 0.5)) this.ui.hint = ''; if (text) this.event('objective', { text }); }
  hint(text, dur = 5) { this.ui.hint = text || ''; this.hintT = text ? dur : 0; this.hintAt = this.realTime; }
  banner(title, sub = '', dur = 3) { this.ui.banner = { title, sub, t: 0, dur }; this.event('banner', { title, sub }); }
  toast(text, dur = 2.5) { this.ui.toast = { text, t: 0, dur }; }
  score(n, why) { this.stats.score = Math.max(0, Math.round(this.stats.score + n)); this.event('score', { n, why }); }
  screen(s) { this.ui.screen = s ? { t0: this.realTime, ...s } : null; return this.ui.screen; }
  meter(label, v, o = {}) { this.ui.meter = label == null ? null : { label, v: clamp(v), ...o }; }
  counter(label, n, of) { this.ui.counter = label == null ? null : { label, n, of }; }
  countdown(sec, onEnd, label = '') {
    if (sec == null) { this.ui.timer = null; return () => {}; }
    const tm = this.ui.timer = { left: sec, label };
    const stop = this.every(dt => { if (this.ui.timer !== tm) return stop(); tm.left -= dt; if (tm.left <= 0) { tm.left = 0; this.ui.timer = null; stop(); onEnd ? onEnd(this) : this.fail('Out of time!'); } });
    return () => { stop(); if (this.ui.timer === tm) this.ui.timer = null; };
  }
  near(target, r) { const a = this.player; if (!a) return false; const w = this.where(target); return dist2(a.pos, w.pos) <= r + (w.actor ? w.actor.radius : 0) && Math.abs(a.pos[1] - w.pos[1]) < 3; }
  reach(target, o = {}) {
    if (typeof o === 'string') o = { text: o };
    this.unskip();
    if (o.text !== undefined || !this.ui.objective) this.objective(o.text ?? this.ui.objective, target, o); else this.ui.marker = { target, label: o.label || '' };
    const r = o.r ?? T.reachRadiusM;
    return this.task(() => this.near(target, r), { kind: 'reach', bot: (inp, t) => this.botWalk(target, t), end: () => { this.ui.marker = null; if (!o.keep) this.ui.objective = ''; } });
  }
  // Walk up to something and press Use. target null = anywhere.
  use(target, label = 'Use', o = {}) {
    this.unskip();
    if (o.text) this.objective(o.text, target, o); else if (target != null && o.marker !== false) this.ui.marker = { target, label: '' };
    const r = o.r ?? T.useRadiusM, act = o.action || 'use';
    return this.task((dt, rdt, t) => {
      if (target == null || this.near(target, r)) { this.ui.prompt = { action: act, label }; t.shown = true; if (t.t > 0.15 && this.input.consume(act)) { this.sfx(o.sfx || 'ui_ok'); if (o.anim && this.player) { if (target != null) this.player.turn(target); this.player.anim(o.anim); } return true; } }
      else if (t.shown) { this.ui.prompt = null; t.shown = false; }
      return false;
    }, { kind: 'use', bot: (inp, t) => { if (target != null && !this.near(target, r * 0.8)) this.botWalk(target, t); else if (t.t > 0.2) inp.tap(act); }, end: () => { this.ui.prompt = null; this.ui.marker = null; if (o.text) this.ui.objective = ''; } });
  }
  // {key: {at, label, r}} -> chosen key
  useAny(map, o = {}) {
    this.unskip(); const keys = Object.keys(map);
    this.ui.markers = keys.map(k => ({ target: map[k].at, label: map[k].label }));
    if (o.text) this.objective(o.text, null, o);
    return this.task((dt, rdt, t) => {
      let best = null, bd = Infinity;
      for (const k of keys) { const d = dist2(this.player.pos, this.where(map[k].at).pos); if (d < bd && this.near(map[k].at, map[k].r ?? o.r ?? T.useRadiusM)) { bd = d; best = k; } }
      this.ui.prompt = best ? { action: 'use', label: map[best].label } : null;
      return best && t.t > 0.15 && this.input.consume('use') ? (this.sfx('ui_ok'), { value: best }) : false;
    }, { kind: 'use', bot: (inp, t) => { const k = o.auto && map[o.auto] ? o.auto : keys[0]; if (!this.near(map[k].at, (map[k].r ?? o.r ?? T.useRadiusM) * 0.7)) this.botWalk(map[k].at, t); else if (t.t > 0.2) inp.tap('use'); }, end: () => { this.ui.prompt = null; this.ui.markers = []; if (o.text) this.ui.objective = ''; } });
  }
  // Do all of them in any order. each(key, g) runs after every one.
  async useAll(map, o = {}) {
    const left = { ...map }, n = Object.keys(map).length; let done = 0;
    while (done < n) { if (o.count !== false) this.counter(o.count || 'Done', done, n); const k = await this.useAny(left, o); delete left[k]; done++; this.counter(o.count || 'Done', done, n); if (o.count === false) this.counter(null); await o.each?.(k, this); }
    this.counter(null);
  }
  // Optional interactions that stay available during the scene: g.usable(target, label, fn)
  usable(target, label, fn, o = {}) {
    let busy = false, shown = false;
    const stop = this.every(() => {
      if (busy || !this.free) return;
      if (this.near(target, o.r ?? T.useRadiusM)) { if (!this.ui.prompt || shown) { this.ui.prompt = { action: 'use', label }; shown = true; if (this.input.consume('use')) { busy = true; this.ui.prompt = null; shown = false; this.bg(async g => { await fn(g); if (o.once) stop(); busy = false; }); } } }
      else if (shown) { this.ui.prompt = null; shown = false; }
    });
    return stop;
  }
  // Timed prompt. kind press | mash | hold. -> 'perfect' | 'good' | 'miss'
  qte(o = {}) {
    this.unskip();
    const kind = o.kind || 'press', action = o.action || 'use';
    const win = (o.window ?? T.promptWindowSec) * [1.6, 1, 0.8][this.difficulty] * (kind === 'press' ? 1 : 2.2), need = o.count ?? 8;
    const q = this.ui.qte = { kind, action, label: o.label || '', t: 0, dur: win, p: 0 };
    this.sfx('prompt'); if (o.slow) this.slowmo(o.slow);
    return this.task((dt, rdt, t) => {
      q.t = t.t; const hit = this.input.consume(action) || (action !== 'attack' && this.input.consume('attack'));
      if (kind === 'press') { q.p = t.t / win; if (hit && t.t > 0.1) return { value: Math.abs(t.t - win * 0.5) < Math.min(T.promptPerfectSec * 1.3, win * 0.2) ? 'perfect' : 'good' }; }
      else if (kind === 'mash') { if (hit) q.p = Math.min(1, q.p + 1 / need); if (this.opts.autoMash && (this.input.down[action] || this.input.down.attack)) q.p = Math.min(1, q.p + rdt * 0.7); else q.p = Math.max(0, q.p - rdt * 0.06); if (q.p >= 0.999) return { value: t.t < win * 0.6 ? 'perfect' : 'good' }; }
      else { q.p = clamp(q.p + (this.input.down[action] || this.input.down.attack ? rdt / (o.holdSec ?? 1) : -rdt)); if (q.p >= 1) return { value: 'good' }; }
      return t.t >= win ? { value: this.difficulty === 0 && o.retry !== false ? 'good' : 'miss' } : false;
    }, { real: true, kind: 'qte', bot: (inp, t) => { if (kind === 'hold') inp.press(action); else if (kind === 'mash') { const k = Math.floor(t.t * 12); if (k !== t.k) { t.k = k; inp.tap(action); } } else if (t.t >= win * 0.5) inp.tap(action); },
      end: () => { this.ui.qte = null; this.input.release(action); if (o.slow) this.slowmo(1); } })
      .then(r => {
        if (r === 'miss') { this.sfx('prompt_miss'); o.onMiss?.(this); if (o.fail) return this.fail(o.fail); return o.retry === false ? r : this.qte(o); }
        this.sfx('prompt_hit'); this.score(r === 'perfect' ? 100 : 50, 'qte'); if (r === 'perfect') this.stats.perfect++; return r;
      });
  }
  // Custom mechanic. {kind, state, control, touch, labels, tap, pointer, real, init, update -> result, bot, end}
  activity(def) {
    this.unskip();
    const s = { t: 0, ...(def.state || {}) }, prev = this.ctrl;
    if (def.control !== undefined) this.control(def.control);
    Object.assign(this.ui, { activity: s, touch: def.touch || null, labels: def.labels || null, tap: !!def.tap, pointer: !!def.pointer }); s.kind = def.kind || 'custom';
    this.input.ax = this.input.ay = 0; def.init?.(s, this);
    return this.task((dt, rdt) => { if (!this.auto) this.input.steer(rdt); const d = def.real ? rdt : dt; s.t += d; const r = def.update(s, d, this, this.input); return r === undefined || r === false || r === null ? false : { value: r }; },
      { real: def.real, kind: 'activity', bot: (inp, t) => (def.bot ? def.bot(s, inp, this, t) : t.cancel(def.autoResult ?? true)),
        end: () => { def.end?.(s, this); Object.assign(this.ui, { activity: null, touch: null, labels: null, tap: false, pointer: false, prompt: null }); this.input.down = {}; if (def.control !== undefined) this.control(prev); } });
  }
  // Shared minigame from play/. -> {score 0..1, won, ...}
  game(kind, o = {}) { if (!this.play) throw new Error('no play module'); this.unskip(); return this.play.game(kind, o); }
  brawl(spec) { if (!this.play) throw new Error('no play module'); this.unskip(); return this.play.brawl(spec); }

  botWalk(target, t, run = true) {
    const a = this.player; if (!a) return; const p = this.where(target).pos;
    t.stuck = (t.stuck || 0) + (this.rdt || T.stepSec);
    if (!t.wp || (t.repath -= this.rdt || T.stepSec) <= 0) { t.wp = this.world.path(a.pos, p, a.radius); t.repath = 0.8; }
    while (t.wp.length > 1 && dist2(a.pos, t.wp[0]) < 0.5) t.wp.shift();
    const w = t.wp[0] || p, dx = w[0] - a.pos[0], dz = w[2] - a.pos[2], l = Math.hypot(dx, dz) || 1;
    this.setMove(dx / l, dz / l); this.input.down.sprint = run && dist2(a.pos, p) > 5;
    if (!t.lastP) t.lastP = [...a.pos]; else if (dist(t.lastP, a.pos) > 0.5) { t.stuck = 0; t.lastP = [...a.pos]; }
    if (t.stuck > 1.2 && t.stuck < 1.3) this.input.tap('jump');
    t.walked = (t.walked || 0) + (this.rdt || T.stepSec);
    if (t.stuck > 3 || (this.quick && t.walked > 1)) {
      t.walked = 0;
      if (!this.cine && (this.ctrl === 'none' || (t.stuck > 3 && !this.quick))) this.warn(`cannot walk to ${typeof target === 'string' ? target : p.map(v => v.toFixed(1)).join(',')} in ${this.setId} (${this.chapter?.beats[this.beat]?.id})`);
      const gr = a.mode === 'ground' ? this.world.ground(p[0], p[1], p[2]) : null; a.place(gr ? [p[0], gr.y, p[2]] : p); t.stuck = 0;
    }
  }
  setMove(x, z) { const y = this.cam.yaw, s = Math.sin(y), c = Math.cos(y); this.input.my = x * s + z * c; this.input.mx = -x * c + z * s; }
  moveVec() { const y = this.cam.yaw, { mx, my } = this.input, s = Math.sin(y), c = Math.cos(y); let x = s * my - c * mx, z = c * my + s * mx; const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; } return [x, 0, z]; }

  // ------------------------------------------------------------ stepping
  step(rdt = T.stepSec) {
    if (this.loading || this.state === 'idle' || this.state === 'error') return;
    if (this.auto && this.state === 'play') { this.input.mx = this.input.my = 0; this.input.down.sprint = false; for (const t of [...this.tasks]) t.bot?.(this.input, t); if (this.cine && this.opts.autoSkip) this.skip(); }
    if (this.slowT > 0 && (this.slowT -= rdt) <= 0) { this.scaleTarget = 1; this.event('slowmo', { scale: 1, dur: 0 }); }
    this.scale = damp(this.scale, this.scaleTarget, T.slowEaseK, rdt); if (Math.abs(this.scale - this.scaleTarget) < 0.002) this.scale = this.scaleTarget;
    let dt = rdt * this.scale * this.userScale;
    if (this.hitStop > 0) { this.hitStop -= rdt; dt *= 0.05; }
    if (this.skipping) dt = rdt * 4;
    this.dt = dt; this.rdt = rdt; this.time += dt; this.realTime += rdt;
    if (this.state === 'play') { this.stats.time += rdt; this.beatT += rdt; }
    for (const k in this.postTarget) { const v = damp(this.post[k] ?? 0, this.postTarget[k], k === 'flash' ? 6 : 5, rdt); this.post[k] = Math.abs(v - this.postTarget[k]) < 0.003 ? this.postTarget[k] : v; }
    this.play?.update(dt, rdt);
    for (const a of [...this.actors.values()]) if (!a.removed && !a.mount) a.update(dt);
    for (const a of this.actors.values()) if (!a.removed && a.mount) a.update(dt);
    for (const a of this.remotes.values()) a.update(rdt);
    if (this.pickups.size && this.state === 'play') this.stepPickups(dt);
    const gen = this.gen; let spoke = false;
    for (const t of [...this.tasks]) {
      if (gen !== this.gen) break; if (!this.tasks.includes(t)) continue;
      t.t += t.real && !this.skipping ? rdt : dt;
      if (spoke && t.kind === 'until') continue;
      if (this.skipping && t.kind === 'wait') t.t = 1e9;
      let r; try { r = t.fn(dt, rdt, t); } catch (e) { this.crash(e); return; }
      if (r) { if (t.kind === 'line') spoke = true; this.endTask(t, r === true ? true : r.value); }
    }
    if (this.skipping) { for (const a of this.actors.values()) { if (a.goal && a.path) { a.pos = [...a.path[a.path.length - 1]]; const G = a.goal; a.goal = a.path = null; if (G.yaw !== undefined) a.yaw = G.yaw; G.done?.(true); } if (a.act && !a.act.loop) a.act.t = a.act.dur; } if (this.cam.s) this.cam.s.t = 1e6; }
    const u = this.ui;
    for (const k of ['banner', 'toast']) if (u[k] && (u[k].t += rdt) > u[k].dur) u[k] = null;
    if (this.hintT > 0 && (this.hintT -= rdt) <= 0) u.hint = '';
    if (u.objective && this.free && this.opts.hints !== false && this.stuckHint && (this.objT += rdt) > T.hintAfterSec) { this.hint(this.stuckHint, 7); this.objT = 0; }
    this.cam.update(dt, rdt);
    this.input.endStep(rdt);
  }
  async advance(n = 1, dt = T.stepSec) { for (let i = 0; i < n; i++) { if (this.loading) await this.loading; this.step(dt); await flush(); } }
}
