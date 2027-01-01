import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, snapshot, tileOf } from '../../games/atomic-bomberman/js/sim.js';
import { TILE, idx, ARENAS } from '../../games/atomic-bomberman/js/maps.js';
import { T } from '../../games/atomic-bomberman/js/tuning.js';
import { driveBots } from '../../games/atomic-bomberman/js/bots.js';
import { registry } from '../../services/realtime/registry.mjs';

function fight(match) {
  match.phase = 'fight';
  match.phaseT = 0;
}

test('arena is 15 by 11 with border pillars and classic inner posts', () => {
  const match = new Match({ seed: 7, playerCount: 4, arenaId: 'garden' });
  assert.equal(T.cols, 15);
  assert.equal(T.rows, 11);
  assert.equal(match.tiles.length, 165);
  assert.equal(match.tile(0, 0), TILE.pillar);
  assert.equal(match.tile(2, 2), TILE.pillar);
  assert.equal(match.tile(1, 1), TILE.empty);
  assert.equal(match.players.length, 4);
});

test('cross blast destroys a brick and stops, then chains a second bomb', () => {
  const match = new Match({ seed: 3, playerCount: 2, arenaId: 'garden' });
  fight(match);
  match.tiles[idx(2, 1)] = TILE.empty;
  match.tiles[idx(3, 1)] = TILE.brick;
  match.players[0].x = 1.5;
  match.players[0].y = 1.5;
  match.players[0].flame = 3;
  match.dropBomb(match.players[0]);
  match.bombs.push({
    id: 99, owner: 1, x: 2.5, y: 1.5, fuse: 8, flame: 1, slide: -1, jelly: false, held: false, remote: false,
  });
  match.players[1].bombsOut = 1;
  match.bombs[0].fuse = 0;
  match.step(1 / 60);
  assert.equal(match.tile(3, 1), TILE.empty);
  assert.equal(match.bombs.length, 0);
  assert.ok(match.blasts.some(b => b.x === 1 && b.y === 1));
});

test('bomb buffer drops just inside the window and refuses after it expires', () => {
  const match = new Match({ seed: 1, playerCount: 2 });
  fight(match);
  const p = match.players[0];
  p.bombsMax = 0;
  match.pressBomb(0);
  match.step(0.05);
  assert.equal(match.bombs.length, 0);
  p.bombsMax = 1;
  match.step(0.05);
  assert.equal(match.bombs.length, 1);
  match.bombs.length = 0;
  p.bombsOut = 0;
  p.passBomb = -1;
  match.pressBomb(0);
  match.step(T.bombBufferMs / 1000 + 0.02);
  assert.equal(match.bombs.length, 0);
});

test('power-ups raise bomb count, flame, skates and special verbs', () => {
  const match = new Match({ seed: 9, playerCount: 2 });
  const p = match.players[0];
  match.applyPower(p, 1);
  match.applyPower(p, 2);
  match.applyPower(p, 4);
  match.applyPower(p, 5);
  match.applyPower(p, 10);
  assert.equal(p.bombsMax, 2);
  assert.equal(p.flame, 2);
  assert.equal(p.skates, 1);
  assert.equal(p.kick, true);
  assert.equal(p.remote, true);
});

test('spawn shield lasts the tuned window and expires afterwards', () => {
  const match = new Match({ seed: 2, playerCount: 2 });
  fight(match);
  const p = match.players[0];
  match.blasts.push({ x: 1, y: 1, life: 1, owner: 1 });
  match.kill(p, 1);
  assert.equal(p.alive, true);
  p.invuln = 0;
  match.kill(p, 1);
  assert.equal(p.alive, false);
});

test('sudden death writes a closing wall onto the ring', () => {
  const match = new Match({ seed: 4, playerCount: 2, suddenDeathMs: 10 });
  fight(match);
  match.time = 1;
  match.nextWall = 0;
  match.closeWall();
  assert.ok([...match.tiles].includes(TILE.wall));
});

test('every themed arena can be built and a snapshot stays inside the live budget', () => {
  const mode = registry.get('atomic-bomberman').liveModes['arena-v1'];
  for (const arena of ARENAS) {
    const match = new Match({ seed: 11, playerCount: 8, arenaId: arena.id });
    const snap = snapshot(match, 0);
    assert.equal(mode.validate(snap), true);
    assert.ok(Buffer.byteLength(JSON.stringify(snap)) <= 256);
  }
});

test('hard bots survive a short garden round without leaving the grid', () => {
  const match = new Match({
    seed: 21, playerCount: 4, winRounds: 1,
    roster: [0, 1, 2, 3].map(i => ({ bot: true, difficulty: 'hard', name: `B${i}` })),
  });
  fight(match);
  const memory = [];
  for (let i = 0; i < 60 * 25; i++) {
    driveBots(match, memory, 1 / 60);
    match.step(1 / 60);
    for (const p of match.players) {
      assert.ok(p.x > 0 && p.x < 15 && p.y > 0 && p.y < 11);
    }
    if (match.phase !== 'fight') break;
  }
  assert.ok(match.round >= 1);
  assert.equal(tileOf(1.9), 1);
});
