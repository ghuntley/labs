// One scene of the story: dialogue, staging, exploration and the games between.
import { T, FEEL, DIFFICULTY } from './tuning.js';
import { buildLayout } from './places.js';
import { makeEngine } from './engines.js';
import { bodyOf, heightOf, LOOKS } from './cast.js';
import { clamp, damp, turn, wrap, dist2 } from './util.js';

export const NO_INPUT = Object.freeze({ mx: 0, mz: 0, yaw: 0, act: false, actP: false, altP: false, helpP: false, sprint: false, pick: -1, tile: -1, px: null, py: null });
const STILL = new Set(['sit', 'lie', 'kneel', 'crouch', 'ground', 'lotus']);

// Every model a scene can show.
export function modelsIn(scene) {
  const out = new Set([scene.play.model, ...scene.cast.map(c => c.model)]);
  const walk = b => { for (const x of b) { if (x.opts) x.opts.forEach(o => walk(o.body)); else if (x.c === 'show') out.add(x.a[1]); } };
  for (const s of scene.steps) { if (s.body) walk(s.body); for (const sp of s.spots || []) walk(sp.body); }
  return [...out];
}

export class Game {
  // o: { layout, difficulty, voiceLen(line) -> seconds, auto, quick }
  constructor(scene, o = {}) {
    this.scene = scene; this.o = scene.opt || {};
    this.L = o.layout || buildLayout(scene.set, scene);
    this.diff = DIFFICULTY[o.difficulty] || DIFFICULTY.normal;
    this.voiceLen = o.voiceLen || (() => 0); this.auto = o.auto ?? true; this.quick = o.quick || 1;
    this.seed = o.seed; this.t = 0; this.events = []; this.score = 0; this.stats = { spots: 0, secrets: 0, perfect: 0, gates: 0, quiz: 0, games: 0 };
    this.fails = 0; this.courage = 0; this.stopT = 0; this.done = false; this.endT = 0; this.heard = [];
    this.st = { look: scene.look, music: scene.music, cam: null, tags: { ...(this.L.tags || {}) }, slice: 0, rush: 0, fx: {} };
    for (const [k, v] of Object.entries(this.st.tags)) this.L.toggle(k, v);
    this.actors = []; this.byId = {};
    const pl = scene.play;
    this.p = this.spawn('yat', pl.model, pl.at, pl.pose, pl.yaw);
    for (const c of scene.cast) this.spawn(c.who, c.model, c.at, c.pose, c.yaw);
    this.follow = new Set(scene.follow || []); this.lead = scene.lead ? { ...scene.lead, i: 0 } : null;
    this.si = -1; this.talk = null; this.explore = null; this.game = null; this.phase = ''; this.phaseT = 0;
    this.cue = null; this.cueQ = []; this.near = null; this.buf = 0; this.idleT = 0; this.lineN = 0;
    this.dash = 0; this.dashCd = 0; this.dashBuf = 0; this.mercy = 0; this.kx = this.kz = 0; this.strikes = []; this.strikeT = T.stormGraceS; this.nid = 0;
    this.nextStep();
  }

  emit(type, o = {}) { this.events.push({ type, ...o }); }
  add(n, why) { n = Math.round(n); if (n <= 0) return; this.score = Math.min(this.game?.maxScore || T.maxScore, this.score + n); if (why) this.emit('score', { n, why }); }
  lineTime(l) { return this.voiceLen(l) || Math.max(T.readMinS, l.t.length * T.readPerCharS); }
  cueTime(def) { return this.quick > 1 ? 0 : def.cues.reduce((s, c) => s + this.lineTime(c) + T.cueGapS, 0); }
  // Pull cues earlier where they would otherwise pile up and spill past the end.
  planCues(def, dur) {
    const at = def.cues.map(c => c.at);
    if (this.quick > 1) return at;
    let end = dur + 1;
    for (let i = at.length - 1; i >= 0; i--) { const s = Math.min(at[i] * dur, end - this.lineTime(def.cues[i]) - T.cueGapS); at[i] = Math.max(0, s / dur); end = s; }
    return at;
  }
  get mode() { return this.done ? 'done' : this.talk ? 'talk' : this.game ? this.game.kind : this.explore ? 'walk' : 'talk'; }
  get line() { return this.talk?.line || null; }
  get progress() { const n = this.scene.steps.length; if (this.done) return 1; const f = this.game ? this.game.progress : this.explore ? this.exploreFrac() : this.talk ? this.talk.seen / Math.max(1, this.talk.total) : 0; return clamp((this.si + clamp(f, 0, 1)) / n, 0, 1); }
  get goal() { const s = this.scene.steps[this.si]; return !s ? this.scene.title : s.k === 'explore' ? s.goal : s.k === 'game' ? s.title : this.scene.title; }
  clearInput() { this.buf = 0; this.dashBuf = 0; this.held = null; if (this.game) this.game.buf = 0; }

