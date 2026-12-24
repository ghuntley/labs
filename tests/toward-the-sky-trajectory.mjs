// node --test tests/toward-the-sky-trajectory.mjs
// With serve-realtime running: node tests/toward-the-sky-trajectory.mjs --browser [port]
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { computeRocketStats, defaultState, workshopData, workshopFormat } from '../games/toward-the-sky/js/state.js';
import { activate, createFlight, gravityAt, predictTrajectory, RAIL_PITCH, stepFlight, STEP } from '../games/toward-the-sky/js/flight.js';

function launch(state = defaultState(), pad) {
  return createFlight(computeRocketStats(state, pad), pad);
}
function fly(f, input = () => 0) {
  let ap;
  while (!f.landed) {
    assert.ok(f.time < 900, 'expected touchdown');
    stepFlight(f, input(f));
    if (!ap && f.apogeeReached) ap = { ...f };
  }
  assert.equal(f.y, 0);
  return ap;
}

test('hands off: follows prograde through Ap, then lands downrange at the forecast point', t => {
  const f = launch();
  const prediction = predictTrajectory(f);
  assert.equal(f.time, 0);
  let last = { ...f };
  const ap = fly(f, () => {
    assert.ok(Math.abs(f.pitch - last.pitch) < 0.02, 'continuous pitch');
    assert.ok(f.x >= last.x);
    if (!last.fuelLeft) {
      assert.ok(f.vy < last.vy, 'gravity curves the velocity');
      assert.ok(f.apogeeReached ? f.y <= last.y + 0.001 : f.y >= last.y);
    }
    last = { ...f };
    return 0;
  });
  assert.ok(ap.vy <= 0 && ap.vy > -0.1 && ap.vx > 0);
  assert.ok(ap.pitch > 1.3 && ap.pitch < Math.PI / 2);
  assert.ok(f.pitch > Math.PI / 2 && f.vy < 0 && f.x > ap.x && ap.x > 0);
  assert.ok(Math.abs(f.stats.estAlt - f.maxAlt) < 0.01);
  assert.equal(prediction.maxAlt, f.maxAlt);
  assert.equal(prediction.impactX, f.x);
  t.diagnostic(`Ap ${ap.maxAlt.toFixed(2)} m at x=${ap.x.toFixed(2)} m, vx=${ap.vx.toFixed(2)} m/s, ` +
    `pitch=${(ap.pitch * 180 / Math.PI).toFixed(1)}°, landing x=${f.x.toFixed(2)} m, estimate=${f.stats.estAlt.toFixed(2)} m`);
});

test('the rail constrains pitch, then a steering input moves the live impact point', () => {
  const f = launch(), initial = predictTrajectory(f);
  while (f.onRail) {
    assert.ok(f.time < 1);
    stepFlight(f, -1);
    assert.equal(f.pitch, RAIL_PITCH);
    assert.ok(Math.abs(f.x - f.y * Math.tan(RAIL_PITCH)) < 1e-10);
  }
  for (let i = 0; i < 40; i++) stepFlight(f, -1);
  const updated = predictTrajectory(f);
  assert.ok(f.pitch < 0 && updated.impactX < initial.impactX / 2);
  assert.deepEqual(updated.path[0], { x: f.x, y: f.y, time: f.time });
  fly(f);
  assert.equal(updated.impactX, f.x);
  assert.equal(updated.maxAlt, f.maxAlt);
});

test('thrust follows the nose, but drag opposes velocity on both axes', () => {
  const f = launch();
  Object.assign(f, { onRail: false, pitch: Math.PI / 2, y: 12 });
  const gravity = gravityAt(f.y);
  stepFlight(f);
  assert.ok(f.vx > 0 && Math.abs(f.vy + gravity * STEP) < 1e-10);

  for (const vy of [-10, 10]) {
    const coast = launch();
    Object.assign(coast, { onRail: false, y: 12, vx: 8, vy, fuelLeft: 0 });
    stepFlight(coast);
    const dx = coast.vx - 8, dy = coast.vy - vy + gravity * STEP;
    assert.ok(dx < 0 && dy * vy < 0);
    assert.ok(Math.abs(dx * vy - dy * 8) < 1e-10);
  }
});

