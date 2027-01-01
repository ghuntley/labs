// One racer's run along the course. Pure and deterministic: no DOM, no clock.
import { T, hopGravity, hopSpeed } from './tuning.js';
import { clamp, lerp } from './rng.js';
import { LANES, legAt, gapAt } from './course.js';
import { CUP } from './cup.js';

export const POSES = ['run', 'hop', 'fly', 'soar', 'barge', 'ride', 'stall', 'fumble', 'tumble', 'held', 'done', 'ready', 'flop', 'charge'];
const MOMENTS = new Set(['gap', 'wall', 'pins', 'doors', 'ride']);
export const isMoment = t => MOMENTS.has(t.type) && !t.loose;

export function createRunner(course, o = {}) {
  const r = {
    id: o.id ?? 'me', name: o.name ?? 'You', skin: o.skin ?? 0, bot: !!o.bot, course,
    s: o.s ?? 0, x: o.x ?? 0, y: 0, v: 0, vx: 0, vy: 0, boost: 0,
    state: 'run', t: 0, st: 0, steer: 0,
    vibes: T.vibesStart, full: 0, combo: 0, score: 0,
    buffer: -9, hopCd: 0, mercy: 0, locked: false,
    flight: null, charge: null, stall: null, target: null, door: null, mount: null,
    perks: [], shield: 0, leg: legAt(o.s ?? 0), pace: o.pace ?? 1, draft: false,
    cursor: 0, used: new Set(), seen: new Map(), empty: [], stamps: new Map(),
    inTrap: null, sunk: false, lastSend: -9, events: [], finished: false, finishAt: 0, place: 0,
    parts: { sends: 0, air: 0, style: 0, sparks: 0, crowns: 0, team: 0, finish: 0 },
    stats: { sends: 0, fearless: 0, chains: 0, perfects: 0, stalls: 0, hits: 0, fulls: 0, buttons: 0, sparks: 0, near: 0, bestCombo: 0, bestMult: 1, crowns: 0, boss: 0, smashes: 0, rides: 0, doors: 0, waffles: 0, shoves: 0, trains: 0, fumbles: 0 },
    assist: o.assist ?? 0,
  };
  seek(r);
  return r;
}

function seek(r) {
  const th = r.course.things;
  let i = 0;
  while (i < th.length && th[i].s < r.s - 30) i++;
  r.cursor = i;
}

const emit = (r, type, o) => { r.events.push({ type, r, ...o }); };
export const has = (r, p) => r.perks.includes(p);
export const mult = r => Math.min(T.comboMax, 1 + Math.floor(r.combo / (has(r, 'showboat') ? 3 : T.comboStep)));

export function award(r, part, base, scaled = true) {
  const pts = Math.round((base * (scaled ? mult(r) * (r.full > 0 ? 2 : 1) : 1)) / 5) * 5;
  const room = Math.max(0, T.maxScore - r.score);
  const got = Math.min(room, pts);
  r.score += got;
  r.parts[part] += got;
  return got;
}

function cheer(r, n) {
  if (r.full > 0) return;
  if (n > 0 && has(r, 'hype')) n *= 1.4;
  r.vibes = clamp(r.vibes + n, 0, 100);
  if (r.vibes <= 5) r.sunk = true;
  if (r.vibes >= 100) {
    r.full = T.fullSendSec;
    r.stats.fulls++;
    emit(r, 'full');
  }
}

function grow(r) {
  const before = mult(r);
  r.combo++;
  r.stats.bestCombo = Math.max(r.stats.bestCombo, r.combo);
  const m = mult(r);
  r.stats.bestMult = Math.max(r.stats.bestMult, m);
  if (m > before) emit(r, 'combo', { mult: m });
}
// A knock costs half the streak; freezing up costs more of it.
function brk(r, keep = 0.5) {
  if (r.combo >= T.comboStep) emit(r, 'comboLost');
  r.combo = Math.floor(r.combo * (has(r, 'phoenix') ? Math.max(keep, 0.8) : keep));
}

function cruise(r) {
  let v = r.vibes < T.vibesLow ? lerp(T.lowVibesMps, T.baseMps, r.vibes / T.vibesLow)
    : r.vibes < T.vibesHigh ? T.baseMps : lerp(T.baseMps, T.highVibesMps, (r.vibes - T.vibesHigh) / 30);
  if (r.full > 0) v = T.fullSendMps;
  if (has(r, 'tailwind')) v *= 1.08;
  if (r.draft) v += T.draftMps;
  return v * r.pace;
}

// ---------------------------------------------------------------- queries

