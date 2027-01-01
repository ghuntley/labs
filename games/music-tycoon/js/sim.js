// The career simulation. Pure logic: no DOM, no clocks. Drive it with pulse().
import { T } from './tuning.js';
import { next, rng, hash, clamp } from './rng.js';
import * as D from './data.js';
import { CRITICS, QUIPS, FIT_QUIPS, FLUB_QUIP, REPEAT_QUIP, NEWS, GIGS, LABELS, RIVALS, EVENTS } from './content.js';

const { GENRES, THEMES, ERAS, FORMATS, STUDIOS, ROLES, TRAITS, RESEARCH, AREAS, STAGES } = D;
export const END_TICK = T.careerYears * T.ticksPerYear;
export const MAX_TICK = 9999;
const RI = Object.fromEntries(RESEARCH.map((r, i) => [r.id, i]));
export const yearOf = tick => T.startYear + Math.floor(tick / T.ticksPerYear);
export const eraOf = tick => clamp(Math.floor((yearOf(tick) - T.startYear) / 10), 0, ERAS.length - 1);
export const MONTHS = ['Jan', 'Mar', 'May', 'Jul', 'Sep', 'Nov'];
export const dateOf = tick => `${MONTHS[tick % T.ticksPerYear]} ${yearOf(tick)}`;
const ok = (extra = {}) => ({ ok: true, ...extra });
const no = why => ({ ok: false, why });
const round = (v, to = 10) => Math.round(v / to) * to;

export function formatStrength(i, year) {
  const [a, peak, fade, gone] = FORMATS[i].life;
  if (year < a || year >= gone) return 0;
  if (year < peak) return 0.55 + 0.45 * (year - a) / Math.max(1, peak - a);
  if (year <= fade) return 1;
  return 1 - 0.7 * (year - fade) / (gone - fade);
}

export function comboFit(g, t, g2 = -1) {
  const a = THEMES[t].fit[g];
  return g2 < 0 ? a : Math.round((a * 2 + THEMES[t].fit[g2]) / 3 + 0.01);
}
export function idealFocus(g, g2 = -1) {
  return GENRES[g].focus.map((v, i) => (g2 < 0 ? v : (v * 2 + GENRES[g2].focus[i]) / 3));
}

const focusWeight = v => Math.max(0.4, (v - 0.4) ** 1.35);
// The Soul share a well-focused release of this genre ends up with.
export function idealSoul(g, g2 = -1) {
  const ideal = idealFocus(g, g2);
  let sum = 0;
  for (const st of STAGES) {
    const w = st.areas.map(i => focusWeight(ideal[i])), tot = w[0] + w[1] + w[2];
    st.areas.forEach((i, k) => { sum += AREAS[i].soul * w[k] / tot; });
  }
  return sum / 3;
}
// How well one stage's sliders match the ideal, 0..1.
export function stageMatch(sliders, ideal, stage) {
  const ids = STAGES[stage].areas;
  const want = ids.map(i => focusWeight(ideal[i]));
  const have = ids.map(i => sliders[i] + 0.5);
  const ws = want.reduce((a, b) => a + b), hs = have.reduce((a, b) => a + b);
  let d = 0;
  for (let k = 0; k < 3; k++) d += Math.abs(want[k] / ws - have[k] / hs);
  return clamp(1.1 - d * 1.3, 0, 1);
}
export const bestSliders = (g, g2 = -1) => idealFocus(g, g2).map(v => clamp(Math.round(focusWeight(v) * 2.8), 1, 10));

export function memberName(m) { return `${D.FIRST[m.first]} ${D.LAST[m.last]}`; }
export const packMix = sl => {
  // Four 2-bit summaries the composer can hear: groove, voice, space, layers.
  const q = v => clamp(Math.round(v / 10 * 3), 0, 3);
  return q(sl[2]) | q((sl[1] + sl[3]) / 2) << 2 | q((sl[6] + sl[7]) / 2) << 4 | q((sl[4] + sl[5]) / 2) << 6;
};

export class Game {
  constructor(opts = {}) {
    this.events = [];
    this.manual = !!opts.manual;       // wait for the player at each stage
    this.autoSparks = !!opts.autoSparks;
    this.assist = !!opts.assist;
    this.endTick = opts.endTick ?? END_TICK;
    this.sceneTrend = -1;
    this.sparks = [];
    this.sparkClock = 3;
    this.sparkId = 0;
    this.streak = 0;
    this.flow = 0; this.flowLeft = 0;
    this.sub = 0;
    if (opts.state) { this.s = opts.state; return; }
    const seed = (opts.seed ?? 1) >>> 0;
    this.s = {
      seed, rng: seed || 1, tick: 0, cash: T.startCash, fans: T.startFans, muse: T.startMuse, hype: 0,
      tier: 0, act: opts.act ?? seed % D.ACT_NAMES.length,
      crew: [], genres: [...D.START_GENRES], themes: [...D.START_THEMES], tech: [], licences: [],
      known: {}, insight: {},            // known["g,t"]=1 ; insight[g] = bitmask of areas
      songs: [], nextId: 1, job: null, lab: null, deal: null, offer: null, gigs: [], cands: [],
      trend: -1, trendAt: 8, eventAt: T.firstEventTick, offerAt: 20, lastEvents: [], pending: null,
      assisted: false, par: T.parStart, flops: 0, bailouts: 0, retired: false, endless: false, lastCombo: '',
      sliders: {}, news: 0, catalog: 0,
      stats: { releases: 0, ones: 0, top10: 0, gold: 0, plat: 0, diamond: 0, awards: 0, earned: 0, units: 0, best: 0, tens: 0, gigs: 0, tours: 0, collabs: 0, fests: 0, crowns: 0, hypes: 0, perfects: 0, scoreSum: 0, legacy: 0 },
      eraBest: [0, 0, 0, 0, 0, 0],
    };
    const me = this.makeMember(opts.role ?? 1, 22, true);
    if (opts.look !== undefined) me.look = opts.look;
    if (opts.first !== undefined) me.first = opts.first;
    if (opts.last !== undefined) me.last = opts.last;
    me.boss = true;
    this.s.crew.push(me);
    this.rollGigs();
    this.s.trend = this.pickTrend();
  }

  // ------------------------------------------------------------ basics
  r() { return next(this.s); }
  ri(a, b) { return a + Math.floor(this.r() * (b - a + 1)); }
  pick(list) { return list[Math.floor(this.r() * list.length)]; }
  emit(type, d = {}) { this.events.push({ type, ...d }); }
  get year() { return yearOf(this.s.tick); }
  get era() { return eraOf(this.s.tick); }
  get studio() { return STUDIOS[this.s.tier]; }
  get years() { return this.s.tick / T.ticksPerYear; }
  has(id) { return this.s.tech.includes(RI[id]); }
  get infl() { return 1 + T.inflationPerYear * Math.min(80, this.years); }
  get activeTrend() { return this.sceneTrend >= 0 ? this.sceneTrend : this.s.trend; }
  trait(key, mode = 'mul') {
    let v = mode === 'mul' ? 1 : 0;
    for (const m of this.s.crew) { const x = TRAITS[m.trait][key]; if (x) v = mode === 'mul' ? v * x : v + x; }
    return v;
  }
  addCash(v) { this.s.cash = clamp(Math.round(this.s.cash + v), -T.cashCap, T.cashCap); if (v > 0) this.s.stats.earned = Math.min(9e12, this.s.stats.earned + Math.round(v)); }
  addFans(v) { this.s.fans = clamp(Math.round(this.s.fans + v), 0, T.fansCap); }
  addMuse(v) { this.s.muse = clamp(this.s.muse + v, 0, T.museCap); }
  addHype(v) { this.s.hype = clamp(this.s.hype + v, 0, T.hypeCap); }
  get busy() { return !!this.s.job; }
  get over() { return this.s.retired; }