test('in the drag-free limit the coast follows the analytic parabola', () => {
  const f = launch();
  Object.assign(f, { x: 4, y: 12, vx: 10, vy: 14, onRail: false, fuelLeft: 0 });
  f.stats.area = 0;
  for (let i = 0; i < 3 / STEP; i++) {
    stepFlight(f);
    const t = (f.x - 4) / 10;
    assert.ok(Math.abs(f.y - (12 + 14 * t - 9.81 * t * t / 2)) < 0.001);
  }
});

test('workshop and map use the same weather, pressure, fill and power as flight', () => {
  for (const psi of [22, 77, 88, 100]) for (const wind of [-1.8, 1.8]) {
    const f = launch(defaultState(), { wind, psi, waterPct: psi === 88 ? 50 : 38 });
    const prediction = predictTrajectory(f);
    const ap = fly(f);
    assert.equal(prediction.impactX, f.x);
    assert.ok(f.x > ap.x && ap.vx > 0);
    assert.equal(f.stats.estAlt, f.maxAlt);
  }
});

test('steering works without upgrades, and moving CP ahead of CM destabilizes the rocket', () => {
  const left = launch(), right = launch();
  fly(left, () => -1);
  fly(right, () => 1);
  assert.ok(left.x < 0 && right.x > 100);
  const state = defaultState();
  state.rocket.finPos = 0.45;
  const f = launch(state);
  const ap = fly(f);
  assert.ok(f.stats.margin < 0 && Math.abs(ap.pitch) > Math.PI && f.maxAlt < left.maxAlt);
  assert.equal(f.stats.estAlt, f.maxAlt);
});

test('a tumbling motor can climb again after its first local peak', () => {
  const state = defaultState();
  Object.assign(state.rocket, { nose: 'paper', fuel: 'solid_l', nozzle: 'delaval', finCount: 4, finPos: 0.38 });
  const f = launch(state, { wind: -0.8 });
  const prediction = predictTrajectory(f);
  const firstPeak = fly(f);
  assert.ok(firstPeak.fuelLeft > 0 && f.maxAlt > firstPeak.maxAlt);
  assert.equal(f.stats.estAlt, f.maxAlt);
  assert.equal(prediction.maxAlt, f.maxAlt);
});

test('automatic staging and chute are forecast without firing live events or changing the save', () => {
  const state = defaultState();
  Object.assign(state.rocket, { body: 'composite', fuel: 'solid_s', fins: 'plastic', nozzle: 'chute_noz' });
  Object.assign(state.modules, { autostage: true, ejection: true });
  for (const cat of ['body', 'fuel', 'fins', 'nozzle']) state.ownedParts[cat].push(state.rocket[cat]);
  const save = workshopData(state), f = launch(state, { wind: 1 });
  const before = structuredClone(f), pred = predictTrajectory(f);
  assert.deepEqual(f, before);
  const ap = fly(f);
  assert.ok(ap.staged && ap.chuteOpen && !f.crashed && f.speed < 6);
  assert.equal(pred.maxAlt, f.maxAlt);
  assert.ok(Math.abs(pred.impactX - f.x) < 0.25);
  assert.deepEqual(workshopData(state), save);
  assert.ok(workshopFormat.valid(save));
});

test('manual deploy and immediate abort both return to ground', () => {
  const state = defaultState();
  state.rocket.nozzle = 'chute_noz';
  for (const time of [0.1, 6]) {
    const f = launch(state);
    while (f.time < time) stepFlight(f);
    activate(f);
    assert.ok(f.chuteOpen && !f.fuelLeft);
    fly(f);
    assert.ok(!f.crashed);
  }
});

