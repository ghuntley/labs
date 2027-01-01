// Deterministic fixed-step simulation. No DOM, no clocks, no Math.random.
import { T, ARC, RACE_SEC, STEP } from './tuning.js';
import { CAST, UNLOCKS } from './cast.js';
import { Schedule, rng, hash, clamp, raceAt, raceCourse, legStart, pathX, pathGuard } from './course.js';

const A = T.arena, F = T.flight, H = T.hit, S = T.score, B = T.boost, C = T.crowd;

export function createRun({ mode = 'classic', seed = 1, roster = UNLOCKS.filter(k => CAST[k].unlock === 0), lives, side = -1, district = 0, limit = 0 } = {}) {
  const race = mode === 'race';
  const maxLives = lives ?? (race ? T.lives.race : T.lives.classic);
  const g = {
    mode, seed: seed >>> 0, roster, t: 0, tick: 0, limit,
    score: 0, lives: maxLives, maxLives, swoops: 0, dives: 0, bestChain: 0, ambushes: 0,
    perfects: 0, shaves: 0, splats: 0, stamps: 0, misses: 0, cause: '',
    poops: T.poop.count, poopAt: -9, charge: 0, charged: false, chargeAt: 0,
    district, transit: null, over: false, overAt: 0, groundedUntil: 0,
    bird: { x: side * A.perchXM, y: A.perchYM, vx: 0, vy: 0, dir: -side, state: 'hover', since: 0, pulled: false, chain: 0, perch: side, hurtAt: -9, hitIds: [], shaved: false, launchX: 0 },
    bufferAt: -9, people: [], drops: [], cass: null, events: [],
    r: rng(hash(seed, 991)), cursor: 0, sched: null, course: null, dueAt: null,
  };
  if (race) g.course = raceCourse(g.seed);
  else g.sched = new Schedule(hash(seed, district), { roster, district, heat: district * 0.3 });
  populate(g);
  return g;
}

const emit = (g, type, data) => { g.events.push({ type, t: g.t, ...data }); };

function person(e) {
  const c = CAST[e.kind];
  return {
    ...e, x: e.x0, v: e.speed, face: -1, top: c.top, half: c.half,
    hits: 0, hitAt: -9, hitDir: 0, react: 0, fleeUntil: 0, flinchUntil: 0,
    guard: 0, guardFrom: 0, guardUntil: 0, whackAt: -9, pooped: false, dropped: false, warned: false, bowled: false,
  };
}

function populate(g) {
  const list = g.course ? g.course[g.district] : g.sched.until(g.t);
  while (g.cursor < list.length && list[g.cursor].t0 <= g.t) {
    const e = list[g.cursor++];
    const p = person(e);
    p.x = pathX(e, g.t);
    if (p.x > A.exitXM && (g.course || g.people.length < C.maxActive)) g.people.push(p);
  }
}

// Replace the crowd with a fixed line-up and stop further spawns (classic only).
export function placeCrowd(g, list) {
  g.sched.list.length = 0; g.cursor = 0; g.sched.until = () => g.sched.list;
  g.people = list.map((c, i) => ({ ...person({ id: 900 + i, kind: c.kind, t0: g.t, x0: c.x, speed: c.speed ?? CAST[c.kind].walk[0],
    armed: !!c.armed || c.kind === 'cyclist', variant: c.v ?? i * 5 + 2, lane: c.lane ?? i % 3, guardAt: 0 }), warned: !c.warn, ...(c.extra || {}) }));
  return g.people;
}

// Is this person dangerous to a bird travelling in `dir`?
export function dangerous(p, dir) {
  const hz = CAST[p.kind].hazard;
  if (hz === 'always') return true;
  if (hz === 'front') return p.armed && dir === -p.face;
  if (hz === 'guard') return p.guard !== 0 && dir === -p.guard;
  return false;
}
export const threatening = p => p.armed || p.guard !== 0;

