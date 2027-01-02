// Turn-based tactics for the scenes between games. Enemies announce their
// heavy blows a turn ahead, so the worst can always be read and avoided.
// Each unit may move once and act once per turn; an unused move can be spent acting.
import { geo, rnd } from './azad.js';

export const TT = { OPEN: 0, BLOCK: 1, COVER: 2, ROUGH: 3, HAZARD: 4, GOAL: 5, FIRE: 6 };

// ab: abilities. kind of enemy behaviour in `ai`.
export const UNITS = {
  hero: { name: 'Gurgeh', hp: 8, mv: 3, look: 'gurgeh', ab: ['dash', 'focus'] },
  suited: { name: 'Gurgeh', hp: 6, mv: 3, look: 'gurgehSuit', ab: ['shoot', 'dash'] },
  yay: { name: 'Yay', hp: 6, mv: 4, look: 'yaySuit', ab: ['shoot', 'dash'] },
  za: { name: 'Za', hp: 9, mv: 3, look: 'zaCasual', ab: ['shoot', 'shove'] },
  pequil: { name: 'Pequil', hp: 6, mv: 3, look: 'pequil', ab: ['dash'] },
  drone: { name: 'Flere-Imsaho', hp: 6, mv: 5, model: 'flere_case', fly: 1, ab: ['zap', 'shield'] },
  chamlis: { name: 'Chamlis', hp: 6, mv: 4, model: 'chamlis', fly: 1, ab: ['shield', 'gust'] },
  hiker: { name: 'Gurgeh', hp: 6, mv: 4, look: 'gurgeh', ab: ['dash', 'forage'] },
  pilot: { name: 'Your plane', hp: 4, mv: 4, model: 'plane', fly: 1, ab: ['boost', 'roll'] },
  hunter: { name: 'Gurgeh', hp: 6, mv: 3, look: 'gurgehPlay', ab: ['wide', 'dash'] },
  runner: { name: 'Gurgeh', hp: 7, mv: 3, look: 'gurgehPlay', ab: ['dash', 'topple'] },
  // opposition
  missile: { name: 'Missile', hp: 2, mv: 5, model: 'missile', fly: 1, ai: 'strike', dmg: 2, range: 4, area: 0 },
  swarm: { name: 'Missile flock', hp: 4, mv: 3, model: 'missile', fly: 1, ai: 'strike', dmg: 2, range: 4, area: 1 },
  thug: { name: 'Heavy', hp: 3, mv: 2, look: 'thug', ai: 'chase', dmg: 2, range: 1 },
  gunman: { name: 'Gunman', hp: 3, mv: 2, look: 'thug', ai: 'shoot', dmg: 2, range: 4 },
  agent: { name: 'Agent', hp: 4, mv: 3, look: 'olos', ai: 'chase', dmg: 2, range: 1 },
  patrol: { name: 'Patrol', hp: 9, mv: 2, look: 'soldier', ai: 'patrol', dmg: 1, range: 2 },
  gang: { name: 'Street gang', hp: 4, mv: 2, look: 'thug', ai: 'chase', dmg: 1, range: 1 },
  rival: { name: 'Rival plane', hp: 9, mv: 4, model: 'plane', fly: 1, ai: 'race', dmg: 0, range: 0 },
  exo: { name: 'Exoskeleton', hp: 99, mv: 3, model: 'exo', ai: 'chase', dmg: 3, range: 1, relentless: 1 },
  nicosar: { name: 'Nicosar', hp: 99, mv: 3, look: 'nicosarWar', ai: 'chase', dmg: 3, range: 1, relentless: 1 },
  guard: { name: 'Imperial guard', hp: 3, mv: 2, look: 'impguard', ai: 'shoot', dmg: 1, range: 4 },
  squall: { name: 'Falling branch', hp: 99, mv: 0, model: '', ai: 'storm', dmg: 2, range: 99, area: 1, hidden: 1 },
  blaze: { name: 'Fire front', hp: 99, mv: 0, model: '', ai: 'storm', dmg: 2, range: 99, area: 1, hidden: 1, burn: 1 },
  beast: { name: 'Troshae', hp: 5, mv: 4, model: 'troshae', ai: 'run', dmg: 0, range: 0 },
};

