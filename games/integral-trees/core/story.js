// Runs one chapter: stages each beat, paces its dialogue and judges its tasks.
import { T, W, FRAMES, FOES } from './tuning.js';
import { Sim, idle } from './sim.js';
import { clamp, len, sub, add, madd, scale, norm, dot, dist, acc, fwd, upv, right, qrot, qlook, qtoward, mix3, rng, smooth, perp } from './math.js';
import { face, steer, halt, goTo, route, fireAt } from './ai.js';
import { CHAPTERS, SPEAKERS } from '../story/script.js';
import { place, loreSpots } from './places.js';
import { STAGES } from './stages.js';

const THING = { name: '', hp: 50, speed: 0, r: 2, fixed: true, kit: [] };
const PERSON = { name: '', hp: 300, speed: 18, r: 1.1, ai: 'idle', kit: [], human: true };

export const lineTime = l => Math.max(T.subMinS, l[1].length / T.subCharsPerS + 0.5);

export class Chapter {
  // o: { diff, beat, dur(line)->seconds|0, quick, lore:Set, score }
  constructor(n, o = {}) {
    this.n = n; this.o = o; this.ch = CHAPTERS[n]; this.stage = STAGES[n];
    this.score = o.score || 0; this.deaths = 0; this.found = []; this.skipped = 0; this.time = 0; this.kills = 0;
    this.events = []; this.quick = !!o.quick; this.pace = o.pace || 1;
    this.lore = new Set(o.lore || []);
    this.enter(clamp(o.beat || 0, 0, this.ch.beats.length - 1), true);
  }
  ev(k, d = {}) { this.events.push({ ...d, k }); }
  def(i) { const b = this.ch.beats[i]; return { ...(this.stage.base || {}), ...(this.stage[b.id] || {}) }; }

  // ------------------------------------------------------------ staging
  enter(i, cut = false) {
    const prev = this.i !== undefined && !cut ? this.d : null;
    this.i = i; const d = this.d = this.def(i), beat = this.beat = this.ch.beats[i];
    this.r = rng(this.n * 100 + i + 1);
    const fresh = !prev || prev.place !== d.place || prev.as !== d.as || (prev.frame || 'flier') !== (d.frame || 'flier') || d.cut || (prev.env !== d.env && d.env);
    this.tasks = []; this.queue = []; this.line = null; this.gap = 0.6; this.state = 'play'; this.bt = 0; this.endT = 0; this.fx = { ...(d.fx || {}) };
    this.marks = []; this.prompt = null; this.meter = null; this.choice = null; this.carry = null; this.s = {}; this.hint = d.hint || '';
    this.boss = null; this.tether = null; this.harriers = []; this.hold = 0; this.ring = null; this.calmT = 0;
    if (fresh) {
      this.w = place(d.place);
      this.sim = new Sim(this.w, { mode: 'story', diff: this.o.diff, seed: this.n * 977 + i, rules: this });
      this.cast = {};
      const at = this.at(d.at || 'start');
      const frame = d.frame || 'flier';
      // open on a view that is not straight up or down
      let face = this.at(d.face || 'look'); const look = norm(sub(face, at));
      if (Math.abs(look[1]) > 0.75 && !d.steep && frame !== 'eye') {
        let h = [look[0], 0, look[2]];
        if (this.w.tr) {
          // along the bark, leaning in toward it, on the side the way leads
          const out = norm([at[0] - this.w.tr.x, 0, at[2] - this.w.tr.z]); let side = [out[2], 0, -out[0]];
          if (dot(side, h) < -0.02) side = scale(side, -1);
          h = add(side, scale(out, -0.5));
        }
        else if (len(h) < 0.05) h = [0, 0, -1];
        face = add(at, add(scale(norm(h), 10), [0, Math.sign(look[1]) * 6, 0]));
      }
      const me = this.me = this.sim.spawn({ frame, team: 0, human: true, p: FRAMES[frame].fixed ? at : this.w.free(at, FRAMES[frame].r + 0.5), face, kit: d.kit || FRAMES[frame].kit || [], name: SPEAKERS[d.as] || '', look: d.as });
      this.sim.me = me;
      me.dmgMul = 1; this.sim.dmgMul = Math.max(0.55, 1 - (this.tries || 0) * 0.15);
      this.spawnLore();
      this.ev('scene', { place: d.place, env: d.env || this.w.env, fresh: true });
    } else {
      for (const b of this.sim.bodies) if (b !== this.me && !b.who && !b.lore) this.sim.remove(b);
      this.sim.bodies = this.sim.bodies.filter(b => !b.gone); this.sim.shots = [];
      const me = this.me;
      me.hp = me.max; me.en = me.maxEn; me.burn = 0; me.line = null; me.fixed = !!me.def.fixed; me.ghost = false; me.ballistic = false; me.flow = null; me.speedMul = 1; me.freeJet = false; me.invuln = false; me.noLine = false; me.noJet = false;
      const kit = d.kit || me.def.kit || [];
      if (kit.join() !== me.kit.join()) { me.kit = kit.slice(); me.wi = 0; me.ammo = kit.map(() => 999); }
      if (d.warp) { me.p = [...this.at(d.at)]; me.pp = [...me.p]; me.v = [0, 0, 0]; me.q = qlook(sub(this.at(d.face || 'look'), me.p), this.w.up); me.pq = [...me.q]; }
      this.ev('scene', { place: d.place, env: d.env || this.w.env, fresh: false });
    }
    if (typeof this.fx.fire === 'string') this.fx.fire = this.at(this.fx.fire);
    this.me.invuln = !!d.safe; this.me.speed = d.speed || this.me.def.speed;
    if (d.freeJet) this.me.freeJet = true;
    if (d.noLine) this.me.noLine = true;
    if (this.w.inside.length) { this.me.speed = d.speed || Math.min(this.me.speed, 11); this.me.noLine = true; this.me.jetMul = 0.5; }
    this.stageCast(d.cast || {}, fresh);
    (d.do || [{ t: 'talk' }]).forEach((t, k) => this.tasks.push({ ...t, k, n: 0, of: 1, done: false, on: false, items: [] }));
    this.seq = !d.all;
    d.setup?.(this);
    this.say(beat.say);
    this.next();
    this.ev('beat', { i, id: beat.id, goal: beat.goal });
  }

