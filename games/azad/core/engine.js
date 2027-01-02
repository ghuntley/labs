// The rules of one great board of Azad. State is plain data; every change goes
// through act(), which validates first and returns the events it caused.
import { TERRAIN, PLAIN, FOREST, MARSH, WATER, ASH, WALL, GRID, BLOOM, FIRE, KINDS, K, STRAINS, SENSES, BLOOMS, CARDS, C, BOARDS, PREMISES, edge, FIRE_E, WATER_E, EARTH, AIR, LIFE } from './data.js';
import { makeBoard, geometry, rng, shuffle, sizeFor } from './board.js';
import { R, ordersFor, roundsFor, armyFor } from './rules.js';

export const geo = s => geometry(s.rad);
export const kind = p => KINDS[p.k];
export const creed = (s, o) => PREMISES[s.pl[o].pr];
export const rules = s => BOARDS[s.board];

// ---------------------------------------------------------------- setup
function rand(s) { const r = rng(s.rs); r.set(s.rs); const v = r(); s.rs = r.get(); return v; }
const rint = (s, n) => Math.floor(rand(s) * n);

export function deckFor(board, r) {
  const d = [];
  for (let i = 0; i < CARDS.length; i++) {
    const c = CARDS[i];
    if (c.kind === 'el' && board !== 2) continue;
    const n = c.kind === 'el' ? c.n : board === 2 ? Math.min(1, c.n) : c.n;
    for (let j = 0; j < n; j++) d.push(i);
  }
  return shuffle(d, r);
}

/**
 * cfg: { seed, board, rounds, rad, style, players: [{ name, pr, army, reserve, cards, hand, pts, adv, orders, bio, read, ai }],
 *        order: [seat...], pacts: [[a,b,until]], dice, bare }
 */
export function createGame(cfg) {
  const n = cfg.players.length, board = cfg.board ?? 0;
  const B = makeBoard({ seed: cfg.seed ?? 1, board, players: n, rad: cfg.rad ?? sizeFor(n), style: cfg.style });
  const r = rng((cfg.hidden ?? cfg.seed ?? 1) * 31 + 7);
  const s = {
    v: 1, seed: cfg.seed ?? 1, board, rad: B.rad, rs: (r() * 4294967296) >>> 0,
    ter: Array.from(B.ter), hgt: Array.from(B.hgt), crux: Array.from(B.crux), own: new Array(B.g.n).fill(-1), burn: {},
    homes: B.homes.slice(), cruxes: B.cruxes.slice(),
    round: 1, rounds: cfg.rounds ?? roundsFor(n), dice: cfg.dice ?? BOARDS[board].dice,
    order: cfg.order ? cfg.order.slice() : [...Array(n).keys()], turn: 0, cur: 0,
    ord: 0, cardsLeft: 0, depLeft: 0, readLeft: 0,
    pl: [], pcs: [], nid: 1, traps: [], pacts: [], offers: [], quo: [], over: false, why: '', acts: 0,
    flags: { ...(cfg.flags || {}) },
  };
  s.cur = s.order[0];
  cfg.players.forEach((c, i) => {
    const pr = c.pr ?? 2, P = PREMISES[pr], adv = c.adv || 0;
    const pl = { name: c.name || `Player ${i + 1}`, pr, pts: c.pts || 0, hand: [], deck: deckFor(board, r), res: [], out: false,
      orders: c.orders ?? ordersFor(n), bonus: adv >= 3 ? 1 : 0, read: c.read ?? (P.grow ? 2 : 1), kills: 0, spared: 0, lost: 0, ai: c.ai || null,
      team: c.team ?? -1, grudge: new Array(n).fill(0), trust: 0, inc: 0, who: c.who || '', edge: c.edge || 0 };
    s.pl.push(pl);
    if (c.hand) pl.hand = c.hand.map(x => (typeof x === 'string' ? C[x] : x));
    else if (!cfg.bare) {
      const k = R.hand + (P.cards || 0) + (c.cards || 0) + Math.max(0, Math.min(3, adv)) - (n > 4 ? 1 : 0);
      // every hand opens with at least one trap, and on Becoming with elements
      const take = f => { const j = pl.deck.findIndex(f); if (j >= 0) pl.hand.push(pl.deck.splice(j, 1)[0]); };
      take(x => CARDS[x].kind === 'trap');
      if (board === 2) { take(x => CARDS[x].kind === 'el'); take(x => CARDS[x].kind === 'el'); }
      while (pl.hand.length < Math.min(R.handMax, k) && pl.deck.length) pl.hand.push(pl.deck.pop());
    }
    for (const x of c.extra || []) pl.hand.push(C[x]);
    for (const cell of B.g.within(B.homes[i], cfg.bare ? -1 : 1)) if (holdable(s, cell)) s.own[cell] = i;
  });
  if (!cfg.bare) cfg.players.forEach((c, i) => {
    let army = (c.army || armyFor(n)).slice();
    const adv = c.adv || 0;
    if (adv >= 1) army.push('troop');
    if (adv >= 2) army.push('lancer');
    if (adv >= 4) army.push('breaker');
    if (adv <= -1) { const j = army.lastIndexOf('troop'); if (j >= 0) army.splice(j, 1); }
    if (adv <= -2) { const j = army.indexOf('snare'); if (j >= 0) army.splice(j, 1); }
    if (PREMISES[s.pl[i].pr].grow && !c.army) army.splice(5, 0, 'seed');
    if (c.bio === -1) army = army.map(k => (k === 'seed' ? 'troop' : k));
    if (c.bio === 1) { const j = army.lastIndexOf('troop'); if (j >= 0) army[j] = 'seed'; }
    const keep = c.reserve ?? BOARDS[board].deploy;
    const cut = Math.max(1, army.length - (n > 4 ? Math.min(keep, 1) : keep));
    army.slice(0, cut).forEach((k, j) => {
      let cell = -1;
      const twinOf = n === 2 && i === 1 ? s.pcs[j] : null; // mirror the first army in a duel
      if (twinOf && twinOf.o === 0 && twinOf.k === K[k]) { const t = B.g.at(-B.g.q[twinOf.c], -B.g.r[twinOf.c]); if (t >= 0 && !at(s, t) && canStand(s, KINDS[K[k]], t)) cell = t; }
      if (cell < 0) cell = deploySpot(s, i, K[k]);
      if (cell >= 0) addPiece(s, i, K[k], cell, { h: j & 1 }); else s.pl[i].res.push(K[k]);
    });
    for (const k of army.slice(cut)) s.pl[i].res.push(K[k]);
  });
  for (const [a, b, until] of cfg.pacts || []) s.pacts.push({ a, b, until: until ?? 99, sworn: 1 });
  beginTurn(s, []);
  return s;
}

function deploySpot(s, o, k) {
  const g = geo(s), h = s.homes[o], c = g.at(0, 0), K_ = KINDS[k];
  const back = K_.premise || K_.source ? 1 : K_.charge || K_.sight || K_.ghost ? -1 : 0;
  const occ = occupancy(s);
  let best = -1, bv = 1e9;
  for (const cell of g.within(h, 3)) {
    if (occ[cell] || !canStand(s, K_, cell)) continue;
    const v = g.d(cell, h) * 3 + back * (g.d(h, c) - g.d(cell, c)) * 2 + (s.crux[cell] ? 5 : 0) + (((g.q[cell] * 31 + g.r[cell] * 17) & 7) / 8) * 0.5;
    if (v < bv) { bv = v; best = cell; }
  }
  return best;
}

