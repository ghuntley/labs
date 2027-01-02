import test from 'node:test';
import assert from 'node:assert/strict';
import { BOOK, spot, walk, host } from './drive.mjs';
import * as R from '../../games/tomb-of-annihilation/js/rules.js';
import * as D from '../../games/tomb-of-annihilation/js/data.js';
import { Battle, dist } from '../../games/tomb-of-annihilation/js/battle.js';
import { makeTrial, autoplay, IDLE, TRIALS } from '../../games/tomb-of-annihilation/js/trials.js';
import { NO_INPUT } from '../../games/tomb-of-annihilation/js/game.js';
import { T, FEEL, DIFFICULTY } from '../../games/tomb-of-annihilation/js/tuning.js';
import { fightCues, trialCues } from '../../games/tomb-of-annihilation/js/audio.js';
import { shapeStick } from '../../games/tomb-of-annihilation/js/input.js';

const at = (site, o = {}) => { const S = R.startAt(site, { ...R.defaultHero(), ...o }, o.seed || 4); S.done[site + '.enter'] = 1; return S; };
const inp = o => ({ ...NO_INPUT, ...o });
const line = (t = 'A line of some length to read aloud.') => ({ w: 'n', v: 'x', t, m: 'calm' });
const all = k => { const out = new Set(); for (const s of Object.values(BOOK)) for (const sp of s.spots) walk(sp.body, n => n[k] && out.add(n[k])); return [...out]; };
const play = (tr, f = t => autoplay(t, 1 / 60), max = 120) => { for (let i = 0; i < max * 60 && !tr.over; i++) f(tr); return tr.over; };
const turnOf = (B, u) => { B.turn = B.order.indexOf(u); u.left = u.mv; u.act = u.acts; u.bonus = 1; };

test('every ability, status and kit is well formed', () => {
  for (const [id, a] of Object.entries(D.ABIL)) { if (a.st) assert.ok(D.STATUS[a.st], id); if (a.k === 'blast' || a.k === 'doom') assert.ok(a.a >= 1, id); }
  for (const c of [...Object.values(D.CLASSES), ...Object.values(D.FOES), ...Object.values(D.ALLIES)]) for (const k of c.kit) assert.ok(D.ABIL[k], `${c.name}: ${k}`);
  for (const c of Object.values(D.CLASSES)) for (const k of c.kit) assert.ok(D.ABIL[k].d, k);
  for (const [a, b] of D.RIVALS) { assert.equal(D.GODS[a].rival, b); assert.equal(D.GODS[b].rival, a); }
});

test('checks, effects and conditions', () => {
  const S = R.newGame();
  assert.equal(R.checkInfo(S, ['arc', 12]).who, 'ione');
  assert.ok(R.checkInfo(S, ['arc', 14], 'story').odds > R.checkInfo(S, ['arc', 14], 'hard').odds);
  const out = R.apply(S, 'xp+300 gold+50 item:crown clue clue +x bond:bram+5 hp-100', []);
  assert.equal(S.lvl, 2); assert.equal(S.gold, T.startGold + 50); assert.ok(S.known.omu); assert.ok(out.some(n => n.k === 'level'));
  assert.ok(R.hpOf(S, 'hero') > 0, 'story harm never kills');
  assert.ok(R.test(S, 'x&has:crown') && R.test(S, 'y|x') && R.test(S, '!y') && R.test(S, 'romance=none') && !R.test(S, 'cubes>=1'));
  R.apply(S, 'heal'); assert.deepEqual(S.hp, {});
});

test('travel costs days and supplies; camp restores', () => {
  const S = at('harbor'); S.guide = 'azaka';
  const j = R.travel(S, 'mezro');
  assert.equal(j.enc, 'e_chwinga'); assert.equal(S.day, 1 + j.days); assert.equal(S.sup, T.startSup - j.days);
  S.hp.hero = 0.3; R.rest(S); assert.deepEqual(S.hp, {});
  assert.equal(R.campAct(S, 'dengo', 'gift', 'tej').id, 'dengo_gift'); assert.equal(R.campAct(S, 'dengo', 'meal'), null);
  assert.ok(R.campAct(S, 'bram', 'meal')); assert.equal(R.campAct(S, 'ione', 'stars'), null);
  const w = R.wares(S)[0], g = S.gold; assert.ok(R.buy(S, w)); assert.equal(S.gold, g - w.price); assert.ok(!R.buy(S, { id: 'pot', price: 1e9 }));
});

