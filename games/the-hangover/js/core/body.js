// Everything that stands or moves in a scene: people, creatures, vehicles and loose things.
import { PEOPLE, CLIPS, CREATURES, VEHICLES, MODEL_SIZE } from './catalog.js';
import { TUNE } from './tuning.js';
import { toward, turnToward, wrapAngle, headingTo, flat, offset, follow, clamp } from './math.js';

let serial = 0;

class Placed {
  constructor(g, id) { this.g = g; this.id = id; this.uid = ++serial; this.pos = [0, 0, 0]; this.heading = 0; this.pitch = 0; this.roll = 0; this.visible = true; this.data = {}; this.jumps = 0; this.gone = false; this.ride = null; }
  at(right = 0, up = 0, fwd = 0) { return offset(this.pos, this.heading, right, up, fwd); }
  distTo(t) { return flat(this.pos, this.g.where(t).pos); }
  place(t, heading) {
    const w = this.g.dest(this, t); this.pos = [w.pos[0], w.pos[1], w.pos[2]];
    const h = heading ?? w.heading; if (h !== undefined) this.heading = h;
    this.jumps++; this.halt?.(); return this;
  }
  show(v = true) { this.visible = v; return this; }
  hide() { return this.show(false); }
  // Glide to a target, ignoring collision.
  glide(t, sec = 1, o = {}) {
    const w = this.g.dest(this, t), p0 = [...this.pos], p1 = [...w.pos], h0 = this.heading, h1 = o.heading ?? w.heading ?? h0, dh = wrapAngle(h1 - h0);
    this.halt?.();
    return this.g.tween(sec, u => { for (let i = 0; i < 3; i++) this.pos[i] = p0[i] + (p1[i] - p0[i]) * u; this.pos[1] += (o.arc || 0) * 4 * u * (1 - u); this.heading = h0 + dh * u; }, o.ease).then(v => { this.settle?.(); return v; });
  }
  // Ride along with another body at a local offset [right, up, fwd].
  // With `socket` ('chest', 'R', ...) the view pins this body to that socket of the host's figure.
  mount(host, off = [0, 0, 0], turn = 0, socket = null) { this.halt?.(); this.ride = host ? { host: this.g.find(host), off, turn, socket } : null; if (this.ride) this.follow(); return this; }
  follow() { const r = this.ride; if (!r) return; if (r.host.gone) { this.ride = null; return; } this.pos = r.host.at(...r.off); this.heading = r.host.heading + r.turn; }
}

// A person or a creature.
export class Actor extends Placed {
  constructor(g, id, who, o = {}) {
    super(g, id);
    const [kind, look] = String(who).split(':');
    this.creature = CREATURES[kind] ? kind : null;
    if (!this.creature && !PEOPLE[kind]) g.warn(`unknown person ${who}`);
    const def = PEOPLE[kind] || PEOPLE.man;
    this.who = this.creature || (PEOPLE[kind] ? kind : 'man');
    this.look = o.look || look || (this.creature ? '' : def.looks[0]);
    if (!this.creature && !def.looks.includes(this.look)) g.warn(`unknown look ${who}`);
    this.name = o.name ?? (this.creature ? '' : def.name);
    this.height = this.creature ? CREATURES[kind].size[1] : def.height;
    this.radius = this.creature === 'tiger' ? 0.5 : TUNE.bodyRadiusM;
    this.seed = o.seed ?? this.uid;
    this.speed = 0; this.vel = [0, 0, 0]; this.ground = 'hard';
    this.fixed = !!o.fixed;            // no gravity or collision: seated, lying, carried
    this.solid = o.solid ?? !o.fixed;
    this.pose = o.pose || 'idle';      // looping clip
    this.gait = o.gait || '';          // walking style, e.g. 'walk_tired'
    this.act = null; this.acts = 0;    // one-shot clip
    this.gaze = null; this.facing = null;
    this.face = 'neutral'; this.faceW = 1;
    this.mouth = 0; this.line = null;
    this.hands = { ...(o.hands || {}) }; if (o.hold) this.hands.R = o.hold;
    this.marks = {}; for (const m of [].concat(o.marks || [])) this.marks[m] = 1;
    if (o.marks && !Array.isArray(o.marks)) this.marks = { ...o.marks };
    this.seat = o.seat ?? null;        // seat height for seated and lying poses
    this.path = null; this.trip = null; this.leader = null; this.drive = null;
    this.reach = {};                   // optional hand targets { L: [x,y,z], R: [x,y,z] }
    this.ik = {};                      // richer hand targets, see grip()
    this.data = { ...(o.data || {}) };
    if (o.visible === false) this.visible = false;
  }
  get eye() {
    const k = this.height / 1.8, p = this.pose;
    if (this.creature) return this.at(0, this.height * 0.8, this.creature === 'tiger' ? 0.9 : 0.1);
    if (p === 'lie' || p === 'lie_front' || p === 'lie_couch') return this.at(0, (this.seat ?? 0.5) + 0.2, -0.65 * k);
    if (p === 'down' || (this.act?.hold && this.act.done && /knock|fall|collapse|tackled|faint|lie/.test(this.act.clip))) return this.at(0, 0.25, -0.6 * k);
    if (p === 'sit_floor') return this.at(0, 0.8 * k);
    if (p.startsWith('sit')) return this.at(0, (this.seat ?? 0.45) + 0.78 * k);
    if (p === 'kneel' || p === 'cower' || p === 'crouch') return this.at(0, 1.15 * k);
    return this.at(0, this.height * 0.93);
  }
  get chest() { const e = this.eye; return [e[0], Math.max(this.pos[1] + 0.15, e[1] - this.height * 0.2), e[2]]; }

