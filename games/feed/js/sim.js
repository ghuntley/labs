// Deterministic scene simulation: runs a scene's script and the games inside it.
// No rendering or DOM here, so the whole book can be played in tests.
import { T, FEEL, DIFFICULTY } from './tuning.js';
import { clamp, damp, turn, dist2, rng, hashStr } from './util.js';
import { buildLayout } from './sets.js';
import { yawTo } from './world.js';
import { Flight, courseLen } from './flight.js';
import { Rite, Roam, Bounce, Swarm, Sift, Dance, Resist, Maze, Chat, walk, follow } from './modes.js';
import { Feed, blankProfile } from './feed.js';
import { bodyOf } from './cast.js';

export const NO_INPUT = Object.freeze({ mx: 0, mz: 0, yaw: Math.PI, act: false, actP: false, alt: false, altP: false, use: false, useP: false, run: false, dir: -1, px: null, py: null });
export const readTime = l => Math.max(T.readMinS, l.x.length * T.readPerCharS);
export const MODES = { rite: Rite, roam: Roam, bounce: Bounce, swarm: Swarm, sift: Sift, dance: Dance, resist: Resist, maze: Maze, fly: Flight };
const SEATED = new Set(['seated', 'table', 'ground', 'lie', 'kneel', 'dance', 'toil', 'lean', 'fight', 'frozen', 'down', 'slump', 'row']);
// Events that must reach the outside world even while dialogue is being skipped.
const KEPT = new Set(['layout', 'done', 'note', 'feedState']);
const AFOOT = new Set(['roam', 'resist', 'maze', 'bounce']);
// Which fixed camera belongs to which trial.
const RITE_CAM = { bird: 1, juice: 1, kick: 1, dart: 1, wait: 1, drop: 1, spin: 1, breath: 1, erase: 1, row: 1, sign: 1, spot: 1, limbo: 1, fidget: 1, volley: 1, hoops: 1 };

export function layoutFor(scene, s, quick, dur) {
  if (s) return buildLayout('sky', { course: s.course, len: courseLen(s, quick, dur), mood: scene.mood, title: s.coop ? '' : scene.title });
  return buildLayout(scene.set, { mood: scene.mood, title: scene.title, me: scene.me, cast: scene.cast.length });
}
// Scenes that play out inside someone's head keep the feed quiet.
const feedFor = sc => sc.feed || (sc.set === 'dream' || sc.set === 'whaler' || sc.music === 'end' ? 'hush' : 'on');

