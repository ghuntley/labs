// Runs one chapter: scenes, dialogue, exploration and set pieces. No DOM, no rendering.
import { T, FEEL } from './tuning.js';
import { layout, mark } from './layouts.js';
import { moveBody, findPath, free, clearLine } from './nav.js';
import { makeEngine } from './engines.js';
import { approach, dampAngle, dist2 } from './util.js';

export const readSec = l => Math.max(T.readMinSec, l.t.length / T.readCps);
const SEATED = new Set(['sit', 'recline', 'lie']);
const LINGER = { fade: 1.4, freeze: 1.2 };
export const REMOTE = new Set(['phone', 'radio', 'tv', 'intercom', 'echo']);
const rooted = a => SEATED.has(a.pose) || a.pose === 'crouch';
export const IDLE = { x: 0, y: 0, wx: 0, wz: 0, act: false, hold: false, pick: -1, echo: false };

export function* walk(body) { for (const b of body || []) { yield b; if (b.opts) for (const o of b.opts) yield* walk(o.body); } }
export function looksOf(sc) {
  const out = new Set([sc.play.look, ...sc.cast.map(c => c.look)]);
  const scan = body => { for (const b of walk(body)) if (b.c === 'enter') out.add(b.a[0].split('/').pop()); };
  for (const st of sc.steps) { scan(st.body); scan(st.pre); for (const s of st.spots || []) scan(s.body); if (st.engine === 'sneak') out.add('sec'); }
  return [...out];
}

export class Game {
  // voice(line) -> seconds or 0 when there is no recording. o.manual: wait for the player between lines.
  constructor(ch, o = {}) {
    this.ch = ch; this.o = o; this.ev = []; this.score = o.score || 0; this.clues = o.clues ? [...o.clues] : [];
    this.mode = 'load'; this.t = 0; this.auto = !!o.auto; this.manual = !!o.manual; this.stats = { right: 0, wrong: 0, clues: 0, games: 0 };
    this.enter(Math.min(Math.max(0, o.scene || 0), ch.scenes.length - 1), o.step || 0);
  }
  emit(type, d = {}) { this.ev.push({ type, ...d }); }
  drain() { const e = this.ev; this.ev = []; return e; }
  add(n) { this.score = Math.max(0, this.score + Math.round(n)); }

