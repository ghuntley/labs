// The psychohistorical simulation. One step is one year. Pure arithmetic and a
// seeded generator, so the same seed and the same interventions give the same history.
import { SECTORS, BY_ID, N_SECTORS as N } from './galaxy.js';
import { T, FEEL } from './tuning.js';

export const EMPIRE = 0, FOUND = 1, OUTSIDER = 8, MAXF = 24;
export const STATS = ['tech', 'faith', 'trade', 'arms', 'unity', 'wealth'];
export const STAT_NAMES = { tech: 'Science', faith: 'Faith', trade: 'Commerce', arms: 'Arms', unity: 'Unity', wealth: 'Wealth', chaos: 'Deviation' };

const FIXED = [
  ['Galactic Empire', 'empire', '#c9a45c', 'trantor'],
  ['The Foundation', 'found', '#4fd8ff', 'terminus'],
  ['Anacreon', 'kingdom', '#e8574a', 'anacreon'],
  ['Smyrno', 'kingdom', '#e89a3c', 'smyrno'],
  ['Konom', 'kingdom', '#b86ae0', 'konom'],
  ['Daribow', 'kingdom', '#7fbf5a', 'daribow'],
  ['Askone', 'kingdom', '#d8c070', 'askone'],
  ['Korell', 'kingdom', '#e06a9a', 'korell'],
  ['Union of Worlds', 'outsider', '#ff2f6d', ''],
];
const SUCC = ['Kalgan', 'Rossem', 'Tazenda', 'Mnemon', 'Lystena', 'Haven', 'Asperta', 'Sarip', 'Derowd', 'Lingane', 'Rhodia', 'Nephelos', 'Lyonesse', 'Mandress', 'Iss', 'Voreg', 'Cyrane', 'Ophir', 'Thessa', 'Quillon', 'Arcad', 'Belmont', 'Zeon', 'Hesper'];
const FORMS = ['Dominion of %', '% Hegemony', 'Viceroyalty of %', 'Republic of %', '% Combine', 'Warlordship of %', 'League of %', 'Tyranny of %'];
const HUES = ['#d0705a', '#a8b85a', '#c77fb0', '#8f9fe0', '#d9a066', '#6fbfa0', '#c46f6f', '#b5a0d8', '#9cbf7a', '#e0b080', '#d88a8a', '#80b0c0', '#c0c070', '#b08060', '#a0a0e0'];

export const DOCTRINES = [
  { id: 'balance', name: 'Balance', desc: 'Steer gently. Unity recovers and deviation fades. Ideal before 80 F.E. and in uneasy times.', grow: { unity: 0.3, tech: 0.05 } },
  { id: 'science', name: 'Science', desc: 'Fund research. Modest early, the strongest hand after 450 F.E.', grow: { tech: 0.4, arms: -0.1 } },
  { id: 'faith', name: 'Faith', desc: 'The Church of Science. Commands the near kingdoms until about 140 F.E.; resented beyond.', grow: { faith: 0.5, tech: -0.08 } },
  { id: 'commerce', name: 'Commerce', desc: 'Traders bind worlds by need. Reigns from about 130 to 450 F.E.', grow: { trade: 0.45, wealth: 0.25, faith: -0.15 } },
  { id: 'arms', name: 'Arms', desc: 'Fleets seize worlds at once, at the price of deviation and unity.', grow: { arms: 0.6, wealth: -0.15, unity: -0.08 } },
];
// How well a doctrine suits its century.
export function fitness(d, y) {
  switch (d) {
    case 1: return y < 300 ? 0.9 : y < 450 ? 1.05 : 1.4;
    case 2: return y < 50 ? 1.1 : y < 150 ? 1.7 : y < 250 ? 0.9 : 0.7;
    case 3: return y < 130 ? 0.8 : y < 450 ? 1.45 : 0.85;
    case 4: return 1.05;
    default: return y < 80 ? 1.2 : 1.05;
  }
}

export const ACTS = [
  { id: 'enlighten', name: 'Enlighten', cost: 20, desc: 'Spread Foundation science and influence here and nearby.' },
  { id: 'trade', name: 'Open trade', cost: 20, desc: 'Bind this sector with commerce. Raises wealth and dependence.' },
  { id: 'fortify', name: 'Fortify', cost: 25, desc: 'Shield a Foundation sector, or rally defenders against a conqueror.' },
  { id: 'subvert', name: 'Subvert', cost: 25, desc: 'Stir unrest in a rival sector. May split it from its master.' },
  { id: 'embargo', name: 'Embargo', cost: 35, desc: 'Cut off a dependent rival. Its whole realm weakens.' },
];
export const ACT_INDEX = Object.fromEntries(ACTS.map((a, i) => [a.id, i]));

