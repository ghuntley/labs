// The second family of set pieces: timing rules and the original contracts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stage, run } from './harness.mjs';
import { FEEL } from '../../../games/spaceballs/js/play/tuning.js';

const DT = 1 / 60;
async function manual(id, o, opt = {}) {
  const out = { ev: [] };
  const on = new Proxy({}, { get: (_, k) => () => out.ev.push(k) });
  out.g = await stage(async g => { g.hero('starr', opt.at || 'start'); opt.pre?.(g); const p = g.play(id, { ...o, on }); out.s = g.activity.s; out.r = await p; }, opt);
  out.press = (b = 'a', more = {}) => out.g.tick(DT, { hit: { [b]: true }, down: { [b]: true }, ...more });
  out.wait = (t, i) => out.g.tick(t, i);
  out.until = async (f, max = 20, i = {}) => { for (let t = 0; t < max && !f(out.s); t += DT) await out.g.tick(DT, i); assert.ok(f(out.s), 'condition never met'); };
  return out;
}

test('balance: callbacks, grace at the edge, drops and failure', async () => {
  let lean = 0, drops = 0, legs = 0;
  const r = await run('balance', { path: [[0, -12], [0, -9]], onLean: () => lean++, onLeg: () => legs++ });
  assert.ok(lean > 10); assert.equal(legs, 2); assert.ok(!r.g.player.driven); assert.equal(r.g.player.roll, 0);
  const m = await manual('balance', { dur: 30, drops: 2, onDrop: () => drops++ });
  m.s.v = 1; m.s.vel = 2; await m.wait(FEEL.balance.graceS * 0.5, { x: 1 }); assert.equal(drops, 0, 'grace');
  await m.wait(FEEL.balance.graceS, { x: 1 }); assert.equal(drops, 1); assert.ok(m.ev.includes('drop'));
  await m.wait(6, { x: 1 }); assert.equal(m.g.stats.fails, 1);
  const soft = await manual('balance', { dur: 8, drops: 1, soft: true }); await soft.wait(10, { x: 1 }); assert.equal(soft.r, 'ok');
});
test('balance: bracing calms the load', async () => {
  const m = await manual('balance', { dur: 20 }); m.s.v = 0.8; await m.press(); await m.wait(0.6); assert.ok(Math.abs(m.s.v) < 0.4);
});

test('run: jumping clears, standing hits, late jumps are forgiven', async () => {
  const o = { path: [[0, -15], [0, 25]], speed: 6, obstacles: [{ at: 0.3, kind: 'hurdle' }], pickups: 0 };
  for (const [lead, hit] of [[0.25, 0], [null, 1], [-0.02, 0], [-0.3, 1]]) {
    const m = await manual('run', o);
    if (lead !== null) { await m.until(s => (s.obs[0].d - s.d) / s.vel <= lead); await m.press(); }
    await m.wait(4); assert.equal(m.s.hits, hit, `lead ${lead}`);
  }
  const hi = { ...o, obstacles: [{ at: 0.3, kind: 'high' }] };
  let m = await manual('run', hi); await m.until(s => (s.obs[0].d - s.d) / s.vel <= 0.3); await m.press('b'); await m.wait(1); assert.equal(m.s.hits, 0);
  m = await manual('run', hi); await m.until(s => (s.obs[0].d - s.d) / s.vel <= 0.3); await m.press('a'); await m.wait(1); assert.equal(m.s.hits, 1);
});
test('run: original options', async () => {
  let k = 0; const r = await run('run', { path: ['start', [0, 0], [3, 10]], obstacles: [0.3, 0.6], model: undefined, color: 0xffffff, size: [1, 1, 1], onK: (g, s, v) => { k = v; } });
  assert.equal(k, 1); assert.equal(r.g.props.size, 0);
  const t = await manual('run', { path: ['start', 'end'], time: 1 }); await t.wait(3); assert.equal(t.g.stats.fails, 1); assert.equal(t.g.timer, null);
  const m = await manual('run', { path: ['start', 'end'], obstacles: [{ at: 0.2, x: 0 }] }); await m.wait(3); assert.ok(m.ev.includes('hit'));
});

test('sneak: suspicion, acting natural, reset and failure', async () => {
  const guard = { at: [0, 0, -10, Math.PI] };
  let m = await manual('sneak', { to: 'end', guards: [guard] });
  await m.wait(FEEL.sneak.graceS * 0.6); assert.equal(m.s.seen, 0); assert.ok(m.ev.includes('seen'));
  await m.wait(4); assert.equal(m.g.stats.fails, 1);
  let n = 0; m = await manual('sneak', { to: 'end', guards: [guard], caught: 'reset', onCaught: () => n++ }); await m.wait(3); assert.ok(n >= 1); assert.ok(m.ev.includes('caught'));
  m = await manual('sneak', { to: 'end', guards: [guard], freeze: true }); await m.wait(2, { down: { b: true } }); assert.equal(m.s.seen, 0);
  m = await manual('sneak', { to: 'end', guards: [guard], distract: true }); await m.press('b'); await m.wait(2); assert.equal(m.s.seen, 0); assert.ok(m.ev.includes('distract'));
});

