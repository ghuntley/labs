// The six lesser games. The novel names only strategy-cards and says there are
// six in all, some on small boards; the rules here are invented.
// Each game: create(seed) -> state, moves(s), play(s, m), ai(s, lv, r), result(s) -> [a, b].
// `s.turn` is the side to move. In the secret-bid games side 0 chooses first and side 1 answers blind.
import { rng, shuffle, geometry } from './board.js';
import { STRAINS, SENSES, BLOOMS, KINDS, K } from './data.js';

const other = p => 1 - p;

// ------------------------------------------------------------ 1. strategy-cards
// A card is suit*8 + rank-1. Three courts are contested; each favours one suit.
export const suitOf = c => c >> 3, numOf = c => (c & 7) + 1;
export function courtScore(list, fav) {
  let v = 0; const seen = {};
  for (const c of list) { const n = numOf(c); v += suitOf(c) === fav ? n * 2 : n; seen[n] = (seen[n] || 0) + 1; if (seen[n] === 2) v += 6; }
  const run = list.map(numOf).sort((a, b) => a - b);
  for (let i = 2; i < run.length; i++) if (run[i] === run[i - 1] + 1 && run[i - 1] === run[i - 2] + 1) { v += 8; break; }
  return v;
}
const courtWins = s => [0, 1].map(p => s.courts.reduce((a, k) => { const d = courtScore(k.side[p], k.fav) - courtScore(k.side[other(p)], k.fav); return a + (d > 0 ? k.worth : 0); }, 0));
const cards = {
  id: 'cards', name: 'Strategy-cards', line: 0,
  text: 'Three courts are at stake. Take turns laying one card in a court; each side has six plays. A card of the court\'s favoured suit counts double, a pair adds 6 and a run of three adds 8. Once you may surrender a card and a point to see your rival\'s hand and draw a replacement. From your fourth play you may call the end: one more card each, then the courts are judged, and the caller gains 2 if ahead or loses 2 if not.',
  create(seed) {
    const r = rng(seed), deck = shuffle([...Array(32).keys()], r), suits = shuffle([0, 1, 2, 3], r), worth = shuffle([3, 4, 6], r);
    return { g: 'cards', turn: 0, n: 0, deck, hands: [deck.splice(0, 8), deck.splice(0, 8)], courts: [0, 1, 2].map(i => ({ fav: suits[i], worth: worth[i], side: [[], []] })),
      plays: [6, 6], seen: [false, false], pen: [0, 0], caller: -1, over: false };
  },
  moves(s) {
    if (s.over) return [];
    const p = s.turn, m = [];
    s.hands[p].forEach((c, i) => { for (let k = 0; k < 3; k++) m.push({ t: 'lay', i, k }); if (!s.seen[p]) m.push({ t: 'spy', i }); });
    if (s.caller < 0 && s.plays[p] <= 3 && s.plays[p] >= 2) m.push({ t: 'call' });
    return m;
  },
  play(s, m) {
    const p = s.turn, h = s.hands[p];
    if (s.over) return false;
    if (m.t === 'call') { if (s.caller >= 0 || s.plays[p] > 3 || s.plays[p] < 2) return false; s.caller = p; s.plays = [1, 1]; return true; }
    if (h[m.i] === undefined) return false;
    if (m.t === 'spy') { if (s.seen[p]) return false; h.splice(m.i, 1); h.push(s.deck.pop()); s.pen[p]++; s.seen[p] = true; return true; }
    if (m.t !== 'lay' || !s.courts[m.k]) return false;
    s.courts[m.k].side[p].push(h.splice(m.i, 1)[0]); s.plays[p]--; s.n++;
    if (s.plays[other(p)] > 0) s.turn = other(p);
    if (s.plays[0] <= 0 && s.plays[1] <= 0) s.over = true;
    return true;
  },
  result(s) {
    const w = courtWins(s), v = [w[0] - s.pen[0], w[1] - s.pen[1]];
    if (s.over && s.caller >= 0) v[s.caller] += w[s.caller] > w[other(s.caller)] ? 2 : -2;
    return v.map(x => Math.max(0, x));
  },
  ai(s, lv, r) {
    const p = s.turn, q = other(p), h = s.hands[p];
    // Unknown rival cards are imagined from what is unseen.
    const known = new Set([...h, ...s.courts.flatMap(k => [...k.side[0], ...k.side[1]])]);
    const guess = s.seen[p] ? s.hands[q] : shuffle([...Array(32).keys()].filter(c => !known.has(c)), r).slice(0, s.hands[q].length);
    const judge = (courts, left) => courts.reduce((a, k) => { const d = courtScore(k.side[p], k.fav) - courtScore(k.side[q], k.fav); const z = left <= 0 ? Math.sign(d) : Math.tanh(d / (3 + left * 2.2)); return a + z * k.worth; }, 0);
    const withCard = (courts, k, who, c) => courts.map((x, i) => (i === k ? { ...x, side: x.side.map((l, j) => (j === who ? [...l, c] : l)) } : x));
    const bestFor = (courts, who, hand, left) => { let bv = who === p ? -1e9 : 1e9, bm = null; hand.forEach((c, i) => { for (let k = 0; k < 3; k++) { const nx = withCard(courts, k, who, c); const v = judge(nx, left) - (who === p ? 1 : -1) * numOf(c) * 0.03 * left; if (who === p ? v > bv : v < bv) { bv = v; bm = { i, k, nx }; } } }); return bm; };
    if (!s.seen[p] && s.n >= 3 && s.n <= 6 && lv >= 2 && r() < 0.5) {
      const val = c => Math.max(...s.courts.map(k => courtScore([...k.side[p], c], k.fav) - courtScore(k.side[p], k.fav)));
      let wi = 0; h.forEach((c, i) => { if (val(c) < val(h[wi])) wi = i; });
      if (val(h[wi]) <= 5) return { t: 'spy', i: wi };
    }
    if (s.caller < 0 && s.plays[p] <= 3 && s.plays[p] >= 2) {
      const a = bestFor(s.courts, p, h, 0), b = bestFor(a.nx, q, guess, 0), w = courtWins({ courts: b.nx });
      if (w[p] - w[q] >= (s.seen[p] ? 3 : 6) - (lv < 2 ? 3 : 0)) return { t: 'call' };
    }
    const left = s.plays[p] + s.plays[q] - 2;
    let best = null, bv = -1e9;
    h.forEach((c, i) => { for (let k = 0; k < 3; k++) {
      let v; const nx = withCard(s.courts, k, p, c);
      if (lv >= 2 && s.plays[q] > 0) { const b = bestFor(nx, q, guess, Math.max(0, left)); v = judge(b.nx, Math.max(0, left)); }
      else v = judge(nx, Math.max(0, left + 1));
      v -= numOf(c) * 0.02 * left; v += r() * [7, 4.5, 2.5, 1, 0.1][lv];
      if (v > bv) { bv = v; best = { t: 'lay', i, k }; }
    } });
    return best;
  },
};