  // ------------------------------------------------------------ people
  makeMember(role, level, boss = false) {
    const lean = ROLES[role].lean;
    const st = lean.map(l => Math.round(level * l * (0.85 + this.r() * 0.3)));
    let first = this.ri(0, D.FIRST.length - 1);
    const taken = [...(this.s?.crew ?? []), ...(this.s?.cands ?? [])];
    while (taken.some(m => m.first === first)) first = (first + 1) % D.FIRST.length;
    return { first, last: this.ri(0, D.LAST.length - 1), look: this.ri(0, D.LOOKS - 1),
      role, trait: this.ri(0, TRAITS.length - 1), st, xp: 0, lvl: 1 + Math.floor(Math.max(0, level - 22) / 8), en: 100, away: 0, awayStat: 0, pay: 0, boss };
  }
  get crewLevel() { return 22 + Math.min(70, this.years) * 1.5 + this.s.tier * 8; }
  power(m) { return (m.st[0] + m.st[1]) / 2; }
  output(m) {
    const tr = TRAITS[m.trait];
    let o = T.pointsPerPulse * (0.45 + this.power(m) / 36) * (0.7 + m.st[2] / 70);
    o *= tr.out ?? 1;
    if (m.en < T.tiredBelow) o *= T.tiredOutput;
    if (this.has('daw')) o *= 1.15;
    if (tr.single && this.s.job?.size === 0) o *= tr.single;
    return o;
  }
  get working() { return this.s.crew.filter(m => !m.away); }
  salary(m) { return m.boss ? 0 : round(T.salaryBase[this.s.tier] * (0.5 + this.power(m) / (this.crewLevel * 1.6)), 10); }
  get upkeep() { return round(this.studio.rent * this.infl) + this.s.crew.reduce((a, m) => a + m.pay, 0); }

  searchCost(q = 0) { return round(T.hireSearchCost[this.s.tier] * [1, 3, 8][q] * this.infl, 50); }
  search(q = 0) {
    if (this.s.crew.length >= this.studio.seats) return no(this.s.tier < 3 ? 'No free seats. Move to a bigger studio.' : 'Every seat is taken.');
    const c = this.searchCost(q);
    if (this.s.cash < c) return no('Not enough cash.');
    this.addCash(-c);
    const taken = new Set(this.s.crew.map(m => m.role));
    this.s.cands = [];
    for (let i = 0; i < T.candidates; i++) {
      let role = this.ri(0, ROLES.length - 1);
      for (let k = 0; k < 4 && taken.has(role); k++) role = this.ri(0, ROLES.length - 1);
      taken.add(role);
      const m = this.makeMember(role, this.crewLevel * [0.85, 1.1, 1.4][q] * (0.9 + this.r() * 0.25));
      m.pay = this.salary(m);
      this.s.cands.push(m);
    }
    this.emit('cands');
    return ok();
  }
  hire(i) {
    const m = this.s.cands[i];
    if (!m) return no('Nobody there.');
    if (this.s.crew.length >= this.studio.seats) return no('No free seats.');
    this.s.crew.push(m); this.s.cands = [];
    this.emit('hire', { i: this.s.crew.length - 1 });
    return ok();
  }
  fire(i) {
    const m = this.s.crew[i];
    if (!m || m.boss) return no('You can’t fire yourself.');
    if (this.s.job?.kind === 'rec') return no('Finish the release first.');
    this.s.crew.splice(i, 1);
    this.emit('fire', { i });
    return ok();
  }
  trainCost(m) { return round(T.trainCost[this.s.tier] * this.infl * (1 + m.lvl * 0.04), 50); }
  train(i, stat) {
    const m = this.s.crew[i];
    if (!this.has('training')) return no('Research Lessons first.');
    if (!m || m.away) return no('Already away training.');
    if (this.working.length < 2 && this.s.job) return no('Someone has to keep working.');
    if (m.st[stat] >= T.statCap) return no('Nothing left to learn.');
    const c = this.trainCost(m);
    if (this.s.cash < c) return no('Not enough cash.');
    this.addCash(-c);
    m.away = T.trainTicks; m.awayStat = stat;
    this.emit('train', { i });
    return ok();
  }
  gainXp(m, v) {
    m.xp += v * this.trait('xp');
    while (m.xp >= T.xpPerLevel) {
      m.xp -= T.xpPerLevel; m.lvl = Math.min(99, m.lvl + 1);
      const lean = ROLES[m.role].lean;
      m.st = m.st.map((v, k) => Math.min(T.statCap, v + Math.max(1, Math.round(T.levelGain * lean[k] * 0.6))));
      this.emit('level', { i: this.s.crew.indexOf(m) });
    }
  }

  // ------------------------------------------------------------ studio
  get nextStudio() { return STUDIOS[this.s.tier + 1] ?? null; }
  canMove() {
    const n = this.nextStudio;
    if (!n) return no('You already own the grandest studio in town.');
    if (this.s.job) return no('Finish what you’re working on first.');
    if (this.s.fans < n.fans) return no(`Needs ${n.fans.toLocaleString('en')} fans.`);
    if (this.s.cash < n.cost) return no('Not enough cash yet.');
    return ok();
  }
  move() {
    const c = this.canMove(); if (!c.ok) return c;
    this.addCash(-this.nextStudio.cost);
    this.s.tier++;
    this.s.cands = [];
    for (const m of this.s.crew) if (!m.boss) m.pay = Math.max(m.pay, this.salary(m));
    this.rollGigs();
    this.emit('move', { tier: this.s.tier });
    return ok();
  }

  // ------------------------------------------------------------ research
  researchList() {
    const out = [], y = this.year, s = this.s;
    RESEARCH.forEach((r, i) => {
      if (s.tech.includes(i) || r.year > y || r.tier > s.tier || (r.req && !this.has(r.req))) return;
      out.push({ kind: 'tech', i, name: r.name, desc: r.desc, muse: r.muse, cost: r.cost, tag: r.kind });
    });
    GENRES.forEach((g, i) => {
      if (s.genres.includes(i) || g.year > y) return;
      out.push({ kind: 'genre', i, name: g.name, desc: g.blurb, muse: 6 + Math.floor(s.genres.length / 2), cost: 0, tag: 'genre' });
    });
    if (s.themes.length < THEMES.length) out.push({ kind: 'theme', i: 0, name: 'New theme', desc: 'Go and live a little. Unlocks a surprise theme.', muse: 4 + Math.floor((s.themes.length - 6) / 3), cost: 0, tag: 'theme' });
    return out;
  }
  research(kind, i) {
    if (this.s.lab) return no('Already researching something.');
    const item = this.researchList().find(x => x.kind === kind && x.i === i);
    if (!item) return no('Not available.');
    if (this.s.muse < item.muse) return no('Not enough inspiration.');
    if (this.s.cash < item.cost) return no('Not enough cash.');
    this.addMuse(-item.muse); this.addCash(-item.cost);
    let id = i;
    if (kind === 'theme') id = this.pick(THEMES.map((_, k) => k).filter(k => !this.s.themes.includes(k)));
    const muse = this.s.crew.reduce((a, m) => a + m.st[3], 0) / this.s.crew.length;
    const pace = clamp(1.25 - muse / (this.crewLevel * 4), 0.6, 1.2);
    const len = Math.round(T.researchTicks * T.pulsesPerTick * pace * (kind === 'tech' ? 0.8 + item.muse / 30 : 0.6));
    this.s.lab = { what: kind, i: id, t: 0, len };
    this.emit('start', { kind: 'research' });
    return ok();
  }
  finishResearch(j) {
    if (j.what === 'tech') { this.s.tech.push(j.i); this.emit('researched', { what: 'tech', i: j.i, name: RESEARCH[j.i].name }); if (RESEARCH[j.i].id === 'deals') this.s.offerAt = this.s.tick + 2; }
    if (j.what === 'genre') { this.s.genres.push(j.i); this.emit('researched', { what: 'genre', i: j.i, name: GENRES[j.i].name }); }
    if (j.what === 'theme') { this.s.themes.push(j.i); this.emit('researched', { what: 'theme', i: j.i, name: THEMES[j.i].name }); }
  }

