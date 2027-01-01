import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, K, nextBuy } from '../../games/chess-dota/core/sim.js';
import { Bots } from '../../games/chess-dota/core/bots.js';
import { R, DT, xpToNext } from '../../games/chess-dota/core/rules.js';
import { HEROES, ITEMS, ITEM, U } from '../../games/chess-dota/core/data.js';
import { MAP, W, H, findPath, blocked, lineClear } from '../../games/chess-dota/core/map.js';
import { attacks, control, gambitMoves, chooseGambit, courtControl } from '../../games/chess-dota/core/chess.js';
import { F, Buffer, shapeStick } from '../../games/chess-dota/js/tuning.js';

const run = (s, sec) => { for (let i = 0; i < Math.round(sec / DT); i++) s.step(); };
// An empty board with chosen pieces; everyone else is parked at home.
function arena(picks = [0, 1, 2, 3, 4, 0]) {
  const s = new Sim({ seed: 1, picks, noCreeps: true });
  for (const h of s.heroes) { h.bot = false; h.order = { t: 'hold' }; }
  return s;
}
const put = (h, x, z) => { h.x = x; h.z = z; h.order = { t: 'hold' }; h.path = null; h.target = null; return h; };
const dummy = (s, team, x, z, hp = 5000) => { const u = s.spawn(U.footman, team, x, z); u.max = u.hp = hp; u.speed = 0; u.atk = 0; u.stun = 1e9; u.lane = 1; return u; };

test('the board is connected and fair', () => {
  const spots = [...MAP.fountains, ...MAP.courts, ...MAP.towers, ...MAP.camps, ...MAP.runes, MAP.pit];
  for (const p of spots) {
    assert.ok(!blocked(p.x, p.z));
    const path = findPath(MAP.fountains[0].x, MAP.fountains[0].z, p.x, p.z);
    assert.ok(Math.hypot(path.at(-2) - p.x, path.at(-1) - p.z) < 0.01);
  }
  for (let j = 0; j < 20; j++) for (let i = 0; i < W; i++) assert.equal(MAP.wall[j * W + i], MAP.wall[(H - 1 - j) * W + i]);
});

test('pieces move and threaten like chess pieces', () => {
  const i = 19, j = 40;
  assert.ok(gambitMoves('rook', i, j).every(m => m.i === i || m.j === j));
  assert.ok(gambitMoves('bishop', i, j).every(m => Math.abs(m.i - i) === Math.abs(m.j - j)));
  assert.ok(gambitMoves('queen', i, j).some(m => m.i === i) && gambitMoves('queen', i, j).some(m => m.i !== i && m.j !== j));
  assert.ok(gambitMoves('knight', i, j).every(m => { const a = Math.abs(m.i - i), b = Math.abs(m.j - j); return a * 2 === b || b * 2 === a; }));
  assert.equal(control('knight', i, j, 0).length, 8);
  assert.ok(attacks('rook', 10, 10, 10, 14, 0) && !attacks('rook', 10, 10, 11, 14, 0));
  assert.ok(!attacks('rook', 19, 40, 19, 44, 0, 5, (a, b) => b === 42), 'a blocker stops the line');
  assert.ok(attacks('pawn', 10, 10, 11, 9, 0) && !attacks('pawn', 10, 10, 11, 11, 0));
  // sliders stop at the first enemy hero
  const mv = gambitMoves('rook', i, j, (a, b) => a === i && b === j - 2);
  assert.ok(mv.some(m => m.j === j - 2 && m.cap) && !mv.some(m => m.j === j - 3));
  // aim snaps to a nearby capture
  const c = chooseGambit('knight', 19.5, 44.5, 20.9, 42.2, [{ x: 20.5, z: 42.5, hero: true }]);
  assert.ok(c.cap && c.i === 20 && c.j === 42);
  assert.equal(chooseGambit('rook', 19.5, 44.5, 19.5, 44.5), null);
});

