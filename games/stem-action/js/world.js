// Authoritative arena simulation: waves, foes, cores, science and score.
// Runs locally for solo play and on the hub for squads. Players move and
// take damage on their own machines; this file owns everything shared.
import { T, F } from './tuning.js';
import { rng, makeFor, judge, TOPIC_IDS, SOLVE, bestMove, isPrime, FACTOR } from './math.js';
import { ARENAS, collide, blocked, inside, padAt, onPad, network, trace, pathDist } from './arena.js';
import { FOES, FOE_IDS, SHELL, WORLDS, STAGES, PROGRAMS, progIndex } from './content.js';

export const OP = { HIT: 0, FIRE: 1, SURGE: 2, PUSH: 3, HACK: 4, CLAIM: 5, ZAP: 6 };
// foe states
export const ST = { SPAWN: 0, MOVE: 1, WIND: 2, ACT: 3, STUN: 4, REST: 5, RECOVER: 6 };
export const ACTS = ['none', 'shoot', 'slam', 'charge', 'lob', 'ring', 'summon', 'sweep', 'lunge', 'chase'];
const A = Object.fromEntries(ACTS.map((a, i) => [a, i]));
export const PH = { INTRO: 0, FIGHT: 1, CLEAR: 2, DONE: 3, FAIL: 4 };
// hazard zone kinds
export const ZK = { CIRCLE: 0, LINE: 1 };

const WIND = { shoot: 0.55, slam: 0.85, charge: 0.8, lob: 0.5, ring: 0.9, summon: 0.8, sweep: 1.0, lunge: 0.38 };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function createWorld({ seed = 1, stage = 0, squad = false, quick = false, god = false } = {}) {
  const w = {
    seed: seed >>> 0, R: rng(seed), t: 0, squad, quick, god,
    stage: 0, loop: 0, wave: 0, phase: PH.INTRO, phaseT: 0, stageT: 0,
    players: new Map(), foes: [], shots: [], zones: [], relays: [], closed: 0,
    meter: 0, eureka: 0, events: [], evn: 0, nid: 1, fresh: true,
    queueF: [], queueC: [], spawnT: 0, coreT: 0, waveLeft: 0, total: 0, stats: { solved: 0, misses: 0, perfect: 0 },
    bossId: 0, cleared: 0,
  };
  loadStage(w, stage);
  return w;
}

export const stageDef = w => STAGES[w.stage];
export const worldDef = w => WORLDS[STAGES[w.stage].world];
export const arenaOf = w => ARENAS[worldDef(w).id];

function emit(w, type, d = {}) {
  d.type = type; d.n = ++w.evn; d.t = w.t;
  w.events.push(d);
  if (w.events.length > 80) w.events.splice(0, w.events.length - 80);
}

// ---------------------------------------------------------------- players
export function addPlayer(w, id, extra = {}) {
  let p = w.players.get(id);
  if (p) return p;
  const k = w.players.size;
  p = { id, x: [0, 2.5, -2.5, 5, -5][k % 5], z: 6, face: -Math.PI / 2, hp: T.maxHp, down: false, rev: 0, score: 0, streak: 0, best: 0,
    solves: 0, perfect: 0, misses: 0, kos: 0, sci: 0, tags: 0, revives: 0, budget: 400, surgeAt: -9, fireAt: -9, bot: false, ...extra };
  w.players.set(id, p);
  return p;
}
export function removePlayer(w, id) { w.players.delete(id); }
const humans = w => { let n = 0; for (const p of w.players.values()) if (!p.bot) n++; return n; };
const mult = p => Math.min(T.maxMult, 1 + Math.floor(p.streak / T.streakPerMult));
export const multiplier = mult;
function award(w, p, pts) {
  if (!p) return 0;
  const v = Math.round((pts * mult(p) * (w.eureka > 0 ? 2 : 1)) / 5) * 5;
  p.score = Math.min(T.maxScore, p.score + v);
  return v;
}
function charge(w, n) {
  if (w.eureka > 0) return;
  w.meter = Math.min(T.eurekaMax, w.meter + n);
  if (w.meter >= T.eurekaMax) { w.meter = 0; w.eureka = T.eurekaSec; emit(w, 'eureka'); }
}

// ---------------------------------------------------------------- stages
export function loadStage(w, i) {
  w.stage = clamp(i | 0, 0, STAGES.length - 1);
  w.wave = 0; w.foes = []; w.shots = []; w.zones = []; w.closed = 0; w.bossId = 0; w.queueF = []; w.queueC = [];
  w.phase = PH.INTRO; w.phaseT = w.quick ? 0.6 : T.introSec; w.stageT = 0; w.total = 0;
  w.stats = { solved: 0, misses: 0, perfect: 0 };
  const def = stageDef(w), a = arenaOf(w);
  w.relays = a.relays.slice(0, def.relays || 0).map(([x, z], j) => ({ id: j, x, z, v: 0, done: false }));
  for (const p of w.players.values()) { p.down = false; p.rev = 0; p.hp = T.maxHp; p.up = p.dn || 0; }
  emit(w, 'stage', { stage: w.stage });
}

// Rejoin mid-stage after a dropped connection.
export function skipToWave(w, wave) { w.wave = clamp(wave | 0, 0, waveCount(w) - 1); w.phase = PH.INTRO; w.phaseT = 1; }
export function holdBreath(w) { if (w.phase === PH.CLEAR) w.phaseT = Math.max(w.phaseT, 1.2); }

function startWave(w) {
  const def = stageDef(w), R = w.R;
  w.phase = PH.FIGHT; w.shots = []; w.zones = [];
  const n = Math.max(1, humans(w));
  if (w.wave >= def.waves.length) { spawnBoss(w); w.queueF = []; w.queueC = []; emit(w, 'boss', { id: w.bossId }); return; }
  const wv = def.waves[w.wave];
  const scale = (1 + 0.5 * (n - 1)) * (w.quick ? 0.34 : T.fodderScale) * (1 + 0.15 * w.loop);
  w.queueF = [];
  for (const [type, c] of Object.entries(wv.fodder)) for (let i = 0; i < Math.max(1, Math.round(c * scale)); i++) w.queueF.push(type);
  R.shuffle(w.queueF);
  let cores = wv.cores.slice();
  if (w.quick) cores = [cores[cores.length - 1], cores[0]].slice(0, w.wave ? 1 : 2);
  else if (!wv.calm) cores.push(...wv.cores.filter(c => !c.body).slice(0, T.extraCores));
  if (!w.quick) for (let i = 1; i < n; i++) cores.push(...wv.cores.filter((c, j) => !c.body && j % 2 === i % 2));
  w.queueC = cores.map(c => ({ ...c }));
  w.total = w.queueF.length + w.queueC.length;
  w.spawnT = 0.3; w.coreT = w.wave === 0 && !w.quick ? 1.5 : 0.6;
  w.calm = !!wv.calm;
  emit(w, 'wave', { wave: w.wave, of: def.waves.length + (def.boss ? 1 : 0) });
}
export const waveCount = w => stageDef(w).waves.length + (stageDef(w).boss ? 1 : 0);

