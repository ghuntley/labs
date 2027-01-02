// Playing the Chronicle: one beat at a time, with choices, details and tasks.
import { T } from './tuning.js';
import { BY_ID, SECTORS } from './galaxy.js';
import { atYear, advanceCanon, addStats, act, ACT_INDEX } from './sim.js';
import { newRun, applyChoice, grade, guessScore, order, chapterYear, SIM_KEYS } from './story.js';
import { readJournal, writeJournal } from './journal.js';
import { siteKey } from './site.js';
import { PIECES } from './pieces.js';

// ---- staging: which set or orbital shot stands behind each beat
const CH = {
  '1.4': 'study', '1.5': 'study', '1.8': 'study', '2.6': 'study', '3.4': 'office', '3.5': 'snow', '4.3': 'study',
  '5.1': 'study', '5.2': 'study', '5.11': 'study', '5.12': 'reactor', '5.14': 'council', '5.15': 'study',
};
// Places seen from the ground, built live (see core/site.js).
const port = (seed, kind, realm, color, o) => ({ site: { seed, kind, realm, color, ...o } });
const TERMINUS = { id: 'terminus', capital: true, landmark: 'rotunda', flip: 1 };
const KORELL = { capital: true, style: 'martial', dev: 0.4, tech: 0.5, ruin: 0.6, landmark: 'none', moon: false, trade: 0.3, ship: 'trader', flip: -1 };
const envoy = port(2, 'ocean', 'found', '#4fd8ff', { ...TERMINUS, dev: 0.4, tech: 0.6, trade: 0.2, ship: 'escort', sky: 'gold', crowd: 8, moon: false });
const mob = port(9, 'desert', 'kingdom', '#e06a9a', { ...KORELL, sky: 'night', crowd: 260, flares: true, air: 0, cam: { pitch: 0.16, dist: 36 } });
const PAGE = {
  '1.8:34': port(1, 'city', 'empire', '#c9a45c', { capital: true, dev: 1, tech: 1, landmark: 'rotunda', sky: 'day', ship: 'escort', flip: 1, bearing: 0.3 }),
  '2.2:41': envoy, '2.2:42': envoy,
  '3.3:87': port(3, 'terra', 'kingdom', '#e8574a', { capital: true, dev: 0.5, tech: 0.4, ruin: 0.3, estate: true, hall: 'gate', landmark: 'temple', ship: 'none', sky: 'gold', flip: 1, bearing: 0.05, cam: { pitch: 0.06, dist: 30 } }),
  '3.5:101': port(2, 'ocean', 'found', '#4fd8ff', { ...TERMINUS, snow: true, dev: 0.6, tech: 0.8, faith: 0.6, ship: 'escort', sky: 'grey', crowd: 2, air: 0, moon: false }),
  '3.6:109': port(3, 'terra', 'kingdom', '#e8574a', { capital: true, dev: 0.6, tech: 0.4, faith: 1, estate: true, hall: 'gate', landmark: 'temple', ship: 'none', sky: 'night', blackout: true, crowd: 200, air: 0, flip: 1, bearing: 0.05, moon: false, cam: { pitch: 0.1, dist: 34 } }),
  '5.4:151': mob, '5.4:152': mob,
  '1.1:7': { space: 'orbit', kind: 'ocean', ship: 'liner', shift: 0.15 }, '1.1:8': { space: 'voyage', kind: 'ocean' }, '1.1:9': { space: 'approach', kind: 'city' },
  '1.3:13': 'hall', '1.3:14': 'hall',
  '3.6:102': { space: 'approach', kind: 'terra', ship: 'escort' },
  '3.6:108': { plate: 'palace', dark: 0.85 }, '3.6:110': { plate: 'palace', dark: 0.8 },
  '3.7:111': { space: 'fleet', kind: 'terra' }, '3.7:112': { space: 'fleet', kind: 'terra' }, '3.7:113': { plate: 'bridge', dark: 0.8 }, '3.7:114': { space: 'fleet', kind: 'terra', power: 0.3 },
  '3.8:115': { plate: 'palace', dark: 0.6 }, '3.8:116': { plate: 'palace', dark: 0.5 },
  '4.1:122': { space: 'trade', kind: 'ice' }, '4.2:123': { space: 'trade', kind: 'terra', escort: true },
  '4.6:135': { space: 'trade', kind: 'terra', escort: true }, '4.6:137': port(7, 'terra', 'kingdom', '#d8c070', { dev: 0.5, tech: 0.4, trade: 1, ship: 'trader', sky: 'day', flip: -1, air: 3, landmark: 'none' }),
  '5.4:147': port(9, 'desert', 'kingdom', '#e06a9a', { ...KORELL, sky: 'haze', crowd: 3, air: 0 }), '5.9:164': { space: 'approach', kind: 'terra', ship: 'escort', ruin: 0.5 },
  '5.17:192': { space: 'fleet', kind: 'desert', minnow: true },
};
export function stageFor(ch, beat) {
  const id = `${ch.part}.${ch.n}`, kind = SECTORS[BY_ID[ch.at]].kind;
  let v = PAGE[`${id}:${beat?.page}`] || CH[id] || ch.scene;
  if (v === 'ship') v = 'bridge';
  if (v === 'voyage' || v === 'fleet') v = { space: v, kind };
  const st = typeof v === 'string' ? { plate: v } : { ...v };
  st.seed = ch.i + 1;
  st.key = st.plate ? st.plate : st.site ? 'site:' + siteKey(st.site) : `${st.space}:${st.kind}:${st.seed}:${st.escort ? 1 : 0}`;
  return st;
}

