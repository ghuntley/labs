// Pure, deterministic game simulation. No DOM. Emits events for view and sound.
import { T, ON } from './tuning.js';
import { RULES, CLAIMS } from './rules.js';
import { SHIFTS, PERKS, HANDLES, CHATS, BOTS, OPENERS } from './cast.js';

export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return next;
}
const pick = (r, list) => list[Math.floor(r() * list.length)];
function shuffle(r, list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const has = (g, perk) => g.perks.includes(perk);
const emit = (g, type, data = {}) => { g.events.push({ type, ...data }); };

export function createRun({ seed = 1, tutorial = false, speed = 1, known = [], shift = 0, quick = false } = {}) {
  const g = {
    seed, r: rng(seed), tutorial, speed, quick,
    phase: 'intro', phaseT: 0, time: 0, shiftT: 0,
    shift, score: 0, hearts: T.startHearts, maxHearts: T.startHearts, shield: 0,
    streak: 0, best: 0, lookups: 0, passCd: 0, zone: 0, charge: 0,
    perks: [], offer: [], memos: [], learned: [], known: new Set(known), used: new Set(),
    cards: [], focus: 0, uid: 0, dealt: 0, resolved: 0, spawnT: 0, inbox: [],
    lastTruth: [], review: null, reviewDue: false, boss: null, fix: null, buffer: null,
    stats: null, total: { right: 0, wrong: 0, shred: 0, filed: 0, assists: 0, waves: 0 },
    stars: [0, 0, 0, 0, 0], missed: [], missRun: 0, events: [], canPass: true, saved: null,
  };
  if (quick) g.hearts = g.maxHearts = 2;
  startShift(g, shift);
  return g;
}

function chooseMemos(g, def) {
  const fresh = r => !g.learned.includes(r.index);
  if (def.boss) {
    // The finale revisits what this season taught, plus two new wrinkles.
    const old = shuffle(g.r, g.learned).slice(0, 2);
    const add = shuffle(g.r, RULES.filter(r => r.memoNeeded && fresh(r))).slice(0, T.memosPerShift - old.length).map(r => r.index);
    return [...old, ...add];
  }
  const pool = shuffle(g.r, RULES.filter(r => r.topic === def.topic && r.memoNeeded && fresh(r)));
  // Prefer rules the player hasn't collected yet, keeping some familiarity.
  pool.sort((a, b) => g.known.has(a.index) - g.known.has(b.index));
  return pool.slice(0, T.memosPerShift).map(r => r.index);
}

export function startShift(g, i) {
  const def = SHIFTS[i];
  g.saved = { shift: i, score: g.score, hearts: g.hearts, maxHearts: g.maxHearts, perks: g.perks.slice(),
    learned: g.learned.slice(), best: g.best, total: { ...g.total }, stars: g.stars.slice(), missed: g.missed.slice() };
  g.shift = i;
  g.def = def;
  g.memos = chooseMemos(g, def);
  for (const m of g.memos) if (!g.learned.includes(m)) g.learned.push(m);
  g.cards = []; g.review = null; g.reviewDue = false; g.fix = null; g.buffer = null;
  g.dealt = g.resolved = 0; g.spawnT = T.firstCardSec; g.shiftT = 0;
  g.lookups = T.lookupsPerShift + (has(g, 'binder') ? 2 : 0);
  g.shield = has(g, 'parka') ? 1 : 0;
  g.passCd = 0; g.zone = 0; g.missRun = 0; g.lastTruth = [];
  g.goal = g.quick && !def.boss ? 3 : def.cards;
  g.stats = { right: 0, wrong: 0, points: 0, start: g.score };
  g.boss = def.boss ? { hp: g.quick ? 3 : T.bossHp, max: g.quick ? 3 : T.bossHp, state: 'rest', t: 1.2, step: 0, attack: null, over: null, phase: 1 } : null;
  g.lessons = g.tutorial && i === 0 ? ['giftcard', 'tips', 'lookup'] : [];
  setPhase(g, 'intro');
  emit(g, 'shift', { shift: i });
}

function setPhase(g, p) { g.phase = p; g.phaseT = 0; }

export function retryShift(g) {
  const s = g.saved;
  Object.assign(g, { score: s.score, hearts: Math.min(s.maxHearts, Math.max(s.hearts, 3)), maxHearts: s.maxHearts, perks: s.perks.slice(),
    learned: s.learned.slice(), best: s.best, total: { ...s.total }, stars: s.stars.slice(), missed: s.missed.slice(),
    streak: 0, charge: 0, inbox: [], retried: true });
  startShift(g, s.shift);
}

// ───────── Deck
function pool(g) {
  const def = g.def;
  const live = new Set(g.cards.flatMap(c => [c.claim, ...c.queue]).map(id => CLAIMS[id].rule));
  const easy = RULES.filter(r => !r.memoNeeded && (def.boss || r.topic === def.topic));
  const memo = g.memos.map(i => RULES[i]);
  const recall = g.learned.filter(i => !g.memos.includes(i)).map(i => RULES[i]);
  const ok = list => list.filter(r => !live.has(r.index));
  return { easy: ok(easy), memo: ok(memo), recall: ok(recall) };
}

function wantTruth(g) {
  const l = g.lastTruth;
  if (l.length >= T.maxSameRun && l.every(v => v === l[0])) return !l[0];
  return g.r() >= T.badShare;
}

export function draw(g, { truth, avoid = [], kind } = {}) {
  if (truth === undefined) truth = wantTruth(g);
  const p = pool(g);
  const roll = g.r();
  let order = roll < 0.55 ? [p.memo, p.easy, p.recall] : roll < 0.88 || g.def.boss ? [p.easy, p.memo, p.recall] : [p.recall, p.memo, p.easy];
  if (g.def.boss && roll > 0.6) order = [p.recall, p.easy, p.memo];
  const side = r => (truth ? r.good : r.bad).filter(id => kind === undefined || kind === 'bot' || !CLAIMS[id].bot);
  let options = [];
  for (const pass of [0, 1]) {
    for (const list of order) {
      options = list.filter(r => !avoid.includes(r.index)).flatMap(side).filter(id => pass || !g.used.has(id));
      if (options.length) break;
    }
    if (options.length) break;
    if (pass === 0 && order.flat().length) {
      // Exhausted this side: recycle rather than starve.
      for (const r of order.flat()) for (const id of side(r)) g.used.delete(id);
    }
  }
  if (!options.length) options = RULES.filter(r => !r.memoNeeded).flatMap(side);
  const id = pick(g.r, options);
  g.used.add(id);
  g.lastTruth.push(truth);
  if (g.lastTruth.length > T.maxSameRun) g.lastTruth.shift();
  return id;
}

function drawKind(g) {
  const mix = Object.entries(g.def.mix);
  let n = g.r() * mix.reduce((s, [, w]) => s + w, 0);
  for (const [k, w] of mix) if ((n -= w) < 0) return k;
  return mix[0][0];
}

function voice(g, kind) {
  if (kind === 'bot') return { who: g.boss ? 'OmniSure' : pick(g.r, BOTS), opener: pick(g.r, OPENERS) };
  if (kind === 'chat') return { who: pick(g.r, CHATS) };
  return { who: pick(g.r, HANDLES), likes: 200 + Math.floor(g.r() * 90000) };
}

export function fuseFor(g, card) {
  const c = CLAIMS[card.claim];
  let f = (T.fuseBaseSec + T.fusePerCharSec * c.text.length) * g.def.fuse;
  if (card.kind === 'clip') f *= T.clipFuseScale;
  if (card.kind === 'thread') f *= T.threadFuseScale;
  if (card.gold) f *= T.goldFuseScale;
  if (card.from) f *= T.passedFuseScale;
  if (has(g, 'kettle')) f *= 1.2;
  if (ON.mercy && g.hearts === 1) f *= T.mercyFuseScale;
  return f;
}

export function deal(g, opts = {}) {
  const lane = opts.lane ?? [0, 1].find(l => !g.cards.some(c => c.lane === l));
  if (lane === undefined) return null;
  let kind = opts.kind ?? drawKind(g);
  const claim = opts.claim ?? draw(g, { kind: kind === 'thread' ? 'post' : kind });
  if (CLAIMS[claim].bot && kind !== 'thread') kind = 'bot';
  const card = { uid: ++g.uid, lane, kind, claim, queue: [], age: 0, looked: false, freeze: 0, gold: false,
    from: opts.from ?? null, lesson: opts.lesson ?? null, part: 0, parts: 1, clean: true, ...voice(g, kind === 'thread' ? 'post' : kind) };
  if (kind === 'thread') {
    const n = opts.parts ?? 3;
    const avoid = [CLAIMS[claim].rule];
    for (let i = 1; i < n; i++) {
      const id = opts.queue?.[i - 1] ?? draw(g, { kind: 'post', avoid });
      avoid.push(CLAIMS[id].rule);
      card.queue.push(id);
    }
    card.parts = n;
  }
  if (opts.gold ?? (!card.from && !card.lesson && kind !== 'thread' && !g.boss && g.dealt > 2 && g.r() < T.goldChance)) card.gold = true;
  card.fuse = card.left = opts.fuse ?? fuseFor(g, card);
  g.cards.push(card);
  if (!card.from && !g.boss) g.dealt += card.parts;
  if (g.cards.length === 1) { g.focus = card.uid; g.pinned = false; }
  emit(g, 'deal', { card });
  return card;
}

export const focused = g => g.cards.find(c => c.uid === g.focus) ?? null;
function refocus(g) {
  if (focused(g)) return;
  const next = g.cards.slice().sort((a, b) => a.left - b.left)[0];
  g.focus = next ? next.uid : 0;
  g.pinned = false;
}
export function focus(g, uid) {
  if (!g.cards.some(c => c.uid === uid)) return;
  g.pinned = true;
  if (g.focus !== uid) { g.focus = uid; emit(g, 'focus'); }
}
export function cycle(g) {
  if (g.cards.length < 2) return false;
  focus(g, g.cards.find(c => c.uid !== g.focus).uid);
  return true;
}

// ───────── Scoring
export function mult(g) {
  const per = has(g, 'kindling') ? 2 : T.streakPerStep;
  return Math.min(T.maxMult, 1 + Math.floor(g.streak / per) * T.multStep);
}
export const zoneNeed = g => (has(g, 'espresso') ? T.zoneCharge - 3 : T.zoneCharge);
function add(g, n) {
  n = Math.round(n / 5) * 5;
  g.score = Math.min(T.maxScore, g.score + n);
  return n;
}
function heal(g, n = 1) {
  const before = g.hearts;
  g.hearts = Math.min(g.maxHearts, g.hearts + n);
  if (g.hearts > before) emit(g, 'heal', { n: g.hearts - before });
}
function gainLookup(g) {
  if (g.lookups < T.maxLookups) { g.lookups++; emit(g, 'charge'); }
}

function credit(g, card, truth) {
  const frac = Math.max(0, card.left / card.fuse);
  let pts = T.basePoints + T.quickBonus * frac;
  let tag = '';
  if (card.looked) { if (!has(g, 'binder')) pts *= T.lookupMult; }
  else if (frac >= T.sharpFrac && !card.lesson) tag = 'sharp';
  else if (frac <= T.clutchFrac) {
    tag = 'clutch';
    pts += T.clutchBonus * (has(g, 'clutch') ? 3 : 1);
    if (has(g, 'clutch')) gainLookup(g);
  }
  if (card.kind === 'clip') pts *= T.clipMult;
  if (card.gold) pts *= T.goldMult;
  if (!truth && has(g, 'jaws')) pts *= 1.5;
  if (truth && has(g, 'stamp')) pts *= 1.5;
  if ((card.kind === 'bot' || card.kind === 'thread') && has(g, 'redpen')) pts *= 1.75;
  pts *= mult(g) * (g.zone > 0 ? T.zoneMult : 1);
  bump(g);
  if (truth) g.total.filed++; else g.total.shred++;
  g.known.add(CLAIMS[card.claim].rule);
  return { pts: add(g, pts), tag };
}

function bump(g) {
  g.streak++;
  g.best = Math.max(g.best, g.streak);
  g.stats.right++; g.total.right++;
  g.missRun = 0;
  if (g.streak % T.healEveryStreak === 0) heal(g);
  if (g.streak % T.lookupEveryStreak === 0) gainLookup(g);
  if (g.zone <= 0 && ++g.charge >= zoneNeed(g)) {
    g.charge = 0;
    g.zone = T.zoneSec + (has(g, 'espresso') ? 5 : 0);
    emit(g, 'zone', { on: true });
  }
}

function hurt(g, claim, why) {
  g.stats.wrong++; g.total.wrong++;
  g.streak = has(g, 'net') ? Math.floor(g.streak / 2) : 0;
  g.charge = Math.max(0, g.charge - 3);
  g.missRun++;
  const rule = CLAIMS[claim].rule;
  g.known.add(rule);
  if (!g.missed.includes(rule)) g.missed.push(rule);
  let blocked = false;
  if (g.shield > 0) { g.shield--; blocked = true; }
  else g.hearts = Math.max(0, g.hearts - 1);
  g.fix = { claim, why, blocked, t: 0 };
  g.buffer = null;
  return blocked;
}

function hitBoss(g, n) {
  const b = g.boss;
  if (!b || b.hp <= 0) return;
  b.hp = Math.max(0, b.hp - n);
  emit(g, 'bossHit', { n, hp: b.hp });
  if (b.hp === 0) {
    g.cards = []; g.review = null; g.focus = 0; b.over = null; b.state = 'dead';
    emit(g, 'bossDown');
    setPhase(g, 'outro');
  } else if (b.phase === 1 && b.hp <= b.max / 2) {
    b.phase = 2;
    emit(g, 'bossPhase');
  }
}

// ───────── Verbs
const playing = g => g.phase === 'play' && !g.fix;

function remove(g, card) {
  g.cards = g.cards.filter(c => c !== card);
  if (!card.from && !g.boss) g.resolved++;
  refocus(g);
  g.spawnT = g.cards.length ? Math.min(g.spawnT, T.secondCardSec * 0.5) : T.nextCardSec;
}

function advance(g, card) {
  if (card.queue.length) {
    if (!g.boss) g.resolved++;
    card.claim = card.queue.shift();
    card.part++;
    card.age = 0; card.looked = false; card.freeze = 0; card.warned = false;
    card.fuse = card.left = fuseFor(g, card);
    // Hand focus to a more urgent neighbour between posts of a thread.
    const other = g.cards.find(c => c !== card);
    if (other && other.left < card.left) { g.focus = other.uid; g.pinned = false; }
    emit(g, 'next', { card });
    return;
  }
  if (card.parts > 1 && card.clean) emit(g, 'sweep', { card, pts: add(g, T.threadBonus) });
  remove(g, card);
}

export function judge(g, approve, uid = g.focus) {
  if (!playing(g) || g.review) return false;
  const card = g.cards.find(c => c.uid === uid);
  if (!card) { emit(g, 'refuse', { what: 'judge' }); return false; }
  if (card.age < T.readGuardSec) return false;
  const claim = CLAIMS[card.claim];
  const ok = claim.truth === approve;
  if (card.lesson && !ok) {
    // Lessons can't be failed.
    emit(g, 'nudge', { card });
    return false;
  }
  if (card.lesson === 'lookup' && !card.looked) { emit(g, 'nudge', { card }); return false; }
  const snap = { ...card };
  if (ok) {
    const { pts, tag } = credit(g, card, claim.truth);
    emit(g, 'right', { card: snap, approve, pts, tag, streak: g.streak });
    if (card.lesson === 'lookup') g.lookups++;
    advance(g, card);
    if (g.boss) {
      const o = g.boss.over;
      if (o && ++o.got >= o.need) {
        g.boss.over = null;
        emit(g, 'overloadBroken', { pts: add(g, T.surgeBonus) });
        hitBoss(g, 1 + T.overloadBreakDmg);
      } else hitBoss(g, 1);
    }
  } else if (card.from) {
    // Helping a colleague is never punished with a heart.
    emit(g, 'fumble', { card: snap, approve });
    remove(g, card);
  } else {
    card.clean = false;
    const blocked = hurt(g, card.claim, approve ? 'filed' : 'shredded');
    emit(g, 'wrong', { card: snap, approve, blocked });
    advance(g, card);
  }
  return true;
}

export function lookup(g, uid = g.focus) {
  if (!playing(g)) return false;
  if (g.review) {
    const rv = g.review;
    const line = rv.lines.find(l => !l.looked && !CLAIMS[l.claim].truth && !l.struck) ?? rv.lines.find(l => !l.looked);
    if (!line || g.lookups <= 0) { emit(g, 'refuse', { what: 'lookup' }); return false; }
    g.lookups--;
    line.looked = true;
    line.struck = !CLAIMS[line.claim].truth;
    rv.freeze = T.lookupFreezeSec;
    emit(g, 'lookup', { line });
    return true;
  }
  const card = g.cards.find(c => c.uid === uid);
  if (!card || card.looked || g.lookups <= 0) { emit(g, 'refuse', { what: 'lookup' }); return false; }
  g.lookups--;
  card.looked = true;
  card.freeze = T.lookupFreezeSec;
  emit(g, 'lookup', { card });
  return true;
}

export function canPass(g, card = focused(g)) {
  return playing(g) && !!card && g.canPass && g.passCd <= 0 && !card.from && !card.lesson && card.kind !== 'thread' && !g.review;
}
export function pass(g, uid = g.focus) {
  const card = g.cards.find(c => c.uid === uid);
  if (!canPass(g, card)) { if (playing(g)) emit(g, 'refuse', { what: 'pass' }); return false; }
  g.passCd = T.passCooldownSec * (has(g, 'door') ? 0.5 : 1);
  emit(g, 'pass', { card: { ...card } });
  remove(g, card);
  return true;
}

export function dismiss(g) {
  if (!g.fix) return false;
  if (g.fix.t < T.fixLockSec) {
    // An early press is remembered and honoured when the lock lifts.
    if (ON.buffer && T.fixLockSec - g.fix.t <= T.bufferSec) g.buffer = true;
    return false;
  }
  g.fix = null; g.buffer = null;
  emit(g, 'resume');
  afterFix(g);
  return true;
}
function afterFix(g) {
  if (g.hearts <= 0) {
    g.cards = []; g.review = null; g.focus = 0;
    setPhase(g, 'lost');
    emit(g, 'lost');
  }
}

// ───────── Fact-check panel
export function startReview(g, claims) {
  if (!claims) {
    claims = [];
    const avoid = [];
    const bads = g.r() < 0.5 ? 1 : 2;
    const truths = shuffle(g.r, [0, 1, 2].map(i => i >= bads));
    for (const truth of truths) {
      const id = draw(g, { truth, avoid, kind: 'bot' });
      avoid.push(CLAIMS[id].rule);
      claims.push(id);
    }
  }
  const fuse = T.reviewFuseSec * (has(g, 'kettle') ? 1.2 : 1);
  g.review = { lines: claims.map(claim => ({ claim, struck: false, looked: false })), fuse, left: fuse, age: 0, freeze: 0,
    cursor: 0, done: false, doneT: 0, who: g.boss ? 'OmniSure' : pick(g.r, BOTS) };
  g.reviewDue = false;
  if (!g.boss) g.dealt++;
  emit(g, 'review', { review: g.review });
}
export function strike(g, i) {
  const rv = g.review;
  if (!playing(g) || !rv || rv.done || !rv.lines[i]) return false;
  rv.cursor = i;
  if (rv.lines[i].looked) { emit(g, 'refuse', { what: 'strike' }); return false; }
  rv.lines[i].struck = !rv.lines[i].struck;
  emit(g, 'strike', { i, on: rv.lines[i].struck });
  return true;
}
export function submitReview(g, timeout = false) {
  const rv = g.review;
  if (!playing(g) || !rv || rv.done) return false;
  if (!timeout && rv.age < T.readGuardSec) return false;
  rv.done = true; rv.timeout = timeout;
  let right = 0, miss = null;
  for (const l of rv.lines) {
    const c = CLAIMS[l.claim];
    l.ok = !timeout && l.struck === !c.truth;
    if (l.ok) {
      right++;
      bump(g);
      g.known.add(c.rule);
      if (c.truth) g.total.filed++; else g.total.shred++;
    } else if (!miss || (!c.truth && CLAIMS[miss.claim].truth)) miss = l;
  }
  rv.perfect = right === rv.lines.length;
  let pts = right * T.basePoints * mult(g) * (g.zone > 0 ? T.zoneMult : 1) * (has(g, 'redpen') ? 1.75 : 1);
  if (rv.perfect) pts += T.reviewBonus;
  rv.pts = add(g, pts);
  rv.miss = miss;
  emit(g, 'reviewed', { review: rv, right });
  return true;
}
function endReview(g) {
  const rv = g.review;
  g.review = null;
  if (!g.boss) g.resolved++;
  g.spawnT = T.nextCardSec;
  const right = rv.lines.filter(l => l.ok).length;
  if (rv.miss) {
    const blocked = hurt(g, rv.miss.claim, rv.timeout ? 'timeout' : 'review');
    emit(g, 'wrong', { card: null, claim: rv.miss.claim, blocked });
  }
  if (g.boss) {
    g.boss.state = 'rest'; g.boss.t = T.bossRestSec;
    const dmg = rv.perfect ? T.reviewDmg : Math.max(0, right - 1);
    if (dmg && g.hearts > 0) hitBoss(g, dmg);
  }
}

// ───────── Firm hooks
export function receive(g, pass) {
  if (!g.inbox.some(p => p.id === pass.id) && !g.cards.some(c => c.from?.id === pass.id)) g.inbox.push(pass);
}
export function reward(g, kind) {
  if (g.phase === 'won' || g.phase === 'lost') return 0;
  let pts = 0;
  if (kind === 'assist') { pts = add(g, T.assistBonus * (has(g, 'door') ? 2 : 1)); g.total.assists++; }
  if (kind === 'cover') { if (g.shield < 1) g.shield = 1; else gainLookup(g); }
  if (kind === 'surge') { pts = add(g, T.surgeBonus); gainLookup(g); }
  if (kind === 'wave') { pts = add(g, T.waveBonus); g.total.waves++; heal(g); }
  emit(g, 'reward', { kind, pts });
  return pts;
}

// ───────── Flow
export function skipIntro(g) {
  if (g.phase === 'intro') { setPhase(g, 'play'); emit(g, 'go'); }
}

function finishShift(g) {
  const acc = g.stats.right / Math.max(1, g.stats.right + g.stats.wrong);
  const stars = g.stats.wrong === 0 ? 3 : acc >= 0.8 ? 2 : 1;
  g.stars[g.shift] = Math.max(g.stars[g.shift], stars);
  g.stats.stars = stars;
  g.stats.earned = g.score - g.stats.start;
  g.stats.perfect = g.stats.wrong === 0 ? add(g, T.perfectBonus) : 0;
  g.stats.heartBonus = g.def.boss ? add(g, g.hearts * T.heartBonus) : 0;
  g.zone = 0;
  if (g.def.boss) { setPhase(g, 'won'); emit(g, 'won'); return; }
  heal(g, T.healPerShift);
  g.offer = shuffle(g.r, PERKS.filter(p => !has(g, p.id))).slice(0, 3).map(p => p.id);
  setPhase(g, 'clear');
  emit(g, 'clear', { stats: g.stats });
}

export function choose(g, id) {
  if (g.phase !== 'clear' || !g.offer.includes(id)) return false;
  g.perks.push(id);
  if (id === 'double') { g.maxHearts = Math.min(T.maxHearts, g.maxHearts + 1); g.hearts = Math.min(g.maxHearts, g.hearts + 2); }
  g.offer = [];
  emit(g, 'perk', { id });
  startShift(g, g.shift + 1);
  return true;
}

function lesson(g) {
  const l = g.lessons.shift();
  const rule = id => RULES.find(r => r.id === id);
  if (l === 'giftcard') return deal(g, { claim: rule('giftcard').bad[0], kind: 'chat', lesson: 'shred', lane: 0 });
  if (l === 'tips') return deal(g, { claim: rule('tips').good[0], kind: 'post', lesson: 'file', lane: 0 });
  const m = RULES[g.memos[0]];
  const id = m.bad.find(i => !CLAIMS[i].bot) ?? m.bad[0];
  g.used.add(id);
  return deal(g, { claim: id, kind: 'bot', lesson: 'lookup', lane: 0 });
}

function spawn(g, dt) {
  if (g.review) return;
  if (g.cards.some(c => c.lesson)) return;
  const def = g.def;
  if (g.reviewDue) {
    if (!g.cards.length) startReview(g);
    return;
  }
  if (g.dealt >= g.goal) {
    if (!g.cards.length) { setPhase(g, 'outro'); emit(g, 'outro'); }
    return;
  }
  const lanes = g.lessons.length || g.dealt < def.soloCards ? 1 : def.lanes;
  if (g.cards.length >= lanes) return;
  const incoming = g.inbox.length && !g.lessons.length;
  g.spawnT -= dt;
  if (g.spawnT > 0) return;
  if (g.lessons.length) lesson(g);
  else if (incoming) { const p = g.inbox.shift(); deal(g, { claim: p.claim, from: p, kind: 'post' }); }
  else if (def.review && !g.quick && !g.stats.reviewed && g.dealt >= def.review) { g.stats.reviewed = true; g.reviewDue = true; return; }
  else if (def.thread && !g.quick && !g.stats.threaded && g.dealt >= def.thread) { g.stats.threaded = true; deal(g, { kind: 'thread' }); }
  else deal(g);
  g.spawnT = T.secondCardSec * (g.shift >= 2 ? 0.8 : 1);
}

const ATTACKS = ['volley', 'single', 'review', 'overload', 'volley', 'thread'];
function bossStep(g, dt) {
  const b = g.boss;
  if (b.state === 'dead') return;
  if (b.over) {
    b.over.left -= dt * g.speed;
    if (b.over.left <= 0) {
      b.over = null;
      const c = g.cards[0];
      const claim = c ? c.claim : draw(g, { truth: false, kind: 'bot' });
      emit(g, 'overloadHit');
      const blocked = hurt(g, claim, 'overload');
      emit(g, 'wrong', { card: null, claim, blocked });
      return;
    }
  }
  if (b.state === 'rest') {
    b.t -= dt;
    if (b.t <= 0) {
      b.attack = g.quick ? 'volley' : ATTACKS[b.step++ % ATTACKS.length];
      b.state = 'wind'; b.t = T.bossTelegraphSec;
      emit(g, 'wind', { attack: b.attack });
    }
  } else if (b.state === 'wind') {
    b.t -= dt;
    if (b.t <= 0) {
      b.state = 'live';
      emit(g, 'attack', { attack: b.attack });
      const one = () => {
        const p = g.inbox.shift();
        return p ? deal(g, { claim: p.claim, from: p, kind: 'post' }) : deal(g, { kind: 'bot' });
      };
      if (b.attack === 'single') one();
      if (b.attack === 'volley') { one(); one(); }
      if (b.attack === 'thread') deal(g, { kind: 'thread' });
      if (b.attack === 'review') startReview(g);
      if (b.attack === 'overload') {
        b.over = { left: T.overloadSec, total: T.overloadSec, need: T.overloadNeed, got: 0 };
        one(); one();
      }
    }
  } else if (b.state === 'live') {
    if (g.review) return;
    if (b.over) {
      if (g.cards.length < 2 && (g.spawnT -= dt) <= 0) { deal(g, { kind: 'bot' }); g.spawnT = 0.8; }
    } else if (!g.cards.length) { b.state = 'rest'; b.t = T.bossRestSec * (b.phase === 2 ? 0.7 : 1); }
  }
}

export function step(g, dt) {
  g.time += dt;
  g.phaseT += dt;
  const brisk = g.quick ? 4 : 1; // ?quick=1 is a shortened season for automated runs
  if (g.phase === 'intro') { if (g.phaseT * brisk >= T.introSec) skipIntro(g); return; }
  if (g.phase === 'outro') { if (g.phaseT * brisk >= T.outroSec) finishShift(g); return; }
  if (g.phase !== 'play') return;
  if (g.fix) {
    g.fix.t += dt;
    if (g.fix.t >= T.fixAutoSec || (g.buffer && g.fix.t >= T.fixLockSec)) dismiss(g);
    return;
  }
  g.shiftT += dt;
  g.passCd = Math.max(0, g.passCd - dt);
  if (g.zone > 0) {
    const before = g.zone;
    g.zone = Math.max(0, g.zone - dt);
    if (before > T.zoneWarnSec && g.zone <= T.zoneWarnSec) emit(g, 'zoneWarn');
    if (g.zone === 0) emit(g, 'zone', { on: false });
  }
  let rate = g.speed * (g.zone > 0 ? T.zoneFuseRate : 1);
  if (g.boss?.phase === 2) rate *= T.bossPhase2Rate;


  for (const c of g.cards.slice()) {
    c.age += dt;
    if (c.lesson || g.hold) continue;
    if (c.freeze > 0) { c.freeze = Math.max(0, c.freeze - dt); continue; }
    c.left -= dt * rate;
    if (!c.warned && c.left <= T.warnFuseSec) { c.warned = true; emit(g, 'warn', { card: c }); }
    if (c.left <= -(ON.grace ? T.lateGraceSec : 0)) {
      const snap = { ...c };
      c.clean = false;
      if (CLAIMS[c.claim].truth || c.from) {
        // Good advice ignored, or a colleague's card: no heart lost.
        if (!c.from) { g.streak = has(g, 'net') ? Math.floor(g.streak / 2) : 0; g.stats.lapsed = (g.stats.lapsed ?? 0) + 1; }
        emit(g, 'lapse', { card: snap });
        advance(g, c);
      } else {
        const blocked = hurt(g, c.claim, 'timeout');
        emit(g, 'wrong', { card: snap, approve: null, blocked });
        advance(g, c);
        return;
      }
    }
  }
  // Unless the player picked a card, focus drifts to one about to burn out.
  if (!g.pinned && g.cards.length > 1) {
    const f = focused(g), o = g.cards.find(c => c !== f);
    if (f && o.left < T.warnFuseSec && f.left > o.left + T.warnFuseSec && f.age > 1) g.focus = o.uid;
  }
  const rv = g.review;
  if (rv) {
    rv.age += dt;
    if (rv.done) { if ((rv.doneT += dt) >= 1.6) endReview(g); }
    else if (rv.freeze > 0) rv.freeze = Math.max(0, rv.freeze - dt);
    else if (!g.hold) {
      rv.left -= dt * rate;
      if (!rv.warned && rv.left <= T.warnFuseSec) { rv.warned = true; emit(g, 'warn', {}); }
      if (rv.left <= 0) submitReview(g, true);
    }
  }
  if (g.fix || g.phase !== 'play') return;
  if (g.boss) bossStep(g, dt); else spawn(g, dt);
}
