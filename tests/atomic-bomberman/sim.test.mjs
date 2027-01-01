import test from 'node:test';
import assert from 'node:assert/strict';
import { T, FEEL, BOT_LEVELS } from '../../games/atomic-bomberman/core/tuning.js';
import { W, H, N, idx, ARENAS, SCHEMES, SPAWNS, SPIRAL, wallLimit, EMPTY, SOLID, BRICK, BURNING, WALL, ARROW, BELT, WARP, TRAMP } from '../../games/atomic-bomberman/core/arenas.js';
import * as sim from '../../games/atomic-bomberman/core/sim.js';
import { think } from '../../games/atomic-bomberman/core/bots.js';

const { createRound, createMatch, stepRound, stepMatch, give, ITEM, placeBomb, pressBomb, pressAct, cellOf, pcell } = sim;
const DT = 1 / 60;
const run = (g, sec, each) => { for (let i = 0; i < Math.round(sec * 60); i++) { each?.(g); stepRound(g, DT); } };
function arena(n = 2, opts = {}) {
  const roster = Array.from({ length: n }, (_, i) => ({ id: i, name: 'p' + i, color: i, team: i % 2, wins: 0, kills: 0, deaths: 0, bot: false }));
  const g = createRound({ seed: 5, arena: opts.arena ?? 0, roster, empty: true, rules: { shuffle: false, ...opts.rules } });
  return g;
}
const put = (p, x, y, face = p.face) => { p.x = p.px = x; p.y = p.py = y; p.face = face; return p; };
const flames = g => [...g.flame.keys()].filter(c => g.flame[c] > 0);

test('every tuning value names its unit or is a plain count', () => {
  for (const [k, v] of Object.entries(T)) assert.ok(['number', 'boolean'].includes(typeof v), k);
  assert.equal(W, 15); assert.equal(H, 11); assert.equal(T.maxPlayers, 10);
});

test('arenas and layouts leave ten clear, connected spawns', () => {
  const kinds = new Set(ARENAS.flatMap(a => a.extras.map(e => e[2])));
  assert.deepEqual([...kinds].sort(), [ARROW, BELT, WARP, TRAMP]);
  for (const a of ARENAS) {
    const cells = a.extras.map(([x, y]) => idx(x, y));
    assert.equal(new Set(cells).size, cells.length, a.id);
    for (const [x, y] of SPAWNS) assert.ok(!cells.includes(idx(x, y)), `${a.id} extra on spawn`);
  }
  ARENAS.forEach((a, ai) => SCHEMES.forEach((s, si) => {
    const m = createMatch({ seed: ai * 10 + si, rules: { arena: ai, scheme: si }, players: Array(10).fill({ bot: true }) });
    const g = m.g;
    assert.equal(new Set(g.players.map(pcell)).size, 10);
    for (const p of g.players) {
      assert.equal(g.tiles[pcell(p)], EMPTY);
      for (let d = 0; d < 4; d++) { const n = sim.step(pcell(p), d); if (n >= 0) assert.notEqual(g.tiles[n], BRICK); }
    }
    // all open floor reachable once bricks are gone
    const seen = new Set([pcell(g.players[0])]), q = [...seen];
    while (q.length) { const c = q.pop(); for (let d = 0; d < 4; d++) { const n = sim.step(c, d); if (n >= 0 && g.tiles[n] !== SOLID && !seen.has(n)) { seen.add(n); q.push(n); } } }
    for (const p of g.players) assert.ok(seen.has(pcell(p)), `${a.id}/${s.id}`);
  }));
});

test('same seed, same match', () => {
  const play = () => { const m = createMatch({ seed: 42, players: Array(6).fill({ bot: true }) }); for (let i = 0; i < 1500; i++) stepMatch(m, DT, think); return JSON.stringify([m.g.players.map(p => [p.x, p.y, p.state]), [...m.g.tiles]]); };
  assert.equal(play(), play());
});

test('walking speed, walls and corner sliding', () => {
  const g = arena(), p = g.players[0];
  p.input.dir = 1; run(g, 0.5);
  assert.ok(Math.abs(p.x - T.walkCellsPerSec * 0.5) < 0.01);
  put(p, 1, 0); p.input.dir = 2; run(g, 0.3);
  assert.equal(p.y, 0, 'pillar blocks');
  put(p, 1.7, 0); run(g, 0.4);
  assert.ok(p.y > 0.5 && Math.abs(p.x - 2) < 0.01, 'slides around the corner into the lane');
  FEEL.cornerAssist = false;
  try { put(p, 1.3, 0); run(g, 0.2); assert.equal(p.x, 1.3); } finally { FEEL.cornerAssist = true; }
});

