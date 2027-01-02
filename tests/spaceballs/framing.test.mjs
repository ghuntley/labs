// Coverage: shot sizes, two-shots that hold both people, and one side of the axis.
import './tools/fresh.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../../games/spaceballs/js/core/game.js';
import { flush, autoplay } from '../../games/spaceballs/js/core/run.js';
import { FRAMES, fitHeads } from '../../games/spaceballs/js/core/camera.js';
import { DIRECTION, called } from '../../games/spaceballs/js/core/direction.js';
import { CHAPTERS, loadChapter, content } from '../../games/spaceballs/js/core/content.js';
import { survey, setup } from './tools/survey.mjs';

const sets = { room: { look: 'studio', bounds: [-20, -20, 20, 20], marks: { a: [0, 0, 0, 0] } } };
async function game(run, o = {}) {
  const g = new Game({ id: 't', i: 0, scenes: [{ id: 's', set: 'room', run: async g => { await run(g); await new Promise(() => {}); } }] }, { sets, strict: true, ...o });
  g.start(0); await flush(); return g;
}
async function step(g, s, fn) { for (let i = 0; i < Math.round(s * 60); i++) { g.step(1 / 60, {}); await flush(); fn?.(g); } assert.deepEqual(g.errors, []); }
const span = (g, a) => 2 * Math.hypot(a.eye.x - g.cam.pos.x, a.eye.z - g.cam.pos.z) * Math.tan(g.cam.fov * Math.PI / 360);
const inside = (q, lim = 0.9) => q.z > 0 && Math.abs(q.x) < lim && Math.abs(q.y) < 0.8;

test('singles grow in order and keep the eyes in the upper frame', async () => {
  const g = await game(g => { g.spawn('starr', 'starr', 'a'); });
  let last = 0;
  for (const k of ['ecu', 'close', 'mcu', 'medium', 'cowboy', 'full']) {
    g.cam.frame('starr', k, { push: 0 }); const a = g.actor('starr'), s = span(g, a), q = g.cam.project(a.eye);
    assert.ok(s > last, k); last = s;
    assert.ok(Math.abs(s - FRAMES[k][0]) < 0.15 * s, `${k} ${s}`);
    assert.ok(inside(q) && q.y > 0, `${k} ${q.x} ${q.y}`);
  }
});

test('two-shots and group shots hold everyone', async () => {
  for (const aspect of [16 / 9, 4 / 3]) {
    const g = await game(g => { g.spawn('starr', 'starr', 'a'); g.spawn('barf', 'barf', [0, 0, 2, 0]); g.spawn('yogurt', 'yogurt', [1.5, 0, 1, 0]); }, { aspect });
    const [a, b, c] = ['starr', 'barf', 'yogurt'].map(k => g.actor(k));
    for (const [x, z] of [[0, 0.8], [0, 1.5], [1.5, 2], [-2.4, 0.5]]) for (const other of [b, c]) for (const angle of [0, 0.3, 0.7]) {
      other.place([x, 0, z, 0]); g.pair(a, other, true);
      g.cam.frame(a, 'two', { from: other, angle, push: 0 });
      for (const w of [a, other]) { const q = g.cam.project(w.eye); assert.ok(inside(q), `${w.id} at ${x},${z} angle ${angle}: ${q.x.toFixed(2)},${q.y.toFixed(2)}`); }
    }
    b.place([-2, 0, 1, 0]); c.place([2, 0, 0.5, 0]); g.group([a, b, c], { yaw: 0.4 });
    for (const w of [a, b, c]) assert.ok(inside(g.cam.project(w.eye)), w.id);
  }
  const r = fitHeads({ x: 0, y: 1.5, z: -3 }, [{ e: { x: 0, y: 1.6, z: 0 }, k: 1 }], 16 / 9);
  assert.ok(r.t > 0.1 && r.t < 0.3 && r.at.y < 1.6);
});

test('an exchange stays on one side of the axis', async () => {
  const lines = { x: Array.from({ length: 12 }, (_, i) => ({ id: `x.${i + 1}`, key: `x.${i + 1}`, who: i % 2 ? 'barf' : 'starr', mood: i % 3 ? 'wry' : 'anger', k: 2, text: 'A line of dialogue that runs on for a little while here.' })) };
  const g = await game(async g => { const a = g.spawn('starr', 'starr', 'a'), b = g.spawn('barf', 'barf', [0, 0, 1.6, 0]); g.pair(a, b, true); await g.cut(() => g.talk('x')); }, { lines, auto: true });
  const sides = new Set(), kinds = new Set();
  await step(g, 40, g => { if (g.line && g.cam.s?.auto) { sides.add(Math.sign(g.cam.pos.x)); kinds.add(g.cam.s.kind); } });
  assert.equal(sides.size, 1); assert.ok(kinds.size >= 3, [...kinds].join());
});