// Keep the two Bombadil entry points and their shared checks in this standalone
// test. Materialize them only in the test runner's temporary directory.
if (process.argv[2] === '--browser') {
  const dir = mkdtempSync(join(tmpdir(), 'sky-trajectory-'));
  const url = `http://localhost:${Number(process.argv[3] ?? 8766)}/games/toward-the-sky/`;
  try {
    writeFileSync(join(dir, 'cells.ts'), `
      import { extract } from '@antithesishq/bombadil';
      import { getFingerprint } from '@antithesishq/bombadil/browser';
      export const ui = extract(({ document: d }) => {
        const el = id => d.getElementById(id);
        const active = el('flight-ui')?.hidden === false;
        const results = el('results-modal')?.hidden === false;
        const boxes = Array.from(d.querySelectorAll(
          '.flight-telemetry, .flight-map, .attitude > *, #flight-ui button, #flight-toast, #title-screen button, #results-modal button'
        )).filter(b => b.getClientRects().length).map(b => b.getBoundingClientRect());
        const separated = boxes.every((a, i) => boxes.slice(i + 1).every(b =>
          a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top));
        const inView = boxes.every(b => b.x >= 0 && b.y >= 0 && b.right <= d.documentElement.clientWidth &&
          b.bottom <= d.documentElement.clientHeight);
        const enabled = el('btn-speed')?.hidden === false && el('btn-speed')?.textContent === '1×';
        const id = results ? '' : active ? enabled ? 'btn-speed' : '' :
          d.body?.dataset.screen === 'workshop' ? 'btn-go-pad' :
          d.body?.dataset.screen === 'pad' ? (parseInt(el('psi-val').textContent) < 77 ? 'btn-pump' : 'btn-launch') : 'btn-play';
        const button = el(id), r = button?.getBoundingClientRect();
        return { active, results, separated, inView,
          gauges: ['f-alt','f-ap','f-vel','f-range','f-pitch'].every(id => Number.isFinite(parseFloat(el(id)?.textContent))),
          controls: ['btn-steer-l','btn-steer-r'].every(id => el(id)?.offsetHeight >= 44 && el(id)?.offsetWidth >= 44),
          map: el('trajectory')?.getAttribute('aria-label') ?? '', peak: el('res-alt')?.textContent,
          action: r?.width ? {Click:{fingerprint:getFingerprint(button), point:{x:r.x+r.width/2, y:r.y+r.height/2}}} : 'Wait' };
      });`);
    writeFileSync(join(dir, 'properties.ts'), `
      import { always } from '@antithesishq/bombadil';
      import { ui } from './cells.ts';
      export const instruments_and_controls_do_not_overlap = always(() => ui.current.separated);
      export const flight_has_numbers_prediction_and_thumb_targets = always(() => {
        const u = ui.current;
        return !u.active || (u.inView && u.gauges && u.controls && u.map.includes('impact') && !u.map.includes('NaN'));
      });`);
    writeFileSync(join(dir, 'spec.ts'), `
      export * from '@antithesishq/bombadil/browser/defaults';
      export * from './properties.ts';`);
    writeFileSync(join(dir, 'flow.ts'), `
      import { actions, eventually } from '@antithesishq/bombadil';
      import { ui } from './cells.ts';
      export * from './properties.ts';
      export const fly = actions(() => [ui.current.action]);
      export const default_rocket_returns_downrange = eventually(() => {
        const u = ui.current;
        return u.results && parseFloat(u.peak) > 0 && /impact [1-9]/.test(u.map);
      }).within(45, 'seconds');`);
    for (const [spec, width, height] of [['spec', 1280, 800], ['flow', 390, 844], ['flow', 844, 390]]) {
      execFileSync('bombadil', ['browser', 'test', '--headless', '--no-sandbox', '--exit-on-violation',
        '--time-limit', spec === 'spec' ? '25s' : '50s', '--width', String(width), '--height', String(height),
        url, join(dir, spec + '.ts')], { stdio: 'inherit' });
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
