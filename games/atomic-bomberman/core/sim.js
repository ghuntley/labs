// Atomic Bomberman rules. No DOM, no clock: the browser and the realtime hub
// both drive this with fixed steps.
import { T, FEEL } from './tuning.js';
import { W, H, N, DX, DY, idx, inside, rng, SPAWNS, ARENAS, SCHEMES, SPIRAL, wallLimit,
  EMPTY, SOLID, BRICK, BURNING, WALL, NONE, ARROW, BELT, WARP, TRAMP } from './arenas.js';

export const ITEMS = ['bomb', 'flame', 'gold', 'skate', 'kick', 'punch', 'glove', 'line', 'jelly', 'trigger', 'random', 'disease', 'plague'];
export const ITEM = Object.fromEntries(ITEMS.map((k, i) => [k, i + 1])); // 0 = nothing
export const itemName = id => ITEMS[id - 1];
export const isCurse = id => id === ITEM.disease || id === ITEM.plague;

// Count per round. Fractions are a chance of one more.
const DROPS = { bomb: 14, flame: 12, skate: 7, kick: 4, punch: 2.5, glove: 2.5, line: 2, jelly: 1.5,
  gold: 0.7, trigger: 0.8, random: 1.5, disease: 2.5, plague: 0.5 };
const LATE = new Set([ITEM.punch, ITEM.glove, ITEM.plague, ITEM.trigger, ITEM.gold]);

export const DISEASES = ['slow', 'fast', 'blocked', 'leak', 'fizzle', 'hyper', 'shortfuse', 'swap', 'reverse'];
export const SICK = Object.fromEntries(DISEASES.map((k, i) => [k, 1 << i]));
const CLASH = { slow: SICK.fast | SICK.hyper, fast: SICK.slow, hyper: SICK.slow | SICK.blocked,
  blocked: SICK.leak | SICK.hyper, leak: SICK.blocked };

export const REST = 0, SLIDE = 1, FLY = 2, HELD = 3;
export const NORMAL = 0, TRIGGER = 1, JELLY = 2;
export const ALIVE = 0, DYING = 1, GHOST = 2, OUT = 3;

const EPS = 1e-6;
export const cellOf = (x, y) => idx(Math.min(W - 1, Math.max(0, Math.round(x))), Math.min(H - 1, Math.max(0, Math.round(y))));
export const cx = c => c % W, cy = c => (c / W) | 0;
export const step = (c, d) => {
  const x = cx(c) + DX[d], y = cy(c) + DY[d];
  return inside(x, y) ? idx(x, y) : -1;
};
export const PERIM = 2 * (W + 1) + 2 * (H + 1);

// Rim coordinate -> position just outside the grid and the inward direction.
export function rimPoint(s) {
  s = ((s % PERIM) + PERIM) % PERIM;
  const a = W + 1, b = H + 1;
  if (s < a) return { x: s - 1, y: -1, d: 2 };
  s -= a;
  if (s < b) return { x: W, y: s - 1, d: 3 };
  s -= b;
  if (s < a) return { x: W - s, y: H, d: 0 };
  s -= a;
  return { x: -1, y: H - s, d: 1 };
}
export function rimNearest(x, y) {
  const a = W + 1, b = H + 1;
  const opts = [[y, x + 1], [W - 1 - x, a + y + 1], [H - 1 - y, a + b + (W - x)], [x, 2 * a + b + (H - y)]];
  opts.sort((p, q) => p[0] - q[0]);
  return opts[0][1];
}

export function makeInput() {
  return { dir: -1, alt: -1, bomb: false, act: false, hold: false };
}

export function defaultRules() {
  return { arena: -1, scheme: 0, wins: T.winsToTake, roundSec: T.roundSec, walls: T.wallDepth,
    ghosts: true, revive: T.ghostRevive, teams: false, level: 1, shuffle: true };
}

export function createMatch({ seed = 1, rules = {}, players = [], online = false } = {}) {
  const m = {
    seed: seed >>> 0, rand: rng(seed), rules: { ...defaultRules(), ...rules }, online,
    round: 0, phase: 'intro', phaseT: 0, champion: -1, lastArena: -1, serial: 0,
    roster: players.slice(0, T.maxPlayers).map((p, i) => ({
      id: i, name: p.name ?? `P${i + 1}`, color: p.color ?? i, bot: !!p.bot, level: p.level ?? rules.level ?? 1,
      team: p.team ?? i % 2, seat: p.seat ?? 0, remote: !!p.remote, wins: 0, kills: 0, deaths: 0, bonus: p.bonus ?? 0,
      left: false,
    })),
    g: null, events: [],
  };
  startRound(m);
  return m;
}

export function emit(g, type, a = 0, b = 0, c = 0, d = 0) {
  if (g.events.length < 400) g.events.push([type, a, b, c, d]);
}

function pickArena(m) {
  if (m.rules.arena >= 0 && m.rules.arena < ARENAS.length) return m.rules.arena;
  let a = m.rand.int(ARENAS.length);
  if (a === m.lastArena) a = (a + 1 + m.rand.int(ARENAS.length - 1)) % ARENAS.length;
  return a;
}

export function startRound(m) {
  m.round++;
  const arena = pickArena(m);
  m.lastArena = arena;
  const g = createRound({ seed: m.rand.int(2 ** 31), arena, rules: m.rules, roster: m.roster, online: m.online });
  g.round = m.round;
  g.match = m;
  m.g = g;
  m.phase = 'intro';
  m.phaseT = 0;
  m.events.push(['round', m.round, arena, 0, 0]);
  return g;
}

export function createRound({ seed = 1, arena = 0, rules = {}, roster = [], online = false, empty = false }) {
  rules = { ...defaultRules(), ...rules };
  const theme = ARENAS[arena] ?? ARENAS[0];
  const scheme = SCHEMES[rules.scheme] ?? SCHEMES[0];
  const rand = rng(seed);
  const g = {
    seed, rand, arena, theme, rules, online, t: 0, clock: rules.roundSec, round: 1,
    tiles: new Uint8Array(N), hidden: new Uint8Array(N), items: new Uint8Array(N),
    extra: new Uint8Array(N), extraArg: new Uint8Array(N), warpTo: new Int16Array(N).fill(-1),
    flame: new Float32Array(N), flameOwner: new Int8Array(N).fill(-1), flameShape: new Uint8Array(N),
    burn: new Float32Array(N), bombAt: new Array(N).fill(null),
    bombs: [], players: [], events: [], nextBomb: 1,
    hurry: false, walls: 0, wallT: 0, wallMax: wallLimit(rules.walls), extrasOn: true,
    regrowT: 0, decided: false, winner: -1, overT: 0, blasts: 0, chain: 0, chainT: 0, version: 0,
  };
  if (online) { g.scorch = new Float32Array(N).fill(-9); g.scorchBy = new Int8Array(N).fill(-1); }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ch = scheme.map[y][x];
    g.tiles[idx(x, y)] = ch === '#' ? SOLID : ch === ':' && !empty && rand() < scheme.density ? BRICK : EMPTY;
  }
  const pairs = {};
  for (const [x, y, kind, arg] of theme.extras) {
    const c = idx(x, y);
    g.extra[c] = kind; g.extraArg[c] = arg; g.tiles[c] = EMPTY;
    if (kind === WARP) (pairs[arg] ??= []).push(c);
  }
  for (const [a, b] of Object.values(pairs)) {
    g.warpTo[a] = b; g.warpTo[b] = a;
    for (const c of [a, b]) {
      const open = [0, 1, 2, 3].map(d => step(c, d)).filter(n => n >= 0 && g.tiles[n] !== SOLID);
      if (open.length && !open.some(n => g.tiles[n] === EMPTY)) g.tiles[rand.pick(open)] = EMPTY;
    }
  }
  // Keep arrow lanes and trampoline approaches a little more open.
  for (let c = 0; c < N; c++) {
    if (g.extra[c] === ARROW || g.extra[c] === TRAMP) {
      for (let d = 0; d < 4; d++) {
        const n = step(c, d);
        if (n >= 0 && g.tiles[n] === BRICK && (g.extra[c] === ARROW ? d === g.extraArg[c] || rand() < 0.5 : rand() < 0.6)) g.tiles[n] = EMPTY;
      }
    }
  }

  let spawns = SPAWNS.map(([x, y]) => idx(x, y));
  if (rules.teams) {
    const left = spawns.filter(c => cx(c) < 7).sort((a, b) => cx(a) - cx(b));
    const right = spawns.filter(c => cx(c) >= 7).sort((a, b) => cx(b) - cx(a));
    if (rules.shuffle) { rand.shuffle(left); rand.shuffle(right); }
    spawns = roster.map(r => (r.team ? right : left).shift() ?? (r.team ? left : right).shift());
  } else if (rules.shuffle === 'rivals') {
    // The first seat keeps a corner; everyone else is shuffled.
    spawns = [spawns[0], ...rand.shuffle(spawns.slice(1, Math.max(roster.length, 2)))];
  } else if (rules.shuffle) {
    // Shuffle within the seats in use so small games stay spread out.
    spawns = rand.shuffle(spawns.slice(0, Math.max(roster.length, 2)));
  }
  const born = { bombs: T.startBombs, flame: T.startFlame, skates: 0, ...theme.born, ...scheme.born };
  if (theme.born?.kick) born.kick = 1;
  g.born = born;
  roster.forEach((r, i) => {
    const c = spawns[i];
    g.tiles[c] = EMPTY;
    for (let d = 0; d < 4; d++) { const n = step(c, d); if (n >= 0 && g.tiles[n] === BRICK) g.tiles[n] = EMPTY; }
    const p = makePlayer(r, c, born);
    if (r.bonus) give(g, p, r.bonus, true);
    if (r.remote) attachNet(p);
    g.players.push(p);
  });
  if (!empty) hideItems(g);
  return g;
}

