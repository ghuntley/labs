// The Periklyne: Rhetors against Incanters in rounds of study and Dialog.
// The same code runs in the browser offline and on the hub for live play.
import { T } from './tuning.js';
import { DECK } from './deck.js';
import { ARENA, ARENA_R, BLOCKS } from './field.js';
import { FACTIONS, RHETOR, INCANTER, other } from './powers.js';
import { rng, clamp } from './util.js';

export const PH = { GATHER: 0, STUDY: 1, ASK: 2, REVEAL: 3, RESULT: 4 };
export const OP = { CLAIM: 1, ANSWER: 2, POWER: 3, SIDE: 4 };
export const BOT0 = 100000;
export const BOTS = { [RHETOR]: ['Lodoghir', 'Corlandin', 'Suur Vell', 'Fraa Ostrey'], [INCANTER]: ['Jad', 'Paphlagon', 'Haligastreme', 'Suur Imre'] };
const PERM = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
// order[k] = which authored option (0 is correct) is shown in slot k
export const orderOf = (seed, i) => PERM[(Math.imul(seed ^ (i * 2654435761), 40503) >>> 7) % 6];

export function createArena(seed, { quick = false } = {}) {
  const A = { seed: seed >>> 0, r: rng(seed), round: 0, ph: PH.GATHER, t: 0, dur: 0, players: [], cards: [], qi: 0, team: [0, 0, 0], wins: [0, 0, 0], ev: [], evn: 0, quick, used: new Set(), delay: [0, 0, 0] };
  gather(A); return A;
}
const scale = A => (A.quick ? 0.25 : 1);
function setPh(A, ph, dur) { A.ph = ph; A.t = 0; A.dur = dur * (ph === PH.GATHER && A.quick ? 0.15 : scale(A)); }
function event(A, type, a = 0, b = 0, c = 0) { A.ev.push([++A.evn, type, a, b, c]); if (A.ev.length > 8) A.ev.shift(); }
export const EV = { CLAIM: 1, READ: 2, REVISE: 3, MISDIRECT: 4, FORESEE: 5, SHIFT: 6, RIGHT: 7, WRONG: 8, SAVED: 9, JOIN: 10 };

const count = (A, f, humans) => A.players.filter(p => p.f === f && (!humans || !p.bot)).length;
function spawn(p, i) { const s = p.f === RHETOR ? 1 : -1; p.x = s * 6; p.z = 14 - (i % 4) * 2.2; if (p.f === INCANTER) p.z = -p.z; }

export function addPlayer(A, id, pref = 0, bot = false) {
  let p = A.players.find(q => q.id === id); if (p) return p;
  const a = count(A, RHETOR, !bot), b = count(A, INCANTER, !bot);
  let f = pref === RHETOR || pref === INCANTER ? pref : a <= b ? RHETOR : INCANTER;
  if (!bot && Math.abs(a - b) >= 2) f = a < b ? RHETOR : INCANTER; // keep sides within reach of each other
  p = { id, f, bot, x: 0, z: 0, score: 0, ins: T.insightStart + 1, cd: 0, read: 0, lost: 0, fore: 0, ans: -1, struck: 0, shield: 0, conv: 0, erred: 0, right: 0, on: true, wait: 0, goal: -1, hold: 0, think: 0 };
  spawn(p, A.players.length); A.players.push(p);
  if (!bot) { fill(A); event(A, EV.JOIN, id, f); }
  return p;
}
export function removePlayer(A, id) { A.players = A.players.filter(p => p.id !== id); fill(A); }
function fill(A) {
  for (const f of [RHETOR, INCANTER]) {
    let bots = A.players.filter(p => p.bot && p.f === f);
    const want = Math.max(0, T.arenaTeam - count(A, f, true));
    while (bots.length > want) { const d = bots.pop(); A.players.splice(A.players.indexOf(d), 1); }
    for (let i = 0; bots.length < want; i++) { const id = BOT0 + f * 10 + i; if (!A.players.some(p => p.id === id)) bots.push(addPlayer(A, id, f, true)); }
  }
}
function award(A, p, n) { p.score += n; A.team[p.f] += n; }