function freeSpot(w, r, minD = 7, near) {
  const a = arenaOf(w);
  let best = null, bd = -1;
  for (let i = 0; i < 40; i++) {
    const x = near ? near[0] + (w.R() - 0.5) * 8 : (w.R() * 2 - 1) * (T.arenaHalfW - 2);
    const z = near ? near[1] + (w.R() - 0.5) * 8 : (w.R() * 2 - 1) * (T.arenaHalfD - 2);
    if (blocked(a, x, z, r + 0.4)) continue;
    let d = 99;
    for (const p of w.players.values()) d = Math.min(d, Math.hypot(p.x - x, p.z - z));
    for (const f of w.foes) if (Math.hypot(f.x - x, f.z - z) < f.r + r + 0.5) d -= 3;
    if (d >= minD && (near || i > 6 || w.R() < 0.3)) return [x, z];
    if (d > bd) { bd = d; best = [x, z]; }
  }
  return best || [0, -6];
}

function material(w, type) {
  const sci = worldDef(w).sci, r = w.R();
  if (sci === 'magnet') return r < 0.42 ? SHELL.N : r < 0.84 ? SHELL.S : w.stage % 3 ? SHELL.iron : SHELL.N;
  if (sci === 'circuit') return (type === 'charger' || type === 'mortar') && r < 0.6 ? SHELL.none : r < 0.85 ? SHELL.volt : SHELL.none; // none = rubber coated
  if (sci === 'thermal') return r < 0.5 ? SHELL.ice : SHELL.water;
  return SHELL.gloom;
}
function shellFor(w, s) {
  if (!s) return 0;
  if (s === 'mag') return w.R() < 0.5 ? SHELL.N : SHELL.S;
  if (s === 'thermo') return w.R() < 0.5 ? SHELL.ice : SHELL.water;
  return SHELL[s];
}

export function spawnFoe(w, type, x, z, o = {}) {
  const d = FOES[type];
  const hpK = 1 + 0.12 * STAGES[w.stage].world + 0.25 * w.loop;
  const f = {
    id: w.nid++, type, x, z, kx: 0, kz: 0, face: Math.PI / 2, r: d.r, hp: Math.round(d.hp * hpK), maxHp: Math.round(d.hp * hpK),
    st: ST.SPAWN, stT: o.now ? 0.01 : T.spawnTellSec, act: 0, tx: x, tz: z, cd: T.firstShotDelaySec + w.R() * 1.5,
    core: null, shell: 0, mat: 0, prog: -1, pc: 0, lc: [], line: 0, waitT: 0, armor: false, harm: false,
    pushBy: 0, hitBy: [], fails: 0, orbit: w.R() < 0.5 ? 1 : -1, born: w.t, ...o.f,
  };
  if (w.nid > 9999) w.nid = 1;
  if (!o.f?.core) f.mat = o.mat ?? material(w, type);
  w.foes.push(f);
  return f;
}

const GUARD_PROGS = [['sentry', 'slammer'], ['twin', 'slammer', 'lobber'], ['twin', 'lobber', 'slammer'], ['twin', 'lobber', 'slammer']];
export function spawnCore(w, spec, at) {
  const body = spec.body || 'guard', wd = STAGES[w.stage].world, a = arenaOf(w);
  let pos = at;
  if (!pos && body === 'vault') {
    const free = (a.vaults || []).filter(v => !w.foes.some(f => f.type === 'vault' && Math.hypot(f.x - v[0], f.z - v[1]) < 2));
    pos = free.length ? w.R.pick(free) : null;
  }
  const type = body === 'vault' && !pos ? 'guard' : body;
  if (!pos) pos = freeSpot(w, FOES[type].r, 8);
  const prog = progIndex(spec.prog || (type === 'vault' ? 'vault' : w.calm && w.stage % 3 === 0 ? 'sentry' : w.R.pick(GUARD_PROGS[wd])));
  const core = makeFor(spec.topic, w.R);
  return spawnFoe(w, type, pos[0], pos[1], { f: { core, shell: shellFor(w, spec.shell), prog, armor: PROGRAMS[prog].rests, waitT: 1 + w.R(), hp: 1, maxHp: 1 } });
}

function spawnBoss(w) {
  const b = worldDef(w).boss, n = Math.max(1, humans(w));
  const layers = w.quick ? 1 : b.topics.length + (n - 1);
  const [bx, bz] = arenaOf(w).bossAt || [0, -6];
  const f = spawnFoe(w, 'boss', bx, bz, { f: { core: makeFor(b.topics[0], w.R), shell: SHELL[b.shells[0]], prog: progIndex(b.progs[0]), armor: !w.quick, waitT: 1.2, hp: layers, maxHp: layers, layer: 0 } });
  w.bossId = f.id; w.total = layers; w.calm = false;
  if (!w.quick) for (let k = 0; k < 4; k++) { const q = freeSpot(w, 0.6, 6); spawnFoe(w, 'mite', q[0], q[1]); }
}

