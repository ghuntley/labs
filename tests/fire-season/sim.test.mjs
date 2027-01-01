import test from 'node:test';
import assert from 'node:assert/strict';
import { T } from '../../games/fire-season/src/tuning.js';
import { G, W, H, N, X0, X1, idx, makeMap, lineCells } from '../../games/fire-season/src/map.js';
import { Fire, S, makeWind, windFactor } from '../../games/fire-season/src/fire.js';
import { Game, forecastSeason, windName, SEASON } from '../../games/fire-season/src/sim.js';
import { flood, refreshCost } from '../../games/fire-season/src/nav.js';
import { HR, CREW } from '../../games/fire-season/src/content.js';
import { autoplay, botPrep } from '../../games/fire-season/src/bot.js';

const fresh = (seed = 42) => { const g = new Game({ seed }); g.hr = null; return g; };
const run = (g, sec) => { for (let i = 0; i < Math.round(sec / T.stepSec); i++) g.step(); };
// A shift with no scripted ignitions that won't end early.
function sandbox(seed = 42, day = 1) {
  const g = fresh(seed);
  g.day = day; g.enterPrep(); g.hr = null;
  assert.ok(g.startDay().ok);
  g.queue = [{ at: 1e9, spot: 0, jx: 0, jy: 0, cause: 0 }];
  g.arsonDone = true;
  for (const s of g.sides) { s.aiNext = 1e9; s.aiHelp = 1e9; }
  g.plan.next = null;
  return g;
}
// Flat paddock for controlled fire experiments.
function paddock(kind = G.GRASS) {
  const map = makeMap(1);
  map.ground.fill(kind); map.height.fill(0.5); map.trailOf.fill(-1);
  return new Fire(map);
}
const burn = (f, sec) => { for (let i = 0; i < sec * 10; i++) f.step(0.1); };
const touched = (f, pred) => { let n = 0; for (let i = 0; i < N; i++) if (f.state[i] !== S.CLEAR && pred(i % W, (i / W) | 0)) n++; return n; };

test('maps are deterministic, connected and keep every town reachable', () => {
  for (const seed of [1, 2, 3, 99, 123456]) {
    const a = makeMap(seed), b = makeMap(seed);
    assert.deepEqual(a.ground, b.ground);
    const g = new Game({ seed });
    assert.ok(g.mine.length >= 28, `seed ${seed}: ${g.mine.length} homes`);
    assert.equal(g.water.length, 4);
    for (const t of g.map.trails) { assert.ok(t.cells.length > 8); t.cond = 2; }
    refreshCost(g.map);
    const f = flood(g.map, g.home);
    for (const t of g.map.trails) assert.ok(t.cells.some(c => f.dist[c] < Infinity), `${t.name} unreachable`);
  }
});

test('fire runs with the wind and faster on worse days', () => {
  const w = makeWind(0, 1);
  assert.ok(windFactor(1, 0, w) > windFactor(0, 1, w) && windFactor(0, 1, w) > windFactor(-1, 0, w));
  const f = paddock(); f.setWind(w); f.ignite(idx(30, 20)); burn(f, 20);
  assert.ok(touched(f, x => x > 30) > 3 * touched(f, x => x < 30));
  const size = r => { const q = paddock(); q.rating = r; q.ignite(idx(30, 20)); burn(q, 15); return touched(q, () => true); };
  assert.ok(size(0) < size(1) && size(1) < size(3));
  assert.equal(windName(Math.PI / 2), 'N'); // blowing south is a northerly
  assert.equal(windName(0), 'W');
});

test('fire breaks stop ground spread, even diagonal ones', () => {
  for (const line of [[[36, 0], [36, H]], [[20, 0], [50, H]]]) {
    const f = paddock(); f.rating = 3; f.setWind(makeWind(0, 1));
    const cells = lineCells(line);
    for (const c of cells) f.ground[c] = G.BREAK;
    f.ignite(idx(line[0][0] === 36 ? 32 : 26, 20));
    burn(f, 90);
    const edge = y => Math.max(...cells.filter(c => ((c / W) | 0) === y).map(c => c % W));
    assert.ok(touched(f, () => true) > 50);
    assert.equal(touched(f, (x, y) => x > edge(y)), 0);
  }
});