test('saves are validated and resume where they were left', () => {
  assert.ok(R.validGame(R.newGame()));
  for (const bad of [null, {}, { ...R.newGame(), site: 'nowhere' }, { ...R.newGame(), lvl: 99 }, { ...R.newGame(), items: ['nope'] }]) assert.ok(!R.validGame(bad));
  const g = host(at('mezro')); g.run(0.5, inp({ y: 1 })); g.run(0.3);
  const h = host(JSON.parse(g.snapshot())); assert.ok(Math.abs(h.p.z - g.p.z) < 0.02);
  g.loose([{ fx: 'gold+100' }, line()]); assert.equal(JSON.parse(g.snapshot()).gold, g.S.gold - 100, 'mid-conversation saves keep the moment before');
  g.skipTalk(); g.travel('firefinger'); g.pump();
  const k = host(JSON.parse(g.snapshot())); assert.equal(k.kind, g.kind); assert.equal(k.S.day, g.S.day);
});

test('walking answers quickly at any frame rate', () => {
  const d = [];
  for (const hz of [30, 60, 144]) {
    const g = host(at('mezro')), z = g.p.z;
    g.run(T.accelS + 1 / hz, inp({ y: 1 }), 1 / hz); assert.ok(Math.abs(g.p.speed - T.walkMps) < 0.05);
    g.run(1 - T.accelS, inp({ y: 1 }), 1 / hz); d.push(z - g.p.z);
    g.run(T.stopS + 2 / hz, NO_INPUT, 1 / hz); assert.equal(g.p.speed, 0);
  }
  assert.ok(Math.max(...d) - Math.min(...d) < 0.2, d.join());
  assert.deepEqual(shapeStick(0.05, 0.05), [0, 0]); assert.ok(Math.abs(shapeStick(1, 0)[0] - 1) < 1e-9);
});

test('an early press is remembered and tapping a place walks there', () => {
  const g = host(at('harbor')), sp = g.open.find(s => s.fig && !s.exit);
  g.interact(); assert.equal(g.buf, T.inputBufferMs / 1000);
  Object.assign(g.p, g.L.approach(sp, g.p)); g.run(1 / 60); assert.equal(g.mode, 'talk');
  const h = host(at('harbor')); h.walkTo(0, 0, h.open.find(s => s.id === sp.id)); h.until(h => h.mode === 'talk', 15);
});

test('dialogue waits for the voice, branches and skips', () => {
  const g = host(at('mezro'), { voiceLen: () => 3 });
  g.loose([line(), line('second'), { c: [{ l: 'a', fx: '+a', ok: [] }, { l: 'b', cost: 1e6, ok: [] }] }, line('third'), { fx: '+done' }]);
  assert.equal(g.talk.dur, 3 + T.lineGapS);
  g.advance(); assert.notEqual(g.talk.line.t, 'second', 'guard against a double press');
  g.run(3.5); assert.equal(g.talk.line.t, 'second');
  g.skipTalk(); assert.ok(g.talk.opts); g.choose(1); assert.ok(g.talk.opts); g.choose(0); g.skipTalk();
  assert.equal(g.mode, 'walk'); assert.ok(g.S.flags.a && g.S.flags.done);
});

test('every battle in the story can be won', () => {
  let won = 0, n = 0;
  for (const s of Object.values(BOOK)) for (const sp of s.spots) walk(sp.body, q => {
    if (!q.fight) return;
    const S = R.startAt(s.id === 'wilds' ? 'orolunga' : s.id, { ...R.defaultHero(), cls: Object.keys(D.CLASSES)[n % 10] }, n + 1);
    let b;
    for (let k = 0; k < 5; k++) { b = new Battle(S, q.fight.split(' '), { lvl: R.fightLevel(S), losses: k, seed: n * 7 + k + 1 }); const o = b.run(); assert.ok(o, `stalled: ${q.fight}`); if (!k) { n++; if (o === 'won') won++; } if (o === 'won') break; }
    assert.equal(b.over, 'won', q.fight);
  });
  assert.ok(won / n > 0.75, `${won}/${n}`);
});

test('battle rules: flanking, telegraphs, mercy, revival and aid', () => {
  const S = at('omu'); S.guide = '';
  const B = new Battle(S, ['tinder', 'zombie'], { blocks: [], seed: 3 });
  const [h, a] = B.units, [boss, z] = B.alive(1);
  Object.assign(h, { x: 4, y: 4 }); Object.assign(z, { x: 5, y: 4 }); Object.assign(a, { x: 0, y: 0 });
  const base = B.hitOf(h, z); Object.assign(a, { x: 6, y: 4 }); assert.equal(B.hitOf(h, z), base + T.flankBonus);
  B.hurt(h, 9999, z, 'claw'); assert.equal(h.hp, 1, 'one killing blow from full health is survived');
  B.hurt(h, 5, z, 'claw'); assert.equal(h.hp, 0);
  turnOf(B, a); Object.assign(a, { x: 4, y: 5 }); assert.ok(B.use('potion', 4, 4)); assert.ok(h.hp > 0);
  turnOf(B, boss); Object.assign(boss, { x: 7, y: 4 }); assert.ok(B.use('breath', 4, 4)); assert.ok(B.danger(4, 4));
  const hp = h.hp; B.aid(0.2); assert.ok(h.hp > hp);
  Object.assign(h, { x: 0, y: 7 }); const before = h.hp; B.land(B.dooms[0]); assert.equal(h.hp, before, 'stepping out avoids the blow');
  const easy = new Battle(S, ['tinder', 'zombie'], { seed: 3, losses: 3 }); assert.ok(easy.alive(1)[0].max < boss.max);
  assert.ok(new Battle(S, ['tinder'], { diff: 'story' }).alive(1)[0].max < new Battle(S, ['tinder'], { diff: 'hard' }).alive(1)[0].max);
});