export function crosserX(t, time) { return Math.sin((time / t.period) * Math.PI * 2 + t.phase) * t.amp; }
// Rollers wait up the road and set off when a racer comes near.
export function rollerS(t, r) {
  const d = t.s - r.s;
  return d > t.from ? t.s + t.from * 0.45 : t.s + Math.max(-20, d) * 0.45;
}
export const laneOf = x => (x < -T.laneM / 2 ? 0 : x > T.laneM / 2 ? 2 : 1);
const ttr = (r, t) => (t.s - r.s) / Math.max(r.v, 12);
const windowOf = (r, t) => (t.type === 'doors' ? T.doorWindowSec : T.windowSec) * (r.assist ? 1.25 : 1);

function* near(r, ahead = 80) {
  const th = r.course.things;
  while (r.cursor < th.length && th[r.cursor].s < r.s - 30) r.cursor++;
  for (let i = r.cursor; i < th.length; i++) {
    const t = th[i];
    if (t.s > r.s + ahead) break;
    yield t;
  }
}

function aligned(r, t, slack = 0) {
  if (t.type === 'gap' || t.type === 'doors' || t.full) return true;
  return Math.abs(r.x - t.x) <= t.half + slack;
}

// The moment currently asking for a decision, aligned or not.
export function upcoming(r) {
  for (const t of near(r, 90)) {
    if (!isMoment(t) || r.used.has(t.id) || t.s < r.s - 2) continue;
    return t;
  }
  return null;
}

function findTarget(r) {
  const slack = T.feel.magnetism ? T.magnetM : 0.2;
  for (const t of near(r, 70)) {
    if (!isMoment(t) || r.used.has(t.id) || t.s < r.s) continue;
    if (ttr(r, t) > windowOf(r, t)) return null;
    if (aligned(r, t, slack)) return t;
  }
  return null;
}

// ---------------------------------------------------------------- input

export function press(r) {
  if (r.finished) return false;
  r.buffer = r.t;
  return act(r);
}
export function clearInput(r) { r.buffer = -9; r.steer = 0; }

function act(r) {
  switch (r.state) {
    case 'stall': {
      r.buffer = -9;
      const t = r.stall.thing;
      // Coyote time: a press a hair after the brink is still on time.
      commit(r, t, r.stall.counted || !T.feel.coyote ? 'late' : grade(r, t));
      return true;
    }
    case 'fly': return airPress(r);
    case 'run': case 'hop': case 'barge': {
      const t = findTarget(r);
      if (t) { r.buffer = -9; commit(r, t, grade(r, t)); return true; }
      if (r.state === 'run' && r.hopCd <= 0) {
        // Just before a call opens, hold the press for it instead of hopping.
        const u = upcoming(r);
        if (T.feel.buffer && u && aligned(r, u, T.magnetM) && ttr(r, u) - windowOf(r, u) < T.bufferMs / 1000) return false;
        r.buffer = -9;
        hop(r);
        return true;
      }
      return false;
    }
    default: return false;
  }
}

function hop(r) {
  r.state = 'hop'; r.st = 0;
  r.vy = hopSpeed();
  r.y = Math.max(r.y, 0.01);
  r.empty.push(r.t);
  if (r.empty.length > 6) r.empty.shift();
  emit(r, 'hop');
}

function grade(r, t) {
  const seen = r.seen.get(t.id) ?? r.t;
  const quick = r.t - seen <= T.fearlessSec * (r.assist ? 1.4 : 1) * (t.type === 'doors' ? 1.5 : 1);
  if (t.type === 'gap' && Math.abs(r.x - t.kickX) > t.kickHalf + 0.6) return 'scrappy';
  if (t.type === 'doors' && r.door?.thing === t && r.door.switches >= T.doorWaffleLimit) return 'waffled';
  const spam = r.empty.filter(e => e > seen - T.spamWindowSec && e <= seen).length;
  if (r.full > 0) return 'fearless';
  r.twitchy = quick && spam >= T.spamLimit;
  return quick && !r.twitchy ? 'fearless' : 'sent';
}

// ---------------------------------------------------------------- commitment

function credit(r, t, g, base) {
  r.stats.sends++;
  r.lastSend = r.t;
  let pts = 0;
  if (g === 'fearless' || g === 'sent') {
    if (g === 'fearless') r.stats.fearless++;
    pts = award(r, 'sends', base ?? T.pts[g]);
    if (base && g === 'fearless') pts += award(r, 'sends', T.pts.fearless - T.pts.sent);
    grow(r);
    cheer(r, (g === 'fearless' ? T.vibesFearless : T.vibesSent) + (r.sunk ? T.vibesSnapBack : 0));
    if (r.sunk) { r.sunk = false; emit(r, 'snap'); }
    if (t.leg === CUP.legs - 1) { const n = g === 'fearless' ? 2 : 1; r.stats.boss += n; emit(r, 'bossHit', { n }); }
  } else if (g === 'scrappy') {
    pts = award(r, 'sends', T.pts.scrappy);
    grow(r);
    cheer(r, 3);
    if (t.leg === CUP.legs - 1) { r.stats.boss += 1; emit(r, 'bossHit', { n: 1 }); }
  } else {
    pts = award(r, 'sends', T.pts.late, false);
  }
  return pts;
}

