// The simulation and the scripting context (`g`) given to every scene. No DOM, no three.js.
import { extendProp } from '../anim/body.js';
import { TUNE } from './tune.js';
import { World } from './world.js';
import { Actor, clipInfo } from './actor.js';
import { Camera } from './camera.js';
import { Input } from './input.js';
import { speak, legacyViseme } from './speech.js';
import { KITS, MOOD_FACE, speakerName } from './vocab.js';
import { clamp, mix, mix3, follow, flat, dist, random, hash, ease, heading, offset } from './math.js';

export const lineLength = text => Math.max(TUNE.lineMinSec, text.length / TUNE.charsPerSec + TUNE.linePadSec);
export const settle = typeof window !== 'undefined' && typeof MessageChannel !== 'undefined'
  ? (() => { const c = new MessageChannel(), q = []; c.port1.onmessage = () => q.shift()(); return () => new Promise(r => { q.push(r); c.port2.postMessage(0); }); })()
  : () => new Promise(r => setImmediate(r));
const never = () => new Promise(() => {});
const POST = { fade: 0, bars: 0, flash: 0, hurt: 0, desat: 0, blur: 0, dream: 0, glow: 0, vignette: 0, exposure: 0, white: 0, sepia: 0, slow: 0 };

export class Prop {
  constructor(g, id, d) {
    Object.assign(this, { model: null, size: [1, 1, 1], visible: true, state: 0, solid: false, breakable: false, surface: 'wood', scale: 1 }, d);
    this.g = g; this.id = id; this.pos = [...(d.pos || [0, 0, 0])]; this.rot = d.rot ? [...d.rot] : [0, d.yaw || 0, 0]; this.data = { ...(d.data || {}) }; this.broken = false; this.rev = 0;
    this.home = JSON.stringify({ pos: this.pos, rot: this.rot, visible: this.visible, state: this.state, data: this.data, scale: this.scale });
    this.sync();
  }
  get yaw() { return this.rot?.[1] ?? 0; }
  set yaw(v) { if (this.rot) this.rot[1] = v; }
  sync() {
    this.g.world.remove(this.col); this.col = null; this.rev++;
    if (this.solid && this.visible && !this.broken && !this.carrier) { const [x, y, z] = this.size.map(v => v * this.scale); this.col = this.g.world.add({ box: [this.pos[0], this.pos[1] + y / 2, this.pos[2], x, y, z], yaw: this.rot[1], surface: this.surface, id: 'prop:' + this.id, tag: this.tag }); }
  }
  set(o) { const { yaw, pos, ...rest } = o; Object.assign(this, rest); if (pos) this.pos = [...pos]; if (yaw !== undefined) this.rot[1] = yaw; this.sync(); return this; }
  show(v = true) { return this.set({ visible: v }); }
  // Ride in someone's hands. how: 'both' | 'over' | 'handR' | 'handL' | 'mouth' | 'head' | 'back'. { at: [right, up, fwd], yaw, tilt }
  // carry(null) lets go where it is.
  carry(who, how = 'both', o = {}) {
    if (typeof how === 'object') { o = how; how = o.how || 'both'; }
    const was = this.carrier; if (was) { was.on.carried = was.on.carried.filter(p => p !== this); this.carrier = null; }
    const a = who && this.g.actor(who); if (!a) { this.sync(); return this; }
    if (a.info.rig !== 'biped' && /both|over|hand/.test(how)) how = 'mouth';
    this.carrier = { on: a, how, at: o.at || [0, 0, 0], yaw: o.yaw || 0, tilt: o.tilt || 0 };
    (a.carried ||= []).push(this); this.follow(); this.sync(); return this;
  }
  follow() {
    const { on: a, how, at, yaw, tilt } = this.carrier, h = a.h * a.size, [w, , d] = this.size.map(v => v * this.scale);
    const [r, u, f] = how === 'over' ? [0, h * 1.02, 0.05 * h] : how === 'head' ? [0, h, 0] : how === 'back' ? [0, h * 0.6, -a.r] : how === 'mouth' ? [0, a.eye[1] - a.pos[1] - a.headSize * 0.5, a.info.eye[1] * a.k + a.headSize * 0.4]
      : how === 'both' ? [0, h * 0.55, a.r + Math.min(d, w) * 0.4] : [(how === 'handL' ? -1 : 1) * a.r * 0.8, h * 0.55, a.r + 0.1 * h];
    this.pos = a.at(r + at[0], u + at[1], f + at[2]); this.rot = [tilt, a.yaw + yaw, 0];
  }
  // Glide to { pos, rot, yaw, state, scale }.
  to(o, dur = 1, e = 'inOut') {
    if (o.pos && this.carrier) this.carry(null);
    const p = [...this.pos], r = [...this.rot], s = this.state, k = this.scale, r1 = o.rot || (o.yaw !== undefined ? [r[0], o.yaw, r[2]] : r);
    return this.g.tween(dur, u => { if (o.pos) this.pos = mix3(p, o.pos, u); this.rot = mix3(r, r1, u); if (o.state !== undefined) this.state = mix(s, o.state, u); if (o.scale !== undefined) this.scale = mix(k, o.scale, u); }, e).then(v => { this.sync(); return v; });
  }
  smash(o = {}) {
    if (this.broken) return; if (this.carrier) this.carry(null); this.broken = true; this.how = o; this.sync();
    const pos = [this.pos[0], this.pos[1] + this.size[1] / 2, this.pos[2]];
    this.g.emitEvent('smash', { prop: this, ...o });
    this.g.fx(this.smashFx || (this.surface === 'wood' ? 'splinters' : 'debris'), { pos, surface: this.surface, size: this.size, dir: o.dir });
    this.g.sound(this.smashSound || (this.surface === 'wood' ? 'wood_break' : 'stone_break'), { pos });
  }
  restore() { if (this.carrier) this.carry(null); Object.assign(this, JSON.parse(this.home), { broken: false, how: null }); this.sync(); }
}
extendProp(Prop, Actor);

export class Game {
  // env: { sets, models, play, clips, voice(chapter, id) -> sec, mouth(line) -> 0..1, speech(line) -> track data, load(g, def) }
  constructor(env = {}, o = {}) {
    this.env = env; this.o = o; this.seed = o.seed ?? 7; this.rand = random(this.seed);
    this.level = o.level ?? 1;            // 0 relaxed, 1 normal, 2 tough
    this.auto = !!o.auto; this.quick = !!o.quick; this.aspect = o.aspect || 16 / 9;
    this.input = new Input(); this.world = new World(); this.cam = new Camera(this);
    this.time = 0; this.clock = 0; this.events = []; this.ears = new Map(); this.record = !o.headless;
    this.actors = new Map(); this.guests = new Map(); this.props = new Map(); this.emitters = new Map(); this.player = null;
    this.jobs = []; this.gen = 0; this.seq = 0; this.warnings = [];
    this.vars = {}; this.memory = o.memory || {};
    this.stats = { score: 0, bonks: 0, falls: 0, time: 0, perfect: 0, combo: 0, found: 0, tries: 0 };
    this.post = { ...POST, tint: [0, 0, 0] }; this.postGoal = {};
    this.ui = this.blankUi(); this.state = 'idle'; this.index = 0; this.chapter = null; this.lines = {}; this.line = null;
    this.setId = null; this.set = null; this.variant = ''; this.lightId = 'neutral'; this.lightOver = {}; this.musicId = 'none'; this.energyNow = 0.5; this.ambId = 'none';
    this.speedNow = this.speedGoal = 1; this.slowLeft = 0; this.stopLeft = 0; this.userSpeed = 1;
    this.control = 'none'; this.kit = new Set(); this.cine = false; this.skipping = false; this.loading = null; this.painters = [];
    this.sys = env.play ? env.play.create(this) : null;
  }
  blankUi() { return { goal: '', mark: null, marks: [], use: null, hint: '', sub: null, choice: null, prompt: null, title: null, toast: null, timer: null, meter: null, count: null, boss: null, card: null, game: null, buttons: null, labels: null, show: true }; }

