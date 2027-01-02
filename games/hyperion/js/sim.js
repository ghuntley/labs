// Deterministic scene simulation. No rendering or DOM here, so every scene can be played in tests.
import { T, FEEL, DIFFICULTY } from './tuning.js';
import { clamp, lerp, damp, approach, wrap, turn, dist2, rng, hashStr, smooth } from './util.js';
import { buildLayout } from './places.js';
import { CAST, same } from './cast.js';
import { SONGS } from './songs.js';

export const FIGHTS = new Set(['combat', 'brawl', 'duel', 'survive']);
const MELEE = { fists: ['jab', 'cross', 'kick'], medieval: ['slash', 'slash2', 'heavy'], chrome: ['slash', 'slash2', 'kick3'] };
const FOE_MOVES = { fists: ['cross', 'hook', 'kick2'], medieval: ['slash', 'slash2', 'heavy'], chrome: ['cross', 'hook', 'bash'] };

// Group a scene's beats into stops: each required beat opens a stop and carries what follows.
export function groupStops(beats) {
  const groups = []; let lead = [];
  for (const b of beats) {
    if (b.k) { groups.push([...lead, b]); lead = []; }
    else if (groups.length) groups[groups.length - 1].push(b);
    else lead.push(b);
  }
  if (!groups.length) groups.push(lead);
  return groups;
}
export const stopHead = g => g.find(b => b.k) || g.find(b => b.p);

export const NO_INPUT = Object.freeze({ mx: 0, mz: 0, yaw: Math.PI, act: false, actP: false, altP: false, dodgeP: false, sprint: false, useP: false, lane: -1, specialP: false });

export class Game {
  constructor(scene, o = {}) {
    this.scene = scene; this.o = scene.o; this.mode = scene.mode;
    this.L = o.layout || buildLayout(scene.env, scene.o, scene.mode);
    this.diff = DIFFICULTY[o.difficulty] || DIFFICULTY.normal;
    this.fails = o.fails || 0;
    this.ease = FEEL.adaptive ? Math.max(0.7, 1 - this.fails * 0.1) : 1;
    this.quick = o.quick || 1;
    this.r = rng(hashStr(scene.id) + (o.seed || 0));
    this.t = 0; this.events = []; this.score = 0; this.done = false; this.failed = null; this.endT = 0;
    this.stopT = 0; this.slowT = 0; this.stats = { kills: 0, perfect: 0, lore: 0, hits: 0, rings: 0, quiz: 0 };
    this.talk = null; this.barks = []; this.bark = null; this.barkT = 0;
    this.actors = []; this.foes = []; this.allies = []; this.bolts = []; this.hazards = []; this.pickups = []; this.stops = [];
    this.uid = 1; this.idleT = 0; this.progress = 0; this.buffer = null; this.rallyCd = 0;
    const s = this.L.spawn;
    this.p = { x: s.x, y: this.L.ground(s.x, s.z), z: s.z, vx: 0, vz: 0, yaw: s.yaw, speed: 0, hp: T.playerHp, maxHp: T.playerHp, act: null, actT: 0, key: 0, inv: 0, combo: 0, comboT: 0, cd: 0, rollCd: 0, heat: 0, over: 0, hurtT: 9, shift: 0, shiftCd: 0, sinceRoll: 9 };
    this.beats = scene.beats;
    // spoken(beat) gives the length in seconds of its recording; with it every line is heard in full
    this.spoken = o.spoken || null; this.holdBark = false; this.intro = o.intro !== false;
    this.init();
    if (o.resume) this.restore(o.resume);
  }

  // ------------------------------------------------------------------ autosave
  // Where the player has got to inside this scene, small enough to keep in local storage.
  snapshot() {
    if (this.done) return null;
    const s = { id: this.scene.id, score: this.score, stats: { ...this.stats }, at: +this.progress.toFixed(3) };
    const k = this.talk, p = this.p, r = v => Math.round(v * 100) / 100;
    if (k) s.line = this.beats.indexOf(this.line);
    if (this.stops.length) {
      s.stops = this.stops.filter(x => x.done).map(x => x.i);
      s.got = this.pickups.flatMap((x, i) => (x.got ? [i] : []));
      s.pos = [r(p.x), r(p.z), r(p.yaw)];
      if (k?.at) s.stop = k.at.i;
    } else if (this.script) {
      if (this.closed) s.closed = true;
      else if (k) return { id: s.id, score: 0, stats: {}, at: 0 };
      else if (this.mode === 'trek') { s.pos = [r(p.x), r(p.z), r(p.yaw)]; s.got = this.pickups.flatMap((x, i) => (x.got ? [i] : [])); }
      else if (this.mode === 'flight') s.dist = r(Math.min(this.dist, this.len));
      else if (this.fighting && this.mode !== 'survive') {
        s.wave = Math.max(0, this.alive.length ? this.wave : this.wave + 1);
        if (s.wave >= this.waves.length) s.wave = this.waves.length - 1;
        s.stats.kills = this.waves.slice(0, s.wave).reduce((n, w) => n + w.length, 0);
        s.at = +(s.stats.kills / this.total).toFixed(3);
      } else return { id: s.id, score: 0, stats: {}, at: 0 };
    }
    return s;
  }
  restore(s) {
    const p = this.p, num = (v, max = T.maxScore) => (Number.isFinite(v) ? clamp(v, 0, max) : 0), list = v => (Array.isArray(v) ? v : []);
    const put = () => {
      const [x, z, yaw] = list(s.pos); if (![x, z, yaw].every(Number.isFinite)) return false;
      const q = this.L.confine({ x, z }, T.bodyRadiusM); Object.assign(p, { x: q.x, z: q.z, y: this.L.ground(q.x, q.z), yaw }); return true;
    };
    const seek = () => {
      const k = this.talk, i = k?.beats.findIndex(b => this.beats.indexOf(b) === s.line);
      if (!(i > k?.i)) return;
      for (let j = k.i; j < i; j++) if (k.beats[j].p) this.emit('lore', { b: k.beats[j] });
      this.events = this.events.filter(e => e.type !== 'line');
      k.i = i - 1; k.reply = k.beats[i - 1].q ? "-" : null; this.advance();
    };
    const take = () => { for (const i of list(s.got)) if (this.pickups[i]) this.pickups[i].got = true; };
    const keep = () => { this.score = Math.floor(num(s.score)); for (const n in this.stats) this.stats[n] = Math.floor(num(s.stats?.[n], 1000)); };
    if (this.mode === 'talk') { keep(); seek(); return; }
    if (this.stops.length) {
      keep(); take(); put();
      for (const i of list(s.stops)) { const st = this.stops[i]; if (st && !st.done && this.stops.filter(x => !x.done).length > 1) { for (const b of st.beats) if (b.p) this.emit('lore', { b }); this.leave(st); } }
      const st = this.stops[s.stop];
      if (st && this.open(st)) { this.visit(st); seek(); }
      this.events = this.events.filter(e => e.type !== 'visit');
      return;
    }
    if (!this.script) return;
    const begin = () => { if (this.talk) { for (const b of this.talk.beats) this.emit('lore', { b }); this.talk = null; this.events = this.events.filter(e => e.type !== 'line'); } };
    const skipTold = () => {
      const n = this.script.length, due = Math.min(n, Math.floor(this.progress * n));
      for (; this.told < due; this.told++) this.emit('lore', { b: this.script[this.told] });
    };
    if (s.closed) {
      begin(); keep(); this.told = this.script.length; this.closed = true; this.settle();
      if (this.mode === 'flight') { this.dist = this.len; this.place(); }
      const c = this.choices || []; this.choices = null;
      if (c.some(b => this.beats.indexOf(b) === s.line)) { this.openTalk(c, () => this.finish()); seek(); }
      else this.finish();
    } else if (this.mode === 'trek' && s.pos) {
      begin(); keep(); take();
      if (!put()) return;
      this.progress = this.along; skipTold();
      this.allies.forEach((a, i) => { a.z = p.z + 1.5 + i * 0.4; a.x = this.L.path.x(a.z) + (i % 2 ? 1 : -1); a.y = this.L.ground(a.x, a.z); });
      if (this.quarry) { const q = this.quarry; q.z = Math.max(-this.len, p.z - T.chaseGapM); q.x = this.L.path.x(q.z); q.y = this.L.ground(q.x, q.z); }
    } else if (this.mode === 'flight' && s.dist > 0) {
      begin(); keep(); this.dist = num(s.dist, this.len * 0.95); this.speed = this.cruise; this.progress = this.dist / this.len; this.place(); skipTold();
      for (const g of this.rings) if (g.d <= this.dist) g.missed = true;
      for (const o of this.rocks) if (o.d < this.dist + this.cruise) o.hit = true;
    } else if (this.fighting && s.wave > 0 && s.wave < this.waves.length) {
      begin(); keep(); this.wave = Math.floor(s.wave) - 1; this.spawned = this.stats.kills; this.progress = this.spawned / this.total; skipTold();
    }
  }

  emit(type, d = {}) { this.events.push({ type, ...d }); }
  add(n, why) { this.score = Math.min(T.maxScore, this.score + Math.round(n)); if (why) this.emit('score', { n, why }); }
  get fighting() { return FIGHTS.has(this.mode); }
  get arms() { return this.o.arms || (this.mode === 'survive' ? 'rifle' : 'fists'); }

  actor(who, x, z, extra = {}) {
    const a = { id: this.uid++, who, x, z, y: this.L.ground(x, z), yaw: 0, speed: 0, vx: 0, vz: 0, act: null, actT: 0, key: 0, ...extra };
    this.actors.push(a); return a;
  }