// Crises of the Plan. `need` lists the stats that carry the Foundation through.
// Options: [label, stat tested, effects on success]
export const CRISES = [
  { id: 'c1', year: 50, name: 'The Anacreonian Crisis', at: 'anacreon', part: 2, text: 'Four kingdoms ring a defenceless Terminus. Anacreon demands a base.',
    opts: [['Balance of power', 'tech', { tech: 6, unity: 6 }], ['Submit to Anacreon', 'unity', { arms: -4 }], ['Arm the city', 'arms', { arms: 8 }]], base: [0.25, 0, -0.1] },
  { id: 'c2', year: 80, name: 'The Regent\'s War', at: 'anacreon', part: 3, text: 'Anacreon\'s regent launches a refitted Imperial cruiser at Terminus.',
    opts: [['Spiritual interdict', 'faith', { faith: 12 }], ['Call the other kingdoms', 'unity', { unity: 4 }], ['Meet them in battle', 'arms', { arms: 8 }]], base: [0.25, -0.05, -0.1] },
  { id: 'c3', year: 158, name: 'The Korellian War', at: 'korell', part: 5, text: 'Korell fields Imperial warships. The priesthood demands a crusade.',
    opts: [['Trade embargo', 'trade', { trade: 12, wealth: 10 }], ['Frontal assault', 'arms', { arms: 10 }], ['Holy war', 'faith', { faith: 6 }]], base: [0.22, -0.05, -0.15] },
  { id: 'c4', year: 195, name: 'The Last Imperial General', at: 'siwenna', text: 'A brilliant general of the dying Empire marches on the Periphery.',
    opts: [['Wait out the Emperor\'s suspicion', 'unity', { unity: 8, tech: 4 }], ['Buy off his supply lines', 'trade', { trade: 8 }], ['Decisive battle', 'arms', { arms: 10 }]], base: [0.2, 0.05, -0.15] },
  { id: 'c5', year: 310, name: 'The Unforeseen', at: '', text: 'A single mutant conqueror, invisible to psychohistory, bends loyalties and sweeps toward Terminus.',
    opts: [['Trust the hidden guardians', 'unity', { unity: 10, tech: 6 }], ['Rally the merchant fleets', 'trade', { trade: 8 }], ['Total mobilisation', 'arms', { arms: 8 }]], base: [0.05, -0.05, -0.15] },
  { id: 'c6', year: 400, name: 'The Dead Hand of Money', at: 'terminus', text: 'As Mallow foresaw, money power has grown as stale as religion once was. The merchant princes strangle the outer worlds.',
    opts: [['Reform the charter', 'unity', { unity: 12, tech: 6 }], ['Open the archives', 'tech', { tech: 10 }], ['Entrench the oligarchs', 'trade', { wealth: 10, unity: -6 }]], base: [0.12, 0.08, -0.12] },
  { id: 'c7', year: 520, name: 'The Coalition of Worlds', at: '', text: 'The remaining powers unite to halt the Foundation before it swallows the Galaxy.',
    opts: [['Federation of equals', 'unity', { unity: 10 }], ['Indispensable science', 'tech', { tech: 10 }], ['Break the coalition', 'arms', { arms: 10 }]], base: [0.1, 0.1, -0.05] },
  { id: 'c8', year: 680, name: 'The Schism of Capitals', at: '', text: 'Terminus sits at the edge of a realm whose heart has moved inward. Rivals demand a new capital.',
    opts: [['Keep faith with Terminus', 'faith', { unity: 8, faith: 6 }], ['Twin capitals', 'trade', { trade: 8, wealth: 6 }], ['Rule by decree', 'arms', { arms: 8, unity: -4 }]], base: [0.08, 0.1, -0.08] },
  { id: 'c9', year: 840, name: 'The Long Stagnation', at: '', text: 'Bureaucracy swells and curiosity ebbs. The Foundation begins to resemble the Empire it replaced.',
    opts: [['A second Enlightenment', 'tech', { tech: 12 }], ['Devolve power', 'unity', { unity: 10 }], ['Restore the old rites', 'faith', { faith: 10 }]], base: [0.12, 0.06, -0.1] },
];

const RATE = 0.0041;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const c100 = v => clamp(v, 0, 100);

