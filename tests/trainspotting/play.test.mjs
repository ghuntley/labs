import test from 'node:test';
import assert from 'node:assert/strict';
import { mod, play, Director, autopilot, layoutsFor, GAMES } from './harness.mjs';
const { HOME } = await mod('play/index.js');
const { chapter, scene } = await mod('core/script.js');
const R = await mod('play/fives-rules.js');
const { P } = await mod('play/tuning.js');
const cues = await mod('core/cues.js');
const { MODELS } = await mod('core/roster.js');

const mk = (set, run, o = {}) => chapter({ id: 't', lines: { a: 'spud!manic: Go on then.\nrenton!wry: Aye.' }, scenes: [scene({ id: 's', set, cast: { spud: 'mid2' }, run, ...o })] });
const AT = { aim: 'hide' };
async function once(name, o = {}, set = HOME[name], dt = 1 / 30) {
  let r; const log = await play(mk(set, function* (g) { r = yield g.play(name, o); }, { me: ['renton', AT[name] || 'start'], cast: {} }), { limit: 400, dt });
  return { r, log };
}

for (const name in HOME) test(`${name} can be won`, async () => {
  const { r, log } = await once(name);
  assert.deepEqual(log.fails, []); assert.ok(r.won, name); assert.ok(r.score >= 0 && r.score <= 1);
  for (const s of log.sfx) assert.ok(cues.SFX.includes(s), `sfx ${s}`);
  for (const s of log.models) assert.ok(MODELS.includes(s), `model ${s}`);
  for (const s of log.anims) assert.ok(cues.ANIMS.includes(s) || cues.ONCE.includes(s), `anim ${s}`);
});

test('variants and callbacks', async () => {
  const seen = [];
  const cases = [
    ['chase', { end: 'caught', buddy: 'spud', traffic: true, barks: 'a', beats: [{ at: 0.5, fn: function* (G) { seen.push('beat'); yield G.g.say('a.0'); } }] }],
    ['dash', { stumble: true, via: ['phone'], to: 'bookies', meter: 'Guts' }],
    ['football', { sec: 40, moments: ['foul', 'miss', 'blast', 'nutmeg', 'score'].map((kind, i) => ({ kind, who: ['sickboy', 'begbie', 'tommy', 'spud', 'renton'][i], fn: function* (who, G) { seen.push(kind); yield G.g.freeze('X', '', { on: who, sec: 0.2 }); } })) }],
    ['sneak', { items: ['a1', 'a6'], guards: [{ model: 'guard', route: ['a3', 'a11'] }, { model: 'man', at: 'clerk' }], exit: 'door' }],
    ['sneak', { guards: [{ model: 'begbie', at: 'a5', sleep: true, anim: 'sleep' }], exit: 'a10' }],
    ['carry', { helper: 'spud', to: 'window' }],
    ['brawl', { mode: 'dodge', sec: 8, foes: ['hardman', { id: 'punter', throws: true }] }],
    ['brawl', { mode: 'escape', to: 'backdoor' }],
    ['brawl', { foes: ['punter'], waves: 2, allies: ['spud'] }],
    ['swim', { currents: true, exit: 'end' }],
    ['aim', { targets: [{ at: 'lawn', move: 3 }, { id: 'dog', avoid: true }], onHit: () => seen.push('hit') }],
    ['pool', { mode: 'miss', rival: 'begbie' }], ['pool', { mode: 'fluke', shots: 2 }],
    ['dance', { partner: 'spud', n: 12 }], ['keepy', { wall: true, flat: true, n: 4 }], ['bingo', { calls: [5, 11, 22, 40], rigged: true }],
    ['climb', { to: [0, -4.6] }], ['cross', { group: ['spud', 'sickboy', 'begbie'] }], ['juggle', { need: 3, sec: 40 }], ['endure', { sec: 12, waves: 2, onWave: function* (i, G) { seen.push('wave'); yield 0.2; } }],
  ];
  for (const [name, o] of cases) {
    let r; const log = await play(mk(HOME[name], function* (g) { if (name === 'aim') g.add('dog', 'dog', 'dog'); r = yield g.play(name, o); }, { me: ['renton', AT[name] || 'start'], cast: {} }), { limit: 400 });
    assert.ok(r.won, `${name} ${JSON.stringify(o)} ${log.fails}`);
  }
  for (const k of ['beat', 'foul', 'miss', 'blast', 'nutmeg', 'score', 'hit', 'wave']) assert.ok(seen.includes(k), k);
});