  // ------------------------------------------------------------------ setup
  init() {
    const { L, o, mode, p } = this;
    const spoken = this.beats.filter(b => b.p);
    if (mode === 'explore' || mode === 'investigate') {
      const groups = groupStops(this.beats), pts = L.stopsFor(groups.length);
      // spread over the authored stops when there are fewer groups
      const pick = i => (groups.length < L.stops.length && groups.length > 1 ? L.stops[Math.round(i * (L.stops.length - 1) / (groups.length - 1))] : pts[i]);
      const cast = (o.cast || []).filter(c => CAST[c]?.body);
      const guide = o.follow?.[0];
      groups.forEach((g, i) => {
        const at = L.confine({ ...pick(i) }, 0.8), head = stopHead(g);
        const st = { i, x: at.x, z: at.z, y: L.ground(at.x, at.z), beats: g, head, done: false, npc: null };
        const sp = [head, ...g].map(b => b.s).find(s => s && !same(s, this.scene.who) && cast.includes(s));
        if (guide) st.guided = true; else if (sp) st.who = sp;
        this.stops.push(st);
      });
      // one body per named person: they appear at their next stop
      this.people = new Map();
      for (const st of this.stops) if (st.who && !this.people.has(st.who)) this.people.set(st.who, this.placeNpc(st));
      if (guide) { this.guide = this.actor(guide, p.x + 1.5, p.z - 2.5, { role: 'guide' }); }
      const idle = cast.filter(c => !this.people.has(c) && c !== guide);
      idle.forEach((c, i) => {
        const st = this.stops[(i * 2 + 1) % this.stops.length], a = i * 2.1;
        const q = L.confine({ x: st.x + Math.cos(a) * 2.6, z: st.z + Math.sin(a) * 2.6 }, 0.6);
        const n = this.actor(c, q.x, q.z, { role: 'idle' }); n.yaw = Math.atan2(st.x - q.x, st.z - q.z);
      });
      // optional memories tucked off the main line
      const n = clamp(Math.round(spoken.length / 3), 2, 4);
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < 30; k++) {
          const st = this.stops[(i * 3 + 1) % this.stops.length], a = this.r() * 6.28, d = this.r.range(4, 9);
          const q = L.confine({ x: st.x + Math.cos(a) * d, z: st.z + Math.sin(a) * d }, 1);
          if (L.blocked(q.x, q.z, 0.6) || this.stops.some(s => dist2(s, q) < 3) || this.pickups.some(s => dist2(s, q) < 4)) continue;
          this.pickups.push({ id: this.uid++, x: q.x, z: q.z, y: L.ground(q.x, q.z) + 1.1, kind: 'lore' }); break;
        }
      }
      if (o.shrike && L.shrikeAt) this.shrike = this.actor('shrike', L.shrikeAt.x, L.shrikeAt.z, { role: 'shrike', hidden: true });
      return;
    }
    if (mode === 'talk') {
      const st = L.stage || { x: p.x, z: p.z, r: 2.5 }, cast = (o.cast || []).filter(c => CAST[c]?.body);
      const all = [this.scene.who, ...cast], n = all.length, R = st.r || 2.5;
      all.forEach((c, i) => {
        // the player stands nearest the default camera; others arc around the far side
        let a, x, z;
        if (n === 1) { x = st.x; z = st.z; }
        else if (n === 2) { x = st.x + (i ? 1 : -1) * R * 0.6; z = st.z + (i ? -0.4 : 0.4); }
        else { a = Math.PI / 2 + (i / n) * Math.PI * 2; x = st.x + Math.cos(a) * R * (st.oval ? 0.75 : 1); z = st.z + Math.sin(a) * R * (st.oval || 1); }
        const q = L.confine({ x, z }, 0.4);
        const yaw = n === 1 ? Math.PI : Math.atan2(st.x - q.x, st.z - q.z);
        if (i === 0) Object.assign(p, { x: q.x, z: q.z, y: L.ground(q.x, q.z), yaw });
        else this.actor(c, q.x, q.z, { role: 'talk', yaw });
      });
      if (o.shrike && L.shrikeAt) this.shrike = this.actor('shrike', L.shrikeAt.x, L.shrikeAt.z, { role: 'shrike', hidden: true });
      this.center = { x: st.x, z: st.z, y: L.ground(st.x, st.z), r: R };
      this.openTalk(this.beats, () => this.finish());
      return;
    }
    // action scenes narrate as you go
    this.script = spoken.filter(b => b.t); this.told = 0;
    this.choices = this.beats.filter(b => b.q);
    let before = [];
    if (this.spoken) {
      const n = this.script.length, a = Math.min(n, o.after || 0), b = Math.min(n - a, o.before || 0);
      before = this.script.slice(0, b); this.choices = [...this.script.slice(n - a), ...this.choices]; this.script = this.script.slice(b, n - a);
      this.spokenS = this.script.reduce((s, x) => s + this.sayS(x), 0);
      this.barkT = T.voiceBarkLeadS;
    }
    if (this.fighting) this.initFight();
    else if (mode === 'trek' || mode === 'stealth') this.initTrek();
    else if (mode === 'flight') this.initFlight();
    else if (mode === 'rhythm') this.initRhythm();
    if (before.length) { if (this.intro) this.openTalk(before, () => this.emit('begin')); else for (const b of before) this.emit('lore', { b }); }
  }
  sayS(b) { return (this.spoken?.(b) || Math.max(T.barkMinS, b.t.length * T.barkPerCharS)) + T.voiceBarkGapS; }

  placeNpc(st) {
    const a = this.actor(st.who, st.x, st.z, { role: 'npc' });
    a.yaw = Math.atan2(this.p.x - a.x, this.p.z - a.z); st.npc = a; return a;
  }

  // ------------------------------------------------------------------ dialogue
  openTalk(beats, then, at = null) {
    this.talk = { beats, i: -1, then, at, reply: null, wrong: [], t: 0 };
    this.buffer = null; this.p.vx = this.p.vz = 0; this.p.speed = 0;
    this.advance();
  }
  get line() { return this.talk ? this.talk.beats[this.talk.i] : null; }
  advance() {
    const k = this.talk; if (!k) return;
    const cur = k.beats[k.i];
    if (cur?.q && !k.reply) return; // waiting for an answer
    k.reply = null; k.pick = null; k.wrong = []; k.t = 0; k.i++;
    while (k.i < k.beats.length && !k.beats[k.i].q && !k.beats[k.i].t) { this.emit('lore', { b: k.beats[k.i] }); k.i++; }
    if (k.i >= k.beats.length) { this.talk = null; this.emit('talkEnd'); k.then?.(); return; }
    const b = k.beats[k.i];
    if (b.p) this.emit('lore', { b });
    if (this.mode === 'talk') {
      this.progress = k.i / k.beats.length;
      if (this.shrike?.hidden && k.i >= 1) this.reveal();
    }
    this.emit('line', { b });
  }
  // Answer a choice or deduction. Returns true when accepted.
  choose(i) {
    const k = this.talk, b = this.line; if (!b?.q || k.reply) return false;
    if (b.quiz) {
      if (i < 0 || i >= b.quiz.length || k.wrong.includes(i)) return false;
      if (i !== 0) { k.wrong.push(i); this.emit('wrong', { i }); return false; }
      if (!k.wrong.length) { this.stats.quiz++; this.add(T.scoreQuiz, 'Deduction'); }
      k.reply = /[.!?"]$/.test(b.quiz[0]) ? b.quiz[0] : b.quiz[0] + '.'; this.emit('right');
    } else {
      if (!b.opts[i]) return false;
      k.reply = b.opts[i][1]; this.emit('chose', { i });
    }
    k.t = 0; k.pick = i; this.emit('line', { b, reply: k.reply, pick: i });
    return true;
  }
  // Skip ahead to the next question or the end.
  skipTalk() {
    let guard = 0; const k = this.talk;
    while (this.talk === k && k && guard++ < 200) { if (this.line?.q && !k.reply) break; this.advance(); }
  }
  reveal() { this.shrike.hidden = false; this.shrike.yaw = Math.atan2(this.p.x - this.shrike.x, this.p.z - this.shrike.z); this.emit('shrike', { x: this.shrike.x, y: this.shrike.y, z: this.shrike.z }); }

  narrate(dt) {
    if (!this.script) return;
    if (this.spoken) return this.recite(dt);
    const n = this.script.length, due = Math.min(n, Math.floor(this.progress * n * 1.05) + 1);
    while (this.told < due) this.barks.push(this.script[this.told++]);
    this.barkT -= dt;
    if (this.barkT <= 0) {
      if (this.barks.length) {
        // when the player outruns the narration, keep the newest lines and file the rest
        while (this.barks.length > 2) this.emit('lore', { b: this.barks.shift() });
        this.bark = this.barks.shift();
        this.barkT = Math.max(T.barkMinS, this.bark.t.length * T.barkPerCharS) * (this.barks.length ? 0.7 : 1) / this.quick;
        this.emit('bark', { b: this.bark }); this.emit('lore', { b: this.bark });
      } else if (this.bark) { this.bark = null; this.emit('bark', { b: null }); }
    }
  }

  // Voiced narration: each line runs its full length and none is dropped.
  recite(dt) {
    const n = this.script.length;
    // spread the lines over the scene, but start early enough for the last to finish in time
    let due = 0, left = this.spokenS;
    for (let i = 0; i < n; i++) {
      const at = this.spanS ? Math.max(0, Math.min(i / n, 1 - (left + 1) / this.spanS)) : i / n * 0.8;
      if (this.progress >= at) due = i + 1;
      left -= this.sayS(this.script[i]);
    }
    while (this.told < due) this.barks.push(this.script[this.told++]);
    this.barkT -= dt;
    if (this.barkT > 0 || this.holdBark) return;
    if (this.barks.length) {
      this.bark = this.barks.shift(); this.barkT = this.sayS(this.bark);
      this.emit('bark', { b: this.bark }); this.emit('lore', { b: this.bark });
    } else if (this.bark) { this.bark = null; this.emit('bark', { b: null }); }
  }

  finish() {
    if (this.done || this.failed) return;
    if (this.spoken && this.script && !this.closed) {
      this.closed = true;
      // whatever the player outran is told now, after the line still being spoken
      const rest = [...this.barks, ...this.script.slice(this.told)];
      this.barks = []; this.told = this.script.length;
      this.choices = [...rest, ...(this.choices || [])];
      this.settle();
      if (this.choices.length && this.bark && (this.barkT > T.voiceBarkGapS || this.holdBark)) this.choices.unshift(this.bark);
    }
    if (this.choices?.length) { const c = this.choices; this.choices = null; if (this.spoken) { this.bark = null; this.emit('bark', { b: null }); } this.openTalk(c, () => this.finish()); return; }
    const last = this.spoken && this.bark;
    for (const b of this.beats) if (b.p) this.emit('lore', { b });
    this.done = true; this.progress = 1; this.bark = last || null;
    this.add(T.scoreClear);
    if (this.fighting || this.mode === 'trek' || this.mode === 'flight') { if (!this.stats.hits) this.add(T.scoreFlawless, 'Untouched'); }
    this.emit('done');
  }
  // The action is over: clear what is still in the air.
  settle() {
    this.bolts = []; this.hazards = this.hazards.filter(h => h.kind !== 'strike'); if (this.locks) this.locks = [];
    if (this.gust) this.gust.st = 'calm'; if (this.glance) this.glance.st = 'walk';
    this.boosting = false; this.stopT = 0; this.slowT = 0; this.p.shift = 0; this.p.aimT = 0; this.p.crouch = false; this.progress = 1;
    if (this.p.act) this.setAct(this.p, null);
    for (const a of this.actors) if (a.st !== 'dead' && a.act) this.setAct(a, null);
  }
  fail(why) { if (this.done || this.failed) return; this.failed = why; this.buffer = null; this.setAct(this.p, 'down'); this.emit('fail', { why }); }
  setAct(a, act, extra) { a.act = act; a.actT = 0; a.key++; if (extra) Object.assign(a, extra); }

  // ------------------------------------------------------------------ frame
  step(dt, inp = NO_INPUT) {
    if (this.talk) { this.talk.t += dt; this.t += dt; this.idle(dt); if (this.mode === 'flight' && this.closed) this.coast(dt); return; }
    if (this.done || this.failed) { this.endT += dt; this.p.actT += dt; for (const a of this.actors) { a.actT += dt; a.speed = damp(a.speed, 0, 8, dt); } if (this.mode === 'flight' && this.closed) this.coast(dt); return; }
    if (this.spoken && (this.stopT > 0 || this.slowT > 0)) this.recite(dt);
    if (this.stopT > 0) { this.stopT -= dt; this.queue(inp); return; }
    const real = dt;
    if (this.slowT > 0) { this.slowT -= dt; this.queue(inp); inp = this.takeQueued(inp); dt *= T.slowMoScale; }
    else if (this.held) inp = this.takeQueued(inp);
    this.t += dt; this.rallyCd -= dt;
    const m = this.mode;
    if (m === 'explore' || m === 'investigate') this.stepExplore(dt, inp);
    else if (this.fighting) this.stepFight(dt, inp);
    else if (m === 'trek' || m === 'stealth') this.stepTrek(dt, inp);
    else if (m === 'flight') this.stepFlight(dt, inp);
    else if (m === 'rhythm') this.stepRhythm(dt, inp);
    if (!this.done && !this.failed && !this.talk && !(this.spoken && real !== dt)) this.narrate(dt);
  }
  // Presses made during hit stop are kept for the next live step.
  queue(inp) { for (const k of ['actP', 'altP', 'dodgeP', 'specialP', 'useP']) if (inp[k]) (this.held ||= {})[k] = true; }
  takeQueued(inp) { if (!this.held) return inp; const o = { ...inp, ...this.held }; this.held = null; return o; }
  clearInput() { this.buffer = null; this.held = null; }
  idle(dt) { for (const a of this.actors) { a.actT += dt; a.speed = 0; if (a.role === 'npc' || a.role === 'guide') if (dist2(a, this.p) < 6) a.yaw = turn(a.yaw, Math.atan2(this.p.x - a.x, this.p.z - a.z), 5, dt); } }

  // ------------------------------------------------------------------ locomotion
  wish(inp) {
    // camera-relative: mz forward, mx right. yaw is the direction the camera looks.
    const fx = Math.sin(inp.yaw), fz = Math.cos(inp.yaw), l = Math.hypot(inp.mx, inp.mz), k = l > 1 ? 1 / l : 1;
    return { x: (fx * inp.mz - fz * inp.mx) * k, z: (fz * inp.mz + fx * inp.mx) * k, m: Math.min(1, l) };
  }
  move(dt, inp, top, lock = false, face = null) {
    const p = this.p, w = this.wish(inp);
    if (p.act === 'roll') {
      const k = p.actT < T.rollS ? 1 : 0;
      p.vx = Math.sin(p.rollYaw) * T.rollMps * k; p.vz = Math.cos(p.rollYaw) * T.rollMps * k;
      if (!k) { p.vx *= T.rollCarry; p.vz *= T.rollCarry; this.setAct(p, null); p.rollCd = T.rollCooldownS; }
    } else {
      const tx = lock ? 0 : w.x * top, tz = lock ? 0 : w.z * top;
      const speeding = Math.hypot(tx, tz) > Math.hypot(p.vx, p.vz) - 0.01 && (tx || tz);
      const turning = tx * p.vx + tz * p.vz < 0;
      const rate = (Math.max(top, 3) / (speeding ? T.accelS : T.stopS)) * (turning ? T.turnBoost : 1) * dt;
      const dx = tx - p.vx, dz = tz - p.vz, d = Math.hypot(dx, dz);
      if (d <= rate) { p.vx = tx; p.vz = tz; } else { p.vx += dx / d * rate; p.vz += dz / d * rate; }
      if (face !== null) p.yaw = turn(p.yaw, face, 18, dt);
      else if (!lock && w.m > 0.1) p.yaw = turn(p.yaw, Math.atan2(w.x, w.z), T.turnPerS, dt);
    }
    const ox = p.x, oz = p.z;
    p.x += (p.vx + (p.px || 0)) * dt; p.z += (p.vz + (p.pz || 0)) * dt;
    this.L.confine(p, T.bodyRadiusM);
    p.y = damp(p.y, this.L.ground(p.x, p.z), 20, dt);
    p.speed = dt > 0 ? Math.hypot(p.x - ox, p.z - oz) / dt : 0;
    p.actT += dt; p.rollCd -= dt; p.inv -= dt; p.sinceRoll += dt; p.hurtT += dt;
    return w;
  }
  tryRoll(w) {
    const p = this.p;
    if (p.act === 'roll' || p.rollCd > 0) return false;
    const yaw = w.m > 0.1 ? Math.atan2(w.x, w.z) : p.yaw;
    this.setAct(p, 'roll', { rollYaw: yaw, yaw }); p.inv = Math.max(p.inv, T.rollIFramesS); p.sinceRoll = 0;
    this.emit('roll', { x: p.x, y: p.y, z: p.z }); return true;
  }
  walkTo(a, x, z, speed, dt, stopAt = 0.3) {
    const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz);
    if (d <= stopAt) { a.speed = damp(a.speed, 0, 10, dt); return true; }
    const s = Math.min(speed, (d - stopAt) / Math.max(dt, 1e-3) + 0.01, d * 3 + 0.5);
    a.speed = damp(a.speed, s, 8, dt);
    const st = Math.min(d, a.speed * dt);
    a.x += dx / d * st; a.z += dz / d * st; this.L.confine(a, 0.3);
    a.y = this.L.ground(a.x, a.z); a.yaw = turn(a.yaw, Math.atan2(dx, dz), 8, dt);
    return false;
  }
  collect(dt) {
    const p = this.p;
    for (const k of this.pickups) {
      if (k.got) continue;
      const d = dist2(k, p);
      if (d < T.magnetM && this.mode !== 'flight') { const s = Math.min(1, dt * 9); k.x += (p.x - k.x) * s; k.z += (p.z - k.z) * s; }
      if (d < T.pickupM) {
        k.got = true; this.chain = (this.t - (this.lastPick ?? -9) < 4) ? (this.chain || 0) + 1 : 0; this.lastPick = this.t;
        if (k.kind === 'heal') p.hp = Math.min(p.maxHp, p.hp + 25); else { this.stats.lore++; this.add(T.scoreLore); }
        this.emit('pickup', { x: k.x, y: k.y, z: k.z, kind: k.kind, chain: this.chain });
      }
    }
  }
  hurt(n, why, from) {
    const p = this.p;
    if (p.inv > 0 || this.done || this.failed || this.god) return false;
    n *= this.diff.hurt * this.ease;
    // a healthy pilgrim is never dropped by one blow
    if (FEEL.lastStand && n >= p.hp && p.hp > p.maxHp * T.lastStandFrac) n = p.hp - 1;
    p.hp = Math.max(0, p.hp - n); p.inv = T.mercyS; p.hurtT = 0; this.stats.hits++;
    this.emit('hurt', { n, x: p.x, y: p.y, z: p.z, from, why });
    if (p.hp <= 0) this.fail(why);
    return true;
  }
  regen(dt) { const p = this.p; if (FEEL.regen && p.hurtT > T.regenDelayS && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + T.regenPerS * dt); }
  // A fellow pilgrim in the same scene lands a blow on your nearest foe.
  aid(from, n = 12) {
    if (!this.fighting || this.done || this.failed || this.talk) return;
    let f = null, bd = 30;
    for (const e of this.alive) { const d = dist2(e, from); if (d < bd) { bd = d; f = e; } }
    if (!f || f.hp <= 2) return;
    this.emit('shot', { x: from.x, y: from.y + 1.4, z: from.z, tx: f.x, ty: f.y + 1.2, tz: f.z, hit: true, ally: true });
    this.damage(f, Math.min(n, f.hp - 1), 'shot', from);
  }
  grace() { if (this.done || this.failed) return; this.p.hp = this.p.maxHp; if (this.boost !== undefined) this.boost = 1; this.add(200, 'Fellowship'); this.emit('rallied'); }
  // A fellow pilgrim's rally.
  rally() { if (this.done || this.failed) return; const p = this.p; p.hp = Math.min(p.maxHp, p.hp + T.rallyHeal); if (this.boost !== undefined) this.boost = 1; this.emit('rallied'); }

  // ------------------------------------------------------------------ exploration
  get next() { return this.stops.find(s => !s.done); }
  // Investigation lets you work the clues in any order until the last.
  open(st) {
    if (st.done) return false;
    if (this.mode !== 'investigate') return st === this.next;
    const left = this.stops.filter(s => !s.done);
    return left.length === 1 || st !== this.stops[this.stops.length - 1];
  }
  stepExplore(dt, inp) {
    const p = this.p;
    if (p.act === 'use' && p.actT > 0.5) this.setAct(p, null);
    this.move(dt, inp, inp.sprint ? T.sprintMps : T.runMps * 0.85);
    this.idleT = p.speed > 0.5 ? 0 : this.idleT + dt;
    this.collect(dt);
    let near = null, nd = T.interactM;
    for (const st of this.stops) if (this.open(st)) { const d = dist2(st, p); if (d < nd) { nd = d; near = st; } }
    if (near !== this.near) { this.near = near; this.emit('near', { st: near }); }
    if (this.guide) {
      const st = this.next, g = this.guide;
      if (st) { const far = dist2(g, p) > 14; if (far && dist2(g, st) < dist2(p, st)) g.speed = damp(g.speed, 0, 6, dt); else this.walkTo(g, st.x, st.z, dist2(g, p) < 5 ? 5.2 : 3.5, dt, 0.6); if (g.speed < 0.3) g.yaw = turn(g.yaw, Math.atan2(p.x - g.x, p.z - g.z), 4, dt); }
    }
    for (const a of this.actors) { a.actT += dt; if ((a.role === 'npc' || a.role === 'idle') && dist2(a, p) < 7) a.yaw = turn(a.yaw, Math.atan2(p.x - a.x, p.z - a.z), 3, dt); }
    if (near && (inp.useP || inp.actP)) this.visit(near);
  }
  visit(st) {
    const p = this.p; this.near = null; this.emit('near', { st: null });
    p.yaw = Math.atan2(st.x - p.x, st.z - p.z);
    if (this.guide && dist2(this.guide, st) > 3) { this.guide.x = st.x; this.guide.z = st.z; this.guide.y = st.y; }
    const idx = this.stops.indexOf(st);
    if (this.shrike?.hidden && idx >= Math.floor(this.stops.length / 2)) this.reveal();
    this.emit('visit', { st });
    this.openTalk(st.beats, () => {
      this.add(T.scoreStop); this.leave(st);
      this.emit('visited', { st });
      if (this.stops.every(s => s.done)) this.finish();
    }, st);
  }
  leave(st) {
    const p = this.p; st.done = true;
    this.progress = this.stops.filter(s => s.done).length / this.stops.length;
    if (st.npc) {
      const later = this.stops.find(s => !s.done && s.who === st.who);
      if (later) { const a = st.npc; st.npc = null; Object.assign(a, { x: later.x, z: later.z, y: later.y }); later.npc = a; a.yaw = Math.atan2(p.x - a.x, p.z - a.z); }
      else st.npc.role = 'idle';
    }
  }

  // ------------------------------------------------------------------ combat
  initFight() {
    const { o, L, p } = this;
    this.arena = L.arena || { x: 0, z: 0, r: 12 };
    const list = o.boss ? [o.boss] : o.foes || ['thug'];
    const waves = this.mode === 'survive' ? 99 : o.waves || 1;
    this.waves = [];
    if (this.mode === 'survive') { this.clock = o.time || 45; this.limit = this.spanS = this.clock; this.core = { ...L.core, hp: 100 }; this.roster = list; }
    else { for (let w = 0; w < waves; w++) this.waves.push(list.filter((_, i) => i % waves === w)); this.total = list.length; }
    this.wave = -1; this.waveT = 0.8; this.misses = FEEL.firstMiss ? T.firstMisses : 0; this.spawned = 0;
    (o.allies || []).forEach((who, i) => {
      const q = L.confine({ x: p.x + (i % 2 ? -3.5 : 3.5), z: p.z - 3 }, 0.5);
      const a = this.actor(who, q.x, q.z, { role: 'ally', cd: 1 + i * 0.5, yaw: p.yaw, hidden: !!o.rescue });
      this.allies.push(a);
    });
    if (this.arms === 'rifle') p.yaw = Math.atan2(this.arena.x - p.x, this.arena.z - p.z);
  }
  spawnFoe(who, i, n) {
    const { arena: A, r, p } = this, boss = !!this.o.boss;
    const base = Math.atan2(A.x - p.x, A.z - p.z);
    const a = this.mode === 'survive' ? r() * 6.283 : (n === 1 ? base : base + (i / (n - 1) - 0.5) * 2.2) + r.range(-0.2, 0.2);
    const d = Math.min(A.r, boss ? 7 : 13);
    const q = this.L.confine({ x: A.x + Math.sin(a) * d, z: A.z + Math.cos(a) * d }, 0.8);
    const k = this.spawned++;
    let kind = 'melee';
    if (this.arms === 'rifle') kind = this.mode === 'survive' ? 'melee' : (k % 4 === 3 ? 'melee' : 'gun');
    else if (this.arms === 'chrome') kind = k % 3 === 2 ? 'melee' : 'gun';
    const brute = !boss && kind === 'melee' && (who === 'knight' || k % 3 === 2) && this.mode !== 'survive';
    const hp = (boss ? T.bossHp : kind === 'gun' ? T.gunnerHp : T.foeHp * (brute ? 1.5 : 1)) * this.diff.hp * (this.mode === 'survive' ? 0.4 : this.total <= 3 ? 1.5 : 1);
    const f = this.actor(who, q.x, q.z, { role: 'foe', kind, boss, brute, hp, maxHp: hp, st: 'chase', cd: 1 + r() * 1.5 + i * 0.4, strafe: r() < 0.5 ? 1 : -1, kx: 0, kz: 0, phase: 0, seen: 0 });
    f.yaw = Math.atan2(p.x - f.x, p.z - f.z);
    this.foes.push(f); this.emit('spawn', { f });
    return f;
  }
  get alive() { return this.foes.filter(f => f.st !== 'dead'); }

  stepFight(dt, inp) {
    const p = this.p, gun = this.arms === 'rifle';
    // waves
    const alive = this.alive;
    if (this.mode === 'survive') {
      this.clock -= dt * this.quick; this.progress = 1 - this.clock / this.limit; this.waveT -= dt;
      if (this.waveT <= 0 && alive.length < 5) { this.waveT = 3.2; const n = 2 + (this.progress > 0.5 ? 1 : 0); for (let i = 0; i < n; i++) this.spawnFoe(this.r.pick(this.roster), i, n); }
      if (this.clock <= 0) { for (const f of alive) this.kill(f, true); this.emit('barrageEnd'); this.finish(); return; }
    } else {
      if (!alive.length) {
        if (this.wave >= this.waves.length - 1) { this.endWait = (this.endWait || 0) + dt; if (this.endWait > 1.3) { this.finish(); return; } }
        else if ((this.waveT -= dt) <= 0) {
          this.wave++; const w = this.waves[this.wave]; w.forEach((who, i) => this.spawnFoe(who, i, w.length)); this.waveT = 1.2;
          this.emit('wave', { n: this.wave + 1, of: this.waves.length });
          if (this.wave > 0) p.hp = Math.min(p.maxHp, p.hp + 20);
        }
      }
      const left = this.waves.slice(this.wave + 1).reduce((s, w) => s + w.length, 0);
      const rem = alive.reduce((s, f) => s + f.hp / f.maxHp, 0) + left;
      this.progress = clamp(1 - rem / this.total, 0, 1);
    }

    // time shift
    p.shiftCd -= dt; p.cd -= dt; p.comboT -= dt;
    if (p.shift > 0) { p.shift -= dt; if (p.shift <= 0) this.emit('shift', { on: false }); }
    if (this.o.timeshift && inp.specialP) {
      if (p.shiftCd <= 0) { p.shift = T.shiftS; p.shiftCd = T.shiftS + T.shiftCooldownS; this.emit('shift', { on: true }); } else this.emit('deny');
    }
    const wdt = dt * (p.shift > 0 ? T.shiftScale : this.perfectT > 0 ? 0.4 : 1);
    if (this.perfectT > 0) this.perfectT -= dt;

    // buffered commands
    for (const [k, c] of [['actP', 'act'], ['altP', 'alt'], ['dodgeP', 'dodge']]) if (inp[k]) this.buffer = { c, t: this.t };
    if (this.buffer && (this.t - this.buffer.t) * 1000 > (FEEL.buffer ? T.bufferMs : 1)) this.buffer = null;
    const cmd = this.buffer?.c, w = this.wish(inp);
    const busy = p.act === 'strike' ? p.actT < p.dur * T.cancelFrac : p.act === 'roll' || (p.act === 'hurt' && p.actT < 0.2);
    if (p.act === 'strike' && p.actT >= p.dur) this.setAct(p, null);
    if (p.act === 'hurt' && p.actT > 0.3) this.setAct(p, null);
    if (p.act === 'shoot' && p.actT > 0.25) this.setAct(p, null);

    if (cmd === 'dodge' && p.act !== 'roll' && this.tryRoll(w)) this.buffer = null;
    else if (!gun && !busy && (cmd === 'act' || cmd === 'alt')) {
      if (cmd === 'alt' && p.cd > 0) { this.emit('deny'); this.buffer = null; }
      else { this.strike(cmd === 'alt', w, inp); this.buffer = null; }
    }

    let face = null, lock = p.act === 'strike' || p.act === 'hurt';
    if (gun) {
      p.heat = Math.max(0, p.heat - T.coolPerS * dt * (inp.act ? 0.25 : 1));
      if (p.over > 0) { p.over -= dt; if (p.over <= 0) p.heat = 0.3; }
      this.target = this.pickTarget(inp.yaw, inp.assist ? T.aimAssistDeg * 2.5 : FEEL.aimAssist && inp.aimHelp !== false ? T.aimAssistDeg : 2);
      p.fireT = (p.fireT || 0) - dt;
      if ((inp.act || cmd === 'act') && p.act !== 'roll') {
        if (cmd === 'act') this.buffer = null;
        face = this.target ? Math.atan2(this.target.x - p.x, this.target.z - p.z) : inp.yaw;
        p.aimT = 0.6;
        if (p.over > 0) { if (inp.actP) this.emit('deny'); }
        else if (p.fireT <= 0) this.shoot(face);
      }
      if (cmd === 'alt' && p.act !== 'roll') {
        this.buffer = null;
        if (p.cd > 0) this.emit('deny'); else this.burst(this.target, inp.yaw);
      }
      p.aimT = (p.aimT || 0) - dt;
      if (p.aimT > 0 && face === null) face = p.yaw;
    } else if (p.act === 'strike') {
      if (!p.landed && p.actT >= p.lead) { p.landed = true; this.land(); }
      if (p.lunge > 0 && p.actT < p.lead + 0.05) { const s = Math.min(p.lunge, Math.max(14, p.lungeV) * dt); p.lunge -= s; p.x += Math.sin(p.yaw) * s; p.z += Math.cos(p.yaw) * s; }
    }
    this.move(dt, inp, (gun && p.aimT > 0 ? 0.7 : 1) * (inp.sprint ? T.sprintMps : T.runMps), lock, face);
    this.regen(dt); this.collect(dt);

    // foes
    let melee = 0, ranged = 0;
    for (const f of this.foes) if (f.st === 'wind' || f.st === 'strike') f.kind === 'gun' ? ranged++ : melee++;
    const cap = p.hp < 35 ? 1 : T.meleeTokens;
    for (const f of this.foes) {
      const free = f.boss || (f.kind === 'gun' ? ranged < T.rangedTokens : melee < cap);
      if (this.stepFoe(f, wdt, free, inp)) f.kind === 'gun' ? ranged++ : melee++;
      if (this.failed) return;
    }
    // keep bodies apart
    const live = this.alive;
    for (let i = 0; i < live.length; i++) {
      const a = live[i];
      for (let j = i + 1; j < live.length; j++) { const b = live[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < 1 && d > 1e-4) { const s = (1 - d) / 2 / d; a.x -= dx * s; a.z -= dz * s; b.x += dx * s; b.z += dz * s; } }
      const dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz);
      if (d < 0.8 && d > 1e-4 && p.act !== 'roll') { p.x = a.x + dx / d * 0.8; p.z = a.z + dz / d * 0.8; this.L.confine(p); }
    }
    for (const b of this.bolts) {
      b.life -= wdt; b.x += b.vx * wdt; b.y += b.vy * wdt; b.z += b.vz * wdt;
      if (Math.hypot(b.x - p.x, b.z - p.z) < 0.45 && Math.abs(b.y - p.y - 1.1) < 1.2) {
        if (p.act === 'roll') { if (!b.dodged) { b.dodged = true; this.perfect(); } continue; }
        b.life = 0; if (this.hurt(T.boltDamage, 'Cut down by enemy fire', b.src)) this.emit('impact', { x: b.x, y: b.y, z: b.z });
      } else if (this.L.blocked(b.x, b.z) && b.life < 2.3) { b.life = 0; this.emit('impact', { x: b.x, y: b.y, z: b.z }); }
    }
    this.bolts = this.bolts.filter(b => b.life > 0);
    for (const a of this.allies) this.stepAlly(a, dt);
  }

  pickTarget(yaw, deg, range = T.shotRangeM) {
    let best = null, bs = 1e9; const p = this.p;
    for (const f of this.foes) {
      if (f.st === 'dead') continue;
      const d = dist2(f, p); if (d > range) continue;
      const off = Math.abs(wrap(Math.atan2(f.x - p.x, f.z - p.z) - yaw)) * 57.3 - Math.atan(0.6 / Math.max(d, 1)) * 57.3;
      if (off > deg) continue;
      const s = Math.max(0, off) + d * 0.15; if (s < bs) { bs = s; best = f; }
    }
    return best;
  }
  shoot(yaw) {
    const p = this.p; p.fireT = T.shotEveryS; p.heat += T.heatPerShot;
    if (p.heat >= 1) { p.heat = 1; p.over = T.overheatS; this.emit('overheat'); }
    const f = this.target;
    const tx = f ? f.x : p.x + Math.sin(yaw) * 40, tz = f ? f.z : p.z + Math.cos(yaw) * 40, ty = f ? f.y + 1.2 : p.y + 1.4;
    this.emit('shot', { x: p.x, y: p.y + 1.4, z: p.z, tx, ty, tz, hit: !!f });
    if (f) this.damage(f, T.shotDamage, 'shot');
  }
  burst(f, yaw) {
    const p = this.p; p.cd = T.burstCooldownS;
    f ||= this.pickTarget(yaw, 40);
    const x = f ? f.x : p.x + Math.sin(yaw) * 12, z = f ? f.z : p.z + Math.cos(yaw) * 12;
    this.emit('burst', { x, y: this.L.ground(x, z) + 0.5, z, fx: p.x, fy: p.y + 1.4, fz: p.z });
    for (const e of this.alive) if (Math.hypot(e.x - x, e.z - z) < T.burstRadiusM) this.damage(e, T.burstDamage, 'heavy');
  }
  strike(heavy, w, inp) {
    const p = this.p, set = MELEE[this.arms] || MELEE.fists;
    p.combo = heavy ? 2 : p.comboT > 0 ? (p.combo + 1) % 3 : 0;
    const dir = w.m > 0.1 ? Math.atan2(w.x, w.z) : p.yaw;
    let f = null, best = 1e9;
    for (const e of this.alive) {
      const d = dist2(e, p); if (d > T.magnetRangeM + (this.arms === 'chrome' ? 5 : 0)) continue;
      const off = Math.abs(wrap(Math.atan2(e.x - p.x, e.z - p.z) - dir)) * 57.3;
      if (w.m > 0.1 && off > T.magnetDeg && d > 1.5) continue;
      const s = d + off * 0.03; if (s < best) { best = s; f = e; }
    }
    const dur = heavy ? T.heavyS : T.comboS[p.combo], lead = heavy ? T.heavyLeadS : T.strikeLeadS;
    this.setAct(p, 'strike', { move: heavy ? (this.arms === 'fists' ? 'kick' : 'heavy') : set[p.combo], dur, lead, landed: false, heavy, lunge: 0.4, dmg: heavy ? T.heavyDamage : T.comboDamage[p.combo] });
    if (f) { p.yaw = Math.atan2(f.x - p.x, f.z - p.z); p.lunge = FEEL.magnetism ? Math.max(0, dist2(f, p) - 1.4) : 0.3; if (p.lunge > 2) { p.lead = Math.max(lead, p.lunge / 30); p.dur += p.lead - lead; } }
    else if (w.m > 0.1) p.yaw = dir;
    p.lungeV = p.lunge / p.lead;
    if (heavy) p.cd = T.heavyCooldownS;
    p.comboT = dur + 0.45;
    this.emit('swing', { heavy, n: p.combo });
  }
  land() {
    const p = this.p; let hit = 0;
    const reach = T.reachM + T.reachPadM + (p.heavy ? 0.6 : 0);
    for (const f of this.alive) {
      const d = dist2(f, p); if (d > reach) continue;
      if (d > 0.8 && Math.abs(wrap(Math.atan2(f.x - p.x, f.z - p.z) - p.yaw)) > (p.heavy ? 1.9 : 1.2)) continue;
      if (!p.heavy && p.combo < 2 && hit >= 2) break;
      hit++; this.damage(f, p.dmg * (this.arms === 'chrome' ? 1.3 : 1), p.heavy || p.combo === 2 ? 'heavy' : 'light');
    }
    if (hit && FEEL.hitStop) this.stopT = Math.max(this.stopT, (p.heavy ? T.heavyStopMs : T.hitStopMs) / 1000);
  }
  damage(f, n, how, byAlly = false) {
    if (f.st === 'dead') return;
    const p = this.p;
    if (f.boss && this.o.rescue && !this.rescued) {
      // the knight cannot fall before help arrives
      if (f.hp - n < f.maxHp * 0.6) { n = Math.max(0, f.hp - f.maxHp * 0.6); this.rescue(); }
    }
    if (byAlly && f.boss) n = Math.min(n, Math.max(0, f.hp - 1));
    f.hp -= n;
    const src = byAlly || p, d = dist2(f, src) || 1, k = (how === 'heavy' ? 1.6 : how === 'shot' ? 0.15 : 0.8) * T.knockMps * (f.boss ? 0.2 : 1);
    f.kx = (f.x - src.x) / d * k; f.kz = (f.z - src.z) / d * k;
    this.emit('hit', { f, x: f.x, y: f.y + 1.2, z: f.z, how, dx: (f.x - src.x) / d, dz: (f.z - src.z) / d, ally: !!byAlly });
    if (f.hp <= 0) { this.kill(f); return; }
    if (f.boss) {
      f.poise = (f.poise || 0) + n;
      if (f.phase === 0 && f.hp < f.maxHp * 0.5) { f.phase = 1; this.emit('phase', { f }); }
      if (f.poise > 110 && f.st === 'chase') { f.poise = 0; f.st = 'stun'; f.stT = 0; f.stunFor = 1.1; this.setAct(f, 'stun'); }
      return;
    }
    if (how === 'shot') { f.flinch = (f.flinch || 0) + 1; if (f.flinch % 4) return; }
    if (f.st === 'wind' && how !== 'heavy' && (f.brute || f.stT > f.wind * 0.5)) return;
    if (how === 'light' && this.t - (f.lastStun ?? -9) < 1.6) return;
    f.lastStun = this.t;
    f.st = 'stun'; f.stT = 0; f.stunFor = how === 'heavy' ? 0.7 : 0.35; this.setAct(f, 'hurt');
  }
  rescue() {
    if (this.rescued) return; this.rescued = true;
    const f = this.alive[0];
    for (const a of this.allies) { a.hidden = false; if (f) { const q = this.L.confine({ x: f.x - Math.sin(f.yaw) * 1.8, z: f.z - Math.cos(f.yaw) * 1.8 }, 0.5); a.x = q.x; a.z = q.z; a.cd = 0; } }
    if (f) { f.st = 'stun'; f.stT = 0; f.stunFor = 1.6; this.setAct(f, 'stun'); }
    this.emit('rescue');
  }
  kill(f, quiet) {
    f.st = 'dead'; f.hp = 0; f.stT = 0; this.setAct(f, 'down');
    if (quiet) return;
    this.stats.kills++; this.add(f.boss ? T.scoreKill * 5 : T.scoreKill);
    this.emit('kill', { f, x: f.x, y: f.y + 1, z: f.z });
    if (FEEL.hitStop && this.arms !== 'rifle') this.stopT = T.killStopMs / 1000;
    const last = this.mode !== 'survive' && this.wave === this.waves.length - 1 && !this.alive.length;
    if (last && FEEL.slowMo) { this.slowT = T.slowMoS; this.emit('final'); }
    else if (this.stats.kills % 3 === 0 || this.p.hp < 40) this.pickups.push({ id: this.uid++, x: f.x, z: f.z, y: f.y + 1, kind: 'heal' });
  }
  perfect() {
    const p = this.p; if (p.sinceRoll > T.perfectDodgeS + 0.1 || this.t - (this.lastPerfect ?? -9) < 1) return;
    this.lastPerfect = this.t; this.stats.perfect++; this.perfectT = T.perfectSlowS * 0.5;
    p.hp = Math.min(p.maxHp, p.hp + T.perfectHeal); p.cd = Math.max(0, p.cd - 1); this.add(T.scorePerfect, 'Perfect dodge'); this.emit('perfect');
  }

  // Returns true when the foe takes an attack token this step.
  stepFoe(f, dt, free, inp) {
    const p = this.p; f.actT += dt; f.stT = (f.stT || 0) + dt; f.seen += dt;
    if (f.kx || f.kz) { f.x += f.kx * dt; f.z += f.kz * dt; const k = Math.exp(-10 * dt); f.kx *= k; f.kz *= k; if (Math.abs(f.kx) + Math.abs(f.kz) < 0.05) f.kx = f.kz = 0; this.L.confine(f, 0.4); f.y = this.L.ground(f.x, f.z); }
    if (f.st === 'dead') return false;
    const siege = this.core && dist2(f, p) > 5;
    const tgt = siege ? this.core : p, d = dist2(f, tgt), toT = Math.atan2(tgt.x - f.x, tgt.z - f.z);
    const reach = siege ? this.core.r * 0.75 : T.foeReachM + (f.boss ? 0.5 : 0);
    if (f.boss && this.o.rescue && !this.rescued && (this.t > 14 || p.hp < 55)) this.rescue();
    switch (f.st) {
      case 'stun':
        f.speed = 0; if (f.stT > f.stunFor) { f.st = 'chase'; f.cd = Math.max(f.cd, 0.4); this.setAct(f, null); } return false;
      case 'recover':
        f.speed = damp(f.speed, 0, 10, dt);
        if (f.stT > 0.45 && f.act) this.setAct(f, null);
        if (f.stT > T.foeRecoverS * (f.boss ? (f.phase ? 0.6 : 0.9) : 1)) { f.st = 'chase'; f.cd = f.boss ? 0.3 : 0.8 + this.r() * 1.4; }
        return false;
      case 'wind': {
        f.speed = 0;
        if (f.stT < f.wind * 0.7) { f.yaw = turn(f.yaw, toT, 8, dt); if (f.move2 === 'slam') { f.tx = lerp(f.tx, tgt.x, 1 - Math.exp(-6 * dt)); f.tz = lerp(f.tz, tgt.z, 1 - Math.exp(-6 * dt)); } }
        if (f.stT >= f.wind) { f.st = 'strike'; f.stT = 0; this.setAct(f, f.kind === 'gun' ? 'shoot' : 'follow'); this.foeStrike(f, siege); }
        return false;
      }
      case 'strike':
        if (f.move2 === 'charge') {
          const s = 16 * dt; f.x += Math.sin(f.yaw) * s; f.z += Math.cos(f.yaw) * s; this.L.confine(f, 0.4); f.y = this.L.ground(f.x, f.z);
          if (!f.struck && dist2(f, p) < 1.3) { f.struck = true; this.foeHit(f, T.bossDamage); }
          if (f.stT < 0.5) return false;
        }
        f.st = 'recover'; f.stT = 0; return false;
    }
    // chase / circle
    f.cd -= dt;
    const onScreen = Math.abs(wrap(Math.atan2(f.x - p.x, f.z - p.z) - inp.yaw)) < 1.3 || d < 6;
    if (f.kind === 'gun') {
      const want = 13;
      if (d > want + 5) this.walkTo(f, p.x, p.z, T.foeMps, dt);
      else {
        const sx = Math.cos(toT) * f.strafe, sz = -Math.sin(toT) * f.strafe, back = d < want - 5 ? -1 : 0;
        const ox = f.x, oz = f.z; this.walkTo(f, f.x + sx * 2 + Math.sin(toT) * back * 2, f.z + sz * 2 + Math.cos(toT) * back * 2, 1.8, dt, 0);
        if (Math.hypot(f.x - ox, f.z - oz) < dt * 0.3 || this.r() < dt * 0.3) f.strafe *= -1;
        f.yaw = turn(f.yaw, toT, 8, dt);
      }
      if (f.cd <= 0 && free && d < 40 && f.seen > 1 && (onScreen || f.seen > 6)) { this.windUp(f, 'shoot', T.gunWindS); return true; }
      return false;
    }
    if (f.boss && f.cd <= 0 && d > 5 && d < 13 && this.r() < dt * 1.5) { this.windUp(f, 'charge', T.heavyWindS); return true; }
    const hold = free ? reach * 0.85 : 4.5;
    if (d > hold) this.walkTo(f, tgt.x, tgt.z, T.foeMps * (f.boss ? 1.15 : f.brute ? 0.85 : 1) * (this.core ? 0.8 : 1), dt, hold * 0.9);
    else {
      if (!free) this.walkTo(f, f.x + Math.cos(toT) * f.strafe * 2, f.z - Math.sin(toT) * f.strafe * 2, 1.3, dt, 0); else f.speed = damp(f.speed, 0, 10, dt);
      f.yaw = turn(f.yaw, toT, 8, dt);
    }
    if (f.cd <= 0 && (free || siege) && d < reach + 0.4) {
      const heavy = f.brute || (f.boss && this.r() < (f.phase ? 0.55 : 0.35));
      this.windUp(f, heavy ? 'slam' : 'cut', heavy ? T.heavyWindS : T.windS * (f.boss && f.phase ? 0.85 : 1));
      return true;
    }
    return false;
  }
  windUp(f, kind, s) {
    const set = FOE_MOVES[this.arms] || FOE_MOVES.fists;
    f.st = 'wind'; f.stT = 0; f.move2 = kind; f.wind = s * this.diff.wind; f.struck = false;
    f.tx = f.x + Math.sin(f.yaw) * 1.6; f.tz = f.z + Math.cos(f.yaw) * 1.6; f.rad = f.boss ? 3.2 : 2.5;
    this.setAct(f, 'wind', { move: kind === 'slam' ? 'heavy' : kind === 'charge' ? 'lunge' : set[(f.id + f.key) % 2] });
    this.emit('wind', { f, kind });
  }
  foeHit(f, n) {
    const p = this.p;
    if (p.act === 'roll' && p.inv > 0) { this.perfect(); return; }
    if (this.o.rescue && !this.rescued) n = Math.min(n, Math.max(1, p.hp - 30));
    const name = CAST[f.who]?.name || 'foe';
    if (this.hurt(n, f.boss ? `Overpowered by ${name.replace(/^The /, 'the ')}` : `Struck down (${name})`, f) && !this.failed && p.act !== 'strike') this.setAct(p, 'hurt');
  }
  foeStrike(f, siege) {
    const p = this.p;
    if (f.move2 === 'shoot') {
      const miss = this.misses > 0; if (miss) this.misses--;
      const n = f.who === 'ouster2' || f.who === 'trooper2' ? 3 : 1;
      for (let i = 0; i < n; i++) {
        const lead = 0.25, tx = p.x + p.vx * lead + (miss ? 1.6 : 0), tz = p.z + p.vz * lead, ty = p.y + 1.1;
        const dx = tx - f.x, dy = ty - f.y - 1.4, dz = tz - f.z, d = Math.hypot(dx, dy, dz) || 1, sp = T.boltMps * (1 - i * 0.12), sp2 = (i - (n - 1) / 2) * 0.06;
        const c = Math.cos(sp2), s = Math.sin(sp2), ux = dx / d, uz = dz / d;
        this.bolts.push({ id: this.uid++, x: f.x, y: f.y + 1.4, z: f.z, vx: (ux * c - uz * s) * sp, vy: dy / d * sp, vz: (ux * s + uz * c) * sp, life: 2.5, src: { x: f.x, z: f.z } });
      }
      this.emit('foeShot', { f }); return;
    }
    if (f.move2 === 'charge') { this.emit('charge', { f }); return; }
    if (siege) { this.core.hp -= 4 * this.diff.hurt * this.ease; this.emit('coreHit', { f }); if (this.core.hp <= 0) { this.core.hp = 0; this.fail('The shield around the dropship collapsed'); } return; }
    if (f.move2 === 'slam') {
      this.emit('slam', { x: f.tx, y: this.L.ground(f.tx, f.tz), z: f.tz, r: f.rad });
      if (Math.hypot(p.x - f.tx, p.z - f.tz) < f.rad) this.foeHit(f, (f.boss ? T.bossDamage : T.foeDamage) * 1.4);
      return;
    }
    const d = dist2(f, p), off = Math.abs(wrap(Math.atan2(p.x - f.x, p.z - f.z) - f.yaw));
    this.emit('foeSwing', { f });
    if (d < T.foeReachM + (f.boss ? 0.9 : 0.4) && off < 1.1) this.foeHit(f, f.boss ? T.bossDamage : T.foeDamage);
  }
  stepAlly(a, dt) {
    a.actT += dt; if (a.hidden) return;
    a.cd -= dt;
    if (a.act && a.actT > 0.5) this.setAct(a, null);
    let f = null, bd = 1e9;
    for (const e of this.foes) if (e.st !== 'dead') { const d = dist2(e, a); if (d < bd) { bd = d; f = e; } }
    if (!f) { if (dist2(a, this.p) > 4) this.walkTo(a, this.p.x, this.p.z, 4, dt, 3); else a.speed = damp(a.speed, 0, 8, dt); return; }
    if (a.act) { a.speed = 0; return; }
    const gun = this.arms === 'rifle', god = a.who === 'shrike';
    if (god && a.cd <= 0 && bd > 3) { a.x = f.x + 1.2; a.z = f.z; a.y = f.y; bd = 1.2; this.emit('blink', { x: a.x, y: a.y, z: a.z }); }
    if (bd > (gun ? 16 : 1.8)) { this.walkTo(a, f.x, f.z, 5, dt, 1.5); return; }
    a.speed = damp(a.speed, 0, 10, dt); a.yaw = turn(a.yaw, Math.atan2(f.x - a.x, f.z - a.z), 12, dt);
    if (a.cd <= 0) {
      a.cd = T.allyEveryS * (god ? 1.6 : 1) * (0.8 + this.r() * 0.4);
      this.setAct(a, gun ? 'shoot' : 'strike', { move: (MELEE[this.arms] || MELEE.fists)[a.key % 3], lead: 0.1 });
      if (gun) this.emit('shot', { x: a.x, y: a.y + 1.4, z: a.z, tx: f.x, ty: f.y + 1.2, tz: f.z, hit: true, ally: true });
      this.damage(f, god ? 40 : T.allyDamage, gun ? 'shot' : 'light', a);
    }
  }

  // ------------------------------------------------------------------ journeys on foot
  initTrek() {
    const { L, o, r, p } = this, P = L.path;
    this.len = P.len; this.hz = this.mode === 'stealth' ? 'tail' : o.hazard || 'none'; this.hazT = 2.5;
    const at = (z, off) => { const x = P.x(z) + off; return { x, z, y: L.ground(x, z) }; };
    for (let z = -12, i = 0; z > -this.len + 5; z -= 9, i++) { const q = at(z, Math.sin(i * 0.9) * P.w * 0.55); if (!L.blocked(q.x, q.z, 0.5)) this.pickups.push({ id: this.uid++, ...q, y: q.y + 1.1, kind: 'lore' }); }
    (o.follow || []).forEach((who, i) => this.allies.push(this.actor(who, p.x + (i % 2 ? 1.6 : -1.6) * (1 + (i >> 1) * 0.6), p.z + 1.5 + i * 0.4, { role: 'follow', slot: i, yaw: Math.PI })));
    if (this.hz === 'tide') for (let z = -28; z > -this.len + 10; z -= r.range(16, 24)) {
      // drifting pools of anti-entropic time, or a wall sweeping across
      const sweep = r() < 0.4;
      this.hazards.push({ id: this.uid++, kind: 'tide', ...at(z, 0), off: sweep ? 0 : (r() < 0.5 ? -1 : 1) * P.w * 0.55, r: Math.min(3, P.w * 0.5), amp: sweep ? P.w * 0.75 : P.w * 0.2, ph: r() * 6, sp: r.range(0.6, 1.1) });
    }
    if (this.hz === 'crowd') for (let z = -20; z > -this.len + 8; z -= r.range(5, 9)) {
      const q = at(z, r.range(-0.9, 0.9) * P.w);
      this.hazards.push({ id: this.uid++, kind: 'press', ...q, r: 1.3, home: q.x - P.x(z), ph: r() * 6, who: r.pick(['thug', 'expert', 'cadet2', 'poet', 'local']) });
    }
    if (this.hz === 'heat') { this.heat = 0; this.shades = []; for (let z = -38; z > -this.len; z -= 40) this.shades.push({ ...at(z, r.range(-0.5, 0.5) * P.w), r: 3.5 }); }
    if (this.hz === 'wind') { this.gust = { t: 4, st: 'calm', dir: 1 }; for (let z = -15; z > -this.len; z -= 22) (this.holds ||= []).push({ ...at(z, -P.w + 1), r: 2.2 }); }
    if (this.hz === 'chase') { const q = at(-T.chaseGapM, 0); this.quarry = this.actor(o.target, q.x, q.z, { role: 'quarry', yaw: Math.PI }); }
    if (this.hz === 'tail') { const q = at(-14, 0); this.quarry = this.actor(o.target, q.x, q.z, { role: 'quarry', yaw: Math.PI }); this.alert = 0; this.glance = { t: 6, st: 'walk' }; this.lost = 0; }
    if (this.hz === 'tesla' || this.hz === 'debris') this.hazT = 2;
    if (this.spoken) {
      const pace = this.hz === 'none' ? T.walkMps * 1.5 : this.hz === 'tail' ? T.tailMps * 0.7 : this.hz === 'chase' ? T.chaseMps : T.runMps * 0.85;
      // an unhurried walk keeps step with what is being told
      this.paceK = this.hz === 'none' ? clamp(this.len / pace / (this.spokenS + 4), T.voiceTrekMinK, 1) : 1;
      this.spanS = this.len / (pace * this.paceK);
    }
  }
  get along() { return clamp(-this.p.z / this.len, 0, 1); }

  stepTrek(dt, inp) {
    const p = this.p, P = this.L.path, hz = this.hz;
    if (inp.dodgeP) this.buffer = { c: 'dodge', t: this.t };
    if (this.buffer && (this.t - this.buffer.t) * 1000 > T.bufferMs) this.buffer = null;
    const w = this.wish(inp);
    if (this.buffer && hz !== 'none' && this.tryRoll(w)) this.buffer = null;
    if (p.act === 'hurt' && p.actT > 0.35) this.setAct(p, null);
    let top = hz === 'none' ? T.walkMps * 1.5 : hz === 'tail' ? (inp.sprint ? T.runMps : T.runMps * 0.7) : hz === 'chase' ? T.sprintMps : inp.sprint ? T.sprintMps : T.runMps;
    if (hz === 'none' && inp.sprint) top = T.runMps;
    if (this.paceK) top *= this.paceK;
    p.px = p.pz = 0; this.slowed = false;

    for (const h of this.hazards) {
      h.t = (h.t || 0) + dt;
      if (h.kind === 'strike') {
        if (!h.hit && h.t >= h.warn) {
          h.hit = true; this.emit('strikeAt', { x: h.x, y: h.y, z: h.z, r: h.r, hz });
          if (dist2(h, p) < h.r * 0.9) { if (p.act === 'roll') this.perfect(); else if (this.hurt(T.hazardDamage, hz === 'tesla' ? 'Caught by a tesla discharge' : 'Crushed by falling debris', h)) this.setAct(p, 'hurt'); }
        }
        if (h.t > h.warn + 0.4) h.gone = true;
      } else if (h.kind === 'tide') {
        h.x = P.x(h.z) + clamp(h.off + Math.sin(this.t * h.sp + h.ph) * h.amp, -P.w, P.w);
        if (dist2(h, p) < h.r * 0.85 && p.act !== 'roll') { this.slowed = true; if (this.hurt(T.hazardDamage * 0.7, 'Swept away by the tides of time', h)) this.emit('tideHit'); }
      } else if (h.kind === 'press') {
        const d = dist2(h, p);
        if (d < 9 && !h.cool) { const s = 2.3 * dt; h.x += (p.x - h.x) / d * s; h.z += (p.z - h.z) / d * s * 0.6; h.moving = true; } else { h.x = damp(h.x, P.x(h.z) + h.home + Math.sin(this.t + h.ph), 1, dt); h.moving = false; }
        if (h.cool > 0) { h.cool -= dt; if (h.cool < 0) h.cool = 0; }
        h.yaw = Math.atan2(p.x - h.x, p.z - h.z);
        if (d < h.r && !h.cool) {
          if (p.act === 'roll') { h.cool = 2; this.emit('shove', { h }); this.add(25); }
          else { h.cool = 2.5; this.hurt(9, 'Overwhelmed by the press pack', h); this.emit('mobbed', { h }); this.mobT = 0.8; }
        }
      }
    }
    if (this.failed) return;
    this.hazards = this.hazards.filter(h => !h.gone);
    if (this.mobT > 0) { this.mobT -= dt; top *= 0.45; }
    if (this.slowed) top *= 0.55;

    if ((hz === 'tesla' || hz === 'debris' || hz === 'chase') && this.along < 0.97) {
      this.hazT -= dt;
      if (this.hazT <= 0) {
        this.hazT = (hz === 'chase' ? 1.9 : T.hazardEveryS) * (1.25 - this.along * 0.45) * this.diff.wind * (0.7 + this.r() * 0.6);
        const warn = T.hazardWarnS * this.diff.wind, n = hz !== 'chase' && this.along > 0.4 && this.r() < 0.4 ? 2 : 1;
        for (let i = 0; i < n; i++) {
          const z = p.z + p.vz * warn * (i ? 1.5 : 0.9) - (i ? 2 : 0), c = P.x(z);
          const x = clamp(p.x + p.vx * warn * 0.6 + (i ? this.r.range(-3, 3) : this.r.range(-0.6, 0.6)), c - P.w, c + P.w);
          const h = { id: this.uid++, kind: 'strike', x, z, y: this.L.ground(x, z), r: Math.min(T.hazardRadiusM, P.w * 0.6), warn, t: 0 };
          this.hazards.push(h); this.emit('warn', { h, hz });
        }
      }
    }
    if (hz === 'wind') {
      const g = this.gust; g.t -= dt;
      this.holding = this.holds.some(h => dist2(h, p) < h.r) || inp.act;
      if (g.st === 'calm' && g.t <= 0) { g.st = 'warn'; g.t = T.gustWarnS * this.diff.wind; this.emit('gustWarn'); }
      else if (g.st === 'warn' && g.t <= 0) { g.st = 'blow'; g.t = T.gustS; g.bit = false; this.emit('gust'); }
      else if (g.st === 'blow') {
        if (!this.holding) { p.px = T.gustMps; if (p.x > P.x(p.z) + P.w - 0.8 && !g.bit) { g.bit = true; this.hurt(T.hazardDamage * 1.3, 'Torn from the cliff by the wind'); p.x -= 2; } }
        if (g.t <= 0) { g.st = 'calm'; g.t = T.gustEveryS * (0.7 + this.r() * 0.5); }
      }
      if (inp.act) top *= 0.25;
    }
    if (hz === 'heat') {
      const shade = this.shades.some(s => dist2(s, p) < s.r); this.inShade = shade;
      this.heat = clamp(this.heat + (shade ? -T.shadeCoolPerS : T.heatPerS * (inp.sprint ? 1.5 : 1) * (0.6 + 0.4 * this.diff.hurt) * this.ease) * dt, 0, 100);
      if (this.heat >= 100) { this.hurt(12, 'Overcome by the desert heat'); top *= 0.6; }
    }
    if (this.failed) return;
    this.move(dt, inp, top * (this.quick > 1 ? this.quick : 1), p.act === 'hurt' && p.actT < 0.2);
    if (hz !== 'heat') this.regen(dt);
    for (const a of this.actors) a.actT += dt;
    this.collect(dt);
    this.progress = Math.max(this.progress, this.along);

    for (const a of this.allies) {
      const n = this.allies.length, abreast = hz === 'none' && this.along > 0.75;
      const side = (a.slot % 2 ? 1 : -1) * (1.3 + (a.slot >> 1) * 1.2), back = abreast ? 0 : 1.2 + a.slot * 0.9;
      const tz = p.z + (n === 1 ? -3 : back), tx = clamp(p.x + side, P.x(tz) - P.w + 0.5, P.x(tz) + P.w - 0.5);
      const d = Math.hypot(tx - a.x, tz - a.z);
      if (d > 25) { a.x = tx; a.z = tz; }
      this.walkTo(a, tx, tz, Math.max(1.5, Math.min(9, d * 2.2)), dt, 0.25);
      if (a.speed < 0.4) a.yaw = turn(a.yaw, Math.PI, 3, dt);
    }

    const q = this.quarry;
    if (hz === 'chase') {
      const gap = p.z - q.z;
      // the quarry keeps the chase alive but can be lost
      const sp = T.chaseMps * (gap > 24 ? 0.72 : gap < 8 ? 1.35 : 1) * (0.94 + 0.06 * this.diff.wind) * this.quick;
      if (q.z > -this.len) { q.z -= sp * dt; const tx = P.x(q.z) + Math.sin(this.t * 0.8) * P.w * 0.5; q.yaw = Math.atan2((tx - q.x) * 0.2, -1); q.x = damp(q.x, tx, 2, dt); q.y = this.L.ground(q.x, q.z); q.speed = sp; } else q.speed = 0;
      this.gap = gap;
      if (gap > T.chaseMaxM) { this.fail('You lost him among the portals'); return; }
    }
    if (hz === 'tail') {
      const g = this.glance, d = dist2(p, q); g.t -= dt; this.gap = d;
      if (g.st === 'walk') {
        const sp = T.tailMps * this.quick * (d > T.sneakFarM * 0.8 ? 0.6 : 1);
        q.z = Math.max(-this.len, q.z - sp * dt); q.x = damp(q.x, P.x(q.z), 2, dt); q.y = this.L.ground(q.x, q.z); q.speed = sp; q.yaw = turn(q.yaw, Math.PI, 6, dt);
        if (g.t <= 0 && q.z > -this.len + 10) { g.st = 'warn'; g.t = T.glanceWarnS * this.diff.wind; this.emit('glanceWarn'); }
      } else {
        q.speed = damp(q.speed, 0, 10, dt);
        if (g.st === 'warn' && g.t <= 0) { g.st = 'look'; g.t = T.glanceS; this.emit('glance'); }
        else if (g.st === 'look') { q.yaw = turn(q.yaw, Math.atan2(p.x - q.x, p.z - q.z), 7, dt); if (g.t <= 0) { g.st = 'walk'; g.t = T.glanceEveryS * (0.8 + this.r() * 0.5); } }
      }
      this.hidden = this.covered(q, p) || (inp.act && d > T.sneakNearM);
      p.crouch = !!inp.act;
      let gain = 0;
      if (d < T.sneakNearM && !this.covered(q, p)) gain = T.spotPerS * (d < 4 ? 1.5 : 0.7);
      else if (g.st === 'look' && !this.hidden) gain = T.spotPerS * (p.speed > 3 ? 1.1 : 0.6);
      this.alert = clamp(this.alert + (gain ? gain * (0.5 + this.diff.hurt * 0.5) : -T.calmPerS) * dt, 0, 1);
      if (this.alert >= 1) { this.fail('Johnny spotted you'); return; }
      this.lost = d > T.sneakFarM + 8 ? this.lost + dt : 0;
      if (this.lost > 5) { this.fail('You lost Johnny in the crowd'); return; }
      this.progress = Math.max(this.progress, -q.z / this.len);
      if (q.z <= -this.len + 0.01 && d < T.sneakFarM) { this.finish(); }
      return;
    }
    if (this.L.zones) { const zi = clamp(Math.floor(this.along * this.L.zones.length), 0, this.L.zones.length - 1); if (zi !== (this.zone || 0)) { this.zone = zi; this.emit('zone', { i: zi }); } }
    if (this.along >= 0.995) this.finish();
  }
  covered(a, b) {
    for (let i = 1; i < 12; i++) { const t = i / 12; if (this.L.blocked(lerp(a.x, b.x, t), lerp(a.z, b.z, t), 0.1)) return true; }
    return false;
  }

  // ------------------------------------------------------------------ flight
  initFlight() {
    const F = this.L.flight, o = this.o, r = this.r;
    const V = this.veh = VEHICLES[o.vehicle] || VEHICLES.ship;
    this.F = F; this.len = o.len || 900;
    // long passages of narration get a longer, gentler flight
    const want = this.spoken ? clamp(this.spokenS + T.voiceBarkLeadS + 2, T.flightMinS, T.voiceFlightMaxS) : clamp(this.script.length * T.flightPerLineS, T.flightMinS, T.flightMaxS);
    this.cruise = Math.min(F.speed, this.len / want * (this.spoken ? 0.95 : 1.1));
    if (this.spoken) this.spanS = this.len / this.cruise * 0.95;
    this.fx = 0; this.fy = 0; this.fvx = 0; this.fvy = 0; this.boost = 1; this.speed = this.cruise * 0.6; this.dist = 0; this.evade = 0; this.evadeCd = 0;
    this.steer = Math.max(F.w, 14) * 0.95 * clamp(this.cruise / F.speed + 0.3, 0.7, 1); this.ringR = V.ring;
    this.rings = []; this.rocks = []; this.locks = []; this.lockT = 3;
    const gap = this.cruise * 2.4, calm = V.calm || 0;
    let ox = 0, oy = 0;
    for (let d = gap * 1.3, i = 0; d < this.len - gap * 0.6; d += gap, i++) {
      const reach = Math.min(F.w * 0.7, this.steer * 1.1);
      ox = clamp(ox + r.range(-1, 1) * reach, -F.w * 0.8, F.w * 0.8);
      oy = F.surface ? 0 : clamp(oy + r.range(-1, 1) * Math.min(F.h * 0.7, reach * 0.7), -F.h * 0.8, F.h * 0.8);
      this.rings.push({ id: this.uid++, d, ox, oy, r: this.ringR, ...this.lane(d, ox, oy) });
    }
    // obstacles between rings, never on the racing line
    const dens = (V.rocks || []).length ? (o.chase ? 1.5 : 1) * (1 - calm) : 0;
    for (let i = 0; i < this.rings.length - 1; i++) {
      const a = this.rings[i], b = this.rings[i + 1];
      const n = Math.floor(dens * (F.surface ? 2 : 3) + r());
      for (let k = 0; k < n; k++) {
        const u = r.range(0.3, 0.7), d = lerp(a.d, b.d, u), [m, rad] = r.pick(V.rocks);
        const lx = lerp(a.ox, b.ox, u), ly = lerp(a.oy, b.oy, u);
        let x, y, tries = 0;
        do {
          if (k === 0 && i % 3 === 1 && i > 1) { x = lx + (r() < 0.5 ? -1 : 1) * (rad + V.r + 1.5); y = F.surface ? 0 : ly + r.range(-1, 1) * rad; }
          else { x = r.range(-1.1, 1.1) * F.w; y = F.surface ? 0 : r.range(-1.1, 1.1) * F.h; }
        } while (Math.hypot(x - lx, y - ly) < rad + V.r + 1 && tries++ < 12);
        if (Math.hypot(x - lx, y - ly) < rad + V.r) continue;
        this.rocks.push({ id: this.uid++, m, r: rad, d, ox: x, oy: y, spin: r() * 6, ...this.lane(d, x, y) });
      }
    }
    this.place();
  }
  lane(d, ox, oy) {
    const F = this.F, z = -d;
    return { x: (F.path ? F.path(z) : 0) + ox, y: (F.alt || 0) + d * (F.climb || 0) + oy, z };
  }
  place() { const q = this.lane(this.dist, this.fx, this.fy), p = this.p; p.x = q.x; p.y = q.y; p.z = q.z; p.yaw = Math.PI; }
  coast(dt) { this.speed = damp(this.speed, this.failed ? 0 : this.cruise * (this.spoken ? 0.5 * clamp(1 - (this.dist - this.len) / (this.cruise * 4), 0.05, 1) : 0.7), 1.2, dt); this.dist += this.speed * dt; this.fvx = damp(this.fvx, 0, 3, dt); this.fvy = damp(this.fvy, 0, 3, dt); this.place(); }
  stepFlight(dt, inp) {
    const F = this.F, V = this.veh, p = this.p;
    p.inv -= dt; p.hurtT += dt; this.evade -= dt; this.evadeCd -= dt;
    // throttle
    const wantBoost = (inp.sprint || inp.act) && this.boost > 0.02 && (!this.dry || this.boost > 0.3);
    if (wantBoost) { this.dry = false; this.boost = Math.max(0, this.boost - T.boostDrainPerS * dt); if (this.boost <= 0.02) this.dry = true; }
    else { this.boost = Math.min(1, this.boost + T.boostFillPerS * dt); if (this.boost > 0.3) this.dry = false; }
    if (wantBoost !== !!this.boosting) { this.boosting = wantBoost; this.emit('boost', { on: wantBoost }); }
    this.kick = Math.max(0, (this.kick || 0) - dt);
    const brake = F.surface && inp.mz < -0.5;
    const target = this.cruise * (wantBoost ? T.boostK : brake ? T.brakeK : 1) * (this.kick > 0 ? T.ringK : 1) * this.quick;
    this.speed = damp(this.speed, target, 2.5, dt);
    // steering
    const sx = clamp(inp.mx, -1, 1), sy = F.surface ? 0 : clamp(inp.mz, -1, 1);
    if (inp.dodgeP && this.evadeCd <= 0) { this.evade = T.evadeS; this.evadeCd = T.evadeS + 0.5; this.evadeDir = sx < -0.1 ? -1 : 1; p.inv = Math.max(p.inv, T.evadeS); p.sinceRoll = 0; this.emit('evade', { dir: this.evadeDir }); }
    p.sinceRoll += dt;
    const tvx = sx * this.steer + (this.evade > 0 ? this.evadeDir * this.steer * 1.2 : 0), tvy = sy * this.steer * 0.8;
    const k = T.steerAccel * (V.agile || 1);
    this.fvx = damp(this.fvx, tvx, sx || this.evade > 0 ? k : T.steerDamp, dt); this.fvy = damp(this.fvy, tvy, sy ? k : T.steerDamp, dt);
    this.fx = clamp(this.fx + this.fvx * dt, -F.w, F.w); this.fy = clamp(this.fy + this.fvy * dt, -F.h, F.h);
    const prev = this.dist; this.dist += this.speed * dt; this.place();
    this.progress = clamp(this.dist / this.len, 0, 1);

    for (const g of this.rings) {
      if (g.d <= prev || g.d > this.dist) continue;
      const off = F.surface ? Math.abs(g.ox - this.fx) : Math.hypot(g.ox - this.fx, g.oy - this.fy);
      if (off < g.r * 1.15) {
        g.got = true; this.stats.rings++; this.streak = (this.streak || 0) + 1; this.kick = 0.6;
        this.boost = Math.min(1, this.boost + 0.25); p.hp = Math.min(p.maxHp, p.hp + 4);
        this.add(T.scoreRing + Math.min(5, this.streak - 1) * 10);
        this.emit('ring', { g, streak: this.streak });
      } else { g.missed = true; this.streak = 0; this.emit('ringMiss', { g }); }
    }
    for (const o of this.rocks) {
      if (o.hit || o.d < prev - o.r || o.d > this.dist + o.r) continue;
      const dz = clamp(o.d, prev, this.dist) - o.d;
      const off = Math.hypot(o.ox - this.fx, F.surface ? 0 : o.oy - this.fy, dz);
      if (off < (o.r + V.r) * 0.8) {
        o.hit = true; this.streak = 0;
        if (this.evade > 0) { this.perfect(); continue; }
        this.speed *= T.flightHurtK;
        const push = this.fx >= o.ox ? 1 : -1; this.fvx = push * this.steer;
        this.emit('crash', { o });
        this.hurt(T.hullDamage, V.fail || 'Your craft was wrecked');
        if (this.failed) return;
      }
    }
    // pursuers lock onto where you are; move or evade before the shot lands
    if (this.o.chase && this.progress < 0.95) {
      this.lockT -= dt;
      if (this.lockT <= 0) {
        this.lockT = T.pursuerEveryS * this.diff.wind * (0.75 + this.r() * 0.5) * (1.2 - this.progress * 0.4);
        const l = { id: this.uid++, ox: this.fx, oy: this.fy, t: 0, warn: T.pursuerWarnS * this.diff.wind, r: V.r + this.steer * 0.22 };
        this.locks.push(l); this.emit('lock', { l });
      }
      for (const l of this.locks) {
        l.t += dt;
        if (l.t < l.warn * 0.45) { l.ox = damp(l.ox, this.fx, 4, dt); l.oy = damp(l.oy, this.fy, 4, dt); }
        if (l.t >= l.warn) {
          l.gone = true; const q = this.lane(this.dist, l.ox, l.oy);
          const hit = Math.hypot(l.ox - this.fx, l.oy - this.fy) < l.r;
          this.emit('salvo', { ...q, l, hit });
          if (hit) { if (this.evade > 0) this.perfect(); else if (this.hurt(T.hullDamage, V.fail || 'Shot down')) { if (this.failed) return; } }
        }
      }
      this.locks = this.locks.filter(l => !l.gone);
    }
    this.regen(dt);
    if (this.dist >= this.len) this.finish();
  }

  // ------------------------------------------------------------------ rhythm
  initRhythm() {
    const S = this.song = SONGS[this.o.song] || SONGS.prelude, st = this.L.stage;
    const beat = (S.beatS || T.beatS) / Math.min(this.quick, 3);
    this.win = T.hitWindowS * (this.diff.wind > 1 ? 1.4 : this.diff.wind < 1 ? 0.8 : 1) * (2 - this.ease);
    this.need = this.diff.hurt < 1 ? 0 : T.passFrac * (this.diff.hurt > 1 ? 1.5 : 1) * this.ease;
    let t = T.leadS + 1.2;
    this.notes = S.notes.slice(0, this.o.notes || 99).map(([gap, lane, ...pitch], i) => { t += gap * beat; return { i, t, lane, pitch, word: S.words?.[i], st: 0 }; });
    this.songEnd = t + 1.8; this.combo = 0; this.got = 0; this.clockR = 0; this.beat = beat; this.lastBeat = -1;
    if (st) {
      const p = this.p;
      if (st.seat) { const a = 0.5; p.x = st.x + Math.sin(a) * 0.8; p.z = st.z + Math.cos(a) * 0.8; p.yaw = Math.PI + a; }
      else { p.x = st.x; p.z = st.z; p.yaw = this.L.vista ? Math.PI : 0; }
      p.y = this.L.ground(p.x, p.z);
      if (this.L.vista) ['consul', 'sol', 'brawne', 'silenus'].forEach((w, i) => { const a = this.actor(w, st.x + [-3, 3, -5, 5][i], st.z + 1.5 + (i >> 1), { role: 'listen' }); a.yaw = Math.atan2(st.x - a.x, st.z - a.z); });
      else if (!st.seat) ['local', 'thug'].forEach((w, i) => { const a = this.actor(w, st.x + (i ? 3.5 : -3.5), st.z - 1.5, { role: 'listen' }); a.yaw = Math.atan2(st.x - a.x, st.z - a.z); });
    }
  }
  stepRhythm(dt, inp) {
    this.clockR += dt; const t = this.clockR, p = this.p; p.actT += dt;
    const b = Math.floor(t / this.beat); if (b !== this.lastBeat) { this.lastBeat = b; this.emit('beat', { b }); }
    const lanes = inp.lanes || (inp.lane >= 0 ? [inp.lane] : inp.actP ? [-2] : []);
    for (const lane of lanes) {
      let best = null, bd = this.win;
      for (const n of this.notes) if (!n.st && (lane === -2 || n.lane === lane) && Math.abs(n.t - t) <= bd) { bd = Math.abs(n.t - t); best = n; }
      if (!best) { this.emit('strum', { lane }); continue; }
      const perfect = bd <= T.perfectWindowS * (this.win / T.hitWindowS);
      best.st = perfect ? 2 : 1; this.got++; this.combo++;
      if (perfect) this.stats.perfect++;
      this.add(T.scoreNote * (perfect ? 1.5 : 1) + Math.min(10, this.combo) * 4);
      this.setAct(p, 'play');
      this.emit('note', { n: best, perfect, combo: this.combo });
    }
    for (const n of this.notes) if (!n.st && t - n.t > this.win) { n.st = -1; this.combo = 0; this.stats.hits++; this.emit('miss', { n }); }
    this.progress = clamp(t / this.songEnd, 0, 1);
    if (t >= this.songEnd) {
      if (this.got / this.notes.length < this.need) this.fail(this.o.song === 'mud' ? 'The words would not come' : 'The music fell apart');
      else this.finish();
    }
  }
}

