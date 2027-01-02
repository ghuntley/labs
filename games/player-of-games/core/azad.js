// Azad: the rules shared by offline play and the live hub.
// The novel never prints a rulebook. These rules are built from what it does
// describe: three great boards, biotechs, premises, morale, die-matching,
// cards deposited with the Adjudicator, crux-points, power sources, elements.

export const K = { PREMISE: 0, TROOP: 1, HEAVY: 2, RAIDER: 3, SCOUT: 4, SNARE: 5, SEED: 6 };
export const PIECES = [
  { id: 'premise', name: 'Premise', move: 1, str: 3, def: 2, val: 12, text: 'Your first principle. New pieces muster beside it. If it falls, you are out.' },
  { id: 'troop', name: 'Troop', move: 2, str: 2, val: 2, text: 'Steady infantry. Claims the ground around it.' },
  { id: 'heavy', name: 'Dreadnought', move: 1, str: 4, def: 1, val: 5, text: 'Slow and crushing. +1 when defending.' },
  { id: 'raider', name: 'Light attacker', move: 3, str: 2, atk: 1, val: 3, text: 'Fast. +1 when attacking.' },
  { id: 'scout', name: 'Observer', move: 3, str: 1, val: 3, text: 'Gives +1 extra support to allies beside it and uncovers ambushes within 2. +1 on high ground.' },
  { id: 'snare', name: 'Trip-piece', move: 2, str: 2, def: 1, val: 3, text: 'Enemies that step beside it must stop. Attackers against it lose 1.' },
  { id: 'seed', name: 'Biotech', move: 2, str: 1, val: 3, text: 'Matures after two rounds into what its ground makes of it.' },
];
export const G = { PLAIN: 0, FOREST: 1, HIGH: 2, WATER: 3, CRUX: 4, WELL: 5, SWAMP: 6, ASH: 7 };
export const GROUND = [
  { name: 'Plain', cost: 1, def: 0, pts: 1, grows: K.HEAVY, text: 'Open ground.' },
  { name: 'Forest', cost: 2, def: 1, pts: 1, grows: K.SNARE, text: '+1 defence. Costs 2 to enter.' },
  { name: 'High ground', cost: 2, def: 1, atk: 1, pts: 1, grows: K.SCOUT, text: '+1 defence, +1 when attacking from it. Costs 2.' },
  { name: 'Water', cost: 3, def: -1, pts: 0, grows: K.RAIDER, text: '−1 defence. Costs 3 to enter.' },
  { name: 'Crux-point', cost: 1, def: 0, pts: 6, grows: K.HEAVY, text: 'Worth 6 points to whoever holds it.' },
  { name: 'Power source', cost: 1, def: 0, pts: 3, grows: K.RAIDER, text: 'Worth 3. Restores morale and draws an extra card.' },
  { name: 'Swamp', cost: 3, def: -1, pts: 1, grows: K.TROOP, text: '−1 defence. Costs 3 to enter.' },
  { name: 'Ash', cost: 1, def: 0, pts: 0, grows: K.TROOP, text: 'Burnt ground, worth nothing.' },
];
export const EL = ['Fire', 'Water', 'Earth', 'Air', 'Life'];
// BEATS[a] is the element a overcomes.
export const BEATS = [3, 0, 1, 2, -1];
export const EL_WHY = ['Fire consumes Air', 'Water quenches Fire', 'Earth dams Water', 'Air wears down Earth'];
const KIND_EL = [4, 2, 0, 3, 1, 1, 4];