test('dialogue in the game is framed closely with the speaker in view', async () => {
  const rows = [];
  for (const id of ['arrival', 'debt', 'duel']) rows.push(...(await survey(id)).rows.filter(r => r.cut && r.auto && r.span !== undefined && FRAMES[r.cam]));
  assert.ok(rows.length > 40);
  const s = rows.map(r => r.span).sort((a, b) => a - b);
  assert.ok(s[s.length >> 1] < 1.1, `median ${s[s.length >> 1]}`);
  const off = rows.filter(r => Math.abs(r.x) > 0.9 || Math.abs(r.y) > 0.9);
  assert.ok(off.length <= rows.length * 0.05, off.map(r => r.id).join());
});

test('written coverage names real lines and shots', async () => {
  for (const [id, D] of Object.entries(DIRECTION)) {
    assert.ok(CHAPTERS.some(c => c.id === id), id);
    const { lines } = await loadChapter(id);
    for (const [k, d] of Object.entries(D)) {
      const G = lines[k.split('.')[0]]; assert.ok(G && (!k.includes('.') || G.some(l => l.id === k)), `${id} ${k}`);
      const q = typeof d === 'string' ? { kind: d } : d, named = q.shot || q.kind;
      if (q.set) assert.ok(content.sets[q.set], q.set);
      if (named && !q.pos && !FRAMES[named] && !['ots', 'two', 'hold'].includes(named)) assert.ok(Object.values(content.sets).some(s => s.shots?.[named]), `${id} ${k} ${named}`);
    }
  }
});

test('speakers turn to whoever answers and parked craft stay out of the way', async () => {
  const L = (i, who) => ({ id: `x.${i}`, key: `x.${i}`, who, mood: 'wry', k: 2, text: 'A line of dialogue that runs on for a while.' });
  const g = await game(async g => {
    g.spawn('starr', 'starr', [0, 0, 0, Math.PI]); g.spawn('barf', 'barf', [0, 0, 2, Math.PI]); g.spawn('dot', 'dot', [-1, 0, 0, 0]);
    g.prop('ship', { model: 'eagle5', at: [3, 1.6, 3] });
    await g.cut(() => g.talk('x'));
  }, { lines: { x: [L(1, 'starr'), L(2, 'barf')] }, auto: true, models: content.models });
  await step(g, 0.5);
  const a = g.actor('starr');
  assert.equal(g.line.to.id, 'barf');
  assert.ok(Math.abs(Math.atan2(Math.sin(a.yaw), Math.cos(a.yaw))) < 0.6, 'turned to the listener');
  assert.ok(g.cam.pos.x < 0, 'filmed from the open side');
});

test('a touch brings two people within reach and into one shot', async () => {
  const g = await game(async g => {
    const a = g.spawn('starr', 'starr', 'a'), b = g.spawn('barf', 'barf', [0, 0, 2.2, 0]);
    await g.cut(async () => { g.cam.frame(a, 'close'); await g.give('mug', a, b); g.vars.done = 1; await g.wait(5); });
  });
  let near = 9;
  await step(g, 3, g => {
    const d = g.actor('starr').dist(g.actor('barf')); near = Math.min(near, d);
    if (g.cam.s?.kind === 'two') for (const k of ['starr', 'barf']) assert.ok(inside(g.cam.project(g.actor(k).eye)), k);
  });
  assert.ok(g.vars.done && near < 1.1, `came within ${near}`);
  assert.ok(g.actor('starr').dist(g.actor('barf')) > 1.2, 'stepped back');
});

test('singles keep a nearby listener out of the foreground', async () => {
  const g = await game(g => { g.spawn('starr', 'starr', 'a'); g.spawn('helmet', 'helmet', [0, 0, 1.5, Math.PI]); });
  const a = g.actor('starr'), b = g.actor('helmet');
  for (const k of ['close', 'mcu', 'medium']) {
    g.cam.frame(a, k, { from: b, soft: true, push: 0 });
    const q = g.cam.project(b.eye);
    assert.ok(q.z < 0 || Math.abs(q.x) > 1.1, `${k}: listener at ${q.x.toFixed(2)}`);
    assert.ok(inside(g.cam.project(a.eye)), k);
  }
});

