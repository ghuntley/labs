// Timing rules, forgiveness and the promises made to scene authors.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stage, run } from './harness.mjs';
import { FEEL } from '../../../games/spaceballs/js/play/tuning.js';
import { damage } from '../../../games/spaceballs/js/play/util.js';

const DT = 1 / 60;
// Start an activity under manual control.
async function manual(id, o, opt = {}) {
  const out = { ev: [] };
  const on = new Proxy({}, { get: (_, k) => () => out.ev.push(k) });
  out.g = await stage(async g => { if (opt.set !== 'space') g.hero('starr', 'start'); opt.pre?.(g); const p = g.play(id, { ...o, on }); out.s = g.activity.s; out.r = await p; }, opt);
  out.press = (b = 'a', more = {}) => out.g.tick(DT, { hit: { [b]: true }, down: { [b]: true }, ...more });
  out.wait = (t, i) => out.g.tick(t, i);
  out.until = async (f, max = 20, i = {}) => { for (let t = 0; t < max && !f(out.s); t += DT) await out.g.tick(DT, i); assert.ok(f(out.s), 'condition never met'); };
  return out;
}
const helmet = (z = -13) => g => g.spawn('helmet', 'helmet', [0, z]);

test('rhythm judges by distance from the beat', async () => {
  const R = FEEL.rhythm;
  for (const [off, want] of [[0, 'perfect'], [R.perfectS - 0.03, 'perfect'], [-(R.perfectS + 0.03), 'good'], [R.goodS + 0.03, 'ok'], [R.okS + 0.1, 'miss']]) {
    const got = []; const m = await manual('rhythm', { pattern: 'x...x', bpm: 60, onBeat: (g, s, i, r) => got.push(r) });
    const n = m.s.notes[0]; await m.until(s => s.t >= n.t + off - DT * 1.5); await m.press(); await m.wait(0.5);
    assert.equal(got[0], want, `offset ${off}`);
  }
});
test('rhythm: an early stray press is ignored, holds need holding, assist forgives', async () => {
  const m = await manual('rhythm', { pattern: 'x---..x', bpm: 120 });
  await m.press(); assert.equal(m.s.notes[0].done, undefined);
  await m.until(s => s.t >= s.notes[0].t - DT); await m.press(); await m.wait(0.4);
  assert.ok(!m.s.notes[0].holding && !m.s.notes[0].kept, 'released hold drops');
  const a = await manual('rhythm', { beats: 3, need: 0.9 }, { game: { assist: true } }); await a.wait(8); assert.ok(a.r);
  const f = await manual('rhythm', { beats: 3, need: 0.9 }); await f.wait(8); assert.equal(f.g.stats.fails, 1);
  const soft = await manual('rhythm', { beats: 3, need: 0.9, soft: true }); await soft.wait(8); assert.equal(soft.r, 'ok');
});

test('duel: parry inside the window opens the foe, too early does not', async () => {
  for (const [lead, good] of [[0.1, true], [FEEL.duel.parryS + 0.15, false]]) {
    const m = await manual('duel', { foe: 'helmet', attacks: ['slash'] }, { pre: helmet() });
    await m.until(s => s.wind > 0 && s.wind <= lead); await m.press('b'); await m.wait(lead + 0.2);
    assert.equal(m.ev.includes('parry'), good); assert.equal(m.ev.includes('hurt'), !good);
  }
});
test('duel: a slightly late parry still counts', async () => {
  const m = await manual('duel', { foe: 'helmet', attacks: ['slash'] }, { pre: helmet() });
  await m.until(s => s.late > 0); await m.press('b'); await m.wait(0.1); assert.ok(m.ev.includes('parry'));
});
test('duel: heavy blows beat a lazy block but not a dodge', async () => {
  let m = await manual('duel', { foe: 'helmet', attacks: ['heavy'] }, { pre: helmet() });
  await m.until(s => s.wind > 0 && s.wind <= 0.3); await m.press('b'); await m.wait(0.5); assert.ok(m.ev.includes('hurt'));
  m = await manual('duel', { foe: 'helmet', attacks: ['heavy'] }, { pre: helmet() });
  await m.until(s => s.wind > 0 && s.wind <= 0.15); await m.press('c'); await m.wait(0.4); assert.ok(!m.ev.includes('hurt') && m.s.open > 0);
});
test('duel: stops at the requested share of health', async () => {
  const r = await run('duel', { foe: 'helmet', until: 0.5 }, { pre: helmet() }); assert.ok(r.s.fhp <= 50 && r.s.fhp > 20);
});
test('buffered presses come out when ready; stale ones do not', async () => {
  for (const [early, fires] of [[0.1, true], [0.3, false]]) {
    const m = await manual('brawl', { foes: [[0, 10]] });
    await m.press(); const n = m.s.chain; m.s.cool = early; await m.press(); await m.wait(early + 0.05);
    assert.equal(m.s.chain > n, fires);
  }
});