function gather(A) {
  A.round++; A.team = [0, 0, 0]; A.qi = 0; A.delay = [0, 0, 0];
  if (A.used.size > DECK.length - 20) A.used.clear();
  const spots = A.r.shuffle([0, 1, 2, 3, 4, 5, 6, 7]), chs = new Set(); A.cards = [];
  for (let guard = 0; A.cards.length < T.arenaCards && guard < 500; guard++) {
    const d = Math.floor(A.r() * DECK.length); if (A.used.has(d) || chs.has(DECK[d][0])) continue;
    A.used.add(d); chs.add(DECK[d][0]); A.cards.push({ d, at: spots[A.cards.length], owner: 0, f: 0 });
  }
  A.perm = Math.floor(A.r() * 1e6);
  A.players.forEach((p, i) => { Object.assign(p, { score: 0, ins: T.insightStart + 1, cd: 0, read: 0, lost: 0, fore: 0, ans: -1, struck: 0, shield: 0, conv: 0, erred: 0, right: 0, goal: -1, hold: 0, wait: 0 }); if (p.bot) spawn(p, i); });
  setPh(A, PH.GATHER, A.round === 1 ? T.gatherS * 0.6 : T.gatherS);
}
// Stations open one after another through the study phase.
export const opensAt = i => (i < 2 ? 0 : (i - 1) * 0.16);
export const isOpen = (A, i) => A.ph !== PH.STUDY || (A.left !== undefined ? A.dur - A.left : A.t) >= opensAt(i) * A.dur - 0.05;
export const correctSlot = (A, i = A.qi) => orderOf(A.perm, i).indexOf(0);
const teamKnows = (A, f, i) => A.players.some(p => p.f === f && (p.read >> i) & 1);

function claim(A, p, i) {
  const c = A.cards[i]; if (A.ph !== PH.STUDY || !c || (p.read >> i) & 1 || !isOpen(A, i)) return false;
  const [x, z] = ARENA[c.at]; if (Math.hypot(p.x - x, p.z - z) > T.claimRangeM + (p.bot ? 0 : 2.5)) return false;
  p.read |= 1 << i;
  const k = p.fore > 0 ? 2 : 1;
  if (!c.owner) { c.owner = p.id; c.f = p.f; award(A, p, T.ptsFirst * k); p.ins = Math.min(T.insightMax, p.ins + 1); event(A, EV.CLAIM, p.id, i, p.f); }
  else { award(A, p, T.ptsLate * k); event(A, EV.READ, p.id, i, p.f); }
  return true;
}
function answer(A, p, slot) {
  if (A.ph !== PH.ASK || p.ans >= 0 || slot < 0 || slot > 2 || (p.struck >> slot) & 1) return false;
  if (A.delay[p.f] > 0) return false;
  const ok = slot === correctSlot(A);
  if (!ok && p.shield) { p.shield = 0; p.struck |= 1 << slot; event(A, EV.SAVED, p.id, slot); return true; }
  p.ans = slot;
  if (ok) {
    const sp = Math.round(T.ptsSpeed * clamp(1 - A.t / A.dur, 0, 1));
    award(A, p, Math.round((T.ptsAnswer + sp) * (p.conv ? T.convergeK : p.shield ? T.foreseeK : 1) * (p.again ? T.againK : 1))); p.right++; p.ins = Math.min(T.insightMax, p.ins + 1); event(A, EV.RIGHT, p.id, p.f);
  } else { p.erred = 1; event(A, EV.WRONG, p.id, p.f); }
  return true;
}
function strike(A, p) { const ok = correctSlot(A); for (const s of [0, 1, 2]) if (s !== ok && !((p.struck >> s) & 1)) { p.struck |= 1 << s; return true; } return false; }