function hideItems(g) {
  const bricks = [];
  for (let c = 0; c < N; c++) if (g.tiles[c] === BRICK) bricks.push(c);
  g.rand.shuffle(bricks);
  const scale = Math.min(1.15, Math.max(0.6, bricks.length / 85));
  const bag = [];
  for (const [k, n] of Object.entries(DROPS)) {
    const want = n >= 4 ? n * scale : n;
    let count = Math.floor(want) + (g.rand() < want % 1 ? 1 : 0);
    while (count-- > 0) bag.push(ITEM[k]);
  }
  g.rand.shuffle(bag);
  for (let i = 0; i < bag.length && i < bricks.length; i++) g.hidden[bricks[i]] = bag[i];
}

export function makePlayer(r, c, born = { bombs: T.startBombs, flame: T.startFlame, skates: 0 }) {
  return {
    id: r.id, r, x: cx(c), y: cy(c), px: cx(c), py: cy(c), face: 2, state: ALIVE, moving: false,
    bombs: born.bombs, flame: born.flame, skates: born.skates ?? 0, gold: !!born.gold,
    kick: !!born.kick, punch: !!born.punch, glove: !!born.glove, line: !!born.line, jelly: !!born.jelly,
    trigger: born.trigger ? born.bombs : 0,
    sick: 0, sickT: 0, sickAge: 0, leakT: 0,
    input: makeInput(), held: null, air: null, stun: 0, shield: 0,
    deadT: 0, killer: -1, deathStyle: 0, cause: 0, rim: 0, ghostCd: 0, trapped: false,
    buffer: 0, iceDir: -1, iceT: 0, iceNext: -1, iceWait: 0,
    epoch: 0, net: null, lastAct: 0, actT: 0, streak: 0, streakT: -9, roundKills: 0, speedFactor: 1,
    walked: 0,
  };
}

// ---------- queries ----------
export const alive = p => p.state === ALIVE;
export const grounded = p => p.state === ALIVE && !p.air;
export const pcell = p => cellOf(p.x, p.y);
export const solid = t => t === SOLID || t === WALL;
export const rivals = (g, a, b) => a !== b && !(g.rules.teams && a.r.team === b.r.team);
export const extraAt = (g, c) => (g.extrasOn || g.extra[c] < WARP ? g.extra[c] : NONE);
export const passable = (g, c) => c >= 0 && g.tiles[c] === EMPTY && !g.bombAt[c];
export const flameRange = p => (p.sick & SICK.fizzle ? 1 : p.gold ? T.goldFlame : p.flame);
export const fuseOf = p => (p.sick & SICK.shortfuse ? T.shortFuseSec : T.fuseSec);
export function speedOf(p) {
  let s = (T.walkCellsPerSec + p.skates * T.skateCellsPerSec) * p.speedFactor;
  if (p.sick & SICK.slow) s *= T.slowDiseaseFactor;
  else if (p.sick & (SICK.fast | SICK.hyper)) s *= T.fastDiseaseFactor;
  return s;
}
export function activeBombs(g, p) {
  let n = 0;
  for (const b of g.bombs) if (b.owner === p.id && !b.ghost) n++;
  return n;
}
export function playerAt(g, c, except) {
  for (const p of g.players) if (p !== except && grounded(p) && pcell(p) === c) return p;
  return null;
}

// Cells a blast from c would cover. visit(cell, dir, kind) kind: 0 flame, 1 brick, 2 bomb, 3 item
export function blastCells(g, c, range, visit, skip = -1, throughItems = false) {
  visit(c, -1, 0, 0);
  for (let d = 0; d < 4; d++) {
    if (d === skip) continue;
    let n = c;
    for (let i = 1; i <= range; i++) {
      n = step(n, d);
      if (n < 0) break;
      const t = g.tiles[n];
      if (solid(t) || t === BURNING) break;
      if (g.bombAt[n]) { visit(n, d, 2, i); break; }
      if (t === BRICK) { visit(n, d, 1, i); break; }
      if (g.items[n] && !throughItems) { visit(n, d, 3, i); break; }
      visit(n, d, 0, i);
    }
  }
}

// ---------- movement (shared with client prediction) ----------
// Moves body {x,y} up to dist along d. Returns distance travelled.
export function walk(body, d, dist, open, assist = FEEL.cornerAssist ? T.cornerAssistCells : 0) {
  const horiz = d === 1 || d === 3;
  const sgn = horiz ? DX[d] : DY[d];
  let a = horiz ? body.x : body.y, b = horiz ? body.y : body.x;
  const at = (ca, cb) => (horiz ? (inside(ca, cb) ? idx(ca, cb) : -1) : (inside(cb, ca) ? idx(cb, ca) : -1));
  const ok = (ca, cb) => { const c = at(ca, cb); return c >= 0 && open(c); };
  let left = dist, moved = 0, guard = 0;
  while (left > EPS && guard++ < 12) {
    const ca = Math.round(a), cb = Math.round(b);
    const fwd = (a - ca) * sgn, side = b - cb;
    const ahead = ok(ca + sgn, cb);
    if (fwd < -EPS || ahead) {
      // Travel to the next centre, or to the cell edge when passing through.
      const room = fwd < -EPS ? -fwd : 0.5 - fwd + 1e-4;
      const s = Math.min(left, room);
      a += s * sgn;
      if (Math.abs(side) > EPS) {
        const k = Math.min(Math.abs(side), s * T.cornerSlideFactor);
        b -= Math.sign(side) * k;
        if (Math.abs(b - cb) < EPS) b = cb;
      }
      if (fwd < -EPS && s >= room - EPS) a = ca;
      left -= s; moved += s;
      continue;
    }
    // Blocked ahead. Slide toward the open lane on the side we lean to.
    const lane = Math.abs(side) > EPS ? Math.sign(side) : 0;
    if (lane && 1 - Math.abs(side) <= assist + EPS && ok(ca, cb + lane) && ok(ca + sgn, cb + lane)) {
      const s = Math.min(left, 0.5 - side * lane + 1e-4);
      b += s * lane; left -= s; moved += s;
      continue;
    }
    if (fwd > EPS) {
      const s = Math.min(left, fwd);
      a -= s * sgn; left -= s; moved += s;
      if (Math.abs(a - ca) < EPS) a = ca;
      continue;
    }
    break;
  }
  if (horiz) { body.x = a; body.y = b; } else { body.y = a; body.x = b; }
  return moved;
}

