// Deterministic scene simulation: runs a scene's script and the games inside it.
// No rendering or DOM here, so the whole book can be played in tests.
import { T, FEEL, DIFFICULTY } from './tuning.js';
import { clamp, damp, turn, dist2, rng, hashStr } from './util.js';
import { buildLayout } from './sets.js';
import { COURSES } from './courses.js';
import { yawTo } from './world.js';
import { ROAD, Journey, courseOf, courseLen } from './journey.js';
import { Rite, Sneak, Duel, Parley, walk } from './modes.js';

export const NO_INPUT = Object.freeze({ mx: 0, mz: 0, yaw: Math.PI, act: false, actP: false, alt: false, altP: false, use: false, useP: false, run: false, dir: -1, px: null, py: null });
export const readTime = l => Math.max(T.readMinS, l.x.length * T.readPerCharS);
const COURSE_ONLY = new Set(['prairie', 'pasture', 'road', 'camp', 'noman']);
const SEATED = new Set(['seated', 'table', 'ground', 'lotus', 'lie', 'lounge', 'kneel', 'dance', 'toil', 'ride', 'crawl']);
const RITE_POSE = { chop: 'chop', work: 'toil', plow: 'shove', rope: 'haul', pump: 'pump', cook: 'cook', pool: 'stoop', engine: 'kneel', letters: 'offer', ledger: 'offer', search: 'point' };
const GEAR = { noisy: 'accordion' };

export function layoutFor(scene, s, quick) {
  if (s) return buildLayout(COURSES[courseOf(s)].set, { course: courseOf(s), len: courseLen(s, quick), mood: scene.mood });
  return buildLayout(scene.set, { mood: scene.mood, v: scene.v });
}

export class Game {
  // o: { ch, difficulty, quick, seed, dur(line) -> seconds or 0, auto, insight }
  constructor(scene, o = {}) {
    this.scene = scene; this.o = o; this.ch = o.ch || 0; this.me = scene.me || 'laz';
    this.diff = DIFFICULTY[o.difficulty] || DIFFICULTY.normal;
    this.quick = o.quick || 1; this.auto = o.auto ?? true;
    this.r = rng(hashStr(scene.title) + (o.seed || 0));
    this.t = 0; this.events = []; this.score = 0; this.done = false; this.failed = null; this.fails = 0; this.played = false;
    this.stats = { good: 0, perfect: 0, picks: 0, gates: 0, foes: 0, spots: 0, notes: 0, leaks: 0 };
    this.insight = o.insight || 0;
    this.actors = []; this.uid = 1; this.props = []; this.mood = scene.mood; this.cam = null; this.dark = 0; this.darkTo = 0;
    this.stack = [{ steps: scene.steps, i: 0 }]; this.top = 0;
    this.talk = null; this.choice = null; this.mode = null; this.explore = null; this.wait = 0; this.waitFn = null; this.loading = false;
    this.barks = []; this.bark = null; this.barkT = 0; this.stopT = 0; this.slowT = 0; this.stage = {}; this.notes = [];
    this.log = []; this.insight0 = this.insight;

    // A scene that is only a journey starts on the road.
    const first = scene.steps.find(s => s.t === 'play' || s.t === 'explore' || s.t === 'parley');
    this.onRoad = first?.t === 'play' && ROAD.has(first.k) && !scene.stay && (COURSE_ONLY.has(scene.set) || (!scene.cast.length && !scene.steps.some(s => s.t === 'explore' || s.t === 'parley') && scene.steps.filter(s => s.t === 'play').length === 1));
    this.L = layoutFor(scene, this.onRoad ? first : null, this.quick);
    this.home = this.onRoad ? null : this.L;
    this.p = this.actor(this.me, this.L.marks.a, { body: scene.body, me: true });
    for (const c of scene.cast) {
      const m = this.L.marks[c.at] || this.L.marks.b;
      const a = c.w === this.me ? this.p : this.actor(c.w, m, { gear: GEAR[c.w] });
      Object.assign(a, { x: m.x, y: m.y, z: m.z, yaw: m.yaw, at: c.at, pose: c.pose || null, hidden: !!c.hide });
      if (c.body) a.body = c.body;
      if (c.pose === 'lie') { const bed = this.L.marks['bed' + c.at.toUpperCase()]; if (bed) this.put(a, bed); }
      if (c.w === this.me) this.placed = true;
    }
    const lying = this.actors.find(a => a.pose === 'lie');
    if (lying && this.L.marks.byBed) { const o = this.actors.find(a => a !== lying); if (o) this.put(o, this.L.marks.byBed); }
    if (!this.placed && scene.steps.find(s => ['explore', 'parley', 'play', 'say'].includes(s.t))?.t === 'explore') this.put(this.p, 'start');
    if (!this.placed && this.who(null, 'a')) this.put(this.p, 'b');
    if (this.onRoad) { this.enter(first); this.pre = first; }
    for (const s of scene.steps) if (s.t === 'do' && s.c === 'land') this.stage.land = 0;
  }