export const ABIL = {
  shoot: { name: 'Fire', ap: 1, aim: 'foe', range: 5, dmg: 2, text: 'Hit a target within 5 for 2.' },
  zap: { name: 'Effector', ap: 1, aim: 'foe', range: 4, dmg: 1, stun: 1, text: 'Stun a target within 4 and deal 1.' },
  shove: { name: 'Shove', ap: 1, aim: 'foe', range: 1, dmg: 2, push: 2, text: 'Hit an adjacent foe for 2 and knock them back.' },
  dash: { name: 'Dash', ap: 1, aim: 'self', cd: 2, text: 'Gain a free move this turn.' },
  boost: { name: 'Throttle', ap: 1, aim: 'self', cd: 2, text: 'Gain a free move this turn.' },
  roll: { name: 'Barrel roll', ap: 0, aim: 'self', cd: 3, text: 'Slip two hexes further on your next move.' },
  focus: { name: 'Read the play', ap: 1, aim: 'self', cd: 3, text: 'Recover 2 and sidestep the next blow.' },
  shield: { name: 'Field', ap: 1, aim: 'ally', range: 4, cd: 2, text: 'Shield an ally from the next blow.' },
  gust: { name: 'Clear a path', ap: 1, aim: 'cell', range: 4, cd: 2, text: 'Cancel every threat on and around a hex.' },
  forage: { name: 'Catch breath', ap: 1, aim: 'self', cd: 3, text: 'Recover 2.' },
  wide: { name: 'Fire wide', ap: 2, aim: 'foe', range: 4, dmg: 0, scare: 1, any: 1, text: 'Take the whole turn to miss convincingly. The beast bolts on and the court sees you shoot. Range 4.' },
  topple: { name: 'Topple', ap: 1, aim: 'foe', range: 3, dmg: 1, stun: 1, cd: 2, text: 'Fling a game piece. The target loses its next move.' },
};

const ri = (s, n) => Math.floor(rnd(s) * n);

/**
 * def: { R, seed, goal: { type: 'reach'|'survive'|'defeat'|'collect'|'spare', n, turns }, limit,
 *        map(g, s) -> terrain[], units: [[kind, side, q, r]], items: [[q, r, label]], waves: [{ turn, units }] }
 */