test('hazard reduction slows and weakens fire; the forecast respects breaks', () => {
  const a = paddock(G.FOREST), b = paddock(G.FOREST);
  b.reduced.fill(1);
  for (const f of [a, b]) { f.rating = 2; f.ignite(idx(30, 20)); }
  assert.ok(b.power[idx(30, 20)] < a.power[idx(30, 20)]);
  burn(a, 30); burn(b, 30);
  assert.ok(touched(b, () => true) < touched(a, () => true));
  const f = paddock(); f.setWind(makeWind(0, 1));
  for (let y = 0; y < H; y++) f.ground[idx(33, y)] = G.BREAK;
  f.ignite(idx(30, 20));
  const fc = f.forecast(30);
  assert.ok(fc[idx(32, 20)] < 30);
  assert.equal(fc[idx(34, 20)], Infinity);
});

test('cutting breaks costs money, is undoable and refuses what you cannot afford', () => {
  const g = fresh();
  const line = [[24, 14], [30, 20]];
  const plan = g.planBreak(line), cash = g.budget;
  assert.ok(plan.cells.length > 4);
  assert.ok(g.cutBreak(line).ok);
  assert.equal(g.budget, cash - plan.cost);
  assert.ok(plan.cells.every(c => g.map.ground[c] === G.BREAK));
  assert.ok(g.undoLast().ok);
  assert.equal(g.budget, cash);
  assert.ok(plan.cells.every(c => g.map.ground[c] !== G.BREAK));
  assert.equal(g.cutBreak([[2, 5], [6, 9]]).ok, false, 'not in the neighbour\u2019s paddock');
  g.budget = 10;
  assert.equal(g.cutBreak(line).ok, false);
  assert.equal(g.budget, 10);
});

test('trail upkeep decides truck access and travel time', () => {
  const g = fresh();
  const t = g.map.trails.find(t => t.cond === 0);
  const far = t.cells[t.cells.length >> 1];
  const cost = () => { refreshCost(g.map); return flood(g.map, g.home).dist[far]; };
  assert.equal(cost(), Infinity);
  t.cond = 1; const rough = cost();
  const cash = g.budget, price = g.trailPrice(t);
  assert.ok(g.gradeTrail(t.id).ok);
  assert.equal(g.budget, cash - price);
  assert.ok(cost() < rough);
  assert.equal(g.gradeTrail(t.id).ok, false);
});

test('hazard burns tire the crew, are banned before extreme days and never escape twice running', () => {
  const g = fresh();
  const before = g.crew[0].fatigue;
  const r = g.hazardBurn(27, 6);
  assert.ok(r.ok && r.cells.every(c => g.fire.reduced[c]));
  assert.ok(g.crew[0].fatigue > before);
  g.r = Object.assign(() => 0, g.r);
  g.lastEscape = false;
  assert.equal(g.hazardBurn(48, 5).escaped, true);
  assert.equal(g.undo.length, 0, 'no undoing a revealed outcome');
  assert.equal(g.hazardBurn(33, 38).escaped, false);
  const h = fresh(); h.day = SEASON.findIndex(s => s.rating >= 2);
  assert.equal(h.hazardBurn(27, 6).ok, false);
});

