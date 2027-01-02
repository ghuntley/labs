// The simulation of one chapter: a run of scenes, each a small async script.
// Nothing here touches the DOM or the renderer, so whole chapters run in node.
import { T, ON, DIFF } from './tuning.js';
import { VOICES, CAST } from './vocab.js';
import { World } from './world.js';
import { Actor, Prop, EASE } from './actor.js';
import { Camera } from './camera.js';
import { Input } from './input.js';
import { clamp, rng, hashStr, damp, wrap } from './util.js';
import { STAGING } from './staging.js';
import { DIRECTION, called } from './direction.js';
import { cabin } from './blocking.js';
import { feedCover, feedStep, feedSingle, feedGroup } from './feed.js';

const NEVER = new Promise(() => {});
export const GRADE0 = { fade: 0, flash: 0, blur: 0, hurt: 0, vhs: 0, ir: 0, desat: 0, white: 0, bars: 0, warp: 0, sepia: 0 };

// Standing poses in which a speaker may still turn to face whoever they address.
const TURNS = new Set(['swagger', 'think', 'fret', 'seethe', 'crossed', 'hips', 'attention', 'shiver', 'laughLoop', 'cry', 'mourn', 'hold', 'read', 'phone', 'carry']);
const FRAMED = new Set(['mcu', 'medium', 'cowboy', 'full', 'wide']);
const HOT = new Set(['outrage', 'panic', 'surprise', 'anger', 'manic', 'pain']), SOFT = new Set(['tender', 'sad', 'menace', 'sly', 'plead', 'awe', 'flirt', 'sneaky', 'fear']);
// Postures and business that need the body in frame.
const BUSY = new Set(['carry', 'carryHeavy', 'carryPerson', 'carried', 'push', 'pull', 'dance', 'jig', 'cheer', 'clap', 'guard', 'aim', 'work', 'comb', 'play', 'drums', 'organ', 'strain', 'castHold', 'handsUp', 'flail', 'climb']);
const BROAD = new Set(['bow', 'flex', 'curtsy', 'tantrum', 'twirl', 'spin', 'cheerOnce', 'wave', 'stomp', 'kick', 'saluteOnce', 'present', 'give', 'highfive', 'handshake', 'slap', 'punch', 'shove']);
const STUNTED = new Set(['shoot', 'brawl', 'duel', 'dodge']);

export class Game {
  // o: { sets, lines, durs, seed, diff, auto, quick, scene, assist, autoTalk, cine, hooks, merch }
  constructor(ch, o = {}) {
    this.ch = ch; this.o = o; this.sets = o.sets || {}; this.models = o.models || {}; this.lines = o.lines || {}; this.durs = o.durs || {};
    this.rand = rng(o.seed ?? hashStr(ch.id || 'x')); this.diffI = o.diff ?? 1; this.diff = DIFF[this.diffI];
    this.auto = !!o.auto; this.quick = !!o.quick; this.assist = !!o.assist; this.autoTalk = o.autoTalk !== false; this.timing = o.timing !== false;
    this.aspect = o.aspect || 16 / 9;
    this.input = new Input(); this.cam = new Camera(this);
    this.actors = new Map(); this.props = new Map(); this.world = new World(); this.events = [];
    this.vars = { ...(o.vars || {}) }; this.score = o.score || 0; this.stats = { perfect: 0, good: 0, ok: 0, miss: 0, fails: 0, merch: 0, ...(o.stats || {}) }; this.streak = 0;
    this.found = new Set(o.found || []); this.said = new Set(); this.errors = [];
    this.time = 0; this.gen = 0; this.sceneI = -1; this.done = false; this.loading = false; this.plays = o.plays || {};
    this.ui = {}; this.grade = { ...GRADE0 }; this.clearState();
    this.music_ = 'none'; this.amb_ = 'none';
  }

  // ------------------------------------------------------------ lifecycle
  clearState() {
    this.gen++; this.tasks = []; this.waiters = []; this.listeners = {}; this.emitters = new Map(); this.feeds = new Map(); this.zones = []; this.views = [];
    this.actors.clear(); this.player = null; this.control = 'walk'; this.activity = null; this.cutscene = 0; this.skipping = false; this.skipT = 0;
    this.line = null; this.cue = null; this.qte = null; this.choice = null; this.prompt = null; this.goalS = null; this.screenS = null; this.timer = null;
    this.ui = { bars: [], hint: null, count: null, title: null }; this.slow = 1; this.stopT = 0; this.trauma = 0; this.t = 0; this.failed = null; this.talking = 0;
    this.speedK = 1; this.afterCut = null; this.pend = null; this.hurtV = 0; this.seeking = null; this.cover_ = null; this.cues = null; this.lastSpeaker = null; this.spoke = null; this.heroCam = null; this.botPath = null; this.leaving = false; this.cam.fovOver = 0; this.marks = []; this.lastHurt = 0; this.idleT = 0; this.ears = null;
    for (const k in GRADE0) if (k !== 'fade') this.grade[k] = 0;
    this.gradeTo = {};
  }
  start(i = this.o.scene || 0) { this.enter(i); return this; }
  get scene() { return this.ch.scenes[this.sceneI]; }
  enter(i) {
    this.clearState();
    for (const p of [...this.props.values()]) p.remove();
    this.setId = null; this.sceneI = i; this.cam.reset();
    const S = this.scene, gen = this.gen;
    this.saved = { vars: JSON.parse(JSON.stringify(this.vars)), score: this.score, stats: { ...this.stats } };
    this.emit('scene', { i, id: S.id });
    this.grade.fade = 1;
    (async () => {
      await this.stage(S.set, { ...(S.stage || {}), first: true });
      if (gen !== this.gen) return;
      this.fadeIn(S.cut ? 0 : S.fadeIn ?? T.fadeS);
      await S.run(this);
      if (gen !== this.gen || this.failed) return;
      this.next();
    })().catch(e => { if (gen === this.gen) this.crash(e); });
  }
  crash(e) { this.errors.push(e); this.emit('error', { e }); if (this.o.strict) { this.done = true; return; } console.error(e); this.next(); }
  async next(skipped) {
    const gen = this.gen; this.leaving = true;
    this.emit('sceneEnd', { i: this.sceneI, id: this.scene.id });
    if (!this.scene.noPay && !skipped) this.award(T.payScene, 'scene');
    if (this.sceneI + 1 >= this.ch.scenes.length) { await this.fadeOut(0.5); if (gen !== this.gen) return; this.done = true; this.leaving = false; this.emit('done', {}); return; }
    const N = this.ch.scenes[this.sceneI + 1];
    if (!N.cut) await this.fadeOut(T.fadeS);
    if (gen !== this.gen) return;
    this.leaving = false; this.enter(this.sceneI + 1);
  }
  retry() { const s = this.saved; this.vars = JSON.parse(JSON.stringify(s.vars)); this.score = s.score; this.stats = { ...s.stats, fails: this.stats.fails }; this.streak = 0; this.leaving = false; this.enter(this.sceneI); }
  // "Cut!" The take is ruined and starts again.
  fail(why = 'Cut! Take it again.') {
    if (this.failed || this.leaving) return NEVER;
    this.failed = { why, t: 0 }; this.stats.fails++; this.streak = 0; this.control = 'none';
    this.emit('fail', { why }); this.sfx('clapper');
    if (this.lines._cut && !this.quick) { this.hush(); this.cue = this.qte = null; const G = this.lines._cut, L = G[(this.stats.fails - 1) % G.length]; this.line = { L, a: null, t: 0, dur: this.durOf(L), who: L.who, name: VOICES[L.who]?.n, text: L.text, id: ++Game.uid }; this.failed.hold = Math.min(3.2, this.line.dur + 0.2); this.emit('say', { line: this.line }); }
    return NEVER;
  }
  skipScene() { if (this.done) return; this.clearState(); this.next(true); }
  dispose() { this.gen++; this.done = true; this.tasks = []; this.waiters = []; }

  // ------------------------------------------------------------ flow
  emit(type, d = {}) { const e = { type, ...d }; this.events.push(e); const L = this.listeners[type]; if (L) for (const f of [...L]) f(e); return e; }
  on(type, f) { (this.listeners[type] ||= []).push(f); return () => { this.listeners[type] = this.listeners[type].filter(q => q !== f); }; }
  promise(init) { const gen = this.gen; return new Promise(res => init(v => { if (gen === this.gen) res(v); })); }
  // Run fn(dt) every step until it returns a value other than undefined.
  until(fn, max = Infinity, o = {}) {
    return this.promise(res => { let t = 0; const w = { skip: o.skip, fn: dt => { t += dt; const v = fn(dt, t); if (v !== undefined && v !== false && v !== null) { res(v); return true; } if (t >= max) { res(o.timeout ?? null); return true; } return false; }, end: v => res(v) }; w.t0 = this.time; this.waiters.push(w); });
  }
  wait(s) {
    if (this.skipping || s <= 0) return Promise.resolve();
    if (this.quick && !this.activity) s = Math.min(s, 0.05);
    return this.until((dt, t) => t >= s - 1e-6, Infinity, { skip: true });
  }
  tween(dur, fn, ease = 'inOut') {
    const E = typeof ease === 'function' ? ease : EASE[ease] || EASE.inOut;
    if (this.skipping || dur <= 0) { fn(E(1)); return Promise.resolve(); }
    if (this.quick && !this.activity) dur = Math.min(dur, 0.05);
    fn(E(0));
    return this.until((dt, t) => { const u = Math.min(1, t / dur); fn(E(u)); return u >= 1; }, Infinity, { skip: () => fn(E(1)) });
  }
  all(...p) { return Promise.all(p.flat()); }
  race(...p) { return Promise.race(p.flat()); }
  // Background work that lives until the scene ends. Returns a cancel function.
  every(fn, local) { const t = { fn, local }; this.tasks.push(t); return () => { t.dead = true; }; }
  after(s, fn) { let t = 0; const c = this.every(dt => { t += dt; if (t >= s) { c(); fn(); } }); return c; }
  bg(fn) {
    const gen = this.gen, h = { dead: false, cancel() { h.dead = true; } };
    h.done = (async () => { try { await fn(h); } catch (e) { if (gen === this.gen) this.crash(e); } })();
    return h;
  }
  sleep(s) { return this.wait(s); }

