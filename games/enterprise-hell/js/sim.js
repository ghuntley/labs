// The career simulation. No DOM. Everything that must survive a reload lives in `this.s`.
import { T, FEEL } from './tuning.js';
import { Rng } from './rng.js';
import * as C from './content.js';
import { DEPTS, STARTS, PERKS, TRAITS, RANKS } from './content.js';
import { FLOORS, EXEC, LOBBY, BASE, STAIRS_X, LIFT_X, MIN_X, MAX_X, SPOT, STATIONS, STATION, floorLabel, floorTitle, seatX, cafeX, route } from './building.js';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const fill = (str, o) => str.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const cap = s => s[0].toUpperCase() + s.slice(1);
export const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
export const dayName = d => `${WEEK[d % 5]} · Wk ${Math.floor(d / 5) + 1}`;
export const clock = t => { const m = Math.floor(540 + clamp(t, 0, 600)); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
export const dur = m => { m = Math.max(0, Math.round(m)); return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`; };
export const tier = a => (a >= T.allyAt ? 3 : a >= T.friendAt ? 2 : a >= 25 ? 1 : 0);
export const TIERS = ['Stranger', 'Acquaintance', 'Friend', 'Ally'];
export const ACTS = { away: 'Not in yet', desk: 'At desk', coffee: 'Coffee break', lunch: 'Lunch', meet: 'In a meeting', focus: 'Heads-down focus', gone: 'Gone home', hall: 'Town hall', off: 'Offsite' };

export class World {
  constructor(opts = {}) {
    this.events = [];
    this.input = { x: 0, y: 0 };
    this.dialog = null; this.queue = [];
    this.cool = 0; this.vx = 0; this.dashT = 0; this.dashCd = 0; this.dashBuf = 0; this.actBuf = 0; this.carry = 0;
    this.mode = 'walk'; this.travel = null; this.auto = null; this.busy = null; this.meet = null; this.work = null;
    this.lift = { f: 1, y: 1 };
    this.time = 0; this.ambush = null; this.ambushCd = T.ambushEverySec * 0.7; this.mercy = 0;
    this.opts = { autoHit: false, assist: 1, relaxed: false, ...opts.opts };
    this.quick = !!opts.quick;
    this.peers = []; // live or bot coworkers, driven from outside
    this.ext = null; // hooks into the shared office
    this.buff = 0;
    if (opts.save) { this.s = opts.save; this.r = new Rng(this.s); this.afterLoad(); }
    else this.fresh(opts);
  }

  // ---------- setup ----------
  fresh({ seed = 1, dept = 0, start = 0, look = 0 }) {
    const st = STARTS[start];
    const s = this.s = {
      v: 1, seed: seed >>> 0, rs: (seed * 2654435761) >>> 0, dept, start, look, day: 0, t: 0, phase: 'play', nid: 1,
      p: { x: 400, f: LOBBY, face: 1, energy: 100, coffees: 1 },
      rank: st.rank, impact: 0, vis: 0, standing: T.standingStart + (st.standing ?? 0), favors: st.favors ?? 0,
      score: 0, promos: 0, perks: [], pip: 0, npcs: [], topics: [], tasks: [], cal: [], timeline: [], vendor: null, pages: [],
      passes: {}, news: [], plan: [], stats: { shipped: 0, late: 0, cancelled: 0, blocked: 0, attended: 0, missed: 0, meetMin: 0, wrong: 0, fixed: 0, coffees: 0, favors: 0, fired: 0, hired: 0, snuck: 0, earned: 0, walked: 0, tickets: 0 },
      today: null, history: [], usedNames: [], lastTask: [], result: null, offer: null, doomed: [],
    };
    this.r = new Rng(s);
    this.makeStaff(); this.makeTopics(); this.makeTimeline();
    // background
    const mine = s.npcs.filter(n => n.dept === dept);
    for (const n of s.npcs) n.aff = clamp(n.aff + (st.aff ?? 0) + (n.dept === dept ? 12 : 0), 0, 100);
    if (st.friends) for (const n of this.r.shuffle(s.npcs.filter(n => n.role !== 'ceo' && n.role !== 'vp')).slice(0, st.friends)) n.aff = 62;
    if (st.nemesis) { const n = this.r.pick(s.npcs.filter(n => n.role === 'steward' && n.dept !== dept && n.aff < 50)); n.aff = 0; n.nemesis = true; }
    if (st.exec) { const vp = s.npcs.find(n => n.role === 'vp'); vp.aff = 70; s.npcs.find(n => n.role === 'ceo').aff = 60; }
    else mine[0].aff = Math.max(mine[0].aff, 30);
    const spawn = { intern: [BASE, 300], contractor: [LOBBY, 330], boomerang: [LOBBY, 1100], founder: [DEPTS[dept].floor, 520], nepo: [EXEC, 1560] }[st.id];
    [s.p.f, s.p.x] = spawn; this.lift.f = this.lift.y = s.p.f;
    this.history(`Joined ${DEPTS[dept].name} as ${this.title()}`);
    this.startDay(true);
  }
  afterLoad() { this.lift.f = this.lift.y = this.s.p.f; for (const n of this.s.npcs) { n.path = null; } }
  save() { return JSON.parse(JSON.stringify(this.s)); }

  get st() { return STARTS[this.s.start]; }
  get D() { return DEPTS[this.s.dept]; }
  get abs() { return this.s.day * T.dayMin + this.s.t; }
  has(p) { return this.s.perks.includes(p); }
  is(d) { return this.D.id === d; }
  ev(type, o = {}) { this.events.push({ type, ...o }); }
  title(rank = this.s.rank) { return this.s.start === 1 && rank === 1 && !this.s.promos ? `Contract ${DEPTS[this.s.dept].titles[1]}` : this.D.titles[rank]; }
  npc(id) { return this.s.npcs.find(n => n.id === id); }
  staff(d, role) { return this.s.npcs.find(n => n.dept === d && (!role || n.role === role) && !n.out); }
  get event() { return this.s.timeline[this.s.day]; }

  name() {
    for (let i = 0; i < 50; i++) {
      const f = this.r.pick(C.FIRST);
      if (this.s.npcs.some(n => n.first === f) || (i < 30 && this.s.usedNames.includes(f))) continue;
      this.s.usedNames.push(f); if (this.s.usedNames.length > 40) this.s.usedNames.shift();
      return [f, this.r.pick(C.LAST)];
    }
    return [this.r.pick(C.FIRST), this.r.pick(C.LAST)];
  }
  hire(dept, role, slot, isNew = false) {
    const [first, last] = this.name();
    const traits = Object.keys(TRAITS);
    const n = { id: this.s.nid++, first, last, dept, role, slot, trait: role === 'ceo' ? 'regular' : this.r.pick(traits), aff: 15 + this.r.int(0, 12), look: this.r.int(0, 99999),
      x: 0, f: 0, face: 1, act: 'desk', sched: [], chats: 0, gifts: 0, hired: isNew ? this.s.day : -9, out: false, favor: null, helped: 0, met: false };
    if (role === 'ceo') { n.first = 'Montgomery'; n.last = 'Mammoth III'; n.aff = 10; }
    if (role === 'vp') n.aff = 10;
    const [f, x] = this.post(n); n.f = f; n.x = x;
    this.s.npcs.push(n);
    return n;
  }
  makeStaff() {
    DEPTS.forEach((d, i) => { this.hire(i, 'boss', 0); this.hire(i, 'steward', 1); this.hire(i, 'peer', 2); this.hire(i, 'peer', 3); });
    this.hire(-1, 'vp', 0); this.hire(-1, 'vp', 1); this.hire(-1, 'ceo', 2);
  }
  post(n) {
    if (n.role === 'ceo') return [EXEC, 1700];
    if (n.role === 'vp') return [EXEC, n.slot ? 640 : 420];
    const f = DEPTS[n.dept].floor;
    if (n.role === 'boss') return [f, SPOT.boss];
    if (n.role === 'steward') return [f, SPOT.steward];
    return [f, SPOT.desks[n.slot]];
  }
  roleName(n) {
    if (n.role === 'ceo') return 'Chief Executive Mammoth';
    if (n.role === 'vp') return n.slot ? 'SVP of Transformation' : 'EVP of Strategy';
    const d = DEPTS[n.dept];
    if (n.role === 'boss') return n.dept === this.s.dept && this.s.rank >= 3 ? `${d.name} Lead (your peer now)` : `Head of ${d.name}`;
    if (n.role === 'steward') return `${d.name} Data Steward`;
    return d.titles[n.slot === 2 ? 2 : 1];
  }
  get desk() { return this.s.rank >= 4 ? { f: EXEC, x: 760 } : { f: this.D.floor, x: SPOT.desks[this.s.rank >= 3 ? 1 : 0] }; }
  boss() {
    const s = this.s;
    if (s.rank >= 4) return s.npcs.find(n => n.role === 'ceo');
    if (s.rank === 3) return s.npcs.find(n => n.role === 'vp' && !n.out) ?? s.npcs.find(n => n.role === 'ceo');
    return this.staff(s.dept, 'boss') ?? s.npcs.find(n => n.role === 'vp' && !n.out) ?? s.npcs.find(n => n.role === 'ceo');
  }

  // ---------- documentation ----------
  makeTopics() {
    DEPTS.forEach((d, i) => d.topics.forEach(name => {
      const t = { id: this.s.topics.length, name, home: i, keeper: 0, doc: null };
      this.s.topics.push(t);
    }));
    // Ownership has drifted from where the name suggests for some topics.
    for (const t of this.s.topics) { t.keeper = this.pickKeeper(t); this.writeDoc(t); }
  }
  pickKeeper(t) {
    const pool = this.s.npcs.filter(n => !n.out && n.dept >= 0 && n.role !== 'boss');
    const own = pool.filter(n => n.dept === t.home && n.role === 'peer');
    return (this.r.chance(0.5) && own.length ? this.r.pick(own) : this.r.pick(pool)).id;
  }
  otherDept(not) { return this.r.pick([0, 1, 2, 3, 4].filter(d => !not.includes(d))); }
  writeDoc(t, force) {
    const r = this.r, roll = r.f();
    const state = force ?? (roll < T.docGoodChance ? 'good' : roll < T.docGoodChance + T.docWrongChance ? 'wrong' : 'missing');
    const keeper = this.npc(t.keeper);
    const doc = { state, title: r.int(0, C.DOC_TITLES.length - 1), body: r.int(0, C.DOC_BODY.length - 1), says: t.home, flags: [], good: -1, age: 0, author: '', gone: false, fixed: false };
    if (state === 'missing') { doc.body = r.int(0, C.DOC_MISSING.length - 1); doc.says = -1; doc.hint = keeper && r.chance(0.75) ? keeper.id : 0; doc.hintDept = t.home; }
    else {
      // draw the number of red flags so that P(true | flags) follows the table
      const share = T.docGoodChance / (T.docGoodChance + T.docWrongChance);
      const prior = [0.4, 0.25, 0.35];
      const w = [0, 1, 2].map(k => prior[k] * (state === 'good' ? T.trustByFlags[k] / share : (1 - T.trustByFlags[k]) / (1 - share)));
      const k = r.weighted([0, 1, 2], i => w[i]);
      if (state === 'wrong') doc.says = this.otherDept([t.home]);
      const kinds = r.shuffle(['old', 'gone', 'note', 'note2']);
      const notes = r.shuffle(C.DOC_FLAGS.map((_, i) => i));
      doc.age = r.int(2, 40); doc.author = keeper ? `${keeper.first} ${keeper.last}` : 'Unknown';
      for (const kind of kinds.slice(0, k)) {
        if (kind === 'old') { doc.age = r.int(900, 3200); doc.flags.push('old'); }
        else if (kind === 'gone') { doc.author = `${r.pick(C.FIRST)} ${r.pick(C.LAST)}`; doc.gone = true; doc.flags.push('gone'); }
        else doc.flags.push(notes.pop());
      }
      if (k === 0 && r.chance(0.6)) doc.good = r.int(0, C.DOC_GOOD.length - 1);
    }
    t.doc = doc;
  }

  // ---------- timeline ----------
  makeTimeline() {
    const mid = this.r.shuffle(['reorg', 'expo', 'audit', 'outage', 'launch', 'freeze', 'offsite']);
    const tl = ['onboard', 'townhall', mid[0], mid[1], 'layoffs', 'hiring', mid[2], mid[3], mid[4], 'review'];
    this.s.timeline = tl;
  }
  history(text) { this.s.history.push({ day: this.s.day, text }); }

  // ---------- day cycle ----------
  startDay(first = false) {
    const s = this.s, r = this.r;
    s.t = 0; s.phase = 'play'; s.vendor = null; s.pages = []; s.plan = [];
    s.today = { impact: 0, vis: 0, shipped: 0, attended: 0, missed: 0, cancelled: 0, notes: [], lunch: false, startScore: s.score };
    s.p.energy = 100; s.p.coffees = Math.max(s.p.coffees, 1);
    this.mode = 'walk'; this.travel = this.auto = this.busy = this.meet = this.work = this.ambush = null; this.vx = 0;
    for (const k in s.passes) if (s.passes[k] < s.day) delete s.passes[k];
    if (this.is('sales')) s.favors = Math.min(9, s.favors + 1);
    const ev = this.event;
    if (!first) {
      const d = this.desk; s.p.f = d.f; s.p.x = d.x + 40; this.lift.f = this.lift.y = d.f;
      // backfill vacancies overnight
      const vac = s.vacancies ?? []; s.vacancies = [];
      for (const v of vac) {
        if (v.day > s.day && ev !== 'hiring') { s.vacancies.push(v); continue; }
        // managers run their own hiring loop
        if (s.rank >= 3 && v.dept === s.dept && v.role !== 'boss' && !s.loop) { s.loop = v; s.plan.push({ at: 8, k: 'loop' }); continue; }
        this.onboard(v);
      }
      if (ev === 'reorg') this.reorg();
    }
    for (const n of s.npcs) { n.marked = -1; n.chats = 0; n.gifts = 0; n.favor = n.favor && n.favor.taken ? n.favor : null; n.covered = false; }
    this.makeCalendar();
    for (const n of s.npcs) { this.makeSchedule(n); this.place(n); }
    // favors on offer
    for (const n of r.shuffle(s.npcs.filter(n => !n.out && n.role !== 'ceo' && !n.favor)).slice(0, 5)) n.favor = this.makeFavor(n);

    // the day's surprises
    const calm = ev === 'onboard';
    let vch = T.vendorChancePerDay * (this.st.vendor ?? 1) * (ev === 'expo' ? 2.4 : 1) * (this.opts.relaxed ? 0.6 : 1);
    if (ev === 'freeze' || ev === 'offsite') vch = 0;
    if (calm) s.plan.push({ at: 250, k: 'vendor' });
    else { while (vch > 0) { if (r.chance(Math.min(1, vch))) s.plan.push({ at: r.int(50, 300), k: 'vendor' }); vch -= 1; } }
    if (!calm && ev !== 'freeze' && s.day >= 2 && r.chance(T.boltChancePerDay * (this.opts.relaxed ? 0.5 : 1))) s.plan.push({ at: r.int(120, 380), k: 'bolt' });
    if (!calm && ev !== 'offsite' && r.chance(T.surpriseChancePerDay)) s.plan.push({ at: r.int(60, 300), k: 'surprise' });
    // departures
    {
      let cuts = calm ? 0 : ev === 'layoffs' ? 4 : r.chance(0.55) ? 1 : 0;
      if (s.day === 1) cuts = 1;
      const doomed = (s.doomed ?? []).filter(id => this.npc(id) && !this.npc(id).out);
      s.doomed = [];
      for (const id of doomed) if (cuts-- > 0) s.plan.push({ at: r.int(150, 330), k: 'fire', id });
      const taken = new Set(s.plan.map(p => p.id));
      const pool = r.shuffle(s.npcs.filter(q => this.fireable(q) && !taken.has(q.id) && !(q.dept === s.dept && q.role === 'boss' && s.day < 3)));
      // spread cuts across floors, and lean toward people the player knows so it stings
      pool.sort((a, b) => (b.aff >= T.friendAt && b.aff < 70 ? 1 : 0) - (a.aff >= T.friendAt && a.aff < 70 ? 1 : 0));
      const order = r.chance(0.5) ? pool : r.shuffle(pool), perDept = {};
      for (const q of order) { if (cuts <= 0) break; if ((perDept[q.dept] = (perDept[q.dept] ?? 0) + 1) > 1) continue; cuts--; s.plan.push({ at: ev === 'layoffs' ? r.int(180, 360) : r.int(150, 360), k: ev !== 'layoffs' && r.chance(0.3) ? 'quit' : 'fire', id: q.id }); }
      for (const p of [...s.plan]) if (p.k === 'fire') { const q = this.npc(p.id); if (q && (q.aff >= T.friendAt || this.is('hr') || (s.rank >= 3 && q.dept === s.dept))) s.plan.push({ at: Math.max(20, p.at - 100), k: 'warnCut', id: q.id }); }
    }
    if (ev === 'hiring') for (let i = 0; i < 2; i++) s.plan.push({ at: 20 + i * 90, k: 'hireExtra' });
    // tomorrow's list, so HR and friends can warn about it
    s.doomed = r.shuffle(s.npcs.filter(n => this.fireable(n))).slice(0, s.timeline[s.day + 1] === 'layoffs' ? 4 : 1).map(n => n.id);
    s.plan.sort((a, b) => a.at - b.at);

    if (!s.tasks.length) this.assign(this.makeTask(first ? 0 : Math.min(1, s.rank >> 1), first));
    this.ev('day', { day: s.day, event: ev });
    if (this.is('hr') && s.doomed.length && s.timeline[s.day + 1]) this.note(`HR whisper: ${s.doomed.map(id => this.npc(id).first).join(', ')} may be cut tomorrow.`, 'warn');
  }
  fireable(n) { return !n.out && n.role !== 'ceo' && n.role !== 'vp' && n.hired < this.s.day - 1; }

  onboard(v) {
    const n = this.hire(v.dept, v.role, v.slot, true);
    n.aff = clamp(25 + (this.st.aff ?? 0) / 2, 5, 60);
    this.s.stats.hired++;
    for (const t of this.s.topics) if (!this.npc(t.keeper) || this.npc(t.keeper).out) { if (t.home === v.dept && this.r.chance(0.5)) { t.keeper = n.id; if (t.doc.state === 'missing') t.doc.hint = n.id; } }
    const why = this.r.pick(C.HIRE_WHY);
    this.note(`New hire: ${n.first} ${n.last} joins ${DEPTS[v.dept].name} as ${this.roleName(n)}. ${why}`, 'hire');
    this.ev('hired', { id: n.id });
    return n;
  }
  hiringLoop() {
    const s = this.s, v = s.loop; s.loop = null;
    const kinds = this.r.shuffle(C.CANDIDATES).slice(0, 3);
    const cands = kinds.map(k => ({ k, name: this.name(), look: this.r.int(0, 99999) }));
    this.say({ kind: 'hire', locked: true, title: 'You’re the hiring manager', sub: `Open role: ${this.roleName({ dept: v.dept, role: v.role, slot: v.slot })}`, body: 'Four hundred applicants. The screening tool rejected 397 for insufficient synergy. Pick one.', options: cands.map(c => ({ label: `${c.name[0]} ${c.name[1]} · ${c.k.name}`, hint: c.k.desc, icon: c.k.icon, fn: () => {
      const n = this.onboard(v); [n.first, n.last] = c.name; n.look = c.look; n.perk = c.k.id;
      if (c.k.id === 'loyal') n.aff = 60; if (c.k.id === 'networker') { n.aff = 40; this.gain('favors', 2, 'Warm intros'); } if (c.k.id === 'scribe') { for (const q of this.openNeeds()) this.learn(q.n, 'hire'); for (const t of this.r.shuffle(s.topics).slice(0, 6)) t.known = true; }
      if (c.k.id === 'star') { n.aff = 35; this.gain('vis', 20, 'Star hire'); }
      this.makeSchedule(n); n.hidden = false; n.f = LOBBY; n.x = 260; n.act = 'desk'; this.history(`Hired ${n.first} ${n.last}`);
    } })) });
  }
  reorg() {
    const s = this.s; let moved = 0;
    const active = new Set(s.tasks.flatMap(t => t.needs.filter(n => !n.got).map(n => n.topic)));
    for (const t of this.r.shuffle(s.topics).slice(0, 12)) {
      if (active.has(t.id)) continue;
      const old = t.home; t.home = this.otherDept([old]); moved++;
      if (t.doc.state === 'good') { t.doc.state = 'wrong'; t.doc.says = old; t.doc.flags = [2]; t.doc.good = -1; t.doc.fixed = false; }
      else if (t.doc.state === 'wrong' && t.doc.says === t.home) t.doc.state = 'good';
      else if (t.doc.state === 'missing') t.doc.hintDept = t.home;
    }
    this.note(`Reorg! ${moved} datasets changed owners overnight. Trust no wiki.`, 'warn');
  }
  note(text, tone = 'info', quiet = false) {
    this.s.news.unshift({ day: this.s.day, t: Math.round(this.s.t), text, tone });
    if (this.s.news.length > 40) this.s.news.length = 40;
    this.ev('note', { text, tone, quiet });
  }

  // ---------- calendars ----------
  makeCalendar() {
    const s = this.s, r = this.r, ev = this.event, cal = s.cal = [];
    let share = (this.st.meet ?? T.meetShare) + (s.rank >= 3 && !this.st.meet ? 0.05 : 0);
    if (ev === 'offsite') share *= 0.5;
    if (ev === 'onboard') share = Math.min(share, 0.36);
    const target = share * T.dayMin;
    const boss = this.boss();
    const team = s.npcs.filter(n => n.dept === s.dept && !n.out).map(n => n.id);
    const add = (a, len, o) => { const m = { id: s.nid++, a, b: a + len, att: 0, state: 'due', warned: false, ...o }; cal.push(m); return m; };
    const homeF = s.rank >= 4 ? EXEC : this.D.floor;
    if (ev === 'townhall') add(300, 60, { title: 'Town Hall: “Embracing Change”', f: LOBBY, org: s.npcs.find(n => n.role === 'ceo').id, who: s.npcs.filter(n => !n.out).map(n => n.id), must: true, kind: 'hall' });
    const standupAt = ev === 'onboard' ? 90 : r.pick([30, 30, 60]);
    add(standupAt, 30, { title: 'Daily Standup', f: homeF, org: boss.id, who: s.rank >= 4 ? [boss.id] : team, kind: 'standup', must: true });
    let total = cal.reduce((q, m) => q + m.b - m.a, 0), guard = 0;
    const titles = r.shuffle(C.MEETINGS);
    while (total < target - 20 && guard++ < 120) {
      const len = target - total < 50 || guard > 60 ? 30 : r.pick([30, 60, 60, 60]);
      const a = r.int(ev === 'onboard' ? 5 : 2, 15) * 30;
      if (a + len > T.dayMin) continue;
      const gap = guard < 60 ? 30 : 15;
      if (cal.some(m => a < m.b + gap && a + len + gap > m.a)) continue;
      const cross = r.chance(0.55);
      let f, org, who;
      if (s.rank >= 3 && r.chance(0.5) || (cross && r.chance(0.15))) {
        const vp = r.pick(s.npcs.filter(n => n.role === 'vp'));
        f = EXEC; org = vp.id; who = [vp.id, ...r.shuffle(s.npcs.filter(n => n.role === 'boss')).slice(0, 3).map(n => n.id)];
      } else if (cross) {
        const d = this.otherDept([s.dept]); const ppl = s.npcs.filter(n => n.dept === d);
        f = DEPTS[d].floor; org = ppl[0].id; who = r.shuffle(ppl).slice(0, 3).map(n => n.id); if (!who.includes(org)) who.push(org);
      } else { f = homeF; org = boss.id; who = r.shuffle(team).slice(0, 3); if (!who.includes(org)) who.push(org); }
      add(a, len, { title: titles.pop() ?? r.pick(C.MEETINGS), f, org, who, kind: cross ? 'sync' : 'team', must: r.chance(0.25) });
      total += len;
    }
    cal.sort((x, y) => x.a - y.a);
  }
  booked() { return this.s.cal.filter(m => m.state !== 'declined').reduce((q, m) => q + m.b - m.a, 0); }

  makeSchedule(n) {
    const r = this.r, tr = TRAITS[n.trait], [hf, hx] = this.post(n), ev = this.event;
    const blocks = [];
    const free = (a, b) => !blocks.some(k => a < k.b && b > k.a);
    const put = (a, b, k, f = hf, x = hx, extra) => { a = clamp(a, 0, T.dayMin); b = clamp(b, 0, T.dayMin); if (b - a >= 10 && free(a, b)) { blocks.push({ a, b, k, f, x, ...extra }); return true; } return false; };
    for (const m of this.s.cal) if (m.who.includes(n.id)) put(m.a, m.b, m.kind === 'hall' ? 'hall' : 'meet', m.f, m.kind === 'hall' && n.role === 'ceo' ? 1610 : seatX(m.f, m.who.indexOf(n.id)), { m: m.id, title: m.title });
    const senior = n.role === 'boss' || n.role === 'vp' || n.role === 'ceo';
    if (ev === 'offsite' && (n.role === 'vp' || n.role === 'ceo')) { n.sched = [{ a: 0, b: T.dayMin, k: 'off', f: hf, x: hx }]; return; }
    // keep the player's own boss reachable on day one
    const arrive = this.s.day === 0 ? 0 : Math.max(0, tr.arrive + r.int(-2, 2) * 5);
    const leave = n.role === 'ceo' ? 450 : Math.min(T.dayMin, tr.leave + r.int(0, 3) * 5);
    if (arrive >= 15) put(0, Math.min(arrive, ...blocks.map(q => q.a)), 'away', LOBBY, 250);
    if (leave <= T.dayMin - 15) put(Math.max(leave, ...blocks.map(q => q.b)), T.dayMin, 'gone', LOBBY, 250);
    const tryPut = (a, len, k, f, x, extra) => { for (let i = 0; i < 8; i++) { const o = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 30; const st = Math.round((a + o) / 15) * 15; if (st >= 0 && st + len <= T.dayMin && put(st, st + len, k, f, x, extra)) return true; } return false; };
    tryPut(tr.lunch + r.int(-1, 1) * 15, tr.lunchLen ?? 45, 'lunch', LOBBY, cafeX(n.id));
    // other people's meetings
    const extra = n.role === 'steward' ? 2 : senior ? 3 : 1;
    for (let i = 0; i < extra; i++) {
      const f = n.role === 'vp' || n.role === 'ceo' ? EXEC : r.chance(0.6) ? hf : DEPTS[r.int(0, 4)].floor;
      const a = r.int(2, 14) * 30;
      if (this.s.cal.some(m => m.f === f && a < m.b && a + 45 > m.a)) continue;
      if (this.s.day === 0 && a < 90) continue;
      tryPut(a, r.pick([30, 45, 60]), 'meet', f, seatX(f, r.int(0, 5)), { title: r.pick(C.MEETINGS) });
    }
    const coffees = (tr.coffee ?? 1) + (n.role === 'steward' ? 1 : 0);
    for (let i = 0; i < coffees; i++) tryPut(r.int(3, 26) * 15, 20, 'coffee', hf, SPOT.coffee + 45 + (n.id % 3) * 22);
    const focus = (tr.focus ?? (r.chance(0.4) ? 1 : 0)) + (n.role === 'ceo' ? 1 : 0);
    for (let i = 0; i < focus; i++) { const a = r.int(6, 26) * 15; tryPut(a, 45, 'focus', hf, hx); }
    blocks.sort((p, q) => p.a - q.a);
    const out = []; let t = 0;
    for (const b of blocks) { if (b.a > t) out.push({ a: t, b: b.a, k: 'desk', f: hf, x: hx }); out.push(b); t = b.b; }
    if (t < T.dayMin) out.push({ a: t, b: T.dayMin + 60, k: 'desk', f: hf, x: hx });
    n.sched = out;
  }
  block(n, t = this.s.t) { return n.sched.find(b => t >= b.a && t < b.b) ?? n.sched[n.sched.length - 1]; }
  nextFree(n) { // minutes until they're reachable again
    let t = this.s.t;
    for (const b of n.sched) { if (b.b <= t) continue; if (!['meet', 'away', 'hall', 'off', 'gone'].includes(b.k)) return Math.max(0, b.a - this.s.t); t = b.b; }
    return -1;
  }
  place(n) {
    const b = this.block(n); n.act = b.k; n.f = b.f; n.x = b.x; n.path = null; n.hidden = ['away', 'gone', 'off'].includes(b.k);
    if (n.hidden) { n.f = LOBBY; n.x = 250; }
  }

  // ---------- tasks ----------
  get maxTasks() { return T.maxTasks + (this.has('hedge') ? 1 : 0); }
  makeTask(size, scripted = false) {
    const s = this.s, r = this.r, Z = T.taskSizes[size], ev = this.event;
    const used = new Set(s.tasks.flatMap(t => t.needs.map(n => n.topic)));
    let pool = this.D.tasks.map((_, i) => i).filter(i => !s.lastTask.includes(i));
    if (!pool.length) { s.lastTask = []; pool = this.D.tasks.map((_, i) => i); }
    const ti = r.pick(pool); s.lastTask.push(ti); if (s.lastTask.length > 6) s.lastTask.shift();
    const needs = [];
    for (let i = 0; i < Z.silos; i++) {
      const cands = s.topics.filter(t => t.home !== s.dept && !used.has(t.id));
      const fresh = cands.filter(t => !t.known && !t.seen);
      const t = r.pick(fresh.length > 2 && r.chance(0.85) ? fresh : cands); used.add(t.id); t.seen = true;
      if (scripted) { this.writeDoc(t, 'good'); t.doc.flags = []; t.doc.gone = false; t.doc.age = 6; t.doc.good = 0; const k = this.npc(t.keeper); if (k) t.doc.author = `${k.first} ${k.last}`; }
      needs.push({ topic: t.id, read: false, lead: -1, sure: false, got: false, ticket: 0, tries: [], seek: 0 });
    }
    // later on, some projects also need a signature from another department head
    let sign = 0;
    if (size === 2 || (size === 1 && s.rank >= 2 && r.chance(0.5))) { const b = this.staff(this.otherDept([s.dept]), 'boss'); if (b) sign = b.id; }
    const scale = 1 + s.rank * 0.12;
    let due = Z.dueMin * (ev === 'launch' ? 0.75 : 1) * (this.opts.relaxed ? 1.4 : 1);
    const impact = Math.round(Z.impact * scale * (ev === 'launch' ? 1.4 : 1) * (ev === 'audit' ? 1.2 : 1));
    return { id: s.nid++, title: this.D.tasks[ti], size, needs, work: 0, need: Math.round(Z.work * (1 + s.rank * 0.06)), impact, due: Math.round(this.abs + due), start: this.abs, sign, signed: false, giver: this.boss().id, kind: 'proj' };
  }
  assign(task) {
    this.s.tasks.push(task);
    this.ev('assigned', { id: task.id, title: task.title });
    return task;
  }
  stage(task) {
    if (task.needs.some(n => !n.got)) return 'gather';
    if (task.work < task.need) return 'work';
    if (task.sign && !task.signed) return 'sign';
    return 'deliver';
  }
  progress(task) {
    const g = task.needs.length ? task.needs.filter(n => n.got).length / task.needs.length : 1;
    return clamp(g * 0.35 + (task.work / task.need) * 0.55 + (this.stage(task) === 'deliver' ? 0.1 : 0), 0, 1);
  }
  task(id) { return this.s.tasks.find(t => t.id === id); }

  // Where the guidance arrow points for a task.
  goal(task) {
    const st = this.stage(task);
    if (st === 'gather') {
      const n = task.needs.find(q => !q.got && !q.ticket) ?? task.needs.find(q => !q.got);
      const top = this.s.topics[n.topic];
      if (n.got) return null;
      if (!n.read && n.lead < 0) return { kind: 'desk', ...this.nearWiki(), text: `Look up ${top.name} in the wiki` };
      if (n.ticket) return { text: `Ticket for ${top.name} clears in ${dur(n.ticket - this.abs)}`, wait: true, ...this.siloPos(top.home) };
      if (n.lead >= 0 && n.sure && this.ext?.asking === n.lead) return { text: `A coworker is fetching ${top.name}…`, wait: true, ...this.siloPos(n.lead) };
      if (n.lead >= 0) {
        const o = this.staff(n.lead, 'steward');
        return { ...this.siloPos(n.lead), text: `Get ${top.name} from ${DEPTS[n.lead].name}`, kind: 'silo', dept: n.lead, npc: o?.id };
      }
      const k = n.seek && this.npc(n.seek);
      if (k && !k.out) return { f: k.f, x: k.x, npc: k.id, text: `Ask ${k.first} where ${top.name} lives${this.busyTag(k)}`, kind: 'npc', busy: !this.reachable(k) };
      if (k && k.out) return { f: k.f, x: k.x, npc: k.id, text: `Catch ${k.first} before they leave!`, kind: 'npc' };
      const real = this.npc(top.keeper);
      if (n.noHint && real && !real.out) return { f: LOBBY, x: STATION.reception.x, st: 'reception', kind: 'reception', text: `Ask reception who knows ${top.name}` };
      return { f: LOBBY, x: STATION.archive.x, text: `Dig through the Archive for ${top.name}`, kind: 'archive', st: 'archive' };
    }
    if (st === 'work') return { ...this.desk, text: `Work on “${task.title}” at your desk`, kind: 'desk' };
    if (st === 'sign') { const n = this.npc(task.sign); return { f: n.f, x: n.x, npc: n.id, text: `Get ${n.first}’s sign-off${this.busyTag(n)}`, kind: 'npc', busy: !this.reachable(n) }; }
    const b = this.boss();
    if (this.reachable(b) && this.canEnter(b.f)) return { f: b.f, x: b.x, npc: b.id, text: `Deliver to ${b.first}`, kind: 'npc' };
    const [f, x] = this.post(b);
    if (!this.canEnter(f)) return { ...this.desk, text: 'Ship it from your desk', kind: 'desk' };
    return { f, x, text: `Leave it on ${b.first}’s desk`, kind: 'drop' };
  }
  busyTag(n) { if (this.reachable(n)) return ''; const f = this.nextFree(n); return f > 0 ? ` (busy until ${clock(this.s.t + f)})` : ' (out until tomorrow)'; }
  siloPos(d) { return { f: DEPTS[d].floor, x: SPOT.silo - 40, st: `silo${d}` }; }
  nearWiki() { return this.s.p.f === LOBBY ? { f: LOBBY, x: STATION.kiosk.x, st: 'kiosk' } : { ...this.desk }; }

  // ---------- resources ----------
  gain(kind, v, why) {
    const s = this.s; if (!v) return 0;
    if (kind === 'impact') { if (v > 0) v *= this.st.impact ?? 1; v = Math.round(v); s.impact = Math.max(0, s.impact + v); if (v > 0) { s.today.impact += v; this.addScore(v * 10); } }
    else if (kind === 'vis') { if (v > 0) v *= (this.st.vis ?? 1) * (this.is('mkt') ? 1.35 : 1); s.vis = Math.max(0, s.vis + v); if (v > 0) { s.today.vis += v; this.addScore(v * 8); } }
    else if (kind === 'standing') { if (v < 0 && this.has('golden')) v /= 2; if (v < 0 && this.opts.relaxed) v *= 0.6; s.standing = clamp(s.standing + v, 0, T.standingMax); if (s.standing <= 0 && !s.pip) this.startPip(); }
    else if (kind === 'energy') s.p.energy = clamp(s.p.energy + v, 0, T.energyMax);
    else if (kind === 'favors') s.favors = clamp(s.favors + v, 0, 9);
    if (why !== null && Math.abs(v) >= 1) this.ev('gain', { kind, v: Math.round(v), why });
    return v;
  }
  addScore(v) { this.s.score = Math.max(0, Math.round(this.s.score + v * this.st.mult)); }
  befriend(n, v, quiet) {
    if (!n) return 0;
    if (v > 0) { v *= (this.is('hr') ? 1.4 : 1) * (n.hired >= this.s.day - 1 && n.hired >= 0 ? T.newHireMult : 1) * (n.nemesis ? 0.6 : 1); }
    const before = tier(n.aff); n.aff = clamp(n.aff + v, 0, 100); n.met = true;
    const after = tier(n.aff);
    if (!quiet && Math.abs(v) >= 1) this.ev('aff', { id: n.id, v: Math.round(v), x: n.x, f: n.f });
    if (after > before) { this.ev('tier', { id: n.id, tier: after, name: n.first }); if (after >= 2) { this.addScore(150); this.note(`${n.first} ${n.last} is now ${after === 3 ? 'an Ally' : 'a Friend'}.`, 'good'); } }
    return v;
  }
  backers() { return this.s.npcs.filter(n => !n.out && n.aff >= T.friendAt); }
  req(rank = this.s.rank + 1) {
    const L = T.ladder[rank]; if (!L) return null;
    const k = (this.st.cost ?? 1) * (this.quick ? 0.3 : 1);
    return { impact: Math.round(L.impact * k), vis: Math.round(L.vis * k), backers: this.quick ? Math.min(1, L.backers) : L.backers };
  }
  canPromote() { const q = this.req(); return !!q && this.s.impact >= q.impact && this.s.vis >= q.vis && this.backers().length >= q.backers; }
  startPip() {
    this.s.pip = this.s.day + T.pipDays; this.s.standing = 10;
    this.note('You have been put on a Performance Improvement Plan.', 'bad');
    this.say({ kind: 'alert', tone: 'bad', title: 'Performance Improvement Plan', body: `HR has placed you on a PIP. They have drawn a little ladder on it, pointing down.\n\nRaise job security to ${T.pipRecover} by the end of ${dayName(Math.min(T.days - 1, this.s.pip - 1))} or you’re out. Ship work and show up to meetings.`, options: [{ label: 'I can turn this around' }] });
    this.ev('pip');
  }

  // ---------- dialogs ----------
  say(d) { d.options = d.options.filter(Boolean); if (this.dialog) this.queue.push(d); else { this.dialog = d; this.input.x = 0; this.ev('dialog', { kind: d.kind }); } return d; }
  choose(i) {
    const d = this.dialog; if (!d) return false;
    const o = d.options[i]; if (!o) return false;
    if (o.off) { this.ev('refuse', { why: o.off }); return false; }
    this.dialog = null; this.ev('choose', { kind: d.kind });
    o.fn?.();
    if (!this.dialog && this.queue.length) { this.dialog = this.queue.shift(); this.ev('dialog', { kind: this.dialog.kind }); }
    return true;
  }
  closeDialog() { const d = this.dialog; if (!d || d.locked) return false; const i = d.options.findIndex(o => o.back); if (i >= 0) return this.choose(i); this.dialog = this.queue.shift() ?? null; return true; }
  now(d) { // replace the current flow immediately (sub-menus)
    d.options = d.options.filter(Boolean); this.dialog = d; this.ev('dialog', { kind: d.kind });
  }

  // ---------- main step ----------
  get rate() {
    const k = this.opts.assist * (this.quick ? 3 : 1);
    if (this.mode === 'meet') return T.meetMinPerSec * k;
    if (this.mode === 'work') return T.workMinPerSec * k;
    if (this.mode === 'busy') return T.busyMinPerSec * k;
    if (this.mode === 'wait') return T.waitMinPerSec * k;
    return T.walkMinPerSec * k;
  }
  step(dt = T.stepSec) {
    const s = this.s;
    if (s.phase !== 'play' || this.dialog) return;
    this.time += dt;
    if (this.pending) { this.vx = 0; if (this.travel) this.stepTravel(dt); if ((this.pending.t -= dt) <= 0) { const d = this.pending.d; this.pending = null; this.input.x = 0; this.now(d); } return; }
    this.dashCd -= dt; this.cool -= dt; this.dashBuf -= dt; this.actBuf -= dt; this.mercy -= dt;
    if (this.buff > 0) this.buff -= dt;
    const dm = this.rate * dt;
    s.t += dm;
    this.stepPlayer(dt, dm);
    if (this.dialog || s.phase !== 'play') return;
    this.stepNpcs(dt);
    this.stepClock(dt, dm);
  }

  canEnter(f) {
    if (f !== EXEC) return true;
    const s = this.s;
    if (s.rank >= 3 || this.st.exec) return true;
    if (s.cal.some(m => m.f === EXEC && (m.state === 'due' || m.state === 'in') && s.t > m.a - 40 && s.t < m.b)) return true;
    return s.npcs.some(n => n.role === 'vp' && n.aff >= T.friendAt) || !!s.escort && s.escort === s.day + 1;
  }
  get liftOk() { return this.event !== 'outage'; }
  speed() { return T.walkSpeed * (this.st.speed ?? 1) * (this.has('shoes') ? 1.2 : 1) * (this.s.p.energy < 12 ? T.tiredSpeedMult : 1) * (this.quick ? 1.6 : 1); }

  // input edges -------------------------------------------------
  press(a) {
    if (this.s.phase !== 'play' || this.dialog || this.pending) return;
    if (a === 'act') {
      if (this.travel) { if (FEEL.buffer) this.actBuf = T.actBufferSec; return; }
      this.act();
    } else if (a === 'dash') this.tryDash();
    else if (a === 'up') this.vertical(1);
    else if (a === 'down') this.vertical(-1);
    else if (a === 'coffee') this.drink();
  }
  tryDash() {
    if (this.mode === 'work') return this.hit();
    if (this.mode === 'meet') return this.interject();
    if (this.mode !== 'walk') { this.stopMode(); return; }
    if (this.travel) { this.dashBuf = T.dashBufferSec; return; }
    if (this.dashCd > 0) { if (FEEL.buffer) this.dashBuf = T.dashBufferSec; return; }
    const cost = this.has('shoes') ? 0 : T.dashEnergy;
    if (this.s.p.energy < cost) { this.ev('refuse', { why: 'Too tired to power walk. Find coffee.' }); return; }
    this.gain('energy', -cost, null);
    if (this.input.x) this.s.p.face = Math.sign(this.input.x);
    this.auto = null; this.dashT = T.dashSec; this.dashCd = T.dashCooldownSec; this.dashBuf = 0;
    this.ev('dash', { x: this.s.p.x, f: this.s.p.f, dir: this.s.p.face });
  }
  nearShaft() {
    const x = this.s.p.x, R = T.reachU + T.reachGraceU;
    if (Math.abs(x - STAIRS_X) < R) return 'stairs';
    if (Math.abs(x - LIFT_X) < R) return 'lift';
    return null;
  }
  vertical(dir) {
    if (this.travel) { if (this.travel.kind === 'lift') { const to = clamp(this.travel.to + dir, 0, FLOORS - 1); if (to !== this.travel.to && this.gate(to)) { this.travel.to = to; this.ev('liftPick', { f: to }); } } else this.travel.queue = dir; return; }
    if (this.mode !== 'walk') { this.stopMode(); return; }
    const k = this.nearShaft();
    if (!k) {
      // walk to the nearest way up or down
      const to = this.s.p.f + dir; if (to < 0 || to >= FLOORS) return this.ev('refuse', { why: dir > 0 ? 'This is the top. Emotionally, too.' : 'There is nothing below the basement. Legal checked.' });
      if (!this.gate(to)) return;
      const via = route(this.s.p, { f: to, x: this.s.p.x }, this.liftOk);
      this.auto = { f: to, x: via.x, then: null }; this.ev('route'); return;
    }
    this.go(k, this.s.p.f + dir);
  }
  gate(f) {
    if (f < 0 || f >= FLOORS) { this.ev('refuse', { why: f < 0 ? 'Only bedrock and old servers down there.' : 'The roof is reserved for leadership.' }); return false; }
    if (!this.canEnter(f)) { this.ev('refuse', { why: 'Badge denied. The executive floor opens at Manager, by invitation, or with a VP friend.' }); this.ev('denied'); return false; }
    return true;
  }
  go(kind, to) {
    const p = this.s.p;
    if (!this.gate(to)) { this.auto = null; return false; }
    if (kind === 'lift' && !this.liftOk) { this.ev('refuse', { why: 'The lift is out of order today. Take the stairs.' }); return false; }
    this.cool = 0; this.vx = 0; this.dashT = 0;
    if (kind === 'stairs') { this.travel = { kind, from: p.f, to, t: 0, len: T.stairsSec * (this.quick ? 0.5 : 1), x0: p.x }; this.ev('stairs'); }
    else { const wait = Math.min(T.liftCallMaxSec, Math.abs(this.lift.y - p.f) * 0.08); this.lift.wait = wait; this.travel = { kind, from: p.f, to, t: -wait, phase: 'in', x0: p.x }; this.ev('liftCall'); }
    return true;
  }
  rideTo(f) { // from the floor picker
    if (f === this.s.p.f) return;
    if (this.mode !== 'walk') this.stopMode();
    if (Math.abs(this.s.p.x - LIFT_X) < T.reachU + T.reachGraceU && this.liftOk) { this.auto = null; this.go('lift', f); }
    else this.walkTo(f, this.liftOk && this.canEnter(f) ? LIFT_X : STAIRS_X);
  }
  walkTo(f, x, then = null) {
    if (this.dialog || this.pending || this.s.phase !== 'play') return false;
    if (f !== this.s.p.f && !this.gate(f)) return false;
    if (this.mode !== 'walk') this.stopMode();
    this.auto = { f, x: clamp(x, MIN_X, MAX_X), then }; this.ev('route');
    return true;
  }

  stepPlayer(dt, dm) {
    const p = this.s.p;
    if (this.travel) return this.stepTravel(dt);
    if (this.mode === 'work') { if (this.input.x) this.stopMode(); else return this.stepWork(dt, dm); }
    if (this.mode === 'meet') return this.stepMeet(dt, dm);
    if (this.mode === 'busy') { this.busy.t += dm; if (this.input.x && this.busy.t > 2) { this.ev('cancel'); this.stopMode(); } else { if (this.busy.t >= this.busy.len) { const b = this.busy; this.busy = null; this.mode = 'walk'; b.fn(); } return; } }
    if (this.mode === 'wait') {
      if (this.input.x) { this.joinAfter = 0; this.stopMode(); }
      else if (this.s.t >= this.waitUntil) { this.stopMode(); const m = this.joinAfter && this.meetingHere(); this.joinAfter = 0; if (m) this.join(m); }
      return;
    }

    let want = this.input.x;
    if (want) { if (this.auto) this.auto = null; }
    else if (this.auto) want = this.steer();
    if (this.travel || this.mode !== 'walk') return;
    if (this.dashBuf > 0 && this.dashCd <= 0) this.tryDash();
    const sp = this.speed();
    if (this.dashT > 0) { this.dashT -= dt; this.vx = p.face * T.dashSpeed; if (this.dashT <= 0) this.carry = T.dashCarrySec; }
    else {
      const target = want * sp;
      if (this.carry > 0 && Math.abs(this.vx) > sp) { this.carry -= dt; this.vx -= Math.sign(this.vx) * Math.min(Math.abs(this.vx) - (want ? sp : sp * 0.5), (T.dashSpeed / T.dashCarrySec) * dt * 0.8); if (!want) this.vx *= 0.9; }
      else {
        const turning = want && this.vx && Math.sign(want) !== Math.sign(this.vx);
        const acc = (sp / (want ? T.accelSec : T.stopSec)) * (turning ? T.turnBoost : 1) * dt;
        this.vx += clamp(target - this.vx, -acc, acc);
      }
      if (want) p.face = Math.sign(want);
    }
    const nx = clamp(p.x + this.vx * dt, MIN_X, MAX_X);
    if (nx === p.x && this.vx) { if (this.dashT > 0) this.ev('bump', { x: p.x, f: p.f }); this.cool = 0; this.vx = 0; this.dashT = 0; }
    this.s.stats.walked += Math.abs(nx - p.x); p.x = nx;
    if (this.actBuf > 0) { const tg = this.target(); if (tg) { this.actBuf = 0; this.act(); } }
  }
  steer() {
    const a = this.auto, p = this.s.p;
    if (a.npc) { const n = this.npc(a.npc); if (!n) { this.auto = null; return 0; } a.f = n.f; a.x = n.x + (p.x < n.x ? -45 : 45); if (n.f !== p.f && !this.canEnter(n.f)) { this.auto = null; this.gate(n.f); return 0; } }
    if (a.vendor) { if (!this.s.vendor) { this.auto = null; return 0; } const v = this.vendorPos(); a.f = v.f; a.x = clamp(v.x + (p.x < v.x ? -50 : 50), MIN_X, MAX_X); if (v.f === p.f && Math.abs(v.x - p.x) < 70) a.x = p.x; }
    let tx = a.x;
    if (a.f !== p.f) {
      const via = route(p, a, this.liftOk); tx = via.x;
      if (Math.abs(p.x - tx) < 14) { this.go(via.kind, via.kind === 'stairs' ? p.f + Math.sign(a.f - p.f) : a.f); return 0; }
    } else if (Math.abs(p.x - tx) < 10) {
      this.auto = null; this.vx = 0;
      if (a.npc) { const n = this.npc(a.npc); if (n) { p.face = Math.sign(n.x - p.x) || 1; } }
      if (a.then) this.use(a.then);
      return 0;
    }
    const d = tx - p.x; return clamp(d / 40, -1, 1) || 0;
  }
  stepTravel(dt) {
    const tr = this.travel, p = this.s.p; tr.t += dt;
    if (tr.kind === 'stairs') {
      const u = clamp(tr.t / tr.len, 0, 1); p.x = tr.x0 + (STAIRS_X - tr.x0) * Math.min(1, u * 3);
      if (u >= 1) { p.f = tr.to; this.travel = null; this.ev('arrive', { f: p.f }); if (tr.queue && !this.auto) { const to = p.f + tr.queue; if (to >= 0 && to < FLOORS && this.canEnter(to)) this.go('stairs', to); } else if (this.holdY && !this.auto) { const to = p.f + this.holdY; if (to >= 0 && to < FLOORS && this.canEnter(to)) this.go('stairs', to); } }
      return;
    }
    if (tr.t < 0) { this.lift.y += (tr.from - this.lift.y) * Math.min(1, dt * 14); p.x += (LIFT_X - p.x) * Math.min(1, dt * 12); return; }
    if (tr.phase === 'in') { this.lift.y = tr.from; p.x += (LIFT_X - p.x) * Math.min(1, dt * 20); if (tr.t >= T.liftDoorSec) { tr.phase = 'ride'; p.x = LIFT_X; this.ev('liftGo'); } return; }
    if (tr.phase === 'ride') {
      const d = tr.to - this.lift.y, mv = T.liftSpeedFloorsPerSec * (this.quick ? 2 : 1) * dt;
      if (Math.abs(d) <= mv) { this.lift.y = tr.to; tr.phase = 'out'; tr.t = 0; p.f = tr.to; this.lift.f = tr.to; this.ev('ding', { f: p.f }); }
      else { this.lift.y += Math.sign(d) * mv; p.f = Math.round(this.lift.y); }
      return;
    }
    if (tr.t >= T.liftDoorSec) { this.travel = null; this.ev('arrive', { f: p.f }); }
  }
  // continuous floor position for drawing
  get pf() { const tr = this.travel; if (!tr) return this.s.p.f; if (tr.kind === 'lift') return tr.t < 0 ? tr.from : this.lift.y; const u = clamp(tr.t / tr.len, 0, 1); return tr.from + (tr.to - tr.from) * (u * u * (3 - 2 * u)); }

  // ---------- interaction ----------
  reachable(n) { return n && !n.hidden && !n.out && !['meet', 'hall', 'off', 'away', 'gone'].includes(n.act); }
  targets() {
    const p = this.s.p, out = [], R = T.reachU;
    const g = this.focusGoal();
    for (const st of STATIONS) {
      if (st.f !== p.f) continue;
      const d = Math.abs(st.x - p.x), rad = st.kind === 'room' ? 150 : st.kind === 'silo' ? 120 : R;
      if (d > rad) continue;
      let pri = d;
      if (st.kind === 'room') { const m = this.meetingHere(); if (!m) continue; pri = -200; }
      if (st.kind === 'ceo') continue;
      if (g && g.st === st.id) pri -= 120;
      out.push({ kind: st.kind, id: st.id, x: st.x, f: st.f, label: this.stLabel(st), pri, ref: st });
    }
    const dk = this.desk;
    if (dk.f === p.f && Math.abs(dk.x - p.x) < R) out.push({ kind: 'desk', id: 'desk', x: dk.x, f: dk.f, label: this.deskLabel(), pri: Math.abs(dk.x - p.x) - (g?.kind === 'desk' ? 150 : 30) });
    const b = this.boss(), [bf, bx] = this.post(b);
    if (bf === p.f && Math.abs(bx - p.x) < R && !(this.reachable(b) && b.f === bf && Math.abs(b.x - bx) < 60)) {
      const ready = this.s.tasks.some(t => this.stage(t) === 'deliver');
      if (ready || this.canPromote() || this.s.tasks.length < this.maxTasks) out.push({ kind: 'drop', id: 'drop', x: bx, f: bf, label: ready ? `Leave work on ${b.first}’s desk` : this.canPromote() ? 'Leave a promotion request' : 'Check the backlog tray', pri: Math.abs(bx - p.x) - (ready ? 150 : 0) });
    }
    if (Math.abs(LIFT_X - p.x) < 60 && this.liftOk) out.push({ kind: 'lift', id: 'lift', x: LIFT_X, f: p.f, label: 'Choose a floor', pri: Math.abs(LIFT_X - p.x) + 30 });
    for (const n of this.s.npcs) {
      if (n.hidden || n.f !== p.f || n.lift > 0 || n.said) continue;
      const d = Math.abs(n.x - p.x); if (d > R) continue;
      const inMeet = n.act === 'meet' || n.act === 'hall';
      if (inMeet && !n.out) continue;
      let pri = d + (n.path ? 25 : 0) - 10;
      if (g?.npc === n.id) pri -= 160;
      if (this.urgentFor(n)) pri -= 80;
      out.push({ kind: 'npc', id: n.id, x: n.x, f: n.f, label: n.out ? `Say goodbye to ${n.first}` : `Talk to ${n.first}`, pri, ref: n });
    }
    if (this.s.vendor) { const v = this.vendorPos(); if (v.f === p.f && Math.abs(v.x - p.x) < R + 30) out.push({ kind: 'vendor', id: 'vendor', x: v.x, f: v.f, label: `Confront ${this.s.vendor.name}`, pri: -250 }); }
    for (const q of this.peers) {
      if (q.f !== p.f || Math.abs(q.x - p.x) > R) continue;
      out.push({ kind: 'peer', id: q.id, x: q.x, f: q.f, label: `Nod at ${q.name}`, pri: Math.abs(q.x - p.x) + (q.ask >= 0 ? -60 : 40), ref: q });
    }
    if (this.ext?.incident && this.ext.incident.f === p.f && Math.abs(this.ext.incident.x - p.x) < 110) { const i = this.ext.incident; out.push({ kind: 'incident', id: 'incident', x: i.x, f: i.f, label: i.verb, pri: -180 }); }
    return out.sort((a, b) => a.pri - b.pri);
  }
  urgentFor(n) {
    if (n.out) return n.leaving && (n.aff >= 25 || this.s.tasks.some(t => t.needs.some(q => !q.got && q.lead < 0 && this.s.topics[q.topic].keeper === n.id)));
    if (n.favor?.taken && n.favor.ready) return true;
    if (n.marked === this.s.day) return true;
    return this.s.tasks.some(t => (this.stage(t) === 'sign' && t.sign === n.id) || (this.stage(t) === 'deliver' && this.boss() === n) || t.needs.some(q => !q.got && q.lead < 0 && q.seek === n.id));
  }
  target() { return this.targets()[0] ?? null; }
  stLabel(st) {
    switch (st.kind) {
      case 'coffee': return 'Pour a coffee';
      case 'room': return `Join “${this.meetingHere()?.title}”`;
      case 'silo': return `Access the ${st.label}`;
      case 'door': return this.s.t > 360 ? 'Head home early' : 'Stare longingly outside';
      case 'reception': return 'Ask reception';
      case 'kiosk': return 'Search the wiki';
      case 'cafe': return 'Eat at the cafeteria';
      case 'archive': return 'Search the Archive';
    }
    return st.label;
  }
  deskLabel() {
    const ts = this.s.tasks;
    if (ts.some(t => t.needs.some(n => !n.got && !n.read && n.lead < 0))) return 'Search the wiki';
    if (ts.some(t => this.stage(t) === 'work')) return 'Get to work';
    return 'Sit at your desk';
  }
  act() {
    if (this.mode === 'work') return this.hit();
    if (this.mode === 'meet') return this.interject();
    if (this.mode === 'wait' || this.mode === 'busy') { if (this.mode === 'wait') this.stopMode(); return; }
    if (this.cool > 0) return; // swallow presses meant for the activity that just ended
    const t = this.target();
    if (!t) { if (FEEL.buffer && Math.abs(this.vx) > 50 && this.actBuf <= 0) this.actBuf = T.actBufferSec; this.ev('whiff'); return; }
    this.use(t);
  }
  use(t) {
    this.vx = 0;
    if (t.x !== this.s.p.x && t.kind !== 'room') this.s.p.face = Math.sign(t.x - this.s.p.x) || 1;
    this.ev('use', { kind: t.kind });
    switch (t.kind) {
      case 'npc': { const n = this.npc(t.id); if (n) this.talk(n); break; }
      case 'desk': this.useDesk(); break;
      case 'drop': this.useDrop(); break;
      case 'kiosk': this.useKiosk(); break;
      case 'silo': this.useSilo(STATION[t.id].dept); break;
      case 'coffee': this.pour(); break;
      case 'room': {
        const m = this.meetingHere(); if (m) { this.join(m); break; }
        const nx = this.s.cal.find(q => q.f === this.s.p.f && q.state === 'due' && q.a > this.s.t);
        if (nx && nx.a - this.s.t < 60) { this.wait(nx.a - this.s.t - 5); this.joinAfter = nx.id; } else if (nx) this.ev('refuse', { why: `Early. “${nx.title}” starts at ${clock(nx.a)}.` });
        break;
      }
      case 'more': if (this.s.tasks.length < this.maxTasks) this.backlog(); break;
      case 'cafe': this.useCafe(); break;
      case 'archive': this.useArchive(); break;
      case 'reception': this.useReception(); break;
      case 'door': this.useDoor(); break;
      case 'vendor': this.confront(); break;
      case 'lift': this.pickFloor(); break;
      case 'peer': this.ext?.talk(t.id); break;
      case 'incident': this.ext?.help(); break;
    }
  }
  // Go to a thing and use it on arrival (click / tap / objective button).
  pursue(g) {
    if (!g || g.f == null) return false;
    let then = null;
    if (g.npc) {
      const n = this.npc(g.npc); if (!n) return false;
      if (!n.out && !n.hidden && !this.reachable(n)) { const nf = this.nextFree(n); this.now({ kind: 'talk', who: n.id, title: `${n.first} is busy`, sub: this.block(n).title ?? ACTS[n.act], body: nf > 0 ? `${n.first} is ${(ACTS[n.act] ?? 'busy').toLowerCase()} on ${floorLabel(n.f)} and free again at ${clock(this.s.t + nf)}.` : `${n.first} is booked solid for the rest of the day.`, options: [nf > 0 && nf <= 90 && { label: `Wait ${dur(nf)} for ${n.first}`, fn: () => { this.stopMode(); this.wait(nf + 1); } }, { label: 'Check their calendar', fn: () => this.ev('open', { panel: 'people', id: n.id }) }, { label: 'Do something else', back: true }] }); return true; }
      if (n.hidden) { const [f, x] = this.post(n); this.ev('refuse', { why: `${n.first} is ${(ACTS[n.act] ?? 'away').toLowerCase()}. Heading to their desk.` }); return this.walkTo(f, x - 40); } if (!this.walkTo(n.f, n.x, { kind: 'npc', id: n.id, x: n.x })) return false; this.auto.npc = n.id; return true; }
    if (g.st) { const st = STATION[g.st]; then = { kind: st.kind, id: st.id, x: st.x }; }
    else if (g.kind === 'desk') then = { kind: 'desk', id: 'desk', x: g.x };
    else if (g.kind === 'drop') then = { kind: 'drop', id: 'drop', x: g.x };
    else if (g.kind) then = { kind: g.kind, id: g.id, x: g.x };
    if (g.wait || g.fetch) then = null;
    if (g.kind === 'vendor') { if (!this.walkTo(g.f, g.x, then)) return false; this.auto.vendor = true; return true; }
    return this.walkTo(g.f, g.x, then);
  }
  pickFloor() {
    const opts = [];
    for (let f = FLOORS - 1; f >= 0; f--) if (f !== this.s.p.f) opts.push({ label: `${floorLabel(f)} · ${floorTitle(f)}`, tag: f === this.desk.f ? 'Your desk' : '', off: this.canEnter(f) ? '' : 'Badge denied', fn: () => this.go('lift', f), f });
    opts.push({ label: 'Stay here', back: true });
    this.say({ kind: 'lift', title: 'Lift', body: 'Smooth jazz intensifies.', options: opts });
  }
  stopMode() {
    if (this.mode === 'meet') return this.leaveMeeting();
    if (this.mode === 'work') this.ev('stand');
    this.mode = 'walk'; this.work = null; this.busy = null;
  }
  doBusy(label, len, fn, kind = 'busy') { this.mode = 'busy'; this.busy = { label, len, t: 0, fn, kind }; this.vx = 0; this.auto = null; this.ev('busy', { kind }); }
  wait(min) { if (this.mode !== 'walk' || this.travel) return; this.joinAfter = 0; this.mode = 'wait'; this.waitUntil = Math.min(T.dayMin, this.s.t + min); this.auto = null; this.vx = 0; this.ev('wait'); }

  // ---------- guidance ----------
  focusTask() { return this.task(this.focus) ?? this.s.tasks.slice().sort((a, b) => a.due - b.due)[0]; }
  soonMeeting(within = T.meetWarnMin) { return this.s.cal.find(m => m.state === 'due' && this.s.t >= m.a - within && this.s.t < m.b - 5); }
  focusGoal() {
    const s = this.s;
    if (this.track) { const n = this.npc(this.track); if (n && !n.hidden) return { f: n.f, x: n.x, npc: n.id, text: `Find ${n.first}`, kind: 'npc' }; if (n) { const [f, x] = this.post(n); return { f, x, text: `${n.first} isn’t in. Their desk is here`, kind: 'spot', wait: true }; } this.track = 0; }
    const m = this.soonMeeting();
    if (m && this.mode !== 'meet') return { f: m.f, x: STATION[`room${m.f}`].x, st: s.t >= m.a - 10 ? `room${m.f}` : null, kind: 'room', text: `${m.title} ${s.t < m.a ? `in ${dur(m.a - s.t)}` : 'has started!'}`, urgent: true, wait: s.t < m.a - 10 };
    if (s.vendor && !s.vendor.ignored) { const v = this.vendorPos(); return { f: v.f, x: v.x, kind: 'vendor', id: 'vendor', text: `Stop ${s.vendor.name} from ${C.SAAS[s.vendor.saas][0]}`, urgent: true }; }
    const fav = s.npcs.find(n => n.favor?.taken && !n.out);
    if (fav && this.focus === 'favor') return this.favorGoal(fav);
    if (this.canPromote()) { const b = this.boss(); if (this.reachable(b) && this.canEnter(b.f)) return { f: b.f, x: b.x, npc: b.id, kind: 'npc', text: `Ask ${b.first} for a promotion!`, promo: true }; const [f, x] = this.post(b); if (this.canEnter(f)) return { f, x, kind: 'drop', text: 'Hand in your promotion case!', promo: true }; }
    if (fav && (!fav.favor.ready || this.reachable(fav)) && (fav.favor.trade || !this.focus)) return this.favorGoal(fav);
    const t = this.focusTask();
    if (t) { const g = this.goal(t); if ((g?.wait || g?.busy) && this.focus !== t.id || g?.wait) { const o = s.tasks.map(q => this.goal(q)).find(q => q && !q.wait && !q.busy); if (o) return o; if (fav) return this.favorGoal(fav); } return g; }
    if (fav) return this.favorGoal(fav);
    const b = this.boss();
    if (this.reachable(b) && this.canEnter(b.f)) return { f: b.f, x: b.x, npc: b.id, kind: 'npc', text: `Get a new project from ${b.first}` };
    return { ...this.desk, kind: 'desk', text: 'Pick up a project at your desk' };
  }

  // ---------- coffee & sundries ----------
  get cupCap() { return this.has('thermos') ? 4 : T.coffeeCap; }
  pour() {
    const p = this.s.p;
    if (this.event === 'freeze' && this.s.t > 180) return this.ev('refuse', { why: 'Budget freeze. The machine dispenses only a warm sense of regret.' });
    if (p.energy < 60 && p.coffees >= this.cupCap) return this.drink();
    if (p.coffees >= this.cupCap) return this.ev('refuse', { why: 'Your hands are full of coffee.' });
    p.coffees = this.cupCap; this.ev('pour', { x: p.x, f: p.f });
  }
  drink() {
    const p = this.s.p;
    if (p.coffees <= 0) return this.ev('refuse', { why: 'No coffee. Every floor has a machine by the stairs.' });
    if (p.energy > 92) return this.ev('refuse', { why: 'You are already vibrating at full capacity.' });
    p.coffees--; this.s.stats.coffees++; this.gain('energy', T.coffeeEnergy * (this.has('thermos') ? 1.4 : 1)); this.ev('drink');
  }
  useCafe() {
    const s = this.s, lunch = s.t >= 150 && s.t <= 300;
    const here = s.npcs.filter(n => n.act === 'lunch' && !n.hidden && n.f === LOBBY && !n.out);
    this.say({ kind: 'cafe', title: 'Cafeteria', body: lunch ? `Today’s special: Synergy Surprise. ${here.length ? `${here.length} colleague${here.length > 1 ? 's are' : ' is'} eating here.` : 'It’s quiet.'}` : 'The hot lunch runs 11:30 to 14:00. Right now there is one (1) yoghurt of unknown ownership.', options: [
      { label: 'Join a table', hint: `20 min · +energy · rapport with ${Math.min(4, here.length)} nearby`, off: !lunch ? 'Lunch is 11:30–14:00' : s.today.lunch ? 'You already had lunch' : '', fn: () => this.doBusy('Networking over soup', 20, () => { s.today.lunch = true; this.gain('energy', T.lunchEnergy); for (const n of here.slice(0, 4)) this.befriend(n, 8 * (this.has('lunch') ? 1.5 : 1)); }, 'eat') },
      { label: 'Eat the mystery yoghurt', hint: '+15 energy', off: s.today.yog ? 'There was only one' : '', fn: () => { s.today.yog = true; this.gain('energy', 15); this.ev('drink'); } },
      { label: 'Leave', back: true },
    ] });
  }
  useReception() {
    const s = this.s;
    const lost = s.tasks.flatMap(t => t.needs.filter(n => !n.got && n.lead < 0 && n.read && !n.seek).map(n => [t, n]));
    this.say({ kind: 'talk', title: 'Reception', sub: 'Gladys · has seen eleven CEOs come and go', body: this.r.pick(['“Welcome to Mammoth Global, where your call is important to us. Your presence, less so.”', '“Lanyards must be visible at all times. Souls are optional.”', '“If you’re looking for meaning, that’s on a floor we don’t have.”']), options: [
      ...lost.map(([t, n]) => { const top = s.topics[n.topic], k = this.npc(top.keeper); return { label: `Who knows about ${top.name}?`, hint: 'Gladys knows everyone · 10 min', fn: () => this.doBusy('Gladys consults her binder', 10, () => { if (k && !k.out) { n.seek = k.id; this.say({ kind: 'talk', title: 'Reception', body: `“${top.name[0].toUpperCase() + top.name.slice(1)}? That’ll be ${k.first} ${k.last}, ${this.roleName(k)}. Check their calendar, dear.”`, options: [{ label: 'Thank you, Gladys' }] }); } else this.say({ kind: 'talk', title: 'Reception', body: '“The last one who knew that is gone. Try the Archive, behind you. Mind the dust.”', options: [{ label: 'To the Archive' }] }); }) }; }),
      { label: 'Ask for building gossip', hint: 'Reveals who is free right now', fn: () => this.ev('open', { panel: 'people' }) },
      !this.canEnter(EXEC) && { label: 'Bluff a visitor pass to the top floor', hint: '1 Favor', off: s.favors < 1 ? 'Needs a Favor' : '', fn: () => { this.gain('favors', -1); s.escort = s.day + 1; this.note('Gladys lends you a visitor pass for today.', 'good'); } },
      { label: 'Leave', back: true },
    ] });
  }
  useDoor() {
    if (this.s.t > 360) this.say({ kind: 'talk', title: 'Revolving door', body: 'Slip out before five? Any meetings left today will count as missed.', options: [{ label: 'Go home', fn: () => this.endDay() }, { label: 'Stay a while', back: true }] });
    else this.say({ kind: 'talk', title: 'Revolving door', body: this.r.pick(['Outside, people are walking dogs in the sunshine. Disgusting.', 'The door revolves. So does middle management.', 'You could leave. But the vesting cliff is right there.']), options: [{ label: 'Back to work', back: true }] });
  }

  // ---------- desk & wiki ----------
  openNeeds() { return this.s.tasks.flatMap(t => t.needs.map((n, i) => ({ t, n, i }))).filter(o => !o.n.got); }
  useKiosk() {
    const o = this.openNeeds();
    if (!o.length) return this.say({ kind: 'wiki', title: 'Mammoth Wiki', body: '“Welcome to the single source of truth (one of nine).” You have nothing to look up right now.', doc: { missing: true, title: 'Main Page', text: 'Pages: 48,201. Pages updated this year: 12.' }, options: [{ label: 'Close', back: true }] });
    const pick = o.find(q => !q.n.read) ?? o.find(q => q.t === this.focusTask()) ?? o[0];
    this.openDoc(pick.t, pick.n);
  }
  useDesk() {
    const s = this.s, unread = this.openNeeds().find(q => !q.n.read && q.n.lead < 0);
    if (unread) return this.openDoc(unread.t, unread.n);
    const workable = s.tasks.filter(t => this.stage(t) === 'work');
    const opts = [];
    for (const t of s.tasks) if (this.stage(t) === 'deliver') opts.push({ label: `Email “${t.title}” over`, hint: 'No face time: no Visibility bonus', fn: () => this.deliver(t, false) });
    const fixable = s.topics.filter(t => t.known && t.doc.state !== 'good');
    const reread = this.openNeeds().filter(q => q.n.lead < 0 || !q.n.sure);
    if (workable.length === 1 && !opts.length && !fixable.length) return this.startWork(workable[0]);
    for (const t of workable) opts.push({ label: `Work on “${t.title}”`, hint: `${Math.floor((t.work / t.need) * 100)}% done`, fn: () => this.startWork(t), pri: 1 });
    for (const t of fixable.slice(0, 2)) opts.push({ label: `Fix the wiki: ${t.name}`, hint: `${T.fixDocMin} min · +${this.fixValue} Impact · stays fixed`, fn: () => this.doBusy('Writing documentation. Heroic.', T.fixDocMin, () => this.fixDoc(t), 'type') });
    for (const q of reread.slice(0, 2)) opts.push({ label: `Reread docs: ${s.topics[q.n.topic].name}`, fn: () => this.openDoc(q.t, q.n) });
    if (s.tasks.length < this.maxTasks) opts.push({ label: 'Pull a project from the backlog', hint: 'Choose one of three', fn: () => this.backlog() });
    opts.push({ label: 'Wait 30 minutes', hint: 'Stare at the screen until something happens', fn: () => this.wait(30) });
    opts.push({ label: 'Step away', back: true });
    this.say({ kind: 'desk', title: 'Your desk', sub: this.title(), body: workable.length || s.tasks.length ? 'Forty-one unread emails. Three are about a fridge.' : 'Inbox zero. A deeply suspicious condition.', options: opts });
  }
  get fixValue() { return T.fixDocImpact * (this.has('wiki') ? 3 : 1); }
  fixDoc(t) {
    t.doc = { ...t.doc, state: 'good', says: t.home, flags: [], good: 0, age: 0, author: 'You', gone: false, fixed: true, body: 0 };
    this.s.stats.fixed++; this.gain('impact', this.fixValue, 'Docs fixed'); this.ev('fixed');
  }
  backlog() {
    const s = this.s;
    if (s.tasks.length >= this.maxTasks) return this.ev('refuse', { why: 'Your plate is full. Leadership admires that, briefly.' });
    if (!s.offer || s.offer.day !== s.day || s.offer.n !== s.stats.shipped + s.stats.cancelled) s.offer = { day: s.day, n: s.stats.shipped + s.stats.cancelled, list: [0, 1, 2].map(i => this.makeTask(i)) };
    const names = ['Quick win', 'Standard', 'Strategic bet'];
    this.now({ kind: 'backlog', title: 'The Backlog', sub: 'Prioritised by whoever shouted last', body: 'Bigger bets pay more, need more sign-offs and give vendors longer to kill them.', options: [
      ...s.offer.list.map(t => ({ label: t.title, tag: names[t.size], hint: `+${Math.round(t.impact * (this.st.impact ?? 1))} Impact · ${t.needs.length} dataset${t.needs.length > 1 ? 's' : ''}${t.sign ? ' · sign-off' : ''} · due in ${dur(t.due - t.start)}`, fn: () => { const len = t.due - t.start; t.start = this.abs; t.due = this.abs + len; t.giver = this.boss().id; s.offer = null; this.assign(t); this.focus = t.id; } })),
      { label: 'Not now', back: true },
    ] });
  }

  docView(top) {
    const d = top.doc, s = this.s;
    const title = cap(fill(C.DOC_TITLES[d.title], { t: top.name }));
    if (d.state === 'missing') {
      const k = d.hint && this.npc(d.hint);
      return { missing: true, title, text: C.DOC_MISSING[d.body], hint: k ? `Page history: last touched by ${k.first} ${k.last}${k.out ? ' (no longer here)' : ` · ${DEPTS[k.dept]?.name ?? 'Executive'}`}.` : d.hintName ? `Page history: last touched by ${d.hintName} (account deactivated).` : 'Page history is empty. Somebody in this building must know.' };
    }
    const D = DEPTS[d.says];
    const age = d.age === 0 ? 'today' : d.age < 60 ? `${d.age} days ago` : `${Math.round(d.age / 365)} years ago`;
    const clues = d.flags.map(f => (f === 'old' ? `Last edited ${age}` : f === 'gone' ? 'Author’s account is deactivated' : C.DOC_FLAGS[f]));
    const sees = (this.st.insight && d.age > 400) || top.known;
    return { title, text: cap(fill(C.DOC_BODY[d.body], { t: top.name, d: D.name, s: D.silo, f: floorLabel(D.floor) })), says: d.says, author: d.author + (d.gone ? ' (deactivated)' : ''), age, stale: d.age > 400, gone: d.gone, clues,
      good: d.good >= 0 ? C.DOC_GOOD[d.good] : '', trust: d.fixed ? 1 : T.trustByFlags[Math.min(2, d.flags.length)], truth: sees || top.exposed ? d.state === 'good' : null, flags: d.flags.length };
  }
  learn(n, why) {
    const top = this.s.topics[n.topic];
    n.lead = top.home; n.sure = true; n.read = true; n.seek = 0; top.known = true;
    this.ev('learn', { dept: top.home, why });
  }
  openDoc(task, n) {
    const s = this.s, top = s.topics[n.topic];
    if (!n.read) { n.read = true; this.ev('read', { state: top.doc.state }); if (top.known) { this.learn(n, 'memory'); } }
    const v = this.docView(top);
    const opts = [];
    const others = this.openNeeds().filter(q => q.n !== n && !q.n.read);
    if (n.sure) {
      v.truth = v.missing ? null : top.doc.state === 'good';
      opts.push({ label: `Head to ${DEPTS[n.lead].name}`, hint: `${DEPTS[n.lead].silo} · ${floorLabel(DEPTS[n.lead].floor)}`, fn: () => { this.focus = task.id; this.pursue(this.goal(task)); } });
      if (top.doc.state !== 'good') opts.push({ label: 'Fix this page for the next soul', hint: `${T.fixDocMin} min · +${this.fixValue} Impact`, fn: () => this.doBusy('Writing documentation. Heroic.', T.fixDocMin, () => this.fixDoc(top), 'type') });
    } else if (v.missing) {
      const k = top.doc.hint && this.npc(top.doc.hint);
      if (k) { n.seek = k.id; opts.push({ label: k.out ? `Run after ${k.first}!` : `Go and ask ${k.first}`, hint: k.out ? 'They’re carrying their box out right now' : `${ACTS[k.act]} · ${floorTitle(k.f)}`, fn: () => { this.focus = task.id; this.pursue({ npc: k.id }); } }); }
      else {
        const real = this.npc(top.keeper);
        if (real && !real.out) opts.push({ label: 'Ask Gladys at reception who knows', hint: 'Ground floor', fn: () => { n.noHint = true; this.pursue({ f: LOBBY, x: STATION.reception.x, st: 'reception' }); } });
        opts.push({ label: 'Search the Archive', hint: `${T.archiveMin} min of digging · Ground floor`, fn: () => { this.focus = task.id; this.pursue({ f: LOBBY, x: STATION.archive.x, st: 'archive' }); } });
      }
    } else {
      const D = DEPTS[v.says];
      const follow = { label: `Follow the doc to ${D.name}`, hint: `${D.silo} · ${floorLabel(D.floor)}`, fn: () => { n.lead = v.says; n.sure = v.truth === true; if (n.sure) top.known = true; this.focus = task.id; this.ev('follow'); this.pursue(this.goal(task)); } };
      const doubt = { label: 'Doubt it. Find someone who knows', hint: this.informant(top) ? `${this.informant(top).first} probably knows` : 'Try the Archive', fn: () => { const k = this.informant(top); n.lead = -1; n.doubt = true; if (k) n.seek = k.id; this.focus = task.id; this.pursue(this.goal(task)); } };
      if (v.truth === false) opts.push(doubt); else if (v.truth === true) opts.push(follow); else opts.push(follow, doubt);
      if (v.truth === null) { const mins = this.has('wiki') ? 0 : Math.round(T.crossCheckMin * (this.is('eng') ? 0.5 : 1)); opts.push({ label: 'Cross-check the page history', hint: `${mins ? `${mins} min` : 'Instant'} · reveals the truth`, fn: () => !mins ? (top.exposed = true, this.ev(top.doc.state === 'good' ? 'verified' : 'exposed'), this.openDoc(task, n)) : this.doBusy('Diffing 400 wiki revisions', mins, () => { top.exposed = true; this.ev(top.doc.state === 'good' ? 'verified' : 'exposed'); this.openDoc(task, n); }, 'type') }); }
    }
    for (const q of others.slice(0, 1)) opts.push({ label: `Next page: ${s.topics[q.n.topic].name}`, fn: () => this.openDoc(q.t, q.n) });
    opts.push({ label: 'Close', back: true });
    this.now({ kind: 'wiki', title: 'Mammoth Wiki', sub: task.title, doc: v, known: n.sure ? n.lead : -1, options: opts });
  }
  informant(top) {
    const k = this.npc(top.keeper);
    if (k && !k.out) return k;
    return null;
  }
  useArchive() {
    const lost = this.openNeeds().filter(q => !q.n.sure);
    if (!lost.length) return this.say({ kind: 'talk', title: 'The Archive', body: 'Banker boxes dating back to the fax era. One is labelled “DO NOT”. Just that.', options: [{ label: 'Back away', back: true }] });
    this.say({ kind: 'talk', title: 'The Archive', sub: 'Where knowledge goes when people do', body: 'Somewhere in these boxes is a binder with the answer. It smells of 2011.', options: [
      ...lost.map(q => ({ label: `Dig up ${this.s.topics[q.n.topic].name}`, hint: `${T.archiveMin} min · always works`, fn: () => this.doBusy('Rummaging through binders', T.archiveMin, () => { this.learn(q.n, 'archive'); const d = DEPTS[q.n.lead]; this.note(`Found it in a binder: ${this.s.topics[q.n.topic].name} lives in ${d.name}.`, 'good'); }, 'dig') })),
      { label: 'Leave', back: true },
    ] });
  }

  // ---------- silos ----------
  askNeed(o) { return T.askAffinity + (this.st.ask ?? 0) - (this.s.rank >= 3 ? 10 : 0) - (o && o.dept === this.s.dept ? 50 : 0); }
  hasPass(d) { return d === this.s.dept || (this.s.passes[d] ?? -1) >= this.s.day; }
  useSilo(d) {
    const s = this.s, D = DEPTS[d];
    const wants = this.openNeeds().filter(q => q.n.lead === d);
    const blind = this.openNeeds().filter(q => q.n.lead < 0 && q.n.read && !q.n.tries.includes(d));
    if (!wants.length) {
      return this.say({ kind: 'silo', dept: d, title: D.silo, sub: `${D.name} data. Authorised personnel only.`, body: d === s.dept ? 'Your own team’s silo. You know exactly how the sausage is made.' : this.r.pick(['A padlock, a laminated policy and a faint hum of ownership.', 'Sign: “DATA IS A TEAM SPORT.” Someone has crossed out “TEAM”.', 'The silo is warm to the touch. Nobody will say why.']), options: [
        ...blind.slice(0, 2).map(q => ({ label: `Guess: is ${s.topics[q.n.topic].name} here?`, hint: `${T.wrongSiloMin} min to ask`, fn: () => { q.n.lead = d; q.n.guess = true; this.useSilo(d); } })),
        { label: 'Leave', back: true }] });
    }
    const { t, n } = wants.find(q => q.t === this.focusTask()) ?? wants[0];
    const top = s.topics[n.topic];
    if (top.home !== d) return this.wrongSilo(t, n, d);
    if (!n.sure) { n.sure = true; top.known = true; n.guess = false; this.ev('verified'); }
    if (this.hasPass(d)) return this.takeData(t, n, d === s.dept ? 'own' : 'pass');
    this.siloMenu(t, n, d);
  }
  wrongSilo(t, n, d) {
    const s = this.s, D = DEPTS[d], top = s.topics[n.topic];
    return this.doBusy('Filling in the request form', T.wrongSiloMin, () => {
        n.tries.push(d); n.lead = -1; const guessed = n.guess; n.guess = false;
        if (!guessed) { s.stats.wrong++; top.exposed = true; }
        this.ev('wrong', { dept: d });
        const k = this.informant(top); if (k) n.seek = k.id;
        const o = this.staff(d, 'steward');
        this.say({ kind: 'talk', who: o && this.reachable(o) && o.f === D.floor ? o.id : 0, title: guessed ? 'Not here' : 'The docs were wrong!', tone: 'bad', body: `“${this.r.pick(C.WRONG_SILO)}”\n\n${k ? `“Try ${k.first} ${k.last}. ${DEPTS[k.dept] ? DEPTS[k.dept].name : ''}. They know where everything went.”` : '“Whoever knew that is gone. Check the Archive on the ground floor.”'}`, options: [{ label: k ? `Find ${k.first}` : 'To the Archive', fn: () => { this.focus = t.id; this.pursue(this.goal(t)); } }, { label: 'Sigh deeply', back: true }] });
      }, 'form');
  }
  takeData(t, n, how) {
    const top = this.s.topics[n.topic];
    n.got = true; n.ticket = 0; n.how = how;
    if (how === 'ask' || how === 'favor' || how === 'rank') this.s.passes[top.home] = this.s.day + T.passDays - 1;
    this.ev('data', { dept: top.home, how, name: top.name });
    this.ext?.gotData?.(top.home, how);
  }
  siloOptions(t, n, d, remote) {
    const s = this.s, o = this.staff(d, 'steward'), top = s.topics[n.topic];
    const here = o && this.reachable(o) && (remote || (o.f === s.p.f && Math.abs(o.x - s.p.x) < 320));
    const need = this.askNeed(o);
    const away = !o ? 'The steward role is vacant' : here ? '' : `${o.first}: ${ACTS[o.act] ?? 'away'}`;
    const tick = Math.round(T.ticketMin * (this.is('fin') ? 0.5 : 1) * (this.has('fasttrack') ? 0.33 : 1) * (this.event === 'audit' ? 1.5 : 1));
    const pull = Math.round(T.rankPullVisibility * (this.is('sales') ? 0.5 : 1) * (1 + s.rank * 0.25));
    const safe = this.st.sneak || this.has('shadow');
    const risk = this.sneakRisk(d);
    const opts = [];
    if (o) opts.push({ id: 'ask', label: `Ask ${o.first} nicely`, hint: here ? (o.aff >= need ? `${o.first} likes you enough` : `Needs ${need} rapport · you have ${Math.floor(o.aff)}`) : away, off: !here ? away : '', fn: () => {
      if (o.aff >= need) { this.takeData(t, n, 'ask'); this.speak(o, this.r.pick(C.GRANT)); }
      else { this.ev('denied'); this.speak(o, this.r.pick(C.REFUSE)); this.now({ kind: 'talk', who: o.id, tone: 'bad', title: `${o.first} ${o.last}`, body: `“${this.r.pick(C.REFUSE)}”`, options: [...this.socialOptions(o, () => this.siloMenu(t, n, d, remote)), { label: 'Other options', fn: () => this.siloMenu(t, n, d, remote) }, { label: 'Leave', back: true }] }); }
    } });
    if (o && !here && !remote && this.reachable(o)) opts.push({ label: `Go find ${o.first}`, hint: `${ACTS[o.act]} · ${floorTitle(o.f)}`, fn: () => this.pursue({ npc: o.id }) });
    if (o && here && o.aff < need) {
      const f = o.favor, busy = s.npcs.some(q => q.favor?.taken);
      if (f?.taken) opts.push({ id: 'quid', label: `Finish ${o.first}’s errand first`, hint: cap(f.text), fn: () => { this.focus = 'favor'; this.pursue(this.favorGoal(o)); } });
      else opts.push({ id: 'quid', label: '“What would it take?”', tag: 'Trade', hint: 'Do them a quick turn and the data is yours', off: busy ? 'Finish your other errand first' : '', fn: () => {
        const q = o.favor = f ?? this.makeFavor(o); q.trade = t.id;
        this.now({ kind: 'talk', who: o.id, title: 'Quid pro quo', body: `“Off the record? If you could ${q.text}, that export might just… appear.”`, options: [{ label: 'Deal', hot: true, hint: `${q.kind === 'help' ? `${T.helpMin} min here` : `Run to ${DEPTS[q.dept].name} and back`} · unlocks the data`, fn: () => this.takeFavor(o) }, { label: 'Other options', fn: () => this.siloMenu(t, n, d, remote) }] });
      } });
    }
    if (o) opts.push({ id: 'favor', label: 'Call in a Favor', hint: `1 Favor · you have ${s.favors}`, off: s.favors < 1 ? 'No Favors. Help a colleague to earn one.' : '', fn: () => { this.gain('favors', -1); this.takeData(t, n, 'favor'); } });
    opts.push({ id: 'ticket', label: n.ticket ? 'Ticket pending' : 'Raise an access ticket', hint: n.ticket ? `Clears in ${dur(n.ticket - this.abs)}` : `Free · about ${dur(tick)}${this.has('fasttrack') ? '' : ' · may be rejected'}`, off: n.ticket ? 'Your ticket is in the queue. The queue is also in a queue.' : !o ? 'Nobody is assigned to the queue' : '', fn: () => { n.ticket = this.abs + tick; n.ticketNo = 4000 + this.r.int(100, 999); s.stats.tickets++; this.ev('ticket'); this.note(`Ticket #${n.ticketNo} raised for ${top.name}. Expect it around ${this.when(n.ticket)}.`); } });
    if (s.rank >= 2 || this.is('sales')) opts.push({ id: 'rank', label: this.is('sales') && s.rank < 2 ? 'Expense a steak lunch' : 'Escalate over their head', hint: `Costs ${pull} Visibility`, off: s.vis < pull ? `Needs ${pull} Visibility` : '', fn: () => { this.gain('vis', -pull); if (o) this.befriend(o, -6); this.takeData(t, n, 'rank'); } });
    if (!remote || (s.p.f === DEPTS[d].floor && Math.abs(s.p.x - SPOT.silo) < 330)) {
      const guarded = !safe && o && !o.hidden && o.f === DEPTS[d].floor && Math.abs(o.x - SPOT.steward) < 200;
      opts.push({ id: 'sneak', label: safe ? 'Use your unofficial back door' : 'Export it while nobody’s looking', hint: guarded ? `${o.first} is guarding it. Try during lunch or a meeting.` : `${T.sneakMin} min · ${safe || risk === 0 ? 'no risk' : `${Math.round(risk * 100)}% chance of getting caught`}`, off: guarded ? `${o.first} is guarding the silo. Come back during their lunch or a meeting.` : '', fn: () => this.doBusy('Casually exporting 2 GB', T.sneakMin, () => {
        if (this.r.chance(risk)) { this.gain('standing', -T.sneakPenalty, 'Caught'); if (o) this.befriend(o, -15); this.ev('caught'); this.say({ kind: 'alert', tone: 'bad', title: 'Caught in the act', body: `Security would like a word about “final_FINAL_export.csv”.\n\n−${T.sneakPenalty} job security. No data.`, options: [{ label: 'That was already on my screen' }] }); }
        else { s.stats.snuck++; this.takeData(t, n, 'sneak'); }
      }, 'sneak') });
    }
    if (this.ext?.canAsk?.(d)) opts.push({ id: 'live', label: 'Ping the shared office', tag: 'Backchannel', hint: `A coworker may dig it out for you · ${this.ext.credit} left`, off: this.ext.asking === d ? 'Request already posted' : this.ext.asking >= 0 ? 'You already have a request out' : this.ext.credit < 1 ? 'Out of goodwill. Unblock a coworker to earn more.' : '', fn: () => this.ext.ask(d) });
    return opts;
  }
  sneakRisk(d) {
    if (this.st.sneak || this.has('shadow')) return 0;
    const o = this.staff(d, 'steward');
    const watchers = this.s.npcs.filter(n => !n.out && !n.hidden && n.f === DEPTS[d].floor && n.dept === d && n.act !== 'meet').length;
    return clamp((o ? T.sneakBaseRisk : 0) + watchers * T.sneakRiskPerWatcher + (this.event === 'audit' ? 0.35 : 0), 0, 0.9);
  }
  siloMenu(t, n, d, remote) {
    const D = DEPTS[d], top = this.s.topics[n.topic], o = this.staff(d, 'steward');
    this.now({ kind: 'silo', dept: d, who: remote && o ? o.id : 0, title: D.silo, sub: `Holds ${top.name}`, locked: true, body: o ? `${cap(top.name)} is in there. ${o.first} ${o.last} holds the key${this.reachable(o) ? '' : ` (${(ACTS[o.act] ?? '').toLowerCase()}${this.nextFree(o) > 0 ? `, free in ${dur(this.nextFree(o))}` : ''})`}.` : 'The steward was let go and took the password. The silo hums, unowned.', options: [...this.siloOptions(t, n, d, remote), { label: 'Leave', back: true }] });
  }
  when(abs) { let d = Math.floor(abs / T.dayMin), t = abs - d * T.dayMin; if (t < 1 && d > this.s.day) { d--; t = T.dayMin; } return d === this.s.day ? clock(t) : d >= T.days ? 'after the review' : `${WEEK[d % 5]} ${clock(t)}`; }
  speak(n, text) { this.ev('speak', { id: n.id, text, x: n.x, f: n.f }); }

  // ---------- people ----------
  socialOptions(n, again) {
    const s = this.s, brk = n.act === 'lunch' || n.act === 'coffee';
    const mult = (this.has('lunch') ? 1.5 : 1);
    const chatV = T.chatAff * (n.chats ? T.chatRepeatMult ** n.chats : 1) * (brk ? T.breakChatMult : 1) * mult * (n.act === 'focus' ? 0.4 : 1);
    const show = v => `+${Math.max(1, Math.round(v * (this.is('hr') ? 1.4 : 1) * (n.hired >= 0 && n.hired >= s.day - 1 ? T.newHireMult : 1) * (n.nemesis ? 0.6 : 1)))} rapport`;
    return [
      { id: 'chat', label: n.hired === s.day && !n.chats ? `Welcome ${n.first} aboard` : brk ? 'Chat over the break' : 'Make small talk', hint: `${T.chatMin} min · ${show(chatV)}${n.act === 'focus' ? ' · they’re busy' : ''}`, off: n.chats >= 3 ? 'You’ve run out of weather.' : '', fn: () => { n.hold = 3; this.doBusy(`Chatting with ${n.first}`, T.chatMin, () => { n.chats++; n.hold = 0; this.befriend(n, chatV); this.speak(n, this.r.pick(n.aff >= 50 ? C.CHAT_WARM : n.aff < 15 ? C.CHAT_COLD : C.CHAT)); this.afterChat(n); again?.(); }, 'chat'); } },
      { id: 'gift', label: 'Offer a coffee', hint: `${show(T.coffeeAff * mult * (n.gifts ? 0.4 : 1))} · you carry ${s.p.coffees}`, off: s.p.coffees < 1 ? 'No coffee on you. Machines are by the stairs.' : n.gifts >= 2 ? 'Any more and they’ll ascend.' : '', fn: () => { s.p.coffees--; this.befriend(n, T.coffeeAff * mult * (n.gifts ? 0.4 : 1)); n.gifts++; this.ev('gift', { id: n.id }); this.speak(n, this.r.pick(C.COFFEE_LINES)); again?.(); } },
    ];
  }
  afterChat(n) {
    // friends share things
    if (n.aff < 40 || n.told === this.s.day) return;
    n.told = this.s.day;
    const s = this.s;
    const unknown = this.openNeeds().find(q => !q.n.sure);
    if (unknown && this.r.chance(0.6)) { this.learn(unknown.n, 'gossip'); const top = s.topics[unknown.n.topic]; this.note(`${n.first} mentions that ${top.name} lives in ${DEPTS[top.home].name} now.`, 'good'); return; }
    const fire = s.plan.find(p => p.k === 'fire' && p.id && this.npc(p.id));
    if (fire) { this.note(fill(C.GOSSIP[0], { x: this.npc(fire.id).first }) + ` (${n.first}, quietly)`, 'warn'); return; }
    if (s.plan.some(p => p.k === 'bolt' || p.k === 'vendor') && s.tasks[0]) this.note(fill(C.GOSSIP[1], { x: `“${s.tasks[0].title}”` }) + ` (${n.first})`, 'warn');
  }
  talk(n) {
    const s = this.s;
    if (this.track === n.id) this.track = 0;
    n.face = Math.sign(s.p.x - n.x) || 1; n.hold = 1.5;
    if (n.out) return this.farewell(n);
    if (!this.reachable(n)) return this.ev('refuse', { why: `${n.first} is ${(ACTS[n.act] ?? 'busy').toLowerCase()}.` });
    const opts = [], isBoss = this.boss() === n;
    // business first
    const cut = n.marked === s.day && s.plan.find(p => p.k === 'fire' && p.id === n.id);
    if (cut) {
      const cost = 15 + s.rank * 5, save = how => { s.plan = s.plan.filter(p => p !== cut); n.marked = -1; s.stats.saved = (s.stats.saved ?? 0) + 1; this.befriend(n, 30); this.speak(n, how); this.history(`Saved ${n.first} ${n.last}’s job`); this.note(`${n.first} ${n.last} is off the cut list. They won’t forget it.`, 'good'); this.ev('saved', { id: n.id }); this.addScore(200); };
      opts.push({ id: 'vouch', hot: true, label: `Vouch for ${n.first} to save their job`, hint: s.favors >= 1 ? 'Costs 1 Favor · they become fiercely loyal' : `Costs ${cost} Visibility · they become fiercely loyal`, off: s.favors >= 1 || s.vis >= cost ? '' : `Needs a Favor or ${cost} Visibility`, fn: () => { if (s.favors >= 1) this.gain('favors', -1); else this.gain('vis', -cost); save('You went to bat for me? Drinks are on me. Forever.'); } });
    }
    if (isBoss) {
      for (const t of s.tasks) if (this.stage(t) === 'deliver') opts.push({ id: 'deliver', label: `Deliver “${t.title}”`, hint: `+${this.reward(t)} Impact · face-time Visibility`, fn: () => this.deliver(t, true), hot: true });
      if (this.req()) { const q = this.req(); opts.push({ id: 'promo', label: 'Ask for a promotion', hot: this.canPromote(), hint: this.canPromote() ? `Become ${this.D.titles[s.rank + 1]}` : `Needs ${q.impact} Impact, ${q.vis} Visibility, ${q.backers} backer${q.backers === 1 ? '' : 's'}`, off: this.canPromote() ? '' : this.missingText(), fn: () => this.pitch(n) }); }
    }
    for (const t of s.tasks) if (this.stage(t) === 'sign' && t.sign === n.id) {
      const ok = n.aff >= 30;
      opts.push({ id: 'sign', hot: true, label: `Get sign-off on “${t.title}”`, hint: ok ? 'They’ll sign' : s.favors ? 'Costs 1 Favor (or reach 30 rapport)' : 'Needs 30 rapport or a Favor · or wait 30 min while they read it', fn: () => {
        const done = () => { t.signed = true; this.ev('signed'); this.speak(n, this.r.pick(['Signed. I didn’t read it.', 'Approved, with reservations I’m keeping vague.', 'LGTM.']));
        };
        if (ok) done(); else if (s.favors > 0) { this.gain('favors', -1); done(); } else { n.hold = 4; this.doBusy(`${n.first} reads every page. Aloud.`, 30, done, 'form'); }
      } });
    }
    for (const { t, n: q } of this.openNeeds()) {
      const top = s.topics[q.topic];
      if (!q.sure && (q.read || q.seek === n.id)) {
        const keeper = top.keeper === n.id, insider = n.dept === top.home && n.aff >= 25, friend = n.aff >= T.friendAt;
        if (keeper || q.seek === n.id || ((insider || friend) && q.lead < 0) || (q.lead < 0 && !q.asked?.includes(n.id) && n.dept >= 0 && opts.length < 3 && q.seek === 0)) {
          opts.push({ id: 'intel', hot: keeper, label: `Where is ${top.name}?`, hint: keeper ? 'They know' : insider || friend ? 'Likely knows' : 'Long shot', fn: () => {
            (q.asked ??= []).push(n.id);
            if (keeper && n.aff < 20 && n.nemesis) { if (s.p.coffees > 0) { s.p.coffees--; this.befriend(n, 10); } else return this.now({ kind: 'talk', who: n.id, title: n.first, body: '“I know exactly where that is. I’m choosing to enjoy that.”\n\nBring a coffee.', options: [{ label: 'Of course', back: true }] }); }
            if (keeper || insider || friend) { this.learn(q, 'person'); const D = DEPTS[top.home]; this.speak(n, `${D.name}. Obviously.`); this.now({ kind: 'talk', who: n.id, title: `${n.first} ${n.last}`, tone: 'good', body: `“${cap(top.name)}? ${this.r.pick(['Oh, that moved.', 'Nobody wrote that down?', 'Ha, the wiki.'])} It’s in ${D.name}’s ${D.silo}, ${floorLabel(D.floor)}. ${this.r.pick(['You didn’t hear it from me.', 'Tell them I said hi. Or don’t.', 'I’d update the doc, but who’d read it?'])}”`, options: [{ label: `Head to ${D.name}`, fn: () => { this.focus = t.id; this.pursue(this.goal(t)); } }, { label: 'Thanks', back: true }] }); }
            else { const k = this.informant(top); if (k && n.aff >= 25) { q.seek = k.id; this.now({ kind: 'talk', who: n.id, title: n.first, body: `“No clue, but ${k.first} ${k.last} in ${DEPTS[k.dept].name} would know.”`, options: [{ label: `Find ${k.first}`, fn: () => this.pursue({ npc: k.id }) }, { label: 'Thanks', back: true }] }); } else this.now({ kind: 'talk', who: n.id, title: n.first, body: `“${this.r.pick(C.NO_CLUE)}”`, options: [{ label: 'Helpful.', back: true }] }); }
          } });
        }
      }
      if (n.role === 'steward' && q.lead === n.dept && !this.hasPass(n.dept)) {
        opts.push({ id: 'data', hot: true, label: `Request ${top.name}`, hint: `Access to the ${DEPTS[n.dept].silo}`, fn: () => { if (top.home !== n.dept) return this.wrongSilo(t, q, n.dept); q.sure = true; q.guess = false; top.known = true; this.siloMenu(t, q, n.dept, true); } });
      }
    }
    // favors
    const f = n.favor;
    if (f?.taken && f.ready) opts.push({ id: 'favorDone', hot: true, label: 'Hand over what they needed', hint: `+${T.favorAff} rapport · +1 Favor`, fn: () => this.finishFavor(n) });
    else if (f && !f.taken) {
      const busy = s.npcs.some(o => o.favor?.taken);
      opts.push({ id: 'favor', label: f.kind === 'help' ? `Lend a hand` : 'Offer to help', tag: 'Favor', hint: `${cap(f.text)} · ${f.kind === 'help' ? `${T.helpMin} min` : `there and back`} · +1 Favor`, off: f.kind === 'fetch' && busy ? 'Finish your other errand first' : '', fn: () => this.takeFavor(n) });
    }
    // friendship perks
    if (n.aff >= T.friendAt && !n.covered) {
      const m = s.cal.find(m => m.state === 'due' && m.a > s.t - 5 && m.kind !== 'hall');
      if (m && n.dept >= 0) opts.push({ id: 'cover', label: `Ask ${n.first} to cover a meeting`, hint: `Skips “${m.title}” at ${clock(m.a)} for free`, fn: () => { m.state = 'covered'; n.covered = true; this.ev('covered'); this.speak(n, 'Go. I’ll say you’re “dialling in from the other room”.'); } });
      const w = s.tasks.find(t => this.stage(t) === 'work');
      if (w && n.aff >= T.allyAt && n.dept >= 0) opts.push({ id: 'assist', label: `Ask for help on “${w.title}”`, hint: 'Ally perk · +40% progress', fn: () => { n.covered = true; this.addWork(w, w.need * 0.4); this.speak(n, 'Done. I had a script for that.'); } });
    }
    if (s.vendor && n.aff >= T.friendAt && (n.dept === C.DEPT.fin || n.role === 'vp' || n.role === 'boss')) opts.push({ id: 'block', hot: true, label: `Get ${C.SAAS[s.vendor.saas][0]} blocked`, hint: 'Your friend kills the purchase order', fn: () => { this.speak(n, 'Consider that PO lost in the mail.'); this.stopVendor('blocked'); } });
    if (isBoss && s.tasks.length < this.maxTasks) opts.push({ id: 'more', label: 'Ask for more work', hint: 'Pick from the backlog', fn: () => this.backlog() });
    opts.push(...this.socialOptions(n));
    opts.push({ label: 'See their calendar', fn: () => this.ev('open', { panel: 'people', id: n.id }) });
    opts.push({ label: 'Leave', back: true });
    const b = this.block(n);
    let line = n.nemesis && n.aff < 30 ? '“Oh. It’s you. I still remember the offsite.”' : n.hired === s.day ? '“First day! Is it always like this?”' : n.act === 'focus' ? '“I’m in flow. Or I was.”' : `“${(n.dept >= 0 && (n.id + s.day + n.chats) % 2) ? DEPTS[n.dept].chatter[(n.id + s.day) % 5] : (n.aff >= 50 ? C.CHAT_WARM : n.aff < 15 ? C.CHAT_COLD : C.CHAT)[(n.id * 7 + s.day + Math.floor(s.t / 60)) % (n.aff >= 50 || n.aff < 15 ? 4 : 8)]}”`;
    if (n.role === 'ceo') line = this.st.exec ? '“There’s my favourite tax deduction! How’s the little job going?”' : '“Marvellous. And you are…? No, don’t tell me. I love a mystery.”';
    this.say({ kind: 'talk', who: n.id, title: `${n.first} ${n.last}`, sub: `${this.roleName(n)} · ${ACTS[n.act]}${b && n.act !== 'desk' ? ` until ${clock(b.b)}` : ''}`, body: line, options: opts });
  }
  missingText() {
    const q = this.req(), s = this.s, m = [];
    if (s.impact < q.impact) m.push(`${Math.ceil(q.impact - s.impact)} Impact`);
    if (s.vis < q.vis) m.push(`${Math.ceil(q.vis - s.vis)} Visibility`);
    const b = q.backers - this.backers().length; if (b > 0) m.push(`${b} more friend${b > 1 ? 's' : ''}`);
    return `Still need ${m.join(', ')}`;
  }
  makeFavor(n) {
    if (this.r.chance(0.5)) return { kind: 'help', text: this.r.pick(C.FAVORS_HELP) };
    const d = this.otherDept([n.dept, this.s.dept].filter(x => x >= 0));
    return { kind: 'fetch', dept: d, text: fill(this.r.pick(C.FAVORS_FETCH), { d: DEPTS[d].name }), x: SPOT.desks[this.r.int(1, 3)] };
  }
  favorGoal(n) {
    const f = n.favor;
    if (!f.ready) return { f: DEPTS[f.dept].floor, x: f.x, kind: 'fetch', text: `For ${n.first}: ${f.text}`, wait: false, fetch: true };
    return { f: n.f, x: n.x, npc: n.id, kind: 'npc', text: `Return to ${n.first}` };
  }
  takeFavor(n) {
    const f = n.favor;
    if (f.kind === 'help') { n.hold = 4; this.doBusy(`Helping ${n.first}`, T.helpMin, () => { n.hold = 0; this.finishFavor(n); }, 'type'); }
    else { f.taken = true; this.focus = 'favor'; this.ev('favorStart'); this.speak(n, 'You’re a star. A moderately paid star.'); }
  }
  finishFavor(n) {
    const trade = n.favor?.trade;
    n.favor = null; n.helped++; this.s.stats.favors++;
    if (this.focus === 'favor') this.focus = trade ?? 0;
    if (trade) {
      this.befriend(n, T.favorAff * 0.6);
      const q = this.openNeeds().find(q => this.s.topics[q.n.topic].home === n.dept && (q.t.id === trade || q.n.sure));
      if (q) this.takeData(q.t, q.n, 'favor'); else this.gain('favors', 1, 'Favor earned');
      this.ev('favorDone', { id: n.id }); return;
    }
    this.befriend(n, T.favorAff); this.gain('favors', 1, 'Favor earned'); this.gain('impact', 5, null); this.ev('favorDone', { id: n.id });
  }
  farewell(n) {
    const s = this.s;
    const secrets = this.openNeeds().filter(q => !q.n.sure && (s.topics[q.n.topic].keeper === n.id || s.topics[q.n.topic].home === n.dept));
    const warm = n.aff >= 25;
    n.hold = 5;
    this.say({ kind: 'talk', who: n.id, title: `${n.first} ${n.last}`, sub: n.why, body: warm ? '“Well. They finally did it. Hold my plant while I find my dignity.”' : '“Don’t mind me. Just being escorted out by a man named Keith.”', options: [
      { label: warm ? 'Ask for their notes' : 'Wish them well', hot: true, hint: warm ? `Knowledge transfer${secrets.length ? ` · reveals ${secrets.length} dataset${secrets.length > 1 ? 's' : ''}` : ''} · +1 Favor` : secrets.length ? 'They might share where the data lives' : 'It’s the decent thing to do', fn: () => {
        for (const q of secrets) this.learn(q.n, 'handover');
        if (warm) { this.gain('favors', 1, 'Parting gift'); this.speak(n, 'Take my notebook. Page 9 is just drawings of the CEO as a ham.'); if (n.aff >= T.friendAt) { this.gain('vis', 10, 'Glowing referral'); } }
        else { this.speak(n, secrets.length ? `Fine. It’s in ${DEPTS[s.topics[secrets[0].n.topic].home].name}. Burn it all down.` : 'Thanks. Delete my browser history.'); this.addScore(50); }
        n.hold = 0; n.said = true; this.ev('handover');
      } },
      { label: 'Avoid eye contact', back: true, fn: () => { n.hold = 0; } },
    ] });
  }

  // ---------- desk work ----------
  startWork(t) {
    this.mode = 'work'; this.auto = null; this.vx = 0; this.focus = t.id;
    this.s.p.x = this.desk.x; this.s.p.face = 1;
    this.work = { id: t.id, ph: 0, cur: 0, zone: this.r.range(0.3, 0.75), combo: 0, lock: 0, flow: 0, autoT: 0 };
    this.ev('sit');
  }
  get zoneW() { return T.zoneWidth * (this.has('focus') ? 1.4 : 1) * (this.opts.relaxed ? 1.25 : 1); }
  workMult() { return (this.st.work ?? 1) * (this.is('eng') ? 1.25 : 1) * (this.s.p.energy < 12 ? 0.5 : 1) * (this.buff > 0 ? 1.5 : 1) * (this.work?.flow > 0 ? T.flowMult : 1); }
  addWork(t, v) {
    if (!t || t.work >= t.need) return;
    t.work = Math.min(t.need, t.work + v);
    if (t.work >= t.need) { this.ev('built', { id: t.id, title: t.title }); if (this.work?.id === t.id) { this.work = null; this.mode = 'walk'; this.cool = T.settleSec; } }
  }
  stepWork(dt, dm) {
    const w = this.work, t = this.task(w.id);
    if (!t) return this.stopMode();
    w.ph += dt / T.sweepSec; const u = w.ph % 2; w.cur = u < 1 ? u : 2 - u;
    w.lock -= dt; if (w.flow > 0) { w.flow -= dt; if (w.flow <= 0) { w.combo = 0; this.ev('flowEnd'); } }
    this.gain('energy', -T.workEnergyPerMin * dm, null);
    if (this.opts.autoHit || this.pilot) { w.autoT += dt; if (w.autoT > (this.pilot ? 0.7 : T.autoHitEverySec) && Math.abs(w.cur - w.zone) < this.zoneW / 2) { w.autoT = 0; this.hit(); } }
    if (this.work) this.addWork(t, dm * this.workMult());
  }
  hit() {
    const w = this.work; if (!w) return;
    const t = this.task(w.id);
    if (w.lock > 0) return;
    const d = Math.abs(w.cur - w.zone);
    if (d <= this.zoneW / 2 || w.flow > 0) {
      const perfect = d <= T.perfectWidth / 2;
      w.combo++;
      const v = (perfect ? T.perfectWorkMin : T.hitWorkMin) * (1 + T.comboStep * Math.min(w.combo, T.comboMax)) * (this.st.work ?? 1) * (this.is('eng') ? 1.25 : 1) * (w.flow > 0 ? 0.5 : 1);
      if (w.flow > 0) w.lock = 0.25;
      this.ev('hit', { perfect, combo: w.combo, v });
      let z = this.r.range(0.15, 0.85); if (Math.abs(z - w.zone) < 0.25) z = w.zone > 0.5 ? w.zone - 0.35 : w.zone + 0.35; w.zone = z;
      if (w.combo >= T.flowCombo && w.flow <= 0) { w.flow = T.flowSec; this.ev('flow'); }
      this.addWork(t, v);
    } else { w.combo = 0; w.lock = T.missLockSec; this.ev('miss'); }
  }

  // ---------- delivery & promotion ----------
  isEarly(t) { return t.kind === 'proj' && this.abs < t.start + (t.due - t.start) * 0.5; }
  reward(t) { const late = this.abs > t.due, early = this.isEarly(t); return Math.round(t.impact * (late ? T.lateMult : early ? 1 + T.earlyBonus : 1)); }
  deliver(t, inPerson) {
    const s = this.s; if (!this.task(t.id)) return;
    const late = this.abs > t.due, early = this.isEarly(t);
    const v = this.reward(t);
    s.tasks = s.tasks.filter(q => q !== t);
    s.stats.shipped++; s.today.shipped++;
    const got = this.gain('impact', v, late ? 'Shipped late' : early ? 'Shipped early!' : 'Shipped');
    this.gain('standing', late ? 1 : T.deliverStanding, null);
    if (inPerson) { this.gain('vis', 6 + t.size * 5, 'Face time'); this.befriend(this.boss(), 6); }
    if (s.vendor?.task === t.id) { s.vendor = null; this.note('Shipped before procurement could pounce. The vendor weeps softly into a vest.', 'good'); s.stats.blocked++; }
    this.ev('shipped', { title: t.title, v: got, late, early, size: t.size });
    this.ext?.shipped?.(t.size + 1);
    if (this.canPromote()) this.ev('ready');
  }
  useDrop() {
    const s = this.s, b = this.boss();
    const ready = s.tasks.filter(t => this.stage(t) === 'deliver');
    for (const t of ready) this.deliver(t, false);
    if (this.canPromote()) return this.pitch(b, true);
    if (!ready.length) { if (s.tasks.length < this.maxTasks) this.backlog(); else this.ev('refuse', { why: `${b.first} isn’t here.` }); }
  }
  pitch(n, remote) {
    const s = this.s, P = this.r.pick(C.PITCH), next = this.D.titles[s.rank + 1];
    const spin = [['Point at the numbers', 'impact', '+100 score'], ['Thank your many supporters', 'people', '+rapport with your backers'], ['Say “synergy” with conviction', 'vis', '+10 Visibility head start']];
    this.now({ kind: 'pitch', who: remote ? 0 : n.id, title: 'The Promotion Case', sub: `${this.title()} → ${next}`, locked: false,
      body: `${remote ? `You book the only free slot in ${n.first}’s calendar and present to a webcam.` : `You: “${P[0]}”\n${n.first}: “${P[1]}”`}\n\n${this.backers().length ? `Backing you: ${this.backers().slice(0, 4).map(b => b.first).join(', ')}.` : 'Backing you: raw nerve.'} How do you close?`,
      options: [...spin.map(([label, k, hint], i) => ({ label: i === 0 ? `“${P[2]}”` : label, hint, fn: () => this.promote(k) })), { label: 'Lose my nerve', back: true }] });
  }
  promote(k) {
    const s = this.s, q = this.req(); if (!q || !this.canPromote()) return;
    const oldDesk = this.desk;
    s.impact = Math.round((s.impact - q.impact) * T.carryOver); s.vis = Math.round((s.vis - q.vis) * T.carryOver);
    s.rank++; s.promos++;
    this.addScore(T.promoScore);
    if (k === 'impact') this.addScore(100); else if (k === 'people') for (const b of this.backers()) this.befriend(b, 6, true); else s.vis += 10;
    this.gain('standing', 20, null); s.pip = 0;
    for (const t of s.tasks) t.giver = this.boss().id;
    this.history(`Promoted to ${this.title()}`);
    this.note(`Promoted to ${this.title()}!`, 'good', true);
    this.ev('promoted', { rank: s.rank, title: this.title() });
    this.ext?.promoted?.(s.rank);
    if (s.rank >= RANKS.length - 1) return this.finish('won');
    const moved = this.desk.f !== oldDesk.f || this.desk.x !== oldDesk.x;
    const pool = this.r.shuffle(PERKS.filter(p => !this.has(p.id) && !(p.id === 'shadow' && this.st.sneak))).slice(0, 3);
    this.queue = [];
    this.now({ kind: 'promoted', locked: true, title: this.title(), sub: `Promotion! $${C.SALARY[s.rank]}k`, body: `${this.r.pick(C.PROMO_QUIPS)}${s.rank === 3 ? ' You now report to a VP, and your badge opens the executive floor.' : ''}${moved && s.rank === 4 ? ' Your desk has moved upstairs.' : ''} Choose a perk.`,
      options: pool.map(p => ({ label: p.name, hint: p.desc, icon: p.icon, perk: p.id, fn: () => { s.perks.push(p.id); if (p.id === 'golden') this.gain('standing', 30); this.ev('perk', { id: p.id }); } })) });
  }

  // ---------- meetings ----------
  meetingHere() { const s = this.s; return s.cal.find(m => m.f === s.p.f && (m.state === 'due' || m.state === 'left') && s.t >= m.a - 10 && s.t < m.b - 3); }
  join(m) {
    const s = this.s;
    this.mode = 'meet'; this.auto = null; this.vx = 0; m.state = 'in';
    const lateBy = s.t - m.a;
    if (lateBy > T.meetGraceMin && !m.att) { this.gain('standing', -2, 'Late'); }
    s.p.x = m.f === LOBBY ? 1545 : SPOT.roomR - 45; s.p.face = m.f === LOBBY ? 1 : -1;
    const stance = this.stance === 'multi' && !s.tasks.some(t => this.stage(t) === 'work') ? 'speak' : this.stance ?? 'speak';
    this.meet = { id: m.id, stance, promptT: 0.7, prompt: null, glare: null, glareT: this.r.range(2, 3.5), line: this.r.pick(C.AGENDA), lineT: 0, earned: 0 };
    this.ev('join', { title: m.title, late: lateBy > T.meetGraceMin });
  }
  get curMeeting() { return this.meet && this.s.cal.find(m => m.id === this.meet.id); }
  setStance(k) {
    if (!this.meet) return;
    if (k === 'multi' && !this.s.tasks.some(t => this.stage(t) === 'work')) { this.ev('refuse', { why: 'No desk work ready. Gather your data first.' }); return; }
    this.meet.stance = this.stance = k; this.meet.glare = null; this.ev('stance', { k });
  }
  stepMeet(dt, dm) {
    const M = this.meet, m = this.curMeeting, s = this.s;
    if (!m) { this.meet = null; this.mode = 'walk'; return; }
    if (s.t >= m.a) {
      m.att += dm; s.stats.meetMin += dm;
      const hallK = m.kind === 'hall' ? 1.5 : 1;
      let vis = T.attendVisPerMin * dm * hallK;
      this.gain('energy', -T.meetEnergyPerMin * dm, null);
      if (M.stance === 'speak') { if (s.p.energy > 1) { vis += T.speakVisPerMin * dm * hallK * (this.has('jargon') ? 1.6 : 1); this.gain('energy', -T.speakEnergyPerMin * dm, null); } }
      else if (M.stance === 'multi') { const t = s.tasks.find(t => this.stage(t) === 'work'); if (t) this.addWork(t, dm * (this.has('skip') ? 1 : T.multiWorkMult)); else M.stance = 'nod'; }
      else if (M.stance === 'network') { const who = m.who.map(id => this.npc(id)).filter(n => n && !n.out); const tgt = who.slice(0, 4); for (const n of tgt) this.befriend(n, (T.networkAffPerMin * dm * (n.id === m.org ? 1.3 : 0.8)) / Math.max(1, tgt.length / 2), true); }
      else this.gain('energy', T.nodEnergyPerMin * dm, null);
      M.earned += this.gain('vis', vis, null);
      // interjection prompts and glares
      M.lineT += dt; if (M.lineT > 2.4) { M.lineT = 0; M.line = this.r.pick(C.AGENDA); }
      if (M.prompt) { M.prompt.t -= dt; if (M.prompt.t <= 0) { M.prompt = null; M.promptT = T.promptEverySec * 0.6; } }
      else if (!M.glare && (M.promptT -= dt) <= 0) { M.prompt = { t: T.promptWindowSec, text: this.r.pick(C.BUZZ) }; this.ev('prompt'); }
      if (M.stance === 'multi' && !this.has('skip')) {
        if (M.glare) { M.glare.t -= dt; if (M.glare.t <= 0) { M.glare = null; M.glareT = 3; this.gain('standing', -T.glarePenalty, 'Caught multitasking'); const o = this.npc(m.org); if (o) this.befriend(o, -5); M.stance = 'nod'; this.ev('caughtTyping', { text: this.r.pick(C.CALLED) }); } }
        else if ((M.glareT -= dt) <= 0) { M.glare = { t: T.glareWarnSec + 0.4 }; M.prompt = null; this.ev('glare'); }
      }
      if (this.pilot && M.prompt && M.prompt.t < 1) this.interject();
    }
    if (s.t >= m.b) this.endMeeting(m);
  }
  interject() {
    const M = this.meet; if (!M) return;
    if (M.glare) { M.glare = null; M.glareT = this.r.range(2.5, 4); this.ev('dodgedGlare'); this.speakSelf('Great point. So true.'); return; }
    if (!M.prompt) { this.ev('whiff'); return; }
    const text = M.prompt.text; M.prompt = null; M.promptT = T.promptEverySec * this.r.range(0.7, 1.2);
    M.earned += this.gain('vis', T.promptVis * (this.has('jargon') ? 1.6 : 1), 'Nailed it');
    const o = this.npc(this.curMeeting.org); if (o) this.befriend(o, 2, true);
    this.speakSelf(text); this.ev('buzz', { text });
  }
  speakSelf(text) { this.ev('speak', { id: 0, text, x: this.s.p.x, f: this.s.p.f }); }
  leaveMeeting() {
    const m = this.curMeeting; this.meet = null; this.mode = 'walk';
    if (m) { m.state = m.att >= (m.b - m.a) * T.meetAttendShare ? 'done' : 'left'; if (m.state === 'done') this.credit(m); this.ev('leftMeeting'); }
  }
  credit(m) { if (m.credited) return; m.credited = true; this.s.stats.attended++; this.s.today.attended++; this.gain('standing', 2, null); const o = this.npc(m.org); if (o) this.befriend(o, 3, true); }
  endMeeting(m) {
    const M = this.meet; this.meet = null; this.mode = 'walk'; this.cool = T.settleSec;
    if (m.att >= (m.b - m.a) * T.meetAttendShare || m.att >= 20) { m.state = 'done'; this.credit(m); }
    else { m.state = 'done'; }
    this.ev('meetEnd', { title: m.title, v: Math.round(M?.earned ?? 0) });
    if (this.canPromote()) this.ev('ready');
  }
  decline(id) {
    const m = this.s.cal.find(q => q.id === id); if (!m || m.state !== 'due') return false;
    if (m.must && !this.has('decline')) { this.ev('refuse', { why: 'That one is mandatory. Mandatory-mandatory.' }); return false; }
    if (m.kind === 'hall') { this.ev('refuse', { why: 'Nobody declines the Town Hall.' }); return false; }
    m.state = 'declined';
    if (!this.has('decline')) { this.gain('standing', -T.declineStanding, 'Declined'); const o = this.npc(m.org); if (o) this.befriend(o, -3); }
    this.ev('declined'); return true;
  }

  // ---------- SaaS ----------
  vendorTarget() { return this.s.tasks.filter(t => t.kind === 'proj').sort((a, b) => this.progress(b) - this.progress(a))[0]; }
  spawnVendor() {
    const s = this.s, t = this.vendorTarget();
    if (s.vendor || !t) return false;
    const fuse = Math.round(T.vendorFuseMin * (this.is('fin') ? 1.6 : 1) * (this.has('champion') ? 2 : 1) * (s.day === 0 ? 1.3 : 1));
    s.vendor = { name: this.r.pick(C.VENDORS), saas: this.r.int(0, C.SAAS.length - 1), task: t.id, t0: s.t, fuse, look: this.r.int(0, 9999), tried: false };
    const [nm, tag] = C.SAAS[s.vendor.saas];
    this.note(`${s.vendor.name} from ${nm} (“${tag}”) is in the building, pitching a replacement for “${t.title}”.`, 'bad', true);
    this.ev('vendor', { name: s.vendor.name, saas: nm, title: t.title });
    return true;
  }
  vendorLeft() { const v = this.s.vendor; return v ? Math.max(0, v.t0 + v.fuse - this.s.t) : 0; }
  // The rep glad-hands their way up the tower, one floor at a time, ending below the exec suite.
  vendorPos() {
    const v = this.s.vendor; if (!v) return null;
    const u = clamp((this.s.t - v.t0) / v.fuse, 0, 0.999), legs = 5, leg = Math.floor(u * legs), k = u * legs - leg;
    const f = LOBBY + leg; // 1..5
    const a = leg === 0 ? 260 : LIFT_X + 60, b = leg % 2 ? 1500 : 1560;
    // walk out from the lift, loiter near the manager, walk back
    let x, face = 1;
    if (leg === 4 && k > 0.5) { x = b + (LIFT_X + 40 - b) * ((k - 0.5) * 2); face = -1; }
    else if (k < 0.4) x = a + (b - a) * (k / 0.4);
    else if (k < 0.7) { x = b + Math.sin(k * 40) * 10; }
    else { x = b + (LIFT_X + 60 - b) * ((k - 0.7) / 0.3); face = -1; }
    return { f, x, face, moving: k < 0.4 || k > 0.7 || (leg === 4 && k > 0.5) };
  }
  confront() {
    const s = this.s, v = s.vendor; if (!v) return;
    const t = this.task(v.task), [nm, tag] = C.SAAS[v.saas];
    const champ = this.has('champion');
    const odds = champ ? 1 : clamp(0.35 + s.rank * 0.06 + (t ? this.progress(t) * 0.35 : 0), 0, 0.9);
    const friend = s.npcs.find(n => !n.out && n.aff >= T.friendAt && (n.dept === C.DEPT.fin || n.role === 'vp'));
    this.say({ kind: 'vendor', title: `${v.name} from ${nm}`, sub: tag, body: `“Love what you’ve built. Love it. Anyway, ${nm} does all of that with AI. We’re signing in ${dur(this.vendorLeft())}.”`, options: [
      { id: 'bake', hot: true, label: 'Challenge them to a live bake-off', hint: `${T.bakeoffMin} min · 15 energy · ${Math.round(odds * 100)}% chance to win`, off: v.tried ? 'They won’t take a rematch' : s.p.energy < 15 ? 'Too tired' : '', fn: () => { v.tried = true; v.hold = true; this.gain('energy', -15, null); this.doBusy('Live bake-off!', T.bakeoffMin, () => { if (!s.vendor) return; v.hold = false; if (this.r.chance(odds)) { this.gain('vis', 10, 'Won the bake-off'); this.stopVendor('beaten'); } else { this.ev('lostBake'); this.say({ kind: 'vendor', tone: 'bad', title: 'The demo gods are cruel', body: `Your build crashed. ${v.name}’s was a video. Leadership preferred the video.`, options: [{ label: 'It works on my machine' }] }); } }, 'type'); } },
      { id: 'misdirect', label: 'Send them to the wrong floor', hint: `1 Favor · you have ${s.favors}`, off: s.favors < 1 ? 'Needs a Favor' : '', fn: () => { this.gain('favors', -1); this.stopVendor('misdirected'); } },
      friend && { id: 'po', label: `Text ${friend.first} to block the PO`, hint: 'Friends in the right places · once a day', off: friend.covered ? `${friend.first} already helped today` : '', fn: () => { friend.covered = true; this.stopVendor('blocked'); } },
      { label: 'Spill coffee on their vest', hint: 'Buys 25 minutes', off: s.p.coffees < 1 ? 'No coffee' : v.spilled ? 'They’re wise to you' : '', fn: () => { s.p.coffees--; v.spilled = true; v.fuse += 25; this.ev('spill'); } },
      { label: 'Let it happen', fn: () => { v.ignored = true; } },
      { label: 'Back away', back: true },
    ] });
  }
  stopVendor(how) {
    const s = this.s, v = s.vendor; if (!v) return;
    const pos = this.vendorPos(); s.vendor = null; s.stats.blocked++; this.addScore(250);
    const nm = C.SAAS[v.saas][0];
    this.note({ beaten: `You beat ${nm} in a live bake-off. ${v.name} mutters about “coexistence”.`, misdirected: `${v.name} spends the afternoon pitching ${nm} to a very patient ficus.`, blocked: `The ${nm} purchase order vanishes into a cost centre that doesn’t exist.` }[how], 'good');
    this.ev('vendorOut', { how, ...pos });
  }
  cancel(t, saasIdx, bolt) {
    const s = this.s; if (!t) return;
    const [nm, tag] = C.SAAS[saasIdx];
    const lost = this.progress(t);
    s.tasks = s.tasks.filter(q => q !== t); s.stats.cancelled++; s.today.cancelled++;
    if (this.work?.id === t.id) { this.work = null; this.mode = 'walk'; }
    if (s.vendor?.task === t.id) s.vendor = null;
    const worth = t.impact * Math.max(0.3, lost) * T.salvageShare * (this.has('hedge') ? 2 : 1);
    // pages scatter over this floor and a neighbour
    const f0 = this.travel ? Math.round(this.pf) : s.p.f;
    for (let i = 0; i < T.salvagePages; i++) {
      let f = i < 4 ? f0 : clamp(f0 + (i % 2 ? 1 : -1), 0, 5); if (!this.canEnter(f)) f = f0;
      s.pages.push({ id: s.nid++, f, x: clamp(i < 4 ? s.p.x + (i - 1.5) * 190 + this.r.range(-40, 40) : this.r.range(300, 1700), 200, 1850), v: worth / T.salvagePages, until: s.t + T.salvageLifeMin, born: this.time });
    }
    const why = this.r.pick(C.SAAS_WHY);
    this.note(`“${t.title}” was cancelled. Mammoth bought ${nm} instead.`, 'bad', true);
    this.history(`“${t.title}” replaced by ${nm}`);
    this.ev('cancelled', { title: t.title, saas: nm, x: s.p.x, f: s.p.f });
    const mig = { id: s.nid++, title: `Migrate everything to ${nm}`, size: 0, needs: [], work: 0, need: 50, impact: Math.round(T.taskSizes[0].impact * (1 + s.rank * 0.12) * 0.6), due: this.abs + 400, start: this.abs, sign: 0, signed: false, giver: this.boss().id, kind: 'mig' };
    const notice = { kind: 'saas', tone: 'bad', title: 'Your project is cancelled', sub: t.title, saas: nm, tag, body: `${bolt ? 'Out of nowhere, an' : 'An'} all-staff email announces that Mammoth Global is “thrilled to partner with ${nm}”. ${why}\n\n${Math.round(lost * 100)}% of your work is gone. Pages of it are blowing around the office. Grab them to salvage “learnings”.`, options: [
      { label: `Lead the ${nm} migration`, hint: `Salvage your pride · +${mig.impact} Impact, no data needed`, hot: true, fn: () => { this.assign(mig); this.focus = mig.id; } },
      { label: 'Take something else from the backlog', fn: () => this.backlog() },
      { label: 'Stare into the middle distance', back: true },
    ] };
    if (this.holdNotices) { this.pending = { t: T.noticeDelaySec, d: notice }; this.auto = null; this.mode = 'walk'; this.busy = this.work = null; }
    else this.say(notice);
  }

  // ---------- hiring & firing ----------
  fire(n, quit) {
    const s = this.s; if (!n || n.out) return;
    n.out = true; n.leaving = true; n.why = this.r.pick(quit ? C.QUIT_WHY : C.FIRED_WHY); n.quit = !!quit; n.favor = null; n.path = null; n.linger = 6; n.lift = 0;
    if (n.hidden) { const [f, x] = this.post(n); n.f = f; n.x = x; n.hidden = false; }
    n.act = 'leaving';
    s.stats.fired++;
    (s.vacancies ??= []).push({ dept: n.dept, role: n.role, slot: n.slot, day: s.day + (n.role === 'peer' ? this.r.int(1, 2) : 1) });
    for (const t of s.topics) {
      if (t.doc.author === `${n.first} ${n.last}` && t.doc.state !== 'missing') { t.doc.gone = true; if (t.doc.flags.length < 2) t.doc.flags.push('gone'); }
      if (t.keeper === n.id && t.doc.state === 'missing') { t.doc.hintName = `${n.first} ${n.last}`; }
    }
    for (const t of s.tasks) {
      if (t.sign === n.id && !t.signed) { t.sign = 0; this.note(`Your approver for “${t.title}” is gone. Deemed approved!`, 'good'); }
      for (const q of t.needs) if (q.ticket && !q.got && n.role === 'steward' && s.topics[q.topic].home === n.dept) { q.ticket = 0; this.note(`Ticket #${q.ticketNo} died with ${n.first}’s account. The silo is unguarded now.`, 'warn'); }
    }
    for (const m of s.cal) { m.who = m.who.filter(id => id !== n.id); if (m.org === n.id && m.state === 'due') { m.state = 'declined'; m.cancelled = true; } }
    this.note(`${n.first} ${n.last} (${DEPTS[n.dept].name}) ${quit ? 'quit' : 'was let go'}. ${n.why}`, 'fire');
    if (n.aff >= T.friendAt) this.history(`Lost ${n.aff >= T.allyAt ? 'an ally' : 'a friend'}: ${n.first} ${n.last}`);
    this.ev('fired', { id: n.id, name: n.first, friend: n.aff >= T.friendAt, quit: !!quit });
  }
  removeNpc(n) {
    const s = this.s; s.npcs = s.npcs.filter(q => q !== n);
    for (const t of s.topics) if (t.keeper === n.id) { t.keeper = 0; if (t.doc.hint === n.id) t.doc.hint = 0; }
    for (const t of s.tasks) for (const q of t.needs) if (q.seek === n.id) q.seek = 0;
    if (this.track === n.id) this.track = 0;
  }

  // ---------- per-step world ----------
  stepNpcs(dt) {
    const s = this.s, fast = this.mode === 'walk' ? 1 : 2.2;
    for (const n of [...s.npcs]) {
      if (n.hold > 0) { n.hold -= dt; n.moving = false; if (this.busy && n.f === s.p.f && Math.abs(n.x - s.p.x) < 150) n.hold = Math.max(n.hold, 0.2); continue; }
      if (n.lift > 0) { n.lift -= dt * fast; if (n.lift <= 0) { n.lift = 0; n.f = n.liftTo; n.x = LIFT_X + 20; } continue; }
      let tf, tx;
      if (n.out) {
        if (n.linger > 0) { n.linger -= dt; continue; }
        tf = LOBBY; tx = 250;
        if (n.f === LOBBY && Math.abs(n.x - tx) < 8) { this.removeNpc(n); continue; }
      } else {
        // leave a little early for the next block, like real people with long corridors
        const b = this.block(n, Math.min(T.dayMin - 1, s.t + 6));
        const cur = this.block(n);
        const tgt = b !== cur && (b.f !== cur.f || Math.abs(b.x - cur.x) > 300) ? b : cur;
        if (n.amb) { tf = n.f; tx = n.x; }
        else { tf = tgt.f; tx = tgt.x; }
        const hiddenK = ['away', 'gone', 'off'].includes(tgt.k);
        if (n.hidden) { if (hiddenK) { n.act = tgt.k; continue; } n.hidden = false; n.f = LOBBY; n.x = 250; }
        if (!n.amb) n.act = (n.f === tf && Math.abs(n.x - tx) < 8) || !['meet', 'hall', 'lunch', 'coffee'].includes(tgt.k) ? tgt.k : (n.act === 'meet' || n.act === 'hall' ? 'desk' : n.act);
        if (['away', 'gone'].includes(n.act) && !n.hidden) n.act = 'desk';
        if (hiddenK && n.f === tf && Math.abs(n.x - tx) < 8) { n.hidden = true; n.act = tgt.k; n.path = null; continue; }
        if (['meet', 'hall'].includes(tgt.k) && tgt === cur) n.act = tgt.k;
      }
      let gx = tx;
      if (tf !== n.f) { gx = LIFT_X; if (Math.abs(n.x - gx) < 8) { n.lift = T.npcLiftSec; n.liftTo = tf; continue; } }
      const d = gx - n.x;
      if (Math.abs(d) < 4) { n.path = null; n.moving = false; continue; }
      const sp = (n.out ? 120 : T.npcSpeed) * fast * (this.quick ? 2 : 1) * dt;
      n.x += clamp(d, -sp, sp); n.face = Math.sign(d); n.moving = true; n.path = 1;
    }
  }
  stepClock(dt, dm) {
    const s = this.s;
    // scheduled surprises
    while (s.plan.length && s.plan[0].at <= s.t) {
      const e = s.plan.shift();
      if (e.k === 'vendor') { if (!this.spawnVendor() && s.t < 360 && !s.vendor) { s.plan.push({ at: s.t + 40, k: 'vendor' }); s.plan.sort((a, b) => a.at - b.at); } }
      else if (e.k === 'bolt') { const t = this.vendorTarget(); if (t && this.progress(t) > 0.3 && !s.vendor) this.cancel(t, this.r.int(0, C.SAAS.length - 1), true); }
      else if (e.k === 'surprise') this.surprise();
      else if (e.k === 'warnCut') { const n = this.npc(e.id), cut = s.plan.find(p => p.k === 'fire' && p.id === e.id); if (n && !n.out && cut) { n.marked = s.day; const [hf, hx] = this.post(n); n.sched = n.sched.map(b => (!b.m && b.b > s.t && b.a < cut.at && ['meet', 'away', 'focus'].includes(b.k) ? { a: b.a, b: b.b, k: 'desk', f: hf, x: hx } : b)); this.note(`Psst. ${n.first} ${n.last} is on today’s cut list. Reach them before ${clock(cut.at)} to intervene.`, 'warn', true); this.ev('cutWarn', { id: n.id }); } }
      else if (e.k === 'fire' || e.k === 'quit') {
        const n = e.id && this.npc(e.id);
        // never hollow out a whole floor
        if (n && s.npcs.filter(q => q.dept === n.dept && !q.out).length > 2) this.fire(n, e.k === 'quit');
      } else if (e.k === 'loop') { if (s.loop) this.hiringLoop(); }
      else if (e.k === 'hireExtra') {
        const v = s.vacancies?.shift();
        if (v) { const n = this.onboard(v); this.makeSchedule(n); n.hidden = false; n.f = LOBBY; n.x = 260; n.act = 'desk'; }
      }
      if (this.dialog) return;
    }
    // vendor
    if (s.vendor) {
      if (s.vendor.hold) { if (this.mode === 'busy') s.vendor.t0 += dm; else s.vendor.hold = false; }
      if (!this.task(s.vendor.task)) s.vendor = null;
      else if (this.vendorLeft() <= 0) { const v = s.vendor; s.vendor = null; if (this.meet) this.leaveMeeting(); this.mode = 'walk'; this.busy = null; this.cancel(this.task(v.task), v.saas, false); return; }
    }
    // salvage + fetch pickups
    if (s.pages.length) {
      s.pages = s.pages.filter(pg => {
        if (s.t > pg.until) return false;
        if (!this.travel && pg.f === s.p.f && Math.abs(pg.x - s.p.x) < 70 && this.time - pg.born > 0.6) { this.gain('impact', Math.max(1, pg.v), null); this.ev('page', { x: pg.x, f: pg.f, v: Math.round(pg.v) }); return false; }
        return true;
      });
    }
    for (const n of s.npcs) if (n.favor?.taken && !n.favor.ready && !this.travel && s.p.f === DEPTS[n.favor.dept].floor && Math.abs(s.p.x - n.favor.x) < 70) { n.favor.ready = true; this.ev('fetch', { x: n.favor.x, f: s.p.f }); }
    // delegation
    const hands = (this.has('delegate') ? 0.12 : 0) + 0.1 * s.npcs.filter(n => n.perk === 'grinder' && !n.out).length;
    if (hands) for (const t of s.tasks) if (this.stage(t) === 'work' && this.work?.id !== t.id) this.addWork(t, dm * hands);
    // tickets and deadlines
    for (const t of [...s.tasks]) {
      for (const q of t.needs) if (q.ticket && !q.got && this.abs >= q.ticket) {
        const top = s.topics[q.topic];
        if (!q.rejected && !this.has('fasttrack') && this.r.chance(T.ticketRejectChance)) { q.rejected = true; q.ticket = this.abs + 45; this.note(`Ticket #${q.ticketNo} rejected: “insufficient business justification”. You reply “per my last email”. +45m.`, 'warn'); this.ev('rejected'); }
        else { this.takeData(t, q, 'ticket'); this.note(`Ticket #${q.ticketNo} resolved. You now have ${top.name}.`, 'good'); }
      }
      if (!t.late && this.abs > t.due) { t.late = true; s.stats.late++; this.gain('standing', -T.lateStanding, 'Deadline missed'); this.note(`“${t.title}” is overdue. It’s now worth half.`, 'bad'); this.ev('late', { title: t.title }); }
      if (this.abs > t.due + T.expireMin) { s.tasks = s.tasks.filter(q => q !== t); if (this.work?.id === t.id) this.stopMode(); this.gain('standing', -T.expireStanding, 'Project abandoned'); this.note(`“${t.title}” was quietly reassigned to someone named Brayden.`, 'bad'); }
    }
    // meetings
    for (const m of s.cal) {
      if (m.state === 'due' && !m.warned && s.t >= m.a - T.meetWarnMin) { m.warned = true; this.ev('soon', { id: m.id, title: m.title, f: m.f }); if (this.mode === 'wait' && !this.joinAfter) this.stopMode(); }
      if (m.state === 'due' && !m.rang && s.t >= m.a) { m.rang = true; this.ev('ring', { id: m.id, title: m.title }); }
      if ((m.state === 'due' || m.state === 'left') && s.t >= m.b) this.missMeeting(m);
    }
    if (this.dialog) return;
    this.stepAmbush(dt);
    if (s.t >= T.dayMin) this.endDay();
  }
  missMeeting(m) {
    if (m.att >= (m.b - m.a) * T.meetAttendShare) { m.state = 'done'; return this.credit(m); }
    const s = this.s; m.state = 'missed'; s.stats.missed++; s.today.missed++;
    this.gain('standing', -(T.missStanding * (m.must ? 1.5 : 1)), 'Missed meeting');
    const o = this.npc(m.org); if (o) this.befriend(o, -T.missAffinity);
    this.ev('missed', { title: m.title });
  }
  surprise() {
    const s = this.s, a = Math.ceil((s.t + 25) / 15) * 15, len = 30;
    for (let st = a; st < Math.min(a + 90, T.dayMin - len); st += 15) {
      if (s.cal.some(m => m.state !== 'declined' && st < m.b + 10 && st + len + 10 > m.a)) continue;
      const org = this.r.pick(s.npcs.filter(n => !n.out && n.role === 'boss'));
      if (!org) return;
      const f = DEPTS[org.dept].floor;
      const m = { id: s.nid++, a: st, b: st + len, att: 0, state: 'due', warned: false, title: this.r.pick(C.SURPRISE), f, org: org.id, who: [org.id], kind: 'surprise', must: false };
      s.cal.push(m); s.cal.sort((x, y) => x.a - y.a);
      this.inject(org, { a: m.a, b: m.b, k: 'meet', f, x: seatX(f, 2), m: m.id, title: m.title });
      this.note(`New invite from ${org.first}: “${m.title}” at ${clock(m.a)}.`, 'warn'); this.ev('invite', { id: m.id, title: m.title });
      return m;
    }
  }
  inject(n, b) {
    const out = [];
    for (const k of n.sched) { if (k.b <= b.a || k.a >= b.b) out.push(k); else { if (k.a < b.a) out.push({ ...k, b: b.a }); if (k.b > b.b) out.push({ ...k, a: b.b }); } }
    out.push(b); n.sched = out.sort((x, y) => x.a - y.a);
  }

  // "Got a sec?" hallway ambushes
  stepAmbush(dt) {
    const s = this.s, A = this.ambush;
    if (A) {
      const n = this.npc(A.id);
      if (!n || n.out || this.mode !== 'walk') { if (n) n.amb = false; this.ambush = null; return; }
      A.t -= dt;
      const d = Math.abs(n.x - s.p.x);
      if (this.dashT > 0 && d < 160 && !A.dodged) { A.dodged = true; }
      if (A.t <= 0) {
        n.amb = false; this.ambush = null; this.ambushCd = T.ambushEverySec * this.r.range(0.7, 1.4);
        if (A.dodged || d > 170 || n.f !== s.p.f || this.travel) { this.mercy = T.mercySec; if (A.dodged) { this.addScore(25); this.ev('dodged', { id: n.id }); this.speakSelf('Can’t stop, deliverable!'); } return; }
        n.hold = 2; this.auto = null;
        this.ev('ambushed', { id: n.id });
        this.say({ kind: 'ambush', who: n.id, title: `“${A.text}”`, sub: `${n.first} ${n.last} steps into your path`, body: this.r.pick(['They have a question. The question has sub-questions. One of them is a screenshot of a screenshot.', 'They want to “quickly pick your brain”. They have brought a pick.', 'Their printer is jammed and you once looked at a printer with confidence.']), options: [
          { label: 'Help them out', hint: `${T.ambushMin} min · +8 rapport`, fn: () => { n.hold = 3; this.doBusy('Untangling a “quick question”', T.ambushMin, () => { n.hold = 0; this.befriend(n, 8); }, 'chat'); } },
          { label: '“Let’s take this offline”', hint: '−4 rapport · keep moving', fn: () => { n.hold = 0; this.befriend(n, -4); } },
        ] });
      }
      return;
    }
    if (this.has('focus') || this.mode !== 'walk' || s.t < 60 || this.noAmbush) return;
    this.ambushCd -= dt;
    if (this.ambushCd > 0 || this.mercy > 0 || Math.abs(this.vx) < 100 || this.travel) return;
    const n = s.npcs.find(n => !n.out && !n.hidden && !n.lift && n.f === s.p.f && n.role !== 'ceo' && ['desk', 'coffee', 'lunch'].includes(n.act) && Math.abs(n.x - s.p.x) < 230 && Math.abs(n.x - s.p.x) > 90 && Math.sign(n.x - s.p.x) === s.p.face && !this.urgentFor(n));
    if (!n) { this.ambushCd = 1; return; }
    n.amb = true; n.face = -s.p.face; n.moving = false;
    this.ambush = { id: n.id, t: T.ambushWindupSec, text: this.r.pick(C.AMBUSH) };
    this.ev('ambushWarn', { id: n.id, text: this.ambush.text });
  }

  // ---------- end of day ----------
  endDay() {
    const s = this.s; if (s.phase !== 'play') return;
    if (this.meet) this.endMeeting(this.curMeeting);
    for (const m of s.cal) if (m.state === 'due' || m.state === 'left') this.missMeeting(m);
    this.pending = null; this.mode = 'walk'; this.work = this.busy = this.meet = this.travel = this.auto = this.ambush = null; this.vx = 0; this.dialog = null; this.queue = []; this.track = 0;
    for (const n of [...s.npcs]) { n.amb = false; n.hold = 0; n.lift = 0; if (n.out) this.removeNpc(n); }
    // orphaned knowledge slowly finds a new home
    for (const t of s.topics) if (!t.keeper && this.r.chance(0.35)) { t.keeper = this.pickKeeper(t); if (t.doc.state === 'missing') t.doc.hint = t.keeper; }
    s.p.f = clamp(Math.round(s.p.f), 0, FLOORS - 1);
    if (s.loop) { (s.vacancies ??= []).push(s.loop); s.loop = null; }
    const earned = Math.round((C.SALARY[s.rank] * 1000) / 260); s.stats.earned += earned;
    s.today.pay = earned; s.today.score = s.score - s.today.startScore;
    if (s.vendor) { s.vendor = null; }
    if (s.pip) {
      if (s.standing >= T.pipRecover) { s.pip = 0; s.today.notes.push('You survived the PIP. HR is as surprised as you are.'); this.note('PIP cleared.', 'good'); }
      else if (s.day + 1 >= s.pip) return this.finish('fired');
      else s.today.notes.push(`PIP: reach ${T.pipRecover} job security by tomorrow evening.`);
    }
    if (s.standing < 40) this.gain('standing', 5, null);
    // the annual review honours any promotion already earned
    if (s.day >= T.days - 1) { while (this.canPromote() && s.phase === 'play') { this.promote('impact'); this.dialog = null; } if (s.phase === 'play') this.finish('review'); return; }
    s.phase = 'night';
    this.ev('night', { day: s.day });
  }
  nextDay() { if (this.s.phase !== 'night') return; this.s.day++; this.dialog = null; this.queue = []; this.startDay(); }
  finish(how) {
    const s = this.s; if (s.phase === 'over') return;
    if (how === 'won') { this.addScore(T.winScore + (T.days - 1 - s.day) * T.dayLeftScore); this.history('Reached the C-suite'); }
    if (how === 'fired') this.history('Escorted out with a cardboard box');
    if (how === 'review') { this.addScore(this.backers().length * 100); this.history(`Annual review: ${this.title()}`); }
    s.phase = 'over'; this.mode = 'walk'; this.dialog = null; this.queue = []; this.work = this.meet = this.busy = this.travel = this.auto = null;
    s.result = { how, score: s.score, rank: s.rank, promos: s.promos, day: s.day, title: this.title(), epitaph: this.epitaph(how) };
    this.ev('over', s.result);
  }
  epitaph(how) {
    const s = this.s;
    if (how === 'won') return `You made it to ${this.title()}. On your first morning you buy a SaaS product that replaces an entire department. It feels incredible.`;
    if (how === 'fired') return 'Keith from Security walks you to the revolving door. Your plant gets its own seat in the taxi. Your replacement starts Monday, on a higher salary.';
    if (s.promos >= 3) return `${s.promos} promotions in two weeks. HR calls it “unprecedented” and opens an investigation into whether you are, in fact, several people.`;
    if (s.promos >= 1) return `A solid climb to ${this.title()}. Your reward is a slightly larger monitor and an invitation to tell others how you did it.`;
    return 'No promotion this cycle. Your review says you are “a valued part of the family” and includes a $10 coffee voucher. The voucher has expired.';
  }
}