// ------------------------------------------------------------ 2. precedence
const precedence = {
  id: 'precedence', name: 'Precedence', line: 1,
  text: 'Three pieces each, twelve moves each. Move one piece up to two cells. Every cell you cross becomes yours. Step onto an enemy to take it, but only if another of your pieces stands beside it. Reach the far gate to win at once; otherwise the most ground wins, and each piece left counts three.',
  create(seed) {
    const g = geometry(3), r = rng(seed);
    const own = new Array(g.n).fill(-1), rock = new Array(g.n).fill(0);
    const gates = [g.at(-1, 3), g.at(1, -3)];
    const pcs = [[g.at(-2, 2), g.at(-1, 2), g.at(0, 2)], [g.at(2, -2), g.at(1, -2), g.at(0, -2)]];
    for (let i = 0; i < 2; i++) { const c = r.int(g.n), t = g.at(-g.q[c], -g.r[c]); if (Math.abs(g.r[c]) <= 1 && c !== t) { rock[c] = 1; rock[t] = 1; } }
    pcs.forEach((l, p) => l.forEach(c => { own[c] = p; }));
    return { g: 'precedence', turn: 0, n: 0, own, rock, gates, pcs, over: false, win: -1 };
  },
  moves(s) {
    if (s.over) return [];
    const g = geometry(3), p = s.turn, out = [];
    const occ = c => (s.pcs[p].includes(c) ? 1 : s.pcs[other(p)].includes(c) ? 2 : 0);
    s.pcs[p].forEach((from, i) => {
      const can = c => c >= 0 && !s.rock[c] && occ(c) !== 1 && (occ(c) === 0 || s.pcs[p].some((f, j) => j !== i && g.d(f, c) === 1));
      const seen = new Set();
      for (let d = 0; d < 6; d++) {
        const a = g.nb[from * 6 + d]; if (!can(a)) continue;
        if (!seen.has(a)) { seen.add(a); out.push({ i, c: a, via: -1 }); }
      }
      for (let d = 0; d < 6; d++) {
        const a = g.nb[from * 6 + d]; if (!can(a) || occ(a) || a === s.gates[other(p)]) continue;
        for (let e = 0; e < 6; e++) { const b = g.nb[a * 6 + e]; if (b !== from && can(b) && !seen.has(b)) { seen.add(b); out.push({ i, c: b, via: a }); } }
      }
    });
    return out.length ? out : [{ pass: 1 }];
  },
  play(s, m) {
    const p = s.turn;
    if (!m.pass) {
      const mv = this.moves(s).find(x => x.i === m.i && x.c === m.c); if (!mv) return false;
      const foe = s.pcs[other(p)], j = foe.indexOf(m.c); if (j >= 0) foe.splice(j, 1);
      s.pcs[p][m.i] = m.c; s.own[m.c] = p; if (mv.via >= 0) s.own[mv.via] = p;
      s.last = m.c;
      if (m.c === s.gates[other(p)] || !foe.length) { s.over = true; s.win = p; return true; }
    }
    s.turn = other(p); if (++s.n >= 24) s.over = true;
    return true;
  },
  result(s) { const v = [0, 1].map(p => s.own.filter(o => o === p).length + 3 * s.pcs[p].length); if (s.win >= 0) v[s.win] = Math.max(v[s.win], v[other(s.win)]) + 10; return v; },
  ai(s, lv, r) {
    const g = geometry(3), me = s.turn;
    const ev = t => {
      if (t.win >= 0) return t.win === me ? 1000 - t.n : -1000 + t.n;
      const v = this.result(t); let x = v[me] - v[other(me)];
      for (const p of [0, 1]) { const sg = p === me ? 1 : -1; let near = 9; for (const c of t.pcs[p]) { near = Math.min(near, g.d(c, t.gates[other(p)])); for (const f of t.pcs[p]) if (f !== c && g.d(f, c) <= 2) x += sg * 0.4; } x -= sg * near * near * 0.35; }
      return x;
    };
    const cp = t => ({ ...t, own: t.own.slice(), pcs: t.pcs.map(l => l.slice()) });
    const depth = [1, 2, 2, 2, 3][lv] ?? 2;
    const ab = (t, d, a, b) => {
      if (!d || t.over) return ev(t);
      const max = t.turn === me; let best = max ? -1e9 : 1e9;
      const kids = this.moves(t).map(m => { const u = cp(t); this.play(u, m); return [ev(u), u]; }).sort((x, y) => (max ? y[0] - x[0] : x[0] - y[0])).slice(0, 10);
      for (const [, u] of kids) { const v = ab(u, d - 1, a, b); if (max) { best = Math.max(best, v); a = Math.max(a, v); } else { best = Math.min(best, v); b = Math.min(b, v); } if (a >= b) break; }
      return best;
    };
    let best = null, bv = -1e9;
    for (const m of this.moves(s)) { const u = cp(s); this.play(u, m); const v = ab(u, depth - 1, -1e9, 1e9) + r() * [5, 9, 5, 1.5, 0.3][lv]; if (v > bv) { bv = v; best = m; } }
    return best;
  },
};