  // ------------------------------------------------------------ the set
  async stage(id, o = {}) {
    const gen = this.gen, base = this.sets[id];
    if (!base) throw new Error(`unknown set ${id}`);
    this.stageN = (this.stageN || 0) + 1;
    if (!o.first && !o.cut && this.setId) { await this.fadeOut(o.fade ?? 0.25); if (gen !== this.gen) return NEVER; }
    const def = o.variant && base.variants?.[o.variant] ? { ...base, ...base.variants[o.variant], marks: { ...base.marks, ...base.variants[o.variant].marks }, variant: o.variant } : base;
    const keep = new Set((o.keep || []).map(k => k.id || k));
    for (const a of [...this.actors.values()]) if (!keep.has(a.id)) a.remove(); else { a.stop(); a.attach = null; }
    for (const p of [...this.props.values()]) p.remove();
    for (const f of [...this.feeds.values()]) f.end();
    this.emitters.clear(); this.zones = []; this.tasks = this.tasks.filter(t => !t.local); this.marks = []; this.botPath = null; this.views = this.views.filter(v => v.keep);
    this.setId = id; this.set = def; this.world = new World(def); this.look = o.look || def.look || 'studio'; this.stageO = o;
    for (const [k, p] of Object.entries(def.props || {})) this.props.set(k, new Prop(this, k, p));
    for (const e of def.emitters || []) this.emitter(e.fx, e.at, { ...e, set: true });
    this.ambience(o.amb ?? def.amb ?? 'none');
    if (o.music) this.music(o.music);
    this.cam.reset();
    this.emit('stage', { id, variant: o.variant });
    if (this.o.load) { this.loading = true; try { await this.o.load(this, def, o); } finally { if (gen === this.gen) this.loading = false; } if (gen !== this.gen) return NEVER; }
    if (!o.first && !o.cut && o.fadeIn !== 0) this.fadeIn(o.fadeIn ?? 0.3);
  }
  thing(t, soft) {
    if (t && (t.isActor || t.isProp)) return t;
    const r = t === 'player' || t === 'hero' ? this.player : this.actors.get(t) || this.props.get(t);
    if (!r && !soft) throw new Error(`no actor or prop "${t}" in ${this.ch.id}/${this.scene?.id}`);
    return r || null;
  }
  actor(id) { return this.actors.get(id) || null; }
  // Resolve anything to a point. Arrays are [x,y,z] or [x,y,z,yaw]; [x,z] sits on the ground.
  pos(t) {
    if (t == null) throw new Error('missing target');
    if (Array.isArray(t)) return t.length === 2 ? { x: t[0], y: this.world.ground(t[0], t[1]), z: t[1] } : { x: t[0], y: t[1], z: t[2], yaw: t[3] };
    if (typeof t === 'string') {
      const m = this.set?.marks?.[t], th = this.thing(t, true);
      if (th) return { x: th.x, y: th.y, z: th.z };
      if (m) return this.pos(m);
      throw new Error(`unknown mark "${t}" in set ${this.setId}`);
    }
    if (typeof t === 'function') return this.pos(t());
    return { x: t.x, y: t.y ?? 0, z: t.z, yaw: t.isActor || t.isProp ? undefined : t.yaw };
  }
  // Like pos, but a mark wins over an actor of the same name.
  spot(t) { return typeof t === 'string' && this.set?.marks?.[t] ? this.mark(t) : this.pos(t); }
  mark(n) { const m = this.set.marks?.[n]; if (!m) throw new Error(`unknown mark "${n}" in set ${this.setId}`); return this.pos(m); }

  spawn(id, cast, at, o = {}) {
    if (this.actors.has(id)) this.actors.get(id).remove();
    const a = new Actor(this, id, cast || id, o);
    const p = this.spot(at ?? [0, 0]);
    a.x = p.x; a.y = p.y; a.z = p.z; a.yaw = o.yaw ?? p.yaw ?? 0;
    if (o.seat) a.seat = o.seat;
    this.actors.set(id, a);
    if (o.face !== undefined) a.face(o.face, true);
    return a;
  }
  // Spawn several: g.cast({ starr: 'markA', barf: ['barf:guard', 'markB', {...}] })
  cast(map) { const out = {}; for (const [id, v] of Object.entries(map)) out[id] = Array.isArray(v) && typeof v[0] === 'string' ? this.spawn(id, v[0], v[1], v[2]) : this.spawn(id, id, v); return out; }
  // Fill marks (a prefix like 'pew' or a list of targets) or an area [x0,z0,x1,z1] with background actors.
  crowd(casts, where, o = {}) {
    casts = [].concat(casts); let spots = where;
    if (typeof where === 'string') spots = Object.keys(this.set.marks).filter(k => k.startsWith(where) && /^\d+$/.test(k.slice(where.length)));
    else if (typeof where[0] === 'number') { spots = []; for (let i = 0, n = 0; spots.length < (o.n || 8) && n < 200; n++) { const x = this.rand.range(where[0], where[2]), z = this.rand.range(where[1], where[3]); if (!this.world.blocked(x, z, 0.4) && !spots.some(s => Math.hypot(s[0] - x, s[1] - z) < 1)) spots.push([x, z]), i++; } }
    if (o.n) spots = spots.slice(0, o.n);
    return spots.map((s, i) => { const a = this.spawn(`${o.id || 'x'}${i + 1}`, casts[i % casts.length], s, { extra: true, solid: false, ...o, pose: Array.isArray(o.pose) ? this.rand.pick(o.pose) : o.pose }); if (o.face === undefined && Array.isArray(s) && s.length === 2) a.yaw = this.rand() * 6.28; return a; });
  }
  // Everyone does the same thing, slightly out of step.
  stagger(list, fn, spread = 0.25) { return this.all(list.map((a, i) => this.wait(this.rand() * spread).then(() => fn(a, i)))); }
  hero(cast, at, o = {}) { const a = this.spawn(o.id || cast.split(':')[0], cast, at, { ...o, team: 'hero' }); this.possess(a, o); return a; }
  possess(a, o = {}) {
    a = this.thing(a); if (this.player) this.player.ctl = null;
    this.player = a; a.team = 'hero'; a.leader = null; a.stop(); this.heroSpeed = o.speed || (o.walk ? T.strollMps * 1.2 : T.heroMps);
    if (this.cutscene) this.afterCut = o.control || 'walk'; else this.control = o.control || 'walk';
    this.heroCam = { ...(this.set.cam || {}), ...(o.cam || {}) };
    this.cam.follow({ ...this.heroCam, yaw: this.heroCam.yaw ?? a.yaw });
    return a;
  }
  prop(id, o) {
    if (!o) { const p = this.props.get(id); if (!p) throw new Error(`no prop ${id}`); return p; }
    this.props.get(id)?.remove();
    const p = new Prop(this, id, { temp: true, ...o }); this.props.set(id, p); return p;
  }
  // Move an actor or prop through the air.
  leap(t, to, dur = 0.7, arc = 1, o = {}) {
    const a = this.thing(t), p = this.pos(to), x = a.x, y = a.y, z = a.z, was = a.fixed;
    if (a.isActor) { a.stop(); a.driven = true; if (o.face !== false) a.yaw = Math.atan2(p.x - x, p.z - z); }
    return this.tween(dur, u => { a.x = x + (p.x - x) * u; a.z = z + (p.z - z) * u; a.y = y + (p.y - y) * u + Math.sin(u * Math.PI) * arc; if (o.spin) a.pitch = u * o.spin; }, o.ease || 'linear')
      .then(() => { if (a.isActor) { a.driven = false; a.fixed = o.stay ?? was; a.speed = 0; } if (o.spin) a.pitch = 0; return a; });
  }
  // Glide an actor without walking (pushed, dragged, floating).
  slide(t, to, dur = 0.5, ease = 'out') { return this.leap(t, to, dur, 0, { face: false, ease }); }