  // ------------------------------------------------------------ knowledge
  knowsFit(g, t) { return !!this.s.known[g * 32 + t] || (this.has('analytics') && this.s.genres.includes(g)); }
  knowsArea(g, a) { return !!((this.s.insight[g] ?? 0) & (1 << a)); }

  // ------------------------------------------------------------ releases
  formats() {
    return FORMATS.map((f, i) => ({ ...f, i, str: i === D.OWN_FORMAT ? (this.has('ownlabel') ? 1 : 0) : formatStrength(i, this.year) })).filter(f => f.str > 0);
  }
  licence(i) { const f = FORMATS[i]; return f.fee && !this.s.licences.includes(i) ? round(T.baseCost[this.s.tier] * 1.5 * f.fee, 100) : 0; }
  sizeOk(size) {
    if (size === 1 && !this.has('ep')) return no('Research EPs first.');
    if (size === 2 && !this.has('album')) return no('Research Albums first.');
    if (this.s.crew.length < D.SIZE_CREW[size]) return no(`Needs ${D.SIZE_CREW[size]} band members.`);
    return ok();
  }
  gearCost(i, size = 0) { return round(T.baseCost[this.s.tier] * 0.12 * T.sizeCost[size] ** 0.7 * this.trait('gear') * (RESEARCH[i].year > 1990 ? 1.3 : 1), 10); }
  costOf(o) {
    const size = o.size ?? 0;
    let c = T.baseCost[this.s.tier] * T.sizeCost[size] * FORMATS[o.f ?? 0].cost * this.infl;
    for (const g of o.gear ?? []) c += this.gearCost(g, size);
    if (o.epic) c *= 2;
    return round(c, 10) + this.licence(o.f ?? 0);
  }
  sequelable() { return this.has('sequel') ? this.s.songs.filter(x => x.score >= 70 && !x.seq && this.s.tick - x.at >= 8) : []; }

  startRelease(o) {
    const s = this.s;
    if (s.job) return no('The band is busy.');
    if (!this.working.length) return no('Everyone is away training.');
    const size = o.size ?? 0, g2 = o.g2 ?? -1;
    if (!s.genres.includes(o.g) || !s.themes.includes(o.t)) return no('Pick a genre and a theme.');
    if (g2 >= 0 && (!this.has('fusion') || g2 === o.g || !s.genres.includes(g2))) return no('That fusion isn’t possible.');
    if (!this.formats().some(f => f.i === o.f)) return no('That format isn’t on sale.');
    const z = this.sizeOk(size); if (!z.ok) return z;
    const gear = [...new Set(o.gear ?? [])].filter(i => s.tech.includes(i) && RESEARCH[i].kind === 'gear');
    const epic = !!o.epic && size === 2 && this.has('legend');
    const cost = this.costOf({ ...o, size, gear, epic });
    if (s.cash - cost < T.debtLimit[s.tier] * 0.5 && s.cash < cost) return no('Not enough cash. Play a gig first.');
    this.addCash(-cost);
    if (FORMATS[o.f].fee && !s.licences.includes(o.f)) s.licences.push(o.f);
    const prev = o.seq ? this.sequelable().find(x => x.id === o.seq) : null;
    if (prev) prev.seq = 1;
    const len = T.stageTicks[size] * T.pulsesPerTick;
    s.job = { kind: 'rec', g: o.g, g2, t: o.t, f: o.f, size, gear, epic, aud: this.has('target') ? (o.aud ?? 0) : 0,
      n: prev ? prev.n : o.n !== undefined ? o.n % 6 : this.freshTitle(o.t), seed: o.seed ?? this.ri(0, 65535), cost, stage: 0, p: 0, len,
      sl: [...(o.sl ?? s.sliders[o.g] ?? Array(9).fill(T.sliderDefault))], soul: 0, craft: 0, flub: 0, sparks: 0,
      wait: this.manual, seq: prev ? prev.id : 0, seqBoost: prev ? clamp(prev.score / 80, 0.9, 1.3) + 0.15 : 1,
      feat: o.feat ?? null };
    this.streak = 0; this.sparkClock = 2.5;
    this.emit('start', { kind: 'rec' });
    return ok({ job: s.job });
  }
  setSlider(a, v) { const j = this.s.job; if (j?.kind === 'rec') j.sl[a] = clamp(Math.round(v), 0, T.sliderMax); }
  confirmStage() { const j = this.s.job; if (j?.kind === 'rec' && j.wait) { j.wait = false; this.emit('stage', { stage: j.stage }); return ok(); } return no('Nothing to confirm.'); }
  scrap() {
    const j = this.s.job; if (!j) return no('Nothing in progress.');
    if (j.kind === 'rec') this.addCash(Math.round(j.cost * 0.5 * (1 - Math.min(1, (j.stage * j.len + j.p) / (3 * j.len)))));
    this.s.job = null; this.sparks = []; this.flowLeft = 0;
    this.emit('scrap');
    return ok();
  }
  get progress() {
    const j = this.s.job; if (!j) return 0;
    if (j.kind !== 'rec') return j.t / j.len;
    return j.stage >= 3 ? 1 : (j.stage * j.len + j.p) / (3 * j.len);
  }

