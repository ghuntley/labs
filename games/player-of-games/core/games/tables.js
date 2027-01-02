// The card and hand games: Bluff, Strategy-cards, the Game of Elements and Three Cups.
import { rnd, ri, pick, shuffle, base, best, end, result } from './util.js';

// ================================================================== Bluff
const RANKS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];
function deal(s) {
  s.hands = s.lives.map(l => (l > 0 ? Array.from({ length: 4 }, () => 1 + ri(s, 6)) : []));
  s.bid = null; s.shown = false;
}
const total = s => s.hands.reduce((a, h) => a + h.length, 0);
const countR = (s, r) => s.hands.reduce((a, h) => a + h.filter(x => x === r).length, 0);
function binom(n, k, p) { // P(X >= k)
  if (k <= 0) return 1; if (k > n) return 0;
  let c = 1, acc = 0; for (let i = 0; i <= n; i++) { if (i >= k) acc += c * p ** i * (1 - p) ** (n - i); c = c * (n - i) / (i + 1); } return acc;
}
const nextAlive = (s, i) => { do i = (i + 1) % s.n; while (s.lives[i] <= 0); return i; };

export const bluff = {
  id: 'bluff', name: 'Bluff', origin: 'Chiark', view: 'table', seats: 3,
  blurb: 'A card game of nerve, with just a little luck in it.',
  rules: ['Everyone holds four hidden cards ranked I to VI.',
    'In turn, raise the bid: claim that at least so many cards of one rank are held around the table. A raise needs more cards, or the same number of a higher rank.',
    'Or call the last bid a bluff. All hands are shown. Whoever was wrong loses a life.',
    'Lose every life and you are out. Be the last one holding on.'],
  create(o = {}) { const s = base(o, 3); s.max = o.lives || 3; s.lives = new Array(s.n).fill(s.max); s.last = ''; deal(s); return s; },
  legal(s) {
    if (s.over) return [];
    const out = [], T = total(s);
    if (s.bid) out.push({ btn: 'call', label: 'Call bluff' });
    const q0 = s.bid ? s.bid.q : 1;
    for (let q = q0; q <= Math.min(T, q0 + 2); q++) for (let r = 1; r <= 6; r++) if (!s.bid || q > s.bid.q || r > s.bid.r) out.push({ btn: `b${q}.${r}`, q, r, label: `${q} × ${RANKS[r]}` });
    return out;
  },
  act(s, a) {
    const me = s.turn; s.ply++;
    if (a.btn === 'call') {
      const n = countR(s, s.bid.r), truth = n >= s.bid.q, loser = truth ? me : s.bid.by;
      s.lives[loser]--; s.reveal = { hands: s.hands.map(h => h.slice()), r: s.bid.r, n, q: s.bid.q, by: s.bid.by, caller: me, loser };
      s.ev.push({ e: 'reveal', ...s.reveal });
      const alive = s.lives.map((l, i) => i).filter(i => s.lives[i] > 0);
      if (alive.length === 1 || s.lives[0] <= 0) { const sc = s.lives.slice(); if (alive.length > 1) { const w = alive.sort((x, y) => sc[y] - sc[x])[0]; sc[w] += 0.5; } return end(s, sc, s.lives[0] > 0 ? 'The last nerve at the table is yours.' : 'Your nerve ran out first.'); }
      deal(s); s.turn = s.lives[loser] > 0 ? loser : nextAlive(s, loser); return;
    }
    s.reveal = null; s.bid = { q: a.q, r: a.r, by: me }; s.ev.push({ e: 'bid', o: me, text: `${a.q} × ${RANKS[a.r]}` });
    s.turn = nextAlive(s, me);
  },
  odds(s, q, r, who = s.turn) { const h = s.hands[who], mine = h.filter(x => x === r).length; return binom(total(s) - h.length, q - mine, 1 / 6 + 0.03); },
  ai(s) {
    const acts = this.legal(s), bids = acts.filter(a => a.q);
    const noise = (1 - s.skill) * 0.6;
    if (s.bid && (!bids.length || this.odds(s, s.bid.q, s.bid.r) + (rnd(s) - 0.5) * noise < 0.3)) return acts[0];
    const bluffing = rnd(s) < 0.12 + (1 - s.skill) * 0.3;
    return best(s, bids, a => this.odds(s, a.q, a.r) * (bluffing ? 0.3 : 1) - (a.q - (s.bid?.q || 1)) * 0.08, 0.9);
  },
  result,
  status: s => (s.bid ? `Standing bid: ${s.bid.q} × ${RANKS[s.bid.r]}` : 'Open the bidding'),
  table(s) {
    const R = s.reveal;
    return { kind: 'bluff', seats: s.hands.map((h, i) => ({ lives: s.lives[i], max: s.max, cards: (R ? R.hands[i] : h).map(r => ({ t: i === 0 || R ? RANKS[r] : '', hidden: !(i === 0 || R), hit: R && r === R.r })) })),
      centre: R ? `${R.n} × ${RANKS[R.r]} on the table. The bid was ${R.q}.` : s.bid ? `${s.bid.q} × ${RANKS[s.bid.r]}` : 'No bid yet', by: R ? R.loser : s.bid?.by, hint: s.bid && !s.over ? `Chance it holds: ${Math.round(this.odds(s, s.bid.q, s.bid.r, 0) * 100)}%` : '' };
  },
};