test('aircraft: leasing, mid-season markup, drops, reload and order buffering', () => {
  const g = fresh();
  const early = g.leasePrice('herc');
  g.day = 1; assert.ok(g.leasePrice('herc') > early); g.day = 0;
  g.budget = 50000;
  for (let i = 0; i < T.maxAircraft; i++) assert.ok(g.lease('duster').ok);
  assert.equal(g.lease('duster').ok, false);
  assert.ok(g.cancelLease(g.fleet[0].id).ok);
  assert.equal(g.fleet.length, T.maxAircraft - 1);

  const s = sandbox();
  assert.equal(s.callDrop(20, 20).ok, false);
  const a = s.makeCraft('herc'); s.fleet.push(a); s.homeCraft(a, true);
  const inc = s.startFire(20, 37, 'test');
  assert.ok(s.callDrop(inc.x, inc.y).ok);
  run(s, 4);
  assert.equal(s.fire.count(), 0);
  assert.ok(s.fire.retard.some(v => v > 0));
  run(s, 3);
  assert.equal(a.state, 'reload');
  a.t = T.orderBufferSec + 0.2;
  assert.equal(s.callDrop(20, 37).ok, false, 'too early to buffer');
  a.t = T.orderBufferSec - 0.2;
  assert.ok(s.callDrop(20, 37).queued);
  run(s, T.orderBufferSec);
  assert.equal(a.state, 'inbound');
});

test('trucks drive out, put fires out, tire their leader and earn points', () => {
  const g = sandbox(42, 0);
  const inc = g.startFire(24, 19, 'test');
  const r = g.dispatch(inc.x + 1, inc.y);
  assert.ok(r.ok && r.reach);
  const v = g.vol(r.t.vol), f0 = v.fatigue;
  run(g, 30);
  assert.ok(inc.done);
  assert.equal(g.stats.contained, 1);
  assert.ok(g.score >= T.ptsContained);
  assert.ok(v.fatigue > f0);
});

test('an unreachable fire is reported as out of reach', () => {
  const g = sandbox();
  for (const t of g.map.trails) t.cond = 0;
  refreshCost(g.map);
  let spot = null;
  const f = flood(g.map, g.home);
  for (let y = 2; y < 12 && !spot; y++) for (let x = X0 + 2; x < X1 - 2; x++) {
    if (g.map.ground[idx(x, y)] === G.FOREST && !g.findPost(f, x + 0.5, y + 0.5, T.hoseCells * 1.3).ok) { spot = [x + 0.5, y + 0.5]; break; }
  }
  assert.ok(spot);
  assert.equal(g.dispatch(...spot).reach, false);
});

test('roster, fatigue, morale and quitting', () => {
  const g = fresh();
  const [a, b] = g.crew;
  const spare = g.crew[4];
  a.fatigue = 60;
  assert.ok(g.toggleRoster(spare.uid).ok);
  assert.ok(g.rostered(spare) && !g.rostered(a), 'swaps out the most tired');
  a.fatigue = T.exhausted;
  assert.equal(g.toggleRoster(a.uid).ok, false);
  const t = g.tankers.find(t => t.vol === b.uid);
  b.morale = 100; const hi = g.skill(t).spray; b.morale = 20;
  assert.ok(g.skill(t).spray < hi);
  a.morale = 0; a.off = false;
  g.startDay(); g.endDay(false);
  assert.ok(a.quit);
  assert.ok(a.fatigue < T.exhausted);
  g.nextDay();
  assert.ok(!g.crew.includes(a));
  assert.ok(g.tankers.every(t => t.vol));
});

test('every HR choice applies cleanly and keeps values in range', () => {
  assert.ok(HR.length >= 15);
  for (let n = 0; n < HR.length; n++) for (let k = 0; k < HR[n].opts.length; k++) {
    const g = fresh(n + 1);
    g.hr = { n, a: g.crew[0].uid, b: g.crew[1].uid };
    assert.equal(g.startDay().ok, false, 'HR blocks the shift');
    assert.ok(!/[{}]/.test(g.hrText(HR[n].text)));
    assert.ok(HR[n].opts.some(o => !(o.fx.$ < 0)), `${HR[n].title} needs a free option`);
    const r = g.resolveHR(k);
    assert.ok(r.ok && !/[{}]/.test(r.text));
    for (const v of g.crew) assert.ok(v.morale >= 0 && v.morale <= 100 && v.fatigue >= 0 && v.fatigue <= 100);
    assert.ok(g.tankers.some(t => t.vol));
  }
  assert.equal(new Set(CREW.map(c => c.id)).size, CREW.length);
});

