// Runs one scene. A scene is a generator function `*run(g)`; `g` is this Director.
// Nothing here touches the page or the renderer, so every scene also runs headless in tests.
//
// `yield x` waits for x: a number of seconds, a generator, a function that turns true,
// an object whose `done` turns true, or a list of those. A bare `yield` waits one step.
import { T } from './tuning.js';
import { World, clamp, wrap, dampAngle, dist2, mulberry } from './world.js';
import { Body, Walker, Route, EASE, lerp, grade } from './sim.js';
import { ANIMALS, roleOf, nameOf } from './roster.js';
import * as games from './games.js';
import { seatOf } from './ext.js';

const isGen = x => x && typeof x.next === 'function' && typeof x[Symbol.iterator] === 'function';
const SEATED = /^(sit|drive|lie|recline|slump|lounge|kneel|fall|crouch|bath|tub|floor)/;
export const isSeated = a => SEATED.test(a || '');

// A running coroutine.
class Task {
  constructor(gen, g) { this.stack = [gen]; this.g = g; this.done = false; this.wait = null; this.value = undefined; this.out = undefined; }
  stop() { this.done = true; this.stack = []; }
  // Advances until the task has to wait.
  run(dt) {
    if (this.done) return;
    let guard = 0;
    for (;;) {
      if (this.wait) {
        const w = this.wait;
        if (typeof w === 'number') { this.wait = this.g.ff ? 0 : w - dt; dt = 0; if (this.wait > 1e-9) return; this.value = undefined; }
        else if (typeof w === 'function') { const v = w(); if (!v) return; this.value = v; }
        else if (Array.isArray(w)) { if (!w.every(t => t.done)) return; this.value = w.map(t => t.out); }
        else { if (!w.done) return; this.value = w.out; }
        this.wait = null;
      }
      if (++guard > 5000) throw new Error('Scene script loops without waiting');
      const top = this.stack[this.stack.length - 1], r = top.next(this.value); this.value = undefined;
      if (r.done) {
        this.stack.pop();
        if (!this.stack.length) { this.done = true; this.out = r.value; return; }
        this.value = r.value; continue;
      }
      const y = r.value;
      if (y === undefined || y === null || y === false) { if (this.g.ff) continue; return; }
      if (isGen(y)) { this.stack.push(y); continue; }
      if (y === 0) continue;
      this.wait = y;
    }
  }
}

// Someone in the scene.
export class Person {
  constructor(g, id, model, p, anim = 'idle', o = {}) {
    this.g = g; this.id = id; this.model = model; this.role = roleOf(model) || roleOf(id) || id;
    this.b = new Body(p); this.anim = anim; this.o = o;
    this.name = o.name ?? (nameOf(id) || nameOf(model));
    this.held = o.hold || null; this.mood = o.mood || null; this.hidden = !!o.hidden; this.scale = o.scale || 1; this.dy = o.dy || 0;
    this.animal = ANIMALS.includes(model); this.extra = !!o.extra; this.eyes = !!o.eyes; this.fixed = !!o.fixed;
    this.walker = null; this.faceTo = undefined; this.lookAt = o.look || null; this.follow = o.follow || null; this.once = null; this.ride = null;
    this.with = o.with || null; this.gait = o.gait || 'walk'; this.over = o.over || null; this.rate = o.rate || 1; this.tilt = [0, 0]; this.v = {};
    if (o.ride) this.mount(...[].concat(o.ride));
    if (o.seat) this.board(...[].concat(o.seat));
  }
  get x() { return this.b.x; } get y() { return this.b.y; } get z() { return this.b.z; } get ry() { return this.b.ry; }
  get seated() { return isSeated(this.anim) || !!this.ride; }
  get moving() { return this.b.speed > 0.15; }
  place(at, anim) { this.walker = null; this.faceTo = undefined; this.b.place(this.g.pos(at)); if (anim) this.anim = anim; this.jumped = true; return this; }
  pose(anim, o) { this.anim = anim; this.once = null; if (o?.rate) this.rate = o.rate; return this; }
  // A gesture played once over whatever the person is doing.
  act(anim, sec) { if (!this.g.ff) this.once = { anim, t: sec ?? 1.4, sec: sec ?? 1.4, auto: sec === undefined, n: (this.n = (this.n || 0) + 1) }; return this; }
  // Ties this person to another for moves made together (an embrace, a grapple). null lets go.
  pair(who) { this.with = who ? this.g.who(who)?.id || null : null; return this; }
  feel(mood) { this.mood = mood; return this; }
  hold(prop) { this.held = prop || null; return this; }
  overlay(name) { this.over = name || null; return this; }
  show(on = true) { this.hidden = !on; return this; }
  hide() { this.hidden = true; return this; }
  wear(model) { this.model = model; return this; }
  look(at) { this.lookAt = at || null; return this; }
  shut(on = true) { this.eyes = on; return this; }
  // Turns toward a place, a person or a yaw.
  face(at, now = false) {
    let ry = at;
    if (typeof at !== 'number') { const p = this.g.pos(at); if (dist2(p, this.b) < 0.05) return this; ry = Math.atan2(p.x - this.b.x, p.z - this.b.z); }
    if (now || this.g.ff) { this.b.ry = ry; this.faceTo = undefined; } else this.faceTo = ry;
    return this;
  }
  // Walks to a place or along a list of places. Yield the result to wait for arrival.
  walk(to, o = {}) {
    if (typeof o === 'number') o = { speed: o };
    const g = this.g, list = Array.isArray(to) && typeof to[0] !== 'number' ? to.map(q => g.pos(q)) : [g.pos(to)];
    const end = list[list.length - 1], speed = o.speed || (o.run ? T.npcRunMps : T.npcWalkMps);
    if (isSeated(this.anim)) this.anim = 'idle';
    this.faceTo = undefined; this.follow = null;
    const pts = o.direct || list.length > 1 ? list : g.w.path(this.b, end);
    if (pts.length && dist2(pts[pts.length - 1], end) > 0.01) pts.push(end);
    const w = this.walker = new Walker(this.b, pts, speed, o.ghost ?? true);
    w.end = end; w.after = () => {
      if (o.face !== undefined) this.face(o.face); else if (o.turn !== false && typeof (Array.isArray(to) && typeof to[0] !== 'number' ? to[to.length - 1] : to) === 'string') this.face(end.ry);
      if (o.then) { this.anim = o.then; if (isSeated(o.then)) { this.b.place(end); this.faceTo = undefined; } }
    };
    if (g.ff) this.arrive();
    return w;
  }
  run(to, o = {}) { return this.walk(to, { ...o, run: true }); }
  arrive() { const w = this.walker; if (!w) return; w.finish(true); if (!this.b.air) this.b.y = this.g.w.height(this.b.x, this.b.z, (w.end?.y ?? this.b.y) + 0.3); this.walker = null; w.after?.(); if (this.faceTo !== undefined) { this.b.ry = this.faceTo; this.faceTo = undefined; } }
  stop() { this.walker = null; this.follow = null; this.b.vx = this.b.vz = this.b.speed = 0; return this; }
  // Sits (or takes any fixed pose) at a place.
  sit(at, anim = 'sit') { return this.place(at, anim); }
  stand(at) { this.anim = 'idle'; this.ride = null; this.once = null; if (at) this.place(at); else { const p = this.g.w.free(this.b); this.b.place(p); } return this; }
  tag(who = 'me') { this.follow = who; return this; }
  // Rides along with a prop or vehicle at a local offset.
  mount(prop, x = 0, y = 0, z = 0, ry = 0, anim) { this.ride = { prop, x, y, z, ry }; this.walker = null; if (anim) this.anim = anim; this.carry(); return this; }
  // Takes seat i (0 driver, 1 passenger, 2 and 3 rear) of a vehicle.
  board(prop, i = 0, anim) { const p = this.g.p(prop); return this.mount(prop, ...seatOf(p.model, i), 0, anim || (i ? 'sitCar' : 'drive')); }
  carry() {
    const r = this.ride, p = r && this.g.props[r.prop]; if (!p) return;
    const c = Math.cos(p.ry), s = Math.sin(p.ry);
    this.b.x = p.x + r.x * c + r.z * s; this.b.z = p.z - r.x * s + r.z * c; this.b.y = p.y + r.y; this.b.ry = p.ry + r.ry; this.b.speed = 0;
  }
  // Glides bodily to a place without walking: a fall, a leap, a flight. o: { sec, ease, arc, dy, turn }
  move(at, o = {}) {
    const p = this.g.pos(at), b = this.b, x0 = b.x, y0 = b.y, z0 = b.z, r0 = b.ry, y1 = p.y + (o.dy || 0), arc = o.arc || 0;
    const r1 = o.turn ? r0 + wrap(Math.atan2(p.x - x0, p.z - z0) - r0) : o.ry !== undefined ? r0 + wrap(o.ry - r0) : r0;
    this.walker = null; this.faceTo = undefined;
    return this.g.over(o.sec ?? 1, u => { b.x = lerp(x0, p.x, u); b.z = lerp(z0, p.z, u); b.y = lerp(y0, y1, u) + arc * 4 * u * (1 - u); b.ry = lerp(r0, r1, u); }, o.ease || (arc ? 'linear' : 'inOut'));
  }
  remove() { delete this.g.cast[this.id]; }
}

