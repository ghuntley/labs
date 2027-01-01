// A whole race: the local racer, computer rivals, remote rivals and the
// things they contest. Online, `referee` forwards claims to the hub.
import { T } from './tuning.js';
import { CUP } from './cup.js';
import { buildCourse } from './course.js';
import { createRunner, step, grantGold, award, shove, teamBonus, placeAt } from './sim.js';
import { createBrain, drive } from './bots.js';
import { BOTS, SKINS } from './content.js';
import { rng, hash, clamp } from './rng.js';

export function createRace({ seed, skin = 0, bots = T.bots, assist = 0, auto = null, countdown = T.countdownSec, name = 'You' }) {
  const course = buildCourse(seed);
  const me = createRunner(course, { id: 'me', name, skin, x: 0, assist });
  const race = {
    seed, course, me, t: -countdown, runners: [me], brains: new Map(), peers: [], events: [],
    crowns: CUP.crowns.map(() => null), boss: { hp: CUP.bossMin, max: CUP.bossMin, by: null },
    order: [], over: false, endAt: CUP.raceMs / 1000, referee: null, pendingGold: new Set(), bossPaid: false,
    started: false, acc: 0, shoves: new Set(), paid: new Set(), late: false,
  };
  if (auto) race.brains.set(me, createBrain(me, { ...auto, seed: hash(seed, 1) }));
  const rand = rng(hash(seed, 31));
  // Always one ace, one ditherer; the rest vary.
  const pool = [BOTS[0], BOTS[3], ...rand.shuffle([BOTS[1], BOTS[2], BOTS[4], BOTS[5], BOTS[6]])];
  const spots = [-2.6, 2.6, -4.8, 4.8, -1.3, 1.6, 3.5];
  for (let i = 0; i < bots; i++) {
    const b = pool[i % pool.length];
    const r = createRunner(course, { id: `b${i}`, name: b.name, skin: (skin + 1 + i) % SKINS.length, bot: true, x: spots[i % spots.length], s: 0 });
    r.row = i;
    r.pace = 0.9 + b.skill * 0.1;
    r.basePace = r.pace;
    race.runners.push(r);
    race.brains.set(r, createBrain(r, { skill: b.skill, dither: b.dither, seed: hash(seed, 100 + i) }));
  }
  return race;
}

export const bossLeft = race => race.boss.hp / race.boss.max;

// Keep the field a sensible size as people come and go.
export function setBotCount(race, n) {
  let i = 0;
  for (const r of race.runners) if (r.bot) r.benched = i++ >= n;
}
export const field = race => [...race.runners.filter(r => !r.benched), ...race.peers];

export function advance(race, dt) {
  race.acc = Math.min(race.acc + dt, 0.5);
  while (race.acc >= T.stepSec - 1e-9) { race.acc -= T.stepSec; tick(race, T.stepSec); }
}

// Run `draw` with racers placed between the last two steps, so fast displays
// and slow motion stay smooth.
export function between(race, alpha, draw) {
  const kept = [];
  for (const r of race.runners) {
    if (r.ps === undefined || r.benched || Math.abs(r.s - r.ps) > 6) continue;
    kept.push([r, r.s, r.x, r.y]);
    r.s = r.ps + (r.s - r.ps) * alpha; r.x = r.px + (r.x - r.px) * alpha; r.y = r.py + (r.y - r.py) * alpha;
  }
  try { return draw(); } finally { for (const [r, s, x, y] of kept) { r.s = s; r.x = x; r.y = y; } }
}

