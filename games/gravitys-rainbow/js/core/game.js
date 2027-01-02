// Runs one chapter: scenes, dialogue, choices and tasks. No rendering here.
import { T, FEEL } from './tuning.js';
import { World } from './world.js';
import { makeTask } from './tasks.js';
import { clamp, damp, wrap, approach, dist } from './util.js';

export const IDLE = Object.freeze({ mx: 0, my: 0, lookX: 0, lookY: 0, act: false, actHeld: false, alt: false, altHeld: false, dash: false, run: false, pick: null, lane: -1, dir: null, aim: null });
const QUIPS = { wrong: { slothrop: 0, roger: 5, pirate: 7 }, right: { roger: 6 }, high: { slothrop: 1 }, calm: { slothrop: 2 }, watched: { slothrop: 3 }, caught: { slothrop: 4 } };

export class Game {
  // opts: { layout(setId), lineLen(line), barks, assist, quick, auto, onEvent }
  constructor(chapter, opts = {}) {
    this.ch = chapter; this.o = opts; this.assist = !!opts.assist; this.quick = !!opts.quick; this.charts = opts.charts;
    this.events = []; this.points = opts.points || 0; this.paranoia = 0; this.suspect = 0; this.suspectLock = false; this.notes = []; this.picks = [];
    this.stats = { tasks: 0, fails: 0, links: 0, skipped: 0 }; this.time = 0; this.helped = false; this.mult = 1;
    this.p = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vz: 0, speed: 0, dashT: 0, dashCd: 0, dashQ: 0, dx: 0, dz: 0, stride: 0 };
    this.enter(opts.scene || 0, opts.step || 0);
  }
  emit(type, e = {}) { e.type = type; this.events.push(e); if (type === 'link' || type === 'cut') this.stats.links++; this.o.onEvent?.(e); }
  drain() { const e = this.events; this.events = []; return e; }
  score(n) { this.points = Math.min(T.maxScore, this.points + Math.round(n * this.mult)); }
  unsettle(k) { const was = this.paranoia; this.paranoia = clamp(was + k, 0, 1); if (was < 0.6 && this.paranoia >= 0.6) this.quip('high'); }
  calm(k) { const was = this.paranoia; this.paranoia = clamp(was - k, 0, 1); if (was > 0.4 && this.paranoia <= 0.4) this.quip('calm'); }
  // Help from another player: steadier nerves, a clue, and slower watchers for a while.
  aid(sec = T.aidS) {
    this.aidT = Math.max(this.aidT || 0, sec); this.calm(0.5); const t = this.task;
    if (t) { t.idle = Math.max(t.idle, T.hintAfterS * 2); if (t.maxNerve) t.nerve = Math.min(t.maxNerve, t.nerve + 1); if (t.alert) t.alert *= 0.4; }
  }
  surge(sec) { this.aid(sec); this.surgeT = sec; this.mult = 2; }
  hint(text) { this.hintText = text; this.emit('hint', { text }); }
  lineLen(l) { return this.o.lineLen?.(l) || Math.max(T.minLineS, l.t.length / T.readCharsPerS); }

  // ---------------------------------------------------------------- flow
  enter(si, step = 0) {
    this.endTask();
    this.si = si; this.scene = this.ch.scenes[si]; this.sceneKey = `${this.ch.n}-${si + 1}`;
    this.world = new World(this.o.layout(this.scene.set));
    const m = this.world.mark(this.scene.at), q = this.world.L.fixed ? m : this.world.nearest(m.x, m.z);
    Object.assign(this.p, { x: q.x, y: m.y, z: q.z, yaw: m.yaw, pitch: 0, vx: 0, vz: 0, speed: 0, dashT: 0, dashCd: 0, dashQ: 0 });
    this.cast = {}; this.flags = new Set(); this.stack = []; this.queue = []; this.line = null; this.ask = null; this.barks = []; this.cur = null; this.fails = 0; this.canDash = false; this.suspectLock = false; this.look = null;
    this.idx = 0; this.mode = 'idle';
    this.emit('scene', { si, set: this.scene.set });
    // replay what already happened in this scene
    const steps = this.scene.steps; step = clamp(step, 0, steps.length);
    for (; this.idx < step; this.idx++) this.replay(steps[this.idx]);
    this.advance();
  }
  replay(s) {
    if (s.opts) { for (const b of s.opts[0].body) this.replay(b); return; }
    if (s.c) this.exec(s, true);
    else if (s.k) { const to = s.at || s.to; if (to && !this.world.L.fixed) { const m = this.world.mark(to), q = this.world.nearest(m.x, m.z); Object.assign(this.p, { x: q.x, z: q.z, yaw: m.yaw }); } if (s.k === 'find') for (const it of s.items) { if (s.take) this.flags.add('took:' + it.at); this.emit('event', { name: 'take', args: [it.at], quiet: true }); } }
  }
  exec(s, quiet = false) {
    const a = s.a || [];
    if (s.c === 'cast') { const m = this.world.mark(s.at); this.cast[s.who] = { who: s.who, x: m.x, y: m.y, z: m.z, yaw: m.yaw, pose: s.pose || 'idle', at: s.at }; if (!quiet) this.emit('cast', { who: s.who }); }
    else if (s.c === 'hide') { delete this.cast[a[0]]; if (!quiet) this.emit('hide', { who: a[0] }); }
    else if (s.c === 'walk') { const c = this.cast[a[0]], m = this.world.mark(a[1]); if (c) { if (quiet) Object.assign(c, { x: m.x, z: m.z, yaw: m.yaw }); else c.dest = m; c.at = a[1]; } }
    else if (s.c === 'note') { if (!this.notes.some(n => n.title === s.title)) this.notes.push({ title: s.title, text: s.text, ch: this.ch.n }); if (!quiet) this.emit('dossier', { title: s.title, text: s.text }); }
    else if (s.c === 'sfx') { if (!quiet) { this.emit('sfx', { name: a[0] }); if (a[0] === 'gust' || a[0] === 'alarm') this.emit('event', { name: a[0] }); } }
    else { this.flags.add(s.c); if (s.c.endsWith('gone')) this.flags.delete(s.c.slice(0, -4)); this.emit('event', { name: s.c, args: a, quiet }); }
  }
  nextStep() {
    while (this.stack.length) { const f = this.stack.at(-1); if (f.i < f.body.length) return f.body[f.i++]; this.stack.pop(); }
    return this.idx < this.scene.steps.length ? this.scene.steps[this.idx++] : null;
  }
  // Where a reload should pick up: the top-level step now running.
  get bookmark() { return { scene: this.si, step: Math.max(0, this.idx - (this.mode === 'done' ? 0 : 1)) }; }
  advance() {
    for (;;) {
      if (this.queue.length) return this.speak(this.queue.shift());
      if (this.task) { if (this.task.done) this.finishTask(); else { this.setMode('play'); return; } continue; }
      const s = this.nextStep();
      if (!s) {
        this.emit('sceneDone', { si: this.si });
        if (this.si + 1 < this.ch.scenes.length && !this.o.single) { this.pending = this.si + 1; this.setMode('between'); if (!this.o.manualScenes) this.enter(this.pending); return; }
        this.setMode('done'); this.emit('done'); return;
      }
      this.emit('step', this.bookmark);
      if (s.v) return this.speak(s);
      if (s.c) { this.exec(s); continue; }
      if (s.opts) { this.ask = s; this.setMode('choice'); this.emit('ask', { ask: s }); return; }
      if (s.k) { this.startTask(s); return; }
    }
  }
  proceed() { if (this.mode === 'between') this.enter(this.pending); }
  setMode(m) { if (m !== this.mode) { this.mode = m; this.emit('mode', { mode: m }); } }
  speak(l) {
    if (l.c) { this.exec(l); return this.advance(); }
    if (this.skipping) { this.line = l; this.lineT = 0; this.lineDur = 0; this.setMode('talk'); return; }
    this.line = l; this.lineT = 0; this.lineDur = this.lineLen(l); this.cur = null; this.setMode('talk'); this.emit('line', { line: l, dur: this.lineDur });
  }
  next() { if (this.mode !== 'talk') return; this.line = null; this.emit('lineEnd'); this.advance(); }
  skipTalk() {
    let guard = 0;
    while (this.mode === 'talk' && guard++ < 500) { this.skipping = true; this.line = null; this.advance(); }
    this.skipping = false; this.emit('lineEnd');
  }
  choose(i) { if (this.mode !== 'choice' || !this.ask.opts[i]) return; this.picks.push(i); this.stack.push({ body: this.ask.opts[i].body, i: 0 }); this.ask = null; this.emit('chose', { i }); this.advance(); }
  // Lines earned inside a task. Short ones ride over play; the last of a task are given the floor.
  say(lines) { for (const l of lines || []) this.queue.push(l); }
  bark(l, now = false) { if (!l) return; if (now) { this.barks = []; this.cur = null; } this.barks.push(l); if (this.barks.length > 3) { const i = this.barks.findIndex(b => !b.keep && !b.cue); if (i >= 0) this.barks.splice(i, 1); } }
  quip(k) {
    const i = QUIPS[k]?.[this.scene.as]; const l = i != null && this.o.barks?.[i];
    if (!l || this.cur || this.barks.length || (this.quipT || 0) > this.time) return;
    this.quipT = this.time + 12; this.bark(l);
  }
  startTask(d) {
    this.def = d; this.saved = { x: this.p.x, z: this.p.z, yaw: this.p.yaw }; this.hintText = '';
    this.task = makeTask(this, d); this.setMode('play'); this.emit('task', { task: this.task });
  }
  endTask() { if (this.task) { this.task.end?.(); this.emit('taskEnd', { task: this.task }); this.task = null; } this.canDash = false; this.suspectLock = false; }
  finishTask() { this.stats.tasks++; this.fails = 0; this.endTask(); }
  retry() { if (this.mode !== 'lost') return; this.fails++; this.endTask(); Object.assign(this.p, this.saved, { vx: 0, vz: 0, dashT: 0, pitch: 0 }); this.barks = []; this.cur = null; this.queue = []; this.startTask(this.def); }
  skipTask() { if (!this.task) return; this.stats.skipped++; this.helped = true; this.replay(this.def); this.queue = []; this.barks = []; this.cur = null; this.fails = 0; this.endTask(); this.mode = 'idle'; this.advance(); }

  // ---------------------------------------------------------------- body
  eye() { return { x: this.p.x, y: this.p.y + T.eyeM, z: this.p.z }; }
  forward() { const c = Math.cos(this.p.pitch); return { x: Math.sin(this.p.yaw) * c, y: Math.sin(this.p.pitch), z: Math.cos(this.p.yaw) * c }; }
  angleTo(o) { const e = this.eye(), f = this.forward(), x = o.x - e.x, y = (o.y ?? 1) - e.y, z = o.z - e.z, l = Math.hypot(x, y, z) || 1; return Math.acos(clamp((x * f.x + y * f.y + z * f.z) / l, -1, 1)); }
  face(o) { this.look = o; }
  turn(dt, I) {
    const p = this.p;
    if (I.lookX || I.lookY) { p.yaw = wrap(p.yaw - I.lookX); p.pitch = clamp(p.pitch - I.lookY, -T.pitchLimitRad, T.pitchLimitRad); if (Math.abs(I.lookX) + Math.abs(I.lookY) > 0.002) this.look = null; }
    if (this.look) {
      const e = this.eye(), o = this.look, yaw = Math.atan2(o.x - e.x, o.z - e.z), pitch = Math.atan2((o.y ?? 1.2) - e.y, Math.hypot(o.x - e.x, o.z - e.z));
      p.yaw = wrap(p.yaw + wrap(yaw - p.yaw) * (1 - Math.exp(-8 * dt))); p.pitch = damp(p.pitch, pitch, 8, dt);
      if (Math.abs(wrap(yaw - p.yaw)) < 0.01 && Math.abs(pitch - p.pitch) < 0.01) this.look = null;
    }
  }
  walk(dt, I, speed) {
    const p = this.p;
    if (this.world.L.fixed) { p.vx = p.vz = p.speed = 0; return; }
    let mx = I.mx || 0, my = I.my || 0; const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
    const top = speed ?? (this.suspect > 0.5 && !this.suspectLock ? T.suspectMps : I.run ? T.runMps : T.walkMps);
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    let wx = fx * my - fz * mx, wz = fz * my + fx * mx;
    if (I.wx != null) { wx = I.wx; wz = I.wz; }
    // dash, with a short buffer so an early press still counts
    p.dashCd -= dt; p.dashQ = I.dash ? (FEEL.buffer ? T.bufferS : 1e-3) : p.dashQ - dt;
    if (this.canDash && p.dashQ > 0 && p.dashCd <= 0) {
      const m = Math.hypot(wx, wz); p.dx = m > 0.1 ? wx / m : fx; p.dz = m > 0.1 ? wz / m : fz; p.dashT = T.dashS; p.dashCd = T.dashCooldownS; p.dashQ = 0; this.emit('dash');
    }
    const x0 = p.x, z0 = p.z;
    if (p.dashT > 0) { p.dashT -= dt; p.vx = p.dx * T.dashMps; p.vz = p.dz * T.dashMps; if (p.dashT <= 0) { p.vx *= 0.4; p.vz *= 0.4; } }
    else {
      const tx = wx * top, tz = wz * top, moving = Math.hypot(tx, tz) > 0.01, rev = tx * p.vx + tz * p.vz < 0;
      const rate = T.runMps / (moving ? T.accelS : T.stopS) * (rev ? T.turnBoost : 1) * dt;
      p.vx = approach(p.vx, tx, rate); p.vz = approach(p.vz, tz, rate);
    }
    if (p.vx || p.vz) {
      this.world.move(p, p.vx * dt, p.vz * dt);
      for (const c of Object.values(this.cast)) { const d = dist(p, c); if (d < 0.55 && d > 1e-3) this.world.move(p, (p.x - c.x) / d * (0.55 - d), (p.z - c.z) / d * (0.55 - d)); }
    }
    const moved = Math.hypot(p.x - x0, p.z - z0); p.speed = moved / dt;
    p.stride += moved; if (p.stride > 1.7) { p.stride = 0; this.emit('footstep'); }
  }

  // ---------------------------------------------------------------- step
  step(dt, I = IDLE) {
    this.time += dt;
    if (this.aidT > 0) this.aidT -= dt;
    if (this.surgeT > 0 && (this.surgeT -= dt) <= 0) this.mult = 1;
    for (const c of Object.values(this.cast)) if (c.dest) {
      const d = dist(c, c.dest), s = 1.6 * dt;
      if (d <= s) { Object.assign(c, { x: c.dest.x, z: c.dest.z, yaw: c.dest.yaw, dest: null, moving: 0 }); }
      else { c.yaw = Math.atan2(c.dest.x - c.x, c.dest.z - c.z); c.x += (c.dest.x - c.x) / d * s; c.z += (c.dest.z - c.z) / d * s; c.moving = 1.6; }
    }
    if (this.cur && (this.cur.t += dt) > this.cur.dur + 0.25) { this.cur = null; this.emit('barkEnd'); }
    if (!this.cur && this.barks.length && this.mode === 'play') { const l = this.barks.shift(); this.cur = { line: l, t: 0, dur: this.lineLen(l) }; this.emit('bark', { line: l, dur: this.cur.dur }); }
    const want = this.mode === 'play' && this.task && (this.suspectLock || (!this.task.ownAlt && this.task.ctl.alt && I.altHeld));
    const was = this.suspect > 0.5; this.suspect = approach(this.suspect, want ? 1 : 0, dt / (want ? T.suspectInS : T.suspectOutS));
    if (was !== this.suspect > 0.5) this.emit(was ? 'suspectOut' : 'suspectIn');
    this.paranoia = Math.max(0, this.paranoia - T.paranoiaCalmPerS * dt * (this.task?.alert > 0.2 ? 0 : 1));

    if (this.mode === 'talk') {
      this.lineT += dt; this.p.vx = this.p.vz = this.p.speed = 0;
      if (I.lookX || I.lookY) this.turn(dt, I);
      if ((this.o.auto?.() ?? true) && this.lineT > this.lineDur + T.lineGapS && !(this.o.hold?.(this.line) && this.lineT < this.lineDur + 3)) this.next();
      return;
    }
    if (this.mode !== 'play') return;
    const t = this.task;
    if (I.lookX || I.lookY) I = { ...I, looked: Math.abs(I.lookX) + Math.abs(I.lookY) > 0.004 };
    this.turn(dt, I);
    t.step(dt, I);
    if (t.alert > 0.5) this.unsettle(dt * 0.1);
    if (t.failed) { this.stats.fails++; this.why = t.failed; this.setMode('lost'); return; }
    if (t.done) {
      // whatever was still being said over play carries into the pause that follows
      const rest = t.kind === 'song' ? [] : this.barks.filter(l => l.keep);
      if (this.cur?.line.keep && this.cur.t < this.cur.dur * 0.5) rest.unshift(this.cur.line);
      this.barks = []; this.queue = [...rest, ...this.queue];
      this.advance();
    } else for (const l of this.queue.splice(0)) { if (l.c) this.exec(l); else { this.barks = this.barks.filter(b => b.keep || b.cue); this.barks.push({ ...l, keep: true }); if (this.cur && !this.cur.line.keep && !this.cur.line.cue) this.cur = null; } }
  }
}