  // ------------------------------------------------------------ presentation
  sfx(name, o = {}) { if (this.skipping) return; const p = o.at ? this.pos(o.at) : null; this.emit('sfx', { name, vol: o.vol ?? 1, rate: o.rate ?? 1, x: p?.x, y: p?.y, z: p?.z }); }
  music(id, o = {}) { this.music_ = id || 'none'; this.emit('music', { id: this.music_, fade: o.fade, now: o.now }); }
  ambience(id) { this.amb_ = id || 'none'; this.emit('amb', { id: this.amb_ }); }
  // o: { at, on (attach to thing), to, dir, scale, color, dur }
  fx(name, o = {}) {
    if (this.skipping) return;
    if (Array.isArray(o) || o.isActor || o.isProp || typeof o === 'string') o = { at: o };
    const src = o.on ? this.thing(o.on) : o.at, p = src?.isActor ? (o.feet ? this.pos(src) : src.chest) : src ? this.pos(src) : { ...this.cam.at };
    const q = o.to ? (o.to.isActor ? o.to.chest : this.pos(o.to)) : null;
    this.emit('fx', { name, p: { x: p.x, y: p.y, z: p.z }, to: q && { x: q.x, y: q.y, z: q.z }, on: o.on ? src : null, dir: o.dir, scale: o.scale ?? 1, color: o.color, dur: o.dur, o });
  }
  emitter(name, at, o = {}) {
    const id = ++Game.uid, on = at && (at.isActor || at.isProp) ? at : null, p = this.pos(at);
    const e = { id, name, x: p.x, y: p.y, z: p.z, on, off: o.off, to: o.to, scale: o.scale ?? 1, color: o.color, o, k: 1 };
    e.stop = () => this.emitters.delete(id); this.emitters.set(id, e); return e;
  }
  shake(k = 0.4) { if (ON.shake && !this.skipping) this.trauma = Math.min(1, this.trauma + k); }
  flash(k = 0.6) { if (!this.skipping) this.grade.flash = Math.max(this.grade.flash, k); }
  hurt(k = 0.6) { this.grade.hurt = this.hurtV = Math.max(this.grade.hurt, k); this.shake(k * 0.5); this.emit('hurt', { k }); }
  hitStop(s = T.hitStopS) { if (ON.hitStop && !this.quick) this.stopT = Math.max(this.stopT, s); }
  slowmo(k, s) { this.slow = k; const n = this.slowN = (this.slowN || 0) + 1; if (s) this.after(s * k, () => { if (this.slowN === n) this.slow = 1; }); }
  // Ease grade channels: fade flash blur hurt vhs ir desat white bars warp sepia.
  post(o, dur = 0.4) { for (const k in o) { if (dur <= 0 || this.skipping) { this.grade[k] = o[k]; delete this.gradeTo[k]; } else this.gradeTo[k] = { v: o[k], r: Math.abs(o[k] - this.grade[k]) / dur || 1 }; } }
  fadeOut(d = T.fadeS) { delete this.gradeTo.fade; const f = this.grade.fade; return this.tween(d, u => { this.grade.fade = f + (1 - f) * u; }, 'linear'); }
  fadeIn(d = T.fadeS) { delete this.gradeTo.fade; const f = this.grade.fade; return this.tween(d, u => { this.grade.fade = f * (1 - u); }, 'linear'); }
  setLook(look) { this.look = look; this.emit('look', { look }); }
  // Call a named hook in the set's view, or run browser-only code. Neither may change outcomes.
  call(hook, args) { this.emit('hook', { hook, args }); }
  // fn(V, root) may return { update(dt, g), dispose() } or an update function.
  view(fn, keep) { const v = { fn, keep }; this.views.push(v); return () => { v.dead = true; this.views = this.views.filter(q => q !== v); }; }
  // Put callers on a monitor of the current set. They stand in a booth of their own, far offstage,
  // and speak like anyone else. cast as in g.cast(). Returns { actors, end(), shot(o) }.
  feed(screen, set, cast = {}, o = {}) {
    this.feeds.get(screen)?.end();
    const def = this.sets[set]; if (!def) throw new Error(`unknown set ${set}`);
    const k = ++Game.uid, off = { x: 3000 + (k % 8) * 200, y: 3000, z: 3000 };
    const at = t => { const m = typeof t === 'string' ? def.marks[t] : t; if (!m) throw new Error(`unknown mark "${t}" in set ${set}`); const p = m.length === 2 ? [m[0], 0, m[1]] : m; return [p[0] + off.x, p[1] + off.y, p[2] + off.z, p[3] || 0]; };
    const F = { id: k, screen, set, def, off, actors: {}, o, at };
    F.shot = s => { s = typeof s === 'string' ? def.shots[s] : s; F.cam = { pos: at(s.pos), at: at(s.at), fov: s.fov || 45 }; F.push = F.held = null; return F; };
    F.shot(o.cam || def.shots?.est || { pos: [0, 1.5, 3], at: [0, 1.3, 0] });
    for (const [id, v] of Object.entries(cast)) {
      const [c, m, opt] = Array.isArray(v) && typeof v[0] === 'string' ? v : [id, v, {}];
      const a = this.spawn(id, c, at(m), { ...(opt || {}), fixed: true, solid: false }); a.feed = F; F.actors[id] = a;
    }
    F.add = (id, c, m, opt = {}) => { const a = this.spawn(id, c, at(m), { ...opt, fixed: true, solid: false }); a.feed = F; F.actors[id] = a; return a; };
    // Frame one caller in the booth, or everyone on the call. Lines spoken on the call are covered automatically; `o.frame` may choose instead.
    F.frame = (id, kind = 'mcu', q) => { const a = F.actors[id] || id; F.cam = feedSingle(a, kind, q); F.push = null; F.held = a; F.group = false; F.t = 0; return F; };
    F.close = (id, d = 1.6) => F.frame(id, d < 1.5 ? 'close' : d < 1.75 ? 'mcu' : 'medium');
    F.wide = () => { F.cam = { ...feedGroup(Object.values(F.actors).filter(a => a.visible)), group: true }; F.push = F.held = null; F.group = true; F.t = 0; return F; };
    F.end = () => { this.emit('feed', { screen, on: false }); for (const a of Object.values(F.actors)) if (!a.gone) a.remove(); if (this.feeds.get(screen) === F) this.feeds.delete(screen); };
    this.feeds.set(screen, F); this.emit('feed', { screen, on: true });
    return F;
  }
  // A full-frame or inset picture drawn by the set view or the HUD: { kind, ...state }.
  screen(s) { this.screenS = s; return s; }

  // ------------------------------------------------------------ interface
  goal(text, at, o = {}) { this.goalS = text ? { text, at, hint: o.hint, t: 0 } : null; this.idleT = 0; if (text) this.emit('goal', { text }); }
  hint(text, dur = 4) { this.ui.hint = text ? { text, t: dur } : null; }
  toast(text, kind = '') { if (!this.skipping) this.emit('toast', { text, kind }); }
  title(text, sub = '', dur = 3) { this.ui.title = { text, sub, t: dur }; }
  caption(text) { if (!this.skipping) this.emit('caption', { text }); }
  bar(id, label, v, o = {}) { let b = this.ui.bars.find(q => q.id === id); if (v === null) { this.ui.bars = this.ui.bars.filter(q => q.id !== id); return; } if (!b) this.ui.bars.push(b = { id }); Object.assign(b, { label, v: clamp(v, 0, 1), ...o }); return b; }
  countdown(s, onEnd, label = '') {
    const c = this.timer = { left: s * (this.diff.time), total: s * this.diff.time, label };
    c.stop = this.every(dt => { if (this.cutscene || c.paused) return; c.left -= dt; if (c.left <= 0) { c.left = 0; c.stop(); this.timer = null; onEnd ? onEnd() : this.fail('Out of time!'); } });
    c.end = () => { c.stop(); if (this.timer === c) this.timer = null; };
    return c;
  }
  award(n, why) { n = Math.round(n * (this.bonus || 1)); if (n <= 0) return; this.score += n; this.emit('award', { n, why }); }
  // Grade a moment of timing: 'perfect' | 'good' | 'ok' | 'miss'.
  rate(r, base = 1) {
    this.stats[r] = (this.stats[r] || 0) + 1;
    if (r === 'perfect' || r === 'good') this.streak++; else if (r === 'miss') this.streak = 0;
    const pay = { perfect: T.payPerfect, good: T.payGood, ok: T.payOk, miss: 0 }[r] * base * (1 + Math.min(10, this.streak) * T.streakK);
    this.emit('rate', { r, streak: this.streak }); this.award(pay, r);
    return r;
  }