  get hurt() { return this.diff.hurt * (FEEL.adaptive ? Math.max(0.6, 1 - this.fails * 0.15) : 1); }
  get win() { return this.diff.win * (FEEL.adaptive ? 1 + Math.min(0.4, this.fails * 0.1) : 1); }
  get wind() { return this.diff.wind; }
  emit(type, d = {}) { this.events.push({ type, ...d }); }
  add(n, why) { n = Math.round(n); this.score = Math.min(T.maxScore, this.score + n); if (why) this.emit('score', { n, why }); }
  stop(ms) { if (FEEL.hitStop) this.stopT = ms / 1000; }
  slow(s) { if (FEEL.slowMo) this.slowT = s; }
  actor(who, m, z, extra) {
    if (typeof m === 'number') m = { x: m, z }; else extra = z || {};
    const a = { id: this.uid++, who, x: m.x, z: m.z, y: m.y ?? this.L.floorAt(m.x, m.z), yaw: m.yaw || 0, vx: 0, vz: 0, speed: 0, pose: null, k: 0, act: null, actT: 0, key: 0, ...extra };
    this.actors.push(a); return a;
  }
  who(w, at) { return this.actors.find(a => (at ? a.at === at && a !== this.p : a.who === w && !a.gone && (a.temp || !this.actors.some(b => b.temp && b.who === w)))); }
  put(a, mark) { const m = typeof mark === 'string' ? this.L.marks[mark] : mark; if (!m) return; Object.assign(a, { x: m.x, y: m.y ?? this.L.floorAt(m.x, m.z), z: m.z, yaw: m.yaw ?? a.yaw, vx: 0, vz: 0, speed: 0, to: null }); if (typeof mark === 'string') a.at = mark; }
  confine(a) {
    const b = this.L.bounds; this.L.collide(a, T.bodyRadiusM);
    a.x = clamp(a.x, b.x0, b.x1); a.z = clamp(a.z, b.z0, b.z1);
  }
  get kind() { return this.failed ? 'failed' : this.done ? 'done' : this.choice ? 'choice' : this.talk ? 'talk' : this.loading || this.wait > 0 || this.waitFn ? 'wait' : this.mode ? this.mode.k : this.explore ? 'explore' : 'wait'; }
  get goal() { return this.mode?.s.goal || this.explore?.s.goal || this.parley?.s.goal || ''; }
  get progress() {
    if (this.done) return 1;
    // games weigh more than single lines
    const W = this.weights ||= this.scene.steps.map(s => (s.t === 'play' ? (s.k === 'rite' ? 6 : 15) : s.t === 'explore' || s.t === 'parley' ? 10 : s.t === 'say' ? 1 : 0));
    const sub = this.mode ? this.mode.progress : this.explore ? this.exploreProgress : this.parley ? this.parley.progress : 0;
    let all = 0, got = 0;
    W.forEach((w, i) => { all += w; got += i < this.top - 1 ? w : i === this.top - 1 ? w * sub : 0; });
    return clamp(got / (all || 1), 0, 1);
  }
  dur(l) { return (this.o.dur && this.o.dur(l)) || readTime(l); }
  clearInput() { if (this.mode) this.mode.buf = 0; }

