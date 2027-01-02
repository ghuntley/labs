// One chapter in play: the flow of its steps, dialogue, movement and combat. No rendering here.
import { T, FEEL, DIFFICULTY, FOES } from './tuning.js';
import { buildLayout } from './places.js';
import { CAST, PACIFIST, GUISE, guise, visible, who as canon, nameOf } from './cast.js';
import { perks, ARTS } from './rpg.js';
import { Struggle, Steady, Deduce, PUZZLES, BOARD_TRIALS } from './trials.js';
import { findPath, open as clearWay } from './nav.js';
import { wave } from './arena.js';
import { clamp, lerp, damp, turn, wrap, dist2, rng, hashStr } from './util.js';

export const NO_INPUT = Object.freeze({ mx: 0, mz: 0, yaw: Math.PI, act: false, actP: false, altP: false, dodgeP: false, sprint: false, useP: false, specialP: false, artP: false });
export const FIGHTS = new Set(['fight', 'duel', 'boss', 'doom', 'survive', 'defend']);
export const MEET = new Set(['talk', 'debate', 'quiz', 'ask']);
export const STILL = new Set(['here', 'focus', 'struggle', 'steady', 'puzzle', 'deduce']);
const WALKS = new Set(['talk', 'go', 'follow', 'search', 'collect', 'debate', 'quiz', 'ask']);
const HOLDS = new Set(['kneel', 'sit', 'lie', 'cheer', 'guard', 'aim']);
const yawTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const parse = list => list.flatMap(s => { const [k, n = 1] = s.split('*'); return Array(+n).fill(k); });
const isChoice = x => x.c && x.q !== undefined;

// Every line and cue in a run of lines, branches included.
export function* beats(seq) {
  for (const x of seq || []) {
    if (isChoice(x)) { for (const c of x.c) yield* beats(c.more); continue; }
    if (x.more) { if (x.v) yield x; yield* beats(x.more); continue; }
    yield x;
  }
}
// Everyone who speaks in person in a run of lines.
export function speakers(seq) {
  const out = [];
  for (const l of beats(seq)) { const id = l.cue ? l.who : l.as === 'off' ? null : l.w; if (id && id !== 'narr' && !out.includes(id)) out.push(id); }
  return out;
}
export function castOf(st) {
  const ids = [];
  const add = id => { if (id && visible(id) && !ids.includes(id)) ids.push(id); };
  if (MEET.has(st.k) || st.k === 'chase' || st.k === 'defend' || st.k === 'follow') add(st.a[0]);
  st.party.forEach(add);
  [...speakers(st.pre), ...speakers(st.mid), ...speakers(st.items), ...speakers(st.post)].forEach(add);
  return ids;
}
export function foesOf(st) {
  if (st.k === 'fight') { const l = parse(st.a); return l.length >= 4 ? [...l, ...l.slice(0, Math.ceil(l.length * T.reinforceFrac)).filter(f => f !== 'brute')] : l; }
  if (st.k === 'survive') return parse(st.a.slice(1));
  if (st.k === 'defend') return parse(st.a.slice(2));
  if (FIGHTS.has(st.k)) return [st.a[0]];
  return [];
}
const roams = (ch, i) => { const s = ch.steps[i]; return WALKS.has(s.k) && (!MEET.has(s.k) || i === 0 || ch.steps[i - 1].env !== s.env); };
export const STATS = ['kills', 'perfect', 'right', 'lore', 'hits', 'mercy', 'guile', 'valor'];

export class Game {
  constructor(ch, o = {}) {
    this.ch = ch; this.opts = o;
    this.diff = DIFFICULTY[o.difficulty] || DIFFICULTY.normal;
    this.quick = o.quick || 1;
    this.seed = hashStr('ch' + ch.n) + (o.seed || 0); this.r = rng(this.seed);
    this.events = []; this.t = 0; this.score = 0; this.uid = 1; this.fails = 0; this.endT = 0;
    this.stats = Object.fromEntries(STATS.map(k => [k, 0]));
    this.bank = { ...(o.virtues || {}) };
    this.build = { mask: o.talents || 0, rank: o.rank || 1, art: o.art || 'tempest' };
    this.perks = perks(this.build.mask, this.bank, this.build.rank);
    this.auto = o.auto ?? true;
    this.actors = []; this.foes = []; this.allies = []; this.marks = []; this.pickups = []; this.bolts = []; this.hazards = []; this.barks = [];
    this.stopT = 0; this.slowT = 0; this.perfectT = 0; this.quietT = 0; this.log = []; this.found = 0; this.ops = [];
    this.p = { id: 0, who: 'hadrian', x: 0, y: 0, z: 0, yaw: Math.PI, vx: 0, vz: 0, hp: 100, maxHp: 100, speed: 0, act: null, actT: 0, key: 0, inv: 0, rollCd: 0, sinceRoll: 9, hurtT: 9, cd: 0, cd2: 0, combo: 0, comboT: 0, shield: 0, resolve: 0, hold: 0 };
    // optional memories lie near the walking step closest to where they were written
    const walkers = ch.steps.map((s, i) => i).filter(i => WALKS.has(ch.steps[i].k));
    this.loreFor = {}; this.told = {};
    ch.lore.forEach((l, i) => {
      const m = { ...l, i };
      if (!walkers.length) { // nowhere to walk: it is told alongside the narration nearest it
        const told = ch.steps.map((s, j) => j).filter(j => ch.steps[j].post.some(x => x.w === 'narr' && !x.c));
        const j = told.filter(j => j <= (l.s ?? 0)).at(-1) ?? told[0] ?? ch.steps.length - 1;
        (this.told[j] ||= []).push(m); return;
      }
      // a meeting that follows on in the same place may need no walking at all
      const cost = w => (l.s === undefined ? (w + i) % walkers.length * 0.1 : Math.abs(w - l.s)) + (this.loreFor[w]?.length || 0) * 1.5 + (roams(ch, w) ? 0 : 6) + (w === ch.steps.length - 1 ? 3 : 0);
      const at = walkers.reduce((a, b) => (cost(b) < cost(a) ? b : a));
      (this.loreFor[at] ||= []).push(m);
    });
    // an opening aside is spoken over the first steps, or before the first scene when there is no walk
    this.openSaid = !!ch.open && !roams(ch, 0);
    this.si = clamp(o.step || 0, 0, ch.steps.length - 1);
    const R = o.resume;
    if (R && R.si === this.si) {
      this.score = R.score || 0; STATS.forEach((k, i) => { this.stats[k] = R.stats?.[i] || 0; });
      this.found = R.found || 0; this.opened = this.si > 0 || !!R.ops?.length || R.n > 0; this.resuming = R;
    }
    this.goto(this.si);
  }
  emit(type, d = {}) { if (!this.mute) this.events.push({ type, ...d }); }
  add(n, why) { if (this.ch.arena) n = Math.round(n * T.pitScoreK); this.score = Math.min(T.maxScore, this.score + Math.round(n)); if (why) this.emit('score', { n, why }); }
  points(v) { return (this.bank[v] || 0) + this.stats[v]; }
  virtue(v) { return Math.min(T.virtueCap, this.points(v)); }
  setBuild(mask, rank, art) {
    this.build = { mask, rank, art }; this.reperk();
    const p = this.p, f = p.hp / p.maxHp; p.maxHp = Math.round(this.perks.hp); p.hp = Math.max(p.hp > 0 ? 1 : 0, p.maxHp * f);
    p.shield = Math.min(p.shield, this.perks.shield);
  }
  reperk() { this.perks = perks(this.build.mask, { mercy: this.points('mercy'), guile: this.points('guile'), valor: this.points('valor') }, this.build.rank); }
  get st() { return this.ch.steps[this.si]; }
  get kind() { return this.st.k; }
  get fighting() { return this.phase === 'act' && FIGHTS.has(this.kind); }
  get board() { return this.trial && BOARD_TRIALS.has(this.trial.kind) && this.phase === 'act' ? this.trial : null; }
  get progress() { return this.pit ? clamp(this.pit.n / 100, 0, 1) : this.done ? 1 : clamp((this.si + (this.phase === 'act' ? this.sub * 0.8 : this.phase === 'post' ? 0.9 : 0)) / this.ch.steps.length, 0, 1); }
  get ease() { return FEEL.adaptive && !this.pit ? Math.max(0.7, 1 - this.fails * 0.1) : 1; }
  get alive() { return this.foes.filter(f => f.st !== 'dead'); }
  get art() { return ARTS.find(a => a.id === this.build.art) || ARTS[2]; }

  // ------------------------------------------------------------------ bookmarks
  // Everything needed to pick this step up again: where it began, what was done in it, and how far the talk has run.
  snapshot() {
    const b = this.base; if (!b) return null;
    const r1 = v => Math.round(v * 10) / 10;
    const long = this.ops.length > 40;
    return { si: this.si, score: b.score, stats: b.stats, found: b.found, from: b.from, visits: b.visits, ops: long ? [] : this.ops.slice(), n: long ? 0 : this.adv,
      at: [r1(this.p.x), r1(this.p.z), r1(wrap(this.p.yaw))], goal: b.goal ? b.goal : [0, 0], met: !!b.goal };
  }
  op(code, i = 0, owed = 0) { this.ops.push(code * 16 + i + owed * 256); this.adv = 0; }
  // Plays the recorded actions of this step again without a sound.
  replay(R) {
    this.mute = true;
    const run = limit => { for (let i = 0; i < limit && this.talk && !this.line.menu; i++) this.advance(); };
    for (const o of R.ops || []) {
      const code = (o >> 4) & 15, i = o & 15;
      run(400);
      if (this.si !== R.si) break;
      this.owedAgain = o >> 8;
      if (code === 1) { if (!this.line?.menu) break; const o = this.line.opts[i]; if (!o || o.used) break; o.locked = false; this.choose(i); }
      else if (code === 2) {
        const m = this.marks[i]; if (!m || this.talk) break;
        const d = dist2(m, this.p) || 1, back = Math.min(d, m.r * 0.6), q = this.spot(m.x + (this.p.x - m.x) / d * back, m.z + (this.p.z - m.z) / d * back, 0.4);
        this.place(q.x, q.z, yawTo(q, m)); this.gatherParty(); this.visit(m);
      }
      else if (code === 3) { if (this.phase !== 'act' || this.talk) break; if (R.at) { const q = this.spot(R.at[0], R.at[1], 0.4); this.place(q.x, q.z, R.at[2]); this.gatherParty(); if (this.guide) Object.assign(this.guide.a, this.around(this.p, 0)); } this.complete(true); }
      else if (code === 4) { const k = this.pickups[i]; if (!k) break; if (k.kind === 'mote') { this.place(k.x, k.z); this.gatherParty(); } this.take(k); }
      else if (code === 5) { const D = this.trial; if (D?.kind !== 'deduce' || this.talk) break; D.clues.forEach((c, j) => { if (c.i === i) D.press(j); }); this.sub = D.progress; }
      else if (code === 6) { if (this.line?.menu !== 'debate') break; this.insight(); }
    }
    this.owedAgain = 0;
    if (this.si === R.si) run(Math.max(0, (R.n || 0) - this.adv));
    if (R.at && this.si === R.si && this.phase === 'act' && !this.talk && WALKS.has(this.kind) && !this.guide) {
      const q = this.spot(R.at[0], R.at[1], 0.4); this.place(q.x, q.z, R.at[2]); this.gatherParty();
    }
    this.mute = false; this.events = [{ type: 'step', i: this.si, resumed: true }];
    if (this.talk) this.emit('line', { l: this.line }); else if (this.phase === 'act') this.emit('go', { k: this.kind });
    if (this.done) this.emit('done');
    if (this.phase === 'load') this.emit('travel', { env: this.L.id });
  }

  gatherParty() { for (const a of this.actors) if (a.role === 'party' && !a.lead) { const s = this.slot(a.slot || 0); Object.assign(a, { x: s.x, z: s.z, y: this.L.ground(s.x, s.z) }); } }