// ---------------------------------------------------------------- commands
export function command(w, pid, c) {
  const p = w.players.get(pid);
  if (!p || !c) return false;
  const [op, a, b, d, e] = c;
  if (op === OP.CLAIM) {
    if (w.fresh && humans(w) <= 1 && STAGES[a]) { w.fresh = false; if (a !== w.stage) loadStage(w, a); if (b > 0) skipToWave(w, b); }
    return true;
  }
  w.fresh = false;
  if (p.down || w.phase === PH.DONE || w.phase === PH.FAIL) return false;
  switch (op) {
    case OP.HIT: case OP.ZAP: {
      const f = foe(w, a); if (!f || f.st === ST.SPAWN) return false;
      let dmg = clamp(b, 0, 60);
      if (w.squad && !p.bot) { dmg = Math.min(dmg, p.budget); p.budget -= dmg; }
      if (dmg <= 0) return false;
      if (f.core) return false;
      return damage(w, f, dmg, p, op === OP.ZAP ? 'zap' : 'drone');
    }
    case OP.FIRE: return fire(w, p, foe(w, a), b, d);
    case OP.SURGE: return surge(w, p, a, b, d, e);
    case OP.PUSH: {
      const g = arenaOf(w).gaps[a];
      if (!g || w.closed & (1 << a) || Math.hypot(g.x - p.x, g.z - p.z) > 5) return false;
      w.closed |= 1 << a; award(w, p, T.scoreScience); charge(w, 4);
      emit(w, 'bridge', { gap: a, by: pid });
      return true;
    }
    case OP.HACK: {
      let amt = clamp(b, 0, 40);
      if (w.squad && !p.bot) { amt = Math.min(amt, p.hackB ?? 80); p.hackB = (p.hackB ?? 80) - amt; if (amt <= 0) return false; }
      if (d === 1) { // firewall on a foe
        const f = foe(w, a); if (!f || f.shell !== SHELL.firewall) return false;
        f.hackv = (f.hackv || 0) + amt;
        if (f.hackv >= 60) { strip(w, f, p, 'hack'); }
        return true;
      }
      const r = w.relays[a]; if (!r || r.done || w.phase === PH.INTRO) return false;
      r.v = Math.min(100, r.v + amt);
      if (r.v >= 100) {
        r.done = true; const pts = award(w, p, T.scoreRelay); charge(w, 25);
        emit(w, 'relay', { id: r.id, by: pid, pts, x: r.x, z: r.z });
        // a freed relay discharges, clearing nearby pests and opening shells
        for (const f of w.foes.slice()) if (dist(f, r) < 9 && f.st !== ST.SPAWN) {
          if (!f.core) damage(w, f, 60, p, 'relay'); else if (f.shell && f.type !== 'boss') strip(w, f, p, 'relay');
        }
      }
      return true;
    }
  }
  return false;
}
export const foe = (w, id) => w.foes.find(f => f.id === id);

function damage(w, f, dmg, p, src) {
  if (f.dead) return false;
  f.hp -= dmg;
  if (f.hp > 0) return true;
  kill(w, f, p, src);
  return true;
}
function kill(w, f, p, src) {
  f.dead = true;
  w.foes.splice(w.foes.indexOf(f), 1);
  let pts = 0;
  if (p && !f.core) { p.kos++; pts = award(w, p, T.scoreFoe); }
  emit(w, 'kill', { id: f.id, k: FOE_IDS.indexOf(f.type), x: f.x, z: f.z, by: p ? p.id : 0, src, pts, mat: f.mat });
}

function strip(w, f, p, how) {
  const was = f.shell;
  f.shell = 0; f.hackv = 0;
  if (f.type !== 'boss') { f.st = ST.STUN; f.stT = 1.0; f.harm = false; f.act = 0; f.zone = null; }
  f.rested = 0;
  let pts = 0;
  if (p) { p.sci++; pts = award(w, p, T.scoreScience); charge(w, T.eurekaPerScience); if (!f.hitBy.includes(p.id)) f.hitBy.push(p.id); }
  emit(w, 'strip', { id: f.id, shell: was, how, by: p ? p.id : 0, x: f.x, z: f.z, pts });
}

export const isOpen = f => !!f.core && !f.shell && !f.armor && f.st !== ST.SPAWN;

function fire(w, p, f, idx, seen) {
  if (!f || !f.core || !(idx >= 0 && idx < f.core.o.length)) return false;
  if (w.squad && !p.bot) { if (w.t - p.fireAt < 0.12) return false; p.fireAt = w.t; }
  const c = f.core;
  if (seen !== undefined && seen !== c.v) return false; // someone else changed it first
  if (!isOpen(f)) { emit(w, 'blocked', { id: f.id, by: p.id, why: f.shell ? 'shell' : 'armor' }); return false; }
  const r = c.o[idx], j = judge(c, r), before = c.v;
  const ev = { id: f.id, by: p.id, r, idx, k: c.k, from: before, x: f.x, z: f.z, work: j.work || '', why: j.why || '', topic: c.t };
  if (f.type === 'boss') ev.boss = 1;
  if (j.out === 'miss') {
    p.streak = 0; p.misses++; w.stats.misses++; f.fails++;
    if (c.k === SOLVE && f.fails % 2 === 0) { f.core = makeFor(TOPIC_IDS[c.t], w.R); ev.reroll = 1; }
    emit(w, 'miss', ev); return true;
  }
  if (j.out === 'bust') {
    p.streak = 0; p.misses++; w.stats.misses++; f.fails++;
    c.v = c.v0; if (f.fails >= T.hintAfterFails && c.p0 < c.par + 2) c.p0++; // a visible spare charge after repeated trouble
    c.p = c.p0; c.used = 0;
    emit(w, 'bust', ev); return true;
  }
  if (!f.hitBy.includes(p.id)) f.hitBy.push(p.id);
  c.used = (c.used || 0) + 1;
  if (j.out === 'step') {
    c.v = j.v; c.p--;
    ev.pts = award(w, p, T.scoreStep); ev.to = j.v;
    if (c.k === FACTOR && isPrime(j.v)) ev.prime = 1;
    if (f.type !== 'boss' && f.st === ST.MOVE) { f.st = ST.STUN; f.stT = T.solveStaggerSec; }
    emit(w, 'step', ev); return true;
  }
  // solved
  const perfect = c.used <= c.par;
  p.solves++; p.streak++; p.best = Math.max(p.best, p.streak); w.stats.solved++;
  if (perfect) { p.perfect++; w.stats.perfect++; }
  ev.perfect = perfect ? 1 : 0; ev.streak = p.streak;
  ev.pts = award(w, p, T.scoreSolve * (c.par > 1 ? 1 + 0.5 * (c.par - 1) : 1) + (perfect && c.par > 1 ? T.scorePerfect : 0));
  const mates = f.hitBy.filter(id => id !== p.id && w.players.has(id));
  if (mates.length) {
    ev.tag = 1; p.tags++; ev.pts += award(w, p, T.scoreTag);
    for (const id of mates) { const m = w.players.get(id); m.tags++; award(w, m, T.scoreTag); }
    charge(w, 6);
  }
  charge(w, T.eurekaPerSolve + (c.par - 1) * 4);
  c.v = j.v;
  emit(w, 'solve', ev);
  // the burst clears pests around the core
  for (const o of w.foes.slice()) if (!o.core && o.st !== ST.SPAWN && dist(o, f) < 4.5) damage(w, o, 40, p, 'burst');
  if (f.type === 'boss') { bossLayer(w, f, p); return true; }
  kill(w, f, p, 'solve');
  return true;
}