export function create(def, o = {}) {
  const R = def.R || 6, g = geo(R);
  const s = { id: def.id, R, rng: (o.seed ?? def.seed ?? 7) >>> 0, turn: 1, t: new Array(g.n).fill(TT.OPEN), u: [], items: [], marks: [], nid: 1, over: 0, won: 0, why: '', ev: [], got: 0, kills: 0, spared: 0, goal: def.goal, limit: def.limit || 0, easy: o.easy ? 1 : 0, def };
  rnd(s);
  def.map?.(g, s, (q, r, t) => { const c = g.find(q, r); if (c >= 0) s.t[c] = t; });
  for (const [q, r, label] of def.items || []) { const c = cell(g, q, r); s.t[c] = s.t[c] === TT.BLOCK ? TT.OPEN : s.t[c]; s.items.push({ c, label: label || '', got: 0 }); }
  for (const [q, r] of def.exits || []) s.t[cell(g, q, r)] = TT.GOAL;
  for (const u of def.units) spawn(s, ...u);
  if (s.easy) for (const u of s.u) if (u.side === 0) { u.hp += 3; u.max += 3; }
  plan(s);
  return s;
}
export function cell(g, q, r) {
  const c = g.find(q, r); if (c >= 0) return c;
  let b = 0, bd = 1e9; const x = Math.sqrt(3) * (q + r / 2), y = 1.5 * r;
  for (let i = 0; i < g.n; i++) { const d = (g.x[i] - x) ** 2 + (g.y[i] - y) ** 2; if (d < bd) { bd = d; b = i; } }
  return b;
}
export function spawn(s, kind, side, q, r, extra = {}) {
  const g = geo(s.R), K = UNITS[kind]; let c = cell(g, q, r);
  if (!K.hidden) {
    if (s.t[c] === TT.BLOCK) s.t[c] = TT.OPEN;
    if (unitAt(s, c)) { const f = free(s, c); if (f < 0) return null; c = f; }
  }
  const u = { id: s.nid++, kind, side, c, hp: K.hp, max: K.hp, ap: 2, mvLeft: 0, cd: {}, shield: 0, stun: 0, ...extra };
  s.u.push(u); return u;
}
export const U = (s, id) => s.u.find(u => u.id === id);
export const unitAt = (s, c) => s.u.find(u => u.c === c && u.hp > 0 && !UNITS[u.kind].hidden);
const passable = (s, u, c) => UNITS[u.kind].fly ? true : s.t[c] !== TT.BLOCK;
function free(s, c, u) {
  const g = geo(s.R); let b = -1, bd = 99;
  for (let i = 0; i < g.n; i++) if (s.t[i] !== TT.BLOCK && s.t[i] !== TT.FIRE && !unitAt(s, i) && g.d(c, i) < bd) { bd = g.d(c, i); b = i; }
  return b;
}

/** Distance field toward a set of cells, for walking units. */
function field(s, targets, fly) {
  const g = geo(s.R), d = new Array(g.n).fill(999), q = [...targets];
  for (const c of q) d[c] = 0;
  for (let i = 0; i < q.length; i++) for (const x of g.nb[q[i]]) if (d[x] === 999 && (fly || s.t[x] !== TT.BLOCK)) { d[x] = d[q[i]] + 1; q.push(x); }
  return d;
}

export function reach(s, u, mv = UNITS[u.kind].mv + (u.mvLeft || 0)) {
  const g = geo(s.R), out = new Map([[u.c, { cost: 0, from: -1 }]]), open = [u.c], fly = UNITS[u.kind].fly;
  while (open.length) {
    open.sort((a, b) => out.get(a).cost - out.get(b).cost);
    const c = open.shift(), cur = out.get(c).cost;
    for (const x of g.nb[c]) {
      if (!passable(s, u, x)) continue;
      const o = unitAt(s, x); if (o && o.side !== u.side) continue;
      const cost = cur + (!fly && s.t[x] === TT.ROUGH ? 2 : 1); if (cost > mv) continue;
      const p = out.get(x); if (!p || p.cost > cost) { out.set(x, { cost, from: c }); open.push(x); }
    }
  }
  out.delete(u.c);
  for (const c of [...out.keys()]) if (unitAt(s, c)) out.get(c).blocked = true;
  return out;
}
export function path(r, to) { const p = []; for (let c = to; c >= 0 && r.has(c); c = r.get(c).from) p.unshift(c); return p; }

export function los(s, a, b) {
  const g = geo(s.R), n = g.d(a, b);
  for (let i = 1; i < n; i++) {
    const t = i / n, c = nearestCell(g, g.x[a] + (g.x[b] - g.x[a]) * t + 0.01, g.y[a] + (g.y[b] - g.y[a]) * t + 0.013);
    if (s.t[c] === TT.BLOCK) return false;
  }
  return true;
}
function nearestCell(g, x, y) {
  const r = y / 1.5, q = x / Math.sqrt(3) - r / 2, w = -q - r; let rq = Math.round(q), rr = Math.round(r); const rw = Math.round(w);
  const dq = Math.abs(rq - q), dr = Math.abs(rr - r), dw = Math.abs(rw - w);
  if (dq > dr && dq > dw) rq = -rr - rw; else if (dr > dw) rr = -rq - rw;
  return g.find(rq, rr);
}

