// The simulation and the scripting context every scene receives. Pure JS, runs in node.
import { TUNE } from './tuning.js';
import { Collide } from './collide.js';
import { Actor, moveInfo } from './actor.js';
import { Camera } from './camera.js';
import { Input } from './input.js';
import { KITS, DEFAULT_KIT, MOODS, speakerName, EFFECTS, EMITTERS, MUSIC, AMBIENCE, SOUNDS, LIGHTING } from './ids.js';
import { clamp, damp, dist, flatDist, lerp, rng, hash, mix, smooth, EASE, offset } from './math.js';

export const lineSeconds = text => Math.max(TUNE.lineMinSec, text.length / TUNE.charsPerSec + TUNE.linePadSec);
export const flush = typeof window !== 'undefined'
  ? (() => { const c = new MessageChannel(), q = []; c.port1.onmessage = () => q.shift()(); return () => new Promise(r => { q.push(r); c.port2.postMessage(0); }); })()
  : () => new Promise(r => setImmediate(r));
const ease = (e, d = smooth) => (typeof e === 'function' ? e : EASE[e] || d);
const NEVER = () => new Promise(() => {});
const KNOWN = { fx: new Set(EFFECTS), emitter: new Set(EMITTERS), music: new Set(MUSIC), ambience: new Set(AMBIENCE), sound: new Set(SOUNDS), lighting: new Set(LIGHTING) };
const POST = () => ({ fade: 0, fadeColor: [0, 0, 0], bars: 0, slow: 0, flash: 0, flashColor: [1, 1, 1], desat: 0, blur: 0, hurt: 0, dream: 0, magic: 0, tv: 0, sepia: 0, vignette: 0, exposure: 0, whiteout: 0, dizzy: 0 });

// A movable object in the stage. Origin at its base centre.
export class Thing {
  constructor(g, id, d) {
    const { size, ...rest } = d;
    Object.assign(this, { kind: d.model || 'box', yaw: 0, visible: true, state: 0, scale: 1, breakable: false, solid: false, surface: 'wood', speed: 0 }, rest);
    Object.assign(this, { g, id, size3: size || [1, 1, 1], pos: [...(d.pos || [0, 0, 0])], data: { ...(d.data || {}) }, broken: false, rev: 0 });
    this.rot = d.rot ? [...d.rot] : [0, this.yaw, 0]; this.yaw = this.rot[1];
    this.home = { pos: [...this.pos], rot: [...this.rot], visible: this.visible, state: this.state, scale: this.scale, data: { ...this.data } };
    this.sync();
  }
  get size() { return this.size3; }
  at(r, u, f) { return offset(this.pos, this.yaw, r, u, f); }
  set(o) { Object.assign(this, o); if (o.pos) this.pos = [...o.pos]; if (o.yaw !== undefined) this.rot[1] = o.yaw; this.sync(); return this; }
  sync() {
    this.yaw = this.rot[1]; this.g.world.remove(this.col); this.col = null; this.rev++;
    if (this.solid && this.visible && !this.broken) { const [x, y, z] = this.size3; this.col = this.g.world.add({ box: [this.pos[0], this.pos[1] + y / 2, this.pos[2], x, y, z], yaw: this.yaw, surface: this.surface, id: 'prop:' + this.id, tag: this.tag }); }
  }
  show(v = true) { return this.set({ visible: v }); }
  // Animate { pos, rot, yaw, state, scale }.
  to(o, dur = 1, e = 'inOut') {
    const p0 = [...this.pos], r0 = [...this.rot], s0 = this.state, k0 = this.scale, p1 = o.pos && this.g.locate(o.pos).pos, r1 = o.rot || (o.yaw !== undefined ? [r0[0], o.yaw, r0[2]] : r0);
    return this.g.tween(dur, u => { if (p1) this.pos = mix(p0, p1, u); this.rot = mix(r0, r1, u); this.yaw = this.rot[1]; if (o.state !== undefined) this.state = lerp(s0, o.state, u); if (o.scale !== undefined) this.scale = lerp(k0, o.scale, u); }, e).then(v => { this.sync(); return v; });
  }
  // Travel through points, facing along the way.
  drive(points, dur, o = {}) {
    const pts = [[...this.pos], ...points.map(p => [...this.g.locate(p).pos])], seg = []; let total = 0;
    for (let i = 1; i < pts.length; i++) { const l = dist(pts[i - 1], pts[i]); seg.push(l); total += l; }
    this.speed = total / Math.max(dur, 0.01);
    return this.g.tween(dur, u => {
      let d = u * total, i = 0; while (i < seg.length - 1 && d > seg[i]) d -= seg[i++];
      const a = pts[i], b = pts[i + 1]; this.pos = mix(a, b, seg[i] ? clamp(d / seg[i]) : 1);
      if (flatDist(a, b) > 0.01) this.rot[1] = this.yaw = Math.atan2(b[0] - a[0], b[2] - a[2]);
    }, o.ease || 'linear').then(v => { this.speed = 0; this.sync(); return v; });
  }
  smash(o = {}) {
    if (this.broken) return; this.broken = true; this.sync();
    this.g.emitEvent('smash', { prop: this, ...o });
    this.g.fx(this.smashFx || (this.surface === 'glass' ? 'shatter' : this.surface === 'wood' ? 'splinters' : 'debris'), { pos: [this.pos[0], this.pos[1] + this.size3[1] / 2, this.pos[2]], surface: this.surface, size: this.size3, dir: o.dir });
    this.g.sound(this.smashSound || (this.surface === 'glass' ? 'glass_break' : this.surface === 'wood' ? 'wood_break' : 'debris'), { pos: this.pos });
  }
  reset() { const h = this.home; Object.assign(this, { pos: [...h.pos], rot: [...h.rot], visible: h.visible, state: h.state, scale: h.scale, data: { ...h.data }, broken: false, speed: 0 }); this.sync(); }
  remove() { this.g.world.remove(this.col); this.g.props.delete(this.id); }
}