function commit(r, t, g) {
  r.used.add(t.id);
  r.stall = null; r.vy = 0; r.target = null; r.locked = false;
  const out = { thing: t, grade: g, kind: t.type, twitchy: !!r.twitchy && g === 'sent' };
  r.twitchy = false;
  if (t.type === 'gap') {
    out.pts = credit(r, t, g, t.mega && g !== 'late' ? T.pts.mega : undefined);
    const lip = t.s - 1, dist = lip - r.s;
    if (dist < 3) launch(r, t, g);
    else {
      // Surge up the ramp so every leap leaves from the lip.
      const onLine = t.kickHalf < 50 && g !== 'scrappy';
      r.charge = { gap: t, grade: g, s0: r.s, s1: lip, x0: r.x, x1: onLine ? clamp(r.x, t.kickX - 1.2, t.kickX + 1.2) : r.x, t: 0, dur: Math.min(T.chargeMaxSec, dist / T.chargeMps) };
      r.state = 'charge'; r.st = 0; r.y = 0;
    }
  } else if (t.type === 'wall' || t.type === 'pins') {
    out.pts = credit(r, t, g);
    r.smash = { thing: t, grade: g };
    startBarge(r, t, t.x);
  } else if (t.type === 'ride') {
    out.pts = credit(r, t, g, T.pts.ride);
    r.stats.rides++;
    r.state = 'ride'; r.st = 0; r.y = 0;
    r.mount = { thing: t, fromX: r.x };
    r.v = Math.max(r.v, T.rideMps * 0.85);
  } else if (t.type === 'doors') {
    const lane = r.door?.thing === t && Math.abs(r.steer) > 0.3 ? laneOf(r.x + r.steer * 2.2) : laneOf(r.x);
    passDoor(r, t, lane, g, out);
    return;
  }
  emit(r, 'send', out);
}

function startBarge(r, t, x) {
  r.state = 'barge'; r.st = 0;
  r.bargeTo = t; r.bargeX = t.full ? r.x : x;
  r.y = 0;
}

function passDoor(r, t, lane, g, out = { thing: t, grade: g, kind: 'doors' }) {
  r.used.add(t.id);
  r.stats.doors++;
  if (g === 'waffled') { r.stats.waffles++; brk(r); cheer(r, -8); }
  out.pts = credit(r, t, g === 'waffled' ? 'late' : g, T.pts.door);
  out.lane = lane; out.prize = t.prizes[lane];
  r.door = null;
  r.chosen = { thing: t, lane, grade: g };
  if (r.s < t.s - 0.5) startBarge(r, t, LANES[lane]);
  else r.x = lerp(r.x, LANES[lane], 0.5);
  emit(r, 'send', out);
}

// ---------------------------------------------------------------- flight

function launch(r, g, grade) {
  const s1 = g.s + g.len + T.landPadM;
  const speed = { fearless: T.flyFearlessMps, sent: T.flyMps, scrappy: T.flyScrappyMps, late: T.flyLateMps, fumble: 15 }[grade] * (g.mega ? 1.25 : 1);
  const dist = s1 - r.s;
  const n = grade === 'fumble' || grade === 'late' ? 0 : grade === 'scrappy' ? 1 : g.chains;
  // Enough hang time for each helper to get its own beat.
  const pace = clamp(r.pace, 0.9, 1.1);
  const dur = g.mega ? clamp(dist / (speed * pace), 3.2, 4.6)
    : grade === 'fumble' ? 2.8 : Math.max(n > 1 ? 1.95 : n ? 1.45 : 1.2, dist / (speed * pace));
  let apex = grade === 'fearless' ? T.flyFearlessApexM : grade === 'fumble' ? 1.5 : grade === 'late' || grade === 'scrappy' ? T.flyApexM * 0.6 : T.flyApexM;
  if (g.mega) apex = grade === 'fumble' ? 3 : grade === 'late' ? T.megaApexM * 0.6 : T.megaApexM;
  if (g.chains > 1 && !g.mega && n) apex += 2;
  const chains = [], count = n;
  for (let i = 0; i < count; i++) {
    const u = count === 1 ? 0.52 : lerp(g.mega ? 0.24 : 0.34, g.mega ? 0.76 : 0.72, i / (count - 1));
    chains.push({ u, at: u * dur, state: 'wait', i, kind: (g.helper + i) % 4 });
  }
  r.flight = { gap: g, grade, s0: r.s, s1, x0: r.x, dur, apex, t: 0, chains, lift: 0, got: 0 };
  r.state = grade === 'fumble' ? 'fumble' : 'fly';
  r.st = 0;
  if (grade !== 'fumble') emit(r, 'launch', { thing: g, grade });
}