function bossLayer(w, f, p) {
  const b = worldDef(w).boss;
  f.hp--; f.layer++; f.hitBy = []; f.fails = 0;
  if (f.hp <= 0) {
    for (const q of w.players.values()) award(w, q, q === p ? T.scoreBoss : T.scoreBoss / 2);
    for (const o of w.foes.slice()) if (o !== f) kill(w, o, null, 'burst');
    w.shots = []; w.zones = [];
    kill(w, f, p, 'boss'); w.bossId = 0;
    return;
  }
  const i = f.layer;
  f.core = makeFor(b.topics[i % b.topics.length], w.R);
  f.shell = SHELL[b.shells[i % b.shells.length]];
  const half = f.hp <= f.maxHp / 2;
  if (half && f.prog !== progIndex(b.progs[1])) { f.prog = progIndex(b.progs[1]); emit(w, 'phase2', { id: f.id }); }
  if (!w.quick) for (let k = 0; k < 4; k++) { if (w.foes.length > 8) break; const q = freeSpot(w, 0.6, 5); spawnFoe(w, k === 3 && w.stage > 2 ? 'spitter' : 'mite', q[0], q[1]); }
  f.pc = 0; f.lc = []; f.armor = true; f.st = ST.STUN; f.stT = 1.6; f.harm = false; f.act = 0; f.waitT = 0.5; f.line = 0;
  w.zones = w.zones.filter(z => z.owner !== f.id);
}

// ---------------------------------------------------------------- science
function surge(w, p, mode, x, z, ang) {
  const def = worldDef(w);
  if (!def.modes.some(m => m.id === mode)) return false;
  if (w.squad && !p.bot) {
    if (w.t - p.surgeAt < T.surgeCooldownSec * 0.4) return false;
    if (Math.hypot(x - p.x, z - p.z) > 6) { x = p.x; z = p.z; }
  }
  p.surgeAt = w.t;
  const a = arenaOf(w), live = w.foes.filter(f => f.st !== ST.SPAWN);
  const ev = { by: p.id, mode, x, z, sci: def.sci, hits: [] };
  let sci = 0;
  const hurt = (f, dmg) => { ev.hits.push(f.id); sci++; damage(w, f, dmg * (w.eureka > 0 ? 1.5 : 1), p, 'sci'); };
  const near = (f, R = T.surgeRadius) => Math.hypot(f.x - x, f.z - z) < R + f.r;

  if (def.sci === 'magnet') {
    for (const f of live) {
      if (!near(f)) continue;
      const pole = f.core ? f.shell : f.mat;
      if (pole !== SHELL.N && pole !== SHELL.S && pole !== SHELL.iron) continue;
      let dx = f.x - x, dz = f.z - z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
      const same = pole === mode;
      if (f.core) {
        if (!same) { strip(w, f, p, pole === SHELL.iron ? 'iron' : 'attract'); ev.hits.push(f.id); if (f.type !== 'boss') knock(f, -dx, -dz, Math.min(10, d * 2.5), p); }
        else { if (f.type !== 'boss') { knock(f, dx, dz, T.magnetPush * 0.8, p); stun(f, 0.9); } ev.hits.push(f.id); emit(w, 'repel', { id: f.id, by: p.id }); }
      } else if (same) { knock(f, dx, dz, T.magnetPush / Math.sqrt(FOES[f.type].mass), p); stun(f, 0.8); hurt(f, 6); }
      else { knock(f, -dx, -dz, Math.min(T.magnetPull, Math.max(0, d - 2.2) * T.knockDecay), p); f.pulled = true; stun(f, T.catchStunSec); ev.hits.push(f.id); }
    }
  } else if (def.sci === 'circuit') {
    const pad = padAt(a, x, z, 0.3), net = network(a, pad, w.closed);
    ev.net = net;
    for (const f of live) {
      const onNet = net.some(i => onPad(a.pads[i], f.x, f.z, f.r * 0.8));
      const close = near(f, T.zapReachM);
      // bosses carry their charge in the casing and can be reached from any pad or up close
      if (f.type === 'boss') { if (f.shell === SHELL.volt && (onNet || close || (net.length && near(f, 9)))) { strip(w, f, p, 'shock'); ev.hits.push(f.id); } continue; }
      if (!onNet && !close) continue;
      if (f.core) { if (f.shell === SHELL.volt) { strip(w, f, p, 'shock'); ev.hits.push(f.id); } }
      else if (f.mat === SHELL.volt) { stun(f, T.shockStunSec); hurt(f, T.shockDamage * (onNet ? 1 : 0.6)); }
      else if (onNet) (ev.insul ||= []).push(f.id);
    }
  } else if (def.sci === 'thermal') {
    const target = mode === 1 ? SHELL.ice : SHELL.water;
    for (const f of live) {
      if (!near(f)) continue;
      if (f.core) { if (f.shell === target) { strip(w, f, p, mode === 1 ? 'melt' : 'freeze'); ev.hits.push(f.id); } }
      else if (f.mat === target) { stun(f, mode === 1 ? 0.5 : 1.4); hurt(f, T.thermalDamage); }
    }
  } else {
    const pts = trace(a, x, z, ang);
    ev.path = pts.map(q => [+q[0].toFixed(2), +q[1].toFixed(2)]);
    for (const f of live) {
      const reach = T.beamWidth + f.r;
      if (f.type === 'vault') { if (f.shell && pathDist(pts, f.x, f.z, 1) < reach) { strip(w, f, p, 'reflect'); ev.hits.push(f.id); } continue; }
      if (pathDist(pts, f.x, f.z) >= reach) continue;
      if (f.core) { if (f.shell === SHELL.gloom) { strip(w, f, p, pathDist(pts.slice(0, 2), f.x, f.z) < reach ? 'light' : 'reflect'); ev.hits.push(f.id); } }
      else { stun(f, 0.5); hurt(f, T.beamDamage); }
    }
  }
  if (sci) { p.sci += sci; charge(w, Math.min(8, sci * 1.5)); }
  emit(w, 'surge', ev);
  return true;
}
function knock(f, dx, dz, s, p) { f.kx = dx * s; f.kz = dz * s; f.pushBy = p.id; f.pulled = false; }
function stun(f, t) {
  if (f.type === 'boss' || f.type === 'vault') return;
  if (f.st === ST.REST) return;
  f.st = ST.STUN; f.stT = Math.max(t, 0.1); f.harm = false; f.act = 0; f.zone = null;
}