  // ---------------------------------------------------------------- script
  run() {
    let guard = 0;
    while (!this.done && !this.talk && !this.choice && !this.loading && this.wait <= 0 && !this.waitFn && !(this.mode && this.mode !== this.idle) && guard++ < 200) {
      const f = this.stack.at(-1);
      if (!f) { this.finish(); return; }
      if (f.hold) return;
      if (f.i >= f.steps.length) { this.stack.pop(); f.end?.(); continue; }
      const s = f.steps[f.i++];
      if (this.stack.length === 1) this.top = f.i;
      this.exec(s);
    }
  }
  push(steps, end) { this.stack.push({ steps, i: 0, end }); }

  exec(s) {
    switch (s.t) {
      case 'say': this.say(s); break;
      case 'note': this.notes.push(s.id); this.stats.notes++; this.emit('note', { id: s.id }); break;
      case 'do': this.cue(s.c, s.a); break;
      case 'fn': s.f(); break;
      case 'explore': this.startExplore(s); break;
      case 'parley': this.startParley(s); break;
      case 'play': this.startPlay(s); break;
    }
  }
  say(l) {
    this.talk = { l, t: 0, dur: this.dur(l) };
    const a = l.n || l.fx ? null : this.who(l.w);
    this.speaker = a && !a.hidden ? a : null;
    if (!this.skipping) this.emit('line', { l });
  }
  advance() {
    if (!this.talk) return;
    this.talk = null; this.speaker = null; this.emit('hush');
    if (this.cam && this.cam.lines !== undefined && --this.cam.lines <= 0) this.cam = null;
    this.run();
  }
  // Skip ahead to the next thing that needs the player.
  // Cut short a line still being finished after a game.
  cut() { if (!this.linger || this.wait <= 0) return false; this.linger = false; this.wait = 0; this.bark = null; this.emit('barkEnd'); this.emit('hush'); this.run(); return true; }
  skipTalk() {
    let n = 0; this.cut();
    this.skipping = true;
    while (this.talk && n++ < 200) { this.advance(); while (this.wait > 0 || (this.waitFn && this.waitFn())) { this.wait = 0; this.waitFn = null; this.run(); } }
    this.skipping = false;
    if (this.talk) this.emit('line', { l: this.talk.l });
  }

  setMood(m) { this.mood = m; this.emit('mood', { m }); }
  cue(c, a) {
    const who = a[0] && this.who(a[0]);
    switch (c) {
      case 'cam': this.cam = { k: a[0], lines: ['wide', 'reveal', 'dragon'].includes(a[0]) ? 2 : 1 }; this.emit('cam', { k: a[0] }); break;
      case 'sfx':
        if (!this.skipping) this.emit('sfx', { n: a[0] });
        if (a[0] === 'boom') { this.wait = 1.0; this.stage.boom = 1; }
        if (a[0] === 'geese') this.stage.geese = 1;
        if (a[0] === 'burn') { this.p.pose = 'offer'; this.p.k = 1; this.burning = 3; }
        break;
      case 'mood': this.setMood(a[0]); this.emit('cut'); break;
      case 'land': this.stage.land = 1; this.cam = { k: 'land', lines: 1 }; this.emit('landing'); this.wait = 4; break;
      case 'show': if (who) { who.hidden = false; this.emit('show', { a: who }); } break;
      case 'hide': if (who) { who.hidden = true; } break;
      case 'move': if (who) { this.put(who, a[1]); this.emit('cut'); } break;
      case 'walk': if (who) {
        const m = this.L.marks[a[1]]; who.to = { x: m.x, z: m.z, yaw: yawTo(m.x, m.z, this.p.x, this.p.z) }; who.at = a[1]; who.walkV = Math.max(T.npcMps, dist2(who, m) / 5);
        if (!SEATED.has(this.p.pose)) this.p.yaw = yawTo(this.p.x, this.p.z, m.x, m.z);
        this.waitFn = () => !who.to;
      } break;
      case 'leave': if (who) { who.to = { x: who.x + 1, z: who.z - 12, yaw: Math.PI, gone: true }; who.walkV = 2.4; this.wait = 1.6; } break;
      case 'pose': if (who) { who.pose = a[1]; who.k = 0; this.emit('cut'); } break;
      case 'glow': if (who) { who.hidden = false; who.glow = 0.5; this.emit('glow', { a: who }); } break;
      case 'fade': this.darkTo = 1; this.wait = 1.6; this.emit('fade'); break;
    }
    if (this.skipping) { this.wait = 0; if (who?.to) { if (who.to.gone) who.hidden = true; this.put(who, who.to); this.waitFn = null; } }
  }