export function flightY(f, u) {
  // A full, readable arc with a little hang at the top.
  const a = Math.sin(Math.PI * clamp(u, 0, 1));
  return f.apex * Math.pow(a, 0.8);
}

export function nextChain(r) { return r.flight?.chains.find(c => c.state === 'wait') ?? null; }
export function chainWindow(r) {
  const k = (has(r, 'pogo') ? 1.5 : 1) * (r.assist ? 1.4 : 1);
  return { open: T.chainOpenSec * (k > 1 ? 1.15 : 1), perfect: T.chainPerfectSec * k, late: T.chainLateSec * k, good: 0.24 * k };
}

function airPress(r) {
  const f = r.flight, c = nextChain(r);
  r.buffer = -9;
  if (!c) { flourish(r); return true; }
  const w = chainWindow(r), d = f.t - c.at;
  if (d < -w.open) { flourish(r); return true; }
  if (d < -w.good) {
    // Snatched at it too soon: a fumbled half-grab, and no second try.
    c.state = 'miss';
    const pts = award(r, 'air', T.pts.chain * 0.3, false);
    emit(r, 'chainMiss', { chain: c, early: true, pts });
    return true;
  }
  const perfect = Math.abs(d) <= w.perfect;
  c.state = perfect ? 'perfect' : 'hit';
  f.got++; f.liftV = 9;
  r.stats.chains++; r.stats.sends++;
  if (perfect) r.stats.perfects++;
  r.lastSend = r.t;
  const pts = award(r, 'air', (perfect ? T.pts.perfectChain : T.pts.chain) * (has(r, 'pogo') ? 1.5 : 1));
  grow(r);
  cheer(r, T.vibesChain);
  if (f.gap.leg === CUP.legs - 1) { r.stats.boss += 1; emit(r, 'bossHit', { n: 1 }); }
  emit(r, 'chain', { chain: c, perfect, pts, n: f.got });
  return true;
}
function flourish(r) {
  if (r.t - (r.flourishAt ?? -9) < 0.4) return;
  r.flourishAt = r.t;
  emit(r, 'flourish');
}

function stepFlight(r, dt) {
  const f = r.flight;
  f.t += dt;
  const u = Math.min(1, f.t / f.dur);
  const prev = r.s;
  r.s = lerp(f.s0, f.s1, u);
  r.v = (r.s - prev) / dt;
  f.liftV = (f.liftV ?? 0) - f.lift * 30 * dt - (f.liftV ?? 0) * 7 * dt;
  f.lift = Math.max(0, f.lift + f.liftV * dt * 1.6);
  r.y = flightY(f, u) + f.lift * Math.sin(Math.PI * u);
  if (r.state === 'fly') steer(r, dt, T.airSteerRatio);
  const w = chainWindow(r);
  for (const c of f.chains) if (c.state === 'wait' && f.t - c.at > w.late + 0.06) {
    if (r.full > 0 || r.assist > 1) autoChain(r, c); else { c.state = 'miss'; emit(r, 'chainMiss', { chain: c }); }
  }
  collect(r, prev);
  if (u >= 1) land(r);
}
function autoChain(r, c) { const f = r.flight, keep = f.t; f.t = c.at + chainWindow(r).perfect + 0.01; airPress(r); f.t = keep; }

function land(r) {
  const f = r.flight;
  r.flight = null; r.y = 0; r.vy = 0; r.state = 'run'; r.st = 0;
  const base = cruise(r);
  const bonus = f.grade === 'fearless' ? T.fearlessBoostMps : f.grade === 'sent' ? T.exitBoostMps : f.grade === 'scrappy' ? 2 : 0;
  r.boost = f.grade === 'fumble' ? 0 : bonus + f.got * T.chainBoostMps;
  r.v = f.grade === 'fumble' ? base * 0.5 : base + r.boost;
  emit(r, 'land', { grade: f.grade, big: true, mega: !!f.gap.mega, chains: f.got, gap: f.gap });
  if (T.feel.buffer && r.t - r.buffer <= T.bufferMs / 1000) act(r);
}

// ---------------------------------------------------------------- movement