// Something movable in the scene.
export class Thing {
  constructor(g, id, model, p, o = {}) {
    Object.assign(this, { g, id, model, x: p.x, y: (p.y || 0) + (o.dy || 0), z: p.z, ry: p.ry || 0, rx: o.rx || 0, rz: o.rz || 0, s: o.s || 1, hidden: !!o.hidden, o, v: o.v || 0, steer: 0, data: o.data || {} });
    if (o.solid) this.col = g.w.addBox(this.x, this.z, o.solid[0], o.solid[1], this.ry, o.solid[2] || 1.5);
  }
  place(at, dy = 0) { const p = this.g.pos(at); this.x = p.x; this.y = p.y + dy; this.z = p.z; this.ry = p.ry ?? this.ry; return this; }
  show(on = true) { this.hidden = !on; return this; }
  hide() { this.hidden = true; return this; }
  // Glides to a place. o: { sec, ease, arc, dy, ry }
  move(at, o = {}) {
    const p = this.g.pos(at), to = { x: p.x, y: p.y + (o.dy || 0), z: p.z };
    if (o.ry !== undefined) to.ry = this.ry + wrap(o.ry - this.ry); else if (o.turn) to.ry = this.ry + wrap(Math.atan2(p.x - this.x, p.z - this.z) - this.ry);
    const sec = o.sec ?? (o.speed ? dist2(this, p) / o.speed : 1);
    if (!o.arc) return this.g.tween(this, to, sec, o.ease);
    const y0 = this.y, x0 = this.x, z0 = this.z, arc = o.arc, spin = o.spin || 0;
    return this.g.over(sec, u => { this.x = lerp(x0, p.x, u); this.z = lerp(z0, p.z, u); this.y = lerp(y0, to.y, u) + arc * 4 * u * (1 - u); if (spin) this.rx = spin * u; }, o.ease || 'linear');
  }
  // Follows a route at a steady speed, as traffic does.
  *drive(route, o = {}) {
    const R = route instanceof Route ? route : this.g.route(route), sp = o.speed || 12, off = o.off || 0;
    let d = o.from ?? 0; const end = o.to ?? R.len;
    const put = () => { const q = R.at(d, off); this.x = q.x; this.z = q.z; this.ry = q.ry; this.y = this.g.w.height(q.x, q.z); };
    put(); this.v = sp;
    while (d < end && !this.g.ff) { d = Math.min(end, d + sp * this.g.dt); put(); yield; }
    d = end; put(); this.v = 0;
  }
  remove() { if (this.col) this.g.w.remove(this.col); delete this.g.props[this.id]; }
}