function award(g, pts, x, y, kind = 'hit', extra) {
  pts = Math.round(pts / 10) * 10;
  g.score = Math.min(S.maxPts, g.score + pts);
  emit(g, 'points', { pts, x, y, kind, ...extra });
  return pts;
}

// ---------- input ----------

export function tap(g) {
  if (g.over || g.transit || g.t < g.groundedUntil) return false;
  const b = g.bird;
  if (b.state === 'hover') { launch(g); return true; }
  const age = g.t - b.since;
  if (age < F.pullUpMinSec) return false;
  // Close to the sky on the way up: queue the next swoop instead.
  const toSky = timeToSky(b);
  if (T.switches.buffer && b.vy > 0 && toSky <= F.bufferSec) { g.bufferAt = g.t; return true; }
  if (b.pulled) return false;
  pullUp(g);
  return true;
}

export function timeToSky(b) {
  // y + vy t + a t^2 / 2 = perchY
  const a = ARC.liftMps2 / 2, d = A.perchYM - b.y;
  return (-b.vy + Math.sqrt(Math.max(0, b.vy * b.vy + 4 * a * d))) / (2 * a);
}

export function launchVelocity(b) {
  const dir = b.perch ? -b.perch : b.x < 0 ? 1 : -1;
  let vx = ARC.runMps;
  if (T.switches.spanFit) {
    const span = Math.abs(dir * A.perchXM - b.x) / ARC.fullSec;
    vx = clamp(span, ARC.runMps * F.launchSpanMinRatio, ARC.runMps * F.launchSpanMaxRatio);
  }
  return { dir, vx: dir * vx, vy: -ARC.launchMps };
}

function launch(g) {
  const b = g.bird, v = launchVelocity(b);
  Object.assign(b, { state: 'swoop', dir: v.dir, vx: v.vx, vy: v.vy, y: A.perchYM, since: g.t, pulled: false, chain: 0, hitIds: [], shaved: false, launchX: b.x });
  g.bufferAt = -9;
  g.dives++;
  emit(g, 'swoop', { x: b.x, y: b.y, dir: b.dir });
}

function pullUp(g) {
  const b = g.bird;
  if (T.switches.shave && !b.shaved) {
    const threat = predict(g, b, H.shaveSec).find(c => c.bad);
    if (threat) {
      b.shaved = true;
      g.shaves++;
      award(g, S.shavePts, b.x, b.y + 0.6, 'shave');
    }
  }
  b.vy = clamp(b.vy + F.pullUpMps, F.pullUpMinMps, F.pullUpMaxMps);
  b.pulled = true;
  emit(g, 'pull', { x: b.x, y: b.y, dir: b.dir });
}

export function clearInput(g) { g.bufferAt = -9; }

export function poop(g) {
  if (g.over || g.transit || g.t < g.groundedUntil) return false;
  if (g.poops <= 0 || g.t - g.poopAt < T.poop.cooldownSec) { emit(g, 'refuse', { what: 'poop' }); return false; }
  const b = g.bird;
  g.poops--;
  g.poopAt = g.t;
  g.drops.push({ x: b.x - b.dir * 0.3, y: b.y - 0.2, vx: b.vx * T.poop.carryRatio, vy: Math.min(0, b.vy) * 0.3, landed: -1 });
  emit(g, 'poop', { x: b.x, y: b.y });
  return true;
}

export function summon(g) {
  if (g.over || g.transit) return false;
  if (!g.charged || g.cass) { emit(g, 'refuse', { what: 'boost' }); return false; }
  g.charged = false;
  g.charge = 0;
  g.stamps++;
  g.cass = { x: B.cassowaryStartXM, hits: 0, pts: 0, kickAt: -9, ids: [], pooped: false };
  emit(g, 'cassowary', {});
  return true;
}

// ---------- prediction (bots, hints, close shaves) ----------

function contact(p, x, y, dir) {
  const bad = dangerous(p, dir);
  const px = bad ? H.hurtXM : H.reachXM, py = bad ? H.hurtYM : H.reachYM;
  return Math.abs(x - p.x) <= p.half + px && y <= p.top + py;
}