function steer(r, dt, k = 1) {
  const want = clamp(r.steer, -1, 1) * T.steerMps * k;
  const turning = want && r.vx && Math.sign(want) !== Math.sign(r.vx);
  const tau = turning ? T.steerTurnSec : Math.abs(want) > Math.abs(r.vx) ? T.steerAccelSec : T.steerStopSec;
  const dv = (T.steerMps / tau) * dt;
  r.vx += clamp(want - r.vx, -dv, dv);
  r.x += r.vx * dt;
  const lim = T.halfWidthM - 0.5;
  if (Math.abs(r.x) > lim) { r.x = Math.sign(r.x) * lim; r.vx = 0; }
}

export function step(r, dt, time = r.t) {
  r.t += dt; r.st += dt;
  r.clock = time;
  if (r.mercy > 0) r.mercy -= dt;
  if (r.hopCd > 0) r.hopCd -= dt;
  if (r.full > 0) {
    const before = r.full;
    r.full -= dt;
    if (before > T.fullSendWarnSec && r.full <= T.fullSendWarnSec) emit(r, 'fullEnding');
    r.vibes = Math.max(0, (r.full / T.fullSendSec) * 100);
    if (r.full <= 0) { r.full = 0; r.vibes = T.vibesAfterFull; emit(r, 'fullEnd'); }
  }
  const prev = r.s;
  switch (r.state) {
    case 'fly': case 'fumble':
      if (r.flight) stepFlight(r, dt); else stepFumble(r, dt);
      break;
    case 'stall': stepStall(r, dt); break;
    case 'charge': {
      const c = r.charge; c.t += dt;
      const u = Math.min(1, c.t / c.dur);
      r.s = lerp(c.s0, c.s1, u); r.x = lerp(c.x0, c.x1, u); r.v = (c.s1 - c.s0) / c.dur; r.vx = 0;
      collect(r, prev);
      if (u >= 1) { r.charge = null; launch(r, c.gap, c.grade); }
      break;
    }
    case 'done':
      r.v = Math.max(0, r.v - 9 * dt); r.s += r.v * dt; r.vx = 0;
      break;
    default: stepGround(r, dt, prev);
  }
  const leg = legAt(r.s);
  if (leg !== r.leg) {
    r.leg = leg;
    if (has(r, 'bubble')) r.shield = 1;
    emit(r, 'leg', { leg });
  }
  if (!r.finished && r.s >= r.course.length && !r.flight) finish(r);
}

export function finish(r) {
  r.finished = true; r.finishAt = r.clock ?? r.t;
  r.state = 'done'; r.st = 0; r.y = 0; r.stall = null; r.mount = null; r.full = 0; r.target = null;
  emit(r, 'finish');
}