test('movement is frame-rate independent', () => {
  const at = hz => { const b = { x: 0, y: 0 }; for (let i = 0; i < hz; i++) sim.walk(b, 1, 4 / hz, () => true); return b.x; };
  for (const hz of [30, 60, 144]) assert.ok(Math.abs(at(hz) - 4) < 1e-6);
});

test('diagonal assist and early turns', () => {
  const g = arena(), p = put(g.players[0], 3.3, 0);
  g.tiles[idx(4, 1)] = BRICK;
  p.input.dir = 2; p.input.alt = 1; run(g, 0.05);
  assert.ok(p.x > 3.4 && p.y === 0, 'keeps moving along the open axis');
  g.tiles[idx(4, 1)] = EMPTY; run(g, 0.3);
  assert.ok(p.y > 0.2, 'takes the held turn as soon as it opens');
  // An early turn up to half a cell before the lane still catches it.
  put(p, 5.55, 0); p.input.dir = 2; p.input.alt = -1; run(g, 0.4);
  assert.ok(p.y > 0.5 && Math.abs(p.x - 6) < 0.05);
});

test('fuse, cross blast and blocking', () => {
  const g = arena(), [p, q] = g.players;
  put(p, 4, 4); put(q, 14, 10);
  g.tiles[idx(5, 4)] = BRICK; g.tiles[idx(4, 2)] = EMPTY; g.items[idx(3, 4)] = ITEM.bomb;
  assert.ok(pressBomb(g, p));
  assert.ok(!pressBomb(g, p), 'one bomb per cell');
  put(p, 0, 10);
  run(g, T.fuseSec - 0.05); assert.equal(flames(g).length, 0);
  run(g, 0.07);
  const f = new Set(flames(g));
  for (const [x, y] of [[4, 4], [4, 3], [4, 2], [4, 5], [4, 6]]) assert.ok(f.has(idx(x, y)));
  assert.equal(f.size, 5);
  assert.equal(g.tiles[idx(5, 4)], BURNING);
  assert.equal(g.items[idx(3, 4)], 0);
  run(g, T.flameSec + 0.05);
  assert.equal(flames(g).length, 0); assert.equal(g.tiles[idx(5, 4)], EMPTY);
});

test('chain reactions pass credit to the first bomber', () => {
  const g = arena(3), [a, b, c] = g.players;
  put(a, 0, 0); put(b, 14, 0); put(c, 8, 6);
  const one = placeBomb(g, a, idx(4, 6)); one.fuse = 0.1;
  placeBomb(g, b, idx(6, 6));
  run(g, 0.12); assert.equal(g.bombs.length, 1, 'link waits a beat');
  run(g, 0.15);
  assert.equal(g.bombs.length, 0);
  assert.equal(c.state, sim.DYING); assert.equal(c.killer, 0); assert.equal(a.r.kills, 1);
});

test('bomb buffer: inside, outside, and cleared by death', () => {
  const g = arena(3), p = put(g.players[0], 0, 0);
  const b = placeBomb(g, p, idx(10, 4)); b.fuse = T.bombBufferSec / 2;
  p.input.bomb = true; run(g, T.bombBufferSec);
  assert.ok(g.bombAt[idx(0, 0)], 'buffered press fires');
  const h = arena(3), r = put(h.players[0], 0, 0);
  placeBomb(h, r, idx(10, 4)).fuse = T.bombBufferSec + 0.1;
  r.input.bomb = true; run(h, T.bombBufferSec + 0.2);
  assert.equal(h.bombAt[idx(0, 0)], null);
  placeBomb(h, r, idx(10, 6)); r.input.bomb = true; run(h, DT);
  assert.ok(r.buffer > 0); sim.kill(h, r); assert.equal(r.buffer, 0);
});

