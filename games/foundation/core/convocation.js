// A Convocation: several psychohistorians guiding one Galaxy. Runs identically
// in the browser (solo, with AI colleagues) and on the hub (live).
import { create, clone, step, act, canAct, setDoctrine, resolveCrisis, crisisOdds, bestOption, frontier, fitness, addStats, score, ACTS, DOCTRINES, CRISES, FOUND } from './sim.js';
import { SECTORS, N_SECTORS as N, rng } from './galaxy.js';
import { T } from './tuning.js';
import { pack } from './codec.js';

export const OP = { ACT: 1, VOTE: 2, DOCTRINE: 3, FORECAST: 4, ECHO: 5, SPEED: 6, NEXT: 7 };
export const SEATS = 6;
export const AI_NAMES = ['Speaker Yanna', 'Speaker Oduya', 'Speaker Kellan', 'Speaker Imre', 'Speaker Sowe', 'Speaker Tavin'];
export const DOCTRINE_COST = 30;
// Forecasts on the Foundation's growth over the next FORECAST_YEARS.
export const FORECAST_YEARS = 50, FORECAST_STAKE = 10;
export const forecastBands = n => n < 8 ? [2, 5] : n < 40 ? [4, 8] : [5, 9];

export function validCmd(c) {
  if (!Array.isArray(c) || c.length !== 3 || !c.every(Number.isSafeInteger)) return false;
  const [op, a, b] = c;
  switch (op) {
    case OP.ACT: return a >= 0 && a < ACTS.length && b >= 0 && b < N;
    case OP.VOTE: return a >= 0 && a < CRISES.length && b >= 0 && b < 3;
    case OP.DOCTRINE: return a >= 0 && a < DOCTRINES.length && b === 0;
    case OP.FORECAST: return a >= 0 && a < 3 && b === 0;
    case OP.NEXT: return a === 0 && b === 0;
    case OP.SPEED: return a >= 0 && a < T.yearsPerSec.length && b === 0;
    case OP.ECHO: return a >= 0 && a < 64 && b >= 0 && b <= 2;
    default: return false;
  }
}

export function createConv(seed, { live = false, sim = null } = {}) {
  const c = { seed, live, sim: sim || create(seed), seats: [], acc: 0, speed: 2, endless: false, over: 0, round: 1, log: [], ln: 0, R: rng(seed + 99), concord: 0, echoes: 0, aiT: 0 };
  c.sim.manual = true; c.sim.waitYears = live ? 60 : 80;
  return c;
}

// Carry a finished solo age on past the Second Empire.
export function carryOn(c) {
  if (c.live || !c.over) return;
  c.over = 0; c.endless = true;
  for (const p of c.seats) delete p.final;
}

// Snapshot for taking back one intervention in solo play.
export function remember(c) { return { ...c, sim: clone(c.sim), seats: c.seats.map(p => ({ ...p })), log: c.log.slice() }; }
export function restore(c, m) { Object.assign(c, m); }

// Begin another history with the same Speakers.
export function nextAge(c) {
  const fresh = createConv((c.seed * 31 + c.round * 7919 + 17) % 2147483647, { live: c.live });
  const seats = c.seats;
  Object.assign(c, fresh, { round: c.round + 1, ln: c.ln, seats: [], skip: false, docAt: -999, speed: c.speed || 2 });
  for (const p of seats) Object.assign(addSeat(c, p.id, p.ai, p.name), { on: p.on, here: p.here });
}

export function addSeat(c, id, ai = false, name = '') {
  let p = c.seats.find(p => p.id === id);
  if (p) return p;
  p = { id, ai, name, on: true, here: true, ins: T.insightStart, pts: 0, vote: -1, fc: null, acts: 0, conc: 0, echo: 0, hits: 0 };
  c.seats.push(p);
  return p;
}
export function removeSeat(c, id) { c.seats = c.seats.filter(p => p.id !== id); }