export function tick(race, dt) {
  for (const r of race.runners) { r.ps = r.s; r.px = r.x; r.py = r.y; }
  const before = race.t;
  race.t += dt;
  if (race.t < 0) {
    if (Math.ceil(-before) !== Math.ceil(-race.t)) race.events.push({ type: 'count', n: Math.ceil(-race.t) });
    return;
  }
  if (!race.started) { race.started = true; race.events.push({ type: 'go' }); for (const r of race.runners) r.v = 8; }
  for (const r of race.runners) {
    if (r.benched) continue;
    const b = race.brains.get(r);
    if (r.bot) band(race, r);
    r.draft = !r.finished && drafting(race, r);
    if (b) drive(b, dt);
    step(r, dt, race.t);
  }
  for (const r of race.runners) {
    if (!r.events.length) continue;
    const evs = r.events; r.events = [];
    for (const e of evs) { handle(race, e); race.events.push(e); }
    for (const e of r.events) race.events.push(e);
    r.events = [];
  }
  interact(race);
  for (const r of race.runners) if (r.events.length) { race.events.push(...r.events); r.events = []; }
  if (!race.over && !race.referee && race.t >= race.endAt) race.over = true;
  if (!race.over && !race.referee && race.me.finished) race.over = true;
}

function band(race, r) {
  if (!T.feel.rubberBand || race.referee) { r.pace = r.basePace; return; }
  const gap = clamp((race.me.s - r.s) / 250, -1, 1);
  r.pace = r.basePace * (1 + gap * T.rubberBandRatio * (race.t > CUP.raceMs / 1000 - 30 ? 0 : 1));
}

function drafting(race, r) {
  if (r.state !== 'run') return false;
  if (r.bot) return false;
  for (const o of field(race)) {
    if (o !== r && o.s - r.s > 3 && o.s - r.s < T.draftRangeM && Math.abs(o.x - r.x) < 1.3) return true;
  }
  return false;
}

function handle(race, e) {
  const r = e.r;
  switch (e.type) {
    case 'goldTry': {
      const i = e.thing.i;
      if (race.crowns[i]) break;
      if (race.referee) { if (r === race.me) { race.pendingGold.add(i); race.referee.claim(i); } }
      else { race.crowns[i] = r.id; if (r === race.me) race.paid.add(i); grantGold(r, e.thing); race.events.push({ type: 'crown', i, by: r }); }
      break;
    }
    case 'bossHit':
      // Offline only the player's own hits count, so the fight is theirs.
      if (!race.referee && r === race.me && race.boss.hp > 0) {
        race.boss.hp = Math.max(0, race.boss.hp - e.n);
        if (!race.boss.hp) { race.boss.by = r.id; payBoss(race); }
      }
      break;
    case 'finish': {
      race.order.push(r.id);
      r.place = race.referee ? field(race).filter(o => o !== r && o.finished).length + 1 : race.order.filter(id => !race.runners.find(q => q.id === id)?.benched).length;
      r.finishPts = award(r, 'finish', T.finishPts[Math.min(r.place, T.finishPts.length) - 1], false);
      if (!race.referee && race.order.length === 1) race.endAt = Math.min(race.endAt, race.t + CUP.soloGraceMs / 1000);
      break;
    }
    case 'send': case 'chain':
      if (r === race.me && (e.type === 'chain' || e.grade === 'fearless' || e.grade === 'sent')) {
        const mate = field(race).find(o => o !== r && Math.abs(o.s - r.s) < T.trainRangeM && race.t - (o.sentAt ?? -9) < T.trainWindowSec);
        if (mate && race.t - (race.trainAt ?? -9) > 6) { race.trainAt = race.t; teamBonus(r, 'train'); r.events[r.events.length - 1].mate = mate; }
      }
      if (e.grade !== 'late') r.sentAt = race.t;
      break;
  }
}

export function payBoss(race) {
  if (race.bossPaid) return;
  race.bossPaid = true;
  if (race.me.finished && race.referee) { race.events.push({ type: 'bossDown', r: race.me, pts: 0 }); return; }
  const pts = race.me.stats.boss > 0 || !race.referee ? award(race.me, 'team', T.pts.boss, false) : 0;
  race.me.beatBoss = race.me.stats.boss > 0;
  race.events.push({ type: 'bossDown', r: race.me, pts });
}

