import { T } from './tuning.js';
import { rng, clamp, hash } from './rng.js';
import { G, W, H, N, X0, X1, idx, inside, owned, sideOf, flammable, makeMap, lineCells } from './map.js';
import { Fire, S, makeWind } from './fire.js';
import { flood, pathTo, nearestDrivable, refreshCost, moveCost } from './nav.js';
import { CREW, AIRCRAFT, NEIGHBOURS, HR, CAUSES, SUSPECTS, DIFFICULTY, RATINGS, MEDALS, RANKS } from './content.js';

const cx = i => (i % W) + 0.5;
const cy = i => ((i / W) | 0) + 0.5;
const cellAt = (x, y) => idx(clamp(Math.floor(x), 0, W - 1), clamp(Math.floor(y), 0, H - 1));
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
// Name a wind by where it comes from.
export function windName(angle) {
  const from = angle + Math.PI; // screen angle of origin
  const bearing = (Math.atan2(Math.cos(from), -Math.sin(from)) * 180) / Math.PI;
  return COMPASS[((Math.round(bearing / 45) % 8) + 8) % 8];
}
const fromBearing = deg => ((deg + 180 - 90) * Math.PI) / 180; // compass origin -> blow-toward screen angle

export const SEASON = [
  { rating: 0, change: false, arson: false, title: 'First smoke' },
  { rating: 1, change: true, arson: true, title: 'The change' },
  { rating: 2, change: true, arson: false, title: 'Heatwave' },
  { rating: 1, change: true, arson: true, title: 'Second wind' },
  { rating: 3, change: true, arson: true, title: 'The big one' },
];

export function forecastSeason(seed, diff = 1) {
  const r = rng(seed ^ 0xa11ce);
  const d = DIFFICULTY[diff];
  return SEASON.map((s, day) => {
    const origin = r.pick([300, 315, 330, 345, 270, 0]);
    const swing = r.pick([-1, 1]) * r.range(80, 115);
    // Hot northerlies usually swing round to a southerly.
    const after = origin >= 300 || origin === 0 ? r.range(160, 215) : origin + swing;
    const str = 0.45 + s.rating * 0.17 + r.range(0, 0.12);
    const count = Math.max(1, T.ratingIgnitions[s.rating] + d.ign + (day === 3 ? 1 : 0));
    const spots = r.shuffle([0, 1, 2, 3, 4, 5, 6, 7]);
    if (day === 0) spots.sort((a, b) => (a === 7 || a === 5 ? -1 : 0) - (b === 7 || b === 5 ? -1 : 0));
    const ign = [];
    for (let k = 0; k < count + 1; k++) {
      ign.push({
        at: k === 0 ? 3 : 6 + ((k + r.range(-0.2, 0.3)) / count) * (T.lastIgnitionSec - 8),
        spot: spots[k % spots.length], jx: r.range(-2.5, 2.5), jy: r.range(-2, 2), cause: r.int(0, CAUSES.length - 1),
        extra: k === count, // the one a fire ban prevents
      });
    }
    return {
      day, ...s, count,
      wind: { angle: fromBearing(origin), str },
      next: s.change ? { angle: fromBearing(after), str: Math.min(1.15, str + 0.1), at: r.range(30, 42) } : null,
      ign, spots: spots.slice(0, count),
      arsonAt: s.arson ? r.range(14, 24) : -1,
      suspect: (day + (seed % SUSPECTS.length)) % SUSPECTS.length,
      temp: Math.round(27 + s.rating * 5 + r.range(0, 4)),
    };
  });
}

export class Game {
  constructor({ seed = 1, diff = 1, weather } = {}) {
    this.seed = seed >>> 0;
    this.diff = diff;
    this.r = rng(this.seed ^ 0xbeef);
    this.map = makeMap(this.seed);
    this.fire = new Fire(this.map);
    this.homes = this.map.homes.map(h => ({ ...h, hp: 1, lost: false, threat: 0 }));
    this.mine = this.homes.filter(h => h.side < 0);
    this.events = [];
    this.phase = 'prep';
    this.day = 0;
    this.time = 0;
    this.clock = 0;
    this.budget = T.startBudget + DIFFICULTY[diff].budget;
    this.fire.mul = DIFFICULTY[diff].spread;
    this.setWeather(weather ?? this.seed);
    this.score = 0;
    this.stats = { contained: 0, quick: 0, busts: 0, chases: 0, escaped: 0, aid: 0, aidIn: 0, drops: 0, breaks: 0, burns: 0, trails: 0, hr: 0, joint: 0, lost: 0, saved: 0 };
    const pool = this.r.shuffle(CREW.map((_, i) => i));
    this.pool = pool;
    this.crew = [];
    for (let k = 0; k < 5; k++) this.addVol();
    this.tankers = [];
    for (let k = 0; k < T.startTankers; k++) this.addTanker();
    this.crew.slice(0, 3).forEach((v, k) => { this.tankers[k].vol = v.uid; });
    this.fleet = [];
    this.dozer = { x: this.map.shed.x, y: this.map.shed.y, queue: [], path: null, face: 0 };
    this.incidents = [];
    this.embers = [];
    this.undo = [];
    this.cuts = []; // drawn centrelines of fire breaks, for rendering only
    this.hrDeck = this.r.shuffle(HR.map((_, i) => i));
    this.hr = null;
    this.sizzled = false;
    this.barbied = false;
    this.ban = false;
    this.alert = null;
    this.report = null;
    this.ledger = [];
    const nb = this.r.shuffle([0, 1, 2, 3]);
    this.sides = [0, 1].map(k => this.makeSide(k, nb[k]));
    this.home = cellAt(this.map.shed.x, this.map.shed.y + 1.5);
    if (moveCost(this.map, this.home) === Infinity) this.home = nearestDrivable(this.map, this.map.shed.x, this.map.shed.y);
    this.water = this.findWater();
    this.enterPrep();
  }

  // ---------- setup ----------
  setWeather(seed) {
    this.weatherSeed = seed >>> 0;
    this.season = forecastSeason(this.weatherSeed, this.diff);
    this.applyWind(this.season[this.day].wind);
    this.fire.rating = this.season[this.day].rating;
  }
  get plan() { return this.season[Math.min(this.day, T.days - 1)]; }
  applyWind(w) { this.fire.setWind(makeWind(w.angle, w.str)); }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  makeSide(k, n) {
    const nb = NEIGHBOURS[n];
    return { k, n, live: false, name: nb.name, boss: nb.boss, color: nb.color, hello: nb.hello, cool: 0, ask: 0, aiNext: 0, crossCool: 0, status: '', homesPct: 100, sent: 0, remote: null, joint: null };
  }
  addVol() {
    const c = this.pool.find(i => !this.crew.some(v => v.c === i));
    if (c === undefined) return null;
    this.pool.splice(this.pool.indexOf(c), 1);
    this.pool.push(c);
    const v = { uid: (this.uid = (this.uid || 0) + 1), c, morale: 65, fatigue: 10, shifts: 0, off: false, quit: false };
    this.crew.push(v);
    return v;
  }
  addTanker(extra = {}) {
    const k = this.tankers.length;
    const t = { id: k, vol: 0, x: this.map.shed.x + (k - 1) * 1.3, y: this.map.shed.y + 1.6, face: 0, state: 'idle', path: [], goal: null, water: 1, spray: [], wait: 0, away: 0, guest: null, repath: 0, ...extra };
    this.tankers.push(t);
    return t;
  }
  findWater() {
    const pts = [{ x: this.map.shed.x, y: this.map.shed.y + 1.9, cell: this.home }];
    const f = flood(this.map, this.home);
    for (const t of this.map.towns.slice(1)) {
      const c = nearestDrivable(this.map, t.x, t.y);
      if (c >= 0 && f.dist[c] < Infinity) pts.push({ x: cx(c), y: cy(c), cell: c, town: t.id });
    }
    return pts;
  }

  vol(uid) { return this.crew.find(v => v.uid === uid); }
  info(v) { return CREW[v.c]; }
  get active() { return this.crew.filter(v => !v.quit); }
  rostered(v) { return this.tankers.some(t => !t.guest && t.vol === v.uid); }
  available(v) { return !v.quit && !v.off && v.fatigue < T.exhausted; }
  get avgMorale() { const a = this.active; return a.length ? a.reduce((s, v) => s + v.morale, 0) / a.length : 0; }

  skill(t) {
    if (t.guest) return { spray: 1.1, speed: 1.1, reach: 1, tank: 1, refill: 1, tire: 0 };
    const v = this.vol(t.vol);
    if (!v) return { spray: 1, speed: 1, reach: 1, tank: 1, refill: 1, tire: 1 };
    const tr = CREW[v.c].trait;
    let base = 0.75 + (v.morale / 100) * 0.45;
    if (v.fatigue > 50) base *= 1 - ((v.fatigue - 50) / 50) * 0.35;
    if (tr === 'rookie') base *= 0.9 + Math.min(5, v.shifts) * 0.08;
    return {
      spray: base * (tr === 'old' ? 1.25 : 1),
      speed: (tr === 'lead' ? 1.3 : tr === 'dozer' ? 1.1 : 1) * (0.9 + base * 0.1),
      reach: tr === 'reach' ? 1.25 : 1,
      tank: tr === 'thirsty' ? 1.5 : 1,
      refill: tr === 'dozer' ? 2 : 1,
      tire: tr === 'calm' ? 0.6 : 1,
    };
  }