  // ------------------------------------------------------------ scenes
  actor(c) { const [x, z, yaw] = mark(this.L, c.at); return { id: c.who, who: c.who, look: c.look, x, z, yaw, home: yaw, speed: 0, pose: c.pose && c.pose !== 'idle' ? c.pose : '', layer: c.layer || '', path: null, at: c.at }; }
  enter(i, skip = 0) {
    this.si = i; const sc = this.sc = this.ch.scenes[i]; this.L = layout(sc.set);
    this.p = this.actor(sc.play); this.actors = new Map(sc.cast.map(c => [c.who, this.actor(c)]));
    this.follow = new Set(sc.follow || []); this.echo = false; this.fx = {}; this.linger = 0; this.held = false; this.stack = []; this.line = null; this.choice = null; this.eng = null; this.spots = []; this.cueQ = []; this.cue = null; this.cueWait = 0;
    this.stepI = -1; this.step_ = null; this.buf = 0; this.mode = 'load'; this.skip = skip; this.camYaw = this.p.yaw; this.sceneT = 0;
    this.emit('scene', { sc, i });
  }
  // The view calls this once the set is ready.
  begin() {
    if (this.mode !== 'load') return;
    const n = Math.max(0, Math.min(this.skip, this.sc.steps.length - 1));
    for (let k = 0; k < n; k++) this.replay(this.sc.steps[k]);
    this.stepI = n - 1; this.skip = 0; this.at = this.o.at || 0; this.o = { ...this.o, at: 0 }; this.next(); this.at = 0;
  }
  // Re-apply the staging of steps already played, for resuming mid-scene.
  replay(st) {
    const run = body => { for (const b of body || []) { if (b.c) this.cmd(b, true); else if (b.opts) run(b.opts[0].body); else if (st.k === 'talk') this.gather(b); } };
    this.step_ = st; run(st.body); run(st.pre); this.step_ = null;
    if (st.k === 'game') { this.step_ = st; for (const q of st.asks || []) this.gather(q); this.step_ = null; }
    if (st.k === 'explore') { for (const f of st.follow || []) this.follow.add(f); this.stand(); for (const s of st.spots) if (s.kind !== 'see') { this.place(this.p, s.at); run(s.body); } }
    if (st.k === 'game' && st.cfg.to) this.place(this.p, st.cfg.to);
    let k = 0; for (const a of this.actors.values()) if (this.follow.has(a.id)) this.beside(a, k++);
    this.camYaw = this.p.yaw;
  }
  place(a, at) { const [x, z, yaw] = mark(this.L, at); Object.assign(a, { x, z, yaw, home: yaw, at, path: null }); }
  crowded(a, x, z, r = T.spaceM) { for (const o of [this.p, ...this.actors.values()]) if (o !== a && !o.leaving && Math.hypot(o.x - x, o.z - z) < r) return true; return false; }
  beside(a, k = 0) {
    for (const o of [2.4, -2.4, 1.6, -1.6, 3.14, 0.8, -0.8, 0]) {
      const an = this.p.yaw + o + k * 0.5, x = this.p.x + Math.sin(an) * 1.4, z = this.p.z + Math.cos(an) * 1.4;
      if (free(this.L, x, z, T.bodyM) && !this.crowded(a, x, z)) { Object.assign(a, { x, z, yaw: Math.atan2(this.p.x - x, this.p.z - z), path: null }); return; }
    }
    Object.assign(a, { x: this.p.x, z: this.p.z, path: null });
  }
  // Stands `a` within talking distance of `b`, on the side `a` comes from.
  approach(a, b) {
    const from = rooted(b) ? b.yaw : Math.atan2(a.x - b.x, a.z - b.z);
    for (const gap of [T.talkGapM, 1.5, 2.8]) for (const o of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, 3.14]) {
      const x = b.x + Math.sin(from + o) * gap, z = b.z + Math.cos(from + o) * gap;
      if (!free(this.L, x, z, T.bodyM + 0.1) || this.crowded(a, x, z, 1.1)) continue;
      if (!rooted(b) && !clearLine(this.L, b.x, b.z, x, z, 0.1)) continue;
      Object.assign(a, { x, z, yaw: Math.atan2(b.x - x, b.z - z), path: null, speed: 0, at: '' }); a.home = a.yaw;
      if (!rooted(b)) b.yaw = Math.atan2(x - b.x, z - b.z);
      return true;
    }
    return false;
  }
  // People who talk face to face are brought together, whoever can move.
  gather(l) {
    if (!l?.t || l.fx || this.sc.opt.apart) return;
    const a = this.who(l.w), p = this.p;
    if (!a || a === p || a.leaving || a.stay || a.path || p.path || dist2(a, p) <= T.gatherM) return;
    if (!rooted(a) && this.approach(a, p)) { if (a.pose === 'work') a.pose = ''; }
    else if (!rooted(p) && a.pose !== 'recline' && this.step_?.k !== 'explore') this.approach(p, a);
  }
  // Whoever speaks first in the lines ahead.
  opener(body) {
    for (const b of walk(body)) {
      if (b.c === 'enter' || b.c === 'go' || b.c === 'put' || b.c === 'pose') return null;
      if (b.t && !b.fx) { const a = this.who(b.w); if (a && a !== this.p) return b; }
    }
    return null;
  }
  // Nobody stands inside anybody else once a conversation begins.
  makeRoom() {
    const p = this.p;
    for (const a of this.actors.values()) {
      if (a.path || a.leaving) continue;
      if (dist2(a, p) < 0.8) { if (rooted(a)) { if (!rooted(p)) this.approach(p, a); } else this.approach(a, p); }
      else if (!rooted(a) && this.crowded(a, a.x, a.z, 0.7) && dist2(a, p) < T.gatherM) this.approach(a, p);
    }
  }
  // Companions step round in front of the player to talk.
  circle() {
    const p = this.p; let k = 0;
    for (const a of this.actors.values()) {
      if (!this.follow.has(a.id) || a.path || rooted(a) || dist2(a, p) > 6) continue;
      const s = k++ % 2 ? -1 : 1;
      for (const o of [0.9, 1.3, 0.5, 1.8]) {
        const an = p.yaw + o * s, x = p.x + Math.sin(an) * 1.9, z = p.z + Math.cos(an) * 1.9;
        if (free(this.L, x, z, T.bodyM) && !this.crowded(a, x, z, 1.1) && clearLine(this.L, p.x, p.z, x, z, 0.1)) { Object.assign(a, { x, z, yaw: Math.atan2(p.x - x, p.z - z), speed: 0, fp: null }); break; }
      }
    }
  }
  stand() { if (SEATED.has(this.p.pose)) this.p.pose = ''; }
  who(id) { return id === this.p.who ? this.p : this.actors.get(id) || null; }

  next() {
    this.stepI++; this.line = null; this.bi = 0; this.choice = null; this.eng = null; this.spots = []; this.stack = [];
    const st = this.step_ = this.sc.steps[this.stepI];
    if (!st) {
      if (this.si + 1 < this.ch.scenes.length) this.enter(this.si + 1);
      else { this.mode = 'end'; this.emit('end', { score: this.score }); }
      return;
    }
    this.emit('step', { st, i: this.stepI });
    if (st.k === 'talk') {
      const f = { body: st.body, i: 0 };
      while (f.i < Math.min(this.at, st.body.length - 1)) { const b = st.body[f.i++]; if (b.c) this.cmd(b, true); else if (b.opts) { for (const c of walk(b.opts[0].body)) if (c.c) this.cmd(c, true); else this.gather(c); } else this.gather(b); }
      // an opening narration may keep its distance; later ones start together
      if (this.stepI > 0) this.circle();
      if (this.stepI > 0 || f.i > 0) this.gather(this.opener(st.body.slice(f.i)));
      this.makeRoom();
      this.stack.push(f); this.advance();
    }
    else if (st.k === 'explore') {
      for (const c of st.pre || []) this.cmd(c);
      for (const f of st.follow || []) this.follow.add(f);
      this.stand(); this.setEcho(false);
      this.spots = st.spots.map((s, i) => { const [x, z, yaw] = mark(this.L, s.at); return { ...s, i, x, z, yaw, done: false }; });
      this.camYaw = this.p.yaw; this.mode = 'explore'; this.idleT = 0; this.route = null; this.grace = 0.3;
      this.cueQ = st.barks.map(l => l); this.cueWait = 1.5;
      if (this.at) {
        for (const s of this.spots) if (this.at & (1 << s.i)) { s.done = true; this.place(this.p, s.at); for (const c of walk(s.body)) if (c.c) this.cmd(c, true); }
        this.camYaw = this.p.yaw; this.cueQ = []; this.resume();
      }
    } else {
      this.setEcho(false);
      if (st.asks?.length) this.circle();
      for (const q of st.asks || []) this.gather(q);
      if (st.asks?.length) this.makeRoom();
      this.eng = makeEngine(st, { assist: this.o.assist }); this.mode = 'game'; this.endT = 0; this.mash = -9; this.cueQ = []; this.cue = null; this.cueWait = 0.6;
      if (st.cfg.to) { const [x, z] = mark(this.L, st.cfg.to); this.track = [[this.p.x, this.p.z], ...findPath(this.L, this.p.x, this.p.z, x, z)]; }
      else this.track = null;
      if (st.engine === 'sneak') this.camYaw = this.eng.p.yaw;
      this.emit('game', { eng: this.eng }); this.pump();
    }
  }

  // ------------------------------------------------------------ dialogue
  advance() {
    for (;;) {
      const f = this.stack[this.stack.length - 1];
      // an effect that closes a scene gets a moment to be seen
      if (this.linger && (!f || (this.stack.length === 1 && f.i >= f.body.length))) { this.mode = 'say'; this.lt = 0; this.ld = this.linger; this.linger = 0; this.held = true; return; }
      this.held = false;
      if (!f) { this.line = null; if (this.step_.k === 'explore') this.resume(); else this.next(); return; }
      const b = f.body[f.i++];
      if (!b) { this.stack.pop(); continue; }
      if (this.stack.length === 1) this.bi = f.i - 1;
      if (b.c) { this.cmd(b); continue; }
      if (b.opts) { this.choice = b; this.mode = 'choose'; this.ct = 0; this.line = null; this.emit('choose', { c: b }); return; }
      this.say(b); return;
    }
  }
  dur(l) { const v = this.o.voice?.(l) || 0; return v ? v + T.voiceGapSec : readSec(l); }
  say(l) {
    this.linger = 0; this.line = l; this.mode = 'say'; this.lt = 0; this.ld = this.dur(l); this.phone = l.fx === 'phone' || (this.phone && l.w === this.p.who && !l.fx);
    const a = this.who(l.w);
    if (a && a !== this.p && !l.fx) { a.face = true; this.last = a; if (!a.leaving) this.gather(l); }
    this.emit('say', { line: l });
  }
  choose(i) {
    const o = this.choice?.opts[i]; if (!o) return;
    this.choice = null; this.stack.push({ body: o.body, i: 0 }); this.emit('chose', { i }); this.advance();
  }
  setEcho(on) { if (this.echo === on) return; this.echo = on; this.emit('echo', { on }); }

  cmd({ c, a }, quiet = false) {
    const A = a[0] && this.who(a[0].split('/')[0]);
    switch (c) {
      case 'pose': if (A) { if (A.path) this.arrive(A); A.pose = a[1] === 'idle' ? '' : a[1]; if (SEATED.has(A.pose)) { const m = this.L.marks[A.at]; if (m && Math.hypot(m[0] - A.x, m[1] - A.z) < 3) this.place(A, A.at); } } break;
      case 'put': if (A) { if (a[1] === 'near' && A !== this.p) { this.approach(A, this.p); A.pose = ''; } else this.place(A, a[1]); } break;
      case 'stay': if (A) A.stay = a[1] !== 'off'; break;
      case 'go': if (A) { A.stay = false;
        let [x, z, yaw] = mark(this.L, a[1]);
        if (a[1] === 'near' && A !== this.p && Math.hypot(x - this.p.x, z - this.p.z) > 4) { const t = { ...A }; this.beside(t); x = t.x; z = t.z; yaw = t.yaw; }
        A.pose = ''; A.at = a[1]; A.dest = yaw; A.path = findPath(this.L, A.x, A.z, x, z); A.hurry = Math.hypot(x - A.x, z - A.z) > 8;
        // a long walk would leave the camera waiting: cut ahead to the last few steps
        if (quiet) this.arrive(A);
        else if (Math.hypot(x - A.x, z - A.z) > 6) { const q = A.path.length > 1 ? A.path[A.path.length - 2] : [A.x, A.z], d = Math.hypot(q[0] - x, q[1] - z) || 1, s = Math.min(d, 2.5) / d; A.x = x + (q[0] - x) * s; A.z = z + (q[1] - z) * s; A.path = [[x, z]]; A.hurry = false; A.yaw = Math.atan2(x - A.x, z - A.z); }
      } break;
      case 'enter': { const [who, look] = a[0].split('/'); const n = this.actor({ who, look: look || who, at: a[1] }); this.actors.set(who, n); break; }
      case 'leave': if (A && A !== this.p) { if (A.path && !quiet) A.leaving = true; else this.actors.delete(A.id); this.follow.delete(A.id); } break;
      case 'echo': this.echo = a[0] === 'on'; if (!quiet) this.emit('echo', { on: this.echo }); break;
      default: if (['dim', 'dark', 'fog', 'holo', 'warp', 'freeze', 'fade', 'color'].includes(c)) this.fx[c] = true;
    }
    if (!quiet) { if (LINGER[c] && this.line && !this.fast && !this.hushed && this.stepI === this.sc.steps.length - 1) this.linger = LINGER[c]; this.emit('cmd', { c, a }); }
  }
  arrive(A) { const e = A.path[A.path.length - 1]; A.x = e[0]; A.z = e[1]; A.path = null; A.speed = 0; if (A.dest != null) A.yaw = A.home = A.dest; if (A.leaving) this.actors.delete(A.id); }

  moveActors(dt) {
    let k = 0;
    for (const a of [this.p, ...this.actors.values()]) {
      if (a.path) {
        const [tx, tz] = a.path[0], dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz), sp = a.hurry ? 4.5 : T.npcMps;
        if (d <= sp * dt + 0.02) { a.x = tx; a.z = tz; a.path.shift(); if (!a.path.length) { a.path = [[tx, tz]]; this.arrive(a); } }
        else { a.x += dx / d * sp * dt; a.z += dz / d * sp * dt; a.speed = sp; a.yaw = dampAngle(a.yaw, Math.atan2(dx, dz), 10, dt); }
        continue;
      }
      if (a === this.p) continue;
      const d = dist2(a, this.p);
      if (this.follow.has(a.id) && !SEATED.has(a.pose)) {
        const gap = T.followGapM + k++ * 0.8;
        if (d > 25) { this.beside(a, k); continue; }
        if (d > gap + 0.6 || (a.speed > 0 && d > gap)) {
          a.rt = (a.rt || 0) - dt;
          if (a.rt <= 0 || !a.fp) { a.fp = findPath(this.L, a.x, a.z, this.p.x, this.p.z); a.rt = 0.4; }
          let w = a.fp[0]; if (Math.hypot(w[0] - a.x, w[1] - a.z) < 0.3 && a.fp.length > 1) { a.fp.shift(); w = a.fp[0]; }
          const dx = w[0] - a.x, dz = w[1] - a.z, l = Math.hypot(dx, dz) || 1; a.speed = Math.min(6, Math.max(1.6, (d - gap) * 1.8 + this.p.speed * 0.6));
          const s = Math.min(l, a.speed * dt); a.x += dx / l * s; a.z += dz / l * s; a.yaw = dampAngle(a.yaw, Math.atan2(dx, dz), 8, dt); a.pose = '';
          continue;
        }
        a.speed = 0; a.fp = null;
        // companions keep out of each other's way
        for (const o of this.actors.values()) if (o !== a) {
          const dx = a.x - o.x, dz = a.z - o.z, s = Math.hypot(dx, dz);
          if (s < T.spaceM) { const an = s > 0.01 ? Math.atan2(dx, dz) : k * 2, m = Math.min(T.spaceM - s, dt * 2); moveBody(this.L, a, Math.sin(an) * m, Math.cos(an) * m, T.bodyM); }
        }
      }
      if (!SEATED.has(a.pose) && a.pose !== 'work' && a.pose !== 'crouch' && d < 7 && d > 0.3 && (a.face || this.follow.has(a.id) || this.mode === 'say' && d < 4))
        a.yaw = dampAngle(a.yaw, Math.atan2(this.p.x - a.x, this.p.z - a.z), 4, dt);
    }
  }

  // ------------------------------------------------------------ exploration
  get pending() { return this.spots.filter(s => !s.done && (s.kind === 'need' || s.kind === 'go')); }
  open(s) { return !s.done && (s.kind !== 'then' || !this.pending.length); }
  visible(s) { return this.open(s) && (!s.layer || (s.layer === 'echo') === this.echo); }
  get canEcho() { return this.mode === 'explore' && this.spots.some(s => s.layer === 'echo'); }
  // Spots the player could head for, including those waiting in the other timeline.
  targets() { return this.mode === 'explore' ? this.spots.filter(s => this.open(s)) : []; }
  focus() {
    if (this.mode !== 'explore') return null; let best = null, bd = T.reachM;
    for (const s of this.spots) if (s.kind !== 'go' && this.visible(s)) { const d = dist2(s, this.p) - (s.kind === 'see' ? 0 : 0.3); if (d < bd) { bd = d; best = s; } }
    return best;
  }
  // A spot in reach that belongs to the other timeline.
  veiled() { return this.mode === 'explore' ? this.spots.find(s => this.open(s) && !this.visible(s) && dist2(s, this.p) < T.reachM * 1.3) || null : null; }
  use(s) {
    s.done = true; this.idleT = 0; this.route = null; this.p.speed = 0; this.p.at = s.at; this.stopCue(); this.cueQ = [];
    const pts = s.kind === 'see' ? T.ptsSee : s.kind === 'go' ? 0 : T.ptsClue; this.add(pts);
    if (s.clue) { this.stats.clues++; if (!this.clues.includes(s.clue)) this.clues.push(s.clue); }
    if (s.kind !== 'go') { const d = dist2(s, this.p); this.p.yaw = d > 0.6 && [...this.actors.values()].some(a => dist2(a, s) < 0.5) ? Math.atan2(s.x - this.p.x, s.z - this.p.z) : s.yaw; }
    this.emit('use', { s, pts });
    this.stack = [{ body: s.body, i: 0 }]; if (s.body.length) this.makeRoom(); this.advance();
  }
  resume() {
    const left = this.spots.some(s => !s.done && s.kind !== 'see');
    if (!left) { this.setEcho(false); this.next(); return; }
    this.mode = 'explore'; this.grace = 0.25; this.phone = false;
  }
  // Tap-to-walk.
  walkTo(s) { if (this.mode !== 'explore' || !s) return; if (s.layer) this.setEcho(s.layer === 'echo'); this.route = { s, path: findPath(this.L, this.p.x, this.p.z, s.x, s.z) }; }

  explore(dt, inp) {
    const p = this.p; this.grace -= dt; this.idleT += dt;
    if (inp.echo && this.canEcho) this.setEcho(!this.echo);
    let mx = inp.wx || 0, mz = inp.wz || 0;
    if (Math.hypot(mx, mz) > 0.1) this.route = null;
    else if (this.route) {
      const R = this.route; let w = R.path[0];
      while (R.path.length > 1 && Math.hypot(w[0] - p.x, w[1] - p.z) < 0.35) { R.path.shift(); w = R.path[0]; }
      const dx = w[0] - p.x, dz = w[1] - p.z, d = Math.hypot(dx, dz);
      R.t = (R.t || 0) + dt;
      if (dist2(R.s, p) < 1.0 || d < 0.1 || R.t > 40) { if (R.t > 40) { p.x = R.s.x; p.z = R.s.z; } this.use(R.s); return; }
      mx = dx / d; mz = dz / d;
    }
    const m = Math.min(1, Math.hypot(mx, mz)), top = inp.run ? T.runMps : this.L.ceil ? T.walkMps : T.outdoorMps;
    p.speed = approach(p.speed, m * top, dt * top / (m > 0.05 ? T.accelSec : T.stopSec));
    if (m > 0.05) { p.dir = Math.atan2(mx, mz); p.yaw = dampAngle(p.yaw, p.dir, T.turnRate, dt); }
    if (p.speed > 0.01) moveBody(this.L, p, Math.sin(p.dir ?? p.yaw) * p.speed * dt, Math.cos(p.dir ?? p.yaw) * p.speed * dt, T.bodyM);
    for (const s of this.spots) if (s.kind === 'go' && this.visible(s) && dist2(s, p) < T.goM) { this.use(s); return; }
    if (inp.act) this.buf = FEEL.buffer ? T.bufferMs / 1000 : 0.001;
    if (this.buf > 0) {
      this.buf -= dt; const f = this.grace <= 0 && this.focus();
      if (f) { this.buf = 0; this.use(f); return; }
      if (this.buf <= 0 && this.grace <= 0) { const v = this.veiled(); if (v && this.canEcho) this.setEcho(!this.echo); }
    }
  }

  // ------------------------------------------------------------ background lines
  stopCue() { if (this.cue) { this.cue = null; this.emit('hush'); } }
  cues(dt) {
    if (this.cue) { this.cueT -= dt; if (this.cueT <= 0) { this.cue = null; this.cueWait = T.cueGapSec; this.emit('cueEnd'); } return; }
    this.cueWait -= dt;
    if (this.cueWait <= 0 && this.cueQ.length) { this.cue = this.cueQ.shift(); this.cueT = this.dur(this.cue); this.emit('cue', { line: this.cue }); }
  }
  pump() {
    for (const e of this.eng.ev.splice(0)) {
      if (e.type === 'cue') this.cueQ.push(e.line);
      else if (e.type === 'ask') { this.askT = this.dur(e.line); const a = !e.line.fx && this.who(e.line.w); if (a && a !== this.p) { a.face = true; this.last = a; } this.emit('ask', e); }
      else { if (e.type === 'right') this.stats.right++; if (e.type === 'wrong' || e.type === 'late') this.stats.wrong++; this.emit('ev', { e }); }
    }
  }
  play(dt, inp) {
    const E = this.eng;
    if (E.done) {
      // let the last spoken line land before moving on
      this.endT += dt; this.cues(dt);
      // a press moves on one line at a time
      // presses carried over from the challenge itself do not count
      if (inp.act) { if (this.endT - (this.mash ?? -9) < 0.6 || this.endT <= 0.5) { this.mash = this.endT; inp = {}; } }
      if (inp.act && !this.fast) { this.stopCue(); this.cueWait = 0; this.cues(0); if (this.cue) return; }
      if ((!this.cue && !this.cueQ.length && this.endT > 0.8) || inp.act || this.fast) {
        this.stopCue(); this.cueQ = []; this.add(E.score); this.stats.games++; this.emit('gameEnd', { eng: E, score: E.score });
        if (this.track) { this.place(this.p, E.cfg.to); this.p.speed = 0; }
        this.next();
      }
      return;
    }
    if (E.opts) { this.askT -= dt; if (E.solved && this.askT > 0 && !this.fast && !inp.act) E.wait = Math.max(E.wait, 0.05); if (inp.act && E.solved) { this.askT = 0; E.wait = 0; } }
    E.step(dt, E.opts ? { ...inp, speaking: this.askT > 0 } : E.kind === 'map' ? { ...inp, speaking: !this.fast && !!(this.cue || this.cueQ.length) } : inp); this.pump(); this.cues(dt);
    if (this.track) {
      const P = this.track; let tot = 0; const seg = P.slice(1).map((q, i) => { const l = Math.hypot(q[0] - P[i][0], q[1] - P[i][1]); tot += l; return l; });
      let d = tot * E.progress, i = 0; while (i < seg.length - 1 && d > seg[i]) d -= seg[i++];
      const u = seg[i] ? Math.min(1, d / seg[i]) : 1, nx = P[i][0] + (P[i + 1][0] - P[i][0]) * u, nz = P[i][1] + (P[i + 1][1] - P[i][1]) * u;
      this.p.speed = Math.hypot(nx - this.p.x, nz - this.p.z) / dt; if (this.p.speed > 0.2) this.p.yaw = dampAngle(this.p.yaw, Math.atan2(nx - this.p.x, nz - this.p.z), 6, dt);
      this.p.x = nx; this.p.z = nz;
    }
  }

  // ------------------------------------------------------------ frame
  update(dt, inp = IDLE) {
    this.t += dt; this.sceneT += dt;
    if (this.mode === 'load' || this.mode === 'end') return;
    if (this.auto) inp = this.bot();
    this.moveActors(dt);
    switch (this.mode) {
      case 'say':
        this.lt += dt;
        if (!this.p.path && !SEATED.has(this.p.pose) && this.last && this.actors.has(this.last.id) && dist2(this.last, this.p) < 8 && dist2(this.last, this.p) > 0.3)
          this.p.yaw = dampAngle(this.p.yaw, Math.atan2(this.last.x - this.p.x, this.last.z - this.p.z), 6, dt);
        if ((inp.act && this.lt > 0.15) || inp.skip || ((!this.manual || this.held) && this.lt >= this.ld && (!inp.wait || this.held))) { if (this.lt < this.ld - T.voiceGapSec) this.emit('hush'); this.advance(); }
        break;
      case 'choose': this.ct += dt; if (inp.pick >= 0 && (this.ct > T.choiceGuardSec || this.fast)) this.choose(inp.pick); break;
      case 'explore': this.cues(dt); this.explore(dt, inp); break;
      case 'game': this.play(dt, inp); break;
    }
    if (this.mode !== 'say' && this.mode !== 'choose' && this.mode !== 'game') this.last = null;
  }
  bot() {
    switch (this.mode) {
      case 'say': return { act: this.fast ? true : this.lt > (this.botRead ?? 1e9) };
      case 'choose': return { pick: 0 };
      case 'explore': {
        if (this.route) return {};
        const t = this.targets().filter(s => s.kind !== 'see' || this.thorough).sort((a, b) => dist2(a, this.p) - dist2(b, this.p))[0];
        if (t) this.walkTo(t); return { run: true };
      }
      case 'game': return this.eng.done ? { act: !!this.fast } : this.eng.bot();
    }
    return {};
  }
  // Skip the current set piece.
  skipGame() { if (this.mode === 'game' && this.eng) { this.eng.score = 0; this.eng.done = true; this.cueQ = []; this.stopCue(); this.endT = 1; this.play(0.016, { act: true }); } }
  // Pass the rest of this conversation, up to the next choice or objective.
  get closing() { return this.mode === 'game' && this.eng.done && this.endT > 0.5 && !!(this.cue || this.cueQ.length); }
  skipTalk() { if (this.closing) { this.cueQ = []; this.stopCue(); return; } this.hushed = true; this.linger = 0; for (let i = 0; i < 200 && this.mode === 'say'; i++) this.advance(); this.hushed = false; this.emit('hush'); }
  // Where play stands. `at` is the line within a conversation or a mask of finished objectives.
  get save() {
    const st = this.step_, at = this.mode === 'load' ? this.o.at || 0 : st?.k === 'talk' ? this.bi : st?.k === 'explore' ? this.spots.reduce((m, s) => m | (s.done ? 1 << s.i : 0), 0) : 0;
    const s = { ch: this.ch.n, scene: this.si, step: this.mode === 'load' ? this.skip : Math.max(0, this.stepI), at, score: this.score };
    // with every objective done, resume after this step
    if (st?.k === 'explore' && this.spots.length && !this.spots.some(p => !p.done && p.kind !== 'see')) {
      if (this.stepI + 1 < this.sc.steps.length) { s.step++; s.at = 0; } else if (this.si + 1 < this.ch.scenes.length) { s.scene++; s.step = 0; s.at = 0; } else s.at = 0;
    }
    return s;
  }
  // Clues gathered so far in this chapter, including those from before a resume.
  get found() {
    const out = [];
    this.ch.scenes.forEach((sc, i) => { if (i > this.si) return; sc.steps.forEach((st, k) => {
      if (st.k !== 'explore') return;
      if (i < this.si || k < this.stepI) { for (const s of st.spots) if (s.clue && s.kind !== 'see') out.push(s.clue); }
      else if (k === this.stepI) for (const s of this.spots) if (s.done && s.clue) out.push(s.clue);
    }); });
    return out;
  }
}
