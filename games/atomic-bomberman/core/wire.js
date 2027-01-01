// Wire format between browsers and the hub referee.
import { T, BOT_LEVELS } from './tuning.js';
import { W, H, N, ARENAS, SCHEMES, WALL, NONE, wallLimit } from './arenas.js';
import { createRound, makePlayer, cellOf, PERIM, DYING, GHOST, FLY, HELD,
  concede } from './sim.js';

export const LIVE_MODE = 'arena-v2', ROOM_MODE = 'party-v2';
export const EVENTS = ['appear', 'boing', 'bonk', 'boom', 'brick', 'burnitem', 'click', 'cure', 'die', 'drop', 'end',
  'ghost', 'go', 'grab', 'haunt', 'hop', 'hurry', 'kick', 'land', 'line', 'nope', 'pick', 'punch', 'regrow', 'revive',
  'sick', 'spring', 'swap', 'throw', 'thud', 'turn', 'wall', 'warp', 'arrive', 'touchdown'];
const EV = Object.fromEntries(EVENTS.map((e, i) => [e, i]));
export const PHASES = ['intro', 'play', 'outro', 'score', 'final'];
export const A_BOMB = 0, A_ACT = 1, A_KICK = 2, A_THROW = 3, A_DIE = 4;
export const MAX_ACTIONS = 6;
export const ROUND_CHOICES = [60, 90, 120, 150, 180];
export const BOT_NAMES = ['Fizz', 'Kaboomba', 'Sparky', 'Cinder', 'Boomer', 'Tinsel', 'Scorch', 'Wick', 'Dynamo', 'Ash'];

const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
const exact = (o, keys) => o !== null && typeof o === 'object' && !Array.isArray(o) &&
  Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k));

// action = kind(3 bits) | dir(2) | cell(8)
export const packAction = (kind, cell, dir) => kind | (dir & 3) << 3 | cell << 5;
export const unpackAction = a => [a & 7, a >> 5, (a >> 3) & 3];
const validAction = a => int(a, 0, 8191) && (a & 7) <= A_DIE && (a >> 5) < N;

const INPUT = ['r', 'e', 'x', 'y', 'f', 'n', 'a'];
export function validInput(s) {
  return exact(s, INPUT) && int(s.r, 0, 1e6) && int(s.e, 0, 255) && int(s.x, 0, PERIM * 100) && int(s.y, 0, (H - 1) * 100) &&
    int(s.f, 0, 3) && int(s.n, 0, 1e7) && Array.isArray(s.a) && s.a.length <= MAX_ACTIONS && s.n >= s.a.length && s.a.every(validAction);
}
// [arena, scheme, wins, round index, walls, flags(1 ghosts, 2 revive, 4 teams), level, seats]
export function validConfig(s) {
  if (!exact(s, ['c']) || !Array.isArray(s.c) || s.c.length !== 8) return false;
  const [a, sc, w, r, wl, fl, lv, seats] = s.c;
  return int(a, -1, ARENAS.length - 1) && int(sc, 0, SCHEMES.length - 1) && int(w, 1, 9) && int(r, 0, ROUND_CHOICES.length - 1) &&
    int(wl, 0, 3) && int(fl, 0, 7) && int(lv, 0, BOT_LEVELS.length - 1) && int(seats, 2, T.maxPlayers);
}
export const packConfig = r => ({ c: [r.arena, r.scheme, r.wins, Math.max(0, ROUND_CHOICES.indexOf(r.roundSec)), r.walls,
  (r.ghosts ? 1 : 0) | (r.revive ? 2 : 0) | (r.teams ? 4 : 0), r.level, r.seats] });
export function unpackConfig({ c: [arena, scheme, wins, r, walls, fl, level, seats] }) {
  return { arena, scheme, wins, roundSec: ROUND_CHOICES[r], walls, ghosts: !!(fl & 1), revive: !!(fl & 2), teams: !!(fl & 4), level, seats };
}

// Apply one validated input to a remote-controlled bomber on the hub.
export function applyInput(m, p, s) {
  const n = p.net;
  if (!n) return;
  const fresh = Math.min(s.a.length, Math.max(0, s.n - n.ack));
  if (s.n > n.ack) n.ack = s.n;
  if (s.r !== m.serial || s.e !== p.epoch) return;
  const g = m.g;
  if (p.state === GHOST) n.rim = (s.x / 100) % PERIM;
  else { n.x = Math.min(W - 1, s.x / 100); n.y = Math.min(H - 1, s.y / 100); p.face = s.f; }
  n.fresh = true;
  for (let i = s.a.length - fresh; i < s.a.length; i++) {
    const act = unpackAction(s.a[i]);
    if (m.phase !== 'play' && m.phase !== 'outro') continue;
    if (act[0] === A_DIE) { concede(g, p, act[1]); continue; }
    if (n.queue.length < 8) n.queue.push(act);
  }
}