// Routine interventions make way first, so echoes and verdicts survive a busy moment.
function note(c, who, kind, a, b) {
  c.log.push([++c.ln, who, kind, a, b]);
  if (c.log.length > 10) { const i = c.log.findIndex(l => l[2] === OP.ACT || l[2] === OP.VOTE || l[2] === 11); c.log.splice(i >= 0 && i < 7 ? i : 0, 1); }
}
const gain = (p, v) => { p.ins = Math.max(0, Math.min(T.insightMax, p.ins + v)); };

export function command(c, id, cmd) {
  const p = c.seats.find(p => p.id === id), s = c.sim;
  if (!p || !validCmd(cmd)) return 'Invalid.';
  const [op, a, b] = cmd;
  if (op === OP.ECHO) {
    // A chapter finished in the Chronicle lends the shared Galaxy a little strength.
    if (p.echo >= 12) return 'The Convocation has heard enough echoes for now.';
    p.echo++; c.echoes++;
    addStats(s, b === 0 ? { chaos: 1 } : { unity: 1, chaos: -1, tech: b === 2 ? 1 : 0 });
    for (const o of c.seats) if (o !== p && !o.ai) gain(o, 5);
    note(c, id, OP.ECHO, a, b);
    return '';
  }
  if (op === OP.NEXT) { if (!c.over) return 'This age continues.'; if (canPace(c)) nextAge(c); else c.skip = true; return ''; }
  if (c.over) return 'This age has ended.';
  switch (op) {
    case OP.SPEED:
      if (!canPace(c)) return 'With several Speakers present, time keeps its own pace.';
      c.speed = a; return '';
    case OP.ACT: {
      const why = canAct(s, a, b); if (why) return why;
      if (p.ins < ACTS[a].cost) return 'Not enough insight.';
      const r = act(s, a, b, id); if (!r) return 'Invalid.';
      gain(p, -ACTS[a].cost); p.acts++; p.pts += 10;
      if (r.concord) { p.conc++; p.pts += 15; c.concord++; gain(p, 5); }
      note(c, id, r.concord ? 11 : OP.ACT, a, b);
      return '';
    }
    case OP.VOTE:
      if (s.pending !== a) return 'No such crisis is at hand.';
      if (p.vote < 0) p.pts += 10;
      p.vote = b; note(c, id, OP.VOTE, a, b);
      tally(c);
      return '';
    case OP.DOCTRINE:
      if (s.doctrine === a) return 'That doctrine already guides us.';
      if (p.ins < DOCTRINE_COST) return 'Not enough insight.';
      if (!canPace(c) && s.year - (c.docAt ?? -999) < 25) return 'The Convocation changed course too recently.';
      gain(p, -DOCTRINE_COST); setDoctrine(s, a); c.docAt = s.year; p.pts += 5;
      note(c, id, OP.DOCTRINE, a, 0);
      return '';
    case OP.FORECAST: {
      if (p.fc) return 'A forecast is already sealed.';
      if (p.ins < FORECAST_STAKE) return 'Not enough insight.';
      gain(p, -FORECAST_STAKE);
      const n = s.f[FOUND].n, [lo, hi] = forecastBands(n);
      p.fc = [a, s.year + FORECAST_YEARS, n, lo, hi];
      note(c, id, OP.FORECAST, a, 0);
      return '';
    }
  }
  return 'Invalid.';
}

export const present = c => c.seats.filter(p => !p.ai && p.on && p.here !== false).length;
export const canPace = c => !c.live || present(c) <= 1;
export function votes(c) { const v = [0, 0, 0]; for (const p of c.seats) if (p.vote >= 0) v[p.vote] += p.ai ? 0.5 : 1; return v; }
function leader(c) {
  const v = votes(c); let b = -1;
  for (let i = 0; i < 3; i++) if (v[i] > 0 && (b < 0 || v[i] > v[b])) b = i;
  return b;
}
function tally(c) {
  const s = c.sim; if (s.pending < 0) return;
  s.autoPick = leader(c);
  const humans = c.seats.filter(p => !p.ai && p.on && p.here !== false);
  if (humans.length && humans.every(p => p.vote >= 0)) settle(c);
}
function settle(c, res) {
  const s = c.sim;
  res ||= resolveCrisis(s, leader(c));
  if (!res) return;
  for (const p of c.seats) {
    if (p.vote === res.o && res.ok) { p.pts += 100; gain(p, 20); } else if (p.vote >= 0) gain(p, 5);
    p.vote = -1;
  }
  s.autoPick = -1;
  note(c, 0, 20, res.ci * 4 + res.o, res.ok ? 1 : 0);
}