  // ---------------------------------------------------------------- plumbing
  emitEvent(type, d = {}) { const e = { type, ...d }; if (this.record) this.events.push(e); this.tap?.(e); for (const f of [...(this.ears.get(type) || [])]) f(e); return e; }
  on(type, fn) { if (!this.ears.has(type)) this.ears.set(type, new Set()); const s = this.ears.get(type); s.add(fn); return () => s.delete(fn); }
  drain() { const e = this.events; this.events = []; return e; }
  warn(m) { if (!this.warnings.includes(m)) this.warnings.push(m); }
  clip(n) { const c = clipInfo(n, this.env.clips); if (c.unknown) this.warn(`unknown clip ${n}`); return c; }
  later(fn) { const gen = this.gen; return new Promise(res => fn(v => { if (gen === this.gen) res(v); })); }
  // job(fn(dt, job) -> falsy | true | { v }, { bot(input, job), end, real, kind })
  job(fn, o = {}) { return this.later(done => { const j = { fn, done, t: 0, kind: o.kind || 'job', ...o }; j.stop = v => this.endJob(j, v); this.jobs.push(j); o.start?.(j); }); }
  endJob(j, v) { const i = this.jobs.indexOf(j); if (i < 0) return; this.jobs.splice(i, 1); j.end?.(j, v); j.done(v); }
  every(fn) { const j = { fn: dt => { fn(dt); }, done() {}, t: 0, kind: 'every' }; this.jobs.push(j); return () => this.endJob(j); }
  wait(sec) { return this.job((dt, j) => j.t >= sec || this.skipping, { kind: 'wait' }); }
  until(fn, max = Infinity) { return this.job((dt, j) => (fn() ? { v: true } : j.t >= max ? { v: false } : false), { kind: 'until' }); }
  tween(dur, fn, e = 'smooth') { const E = ease(e); if (dur <= 0 || this.skipping) { fn(1, 1); return this.later(r => r(true)); } fn(E(0), 0); return this.job((dt, j) => { const u = this.skipping ? 1 : clamp(j.t / dur); fn(E(u), u); return u >= 1; }, { kind: 'tween' }); }
  all(...p) { return Promise.all(p.flat()); }
  race(...p) { return Promise.race(p.flat()); }
  also(fn) { const gen = this.gen; Promise.resolve().then(() => gen === this.gen && fn(this)).catch(e => gen === this.gen && this.crash(e)); }
  after(sec, fn) { this.wait(sec).then(() => fn(this)); }

  // ---------------------------------------------------------------- flow
  async start(chapter, index = 0) {
    this.chapter = chapter; this.lines = chapter.lines || {}; this.lineIds = null;
    this.vars = { ...(chapter.vars || {}), ...(this.o.vars || {}) }; this.o.vars = null;
    if (this.o.stats) Object.assign(this.stats, this.o.stats);
    this.rand = random(this.seed ^ hash(chapter.id));
    this.enter(clamp(index, 0, chapter.scenes.length - 1)); await settle();
  }
  get scene() { return this.chapter?.scenes[this.index]; }
  clear() {
    this.gen++; this.jobs = []; this.ears.clear();
    for (const a of this.actors.values()) a.gone = true;
    this.actors.clear(); this.player = null; this.clearEmitters();
    for (const p of [...this.props.values()]) { if (p.temp) { this.world.remove(p.col); this.props.delete(p.id); } else p.restore(); }
    for (const c of this.world.list) c.off = !!c.src.off;
    this.sys?.reset();
    const show = this.ui.show; this.ui = this.blankUi(); this.ui.show = show;
    this.line = null; this.lastSpeaker = null; this.barking = null; this.replying = false; this.barkAt = 0; this.emitEvent('hush');
    Object.assign(this.post, POST, { fade: this.post.fade }); this.postGoal = {};
    Object.assign(this, { speedNow: 1, speedGoal: 1, slowLeft: 0, stopLeft: 0, control: 'none', cine: false, skipping: false, kit: new Set(), painters: [], hintLeft: 0 });
    this.cam.reset(); this.cam.fovKick = 0; this.input.clear(); this.emitEvent('clear');
  }
  clearEmitters() { for (const id of this.emitters.keys()) this.emitEvent('unemit', { id }); this.emitters.clear(); }
  enter(i) {
    if (i !== this.index || !this.again) this.tries = 0; this.again = false;
    this.clear(); this.index = i; this.state = 'play'; this.sceneT = 0; this.why = '';
    this.saved = JSON.parse(JSON.stringify(this.vars)); this.savedStats = { ...this.stats };
    const sc = this.scene, gen = this.gen; this.emitEvent('scene', { index: i, id: sc.id });
    (async () => {
      try {
        if (sc.set) await this.go(sc.set, { variant: sc.variant, light: sc.light, amb: sc.amb, fresh: true });
        if (gen !== this.gen) return;
        await sc.play(this);
        if (gen === this.gen && this.state === 'play') this.next();
      } catch (e) { if (gen === this.gen) this.crash(e); }
    })();
  }
  next() {
    this.emitEvent('sceneDone', { index: this.index });
    if (this.index + 1 < this.chapter.scenes.length) return this.enter(this.index + 1);
    this.gen++; this.jobs = []; this.state = 'done'; this.control = 'none'; this.ui.sub = this.ui.use = null; this.emitEvent('done', { stats: this.stats });
  }
  retry() { if (this.state === 'failed') this.tries = (this.tries || 0) + 1; this.again = true; this.vars = JSON.parse(JSON.stringify(this.saved)); if (this.savedStats) Object.assign(this.stats, this.savedStats, { falls: this.stats.falls, time: this.stats.time, found: this.stats.found }); this.post.fade = 0; this.enter(this.index); }
  skipScene() { if (this.state === 'play' || this.state === 'failed' || this.state === 'error') { this.error = null; this.post.fade = 0; this.state = 'play'; this.next(); } }
  fail(why = 'That could have gone better.') {
    if (this.state !== 'play') return never();
    this.state = 'failed'; this.why = why; this.stats.falls++; this.gen++; this.jobs = []; this.control = 'none'; this.line = this.barking = null;
    Object.assign(this.ui, { use: null, prompt: null, choice: null, sub: null, game: null });
    this.emitEvent('hush'); this.emitEvent('fail', { why }); this.sound('fail');
    return never();
  }
  crash(e) { this.state = 'error'; this.error = e; this.gen++; this.jobs = []; if (!this.o.quiet) console.error(e); }
  stop() { this.clear(); this.state = 'idle'; }

