// A character in the simulation. Figures mirror these fields every frame.
import { CAST, BODIES, CLIPS } from './vocab.js';
import { T } from './tuning.js';
import { damp, dist2, turnTo, wrap, yawTo, local, approach, clamp } from './math.js';

export const clipMeta = (name, extra) => extra?.[name] || CLIPS[name] || { dur: 1, loop: false, hold: false, upper: false, hits: [0.4], missing: true };
let uid = 0;
// Eye height and forward reach, as fractions of height, in low poses.
const LOW = { kneel: [0.7, 0], cower: [0.52, 0.2], crawl: [0.35, 0.3] };
const PERCH = { ride: [0.45, 0], ride_gallop: [0.44, 0.15], broom_ride: [0.41, 0.17], carried: [0.45, 0] };

export class Actor {
  constructor(g, id, cast, o = {}) {
    const [base, costume] = String(cast).split(':');
    if (!CAST[base]) g.warn?.(`unknown character ${cast}`);
    this.cast = CAST[base] ? base : 'townsman';
    const def = CAST[this.cast], body = BODIES[def[2]];
    if (costume && !def[3].includes(costume)) g.warn?.(`unknown costume ${cast}`);
    this.g = g; this.id = id; this.uid = ++uid;
    this.costume = o.costume || costume || def[3][0];
    this.name = o.name || def[0]; this.body = def[2];
    this.scale = o.scale || 1;
    this.height = (o.height || def[1]) * this.scale;
    this.radius = o.radius || clamp(body.r * (def[2] === 'quad' || def[2] === 'small' ? this.height / (def[2] === 'quad' ? 1.45 : 1) : this.scale), 0.08, 3);
    this.frame = body.frame * this.scale * (def[2] === 'quad' ? clamp(this.height / 1.45, 0.4, 1.6) : def[2] === 'small' ? clamp(this.height / 1, 0.6, 1.2) : 1);
    this.seed = o.seed ?? this.uid;
    this.pos = [0, 0, 0]; this.vel = [0, 0, 0]; this.yaw = 0; this.pitch = 0; this.roll = 0;
    this.grounded = true; this.surface = 'grass';
    this.mode = o.mode || 'ground';       // ground | fly | fixed
    this.visible = o.visible ?? true; this.solid = o.solid ?? true;
    this.team = o.team || 'neutral';
    this.hp = this.maxHp = o.hp || 100; this.alive = true; this.hpFloor = 0;
    // Read by the figure:
    this.base = o.base || 'idle';         // looping pose or gait
    this.act = null;                      // one-shot {clip, t, dur, speed, hold, loop, upper, seq, fade, hits}
    this.actSeq = 0;
    this.speed = 0; this.moveDir = [0, 0, 0]; this.sneak = false;
    this.lookAt = null; this.face = o.face || 'neutral'; this.faceW = 1;
    this.talk = 0; this.speaking = null;  // mouth openness; the line being spoken
    this.held = {};                       // socket -> HELD id
    this.fx = {};                         // BODY_FX -> 0..1
    this.squash = 0;                      // -1 squashed .. 1 stretched, springs back
    this.ik = {};                         // {handL:[x,y,z], handR:[x,y,z]}
    this.flinch = null;                   // {dir, k, seq}
    this.mount = null;                    // {on: Actor|Prop, off:[r,u,f], yaw}
    this.timeScale = 1;
    this.path = null; this.goal = null; this.faceTarget = null; this.leader = null;
    this.ctrl = null;                     // fn(actor, dt): return false to fall through to navigation
    this.data = { ...(o.data || {}) };
    this.removed = false; this.teleported = 0;
  }
  get eye() {
    const B = BODIES[this.body], b = this.base, h = this.height, seat = this.data.seat;
    if (b === 'lie' || b === 'lie_front') return local(this.pos, this.yaw, 0, (seat ?? 0.5) + 0.12 * h, -0.38 * h);
    if (b === 'down' || b === 'swoon') return local(this.pos, this.yaw, 0, 0.12 * h, -0.38 * h);
    let y = h * B.eye, f = B.fwd * (this.body === 'quad' || this.body === 'dragon' || this.body === 'dronkey' ? h : this.frame);
    if (this.body !== 'quad' && this.body !== 'dragon' && this.body !== 'frog') {
      const up = this.cast === 'shrek' ? 0.08 : this.body === 'small' || this.body === 'ogre' ? 0.05 : 0, P = PERCH[b], L = LOW[b];
      if (b === 'sit_floor' || b === 'meditate') y = (seat ?? 0) + (0.45 + up) * h;
      else if (b.startsWith('sit')) y = (seat ?? Math.min(0.45, h * 0.26)) + (0.45 + (this.cast === 'shrek' ? 0.06 : 0)) * h;
      else if (P) { y = (seat ?? 0) + (P[0] + up) * h; f += P[1] * h; }
      else if (L) { y = L[0] * h; f += L[1] * h; }
      else if (this.sneak || b.startsWith('sneak')) y = 0.72 * h;
    } else if (this.body === 'quad' && (b === 'sit_floor' || b === 'meditate')) { y = (seat ?? 0) + 0.95 * h; f = 0.28 * h; }
    else if (b.startsWith('sit')) y *= 0.85;
    return local(this.pos, this.yaw, 0, y, f);
  }
  get chest() { const e = this.eye; return [lerpTo(e[0], this.pos[0]), Math.max(this.pos[1] + this.height * 0.1, e[1] - this.height * 0.25), lerpTo(e[2], this.pos[2])]; }
  get top() { return [this.pos[0], this.pos[1] + this.height, this.pos[2]]; }
  at(r, u, f) { return local(this.pos, this.yaw, r, u, f); }
  distTo(t) { return dist2(this.pos, this.g.where(t).pos); }

