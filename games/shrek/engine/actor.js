// One character in the simulation. The view draws whatever these fields say.
import { castInfo, CLIPS } from './vocab.js';
import { TUNE } from './tune.js';
import { EYES } from '../anim/eyes.js';
import { extendActor, stepActor } from '../anim/body.js';
import { clamp, mix, flat, dist, heading, turn, toward, follow, offset, ahead, angle, sub, unit, along, mix3, length } from './math.js';

let serial = 0;
export const clipInfo = (name, extra) => extra?.[name] || CLIPS[name] || { dur: 1, loop: false, hold: false, upper: false, hit: 0.45, unknown: true };
// Bigger bodies cover more ground; tiny ones scurry.
export const pace = h => clamp(Math.pow(h / 1.8, 0.6), 0.35, 4);

const SEATED = new Set(['sit', 'sit_table', 'ride', 'sit_down']), LOW = new Set(['sit_ground', 'sit_edge', 'bathe', 'lounge', 'lie', 'lie_front', 'sleep', 'stargaze', 'lie_down']);

export class Actor {
  constructor(g, id, who, o = {}) {
    let info = castInfo(who);
    if (!info) { g.warn(`unknown character ${who}`); info = castInfo('villager'); }
    Object.assign(this, { g, id, uid: ++serial, who: info.id, costume: info.costume, name: o.name || info.name });
    this.measure(info, o);
    this.seed = o.seed ?? this.uid;
    this.pos = [0, 0, 0]; this.vel = [0, 0, 0]; this.yaw = 0; this.pitch = 0; this.roll = 0;
    this.mode = o.mode || 'walk';           // walk | fly | fixed
    this.grounded = true; this.surface = 'grass'; this.speed = 0; this.dir = [0, 0, 1]; this.sneaking = false;
    this.visible = o.visible ?? true; this.solid = o.solid ?? true; this.size = o.size || 1;
    this.side = o.side || 'none'; this.hp = this.maxHp = o.hp || 100; this.up = true;
    this.stance = o.pose || 'idle';         // looping clip or locomotion style
    this.act = null; this.acts = 0;         // one-shot { clip, t, dur, rate, hold, upper, loop, n }
    this.gaze = null; this.face = 'neutral'; this.faceW = 1; this.mouth = 0; this.line = null;
    this.held = { ...(o.held || {}) }; this.effects = { ...(o.fx || {}) };
    this.reach = {};                        // { handL: [x,y,z], handR: [x,y,z] } IK goals
    this.rate = 1; this.mount = null; this.path = null; this.goal = null; this.facing = null; this.leader = null; this.brain = null;
    this.data = { ...(o.data || {}) }; this.gone = false; this.warps = 0;
  }
  measure(info, o = {}) { this.info = info; this.eyes = EYES[`${info.id}:${info.costume}`] || EYES[info.id] || null; this.h = o.h || info.h; this.r = info.r * (this.h / info.h); this.k = this.h / info.h; this.pace = pace(this.h); }
  get eye() {
    const e = this.restEye; return this.info.neck ? this.neckEye(e) : e;
  }
  // Where a long neck carries the head when it leans toward what it looks at.
  neckEye(e) {
    const N = this.info.neck, k = this.k * this.size, d = this.data, ht = d.head || d.headAt, fixed = ht && (Array.isArray(ht) ? ht : ht.eye || ht.pos);
    const g = this.gaze instanceof Actor && this.gaze.info.neck ? this.gaze.restEye : this.gazePoint;
    if (!g && !fixed) { this.snout = [Math.sin(this.yaw), -0.1, Math.cos(this.yaw)]; return e; }
    const base = offset(this.pos, this.yaw, 0, N.base[0] * k, N.base[1] * k);
    let goal = [e[0] - Math.sin(this.yaw) * N.face[1] * k, e[1] - N.face[0] * k, e[2] - Math.cos(this.yaw) * N.face[1] * k];
    if (fixed) goal = [...fixed];
    else {
      const to = sub(g, base), l = length(to); if (l >= N.close * 2.5 || l < 1e-3) { this.snout = [Math.sin(this.yaw), -0.1, Math.cos(this.yaw)]; return e; }
      let want = along(g, unit(to), -(d.gap ?? N.gap)); want[1] = Math.max(want[1], g[1] + 1.2);
      const near = l < N.close; if (!near) want = mix3(want, goal, 0.6);
      goal = mix3(goal, want, clamp((d.lean ?? (near ? 1 : 0.35)) * (near ? 0.85 : 0.5)) * (this.mode === 'fly' ? 0.3 : 1));
    }
    if (this.mode !== 'fly') goal[1] = Math.max(goal[1], this.pos[1] + N.low * k);
    const to = sub(goal, base), l = length(to) || 1; goal = along(base, unit(to), clamp(l, N.len * 0.35 * k, N.len * 0.97 * k));
    const dir = this.snout = unit(g ? sub(g, goal) : [to[0], to[1] * 0.3, to[2]]);
    const p = along(goal, dir, N.face[1] * k); p[1] += N.face[0] * k; return p;
  }
  // Middle of a long-necked head and the way it points.
  get muzzle() { const e = this.eye, k = this.k * this.size, d = this.snout; return { at: along(e, d, 0.5 * k), dir: d, tip: along(e, d, 2.1 * k), back: along(e, d, -1.6 * k), k }; }
  get restEye() {
    const [up, fwd] = this.info.eye, s = this.stance, k = this.k * this.size, seat = this.data.seat;
    let y = up * k, f = fwd * k;
    const M = this.eyes;
    if (M) {
      const held = this.act?.hold && this.act.t > this.act.dur * 0.6 && M[this.act.clip] ? this.act.clip : null;
      let p = held || (this.sneaking && s === 'idle' ? 'sneak' : s);
      if (this.mount && p === 'idle' && this.info.rig === 'biped') { const so = this.mount.socket || ''; p = so === 'shoulder' || so === 'back' ? 'carried' : so === 'mouth' || so.startsWith('hand') ? 'dangle' : this.mount.on?.info?.rig === 'own' ? 'ride' : 'carried'; }
      if (p === 'carried' && !M.carried && this.mount) return offset(this.pos, this.yaw, 0.2 * k, 0.2 * k, 0.45 * k);
      if (M.chair === undefined && (this.mount || this.mode === 'fly')) return offset(this.pos, this.yaw, 0, y, f);
      const e = M[p] || M.idle; let base = M.chair === undefined && seat && /sit|lie|sleep|lounge|stargaze|bathe/.test(p) ? seat : 0;
      if (M.chair !== undefined) { if (SEATED.has(p)) base = seat ?? (this.mount ? 0 : M.chair * k); else if (LOW.has(p)) base = seat ?? 0; }
      return offset(this.pos, this.yaw, 0, base + e[0] * k, e[1] * k);
    }
    if (this.info.rig === 'biped') {
      const u = this.h * this.size / 1.8;
      if (/^(lie|sleep|stargaze)/.test(s)) { y = (seat ?? 0) + 0.22 * u; f = (s === 'lie_front' ? 0.6 : -0.7) * u; }
      else if (s === 'knocked_out') { y = 0.22 * u; f = -0.7 * u; }
      else if (/^(sit_ground|sit_edge|bathe)$/.test(s)) y = (seat ?? 0) + up * k * 0.5;
      else if (s === 'ride' && this.mount) y = up * k * 0.5;
      else if (s.startsWith('sit') || s === 'ride') y = (seat ?? 0.45 * u) + up * k * 0.5;
      else if (/^(kneel|cower|propose)/.test(s) || this.sneaking) y = up * k * 0.7;
    } else if (/^(lie|sleep|sit|lounge)/.test(s)) y = up * k * 0.65;
    return offset(this.pos, this.yaw, 0, y, f);
  }
  get chest() { const e = this.eye; return this.info.rig === 'biped' ? [e[0], Math.max(this.pos[1] + this.h * 0.1, e[1] - this.h * this.size * 0.22), e[2]] : offset(this.pos, this.yaw, 0, this.h * this.size * 0.55, 0); }
  get headSize() { return (this.eyes?.head || this.info.head) * this.k * this.size; }
  at(right, up, fwd) { return offset(this.pos, this.yaw, right, up, fwd); }
  distTo(t) { return flat(this.pos, this.g.spot(t).pos); }