  // ---------- money ----------
  canPay(n) { return this.budget >= n; }
  pay(n) {
    if (n > this.budget) return false;
    this.budget -= n;
    return true;
  }
  earn(n) { this.budget = clamp(Math.round(this.budget + n), 0, T.maxBudget); }
  no(why) { this.emit('refuse', { why }); return { ok: false, why }; }

  // ---------- planning ----------
  enterPrep() {
    this.phase = 'prep';
    this.time = 0;
    this.undo = [];
    this.sizzled = this.barbied = false;
    this.fire.rating = this.plan.rating;
    this.applyWind(this.plan.wind);
    this.ban = this.plan.rating >= 2;
    this.autoRoster();
    this.hr = this.drawHR();
    for (const t of this.tankers) this.park(t);
  }
  park(t) {
    const k = t.id;
    Object.assign(t, { x: this.map.shed.x - 1.6 + (k % 4) * 1.25, y: this.map.shed.y + 1.9, face: Math.PI / 2, state: 'idle', path: [], goal: null, water: 1, spray: [], wait: 0, away: 0, post: false });
  }
  autoRoster() {
    for (const t of this.tankers) {
      const v = this.vol(t.vol);
      if (!v || !this.available(v)) t.vol = 0;
    }
    for (const t of this.tankers) {
      if (t.vol) continue;
      const free = this.crew.filter(v => this.available(v) && !this.rostered(v)).sort((a, b) => a.fatigue - b.fatigue);
      if (free[0]) t.vol = free[0].uid;
    }
  }
  // Cycle a volunteer on or off shift.
  toggleRoster(uid) {
    if (this.phase !== 'prep') return this.no('Rosters change between shifts.');
    const v = this.vol(uid);
    if (!v) return this.no('Nobody by that name.');
    const on = this.tankers.find(t => t.vol === uid);
    if (on) { on.vol = 0; this.emit('roster', { uid, on: false }); return { ok: true }; }
    if (v.off) return this.no(`${this.info(v).call} has the day off.`);
    if (v.fatigue >= T.exhausted) return this.no(`${this.info(v).call} is cooked. Let them rest.`);
    let t = this.tankers.find(t => !t.vol);
    if (!t) {
      t = [...this.tankers].sort((a, b) => this.vol(b.vol).fatigue - this.vol(a.vol).fatigue)[0];
    }
    t.vol = uid;
    this.emit('roster', { uid, on: true });
    return { ok: true };
  }

  snapshot(label) {
    this.undo.push({ label, budget: this.budget, ground: this.map.ground.slice(), reduced: this.fire.reduced.slice(), fuel: this.fire.fuel.slice(),
      conds: this.map.trails.map(t => t.cond), fat: this.crew.map(v => v.fatigue), stats: { ...this.stats }, cuts: this.cuts.length });
    if (this.undo.length > 30) this.undo.shift();
  }
  undoLast() {
    if (this.phase !== 'prep' || !this.undo.length) return this.no('Nothing to undo.');
    const u = this.undo.pop();
    this.budget = u.budget;
    this.map.ground.set(u.ground);
    this.fire.reduced.set(u.reduced);
    this.fire.fuel.set(u.fuel);
    this.map.trails.forEach((t, i) => { t.cond = u.conds[i]; });
    this.crew.forEach((v, i) => { if (u.fat[i] !== undefined) v.fatigue = u.fat[i]; });
    this.stats = u.stats;
    this.cuts.length = u.cuts;
    refreshCost(this.map);
    this.fire.version++;
    this.emit('undo', { label: u.label });
    this.emit('ground');
    return { ok: true };
  }

