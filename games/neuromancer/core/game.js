// The campaign: runs a chapter's script over an on-foot simulation and the course engine.
import { T, FEEL, FOES } from './tuning.js';
import { layout, moveBody, findPath, free, clearLine } from './layouts.js';
import { Course, coursePilot } from './course.js';
import { Task } from './tasks.js';
import { castOf } from './script.js';
import { holdFor } from './voice.js';
import { clamp, damp, dampAngle, wrap, dist2, rng, hashStr } from './util.js';

const NONE = { mx: 0, my: 0 };
const yawTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
// Effects that leave the scene changed, replayed when a saved game resumes partway through it.
export const LASTING = new Set(['whiteout', 'void', 'fadeout', 'fadein', 'dark', 'light', 'dim', 'day', 'alarm', 'rush', 'amps', 'screen', 'duel', 'duelend', 'spot', 'headshow', 'holo', 'cabaret', 'jarre', 'stars', 'drone', 'bathchair', 'glyphs', 'dub', 'jazz']);

export class Game {
  constructor(chapters, { chapter = 0, scene = 0, quick = false, assist = false, flags = [], auto = false, score = 0 } = {}) {
    this.chapters = chapters; this.quick = quick; this.assist = assist; this.auto = auto;
    this.flags = new Set(flags); this.events = []; this.score = score; this.time = 0; this.notes = []; this.seen = new Set();
    this.fails = 0; this.buff = 0; this.stats = { kills: 0, looks: 0, perfect: 0, fails: 0 };
    this.stop = 0; this.slow = 0; this.r = rng(99);
    this.startChapter(chapter, scene);
  }
  emit(type, o = {}) { this.events.push({ type, ...o }); }
  get ch() { return this.chapters[this.ci]; }
  get ease() { return FEEL.adapt ? Math.min(T.adaptMax, this.fails * T.adaptPerFail) : 0; }

  startChapter(ci, si = 0) { this.ci = ci; this.chScore = 0; this.chStart = this.time; this.enter(si); }
  addScore(n) { n = Math.round(n * (this.buff > 0 ? T.surgeScore : 1)); this.score += n; this.chScore += n; }

  enter(si) {
    this.si = si; const sc = this.sc = this.ch.scenes[si];
    this.L = layout(sc.set); this.r = rng(hashStr(sc.id));
    const [x, z, yaw] = this.L.marks[sc.at] || this.L.marks.start;
    this.p = { id: sc.player, look: sc.player, x, z, yaw, vx: 0, vz: 0, speed: 0, hp: T.hp, st: 'move', stT: 0, act: 0, safe: 0, dashCool: 0, shotCool: 0, comboT: 0, buf: null, bufT: 0, calm: 9, cloak: 1, pose: sc.opts.pose || '' };
    this.actors = new Map(); this.foes = []; this.course = null; this.task = null; this.line = null; this.choice = null; this.goal = null; this.camOn = null; this.fx = {};
    for (const c of sc.cast) this.spawn(c);
    this.looks = sc.looks.map((l, i) => ({ ...l, key: `${sc.id}:${i}`, ...this.where(l.at) }));
    this.stack = [{ steps: sc.steps, i: 0 }]; this.mode = 'next'; this.pick = 0; this.mark = { step: 0, sub: 0 }; this.lasting = []; this.entry = this.chScore; this.wait = 0; this.camYaw = yaw; this.stepI = 0; this.fails = 0; this.alert = 0;
    this.emit('scene', { sc });
  }
  // 'molly' also finds an actor cast as 'molly3'
  actor(id) {
    if (!id) return undefined; const a = this.actors.get(id); if (a) return a;
    for (const o of this.actors.values()) if (o.id.replace(/\d+$/, '') === id) return o;
  }
  where(at) {
    const a = this.actor(at); if (a) return { x: a.x, z: a.z, actor: a };
    const m = this.L.marks[at]; if (!m) throw new Error(`${this.sc.id}: no mark ${at}`);
    return { x: m[0], z: m[1], yaw: m[2] };
  }
  spawn(c) {
    const m = this.L.marks[c.at]; if (!m) throw new Error(`${this.sc.id}: no mark ${c.at}`);
    const a = { id: c.id, look: c.look, x: m[0], z: m[1], yaw: m[2], home: m[2], speed: 0, pose: c.pose === 'follow' ? '' : c.pose, follow: c.pose === 'follow', path: null, st: 'move', stT: 0 };
    if (a.follow) { a.x = this.p.x + Math.cos(this.p.yaw) * 1.2; a.z = this.p.z - Math.sin(this.p.yaw) * 1.2; if (!free(this.L, a.x, a.z)) { a.x = this.p.x; a.z = this.p.z; } }
    this.actors.set(c.id, a); this.emit('spawn', { a }); return a;
  }

  // ------------------------------------------------------------ script flow
  next() {
    for (let guard = 0; guard < 500; guard++) {
      const f = this.stack.at(-1);
      if (!f) return this.endScene();
      if (f.i >= f.steps.length) { this.stack.pop(); continue; }
      if (f === this.stack[0]) this.stepI = f.i;
      const s = this.cur = f.steps[f.i++];
      if (s.page) this.seen.add(s.page);
      if (this.begin(s)) { this.mark = this.stack[1] ? { step: this.stepI, sub: this.stack[1].spill ? 255 : this.stack[1].i } : { step: this.stepI, sub: 0 }; return; }
    }
  }
  endScene() {
    this.line = this.choice = this.goal = this.task = null;
    if (this.si + 1 < this.ch.scenes.length) { this.mode = 'leave'; this.wait = this.quick ? 0.05 : T.fadeSec; this.emit('leave'); return; }
    this.mode = 'chapterEnd'; this.addScore(1000); this.emit('chapterEnd', { ch: this.ch, score: this.chScore, last: this.ci === this.chapters.length - 1 });
  }
  advance() { if (this.mode !== 'chapterEnd') return; if (this.ci + 1 < this.chapters.length) this.startChapter(this.ci + 1); else { this.mode = 'over'; this.emit('over'); } }