  // ------------------------------------------------------------ cutscenes
  // Wraps a stretch of directed action. The player may hold to skip it.
  async cut(fn, o = {}) {
    const prev = this.control, camO = this.cam.opt, wasFollow = this.cam.mode === 'follow', hadHero = !!this.player, gen = this.gen;
    this.cutscene++; this.control = 'none'; if (this.player) { this.player.ctl = null; }
    this.prompt = null; if (o.bars !== false) this.post({ bars: 1 }, 0.4);
    this.emit('cut', { on: true });
    try { await fn(this); } finally {
      if (gen === this.gen) {
        this.cutscene--;
        if (!this.cutscene) {
          if (this.skipping) { this.skipping = false; this.emit('skipped'); }
          this.control = o.control || this.afterCut || (prev === 'none' && this.player && !this.activity ? 'walk' : prev); this.afterCut = null;
          this.post({ bars: 0 }, 0.4); this.line = null; this.cue = null;
          for (const a of this.actors.values()) { a.hear = null; if (a.autoLook) { a.lookAt = null; a.autoLook = false; } }
          if (o.keepCam !== true && this.player && (wasFollow || o.cam || this.cam.s?.auto)) { const c = { ...(o.cam || (wasFollow && hadHero ? camO : this.heroCam || {})) }; if (!c.fixed && !c.yawRange && !o.cam) delete c.yaw; this.cam.follow({ ...c, blend: o.blend ?? 0.5 }); }
          this.emit('cut', { on: false });
        }
      }
    }
  }
  skip() {
    if (!this.cutscene || this.skipping) return;
    this.skipping = true; this.emit('hush');
    this.flushSkip();
  }
  flushSkip() {
    for (const a of this.actors.values()) { if (a.path) a.finish(); if (a.act && !a.act.loop && a.act.res) a.endAct(); }
    const W = this.waiters; this.waiters = [];
    for (const w of W) { if (w.skip) { if (typeof w.skip === 'function') w.skip(); w.end(w.skipV ?? true); } else this.waiters.push(w); }
  }

  // ------------------------------------------------------------ dialogue
  lineOf(id) {
    if (typeof id === 'object') return id;
    const L = this.lines[id.split('.')[0]]?.find(l => l.id === id);
    if (!L) throw new Error(`unknown line ${id} in ${this.ch.id}`);
    return L;
  }
  durOf(L) { return this.durs[L.key] || Math.max(T.minLineS, 0.35 + L.text.length / T.readCharsPerS); }
  speaker(L) { if (L.vo) return null; const id = L.as || VOICES[L.who]?.a || L.who; const a = this.actors.get(id) || this.actors.get(L.who); return a && a.visible ? a : null; }