test('damage: mercy time, difficulty, soft failure', async () => {
  const m = await manual('shoot', { foes: [[0, 20]] });
  damage(m.g, m.s, 10); damage(m.g, m.s, 10); assert.equal(m.s.hp, 90);
  const e = await manual('shoot', { foes: [[0, 20]] }, { game: { diff: 0 } }); damage(e.g, e.s, 10); assert.equal(e.s.hp, 95);
  const s = await manual('shoot', { foes: [[0, 20]], soft: true }); s.s.hp = 5; assert.equal(damage(s.g, s.s, 50), false); assert.ok(s.s.hp > 5);
  m.s.hp = 5; m.s.mercy = 0; assert.equal(damage(m.g, m.s, 50), true); await m.wait(FEEL.blooperS + 0.1); assert.equal(m.g.stats.fails, 1);
});

test('fly: rolling avoids a collision', async () => {
  for (const roll of [false, true]) {
    const m = await manual('fly', { rings: 0, hazards: 0, hazardAt: [{ at: 0.2, x: 0, y: 0 }], len: 600, speed: 60 }, { set: 'space' });
    await m.until(s => s.d > 105); if (roll) await m.press('b'); await m.wait(0.6);
    assert.equal(m.s.hits, roll ? 0 : 1);
  }
});
test('fly: original options and events', async () => {
  let at = 0; const r = await run('fly', { len: 900, speed: 60, foes: 2, onAt: [{ at: 0.5, fn: (g, s) => { at++; assert.ok(s.d > 0 && s.ship); } }] }, { set: 'space' });
  assert.equal(at, 1); assert.ok(r.events.includes('ring') && r.events.includes('kill'));
  assert.equal([...r.g.props.keys()].filter(k => !r.g.set.props?.[k]).length, 0, 'cleans up');
});

test('aim: hits, misses, warnings and timeouts', async () => {
  let hit = 0; const r = await run('aim', { cam: 'est', targets: [{ at: [0, 3, 0], hp: 2 }, { at: [4, 3, 0] }], onHit: () => hit++ });
  assert.equal(hit, 2); assert.ok(r.events.includes('hit'));
  const w = await run('aim', { cam: 'est', miss: true, need: 3, targets: [{ at: [0, 3, 0] }] }); assert.equal(w.events.filter(e => e === 'hit').length, 3);
  const m = await manual('aim', { cam: 'est', miss: true, need: 3, targets: [{ at: [0, 3, 0] }] });
  await m.wait(0.1); const c = m.g.cam.project(m.s.list[0].th);
  await m.press('a', { pointer: true, ax: c.x, ay: c.y }); await m.wait(0.5); assert.ok(m.ev.includes('oops'));
  const sp = await run('aim', { cam: 'est', need: 3, spawn: g => ({ at: [g.rand.range(-5, 5), 3, 0] }) }); assert.ok(sp.r);
  const t = await manual('aim', { cam: 'est', time: 1, soft: true, targets: [{ at: [0, 3, 0] }] }); await t.wait(3); assert.equal(t.r, 'ok');
});
test('aim: touch gets a wider target', async () => {
  const rad = async device => { const m = await manual('aim', { cam: 'est', targets: [{ at: [0, 3, 0] }] }); await m.wait(0.1, { device, pointer: true, ax: 0.9, ay: 0.9 }); return m.s.list[0].r; };
  assert.ok(await rad('touch') > await rad('keys'));
});

test('shoot: waves, kills and callbacks', async () => {
  let k = 0; const r = await run('shoot', { waves: [[[0, -5]], [{ at: [3, -5], hp: 20 }]], onKill: () => k++ });
  assert.equal(k, 2); assert.ok(r.events.includes('wave') && r.events.includes('kill'));
  assert.equal(r.g.player.held.R, null); assert.equal(r.g.actors.size, 1);
  const f = await run('shoot', { reflect: true, foes: [[0, -5]] }); assert.ok(f.events.includes('reflect'));
});
test('focus reports progress and lifts', async () => {
  let last = 0; const r = await run('focus', { dur: 2, lift: { thing: 'box', h: 2 }, onK: (g, s, k) => { last = k; } }, { pre: g => g.prop('box', { at: [0, 0, -5], shape: 'box' }) });
  assert.equal(last, 1); assert.ok(Math.abs(r.g.prop('box').y - 2) < 0.01); assert.equal(r.g.emitters.size, 0);
});
test('ending early through max or until cleans up', async () => {
  for (const [id, o, opt] of [['fly', {}, { set: 'space' }], ['duel', { foe: 'helmet' }, { pre: helmet() }], ['shoot', { foes: [[0, 0]] }, {}], ['tug', { foe: 'helmet' }, { pre: helmet() }], ['focus', { beam: { from: 'player', to: [0, 1, 0] } }, {}]]) {
    const r = await run(id, { ...o, max: 1.5 }, { ...opt, game: { quick: false } });
    assert.equal(r.r, 'time'); assert.equal(r.g.qte, null); assert.equal(r.g.emitters.size, 0);
    const open = new Set(); for (const e of [...r.g.log, ...r.g.events]) if (e.type === 'loop') e.stop ? open.delete(e.id) : open.add(e.id);
    assert.equal(open.size, 0, `${id} left a loop playing`);
    if (r.g.player) assert.ok(!r.g.player.driven);
  }
});