  // Placing with a facing drops any turn still under way.
  place(t, yaw) { const w = this.g.where(t), y = yaw ?? w.yaw; this.pos = [...w.pos]; this.vel = [0, 0, 0]; if (y !== undefined) { this.yaw = y; this.faceTarget = null; } this.stop(); this.teleported++; return this; }
  stop() { if (this.goal) { const d = this.goal.done; this.goal = null; this.path = null; d?.(false); } this.speed = 0; return this; }
  // o: {speed, run, within, direct, yaw, gait}
  go(t, o = {}) {
    this.stop(); this.leader = null;
    const pts = Array.isArray(t) && (Array.isArray(t[0]) || typeof t[0] === 'string') ? t.map(p => this.g.where(p)) : [this.g.where(t)];
    const end = pts[pts.length - 1], direct = !!o.direct || this.mode !== 'ground', path = [];
    let from = this.pos;
    for (const p of pts) { path.push(...(direct ? [[...p.pos]] : this.g.world.path(from, p.pos, this.radius))); from = p.pos; }
    const k = clamp(0.55 + this.height * 0.25, 0.6, 1.6);
    if (o.gait) this.base = o.gait;
    return this.g.promise(done => { this.path = path; this.goal = { speed: o.speed || (o.run ? T.runMps : T.walkMps) * k, within: o.within ?? 0.12, yaw: o.yaw ?? end.yaw, done, direct, t: 0, max: o.timeout || 60 }; });
  }
  walk(t, o) { return this.go(t, o); }
  run(t, o = {}) { return this.go(t, { ...o, run: true }); }
  follow(leader, o = {}) { this.stop(); const a = leader ? this.g.actor(leader) : null; this.leader = a ? { a, gap: o.gap || 1.6 + a.radius + this.radius, speed: o.speed || T.runMps, side: o.side ?? ((this.uid % 2) ? 1 : -1), t: 0 } : null; return this; }
  turn(t, now) {
    if (t === null) { this.faceTarget = null; return this; }
    const yaw = typeof t === 'number' ? t : yawTo(this.pos, this.g.where(t).pos);
    if (now) { this.yaw = yaw; this.faceTarget = null; } else this.faceTarget = typeof t === 'number' || Array.isArray(t) ? yaw : t;
    return this;
  }
  look(t) { this.lookAt = t == null ? null : this.g.where(t).actor || [...this.g.where(t).pos]; return this; }
  lookPoint() { return !this.lookAt ? null : this.lookAt instanceof Actor ? this.lookAt.eye : this.lookAt; }
  pose(clip) { this.base = clip || 'idle'; return this; }
  emote(face, w = 1) { this.face = face || 'neutral'; this.faceW = w; return this; }
  hold(prop, socket = 'handR') { if (prop) this.held[socket] = prop; else delete this.held[socket]; return this; }
  effect(name, v = 1) { if (v) this.fx[name] = v; else delete this.fx[name]; return this; }
  show(v = true) { this.visible = v; return this; }
  wear(costume) { this.costume = costume; return this; }
  boing(v = -0.6) { this.squash = v; return this; }
  // Ride on or be carried by another actor or a prop. off = [right, up, forward]. null dismounts.
  // o.socket ('seat', 'carry', 'handR'...) pins the figure to that socket of the host's figure; off then only guides the simulation.
  attach(on, off = [0, 1, 0], o = {}) {
    if (!on) { if (this.mount) { this.mode = this.mount.was; this.mount = null; if (o.base !== undefined) this.base = o.base; } return this; }
    const w = this.g.where(on), host = w.actor || w.prop; if (!host) return this;
    this.stop(); this.mount = { on: host, off, socket: o.socket || null, yaw: o.yaw || 0, was: this.mount?.was || this.mode }; this.mode = 'fixed';
    if (o.base) this.base = o.base; this.ride(); return this;
  }
  ride() { const m = this.mount, y = m.on.rot ? m.on.rot[1] : m.on.yaw; this.pos = local(m.on.pos, y, ...m.off); this.yaw = y + m.yaw; this.speed = m.on.speed || 0; }
  // One-shot. o: {speed, dur, hold, upper, fade, loop, from}
  anim(clip, o = {}) {
    const meta = this.g.clip(clip), speed = o.dur ? meta.dur / o.dur : o.speed || 1;
    if (this.act?.done) { const d = this.act.done; this.act.done = null; d(false); }
    const act = this.act = { clip, t: o.from || 0, dur: meta.dur, speed, hold: o.hold ?? meta.hold, loop: o.loop ?? false, upper: o.upper ?? meta.upper, fade: o.fade ?? 0.12, seq: ++this.actSeq, hits: meta.hits, done: null, ended: false };
    if (act.loop) return this.g.promise(r => r(true));
    return this.g.promise(done => { act.done = done; });
  }
  stopAnim() { if (this.act?.done) this.act.done(false); this.act = null; return this; }
  remove() { if (this.removed) return; this.stop(); this.stopAnim(); this.removed = true; if (this.g.actors.get(this.id) === this) this.g.actors.delete(this.id); this.g.event('despawn', { actor: this }); }