export const canMove = u => u.hp > 0 && !u.out && ((u.ap > 0 && !u.moved) || u.free > 0);
export function canUse(s, u, ab) { const A = ABIL[ab]; return !!A && u.hp > 0 && !u.out && u.ap >= A.ap && !(u.cd[ab] > 0) && (A.aim === 'self' || targets(s, u, ab).length > 0); }
export function targets(s, u, ab) {
  const A = ABIL[ab], g = geo(s.R);
  if (A.aim === 'self') return [u.c];
  if (A.aim === 'cell') return [...new Set(s.marks.map(m => m.c))].filter(c => g.d(c, u.c) <= A.range);
  return s.u.filter(o => o.hp > 0 && !o.out && !UNITS[o.kind].hidden && g.d(o.c, u.c) <= A.range &&
    (A.aim === 'ally' ? o.side === u.side : A.any ? o.side === 2 : o.side !== u.side && o.side !== 2) && (A.aim === 'ally' || UNITS[u.kind].fly || UNITS[o.kind].fly || los(s, u.c, o.c))).map(o => o.c);
}

function hurt(s, u, n, src) {
  if (u.hp <= 0 || n <= 0) return;
  if (u.shield) { u.shield = 0; s.ev.push({ e: 'block', id: u.id, c: u.c }); return; }
  if (s.t[u.c] === TT.COVER && src !== 'fire') n = Math.max(1, n - 1);
  u.hp = Math.max(0, u.hp - n); s.ev.push({ e: 'hurt', id: u.id, c: u.c, n });
  if (u.hp <= 0) { s.ev.push({ e: 'down', id: u.id, c: u.c, side: u.side }); s.marks = s.marks.filter(m => m.by !== u.id); if (u.side === 1) s.kills++; }
}

export function move(s, id, to) {
  const u = U(s, id); if (s.over || !u || u.side !== 0 || !canMove(u)) return false;
  const r = reach(s, u), o = r.get(to); if (!o || o.blocked) return false;
  if (u.free > 0) u.free--; else { u.ap--; u.moved = 1; }
  u.mvLeft = 0;
  walk(s, u, path(r, to)); check(s); return true;
}
function walk(s, u, p) {
  const walked = [];
  for (const c of p) {
    u.c = c; walked.push(c);
    if (u.side === 0) {
      for (const it of s.items) if (!it.got && it.c === c && (!s.def.ordered || s.items.findIndex(i => !i.got) === s.items.indexOf(it))) { it.got = 1; s.got++; s.ev.push({ e: 'item', c, label: it.label, n: s.got }); }
      if (s.t[c] === TT.HAZARD && !UNITS[u.kind].fly) { s.ev.push({ e: 'move', id: u.id, path: walked.splice(0) }); hurt(s, u, 1, 'fire'); if (u.hp <= 0) return; }
    }
  }
  if (walked.length) s.ev.push({ e: 'move', id: u.id, path: walked });
  if (u.side === 0 && s.t[u.c] === TT.GOAL && s.goal.type === 'reach' && (!s.goal.n || s.got >= s.goal.n)) { u.out = 1; s.ev.push({ e: 'exit', id: u.id, c: u.c }); }
}