test('power-ups stack, cap and clash', () => {
  const g = arena(), p = g.players[0];
  for (let i = 0; i < 20; i++) { give(g, p, ITEM.bomb); give(g, p, ITEM.flame); give(g, p, ITEM.skate); }
  assert.deepEqual([p.bombs, p.flame, p.skates], [T.maxBombs, T.maxFlame, T.maxSkates]);
  give(g, p, ITEM.gold); assert.equal(sim.flameRange(p), T.goldFlame);
  give(g, p, ITEM.glove); give(g, p, ITEM.line); assert.ok(p.line && !p.glove);
  assert.ok(g.items.includes(ITEM.glove), 'ejected glove returns to the floor');
  give(g, p, ITEM.punch); give(g, p, ITEM.jelly); assert.ok(p.punch && p.jelly);
  give(g, p, ITEM.trigger); assert.ok(p.trigger > 0 && !p.punch && !p.jelly);
  give(g, p, ITEM.jelly); assert.ok(p.jelly && !p.trigger);
  for (let i = 0; i < 30; i++) { const got = give(g, p, ITEM.random); assert.ok(got && got !== ITEM.random); }
  assert.equal(sim.ITEMS.length, 13);
});

test('walking over an item collects it', () => {
  const g = arena(), p = g.players[0];
  g.items[idx(2, 0)] = ITEM.flame; p.input.dir = 1; run(g, 0.6);
  assert.equal(p.flame, T.startFlame + 1);
});

test('kick, stop and arrows', () => {
  const g = arena(), p = put(g.players[0], 0, 0, 1);
  give(g, p, ITEM.kick);
  const b = placeBomb(g, g.players[1], idx(1, 0)); b.fuse = 9;
  p.input.dir = 1; run(g, 0.1); p.input.dir = -1;
  assert.equal(b.mode, sim.SLIDE);
  run(g, 0.3); pressAct(g, p); run(g, 0.3);
  assert.equal(b.mode, sim.REST); assert.equal(b.x, Math.round(b.x)); assert.ok(b.x > 2 && b.x < 8);
  g.extra[idx(10, 0)] = ARROW; g.extraArg[idx(10, 0)] = 2;
  put(p, b.x - 1, 0); assert.ok(sim.kickBomb(g, p, 1)); run(g, 3);
  assert.deepEqual([b.x, b.y], [10, 10]);
});

test('punch flies three cells, wraps, and bonks heads', () => {
  const g = arena(3), [p, q] = g.players;
  put(p, 2, 4, 1); give(g, p, ITEM.punch);
  const b = placeBomb(g, q, idx(3, 4));
  assert.ok(pressAct(g, p)); assert.equal(b.mode, sim.FLY);
  run(g, T.throwSec + 0.05); assert.deepEqual([b.x, b.y, b.mode], [6, 4, sim.REST]);
  assert.ok(b.fuse > T.fuseSec - 0.1, 'fuse pauses in the air');
  put(p, 5, 4, 1); put(q, 9, 4); give(g, q, ITEM.bomb); give(g, q, ITEM.flame);
  pressAct(g, p); run(g, T.throwSec + T.hopSec + 0.05);
  assert.ok(q.stun > 0); assert.ok(q.bombs + q.flame < T.startBombs + T.startFlame + 2);
  assert.equal(b.x, 10);
  put(p, 11, 4, 3); const c = placeBomb(g, p, idx(12, 8)); sim.launch(g, c, 1); run(g, 0.6);
  assert.equal(c.x, 0);
});

test('glove lifts while held and throws on release', () => {
  const g = arena(), p = put(g.players[0], 2, 2, 1);
  give(g, p, ITEM.glove);
  p.input.bomb = true; run(g, DT);
  p.input.bomb = true; p.input.hold = true; run(g, 3);
  assert.ok(p.held, 'held bombs never explode');
  p.input.hold = false; run(g, 0.6);
  assert.ok(!p.held); assert.ok(g.bombAt[idx(5, 2)]);
});

test('line drop, jelly bounce and remote trigger', () => {
  let g = arena(), p = put(g.players[0], 0, 0, 1);
  p.bombs = 5; give(g, p, ITEM.line); pressBomb(g, p); pressBomb(g, p);
  assert.deepEqual(g.bombs.map(b => b.x), [0, 1, 2, 3, 4]);

  g = arena(); p = put(g.players[0], 10, 0, 1); give(g, p, ITEM.jelly); give(g, p, ITEM.kick);
  const j = placeBomb(g, p, idx(11, 0)); sim.kickBomb(g, p, 1); put(p, 0, 10); run(g, 0.8);
  assert.equal(j.mode, sim.SLIDE); assert.equal(j.dir, 3);

  g = arena(); p = put(g.players[0], 0, 0); p.bombs = 2; give(g, p, ITEM.trigger);
  pressBomb(g, p); pressBomb(g, p, idx(2, 0)); put(p, 0, 10);
  run(g, 5); assert.equal(g.bombs.length, 2);
  pressAct(g, p); assert.equal(g.bombs.length, 1); assert.equal(g.bombs[0].x, 2);
});