  // ---- movement
  halt() { const t = this.trip; this.trip = this.path = null; this.speed = 0; t?.done(false); return this; }
  stop() { this.leader = null; return this.halt(); }
  go(t, o = {}) {
    this.halt(); this.leader = null; this.facing = null;
    const list = Array.isArray(t) && (Array.isArray(t[0]) || typeof t[0] === 'string') ? t.map(p => this.g.where(p)) : [this.g.where(t)];
    const path = []; let from = this.pos;
    for (const w of list) { path.push(...(o.direct || this.fixed ? [[...w.pos]] : this.g.world.route(from, w.pos, this.radius))); from = w.pos; }
    const end = list[list.length - 1];
    if (this.g.skipping) { this.place([...end.pos], o.heading ?? end.heading); return this.g.now(true); }
    return this.g.promise(done => { this.path = path; this.trip = { speed: o.speed || (o.run ? TUNE.runMps : TUNE.walkMps), near: o.near ?? 0.12, heading: o.heading ?? end.heading, done, t: 0, limit: o.limit ?? 40 }; });
  }
  walk(t, o) { return this.go(t, o); }
  run(t, o = {}) { return this.go(t, { ...o, run: true }); }
  trail(leader, o = {}) { this.halt(); const a = leader && this.g.find(leader); this.leader = a ? { a, gap: o.gap ?? TUNE.followGapM, side: o.side ?? 0, wait: 0 } : null; return this; }
  turn(t, snap = false) {
    if (t === null) { this.facing = null; return this; }
    if (snap) { this.heading = typeof t === 'number' ? t : headingTo(this.pos, this.g.where(t).pos); this.facing = null; }
    else this.facing = typeof t === 'number' ? t : Array.isArray(t) || !this.g.where(t).body ? headingTo(this.pos, this.g.where(t).pos) : this.g.where(t).body;
    return this;
  }
  watch(t) { this.gaze = t == null ? null : this.g.where(t).body || [...this.g.where(t).pos]; return this; }
  gazePoint() { const q = this.gaze; return !q ? null : Array.isArray(q) ? q : q.gone ? null : q.eye || q.at(0, 1); }