test('search: finds, decoys and callbacks', async () => {
  const got = []; const r = await run('search', { items: [{ at: [0, -10], onFind: (g, s, q) => got.push(q.i) }, [3, -8]], onFind: (g, s, q) => got.push('all' + q.i) });
  assert.deepEqual(got, [0, 'all0', 'all1']); assert.equal(r.g.props.size, 0);
  const m = await manual('search', { items: [{ at: [0, -14], decoy: true }, [10, 10]] }); await m.wait(0.1); assert.ok(m.g.prompt); await m.press(); assert.ok(m.ev.includes('decoy'));
  await m.press('b'); assert.ok(m.ev.includes('ping'));
  const a = await run('search', { items: [[0, -10], [2, -5]], auto: true, need: 2 }); assert.equal(a.s.got, 2);
});

test('scrub: stops, misses and the direction callback', async () => {
  const stops = []; let dir = 0;
  await run('scrub', { stops: [0.5, 0.2], onScrub: (g, s, v, d) => { dir = Math.max(dir, d); }, onStop: (g, s, i) => stops.push(i) });
  assert.deepEqual(stops, [0, 1]); assert.ok(dir > 0.5);
  const m = await manual('scrub', { stops: [0.8] }); await m.press(); assert.ok(m.ev.includes('miss'));
});

test('keypad: rapid entry, misses, pacing', async () => {
  const keys = []; const m = await manual('keypad', { code: '12345', onKey: (g, s, i, k) => keys.push(k) });
  await m.wait(DT, { pick: 8 }); assert.ok(m.ev.includes('miss'));
  for (let i = 0; i < 5; i++) await m.wait(DT * 2, { pick: i });
  await m.wait(0.5); assert.equal(keys.join(''), '12345'); assert.ok(m.r);
  const p = await manual('keypad', { code: '12', gap: 1 }); await p.wait(DT, { pick: 0 }); await p.wait(DT, { pick: 1 }); assert.equal(p.s.i, 1); await p.wait(1.1); await p.wait(DT, { pick: 1 }); assert.equal(p.s.i, 2);
});

test('steps: order, limits, soft timeouts and held steps', async () => {
  const seen = []; await run('steps', { steps: [{ label: 'a', fn: () => seen.push(1) }, { label: 'b', button: 'b', fn: () => seen.push(2) }] }); assert.deepEqual(seen, [1, 2]);
  const m = await manual('steps', { limit: 1, steps: [{ label: 'a' }, { label: 'b', button: 'c' }] }); await m.wait(0.5); await m.press('b'); assert.ok(m.ev.includes('miss')); await m.wait(3); assert.ok(m.r);
  let n = 0; const s = await manual('steps', { time: 1, soft: true, steps: [{ label: 'a', fn: () => n++ }, { label: 'b', fn: () => n++ }] }); await s.wait(1.5); assert.equal(n, 2); assert.equal(s.r, 'ok');
  const h = await manual('steps', { steps: [{ label: 'hold', kind: 'hold', dur: 1 }] }); await h.press(); await h.wait(0.5, { down: { a: true } }); assert.equal(h.r, undefined); await h.wait(0.7, { down: { a: true } }); assert.ok(h.r); assert.equal(h.g.qte, null);
});

test('scan accepts the core scanner shape', async () => {
  let hit = 0, miss = 0;
  const o = { from: [0, 2, 0], yaw: 0.3, pitch: 0.2, spots: [{ yaw: 0, pitch: 0, fn: () => miss++ }, { yaw: 0.5, pitch: 0.1, ok: true, fn: () => hit++, prop: { shape: 'ball' } }] };
  const m = await manual('scan', o); await m.wait(0.5); await m.press(); assert.equal(miss, 1); assert.ok(m.ev.includes('miss'));
  const r = await run('scan', o); assert.equal(hit, 1); assert.equal(r.g.props.size, 0);
});