// Contacts a ballistic arc would make, assuming everyone keeps walking.
export function predict(g, from, horizon = ARC.fullSec, dt = 1 / 40) {
  const out = [], seen = new Set(from.hitIds ?? []);
  let { x, y, vx, vy } = from;
  const dir = vx < 0 ? -1 : 1;
  for (let t = dt; t <= horizon; t += dt) {
    x += vx * dt; y += vy * dt + 0.5 * ARC.liftMps2 * dt * dt; vy += ARC.liftMps2 * dt;
    if (y >= A.perchYM) break;
    if (y > 2.6) continue;
    for (const p of g.people) {
      if (seen.has(p.id)) continue;
      const px = g.course ? pathX(p, g.t + t) : p.x - p.v * t;
      const q = g.course && p.guardAt ? { ...p, x: px, guard: pathGuard(p, g.t + t) } : { ...p, x: px };
      if (contact(q, x, y, dir)) { seen.add(p.id); out.push({ p, t, bad: dangerous(q, dir) }); }
    }
  }
  return out;
}

// ---------- step ----------

function charge(g, n) {
  if (g.charged || g.cass) return;
  g.charge = Math.min(B.maxCharge, g.charge + n);
  g.chargeAt = g.t;
  if (g.charge >= B.maxCharge) { g.charged = true; emit(g, 'charged', {}); }
}

function react(g, p, dir) {
  p.hitAt = g.t;
  p.hitDir = dir;
  p.react = (p.variant + p.hits) % 4;
  const drop = !p.dropped && CAST[p.kind].drop;
  p.dropped = true;
  if (!g.course) {
    p.flinchUntil = g.t + (CAST[p.kind].ride ? 0.15 : C.flinchSec);
    p.fleeUntil = p.flinchUntil + C.fleeSec;
  }
  return drop || null;
}

function strike(g, p) {
  const b = g.bird, c = CAST[p.kind];
  b.hitIds.push(p.id);
  if (dangerous(p, b.dir)) return hurt(g, p);
  const ambush = c.hazard === 'front' && p.armed;
  const flank = c.hazard === 'guard' && p.guard !== 0;
  b.chain++;
  p.hits++;
  g.swoops++;
  g.bestChain = Math.max(g.bestChain, b.chain);
  const chain = Math.min(b.chain, S.chainCap);
  let pts = S.basePts * Math.min(p.hits, S.repeatCap) * chain * (c.mult ?? 1);
  if (ambush) { pts = Math.min(S.ambushCapPts, pts * S.ambushMult); p.armed = false; g.ambushes++; }
  if (flank) { pts = p.flanked ? pts : S.guardAmbushPts; p.flanked = true; g.ambushes++; }
  const perfect = T.switches.perfect && !b.pulled && b.y - ARC.bottomYM <= H.perfectBandM;
  if (perfect) { pts += S.perfectPts; g.perfects++; }
  const drop = react(g, p, b.dir);
  award(g, pts, p.x, p.top + 0.4, ambush || flank ? 'ambush' : 'hit', { chain: b.chain, repeat: p.hits, perfect });
  emit(g, 'hit', { id: p.id, kind: p.kind, x: p.x, y: p.top, dir: b.dir, chain: b.chain, ambush: ambush || flank, perfect, drop });
  charge(g, B.perHit + B.perChain * (b.chain - 1) + (ambush || flank ? B.perAmbush : 0));
  if (c.hazard === 'guard' && !g.course) {
    if (flank) { p.guard = 0; p.face = -1; }
    else if (!p.guarded && (p.hits >= 2 || g.r() < C.guardChance)) {
      p.guarded = true;
      p.guardFrom = g.t + C.flinchSec;
      p.guardUntil = p.guardFrom + C.guardSec;
      p.guardSide = -b.dir; // turn to face where the bird came from
    }
  }
}