export function canPower(A, p, k) {
  const pw = FACTIONS[p.f].powers[k]; if (!pw || p.ins < pw.cost || p.cd > 0) return false;
  if (A.ph === PH.STUDY) {
    if (pw.key === 'revise') return A.cards.some(c => c.f === other(p.f) && !c.rev);
    if (pw.key === 'foresee') return p.fore <= 0;
    return true;
  }
  if (A.ph === PH.ASK) {
    if (pw.key === 'revise') return p.ans < 0 ? !p.struck : !!p.erred;
    if (pw.key === 'misdirect') return A.delay[other(p.f)] <= 0;
    if (pw.key === 'foresee') return p.ans < 0 && !p.shield;
    if (pw.key === 'shift') return p.ans < 0 && !p.conv;
  }
  return false;
}
function power(A, p, k) {
  if (!canPower(A, p, k)) return false;
  const F = FACTIONS[p.f], key = F.powers[k].key, foe = other(p.f);
  p.ins -= F.powers[k].cost; p.cd = F.cooldown * scale(A);
  if (A.ph === PH.STUDY) {
    if (key === 'revise') {
      let bi = -1, bd = 1e9; A.cards.forEach((c, i) => { if (c.f !== foe || c.rev) return; const d = Math.hypot(ARENA[c.at][0] - p.x, ARENA[c.at][1] - p.z); if (d < bd) { bd = d; bi = i; } });
      const c = A.cards[bi], o = A.players.find(q => q.id === c.owner), n = T.ptsRevise;
      if (o) o.score = Math.max(0, o.score - n); A.team[foe] = Math.max(0, A.team[foe] - n);
      c.owner = p.id; c.f = p.f; c.rev = 1; p.read |= 1 << bi; award(A, p, n); event(A, EV.REVISE, p.id, bi, p.f);
    } else if (key === 'misdirect') { for (const q of A.players) if (q.f === foe) { q.lost = T.misdirectTimeS * 0.5; q.goal = -1; } event(A, EV.MISDIRECT, p.id, 0, p.f); }
    else if (key === 'foresee') { p.fore = T.foresightTimeS; event(A, EV.FORESEE, p.id, 0, p.f); }
    else if (key === 'shift') {
      if (p.bot) { const g = pickGoal(A, p); if (g >= 0) { const [x, z] = ARENA[A.cards[g].at], d = Math.hypot(x - p.x, z - p.z), s = Math.min(T.shiftRangeM, Math.max(0, d - 1.5)) / (d || 1); p.x += (x - p.x) * s; p.z += (z - p.z) * s; } }
      event(A, EV.SHIFT, p.id, 0, p.f);
    }
  } else {
    if (key === 'revise') { if (p.ans >= 0) { p.struck |= 1 << p.ans; p.ans = -1; p.erred = 0; p.again = 1; } else strike(A, p); event(A, EV.REVISE, p.id, 9, p.f); }
    else if (key === 'misdirect') { A.delay[foe] = 2.5 * scale(A); event(A, EV.MISDIRECT, p.id, 9, p.f); }
    else if (key === 'foresee') { p.shield = 1; event(A, EV.FORESEE, p.id, 9, p.f); }
    else if (key === 'shift') { p.conv = 1; event(A, EV.SHIFT, p.id, 9, p.f); }
  }
  return true;
}

export function command(A, id, [op, a]) {
  const p = A.players.find(q => q.id === id); if (!p) return false;
  if (op === OP.CLAIM) return claim(A, p, a);
  if (op === OP.ANSWER) return (a >> 2) === A.qi ? answer(A, p, a & 3) : false;
  if (op === OP.POWER) return power(A, p, a);
  if (op === OP.SIDE) {
    if (A.ph !== PH.GATHER || (a !== RHETOR && a !== INCANTER) || a === p.f || count(A, a, true) > count(A, p.f, true)) return false;
    p.f = a; fill(A); return true;
  }
  return false;
}