  at(a) {
    if (Array.isArray(a)) return a;
    if (typeof a === 'function') return a(this);
    if (a === 'me') return this.me.p;
    if (this.cast?.[a]) return this.cast[a].p;
    const m = this.w.marks[a];
    if (!m) throw new Error(`No mark ${a} in ${this.d.place}`);
    return m;
  }
  /** A point relative to the player: right, up, forward. */
  rel(x, y, z) { const q = this.me.q; return this.w.free(add(this.me.p, qrot(q, [x, y, -z])), 2); }

  stageCast(cast, fresh) {
    for (const k of Object.keys(this.cast)) if (!(k in cast)) { this.sim.remove(this.cast[k]); delete this.cast[k]; }
    let j = 0;
    const inside = this.w.inside.length > 0, sp = inside ? 0.45 : 1;
    for (const [who, spec] of Object.entries(cast)) {
      const c = typeof spec === 'string' || Array.isArray(spec) ? { at: spec } : spec;
      const slot = [(j % 2 ? 1 : -1) * (5 + (j >> 1) * 3) * sp, ((j % 3) - 1) * 2.5 * sp, (4 + (j % 4) * 3) * sp];
      let p = c.at ? this.at(c.at) : null;
      if (p && c.off) p = add(p, c.off);
      else if (p && typeof c.at === 'string' && !c.exact) { const a = j * 2.4 + 0.6; p = add(p, [Math.cos(a) * 5 * sp, ((j % 3) - 1) * 1.5 * sp, Math.sin(a) * 5 * sp]); }
      if (!p) p = this.rel(slot[0], slot[1], -slot[2] - 4);
      if (!c.fixed) {
        p = this.w.free(p, 1.2);
        // nobody stands in the player's face
        if (c.at && !c.exact && dist(p, this.me.p) < (inside ? 3.5 : 5)) { const f = fwd(this.me.q), a = Math.atan2(f[2], f[0]) + (j % 2 ? 0.7 : -0.7) + (j >> 1) * 0.3, R = inside ? 5 : 8; p = this.w.free([this.me.p[0] + Math.cos(a) * R, this.me.p[1], this.me.p[2] + Math.sin(a) * R], 1.2); }
      }
      let b = this.cast[who];
      if (!b) {
        const foe = c.foe;
        b = this.cast[who] = this.sim.spawn({ def: foe ? FOES[foe] : c.fight ? { ...FOES.ally, gun: c.fight === true ? 'ebolt' : c.fight } : PERSON, team: c.team ?? 0, p, face: this.me.p, name: SPEAKERS[who] || c.name || who, look: c.look || who, x: { who, keep: true, kind: foe || 'person', dmgMul: 0.6, noTarget: !c.fight } });
        if (inside) b.speed = 12;
      } else if (c.warp && c.at) { b.p = [...p]; b.pp = [...p]; }
      b.look = c.look || who; b.pose = c.pose || ''; b.mount = c.mount || ''; b.slot = slot; b.arrived = false; b.fixed = !!c.fixed; b.ghost = !!c.ghost;
      b.ai = c.fight ? 'strafe' : 'idle'; b.noTarget = !c.fight; b.passive = !c.fight; b.leash = 90; b.range = 160;
      if (c.fight && !b.kit.length) { b.kit = [c.fight === true ? 'ebolt' : c.fight]; b.ammo = [999]; }
      b.hp = b.max; b.alive = true; b.got = false; b.noMark = false; b.hook = false; b.fall = null; b.hold = null; b.front = false; b.gaze = c.lookAt ? this.at(c.lookAt) : null; b.pin = false; b.invuln = false;
      if (c.at && !c.follow) { b.follow = 0; b.dest = p; b.pace = c.pace || 1; b.lookAt = c.lookAt ? this.at(c.lookAt) : this.me.p; if (fresh || c.fixed) { b.p = [...p]; b.pp = [...p]; b.q = qlook(sub(b.lookAt, p), this.w.up); b.pq = [...b.q]; } }
      else { b.follow = this.me.id; b.dest = null; b.lookAt = null; }
      if (c.speed) b.speed = c.speed;
      j++;
    }
  }

  spawnLore() {
    const spots = this.w.lore || [];
    // each record lives in the first place of the chapter that has room for it, round robin
    const places = [...new Set(this.ch.beats.map((_, i) => this.def(i).place))].filter(p => loreSpots(p).length);
    this.ch.lore.forEach((l, k) => {
      if (!places.length || places[k % places.length] !== this.d.place) return;
      const key = `${this.n}.${l.id}`; if (this.lore.has(key)) return;
      const p = spots[Math.floor(k / places.length) % spots.length];
      this.sim.spawn({ def: THING, team: 9, p: this.w.free(p, 1.5), x: { lore: l, key, kind: 'lore', noHook: true } });
    });
  }

