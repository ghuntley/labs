// Runs the story: dialogue, choices, walking about and challenges. No rendering here.
import { T } from './tuning.js';
import { layout, moveBody, findPath, free, inside, clearLine } from './layouts.js';
import { makeChallenge } from './play.js';
import { IDLE } from './challenge.js';
import { owner, isInner, CAST } from './cast.js';
import { clamp, dampAngle, wrap, dist2 } from './util.js';

export const PARTS = [[1, 'Call Gregory'], [6, 'The System'], [13, 'Pi Delta'], [20, 'P-1 Enterprises'], [27, 'The Crystal'], [32, 'The War']];
export const partOf = n => PARTS.filter(p => p[0] <= n).pop()[1];
export const chapterName = c => (c.n === 38 ? 'Epilogue' : `Chapter ${c.n}`);

// Visit every step, however deeply nested.
export function each(steps, fn) {
  for (const s of steps) {
    fn(s);
    if (s.items) for (const i of s.items) each(i.steps, fn);
    if (s.opts) for (const o of s.opts) each(o.steps, fn);
    if (s.during) each(s.during, fn);
  }
}
export const linesOf = ch => { const out = []; for (const sc of ch.scenes) each(sc.steps, s => { if (s.v) out.push(s); }); return out; };
export const readSec = l => T.autoDelaySec + l.t.length / T.readCps;
// How long a sound cue holds the stage.
export const BEATS = { clack: 0.6, thud: 0.5, reset: 0.8, spinup: 1.0, hush: 0.8, powerdown: 1.3, alarm: 1.1, unlock: 0.7, buzzer: 0.8, clunk: 0.5, phone: 1.6, printer: 1.0, splash: 0.8, glitch: 0.8, bang: 0.7, static: 0.9, click: 0.6, lock: 0.6, boom: 1.4, snap: 0.5, end: 1.5 };
const SEATED = ['table', 'sit', 'lounge'];

export class Game {
  constructor(chapters, o = {}) {
    this.chapters = chapters; this.o = o; this.assist = !!o.assist; this.quick = !!o.quick; this.auto = !!o.auto;
    this.events = []; this.time = 0; this.log = []; this.seen = 0; this.surge = 0; this.fails = 0;
    this.voiceLen = null; // (line) => seconds of recorded speech, or 0
    this.startChapter(o.chapter || 0, o.scene || 0, o.at);
  }
  emit(type, o = {}) { if (!this.dry) this.events.push({ type, ...o }); }
  get ch() { return this.chapters[this.ci]; }
  get sc() { return this.ch.scenes[this.si]; }

  startChapter(ci, si = 0, at = null) {
    this.ci = clamp(ci, 0, this.chapters.length - 1); this.score = at?.pts || 0; this.skipped = false;
    this.enter(clamp(si, 0, this.ch.scenes.length - 1), at);
  }
  enter(si, at = null) {
    this.si = si; const sc = this.sc; this.L = layout(sc.set); this.entry = this.score;
    this.stack = [{ steps: sc.steps, i: 0 }]; this.mode = 'next'; this.line = null; this.lineT = 0; this.walk = null; this.chal = null; this.ask = null; this.wait = 0;
    this.actors = new Map(); this.watchers = []; this.picks = []; this.fails = 0; this.over = []; this.aside = null; this.reveal = 0; this.gatesOpen = !this.L.gates; this.power = sc.look === 'wreck' || sc.id === '1.call' || sc.id === '20.venice' ? 0 : 1;
    this.me = sc.me ? this.addActor(sc.me.who, sc.me.at, sc.me.pose, sc.me.model) : null;
    for (const a of sc.cast) this.addActor(a.who, a.at, a.pose, a.model);
    this.events.push({ type: 'scene' });
    if (at && (at.step || at.sub || at.items || at.pick)) this.replay(at);
    this.next();
  }