export class Game {
  // o: { ch, difficulty, quick, seed, dur(line) -> seconds or 0, auto, profile, bank }
  constructor(scene, o = {}) {
    this.scene = scene; this.o = o; this.ch = o.ch || 0; this.me = scene.me || 'titus';
    this.diff = DIFFICULTY[o.difficulty] || DIFFICULTY.normal;
    this.quick = o.quick || 1; this.auto = o.auto ?? true;
    this.seed = hashStr(scene.title) + (o.seed || 0); this.r = rng(this.seed);
    this.t = 0; this.events = []; this.score = 0; this.done = false; this.failed = null; this.fails = 0; this.played = false;
    this.stats = { good: 0, perfect: 0, picks: 0, gates: 0, spots: 0, notes: 0, bought: 0, read: 0, resisted: 0 };
    this.actors = []; this.uid = 1; this.mood = this.shownMood = scene.mood; this.cam = null; this.dark = 0; this.darkTo = 0; this.float = 0; this.floatTo = 0;
    this.stack = [{ steps: scene.steps, i: 0 }]; this.top = 0;
    this.talk = null; this.choice = null; this.mode = null; this.explore = null; this.chat = null; this.wait = 0; this.waitFn = null; this.loading = false;
    this.barks = []; this.bark = null; this.barkT = 0; this.stopT = 0; this.slowT = 0; this.notes = []; this.log = [];
    this.feed = new Feed(this, o.profile || blankProfile(), o.bank || {}, feedFor(scene));

    const first = scene.steps.find(s => s.t === 'play');
    this.aloft = scene.set === 'sky' && first?.k === 'fly';
    this.L = layoutFor(scene, this.aloft ? first : null, this.quick, l => this.dur(l));
    this.home = this.aloft ? null : this.L;
    const L = this.L;
    this.p = this.actor(this.me, L.marks.a, { me: true, at: 'a' });
    const ring = L.ring && scene.cast.some(c => c.pose === 'ground');
    for (const c of scene.cast) {
      const a = c.w === this.me ? this.p : this.actor(c.w, L.marks.b, {});
      a.pose = c.pose || null; a.hidden = !!c.hide; a.at = c.at;
      this.put(a, this.seatFor(c.at, a.pose));
      if (c.w === this.me) this.placed = true;
    }
    if (ring) { this.p.pose = 'ground'; this.put(this.p, L.ring.a); }
    if (L.id === 'whaler') { this.p.pose = 'row'; this.put(this.p, L.seats.a); }
    if (L.id === 'car' && !this.placed) { this.p.pose = 'seated'; this.put(this.p, L.seats.a); }
    if (L.alone && !scene.cast.length) this.p.hidden = true;
    if (!this.placed && scene.steps.find(s => ['explore', 'chat', 'play', 'say'].includes(s.t))?.t === 'explore') this.put(this.p, 'start');
    if (this.aloft) { this.enter(first); this.pre = first; }
  }
  seatFor(at, pose) {
    const L = this.L;
    return (pose === 'table' && (L.table?.[at] || L.seats[at])) || (pose === 'seated' && (L.seats[at] || L.table?.[at])) || (pose === 'ground' && L.ring?.[at]) || L.marks[at] || L.marks.b;
  }

  get hurt() { return this.diff.hurt * (FEEL.adaptive ? Math.max(0.6, 1 - this.fails * 0.15) : 1); }
  get win() { return this.diff.win * (FEEL.adaptive ? 1 + Math.min(0.4, this.fails * 0.1) : 1); }
  get wind() { return this.diff.wind; }
  get live() { return this.mode && this.mode !== this.idle ? this.mode : null; }
  emit(type, d = {}) { if (!this.skipping || KEPT.has(type)) this.events.push({ type, ...d }); }
  add(n, why) { n = Math.round(n); this.score = Math.min(T.maxScore, this.score + n); if (why) this.emit('score', { n, why }); }
  stop(ms) { if (FEEL.hitStop) this.stopT = ms / 1000; }
  slow(s) { if (FEEL.slowMo) this.slowT = s; }
  actor(who, m, extra) {
    const a = { id: this.uid++, who, x: m.x, z: m.z, y: m.y ?? this.L.floorAt(m.x, m.z), yaw: m.yaw || 0, vx: 0, vz: 0, speed: 0, pose: null, k: 0, ...extra };
    this.actors.push(a); return a;
  }
  who(w) { return this.actors.find(a => a.who === w && !a.gone); }
  put(a, mark) { const m = typeof mark === 'string' ? this.L.marks[mark] : mark; if (!m) return; Object.assign(a, { x: m.x, y: m.y ?? this.L.floorAt(m.x, m.z), z: m.z, yaw: m.yaw ?? a.yaw, vx: 0, vz: 0, speed: 0, to: null, path: null }); if (typeof mark === 'string') a.at = mark; }
  confine(a) {
    const b = this.L.bounds; this.L.collide(a, T.bodyRadiusM);
    a.x = clamp(a.x, b.x0, b.x1); a.z = clamp(a.z, b.z0, b.z1);
  }
  get kind() { return this.failed ? 'failed' : this.done ? 'done' : this.choice ? 'choice' : this.talk ? 'talk' : this.loading || this.wait > 0 || this.waitFn ? 'wait' : this.mode ? this.mode.k : this.explore ? 'explore' : 'wait'; }
  get goal() { return this.mode?.s.goal || this.explore?.s.goal || this.chat?.s.goal || ''; }
  get progress() {
    if (this.done) return 1;
    const W = this.weights ||= this.scene.steps.map(s => (s.t === 'play' ? (s.k === 'rite' ? 6 : 15) : s.t === 'explore' || s.t === 'chat' ? 10 : s.t === 'say' ? 1 : 0));
    const sub = this.mode ? this.mode.progress : this.explore ? this.exploreProgress : this.chat ? this.chat.progress : 0;
    let all = 0, got = 0;
    W.forEach((w, i) => { all += w; got += i < this.top - 1 ? w : i === this.top - 1 ? w * sub : 0; });
    return clamp(got / (all || 1), 0, 1);
  }
  dur(l) { return (this.o.dur && this.o.dur(l)) || readTime(l); }
  clearInput() { if (this.mode) this.mode.buf = 0; }

