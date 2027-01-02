import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, settle } from '../../games/shrek/engine/game.js';
import { autoplay, makeEnv } from '../../games/shrek/engine/autoplay.js';
import { World } from '../../games/shrek/engine/world.js';
import { makeTerrain } from '../../games/shrek/engine/terrain.js';
import { TUNE } from '../../games/shrek/engine/tune.js';
import * as Save from '../../games/shrek/engine/save.js';
import { walls } from '../../games/shrek/engine/kit.js';

const one = (play, set = 'glade', lines = {}) => ({ id: 't', lines, scenes: [{ id: 's', title: 's', set, play }] });
async function manual(play, set, env) { const g = new Game(makeEnv(env), { headless: true, quiet: true }); await g.start(one(play, set)); await settle(); return g; }
const forever = g => g.until(() => false);

test('terrain honours shapes', () => {
  const T = makeTerrain({ size: [100, 100], hills: { amp: 3, scale: 20 }, shapes: [{ flat: [0, 0, 10, 2] }, { path: [[-40, 0, 30], [40, 4, 30]], width: 4 }] });
  assert.ok(Math.abs(T.height(3, 3) - 2) < 1e-3); assert.ok(Math.abs(T.height(0, 30) - 2) < 0.05); assert.equal(T.surface(0, 30), 'dirt');
});
test('walls block and routes go round', () => {
  const w = new World({ colliders: walls(-5, -5, 5, 5, 3, { doors: [{ side: 'e', at: 0, w: 2 }] }) });
  const p = [4.9, 0, 3]; assert.ok(w.push(p, 0.3)); assert.ok(p[0] < 4.75);
  assert.ok(!w.clear([0, 1, 0], [-10, 1, 0])); assert.ok(w.clear([0, 1, 0], [10, 1, 0]));
  const r = w.route([0, 0, 0], [8, 0, 4]); assert.deepEqual(r.at(-1), [8, 0, 4]);
});
test('jump reaches its tuned height', async () => {
  const g = await manual(g => { g.hero('villager', [0, 0, 0]); return forever(g); });
  g.input.press('jump'); let top = 0; for (let i = 0; i < 90; i++) { await g.advance(); top = Math.max(top, g.player.pos[1]); }
  assert.ok(Math.abs(top - TUNE.jumpHeightM) < 0.15, String(top)); assert.ok(g.player.grounded);
});
test('coyote time and jump buffering', async () => {
  const sets = { ledge: { id: 'ledge', floor: null, bounds: [-20, -50, -20, 20, 20, 20], colliders: [{ box: [0, -0.5, 0, 4, 1, 4] }] } };
  for (const [late, jumps] of [[TUNE.coyoteMs / 2000, true], [TUNE.coyoteMs / 1000 + 0.1, false]]) {
    const g = await manual(g => { g.on('fell', () => {}); g.hero('shrek', [0, 0, 0]); return forever(g); }, 'ledge', { sets });
    await g.advance(2); g.player.pos = [5, 0, 0]; await g.advance(Math.round(late * 60) + 1); g.input.press('jump'); await g.advance();
    assert.equal(g.player.vel[1] > 0, jumps);
  }
  const g = await manual(g => { g.hero('shrek', [0, 0, 0]); return forever(g); });
  g.player.pos[1] = 0.3; g.player.grounded = false; g.player.vel[1] = -5; g.player.f.coyote = 0; g.input.press('jump'); await g.advance(8);
  assert.ok(g.player.vel[1] > 0);
});
test('skipping a cutscene lands in the same state', async () => {
  const lines = { 'a.1': { who: 'shrek', text: 'Hello there, this is a fairly long line of dialogue.', mood: 'warm', power: 0.5, dir: 'x' } };
  const g = new Game(makeEnv(), { headless: true, quiet: true });
  await g.start(one(async g => { const s = g.hero('shrek', [0, 0, 0]); await g.film(async () => { await g.talk('a'); await s.walk([5, 0, 5]); await g.wait(10); g.vars.ok = 1; }); await forever(g); }, 'glade', lines));
  await g.advance(5); g.skip(); await g.advance(20);
  assert.equal(g.vars.ok, 1); assert.ok(g.player.distTo([5, 0, 5]) < 0.3); assert.ok(!g.cine);
});
test('riding and carrying', async () => {
  const g = await manual(g => { const d = g.add('dragon', [0, 0, 0, 0]); g.add('shrek', [3, 0, 0]).attach(d, { pose: 'ride' }); d.walk([0, 0, 6]); return forever(g); });
  await g.advance(120); const s = g.actor('shrek'), d = g.actor('dragon'); assert.ok(s.pos[1] > 4 && Math.abs(s.pos[2] - d.pos[2]) < 1);
});