// Can the body make progress in direction d?
export function canGo(body, d, open) {
  const probe = { x: body.x, y: body.y };
  if (walk(probe, d, 0.05, open) <= EPS) return false;
  // Being nudged back to a centre doesn't count as progress.
  return (probe.x - body.x) * DX[d] + (probe.y - body.y) * DY[d] >= -EPS;
}

// Choose between the newest and an older held direction.
export function chooseDir(body, dir, alt, open, kickable) {
  if (dir < 0 || alt < 0 || alt === dir || !FEEL.diagonalAssist) return dir;
  if (canGo(body, dir, open) || kickable?.(dir)) return dir;
  return canGo(body, alt, open) ? alt : dir;
}

// ---------- items ----------
function freeCell(g, avoidPlayers = 0) {
  for (let i = 0; i < 80; i++) {
    const c = g.rand.int(N);
    if (g.tiles[c] !== EMPTY || g.items[c] || g.bombAt[c] || g.flame[c] > 0 || g.extra[c] >= WARP) continue;
    if (g.players.some(p => grounded(p) && Math.abs(p.x - cx(c)) + Math.abs(p.y - cy(c)) <= avoidPlayers + 0.5)) continue;
    return c;
  }
  return -1;
}
export function scatter(g, item) {
  const c = freeCell(g, 1);
  if (c >= 0) { g.items[c] = item; emit(g, 'appear', c, item); }
  return c;
}

function inventory(g, p) {
  const b = g.born ?? { bombs: T.startBombs, flame: T.startFlame, skates: 0 };
  const out = [];
  for (let i = b.bombs; i < p.bombs; i++) out.push(ITEM.bomb);
  for (let i = b.flame; i < p.flame; i++) out.push(ITEM.flame);
  for (let i = b.skates ?? 0; i < p.skates; i++) out.push(ITEM.skate);
  for (const k of ['gold', 'kick', 'punch', 'glove', 'line', 'jelly']) if (p[k] && !b[k]) out.push(ITEM[k]);
  if (p.trigger > 0 && !b.trigger) out.push(ITEM.trigger);
  return out;
}
function take(p, item) {
  const k = itemName(item);
  if (k === 'bomb') p.bombs--;
  else if (k === 'flame') p.flame--;
  else if (k === 'skate') p.skates--;
  else if (k === 'trigger') p.trigger = 0;
  else p[k] = false;
}
function eject(g, p, k, quiet) {
  if (!p[k]) return;
  p[k] = k === 'trigger' ? 0 : false;
  if (!quiet) scatter(g, ITEM[k]);
}

export function give(g, p, item, quiet = false) {
  let k = itemName(item);
  if (k === 'random') {
    const pool = ITEMS.filter(n => n !== 'random' && n !== 'plague' && n !== 'disease');
    k = g.rand.pick(pool);
    item = ITEM[k];
  }
  if (!quiet && p.sick && !isCurse(item) && g.rand() < T.diseaseCureChance) cure(g, p);
  switch (k) {
    case 'bomb': p.bombs = Math.min(T.maxBombs, p.bombs + 1); break;
    case 'flame': p.flame = Math.min(T.maxFlame, p.flame + 1); break;
    case 'skate': p.skates = Math.min(T.maxSkates, p.skates + 1); break;
    case 'gold': case 'kick': p[k] = true; break;
    case 'punch': eject(g, p, 'trigger', quiet); p.punch = true; break;
    case 'glove': eject(g, p, 'line', quiet); p.glove = true; break;
    case 'line': eject(g, p, 'glove', quiet); p.line = true; break;
    case 'jelly': eject(g, p, 'trigger', quiet); p.jelly = true; break;
    case 'trigger': eject(g, p, 'punch', quiet); eject(g, p, 'jelly', quiet); p.trigger = Math.max(2, p.bombs); break;
    case 'disease': infect(g, p, 1); break;
    case 'plague': infect(g, p, T.superDiseaseCount); break;
  }
  return item;
}
function cure(g, p) {
  p.sick = 0; p.sickT = 0;
  emit(g, 'cure', p.id);
}
export function infect(g, p, count = 1, forced) {
  let got = 0;
  for (let i = 0; i < count; i++) {
    let options = DISEASES.filter(n => !(p.sick & SICK[n]) && !((CLASH[n] ?? 0) & p.sick));
    if (count > 1) options = options.filter(n => n !== 'swap' && !(p.r.bot && n === 'reverse'));
    const name = forced ?? g.rand.pick(options.length ? options : ['fizzle']);
    got |= SICK[name];
    if (name === 'swap') {
      const others = g.players.filter(q => q !== p && grounded(q));
      if (others.length) {
        const q = g.rand.pick(others);
        [p.x, q.x] = [q.x, p.x]; [p.y, q.y] = [q.y, p.y];
        relocate(p); relocate(q);
        emit(g, 'swap', p.id, q.id);
      }
      continue;
    }
    p.sick |= SICK[name];
  }
  if (p.sick) { p.sickT = T.diseaseSec; p.sickAge = 0; }
  emit(g, 'sick', p.id, got);
  return got;
}
function relocate(p) {
  p.px = p.x; p.py = p.y; p.epoch = (p.epoch + 1) & 255; p.iceT = 0;
  if (p.net) { p.net.x = p.x; p.net.y = p.y; p.net.fresh = false; p.net.heat = 0; p.net.err = 0; p.net.queue.length = 0; }
}

// ---------- bombs ----------
export function placeBomb(g, p, c, delay = 0) {
  if (g.bombs.length >= T.maxLiveBombs) return null;
  let kind = p.jelly ? JELLY : NORMAL;
  if (p.trigger > 0) { kind = TRIGGER; p.trigger--; }
  const b = {
    id: g.nextBomb++, owner: p.id, credit: p.id, x: cx(c), y: cy(c), px: cx(c), py: cy(c),
    kind, range: flameRange(p), fuse: kind === TRIGGER ? T.triggerTimeoutSec : fuseOf(p) + delay,
    total: kind === TRIGGER ? T.triggerTimeoutSec : fuseOf(p) + delay,
    mode: REST, dir: -1, stop: false, fly: null, chain: -1, from: -1, ghost: false, kicker: -1, age: 0, hops: 0, dead: false,
  };
  g.bombs.push(b);
  g.bombAt[c] = b;
  g.version++;
  if (g.flame[c] > 0) ignite(b, g.flameOwner[c], -1);
  return b;
}
function ignite(b, credit, from) {
  if (b.chain >= 0) return;
  b.chain = T.chainDelaySec;
  b.from = from;
  if (credit >= 0) b.credit = credit;
}
function unseat(g, b) {
  const c = cellOf(b.x, b.y);
  if (g.bombAt[c] === b) g.bombAt[c] = null;
}
function removeBomb(g, b) {
  unseat(g, b);
  b.dead = true;
  const i = g.bombs.indexOf(b);
  if (i >= 0) g.bombs.splice(i, 1);
  g.version++;
}
function setFlame(g, c, owner, shape) {
  g.flame[c] = T.flameSec;
  if (g.scorch) { g.scorch[c] = g.t; g.scorchBy[c] = owner; }
  g.flameOwner[c] = owner;
  g.flameShape[c] = shape;
}