export class Game {
  // env: { stages, models, play, moves, extra, voice(ch, id), mouth(line), loadStage(g, def, o) }
  constructor(env = {}, o = {}) {
    Object.assign(this, { env, opts: o, seed: o.seed ?? 1, rand: rng(o.seed ?? 1), difficulty: o.difficulty ?? 1, quick: !!o.quick, auto: !!o.auto,
      input: new Input(), time: 0, clock: 0, timeScale: 1, timeGoal: 1, slowLeft: 0, hitStop: 0, userSpeed: 1,
      events: [], listeners: new Map(), record: !o.headless, world: new Collide(), actors: new Map(), peers: new Map(), props: new Map(), player: null,
      tasks: [], gen: 0, emitters: new Map(), emitSeq: 0, pickups: [], vars: {}, memo: o.memo || {},
      stats: { score: 0, coins: 0, kos: 0, fails: 0, time: 0, perfect: 0, secrets: 0, combo: 0, tries: 0, flair: 0 },
      post: POST(), postGoal: {}, lighting: 'neutral', lightOver: {}, musicId: 'none', musicLevel: 0.5, ambId: 'none',
      stageId: null, stageDef: null, variant: '', control: 'none', kit: new Set(), kitName: 'walk', cine: false, skipping: false,
      state: 'idle', index: 0, chapter: null, line: null, loading: null, warnings: [], aspect: o.aspect || 16 / 9 });
    this.cam = new Camera(this); this.ui = this.blankUi();
    this.play = env.play ? env.play.create(this) : null;
  }
  blankUi() { return { goal: '', marker: null, markers: [], prompt: null, hint: '', sub: null, choices: null, timing: null, banner: null, timer: null, meter: null, overlay: null, boss: null, toast: null, game: null, buttons: null, labels: null, tap: false, caption: '', counter: null }; }

  // ------------------------------------------------------------ plumbing
  emitEvent(type, data = {}) { const e = { type, t: this.time, ...data }; if (this.record) this.events.push(e); this.tap?.(e); const l = this.listeners.get(type); if (l) for (const f of [...l]) f(e); return e; }
  on(type, fn) { if (!this.listeners.has(type)) this.listeners.set(type, new Set()); const l = this.listeners.get(type); l.add(fn); return () => l.delete(fn); }
  drain() { const e = this.events; this.events = []; return e; }
  warn(m) { if (!this.warnings.includes(m)) this.warnings.push(m); }
  known(kind, id) { if (!KNOWN[kind].has(id) && !this.env.extra?.[kind]?.includes(id)) this.warn(`unknown ${kind} ${id}`); }
  moveInfo(n) { const m = moveInfo(n, this.env.moves); if (m.missing) this.warn(`unknown move ${n}`); return m; }
  promise(fn) { const gen = this.gen; return new Promise((res, rej) => fn(v => { if (gen === this.gen) res(v); }, rej)); }
  // fn(dt, realDt, task) -> true | { value } to finish.
  task(fn, o = {}) { return this.promise(done => { const t = { fn, done, t: 0, real: !!o.real, bot: o.bot, kind: o.kind || 'task', end: o.end, cancel: v => this.finish(t, v) }; this.tasks.push(t); o.init?.(t); }); }
  finish(t, v) { const i = this.tasks.indexOf(t); if (i < 0) return; this.tasks.splice(i, 1); t.end?.(); t.done(v); }
  every(fn) { const t = { fn: (dt, rdt, t) => { fn(dt, rdt, t); }, done() {}, t: 0, kind: 'every' }; this.tasks.push(t); return () => { const i = this.tasks.indexOf(t); if (i >= 0) this.tasks.splice(i, 1); }; }
  wait(sec) { return this.task((dt, rdt, t) => t.t >= sec, { kind: 'wait' }); }
  until(fn, timeout = Infinity) { return this.task((dt, rdt, t) => (fn() ? { value: true } : t.t >= timeout ? { value: false } : false), { kind: 'until' }); }
  tween(dur, fn, e) { const f = ease(e); if (dur <= 0 || this.skipping) { fn(1, 1); return this.promise(r => r(true)); } fn(f(0), 0); return this.task((dt, rdt, t) => { const u = this.skipping ? 1 : clamp(t.t / dur); fn(f(u), u); return u >= 1; }, { kind: 'tween' }); }
  all(...p) { return Promise.all(p.flat()); }
  race(...p) { return Promise.race(p.flat()); }
  side(fn) { const gen = this.gen; Promise.resolve().then(() => gen === this.gen && fn(this)).catch(e => { if (gen === this.gen) this.crash(e); }); }
  after(sec, fn) { this.wait(sec).then(() => fn(this)); }

  // ------------------------------------------------------------ flow
  async start(chapter, index = 0) {
    this.chapter = chapter; this.lines = chapter.lines || {}; this.vars = { ...(chapter.vars || {}), ...(this.opts.vars || {}) }; this.opts.vars = null;
    this.rand = rng(this.seed ^ hash(chapter.id)); this.runScene(clamp(index, 0, chapter.scenes.length - 1)); await flush();
  }
  clearScene() {
    this.gen++; this.tasks = []; this.listeners.clear();
    for (const a of this.actors.values()) a.gone = true;
    this.actors.clear(); this.player = null; this.pickups = [];
    for (const id of this.emitters.keys()) this.emitEvent('unemit', { id });
    this.emitters.clear();
    for (const p of [...this.props.values()]) p.temp ? p.remove() : p.reset();
    for (const s of this.world.solids) if (!s.gone) s.off = !!s.def.off;
    this.play?.reset();
    this.ui = this.blankUi(); this.line = null; this.emitEvent('hush');
    const { fade, fadeColor } = this.post; this.post = { ...POST(), fade, fadeColor }; this.postGoal = {};
    Object.assign(this, { timeScale: 1, timeGoal: 1, slowLeft: 0, hitStop: 0, control: 'none', cine: false, skipping: false, kit: new Set(), kitName: 'walk' });
    this.cam.reset(); this.input.clear(); this.emitEvent('clear');
  }
  runScene(i) {
    this.clearScene(); Object.assign(this, { index: i, state: 'play', sceneT: 0, failText: '' });
    const sc = this.chapter.scenes[i], gen = this.gen; this.saved = JSON.parse(JSON.stringify(this.vars));
    this.emitEvent('scene', { index: i, id: sc.id });
    (async () => {
      try {
        if (sc.stage) await this.stage(sc.stage, { variant: sc.variant, ...(sc.setup || {}) });
        if (gen !== this.gen) return;
        await sc.run(this);
        if (gen === this.gen && this.state === 'play') this.next();
      } catch (e) { if (gen === this.gen) this.crash(e); }
    })();
  }
  get scene() { return this.chapter?.scenes[this.index]; }
  next() {
    this.emitEvent('sceneDone', { index: this.index, id: this.scene.id });
    if (this.index + 1 < this.chapter.scenes.length) return this.runScene(this.index + 1);
    this.gen++; this.tasks = []; this.state = 'done'; this.control = 'none'; this.ui.sub = this.ui.prompt = null;
    this.emitEvent('chapterDone', { id: this.chapter.id, stats: this.stats });
  }
  retry() { this.vars = JSON.parse(JSON.stringify(this.saved || {})); this.post.fade = 0; this.runScene(this.index); }
  skipScene() { if (this.state === 'play') { this.post.fade = 0; this.next(); } }
  fail(text = 'That could have gone better.') {
    if (this.state !== 'play') return NEVER();
    if (this.player && !this.player.alive && this.rescue?.(this.player)) return this.promise(r => r(false));
    Object.assign(this, { state: 'failed', failText: text, tasks: [], control: 'none', line: null }); this.gen++; this.stats.fails++;
    Object.assign(this.ui, { prompt: null, timing: null, choices: null, sub: null });
    this.emitEvent('hush'); this.emitEvent('fail', { text }); this.sound('fail');
    return NEVER();
  }
  crash(e) { this.state = 'error'; this.error = e; this.gen++; this.tasks = []; this.emitEvent('error', { error: e }); if (!this.opts.quiet) console.error(e); }
  stop() { this.clearScene(); this.state = 'idle'; }