export function addPiece(s, o, k, cell, extra = {}) {
  const g = geo(s), K_ = KINDS[k];
  const p = { id: s.nid++, o, k, c: cell, m: K_.mor, f: g.dir(cell, g.at(0, 0)), h: (s.nid + o) & 1, a: 0, st: 0, sap: 0, up: 0, age: 0, ...extra };
  if (k === K.seed) {
    if (p.sn === undefined) p.sn = rint(s, 4);
    if (p.kn === undefined) { const first = rint(s, 3); p.kn = 1 << first; if (s.pl[o].read > 1) p.kn |= 1 << ((first + 1) % 3); if (s.pl[o].read > 2) p.kn = 7; }
  }
  if (K_.life && p.life === undefined) p.life = K_.life;
  s.pcs.push(p);
  if (holdable(s, cell) && !(K_.ghost && s.ter[cell] === FOREST)) s.own[cell] = o;
  return p;
}

// ---------------------------------------------------------------- queries
export const holdable = (s, c) => TERRAIN[s.ter[c]].worth > 0;
export const piece = (s, id) => { for (const p of s.pcs) if (p.id === id) return p; return null; };
export const at = (s, c) => { for (const p of s.pcs) if (p.c === c) return p; return null; };
export function occupancy(s) { const o = new Int32Array(s.ter.length); for (let i = 0; i < s.pcs.length; i++) o[s.pcs[i].c] = i + 1; return o; }
export const alive = s => s.pl.map((p, i) => i).filter(i => !s.pl[i].out);
export function allied(s, a, b) {
  if (a === b) return true;
  for (const p of s.pacts) if ((p.a === a && p.b === b) || (p.a === b && p.b === a)) return true;
  return false;
}
export const hostile = (s, a, b) => a !== b && !allied(s, a, b);
export const phase = s => Math.min(2, Math.floor(((s.round - 1) * 3) / s.rounds));
export const shaken = p => p.m * 2 <= KINDS[p.k].mor;
export const maxMor = p => KINDS[p.k].mor;

export function canStand(s, K_, c) { return s.ter[c] !== WATER || !!(K_.swim || K_.fly); }
export function stepCost(s, K_, a, b) {
  if (K_.fly) return 1;
  const t = s.ter[b];
  if (t === WATER) return K_.swim ? 1 : 99;
  let cost = TERRAIN[t].cost;
  if (K_.swim && t === MARSH) cost = 1;
  if (K_.ghost && t === FOREST) cost = 1;
  if (s.hgt[b] > s.hgt[a]) cost += 1;
  return cost;
}
export function moveOf(s, p) {
  const K_ = KINDS[p.k];
  let m = K_.mv + (creed(s, p.o).mv || 0);
  if (!K_.bio && s.ter[p.c] === GRID) m += 1;
  if (p.up) m += 1;
  return m;
}

// Is this piece hidden from `viewer`?
export function sightOf(s, p) { const K_ = KINDS[p.k]; return K_.sight ? K_.sight + (s.hgt[p.c] > 0 ? 1 : 0) : 0; }
export function watched(s, viewer, c) {
  const g = geo(s);
  for (const q of s.pcs) if (KINDS[q.k].sight && !q.st && allied(s, q.o, viewer) && g.d(q.c, c) <= sightOf(s, q)) return true;
  return false;
}
export function hiddenFrom(s, p, viewer) {
  if (viewer < 0 || !KINDS[p.k].ghost || s.ter[p.c] !== FOREST || p.exp || allied(s, p.o, viewer)) return false;
  const g = geo(s);
  for (const q of s.pcs) if (allied(s, q.o, viewer) && g.d(q.c, p.c) <= 1) return false;
  return !watched(s, viewer, p.c);
}
export const lurking = (s, p) => !!KINDS[p.k].ghost && s.ter[p.c] === FOREST && !p.exp;

// Cells a piece can reach: Map cell -> {cost, prev}. `viewer` limits what blocks the way.
export function reach(s, p, viewer = p.o, budget = moveOf(s, p)) {
  const g = geo(s), K_ = KINDS[p.k], n = g.n;
  const occ = new Int16Array(n);
  const zoc = new Uint8Array(n);
  for (const q of s.pcs) {
    if (q === p) continue;
    if (hiddenFrom(s, q, viewer)) continue;
    const foe = hostile(s, q.o, p.o);
    occ[q.c] = foe ? 2 : 1;
    if (foe && KINDS[q.k].snare && !q.st) for (let d = 0; d < 6; d++) { const j = g.nb[q.c * 6 + d]; if (j >= 0) zoc[j] = 1; }
  }
  const cost = new Int16Array(n).fill(999), prev = new Int16Array(n).fill(-1);
  cost[p.c] = 0;
  const buckets = [[p.c]];
  for (let b = 0; b <= budget; b++) {
    const list = buckets[b]; if (!list) continue;
    for (const c of list) {
      if (cost[c] !== b) continue;
      if (c !== p.c && zoc[c]) continue;
      for (let d = 0; d < 6; d++) {
        const j = g.nb[c * 6 + d];
        if (j < 0 || (occ[j] === 2 && !K_.fly)) continue;
        let w = stepCost(s, K_, c, j);
        if (w >= 99) continue;
        if (c === p.c && w > budget) w = budget; // one step is always allowed
        const nc = b + w;
        if (nc > budget || nc >= cost[j]) continue;
        cost[j] = nc; prev[j] = c;
        (buckets[nc] ||= []).push(j);
      }
    }
  }
  return { cost, prev, occ, ok: c => c >= 0 && c < n && cost[c] < 999 && !occ[c] };
}
export function pathTo(rc, from, to) { const out = []; for (let c = to; c !== from && c >= 0; c = rc.prev[c]) out.push(c); return out.reverse(); }

// ---------------------------------------------------------------- combat
export function flank(s, def, from) {
  const g = geo(s), d = g.dir(def.c, from);
  let rel = (d - def.f + 6) % 6; // 1,2 anticlockwise (left)
  if (def.h) rel = (6 - rel) % 6; // normalise so 1,2 is the weak side
  return rel === 0 || rel === 5 ? 0 : rel === 1 ? R.flankWeak : rel === 2 ? R.weakRear : rel === 4 ? R.flankStrongRear : R.rear;
}

