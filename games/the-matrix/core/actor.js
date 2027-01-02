// A character in the simulation. The view mirrors these fields every frame.
import { CAST, CLIPS } from './vocab.js';
import { T } from './tuning.js';
import { damp, dist2, turnTo, wrap, yawTo, local, approach } from './util.js';

let uid = 0;
export class Actor {
  constructor(g, id, cast, o = {}) {
    const [base, costume] = String(cast).split(':');
    const def = CAST[base] || CAST.civilian;
    this.g = g; this.id = id; this.uid = ++uid;
    this.cast = CAST[base] ? base : 'civilian';
    this.costume = o.costume || costume || def[3][0];
    this.name = o.name || def[0];
    this.height = o.height || def[1]; this.radius = T.actorRadiusM;
    this.seed = o.seed ?? this.uid;
    this.pos = [0, 0, 0]; this.vel = [0, 0, 0]; this.yaw = 0; this.pitch = 0; this.roll = 0;
    this.grounded = true; this.surface = 'concrete';
    this.mode = o.mode || 'ground'; // 'ground' | 'fly' | 'fixed' (no physics; script or combat drives pos)
    this.visible = o.visible ?? true; this.solid = o.solid ?? true;
    this.team = o.team || 'neutral';
    this.hp = this.maxHp = o.hp || 100; this.alive = true; this.hpFloor = 0;
    // animation state read by the animator
    this.base = o.base || 'idle';   // locomotion set or looping pose clip
    this.act = null;                // one-shot {clip, t, dur, speed, hold, upper, seq, fade}
    this.actSeq = 0;
    this.lookAt = null;             // [x,y,z] or Actor
    this.face = 'neutral'; this.faceW = 1;
    this.talk = 0;                  // 0..1 mouth openness while speaking
    this.speaking = null;
    this.hands = { L: null, R: null };
    this.held = {};                 // socket -> prop id
    this.fx = {};                   // body effect -> 0..1
    this.aim = null;                // {yaw, pitch, w} upper body aim
    this.ik = {};                   // {handL:[x,y,z], handR:[x,y,z]}
    this.ragdoll = null;            // {impulse:[x,y,z], t}
    this.glasses = o.glasses ?? null; // null = costume default
    this.timeScale = 1;
    this.speed = 0; this.moveDir = [0, 0, 0]; this.crouch = false;
    this.weapon = o.weapon || 'fists';
    this.path = null; this.goal = null; this.faceTarget = null; this.leader = null;
    this.ctrl = null;               // optional controller fn(actor, dt) owned by combat or a script
    this.data = o.data || {};
    this.removed = false;
  }
  get eye() {
    const b = this.base, k = this.height / 1.8, seat = this.data.seat;
    if (b === 'lie_chair') return local(this.pos, this.yaw, 0, (seat ?? 0.6) + 0.42 * k, -0.55 * k);
    if (b === 'lie' || b === 'lie_front') return local(this.pos, this.yaw, 0, (seat ?? 0.5) + 0.2, -0.7 * k);
    if (/^(dead|down)/.test(b)) return local(this.pos, this.yaw, 0, 0.2, -0.7 * k);
    const y = b === 'sit_floor' || b === 'meditate' ? (seat ?? 0) + 0.78 * k : b.startsWith('sit') ? (seat ?? 0.45) + 0.78 * k : b === 'kneel' || b === 'cower' || b.startsWith('crouch') || this.crouch ? 1.15 * k : this.height * 0.93;
    return [this.pos[0], this.pos[1] + y, this.pos[2]];
  }
  get chest() { const e = this.eye; return [e[0], Math.max(this.pos[1] + 0.15, e[1] - this.height * 0.21), e[2]]; }
  at(r, u, f) { return local(this.pos, this.yaw, r, u, f); }
  distTo(t) { return dist2(this.pos, this.g.where(t).pos); }