export function use(s, id, ab, c) {
  const u = U(s, id); if (s.over || !u || u.side !== 0 || !UNITS[u.kind].ab.includes(ab) || !canUse(s, u, ab)) return false;
  const A = ABIL[ab], g = geo(s.R);
  if (A.aim === 'self') c = u.c; else if (!targets(s, u, ab).includes(c)) return false;
  u.ap -= A.ap; if (A.cd) u.cd[ab] = A.cd + 1;
  s.ev.push({ e: 'use', id: u.id, ab, from: u.c, c });
  const o = unitAt(s, c);
  switch (ab) {
    case 'dash': case 'boost': u.free = (u.free || 0) + 1; break;
    case 'roll': u.mvLeft = 2; break;
    case 'focus': u.hp = Math.min(u.max, u.hp + 2); u.shield = 1; break;
    case 'forage': u.hp = Math.min(u.max, u.hp + 2); break;
    case 'shield': o.shield = 1; break;
    case 'gust': s.marks = s.marks.filter(m => g.d(m.c, c) > 1); break;
    case 'wide': o.scared = (o.scared || 0) + 1; s.spared++; s.ev.push({ e: 'miss', id: o.id, c }); break;
    default:
      if (A.stun) { o.stun = 1; s.marks = s.marks.filter(m => m.by !== o.id); }
      if (!UNITS[o.kind].relentless) hurt(s, o, A.dmg);
      if (A.push && o.hp > 0) for (let i = 0; i < A.push; i++) {
        const nx = g.nb[o.c].filter(x => s.t[x] !== TT.BLOCK && !unitAt(s, x)).sort((a, b) => g.d(b, u.c) - g.d(a, u.c))[0];
        if (nx === undefined || g.d(nx, u.c) <= g.d(o.c, u.c)) break; o.c = nx; s.marks = s.marks.filter(m => m.by !== o.id);
      }
      if (A.push && o.hp > 0) s.ev.push({ e: 'move', id: o.id, path: [o.c], push: 1 });
  }
  check(s); return true;
}

const heroes = s => s.u.filter(u => u.side === 0 && u.hp > 0 && !u.out);
function finish(s, won, why) { if (s.over) return; s.over = 1; s.won = won ? 1 : 0; s.why = why; s.ev.push({ e: 'over', won: s.won }); }
function check(s) {
  if (s.over) return;
  const G = s.goal, mine = s.u.filter(u => u.side === 0);
  const lost = mine.find(u => u.hp <= 0 && (u.key || !s.def.spare));
  if (lost) return finish(s, false, `${lost.name || UNITS[lost.kind].name} is down.`);
  if (!mine.some(u => u.hp > 0)) return finish(s, false, 'Everyone is down.');
  if (G.type === 'reach' && !heroes(s).length) return finish(s, true, G.win || 'You made it out.');
  if (G.type === 'reach' && G.any && mine.some(u => u.out)) return finish(s, true, G.win || 'You made it.');
  if (G.type === 'collect' && s.got >= (G.n || s.items.length)) return finish(s, true, G.win || 'All found.');
  if (G.type === 'spare' && s.spared >= G.n) return finish(s, true, G.win || 'Not one beast was hit.');
  if (G.type === 'defeat' && !s.u.some(u => u.side === 1 && u.hp > 0) && !(s.def.waves || []).some(w => w.turn > s.turn)) return finish(s, true, G.win || 'The field is clear.');
  if (G.type === 'defeat' && G.n && s.kills >= G.n) return finish(s, true, G.win || 'Enough of them are down.');
}

function step(s, u, dist, mv) {
  const r = reach(s, u, mv); let b = u.c, bd = dist[u.c];
  for (const [c, o] of r) if (!o.blocked && dist[c] < bd && s.t[c] !== TT.FIRE) { bd = dist[c]; b = c; }
  if (b !== u.c) walk(s, u, path(r, b));
}
function mark(s, u, c, area, dmg) {
  const g = geo(s.R);
  for (const x of area ? [c, ...g.nb[c]] : [c]) if (!s.marks.some(m => m.c === x)) s.marks.push({ c: x, by: u.id, dmg, burn: UNITS[u.kind].burn || 0 });
}

