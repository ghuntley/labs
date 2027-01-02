// A character in the simulation. The view mirrors these fields.
import { who, MOVES } from './ids.js';
import { TUNE, sizeScale } from './tuning.js';
import { clamp, damp, flatDist, dist, toward, turnToward, angle, yawTo, offset } from './math.js';

let serial = 0;
export const moveInfo = (name, extra) => extra?.[name] || MOVES[name] || { dur: 1, loop: false, hold: false, upper: false, hits: [0.4], missing: true };

// Where a rider sits on a mount, in the mount's frame [right, up, forward].
export function seatOf(m, seat) {
  const h = m.height, custom = m.data.seats?.[seat];
  if (custom) return custom;
  if (m.rig === 'quad') return seat === 'saddle2' ? [0, h * 0.72, -h * 0.22] : [0, h * 0.72, 0];
  if (seat === 'shoulder_l') return [-h * 0.16, h * 0.8, 0];
  if (seat === 'shoulder_r') return [h * 0.16, h * 0.8, 0];
  if (seat === 'head') return [0, h, 0];
  if (seat === 'carry') return [0, h * 0.45, h * 0.22];
  return [0, h * 0.7, -h * 0.12];
}

export class Actor {
  constructor(g, id, ref, o = {}) {
    const w = who(ref);
    if (!w.known) g.warn(`unknown character ${ref}`);
    Object.assign(this, {
      g, id, uid: ++serial, char: w.id, look: w.look, rig: w.def.rig, name: o.name || w.def.name, seed: o.seed ?? serial,
      pos: [0, 0, 0], vel: [0, 0, 0], yaw: 0, pitch: 0, roll: 0, grounded: true, surface: 'grass',
      mode: o.mode || 'ground',            // ground | fly | fixed
      visible: o.visible ?? true, solid: o.solid ?? true, team: o.team || 'none',
      hp: o.hp || 100, maxHp: o.hp || 100, hpFloor: 0, alive: true,
      pose: o.pose || 'idle',              // looping base move
      move: null, moveSeq: 0,              // one-shot { name, t, dur, speed, hold, upper, loop, seq, fade }
      gaze: null, face: o.face || 'neutral', faceW: 1, mouth: 0, line: null,
      held: { ...(o.held || {}) }, fx: { ...(o.fx || {}) },
      speed: 0, dir: [0, 0, 1], crouch: false, timeScale: 1, size: o.size || 1,
      route: null, trip: null, facing: null, leader: null, mount: null, driver: null,
      data: o.data || {}, warped: 0, gone: false, fixedHeight: o.height,
    });
    this.measure();
  }
  measure() {
    const w = who(`${this.char}:${this.look}`);
    this.height = (this.fixedHeight || w.height) * this.size;
    this.k = sizeScale(this.height);
    this.radius = this.data.radius || clamp(this.height * (this.rig === 'quad' ? 0.3 : 0.18), 0.08, 6);
  }
  get eye() {
    const h = this.height, p = this.pose, seat = this.data.seat;
    if (this.rig === 'quad') { const low = /^(lie|sleep|knocked_out|writhe)/.test(p); return offset(this.pos, this.yaw, 0, h * (low ? 0.3 : 0.9), h * 0.55); }
    if (this.rig === 'custom') return offset(this.pos, this.yaw, 0, h * (this.data.eye ?? 0.75), h * (this.data.eyeFwd ?? 0.2));
    if (/^(lie|sleep)/.test(p)) return offset(this.pos, this.yaw, 0, (seat ?? 0) + h * 0.1, -h * 0.4);
    if (p === 'knocked_out') return offset(this.pos, this.yaw, 0, h * 0.1, -h * 0.4);
    if (this.mount) return [this.pos[0], this.pos[1] + h * (p.startsWith('ride') && p !== 'ride_shoulder' ? 0.45 : 0.9), this.pos[2]];
    let y = h * 0.92;
    if (p === 'sit_floor') y = (seat ?? 0) + h * 0.45;
    else if (p.startsWith('sit')) y = (seat ?? Math.min(0.48, h * 0.27)) + h * 0.44;
    else if (/^(kneel|cower|crouch)/.test(p) || this.crouch) y = h * 0.64;
    return [this.pos[0], this.pos[1] + y, this.pos[2]];
  }
  get chest() { const e = this.eye; return [e[0], Math.max(this.pos[1] + this.height * 0.1, e[1] - this.height * 0.22), e[2]]; }
  at(r, u, f) { return offset(this.pos, this.yaw, r, u, f); }
  distTo(t) { return flatDist(this.pos, this.g.locate(t).pos); }