// ---------------------------------------------------------------- step
export function stepWorld(w, dt) {
  w.t += dt;
  if (w.eureka > 0) { w.eureka -= dt; if (w.eureka <= 0) { w.eureka = 0; emit(w, 'eurekaEnd'); } }
  for (const p of w.players.values()) {
    p.budget = Math.min(400, p.budget + 160 * dt); p.hackB = Math.min(80, (p.hackB ?? 80) + 70 * dt);
    if (p.bot) stepAlly(w, p, dt);
  }
  stepRevive(w, dt);

  switch (w.phase) {
    case PH.INTRO: if ((w.phaseT -= dt) <= 0 && w.players.size) startWave(w); return;
    case PH.CLEAR:
      w.phaseT -= dt; stepHazards(w, dt);
      if (w.phaseT <= 0) { w.wave++; startWave(w); }
      return;
    case PH.DONE:
      if (w.squad && (w.phaseT -= dt) <= 0) { const n = (w.stage + 1) % STAGES.length; if (n === 0) w.loop = Math.min(9, w.loop + 1); loadStage(w, n); }
      return;
    case PH.FAIL: return;
  }
  w.stageT += dt;
  direct(w, dt);
  let tokens = 0;
  for (const f of w.foes) if (f.st === ST.WIND || f.st === ST.ACT) tokens++;
  w.tokens = tokens;
  for (const f of w.foes.slice()) if (!f.dead) stepFoe(w, f, dt);
  separate(w);
  stepHazards(w, dt);

  if (w.phase === PH.FIGHT && !w.hold && !w.foes.length && !w.queueF.length && !w.queueC.length) {
    w.shots = []; w.zones = [];
    if (w.wave + 1 >= waveCount(w)) {
      w.phase = PH.DONE; w.phaseT = T.stageEndSec + 2; w.cleared++;
      emit(w, 'done', { stage: w.stage, time: w.stageT });
    } else {
      w.phase = PH.CLEAR; w.phaseT = w.quick ? 0.8 : T.breatherSec;
      emit(w, 'clear', { wave: w.wave });
    }
  }
}

function direct(w, dt) {
  if (w.hold) return;
  const n = Math.max(1, humans(w)), wd = STAGES[w.stage].world;
  let fodder = 0, cores = 0;
  for (const f of w.foes) f.core ? cores++ : fodder++;
  const capF = Math.min(T.maxFoes - 5, (w.calm ? 6 : 9 + wd * 1.5) + 3 * (n - 1));
  const capC = (w.calm ? 2 : 3) + (n - 1);
  w.spawnT -= dt; w.coreT -= dt;
  if (w.queueF.length && w.spawnT <= 0 && fodder < capF) {
    const type = w.queueF.pop(), pack = type === 'mite' ? Math.min(3, 1 + w.queueF.filter(t => t === 'mite').length) : 1;
    const at = freeSpot(w, 1, 8);
    spawnFoe(w, type, at[0], at[1]);
    for (let i = 1; i < pack; i++) {
      w.queueF.splice(w.queueF.indexOf('mite'), 1);
      const q = freeSpot(w, 0.6, 6, at); spawnFoe(w, 'mite', q[0], q[1]);
    }
    w.spawnT = (w.calm ? 1.8 : 1.15 - wd * 0.12) * (w.quick ? 0.4 : 1);
  }
  if (w.queueC.length && cores < capC && (w.coreT <= 0 || (!cores && !fodder))) {
    spawnCore(w, w.queueC.shift());
    w.coreT = w.quick ? 0.5 : cores === 0 ? 2.5 : 5;
  }
  if (!w.queueC.length && !cores && w.queueF.length && w.spawnT > 0.4) w.spawnT = 0.4;
}