  // ------------------------------------------------------------------ flow
  goto(i) {
    this.si = i; const st = this.st;
    this.talk = null; this.failed = null; this.clearInput();
    if (!this.L || this.L.id !== st.env) {
      this.L = buildLayout(st.env); this.phase = 'load'; this.actors = []; this.reset();
      this.place(this.L.spawn.x, this.L.spawn.z, this.L.spawn.yaw);
      this.p.who = st.play || 'hadrian'; this.visits = 0; this.base = null;
      if (this.resuming?.from) { const [x, z, yaw] = this.resuming.from; const q = this.spot(x, z, 0.3); this.place(q.x, q.z, yaw); this.visits = this.resuming.visits || 0; }
      this.emit('travel', { env: st.env });
      if (this.opts.instant) this.enter();
      return;
    }
    this.begin();
  }
  // The host calls this once the new place is ready.
  enter() {
    if (this.phase !== 'load') return;
    this.begin();
    if (this.resuming) { const R = this.resuming; this.resuming = null; this.replay(R); }
  }
  place(x, z, yaw) { const p = this.p; Object.assign(p, { x, z, y: this.L.ground(x, z), vx: 0, vz: 0, speed: 0 }); if (yaw !== undefined) p.yaw = yaw; }
  reset() {
    this.foes = []; this.allies = []; this.marks = []; this.pickups = []; this.bolts = []; this.hazards = []; this.near = null;
    this.ward = this.quarry = this.focus = this.debate = this.quiz = this.trial = this.guide = this.hub = null; this.clock = 0; this.alert = 0; this.sub = 0; this.stopT = this.slowT = this.perfectT = this.quietT = 0; this.endWait = 0; this.actT = 0;
    this.actors = this.actors.filter(a => a.role === 'npc' || a.role === 'party');
    this.reperk();
    const p = this.p; p.maxHp = Math.round(this.perks.hp); p.hp = p.maxHp;
    Object.assign(p, { act: null, actT: 0, inv: 0, rollCd: 0, cd: 0, cd2: 0, comboT: 0, vx: 0, vz: 0, speed: 0, crouch: false, pose: null, stance: null, drawn: false, shield: this.perks.shield, shieldT: 9, resolve: T.resolveStart, hold: 0, saved: false });
    this.dim = 0;
  }
  actor(id, x, z, extra = {}) {
    const g = { ...guise(id, this.ch.n, this.L.id), ...(this.guises?.[id] || {}) }; let an = this.L.anchors[id];
    if (an?.near && dist2(an, this.p) > an.near) an = an.alt;
    const a = { id: this.uid++, who: id, x, z, y: this.L.ground(x, z), yaw: 0, speed: 0, act: null, actT: 0, key: 0, role: 'npc', guise: g, ...extra };
    if (an && a.role === 'npc') Object.assign(a, { x: an.x, z: an.z, y: an.y ?? this.L.ground(an.x, an.z), yaw: an.yaw, fixed: true, sit: an.sit });
    if (this.late?.has(id) && a.role === 'npc') a.hidden = true;
    this.actors.push(a); return a;
  }
  present(id) { const g = guise(id, this.ch.n, this.L.id); return visible(id) && !g.off && canon(id) !== this.p.who; }
  find(id) { return this.actors.find(a => canon(a.who) === canon(id) && a.st !== 'dead' && !a.hidden); }
  spot(x, z, pad = 0.5) { return this.L.confine({ x, z }, pad); }

  // Choose where the next objective lies.
  pickStop(min = 6) {
    const L = this.L, p = this.p, list = L.stops.length ? L.stops : L.stopsFor(4);
    if (L.ordered) return { ...list[Math.min(list.length - 1, this.visits)] };
    const ok = list.filter(s => dist2(s, p) >= min);
    const pool = ok.length ? ok : list;
    return { ...pool[(this.visits + (this.ch.n % pool.length)) % pool.length] };
  }
  farStop() {
    const L = this.L, p = this.p, list = L.stops.length ? L.stops : L.stopsFor(4);
    if (L.ordered) return { ...list[Math.min(list.length - 1, this.visits)] };
    return { ...list.reduce((a, b) => (dist2(b, p) > dist2(a, p) ? b : a)) };
  }