  // ---------------------------------------------------------------- sets
  // Move to a set. { variant, light, amb, keep: [actor ids], fade }
  go(id, o = {}) {
    const def = this.env.sets?.[id]; if (!def) throw new Error(`unknown set ${id}`);
    const variant = o.variant || '';
    if (id !== this.setId || variant !== this.variant) {
      for (const a of [...this.actors.values()]) if (!o.keep?.includes(a.id)) a.remove();
      if (this.player?.gone) this.player = null;
      this.clearEmitters(); this.sys?.reset();
      const v = def.variants?.[variant]; if (variant && !v) this.warn(`unknown variant ${id}/${variant}`);
      const V = v || {};
      this.set = { ...def, ...V, marks: { ...def.marks, ...V.marks }, props: { ...def.props, ...V.props }, colliders: [...(V.onlyColliders ? [] : def.colliders || []), ...(V.colliders || [])], env: { ...def.env, ...V.env } };
      this.setId = id; this.variant = variant; this.world = new World(this.set); this.props = new Map();
      for (const [k, p] of Object.entries(this.set.props)) if (p) this.props.set(k, new Prop(this, k, { ...p, pos: this.ground(p.pos || [0, 0, 0]) }));
      this.light(o.light || this.set.light || 'neutral'); this.ambience(o.amb || this.set.amb || 'none');
      this.setEmitters(); this.emitEvent('set', { id, variant });
      if (this.env.load) {
        const gen = this.gen, L = this.loading = Promise.resolve(this.env.load(this, this.set)).catch(e => { console.error(e); this.warn(`set ${id} failed to load: ${e.message}`); });
        return L.then(() => { if (this.loading === L) this.loading = null; if (gen !== this.gen) return never(); this.arrived(o); });
      }
    } else {
      if (o.fresh) { // a scene opening on the same set starts from the set's own mood, as it would cold
        const l = o.light || this.set.light || 'neutral', m = o.amb || this.set.amb || 'none';
        if (l !== this.lightId || Object.keys(this.lightOver || {}).length) this.light(l); if (m !== this.ambId) this.ambience(m);
      } else { if (o.light) this.light(o.light); if (o.amb) this.ambience(o.amb); } if (![...this.emitters.values()].some(e => e.o.fixed)) this.setEmitters(); }
    this.arrived(o); return this.later(r => r(true));
  }
  setEmitters() { for (const e of this.set.emitters || []) this.emit(e.fx, { ...e, pos: e.pos && this.ground(e.pos), fixed: true }); }
  arrived(o) { if (this.post.fade > 0 && o.fade !== false) this.fadeIn(o.fade ?? 0.5); }
  // [x, z] means "on the ground here".
  ground(p) { return p.length === 2 ? [p[0], this.world.heightAt(p[0], p[1], this.world.terrain ? this.world.terrain.height(p[0], p[1]) + 0.5 : 1e4), p[1]] : [p[0], p[1], p[2]]; }
  // Resolve [x,y,z,yaw?] | [x,z] | {at:[x,z], yaw, up} | mark | actor id | prop id | 'player' | Actor | Prop
  spot(t) {
    if (t == null) throw new Error('missing position');
    if (Array.isArray(t)) return { pos: this.ground(t), yaw: t[3] };
    if (t instanceof Actor) return { pos: t.pos, yaw: t.yaw, actor: t };
    if (t instanceof Prop) return { pos: t.pos, yaw: t.yaw, prop: t };
    if (typeof t === 'string') {
      const a = this.actor(t); if (a) return this.spot(a);
      const m = this.set?.marks?.[t]; if (m) return this.spot(m);
      const p = this.props.get(t); if (p) return this.spot(p);
      this.warn(`unknown place ${t} in ${this.setId}`); return { pos: this.ground([0, 0]), yaw: 0 };
    }
    if (t.at) { const p = this.ground(t.at); p[1] += t.up || 0; return { pos: p, yaw: t.yaw }; }
    return { pos: t.pos, yaw: t.yaw };
  }
  pos(t) { return [...this.spot(t).pos]; }
  mark(n) { const m = this.set?.marks?.[n]; if (!m) { this.warn(`unknown mark ${n} in ${this.setId}`); return [0, 0, 0, 0]; } const s = this.spot(m); return [...s.pos, s.yaw || 0]; }
  prop(id) { let p = this.props.get(id); if (!p) { this.warn(`unknown prop ${id} in ${this.setId}`); this.props.set(id, p = new Prop(this, id, { temp: true, visible: false })); } return p; }
  addProp(id, d) { const old = this.props.get(id); if (old) { if (old.carrier) old.carry(null); old.gone = true; this.world.remove(old.col); } const s = this.spot(d.at ?? d.pos ?? [0, 0]); const p = new Prop(this, id, { yaw: s.yaw || 0, ...d, pos: s.pos, temp: true }); this.props.set(id, p); return p; }
  removeProp(id) { const p = this.props.get(id?.id || id); if (p) { if (p.carrier) p.carry(null); p.gone = true; this.world.remove(p.col); this.props.delete(p.id); } }

  // ---------------------------------------------------------------- actors
  // add('donkey', at, { id, name, pose, held, fx, mode, data, seed, size })
  add(who, at, o = {}) {
    let id = o.id || who.split(':')[0];
    if (!o.id && this.actors.has(id)) { let n = 2; while (this.actors.has(id + n)) n++; id += n; }
    this.actors.get(id)?.remove();
    const a = new Actor(this, id, who, o); a.place(at ?? [0, 0], o.yaw); this.actors.set(id, a);
    this.emitEvent('add', { actor: a }); return a;
  }
  actor(id) { return id instanceof Actor ? id : id === 'player' ? this.player : this.actors.get(id) || null; }
  // The character the player controls. { kit, id, speed, walkOnly, cam, hp, ...add opts }
  hero(who, at, o = {}) {
    const id = o.id || who.split(':')[0]; let a = this.actors.get(id);
    if (a) { if (who.includes(':')) a.wear(who.split(':')[1]); if (at != null) a.place(at, o.yaw); } else a = this.add(who, at ?? [0, 0], { ...o, id });
    return this.become(a, o);
  }
  become(a, o = {}) {
    a = this.actor(a); if (this.player && this.player !== a) this.sys?.release(this.player);
    this.player = a; a.side = 'hero'; a.leader = null; this.abilities(o.kit || 'roam', o);
    this.control = o.control || 'walk'; this.cam.follow({ snap: true, ...o.cam }); return a;
  }
  abilities(kit, o = {}) { this.kitName = kit; this.kit = new Set([...(Array.isArray(kit) ? kit : KITS[kit] || []), ...(o.plus || [])]); for (const k of o.minus || []) this.kit.delete(k); if (this.player) this.sys?.possess(this.player, o); }
  can(k) { return this.kit.has(k); }
  get free() { return this.control === 'walk' && !this.cine && this.state === 'play'; }
  // The player is held in place with nothing to do but watch or press one button.
  get still() { const u = this.ui; return this.control !== 'walk' && !this.cine && this.state === 'play' && !u.game && !u.prompt && !u.choice; }
  // Nothing is waiting on the player right now.
  get idle() { return !this.jobs.some(j => j.bot); }
  // Scripted arc for an actor or prop.
  arc(who, to, dur = 1, o = {}) {
    const a = who instanceof Prop ? who : this.actor(who), p0 = [...a.pos], p1 = this.pos(to), isA = a instanceof Actor, mode = a.mode;
    if (!isA && a.carrier) a.carry(null);
    if (isA) { a.stop(); a.attach(null); a.mode = 'fixed'; if (o.turn !== false && flat(p0, p1) > 0.1) a.yaw = heading(p0, p1); }
    const h = o.height ?? Math.min(3, flat(p0, p1) * 0.25);
    return this.tween(dur, u => { a.pos = mix3(p0, p1, u); a.pos[1] += h * 4 * u * (1 - u); if (o.spin && isA) a.pitch = o.spin * u * Math.PI * 2; }, o.ease || 'linear')
      .then(r => { if (isA) { a.pitch = 0; a.mode = o.stay ? 'fixed' : mode === 'fixed' && o.walk ? 'walk' : mode; } else a.sync(); return r; });
  }

