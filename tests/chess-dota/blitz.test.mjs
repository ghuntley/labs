import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, INC_KINDS } from '../../games/chess-dota/core/sim.js';
import { Bots, skill, LEVELS } from '../../games/chess-dota/core/bots.js';
import { R, DT, MAX_MATCH_SEC, control } from '../../games/chess-dota/core/rules.js';
import { U, ITEM, BOT_NAMES, HERO_INDEX, RUNES } from '../../games/chess-dota/core/data.js';
import { LADDER, OPENINGS, TITLES, ladderMatch, starsFor, ratingFor, validV2 } from '../../games/chess-dota/core/ladder.js';
import { records, fold, upgrade, current, unlocked, hasOpening, creditFor } from '../../games/chess-dota/js/records.js';

const run = (s, sec) => { for (let i = 0; i < Math.round(sec / DT); i++) s.step(); };
const near = (a, b, e = 0.11) => assert.ok(Math.abs(a - b) <= e, `${a} ≈ ${b}`);
function arena(o = {}) {
  const s = new Sim({ seed: 1, picks: [0, 1, 2, 3, 4, 0], noCreeps: true, ...o });
  for (const h of s.heroes) { h.bot = false; h.order = { t: 'hold' }; }
  return s;
}
const put = (h, x, z) => { h.x = x; h.z = z; h.order = { t: 'hold' }; h.path = null; h.target = null; return h; };
const incs = s => s.events.filter(e => e[0] === 'inc').map(e => [e[1], e[2], INC_KINDS[e[6]]]);

test('both clocks start together after a breath and drain in real time', () => {
  const s = arena();
  assert.equal(control(R.clockSec, R.incSec), '3+2');
  run(s, R.clockStartSec - 0.1); assert.deepEqual(s.clock, [180, 180]);
  run(s, 10.1); near(s.clock[0], 170); near(s.clock[1], 170);
});

test('running out of time loses, and a tie on the same tick goes to the stronger side', () => {
  const s = arena({ clock: [5, 8] }); run(s, R.clockStartSec + 4.9); assert.equal(s.winner, -1);
  run(s, 0.2); assert.equal(s.winner, 1); assert.equal(s.reason, 'time'); assert.equal(s.clock[0], 0); assert.ok(s.kings[0].dead);
  assert.equal(s.cmd(0, { t: 'move', x: 19, z: 40 }), 'The match is over');
  const t = arena({ clock: [3, 3] }); t.score[1] = 2; run(t, 6); assert.equal(t.winner, 1);
});

test('a King already falling is mated even if the attacker’s clock expires', () => {
  const s = arena(); run(s, 2); s.expose(s.kings[1]); s.clock[0] = 0.2;
  s.damage(s.heroes[0], s.kings[1], 1e7, 2); run(s, 2);
  assert.equal(s.winner, 0); assert.equal(s.reason, 'mate');
});

test('strong moves earn increment, capped at the starting time', () => {
  const s = arena(); run(s, 2);
  near(s.gain(0, 'tower'), 0.55); assert.equal(s.clock[0], 180, 'only what has drained can come back');
  s.clock = [60, 60]; s.events.length = 0;
  const h = s.heroes[0];
  // pawns
  for (let i = 0; i < R.pawnsPerInc; i++) { const c = s.spawn(U.footman, 1, 19, 30); s.damage(h, c, 1e5, 2); }
  // a gambit onto a champion, once per gap
  put(h, 17.5, 42.5); const f = put(s.heroes[3], 18.5, 40.5); f.max = f.hp = 9000;
  s.cmd(0, { t: 'leap', i: 18, j: 40 }); run(s, 0.6);
  s.cmd(0, { t: 'leap', i: 19, j: 42 }); run(s, 0.6); put(f, 20.5, 40.5); f.stun = 0;
  s.cmd(0, { t: 'leap', i: 20, j: 40 }); run(s, 0.6);
  // rune, tower
  s.runes[0].kind = 4; put(s.heroes[1], s.runes[0].x, s.runes[0].z); run(s, 0.1);
  s.damage(h, s.towers.find(t => t.team === 1 && !t.tier), 1e6, 2);
  assert.deepEqual(incs(s), [[0, 2, 'pawns'], [0, 2, 'move'], [0, 6, 'rune'], [0, 6, 'tower']]);
  assert.equal(RUNES[4].key, 'tempo');
  near(h.timeWon, 10);
  s.clock[0] = 179; assert.equal(s.gain(0, 'boss'), 1); assert.equal(s.clock[0], 180);
});

test('tempo stops the holder’s clock, speeds the other, and changes hands', () => {
  const s = arena(); run(s, 2); s.clock = [100, 100];
  s.damage(s.heroes[0], s.heroes[3], 1e6, 2);
  assert.equal(s.holder(), 0); near(s.clock[0], 102);
  run(s, 1); near(s.clock[0], 102); near(s.clock[1], 100 - R.pressDrain);
  s.damage(s.heroes[4], s.heroes[1], 1e6, 2); assert.equal(s.holder(), 1);
  run(s, R.tempo.kill + 0.1); assert.equal(s.holder(), -1);
  // check holds tempo for as long as it lasts
  const k = s.kings[1]; s.expose(k); k.pulseT = 1e9; k.atk = 0; put(s.heroes[2], k.x, k.z + 3); s.heroes[2].atk = 0;
  run(s, 0.3); assert.ok(k.check); assert.equal(s.holder(), 0); assert.ok(incs(s).some(e => e[2] === 'check'));
});