  place(t, yaw) {
    const s = this.g.spot(t); this.stop(); this.pos = [...s.pos]; this.vel = [0, 0, 0];
    if (yaw !== undefined) this.yaw = yaw; else if (s.yaw !== undefined) this.yaw = s.yaw;
    if (this.mode === 'walk') { const gr = this.g.world.ground(this.pos[0], this.pos[1], this.pos[2], 1); if (gr && (this.g.world.terrain || Math.abs(gr.y - this.pos[1]) < 1)) this.pos[1] = gr.y; }
    this.warps++; return this;
  }
  stop() { const d = this.goal?.done; this.goal = this.path = null; this.speed = 0; d?.(false); return this; }
  // go(target | [targets], { speed, run, near, direct, yaw })
  go(t, o = {}) {
    this.stop(); this.leader = null;
    const many = Array.isArray(t) && (Array.isArray(t[0]) || typeof t[0] === 'string' || t[0] instanceof Actor);
    const pts = (many ? t : [t]).map(p => this.g.spot(p)), direct = !!o.direct || this.mode !== 'walk';
    const path = []; let from = this.pos;
    let short = 0;
    for (const p of pts) {
      const leg = direct ? [[...p.pos]] : this.g.world.route(from, p.pos, this.r), miss = flat(leg.at(-1), p.pos);
      // No way round was found. A scripted walk still has to arrive, so long as there is ground to cross.
      if (miss > 1.5) { short = Math.max(short, miss); if (miss > 2.5 && o.through !== false && this.g.world.crossable?.(leg.at(-1), p.pos)) leg.push([...p.pos]); }
      path.push(...leg); from = p.pos;
    }
    const avoid = TUNE.avoidOthers && !direct && o.avoid !== false && this.crowds();
    if (avoid) this.makeRoom(path);
    const speed = o.speed || (o.run ? TUNE.runMps : TUNE.walkMps) * this.pace;
    // Straight lines on foot still follow the ground unless the goal floats above it.
    const end = path.at(-1), under = direct && this.mode === 'walk' ? this.g.world.ground(end[0], end[1], end[2], 0.5) : null;
    const glide = direct && (this.mode !== 'walk' || o.glide || (o.glide !== false && !this.g.world.terrain && (!under || Math.abs(under.y - end[1]) > 0.6)));
    return this.g.later(done => { this.path = path; this.goal = { speed, near: o.near ?? 0.12 * Math.max(0.3, this.pace), yaw: o.yaw ?? pts.at(-1).yaw, done, direct: glide, t: 0, max: o.max || 90, avoid, short }; });
  }
  crowds() { return this.solid && this.visible && this.up && this.mode === 'walk' && !this.mount && this.r < 1.5 && this.h > 0.5 && !this.data.ghost; }
  // Someone already stands (or is heading) where this walk ends: stop beside them.
  makeRoom(path) {
    const end = path.at(-1), W = this.g.world, others = [];
    for (const o of this.g.actors.values()) {
      if (o === this || !o.crowds() || (o.brain && o !== this.g.player)) continue;
      const q = o.goal && !o.goal.soft && o.path ? o.path.at(-1) : o.goal || o === this.g.player ? null : o.pos;
      if (q && Math.abs(q[1] - end[1]) < 1.5 && flat(q, end) < 4) others.push([q, (this.r + o.r) * 0.85]);
    }
    const hit = q => others.some(([c, m]) => flat(c, q) < m);
    if (!hit(end)) return;
    const back = heading(end, this.pos);
    for (let ring = 1; ring <= 3; ring++) for (let i = 0; i < 8; i++) {
      const q = offset(end, back + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.785, 0, 0, ring * Math.max(0.6, this.r * 2.2));
      const gr = W.ground(q[0], end[1], q[2], 0.6); if (!gr || Math.abs(gr.y - end[1]) > 0.8) continue; q[1] = gr.y;
      if (!hit(q) && !W.push([...q], Math.min(this.r, 0.5))) { path[path.length - 1] = q; return; }
    }
  }
  // Sideways nudge that carries a walker round anyone in the way.
  swerve(ux, uz, d, G) {
    let sx = 0, sz = 0; const end = this.path.at(-1);
    for (const o of this.g.actors.values()) {
      if (o === this || !o.visible || o.mount || !o.solid || !o.up || o.mode === 'fly' || o.h < 0.5) continue;
      const dx = o.pos[0] - this.pos[0], dz = o.pos[2] - this.pos[2], m = (this.r + Math.min(o.r, 2)) * 0.95, reach = m + TUNE.avoidLookM;
      if (Math.abs(dx) > reach || Math.abs(dz) > reach || Math.abs(o.pos[1] - this.pos[1]) > 1.2) continue;
      if (o === this.leader?.a || flat(o.pos, end) < m) continue;
      if (o.speed > 0.5 && o.dir[0] * ux + o.dir[2] * uz > 0.5) continue;   // walking the same way
      const fwd = dx * ux + dz * uz, side = dx * uz - dz * ux;
      if (fwd < -m * 0.3 || fwd > Math.min(reach, d + m * 0.5) || Math.abs(side) > m) continue;
      const w = (1 - Math.abs(side) / m * 0.7) * clamp(1.2 - fwd / reach);
      const s = Math.abs(side) > 0.05 ? -Math.sign(side) : (this.uid % 2 ? 1 : -1);
      sx += uz * s * w; sz += -ux * s * w;
    }
    return [sx, sz];
  }
  walk(t, o) { return this.go(t, o); }
  run(t, o = {}) { return this.go(t, { ...o, run: true }); }
  follow(who, o = {}) { this.stop(); this.leader = who ? { a: this.g.actor(who), gap: o.gap ?? 2.2, side: o.side ?? 0, t: 0 } : null; return this; }
  turn(t, now = false) {
    if (t === null) { this.facing = null; return this; }
    const fixed = typeof t === 'number' || Array.isArray(t), yaw = typeof t === 'number' ? t : heading(this.pos, this.g.spot(t).pos);
    if (now) { this.yaw = yaw; this.facing = null; } else this.facing = fixed ? yaw : t;
    return this;
  }
  look(t) { this.gaze = t == null ? null : t instanceof Actor ? t : (typeof t === 'string' && this.g.actor(t)) || [...this.g.spot(t).pos]; return this; }
  get gazePoint() {
    if (this.gaze) return this.gaze instanceof Actor ? this.gaze.eye : this.gaze;
    const z = this.glance; if (!z || z.gone || !z.visible) return null;
    // On the move, look over now and then and keep an eye on the road.
    if (this.speed > 0.4) { if ((this.g.clock + this.uid * 1.7) % 5 > 3.2) return null; return mix3(z.eye, this.at(0, this.h * 0.8, 4), 0.5); }
    return z.eye;
  }
  pose(clip) { if (clip && this.g.clip(clip).unknown) clip = 'idle'; this.stance = clip || 'idle'; return this; }
  emote(face, w = 1) { this.face = face || 'neutral'; this.faceW = w; return this; }
  hold(prop, socket) { socket ||= this.info.rig === 'biped' ? 'handR' : 'mouth'; if (prop) this.held[socket] = prop; else delete this.held[socket]; return this; }
  // Lay a hand on someone or something and keep it there. hand: 'handR' | 'handL' | 'both' | 'near'.
  // target: an actor, a prop, a point, or null to let go. part: head brow cheek chin neck shoulder arm elbow hand chest belly waist back hip;
  // on creatures head muzzle cheek chin neck back side chest belly tail; on props 'top'. { w, grip, at: [right, up, fwd], side, lean }
  touch(hand, target, part, o = {}) {
    if (part && typeof part === 'object') { o = part; part = o.part; }
    const t = target == null ? null : Array.isArray(target) ? [...this.g.spot(target).pos] : typeof target === 'string' ? this.g.actor(target) || this.g.props?.get(target) : target;
    if (hand === 'near') hand = t ? this.nearHand(t.pos || t) : 'both';
    const R = { ...this.reach };
    for (const h of hand === 'both' ? ['handL', 'handR'] : [hand]) {
      if (R[h]?.link) { const b = R[h].on; b.reach = { ...b.reach }; delete b.reach['hand' + R[h].other]; }
      if (!t) { delete R[h]; continue; }
      R[h] = Array.isArray(t) ? t : { on: t, part, w: o.w ?? 1, grip: o.grip, at: o.at, side: o.side, lean: o.lean };
    }
    this.reach = R; return this;
  }
  nearHand(p) { return (p[0] - this.pos[0]) * Math.cos(this.yaw) - (p[2] - this.pos[2]) * Math.sin(this.yaw) > 0 ? 'handL' : 'handR'; }
  // Hold hands with someone, or let go with clasp(null). { both, w, low }
  clasp(other, o = {}) {
    const R = { ...this.reach };
    for (const h in R) if (R[h]?.part === 'clasp') { const b = R[h].on; if (b.reach) { b.reach = { ...b.reach }; delete b.reach['hand' + R[h].other]; } delete R[h]; }
    this.reach = R; if (!other) return this;
    const b = this.g.actor(other); if (!b) return this;
    const mine = o.both ? ['handL', 'handR'] : [o.hand || this.nearHand(b.pos)];
    b.reach = { ...b.reach };
    const facing = Math.abs(angle(this.yaw - b.yaw)) > Math.PI / 2;
    for (const h of mine) {
      const k = o.both ? (facing ? (h === 'handL' ? 'handR' : 'handL') : h) : b.nearHand(this.pos);
      // Both ends share one weight, so easing either eases the pair.
      const link = { w: o.w ?? 1 }, G = { part: 'clasp', low: o.low, grip: 0.6, link, get w() { return link.w; }, set w(v) { link.w = v; } };
      R[h] = Object.assign(Object.create(G), { on: b, other: k[4] }); b.reach[k] = Object.assign(Object.create(G), { on: this, other: h[4] });
    }
    return this;
  }
  // How far apart to stand, centre to centre, to lay hands on someone.
  reachGap(other) {
    const b = typeof other === 'string' ? this.g.actor(other) : other; let theirs = b.r;
    // A four-legged body is longer than it is wide.
    if (b.info.build === 'quad') { const c = Math.cos(heading(b.pos, this.pos) - b.yaw); theirs = mix(b.r * 0.7, c > 0 ? b.info.eye[1] * b.k + b.headSize * 0.3 : b.r * 1.2, Math.abs(c)); }
    return (this.r + theirs) * 0.95 + this.h * this.size * 0.09;
  }
  // Walk up close enough to touch someone and face them.
  closeIn(other, o = {}) {
    const b = this.g.actor(other); if (!b) return Promise.resolve(false);
    const gap = o.gap ?? this.reachGap(b), yaw = o.yaw ?? heading(b.pos, this.pos), to = offset(b.pos, yaw, 0, 0, gap);
    if (flat(this.pos, to) < 0.15) { this.turn(b); return Promise.resolve(true); }
    return this.go(to, { avoid: false, speed: o.speed, run: o.run, direct: o.direct }).then(ok => { this.turn(b); return ok; });
  }
  fx(name, v = 1) { if (v) this.effects[name] = v; else delete this.effects[name]; return this; }
  show(v = true) { this.visible = v; return this; }
  wear(costume) { const info = castInfo(`${this.who}:${costume}`); if (!info.looks.includes(costume)) this.g.warn(`unknown costume ${this.who}:${costume}`); this.costume = costume; this.measure(info); return this; }
  // Ride on or be carried by another actor. at: [right, up, fwd] in the carrier's frame.
  attach(carrier, o = {}) {
    if (!carrier) { if (this.mount) { const c = this.mount.on; for (const h in c.reach) if (c.reach[h]?.held && c.reach[h].on === this) { c.reach = { ...c.reach }; delete c.reach[h]; } this.mode = this.mount.mode; this.mount = null; this.pitch = this.roll = 0; } return this; }
    const c = this.g.actor(carrier); this.stop(); this.leader = null;
    const seat = c.info.seats?.[o.socket] || c.info.seat || [c.h * 0.8, 0];
    let at = o.at || [0, seat[0] * c.k, seat[1] * c.k];
    const held = (o.hold === 'arms' || o.hold === 'under') && this.info.rig !== 'biped';
    if (held) {
      // A creature cradled in front, or tucked under the right arm.
      const ch = c.h * c.size, under = o.hold === 'under';
      at = o.at || (under ? [c.r * 1.1, ch * 0.38, 0.05] : [0, ch * 0.46, c.r + this.r * 0.45]);
      c.reach = { ...c.reach, ...(under ? { handR: { on: this, part: 'side', side: 'R', w: 1, grip: 0.5, lean: false, held: true } } : { handL: { on: this, part: 'belly', w: 1, grip: 0.4, lean: false, held: true }, handR: { on: this, part: 'belly', w: 1, grip: 0.4, lean: false, held: true } }) };
      o = { yaw: under ? 0 : -Math.PI / 2, pose: 'carried', ...o };
    }
    this.mount = { on: c, at, yaw: o.yaw || 0, socket: o.socket || 'seat', snap: !(o.at || held) || !!o.socket, mode: this.mount?.mode || this.mode };
    this.mode = 'fixed'; if (o.pose) this.pose(o.pose); this.ride(); return this;
  }
  ride() { const m = this.mount; this.pos = m.socket === 'mouth' && m.on.info.neck && m.snap ? m.on.eye : m.on.at(...m.at); this.yaw = m.on.yaw + m.yaw; this.speed = 0; }
  // Play a clip once. { rate, dur, hold, upper, loop, fade }
  play(clip, o = {}) {
    const m = this.g.clip(clip); this.act?.done?.(false);
    const a = this.act = { clip, t: o.from || 0, dur: m.dur, rate: o.dur ? m.dur / o.dur : o.rate || 1, hold: o.hold ?? m.hold, loop: !!o.loop, upper: o.upper ?? m.upper, fade: o.fade ?? 0.15, hit: m.hit, n: ++this.acts, ended: false, done: null };
    return a.loop ? Promise.resolve(true) : this.g.later(done => { a.done = done; });
  }
  halt() { this.act?.done?.(false); this.act = null; return this; }
  remove() { this.stop(); this.halt(); for (const p of [...(this.carried || [])]) p.carry(null); this.gone = true; if (this.g.actors.get(this.id) === this) this.g.actors.delete(this.id); }