// ---- tasks
export const PROJ_TASKS = {
  '': { series: 'found', label: 'Read the Seldon Functions', done: 'Thousands of possible histories fan out from this moment. Only the mass of them can be known.' },
  fall: { series: 'empire', label: 'Examine the fall of the Empire', done: 'Within five centuries the Empire is gone in nearly every future. Thirty thousand years of anarchy would follow.' },
  crisis: { series: 'found', label: 'Examine the crises ahead', done: 'At each crisis the futures narrow until one course of action remains.' },
  faith: { series: 'found', reach: true, label: 'Examine the reach of faith', done: 'Spiritual power fades beyond the Four Kingdoms. Commerce carries further.' },
  empire: { series: 'empire', label: 'Examine what remains of the Empire', done: 'The Empire has withdrawn from the Periphery, but it still holds the core.' },
  future: { series: 'found', label: 'Look toward the crises to come', done: 'Money power will one day grow as stale as religion. Other men will face other crises.' },
};
export function makeTask(t) {
  if (!t) return null;
  const k = { kind: t.kind, text: t.text, done: false, misses: 0, t: 0 };
  if (t.kind === 'goto') Object.assign(k, { ids: [BY_ID[t.args[0]]], got: [] });
  if (t.kind === 'route') Object.assign(k, { ids: t.args[0].split(',').map(i => BY_ID[i]), got: [] });
  if (t.kind === 'act') Object.assign(k, { act: ACT_INDEX[t.args[0] === 'faith' ? 'enlighten' : t.args[0]], ids: [BY_ID[t.args[1]]], got: [] });
  if (t.kind === 'proj') { const f = t.args[0] || '', P = PROJ_TASKS[f]; Object.assign(k, { focus: f, series: P.series, reach: !!P.reach, label: P.label, note: P.done }); }
  if (t.kind === 'guess') { const [v, lo, hi] = t.args.map(Number); Object.assign(k, { target: v, lo, hi, value: (lo + hi) / 2 }); }
  k.view = t.kind === 'proj' ? 'radiant' : t.kind === 'guess' ? 'scene' : 'map';
  k.after = !!t.after;
  if (t.kind === 'play') { const P = PIECES[t.args[0]]; Object.assign(k, { piece: t.args[0], view: P.view, at: (P.at || []).map(i => BY_ID[i]) }); }
  return k;
}

// Where a journal left off: { ch, beat, over, touched } or null.
export function bookmark(book, part, s) {
  const J = readJournal(s), v = J?.visits.at(-1), ch = v && book.chapters[v.ch];
  if (!ch || ch.part !== part) return null;
  const beat = Math.min(ch.beats.length - 1, v.from + v.pages.length - 1);
  return { ch: v.ch, beat, over: v.over, touched: v.over || beat > 0 || J.visits.length > 1 || !!J.half || v.pages.some(p => p.pick >= 0 || p.task > -2 || p.seen) };
}

export class Chronicle {
  constructor(book) { this.book = book; this.sim = null; this.run = newRun(); this.part = null; this.visits = []; }

  forget() { this.part = null; this.sim = null; this.run = newRun(); this.visits = []; }