  recPulse(j) {
    if (j.wait) return;
    const crew = this.working;
    if (j.stage < 3) {
      const ids = STAGES[j.stage].areas;
      const tot = ids.reduce((a, i) => a + j.sl[i], 0) || 1;
      const soulShare = ids.reduce((a, i) => a + AREAS[i].soul * (j.sl[i] / tot), 0) || 0.5;
      const effort = 0.85 + 0.2 * Math.min(1.3, tot / 15);
      let gearB = 1;
      for (const g of j.gear) if (ids.includes(RESEARCH[g].area)) gearB += 0.08;
      const mult = effort * gearB * (this.flowLeft > 0 ? T.flowMult : 1) * (j.feat ? 1.12 : 1) * (crew.length > 1 ? 1 / (1 + 0.12 * (crew.length - 1)) : 1);
      crew.forEach(m => {
        // Specialists shine on the work that suits them.
        const spec = (m.st[0] * soulShare + m.st[1] * (1 - soulShare)) / (this.power(m) || 1);
        const o = this.output(m) * mult * clamp(spec, 0.8, 1.25) * (0.7 + this.r() * 0.6);
        const lean = clamp(soulShare + (m.st[0] - m.st[1]) / (m.st[0] + m.st[1] + 1) * 0.3, 0.08, 0.92);
        const so = o * lean, cr = o - so;
        j.soul += so; j.craft += cr;
        const tr = TRAITS[m.trait];
        let fl = T.flubPerPulse * (tr.flub ?? 1) * (m.en < T.tiredBelow ? T.tiredFlubs : 1) * (this.has('acoustic') ? 0.7 : 1) * (0.6 + effort * 0.5) / (1 + 0.6 * (crew.length - 1));
        const i = this.s.crew.indexOf(m);
        if (this.r() < 0.55) this.emit('orb', { i, k: this.r() < lean ? 0 : 1 });
        if (this.r() < fl) { j.flub++; this.emit('orb', { i, k: 3 }); }
        const mu = T.musePerPulse * (0.5 + m.st[3] / 40) * (tr.muse ?? 1) / (1 + 0.4 * (crew.length - 1));
        this.museAcc = (this.museAcc ?? 0) + mu * 1.6;
        if (this.museAcc >= 1) { this.museAcc -= 1; this.addMuse(1); this.emit('orb', { i, k: 2 }); }
      });
      if (T.feel.flow && this.flowLeft <= 0) this.flow = Math.min(100, this.flow + T.flowPerPulse);
      if (++j.p >= j.len) {
        j.stage++; j.p = 0;
        if (j.stage < 3) { j.wait = this.manual; this.emit('stageEnd', { stage: j.stage }); if (!this.manual) this.emit('stage', { stage: j.stage }); }
        else { this.sparks = []; this.flowLeft = 0; this.s.sliders[j.g] = [...j.sl]; this.emit('cleanup'); }
      }
    } else {
      j.p++;
      const rate = T.cleanupPerPulse * (0.75 + 0.3 * crew.length) * (0.8 + j.sl[8] / 12);
      this.cleanAcc = (this.cleanAcc ?? 0) + rate;
      while (this.cleanAcc >= 1 && j.flub > 0) { this.cleanAcc--; j.flub--; this.emit('fix', { i: this.s.crew.indexOf(this.pick(crew) ?? this.s.crew[0]) }); }
      if (this.cleanAcc > 2) this.cleanAcc = 0;
      const max = T.cleanupTicks[j.size] * T.pulsesPerTick;
      if ((j.flub <= 0 && j.p >= 4) || j.p >= max) { if (!j.ready) { j.ready = true; this.emit('ready'); } }
      if (j.ready && !this.manual) this.release();
    }
  }

  // ------------------------------------------------------------ sparks & flow
  // Called with real seconds while a release is being made.
  feel(dt) {
    const j = this.s.job;
    const live = j?.kind === 'rec' && j.stage < 3 && !j.wait;
    if (this.flowLeft > 0 && live) {
      const before = this.flowLeft;
      this.flowLeft = Math.max(0, this.flowLeft - dt);
      if (before > T.flowWarnSec && this.flowLeft <= T.flowWarnSec) this.emit('flowEnding');
      if (!this.flowLeft) this.emit('flowEnd');
    }
    for (const sp of this.sparks) sp.age += dt;
    const dead = this.sparks.filter(sp => sp.age > T.sparkLifeSec + T.sparkGraceMs / 1000);
    if (dead.length) { this.sparks = this.sparks.filter(sp => !dead.includes(sp)); this.streak = 0; }
    if (!live || !T.feel.sparks) return;
    this.sparkClock -= dt;
    if (this.sparkClock <= 0) {
      this.sparkClock = T.sparkEverySec[0] + this.r() * (T.sparkEverySec[1] - T.sparkEverySec[0]);
      const crew = this.working; if (!crew.length) return;
      const sp = { id: ++this.sparkId, i: this.s.crew.indexOf(this.pick(crew)), age: 0, x: this.r(), y: this.r() };
      if (this.autoSparks) this.grantSpark(sp, T.autoSparkShare);
      else { this.sparks.push(sp); this.emit('spark', { sp }); }
    }
  }
  catchSpark(id) {
    const k = this.sparks.findIndex(sp => sp.id === id);
    if (k < 0) return no('Missed it.');
    const [sp] = this.sparks.splice(k, 1);
    if (sp.age > T.sparkLifeSec + T.sparkGraceMs / 1000) return no('Missed it.');
    this.grantSpark(sp, 1);
    return ok();
  }
  grantSpark(sp, share) {
    const j = this.s.job; if (j?.kind !== 'rec') return;
    this.streak = Math.min(T.sparkStreakCap, this.streak + 1);
    const m = this.s.crew[sp.i] ?? this.s.crew[0];
    const pts = this.output(m) * T.sparkPoints * 2 * share * (1 + this.streak * 0.08) * Math.sqrt(this.working.length || 1);
    const lean = idealSoul(j.g, j.g2);
    j.soul += pts * lean; j.craft += pts * (1 - lean); j.sparks++;
    if (j.flub > 0 && this.streak % 3 === 0) j.flub--;
    if (T.feel.flow && this.flowLeft <= 0) this.flow = Math.min(100, this.flow + T.flowPerSpark * share);
    this.emit('caught', { sp, streak: this.streak, pts });
  }
  startFlow() {
    const j = this.s.job;
    if (!T.feel.flow) return no('Flow is off.');
    if (j?.kind !== 'rec' || j.stage >= 3 || j.wait) return no('Flow only works mid-session.');
    if (this.flowLeft > 0) return no('Already in the flow.');
    if (this.flow < 100) return no('Catch sparks to fill the flow meter.');
    this.flow = 0; this.flowLeft = T.flowSec;
    this.emit('flow');
    return ok();
  }

  // ------------------------------------------------------------ reviews
  refPar() {
    // What one typical player at this point in history puts into a single, scaled by studio.
    const lvl = this.crewLevel, pulses = 3 * T.stageTicks[0] * T.pulsesPerTick;
    const one = pulses * T.pointsPerPulse * (0.45 + lvl / 36) * (0.7 + lvl / 70);
    return one * T.parScale * T.parCrew[this.s.tier] * (1 + T.parYearSlack * Math.min(70, this.years));
  }
  parFor(size) {
    const ref = this.refPar();
    const self = clamp(this.s.par, ref * T.parSelfRange[0], ref * T.parSelfRange[1]);
    return (ref * (1 - T.parSelfWeight) + self * T.parSelfWeight) * T.sizeExpect[size];
  }
  evaluate(j) {
    const pts = j.soul + j.craft, par = this.parFor(j.size) * (j.epic ? 1.25 : 1);
    const ratio = pts / par;
    const qp = clamp(ratio < 1 ? 0.75 * ratio ** 0.8 : 0.75 + (ratio - 1) * 0.55, 0, 1.05);
    const ideal = idealFocus(j.g, j.g2);
    const stages = [0, 1, 2].map(k => stageMatch(j.sl, ideal, k));
    const qf = (stages[0] + stages[1] + stages[2]) / 3;
    const fit = comboFit(j.g, j.t, j.g2);
    const share = pts ? j.soul / pts : 0.5;
    const qr = clamp(1.1 - Math.abs(share - idealSoul(j.g, j.g2)) * 3, 0, 1);
    const W = T.scoreWeights;
    let q = W.points * qp + W.focus * qf + W.fit * T.fitScore[fit] + W.ratio * qr;
    // Gear expectations rise over the decades.
    const expectGear = Math.min(6, this.years / 9);
    q += clamp((j.gear.length - expectGear) * T.gearBonus, -0.08, T.gearCap * 0.6);
    const flubPen = Math.min(T.flubPenaltyCap, j.flub * T.flubPenalty / (1 + j.size));
    q -= flubPen;
    const key = `${j.g},${j.t}`;
    let rep = 0;
    if (!j.seq) { if (this.s.lastCombo === key) rep = T.repeatPenalty; else if (this.s.songs.slice(-T.staleWindow).some(x => x.g === j.g && x.t === j.t)) rep = T.stalePenalty;
      else if (this.s.lastCombo.split(',')[0] === String(j.g) && this.s.genres.length > 4) rep = T.genreRepeatPenalty; }
    q -= rep;
    if (j.g2 >= 0) q += 0.02;
    let score = 1 + T.scoreTop * clamp((q - T.scoreFloor) / T.scoreSpan, 0, 1.1) ** T.scoreExp;
    const mercy = T.feel.mercy && this.s.flops >= T.mercyAfterFlops;
    if (mercy) score += T.mercyBonus;
    if (this.assist) { score += T.assistBonus; }
    if (this.s.stats.releases === 0) score = Math.max(score, T.debutFloor);
    return { score: clamp(score, 1, 10.3), pts, par, ratio, stages, qf, fit, share, qr, flubPen, rep, ideal, mercy };
  }