// Breakdown of a clash with attacker standing on `from`, having moved `moved` cells.
export function clash(s, A, D, from = A.c, moved = 0, detail = false) {
  const g = geo(s), ka = KINDS[A.k], kd = KINDS[D.k], ca = creed(s, A.o), cd = creed(s, D.o), ph = phase(s), B = BOARDS[s.board];
  const parts = detail ? [] : null;
  let a = ka.atk + R.initiative, d = kd.def;
  const add = (side, label, v) => { if (!v) return; if (side) d += v; else a += v; if (parts) parts.push([side, label, v]); };
  if (parts) { parts.push([0, 'Attack', a]); parts.push([1, 'Defence', d]); }
  add(0, 'Creed', ca.atk || 0);
  add(0, 'Fortune', s.pl[A.o].edge || 0); add(1, 'Fortune', s.pl[D.o].edge || 0);
  add(0, 'Season', ka.curve[ph]); add(1, 'Season', kd.curve[ph]);
  add(0, 'Harmonic', ka.harm[s.ter[from]] || 0); add(1, 'Harmonic', kd.harm[s.ter[D.c]] || 0);
  const cover = TERRAIN[s.ter[D.c]].cover;
  add(1, 'Cover', ka.siege && cover > 0 ? 0 : cover);
  add(1, 'Form', B.def);
  if (cd.hold && s.own[D.c] === D.o) add(1, 'Creed', cd.hold);
  const dh = s.hgt[from] - s.hgt[D.c];
  if (dh > 0) add(0, 'High ground', R.highGround); else if (dh < 0) add(1, 'High ground', R.highGround);
  const fl = flank(s, D, from);
  add(0, 'Flank', fl + (fl && ca.guile ? 1 : 0));
  if (ka.charge) add(0, 'Momentum', Math.min(2, moved >> 1));
  if (ka.ghost && (A.amb || lurking(s, A))) add(0, 'Ambush', 2);
  if (ka.snare && (kd.charge || kd.fly)) add(0, 'Snare', 2);
  if (kd.snare && (ka.charge || ka.fly)) add(1, 'Snare', 2);
  let sup = 0, guard = 0, eye = 0, tied = 0;
  for (const q of s.pcs) {
    if (q === A || q === D) continue;
    const kq = KINDS[q.k], dd = g.d(q.c, D.c), da = g.d(q.c, from);
    if (allied(s, q.o, A.o)) {
      if (dd === 1 && kq.atk > 0) sup++;
      if (s.board === 2 && da === 1 && dd !== 1) sup += 0.5;
      if (kq.sight && dd <= 2) eye = 1;
    } else if (allied(s, q.o, D.o)) {
      if (dd === 1 && (s.board === 2 || cd.link)) guard++;
      if (kq.snare && da === 1 && !q.st) tied = 1;
    }
  }
  add(0, 'Support', Math.min(R.supportMax, Math.floor(sup) * R.support) + (ca.link && sup >= 1 ? 1 : 0));
  add(1, 'Support', Math.min(1, guard) + (cd.link && guard > 1 ? 1 : 0));
  if (ca.grow && ka.bio && A.k !== K.seed) add(0, 'Creed', 1);
  if (cd.grow && kd.bio && D.k !== K.seed) add(1, 'Creed', 1);
  add(0, 'Observed', eye);
  add(0, 'Tied up', -tied);
  if (shaken(A)) add(0, 'Shaken', -R.shakenPenalty);
  if (shaken(D)) add(1, 'Shaken', -R.shakenPenalty);
  if (A.sap) add(0, 'Sapped', -2); if (D.sap) add(1, 'Sapped', -2);
  if (A.up) add(0, 'Feint', 1);
  if (s.board === 2) { const e = edge(ka.el, kd.el); if (e > 0) add(0, 'Element', R.elementEdge); else if (e < 0) add(1, 'Element', R.elementEdge); }
  return { a, d, m: a - d, parts };
}

// Outcome for a given margin.
export function outcome(m) {
  if (m >= 0) return [Math.min(R.maxDamage, 2 + (m >> 1)), m >= 3 ? 0 : 1];
  return [m >= -2 ? 1 : 0, Math.min(R.maxBack, 1 + ((-m) >> 1))];
}
// Distribution of (d3 - d3).
export const DICE = [[-2, 1 / 9], [-1, 2 / 9], [0, 3 / 9], [1, 2 / 9], [2, 1 / 9]];
const SURE = [[0, 1]];
export function odds(s, A, D, from, moved) {
  const c = clash(s, A, D, from, moved);
  let dmg = 0, back = 0, kill = 0, die = 0;
  for (const [r, w] of s.dice ? DICE : SURE) {
    const [x, y] = outcome(c.m + r);
    dmg += Math.min(x, D.m) * w; back += Math.min(y, A.m) * w;
    if (x >= D.m) kill += w; if (y >= A.m) die += w;
  }
  return { ...c, dmg, back, kill, die };
}
// Surrender may be accepted once a turn, from a shaken piece.
export function canSpare(s, A, D) {
  return !creed(s, A.o).noSpare && !KINDS[D.k].premise && shaken(D) && (s.sparedNow || 0) < (creed(s, A.o).mercy ? 2 : 1) && count(s, A.o) < R.maxPieces + 2;
}
export const count = (s, o) => { let n = 0; for (const p of s.pcs) if (p.o === o) n++; return n; };
export const canAct = (s, p) => !!p && p.o === s.cur && !p.a && !p.st && s.ord > 0 && !s.over;
export const canHit = (s, A, D) => !!D && KINDS[A.k].atk > 0 && hostile(s, A.o, D.o);

// Best cell to strike D from.
export function approach(s, A, D, rc = reach(s, A)) {
  const g = geo(s);
  let best = -1, bv = -1e9;
  for (let d = 0; d < 6; d++) {
    const c = g.nb[D.c * 6 + d];
    if (c < 0 || (c !== A.c && !rc.ok(c))) continue;
    const v = clash(s, A, D, c, g.d(A.c, c)).m * 10 + (s.crux[c] ? 6 : 0) + TERRAIN[s.ter[c]].cover * 2 + (c === A.c ? 1 : 0) - (s.ter[c] === FIRE ? 20 : 0);
    if (v > bv) { bv = v; best = c; }
  }
  return best;
}
export function targets(s, A, rc = reach(s, A)) {
  if (KINDS[A.k].atk <= 0) return [];
  const g = geo(s), out = [], lim = moveOf(s, A) + 1;
  for (const D of s.pcs) {
    if (g.d(A.c, D.c) > lim || !canHit(s, A, D) || hiddenFrom(s, D, A.o)) continue;
    const from = approach(s, A, D, rc);
    if (from >= 0) out.push({ D, from });
  }
  return out;
}

// ---------------------------------------------------------------- scoring
export function worth(p) { const K_ = KINDS[p.k]; return K_.val * R.materialShare * (0.4 + 0.6 * p.m / K_.mor); }
export function income(s, o) {
  const g = geo(s), B = BOARDS[s.board], cr = creed(s, o);
  let v = 0;
  for (const c of s.cruxes) if (s.own[c] === o) {
    let x = B.crux * s.crux[c];
    if (s.pcs.some(p => p.o === o && KINDS[p.k].source && g.d(p.c, c) <= 2)) x *= 1.5;
    v += x * (cr.crux || 1);
  }
  for (const p of s.pcs) if (p.o === o && KINDS[p.k].premise) v += R.premiseIncome;
  for (let c = 0; c < s.own.length; c++) if (s.own[c] === o) v += TERRAIN[s.ter[c]].worth * R.tithe;
  return Math.round(v);
}
export function tally(s) {
  const B = BOARDS[s.board], t = s.pl.map(p => ({ bank: p.pts, land: 0, mat: 0, cells: 0, crux: 0, n: 0, total: 0 }));
  for (let c = 0; c < s.own.length; c++) { const o = s.own[c]; if (o >= 0) { t[o].land += TERRAIN[s.ter[c]].worth * B.land; t[o].cells++; if (s.crux[c]) t[o].crux++; } }
  for (const p of s.pcs) { t[p.o].mat += worth(p); t[p.o].n++; }
  s.pl.forEach((p, i) => { for (const k of p.res) t[i].mat += KINDS[k].val * R.materialShare; });
  for (const x of t) { x.mat = Math.round(x.mat); x.total = Math.max(0, Math.round(x.bank + x.land + x.mat)); }
  return t;
}
export const scores = s => tally(s).map(x => x.total);
export function ranking(s) { const sc = scores(s); return s.pl.map((_, i) => i).sort((a, b) => sc[b] - sc[a] || a - b); }