  // ---------------------------------------------------------------- bookmarks
  // Where the player is inside this scene: the step reached and the choices made on the way.
  bookmark() {
    if (!this.begun || this.done) return null;
    const b = { top: this.top, log: this.log.slice(), insight: this.insight0, score: this.score, stats: { ...this.stats }, k: this.talk ? 'talk' : 'act' };
    const m = this.mode && this.mode !== this.idle ? this.mode : null;
    if (m && ROAD.has(m.k) && m.k !== 'march' && m.d > 20 && this.stack.length === 1) b.road = { d: Math.floor(m.d), rations: m.rations };
    if (this.explore && !this.mode && !this.L.course) b.pos = [+this.p.x.toFixed(2), +this.p.z.toFixed(2), +this.p.yaw.toFixed(2)];
    return b;
  }
  // Replay the script up to a bookmark, settling every game along the way.
  restore(b) {
    if (!b || !Number.isInteger(b.top) || b.top < 1 || b.top > this.scene.steps.length || !Array.isArray(b.log)) return false;
    const manual = this.o.manual, log = b.log.slice(0, 200);
    this.o.manual = false; this.o.skipBarks = true; this.skipping = true;
    this.insight = clamp(+b.insight || 0, 0, T.insightMax); this.insight0 = this.insight;
    this.begun = true; this.run();
    for (let n = 0; n < 2000; n++) {
      const there = this.top >= b.top && !log.length;
      if (this.wait > 0 || this.waitFn) { this.wait = 0; for (const a of this.actors) if (a.to) { if (a.to.gone) a.hidden = true; this.put(a, a.to); } this.waitFn = null; this.run(); continue; }
      if (this.talk) { if (there && (b.k !== 'act' || this.stack.length === 1)) break; this.advance(); continue; }
      if (this.choice) {
        if (there) break;
        const e = log[0]?.[0] === 'c' ? log.shift() : null;
        this.choose(e && this.choice.opts.some(o => o.i === e[1]) ? e[1] : this.choice.k === 'again' ? 1 : (this.choice.opts.find(o => o.g > 0) || this.choice.opts[0]).i);
        continue;
      }
      if (this.mode && this.mode !== this.idle) { if (there) break; this.barks = []; this.mode.over = true; this.endPlay(); this.run(); continue; }
      if (this.explore) {
        if (there) break;
        const e = log[0]?.[0] === 'v' ? log.shift() : null;
        const sp = (e && this.explore.spots[e[1]] && !this.explore.spots[e[1]].done && this.explore.spots[e[1]]) || this.openSpots.find(s => !s.opt) || this.openSpots[0];
        if (!sp) break;
        this.put(this.p, { x: sp.x + 1, z: sp.z + 0.5, yaw: yawTo(sp.x + 1, sp.z + 0.5, sp.x, sp.z) });
        this.visit(sp); continue;
      }
      if (this.done) break;
      this.run();
    }
    this.o.manual = manual; this.o.skipBarks = false; this.skipping = false;
    this.events.length = 0;
    if (this.done) return false;
    if (Number.isFinite(b.score)) this.score = clamp(Math.floor(b.score), 0, T.maxScore);
    for (const k in this.stats) if (Number.isFinite(b.stats?.[k])) this.stats[k] = clamp(Math.floor(b.stats[k]), 0, 9999);
    this.dark = this.darkTo ? this.darkHold || 1 : 0;
    const m = this.mode;
    if (m && b.road && ROAD.has(m.k) && m.k !== 'march' && Number.isFinite(b.road.d)) {
      m.join(b.road.d); if (Number.isFinite(b.road.rations)) m.rations = clamp(Math.floor(b.road.rations), 0, T.maxRations);
      if (m.campD && m.d >= m.campD) m.campD = 0;
      m.snap = true; m.follow(0);
      this.barks = this.barks.filter(x => x.at > m.progress);
    }
    if (this.explore && !this.talk && !m && Array.isArray(b.pos) && b.pos.every(Number.isFinite)) { const q = this.L.open(b.pos[0], b.pos[1]); this.put(this.p, { x: q.x, z: q.z, yaw: b.pos[2] || 0 }); }
    if (this.talk) this.emit('line', { l: this.talk.l });
    if (this.parley) this.emit('parley', { P: this.parley });
    if (this.choice) this.emit('choice');
    if (m && m !== this.idle) this.emit('play', { m });
    else if (this.explore && !this.talk) this.emit('explore');
    return true;
  }