// Flame shapes: 0 centre, 1 vertical, 2 horizontal, 3+d tip pointing d.
export function explode(g, b) {
  if (b.dead) return;
  const c = cellOf(b.x, b.y);
  removeBomb(g, b);
  const owner = b.credit;
  const reach = [0, 0, 0, 0];
  if (g.items[c]) burnItem(g, c);
  setFlame(g, c, owner, 0);
  for (let d = 0; d < 4; d++) {
    if (d === b.from) continue;
    let n = c;
    for (let i = 1; i <= b.range; i++) {
      n = step(n, d);
      if (n < 0) break;
      const t = g.tiles[n];
      if (solid(t) || t === BURNING) break;
      const other = g.bombAt[n];
      if (other) { ignite(other, owner, (d + 2) % 4); other.chained = true; break; }
      if (t === BRICK) { burnBrick(g, n); break; }
      if (g.items[n]) { burnItem(g, n); break; }
      const keep = g.flame[n] > 0 && g.flameShape[n] === 0;
      setFlame(g, n, owner, keep ? 0 : i === b.range ? 3 + d : d % 2 ? 2 : 1);
      reach[d] = i;
    }
  }
  g.blasts++;
  g.chain = g.chainT > 0 ? g.chain + 1 : 1;
  g.chainT = 0.35;
  emit(g, 'boom', c, reach[0] | reach[1] << 4 | reach[2] << 8 | reach[3] << 12, owner, (b.chained ? 1 : 0) | (b.range >= T.goldFlame ? 2 : 0) | Math.min(g.chain, 60) << 2);
}
function burnBrick(g, c) {
  g.tiles[c] = BURNING;
  g.burn[c] = T.burnSec;
  const item = g.hidden[c];
  if (LATE.has(item) && g.t < T.lateItemsSec) {
    for (let i = 0; i < 40; i++) {
      const o = g.rand.int(N);
      if (g.tiles[o] === BRICK && !LATE.has(g.hidden[o])) {
        g.hidden[c] = g.hidden[o]; g.hidden[o] = item; break;
      }
    }
  }
  g.version++;
  emit(g, 'brick', c);
}
function burnItem(g, c) {
  emit(g, 'burnitem', c, g.items[c]);
  g.items[c] = 0;
}

function slideFree(g, c, b) {
  return c >= 0 && g.tiles[c] === EMPTY && (!g.bombAt[c] || g.bombAt[c] === b) && extraAt(g, c) !== WARP && !playerAt(g, c);
}
export function canKick(g, p, d, at = -1) {
  if (!p.kick || d < 0) return null;
  const c = at >= 0 ? at : pcell(p);
  const fwd = (p.x - cx(c)) * DX[d] + (p.y - cy(c)) * DY[d];
  if (at < 0 && fwd < -0.08) return null;
  const n = step(c, d);
  const b = n >= 0 ? g.bombAt[n] : null;
  if (!b || b.chain >= 0) return null;
  if (b.mode === SLIDE && b.dir === d) return null;
  const beyond = step(n, d);
  if (beyond < 0) return null;
  if (g.flame[beyond] > 0 && g.tiles[beyond] === EMPTY) return b;
  return slideFree(g, beyond, b) ? b : null;
}
export function kickBomb(g, p, d, at = -1) {
  const b = canKick(g, p, d, at);
  if (!b) return false;
  const c = cellOf(b.x, b.y);
  b.x = cx(c); b.y = cy(c);
  b.mode = SLIDE; b.dir = d; b.stop = false; b.kicker = p.id;
  p.lastAct = 1; p.actT = 0.25;
  g.version++;
  emit(g, 'kick', p.id, c, d);
  return true;
}

export function launch(g, b, d, cells = T.throwCells, fromX, fromY) {
  unseat(g, b);
  const c = cellOf(b.x, b.y);
  b.x = cx(c); b.y = cy(c);
  b.mode = FLY; b.dir = d; b.hops = 0; b.stop = false;
  b.fly = { x0: fromX ?? b.x, y0: fromY ?? b.y, x1: b.x + DX[d] * cells, y1: b.y + DY[d] * cells, t: 0, dur: T.throwSec, big: true };
  g.version++;
}
const wrap = (v, n) => ((v % n) + n) % n;

function updateFly(g, b, dt) {
  const f = b.fly;
  f.t += dt;
  const k = Math.min(1, f.t / f.dur);
  b.x = f.x0 + (f.x1 - f.x0) * k;
  b.y = f.y0 + (f.y1 - f.y0) * k;
  if (k < 1) return;
  const tx = wrap(f.x1, W), ty = wrap(f.y1, H);
  const c = idx(tx, ty);
  b.x = tx; b.y = ty;
  const victim = playerAt(g, c);
  if (victim) bonk(g, victim, b);
  const free = g.tiles[c] === EMPTY && !g.bombAt[c] && !g.items[c] && extraAt(g, c) !== WARP && !victim;
  if (free) {
    b.mode = REST; b.fly = null; b.dir = -1; b.px = b.x; b.py = b.y;
    g.bombAt[c] = b; g.version++;
    emit(g, 'land', c, b.kind);
    if (g.flame[c] > 0) ignite(b, g.flameOwner[c], -1);
    return;
  }
  if (++b.hops > T.maxHops) {
    const o = freeCell(g);
    if (o < 0) { removeBomb(g, b); return; }
    b.fly = { x0: tx, y0: ty, x1: cx(o), y1: cy(o), t: 0, dur: T.throwSec, big: true };
    return;
  }
  if (b.kind === JELLY && g.rand() < T.jellyTurnChance) b.dir = (b.dir + (g.rand() < 0.5 ? 1 : 3)) % 4;
  b.fly = { x0: tx, y0: ty, x1: tx + DX[b.dir], y1: ty + DY[b.dir], t: 0, dur: T.hopSec, big: false };
  emit(g, 'hop', c, b.kind);
}
function bonk(g, p, b) {
  if (p.stun > 0) return;
  p.stun = T.bonkStunSec;
  if (p.held) throwHeld(g, p);
  const inv = g.rand.shuffle(inventory(g, p));
  const n = Math.min(inv.length, T.bonkDropsMin + g.rand.int(T.bonkDropsMax - T.bonkDropsMin + 1));
  for (let i = 0; i < n; i++) { take(p, inv[i]); scatter(g, inv[i]); }
  emit(g, 'bonk', p.id, n, b.owner);
}

function updateSlide(g, b, dist, belt = false) {
  let guard = 0;
  while (dist > EPS && guard++ < 6 && !b.dead) {
    const c = cellOf(b.x, b.y);
    const d = b.dir;
    const fwd = (b.x - cx(c)) * DX[d] + (b.y - cy(c)) * DY[d];
    if (fwd < -EPS) {
      const s = Math.min(dist, -fwd);
      b.x += DX[d] * s; b.y += DY[d] * s; dist -= s;
      if (s >= -fwd - EPS) { b.x = cx(c); b.y = cy(c); }
      continue;
    }
    if (fwd <= EPS) {
      if (b.stop) { halt(g, b); return; }
      if (!belt && g.extra[c] === ARROW && g.extraArg[c] !== d) { b.dir = g.extraArg[c]; emit(g, 'turn', c, b.dir); continue; }
      if (belt) {
        if (g.extra[c] !== BELT) { b.dir = -1; return; }
        b.dir = g.extraArg[c];
      }
      const n = step(c, b.dir);
      if (n >= 0 && g.flame[n] > 0 && !g.bombAt[n]) { ignite(b, g.flameOwner[n], -1); halt(g, b); return; }
      if (!slideFree(g, n, b)) {
        if (!belt && b.kind === JELLY) {
          b.dir = (b.dir + 2) % 4;
          emit(g, 'boing', c);
          if (!slideFree(g, step(c, b.dir), b)) { halt(g, b); return; }
          continue;
        }
        halt(g, b); return;
      }
    }
    const s = Math.min(dist, 0.5 - fwd + 1e-4);
    b.x += DX[b.dir] * s; b.y += DY[b.dir] * s; dist -= s;
    const nc = cellOf(b.x, b.y);
    if (nc !== c) {
      if (g.bombAt[c] === b) g.bombAt[c] = null;
      g.bombAt[nc] = b; g.version++;
      if (g.items[nc]) burnItem(g, nc);
      if (g.flame[nc] > 0) { b.x = cx(nc); b.y = cy(nc); ignite(b, g.flameOwner[nc], -1); halt(g, b); return; }
    }
  }
}
function halt(g, b) {
  const c = cellOf(b.x, b.y);
  if (b.mode === SLIDE) { emit(g, 'thud', c); g.version++; }
  b.mode = REST; b.dir = -1; b.stop = false;
  b.x = cx(c); b.y = cy(c);
}