function stepGround(r, dt, prev) {
  // Calls open.
  let call = null;
  for (const t of near(r, 70)) {
    if (!isMoment(t) || r.used.has(t.id) || t.s < r.s) continue;
    if (ttr(r, t) <= windowOf(r, t)) {
      if (!r.seen.has(t.id)) {
        r.seen.set(t.id, r.t);
        if (t.type === 'doors') r.door = { thing: t, lane: laneOf(r.x), switches: 0, at: r.t };
        emit(r, 'call', { thing: t });
      }
      call ??= t;
    } else break;
  }
  r.target = call;
  r.locked = !!call && aligned(r, call, T.feel.magnetism ? T.magnetM : 0.2);

  if (r.door && !r.used.has(r.door.thing.id)) {
    const lane = laneOf(r.x);
    // Hysteresis so hovering on a line is not a change of mind.
    if (lane !== r.door.lane && Math.abs(r.x - LANES[lane]) < 1.5) {
      if (r.t - r.door.at > T.waffleGraceSec || r.door.moved) { r.door.switches++; if (r.door.switches === T.doorWaffleLimit) emit(r, 'waffle'); }
      r.door.moved = true;
      r.door.lane = lane;
    }
  }

  if (call && (r.state === 'run' || r.state === 'hop')) {
    if (T.feel.buffer && r.t - r.buffer <= T.bufferMs / 1000 && r.locked) { act(r); if (r.flight) return; }
    else if ((r.full > 0 || r.assist > 1) && r.locked && r.t - r.seen.get(call.id) > 0.3) { commit(r, call, 'sent'); if (r.flight) return; }
    else if (has(r, 'shoulders') && call.type === 'wall' && r.locked && ttr(r, call) < 0.25) commit(r, call, 'sent');
  } else if (r.state === 'run' && T.feel.buffer && r.t - r.buffer <= T.bufferMs / 1000 && r.hopCd <= 0) act(r);

  // Speed
  let want = cruise(r);
  r.boost = Math.max(0, r.boost - T.boostDecayMps2 * dt * (r.boost > 12 ? 2 : 1));
  want = Math.min(T.maxMps, want + r.boost);
  r.inTrap = null;
  if (r.state === 'barge') {
    const t = r.bargeTo;
    want = Math.max(want, r.chosen?.grade === 'waffled' && r.chosen.thing === t ? 14 : T.bargeMps);
    r.v = Math.max(r.v, want);
    r.x = lerp(r.x, r.bargeX, 1 - Math.exp(-14 * dt)); r.vx = 0;
    if (r.s > t.s + 3 || r.st > 1.6) endBarge(r);
  } else if (r.state === 'ride') {
    want = T.rideMps * Math.max(1, r.pace) + (r.full > 0 ? 3 : 0);
    if (r.st < 0.25) r.x = lerp(r.x, r.mount.thing.x, 1 - Math.exp(-16 * dt));
    else steer(r, dt, 1);
    r.v += clamp(want - r.v, -40 * dt, 60 * dt);
    if (r.st > T.rideSec || (call && call.type === 'gap')) { r.state = 'run'; r.st = 0; r.mount = null; r.boost = 6; emit(r, 'dismount'); }
  } else {
    if (r.state === 'tumble') {
      want *= T.stumbleRatio;
      if (r.st > T.stumbleSec) { r.state = 'run'; r.st = 0; }
      steer(r, dt, 0.4);
    } else steer(r, dt, r.state === 'hop' ? T.airSteerRatio : 1);
    if (r.state !== 'hop' || r.y < 1) {
      for (const t of near(r, 5)) {
        if ((t.type !== 'trap' && t.type !== 'queue') || r.s < t.s || r.s > t.s + t.len || Math.abs(r.x - t.x) > t.half) continue;
        if (r.full > 0) continue;
        r.inTrap = t;
        want = Math.min(want, t.type === 'trap' ? T.trapMps : T.queueMps + 3);
        r.boost = 0;
        if (t.type === 'trap') cheer(r, -T.trapDrainPerSec * dt);
        if (!r.used.has(t.id)) {
          r.used.add(t.id);
          if (t.type === 'trap') { brk(r); r.stats.hits++; }
          emit(r, t.type, { thing: t });
        }
      }
    }
    const acc = want > r.v ? (r.boost > 0 ? 60 : T.accelMps2) : r.inTrap ? 60 : r.state === 'tumble' ? 50 : T.brakeMps2 * 0.4;
    r.v += clamp(want - r.v, -acc * dt, acc * dt);
  }

  if (r.state === 'hop') {
    r.vy -= hopGravity() * (r.vy < 0 ? T.fallGravityRatio : 1) * dt;
    r.y += r.vy * dt;
    if (r.y <= 0) {
      r.y = 0; r.vy = 0; r.state = 'run'; r.st = 0; r.hopCd = T.hopCooldownSec;
      emit(r, 'land', { big: false });
    }
  }
  r.s += r.v * dt;
  collect(r, prev);
  collide(r, prev);
}

function endBarge(r) {
  const t = r.bargeTo;
  r.state = 'run'; r.st = 0; r.bargeTo = null;
  if (r.smash?.thing === t) r.smash = null;
  const g = r.chosen?.thing === t ? r.chosen.grade : r.bargeGrade ?? 'sent';
  r.bargeGrade = null;
  r.boost = g === 'fearless' ? T.smashBoostMps + 3 : g === 'sent' ? T.smashBoostMps : 0;
  r.v = Math.min(r.v, cruise(r) + r.boost);
  if (g === 'waffled' || g === 'late') r.v = cruise(r) * 0.7;
}

function collect(r, prev) {
  const reach = has(r, 'magnet') || r.full > 0 ? T.magnetPerkReachM : T.pickupReachM;
  for (const t of near(r, 4)) {
    if (t.type !== 'spark' || t.s <= prev - 0.5 || t.s > r.s + 0.5 || r.used.has(t.id)) continue;
    if (r.state === 'fumble' || (t.air ? !r.flight : r.flight && r.y > 3)) continue;
    if (Math.abs(t.x - r.x) > (r.flight ? reach + 0.8 : reach)) continue;
    if (!t.air && !r.flight && t.y > 1.5 && r.y < 0.4) continue;
    r.used.add(t.id);
    r.stats.sparks++;
    award(r, 'sparks', T.pts.spark, false);
    cheer(r, T.vibesSpark);
    emit(r, 'spark', { thing: t });
  }
}