// ---------- snapshots ----------
const q = v => Math.round(v * 100);
const cs = v => Math.max(0, Math.round(v * 100)); // centiseconds
const ALPHA = '0123456789abcdefghijklmnopqrstuvwxyz';

export function record(log, g) {
  for (const e of g.events) {
    if (e[0] === 'nope') continue;
    log.seq++;
    log.list.push([log.seq, Math.round(g.t * 100), EV[e[0]], e[1], e[2], e[3], e[4]]);
  }
  g.events.length = 0;
  while (log.list.length > 48 || (log.list.length && g.t * 100 - log.list[0][1] > 120)) log.list.shift();
}

export function encode(m, log) {
  const g = m.g;
  let grid = '';
  for (let c = 0; c < N; c++) grid += ALPHA[g.items[c] ? 4 + g.items[c] : g.tiles[c]];
  const flames = [];
  for (let c = 0; c < N; c++) if (g.flame[c] > 0) flames.push(c, cs(g.flame[c]) * 8 + g.flameShape[c], g.flameOwner[c]);
  const bombs = g.bombs.map(b => {
    const row = [b.id, b.owner, q(b.x), q(b.y), b.kind | b.mode << 2 | (b.dir + 1) << 4 | (b.ghost ? 128 : 0) | (b.chain >= 0 ? 256 : 0),
      b.range, cs(b.fuse), cs(b.total)];
    if (b.fly) row.push(q(b.fly.x0), q(b.fly.y0), q(b.fly.x1), q(b.fly.y1), cs(b.fly.t), cs(b.fly.dur), b.fly.big ? 1 : 0);
    return row;
  });
  const players = g.players.map(p => {
    const r = p.r;
    const flags = (p.gold ? 1 : 0) | (p.kick ? 2 : 0) | (p.punch ? 4 : 0) | (p.glove ? 8 : 0) | (p.line ? 16 : 0) | (p.jelly ? 32 : 0) |
      (p.moving ? 64 : 0) | (p.trapped ? 128 : 0) | (p.held ? 256 : 0) | (r.bot ? 512 : 0) | (r.team ? 1024 : 0) | (p.auto ? 2048 : 0);
    const row = [q(p.x), q(p.y), p.face | p.state << 2 | p.lastAct << 4, flags, p.bombs | p.flame << 4 | p.skates << 8 | p.trigger << 12,
      p.sick, Math.ceil(p.sickT), cs(p.stun), cs(p.shield), cs(p.actT), p.epoch, p.net ? p.net.ack : p.ack ?? 0,
      r.wins, r.kills, r.seat, r.color,
      p.state === DYING ? cs(p.deadT) : p.state === GHOST ? q(p.rim) : 0, p.state === GHOST ? cs(p.ghostCd) : p.deathStyle, p.killer];
    if (p.air) row.push(p.air.kind, q(p.air.x0), q(p.air.y0), q(p.air.x1), q(p.air.y1), cs(p.air.t), cs(p.air.dur));
    return row;
  });
  const R = m.rules;
  return {
    s: m.serial, rd: m.round, ar: g.arena, ph: PHASES.indexOf(m.phase), pt: cs(m.phaseT), t: Math.round(g.t * 1000),
    ck: Math.round(g.clock * 10), w: g.walls, hu: (g.hurry ? 1 : 0) | (g.extrasOn ? 2 : 0) | (g.decided ? 4 : 0) | (g.tiebreak ? 8 : 0),
    wt: Math.round(g.wallT * 100), win: g.winner, ch: m.champion,
    cfg: [R.wins, R.roundSec, R.walls, (R.ghosts ? 1 : 0) | (R.revive ? 2 : 0) | (R.teams ? 4 : 0), R.scheme],
    g: grid, f: flames, b: bombs, p: players, ev: log.list,
  };
}