test('a host is addressed by everyone and uneven pairs are held in one frame', async () => {
  const L = (i, who) => ({ id: `x.${i}`, key: `x.${i}`, who, mood: 'wry', k: 2, text: 'A line of dialogue that runs on for a while.' });
  const g = await game(async g => {
    const y = g.spawn('yogurt', 'yogurt', [0, 0, 0, 0]);
    g.spawn('starr', 'starr', [0, 0, 1.4, Math.PI]); g.spawn('barf', 'barf', [1.6, 0, 1.2, -2.2]);
    await g.cut(() => g.talk('x', { host: y }));
  }, { lines: { x: [L(1, 'starr'), L(2, 'barf')] }, auto: true });
  const seen = [];
  await step(g, 8, g => { if (g.line && !seen.some(s => s[0] === g.line.L.id)) { seen.push([g.line.L.id, g.line.to?.id]); if (g.cam.s.kind === 'two') for (const k of ['starr', 'yogurt']) assert.ok(inside(g.cam.project(g.actor(k).eye)), k); } });
  assert.deepEqual(seen, [['x.1', 'yogurt'], ['x.2', 'yogurt']]);
});

test('people called by name are addressed, and two-shots avoid standing behind the listener', async () => {
  assert.equal(called('Lone Starr! How did you find me?', 'vespa'), 'starr');
  assert.equal(called('I saw Lone Starr yesterday.', 'vespa'), null);
  const g = await game(g => { g.spawn('starr', 'starr', 'a'); g.spawn('vespa', 'vespa', [0, 0, 1.6, Math.PI]); });
  const a = g.actor('starr'), b = g.actor('vespa');
  g.cam.frame(a, 'two', { from: b, soft: true, push: 0 });
  assert.equal(g.cam.s.kind, 'two');
  const off = Math.atan2(g.cam.pos.x - b.x, g.cam.pos.z - b.z) - b.yaw;
  assert.ok(Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < 1.9);
});

test('marks on the floor are addressed at eye height and passengers stay in the cab coverage', async () => {
  const g = await game(g => { g.spawn('starr', 'starr', 'a'); });
  assert.ok(g.point('a').y > 1.4);
  assert.equal(g.point([1, 0.5, 2]).y, 0.5);
  const rows = (await survey('reverse')).rows.filter(r => r.cut && r.set === 'rv' && (r.who === 'vespa' || r.who === 'dot'));
  assert.ok(rows.length);
  for (const r of rows) assert.ok(Math.abs(r.x) < 0.5 && r.span < 1.2, `${r.id} ${r.x} ${r.span}`);
});

test('tall hats keep their headroom and the altar is covered from the front', async () => {
  const g = await game(g => { g.spawn('minister', 'minister', 'a'); });
  const a = g.actor('minister');
  g.cam.frame(a, 'close', { push: 0 });
  assert.ok(g.cam.project({ x: a.x, y: a.eye.y + 0.44, z: a.z }).y < 1);
  const rows = (await survey('finale')).rows.filter(r => r.cut && r.who === 'minister' && r.span !== undefined);
  assert.ok(rows.length > 10);
  for (const r of rows) assert.ok(r.off < 1.1 && r.span < 1.8, `${r.id} ${r.off} ${r.span}`);
});

test('callers on a video screen fill it and are covered line by line', async () => {
  const L = (i, who, mood = 'wry') => ({ id: `x.${i}`, key: `x.${i}`, who, mood, k: 2, text: 'A line of dialogue that runs on for a while.' });
  let f;
  const g = await game(async g => {
    g.spawn('starr', 'starr', 'a');
    f = g.feed('main', 'lair', { zircon: 'host' }).close('zircon', 1.8);
    await g.cut(() => g.talk('x'));
  }, { lines: { x: [L(1, 'zircon'), L(2, 'starr'), L(3, 'zircon', 'anger'), L(4, 'pizza')] }, auto: true, sets: { ...sets, lair: content.sets.lair } });
  const seen = {};
  await step(g, 16, g => {
    const id = g.line?.L.id; if (!id || seen[id]) return;
    if (id === 'x.3') f.add('pizza', 'pizza', 'side');
    const c = f.cam; seen[id] = { span: 2 * Math.hypot(c.pos[0] - c.at[0], c.pos[2] - c.at[2]) * Math.tan(c.fov * Math.PI / 360), group: !!c.group };
  });
  assert.ok(seen['x.1'].span < 1.4 && seen['x.1'].span > 0.5, JSON.stringify(seen));
  assert.ok(seen['x.3'].span < seen['x.1'].span, JSON.stringify(seen));
  assert.ok(seen['x.4'].group);
});