  // ---------------------------------------------------------------- presentation
  cutscene(on = true) { this.cine = on; this.postGoal.bars = on ? 1 : 0; if (on) { if (this.barking) this.hush(); this.ui.use = null; if (this.player && !this.player.goal) this.player.speed = 0; } else this.skipping = false; this.emitEvent('cutscene', { on }); }
  async film(fn, o = {}) {
    const gen = this.gen, keep = { ...this.cam.opts }; this.cam.back = null; this.cutscene(true);
    await fn(this); if (gen !== this.gen) return never();
    const skipped = this.skipping; this.cutscene(false);
    if (!o.keepCam && this.player) {
      const opts = { ...(this.cam.mode === 'follow' ? this.cam.opts : keep), blend: skipped ? 0 : o.blend ?? TUNE.camReturnSec };
      // Hold the last shot through a choice, a prompt or another cutscene that follows at once.
      if (this.cam.mode === 'follow') this.cam.follow(opts); else { this.cam.opts = { ...opts, blend: 0, snap: false }; this.cam.back = { opts, t: 0 }; }
    }
    if (skipped) { this.post.fade = Math.max(this.post.fade, 0.7); this.fadeIn(0.3); }
  }
  releaseCam(dt) {
    const B = this.cam.back; if (!B) return; B.t += dt;
    const u = this.ui;
    // A reply to a choice plays out in the same coverage.
    if (u.choice || u.prompt || this.cine || this.control !== 'walk' || (this.replying && this.idle)) { B.t = 0; B.held = true; return; }
    if (B.held && B.t < 0.05) return;
    this.cam.back = null; if (this.player) this.cam.follow(B.opts);
  }
  skip() { if (this.cine && !this.skipping) { this.skipping = true; this.emitEvent('hush'); } }
  unskip() { if (this.skipping) { this.skipping = false; this.post.fade = Math.max(this.post.fade, 0.6); this.fadeIn(0.3); } }
  light(id, over = {}, dur = 0) { if (typeof id === 'object') { dur = over || 0; over = id; id = this.lightId; } this.lightId = id; this.lightOver = over; this.emitEvent('light', { id, over, dur: typeof dur === 'number' ? dur : 0 }); }
  grade(o, now) { for (const k in o) { if (now) { this.post[k] = o[k]; delete this.postGoal[k]; } else this.postGoal[k] = o[k]; } }
  fade(to, dur = 0.5, tint) { if (tint) this.post.tint = tint; const f = this.post.fade; return this.tween(dur, u => { this.post.fade = mix(f, to, u); }); }
  fadeOut(d = 0.5, tint = [0, 0, 0]) { return this.fade(1, d, tint); }
  fadeIn(d = 0.6) { return this.fade(0, d); }
  flash(v = 0.6) { this.post.flash = v; this.postGoal.flash = 0; }
  shake(v = 0.4) { this.cam.kick(v); this.emitEvent('shake', { v }); }
  slow(k, sec = 0) { this.speedGoal = k; this.slowLeft = sec; }
  hitstop(sec) { this.stopLeft = Math.max(this.stopLeft, sec); }
  where(o) {
    if (typeof o === 'string' || Array.isArray(o) || o instanceof Actor || o instanceof Prop) o = { at: o };
    if (o.at !== undefined) { const s = this.spot(o.at); o = { ...o, pos: [...s.pos] }; if (s.actor && !o.actor) o.actor = s.actor; if (o.up) o.pos[1] += o.up; }
    if (typeof o.actor === 'string') o = { ...o, actor: this.actor(o.actor) };
    if (o.actor && !o.pos) { o = { ...o, pos: [...o.actor.pos] }; if (o.up) o.pos[1] += o.up; }
    if (o.to !== undefined && !Array.isArray(o.to)) o = { ...o, to: this.pos(o.to) };
    return o;
  }
  // fx(name, target | { at | pos | actor, dir, to, scale, color, surface, up })
  fx(name, o = {}) { if (!this.skipping) this.emitEvent('fx', { name, o: this.where(o) }); }
  // Lasting effect. An `actor` makes it follow. Returns { set(o), stop() }.
  emit(name, o = {}) {
    const id = ++this.seq, e = { id, name, o: this.where(o) };
    e.set = p => { Object.assign(e.o, this.where(p)); this.emitEvent('reemit', { id, o: e.o }); return e; };
    e.stop = () => { if (this.emitters.delete(id)) this.emitEvent('unemit', { id }); };
    this.emitters.set(id, e); this.emitEvent('emit', { id, name, o: e.o }); return e;
  }
  sound(name, o = {}) { if (!this.skipping) this.emitEvent('sound', { name, o: this.where(o) }); }
  music(id, o = {}) { this.musicId = id; if (o.energy !== undefined) this.energyNow = o.energy; this.emitEvent('music', { id, energy: this.energyNow, ...o }); }
  energy(v) { this.energyNow = v; this.emitEvent('energy', { v }); }
  ambience(id) { this.ambId = id; this.emitEvent('ambience', { id }); }
  // Browser-only decoration for this scene: fn(view, g) may return (dt, g) => {}.
  paint(fn) { this.painters.push(fn); this.emitEvent('paint', { fn }); }
  // Call hooks[name](args, view) on the current set's view.
  cue(name, args) { this.emitEvent('cue', { name, args }); }