  // ---------------------------------------------------------------- script
  run() {
    let guard = 0;
    while (!this.done && !this.talk && !this.choice && !this.loading && this.wait <= 0 && !this.waitFn && !this.live && guard++ < 200) {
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
      case 'explore': this.startExplore(s); break;
      case 'chat': this.startChat(s); break;
      case 'play': this.startPlay(s); break;
    }
  }
  speakerOf(l) {
    if (!l || l.n) return null;
    const w = bodyOf(l), a = w && this.who(w);
    return a && !a.hidden ? a : null;
  }
  say(l) {
    this.talk = { l, t: 0, dur: this.dur(l) };
    // someone chatting silently in the same room is still worth looking at
    const a = l.fx === 'feed' || l.fx === 'mem' ? null : this.speakerOf(l);
    this.speaker = a; this.emit('line', { l });
  }
  advance() {
    if (!this.talk) return;
    this.talk = null; this.speaker = null; this.emit('hush');
    if (this.cam && this.cam.lines !== undefined && --this.cam.lines <= 0) this.cam = null;
    this.run();
  }
  cut() { if (!this.linger || this.wait <= 0) return false; this.linger = false; this.wait = 0; this.bark = null; this.emit('barkEnd'); this.emit('hush'); this.run(); return true; }
  skipTalk() {
    let n = 0; this.cut();
    const was = this.live, walked = this.explore, chatted = this.chat;
    this.skipping = true;
    while (this.talk && n++ < 200) { this.advance(); while (this.wait > 0 || (this.waitFn && this.settle())) { this.wait = 0; this.waitFn = null; this.run(); } }
    this.skipping = false;
    if (this.mood !== this.shownMood) this.setMood(this.mood);
    this.emit('cut');
    if (this.talk) this.emit('line', { l: this.talk.l });
    if (this.chat && this.chat !== chatted) this.emit('chat', { P: this.chat });
    if (this.choice) this.emit('choice');
    if (this.live && this.live !== was) this.emit('play', { m: this.live });
    else if (this.explore && this.explore !== walked && !this.talk) this.emit('explore');
  }
  settle() { for (const a of this.actors) if (a.to) this.put(a, a.to); return true; }