export const C = { SURGE: 0, AMBUSH: 1, SWAY: 2, DREAD: 3, MUSTER: 4, STRIDE: 5, FIRE: 6, WATER: 7, EARTH: 8, AIR: 9, LIFE: 10 };
export const CARDS = [
  { name: 'Surge', aim: 'none', text: '+2 to your attacks this turn.' },
  { name: 'Ambush', aim: 'empty', text: 'Deposit a hidden card with the Adjudicator on empty ground within 3 of your pieces. The first enemy to enter stops and loses 2 morale.' },
  { name: 'Sway', aim: 'sway', text: 'Win over an enemy piece beside one of yours whose morale is 1 or less.' },
  { name: 'Dread', aim: 'foe', text: 'An enemy within 3 of your pieces loses 2 morale.' },
  { name: 'Muster', aim: 'muster', text: 'Raise a new Troop beside your Premise.' },
  { name: 'Stride', aim: 'none', text: '+1 move for all your pieces this turn.' },
  { name: 'Fire', aim: 'area', el: 0, text: 'Burn ground within 3. The piece there loses 2 morale, neighbours lose 1. Forest turns to ash.' },
  { name: 'Water', aim: 'area', el: 1, text: 'Douse fire around the target. Enemies there and beside it lose 1 morale. Plain floods; Earth and high ground turn to swamp.' },
  { name: 'Earth', aim: 'area', el: 2, text: 'Raise the target into high ground. On water it becomes swamp.' },
  { name: 'Air', aim: 'air', el: 3, text: 'Carry one of your pieces to any empty ground within 4.' },
  { name: 'Life', aim: 'life', el: 4, text: 'Your pieces on and around the target gain 2 morale. Empty ground sprouts a Biotech.' },
];
export const DOCTRINES = [
  { id: 'net', name: 'The Net', text: 'Culture. Allied support counts one extra, up to 4. A piece you beat by 2 or less usually joins you.' },
  { id: 'throne', name: 'The Throne', text: 'Empire. +1 to pieces within 2 of your Premise. Captures earn half again as much glory.' },
  { id: 'plain', name: 'Orthodox', text: 'The colleges. Up to two allies support each fight. +1 card at the start.' },
  { id: 'veil', name: 'The Veil', text: 'Naval Intelligence. Start with an Ambush. Ambushes take 3 morale and your pieces ignore enemy ambushes half the time.' },
  { id: 'forge', name: 'The Forge', text: 'The Monopolies. Biotechs mature in one round. Power sources are worth 2 more.' },
];
export const BOARDS = [
  { id: 'origin', name: 'Board of Origin', text: 'Open country and the first claims. Dice decide close fights.' },
  { id: 'form', name: 'Board of Form', text: 'Ridges, forests and attrition. Dice decide close fights.' },
  { id: 'becoming', name: 'Board of Becoming', text: 'Elements replace dice. Water quenches Fire, Fire consumes Air, Air wears Earth, Earth dams Water.' },
  { id: 'lesser', name: 'Lesser board', text: 'A short contest for precedence.' },
];
export const OP = { END: 0, MOVE: 1, CARD: 2, RESIGN: 3 };
export const MAXP = 6, MAXPIECES = 60, HAND = 4;

// ------------------------------------------------------------------ geometry
const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const geos = {};
export function geo(R) {
  if (geos[R]) return geos[R];
  const q = [], r = [], at = new Map();
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (Math.abs(i + j) <= R) { at.set(i * 64 + j, q.length); q.push(i); r.push(j); }
  const n = q.length, nb = [], ring = [];
  for (let c = 0; c < n; c++) {
    nb.push(DIRS.map(([a, b]) => at.get((q[c] + a) * 64 + r[c] + b) ?? -1).filter(x => x >= 0));
    ring.push(Math.max(Math.abs(q[c]), Math.abs(r[c]), Math.abs(q[c] + r[c])));
  }
  const x = q.map((v, c) => Math.sqrt(3) * (v + r[c] / 2)), y = r.map(v => 1.5 * v);
  const dist = new Uint8Array(n * n);
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const dq = q[a] - q[b], dr = r[a] - r[b]; dist[a * n + b] = Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr)); }
  return (geos[R] = { R, n, q, r, x, y, nb, ring, d: (a, b) => dist[a * n + b], find: (i, j) => at.get(i * 64 + j) ?? -1 });
}