  // ---------------------------------------------------------------- dialogue
  lineOf(id) { if (typeof id === 'object') return id; const l = this.lines[id]; if (!l) { this.warn(`unknown line ${id}`); return { id, who: 'narrator', text: '…' }; } return { id, ...l }; }
  lengthOf(l) {
    if (typeof l === 'string') l = this.lineOf(l);
    let id = l.id; if (!id && this.env.voice) { this.lineIds ||= new Map(Object.entries(this.lines).map(([k, v]) => [v, k])); id = this.lineIds.get(l); }
    return (id && this.env.voice?.(this.chapter?.id, id)) || l.dur || lineLength(l.text);
  }
  speaker(l, o = {}) { if (l.vo || o.vo) return null; return this.actor(o.actor || l.actor || l.who) || [...this.actors.values()].find(a => a.who === l.who) || null; }
  // How far the mouth is open. Also keeps L.speech and L.lips current (engine/speech.js).
  mouthOf(L) {
    const m = this.env.mouth?.(L);
    if (!this.record && !this.o.lips) return m ?? 0;
    let src = L.speechSrc;
    if (src === undefined) { try { src = this.env.speech?.(L) || null; } catch (e) { src = null; this.warn(`speech for ${L.id}: ${e.message}`); } }
    const o = speak(L, src, m);
    if (m != null) return m;
    L.viseme = legacyViseme(o.shape); return clamp(o.jaw * 1.3);
  }
  // say(id, { to, actor, vo, wait: false, anim, gap })
  say(id, o = {}) {
    const l = this.lineOf(id);
    if (this.skipping) { this.tap?.({ type: 'skipped', line: { ...l, name: l.name || speakerName(l.who) } }); return this.later(r => r(true)); }
    this.hush();
    const a = this.speaker(l, o), full = this.lengthOf(l), dur = this.quick ? Math.min(0.1, full) : full;
    const L = this.line = { ...l, ...(o.vo ? { vo: true } : {}), name: l.name || a?.name || speakerName(l.who), t: 0, dur, by: a };
    this.ui.sub = { who: l.who === 'narrator' ? '' : L.name, id: l.who, text: l.text, off: !a };
    if (a) {
      a.line = L; L.before = [a.face, a.faceW];
      const f = l.face || MOOD_FACE[l.mood]; if (f && f !== 'neutral') a.emote(f, 0.45 + 0.55 * (l.power ?? 0.6));
      const to = o.to ?? l.to; if (to && this.actor(to) !== a) a.look(to);
      const an = o.anim ?? l.anim; if (an) a.play(an);
      if (TUNE.glanceInPlay && !this.cine) this.glance(a, L);
    }
    this.emitEvent('line', { line: L, chapter: this.chapter?.id });
    const p = this.job((dt, j) => { L.t = j.t; return this.skipping || j.t >= dur + (o.gap || 0) || (!this.auto && j.t > TUNE.lineSkipAfterSec && (this.cine || (this.still && !this.ui.use && this.idle)) && (this.input.take('use') || this.input.take('jump'))); },
      { real: true, voice: true, kind: 'line', start: j => { L.job = j; }, end: () => { if (this.line !== L) return; for (const w of L.glanced || []) w.glance = null; if (a) { a.line = null; if (!l.keep) a.emote(...L.before); } this.line = null; this.ui.sub = null; this.emitEvent('lineEnd', { line: L }); } });
    return o.wait === false ? this.later(r => r(true)) : p;
  }
  // Talk over play: speaker and listener glance at each other unless told otherwise.
  glance(a, L) {
    const ok = w => w && w !== a && !w.gone && w.visible && !w.info.neck && flat(w.pos, a.pos) < 9;
    if (a.info.neck || a.data.still || this.sys?.fight) return;
    let b = [this.lastSpeaker, this.player].find(ok);
    if (!b) { let bd = 6; for (const w of this.actors.values()) if (ok(w) && (w.leader?.a === a || (w.heardAt ?? -99) > this.clock - 15)) { const d = flat(w.pos, a.pos); if (d < bd) { bd = d; b = w; } } }
    a.heardAt = this.clock; this.lastSpeaker = a;
    if (!b) return;
    a.glance = b; L.glanced = [a]; if (!b.data.still) { b.glance = a; L.glanced.push(b); }
  }
  // A short shout that never interrupts the story. `group` names lines in the barks pack.
  bark(a, group, chance = 1, force = false) {
    const B = this.env.barks; if (!B || !a || a.gone || this.line || this.cine || this.skipping || this.quick || this.state !== 'play') return null;
    if (!force && (this.barking || (this.barkAt || 0) > this.clock)) return null;
    let ids = Object.keys(B).filter(k => k.startsWith(group + '.')); if (!ids.length) return null;
    const R = this.barkRand ||= random(this.seed ^ 0x5eed); if (R() > chance) return null;
    if (ids.length > 1) ids = ids.filter(k => k !== this.lastBark);
    this.hush();
    const id = this.lastBark = R.pick(ids), l = B[id], L = this.barking = { ...l, id, name: a.name || speakerName(l.who), chapter: 'barks', bark: true, t: 0, dur: this.env.voice?.('barks', id) || lineLength(l.text), by: a };
    a.line = L; this.barkAt = this.clock + L.dur + TUNE.barkGapSec;
    this.emitEvent('line', { line: L, chapter: 'barks' });
    this.job((dt, j) => { L.t = j.t; return j.t >= L.dur || a.gone; }, { real: true, voice: true, kind: 'bark', start: j => { L.job = j; }, end: () => { if (a.line === L) a.line = null; if (this.barking === L) this.barking = null; this.emitEvent('lineEnd', { line: L }); } });
    return L;
  }
  hush() { if (this.barking) this.endJob(this.barking.job, true); if (this.line) this.endJob(this.line.job, true); }
  group(prefix) { const ids = Object.keys(this.lines).filter(k => k.startsWith(prefix + '.')); if (!ids.length) this.warn(`no lines in group ${prefix}`); return ids; }
  // A conversation. ids: 'group' or [id | seconds | fn]. Camera coverage is automatic in cutscenes.
  async talk(ids, o = {}) {
    if (typeof ids === 'string') ids = this.group(ids);
    const cover = o.cam ?? (this.cine || (this.replying && !!this.cam.back)), people = [...new Set(ids.filter(i => typeof i === 'string').map(i => this.speaker(this.lineOf(i))).filter(Boolean))];
    let prev = null, n = 0, axis = null, own = false;
    for (const id of ids) {
      if (typeof id === 'number') { await this.wait(id); continue; }
      // A shot set by a beat between lines belongs to the line after it.
      if (typeof id === 'function') { const was = this.cam.takes; await id(this); if (this.cam.takes !== was && this.cam.mode !== 'follow') own = true; continue; }
      const l = this.lineOf(id), a = this.speaker(l);
      let b = (l.to && this.actor(l.to)) || (prev !== a && prev) || people.find(p => p !== a) || (a !== this.player ? this.player : null) || (cover && a ? this.cam.director.partner(a) : null);
      if (b?.gone || b === a) b = null;
      if (a && b && o.look !== false) { a.look(b); b.look(a); if (o.turn) for (const [x, y] of [[a, b], [b, a]]) if (x.mode === 'walk') x.turn(y); }
      let stop = null;
      if (own) own = false;
      else if (cover && a && a.visible && !this.skipping) {
        if (b && !b.visible) b = null;
        const D = this.cam.director, len = this.lengthOf(l); D.open(a, b);
        const { kind: k, then, feel } = D.choose(l, a, b, len, { shots: o.shots, i: n });
        // Keep every shot of one conversation on the same side of the line between the speakers.
        if (!axis && b && D.axis && o.side === undefined) axis = D.axis;
        if (!axis && b) {
          axis = offset([0, 0, 0], heading(a.pos, b.pos), -(o.side ?? 1), 0, 0);
          if (o.side === undefined) {
            const m = mix3(a.pos, b.pos, 0.5), to = [this.cam.pos[0] - m[0], this.cam.pos[2] - m[2]];
            // Side by side, the camera belongs in front of them.
            const ya = this.cam.facing(a), yb = this.cam.facing(b), front = (Math.sin(ya) + Math.sin(yb)) * axis[0] + (Math.cos(ya) + Math.cos(yb)) * axis[2];
            if ((Math.abs(front) > 0.8 ? front : axis[0] * to[0] + axis[2] * to[1]) < 0) axis = axis.map(v => -v);
          }
        }
        if (axis) D.axis = axis;
        const light = l.light ?? o.light, push = feel > 0.45 ? 0.12 : feel < -0.25 ? 0.04 : 0.07;
        const take = (who, kind, other, dur) => { const back = this.cam.back; this.cam.frame(who, kind, { with: other, side: o.side ?? 1, axis, dur, light, push: l.shot ? undefined : push, feel }); this.cam.back = back; };
        take(a, k, b, (then ? then.at : len) + 0.4);
        if (then && !this.quick) {
          const mine = this.cam.takes;
          stop = this.every(() => { if (this.cam.takes !== mine || this.skipping) { stop(); return; } if (this.line?.id === id && this.line.t >= then.at) { stop(); if (!then.who.gone && then.who.visible) take(then.who, then.kind, then.with, len - then.at + 0.4); } });
        }
      } else if (cover && l.cam) this.cam.shot(l.cam);
      n++; await this.say(id, { gap: this.quick ? 0 : o.gap ?? TUNE.lineGapSec }); stop?.();
      if (a) prev = a;
    }
    if (o.look !== false && !o.keepLook) for (const p of people) p.look(null);
  }
  // Background chatter while the player moves.
  chatter(ids, o = {}) { this.also(g => g.talk(ids, { cam: false, look: false, gap: 0.5, ...o })); }
  // options: [string | { text, line, value, then }]. Resolves to value.
  async choose(options, o = {}) {
    this.unskip();
    const list = options.map((c, i) => { c = typeof c === 'string' ? { text: c } : c; return { ...c, text: c.text || this.lineOf(c.line).text, value: c.value ?? i }; });
    const C = this.ui.choice = { ask: o.ask || '', items: list.map(c => c.text), t: 0, limit: o.limit || 0 };
    const i = await this.job((dt, j) => { C.t = j.t; let c = this.input.pick; if (c < 0 && o.limit && j.t > o.limit) c = o.timeout ?? 0; return c >= 0 && c < list.length && (j.t > 0.25 || this.auto) ? { v: c } : false; },
      { real: true, kind: 'choose', bot: inp => { inp.pick = Math.min(list.length - 1, this.o.pick ?? o.auto ?? 0); }, end: (j, v) => { this.ui.choice = null; if (this.cam.back && (list[v]?.line || list[v]?.then)) this.replying = true; } });
    this.sound('ui_ok'); const c = list[i];
    if (o.key) this.vars[o.key] = c.value;
    if (c.line || c.then) {
      const held = !!this.cam.back, gen = this.gen; if (held) this.replying = true;
      if (c.line) await (held && typeof c.line === 'string' ? this.talk([c.line], { cam: true, shots: ['medium'] }) : this.say(c.line));
      if (c.then) await (typeof c.then === 'function' ? c.then(this) : this.talk(c.then, held ? { cam: true } : {}));
      if (gen === this.gen) this.replying = false;
    }
    return c.value;
  }