test('walking, steering and stopping', () => {
  const s = arena(), h = put(s.heroes[0], 19.5, 40);
  s.cmd(0, { t: 'move', x: 19.5, z: 34 }); run(s, 1);
  assert.ok(Math.abs(40 - h.z - s.speedOf(h)) < 0.3);
  s.cmd(0, { t: 'stop' }); const z = h.z; run(s, 0.5); assert.equal(h.z, z);
  s.cmd(0, { t: 'steer', x: 1, z: 0 }); run(s, 0.5); assert.ok(h.x > 20.5);
  s.cmd(0, { t: 'steer', x: 0, z: 0 }); assert.equal(h.steer, null);
  // long routes go around walls
  s.cmd(0, { t: 'move', x: MAP.camps[0].x, z: MAP.camps[0].z }); run(s, 20);
  assert.ok(Math.hypot(h.x - MAP.camps[0].x, h.z - MAP.camps[0].z) < 1);
});

test('gambits spend charges, recharge, capture and fork', () => {
  const s = arena(), k = put(s.heroes[0], 17.5, 42.5);
  const a = put(s.heroes[3], 19.5, 40.5), b = put(s.heroes[4], 18.0, 40.5);
  assert.equal(s.cmd(0, { t: 'gambit', x: 18.5, z: 40.5 }), '');
  assert.equal(k.charges, k.maxCharges - 1);
  run(s, 0.6);
  assert.ok(a.hp < a.max && b.hp < b.max && a.stun > 0 && b.stun > 0, 'fork stuns both');
  assert.ok(s.events.some(e => e[0] === 'forked') && s.events.some(e => e[0] === 'capture'));
  k.charges = 0; k.chargeT = 0;
  assert.equal(s.cmd(0, { t: 'gambit', x: 18.5, z: 44 }), 'Gambit recharging');
  run(s, k.recharge + 0.1); assert.equal(k.charges, 1);
  k.root = 1; assert.equal(s.cmd(0, { t: 'gambit', x: 18.5, z: 44 }), 'Pinned');
});

test('the rook carries its victim and the pawn earns back a diagonal capture', () => {
  const s = arena([2, 4, 0, 3, 1, 0]), r = put(s.heroes[0], 15.5, 43.5), v = put(s.heroes[3], 17.5, 43.5);
  s.cmd(0, { t: 'leap', i: 20, j: 43 }); run(s, 0.6);
  assert.ok(v.x > 20 && v.stun > 0);
  const p = put(s.heroes[1], 22.5, 44.5); dummy(s, 1, 24.5, 42.5);
  s.cmd(1, { t: 'gambit', x: 24.5, z: 42.5 }); assert.equal(p.charges, p.maxCharges - 1); run(s, 0.5);
  assert.equal(p.charges, p.maxCharges);
  assert.ok(r.x > 19);
});

test('every ability of every champion works', () => {
  for (let t = 0; t < 5; t++) for (let i = 0; i < 4; i++) for (const tal of [0, 0b0101, 0b1010]) {
    const picks = [t, (t + 1) % 5, (t + 2) % 5, 0, 1, 2];
    const s = arena(picks), h = put(s.heroes[0], 19.5, 40.5), ally = put(s.heroes[1], 21.5, 41.5);
    s.giveXp(h, 20000); h.talents = tal; s.recalc(h); h.mana = h.maxMana; h.hp = h.max * 0.5; ally.hp = ally.max * 0.5;
    const ab = HEROES[t].abilities[i], d = ab.id === 'greekgift' ? 1.5 : 0;
    const foes = [put(s.heroes[3], 19.5 + d, 38.5), put(s.heroes[4], 20.5, 39.0)];
    for (const f of foes) { f.max = f.hp = 9000; }
    const aim = ab.id === 'castle' ? ally : ab.id === 'greekgift' ? { x: 19.5, z: 40 - 3 } : foes[0];
    const err = s.cmd(0, { t: 'cast', i, x: aim.x, z: aim.z });
    assert.equal(err, '', `${ab.id}: ${err}`);
    assert.ok(h.cds[i] > 0 && h.mana < h.maxMana);
    assert.equal(s.cmd(0, { t: 'cast', i, x: aim.x, z: aim.z }), 'Not ready');
    h.order = { t: 'hold' }; const hp0 = h.hp;
    run(s, ab.id === 'nightrider' ? 3 : 1.3);
    const hurt = foes.some(f => f.hp < 9000), helped = h.shield > 0 || ally.shield > 0 || h.hp > hp0 + 50 || ally.hp > ally.max * 0.55 || h.decree > 0 || s.units.some(u => u.owner === h);
    assert.ok(hurt || helped, `${ab.id} had an effect`);
    assert.ok(!h.gone && Number.isFinite(h.x));
  }
});

