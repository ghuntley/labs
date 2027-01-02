// One scene of the story: dialogue, staging, exploration and the games between.
import { T, FEEL, DIFFICULTY } from './tuning.js';
import { buildLayout } from './places.js';
import { makeEngine } from './engines.js';
import { bodyOf, heightOf, RADIUS, modelFor, CREATURE } from './cast.js';
import { clamp, damp, turn, wrap, dist2 } from './util.js';

export const NO_INPUT = Object.freeze({ mx: 0, mz: 0, yaw: 0, act: false, actP: false, altP: false, sprint: false, pick: -1, aim: null });
const STILL = new Set(['sit', 'lie', 'kneel', 'crouch']);
// Where the eye turns for an effect.
const GAZE = { dome: 'stars', firefall: 'sky', kiss: 'kiss', laser: 'septum', vent: 'wound' };
// How long each effect holds the story.
export const FX = { jolt: 0.5, dark: 0.5, dome: 2.5, firefall: 1.5, flash: 0.6, skimmer: 1.5, ghost: 0.8, reveal: 2.2, laser: 1.0, zap: 0.5, swarm: 1.2, vent: 1.2, hurt: 0.6, meat: 1.5, grab: 0.8, kiss: 1.6 };
// Effects that leave the scene changed.
const LASTS = new Set(['dome', 'firefall', 'skimmer', 'reveal', 'swarm', 'vent', 'meat', 'kiss']);
const remoteLayouts = {};

// Every model a scene can show.
export function modelsIn(scene) {
  const out = new Set(scene.cast.map(c => modelFor(scene, c.model)));
  const walk = b => { for (const x of b) { if (x.opts) x.opts.forEach(o => walk(o.body)); else if (x.c === 'show') out.add(modelFor(scene, x.a[1])); else if (x.c === 'fx' && (x.a[0] === 'ghost' || x.a[0] === 'swarm')) out.add('scrambler'); else if (x.c === 'holo') for (const m of HOLO_CAST[x.a[0]]?.(scene) || []) out.add(m); } };
  for (const m of HOLO_CAST[scene.opt?.holo]?.(scene) || []) out.add(m);
  for (const s of scene.steps) {
    if (s.body) walk(s.body); for (const sp of s.spots || []) walk(sp.body);
    if (s.k === 'game') {
      if ((s.engine === 'guard' && s.cfg.mode !== 'calibrate') || s.cfg.foes || s.cfg.fx?.includes('ghost') || s.cfg.mode === 'saccade') out.add('scrambler');
      if (s.engine === 'fly' && s.cfg.course === 'thorns') { out.add('grunt'); out.add('batesS'); }
    }
  }
  return [...out];
}
// Bodies that appear only as projections.
export const HOLO_CAST = { call: s => [s.id === 'golem' ? 'chelsea' : 'jim'], scrambler: () => ['scrambler'], pens: () => ['scrambler'] };

export class Game {
  // o: { layout, difficulty, voiceLen(line) -> seconds, auto, quick, crew }
  constructor(scene, o = {}) {
    this.scene = scene; this.o = scene.opt || {};
    this.L = this.homeL = o.layout || buildLayout(scene.set, scene.look);
    this.diff = DIFFICULTY[o.difficulty] || DIFFICULTY.normal;
    this.voiceLen = o.voiceLen || (() => 0); this.auto = o.auto ?? true; this.quick = o.quick || 1;
    this.t = 0; this.events = []; this.score = 0; this.stats = { spots: 0, secrets: 0, perfect: 0, gates: 0, quiz: 0, games: 0 };
    this.fails = 0; this.courage = 0; this.stopT = 0; this.done = false; this.endT = 0; this.heard = [];
    const c = o.crew || {}; this.crew = { bio: c.bio ?? T.crewStart, gang: c.gang ?? T.crewStart, bates: c.bates ?? T.crewStart, gear: c.gear || 0 };
    this.st = { look: scene.look, music: scene.music, view: null, dark: 0, holo: this.o.holo || null, tags: { ...(this.L.tags || {}) }, on: {} };
    if (this.o.dome) this.st.on.dome = true;
    if (this.o.bell) this.st.tags.bell = true;
    if (scene.id === 'street') this.st.on.firefall = false;
    for (const [k, v] of Object.entries(this.st.tags)) this.L.toggle(k, v);
    this.actors = []; this.byId = {};
    this.p = this.spawn('siri', null, scene.play, 'idle');
    for (const c of scene.cast) this.spawn(c.who, c.model, c.at, c.pose, c.yaw);
    this.follow = new Set(scene.follow || []);
    this.si = -1; this.talk = null; this.explore = null; this.game = null; this.phase = ''; this.phaseT = 0;
    this.cue = null; this.cueQ = []; this.near = null; this.buf = 0; this.idleT = 0; this.lineN = 0;
    this.nextStep();
  }