/** Enemies move, then announce their next strikes. */
function plan(s, first = true) {
  const g = geo(s.R);
  for (const u of s.u) {
    if (u.side === 0 || u.hp <= 0) continue;
    const K = UNITS[u.kind], hs = heroes(s); if (!hs.length) return;
    if (u.stun) { u.stun = 0; continue; }
    const tgt = hs.slice().sort((a, b) => g.d(a.c, u.c) - g.d(b.c, u.c))[0], dmg = Math.max(1, K.dmg - (s.easy ? 1 : 0));
    const mv = first ? 0 : K.mv;
    const graze = () => { if (first || (s.easy && rnd(s) < 0.5)) return; s.ev.push({ e: 'strike', id: u.id, from: u.c, c: tgt.c, kind: u.kind, graze: 1 }); if (s.t[tgt.c] === TT.COVER && K.ai !== 'chase') s.ev.push({ e: 'block', id: tgt.id, c: tgt.c }); else hurt(s, tgt, 1); };
    if (K.ai === 'chase') {
      if (mv && g.d(u.c, tgt.c) > 1) step(s, u, field(s, [tgt.c]), mv);
      const d = g.d(u.c, tgt.c);
      if (d <= 1) { graze(); mark(s, u, tgt.c, 0, dmg); for (const x of g.nb[u.c]) if (g.d(x, tgt.c) === 1) mark(s, u, x, 0, dmg); }
      else if (d <= K.mv) mark(s, u, tgt.c, K.relentless ? 1 : 0, dmg);
    } else if (K.ai === 'shoot' || K.ai === 'strike') {
      if (mv && (g.d(u.c, tgt.c) > K.range || (K.ai === 'shoot' && !los(s, u.c, tgt.c)))) step(s, u, field(s, [tgt.c], K.fly), mv);
      else if (rnd(s) < (K.ai === 'shoot' ? 0.6 : 0.45)) graze();
      if (g.d(u.c, tgt.c) <= K.range + (K.ai === 'strike' ? 2 : 0)) { mark(s, u, tgt.c, K.area, dmg); if (!K.area) { const nb = g.nb[tgt.c]; mark(s, u, nb[ri(s, nb.length)], 0, dmg); mark(s, u, nb[ri(s, nb.length)], 0, dmg); } }
    } else if (K.ai === 'patrol') {
      const route = u.route || [[0, 0]]; u.leg = u.leg || 0;
      let dest = cell(g, ...route[u.leg % route.length]);
      if (g.d(u.c, dest) <= 1) { u.leg++; dest = cell(g, ...route[u.leg % route.length]); }
      if (mv) step(s, u, field(s, [dest]), mv);
      if (g.d(u.c, tgt.c) <= K.range && s.t[tgt.c] !== TT.COVER) graze();
      for (let c = 0; c < g.n; c++) if (g.d(c, u.c) <= K.range && c !== u.c && s.t[c] !== TT.BLOCK && s.t[c] !== TT.COVER) mark(s, u, c, 0, dmg);
    } else if (K.ai === 'storm') {
      const n = u.n || 2;
      for (let i = 0; i < n; i++) {
        const h = hs[ri(s, hs.length)]; let c = h.c;
        if (i > 0 || first) for (let k = 0; k < 1 + ri(s, 3); k++) c = g.nb[c][ri(s, g.nb[c].length)];
        mark(s, u, c, K.area, dmg);
      }
    } else if (K.ai === 'race') {
      const gates = s.items; u.leg = u.leg || 0;
      if (mv && u.leg < gates.length) { step(s, u, field(s, [gates[u.leg].c], 1), (u.pace || 6) - (rnd(s) < (u.slow ?? 0.4) ? 1 : 0) - s.easy); if (g.d(u.c, gates[u.leg].c) <= 1) u.leg++; }
      if (u.leg >= gates.length) { s.ev.push({ e: 'note', c: u.c, text: 'Rival finishes' }); return finish(s, false, 'Your rival crossed the line first.'); }
    } else if (K.ai === 'run') {
      const route = u.route; u.leg = u.leg || 0;
      if (mv) { const dest = cell(g, ...route[u.leg % route.length]); step(s, u, field(s, [dest]), u.scared ? mv + 1 : mv - 1); u.scared = 0; if (g.d(u.c, dest) <= 1) u.leg++; }
    }
  }
}