// ---------- actions ----------
function nearCell(g, p, at) {
  const c = pcell(p);
  return at >= 0 && at < N && at !== c && Math.abs(cx(at) - cx(c)) + Math.abs(cy(at) - cy(c)) <= 2 && g.tiles[at] === EMPTY ? at : c;
}
export function pressBomb(g, p, at = -1) {
  if (g.decided) return false;
  if (p.state === GHOST) return ghostThrow(g, p);
  if (!grounded(p) || p.stun > 0 || p.held) return false;
  if (p.sick & SICK.blocked) { emit(g, 'nope', p.id); return false; }
  const c = nearCell(g, p, at);
  const here = g.bombAt[c];
  if (here && here.owner === p.id && here.chain < 0 && here.mode === REST) {
    if (p.glove) {
      unseat(g, here);
      here.mode = HELD; p.held = here; g.version++;
      emit(g, 'grab', p.id);
      return true;
    }
    if (p.line) return dropLine(g, p, c);
  }
  if (here || g.tiles[c] !== EMPTY || extraAt(g, c) === WARP) {
    if (here && here.owner !== p.id) emit(g, 'nope', p.id);
    return false;
  }
  if (activeBombs(g, p) >= p.bombs) {
    if (FEEL.bombBuffer && !p.r.bot && !p.net) p.buffer = T.bombBufferSec;
    emit(g, 'nope', p.id);
    return false;
  }
  const b = placeBomb(g, p, c);
  if (!b) return false;
  p.buffer = 0;
  emit(g, 'drop', p.id, c, b.kind, activeBombs(g, p));
  return true;
}
function dropLine(g, p, c) {
  let n = c, count = 0;
  while (activeBombs(g, p) < p.bombs) {
    n = step(n, p.face);
    if (!passable(g, n) || g.items[n] || playerAt(g, n) || extraAt(g, n) === WARP) break;
    if (!placeBomb(g, p, n, (count + 1) * T.lineStaggerSec)) break;
    count++;
  }
  if (count) emit(g, 'line', p.id, c, p.face, count); else emit(g, 'nope', p.id);
  return count > 0;
}
export function throwHeld(g, p) {
  const b = p.held;
  if (!b) return;
  p.held = null;
  b.x = p.x; b.y = p.y;
  b.fuse = b.total;
  launch(g, b, p.face, T.throwCells, p.x, p.y);
  p.lastAct = 3; p.actT = 0.3;
  emit(g, 'throw', p.id, p.face);
}
export function punchTarget(g, p, at = -1) {
  if (!p.punch) return null;
  const c = at >= 0 ? at : pcell(p);
  const n = step(c, p.face);
  const b = n >= 0 ? g.bombAt[n] : null;
  return b && b.chain < 0 ? b : null;
}
export function pressAct(g, p, at = -1) {
  if (g.decided) return false;
  if (p.state === GHOST) return ghostThrow(g, p);
  if (!grounded(p) || p.stun > 0) return false;
  let did = false;
  const target = punchTarget(g, p, at);
  if (target) {
    launch(g, target, p.face);
    p.lastAct = 2; p.actT = 0.3;
    emit(g, 'punch', p.id, p.face);
    did = true;
  }
  if (p.kick) for (const b of g.bombs) {
    if (b !== target && b.mode === SLIDE && b.kind !== JELLY && (b.kicker === p.id || b.owner === p.id)) { b.stop = true; did = true; }
  }
  const trig = g.bombs.find(b => b.owner === p.id && b.kind === TRIGGER && b.mode <= SLIDE && b.chain < 0);
  if (trig) {
    emit(g, 'click', p.id);
    explode(g, trig);
    did = true;
  }
  if (!did) emit(g, 'nope', p.id, 1);
  return did;
}

// Where a ghost's throw would land.
export function ghostTarget(g, s) {
  const r = rimPoint(s);
  let x = Math.min(W - 1, Math.max(0, Math.round(r.x))), y = Math.min(H - 1, Math.max(0, Math.round(r.y)));
  let depth = 0, entered = false;
  for (let i = 0; i < 15; i++, x += DX[r.d], y += DY[r.d]) {
    if (!inside(x, y)) break;
    const t = g.tiles[idx(x, y)];
    if (t === WALL) { if (entered) break; continue; }
    entered = true;
    if (++depth >= T.ghostThrowCells) break;
  }
  x = Math.min(W - 1, Math.max(0, x)); y = Math.min(H - 1, Math.max(0, y));
  return { x, y, d: r.d, from: r };
}
function ghostThrow(g, p) {
  if (g.walls > 120) return false;
  if (p.ghostCd > 0 || g.bombs.length >= T.maxLiveBombs || g.bombs.some(b => b.ghost && b.owner === p.id)) {
    if (!p.r.bot) emit(g, 'nope', p.id);
    return false;
  }
  const t = ghostTarget(g, p.rim);
  const b = {
    id: g.nextBomb++, owner: p.id, credit: p.id, x: t.x, y: t.y, px: t.from.x, py: t.from.y,
    kind: NORMAL, range: T.ghostFlame, fuse: T.fuseSec, total: T.fuseSec,
    mode: FLY, dir: t.d, stop: false, chain: -1, from: -1, ghost: true, kicker: -1, age: 0, hops: 0, dead: false,
    fly: { x0: t.from.x, y0: t.from.y, x1: t.x, y1: t.y, t: 0, dur: T.throwSec + 0.15, big: true },
  };
  b.x = t.from.x; b.y = t.from.y;
  g.bombs.push(b);
  p.ghostCd = p.r.bot ? T.botGhostCooldownSec : T.ghostCooldownSec;
  p.lastAct = 3; p.actT = 0.3;
  emit(g, 'haunt', p.id, idx(t.x, t.y));
  return true;
}

// ---------- death ----------
export function kill(g, p, killer = -1, cause = 0) {
  if (p.state !== ALIVE) return;
  if (p.held) { const b = p.held; p.held = null; b.x = p.x; b.y = p.y; launch(g, b, p.face, 1); }
  p.state = DYING; p.deadT = 0; p.killer = killer; p.cause = cause; p.air = null;
  p.deathStyle = cause === 1 ? T.deathStyles : g.rand.int(T.deathStyles);
  p.sick = 0; p.sickT = 0; p.buffer = 0; p.moving = false; p.trapped = false;
  p.r.deaths++;
  for (const b of g.bombs) if (b.owner === p.id && b.kind === TRIGGER) { b.kind = NORMAL; b.fuse = b.total = T.fuseSec; }
  const k = g.players[killer];
  let streak = 0;
  if (k === p) p.r.kills = Math.max(-99, p.r.kills - 1);
  else if (k && rivals(g, k, p)) {
    k.r.kills = Math.min(999, k.r.kills + 1);
    k.roundKills++;
    k.streak = g.t - k.streakT < 2.5 ? k.streak + 1 : 1;
    k.streakT = g.t;
    streak = k.streak;
  }
  emit(g, 'die', p.id, killer, p.deathStyle, streak);
  if (k && k !== p && k.state === GHOST && g.rules.revive && !g.decided && cause === 0 && rivals(g, k, p)) revive(g, k, pcell(p));
}
function revive(g, k, c) {
  const keep = { input: k.input, net: k.net, epoch: k.epoch, streak: k.streak, streakT: k.streakT, roundKills: k.roundKills, speedFactor: k.speedFactor, brain: k.brain };
  Object.assign(k, makePlayer(k.r, c, g.born), keep);
  k.shield = T.reviveShieldSec;
  relocate(k);
  emit(g, 'revive', k.id, c);
}