  begin() {
    const st = this.st, p = this.p, k = st.k;
    this.r = rng(this.seed + this.si * 7919 + this.fails);
    this.ops = []; this.adv = 0; this.got = []; this.barks = [];
    this.base = { score: this.score, stats: STATS.map(s => this.stats[s]), found: this.found, from: [p.x, p.z, wrap(p.yaw)].map(v => Math.round(v * 10) / 10), visits: this.visits, goal: null };
    this.guises = {}; this.late = new Set();
    const met = new Set();
    for (const l of [...beats(st.pre), ...beats(st.items), ...beats(st.post)]) {
      if (l.as && l.as !== 'off') this.guises[l.w] = GUISE[l.as];
      if (l.cue === 'enter' && !met.has(l.who)) this.late.add(l.who);
      if (l.w || l.who) met.add(l.w || l.who);
    }
    this.reset();
    const hero = st.play || 'hadrian';
    if (hero !== p.who) { p.who = hero; this.actors = []; }
    const before = this.actors; this.actors = [];
    const keep = (id, x, z, extra) => {
      const old = before.find(a => a.who === id);
      if (old) { Object.assign(old, { act: null, speed: 0, hidden: false, left: false, mark: null, role: 'npc', stance: null, drawn: false, ...extra }); this.actors.push(old); return old; }
      return this.actor(id, x, z, extra);
    };
    // companions
    st.party.forEach((id, i) => {
      if (!this.present(id)) return;
      const q = this.slot(i); const a = keep(id, q.x, q.z, { role: 'party', slot: i });
      if (dist2(a, p) > 12) Object.assign(a, { x: q.x, z: q.z, y: this.L.ground(q.x, q.z) });
    });
    const target = MEET.has(k) ? st.a[0] : null;
    const fight = FIGHTS.has(k);
    this.goal = null;
    if (fight) {
      const A = this.L.arena;
      if (dist2(p, A) > A.r * 0.8) { const q = this.spot(A.x, A.z + A.r * 0.5); this.place(q.x, q.z, Math.PI); this.emit('cut'); for (const a of this.actors) { const s = this.slot(a.slot); Object.assign(a, { x: s.x, z: s.z, y: this.L.ground(s.x, s.z) }); } }
      p.yaw = yawTo(p, A);
    }
    if (target) {
      const an = this.L.anchors[target], old = before.find(a => a.who === target);
      let at;
      if (an) at = this.approach(an);
      else if (this.resuming?.met) at = this.spot(this.resuming.goal[0], this.resuming.goal[1], 0.3);
      else if (old && dist2(old, p) < 30 && !(old.role === 'party' && this.visits === 0)) at = { x: old.x, z: old.z };
      else if (this.L.ring && k === 'debate') at = this.ringSpot(0, 3);
      else at = this.pickStop();
      this.goal = { x: at.x, z: at.z, y: this.L.ground(at.x, at.z) };
      this.base.goal = [Math.round(at.x * 10) / 10, Math.round(at.z * 10) / 10];
      const a = keep(target, at.x, at.z, { role: st.party.includes(target) ? 'party' : 'npc', lead: true, hidden: false });
      if (!a.fixed) a.yaw = yawTo(a, p);
      this.goal.npc = a;
      for (const id of castOf(st)) if (id !== target && this.present(id) && !this.find(id)) this.gather(id, this.goal, keep);
    } else if (STILL.has(k)) {
      for (const id of castOf(st)) if (this.present(id) && !this.find(id)) this.gather(id, p, keep);
      // anyone left far behind comes forward
      for (const a of this.actors) if (!a.fixed && dist2(a, p) > 9) { const q = this.around(p, this.actors.indexOf(a)); Object.assign(a, { x: q.x, z: q.z, y: this.L.ground(q.x, q.z) }); }
      const an = this.actors.find(a => a.fixed);
      if (an && dist2(an, p) > 14) { const q = this.approach(an); this.place(q.x, q.z, yawTo(q, an)); for (const a of this.actors) if (!a.fixed) { const s = this.around(p, this.actors.indexOf(a)); Object.assign(a, { x: s.x, z: s.z, y: this.L.ground(s.x, s.z) }); } }
    } else if (k === 'search') {
      for (const id of speakers([...st.pre, ...st.post])) if (this.present(id) && !this.find(id) && before.some(a => a.who === id)) keep(id, 0, 0, {});
    } else {
      for (const id of speakers(st.pre)) if (this.present(id) && !this.find(id) && id !== st.a[0]) this.gather(id, p, keep);
      if (k === 'follow' && !this.find(st.a[0])) { const a = this.gather(st.a[0], p, keep); a.hidden = false; }
      if ((k === 'duel' || k === 'doom' || k === 'boss') && FOES[st.a[0]]) {
        const A = this.L.arena, q = this.spot(lerp(p.x, A.x, 0.5) + Math.sin(p.yaw) * 3, lerp(p.z, A.z, 0.5) + Math.cos(p.yaw) * 3, 1);
        const a = keep(st.a[0], q.x, q.z, { role: 'npc' }); Object.assign(a, { x: q.x, z: q.z, y: this.L.ground(q.x, q.z), yaw: yawTo(q, p) });
      }
    }
    for (const a of this.actors) if (a !== this.goal?.npc) a.lead = false;
    if (MEET.has(k) || ['go', 'follow', 'escape', 'sneak', 'chase'].includes(k)) this.visits++;
    this.phase = 'pre';
    this.emit('step', { i: this.si });
    // On the way to meet someone, what is said beforehand is said on arrival.
    if (MEET.has(k)) this.start();
    else this.say(this.si === 0 && this.openSaid ? [this.ch.open, ...st.pre] : st.pre, () => this.start());
  }
  approach(an) {
    const d = an.z < this.L.bounds.z0 ? 0 : 6;
    const q = this.spot(an.x + Math.sin(an.yaw) * d, an.z + Math.cos(an.yaw) * d, 0.8);
    return q;
  }
  slot(i) {
    const p = this.p, a = p.yaw + Math.PI + (i % 2 ? 1 : -1) * (0.7 + (i >> 1) * 0.35), d = T.followGapM + (i >> 1) * 0.9;
    return this.spot(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d);
  }
  ringSpot(i, n) { const R = this.L.ring, a = Math.PI + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI * 1.5 / Math.max(3, n)); return this.spot(R.x + Math.sin(a) * R.rx, R.z + Math.cos(a) * R.rz); }
  around(c, i) {
    const R = this.L.ring;
    if (R && dist2(c, R) < 9) for (let j = 0; j < 10; j++) { const q = this.ringSpot(j + 1, 8); if (dist2(q, this.p) > 1.4 && !this.actors.some(a => dist2(a, q) < 1.2)) return q; }
    const base = c === this.p ? this.p.yaw : yawTo(c, this.p) + Math.PI;
    for (let j = 0; j < 24; j++) {
      const n = i + j, a = base + (n % 2 ? 1 : -1) * (0.55 + ((n >> 1) % 5) * 0.55), d = 2.6 + Math.floor(n / 10) * 1.3 + (j > 11 ? 1 : 0);
      const q = this.spot(c.x + Math.sin(a) * d, c.z + Math.cos(a) * d);
      if (dist2(q, c) > 1.5 && dist2(q, this.p) > 1.3 && !this.actors.some(o => dist2(o, q) < 1.1)) return q;
    }
    return this.spot(c.x + 1.5, c.z + 1);
  }
  gather(id, c, keep) {
    let q = this.around(c, this.actors.length);
    if (CAST[id]?.rig === 'spider') { // a great machine keeps its distance
      const a = yawTo(c, q);
      for (let j = 0; j < 12; j++) { const b = a + j * 0.52, w = this.spot(c.x + Math.sin(b) * 7, c.z + Math.cos(b) * 7, 2.5); if (dist2(w, this.p) > 5.5) { q = w; break; } }
    }
    const a = keep ? keep(id, q.x, q.z, {}) : this.actor(id, q.x, q.z);
    if (!a.fixed) a.yaw = yawTo(a, this.p);
    return a;
  }

  // ------------------------------------------------------------------ staging
  cue(c) {
    if (c.fx) {
      if (c.fx === 'dark') this.dim = 1; else if (c.fx === 'light') this.dim = 0;
      this.emit('fx', { fx: c.fx }); return;
    }
    const me = canon(c.who) === this.p.who;
    let a = me ? this.p : this.actors.find(o => canon(o.who) === canon(c.who) && o.st !== 'dead');
    if (!a) { if (!this.present(c.who) || c.cue === 'leave') return; a = this.gather(c.who, this.p); }
    if (c.cue === 'enter') { a.hidden = false; this.emit('cue', { a, cue: c.cue }); return; }
    if (c.cue === 'leave') { if (!me) { a.hidden = true; a.left = true; this.emit('cue', { a, cue: c.cue }); } return; }
    a.hidden = false;
    if (HOLDS.has(c.cue)) a.stance = c.cue;
    else if (c.cue === 'fall') a.stance = 'down';
    else if (c.cue === 'rise' || c.cue === 'stand') a.stance = null;
    else if (c.cue === 'draw') a.drawn = true;
    else if (c.cue === 'sheathe') a.drawn = false;
    this.emit('cue', { a, cue: c.cue });
  }

  // ------------------------------------------------------------------ dialogue
  dur(l) {
    const v = l.v && this.ch.vo?.[l.v];
    return v ? v[2] / 1000 : Math.max(T.lineMinS, l.t.length * T.linePerCharS);
  }
  // Folds cues into the line that follows them.
  seq(list) {
    const q = []; let cues = [];
    for (const x of list) {
      if (!x) continue;
      if (x.cue || x.fx) { cues.push(x); continue; }
      let e = x;
      if (isChoice(x)) e = { menu: 'choice', q: x.q, w: x.w, e: x.e, t: x.t, v: x.v, opts: x.c.map(c => ({ t: c.t, g: c.g, c, need: c.need, locked: !!c.need && this.points(c.g) < c.need })) };
      if (cues.length) { e = { ...e, cues }; cues = []; }
      q.push(e);
    }
    if (cues.length) q.tail = cues;
    return q;
  }
  say(seq, then, o = {}) {
    const q = this.seq(seq);
    const end = q.tail ? () => { q.tail.forEach(c => this.cue(c)); then?.(); } : then;
    if (!q.length) { end?.(); return; }
    this.clearInput(); this.p.vx = this.p.vz = this.p.speed = 0;
    if (this.p.act && this.p.act !== 'down') this.setAct(this.p, null);
    // an aside already under way carries on without starting over
    const carry = this.bark && seq[0] === this.bark ? Math.max(0, this.dur(this.bark) + 0.2 - this.barkT) : -1;
    if (this.bark) {
      if (carry < 0 && this.kind === 'search' && this.barkT > 1.5 && !this.mute) this.barks.unshift({ l: this.bark }); // heard out after this clue
      this.bark = null; this.emit('bark', { l: null, kept: carry >= 0 });
    }
    this.talk = { q, i: 0, n: 0, t: 0, then: end, ...o };
    this.show(carry);
  }
  // Asides not yet heard when the walk ends are spoken at the head of what follows.
  // How many there are rides along in the bookmark, so that a replay says the same.
  owed() {
    const k = this.kind, mid = this.st.mid || [];
    let code = 0;
    if (this.mute) { code = this.owedAgain || 0; this.owedAgain = 0; }
    else if (this.quick === 1 && !this.opts.brief && WALKS.has(k)) {
      const left = [...(this.bark && this.barkT > 1 ? [this.bark] : []), ...this.barks.map(b => b.l)];
      const mem = Math.min(7, left.filter(l => l.h).length), ban = Math.min(7, left.filter(l => mid.includes(l)).length);
      code = (left.includes(this.ch.open) ? 1 : 0) + mem * 2 + ban * 16 + (left.length && left[0] === this.bark && mid.includes(left[0]) ? 128 : 0);
      if (!ban) code &= 127;
    }
    const mem = (code >> 1) & 7, ban = (code >> 4) & 7;
    const a = [...(code & 1 && this.ch.open ? [this.ch.open] : []), ...(mem ? this.got.slice(-mem) : [])], b = ban ? mid.slice(-ban) : [];
    this.got = []; this.barks = [];
    return { code, lines: code & 128 ? [...b.slice(0, 1), ...a, ...b.slice(1)] : [...a, ...b] };
  }
  get line() { return this.talk ? this.talk.q[this.talk.i] : null; }
  stage(l) {
    if (l.cues && !l.cued) {
      l.cued = true; for (const c of l.cues) this.cue(c);
      // whoever takes aim turns on the one who falls
      const body = c => (canon(c.who) === this.p.who ? this.p : this.find(c.who));
      const aim = l.cues.find(c => c.cue === 'aim'), hit = l.cues.find(c => c.cue === 'fall' || c.cue === 'stagger');
      const a = aim && body(aim), b = hit && body(hit);
      if (a && b && a !== b) { a.yaw = yawTo(a, b); a.mark = b; if (a === this.p) a.face = a.yaw; }
    }
    if (l.menu === 'choice') for (const o of l.opts) o.locked = !!o.need && this.points(o.g) < o.need;
    if (l.w && l.w !== 'narr' && l.as !== 'off' && this.present(l.w) && !this.find(l.w)) {
      const hid = this.actors.find(a => a.who === l.w && a.hidden);
      if (hid) { if (!hid.left) hid.hidden = false; } else this.gather(l.w, this.p);
    }
  }
  show(carry = -1) {
    const tk = this.talk, l = this.line; tk.t = Math.max(0, carry); tk.n++; tk.len = l.menu ? 0 : this.dur(l);
    this.stage(l);
    if (!l.menu) { this.log.push(l); if (this.log.length > 60) this.log.shift(); }
    const sp = this.speaker();
    if (sp && sp !== this.p && !this.p.pose && !this.p.stance) this.p.face = yawTo(this.p, sp);
    this.emit('line', carry >= 0 ? { l, again: true } : { l });
  }
  speaker() {
    const l = this.line || this.bark; if (!l) return null;
    if (l.menu) return this.goal?.npc || null;
    if (l.w === 'narr' || l.as === 'off') return null;
    return canon(l.w) === this.p.who ? this.p : this.find(l.w) || null;
  }
  advance() {
    const tk = this.talk; if (!tk || this.line.menu) return;
    tk.i++; this.adv++;
    if (tk.i < tk.q.length) { this.show(); return; }
    this.talk = null; this.p.face = undefined; this.emit('talkEnd'); tk.then?.();
  }
  skipTalk() {
    const tk = this.talk; if (!tk) return;
    while (this.talk === tk && !this.line.menu) {
      if (tk.i + 1 < tk.q.length) { tk.i++; this.adv++; this.stage(this.line); if (!this.line.menu) this.log.push(this.line); } else { this.advance(); return; }
    }
    if (this.log.length > 60) this.log.splice(0, this.log.length - 60);
    if (this.talk === tk) this.show();
  }
  insert(...ls) {
    const q = this.seq(ls);
    if (q.tail) q.tail.forEach(c => this.cue(c));
    if (!q.length) { this.talk.q[this.talk.i] = { ...this.line, menu: null, t: '' }; this.advance(); return; }
    this.talk.q.splice(this.talk.i + 1, 0, ...q); this.talk.i++; this.show();
  }
  // Strike one weak argument from a debate.
  insight() {
    const m = this.line, D = this.debate;
    if (m?.menu !== 'debate' || !D?.insight) return false;
    const o = m.opts.find(x => !x.used && !x.c.ok); if (!o) return false;
    o.used = true; o.seen = true; D.insight--; this.op(6); this.talk.n++;
    this.emit('insight'); this.emit('line', { l: m, again: true });
    return true;
  }
  choose(i) {
    const m = this.line; if (!m?.menu) return;
    const o = m.opts[i]; if (!o || o.used) return;
    if (o.locked) { this.emit('deny'); return; }
    this.op(1, i);
    const said = o.c?.v ? { w: o.c.w, e: o.c.e, t: o.c.t, v: o.c.v } : null;
    if (m.menu === 'choice') {
      this.stats[o.g]++; this.emit('virtue', { g: o.g });
      this.insert(said, ...(o.c.more || []));
    } else if (m.menu === 'debate') {
      const D = this.debate; o.used = true;
      if (o.c.ok) { D.got++; this.stats.right++; this.add(T.scoreRight); this.emit('right'); }
      else { D.miss++; this.emit('wrong'); }
      this.sub = D.got / D.need;
      this.insert(said, ...(o.c.more || []), D.got < D.need ? { ...m } : null);
    } else if (m.menu === 'ask') {
      const H = this.hub;
      if (o.leave) { this.insert(); return; }
      o.used = true; H.got++; this.add(T.scoreTopic); this.sub = Math.min(1, H.got / H.need);
      const left = H.opts.some(x => !x.used);
      this.insert(...o.c.more, left ? this.hubMenu() : null);
    } else if (m.menu === 'quiz') {
      if (o.c.ok) { if (!m.missed) { this.stats.right++; this.add(T.scoreRight); } this.emit('right'); this.quiz++; this.sub = this.quiz / this.st.items.length; this.insert(); }
      else { o.used = true; m.missed = true; this.emit('wrong'); this.talk.n++; this.emit('line', { l: m, again: true }); }
    }
  }
  hubMenu() {
    const H = this.hub;
    return { menu: 'ask', q: this.st.o, opts: H.got >= H.need ? [...H.opts, { t: 'That will do for now.', leave: true, c: { ok: true } }] : H.opts.slice() };
  }

  // ------------------------------------------------------------------ objectives
  start() {
    const st = this.st, k = st.k, p = this.p, L = this.L;
    this.phase = 'act'; this.actT = 0; this.sub = 0;
    const mark = (q, o) => { const m = { i: this.marks.length, x: q.x, z: q.z, y: L.ground(q.x, q.z), done: false, ...o }; this.marks.push(m); return m; };
    if (k === 'here') { this.complete(true); return; }
    // an opening aside from the memoirist, spoken over the first steps
    if (this.si === 0 && this.ch.open && !this.opened && !this.openSaid) { this.opened = true; this.barks.push({ l: this.ch.open }); }
    for (const l of st.mid || []) this.barks.push({ l, mid: true });
    this.midN = st.mid?.length || 0;
    const trial = { seed: this.seed + this.si, ease: this.diff.focus * (1 + this.perks.window * 1.5), emit: (type, d) => this.trialEvent(type, d) };
    if (MEET.has(k)) mark(this.goal, { kind: 'meet', npc: this.goal.npc, label: nameOf(st.a[0]), r: CAST[st.a[0]]?.rig === 'spider' ? 6.5 : this.goal.npc.fixed ? 3.5 : T.interactM });
    else if (k === 'search') {
      const n = st.items.length, pts = this.spread(n);
      st.items.forEach((it, i) => {
        let npc = null; const f = it.more.find(x => x.w) || {};
        if (!it.prop && f.w && f.w !== 'narr' && f.as !== 'off' && f.w !== p.who && this.present(f.w) && !this.find(f.w)) { npc = this.actor(f.w, pts[i].x, pts[i].z); npc.yaw = yawTo(npc, p); }
        mark(pts[i], { kind: 'look', label: it.h, it, npc, prop: it.prop, r: T.interactM });
      });
    } else if (k === 'go') mark(this.farStop(), { kind: 'go', label: st.o, r: T.arriveM, auto: true });
    else if (k === 'follow') this.initGuide(mark);
    else if (k === 'collect') this.spread(+st.a[0] || 3).forEach(q => this.pickups.push({ id: this.uid++, x: q.x, z: q.z, y: L.ground(q.x, q.z) + 1.2, kind: 'mote' }));
    else if (k === 'focus') this.focus = { need: +st.a[0] || 1, got: 0, miss: 0, t: -0.4, per: T.focusPeriodS, win: T.focusWindowS * this.diff.focus + this.perks.window };
    else if (k === 'struggle') this.trial = new Struggle(+st.a[0] || 1, trial);
    else if (k === 'steady') this.trial = new Steady(+st.a[0] || 1, trial);
    else if (k === 'puzzle') this.trial = new PUZZLES[st.a[0]](trial);
    else if (k === 'deduce') this.trial = new Deduce(st.items, { ...trial, found: it => this.deduced(it) });
    else if (k === 'escape' || k === 'sneak' || k === 'chase') this.initRun(mark);
    else if (FIGHTS.has(k)) this.initFight();
    if (k === 'focus') p.pose = /raise your hand/i.test(st.o) ? 'hail' : null;
    p.stance = null;
    for (const a of this.actors) if (a.role === 'party' || FIGHTS.has(k)) { a.stance = null; a.drawn = false; }
    if (FIGHTS.has(k)) p.drawn = false;
    for (const l of this.loreFor[this.si] || []) {
      // off to one side of the way, so that finding it is a small detour
      const g = this.marks[0] || p, u = 0.3 + this.r() * 0.5, c = { x: lerp(p.x, g.x, u), z: lerp(p.z, g.z, u) }, d = 4 + this.r() * 4;
      const a = (dist2(p, g) > 1 ? yawTo(p, g) + (this.r() < 0.5 ? 1.57 : -1.57) + this.r.range(-0.5, 0.5) : this.r() * 6.28);
      let q = this.spot(c.x + Math.sin(a) * d, c.z + Math.cos(a) * d, 0.8);
      if (L.blocked(q.x, q.z, 0.5)) q = this.spot(c.x, c.z, 0.8);
      if (this.found & (1 << l.i)) continue;
      this.pickups.push({ id: this.uid++, x: q.x, z: q.z, y: L.ground(q.x, q.z) + 1.1, kind: 'lore', l });
    }
    this.emit('go', { k });
  }
  trialEvent(type, d = {}) {
    if (type === 'focus' && d.ok && d.perfect) { this.stats.perfect++; this.add(T.scorePerfect, 'Perfect'); }
    this.emit(type, d);
  }
  deduced(it) {
    const D = this.trial;
    if (it.ok) { this.op(5, this.st.items.indexOf(it)); this.stats.right++; this.add(T.scoreRight); }
    this.sub = D.progress;
    const last = it.ok && D.got >= D.need;
    this.say(it.more, () => { if (last) this.complete(); });
  }
  press(i, d) { if (this.trial?.press && !this.talk && this.phase === 'act') { this.trial.press(i, d); if (this.trial) this.sub = this.trial.progress; } }
  stepTrial(dt, inp) {
    const tr = this.trial;
    this.follow(dt);
    tr.step(dt * this.quick, inp);
    if (this.trial !== tr) return;
    this.sub = clamp(tr.progress, 0, 1);
    if (tr.done && !this.talk) {
      if (tr.kind === 'deduce') { this.complete(); return; }
      if (BOARD_TRIALS.has(tr.kind)) { this.solvedT = (this.solvedT || 0) + dt * this.quick; if (this.solvedT < 0.9) return; this.solvedT = 0; this.add(T.scorePuzzle, 'Solved'); }
      this.complete();
    }
  }
  spread(n) {
    const L = this.L, p = this.p, out = [];
    const cand = [...L.stops.slice(1), ...L.stops.slice(0, 1), ...L.stopsFor(n + 4)];
    for (const gap of [4, 2.5, 1]) for (const s of cand) {
      if (out.length >= n) break;
      if (dist2(s, p) < gap || out.some(o => dist2(o, s) < gap)) continue;
      out.push({ x: s.x, z: s.z });
    }
    while (out.length < n) out.push(this.spot(p.x + out.length - 1, p.z - 2));
    return out;
  }
  visit(m) {
    if (!m || m.done || this.talk || this.phase !== 'act') return;
    // clues examined along the way only pause an aside; the last of them settles it
    const owed = m.kind === 'meet' || (m.kind === 'look' && this.marks.every(x => x.done || x === m)) ? this.owed() : { code: 0, lines: [] };
    if (m.kind !== 'go') this.op(2, m.i, owed.code);
    m.done = true; this.near = null; const st = this.st;
    this.emit('visit', { m });
    if (m.kind === 'look') {
      this.sub = this.marks.filter(x => x.done).length / this.marks.length; this.add(T.scoreStep / 2);
      const [f, ...rest] = m.it.more;
      this.say([...owed.lines, ...(f?.w ? [{ ...f, h: m.it.h }, ...rest] : m.it.more)], () => { if (this.marks.every(x => x.done)) this.complete(); });
    } else if (m.kind === 'meet') {
      this.phase = 'pre'; this.pickups = [];
      this.say([...owed.lines, ...st.pre], () => {
        if (st.k === 'debate') {
          const opts = st.items.map(c => ({ t: c.t, c, k: this.r() })).sort((a, b) => a.k - b.k);
          this.debate = { need: Math.min(+st.a[1] || 1, st.items.filter(c => c.ok).length), got: 0, miss: 0, insight: this.perks.insight };
          this.phase = 'act';
          this.say([{ menu: 'debate', q: st.o, opts }], () => this.complete());
        } else if (st.k === 'ask') {
          this.hub = { need: Math.min(+st.a[1] || 1, st.items.length), got: 0, opts: st.items.map(c => ({ t: c.h, c })) };
          this.phase = 'act';
          this.say([this.hubMenu()], () => this.complete());
        } else if (st.k === 'quiz') {
          this.quiz = 0; this.phase = 'act';
          this.say(st.items.map(it => ({ menu: 'quiz', q: it.t, w: it.w, e: it.e, t: it.t, v: it.v, opts: it.c.map(c => ({ t: c.t, c, k: this.r() })).sort((a, b) => a.k - b.k) })), () => this.complete());
        } else this.complete(true);
      });
    } else this.complete();
  }
  complete(quiet, owed) {
    const st = this.st;
    if (this.phase === 'act' && !MEET.has(st.k) && st.k !== 'search' && st.k !== 'collect' && st.k !== 'deduce') { owed = this.owed(); this.op(3, 0, owed.code); }
    this.phase = 'post'; this.sub = 1; this.clearInput();
    this.pickups = []; this.bolts = []; this.hazards = []; this.marks = []; this.near = null; this.focus = null; this.trial = null; this.solvedT = 0; this.quietT = 0; this.p.pose = null; this.p.crouch = false; this.p.hold = 0;
    this.barks = [];
    let after0 = owed?.lines.length ? [...owed.lines, ...st.post] : st.post;
    if (this.told[this.si]) { const j = after0.findIndex(x => x.w === 'narr' && !x.c); after0 = [...after0.slice(0, j + 1), ...this.told[this.si], ...after0.slice(j + 1)]; }
    if (this.bark && after0[0] !== this.bark) { this.bark = null; this.emit('bark', { l: null }); }
    this.add(T.scoreStep);
    if (!quiet) this.emit('cleared', { k: st.k });
    if (this.p.act) this.setAct(this.p, null);
    this.p.vx = this.p.vz = this.p.speed = 0;
    // the fallen are cleared away; a beaten rival stays to speak
    const after = speakers(st.post);
    for (const a of this.actors) {
      if (a.role === 'foe') { if (a.boss && after.includes(a.who)) Object.assign(a, { role: 'npc', st: null, act: null, boss: false }); else a.gone = true; }
      else if (a.role === 'guard' || a.role === 'quarry') a.gone = true;
      else if (a.role === 'guide') Object.assign(a, { role: st.party.includes(a.who) ? 'party' : 'npc', act: null });
      else if (a.role === 'ally' || a.role === 'ward' || a.role === 'watch') Object.assign(a, { role: 'party', act: null });
    }
    this.actors = this.actors.filter(a => !a.gone); this.foes = []; this.allies = []; this.ward = this.quarry = this.guide = null; this.debate = this.quiz = this.hub = null;
    for (const id of after) if (this.present(id) && !this.find(id)) this.gather(id, this.p);
    this.say(after0, () => this.next());
  }
  next() {
    this.fails = 0;
    if (this.si + 1 < this.ch.steps.length) this.goto(this.si + 1);
    else this.finish();
  }
  finish() {
    if (this.done) return;
    this.add(T.scoreClear); if (!this.stats.hits && this.ch.steps.some(s => FIGHTS.has(s.k))) this.add(T.scoreFlawless, 'Untouched');
    if (this.bark) { this.bark = null; this.emit('bark', { l: null }); }
    this.done = true; this.phase = 'done'; this.emit('done');
  }
  fail(why) { if (this.done || this.failed) return; this.failed = why; this.clearInput(); this.endT = 0; this.setAct(this.p, this.kind === 'sneak' || this.kind === 'chase' ? null : 'down'); this.emit('fail', { why }); }
  retry() {
    if (!this.failed) return;
    // choices made before the fight stand; nothing is earned twice
    this.score = this.base.score; STATS.forEach((k, i) => { this.stats[k] = this.base.stats[i]; });
    const pre = this.ops.filter(o => ((o >> 4) & 15) === 1);
    this.fails++; this.failed = null; this.actors = []; this.visits = this.base.visits; this.barks = [];
    this.place(this.L.spawn.x, this.L.spawn.z, this.L.spawn.yaw); this.begin();
    this.mute = true;
    for (let n = 0; this.talk && this.phase === 'pre' && n < 400; n++) {
      if (!this.line.menu) { this.advance(); continue; }
      const o = pre.shift(); if (o === undefined) break; this.choose(o & 15);
    }
    this.mute = false;
    this.emit(this.talk ? 'line' : 'go', this.talk ? { l: this.line } : { k: this.kind });
  }
  skipStep() { if (this.done || this.phase === 'load') return; this.talk = null; this.failed = null; this.barks = []; if (this.bark) { this.bark = null; this.emit('bark', { l: null }); } this.emit('talkEnd'); this.actors = this.actors.filter(a => a.role === 'party'); this.next(); }
  setAct(a, act, extra) { a.act = act; a.actT = 0; a.key++; if (extra) Object.assign(a, extra); }

  // ------------------------------------------------------------------ frame
  step(dt, inp = NO_INPUT) {
    if (this.phase === 'load') return;
    this.t += dt;
    if (this.talk) {
      this.talk.t += dt; this.idle(dt);
      const l = this.line;
      if (this.auto && !l.menu && !this.hold && this.talk.t > this.talk.len + T.lineGapS) this.advance();
      return;
    }
    if (this.done || this.failed) { this.endT += dt; this.p.actT += dt; for (const a of this.actors) { a.actT += dt; a.speed = damp(a.speed, 0, 8, dt); } return; }
    if (this.stopT > 0) { this.stopT -= dt; this.queue(inp); return; }
    if (this.slowT > 0) { this.slowT -= dt; inp = this.takeQueued(inp); dt *= T.slowMoScale; }
    else if (this.held) inp = this.takeQueued(inp);
    this.actT += dt;
    this.narrate(dt);
    const k = this.kind;
    if (FIGHTS.has(k)) this.stepFight(dt, inp);
    else if (k === 'focus') this.stepFocus(dt, inp);
    else if (this.trial) this.stepTrial(dt, inp);
    else if (k === 'escape' || k === 'sneak' || k === 'chase') this.stepRun(dt, inp);
    else this.stepWalk(dt, inp);
  }
  // Presses made during hit stop are kept for the next live step.
  queue(inp) { for (const k of ['actP', 'altP', 'dodgeP', 'specialP', 'useP', 'artP']) if (inp[k]) (this.held ||= {})[k] = true; }
  takeQueued(inp) { if (!this.held) return inp; const o = { ...inp, ...this.held }; this.held = null; return o; }
  clearInput() { this.buffer = null; this.held = null; }
  narrate(dt) {
    if (this.bark) { this.barkT -= dt * (this.quick > 1 ? 8 : 1); if (this.barkT <= 0 && !(this.hold && this.barkT > -4)) { this.bark = null; this.barkGap = T.banterGapS; this.emit('bark', { l: null }); } return; }
    if (this.barkGap > 0) { this.barkGap -= dt * this.quick; return; }
    const b = this.barks[0];
    if (!b || this.t < 0.8) return;
    // in a fight, asides are spread across the action
    if (b.mid && FIGHTS.has(this.kind)) { const left = this.barks.filter(x => x.mid).length, i = this.midN - left; if (this.sub < (i + 0.3) / (this.midN + 0.5) && this.actT < 3 + i * 8) return; }
    this.barks.shift(); this.bark = b.l; this.barkT = this.dur(b.l) + 0.2;
    if (b.mid) this.log.push(b.l);
    this.emit('bark', { l: b.l });
  }
  idle(dt) {
    const p = this.p, sp = this.speaker();
    if (p.face !== undefined && !p.stance) p.yaw = turn(p.yaw, p.face, 6, dt);
    for (const a of this.actors) {
      a.actT += dt; a.speed = damp(a.speed, 0, 10, dt);
      if (a.fixed || a.stance === 'down' || a.stance === 'lie' || a.stance === 'sit' || (a.stance === 'aim' && a.mark)) continue;
      if (a.role === 'party' && dist2(a, p) > 5 && !a.stance) { const s = this.slot(a.slot || 0); this.walkTo(a, s.x, s.z, 4, dt, 0.5); continue; }
      const to = !sp || a === sp ? p : sp;
      if (dist2(a, p) < 12) a.yaw = turn(a.yaw, yawTo(a, to), 5, dt);
    }
  }

  // ------------------------------------------------------------------ following a guide
  initGuide(mark) {
    const st = this.st, p = this.p, L = this.L;
    let g = this.farStop();
    if (dist2(g, p) < 10 && !L.ordered) { const alt = [L.spawn, ...L.stops].reduce((a, b) => (dist2(b, p) > dist2(a, p) ? b : a)); g = { x: alt.x, z: alt.z }; }
    const a = this.find(st.a[0]) || this.gather(st.a[0], p);
    Object.assign(a, { role: 'guide', hidden: false, fixed: false, sit: false, stance: null });
    if (dist2(a, p) > 8) { const q = this.around(p, 0); Object.assign(a, { x: q.x, z: q.z, y: L.ground(q.x, q.z) }); }
    const path = clearWay(L, a, g) ? [{ x: g.x, z: g.z }] : findPath(L, a, g);
    let len = 0, prev = a; for (const q of path) { len += dist2(prev, q); prev = q; }
    const talk = (st.mid || []).reduce((s, l) => s + this.dur(l) + T.banterGapS, 0);
    // walk slowly enough for the conversation, within reason
    const mps = clamp(talk ? len / (talk + 1) : T.guideMps, 1.7, T.guideMps + 0.8);
    this.guide = { a, path, len: Math.max(1, len), gone: 0, mps, wait: false, stuck: 0, end: false, goal: g };
    mark(g, { kind: 'go', label: st.o, r: T.arriveM, auto: true, hidden: true });
  }
  stepGuide(dt) {
    const G = this.guide, a = G.a, p = this.p, d = dist2(a, p);
    if (!G.wait && d > T.guideWaitM && dist2(p, G.goal) > dist2(a, G.goal)) G.wait = true;
    else if (G.wait && (d < T.guideResumeM || dist2(p, G.goal) < dist2(a, G.goal))) G.wait = false;
    if (G.end || G.wait) { a.speed = damp(a.speed, 0, 10, dt); a.yaw = turn(a.yaw, yawTo(a, p), 5, dt); }
    else {
      while (G.path.length > 1 && dist2(G.path[0], a) < 0.7) G.path.shift();
      const to = G.path[Math.min(2, G.path.length - 1)], ox = a.x, oz = a.z;
      const arrived = this.walkTo(a, to.x, to.z, G.mps * (this.quick > 1 ? 3 : 1) * (d < 3 && p.speed > 4 ? 1.3 : 1), dt, 0.4);
      const moved = Math.hypot(a.x - ox, a.z - oz); G.gone += moved;
      G.stuck = moved < dt * 0.3 ? G.stuck + dt : 0;
      if ((arrived && G.path.length <= 1) || dist2(a, G.goal) < 0.8) G.end = true;
      else if (G.stuck > 1.5) { // hop past whatever caught it
        const q = G.path.splice(0, 4).at(-1); Object.assign(a, { x: q.x, z: q.z, y: this.L.ground(q.x, q.z) }); G.stuck = 0;
        if (!G.path.length) G.end = true;
      }
      if (G.end) this.marks[0].hidden = false;
    }
    this.sub = G.end ? 1 : clamp(G.gone / G.len, 0, 0.95);
    // the walk ends once both have arrived; whatever is left to say is said there
    if (G.end && d < 5) this.complete();
  }

  // ------------------------------------------------------------------ locomotion
  wish(inp) {
    // camera-relative: mz forward, mx right. yaw is the direction the camera looks.
    const fx = Math.sin(inp.yaw), fz = Math.cos(inp.yaw), l = Math.hypot(inp.mx, inp.mz), k = l > 1 ? 1 / l : 1;
    return { x: (fx * inp.mz - fz * inp.mx) * k, z: (fz * inp.mz + fx * inp.mx) * k, m: Math.min(1, l) };
  }
  move(dt, inp, top, lock = false) {
    const p = this.p, w = this.wish(inp);
    if (p.act === 'roll') {
      if (p.actT < T.rollS) { p.vx = Math.sin(p.rollYaw) * T.rollMps; p.vz = Math.cos(p.rollYaw) * T.rollMps; }
      else { p.vx *= 0.45; p.vz *= 0.45; this.setAct(p, null); p.rollCd = T.rollCooldownS; }
    } else {
      const tx = lock ? 0 : w.x * top, tz = lock ? 0 : w.z * top;
      const speeding = Math.hypot(tx, tz) > Math.hypot(p.vx, p.vz) - 0.01 && (tx || tz);
      const turning = tx * p.vx + tz * p.vz < 0;
      const rate = (Math.max(top, 3) / (speeding ? T.accelS : T.stopS)) * (turning ? T.turnBoost : 1) * dt;
      const dx = tx - p.vx, dz = tz - p.vz, d = Math.hypot(dx, dz);
      if (d <= rate) { p.vx = tx; p.vz = tz; } else { p.vx += dx / d * rate; p.vz += dz / d * rate; }
      if (!lock && w.m > 0.1) p.yaw = turn(p.yaw, Math.atan2(w.x, w.z), T.turnPerS, dt);
    }
    const ox = p.x, oz = p.z;
    p.x += p.vx * dt; p.z += p.vz * dt;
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
  follow(dt) {
    const p = this.p;
    for (const a of this.actors) {
      a.actT += dt;
      if (a.role === 'party' && !a.lead) {
        const d = dist2(a, p), s = this.slot(a.slot || 0);
        if (d > 25) { Object.assign(a, { x: s.x, z: s.z, y: this.L.ground(s.x, s.z) }); continue; }
        if (d > T.followGapM + 1 || (a.speed > 0.5 && dist2(a, s) > 0.8)) this.walkTo(a, s.x, s.z, clamp(d * 1.3, 2, 8.5), dt, 0.6);
        else { a.speed = damp(a.speed, 0, 10, dt); a.yaw = turn(a.yaw, yawTo(a, p), 3, dt); }
      } else if (a.role === 'npc' || a.lead) { a.speed = damp(a.speed, 0, 10, dt); if (!a.fixed && !a.stance && dist2(a, p) < 8) a.yaw = turn(a.yaw, yawTo(a, p), 4, dt); }
    }
  }
  collect(dt) {
    const p = this.p;
    for (const k of this.pickups) {
      if (k.got) continue;
      const d = dist2(k, p);
      if (d < T.magnetM) { const s = Math.min(1, dt * 9); k.x += (p.x - k.x) * s; k.z += (p.z - k.z) * s; }
      if (d < T.pickupM) this.take(k);
    }
  }
  take(k) {
    const p = this.p; k.got = true; this.chain = (this.t - (this.lastPick ?? -9) < 6) ? (this.chain || 0) + 1 : 0; this.lastPick = this.t;
    if (k.kind === 'heal') p.hp = Math.min(p.maxHp, p.hp + 25);
    else {
      let owed = null;
      if (k.kind === 'lore') {
        this.op(4, this.pickups.indexOf(k));
        this.stats.lore++; this.found |= 1 << k.l.i; this.add(T.scoreLore); this.got.push(k.l);
        // a memory just found comes before the rest of the chatter
        if (!this.mute) { const j = this.barks.findIndex(b => b.mid); this.barks.splice(j < 0 ? this.barks.length : j, 0, { l: k.l }); }
        this.emit('lore', { l: k.l });
      } else {
        this.add(T.scoreLore); const ms = this.pickups.filter(q => q.kind === 'mote'); this.sub = ms.filter(q => q.got).length / ms.length;
        if (this.sub === 1) owed = this.owed();
        this.op(4, this.pickups.indexOf(k), owed?.code || 0);
      }
      this.emit('pickup', { x: k.x, y: k.y, z: k.z, kind: k.kind, chain: this.chain });
      if (owed) this.complete(false, owed);
      return;
    }
    this.emit('pickup', { x: k.x, y: k.y, z: k.z, kind: k.kind, chain: this.chain });
  }
  get pace() { const R = this.L.roomSize; return (R && R.d < 30) || (this.L.circle && this.L.circle < 14) ? T.indoorMps : T.runMps; }

  stepWalk(dt, inp) {
    const p = this.p;
    this.move(dt, inp, (inp.sprint ? T.sprintMps : this.pace) * (this.quick > 1 ? 2 : 1));
    this.follow(dt); this.collect(dt);
    if (this.kind === 'collect' || this.phase !== 'act') return;
    if (this.guide) { this.stepGuide(dt); return; }
    let near = null, bd = 1e9;
    for (const m of this.marks) { if (m.done) continue; const d = dist2(m, p); if (d < m.r && d < bd) { bd = d; near = m; } }
    this.near = near;
    if (near && (near.auto || inp.useP || inp.actP)) this.visit(near);
  }

  // ------------------------------------------------------------------ focus
  stepFocus(dt, inp) {
    const F = this.focus; F.t += dt * this.quick;
    this.follow(dt);
    // the ring closes on the mark once per period
    const ph = F.t % F.per, off = Math.abs(ph - F.per * 0.75);
    F.u = F.t < 0 ? 0 : ph / (F.per * 0.75);
    if (!(inp.actP || inp.useP || inp.dodgeP) || F.t < 0) return;
    if (off <= F.win) {
      const perfect = off <= T.focusPerfectS * this.diff.focus;
      F.got++; F.t = -0.25; this.sub = F.got / F.need;
      if (perfect) { this.stats.perfect++; this.add(T.scorePerfect, 'Perfect'); }
      this.emit('focus', { ok: true, perfect, n: F.got });
      if (F.got >= F.need) this.complete();
    } else {
      F.miss++; F.t = -0.3; this.emit('focus', { ok: false });
      // a moment of the story never bars the way: after a few slips the window opens wide
      if (F.miss >= T.focusMisses) F.win = F.per;
    }
  }

  // ------------------------------------------------------------------ escape, sneak, chase
  initRun(mark) {
    const st = this.st, k = st.k, p = this.p, L = this.L;
    let g = this.farStop();
    if (dist2(g, p) < 14) { // turn about and run the length of the place
      const alt = [L.spawn, ...L.stops].reduce((a, b) => (dist2(b, p) > dist2(a, p) ? b : a));
      g = { x: alt.x, z: alt.z };
    }
    this.from = { x: p.x, z: p.z }; this.len = Math.max(1, dist2(g, p));
    this.actors = this.actors.filter(a => a.role === 'party');
    p.yaw = yawTo(p, g);
    if (k === 'chase') {
      const q = this.spot(lerp(p.x, g.x, 0.15), lerp(p.z, g.z, 0.15));
      this.quarry = this.actor(st.a[0], q.x, q.z, { role: 'quarry', yaw: yawTo(q, g) });
      this.route = [{ ...q }];
      const side = L.stops.filter(s => dist2(s, p) > 8 && dist2(s, g) > 8).slice(0, 2).sort((a, b) => dist2(a, p) - dist2(b, p));
      this.route.push(...side.map(s => ({ x: s.x, z: s.z })), g); this.leg = 1; this.lost = 0;
      mark(g, { kind: 'go', label: st.o, r: 0, hidden: true });
      return;
    }
    mark(g, { kind: 'go', label: st.o, r: T.arriveM, auto: true });
    this.hzT = 1.2;
    if (k === 'sneak') {
      p.crouch = true;
      const n = parse(st.a).length, dir = yawTo(p, g);
      const id = this.L.sentry || { hangar: 'merc', imperial_alarm: 'jaddian', nursery: 'calvert', demiurge: 'guard', demiurge_dark: 'guard', bunker: 'guard', palace: 'guard' }[L.id] || 'legion';
      if (!n) { // one watcher who glances back now and then
        const nx = this.ch.steps[this.si + 1]?.a[0], who = visible(nx) ? nx : 'jinan', q = this.spot(g.x + Math.sin(dir) * 2, g.z + Math.cos(dir) * 2);
        this.actor(who, q.x, q.z, { role: 'guard', glance: true, home: dir, yaw: dir, gt: 2.5, gs: 'away' });
      }
      // sentries beside the way sweep their gaze across it, then look aside
      for (let i = 0; i < n; i++) {
        const u = n === 1 ? 0.5 : 0.25 + 0.55 * i / (n - 1), c = { x: lerp(p.x, g.x, u), z: lerp(p.z, g.z, u) }, s = i % 2 ? 1 : -1, w = 4.5;
        const wide = id === 'calvert' ? 7 : w, a = this.spot(c.x + Math.cos(dir) * wide * s, c.z - Math.sin(dir) * wide * s, 0.8);
        const across = yawTo(a, c);
        this.actor(id, a.x, a.z, { role: 'guard', across, aside: across + s * 1.9, yaw: across, gt: 1.5 + i * 3.5, gs: 'look' });
      }
    }
  }
  stepRun(dt, inp) {
    const p = this.p, k = this.kind, m = this.marks[0], w = this.wish(inp);
    if (k !== 'sneak' && inp.dodgeP) this.tryRoll(w);
    if (p.act === 'hurt' && p.actT > 0.3) this.setAct(p, null);
    const top = k === 'sneak' ? (inp.sprint ? T.runMps : T.sneakMps) : T.sprintMps * (inp.sprint ? 1.05 : 0.9);
    this.move(dt, inp, top * (this.quick > 1 ? 1.6 : 1));
    this.follow(dt); this.regen(dt);
    this.sub = clamp(1 - dist2(p, m) / this.len, 0, 1);
    if (k === 'escape') {
      this.hzT -= dt;
      if (this.hzT <= 0) {
        this.hzT = T.hazardEveryS * (0.7 + this.r() * 0.6) * (this.len < 20 ? 1.3 : 1);
        const lead = 0.5 + this.r() * 0.6, q = this.spot(p.x + p.vx * lead + this.r.range(-1, 1), p.z + p.vz * lead + this.r.range(-1, 1), 0);
        if (dist2(q, m) > 3) { const h = { id: this.uid++, x: q.x, z: q.z, y: this.L.ground(q.x, q.z), r: T.hazardRadiusM * (this.len < 20 ? 0.75 : 1), t: 0, warn: T.hazardWarnS * this.diff.wind, kind: this.L.hazard || 'fire' }; this.hazards.push(h); this.emit('warn', { h }); }
      }
      this.stepHazards(dt);
      if (this.failed) return;
    }
    if (k === 'sneak') {
      let seen = 0;
      for (const g of this.actors) {
        if (g.role !== 'guard') continue;
        g.actT += dt;
        if (g.glance) {
          g.gt -= dt;
          if (g.gt <= 0) {
            if (g.gs === 'away') { g.gs = 'warn'; g.gt = T.glanceWarnS * this.diff.wind; this.emit('warn', {}); }
            else if (g.gs === 'warn') { g.gs = 'look'; g.gt = T.glanceS; }
            else { g.gs = 'away'; g.gt = T.glanceEveryS * (0.7 + this.r() * 0.5); }
          }
          g.yaw = turn(g.yaw, g.gs === 'look' ? yawTo(g, p) : g.home, 8, dt);
          if (g.gs === 'look' && p.speed > 0.8) seen = Math.max(seen, 1.6);
          continue;
        }
        g.gt -= dt;
        if (g.gt <= 0) {
          if (g.gs === 'look') { g.gs = 'away'; g.gt = T.glanceEveryS * 1.3; }
          else if (g.gs === 'away') { g.gs = 'warn'; g.gt = T.glanceWarnS * this.diff.wind; if (dist2(g, p) < 16) this.emit('warn', {}); }
          else { g.gs = 'look'; g.gt = T.glanceS * 1.4; }
        }
        g.yaw = turn(g.yaw, g.gs === 'look' ? g.across + Math.sin(g.actT * 1.5) * 0.3 : g.aside, 6, dt);
        const d = dist2(g, p), off = Math.abs(wrap(yawTo(g, p) - g.yaw)) * 57.3;
        g.sees = (g.gs === 'look' && d < T.guardSightM && off < T.guardSightDeg && this.clear(g, p)) || d < 1.2;
        if (g.sees) seen = Math.max(seen, (1.4 - d / T.guardSightM) * (p.speed > 4 ? 1.6 : 1));
      }
      this.alert = clamp(this.alert + (seen ? seen * T.spotPerS * Math.min(1.3, this.diff.hurt) * this.ease * this.perks.stealth : -T.calmPerS) * dt, 0, 1);
      if (this.alert >= 1 && !this.god) { this.fail('You were seen'); return; }
    }
    if (k === 'chase') {
      const q = this.quarry, d = dist2(q, p), to = this.route[this.leg];
      const sp = T.chaseMps * clamp(1.6 - (d - T.chaseGapM * 0.5) / T.chaseGapM * 0.6, 0.45, 1.5) * (this.quick > 1 ? 1.5 : 1);
      if (this.walkTo(q, to.x, to.z, sp, dt, 0.8) || (q.stuck = (q.stuck || 0) + dt) > 14) { q.stuck = 0; this.leg++; }
      this.sub = clamp((this.leg - 1) / (this.route.length - 1), 0, 1);
      this.lost = d > T.chaseMaxM ? this.lost + dt : 0;
      if (this.lost > T.chaseLostS && !this.god) { this.fail(`You lost sight of ${nameOf(q.who)}`); return; }
      if (this.leg >= this.route.length) { if (d < 14 || (this.endWait += dt) > 6) this.complete(); else { this.leg = this.route.length - 1; this.route[this.leg] = { x: q.x, z: q.z }; m.x = q.x; m.z = q.z; m.y = q.y; m.hidden = false; } }
      return;
    }
    if (dist2(p, m) < m.r) { m.done = true; this.emit('visit', { m }); this.complete(); }
  }
  stepHazards(dt) {
    const p = this.p;
    for (const h of this.hazards) {
      h.t += dt;
      if (!h.hit && h.t >= h.warn) {
        h.hit = true; this.emit('strikeAt', { x: h.x, y: h.y, z: h.z, r: h.r, kind: h.kind });
        if (dist2(h, p) < h.r * 0.85) { if (p.act === 'roll') this.perfect(); else if (this.hurt(h.dmg || T.hazardDamage, h.why || (h.kind === 'hands' ? 'Dragged under by pale hands' : 'Caught in the blast'))) this.setAct(p, this.failed ? 'down' : 'hurt'); }
      }
    }
    this.hazards = this.hazards.filter(h => h.t < h.warn + 0.6);
  }
  clear(a, b) { for (let i = 1; i < 6; i++) if (this.L.blocked(lerp(a.x, b.x, i / 6), lerp(a.z, b.z, i / 6))) return false; return true; }

  // ------------------------------------------------------------------ combat
  hurt(n, why, from) {
    const p = this.p;
    if (p.inv > 0 || this.done || this.failed || this.god) return false;
    n *= this.diff.hurt * this.ease * (this.pit?.hurt || 1);
    if (this.kind === 'doom') n *= 1 + this.actT / 12;
    // a healthy fighter is never dropped by one blow
    else if (FEEL.lastStand && n >= p.hp && p.hp > p.maxHp * T.lastStandFrac) n = p.hp - 1;
    if (n >= p.hp && this.perks.undying && !p.saved && this.kind !== 'doom') {
      p.saved = true; p.hp = p.maxHp * 0.4; p.inv = 2; p.hurtT = 0; this.stats.hits++;
      for (const f of this.alive) this.repel(f, 6, 1.2);
      this.emit('undying'); return true;
    }
    p.hp = Math.max(0, p.hp - n); p.inv = T.mercyS; p.hurtT = 0; this.stats.hits++; p.hold = 0;
    this.gain(T.resolveHurt);
    this.emit('hurt', { n, x: p.x, y: p.y, z: p.z, from, why });
    if (p.hp <= 0) { if (this.kind === 'doom') { this.emit('doom'); this.complete(true); } else this.fail(why); }
    return true;
  }
  regen(dt) {
    const p = this.p, K = this.perks;
    if (FEEL.regen && p.hurtT > K.regenDelay && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + K.regen * dt);
    p.shieldT += dt; if (p.shieldT > K.shieldDelay && p.shield < K.shield) p.shield = Math.min(K.shield, p.shield + T.shieldPerS * dt);
  }
  // The shield belt takes gunfire until it is spent.
  absorb(n) {
    const p = this.p; if (p.shield <= 0 || p.inv > 0) return n;
    n *= this.diff.hurt * this.ease; p.shieldT = 0;
    const took = Math.min(p.shield, n); p.shield -= took;
    this.emit('shield', { x: p.x, y: p.y + 1.1, z: p.z, broke: p.shield <= 0 });
    return (n - took) / (this.diff.hurt * this.ease);
  }
  gain(n) {
    const p = this.p, was = p.resolve; p.resolve = Math.min(T.resolveMax, p.resolve + n * this.perks.resolve);
    if (was < T.resolveMax && p.resolve >= T.resolveMax && this.fighting) this.emit('ready');
  }
  repel(f, r, s) {
    const p = this.p, d = dist2(f, p) || 1; if (d > r + f.D.r) return;
    const k = f.boss ? 2 : 14; f.kx = (f.x - p.x) / d * k; f.kz = (f.z - p.z) / d * k;
    f.st = 'stun'; f.stT = 0; f.stunFor = f.boss ? s * 0.5 : s; f.chain = 0; this.setAct(f, 'stun');
  }
  get power() { const p = this.p; return this.perks.dmg * (p.hp < p.maxHp / 2 ? this.perks.fury : 1); }
  useArt() {
    const p = this.p, A = this.art;
    if (p.resolve < T.resolveMax) { this.emit('deny'); return; }
    p.resolve = 0; p.inv = Math.max(p.inv, 1); p.hold = 0; this.add(T.scoreArt);
    this.setAct(p, 'art');
    this.emit('art', { id: A.id, x: p.x, y: p.y, z: p.z });
    if (A.id === 'stillness') {
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * T.artStillHeal); p.shield = this.perks.shield; this.bolts = [];
      if (this.ward) this.ward.hp = Math.min(this.ward.maxHp, this.ward.hp + 30);
      for (const f of this.alive) this.repel(f, T.artStillRadiusM, 1.8);
    } else if (A.id === 'quiet') this.quietT = T.artQuietS;
    else {
      for (const f of this.alive) if (dist2(f, p) - f.D.r < T.artTempestRadiusM) { this.damage(f, T.artTempestDamage * this.power, 'crush'); if (f.st !== 'dead') this.repel(f, 9, 1); }
      this.bolts = [];
      if (FEEL.hitStop) this.stopT = T.killStopMs / 1000;
    }
  }
  // A companion from the live company lands a blow on your nearest foe.
  aid(from, n = 12) {
    if (!this.fighting || this.failed || this.talk) return;
    let f = null, bd = 30;
    for (const e of this.alive) { const d = dist2(e, from); if (d < bd) { bd = d; f = e; } }
    if (!f || f.hp <= 2) return;
    this.emit('shot', { x: from.x, y: (from.y || 0) + 1.4, z: from.z, tx: f.x, ty: f.y + 1.2, tz: f.z, ally: true });
    this.damage(f, Math.min(n, f.hp - 1), 'shot', from);
  }
  grace() { if (this.done || this.failed) return; this.p.hp = this.p.maxHp; this.p.shield = this.perks.shield; this.gain(50); this.add(200, 'The company stands'); this.emit('rallied'); }
  rally() { if (this.done || this.failed) return; const p = this.p; p.hp = Math.min(p.maxHp, p.hp + T.rallyHeal); this.emit('rallied'); }

  initFight() {
    const st = this.st, k = st.k, p = this.p, list = foesOf(st);
    this.limit = 0; this.roster = list; this.queueF = []; this.total = list.length; this.killed = 0;
    this.misses = FEEL.firstMiss ? T.firstMisses : 0; this.waveT = 0.6; this.spawned = 0;
    this.spar = ['siran', 'pallino', 'ghen', 'switch'].includes(list[0]);
    this.nonlethal = this.spar || ['jaddian', 'legion', 'lin'].includes(list[0]);
    const rival = this.actors.find(a => a.who === st.a[0] && a.role === 'npc');
    this.actors = this.actors.filter(a => a.role === 'party');
    if (k === 'defend') {
      const A = this.L.arena; let a = this.find(st.a[0]);
      if (!a) a = this.actor(st.a[0], A.x, A.z);
      Object.assign(a, { role: 'ward', x: A.x, z: A.z, y: this.L.ground(A.x, A.z), hp: T.wardHp, maxHp: T.wardHp });
      this.ward = a;
    }
    const solo = k === 'duel' || k === 'doom';
    this.actors.forEach((a, i) => {
      if (a.role !== 'party') return;
      if (solo || PACIFIST.has(a.who)) { a.role = 'watch'; const A = this.L.arena, q = this.spot(A.x + (i % 2 ? 1 : -1) * (A.r + 1), A.z + (i - 1) * 2); Object.assign(a, { x: q.x, z: q.z, y: this.L.ground(q.x, q.z) }); return; }
      a.role = 'ally'; a.cd = 1 + i * 0.4; this.allies.push(a);
    });
    if (k === 'survive' || k === 'defend') { this.clock = this.limit = +st.a[k === 'survive' ? 0 : 1]; }
    else if (this.ch.arena) { this.nonlethal = false; this.spar = false; this.pit = { n: (this.opts.wave || 1) - 1, cleared: 0 }; this.nextWave(); return; }
    else this.queueF = list.slice();
    if (rival) { this.queueF.shift(); const f = this.spawnFoe(list[0], 0, 1); Object.assign(f, { x: rival.x, z: rival.z, y: rival.y, yaw: yawTo(rival, p) }); }
  }
  nextWave() {
    const P = this.pit, W = wave(++P.n, this.r);
    this.queueF = W.list.slice(); this.total = W.list.length; this.killed = 0; this.scale = W.scale; P.hurt = W.hurt; this.spawned = 0; this.waveT = 1.6; this.endWait = 0;
    this.emit('pit', { n: P.n, boss: W.boss });
  }
  spawnFoe(type, i, n) {
    const A = this.L.arena, p = this.p, D = FOES[type], r = this.r;
    const base = dist2(p, A) > 1 ? yawTo(p, A) : p.yaw, timed = !!this.limit && (this.kind === 'survive' || this.kind === 'defend');
    const a = timed ? r() * 6.283 : (n === 1 ? base : base + (i / (n - 1) - 0.5) * 2.4) + r.range(-0.2, 0.2);
    const c = timed ? (this.ward || p) : A, d = Math.max(7, Math.min(A.r, 12));
    let q = this.spot(c.x + Math.sin(a) * d, c.z + Math.cos(a) * d, 0.8);
    if (dist2(q, p) < 5) q = this.spot(c.x - Math.sin(a) * d, c.z - Math.cos(a) * d, 0.8);
    // foes keep some pace with a seasoned fighter
    const hp = D.hp * this.diff.hp * (timed ? 0.6 : 1) * (1 + (this.build.rank - 1) * T.rankFoeHp) * (this.scale || 1);
    const f = this.actor(D.who, q.x, q.z, { role: 'foe', type, D, boss: !!D.boss, hp, maxHp: hp, st: 'chase', stT: 0, cd: 0.4 + r() * 0.8 + i * 0.25, strafe: r() < 0.5 ? 1 : -1, kx: 0, kz: 0, phase: 0, seen: 0, n: 0, poise: 0, chain: 0 });
    f.yaw = yawTo(f, p); this.spawned++;
    this.foes.push(f); this.emit('spawn', { f });
    return f;
  }
  stepFight(dt, inp) {
    const p = this.p, k = this.kind, timed = k === 'survive' || k === 'defend';
    let alive = this.alive;
    if (timed) {
      this.clock -= dt * this.quick; this.sub = clamp(1 - this.clock / this.limit, 0, 1); this.waveT -= dt;
      if (this.waveT <= 0 && alive.length < 4) { this.waveT = T.reinforceS; for (let i = 0; i < 2; i++) this.spawnFoe(this.roster[this.spawned % this.roster.length], i, 2); }
      if (this.clock <= 0) { for (const f of this.alive) this.kill(f, true); this.emit('held'); this.complete(); return; }
    } else {
      const left = this.queueF.length;
      this.sub = clamp(1 - (alive.reduce((s, f) => s + f.hp / f.maxHp, 0) + left) / this.total, 0, 1);
      if (left && alive.length <= (this.spawned ? 1 : 0) && (this.waveT -= dt) <= 0) {
        const n = Math.min(left, this.spawned ? 3 : T.maxFoes - 1);
        for (let i = 0; i < n; i++) this.spawnFoe(this.queueF.shift(), i, n);
        this.waveT = T.waveGapS; this.emit('wave');
      } else if (!left && !alive.length) {
        this.endWait += dt;
        if (this.endWait > T.endBeatS) {
          if (!this.pit) { this.complete(); return; }
          this.pit.cleared++; this.add(T.scoreWave * this.pit.n / T.pitScoreK, `Wave ${this.pit.n} cleared`);
          p.hp = Math.min(p.maxHp, p.hp + p.maxHp * T.pitHeal); p.saved = false; this.gain(25);
          for (const f of this.foes) f.actT = Math.max(f.actT, 4.5);
          this.nextWave();
        }
      }
      if (k === 'doom') { this.sub = clamp(Math.max(this.actT / T.doomS, 1 - p.hp / p.maxHp), 0, 1); if (this.actT * this.quick > T.doomS) { this.emit('doom'); this.complete(true); return; } }
    }

    p.cd -= dt; p.cd2 -= dt; p.comboT -= dt;
    const wdt = dt * this.foeTime;
    if (this.perfectT > 0) this.perfectT -= dt;
    if (this.quietT > 0) this.quietT -= dt;
    // a single deliberate press, and any follow-up to an art, waits out the move in hand
    for (const [key, c] of [['actP', 'act'], ['altP', 'parry'], ['dodgeP', 'dodge'], ['specialP', 'stun'], ['artP', 'art']]) if (inp[key]) this.buffer = { c, t: this.t, keep: c === 'stun' || c === 'art' || (c === 'parry' && p.act === 'roll') || (c === 'act' && p.act === 'art') ? T.holdBufferMs : T.bufferMs };
    if (this.buffer && (this.t - this.buffer.t) * 1000 > (FEEL.buffer ? this.buffer.keep ?? T.bufferMs : 1)) this.buffer = null;
    const cmd = this.buffer?.c, w = this.wish(inp);
    if (p.act === 'strike' && p.actT >= p.dur) this.setAct(p, null);
    if (p.act === 'hurt' && p.actT > 0.3) this.setAct(p, null);
    if (p.act === 'shoot' && p.actT > 0.3) this.setAct(p, null);
    if (p.act === 'parry' && p.actT > T.parryRecoverS) this.setAct(p, null);
    if (p.act === 'art' && p.actT > 0.5) this.setAct(p, null);
    const busy = p.act === 'strike' ? p.actT < p.dur * T.cancelFrac : p.act === 'roll' || (p.act === 'hurt' && p.actT < 0.2) || (p.act === 'parry' && !p.parried) || (p.act === 'shoot' && p.actT < 0.15) || (p.act === 'art' && p.actT < 0.3);
    // holding strike after a cut gathers a heavy blow
    if (inp.act && !inp.actP && (!p.act || p.act === 'charge' || (p.act === 'strike' && p.landed && !p.heavy))) {
      p.hold += dt;
      if (!p.act && p.hold > T.chargeHoldS) { p.full = false; this.setAct(p, 'charge'); this.emit('gather'); }
      if (p.act === 'charge' && !p.full && p.hold >= this.perks.charge) { p.full = true; this.emit('charged'); }
    } else if (p.act === 'charge') { const full = p.full; p.hold = 0; p.full = false; if (full) this.strike(w, true); else this.setAct(p, null); }
    else if (!inp.act) p.hold = 0;
    if (cmd === 'art' && p.act !== 'roll') { this.buffer = null; this.useArt(); }
    else if (cmd === 'dodge' && p.act !== 'roll' && this.tryRoll(w)) { this.buffer = null; p.hold = 0; p.full = false; }
    else if (cmd === 'parry' && p.act !== 'roll' && p.act !== 'parry') { this.buffer = null; this.parry(); }
    else if (!busy && cmd === 'act') { this.buffer = null; this.strike(w); }
    else if (!busy && cmd === 'stun') { this.buffer = null; if (p.cd > 0) this.emit('deny'); else this.stun(w.m > 0.1 ? Math.atan2(w.x, w.z) : inp.yaw); }

    if (p.act === 'strike') {
      if (p.lunge > 0 && p.actT < p.lead + 0.05) { const s = Math.min(p.lunge, Math.max(14, p.lungeV) * dt); p.lunge -= s; p.x += Math.sin(p.yaw) * s; p.z += Math.cos(p.yaw) * s; }
      if (!p.landed && p.actT >= p.lead) { p.landed = true; this.land(); }
    }
    this.move(dt, inp, p.act === 'charge' ? T.runMps * 0.4 : inp.sprint ? T.sprintMps : T.runMps, !!p.act && p.act !== 'roll' && p.act !== 'charge');
    this.regen(dt); this.collect(dt);

    let melee = 0, ranged = 0;
    for (const f of this.foes) if (f.st === 'wind' || f.st === 'strike') f.D.gun ? ranged++ : melee++;
    const cap = !FEEL.tokens ? 99 : p.hp < 35 ? 1 : T.meleeTokens;
    for (const f of this.foes) {
      const free = f.boss || (f.D.gun ? ranged < T.rangedTokens : melee < cap);
      if (this.stepFoe(f, wdt, free)) f.D.gun ? ranged++ : melee++;
      if (this.failed || this.phase !== 'act') return;
    }
    alive = this.alive;
    for (let i = 0; i < alive.length; i++) {
      const a = alive[i];
      for (let j = i + 1; j < alive.length; j++) { const b = alive[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = a.D.r + b.D.r + 0.3; if (d < m && d > 1e-4) { const s = (m - d) / 2 / d; a.x -= dx * s; a.z -= dz * s; b.x += dx * s; b.z += dz * s; } }
      const dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz), m = a.D.r + 0.4;
      if (d < m && d > 1e-4 && p.act !== 'roll' && !a.D.fly) { p.x = a.x + dx / d * m; p.z = a.z + dz / d * m; this.L.confine(p); }
    }
    for (const b of this.bolts) {
      b.life -= wdt; b.x += b.vx * wdt; b.y += b.vy * wdt; b.z += b.vz * wdt;
      if (Math.hypot(b.x - p.x, b.z - p.z) < 0.5 && Math.abs(b.y - p.y - 1.1) < 1.2) {
        if (p.act === 'roll') { if (!b.dodged) { b.dodged = true; this.perfect(); } continue; }
        b.life = 0;
        if (this.parrying()) { this.parried(b.f); continue; }
        const left = this.absorb(T.boltDamage);
        if (left > 0.5 && this.hurt(left, 'Cut down by enemy fire', b.f)) this.emit('impact', { x: b.x, y: b.y, z: b.z });
      } else if (this.L.blocked(b.x, b.z) && b.life < 2.3) { b.life = 0; this.emit('impact', { x: b.x, y: b.y, z: b.z }); }
    }
    this.bolts = this.bolts.filter(b => b.life > 0);
    if (this.hazards.length) this.stepHazards(wdt);
    if (this.failed || this.phase !== 'act') return;
    for (const a of this.allies) this.stepAlly(a, dt);
    for (const a of this.actors) if (a.role === 'watch' || a.role === 'ward') { a.actT += dt; a.speed = 0; if (a.role === 'watch') a.yaw = turn(a.yaw, yawTo(a, p), 3, dt); else if (a.act && a.actT > 0.4) this.setAct(a, null); }
    if (this.foes.length > 12) { const old = this.foes.find(f => f.st === 'dead' && f.actT > 5); if (old) { this.foes.splice(this.foes.indexOf(old), 1); this.actors.splice(this.actors.indexOf(old), 1); } }
  }
  get foeTime() { return this.quietT > 0 ? T.artQuietScale : this.perfectT > 0 ? 0.4 : 1; }
  nearest(from, max = 1e9, dir = null, deg = 180) {
    let f = null, best = 1e9;
    for (const e of this.foes) {
      if (e.st === 'dead') continue;
      const d = dist2(e, from) - e.D.r + 0.4; if (d > max) continue;
      const off = dir === null ? 0 : Math.abs(wrap(yawTo(from, e) - dir)) * 57.3;
      if (off > deg && d > 1.5) continue;
      const s = d + off * 0.03; if (s < best) { best = s; f = e; }
    }
    return f;
  }
  strike(w, heavy = false) {
    const p = this.p;
    p.combo = heavy ? 2 : p.comboT > 0 ? (p.combo + 1) % 3 : 0;
    const dir = w.m > 0.1 ? Math.atan2(w.x, w.z) : p.yaw;
    const f = this.nearest(p, T.magnetRangeM + (heavy ? 1.5 : 0), dir, w.m > 0.1 ? T.magnetDeg : 180);
    const dur = heavy ? T.heavyS : T.comboS[p.combo], lead = heavy ? T.heavyLeadS : T.strikeLeadS;
    this.setAct(p, 'strike', { dur, lead, heavy, landed: false, lunge: 0.4, dmg: heavy ? T.heavyDamage * this.perks.heavy : T.comboDamage[p.combo] });
    if (f) { p.yaw = yawTo(p, f); p.lunge = FEEL.magnetism ? Math.max(0, dist2(f, p) - 1.1 - f.D.r) : 0.3; }
    else if (w.m > 0.1) p.yaw = dir;
    p.lungeV = p.lunge / lead; p.comboT = dur + T.comboKeepS;
    this.emit('swing', { n: p.combo, heavy: p.combo === 2, charged: heavy });
  }
  land() {
    const p = this.p, fin = p.combo === 2, crush = p.heavy; let hit = 0;
    for (const f of this.alive) {
      const d = dist2(f, p) - f.D.r + 0.4; if (d > (crush ? T.heavyReachM : T.reachM) + T.reachPadM + (fin ? 0.4 : 0)) continue;
      if (d > 0.8 && Math.abs(wrap(yawTo(p, f) - p.yaw)) > (fin ? 1.8 : 1.2)) continue;
      if (!fin && hit >= 2) break;
      hit++;
      const rip = f.open > 0;
      // a duellist at ease turns aside most light cuts; wait for an opening or break the guard with the third blow
      if (crush && (f.boss || f.D.armor) && f.st !== 'stun') {
        // a gathered blow breaks any guard
        if (this.t - (f.broke ?? -9) > (f.boss ? 3 : 0)) { f.broke = this.t; this.emit('block', { f, x: f.x, y: f.y + 1.3, z: f.z, broke: true }); f.st = 'stun'; f.stT = 0; f.stunFor = f.boss ? 0.9 : 1.4; f.open = f.stunFor; f.chain = 0; this.setAct(f, 'stun'); }
      } else if (f.boss && f.D.r < 1 && f.st === 'chase' && !rip) {
        if (!fin) { f.guard = (f.guard || 0) + 1; if (f.guard % 3) { this.emit('block', { f, x: f.x, y: f.y + 1.3, z: f.z }); f.cd = Math.min(f.cd, 0.5); continue; } }
        else if (this.t - (f.broke ?? -9) > 6) { f.broke = this.t; this.emit('block', { f, x: f.x, y: f.y + 1.3, z: f.z, broke: true }); f.st = 'stun'; f.stT = 0; f.stunFor = 0.6; this.setAct(f, 'hurt'); }
        else { this.emit('block', { f, x: f.x, y: f.y + 1.3, z: f.z }); f.cd = 0; continue; }
      }
      // a riposte on a weakened foe finishes it
      const exec = rip && !f.boss && !f.D.armor && f.hp < f.maxHp * T.executeFrac;
      const n = exec ? f.hp + 1 : p.dmg * this.power * (rip ? (f.boss ? 1.2 : T.riposteK) * this.perks.riposte : 1) * (f.D.armor && !fin && !rip ? 0.6 : 1);
      this.gain(crush ? T.resolveHeavy : T.resolveHit);
      if (exec) this.emit('execute', { f });
      this.damage(f, n, crush || exec ? 'crush' : fin || rip ? 'heavy' : 'light');
    }
    if (hit && FEEL.hitStop) this.stopT = Math.max(this.stopT, (crush ? T.killStopMs : fin ? T.heavyStopMs : T.hitStopMs) / 1000);
  }
  parry() {
    const p = this.p, f = this.foes.find(e => e.st === 'wind' && dist2(e, p) < 6) || this.nearest(p, 6);
    this.setAct(p, 'parry', { parried: false, full: false, hold: 0 }); if (f) p.yaw = yawTo(p, f);
    this.emit('guard');
  }
  parrying() { const p = this.p; return p.act === 'parry' && (p.parried || p.actT <= (T.parryWindowS + this.perks.window) * this.diff.focus); }
  parried(f) {
    const p = this.p; p.parried = true; p.actT = Math.min(p.actT, 0.1); p.inv = Math.max(p.inv, 0.3);
    this.stats.perfect++; this.add(T.scorePerfect, 'Parry'); this.gain(T.resolveParry);
    if (f && f.st !== 'dead' && !f.D.gun) { f.chain = 0; f.st = 'stun'; f.stT = 0; f.stunFor = T.parryStunS * (f.boss ? 0.7 : 1); f.open = f.stunFor; this.setAct(f, 'stun'); }
    if (FEEL.hitStop) this.stopT = T.heavyStopMs / 1000;
    this.emit('parry', { x: p.x + Math.sin(p.yaw) * 0.8, y: p.y + 1.3, z: p.z + Math.cos(p.yaw) * 0.8, f });
  }
  stun(yaw) {
    const p = this.p, f = this.nearest(p, T.stunRangeM, yaw, T.stunConeDeg) || this.nearest(p, T.stunRangeM);
    if (!f) { this.emit('deny'); return; }
    p.cd = this.perks.stunCd; p.yaw = yawTo(p, f); this.setAct(p, 'shoot');
    this.emit('shot', { x: p.x, y: p.y + 1.4, z: p.z, tx: f.x, ty: f.y + 1.2, tz: f.z });
    this.damage(f, T.stunDamage, 'stun');
    if (this.perks.arc) {
      const g = this.alive.filter(e => e !== f && dist2(e, f) < 10).sort((a, b) => dist2(a, f) - dist2(b, f))[0];
      if (g) { this.emit('shot', { x: f.x, y: f.y + 1.2, z: f.z, tx: g.x, ty: g.y + 1.2, tz: g.z, arc: true }); this.damage(g, T.stunDamage, 'stun'); }
    }
  }
  damage(f, n, how, by) {
    if (f.st === 'dead') return;
    const p = this.p, src = by || p;
    if (by && f.boss) n = Math.min(n * 0.5, Math.max(0, f.hp - 1));
    // companions wear foes down but leave the last of them to you
    else if (by && !this.queueF.length && this.alive.length <= 1 && !this.limit) n = Math.min(n, Math.max(0, f.hp - 1));
    if (this.kind === 'doom') n = Math.min(n, Math.max(0, f.hp - f.maxHp * T.doomFloor));
    f.hp -= n;
    const d = dist2(f, src) || 1, k = (how === 'crush' ? 2.2 : how === 'heavy' ? 1.5 : how === 'shot' ? 0.2 : 0.8) * T.knockMps * (f.boss ? 0.15 : f.D.armor ? 0.3 : f.st === 'wind' && how !== 'stun' ? 0.2 : 1);
    f.kx = (f.x - src.x) / d * k; f.kz = (f.z - src.z) / d * k;
    this.emit('hit', { f, x: f.x - f.kx / (k || 1) * f.D.r * 0.6, y: f.y + 1.2, z: f.z - f.kz / (k || 1) * f.D.r * 0.6, how, n, dx: (f.x - src.x) / d, dz: (f.z - src.z) / d, ally: !!by });
    if (f.hp <= 0) { this.kill(f); return; }
    const stun = (s, act = 'hurt') => { f.st = 'stun'; f.stT = 0; f.stunFor = s; f.chain = 0; this.setAct(f, act); };
    if (f.boss) {
      f.poise += n;
      if (f.phase === 0 && f.hp < f.maxHp * 0.5) { f.phase = 1; this.emit('phase', { f }); }
      if (f.poise > f.maxHp * 0.3 && f.st === 'chase') { f.poise = 0; stun(1.2, 'stun'); }
      return;
    }
    if (how === 'stun') { const s = T.stunS * (f.D.armor ? 0.5 : 1); stun(s, 'stun'); f.open = s * 0.6; return; }
    if (by || f.open > 0) return;
    if (how === 'crush') { f.lastStun = this.t; stun(0.9); return; }
    if (f.D.armor) return; // heavy foes shrug off light cuts
    if (f.st === 'wind' && (how !== 'heavy' || f.stT > f.wind * 0.4)) return;
    if (f.st === 'strike') return;
    if (this.t - (f.lastStun ?? -9) < (how === 'light' ? T.flinchGapS : T.flinchGapS * 0.6)) return;
    f.lastStun = this.t; stun(how === 'heavy' ? 0.7 : 0.35);
  }
  kill(f, quiet) {
    f.st = 'dead'; f.hp = 0; f.stT = 0; this.setAct(f, 'down');
    if (quiet) return;
    this.stats.kills++; this.killed++; this.add(f.boss ? T.scoreKill * 4 : T.scoreKill); this.gain(T.resolveKill);
    if (this.perks.thirst) this.p.hp = Math.min(this.p.maxHp, this.p.hp + this.perks.thirst);
    this.emit('kill', { f, x: f.x, y: f.y + 1, z: f.z });
    if (FEEL.hitStop) this.stopT = T.killStopMs / 1000;
    const last = !this.queueF.length && !this.alive.length && this.kind !== 'survive' && this.kind !== 'defend';
    if (last) { if (FEEL.slowMo) this.slowT = T.slowMoS; this.emit('final'); }
    else if (this.stats.kills % 3 === 0 || this.p.hp < 40) this.pickups.push({ id: this.uid++, x: f.x, z: f.z, y: f.y + 1, kind: 'heal' });
  }
  perfect() {
    const p = this.p; if (p.sinceRoll > T.perfectDodgeS + 0.12 || this.t - (this.lastPerfect ?? -9) < 1) return;
    this.lastPerfect = this.t; this.stats.perfect++; this.perfectT = this.perks.dodgeSlow * 0.5; this.gain(T.resolveDodge);
    p.hp = Math.min(p.maxHp, p.hp + T.perfectHeal); p.cd = Math.max(0, p.cd - 1); this.add(T.scorePerfect, 'Perfect dodge'); this.emit('perfect');
  }
  stepFoe(f, dt, free) {
    const p = this.p, D = f.D; f.actT += dt; f.stT += dt; f.seen += dt; if (f.open > 0) f.open -= dt;
    if (f.kx || f.kz) { f.x += f.kx * dt; f.z += f.kz * dt; const k = Math.exp(-10 * dt); f.kx *= k; f.kz *= k; if (Math.abs(f.kx) + Math.abs(f.kz) < 0.05) f.kx = f.kz = 0; this.L.confine(f, 0.4); f.y = this.L.ground(f.x, f.z); }
    if (f.st === 'dead') return false;
    if (f.st !== 'wind' && f.st !== 'strike') f.siege = !!this.ward && dist2(f, p) > 4.5 && f.id % 3 !== 0;
    const tgt = f.siege ? this.ward : p, d = dist2(f, tgt), toT = yawTo(f, tgt);
    switch (f.st) {
      case 'stun': f.speed = 0; if (f.stT > f.stunFor) { f.st = 'chase'; f.open = 0; f.cd = Math.max(f.cd, 0.5); this.setAct(f, null); } return false;
      case 'recover':
        f.speed = damp(f.speed, 0, 10, dt);
        if (f.stT > 0.5 && f.act) this.setAct(f, null);
        if (f.stT > T.foeRecoverS * (f.boss ? (f.phase ? 0.6 : 0.85) : 1)) { f.st = 'chase'; f.cd = f.boss ? 0.25 : 0.5 + this.r() * 1.1; }
        return false;
      case 'wind':
        f.speed = 0;
        if (f.stT < f.wind * 0.65) { f.yaw = turn(f.yaw, toT, 8, dt); if (f.mv === 'slam') { f.tx = lerp(f.tx, tgt.x, 1 - Math.exp(-6 * dt)); f.tz = lerp(f.tz, tgt.z, 1 - Math.exp(-6 * dt)); } }
        if (f.stT >= f.wind) { f.st = 'strike'; f.stT = 0; this.setAct(f, 'follow'); this.foeStrike(f); }
        return false;
      case 'strike':
        if (f.mv === 'charge') {
          const s = (D.fly ? 20 : 15) * dt; f.x += Math.sin(f.yaw) * s; f.z += Math.cos(f.yaw) * s; this.L.confine(f, 0.4); f.y = this.L.ground(f.x, f.z);
          if (!f.struck && dist2(f, tgt) < D.r + 0.9) { f.struck = true; this.foeHit(f, 1.1, true); }
          if (f.stT < f.len / (D.fly ? 20 : 15)) return false;
        }
        if (f.chain > 0 && f.st === 'strike') { // the next cut of a flurry
          f.chain--; f.st = 'wind'; f.stT = 0; f.wind = T.flurryGapS * this.diff.wind; f.yaw = toT;
          this.setAct(f, 'wind'); this.emit('wind', { f, kind: f.mv, again: true }); return false;
        }
        f.st = 'recover'; f.stT = 0; return false;
    }
    f.cd -= dt;
    if (D.gun) {
      if (d > 14) this.walkTo(f, tgt.x, tgt.z, D.mps, dt);
      else {
        const back = d < 7 ? -1 : 0, ox = f.x, oz = f.z;
        this.walkTo(f, f.x + Math.cos(toT) * f.strafe * 2 + Math.sin(toT) * back * 2, f.z - Math.sin(toT) * f.strafe * 2 + Math.cos(toT) * back * 2, 1.6, dt, 0);
        if (Math.hypot(f.x - ox, f.z - oz) < dt * 0.3 || this.r() < dt * 0.3) f.strafe *= -1;
        f.yaw = turn(f.yaw, toT, 8, dt);
      }
      if (f.cd <= 0 && free && d < 30 && f.seen > 1.2) { this.windUp(f, 'shoot', tgt); return true; }
      return false;
    }
    const can = f.cd <= 0 && (free || f.siege);
    let mv = D.moves[f.n % D.moves.length];
    if (f.siege && mv !== 'cut' && !D.fly) mv = 'cut';
    if (mv === 'barrage' && can && d < 30) { this.windUp(f, 'barrage', tgt); return true; }
    if (mv === 'charge') {
      if (can && d < 11 && (D.fly || d > 4)) { this.windUp(f, 'charge', tgt); return true; }
      if (!D.fly && d <= 4) mv = 'cut';
    }
    const hold = D.fly ? 5 : free || f.siege ? D.reach * 0.85 : 4.5;
    if (d > hold) this.walkTo(f, tgt.x, tgt.z, D.mps * (f.siege ? 0.75 : 1), dt, hold * 0.9);
    else {
      if (!free || D.fly) this.walkTo(f, f.x + Math.cos(toT) * f.strafe * 2, f.z - Math.sin(toT) * f.strafe * 2, D.fly ? 3 : 1.3, dt, 0); else f.speed = damp(f.speed, 0, 10, dt);
      f.yaw = turn(f.yaw, toT, 8, dt);
    }
    if (can && mv !== 'charge' && d < D.reach + 0.6) { this.windUp(f, mv, tgt); return true; }
    return false;
  }
  windUp(f, mv, tgt) {
    f.n++; f.st = 'wind'; f.stT = 0; f.mv = mv; f.struck = false;
    const base = mv === 'shoot' ? T.gunWindS : mv === 'cut' ? T.windS : mv === 'flurry' ? T.windS * 1.15 : mv === 'quake' ? T.heavyWindS * 1.25 : T.heavyWindS * (f.D.fly ? 0.85 : 1);
    f.wind = base * this.diff.wind * (f.phase ? 0.88 : 1);
    f.chain = mv === 'flurry' ? (f.boss ? 2 : 1) : 0;
    f.rad = mv === 'quake' ? (f.D.r > 1 ? 6.5 : 4.5) : mv === 'sweep' ? f.D.reach + 1.2 : f.D.r > 1 ? 3.6 : f.boss ? 3 : 2.5;
    if (mv === 'quake' || mv === 'sweep') { f.tx = f.x; f.tz = f.z; } else { f.tx = tgt.x; f.tz = tgt.z; }
    f.len = clamp(dist2(f, tgt) + 3, 6, 13);
    this.setAct(f, 'wind'); this.emit('wind', { f, kind: mv });
  }
  foeHit(f, k, unblockable) {
    const p = this.p;
    if (f.siege && this.ward) {
      const w = this.ward; w.hp = Math.max(0, w.hp - T.wardHit * this.diff.hurt * this.ease * this.perks.ward); this.setAct(w, 'hurt'); this.emit('wardHit', { f: w });
      if (w.hp <= 0 && !this.god) this.fail(`${nameOf(w.who)} was overwhelmed`);
      return;
    }
    if (p.act === 'roll' && p.inv > 0) { this.perfect(); return; }
    if (!unblockable && this.parrying()) { this.parried(f); return; }
    const name = this.foeName(f);
    if (this.hurt(T.foeDamage * f.D.dmg * k, this.spar ? `Bested by ${name}` : `Struck down by ${name}`, f) && !this.failed && this.phase === 'act' && p.act !== 'strike') { p.full = false; this.setAct(p, 'hurt'); }
  }
  foeName(f) { return f.D.fly ? 'a seeker drone' : f.boss ? nameOf(f.who) : 'a ' + nameOf(f.who).toLowerCase().replace('cielcin', 'Cielcin').replace('jaddian', 'Jaddian'); }
  foeStrike(f) {
    const p = this.p, tgt = f.siege ? this.ward : p;
    switch (f.mv) {
      case 'shoot': {
        const miss = this.misses > 0; if (miss) this.misses--;
        const tx = p.x + p.vx * 0.2 + (miss ? 1.8 : 0), tz = p.z + p.vz * 0.2, dx = tx - f.x, dy = p.y + 1.1 - f.y - 1.4, dz = tz - f.z, d = Math.hypot(dx, dy, dz) || 1;
        this.bolts.push({ id: this.uid++, x: f.x, y: f.y + 1.4, z: f.z, vx: dx / d * T.boltMps, vy: dy / d * T.boltMps, vz: dz / d * T.boltMps, life: 2.5, f });
        this.emit('foeShot', { f }); return;
      }
      case 'charge': this.emit('charge', { f }); return;
      case 'sweep':
        this.emit('sweep', { f, x: f.x, y: f.y, z: f.z, r: f.rad });
        if (dist2(f, p) < f.rad * 0.92) this.foeHit(f, 1.2, true);
        return;
      case 'barrage': {
        this.emit('foeShot', { f });
        const n = f.phase ? 5 : 3;
        for (let i = 0; i < n; i++) {
          const a = this.r() * 6.28, d = i ? this.r.range(2.5, 5) : 0, q = this.spot(p.x + p.vx * 0.6 + Math.sin(a) * d, p.z + p.vz * 0.6 + Math.cos(a) * d, 0);
          const h = { id: this.uid++, x: q.x, z: q.z, y: this.L.ground(q.x, q.z), r: 2.2, t: -i * 0.18, warn: T.hazardWarnS * this.diff.wind, kind: 'fire', dmg: T.foeDamage * 1.1, why: `Caught in ${this.foeName(f)}'s barrage` };
          this.hazards.push(h);
        }
        return;
      }
      case 'flurry':
        this.emit('foeSwing', { f });
        if (dist2(f, tgt) < f.D.reach + 0.9 && Math.abs(wrap(yawTo(f, tgt) - f.yaw)) < 1.2) this.foeHit(f, 0.7, false);
        return;
      case 'slam': case 'quake':
        this.emit('slam', { x: f.tx, y: this.L.ground(f.tx, f.tz), z: f.tz, r: f.rad });
        if (Math.hypot(p.x - f.tx, p.z - f.tz) < f.rad * 0.92) this.foeHit(f, 1.4, true);
        return;
    }
    this.emit('foeSwing', { f });
    if (dist2(f, tgt) < f.D.reach + 0.7 && Math.abs(wrap(yawTo(f, tgt) - f.yaw)) < 1.1) this.foeHit(f, 1, false);
  }
  stepAlly(a, dt) {
    a.actT += dt; a.cd -= dt;
    if (a.act && a.actT > 0.5) this.setAct(a, null);
    const f = this.nearest(a);
    if (!f) { if (dist2(a, this.p) > 4) this.walkTo(a, this.p.x, this.p.z, 4, dt, 3); else a.speed = damp(a.speed, 0, 8, dt); return; }
    if (a.act) { a.speed = 0; return; }
    const gun = (CAST[a.who]?.arm || 'stunner') === 'stunner', d = dist2(a, f) - f.D.r;
    if (d > (gun ? 12 : 1.5)) { this.walkTo(a, f.x, f.z, 5, dt, 1.2); return; }
    a.speed = damp(a.speed, 0, 10, dt); a.yaw = turn(a.yaw, yawTo(a, f), 12, dt);
    if (a.cd <= 0) {
      a.cd = T.allyEveryS * (0.8 + this.r() * 0.4); this.setAct(a, gun ? 'shoot' : 'strike');
      if (gun) this.emit('shot', { x: a.x, y: a.y + 1.4, z: a.z, tx: f.x, ty: f.y + 1.2, tz: f.z, ally: true });
      this.damage(f, T.allyDamage * this.perks.ally, gun ? 'shot' : 'light', a);
    }
  }
}
