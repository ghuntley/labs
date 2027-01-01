// Story duels. Pure state machine; the caller renders each exchange.
import { INSULTS, FLUBS, SNEERS, SECRETS, GLOATS } from './insults.js';
import { T } from './tuning.js';

export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle(list, r) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// deck: insults the foe throws. knows: insults the foe can answer.
// style 'classic': trade insults and learn as you go.
// style 'master': rephrased insults, and every common one is answered.
// style 'ghost': only personal secrets land.
export const FOES = {
  lorenzo: { name: 'Lorenzo', toWin: T.duelToWin, deck: [0, 1, 3, 4, 5, 6], knows: [0, 3, 4, 5, 6, 7, 9, 10], style: 'classic', opens: 'foe' },
  isolde: { name: 'Dame Isolde', toWin: T.duelToWin, deck: [0, 1, 2, 3, 4, 5, 6, 7], knows: INSULTS.map((_, i) => i), style: 'master', opens: 'foe' },
  gloam: { name: 'Captain Gloam', toWin: T.duelToWin, deck: GLOATS, knows: INSULTS.map((_, i) => i), style: 'ghost', opens: 'ned' },
};

export const bit = i => 1 << i;
export const hasBit = (m, i) => (m & (1 << i)) !== 0;
export const bits = m => INSULTS.map((_, i) => i).filter(i => hasBit(m, i));

// rep = { jabs, backs } bitmasks, mutated as Ned learns.
export function createDuel(foeId, rep, { seed = 1, assist = false, secrets = 7 } = {}) {
  const foe = FOES[foeId];
  return { foeId, foe, rep, r: seeded(seed), assist, secrets, ned: 0, opp: 0, turn: foe.opens, used: [], thrown: [],
    pending: -1, over: null, round: 0, misses: 0, streak: 0, learned: [] };
}

function learn(d, kind, i) {
  if (hasBit(d.rep[kind], i)) return false;
  d.rep[kind] |= bit(i);
  d.learned.push({ kind, i });
  return true;
}

export function attackOptions(d) {
  const out = [];
  if (d.foe.style === 'ghost') {
    SECRETS.forEach((s, i) => { if (hasBit(d.secrets, i) && !d.used.includes(100 + i)) out.push({ id: 100 + i, text: s.jab, secret: true }); });
    const common = bits(d.rep.jabs).filter(i => !d.used.includes(i));
    for (const i of shuffle(common, d.r).slice(0, Math.max(1, 4 - out.length))) out.push({ id: i, text: INSULTS[i].jab });
    return out;
  }
  let pool = bits(d.rep.jabs).filter(i => !d.used.includes(i));
  if (!pool.length) { d.used = []; pool = bits(d.rep.jabs); }
  // Keep the list short, but never hide the lines this foe cannot answer or the ones Ned still has to learn.
  const rank = i => (!d.foe.knows.includes(i) ? 0 : !hasBit(d.rep.backs, i) ? 1 : 2);
  const sorted = shuffle(pool, d.r).sort((a, b) => rank(a) - rank(b)).slice(0, T.duelChoices);
  return shuffle(sorted, d.r).map(i => ({ id: i, text: INSULTS[i].jab }));
}

function settle(d, winner) {
  if (winner === 'ned') { d.ned++; d.streak++; } else if (winner === 'opp') { d.opp++; d.misses++; d.streak = 0; }
  if (d.ned >= d.foe.toWin) d.over = 'won';
  else if (d.opp >= d.foe.toWin) d.over = 'lost';
  d.round++;
}

export function attack(d, id) {
  d.used.push(id);
  if (id >= 100) {
    const s = SECRETS[id - 100];
    settle(d, 'ned');
    d.turn = 'foe';
    return { jab: s.jab, reply: s.ouch, result: 'hit', secret: true };
  }
  const line = INSULTS[id];
  if (d.foe.style === 'ghost') {
    const reply = SNEERS[d.round % SNEERS.length];
    settle(d, null);
    d.misses++;
    d.turn = 'foe';
    return { jab: line.jab, reply, result: 'countered' };
  }
  if (d.foe.knows.includes(id)) {
    const fresh = learn(d, 'backs', id);
    settle(d, null);
    d.turn = 'foe';
    return { jab: line.jab, reply: line.back, result: 'parried', learned: fresh ? id : -1 };
  }
  settle(d, 'ned');
  d.turn = 'ned';
  return { jab: line.jab, reply: FLUBS[Math.floor(d.r() * FLUBS.length)], result: 'hit' };
}

// Choose the foe's next insult. Foes favour lines Ned can answer; a new one arrives second, as a lesson.
export function foeAttack(d) {
  let pool = d.foe.deck.filter(i => !d.thrown.includes(i));
  if (!pool.length) { d.thrown = []; pool = [...d.foe.deck]; }
  const known = pool.filter(i => hasBit(d.rep.backs, i)), unknown = pool.filter(i => !hasBit(d.rep.backs, i));
  let pick;
  const wantNew = d.foe.style === 'classic' && unknown.length && (d.thrown.length === 1 || !known.length);
  if (wantNew) pick = unknown[Math.floor(d.r() * unknown.length)];
  else if (known.length) pick = known[Math.floor(d.r() * known.length)];
  else pick = pool[Math.floor(d.r() * pool.length)];
  d.thrown.push(pick);
  d.pending = pick;
  const master = d.foe.style === 'master';
  const fresh = d.foe.style === 'classic' ? learn(d, 'jabs', pick) : false;
  return { id: pick, jab: master ? INSULTS[pick].grand : INSULTS[pick].jab, learned: fresh ? pick : -1 };
}

// A comeback Ned has learned comes with a short list. An unlearned one must be improvised from a longer one.
export const improvising = d => !d.assist && d.foe.style !== 'ghost' && !hasBit(d.rep.backs, d.pending);
export function defendOptions(d) {
  const id = d.pending;
  const n = d.assist ? T.assistChoices : improvising(d) ? T.improvChoices : d.foe.style === 'classic' ? T.knownChoices : T.duelChoices;
  // Replies to other insults of the same temper make the most tempting decoys.
  const rest = shuffle(INSULTS.map((_, i) => i).filter(i => i !== id), d.r);
  const near = rest.filter(i => INSULTS[i].sore === INSULTS[id].sore).slice(0, 1);
  const known = rest.filter(i => hasBit(d.rep.backs, i) && !near.includes(i));
  const pool = [...new Set([...near, ...known, ...rest])].slice(0, n - 1);
  return shuffle([id, ...pool], d.r).map(i => ({ id: i, text: INSULTS[i].back }));
}

export function defend(d, choice) {
  const id = d.pending;
  d.pending = -1;
  if (choice === id) {
    if (d.foe.style !== 'ghost') { learn(d, 'backs', id); learn(d, 'jabs', id); }
    settle(d, 'ned');
    d.turn = 'ned';
    // The swordmistress presses again rather than wait on a beginner's jab.
    if (d.foe.style === 'master') d.turn = d.ned === 1 ? 'ned' : 'foe';
    return { reply: INSULTS[id].back, result: 'parry' };
  }
  settle(d, 'opp');
  d.turn = d.foe.style === 'master' ? 'foe' : 'ned';
  return { reply: choice >= 0 ? INSULTS[choice].back : FLUBS[(d.round - 1 + id) % FLUBS.length], result: 'miss' };
}
