// Timing rules, flow, saves and dialogue of the engine.
import './tools/fresh.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game } from '../../games/spaceballs/js/core/game.js';
import { T, DIFF } from '../../games/spaceballs/js/core/tuning.js';
import { autoplay, flush } from '../../games/spaceballs/js/core/run.js';
import { World } from '../../games/spaceballs/js/core/world.js';
import * as save from '../../games/spaceballs/js/core/save.js';
import { CHAPTERS } from '../../games/spaceballs/js/core/chapters.js';
import { content, loadChapter } from '../../games/spaceballs/js/core/content.js';
import * as V from '../../games/spaceballs/js/core/vocab.js';
import { parse, compileAll, emit } from './tools/compile.mjs';
import * as B from '../../games/spaceballs/js/core/blocking.js';

const L = (id, o = {}) => ({ id, who: 'starr', mood: 'wry', k: 2, text: 'A line of dialogue here.', key: id, ...o });
const sets = { room: { look: 'studio', bounds: [-10, -10, 10, 10], marks: { a: [0, 0, 0, 0], b: [0, 0, 5, 0] } } };
async function game(run, o = {}) {
  const g = new Game({ id: 't', i: 0, scenes: [{ id: 's', set: 'room', run: async g => { g.hero('starr', 'a'); await run(g); await new Promise(() => {}); } }, { id: 's2', set: 'room', run: () => new Promise(() => {}) }] }, { sets, strict: true, ...o });
  g.start(0); await flush(); return g;
}
async function step(g, s, input = {}) { for (let i = 0; i < Math.round(s * 60); i++) { g.step(1 / 60, typeof input === 'function' ? input(g) : input); await flush(); } assert.deepEqual(g.errors, []); }

test('tuning values carry their units', () => {
  for (const k of Object.keys(T)) assert.match(k, /(S|Ms|M|Mps|PerS|PerPx|Hz|Px|K|R|Fov|Rad|Min|Max|Clips|Kept|KeptLow|Trail|Perfect|PerPress|gravity|pay\w+)$/, k);
  assert.ok(DIFF[0].window > DIFF[1].window && DIFF[1].window > DIFF[2].window);
});

test('a punchline is graded by how close the press lands', async () => {
  const land = async (off, o) => {
    let r; const g = await game(async g => { r = await g.beat(L('x.1'), g.player); }, o);
    await step(g, 3, g => (off !== null && g.cue && Math.abs(g.cue.t - T.beatLeadS - off) < 1 / 120 ? { hit: { a: true } } : {}));
    return r;
  };
  assert.equal(await land(0), 'perfect');
  assert.equal(await land(T.beatPerfectS + 0.08), 'good');
  assert.equal(await land(-T.beatGoodS - 0.1), 'ok');
  assert.equal(await land(null), 'ok');
  assert.equal(await land(null, { assist: true }), 'good');
  assert.equal(await land(T.beatPerfectS + 0.04, { diff: 0 }), 'perfect');
});

test('streaks pay more and misses end them', async () => {
  const g = await game(async () => {});
  g.rate('perfect'); const one = g.score; g.rate('perfect'); assert.ok(g.score - one > one);
  g.rate('miss'); assert.equal(g.streak, 0);
});

test('an early press is remembered for a moment', async () => {
  let used = false; const g = await game(async g => { await g.wait(0.1); await g.use('a', 'Use'); used = true; });
  g.step(1 / 60, { hit: { a: true } }); await step(g, 0.3); assert.ok(used);
});

test('walking responds at once and stops quickly', async () => {
  const g = await game(async () => {});
  await step(g, 0.2, { y: 1 }); assert.ok(g.player.z > 0.4); assert.ok(Math.abs(g.player.speed - T.heroMps) < 0.3);
  await step(g, 0.2); const z = g.player.z; await step(g, 0.2); assert.equal(g.player.z, z);
});

test('skipping a cutscene still performs its business', async () => {
  let after = false;
  const g = await game(async g => { await g.cut(async () => { await g.say(L('x.1')); await g.player.go('b'); await g.wait(30); await g.tween(5, u => { g.vars.u = u; }); }); after = true; });
  await step(g, 0.2); await step(g, 0.1, { skip: true });
  assert.ok(after); assert.equal(g.vars.u, 1); assert.ok(Math.abs(g.player.z - 5) < 0.2); assert.equal(g.control, 'walk');
});

test('a ruined take restarts the scene and refunds nothing earned in it', async () => {
  let n = 0; const g = await game(async g => { n++; g.vars.n = (g.vars.n || 0) + 1; g.award(500); if (n === 1) await g.fail('Cut!'); });
  await step(g, T.retryS + 0.2); assert.equal(n, 2); assert.equal(g.vars.n, 1); assert.equal(g.score, 500); assert.equal(g.stats.fails, 1);
});