test('a fire ban removes one ignition and is compulsory on extreme days', () => {
  const count = ban => { const g = fresh(); g.day = 1; g.enterPrep(); g.hr = null; g.setBan(ban); g.startDay(); return g; };
  const open = count(false), shut = count(true);
  assert.equal(open.queue.length, shut.queue.length + 1);
  assert.equal(open.budget - shut.budget, T.banTourismCost);
  const g = fresh(); g.day = 4; g.enterPrep();
  assert.ok(g.ban); assert.equal(g.setBan(false).ok, false);
});

test('wind changes are warned ten seconds ahead', () => {
  const g = fresh(); g.day = 1; g.enterPrep(); g.hr = null; g.startDay();
  g.queue = [{ at: 1e9 }]; g.arsonDone = true;
  const at = g.plan.next.at;
  run(g, at - 10.5); assert.ok(!g.warned);
  run(g, 1); assert.ok(g.warned && !g.changed);
  run(g, 10); assert.ok(g.changed);
  assert.equal(g.fire.wind.angle, g.plan.next.angle);
  assert.deepEqual(forecastSeason(5), forecastSeason(5));
});

test('suspects: a bust pays, an escape or a lapse starts fires', () => {
  const mk = () => { const g = sandbox(); g.alert = { suspect: 0, t: 1, x: 20, y: 37, stars: 1 }; return g; };
  let g = mk(); const cash = g.budget;
  g.beginChase(); run(g, 3); assert.ok(g.alert, 'no timeout mid-chase');
  const r = g.endChase({ caught: true, stars: 3, timeLeft: 10 });
  assert.equal(g.budget, cash + r.cash); assert.equal(g.stats.busts, 1);
  assert.equal(g.endChase({ caught: true }), null);
  g = mk(); g.beginChase(); g.endChase({ caught: false });
  assert.equal(g.incidents.length, 2);
  g = mk(); run(g, 1.5);
  assert.equal(g.alert, null); assert.equal(g.incidents.length, 1);
});

test('mutual aid lends a crew for a while and never your last one', () => {
  const g = sandbox();
  g.sides[0].ask = 10;
  const cash = g.budget;
  assert.ok(g.sendAid(0, 0).wanted);
  assert.equal(g.budget, cash + T.aidThanks);
  assert.equal(g.sendAid(0, 0).ok, false);
  assert.ok(g.sendAid(1, 0).ok);
  g.sides[1].cool = 0;
  assert.equal(g.sendAid(1, 0).ok, false);
  assert.equal(g.sendAid(1, 1).ok, false, 'no aircraft to lend');
  run(g, T.aidSec + 0.5);
  assert.ok(g.tankers.every(t => t.state === 'idle'));
  g.startFire(20, 37, 'x'); run(g, 0.2);
  assert.ok(g.askAid().answered);
  run(g, 4.5);
  assert.equal(g.tankers.filter(t => t.guest).length, 1);
  g.receiveAid(1, 1); run(g, 12);
  assert.equal(g.visitors.length, 0);
});

test('losing too many properties ends the summer once', () => {
  const g = sandbox();
  g.events.length = 0;
  for (const h of g.mine) { h.hp = 0.001; const c = idx(Math.floor(h.x), Math.floor(h.y)); g.fire.ignite(c, 0); }
  run(g, 1);
  assert.equal(g.phase, 'over'); assert.equal(g.result.won, false);
  g.finish(true);
  assert.equal(g.events.filter(e => e.type === 'over').length, 1);
});

test('a prepared brigade survives the summer and an idle one does not', () => {
  for (const seed of [7, 2024]) {
    const g = new Game({ seed });
    const r = autoplay(g);
    assert.ok(r.won, `seed ${seed} lost on day ${r.day + 1}`);
    assert.ok(r.score > 8000 && r.score <= T.maxScore);
    assert.ok(g.budget >= 0);
  }
  assert.equal(autoplay(new Game({ seed: 7 }), { idle: true, spend: false }).won, false);
  const g = new Game({ seed: 3 }); botPrep(g);
  assert.ok(g.fleet.length > 0);
});