// ---------------------------------------------------------------- changes
function hurt(s, p, n, ev, by = -1) {
  if (n <= 0 || !s.pcs.includes(p)) return false;
  p.m -= n;
  if (by >= 0 && by !== p.o) s.pl[p.o].grudge[by] += n;
  if (p.m > 0) return false;
  remove(s, p, ev, by);
  return true;
}
function remove(s, p, ev, by = -1, how = 'die') {
  const i = s.pcs.indexOf(p); if (i < 0) return;
  s.pcs.splice(i, 1);
  const K_ = KINDS[p.k];
  s.pl[p.o].lost++;
  ev.push({ t: 'die', id: p.id, c: p.c, o: p.o, k: p.k, how });
  if (by >= 0 && by !== p.o) {
    s.pl[by].kills++; s.pl[p.o].grudge[by] += 4;
    s.pl[by].pts += Math.round(K_.val * R.razeShare * (creed(s, by).raze || 1));
  }
  if (p.k === K.premise) {
    ev.push({ t: 'fall', o: p.o, c: p.c });
    for (const q of s.pcs) if (q.o === p.o) q.m = Math.max(1, q.m - R.premiseShock);
  }
}
function convert(s, p, to, ev, full) {
  const from = p.o;
  s.pl[from].lost++; s.pl[from].grudge[to] += 5; s.pl[to].spared++;
  s.pl[to].pts += Math.round(KINDS[p.k].val * R.spareShare);
  p.o = to; p.m = full ? KINDS[p.k].mor : Math.max(1, Math.ceil(KINDS[p.k].mor / 3)); p.a = 1; p.st = 0; p.sap = 0; p.up = 0; p.dis = 0; p.exp = 0;
  if (p.k === K.seed) p.kn = 1 << rint(s, 3);
  if (holdable(s, p.c)) s.own[p.c] = to;
  ev.push({ t: 'turn', id: p.id, c: p.c, o: to, from });
}
function heal(p, n) { p.m = Math.min(KINDS[p.k].mor, p.m + n); }

function claim(s, p) {
  const K_ = KINDS[p.k], g = geo(s);
  if (lurking(s, p)) return;
  if (holdable(s, p.c)) s.own[p.c] = p.o;
  if (!K_.claim) return;
  for (let d = 0; d < 6; d++) {
    const c = g.nb[p.c * 6 + d];
    if (c < 0 || !holdable(s, c) || s.crux[c] || s.own[c] === p.o) continue;
    const o = s.own[c];
    if (o < 0) { if (!at(s, c)) s.own[c] = p.o; continue; }
    if (K_.claim < 2 || allied(s, o, p.o)) continue;
    let guarded = false;
    for (const q of s.pcs) if (q.o === o && g.d(q.c, c) <= 1) { guarded = true; break; }
    if (!guarded) s.own[c] = p.o;
  }
}
function setTer(s, c, t) {
  if (s.crux[c] && t !== BLOOM && t !== PLAIN) return; // crux-points endure
  s.ter[c] = t;
  if (!holdable(s, c)) s.own[c] = -1;
  if (t !== FIRE) delete s.burn[c];
}
function freeNear(s, p, c, k = 2, pick = false) {
  const g = geo(s), occ = occupancy(s);
  const list = g.within(c, k).filter(j => !occ[j] && canStand(s, KINDS[p.k], j));
  if (!list.length) return -1;
  if (pick) return list[rint(s, list.length)];
  return list.sort((a, b) => g.d(a, c) - g.d(b, c) || a - b)[0];
}
function face(s, p) {
  const g = geo(s); let best = null, bd = 99;
  for (const q of s.pcs) if (hostile(s, q.o, p.o) && !hiddenFrom(s, q, p.o)) { const d = g.d(q.c, p.c); if (d < bd) { bd = d; best = q; } }
  if (best && bd <= 6) p.f = g.dir(p.c, best.c);
}

function spring(s, tr, victim, ev) {
  s.traps.splice(s.traps.indexOf(tr), 1);
  const g = geo(s), id = CARDS[tr.k].id;
  ev.push({ t: 'trap', k: tr.k, c: tr.c, o: tr.o, v: victim.o });
  const near = s.pcs.filter(q => hostile(s, q.o, tr.o) && g.d(q.c, tr.c) <= 1);
  if (id === 'ruin') hurt(s, victim, 5, ev, tr.o);
  else if (id === 'dismay') for (const q of near) hurt(s, q, 2, ev, tr.o);
  else if (id === 'sap') for (const q of near) { q.sap = 2; hurt(s, q, 1, ev, tr.o); }
  else if (id === 'blind') for (const q of near) { const c = freeNear(s, q, q.c, 2, true); q.st = 1; q.a = 1; if (c >= 0) { ev.push({ t: 'push', id: q.id, from: q.c, c }); q.c = c; } }
  else if (id === 'turn') { const K_ = KINDS[victim.k]; if (!K_.premise && K_.val <= 300) convert(s, victim, tr.o, ev, false); else hurt(s, victim, 3, ev, tr.o); }
}

// Walk a path, stopping for traps and ambushes. Returns cells walked.
function walk(s, p, path, ev) {
  const g = geo(s), done = [], start = p.c;
  const e = { t: 'move', id: p.id, from: start, path: done, o: p.o };
  ev.push(e);
  for (let i = 0; i < path.length; i++) {
    const c = path[i], q = at(s, c);
    if (q && hostile(s, q.o, p.o) && !KINDS[p.k].fly) { q.exp = 1; ev.push({ t: 'spot', id: q.id, c }); break; }
    done.push(c);
    const tr = s.traps.find(t => t.c === c && hostile(s, t.o, p.o));
    if (tr && !q) { p.c = c; p.f = g.dir(start, c); spring(s, tr, p, ev); return { moved: done.length, stopped: true }; }
  }
  while (done.length && at(s, done[done.length - 1]) && done[done.length - 1] !== start) done.pop();
  if (done.length) { p.c = done[done.length - 1]; p.f = g.dir(done.length > 1 ? done[done.length - 2] : start, p.c); }
  return { moved: done.length, stopped: done.length < path.length };
}

function strike(s, A, D, moved, spare, ev) {
  const g = geo(s), c = clash(s, A, D, A.c, moved);
  A.f = g.dir(A.c, D.c);
  let r1 = 0, r2 = 0;
  if (s.dice && !s.calm) { r1 = 1 + rint(s, 3); r2 = 1 + rint(s, 3); }
  const [x, y] = outcome(c.m + r1 - r2);
  const mercy = spare && x >= D.m && canSpare(s, A, D);
  ev.push({ t: 'hit', id: A.id, d: D.id, from: A.c, c: D.c, o: A.o, dmg: Math.min(x, D.m), back: Math.min(y, A.m), r: [r1, r2], m: c.m, kill: x >= D.m ? 1 : 0 });
  if (KINDS[A.k].ghost) A.exp = 1;
  if (A.dis) A.dis = 0;
  if (D.dis) D.dis = 0;
  const cell = D.c;
  if (mercy) { s.sparedNow = (s.sparedNow || 0) + 1; convert(s, D, A.o, ev, false); }
  else if (hurt(s, D, x, ev, A.o)) {
    if (creed(s, A.o).raze) heal(A, 1);
    if (y < A.m && canStand(s, KINDS[A.k], cell) && !s.crux[A.c]) { ev.push({ t: 'move', id: A.id, from: A.c, path: [cell], o: A.o }); A.c = cell; claim(s, A); }
  }
  const foe = D.o;
  if (!mercy && s.pcs.includes(D)) D.f = g.dir(D.c, A.c);
  hurt(s, A, y, ev, mercy ? -1 : foe);
}