  // ---------------------------------------------------------------- goals
  goal(text, at = null, o = {}) { this.ui.goal = text || ''; this.ui.mark = at == null ? null : { at }; this.goalT = 0; this.stuckHint = o.hint || ''; if (text) this.emitEvent('goal', { text }); }
  hint(text, sec = 5) { this.ui.hint = text || ''; this.hintLeft = text ? sec : 0; }
  title(text, sub = '', dur = 3) { this.ui.title = { text, sub, t: 0, dur }; }
  toast(text, dur = 2.6) { this.ui.toast = { text, t: 0, dur }; }
  score(n, why) { this.stats.score = Math.max(0, Math.round(this.stats.score + n)); this.emitEvent('score', { n, why }); }
  meter(label, v, o = {}) { this.ui.meter = label == null ? null : { label, v: clamp(v), ...o }; }
  counter(label, n, of) { this.ui.count = label == null ? null : { label, n, of }; }
  // Overlay drawn by the shell or by card.draw(ctx, w, h, card, g).
  card(c) { this.ui.card = c ? { t0: this.clock, ...c } : null; return this.ui.card; }
  timer(sec, onEnd, label = '') {
    if (sec == null) { this.ui.timer = null; return () => {}; }
    const T = this.ui.timer = { left: sec, label };
    const stop = this.every(dt => { if (this.ui.timer !== T) return stop(); T.left -= dt; if (T.left <= 0) { this.ui.timer = null; stop(); onEnd ? onEnd(this) : this.fail('Out of time!'); } });
    return () => { stop(); if (this.ui.timer === T) this.ui.timer = null; };
  }
  near(at, r) { const p = this.player; if (!p) return false; const s = this.spot(at), extra = s.actor ? s.actor.r : 0; return flat(p.pos, s.pos) <= r + extra && Math.abs(p.pos[1] - s.pos[1]) < Math.max(3, p.h * 1.5); }
  reach(at, o = {}) {
    if (typeof o === 'string') o = { text: o };
    this.unskip(); this.goal(o.text ?? this.ui.goal, at, o);
    const r = o.r ?? TUNE.reachRadiusM * clamp(this.player?.pace || 1, 0.4, 3);
    return this.job(() => this.near(at, r), { kind: 'reach', bot: (i, j) => this.botGo(at, j), end: () => { this.ui.mark = null; if (!o.keep) this.ui.goal = ''; } });
  }
  // Wait for the player to use something. at = null works anywhere.
  use(at, label = 'Use', o = {}) {
    this.unskip(); if (o.text) this.goal(o.text, at, o); else if (at != null && o.mark !== false) this.ui.mark = { at };
    const r = o.r ?? TUNE.useRadiusM * clamp(this.player?.pace || 1, 0.4, 3), act = o.action || 'use';
    return this.job((dt, j) => {
      const ok = at == null || this.near(at, r);
      if (ok) { this.ui.use = { action: act, label }; j.on = true; if (j.t > 0.15 && this.input.take(act)) { this.sound(o.sound || 'ui_ok'); if (o.anim) this.player?.play(o.anim); if (at != null && o.turn !== false) this.player?.turn(this.pos(at)); return true; } }
      else if (j.on) { this.ui.use = null; j.on = false; }
      return false;
    }, { kind: 'use', bot: (i, j) => { if (at != null && !this.near(at, r * 0.7) && !(j.on && this.cam.stroll.arrived())) this.botGo(at, j); else if (j.t > 0.2) i.tap(act); }, end: () => { this.ui.use = null; this.ui.mark = null; if (o.text) this.ui.goal = ''; } });
  }
  // Several things to use in any order. items: { key: { at, label, r, anim, do: async g => {} } }. { text, need }
  async tasks(items, o = {}) {
    const left = { ...items }, total = o.need || Object.keys(items).length; let n = 0;
    while (n < total && Object.keys(left).length) {
      const key = await this.pick(left, { text: o.text, hint: o.hint, count: o.count === false ? null : [o.label || '', n, total] });
      const it = left[key]; delete left[key]; n++; this.score(it.score ?? 50);
      if (o.count !== false) this.counter(o.label || '', n, total);
      if (it.do) await it.do(this, key);
    }
    this.counter(null); this.ui.goal = '';
  }
  // One choice among several usable things.
  pick(items, o = {}) {
    this.unskip(); const keys = Object.keys(items), R = TUNE.useRadiusM * clamp(this.player?.pace || 1, 0.4, 3);
    if (o.text) this.goal(o.text, null, o); if (o.count) this.counter(...o.count);
    this.ui.marks = keys.map(k => ({ at: items[k].at }));
    return this.job((dt, j) => {
      let best = null, bd = Infinity;
      for (const k of keys) { const it = items[k]; if (this.near(it.at, it.r ?? R)) { const d = this.player.distTo(it.at); if (d < bd) { bd = d; best = k; } } }
      this.ui.use = best ? { action: 'use', label: items[best].label || 'Use' } : null;
      if (best && j.t > 0.15 && this.input.take('use')) { this.sound('ui_ok'); if (items[best].anim) this.player.play(items[best].anim); return { v: best }; }
      return false;
    }, { kind: 'use', bot: (i, j) => { const it = items[o.auto && items[o.auto] ? o.auto : keys[0]]; if (!this.near(it.at, (it.r ?? R) * 0.7)) this.botGo(it.at, j); else if (j.t > 0.2) i.tap('use'); }, end: () => { this.ui.use = null; this.ui.marks = []; } });
  }
  // Optional background interaction that lives until used or the scene ends. Returns cancel().
  extra(at, label, fn, o = {}) {
    let busy = false, on = false; const r = o.r ?? TUNE.useRadiusM * clamp(this.player?.pace || 1, 0.4, 3);
    const home = this.world, stop = this.every(() => {
      if (this.world !== home) return stop();
      if (busy || !this.free || !this.player) return;
      const mine = this.ui.use?.owner === stop;
      if (this.near(at, r) && (!this.ui.use || mine)) {
        this.ui.use = { action: 'use', label, owner: stop }; on = true;
        if (this.input.take('use')) { this.ui.use = null; busy = true; if (!o.repeat) stop(); this.also(async g => { await fn(g); busy = false; }); }
      } else if (on && mine) { this.ui.use = null; on = false; }
    });
    return stop;
  }
  // A hidden keepsake. Found once per playthrough.
  secret(id, at, text, o = {}) {
    const key = `${this.chapter?.id}/${id}`, found = (this.memory.found ||= []);
    if (found.includes(key)) return;
    const e = this.emit('sparkles', { at, scale: 0.6, up: 0.6 });
    const p = o.model === null ? null : this.addProp('secret_' + id, { model: o.model || 'keepsake', at, size: [0.3, 0.3, 0.3] });
    const home = this.world, stop = this.every(() => { if (this.world !== home) return stop(); if (this.free && this.player && this.near(at, o.r ?? 1.4 * clamp(this.player.pace, 0.4, 3))) { stop(); e.stop(); if (p) this.removeProp(p); if (found.length < 120) found.push(key); this.stats.found++; this.score(150, 'secret'); this.sound('secret'); this.fx('sparkle', { at, up: 0.6 }); this.toast(`Found: ${text}`, 3.5); o.then?.(this); } });
  }