  // ---------------------------------------------------------------- explore
  startExplore(s) {
    this.leaveRoad();
    this.played = true; this.cam = null; this.darkTo = 0;
    const spots = s.spots.map((sp, i) => {
      const m = this.L.marks[sp.at] || this.L.marks['s' + (i + 1)], npc = sp.who ? this.who(sp.who) : null;
      return { i, sp, x: npc ? npc.x : m.x, y: npc ? npc.y : m.y, z: npc ? npc.z : m.z, npc, done: false, label: sp.label, opt: !!sp.opt, last: !!sp.last };
    });
    this.explore = { s, spots, t: 0 };
    const p = this.p; p.pose = null; p.hidden = false;
    // begin at the entrance when the first thing to do is walk somewhere
    if (!this.placed && !this.walked && !s.spots.some(sp => sp.at === 'start')) this.put(p, 'start');
    this.walked = true;
    this.stack.push({ steps: [], i: 0, hold: true });
    this.emit('explore');
  }
  get openSpots() {
    const e = this.explore; if (!e) return [];
    const req = e.spots.some(s => !s.done && !s.opt && !s.last);
    return e.spots.filter(s => !s.done && !(s.last && req));
  }
  get exploreProgress() { const req = this.explore ? this.explore.spots.filter(s => !s.opt) : []; return req.length ? req.filter(s => s.done).length / req.length : 0; }
  visit(sp) {
    if (!sp || sp.done || this.talk) return;
    this.log.push(['v', sp.i]);
    sp.done = true; const p = this.p; p.vx = p.vz = p.speed = 0; this.near = null;
    if (dist2(p, sp) > 0.3) p.yaw = yawTo(p.x, p.z, sp.x, sp.z);
    if (sp.npc && !SEATED.has(sp.npc.pose)) sp.npc.face = yawTo(sp.npc.x, sp.npc.z, p.x, p.z);
    this.stats.spots++; this.add(sp.opt ? T.scoreOpt : T.scoreSpot, sp.opt ? 'Curiosity rewarded' : null);
    if (sp.opt) this.insight = Math.min(T.insightMax, this.insight + 1);
    this.emit('visit', { sp }); this.focus = sp;
    this.push(sp.sp.steps, () => {
      this.focus = null; if (sp.npc) sp.npc.face = undefined;
      const e = this.explore;
      if (sp.last || e.spots.every(s => s.done) || (!e.spots.some(s => s.last) && e.spots.every(s => s.done || s.opt) && e.spots.some(s => !s.opt))) { this.explore = null; this.stack.pop(); this.emit('explored'); }
    });
    this.run();
  }