// ---------- per-player update ----------
function enterExtras(g, p, before) {
  const c = pcell(p);
  if (c === before || !g.extrasOn) return;
  const e = g.extra[c];
  if (e === WARP) {
    const to = g.warpTo[c];
    p.air = { kind: WARP, x0: cx(c), y0: cy(c), x1: cx(to), y1: cy(to), t: 0, dur: T.warpSec };
    p.x = cx(c); p.y = cy(c);
    emit(g, 'warp', p.id, c, to);
  } else if (e === TRAMP) {
    const opts = [];
    const R = T.trampolineRadiusCells;
    for (let y = cy(c) - R; y <= cy(c) + R; y++) for (let x = cx(c) - R; x <= cx(c) + R; x++) {
      if (!inside(x, y)) continue;
      const o = idx(x, y);
      if (passable(g, o) && g.extra[o] < WARP && g.flame[o] <= 0 && Math.abs(x - cx(c)) + Math.abs(y - cy(c)) >= 2) opts.push(o);
    }
    if (!opts.length) return;
    const to = g.rand.pick(opts);
    p.air = { kind: TRAMP, x0: p.x, y0: p.y, x1: cx(to), y1: cy(to), t: 0, dur: T.trampolineSec };
    emit(g, 'spring', p.id, c, to);
  }
}
function updateAir(g, p, dt) {
  const a = p.air;
  a.t += dt;
  const k = Math.min(1, a.t / a.dur);
  if (a.kind === WARP) {
    if (k >= 0.5 && (p.x !== a.x1 || p.y !== a.y1)) { p.x = a.x1; p.y = a.y1; p.px = p.x; p.py = p.y; }
  } else {
    p.x = a.x0 + (a.x1 - a.x0) * k; p.y = a.y0 + (a.y1 - a.y0) * k;
  }
  if (k >= 1) {
    let c = cellOf(a.x1, a.y1);
    if (g.tiles[c] !== EMPTY) {
      const o = freeCell(g);
      if (o >= 0) c = o;
    }
    p.x = cx(c); p.y = cy(c); p.air = null;
    relocate(p);
    emit(g, a.kind === WARP ? 'arrive' : 'touchdown', p.id, c);
  }
}

export function steer(g, p, dt, open) {
  const inp = p.input;
  let dir = inp.dir, alt = inp.alt;
  if (p.sick & SICK.reverse && !p.r.bot) {
    if (dir >= 0) dir = (dir + 2) % 4;
    if (alt >= 0) alt = (alt + 2) % 4;
  }
  const kickable = d => !!canKick(g, p, d);
  let d = chooseDir(p, dir, alt, open, kickable);
  if (g.theme.ice && !p.r.bot) d = iceSteer(p, d, dt);
  return d;
}
function iceSteer(p, d, dt) {
  if (d >= 0) {
    if (p.iceDir >= 0 && d !== p.iceDir && p.iceT > 0) {
      if (p.iceNext !== d) { p.iceNext = d; p.iceWait = T.iceTurnDelaySec; }
      p.iceWait -= dt;
      if (p.iceWait > 0) return p.iceDir;
    }
    p.iceDir = d; p.iceT = T.iceSlideSec; p.iceNext = -1;
    return d;
  }
  if (p.iceT > 0 && p.iceDir >= 0) {
    p.iceT -= dt;
    return p.iceDir;
  }
  p.iceDir = -1;
  return -1;
}

// Shared locomotion for local players and client prediction.
export function locomote(g, p, dt, open) {
  const d = steer(g, p, dt, open);
  const c = pcell(p);
  const belt = g.extra[c] === BELT ? g.extraArg[c] : -1;
  let moved = 0;
  p.moving = false;
  if (d >= 0) {
    let speed = speedOf(p);
    if (belt === d) speed += T.beltCellsPerSec;
    else if (belt === (d + 2) % 4) speed = Math.max(1, speed - T.beltCellsPerSec);
    if (g.theme.ice && p.input.dir < 0 && !p.r.bot) speed *= 0.35 + 0.65 * Math.max(0, p.iceT / T.iceSlideSec);
    p.face = d;
    moved = walk(p, d, speed * dt, open);
    p.moving = moved > EPS;
    p.walked += moved;
    if (!p.moving) {
      if (g.theme.ice) p.iceT = 0;
      if (belt >= 0) walk(p, belt, T.beltCellsPerSec * dt, open, 0.5);
    }
  } else if (belt >= 0) {
    walk(p, belt, T.beltCellsPerSec * dt, open, 0.5);
  }
  return d;
}

function burnCheck(g, p, dt) {
  if (p.shield > 0) return;
  const c = pcell(p);
  if (g.flame[c] > 0) {
    if (p.net) {
      // Remote players judge their own hits; the hub only enforces lingering.
      p.net.heat += dt;
      if (p.net.heat >= T.netLagGraceSec) kill(g, p, g.flameOwner[c]);
      return;
    }
    kill(g, p, g.flameOwner[c]);
  } else if (p.net) p.net.heat = 0;
}

export function attachNet(p) {
  p.net = { x: p.x, y: p.y, rim: p.rim, fresh: false, budget: T.netSlackCells, heat: 0, idle: 1, err: 0, ack: p.net?.ack ?? p.ack ?? 0, queue: [] };
  p.epoch = (p.epoch + 1) & 255;
  p.speedFactor = 1;
  p.input = makeInput();
}
export function detachNet(p) {
  p.ack = p.net?.ack ?? 0;
  p.net = null; p.input = makeInput(); delete p.brain;
}

// A remote player reports standing in fire. Accept it if that cell burned lately.
export function concede(g, p, c) {
  if (!grounded(p) || p.shield > 0 || c < 0 || c >= N) return false;
  const here = pcell(p);
  if (Math.abs(cx(c) - cx(here)) + Math.abs(cy(c) - cy(here)) > 3) return false;
  let at = -1;
  for (const k of [c, here, step(c, 0), step(c, 1), step(c, 2), step(c, 3)]) {
    if (k >= 0 && g.scorch && g.t - g.scorch[k] < 1.5) { at = k; break; }
  }
  if (at < 0) return false;
  if (g.tiles[c] === EMPTY) { p.x = cx(c); p.y = cy(c); }
  kill(g, p, g.scorchBy[at]);
  return true;
}

// Next cell on a short legal route, for reconciling remote movement.
function routeStep(from, to, open) {
  const prev = new Map([[from, -1]]);
  const q = [from];
  for (let i = 0; i < q.length && i < 40; i++) {
    const c = q[i];
    if (c === to) {
      let k = c;
      while (prev.get(k) !== from) k = prev.get(k);
      return k;
    }
    for (let d = 0; d < 4; d++) {
      const n = step(c, d);
      if (n >= 0 && !prev.has(n) && open(n)) { prev.set(n, c); q.push(n); }
    }
  }
  return -1;
}

function followNet(g, p, dt) {
  const n = p.net;
  const rate = speedOf(p) * T.netSpeedFactor + T.beltCellsPerSec;
  n.budget = Math.min(T.netSlackCells + rate * 0.25, n.budget + rate * dt);
  if (!n.fresh) { p.moving = false; return; }
  // Bombs dropped a moment ago weren't on the remote screen yet.
  const open = c => g.tiles[c] === EMPTY && (!g.bombAt[c] || g.bombAt[c].age < 0.6);
  let moved = 0;
  for (let i = 0; i < 6 && n.budget > EPS; i++) {
    const here = pcell(p), there = cellOf(n.x, n.y);
    let tx = n.x, ty = n.y;
    if (here !== there) {
      const nx = routeStep(here, there, open);
      if (nx < 0) { tx = Math.max(cx(here) - 0.49, Math.min(cx(here) + 0.49, tx)); ty = Math.max(cy(here) - 0.49, Math.min(cy(here) + 0.49, ty)); }
      else if (nx !== there || (Math.abs(n.x - p.x) > 0.05 && Math.abs(n.y - p.y) > 0.05)) {
        // Head just across the edge into the next cell.
        tx = cx(here) + (cx(nx) - cx(here)) * 0.55; ty = cy(here) + (cy(nx) - cy(here)) * 0.55;
        if (cx(nx) === cx(here) && Math.abs(p.x - tx) > 0.3) ty = p.y;
        else if (cy(nx) === cy(here) && Math.abs(p.y - ty) > 0.3) tx = p.x;
      }
    }
    const dx = tx - p.x, dy = ty - p.y, len = Math.hypot(dx, dy);
    if (len < 1e-3) break;
    const s = Math.min(len, n.budget);
    p.x += dx / len * s; p.y += dy / len * s;
    n.budget -= s; moved += s;
    const c = pcell(p);
    if (g.items[c]) pickup(g, p, c);
    if (c !== here) break; // let extras trigger on this cell
  }
  p.walked += moved;
  if (moved > EPS) n.idle = 0; else n.idle += dt;
  p.moving = n.idle < 0.2;
  // If the hub and client disagree for long, pull the client back.
  const err = Math.abs(n.x - p.x) + Math.abs(n.y - p.y);
  n.err = err > 1.0 ? n.err + dt : 0;
  if (n.err > 0.7) { n.err = 0; relocate(p); }
}