function pickGoal(A, p) {
  let bi = -1, bs = 1e9;
  A.cards.forEach((c, i) => {
    if ((p.read >> i) & 1 || !isOpen(A, i)) return;
    const taken = A.players.some(q => q !== p && q.bot && q.f === p.f && q.goal === i);
    const s = Math.hypot(ARENA[c.at][0] - p.x, ARENA[c.at][1] - p.z) + (c.owner ? 14 : 0) + (taken ? 12 : 0) + (teamKnows(A, p.f, i) ? 10 : 0);
    if (s < bs) { bs = s; bi = i; }
  });
  return bi;
}
export function push(p, m = 0.4) {
  for (const [x, z, r] of BLOCKS) { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (d < r + m) { const k = (r + m) / (d || 1); p.x = x + (d ? dx * k : r + m); p.z = z + dz * k; } }
  const d = Math.hypot(p.x, p.z); if (d > ARENA_R - m) { p.x *= (ARENA_R - m) / d; p.z *= (ARENA_R - m) / d; }
}
function walk(p, x, z, sp, dt) {
  let dx = x - p.x, dz = z - p.z; const d = Math.hypot(dx, dz); if (d < 0.05) return d;
  dx /= d; dz /= d;
  for (const [bx, bz, r] of BLOCKS) { // steer around
    const ox = bx - p.x, oz = bz - p.z, along = ox * dx + oz * dz; if (along < 0 || along > Math.min(d, 5)) continue;
    const side = ox * dz - oz * dx; if (Math.abs(side) < r + 0.7) { const s = side > 0 ? -1 : 1; const nx = dx + dz * s * 1.2, nz = dz - dx * s * 1.2, l = Math.hypot(nx, nz); dx = nx / l; dz = nz / l; }
  }
  const st = Math.min(d, sp * dt); p.x += dx * st; p.z += dz * st; push(p); return d;
}

function bot(A, p, dt) {
  if (A.ph === PH.STUDY) {
    if (p.wait > 0) { p.wait -= dt; return; }
    if (p.lost > 0) { p.wander = (p.wander ?? p.id) + dt * 0.8; walk(p, p.x + Math.cos(p.wander) * 3, p.z + Math.sin(p.wander * 1.3) * 3, 2, dt); return; }
    if (p.goal < 0 || (p.read >> p.goal) & 1) { p.goal = pickGoal(A, p); p.hold = 0; if (p.goal < 0) return; }
    if (A.r() < dt * 0.08 && p.ins > 1) { const k = A.r() < 0.5 ? 0 : 1; if (!(p.f === INCANTER && k === 1 && A.t < 2)) power(A, p, k); }
    const [x, z] = ARENA[A.cards[p.goal].at];
    if (walk(p, x, z, T.botSpeedMps * (A.quick ? 2.5 : 1) * (0.9 + (p.id % 3) * 0.08), dt) < 2) {
      p.hold += dt; if (p.hold >= T.claimS * scale(A) + 0.6 * scale(A)) { claim(A, p, p.goal); p.goal = -1; p.wait = (4 + A.r() * 5) * scale(A); }
    }
  } else if (A.ph === PH.ASK && p.ans < 0) {
    p.think -= dt;
    if (p.think <= 0 && A.delay[p.f] <= 0) {
      if (A.r() < 0.15) power(A, p, A.r() < 0.6 ? 0 : 1);
      const ok = correctSlot(A), knows = teamKnows(A, p.f, A.qi);
      let s = ok; if (A.r() > (knows ? T.botAccuracy : T.botGuess)) { const w = [0, 1, 2].filter(i => i !== ok && !((p.struck >> i) & 1)); if (w.length) s = A.r.pick(w); }
      answer(A, p, s); p.think = 1.5 * scale(A);
    }
  } else if (A.ph === PH.ASK && p.erred && p.f === RHETOR && A.r() < dt * 0.25) { if (power(A, p, 0)) p.think = 1; }
}

function ask(A) {
  setPh(A, PH.ASK, T.arenaAnswerS); A.delay = [0, 0, 0];
  for (const p of A.players) { Object.assign(p, { ans: -1, struck: 0, shield: 0, conv: 0, erred: 0, lost: 0, fore: 0, again: 0 }); p.cd = Math.min(p.cd, 2); p.think = (3 + A.r() * 8) * scale(A); }
}