const GAMES = {
  collect: g => g.games.collect({ items: [[3, 3], [-3, 4], [0, 8]], text: 'x' }),
  collectUse: g => g.games.collect({ items: [[3, 3], [-3, 4]], use: 'Take' }),
  balance: g => g.games.balance({ dur: 4 }), charge: g => g.games.charge({ rounds: 2 }), steady: g => g.games.steady({ dur: 3 }),
  rhythm: g => g.games.rhythm({ beats: 8, actions: ['use', 'jump'] }), tug: g => g.games.tug(),
  aim: g => g.games.aim({ targets: [[-2, 1, 8], [2, 1.5, 8], [0, 2, 9]], cam: { from: [0, 2, -3], at: [0, 1.5, 8] } }),
  course: g => g.games.course({ path: [[0, -14], [5, 0], [0, 14], [-8, 0]], every: 8, lows: true }),
  fly: g => g.games.course({ path: [[0, 20, 0], [0, 25, 80], [40, 30, 160]], mode: 'fly', speed: 25, every: 30, width: 6 }),
  flee: g => g.games.flee({ to: [0, 12], chasers: ['guard', 'guard'] }),
  sneak: g => g.games.sneak({ to: [0, 12], watchers: [{ path: [[-6, 4], [6, 4]] }] }),
  stroll: g => g.games.stroll({ path: [[0, 0], [0, 6]], with: [g.add('donkey', [1, -8])] }),
  carry: g => g.games.carry({ from: [3, 0], to: [-3, 5], model: 'crate' }),
  search: g => g.games.search({ spots: { a: { at: [2, 0] }, b: { at: [-2, 0], right: true } } }),
  hazard: async g => { const stop = g.games.hazard({ every: 1, lives: 3 }); await g.wait(3); stop(); },
  ...Object.fromEntries(['shrek', 'fiona', 'donkey'].map(h => ['brawl_' + h, async g => { g.actors.get('shrek')?.remove(); g.player = null; g.hero(h, [0, -6]); return g.brawl({ waves: [{ foes: [{ type: 'knight', n: 2, at: [0, 5] }, { type: 'archer', at: [5, 8] }] }, { foes: [{ type: 'brute', at: [0, 6] }, { type: 'lancer', at: [4, 6] }] }], allies: h === 'shrek' ? [{ at: [2, -6] }] : [] }); }])),
  prompts: g => g.games.sequence(['press', 'mash', 'hold', 'timing'].map(kind => ({ kind, label: kind }))),
};
for (const [name, fn] of Object.entries(GAMES)) test(`autopilot finishes ${name}`, async () => {
  let res; const r = await autoplay(one(async g => { g.hero('shrek', [0, -8]); res = await fn(g); }), { limit: 200 });
  assert.ifError(r.error); assert.equal(r.state, 'done', JSON.stringify(r.stuck) + r.why); assert.deepEqual(r.warnings, []);
  if (['balance', 'charge', 'steady', 'rhythm', 'aim'].includes(name)) assert.ok(res.q > 0.6, JSON.stringify(res));
});