  update(dt) {
    dt *= this.rate;
    const a = this.act;
    if (a && !a.ended) {
      a.t += dt * a.rate;
      if (a.t >= a.dur) { if (a.loop) a.t %= a.dur; else { a.t = a.dur; a.ended = true; const d = a.done; a.done = null; if (!a.hold) this.act = null; d?.(true); } }
    }
    this.mouth = this.line ? this.g.mouthOf(this.line) : follow(this.mouth, 0, 18, dt);
    if (stepActor(this, dt)) return;
    if (this.mount) { if (this.mount.on.gone) this.attach(null); else { this.ride(); return; } }
    if (this.brain && this.brain(this, dt) !== false) return;
    this.travel(dt);
  }
  travel(dt) {
    const g = this.g, L = this.leader;
    if (this.abreast && this.abreast(this, dt)) { this.settle(dt); return; }
    if (L && !this.goal) {
      L.t -= dt; const goal = L.side ? L.a.at(L.side, 0, -0.5) : L.a.pos, d = flat(this.pos, goal);
      if (d > 40) this.place(L.a.at(L.side || 1, 0, -1.5));
      else if (d > L.gap + 0.5 && L.t <= 0) { L.t = 0.4; this.path = g.world.route(this.pos, goal, this.r); this.goal = { speed: clamp(Math.max(L.a.speed * 1.15, d * 0.9), TUNE.walkMps * this.pace, TUNE.runMps * 1.3 * Math.max(1, this.pace)), near: L.gap, t: 0, max: 1.5, soft: true, avoid: TUNE.avoidOthers && this.crowds() }; }
    }
    const G = this.goal;
    if (G) {
      G.t += dt; const p = this.path[0], last = this.path.length === 1, free = this.mode !== 'walk';
      const d = free ? dist(this.pos, p) : flat(this.pos, p);
      if (d <= (last ? G.near : 0.35) || G.t > G.max) {
        if (!last && G.t <= G.max) this.path.shift();
        else { if (G.t > G.max && !G.soft) this.pos = [...this.path.at(-1)]; this.goal = this.path = null; if (G.yaw !== undefined) this.facing = G.yaw; G.done?.(true); }
      } else {
        const want = last ? Math.min(G.speed, Math.max(G.speed * 0.4, d * 3)) : G.speed;
        this.speed = toward(this.speed, want, G.speed * 5 * dt);
        let face = heading(this.pos, p);
        const s = Math.min(1, this.speed * dt / d);
        let mx = (p[0] - this.pos[0]) * s, mz = (p[2] - this.pos[2]) * s;
        if (G.avoid && d > 0.6 && (G.t < 6 || !G.stuck)) {
          const ux = (p[0] - this.pos[0]) / d, uz = (p[2] - this.pos[2]) / d, [sx, sz] = this.swerve(ux, uz, d, G), k = clamp((d - 0.6) / 1.2) * 1.3;
          G.sx = follow(G.sx || 0, sx * k, 8, dt); G.sz = follow(G.sz || 0, sz * k, 8, dt);
          if (Math.abs(G.sx) + Math.abs(G.sz) > 0.02) {
            let vx = ux + G.sx, vz = uz + G.sz; const l = Math.hypot(vx, vz) || 1, st = this.speed * dt; vx /= l; vz /= l;
            const q = [this.pos[0] + vx * st, this.pos[1], this.pos[2] + vz * st];
            if (!g.world.push([...q], Math.min(this.r, 0.5) * 0.8) && g.world.ground(q[0], q[1], q[2], 0.5)) { mx = vx * st; mz = vz * st; face = Math.atan2(vx, vz); }
            G.bent = (G.bent || 0) + dt; if (G.bent > 4) G.stuck = true;
          }
        }
        if (flat(this.pos, p) > 0.02) this.yaw = turn(this.yaw, face, 9 * dt);
        this.pos[0] += mx; this.pos[2] += mz;
        if (G.direct) this.pos[1] += (p[1] - this.pos[1]) * s;
        this.dir = ahead(this.yaw);
      }
    }
    if (!this.goal) {
      this.speed = toward(this.speed, 0, 25 * dt);
      if (this.facing !== null) { const y = typeof this.facing === 'number' ? this.facing : heading(this.pos, g.spot(this.facing).pos); this.yaw = turn(this.yaw, y, 6 * dt); if (typeof this.facing === 'number' && Math.abs(angle(y - this.yaw)) < 1e-3) this.facing = null; }
    }
    if (this.mode === 'walk' && !this.goal?.direct) this.settle(dt);
  }
  settle(dt) {
    const gr = this.g.world.ground(this.pos[0], this.pos[1], this.pos[2], TUNE.stepUpM);
    if (gr && this.vel[1] <= 0 && this.pos[1] - gr.y < TUNE.snapDownM) { this.pos[1] = gr.y; this.vel[1] = 0; this.grounded = true; this.surface = gr.surface; return; }
    if (!gr && this.g.world.floor !== null) return;
    this.grounded = false; this.vel[1] -= TUNE.gravityMps2 * dt; this.pos[1] += this.vel[1] * dt;
    if (gr && this.pos[1] <= gr.y) { this.pos[1] = gr.y; this.vel[1] = 0; this.grounded = true; }
  }
}
extendActor(Actor);