// ------------------------------------------------------------ 3. die-matching
export const HABITS = [
  { name: 'Miser', text: 'This rival hoards high tiles for the richest prizes.' },
  { name: 'Raider', text: 'This rival spends high tiles early.' },
  { name: 'Mirror', text: 'This rival tends to answer one above your last tile.' },
];
function habitPick(s, p, tiles) {
  const prize = s.prizes[s.n] + s.pot, rest = s.prizes.slice(s.n + 1), k = tiles.length;
  const idx = Math.round((rest.filter(x => x < prize).length / Math.max(1, k - 1)) * (k - 1));
  if (s.habit === 0) return tiles[prize >= 5 ? k - 1 : Math.min(idx, k >> 1)];
  if (s.habit === 1) return tiles[s.n < 3 ? k - 1 : Math.max(0, idx - 1)];
  const last = s.hist[s.hist.length - 1];
  if (!last) return tiles[idx];
  const want = (p ? last.a : last.b) + 1;
  return tiles.find(v => v >= want) ?? tiles[0];
}
const dice = {
  id: 'dice', name: 'Die-matching', line: 2, blind: true,
  text: 'You each hold tiles one to six, and all six prizes are laid out in order. Each round, commit one tile in secret. The higher tile takes the prize, but a one topples a six. On a tie the prize carries over. Every rival has a habit worth reading.',
  create(seed) { const r = rng(seed); return { g: 'dice', turn: 0, n: 0, prizes: shuffle([1, 2, 3, 4, 5, 6], r), tiles: [[1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6]], bid: [0, 0], pot: 0, pts: [0, 0], hist: [], over: false, habit: r.int(3) }; },
  moves(s) { return s.over ? [] : s.tiles[s.turn].map(v => ({ v })); },
  play(s, m) {
    const t = s.tiles[s.turn], i = t.indexOf(m.v); if (i < 0 || s.over) return false;
    t.splice(i, 1); s.bid[s.turn] = m.v;
    if (s.turn === 0) { s.turn = 1; return true; }
    const [a, b] = s.bid, prize = s.prizes[s.n] + s.pot, w = beats(a, b);
    if (w === 0) s.pot = prize; else { s.pts[w > 0 ? 0 : 1] += prize; s.pot = 0; }
    s.hist.push({ a, b, prize, w }); s.bid = [0, 0]; s.turn = 0;
    if (++s.n >= 6) s.over = true;
    return true;
  },
  result: s => s.pts.slice(),
  // How faithfully a rival of this level keeps to habit.
  faith: lv => [0.6, 0.52, 0.45, 0.38, 0.3][lv],
  ai(s, lv, r) {
    const p = s.turn, mine = s.tiles[p];
    if (mine.length === 1) return { v: mine[0] };
    if (p === 1 && r() < this.faith(lv)) return { v: habitPick(s, p, mine) };
    const theirs = p === 1 ? [...s.tiles[0], s.bid[0]].sort((a, b) => a - b) : s.tiles[1].slice();
    const prize = s.prizes[s.n] + s.pot, rest = s.prizes.slice(s.n + 1), k = mine.length;
    const rank = rest.filter(x => x < prize).length;
    let guess;
    if (p === 0) { const h = habitPick(s, 1, theirs), f = this.faith(s.foe ?? 2); guess = theirs.map(v => (v === h ? f : 0) + (1 - f) / k); }
    else guess = theirs.map((v, i) => Math.exp(-((i - rank) ** 2) / 2) + 0.2);
    const tot = guess.reduce((a, b) => a + b, 0);
    // value of keeping tiles: match remaining tiles to remaining prizes by rank
    const sorted = rest.slice().sort((a, b) => a - b);
    const keep = v => { const left = mine.filter(x => x !== v); return left.reduce((a, x, i) => a + sorted[i] * ((x - (i + 0.5) * (7 / (k + 1)) - 0.5) * 0.12), 0); };
    const sc = mine.map(v => { let e = 0; theirs.forEach((w, i) => { const b = beats(v, w); e += ((b === 0 ? 0 : b) * guess[i]) / tot; }); return e * prize * 2 + keep(v) * 2 + (p === 1 ? r() * 2 : r() * 0.5); });
    return { v: mine[sc.indexOf(Math.max(...sc))] };
  },
};
export const beats = (a, b) => (a === b ? 0 : a === 1 && b === 6 ? 1 : a === 6 && b === 1 ? -1 : a > b ? 1 : -1);