test('saves round-trip and stay small', () => {
  let d = Save.checkpoint(Save.blank(), 3, 2, { vars: { a: 1 }, memory: { found: Array(300).fill('chapter/secret') }, stats: { score: 50 } });
  assert.ok(Save.valid(d)); assert.equal(Save.resumeAt(d, 3, 2).stats.score, 50); assert.equal(Save.resumeAt(d, 3, 1), null);
  d = Save.complete(d, 3, 2, 900, {}, 27); assert.ok(Save.valid(d)); assert.equal(d.ch, 4); assert.equal(Save.cleared(d), 1);
  assert.ok(!Save.valid({ ...d, extra: 1 }));
});
test('barks keep their distance and give way to the story', async () => {
  const g = await manual(g => { g.hero('shrek', [0, 0, 0]); return forever(g); });
  const ev = []; g.tap = e => /^line/.test(e.type) && ev.push(e.type);
  const L = g.bark(g.player, 'shrek_hit'); assert.ok(L && g.player.line === L && L.chapter === 'barks');
  assert.equal(g.bark(g.player, 'shrek_hit'), null);
  await g.advance(Math.ceil((L.dur + 0.1) * 60)); assert.equal(g.player.line, null);
  assert.equal(g.bark(g.player, 'shrek_hit'), null);
  await g.advance(Math.ceil(TUNE.barkGapSec * 60));
  const M = g.bark(g.player, 'shrek_hit'); assert.ok(M && M.id !== L.id);
  g.say({ id: 'x.1', who: 'shrek', text: 'Enough of that.' });
  assert.equal(g.barking, null); assert.equal(g.player.line, g.line); assert.equal(g.bark(g.player, 'shrek_win', 1, true), null);
  assert.deepEqual(ev, ['line', 'lineEnd', 'line', 'lineEnd', 'line']);
});
test('a well-timed dodge pays, and one blow cannot flatten a healthy hero', async () => {
  const g = await manual(g => { g.hero('shrek', [0, 0, 0], { kit: 'ogre' }); return g.brawl({ foes: [{ type: 'dummy', at: [0, 0, 2] }] }); });
  await g.advance(2); const p = g.player, f = g.sys.fighters[0];
  g.input.press('dodge'); await g.advance(3);
  assert.equal(g.sys.hurt(p, 10, f), 0); assert.ok(g.sys.spirit > 0.1);
  await g.advance(90); g.sys.hurt(p, 500, f); assert.ok(p.up && p.hp <= 1.01);
  await g.advance(60); g.sys.hurt(p, 500, f); assert.ok(!p.up);
});
const TALK = Object.fromEntries([1, 2, 3, 4].map(i => ['a.' + i, { who: i % 2 ? 'shrek' : 'donkey', text: 'A line long enough to be heard for a while.', mood: 'warm', power: 0.5, dir: 'x' }]));
async function talking(play) { const g = new Game(makeEnv(), { headless: true, quiet: true }); await g.start(one(g => { g.hero('shrek', [0, 0, 0, 0]); g.add('donkey', [0, 0, 3, Math.PI]); return play(g); }, 'glade', TALK)); await settle(); return g; }
test('the camera stays in the conversation through a choice', async () => {
  const g = await talking(async g => { await g.film(() => g.talk(['a.1'])); await g.choose([{ text: 'Yes', line: 'a.3' }]); await g.reach([5, 0, 5]); });
  await g.advance(60 * 5); assert.ok(g.ui.choice); assert.equal(g.cam.mode, 'shot');
  g.input.pick = 0; await g.advance(30); assert.equal(g.line.id, 'a.3'); assert.equal(g.cam.mode, 'shot');
  await g.advance(60 * 5); assert.equal(g.cam.mode, 'follow');
});
test('a shot set between lines is kept for the next line', async () => {
  const g = await talking(g => g.film(() => g.talk(['a.1', () => { g.cam.shot({ from: [9, 5, 9], at: [0, 1, 0] }); }, 'a.2', 'a.3'])));
  while (g.line?.id !== 'a.2') await g.advance(5); assert.deepEqual(g.cam.pos, [9, 5, 9]);
  while (g.line?.id !== 'a.3') await g.advance(5); assert.notDeepEqual(g.cam.pos, [9, 5, 9]);
});
test('lines can be advanced while the player is held still', async () => {
  const g = await talking(async g => { g.control = 'none'; await g.say('a.1'); g.vars.done = 1; await forever(g); });
  await g.advance(40); g.input.tap('use'); await g.advance(3); assert.equal(g.vars.done, 1);
});
test('water regions', () => {
  const w = new World({ water: [{ kind: 'waterfall', from: [0, 9, 0], to: [0, 0, 0] }, { path: [[0, 2, 0], [10, 0, 0]], width: 2 }, { y: 5, poly: [[20, 20], [30, 20], [30, 30], [20, 30]] }] });
  assert.equal(w.waterAt(5, 0.5).y, 1); assert.equal(w.waterAt(5, 3), null); assert.equal(w.waterAt(25, 25).y, 5);
});
test('a broken scene can be skipped and a retry forgets its score', async () => {
  const g = new Game(makeEnv(), { headless: true, quiet: true });
  await g.start({ id: 't', lines: {}, scenes: [{ id: 'a', set: 'glade', play: async g => { g.score(50); await g.wait(0.1); throw new Error('x'); } }, { id: 'b', set: 'glade', play: forever }] });
  await g.advance(20); assert.equal(g.state, 'error');
  g.retry(); await g.advance(2); assert.equal(g.stats.score, 50);
  await g.advance(20); g.skipScene(); await g.advance(2); assert.equal(g.state, 'play'); assert.equal(g.index, 1);
});