// ---------------------------------------------------------------- biotechs
export function groundOf(s, o, c) {
  const t = s.ter[c];
  if (t === FOREST || t === MARSH || t === WATER || t === BLOOM) return 'wild';
  if (s.hgt[c] >= 1) return 'high';
  const g = geo(s), mine = g.d(c, s.homes[o]);
  if (s.pl.length > 2) return mine <= 3 ? 'home' : 'far';
  return mine <= g.d(c, s.homes[1 - o]) ? 'home' : 'far';
}
export const senses = p => SENSES.map((S, i) => (p.kn >> i) & 1);
export function strainsLeft(p) {
  return [0, 1, 2, 3].filter(i => SENSES.every((S, j) => !((p.kn >> j) & 1) || STRAINS[i][S.id] === signOf(p, j)));
}
export const signOf = (p, j) => (p.sg ? p.sg[j] : STRAINS[p.sn][SENSES[j].id]);
function bloom(s, p, ev) {
  const k = K[BLOOMS[p.sn][groundOf(s, p.o, p.c)]], K_ = KINDS[k];
  const frac = p.m / KINDS[p.k].mor;
  p.k = k; p.m = Math.max(1, Math.round(K_.mor * Math.max(0.5, frac))); p.age = 0;
  delete p.sn; delete p.kn; delete p.sg;
  if (K_.life) p.life = K_.life;
  ev.push({ t: 'bloom', id: p.id, c: p.c, k, o: p.o });
  claim(s, p);
}

// ---------------------------------------------------------------- cards
export function cardTargets(s, o, k) {
  const card = CARDS[k], g = geo(s), out = [];
  const mine = s.pcs.filter(p => p.o === o);
  if (card.kind === 'trap') {
    if (s.traps.filter(t => t.o === o).length >= R.trapMax) return out;
    // Traps are laid in secret, so never right beside a watching enemy.
    const rr = creed(s, o).reach || R.trapReach, occ = occupancy(s), seen = new Uint8Array(g.n);
    for (const q of s.pcs) if (hostile(s, q.o, o) && !hiddenFrom(s, q, o)) for (const c of g.within(q.c, 1)) seen[c] = 1;
    for (const p of mine) for (const c of g.within(p.c, rr)) if (!seen[c]) { seen[c] = 1; if (!occ[c] && s.ter[c] !== WATER && !s.traps.some(t => t.c === c && t.o === o)) out.push(c); }
    return out;
  }
  if (card.at === 'none') return [-1];
  if (card.at === 'own') return mine.map(p => p.c);
  if (card.at === 'home') {
    const occ = occupancy(s);
    if (card.id === 'muster' && mine.length >= R.maxPieces) return out;
    for (let c = 0; c < g.n; c++) if (s.own[c] === o && (card.id === 'muster' ? !occ[c] : !s.crux[c] && s.ter[c] !== WALL)) out.push(c);
    return out;
  }
  // 'any': within 4 of a friendly piece
  const seen = new Uint8Array(g.n);
  for (const p of mine) for (const c of g.within(p.c, 4)) if (!seen[c]) { seen[c] = 1; out.push(c); }
  return out;
}

function ignite(s, c) { if (s.crux[c] || s.ter[c] === WATER || s.ter[c] === ASH) return; setTer(s, c, FIRE); s.burn[c] = R.fireRounds + 1; }

function playCard(s, o, k, c, ev) {
  const card = CARDS[k], g = geo(s);
  if (card.kind === 'trap') { s.traps.push({ o, k, c, r: s.round }); ev.push({ t: 'lay', o, c, k }); return; }
  ev.push({ t: 'card', o, k, c });
  const area = c >= 0 ? g.within(c, 1) : [];
  const inArea = () => s.pcs.filter(p => g.d(p.c, c) <= 1);
  const foes = () => inArea().filter(p => hostile(s, p.o, o));
  switch (card.id) {
    case 'rally': for (const p of inArea()) if (p.o === o) { heal(p, 3); p.sap = 0; } break;
    case 'march': s.ord += 1; break;
    case 'muster': { const p = addPiece(s, o, K.troop, c); ev.push({ t: 'add', id: p.id, c, o }); break; }
    case 'survey':
      for (const t of s.traps.slice()) if (hostile(s, t.o, o) && g.d(t.c, c) <= 3) { s.traps.splice(s.traps.indexOf(t), 1); ev.push({ t: 'clear', c: t.c, k: t.k, o: t.o }); }
      for (const p of s.pcs) if (hostile(s, p.o, o) && g.d(p.c, c) <= 3) { if (KINDS[p.k].ghost) p.exp = 1; p.dis = 0; }
      break;
    case 'feint': { const p = at(s, c); if (p.a) s.ord += 1; p.a = 0; p.st = 0; p.up = 1; break; }
    case 'scorch':
      for (const p of inArea()) hurt(s, p, 1, ev, p.o === o ? -1 : o);
      for (const j of area) if (s.ter[j] !== WATER) setTer(s, j, ASH);
      break;
    case 'bulwark': {
      setTer(s, c, WALL); let n = 0;
      for (const j of area) if (j !== c && n < 2 && s.own[j] === o && !s.crux[j] && s.ter[j] !== WALL) { setTer(s, j, WALL); n++; }
      break;
    }
    case 'e-fire':
      for (const p of inArea()) {
        const e = edge(FIRE_E, KINDS[p.k].el), wet = s.ter[p.c] === WATER || s.ter[p.c] === MARSH;
        if (wet) { p.st = 1; p.a = 1; continue; }
        if (p.o === o || !allied(s, p.o, o)) hurt(s, p, e > 0 ? 4 : e < 0 ? 1 : 2, ev, p.o === o ? -1 : o);
      }
      for (const j of area) if (j === c || s.ter[j] === FOREST || s.ter[j] === BLOOM) ignite(s, j);
      break;
    case 'e-water':
      for (const p of foes()) hurt(s, p, edge(WATER_E, KINDS[p.k].el) > 0 ? 3 : 1, ev, o);
      for (const j of area) {
        const t = s.ter[j];
        if (t === FIRE) setTer(s, j, ASH);
        else if (s.crux[j]) continue;
        else if (t === MARSH && j === c && !at(s, j)) setTer(s, j, WATER);
        else if ((t === PLAIN || t === ASH || t === GRID) && (j === c || s.hgt[j] <= 0)) setTer(s, j, MARSH);
      }
      break;
    case 'e-earth':
      for (const j of area) {
        const t = s.ter[j];
        if (t === WATER) setTer(s, j, MARSH);
        else if (t === MARSH || t === ASH) setTer(s, j, PLAIN);
        else if (t === FIRE) setTer(s, j, ASH);
        if ((j === c || s.own[j] === o) && s.hgt[j] < 3 && s.ter[j] !== MARSH) s.hgt[j]++;
      }
      for (const p of foes()) if (edge(EARTH, KINDS[p.k].el) > 0) hurt(s, p, 2, ev, o);
      if (s.own[c] < 0 && holdable(s, c) && !s.crux[c]) s.own[c] = o;
      break;
    case 'e-air': {
      const lit = area.filter(j => s.ter[j] === FIRE);
      for (const p of foes()) {
        if (edge(AIR, KINDS[p.k].el) > 0 && hurt(s, p, 2, ev, o)) continue;
        let best = -1, bd = g.d(p.c, c);
        for (const j of g.within(p.c, 2)) if (!at(s, j) && canStand(s, KINDS[p.k], j) && g.d(j, c) > bd) { bd = g.d(j, c); best = j; }
        if (best >= 0) { ev.push({ t: 'push', id: p.id, from: p.c, c: best }); p.c = best; }
        p.sap = Math.max(p.sap, 1);
      }
      for (const j of lit) for (const n2 of g.within(j, 1)) if (s.ter[n2] !== FIRE && s.ter[n2] !== MARSH) { ignite(s, n2); const q = at(s, n2); if (q) hurt(s, q, 1, ev, q.o === o ? -1 : o); }
      break;
    }
    case 'e-life':
      for (const j of area) if (s.ter[j] !== WATER && s.ter[j] !== WALL && (j === c || s.own[j] === o || s.ter[j] === ASH)) { const w = s.own[j]; setTer(s, j, BLOOM); s.own[j] = w < 0 && !s.crux[j] ? o : w; }
      for (const p of inArea()) {
        if (p.o === o) { heal(p, 3); p.sap = 0; if (p.k === K.seed) bloom(s, p, ev); }
        else if (hostile(s, p.o, o)) {
          if (shaken(p) && !KINDS[p.k].premise && count(s, o) < R.maxPieces + 4) convert(s, p, o, ev, false);
          else if (edge(LIFE, KINDS[p.k].el) > 0) hurt(s, p, 2, ev, o);
        }
      }
      break;
  }
}