  place(t, yaw) {
    const w = this.g.locate(t); this.pos = [...w.pos]; this.vel = [0, 0, 0];
    if (yaw !== undefined) this.yaw = yaw; else if (w.yaw !== undefined) this.yaw = w.yaw;
    if (this.mode === 'ground' && this.g.world.terrain) { const gr = this.g.world.ground(this.pos[0], this.pos[1], this.pos[2], 1); if (gr) this.pos[1] = gr.y; }
    this.halt(); this.facing = null; this.warped++; return this;
  }
  halt() { const t = this.trip; this.trip = this.route = null; this.speed = 0; t?.done?.(false); return this; }
  // go(target | [targets], { speed, run, near, direct, face, timeout })
  go(t, o = {}) {
    this.halt(); this.leader = null; this.facing = null;
    const many = Array.isArray(t) && (Array.isArray(t[0]) || typeof t[0] === 'string');
    const pts = (many ? t : [t]).map(p => this.g.locate(p)), direct = !!o.direct || this.mode !== 'ground';
    const route = []; let from = this.pos;
    for (const p of pts) { route.push(...(direct ? [[...p.pos]] : this.g.world.path(from, p.pos, this.radius))); from = p.pos; }
    const speed = o.speed || (o.run ? TUNE.runMps : TUNE.walkMps) * this.k;
    return this.g.promise(done => { this.route = route; this.trip = { speed, near: o.near ?? 0.12 * Math.max(1, this.k), yaw: o.face ?? pts.at(-1).yaw, done, direct, t: 0, max: o.timeout || 60 }; });
  }
  walk(t, o) { return this.go(t, o); }
  run(t, o = {}) { return this.go(t, { ...o, run: true }); }
  follow(leader, o = {}) { this.halt(); this.leader = leader ? { a: this.g.actor(leader), gap: o.gap || TUNE.followGapM, speed: o.speed || TUNE.runMps * 1.15, t: 0, side: o.side || 0 } : null; return this; }
  turn(t, now = false) {
    if (t === null) { this.facing = null; return this; }
    const y = typeof t === 'number' ? t : yawTo(this.pos, this.g.locate(t).pos);
    if (now) { this.yaw = y; this.facing = null; } else this.facing = typeof t === 'number' || Array.isArray(t) ? y : t;
    return this;
  }
  lookAt(t) { this.gaze = t == null ? null : (typeof t === 'string' && this.g.actor(t)) || (t instanceof Actor ? t : [...this.g.locate(t).pos]); return this; }
  gazePoint() { return this.gaze instanceof Actor ? this.gaze.eye : this.gaze; }
  idle(pose) { if (pose && this.g.moveInfo(pose).missing) this.g.warn(`unknown move ${pose}`); this.pose = pose || 'idle'; return this; }
  emote(face, w = 1) { this.face = face || 'neutral'; this.faceW = w; return this; }
  hold(prop, socket = 'hand_r') { if (prop) this.held[socket] = prop; else delete this.held[socket]; return this; }
  effect(name, v = 1) { if (v) this.fx[name] = v; else delete this.fx[name]; return this; }
  show(v = true) { this.visible = v; return this; }
  wear(ref) {
    const w = who(ref.includes(':') ? ref : `${this.char}:${ref}`);
    if (!w.known) this.g.warn(`unknown character ${ref}`);
    this.char = w.id; this.look = w.look; this.rig = w.def.rig; this.measure(); return this;
  }
  resize(s) { this.size = s; this.measure(); return this; }
  // Sit on another actor or a prop. seat: saddle | saddle2 | shoulder_l | shoulder_r | head | carry | back, or [r,u,f].
  ride(on, seat = 'saddle', o = {}) {
    const m = this.g.actor(on) || this.g.thing(on); this.halt(); this.leader = null;
    this.mount = { on: m, seat, prev: this.mode, yaw: o.yaw || 0 };
    this.mode = 'fixed'; this.pose = o.pose || (m instanceof Actor ? (m.rig === 'quad' ? 'ride' : seat === 'carry' ? 'carried' : Array.isArray(seat) || /shoulder|head/.test(seat) ? 'ride_shoulder' : 'ride') : 'sit');
    this.stick(); return this;
  }
  dismount(to) {
    if (!this.mount) return this; const m = this.mount.on; this.mode = this.mount.prev === 'fixed' ? 'ground' : this.mount.prev; this.mount = null; this.pose = 'idle';
    const p = to ? this.g.locate(to).pos : offset(m.pos, m.yaw || 0, (m.radius || 1) + 0.6, 0, 0);
    this.pos = [p[0], this.g.world.ground(p[0], p[1] + 1, p[2])?.y ?? p[1], p[2]]; return this;
  }
  stick() {
    const { on, seat, yaw } = this.mount, s = Array.isArray(seat) ? seat : on instanceof Actor ? seatOf(on, seat) : on.seats?.[seat] || [0, on.size3[1], 0];
    this.pos = offset(on.pos, on.yaw || 0, ...s); this.yaw = (on.yaw || 0) + yaw; this.speed = on.speed || 0;
  }
  // One-shot move. o: { speed, dur, hold, upper, loop, fade, from, hitAt (share of the move at which contact lands) }
  play(name, o = {}) {
    const m = this.g.moveInfo(name), speed = o.dur ? m.dur / o.dur : o.speed || 1;
    this.move?.done?.(false);
    const mv = this.move = { name, t: o.from || 0, dur: m.dur, speed, hold: o.hold ?? m.hold, loop: o.loop ?? false, upper: o.upper ?? m.upper, fade: o.fade ?? 0.15, hitAt: o.hitAt, seq: ++this.moveSeq, hits: m.hits, done: null, ended: false };
    if (mv.loop) return this.g.promise(r => r(true));
    return this.g.promise(done => { mv.done = done; });
  }
  stopMove() { this.move?.done?.(false); this.move = null; return this; }
  remove() {
    this.halt(); this.stopMove(); this.gone = true;
    for (const a of this.g.actors.values()) if (a.mount?.on === this) a.dismount();
    if (this.g.actors.get(this.id) === this) this.g.actors.delete(this.id);
    if (this.g.player === this) this.g.player = null;
    this.g.emitEvent('despawn', { actor: this });
  }