  // ---------------------------------------------------------------- actors
  spawn(id, model, at, pose, yaw) {
    let a = this.byId[id];
    if (!a) { a = { id, model, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, speed: 0, pose: 'idle', taken: 0, hidden: false, path: null, h: heightOf(model), r: LOOKS[model]?.thing === 'worm' || LOOKS[model]?.thing === 'car' ? 0.7 : 0.3 }; this.actors.push(a); this.byId[id] = a; }
    a.hidden = false; a.model = model;
    this.put(a, at, yaw);
    const m = this.L.marks[at] || {};
    a.pose = pose && pose !== 'idle' ? pose : m.pose || 'idle';
    return a;
  }
  put(a, at, yaw) {
    const m = this.L.marks[at] || this.L.beside(this.p, this.actors); if (!m) return;
    a.mark = m; a.at = at; a.path = null; a.vx = a.vz = a.speed = 0;
    a.x = m.x; a.z = m.z; a.y = m.y ?? this.L.ground(m.x, m.z); a.seat = m.seat;
    if (yaw !== undefined) a.yaw = yaw; else if (m.yaw !== undefined) a.yaw = m.yaw;
    a.fixed = m.seat !== undefined;
  }
  placeAt(a, x, z, yaw) { a.x = x; a.z = z; a.y = this.L.ground(x, z); if (yaw !== undefined) a.yaw = yaw; a.vx = a.vz = a.speed = 0; a.path = null; a.seat = undefined; a.fixed = false; }
  actor(w, l) { const a = (l?.as && this.byId[l.as]) || this.byId[bodyOf(w)]; return a && !a.hidden ? a : null; }
  stand(a) {
    if (a.pose === 'idle' || a.pose === 'float' || a.pose === 'sleep') return;
    if (a.mark?.out && STILL.has(a.pose)) { const [x, z] = a.mark.out; this.placeAt(a, x, z); }
    a.pose = 'idle'; a.fixed = false; a.seat = undefined;
    if (a.mark?.y === undefined || a === this.p) { this.L.confine(a, 0.25); a.y = this.L.ground(a.x, a.z); }
  }
  walkTo(a, to, run) {
    if (!a) return;
    this.stand(a);
    let x, z, yaw, mark = null;
    const other = this.L.marks[to] ? null : this.byId[to];
    if (other) { const d = dist2(a, other) || 1, gap = a.r + other.r + 0.35; x = other.x + (a.x - other.x) / d * gap; z = other.z + (a.z - other.z) / d * gap; yaw = Math.atan2(other.x - x, other.z - z); }
    else {
      mark = this.L.marks[to]; if (!mark) return; x = mark.x; z = mark.z; yaw = mark.yaw;
      const occ = this.actors.find(b => b !== a && !b.hidden && Math.hypot(b.x - x, b.z - z) < 0.5);
      if (occ) { const d = dist2(a, occ) || 1; x = occ.x + (a.x - occ.x) / d * 0.8; z = occ.z + (a.z - occ.z) / d * 0.8; }
    }
    a.path = this.L.route(a.x, a.z, x, z); a.goal = { x, z, yaw, mark, at: to }; a.pace = run ? T.npcRunMps : T.npcWalkMps * Math.max(1, this.L.speed);
    a.walkT = 0;
  }
  arrive(a) {
    const g = a.goal; a.path = null; a.goal = null; a.speed = 0;
    if (!g) return;
    if (g.yaw !== undefined) a.face = g.yaw;
    if (g.mark) { a.mark = g.mark; a.at = g.at; }
  }
  snapWalks() { for (const a of this.actors) if (a.path && a.goal) { a.x = a.goal.x; a.z = a.goal.z; a.y = this.L.ground(a.x, a.z); if (a.goal.yaw !== undefined) a.yaw = a.goal.yaw; this.arrive(a); a.face = undefined; } }
  stepActor(a, dt) {
    if (a.path) {
      a.walkT += dt;
      const w = a.path[0], dx = w.x - a.x, dz = w.z - a.z, d = Math.hypot(dx, dz);
      a.speed = damp(a.speed, a.pace, 6, dt);
      const s = Math.max(a.speed, 0.4) * dt;
      if (d > 0.01) a.yaw = turn(a.yaw, Math.atan2(dx, dz), 10, dt);
      if (d <= s || d < 0.05) { a.x = w.x; a.z = w.z; a.path.shift(); if (!a.path.length) this.arrive(a); }
      else { a.x += dx / d * s; a.z += dz / d * s; }
      a.y = damp(a.y, this.L.ground(a.x, a.z), 15, dt);
      if (a.path && a.walkT > 30) { const l = a.path[a.path.length - 1]; a.x = l.x; a.z = l.z; a.path = null; this.arrive(a); }
    } else {
      a.speed = damp(a.speed, 0, 12, dt); if (a.speed < 0.02) a.speed = 0;
      if (a.face !== undefined) { a.yaw = turn(a.yaw, a.face, 6, dt); if (Math.abs(wrap(a.face - a.yaw)) < 0.02) a.face = undefined; }
    }
  }

  // ---------------------------------------------------------------- steps
  nextStep() {
    this.talk = this.explore = this.game = this.near = null; this.phase = '';
    this.si++;
    const s = this.scene.steps[this.si];
    if (!s) { this.finish(); return; }
    this.emit('step', { k: s.k, i: this.si });
    if (s.k === 'talk') this.openTalk(s.body);
    else if (s.k === 'explore') {
      this.stand(this.p);
      this.explore = { def: s, spots: s.spots.map((sp, i) => ({ ...sp, i, done: false, t: 0 })), t: 0, slices: s.slices || 0, hazard: s.hazard };
      for (const sp of s.spots) { const to = this.L.roamTo?.[sp.at], a = this.byId[sp.at]; if (to && a) this.walkTo(a, sp.at); }
      if (s.chase) { this.explore.chase = { ...s.chase, i: 0, t: 0, jumped: false }; this.hop(); }
      this.idleT = 0; this.buf = 0;
      for (const b of s.barks) if (b.t) this.cueQ.push(b);
      this.emit('explore', { goal: s.goal });
    } else this.startGame(s);
  }