// ---------------------------------------------------------------- special actions
export function mergeGroup(s, p) {
  if (p.k !== K.troop) return null;
  const g = geo(s), near = s.pcs.filter(q => q !== p && q.o === p.o && q.k === K.troop && !q.st && g.d(q.c, p.c) === 1);
  return near.length >= 2 ? [p, near[0], near[1]] : null;
}
export function deployCells(s, o, k) {
  const g = geo(s), occ = occupancy(s), out = new Set(), K_ = KINDS[k];
  const add = c => { if (!occ[c] && s.own[c] === o && canStand(s, K_, c)) out.add(c); };
  for (const c of g.within(s.homes[o], 2)) add(c);
  for (const p of s.pcs) if (p.o === o && (KINDS[p.k].premise || KINDS[p.k].source)) for (const c of g.within(p.c, 1)) add(c);
  if (!out.size) for (let c = 0; c < g.n; c++) if (s.own[c] === o && g.d(c, s.homes[o]) <= 4) add(c);
  return [...out];
}
export function specials(s, p) {
  const out = [];
  if (!p || p.o !== s.cur || s.over) return out;
  if (p.k === K.seed && s.readLeft > 0 && p.kn !== 7 && strainsLeft(p).length > 1) out.push('read');
  if (p.k === K.watcher && !p.dz) out.push('guise');
  if (canAct(s, p)) {
    if (mergeGroup(s, p)) out.push('merge');
    if (p.k === K.host) out.push('split');
    if (p.m < KINDS[p.k].mor) out.push('rest');
  }
  return out;
}
// A laid card may be called in by its owner from the following round.
export function trapVictim(s, tr) {
  if (tr.r >= s.round) return null;
  const g = geo(s); let best = null;
  for (const q of s.pcs) if (hostile(s, q.o, tr.o) && g.d(q.c, tr.c) <= 1 && (!best || KINDS[q.k].val > KINDS[best.k].val)) best = q;
  return best;
}

// ---------------------------------------------------------------- actions
const int = v => Number.isInteger(v);
const isCell = (s, c) => int(c) && c >= 0 && c < s.ter.length;