  // Speak one line. o: { to, as, wait:false, cam,nocam }
  async say(id, o = {}) {
    const L = this.lineOf(id), gen = this.gen;
    this.said.add(L.id);
    const a = o.actor || (o.as ? this.actor(o.as) : this.speaker(L));
    if (L.pre) await this.wait(L.pre);
    if (L.slow) await this.wait(T.slowGapS);
    if (L.pose && a) a.pose(L.pose);
    let rating = null;
    if (L.beat && !this.skipping && !o.noBeat) { if (this.cutscene && !o.bg && !this.direct(a, L, o, true) && !o.nocam && !L.nocam && a) this.cover(a, L, o, true); rating = await this.beat(L, a); if (gen !== this.gen) return NEVER; }
    if (L.act && a) a.do(L.act);
    if (this.skipping) { if (a && L.keep) a.feel(L.mood, L.k); return rating; }
    const dur = this.quick ? 0.03 : this.durOf(L);
    const to = this.listener(L, a, o);
    const cur = this.line = { L, a, to, t: 0, dur, who: L.who, name: L.name ?? VOICES[L.who]?.n ?? L.who, text: L.text, rating, id: ++Game.uid };
    const extras = L.with ? L.with.split(',').map(k => this.actor(k)).filter(Boolean) : [];
    if (a) { a.talk = cur; a.feel(L.mood, L.k); if (to && !a.lookAt) { a.lookAt = to; a.autoLook = true; } else if (to && a.autoLook) a.lookAt = to; }
    for (const e of extras) { e.talk = cur; e.feel(L.mood, L.k); }
    if (this.cutscene) for (const b of this.actors.values()) if (b !== a && !b.o.extra && b.visible && a && b.dist(a) < 8) { b.hear = cur; if (!b.lookAt || b.autoLook) { if (b.o.attend !== false) { b.lookAt = a; b.autoLook = true; } } }
    if (a) a.hear = null;
    if (this.cutscene && !rating && !o.bg && !this.direct(a, L, o) && !o.nocam && !L.nocam) this.cover(a, L, o);
    this.emit('say', { line: cur });
    const end = () => {
      if (cur.ended) return; cur.ended = true;
      if (a && a.talk === cur) { a.talk = null; if (!L.keep) a.moodT = 2.5; }
      for (const e of extras) if (e.talk === cur) e.talk = null;
      if (this.line === cur) this.line = null;
      this.emit('said', { line: cur });
    };
    const run = this.until(dt => {
      if (cur.ended) return true;
      cur.t += this.o.voiceClock && !this.quick ? (this.o.voiceClock(cur, dt) ?? dt) : dt;
      if (this.line !== cur) return true;
      // keep a speaker who walks off in the picture
      const S = this.cam.s;
      if (a?.path && this.cutscene && S?.auto && S.on === a && S.o && !S.name && !S.group && this.cam.mode === 'shot' && S.t > 0.3 && !a.feed) {
        const q = this.cam.project(a.eye);
        if (q.z < 0 || Math.abs(q.x) > 0.8 || Math.abs(q.y) > 0.9) this.cam.frame(a, S.kind === 'close' || S.kind === 'ecu' ? 'mcu' : FRAMED.has(S.kind) ? S.kind : 'medium', { angle: 0.5, track: true });
      }
      if (!o.bg && cur.t > T.advanceLockS && this.cutscene && (this.input.take('n') || this.input.take('a'))) { cur.cutShort = true; this.emit('hush'); return true; }
      if (cur.t >= dur) return this.autoTalk || o.bg || this.auto || !this.cutscene ? true : (cur.waiting = true, false);
    }, Infinity, { skip: end }).then(end);
    if (o.wait === false) return rating;
    await run;
    if (gen !== this.gen) return NEVER;
    if (!this.skipping) {
      if (L.sting) this.sfx(L.sting);
      if (ON.laugh && (L.laugh || rating === 'perfect')) this.sfx('laugh', { vol: rating === 'perfect' ? 0.8 : 0.5 });
      if (L.aww) this.sfx('aww', { vol: 0.6 }); if (L.gasp) this.sfx('gasp', { vol: 0.6 });
      if (rating === 'perfect' && a && this.rand() < 0.5) this.fx('glitter', { at: a.head, scale: 0.5 });
    }
    return rating;
  }
  listener(L, a, o) {
    const D = DIRECTION[this.ch.id]?.[L.id], t = o.to || D?.to || L.to; if (t) { if (t === 'cam' || t === 'camera') return 'cam'; const r = this.thing(t, true); if (!r && D?.to && this.set.marks?.[t]) return this.point(t); return r && a && r.feed !== a.feed ? (a.feed ? 'cam' : null) : r && a?.feed && !o.to ? 'cam' : r?.isProp && a && !a.feed && !r.attach ? this.point(t) : r; }
    if (!a) return null;
    // callers speak into their own camera
    if (a.feed) return 'cam';
    const ok = b => b && b !== a && !b.gone && b.visible && b.feed === a.feed;
    // a host holds court: everyone speaks to them
    const H = this.cover_?.host && this.thing(this.cover_.host, true);
    if (ok(H)) return H;
    const named = !a.feed && this.cover_?.names !== false && called(L.text, a.id), nb = named && this.actors.get(named);
    if (ok(nb) && nb.dist(a) < 10 && !['sleep', 'faint', 'lie'].includes(nb.loop)) return nb;
    // or everyone is talking to a screen
    if (this.cover_?.toward && !a.feed) return this.point(this.cover_.toward);
    if (ok(this.lastSpeaker)) return this.lastSpeaker;
    // opening an exchange, speak to whoever answers
    const nx = this.cover_?.next; if (ok(nx) && !a.feed && nx.dist(a) < 12) return nx;
    // or carry on with whoever spoke just before
    const was = this.spoke; if (was && ok(was.a) && !a.feed && this.time - was.t < 8 && was.a.dist(a) < 6) return was.a;
    if (a.feed) return 'cam';
    let best = null, bd = 7; for (const b of this.actors.values()) { if (b === a || !b.visible || b.o.extra || b.feed) continue; const d = b.dist(a); if (d < bd) { bd = d; best = b; } }
    return best;
  }
  // A fixed point someone can speak to. A mark on the floor is addressed at eye height.
  point(t) {
    const p = this.pos(t), th = this.thing(t, true), floor = (typeof t === 'string' || th) && this.set.floor !== null && Math.abs(p.y - this.world.ground(p.x, p.z, p.y + 0.5)) < 0.3;
    const lift = !floor ? 0 : th ? clamp(th.size[1] * th.scale * 0.6, 0.8, 1.6) : 1.6;
    return { id: typeof t === 'string' ? t : th?.id || 'point', x: p.x, y: p.y + lift, z: p.z, yaw: th ? th.yaw : p.yaw || 0 };
  }
  // Choose coverage for a line.
  // Coverage written for one line in direction.js. Returns true when it took the camera.
  direct(a, L, o, pre) {
    const D = DIRECTION[this.ch.id], d = D && (D[L.id] || D[L.id?.split('.')[0]]);
    if (!d) return false;
    const q = typeof d === 'string' ? { kind: d } : d;
    if (q.to && Object.keys(q).length === 1) return false;
    if (q.set && q.set !== this.setId) return false;
    const who = q.on ? this.thing(q.on, true) : a;
    if (q.kind === 'hold') return true;
    if (q.pos) { const key = q.key || L.id; if (this.cam.s?.dir !== key) { this.cam.shot({ dof: T.dofK, hand: 0.3, ...q, subject: who || undefined }); Object.assign(this.cam.s, { auto: true, dir: key, kind: q.kind || 'medium', on: who }); } return true; }
    const named = q.shot || q.kind;
    if (named && this.set.shots?.[named]) { if (this.cam.s?.name !== named) { this.cam.shot(named, q.light !== undefined ? { light: q.light } : undefined); Object.assign(this.cam.s, { auto: true, kind: named, on: who, name: named }); } return true; }
    if (!who || who.feed) return false;
    let to = q.from === null ? null : q.from ? this.thing(q.from, true) : a && this.listener(L, a, o);
    if (to === 'cam' && who === a) { a.lookAt = 'cam'; a.autoLook = true; }
    if (to === who) to = a; if (to === 'cam' || to?.feed) to = null;
    if (!D[L.id] && !pre && this.cam.s?.on === who && this.cam.s.dir === L.id.split('.')[0]) return true;
    const side = q.side ?? this.sideFor(who, to);
    const kind = q.kind || 'medium';
    if (to && who === a && this.cover_?.turn !== false && q.turn !== false) this.cheat(who, to, this.cam.s?.on !== who);
    this.cam.frame(who, kind, { push: pre ? 0.12 : 0.05, ...q, from: to || undefined, side });
    if (this.cam.s) this.cam.s.dir = D[L.id] ? L.id : L.id.split('.')[0];
    return true;
  }
  cover(a, L, o, pre) {
    const C = this.cover_ || {}; if (C.off && !L.cam && !o.cam) return;
    if (C.fn && !L.cam && !o.cam && C.fn(a, L, pre)) return;
    // pilots in their seats are always covered from the windscreen
    if (!C.fn && a && !L.cam && !o.cam && (a.loop === 'sit' || a.loop === 'drive') && ((this.setId === 'rv' && a.z > 2.4) || this.setId === 'car') && (C.cab ||= cabin(this, this.setId === 'rv' ? 'cab' : 'est'))(a, L, pre)) return;
    if (!a) { if (C.away) C.away(L); return; }
    if (a.feed) {
      const F = a.feed; feedCover(F, a, L, pre, this.durOf(L)); if (F.o.cam === false) return;
      const sh = F.o.shot || this.set.shots?.[F.screen] || this.set.shots?.feed;
      if (sh && this.cam.s?.feed !== F) {
        const S = typeof sh === 'string' ? this.set.shots[sh] : sh, p = this.pos(S.pos), q = this.pos(S.at);
        this.cam.shot({ ...S, to: { pos: { x: p.x + (q.x - p.x) * 0.08, y: p.y + (q.y - p.y) * 0.08, z: p.z + (q.z - p.z) * 0.08 } }, dur: 8, ease: 'out' });
        Object.assign(this.cam.s, { auto: true, feed: F, on: a });
      }
      return;
    }
    let to = this.listener(L, a, o); if (to?.feed) to = null;
    // someone out cold is no partner for coverage
    if (to?.isActor && (to.loop === 'faint' || to.loop === 'sleep') && !L.to && !o.to) to = null; if (to === 'cam') { this.cam.frame(a, o.cam || L.cam || 'close', { angle: 0, side: 1 }); a.lookAt = 'cam'; a.autoLook = true; return; }
    const kind = o.cam || L.cam;
    if (kind === 'hold') return;
    if (kind && this.set.shots?.[kind]) { if (this.cam.s?.name !== kind) { this.cam.shot(kind); Object.assign(this.cam.s, { auto: true, kind, on: a, name: kind }); } return; }
    const S = this.cam.s, held = S && this.cam.mode === 'shot' ? S.t : 9, dur = this.durOf(L);
    const pair = to?.isActor ? to : null, sep = pair ? a.dist(pair) : 0;
    const together = pair && sep < 2.6 && Math.abs(pair.eye.y - a.eye.y) < 1.0 && !a.path && !pair.path;
    // is the speaker still well placed in the shot we hold?
    const seen = (lim = 0.7, back = 1.8) => { const q = this.cam.project(a.eye), off = Math.abs(wrap(Math.atan2(this.cam.pos.x - a.x, this.cam.pos.z - a.z) - (a.faceTo ?? a.yaw) - (a.st?.backwards ? Math.PI : 0))); return q.z > 0 && Math.abs(q.x) < lim && q.y < 0.75 && q.y > -0.5 && off < back; };
    if (!kind && !pre && S?.on === a && held < 6 && S.kind !== 'two' && S.kind !== 'perform' && (!a.isActor || S.name || (S.group && (held < 0.3 || seen(0.85, 1.4))) || (!S.group && seen(0.8, 1.9) && (S.kind || 2 * this.cam.project(a.eye).z * Math.tan(this.cam.fov * Math.PI / 360) < T.heldMaxM)))) return;
    // quick exchanges and short replies stay in the two-shot
    if (!kind && !pre && S?.auto && S.kind === 'two' && (S.on === a || S.with === a) && (held < T.shotMinS || dur < 1.3) && held < 7 && seen(0.8, 1.6) && (S.on === a ? S.with : S.on)?.loop !== 'faint' && !(S.with?.isActor && S.on?.isActor && Math.abs(S.with.eye.y - S.on.eye.y) > 0.5 && a.eye.y < (S.on === a ? S.with : S.on).eye.y)) return;
    if (!kind && !pre && S?.auto && held < 0.8 && dur < 1 && S.with === a && S.kind === 'ots') return;
    this.covN = (this.covN || 0) + 1;
    const n = this.covN, hot = L.k >= 3 || HOT.has(L.mood), soft = SOFT.has(L.mood);
    let k = kind;
    if (!k) {
      const last = S?.auto ? S.kind : null;
      if (pre || L.beat) k = L.k >= 3 && hot && n % 3 === 0 ? 'ecu' : 'close';
      else if (C.kind) k = C.kind;
      else if (n === 1 && together && !hot) k = 'two';
      else if (n === 1 && !hot) k = 'medium';
      else if (hot) k = n % 3 === 0 ? 'mcu' : 'close';
      else if (soft) k = n % 3 === 0 && pair ? 'ots' : n % 2 ? 'close' : 'mcu';
      else if (together && last !== 'two' && ((dur < 1.4 && n % 2 === 0) || n % 5 === 0)) k = 'two';
      else if (pair && n % 3 === 0 && Math.abs(pair.h - a.h) < 0.5) k = 'ots';
      else if (BUSY.has(a.loop) || (L.act && BROAD.has(L.act))) k = 'medium';
      else k = n % 4 === 2 ? 'medium' : 'mcu';
    }
    if (!kind && a.path && (k === 'ots' || k === 'close')) k = 'medium';
    const side = this.sideFor(a, to);
    if (to && C.turn !== false) { this.cheat(a, to, !S?.auto || S.on !== a); if (pair && C.cheat !== false) this.cheat(pair, a, !S?.auto || (S.on !== pair && S.with !== pair), true); }
    this.cam.frame(a, k, { from: (a.path && !kind ? null : to) || undefined, side, angle: k === 'two' && dur < 2 && sep < 2.2 && pair && Math.abs(pair.eye.y - a.eye.y) < 0.5 ? 0.15 : undefined, track: a.path && k !== 'two' && k !== 'ots' ? true : undefined, soft: !kind, push: pre ? 0.1 : dur > 4 ? 0.08 : 0.04 });
    if (this.cam.s && dur > 6 && this.cam.s.p1) this.cam.s.dur = dur;
  }
  // Open a standing body toward the person it talks with, leaving the rest to the head. `now` hides the turn in a cut.
  cheat(a, to, now, gentle) {
    // people on stools swivel part of the way round
    if (a.isActor && a.o.swivel && !a.fixed && (a.loop === 'sit' || a.loop === 'eat')) {
      const home = a.home ??= a.yaw, d = wrap(Math.atan2(to.x - a.x, to.z - a.z) - home);
      a.face(home + clamp(d * 0.75, -a.o.swivel, a.o.swivel), now); return;
    }
    if (!a.isActor || a.path || a.fixed || a.attach || a.driven || !(a.loop === 'idle' || TURNS.has(a.loop))) return;
    const want = Math.atan2(to.x - a.x, to.z - a.z), cur = a.faceTo ?? a.yaw, d = wrap(want - cur), m = Math.abs(d);
    if (m < T.cheatRad + 0.25) return;
    if (gentle && (m < 1.1 || a.dist(to) > 6)) return;
    const yaw = m > 1.2 && !gentle ? want - Math.sign(d) * 0.2 : want - Math.sign(d) * T.cheatRad;
    a.face(yaw, now);
  }
  // One side of the axis for a whole exchange, chosen where there is room.
  sideFor(a, to) {
    const C = this.cover_ || {};
    if (C.side !== undefined) return C.side;
    if (!to) return 1;
    // `house`: the direction from the speakers toward the side the lens should keep to
    if (C.house0 !== undefined) return Math.sin(C.house0 - Math.atan2(to.x - a.x, to.z - a.z)) >= 0 ? 1 : -1;
    const key = [a.id, to.id].sort(), s = key[0] === a.id ? 1 : -1;
    const b = Math.atan2(to.x - a.x, to.z - a.z);
    if (C.axis === undefined) {
      const m = { x: (a.x + to.x) / 2, y: (a.eye.y + (to.eye?.y ?? to.y)) / 2, z: (a.z + to.z) / 2 };
      const occ = this.cam.hulls(), at = q => ({ x: m.x + Math.sin(b + q * 1.4) * 3, y: m.y, z: m.z + Math.cos(b + q * 1.4) * 3 });
      const room = q => Math.min(this.world.cast(m, at(q), 'cam', 0.15), occ.length ? this.world.cast(m, at(q), 'cam', 0.2, occ) : 1);
      // prefer the side the camera is already on, so the geography holds, unless the other side sees more faces
      const here = Math.sin(Math.atan2(this.cam.pos.x - m.x, this.cam.pos.z - m.z) - b) >= 0 ? 1 : -1;
      let open = 0;
      for (const o of this.actors.values()) if (o.visible && !o.feed && !o.o.extra && Math.hypot(o.x - m.x, o.z - m.z) < 4) open += Math.sin((o.faceTo ?? o.yaw) - b);
      const score = q => room(q) + (q === here ? 0.25 : 0) + clamp(open * q, -1.5, 1.5) * 0.2;
      const pick = score(here) >= score(-here) ? here : -here;
      C.axis = pick * s; C.house = b + pick * Math.PI / 2; C.pair = key.join();
    }
    // a third speaker keeps the lens on the same side of the room
    if (C.house !== undefined && C.pair !== key.join()) { const d = Math.sin(C.house - b); if (Math.abs(d) > 0.3) return d > 0 ? 1 : -1; }
    return C.axis * s;
  }
  // The beat before a punchline. The player lands it.
  async beat(L, a) {
    if (!this.timing || this.quick) { await this.wait(this.quick ? 0 : 0.25); return this.quick ? 'good' : null; }
    const w = this.diff.window * (this.assist ? 1.5 : 1), lead = T.beatLeadS;
    const c = this.cue = { t: 0, lead, win: T.beatGoodS * w, perfect: T.beatPerfectS * w, L, a, kind: 'line' };
    this.input.take('a'); this.input.take('n');
    this.emit('cue', { cue: c });
    const r = await this.until(dt => {
      c.t += dt; const e = c.t - lead;
      if (this.auto && e >= 0) return this.o.sloppy ? 'good' : 'perfect';
      if ((this.input.take('a') || this.input.take('n')) && e > -T.beatEarlyS) { const m = Math.abs(e); return m <= c.perfect ? 'perfect' : m <= c.win ? 'good' : 'ok'; }
      if (e > T.beatLateS * w) return this.assist ? 'good' : 'ok';
    }, Infinity, { skip: true });
    this.cue = null;
    if (r === true) return null;
    return this.rate(r);
  }
  // Play a group of lines. o: { cam, side, house, host (whom everyone addresses), toward (a point everyone addresses), cues:{name:fn}, with, nocam, only, from, upto, turn, each }
  async talk(group, o = {}) {
    const list = Array.isArray(group) ? group.map(i => this.lineOf(i)) : this.lines[group];
    if (!list) throw new Error(`unknown dialogue "${group}" in ${this.ch.id}`);
    const gen = this.gen, prevCover = this.cover_;
    this.cover_ = { side: o.side, house0: o.house, host: o.host, names: o.names, toward: o.toward, kind: o.kind, off: o.nocam, turn: o.turn, cheat: o.cheat, away: o.away, fn: o.cover };
    this.talking++; this.covN = 0;
    let started = !o.from;
    // `after: n` resumes right behind line n, cues included
    const skipTo = o.after ? list.findIndex(l => l.id === `${group}.${o.after}`) : -1;
    try {
      for (let i = 0; i < list.length; i++) {
        const L = list[i];
        if (i <= skipTo) continue;
        if (!started) { if (L.id === `${group}.${o.from}`) started = true; else continue; }
        if (L.wait) { await this.wait(L.wait); continue; }
        if (L.cue) { const f = o.cues?.[L.cue] || (typeof o[L.cue] === 'function' && !['each', 'away'].includes(L.cue) ? o[L.cue] : null) || this.cues?.[L.cue]; if (f) await f(...L.args, L); else this.defaultCue(L); if (gen !== this.gen) return NEVER; continue; }
        if (o.each) await o.each(L, i);
        const cam = o.cams?.[L.id.split('.')[1]] || o.cam;
        const nx = list[i + 1];
        const a = this.speaker(L);
        if (this.cover_) { this.cover_.next = null; if (a && !this.lastSpeaker) for (let j = i + 1; j < list.length && j < i + 6; j++) { const b = list[j].text && this.speaker(list[j]); if (b && b !== a) { this.cover_.next = b; break; } } }
        if (nx?.cut && !this.skipping && !this.quick && !L.sting && !L.beat && !L.pre && !L.slow && !nx.beat) {
          // the next speaker tramples the end of this line
          const p = this.say(L, { cam }); const mine = this.line;
          await this.until(() => !mine || this.line !== mine || mine.t >= mine.dur + T.cutGapS, Infinity, { skip: true });
          if (a) this.lastSpeaker = a; void p; continue;
        }
        await this.say(L, { cam });
        if (gen !== this.gen) return NEVER;
        if (a) this.lastSpeaker = a;
        if (o.upto && L.id === `${group}.${o.upto}`) break;
        if (nx && !nx.cut) await this.wait(L.gap ?? L.hold ?? (L.beat || L.laugh ? T.holdAfterBeatS : T.gapS));
        else if (!nx && (L.hold || L.beat)) await this.wait(L.hold ?? 0.35);
      }
    } finally { if (gen === this.gen) { this.talking--; this.cover_ = prevCover; if (this.lastSpeaker) this.spoke = { a: this.lastSpeaker, t: this.time }; this.lastSpeaker = null; for (const b of this.actors.values()) b.hear = null; } }
  }
  // Cues every scene understands: @sfx name, @fx name who, @do who act, @pose who loop, @shake k, @music id, @face who target, @look who target, @hold who item
  defaultCue({ cue, args: [x, y, z] }) {
    const A = this.actor(x);
    switch (cue) {
      case 'sfx': return this.sfx(x);
      case 'fx': return this.fx(x, { at: this.thing(y, true) || this.player || undefined });
      case 'do': if (A) { const p = A.do(y); return z === 'wait' ? p : undefined; } return;
      case 'pose': A?.pose(y); return;
      case 'shake': return this.shake(+x || 0.4);
      case 'flash': return this.flash(+x || 0.5);
      case 'music': return this.music(x);
      case 'face': if (A && (y === 'cam' || this.thing(y, true) || this.set.marks?.[y])) A.face(y); return;
      case 'look': if (A) A.look(y === 'none' ? null : y === 'cam' ? 'cam' : this.thing(y, true)); return;
      case 'hold': A?.hold(y === 'none' ? null : y); return;
      case 'visor': { const h = this.actor('helmet'); if (h) { h.do('visor'); h.tween({ visor: x === 'up' ? 1 : 0 }, 0.3); this.sfx('servo', { vol: 0.6 }); } return; }
      case 'feel': A?.feel(y, +(z || 2)); return;
      case 'show': this.thing(x, true)?.show(true); return;
      case 'hide': this.thing(x, true)?.show(false); return;
      case 'go': if (A && (this.set.marks?.[y] || this.thing(y, true))) { const p = A.go(y, this.thing(y, true) && !this.set.marks?.[y] ? { near: 1.2 } : {}); return z === 'wait' ? p : undefined; } return;
      case 'shot': if (this.set.shots?.[x]) this.cam.shot(x); return;
      case 'wait': return this.wait(+x || 0.5);
      case 'frame': if (A) this.cam.frame(A, y || 'medium'); return;
    }
    (this.missing ||= []).push(cue);
  }
  // A line tossed off during play. Never blocks; dropped if someone is already talking unless forced.
  bark(id, o = {}) {
    let L = id;
    if (typeof id === 'string' && !id.includes('.')) { const G = (this.lines[id] || []).filter(l => l.text); if (!G.length) throw new Error(`unknown dialogue ${id}`); this.barkI ||= {}; const i = this.barkI[id] ?? Math.floor(this.rand() * G.length); this.barkI[id] = i + 1; L = G[i % G.length]; }
    L = this.lineOf(L);
    if ((this.line || this.cue) && !o.force) return false;
    if (this.line) this.emit('hush');
    this.say(L, { ...o, bg: true, noBeat: true, nocam: true, wait: false });
    return true;
  }
  // Several barks in order, in the background.
  chatter(group, o = {}) { return this.bg(async h => { for (const L of this.lines[group] || []) { if (h.dead) return; if (L.wait) { await this.wait(L.wait); continue; } if (L.cue) { const f = o[L.cue] || this.cues?.[L.cue]; if (f) f(...L.args); else this.defaultCue(L); continue; } await this.until(() => !this.line || h.dead); if (h.dead) return; await this.say(L, { bg: true, noBeat: true, nocam: true }); await this.wait(L.gap ?? 0.3); } }); }
  hush() { if (this.line) { const c = this.line; if (c.a) c.a.talk = null; for (const b of this.actors.values()) if (b.talk === c) b.talk = null; this.line = null; this.emit('hush'); } }
  unskip() { if (this.skipping) { this.skipping = false; this.emit('skipped'); } }