  // ---------------------------------------------------------------- bookmarks
  // Where the story stands, small enough to save: the step, the places visited in it, the line reached.
  get bookmark() {
    let spots = 0; if (this.explore) for (const s of this.explore.spots) if (s.done && s !== this.talk?.spot && !s.hop) spots |= 1 << s.i;
    const k = this.talk, line = k && !k.spot && k.stack.length === 1 ? k.stack[0].i - 1 : 0;
    return { step: this.si, spots, line: Math.max(0, line) };
  }
  // Play silently up to a bookmark. Call before the first step.
  resume({ step = 0, spots = 0, line = 0 }) {
    if (!step && !spots && (!line || this.game)) return false;
    step = Math.min(step, this.scene.steps.length - 1);
    const hush = () => { const k = this.talk; for (let n = 0; n < 50 && k && this.talk === k; n++) { if (this.talk.ask) this.choose(0); else this.skipTalk(); } };
    const go = sp => { const q = this.spotPos(sp); if (!q.id) this.placeAt(this.p, q.x, q.z); if (sp.slice !== undefined) this.st.slice = sp.slice; this.visit(sp); if (this.talk?.spot) hush(); };
    for (let n = 0; n < 200 && this.si < step && !this.done; n++) {
      if (this.talk) hush();
      else if (this.game) this.skipGame();
      else if (this.explore) { if (this.explore.ending) { this.cueQ = []; this.cue = null; this.nextStep(); continue; } const sp = this.target; if (!sp) break; go(sp); }
    }
    if (this.si === step) {
      if (this.explore) { for (const sp of this.explore.spots) if (spots & (1 << sp.i) && this.si === step && this.open(sp)) go(sp); }
      else if (this.talk && line > 0) {
        const f = this.talk.stack[0];
        for (let n = 0; n < 400 && this.talk && this.talk.stack[0] === f && f.i - 1 < line && !this.talk.ask; n++) { this.snapWalks(); this.run(); this.snapWalks(); }
      }
    }
    this.snapWalks();
    for (const a of this.actors) { if (a.face !== undefined) { a.yaw = a.face; a.face = undefined; } }
    // companions catch up
    for (const id of [...this.follow, ...(this.lead ? [this.lead.who] : [])]) {
      const a = this.byId[id]; if (!a || a.hidden || dist2(a, this.p) < 6) continue;
      const q = this.L.confine({ x: this.p.x + (a.x - this.p.x) / dist2(a, this.p) * 2, z: this.p.z + (a.z - this.p.z) / dist2(a, this.p) * 2 });
      this.placeAt(a, q.x, q.z, this.p.yaw);
    }
    this.resumed = true; this.events.length = 0;
    if (this.game) { this.game.end?.(); this.startGame(this.def); }
    else if (this.talk) { this.emit('talkStart'); if (this.talk.line) this.emit('line', { line: this.talk.line, who: this.actor(this.talk.line.w, this.talk.line) }); else if (this.talk.ask) this.emit('choice', { ask: this.talk.ask }); }
    else if (this.explore) { this.emit('talkEnd'); this.emit('explore', { goal: this.explore.def.goal }); }
    return true;
  }
  finish() {
    if (this.done) return;
    this.done = true; this.talk = this.explore = this.game = null; this.phase = '';
    this.add(T.scoreClear); this.emit('done');
  }

  // ---------------------------------------------------------------- dialogue
  openTalk(body, spot) {
    this.p.vx = this.p.vz = this.p.speed = 0; this.buf = 0;
    this.talk = { stack: [{ body, i: 0 }], line: null, ask: null, t: 0, wait: 0, hold: null, spot, seen: 0, total: body.filter(b => b.t).length, prev: null, id: ++this.lineN };
    this.emit('talkStart');
    if (!body.length) { this.closeTalk(); return; }
    this.run();
  }
  closeTalk() {
    const sp = this.talk?.spot; this.talk = null; this.emit('talkEnd');
    for (const a of this.actors) { a.face = undefined; if (!this.scene.steps[this.si + 1]?.body?.[0]?.opts && !this.scene.steps[this.si + 1]?.body?.[0]?.c) a.pointing = null; }
    if (sp) { this.afterSpot(); return; }
    this.nextStep();
  }
  // Execute commands until the next line, choice or pause.
  run(skipping = false) {
    const k = this.talk; if (!k) return;
    k.line = null; k.ask = null; k.hold = null; k.wait = 0;
    for (let guard = 0; guard < 500; guard++) {
      const f = k.stack[k.stack.length - 1];
      if (!f) { this.closeTalk(); return; }
      if (f.i >= f.body.length) { k.stack.pop(); continue; }
      const b = f.body[f.i++];
      if (b.opts) { k.ask = b; k.t = 0; if (skipping) this.snapWalks(); this.emit('choice', { ask: b }); return; }
      if (b.t) {
        if (skipping) { k.seen++; this.heard.push(b); continue; }
        k.line = b; k.t = 0; k.dur = this.lineTime(b); k.seen++; k.n = ++this.lineN;
        const who = this.actor(b.w, b);
        if (who && who !== k.speaker) { k.prev = k.speaker; k.speaker = who; }
        this.heard.push(b); this.faceUp(who);
        this.emit('line', { line: b, who });
        return;
      }
      const pause = this.command(b.c, b.a, skipping);
      if (pause && !skipping) { if (typeof pause === 'number') k.wait = pause; else { k.hold = pause; k.wait = T.waitMaxS; } this.emit('hush'); return; }
    }
    this.closeTalk();
  }
  // Standing characters turn toward whoever is speaking.
  faceUp(who) {
    if (!who) return;
    const k = this.talk, near = this.actors.filter(a => !a.hidden && a !== who && dist2(a, who) < 9);
    const free = a => !a.path && !a.fixed && a.pose === 'idle' && !a.pointing;
    for (const a of near) if (free(a)) a.face = Math.atan2(who.x - a.x, who.z - a.z);
    if (free(who)) {
      const to = k.prev && !k.prev.hidden && near.includes(k.prev) ? k.prev : who !== this.p && near.includes(this.p) ? this.p : near.sort((a, b) => dist2(a, who) - dist2(b, who))[0];
      if (to) who.face = Math.atan2(to.x - who.x, to.z - who.z);
    }
  }
  listener() { const k = this.talk; if (!k?.speaker) return null; if (k.prev && !k.prev.hidden && k.prev !== k.speaker) return k.prev; if (k.speaker !== this.p) return this.p; return this.actors.filter(a => a !== this.p && !a.hidden).sort((a, b) => dist2(a, this.p) - dist2(b, this.p))[0] || null; }
  advance() { const k = this.talk; if (k?.line) this.run(); }
  choose(i) { const k = this.talk; if (!k?.ask || !k.ask.opts[i]) return; k.stack.push({ body: k.ask.opts[i].body, i: 0 }); this.emit('chose', { i }); this.run(); }
  skipTalk() { if (!this.talk || this.talk.ask) return; this.snapWalks(); this.emit('skipped'); this.run(true); this.snapWalks(); }