  breakable(i) {
    const g = this.map.ground[i];
    return owned(i % W, (i / W) | 0) && (g === G.GRASS || g === G.SCRUB || g === G.FOREST) && this.fire.state[i] !== S.BURN;
  }
  planBreak(pts) {
    const seen = new Set();
    const cells = lineCells(pts).filter(i => !seen.has(i) && seen.add(i) && this.breakable(i) && !this.dozer.queue.includes(i));
    const each = this.phase === 'prep' ? T.breakCost : T.dozerCost;
    return { cells, cost: cells.length * each, each };
  }
  cutBreak(pts) {
    if (this.phase !== 'prep' && this.phase !== 'fire') return this.no('Not now.');
    const { cells, cost } = this.planBreak(pts);
    if (!cells.length) return this.no('Nothing to clear there. Drag across grass or bush in your shire.');
    if (!this.canPay(cost)) return this.no(`That break costs $${cost.toLocaleString()}. The coffers are lighter than that.`);
    if (this.phase === 'prep') {
      this.snapshot('fire break');
      this.pay(cost);
      for (const i of cells) this.clearCell(i);
      this.recordCut(pts);
      this.stats.breaks += cells.length;
      refreshCost(this.map);
      this.emit('ground');
      this.emit('cut', { cells, cost });
    } else {
      this.pay(cost);
      this.dozer.queue.push(...cells);
      this.recordCut(pts);
      this.emit('dozer', { cells, cost });
    }
    return { ok: true, cells, cost };
  }
  recordCut(pts) {
    // Resample so the renderer can reveal the line as cells are cleared.
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[Math.max(0, i - 1)], [bx, by] = pts[i];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 2));
      for (let k = i ? 1 : n; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
    }
    this.cuts.push(out);
  }
  clearCell(i) {
    this.map.ground[i] = G.BREAK;
    this.fire.reduced[i] = 0;
    this.fire.state[i] = S.CLEAR;
    this.fire.heat[i] = 0;
    this.fire.scar[i] = 0;
    this.fire.version++;
  }

  trailAt(x, y, r = 2.5) {
    let best = null, bd = r;
    for (const t of this.map.trails) for (const i of t.cells) {
      const d = Math.hypot(cx(i) - x, cy(i) - y);
      if (d < bd) { bd = d; best = t; }
    }
    return best;
  }
  trailPrice(t) { return t.cond >= 2 ? 0 : Math.round((T.trailCost * (2 - t.cond) * (0.6 + t.cells.length / 50)) / 50) * 50; }
  gradeTrail(id) {
    const t = this.map.trails[id];
    if (!t) return this.no('Pick a fire trail.');
    if (this.phase !== 'prep') return this.no('Graders only work between shifts.');
    if (t.cond >= 2) return this.no(`${t.name} is already smooth as a billiard table.`);
    const cost = this.trailPrice(t);
    if (!this.canPay(cost)) return this.no(`Grading ${t.name} costs $${cost.toLocaleString()}.`);
    this.snapshot('trail grading');
    this.pay(cost);
    t.cond = 2;
    this.stats.trails++;
    refreshCost(this.map);
    this.emit('ground');
    this.emit('graded', { id, cost });
    return { ok: true, cost };
  }

  get burnRisk() {
    // Index 0 is the off-season; later windows depend on the coming day.
    if (this.day === 0) return T.escapeChance[0];
    return T.escapeChance[this.plan.rating + 1];
  }
  planBurn(x, y) {
    const cells = [];
    const R = T.burnRadiusCells;
    for (let j = Math.floor(y - R); j <= y + R; j++) for (let i = Math.floor(x - R); i <= x + R; i++) {
      if (!owned(i, j)) continue;
      const wob = R * (0.85 + hash(i, j, 5) * 0.3);
      if (Math.hypot(i + 0.5 - x, j + 0.5 - y) > wob) continue;
      const c = idx(i, j), g = this.map.ground[c];
      if ((g === G.GRASS || g === G.SCRUB || g === G.FOREST) && !this.fire.reduced[c]) cells.push(c);
    }
    return { cells, cost: cells.length * T.burnCost, fatigue: cells.length * T.fatiguePerBurn, risk: this.burnRisk };
  }
  burnCrew() { return this.active.filter(v => !v.off && v.fatigue < T.exhausted); }
  hazardBurn(x, y) {
    if (this.phase !== 'prep') return this.no('Hazard reduction happens between shifts.');
    if (this.burnRisk >= 1) return this.no('No permits on a day like this. Hazard reduction is off.');
    const p = this.planBurn(x, y);
    if (p.cells.length < 4) return this.no('Pick unburnt bush or grass in your shire.');
    const crew = this.burnCrew();
    if (!crew.length) return this.no('Nobody has the legs for a burn today.');
    if (!this.canPay(p.cost)) return this.no(`That burn costs $${p.cost}.`);
    this.snapshot('hazard burn');
    this.pay(p.cost);
    for (const c of p.cells) { this.fire.reduced[c] = 1; this.fire.fuel[c] = Math.min(this.fire.fuel[c], 0.8); }
    for (const v of crew) v.fatigue = clamp(v.fatigue + (p.fatigue * 3) / crew.length, 0, 100);
    this.stats.burns++;
    let escaped = false;
    // Bad-luck protection: never two escapes in a row.
    if (!this.lastEscape && this.r() < p.risk) {
      escaped = true;
      this.undo = [];
      const bill = Math.min(this.budget, T.escapeCost);
      this.budget -= bill;
      for (const v of crew) { v.fatigue = clamp(v.fatigue + 8, 0, 100); v.morale = clamp(v.morale - 3, 0, 100); }
    }
    this.lastEscape = escaped;
    this.fire.version++;
    this.emit('ground');
    this.emit('burnoff', { cells: p.cells, cost: p.cost, x, y, escaped });
    return { ok: true, ...p, escaped };
  }

  leasePrice(kind) { return Math.round((AIRCRAFT[kind].cost * (this.day > 0 ? T.lateLeaseMul : 1)) / 50) * 50; }
  lease(kind) {
    if (this.phase !== 'prep') return this.no('Leases are signed between shifts.');
    if (!AIRCRAFT[kind]) return this.no('Unknown aircraft.');
    if (this.fleet.length >= T.maxAircraft) return this.no('The airstrip only fits three aircraft.');
    const cost = this.leasePrice(kind);
    if (!this.pay(cost)) return this.no(`Leasing the ${AIRCRAFT[kind].name} costs $${cost.toLocaleString()}.`);
    this.undo = [];
    const n = this.fleet.filter(a => a.kind === kind).length;
    const a = this.makeCraft(kind, n);
    a.paid = cost; a.day = this.day;
    this.fleet.push(a);
    this.emit('lease', { kind, cost });
    return { ok: true };
  }
  makeCraft(kind, n = 0) {
    const k = this.fleet.length;
    return { id: (this.aid = (this.aid || 0) + 1), kind, name: AIRCRAFT[kind].call + (n ? ` ${n + 1}` : ''), state: 'ready', t: 0, x: this.map.airfield.x - 2 + k * 2, y: this.map.airfield.y, face: 0, alt: 0, target: null };
  }
  cancelLease(id) {
    const a = this.fleet.find(a => a.id === id);
    if (!a || this.phase !== 'prep' || a.day !== this.day) return this.no('That contract is locked in.');
    this.fleet.splice(this.fleet.indexOf(a), 1);
    this.earn(a.paid);
    this.emit('lease', { kind: a.kind, cost: -a.paid });
    return { ok: true };
  }
  buyTanker() {
    if (this.phase !== 'prep') return this.no('Between shifts only.');
    if (this.tankers.length >= T.maxTankers) return this.no('The shed is full.');
    if (!this.pay(T.tankerCost)) return this.no(`A new tanker costs $${T.tankerCost.toLocaleString()}.`);
    this.undo = [];
    this.park(this.addTanker());
    this.autoRoster();
    this.emit('buy');
    return { ok: true };
  }
  recruit() {
    if (this.phase !== 'prep') return this.no('Between shifts only.');
    if (this.active.length >= 7) return this.no('No more lockers in the shed.');
    if (!this.pay(T.recruitCost)) return this.no(`A recruitment drive costs $${T.recruitCost}.`);
    this.undo = [];
    this.crew = this.crew.filter(v => !v.quit);
    const v = this.addVol();
    this.autoRoster();
    this.emit('recruit', { uid: v.uid });
    return { ok: true };
  }
  sizzle() {
    if (this.phase !== 'prep') return this.no('Between shifts only.');
    if (this.sizzled) return this.no('The town has eaten all the snags it can stand today.');
    const crew = this.burnCrew();
    if (!crew.length) return this.no('Nobody left to flip snags.');
    this.undo = [];
    this.sizzled = true;
    for (const v of crew) v.fatigue = clamp(v.fatigue + T.fatigueSizzle, 0, 100);
    this.earn(T.sizzleCash);
    this.autoRoster();
    this.emit('sizzle', { cash: T.sizzleCash });
    return { ok: true };
  }
  barbie() {
    if (this.phase !== 'prep') return this.no('Between shifts only.');
    if (this.barbied) return this.no('They\u2019re still full from the last barbie.');
    if (!this.pay(T.barbieCost)) return this.no(`A barbie costs $${T.barbieCost}.`);
    this.undo = [];
    this.barbied = true;
    for (const v of this.active) { v.morale = clamp(v.morale + T.barbieMorale, 0, 100); v.fatigue = clamp(v.fatigue - 8, 0, 100); }
    this.emit('barbie');
    return { ok: true };
  }
  setBan(on) {
    if (this.phase !== 'prep') return this.no('Bans are declared in the morning.');
    if (this.plan.rating >= 2 && !on) return this.no(`A Total Fire Ban is mandatory on ${RATINGS[this.plan.rating].name} days.`);
    this.ban = !!on;
    this.emit('ban', { on: this.ban });
    return { ok: true };
  }

  // ---------- HR ----------
  drawHR() {
    const a = this.active;
    if (a.length < 2) return null;
    if (!this.hrDeck.length) this.hrDeck = this.r.shuffle(HR.map((_, i) => i));
    let n = this.hrDeck.pop();
    if (HR[n].opts.some(o => o.fx.recruit) && a.length >= 7) n = this.hrDeck.pop() ?? 0;
    const order = this.r.shuffle(a);
    if (HR[n].title === 'Long Service') order.sort((p, q) => q.fatigue - p.fatigue);
    return { n, a: order[0].uid, b: order[1].uid };
  }
  hrText(s, inc = this.hr) {
    const a = this.vol(inc.a), b = this.vol(inc.b);
    return s.replaceAll('{a}', a ? this.info(a).call : 'Someone').replaceAll('{b}', b ? this.info(b).call : 'someone');
  }
  resolveHR(k) {
    const inc = this.hr;
    if (!inc) return this.no('The inbox is empty. Enjoy it.');
    const o = HR[inc.n].opts[k];
    if (!o) return this.no('Pick an option.');
    const fx = o.fx;
    if (fx.$ < 0 && !this.canPay(-fx.$)) return this.no('Can\u2019t afford that one.');
    const a = this.vol(inc.a), b = this.vol(inc.b);
    const bump = (v, key, d) => { if (v && d) v[key] = clamp(v[key] + d, 0, 100); };
    bump(a, 'morale', fx.m); bump(b, 'morale', fx.o); bump(a, 'fatigue', fx.f); bump(b, 'fatigue', fx.fo);
    for (const v of this.active) { bump(v, 'morale', fx.all); bump(v, 'fatigue', fx.fa); }
    if (fx.$) this.earn(fx.$);
    if (fx.off && a) a.off = true;
    if (fx.pts) this.addScore(fx.pts);
    if (fx.trail) {
      const t = [...this.map.trails].sort((p, q) => p.cond - q.cond)[0];
      if (t.cond < 2) { t.cond = 2; refreshCost(this.map); this.emit('ground'); }
    }
    const text = this.hrText(o.r);
    if (fx.recruit) { this.crew = this.crew.filter(v => !v.quit); this.addVol(); }
    this.hr = null;
    this.undo = [];
    this.stats.hr++;
    this.autoRoster();
    this.emit('hr', { text, fx });
    return { ok: true, text, fx };
  }

  addScore(n, x, y, label) {
    n = Math.round(n);
    this.score = clamp(this.score + n, 0, T.maxScore);
    if (this.today) this.today.score += n;
    if (x !== undefined) this.emit('points', { n, x, y, label });
  }

  // ---------- the fire day ----------
  startDay() {
    if (this.phase !== 'prep') return this.no('Already on shift.');
    if (this.hr) return this.no('Sort out the HR business first.');
    this.autoRosterIfEmpty();
    if (!this.tankers.some(t => t.vol)) return this.no('Roster at least one crew leader.');
    const p = this.plan;
    this.phase = 'fire';
    this.time = 0;
    this.undo = [];
    this.changed = false;
    this.warned = false;
    this.fire.rating = p.rating;
    this.applyWind(p.wind);
    this.queue = p.ign.filter(g => !(g.extra && (this.ban || p.rating === 0))).map(g => ({ ...g })).sort((a, b) => a.at - b.at);
    if (this.ban && p.rating < 2) this.budget -= Math.min(this.budget, T.banTourismCost);
    this.incidents = [];
    this.embers = [];
    this.emberClock = T.emberEverySec;
    this.today = { score: 0, lost: 0, contained: 0, quick: 0 };
    this.alert = null;
    this.arsonDone = !p.arson;
    this.clearT = 0;
    this.overtime = false;
    this.askT = this.askCool = 0; this.reply = null;
    for (const t of this.tankers) { this.park(t); t.state = t.vol ? 'idle' : 'off'; }
    for (const a of this.fleet) this.homeCraft(a, true);
    for (const s of this.sides) {
      s.cool = 0; s.ask = 0; s.crossCool = 8; s.joint = null; s.crossed = 0;
      s.aiNext = this.r.range(12, 30) + s.k * 12;
      s.aiHelp = this.r.range(25, 45);
      s.asked = false;
    }
    this.emit('dayStart', { day: this.day });
    return { ok: true };
  }
  autoRosterIfEmpty() {
    if (this.tankers.some(t => t.vol)) return;
    this.autoRoster();
    if (this.tankers.some(t => t.vol)) return;
    // Never strand the brigade: the least wrecked volunteer pulls on their boots.
    const v = [...this.active].sort((a, b) => a.fatigue - b.fatigue)[0] || this.addVol();
    v.off = false;
    this.tankers[0].vol = v.uid;
  }

  findFuel(x, y, rMax = 6, mineOnly = true) {
    let best = -1, bd = Infinity;
    for (let j = -rMax; j <= rMax; j++) for (let i = -rMax; i <= rMax; i++) {
      const X = Math.floor(x) + i, Y = Math.floor(y) + j;
      if (!inside(X, Y) || (mineOnly && !owned(X, Y))) continue;
      const c = idx(X, Y);
      if (!this.fire.canBurn(c) || this.map.ground[c] === G.TOWN || this.map.ground[c] === G.TRAIL) continue;
      const d = Math.hypot(i, j) + (this.fire.reduced[c] ? 3 : 0);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
  startFire(x, y, cause, kind = 'wild', size = 1) {
    const c = this.findFuel(x, y, 6, kind !== 'border' && kind !== 'ai');
    if (c < 0) return null;
    const inc = { id: this.incidents.length, x: cx(c), y: cy(c), cause, kind, t0: this.time, alive: 0, peak: 0, done: false, mx: cx(c), my: cy(c), fought: false };
    this.incidents.push(inc);
    this.fire.ignite(c, inc.id);
    const X = c % W, Y = (c / W) | 0;
    const R = Math.ceil(size);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      if (Math.hypot(i, j) <= size + 0.01 && inside(X + i, Y + j)) this.fire.ignite(idx(X + i, Y + j), inc.id);
    }
    inc.alive = inc.peak = this.fire.count(i => this.fire.owner[i] === inc.id);
    this.emit('ignite', { inc });
    return inc;
  }

  movers() { return [...this.tankers, ...this.fleet, ...(this.visitors || []), this.dozer]; }
  step(dt = T.stepSec) {
    this.clock += dt;
    if (this.phase !== 'fire') return;
    for (const m of this.movers()) { m.px = m.x; m.py = m.y; m.pf = m.face; }
    this.time += dt;
    const p = this.plan;

    if (p.next && !this.changed) {
      if (!this.warned && this.time >= p.next.at - 10) { this.warned = true; this.emit('windWarn', { next: p.next }); }
      if (this.time >= p.next.at) { this.changed = true; this.applyWind(p.next); this.emit('windChange', { next: p.next }); }
    }
    while (this.queue.length && this.queue[0].at <= this.time) {
      const g = this.queue.shift();
      const h = this.map.hotspots[g.spot];
      this.startFire(h.x + g.jx, h.y + g.jy, CAUSES[g.cause], 'wild', p.rating >= 3 ? 2.5 : p.rating >= 1 ? 2 : 1.5);
    }
    if (!this.arsonDone && this.time >= p.arsonAt) {
      this.arsonDone = true;
      const h = this.map.hotspots[p.spots[p.spots.length - 1] === 7 ? 1 : (p.suspect + this.day) % 8];
      this.alert = { suspect: p.suspect, t: T.alertSec, x: h.x, y: h.y, place: h.name, stars: 1 + Math.min(2, this.stats.chases) };
      this.emit('alert', { alert: this.alert });
    }
    if (this.alert && !this.alert.active) {
      this.alert.t -= dt;
      if (this.alert.t <= 0) this.endChase({ caught: false, skipped: true });
    }

    this.fire.step(dt);
    this.stepEmbers(dt);
    for (const t of this.tankers) this.stepTanker(t, dt);
    for (const a of this.fleet) this.stepCraft(a, dt);
    if (this.visitors) { for (const a of this.visitors) this.stepCraft(a, dt); this.visitors = this.visitors.filter(a => !a.gone); }
    this.stepDozer(dt);
    this.stepHomes(dt);
    if (this.phase !== 'fire') return;
    this.stepSides(dt);
    this.stepIncidents();
    this.tankers = this.tankers.filter(t => !t.gone);

    // End of shift.
    const pending = this.queue.length || !this.arsonDone || this.alert;
    const live = this.liveIncidents().length;
    if (!pending && !live && this.time > 10) {
      this.clearT += dt;
      if (this.clearT >= T.allClearGraceSec) return this.endDay(true);
    } else this.clearT = 0;
    if (this.time >= T.daySec) {
      if (!live && !this.alert) return this.endDay(true);
      if (!this.overtime) { this.overtime = true; this.emit('overtime'); }
      if (this.time >= T.daySec + T.overtimeSec && !this.alert?.active) return this.endDay(false);
    }
  }

  liveIncidents() { return this.incidents.filter(i => !i.done && i.mine > 0); }

  stepIncidents() {
    for (const inc of this.incidents) { inc.alive = 0; inc.mine = 0; inc.sx = 0; inc.sy = 0; }
    const f = this.fire;
    for (const i of f.burning) {
      if (f.state[i] !== S.BURN) continue;
      let inc = this.incidents[f.owner[i]];
      if (!inc) continue;
      const x = i % W;
      if (inc.done && x >= X0 && x < X1) {
        // A written-off fire creeping back over the border becomes a new job.
        let heir = this.incidents[inc.heir];
        if (!heir || heir.done) {
          heir = { id: this.incidents.length, x: cx(i), y: cy(i), cause: inc.cause, kind: 'ai', t0: this.time, alive: 0, mine: 0, sx: 0, sy: 0, peak: 0, done: false, mx: cx(i), my: cy(i), fought: false, minor: true };
          inc.heir = heir.id;
          this.incidents.push(heir);
        }
        f.owner[i] = heir.id;
        inc = heir;
      }
      inc.alive++;
      if (x >= X0 && x < X1) { inc.mine++; inc.sx += cx(i); inc.sy += cy(i); }
    }
    for (const inc of this.incidents) {
      if (inc.done) continue;
      if (inc.mine) {
        inc.mx = inc.sx / inc.mine; inc.my = inc.sy / inc.mine;
        inc.peak = Math.max(inc.peak, inc.mine);
        if (!inc.seen) { inc.seen = true; if (inc.kind === 'ai') { inc.t0 = this.time; this.emit('crossed', { inc }); } }
      } else if (inc.seen) {
        inc.done = true;
        if (inc.fought && !inc.minor) {
          const quick = this.time - inc.t0 <= T.quickSec;
          this.stats.contained++; this.today.contained++;
          if (quick) { this.stats.quick++; this.today.quick++; }
          this.addScore(T.ptsContained + (quick ? T.ptsQuick : 0), inc.mx, inc.my, quick ? 'Quick knockdown!' : 'Contained');
          for (const t of this.tankers) { const v = this.vol(t.vol); if (v && !t.guest) v.morale = clamp(v.morale + 1, 0, 100); }
          this.emit('contained', { inc, quick });
        } else this.emit('burntOut', { inc });
      } else if (inc.alive === 0) inc.done = true;
    }
  }

  stepEmbers(dt) {
    const f = this.fire;
    for (const e of this.embers) {
      e.t += dt;
      if (e.t >= T.emberFlightSec && !e.done) {
        e.done = true;
        const inc = this.incidents[e.owner];
        if (inc && !inc.done && f.ignite(e.to, e.owner)) this.emit('spot', { x: cx(e.to), y: cy(e.to) });
      }
    }
    this.embers = this.embers.filter(e => !e.done);
    const rate = T.ratingEmbers[f.rating];
    if (!rate) return;
    this.emberClock -= dt * rate;
    if (this.emberClock > 0) return;
    this.emberClock = T.emberEverySec * this.r.range(0.7, 1.3);
    const src = f.burning.filter(i => f.state[i] === S.BURN && f.power[i] > 1.2 && owned(i % W, 0));
    if (src.length < 6) return;
    const i = this.r.pick(src);
    const d = this.r.range(T.emberMinCells, T.emberMaxCells);
    const x = cx(i) + f.wind.x * d + this.r.range(-1, 1), y = cy(i) + f.wind.y * d + this.r.range(-1, 1);
    if (!owned(Math.floor(x), Math.floor(y))) return;
    const to = cellAt(x, y);
    // Embers need heavy fuel to take hold, so cleared and treated ground stays safe.
    if (f.canBurn(to) && !f.reduced[to] && this.map.ground[to] !== G.TOWN && this.map.ground[to] !== G.TRAIL) this.embers.push({ x0: cx(i), y0: cy(i), x1: cx(to), y1: cy(to), to, t: 0, owner: f.owner[i] });
  }

  // ---------- tankers ----------
  nearestBurn(x, y, r, filter) {
    const f = this.fire;
    let best = -1, bd = r;
    for (const i of f.burning) {
      if (f.state[i] !== S.BURN) continue;
      const d = Math.hypot(cx(i) - x, cy(i) - y);
      if (d < bd && (!filter || filter(i))) { bd = d; best = i; }
    }
    return best;
  }
  fieldFor(t) {
    let c = cellAt(t.x, t.y);
    if (moveCost(this.map, c) === Infinity) c = nearestDrivable(this.map, t.x, t.y, 8);
    return flood(this.map, c < 0 ? this.home : c);
  }
  // Best place to park to work on (x, y).
  findPost(field, x, y, reach) {
    let best = -1, bs = Infinity, near = -1, nd = Infinity;
    const R = Math.ceil(reach);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const X = Math.floor(x) + i, Y = Math.floor(y) + j;
      if (!inside(X, Y)) continue;
      const c = idx(X, Y), d = field.dist[c];
      if (d === Infinity) continue;
      const off = Math.hypot(X + 0.5 - x, Y + 0.5 - y);
      if (off > reach * 0.8) continue;
      const s = d + off * 3 + (this.fire.state[c] === S.BURN ? 12 : 0);
      if (s < bs) { bs = s; best = c; }
    }
    if (best >= 0) return { cell: best, ok: true, cost: field.dist[best] };
    for (let c = 0; c < N; c++) {
      if (field.dist[c] === Infinity) continue;
      const off = Math.hypot(cx(c) - x, cy(c) - y);
      if (off < nd) { nd = off; near = c; }
    }
    return { cell: near, ok: false, cost: field.dist[near], gap: nd };
  }
  usable(t) { return t.state !== 'off' && t.state !== 'away'; }

  dispatch(x, y, pick = -1) {
    if (this.phase !== 'fire') return this.no('Crews roll once the shift starts.');
    if (T.feel.snap) {
      const b = this.nearestBurn(x, y, T.snapCells);
      if (b >= 0) { x = cx(b); y = cy(b); }
    }
    let cands = this.tankers.filter(t => this.usable(t));
    if (pick >= 0) cands = cands.filter(t => t.id === pick);
    if (!cands.length) return this.no('No crews available.');
    let best = null;
    for (const t of cands) {
      const field = this.fieldFor(t);
      const post = this.findPost(field, x, y, T.hoseCells * this.skill(t).reach);
      if (post.cell < 0) continue;
      const busy = t.state === 'idle' || t.state === 'return' ? 0 : (t.state === 'work' && !t.spray.length) ? 2 : 25;
      const dry = t.state === 'refill' || t.state === 'toWater' ? 30 : 0;
      const s = post.cost + busy + dry + (post.ok ? 0 : 1000 + post.gap * 10);
      if (!best || s < best.s) best = { t, field, post, s };
    }
    if (!best) return this.no('No way to drive there.');
    const { t, field, post } = best;
    t.goal = { x, y };
    t.anchor = { x, y };
    // Sent to a property with nothing burning nearby: stand guard there.
    t.post = this.nearestBurn(x, y, T.snapCells) < 0 && this.homes.some(h => !h.lost && Math.hypot(h.x - x, h.y - y) < 4);
    if ((t.state === 'refill' || t.state === 'toWater') && t.water < 0.3) {
      this.emit('queued', { t, x, y });
      return { ok: true, t, queued: true };
    }
    this.drive(t, field, post.cell, 'drive');
    t.wait = t.state === 'drive' && Math.hypot(t.x - this.map.shed.x, t.y - this.map.shed.y) < 4 ? T.turnoutSec * 0.5 : 0;
    this.emit('dispatch', { t, x, y, ok: post.ok, post: t.post });
    return { ok: true, t, reach: post.ok };
  }
  drive(t, field, cell, state) {
    t.path = pathTo(field, cell) || [];
    t.state = state;
    t.spray = [];
    t.repath = 1.5;
  }
  goHome(t) {
    if (t.guest) { t.gone = true; this.emit('aidLeft', { t }); return; }
    this.drive(t, this.fieldFor(t), this.home, 'return');
  }
  moveAlong(t, dt, mul = 1) {
    let budget = T.tankerCellsPerSec * mul * dt;
    while (budget > 0 && t.path.length) {
      const c = t.path[0];
      const tx = cx(c), ty = cy(c);
      const cost = moveCost(this.map, c);
      const k = cost === Infinity ? 3 : cost;
      const d = Math.hypot(tx - t.x, ty - t.y);
      if (d > 0.01) t.face = Math.atan2(ty - t.y, tx - t.x);
      const can = budget / k;
      if (d <= can) { t.x = tx; t.y = ty; t.path.shift(); budget -= d * k; }
      else { t.x += ((tx - t.x) / d) * can; t.y += ((ty - t.y) / d) * can; budget = 0; }
    }
    return !t.path.length;
  }
  stepTanker(t, dt) {
    if (t.state === 'off') return;
    if (t.state === 'away') {
      t.away -= dt;
      if (t.away <= 0) { this.park(t); t.state = 'idle'; this.emit('aidBack', { t }); }
      return;
    }
    if (t.guest) { t.away -= dt; if (t.away <= 0) { t.gone = true; this.emit('aidLeft', { t }); return; } }
    const sk = this.skill(t);
    const v = t.guest ? null : this.vol(t.vol);
    if (v && t.state !== 'idle') v.fatigue = clamp(v.fatigue + T.fatiguePerSec * sk.tire * dt * (t.state === 'work' ? 1 : 0.5), 0, 100);
    if (t.wait > 0) { t.wait -= dt; return; }
    const reach = T.hoseCells * sk.reach;
    switch (t.state) {
      case 'idle':
        t.water = Math.min(1, t.water + dt / T.refillSec);
        break;
      case 'return':
        if (this.moveAlong(t, dt, sk.speed)) { const w = t.water; this.park(t); t.water = w; }
        break;
      case 'drive': {
        t.repath -= dt;
        const arrived = this.moveAlong(t, dt, sk.speed);
        if (arrived || (t.repath <= 0 && this.nearestBurn(t.x, t.y, reach * 0.7) >= 0 && Math.hypot(t.x - t.goal.x, t.y - t.goal.y) < reach)) {
          t.state = 'work'; t.path = []; t.idleT = 0; t.repath = 0;
        }
        break;
      }
      case 'toWater':
        if (this.moveAlong(t, dt, sk.speed)) { t.state = 'refill'; }
        break;
      case 'refill':
        t.water = Math.min(1, t.water + (dt / T.refillSec) * sk.refill);
        if (t.water >= 1) {
          if (t.goal) {
            const b = this.nearestBurn(t.goal.x, t.goal.y, T.leashCells);
            if (b >= 0) { t.goal = { x: cx(b), y: cy(b) }; t.anchor = { ...t.goal }; }
            const f = this.fieldFor(t), post = this.findPost(f, t.goal.x, t.goal.y, reach);
            if (post.cell >= 0 && (b >= 0 || post.ok)) this.drive(t, f, post.cell, 'drive'); else this.goHome(t);
          } else this.goHome(t);
        }
        break;
      case 'work': {
        const f = this.fire;
        const targets = [];
        for (const i of f.burning) {
          if (f.state[i] !== S.BURN) continue;
          const d = Math.hypot(cx(i) - t.x, cy(i) - t.y);
          if (d <= reach) targets.push([d - this.homeNear(i) * 2.5, i]);
        }
        targets.sort((a, b) => a[0] - b[0]);
        t.spray = targets.slice(0, T.sprayTargets).map(a => a[1]);
        if (t.spray.length) {
          t.idleT = 0; t.post = false;
          const amt = (T.sprayPerSec * sk.spray * dt) / Math.sqrt(t.spray.length);
          for (const i of t.spray) {
            const inc = this.incidents[f.owner[i]];
            if (inc) inc.fought = true;
            t.anchor = { x: cx(i), y: cy(i) };
            if (f.douse(i, amt)) this.doused = (this.doused || 0) + 1;
          }
          t.goal = { ...t.anchor };
          t.water -= dt / (T.waterSec * sk.tank);
          if (t.water <= 0) {
            t.water = 0;
            const field = this.fieldFor(t);
            const w = [...this.water].sort((a, b) => field.dist[a.cell] - field.dist[b.cell])[0];
            this.drive(t, field, w.cell, 'toWater');
            this.emit('refill', { t });
          }
          break;
        }
        // Nothing in reach: wet down nearby homes, look for more fire, or head back.
        for (const h of this.homes) if (!h.lost && Math.hypot(h.x - t.x, h.y - t.y) <= reach + 1) h.guard = 1;
        t.idleT += dt;
        t.repath -= dt;
        if (t.repath <= 0) {
          t.repath = 1.2;
          const b = this.nearestBurn(t.anchor.x, t.anchor.y, T.leashCells);
          if (b >= 0) {
            const field = this.fieldFor(t);
            const post = this.findPost(field, cx(b), cy(b), reach);
            if (post.cell >= 0 && post.cell !== cellAt(t.x, t.y) && (post.ok || post.gap < Math.hypot(cx(b) - t.x, cy(b) - t.y) - 1.5)) {
              t.goal = { x: cx(b), y: cy(b) };
              this.drive(t, field, post.cell, 'drive');
              break;
            }
            if (!post.ok && t.idleT > 6) { t.goal = null; this.goHome(t); }
            break;
          }
          if (t.idleT > (t.post ? T.guardSec : 5)) { t.goal = null; t.post = false; this.goHome(t); }
        }
        break;
      }
    }
  }
  homeNear(i) {
    if (!this.nearMap) {
      this.nearMap = new Float32Array(N);
      for (const h of this.mine) for (let j = -5; j <= 5; j++) for (let k = -5; k <= 5; k++) {
        const X = Math.floor(h.x) + k, Y = Math.floor(h.y) + j;
        if (inside(X, Y)) this.nearMap[idx(X, Y)] = Math.max(this.nearMap[idx(X, Y)], 1 - Math.hypot(k, j) / 6);
      }
    }
    return this.nearMap[i];
  }

  // ---------- aircraft ----------
  homeCraft(a, snap) {
    const k = Math.max(0, this.fleet.indexOf(a));
    a.bx = this.map.airfield.x - 3.2 + k * 3.2; a.by = this.map.airfield.y + (k % 2 ? 0.5 : -0.4);
    if (snap) Object.assign(a, { x: a.bx, y: a.by, state: 'ready', t: 0, alt: 0, face: 0, target: null });
  }
  readyCraft(kind) { return this.fleet.find(a => a.state === 'ready' && (!kind || a.kind === kind)); }
  footprint(kind, x, y, ang) {
    const s = AIRCRAFT[kind];
    const c = Math.cos(ang), n = Math.sin(ang), R = Math.ceil(Math.max(s.len, s.wid) / 2) + 1;
    const cells = [];
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const X = Math.floor(x) + i, Y = Math.floor(y) + j;
      if (!inside(X, Y)) continue;
      const dx = X + 0.5 - x, dy = Y + 0.5 - y;
      const u = (dx * c + dy * n) / (s.len / 2), v = (-dx * n + dy * c) / (s.wid / 2);
      if (s.retard ? Math.abs(u) <= 1 && Math.abs(v) <= 1 : u * u + v * v <= 1) cells.push(idx(X, Y));
    }
    return cells;
  }
  // Default run lays across the wind, in front of the head.
  dropAngle() {
    return this.fire.wind.angle + Math.PI / 2;
  }
  callDrop(x, y, ang = null, id = 0) {
    if (this.phase !== 'fire') return this.no('Aircraft fly once the shift starts.');
    if (!this.fleet.length) return this.no('No aircraft leased. Sign one before the next shift.');
    let a = id ? this.fleet.find(a => a.id === id) : null;
    if (!a) {
      // Cheapest ready craft that suits the job: save the big one for big fires or bare ground.
      const ready = this.fleet.filter(a => a.state === 'ready');
      const heat = this.fire.count(i => Math.hypot(cx(i) - x, cy(i) - y) < 5);
      ready.sort((p, q) => (heat > 14 || heat === 0 ? AIRCRAFT[q.kind].cost - AIRCRAFT[p.kind].cost : AIRCRAFT[p.kind].cost - AIRCRAFT[q.kind].cost));
      a = ready[0];
    }
    if (!a || a.state !== 'ready') {
      const soon = this.fleet.filter(a => a.state === 'reload' && (!id || a.id === id)).sort((p, q) => p.t - q.t)[0];
      if (T.feel.buffer && soon && soon.t <= T.orderBufferSec && !soon.queued) {
        soon.queued = { x, y, ang };
        this.emit('queued', { x, y });
        return { ok: true, queued: true };
      }
      return this.no('All aircraft are reloading.');
    }
    const s = AIRCRAFT[a.kind];
    if (!this.pay(s.sortie)) return this.no(`A sortie costs $${s.sortie}.`);
    this.launch(a, x, y, ang ?? this.dropAngle(a.kind, x, y));
    this.stats.drops++;
    return { ok: true, a };
  }
  launch(a, x, y, ang) {
    const s = AIRCRAFT[a.kind];
    // Approach from whichever end is closer.
    const half = s.len / 2 + 3;
    let dx = Math.cos(ang), dy = Math.sin(ang);
    if ((x - a.x) * dx + (y - a.y) * dy < 0) { ang += Math.PI; dx = -dx; dy = -dy; }
    a.target = { x, y, ang };
    a.state = 'inbound';
    a.sx = a.x; a.sy = a.y;
    a.ex = x - dx * half; a.ey = y - dy * half;
    a.t = 0;
    a.dur = clamp(Math.hypot(a.ex - a.x, a.ey - a.y) / s.speed, 0.8, 2.6);
    a.dropped = false;
    this.emit('launch', { a });
  }
  stepCraft(a, dt) {
    const s = AIRCRAFT[a.kind];
    if (a.state === 'ready') return;
    if (a.state === 'reload') {
      a.t -= dt;
      if (a.t <= 0) {
        a.state = 'ready'; a.t = 0;
        this.emit('craftReady', { a });
        if (a.queued) { const q = a.queued; a.queued = null; this.callDrop(q.x, q.y, q.ang, a.id); }
      }
      return;
    }
    a.t += dt;
    const tg = a.target;
    if (a.state === 'inbound') {
      const u = Math.min(1, a.t / a.dur);
      // Curve in so the craft arrives aligned with the run.
      const back = 8, qx = a.ex - Math.cos(tg.ang) * back, qy = a.ey - Math.sin(tg.ang) * back;
      const px = a.x, py = a.y;
      if (s.scoop) { a.x = a.sx + (tg.x - a.sx) * u; a.y = a.sy + (tg.y - a.sy) * u; }
      else {
        const m = 1 - u;
        a.x = m * m * a.sx + 2 * m * u * qx + u * u * a.ex;
        a.y = m * m * a.sy + 2 * m * u * qy + u * u * a.ey;
      }
      if (Math.hypot(a.x - px, a.y - py) > 1e-3) a.face = Math.atan2(a.y - py, a.x - px);
      a.alt = Math.min(1, a.alt + dt * 1.5);
      if (u >= 1) { a.state = 'drop'; a.t = 0; a.dur = s.scoop ? 0.7 : (s.len + 6) / s.speed; this.emit('dropStart', { a }); }
    } else if (a.state === 'drop') {
      const u = Math.min(1, a.t / a.dur);
      if (!s.scoop) {
        const half = s.len / 2 + 3, d = -half + u * half * 2;
        a.x = tg.x + Math.cos(tg.ang) * d; a.y = tg.y + Math.sin(tg.ang) * d; a.face = tg.ang;
      }
      if (!a.dropped && u >= 0.45) { a.dropped = true; this.applyDrop(a); }
      if (u >= 1) {
        a.state = 'out'; a.t = 0; a.sx = a.x; a.sy = a.y;
        if (a.visitor) { a.ex = a.x + Math.cos(a.face) * 50; a.ey = a.y + Math.sin(a.face) * 50; }
        else if (s.scoop) { a.ex = this.map.dam.x; a.ey = this.map.dam.y; }
        else { a.ex = a.bx; a.ey = a.by; }
        a.dur = clamp(Math.hypot(a.ex - a.x, a.ey - a.y) / s.speed, 1, 3);
      }
    } else if (a.state === 'out') {
      const u = Math.min(1, a.t / a.dur);
      const px = a.x, py = a.y;
      const ahead = 8 * (1 - u);
      const qx = a.sx + Math.cos(tg.ang) * ahead, qy = a.sy + Math.sin(tg.ang) * ahead;
      const m = 1 - u;
      a.x = m * m * a.sx + 2 * m * u * qx + u * u * a.ex;
      a.y = m * m * a.sy + 2 * m * u * qy + u * u * a.ey;
      if (Math.hypot(a.x - px, a.y - py) > 1e-3) a.face = Math.atan2(a.y - py, a.x - px);
      if (!a.visitor) a.alt = s.scoop ? 1 - u * 0.6 : 1 - u;
      if (u >= 1) {
        if (a.visitor) { a.gone = true; return; }
        a.state = 'reload';
        a.t = a.reload = s.scoop ? clamp(s.reload * (0.5 + Math.hypot(tg.x - a.x, tg.y - a.y) / 30), 4, 14) : s.reload;
      }
    }
  }
  applyDrop(a) {
    const s = AIRCRAFT[a.kind], f = this.fire, { x, y, ang } = a.target;
    const cells = this.footprint(a.kind, x, y, ang);
    let out = 0;
    for (const i of cells) {
      if (f.state[i] === S.BURN) {
        const inc = this.incidents[f.owner[i]];
        if (inc) inc.fought = true;
        if (f.douse(i, s.dmg, T.wetSec)) out++;
      } else f.douse(i, 0, T.wetSec);
      if (s.retard && f.state[i] !== S.BURN) { f.retard[i] = T.retardSec; f.heat[i] = 0; }
    }
    for (const h of this.homes) if (Math.hypot(h.x - x, h.y - y) < Math.max(s.len, s.wid) / 2 + 1) h.guard = 1;
    f.version++;
    this.emit('drop', { a, x, y, ang, cells, out, kind: a.kind });
  }

  // ---------- dozer ----------
  stepDozer(dt) {
    const d = this.dozer;
    if (!d.queue.length) { d.cutting = false; return; }
    const c = d.queue[0];
    const tx = cx(c), ty = cy(c), dist = Math.hypot(tx - d.x, ty - d.y);
    d.cutting = dist < 2;
    const sp = (d.cutting ? T.dozerCellsPerSec : T.dozerTravelPerSec * 1.5) * dt;
    if (dist > 0.01) d.face = Math.atan2(ty - d.y, tx - d.x);
    if (dist <= sp) {
      d.x = tx; d.y = ty;
      d.queue.shift();
      if (this.fire.state[c] === S.BURN) { this.earn(T.dozerCost); return; }
      this.clearCell(c);
      this.stats.breaks++;
      refreshCost(this.map);
      this.emit('ground');
      this.emit('dug', { x: tx, y: ty });
    } else { d.x += ((tx - d.x) / dist) * sp; d.y += ((ty - d.y) / dist) * sp; }
  }

  // ---------- property ----------
  stepHomes(dt) {
    const f = this.fire;
    for (const h of this.homes) {
      h.threat = 0;
      if (h.guard > 0) h.guard = Math.max(0, h.guard - dt * 0.25);
      if (h.lost) continue;
      const R = 3;
      let load = 0;
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
        const X = Math.floor(h.x) + i, Y = Math.floor(h.y) + j;
        if (!inside(X, Y)) continue;
        const c = idx(X, Y);
        if (f.state[c] !== S.BURN) continue;
        const d = Math.hypot(X + 0.5 - h.x, Y + 0.5 - h.y);
        if (d < T.homeReachCells + 1) load += f.power[c] * (d < T.homeReachCells ? 1 : 0.4);
      }
      if (load > 0) {
        h.threat = load;
        const guarded = this.tankers.some(t => t.state === 'work' && Math.hypot(t.x - h.x, t.y - h.y) < T.hoseCells + 1.5);
        h.hp -= T.homeBurnPerSec * Math.min(2.5, 0.5 + load * 0.5) * dt * (guarded ? 0.35 : h.guard > 0 ? 0.6 : 1);
        if (!h.warned && h.side < 0) { h.warned = true; this.emit('threat', { h }); }
        if (h.hp <= 0) {
          h.hp = 0; h.lost = true;
          if (h.side < 0) {
            this.stats.lost++; this.today.lost++;
            for (const v of this.active) v.morale = clamp(v.morale - 3, 0, 100);
            this.emit('lost', { h });
            if (this.stats.lost >= Math.ceil(this.mine.length * T.loseFraction)) { this.finish(false); return; }
          }
        }
      }
    }
  }
  get standing() { return this.mine.filter(h => !h.lost).length; }
  placeName(h) { return h.name || (h.town >= 0 ? this.map.towns[h.town].name : 'a farmhouse'); }

  // ---------- pursuit ----------
  beginChase() {
    if (!this.alert || this.alert.active) return null;
    this.alert.active = true;
    this.stats.chases++;
    return this.alert;
  }
  endChase({ caught, stars = 1, skipped = false, timeLeft = 0 }) {
    const a = this.alert;
    if (!a) return null;
    this.alert = null;
    const res = { caught, cash: 0, pts: 0, suspect: a.suspect };
    if (caught) {
      this.stats.busts++;
      res.cash = 800 + stars * 300;
      res.pts = T.ptsBust + stars * T.ptsStar + Math.round(timeLeft) * 5;
      this.earn(res.cash);
      this.addScore(res.pts);
      for (const v of this.active) v.morale = clamp(v.morale + 5, 0, 100);
    } else {
      this.stats.escaped++;
      this.startFire(a.x, a.y, 'Deliberately lit', 'arson', 1);
      if (!skipped) this.startFire(a.x + 5, a.y + 3, 'Deliberately lit', 'arson', 1);
    }
    this.emit('chaseEnd', res);
    return res;
  }

  // ---------- neighbours ----------
  edgeX(k, depth) { return k === 0 ? X0 - 1 - depth : X1 + depth; }
  // Fire burning just inside my border, in 6 bands.
  edgeProfile(k) {
    const out = [0, 0, 0, 0, 0, 0];
    const f = this.fire;
    for (const i of f.burning) {
      if (f.state[i] !== S.BURN) continue;
      const x = i % W, d = k === 0 ? x - X0 : X1 - 1 - x;
      if (d < 0 || d >= 6) continue;
      const kind = this.incidents[f.owner[i]]?.kind;
      if (kind === 'ai' || kind === 'joint') continue; // never bounce a neighbour's fire back
      out[Math.min(5, Math.floor((((i / W) | 0) / H) * 6))]++;
    }
    return out.map(n => Math.min(3, Math.ceil(n / 3)));
  }
  sideLoad(k) { return this.fire.count(i => sideOf(i % W) === k); }

  stepSides(dt) {
    const f = this.fire;
    this.askT = Math.max(0, (this.askT || 0) - dt);
    this.askCool = Math.max(0, (this.askCool || 0) - dt);
    if (this.reply && (this.reply.t -= dt) <= 0) {
      const k = this.reply.k; this.reply = null; this.askT = 0;
      if (!this.sides[k].live) this.receiveAid(k, 0);
    }
    for (const s of this.sides) {
      s.cool = Math.max(0, s.cool - dt);
      s.crossCool -= dt;
      if (s.ask > 0) { s.ask -= dt; if (s.ask <= 0) { s.ask = 0; this.emit('askExpired', { side: s }); } }
      // The neighbour's own crews work their strip, border side first.
      s.work = (s.work || 0) + dt * (s.live ? 5 : 3.2 + this.plan.rating * 1.6) * (s.ask > 0 ? 0.35 : 1) * (s.helpT > 0 ? 3 : 1);
      if (s.work >= 1) {
        let best = -1, bd = 1e9;
        for (const i of f.burning) {
          if (f.state[i] !== S.BURN || sideOf(i % W) !== s.k) continue;
          const inc = this.incidents[f.owner[i]];
          if (inc && inc.kind === 'ai' && this.time - inc.t0 < (s.live ? 14 : 9)) continue;
          const x = i % W, d = (s.k ? x - X1 : X0 - x) + this.r() * 4;
          if (d < bd) { bd = d; best = i; }
        }
        if (best >= 0) { f.douse(best, 1.2, 8); s.work -= 1; s.hose = best; s.hoseT = 0.6; } else s.work = 0;
      }
      if (s.hoseT > 0) s.hoseT -= dt;
      if (s.helpT > 0) s.helpT -= dt;
      if (!s.live) {
        s.aiNext -= dt;
        if (s.aiNext <= 0 && this.time < T.lastIgnitionSec && this.day > 0) {
          s.aiNext = 1e9; // at most one border fire per neighbour each day
          const y = this.r.pick([this.r.range(5, 18), this.r.range(31, 38)]);
          const inc = this.startFire(this.edgeX(s.k, 4), y, `Crossed over from ${s.name}`, 'ai', 1.5);
          if (inc && !s.asked) { s.asked = true; s.ask = 20; s.askY = y; this.emit('ask', { side: s }); }
        }
        s.aiHelp -= dt;
        if (s.aiHelp <= 0) {
          const mine = this.liveIncidents().reduce((n, i) => n + i.mine, 0);
          if (mine > T.aiAidAtCells && !this.tankers.some(t => t.guest)) { s.aiHelp = 999; this.receiveAid(s.k, this.r() < 0.5 ? 0 : 1); }
          else s.aiHelp = 6;
        }
      }
    }
  }

  // A live neighbour's border fire arrives in their strip.
  crossIn(k, band) {
    const s = this.sides[k];
    if (this.phase !== 'fire' || s.crossCool > 0 || (s.crossed || 0) >= 2 || this.sideLoad(k) > 30) return null;
    s.crossCool = T.crossCooldownSec;
    s.crossed = (s.crossed || 0) + 1;
    return this.startFire(this.edgeX(k, 0.5), ((band + 0.5) / 6) * H, `Crossed over from ${s.name}`, 'ai', 1);
  }
  startJoint(k, frac, id) {
    const s = this.sides[k];
    if (this.phase !== 'fire') return null;
    const y = clamp(frac * H, 3, H - 3);
    const inc = this.startFire(k === 0 ? X0 + 1 : X1 - 2, y, `Boundary fire shared with ${s.name}`, 'joint', 1);
    this.startFire(this.edgeX(k, 2), y, `Boundary fire shared with ${s.name}`, 'ai', 1);
    s.joint = { id, inc, y };
    this.emit('joint', { side: s, y });
    return inc;
  }
  jointLoad(k) {
    const j = this.sides[k].joint;
    return j?.inc && !j.inc.done ? j.inc.mine || 0 : 0;
  }
  jointWon(k) {
    const s = this.sides[k];
    if (!s.joint) return;
    const y = s.joint.y;
    s.joint = null;
    this.stats.joint++;
    if (this.phase === 'fire') this.addScore(T.jointBonus, k === 0 ? X0 + 4 : X1 - 4, y, 'Joint containment!');
    else this.addScore(T.jointBonus);
    this.emit('jointWon', { side: s });
  }

  canAid(k, kind) {
    const s = this.sides[k];
    if (this.phase !== 'fire') return 'Mutual aid runs during shifts.';
    if (s.cool > 0) return `Aid just left. Ready again in ${Math.ceil(s.cool)}s.`;
    if (kind === 0 && !this.tankers.some(t => !t.guest && this.usable(t))) return 'No crew free to send.';
    if (kind === 0 && this.tankers.filter(t => !t.guest && this.usable(t)).length < 2) return 'Keep your last crew at home.';
    if (kind === 1 && !this.readyCraft()) return this.fleet.length ? 'No aircraft ready.' : 'You have no aircraft to lend.';
    return '';
  }
  sendAid(k, kind = 0) {
    const why = this.canAid(k, kind);
    if (why) return this.no(why);
    const s = this.sides[k];
    if (kind === 0) {
      const t = this.tankers.filter(t => !t.guest && this.usable(t)).sort((a, b) => (a.state === 'idle' ? 0 : 1) - (b.state === 'idle' ? 0 : 1))[0];
      Object.assign(t, { state: 'away', away: T.aidSec, path: [], spray: [], goal: null });
    } else {
      const a = this.readyCraft();
      a.state = 'reload'; a.t = a.reload = AIRCRAFT[a.kind].reload + 6;
    }
    const wanted = s.ask > 0 || this.sideLoad(k) > 10 || (s.live && s.remote?.burning > 0);
    s.cool = T.aidCooldownSec;
    s.sent++;
    s.ask = 0;
    s.helpT = T.aidSec;
    this.stats.aid++;
    const pts = wanted ? T.ptsAid : Math.round(T.ptsAid / 3);
    this.earn(wanted ? T.aidThanks : 200);
    this.addScore(pts, k === 0 ? X0 + 3 : X1 - 3, H / 2, 'Mateship!');
    this.emit('aidSent', { side: s, kind, wanted });
    return { ok: true, wanted };
  }
  receiveAid(k, kind = 0) {
    if (this.phase !== 'fire') return false;
    const s = this.sides[k];
    const worst = [...this.liveIncidents()].sort((a, b) => b.mine - a.mine)[0];
    if (kind === 0 && this.tankers.filter(t => t.guest).length >= 2) kind = 1;
    this.stats.aidIn++;
    if (kind === 0) {
      const c = nearestDrivable(this.map, k === 0 ? X0 : X1 - 1, 25.5);
      const t = this.addTanker({ guest: { name: s.name, color: s.color, side: k }, away: T.aidSec + 10 });
      t.id = 100 + (this.gid = (this.gid || 0) + 1);
      t.x = cx(c); t.y = cy(c);
      if (worst) this.dispatch(worst.mx, worst.my, t.id);
      else { t.state = 'work'; t.anchor = t.goal = { x: 27, y: 22 }; t.idleT = -10; const f = this.fieldFor(t); this.drive(t, f, this.home, 'drive'); }
    } else {
      const a = this.makeCraft('herc');
      a.visitor = { name: s.name, color: s.color };
      a.name = s.name;
      a.x = k === 0 ? -8 : W + 8; a.y = worst ? worst.my : H / 2; a.alt = 1;
      const tx = worst ? worst.mx : 30, ty = worst ? worst.my : 14;
      (this.visitors ||= []).push(a);
      this.launch(a, tx, ty, this.dropAngle('herc', tx, ty));
    }
    this.emit('aidIn', { side: s, kind });
    return true;
  }

  canAsk() { return this.phase === 'fire' && !(this.askCool > 0); }
  askAid() {
    if (this.phase !== 'fire') return this.no('Call for aid during a shift.');
    if (this.askCool > 0) return this.no(`Give the neighbours a breather. ${Math.ceil(this.askCool)}s.`);
    this.askT = 20; this.askCool = 45;
    const ai = this.sides.filter(s => !s.live);
    // A local captain answers if they aren't flat out themselves.
    const helper = ai.find(s => this.sideLoad(s.k) < 40 && !(s.ask > 0));
    this.reply = helper && this.liveIncidents().length ? { k: helper.k, t: 4 } : null;
    this.emit('asked', { answered: !!this.reply, live: ai.length < 2 });
    return { ok: true, answered: !!this.reply };
  }

  // ---------- end of day ----------
  landBurnt() {
    let n = 0, tot = 0;
    for (let y = 0; y < H; y++) for (let x = X0; x < X1; x++) {
      const i = idx(x, y);
      if (!flammable(this.map.ground[i])) continue;
      tot++;
      if (this.fire.state[i] !== S.CLEAR) n++;
    }
    return tot ? n / tot : 0;
  }
  endDay(clear) {
    if (this.phase !== 'fire') return;
    const left = this.fire.count(i => owned(i % W, 0));
    const burnt = this.landBurnt();
    const mop = Math.min(T.mopUpMax, left * T.mopUpPerCell);
    const homesPts = this.standing * T.ptsHomeDay;
    const landPts = Math.round(T.ptsLand * clamp(1 - burnt * 4, 0, 1));
    this.addScore(homesPts + landPts);
    const grant = T.dayGrant + this.standing * T.grantPerHome;
    const net = grant - mop;
    this.earn(net);
    for (const c of this.dozer.queue) this.earn(T.dozerCost);
    this.dozer.queue = [];
    Object.assign(this.dozer, { x: this.map.shed.x, y: this.map.shed.y, cutting: false });

    const chef = this.tankers.some(t => !t.guest && t.vol && CREW[this.vol(t.vol).c].trait === 'chef');
    const notes = [];
    for (const v of this.active) {
      const worked = this.rostered(v);
      if (worked) { v.shifts++; v.fatigue = clamp(v.fatigue - T.nightRecover, 0, 100); }
      else v.fatigue = clamp(v.fatigue - T.restRecover, 0, 100);
      if (worked && v.fatigue > 65) v.morale = clamp(v.morale - 8, 0, 100);
      if (!worked) v.morale = clamp(v.morale + 4, 0, 100);
      if (chef) v.morale = clamp(v.morale + 4, 0, 100);
      if (worked) v.morale = clamp(v.morale - 3 - this.plan.rating * 2, 0, 100);
      if (clear && !this.today.lost) v.morale = clamp(v.morale + 3, 0, 100);
      v.off = false;
    }
    for (const v of this.active) {
      if (v.morale <= T.quitMorale && this.active.length > 2) {
        v.quit = true;
        notes.push(`${this.info(v).name} has handed in their helmet.`);
        const t = this.tankers.find(t => t.vol === v.uid);
        if (t) t.vol = 0;
      }
    }
    // One trail gets knocked about each day.
    const worn = this.r.pick(this.map.trails.filter(t => t.cond > 0));
    if (worn && this.day < T.days - 1) { worn.cond = Math.max(0, worn.cond - T.trailWearPerDay); notes.push(`${worn.name} has fallen into disrepair.`); refreshCost(this.map); }

    this.report = { day: this.day, clear, burnt, left, mop, grant, net, homesPts, landPts, ...this.today, notes, standing: this.standing };
    this.ledger.push(this.report);
    this.tankers = this.tankers.filter(t => !t.guest);
    this.visitors = [];
    this.alert = null;
    this.embers = [];
    for (const s of this.sides) { s.ask = 0; s.joint = null; }
    for (const a of this.fleet) { a.queued = null; this.homeCraft(a, true); }
    this.fire.clearAll();
    this.today = null;
    if (this.day >= T.days - 1) return this.finish(true);
    this.phase = 'report';
    this.emit('dayEnd', { report: this.report });
  }
  nextDay() {
    if (this.phase !== 'report') return this.no('Not yet.');
    this.day++;
    this.fire.overnight();
    for (const h of this.homes) { h.warned = false; if (!h.lost) h.hp = Math.min(1, h.hp + T.homeRecover); h.threat = 0; }
    this.incidents = [];
    this.crew = this.crew.filter(v => !v.quit);
    this.enterPrep();
    this.emit('ground');
    this.emit('prep', { day: this.day });
    return { ok: true };
  }
  finish(won) {
    if (this.phase === 'over') return;
    const bonus = won ? Math.round(this.budget * T.ptsPerDollarLeft) : 0;
    this.today = null;
    this.addScore(bonus);
    this.phase = 'over';
    this.alert = null;
    let medals = 0;
    const give = (b, ok) => { if (ok) medals |= 1 << b; };
    const chases = SEASON.filter(s => s.arson).length;
    give(0, won && this.stats.lost === 0);
    give(1, this.stats.busts >= chases);
    give(2, this.stats.aid >= 3);
    give(3, won && this.avgMorale >= 80);
    give(4, won && this.diff === 2);
    give(5, won && this.budget >= 8000);
    const rank = won ? [...RANKS].reverse().find(r => this.score >= r[0]) : [0, 'Relieved of Command', 'The council has called in the state coordinator. Everyone is safe, and there\u2019s always next summer.'];
    this.result = { won, score: this.score, bonus, medals, rank: rank[1], blurb: rank[2], standing: this.standing, total: this.mine.length, day: this.day };
    this.fire.clearAll();
    this.emit('over', { result: this.result });
  }
}
export { SUSPECTS, MEDALS };