export class Director {
  // ch: loaded chapter { id, n, title, blocks, scenes }. hooks: { on(e, x), dur(line), busy(line) }
  constructor(ch, si, layout, hooks = {}, o = {}) {
    this.ch = ch; this.si = si; this.sc = ch.scenes[si]; this.h = hooks; this.o = o;
    this.w = new World(layout); this.x = layout.x || {};
    this.rand = mulberry(o.seed || (ch.n || 1) * 131 + si * 17 + 1);
    this.cast = {}; this.props = {}; this.tags = new Set(); this.fx = {}; this.vars = {}; this.state = {};
    this.flags = o.flags || {}; this.picks = o.picks || {}; this.pickN = 0;
    this.time = 0; this.dt = 1 / T.stepHz; this.inp = {}; this.tasks = []; this.each = []; this.tweens = [];
    this.mode = 'play'; this.ff = false; this.marks = []; this.markAt = -1; this.until = o.until ?? -1; this.skipping = false;
    this.score = o.score || 0; this.mellow = o.mellow ?? T.mellowStart; this.stats = o.stats || { perfect: 0, good: 0, miss: 0, found: 0, fails: 0 };
    this.assist = !!o.assist; this.autoTalk = o.autoTalk ?? true; this.fails = o.fails || 0; this.quick = !!o.quick;
    this.dlg = null; this.ask = null; this.bg = null; this.bgQ = []; this.game = null; this.items = []; this.focus = null; this.free = false;
    this.lighting = this.sc.light ?? null; this.cam = null; this.camYaw = 0; this.shot = null; this.shotN = 0; this.fadeV = 0; this.grade = { mem: 0, sat: 1, exp: 1, hurt: 0, dof: 0, bars: 0 };
    this.hud = { goal: '', count: '', meter: null, track: null, timer: null, hint: '', panel: null, speed: null, buttons: null };
    this.loops = {}; this.look = this.sc.look || 'day'; this.inside = null; this.music = this.sc.music ?? null; this.amb = this.sc.amb || null; this.ctl = '';
    this.aspect = o.aspect || 16 / 9; this.heard = []; this.abideCd = 0; this.idleT = 0; this.buf = 0; this.card_ = null; this.doc_ = null;
  }

  // ------------------------------------------------------------ lifecycle
  start() {
    const sc = this.sc;
    for (const t of sc.tags || []) this.tags.add(t);
    for (const id in sc.props || {}) { const [model, at, o] = sc.props[id]; this.prop(id, model, at, o); }
    const me = sc.me === undefined ? ['dude', 'start'] : sc.me;
    if (me) { const [model, at = 'start', anim, o] = typeof me === 'string' ? ['dude', me] : me; this.me = this.add('me', at, anim || 'idle', { ...o, model }); }
    else this.me = this.add('me', this.w.L.a.start ? 'start' : [0, 0], 'idle', { model: 'dude', hidden: true, ghost: true });
    this.me.isMe = true; this.camYaw = this.me.b.ry;
    for (const id in sc.cast || {}) { const c = sc.cast[id]; const [at, anim, o] = Array.isArray(c) && typeof c[0] !== 'number' ? c : [c]; this.add(id, at, anim || 'idle', o || {}); }
    if (sc.grade) Object.assign(this.grade, sc.grade);
    if (sc.vars) Object.assign(this.vars, sc.vars);
    if (sc.cam) this.camera(sc.cam);
    this.main = new Task(sc.run(this), this);
    if (this.until >= 0) this.forward(this.until);
    else this.main.run(0);
    return this;
  }
  // Runs ahead without waiting until mark `i` (or the end).
  forward(i) {
    this.ff = true; this.ffTo = i; const keep = { score: this.score, mellow: this.mellow, stats: { ...this.stats } };
    let n = 0;
    while (this.ff && !this.main.done && n++ < 200) { this.settle(); this.main.run(this.dt); }
    if (this.ff && !this.main.done) throw new Error(`${this.ch.id}/${this.sc.id}: stuck while skipping ahead`);
    this.ff = false; this.settle();
    this.score = keep.score; this.mellow = keep.mellow; Object.assign(this.stats, keep.stats);
    this.camYaw = this.me.b.ry; this.jumped = true;
    if (this.main.done) this.finish();
  }
  settle() {
    for (const id in this.cast) { const a = this.cast[id]; if (a.walker) a.arrive(); if (a.faceTo !== undefined) { a.b.ry = a.faceTo; a.faceTo = undefined; } }
    for (const t of this.tweens.splice(0)) { t.fn(1); t.done = true; }
    for (const t of this.tasks) { if (t.keep) continue; let n = 0; const was = this.ff; this.ff = true; while (!t.done && n++ < 500) t.run(this.dt); this.ff = was; }
    this.tasks = this.tasks.filter(t => !t.done);
    for (const id in this.cast) this.cast[id].carry();
  }
  // A checkpoint. Resuming or retrying replays the scene instantly up to here.
  mark(name = '') {
    this.marks.push(name); this.markAt = this.marks.length - 1;
    if (this.ff && this.markAt >= this.ffTo) { this.ff = false; this.settle(); this.camYaw = this.me.b.ry; }
    if (!this.ff) this.emit('mark', this.markAt);
  }
  // What is needed to come back to this point. `ahead` asks for the next checkpoint instead.
  resume(ahead = false) { return { until: this.markAt + (ahead ? 1 : 0), score: this.score, mellow: this.mellow, stats: { ...this.stats }, picks: { ...this.picks }, flags: this.flags }; }
  finish() { if (this.mode === 'end') return; this.hush(); this.clearGame(); this.mode = 'end'; this.emit('end', this); }
  fail(why = 'That did not go well.') { if (this.mode !== 'play' || this.ff) return; this.mode = 'fail'; this.why = why; this.failT = 0; this.stats.fails++; this.hush(); this.sfx('fail'); this.emit('fail', why); }
  emit(e, x) { if (!this.ff) this.h.on?.(e, x); }

  // ------------------------------------------------------------ the step
  update(dt, inp = {}) {
    this.dt = dt; this.inp = inp;
    if (this.mode === 'fail') { this.failT += dt; return; }
    if (this.mode !== 'play') return;
    this.time += dt; this.abideCd -= dt;
    if (inp.press) this.buf = T.inputBufferMs / 1000; else this.buf -= dt;
    for (const t of this.tweens) { t.t += dt; const u = Math.min(1, t.t / t.sec); t.fn(t.ease(u)); if (u >= 1) t.done = true; }
    if (this.tweens.some(t => t.done)) this.tweens = this.tweens.filter(t => !t.done);
    for (const id in this.cast) this.step(this.cast[id], dt);
    for (const f of this.each) f(dt, this);
    this.stepBg(dt);
    if (this.mellow < T.mellowStart) this.mellow = Math.min(T.mellowStart, this.mellow + T.mellowDriftPerSec * dt);
    for (const t of this.tasks.slice()) t.run(dt);
    if (this.tasks.some(t => t.done)) this.tasks = this.tasks.filter(t => !t.done);
    this.main.run(dt);
    for (const id in this.cast) if (this.cast[id].ride) this.cast[id].carry();
    if (this.main.done && this.mode === 'play') this.finish();
  }
  step(a, dt) {
    if (a.once && (a.once.t -= dt) <= 0) a.once = null;
    if (a.ride) return;
    if (a.walker) { if (a.walker.update(this.w, dt)) { const w = a.walker; a.walker = null; w.after?.(); } return; }
    if (a.follow) {
      const o = this.who(a.follow);
      if (o) {
        const d = dist2(a.b, o.b), gap = a.o.gap || T.followGapM;
        if (d > 25) { a.b.place(this.w.free({ x: o.b.x - Math.sin(o.b.ry) * 1.5, z: o.b.z - Math.cos(o.b.ry) * 1.5, y: o.b.y, ry: o.b.ry })); }
        else if (d > gap || (a.chasing && d > gap * 0.7)) {
          a.chasing = true; a.repath = (a.repath || 0) - dt;
          if (!a.way || a.repath <= 0) { a.way = this.w.path(a.b, o.b); a.repath = 0.6; }
          while (a.way.length > 1 && dist2(a.b, a.way[0]) < 0.4) a.way.shift();
          const q = a.way[0] || o.b, l = dist2(a.b, q) || 1;
          a.b.move(this.w, (q.x - a.b.x) / l, (q.z - a.b.z) / l, clamp(d * 0.9, 1.3, T.runMps), dt);
        } else { a.chasing = false; a.b.move(this.w, 0, 0, 1.5, dt); a.b.face(o.b.x, o.b.z, dt, 3); }
        return;
      }
    }
    if (a.faceTo !== undefined) { a.b.ry = dampAngle(a.b.ry, a.faceTo, 9, dt); if (Math.abs(wrap(a.faceTo - a.b.ry)) < 0.01) { a.b.ry = a.faceTo; a.faceTo = undefined; } }
  }