async function live(name, o = {}) {
  const ch = mk(HOME[name], function* (g) { yield g.play(name, o); yield 100; }, { cast: {} });
  const d = new Director(ch, {}, { games: GAMES, layouts: await layoutsFor(ch) }); d.start(); return d;
}
const run = (d, sec, inp = {}) => { for (let t = 0; t < sec; t += 1 / 60) d.update(1 / 60, typeof inp === 'function' ? inp(d) : inp); };

test('doing nothing loses the games that should be lost, and retry restores the start', async () => {
  for (const name of ['dash', 'brawl', 'dance', 'keepy', 'climb', 'wreck', 'juggle', 'search', 'endure']) {
    const d = await live(name), at = d.pos(d.me); run(d, 200);
    assert.equal(d.mode, 'fail', name); d.retry(); assert.equal(d.mode, 'play');
    assert.ok(Math.hypot(d.me.x - at.x, d.me.z - at.z) < 3, name); assert.ok(d.game.ease > 0);
  }
});

test('presses during a hit stop are kept', async () => {
  const d = await live('wreck'); let got = 0; d.game.tick = (dt, i) => { if (i.act) got++; };
  d.hitstop(100); d.update(1 / 60, { act: true }); run(d, 0.2); assert.equal(got, 1);
});

test('rhythm windows hold at 30 and 60 steps a second', async () => {
  for (const dt of [1 / 30, 1 / 60]) for (const n of ['dance', 'keepy', 'chase']) assert.ok((await once(n, {}, HOME[n], dt)).r.won, n);
});

test('people are never targets', async () => {
  const ch = mk('park', function* (g) { yield g.play('aim', { targets: [{ id: 'spud' }, 'lawn'] }); }, { me: ['renton', 'hide'] });
  const d = new Director(ch, {}, { games: GAMES, layouts: await layoutsFor(ch) }); d.start();
  assert.ok(d.game.list[0].avoid); assert.equal(d.game.need, 1);
});

test('football rules play a full match and survive the wire', () => {
  const m = R.createMatch({ seed: 5, seconds: 60 }); R.join(m, 7); R.join(m, 8);
  assert.notEqual(R.slotOf(m, 7).team, R.slotOf(m, 8).team);
  for (let i = 0; i < 20 * 90; i++) { R.input(m, 7, { x: 1e9, z: NaN, kick: i % 50 === 0 }); R.step(m, 0.05); }
  assert.ok(m.round >= 2);
  const c = R.restore(JSON.parse(JSON.stringify(R.snapshot(m))));
  assert.deepEqual(c.score, m.score); assert.equal(R.slotOf(c, 8).slot, R.slotOf(m, 8).slot);
  for (const p of m.players) assert.ok(Math.abs(p.x) <= R.PITCH.hx && Math.abs(p.z) <= R.PITCH.hz);
  R.leave(m, 7); assert.equal(R.slotOf(m, 7), null);
});

test('mashing through a brawl costs more than fighting well', async () => {
  const bout = async (seed, mash) => {
    let r; const ch = mk('volley', function* (g) { r = yield g.play('brawl', { soft: true }); }, { cast: {} });
    const d = new Director(ch, {}, { games: GAMES, layouts: await layoutsFor(ch), seed }); d.start();
    for (let i = 0; i < 4000 && !r; i++) {
      const G = d.game; let inp = autopilot(d);
      if (mash && G) { const f = G.foes.filter(f => f.st !== 'ko').sort((a, b) => a.p.dist(d.me) - b.p.dist(d.me))[0]; if (f) { const l = f.p.dist(d.me) || 1; inp = { mx: (f.p.x - d.me.x) / l, mz: (f.p.z - d.me.z) / l, act: i % 5 === 0 }; } }
      d.update(1 / 30, inp);
    }
    return r.score;
  };
  let good = 0, bad = 0; for (const s of [1, 2, 3, 4]) { good += await bout(s, false); bad += await bout(s, true); }
  assert.ok(bad < good - 0.4, `${bad} vs ${good}`);
});

test('running out of breath in a chase winds you until some comes back', async () => {
  const d = await live('chase'); d.game.obs = []; d.game.loot = [];
  run(d, P.chaseStaminaSec + 0.2, { altHeld: true }); assert.ok(d.game.winded);
  run(d, 0.4, { altHeld: true }); assert.ok(d.game.stam > 0.1);
});