  place(t, yaw) {
    const w = this.g.where(t); this.pos = [...w.pos]; this.vel = [0, 0, 0];
    if (yaw !== undefined) this.yaw = yaw; else if (w.yaw !== undefined) this.yaw = w.yaw;
    this.stop(); this.teleported = (this.teleported || 0) + 1; return this;
  }
  stop() { if (this.goal) { const d = this.goal.done; this.goal = null; this.path = null; d?.(false); } this.speed = 0; return this; }
  // Walk along a path. opts: {speed, run, within, direct, face, anim}
  go(t, o = {}) {
    this.stop(); this.leader = null;
    const pts = Array.isArray(t) && Array.isArray(t[0]) || (Array.isArray(t) && typeof t[0] === 'string') ? t.map(p => this.g.where(p)) : [this.g.where(t)];
    const end = pts[pts.length - 1];
    let path = [];
    let from = this.pos;
    for (const p of pts) { path.push(...(o.direct || this.mode !== 'ground' ? [[...p.pos]] : this.g.world.path(from, p.pos, this.radius))); from = p.pos; }
    return this.g.promise(done => { this.path = path; this.goal = { speed: o.speed || (o.run ? T.runSpeed : T.walkSpeed), within: o.within ?? 0.15, yaw: o.yaw ?? end.yaw, done, direct: !!o.direct || this.mode !== 'ground', t: 0, max: o.timeout || 60 }; });
  }
  walk(t, o) { return this.go(t, o); }
  run(t, o = {}) { return this.go(t, { ...o, run: true }); }
  follow(leader, o = {}) { this.stop(); this.leader = leader ? { a: this.g.actor(leader), gap: o.gap || 1.8, speed: o.speed || T.runSpeed, t: 0 } : null; return this; }
  turn(t, now) {
    if (t === null) { this.faceTarget = null; return this; }
    const yaw = typeof t === 'number' ? t : yawTo(this.pos, this.g.where(t).pos);
    if (now) { this.yaw = yaw; this.faceTarget = null; } else this.faceTarget = typeof t === 'number' || Array.isArray(t) ? yaw : t;
    return this;
  }
  look(t) { this.lookAt = t == null ? null : (typeof t === 'string' && this.g.actors.get(t)) || (t instanceof Actor ? t : [...this.g.where(t).pos]); return this; }
  lookPoint() { return !this.lookAt ? null : this.lookAt instanceof Actor ? this.lookAt.eye : this.lookAt; }
  pose(clip) { this.base = clip || 'idle'; return this; }
  emote(face, w = 1) { this.face = face || 'neutral'; this.faceW = w; return this; }
  hold(prop, socket = 'handR') { if (prop) this.held[socket] = prop; else delete this.held[socket]; return this; }
  effect(name, v = 1) { if (v) this.fx[name] = v; else delete this.fx[name]; return this; }
  show(v = true) { this.visible = v; return this; }
  wear(costume) { this.costume = costume; return this; }
  // Play a one-shot clip. opts: {speed, dur, hold, upper, fade, loop, from}
  anim(clip, o = {}) {
    const meta = this.g.clip(clip);
    const speed = o.dur ? meta.dur / o.dur : o.speed || 1;
    if (this.act?.done) { const d = this.act.done; this.act.done = null; d(false); }
    const act = this.act = { clip, t: o.from || 0, dur: meta.dur, speed, hold: o.hold ?? meta.hold, loop: o.loop ?? false, upper: o.upper ?? meta.upper, fade: o.fade ?? 0.15, seq: ++this.actSeq, hits: meta.hits, root: o.root, done: null, ended: false };
    if (act.loop) return Promise.resolve(true);
    return this.g.promise(done => { act.done = done; });
  }
  stopAnim() { if (this.act?.done) this.act.done(false); this.act = null; return this; }
  remove() { this.stop(); this.stopAnim(); this.removed = true; this.g.actors.delete(this.id); this.g.event('despawn', { actor: this }); }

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
    if (this.speaking) this.talk = this.g.mouth(this); else this.talk = damp(this.talk, 0, 20, dt);
    if (this.ctrl && this.ctrl(this, dt) !== false) return;
    this.navigate(dt);
  }
  navigate(dt) {
    const g = this.g;
    if (this.leader && !this.goal) {
      const L = this.leader; L.t -= dt;
      const d = dist2(this.pos, L.a.pos);
      if (d > L.gap + 0.6 && L.t <= 0) { L.t = 0.5; this.path = g.world.path(this.pos, L.a.pos, this.radius); this.goal = { speed: d > 5 ? L.speed : Math.max(T.walkSpeed, Math.min(L.speed, L.a.speed * 1.1)), within: L.gap, t: 0, max: 2, soft: true }; }
      if (d > 30) this.place(L.a.at(0.8, 0, -1));
    }
    let want = 0;
    if (this.goal && this.path) {
      const G = this.goal; G.t += dt;
      let p = this.path[0];
      const last = this.path.length === 1;
      let d = this.mode === 'ground' ? dist2(this.pos, p) : Math.hypot(p[0] - this.pos[0], p[1] - this.pos[1], p[2] - this.pos[2]);
      if (d <= (last ? G.within : 0.35) || G.t > G.max) {
        if (!last && G.t <= G.max) this.path.shift();
        else {
          if (G.t > G.max && !G.soft) this.pos = [...this.path[this.path.length - 1]];
          this.goal = null; this.path = null; if (G.yaw !== undefined) this.faceTarget = G.yaw; G.done?.(true);
        }
      } else {
        want = last ? Math.min(G.speed, Math.max(0.8, d * 3)) : G.speed;
        const yaw = yawTo(this.pos, p);
        if (dist2(this.pos, p) > 0.05) this.yaw = turnTo(this.yaw, yaw, 10 * dt);
        this.speed = approach(this.speed, want, (G.speed / 0.25) * dt);
        const s = Math.min(d, this.speed * dt);
        if (this.mode === 'ground') {
          this.pos[0] += (p[0] - this.pos[0]) / d * s; this.pos[2] += (p[2] - this.pos[2]) / d * s;
          if (G.direct) this.pos[1] += (p[1] - this.pos[1]) * Math.min(1, s / d);
        } else for (let i = 0; i < 3; i++) this.pos[i] += (p[i] - this.pos[i]) / d * s;
        this.moveDir = [Math.sin(yaw), 0, Math.cos(yaw)];
        this.vel = [this.moveDir[0] * this.speed, 0, this.moveDir[2] * this.speed];
      }
    }
    if (!this.goal) {
      if (this.speed) { this.speed = approach(this.speed, 0, 20 * dt); this.vel = [0, this.vel[1], 0]; }
      if (this.faceTarget !== null) {
        const y = typeof this.faceTarget === 'number' ? this.faceTarget : yawTo(this.pos, g.where(this.faceTarget).pos);
        this.yaw = turnTo(this.yaw, y, 6 * dt);
        if (typeof this.faceTarget === 'number' && Math.abs(wrap(y - this.yaw)) < 1e-3) this.faceTarget = null;
      }
    }
    if (this.mode === 'ground' && !this.goal?.direct) this.settle(dt);
  }
  settle(dt) {
    const gr = this.g.world.ground(this.pos[0], this.pos[1], this.pos[2], T.stepUpM);
    if (gr && this.pos[1] - gr.y < 0.3 && this.vel[1] <= 0) { this.pos[1] = gr.y; this.vel[1] = 0; this.grounded = true; this.surface = gr.mat; }
    else if (gr || this.g.world.floor === null) {
      this.grounded = false; this.vel[1] -= T.gravity * dt; this.pos[1] += this.vel[1] * dt;
      if (gr && this.pos[1] <= gr.y) { this.pos[1] = gr.y; this.vel[1] = 0; this.grounded = true; }
    }
  }
}
export const clipMeta = (name, extra) => extra?.[name] || CLIPS[name] || { dur: 1, loop: false, hold: false, upper: false, root: false, hits: [0.4], missing: true };