function hit(r, t, kind) {
  if (r.full > 0 || r.state === 'ride' || r.state === 'barge') {
    r.used.add(t.id);
    const pts = award(r, 'style', T.pts.near);
    emit(r, 'plough', { thing: t, kind, pts });
    return;
  }
  if (r.mercy > 0 && T.feel.mercy) return;
  r.used.add(t.id);
  if (r.shield > 0) { r.shield--; r.mercy = T.mercySec; emit(r, 'shield', { thing: t }); return; }
  r.state = 'tumble'; r.st = 0; r.y = 0; r.vy = 0;
  r.boost = 0; r.mercy = T.mercySec + T.stumbleSec;
  r.v *= 0.6;
  r.stats.hits++;
  brk(r);
  cheer(r, -T.hitVibes);
  emit(r, 'hit', { thing: t, kind });
}

function nearMiss(r, t, gap) {
  if (!T.feel.nearMiss || gap > T.nearMissM || r.state === 'tumble' || r.full > 0 || r.state === 'ride') return;
  r.stats.near++;
  const pts = award(r, 'style', T.pts.near);
  cheer(r, T.vibesNear);
  emit(r, 'near', { thing: t, pts });
}

function collide(r, prev) {
  for (const t of near(r, 75)) {
    if (t.type === 'spark') continue;
    const smashing = r.smash?.thing === t;
    if (r.used.has(t.id) && !smashing) continue;
    const crossed = prev < t.s && r.s >= t.s;
    const dx = Math.abs(r.x - t.x);
    switch (t.type) {
      case 'gap':
        if (r.s >= t.s - T.brinkM) { r.s = Math.min(r.s, t.s - T.brinkM + 0.5); brink(r, t); return; }
        break;
      case 'wall': case 'pins':
        if (!crossed && !(smashing && r.s >= t.s)) break;
        if (smashing || ((r.state === 'ride' || r.full > 0 || r.state === 'barge') && dx < t.half + 0.8)) {
          r.used.add(t.id);
          r.stats.smashes++;
          const g = smashing ? r.smash.grade : 'sent';
          if (smashing) { r.smash = null; r.bargeGrade = g; }
          let pts = 0;
          if (t.type === 'pins') pts = award(r, 'style', T.pts.pin * t.n);
          else if (!smashing) pts = award(r, 'style', T.pts.near);
          emit(r, 'smash', { thing: t, pts, grade: g });
        } else if (t.full) { r.s = t.s - 0.6; brink(r, t); return; }
        else if (crossed && dx < t.half + (t.type === 'wall' ? 0 : 0.3)) {
          if (t.type === 'pins') {
            r.used.add(t.id); r.v *= 0.6; r.boost = 0;
            if (!t.loose) brk(r);
            emit(r, 'bump', { thing: t });
          } else hit(r, t, 'wall');
        }
        break;
      case 'doors':
        if (crossed) {
          const d = r.door?.thing === t ? r.door : { switches: 0 };
          // Walking through uncommitted is fine, just not glorious.
          passDoor(r, t, laneOf(r.x), d.switches >= T.doorWaffleLimit ? 'waffled' : 'scrappy');
        }
        break;
      case 'hurdle':
        if (crossed && dx < t.half + 0.2) {
          if (r.y > 0.45) { r.used.add(t.id); const pts = award(r, 'style', T.pts.near); grow(r); cheer(r, 1.5); r.empty.pop(); emit(r, 'vault', { thing: t, pts }); }
          else hit(r, t, 'hurdle');
        }
        break;
      case 'block':
        if (crossed) { if (dx < t.half + T.hurtHalfM) hit(r, t, 'block'); else nearMiss(r, t, dx - t.half - T.hurtHalfM); }
        break;
      case 'crosser':
        if (crossed) {
          const d = Math.abs(r.x - crosserX(t, r.clock));
          if (d < t.half + T.hurtHalfM && r.y < 1.2) hit(r, t, 'crosser'); else nearMiss(r, t, d - t.half - T.hurtHalfM);
        }
        break;
      case 'roller': {
        const at = rollerS(t, r);
        if (r.s >= at && !r.used.has(t.id)) {
          if (dx < t.half + T.hurtHalfM && r.y < 1.3) { hit(r, t, 'roller'); r.used.add(t.id); }
          else { r.used.add(t.id); nearMiss(r, t, dx - t.half - T.hurtHalfM); }
        }
        break;
      }
      case 'stamp': {
        let m = r.stamps.get(t.id);
        if (!m && ttr(r, t) <= T.stampWarnSec) {
          m = { x: t.aim ? clamp(r.x, -5, 5) : t.x, at: r.t };
          r.stamps.set(t.id, m);
          emit(r, 'stampWarn', { thing: t, x: m.x });
        }
        if (m && crossed) {
          const d = Math.abs(r.x - m.x);
          emit(r, 'stamp', { thing: t, x: m.x });
          if (d < t.r + 0.2) hit(r, t, 'stamp'); else nearMiss(r, t, d - t.r);
          r.used.add(t.id);
        }
        break;
      }
      case 'button':
        if (crossed && dx < t.half + 0.6) {
          r.used.add(t.id); r.stats.buttons++;
          const pts = award(r, 'style', T.pts.button);
          grow(r); cheer(r, 10); r.boost = Math.max(r.boost, 6);
          emit(r, 'button', { thing: t, pts });
        }
        break;
      case 'pad':
        if (crossed && dx < t.half + 0.4) { r.used.add(t.id); r.boost = Math.max(r.boost, 9); emit(r, 'pad', { thing: t }); }
        break;
      case 'gold':
        if (crossed && dx < t.half + 0.8) { r.used.add(t.id); emit(r, 'goldTry', { thing: t }); }
        break;
      case 'perks':
        if (crossed) {
          r.used.add(t.id);
          const lane = laneOf(r.x);
          let p = t.offer[lane];
          if (has(r, p)) p = t.offer.find(q => !has(r, q)) ?? p;
          if (!has(r, p)) r.perks.push(p);
          if (p === 'bubble') r.shield = 1;
          emit(r, 'perk', { perk: p, lane, thing: t });
        }
        break;
    }
    if (r.flight || r.state === 'stall') return;
  }
}