  // ------------------------------------------------------------ dialogue
  say(lines, front) { if (front) this.queue.unshift(...lines); else this.queue.push(...lines); }
  get talking() { return !!this.line || this.queue.length > 0; }
  skipLine() { if (this.line) { this.line = null; this.gap = 0.1; this.ev('hush'); } }
  hush() { this.queue = []; this.skipLine(); }
  stepVoice(dt) {
    if (this.line) { this.line.t += dt; if (this.line.t >= this.line.dur) { this.line = null; this.gap = T.subGapS; } return; }
    if ((this.gap -= dt) > 0 || !this.queue.length) return;
    const l = this.queue.shift();
    const dur = this.quick ? 0.25 : (this.o.dur?.(l) || lineTime(l)) * this.pace;
    this.line = { who: l[0], name: SPEAKERS[l[0]] || '', text: l[1], v: l[2], face: l[3], t: 0, dur };
    this.ev('line', { line: this.line });
  }

  // ------------------------------------------------------------ tasks
  next() {
    for (const t of this.tasks) {
      if (t.done) continue;
      if (!t.on) { t.on = true; t.time = 0; TASKS[t.t].start?.(this, t); if (t.hint) this.hint = t.hint; if (t.goal) this.ev('goal', { goal: t.goal }); t.begin?.(this, t); }
      if (this.seq) break;
    }
  }
  get active() { return this.tasks.filter(t => t.on && !t.done); }

  thing(t, p, o = {}) {
    const b = this.sim.spawn({ def: { ...THING, hp: o.hp || 50, r: o.r || 2, fixed: !o.free, speed: o.speed || 0 }, team: 9, p, x: { kind: o.kind || 'mark', task: t, label: o.label || t.label || '', shootable: !!o.shoot, hook: !!o.hook, noHook: !o.hook, s: o.s || 1, ...o.x } });
    t.items.push(b); return b;
  }
  points(t) {
    let pts = typeof t.at === 'function' ? t.at(this) : t.at;
    if (pts === undefined) pts = [this.rel(0, 0, 60)];
    if (typeof pts === 'string' || typeof pts[0] === 'number') pts = [pts];
    pts = pts.map(p => this.at(p));
    if (t.spread) { const c = pts[0], n = t.count || 5; pts = Array.from({ length: n }, (_, i) => this.w.free(madd(c, this.r.dir(), t.spread * (0.5 + 0.5 * this.r())), 3)); }
    return pts;
  }
  foe(kind, p, o = {}) {
    const b = this.sim.spawn({ foe: kind, team: o.team ?? 1, p: this.w.free(this.at(p), Math.min(FOES[kind].r, 6) + 1), face: this.me.p, hp: o.hp, look: o.look, name: o.name, x: { range: 600, mount: o.mount, ...(o.x || {}) } });
    if (this.me.fixed) { b.keepAt = 40; b.dmgMul = 0.5; }
    if (this.w.inside.length) { b.speed = Math.min(b.speed, 9); b.keepAt = 12; }
    if (o.floor) b.floor = o.floor;
    return b;
  }
  award(n, why) { this.score += n; if (why) this.ev('award', { n, why }); }

  killed(sim, o, by) {
    if (o === this.me) { this.state = 'dead'; this.deaths++; this.tries = (this.tries || 0) + 1; this.deadT = 0; this.hush(); this.ev('dead'); return; }
    if (o.team === 1 && o.def.score) { this.kills++; this.award(o.def.score); }
    if (o.task) { o.task.n++; this.award(o.task.pts || 50); this.ev('got', { kind: o.kind, p: o.p }); }
  }