export function endTurn(s) {
  if (s.over) return false;
  const g = geo(s.R);
  // announced strikes land
  const hit = new Set();
  for (const m of s.marks) {
    const by = U(s, m.by); if (!by || by.hp <= 0) continue;
    const o = unitAt(s, m.c);
    if (o && o.side === 0) { if (!hit.has(o.id)) { hit.add(o.id); s.ev.push({ e: 'strike', id: by.id, from: by.c, c: m.c, kind: by.kind }); hurt(s, o, m.dmg); } }
    else if (!UNITS[by.kind].ai.startsWith('patrol') && (m.burn || rnd(s) < 0.5)) s.ev.push({ e: 'strike', id: by.id, from: by.c, c: m.c, kind: by.kind, miss: 1 });
    if (m.burn && s.t[m.c] !== TT.BLOCK && s.t[m.c] !== TT.GOAL && rnd(s) < 0.35) s.t[m.c] = TT.FIRE;
  }
  s.marks = [];
  for (const u of heroes(s)) if (s.t[u.c] === TT.FIRE && !UNITS[u.kind].fly) hurt(s, u, 1, 'fire');
  s.u = s.u.filter(u => u.hp > 0 || u.side === 0);
  check(s); if (s.over) return true;
  if (s.goal.type === 'survive' && s.turn >= s.goal.turns) { finish(s, true, s.goal.win || 'You held out.'); return true; }
  if (s.limit && s.turn >= s.limit) { finish(s, false, s.def.late || 'Time ran out.'); return true; }
  s.turn++;
  for (const w of s.def.waves || []) if (w.turn === s.turn) for (const d of w.units) { const u = spawn(s, ...d); if (u) s.ev.push({ e: 'spawn', id: u.id, c: u.c }); }
  s.def.onTurn?.(s, g);
  for (const u of s.u) if (u.side === 0) { u.ap = 2; u.free = 0; u.mvLeft = 0; u.moved = 0; for (const k in u.cd) if (u.cd[k] > 0) u.cd[k]--; }
  plan(s, false);
  check(s);
  s.ev.push({ e: 'turn', n: s.turn });
  return true;
}

export function objective(s) {
  const G = s.goal;
  const left = s.limit ? ` · ${s.limit - s.turn + 1} turns left` : '';
  switch (G.type) {
    case 'reach': return (G.text || 'Reach the exit') + (G.n ? ` (${Math.min(s.got, G.n)}/${G.n})` : '') + left;
    case 'survive': return `${G.text || 'Survive'} · turn ${s.turn}/${G.turns}`;
    case 'defeat': return (G.text || 'Defeat them all') + (G.n ? ` (${s.kills}/${G.n})` : '') + left;
    case 'collect': return `${G.text || 'Collect'} (${s.got}/${G.n || s.items.length})` + left;
    case 'spare': return `${G.text || 'Fire wide'} (${s.spared}/${G.n})` + left;
  }
  return '';
}