// ================================================================== Strategy-cards
const SUITS = ['Fleet', 'Court', 'Coin'], SUIT_I = ['✦', '♛', '●'];
export const stratagem = {
  id: 'stratagem', name: 'Strategy-cards', origin: 'Eä', view: 'table', seats: 3,
  blurb: 'The lesser game played before every great board. Spend early to learn, or late to win.',
  rules: ['Seven territories are contested, one each round, each worth points and bearing a suit.',
    'Everyone commits one card in secret. A card matching the territory\'s suit counts 3 higher. The highest takes the points; ties for highest cancel out.',
    'Each card is spent once played. Playing a card of 3 or less is a probe: you glimpse two cards in every rival hand.',
    'The last two territories are worth the most. Whoever holds the most points wins.'],
  create(o = {}) {
    const s = base(o, 3);
    const deck = shuffle(s, Array.from({ length: 27 }, (_, i) => ({ v: 1 + (i % 9), u: (i / 9) | 0, id: i })));
    s.hands = Array.from({ length: s.n }, () => deck.splice(0, 7).sort((a, b) => a.v - b.v));
    s.prizes = [2, 3, 3, 4, 5, 7, 9].map(v => ({ v, u: ri(s, 3) }));
    s.round = 0; s.pts = new Array(s.n).fill(0); s.commit = []; s.lastT = null; s.seenBy = Array.from({ length: s.n }, () => new Set());
    return s;
  },
  legal(s) { return s.over ? [] : s.hands[s.turn].map(c => ({ btn: 'c' + c.id, id: c.id, label: `${c.v} ${SUIT_I[c.u]}` })); },
  power: (c, u) => c.v + (c.u === u ? 3 : 0),
  act(s, a) {
    const h = s.hands[s.turn], i = h.findIndex(c => c.id === a.id), c = h.splice(i, 1)[0];
    s.commit[s.turn] = c; s.ev.push({ e: 'commit', o: s.turn }); s.ply++;
    if (s.turn < s.n - 1) { s.turn++; return; }
    const P = s.prizes[s.round], pw = s.commit.map(c => this.power(c, P.u));
    let w = -1; const order = [...new Set(pw)].sort((x, y) => y - x);
    for (const v of order) { const who = pw.map((x, k) => (x === v ? k : -1)).filter(k => k >= 0); if (who.length === 1) { w = who[0]; break; } }
    if (w >= 0) s.pts[w] += P.v;
    s.commit.forEach((c, k) => { if (c.v <= 3) s.hands.forEach((hh, j) => { if (j !== k) for (const x of shuffle(s, hh.filter(x => !s.seenBy[k].has(x.id))).slice(0, 2)) s.seenBy[k].add(x.id); }); });
    s.lastT = { cards: s.commit, w, prize: P };
    s.ev.push({ e: 'trick', w, v: P.v, cards: s.commit });
    s.commit = []; s.turn = 0; s.round++;
    if (s.round >= s.prizes.length) end(s, s.pts.slice(), `Points: ${s.pts.join(' · ')}.`);
  },
  ai(s) {
    const me = s.turn, P = s.prizes[s.round], h = s.hands[me], left = s.prizes.slice(s.round);
    const known = s.hands.flatMap((hh, j) => (j === me ? [] : hh.filter(c => s.seenBy[me].has(c.id))));
    // spend strength in proportion to the prize, favouring suited cards
    const rank = left.filter(p => p.v > P.v).length;
    const worth = c => c.v + (c.u === P.u ? 4 : 0) - left.slice(1).filter(p => p.u === c.u && p.v > P.v).length * 0.7;
    const sorted = h.slice().sort((a, b) => worth(b) - worth(a));
    let choice = sorted[Math.min(sorted.length - 1, rank)];
    const threat = Math.max(0, ...known.map(c => this.power(c, P.u)));
    if (threat && P.v >= 4) { const beat = sorted.filter(c => this.power(c, P.u) > threat); if (beat.length && this.power(choice, P.u) <= threat && worth(beat[beat.length - 1]) - worth(choice) < 4) choice = beat[beat.length - 1]; }
    if (rnd(s) > 0.15 + s.skill * 0.85) choice = pick(s, h);
    return { btn: 'c' + choice.id, id: choice.id };
  },
  result,
  status: s => (s.over ? 'All territories claimed' : `Round ${s.round + 1}/7 · ${s.prizes[s.round].v} points · ${SUITS[s.prizes[s.round].u]}`),
  table(s) {
    const card = (c, o = {}) => ({ t: String(c.v), sub: SUITS[c.u], icon: SUIT_I[c.u], suit: c.u, ...o });
    const P = s.prizes[s.round];
    return { kind: 'trick',
      seats: s.hands.map((h, i) => ({ pts: s.pts[i], cards: h.map(c => (i === 0 ? card(c, { btn: 'c' + c.id, hit: P && c.u === P.u }) : s.seenBy[0].has(c.id) || s.over ? card(c) : { hidden: true })), played: s.commit[i] ? { hidden: true } : s.lastT && !s.commit.length ? card(s.lastT.cards[i], { won: s.lastT.w === i }) : null })),
      prize: P ? { t: String(P.v), sub: SUITS[P.u], icon: SUIT_I[P.u], suit: P.u } : null,
      next: s.prizes.slice(s.round + 1).map(p => `${p.v}${SUIT_I[p.u]}`).join('  '),
      centre: s.lastT ? (s.lastT.w >= 0 ? `{${s.lastT.w}} took ${s.lastT.prize.v}` : 'The high cards cancelled out') : 'Choose a card to commit' };
  },
};