  // Offer replies. options: [{ text, line, value, best }]. Resolves with the value (or index).
  async choose(options, o = {}) {
    const opts = options.map((q, i) => { q = typeof q === 'string' ? (this.lines[q.split('.')[0]] && q.includes('.') ? { line: q } : { text: q }) : q; const L = q.line ? this.lineOf(q.line) : null; return { ...q, L, text: q.text || L.text, value: q.value ?? i }; });
    this.unskip();
    const c = this.choice = { opts, t: 0, limit: o.limit ? o.limit * this.diff.time : 0, prompt: o.prompt || '', sel: 0 };
    this.emit('choice', { c });
    const bestI = Math.max(0, opts.findIndex(q => q.best));
    const i = await this.until(dt => {
      c.t += dt; const I = this.input;
      if (this.auto && c.t > (this.quick ? 0 : 0.8)) return bestI + 1;
      if (I.pick >= 0 && I.pick < opts.length) return I.pick + 1;
      const dir = Math.abs(I.y) > 0.5 ? -Math.sign(I.y) : 0; if (dir && dir !== c.dir) { c.sel = (c.sel + dir + opts.length) % opts.length; c.nav = true; this.sfx('click'); } c.dir = dir;
      if (c.t > 0.3 && (I.take('a') || I.take('n'))) return c.sel + 1;
      if (c.limit && c.t > c.limit) return (o.timeout ?? bestI) + 1;
    }) - 1;
    this.choice = null; const q = opts[i]; this.sfx('select');
    if (opts.some(z => z.best)) this.rate(q.best ? 'perfect' : 'ok', 0.6);
    if (q.L && o.speak !== false) await this.say(q.L, { noBeat: true });
    return q.value;
  }