  command(c, a, skip) {
    const A = this.byId[a[0]], st = this.st, ev = (type, o) => { if (!skip) this.emit(type, o); };
    switch (c) {
      case 'go': this.walkTo(A, a[1], a[2] === 'run'); if (skip) this.snapWalks(); return A?.path ? () => !A.path : 0;
      case 'move': this.walkTo(A, a[1], a[2] === 'run'); if (skip) this.snapWalks(); return 0;
      case 'show': { const x = this.spawn(a[0], a[1], a[2]); x.yaw = Math.atan2(this.p.x - x.x, this.p.z - x.z); ev('show', { a: x }); return 0.5; }
      case 'hide': if (A) { A.hidden = true; A.path = null; ev('hide', { a: A }); } return 0.4;
      case 'pose':
        if (!A) return 0;
        if (a[1] === 'idle') this.stand(A); else { A.pose = a[1]; A.face = undefined; }
        return 0;
      case 'wait': return +a[0] || 1;
      case 'sfx': ev('sfx', { n: a[0] }); return 0;
      case 'music': st.music = a[0]; this.emit('music', { n: a[0] }); return 0;
      case 'fx': return this.effect(a, skip, ev);
    }
    return 0;
  }
  tag(t, on) { this.st.tags[t] = on; this.L.toggle(t, on); this.emit('tag', { t, on }); }
  effect([n, x, y], skip, ev) {
    const st = this.st, A = this.byId[x], B = this.byId[y];
    st.fx[n] = true;
    switch (n) {
      case 'point': if (A && B) { A.pointing = B; A.face = Math.atan2(B.x - A.x, B.z - A.z); } ev('fx', { n, a: A }); return 0.3;
      case 'mirror': for (const a of this.actors) a.pointing = null; this.p.yaw = Math.atan2(-this.p.x, -this.p.z) || 0; ev('fx', { n }); return 1.4;
      case 'awaken': ev('fx', { n }); return 1.6;
      case 'remember': ev('fx', { n }); return 1.4;
      case 'lotus': if (this.byId.ino) this.byId.ino.pose = 'offer'; ev('fx', { n }); return 1.2;
      default: ev('fx', { n }); return 0.4;
    }
  }
  stepTalk(dt) {
    const k = this.talk; k.t += dt;
    if (k.line) { if (this.auto && FEEL.autoAdvance && k.t > k.dur + T.lineGapS) this.advance(); return; }
    if (k.ask) return;
    k.wait -= dt;
    if (k.wait <= 0 || (k.hold && k.hold())) { if (k.hold) this.snapWalks(); this.run(); }
  }