// ================================================================== Elements
export const SIGNS = ['Blade', 'Cloth', 'Stone', 'Water', 'Fire'];
const WHY = { '0>1': 'Blade cuts cloth', '1>2': 'Cloth wraps stone', '2>3': 'Stone dams water', '3>4': 'Water quenches fire', '4>0': 'Fire melts blade',
  '0>3': 'Blade parts water', '3>1': 'Water soaks cloth', '1>4': 'Cloth smothers fire', '4>2': 'Fire cracks stone', '2>0': 'Stone blunts blade' };
export const beats = (a, b) => !!WHY[a + '>' + b];
export const elements = {
  id: 'elements', name: 'Game of Elements', origin: 'The Hole', view: 'table', seats: 2,
  blurb: 'Five hand-signs, chanted in every bar under Groasnachek.',
  rules: ['Blade cuts cloth, cloth wraps stone, stone dams water, water quenches fire, fire melts blade.',
    'In the long form each sign has a second victim: blade parts water, water soaks cloth, cloth smothers fire, fire cracks stone, stone blunts blade.',
    'Both players show a sign at once. Your opponent has habits. Watch for them.',
    'First to the target number of hands wins.'],
  create(o = {}) { const s = base(o); s.pts = [0, 0]; s.hist = []; s.fav = ri(s, 5); s.habit = ri(s, 3); s.goal = o.goal || 5; s.tell = -1; this.plan(s); return s; },
  plan(s) {
    const last = s.hist[s.hist.length - 1]; let m;
    const counter = x => pick(s, [0, 1, 2, 3, 4].filter(k => beats(k, x)));
    const r = rnd(s), loyalty = 0.75 - s.skill * 0.35;
    if (r < loyalty) m = !last || s.habit === 0 ? (rnd(s) < 0.7 ? s.fav : (s.fav + 2) % 5) : s.habit === 1 ? counter(last[0]) : (last[1] + 1) % 5;
    else m = last && rnd(s) < s.skill ? counter(s.hist.map(h => h[0]).sort((a, b) => s.hist.filter(h => h[0] === b).length - s.hist.filter(h => h[0] === a).length)[0]) : ri(s, 5);
    s.next = m;
    // a tell: two candidate signs, one of them true
    s.tell = rnd(s) < 0.8 - s.skill * 0.4 ? shuffle(s, [m, (m + 1 + ri(s, 4)) % 5]) : null;
  },
  legal: s => (s.over ? [] : s.turn === 0 ? SIGNS.map((n, i) => ({ btn: 's' + i, i, label: n })) : [{ btn: 'go' }]),
  act(s, a) {
    const p = a.i, q = s.next; s.hist.push([p, q]); s.ply++;
    const w = p === q ? -1 : beats(p, q) ? 0 : 1; if (w >= 0) s.pts[w]++;
    s.lastE = { p, q, w, why: w < 0 ? 'The same sign. Nothing passes.' : w === 0 ? WHY[p + '>' + q] : WHY[q + '>' + p] };
    s.ev.push({ e: 'clash', ...s.lastE });
    if (s.pts[0] >= s.goal || s.pts[1] >= s.goal || s.hist.length >= 25) return end(s, s.pts.slice(), `${s.pts[0]} hands to ${s.pts[1]}.`);
    this.plan(s);
  },
  ai(s) { const opts = [0, 1, 2, 3, 4]; const i = s.tell && rnd(s) < 0.3 + s.skill * 0.6 ? opts.slice().sort((a, b) => s.tell.filter(t => beats(b, t)).length - s.tell.filter(t => beats(a, t)).length)[0] : ri(s, 5); return { btn: 's' + i, i }; },
  result,
  status: s => `${s.pts[0]} · ${s.pts[1]} · first to ${s.goal}`,
  table(s) {
    const L = s.lastE;
    return { kind: 'signs', seats: [0, 1].map(i => ({ pts: s.pts[i], played: L ? { t: SIGNS[i ? L.q : L.p], sign: i ? L.q : L.p, won: L.w === i } : null, cards: [] })),
      signs: SIGNS.map((n, i) => ({ btn: 's' + i, t: n, sign: i, sub: 'beats ' + [0, 1, 2, 3, 4].filter(k => beats(i, k)).map(k => SIGNS[k]).join(', ') })),
      centre: L ? L.why : 'Show a sign', hint: s.tell && !s.over ? `Their hand drifts toward ${SIGNS[s.tell[0]]} or ${SIGNS[s.tell[1]]}.` : s.over ? '' : 'Their hands give nothing away.',
      next: s.hist.slice(-6).map(h => SIGNS[h[1]]).join(' · ') };
  },
};