test('early presses are buffered only inside the window, and death clears them', () => {
  const s = arena(), h = put(s.heroes[0], 19.5, 40);
  h.cds[0] = R.bufferSec - 0.05;
  assert.equal(s.cmd(0, { t: 'cast', i: 0, x: 19.5, z: 36 }), ''); run(s, 0.4); assert.ok(h.cds[0] > 3);
  h.cds[0] = R.bufferSec + 0.1;
  assert.equal(s.cmd(0, { t: 'cast', i: 0, x: 19.5, z: 36 }), 'Not ready'); run(s, 0.6); assert.equal(h.cds[0], 0);
  h.cds[0] = 0.2; s.cmd(0, { t: 'cast', i: 0, x: 19.5, z: 36 });
  s.damage(s.heroes[3], h, 1e6, 2); assert.ok(h.dead && !h.buffer);
  assert.equal(s.cmd(0, { t: 'cast', i: 0, x: 1, z: 1 }), 'You have fallen');
  run(s, h.respawn + 0.2); assert.ok(!h.dead && h.hp === h.max && h.cds[0] === 0);
  assert.equal(s.cmd(0, { t: 'cast', i: 3, x: 1, z: 1 }), `Unlocks at level ${R.ultLevel}`);
  const b = new Buffer(200); b.push('x', 1000); assert.equal(b.peek(1199), 'x'); assert.equal(b.take(1201), null);
  b.push('y', 0); b.clear(); assert.equal(b.take(10), null);
  assert.deepEqual(shapeStick(0.1, 0.1), [0, 0]); const [x, y] = shapeStick(1, 0); assert.ok(Math.abs(x - 1) < 1e-9 && y === 0);
  assert.ok(F.bufferMs >= 100 && F.bufferMs <= 300);
});