  // ---- acting
  hold(item, hand = 'R') { if (item) this.hands[hand] = item; else delete this.hands[hand]; return this; }
  setPose(clip) { clip ||= 'idle'; this.g.clip(clip, this); this.pose = clip; if (this.act?.hold) this.act = null; return this; }
  emote(face, w = 1) { this.face = face || 'neutral'; this.faceW = w; return this; }
  mark(name, v = 1) { if (v) this.marks[name] = +v; else delete this.marks[name]; return this; }
  wear(look) { this.look = look; return this; }
  // Play a clip once. Resolves when it ends.
  play(clip, o = {}) {
    const m = this.g.clip(clip, this);
    this.act?.end?.(false);
    const a = this.act = { clip, t: o.from || 0, sec: m.sec, rate: o.sec ? m.sec / o.sec : o.rate || 1, hold: o.hold ?? m.hold, loop: o.loop ?? false, upper: o.upper ?? m.upper, n: ++this.acts, done: false, end: null };
    if (o.with) a.with = this.g.find(o.with, true);   // the partner or target of this action
    if (a.loop) return this.g.now(true);
    if (this.g.skipping) { a.t = a.sec; a.done = true; if (!a.hold) this.act = null; return this.g.now(true); }
    return this.g.promise(done => { a.end = done; });
  }
  rest() { this.act?.end?.(false); this.act = null; return this; }
  // Put a hand on something until released with grip(hand, null).
  // t: a world point, an actor or a thing. o: { part: 'shoulderL' | 'back' | 'wheel' | ..., off: [right, up, fwd], w, pose }
  grip(hand, t, o = {}) {
    if (t == null) { delete this.ik[hand]; return this; }
    const w = this.g.where(t);
    this.ik[hand] = { ...o, on: w.body || null, at: w.body ? null : [...w.pos] };
    return this;
  }
  // Sit on a seat whose floor point and heading are given.
  sit(t, o = {}) { this.leader = null; this.place(t, o.heading); this.fixed = true; this.solid = false; this.seat = o.seat ?? 0.45; return this.setPose(o.pose || 'sit'); }
  lie(t, o = {}) { return this.sit(t, { seat: 0.5, pose: 'lie', ...o }); }
  stand(t) { this.ride = null; this.fixed = false; this.solid = true; this.seat = null; this.act = null; this.pose = 'idle'; if (t) this.place(t); return this; }
  // Be carried by someone, as the baby is in a front carrier. carriedBy(null, at) sets down.
  carriedBy(host, at) {
    const old = this.ride?.socket && this.ride.host; if (old) old.mark('carrier', 0);
    if (!host) return this.stand(at);
    const h = this.g.find(host); this.fixed = true; this.solid = false; this.leader = null; this.seat = null;
    h.mark('carrier', 1); this.setPose(this.creature === 'baby' ? 'carried' : 'idle');
    const k = h.height / 1.8; return this.mount(h, [0, 0.95 * k, 0.28], 0, 'chest');
  }
  remove() { this.halt(); this.gone = true; this.g.drop(this); }