test('a battle played by hand: move, undo, strike, hit stop, victory and defeat', () => {
  const g = host(at('mezro'), { keep: true });
  g.loose([{ fight: 'zombie zombie' }, { fx: '+won1' }]); g.until(g => g.myTurn);
  const F = g.fight, u = F.B.cur, from = [u.x, u.y], c = [...F.B.reach(u).values()].find(c => c.c === 1);
  assert.ok(g.tapCell(c.x, c.y)); g.until(g => g.myTurn); g.undoMove(); g.until(g => g.myTurn); assert.deepEqual([u.x, u.y], from);
  const f = F.B.alive(1)[0]; Object.assign(f, { x: u.x + 1, y: u.y }); Object.assign(F.units[f.uid], g.L.cellPos(f.x, f.y));
  u.hit = 100; assert.ok(g.tapCell(f.x, f.y)); g.until(g => F.stop > 0, 5); assert.ok(F.stop <= T.critStopMs / 1000);
  for (const e of F.B.alive(1)) F.B.hurt(e, 9999, u, 'steel'); F.B.check(); g.pull();
  g.until(g => g.count.fightEnd); g.finishFight('done'); assert.ok(g.S.flags.won1);
  const cues = g.log.filter(e => e.type === 'fx').flatMap(fightCues).map(c => c[0]);
  for (const k of ['hit', 'die', 'won']) assert.ok(cues.includes(k) || (k === 'hit' && cues.includes('crit')), k);

  g.loose([{ fx: '+doomed' }, { fight: 'zombie' }]);
  const lose = () => { const B = g.fight.B; for (const q of B.alive(0)) { q.saved = true; B.hurt(q, 9999, null, 'claw'); } B.check(); g.pull(); g.until(g => g.fight.shown); };
  lose(); g.finishFight('retry'); assert.equal(g.fight.losses, 1); lose(); g.finishFight('back');
  assert.equal(g.mode, 'walk'); assert.ok(!g.S.flags.doomed); assert.equal(g.S.stats.losses, 2);
});

test('a blast strikes everyone in it at once', () => {
  const S = at('mezro'); R.setLevel(S, 5);
  const g = host(S); g.loose([{ fight: 'zombie zombie zombie zombie' }]); g.until(g => g.myTurn);
  const F = g.fight, B = F.B, u = B.units.find(q => q.id === 'ione'), foes = B.alive(1);
  B.blocks.clear(); turnOf(B, u); Object.assign(u, { x: 2, y: 3 });
  foes.forEach((f, i) => Object.assign(f, { x: 6 + (i % 2), y: 3 + (i >> 1) })); foes[0].hp = 1;
  assert.ok(B.use('fireball', 6, 3)); g.pull();
  g.until(() => F.units[foes[0].uid].hp === 0, 3);
  for (const f of foes) { assert.equal(F.units[f.uid].hp, f.hp); if (f.hp > 0) assert.ok(F.units[f.uid].st.burn); }
  assert.ok(F.wait > 0 && F.stop > 0);
});

test('every challenge can be won on every difficulty, and idling loses', () => {
  const ids = all('play');
  for (const k of TRIALS) assert.ok(ids.some(i => i.split(' ')[0] === k), k);
  for (const id of ids) {
    for (const d of Object.values(DIFFICULTY)) for (let s = 1; s <= 3; s++) assert.equal(play(makeTrial(id, { seed: s, ease: d.ease, canFail: true })), 'won', `${id} ${d.name} ${s}`);
    const tr = makeTrial(id, { seed: 2 });
    if (!tr.board) { assert.equal(play(tr, t => t.step(1 / 60, IDLE)), 'lost', id); assert.ok(tr.why); }
  }
});