// ------------------------------------------------------------ 4. the nursery
export const PLOTS = ['high', 'wild', 'home', 'far'];
const nursery = {
  id: 'nursery', name: 'The Nursery', line: 3,
  text: 'Four beds, one of each ground, and five seeds offered in turn. Each seed shows one sign. You have three readings for the whole game; a second sign reveals the strain. Plant the seed in a free bed or let it go. The richer harvest wins. Both gardeners are offered the same seeds.',
  create(seed) {
    const r = rng(seed), offer = [0, 1, 2, 3, r.int(4)]; shuffle(offer, r);
    const sign = offer.map(() => r.int(3));
    return { g: 'nursery', turn: 0, n: 0, offer, sign, side: [0, 1].map(() => ({ i: 0, reads: 3, kn: offer.map((_, i) => 1 << sign[i]), beds: {}, skip: 1 })), over: false };
  },
  moves(s) {
    if (s.over) return [];
    const S = s.side[s.turn], m = PLOTS.filter(b => S.beds[b] === undefined).map(b => ({ t: 'plant', b }));
    if (S.skip > 0) m.push({ t: 'skip' });
    if (S.reads > 0 && nurseryLeft(s, s.turn).length > 1) for (let j = 0; j < 3; j++) if (!((S.kn[S.i] >> j) & 1)) m.push({ t: 'read', j });
    return m;
  },
  play(s, m) {
    if (!this.moves(s).some(x => x.t === m.t && x.b === m.b && x.j === m.j)) return false;
    const S = s.side[s.turn];
    if (m.t === 'read') { S.reads--; S.kn[S.i] |= 1 << m.j; return true; }
    if (m.t === 'skip') S.skip--; else S.beds[m.b] = s.offer[S.i];
    S.i++;
    if (Object.keys(S.beds).length === 4) { if (s.turn === 0) s.turn = 1; else s.over = true; }
    return true;
  },
  result: s => s.side.map(S => PLOTS.reduce((a, b) => a + (S.beds[b] === undefined ? 0 : crop(S.beds[b], b)), 0)),
  ai(s, lv, r) {
    const S = s.side[s.turn], L = nurseryLeft(s, s.turn), free = PLOTS.filter(b => S.beds[b] === undefined);
    const exp = (b, l = L) => l.reduce((a, i) => a + crop(i, b), 0) / l.length;
    const base = b => exp(b, [0, 1, 2, 3]);
    if (S.reads > 0 && L.length > 1) {
      const spread = Math.max(...free.map(b => Math.max(...L.map(i => crop(i, b))) - exp(b)));
      if ((spread > 60 && (free.length > 1 || S.skip)) && r() < 0.4 + lv * 0.15) return this.moves(s).find(m => m.t === 'read');
    }
    let best = null, bv = -1e9;
    for (const b of free) { const v = exp(b) - base(b) * (free.length > 1 ? 0.8 : 0) + r() * (4 - lv) * 40; if (v > bv) { bv = v; best = { t: 'plant', b }; } }
    const gain = exp(best.b) - base(best.b);
    if (S.skip && gain < -10 + (lv - 2) * 5) return { t: 'skip' };
    return best;
  },
};
export const crop = (strain, b) => KINDS[K[BLOOMS[strain][b]]].val;
export function nurseryLeft(s, p) { const S = s.side[p], st = STRAINS[s.offer[S.i]]; return [0, 1, 2, 3].filter(i => SENSES.every((X, j) => !((S.kn[S.i] >> j) & 1) || STRAINS[i][X.id] === st[X.id])); }