// Rebuild a renderable match from a snapshot, reusing objects from `prev`.
export function decode(v, prev, nameOf) {
  let m = prev;
  if (!m || m.serial !== v.s) {
    const [wins, roundSec, walls, fl, scheme] = v.cfg;
    const rules = { wins, roundSec, walls, ghosts: !!(fl & 1), revive: !!(fl & 2), teams: !!(fl & 4), scheme, arena: v.ar };
    const g = createRound({ seed: 1, arena: v.ar, rules, roster: [], empty: true });
    g.round = v.rd;
    m = { serial: v.s, round: v.rd, rules: g.rules, roster: [], g, online: true, seen: prev ? prev.seen : (v.ev.at(-1)?.[0] ?? 0), events: [] };
    g.match = m;
    g.players = v.p.map((row, i) => {
      const r = { id: i, name: '', color: row[15], bot: false, team: 0, seat: 0, wins: 0, kills: 0, deaths: 0 };
      m.roster.push(r);
      const p = makePlayer(r, 0, g.born);
      p.x = p.px = row[0] / 100; p.y = p.py = row[1] / 100; p.epoch = -1;
      return p;
    });
    m.fresh = true;
  } else m.fresh = false;
  const g = m.g;
  m.phase = PHASES[v.ph]; m.phaseT = v.pt / 100; m.champion = v.ch;
  g.t = v.t / 1000; g.clock = v.ck / 10; g.walls = v.w; g.wallT = v.wt / 100; g.wallMax = wallLimit(m.rules.walls);
  g.hurry = !!(v.hu & 1); g.extrasOn = !!(v.hu & 2); g.decided = !!(v.hu & 4); g.tiebreak = !!(v.hu & 8); g.winner = v.win;
  for (let c = 0; c < N; c++) {
    const k = ALPHA.indexOf(v.g[c]);
    const tile = k > 4 ? 0 : k;
    if (tile === 3 && g.tiles[c] !== 3) g.burn[c] = T.burnSec;
    g.tiles[c] = tile; g.items[c] = k > 4 ? k - 4 : 0;
    if (tile === WALL) g.extra[c] = NONE;
    g.flame[c] = 0; g.flameOwner[c] = -1; g.bombAt[c] = null;
  }
  for (let i = 0; i < v.f.length; i += 3) {
    const c = v.f[i];
    g.flame[c] = (v.f[i + 1] >> 3) / 100; g.flameShape[c] = v.f[i + 1] & 7; g.flameOwner[c] = v.f[i + 2];
  }
  const old = new Map(g.bombs.map(b => [b.id, b]));
  g.bombs = v.b.map(row => {
    const b = old.get(row[0]) ?? { id: row[0], x: row[2] / 100, y: row[3] / 100, age: 0 };
    const [id, owner, x, y, k, range, fuse, total] = row;
    Object.assign(b, { id, owner, tx: x / 100, ty: y / 100, kind: k & 3, mode: (k >> 2) & 3, dir: ((k >> 4) & 7) - 1,
      ghost: !!(k & 128), chain: k & 256 ? 0 : -1, range, fuse: fuse / 100, total: total / 100, fly: null });
    if (row.length > 8) b.fly = { x0: row[8] / 100, y0: row[9] / 100, x1: row[10] / 100, y1: row[11] / 100, t: row[12] / 100, dur: row[13] / 100, big: !!row[14] };
    if (b.mode < FLY) g.bombAt[cellOf(b.tx, b.ty)] = b;
    return b;
  });
  v.p.forEach((row, i) => {
    const p = g.players[i], r = p.r, fl = row[3], inv = row[4];
    p.tx = row[0] / 100; p.ty = row[1] / 100;
    p.tface = row[2] & 3; p.state = (row[2] >> 2) & 3; p.lastAct = row[2] >> 4;
    p.gold = !!(fl & 1); p.kick = !!(fl & 2); p.punch = !!(fl & 4); p.glove = !!(fl & 8); p.line = !!(fl & 16); p.jelly = !!(fl & 32);
    p.tmoving = !!(fl & 64); p.trapped = !!(fl & 128); r.bot = !!(fl & 512); r.team = fl & 1024 ? 1 : 0; p.auto = !!(fl & 2048);
    p.held = fl & 256 ? g.bombs.find(b => b.mode === HELD && b.owner === i) ?? true : null;
    p.bombs = inv & 15; p.flame = (inv >> 4) & 15; p.skates = (inv >> 8) & 15; p.trigger = inv >> 12;
    p.sick = row[5]; p.sickT = row[6]; p.stun = row[7] / 100; p.shield = row[8] / 100; p.actT = row[9] / 100;
    p.jumped = p.epoch !== row[10]; p.epoch = row[10]; p.ack = row[11];
    r.wins = row[12]; r.kills = row[13]; r.seat = row[14]; r.color = row[15];
    r.name = r.bot ? BOT_NAMES[i % BOT_NAMES.length] : nameOf(r.seat);
    if (p.state === DYING) p.deadT = row[16] / 100;
    if (p.state === GHOST) { p.trim = row[16] / 100; p.ghostCd = row[17] / 100; if (p.jumped) p.rim = p.trim; }
    else p.deathStyle = row[17];
    p.killer = row[18];
    p.air = row.length > 19 ? { kind: row[19], x0: row[20] / 100, y0: row[21] / 100, x1: row[22] / 100, y1: row[23] / 100, t: row[24] / 100, dur: row[25] / 100 } : null;
    if (p.jumped) { p.x = p.px = p.tx; p.y = p.py = p.ty; p.face = p.tface; }
  });
  for (const e of v.ev) if (e[0] > m.seen) { m.seen = e[0]; g.events.push([EVENTS[e[2]], e[3], e[4], e[5], e[6]]); }
  return m;
}
