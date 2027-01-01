import test from 'node:test';
import assert from 'node:assert/strict';
import { T, KIND, idx } from '../../games/fire-season/js/tuning.js';
import {
  createGame,
  applyCell,
  setTool,
  leaseBomber,
  startSeason,
  ignite,
  spread,
  trailPath,
  dispatch,
  resolveHr,
  startChase,
  chaseInput,
  step,
  packet,
  cater,
} from '../../games/fire-season/js/rules.js';

function grass(g) {
  return g.cells.findIndex(c => c.k === KIND.BUSH && c.brk === 0);
}

test('same seed builds the same district', () => {
  const a = createGame({ seed: 7 });
  const b = createGame({ seed: 7 });
  assert.equal(a.cells.length, T.cols * T.rows);
  assert.deepEqual(
    a.cells.map(c => c.k),
    b.cells.map(c => c.k)
  );
  assert.equal(a.budget, T.startBudget);
});

test('fire breaks spend budget and stop spread', () => {
  const g = createGame({ seed: 11 });
  const i = grass(g);
  const x = i % T.cols,
    y = Math.floor(i / T.cols);
  setTool(g, 'break');
  const before = g.budget;
  assert.equal(applyCell(g, x, y), true);
  assert.equal(g.budget, before - T.breakCost);
  assert.ok(g.cells[i].brk >= 50);
  const nx = Math.min(T.cols - 1, x + 1);
  ignite(g, nx, y, 90);
  g.cells[idx(nx, y)].fuel = 90;
  for (let n = 0; n < 8; n++) spread(g);
  assert.equal(g.cells[i].fire, 0);
});

test('poor trails block tankers until graded', () => {
  const g = createGame({ seed: 13 });
  startSeason(g);
  for (const c of g.cells) if (c.k === KIND.TRAIL) c.trail = 10;
  const town = g.towns[0];
  assert.equal(trailPath(g, g.depot.x, g.depot.y, town.x, town.y), null);
  for (const c of g.cells) if (c.k === KIND.TRAIL || c.k === KIND.TOWN || c.k === KIND.DEPOT) c.trail = 90;
  assert.ok(trailPath(g, g.depot.x, g.depot.y, town.x, town.y)?.length);
  setTool(g, 'tanker');
  assert.equal(dispatch(g, town.x, town.y), true);
});

test('leasing a bomber costs money and caps at two', () => {
  const g = createGame({ seed: 3 });
  assert.equal(leaseBomber(g), true);
  assert.equal(leaseBomber(g), true);
  assert.equal(leaseBomber(g), false);
  assert.equal(g.bombers.length, 2);
});

test('hazard burns stay in prep and drop fuel', () => {
  const g = createGame({ seed: 5 });
  const i = grass(g);
  const fuel = g.cells[i].fuel;
  setTool(g, 'burn');
  assert.equal(applyCell(g, i % T.cols, Math.floor(i / T.cols)), true);
  assert.ok(g.cells[i].fuel < fuel);
  startSeason(g);
  setTool(g, 'burn');
  assert.equal(applyCell(g, i % T.cols, Math.floor(i / T.cols)), false);
});

test('HR choices move morale and close the incident', () => {
  const g = createGame({ seed: 9 });
  g.hrAcc = T.hrEverySec;
  step(g, 0.05);
  // Force an incident if the timer path did not fire because of clamp.
  if (!g.hr) {
    g.hr = {
      id: 'wedding',
      who: 0,
      text: 'test',
      choices: [
        { label: 'yes', morale: 10, fatigue: 0, budget: 0, note: 'ok' },
        { label: 'no', morale: -10, fatigue: 0, budget: 0, note: 'no' },
      ],
    };
  }
  const before = g.crew[g.hr.who].morale;
  resolveHr(g, 0);
  assert.equal(g.hr, null);
  assert.ok(g.crew[0].morale !== before || g.crew[0].morale === 100);
});

test('volunteers tire on the job and recover at rest', () => {
  const g = createGame({ seed: 4 });
  const v = g.crew[0];
  v.job = 'tanker';
  v.fatigue = 10;
  for (let i = 0; i < 40; i++) step(g, 0.05);
  assert.ok(v.fatigue > 10);
  v.job = 'rest';
  const tired = v.fatigue;
  for (let i = 0; i < 40; i++) step(g, 0.05);
  assert.ok(v.fatigue < tired);
});

test('season ends with a non-negative score', () => {
  const g = createGame({ seed: 21 });
  startSeason(g);
  for (let t = 0; t < 80; t += 0.05) {
    if (g.hr) resolveHr(g, 0);
    if (g.phase === 'chase' && g.chase) chaseInput(g, 1, 0);
    step(g, 0.05);
  }
  assert.equal(g.phase, 'over');
  assert.ok(g.score >= 0);
  assert.ok(g.result);
});

test('pursuit busts when held in range, otherwise times out', () => {
  const g = createGame({ seed: 8 });
  startSeason(g);
  startChase(g);
  assert.equal(g.phase, 'chase');
  for (let i = 0; i < 20; i++) {
    g.chase.px = g.chase.ax;
    g.chase.py = g.chase.ay;
    g.chase.pvx = g.chase.pvy = g.chase.avx = g.chase.avy = 0;
    step(g, 0.05);
  }
  assert.equal(g.chase.passed, true);
  const h = createGame({ seed: 8 });
  startSeason(h);
  startChase(h);
  h.chase.px = 2;
  h.chase.py = 2;
  h.chase.ax = 30;
  h.chase.ay = 20;
  for (let t = 0; t < T.chaseLimitSec + 1; t += 0.05) {
    h.chase.px = 2;
    h.chase.py = 2;
    step(h, 0.05);
  }
  assert.equal(h.chaseDone, true);
  assert.equal(h.chase.passed, false);
});

test('wire packet stays inside registry bounds', () => {
  const g = createGame({ seed: 2 });
  const p = packet(g);
  assert.deepEqual(Object.keys(p).sort(), ['ad', 'br', 'dy', 'hx', 'mo', 'n', 'ph', 'pl', 'sc', 'sv', 'tk']);
  assert.ok(p.hx >= 0 && p.hx <= 800);
  assert.ok(p.sc >= 0);
  cater(g);
  assert.ok(g.crew.every(v => v.morale <= 100));
});