  // ---------------------------------------------------------------- parley
  startParley(s) {
    this.leaveRoad(); this.played = true; this.cam = null;
    const P = this.parley = new Parley(this, s);
    const other = this.who(s.with), me = this.who(P.me) || this.p;
    if (other) { other.hidden = false; if (!SEATED.has(me.pose) && dist2(me, other) > 5) { const m = this.L.marks.a; if (dist2(m, other) < 5) this.put(me, 'a'); } if (!SEATED.has(me.pose)) me.yaw = yawTo(me.x, me.z, other.x, other.z); if (!SEATED.has(other.pose)) other.face = yawTo(other.x, other.z, me.x, me.z); }
    this.emit('parley', { P });
    this.nextRound();
  }
  nextRound() {
    const P = this.parley;
    if (P.advance()) {
      this.push([P.round.q], () => {
        this.choice = { k: 'parley', q: P.round.q, opts: P.order().map(i => ({ i, ...P.round.o[i] })) };
        this.speaker = null; this.emit('choice');
      });
      return;
    }
    if (P.won) { this.add(T.scoreParley, P.resist ? 'The Archives got nothing' : 'You carried the day'); this.emit('parleyEnd', { won: true }); this.endParley(); return; }
    this.emit('parleyEnd', { won: false });
    this.choice = { k: 'again', q: { x: P.resist ? `You turned aside ${P.score} of ${P.need} questions. The Archives are filling up.` : `You won ${P.score} of the ${P.need} exchanges you needed.` }, opts: [{ i: 0, label: 'Try the conversation again' }, { i: 1, label: 'Let it stand and go on' }] };
    this.emit('choice');
  }
  endParley() { const o = this.who(this.parley.s.with); if (o) o.face = undefined; this.insight = Math.max(0, this.parley.insight - T.insight); this.parley = null; }
  choose(i) {
    const c = this.choice; if (!c) return;
    const P = this.parley;
    if (c.k === 'again' || P.round?.o[i]) this.log.push(['c', i]);
    if (c.k === 'again') { this.choice = null; if (i === 0) { P.reset(); this.nextRound(); } else this.endParley(); this.run(); return; }
    const lines = P.choose(i); if (!lines) return;
    this.choice = null; this.emit('chosen');
    this.push(lines, () => this.nextRound());
    this.run();
  }

  // ---------------------------------------------------------------- games
  enter(s) {
    const C = { rite: Rite, sneak: Sneak, duel: Duel }[s.k] || Journey;
    if (ROAD.has(s.k) || s.k === 'sneak' || s.k === 'duel') for (const a of this.actors) if (a !== this.p) { a.was = a.hidden; a.hidden = true; }
    this.saved = { pose: this.p.pose, x: this.p.x, y: this.p.y, z: this.p.z, yaw: this.p.yaw };
    this.mode = new C(this, s); this.idle = this.mode;
    this.barks = (s.barks || []).map(b => ({ ...b }));
    if (s.k === 'rite') this.stageRite(s);
  }
  stageRite(s) {
    const p = this.p, pose = RITE_POSE[s.skin], at = this.L.riteAt?.[s.skin];
    if (at) this.put(p, at);
    if (pose && !SEATED.has(p.pose)) { p.pose = pose; p.k = 0.6; }
    if (s.skin === 'signal') { const o = this.who('officer'); if (o) o.pose = 'signal'; }
    if (s.skin === 'cook') { const o = this.who('cook'); if (o) o.pose = 'cook'; }
    if (s.skin === 'song') { const o = this.who('noisy'); if (o) o.pose = 'play'; }
    if (this.L.drag) { const o = this.who(this.L.drag.who); if (o) { this.drag = { o, from: { x: p.x, z: p.z }, to: this.L.drag.to }; p.pose = 'hunker'; o.pose = 'lie'; this.haul(0); } }
  }
  startPlay(s) {
    this.played = true; this.cam = null; this.darkTo = 0; this.fails = 0;
    const go = () => { this.idle = null; this.emit('play', { m: this.mode }); };
    if (this.pre === s) { this.pre = null; go(); return; }
    if (ROAD.has(s.k)) {
      this.clearRoad();
      this.L = layoutFor(this.scene, s, this.quick); this.enter(s);
      this.loading = !!this.o.manual; this.emit('layout');
      if (this.loading) this.after_load = go; else go();
      return;
    }
    this.leaveRoad();
    this.enter(s);
    if (this.loading) this.after_load = go; else go();
  }
  loaded() { this.loading = false; const f = this.after_load; this.after_load = null; f?.(); this.run(); }
  clearRoad() { if (!this.after) return; this.actors = this.actors.filter(a => !a.temp); this.after = null; this.p.gear = null; this.p.hidden = false; this.p.pose = null; this.p.ride = null; this.p.ph = undefined; for (const a of this.actors) if (a !== this.p && a.was !== undefined) { a.hidden = a.was; delete a.was; } }
  // Return from a detour on the road to the scene's own ground.
  leaveRoad() {
    if (!this.after || !this.home) return;
    this.clearRoad(); this.L = this.home; this.put(this.p, this.p.at || 'a');
    this.loading = !!this.o.manual; this.emit('layout');
    return true;
  }