test('time trouble exposes both Kings; sudden death ends increment and bounds the match', () => {
  const s = arena(); run(s, 2); s.clock[1] = s.troubleSec + 0.5;
  run(s, 0.3); assert.ok(!s.trouble); run(s, 0.4);
  assert.ok(s.trouble && s.kings.every(k => k.exposed)); assert.deepEqual(s.events.find(e => e[0] === 'trouble'), ['trouble', 1]);
  const t = arena({ clock: [R.maxClockSec, R.maxClockSec] });
  while (t.winner < 0) { t.step(); t.gain(0, 'boss'); t.gain(1, 'kill'); t.events.length = 0; }
  assert.ok(t.sudden && t.reason === 'time' && t.t <= MAX_MATCH_SEC);
});

test('items, openings and rival twists change the clock', () => {
  const s = arena({ perks: { 0: OPENINGS[3].perk }, mods: [{}, { steal: 2 }] }); run(s, 2); s.clock = [100, 100];
  s.damage(s.heroes[0], s.heroes[3], 1e6, 2); near(s.clock[0], 104);
  s.damage(s.heroes[4], s.heroes[1], 1e6, 2); near(s.clock[0], 102); assert.ok(incs(s).some(e => e[2] === 'steal' && e[1] === -2));
  const h = s.heroes[2]; h.gold = 5000; s.buy(h, ITEM.hourglass.i); assert.equal(s.gain(0, 'move', h), 3);
});

test('the ladder climbs in strength and every rival is playable', () => {
  assert.equal(TITLES.length, LADDER.length + 1);
  LADDER.forEach((r, i) => {
    if (i) assert.ok(r.rating > LADDER[i - 1].rating && r.skill > LADDER[i - 1].skill);
    assert.ok(BOT_NAMES.includes(r.name)); assert.equal(new Set(r.trio).size, 3);
    assert.ok(r.clock.every(c => c > 60 && c <= R.maxClockSec));
    const m = ladderMatch(i, { picks: [2] }), s = new Sim({ seed: i, ...m.sim });
    assert.deepEqual(s.heroes.slice(3).map(h => h.type), r.trio.map(k => HERO_INDEX[k]));
    assert.equal(BOT_NAMES[s.heroes[3].name], r.name);
    assert.ok(s.heroes.slice(0, 3).every(h => !LADDER.some(x => x.name === BOT_NAMES[h.name])));
  });
  assert.ok(OPENINGS.every(o => o.need <= LADDER.length));
  assert.equal(skill(0).think, LEVELS[0].think); assert.equal(skill(1).cast, LEVELS[3].cast); assert.ok(skill(0.5).aim < LEVELS[1].aim);
});

test('only beating the current rival advances the ladder', () => {
  const res = (stage, won, o = {}) => ({ won, stage, reason: 'mate', t: 100, kills: 3, hero: 1, ...o });
  let d = records.initial;
  d = fold(d, res(0, false)); assert.equal(d.rung, 0);
  d = fold(d, res(0, false, { reason: 'time' })); assert.equal(d.rung, 0);
  d = fold(d, res(3, true)); assert.equal(d.rung, 0, 'locked rivals give nothing');
  d = fold(d, res(-1, true, { rated: true })); assert.equal(d.rung, 0, 'live blitz is rated separately'); assert.ok(d.rating > records.initial.rating);
  assert.ok(!hasOpening(d, 1) && !unlocked(d, 1));
  d = fold(d, res(0, true, { reason: 'time' })); assert.equal(d.rung, 1); assert.equal(d.stars[0], 1); assert.ok(hasOpening(d, 1));
  d = fold(d, res(0, true, { t: 999 })); assert.equal(d.rung, 1, 'a rematch does not climb'); assert.equal(d.stars[0], 2);
  d = fold(d, res(0, true, { reason: 'time' })); assert.equal(d.stars[0], 2, 'stars never drop');
  assert.equal(creditFor(d, 5, true), 1);
  d = fold(d, res(5, true, { coop: true })); assert.equal(d.rung, 2, 'co-op climbs one rung at a time');
  for (let i = 2; i < LADDER.length; i++) { assert.equal(current(d), i); d = fold(d, res(i, true)); assert.ok(validV2(d)); }
  assert.equal(d.rung, LADDER.length); assert.equal(current(d), LADDER.length - 1); assert.ok(ratingFor(d.rung) > LADDER.at(-1).rating);
  assert.equal(starsFor(0, false, 'mate', 10), 0); assert.equal(starsFor(0, true, 'mate', LADDER[0].par), 3);
  let low = d; for (let i = 0; i < 400; i++) low = fold(low, res(-1, false, { rated: true })); assert.ok(validV2(low));
});

test('records from before the ladder carry over', () => {
  const old = { best: 9000, wins: 2, games: 3, live: 1, kills: 30, mates: 5 };
  const d = upgrade(old); assert.ok(validV2(d)); assert.equal(d.wins, 2); assert.equal(d.mates, 5); assert.equal(d.rung, 0);
  assert.ok(validV2(fold(old, { won: true, stage: 0, reason: 'mate', t: 90, kills: 1, hero: 0 })));
});

test('bots finish blitz matches inside the clock, mostly by checkmate', () => {
  let mates = 0, total = 0;
  for (const seed of [3, 14, 15, 92]) {
    const m = ladderMatch(seed % 2 ? 0 : 3), s = new Sim({ seed, ...m.sim }), B = new Bots(s, m.levels.map(skill));
    while (s.winner < 0) { B.update(); s.step(); s.events.length = 0; }
    assert.ok(s.t > 60 && s.t < 330, `length ${s.t}`); assert.ok(s.banked[0] + s.banked[1] > 10);
    if (s.reason === 'mate') mates++; total += s.t;
  }
  assert.ok(mates >= 2); assert.ok(total / 4 < 260);
});