function nearestPlayer(w, f) {
  let best = null, bd = Infinity;
  for (const p of w.players.values()) {
    if (p.down) continue;
    const d = dist(p, f) + (p.bot ? 4 : 0);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

function moveFoe(w, f, dx, dz, sp, dt) {
  const l = Math.hypot(dx, dz);
  if (l < 1e-4 || sp <= 0) return;
  f.x += (dx / l) * sp * dt; f.z += (dz / l) * sp * dt;
  f.face = turnTo(f.face, Math.atan2(dz, dx), 8 * dt);
}
export function turnTo(a, b, k) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2;
  return a + clamp(d, -k, k);
}

function stepFoe(w, f, dt) {
  const a = arenaOf(w), d = FOES[f.type];
  // knockback and crashes
  const ks = Math.hypot(f.kx, f.kz);
  if (ks > 0.05) {
    f.x += f.kx * dt; f.z += f.kz * dt;
    const decay = Math.exp(-T.knockDecay * dt); f.kx *= decay; f.kz *= decay;
    const n = collide(a, f, f.r);
    if (!f.pulled && ks > T.crashSpeed) {
      let other = null;
      for (const o of w.foes) if (o !== f && o.st !== ST.SPAWN && dist(o, f) < o.r + f.r + 0.15) { other = o; break; }
      if (n || other) {
        const p = w.players.get(f.pushBy);
        f.kx *= -0.25; f.kz *= -0.25;
        emit(w, 'crash', { id: f.id, x: f.x, z: f.z, by: f.pushBy });
        if (p) { p.sci++; award(w, p, T.scoreScience / 2); charge(w, 2); }
        if (other && !other.core) { const l = dist(other, f) || 1; knock(other, (other.x - f.x) / l, (other.z - f.z) / l, 6, { id: f.pushBy }); stun(other, 0.6); damage(w, other, T.crashDamage, p, 'crash'); }
        if (!f.core) { stun(f, 0.8); if (damage(w, f, T.crashDamage, p, 'crash') && f.dead) return; }
        else stun(f, 1.2);
      }
    }
  } else { f.kx = f.kz = 0; }

  if (f.st === ST.SPAWN) { if ((f.stT -= dt) <= 0) { f.st = ST.MOVE; f.stT = 0; } return; }
  const p = nearestPlayer(w, f);
  const sp = d.speed * (1 + 0.06 * w.loop) * (w.calm ? 0.8 : 1);

  if (f.st === ST.STUN) { if ((f.stT -= dt) <= 0) { f.st = ST.MOVE; f.cd = Math.max(f.cd, 0.6); } return; }
  if (!p) return;
  const dx = p.x - f.x, dz = p.z - f.z, dd = Math.hypot(dx, dz) || 1;

  if (f.st === ST.WIND) {
    f.stT -= dt;
    if (f.act === A.shoot || f.act === A.charge && f.stT > 0.3) { f.tx = p.x; f.tz = p.z; f.face = Math.atan2(dz, dx); if (f.zone) aimLine(f); }
    if (f.stT <= 0) release(w, f, p);
    return;
  }
  if (f.st === ST.ACT) { // charging or lunging
    f.stT -= dt;
    const v = f.act === A.lunge ? 11 : f.type === 'boss' ? 19 : 17;
    f.x += Math.cos(f.face) * v * dt; f.z += Math.sin(f.face) * v * dt;
    const hitWall = collide(a, f, f.r);
    if (f.stT <= 0 || hitWall) {
      if (hitWall && f.act === A.charge) emit(w, 'thud', { id: f.id, x: f.x, z: f.z });
      f.harm = false; f.st = ST.RECOVER; f.stT = f.act === A.lunge ? 0.5 : 0.6; f.act = 0;
    }
    return;
  }
  if (f.st === ST.RECOVER) { if ((f.stT -= dt) <= 0) f.st = ST.MOVE; return; }
  if (f.st === ST.REST) {
    if ((f.stT -= dt) <= 0) { f.st = ST.MOVE; if (f.type !== 'boss') { f.armor = true; emit(w, 'armor', { id: f.id }); } }
    return;
  }

  // MOVE
  if (d.beh === 'script') {
    // drift toward a mid distance while between instructions
    const want = f.type === 'boss' ? 6 : f.chasing ? 2.5 : 6.5;
    if (sp > 0) {
      if (f.type !== 'boss' && f.shell === SHELL.volt && seekPad(w, f, p, sp, dt)) { /* hold on copper */ }
      else if (dd > want + 1.5) moveFoe(w, f, dx, dz, sp * (f.chasing ? 1.9 : 1), dt);
      else if (dd < want - 2 && !f.chasing) moveFoe(w, f, -dx, -dz, sp * 0.7, dt);
      else { const ox = -dz * f.orbit, oz = dx * f.orbit; f.x += (ox / dd) * sp * 0.5 * dt; f.z += (oz / dd) * sp * 0.5 * dt; }
      f.face = turnTo(f.face, Math.atan2(dz, dx), 5 * dt);
    }
    if (w.god) return;
    runScript(w, f, p, dd, dt);
    return;
  }
  f.cd -= dt;
  const mayAttack = !w.god && f.cd <= 0 && dd < T.offscreenHoldM && (!F.attackTokens || w.tokens < T.attackTokens + Math.max(0, humans(w) - 1) + (w.loop ? 1 : 0));
  if (d.beh === 'chase') {
    const wob = Math.sin(w.t * 2 + f.id) * 0.5;
    if (dd > 1.5) moveFoe(w, f, dx - (dz / dd) * wob * 2, dz + (dx / dd) * wob * 2, sp, dt);
    if (dd < 2.3 && mayAttack) wind(w, f, 'lunge', p);
  } else if (d.beh === 'shoot' || d.beh === 'lob') {
    if (dd > d.keep + 2) moveFoe(w, f, dx, dz, sp, dt);
    else if (dd < d.keep - 3) moveFoe(w, f, -dx, -dz, sp, dt);
    else moveFoe(w, f, -dz * f.orbit, dx * f.orbit, sp * 0.6, dt);
    f.face = Math.atan2(dz, dx);
    if (mayAttack && dd < 16) wind(w, f, d.beh === 'shoot' ? 'shoot' : 'lob', p);
  } else if (d.beh === 'charge') {
    if (dd > 5) moveFoe(w, f, dx, dz, sp, dt); else moveFoe(w, f, -dz * f.orbit, dx * f.orbit, sp, dt);
    if (mayAttack && dd < 11) wind(w, f, 'charge', p);
  }
}

// Casings that need current loiter on the nearest conductor so they can be shocked.
function seekPad(w, f, p, sp, dt) {
  const a = arenaOf(w);
  let best = null, bd = Infinity;
  for (const pad of a.pads) { const d = Math.hypot(pad.x - f.x, pad.z - f.z) + Math.hypot(pad.x - p.x, pad.z - p.z) * 0.5; if (d < bd) { bd = d; best = pad; } }
  if (!best) return false;
  const tx = best.x + Math.cos(f.id * 2.4) * 1.2, tz = best.z + Math.sin(f.id * 2.4) * 1.2;
  if (Math.hypot(tx - f.x, tz - f.z) > 0.6) moveFoe(w, f, tx - f.x, tz - f.z, sp * 1.5, dt);
  return true;
}

function runScript(w, f, p, dd, dt) {
  if (f.waitT > 0) { f.waitT -= dt; if (f.waitT > 0) return; f.chasing = false; }
  const prog = PROGRAMS[f.prog];
  for (let guard = 0; guard < 12; guard++) {
    if (f.pc >= prog.ops.length) { f.pc = 0; f.lc = []; }
    const o = prog.ops[f.pc];
    switch (o.op) {
      case 'loop': f.lc.push(o.n); f.pc++; continue;
      case 'next': if (--f.lc[f.lc.length - 1] > 0) f.pc = o.to + 1; else { f.lc.pop(); f.pc++; } continue;
      case 'if': f.line = o.line; f.pc = dd - f.r < 6 ? f.pc + 1 : o.to; continue;
      case 'jmp': f.pc = o.to; continue;
      case 'wait': f.line = o.line; f.pc++; f.waitT = o.n * (w.calm ? 1.6 : 1) * (f.type === 'guard' ? 1.3 : 1) + w.R() * 0.8; return;
      case 'chase': f.line = o.line; f.pc++; f.waitT = o.n * 0.7; f.chasing = true; return;
      case 'rest':
        // An exposed boss keeps fighting, more slowly, until the core is solved.
        if (f.type === 'boss' && !f.armor && !f.shell) { f.pc++; f.waitT = 2; return; }
        f.line = o.line; f.pc++; f.st = ST.REST; f.stT = f.type === 'boss' ? 2.5 : o.n * 2 + f.core.par;
        f.armor = false;
        if (f.type === 'boss' && f.shell) { f.rested = (f.rested || 0) + 1; if (f.rested >= 2) { f.rested = 0; strip(w, f, null, 'vent'); } }
        emit(w, 'rest', { id: f.id });
        return;
      default:
        if (f.type === 'guard' && F.attackTokens && w.tokens >= T.attackTokens + 1) { f.waitT = 0.4; return; }
        f.line = o.line; f.pc++;
        wind(w, f, o.op, p);
        f.waitT = f.type === 'boss' ? (f.armor ? 0.3 : 1.6) : 0.25;
        return;
    }
  }
}

function zone(w, f, z) {
  const q = { id: w.nid++, owner: f.id, kind: ZK.CIRCLE, x: f.x, z: f.z, x2: 0, z2: 0, r: 2, t0: w.t, at: w.t + 1, dmg: 10, ...z };
  if (w.nid > 9999) w.nid = 1;
  w.zones.push(q);
  return q;
}
function aimLine(f) {
  const len = f.dashLen;
  f.zone.x = f.x; f.zone.z = f.z; f.zone.x2 = f.x + Math.cos(f.face) * len; f.zone.z2 = f.z + Math.sin(f.face) * len;
}
const dmgOf = (w, f) => Math.round(FOES[f.type].dmg * (1 + 0.08 * STAGES[w.stage].world + 0.15 * w.loop) * (w.calm ? 0.6 : 1));

function wind(w, f, act, p) {
  const boss = f.type === 'boss';
  f.st = ST.WIND; f.act = A[act]; f.stT = WIND[act] * (w.calm ? 1.35 : 1) * (act === 'shoot' && f.type === 'guard' ? 1.3 : 1);
  f.tx = p.x; f.tz = p.z; f.face = Math.atan2(p.z - f.z, p.x - f.x); f.zone = null;
  w.tokens = (w.tokens || 0) + 1;
  const dmg = dmgOf(w, f);
  if (act === 'slam') f.zone = zone(w, f, { r: boss ? 6.5 : f.r + 2.6, at: w.t + f.stT, dmg });
  else if (act === 'charge') { f.dashLen = boss ? 16 : 12; f.zone = zone(w, f, { kind: ZK.LINE, r: f.r, at: w.t + f.stT, dmg: 0 }); aimLine(f); }
  else if (act === 'sweep') {
    f.zone = zone(w, f, { kind: ZK.LINE, r: 1.3, at: w.t + f.stT + 0.2, dmg, x2: f.x + Math.cos(f.face) * 30, z2: f.z + Math.sin(f.face) * 30 });
    f.stT += 0.2;
  } else if (act === 'lob') {
    const n = boss ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const ox = i ? (w.R() - 0.5) * 7 : 0, oz = i ? (w.R() - 0.5) * 7 : 0;
      zone(w, f, { x: clamp(p.x + ox, -15, 15), z: clamp(p.z + oz, -10, 10), r: 2.3, at: w.t + 1.35 + i * 0.15, dmg, lob: 1, sx: f.x, sz: f.z });
    }
  }
  emit(w, 'wind', { id: f.id, act: f.act });
}