test('diseases: effects, contagion, expiry', () => {
  const g = arena(3), [p, q] = g.players;
  const base = sim.speedOf(p);
  sim.infect(g, p, 1, 'slow'); assert.ok(sim.speedOf(p) < base);
  put(q, 0.3, 0); run(g, 0.2); assert.equal(q.sick, 0, 'not contagious at once');
  run(g, T.diseasePassDelaySec); assert.equal(q.sick, sim.SICK.slow);
  put(q, 14, 10); run(g, T.diseaseSec); assert.equal(p.sick, 0); assert.equal(q.sick, 0);
  sim.infect(g, p, 1, 'blocked'); assert.ok(!pressBomb(g, p)); p.sick = 0;
  sim.infect(g, p, 1, 'fizzle'); assert.equal(sim.flameRange(p), 1); p.sick = 0;
  sim.infect(g, p, 1, 'shortfuse'); assert.equal(sim.fuseOf(p), T.shortFuseSec); p.sick = 0;
  sim.infect(g, p, 1, 'reverse'); p.input.dir = 3; run(g, 0.2); assert.ok(p.x > 0.5); p.input.dir = -1; p.sick = 0;
  sim.infect(g, p, 1, 'leak'); run(g, 0.1); assert.equal(g.bombs.length, 1);
  const h = arena(2); sim.infect(h, h.players[0], 1, 'swap'); assert.deepEqual([h.players[0].x, h.players[0].y], [14, 10]);
  give(h, h.players[0], ITEM.plague); assert.ok(h.players[0].sick.toString(2).replace(/0/g, '').length >= 2);
});

test('belts, warps and trampolines', () => {
  const at = id => ARENAS.findIndex(a => a.id === id);
  let g = arena(2, { arena: at('foundry') }), p = put(g.players[0], 5, 2);
  const b = placeBomb(g, g.players[1], idx(9, 8));
  run(g, 1); assert.ok(Math.abs(p.x - (5 + T.beltCellsPerSec)) < 0.05); assert.ok(b.x < 8);
  g = arena(2, { arena: at('mine') }); p = put(g.players[0], 1, 2);
  p.input.dir = 1; run(g, 0.2); p.input.dir = -1; assert.ok(p.air);
  run(g, T.warpSec); assert.deepEqual([p.x, p.y, p.air], [12, 8, null]);
  g = arena(2, { arena: at('jungle') }); p = put(g.players[0], 2, 2);
  p.input.dir = 1; run(g, 0.2); p.input.dir = -1; assert.equal(p.air.kind, TRAMP);
  run(g, T.trampolineSec + 0.05); assert.ok(!p.air && g.tiles[pcell(p)] === EMPTY);
});

test('closing walls spiral inward and crush', () => {
  assert.equal(new Set(SPIRAL).size, N); assert.equal(SPIRAL[0], 0); assert.equal(SPIRAL[1], 1);
  assert.equal(wallLimit(1), N - 11 * 7); assert.equal(wallLimit(0), 0);
  const g = arena(3, { rules: { roundSec: 60 } });
  put(g.players[1], 6, 4); put(g.players[2], 8, 6);
  run(g, 60 - 36 + 0.1); assert.ok(g.hurry);
  run(g, T.hurryLeadSec + 0.5);
  assert.equal(g.tiles[0], WALL); assert.equal(g.players[0].state, sim.DYING);
  run(g, 40); assert.ok(g.decided);
});

test('outlasting a rival in the last pocket wins the round', () => {
  const g = arena(2, { rules: { roundSec: 120 } });
  const [a, b] = g.players, end = SPIRAL[N - 1], prev = SPIRAL[N - 2];
  for (const c of SPIRAL.slice(0, N - 2)) g.tiles[c] = WALL;
  Object.assign(g, { hurry: true, walls: N - 2, wallT: 0, clock: 20 });
  put(a, prev % 15, (prev / 15) | 0); put(b, end % 15, (end / 15) | 0);
  run(g, 3);
  assert.notEqual(a.state, sim.ALIVE); assert.equal(b.state, sim.ALIVE); assert.equal(g.winner, 1);
});