  update(dt) {
    dt *= this.timeScale;
    const m = this.move;
    if (m && !m.ended) {
      m.t += dt * m.speed;
      if (m.t >= m.dur) {
        if (m.loop) m.t %= m.dur;
        else { m.ended = true; m.t = m.dur; const d = m.done; m.done = null; if (!m.hold) this.move = null; d?.(true); }
      }
    }
    this.mouth = this.line ? this.g.mouthOf(this) : damp(this.mouth, 0, 20, dt);
    if (this.mount) { this.stick(); return; }
    if (this.driver && this.driver(this, dt) !== false) return;
    this.travel(dt);
  }
  travel(dt) {
    const g = this.g, L = this.leader;
    if (L) {
      if (L.a.gone) this.leader = null;
      else {
        L.t -= dt; const d = flatDist(this.pos, L.a.pos);
        if (d > TUNE.followSnapM) { const keep = this.leader; this.place(L.a.at(1, 0, -1.5)); this.leader = keep; }
        else if (d > L.gap + 0.7 && L.t <= 0) {
          L.t = 0.4; const goal = L.side ? L.a.at(L.side, 0, -0.5) : L.a.pos;
          this.route = g.world.path(this.pos, goal, this.radius);
          this.trip = { speed: d > 6 ? L.speed : clamp(L.a.speed * 1.1, TUNE.walkMps, L.speed), near: L.side ? 0.4 : L.gap, t: 0, max: 2, soft: true };
        }
      }
    }
    const T = this.trip;
    if (T && this.route) {
      T.t += dt; const p = this.route[0], last = this.route.length === 1, d = this.mode === 'ground' ? flatDist(this.pos, p) : dist(this.pos, p);
      if (d <= (last ? T.near : 0.4 * Math.max(1, this.k)) || T.t > T.max) {
        if (!last && T.t <= T.max) this.route.shift();
        else { if (T.t > T.max && !T.soft) this.pos = [...this.route.at(-1)]; this.trip = this.route = null; if (T.yaw !== undefined) this.facing = T.yaw; T.done?.(true); }
      } else {
        const want = last ? Math.min(T.speed, Math.max(0.8 * this.k, d * 3)) : T.speed, y = yawTo(this.pos, p);
        if (flatDist(this.pos, p) > 0.05) this.yaw = turnToward(this.yaw, y, TUNE.npcTurnRadps * dt);
        this.speed = toward(this.speed, want, (T.speed / TUNE.npcAccelSec) * dt);
        const s = Math.min(d, this.speed * dt) / d;
        this.pos[0] += (p[0] - this.pos[0]) * s; this.pos[2] += (p[2] - this.pos[2]) * s;
        if (T.direct) this.pos[1] += (p[1] - this.pos[1]) * s;
        this.dir = [Math.sin(y), 0, Math.cos(y)]; this.vel = [this.dir[0] * this.speed, 0, this.dir[2] * this.speed];
      }
    }
    if (!this.trip) {
      if (this.speed) { this.speed = toward(this.speed, 0, 20 * this.k * dt); this.vel = [0, this.vel[1], 0]; }
      if (this.facing !== null) {
        const fixed = typeof this.facing === 'number', y = fixed ? this.facing : yawTo(this.pos, g.locate(this.facing).pos);
        this.yaw = turnToward(this.yaw, y, 6 * dt); if (fixed && Math.abs(angle(y - this.yaw)) < 1e-3) this.facing = null;
      }
    }
    if (this.mode === 'ground' && !this.trip?.direct) this.settle(dt);
  }
  settle(dt) {
    const gr = this.g.world.ground(this.pos[0], this.pos[1], this.pos[2], TUNE.stepUpM);
    if (gr && this.pos[1] - gr.y < 0.35 && this.vel[1] <= 0) { this.pos[1] = gr.y; this.vel[1] = 0; this.grounded = true; this.surface = gr.surface; }
    else { this.grounded = false; this.vel[1] -= TUNE.gravityMps2 * dt; this.pos[1] += this.vel[1] * dt; if (gr && this.pos[1] <= gr.y) { this.pos[1] = gr.y; this.vel[1] = 0; this.grounded = true; } }
  }
}