function rand(s) {
  s.seed = (s.seed + 0x6D2B79F5) >>> 0;
  let t = s.seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function create(seed = 1, opts = {}) {
  const s = {
    seed: (seed * 2654435761) >>> 0, year: 0, doctrine: 0,
    own: new Uint8Array(N), tech: new Float64Array(N), dev: new Float64Array(N), unrest: new Float64Array(N),
    infl: new Float64Array(N), fort: new Float64Array(N),
    f: [], g: { tech: 55, faith: 15, trade: 15, arms: 8, unity: 55, wealth: 15, chaos: 2 },
    coh: 1, // imperial cohesion
    vigor: 1, // hidden per-run multiplier on Foundation fortune
    decay: 1,
    crisis: 0, pending: -1, pendingT: 0, results: [],
    second: 0, sack: 0, outsider: 0, outsiderEnd: 0, fallen: 0,
    embargo: new Float64Array(MAXF), recent: [], events: [], ev: 0, hist: [],
    manual: !!opts.manual, quiet: !!opts.quiet, era: 0, nameIx: 0, crisisAt: 1, autoPick: -1, waitYears: 40, jitter: null, sackAt: 0,
  };
  s.vigor = 0.8 + rand(s) * 0.4;
  s.decay = 0.85 + rand(s) * 0.3;
  s.jitter = CRISES.map((c, i) => i < 3 ? 0 : Math.round((rand(s) - 0.5) * 40));
  s.sackAt = 255 + Math.round(rand(s) * 30);
  for (let i = 0; i < N; i++) {
    const w = SECTORS[i];
    s.tech[i] = 0.75 + 0.2 * (1 - w.r / 100) - (w.r > 75 ? 0.15 : 0);
    s.dev[i] = clamp(w.rich);
    s.unrest[i] = 0.05 + w.r / 400 + rand(s) * 0.05;
  }
  FIXED.forEach(([name, kind, color, cap], i) => s.f.push({ i, name, kind, color, cap: cap ? BY_ID[cap] : 0, on: i < 2, aggr: 0.5, str: 1, n: 0, pw: 0, born: 0 }));
  for (let i = FIXED.length; i < MAXF; i++) s.f.push({ i, name: '', kind: 'state', color: HUES[i % HUES.length], cap: 0, on: false, aggr: 0.5, str: 1, n: 0, pw: 0, born: 0 });
  s.f[2].aggr = 0.8;
  const t = BY_ID.terminus; s.own[t] = FOUND; s.tech[t] = 0.9; s.infl[t] = 1; s.dev[t] = 0.2; s.unrest[t] = 0;
  count(s); record(s);
  return s;
}

export function clone(s, seed) {
  const c = { ...s, own: s.own.slice(), tech: s.tech.slice(), dev: s.dev.slice(), unrest: s.unrest.slice(), infl: s.infl.slice(), fort: s.fort.slice(),
    f: s.f.map(f => ({ ...f })), g: { ...s.g }, results: s.results.slice(), embargo: s.embargo.slice(), recent: s.recent.slice(), events: [], hist: [], jitter: s.jitter.slice() };
  if (seed !== undefined) {
    c.seed = (seed * 2246822519 + s.year) >>> 0; c.quiet = true; c.manual = false;
    // The future is uncertain: resample the hidden fortune of this branch.
    c.vigor = clamp(s.vigor * 0.5 + (0.68 + rand(c) * 0.5) * 0.5, 0.7, 1.3);
    c.decay = 0.85 + rand(c) * 0.3;
    c.jitter = CRISES.map((k, i) => i < 3 || i < s.crisis ? s.jitter[i] : Math.round((rand(c) - 0.5) * 50));
  }
  return c;
}

function emit(s, type, text, at = -1, w = 1) {
  if (s.quiet) return;
  s.events.push({ n: ++s.ev, y: s.year, type, text, at, w });
  if (s.events.length > 60) s.events.shift();
}

function count(s) {
  for (const f of s.f) { f.n = 0; f.pw = 0; }
  for (let i = 0; i < N; i++) { const f = s.f[s.own[i]]; f.n++; f.pw += 0.3 + s.dev[i] + s.tech[i]; }
  for (const f of s.f) {
    if (f.on && f.n === 0 && f.i !== FOUND) { f.on = false; if (f.i === EMPIRE) emit(s, 'fall', 'The last province of the Galactic Empire goes dark.', 0, 3); else if (f.i <= OUTSIDER) emit(s, 'fall', `${f.name} passes into history.`, f.cap, 2); }
    if (f.on && f.n && s.own[f.cap] !== f.i) { let b = -1; for (let i = 0; i < N; i++) if (s.own[i] === f.i && (b < 0 || s.dev[i] > s.dev[b])) b = i; f.cap = b; }
  }
}

export function measure(s) {
  let know = 0, dev = 0, war = 0, states = 0;
  for (let i = 0; i < N; i++) { know += s.tech[i]; dev += s.dev[i]; war += s.unrest[i]; }
  for (const f of s.f) if (f.on) states++;
  return { y: s.year, found: s.f[FOUND].n / N, empire: s.f[EMPIRE].n / N, other: s.f[OUTSIDER].n / N, know: know / N, dev: dev / N, unrest: war / N, states, chaos: s.g.chaos };
}
function record(s) { if (!s.quiet) { s.hist.push(measure(s)); if (s.hist.length > 400) s.hist.splice(0, 1); } }

function spawn(s, at, radius = 1) {
  let f = s.f.find(f => f.i > OUTSIDER && !f.on);
  if (!f) return null;
  const nm = SUCC[(s.nameIx++ * 7 + Math.floor(rand(s) * 3)) % SUCC.length];
  let name = FORMS[Math.floor(rand(s) * FORMS.length)].replace('%', nm);
  if (s.f.some(o => o.on && o.name.includes(nm))) name = FORMS[Math.floor(rand(s) * FORMS.length)].replace('%', SECTORS[at].name);
  Object.assign(f, { name, on: true, cap: at, aggr: 0.2 + rand(s) * 0.7, str: 0.8 + rand(s) * 0.5, born: s.year, kind: 'state' });
  const from = s.own[at];
  take(s, at, f.i);
  let ring = [at];
  for (let k = 0; k < radius; k++) {
    const nx = [];
    for (const i of ring) for (const j of SECTORS[i].nb) if (s.own[j] === from && j !== 0 && j !== s.f[from].cap && rand(s) < 0.6) { take(s, j, f.i); nx.push(j); }
    ring = nx;
  }
  return f;
}
function take(s, i, f) { s.own[i] = f; s.unrest[i] *= 0.4; s.fort[i] *= 0.5; if (f === FOUND) s.infl[i] = 1; }

function found(s, fi, extra) {
  const f = s.f[fi];
  if (f.on || s.own[f.cap] === FOUND) return;
  f.on = true; f.born = s.year; f.str = 1;
  const from = s.own[f.cap];
  take(s, f.cap, fi);
  for (const id of REALM[fi] || []) { const j = BY_ID[id]; if (s.own[j] === from) take(s, j, fi); }
  for (const j of SECTORS[f.cap].nb) if (s.own[j] === from && !SECTORS[j].named && rand(s) < extra) take(s, j, fi);
}
const REALM = { 2: ['redcorridor', 'loris'], 3: ['s107'], 4: ['lucreza', 's138'], 5: ['glyptal'], 7: ['redstars', 'whassal'] };
// Askone and Korell hold out until their turn in the chronicle.
const held = (o, y) => (o === 6 && y < 136) || (o === 7 && y < 160);

// Which instrument carries the Foundation at a given depth from Terminus.
export function reach(s, d) {
  const g = s.g;
  const faith = g.faith / 100 * clamp(1.25 - d * 5.5, 0, 1);
  const trade = g.trade / 100 * clamp(1.15 - d * 1.6, 0.15, 1) * (0.6 + g.wealth / 200);
  const arms = g.arms / 100 * 0.7;
  const sci = g.tech / 100 * clamp((s.year - 250) / 500, 0.05, 0.8);
  return { faith, trade, arms, sci, total: Math.max(faith, trade, arms, sci) * 0.75 + (faith + trade + arms + sci) * 0.2 };
}
const RB = new Float64Array(10);
function reachTotal(s, d) {
  const g = s.g;
  const faith = g.faith / 100 * clamp(1.25 - d * 5.5), trade = g.trade / 100 * clamp(1.15 - d * 1.6, 0.15, 1) * (0.6 + g.wealth / 200);
  const arms = g.arms / 100 * 0.7, sci = g.tech / 100 * clamp((s.year - 250) / 500, 0.05, 0.8);
  return Math.max(faith, trade, arms, sci) * 0.75 + (faith + trade + arms + sci) * 0.2;
}
export function instrument(s) {
  if (s.year < 50) return 'Isolation';
  if (s.second) return 'Second Empire';
  const r = reach(s, 0.08 + s.f[FOUND].n / N);
  const k = ['faith', 'trade', 'arms', 'sci'].sort((a, b) => r[b] - r[a])[0];
  if (s.year < 75 && k !== 'arms') return 'Balance of power';
  return { faith: 'Spiritual power', trade: 'Commercial power', arms: 'Military power', sci: 'Scientific ascendancy' }[k];
}

export function crisisOdds(s, ci, o) {
  const c = CRISES[ci], stat = c.opts[o][1];
  const g = s.g;
  let p = 0.5 + c.base[o] + (g[stat] - 45) / 100 + (g.unity - 50) / 250 - g.chaos / 200;
  if (c.id === 'c5') p -= 0.08;
  const fav = ['unity', 'tech', 'faith', 'trade', 'arms'][s.doctrine];
  if (fav === stat) p += 0.08;
  return clamp(p, 0.05, 0.97);
}
export function bestOption(s, ci) { let b = 0; for (let o = 1; o < 3; o++) if (crisisOdds(s, ci, o) > crisisOdds(s, ci, b)) b = o; return b; }

export function addStats(s, fx, k = 1) { for (const key in fx) if (key in s.g) s.g[key] = c100(s.g[key] + fx[key] * k); }

export function resolveCrisis(s, o, forced) {
  const ci = s.pending; if (ci < 0) return null;
  const c = CRISES[ci];
  if (!(o >= 0 && o < 3)) o = bestOption(s, ci);
  const p = crisisOdds(s, ci, o);
  const ok = forced === undefined ? rand(s) < p : forced;
  s.pending = -1; s.crisis = ci + 1;
  s.results.push({ ci, o, ok, y: s.year });
  const at = c.at ? BY_ID[c.at] : s.crisisAt ?? 1;
  if (ok) {
    addStats(s, c.opts[o][2]); addStats(s, { chaos: -6 });
    s.vigor = Math.min(1.35, s.vigor + 0.03);
    if (ci === 1) for (let i = 0; i < N; i++) if (s.own[i] >= 2 && s.own[i] <= 5) s.infl[i] = Math.max(s.infl[i], 0.75);
    if (ci === 2) for (let i = 0; i < N; i++) if (s.own[i] === 7) s.infl[i] = 0.95;
    if (ci === 0) s.fort[1] = 1;
    for (let i = 0; i < N; i++) if (s.own[i] !== FOUND && s.infl[i] > 0.05) s.infl[i] = clamp(s.infl[i] + 0.08);
  } else {
    addStats(s, { chaos: 12, unity: -10, wealth: -8, [c.opts[o][1]]: -6 });
    s.vigor = Math.max(0.7, s.vigor - 0.05);
    // lose frontier sectors
    let lost = 0; const lim = Math.ceil(s.f[FOUND].n * 0.15);
    for (let i = N - 1; i > 1 && lost < lim; i--) if (s.own[i] === FOUND) {
      const j = SECTORS[i].nb.find(j => s.own[j] !== FOUND);
      if (j !== undefined && rand(s) < 0.5) { take(s, i, s.own[j]); s.infl[i] = 0.4; lost++; }
    }
  }
  if (c.id === 'c5') { s.outsiderEnd = s.year + (ok ? 5 : 30); if (!ok) { s.fallen = s.year + 25; } }
  emit(s, ok ? 'crisis-won' : 'crisis-lost', `${c.name}: ${c.opts[o][0]} ${ok ? 'prevails' : 'fails'}.`, at, 3);
  count(s);
  return { ci, o, ok, p };
}

function startOutsider(s) {
  // Rises from a mid-rim state somewhere off the Foundation's flank.
  let best = -1, bs = -1;
  for (let i = 2; i < N; i++) {
    const w = SECTORS[i];
    if (s.own[i] === FOUND || w.d < 0.15 || w.d > 0.6) continue;
    const v = rand(s) + s.dev[i] + s.infl[i] * 2;
    if (v > bs) { bs = v; best = i; }
  }
  if (best < 0) return false;
  const f = s.f[OUTSIDER];
  Object.assign(f, { on: true, cap: best, born: s.year, str: 3, aggr: 1 });
  const from = s.own[best];
  for (let i = 0; i < N; i++) if (s.own[i] === from && from !== EMPIRE) take(s, i, OUTSIDER);
  take(s, best, OUTSIDER);
  for (const j of SECTORS[best].nb) if (j !== 0) take(s, j, OUTSIDER);
  s.outsider = s.year; s.crisisAt = best;
  emit(s, 'war', `An unforeseeable conqueror rises at ${SECTORS[best].name}. The Plan cannot see this mind.`, best, 3);
  addStats(s, { chaos: 15 });
  return true;
}

export function step(s) {
  const y = ++s.year, g = s.g;
  // ---- scripted opening, in the shape of the chronicle
  if (y === 30) { found(s, 2, 0.5); emit(s, 'revolt', 'The governor of Anacreon crowns himself king.', BY_ID.anacreon, 2); }
  if (y === 34) { found(s, 3, 0.4); found(s, 4, 0.4); emit(s, 'revolt', 'Smyrno and Konom declare independence.', BY_ID.smyrno, 1); }
  if (y === 38) { found(s, 5, 0.4); emit(s, 'revolt', 'Daribow breaks away. Terminus is cut off from the Empire.', BY_ID.daribow, 2); }
  if (y === 40) { found(s, 6, 0.3); }
  if (y === 70) { found(s, 7, 0.6); emit(s, 'revolt', 'The Korellian Republic casts off Imperial rule.', BY_ID.korell, 1); }
  if (y === 136 && s.f[6].on) { for (let i = 0; i < N; i++) if (s.own[i] === 6) s.infl[i] = Math.max(s.infl[i], 0.8); addStats(s, { trade: 8 }); emit(s, 'trade', 'Traders pry open the markets of Askone.', BY_ID.askone, 1); }

  // ---- Foundation society drifts along its historical course, bent by doctrine
  const doc = DOCTRINES[s.doctrine] || DOCTRINES[0];
  const size = s.f[FOUND].n / N;
  const target = {
    tech: 55 + Math.min(30, y / 25),
    faith: y < 50 ? 15 : y < 140 ? 70 : Math.max(20, 70 - (y - 140) / 4),
    trade: y < 100 ? 15 : y < 160 ? 15 + (y - 100) : y < 420 ? 72 : 50,
    arms: 10 + Math.min(35, y / 12) + size * 20,
    unity: 62 - size * 25,
    wealth: 15 + size * 90 + g.trade * 0.3,
  };
  for (let q = 0; q < 6; q++) { const k = STATS[q], gr = doc.grow[k] || 0; g[k] = c100(g[k] + (target[k] - g[k]) * 0.015 + gr * 0.5 * (gr > 0 ? 1 - g[k] / 110 : 1)); }
  // A doctrine in season leaves institutions that outlast it.
  const season = fitness(s.doctrine, y);
  if (s.doctrine && s.doctrine !== 4 && !s.second) s.vigor = clamp(s.vigor + (season > 1.2 ? 0.0003 : season < 0.95 ? -0.0005 : 0), 0.7, 1.35);
  if (s.doctrine === 4) g.chaos = c100(g.chaos + 0.14);
  else if (s.doctrine === 0) g.chaos = c100(g.chaos - 0.05);
  else if (fitness(s.doctrine, y) < 0.9) g.chaos = c100(g.chaos + 0.1);
  g.chaos = c100(g.chaos - 0.03 - g.chaos * 0.004 + (g.unity < 30 ? 0.08 : 0));

  // ---- crises
  if (s.pending >= 0) {
    if (!s.manual || ++s.pendingT > (s.waitYears || 40)) resolveCrisis(s, s.autoPick >= 0 ? s.autoPick : bestOption(s, s.pending));
  } else if (s.crisis < CRISES.length && !s.second) {
    const c = CRISES[s.crisis], at = c.year + s.jitter[s.crisis];
    if (c.id === 'c5' && !s.outsider && y >= at - 12) { if (rand(s) < 0.25 - g.chaos / 100 || !startOutsider(s)) { s.outsider = -1; } }
    if (y >= at) {
      if (c.id === 'c5' && s.outsider <= 0) { s.results.push({ ci: s.crisis, o: 0, ok: true, y, skip: true }); s.crisis++; }
      else {
        s.pending = s.crisis; s.pendingT = 0; s.autoPick = -1;
        if (!c.at && c.id !== 'c5') s.crisisAt = frontier(s);
        emit(s, 'crisis', `Seldon Crisis: ${c.name}.`, c.at ? BY_ID[c.at] : s.crisisAt, 3);
        if (!s.manual) {
          // History usually, not always, finds the right door.
          const b = bestOption(s, s.pending);
          resolveCrisis(s, rand(s) < 0.8 ? b : Math.floor(rand(s) * 3));
        }
      }
    }
  }

  // ---- the Empire contracts
  s.coh = clamp(s.coh - (y < 60 ? 0.0025 : 0.002) * s.decay * (y > 15 ? 1 : 0.2));
  const front = 102 - 85 * (1 - s.coh) - (s.sack ? Math.min(30, (y - s.sack) * 0.4) : 0);
  if (!s.sack && y >= s.sackAt && s.f[EMPIRE].on) {
    s.sack = y; s.coh *= 0.8; s.dev[0] = 0.25; s.tech[0] = 0.5;
    emit(s, 'fall', 'The Great Sack of Trantor. Forty billion lives\' inheritance burns; the metal world falls silent.', 0, 3);
    for (let k = 0; k < 3; k++) { const i = Math.floor(rand(s) * N); if (s.own[i] === EMPIRE && i) spawn(s, i, 2); }
  }

  // ---- the Unforeseen
  const out = s.f[OUTSIDER];
  if (out.on && s.outsiderEnd && y >= s.outsiderEnd) {
    for (let i = 0; i < N; i++) if (s.own[i] === OUTSIDER) {
      if (s.infl[i] > 0.6 || SECTORS[i].d < 0.12) take(s, i, FOUND);
    }
    let guard = 0;
    for (let i = 0; i < N && guard < 6; i++) if (s.own[i] === OUTSIDER) { if (!spawn(s, i, 2)) break; guard++; }
    const heir = s.f.find(f => f.on && f.i > OUTSIDER);
    for (let i = 0; i < N; i++) if (s.own[i] === OUTSIDER) take(s, i, heir ? heir.i : s.f[EMPIRE].on ? EMPIRE : FOUND);
    if (heir) heir.on = true;
    emit(s, 'fall', 'The conqueror is gone. The Union of Worlds splinters and the Plan resumes.', out.cap, 3);
    s.outsiderEnd = 0;
  }

  count(s);
  const F = s.f[FOUND];
  const expand = y < 50 ? 0 : (RATE * s.vigor * (0.55 + g.unity / 110) * (1 - g.chaos / 180)) * (s.fallen > y ? 0.1 : 1);
  // A growing frontier touches more worlds each year; administration costs hold the pace down.
  let edge = 0;
  if (expand > 0) for (let i = 0; i < N; i++) if (s.own[i] !== FOUND) { const nb = SECTORS[i].nb; for (let q = 0; q < nb.length; q++) if (s.own[nb[q]] === FOUND) { edge++; break; } }
  const drag = 6 / (4 + edge);
  const fit = fitness(s.doctrine, y) * (s.doctrine === 0 && g.chaos > 20 ? 1.1 : 1);
  for (let b = 0; b < 10; b++) RB[b] = fit * expand * drag * (0.25 + reachTotal(s, b / 10 + 0.05) * 1.6) * (y < 300 ? 3.2 : Math.max(0.6, 1.9 - size * 1.6 - (y - 300) / 2000));
  const own = s.own, infl = s.infl;

  for (let i = 0; i < N; i++) {
    const w = SECTORS[i], o = s.own[i], f = s.f[o];
    s.fort[i] *= 0.97;
    if (o === FOUND) {
      s.tech[i] += (0.6 + g.tech / 250 - s.tech[i]) * 0.05;
      s.dev[i] += (clamp(w.rich + 0.25 + g.wealth / 400) - s.dev[i]) * 0.03;
      s.unrest[i] = clamp(s.unrest[i] + ((1 - g.unity / 100) * 0.35 + g.chaos / 300 + (s.second ? s.era : 0) - s.unrest[i]) * 0.05);
      s.infl[i] = 1;
      continue;
    }
    if (o === EMPIRE) {
      const over = (w.r - front) / 20;
      s.tech[i] -= 0.0006 * s.decay;
      s.dev[i] -= 0.0004;
      s.unrest[i] = clamp(s.unrest[i] + 0.004 + (over > 0 ? over * 0.02 : -0.006) - s.fort[i] * 0.02);
      if (i !== 0 && over > 0 && s.unrest[i] > 0.5 && rand(s) < 0.08 && !(w.d < 0.2 && y < 45)) {
        const j = w.nb.find(j => s.own[j] > FOUND && s.own[j] !== OUTSIDER);
        if (j !== undefined && rand(s) < 0.55) take(s, i, s.own[j]);
        else { const nf = spawn(s, i, y < 120 ? 1 : 1 + (rand(s) < 0.5 ? 1 : 0)); if (nf) { if (rand(s) < 0.5) emit(s, 'revolt', `${w.name} renounces Trantor. The ${nf.name} is proclaimed.`, i, 1); } else if (j !== undefined) take(s, i, s.own[j]); }
        continue;
      }
    } else {
      // Successor states forget.
      const floor = o === OUTSIDER ? 0.6 : 0.12 + 0.2 * (1 - w.r / 100);
      s.tech[i] += (floor - s.tech[i]) * (s.tech[i] > floor ? 0.015 : 0.004);
      const emb = s.embargo[o] > y;
      s.dev[i] = clamp(s.dev[i] + ((w.rich * (0.45 + s.tech[i] * 0.6)) - s.dev[i]) * 0.02 - (emb ? 0.02 : 0), 0.05, 1);
      const age = y - f.born;
      const goal = 0.15 + f.n * 0.012 + Math.min(age, 300) * 0.0008 + (1 - f.str) * 0.4 + (emb ? 0.5 : 0);
      s.unrest[i] = clamp(s.unrest[i] + (goal - s.unrest[i]) * 0.04);
    }

    // Foundation influence
    if (expand > 0) {
      let src = 0, near = 0; const nb = w.nb;
      for (let q = 0; q < nb.length; q++) { const j = nb[q]; if (own[j] === FOUND) { src += 1; near++; } else if (infl[j] > 0.3) src += infl[j] * 0.25; }
      if (src > 0) {
        let res = o === EMPIRE ? 0.35 + (1 - s.coh) * 0.6 : o === OUTSIDER ? 0.05 : 1.1 - f.str * 0.3 + s.unrest[i] * 0.6;
        if (s.embargo[o] > y) res += 0.8;
        if (o >= 2 && o <= 5 && y < 80) res *= 0.3;
        infl[i] = Math.min(held(o, y) ? 0.9 : 1, infl[i] + RB[w.b] * Math.min(2, 0.6 + src * 0.5) * res);
        if (s.infl[i] >= 1 && (near > 0 || s.infl[i] >= 1 && w.nb.some(j => s.infl[j] > 0.5))) {
          take(s, i, FOUND);
          if (w.named || rand(s) < 0.08) emit(s, 'join', i === 0 ? 'Trantor receives the Foundation. The centre and the rim are joined.' : `${w.name} joins the Foundation.`, i, i === 0 ? 3 : w.named ? 2 : 1);
          continue;
        }
      } else s.infl[i] *= 0.995;
    }
  }

  // ---- wars among the powers
  const wars = 3;
  for (let k = 0; k < wars; k++) {
    const i = Math.floor(rand(s) * N), w = SECTORS[i];
    const j = w.nb[Math.floor(rand(s) * w.nb.length)];
    const a = s.own[i], b = s.own[j];
    if (a === b || a === FOUND) continue;
    const A = s.f[a], B = s.f[b];
    if (rand(s) > A.aggr) continue;
    if (a === EMPIRE && s.coh < 0.5) continue;
    let pa = (0.4 + s.tech[i] + s.dev[i] * 0.5) * A.str * (1 + Math.min(A.n, 30) / 30) * (s.embargo[a] > y ? 0.5 : 1);
    let pb = (0.4 + s.tech[j] + s.dev[j] * 0.5) * B.str * (1 + Math.min(B.n, 30) / 30) * (1.3 + s.fort[j] * 3) * (s.embargo[b] > y ? 0.5 : 1);
    if (b === FOUND) {
      pb *= 1.6 + g.arms / 40 + g.tech / 80 + (y < 80 ? 3 : 0);
      if (j === 1) continue;
    }
    if (b <= 7 && b >= 2 && y < 160 && a !== OUTSIDER) pb *= 2;
    if (held(b, y)) continue;
    if (j === 0) pb *= 3;
    s.dev[j] = Math.max(0.05, s.dev[j] - 0.01);
    if (rand(s) < 0.35 * pa / (pa + pb)) {
      take(s, j, a); s.unrest[j] = 0.3;
      if (b === FOUND) { s.infl[j] = 0.5; emit(s, 'war', `${A.name} seizes ${SECTORS[j].name} from the Foundation.`, j, 2); }
      else if (rand(s) < 0.06 || SECTORS[j].named) emit(s, 'war', `${A.name} takes ${SECTORS[j].name} from ${B.name}.`, j, 1);
    }
  }
  // The Unforeseen conquers by conversion.
  if (out.on && (!s.outsiderEnd || y < s.outsiderEnd)) {
    const grab = [];
    for (let i = 2; i < N; i++) {
      if (s.own[i] === OUTSIDER || SECTORS[i].r < 30 || out.n + grab.length > 45) continue;
      if (SECTORS[i].nb.some(j => s.own[j] === OUTSIDER) && rand(s) < (s.own[i] === FOUND ? 0.3 : 0.16) * (1 - s.fort[i] * 0.8)) grab.push(i);
    }
    for (const j of grab) { const was = s.own[j]; take(s, j, OUTSIDER); s.infl[j] = was === FOUND ? 0.9 : Math.min(s.infl[j], 0.5); }
  }
  // Military doctrine conquers outright.
  if (y > 60 && g.arms > 45 && rand(s) < (g.arms - 40) / 400) {
    const i = frontier(s);
    if (i > 1 && s.own[i] !== OUTSIDER && !held(s.own[i], y)) { take(s, i, FOUND); s.dev[i] *= 0.85; g.chaos = c100(g.chaos + 0.6); if (rand(s) < 0.2) emit(s, 'war', `Foundation fleets occupy ${SECTORS[i].name}.`, i, 1); }
  }
  // Fragmentation of overstretched or restless states.
  if (y % 5 === 0) {
    const i = 2 + Math.floor(rand(s) * (N - 2)), o = s.own[i];
    if (o > OUTSIDER && s.unrest[i] > 0.55 && s.f[o].n > 5) { const old = s.f[o].name; const nf = spawn(s, i, 1); if (nf) emit(s, 'revolt', `${nf.name} breaks from ${old}.`, i, 1); }
    if (o === FOUND && s.unrest[i] > 0.6 && rand(s) < 0.5) { const nf = spawn(s, i, 1); if (nf) { for (let q = 0; q < N; q++) if (s.own[q] === nf.i) s.infl[q] = 0.3; emit(s, 'revolt', `Secession! ${nf.name} leaves the Foundation.`, i, 2); } }
    for (const f of s.f) if (f.on && f.i > FOUND && f.i !== OUTSIDER) f.str = clamp(f.str + (rand(s) - 0.52) * 0.05, 0.5, 1.5);
  }
  count(s);

  // ---- the Second Empire, and what follows it
  if (!s.second && F.n >= N * 0.6) {
    s.second = y; s.pending = -1;
    F.name = 'Second Empire';
    emit(s, 'second', `The Second Galactic Empire is proclaimed in ${y} F.E.`, 1, 3);
    addStats(s, { unity: 20, chaos: -30 });
  }
  if (s.second) {
    // Even renewal ages. Long cycles of confidence and fatigue.
    const t = y - s.second;
    s.era = 0.12 * ((t % 600) / 600) + (g.unity < 40 ? 0.1 : 0);
    if (t > 0 && t % 600 === 0) { emit(s, 'crisis-won', 'A renewal of the Second Empire sweeps away six centuries of habit.', 1, 3); addStats(s, { unity: 25, tech: 10 }); }
    if (t % 600 === 450) { emit(s, 'crisis', 'Stagnation creeps through the ministries of the Second Empire.', F.cap, 2); addStats(s, { unity: -20 }); }
  }
  if (y % 10 === 0) record(s);
  if (s.recent.length && y - s.recent[0].y > T.concordWindowYears) s.recent = s.recent.filter(r => y - r.y <= T.concordWindowYears);
}

export function frontier(s) {
  let best = -1, bv = -1;
  const off = Math.floor(rand(s) * N);
  for (let k = 0; k < N; k++) {
    const i = (k + off) % N;
    if (s.own[i] === FOUND) continue;
    if (!SECTORS[i].nb.some(j => s.own[j] === FOUND)) continue;
    const v = s.infl[i] + rand(s) * 0.5;
    if (v > bv) { bv = v; best = i; }
  }
  return best < 0 ? 1 : best;
}

// ---- player influence
export function canAct(s, a, i) {
  if (!(i >= 0 && i < N) || !ACTS[a]) return 'Choose a sector.';
  const o = s.own[i], id = ACTS[a].id;
  if (id === 'subvert' && o === FOUND) return 'That sector is already ours.';
  if (id === 'embargo') {
    if (o === FOUND) return 'Choose a rival realm to embargo.';
    if (o === EMPIRE) return 'The Empire is too vast to embargo.';
    let dep = 0; for (let k = 0; k < N; k++) if (s.own[k] === o) dep = Math.max(dep, s.infl[k]);
    if (dep < 0.25) return 'They do not depend on us yet. Build influence first.';
  }
  if ((id === 'enlighten' || id === 'trade') && s.year < 50 && o !== FOUND && SECTORS[i].d > 0.2) return 'Before the first crisis the Foundation reaches only its neighbours.';
  return '';
}

export function act(s, a, i, who = 0) {
  if (canAct(s, a, i)) return null;
  const id = ACTS[a].id, w = SECTORS[i], o = s.own[i];
  let k = 1, concord = false;
  if (FEEL.concord && s.recent.some(r => r.who !== who && (r.i === i || w.nb.includes(r.i)))) { k += T.concordBonus; concord = true; }
  s.recent.push({ i, who, y: s.year }); if (s.recent.length > 12) s.recent.shift();
  const g = s.g;
  switch (id) {
    case 'enlighten':
      if (o === FOUND) { s.unrest[i] = 0; addStats(s, { tech: 1.5 * k, unity: 1.5 * k }); for (const j of w.nb) if (s.own[j] !== FOUND) s.infl[j] = clamp(s.infl[j] + 0.12 * k); }
      else { s.infl[i] = clamp(s.infl[i] + 0.3 * k); s.tech[i] = clamp(s.tech[i] + 0.05); for (const j of w.nb) if (s.own[j] !== FOUND) s.infl[j] = clamp(s.infl[j] + 0.1 * k); addStats(s, s.year < 150 ? { faith: 1.5 * k } : { tech: 1 * k }); }
      break;
    case 'trade':
      s.dev[i] = clamp(s.dev[i] + 0.1 * k);
      if (o !== FOUND) { s.infl[i] = clamp(s.infl[i] + 0.22 * k); for (const j of w.nb) if (s.own[j] !== FOUND) s.infl[j] = clamp(s.infl[j] + 0.08 * k); }
      addStats(s, { trade: 2 * k, wealth: 2 * k });
      break;
    case 'fortify':
      s.fort[i] = clamp(s.fort[i] + 0.8 * k); for (const j of w.nb) if (s.own[j] === o) s.fort[j] = clamp(s.fort[j] + 0.4 * k);
      if (o === FOUND) { addStats(s, { arms: 2 * k, unity: 0.5 }); s.unrest[i] *= 0.5; }
      break;
    case 'subvert':
      s.unrest[i] = clamp(s.unrest[i] + 0.45 * k); for (const j of w.nb) if (s.own[j] === o) s.unrest[j] = clamp(s.unrest[j] + 0.15 * k);
      if (o !== EMPIRE) s.f[o].str = Math.max(0.5, s.f[o].str - 0.08 * k); else s.coh = clamp(s.coh - 0.01 * k);
      if (s.unrest[i] > 0.85 && i !== s.f[o].cap && o !== OUTSIDER) {
        if (s.infl[i] > 0.4) take(s, i, FOUND);
        else { const nf = spawn(s, i, 1); if (nf) emit(s, 'revolt', `Whispers become banners: ${nf.name} rises at ${w.name}.`, i, 2); }
      }
      g.chaos = c100(g.chaos + 0.5);
      break;
    case 'embargo':
      s.embargo[o] = s.year + Math.round(15 * k);
      for (let q = 0; q < N; q++) if (s.own[q] === o) s.infl[q] = clamp(s.infl[q] + 0.1 * k);
      emit(s, 'trade', `Embargo: Foundation trade with ${s.f[o].name} ceases.`, i, 2);
      break;
  }
  // Early influence still needs the first crisis behind it before worlds join.
  count(s);
  return { id, i, concord };
}

export function setDoctrine(s, d) { if (DOCTRINES[d]) { s.doctrine = d; return true; } return false; }

// Advance a fresh history along the chronicle's path to a given year.
export function advanceCanon(s, year) {
  const m = s.manual; s.manual = true;
  while (s.year < year) { step(s); if (s.pending >= 0) resolveCrisis(s, 0, true); }
  s.manual = m;
  return s;
}
export function atYear(year, seed = 7, fx) {
  const s = create(seed);
  s.vigor = 1; s.decay = 1;
  advanceCanon(s, year);
  if (fx) addStats(s, fx);
  return s;
}
// The doctrine that best suits the age.
export function advised(s) {
  if (s.g.chaos > 30) return 0;
  const y = s.year; return y < 50 ? 0 : y < 130 ? 2 : y < 450 ? 3 : 1;
}

export function score(s) {
  const won = s.results.filter(r => r.ok && !r.skip).length;
  const early = s.second ? Math.max(0, 1600 - s.second) * 10 : 0;
  return Math.max(0, Math.round(s.f[FOUND].n * 20 + won * 400 + early + (100 - s.g.chaos) * 5));
}