// ------------------------------------------------------------------ autopilot (hints, tests, attract mode)
export function auto(s) {
  const g = geo(s.R), danger = new Set(s.marks.map(m => m.c));
  for (const u of heroes(s)) {
    for (let guard = 0; guard < 6 && !s.over && u.hp > 0 && !u.out; guard++) {
      const K = UNITS[u.kind]; let acted = false;
      const goals = [];
      const wantItems = s.items.filter(i => !i.got);
      if ((s.goal.type === 'collect' || (s.goal.n && s.got < s.goal.n)) && wantItems.length) goals.push(...(s.def.ordered ? [wantItems[0].c] : wantItems.map(i => i.c)));
      else if (s.goal.type === 'reach') for (let c = 0; c < g.n; c++) if (s.t[c] === TT.GOAL) goals.push(c);
      else if (s.goal.type === 'defeat') goals.push(...s.u.filter(o => o.side === 1 && o.hp > 0).map(o => o.c));
      else if (s.goal.type === 'spare') goals.push(...s.u.filter(o => o.side === 2 && o.hp > 0).map(o => o.c));
      const dist = goals.length ? field(s, goals, K.fly) : null;
      // abilities first when safe or when they remove the threat
      for (const ab of K.ab) {
        if (!canUse(s, u, ab)) continue; const A = ABIL[ab];
        if (A.aim === 'foe') {
          const ts = targets(s, u, ab).map(c => unitAt(s, c));
          const threat = ts.filter(o => s.marks.some(m => m.by === o.id && heroes(s).some(h => h.c === m.c)));
          const pickT = threat[0] || ts.sort((a, b) => a.hp - b.hp)[0];
          const safe = !danger.has(u.c) || (u.ap > 1 && canMove(u)) || (threat[0] && (A.stun || A.push || threat[0].hp <= A.dmg));
          if (safe && (s.goal.type !== 'reach' && s.goal.type !== 'survive' || threat.length || A.stun || u.moved || g.d(u.c, pickT.c) <= 2)) { use(s, u.id, ab, pickT.c); acted = true; break; }
        } else if (ab === 'gust') {
          const c = targets(s, u, ab).find(c => heroes(s).some(h => h.c === c && h.ap === 0)); if (c !== undefined) { use(s, u.id, ab, c); acted = true; break; }
        } else if (ab === 'shield') {
          const c = targets(s, u, ab).find(c => { const o = unitAt(s, c); return !o.shield && o.hp < o.max; }); if (c !== undefined) { use(s, u.id, ab, c); acted = true; break; }
        } else if ((ab === 'focus' || ab === 'forage') && u.hp <= u.max - 2 && (!danger.has(u.c) || (u.ap > 1 && canMove(u)))) { use(s, u.id, ab); acted = true; break; }
        else if ((ab === 'dash' || ab === 'boost' || ab === 'roll') && dist && s.goal.type !== 'defeat' && s.goal.type !== 'spare') { use(s, u.id, ab); acted = true; break; }
      }
      if (acted) continue;
      if (!canMove(u)) break;
      const foes = s.u.filter(o => o.side === 1 && o.hp > 0 && !UNITS[o.kind].hidden);
      const score = c => {
        let v = 0;
        if (danger.has(c)) v -= 50;
        if (s.t[c] === TT.FIRE || s.t[c] === TT.HAZARD) v -= K.fly ? 0 : 12;
        if (s.t[c] === TT.COVER) v += 2;
        if (dist) {
          if (s.goal.type === 'defeat' || s.goal.type === 'spare') v -= Math.max(0, dist[c] - 3) * 3 + (dist[c] < 2 ? 4 : 0);
          else v -= dist[c] * 4;
        } else { let m = 9; for (const f of foes) m = Math.min(m, g.d(f.c, c)); v += Math.min(m, 6) * 2 - g.ring[c] * 0.4; }
        for (const f of foes) { const F = UNITS[f.kind], d = g.d(f.c, c); if (F.ai === 'chase' && d <= F.mv + 1) v -= 8; if (F.ai === 'patrol' && d <= F.range + 1 && s.t[c] !== TT.COVER) v -= 8; if (F.ai === 'shoot' && d <= F.range && s.t[c] !== TT.COVER) v -= 3; }
        return v;
      };
      let b = u.c, bv = score(u.c) + 0.5; const R = reach(s, u);
      for (const [c, o] of R) { if (o.blocked) continue; let v = score(c); if (!K.fly) v -= path(R, c).filter(x => s.t[x] === TT.HAZARD).length * 6; if (v > bv) { bv = v; b = c; } }
      if (b === u.c) break;
      move(s, u.id, b);
    }
  }
  if (!s.over) endTurn(s);
}