test('lanes: jump height, buffer, late jumps and mercy', () => {
  const run = things => { const t = makeTrial('run', { seed: 1 }); t.things = things; for (let i = 0; i < 80; i++) t.step(1 / 60, IDLE); return t; };
  let t = run([]), top = 0, air = 0;
  t.step(1 / 60, { ...IDLE, actP: true }); while (t.h > 0) { top = Math.max(top, t.h); air += 1 / 60; t.step(1 / 60, IDLE); }
  assert.ok(Math.abs(top - T.jumpHeightM) < 0.15); assert.ok(air < T.jumpTimeS * 2);
  t.step(1 / 60, { ...IDLE, actP: true }); while (!(t.vh < 0 && t.h < 0.5)) t.step(1 / 60, IDLE);
  t.step(1 / 60, { ...IDLE, actP: true }); for (let i = 0; i < 8; i++) t.step(1 / 60, IDLE); assert.ok(t.vh > 0, 'buffered jump');
  t = run([]); t.things = [{ d: t.d + 0.5, lane: 0, k: 'low' }]; while (t.d < t.things[0].d + 0.3) t.step(1 / 60, IDLE);
  t.step(1 / 60, { ...IDLE, actP: true }); for (let i = 0; i < 20; i++) t.step(1 / 60, IDLE); assert.equal(t.lives, t.maxLives, 'a slightly late jump counts');
  t = run([]); t.things = [{ d: t.d + 1, lane: 0, k: 'high' }, { d: t.d + 3, lane: 0, k: 'high' }]; for (let i = 0; i < 60; i++) t.step(1 / 60, IDLE); assert.equal(t.lives, t.maxLives - 1);
  t.step(1 / 60, { ...IDLE, x: -1, dx: -1 }); for (let i = 0; i < 15; i++) t.step(1 / 60, { ...IDLE, x: -1 }); assert.equal(t.lane, -1);
  assert.deepEqual(trialCues({ type: 'bad' }), [['bad', 1, 1]]);
});

test('rhythm windows and puzzle rules', () => {
  const t = makeTrial('ritual'); const n = t.notes[0];
  t.t = n.t - T.hitWindowMs / 1000 - 0.05; t.step(0.001, { ...IDLE, actP: true }); assert.equal(t.got, 0);
  t.t = n.t - T.hitWindowMs / 1000 + 0.02; t.step(0.001, { ...IDLE, actP: true }); assert.equal(t.got, 1);
  for (let s = 1; s < 20; s++) {
    const l = makeTrial('logic wongo', { seed: s }); assert.equal([0, 1, 2, 3].filter(f => l.claims.filter(c => c[0](f)).length === 1).length, 1);
    const k = makeTrial('keys', { seed: s }), want = [...new Set(k.parts.flat())].sort().join(); assert.equal(k.opts.filter(o => o.k.join() === want).length, 1);
  }
  const p = makeTrial('path ijin', { seed: 3 }); p.press(p.answer()); p.undo(); assert.equal(p.trail.length, 0);
  for (let i = 0; i < (T.puzzleHintS + 1) * 10; i++) p.step(0.1); assert.ok(p.hinted);
  const k = makeTrial('keys', { canFail: true }); for (let i = 0; i < 3; i++) k.press((k.answer() + 1) % 6); assert.equal(k.over, 'lost');
});

test('a course returns to where it began; failure eases the retry', () => {
  const g = host(at('market')); const x = g.p.x;
  g.loose([{ play: 'run', no: [{ fx: '+lost' }] }, { fx: '+after' }]);
  assert.equal(g.kind, 'course'); g.beginTrial(); g.until(g => g.count.trialEnd, 60);
  g.finishTrial('retry'); assert.ok(g.trial.tr.ease > 0); g.finishTrial('done'); g.pump();
  assert.equal(g.kind, 'site'); assert.equal(g.p.x, x); assert.ok(g.S.flags.lost && g.S.flags.after);
  assert.ok(FEEL.assist);
});

test('camp and the shrines', () => {
  const g = host(at('mezro')); assert.ok(g.camp()); g.pump(); g.skipTalk(); g.pump();
  assert.equal(g.kind, 'camp'); assert.equal(g.open.length, 5);
  g.visit(g.open[0]); g.campTalk(g.open[0].id); while (g.mode === 'talk') { if (g.talk.opts) g.choose(g.talk.opts[0].i); else g.advance(true); }
  const again = host(JSON.parse(g.snapshot())); assert.equal(again.kind, 'camp'); assert.equal(again.S.day, g.S.day);
  g.leaveCamp(); g.pump(); assert.equal(g.S.site, 'mezro'); assert.equal(g.kind, 'site');
  const o = host(at('omu')); o.S.cubes = R.SHRINES.slice(0, 8).map(k => BOOK[k].god); o.travelDirect(R.SHRINES[8]); o.pump();
  assert.equal(o.req.enc, 'robbed');
  assert.ok(spot('omu', 'shrines')); assert.equal(dist({ x: 0, y: 0 }, { x: 2, y: 1 }), 2);
});