  // Timed prompt. { kind: 'press'|'mash'|'hold'|'timing', action, label, window, count, hold, slow, optional, fail }
  // Resolves 'perfect' | 'good' | 'miss'. Misses repeat unless optional or fail.
  async prompt(o = {}) {
    this.unskip();
    const kind = o.kind || 'press', action = o.action || 'use', ease_ = [1.6, 1, 0.8][this.level] ?? 1;
    const tries = o.tries || 0, win = (o.window ?? TUNE.promptWindowSec * (kind === 'press' || kind === 'timing' ? 1 : 2.2)) * ease_ * (kind === 'timing' ? 1 : 1 + Math.min(tries, 4) * 0.4), need = Math.max(3, (o.count ?? TUNE.mashCount) - tries * 2);
    const z0 = o.zone || [0.62, 0.86], P = this.ui.prompt = { kind, action, label: o.label || '', t: 0, dur: win, v: 0, zone: [...z0] };
    this.sound('prompt'); if (o.slow) this.slow(o.slow);
    const r = await this.job((dt, j) => {
      P.t = j.t; const hit = this.input.take(action), inp = this.input;
      if (kind === 'press') { P.v = j.t / win; if (hit && j.t > 0.08) return { v: j.t < Math.max(0.6, win * 0.4) ? 'perfect' : 'good' }; }
      else if (kind === 'timing') { P.v = (j.t / win) % 1; if (hit && j.t > 0.1) { const [a, b] = P.zone, m = (a + b) / 2; if (P.v >= a && P.v <= b) return { v: Math.abs(P.v - m) < (b - a) * 0.22 ? 'perfect' : 'good' }; if (o.strict) return { v: 'miss' }; this.sound('prompt_miss'); P.miss = j.t; if (this.level < 2) P.zone = [Math.max(0.3, a - 0.04), Math.min(0.98, b + 0.03)]; } if (!o.limit || j.t < o.limit) return false; }
      else if (kind === 'mash') { if (hit) P.v += 1 / need; if (inp.assist && inp.held[action]) P.v += dt * 0.7; P.v = clamp(P.v - dt * 0.06); if (P.v >= 0.999) return { v: j.t < win * 0.55 ? 'perfect' : 'good' }; }
      else { P.v = clamp(P.v + (inp.held[action] ? dt / (o.hold ?? TUNE.holdSec) : -dt)); if (P.v >= 1) return { v: 'good' }; }
      o.during?.(P.v, this);
      return j.t >= win ? { v: this.level === 0 && !o.optional ? 'good' : 'miss' } : false;
    }, { real: true, kind: 'prompt',
      bot: (i, j) => { if (this.o.miss && o.optional) return; if (kind === 'hold') i.press(action); else if (kind === 'mash') { if (Math.floor(j.t * 10) !== j.k) { j.k = Math.floor(j.t * 10); i.tap(action); } } else if (kind === 'timing') { if (Math.abs(P.v - (P.zone[0] + P.zone[1]) / 2) < 0.04) i.tap(action); } else if (j.t > 0.4) i.tap(action); },
      end: () => { this.ui.prompt = null; this.input.release(action); if (o.slow) this.slow(1); } });
    if (r === 'miss') { this.sound('prompt_miss'); if (o.fail) return this.fail(o.fail); if (o.onMiss) await o.onMiss(this); return o.optional ? r : this.prompt({ ...o, tries: tries + 1 }); }
    this.sound('prompt_hit'); this.score(r === 'perfect' ? 100 : 50, 'prompt'); if (kind !== 'hold') this.stats.tries++; if (r === 'perfect') this.stats.perfect++;
    return r;
  }
  // Custom mechanic. { state, control, buttons, labels, init(s,g), update(s,dt,g,input) -> result, bot(s,input,g,dt), end(s,g), draw }
  // Default HUD shows s.text, s.bars [{label, v, lo, hi}], s.cursor {x, y, tx, ty, r}, s.lane.
  minigame(def) {
    this.unskip();
    const s = { t: 0, ...(def.state || {}) }, before = this.control; if (def.draw) s.draw = def.draw; s.kind = def.kind || 'custom';
    this.control = def.control ?? 'none'; if (this.control === 'none' && this.player) this.player.speed = 0;
    Object.assign(this.ui, { game: s, buttons: def.buttons || ['use'], labels: def.labels || null });
    this.input.cx = this.input.cy = 0; def.init?.(s, this); const had = this.stats.tries;
    return this.job((dt, j) => { s.t = j.t; if (!this.auto) this.input.steer(dt); const r = def.update(s, dt, this, this.input); return r === undefined || r === null || r === false ? false : { v: r }; },
      { kind: 'minigame', real: def.real, voice: def.voice, bot: (i, j) => (def.bot ? def.bot(s, i, this, this.rdt || TUNE.stepSec) : j.t > 0.5 && j.stop(def.result ?? true)),
        end: (j, v) => { if (v && typeof v.q === 'number' && this.stats.tries === had) this.stats.tries++; def.end?.(s, this); Object.assign(this.ui, { game: null, buttons: null, labels: null, use: null }); this.control = before; for (const b of def.buttons || ['use']) this.input.release(b); } });
  }
  // Shared mechanics from play/.
  brawl(spec) { this.unskip(); return this.sys.brawl(spec); }
  get games() { return this.sys.games; }