test('levels, skill points, talents and the shop', () => {
  const s = arena(), h = s.heroes[0]; h.auto = false;
  s.giveXp(h, xpToNext(1)); assert.equal(h.lvl, 2); assert.equal(h.points, 1);
  assert.equal(s.cmd(0, { t: 'learn', i: 0 }), ''); assert.equal(h.ranks[0], 2);
  assert.ok(s.cmd(0, { t: 'learn', i: 0 }));
  assert.ok(s.cmd(0, { t: 'talent', i: 0 }));
  s.giveXp(h, 1e6); assert.equal(h.lvl, R.maxLevel); assert.equal(h.ranks[3], 2);
  s.cmd(0, { t: 'auto', i: 1 }); assert.deepEqual(h.ranks, [4, 4, 4, 2]);
  assert.equal(s.cmd(0, { t: 'talent', i: 1 }), ''); assert.equal(s.cmd(0, { t: 'talent', i: 0 }), ''); assert.equal(s.talentPending(h), -1);
  h.gold = 100000; const atk = h.atk;
  assert.equal(s.cmd(0, { t: 'buy', i: ITEM.blade.i }), ''); assert.ok(h.atk > atk);
  assert.equal(s.cmd(0, { t: 'buy', i: ITEM.blade.i }), 'Already owned');
  for (const id of ['salve', 'chalice', 'cloak', 'aegisplate', 'boots']) assert.equal(s.cmd(0, { t: 'buy', i: ITEM[id].i }), '');
  assert.equal(s.cmd(0, { t: 'buy', i: ITEM.mail.i }), 'Inventory full');
  h.hp = 100; h.stun = 2;
  assert.equal(s.cmd(0, { t: 'use', i: 2 }), 'Stunned');
  assert.equal(s.cmd(0, { t: 'use', i: 4 }), ''); assert.equal(h.stun, 0);
  assert.equal(s.cmd(0, { t: 'use', i: 4 }), 'Recharging');
  assert.equal(s.cmd(0, { t: 'use', i: 2 }), ''); assert.ok(h.hp >= 350);
  assert.equal(s.cmd(0, { t: 'use', i: 3 }), ''); assert.ok(h.hidden > 0);
  assert.equal(s.cmd(0, { t: 'use', i: 1 }), ''); assert.equal(h.items.length, 5);
  const g = h.gold; s.cmd(0, { t: 'sell', i: 0 }); assert.equal(h.gold, g + ITEM.blade.cost * R.sellRefund);
  for (const o of s.heroes) { o.gold = 1e6; for (let n = 0; n < 20; n++) s.autoShop(o); assert.equal(o.items.length, 6); assert.ok(o.items.every(i => ITEMS[i])); }
  assert.ok(nextBuy(s.heroes[1]) < 6 * 100);
});

test('last hits pay, towers fall in order and expose the King', () => {
  const s = arena(), h = s.heroes[0], g = h.gold;
  const c = dummy(s, 1, 19, 30, 10); s.damage(h, c, 100); assert.ok(h.gold > g && h.lh === 1);
  const [outer, inner] = s.towers.filter(t => t.team === 1 && t.lane === 1), king = s.kings[1];
  assert.equal(s.damage(h, inner, 500), 0); assert.equal(s.damage(h, king, 500), 0);
  assert.match(s.cmd(0, { t: 'attack', id: king.id }), /warded/);
  s.damage(h, outer, 1e6); assert.ok(outer.dead && !king.exposed);
  s.damage(h, inner, 1e6); assert.ok(inner.dead && king.exposed);
});

function siege(picks) {
  const s = arena(picks), king = s.kings[1]; s.expose(king); king.pulseT = 1e9; king.atk = 0;
  return { s, king };
}
test('check, escape, interposition and checkmate', () => {
  const { s, king } = siege([2, 3, 1, 0, 4, 2]);
  const rook = put(s.heroes[0], king.x, king.z + 4);
  run(s, 0.3); assert.ok(king.check); assert.deepEqual(king.checkers, [rook.id]);
  assert.ok(s.events.some(e => e[0] === 'check'));
  // a defender steps into the line
  const guard = put(s.heroes[3], king.x, king.z + 2); run(s, 0.3); assert.ok(!king.check);
  put(guard, 5, 30); run(s, 0.3); assert.ok(king.check);
  const at = [king.ci, king.cj]; run(s, R.kingStepSec + 0.6);
  assert.notDeepEqual([king.ci, king.cj], at, 'the King steps away');
  // surround a wounded King
  king.hp = king.max * 0.25; king.ci = MAP.courts[1].i; king.cj = MAP.courts[1].j; king.x = king.ci + 0.5; king.z = king.cj + 0.5; king.step = null;
  put(s.heroes[0], king.x, king.z + 3); put(s.heroes[1], king.x - 1, king.z + 3); put(s.heroes[2], king.x + 2, king.z + 2);
  const cover = new Set(); for (const h of s.heroes.slice(0, 3)) for (const [a, b] of courtControl(s.moveOf(h), Math.floor(h.x), Math.floor(h.z), 0)) cover.add(a + ',' + b);
  assert.ok(cover.has(king.ci + ',' + king.cj));
  for (const h of s.heroes) h.atk = 0;
  // pin every escape by hand if the chosen squares leave one
  run(s, 0.25);
  if (king.escapes) { put(s.heroes[1], king.x + 1, king.z + 1); put(s.heroes[2], king.x - 1, king.z); }
  let sawNet = false;
  for (let i = 0; i < 400 && s.winner < 0; i++) { s.step(); if (king.net > 0) sawNet = true; for (const h of s.heroes.slice(0, 3)) h.hp = h.max; if (!king.check || king.escapes) { put(s.heroes[1], king.x + 1, king.z + 1); put(s.heroes[0], king.x - 1, king.z); put(s.heroes[2], king.x - 1, king.z + 1); } }
  assert.ok(sawNet); assert.equal(s.winner, 0); assert.equal(s.reason, 'mate');
});

