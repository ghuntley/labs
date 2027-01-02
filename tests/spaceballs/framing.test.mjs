// Coverage: shot sizes, two-shots that hold both people, and one side of the axis.
import './tools/fresh.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../../games/spaceballs/js/core/game.js';
import { flush } from '../../games/spaceballs/js/core/run.js';
import { FRAMES, fitHeads } from '../../games/spaceballs/js/core/camera.js';
import { DIRECTION } from '../../games/spaceballs/js/core/direction.js';
import { CHAPTERS, loadChapter, content } from '../../games/spaceballs/js/core/content.js';
import { survey } from './tools/survey.mjs';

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