const LONG = Object.fromEntries(Array.from({ length: 12 }, (_, i) => ['w.' + (i + 1), { who: i % 2 ? 'shrek' : 'donkey', text: 'A line long enough to be heard for a good while on the road.', mood: 'warm', power: 0.5, dir: 'x' }]));
async function strolling(o = {}) {
  const g = new Game(makeEnv(), { headless: true, quiet: true, ...o });
  await g.start(one(async g => { const p = g.hero('shrek', [0, 0, -14, 0], { kit: 'stroll' }); g.add('donkey', [1.8, 0, -14, 0]).follow(p, { gap: 1, side: -1.8 }); g.chatter('w'); await g.reach([0, 0, 40], 'Walk'); await forever(g); }, 'meadow', LONG));
  await settle(); return g;
}
test('walking and talking is filmed from the front while forward follows the path', async () => {
  const g = await strolling(); g.input.y = 1;
  await g.advance(60 * 4);
  assert.ok(g.cam.stroll.active, 'stroll camera engaged');
  assert.ok(g.cam.pos[2] > g.player.pos[2], 'camera is ahead of the walkers');
  const z = g.player.pos[2]; await g.advance(60 * 2);
  assert.ok(g.player.pos[2] > z + 2, 'forward keeps going');
  assert.ok(g.actor('donkey').distTo(g.player) < 4, 'companion keeps up');
  g.input.y = 0; g.input.x = 1; await g.advance(60);
  assert.ok(!g.cam.stroll.active, 'steering away hands the camera back');
  g.input.x = 0; await g.advance(5); g.input.y = 1; await g.advance(60 * 8);
  assert.ok(!g.cam.stroll.active, 'and stays off for this walk');
});
test('the stroll camera can be switched off', async () => {
  const g = await strolling({ strollCam: false }); g.input.y = 1; await g.advance(60 * 5); assert.ok(!g.cam.stroll.active);
});
test('walkers go round bystanders and stop beside an occupied spot', async () => {
  const g = await manual(g => { g.add('villager', [0, 0, 0]); g.add('guard', [0, 0, -6]).walk([0, 0, 6]); g.add('captain', [6, 0, 0]).walk([0, 0, 0]); return forever(g); });
  let near = 9; for (let i = 0; i < 60 * 10; i++) { await g.advance(); near = Math.min(near, g.actor('guard').distTo(g.actor('villager'))); }
  assert.ok(near > 0.4, String(near)); assert.ok(!g.actor('guard').goal);
  assert.ok(g.actor('captain').distTo(g.actor('villager')) > 0.5 && g.actor('captain').distTo([0, 0, 0]) < 2);
});
test('framed shots avoid furniture and follow a subject who wanders', async () => {
  const g = await manual(g => { g.add('villager', [0, 0, 0, 0]); return forever(g); });
  const a = g.actor('villager'), c0 = g.cam.compose(a, null, 'medium', 1, {});
  g.world.add({ box: [(c0.pos[0]) / 2, 1, c0.pos[2] / 2, 0.8, 2, 0.8], nocam: true });
  g.cam.frame(a, 'medium'); assert.equal(g.world.veiled(a.eye, g.cam.pos), 0);
  a.walk([g.cam.pos[2] * 0.8, 0, -g.cam.pos[0] * 0.8]); await g.advance(150); assert.ok(g.cam.spread(a, g.cam.pos, g.cam.look, g.cam.fov) < 1);
});
test('cover fits a group in frame', async () => {
  const g = await manual(g => { g.add('shrek', [0, 0, 0]); g.add('donkey', [3, 0, 1]); g.add('fiona', [-2, 0, 2]); return forever(g); });
  const L = [...g.actors.values()]; g.cam.cover(L); assert.ok(g.cam.need(L, g.cam.pos, g.cam.look, g.cam.fov) < 1.05);
});
test('line lengths come from recordings even without an id', async () => {
  const g = new Game(makeEnv({ voice: () => 7.5 }), { headless: true, quiet: true }); await g.start(one(forever, 'glade', TALK));
  assert.equal(g.lengthOf(g.lines['a.1']), 7.5); assert.equal(g.lengthOf('a.2'), 7.5);
});
test('keepsakes and extras stay behind when the scene moves to another set', async () => {
  const g = await manual(async g => { g.hero('shrek', [0, 0, 0]); g.secret('k', [5, 0, 5], 'x'); g.extra([5, 0, 5], 'x', () => {}); await g.go('meadow'); g.hero('shrek', [5, 5]); await forever(g); });
  await g.advance(10); assert.equal(g.state, 'play'); assert.equal(g.stats.found, 0);
});
test('talk in one place gets a two-shot and keeps ordinary steering', async () => {
  const g = new Game(makeEnv(), { headless: true, quiet: true });
  await g.start(one(async g => { const p = g.hero('shrek', [0, 0, 0, 0]); g.add('fiona', [0, 0, 3, Math.PI]).turn(p); g.chatter('w'); await forever(g); }, 'meadow', Object.fromEntries(Object.entries(LONG).map(([k, v]) => [k, { ...v, who: v.who === 'donkey' ? 'fiona' : 'shrek' }]))));
  await g.advance(60);
  assert.ok(g.cam.stroll.active && !g.cam.stroll.guided, 'chat camera engaged');
  for (const a of g.actors.values()) assert.ok(g.cam.spread(a, g.cam.pos, g.cam.look, g.cam.fov) < 1);
  // Coverage moves between the pair and whoever is speaking.
  const kinds = new Set();
  for (let i = 0; i < 40; i++) {
    await g.advance(30); const S = g.cam.stroll.on; assert.ok(S); kinds.add(S.one ? 'one' : 'all');
    if (S.one) { assert.ok(g.cam.spread(S.one, g.cam.pos, g.cam.look, g.cam.fov) < 0.8); if (S.age > 0.5 && S.age < 1.2 && g.line) assert.equal(S.one, g.line.by); }
  }
  assert.deepEqual([...kinds].sort(), ['all', 'one']);
  const f = g.cam.forward, p0 = [...g.player.pos]; g.input.y = -1; await g.advance(30);
  assert.ok((g.player.pos[0] - p0[0]) * f[0] + (g.player.pos[2] - p0[2]) * f[2] < -0.3, 'back moves toward the lens');
  await g.advance(120); assert.ok(!g.cam.stroll.active, 'wandering off hands the camera back');
});
test('a hero talking alone on a walk is seen from the front, and a far speaker gets a cutaway', async () => {
  const say = who => Object.fromEntries(Object.entries(LONG).map(([k, v]) => [k, { ...v, who }]));
  for (const who of ['shrek', 'farquaad']) {
    const g = new Game(makeEnv(), { headless: true, quiet: true });
    await g.start(one(async g => { g.hero('shrek', [0, 0, -14, 0], { kit: 'stroll' }); g.add('farquaad', [0, 0, 30, Math.PI], { mode: 'fixed' }); g.chatter('w'); await g.reach([0, 0, 20], 'Walk'); await forever(g); }, 'meadow', say(who)));
    await settle(); g.input.y = 1; await g.advance(120);
    const S = g.cam.stroll.on, a = g.actor(who); assert.ok(S && g.cam.stroll.guided, who);
    assert.equal(S.one, a); assert.ok(g.cam.spread(a, g.cam.pos, g.cam.look, g.cam.fov) < 0.8);
    assert.ok((g.cam.pos[2] - a.pos[2]) * Math.cos(a.yaw) > 0, 'in front of the face');
    assert.equal(g.cam.staging().subjects[0], a);
    const z = g.player.pos[2]; await g.advance(60 * 6); assert.ok(g.player.pos[2] > z + 5, 'walking carries on');
    if (who === 'farquaad') assert.ok(!g.cam.stroll.on?.cutaway, 'and the camera comes back to the hero');
  }
});
test('Dragon and a small partner share a frame', async () => {
  const g = await manual(g => { const d = g.hero('donkey', [0, 0, 4, Math.PI]), D = g.add('dragon', [0, 0, -7, 0], { mode: 'fixed' }); D.look(d); D.data.head = [0, 2.8, -0.5]; return forever(g); }, 'meadow');
  const d = g.player, D = g.actor('dragon');
  for (const [a, b] of [[D, d], [d, D]]) { g.cam.frame(a, 'two', { with: b }); for (const w of [a, b]) assert.ok(g.cam.spread(w, g.cam.pos, g.cam.look, g.cam.fov) < 1); }
  g.cam.frame(D, 'close', { with: d }); assert.ok(g.cam.spread(D, g.cam.pos, g.cam.look, g.cam.fov) < 0.8);
  g.cam.follow({ snap: true, yaw: 0 }); g.cam.watch(D); await g.advance(180);
  assert.ok(g.cam.spread(D, g.cam.pos, g.cam.look, g.cam.fov) < 1 && g.cam.spread(d, g.cam.pos, g.cam.look, g.cam.fov) < 1, 'watch keeps both in view');
  g.cam.watch(null); assert.equal(g.cam.opts.watch, null);
});
test('narrow courses leave room to pass and repeated prompts ease off', async () => {
  const r = await autoplay(one(g => { g.hero('shrek', [0, 0, 0]); return g.games.course({ path: [[0, 0, 0], [0, 0, 60]], speed: 8, width: 1.6, every: 5 }).then(x => { g.vars.hits = x.hits; }); }, 'meadow'));
  assert.equal(r.g.vars.hits, 0);
  const g = await manual(g => { g.hero('shrek', [0, 0, 0]); return g.prompt({ label: 'Go' }); });
  const d0 = g.ui.prompt.dur; await g.advance(Math.ceil(d0 * 60) + 10); assert.ok(g.ui.prompt.dur > d0);
});
test('a clumsy player gets through a brawl and a hazard run', async () => {
  const { playtest } = await import('./tools/playtest.mjs');
  const r = await playtest(one(async g => { g.hero('shrek', [0, 0, -30]); const stop = g.games.hazard({ lives: 5, every: 1.5 }); await g.reach([0, 0, 30], 'Run'); stop(); await g.brawl({ foes: [{ type: 'knight', n: 3, at: [0, 0, 38] }] }); }, 'meadow'));
  assert.equal(r.state, 'done'); assert.deepEqual(r.out, []);
});
test('quiet chapters can earn three stars and overflow keeps named flags', async () => {
  const r = await autoplay(one(async g => { g.hero('shrek', [0, 0, 0]); await g.prompt({ label: 'Go' }); await g.prompt({ kind: 'hold', label: 'Hold' }); await g.minigame({ update: () => ({ q: 1 }) }); await g.games.search({ spots: { a: { at: [0, 0, 1], label: 'A', right: true } } }); }));
  assert.equal(r.g.stats.tries, 3);
  const s = { perfect: 0, found: 0, combo: 0, falls: 0 };
  assert.equal(Save.rate({ ...s, tries: 0 }), 3); assert.equal(Save.rate({ ...s, tries: 2, perfect: 1 }), 3); assert.equal(Save.rate({ ...s, tries: 12, perfect: 1 }), 2); assert.equal(Save.rate({ ...s, tries: 12, perfect: 3 }), 3);
  const m = { kept: 'yes' }; for (let i = 0; i < 200; i++) m[`chapter.scene${i}`] = i;
  const d = Save.complete(Save.blank(), 0, 3, 10, m, 27); assert.ok(Save.valid(d)); assert.equal(d.memo.m.kept, 'yes');
});
test('an idle hero turns when asked and lets go when steered', async () => {
  const g = await manual(g => { g.hero('shrek', [0, 0, 0], { yaw: 0 }); return forever(g); });
  const a = g.player; a.yaw = 0; a.turn(2); await g.advance(60); assert.ok(Math.abs(a.yaw - 2) < 0.01); assert.equal(a.facing, null);
  const b = g.add('donkey', [3, 0, 0]); a.turn(b); await g.advance(10); g.input.y = 1; await g.advance(5); assert.equal(a.facing, null);
});
test('chasers in the way step aside and orbits work round a point', async () => {
  const g = await manual(async g => { g.hero('shrek', [0, 0, -10, 0]); const c = g.add('guard', [0.5, 0, -2, Math.PI]); g.cam.orbit([0, 0, 0], { dur: 1 }); await g.wait(0.2); g.cam.follow({ snap: true, yaw: 0 }); await g.games.flee({ to: [0, 12], chasers: [c] }); g.vars.free = true; return forever(g); }, 'meadow');
  await g.advance(30); assert.ok(Number.isFinite(g.cam.focus));
  g.input.y = 1; g.input.press('run'); await g.advance(360);
  assert.equal(g.state, 'play'); assert.ok(g.vars.free); assert.ok(g.actor('guard').solid);
});
test('carried props follow their bearer until released', async () => {
  const g = await manual(async g => { const s = g.add('shrek', [0, 0, 0, 0]); const p = g.addProp('box', { at: [3, 3], size: [0.5, 0.5, 0.5], solid: true }); p.carry(s); await s.closeIn(g.add('donkey', [0, 0, 6, Math.PI])); g.vars.there = true; return forever(g); }, 'meadow');
  await g.advance(400); const s = g.actor('shrek'), p = g.props.get('box');
  assert.ok(g.vars.there && !p.col && p.pos[2] > s.pos[2] && Math.abs(s.distTo('donkey') - s.reachGap('donkey')) < 0.3);
  await Promise.all([p.to({ pos: [0, 0, 0] }, 0.2), g.advance(30)]); assert.equal(p.carrier, null); assert.ok(p.col);
  const d = g.actor('donkey').attach(s, { hold: 'under' }); assert.ok(s.reach.handR); d.attach(null); assert.deepEqual(s.reach, {});
});
test('brawls are framed from the side, vary their blows and answer a dodge', async () => {
  const g = await manual(g => { g.hero('shrek', [0, 0, 0, 0], { kit: 'ogre' }); return g.brawl({ foes: [{ type: 'dummy', at: [0, 0, 2], hp: 5000 }] }); }, 'meadow');
  await g.advance(2); const p = g.player, f = g.sys.fighters[0]; g.cam.idle = 5; await g.advance(180);
  const off = Math.abs(Math.atan2(f.pos[0] - p.pos[0], f.pos[2] - p.pos[2]) - g.cam.yaw); assert.ok(off > TUNE.fightSideRad * 0.7, String(off));
  const seen = new Set(); for (let i = 0; i < 60; i++) { g.input.tap('hit'); await g.advance(8); if (p.f.move) seen.add(p.f.move.clip); }
  assert.ok(seen.size >= 5, [...seen].join());
  await g.advance(120); p.f.counter = g.clock + 1; g.input.tap('hit'); await g.advance(3); assert.ok(p.f.move.heavy);
});
test('a hip throw and a heavy knockout put foes back on the ground', async () => {
  const g = await manual(g => { g.hero('fiona', [0, 0, 0, 0], { kit: 'kungfu' }); return g.brawl({ foes: [{ type: 'dummy', at: [0, 0, 1.5], hp: 500 }, { type: 'dummy', at: [6, 0, 6], hp: 500 }] }); }, 'meadow');
  await g.advance(2); const [f, o] = g.sys.fighters, y = f.pos[1];
  g.input.press('grab'); await g.advance(90); assert.ok(f.hp < f.maxHp && f.mode === 'walk' && Math.abs(f.pos[1] - y) < 0.1);
  g.sys.hurt(o, 1e4, g.player, { heavy: true }); await g.advance(10); assert.ok(o.pos[1] > y + 0.2); await g.advance(60); assert.ok(Math.abs(o.pos[1] - y) < 0.1 && o.mode === 'walk');
});
test('conversation coverage varies, remembers earlier exchanges and splits long lines', async () => {
  const long = 'This is a very long speech indeed, the sort that goes on and on well past the point where anyone would want to keep looking at one single angle of it.';
  const L = { ...TALK, 'b.1': { who: 'shrek', text: long, mood: 'warm', power: 0.5, dir: 'x' }, 'c.1': { who: 'donkey', text: 'I never thought I would miss you this much.', mood: 'heartbroken', power: 0.9, dir: 'x' } };
  const seen = [];
  const g = new Game(makeEnv(), { headless: true, quiet: true });
  await g.start(one(async g => {
    const s = g.hero('shrek', [0, 0, 0, 0]); s.look(g.add('donkey', [0, 0, 2.4, Math.PI]));
    await g.film(async () => { await g.talk(['a.1']); await g.talk(['a.2', 'a.3', 'a.4']); await g.talk(['b.1']); await g.talk(['c.1']); });
    await forever(g);
  }, 'meadow', L));
  let takes = -1;
  for (let i = 0; i < 60 * 40; i++) { await g.advance(); if (g.line && g.cam.takes !== takes) { takes = g.cam.takes; seen.push([g.line.id, g.cam.lit.kind]); const s = g.cam.staging().subjects[0]; assert.ok(g.cam.spread(s, g.cam.pos, g.cam.look, g.cam.fov) < 0.9, g.line.id); } }
  assert.equal(seen[0][1], 'two'); assert.notEqual(seen[1][1], 'two', 'the next exchange carries on');
  assert.ok(new Set(seen.map(s => s[1])).size >= 3, JSON.stringify(seen));
  assert.equal(seen.filter(s => s[0] === 'b.1').length, 2);
  assert.ok(['close', 'over'].includes(seen.at(-1)[1]));
});
test('an over-the-shoulder shot keeps the partner at the edge', async () => {
  const g = await manual(g => { g.add('shrek', [0, 0, 0, 0]); g.add('fiona', [0, 0, 2.4, Math.PI]); return forever(g); }, 'meadow');
  const f = g.actor('shrek'), s = g.actor('fiona'); g.cam.frame(f, 'over', { with: s, side: 1 });
  assert.equal(g.cam.lit.kind, 'over'); assert.ok(g.cam.pos[2] > s.pos[2]);
  assert.ok(g.cam.spread(f, g.cam.pos, g.cam.look, g.cam.fov) < 0.6); assert.ok(g.cam.spread(s, g.cam.pos, g.cam.look, g.cam.fov) > 0.6);
});