function interact(race) {
  const me = race.me;
  if (me.finished) return;
  for (const o of field(race)) {
    if (o === me) continue;
    const close = Math.abs(o.s - me.s) < T.shoveRangeM + 1 && Math.abs(o.x - me.x) < 3.5;
    if (!close) continue;
    const stalled = o.remote ? o.pose === 'stall' : o.state === 'stall' && o.stall.counted;
    if (stalled && me.state !== 'stall' && me.v > 10) {
      const key = `${o.id}:${Math.round(o.s / 10)}`;
      if (race.shoves.has(key)) continue;
      race.shoves.add(key);
      if (!o.remote) shove(o);
      teamBonus(me, 'shove');
      me.events[me.events.length - 1].mate = o;
    } else if (me.state === 'stall' && me.stall.counted && me.st > 0.5 && o.remote && o.v > 10) {
      shove(me);
    }
  }
}

// Hub says who owns each crown.
export function syncCrowns(race, owners, mine) {
  owners.forEach((id, i) => {
    if (!id || race.crowns[i]) return;
    const t = race.course.crowns.find(c => c.i === i);
    if (id === mine) { race.crowns[i] = 'me'; if (t && !race.paid.has(i)) { race.paid.add(i); grantGold(race.me, t); race.events.push({ type: 'crown', i, by: race.me }); } }
    else { race.crowns[i] = `p${id}`; race.events.push({ type: 'crown', i, by: race.peers.find(p => p.seat === id) ?? null }); }
    race.pendingGold.delete(i);
  });
  if (race.me.events.length) { race.events.push(...race.me.events); race.me.events = []; }
}

export function standings(race) {
  return field(race).map(r => ({ r, id: r.id, name: r.name, score: r.score, s: r.s, me: r === race.me, done: !!r.finished, remote: !!r.remote, bot: !!r.bot }))
    .sort((a, b) => b.score - a.score || b.s - a.s);
}

export function syncBoss(race, boss) {
  race.boss.hp = boss.hp; race.boss.max = boss.max || CUP.bossMin; race.boss.by = boss.by;
  if (boss.max && boss.hp <= 0) payBoss(race);
}

export function attach(race, referee) {
  race.referee = referee;
  race.crowns = race.crowns.map(() => null);
  for (const r of race.runners) if (r.bot) race.brains.get(r).noGold = true;
}

// The hub went away: carry on locally from the same state.
export function detach(race) {
  if (!race.referee) return;
  race.referee = null; race.peers = []; race.pendingGold.clear();
  for (const b of race.brains.values()) b.noGold = false;
  setBotCount(race, T.bots);
  // Bring benched rivals back alongside.
  for (const r of race.runners) if (r.bot && r.s < race.me.s - 200 && !r.finished) placeAt(r, Math.max(0, race.me.s - 30 - r.row * 12));
  if (race.boss.hp > 0) { const k = race.boss.hp / race.boss.max; race.boss.max = CUP.bossMin; race.boss.hp = Math.max(1, Math.round(k * CUP.bossMin)); }
  race.endAt = Math.max(race.endAt, Math.min(CUP.raceMs / 1000 + 30, race.t + 20));
}

// Jump the whole race forward, e.g. when joining late.
export function skipTo(race, t, s) {
  race.t = Math.max(race.t, t);
  race.started = true;
  for (const r of race.runners) {
    const b = race.brains.get(r);
    placeAt(r, r === race.me ? s : s + (b.rand() - 0.5) * 50);
    if (r.bot) { r.score = Math.round((r.s * 14 * b.skill) / 5) * 5; r.parts.sends = r.score; }
  }
}

export function summary(race) {
  const me = race.me, table = standings(race);
  return {
    ...me.stats, score: me.score, finished: me.finished, place: table.findIndex(e => e.me) + 1, of: table.length,
    arrival: me.place, time: me.finished ? me.finishAt : race.t, boss: !!me.beatBoss, parts: { ...me.parts }, table, perks: [...me.perks],
    dist: Math.min(me.s, race.course.length),
  };
}