  emit(type, o = {}) { this.events.push({ type, ...o }); }
  add(n, why) { n = Math.round(n); if (n <= 0) return; this.score = Math.min(T.maxScore, this.score + n); if (why) this.emit('score', { n, why }); }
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
  // How the player handles the moment.
  get ctl() { return this.game && !this.talk && !this.done ? this.game.ctl : this.mode; }
  get eye() { if (this.L.space) return 1.5; return this.p.mark?.eye && this.p.mark === this.L.marks[this.p.at] && dist2(this.p, this.p.mark) < 0.5 ? this.p.mark.eye : this.p.seat !== undefined ? this.p.seat + 0.75 : this.o.eye || (this.L.float ? 1.5 : T.eyeM); }
  sway(k, d) { if (!(k in this.crew) || !d) return; const was = this.crew[k]; this.crew[k] = clamp(was + d, T.crewMin, 100); if (this.crew[k] !== was) this.emit('crew', { k, d: this.crew[k] - was }); }
  // Step out into another place for a while, as when flying a drone.
  remote(set, look) {
    if (set) {
      if (this.L !== this.homeL) return;
      this.away = { x: this.p.x, y: this.p.y, z: this.p.z, yaw: this.p.yaw, at: this.p.at, mark: this.p.mark, seat: this.p.seat, fixed: this.p.fixed, hidden: this.actors.map(a => a.hidden) };
      this.L = remoteLayouts[set + look] ||= buildLayout(set, look);
      for (const a of this.actors) if (a !== this.p) a.hidden = true;
      this.put(this.p, 'entry');
    } else if (this.away) {
      const { hidden, ...at } = this.away; this.L = this.homeL; this.away = null;
      this.actors.forEach((a, i) => { a.hidden = hidden[i]; }); Object.assign(this.p, at, { vx: 0, vz: 0, speed: 0 });
    }
    this.emit('remote');
  }
  get line() { return this.talk?.line || null; }
  get progress() { const n = this.scene.steps.length; if (this.done) return 1; const f = this.game ? this.game.progress : this.explore ? this.exploreFrac() : this.talk ? this.talk.seen / Math.max(1, this.talk.total) : 0; return clamp((this.si + clamp(f, 0, 1)) / n, 0, 1); }
  get goal() { const s = this.scene.steps[this.si]; return !s ? this.scene.title : s.k === 'explore' ? s.goal : s.k === 'game' ? s.title : this.scene.title; }
  clearInput() { this.buf = 0; if (this.game) this.game.buf = 0; }