export function grantGold(r, t) {
  r.stats.crowns++;
  const pts = award(r, 'crowns', T.pts.gold, false);
  cheer(r, 10);
  r.boost = Math.max(r.boost, 8);
  emit(r, 'gold', { thing: t, pts });
}

// ---------------------------------------------------------------- hesitation

function brink(r, t) {
  if (r.state === 'ride') { r.mount = null; }
  if (r.full > 0 || r.assist > 1) { r.state = 'run'; commit(r, t, 'sent'); return; }
  r.state = 'stall'; r.st = 0; r.y = 0; r.vy = 0; r.vx = 0; r.boost = 0;
  r.stall = { thing: t, counted: false };
  r.v = 0;
  if (T.feel.buffer && r.t - r.buffer <= T.bufferMs / 1000) { r.buffer = -9; commit(r, t, grade(r, t)); }
}

function stepStall(r, dt) {
  const s = r.stall, coyote = T.feel.coyote ? T.coyoteMs / 1000 : 0;
  if (!s.counted && r.st > coyote) {
    s.counted = true;
    r.stats.stalls++;
    brk(r, 0.25);
    emit(r, 'stall', { thing: s.thing });
  }
  if (s.counted) cheer(r, -T.stallDrainPerSec * dt);
  if (r.st > T.stallMaxSec + (r.bot ? r.patience ?? 0 : 0)) {
    const t = s.thing;
    r.stall = null; r.target = null; r.locked = false; r.used.add(t.id); r.stats.fumbles++;
    emit(r, 'fumble', { thing: t });
    if (t.type === 'gap') launch(r, t, 'fumble');
    else { r.state = 'fumble'; r.st = 0; r.fumbleOf = t; }
  }
}
function stepFumble(r, dt) {
  r.v = 5; r.s += r.v * dt;
  if (r.st > T.fumbleSec * 0.7) { r.state = 'run'; r.st = 0; r.fumbleOf = null; emit(r, 'unstuck'); }
}

// A rival barging past knocks an overthinker into action.
export function shove(r) {
  if (r.state !== 'stall') return false;
  commit(r, r.stall.thing, 'sent');
  emit(r, 'shoved');
  return true;
}

export function teamBonus(r, kind) {
  r.stats[kind === 'train' ? 'trains' : 'shoves']++;
  const pts = award(r, 'team', T.pts[kind], false);
  cheer(r, 5);
  if (kind === 'shove') r.boost = Math.max(r.boost, 5);
  emit(r, kind, { pts });
}

export function placeAt(r, s) {
  // Drop a latecomer onto solid ground.
  const g = gapAt(r.course, s) ?? r.course.gaps.find(g => s > g.s - 30 && s < g.s + g.len + 10);
  if (g) s = g.s + g.len + 14;
  Object.assign(r, { s, y: 0, vy: 0, vx: 0, state: 'run', st: 0, flight: null, charge: null, stall: null, mount: null, door: null, smash: null, v: T.baseMps, leg: legAt(s) });
  for (const t of r.course.things) { if (t.s > s) break; r.used.add(t.id); }
  seek(r);
}

export function poseOf(r) {
  if (r.state === 'fly') return r.flight.grade === 'fearless' || r.full > 0 ? 'soar' : 'fly';
  if (r.state === 'fumble') return r.flight ? 'flop' : 'fumble';
  return r.state;
}