  // ---------------------------------------------------------------- autopilot
  botGo(at, j, run = true) {
    const a = this.player; if (!a) return; const p = this.spot(at).pos;
    if (!j.route || j.re-- <= 0) { j.route = a.mode === 'walk' ? this.world.route(a.pos, p, a.r) : [p]; j.re = 40; }
    while (j.route.length > 1 && flat(a.pos, j.route[0]) < 0.4) j.route.shift();
    const w = j.route[0], dx = w[0] - a.pos[0], dz = w[2] - a.pos[2], l = Math.hypot(dx, dz) || 1;
    this.steerTo(dx / l, dz / l); this.input.held.run = run && flat(a.pos, p) > 5;
    j.still = (j.still || 0) + (this.rdt || TUNE.stepSec);
    if (!j.from || dist(j.from, a.pos) > 0.4 * Math.min(1, a.pace)) { j.from = [...a.pos]; j.still = 0; }
    if (j.still > 3 || (this.quick && j.t > 1)) {
      if (!this.quick && !this.cine) this.warn(`cannot walk to ${typeof at === 'string' ? at : p.map(Math.round)} in ${this.setId}/${this.scene?.id}`);
      a.place(p); j.still = 0; j.route = null;
    }
  }
  steerTo(x, z) { const y = this.cam.steerYaw, s = Math.sin(y), c = Math.cos(y); this.input.y = x * s + z * c; this.input.x = -x * c + z * s; }
  moveDir() { const w = this.cam.steerYaw, s = Math.sin(w), c = Math.cos(w); let { x, y } = this.input; if (this.cam.stroll.guided) { if (y > 0 && this.cam.stroll.arrived()) y = 0; x *= 0.6; } let mx = s * y - c * x, mz = c * y + s * x; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } return [mx, 0, mz]; }

  // ---------------------------------------------------------------- step
  step(rdt = TUNE.stepSec) {
    if (this.loading || this.state === 'idle' || this.state === 'error') return;
    this.rdt = rdt;
    if (this.auto && this.state === 'play') { this.input.x = this.input.y = 0; this.input.held.run = false; for (const j of [...this.jobs]) j.bot?.(this.input, j); if (this.cine && this.o.skipAll) this.skip(); }
    if (this.slowLeft > 0 && (this.slowLeft -= rdt) <= 0) this.speedGoal = 1;
    this.speedNow = follow(this.speedNow, this.speedGoal, TUNE.timeEaseRate, rdt);
    let dt = rdt * this.speedNow * this.userSpeed;
    if (this.stopLeft > 0) { this.stopLeft -= rdt; dt *= 0.05; }
    if (this.skipping) dt = rdt * 4;
    this.dt = dt; this.time += dt; this.clock += rdt;
    if (this.state === 'play') { this.stats.time += rdt; this.sceneT += rdt; }
    this.post.slow = clamp(1 - this.speedNow);
    for (const k in this.postGoal) { const v = follow(this.post[k] || 0, this.postGoal[k], 5, rdt); this.post[k] = Math.abs(v - this.postGoal[k]) < 0.003 ? this.postGoal[k] : v; }
    try {
      this.sys?.update(dt, rdt);
      for (const a of this.actors.values()) if (!a.mount) a.update(dt);
      for (const a of this.actors.values()) if (a.mount) a.update(dt);
      for (const a of this.actors.values()) if (a.carried?.length) for (const p of a.carried) p.follow();
      for (const a of this.guests.values()) a.update(rdt);
      const gen = this.gen;
      for (const j of [...this.jobs]) {
        if (gen !== this.gen) break; if (!this.jobs.includes(j)) continue;
        const d = j.real && !this.skipping ? rdt + (j.voice ? this.lag || 0 : 0) : dt; j.t += d;
        const r = j.fn(d, j); if (r) this.endJob(j, r === true ? true : r.v);
      }
    } catch (e) { this.crash(e); return; }
    if (this.skipping) {
      for (const a of this.actors.values()) { if (a.goal && !a.goal.soft) { const G = a.goal; a.pos = [...a.path.at(-1)]; a.goal = a.path = null; if (G.yaw !== undefined) a.yaw = G.yaw; G.done?.(true); } if (a.act && !a.act.loop) a.act.t = a.act.dur; }
      if (this.cam.shotNow) this.cam.shotNow.t = 1e6;
    }
    const u = this.ui;
    for (const k of ['title', 'toast']) if (u[k] && (u[k].t += rdt) > u[k].dur) u[k] = null;
    if (this.hintLeft > 0 && (this.hintLeft -= rdt) <= 0) u.hint = '';
    if (u.goal && this.free && !this.line && (this.stuckHint || u.mark) && (this.goalT += rdt) > TUNE.hintAfterSec) { this.hint(this.stuckHint || 'Follow the marker to carry on.', 6); this.goalT = -TUNE.hintAfterSec; }
    if (this.cam.back && this.state === 'play') this.releaseCam(rdt);
    this.cam.update(dt, rdt); this.input.end(rdt);
  }
  async advance(n = 1, dt = TUNE.stepSec) { for (let i = 0; i < n; i++) { if (this.loading) await this.loading; this.step(dt); await settle(); } }
}
