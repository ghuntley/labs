// Deterministic scene simulation: runs a scene's script and the games inside it.
// No rendering or DOM here, so the whole book can be played in tests.
import { T, FEEL, DIFFICULTY } from './tuning.js';
import { clamp, damp, turn, dist2, rng, hashStr } from './util.js';
import { buildLayout } from './sets.js';
import { COURSES } from './courses.js';
import { yawTo } from './world.js';
import { ROAD, Journey, courseOf, courseLen, paceOf } from './journey.js';
import { Rite, Drill, Sneak, Fight, Parley, walk } from './modes.js';
import { mountOf } from './cast.js';

export const NO_INPUT = Object.freeze({ mx: 0, mz: 0, yaw: Math.PI, act: false, actP: false, alt: false, altP: false, use: false, useP: false, run: false, dir: -1, px: null, py: null });
export const readTime = l => Math.max(T.readMinS, l.x.length * T.readPerCharS);
const SEATED = new Set(['seated', 'table', 'ground', 'lotus', 'lie', 'kneel', 'dance', 'toil', 'wade', 'ride']);
// pose and what is held during each trial
const RITE_POSE = { scan: ['hold', 'scanner'], cut: ['chop', 'slingBlade'], dig: ['kneel'], fire: ['kneel'], dirge: ['drum'], dance: ['dance'], cube: ['work', 'cube'], endure: ['brace'], nerve: ['seethe'], breath: ['brace'], firefly: ['offer'], catch: ['guard'] };

export function layoutFor(scene, s, quick, ch = 0) {
  if (s) return buildLayout(COURSES[courseOf(s)].set, { course: courseOf(s), len: courseLen(s, quick), pace: paceOf(s), mood: scene.mood, ch });
  return buildLayout(scene.set, { mood: scene.mood, snow: scene.snow, ch, title: scene.title });
}