  // ------------------------------------------------------------ places and people
  // Accepts an anchor ('seat1', 'seat1@dx,dz,dry'), [x, z, ry?], [x, y, z, ry], {x, y, z}, a person, a thing, or '$id'.
  // Careful: a three-number array is [x, z, ry] here. For a point in the air pass [x, y, z, 0] or {x, y, z}.
  pos(at) {
    if (at instanceof Person) return { x: at.b.x, y: at.b.y, z: at.b.z, ry: at.b.ry };
    if (at instanceof Thing) return { x: at.x, y: at.y, z: at.z, ry: at.ry };
    if (typeof at === 'string') {
      const [name, off] = at.split('@');
      const key = name[0] === '$' ? name.slice(1) : name;
      if (name[0] === '$' || !this.w.L.a[name]) {
        const o = this.who(key) || this.props[key];
        if (o) { const p = this.pos(o); if (off) { const [ox, oz, ory] = off.split(',').map(Number); return this.rel(p, ox, oz, ory || 0); } return p; }
        if (this.strict !== false) throw new Error(`${this.ch.id}/${this.sc.id}: no anchor "${name}" in set ${this.sc.set}`);
      }
      return this.w.anchor(at);
    }
    if (Array.isArray(at)) return this.w.anchor(at);
    return { x: at.x, y: at.y ?? this.w.height(at.x, at.z), z: at.z, ry: at.ry || 0 };
  }
  // A place offset from another: dx to its left (+X local), dz ahead.
  rel(at, dx, dz, dry = 0) { const p = this.pos(at), c = Math.cos(p.ry), s = Math.sin(p.ry), x = p.x + dx * c + dz * s, z = p.z - dx * s + dz * c; return { x, z, y: this.w.height(x, z, p.y + 0.5), ry: p.ry + dry }; }
  has(name) { return !!this.w.L.a[name]; }
  route(r) { if (r instanceof Route) return r; if (typeof r === 'string') { const p = this.w.L.p?.[r]; if (!p) throw new Error(`${this.ch.id}: no path ${r} in ${this.sc.set}`); return new Route(p); } return new Route(r.map(q => (Array.isArray(q) && q.length === 2 ? q : this.pos(q)))); }
  who(id) {
    if (!id) return null; if (id instanceof Person) return id;
    if (this.cast[id]) return this.cast[id];
    if (this.me && (this.me.role === id || this.me.model === id)) return this.me;
    for (const k in this.cast) if (this.cast[k].role === id && !this.cast[k].extra) return this.cast[k];
    return null;
  }
  // The person with this id; throws if absent.
  a(id) { const p = this.who(id); if (!p) throw new Error(`${this.ch.id}/${this.sc.id}: nobody called ${id}`); return p; }
  add(id, at, anim = 'idle', o = {}) { const model = o.model || id; return (this.cast[id] = new Person(this, id, model, this.pos(at), anim, o)); }
  prop(id, model, at, o = {}) { this.props[id]?.remove(); return (this.props[id] = new Thing(this, id, model, this.pos(at), o)); }
  p(id) { const p = this.props[id]; if (!p) throw new Error(`${this.ch.id}/${this.sc.id}: no prop ${id}`); return p; }
  drop(id) { this.props[id]?.remove(); this.cast[id]?.remove(); }
  tag(t, on = true) { if (on) this.tags.add(t); else this.tags.delete(t); }

  // ------------------------------------------------------------ time
  wait(sec) { return sec; }
  *till(fn, max = 1e9) { let t = 0; while (!fn() && t < max && !this.ff) { t += this.dt; yield; } return !!fn(); }
  // Runs a generator alongside the scene. Background tasks are finished instantly when skipping, unless `keep`.
  spawn(gen, keep = false) { const t = new Task(gen, this); t.keep = keep; if (this.ff && !keep) { let n = 0; while (!t.done && n++ < 500) t.run(this.dt); return t; } this.tasks.push(t); t.run(0); return t; }
  all(...gens) { return gens.map(g => (isGen(g) ? this.spawn(g) : g)); }
  after(sec, fn) { const g = this; return this.spawn((function* () { yield sec; const r = fn(g); if (isGen(r)) yield r; })()); }
  // Calls fn(dt, g) every step until the returned function is called.
  tick(fn) { this.each.push(fn); return () => { const i = this.each.indexOf(fn); if (i >= 0) this.each.splice(i, 1); }; }
  // Calls fn(u) with u going 0..1 over `sec`. Yield the result to wait.
  over(sec, fn, ease = 'inOut') {
    const t = { t: 0, sec: Math.max(sec, 1e-3), fn, ease: EASE[ease] || EASE.inOut, done: false };
    if (this.ff || sec <= 0) { fn(1); t.done = true; return t; }
    fn(0); this.tweens.push(t); return t;
  }
  tween(obj, to, sec = 1, ease = 'inOut') { const from = {}; for (const k in to) from[k] = obj[k]; return this.over(sec, u => { for (const k in to) obj[k] = lerp(from[k], to[k], u); }, ease); }