  // Begin a chapter. Earlier chapters of the same part carry on; playing one again replaces it.
  start(i, beat = 0) {
    const ch = this.book.chapters[Math.max(0, Math.min(this.book.chapters.length - 1, i | 0))];
    const part = this.book.parts[ch.part - 1];
    if (part !== this.part || !this.sim) { this.forget(); this.part = part; }
    else if (this.visits.some(v => v.ch === ch.i)) {
      this.note();
      const last = this.visits.at(-1), again = ch.n === 1 && last.over && last.ch === part.chapters.at(-1).i;
      const keep = again ? [] : this.visits.filter(v => v.ch !== ch.i);
      this.forget(); this.part = part;
      for (const v of keep) this.replay(v);
    }
    this.open(ch, Math.max(0, Math.min(ch.beats.length - 1, beat | 0)));
    return this;
  }
  open(ch, from) {
    this.ch = ch; this.crun = newRun();
    const y = chapterYear(this.part, ch);
    if (!this.sim || this.sim.year > y) this.sim = atYear(y);
    else advanceCanon(this.sim, y);
    this.here = { ch: ch.i, from, pages: [], over: false }; this.visits.push(this.here);
    this.enter(from);
  }
  enter(b) {
    this.b = b; this.beat = this.ch.beats[b];
    this.stage = stageFor(this.ch, this.beat);
    this.task = makeTask(this.beat.task);
    this.choices = order(this.beat.choices.length, this.ch.i * 31 + b).map(i => this.beat.choices[i]);
    this.chosen = null; this.seen = new Set(); this.over = false;
  }

  // ---- the journal
  note() {
    const t = this.task; let seen = 0;
    for (const i of this.seen) seen |= 1 << i;
    this.here.pages[this.b - this.here.from] = { pick: this.chosen ? this.beat.choices.indexOf(this.chosen) : -1, task: t?.done ? t.q : -2, seen };
    this.here.over = this.over;
  }
  journal() {
    this.note();
    const t = this.task;
    let half = null;
    if (t) {
      const got = (t.got || []).reduce((m, i) => m | (1 << t.ids.indexOf(i)), 0);
      half = { got: t.done ? 0 : got, misses: t.done ? 0 : t.misses, value: t.kind === 'guess' ? t.value : 0 };
    }
    return writeJournal(this.visits, half);
  }
  replay(v, half) {
    const ch = this.book.chapters[v.ch];
    if (!ch || ch.part !== this.part.n || v.from >= ch.beats.length || this.visits.some(o => o.ch === v.ch)) return false;
    this.open(ch, v.from);
    const n = Math.min(v.pages.length, ch.beats.length - v.from);
    for (let k = 0; k < n; k++) {
      if (k) { this.note(); this.enter(v.from + k); }
      const p = v.pages[k], t = this.task;
      for (let i = 0; i < this.beat.details.length; i++) if (p.seen & (1 << i)) this.look(i);
      if (t?.after && p.pick >= 0) this.choose(this.choices.indexOf(this.beat.choices[p.pick]));
      if (t) {
        if (half && k === n - 1) {
          if (t.kind === 'guess' && half.value) t.value = Math.max(t.lo, Math.min(t.hi, half.value));
          if (p.task === -2) { t.misses = half.misses; if (t.kind === 'route') t.got = t.ids.filter((_, i) => half.got & (1 << i)).slice(0, t.ids.length - 1); }
        }
        // A page already passed without a result was saved before its task existed.
        if (p.task === -1 || (p.task === -2 && (k < n - 1 || v.over || (p.pick >= 0 && !t.after)))) this.skip();
        else if (p.task >= 0) {
          if (t.got) t.got = t.ids.slice();
          if (t.kind === 'act') this.intervene(t.act, t.ids[0]);
          this.finish(p.task);
        }
      }
      if (p.pick >= 0 && !t?.after) this.choose(this.choices.indexOf(this.beat.choices[p.pick]));
    }
    this.note();
    if (v.over && this.b === ch.beats.length - 1) this.close();
    return true;
  }
  // Return to where a journal left off. False when it cannot be read.
  resume(part, s) {
    const J = readJournal(s);
    this.forget();
    if (!J || !bookmark(this.book, part, s)) return false;
    this.part = this.book.parts[part - 1];
    J.visits.forEach((v, k) => this.replay(v, k === J.visits.length - 1 ? J.half : null));
    if (!this.sim) { this.forget(); return false; }
    return true;
  }
  // The task that stands open now, if any.
  get due() { const t = this.task; return t && !t.done && (!t.after || this.chosen || !this.choices.length) ? t : null; }
  // The backdrop for this moment: a finished set piece can leave the scene changed.
  get scene() { const t = this.task, A = t?.done && PIECES[t.piece]?.after; return A ? { ...this.stage, ...A } : this.stage; }
  get ready() { return (!this.task || this.task.done) && (!this.choices.length || !!this.chosen); }
  get date() { return this.part.n === 1 ? '12,067 G.E.' : `${this.sim.year} F.E.`; }
  get lastOfPart() { return this.ch.n === this.part.chapters.length; }
  get last() { return this.ch.i === this.book.chapters.length - 1; }