// Craft flown in flight scenes. r: collision radius; ring: gate radius; s: model scale; cam: chase distance.
export const VEHICLES = {
  ship: { m: 'ship', s: 0.5, r: 4, ring: 13, cam: 34, up: 9, rocks: [['asteroid2', 9], ['asteroid', 10]], glow: 0x60a0ff, fail: 'The ebony ship broke apart' },
  airship: { m: 'airship', s: 0.4, r: 6, ring: 20, cam: 62, up: 16, agile: 0.7, rocks: [['hawk', 6]], calm: 0.7, fail: 'The dirigible was torn open' },
  barge: { m: 'barge', s: 0.55, r: 3, ring: 6, cam: 26, up: 9, agile: 0.8, rocks: [['log', 2.6], ['rock2', 2.4]], fail: 'The Girandole ran aground' },
  skimmer: { m: 'skimmer', s: 1.3, r: 3, ring: 11, cam: 20, up: 5, rocks: [['skimmer', 5], ['dropship', 9]], calm: 0.4, fail: 'The skimmer went down' },
  squid: { m: 'squid', s: 0.6, r: 3.5, ring: 12, cam: 30, up: 8, rocks: [['asteroid2', 8], ['asteroid', 9]], glow: 0xff8040, fail: 'The squid burned up on reentry' },
  benares: { m: 'benares', s: 0.8, r: 4, ring: 10, cam: 42, up: 14, agile: 0.7, rocks: [['rock2', 4], ['log', 4]], calm: 0.3, tow: true, fail: 'The Benares ran aground' },
  tram: { m: 'tramcar', s: 1.4, r: 4, ring: 10, cam: 28, up: 8, agile: 0.8, rocks: [['hawk', 5]], calm: 0.5, fail: 'The tramcar was knocked from its cable' },
  data: { m: 'avatar', s: 1.6, r: 2.5, ring: 10, cam: 16, up: 4.5, agile: 1.2, rocks: [['phage', 5], ['shard', 5]], glow: 0x40c0ff, fail: 'The phages tore your persona apart' },
  mat: { m: 'mat', s: 1.6, r: 2, ring: 10, cam: 10, up: 3, agile: 1.1, rider: 'sit', rocks: [['hawk', 5], ['skimmer', 5]], calm: 0.5, glow: 0xffc060, fail: 'You were thrown from the hawking mat' },
  swim: { m: null, r: 1.2, ring: 5, cam: 6, up: 1.6, rider: 'float', rocks: [], fail: 'The deep took you' },
  boat: { m: 'boat', s: 1.3, r: 2.5, ring: 9, cam: 24, up: 9, agile: 0.9, rocks: [['rock2', 4.5], ['rock3', 5]], fail: 'The Ginnie Paul foundered' },
};