  // ------------------------------------------------------------ presentation
  goal(text = '') { if (text !== this.hud.goal) { this.hud.goal = text; if (text) this.emit('goal', text); } }
  hint(text = '') { this.hud.hint = text; }
  count(text = '') { this.hud.count = text; }
  meter(label, v, kind) { this.hud.meter = label ? { label, v: clamp(v, 0, 1), kind } : null; }
  toast(text, kind = '') { this.emit('toast', { text, kind }); }
  banner(title, sub = '', kicker = '') { this.emit('banner', { title, sub, kicker }); }
  sfx(name, v = 1, r = 1) { this.emit('sfx', { n: name, v, r }); }
  // A continuous sound (engine, roll, wind...) at level 0..1.
  loop(name, v = 0, r = 1) { if (v > 0) this.loops[name] = { v, r }; else delete this.loops[name]; }
  setMusic(n) { this.music = n; this.emit('music', n); }
  setAmb(n) { this.amb = n; }
  setLook(n) { this.look = n; this.emit('look', n); }
  // Changes the interior lighting preset (INSIDE in gfx/looks.js) or overrides fields of it.
  setInside(n) { this.inside = n; }
  shake(k = 0.4) { this.emit('shake', k); }
  flash(k = 0.5) { this.emit('flash', k); }
  slow(sec = T.slowMoSec, k = T.slowMoScale) { this.emit('slow', { sec, k }); }
  freeze(ms = T.hitStopMs) { this.emit('freeze', ms / 1000); }
  rumble(k = 0.4, ms = 80) { this.emit('rumble', { k, ms }); }
  // A puff of particles: dust, splash, spark, smoke, glass, paper, glint, ash, milk, coffee, paint, confetti, firework, bubbles, earth, leaves, petals, breath.
  burst(kind, at, o = {}) { if (this.ff) return; const air = Array.isArray(at) && at.length === 3, p = air ? { x: at[0], y: at[1], z: at[2] } : this.pos(at); this.emit('burst', { kind, x: p.x, y: p.y + (o.dy ?? (air ? 0 : 0.2)), z: p.z, n: o.n || 14, s: o.s || 1 }); }
  // A lasting effect: fire, bonfire, blaze (a burning car), torch, smoke, steam, motes, mist, ash, glow, shaft, light. `null` removes it.
  // For burst() and effect() a three-number array is a point [x, y, z], as g.up() returns.
  effect(id, kind, at, o = {}) { if (!kind) { delete this.fx[id]; return null; } const p = Array.isArray(at) && at.length === 3 ? { x: at[0], y: at[1], z: at[2], ry: 0 } : this.pos(at); return (this.fx[id] = { k: kind, p: [p.x, p.y + (o.dy || 0), p.z], ry: p.ry, ...o }); }
  // Sends a named event to the scene's graphics module. Keep lasting state in g.vars so that it survives a resume.
  cue(name, data) { this.emit('cue', { name, data }); }
  fade(to = 1, sec = 0.6) { return this.tween(this, { fadeV: to }, sec, 'linear'); }
  // Sets the camera. See the contract for the forms; null returns to automatic.
  camera(c) {
    if (typeof c === 'string') { const n = c; c = this.camNamed(n); if (!c) throw new Error(`${this.ch.id}/${this.sc.id}: no camera ${n}`); }
    this.cam = c || null; this.camN = (this.camN || 0) + 1; this.shot = null; }
  camNamed(n) { return this.sc.cams?.[n] || this.x.cams?.[n] || null; }
  // A point in the air for cameras and effects: g.up('desk', 0.5, 1.6, 2) is 0.5 to the left of, 1.6 above and 2 ahead of 'desk'.
  up(at, dx = 0, dy = 0, dz = 0) { const p = this.pos(at), c = Math.cos(p.ry), s = Math.sin(p.ry); return [p.x + dx * c + dz * s, p.y + dy, p.z - dx * s + dz * c]; }
  // Frames people or places: g.frame('close', 'walter'), g.frame('two', 'me', 'walter'), g.frame('wide').
  frame(shot, ...args) { this.shot = shot ? { shot, args, n: ++this.shotN } : null; }
  // How the people in shot are lit: free-form settings read by the renderer, false for none, null for the default.
  light(o) { this.lighting = o ?? null; return this; }

  // ------------------------------------------------------------ scoring and mellow
  award(n) { if (!this.ff) this.score = Math.max(0, Math.min(20000, Math.round(this.score + n))); }
  chill(d) { if (!this.ff) this.mellow = clamp(this.mellow + d, 0, 1); }
  get ease() { return (this.assist ? T.assistWindowMul : 1) + Math.min(T.assistMax, this.fails * T.assistEasePerFail); }
  get window() { return this.ease * (this.mellow < T.mellowLow ? T.rattleWindowMul : this.mellow > 0.85 ? T.calmWindowMul : 1); }
  // Records how well a timed action went: 2 perfect, 1 good, 0 missed.
  judge(q, label) {
    if (this.ff) return q;
    if (q === 2) { this.stats.perfect++; this.award(T.scorePerfect); this.chill(T.mellowPerfect); this.sfx('perfect', 0.8, this.stats.perfect); }
    else if (q === 1) { this.stats.good++; this.award(T.scoreGood); this.chill(T.mellowGood); this.sfx('hit', 0.7, this.stats.good); }
    else { this.stats.miss++; this.chill(-T.mellowMiss); this.sfx('miss', 0.6); }
    this.emit('judge', { q, label: label || ['Off', 'Nice', 'Right on'][q] });
    return q;
  }

  // ------------------------------------------------------------ speech
  block(id) {
    if (Array.isArray(id)) return id;
    const b = this.ch.blocks[id]; if (!b) throw new Error(`${this.ch.id}: no block #${id}`); return b;
  }
  length(l) { const d = this.h.dur?.(l) || 0; return d > 0 ? d : Math.max(T.readMinSec, 0.4 + l.text.length / T.readCharsPerSec); }
  speak(l, bg = false) {
    const who = this.who(l.who) || this.who(l.role);
    const s = { line: l, who, t: 0, dur: this.length(l), bg, name: this.sc.names?.[l.who] ?? (who?.name || nameOf(l.role)) };
    if (s.who && (l.fx === 'phone' || l.fx === 'tv' || l.fx === 'radio' || l.fx === 'tape') && !this.sc.onscreen?.includes(l.who)) s.who = null;
    this.heard.push({ who: s.name, text: l.text }); if (this.heard.length > 300) this.heard.shift();
    this.emit('line', s); return s;
  }
  hush() { if (this.dlg || this.bg) this.emit('hush'); for (const e of this.bgQ) if (e.end) e.end.done = true; this.dlg = null; this.bg = null; this.bgQ = []; this.cueS = null; }