test('ghosts haunt the rim, throw, and revive on a kill', () => {
  const g = arena(3), [a, b, c] = g.players;
  put(a, 4, 0); put(b, 4, 2); put(c, 14, 10);
  sim.kill(g, a, 2); run(g, T.deathSec + 0.05);
  assert.equal(a.state, sim.GHOST);
  const s0 = a.rim; a.input.dir = 1; run(g, 0.2); a.input.dir = 3; run(g, 0.2); a.input.dir = -1;
  assert.ok(Math.abs(a.rim - s0) < 0.01);
  run(g, 1); a.input.bomb = true; run(g, DT);
  assert.equal(g.bombs.length, 1); assert.ok(g.bombs[0].ghost);
  a.input.bomb = true; run(g, DT); assert.equal(g.bombs.length, 1, 'cooldown');
  run(g, T.fuseSec + 1);
  assert.notEqual(b.state, sim.ALIVE); assert.equal(a.state, sim.ALIVE);
});

test('rounds, draws, and first to N', () => {
  const m = createMatch({ seed: 3, rules: { wins: 2, arena: 0 }, players: [{}, {}] });
  const finish = w => { while (m.phase !== 'play') stepMatch(m, DT); sim.kill(m.g, m.g.players[1 - w], w); for (let i = 0; i < 400 && m.phase !== 'score' && m.phase !== 'final'; i++) stepMatch(m, DT); };
  while (m.phase !== 'play') stepMatch(m, DT);
  sim.kill(m.g, m.g.players[0], 1); for (let i = 0; i < 20; i++) stepMatch(m, DT); sim.kill(m.g, m.g.players[1], 0);
  for (let i = 0; i < 400 && m.phase !== 'score'; i++) stepMatch(m, DT);
  assert.equal(m.g.winner, -1); assert.equal(m.phase, 'score');
  sim.skipScore(m); finish(0); assert.equal(m.roster[0].wins, 1);
  sim.skipScore(m); finish(0); assert.equal(m.phase, 'final'); assert.equal(m.champion, 0);
});

test('team rounds end when one side is out', () => {
  const g = arena(4, { rules: { teams: true } });
  sim.kill(g, g.players[1], 0); run(g, 1.5); assert.ok(!g.decided);
  sim.kill(g, g.players[3], 0); run(g, 1.5); assert.ok(g.decided); assert.equal(g.players[g.winner].r.team, 0);
});

test('bots clear bricks, survive their own bombs and finish rounds', () => {
  let bricks = 0, self = 0, done = 0;
  for (let s = 0; s < 4; s++) {
    const m = createMatch({ seed: 900 + s, rules: { arena: s * 2, wins: 1, roundSec: 90 }, players: Array(4).fill({ bot: true, level: 1 }) });
    for (let i = 0; i < 60 * 100 && m.phase !== 'outro'; i++) {
      stepMatch(m, DT, think);
      for (const e of m.g.events) { if (e[0] === 'brick') bricks++; if (e[0] === 'die' && e[1] === e[2]) self++; }
      m.g.events.length = 0;
      for (const p of m.g.players) if (p.state === sim.ALIVE && !p.air) assert.ok(Number.isFinite(p.x) && m.g.tiles[cellOf(p.x, p.y)] !== SOLID);
    }
    if (m.g.decided) done++;
  }
  assert.equal(done, 4); assert.ok(bricks > 80, `bricks ${bricks}`); assert.ok(self <= 8, `self kills ${self}`);
});

test('a lone bot escapes its opening bomb at every difficulty', () => {
  BOT_LEVELS.forEach((_, level) => {
    for (let s = 0; s < 5; s++) {
      const m = createMatch({ seed: 50 + s, rules: { arena: 0, ghosts: false }, players: [{ bot: true, level }, {}] });
      for (let i = 0; i < 60 * 12; i++) { stepMatch(m, DT, think); m.g.events.length = 0; }
      assert.equal(m.g.players[0].state, sim.ALIVE, `level ${level} seed ${s}`);
      assert.ok(m.g.blasts > 0);
    }
  });
});