  update(dt) {
    dt *= this.timeScale;
    const a = this.act;
    if (a) {
      a.t += dt * a.speed;
      if (a.t >= a.dur) {
        if (a.loop) a.t %= a.dur;
        else if (!a.ended) { a.ended = true; a.t = a.dur; const d = a.done; a.done = null; if (!a.hold) this.act = null; d?.(true); }
      }
    }
    this.talk = this.speaking ? this.g.mouth(this) : damp(this.talk, 0, 20, dt);
    if (this.squash) { this.squash = damp(this.squash, 0, 12, dt); if (Math.abs(this.squash) < 0.01) this.squash = 0; }
    if (this.mount) { if (this.mount.on.removed) this.attach(null); else { this.ride(); return; } }
    if (this.ctrl && this.ctrl(this, dt) !== false) return;
    this.navigate(dt);
  }
  navigate(dt) {
    const g = this.g;
    if (this.leader && !this.goal) {
      const L = this.leader; L.t -= dt;
      if (L.a.removed) this.leader = null;
      else {
        const d = dist2(this.pos, L.a.pos);
        if (d > 35) this.place(g.world.spot(L.a.at(L.side, 0, -1.5), this.radius));
        else if (d > L.gap + 0.8 && L.t <= 0) {
          L.t = 0.4; const to = g.world.spot(L.a.at(L.side * L.gap * 0.7, 0, -L.gap * 0.6), this.radius);
          this.path = this.mode === 'ground' ? g.world.path(this.pos, to, this.radius) : [to];
          this.goal = { speed: d > 6 ? L.speed : clamp(L.a.speed * 1.15, T.walkMps, L.speed), within: 0.4, t: 0, max: 1.5, soft: true };
        }
      }
    }
    if (this.goal && this.path) {
      const G = this.goal, p = this.path[0], last = this.path.length === 1; G.t += dt;
      const flat = this.mode === 'ground', d = flat ? dist2(this.pos, p) : Math.hypot(p[0] - this.pos[0], p[1] - this.pos[1], p[2] - this.pos[2]);
      if (d <= (last ? G.within : 0.35) || G.t > G.max) {
        if (!last && G.t <= G.max) this.path.shift();
        else { if (G.t > G.max && !G.soft) this.pos = [...this.path[this.path.length - 1]]; this.goal = this.path = null; if (G.yaw !== undefined) this.faceTarget = G.yaw; G.done?.(true); }
      } else {
        const want = last ? Math.min(G.speed, Math.max(0.8, d * 3)) : G.speed, yaw = yawTo(this.pos, p);
        if (dist2(this.pos, p) > 0.05) this.yaw = turnTo(this.yaw, yaw, 10 * dt);
        this.speed = approach(this.speed, want, (G.speed / 0.2) * dt);
        const s = Math.min(d, this.speed * dt) / d;
        this.pos[0] += (p[0] - this.pos[0]) * s; this.pos[2] += (p[2] - this.pos[2]) * s;
        if (!flat || G.direct) this.pos[1] += (p[1] - this.pos[1]) * s;
        this.moveDir = [Math.sin(yaw), 0, Math.cos(yaw)]; this.vel = [this.moveDir[0] * this.speed, 0, this.moveDir[2] * this.speed];
      }
    }
    if (!this.goal) {
      if (this.speed) { this.speed = approach(this.speed, 0, 20 * dt); this.vel = [0, this.vel[1], 0]; }
      if (this.faceTarget !== null) {
        const y = typeof this.faceTarget === 'number' ? this.faceTarget : yawTo(this.pos, g.where(this.faceTarget).pos);
        this.yaw = turnTo(this.yaw, y, 7 * dt);
        if (typeof this.faceTarget === 'number' && Math.abs(wrap(y - this.yaw)) < 1e-3) this.faceTarget = null;
      }
    }
    if (this.mode === 'ground' && !this.goal?.direct) this.settle(dt);
  }
  settle(dt) {
    const gr = this.g.world.ground(this.pos[0], this.pos[1], this.pos[2], T.stepUpM);
    if (gr && this.pos[1] - gr.y < 0.35 && this.vel[1] <= 0) { this.pos[1] = gr.y; this.vel[1] = 0; this.grounded = true; this.surface = gr.mat; }
    else if (gr || !this.g.world.hasFloor) {
      this.grounded = false; this.vel[1] -= T.gravityMps2 * dt; this.pos[1] += this.vel[1] * dt;
      if (gr && this.pos[1] <= gr.y) { this.pos[1] = gr.y; this.vel[1] = 0; this.grounded = true; }
    }
  }
}
const lerpTo = (a, b) => a + (b - a) * 0.5;