  step(sim, dt) {
    this.time += dt; this.bt += dt;
    if (this.state === 'dead') { this.deadT += dt; return; }
    if (this.state === 'done') return;
    const me = this.me;
    this.stepVoice(dt);
    // lore
    for (const b of sim.bodies) if (b.lore && b.alive && (dist(b.p, me.p) < 6 + me.r || (me.fixed && (b.seen = dot(fwd(me.q), norm(sub(b.p, me.p))) > 0.995 ? (b.seen || 0) + dt : 0) > 1))) {
      sim.remove(b); this.lore.add(b.key); this.found.push(b.key); this.award(100, b.lore.title);
      this.ev('lore', { key: b.key, title: b.lore.title }); this.say([b.lore.line], true);
    }
    if (this.carry) this.stepCarry(dt);
    if (this.tether) {
      const { b, L } = this.tether, d = sub(b.p, me.p), l = len(d);
      if (l > L) { const n = scale(d, 1 / l); acc(me.v, sub(b.v, me.v), Math.min(1, dt * 4)); acc(me.v, n, (l - L) * 3 * dt); }
    }
    for (const k in this.cast) { const b = this.cast[k]; if (b.dest && !b.pin && !(b.gaze && (b.pose === 'sit' || b.pose === 'pedal'))) b.lookAt = this.line && this.cast[this.line.who] && this.line.who !== k && dist(this.cast[this.line.who].p, b.p) < 30 ? this.cast[this.line.who].p : (b.gaze || me.p); }
    // great beasts shoulder the player aside instead of swallowing the view
    if (!me.fixed) for (const b of sim.bodies) if (b.def.bulk && b.alive && b.team === 1) {
      const d = sub(me.p, b.p), l = len(d), R = b.def.bulk + me.r;
      if (l < R && l > 0.01) { const n = scale(d, 1 / l); acc(me.p, n, Math.min(R - l, 30 * dt)); const into = -dot(me.v, n); if (into > 0) acc(me.v, n, into); }
    }
    this.gather(dt);
    this.prompt = null; this.meter = null;
    this.d.tick?.(this, dt);
    if (this.state === 'play') {
      for (const t of this.active) {
        t.time += dt;
        if (t.harry) harry(this, t, dt);
        if (TASKS[t.t].step(this, t, dt) && !t.done) { t.done = true; for (const b of t.items) if (b.alive && !t.keep) sim.remove(b); t.then?.(this, t); this.ev('task', { i: t.k }); }
      }
      this.next();
      if (this.tasks.every(t => t.done)) {
        this.state = 'end'; this.endT = 0; this.tries = 0;
        this.say(this.beat.end); this.d.won?.(this);
        for (const b of sim.bodies) if (b.team === 1 && b.alive && !b.who && !this.d.spare) { b.ai = 'flee'; b.team = 9; b.brain.token = false; b.tele = 0; }
        this.award(100);
        this.ev('won', { i: this.i, big: !this.tasks.every(t => t.t === 'talk' || t.t === 'ride') });
      }
    } else if (this.state === 'end') {
      this.endT += dt; this.d.after?.(this, dt);
      const linger = this.quick ? 0.1 : this.d.linger ?? 0.8;
      // Lines still waiting flow on into the next beat when the scene continues; before a cut they are heard out.
      const flows = this.i + 1 < this.ch.beats.length && !this.cuts(this.i + 1) && !this.d.after && !this.quick;
      if (this.endT > linger && (!this.talking || (flows && this.endT > 2.5))) this.advance();
    }
    me.in.use = false;
  }
  /** When the player stops to listen, companions drift round into view, the speaker nearest. */
  gather(dt) {
    const me = this.me, calm = this.state !== 'dead' && len(me.v) < 5 && this.talking && !this.tether && this.active.every(t => t.t === 'talk' || t.t === 'wait');
    this.calmT = calm ? (this.calmT || 0) + dt : 0;
    const keys = Object.keys(this.cast).filter(k => this.cast[k].follow && this.cast[k].ai === 'idle');
    if (this.calmT < 0.8) { if (len(me.v) > 8 || !this.active.every(t => t.t === 'talk' || t.t === 'wait')) { for (const k of keys) this.cast[k].hold = null; this.ring = null; } return; }
    if (!keys.length) return;
    const inside = this.w.inside.length > 0, R = inside ? 4.5 : 9;
    if (!this.ring) { const f = fwd(me.q), h = Math.hypot(f[0], f[2]); this.ring = { c: [...me.p], a: h > 0.2 ? Math.atan2(f[2], f[0]) : 0 }; }
    const sp = this.line?.who;
    keys.forEach((k, i) => {
      const b = this.cast[k];
      if (b.hold && (k !== sp || b.front)) return;
      const front = k === sp, side = i % 2 ? 1 : -1, a = this.ring.a + (front ? side * 0.18 : side * (0.45 + 0.28 * (i >> 1))), r = R * (front ? 0.8 : 1 + (i % 3) * 0.2);
      const p = this.w.free([this.ring.c[0] + Math.cos(a) * r, this.ring.c[1] + ((i % 3) - 1) * R * 0.12 - 0.3, this.ring.c[2] + Math.sin(a) * r], 1.2);
      if (this.w.clear(me.p, p)) { b.hold = p; b.front = front; }
    });
  }
  advance() {
    if (this.i + 1 >= this.ch.beats.length) { this.state = 'done'; this.ev('done'); return; }
    const line = this.line, rest = this.queue;
    this.enter(this.i + 1);
    if (line || rest.length) { this.line = line; this.queue = [...rest, ...this.queue]; }
  }
  cuts(i) { const a = this.d, b = this.def(i); return a.place !== b.place || a.as !== b.as || (a.frame || 'flier') !== (b.frame || 'flier') || !!b.cut || (a.env !== b.env && !!b.env); }
  skip() { if (this.state !== 'play') return; this.skipped++; for (const t of this.tasks) { if (!t.on) { t.on = true; } t.done = true; for (const b of t.items) this.sim.remove(b); } this.hush(); }
  retry() { this.enter(this.i, true); }

  /** Move the player along a path. */
  ride(path, dur, o = {}) { this.carry = { path: path.map(p => this.at(p)), dur, t: 0, ...o }; this.me.fixed = true; this.me.line = null; }
  stepCarry(dt) {
    const c = this.carry, me = this.me; me.lookT = (me.lookT || 0) - dt; c.t = Math.min(c.dur, c.t + dt);
    const u = c.ease === false ? c.t / c.dur : smooth(c.t / c.dur);
    const p = along(c.path, u);
    me.v = scale(sub(p, me.p), 1 / dt); me.p = p;
    if (c.look && !(me.lookT > 0)) qtoward(me.q, qlook(sub(typeof c.look === 'function' ? c.look(this) : c.look === 'ahead' ? along(c.path, Math.min(1, u + 0.05)) : this.at(c.look), p), this.w.up), (c.turn || 1) * dt);
    if (c.t >= c.dur && !c.hold) { this.carry = null; me.fixed = !!me.def.fixed; if (!me.fixed) me.v = scale(me.v, 0.3); }
  }

  /** What the HUD should point at. */
  objectives() {
    const out = [];
    for (const t of this.active) {
      for (const b of t.items) if (b.alive && !b.noMark && !b.got) out.push({ p: b.p, label: b.label, kind: t.t, b });
      if (t.foes) for (const b of t.foes) if (b.alive && b.team === 1 && !b.noMark) out.push({ p: b.p, label: '', kind: 'foe', b });
    }
    for (const b of this.harriers) if (b.alive && b.team === 1 && !b.noMark) out.push({ p: b.p, label: '', kind: 'foe', b });
    return out.concat(this.marks);
  }
  progress() {
    const t = this.active.find(t => t.of > 1 || t.t === 'hold');
    if (!t) return '';
    if (t.t === 'hold') return `${Math.ceil(Math.max(0, t.dur - t.time))}s`;
    return `${Math.min(t.n, t.of)} / ${t.of}`;
  }
}