  // ------------------------------------------------------------ stage
  stage(id, o = {}) {
    const def = this.env.stages?.[id]; if (!def) throw new Error(`unknown stage ${id}`);
    const variant = o.variant || '';
    const done = () => { if (this.post.fade > 0 && o.fadeIn !== false) this.fadeIn(o.fadeIn ?? 0.5); };
    if (this.stageId === id && this.variant === variant && !o.reload) {
      if (o.lighting) this.light(o.lighting); if (o.ambience) this.ambience(o.ambience);
      if (![...this.emitters.values()].some(e => e.o.fixed)) for (const e of this.stageDef.emitters || []) this.emit(e.fx, { ...e, fixed: true });
      done(); return this.promise(r => r(true));
    }
    for (const a of [...this.actors.values()]) if (!o.keep?.includes(a.id)) a.remove();
    for (const e of this.emitters.keys()) this.emitEvent('unemit', { id: e });
    this.emitters.clear(); this.pickups = []; this.play?.reset();
    if (variant && !def.variants?.[variant]) this.warn(`unknown variant ${id}/${variant}`);
    const v = def.variants?.[variant] || {};
    const m = { ...def, ...v, marks: { ...def.marks, ...v.marks }, props: { ...def.props, ...v.props }, solids: [...(v.ownSolids ? [] : def.solids || []), ...(v.solids || [])], env: { ...def.env, ...v.env } };
    Object.assign(this, { stageId: id, variant, stageDef: m, world: new Collide(m), props: new Map() });
    for (const [k, p] of Object.entries(m.props)) if (p) this.props.set(k, new Thing(this, k, p));
    this.light(o.lighting || m.lighting || 'neutral'); this.ambience(o.ambience || m.ambience || 'none');
    for (const e of m.emitters || []) this.emit(e.fx, { ...e, fixed: true });
    this.emitEvent('stage', { id, variant });
    if (this.player) this.play?.possess(this.player, {});
    if (!this.env.loadStage) { done(); return this.promise(r => r(true)); }
    const gen = this.gen, L = this.loading = Promise.resolve(this.env.loadStage(this, m, o)).catch(e => { console.error(e); this.warn(`stage ${id} failed: ${e.message}`); });
    return L.then(() => { if (this.loading === L) this.loading = null; if (gen !== this.gen) return NEVER(); done(); return true; });
  }
  // [x,y,z,yaw?] | [x,z] | mark | actor id | prop id | 'player' | Actor | Thing
  locate(t) {
    if (t == null) throw new Error('missing target');
    if (Array.isArray(t)) return t.length === 2 ? { pos: [t[0], this.world.height(t[0], t[1]), t[1]] } : { pos: [t[0], t[1], t[2]], yaw: t[3] };
    if (t instanceof Actor) return { pos: t.pos, yaw: t.yaw, actor: t };
    if (t instanceof Thing) return { pos: t.pos, yaw: t.yaw, thing: t };
    if (typeof t === 'string') {
      const a = this.actor(t); if (a) return this.locate(a);
      const m = this.stageDef?.marks?.[t]; if (m) return this.locate(m);
      const p = this.props.get(t); if (p) return this.locate(p);
      this.warn(`unknown target ${t} in ${this.stageId}`); return { pos: [0, 0, 0], yaw: 0 };
    }
    return { pos: t.pos, yaw: t.yaw };
  }
  mark(n) { const m = this.stageDef?.marks?.[n]; if (!m) { this.warn(`unknown mark ${n} in ${this.stageId}`); return [0, 0, 0, 0]; } const w = this.locate(m); return [...w.pos, w.yaw || 0]; }
  thing(id) { return id instanceof Thing ? id : this.props.get(id) || null; }
  prop(id) { let p = this.props.get(id); if (!p) { this.warn(`unknown prop ${id} in ${this.stageId}`); p = new Thing(this, id, { temp: true, visible: false }); this.props.set(id, p); } return p; }
  addProp(id, d) { this.props.get(id)?.remove(); const w = d.at !== undefined ? this.locate(d.at) : null; const { at, ...rest } = d; const p = new Thing(this, id, { ...(w ? { pos: w.pos, yaw: w.yaw || 0 } : {}), ...rest, temp: true }); this.props.set(id, p); this.emitEvent('prop', { prop: p }); return p; }