  setMood(m) { this.mood = m; if (!this.skipping) this.shownMood = m; this.emit('mood', { m }); }
  cue(c, a) {
    const who = a[0] && this.who(a[0]);
    switch (c) {
      case 'cam': this.cam = { k: a[0], lines: +a[1] || (a[0] === 'reveal' ? 2 : 1) }; this.emit('cam', { k: a[0] }); break;
      case 'sfx':
        this.emit('sfx', { n: a[0] });
        if (a[0] === 'off') { this.feed.set('off'); this.wait = 0.8; }
        if (a[0] === 'zap' || a[0] === 'glitch' || a[0] === 'erase') this.wait = 0.6;
        if (a[0] === 'thud' && this.L.id === 'club') { const h = this.who('hacker'); if (h) { h.pose = 'down'; h.gear = null; for (const [w, s] of [['cop', 1], ['cop2', -1]]) { const k = this.who(w); if (k) this.put(k, { x: h.x + s * 1.1, z: h.z + 0.4, yaw: yawTo(h.x + s * 1.1, h.z + 0.4, h.x, h.z) }); } } }
        if (a[0] === 'hush') for (const k of this.actors) if (k.pose === 'dance') k.pose = null;
        break;
      case 'mood': this.setMood(a[0]); break;
      case 'feed': this.feed.set(a[0]); break;
      case 'float': this.floatTo = a[0] === 'on' ? 1 : 0; this.emit('float', { on: !!this.floatTo }); break;
      case 'show': if (who) { who.hidden = false; this.emit('show', { a: who }); } break;
      case 'hide': if (who) who.hidden = true; break;
      case 'move': if (who) { who.at = a[1]; this.put(who, this.seatFor(a[1], who.pose)); if (who.pose === 'seated' && !this.placed) { this.p.pose = 'seated'; this.put(this.p, this.seatFor('a', 'seated')); } this.emit('cut'); } break;
      case 'walk': if (who) {
        const m = this.L.marks[a[1]]; who.hidden = false; who.to = { x: m.x, z: m.z, yaw: yawTo(m.x, m.z, this.p.x, this.p.z) }; who.at = a[1]; who.walkV = Math.max(T.npcMps, dist2(who, m) / 4);
        for (const k of this.actors) if (k !== who && !SEATED.has(k.pose)) k.face = yawTo(k.x, k.z, m.x, m.z);
        this.waitFn = () => !who.to;
      } break;
      case 'pose': if (who) { who.pose = a[1]; who.face = undefined; if (a[1] === 'down') { this.wait = 0.8; if (who !== this.p && dist2(who, this.p) < 5 && !SEATED.has(this.p.pose)) { this.p.pose = 'kneel'; } } } break;
      case 'fade': this.darkTo = 1; this.slowFade = a[0] === 'slow'; this.wait = this.slowFade ? 3 : 1.4; this.emit('fade'); break;
    }
    if (this.skipping) { this.wait = 0; this.float = this.floatTo; if (who?.to) { this.put(who, who.to); this.waitFn = null; } }
  }