export class Game {
  // o: { ch, difficulty, quick, seed, dur(line) -> seconds or 0, auto, insight }
  constructor(scene, o = {}) {
    this.scene = scene; this.o = o; this.ch = o.ch || 0; this.me = scene.me || 'darrow';
    this.diff = DIFFICULTY[o.difficulty] || DIFFICULTY.normal;
    this.quick = o.quick || 1; this.auto = o.auto ?? true;
    this.r = rng(hashStr(scene.title) + (o.seed || 0));
    this.t = 0; this.events = []; this.score = 0; this.done = false; this.failed = null; this.fails = 0; this.played = false;
    this.stats = { good: 0, perfect: 0, picks: 0, gates: 0, foes: 0, spots: 0, notes: 0 };
    this.insight = o.insight || 0;
    this.actors = []; this.uid = 1; this.props = []; this.mood = scene.mood; this.cam = null; this.dark = 0; this.darkTo = 0;
    this.stack = [{ steps: scene.steps, i: 0 }]; this.top = 0;
    this.talk = null; this.choice = null; this.mode = null; this.explore = null; this.wait = 0; this.waitFn = null; this.loading = false;
    this.barks = []; this.bark = null; this.barkT = 0; this.stopT = 0; this.slowT = 0; this.stage = {}; this.notes = [];
    this.log = []; this.insight0 = this.insight;

    // A scene that is only a journey starts on the road.
    const first = scene.steps.find(s => s.t === 'play' || s.t === 'explore' || s.t === 'parley');
    this.onRoad = first?.t === 'play' && ROAD.has(first.k) && !scene.cast.length && !scene.steps.some(s => s.t === 'explore' || s.t === 'parley') && scene.steps.filter(s => s.t === 'play').length === 1;
    this.L = layoutFor(scene, this.onRoad ? first : null, this.quick, this.ch);
    this.home = this.onRoad ? null : this.L;
    this.p = this.actor(this.me, this.L.marks.a, { body: scene.body, me: true });
    if (this.L.seat) this.p.pose = this.L.seat;
    for (const c of scene.cast) {
      const m = this.L.marks[c.at] || this.L.marks.b, [w, alias] = c.w.split('.');
      const a = w === this.me ? this.p : this.actor(w, m, {});
      Object.assign(a, { x: m.x, y: m.y, z: m.z, yaw: m.yaw, at: c.at, pose: c.pose || null, hidden: !!c.hide, as: c.as || alias, air: !!m.air });
      if (c.pose === 'seated' && this.L.id === 'cave') a.pose = 'ground';
      if (c.pose === 'seated' && this.L.id === 'hall') a.pose = 'table';
      if (c.body) a.body = c.body;
      if (c.horse) { a.horse = mountOf(w); a.pose = 'ride'; }
      if (w === this.me) this.placed = true;
    }
    if (this.L.id === 'cave' && !this.p.pose) this.p.pose = 'ground';
    if (!this.placed && scene.steps.find(s => ['explore', 'parley', 'play', 'say'].includes(s.t))?.t === 'explore') this.put(this.p, 'start');
    if (!this.placed && this.who(null, 'a')) this.put(this.p, 'b');
    if (this.L.wade) for (const a of [this.p, this.who('cassius')]) if (a) { this.put(a, a === this.p ? 'wade' : 'wade2'); a.pose = 'wade'; }
    if (scene.steps.find(s => s.t !== 'note')?.c === 'wake') this.dark = this.darkTo = 1;
    if (this.onRoad) { this.enter(first); this.pre = first; }
  }
  castBody(w) { return this.scene.cast.find(c => c.w === w)?.body; }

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
  put(a, mark) { const m = typeof mark === 'string' ? this.L.marks[mark] : mark; if (!m) return; Object.assign(a, { x: m.x, y: m.y ?? this.L.floorAt(m.x, m.z), z: m.z, yaw: m.yaw ?? a.yaw, vx: 0, vz: 0, speed: 0, to: null }); if (typeof mark === 'string') { a.at = mark; a.air = !!m.air; } }
  confine(a) {
    if (a.air) return;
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
  // Cut short a line still being finished after a game. Presses left over from the game are ignored.
  cut(force) { if (!this.linger || this.wait <= 0) return false; if (!force && this.t - this.lingerAt < T.lingerGraceS) return true; this.linger = false; this.wait = 0; this.bark = null; this.emit('barkEnd'); this.emit('hush'); this.run(); return true; }
  // Skip ahead to the next thing that needs the player.
  skipTalk() {
    let n = 0; this.cut(true);
    this.skipping = true;
    while (this.talk && n++ < 200) { this.advance(); while (this.wait > 0 || (this.waitFn && this.waitFn())) { this.wait = 0; this.waitFn = null; this.run(); } }
    this.skipping = false;
    if (this.talk) this.emit('line', { l: this.talk.l });
  }

  setMood(m) { this.mood = m; this.emit('mood', { m }); }
  cue(c, a) {
    const who = a[0] && this.who(a[0]);
    switch (c) {
      case 'cam': this.cam = { k: a[0], lines: a[0] === 'wide' ? 2 : a[0] === 'reveal' ? 2 : 1 }; this.emit('cam', { k: a[0] }); break;
      case 'sfx':
        if (!this.skipping) this.emit('sfx', { n: a[0] });
        if (a[0] === 'fire') { this.stage.fire = 1; if (this.L.cams?.fire) this.cam = { k: 'fire', lines: 1 }; }
        if (a[0] === 'blast' || a[0] === 'thud') this.wait = 0.5;
        break;
      case 'fall': if (who) { Object.assign(who, { hidden: false, pose: null, horse: null, act: 'down', actT: this.skipping ? 3 : 0, slow: true, to: null, speed: 0, face: undefined }); this.wait = 1.2; } break;
      case 'wake': this.darkTo = 0; this.wait = 0.6; break;
      case 'mood': this.setMood(a[0]); break;
      case 'show': if (who) {
        who.hidden = false; this.shown = who;
        // nobody steps out of thin air on top of someone else
        if (!who.air && this.actors.some(o => o !== who && !o.hidden && dist2(o, who) < 1.2)) {
          const q = this.L.open(this.p.x + Math.sin(this.p.yaw + 0.5) * 2.4, this.p.z + Math.cos(this.p.yaw + 0.5) * 2.4); this.put(who, { x: q.x, z: q.z, yaw: yawTo(q.x, q.z, this.p.x, this.p.z) });
        }
        // anyone arriving late comes to where the player stands
        if (!who.air && !this.L.course && who.at !== 'far' && who.at !== 'end' && Math.abs(who.y - this.p.y) < 1 && dist2(who, this.p) > 7 && this.L.marks.a && dist2(this.p, this.L.marks.a) > 6) {
          const q = this.L.open(this.p.x + Math.sin(this.p.yaw) * 2.2, this.p.z + Math.cos(this.p.yaw) * 2.2); this.put(who, { x: q.x, z: q.z, yaw: yawTo(q.x, q.z, this.p.x, this.p.z) });
        }
        this.emit('show', { a: who });
      } break;
      case 'hide': if (who) { who.hidden = true; } break;
      case 'move': if (who) {
        if (a[1] === 'near') {
          // step up to whoever has just appeared
          const o = this.shown || this.actors.find(b => b !== who && !b.hidden);
          if (o) { const q = this.L.open(o.x + Math.sin(o.yaw) * 2, o.z + Math.cos(o.yaw) * 2); this.put(who, { x: q.x, z: q.z, yaw: yawTo(q.x, q.z, o.x, o.z) }); o.yaw = yawTo(o.x, o.z, q.x, q.z); }
        } else this.put(who, a[1]);
        this.emit('cut');
      } break;
      case 'walk': if (who) {
        let m = this.L.marks[a[1]];
        if (who.horse && dist2(m, this.p) < 4) { const d = dist2(m, this.p) || 1; m = this.L.open(this.p.x + (m.x - this.p.x) / d * 4, this.p.z + (m.z - this.p.z) / d * 4); }
        who.to = { x: m.x, z: m.z, yaw: yawTo(m.x, m.z, this.p.x, this.p.z) }; who.at = a[1]; who.walkV = Math.max(who.horse ? 5 : T.npcMps, dist2(who, m) / 5);
        this.p.yaw = yawTo(this.p.x, this.p.z, m.x, m.z);
        this.waitFn = () => !who.to;
      } break;
      case 'pose': if (who) who.pose = a[1]; break;
      case 'fade':
        this.darkTo = 1; this.wait = 1.2; this.emit('fade');
        // what happens in the dark stays unseen
        if (this.scene.steps.some(s => s.t === 'do' && s.c === 'wake')) for (const o of this.actors) if (o !== this.p) o.hidden = true;
        break;
    }
    if (this.skipping) { this.wait = 0; if (who?.to) { this.put(who, who.to); this.waitFn = null; } }
  }

  // ---------------------------------------------------------------- bookmarks
  // Where the player is inside this scene: the step reached and the choices made on the way.
  bookmark() {
    if (!this.begun || this.done) return null;
    const b = { top: this.top, log: this.log.slice(), insight: this.insight0, score: this.score, stats: { ...this.stats }, k: this.talk ? 'talk' : 'act' };
    const m = this.mode && this.mode !== this.idle ? this.mode : null;
    if (m && ROAD.has(m.k) && m.d > 20 && this.stack.length === 1) b.road = { d: Math.floor(m.d) };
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
      if (this.wait > 0 || this.waitFn) { this.wait = 0; for (const a of this.actors) if (a.to) this.put(a, a.to); this.waitFn = null; this.run(); continue; }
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
    this.dark = this.darkTo ? 1 : 0;
    const m = this.mode;
    if (m && b.road && ROAD.has(m.k) && Number.isFinite(b.road.d)) {
      m.join(b.road.d);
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
    const other = s.remote ? null : this.who(s.with), me = this.who(P.me) || this.p;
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
    if (P.won) { this.add(T.scoreParley, 'You won them over'); this.emit('parleyEnd', { won: true }); this.endParley(); return; }
    this.emit('parleyEnd', { won: false });
    this.choice = { k: 'again', q: { x: `You won ${P.score} of the ${P.need} points you needed.` }, opts: [{ i: 0, label: 'Try the conversation again' }, { i: 1, label: 'Let it stand and go on' }] };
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
    const C = { rite: Rite, drill: Drill, sneak: Sneak, fight: Fight }[s.k] || Journey;
    if (ROAD.has(s.k) || s.k === 'sneak' || s.k === 'fight') for (const a of this.actors) if (a !== this.p) { a.was = a.hidden; a.hidden = true; }
    this.saved = { pose: this.p.pose, x: this.p.x, y: this.p.y, z: this.p.z, yaw: this.p.yaw, body: this.p.body };
    if (s.k === 'fight' && this.L.wade) for (const a of this.actors) if (a.pose === 'wade') { a.pose = null; this.put(a, a.at === 'wade' ? 'a' : 'b'); if (a === this.p) Object.assign(this.saved, { pose: null, x: a.x, y: a.y, z: a.z, yaw: a.yaw }); }
    this.mode = new C(this, s); this.idle = this.mode;
    this.barks = (s.barks || []).map(b => ({ ...b }));
    if (s.k === 'rite') this.stageRite(s);
  }
  stageRite(s) {
    const p = this.p, [pose, gear] = RITE_POSE[s.skin] || [];
    if (pose && !SEATED.has(p.pose)) p.pose = pose;
    p.gear = s.skin === 'cut' && this.ch > 20 ? 'axe' : gear || null;
    if (s.skin === 'dance') { const o = this.who('eo'); if (o && !o.hidden) { o.pose = 'dance'; this.partner = o; } }
    if (this.L.marks.rite && !this.L.wade) { this.put(p, 'rite'); if (this.L.marks.rite.pose) p.pose = this.L.marks.rite.pose; }
  }
  startPlay(s) {
    this.played = true; this.cam = null; this.darkTo = 0; this.fails = 0;
    const go = () => { this.idle = null; this.emit('play', { m: this.mode }); };
    if (this.pre === s) { this.pre = null; go(); return; }
    if (ROAD.has(s.k)) {
      this.clearRoad();
      this.L = layoutFor(this.scene, s, this.quick, this.ch); this.enter(s);
      this.loading = !!this.o.manual; this.emit('layout');
      if (this.loading) this.after_load = go; else go();
      return;
    }
    if (s.k !== 'rite') {
      this.leaveRoad();
      if (this.loading) { this.after_load = () => { this.enter(s); go(); }; return; }
    }
    this.enter(s); go();
  }
  loaded() { this.loading = false; const f = this.after_load; this.after_load = null; f?.(); this.run(); }
  clearRoad() { if (!this.after) return; this.actors = this.actors.filter(a => !a.temp); this.after = null; Object.assign(this.p, { gear: null, hidden: false, pose: null, horse: null, pony: false, act: null, jump: false }); for (const a of this.actors) if (a !== this.p && a.was !== undefined) { a.hidden = a.was; delete a.was; } }
  // Return from a detour on the road to the scene's own ground.
  leaveRoad() {
    if (!this.after || !this.home) return;
    this.clearRoad(); this.L = this.home; this.put(this.p, this.p.at || 'a');
    this.loading = !!this.o.manual; this.emit('layout');
  }

  cleared() { this.clearing = true; }
  endPlay() {
    const m = this.mode; this.clearing = false; this.mode = null; this.emit('cleared', { k: m.k });
    const p = this.p; p.k = 0; p.act = null; p.speed = 0; p.vx = p.vz = 0; p.crouch = false; p.combat = false; p.slow = false; p.jump = false;
    if (ROAD.has(m.k)) {
      this.after = m; m.hazards = [];
      const rest = this.stack[0].steps.slice(this.stack[0].i).filter(s => s.t !== 'note');
      const back = this.home && (m.s.fall || rest.some(s => (s.t === 'do' && ['cam', 'show', 'walk', 'move'].includes(s.c)) || s.t === 'parley' || s.t === 'explore' || (s.t === 'play' && s.k !== 'rite') || (s.t === 'say' && this.actors.some(a => a.who === s.w && a.was === false && !m.mates.some(q => q.who === s.w) && m.flat))));
      if (back) {
        this.leaveRoad();
        // thrown from the pony, with the laughing rider close by
        if (m.s.fall) { p.pose = 'ground'; const o = this.actors.find(a => a.horse); if (o) { const q = this.L.open(p.x + 2.5, p.z - 2.5); this.put(o, { x: q.x, z: q.z, yaw: yawTo(q.x, q.z, p.x, p.z) }); p.yaw = yawTo(p.x, p.z, q.x, q.z); } }
      } else {
        for (const a of m.crew) if (a.role !== 'mate') a.hidden = true;
        if (m.k === 'foot') p.pose = null;
        m.mates.forEach((a, i) => {
          const yaw = p.yaw, sd = i ? -1.6 : 1.2; a.speed = 0;
          a.x = p.x + Math.sin(yaw) * 1.8 + Math.cos(yaw) * sd; a.z = p.z + Math.cos(yaw) * 1.8 - Math.sin(yaw) * sd; a.y = this.L.floorAt(a.x, a.z);
          a.yaw = yawTo(a.x, a.z, p.x, p.z);
        });
        if (m.mate) p.yaw = yawTo(p.x, p.z, m.mate.x, m.mate.z);
      }
    } else if (m.k === 'rite' || m.k === 'drill') {
      p.pose = this.saved.pose; p.gear = null;
      if (this.partner) { this.partner.pose = null; this.partner = null; }
      if (this.L.marks.rite && !this.L.wade) this.put(p, this.saved);
    } else {
      for (const a of m.crew) a.gone = true;
      this.actors = this.actors.filter(a => !a.gone); Object.assign(p, { gear: null, air: false, body: this.saved.body, fists: false });
      for (const a of this.actors) if (a !== p && a.was !== undefined) { a.hidden = a.was; delete a.was; }
      if (m.k === 'fight' || this.actors.some(a => a !== p && !a.hidden)) this.put(p, this.saved);
      if (m.s.lose) { p.pose = 'kneel'; const o = this.who(m.s.boss); if (o) o.hidden = true; }
      this.emit('cut');
    }
    // let anything still unsaid be heard before moving on
    const left = this.barks; this.barks = [];
    if (this.quick === 1 && !this.o.skipBarks) {
      if (left.length) this.push(left.map(b => ({ ...b, t: 'say' })));
      // and let the line under way finish before the next one starts or the scene ends
      const f = this.stack.at(-1), nx = f?.steps.slice(f.i).find(s => s.t !== 'note' && s.t !== 'do');
      if (this.bark && this.barkT > T.lingerMinS && (!nx || ['say', 'parley'].includes(nx.t))) { this.wait = Math.min(this.barkT, T.lingerMaxS); this.linger = true; this.lingerAt = this.t; }
    }
  }
  fail(why) { if (this.failed) return; this.failed = why; this.fails++; this.emit('fail', { why }); }
  retry() { if (!this.failed) return; this.failed = null; this.mode.retry(); this.emit('retry'); }
  // Give up on a game and carry on with the story.
  forgo() { if (!this.mode || this.mode === this.idle) return; this.failed = null; this.barks = []; this.mode.over = true; this.clearing = true; }

  finish() {
    if (this.done) return;
    this.done = true; this.emit('done');
  }
  // A rallying howl from another player.
  aid(n) { const m = this.mode; if (!m) return; if (m.rally) m.rally(n); else m.heal?.(n); this.emit('aid'); }

  // ---------------------------------------------------------------- step
  step(dt, I = NO_INPUT) {
    if (this.stopT > 0) { this.stopT -= dt; return; }
    if (this.slowT > 0) { this.slowT -= dt; dt *= T.slowMoScale; }
    this.t += dt;
    if (!this.begun) { this.begun = true; this.run(); }
    this.dark = damp(this.dark, this.darkTo, 4, dt);

    for (const a of this.actors) {
      if (a.act === 'down' && a.slow) a.actT += dt;
      if (a.to) {
        const d = dist2(a, a.to), st = (a.walkV || T.npcMps) * dt;
        if (d <= st) { a.x = a.to.x; a.z = a.to.z; a.yaw = a.to.yaw; a.to = null; a.speed = 0; }
        else { a.x += (a.to.x - a.x) / d * st; a.z += (a.to.z - a.z) / d * st; a.yaw = turn(a.yaw, yawTo(a.x, a.z, a.to.x, a.to.z), 8, dt); a.speed = a.walkV; a.y = this.L.floorAt(a.x, a.z); }
      } else if (a.face !== undefined) a.yaw = turn(a.yaw, a.face, 5, dt);
    }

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