  // ------------------------------------------------------------ interaction
  async reach(t, text, o = {}) {
    if (typeof text === 'object') { o = text; text = o.text; }
    const r = o.r || T.reachM; this.unskip(); this.goal(text, t, o); this.seeking = { t, r };
    await this.until(() => o.until?.() || (this.player && this.player.dist(t) <= r));
    this.seeking = null; this.goal(null);
  }
  // Walk up and press. Resolves once used.
  async use(t, label, o = {}) { await this.useAny({ x: { at: t, label, ...o } }, o); }
  // spots: { key: { at, label, r, when } }. Resolves with the chosen key.
  async useAny(spots, o = {}) {
    const keys = Object.keys(spots); this.unskip();
    if (o.text !== undefined || !this.goalS) this.goal(o.text || spots[keys[0]].label, keys.length === 1 || o.mark ? spots[keys[0]].at : null, o);
    this.seeking = { spots, t: spots[keys[0]].at, r: 1 };
    const k = await this.until(() => {
      if (o.until?.()) return '__';
      const p = this.player; if (!p) return;
      let best = null, bd = 1e9;
      for (const k of keys) { const s = spots[k]; if (s.when && !s.when()) continue; const d = p.dist(s.at) - (s.r || T.useM); if (d < 0 && d < bd) { bd = d; best = k; } }
      this.prompt = best && this.control === 'walk' ? { label: spots[best].label, at: spots[best].at, key: best } : null;
      if (this.prompt && this.input.take('a', ON.buffer ? T.bufferS : 0)) return best;
    });
    this.prompt = null; this.seeking = null; if (!o.keep) this.goal(null);
    if (k !== '__') { const s = spots[k]; this.sfx(s.sfx || 'select', { vol: 0.7 }); if (s.act !== null && this.player) { this.player.face(s.at); if (s.act) await this.player.do(s.act); } }
    return k === '__' ? null : k;
  }
  // A hidden piece of merchandise. Walking into it collects it.
  merch(id, at, name) {
    const key = `${this.ch.id}:${id}`; if (this.found.has(key) || this.found.has('*')) return null;
    const p = this.prop('merch_' + id, { at, model: this.models.merch ? 'merch' : null, shape: 'merch', size: [0.5, 0.5, 0.5] });
    const z = { p, key, name }; this.zones.push(z); return z;
  }
  // A timed press. kind: 'press' (hit when the ring closes), 'mash', 'hold'. o: { label, button, window, need, dur, retry, soft }
  async press(o = {}) {
    if (typeof o === 'string') o = { label: o };
    const kind = o.kind || 'tap', b = o.button || 'a', w = this.diff.window * (this.assist ? 1.5 : 1);
    if (this.skipping && this.cutscene) return 'good';
    for (;;) {
      const q = this.qte = { kind, b, label: o.label || '', t: 0, v: 0, dur: (o.dur || (kind === 'tap' ? T.qteWindowS : kind === 'mash' ? 3 : 1.2)) * (kind === 'hold' ? 1 : this.diff.time), at: o.at };
      q.win = T.qtePerfect * w; this.input.take(b); this.emit('qte', { q });
      const r = await this.until(dt => {
        const I = this.input; q.t += dt;
        if (this.auto) { if (this.quick) return 'perfect'; if (kind === 'tap' ? q.t >= q.dur * 0.7 : kind === 'now' ? q.t > 0.4 : (q.v += dt / (kind === 'mash' ? 1.2 : q.dur)) >= 1) return 'perfect'; if (kind !== 'tap') return; }
        if (kind === 'now') { if (I.take(b)) return 'good'; if (o.limit && q.t > o.limit) return o.pass ? 'pass' : 'miss'; return; }
        if (kind === 'tap') { // ring closes at 70% of dur
          const e = (q.t - q.dur * 0.7) / q.dur;
          if (I.take(b)) return Math.abs(e) <= q.win * 0.5 ? 'perfect' : Math.abs(e) <= q.win * 1.4 ? 'good' : 'miss';
          if (e > q.win * 1.4) return this.assist ? 'good' : 'miss'; return;
        }
        if (kind === 'mash') {
          if (I.take(b)) { q.v += (o.per || T.mashPerPress) * w * (this.assist ? 1.5 : 1); this.emit('mash', { v: q.v }); }
          if (this.o.holdToMash && I.down[b]) q.v += dt * 0.6;
          q.v = Math.max(0, q.v - T.mashDecayPerS * dt * (q.v > 0 ? 1 : 0) / w);
          if (q.v >= 1) return q.t < q.dur * 0.6 ? 'perfect' : 'good';
          if (q.t > q.dur) return o.soft === false ? 'miss' : 'good'; return;
        }
        if (kind === 'hold') { q.v = I.down[b] || (this.o.holdToMash && q.v > 0) ? q.v + dt / q.dur : Math.max(0, q.v - dt); if (this.o.holdToMash && I.take(b)) q.v = Math.max(q.v, 0.01); if (q.v >= 1) return 'good'; if (o.limit && q.t > o.limit) return 'miss'; }
      }, Infinity, { skip: o.soft === false ? false : true });
      this.qte = null;
      const res = r === true ? 'good' : r;
      if (res === 'pass') return res;
      if (res === 'miss') { this.sfx('miss'); this.emit('rate', { r: 'miss' }); if (o.retry) { await o.onMiss?.(); continue; } if (o.fail) return this.fail(o.fail); this.stats.miss++; this.streak = 0; return res; }
      if (!o.quiet) { this.sfx(res === 'perfect' ? 'perfect' : 'good', { vol: 0.6 }); this.rate(res, 0.6); }
      return res;
    }
  }

  // Run a set piece. `def` is an activity or the name of one in g.plays.
  // Activity: { control:'none'|'walk', buttons:{a:'Fire',b:'Roll'}, stick:true, aim:false, look:false, init(g,s,o), update(g,s,dt,input)->result, bot(g,s,input,dt), end(g,s,result), draw(ctx,w,h,s,g) }
  async play(def, o = {}) {
    if (typeof def === 'string') { const d = this.plays[def]; if (!d) throw new Error(`unknown activity ${def}`); def = typeof d === 'function' ? d(o) : d; }
    const prev = this.control, gen = this.gen;
    const s = { t: 0, bars: [], text: o.text || '', count: '', marks: [], reticle: null, ...o.state };
    const A = this.activity = { def, s, o, buttons: { ...(def.buttons || { a: 'Act' }), ...(o.buttons || {}) } };
    this.control = def.control || 'none'; this.unskip();
    if (this.player && this.control === 'none') this.player.ctl = null;
    if (s.text) this.goal(s.text, o.at, { hint: o.hint || def.hint });
    if (def.hint || o.hint) this.hint(o.hint || def.hint, 6);
    this.input.clear(); this.prompt = null;
    s.o = o; def.init?.(this, s, o);
    const vw = def.view || this.o.playViews?.[def.id]?.view; if (vw) s.unview = this.view((V, root) => vw(V, s, this, root));
    this.emit('play', { id: def.id, on: true });
    const r = await this.until(dt => {
      if (this.cutscene && !def.inCut) return;
      s.t += dt;
      if (typeof o.until === 'function' && o.until()) return 'until';
      // a fight that cannot be lost should not last forever either
      if (!this.auto && s.winds >= T.stuntWindsMax && def.bot && STUNTED.has(def.id)) {
        if (!A.stunt) { A.stunt = true; this.toast('Your stunt double finishes the fight.'); }
        const I = this.input; I.x = I.y = I.lx = I.ly = 0; for (const b in I.down) I.down[b] = I.hit[b] = false;
        this.auto = true; try { def.bot(this, s, I, dt); return def.update(this, s, dt, I) || undefined; } finally { this.auto = false; }
      }
      const v = def.update(this, s, dt, this.input);
      if (v !== undefined && v !== null && v !== false) return v;
      if (o.max && s.t > o.max) return 'time';
    });
    if (gen !== this.gen) return NEVER;
    s.unview?.(); def.end?.(this, s, r);
    this.activity = null; this.control = o.after || (prev === 'none' ? 'walk' : prev);
    if (this.player && this.control === 'walk' && this.cam.mode === 'drive' && !o.keepCam) this.cam.follow({ ...(this.heroCam || {}), blend: 0.5 }); this.goal(null); this.ui.hint = null; this.marks = [];
    if (this.player) { this.player.ctl = null; this.player.strafe = false; }
    this.emit('play', { id: def.id, on: false, r });
    return r;
  }