/** Apply action `a` for seat `o`. Returns {ok, ev, err}. */
export function act(s, o, a) {
  const ev = [];
  const no = err => ({ ok: false, err, ev: [] });
  if (s.over) return no('The game is over');
  if (!a || typeof a !== 'object' || !s.pl[o] || s.pl[o].out) return no('No such player');
  const pl = s.pl[o], g = geo(s);
  // answers that may come out of turn
  if (a.t === 'quit') { eliminate(s, o, ev, 'quit'); settle(s, ev); return { ok: true, ev }; }
  if (a.t === 'accept' || a.t === 'refuse') {
    const i = s.offers.findIndex(f => f.to === o && f.from === a.p);
    if (i < 0) return no('No such offer');
    const f = s.offers.splice(i, 1)[0];
    if (a.t === 'accept' && !s.pl[f.from].out && !allied(s, o, f.from)) { s.pacts.push({ a: f.from, b: o, until: s.round + R.pactRounds }); ev.push({ t: 'pact', a: f.from, b: o }); }
    else ev.push({ t: 'refuse', a: f.from, b: o });
    return { ok: true, ev };
  }
  if (o !== s.cur) return no('Not your turn');
  if (++s.acts > 60 && a.t !== 'end') return no('End your turn');
  switch (a.t) {
    case 'move': case 'hit': {
      const p = piece(s, a.id);
      if (!canAct(s, p)) return no('That piece cannot act');
      let rc = reach(s, p), to = a.c, D = null;
      if (a.t === 'hit') {
        D = piece(s, a.d);
        if (!canHit(s, p, D) || hiddenFrom(s, D, o)) return no('No target there');
        if (to === undefined || to === -1) to = approach(s, p, D, rc);
        if (!isCell(s, to) || g.d(to, D.c) !== 1) return no('Out of reach');
      }
      if (!isCell(s, to)) return no('Cannot move there');
      if (to !== p.c && !rc.ok(to)) { // a path that looked clear is walked until the hidden piece is met
        if (s.viewer !== undefined || !s.pcs.some(q => hiddenFrom(s, q, o))) return no('Cannot move there');
        const v = view(s, o); rc = reach(v, piece(v, p.id));
        if (!rc.ok(to)) return no('Cannot move there');
      }
      if (to === p.c && !D) return no('Already there');
      const start = p.c, amb = lurking(s, p);
      s.ord--; p.a = 1;
      let res = { moved: 0, stopped: false };
      if (to !== p.c) res = walk(s, p, pathTo(rc, p.c, to), ev);
      if (s.pcs.includes(p) && p.o === o) {
        if (!res.stopped || p.c !== start) claim(s, p);
        if (D && !res.stopped && s.pcs.includes(D)) {
          if (amb) p.amb = 1;
          strike(s, p, D, g.d(start, p.c), !!a.s, ev);
          delete p.amb;
        } else if (!res.stopped) { if (int(a.f) && a.f >= 0 && a.f < 6) p.f = a.f; else face(s, p); }
        p.up = 0;
      }
      break;
    }
    case 'card': {
      if (s.cardsLeft <= 0) return no('One card a turn');
      if (!int(a.i) || a.i < 0 || a.i >= pl.hand.length) return no('No such card');
      const k = pl.hand[a.i], c = CARDS[k].at === 'none' ? -1 : a.c;
      if (!cardTargets(s, o, k).includes(c)) {
        const q = isCell(s, c) ? at(s, c) : null;
        if (!q || !hiddenFrom(s, q, o) || !cardTargets(view(s, o), o, k).includes(c)) return no('Cannot play that there');
        q.exp = 1; ev.push({ t: 'spot', id: q.id, c }); s.cardsLeft--; break;
      }
      if (CARDS[k].kind === 'trap' && s.traps.some(t => t.c === c)) { // two mines in one place cancel
        pl.hand.splice(a.i, 1); s.cardsLeft--;
        const t = s.traps.find(t => t.c === c); s.traps.splice(s.traps.indexOf(t), 1); ev.push({ t: 'clear', c, k: t.k, o: t.o }); break;
      }
      pl.hand.splice(a.i, 1); s.cardsLeft--;
      playCard(s, o, k, c, ev);
      break;
    }
    case 'spring': {
      const tr = s.traps.find(t => t.o === o && t.c === a.c);
      const v = tr && trapVictim(s, tr);
      if (!v) return no('Nothing near that trap');
      spring(s, tr, v, ev);
      break;
    }
    case 'deploy': {
      if (s.depLeft <= 0) return no('No more deployments this turn');
      if (!int(a.i) || a.i < 0 || a.i >= pl.res.length) return no('No such reserve');
      const k = pl.res[a.i];
      if (!deployCells(s, o, k).includes(a.c)) return no('Cannot deploy there');
      pl.res.splice(a.i, 1); s.depLeft--;
      const p = addPiece(s, o, k, a.c); face(s, p);
      ev.push({ t: 'add', id: p.id, c: a.c, o });
      break;
    }
    case 'read': case 'guise': case 'merge': case 'split': case 'rest': {
      const p = piece(s, a.id);
      if (!specials(s, p).includes(a.t)) return no('Not possible now');
      if (a.t === 'read') {
        const j = int(a.j) && a.j >= 0 && a.j < 3 && !((p.kn >> a.j) & 1) ? a.j : [0, 1, 2].find(j => !((p.kn >> j) & 1));
        p.kn |= 1 << j; s.readLeft--; ev.push({ t: 'read', id: p.id, o, j });
      } else if (a.t === 'guise') { p.dis = p.dis ? 0 : 1; p.dz = 1; ev.push({ t: 'guise', id: p.id, o }); }
      else if (a.t === 'rest') { s.ord--; p.a = 1; heal(p, 2); p.sap = 0; face(s, p); ev.push({ t: 'rest', id: p.id, c: p.c }); }
      else if (a.t === 'merge') {
        const grp = mergeGroup(s, p), m = grp.reduce((x, q) => x + q.m, 0);
        s.ord--;
        for (const q of grp.slice(1)) s.pcs.splice(s.pcs.indexOf(q), 1);
        p.k = K.host; p.m = Math.max(4, Math.round((m / (3 * KINDS[K.troop].mor)) * KINDS[K.host].mor)); p.a = 1;
        ev.push({ t: 'merge', id: p.id, c: p.c, gone: grp.slice(1).map(q => q.id), o });
      } else {
        s.ord--;
        const m = Math.max(1, Math.min(KINDS[K.troop].mor, Math.round((p.m / KINDS[K.host].mor) * KINDS[K.troop].mor)));
        p.k = K.troop; p.m = m; p.a = 1;
        ev.push({ t: 'split', id: p.id, c: p.c, o });
        for (let i = 0; i < 2; i++) { const c = freeNear(s, p, p.c, 1); if (c < 0) break; const q = addPiece(s, o, K.troop, c, { m, a: 1 }); face(s, q); claim(s, q); ev.push({ t: 'add', id: q.id, c, o }); }
      }
      break;
    }
    case 'offer': {
      if (s.pl.length < 3 || !int(a.p) || !s.pl[a.p] || s.pl[a.p].out || allied(s, o, a.p)) return no('Cannot offer that');
      if (s.offers.some(f => f.from === o)) return no('An offer is already waiting');
      if (s.flags.nopact) return no('No pacts on this board');
      s.offers.push({ from: o, to: a.p }); ev.push({ t: 'offer', a: o, b: a.p });
      break;
    }
    case 'break': {
      const i = s.pacts.findIndex(p => (p.a === o && p.b === a.p) || (p.b === o && p.a === a.p));
      if (i < 0) return no('No such pact');
      if (s.pacts[i].sworn) return no('That oath is sworn');
      s.pacts.splice(i, 1); pl.pts -= R.betrayCost; pl.trust -= 2;
      for (const q of s.pcs) if (q.o === o) q.m = Math.max(1, q.m - 1);
      s.pl[a.p].grudge[o] += 10;
      ev.push({ t: 'betray', a: o, b: a.p });
      break;
    }
    case 'quo': {
      if (s.round < Math.ceil(s.rounds * R.statusQuoFrom)) return no('Too early to call a halt');
      if (!s.quo.length) s.quoAt = s.round;
      if (!s.quo.includes(o)) s.quo.push(o);
      ev.push({ t: 'quo', o });
      break;
    }
    case 'end': endTurn(s, ev); return { ok: true, ev };
    default: return no('Unknown action');
  }
  settle(s, ev);
  return { ok: true, ev };
}

function eliminate(s, o, ev, how) {
  const pl = s.pl[o]; if (pl.out) return;
  // the fallen keep what they banked and a share of their ground
  const t = tally(s)[o];
  pl.pts = Math.round(pl.pts + t.land * 0.5); pl.out = true; pl.res = []; pl.hand = [];
  s.pcs = s.pcs.filter(p => p.o !== o);
  s.traps = s.traps.filter(t => t.o !== o);
  s.pacts = s.pacts.filter(p => p.a !== o && p.b !== o);
  s.offers = s.offers.filter(f => f.from !== o && f.to !== o);
  for (let c = 0; c < s.own.length; c++) if (s.own[c] === o) s.own[c] = -1;
  ev.push({ t: 'out', o, how });
}
function finish(s, ev, why) {
  if (s.over) return;
  s.over = true; s.why = why;
  const left = alive(s);
  if (left.length === 1 && s.pl.length > 1) { // the last one standing collects the rounds unplayed
    const w = left[0], rest = Math.max(0, s.rounds - s.round);
    s.pl[w].pts += income(s, w) * rest + 300;
  }
  ev.push({ t: 'over', why });
}
export function settle(s, ev) {
  if (s.over) return;
  for (let i = 0; i < s.pl.length; i++) if (!s.pl[i].out && !s.flags.endless && !s.pl[i].res.length && !s.pcs.some(p => p.o === i)) eliminate(s, i, ev, 'wiped');
  // sworn sides dissolve once every outsider has fallen
  if (s.flags.sides) {
    const left = alive(s), teams = new Set(left.map(i => s.pl[i].team));
    if (teams.size === 1 && s.pacts.some(p => p.sworn)) { s.pacts = s.pacts.filter(p => !p.sworn); ev.push({ t: 'dissolve' }); }
  }
  const left = alive(s);
  if (left.length <= 1 && !s.flags.endless) return finish(s, ev, 'last');
  if (s.quo.length && left.every(i => s.quo.includes(i))) return finish(s, ev, 'agreed');
  if (s.pl[s.cur].out) endTurn(s, ev);
}