function pickup(g, p, c) {
  const item = g.items[c];
  if (!item) return;
  g.items[c] = 0;
  const got = give(g, p, item);
  emit(g, 'pick', p.id, got, c, item === ITEM.random ? 1 : 0);
}

function updateGhost(g, p, dt) {
  const inp = p.input;
  p.ghostCd = Math.max(0, p.ghostCd - dt);
  if (p.actT > 0) p.actT -= dt;
  if (p.net) {
    if (p.net.fresh) {
      let delta = ((p.net.rim - p.rim) % PERIM + PERIM * 1.5) % PERIM - PERIM / 2;
      const max = T.ghostCellsPerSec * 2 * dt;
      delta = Math.max(-max, Math.min(max, delta));
      p.rim = (p.rim + delta + PERIM) % PERIM;
      p.moving = Math.abs(delta) > 1e-3;
    }
  } else {
    moveGhost(p, inp.dir, dt);
  }
  const r = rimPoint(p.rim);
  p.x = r.x; p.y = r.y; p.face = r.d;
  if (p.net) { if (p.net.queue.some(a => a[0] < 2)) ghostThrow(g, p); p.net.queue.length = 0; }
  if (inp.bomb || inp.act) ghostThrow(g, p);
  inp.bomb = inp.act = false;
}
// Map a pressed direction to travel along the rim.
export function ghostHeading(s, d) {
  if (d < 0) return 0;
  const r = rimPoint(s);
  const u = ((s % PERIM) + PERIM) % PERIM;
  const a = W + 1, b = H + 1;
  // At corners either axis works.
  const near = (v, at) => Math.abs(v - at) < 0.6 || Math.abs(v - at - PERIM) < 0.6 || Math.abs(v - at + PERIM) < 0.6;
  const corners = [[0, 1, 2], [a, 2, 3], [a + b, 3, 0], [2 * a + b, 0, 1]]; // [at, forward dir, backward dir]
  for (const [at, f, bk] of corners) if (near(u, at)) {
    if (d === f) return 1;
    if (d === bk) return -1;
    return 0;
  }
  const fwd = { 2: 1, 3: 2, 0: 3, 1: 0 }[r.d];
  if (d === fwd) return 1;
  if (d === (fwd + 2) % 4) return -1;
  return 0;
}
export function moveGhost(p, d, dt) {
  let h = ghostHeading(p.rim, d);
  // Holding one key carries the ghost round the corner it just reached.
  if (!h && d >= 0 && p.ghostKey === d) h = p.ghostH;
  if (h) { p.ghostKey = d; p.ghostH = h; } else p.ghostKey = -1;
  p.moving = h !== 0;
  if (h) p.rim = (p.rim + h * T.ghostCellsPerSec * dt + PERIM) % PERIM;
  return h;
}

function updatePlayer(g, p, dt) {
  const inp = p.input;
  p.px = p.x; p.py = p.y;
  if (p.state === DYING) {
    p.deadT += dt;
    inp.bomb = inp.act = false;
    if (p.deadT >= T.deathSec) {
      for (const item of inventory(g, p).slice(0, 8)) scatter(g, item);
      if (g.rules.ghosts && !g.decided) {
        p.state = GHOST; p.rim = rimNearest(p.x, p.y);
        p.ghostCd = p.r.bot ? T.botGhostCooldownSec * (0.6 + g.rand()) : 1;
        const r = rimPoint(p.rim); p.x = r.x; p.y = r.y; p.face = r.d;
        relocate(p);
        if (p.net) p.net.rim = p.rim;
        emit(g, 'ghost', p.id);
      } else p.state = OUT;
    }
    return;
  }
  if (p.state === GHOST) { if (!g.decided) updateGhost(g, p, dt); else inp.bomb = inp.act = false; return; }
  if (p.state !== ALIVE) return;

  if (p.shield > 0) p.shield -= dt;
  if (p.actT > 0) p.actT -= dt;
  if (p.air) { updateAir(g, p, dt); inp.bomb = inp.act = false; return; }
  burnCheck(g, p, dt);
  if (p.state !== ALIVE) return;

  if (p.sick) {
    p.sickT -= dt; p.sickAge += dt;
    if (p.sickT <= 0) cure(g, p);
  }
  if (p.stun > 0) {
    p.stun -= dt; p.moving = false; inp.bomb = inp.act = false;
    if (p.net) { p.net.queue.length = 0; if (p.stun <= 0) relocate(p); }
    return;
  }

  const open = c => passable(g, c);
  const before = pcell(p);
  if (p.net) {
    followNet(g, p, dt);
  } else {
    const d = locomote(g, p, dt, open);
    if (d >= 0 && p.kick) kickBomb(g, p, d);
  }
  const c = pcell(p);
  if (!p.net) { burnCheck(g, p, 0); if (p.state !== ALIVE) return; }
  if (g.items[c]) pickup(g, p, c);
  enterExtras(g, p, before);
  if (p.air) { inp.bomb = inp.act = false; if (p.net) p.net.queue.length = 0; return; }

  if (p.sick & (SICK.leak | SICK.hyper) && !g.decided) {
    p.leakT -= dt;
    const here = pcell(p);
    if (p.leakT <= 0 && !g.bombAt[here] && activeBombs(g, p) < p.bombs && extraAt(g, here) !== WARP) {
      p.leakT = T.leakIntervalSec;
      pressBomb(g, p);
    }
  }
  if (p.net) {
    const q = p.net.queue;
    while (q.length && grounded(p)) {
      const [kind, arg, dir] = q.shift();
      p.face = dir;
      if (kind === 0) pressBomb(g, p, arg);
      else if (kind === 1) pressAct(g, p, nearCell(g, p, arg));
      else if (kind === 2) kickBomb(g, p, dir, nearCell(g, p, arg));
      else if (kind === 3 && p.held) throwHeld(g, p);
    }
    if (p.state !== ALIVE) return;
  }
  if (inp.bomb) { inp.bomb = false; pressBomb(g, p); }
  else if (p.buffer > 0) {
    p.buffer -= dt;
    const here = pcell(p);
    if (!g.bombAt[here] && activeBombs(g, p) < p.bombs) pressBomb(g, p);
  }
  if (p.held && !inp.hold && !p.net) throwHeld(g, p);
  if (inp.act) { inp.act = false; pressAct(g, p); }
  if (p.held) { p.held.x = p.x; p.held.y = p.y; }

  if (p.state === ALIVE && !p.air) {
    const here = pcell(p);
    let stuck = true;
    for (let d = 0; d < 4 && stuck; d++) if (passable(g, step(here, d))) stuck = false;
    p.trapped = stuck;
  }
}

function spread(g) {
  for (const p of g.players) {
    if (!p.sick || !grounded(p) || p.sickAge < T.diseasePassDelaySec) continue;
    for (const q of g.players) {
      if (q === p || q.sick || !grounded(q)) continue;
      if (Math.abs(p.x - q.x) < T.diseaseTouchCells && Math.abs(p.y - q.y) < T.diseaseTouchCells) {
        q.sick = p.sick; q.sickT = p.sickT; q.sickAge = 0;
        emit(g, 'sick', q.id, q.sick, 1);
      }
    }
  }
}