  // ---------------------------------------------------------------- people
  mark(at) { return this.L.marks[at] || [0, 0, 0]; }
  spot(at, self) {
    if (at !== 'near' || !this.me) return this.mark(at);
    const [x, z] = this.beside(this.me, 1.5, self); return [x, z, Math.atan2(this.me.x - x, this.me.z - z)];
  }
  // A free place near someone.
  beside(a, d = 1.3, self) {
    for (let r = d; r < d + 3; r += 0.4) for (let k = 0; k < 16; k++) {
      const ang = a.yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.4, x = a.x + Math.sin(ang) * r, z = a.z + Math.cos(ang) * r;
      if (free(this.L, x, z, 0.36) && ![...this.actors.values()].some(o => o !== self && o !== a && Math.hypot(o.x - x, o.z - z) < 0.8)) return [x, z];
    }
    return [a.x, a.z];
  }
  addActor(id, at, pose = 'idle', model) {
    const a = { id, model, x: 0, z: 0, yaw: 0, home: 0, pose: 'idle', floor: false, speed: 0, vx: 0, vz: 0, path: null, mood: '', prop: null, look: null };
    this.actors.set(id, a); this.place(a, this.spot(at, a), pose, at); return a;
  }
  poseFor(m, pose) {
    if (pose === 'floor') return { pose: 'sit', floor: true };
    if (pose === 'sit' || ((pose === 'idle' || !pose) && m[3] === 'table')) return { pose: m[3] === 'floor' ? 'sit' : m[3] || 'sit', floor: m[3] === 'floor' };
    return { pose: pose || 'idle', floor: false };
  }
  place(a, m, pose, at) { a.x = m[0]; a.z = m[1]; a.yaw = a.home = m[2]; a.at = at; a.path = null; a.speed = a.vx = a.vz = 0; Object.assign(a, this.poseFor(m, pose)); }
  seated(a) { return SEATED.includes(a.pose); }
  stand(a) {
    if (!this.seated(a)) { a.pose = 'idle'; return; }
    const was = a.floor; a.pose = 'idle'; a.floor = false;
    if (!free(this.L, a.x, a.z, T.bodyRadiusM) || !was) {
      // step back out of the chair
      for (let r = 0.5; r < 3; r += 0.25) for (const k of [Math.PI, 2.4, -2.4, 1.6, -1.6, 0.8, -0.8, 0]) {
        const x = a.x + Math.sin(a.home + k) * r, z = a.z + Math.cos(a.home + k) * r;
        if (free(this.L, x, z, 0.36)) { a.x = x; a.z = z; return; }
      }
    }
  }
  goTo(a, m, pose, at, then) {
    const d = Math.hypot(m[0] - a.x, m[1] - a.z);
    const land = () => { this.place(a, m, pose, at); then?.(); };
    if (this.dry || this.quick || d < 0.3 || d > T.walkInMaxM || !inside(this.L, m[0], m[1]) || !inside(this.L, a.x, a.z)) { land(); if (d > 0.3) this.emit('cut'); return 0; }
    this.stand(a); a.path = findPath(this.L, a.x, a.z, m[0], m[1]); a.land = land; a.pace = d > 6 ? 2.6 : T.npcMps;
    return d / a.pace;
  }
  settle() { for (const a of this.actors.values()) if (a.path && a.land) a.land(); }
  stepActor(a, dt) {
    if (a.follow && this.me && this.mode === 'walk') {
      const d = dist2(a, this.me);
      if (d > 2.6 && (!a.path || (a.reT -= dt) <= 0)) { a.reT = 0.6; a.path = findPath(this.L, a.x, a.z, this.me.x, this.me.z); a.land = null; a.pace = 3; }
      if (d < 1.6) { a.path = null; a.speed = 0; }
    }
    if (!a.path) { if (a !== this.me || this.mode !== 'walk') a.speed = 0; return; }
    let left = a.pace * dt; a.speed = a.pace;
    while (left > 0 && a.path.length) {
      const [x, z] = a.path[0], dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz);
      if (d > 0.01) a.yaw = dampAngle(a.yaw, Math.atan2(dx, dz), 10, dt);
      if (d <= left) { a.x = x; a.z = z; left -= d; a.path.shift(); } else { a.x += dx / d * left; a.z += dz / d * left; left = 0; }
    }
    if (!a.path.length) { a.path = null; a.speed = 0; const l = a.land; a.land = null; l?.(); }
  }

  // ---------------------------------------------------------------- script
  get top() { return this.stack[this.stack.length - 1]; }
  next() {
    this.line = null; this.lineT = 0;
    for (;;) {
      const f = this.top;
      if (f.i >= f.steps.length) {
        if (this.stack.length > 1) { this.stack.pop(); f.done?.(); if (this.mode === 'walk' && this.walk) { this.lineT = 0; return; } continue; }
        return this.endScene();
      }
      const s = f.steps[f.i++];
      if (s.v) return this.say(s);
      if (s.cue) { const w = this.cue(s.cue); if (w > 0 && !this.quick) { this.mode = 'cue'; this.wait = w; return; } continue; }
      if (s.walk) return this.startWalk(s);
      if (s.play) return this.startPlay(s);
      if (s.ask) { this.settle(); this.mode = 'ask'; this.ask = s; this.emit('ask', { s }); return; }
    }
  }
  say(s) {
    this.mode = 'say'; this.line = s; this.lineT = 0; this.log.push(s); if (this.log.length > 60) this.log.shift();
    const a = this.actors.get(owner(s.w)); if (a) a.mood = s.m;
    if (a && !isInner(s.w) && s.how !== '>') {
      // turn toward whoever is being spoken to
      const other = a === this.me ? (this.actors.get(this.lastOther) || [...this.actors.values()].filter(o => o !== a).sort((p, q) => dist2(p, a) - dist2(q, a))[0]) : this.me;
      if (a !== this.me) this.lastOther = a.id;
      if (other && s.how !== '~' && !this.seated(a) && !a.path && a.pose !== 'work' && a.pose !== 'dance') {
        const to = Math.atan2(other.x - a.x, other.z - a.z);
        if (a.loose || Math.abs(wrap(to - a.home)) > 1.2 || this.walk) a.face = to;
        if (!this.seated(other) && !other.path && other.pose !== 'work' && (other.loose || this.walk || Math.abs(wrap(to + Math.PI - other.home)) > 1.2)) other.face = wrap(to + Math.PI);
      }
      this.speaker = a;
    } else if (a) this.speaker = a;
    this.emit('say', { line: s });
  }
  peek() {
    for (let k = this.stack.length - 1; k >= 0; k--) { const f = this.stack[k]; for (let i = f.i; i < f.steps.length; i++) { const s = f.steps[i]; if (s.v) return s; if (!s.cue) return null; } }
    return null;
  }
  cue(c) {
    const [k, a, b, pose] = c.split(' '), who = this.actors.get(a);
    switch (k) {
      case 'sfx':
        if (a === 'powerdown' || a === 'bang') this.power = 0; else if (a === 'spinup' || a === 'reset') this.power = 1;
        if (a === 'unlock') this.gatesOpen = true;
        this.emit('sfx', { name: a }); return BEATS[a] ?? T.cueSec;
      case 'enter': {
        const m = [...this.spot(b)], door = this.doorFor(m);
        const n = this.addActor(a, b, pose);
        if ([...this.actors.values()].some(o => o !== n && dist2(o, n) < 0.5)) { const [x, z] = this.beside(n, 1.2, n); m[0] = n.x = x; m[1] = n.z = z; n.loose = true; }
        if (door && !this.dry && !this.quick && !n.floor) { n.x = door[0]; n.z = door[1]; n.pose = 'idle'; n.yaw = Math.atan2(m[0] - n.x, m[1] - n.z); this.goTo(n, m, pose, b); }
        this.emit('enter', { a: n }); return 0.5;
      }
      case 'leave':
        if (who) { this.actors.delete(a); this.emit('leave', { a: who, to: this.doorFor([who.x, who.z]) }); }
        return 0.3;
      case 'move': {
        if (!who) return 0; who.follow = false; who.face = undefined; who.loose = false;
        const m = this.spot(b, who);
        // whoever sits there gets up
        for (const o of this.actors.values()) if (o !== who && Math.hypot(o.x - m[0], o.z - m[1]) < 0.5) { const [x, z] = this.beside(o, 1.2); this.place(o, [x, z, o.yaw], 'idle'); o.loose = true; }
        const t = this.goTo(who, m, pose || (m[3] ? 'sit' : 'idle'), b);
        if (b === 'near') who.loose = true;
        return Math.min(t, 1.2);
      }
      case 'pose': if (who) { if (b === 'idle') this.stand(who); else who.pose = b; } return 0;
      case 'hold': if (who) { who.prop = b === 'none' ? null : b; this.emit('hold', { a: who }); } return 0;
      case 'follow': if (who) { this.stand(who); who.follow = true; who.reT = 0; } return 0;
      case 'dance': if (who) { this.stand(who); who.pose = 'dance'; } return 0;
      case 'reveal': this.reveal = T.revealSec; this.emit('reveal'); return 0.8;
    }
    return 0;
  }
  doorFor(m) {
    for (const k of ['door', 'lift0', 'start', 'back']) { const d = this.L.marks[k]; if (d) { const far = Math.hypot(d[0] - m[0], d[1] - m[1]); if (far > 1.5 && far < T.walkInMaxM) return d; } }
    return null;
  }
  choose(i) {
    const s = this.ask, o = s?.opts[i]; if (!o) return;
    this.picks.push(i + 1); this.ask = null; this.emit('chose', { s, o, i });
    this.stack.push({ steps: o.steps, i: 0, kind: 'opt' }); this.next();
  }
  endScene() {
    if (this.si + 1 < this.ch.scenes.length) { this.emit('sceneEnd'); this.enter(this.si + 1); return; }
    this.mode = 'end'; this.lineT = 0; this.emit('chapterEnd', { ch: this.ch, score: Math.round(this.score), last: this.ci === this.chapters.length - 1 });
  }
  advance() { if (this.mode === 'end' && this.ci + 1 < this.chapters.length) this.startChapter(this.ci + 1); }

  // ---------------------------------------------------------------- saving
  bookmark() {
    const root = this.stack[0], f = this.stack[1];
    let sub = 0, items = 0;
    if (f?.kind === 'opt') sub = f.i;
    if (this.walk) this.walk.items.forEach((it, i) => { if (it.done && it.k !== 'go') items |= 1 << i; });
    // after the way out of a walk, resume beyond it
    const step = f?.kind === 'go' || f?.kind === 'rest' ? root.i : Math.max(0, root.i - 1);
    return { sc: this.si, step, sub, items, pick: this.picks.reduce((m, p, i) => m | (p << (i * 2)), 0), pts: Math.round(this.score) };
  }
  replay(at) {
    this.dry = true; const root = this.stack[0]; let n = 0;
    const run = steps => { for (const s of steps) { if (s.cue) this.cue(s.cue); else if (s.v) this.log.push(s); } };
    const pick = () => ((at.pick >> (n * 2)) & 3) - 1;
    for (; root.i < Math.min(at.step, root.steps.length); root.i++) {
      const s = root.steps[root.i];
      if (s.walk) { for (const it of s.items) if (it.k !== 'see') { run(it.steps); this.arrive(it); } this.watchers = []; }
      else if (s.ask) { const i = Math.max(0, pick()); n++; this.picks.push(i + 1); run(s.opts[i]?.steps || []); }
      else if (s.play) this.afterPlay(s);
      else run([s]);
    }
    const s = root.steps[root.i];
    if (s?.ask && pick() >= 0 && s.opts[pick()]) { const i = pick(); root.i++; this.picks.push(i + 1); const st = s.opts[i].steps, k = clamp(at.sub - 1, 0, st.length); run(st.slice(0, k)); this.stack.push({ steps: st, i: k, kind: 'opt' }); }
    if (s?.walk) this.resumeItems = at.items;
    this.dry = false; this.reveal = 0; this.log = this.log.slice(-40); this.resumed = true;
  }

  // ---------------------------------------------------------------- on foot
  arrive(it) {
    if (!this.me) return;
    const who = this.actors.get(it.at), m = who ? null : this.mark(it.at);
    if (it.k !== 'go') { if (this.dry && m) { this.place(this.me, [m[0], m[1], m[2]], 'idle'); this.me.loose = true; } return; }
    for (const o of this.actors.values()) o.follow = false;
    if (who) { if (this.dry) { const [x, z] = this.beside(who, 1.4, this.me); this.place(this.me, [x, z, Math.atan2(who.x - x, who.z - z)], 'idle'); } this.me.loose = true; this.me.face = Math.atan2(who.x - this.me.x, who.z - this.me.z); if (!this.seated(who)) { who.face = Math.atan2(this.me.x - who.x, this.me.z - who.z); who.loose = true; } this.lastOther = who.id; return; }
    const taken = [...this.actors.values()].some(o => o !== this.me && Math.hypot(o.x - m[0], o.z - m[1]) < 0.5);
    if (m[3] && !taken) { this.place(this.me, m, 'sit', it.at); this.me.loose = false; this.me.face = undefined; this.emit('cut'); }
    else if (this.dry) { const [x, z] = taken ? this.beside({ x: m[0], z: m[1], yaw: m[2] }, 1.2, this.me) : m; this.place(this.me, [x, z, m[2]], 'idle', it.at); this.me.loose = true; }
    else { this.me.loose = true; this.me.face = m[2]; }
  }
  startWalk(s, mask = this.resumeItems || 0) {
    this.resumeItems = 0; this.settle();
    this.walk = { s, goal: s.walk, stealth: !!s.stealth, notice: 0, caught: 0, t: 0, items: s.items.map((it, i) => ({ ...it, i, done: !!(mask & (1 << i)) && it.k !== 'go' })) };
    this.dry = true; for (const it of this.walk.items) if (it.done) for (const c of it.steps) if (c.cue) this.cue(c.cue); this.dry = false;
    for (const a of this.actors.values()) a.face = undefined;
    this.stand(this.me); this.me.loose = true;
    this.watchers = [];
    if (s.stealth) for (const w of this.L.watch || []) {
      const a = this.actors.get(w.kind) || this.addActor(w.kind === 'sweep' ? 'guard' : w.kind, '', 'idle');
      if (!this.sc.cast.some(c => c.who === a.id)) { a.temp = true; a.light = w.kind === 'sweep'; }
      this.watchers.push({ a, path: w.path, i: 1, pause: 0.5, light: !!a.light });
    }
    this.resetWalk(true);
    this.mode = 'walk'; this.emit('walk', { w: this.walk });
  }
  resetWalk(first) {
    const W = this.walk, me = this.me;
    if (first) W.from = [me.x, me.z, me.yaw]; else { [me.x, me.z, me.yaw] = W.from; me.vx = me.vz = me.speed = 0; }
    W.notice = 0; W.grace = 1.5;
    for (const w of this.watchers) { const [p, q] = w.path; this.place(w.a, [p[0], p[1], Math.atan2(q[0] - p[0], q[1] - p[1])], 'idle'); w.i = 1; w.pause = 1; }
  }
  itemPos(it) { const a = this.actors.get(it.at); if (a) return a; const m = this.mark(it.at); return { x: m[0], z: m[1] }; }
  get needed() { return this.walk ? this.walk.items.filter(i => i.k === 'need' && !i.done).length : 0; }
  open(it) { return !it.done && (it.k !== 'go' || !this.needed); }
  get target() { return this.walk?.items.filter(i => this.open(i) && i.k !== 'see').sort((a, b) => dist2(this.itemPos(a), this.me) - dist2(this.itemPos(b), this.me))[0]; }
  nearest() {
    let best = null, bd = 1e9;
    for (const it of this.walk.items) {
      if (!this.open(it)) continue; const p = this.itemPos(it), d = dist2(p, this.me);
      if (d > T.reachM + (this.actors.has(it.at) ? 0.3 : 0)) continue;
      const k = d + (it.k === 'see' ? 0.6 : 0); if (k < bd) { bd = k; best = it; }
    }
    return best;
  }
  use(it) {
    const W = this.walk, me = this.me; it.done = true; W.near = null; me.vx = me.vz = me.speed = 0;
    const p = this.itemPos(it); me.face = Math.atan2(p.x - me.x, p.z - me.z);
    const pts = it.k === 'see' ? 50 : 100; this.add(pts); if (it.k === 'see') this.seen++;
    this.emit('use', { it, pts });
    if (it.k === 'go') { this.endWalk(it); this.stack.push({ steps: it.steps, i: 0, kind: 'go' }); }
    else { const a = this.actors.get(it.at); if (a) this.lastOther = a.id; this.stack.push({ steps: it.steps, i: 0, kind: 'item', done: () => { this.mode = 'walk'; me.face = undefined; W.grace = 1; this.emit('walk', { w: W, again: true }); } }); }
    this.next();
  }
  endWalk(it) {
    for (const w of this.watchers) { w.a.path = null; w.a.speed = 0; if (w.a.temp) { this.actors.delete(w.a.id); this.emit('leave', { a: w.a }); } }
    this.watchers = []; this.walk = null; this.arrive(it); this.emit('walkEnd');
  }
  add(n) { this.score += Math.round(n * (this.surge > 0 ? T.surgeScore : 1)); }
  sees(w, x, z) {
    const a = w.a, dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz), R = this.sight(w);
    if (d > R) return false;
    if (d > 0.9 && Math.abs(wrap(Math.atan2(dx, dz) - a.yaw)) > T.sightDeg * Math.PI / 360) return false;
    return clearLine(this.L, a.x, a.z, x, z, 0.05);
  }
  sight(w) { return T.sightM * (w.light ? 0.75 : 1) * (this.assist ? 0.7 : 1); }
  stepWalk(dt, inp) {
    const W = this.walk, me = this.me; W.t += dt; W.grace -= dt;
    if (W.caught > 0) { W.caught -= dt; if (W.caught <= 0) { this.resetWalk(); this.emit('cut'); } return; }
    let mx = inp.mx || 0, my = inp.my || 0; const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
    const cy = inp.camYaw || 0, c = Math.cos(cy), s = Math.sin(cy);
    // camera yaw: the direction the camera looks, same convention as facing
    const dx = mx * -c + my * s, dz = mx * s + my * c;
    const top = W.stealth ? T.sneakMps * (inp.run ? 1.3 : 1) : inp.run ? T.runMps : T.walkMps;
    const tx = dx * top, tz = dz * top, turning = tx * me.vx + tz * me.vz < 0;
    const rate = top / (ml > 0.05 ? T.accelSec : T.stopSec) * (turning ? T.turnBoost : 1) * dt;
    const ex = tx - me.vx, ez = tz - me.vz, e = Math.hypot(ex, ez);
    if (e <= rate) { me.vx = tx; me.vz = tz; } else { me.vx += ex / e * rate; me.vz += ez / e * rate; }
    const ox = me.x, oz = me.z;
    moveBody(this.L, me, me.vx * dt, me.vz * dt, T.bodyRadiusM);
    if (!this.gatesOpen && this.L.gates) me.z = Math.max(me.z, this.L.gates[0] + 0.5);
    for (const a of this.actors.values()) if (a !== me && !a.light) { const d = dist2(a, me); if (d < 0.6 && d > 1e-3) moveBody(this.L, me, (me.x - a.x) / d * (0.6 - d), (me.z - a.z) / d * (0.6 - d), T.bodyRadiusM); }
    me.speed = Math.hypot(me.x - ox, me.z - oz) / dt;
    if (ml > 0.05) me.yaw = dampAngle(me.yaw, Math.atan2(dx, dz), T.turnRate, dt);
    if (W.stealth) {
      let seen = false;
      for (const w of this.watchers) {
        const a = w.a;
        if (w.pause > 0) { w.pause -= dt; a.speed = 0; a.yaw += Math.sin(W.t * 2) * dt * 0.6; }
        else {
          const [x, z] = w.path[w.i], d = Math.hypot(x - a.x, z - a.z), v = T.patrolMps * (w.light ? 1.4 : 1) * (this.assist ? 0.8 : 1);
          a.yaw = dampAngle(a.yaw, Math.atan2(x - a.x, z - a.z), 5, dt);
          if (d <= v * dt) { a.x = x; a.z = z; w.i = (w.i + 1) % w.path.length; w.pause = T.patrolPauseSec; } else { a.x += (x - a.x) / d * v * dt; a.z += (z - a.z) / d * v * dt; a.speed = v; }
        }
        w.seeing = W.grace <= 0 && !inp.ghost && this.sees(w, me.x, me.z); seen ||= w.seeing;
      }
      const was = W.notice;
      W.notice = clamp(W.notice + (seen ? T.noticePerSec : -T.forgetPerSec) * dt, 0, 1);
      if (was === 0 && W.notice > 0) this.emit('noticed');
      if (W.notice >= 1) { W.caught = T.caughtSec; me.speed = me.vx = me.vz = 0; W.tries = (W.tries || 0) + 1; this.emit('caught'); return; }
    }
    W.near = this.nearest();
    if (W.near && (inp.aP || (inp.touchGo && W.near.k === 'go'))) this.use(W.near);
    else if (!W.hinted && W.t > T.hintAfterSec * 2) { W.hinted = true; this.emit('hint'); }
  }

  // ---------------------------------------------------------------- challenges
  startPlay(s, retry) {
    this.settle(); this.step = s; this.mode = 'play'; this.lineT = 0;
    if (!retry) { this.fails = 0; this.said = 0; }
    this.chal = makeChallenge(s.play, s.level, { assist: this.assist, fails: this.fails, surge: () => this.surge > 0 });
    this.aside = null; this.asideGap = T.playLeadSec;
    this.emit('play', { c: this.chal, s, retry: !!retry });
  }
  len(l) { return this.voiceLen?.(l) || 0; }
  hold(l) { const v = this.len(l); return v ? Math.max(T.voiceMinSec, v + T.voiceGapSec) : readSec(l); }
  stepPlay(dt, inp) {
    const c = this.chal, s = this.step;
    c.step(dt, inp);
    for (const e of c.events.splice(0)) this.emit('ev', { e, c });
    // lines spoken over play
    if (this.aside) { this.aside.t += dt; if (this.aside.t >= this.aside.dur) { this.aside = null; this.asideGap = T.playGapSec; } }
    else if (c.state === 'play' && this.said < s.during.length) {
      this.asideGap -= dt;
      const due = s.play === 'net' && c.order.length ? this.said / s.during.length : (this.said + 0.3) / (s.during.length + 0.5) * 0.9;
      if (this.asideGap <= 0 && (c.progress >= due || (this.said === 0 && this.lineT > 6) || this.lineT > 14 * (this.said + 1))) {
        const l = s.during[this.said++]; this.aside = { l, t: 0, dur: this.quick ? 0.3 : this.hold(l) }; this.log.push(l); this.emit('aside', { line: l, dur: this.aside.dur });
      }
    }
    if (c.state === 'won' && c.endT >= (this.quick ? 0.2 : T.endHoldSec)) this.finishPlay(false);
    else if (c.state === 'lost' && c.endT >= (this.quick ? 0.2 : 1)) { this.fails++; this.mode = 'failed'; this.lineT = 0; this.aside = null; this.emit('fail', { why: c.why }); }
  }
  retry() { if (this.mode === 'failed') this.startPlay(this.step, true); }
  afterPlay(s) {
    if (s.play === 'brawl' && this.me) {
      const L = this.L;
      if (L.arena) { const [x, z] = L.arena; this.place(this.me, [x - 0.8, z, Math.PI / 2], 'idle'); this.me.loose = true; const f = this.actors.get(s.level); if (f) { this.place(f, [x + 0.8, z, -Math.PI / 2], 'idle'); f.loose = true; } }
    }
  }
  finishPlay(skipped) {
    const s = this.step, c = this.chal, rest = s.during.slice(this.said);
    if (this.aside && this.aside.t < this.aside.dur * 0.6 && !this.quick) rest.unshift(this.aside.l);
    if (!skipped) this.score += c.score; else this.skipped = true;
    this.chal = null; this.aside = null; this.afterPlay(s);
    this.emit('playEnd', { c, s, skipped, score: skipped ? 0 : c.score });
    if (rest.length) this.stack.push({ steps: rest, i: 0, kind: 'rest' });
    this.next();
  }
  skip() {
    if (this.mode === 'play' || this.mode === 'failed') this.finishPlay(true);
    else if (this.mode === 'walk') {
      this.skipped = true; const W = this.walk; this.dry = true;
      for (const it of W.items) if (it.k === 'need' && !it.done) { it.done = true; for (const c of it.steps) if (c.cue) this.cue(c.cue); }
      const go = W.items.find(i => i.k === 'go'); this.endWalk(go); this.dry = false;
      this.emit('cut'); this.emit('walkEnd'); this.stack.push({ steps: go.steps, i: 0, kind: 'go' }); this.next();
    }
  }
  skipTalk() {
    for (let n = 0; n < 200 && (this.mode === 'say' || this.mode === 'cue'); n++) { this.settle(); this.next(); }
    this.settle(); this.emit('cut');
  }

  // ---------------------------------------------------------------- clock
  update(dt, inp = IDLE) {
    this.time += dt; this.lineT += dt; this.surge = Math.max(0, this.surge - dt); this.reveal = Math.max(0, this.reveal - dt);
    if (this.auto) inp = this.bot(inp);
    for (const a of this.actors.values()) {
      this.stepActor(a, dt);
      if (a.face !== undefined && !a.path && !this.seated(a) && this.mode !== 'walk') a.yaw = dampAngle(a.yaw, a.face, 6, dt);
    }
    switch (this.mode) {
      case 'say': {
        const voiced = this.len(this.line) > 0;
        const held = inp.hold ?? this.hold(this.line);
        if ((inp.aP && this.lineT > 0.15) || ((inp.auto ?? voiced) && this.lineT >= held)) this.next();
        break;
      }
      case 'cue': this.wait -= dt; if (this.wait <= 0) { if (this.wait < -1.5 || ![...this.actors.values()].some(a => a.path && a.land && a === this.me)) this.next(); } break;
      case 'walk': this.stepWalk(dt, inp); break;
      case 'play': this.stepPlay(dt, inp); break;
      case 'ask': if (inp.pick >= 0) this.choose(inp.pick); break;
      case 'failed': if (inp.aP && this.lineT > 0.4) this.retry(); break;
    }
  }

  // An autopilot for tests and capture.
  bot(inp = IDLE) {
    const b = { ...IDLE, camYaw: 0 };
    switch (this.mode) {
      case 'say': b.auto = true; b.hold = this.quick ? 0.12 : inp.hold; return b;
      case 'ask': if (this.lineT > (this.quick ? 0.3 : 1.5)) b.pick = (this.o.pick || 0) % this.ask.opts.length; return b;
      case 'failed': b.aP = true; return b;
      case 'play': if (this.quick && this.chal.t > 2.5 && this.chal.state === 'play') { this.chal.add(500); this.chal.win(); } return this.chal.bot();
      case 'walk': {
        const W = this.walk, it = this.target, me = this.me; if (!it) return b;
        const p = this.itemPos(it); b.ghost = true;
        if (W.near === it || (W.near && W.near.k !== 'see')) { b.aP = true; return b; }
        if (this.quick) { const [x, z] = this.beside({ x: p.x, z: p.z, yaw: 0 }, 0.9, me); me.x = x; me.z = z; return b; }
        if (W.botFor !== it || (W.botT -= T.stepSec) <= 0) { W.botFor = it; W.botT = 1; W.route = findPath(this.L, me.x, me.z, p.x, p.z); }
        while (W.route.length > 1 && Math.hypot(W.route[0][0] - me.x, W.route[0][1] - me.z) < 0.3) W.route.shift();
        const [x, z] = W.route[0] || [p.x, p.z], dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz) || 1;
        b.mx = -dx / d; b.my = dz / d; b.run = true; return b;
      }
    }
    return b;
  }
}
export const nameOf = w => CAST[owner(w)]?.name || '';