function beginTurn(s, ev) {
  const pl = s.pl[s.cur];
  s.ord = pl.orders + (pl.bonus && s.round % 3 === 1 ? 1 : 0);
  s.sparedNow = 0; s.cardsLeft = R.cardsPerTurn; s.depLeft = R.deployPerTurn; s.readLeft = R.readsPerTurn; s.acts = 0;
  s.offers = s.offers.filter(f => f.from !== s.cur);
  // Holdings pay at the start of their owner's turn, once they have survived the others' replies.
  if (s.round > 1 || s.flags.paid) { pl.inc = income(s, s.cur); pl.pts += pl.inc; if (pl.inc) ev.push({ t: 'pay', o: s.cur, v: pl.inc }); }
  for (const p of s.pcs) if (p.o === s.cur) { p.a = 0; p.up = 0; p.dz = 0; if (p.exp) p.exp = 0; if (p.st) { p.st--; p.a = 1; } }
  ev.push({ t: 'turn0', o: s.cur, round: s.round });
}
function endTurn(s, ev) {
  // Pieces left idle on home ground recover a little.
  for (const p of s.pcs) if (p.o === s.cur) { p.up = 0; if (p.sap) p.sap--; if (!p.a && s.own[p.c] === p.o) heal(p, 1); }
  for (let guard = 0; guard <= s.order.length; guard++) {
    s.turn++;
    if (s.turn >= s.order.length) {
      s.turn = 0; endRound(s, ev);
      if (s.over) return;
    }
    s.cur = s.order[s.turn];
    if (!s.pl[s.cur].out) break;
  }
  beginTurn(s, ev);
}
export function draw(s, o, n = 1) { const pl = s.pl[o]; pl.deck = pl.deck.slice(); for (let i = 0; i < n; i++) if (pl.deck.length && pl.hand.length < R.handMax) pl.hand.push(pl.deck.pop()); }

function endRound(s, ev) {
  const g = geo(s);
  // fire
  for (const p of s.pcs.slice()) if (s.ter[p.c] === FIRE && !KINDS[p.k].fly) hurt(s, p, KINDS[p.k].el === FIRE_E ? 1 : 2, ev);
  for (const key of Object.keys(s.burn)) {
    const c = +key;
    if (--s.burn[c] <= 0) {
      for (let d = 0; d < 6; d++) { const j = g.nb[c * 6 + d]; if (j >= 0 && s.ter[j] === FOREST && rand(s) < 0.35) { setTer(s, j, FIRE); s.burn[j] = 1; } }
      setTer(s, c, ASH);
    }
  }
  // upkeep
  for (const p of s.pcs.slice()) {
    if (!s.pcs.includes(p)) continue;
    const K_ = KINDS[p.k];
    p.age++;
    if (s.pcs.some(q => q !== p && q.o === p.o && KINDS[q.k].source && g.d(q.c, p.c) <= 2)) heal(p, 1);
    if (K_.bio && (s.ter[p.c] === BLOOM || (creed(s, p.o).grow && p.k !== K.seed))) heal(p, 1);
    if (K_.source && p.k === K.source) heal(p, 1);
    if (p.k === K.seed && p.age >= R.seedRounds - (creed(s, p.o).grow ? 1 : 0) + (s.flags.slowSeed || 0)) { if (p.sn !== undefined) bloom(s, p, ev); }
    if (K_.spawn && p.age % 3 === 0 && s.pcs.filter(q => q.o === p.o && q.k === p.k).length < R.fodderMax && count(s, p.o) < R.maxPieces) {
      const c = freeNear(s, p, p.c, 1);
      if (c >= 0) { const q = addPiece(s, p.o, p.k, c); claim(s, q); ev.push({ t: 'add', id: q.id, c, o: p.o }); }
    }
    if (p.life !== undefined && --p.life <= 0) remove(s, p, ev, -1, 'fade');
  }
  const last = s.round >= s.rounds;
  const gain = s.pl.map((pl, i) => {
    if (pl.out) return 0;
    const v = income(s, i); pl.inc = v;
    if (s.round % R.drawEvery === 0 && s.pcs.some(p => p.o === i && KINDS[p.k].premise)) draw(s, i);
    else if (s.round % R.drawEvery === 0 && s.board === 2) draw(s, i);
    return v;
  });
  ev.push({ t: 'round', round: s.round, gain, last });
  s.pacts = s.pacts.filter(p => { if (p.until > s.round + 1 || p.sworn) return true; ev.push({ t: 'lapse', a: p.a, b: p.b }); return false; });
  if (s.quo.length && s.round > s.quoAt) s.quo = [];
  for (let i = 0; i < s.pl.length; i++) if (!s.pl[i].out && !s.flags.endless && !s.pl[i].res.length && !s.pcs.some(p => p.o === i)) eliminate(s, i, ev, 'wiped');
  if (alive(s).length <= 1 && !s.flags.endless) return finish(s, ev, 'last');
  if (s.round >= s.rounds) return finish(s, ev, 'time');
  s.round++;
  // At larger tables the lead passes round, so no seat always has the last word.
  if (s.order.length > 2 && !s.flags.fixed) s.order = [...s.order.slice(1), s.order[0]];
}

// ---------------------------------------------------------------- copies and views
export function clone(s) {
  return { ...s, flags: s.flags, ter: s.ter.slice(), hgt: s.hgt.slice(), own: s.own.slice(), burn: { ...s.burn },
    pl: s.pl.map(p => ({ ...p, hand: p.hand.slice(), deck: p.deck, res: p.res.slice(), grudge: p.grudge.slice() })),
    pcs: s.pcs.map(p => ({ ...p })), traps: s.traps.slice(), pacts: s.pacts.slice(), offers: s.offers.slice(), quo: s.quo.slice() };
}

/** What seat `v` is allowed to know. The result is itself a playable state. */
export function view(s, v) {
  const o = clone(s);
  o.rs = 12345; o.viewer = v;
  o.sc = scores(s); // the point-board is public
  if (s.over) v = -1;
  o.pl.forEach((p, i) => {
    p.nh = p.hand.length; p.deck = p.deck.length ? new Array(Math.min(p.deck.length, 3)).fill(C.rally) : [];
    if (v >= 0 && i !== v) { p.hand = []; }
    p.ai = null;
  });
  if (v < 0) { o.pl.forEach((p, i) => { p.deck = []; }); return o; }
  o.pl[v].deck = s.pl[v].deck.length ? [C.rally] : [];
  o.pcs = o.pcs.filter(p => !hiddenFrom(s, p, v));
  for (const p of o.pcs) {
    if (p.k === K.seed) {
      if (p.o === v) { p.sg = SENSES.map((S, j) => ((p.kn >> j) & 1 ? STRAINS[p.sn][S.id] : -1)); const left = strainsLeft(p); p.sn = left[0]; }
      else { p.kn = 0; p.sg = [-1, -1, -1]; p.sn = 0; }
    }
    if (p.dis && !allied(s, p.o, v) && !watched(s, v, p.c)) { p.k = K.troop; p.dis = 0; p.m = Math.min(KINDS[K.troop].mor, p.m + 1); }
  }
  o.traps = o.traps.filter(t => t.o === v || watched(s, v, t.c));
  o.nt = s.pl.map((_, i) => s.traps.filter(t => t.o === i).length); // that cards lie with the Adjudicator is public
  o.offers = o.offers.filter(f => f.from === v || f.to === v);
  return o;
}

// Hooks for scripted scenarios.
export const hooks = { hurt, remove, convert, claim, setTer, finish, eliminate, face, freeNear, deploySpot, ignite, heal, rand };

/** Final order. In a duel the one left standing wins whatever the points say. */
export function placings(s) {
  const r = ranking(s);
  return s.pl.length === 2 && s.over ? r.sort((a, b) => (s.pl[a].out ? 1 : 0) - (s.pl[b].out ? 1 : 0)) : r;
}
