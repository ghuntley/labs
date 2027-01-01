import { pool, teaching } from './claims.js';
import { T } from './tuning.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export function daySeed(nowMs = Date.now()) {
  return Math.floor(nowMs / 86_400_000) >>> 0;
}

export function buildDeck(seed) {
  const rand = mulberry32(seed || 1);
  const rest = pool.slice();
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [...teaching, ...rest.slice(0, T.claimsPerDay - teaching.length)];
}

export function limitSec(index, slow) {
  const base = index < T.teachClaims ? T.teachLimitSec : index < 8 ? T.earlyLimitSec : T.lateLimitSec;
  return slow ? base * T.slowRatio : base;
}

export function multiplier(combo) {
  return Math.min(T.maxMultiplier, 1 + Math.floor(Math.max(0, combo - 1) / 2));
}

export function createDesk(seed, { slow = false } = {}) {
  const deck = buildDeck(seed);
  return {
    seed, deck, slow, index: 0, phase: 'enter', health: T.startHealth, score: 0,
    combo: 0, bestCombo: 0, caught: 0, cleared: 0, misses: 0, handled: 0,
    checksLeft: T.checksPerDay, checked: false, timeLeft: limitSec(0, slow),
    enterLeft: T.enterSec, feedbackLeft: 0, lockLeft: 0, buffer: null, last: null,
  };
}

export function current(desk) {
  return desk.deck[desk.index] ?? null;
}

function finish(desk, ok, action, timedOut) {
  const claim = current(desk);
  desk.handled++;
  desk.lockLeft = T.stampLockMs / 1000;
  desk.feedbackLeft = T.feedbackSec;
  desk.phase = 'feedback';
  desk.buffer = null;
  if (ok) {
    desk.combo++;
    desk.bestCombo = Math.max(desk.bestCombo, desk.combo);
    const bonus = desk.checked ? T.pointsCheckBonus : 0;
    desk.score += T.pointsCorrect * multiplier(desk.combo) + bonus;
    if (action === 'catch') desk.caught++;
    else desk.cleared++;
  } else {
    desk.combo = 0;
    desk.health = Math.max(0, desk.health - 1);
    desk.misses++;
  }
  desk.last = { ok, action, timedOut: !!timedOut, claim, checked: desk.checked };
}

export function stamp(desk, action, nowMs = 0) {
  if (desk.phase === 'done' || desk.health <= 0) return false;
  if (action !== 'catch' && action !== 'clear') return false;
  if (desk.phase === 'enter' || desk.phase === 'feedback' || desk.lockLeft > 0) {
    desk.buffer = { action, at: nowMs, enter: desk.phase === 'enter' };
    return false;
  }
  if (desk.phase !== 'open') return false;
  const claim = current(desk);
  const ok = action === 'catch' ? claim.bad : !claim.bad;
  finish(desk, ok, action, false);
  return true;
}

export function checkClaim(desk) {
  if (desk.phase !== 'open' || desk.checked || desk.checksLeft <= 0) return false;
  desk.checked = true;
  desk.checksLeft--;
  return true;
}

function advance(desk) {
  if (desk.health <= 0 || desk.index + 1 >= desk.deck.length) {
    desk.phase = 'done';
    desk.last = desk.last;
    return;
  }
  desk.index++;
  desk.phase = 'enter';
  desk.enterLeft = T.enterSec;
  desk.timeLeft = limitSec(desk.index, desk.slow);
  desk.checked = false;
  desk.last = null;
}

function tick(desk, span, nowMs) {
  desk.lockLeft = Math.max(0, desk.lockLeft - span);
  if (desk.phase === 'enter') {
    desk.enterLeft -= span;
    if (desk.enterLeft <= 0) {
      desk.phase = 'open';
      desk.enterLeft = 0;
    }
  } else if (desk.phase === 'open') {
    desk.timeLeft -= span;
    if (desk.timeLeft <= 0) {
      desk.timeLeft = 0;
      finish(desk, false, 'timeout', true);
    }
  } else if (desk.phase === 'feedback') {
    desk.feedbackLeft -= span;
    if (desk.feedbackLeft <= 0) advance(desk);
  }
  if (desk.buffer && !desk.buffer.enter && desk.phase !== 'enter' && nowMs - desk.buffer.at > T.inputBufferMs) desk.buffer = null;
  if (desk.phase === 'open' && desk.buffer && (desk.buffer.enter || nowMs - desk.buffer.at <= T.inputBufferMs)) {
    const action = desk.buffer.action;
    desk.buffer = null;
    stamp(desk, action, nowMs);
  }
}

export function step(desk, dt, nowMs = 0) {
  let left = Math.max(0, dt), t = nowMs;
  while (left > 0 && desk.phase !== 'done') {
    const span = Math.min(T.maxFrameSec, left);
    tick(desk, span, t);
    left -= span;
    t += span * 1000;
  }
  return desk;
}

export function packet(desk, run) {
  return {
    run, n: desk.handled, score: desk.score, health: desk.health,
    last: !desk.last ? 0 : desk.last.ok ? (desk.last.action === 'catch' ? 1 : 2) : 3,
  };
}