function hurt(g, p) {
  const b = g.bird;
  p.whackAt = g.t;
  if (T.switches.mercy && g.t - b.hurtAt < H.mercySec) return;
  b.hurtAt = g.t;
  b.chain = 0;
  b.vy = Math.max(b.vy, F.hurtKickMps);
  b.pulled = true;
  g.lives--;
  g.cause = p.kind;
  if (!g.charged) g.charge = Math.max(0, g.charge - B.hurtLoss);
  emit(g, 'hurt', { id: p.id, kind: p.kind, x: b.x, y: b.y, dir: b.dir, lives: g.lives });
  if (g.lives > 0) return;
  clearInput(g);
  if (g.mode === 'race') {
    g.groundedUntil = g.t + T.lives.groundedSec;
    emit(g, 'grounded', {});
  } else finish(g);
}

export function finish(g) {
  if (g.over) return;
  g.over = true;
  g.overAt = g.t;
  clearInput(g);
  emit(g, 'over', { score: g.score });
}

function land(g) {
  const b = g.bird;
  if (b.chain >= S.streakMin) award(g, S.streakPts * Math.min(b.chain, S.chainCap), b.x, A.perchYM - 0.8, 'streak', { chain: b.chain });
  if (b.chain === 0 && g.t - b.hurtAt > ARC.fullSec + 0.5 && !b.pulled) { g.misses++; emit(g, 'miss', { misses: g.misses }); }
  else if (b.chain > 0) g.misses = 0;
  emit(g, 'land', { x: b.x, chain: b.chain });
  // Settle on the side we were heading for, unless a very early pull-up left us home.
  b.perch = Math.abs(b.x) < 1.5 ? b.dir : Math.sign(b.x);
  Object.assign(b, { state: 'hover', y: A.perchYM, vx: 0, vy: 0, since: g.t, chain: 0, pulled: false, hitIds: [] });
  b.dir = -b.perch;
  if (g.groundedUntil && g.lives <= 0) return;
  if (T.switches.buffer && g.t - g.bufferAt <= F.bufferSec + 0.05) launch(g);
  g.bufferAt = -9;
}