function aiTurn(c) {
  const s = c.sim;
  for (const p of c.seats) {
    if (!p.ai) continue;
    if (s.pending >= 0 && p.vote < 0 && s.pendingT > 6 + (p.id % 5) * 3) {
      const b = bestOption(s, s.pending);
      command(c, p.id, [OP.VOTE, s.pending, c.R() < 0.75 ? b : Math.floor(c.R() * 3)]);
    }
    if (s.year > 50 && p.ins >= 40 && c.R() < 0.05) {
      // Colleagues like to follow up a human's recent work.
      const h = [...s.recent].reverse().find(r => !c.seats.find(q => q.id === r.who)?.ai);
      let at = h && c.R() < 0.6 ? h.i : frontier(s);
      let a = Math.floor(c.R() * 4);
      if (s.f[8].on && c.R() < 0.5) { a = 2; const k = SECTORS.findIndex((w, i) => s.own[i] === FOUND && w.nb.some(j => s.own[j] === 8)); if (k >= 0) at = k; }
      if (canAct(s, a, at)) a = 0;
      if (s.own[at] === 8 && a < 2) continue;
      command(c, p.id, [OP.ACT, a, at]);
    }
  }
}

export function tickYear(c) {
  const s = c.sim;
  if (c.over) return;
  const before = s.results.length, wasPending = s.pending;
  if (s.pending >= 0) s.autoPick = leader(c);
  step(s);
  if (s.results.length > before) { const r = s.results[s.results.length - 1]; if (!r.skip && wasPending >= 0) settle(c, r); }
  for (const p of c.seats) {
    gain(p, T.insightPerYear * (p.ai ? 0.5 : 1));
    if (p.fc && s.year >= p.fc[1]) {
      const [pick, , n, lo, hi] = p.fc, d = s.f[FOUND].n - n, got = d < lo ? 0 : d < hi ? 1 : 2;
      if (got === pick) { gain(p, 35); p.pts += 150; p.hits++; }
      note(c, p.id, 21, got, got === pick ? 1 : 0);
      p.fc = null;
    }
  }
  aiTurn(c);
  if ((s.second && !c.endless) || (c.live && s.year >= T.liveEndYear)) {
    c.over = 1;
    const bonus = Math.round(score(s) / 10);
    for (const p of c.seats) p.final = p.pts + bonus;
  }
}

export function pace(c) {
  if (c.over) return 0;
  const slow = c.sim.pending >= 0;
  if (c.live && present(c) === 0) return 0;
  if (!canPace(c)) return T.liveYearsPerSec * (slow ? 0.6 : 1);
  return Math.min(T.yearsPerSec[c.speed], slow ? 4 : 1e9) * (slow ? 0.5 : 1);
}
export function advance(c, dt) {
  const rate = pace(c);
  c.acc += dt * rate;
  let n = 0;
  while (c.acc >= 1 && n < T.maxStepsPerFrame) { c.acc -= 1; tickYear(c); n++; }
  if (n === T.maxStepsPerFrame) c.acc = 0;
  return n;
}

export const seatScore = (c, p) => Math.min(999999, p.final ?? p.pts + Math.round(score(c.sim) / 10));

export function packConv(c, hist = false) {
  const s = c.sim;
  return { rd: c.round, over: c.over, sp: c.speed, pace: pace(c), free: canPace(c) ? 1 : 0, cc: c.concord, s: pack(s, hist), v: votes(c), da: c.docAt ?? -999,
    p: c.seats.map(p => [p.id, Math.floor(p.ins), seatScore(c, p), p.vote, p.fc, p.ai ? 1 : 0, p.conc, p.on ? (p.here === false ? 1 : 2) : 0]),
    l: c.log, e: s.events.slice(-6).map(e => [e.n, e.y, e.type, e.text, e.at, e.w]) };
}
export { crisisOdds, fitness };