test('a healthy King cannot be mated outright, and an exhausted one falls', () => {
  const { s, king } = siege([2, 3, 1, 0, 4, 2]);
  for (const h of s.heroes) h.atk = 0;
  s.damage(s.heroes[0], king, 1e7, 2); run(s, 2);
  assert.equal(s.winner, 0); assert.equal(s.reason, 'mate');
  const t = new Sim({ seed: 2, clock: [3, 3], troubleAt: 2, noCreeps: true }); run(t, 2.5);
  assert.ok(t.trouble && t.kings.every(k => k.exposed)); run(t, 3); assert.equal(t.reason, 'time');
});

test('recall, runes and the Automaton', () => {
  const s = arena(), h = put(s.heroes[0], 19.5, 30);
  assert.equal(s.cmd(0, { t: 'recall' }), ''); run(s, 1); s.damage(s.heroes[3], h, 10); assert.equal(h.recall, 0);
  s.cmd(0, { t: 'recall' }); run(s, R.recallChannelSec + 0.1);
  assert.ok(Math.hypot(h.x - MAP.fountains[0].x, h.z - MAP.fountains[0].z) < 1); assert.ok(s.cmd(0, { t: 'recall' }));
  s.runes[0].kind = 1; put(h, s.runes[0].x, s.runes[0].z); run(s, 0.1); assert.ok(h.fury > 0 && s.runes[0].kind === -1);
  const b = new Sim({ seed: 4, bossAt: 0.5 }); run(b, 1.5); assert.ok(b.boss.unit);
  const k = b.heroes[0]; b.damage(k, b.boss.unit, 1e6, 2);
  assert.ok(b.teamBuff[0] > 0 && k.aegis > 0);
  b.damage(b.heroes[3], k, 1e6, 2); assert.ok(!k.dead && k.hp > 0, 'the aegis saves its bearer');
});

test('matches are deterministic and bots finish them', () => {
  const play = (seed, lim) => { const s = new Sim({ seed, ...(lim ? { clock: [lim, lim], inc: 0 } : {}) }), B = new Bots(s, [2, 1]); while (s.winner < 0) { B.update(); s.step(); s.events.length = 0; } return s; };
  const a = play(21, 90), b = play(21, 90);
  assert.deepEqual(a.heroes.map(h => [h.x, h.z, h.gold]), b.heroes.map(h => [h.x, h.z, h.gold]));
  assert.ok(a.heroes.every(h => h.lvl >= 3 && h.items.length >= 1), 'bots level and shop');
  assert.ok(a.heroes.reduce((n, h) => n + h.lh, 0) > 10);
  const full = play(8);
  assert.ok(['mate', 'time'].includes(full.reason)); assert.ok(full.t > 80 && full.t < 360, `blitz length ${full.t}`);
  assert.ok(full.units.filter(u => u.k === K.creep).length < 120);
  assert.ok(lineClear(19.5, 30, 19.5, 20));
});