function flyBird(g, dt) {
  const b = g.bird;
  if (b.state === 'hover') {
    const goal = b.perch * A.perchXM, d = goal - b.x;
    const v = clamp(d * 3, -F.glideMps, F.glideMps);
    b.vx += (v - b.vx) * (1 - Math.exp(-F.glideEasePerSec * dt));
    b.x += b.vx * dt;
    if (Math.abs(goal - b.x) < 0.01) { b.x = goal; b.vx = 0; }
    // While gliding across the middle keep facing the eventual launch way.
    b.dir = -b.perch;
    return;
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt + 0.5 * ARC.liftMps2 * dt * dt;
  b.vy += ARC.liftMps2 * dt;
  if (b.y < 2.6 && !(g.t < g.groundedUntil)) {
    for (const p of g.people) {
      if (b.hitIds.includes(p.id) || !contact(p, b.x, b.y, b.dir)) continue;
      strike(g, p);
      if (g.over || g.t < g.groundedUntil) break;
    }
  }
  if (!g.over && b.y >= A.perchYM && b.vy > 0) land(g);
}

function walk(g, dt) {
  for (const p of g.people) {
    if (g.course) {
      const x = pathX(p, g.t);
      p.v = (p.x - x) / dt;
      p.x = x;
      p.guard = pathGuard(p, g.t);
      p.face = p.guard || -1;
    } else {
      const c = CAST[p.kind];
      if (p.guardFrom && g.t >= p.guardFrom) {
        if (g.t < p.guardUntil) {
          const turns = Math.floor((g.t - p.guardFrom) / C.guardTurnSec);
          if (!p.guard) emit(g, 'guard', { id: p.id, x: p.x });
          p.guard = turns % 2 ? -p.guardSide : p.guardSide;
          p.face = p.guard;
        } else { p.guard = 0; p.guardFrom = 0; p.face = -1; }
      }
      let goal = p.speed;
      if (p.guard || g.t < p.flinchUntil) goal = 0;
      else if (g.t < p.fleeUntil) goal = c.flee;
      p.v += (goal - p.v) * (1 - Math.exp(-(goal < p.v ? 10 : 4) * dt));
      p.x -= p.v * dt;
    }
    if (!p.warned && p.kind === 'cyclist' && p.x - A.viewHalfM < p.speed * C.cyclistWarnSec) {
      p.warned = true;
      if (p.x > A.viewHalfM - 1) emit(g, 'bell', { id: p.id, x: p.x });
    }
  }
  if (g.people.length && g.people.some(p => p.x < A.exitXM - 1)) g.people = g.people.filter(p => p.x >= A.exitXM - 1);
}

function fall(g, dt) {
  const P = T.poop;
  for (const d of g.drops) {
    if (d.landed >= 0) continue;
    d.vy -= P.gravityMps2 * dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    let done = false;
    if (g.cass && !g.cass.pooped && Math.abs(d.x - g.cass.x) < 0.8 && d.y < 2.1) {
      g.cass.pooped = true;
      g.splats++;
      award(g, P.cassowaryPts, d.x, 2.6, 'jackpot');
      emit(g, 'splat', { x: d.x, y: d.y, kind: 'cassowary' });
      done = true;
    }
    if (!done) for (const p of g.people) {
      if (p.pooped || Math.abs(d.x - p.x) > p.half + P.reachXM || d.y > p.top + 0.1) continue;
      const c = CAST[p.kind];
      const pts = c.hazard === 'front' ? (p.armed ? P.hazardPts : P.targetPts) : c.poop ?? P.targetPts;
      p.pooped = true;
      if (c.hazard === 'front') p.armed = false;
      g.splats++;
      const drop = react(g, p, 1);
      award(g, pts, p.x, p.top + 0.5, pts >= 600 ? 'jackpot' : 'bonus');
      emit(g, 'splat', { id: p.id, kind: p.kind, x: p.x, y: p.top, drop });
      done = true;
      break;
    }
    if (done) d.gone = true;
    else if (d.y <= 0.03) { d.y = 0.03; d.landed = g.t; emit(g, 'splat', { x: d.x, y: 0, kind: 'ground' }); }
  }
  if (g.drops.some(d => d.gone || (d.landed >= 0 && g.t - d.landed > P.splatSec)))
    g.drops = g.drops.filter(d => !d.gone && !(d.landed >= 0 && g.t - d.landed > P.splatSec));
}

function stampede(g, dt) {
  const k = g.cass;
  if (!k) return;
  k.x += B.cassowaryMps * dt;
  if (Math.abs(k.x) < A.viewHalfM + 0.5) for (const p of g.people) {
    if (k.ids.includes(p.id) || Math.abs(p.x - k.x) > B.cassowaryReachM + p.half) continue;
    k.ids.push(p.id);
    const bad = threatening(p);
    k.hits++;
    k.kickAt = g.t;
    k.pts += award(g, bad ? B.cassowaryHazardPts : B.cassowaryPts, p.x, p.top + 0.5, 'bonus');
    if (CAST[p.kind].hazard === 'front') p.armed = false;
    p.bowled = true;
    const drop = react(g, p, 1);
    emit(g, 'bowl', { id: p.id, kind: p.kind, x: p.x, y: p.top, drop, bad });
  }
  if (k.x > B.cassowaryEndXM) endStampede(g);
}
function endStampede(g) {
  if (!g.cass) return;
  emit(g, 'stampede', { hits: g.cass.hits, pts: g.cass.pts });
  g.cass = null;
  g.chargeAt = g.t;
}

function beginTransit(g, to) {
  endStampede(g);
  clearInput(g);
  g.transit = { from: g.district, to, at: g.t, dur: g.course ? T.race.transitSec : T.classic.transitSec };
  const b = g.bird;
  if (b.chain >= S.streakMin) award(g, S.streakPts * Math.min(b.chain, S.chainCap), b.x, b.y + 0.6, 'streak', { chain: b.chain });
  Object.assign(b, { state: 'transit', chain: 0, hitIds: [], pulled: false, fromX: b.x, fromY: b.y });
  g.drops = [];
  emit(g, 'transit', { to });
}

function endTransit(g) {
  g.district = g.transit.to;
  g.transit = null;
  g.people = [];
  g.cursor = 0;
  if (!g.course) {
    g.sched = new Schedule(hash(g.seed, g.district), { roster: g.roster, district: g.district, start: g.t, heat: g.district * 0.3, idBase: g.district * 100000 });
    g.sched.cyclistAt = g.t + 8;
    g.sched.enableGrumps(g.t);
  }
  populate(g);
  Object.assign(g.bird, { state: 'hover', x: -A.perchXM, y: A.perchYM, vx: 0, vy: 0, dir: 1, perch: -1, since: g.t });
  emit(g, 'arrive', { district: g.district });
}

export function step(g, dt = STEP) {
  if (g.over) return;
  g.tick++;
  g.t = g.tick * dt;

  if (g.groundedUntil && g.t >= g.groundedUntil) {
    g.groundedUntil = 0;
    g.lives = g.maxLives;
    g.bird.hurtAt = g.t;
    emit(g, 'regroup', {});
  }

  if (g.course) {
    if (g.t >= RACE_SEC) { endStampede(g); finish(g); return; }
    const at = raceAt(g.t);
    if (at.transit && !g.transit) beginTransit(g, at.leg + 1);
    else if (!at.transit && g.transit) endTransit(g);
  } else {
    if (g.limit && g.t >= g.limit) { finish(g); return; }
    if (!g.transit) {
      const next = T.classic.districtPts[g.district + 1];
      if (next !== undefined && g.score >= next && !g.stay) {
        g.dueAt ??= g.t;
        if ((g.bird.state === 'hover' || g.t - g.dueAt > 4) && !g.cass) { g.dueAt = null; beginTransit(g, g.district + 1); }
      }
      if (g.score >= T.classic.grumpFromPts) g.sched.enableGrumps(g.t);
    } else if (g.t - g.transit.at >= g.transit.dur) endTransit(g);
  }

  if (g.transit) {
    const b = g.bird, u = clamp((g.t - g.transit.at) / g.transit.dur);
    const e = u * u * (3 - 2 * u);
    b.x = b.fromX + (-A.perchXM - b.fromX) * e + Math.sin(u * Math.PI) * 5;
    b.y = b.fromY + (A.perchYM - b.fromY) * Math.min(1, u * 3) + Math.sin(u * Math.PI) * 1.2;
    b.vx = 12; b.vy = 0; b.dir = 1;
    if (!g.course) walk(g, dt);
    return;
  }

  if (!g.charged && g.charge > 0 && g.t - g.chargeAt > B.decayDelaySec) g.charge = Math.max(0, g.charge - B.decayPerSec * dt);
  populate(g);
  walk(g, dt);
  flyBird(g, dt);
  if (g.over) return;
  fall(g, dt);
  stampede(g, dt);
}

// Jump a fresh race forward, e.g. when dropping into a round in progress.
export function skipTo(g, t) {
  if (t <= g.t) return;
  g.tick = Math.floor(t / STEP);
  g.t = g.tick * STEP;
  if (g.t >= RACE_SEC) { finish(g); return; }
  const at = raceAt(g.t);
  g.district = at.leg;
  g.people = []; g.cursor = 0; g.transit = null; g.drops = []; g.cass = null;
  populate(g);
  for (const p of g.people) { p.guard = pathGuard(p, g.t); p.face = p.guard || -1; p.warned = p.x < A.viewHalfM; }
  Object.assign(g.bird, { state: 'hover', x: -A.perchXM, y: A.perchYM, vx: 0, vy: 0, dir: 1, perch: -1, since: g.t, chain: 0, hitIds: [] });
  if (at.transit) { beginTransit(g, at.leg + 1); g.transit.at = legStart(at.leg) + T.race.legSec; }
  g.events.length = 0;
}