export function along(path, u) {
  if (path.length === 1) return [...path[0]];
  const x = clamp(u, 0, 1) * (path.length - 1), i = Math.min(path.length - 2, Math.floor(x)), f = x - i;
  const p0 = path[Math.max(0, i - 1)], p1 = path[i], p2 = path[i + 1], p3 = path[Math.min(path.length - 1, i + 2)];
  return [0, 1, 2].map(k => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * f + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * f * f + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * f * f * f));
}

const near = (c, b, r) => dist(c.me.p, b.p) < r + c.me.r + (b.r || 0) * 0.5;
function spawnWave(c, t, wave) {
  for (const g of wave) {
    const [kind, n = 1, where, o = {}] = g;
    for (let i = 0; i < n; i++) {
      let p;
      if (where) p = madd(c.at(where), c.r.dir(), n > 1 || o.spread ? (o.spread || 15) : 0);
      else { const a = c.r.range(-1.3, 1.3), R = (o.R || 90) * (c.w.inside.length ? 0.3 : 1); p = c.rel(Math.sin(a) * R, c.r.range(-0.4, 0.4) * R, Math.cos(a) * R); }
      const b = c.foe(kind, p, { ...o, x: { wave: t, ...(o.x || {}) } });
      if (!b.floor) b.hp = b.max = b.hp * T.foeHpMul;
      if (FOES[kind].ai === 'boss' || o.boss) c.boss = b;
      t.foes.push(b); t.of++;
    }
  }
  c.ev('wave');
}

/** Foes that harry the player while another task goes on. They may be fought or outrun. */
function harry(c, t, dt) {
  if (c.quick || (t.hT = (t.hT ?? t.harryAfter ?? 2) - dt) > 0) return;
  t.hT = t.harryEvery || 6;
  c.harriers = c.harriers.filter(b => b.alive && b.team === 1);
  for (const b of c.harriers) if (dist(b.p, c.me.p) > 320) c.sim.remove(b);
  if (c.harriers.length >= (t.harryCap || 3) || (t.hN || 0) >= (t.harryMax || 8)) return;
  const pack = { foes: [], of: 0 }, boss = c.boss;
  spawnWave(c, pack, [t.harry[(t.hI = (t.hI ?? -1) + 1) % t.harry.length]]); c.boss = boss;
  for (const b of pack.foes) { b.hp = b.max = b.hp / T.foeHpMul; b.dmgMul = (b.dmgMul || 1) * T.harryDmgMul; b.wave = null; c.harriers.push(b); t.hN = (t.hN || 0) + 1; }
}