  // ---------------------------------------------------------------- bookmarks
  bookmark() {
    if (!this.begun || this.done) return null;
    const b = { top: this.top, log: this.log.slice(), score: this.score, stats: { ...this.stats }, k: this.talk ? 'talk' : 'act' };
    const m = this.live;
    if (m?.k === 'fly' && m.d > 100 && this.stack.length === 1) b.fly = Math.floor(m.d);
    if (this.explore && !this.mode) b.pos = [+this.p.x.toFixed(2), +this.p.z.toFixed(2), +this.p.yaw.toFixed(2)];
    return b;
  }
  // Replay the script up to a bookmark, settling every game along the way.
  restore(b) {
    if (!b || !Number.isInteger(b.top) || b.top < 1 || b.top > this.scene.steps.length || !Array.isArray(b.log)) return false;
    const manual = this.o.manual, log = b.log.slice(0, 200);
    this.o.manual = false; this.o.skipBarks = true; this.skipping = true;
    this.begun = true; this.run();
    for (let n = 0; n < 2000; n++) {
      const there = this.top >= b.top && !log.length;
      if (this.wait > 0 || this.waitFn) { this.wait = 0; this.settle(); this.waitFn = null; this.run(); continue; }
      if (this.talk) { if (there && (b.k !== 'act' || this.stack.length === 1)) break; this.advance(); continue; }
      if (this.choice) {
        if (there) break;
        const e = log[0]?.[0] === 'c' ? log.shift() : null;
        this.choose(e && this.choice.opts.some(o => o.i === e[1]) ? e[1] : (this.choice.opts.find(o => o.g > 0) || this.choice.opts[0]).i);
        continue;
      }
      if (this.live) { if (there) break; this.barks = []; this.mode.over = true; this.endPlay(); this.run(); continue; }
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
    this.dark = this.darkTo; this.float = this.floatTo; this.shownMood = this.mood;
    const m = this.live;
    if (m?.k === 'fly' && Number.isFinite(b.fly)) { m.join(b.fly); this.barks = this.barks.filter(x => x.at > m.progress); }
    if (this.explore && !this.talk && !m && Array.isArray(b.pos) && b.pos.every(Number.isFinite)) { const q = this.L.open(b.pos[0], b.pos[1]); this.put(this.p, { x: q.x, z: q.z, yaw: b.pos[2] || 0 }); this.gather(); }
    if (this.talk) this.emit('line', { l: this.talk.l });
    if (this.chat) this.emit('chat', { P: this.chat });
    if (this.choice) this.emit('choice');
    if (m) this.emit('play', { m });
    else if (this.explore && !this.talk) this.emit('explore');
    return true;
  }

  // ---------------------------------------------------------------- explore
  startExplore(s) {
    this.played = true; this.cam = null; this.darkTo = 0;
    const spots = s.spots.map((sp, i) => {
      const m = this.L.marks[sp.at] || this.L.marks['s' + (i + 1)], npc = sp.who ? this.who(sp.who) : null;
      return { i, sp, x: npc ? npc.x : m.x, y: npc ? npc.y : m.y, z: npc ? npc.z : m.z, npc, done: false, label: sp.label, opt: !!sp.opt, last: !!sp.last };
    });
    this.explore = { s, spots, t: 0, mates: [] };
    const p = this.p; p.pose = null; p.hidden = false;
    if (!this.placed && !this.walked) this.put(p, 'start');
    this.walked = true;
    if (s.follow) {
      // the companion comes along, and so does the rest of the crew
      const lead = this.who(s.follow);
      this.explore.mates = this.actors.filter(a => a !== p && !a.hidden && !SEATED.has(a.pose) && (a === lead || this.L.id === 'strip')).sort((a, b) => (b === lead) - (a === lead));
    }
    this.stack.push({ steps: [], i: 0, hold: true });
    this.emit('explore');
  }
  gather() {
    const p = this.p;
    (this.explore?.mates || []).forEach((a, i) => {
      const ang = p.yaw + Math.PI + (i % 2 ? 1 : -1) * (1.1 + (i >> 1) * 0.5), d = 1.4 + (i >> 1) * 0.8, o = this.L.open(p.x + Math.sin(ang) * d, p.z + Math.cos(ang) * d);
      if (dist2(a, p) > 4 || this.skipping) this.put(a, { x: o.x, z: o.z });
      a.speed = 0; a.yaw = yawTo(a.x, a.z, p.x, p.z);
    });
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
    this.gather();
    for (const a of this.explore.mates) { a.speed = 0; a.yaw = yawTo(a.x, a.z, p.x, p.z); }
    if (sp.npc && !SEATED.has(sp.npc.pose)) sp.npc.face = yawTo(sp.npc.x, sp.npc.z, p.x, p.z);
    this.stats.spots++; this.add(sp.opt ? T.scoreOpt : T.scoreSpot, sp.opt ? 'Curiosity rewarded' : null);
    if (sp.opt && !this.skipping) this.feed.bump('aware', T.spotAware);
    this.emit('visit', { sp }); this.focus = sp;
    this.push(sp.sp.steps, () => {
      this.focus = null; if (sp.npc) sp.npc.face = undefined;
      const e = this.explore;
      if (sp.last || e.spots.every(s => s.done) || (!e.spots.some(s => s.last) && e.spots.every(s => s.done || s.opt) && e.spots.some(s => !s.opt))) { this.explore = null; this.stack.pop(); this.emit('explored'); }
    });
    this.run();
  }

  // ---------------------------------------------------------------- conversation
  startChat(s) {
    this.played = true; this.cam = null;
    const P = this.chat = new Chat(this, s);
    const other = this.who(s.with), me = this.p;
    if (other) {
      other.hidden = false;
      if (!SEATED.has(me.pose) && dist2(me, other) > 5) { const m = this.L.marks.a; if (dist2(m, other) < 5) this.put(me, 'a'); }
      if (!SEATED.has(me.pose)) me.yaw = yawTo(me.x, me.z, other.x, other.z);
      if (!SEATED.has(other.pose)) other.face = yawTo(other.x, other.z, me.x, me.z);
    }
    this.emit('chat', { P });
    this.nextRound();
  }
  nextRound() {
    const P = this.chat;
    if (P.advance()) {
      this.push([P.round.q], () => { this.choice = { k: 'chat', q: P.round.q, opts: P.order().map(i => ({ i, ...P.round.o[i] })) }; this.speaker = null; this.emit('choice'); });
      return;
    }
    if (P.need && P.score >= P.need) this.add(T.scoreChat, 'You got through');
    this.emit('chatEnd', { won: P.score >= P.need });
    const o = this.who(P.s.with); if (o) o.face = undefined; this.chat = null;
  }
  choose(i) {
    const P = this.chat; if (!this.choice || !P.round?.o[i]) return;
    this.log.push(['c', i]);
    const lines = P.choose(i);
    this.choice = null; this.emit('chosen');
    this.push(lines, () => this.nextRound());
    this.run();
  }

  // ---------------------------------------------------------------- games
  enter(s) {
    const C = MODES[s.k] || Rite;
    this.saved = new Map(this.actors.map(a => [a, { pose: a.pose, x: a.x, y: a.y, z: a.z, yaw: a.yaw, hidden: a.hidden }]));
    if (s.k === 'fly' || s.k === 'roam' || s.k === 'maze') for (const a of this.actors) if (a !== this.p) a.hidden = true;
    this.barks = (s.barks || []).map(b => ({ ...b }));
    this.mode = new C(this, s); this.idle = this.mode;
    if (s.k === 'rite') this.mode.cam = RITE_CAM[s.skin] ? this.L.cams.rite : null;
    if (s.k === 'swarm' || s.k === 'sift') this.mode.cam = (s.k === 'swarm' && this.L.cams.swarm) || this.L.cams.wide || null;
  }
  startPlay(s) {
    this.played = true; this.cam = null; this.darkTo = 0; this.fails = 0;
    const go = () => { this.idle = null; this.emit('play', { m: this.mode }); };
    if (this.pre === s) { this.pre = null; go(); return; }
    if (s.k === 'fly') {
      this.L = layoutFor(this.scene, s, this.quick, l => this.dur(l)); this.enter(s);
      this.loading = !!this.o.manual; this.emit('layout');
      if (this.loading) this.afterLoad = go; else go();
      return;
    }
    this.enter(s); go();
  }
  loaded() { this.loading = false; const f = this.afterLoad; this.afterLoad = null; f?.(); this.run(); }
  cleared() { this.clearing = true; }
  endPlay() {
    const m = this.mode; this.clearing = false; this.mode = null; this.emit('cleared', { k: m.k });
    m.end?.(); this.feed.rate = 1;
    const p = this.p; p.k = 0; p.speed = 0; p.vx = p.vz = 0;
    if (m.k === 'fly') { this.after = m; m.obs = []; m.gates = []; m.ads = []; m.rivals = null; }
    else {
      this.actors = this.actors.filter(a => !a.temp);
      for (const [a, was] of this.saved) {
        a.speed = 0; a.path = null; a.vx = a.vz = 0;
        if (a === m.keep) continue;
        if (m.skin === 'follow' && (a === p || a === m.lead)) { this.put(a, a === p ? 'a' : 'b'); a.pose = null; continue; }
        if (m.k === 'rite' && !m.staged) { a.k = 0; continue; }
        Object.assign(a, was);
      }
      if (AFOOT.has(m.k) || m.staged) this.emit('cut');
    }
    const left = this.barks; this.barks = [];
    if (this.quick === 1 && !this.o.skipBarks) {
      if (left.length) this.push(left.map(b => ({ ...b, t: 'say' })));
      const f = this.stack.at(-1), nx = f?.steps[f.i];
      if (this.bark && this.barkT > 0.6 && (left.length || ['say', 'chat', 'do'].includes(nx?.t) || !nx)) { this.wait = Math.min(this.barkT, 10); this.linger = true; }
    }
  }
  fail(why) { if (this.failed) return; this.failed = why; this.fails++; this.emit('fail', { why }); }
  retry() { if (!this.failed) return; this.failed = null; this.mode.retry(); this.emit('retry'); }
  forgo() { if (!this.live) return; this.failed = null; this.barks = []; this.mode.over = true; this.clearing = true; }
  finish() { if (this.done) return; this.done = true; this.feed.cards = []; this.emit('done'); }
  // A boost from someone else online.
  aid(n) { this.feed.bump('hype', n * 0.5); this.feed.bump('credit', n); this.feed.noise = 0; this.live?.heal(n); this.emit('aid'); }

  // ---------------------------------------------------------------- step
  step(dt, I = NO_INPUT) {
    if (this.stopT > 0) { this.stopT -= dt; return; }
    if (this.slowT > 0) { this.slowT -= dt; dt *= T.slowMoScale; }
    this.t += dt;
    if (!this.begun) { this.begun = true; this.run(); }
    this.dark = damp(this.dark, this.darkTo, this.slowFade ? 1 : 4, dt);
    this.float = damp(this.float, this.floatTo, 1.2, dt);
    for (const a of this.actors) {
      if (a.to) {
        const d = dist2(a, a.to), st = (a.walkV || T.npcMps) * dt;
        if (d <= st) { a.x = a.to.x; a.z = a.to.z; a.yaw = a.to.yaw; a.to = null; a.speed = 0; }
        else { a.x += (a.to.x - a.x) / d * st; a.z += (a.to.z - a.z) / d * st; a.yaw = turn(a.yaw, yawTo(a.x, a.z, a.to.x, a.to.z), 8, dt); a.speed = a.walkV; a.y = this.L.floorAt(a.x, a.z); }
      } else if (a.face !== undefined) a.yaw = turn(a.yaw, a.face, 5, dt);
    }
    if (this.bark) { this.barkT -= dt; if (this.barkT <= 0) { this.bark = null; this.barkGap = T.barkGapS; this.emit('barkEnd'); } }
    else if (this.barkGap > 0) this.barkGap -= dt;
    else if (this.live && this.barks.length && this.mode.progress >= this.barks[0].at) {
      this.bark = this.barks.shift(); this.barkT = this.quick > 1 ? 0.2 : this.dur(this.bark); this.emit('bark', { l: this.bark });
    }
    if (this.done || this.failed || this.loading) return;
    const m = this.live;
    this.feed.step(dt, !this.talk && !this.choice && (m ? m.k !== 'rite' && m.k !== 'sift' : !!this.explore));
    if (this.talk) {
      this.talk.t += dt;
      if (this.auto && this.talk.t > this.talk.dur + T.gapS && !this.o.hold?.(this.talk.l)) this.advance();
      return;
    }
    if (this.choice) return;
    if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) { this.linger = false; this.run(); } return; }
    if (this.waitFn) { if (this.waitFn()) { this.waitFn = null; this.run(); } return; }
    if (m) {
      if (!this.clearing) m.step(dt, I);
      if (this.clearing) { this.endPlay(); this.run(); }
      return;
    }
    if (this.explore) {
      const e = this.explore, p = this.p; e.t += dt;
      const sp = this.L.indoor ? T.indoorMps * (I.run ? 1.4 : 1) : I.run ? T.runMps : T.walkMps;
      walk(this, p, dt, I.mx, I.mz, I.yaw, sp);
      e.mates.forEach((a, i) => {
        const gap = T.followGapM + i * 0.5, d = dist2(a, p);
        if (d > gap + (a.speed ? 0 : 1)) follow(this, a, p, clamp(d * 1.2, 1.8, 6.5), dt, gap);
        else a.speed = 0;
      });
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