  // ---------------------------------------------------------------- exploration
  spotPos(sp) { if (sp.hop) return sp.pos; const a = this.L.marks[sp.at] && !this.L.roamTo?.[sp.at] ? null : this.byId[sp.at]; if (a) return a; const m = this.L.marks[sp.at] || this.L.spare(sp); return (sp.pos ||= { x: m.x, z: m.z, y: this.L.ground(m.x, m.z) }); }
  open(sp) {
    if (sp.done || !this.explore) return false;
    const all = this.explore.spots;
    if (sp.kind === 'go') return all.find(s => s.kind === 'go' && !s.done) === sp;
    if (sp.kind === 'then') return all.every(s => s.done || s === sp || s.kind === 'see' || (s.kind === 'then' && s.i > sp.i));
    return true;
  }
  get spots() { return this.explore ? this.explore.spots.filter(s => this.open(s)) : []; }
  get target() { let b = null, bd = 1e9; for (const s of this.spots) { if (s.kind === 'see') continue; const d = dist2(this.spotPos(s), this.p); if (d < bd) { bd = d; b = s; } } return b; }
  exploreFrac() { if (this.explore.chase) return this.explore.chase.i / this.explore.chase.n; const req = this.explore.spots.filter(s => s.kind !== 'see'); return req.filter(s => s.done).length / Math.max(1, req.length); }
  visit(sp) {
    if (!sp || !this.open(sp) || this.talk) return;
    if (sp.hop) { this.caught(sp); return; }
    if (sp.slice !== undefined && sp.slice !== this.st.slice) { this.emit('deny'); this.emit('nudge', { sp, slice: true }); return; }
    sp.done = true; this.st.rush = 0; this.strikes = []; this.dash = 0; this.near = null; this.idleT = 0;
    if (sp.kind === 'see') { this.stats.secrets++; this.add(T.scoreSecret, 'Discovered'); } else { this.stats.spots++; this.add(T.scoreSpot); }
    const q = this.spotPos(sp); if (dist2(q, this.p) > 0.3) this.p.face = Math.atan2(q.x - this.p.x, q.z - this.p.z);
    this.emit('visited', { sp, x: q.x, y: q.y, z: q.z });
    this.cueQ = []; if (this.cue) { this.cue = null; this.emit('cue', { line: null }); }
    if (sp.body.some(b => b.t) && (this.follow.size || this.lead)) this.gather({ x: q.x, z: q.z }, true);
    this.openTalk(sp.body, sp);
  }
  // On arriving somewhere the conversation cuts in with everyone gathered at the mark.
  gather(m, stay) {
    const L = this.L, p = this.p, yaw = stay ? Math.atan2(m.x - p.x, m.z - p.z) : m.yaw ?? p.yaw;
    const free = (x, z, r, who) => { const q = L.confine({ x, z }, Math.min(r, 0.5)); return Math.hypot(q.x - x, q.z - z) < 0.05 && !this.actors.some(o => o !== who && !o.hidden && Math.hypot(o.x - x, o.z - z) < o.r + r + 0.2); };
    const others = [...new Set([...(this.lead ? [this.lead.who] : []), ...this.follow])].map(id => this.byId[id]).filter(a => a && !a.hidden && !a.fixed && dist2(a, m) < 40);
    for (const a of others) { a.hidden = true; a.chasing = false; }
    if (stay) p.yaw = yaw; else if (free(m.x, m.z, 0.28, p)) this.placeAt(p, m.x, m.z, yaw);
    p.face = undefined;
    const lead = this.lead && this.byId[this.lead.who];
    let i = 0;
    for (const a of others) {
      const own = a === lead && this.lead.path.map(k => L.marks[k]).find(k => k && k !== m && dist2(k, m) < 7);
      if (own) { this.placeAt(a, own.x, own.z, own.yaw ?? yaw); a.face = undefined; a.hidden = false; continue; }
      const ahead = a === lead, gap = 1.3 + a.r;
      const offs = ahead ? [0.5, -0.5, 1, -1, 1.6, -1.6] : [1.5, -1.5, 2.2, -2.2, 1.0, -1.0, 2.8];
      const side = i++ % 2 ? -1 : 1;
      let done = false;
      for (const k of [1, 1.4, 0.8]) { for (const o of offs) {
        const an = yaw + o * side, x = p.x + Math.sin(an) * gap * k, z = p.z + Math.cos(an) * gap * k;
        if (free(x, z, a.r, a)) { this.placeAt(a, x, z, Math.atan2(p.x - x, p.z - z) + (ahead ? 0 : side * 0.6)); a.face = undefined; done = true; break; }
      } if (done) break; }
      a.hidden = false;
    }
    this.emit('cut');
  }
  // Blanca's game of tag: a mark shows where the next jump will land.
  hop() {
    const c = this.explore.chase, a = this.byId[c.who], list = this.L.hops;
    const [x, z] = list[c.i % list.length];
    c.t = 0; c.jumped = false; c.from = { x: a.x, z: a.z };
    c.lead = Math.max(T.chaseLeadS * 0.6, dist2({ x, z }, this.p) / T.runMps * (c.i < 2 ? 0.5 : 1.25)) * this.diff.window;
    this.explore.spots = [{ kind: 'go', at: 'hop', label: 'Where the tag points', body: [], i: c.i, hop: true, done: false, pos: { x, z, y: this.L.ground(x, z) } }];
    this.emit('tagshow', { x, z });
  }
  caught(sp) {
    const c = this.explore.chase, a = this.byId[c.who], first = !c.jumped;
    sp.done = true; c.i++; this.stats.spots++;
    if (!c.jumped) { this.placeAt(a, sp.pos.x + 1.2, sp.pos.z, Math.atan2(-1, 0)); this.emit('show', { a }); }
    if (first) this.stats.perfect++;
    this.add(T.scoreSpot + (first ? T.scorePerfect * 2 : 0), first ? 'There first' : '');
    this.emit('visited', { sp, x: sp.pos.x, y: sp.pos.y, z: sp.pos.z });
    for (const l of c.at) if (l.at === c.i) this.cueQ.push(l);
    if (c.i >= c.n) { this.p.vx = this.p.vz = this.p.speed = 0; this.explore.ending = true; return; }
    this.hop();
  }
  stepChase(dt) {
    const c = this.explore.chase, a = this.byId[c.who], sp = this.explore.spots[0];
    if (this.explore.ending) { if ((!this.cue && !this.cueQ.length) || this.quick > 1) { this.cueQ = []; if (this.cue) { this.cue = null; this.emit('cue', { line: null }); } this.nextStep(); } return true; }
    c.t += dt;
    if (!c.jumped && c.t > c.lead) { c.jumped = true; this.emit('hide', { a: { ...a } }); this.placeAt(a, sp.pos.x, sp.pos.z, Math.atan2(this.p.x - sp.pos.x, this.p.z - sp.pos.z)); this.emit('show', { a }); }
    if (dist2(sp.pos, this.p) < T.chaseReachM) this.caught(sp);
    return false;
  }
  stepStorm(dt) {
    const p = this.p;
    this.strikeT -= dt * this.diff.pace;
    if (this.strikeT <= 0) {
      this.strikeT = T.stormEveryS * (0.7 + Math.random() * 0.6);
      const n = this.nid, ahead = n % 2 ? 0.9 : 0.2, j = n % 2 ? 2.5 : 0.6;
      this.strikes.push({ id: ++this.nid, x: p.x + p.vx * ahead + (Math.random() - 0.5) * j * 2, z: p.z + p.vz * ahead + (Math.random() - 0.5) * j * 2, r: T.stormRadiusM, t: 0, warn: T.stormWarnS * Math.sqrt(this.diff.window) });
      this.emit('warn');
    }
    for (const s of this.strikes) {
      s.t += dt; if (s.t < s.warn) continue;
      s.hit = true; this.emit('strike', { s });
      const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz);
      if (d < s.r * T.hurtK + 0.2 && this.mercy <= 0 && this.dash <= 0) {
        this.mercy = T.mercyS; this.kx = dx / (d || 1) * T.knockMps; this.kz = dz / (d || 1) * T.knockMps;
        if (FEEL.hitStop) this.stopT = T.hitStopMs / 1000;
        this.emit('hurt', { why: 'Lightning' });
      }
    }
    this.strikes = this.strikes.filter(s => !s.hit);
  }
  get verbs() {
    if (this.game) return this.game.verbs();
    const x = this.explore; if (!x) return ['', '', ''];
    return ['', x.slices ? 'Shift' : 'Dash', x.spots.some(s => s.rush && !s.done) ? 'Rush' : ''];
  }
  afterSpot() { if (this.explore && this.explore.spots.every(s => s.done || s.kind === 'see')) this.nextStep(); else { this.stand(this.p); this.emit('explore', { goal: this.explore.def.goal, again: true }); } }

  dirOf(inp) {
    let mx = inp.mx || 0, mz = inp.mz || 0; const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m; }
    const y = inp.yaw || 0, s = Math.sin(y), c = Math.cos(y);
    return [s * mz - c * mx, c * mz + s * mx];
  }
  drive(p, tx, tz, dt) {
    const sp = Math.hypot(p.vx, p.vz), ts = Math.hypot(tx, tz), top = T.runMps;
    let rate = top / (ts > sp ? T.accelS : T.stopS);
    if (ts > 0.1 && sp > 0.1 && (tx * p.vx + tz * p.vz) / (ts * sp) < 0.5) rate *= T.turnBoost;
    const dx = tx - p.vx, dz = tz - p.vz, d = Math.hypot(dx, dz), s = rate * dt;
    if (d <= s) { p.vx = tx; p.vz = tz; } else { p.vx += dx / d * s; p.vz += dz / d * s; }
  }
  settle(p, dt) {
    const x0 = p.x - p.vx * dt, z0 = p.z - p.vz * dt;
    this.L.confine(p, T.bodyRadiusM);
    p.speed = dt > 0 ? Math.min(Math.hypot(p.vx, p.vz), Math.hypot(p.x - x0, p.z - z0) / dt + 0.5) : 0;
    if (Math.hypot(p.vx, p.vz) > 0.3) p.yaw = turn(p.yaw, Math.atan2(p.vx, p.vz), T.turnPerS, dt);
    p.y = damp(p.y, this.L.ground(p.x, p.z), 14, dt);
  }
  stepWalk(dt, inp) {
    const p = this.p, L = this.L; this.explore.t += dt;
    const X = this.explore;
    if (X.ending) { this.stepChase(dt); return; }
    const [mx, mz] = this.dirOf(inp), m = Math.hypot(mx, mz);
    const top = (inp.sprint ? T.sprintMps : m < 0.6 ? T.walkMps / 0.6 : T.runMps) * L.speed;
    this.dashCd -= dt; this.dashBuf -= dt; this.mercy -= dt;
    if (inp.altP) {
      if (X.slices) { this.st.slice = (this.st.slice + 1) % X.slices; this.idleT = 0; this.emit('shift', { slice: this.st.slice }); }
      else { this.dashBuf = FEEL.buffer ? T.bufferMs / 1000 : 1e-6; if (this.dashCd > T.bufferMs / 1000) this.emit('deny'); }
    }
    if (this.dashBuf > 0 && this.dashCd <= 0) {
      this.dashBuf = 0; this.dash = T.dashS; this.dashCd = T.dashCooldownS; this.mercy = Math.max(this.mercy, T.dashIFramesS);
      this.dx = m > 0.1 ? mx / m : Math.sin(p.yaw); this.dz = m > 0.1 ? mz / m : Math.cos(p.yaw); this.emit('dash');
    }
    if (this.dash > 0) { this.dash -= dt; p.vx = this.dx * T.dashMps; p.vz = this.dz * T.dashMps; if (this.dash <= 0 && !FEEL.carry) { p.vx = this.dx * top; p.vz = this.dz * top; } }
    else if (FEEL.carry && Math.hypot(p.vx, p.vz) > top * 1.05 && m > 0.1) { p.vx = damp(p.vx, mx * top, T.carryDecayPerS * 2, dt); p.vz = damp(p.vz, mz * top, T.carryDecayPerS * 2, dt); }
    else this.drive(p, mx * top, mz * top, dt);
    p.x += (p.vx + this.kx) * dt; p.z += (p.vz + this.kz) * dt; p.face = undefined;
    this.kx = damp(this.kx, 0, 8, dt); this.kz = damp(this.kz, 0, 8, dt);
    for (const a of this.actors) { // brush past, never through
      if (a === p || a.hidden || a.r < 0.3 || this.follow.has(a.id) || a.fixed) continue;
      const dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz), min = a.r + 0.25;
      if (d < min && d > 1e-3) { p.x = a.x + dx / d * min; p.z = a.z + dz / d * min; }
    }
    this.settle(p, dt);
    this.idleT += dt;
    if (this.idleT > T.hintAfterS) { this.idleT = 0; this.emit('nudge', { sp: this.target }); }
    this.company(dt);
    if (X.chase) { this.stepChase(dt); return; }
    if (X.hazard) this.stepStorm(dt);
    let near = null, nd = 1e9;
    for (const s of this.spots) {
      const q = this.spotPos(s), d = dist2(q, p), reach = L.reach + (q.r || 0) * (q.r > 0.5 ? 1 : 0.3) + (L.marks[s.at]?.reach || 0);
      if (s.kind === 'go') { if (d < reach + T.goPadM && this.explore.t > 0.3) { this.visit(s); return; } continue; }
      if (d < reach && d < nd) { nd = d; near = s; }
    }
    if (near !== this.near) { this.near = near; this.emit('near', { sp: near }); }
    // rushing: hold to hurry time along
    let rushing = false;
    for (const s of X.spots) if (s.rush && !s.done) {
      if (s === near && (inp.sprint || inp.act)) { rushing = true; s.t += dt * (this.quick > 1 ? 4 : 1); this.idleT = 0; if (s.t >= s.rush) { this.visit(s); return; } }
      else s.t = Math.max(0, s.t - dt * T.rushDecayPerS * s.rush * 0.2);
      s.frac = s.t / s.rush;
    }
    if (rushing !== !!this.st.rush) this.emit('rush', { on: rushing });
    this.st.rush = rushing ? 1 : 0;
    if (near?.rush) { this.buf = 0; return; }
    if (inp.actP) this.buf = FEEL.buffer ? T.bufferMs / 1000 : 1e-6;
    if (this.buf > 0) {
      if (near) { this.buf = 0; this.visit(near); return; }
      this.buf -= dt; if (this.buf <= 0) this.emit('deny');
    }
  }
  // Followers keep up; a guide waits ahead.
  company(dt) {
    const p = this.p, L = this.L; let i = 0;
    for (const id of this.follow) {
      const a = this.byId[id]; i++;
      if (!a || a.hidden || (this.lead && this.lead.who === id)) continue;
      const d = dist2(a, p), gap = T.followGapM + a.r + (i - 1) * 0.7;
      if (d > 25) { const q = L.confine({ x: p.x - Math.sin(p.yaw) * 2, z: p.z - Math.cos(p.yaw) * 2 }); this.placeAt(a, q.x, q.z, p.yaw); continue; }
      if (d > gap + 0.6 || (a.chasing && d > gap)) {
        a.chasing = true; this.stand(a);
        const side = i % 2 ? 1 : -1, ang = Math.atan2(a.x - p.x, a.z - p.z) + side * 0.35;
        const tx = p.x + Math.sin(ang) * gap * 0.8, tz = p.z + Math.cos(ang) * gap * 0.8;
        a.re = (a.re || 0) - dt;
        if (!a.path || a.re <= 0) { a.re = 0.4; a.path = L.route(a.x, a.z, tx, tz); a.goal = null; a.walkT = 0; }
        a.pace = clamp(p.speed + (d - gap) * 1.2, 1.4, T.sprintMps * Math.max(1, L.speed) * 1.2);
      } else if (a.chasing) { a.chasing = false; a.path = null; a.face = Math.atan2(p.x - a.x, p.z - a.z); }
    }
    const ld = this.lead, g = ld && this.byId[ld.who];
    if (g && !g.hidden) {
      const tgt = this.target; if (!tgt) return;
      const q = this.spotPos(tgt);
      // the guide heads for the next point on its path that lies toward the goal
      let dest = q;
      while (ld.i < ld.path.length) {
        const m = L.marks[ld.path[ld.i]];
        if (dist2(m, g) < 1.5 || dist2(m, p) < 2.5 || dist2(m, q) > dist2(p, q) + 1) { ld.i++; continue; }
        dest = m; break;
      }
      const ahead = dist2(g, q) < dist2(p, q), d = dist2(g, p);
      if (ahead && d > T.leadWaitM) { g.path = null; g.goal = null; g.face = Math.atan2(p.x - g.x, p.z - g.z); return; }
      if (dist2(g, q) < 1.6) { g.path = null; g.goal = null; g.face = Math.atan2(p.x - g.x, p.z - g.z); return; }
      if (!g.path || g.dest !== dest) {
        this.stand(g); g.dest = dest; g.walkT = 0; g.goal = null;
        const dd = dist2(g, dest) || 1, stop = dest === q ? 1.2 : 0;
        g.path = L.route(g.x, g.z, dest.x + (g.x - dest.x) / dd * stop, dest.z + (g.z - dest.z) / dd * stop);
      }
      g.pace = clamp((ahead ? 3.2 - (d - T.leadAheadM) * 0.4 : 5) * Math.max(0.8, L.speed), 1.5, 8);
    }
  }

  // ---------------------------------------------------------------- games
  startGame(def) {
    this.def = def; this.cueI = 0; this.cueQ = []; this.cue = null;
    for (const a of this.actors) { a.path = null; a.goal = null; a.chasing = false; }
    this.game = makeEngine(this, def);
    this.st.rush = 0; this.dash = 0;
    this.phase = 'intro'; this.phaseT = this.quick > 1 ? 0.1 : this.fails ? T.retryS * 0.6 : def.engine === 'pursuit' ? 0.6 : T.introS;
    this.emit('gameStart', { def, retry: this.fails > 0 });
  }
  stepGame(dt, inp) {
    const G = this.game;
    if (this.phase === 'intro') {
      this.phaseT -= dt;
      if (inp.actP && this.phaseT < T.introS - 0.4) this.phaseT = 0;
      if (this.phaseT <= 0) { this.phase = 'play'; this.emit('go'); }
      return;
    }
    if (this.phase === 'play') {
      G.step(dt, inp);
      const cues = this.def.cues;
      const lead = G.plan && G.kind === 'fly' || G.grip !== undefined ? 0.02 : 0.6 / (G.rounds || 3);
      while (this.cueI < cues.length && (G.plan ? G.plan[this.cueI] : cues[this.cueI].at) <= G.progress + lead) this.cueQ.push(cues[this.cueI++]);
      if (G.over === 'won') {
        while (this.cueI < cues.length) this.cueQ.push(cues[this.cueI++]);
        this.phase = 'outro'; this.phaseT = this.quick > 1 ? 0.1 : T.outroS;
        this.stats.games++; this.add(T.scoreClear); if (!G.misses && !this.fails) this.add(T.scoreFlawless, 'Flawless');
        this.emit('won', { def: this.def });
      } else if (G.over === 'lost') { this.phase = 'lost'; this.phaseT = 0; this.cueQ = []; this.cue = null; this.emit('cue', { line: null }); this.emit('lost', { why: G.why }); }
      return;
    }
    if (this.phase === 'lost') { this.phaseT += dt; return; }
    if (this.phase === 'outro') {
      this.phaseT -= dt;
      G.drift?.(dt);
      // let the last spoken lines finish
      if (this.phaseT <= 0 && ((!this.cue && !this.cueQ.length) || this.quick > 1)) this.endGame();
    }
  }
  endGame() {
    const G = this.game; if (!G) return;
    if (this.L.tags?.sculpture !== undefined && G.kind === 'tune') this.tag('sculpture', true);
    G.end?.(); this.fails = 0; this.cueQ = []; if (this.cue) { this.cue = null; this.emit('cue', { line: null }); }
    this.emit('gameEnd', { def: this.def });
    this.nextStep();
  }
  retry() { if (this.phase !== 'lost') return; this.fails++; this.game.end?.(); this.startGame(this.def); }
  skipGame() { if (!this.game) return; for (const c of this.def.cues.slice(this.cueI)) this.heard.push(c); this.endGame(); }
  skipCue() { if (this.phase === 'outro') { this.heard.push(...this.cueQ); this.cue = null; this.cueQ = []; this.phaseT = 0; this.emit('cue', { line: null }); } }

  stepCues(dt) {
    if (this.cue) { this.cue.t += dt; if (this.cue.t > this.cue.dur + T.cueGapS) { this.cue = null; if (!this.cueQ.length) this.emit('cue', { line: null }); } }
    if (!this.cue && this.cueQ.length) {
      const line = this.cueQ.shift(); this.heard.push(line);
      this.cue = { line, t: 0, dur: this.quick > 1 ? 0.2 : this.lineTime(line) };
      this.emit('cue', { line });
    }
  }

  // ---------------------------------------------------------------- help from other travellers
  encourage(k = 1) { this.courage = Math.max(this.courage, T.courageS * k); this.game?.aid(0.25 * k); this.game?.gifted?.(); this.emit('courage', { k }); }
  aid() { if (this.game && this.phase === 'play') { this.game.aid(T.aidBoost); this.emit('aid'); } }

  step(dt, inp = NO_INPUT) {
    if (this.stopT > 0) { this.stopT -= dt; if (inp.actP || inp.altP) this.held = { actP: inp.actP || this.held?.actP, altP: inp.altP || this.held?.altP }; return; }
    if (this.held) { inp = { ...inp, actP: inp.actP || !!this.held.actP, altP: inp.altP || !!this.held.altP }; this.held = null; }
    this.t += dt; this.courage = Math.max(0, this.courage - dt);
    if (this.done) { this.endT += dt; for (const a of this.actors) if (a.path || a.face !== undefined) this.stepActor(a, dt); return; }
    for (const a of this.actors) if (!a.hidden && (a !== this.p || this.talk)) this.stepActor(a, dt);
    if (this.talk) this.stepTalk(dt);
    else if (this.explore) this.stepWalk(dt, inp);
    else if (this.game) this.stepGame(dt, inp);
    if (!this.talk) this.stepCues(dt);
  }
}