export const TASKS = {
  talk: { step: (c, t, dt) => {
    // ease the view round to whoever is speaking, unless the player is looking about
    const me = c.me, b = c.line && c.cast[c.line.who];
    if (!c.carry) me.lookT = (me.lookT || 0) - dt;
    if (b && b.dest && !b.fixed && t.time < 5 && !(me.lookT > 0) && c.w.id !== 'cabin' && dist(b.p, me.p) < 40 && dist(b.p, me.p) > 2) {
      const d = norm(sub(add(b.p, [0, 0.5, 0]), me.p));
      if (dot(d, fwd(me.q)) < 0.93 && Math.abs(d[1]) < 0.8) qtoward(me.q, qlook(d, c.w.up), 0.9 * dt);
    }
    return !c.talking && t.time > (t.min || 0.5);
  } },
  wait: { step: (c, t) => t.time >= (c.quick ? 0.2 : t.dur) },
  until: { step: (c, t, dt) => !!t.fn(c, t, dt) },

  go: {
    start(c, t) { t.pts = c.points(t); t.of = t.pts.length; c.thing(t, t.pts[0], { kind: t.kind || 'gate', r: t.r || 8, s: t.r || 8 }); },
    step(c, t) {
      const b = t.items[t.items.length - 1];
      if (near(c, b, t.r || 8)) {
        c.sim.remove(b); t.n++; c.ev('gate', { p: b.p, n: t.n }); c.award(25);
        if (t.n >= t.of) return true;
        c.thing(t, t.pts[t.n], { kind: t.kind || 'gate', r: t.r || 8, s: t.r || 8 });
      }
      return false;
    },
  },
  collect: {
    start(c, t) {
      const pts = t.who ? t.who : c.points(t); t.of = t.need || pts.length;
      pts.forEach((p, i) => {
        if (t.who) { const b = c.cast[t.who[i]]; b.follow = 0; b.dest = null; b.task = null; b.label = b.name; b.fixed = false; b.got = false; b.noMark = false; b.fall = t.fall; t.items.push(b); t.keep = true; }
        else c.thing(t, c.w.free(p, 1.5), { kind: t.kind || 'pack', r: t.r || 1.5, s: t.s || 1, x: { drift: t.drift ? scale(c.r.dir(), t.drift) : null, home: [...p] } });
      });
    },
    step(c, t, dt) {
      for (const b of t.items) {
        if (!b.alive || b.got) continue;
        const l = dist(b.p, c.me.p), R = (t.r || 1.5) + T.pickupM * (c.w.inside.length ? 0.5 : 1) + c.me.r;
        if (t.who) b.p = add(b.p, scale(b.fall || [0, 0, 0], dt));
        else if (l < (c.w.inside.length ? R * 1.3 : Math.max(R * 1.5, T.pickupPullM))) acc(b.p, norm(sub(c.me.p, b.p)), Math.min(l, (c.w.inside.length ? 12 : 40) * dt));
        else if (b.drift) b.p = madd(b.home, b.drift, Math.sin(t.time * 0.5 + b.id));
        if (l < R) {
          b.got = true; t.n++; c.award(t.pts || 40); c.ev('got', { kind: b.kind, p: [...b.p] });
          if (t.who) { b.noMark = true; b.fall = null; if (t.board) { c.sim.remove(b); delete c.cast[b.who]; } else { b.follow = c.me.id; b.pose = ''; } }
          else c.sim.remove(b);
          t.each?.(c, b, t);
        }
      }
      return t.n >= t.of || (t.max && t.time > t.max);
    },
  },
  use: {
    start(c, t) {
      const pts = t.who ? t.who.map(w => c.cast[w].p) : c.points(t); t.of = t.need || pts.length;
      pts.forEach((p, i) => {
        if (t.who) { const b = c.cast[t.who[i]]; b.label = t.label || b.name; b.got = false; b.noMark = false; t.items.push(b); t.keep = true; }
        else c.thing(t, c.w.free(p, 1), { kind: t.kind || 'console', r: t.r || 1.5, s: t.s || 1, label: t.labels?.[i] || t.label, x: { idx: i, face: t.face } });
      });
    },
    step(c, t, dt) {
      let best = null, bd = 1e9;
      for (const b of t.items) { if (!b.alive || b.got) continue; const l = dist(b.p, c.me.p); if (l < (t.reach || (c.w.inside.length ? 4.5 : 9)) + c.me.r + b.r && l < bd) { bd = l; best = b; } }
      if (!best) { c.hold = 0; return t.n >= t.of; }
      const need = t.hold ?? 0.5;
      c.prompt = { label: best.label || 'Use', b: best, hold: need > 0.5 };
      if (c.me.in.use || c.me.in.useHeld) c.hold += dt; else c.hold = Math.max(0, c.hold - dt * 2);
      if (c.me.in.use && need <= 0.5) c.hold = need;
      if (need > 0.5) c.meter = { label: best.label, v: c.hold / need };
      if (c.hold >= need) {
        c.hold = 0; best.got = true; t.n++; c.award(t.pts || 40); c.ev('used', { kind: best.kind, p: [...best.p], snd: t.snd });
        if (t.who) best.noMark = true; else if (!t.stay) c.sim.remove(best); else { best.noMark = true; best.spent = true; t.keep = true; }
        if (t.pick) { c.choice = best.idx; return (t.each?.(c, best, t), true); }
        t.each?.(c, best, t);
      }
      return t.n >= t.of;
    },
  },
  shoot: {
    start(c, t) { const pts = c.points(t); t.of = t.need || pts.length; for (const p of pts) c.thing(t, c.w.free(p, (t.r || 3) * 0.8), { kind: t.kind || 'target', hp: t.hp || 40, r: t.r || 3, s: t.s || 1, shoot: true, x: { home: [...p], only: t.only } }); },
    step(c, t, dt) {
      if (t.move) for (const b of t.items) if (b.alive) { const p = t.move(c, b, t.time); b.v = scale(sub(p, b.p), 1 / dt); b.p = p; }
      return t.n >= t.of;
    },
  },
  look: {
    start(c, t) {
      const pts = t.who ? [].concat(t.who).map(k => c.cast[k] || c.s[k]) : c.points(t); t.of = pts.length;
      for (const p of pts) { if (p.p) { p.scan = 0; p.label = t.label || p.name; t.items.push(p); t.keep = true; } else c.thing(t, p, { kind: t.kind || 'scan', r: t.r || 10, s: t.s || 1, x: { scan: 0 } }); }
    },
    step(c, t, dt) {
      const f = fwd(c.me.q);
      for (const b of t.items) {
        if (!b.alive || b.got) continue;
        if (t.move) b.p = t.move(c, b, t.time);
        const d = sub(b.p, c.me.p), l = len(d), cos = dot(d, f) / (l || 1);
        const tol = Math.cos(Math.max((t.cone || 9) * Math.PI / 180, Math.atan((b.r || 2) / l)));
        if (cos > tol && (!t.within || l < t.within)) {
          b.scan += dt / (c.quick ? 0.3 : t.dur || 1.5);
          c.meter = { label: b.label || 'Observing', v: Math.min(1, b.scan) };
          if (b.scan >= 1) { b.got = true; b.noMark = true; t.n++; c.award(50); c.ev('scan', { p: [...b.p] }); if (!t.who && !t.keep) c.sim.remove(b); t.each?.(c, b, t); }
          break;
        }
      }
      return t.n >= t.of;
    },
  },
  hook: {
    start(c, t) {
      if (t.who) { for (const k of [].concat(t.who)) { const b = c.cast[k] || c.s[k]; b.hook = true; b.noHook = false; b.label = t.label || b.name; b.follow = 0; b.dest = null; b.held = 0; t.items.push(b); } t.keep = true; t.of = t.items.length; }
      else { const pts = c.points(t); t.of = pts.length; for (const p of pts) c.thing(t, p, { kind: t.kind || 'anchor', r: t.r || 3, s: t.s || 1, hook: true, x: { anchor: !t.pull, mass: t.pull ? 1 : 10 } }); }
      for (const b of t.items) { b.got = false; b.noMark = false; }
      if (c.me.fixed) c.me.lineFromRest = true;
    },
    step(c, t, dt) {
      const L = c.me.line;
      for (const b of t.items) {
        if (b.got) continue;
        const on = L && L.on && L.target === b.id;
        if (on) { b.held = (b.held || 0) + dt; if (t.dur) c.meter = { label: t.label || 'Holding', v: Math.min(1, b.held / t.dur) }; }
        if (t.pull && on && dist(b.p, c.me.p) > 8) { acc(b.p, norm(sub(c.me.p, b.p)), 22 * dt); }
        if (t.pull && on) b.anchor = false;
        const ok = t.pull ? (b.held > 0 && dist(b.p, c.me.p) < 10 + c.me.r) : (b.held || 0) >= (t.dur || 0.01) && b.held > 0;
        if (ok) { b.got = true; b.hook = false; b.noMark = true; t.n++; c.award(60); c.ev('got', { kind: 'hook', p: [...b.p] }); if (!t.stay) c.sim.dropLine(c.me); if (t.who && b.who) { b.follow = c.me.id; b.pose = ''; } else if (!t.keep) c.sim.remove(b); t.each?.(c, b, t); }
      }
      return t.n >= t.of;
    },
  },
  fight: {
    start(c, t) { t.foes = []; t.of = 0; t.w = 0; spawnWave(c, t, t.waves[0]); },
    step(c, t, dt) {
      let left = 0, down = 0;
      for (const b of t.foes) {
        if (b.alive && b.floor && b.hp <= b.max * b.floor + 0.5) { b.ai = 'flee'; b.team = 9; b.brain.token = false; b.tele = 0; b.fled = true; c.award(b.def.score || 100); c.ev('fled', { id: b.id }); if (b.who || t.stay) { b.ai = 'idle'; b.passive = true; } }
        if (b.alive && b.team === 1) left++; else down++;
      }
      t.n = down;
      if (left <= (t.overlap || 0) && t.w + 1 < t.waves.length) { spawnWave(c, t, t.waves[++t.w]); return false; }
      if (t.max && t.time > t.max) return true;
      if (c.me.fixed) for (const b of t.foes) if (b.alive && b.team === 1) {
        // foes that hide from a gunner who cannot move come out into the open
        b.hid = c.w.clear(c.me.p, b.p) ? 0 : (b.hid || 0) + dt;
        if (b.hid > 4) { b.hid = 0; b.p = c.w.free(add(c.me.p, t.open ? madd(t.open, c.r.dir(), 25) : qrot(c.me.q, [0, 10, -70])), 3); b.pp = [...b.p]; }
      }
      return left === 0;
    },
  },
  hold: {
    start(c, t) { t.foes = []; t.of = 1; t.sp = t.first ?? 1; if (t.at) c.thing(t, c.points(t)[0], { kind: 'zone', r: t.r || 30, s: t.r || 30 }); },
    step(c, t, dt) {
      const z = t.items[0];
      if (z && !near(c, z, t.r || 30)) { t.time -= dt; c.prompt = { label: 'Return to the marked area', info: true }; }
      c.meter = { label: t.label || 'Hold on', v: t.time / t.dur };
      if (t.spawn && (t.sp -= dt) <= 0) {
        t.sp = t.every || 4;
        if (t.foes.filter(b => b.alive && b.team === 1).length < (t.cap || 5)) { const of = t.of; spawnWave(c, t, [t.spawn[(t.k2 = (t.k2 || 0) + 1) % t.spawn.length]]); t.of = of; }
      }
      return t.time >= (c.quick ? Math.min(3, t.dur) : t.dur);
    },
  },
  // rhythmic effort: press in time with the pulse
  work: {
    start(c, t) { t.v = 0; t.ph = 0; t.of = 1; },
    step(c, t, dt) {
      const I = c.me.in, per = t.per || 0.9;
      t.ph = (t.ph + dt / per) % 1;
      const hit = I.use || (I.fire && !t.fh) || (I.jet && !t.jh); t.fh = I.fire; t.jh = I.jet;
      const good = Math.abs(t.ph - 0.5) < 0.2;
      if (hit) { t.v += (good ? 1 : 0.45) / (t.beats || 10); c.ev('stroke', { good }); if (good) c.award(10); }
      t.v = Math.max(0, t.v - dt * 0.01);
      c.meter = { label: t.label || 'Work', v: Math.min(1, t.v), beat: t.ph, good };
      c.prompt = { label: t.label || 'Work', work: true };
      c.s.work = t.v;
      return t.v >= 1;
    },
  },
  ride: {
    start(c, t) { c.ride(t.path, c.quick ? 1 : t.dur, { look: t.look, turn: t.turn, ease: t.ease, hold: t.holdEnd }); },
    step: (c, t) => !c.carry || c.carry.t >= c.carry.dur,
  },
  // shake something off by rolling or dashing
  spin: {
    start(c, t) { t.v = 0; t.of = 1; t.q = [...c.me.q]; },
    step(c, t, dt) {
      const a = upv(t.q), b = upv(c.me.q), f0 = fwd(t.q), f1 = fwd(c.me.q);
      t.v += (Math.acos(clamp(dot(a, b), -1, 1)) + Math.acos(clamp(dot(f0, f1), -1, 1)) * 0.5) / (t.turn || 9);
      if (c.me.in.dash || c.me.dashCd > T.dashCooldownS - dt * 1.5) t.v += 0.2;
      t.q = [...c.me.q];
      c.meter = { label: t.label || 'Spin', v: Math.min(1, t.v) };
      return t.v >= 1;
    },
  },
  // get a set distance from a point
  away: {
    start(c, t) { t.from = [...c.at(t.from || 'me')]; t.of = 1; if (t.dir) c.thing(t, madd(t.from, t.dir, t.d + 15), { kind: 'gate', r: 16, s: 16 }); },
    step(c, t) { const d = t.fn ? t.fn(c) : dist(c.me.p, t.from); c.meter = { label: t.label || 'Distance', v: clamp(d / t.d, 0, 1) }; return d >= t.d; },
  },
};