export function rnd(s) { // mulberry32 on s.rng
  let t = (s.rng = (s.rng + 0x6D2B79F5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (s, a) => a[Math.floor(rnd(s) * a.length)];

// ------------------------------------------------------------------ setup
function nearest(g, ang, rad, ok = () => true) {
  const tx = Math.cos(ang) * rad * 1.6, ty = Math.sin(ang) * rad * 1.6;
  let best = -1, bd = 1e9;
  for (let c = 0; c < g.n; c++) { if (!ok(c)) continue; const d = (g.x[c] - tx) ** 2 + (g.y[c] - ty) ** 2; if (d < bd) { bd = d; best = c; } }
  return best;
}

function terrain(s, g, homes) {
  const t = new Array(g.n).fill(G.PLAIN), b = s.board;
  const blob = (c, kind, size) => {
    const front = [c]; let k = 0;
    while (front.length && k < size) {
      const x = front.splice(Math.floor(rnd(s) * front.length), 1)[0];
      if (t[x] !== G.PLAIN || homes.some(h => g.d(h, x) < 2)) continue;
      t[x] = kind; k++;
      for (const y of g.nb[x]) if (rnd(s) < 0.7) front.push(y);
    }
  };
  const any = () => Math.floor(rnd(s) * g.n);
  const scale = g.n / 91;
  const mix = [[3, 2, 1.5], [3.5, 4, 1], [2.5, 2.5, 2.5], [1.5, 1.5, 0]][b];
  for (let i = 0; i < Math.round(mix[0] * scale); i++) blob(any(), G.FOREST, 3 + Math.floor(rnd(s) * 3));
  for (let i = 0; i < Math.round(mix[1] * scale); i++) blob(any(), G.HIGH, 2 + Math.floor(rnd(s) * 3));
  for (let i = 0; i < Math.round(mix[2] * scale); i++) blob(any(), G.WATER, 3 + Math.floor(rnd(s) * 3));
  t[nearest(g, 0, 0)] = G.CRUX;
  const n = homes.length;
  for (let i = 0; i < n; i++) {
    const h = homes[i], a = Math.atan2(g.y[h], g.x[h]);
    if (b !== 3 || n > 2) {
      const c = nearest(g, a + Math.PI / n, g.R * 0.55, c => t[c] !== G.CRUX);
      t[c] = G.CRUX;
    }
    if (n === 2 && b !== 3) t[nearest(g, a + 0.75, g.R * 0.62, c => t[c] < G.CRUX)] = G.WELL;
    else t[nearest(g, a - 0.5 * (2 / Math.max(2, n)) * 1.4, g.R * 0.45, c => t[c] < G.CRUX)] = G.WELL;
  }
  return t;
}

export const ARMY = {
  0: [K.PREMISE, K.TROOP, K.TROOP, K.RAIDER, K.HEAVY, K.SEED, K.SCOUT],
  1: [K.PREMISE, K.TROOP, K.HEAVY, K.SNARE, K.RAIDER, K.SEED, K.SCOUT, K.TROOP],
  2: [K.PREMISE, K.TROOP, K.HEAVY, K.RAIDER, K.SCOUT, K.SNARE, K.SEED],
  3: [K.PREMISE, K.TROOP, K.TROOP, K.RAIDER, K.HEAVY],
};

/**
 * o: { seed, board, rounds, orders, R, players: [{ doc, team, army, bonus, cards, ai, style, glory, morale, deck, mods }] }
 * mods (offline perks): { atk, def, move, first (extra orders on turn 1), glory, crux, cards (per turn), grow, hand, regen, luck, late }
 */
export function create(o = {}) {
  const ps = o.players || [{ doc: 0 }, { doc: 1, ai: 1 }];
  const n = ps.length, board = o.board ?? 0;
  const R = o.R || (board === 3 ? 4 : n <= 2 ? 5 : n <= 4 ? 6 : 7);
  const g = geo(R);
  const s = { R, board, rng: (o.seed ?? 1) >>> 0, round: 1, rounds: o.rounds || (board === 3 ? 5 : 10), turn: 0, orders: 0, per: o.orders || (n > 4 ? 2 : 3),
    carded: 0, surge: 0, stride: 0, over: 0, win: -1, nid: 1, t: [], own: [], burn: [], pc: [], traps: [], pl: [], ev: [], seq: 0, pact: o.pact || 0 };
  rnd(s);
  const a0 = Math.PI / 2;
  const homes = ps.map((_, i) => nearest(g, a0 + (i * 2 * Math.PI) / n, R - 1));
  s.t = terrain(s, g, homes);
  s.own = new Array(g.n).fill(-1); s.burn = new Array(g.n).fill(0);
  ps.forEach((p, i) => {
    const pl = { doc: p.doc ?? 2, team: p.team ?? i, ai: p.ai ?? 0, style: p.style ?? 0, skill: p.skill ?? 1, hand: [], glory: p.glory || 0, out: 0, home: homes[i], kills: 0, focus: p.focus ?? -1, spare: p.spare ?? -1 };
    if (p.mods) pl.mods = { ...p.mods };
    if (p.deck) pl.deck = p.deck.slice();
    if (p.extra) pl.extra = p.extra;
    s.pl.push(pl);
    let army = (p.army || ARMY[board]).slice();
    if (!p.army && n > 2) army = army.slice(0, n > 4 ? 4 : 6);
    if (p.bonus > 0) for (let k = 0; k < p.bonus; k++) army.push([K.TROOP, K.RAIDER, K.HEAVY][k % 3]);
    if (p.bonus < 0) army = army.slice(0, Math.max(2, army.length + p.bonus));
    if (p.add) army.push(...p.add);
    const spots = [];
    for (let c = 0; c < g.n; c++) if (g.d(c, homes[i]) <= 2) spots.push(c);
    const centre = nearest(g, 0, 0);
    spots.sort((a, b) => (a === homes[i] ? -99 : g.d(a, homes[i]) * 3 + g.d(a, centre) + ((a * 7) % 3) * 0.4) - (b === homes[i] ? -99 : g.d(b, homes[i]) * 3 + g.d(b, centre) + ((b * 7) % 3) * 0.4));
    for (const k of army) {
      const c = spots.find(c => !at(s, c)); if (c === undefined) break;
      if (s.t[c] === G.WATER) s.t[c] = G.PLAIN;
      add(s, i, k, c, p.morale ?? 2);
    }
    for (let c = 0; c < g.n; c++) if (g.d(c, homes[i]) <= 1) s.own[c] = i;
    const cap = HAND + (pl.mods?.hand || 0);
    if (p.hand) pl.hand = p.hand.slice(0, cap);
    else {
      if (pl.doc === 3) pl.hand.push(C.AMBUSH);
      for (let k = 0; k < (p.cards ?? 2) + (pl.doc === 2 ? 1 : 0); k++) draw(s, i);
    }
  });
  s.turn = o.first ?? 0;
  begin(s, true);
  return s;
}

export const at = (s, c) => s.pc.find(p => p.c === c);
export const byId = (s, id) => s.pc.find(p => p.id === id);
export const allied = (s, a, b) => a === b || (a >= 0 && b >= 0 && s.pl[a].team === s.pl[b].team);
export const premise = (s, i) => s.pc.find(p => p.o === i && p.k === K.PREMISE);

export function add(s, o, k, c, m = 2) {
  if (s.pc.length >= MAXPIECES) return null;
  const p = { id: s.nid++, o, k, c, m, done: 0, age: 0, el: KIND_EL[k] };
  if (s.board === 2 && k === K.TROOP) p.el = [2, 1, 0, 3][p.id % 4];
  s.pc.push(p); return p;
}
export const handCap = pl => HAND + (pl.mods?.hand || 0);
function draw(s, i) {
  const pl = s.pl[i]; if (pl.hand.length >= handCap(pl)) return;
  if (pl.deck?.length && rnd(s) < 0.6) { pl.hand.push(pick(s, pl.deck)); return; }
  const deck = s.board === 2 ? [6, 6, 7, 7, 8, 9, 10, 10, 0, 2] : s.board === 1 ? [0, 1, 1, 2, 3, 3, 4, 5] : s.board === 3 ? [0, 3, 5, 1] : [0, 0, 1, 1, 2, 3, 4, 5];
  pl.hand.push(pick(s, deck));
}
const ev = (s, e) => { s.ev.push(e); if (s.ev.length > 40) s.ev.shift(); };

// ------------------------------------------------------------------ queries
export function score(s, i) {
  const pl = s.pl[i]; if (pl.out) return Math.floor(pl.glory / 2);
  let v = pl.glory;
  const cx = pl.mods?.crux || 0, wx = pl.doc === 4 ? 2 : 0;
  for (let c = 0; c < s.own.length; c++) if (s.own[c] === i) { const t = s.t[c]; v += GROUND[t].pts + (t === G.CRUX ? cx : t === G.WELL ? wx : 0); }
  return v;
}
export const scores = s => s.pl.map((_, i) => score(s, i));
export const moveOf = (s, p) => PIECES[p.k].move + (p.o === s.turn ? s.stride : 0) + (p.k === K.RAIDER || p.k === K.SCOUT ? s.pl[p.o].mods?.move || 0 : 0);

/** Reachable cells for a piece: Map cell -> { cost, from, atk }. */
export function reach(s, p) {
  const g = geo(s.R), mv = moveOf(s, p), out = new Map([[p.c, { cost: 0, from: -1, atk: false }]]);
  const snared = c => g.nb[c].some(x => { const q = at(s, x); return q && q.k === K.SNARE && !allied(s, q.o, p.o); });
  const occ = occupancy(s);
  const open = [p.c];
  while (open.length) {
    open.sort((a, b) => out.get(a).cost - out.get(b).cost);
    const c = open.shift(), cur = out.get(c);
    if (c !== p.c && snared(c)) continue;
    for (const x of g.nb[c]) {
      const q = occ[x];
      if (q && allied(s, q.o, p.o)) { // pass through friends
        const cost = cur.cost + 1; if (cost > mv) continue;
        const o = out.get(x); if (!o || o.cost > cost) { out.set(x, { cost, from: c, atk: false, pass: true }); open.push(x); }
        continue;
      }
      if (q) {
        if (p.k === K.SEED || cur.pass) continue; // strike only from open ground
        const cost = cur.cost + 1; if (cost > mv) continue;
        const o = out.get(x); if (!o || o.cost > cost) out.set(x, { cost, from: c, atk: true });
        continue;
      }
      let cost = cur.cost + Math.min(GROUND[s.t[x]].cost, c === p.c ? mv : 9);
      if (s.burn[x] && c !== p.c) cost += 1;
      if (cost > mv) continue;
      const o = out.get(x); if (!o || o.cost > cost) { out.set(x, { cost, from: c, atk: false }); open.push(x); }
    }
  }
  out.delete(p.c);
  for (const [c, o] of out) if (o.pass) o.blocked = true;
  return out;
}
export function occupancy(s) { const occ = new Array(s.own.length).fill(null); for (const p of s.pc) occ[p.c] = p; return occ; }
export function pathTo(r, from, to) { const path = [to]; let c = r.get(to)?.from; while (c !== undefined && c !== from && c >= 0) { path.unshift(c); c = r.get(c)?.from; } return path; }

function support(s, owner, target, skip, occ) {
  const g = geo(s.R); let v = 0;
  for (const x of g.nb[target]) {
    const q = occ[x];
    if (q && q !== skip && allied(s, q.o, owner) && q.k !== K.SEED) v += q.k === K.SCOUT ? 2 : 1;
  }
  return s.pl[owner].doc === 0 ? Math.min(v ? v + 1 : 0, 4) : Math.min(v, 2);
}
function throne(s, p, c) {
  if (s.pl[p.o].doc !== 1 || p.k === K.PREMISE) return 0;
  const pr = premise(s, p.o); return pr && geo(s.R).d(pr.c, c) <= 2 ? 1 : 0;
}
export function base(s, p, c = p.c) {
  let v = PIECES[p.k].str + (p.m - 2) + throne(s, p, c);
  if (p.k === K.SCOUT && s.t[c] === G.HIGH) v += 1;
  return v;
}
/** Deterministic part of a fight. */
export function odds(s, a, d, from, occ = occupancy(s)) {
  const A = PIECES[a.k], D = PIECES[d.k];
  let atk = base(s, a, from) + (A.atk || 0) + (GROUND[s.t[from]].atk || 0) + support(s, a.o, d.c, a, occ) + (a.o === s.turn ? s.surge : 0);
  let def = base(s, d) + (D.def || 0) + GROUND[s.t[d.c]].def + support(s, d.o, d.c, d, occ);
  if (d.k === K.SNARE) atk -= 1;
  const ma = s.pl[a.o].mods, md = s.pl[d.o].mods;
  if (ma) atk += (ma.atk || 0) + (ma.late && s.round > s.rounds - 3 ? ma.late : 0) + (ma.heavy && a.k === K.HEAVY ? ma.heavy : 0) + (ma.raid && a.k === K.RAIDER ? ma.raid : 0);
  if (md) def += (md.def || 0) + (md.wall && (d.k === K.TROOP || d.k === K.SNARE) ? md.wall : 0);
  let el = 0;
  if (s.board === 2) {
    if (BEATS[a.el] === d.el) el = 2; else if (BEATS[d.el] === a.el) el = -2;
    atk += Math.max(0, el); def += Math.max(0, -el);
  }
  const diff = atk - def;
  // chance that the attacker takes the cell
  let win;
  if (s.board === 2) win = diff > 0 ? 1 : 0;
  else { let w = 0; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (diff + i - j > 0) w++; win = w / 9; }
  return { atk, def, diff, win, el };
}

/** Legal targets for a card. For AIR, `src` is the chosen piece cell. */
export function targets(s, i, card, src = -1) {
  const g = geo(s.R), aim = CARDS[card]?.aim, out = [];
  if (!aim) return out;
  if (aim === 'none') return [0];
  const occ = occupancy(s), pr = premise(s, i);
  const mine = s.pc.filter(p => p.o === i);
  const within = (c, r) => mine.some(p => g.d(p.c, c) <= r);
  for (let c = 0; c < g.n; c++) {
    const q = occ[c], foe = q && !allied(s, q.o, i);
    let ok = false;
    switch (aim) {
      case 'empty': ok = !q && s.t[c] !== G.WATER && within(c, 3) && !s.traps.some(t => t.c === c && t.o === i); break;
      case 'sway': ok = foe && q.k !== K.PREMISE && q.m <= 1 && within(c, 1); break;
      case 'foe': ok = foe && within(c, 3); break;
      case 'muster': ok = !q && pr && g.d(pr.c, c) === 1 && s.pc.length < MAXPIECES && mine.length < 12; break;
      case 'area': ok = within(c, 3) && !(q && q.k === K.PREMISE && card === C.FIRE) && (card === C.FIRE || (s.t[c] !== G.CRUX && s.t[c] !== G.WELL)); break;
      case 'air': ok = src < 0 ? q && q.o === i && q.k !== K.PREMISE : !q && g.d(src, c) <= 4 && s.t[c] !== G.WATER; break;
      case 'life': ok = within(c, 2) && (q ? q.o === i : s.t[c] !== G.WATER && mine.length < 12); break;
    }
    if (ok) out.push(c);
  }
  return out;
}

// ------------------------------------------------------------------ actions
function claim(s, i, c, spread) {
  const g = geo(s.R);
  s.own[c] = i;
  if (spread) for (const x of g.nb[c]) if (s.own[x] < 0 && s.t[x] !== G.CRUX && s.t[x] !== G.WELL) s.own[x] = i;
}
function remove(s, p) { const k = s.pc.indexOf(p); if (k >= 0) s.pc.splice(k, 1); }
function hurt(s, p, n, by) {
  p.m -= n;
  if (p.k === K.PREMISE) { p.m = Math.max(1, p.m); return false; }
  if (p.m <= 0) { taken(s, p, by, 9); return true; }
  return false;
}
function taken(s, d, by, diff, a) {
  const pl = s.pl[by];
  ev(s, { e: 'take', id: d.id, c: d.c, o: d.o, by, k: d.k });
  if (pl) {
    pl.kills++;
    pl.glory += (pl.doc === 1 ? Math.ceil(PIECES[d.k].val * 1.5) : PIECES[d.k].val) + (pl.mods?.glory || 0);
    if (pl.doc === 0 && a && diff <= 2 && d.k !== K.PREMISE && s.pc.filter(p => p.o === by).length < 11) {
      // surrender and conversion: the beaten piece joins on a free neighbour
      const g = geo(s.R), spot = g.nb[d.c].find(x => !at(s, x) && s.t[x] !== G.WATER);
      if (spot !== undefined && rnd(s) < 0.75) {
        d.o = by; d.c = spot; d.m = 1; d.done = 1; s.own[spot] = by;
        ev(s, { e: 'convert', id: d.id, c: spot, o: by }); return;
      }
    }
  }
  remove(s, d);
  if (d.k === K.PREMISE) eliminate(s, d.o, by);
}
function eliminate(s, i, by) {
  const pl = s.pl[i]; if (pl.out) return;
  pl.out = 1; pl.hand = [];
  for (const p of s.pc.filter(p => p.o === i)) { remove(s, p); ev(s, { e: 'fall', id: p.id, c: p.c, o: i }); }
  for (let c = 0; c < s.own.length; c++) if (s.own[c] === i) s.own[c] = by >= 0 && (c % 2 === 0 || s.t[c] === G.CRUX) ? by : -1;
  s.traps = s.traps.filter(t => t.o !== i);
  ev(s, { e: 'out', o: i, by });
  check(s);
}
function check(s) {
  if (s.over) return;
  const live = s.pl.map((p, i) => i).filter(i => !s.pl[i].out);
  const teams = new Set(live.map(i => s.pl[i].team));
  if (teams.size <= 1) finish(s);
}
export function finish(s) {
  if (s.over) return;
  s.over = 1;
  const sc = scores(s); let best = -1;
  s.pl.forEach((p, i) => { if (!p.out && (best < 0 || sc[i] > sc[best])) best = i; });
  s.win = best < 0 ? 0 : best;
  ev(s, { e: 'over', win: s.win });
}
export function ranking(s) {
  const sc = scores(s);
  return s.pl.map((p, i) => i).sort((a, b) => (s.pl[a].out - s.pl[b].out) || sc[b] - sc[a] || a - b);
}

function springTrap(s, p, c) {
  const k = s.traps.findIndex(t => t.c === c && !allied(s, t.o, p.o));
  if (k < 0) return false;
  if (s.pl[p.o].doc === 3 && !s.traps[k].turn && rnd(s) < 0.5) return false;
  const t = s.traps[k]; s.traps.splice(k, 1);
  ev(s, { e: 'trap', c, id: p.id, o: t.o });
  if (t.turn && p.k !== K.PREMISE) { p.o = t.o; p.m = 2; p.done = 1; s.own[c] = t.o; ev(s, { e: 'convert', id: p.id, c, o: t.o }); return true; }
  hurt(s, p, s.pl[t.o].doc === 3 ? 3 : 2, t.o);
  return true;
}
function uncover(s, i) {
  const g = geo(s.R);
  s.traps = s.traps.filter(t => {
    if (allied(s, t.o, i) || t.turn) return true;
    if (s.pc.some(p => p.o === i && p.k === K.SCOUT && g.d(p.c, t.c) <= 2)) { ev(s, { e: 'uncover', c: t.c, o: i }); return false; }
    return true;
  });
}

/** Apply [op, a, b, c] for player i. Returns true when legal. */
export function act(s, i, cmd) {
  if (s.over || !cmd) return false;
  const [op, a = 0, b = 0, c = 0] = cmd;
  if (op === OP.RESIGN) { if (!s.pl[i] || s.pl[i].out) return false; const was = s.turn === i; eliminate(s, i, -1); s.seq++; if (was && !s.over) next(s); return true; }
  if (i !== s.turn) return false;
  if (op === OP.END) { s.seq++; next(s); return true; }
  if (op === OP.MOVE) {
    const p = byId(s, a);
    if (!p || p.o !== i || p.done || s.orders <= 0) return false;
    const r = reach(s, p), o = r.get(b);
    if (!o || o.blocked) return false;
    s.orders--; s.seq++; p.done = 1;
    const path = pathTo(r, p.c, b), start = p.c, walked = [];
    let stopped = false;
    for (const x of path) {
      if (x === b && o.atk) break;
      p.c = x; walked.push(x);
      if (!at2(s, x, p)) {
        if (springTrap(s, p, x)) { stopped = true; break; }
        claim(s, i, x, false);
        if (s.burn[x] && hurt(s, p, 1, -1)) { stopped = true; break; }
      }
    }
    ev(s, { e: 'move', id: p.id, from: start, path: walked, o: i });
    if (!stopped && o.atk) fight(s, p, at(s, b));
    else if (!stopped) claim(s, i, p.c, p.k !== K.SEED);
    else if (s.pc.includes(p) && p.o === i) claim(s, i, p.c, false);
    if (!s.over) uncover(s, i);
    autoEnd(s);
    return true;
  }
  if (op === OP.CARD) {
    const pl = s.pl[i], card = pl.hand[a];
    if (card === undefined || !canCard(s, i)) return false;
    const aim = CARDS[card].aim;
    if (aim === 'air') { if (!targets(s, i, card).includes(b) || !targets(s, i, card, b).includes(c)) return false; }
    else if (aim !== 'none' && !targets(s, i, card).includes(b)) return false;
    pl.hand.splice(a, 1); s.carded++; s.seq++;
    play(s, i, card, b, c);
    autoEnd(s);
    return true;
  }
  return false;
}
const at2 = (s, c, p) => s.pc.some(q => q !== p && q.c === c);

function fight(s, a, d) {
  const o = odds(s, a, d, a.c);
  let da = 0, dd = 0;
  if (s.board !== 2) { da = Math.floor(rnd(s) * 3); dd = Math.floor(rnd(s) * 3); if (s.luck && a.o === 0 && da < dd) da = dd; const l = s.pl[a.o].mods?.luck; if (l && da < dd && rnd(s) < l) da = dd; }
  const diff = o.diff + da - dd;
  ev(s, { e: 'fight', id: a.id, tid: d.id, c: d.c, from: a.c, atk: o.atk + da, def: o.def + dd, da, dd, diff, el: o.el, o: a.o });
  if (diff > 0) {
    const c = d.c; a.m = Math.min(3, a.m + 1);
    const by = a.o; a.c = c; // advance first so a convert lands elsewhere
    taken(s, d, by, diff, a);
    if (!s.over || s.pc.includes(a)) claim(s, by, c, true);
  } else if (diff === 0) { hurt(s, d, 1, a.o); hurt(s, a, 1, d.o); }
  else if (diff <= -3 && a.k !== K.PREMISE) taken(s, a, d.o, 9);
  else hurt(s, a, 1, d.o);
}

function play(s, i, card, b, c) {
  const g = geo(s.R), q = at(s, b);
  ev(s, { e: 'card', card, o: i, c: card === C.AMBUSH ? -1 : b, to: c });
  const around = [b, ...(g.nb[b] || [])];
  switch (card) {
    case C.SURGE: s.surge = 2; break;
    case C.STRIDE: s.stride = 1; break;
    case C.AMBUSH: s.traps.push({ c: b, o: i }); if (s.traps.length > 24) s.traps.shift(); break;
    case C.SWAY: q.o = i; q.m = 2; q.done = 1; s.own[b] = i; s.pl[i].glory += PIECES[q.k].val; ev(s, { e: 'convert', id: q.id, c: b, o: i }); break;
    case C.DREAD: hurt(s, q, 2, i); break;
    case C.MUSTER: { const p = add(s, i, K.TROOP, b); if (p) { p.done = 1; s.own[b] = i; ev(s, { e: 'spawn', id: p.id, c: b }); } break; }
    case C.FIRE:
      for (const x of around) {
        const p = at(s, x);
        if (p) hurt(s, p, x === b ? 2 : 1, allied(s, p.o, i) ? -1 : i);
        if (s.t[x] === G.FOREST) { s.t[x] = G.ASH; s.burn[x] = 2; }
        else if (x === b && s.t[x] !== G.WATER && s.t[x] !== G.CRUX && s.t[x] !== G.WELL) s.burn[x] = 2;
      }
      break;
    case C.WATER:
      for (const x of around) {
        s.burn[x] = 0; const p = at(s, x);
        if (p && !allied(s, p.o, i)) hurt(s, p, 1, i);
      }
      if (s.t[b] === G.HIGH) s.t[b] = G.SWAMP; else if (s.t[b] === G.PLAIN || s.t[b] === G.ASH) s.t[b] = G.WATER;
      break;
    case C.EARTH: s.t[b] = s.t[b] === G.WATER ? G.SWAMP : G.HIGH; s.burn[b] = 0; if (!q) s.own[b] = i; break;
    case C.AIR: q.c = c; claim(s, i, c, true); ev(s, { e: 'move', id: q.id, from: b, path: [c], o: i, fly: 1 }); break;
    case C.LIFE:
      for (const x of around) { const p = at(s, x); if (p && p.o === i) p.m = Math.min(3, p.m + 2); if (s.t[x] === G.ASH) s.t[x] = G.FOREST; }
      if (!q) { const p = add(s, i, K.SEED, b); if (p) { p.done = 1; s.own[b] = i; ev(s, { e: 'spawn', id: p.id, c: b }); } }
      break;
  }
}

export function canMove(s, i = s.turn) {
  if (s.orders <= 0) return false;
  return s.pc.some(p => p.o === i && !p.done && [...reach(s, p).values()].some(o => !o.blocked));
}
export const canCard = (s, i = s.turn) => s.carded < 1 + (s.pl[i].mods?.cards || 0);
function autoEnd(s) {
  if (s.over) return;
  if (s.pl[s.turn].out) return next(s);
  if (s.orders <= 0 && (!canCard(s, s.turn) || !s.pl[s.turn].hand.length)) next(s);
}

function begin(s, first) {
  const i = s.turn, pl = s.pl[i], g = geo(s.R);
  const md = pl.mods || {};
  s.orders = Math.max(1, s.per + (pl.extra || 0) + (s.round === 1 ? md.first || 0 : 0)); s.carded = 0; s.surge = 0; s.stride = 0;
  let wells = 0;
  for (let c = 0; c < g.n; c++) if (s.t[c] === G.WELL && s.own[c] === i) wells++;
  for (const p of s.pc.filter(p => p.o === i)) {
    p.done = 0;
    if (!first) {
      if (s.burn[p.c] && hurt(s, p, 1, -1)) continue;
      if (s.t[p.c] === G.WELL || g.nb[p.c].some(x => s.t[x] === G.WELL && s.own[x] === i) || (md.regen && s.round % 4 === 0)) p.m = Math.min(3, p.m + 1);
      if (p.k === K.SEED && ++p.age >= (pl.doc === 4 || md.grow ? 1 : 2)) {
        let k = GROUND[s.t[p.c]].grows;
        if (s.t[p.c] === G.PLAIN && g.nb[p.c].some(x => s.t[x] === G.WATER)) k = K.RAIDER;
        p.k = k; p.el = KIND_EL[k]; p.m = Math.max(p.m, 2);
        ev(s, { e: 'grow', id: p.id, c: p.c, k });
      }
    }
  }
  if (!first) { draw(s, i); if (wells && s.round % 2 === 0) draw(s, i); if (md.draw && s.round % 2 === 1) draw(s, i); }
  ev(s, { e: 'turn', o: i, round: s.round });
}
export function growsInto(s, c) {
  const g = geo(s.R);
  return s.t[c] === G.PLAIN && g.nb[c].some(x => s.t[x] === G.WATER) ? K.RAIDER : GROUND[s.t[c]].grows;
}
function next(s) {
  const n = s.pl.length;
  for (let k = 0; k < n; k++) {
    s.turn = (s.turn + 1) % n;
    if (s.turn === 0) {
      s.round++;
      for (let c = 0; c < s.burn.length; c++) if (s.burn[c]) s.burn[c]--;
      if (s.round > s.rounds) { s.round = s.rounds; return finish(s); }
      if (s.pact && s.round === s.pact) { s.pl.forEach((p, i) => { p.team = i; }); ev(s, { e: 'betray' }); }
    }
    if (!s.pl[s.turn].out) break;
  }
  begin(s, false);
}

// ------------------------------------------------------------------ wire form
const enc = a => a.map(v => String.fromCharCode(48 + v + 1)).join('');
const dec = str => Array.from(str, ch => ch.charCodeAt(0) - 49);
export function pack(s) {
  return { R: s.R, b: s.board, r: s.round, n: s.rounds, u: s.turn, o: s.orders, per: s.per, cd: s.carded, sg: s.surge, sd: s.stride, ov: s.over, w: s.win, q: s.seq,
    t: enc(s.t), ow: enc(s.own), bu: enc(s.burn),
    pc: s.pc.map(p => [p.id, p.o, p.k, p.c, p.m, p.done, p.age, p.el]),
    pl: s.pl.map(p => [p.doc, p.team, p.glory, p.out, p.home, p.kills, p.hand]),
    tr: s.pl.map((_, i) => s.traps.filter(t => t.o === i).length) };
}
export function unpack(w) {
  return { R: w.R, board: w.b, round: w.r, rounds: w.n, turn: w.u, orders: w.o, per: w.per, carded: w.cd, surge: w.sg, stride: w.sd, over: w.ov, win: w.w, seq: w.q, rng: 1, nid: 999,
    t: dec(w.t), own: dec(w.ow), burn: dec(w.bu), traps: [], ev: [], pact: 0,
    pc: w.pc.map(([id, o, k, c, m, done, age, el]) => ({ id, o, k, c, m, done, age, el })),
    pl: w.pl.map(([doc, team, glory, out, home, kills, hand]) => ({ doc, team, glory, out, home, kills, hand: hand.slice(), ai: 0, style: 0, skill: 1, focus: -1, spare: -1 })) };
}
export const clone = s => JSON.parse(JSON.stringify(s));