  // Plays a block of the script as a conversation. Returns the grades of its timed lines.
  // o: { <cue>: fn(g), cams: {name: cam}, keepCam, free (no camera cuts), reframe: false (cameras exactly as written) }
  *talk(id, o = {}) {
    const B = this.block(id), grades = [];
    const run = function* (g, e) {
      if (e.k === 'do') { const f = o[e.id] || o.cues?.[e.id]; if (!f) throw new Error(`${g.ch.id}: no cue @${e.id} for #${id}`); const r = f(g); if (isGen(r)) yield r; else if (r && typeof r === 'object' && 'done' in r && !Array.isArray(r)) yield r; }
      else if (e.k === 'cam') {
        if (e.shot === 'cam') { const c = o.cams?.[e.args[0]] || g.camNamed(e.args[0]); if (!c) throw new Error(`${g.ch.id}: no camera ${e.args[0]}`); g.camera(c); }
        else if (e.shot === 'auto') { g.camera(null); } else if (e.shot === 'hold') g.holdShot = true; else { g.holdShot = false; g.frame(e.shot, ...e.args); }
      }
    };
    if (this.ff) { for (const e of B) { if (e.k === 'do' || e.k === 'cam') yield run(this, e); if (e.how === 'cut' || e.how === 'cue') grades.push(1); } this.endTalk(o); return grades; }
    this.quiet(); this.emit('hush');
    const was = this.ctl; this.ctl = 'talk'; this.talking = { id, o }; this.skipTalk = false; this.holdShot = false;
    let carry = null;
    for (let i = 0; i < B.length; i++) {
      const e = B[i];
      if (this.skipTalk || this.ff) { if (e.k === 'do' || e.k === 'cam') { const f = this.ff; this.ff = true; yield run(this, e); this.settle(); this.ff = f; } continue; }
      if (e.k === 'beat') { if (this.dlg) this.dlg.over = true; let t = 0; while (t < e.sec && !this.skipTalk) { t += this.dt; if (this.inp.press && t > 0.3) break; yield; } continue; }
      if (e.k !== 'say') { yield run(this, e); continue; }
      // what follows decides how this line ends
      let j = i + 1; while (j < B.length && B[j].k === 'cam') j++;
      const nx = B[j]?.k === 'say' ? B[j] : null;
      // staging between two lines does not change the pause between them
      let m = j; while (m < B.length && (B[m].k === 'cam' || B[m].k === 'do')) m++;
      const after = B[m]?.k === 'say' ? B[m] : null;
      // whoever speaks next in this exchange, for eyelines
      this.talking.reply = null;
      for (let n = m; n < B.length; n++) if (B[n].k === 'say' && B[n].who !== e.who) { this.talking.reply = B[n]; break; }
      this.emit('ahead', B.slice(i + 1, i + 6).filter(x => x.k === 'say').slice(0, 2));
      if (e.how === 'cue' || (e.how === 'cut' && !carry)) {
        const q = yield this.cueLine(e, e.how === 'cut' ? 'cut' : 'cue'); grades.push(q);
        if (this.skipTalk) continue;
      }
      carry = null;
      const s = this.dlg = this.speak(e); s.free = !!o.free; s.next = nx;
      const cut = nx?.how === 'cut' && j === i + 1;
      if (cut) this.cueS = { kind: 'cut', line: nx, t: 0, at: s.dur * T.cutSweet, from: s.dur * T.cutFrom, live: false };
      let ended = false;
      while (!ended && !this.skipTalk) {
        yield; s.t += this.dt;
        if (cut) {
          const c = this.cueS; c.t = s.t; c.live = s.t >= c.from;
          if (this.inp.press && s.t > 0.2) {
            const q = c.live ? Math.max(1, grade(s.t - c.at, T.cutPerfectMs, T.cutGoodMs, this.window)) : 0;
            grades.push(this.judge(q, q === 2 ? 'Cut in!' : q ? 'Cut in' : 'Too soon')); carry = true; ended = true; break;
          }
          if (s.t > s.dur + T.cueLateMs / 1000 * 0.6) { grades.push(this.judge(this.assist ? 1 : 0, 'Missed the moment')); carry = true; ended = true; }
          continue;
        }
        if (this.inp.press && s.t * 1000 > T.dialogueMinMs) { s.skipped = true; break; }
        if (nx?.how === 'over' && j === i + 1 && s.t >= Math.max(0.3, s.dur - T.overlapSec)) { s.overlap = true; break; }
        if (s.t >= s.dur && !(this.h.busy?.(s) && s.t < s.dur + 1)) ended = true;
      }
      this.cueS = null;
      if (cut && carry) { s.cut = true; continue; }
      if (s.overlap || this.skipTalk) continue;
      s.over = true;
      if (s.skipped) { this.emit('hush'); continue; }
      if (!this.autoTalk && !this.quick) { s.waiting = true; while (!this.inp.press && !this.skipTalk) yield; s.waiting = false; continue; }
      const gap = !after ? T.lineGapSec : after.how === 'quick' || after.how === 'cue' ? T.quickGapSec : after.who === e.who ? T.sameSpeakerGapSec : T.lineGapSec;
      let t = 0; while (t < gap && !this.skipTalk) { t += this.dt; yield; if (this.inp.press) break; }
    }
    this.emit('hush'); this.ctl = was === 'talk' ? '' : was; this.endTalk(o);
    return grades;
  }
  endTalk(o) { this.dlg = null; this.cueS = null; this.talking = null; this.skipTalk = false; this.holdShot = false; if (!o.keepCam) { this.shot = null; } this.emit('talkEnd'); }
  // Waits for the player to land a line on the beat.
  *cueLine(l, kind) {
    if (this.dlg) this.dlg.over = true;
    const lead = T.cueLeadSec * (this.assist ? 1.3 : 1), c = this.cueS = { kind: 'cue', line: l, t: 0, at: lead, live: true, who: this.who(l.who) };
    this.emit('cueLine', c);
    let q = 0, label = 'Late';
    for (;;) {
      yield; c.t += this.dt;
      if (this.skipTalk) break;
      const err = c.t - c.at;
      if (this.inp.press && c.t > 0.12) {
        q = grade(err, T.cuePerfectMs, T.cueGoodMs, this.window);
        if (!q && this.assist) q = 1;
        label = q === 2 ? 'Nailed it' : q ? 'Good timing' : err < 0 ? 'Jumped the gun' : 'A beat late'; break;
      }
      if (err * 1000 > T.cueLateMs * (this.assist ? 2 : 1)) { if (this.assist) { q = 1; label = 'Easy does it'; } break; }
    }
    this.cueS = null;
    return this.skipTalk ? 1 : this.judge(q, label);
  }
  // Lines spoken over play without stopping it. Returns a task; yield it to wait.
  say(id, o = {}) {
    const B = this.block(id).filter(e => e.k === 'say' || e.k === 'beat' || e.k === 'do');
    const t = { done: false };
    if (this.ff) { for (const e of B) if (e.k === 'do') { const r = o[e.id]?.(this); if (isGen(r)) this.spawn(r); } t.done = true; return t; }
    if (o.now) { this.bgQ.forEach(e => { if (e.end) e.end.done = true; }); this.bgQ = []; if (this.bg) { this.bg = null; this.emit('hush'); } }
    else if (o.drop && (this.bg || this.bgQ.length)) { t.done = true; return t; }
    this.emit('ahead', B.filter(e => e.k === 'say').slice(0, 2));
    for (const e of B) this.bgQ.push(e.k === 'do' ? { k: 'do', fn: o[e.id] } : e);
    this.bgQ.push({ end: t });
    return t;
  }
  get speaking() { return !!(this.bg || this.bgQ.length); }
  stepBg(dt) {
    if (this.bg) {
      this.bg.t += dt;
      if (this.bg.t < this.bg.dur + (this.bg.line ? T.lineGapSec : 0)) return;
      this.bg = null;
    }
    while (this.bgQ.length && !this.bg) {
      const e = this.bgQ.shift();
      if (e.end) e.end.done = true;
      else if (e.k === 'beat') this.bg = { t: 0, dur: e.sec, line: null };
      else if (e.k === 'do') { const r = e.fn?.(this); if (isGen(r)) this.spawn(r); }
      else { this.bg = this.speak(e, true); this.emit('ahead', this.bgQ.filter(x => x.k === 'say').slice(0, 1)); }
    }
  }
  quiet() { for (const e of this.bgQ) if (e.end) e.end.done = true; this.bgQ = []; if (this.bg) { this.bg = null; this.emit('hush'); } }