// ---------------------------------------------------------------- autopilot for tests, demos and attract mode
export function autopilot(c, dt) {
  const me = c.me, I = me.in, sim = c.sim;
  I.fire = false; I.jet = false; I.useHeld = false; I.aim = null; halt(me);
  if (c.state !== 'play') { I.line = false; return; }
  const t = c.active.find(t => t.t !== 'talk' && t.t !== 'wait' && t.t !== 'ride') || c.active[0];
  if (!t) return;
  const aim = (p, rate = 5) => { me.lookT = 0.5; return face(sim, me, p, dt, rate); };
  const fly = (p, stop = 1) => { const l = dist(me.p, p); if (!me.fixed) { goTo(sim, me, p, 1, stop); if (l < 30 && !sim.w.clear(me.p, p) && !c.w.path) { I.my = 1; I.mx = 0.6; } I.jet = l > 60 && me.en > 20; } return l; };
  const shoot = (b) => {
    if (!me.kit.length) { fly(b.p, 2); if (dist(me.p, b.p) < 6) I.melee = true; return; }
    let wi = me.kit.findIndex(k => !W[k].splash); if (wi < 0 || b.r > 3) wi = 0;
    if (W[me.kit[wi]] && dist(me.p, b.p) > W[me.kit[wi]].speed * W[me.kit[wi]].life * 0.8) wi = me.kit.reduce((m, k, i) => (W[k].speed * W[k].life > W[me.kit[m]].speed * W[me.kit[m]].life ? i : m), wi);
    if (b.only) wi = me.kit.indexOf(b.only);
    if (wi !== me.wi && wi >= 0) I.swap = wi;
    const w = W[me.kit[me.wi]], at = sim.lead(me.p, me.v, b, w.speed);
    const cs = aim(at, 6);
    if (cs > 0.97 && dist(me.p, b.p) < w.speed * w.life * 0.95) { I.fire = true; I.aim = norm(sub(at, me.p)); }
  };
  const live = t.items.filter(b => b.alive && !b.got).sort((a, b) => dist(a.p, me.p) - dist(b.p, me.p));
  const b = live[0];
  const foe = (t.foes || []).filter(f => f.alive && f.team === 1).sort((a, b) => dist(a.p, me.p) - dist(b.p, me.p))[0];
  if (t.auto) return t.auto(c, t, dt, { aim, fly, shoot });
  if (t.t === 'ride' && t.harry && me.kit.length) { const f = c.harriers.filter(f => f.alive && f.team === 1).sort((a, b) => dist(a.p, me.p) - dist(b.p, me.p))[0]; if (f) shoot(f); return; }
  switch (t.t) {
    case 'go': case 'collect': if (b) { aim(b.p); fly(b.p, 0.5); } break;
    case 'use': if (b) { aim(b.p); if (fly(b.p, 3) < (t.reach || 4) + me.r + b.r) { I.useHeld = true; } } break;
    case 'shoot': if (b) { const w = W[me.kit[0]] || { speed: 10, life: 0.5 }; const R = Math.min(50, w.speed * w.life * 0.6); if (dist(me.p, b.p) > R || !sim.w.clear(me.p, b.p)) fly(b.p, 4); shoot(b); } break;
    case 'look': if (b) { aim(b.p, 3); if (t.within && dist(me.p, b.p) > t.within * 0.8) fly(b.p, 5); } break;
    case 'hook': if (b) {
      const cs = aim(b.p, 5); const l = dist(me.p, b.p);
      if (l > T.lineRangeM * 0.8 && !me.fixed) { I.line = false; fly(b.p, 5); }
      else if (me.line) { I.line = true; if (!t.pull) I.mz = 0.5; }
      else I.line = cs > 0.99 && !me.lineHeld;
    } break;
    case 'fight': case 'hold':
      if (foe) {
        const l = dist(me.p, foe.p), w = W[me.kit[me.wi]] || { speed: 10, life: 0.5 }, R = Math.min(45, w.speed * w.life * 0.6) + foe.r;
        if (t.t === 'hold' && b && dist(me.p, b.p) > (t.r || 30) * 0.6) fly(b.p, 3);
        else if (!me.fixed) { if (l > R || !sim.w.clear(me.p, foe.p)) fly(foe.p, R * 0.7); else { I.mx = Math.sin(c.time * 0.8) > 0 ? 0.7 : -0.7; I.mz = l < R * 0.5 ? -0.8 : 0; } }
        shoot(foe);
      } else if (b) { aim(b.p); fly(b.p, 5); }
      break;
    case 'work': if (Math.abs(t.ph - 0.5) < 0.05 && !t.pressed) { I.use = true; t.pressed = true; } if (t.ph < 0.3) t.pressed = false; break;
    case 'spin': I.roll = 2.6 * dt; break;
    case 'away': { const d = t.dir ? t.dir : norm(sub(me.p, t.from)); const p = madd(me.p, len(sub(me.p, t.from)) < 1 && !t.dir ? fwd(me.q) : d, 100); aim(p); fly(p); I.jet = true; } break;
  }
}