test('set-piece shots hold the performer and what they act on, from the front', async () => {
  for (const aspect of [16 / 9, 0.6]) {
    const g = await game(g => { g.spawn('starr', 'starr', 'a'); g.spawn('helmet', 'helmet', [0, 0, 1.8, Math.PI]); }, { aspect });
    const a = g.actor('starr'), b = g.actor('helmet'), off = () => Math.abs(Math.atan2(Math.sin(Math.atan2(g.cam.pos.x - a.x, g.cam.pos.z - a.z) - a.yaw), Math.cos(Math.atan2(g.cam.pos.x - a.x, g.cam.pos.z - a.z) - a.yaw)));
    g.perform(a, { push: 0 });
    assert.ok(inside(g.cam.project(a.eye)) && off() < 1 && g.cam.focusOn === a);
    g.perform(a, { with: b, push: 0 });
    assert.ok(inside(g.cam.project(a.eye)) && inside(g.cam.project(b.eye)) && off() < 1.8);
    const p = { x: 2.5, y: 1.2, z: 1.5 }; a.face(p, true);
    g.perform(a, { with: [p], push: 0 });
    assert.ok(inside(g.cam.project(a.eye)) && inside(g.cam.project(p), 0.95));
  }
});

test('a wall in front of a performer sends the lens round to open floor', async () => {
  const room = { look: 'studio', bounds: [-10, -10, 10, 10], marks: { a: [0, 0, 0, 0] }, walls: [{ box: [0, 1, 8, 0.4], y0: -1, y1: 4 }] };
  const g = await game(g => { g.spawn('barf', 'barf', 'a'); }, { sets: { room } });
  const a = g.actor('barf'); g.perform(a, { push: 0 });
  assert.ok(Math.hypot(g.cam.pos.x - a.x, g.cam.pos.z - a.z) > 1.5 && inside(g.cam.project(a.eye)));
});

test('walking and dodging cameras keep their subjects in frame', async () => {
  const g = await game(g => { g.spawn('starr', 'starr', 'a'); g.spawn('helmet', 'helmet', [0, 0, 7, Math.PI]); });
  const a = g.actor('starr'), b = g.actor('helmet');
  g.leadWalk(a, { to: [0, 0, 5] }); a.go([0, 0, 5]);
  await step(g, 2, g => assert.ok(inside(g.cam.project(a.eye))));
  assert.ok(g.cam.pos.z > a.z);
  a.stop(); g.faceThreat(a, b, { blend: 0 }); a.go([3, 0, 2]);
  await step(g, 2, g => assert.ok(inside(g.cam.project(a.eye)) && inside(g.cam.project(b.chest), 1)));
});

test('the eyes of a body leaning back follow it', async () => {
  const g = await game(g => { g.spawn('vespa', 'vespa', 'a'); });
  const a = g.actor('vespa'), h = a.eye.y; a.pitch = Math.PI / 2;
  assert.ok(Math.abs(a.eye.y) < 1e-6 && Math.abs(a.eye.z + h) < 1e-6);
});

test('performers stay in the picture through their set pieces', async () => {
  for (const [id, i] of [['jam', 3], ['duel', 1], ['infiltrate', 3], ['breakout', 1], ['arrival', 4], ['finale', 1], ['temple', 1]]) {
    const { ch, o } = await setup(id); let n = 0, out = 0;
    await autoplay(ch, { ...o, scene: i, stopAt: i, input: g => {
      const A = g.activity; if (!A || A.s.t < 1 || !['rhythm', 'tug', 'focus', 'mash', 'balance', 'dodge'].includes(A.def.id)) return {};
      n++; if (!inside(g.cam.project(g.player.eye), 1)) out++; return {};
    } });
    assert.ok(n > 0 && out / n < 0.05, `${id}/${i}: ${out}/${n}`);
  }
});