  // ---------------------------------------------------------------- actors
  spawn(id, model, at, pose, yaw) {
    let a = this.byId[id]; if (model) model = modelFor(this.scene, model);
    if (!a) { a = { id, model, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, speed: 0, pose: 'idle', hidden: false, path: null, h: heightOf(id, model), r: RADIUS[model] || 0.3 }; this.actors.push(a); this.byId[id] = a; }
    a.hidden = false; a.model = model;
    this.put(a, at, yaw);
    const m = this.L.marks[at] || {};
    a.pose = pose && pose !== 'idle' ? pose : m.pose || 'idle';
    if (model && a.pose === 'idle' && m.seat !== undefined) a.pose = 'sit';
    return a;
  }
  put(a, at, yaw) {
    const m = this.L.marks[at]; if (!m) return;
    a.mark = m; a.at = at; a.path = null; a.vx = a.vz = a.speed = 0;
    a.x = m.x; a.z = m.z; a.y = m.y ?? this.L.ground(m.x, m.z); a.seat = m.seat;
    if (yaw !== undefined) a.yaw = yaw; else if (m.yaw !== undefined) a.yaw = m.yaw;
    a.fixed = m.seat !== undefined || (m.y !== undefined && !!a.model);
  }
  placeAt(a, x, z, yaw) { a.x = x; a.z = z; a.y = this.L.ground(x, z); if (yaw !== undefined) a.yaw = yaw; a.vx = a.vz = a.speed = 0; a.path = null; a.seat = undefined; a.fixed = false; }
  actor(w) { const a = this.byId[bodyOf(w)]; return a && !a.hidden ? a : null; }
  stand(a) {
    if (a === this.p) { if (a.mark?.out) { const [x, z] = a.mark.out; this.placeAt(a, x, z); } a.seat = undefined; a.fixed = false; return; }
    if (a.pose === 'idle' || a.pose === 'float') return;
    if (a.pose === 'dead' && a.mark?.y !== undefined && a.carried) return;
    if (a.mark?.out && STILL.has(a.pose)) { const [x, z] = a.mark.out; this.placeAt(a, x, z); }
    a.pose = 'idle'; a.fixed = false; a.seat = undefined;
    if (a.mark?.y === undefined) { this.L.confine(a, 0.25); a.y = this.L.ground(a.x, a.z); }
  }
  walkTo(a, to, run) {
    if (!a) return;
    a.carried = a.pose === 'dead'; this.stand(a);
    let x, z, yaw, mark = null;
    const other = this.L.marks[to] ? null : this.byId[to];
    if (other) { const d = dist2(a, other) || 1, gap = a.r + other.r + 0.35; x = other.x + (a.x - other.x) / d * gap; z = other.z + (a.z - other.z) / d * gap; yaw = Math.atan2(other.x - x, other.z - z); }
    else {
      mark = this.L.marks[to]; if (!mark) return; x = mark.x; z = mark.z; yaw = mark.yaw;
      const occ = this.actors.find(b => b !== a && !b.hidden && Math.hypot(b.x - x, b.z - z) < 0.5);
      if (occ) { const d = dist2(a, occ) || 1; x = occ.x + (a.x - occ.x) / d * 0.8; z = occ.z + (a.z - occ.z) / d * 0.8; }
    }
    const air = a.mark?.y !== undefined || mark?.y !== undefined;
    if (air && mark && this.byId[to] === undefined && this.L.eva) { x = mark.x; z = mark.z; }
    a.path = air ? [{ x, z }] : this.L.route(a.x, a.z, x, z); a.goal = { x, z, yaw, mark, at: to }; a.air = air && mark?.y !== undefined ? { y0: a.y, y1: mark.y, d: Math.hypot(x - a.x, z - a.z) || 1 } : null;
    a.pace = (run ? T.npcRunMps : T.npcWalkMps * (this.L.float || CREATURE.has(a.model) ? 2 : 1)) * (a.air ? 2.5 : 1);
    a.walkT = 0;
  }
  arrive(a) {
    const g = a.goal; a.path = null; a.goal = null; a.speed = 0;
    if (a.air) { a.y = a.air.y1; a.air = null; if (a.pose !== 'dead') a.pose = 'float'; a.fixed = true; }
    if (!g) return;
    if (g.yaw !== undefined) a.face = g.yaw;
    if (g.mark) { a.mark = g.mark; a.at = g.at; if (g.mark.seat !== undefined && a !== this.p && a.pose === 'idle' && !a.air) { a.pose = 'sit'; a.seat = g.mark.seat; a.fixed = true; } }
  }
  snapWalks() { for (const a of this.actors) if (a.path && a.goal) { a.x = a.goal.x; a.z = a.goal.z; a.y = this.L.ground(a.x, a.z); if (a.goal.yaw !== undefined) a.yaw = a.goal.yaw; this.arrive(a); a.face = undefined; } }
  stepActor(a, dt) {
    if (a.path) {
      a.walkT += dt;
      const w = a.path[0], dx = w.x - a.x, dz = w.z - a.z, d = Math.hypot(dx, dz);
      a.speed = damp(a.speed, a.pace, 6, dt);
      const s = a.pace ? Math.max(a.speed, 0.4) * dt : 0;
      if (d > 0.01) a.yaw = turn(a.yaw, Math.atan2(dx, dz), 10, dt);
      if (a.air) a.y = a.air.y1 + (a.air.y0 - a.air.y1) * clamp(d / a.air.d, 0, 1);
      if (d <= s || d < 0.05) { a.x = w.x; a.z = w.z; a.path.shift(); if (!a.path.length) this.arrive(a); }
      else { a.x += dx / d * s; a.z += dz / d * s; }
      if (!a.air && a.mark?.y === undefined || this.L.net) a.y = damp(a.y, this.L.ground(a.x, a.z), 15, dt);
      if (a.path && a.walkT > 30 && a.pace) { const l = a.path[a.path.length - 1]; a.x = l.x; a.z = l.z; a.path = null; this.arrive(a); }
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
      this.explore = { def: s, spots: s.spots.map((sp, i) => ({ ...sp, i, done: false })), t: 0 };
      this.idleT = 0; this.buf = 0;
      for (const b of s.barks) if (b.t) this.cueQ.push(b);
      this.emit('explore', { goal: s.goal });
    } else this.startGame(s);
  }