  // Offers replies. Each option: 'block' (its first line is the reply) or { text, say, q, id }.
  // q grades the choice (2, 1, 0). Returns the index chosen. o: { sec, def, who, prompt }
  *choose(opts, o = {}) {
    const list = opts.map((c, i) => { const x = typeof c === 'string' ? { say: c } : { ...c }; if (!x.text) x.text = this.block(x.say).find(e => e.k === 'say').text; x.i = i; return x; });
    const n = this.pickN++, best = list.reduce((b, c) => ((c.q ?? 1) > (b.q ?? 1) ? c : b), list[0]).i;
    let pick = this.picks[n];
    if (!this.ff || pick === undefined || !list[pick]) {
      if (this.ff) pick = best;
      else {
        const was = this.ctl; this.ctl = 'choose';
        const a = this.ask = { list, t: 0, sec: o.sec && !this.assist ? o.sec * this.ease : 0, prompt: o.prompt || '', who: this.who(o.who), best, pick: -1 };
        while (a.pick < 0) {
          yield; a.t += this.dt;
          if (this.inp.pick !== undefined && this.inp.pick >= 0 && list[this.inp.pick] && a.t * 1000 > T.choiceGuardMs) a.pick = this.inp.pick;
          if (a.sec && a.t > a.sec) a.pick = o.def ?? best;
        }
        pick = a.pick; this.ask = null; this.ctl = was; this.sfx('ui');
      }
    }
    this.picks[n] = pick;
    const c = list[pick];
    if (c.q !== undefined) this.judge(c.q, c.label);
    if (c.say) yield this.talk(c.say, o.talk || {});
    return pick;
  }

  // A title shown along the lower edge. o: { sub, sec, say }
  *card(title, o = {}) {
    if (this.ff) return;
    const was = this.ctl; this.ctl = 'talk'; this.card_ = { title, sub: o.sub || '', kind: o.kind || '' }; this.emit('card', this.card_);
    if (o.say) { const t = this.say(o.say); yield 0.5; while (!t.done && !this.inp.press) yield; this.quiet(); }
    else { let t = 0; while (t < (o.sec || 2.6)) { t += this.dt; yield; if (this.inp.press && t > 0.5) break; } }
    this.card_ = null; this.ctl = was;
  }
  // Something to read at the side of the screen: a note, a fax, homework. o: { say, kind, art }
  *read(title, text, o = {}) {
    if (this.ff) return;
    const was = this.ctl; this.ctl = 'read'; this.doc_ = { title, text, kind: o.kind || 'paper', art: o.art || null }; this.sfx('paper');
    if (o.say) this.say(o.say, { now: true });
    let t = 0; while (!(this.inp.press && t > 0.5)) { t += this.dt; yield; if (o.sec && t > o.sec) break; }
    this.doc_ = null; this.quiet(); this.ctl = was; this.buf = 0;
  }