  cleared() { this.clearing = true; }
  endPlay() {
    const m = this.mode; this.clearing = false; this.mode = null; this.emit('cleared', { k: m.k });
    const p = this.p; p.k = 0; p.act = null; p.speed = 0; p.vx = p.vz = 0; p.crouch = false; p.combat = false;
    if (ROAD.has(m.k)) {
      this.after = m; m.hazards = []; m.boosting = false;
      const rest = this.stack[0].steps.slice(this.stack[0].i).filter(s => s.t !== 'note');
      const back = this.home && (rest.some(s => s.t === 'do' && s.c === 'cam') || (rest[0] && rest[0].t !== 'say'));
      if (back) this.leaveRoad();
      else {
        // gather whoever travelled along for what is said next
        for (const a of m.crew) { a.speed = 0; if (!['mate', 'team', 'rider', 'lead', 'parade'].includes(a.role)) a.hidden = true; }
        if (m.s.flares) { p.pose = 'kneel'; for (const a of m.crew) a.pose = 'kneel'; }
        if (m.veh) { m.veh.speed = 0; if (m.veh.air) { m.veh.bank = 0; m.veh.pitch = 0; } }
      }
    } else if (m.k === 'rite') {
      p.pose = this.saved.pose;
      if (this.L.riteAt?.[m.skin]) this.put(p, this.saved);
      for (const a of this.actors) if (['signal', 'cook', 'play'].includes(a.pose)) a.pose = null;
      if (m.skin === 'candle') this.stage.snuffed = 1;
      if (m.skin === 'plow') { this.stage.plowed = 1; p.z = this.saved.z - 6; }
      if (m.skin === 'rope') this.stage.lowered = 1;
      if (this.drag) { this.haul(1); this.drag.o.pose = 'ground'; this.drag.o.yaw += Math.PI; this.drag = null; }
    } else {
      for (const a of m.crew) a.gone = true;
      if (m.ally) m.ally.gone = true;
      this.actors = this.actors.filter(a => !a.gone); p.gear = null;
      for (const a of this.actors) if (a !== p && a.was !== undefined) { a.hidden = a.was; delete a.was; }
      if (this.actors.some(a => a !== p && !a.hidden)) { this.put(p, this.saved); p.pose = this.saved.pose; }
    }
    // let anything still unsaid be heard before moving on
    const left = this.barks; this.barks = [];
    if (this.quick === 1 && !this.o.skipBarks) {
      if (left.length) this.push(left.map(b => ({ ...b, t: 'say' })));
      // and let the line under way finish before the next one starts
      const nx = this.stack.at(-1)?.steps[this.stack.at(-1).i];
      if (this.bark && this.barkT > 0.6 && (left.length || ['say', 'parley'].includes(nx?.t) || (!nx && this.stack.length > 1))) { this.wait = Math.min(this.barkT, 8); this.linger = true; }
    }
  }
  // Drag a wounded man to cover.
  haul(u) {
    const { o, from, to } = this.drag, p = this.p, x = from.x + (to[0] - from.x) * u, z = from.z + (to[1] - from.z) * u, yaw = yawTo(from.x, from.z, to[0], to[1]);
    Object.assign(p, { x, z, y: this.L.floorAt(x, z), yaw: yaw + Math.PI });
    o.x = x - Math.sin(yaw) * 1.15; o.z = z - Math.cos(yaw) * 1.15; o.y = this.L.floorAt(o.x, o.z); o.yaw = yaw + Math.PI;
  }
  fail(why) { if (this.failed) return; this.failed = why; this.fails++; this.emit('fail', { why }); }
  retry() { if (!this.failed) return; this.failed = null; this.mode.retry(); this.emit('retry'); }
  // Give up on a game and carry on with the story.
  forgo() { if (!this.mode || this.mode === this.idle) return; this.failed = null; this.barks = []; this.mode.over = true; this.clearing = true; }