  award(q, pts, insight) {
    for (const r of [this.run, this.crun]) { r.pts += pts; r.insight += insight; if (q !== null) { r.total++; r.good += q / 2; } }
  }
  look(i) {
    if (!this.beat.details[i] || this.seen.has(i)) return false;
    this.seen.add(i); this.run.seen++; this.crun.seen++;
    this.award(null, 10, T.detailInsight);
    return true;
  }
  choose(i) {
    const c = this.choices[i];
    if (!c || this.chosen || this.due) return null;
    this.chosen = c; this.pick = i;
    applyChoice(this.run, c); applyChoice(this.crun, c);
    addStats(this.sim, c.fx);
    return c;
  }
  // Map task input. Returns 'hit' | 'done' | 'miss' | ''.
  visit(i) {
    const t = this.task;
    if (!t || t.done || !t.ids || i < 0) return '';
    if (t.got.includes(i)) return '';
    if (!t.ids.includes(i)) { t.misses++; return 'miss'; }
    t.got.push(i);
    if (t.kind === 'act' || t.got.length < t.ids.length) return 'hit';
    return this.finish(t.misses === 0 ? 2 : t.misses < 3 ? 1 : 0);
  }
  perform(a, i) {
    const t = this.task;
    if (!t || t.done || t.kind !== 'act') return '';
    if (a !== t.act || i !== t.ids[0]) { t.misses++; return 'miss'; }
    this.intervene(a, i);
    return this.finish(t.misses < 2 ? 2 : 1);
  }
  intervene(a, i) {
    const s = this.sim;
    if (a === ACT_INDEX.embargo) { s.infl[i] = Math.max(s.infl[i], 0.6); }
    if (!act(s, a, i, 1)) { s.infl[i] = Math.min(1, s.infl[i] + 0.3); addStats(s, { trade: 2 }); }
  }
  inspect() { return this.task?.kind === 'proj' && !this.task.done ? this.finish(2) : ''; }
  guess(v) {
    const t = this.task;
    if (!t || t.done || t.kind !== 'guess') return '';
    t.value = Math.round(Math.max(t.lo, Math.min(t.hi, v)) * 10) / 10;
    t.q = guessScore(t.value, t.target, t.hi - t.lo);
    return this.finish(t.q);
  }
  // Set pieces: count a slip, then settle the piece by how many there were.
  slip() { const t = this.due; if (t?.kind === 'play') t.misses = Math.min(99, t.misses + 1); }
  win() {
    const t = this.due; if (t?.kind !== 'play') return '';
    return this.finish(t.misses <= T.trialCleanSlips ? 2 : t.misses <= T.trialFairSlips ? 1 : 0);
  }
  finish(q) {
    const fx = this.task.kind === 'play' && q > 0 && PIECES[this.task.piece].fx;
    if (fx) {
      const share = Object.fromEntries(Object.entries(fx).map(([k, v]) => [k, q === 2 ? v : Math.ceil(v / 2)]));
      for (const r of [this.run, this.crun]) {
        ['a', 'b', 'c'].forEach((k, i) => { if (share[k]) r.m[i] = Math.min(T.meterMax, r.m[i] + share[k]); });
        for (const k of SIM_KEYS) if (share[k]) r.fx[k] = (r.fx[k] || 0) + share[k];
      }
      addStats(this.sim, share);
    }
    this.task.done = true; this.task.q = q; this.award(q, [20, 60, 100][q], [0, 2, 4][q]);
    return 'done';
  }
  skip() { if (this.task && !this.task.done) { this.task.done = true; this.task.q = -1; this.task.skipped = true; } }

  // Advance one beat. Returns 'beat', 'chapter' or ''.
  next() {
    if (!this.ready || this.over) return '';
    if (this.b < this.ch.beats.length - 1) { this.note(); this.enter(this.b + 1); return 'beat'; }
    this.close();
    return 'chapter';
  }
  close() {
    this.over = true; this.note();
    this.run.insight += T.chapterInsight; this.crun.insight += T.chapterInsight;
    this.result = { i: this.ch.i, grade: grade(this.crun), pts: this.crun.pts, insight: Math.round(this.crun.insight), seen: this.crun.seen, fx: SIM_KEYS.map(k => this.crun.fx[k] || 0), part: this.lastOfPart, end: this.last };
  }
  // One automatic move, for tests and demonstrations.
  auto() {
    const t = this.due;
    if (t) {
      if (t.kind === 'play') return this.win();
      if (t.kind === 'proj') return this.inspect();
      if (t.kind === 'guess') return this.guess(t.target);
      if (t.kind === 'act') { this.visit(t.ids[0]); return this.perform(t.act, t.ids[0]); }
      return this.visit(t.ids.find(i => !t.got.includes(i)));
    }
    if (this.choices.length && !this.chosen) { this.choose(Math.max(0, this.choices.findIndex(c => c.q === 2))); return 'chose'; }
    return this.next();
  }
}