test('quick presses, mashing and holding', async () => {
  const r = [];
  const g = await game(async g => { r.push(await g.press({ kind: 'tap' })); r.push(await g.press({ kind: 'tap' })); r.push(await g.press({ kind: 'mash' })); r.push(await g.press({ kind: 'hold', dur: 0.5 })); });
  await step(g, 1.2, g => (g.qte && Math.abs(g.qte.t - g.qte.dur * 0.7) < 1 / 120 ? { hit: { a: true } } : {}));
  await step(g, 1.6); let i = 0; await step(g, 3.2, () => ({ hit: { a: i++ % 6 === 0 } })); await step(g, 0.8, { down: { a: true } });
  assert.deepEqual([r[0], r[1], r[3]], ['perfect', 'miss', 'good']); assert.ok(['perfect', 'good'].includes(r[2]));
});

test('paths go around walls', () => {
  const w = new World({ bounds: [-10, -10, 10, 10], walls: [{ box: [0, 0, 10, 1] }] });
  const p = w.path({ x: 0, y: 0, z: -5 }, { x: 0, y: 0, z: 5 }); assert.ok(p.length > 1 && p.some(q => Math.abs(q.x) > 5));
  assert.ok(!w.sees({ x: 0, y: 1, z: -5 }, { x: 0, y: 1, z: 5 }));
});

test('saves round trip and stay in bounds', () => {
  let d = save.mark(save.blank(), 7, 3, 1200, true); assert.ok(save.validSave(d)); assert.deepEqual(save.resume(d), { ch: CHAPTERS[7].id, scene: 3, score: 1200 });
  d = save.finish(d, 29, 5e9, { perfect: 3 }); assert.ok(save.validSave(d)); assert.equal(d.ch, 29); assert.ok(save.bit(d.done, 29) && save.bit(d.merch, 7));
  assert.ok(!save.validSave({ ...d, run: -1 }));
});

test('the script compiles and matches what ships', () => {
  const r = parse('== a\n* starr (wry3: smug) {act=wink}: [laughs] Hi.\n> barf (joy) {to=starr}: Yo.\n@boom 2\n| 0.5');
  assert.equal(r.errs.length, 1); assert.equal(r.groups.a[0].text, 'Hi.'); assert.ok(r.groups.a[0].beat && r.groups.a[1].cut); assert.deepEqual(r.groups.a[2], { cue: 'boom', args: ['2'] });
  const { out, errs, lines } = compileAll(); assert.deepEqual(errs, []);
  for (const c of CHAPTERS) assert.ok(out[c.id] && Object.keys(out[c.id]).length, c.id);
  for (const [id, g] of Object.entries(out)) assert.equal(readFileSync(new URL(`../../games/spaceballs/js/lines/${id}.js`, import.meta.url), 'utf8'), emit(g));
  for (const l of lines) assert.ok(V.VOICES[l.who]);
});

test('small shared activities can be won', async () => {
  const cases = [[B.holdWalk, { to: 'b' }], [B.timing, { n: 2 }], [B.drive, g => ({ car: g.prop('car', { shape: 'box', at: [0, 0, 0] }), path: [[0, 60], [30, 120]], rocks: 4 })]];
  for (const [def, o] of cases) {
    let r; const g = await autoplay({ id: 't', scenes: [{ id: 's', set: 'room', run: async g => { g.hero('starr', 'a'); r = await g.play(def, typeof o === 'function' ? o(g) : o); } }] }, { sets, quick: false, limit: 60 });
    assert.deepEqual(g.errors, []); assert.ok(r, def.id);
  }
});

test('every scene can be started on its own', async () => {
  for (const c of CHAPTERS) {
    const { ch, lines } = await loadChapter(c.id);
    for (let i = 1; i < ch.scenes.length; i++) {
      const g = await autoplay(ch, { ...content, plays: { ...content.plays, ...(ch.plays || {}) }, lines, scene: i, stopAt: i });
      assert.deepEqual(g.errors.map(String), [], `${c.id}/${ch.scenes[i].id}`); assert.ok(g.done || g.sceneI > i, `${c.id}/${ch.scenes[i].id} stuck`);
    }
  }
});

test('a stunt double finishes a fight that cannot be lost', async () => {
  const { ch, lines } = await loadChapter('duel');
  let took = false;
  const g = await autoplay(ch, { ...content, plays: { ...content.plays, ...(ch.plays || {}) }, lines, scene: 0, stopAt: 0, input: g => { if (g.activity?.stunt) took = true; g.auto = g.activity?.def.id !== 'duel'; return {}; } });
  assert.deepEqual(g.errors.map(String), []); assert.ok(took); assert.ok(g.sceneI > 0);
});