  release() {
    const s = this.s, j = s.job;
    if (j?.kind !== 'rec' || j.stage < 3) return no('It isn’t finished yet.');
    const ev = this.evaluate(j);
    if (this.assist) s.assisted = true;
    const r = rng(hash(j.seed, s.nextId, 'rev'));
    const critics = CRITICS[this.era];
    const used = new Set();
    const reviews = critics.map((c, k) => {
      const v = clamp(Math.round(ev.score + c.bias * 0.6 + (r() + r() - 1) * T.criticSpread * 1.3), 1, 10);
      const band = v <= 3 ? 0 : v <= 5 ? 1 : v <= 7 ? 2 : v <= 9 ? 3 : 4;
      let quip = r.pick(QUIPS[band].filter(q => !used.has(q))); used.add(quip);
      const fq = FIT_QUIPS[ev.fit];
      if (k === 1 && fq && (ev.fit >= 3 ? v >= 6 : v <= 7)) quip = r.pick(fq).replace('{g}', GENRES[j.g].name).replace('{t}', THEMES[j.t].name.toLowerCase());
      if (k === 2 && j.flub >= 4) quip = r.pick(FLUB_QUIP);
      if (k === 3 && ev.rep >= T.repeatPenalty) quip = REPEAT_QUIP;
      return { ...c, v, quip };
    });
    const avg = reviews.reduce((a, x) => a + x.v, 0) / 4;
    const score = Math.round(avg * 10);

    // market
    const F = FORMATS[j.f], str = j.f === D.OWN_FORMAT ? 1 : Math.max(0.3, formatStrength(j.f, this.year));
    const taste = 1 + GENRES[j.g].taste[this.era] * T.eraTasteSales / 2;
    const trend = j.g === this.activeTrend || j.g2 === this.activeTrend;
    const hype = clamp(s.hype + this.trait('hype', 'add'), 0, T.hypeCap);
    const aud = D.AUDIENCE_FIT[j.aud][THEMES[j.t].mood];
    const fanRef = T.baseSales[s.tier] * 1.5;
    const pull = clamp(1 + T.fanPull * Math.log2(1 + s.fans / fanRef) - 0.1, 0.9, 1.6);
    let units = T.baseSales[s.tier] * T.sizeSales[j.size] * (Math.max(1, avg) / 7) ** T.salesCurve * F.reach * (0.5 + 0.5 * str) * taste *
      (trend ? T.trendSales : 1) * (1 + hype * T.hypeSales) * aud * pull * j.seqBoost * (j.feat ? 1.25 : 1) * (j.epic ? 2.2 : 1);
    let price = T.unitPrice * F.pay * this.infl;
    let dealCut = 0, dealRes = null;
    if (s.deal) {
      const d = s.deal;
      if (d.g === j.g || d.g === j.g2) {
        dealCut = d.cut; units *= 1.3;
        dealRes = { label: d.label, won: score >= d.min, bonus: d.bonus, min: d.min };
        if (dealRes.won) this.addCash(d.bonus); else this.addFans(-s.fans * 0.03);
        s.deal = null; s.offerAt = s.tick + T.dealEveryTicks;
      }
    }
    units = Math.round(units);
    const song = { id: s.nextId++, g: j.g, g2: j.g2, t: j.t, f: j.f, size: j.size, n: j.n, seed: j.seed, score, at: s.tick,
      mix: packMix(j.sl), fx: j.gear.reduce((a, g) => a | (1 << D.GEAR.indexOf(g)), 0), tier: s.tier,
      total: units, left: units, sold: 0, rev: 0, price: Math.round(price * (1 - dealCut) * 100) / 100, peak: 0, pos: 0, cert: 0, wk: 0,
      live: 1, seq: 0, isSeq: j.seq ? 1 : 0, feat: j.feat ? j.feat.name : -1, epic: j.epic ? 1 : 0, hist: [], award: 0 };
    s.songs.push(song);
    this.trimSongs();

    // learning
    const learned = { fit: ev.fit, areas: [], isNew: !s.known[j.g * 32 + j.t] };
    s.known[j.g * 32 + j.t] = 1;
    const nLearn = this.has('report') ? T.insightsPerReport + 1 : 1;
    const unknown = r.shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8].filter(a => !this.knowsArea(j.g, a)));
    // Teach the most extreme preferences first.
    unknown.sort((a, b) => Math.abs(GENRES[j.g].focus[b] - 2) - Math.abs(GENRES[j.g].focus[a] - 2));
    for (const a of unknown.slice(0, nLearn)) { s.insight[j.g] = (s.insight[j.g] ?? 0) | (1 << a); learned.areas.push(a); }

    // bookkeeping
    const st = s.stats;
    st.releases++; st.scoreSum += score; st.best = Math.max(st.best, score);
    if (score >= 95) st.tens++;
    if (ev.fit === 4) st.perfects++;
    if (j.feat) st.collabs++;
    s.eraBest[this.era] = Math.max(s.eraBest[this.era], score);
    s.flops = avg < 5 ? s.flops + 1 : 0;
    s.lastCombo = `${j.g},${j.t}`;
    const norm = ev.pts / T.sizeExpect[j.size];
    s.par = Math.round(clamp(s.par, this.refPar() * 0.6, this.refPar() * 2) * 0.55 + norm * 0.45);
    s.hype = Math.round(s.hype * 0.25);
    if (avg < T.fanLossBelow) this.addFans(-s.fans * 0.04);
    for (const m of s.crew) { this.gainXp(m, (10 + avg * 2) * (m.boss ? 2.2 : 1)); m.en = Math.min(100, m.en + T.energyAfterJob); }
    st.legacy += Math.round(Math.max(0, avg - 4) ** 2 * 6 * (1 + j.size * 0.6) * (j.epic ? 2 : 1));
    s.job = null; this.sparks = []; this.flowLeft = 0;
    this.sellTick(song, true);
    this.emit('release', { song, reviews, ev, learned, trend, dealRes, avg, featRef: j.feat });
    return ok({ song });
  }
  trimSongs() {
    const s = this.s;
    while (s.songs.length > 24) {
      // Forget the least notable finished release; its royalties stay in the catalogue.
      let k = -1;
      s.songs.forEach((x, i) => { if (!x.live && i < s.songs.length - 4 && (k < 0 || x.score < s.songs[k].score)) k = i; });
      if (k < 0) k = 0;
      s.songs.splice(k, 1);
    }
  }

  // ------------------------------------------------------------ market
  marketRef() {
    // Weekly-ish units of a mid-table national hit. Grows as the decades pass.
    const y = Math.min(60, this.years);
    const byYear = T.marketRef * (1 + T.marketGrowth) ** y, byTier = T.baseSales[this.s.tier] * T.marketTier * (this.s.tier > 1 ? 1.7 : this.s.tier ? 1.4 : 1);
    return byYear ** (1 - T.marketTierWeight) * byTier ** T.marketTierWeight;
  }
  chartPos(wk) {
    const ref = this.marketRef();
    for (let p = 1; p <= T.chartSize; p++) if (wk >= ref * T.chartTop * (T.chartSlope ** (p - 1))) return p;
    return 0;
  }
  chart(limit = 10) {
    const ref = this.marketRef(), era = this.era, rows = [];
    const mine = this.s.songs.filter(x => x.live && x.pos);
    // Rival hits enter near the top and drift down one rung per tick-pair, keeping their identity.
    const step = Math.floor(this.s.tick / 2);
    const avail = GENRES.map((g, i) => i).filter(i => GENRES[i].year <= this.year);
    for (let p = 1; p <= limit; p++) {
      const m = mine.find(x => x.pos === p);
      if (m) { rows.push({ pos: p, mine: m, wk: m.wk }); continue; }
      const id = step - p + 1000, r = rng(hash(this.s.seed, id));
      const g = r.weighted(avail, i => 1 + 2 * Math.max(0, GENRES[i].taste[era] + 1));
      // Stride through (theme, title) pairs so neighbours never collide.
      const k = (id * 37 + (this.s.seed % 997)) % (THEMES.length * 6), t = k % THEMES.length, n = Math.floor(k / THEMES.length);
      rows.push({ pos: p, artist: RIVALS[era][(id * 3 + (id >> 3)) % 8], g, t, n, seed: hash(id, this.s.seed) & 0xffff, wk: Math.round(ref * T.chartTop * T.chartSlope ** (p - 1)) });
    }
    return rows;
  }
  // A title for this theme that isn't already on the shelf.
  freshTitle(t, from = this.ri(0, 5)) {
    for (let i = 0; i < 6; i++) { const n = (from + i) % 6; if (!this.s.songs.some(x => x.t === t && x.n === n)) return n; }
    return from % 6;
  }
  sellTick(x, first = false) {
    if (!x.live) return;
    const age = this.s.tick - x.at;
    const life = T.sizeLife[x.size];
    const k = 1 - T.decay[x.size];
    let u = first ? x.total * T.launchShare * 0.5 : Math.min(x.left, x.total * (1 - T.launchShare * 0.5) * k * T.decay[x.size] ** Math.max(0, age - 1) * 1.15);
    u = Math.round(Math.min(x.left, u));
    if (age >= life) u = Math.round(x.left);
    x.left -= u; x.sold += u; x.wk = first ? u * 2 : u;
    const cash = Math.round(u * x.price);
    x.rev += cash; this.addCash(cash);
    this.s.stats.units = Math.min(9e12, this.s.stats.units + u);
    const q = clamp((x.score - 40) / 40, 0, 1.6);
    this.addFans(u * T.fansPerUnit * q * (this.has('superfan') ? 1.5 : 1));
    x.hist.push(x.wk); if (x.hist.length > 20) x.hist.shift();
    const pos = this.chartPos(x.wk);
    // Two of your own songs can't share a rung.
    let p2 = pos; while (p2 && this.s.songs.some(o => o !== x && o.live && o.pos === p2)) p2 = p2 < T.chartSize ? p2 + 1 : 0;
    x.pos = p2;
    if (p2 && (!x.peak || p2 < x.peak)) {
      const st = this.s.stats;
      if (p2 <= 10 && (!x.peak || x.peak > 10)) { st.top10++; st.legacy += 40; }
      if (p2 === 1) { st.ones++; st.legacy += 200; }
      const was = x.peak; x.peak = p2;
      this.emit('chart', { song: x, pos: p2, was });
    }
    const ref = T.baseSales[x.tier] * T.sizeSales[x.size] * T.certRef;
    while (x.cert < 3 && x.sold >= ref * T.certs[x.cert]) {
      x.cert++;
      this.s.stats[['gold', 'plat', 'diamond'][x.cert - 1]]++;
      this.s.stats.legacy += [60, 150, 400][x.cert - 1];
      this.emit('cert', { song: x, cert: x.cert });
    }
    if (age >= life || x.left <= 0) {
      x.live = 0; x.pos = 0; x.wk = 0;
      this.s.catalog = Math.min(1e9, Math.round(this.s.catalog + x.rev * T.catalogRate * (x.score >= 60 ? 1 : 0.3)));
      this.emit('offchart', { song: x });
    }
  }

  // ------------------------------------------------------------ side work
  rollGigs() {
    const tier = this.s.tier, names = GIGS[tier];
    const a = this.ri(0, names.length - 1);
    this.s.gigs = [0, 1, 2].map(k => {
      const need = k === 0 ? 0 : Math.round(this.parFor(0) * [0, 0.28, 0.4][k]);
      return { n: (a + k * 2) % names.length, tier, pay: round(T.gigPay[tier] * [0.7, 1.1, 1.6][k] * this.infl * (0.9 + this.r() * 0.2), 50), need, stat: this.ri(0, 1) };
    });
  }
  gigName(g) { return GIGS[g.tier][g.n]; }
  startGig(i) {
    if (this.s.job) return no('The band is busy.');
    if (!this.working.length) return no('Everyone is away training.');
    const g = this.s.gigs[i]; if (!g) return no('No such gig.');
    this.s.job = { kind: 'gig', ...g, t: 0, len: T.gigTicks * T.pulsesPerTick, got: 0 };
    this.emit('start', { kind: 'gig' });
    return ok();
  }
  get tourCost() { return round(T.tourCost[this.s.tier] * this.infl, 100); }
  tourValue() {
    const recent = this.s.songs.filter(x => this.s.tick - x.at < 60);
    const heat = recent.reduce((a, x) => a + Math.max(0, x.score - 50) / 30, 0);
    return { heat, pay: round((this.s.fans * T.tourPayPerFan * 0.25 + T.gigPay[this.s.tier] * 1.5) * clamp(0.4 + heat * 0.35, 0.4, 2.6) * this.trait('live'), 100) };
  }
  startTour() {
    if (!this.has('tour')) return no('Research Touring first.');
    if (this.s.job) return no('The band is busy.');
    if (!this.working.length) return no('Everyone is away training.');
    if (this.s.cash < this.tourCost) return no('Not enough cash for the tour bus.');
    if (this.s.tick - (this.s.touredAt ?? -99) < 18) return no('Fans need a break before the next tour.');
    this.addCash(-this.tourCost);
    const v = this.tourValue();
    this.s.job = { kind: 'tour', t: 0, len: T.tourTicks * T.pulsesPerTick, pay: Math.min(v.pay, this.tourCost * 6 + 1000), got: 0 };
    this.s.touredAt = this.s.tick;
    this.emit('start', { kind: 'tour' });
    return ok();
  }
  rest() {
    if (this.s.job) return no('The band is busy.');
    this.s.job = { kind: 'rest', t: 0, len: T.restTicks * T.pulsesPerTick };
    this.emit('start', { kind: 'rest' });
    return ok();
  }
  promoCost(k) { return round(T.promoCost[this.s.tier] * T.promoScale[k] * this.infl, 50); }
  promoOk(k) { return k === 0 ? this.has('promo') : k === 1 ? this.has('promo') && this.s.tier >= 1 : this.has('video'); }
  promo(k) {
    if (!this.promoOk(k)) return no('Not unlocked yet.');
    if (this.s.hype >= T.hypeCap) return no('Hype is already maxed out.');
    const c = this.promoCost(k);
    if (this.s.cash < c) return no('Not enough cash.');
    this.addCash(-c); this.addHype(T.promoHype[k]);
    this.emit('promo', { k });
    return ok();
  }

  sideJob(j) {
    j.t++;
    const crew = this.working;
    if (j.kind === 'gig') {
      for (const m of crew) {
        j.got += this.output(m) * (0.6 + m.st[j.stat] / (this.power(m) + 1) * 0.5) / (1 + 0.12 * (crew.length - 1));
        if (this.r() < 0.4) this.emit('orb', { i: this.s.crew.indexOf(m), k: j.stat });
      }
      if (j.t >= j.len) {
        const won = j.got >= j.need;
        const pay = Math.round(j.pay * (won ? 1 : 0.4) * this.trait('live'));
        this.addCash(pay); this.addFans(Math.sqrt(T.baseSales[this.s.tier]) * (won ? 1.5 : 0.3)); this.addHype(won ? 8 : 0);
        this.s.stats.gigs++;
        this.s.job = null; this.rollGigs();
        this.emit('gigDone', { won, pay, name: this.gigName(j) });
      }
    } else if (j.kind === 'tour') {
      if (j.t % T.pulsesPerTick === 0) {
        const part = Math.round(j.pay / T.tourTicks);
        j.got += part; this.addCash(part);
        this.addFans(this.s.fans * 0.025 + 50 * (this.s.tier + 1)); this.addHype(6);
        this.emit('tourStop', { pay: part, n: j.t / T.pulsesPerTick });
      }
      if (j.t >= j.len) { this.s.stats.tours++; this.s.stats.legacy += 50; this.s.job = null; this.emit('tourDone', { pay: j.got }); }
    } else if (j.t >= j.len) {
      this.s.job = null;
      this.emit('rested');
    }
  }

  // ------------------------------------------------------------ deals
  makeOffer() {
    const tier = this.s.tier;
    const g = this.pick(this.s.genres);
    const adv = round(T.baseCost[tier] * (2 + this.r() * 2) * this.infl, 100);
    this.s.offer = { label: this.ri(0, LABELS.length - 1), g, adv, bonus: round(adv * 1.2, 100), min: this.pick([60, 65, 70, 75, 80]), cut: this.pick([0.2, 0.3, 0.4]), until: this.s.tick + 12 };
    this.emit('offer', { offer: this.s.offer });
  }
  acceptDeal() {
    const o = this.s.offer; if (!o) return no('No offer on the table.');
    this.addCash(o.adv);
    this.s.deal = { ...o, until: this.s.tick + 36 };
    this.s.offer = null;
    this.emit('deal');
    return ok();
  }
  declineDeal() { this.s.offer = null; this.s.offerAt = this.s.tick + T.dealEveryTicks; return ok(); }

  // ------------------------------------------------------------ events
  rollEvent() {
    const s = this.s;
    const pool = EVENTS.map((e, i) => i).filter(i => {
      const e = EVENTS[i];
      return !s.lastEvents.includes(i) && (e.minTier ?? 0) <= s.tier && (e.maxTier ?? 9) >= s.tier && (e.minCrew ?? 0) <= s.crew.length &&
        (!e.years || (this.year >= e.years[0] && this.year <= e.years[1]));
    });
    if (!pool.length) return;
    const i = this.pick(pool);
    s.lastEvents.push(i); if (s.lastEvents.length > 10) s.lastEvents.shift();
    s.pending = { kind: 'event', i };
    this.emit('event', { i });
  }
  get unit() { return T.gigPay[this.s.tier] * this.infl; }
  fxCash(v) { return round(v * this.unit, 50); }
  canChoose(o) { return !(o.fx.cash < 0 && this.s.cash + this.fxCash(o.fx.cash) < 0); }
  applyFx(fx) {
    if (fx.cash) this.addCash(this.fxCash(fx.cash));
    if (fx.fans) this.addFans(Math.max(Math.abs(this.s.fans * fx.fans), fx.fans > 0 ? 30 * (this.s.tier * 4 + 1) : 0) * Math.sign(fx.fans));
    if (fx.muse) this.addMuse(fx.muse);
    if (fx.hype) this.addHype(fx.hype);
    for (const m of this.s.crew) {
      if (fx.energy) m.en = clamp(m.en + fx.energy, 5, 100);
      if (fx.xp) this.gainXp(m, fx.xp);
    }
    if (fx.stat) { const m = this.s.crew[0]; m.st[fx.stat[0]] = Math.min(T.statCap, m.st[fx.stat[0]] + fx.stat[1]); }
  }
  choose(k) {
    const p = this.s.pending;
    if (p?.kind !== 'event') return no('Nothing to decide.');
    const o = EVENTS[p.i].opts[k];
    if (!o) return no('No such choice.');
    if (!this.canChoose(o)) return no('You can’t afford that.');
    this.s.pending = null;
    this.applyFx(o.fx);
    let text = o.result, won = null;
    if (o.risk) { won = this.r() < o.risk[0]; this.applyFx(won ? o.risk[1] : o.risk[2]); text = won ? o.risk[3] : o.risk[4]; }
    this.emit('chose', { text, won });
    return ok({ text, won });
  }

  awards() {
    const span = T.awardsEveryYears * T.ticksPerYear;
    const mine = this.s.songs.filter(x => this.s.tick - x.at <= span).sort((a, b) => b.score - a.score)[0];
    const bar = 80 + Math.min(6, this.years / 9);
    const rival = RIVALS[this.era][this.ri(0, 7)];
    const res = { kind: 'awards', year: this.year, won: 0, cash: 0, song: mine?.id ?? 0, nominated: !!mine && mine.score >= bar - 10, rival: RIVALS[this.era].indexOf(rival) };
    if (mine && mine.score >= bar) {
      res.won = mine.score >= 97 ? 3 : mine.score >= bar + 8 ? 2 : 1;
      res.cash = round(this.unit * 1.5 * res.won, 100);
      mine.award = res.won;
      this.addCash(res.cash); this.addFans(this.s.fans * 0.08 * res.won + 100); this.addHype(20 * res.won);
      this.s.stats.awards += res.won; this.s.stats.legacy += 250 * res.won;
    }
    this.s.pending = res;
    this.emit('awards', res);
  }

  // Rewards granted by the shared scene.
  sceneReward(kind, amt = 1) {
    const st = this.s.stats, fanBase = Math.max(40, Math.sqrt(T.baseSales[this.s.tier]) * 2 + this.s.fans * 0.01);
    let out = {};
    if (kind === 'hyped') { out = { fans: Math.round(fanBase * 0.5) }; this.addHype(3); }
    if (kind === 'hype') { out = { muse: 1 }; st.hypes++; }
    if (kind === 'featured') { out = { cash: round(this.unit * 0.5, 50), fans: Math.round(fanBase * 1.5) }; st.collabs++; st.legacy += 30; }
    if (kind === 'fest') { out = { cash: round(this.unit * (0.6 + amt * 0.12), 50), fans: Math.round(fanBase * (2 + amt * 0.3)), muse: 5 }; st.fests++; st.legacy += 100; }
    if (kind === 'crown') { out = { cash: round(this.unit * 0.5, 50), fans: Math.round(fanBase * 2) }; st.crowns++; st.legacy += 80; }
    if (out.cash) this.addCash(out.cash);
    if (out.fans) this.addFans(out.fans);
    if (out.muse) this.addMuse(out.muse);
    this.emit('reward', { kind, ...out });
    return out;
  }

  get legacy() {
    const st = this.s.stats;
    return Math.min(999999, Math.round(st.legacy + Math.sqrt(this.s.fans) * 2 + this.s.tier * 500 + Math.log10(1 + st.earned) * 100));
  }

  // ------------------------------------------------------------ clock
  pickTrend() {
    const avail = GENRES.map((g, i) => i).filter(i => GENRES[i].year <= this.year && i !== this.s.trend);
    // Favour genres the player owns so trends are actionable.
    const own = avail.filter(i => this.s.genres.includes(i));
    return this.r() < 0.7 && own.length ? this.pick(own) : this.pick(avail);
  }
  advance(dt) {
    // dt in game seconds
    this.sub += dt * T.pulsesPerTick / T.tickSec;
    let n = 0;
    while (this.sub >= 1 && n++ < T.maxCatchUpPulses) { this.sub -= 1; this.pulse(); }
    if (n >= T.maxCatchUpPulses) this.sub = 0;
  }
  get blocked() { return !!this.s.pending || this.s.retired || (this.s.job?.kind === 'rec' && (this.s.job.wait || this.s.job.ready)); }
  pulse() {
    const s = this.s;
    if (this.blocked) return;
    const j = s.job;
    if (s.lab && ++s.lab.t >= s.lab.len) { const l = s.lab; s.lab = null; this.finishResearch(l); }
    if (j) { if (j.kind === 'rec') this.recPulse(j); else this.sideJob(j); }
    this.phase = ((this.phase ?? 0) + 1) % T.pulsesPerTick;
    if (this.phase === 0) this.tick();
  }
  tick() {
    const s = this.s;
    const eraBefore = this.era;
    s.tick = Math.min(MAX_TICK, s.tick + 1);
    this.addCash(-this.upkeep);
    if (s.tick % T.ticksPerYear === 0 && s.catalog) { this.addCash(s.catalog); this.emit('royalties', { cash: s.catalog }); }
    for (const x of s.songs) if (x.live && x.at < s.tick) this.sellTick(x);
    if (!s.job || s.job.kind !== 'rec') this.addHype(-T.hypeDecayPerTick * 0.5);
    const kind = s.job?.kind;
    for (const m of s.crew) {
      if (m.away) {
        if (--m.away === 0) { m.st[m.awayStat] = Math.min(T.statCap, m.st[m.awayStat] + T.trainGain); m.en = Math.max(m.en, 80); this.emit('trained', { i: s.crew.indexOf(m), stat: m.awayStat }); }
        continue;
      }
      const drain = T.energyDrainPerTick * (TRAITS[m.trait].drain ?? 1) * (this.has('coffee') ? 0.7 : 1);
      if (kind === 'rec' || kind === 'gig' || kind === 'tour') { m.en -= drain * (kind === 'tour' ? 1.3 : 1); this.gainXp(m, T.xpPerTick * 0.5); }
      else m.en += kind === 'rest' ? T.energyRestPerTick : T.energyIdlePerTick;
      m.en = clamp(m.en, 0, 100);
    }
    if (kind !== 'rec') { this.idleMuse = (this.idleMuse ?? 0) + 0.34; if (this.idleMuse >= 1) { this.idleMuse--; this.addMuse(1); } }

    if (s.tick >= s.trendAt) { s.trend = this.pickTrend(); s.trendAt = s.tick + T.trendEveryTicks; this.emit('trend', { g: s.trend }); }
    while (s.news < NEWS.length && NEWS[s.news][0] <= this.year) { const n = NEWS[s.news++]; if (n[0] > T.startYear) this.emit('news', { year: n[0], title: n[1], text: n[2] }); }
    if (this.era !== eraBefore) this.emit('era', { era: this.era });
    FORMATS.forEach((f, i) => { if (i !== D.OWN_FORMAT && s.tick === (f.life[0] - T.startYear) * T.ticksPerYear && f.life[0] > T.startYear) this.emit('format', { i }); });

    if (s.offer && s.tick > s.offer.until) this.declineDeal();
    if (s.deal && s.tick > s.deal.until) { const pen = Math.round(s.deal.adv * 0.5); this.addCash(-pen); this.emit('dealFail', { pen, label: s.deal.label }); s.deal = null; s.offerAt = s.tick + T.dealEveryTicks; }

    if (s.cash < T.debtLimit[s.tier]) return this.bankrupt();
    if (s.tick >= this.endTick && !s.endless) { this.retire(true); return; }
    const span = T.awardsEveryYears * T.ticksPerYear;
    if (s.tick % span === 0) { this.awards(); return; }
    if (this.has('deals') && !s.deal && !s.offer && s.tick >= s.offerAt) { this.makeOffer(); s.offerAt = s.tick + T.dealEveryTicks; }
    if (s.tick >= s.eventAt && !s.pending) {
      s.eventAt = s.tick + this.ri(...T.eventEveryTicks);
      if (s.stats.releases > 0) this.rollEvent();
    }
    this.emit('tick');
  }
  bankrupt() {
    const s = this.s;
    s.pending = { kind: 'debt', n: s.bailouts };
    this.emit('debt');
  }
  rescue() {
    const s = this.s;
    if (s.pending?.kind !== 'debt') return no('The books are fine.');
    s.pending = null;
    s.cash = T.bailoutCash[s.tier];
    if (s.bailouts > 0) {
      this.addFans(-s.fans * T.comebackFanLoss);
      s.stats.legacy = Math.round(s.stats.legacy * 0.9);
      // A comeback trims the payroll to the cheapest path back.
      for (const m of s.crew) m.pay = round(m.pay * 0.6);
    }
    s.bailouts = Math.min(99, s.bailouts + 1);
    this.emit('rescued');
    return ok();
  }
  dismiss() { if (this.s.pending?.kind === 'awards') this.s.pending = null; }
  retire(complete = false) {
    const s = this.s;
    if (complete) for (const x of s.songs) if (x.live) { const c = Math.round(x.left * x.price); x.sold += x.left; x.rev += c; x.left = 0; x.live = 0; x.pos = 0; this.addCash(c); }
    s.retired = true; s.complete = complete; s.pending = null; s.job = null; this.sparks = []; this.flowLeft = 0;
    this.emit('retired', { complete, legacy: this.legacy });
  }
  keepPlaying() { if (!this.s.complete) return no('This career is closed.'); this.s.retired = false; this.s.endless = true; return ok(); }
}