  // ------------------------------------------------------------ walking about
  // Moves the player from input for one step.
  steer(dt = this.dt, inp = this.inp, mul = 1) {
    const b = this.me.b, x = inp.x || 0, y = inp.y || 0, c = Math.cos(this.camYaw), s = Math.sin(this.camYaw);
    const max = (inp.run ? T.runMps : this.w.indoor ? T.indoorWalkMps : T.walkMps) * mul;
    b.move(this.w, (s * y - c * x), (c * y + s * x), max, dt);
    for (const id in this.cast) { const a = this.cast[id]; if (a.isMe || a.hidden || a.o.ghost || a.follow || a.animal) continue; const d = dist2(a.b, b); if (d < 0.5 && d > 1e-3 && Math.abs(a.b.y - b.y) < 1) { b.x += (b.x - a.b.x) / d * (0.5 - d); b.z += (b.z - a.b.z) / d * (0.5 - d); this.w.collide(b); } }
  }
  begin() { const me = this.me; me.ride = null; if (me.seated || me.walker) me.stand(); else if (this.w.blocked(me.b.x, me.b.z, 0.2)) me.b.place(this.w.free(me.b)); me.anim = 'idle'; this.free = true; this.ctl = 'walk'; this.idleT = 0; this.buf = 0; this.cam = this.cam?.keep ? this.cam : null; this.shot = null; }
  stopWalk() { this.free = false; this.ctl = ''; this.items = []; this.focus = null; this.me.b.vx = this.me.b.vz = this.me.b.speed = 0; this.hud.count = ''; this.way = null; }
  // Walk to a place.
  *go(at, goal = '', o = {}) {
    const p = this.pos(at), r = o.r || (this.w.indoor ? T.arriveM : T.arriveM * 1.8);
    if (this.ff) { this.me.ride = null; this.me.place(this.w.free(p), 'idle'); return; }
    this.begin(); this.goal(goal); this.items = [{ at: p, p, goal: true, label: '' }];
    while (dist2(this.me.b, p) > r && !(o.until && o.until())) { this.steer(this.dt, this.inp, o.mul); o.each?.(this.dt, this); this.idleT = this.me.moving ? 0 : this.idleT + this.dt; yield; }
    this.stopWalk(); this.goal(''); this.award(T.scoreStep / 2);
  }
  // Things to look at or use. item: { at, label, say, do, opt, r, id, again, when, take }
  // Ends when `need` required items are done (default all), or when o.until() holds.
  *explore(items, o = {}) {
    const list = items.map((it, i) => ({ ...it, i, p: this.pos(it.at), done: false }));
    const req = list.filter(i => !i.opt), need = o.need ?? req.length;
    const use = function* (g, it) {
      it.done = true; if (!it.opt) g.used = (g.used || 0) | (1 << (it.i % 16));
      if (!g.ff) { g.me.face(it.p); g.sfx(it.take ? 'take' : it.opt ? 'find' : 'use'); if (it.take) g.me.act('pick', 0.8); g.award(it.opt ? T.scoreFind : T.scoreStep / 2); if (it.opt) g.stats.found++; g.emit('use', it); }
      g.stopWalk();
      if (it.say) yield g.talk(it.say, it.talk || {});
      if (it.do) { const r = it.do(g, it); if (isGen(r)) yield r; }
      if (it.again) it.done = false;
    };
    let got = 0; this.used = 0;
    if (this.ff) { for (const it of req.slice(0, need)) { this.me.ride = null; this.me.place(this.w.free(this.rel(it.p, 0, 0.9)), 'idle'); yield use(this, it); } return; }
    const open = () => list.filter(i => !i.done && (!i.when || i.when(this)));
    const enter = () => { this.begin(); this.goal(o.goal || ''); this.items = open(); };
    enter();
    while ((got < need || o.until) && !(o.until && o.until())) {
      this.items = open(); if (!this.items.length && !o.until) break;
      this.hud.count = need > 1 ? `${got} / ${need}` : '';
      this.steer(); o.each?.(this.dt, this); this.idleT = this.me.moving ? 0 : this.idleT + this.dt;
      let best = null, bd = 1e9; const b = this.me.b, R = this.w.indoor ? T.reachM : T.reachOutdoorM;
      for (const it of this.items) {
        if (typeof it.at === 'string' && it.at[0] === '$' || it.at instanceof Person || it.at instanceof Thing) it.p = this.pos(it.at);
        const d = dist2(b, it.p); if (d > (it.r || R)) continue;
        const k = d + Math.abs(wrap(Math.atan2(it.p.x - b.x, it.p.z - b.z) - b.ry)) * 0.4 + (it.opt ? 0.3 : 0);
        if (k < bd) { bd = k; best = it; }
      }
      this.focus = best;
      const shared = this.shared && this.items.find(i => !i.opt && this.shared & (1 << (i.i % 16)));
      if ((best && this.buf > 0) || shared) {
        const it = best && this.buf > 0 ? best : shared; this.buf = 0;
        yield use(this, it); if (!it.opt) got++;
        if (got >= need && !o.until) break;
        if (o.until && o.until()) break;
        enter();
      }
      yield;
    }
    this.shared = 0; this.stopWalk(); this.goal('');
  }
  // One thing to use.
  *use(at, label, o = {}) { yield this.explore([{ at, label, ...o }], { goal: o.goal || label }); }

  // ------------------------------------------------------------ set pieces
  // Runs a custom game until update() returns something other than undefined.
  // def: { kind, mode: 'walk'|'move'|'tap'|'hold'|'drag'|'drive'|'none', buttons: {act, alt}, goal, hint,
  //        start(g), update(dt, inp, g), auto(g) -> inp, end(g, result), skip: result | fn(g), cam, hud }
  *play(def) {
    const G = this.game = def; def.t = 0; def.g = this; def.o ||= {};
    this.ctl = def.mode || 'move'; this.hud.buttons = def.buttons || null; if (def.goal) this.goal(def.goal); if (def.hint) this.hint(def.hint);
    const cam0 = this.cam; if (def.cam) this.camera(def.cam);
    def.start?.(this);
    let r;
    if (this.ff) r = typeof def.skip === 'function' ? def.skip(this) : def.skip ?? true;
    else {
      this.emit('game', def);
      for (;;) {
        yield; def.t += this.dt;
        r = def.update(this.dt, this.inp, this);
        if (r !== undefined && r !== null && r !== false) break;
        if (this.mode !== 'play') { while (this.mode !== 'play') yield; }
      }
    }
    def.end?.(this, r);
    if (def.cam && this.cam === def.cam) this.camera(cam0);
    this.clearGame();
    if (!this.ff) { this.award(def.points ?? T.scoreStep); this.emit('gameEnd', def); }
    return r;
  }
  clearGame() { this.game = null; this.ctl = ''; Object.assign(this.hud, { goal: '', count: '', meter: null, track: null, timer: null, hint: '', panel: null, speed: null, buttons: null, prompt: '', marks: null }); this.loops = {}; this.buf = 0; }

  // Built-in games; see games.js.
  timing(o) { return this.play(games.timing(o)); }
  rhythm(o) { return this.play(games.rhythm(o)); }
  charge(o) { return this.play(games.charge(o)); }
  balance(o) { return this.play(games.balance(o)); }
  mash(o) { return this.play(games.mash(o)); }
  dodge(o) { return this.play(games.dodge(o)); }
  abide(o) { return this.play(games.abide(o)); }
  mix(o) { return this.play(games.mix(o)); }
  scrub(o) { return this.play(games.scrub(o)); }
  drive(o) { return this.play(games.drive(o)); }
  press(label, o = {}) { return this.play(games.press(label, o)); }
  bowl(o = {}) { if (!Director.bowl) throw new Error('Bowling is not installed'); return Director.bowl(this, o); }
}