test('stash and herd report progress and clean up', async () => {
  let a = 0, b = 0; const r = await run('stash', { items: [[0, -12], [2, -11]], to: [-3, -10], onPick: () => a++, onDrop: () => b++ });
  assert.equal(a, 2); assert.equal(b, 2); assert.equal(r.g.props.size, 0); assert.equal(r.g.timer, null); assert.equal(r.g.speedK, 1);
  let h = 0; const d = await run('herd', { n: 3, onHome: () => h++ }); assert.equal(h, 3); assert.equal(d.g.actors.size, 1);
  const w = await manual('stash', { items: [[0, -14.5]], to: [10, 10], watcher: { at: [0, 0] } }); await w.until(s => s.caught > 0, 15); assert.equal(w.s.hands.length, 0);
});

test('mash fills and can be held with the accessibility option', async () => {
  let k = 0; await run('mash', { onK: (g, s, v) => { k = v; } }); assert.equal(k, 1);
  const m = await manual('mash', {}, { game: { holdToMash: true } }); await m.wait(8, { down: { a: true } }); assert.ok(m.r);
});

test('ending early leaves nothing behind', async () => {
  for (const [id, o] of [['balance', { style: 'march', path: [[0, 0]] }], ['run', { path: ['start', 'end'], time: 20 }], ['sneak', { to: 'end', guards: [{ at: [0, 5] }] }], ['search', {}], ['stash', {}], ['herd', {}], ['scrub', {}], ['scan', { style: 'scanner' }], ['steps', { steps: [{ label: 'x', kind: 'hold', dur: 9 }] }]]) {
    const r = await run(id, { ...o, max: 1 }, { game: { quick: false } });
    assert.equal(r.r, 'time', id); assert.equal(r.g.qte, null, id); assert.equal(r.g.timer, null, id); assert.equal(r.g.props.size, 0, id); assert.equal(r.g.actors.size, 1, id);
    assert.ok(!r.g.player.driven, id); assert.equal(r.g.speedK, 1, id);
  }
});

test('steps: a click on the picture or Enter works any control', async () => {
  const m = await manual('steps', { steps: [{ label: 'a', button: 'b' }, { label: 'b', button: 'c' }, { label: 'c', button: 'b', kind: 'hold', dur: 0.5 }] });
  await m.wait(0.3); await m.g.tick(DT, { hit: { a: true }, tap: { x: 0, y: 0 } }); assert.equal(m.s.i, 1);
  await m.wait(0.3); await m.g.tick(DT, { hit: { a: true, n: true } }); assert.equal(m.s.i, 2);
  await m.wait(0.3); await m.g.tick(DT, { device: 'touch', hit: { a: true }, down: { a: true } }); await m.wait(0.8, { device: 'touch', down: { a: true } });
  assert.equal(m.r, 'perfect'); assert.ok(!m.ev.includes('miss'));
});

test('guessed styles fit the scene', async () => {
  assert.equal((await manual('focus', { text: 'Lean in. Slowly.', label: 'Romance' })).s.style, 'romance');
  assert.equal((await manual('scrub', { text: 'Scan the skull', label: 'Scanner' })).s.style, 'scan');
  assert.equal((await manual('search', { text: 'Find the cancellation switch' })).s.style, 'plain');
  assert.equal((await manual('search', { text: 'Check the cells' })).s.style, 'cells');
  const r = await manual('rhythm', { pattern: 'x.x' }, { pre: g => g.music('romance') });
  assert.equal(r.s.groove, 'tender'); assert.ok(Number.isFinite(r.s.panel.pulse));
});

test('rhythm: a mouse click plays the note that is due', async () => {
  const m = await manual('rhythm', { pattern: 'b', bpm: 120 });
  await m.until(s => s.t >= s.notes[0].t - 0.02); m.s.tapLane = -1; await m.press('a'); assert.equal(m.s.hits, 1);
});

test('brief chores end without applause', async () => {
  const claps = g => g.log.filter(e => e.type === 'sfx' && e.name === 'applause').length;
  assert.equal(claps((await run('keypad', { code: '1' }, { game: { quick: false } })).g), 0);
  assert.equal(claps((await run('keypad', { code: '1', crowd: true }, { game: { quick: false } })).g), 1);
});

test('flight keeps hazards off the merch', async () => {
  const r = await run('fly', { len: 900, hazards: 30 }, { set: 'space', pre: g => g.prop('flymerch', { shape: 'box', at: [0, 0, 0] }) });
  const P = r.s.prize; assert.ok(P);
  for (const it of r.s.items) if (it.kind === 'rock' && Math.abs(it.d - P.d) < r.s.speed * 0.8) assert.ok(Math.hypot(it.x - P.x, it.y - P.y) > it.r + 7);
});

test('borrowed balance styles dress for the occasion', async () => {
  assert.equal((await manual('balance', { style: 'march' }, { set: 'rv', at: [0, 0] })).s.style, 'strut');
  assert.equal((await manual('balance', { style: 'tray', load: null, label: 'Coffee' })).s.L.icon, 'cup');
});