  // ------------------------------------------------------------ actors
  // spawn(id, char, at, o) or spawn(char, at, o)
  spawn(id, ref, at, o = {}) {
    const plain = v => v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Actor) && !(v instanceof Thing);
    if (ref === undefined || Array.isArray(ref) || ref instanceof Actor || ref instanceof Thing || plain(at)) { o = at || {}; at = ref; ref = id; id = ref.split(':')[0]; }
    this.actors.get(id)?.remove();
    const a = new Actor(this, id, ref, o); a.place(at ?? [0, 0, 0], o.yaw); this.actors.set(id, a);
    if (o.pose) a.idle(o.pose);
    this.emitEvent('spawn', { actor: a }); return a;
  }
  actor(id) { return id instanceof Actor ? id : id === 'player' ? this.player : this.actors.get(id) || null; }
  hero(ref, at, o = {}) {
    const [c, look] = ref.split(':'), id = o.id || c; let a = this.actors.get(id);
    if (!a || o.fresh) a = this.spawn(id, ref, at, { team: 'hero', ...o });
    else { if (look && look !== a.look) a.wear(look); if (at != null) a.place(at, o.yaw); }
    return this.possess(a, o);
  }
  // Take control of an existing actor.
  possess(a, o = {}) {
    a = this.actor(a); if (this.player && this.player !== a) this.play?.release(this.player);
    this.player = a; a.team = 'hero'; a.leader = null;
    this.abilities(o.kit || 'walk', o); this.setControl(o.control || 'free');
    this.cam.follow({ snap: true, ...(o.cam || {}) }); return a;
  }
  defaultKit(a = this.player) { return DEFAULT_KIT[`${a.char}:${a.look}`] || DEFAULT_KIT[a.char] || 'hero'; }
  abilities(kit, o = {}) {
    if (kit === 'auto') kit = this.defaultKit();
    if (!Array.isArray(kit) && !KITS[kit]) this.warn(`unknown kit ${kit}`);
    this.kitName = Array.isArray(kit) ? 'custom' : kit; this.kit = new Set([...(Array.isArray(kit) ? kit : KITS[kit] || []), ...(o.add || [])]);
    for (const k of o.remove || []) this.kit.delete(k);
    if (this.player) this.play?.possess(this.player, o);
  }
  can(k) { return this.kit.has(k); }
  setControl(mode) { this.control = mode; if (mode === 'none' && this.player) this.player.speed = 0; }
  get free() { return this.control === 'free' && !this.cine && this.state === 'play'; }
  // Let the player switch between party members with the swap action.
  party(list, o = {}) {
    const team = list.map(a => this.actor(a)); this.ui.party = team;
    const swap = to => { const old = this.player; if (!to || to === old) return; this.possess(to, { kit: o.kits?.[to.id] || o.kit || this.kitName, cam: { ...this.cam.opts, blend: 0.5 } }); if (o.follow !== false) { old.follow(to); for (const m of team) if (m !== to && m !== old) m.follow(to); } this.emitEvent('swap', { from: old, to }); o.onSwap?.(to, old); };
    this.every(() => { if (this.free && this.input.take('swap')) swap(team[(team.indexOf(this.player) + 1) % team.length]); });
    return swap;
  }
  // Scripted arc for an actor or prop.
  arc(who, to, dur = 1, o = {}) {
    const a = who instanceof Thing ? who : this.actor(who) || this.thing(who), p0 = [...a.pos], p1 = [...this.locate(to).pos], isA = a instanceof Actor, mode = a.mode;
    if (isA) { a.halt(); if (a.mount) a.mount = null; a.mode = 'fixed'; if (o.face !== false && flatDist(p0, p1) > 0.1) a.yaw = Math.atan2(p1[0] - p0[0], p1[2] - p0[2]); }
    return this.tween(dur, u => { a.pos = mix(p0, p1, u); a.pos[1] += (o.height || 0) * 4 * u * (1 - u); }, o.ease || 'linear').then(r => { if (isA) a.mode = o.stay ? 'fixed' : o.land ? 'ground' : mode; else a.sync(); return r; });
  }
  // Magic change of look, with the swap hidden in the effect.
  async transform(a, ref, o = {}) {
    a = this.actor(a); const dur = o.dur ?? 2;
    this.fx(o.fx || 'transform', { actor: a, dur, color: o.color }); this.sound(o.sound || 'transform', { pos: a.pos });
    if (o.move !== false && a.rig !== 'custom') a.play(o.move || 'transform', { dur });
    await this.tween(dur / 2, u => a.effect('morph', u)); a.wear(ref); this.flash(0.5);
    await this.tween(dur / 2, u => a.effect('morph', 1 - u)); a.effect('morph', 0); return a;
  }

  // ------------------------------------------------------------ presentation
  cutscene(on = true) { this.cine = on; this.postGoal.bars = on ? 1 : 0; if (on) { this.ui.prompt = null; if (this.player) this.player.speed = 0; } else this.skipping = false; this.emitEvent('cutscene', { on }); }
  // Skippable cutscene; the follow camera returns afterwards.
  async cinema(fn, o = {}) {
    const gen = this.gen, keep = { ...this.cam.opts }; this.cutscene(true);
    const r = await fn(this); if (gen !== this.gen) return NEVER();
    const skipped = this.skipping; this.cutscene(false);
    if (!o.keepCamera && this.player) this.cam.follow({ ...keep, blend: skipped ? 0 : o.blend ?? 0.6 });
    if (skipped) { this.post.fade = Math.max(this.post.fade, 0.6); this.fadeIn(0.3); }
    return r;
  }
  skip() { if (this.cine && !this.skipping) { this.skipping = true; this.emitEvent('hush'); } }
  unskip() { if (this.skipping) { this.skipping = false; this.post.fade = Math.max(this.post.fade, 0.5); this.fadeIn(0.25); } }
  light(id, over = {}, dur = 0) { if (typeof id === 'object') { dur = typeof over === 'number' ? over : dur; over = id; id = this.lighting; } this.known('lighting', id); this.lighting = id; this.lightOver = over; this.emitEvent('light', { id, over, dur }); }
  grade(o, now = false) { for (const k in o) { if (!(k in this.post)) { this.warn(`unknown grade ${k}`); continue; } if (now || Array.isArray(o[k])) { this.post[k] = o[k]; delete this.postGoal[k]; } else this.postGoal[k] = o[k]; } }
  fade(to, dur = 0.5, color) { if (color) this.post.fadeColor = color; const f = this.post.fade; return this.tween(dur, u => { this.post.fade = lerp(f, to, u); }); }
  fadeOut(d = 0.5, c = [0, 0, 0]) { return this.fade(1, d, c); }
  fadeIn(d = 0.6) { return this.fade(0, d); }
  flash(v = 1, color = [1, 1, 1]) { this.post.flash = v; this.post.flashColor = color; this.postGoal.flash = 0; }
  shake(v = 0.4) { this.cam.addShake(v); }
  slowmo(s, dur = 0, now = false) { this.timeGoal = s; this.slowLeft = dur; if (now) this.timeScale = s; this.emitEvent('slowmo', { scale: s, dur }); }
  hitstop(s) { this.hitStop = Math.max(this.hitStop, s); }
  where(o) {
    if (o.at !== undefined || typeof o.actor === 'string' || (o.to !== undefined && !Array.isArray(o.to))) {
      o = { ...o };
      if (o.at !== undefined) { const w = this.locate(o.at); o.pos = [...w.pos]; if (w.actor && !o.actor) o.actor = w.actor; }
      if (typeof o.actor === 'string') o.actor = this.actor(o.actor);
      if (o.to !== undefined && !Array.isArray(o.to)) { const w = this.locate(o.to); o.to = w.actor ? w.actor.chest : [...w.pos]; }
    }
    if (o.actor && !o.pos) o = { ...o, pos: [...o.actor.pos], onActor: true };
    return o;
  }
  fx(name, o = {}) { this.known('fx', name); if (this.skipping) return; return this.emitEvent('fx', { name, o: this.where(o) }); }
  emit(name, o = {}) {
    this.known('emitter', name); const id = ++this.emitSeq; o = { ...this.where(o) };
    const e = { id, name, o, set: p => { Object.assign(e.o, this.where(p)); this.emitEvent('emitSet', { id, o: e.o }); return e; }, stop: () => { if (this.emitters.delete(id)) this.emitEvent('unemit', { id }); } };
    this.emitters.set(id, e); this.emitEvent('emit', { id, name, o }); return e;
  }
  sound(name, o = {}) { this.known('sound', name); if (!this.skipping) this.emitEvent('sound', { name, o: this.where(o) }); }
  music(id, o = {}) { this.known('music', id); this.musicId = id; this.musicLevel = o.level ?? 0.5; this.emitEvent('music', { id, ...o }); }
  intensity(level) { this.musicLevel = level; this.emitEvent('intensity', { level }); }
  ambience(id, o = {}) { this.known('ambience', id); this.ambId = id; this.emitEvent('ambience', { id, ...o }); }
  // Browser-only code: fn(V, g) may return (dt, realDt, g) => {}.
  view(fn) { this.emitEvent('view', { fn }); }
  // Calls hooks[name](args, V) on the stage view.
  hook(name, args) { this.emitEvent('hook', { name, args }); }

  // ------------------------------------------------------------ dialogue
  lineDef(id) { if (typeof id === 'object') return id; const l = this.lines[id]; if (!l) { this.warn(`unknown line ${id}`); return { who: 'narrator', text: '…', id }; } return { id, ...l }; }
  lineDur(l) { return (l.id && this.env.voice?.(this.chapter?.id, l.id)) || l.dur || lineSeconds(l.text); }
  speaker(l, o = {}) { if (l.vo || o.vo) return null; return this.actor(o.actor || l.actor || l.who) || [...this.actors.values()].find(a => a.char === l.who && a.visible) || null; }
  mouthOf(a) { const L = a.line; const m = this.env.mouth?.(L); if (m != null) return m; const t = L.t * 12; return L.t < L.dur - 0.15 ? clamp(0.5 + 0.5 * Math.sin(t) * Math.sin(t * 0.41 + 1)) : 0; }
  say(id, o = {}) {
    const l = this.lineDef(id);
    if (this.skipping) { this.tap?.({ type: 'lineSkipped', line: l }); return this.promise(r => r(true)); }
    this.hush();
    const a = this.speaker(l, o), full = this.lineDur(l), dur = this.quick ? Math.min(0.1, full) : full;
    const L = this.line = { ...l, name: l.name || speakerName(l.who), t: 0, dur, body: a, filter: o.filter ?? l.filter };
    this.ui.sub = { who: L.name, id: l.who, text: l.text, off: !a };
    if (a) {
      a.line = L; a.faceBefore = [a.face, a.faceW]; const f = l.face || MOODS[l.mood]; if (f && f !== 'neutral') a.emote(f, 0.45 + 0.55 * (l.power ?? 0.6));
      const to = o.to || l.to; if (to) a.lookAt(to);
      const mv = o.move ?? l.move; if (mv) a.play(mv);
    }
    this.emitEvent('line', { line: L, chapter: this.chapter?.id });
    const p = this.task((dt, rdt, t) => { L.t = t.t; if (this.skipping) return true; if (this.cine && t.t > 0.3 && (this.input.take('use') || this.input.take('jump'))) return true; return t.t >= dur + (o.gap ?? 0); },
      { real: true, kind: 'line', init: t => { L.task = t; }, end: () => { if (this.line !== L) return; if (a) { a.line = null; if (!l.keepFace) a.emote(...a.faceBefore); } this.line = null; this.ui.sub = null; this.emitEvent('lineEnd', { line: L }); } });
    return o.wait === false ? this.promise(r => r(true)) : p;
  }
  hush() { if (this.line?.task) this.finish(this.line.task, true); }
  group(prefix) { const ids = Object.keys(this.lines).filter(k => k.startsWith(prefix + '.')); if (!ids.length) this.warn(`unknown line group ${prefix}`); return ids; }
  // talk('group' | [id | fn | seconds], { cam, shots, side, turn, gap })
  async talk(ids, o = {}) {
    if (typeof ids === 'string') ids = this.group(ids);
    const cam = o.cam ?? this.cine, cast = [...new Set(ids.filter(i => typeof i === 'string').map(i => this.speaker(this.lineDef(i))).filter(Boolean))];
    let n = 0, prev = null;
    for (const id of ids) {
      if (typeof id === 'function') { await id(this); continue; }
      if (typeof id === 'number') { await this.wait(id); continue; }
      const l = this.lineDef(id), a = this.speaker(l);
      const b = (l.to && this.actor(l.to)) || (prev && prev !== a && !prev.gone ? prev : cast.find(c => c !== a)) || (a !== this.player ? this.player : null);
      if (a && b && o.look !== false) { a.lookAt(b); b.lookAt(a); if (o.turn) a.turn(b); }
      if (cam && a) {
        const shots = o.shots || ['medium', 'ots', 'close', 'two', 'ots', 'close'];
        let k = l.shot || shots[n % shots.length];
        if ((k === 'ots' || k === 'two') && (!b || dist(a.pos, b.pos) > 6)) k = 'medium';
        this.cam.frame(a, k, { from: b, side: o.side ?? 1, dur: this.lineDur(l) + 0.5, push: 0.06 });
      }
      n++; await this.say(id, { gap: o.gap ?? (this.quick ? 0 : TUNE.lineGapSec) }); if (a) prev = a;
    }
    if (o.look !== false && !o.keepLook) for (const c of cast) c.lookAt(null);
  }
  // Background chatter that never blocks.
  chatter(ids, o = {}) { this.side(g => g.talk(ids, { cam: false, ...o })); }
  choose(opts, o = {}) {
    this.unskip();
    const items = opts.map((c, i) => { c = typeof c === 'string' ? { text: c } : c; return { ...c, text: c.text || this.lineDef(c.line).text, value: c.value ?? i }; });
    const C = this.ui.choices = { prompt: o.prompt || '', items: items.map(c => c.text), t: 0, limit: o.limit || 0 };
    this.emitEvent('choices');
    return this.task((dt, rdt, t) => {
      C.t = t.t; let c = this.input.choice;
      if (c < 0 && o.limit && t.t >= o.limit) c = o.timeout ?? items.length - 1;
      return c >= 0 && c < items.length && (t.t > 0.25 || this.auto) ? { value: c } : false;
    }, { real: true, kind: 'choose', bot: i => { i.choice = o.auto ?? 0; }, end: () => { this.ui.choices = null; } })
      .then(async i => { this.sound('ui_ok'); const c = items[i]; if (c.line) await this.say(c.line); if (o.key) this.vars[o.key] = c.value; return c.value; });
  }

  // ------------------------------------------------------------ goals
  goal(text, target = null, o = {}) { this.ui.goal = text || ''; this.ui.marker = target == null ? null : { target }; this.goalT = 0; this.lateHint = o.hint || ''; if (text) this.emitEvent('goal', { text }); }
  hint(text, dur = 5) { this.ui.hint = text || ''; this.hintT = text ? dur : 0; }
  banner(title, sub = '', dur = 3) { this.ui.banner = { title, sub, t: 0, dur }; this.emitEvent('banner', { title, sub }); }
  toast(text, dur = 2.5) { this.ui.toast = { text, t: 0, dur }; }
  // One chance to show off, for the star rating. q in 0..1.
  feat(q) { this.stats.tries++; this.stats.flair += Math.round(clamp(q) * 10); }
  score(n, why) { this.stats.score = Math.max(0, Math.round(this.stats.score + n)); this.emitEvent('score', { n, why }); }
  overlay(s) { this.ui.overlay = s ? { t0: this.clock, ...s } : null; return this.ui.overlay; }
  meter(label, v, o = {}) { this.ui.meter = label == null ? null : { label, v: clamp(v), ...o }; }
  counter(label, n, of) { this.ui.counter = label == null ? null : { label, n, of }; }
  countdown(sec, onEnd, label = '') {
    if (sec == null) { this.ui.timer = null; return () => {}; }
    const tm = this.ui.timer = { left: sec, total: sec, label };
    const stop = this.every(dt => { if (this.ui.timer !== tm) return stop(); tm.left -= dt; if (tm.left <= 0) { this.ui.timer = null; stop(); onEnd ? onEnd(this) : this.fail('Out of time!'); } });
    return () => { stop(); if (this.ui.timer === tm) this.ui.timer = null; };
  }
  body() { const p = this.player; return p?.mount?.on instanceof Actor ? p.mount.on : p; }
  near(target, r, dy = 3) { const a = this.body(); if (!a) return false; const w = this.locate(target), extra = (w.actor?.radius || 0) + Math.max(0, a.radius - 0.4); return flatDist(a.pos, w.pos) <= r + extra && Math.abs(a.pos[1] - w.pos[1]) < dy * Math.max(1, a.k); }
  reach(target, o = {}) {
    if (typeof o === 'string') o = { text: o };
    this.unskip();
    if (o.text !== undefined) this.goal(o.text, target, o); else this.ui.marker = { target };
    const r = o.r ?? TUNE.reachRadiusM;
    return this.task(() => this.near(target, r, o.dy ?? 2.5), { kind: 'reach', bot: (i, t) => this.botWalk(target, t), end: () => { this.ui.marker = null; if (!o.keep) this.ui.goal = ''; } });
  }
  use(target, label = 'Use', o = {}) {
    this.unskip();
    if (o.text) this.goal(o.text, target, o); else if (target != null && o.marker !== false) this.ui.marker = { target };
    const r = o.r ?? TUNE.useRadiusM, act = o.action || 'use';
    return this.task((dt, rdt, t) => {
      if (target == null || this.near(target, r)) { this.ui.prompt = { action: act, label }; t.shown = true; if (t.t > 0.15 && this.input.take(act)) { this.sound(o.sound || 'ui_ok'); return true; } }
      else if (t.shown) { this.ui.prompt = null; t.shown = false; }
      return false;
    }, { kind: 'use', bot: (i, t) => { if (target != null && !this.near(target, r * 0.7)) this.botWalk(target, t); else if (t.t > 0.2) i.tap(act); }, end: () => { this.ui.prompt = this.ui.marker = null; if (o.text) this.ui.goal = ''; } });
  }
  // { key: { at, label, r } } -> key
  useAny(map, o = {}) {
    this.unskip(); const keys = Object.keys(map);
    if (o.markers !== false) this.ui.markers = keys.map(k => ({ target: map[k].at }));
    if (o.text) this.goal(o.text, null, o);
    return this.task((dt, rdt, t) => {
      let best = null, bd = Infinity;
      for (const k of keys) { const m = map[k]; if (!this.near(m.at, m.r ?? o.r ?? TUNE.useRadiusM)) continue; const d = flatDist(this.body().pos, this.locate(m.at).pos); if (d < bd) { bd = d; best = k; } }
      this.ui.prompt = best ? { action: 'use', label: map[best].label } : null;
      return best && t.t > 0.15 && this.input.take('use') ? { value: best } : false;
    }, { kind: 'use', bot: (i, t) => { const m = map[o.auto ?? keys[0]]; if (!this.near(m.at, (m.r ?? o.r ?? TUNE.useRadiusM) * 0.6)) this.botWalk(m.at, t); else if (t.t > 0.2) i.tap('use'); }, end: () => { this.ui.prompt = null; this.ui.markers = []; if (o.text) this.ui.goal = ''; } });
  }
  // Do several things in any order. items: { key: { at, label, run: async g => {} } }. need defaults to all.
  async gather(items, o = {}) {
    const left = { ...items }, total = o.need || Object.keys(items).length; let n = 0;
    while (n < total && Object.keys(left).length) {
      if (o.counter !== false) this.counter(o.counter || o.text || '', n, total);
      const k = await this.useAny(left, { text: o.text, r: o.r, hint: o.hint }); const it = left[k]; delete left[k]; n++;
      this.counter(o.counter !== false ? o.counter || o.text || '' : null, n, total);
      await it.run?.(this, k);
    }
    this.counter(null); return n;
  }
  // Optional things to inspect while something else runs. Returns a stop function.
  extras(items) {
    const left = { ...items }; let busy = false, shown = false;
    return this.every(() => {
      if (busy || !this.free) return;
      if (this.ui.prompt && !this.ui.prompt.extra) { shown = false; return; }
      const k = Object.keys(left).find(k => this.near(left[k].at, left[k].r ?? TUNE.useRadiusM));
      if (k) { this.ui.prompt = { action: 'use', label: left[k].label, extra: true }; shown = true; if (this.input.take('use')) { const it = left[k]; if (!it.repeat) delete left[k]; busy = true; shown = false; this.ui.prompt = null; this.side(async g => { if (typeof it.run === 'string') await g.talk(it.run, { cam: false }); else await it.run(g); if (it.secret) g.secret(it.secret); busy = false; }); } }
      else if (shown) { this.ui.prompt = null; shown = false; }
    });
  }
  secret(name) { this.stats.secrets++; this.score(250, 'secret'); this.sound('secret'); this.toast(`Secret found: ${name}`, 3); this.emitEvent('secret', { name }); }
  // Collectible coins (or kind: 'gumdrop' | 'onion' | 'star' ...). points: [target...]
  coins(points, o = {}) { for (const p of points) { const w = this.locate(p).pos; this.pickups.push({ pos: [w[0], w[1] + (o.lift ?? 0.8 * (this.player?.k || 1)), w[2]], kind: o.kind || 'coin', value: o.value || 1, got: false, onGet: o.onGet }); } return this; }
  coinLine(a, b, n = 5, o) { const A = this.locate(a).pos, B = this.locate(b).pos; return this.coins(Array.from({ length: n }, (_, i) => mix(A, B, n > 1 ? i / (n - 1) : 0)), o); }

  // Timed prompt. { kind: 'press'|'mash'|'hold', action, label, window, slow, retry, fail, onMiss } -> 'perfect'|'good'|'miss'
  timing(o = {}) {
    this.unskip();
    const kind = o.kind || 'press', action = o.action || 'act', win = (o.window ?? TUNE.promptWindowSec) * [1.6, 1, 0.8][this.difficulty] * (kind === 'press' ? 1 : 2.2), need = o.count ?? TUNE.promptMashCount;
    const q = this.ui.timing = { kind, action, label: o.label || '', t: 0, dur: win, p: 0, sweet: 0.6 };
    this.sound('prompt_ready'); if (o.slow) this.slowmo(o.slow);
    return this.task((dt, rdt, t) => {
      q.t = t.t; const hit = this.input.take(action) || (action === 'act' && this.input.take('use'));
      if (kind === 'press') { q.p = t.t / win; if (hit && t.t > 0.1) return { value: Math.abs(t.t - win * 0.6) < Math.min(TUNE.promptPerfectSec, win * 0.18) ? 'perfect' : 'good' }; }
      else if (kind === 'mash') { if (hit) q.p += 1 / need; if ((this.opts.autoMash || this.input.assist) && this.input.down[action]) q.p += rdt * 0.8; q.p = clamp(q.p - rdt * 0.06); if (q.p >= 0.97) return { value: t.t < win * 0.6 ? 'perfect' : 'good' }; }
      else { q.p = clamp(q.p + (this.input.down[action] ? rdt / (o.hold ?? TUNE.promptHoldSec) : -rdt)); if (q.p >= 1) return { value: 'good' }; }
      return t.t >= win ? { value: this.difficulty === 0 && o.retry !== false ? 'good' : 'miss' } : false;
    }, { real: true, kind: 'timing', init: t => { this.tasks.splice(this.tasks.indexOf(t), 1); this.tasks.unshift(t); }, bot: (i, t) => { if (kind === 'hold') i.press(action); else if (kind === 'mash') { const k = Math.floor(t.t * 12); if (k !== t.k) { t.k = k; i.tap(action); } } else if (t.t >= win * 0.6) i.tap(action); },
      end: () => { this.ui.timing = null; this.input.release(action); if (o.slow) this.slowmo(1); } })
      .then(r => {
        if (r === 'miss') { this.feat(0); this.sound('prompt_miss'); o.onMiss?.(this); if (o.fail) return this.fail(o.fail); return o.retry === false ? r : this.timing(o); }
        this.feat(r === 'perfect' || kind !== 'press' ? 1 : 0.5); this.sound('prompt_hit'); this.score(r === 'perfect' ? 150 : 75, 'timing'); if (r === 'perfect') this.stats.perfect++; return r;
      });
  }
  // Custom mechanic. { kind, state, control='none', buttons, labels, tap, init(s,g), update(s,dt,g,input)->result, bot(s,input,g,dt), end(s,g), draw }
  minigame(def) {
    this.unskip();
    const s = { t: 0, ...(def.state || {}) }, prev = this.control, ctl = def.control ?? 'none';
    this.setControl(ctl); Object.assign(s, { kind: def.kind || 'custom' }); if (def.draw) s.draw = def.draw; if (def.stick === false) s.noStick = true;
    Object.assign(this.ui, { game: s, buttons: def.buttons || [], labels: def.labels || null, tap: !!def.tap });
    this.input.aimX = this.input.aimY = 0; def.init?.(s, this);
    return this.task((dt, rdt) => { const d = def.real ? rdt : dt; if (!this.auto && ctl === 'none') this.input.steer(rdt); s.t += d; const r = def.update(s, d, this, this.input); if (r === undefined || r === false || r === null) return false;
      if (typeof r?.score === 'number' && r.score <= 1) { this.feat(r.won === false ? 0 : r.score); this.counted = r; } return { value: r }; },
      { real: def.real, kind: 'minigame', bot: (i, t) => (def.bot ? def.bot(s, i, this, TUNE.stepSec) : t.cancel(def.result ?? true)),
        end: () => { def.end?.(s, this); Object.assign(this.ui, { game: null, buttons: null, labels: null, tap: false, prompt: null }); this.setControl(prev); } });
  }
  // Shared mechanics from play/.
  brawl(spec) {
    this.unskip(); const gen = this.gen;
    return Promise.resolve(this.play.brawl(spec)).then(r => { const p = this.player; if (gen === this.gen && p) this.feat(0.3 + p.hp / p.maxHp); return r; });
  }
  // g.challenge('rhythm' | 'ride' | 'sneak' | 'chase' | 'tug' | 'aim' | 'balance' | 'keepaway' | ..., spec)
  challenge(kind, spec = {}) { this.unskip(); const f = this.play?.challenges?.[kind]; if (!f) throw new Error(`unknown challenge ${kind}`); const gen = this.gen; return Promise.resolve(f(spec)).then(r => { if (gen === this.gen && r && r !== this.counted && typeof r.score === 'number') this.feat(r.won === false ? 0 : r.score); return r; }); }

  botWalk(target, t) {
    const a = this.body(); if (!a) return; const p = this.locate(target).pos, dt = this.rdt || TUNE.stepSec;
    t.stuck = (t.stuck || 0) + dt;
    if (!t.wp || (t.repath -= dt) <= 0) { t.wp = this.world.path(a.pos, p, a.radius); t.repath = 0.8; }
    while (t.wp.length > 1 && flatDist(a.pos, t.wp[0]) < 0.5 * Math.max(1, a.k)) t.wp.shift();
    const w = t.wp[0] || p, dx = w[0] - a.pos[0], dz = w[2] - a.pos[2], l = Math.hypot(dx, dz) || 1;
    this.steerTo(dx / l, dz / l); this.input.down.sprint = flatDist(a.pos, p) > 5;
    if (!t.last || dist(t.last, a.pos) > 0.4 * Math.min(1, a.k)) { t.stuck = 0; t.last = [...a.pos]; }
    if (t.stuck > 3 || (this.quick && t.t > 1.2)) {
      if (!this.cine && ((this.control === 'none' && !a.trip) || (t.stuck > 3 && !this.quick))) this.warn(`cannot walk to ${typeof target === 'string' ? target : p.map(v => v.toFixed(1))} in ${this.stageId} (${this.scene?.id})`);
      a.place(p); t.stuck = 0;
    }
  }
  steerTo(x, z) { const y = this.cam.yaw; this.input.y = x * Math.sin(y) + z * Math.cos(y); this.input.x = -x * Math.cos(y) + z * Math.sin(y); }
  moveDir() { const y = this.cam.yaw, { x, y: f } = this.input; let mx = Math.sin(y) * f - Math.cos(y) * x, mz = Math.cos(y) * f + Math.sin(y) * x; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } return [mx, 0, mz]; }

  // ------------------------------------------------------------ step
  step(rdt = TUNE.stepSec) {
    if (this.loading || this.state === 'idle' || this.state === 'error') return;
    this.rdt = rdt;
    if (this.auto && this.state === 'play') { this.input.x = this.input.y = 0; this.input.down.sprint = false; for (const t of [...this.tasks]) t.bot?.(this.input, t); if (this.cine && this.opts.autoSkip) this.skip(); }
    if (this.slowLeft > 0 && (this.slowLeft -= rdt) <= 0) this.slowmo(1);
    this.timeScale = damp(this.timeScale, this.timeGoal, TUNE.timeEaseRate, rdt); if (Math.abs(this.timeScale - this.timeGoal) < 0.002) this.timeScale = this.timeGoal;
    let dt = rdt * this.timeScale * this.userSpeed;
    if (this.hitStop > 0) { this.hitStop -= rdt; dt *= 0.05; }
    if (this.skipping) dt = rdt * 4;
    this.dt = dt; this.time += dt; this.clock += rdt;
    if (this.state === 'play') { this.stats.time += rdt; this.sceneT += rdt; }
    this.post.slow = damp(this.post.slow, clamp(1 - this.timeScale), 8, rdt);
    for (const k in this.postGoal) { const v = damp(this.post[k], this.postGoal[k], k === 'flash' ? 6 : 4, rdt); if (Math.abs(v - this.postGoal[k]) < 0.003) { this.post[k] = this.postGoal[k]; delete this.postGoal[k]; } else this.post[k] = v; }
    // A prompt on screen owns its button; moving and fighting must not swallow the press.
    const kept = this.free ? this.claim() : null;
    this.play?.update(dt, rdt);
    for (const a of [...this.actors.values()]) if (!a.gone && !a.mount) a.update(dt);
    for (const a of this.actors.values()) if (a.mount) a.update(dt);
    if (kept) for (const k of kept) this.input.pressed[k] = true;
    for (const a of this.peers.values()) a.update(rdt);
    this.collect(dt);
    const gen = this.gen; let spoke = false;
    for (const t of [...this.tasks]) {
      if (gen !== this.gen) break; if (!this.tasks.includes(t)) continue;
      t.t += t.real && !this.skipping ? rdt : dt;
      if (spoke && t.kind === 'until') continue;
      if (this.skipping && t.kind === 'wait') t.t = 1e9;
      let r; try { r = t.fn(dt, rdt, t); } catch (e) { this.crash(e); return; }
      if (r) { if (t.kind === 'line') spoke = true; this.finish(t, r === true ? true : r.value); }
    }
    if (this.skipping) {
      for (const a of this.actors.values()) { if (a.trip && a.route && !a.trip.soft) { const T = a.trip; a.pos = [...a.route.at(-1)]; a.trip = a.route = null; if (T.yaw !== undefined) a.yaw = T.yaw; T.done?.(true); } if (a.move && !a.move.loop) a.move.t = a.move.dur; }
      if (this.cam.shotState) this.cam.shotState.t = 1e6;
    }
    const u = this.ui;
    for (const k of ['banner', 'toast']) if (u[k] && (u[k].t += rdt) > u[k].dur) u[k] = null;
    if (this.hintT > 0 && (this.hintT -= rdt) <= 0) u.hint = '';
    if (u.goal && this.free && this.lateHint && this.opts.hints !== false && (this.goalT += rdt) > TUNE.hintDelaySec) { this.hint(this.lateHint, 7); this.goalT = 0; }
    this.cam.update(dt, rdt); this.input.end(rdt);
  }
  claim() {
    const u = this.ui, P = this.input.pressed; let kept = null;
    const keep = k => { if (k && P[k]) { P[k] = false; (kept ||= []).push(k); } };
    if (u.timing) { keep(u.timing.action); if (u.timing.action === 'act') keep('use'); }
    if (u.prompt) keep(u.prompt.action);
    // Free-roaming minigames keep jumping and dodging, but their action button is theirs.
    if (u.game && u.buttons) for (const k of u.buttons) if (k === 'act' || k === 'special') keep(k);
    return kept;
  }
  collect(dt) {
    const a = this.body(); if (!a || !this.pickups.length) return;
    const c = [a.pos[0], a.pos[1] + a.height * 0.45, a.pos[2]], k = Math.max(0.5, a.k) * (a.radius > 0.6 ? 1.5 : 1);
    this.streakT = (this.streakT || 0) - dt; if (this.streakT <= 0) this.streak = 0;
    for (const p of this.pickups) {
      const d = dist(p.pos, c);
      if (p.pulled || d < TUNE.coinMagnetM * k) { p.pulled = true; p.pos = mix(p.pos, c, Math.min(1, (dt * 14 * k) / Math.max(d, 0.01))); }
      if (d < TUNE.coinPickM * k + a.radius * 0.5) {
        p.got = true; this.stats.coins += p.value; this.streak = Math.min(12, (this.streak || 0) + 1); this.streakT = 1.2;
        this.score(TUNE.coinValue * p.value, 'coin'); this.sound(p.kind === 'coin' ? 'coin' : 'pickup', { rate: 1 + this.streak * 0.06, vol: 0.6 }); this.fx('pickup', { pos: p.pos });
        this.emitEvent('pickup', { pickup: p }); p.onGet?.(this, p);
      }
    }
    if (this.pickups.some(p => p.got)) this.pickups = this.pickups.filter(p => !p.got);
  }
  async advance(n = 1, dt = TUNE.stepSec) { for (let i = 0; i < n; i++) { while (this.loading) { await this.loading; await flush(); } this.step(dt); await flush(); } }
}