function shoot(w, f, ang, sp = T.foeShotSpeed, dmg = dmgOf(w, f)) {
  if (w.shots.length > 60) return;
  w.shots.push({ id: w.nid++, x: f.x + Math.cos(ang) * f.r, z: f.z + Math.sin(ang) * f.r, vx: Math.cos(ang) * sp, vz: Math.sin(ang) * sp, t0: w.t, life: 3.2, dmg });
  if (w.nid > 9999) w.nid = 1;
}

function release(w, f, p) {
  const act = ACTS[f.act], boss = f.type === 'boss', wd = STAGES[w.stage].world;
  f.zone = null;
  const sp = T.foeShotSpeed * (w.calm ? 0.8 : 1 + wd * 0.05);
  switch (act) {
    case 'shoot': {
      const n = boss ? 5 : f.type === 'brute' || (f.type === 'guard' && wd >= 2) ? 3 : 1;
      for (let i = 0; i < n; i++) shoot(w, f, f.face + (i - (n - 1) / 2) * 0.24, sp, Math.round(dmgOf(w, f) * (f.core ? 0.7 : 1)));
      break;
    }
    case 'ring': {
      const n = 14 + (f.layer || 0), off = w.R() * 3;
      for (let i = 0; i < n; i++) if (i % 7 !== 3) shoot(w, f, off + (i / n) * Math.PI * 2, sp * 0.8, 12);
      break;
    }
    case 'summon': {
      const alive = w.foes.length;
      if (alive < 9) for (let i = 0; i < 3 + humans(w); i++) { const q = freeSpot(w, 0.6, 4, [f.x, f.z]); spawnFoe(w, i === 3 ? 'spitter' : 'mite', q[0], q[1]); }
      break;
    }
    case 'charge': case 'lunge':
      f.st = ST.ACT; f.harm = true; f.stT = act === 'lunge' ? 0.22 : f.dashLen / (boss ? 19 : 17);
      f.cd = act === 'lunge' ? 1.6 + w.R() : 2.5 + w.R() * 1.5;
      f.dmgNow = dmgOf(w, f);
      emit(w, 'act', { id: f.id, act: f.act });
      return;
  }
  emit(w, 'act', { id: f.id, act: f.act });
  f.st = ST.RECOVER; f.stT = f.core ? 0.25 : 0.4; f.act = 0;
  f.cd = (act === 'lob' ? 3.2 : 2.4) + w.R() * 1.4 - wd * 0.2;
}