// ------------------------------------------------------------ 5. encirclement
export const GW = 6;
const gnb = c => { const x = c % GW, y = (c / GW) | 0, o = []; if (x > 0) o.push(c - 1); if (x < GW - 1) o.push(c + 1); if (y > 0) o.push(c - GW); if (y < GW - 1) o.push(c + GW); return o; };
function group(b, c) { const col = b[c], st = [c], seen = new Set(st), lib = new Set(); while (st.length) { const x = st.pop(); for (const y of gnb(x)) { if (b[y] < 0) lib.add(y); else if (b[y] === col && !seen.has(y)) { seen.add(y); st.push(y); } } } return { st: [...seen], lib: lib.size }; }
function place(b, c, p) {
  if (b[c] >= 0) return -1;
  b[c] = p; let cap = 0;
  for (const y of gnb(c)) if (b[y] === other(p)) { const g = group(b, y); if (!g.lib) { for (const x of g.st) b[x] = -1; cap += g.st.length; } }
  if (!group(b, c).lib) return -1;
  return cap;
}
export function territory(b) {
  const own = b.slice(), seen = new Set();
  for (let c = 0; c < b.length; c++) if (b[c] < 0 && !seen.has(c)) {
    const reg = [c], st = [c], touch = new Set(); seen.add(c);
    while (st.length) { const x = st.pop(); for (const y of gnb(x)) { if (b[y] >= 0) touch.add(b[y]); else if (!seen.has(y)) { seen.add(y); reg.push(y); st.push(y); } } }
    if (touch.size === 1) for (const x of reg) own[x] = [...touch][0];
  }
  return own;
}
const circle = {
  id: 'circle', name: 'Encirclement', line: 4,
  text: 'Place stones in turn on a six by six field. A group with no free neighbour is captured. After ten stones each, or two passes, every stone and every fenced-off point counts one, and every capture counts one. The second player receives two points.',
  create(seed) {
    const b = new Array(GW * GW).fill(-1), r = rng(seed), c = [7, 8, 13, 14][r.int(4)];
    b[c] = 0; b[GW * GW - 1 - c] = 1;
    return { g: 'circle', turn: 0, n: 0, b, cap: [0, 0], left: [10, 10], pass: 0, ko: -1, over: false, last: -1 };
  },
  moves(s) { if (s.over) return []; const m = [{ c: -1 }]; for (let c = 0; c < s.b.length; c++) if (s.b[c] < 0 && c !== s.ko && place(s.b.slice(), c, s.turn) >= 0) m.push({ c }); return m; },
  play(s, m) {
    const p = s.turn; if (s.over) return false;
    if (m.c === -1) { s.pass++; s.ko = -1; }
    else {
      if (!(m.c >= 0 && m.c < s.b.length) || m.c === s.ko) return false;
      const b = s.b.slice(), cap = place(b, m.c, p); if (cap < 0) return false;
      s.ko = cap === 1 && group(b, m.c).st.length === 1 ? s.b.findIndex((v, i) => v === other(p) && b[i] < 0) : -1;
      s.b = b; s.cap[p] += cap; s.pass = 0; s.last = m.c;
    }
    s.left[p]--; s.turn = other(p); s.n++;
    if (s.pass >= 2 || (s.left[0] <= 0 && s.left[1] <= 0)) s.over = true;
    return true;
  },
  result(s) { const t = territory(s.b); return [0, 1].map(p => t.filter(v => v === p).length + s.cap[p] + (p ? 2 : 0)); },
  ai(s, lv, r) {
    const me = s.turn, ms = this.moves(s).filter(m => m.c >= 0);
    const infl = (b, cap) => { // influence: each empty point leans to the nearest colour
      let v = (cap[me] - cap[other(me)]) * 1.5; const libs = new Map();
      for (let c = 0; c < b.length; c++) {
        if (b[c] >= 0) { let g = libs.get(c); if (!g) { g = group(b, c); for (const x of g.st) libs.set(x, g); } const sg = b[c] === me ? 1 : -1; v += sg * (g.lib === 1 ? -1.5 : g.lib === 2 ? 0.6 : 1.2); continue; }
        const x = c % GW, y = (c / GW) | 0; let f = 0;
        for (let d = 0; d < b.length; d++) if (b[d] >= 0) { const k = Math.abs((d % GW) - x) + Math.abs(((d / GW) | 0) - y); if (k <= 3) f += (b[d] === me ? 1 : -1) / (k * k); }
        v += Math.max(-1, Math.min(1, f));
      }
      return v;
    };
    const scored = ms.map(m => { const b = s.b.slice(), k = place(b, m.c, me), cap = s.cap.slice(); cap[me] += k; return { m, b, cap, v: infl(b, cap) + r() * [5, 3, 1.5, 2.5, 0.8][lv] }; }).sort((a, b) => b.v - a.v);
    if (!scored.length) return { c: -1 };
    let pool = scored;
    if (lv >= 3 && s.left[other(me)] > 0) for (const q of (pool = scored.slice(0, lv === 4 ? 8 : 5))) {
      let worst = 1e9;
      for (let c = 0; c < q.b.length; c++) if (q.b[c] < 0) { const b = q.b.slice(), k = place(b, c, other(me)); if (k < 0) continue; const cap = q.cap.slice(); cap[other(me)] += k; worst = Math.min(worst, infl(b, cap)); }
      if (worst < 1e9) q.v = worst;
    }
    return pool.sort((a, b) => b.v - a.v)[0].m;
  },
};