// ================================================================== Three cups (a light deduction game)
export const cups = {
  id: 'cups', name: 'Three Cups', origin: 'Tronze', view: 'table', seats: 2,
  blurb: 'A party trick with three cups, one bead and a host who sometimes lies.',
  rules: ['A bead hides under one of three cups. Your host gives two hints.',
    'When the host smiles, both hints are true. When the host frowns, exactly one hint is false.',
    'Find the bead three times before you miss three times.'],
  create(o = {}) { const s = base(o); s.pts = [0, 0]; this.deal(s); return s; },
  deal(s) {
    const N = ['left', 'middle', 'right'];
    for (;;) {
      const at = ri(s, 3), honest = rnd(s) < 0.4;
      const mk = () => { const k = ri(s, 3), t = ri(s, 3); return t === 0 ? { f: x => x === k, t: `It is under the ${N[k]} cup.` } : t === 1 ? { f: x => x !== k, t: `It is not under the ${N[k]} cup.` } : k === 1 ? { f: x => x !== 1, t: 'It is at one of the ends.' } : { f: x => Math.abs(x - k) === 1, t: `It is next to the ${N[k]} cup.` }; };
      const a = mk(), b = mk(); if (a.t === b.t) continue;
      const fits = x => (honest ? a.f(x) && b.f(x) : a.f(x) !== b.f(x));
      if (!fits(at) || [0, 1, 2].filter(fits).length !== 1) continue;
      if (honest && [a, b].some(h => [0, 1, 2].filter(h.f).length === 1) && rnd(s) < 0.8) continue;
      s.at = at; s.honest = honest; s.hints = [a.t, b.t]; return;
    }
  },
  legal: s => (s.over ? [] : ['Left', 'Middle', 'Right'].map((n, i) => ({ btn: 'u' + i, i, label: n + ' cup' }))),
  act(s, a) {
    const ok = a.i === s.at; s.pts[ok ? 0 : 1]++; s.ply++; s.lastC = { pick: a.i, at: s.at, ok };
    s.ev.push({ e: 'clash', w: ok ? 0 : 1, why: ok ? 'Found it.' : 'Empty.' });
    if (s.pts[0] >= 3 || s.pts[1] >= 3) return end(s, s.pts.slice(), ok ? 'The bead is yours.' : 'The host pockets the bead.');
    this.deal(s);
  },
  ai(s) { const i = rnd(s) < 0.5 + s.skill * 0.5 ? s.at : ri(s, 3); return { btn: 'u' + i, i }; },
  result,
  status: s => `Found ${s.pts[0]} · missed ${s.pts[1]}`,
  table(s) {
    return { kind: 'cups', seats: [{ pts: s.pts[0], cards: [] }, { pts: s.pts[1], cards: [] }], signs: ['Left', 'Middle', 'Right'].map((n, i) => ({ btn: 'u' + i, t: n, sign: 5 })),
      centre: s.over ? s.text : s.honest ? 'The host smiles: both hints are true.' : 'The host frowns: exactly one hint is false.', lines: s.over ? [] : s.hints, honest: s.honest,
      hint: s.lastC ? (s.lastC.ok ? 'Last cup: found.' : `Last cup: empty. It was under the ${['left', 'middle', 'right'][s.lastC.at]} cup.`) : '' };
  },
};