export function step(A, dt) {
  A.t += dt;
  for (const p of A.players) { p.cd = Math.max(0, p.cd - dt); p.lost = Math.max(0, p.lost - dt); p.fore = Math.max(0, p.fore - dt); if (p.bot) bot(A, p, dt); }
  A.delay[1] = Math.max(0, A.delay[1] - dt); A.delay[2] = Math.max(0, A.delay[2] - dt);
  const end = A.t >= A.dur;
  switch (A.ph) {
    case PH.GATHER: if (end) { setPh(A, PH.STUDY, T.studyS); for (const p of A.players) p.wait = (1.5 + A.r() * 4) * scale(A); } break;
    case PH.STUDY: {
      const all = (1 << A.cards.length) - 1, humans = A.players.filter(p => !p.bot && p.on);
      if (end || (A.cards.every(c => c.owner) && humans.length && humans.every(p => p.read === all))) { A.qi = 0; ask(A); }
      break;
    }
    case PH.ASK: {
      const live = A.players.filter(p => p.on);
      const pending = live.some(p => p.ans < 0 || (!p.bot && p.erred && canPower(A, p, 0) && p.f === RHETOR));
      if (end || (!pending && A.t > 1 * scale(A))) { if (!end) { A.dur = Math.min(A.dur, A.t + 0.6); } if (A.t >= A.dur) setPh(A, PH.REVEAL, T.arenaRevealS); }
      break;
    }
    case PH.REVEAL: if (end) {
      if (++A.qi < A.cards.length) ask(A);
      else { A.qi = A.cards.length - 1; A.winner = A.team[1] === A.team[2] ? 0 : A.team[1] > A.team[2] ? 1 : 2; if (A.winner) A.wins[A.winner]++; setPh(A, PH.RESULT, T.resultS); }
    } break;
    case PH.RESULT: if (end) gather(A); break;
  }
}

// Compact snapshot.
const q1 = v => Math.round(v * 10);
export function pack(A) {
  return {
    r: A.round, ph: A.ph, t: q1(Math.max(0, A.dur - A.t)), d: q1(A.dur), q: A.qi, s: A.perm, w: A.winner || 0,
    tm: [A.team[1], A.team[2]], wn: [A.wins[1], A.wins[2]], dl: [q1(A.delay[1]), q1(A.delay[2])],
    c: A.cards.map(c => [c.d, c.at, c.f, c.owner, c.rev || 0]),
    p: A.players.map(p => [p.id, p.f, q1(p.x), q1(p.z), p.score, p.ins, q1(p.cd), p.read,
      (p.lost > 0 ? 1 : 0) | (p.fore > 0 ? 2 : 0) | (p.shield ? 4 : 0) | (p.conv ? 8 : 0) | (p.erred ? 16 : 0) | (p.on ? 0 : 32), p.ans, p.struck, p.right]),
    e: A.ev,
  };
}
export function unpack(s) {
  return {
    round: s.r, ph: s.ph, left: s.t / 10, dur: s.d / 10, qi: s.q, perm: s.s, winner: s.w, team: [0, ...s.tm], wins: [0, ...s.wn], delay: [0, s.dl[0] / 10, s.dl[1] / 10],
    cards: s.c.map(([d, at, f, owner, rev]) => ({ d, at, f, owner, rev })),
    players: s.p.map(([id, f, x, z, score, ins, cd, read, fl, ans, struck, right]) => ({ id, f, bot: id >= BOT0, x: x / 10, z: z / 10, score, ins, cd: cd / 10, read,
      lost: fl & 1 ? 1 : 0, fore: fl & 2 ? 1 : 0, shield: fl & 4 ? 1 : 0, conv: fl & 8 ? 1 : 0, erred: fl & 16 ? 1 : 0, on: !(fl & 32), ans, struck, right })),
    ev: s.e,
  };
}