// ------------------------------------------------------------ 6. elements
// In the hand game each element overcomes two others: the classic ring, and an inner star.
export const duel = (a, b) => (a === b ? 0 : (b - a + 5) % 5 <= 2 ? 1 : -1);
const elements = {
  id: 'elements', name: 'Elements', line: 5, blind: true,
  text: 'Seven hands. Each hand both players show one of the five lesser elements in secret: blade cuts cloth, cloth wraps stone, stone dams water, water quenches fire, fire melts blade. Each also masters the next but one: blade pierces stone, cloth soaks water, stone smothers fire, water rusts blade, fire burns cloth. No element may be shown more than twice. A win scores one, and two if it follows a win. Rivals like to open with a favourite and then counter whatever you showed last.',
  create(seed) { return { g: 'elements', turn: 0, n: 0, use: [[2, 2, 2, 2, 2], [2, 2, 2, 2, 2]], bid: [-1, -1], pts: [0, 0], run: [0, 0], hist: [], over: false, fav: rng(seed).int(5) }; },
  moves(s) { return s.over ? [] : [0, 1, 2, 3, 4].filter(e => s.use[s.turn][e] > 0).map(e => ({ e })); },
  play(s, m) {
    if (s.over || !(s.use[s.turn][m.e] > 0)) return false;
    s.use[s.turn][m.e]--; s.bid[s.turn] = m.e;
    if (s.turn === 0) { s.turn = 1; return true; }
    const [a, b] = s.bid, w = duel(a, b);
    if (w) { const p = w > 0 ? 0 : 1; s.pts[p] += s.run[p] ? 2 : 1; s.run[p] = 1; s.run[other(p)] = 0; } else s.run = [0, 0];
    s.hist.push({ a, b, w }); s.bid = [-1, -1]; s.turn = 0;
    if (++s.n >= 7) s.over = true;
    return true;
  },
  result: s => s.pts.slice(),
  faith: lv => [0.6, 0.5, 0.42, 0.35, 0.3][lv],
  ai(s, lv, r) {
    const p = s.turn, mine = this.moves(s).map(m => m.e);
    const theirs = s.use[other(p)].slice(); if (p === 1) theirs[s.bid[0]]++;
    const last = s.hist[s.hist.length - 1];
    // The rival's habit: open with a favourite, then answer whatever you showed last.
    const habit = opts => { const c = last ? opts.filter(e => duel(e, last.a) > 0) : opts.filter(e => e === s.fav); return c.length ? c : opts; };
    if (p === 1 && r() < this.faith(lv)) return { e: r.pick(habit(mine)) };
    const opts = [0, 1, 2, 3, 4].filter(e => theirs[e] > 0);
    let pr;
    if (p === 0) { const h = habit(opts), f = this.faith(s.foe ?? 2); pr = [0, 1, 2, 3, 4].map(e => (theirs[e] ? (1 - f) / opts.length + (h.includes(e) ? f / h.length : 0) : 0)); }
    else {
      pr = theirs.map(n => n * 1.0);
      for (const h of s.hist) if (pr[h.a]) pr[h.a] += 0.4;
      if (last) for (let e = 0; e < 5; e++) if (pr[e] && duel(e, last.b) > 0) pr[e] += 1.5;
    }
    const tot = pr.reduce((a, b) => a + b, 0) || 1;
    const val = mine.map(e => { let v = 0; for (let f = 0; f < 5; f++) { const d = duel(e, f); v += ((d > 0 ? (s.run[p] ? 2 : 1) : d < 0 ? -(s.run[other(p)] ? 2 : 1) : 0) * pr[f]) / tot; } return v; });
    const temp = p === 0 ? 0.15 : 0.4, ws = val.map(v => Math.exp(v / temp));
    let x = r() * ws.reduce((a, b) => a + b, 0);
    for (let i = 0; i < mine.length; i++) { x -= ws[i]; if (x <= 0) return { e: mine[i] }; }
    return { e: mine[mine.length - 1] };
  },
};

export const LESSER = [cards, precedence, dice, nursery, circle, elements];
export const lesser = id => LESSER.find(g => g.id === id);
export function autoplay(s, lv = [2, 2], seed = 1) {
  const G = lesser(s.g), r = rng(seed);
  for (let i = 0; i < 400 && !s.over; i++) if (!G.play(s, G.ai(s, lv[s.turn], r))) G.play(s, G.moves(s)[0]);
  return G.result(s);
}