  // Shorthand for a directed conversation.
  chat(group, o = {}) { return this.cut(() => this.talk(group, o), o); }

  // ------------------------------------------------------------ the step
  step(dt, raw) {
    if (this.done || this.loading) return;
    this.input.feed(raw || {}, dt);
    if (this.pend) { for (const b in this.pend) this.input.press(b); this.pend = null; }
    this.realT = (this.realT || 0) + dt;
    if (this.failed) { this.failed.t += dt; if (this.failed.t > (this.quick ? 0.05 : Math.max(T.retryS, this.failed.hold || 0)) || (this.failed.t > 0.6 && this.input.any)) this.retry(); return; }
    // hold to skip
    if (this.cutscene && !this.choice && !this.qte) { if (raw?.skip) this.skip(); }
    if (this.skipping) { this.flushSkip(); }
    for (const k in this.gradeTo) { const G = this.gradeTo[k], d = G.v - this.grade[k], m = G.r * dt; if (Math.abs(d) <= m) { this.grade[k] = G.v; delete this.gradeTo[k]; } else this.grade[k] += Math.sign(d) * m; }
    if (!this.gradeTo.flash) this.grade.flash = damp(this.grade.flash, 0, 6, dt);
    if (this.hurtV > 0) { this.hurtV = Math.max(0, this.hurtV - dt * 1.5); if (!this.gradeTo.hurt) this.grade.hurt = this.hurtV; } this.trauma = Math.max(0, this.trauma - T.shakeDecayPerS * dt);
    if (this.stopT > 0) { this.stopT -= dt; for (const b in this.input.hit) if (this.input.hit[b]) (this.pend ||= {})[b] = 1; return; }
    dt *= this.slow; this.t += dt; this.time += dt;

    if (this.auto) this.bot(dt);
    const p = this.player;
    if (p && !p.driven) {
      if (this.control === 'walk' && !p.path && !this.choice) {
        const I = this.input, m = Math.min(1, Math.hypot(I.x, I.y)), yaw = this.camYaw(), sp = this.heroSpeed * this.speedK * m * (p.pace || 1);
        const l = Math.hypot(I.x, I.y) || 1, fx = I.x / l, fy = I.y / l;
        p.ctl ||= { x: 0, z: 0 };
        p.ctl.x = (Math.sin(yaw) * fy - Math.cos(yaw) * fx) * sp; p.ctl.z = (Math.cos(yaw) * fy + Math.sin(yaw) * fx) * sp;
      } else p.ctl = null;
    }
    for (const t of this.tasks) if (!t.dead) t.fn(dt);
    if (this.tasks.some(t => t.dead)) this.tasks = this.tasks.filter(t => !t.dead);
    for (const q of this.props.values()) q.step();
    for (const a of this.actors.values()) { a.step(dt); if (a.moodT > 0 && !a.talk) { a.moodT -= dt; if (a.moodT <= 0) a.feel(a.o.mood || null); } }
    this.separate();
    for (const e of this.emitters.values()) if (e.on) { const q = e.off ? e.on.rel(e.off[0], e.off[1], e.off[2]) : e.on; e.x = q.x; e.y = q.y; e.z = q.z; }
    if (p) for (const z of this.zones) if (!z.got && Math.hypot(z.p.x - p.x, z.p.z - p.z) < 1.3 && Math.abs(z.p.y - p.y) < 2.5) this.collect(z);
    if (this.ui.hint && (this.ui.hint.t -= dt) <= 0) this.ui.hint = null;
    if (this.ui.title && (this.ui.title.t -= dt) <= 0) this.ui.title = null;
    if (this.goalS) { this.goalS.t += dt; if (this.goalS.hint && !this.goalS.hinted && this.goalS.t > T.hintAfterS) { this.goalS.hinted = true; this.hint(this.goalS.hint, 7); } }
    const W = this.waiters; if (W.length) { this.waiters = []; const keep = []; const gen = this.gen; for (const w of W) if (!w.fn(dt)) keep.push(w); if (gen === this.gen) this.waiters = keep.concat(this.waiters); }
    for (const F of this.feeds.values()) feedStep(F, dt);
    this.cam.solve(dt);
  }
  camYaw() { if (this.cam.mode === 'follow') return this.cam.yaw; const c = this.cam; return Math.atan2(c.at.x - c.pos.x, c.at.z - c.pos.z); }
  collect(z) { if (z.got) return; z.got = true; this.found.add(z.key); this.stats.merch++; this.fx('confetti', { at: z.p }); this.sfx('kaching'); this.award(T.payMerch, 'merch'); this.emit('merch', { key: z.key, name: z.name }); this.toast(`Merch! ${z.name}`, 'merch'); z.p.remove(); if (this.lines._merch) this.bark('_merch'); }
  separate() {
    const L = [...this.actors.values()].filter(a => a.solid && a.visible && !a.fixed && !a.attach && !a.driven);
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j], m = a.r + b.r, dx = b.x - a.x, dz = b.z - a.z; if (Math.abs(dx) > m || Math.abs(dz) > m || Math.abs(a.y - b.y) > 1) continue;
      const d = Math.hypot(dx, dz) || 0.01; if (d >= m) continue;
      const ma = a.ctl || a.leader ? 1 : 0, mb = b.ctl || b.leader ? 1 : 0; if (!ma && !mb) continue;
      const push = (m - d) / (ma + mb), ux = dx / d, uz = dz / d;
      // a follower yields to the one it follows
      const ka = a.leader === b ? 2 : b.leader === a ? 0 : ma, kb = b.leader === a ? 2 : a.leader === b ? 0 : mb, tot = (ma + mb) / ((ka + kb) || 1);
      a.x -= ux * push * ka * tot; a.z -= uz * push * ka * tot; b.x += ux * push * kb * tot; b.z += uz * push * kb * tot;
    }
  }

  // ------------------------------------------------------------ autopilot for tests and capture
  bot(dt) {
    const I = this.input, A = this.activity;
    I.x = I.y = 0; for (const b in I.down) I.down[b] = false;
    if (A && (!this.cutscene || A.def.inCut)) { A.def.bot?.(this, A.s, I, dt); return; }
    if (this.seeking && this.player && this.control === 'walk') {
      let t = this.seeking.t;
      if (this.seeking.spots) { const S = this.seeking.spots, ks = Object.keys(S).filter(k => !S[k].when || S[k].when()); if (!ks.length) return; const k = this.o.pickSpot?.(ks, this) ?? ks[0]; if (this.prompt && (this.prompt.key === k || !this.o.pickSpot)) { I.press('a'); return; } t = S[k].at; }
      this.steer(t, dt);
    }
  }
  // Point the stick toward a target, pathing around walls.
  steer(t, dt = T.stepS) {
    const p = this.player, q = this.pos(t), I = this.input;
    this.botT = (this.botT || 0) - dt;
    if (this.botT <= 0 || !this.botPath) { this.botT = 0.4; this.botPath = this.world.path(p, q); }
    let w = this.botPath[0]; if (this.botPath.length > 1 && Math.hypot(w.x - p.x, w.z - p.z) < 0.3) { this.botPath.shift(); w = this.botPath[0]; }
    const dx = w.x - p.x, dz = w.z - p.z, d = Math.hypot(dx, dz) || 1, yaw = this.camYaw();
    I.y = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d; I.x = (-dx * Math.cos(yaw) + dz * Math.sin(yaw)) / d;
    // unstick
    const B = this.botS ||= { t: 0, x: p.x, z: p.z }; B.t += dt;
    if (B.t > T.stuckS) { if (Math.hypot(B.x - p.x, B.z - p.z) < 0.5) { (this.stuck ||= []).push(`${this.scene.id}@${p.x.toFixed(1)},${p.z.toFixed(1)}`); const k = Math.max(0, d - 1) / d; p.x += dx * k; p.z += dz * k; if (d < 1.5) { p.x = q.x; p.z = q.z; } } B.t = 0; B.x = p.x; B.z = p.z; }
  }
}
Game.uid = 0;
for (const k in STAGING) { if (k in Game.prototype) throw new Error(`staging helper ${k} shadows Game.${k}`); Game.prototype[k] = STAGING[k]; }