  finish() {
    if (this.done) return;
    this.done = true; this.emit('done');
  }
  // Water shared by another traveller.
  aid(n) { const m = this.mode; if (!m) return; if (m.heal) m.heal(n); else if (m.k === 'duel') m.hp = Math.min(T.duelHp, m.hp + n); else if (m.k === 'sneak') m.alert = 0; this.emit('aid'); }

  // ---------------------------------------------------------------- step
  step(dt, I = NO_INPUT) {
    if (this.stopT > 0) { this.stopT -= dt; return; }
    if (this.slowT > 0) { this.slowT -= dt; dt *= T.slowMoScale; }
    this.t += dt;
    if (!this.begun) { this.begun = true; this.run(); }
    this.dark = damp(this.dark, this.darkTo ? (this.darkHold && this.wait <= 0 ? this.darkHold : 1) : 0, 4, dt);

    for (const a of this.actors) {
      if (a.to) {
        const d = dist2(a, a.to), st = (a.walkV || T.npcMps) * dt;
        if (d <= st) { if (a.to.gone) a.hidden = true; a.x = a.to.x; a.z = a.to.z; a.yaw = a.to.yaw; a.to = null; a.speed = 0; }
        else { a.x += (a.to.x - a.x) / d * st; a.z += (a.to.z - a.z) / d * st; a.yaw = turn(a.yaw, yawTo(a.x, a.z, a.to.x, a.to.z), 8, dt); a.speed = a.walkV; a.y = this.L.floorAt(a.x, a.z); }
      } else if (a.face !== undefined) a.yaw = turn(a.yaw, a.face, 5, dt);
    }

    if (this.burning > 0 && (this.burning -= dt) <= 0 && this.p.pose === 'offer' && !this.mode) { this.p.pose = null; this.p.k = 0; }

    // lines spoken on the move
    if (this.bark) { this.barkT -= dt; if (this.barkT <= 0) { this.bark = null; this.barkGap = T.barkGapS; this.emit('barkEnd'); } }
    else if (this.barkGap > 0) this.barkGap -= dt;
    else if (this.mode && this.mode !== this.idle && this.barks.length && this.mode.progress >= this.barks[0].at) {
      this.bark = this.barks.shift(); this.barkT = this.quick > 1 ? 0.2 : this.dur(this.bark); this.emit('bark', { l: this.bark });
    }

    if (this.done || this.failed || this.loading) return;
    if (this.talk) {
      this.talk.t += dt;
      if (this.auto && this.talk.t > this.talk.dur + T.gapS && !this.o.hold?.(this.talk.l)) this.advance();
      return;
    }
    if (this.choice) return;
    if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) { this.linger = false; this.run(); } return; }
    if (this.waitFn) { if (this.waitFn()) { this.waitFn = null; this.run(); } return; }

    if (this.mode && this.mode !== this.idle) {
      if (!this.clearing) this.mode.step(dt, I);
      if (this.drag) this.haul(this.mode.progress);
      if (this.mode.skin === 'plow') { const u = this.mode.progress; this.p.z = this.saved.z - u * 6; this.p.speed = this.mode.inside ? 0.6 : 0; this.stage.plowed = u; }
      if (this.clearing) { this.endPlay(); this.run(); }
      return;
    }
    if (this.explore) {
      const e = this.explore, p = this.p; e.t += dt;
      const sp = this.L.indoor ? T.indoorMps * (I.run ? 1.4 : 1) : I.run ? T.runMps : T.walkMps;
      walk(this, p, dt, I.mx, I.mz, I.yaw, sp);
      for (const a of this.actors) if (a !== p && !a.hidden && Math.abs(a.y - p.y) < 1) { const d = dist2(a, p); if (d < 0.7 && d > 0.01) { p.x = a.x + (p.x - a.x) / d * 0.7; p.z = a.z + (p.z - a.z) / d * 0.7; } }
      let best = null, bd = T.interactM;
      for (const s of this.openSpots) { const d = dist2(s, p); if (d < bd) { bd = d; best = s; } }
      this.near = best;
      if (I.actP || I.useP) { if (best) this.visit(best); else this.emit('deny'); }
      return;
    }
    this.run();
  }
}