  begin(s) {
    this.line = null; this.choice = null; this.goal = null; this.task = null; this.goalT = 0;
    switch (s.t) {
      case 'say': this.mode = 'say'; this.line = s; this.lineT = 0; if (this.skipping) return false; this.emit('say', { line: s }); return true;
      case 'note':
        const read = !!this.readNotes && !s.front;
        this.note(s, false, read);
        if (!read || this.skipping) return false;
        this.mode = 'say'; this.line = { t: 'say', who: '', title: s.title, text: s.text, page: s.page, note: true }; this.lineT = 0;
        this.emit('say', { line: this.line }); return true;
      case 'do': return this.direct(s);
      case 'if': this.stack.push({ steps: this.flags.has(s.flag) !== s.not ? s.yes : s.no, i: 0 }); return false;
      case 'choose': this.skipping = false; this.mode = 'choose'; this.choice = s; this.lineT = 0; this.emit('choose', { s }); return true;
      case 'run': this.skipping = false; this.startRun(s); return true;
      default: this.skipping = false; this.camOn = null; this.startGoal(s); return true;
    }
  }
  note(s, look = false, read = false) { const n = { title: s.title, text: s.text, page: s.page, ch: this.ch.n }; this.notes.push(n); this.emit('note', { n, look, read }); }
  choose(i) {
    const o = this.choice?.opts[i]; if (!o) return;
    if (o.flag) this.flags.add(o.flag);
    this.pick = i + 1; this.mark = { step: this.stepI, sub: 1 };
    this.stack.push({ steps: o.steps, i: 0 }); this.emit('chose', { i }); this.mode = 'next'; this.choice = null;
  }
  direct({ cmd, args }) {
    const [a, b, c] = args;
    const A = this.actor(a);
    switch (cmd) {
      case 'show': for (const x of args) this.spawn(castOf(x)); return false;
      case 'hide': for (const x of args) { const o = this.actor(x); if (o) { this.actors.delete(o.id); this.emit('hide', { id: o.id }); } } return false;
      case 'move': case 'walk': case 'hurry': if (A) { const m = this.where(b); if (cmd === 'move' || this.skipping || this.quick) { A.x = m.x; A.z = m.z; A.yaw = A.home = m.yaw ?? A.yaw; A.path = null; } else { A.path = findPath(this.L, A.x, A.z, m.x, m.z); A.pace = cmd === 'hurry' ? 4.5 : T.npcMps; A.home = m.yaw ?? A.yaw; A.follow = false; } } return false;
      case 'exit': if (A) { if (this.skipping || this.quick) { this.actors.delete(A.id); this.emit('hide', { id: A.id }); } else { const m = this.where(b); A.path = findPath(this.L, A.x, A.z, m.x, m.z); A.pace = c ? 4.5 : T.npcMps * 1.3; A.leaving = true; A.follow = false; } } return false;
      case 'pose': if (a === 'me') this.p.pose = b === 'none' ? '' : b; else if (A) A.pose = b === 'none' ? '' : b; return false;
      case 'follow': if (A) { A.follow = b !== 'off'; A.pose = ''; A.path = null; } return false;
      case 'put': { const m = this.where(a); this.p.x = m.x; this.p.z = m.z; this.p.yaw = this.camYaw = m.yaw ?? this.p.yaw; this.p.vx = this.p.vz = 0; for (const o of this.actors.values()) if (o.follow) this.beside(o); this.emit('cut'); return false; }
      case 'near': { // bring someone into talking distance
        if (!A) return false; const r = +b || 2.4, p = this.p;
        if (dist2(A, p) <= r + 0.6) return false;
        const a0 = yawTo(p, A);
        for (const o of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.2, -2.2, 3.1]) {
          const x = p.x + Math.sin(a0 + o) * r, z = p.z + Math.cos(a0 + o) * r;
          if (!free(this.L, x, z, 0.4) || [...this.actors.values()].some(q => q !== A && Math.hypot(q.x - x, q.z - z) < 1)) continue;
          Object.assign(A, { x, z, path: null, follow: false }); A.yaw = A.home = yawTo(A, p); break;
        }
        return false;
      }
      case 'face': { const m = this.where(a); this.p.yaw = this.camYaw = yawTo(this.p, m); this.emit('cut'); return false; }
      case 'turn': if (A) { const m = b === 'me' ? this.p : this.where(b); A.home = yawTo(A, m); } return false;
      case 'cam': this.camOn = a === 'off' ? null : a; return false;
      case 'flag': this.flags.add(a); return false;
      case 'wait': if (this.skipping || this.quick) return false; this.mode = 'wait'; this.wait = +a; return true;
      case 'fx': this.fx[a] = b === undefined ? 1 : isNaN(+b) ? b : +b; if (LASTING.has(a)) this.lasting.push([a, this.fx[a]]); this.emit('fx', { name: a, v: this.fx[a], arg: c }); return false;
      default: this.emit('fx', { name: cmd, v: a, text: args.join(' ') }); return false;
    }
  }
  // Where to pick this scene up again: the step in progress, or the one after a finished goal.
  bookmark() {
    const over = this.mode === 'leave' || this.mark.step >= this.sc.steps.length;
    if (over && this.si + 1 < this.ch.scenes.length) return { sc: this.si + 1, step: 0, sub: 0, pick: 0, pts: this.chScore };
    return { sc: this.si, ...this.mark, pick: this.pick, pts: this.chScore };
  }
  // Replay the scene silently up to a bookmark, leaving people and lasting effects in place.
  // Returns the lines passed over.
  resume({ step = 0, sub = 0, pick = 0, pts = 0 } = {}) {
    this.chScore = this.score = this.entry = pts;
    const passed = [], kept = this.events.splice(0).filter(e => e.type === 'scene');
    step = clamp(step | 0, 0, this.sc.steps.length); sub = Math.max(0, sub | 0);
    this.skipping = true;
    for (let guard = 0; guard < 2000; guard++) {
      const top = this.stack[0], f = this.stack.at(-1); if (!top) break;
      if (f !== top && f.i >= f.steps.length) { this.stack.pop(); continue; }
      if (f === top ? f.i > step || (f.i === step && !sub) : this.stepI === step && f.i >= sub - 1) break;
      if (f === top) this.stepI = f.i;
      const s = this.cur = f.steps[f.i++]; if (!s) break;
      if (s.t === 'say') { passed.push(s); continue; }
      if (s.t === 'note') { this.notes.push({ title: s.title, text: s.text, page: s.page, ch: this.ch.n }); continue; }
      if (s.t === 'do') { if (s.cmd === 'fx' && !LASTING.has(s.args[0])) continue; if (s.cmd === 'sfx' || s.cmd === 'optic') continue; this.direct(s); continue; }
      if (s.t === 'if') { this.begin(s); continue; }
      if (s.t === 'choose') { this.choice = s; this.choose(clamp(pick - 1, 0, s.opts.length - 1)); continue; }
      if (s.t === 'run') { for (const l of s.lines) { if (l.t === 'note') this.notes.push({ title: l.title, text: l.text, page: l.page, ch: this.ch.n }); else if (l.t === 'say') passed.push(l); } continue; }
      this.pass(s);
    }
    this.skipping = false; this.mode = 'next'; this.line = this.choice = this.goal = null;
    this.mark = { step, sub };
    for (const a of this.actors.values()) if (a.follow) this.beside(a);
    this.camYaw = this.p.yaw;
    this.events = [...kept, ...this.events.filter(e => e.type === 'fx').map(e => ({ ...e, past: true }))];
    return passed;
  }
  // Put everyone where a finished goal would have left them.
  pass(s) {
    const p = this.p; p.pose = ''; this.camOn = null;
    let to = null;
    if (s.t === 'chase') {
      const path = this.L.path || Object.values(this.L.marks).slice(1, 6).map(m => [m[0], m[1]]), end = path.at(-1);
      const a = this.actors.get(s.who) || this.spawn({ id: s.who, look: s.who, at: 'start', pose: '' });
      Object.assign(a, { x: end[0], z: end[1], pose: '', follow: false, path: null }); to = { x: end[0], z: end[1], actor: a };
    } else if (s.t === 'gather') to = this.where(s.at.at(-1));
    else if (typeof s.at === 'string') to = this.where(s.at);
    if (s.t === 'flee' && !this.actors.get(s.who)) this.spawn({ id: s.who, look: s.who, at: 'start', pose: '' });
    if (!to) return;
    const d = dist2(p, to); if (d > 0.01) p.yaw = yawTo(p, to);
    const back = to.actor ? Math.min(d, 1.6) : 0;
    const q = { x: to.x - Math.sin(p.yaw) * back, z: to.z - Math.cos(p.yaw) * back };
    if (free(this.L, q.x, q.z)) { p.x = q.x; p.z = q.z; } else if (free(this.L, to.x, to.z)) { p.x = to.x; p.z = to.z; }
    for (const a of this.actors.values()) if (a.follow) this.beside(a);
  }
  beside(a) {
    const p = this.p;
    for (const k of [1.2, -1.2, 0.7, -0.7]) { const x = p.x + Math.cos(p.yaw) * k, z = p.z - Math.sin(p.yaw) * k; if (free(this.L, x, z)) { a.x = x; a.z = z; return; } }
    a.x = p.x; a.z = p.z;
  }
  skipTalk() { if (this.mode === 'say') { this.skipping = true; this.mode = 'next'; } }

  // ------------------------------------------------------------ goals
  startGoal(s) {
    this.mode = 'play'; this.p.pose = ''; this.goal = { ...s, t0: this.time }; this.cp = { x: this.p.x, z: this.p.z, yaw: this.p.yaw };
    const p = this.p; p.hp = T.hp; p.st = 'move'; p.stT = 0; p.buf = null; p.cloak = 1; this.foes = []; this.alert = 0;
    if (s.t === 'task' && !s.at) return this.startTask(s);
    if (s.t === 'gather') this.goal.left = s.at.slice();
    if (s.t === 'fight') {
      const spots = this.spots(s.foes.length, 5, 14);
      (this.quick ? s.foes.slice(0, 1) : s.foes).forEach((k, i) => this.addFoe(k, spots[i % spots.length]));
    }
    if (s.t === 'sneak') {
      const to = this.where(s.at), route = [[p.x, p.z], ...findPath(this.L, p.x, p.z, to.x, to.z)];
      let total = 0; for (let i = 1; i < route.length; i++) total += Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]);
      for (let i = 0; i < s.n; i++) {
        let d = total * (0.3 + 0.5 * (s.n === 1 ? 0.5 : i / (s.n - 1))), k = 1;
        for (; k < route.length - 1; k++) { const l = Math.hypot(route[k][0] - route[k - 1][0], route[k][1] - route[k - 1][1]); if (d < l) break; d -= l; }
        const A = route[k - 1], B = route[k], l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, ux = (B[0] - A[0]) / l, uz = (B[1] - A[1]) / l;
        const c = { x: A[0] + ux * Math.min(d, l), z: A[1] + uz * Math.min(d, l) };
        const side = sg => { const q = { ...c }; moveBody(this.L, q, -uz * 4 * sg, ux * 4 * sg); return q; };
        const f = this.addFoe('guard', [c.x, c.z]); f.watch = [side(1), side(-1)]; f.wi = i % 2; f.look = this.sc.opts.watch || 'guard'; f.base = Math.atan2(ux, uz); f.ph = i * 2;
      }
    }
    if (s.t === 'chase') {
      let a = this.actors.get(s.who); const path = this.L.path || Object.values(this.L.marks).slice(1, 6).map(m => [m[0], m[1]]);
      if (!a) { a = this.spawn({ id: s.who, look: s.who, at: 'start', pose: '' }); }
      a.x = path[0][0]; a.z = path[0][1]; a.pose = ''; a.follow = false;
      a.path = []; let prev = path[0]; for (const q of path.slice(1)) { a.path.push(...findPath(this.L, prev[0], prev[1], q[0], q[1])); prev = q; }
      if (this.quick) a.path = a.path.slice(-1);
      a.pace = T.chaseMps; a.chased = true; this.goal.runner = a;
    }
    if (s.t === 'flee') {
      let a = this.actors.get(s.who); if (!a) a = this.spawn({ id: s.who, look: s.who, at: 'start', pose: '' });
      const to = this.where(s.at); let dx = p.x - to.x, dz = p.z - to.z; const l = Math.hypot(dx, dz) || 1;
      const q = { x: p.x, z: p.z }; moveBody(this.L, q, dx / l * 9, dz / l * 9);
      if (dist2(q, p) < 5) { const sp = this.spots(1, 6, 12)[0]; q.x = sp[0]; q.z = sp[1]; }
      Object.assign(a, { x: q.x, z: q.z, pose: '', follow: false, path: null, hunter: true, repath: 0 }); this.goal.hunter = a; this.goal.grace = 1.2;
    }
    this.emit('goal', { goal: this.goal });
  }
  spots(n, d0, d1) {
    const out = [], p = this.p;
    for (let i = 0; i < 400 && out.length < n; i++) {
      const a = this.r() * 6.283, d = d0 + this.r() * (d1 - d0) * (i > 200 ? 0.5 : 1), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
      if (free(this.L, x, z, 0.5) && (i > 250 || clearLine(this.L, p.x, p.z, x, z, 0.2)) && out.every(o => Math.hypot(o[0] - x, o[1] - z) > 1.5)) out.push([x, z]);
    }
    if (!out.length) for (const m of Object.values(this.L.marks)) if (free(this.L, m[0], m[1]) && Math.hypot(m[0] - p.x, m[1] - p.z) > 2) out.push([m[0], m[1]]);
    return out.length ? out : [[p.x, p.z]];
  }
  addFoe(k, [x, z]) {
    const d = FOES[k]; if (!d) throw new Error('no foe ' + k);
    const f = { id: 'foe' + (this.fid = (this.fid || 0) + 1), kind: k, d, look: d.look, x, z, yaw: 0, hp: d.hp, max: d.hp, st: 'move', stT: 0, cool: 1 + this.r() * 1.5, vx: 0, vz: 0, speed: 0, act: this.r.int(0, 5), seen: 0, fired: false, orbit: this.r() < 0.5 ? 1 : -1 };
    f.yaw = yawTo(f, this.p); this.foes.push(f); this.emit('foe', { f }); return f;
  }
  startTask(s) { this.mode = 'task'; this.task = new Task(s.kind, { n: s.n, quick: this.quick, assist: this.assist, seed: this.stepI }); this.p.vx = this.p.vz = this.p.speed = 0; this.emit('task', { task: this.task, s }); }
  complete(pts = 100) {
    this.addScore(pts); this.emit('goalDone', { goal: this.goal, pts });
    const g = this.goal; if (g?.runner) g.runner.chased = false; if (g?.hunter) { g.hunter.hunter = false; g.hunter.path = null; g.hunter.speed = 0; }
    this.goal = null; this.task = null; this.mode = 'next'; this.fails = 0; this.mark = { step: this.stepI + 1, sub: 0 }; this.p.st = 'move'; this.p.hp = T.hp; this.p.cloaked = false; this.alert = 0;
    if (this.foes.length) { this.foes = []; this.emit('clearFoes'); }
  }
  fail(why) { if (this.mode === 'failed') return; this.mode = 'failed'; this.why = why; this.wait = this.quick ? 0.2 : T.retrySec; this.fails++; this.stats.fails++; this.emit('fail', { why }); }
  retry() {
    if (this.mode !== 'failed' || this.wait > 0) return;
    const s = this.cur; this.emit('retry');
    if (s.t === 'run') return this.startRun(s);
    Object.assign(this.p, this.cp); this.emit('cut'); this.emit('clearFoes', { now: true }); this.startGoal(s);
  }
  skipGoal() { // assist: step past the current challenge
    if (!['play', 'task', 'run', 'failed'].includes(this.mode)) return;
    if (this.cur.t === 'run') { for (const l of this.cur.lines) if (l.t === 'note') this.note(l); else if (l.page) this.seen.add(l.page); this.course = null; this.emit('runEnd', { skipped: true }); this.mode = 'next'; this.mark = { step: this.stepI + 1, sub: 0 }; return; }
    this.foes = []; this.emit('clearFoes', { now: true });
    if (this.goal && typeof this.goal.at === 'string') { const m = this.where(this.goal.at); if (free(this.L, m.x, m.z)) { this.p.x = m.x; this.p.z = m.z; } }
    this.complete(0);
  }
  startRun(s) {
    this.mode = 'run'; this.goal = null;
    this.course = new Course(s.course, { seed: this.ci + 1, quick: this.quick, assist: this.assist, ease: this.ease, lines: s.lines, voiced: this.quick ? null : this.voiced });
    this.emit('run', { course: this.course, s });
  }

  // What the player is heading for, for markers.
  targets() {
    const g = this.goal; if (!g || this.mode !== 'play') return [];
    if (g.t === 'gather') return g.left.map(a => ({ ...this.where(a), key: a }));
    if (g.t === 'chase') return [{ x: g.runner.x, z: g.runner.z, actor: g.runner }];
    if (g.t === 'fight') return [];
    return g.at ? [this.where(g.at)] : [];
  }
  // The thing the interact button would use now.
  focus() {
    if (this.mode !== 'play') return null; const g = this.goal, p = this.p; let best = null, bd = 1e9;
    if (g.t === 'go' || g.t === 'task' || g.t === 'gather') for (const t of this.targets()) { const d = dist2(p, t); if (d < T.reachM + (t.actor ? 0.3 : 0.4) && d < bd) { bd = d; best = { ...t, kind: 'goal', label: g.label }; } }
    if (best) return best;
    if (g.t === 'fight' || g.t === 'flee' || g.t === 'chase') return null;
    for (const l of this.looks) { if (l.done) continue; const d = dist2(p, l); if (d < T.lookReachM && d < bd) { bd = d; best = { ...l, kind: 'look', label: l.title, ref: l }; } }
    return best;
  }

  // ------------------------------------------------------------ frame
  update(dt, inp = NONE) {
    this.time += dt;
    if (this.stop > 0) { // a press during the freeze still counts
      this.stop -= dt; const b = inp.dash ? 'dash' : inp.alt ? 'alt' : inp.press ? 'press' : null;
      if (b && FEEL.buffer && this.mode === 'play' && this.goal.t === 'fight') { this.p.buf = b; this.p.bufT = T.bufferMs / 1000; }
      return;
    }
    if (this.slow > 0) { this.slow -= dt; dt *= T.slowMoScale; }
    if (this.buff > 0) this.buff -= dt;
    switch (this.mode) {
      case 'next': this.next(); break;
      case 'leave': if ((this.wait -= dt) <= 0) this.enter(this.si + 1); break;
      case 'wait': this.idle(dt); if ((this.wait -= dt) <= 0) this.mode = 'next'; break;
      case 'say': this.lineT += dt; this.idle(dt);
        if ((inp.press && this.lineT > 0.12) || ((this.auto || inp.auto) && this.lineT > (this.quick ? 0.02 : holdFor(this.line, inp.voiced)))) { this.mode = 'next'; this.next(); }
        break;
      case 'choose': this.lineT += dt; this.idle(dt); if (inp.pick >= 0 && this.lineT > 0.2) this.choose(inp.pick); else if (this.auto && this.lineT > (this.quick ? 0.02 : 1)) this.choose(0); break;
      case 'task': {
        this.idle(dt); const t = this.task; t.step(dt, this.auto ? t.pilot() : inp);
        for (const e of t.events.splice(0)) this.emit('taskEv', { e });
        if (t.done) { this.stats.perfect += t.perfect; this.complete(t.score); }
        break;
      }
      case 'run': {
        const c = this.course; c.step(dt, this.auto ? { ...coursePilot(c), owed: inp.owed } : inp);
        for (const e of c.events.splice(0)) {
          if (e.type === 'line') { if (e.line.page) this.seen.add(e.line.page); if (e.line.t === 'note') { this.note(e.line); continue; } if (e.line.t === 'do') { this.direct(e.line); continue; } }
          if (e.type === 'kill') this.stats.kills++;
          this.emit('runEv', { e });
        }
        if (c.failed) this.fail(c.why);
        else if (c.done) {
          c.score = Math.round(c.score * T.courseScore / 10) * 10; this.addScore(c.score); this.course = null; this.fails = 0; this.mode = 'next'; this.mark = { step: this.stepI + 1, sub: 0 }; this.emit('runEnd', { score: c.score });
          // lines the flight outran are still heard
          let rest = [];
          if (this.unheard) {
            const fresh = ev => ev.type === 'runEv' && ev.e.type === 'line';
            rest = [...this.unheard(), ...this.events.filter(fresh).map(ev => ev.e.line)]; this.events = this.events.filter(ev => !fresh(ev));
          } if (rest.length) this.stack.push({ steps: rest.map(l => ({ t: 'say', who: l.who, text: l.text, page: l.page, rep: l.rep })), i: 0, spill: true });
        }
        break;
      }
      case 'failed': this.wait -= dt; if (!this.course) this.idle(dt); if (this.wait <= 0 && (inp.press || this.auto)) this.retry(); break;
      case 'play': this.play(dt, this.auto ? this.pilot(dt) : inp); break;
    }
  }

  idle(dt) {
    const p = this.p; p.speed = damp(p.speed, 0, 12, dt); p.vx = p.vz = 0; p.stT += dt;
    const who = this.line && this.actor(this.line.who);
    if (who && dist2(who, p) < 32 && !p.pose) p.yaw = dampAngle(p.yaw, yawTo(p, who), 5, dt);
    this.moveActors(dt);
  }
  moveActors(dt) {
    const p = this.p;
    for (const a of this.actors.values()) {
      a.stT += dt; let sp = 0;
      if (a.follow) {
        const d = dist2(a, p);
        if (d > 30) { a.x = p.x; a.z = p.z; a.path = null; }
        else if (d > T.followGapM + (a.moving ? 0 : 0.8)) {
          a.moving = true; a.repath = (a.repath || 0) - dt;
          if (a.repath <= 0 || !a.path) { a.path = findPath(this.L, a.x, a.z, p.x, p.z); a.repath = 0.5; }
          a.pace = clamp((d - T.followGapM) * 1.8 + 1, 1.2, T.followMps + 1);
        } else { a.moving = false; a.path = null; if (d < 0.8 && this.mode !== 'play') this.beside(a); }
      }
      if (a.hunter && this.mode === 'play') {
        this.goal.grace -= dt; a.repath -= dt;
        if (this.goal.grace <= 0) { if (a.repath <= 0) { a.path = findPath(this.L, a.x, a.z, p.x, p.z); a.repath = 0.3; } a.pace = T.fleeMps * (1 - this.ease) * (this.assist ? 0.85 : 1); }
      }
      if (a.path?.length) {
        let pace = a.pace || T.npcMps;
        if (a.chased) { const d = dist2(a, p); pace *= d > 14 ? 0.35 : d > 9 ? 0.7 : d < 4 ? 1.25 : 1; }
        const [tx, tz] = a.path[0], dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz), st = pace * dt;
        if (d <= st) { a.x = tx; a.z = tz; a.path.shift(); } else { a.x += dx / d * st; a.z += dz / d * st; a.yaw = dampAngle(a.yaw, Math.atan2(dx, dz), 10, dt); }
        sp = pace;
        if (!a.path.length) { a.path = null; if (a.leaving) { this.actors.delete(a.id); this.emit('hide', { id: a.id }); continue; } }
      } else if (!['lie', 'dead', 'sit'].includes(a.pose)) {
        const talking = this.mode === 'say' || this.mode === 'choose', d = dist2(a, p);
        const engaged = (talking && d < 32 && (this.actor(this.line?.who) === a || a.follow || d < 4)) || (a.follow && d < 5);
        a.yaw = dampAngle(a.yaw, engaged ? yawTo(a, p) : a.home, 5, dt);
      }
      a.speed = damp(a.speed, sp, 10, dt);
    }
  }

  play(dt, inp) {
    const p = this.p, g = this.goal, fighting = g.t === 'fight';
    this.goalT += dt; p.stT += dt; p.safe -= dt; p.dashCool -= dt; p.shotCool -= dt; p.comboT -= dt; p.calm += dt;
    if (inp.camYaw !== undefined) this.camYaw = inp.camYaw;
    // movement relative to the camera
    let mx = inp.mx || 0, my = inp.my || 0; const mag = Math.min(1, Math.hypot(mx, my));
    const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
    let wx = fx * my - fz * mx, wz = fz * my + fx * mx; const wl = Math.hypot(wx, wz) || 1; wx /= wl; wz /= wl;
    const urgent = fighting || g.t === 'chase' || g.t === 'flee';
    const top = (inp.walk ? T.walkMps : urgent || inp.run ? T.runMps : mag > 0.6 ? (this.L.ceil ? T.indoorMps : T.jogMps) : T.walkMps) * (this.sc.opts.limp ? T.limpPace : 1) * (p.cloaked ? 0.85 : 1);
    const sp = top * (mag > 0.6 || inp.run ? 1 : mag / 0.6);

    // buffered actions. While exploring, the dodge key uses whatever is in reach.
    const calm = !urgent && g.t !== 'sneak', loose = inp.click || (calm && inp.dash && !inp.press), use = inp.press || (calm && inp.dash);
    const act = inp.dash && !calm ? 'dash' : inp.alt ? 'alt' : use ? 'press' : null;
    if (act && (fighting || act === 'dash' || (act === 'alt' && g.t === 'sneak'))) { p.buf = act; p.bufT = FEEL.buffer ? T.bufferMs / 1000 : 0.001; }
    else if (use) { if (!loose || (this.goalT > T.looseGraceSec && this.focus())) this.interact(); }
    else if (inp.alt && !inp.click) this.emit('deny');
    if (this.mode !== 'play') return;
    p.bufT -= dt; if (p.bufT < 0) p.buf = null;
    const canAct = p.st === 'move' || (p.st === 'strike' && p.stT > T.strikeSec * 0.7) || (p.st === 'shoot' && p.stT > 0.15);
    if (p.buf && (canAct || (p.buf === 'dash' && p.st !== 'dash'))) {
      const b = p.buf; p.buf = null;
      if (b === 'dash') {
        if (p.dashCool <= 0) { p.st = 'dash'; p.stT = 0; p.dashCool = T.dashCoolSec + T.dashSec; p.safe = Math.max(p.safe, T.dashSafeSec); if (mag > 0.1) p.yaw = Math.atan2(wx, wz); p.dashAt = this.time; this.emit('dash'); }
        else this.emit('deny');
      } else if (b === 'alt' && g.t === 'sneak') { if (p.cloaked || p.cloak > 0.2) { p.cloaked = !p.cloaked; this.emit('cloak', { on: p.cloaked }); } else this.emit('deny'); }
      else if (b === 'alt') this.shoot();
      else this.strike(mag > 0.1 ? Math.atan2(wx, wz) : p.yaw);
    }

    let tvx = wx * sp, tvz = wz * sp;
    if (p.st === 'dash') { tvx = Math.sin(p.yaw) * T.dashMps; tvz = Math.cos(p.yaw) * T.dashMps; p.vx = tvx; p.vz = tvz; if (p.stT > T.dashSec) { p.st = 'move'; p.stT = 0; p.vx *= 0.4; p.vz *= 0.4; } }
    else {
      if (p.st === 'strike') {
        if (!p.hitDone && p.stT >= T.strikeHitSec) { p.hitDone = true; this.land(); }
        const lunge = p.lunge > 0 && p.stT < 0.1 ? p.lunge / 0.1 : 0; p.vx = Math.sin(p.yaw) * lunge; p.vz = Math.cos(p.yaw) * lunge;
        if (p.stT > T.strikeSec || (p.stT > 0.2 && mag > 0.3)) { p.st = 'move'; p.stT = 0; }
      } else {
        if (p.st === 'shoot' && p.stT > 0.3) { p.st = 'move'; p.stT = 0; }
        if (p.st === 'hurt') { tvx *= 0.3; tvz *= 0.3; if (p.stT > 0.3) { p.st = 'move'; p.stT = 0; } }
        const turning = tvx * p.vx + tvz * p.vz < 0, rate = T.runMps / (sp > 0.1 ? T.accelSec : T.stopSec) * (turning ? T.turnBoost : 1) * (this.L.zeroG ? 0.35 : 1);
        const dx = tvx - p.vx, dz = tvz - p.vz, dl = Math.hypot(dx, dz), mxs = rate * dt;
        if (dl <= mxs) { p.vx = tvx; p.vz = tvz; } else { p.vx += dx / dl * mxs; p.vz += dz / dl * mxs; }
        if (mag > 0.1 && p.st === 'move') p.yaw = dampAngle(p.yaw, Math.atan2(wx, wz), T.turnRate, dt);
      }
    }
    const ox = p.x, oz = p.z; moveBody(this.L, p, p.vx * dt, p.vz * dt, T.bodyRadiusM);
    for (const a of this.actors.values()) if (!a.hunter && !a.chased && a.pose !== 'lie' && a.pose !== 'dead') { const d = dist2(a, p); if (d < 0.6 && d > 1e-3) moveBody(this.L, p, (p.x - a.x) / d * (0.6 - d), (p.z - a.z) / d * (0.6 - d), T.bodyRadiusM); }
    p.speed = damp(p.speed, Math.hypot(p.x - ox, p.z - oz) / dt, 20, dt);
    this.moveActors(dt);
    if (FEEL.regen && p.calm > T.regenDelaySec) p.hp = Math.min(T.hp, p.hp + T.regenPerSec * dt);

    switch (g.t) {
      case 'reach': if (dist2(p, this.where(g.at)) < T.arriveM + 0.4) this.complete(100); break;
      case 'chase': { const a = g.runner; if (!a.path && dist2(p, a) < 4) this.complete(300); else if (dist2(p, a) > T.chaseLoseM * 1.5) this.fail('You lost them in the crowd'); break; }
      case 'flee': if (dist2(p, this.where(g.at)) < T.arriveM + 0.6) this.complete(300); else if (dist2(p, g.hunter) < T.fleeCatchM && !this.quick) this.fail('You were caught'); break;
      case 'fight': this.fight(dt); break;
      case 'sneak': this.sneak(dt); break;
    }
    if (this.mode === 'play' && this.goalT > T.hintAfterSec && !g.hinted) { g.hinted = true; this.emit('hint', { goal: g }); }
  }
  interact() {
    const f = this.focus(), g = this.goal;
    if (!f) { this.emit('deny'); return; }
    if (dist2(this.p, f) > 0.2) this.p.yaw = yawTo(this.p, f);
    this.emit('use', { f });
    if (f.kind === 'look') { f.ref.done = true; this.stats.looks++; this.seen.add(f.page); this.addScore(50); this.note(f.ref, true); return; }
    if (g.t === 'task') return this.startTask(g);
    if (g.t === 'gather') { g.left = g.left.filter(k => k !== f.key); this.addScore(50); this.emit('gathered', { left: g.left.length, key: f.key }); if (!g.left.length) this.complete(150); return; }
    this.complete(100);
  }

  // ------------------------------------------------------------ combat
  nearest(range, yaw = this.p.yaw, cone = 180) {
    let best = null, bs = 1e9;
    for (const f of this.foes) { if (f.st === 'dead') continue; const d = dist2(f, this.p), a = Math.abs(wrap(yawTo(this.p, f) - yaw)) * 57.3; if (d > range || a > cone) continue; const s = d + a * 0.03; if (s < bs) { bs = s; best = f; } }
    return best;
  }
  strike(yaw) {
    const p = this.p; p.act = p.comboT > 0 ? (p.act + 1) % 3 : 0; p.comboT = T.comboResetSec + T.strikeSec;
    const f = FEEL.magnet ? this.nearest(T.magnetM, yaw, T.magnetDeg) || this.nearest(T.magnetM) : null;
    p.yaw = f ? yawTo(p, f) : yaw; p.lunge = f ? clamp(dist2(p, f) - T.strikeGapM, 0, 2) : 0.3; p.st = 'strike'; p.stT = 0; p.hitDone = false; p.tgt = f;
    this.emit('swing', { act: p.act });
  }
  land() {
    const p = this.p, f = p.tgt && p.tgt.st !== 'dead' ? p.tgt : this.nearest(T.strikeReachM, p.yaw, 60);
    if (!f || dist2(f, p) > T.strikeReachM + 0.4) return;
    const counter = FEEL.counter && this.time - (p.counterAt ?? -9) < T.counterSec; if (counter) p.counterAt = -9;
    if (counter) this.emit('counter', { f });
    this.hitFoe(f, T.strikeDmg * (counter ? T.counterDmg : p.act === 2 ? 1.5 : 1) * (this.buff > 0 ? 1.5 : 1), p.act === 2 || counter);
  }
  shoot() {
    const p = this.p; if (p.shotCool > 0) { p.buf = 'alt'; p.bufT = Math.max(p.bufT, 0.05); return; }
    const f = this.nearest(T.shotRangeM, this.auto ? p.yaw : this.camYaw, T.aimConeDeg * 2) || this.nearest(T.shotRangeM);
    p.shotCool = T.shotCoolSec; p.st = 'shoot'; p.stT = 0; if (f) p.yaw = yawTo(p, f);
    this.emit('shoot', { x: f ? f.x : p.x + Math.sin(p.yaw) * 15, z: f ? f.z : p.z + Math.cos(p.yaw) * 15 });
    if (f) this.hitFoe(f, T.shotDmg * (this.buff > 0 ? 1.5 : 1), false, true);
  }
  hitFoe(f, dmg, heavy, ranged) {
    f.hp -= dmg; f.heavy = !!heavy; f.hits = (f.hits || 0) + 1; const a = yawTo(this.p, f), k = T.knockMps * (heavy ? 1.6 : ranged ? 0.4 : 1);
    f.vx = Math.sin(a) * k; f.vz = Math.cos(a) * k;
    if (f.hp <= 0) {
      f.hp = 0; f.st = 'dead'; f.stT = 0; this.stats.kills++; this.addScore(150);
      const last = this.foes.every(o => o.st === 'dead');
      if (FEEL.hitStop) this.stop = T.killStopMs / 1000; if (last && FEEL.slowMo && !this.quick) this.slow = T.slowMoSec;
      this.emit('kill', { f, last }); return;
    }
    if (f.kind !== 'heavy' || heavy || f.st !== 'wind') { if (!(ranged && f.st === 'wind' && f.d.ranged)) { f.st = 'hurt'; f.stT = 0; f.cool = Math.max(f.cool, 0.5); } }
    if (FEEL.hitStop && !ranged) this.stop = T.hitStopMs / 1000 * (heavy ? 1.5 : 1);
    this.emit('hit', { f, heavy, ranged });
  }
  hurtPlayer(n, from, why) {
    const p = this.p;
    if (p.st === 'dash' || this.time - (p.dashAt ?? -9) < T.dashSafeSec) { if (this.time - p.dashAt < T.perfectDodgeSec + 0.1 && !p.dodged) { p.dodged = p.counterAt = this.time; this.addScore(100); this.emit('perfect'); if (FEEL.slowMo) this.slow = 0.35; } return; }
    if (p.safe > 0 && FEEL.mercy) return;
    let d = n * (this.assist ? T.assistDmg : 1) * (1 - this.ease) * (this.quick ? 0 : 1);
    if (FEEL.lastSliver && p.hp > 25 && d >= p.hp) d = p.hp - 4;
    p.hp = Math.max(0, p.hp - d); p.safe = T.mercySec; p.calm = 0;
    if (p.st === 'move') { p.st = 'hurt'; p.stT = 0; }
    this.emit('hurt', { from, dmg: d });
    if (p.hp <= 0) { p.st = 'dead'; p.stT = 0; this.fail(why); }
  }
  fight(dt) {
    const p = this.p; if (this.time - (p.dodged || 0) > 1) p.dodged = 0;
    let tokens = (FEEL.tokens ? T.attackTokens - (p.hp < 35 ? 1 : 0) : 9) - this.foes.filter(f => f.st === 'wind').length;
    for (const f of this.foes) {
      f.stT += dt; f.cool -= dt; const d = dist2(f, p), to = yawTo(f, p);
      moveBody(this.L, f, f.vx * dt, f.vz * dt); f.vx = damp(f.vx, 0, T.knockDecay, dt); f.vz = damp(f.vz, 0, T.knockDecay, dt);
      if (f.st === 'dead') continue;
      const onScreen = Math.abs(wrap(yawTo(p, f) - this.camYaw)) < 1.1 || this.auto; f.seen = onScreen ? f.seen + dt : 0;
      let sp = 0;
      if (f.st === 'hurt') { if (f.stT > 0.35) { f.st = 'move'; f.stT = 0; } }
      else if (f.st === 'wind') {
        if (f.stT < f.d.wind * 0.7) { f.yaw = dampAngle(f.yaw, to, 8, dt); f.ax = p.x; f.az = p.z; }
        if (f.stT >= f.d.wind) {
          f.st = 'act'; f.stT = 0; f.cool = f.d.cool * (0.8 + this.r() * 0.5);
          if (f.d.ranged) {
            const miss = FEEL.firstMiss && !f.fired; f.fired = true;
            const ax = f.ax + (miss ? 1.5 : 0), az = f.az; this.emit('foeShot', { f, x: ax, z: az });
            if (!miss && Math.hypot(ax - p.x, az - p.z) < 1.0) this.hurtPlayer(f.d.dmg, f, f.d.beam ? 'A laser found you' : 'Gunfire cut you down');
            else if (!miss && p.st === 'dash') this.hurtPlayer(0, f, '');
          } else {
            f.vx = Math.sin(f.yaw) * 5; f.vz = Math.cos(f.yaw) * 5; this.emit('foeSwing', { f });
            if (d < f.d.reach + 0.5 && Math.abs(wrap(to - f.yaw)) < 1.2) this.hurtPlayer(f.d.dmg, f, 'You were overwhelmed');
          }
        }
      } else if (f.st === 'act') { if (f.stT > 0.5) { f.st = 'move'; f.stT = 0; f.act++; } }
      else {
        f.yaw = dampAngle(f.yaw, to, 8, dt);
        const want = f.d.ranged ? f.d.keep : 1.5;
        const ready = f.cool <= 0 && tokens > 0 && (f.seen > T.offscreenGraceSec || d < 3 && f.cool < -1.5);
        if (ready && d < f.d.reach + (f.d.ranged ? 0 : 0.3)) { f.st = 'wind'; f.stT = 0; f.ax = p.x; f.az = p.z; tokens--; this.emit('wind', { f }); }
        else {
          let mx = 0, mz = 0; const ux = Math.sin(to), uz = Math.cos(to);
          if (d > (ready || f.d.ranged ? want : 3.2)) { mx = ux; mz = uz; sp = f.d.speed; }
          else if (f.d.ranged && d < want * 0.6) { mx = -ux; mz = -uz; sp = f.d.speed * 0.7; }
          else { mx = -uz * f.orbit; mz = ux * f.orbit; sp = 1.2; }
          const ox = f.x, oz = f.z; moveBody(this.L, f, mx * sp * dt, mz * sp * dt); if (Math.hypot(f.x - ox, f.z - oz) < sp * dt * 0.3) f.orbit = -f.orbit;
        }
      }
      for (const o of this.foes) if (o !== f && o.st !== 'dead') { const e = dist2(o, f); if (e < 0.9 && e > 1e-3) moveBody(this.L, f, (f.x - o.x) / e * (0.9 - e) * 0.5, (f.z - o.z) / e * (0.9 - e) * 0.5); }
      if (d < 0.7 && d > 1e-3) moveBody(this.L, f, (f.x - p.x) / d * (0.7 - d), (f.z - p.z) / d * (0.7 - d));
      f.speed = damp(f.speed, sp, 10, dt);
      if (this.mode !== 'play') return;
    }
    if (this.foes.every(f => f.st === 'dead' && f.stT > (this.quick ? 0.1 : 0.9))) this.complete(400);
  }
  sneak(dt) {
    const p = this.p, g = this.goal;
    if (p.cloaked) { p.cloak -= dt / T.cloakSec; if (p.cloak <= 0) { p.cloak = 0; p.cloaked = false; this.emit('cloak', { on: false }); } } else p.cloak = Math.min(1, p.cloak + dt * T.cloakRegen * 0.6);
    let seen = false;
    for (const f of this.foes) {
      f.stT += dt; const w = f.watch[f.wi], d = dist2(f, w); let sp = 0;
      if (d > 0.2 && f.stT > 1.5) { sp = 1.3; f.x += (w.x - f.x) / d * Math.min(d, sp * dt); f.z += (w.z - f.z) / d * Math.min(d, sp * dt); }
      else if (d <= 0.2) { f.wi ^= 1; f.stT = 0; }
      f.speed = sp;
      // watchers sweep across the route
      f.yaw = f.base + Math.PI + Math.sin(this.time * 0.7 + f.ph) * 1.3;
      const dp = dist2(f, p), ang = Math.abs(wrap(yawTo(f, p) - f.yaw)) * 57.3;
      f.sees = !p.cloaked && dp < T.sightM && (ang < T.sightDeg / 2 || dp < 1.5);
      if (f.sees) seen = true;
    }
    const before = this.alert;
    this.alert = clamp(this.alert + (seen ? T.noticePerSec * (1 - this.ease) * (this.assist ? 0.6 : 1) : -T.forgetPerSec) * dt, 0, 1);
    if (before === 0 && this.alert > 0) this.emit('noticed');
    if (this.alert >= 1 && !this.quick) return this.fail('Security spotted you');
    if (dist2(p, this.where(g.at)) < T.arriveM + 0.6) { this.foes = []; this.emit('clearFoes', { now: true }); this.complete(300); }
  }

  // ------------------------------------------------------------ autopilot
  pilot(dt) {
    const g = this.goal, p = this.p, out = { mx: 0, my: 0, camYaw: 0 };
    const go = (x, z, run = true) => {
      this.navT = (this.navT || 0) - dt;
      if (!this.nav || this.navT <= 0 || this.navG !== g) { this.nav = findPath(this.L, p.x, p.z, x, z); this.navT = 0.6; this.navG = g; }
      while (this.nav.length > 1 && Math.hypot(this.nav[0][0] - p.x, this.nav[0][1] - p.z) < 0.4) this.nav.shift();
      const [tx, tz] = this.nav[0], dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz) || 1;
      // camYaw 0: forward is +z, right is -x
      out.my = dz / d; out.mx = -dx / d; out.run = run; return out;
    };
    if (this.quick && g.t !== 'fight' && this.goalT > 0.1) { // tests skip the walking
      const t = this.targets()[0];
      if (g.t === 'chase') { g.runner.path = null; }
      if (t) { p.x = t.x; p.z = t.z; if (t.actor) { p.x += 0.5; } if (['go', 'task', 'gather'].includes(g.t)) out.press = true; }
      return out;
    }
    if (g.t === 'fight') {
      const f = this.nearest(100); if (!f) return out;
      const d = dist2(f, p);
      if (this.quick) { this.hitFoe(f, 999, true); return out; }
      if (f.st === 'wind' && f.stT > f.d.wind - 0.15 && p.dashCool <= 0 && (d < 3 || f.d.ranged)) { out.dash = true; out.mx = 1; return out; }
      if (d > 1.8) { go(f.x, f.z); if (d > 6 && p.shotCool <= 0) out.alt = true; return out; }
      if (p.st === 'move') out.press = true; return out;
    }
    const t = this.targets().sort((a, b) => dist2(a, p) - dist2(b, p))[0]; if (!t) return out;
    if (g.t === 'sneak') { const near = this.foes.some(f => dist2(f, p) < 9); if (near && !p.cloaked && (this.alert > 0.2 || p.cloak > 0.9)) out.alt = true; if (!near && p.cloaked) out.alt = true; }
    if (['go', 'task', 'gather'].includes(g.t) && dist2(p, t) < T.reachM - 0.3) { out.press = true; return out; }
    return go(t.x, t.z);
  }
}