function separate(w) {
  const a = arenaOf(w), fs = w.foes;
  for (let i = 0; i < fs.length; i++) {
    const f = fs[i];
    for (let j = i + 1; j < fs.length; j++) {
      const g = fs[j], dx = g.x - f.x, dz = g.z - f.z, m = f.r + g.r, d2 = dx * dx + dz * dz;
      if (d2 >= m * m || d2 === 0) continue;
      const d = Math.sqrt(d2), push = (m - d) / 2, ux = dx / d, uz = dz / d;
      const mf = FOES[f.type].mass, mg = FOES[g.type].mass, k = mg / (mf + mg);
      f.x -= ux * push * 2 * k; f.z -= uz * push * 2 * k; g.x += ux * push * 2 * (1 - k); g.z += uz * push * 2 * (1 - k);
    }
  }
  for (const f of fs) if (f.type !== 'vault') { if (collide(a, f, f.r) && f.st === ST.MOVE && w.R() < 0.05) f.orbit *= -1; }
}

export const shotPos = (s, t) => [s.x + s.vx * (t - s.t0), s.z + s.vz * (t - s.t0)];
function stepHazards(w, dt) {
  if (w.shots.length) {
    const a = arenaOf(w);
    w.shots = w.shots.filter(s => {
      if (w.t - s.t0 > s.life) return false;
      const [x, z] = shotPos(s, w.t);
      return inside(x, z, -0.5) && !(a.posts.length + a.walls.length && w.t - s.t0 > 0.15 && blockedShot(a, x, z));
    });
  }
  if (w.zones.length) w.zones = w.zones.filter(z => {
    if (w.t < z.at) { if (!z.lob && z.owner) { const f = foe(w, z.owner); if (!f || (f.st !== ST.WIND && f.zone !== z)) return false; } return true; }
    return w.t < z.at + 0.5;
  });
}
const blockedShot = (a, x, z) => inside(x, z, 0) && blocked(a, x, z, 0.1);

// Does a damaging zone cover this point?
export function inZone(z, x, zz, r = 0) {
  if (z.kind === ZK.LINE) {
    const dx = z.x2 - z.x, dz = z.z2 - z.z, l = dx * dx + dz * dz || 1, t = clamp(((x - z.x) * dx + (zz - z.z) * dz) / l, 0, 1);
    return Math.hypot(x - z.x - dx * t, zz - z.z - dz * t) < z.r + r;
  }
  return Math.hypot(x - z.x, zz - z.z) < z.r + r;
}

// ---------------------------------------------------------------- revives
export function setDown(w, pid, down) {
  const p = w.players.get(pid); if (!p || p.down === down) return;
  p.down = down; p.rev = 0; p.downT = 0;
  if (down) { p.streak = 0; emit(w, 'down', { id: pid }); if (!w.squad) { w.phase = PH.FAIL; emit(w, 'fail'); } }
}
function stepRevive(w, dt) {
  if (!w.squad) return;
  for (const p of w.players.values()) {
    if (!p.down) continue;
    p.downT = (p.downT || 0) + dt;
    let helper = null;
    for (const q of w.players.values()) if (q !== p && !q.down && dist(p, q) < T.reviveRadius) { helper = q; break; }
    p.rev = helper ? p.rev + dt / T.reviveSec : Math.max(0, p.rev - dt * 0.25);
    if (p.rev >= 1 || p.downT > T.selfReviveSec || w.phase !== PH.FIGHT) {
      p.down = false; p.rev = 0; p.hp = helper ? 70 : 50; p.up = p.dn || 0; p.upBy = helper ? helper.id : 0;
      if (helper) { helper.revives++; award(w, helper, T.scoreRevive); charge(w, 10); }
      emit(w, 'revive', { id: p.id, by: helper ? helper.id : 0 });
    }
  }
}

// ---------------------------------------------------------------- wingmate
// A computer teammate for a lone squad player: clears pests, revives, and
// loosens cores for tag-team bonuses. It never takes the solving shot.
export const ALLY_ID = 1_000_000;
export function syncAlly(w, want) {
  const has = w.players.has(ALLY_ID);
  if (want && !has) { const h = [...w.players.values()][0]; addPlayer(w, ALLY_ID, { bot: true, x: h ? h.x + 2 : 2, z: h ? h.z : 6, cdA: 1, cdB: 6 }); }
  if (!want && has) removePlayer(w, ALLY_ID);
}
function stepAlly(w, b, dt) {
  if (b.down) return;
  const a = arenaOf(w);
  let lead = null; for (const p of w.players.values()) if (!p.bot) { lead = p; break; }
  if (!lead) return;
  let gx = lead.x + Math.cos(w.t * 0.5) * 3.5, gz = lead.z + Math.sin(w.t * 0.5) * 3.5;
  let tgt = null, td = 12;
  for (const f of w.foes) if (!f.core && f.st !== ST.SPAWN) { const d = dist(f, b); if (d < td) { td = d; tgt = f; } }
  if (lead.down) { gx = lead.x + 0.8; gz = lead.z; }
  else if (tgt && td < 5) { gx = b.x - (tgt.x - b.x); gz = b.z - (tgt.z - b.z); }
  for (const z of w.zones) if (!lead.down && z.dmg && inZone(z, b.x, b.z, 0.8)) { gx = b.x + (b.x - z.x) * 3 + 0.1; gz = b.z + (b.z - z.z) * 3; }
  const dx = gx - b.x, dz = gz - b.z, d = Math.hypot(dx, dz);
  b.moving = d > 0.8;
  if (b.moving) { const s = Math.min(d, T.moveSpeed * 0.8 * dt); b.x += (dx / d) * s; b.z += (dz / d) * s; b.face = Math.atan2(dz, dx); }
  collide(a, b, T.playerRadius);
  b.cdA -= dt; b.cdB -= dt;
  b.tgt = tgt ? tgt.id : 0;
  if (tgt && b.cdA <= 0 && td < T.zapRange) { b.cdA = 0.5; b.face = Math.atan2(tgt.z - b.z, tgt.x - b.x); damage(w, tgt, 6, b, 'zap'); }
  if (b.cdB <= 0 && w.phase === PH.FIGHT) {
    b.cdB = 5;
    const f = w.foes.find(f => f.core && f.type === 'guard' && f.st !== ST.SPAWN && w.t - f.born > 6);
    if (f) {
      if (f.shell && f.shell !== SHELL.firewall) strip(w, f, b, 'ally');
      else if (isOpen(f) && !f.hitBy.includes(b.id)) {
        const r = bestMove(f.core);
        if (f.core.p > 1 && judge(f.core, r).out === 'step') fire(w, b, f, f.core.o.indexOf(r));
        else { f.hitBy.push(b.id); emit(w, 'mark', { id: f.id, by: b.id }); }
      }
    }
  }
}