  update(dt) {
    const a = this.act;
    if (a && !a.done) {
      a.t += dt * a.rate;
      if (this.g.skipping && !a.loop) a.t = a.sec;
      if (a.t >= a.sec) {
        if (a.loop) a.t %= a.sec;
        else { a.t = a.sec; a.done = true; const e = a.end; a.end = null; if (!a.hold) this.act = null; e?.(true); }
      }
    }
    this.mouth = this.line ? this.g.mouthOf(this.line) : follow(this.mouth, 0, 18, dt);
    if (this.ride) { this.follow(); return; }
    if (this.drive && this.drive(this, dt) !== false) return;
    this.travel(dt);
  }
  travel(dt) {
    const g = this.g, L = this.leader;
    if (L) {
      if (L.a.gone) this.leader = null;
      else {
        const d = flat(this.pos, L.a.pos); L.wait -= dt;
        if (d > TUNE.followWarpM) this.place(g.world.free(L.a.at(L.side, 0, -L.gap)), L.a.heading);
        else if (d > L.gap + 0.7 && L.wait <= 0) {
          L.wait = 0.45;
          const goal = g.world.free(L.a.at(L.side, 0, -L.gap * 0.8));
          this.path = g.world.route(this.pos, goal, this.radius);
          this.trip = { speed: d > TUNE.followCatchUpM ? TUNE.runMps : clamp(L.a.speed * 1.15 + (d - L.gap) * 0.5, TUNE.walkMps, TUNE.runMps), near: 0.5, done() {}, t: 0, limit: 3, soft: true };
        }
      }
    }
    const T = this.trip;
    if (T && this.path) {
      T.t += dt;
      if (g.skipping && !T.soft) T.t = T.limit + 1;
      let p = this.path[0], d = flat(this.pos, p);
      while (this.path.length > 1 && d < 0.3) { this.path.shift(); p = this.path[0]; d = flat(this.pos, p); }
      const last = this.path.length === 1;
      if ((last && d <= T.near) || T.t > T.limit) {
        if (T.t > T.limit && !T.soft) this.pos = [...this.path[this.path.length - 1]];
        this.trip = this.path = null; if (T.heading !== undefined) this.facing = T.heading; T.done(true);
      } else {
        const want = last ? Math.min(T.speed, Math.max(0.7, d * 2.5)) : T.speed, h = headingTo(this.pos, p);
        this.heading = turnToward(this.heading, h, 9 * dt);
        this.speed = toward(this.speed, want, Math.max(6, T.speed * 4) * dt);
        const s = Math.min(d, this.speed * dt), ux = (p[0] - this.pos[0]) / d, uz = (p[2] - this.pos[2]) / d;
        this.pos[0] += ux * s; this.pos[2] += uz * s; if (this.fixed) this.pos[1] += (p[1] - this.pos[1]) * (s / d);
        this.vel = [ux * this.speed, 0, uz * this.speed];
      }
    }
    if (!this.trip) {
      if (this.speed) { this.speed = toward(this.speed, 0, 14 * dt); this.vel = [0, 0, 0]; }
      if (this.facing !== null && !this.fixed) {
        const h = typeof this.facing === 'number' ? this.facing : headingTo(this.pos, this.facing.pos);
        this.heading = g.skipping ? h : turnToward(this.heading, h, 6 * dt);
        if (typeof this.facing === 'number' && Math.abs(wrapAngle(h - this.heading)) < 1e-3) this.facing = null;
      }
    }
    if (!this.fixed) this.settle();
  }
  settle() { if (this.fixed || this.ride) return; const gr = this.g.world.ground(this.pos[0], this.pos[1], this.pos[2]); if (gr) { this.pos[1] = gr.y; this.ground = gr.kind; } }
}