  // ---------------------------------------------------------------- bookmarks
  // Where the story stands, small enough to save: the step, the places visited in it, the line reached.
  get bookmark() {
    let spots = 0; if (this.explore) for (const s of this.explore.spots) if (s.done && s !== this.talk?.spot) spots |= 1 << s.i;
    const k = this.talk, line = k && !k.spot && k.stack.length === 1 ? k.stack[0].i - 1 : 0;
    return { step: this.si, spots, line: Math.max(0, line) };
  }
  // Play silently up to a bookmark. Call before the first step.
  resume({ step = 0, spots = 0, line = 0 }) {
    if (!step && !spots && !line) return false;
    step = Math.min(step, this.scene.steps.length - 1);
    const hush = () => { const k = this.talk; for (let n = 0; n < 50 && k && this.talk === k; n++) { if (this.talk.ask) this.choose(0); else this.skipTalk(); } };
    const go = sp => { const q = this.spotPos(sp); if (!q.id) this.placeAt(this.p, q.x, q.z, this.L.marks[sp.at].yaw); else { const d = dist2(q, this.p) || 1, w = this.L.confine({ x: q.x + (this.p.x - q.x) / d * 1.6, z: q.z + (this.p.z - q.z) / d * 1.6 }); this.placeAt(this.p, w.x, w.z, Math.atan2(q.x - w.x, q.z - w.z)); } this.visit(sp); if (this.talk?.spot === sp) hush(); };
    for (let n = 0; n < 200 && this.si < step && !this.done; n++) {
      if (this.talk) hush();
      else if (this.game) this.skipGame();
      else if (this.explore) { const sp = this.target; if (!sp) break; go(sp); }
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
    for (const id of this.follow) {
      const a = this.byId[id]; if (!a || a.hidden || dist2(a, this.p) < 6) continue;
      const q = this.L.confine({ x: this.p.x + (a.x - this.p.x) / dist2(a, this.p) * 2, z: this.p.z + (a.z - this.p.z) / dist2(a, this.p) * 2 });
      this.placeAt(a, q.x, q.z, this.p.yaw);
    }
    this.resumed = true; this.events.length = 0;
    if (this.game) { this.game.end?.(); this.startGame(this.def); }
    else if (this.talk) { this.emit('talkStart'); if (this.talk.line) this.emit('line', { line: this.talk.line, who: this.actor(this.talk.line.w) }); else if (this.talk.ask) this.emit('choice', { ask: this.talk.ask }); }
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
    const sp = this.talk?.spot; this.talk = null; this.st.view = null; this.emit('talkEnd');
    for (const a of this.actors) a.face = undefined;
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
        const who = this.actor(b.w);
        if (who && who !== this.p && who !== k.speaker) { k.prev = k.speaker; k.speaker = who; }
        this.heard.push(b); this.faceUp(who);
        this.emit('line', { line: b, who });
        return;
      }
      const pause = this.command(b.c, b.a, skipping);
      if (pause && !skipping) { if (typeof pause === 'number') k.wait = pause; else { k.hold = pause; k.wait = T.waitMaxS; } this.emit('hush'); return; }
    }
    this.closeTalk();
  }
  // Standing characters turn toward whoever is speaking, and the speaker toward Siri.
  faceUp(who) {
    if (!who) return;
    const k = this.talk, near = this.actors.filter(a => a !== this.p && !a.hidden && a !== who && dist2(a, who) < 9);
    const free = a => !a.path && !a.fixed && a.pose === 'idle' && !CREATURE.has(a.model);
    for (const a of near) if (free(a)) a.face = Math.atan2(who.x - a.x, who.z - a.z);
    if (who !== this.p && free(who)) {
      const to = k.prev && !k.prev.hidden && near.includes(k.prev) && k.seen % 3 === 0 ? k.prev : this.p;
      k.to = to; who.face = Math.atan2(to.x - who.x, to.z - who.z);
    } else if (who !== this.p) k.to = this.p;
  }
  listener() { const k = this.talk; return !k?.speaker ? null : k.to && !k.to.hidden ? k.to : this.p; }
  advance() { const k = this.talk; if (k?.line) this.run(); }
  choose(i) { const k = this.talk; if (!k?.ask || !k.ask.opts[i]) return; const o = k.ask.opts[i]; k.stack.push({ body: o.body, i: 0 }); this.emit('chose', { i }); for (const [c, d] of Object.entries(o.fx || {})) this.sway(c, d); this.run(); }
  skipTalk() { if (!this.talk || this.talk.ask) return; this.snapWalks(); this.emit('skipped'); this.run(true); this.snapWalks(); }

  command(c, a, skip) {
    const A = this.byId[a[0]], st = this.st, ev = (type, o) => { if (!skip) this.emit(type, o); };
    switch (c) {
      case 'go': this.walkTo(A, a[1], a[2] === 'run'); if (skip) this.snapWalks(); return A?.path ? () => !A.path : 0;
      case 'move': this.walkTo(A, a[1], a[2] === 'run'); if (skip) this.snapWalks(); return 0;
      case 'follow': this.follow = new Set(a); return 0;
      case 'put': if (A) { this.put(A, a[1]); A.face = undefined; A.air = null; if (A.pose === 'sit' && A.seat === undefined) A.pose = 'idle'; if (A !== this.p && A.pose === 'idle' && A.seat !== undefined) A.pose = 'sit'; if (A.mark?.pose && A.pose === 'idle') A.pose = A.mark.pose; if (A === this.p) ev('cut'); else ev('placed', { a: A }); } return 0;
      case 'show': { const x = this.spawn(a[0], a[1], a[2]); if (this.talk) this.talk.focus = x; ev('show', { a: x }); return 0; }
      case 'hide': if (A) { A.hidden = true; A.path = null; ev('hide', { a: A }); } return 0;
      case 'pose':
        if (!A) return 0;
        if (a[1] === 'idle') { const was = A.pose; A.carried = false; this.stand(A); if (was === 'dead') ev('rise', { a: A }); }
        else { if (A.path) { const l = A.goal || A.path[A.path.length - 1]; A.x = l.x; A.z = l.z; this.arrive(A); } A.pose = a[1]; A.face = undefined; if (this.talk && (a[1] === 'dead' || a[1] === 'seize')) this.talk.focus = A; if (a[1] === 'sit') { A.seat = A.mark?.seat ?? 0.46; A.fixed = true; if (A.mark?.yaw !== undefined) A.yaw = A.mark.yaw; } }
        return 0;
      case 'act': ev('act', { a: A, clip: a[1] }); return 0.5;
      case 'wait': return +a[0] || 1;
      case 'sfx': ev('sfx', { n: a[0] }); return 0;
      case 'music': st.music = a[0]; this.emit('music', { n: a[0] }); return 0;
      case 'holo': st.holo = a[0] === 'off' ? null : a[0]; this.emit('holo', { n: st.holo }); return 0;
      case 'tag': this.tag(a[0], a[1] !== 'off'); return 0;
      case 'crew': this.sway(a[0], +a[1]); return 0;
      case 'view': st.view = a[0] === 'off' ? null : a[0]; return 0;
      case 'fade': ev('fade'); return T.fadeS;
      case 'finale': st.finale = true; this.emit('finale'); return 2.5;
      case 'fx': return this.effect(a, skip, ev);
    }
    return 0;
  }
  tag(t, on) { this.st.tags[t] = on; this.L.toggle(t, on); this.emit('tag', { t, on }); }
  effect([n, x], skip, ev) {
    const st = this.st;
    if (n === 'dark') { st.dark = +x; this.emit('fx', { n, v: +x }); return FX.dark; }
    if (LASTS.has(n)) st.on[n] = true;
    if (GAZE[n] && this.L.views[GAZE[n]]) st.view = GAZE[n];
    if (n === 'flash' && this.L.flight) st.on.lost = this.scene.id === 'scout';
    if (n === 'flash' && (this.scene.id === 'wave2' || this.scene.id === 'escape')) st.on.gone = true;
    ev('fx', { n });
    return FX[n] ?? 0.4;
  }
  stepTalk(dt) {
    const k = this.talk; k.t += dt;
    if (k.line) { if (this.auto && FEEL.autoAdvance && k.t > k.dur + T.lineGapS) this.advance(); return; }
    if (k.ask) return;
    k.wait -= dt;
    if (k.wait <= 0 || (k.hold && k.hold())) { if (k.hold) this.snapWalks(); this.run(); }
  }

  // ---------------------------------------------------------------- exploration
  spotPos(sp) { const a = this.L.marks[sp.at] ? null : this.byId[sp.at]; if (a) return a; const m = this.L.marks[sp.at]; return (sp.pos ||= { x: m.x, z: m.z, y: this.L.ground(m.x, m.z) }); }
  // Where the marker for a spot hangs.
  spotMark(sp) {
    const q = this.spotPos(sp); if (q.id) return { x: q.x, y: q.y + (q.pose === 'sit' ? 1.55 : q.h + 0.3), z: q.z };
    const l = this.L.marks[sp.at].look; return l && Math.hypot(l[0] - q.x, l[2] - q.z) < 4 ? { x: l[0], y: l[1], z: l[2] } : { x: q.x, y: q.y + 1.3, z: q.z };
  }
  open(sp) {
    if (sp.done || !this.explore) return false;
    const all = this.explore.spots;
    if (sp.kind === 'go') return all.find(s => s.kind === 'go' && !s.done) === sp;
    if (sp.kind === 'then') return all.every(s => s.done || s === sp || s.kind === 'see' || (s.kind === 'then' && s.i > sp.i));
    return true;
  }
  get spots() { return this.explore ? this.explore.spots.filter(s => this.open(s)) : []; }
  get target() { let b = null, bd = 1e9; for (const s of this.spots) { if (s.kind === 'see') continue; const d = dist2(this.spotPos(s), this.p); if (d < bd) { bd = d; b = s; } } return b; }
  exploreFrac() { const req = this.explore.spots.filter(s => s.kind !== 'see'); return req.filter(s => s.done).length / Math.max(1, req.length); }
  visit(sp) {
    if (!sp || !this.open(sp) || this.talk) return;
    sp.done = true; this.near = null; this.idleT = 0;
    if (sp.kind === 'see') { this.stats.secrets++; this.add(T.scoreSecret, 'Observed'); } else { this.stats.spots++; this.add(T.scoreSpot); }
    if (sp.at === 'rock' && 'rock' in this.st.tags) this.tag('rock', false);
    const q = this.spotPos(sp); if (dist2(q, this.p) > 0.3) this.p.face = Math.atan2(q.x - this.p.x, q.z - this.p.z);
    if (q.id && !this.L.net) this.square(q);
    this.emit('visited', { sp, x: q.x, y: q.y, z: q.z });
    this.cueQ = []; if (this.cue) { this.cue = null; this.emit('cue', { line: null }); }
    const m = this.L.marks[sp.at];
    if (m && (m.seat !== undefined || m.eye)) { this.put(this.p, sp.at); this.p.face = undefined; this.emit('cut'); }
    this.openTalk(sp.body, sp);
  }
  // Stand where a conversation can be seen.
  square(a) {
    const p = this.p, d = dist2(a, p) || 1, to = Math.atan2(p.x - a.x, p.z - a.z);
    if (d < 1.1) for (const off of [0, 0.5, -0.5, 1, -1]) {
      const an = to + off, x = a.x + Math.sin(an) * 1.7, z = a.z + Math.cos(an) * 1.7, w = this.L.confine({ x, z }, T.bodyRadiusM);
      if (Math.hypot(w.x - x, w.z - z) > 0.3 || this.actors.some(b => b !== p && b !== a && !b.hidden && dist2(b, w) < 0.7)) continue;
      this.placeAt(p, w.x, w.z, Math.atan2(a.x - w.x, a.z - w.z)); p.face = undefined; this.emit('cut'); break;
    }
    if (a.pose === 'sit' && this.L.ship) a.face = Math.atan2(p.x - a.x, p.z - a.z); // stools swivel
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
    if (this.L.net) this.L.net.slide(p, x0, z0, T.bodyRadiusM); else this.L.confine(p, T.bodyRadiusM);
    p.speed = dt > 0 ? Math.min(Math.hypot(p.vx, p.vz), Math.hypot(p.x - x0, p.z - z0) / dt + 0.5) : 0;
    if (Math.hypot(p.vx, p.vz) > 0.3) p.yaw = turn(p.yaw, Math.atan2(p.vx, p.vz), T.turnPerS, dt);
    p.y = damp(p.y, this.L.ground(p.x, p.z), this.L.float ? 5 : 14, dt);
  }
  stepWalk(dt, inp) {
    const p = this.p, L = this.L; this.explore.t += dt;
    const [mx, mz] = this.dirOf(inp), m = Math.hypot(mx, mz);
    const top = (inp.sprint ? T.sprintMps : m < 0.6 ? T.walkMps / 0.6 : T.runMps) * L.speed;
    this.drive(p, mx * top, mz * top, dt);
    p.x += p.vx * dt; p.z += p.vz * dt; p.face = undefined;
    for (const a of this.actors) { // brush past, never through
      if (a === p || a.hidden || a.r < 0.3 || this.follow.has(a.id) || a.fixed || a.pose === 'lie' || a.pose === 'dead') continue;
      const dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz), min = a.r + 0.25;
      if (d < min && d > 1e-3) { p.x = a.x + dx / d * min; p.z = a.z + dz / d * min; }
    }
    this.settle(p, dt);
    this.idleT += dt;
    if (this.idleT > T.hintAfterS) { this.idleT = 0; this.emit('nudge', { sp: this.target }); }
    this.company(dt);
    let near = null, nd = 1e9;
    for (const s of this.spots) {
      const q = this.spotPos(s), d = dist2(q, p), reach = L.reach + (q.r || 0) * (q.r > 0.5 ? 1 : 0.3);
      if (s.kind === 'go') { if (d < reach + T.goPadM && this.explore.t > 0.3) { this.visit(s); return; } continue; }
      if (d < reach && d < nd) { nd = d; near = s; }
    }
    if (near !== this.near) { this.near = near; this.emit('near', { sp: near }); }
    if (inp.actP) this.buf = FEEL.buffer ? T.bufferMs / 1000 : 1e-6;
    if (this.buf > 0) {
      if (near) { this.buf = 0; this.visit(near); return; }
      this.buf -= dt; if (this.buf <= 0) this.emit('deny');
    }
  }
  // Companions keep up.
  company(dt) {
    const p = this.p, L = this.L; let i = 0;
    for (const id of this.follow) {
      const a = this.byId[id]; i++;
      if (!a || a.hidden) continue;
      const d = dist2(a, p), gap = T.followGapM + a.r + (i - 1) * 0.7;
      if (d > 25) { const q = L.confine({ x: p.x - Math.sin(p.yaw) * 2, z: p.z - Math.cos(p.yaw) * 2 }); this.placeAt(a, q.x, q.z, p.yaw); continue; }
      if (d > gap + 0.6 || (a.chasing && d > gap)) {
        a.chasing = true; this.stand(a);
        const side = i % 2 ? 1 : -1, ang = Math.atan2(a.x - p.x, a.z - p.z) + side * 0.6;
        const tx = p.x + Math.sin(ang) * gap * 0.8, tz = p.z + Math.cos(ang) * gap * 0.8;
        a.re = (a.re || 0) - dt;
        if (!a.path || a.re <= 0) { a.re = 0.4; a.path = L.route(a.x, a.z, tx, tz); a.goal = null; a.walkT = 0; }
        a.pace = clamp(p.speed + (d - gap) * 1.2, 1.4, T.sprintMps * Math.max(1, L.speed) * 1.2);
      } else if (a.chasing) { a.chasing = false; a.path = null; a.face = Math.atan2(p.x - a.x, p.z - a.z); }
    }
  }

  // ---------------------------------------------------------------- games
  startGame(def) {
    this.def = def; this.cueI = 0; this.cueQ = []; this.cue = null;
    this.snapWalks(); for (const a of this.actors) { a.path = null; a.goal = null; a.chasing = false; }
    this.crew0 = { ...this.crew };
    this.game = makeEngine(this, def);
    this.phase = 'intro'; this.phaseT = this.quick > 1 ? 0.1 : this.fails ? T.retryS * 0.6 : T.introS;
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
      const lead = G.lead;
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
      G.coast?.(dt);
      // let the last spoken lines finish
      if (this.phaseT <= 0 && ((!this.cue && !this.cueQ.length) || this.quick > 1)) this.endGame();
    }
  }
  endGame() {
    const G = this.game; if (!G) return;
    G.end?.(); this.fails = 0; this.cueQ = []; if (this.cue) { this.cue = null; this.emit('cue', { line: null }); }
    this.emit('gameEnd', { def: this.def });
    this.nextStep();
  }
  retry() { if (this.phase !== 'lost') return; this.fails++; this.game.end?.(); this.crew = { ...this.crew0 }; this.startGame(this.def); }
  skipGame() { if (!this.game) return; for (const c of this.def.cues.slice(this.cueI)) this.heard.push(c); this.game.skipped = true; this.endGame(); }
  skipCue() { if (this.phase === 'outro') { this.heard.push(...this.cueQ); this.cue = null; this.cueQ = []; this.phaseT = 0; this.emit('cue', { line: null }); } }

  stepCues(dt) {
    if (this.cue) { this.cue.t += dt; if (this.cue.t > this.cue.dur + T.cueGapS) { this.cue = null; if (!this.cueQ.length) this.emit('cue', { line: null }); } }
    if (!this.cue && this.cueQ.length) {
      const line = this.cueQ.shift(); this.heard.push(line);
      this.cue = { line, t: 0, dur: this.quick > 1 ? 0.2 : this.lineTime(line) };
      this.emit('cue', { line });
    }
  }

  // ---------------------------------------------------------------- help from other observers
  encourage(k = 1) { this.courage = Math.max(this.courage, T.courageS * k); this.game?.aid(0.25 * k); this.emit('courage', { k }); }
  aid() { if (this.game && this.phase === 'play') { this.game.aid(T.aidBoost); this.emit('aid'); } }

  step(dt, inp = NO_INPUT) {
    if (this.stopT > 0) { this.stopT -= dt; if (inp.actP) this.held = inp; return; }
    if (this.held) { inp = { ...inp, actP: true }; this.held = null; }
    this.t += dt; this.courage = Math.max(0, this.courage - dt);
    if (this.done) { this.endT += dt; for (const a of this.actors) if (a.path || a.face !== undefined) this.stepActor(a, dt); return; }
    for (const a of this.actors) if (!a.hidden && (a !== this.p || this.talk)) this.stepActor(a, dt);
    if (this.talk) this.stepTalk(dt);
    else if (this.explore) this.stepWalk(dt, inp);
    else if (this.game) this.stepGame(dt, inp);
    if (!this.talk) this.stepCues(dt);
  }
}