function closeCell(g, c) {
  const b = g.bombAt[c];
  if (b) explode(g, b);
  for (const p of g.players) if (grounded(p) && pcell(p) === c) kill(g, p, -1, 1);
  g.tiles[c] = WALL; g.items[c] = 0; g.hidden[c] = 0; g.flame[c] = 0; g.burn[c] = 0;
  g.extra[c] = NONE;
  g.version++;
  emit(g, 'wall', c);
}

// The spiral slows as the arena tightens, leaving time for a last duel.
export const wallStep = k => (k < 48 ? T.wallStepSec : k < 88 ? T.wallStepSec * 1.3 : k < 120 ? T.wallStepSec * 1.8 : T.wallStepSec * 3);

function contenders(g, grace) {
  const set = new Set();
  let last = -1;
  for (const p of g.players) {
    if (p.state === ALIVE || (grace && p.state === DYING && p.deadT < T.drawGraceSec)) {
      set.add(g.rules.teams ? p.r.team : p.id);
      if (p.state === ALIVE) last = p.id;
    }
  }
  return { n: set.size, last };
}

export function stepRound(g, dt) {
  g.t += dt;
  if (g.chainT > 0) g.chainT -= dt;

  // Flames and burning bricks age first so a fresh flame lasts its full time.
  for (let c = 0; c < N; c++) {
    if (g.flame[c] > 0) { g.flame[c] -= dt; if (g.flame[c] <= 1e-5) { g.flame[c] = 0; g.flameOwner[c] = -1; } }
    if (g.tiles[c] === BURNING) {
      g.burn[c] -= dt;
      if (g.burn[c] <= 1e-5) {
        g.tiles[c] = EMPTY; g.burn[c] = 0; g.version++;
        if (g.hidden[c]) { g.items[c] = g.hidden[c]; g.hidden[c] = 0; }
      }
    }
  }

  for (const b of g.bombs.slice()) {
    if (b.dead) continue;
    b.px = b.x; b.py = b.y; b.age += dt;
    if (b.mode === HELD) continue;
    if (b.mode === FLY) { updateFly(g, b, dt); continue; }
    if (b.chain >= 0) {
      b.chain -= dt;
      if (b.chain <= 0) explode(g, b);
      continue;
    }
    if (b.mode === SLIDE) updateSlide(g, b, T.kickCellsPerSec * dt);
    else {
      const c = cellOf(b.x, b.y);
      if (b.dir >= 0 || g.extra[c] === BELT) {
        if (b.dir < 0) b.dir = g.extraArg[c];
        updateSlide(g, b, T.beltCellsPerSec * dt, true);
      }
    }
    if (b.dead || b.chain >= 0) continue;
    const c = cellOf(b.x, b.y);
    if (g.flame[c] > 0) { ignite(b, g.flameOwner[c], -1); continue; }
    if (!g.decided) {
      b.fuse -= dt;
      if (b.fuse <= 1e-6) explode(g, b);
    }
  }

  if (!g.decided && g.rules.roundSec > 0) {
    g.clock = Math.max(0, g.clock - dt);
    const hurryAt = Math.min(T.hurrySec, g.rules.roundSec * 0.6);
    if (!g.hurry && g.clock <= hurryAt) {
      g.hurry = true; g.wallT = -T.hurryLeadSec;
      emit(g, 'hurry');
    }
    // The spiral stops for the last survivor rather than turning a win into a draw.
    if (g.hurry && g.wallMax > 0 && (g.players.length < 2 || contenders(g, false).n > 1)) {
      const was = g.wallT;
      g.wallT += dt;
      if (was < 0 && g.wallT >= 0) { g.extrasOn = false; g.wallT = T.wallStepSec; }
      while (g.walls < g.wallMax && g.wallT >= wallStep(g.walls)) {
        g.wallT -= wallStep(g.walls);
        // Existing pillars are skipped quickly so the spiral keeps its pace.
        while (g.walls < g.wallMax && g.tiles[SPIRAL[g.walls]] === SOLID) g.tiles[SPIRAL[g.walls++]] = WALL;
        if (g.walls < g.wallMax) {
          // The last pocket: if this block would flatten every contender left,
          // the round goes to whoever scored the most kills in it.
          const c = SPIRAL[g.walls];
          const left = g.players.filter(alive);
          if (left.length > 1 && left.every(q => pcell(q) === c)) { decide(g, tiebreak(g, left)); break; }
          closeCell(g, SPIRAL[g.walls++]);
        }
      }
    }
  }
  if (g.theme.regrow && !g.decided && !g.hurry) {
    g.regrowT += dt;
    if (g.regrowT >= T.regrowSec) {
      g.regrowT = 0;
      const c = freeCell(g, T.regrowClearanceCells);
      if (c >= 0) {
        g.tiles[c] = BRICK; g.version++;
        if (g.rand() < 0.4) g.hidden[c] = g.rand.pick([ITEM.bomb, ITEM.flame, ITEM.skate, ITEM.kick]);
        emit(g, 'regrow', c);
      }
    }
  }

  for (const p of g.players) updatePlayer(g, p, dt);
  spread(g);

  if (!g.decided && g.players.length > 1) {
    const now = contenders(g, false);
    if (now.n <= 1) {
      g.overT += dt;
      if (contenders(g, true).n <= 1 || g.overT >= T.drawGraceSec) decide(g, now.n === 1 ? now.last : -1);
    } else if (g.rules.roundSec > 0 && g.clock <= 0) decide(g, tiebreak(g, g.players.filter(alive)));
    else g.overT = 0;
  }
}
function tiebreak(g, left) {
  const score = new Map();
  for (const p of g.players) {
    const k = g.rules.teams ? p.r.team : p.id;
    score.set(k, (score.get(k) ?? 0) + p.roundKills);
  }
  const key = p => (g.rules.teams ? p.r.team : p.id);
  const ranked = left.slice().sort((a, b) => score.get(key(b)) - score.get(key(a)));
  if (!ranked.length) return -1;
  const top = ranked[0], next = ranked.find(p => key(p) !== key(top));
  if (next && score.get(key(next)) === score.get(key(top))) return -1;
  g.tiebreak = true;
  return top.id;
}
function decide(g, winner) {
  g.decided = true; g.winner = winner;
  emit(g, 'end', winner);
}

// ---------- match flow ----------
export function stepMatch(m, dt, think) {
  const g = m.g;
  m.phaseT += dt;
  if (m.phase === 'intro') {
    for (const p of g.players) {
      // A bomb pressed just before "go" still counts.
      const left = T.introSec - m.phaseT;
      if (p.input.bomb && FEEL.bombBuffer && !p.r.bot && left <= T.bombBufferSec) p.buffer = left + 0.05;
      p.input.bomb = p.input.act = false;
    }
    if (m.phaseT >= T.introSec) { m.phase = 'play'; m.phaseT = 0; emit(g, 'go'); }
    return;
  }
  if (m.phase === 'play' || m.phase === 'outro') {
    if (think) for (const p of g.players) if (p.r.bot || p.auto) think(g, p, dt);
    stepRound(g, dt);
    if (m.phase === 'play' && g.decided) {
      m.phase = 'outro'; m.phaseT = 0;
      const w = g.players[g.winner];
      if (w) {
        for (const r of m.roster) if (r === w.r || (m.rules.teams && r.team === w.r.team)) r.wins++;
        if (w.r.wins >= m.rules.wins) m.champion = w.id;
      }
      m.events.push(['result', g.winner, m.champion, 0, 0]);
    } else if (m.phase === 'outro' && m.phaseT >= T.outroSec) {
      m.phase = m.champion >= 0 ? 'final' : 'score'; m.phaseT = 0;
    }
    return;
  }
  if (m.phase === 'score' && m.phaseT >= T.scoreSec) startRound(m);
}
export function skipScore(m) {
  if (m.phase === 'score') startRound(m);
  else if (m.phase === 'outro' && m.phaseT > 0.8) m.phaseT = T.outroSec;
}