// A vehicle or any other object the story moves.
export class Thing extends Placed {
  constructor(g, id, d = {}) {
    super(g, id);
    this.def = d;
    this.model = d.model || 'box';
    const v = VEHICLES[this.model];
    this.vehicle = !!v;
    this.size = d.size || v?.size || MODEL_SIZE[this.model] || [0.5, 0.5, 0.5];
    this.state = d.state ?? (v ? v.states[0] : '');
    this.open = d.open ?? 0;           // 0..1 for doors, lids, trunks
    this.solid = d.solid ?? !!v;
    this.temp = !!d.temp;
    this.visible = d.visible ?? true;
    // vehicle controls read by the view
    this.speed = 0; this.steer = 0; this.lights = !!d.lights; this.siren = !!d.siren; this.brake = false; this.doors = 0;
    this.data = { ...(d.data || {}) };
    this.home = null; this.col = null; this.drive = null;
  }
  get eye() { return this.at(0, this.size[1] * 0.6); }
  set(o) { Object.assign(this, o); this.sync(); return this; }
  place(t, h) { super.place(t, h); this.sync(); return this; }
  show(v = true) { this.visible = v; this.sync(); return this; }
  settle() { this.sync(); }
  sync() {
    const w = this.g.world; if (this.col) { w.remove(this.col); this.col = null; }
    if (this.solid && this.visible && !this.gone && !this.ride) this.col = w.add({ box: [this.pos[0], this.pos[1] + this.size[1] / 2, this.pos[2], ...this.size], turn: this.heading, tag: 'thing:' + this.id });
  }
  remember() { this.home = { pos: [...this.pos], heading: this.heading, pitch: this.pitch, roll: this.roll, state: this.state, open: this.open, visible: this.visible, lights: this.lights, siren: this.siren, solid: this.solid }; }
  reset() { Object.assign(this, this.home, { pos: [...this.home.pos], speed: 0, steer: 0, brake: false, doors: 0, ride: null, drive: null, data: { ...(this.def.data || {}) } }); this.jumps++; this.sync(); }
  // Animate numeric fields, e.g. thing.tween({ open: 1 }, 0.6).
  tween(o, sec = 0.6, ease) { const from = Object.fromEntries(Object.keys(o).map(k => [k, this[k]])); return this.g.tween(sec, u => { for (const k in o) this[k] = from[k] + (o[k] - from[k]) * u; }, ease); }
  // Seat an actor: 0 driver, 1 passenger, 2 and 3 rear.
  seat(actor, i = 0, pose) {
    const a = this.g.find(actor), s = (this.def.seats || VEHICLES[this.model]?.seats || [[0, 0.45, 0]])[i] || [0, 0.45, 0];
    if (a.creature === 'baby') { // always in a proper car seat
      a.fixed = true; a.solid = false; a.leader = null; a.seat = null; a.setPose(pose || 'idle');
      const id = 'carseat:' + a.id, seat = this.g.addThing(id, { model: 'car_seat', solid: false }); seat.mount(this, [s[0], s[1] - 0.08, s[2]]);
      return a.mount(this, [s[0], s[1] + 0.04, s[2] + 0.02]);
    }
    if (a.creature) { a.fixed = true; a.solid = false; a.leader = null; a.setPose(pose || (a.creature === 'tiger' ? 'sleep' : 'idle')); return a.mount(this, [0, s[1] - 0.1, s[2]], Math.PI / 2); }
    a.fixed = true; a.solid = false; a.seat = 0.3; a.leader = null; a.setPose(pose || (i === 0 ? 'sit_drive' : 'sit_ride'));
    return a.mount(this, [s[0], s[1] - 0.3, s[2]]);
  }
  // Put a seated actor on the ground beside their door.
  unseat(actor) {
    const a = this.g.find(actor), side = a.ride && a.ride.off[0] > 0 ? 1 : -1, f = a.ride?.off[2] || 0;
    this.g.things.get('carseat:' + a.id)?.remove();
    this.sync(); a.stand([...this.g.world.free(this.at(side * (this.size[0] / 2 + 0.5), 0, f)), this.heading]); return a;
  }
  // Drive along points at a steady pace. Scripted; the play module handles player driving.
  driveAlong(points, o = {}) {
    const pts = [[...this.pos], ...[].concat(Array.isArray(points[0]) || typeof points[0] === 'string' ? points : [points]).map(p => [...this.g.dest(this, p).pos])];
    const seg = []; let total = 0;
    for (let i = 1; i < pts.length; i++) { const l = flat(pts[i - 1], pts[i]); seg.push(l); total += l; }
    const top = o.speed || 10, sec = o.sec || Math.max(0.1, total / top);
    if (this.col) { this.g.world.remove(this.col); this.col = null; }
    const curve = o.ease || ((u) => { const a = o.rolling ? 0 : 0.2, b = o.through ? 0 : 0.25, v = 1 / (1 - a / 2 - b / 2); return u < a ? v * u * u / (2 * a) : u > 1 - b ? 1 - v * (1 - u) ** 2 / (2 * b) : v * (u - a / 2); });
    let prev = 0;
    return this.g.tween(sec, (u, raw) => {
      let s = curve(raw) * total; const moved = s - prev; prev = s;
      let i = 0; while (i < seg.length - 1 && s > seg[i]) s -= seg[i++];
      const A = pts[i], B = pts[i + 1], k = seg[i] ? clamp(s / seg[i]) : 1;
      this.pos = [A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k];
      if (seg[i] > 0.01) { const h = headingTo(A, B) + (o.reverse ? Math.PI : 0); this.heading = raw === 0 || this.g.skipping ? h : this.heading + wrapAngle(h - this.heading) * 0.2; }
      this.speed = (o.reverse ? -1 : 1) * moved / Math.max(1e-3, this.g.dt || TUNE.stepSec);
    }, 'linear').then(v => { if (!o.through) this.speed = 0; this.sync(); return v; });
  }
  remove() { this.gone = true; this.sync(); this.g.drop(this); }
  update(dt) { if (this.ride) this.follow(); else this.drive?.(this, dt); }
}

export function clipInfo(name, actor, extra) {
  if (actor?.creature) return extra?.[`${actor.creature}.${name}`] || (CREATURES[actor.creature].clips.includes(name) ? { sec: 1.5, loop: false, hold: false, upper: false, hit: 0.6 } : null);
  return extra?.[name] || CLIPS[name] || null;
}
