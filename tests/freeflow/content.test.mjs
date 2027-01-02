import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { dbz, starter, newCore, autoplay, loadKit, readJson, packUrl } from './helpers.mjs';
import { compilePack, mergePacks, loadPack, PackError, arenaData, setup } from '../../games/freeflow/engine/js/content.js';
import { buildCharacter } from '../../games/freeflow/engine/js/character.js';
import { resolveLook } from '../../games/freeflow/engine/js/scene.js';
import { MoveBook } from '../../games/freeflow/engine/js/poses.js';
import { Animator } from '../../games/freeflow/engine/js/animator.js';
import { MAX_BONES } from '../../games/freeflow/engine/js/anim.js';
import { buildPropGeometry } from '../../games/freeflow/engine/js/scenery.js';
import { CTRL } from '../../games/freeflow/engine/js/consts.js';
import { HINTS } from '../../games/freeflow/js/hints.js';
import { BOARDS, records, fold, grade, rankOf, loadPrefs, MAX_SCORE } from '../../games/freeflow/js/records.js';
import { SONGS, SOUND_NAMES, INST_NAMES, LOOP_NAMES, renderSfx, renderInst, renderLoop, scoreBar, cueFor } from '../../games/freeflow/js/synth.js';
import { template, custom } from '../../games/freeflow/js/packs.js';

const kit = await loadKit();
const base = await readJson(packUrl('starter'));
const bad = (edit, re) => { const p = structuredClone(base); edit(p); assert.throws(() => compilePack(p), e => e instanceof PackError && re.test(e.message), String(re)); };

test('invalid packs explain what is wrong', () => {
  assert.throws(() => compilePack([]), PackError);
  assert.throws(() => compilePack({}), /needs a "moves"/);
  bad(p => { p.moves.jab.damage = 'lots'; }, /moves.jab.damage must be a number/);
  bad(p => { p.moves.jab.dmg = 3; }, /unknown field "dmg"/);
  bad(p => { p.moves.jab.kind = 'laser'; }, /unknown value "laser"/);
  bad(p => { p.moves.jab.flags = ['toString']; }, /unknown flag/);
  bad(p => { p.moves.jab.extends = 'jab'; }, /extends itself/);
  bad(p => { p.fighters.warden.moves.light = 'nope'; }, /unknown move "nope"/);
  bad(p => { p.fighters.warden.moves.wat = 'jab'; }, /unknown slot/);
  bad(p => { p.fighters.warden.look = { model: 'ghost' }; }, /unknown model/);
  bad(p => { p.encounters.siege.arena = 'moon'; }, /unknown arena/);
  bad(p => { p.encounters.siege.stages = []; }, /non-empty/);
  bad(p => { p.arenas.ruins.props.push({ kind: 'ufo', x: 0, z: 0 }); }, /unknown prop kind/);
  bad(p => { p.rules.warp = 1; }, /unknown rule "warp"/);
  bad(p => { p.rules.stepHz = 1e6; }, /stepHz/);
});

test('inheritance and merging', () => {
  const seer = starter.fighters.find(f => f.id === 'seer');
  assert.ok(seer.moves.light.length && seer.playable);
  assert.equal(starter.moveList[seer.moves.beam[0]].id, 'glacier');
  assert.equal(starter.fighters.find(f => f.id === 'spitter').look.model, 'husk');
  const m = mergePacks(base, { rules: { flowAt: 2 }, moves: { jab: { merge: true, damage: 99 } } });
  assert.equal(m.moves.jab.anim, 'jab'); assert.equal(m.moves.jab.damage, 99); assert.equal(m.rules.reachOpenM, base.rules.reachOpenM);
});

test('pack loading refuses endless inheritance', async () => {
  await assert.rejects(loadPack('file:///a.json', async () => ({ extends: 'a.json' })), /too deeply/);
});

test('both packs are internally consistent', () => {
  for (const c of [dbz, starter]) {
    const book = new MoveBook(kit.anims, c.pack.anims);
    for (const m of c.moveList) for (const n of [m.anim, m.airAnim]) if (n) assert.ok(book.has(n), `${m.id}: ${n}`);
    for (const f of c.fighters.filter(f => f.playable)) for (const s of ['stun', 'beatdown', 'ender', 'counter', 'multi', 'finisher']) assert.ok(f.moves[s]?.length, `${f.id} has ${s}`);
    for (const e of Object.values(c.encounters)) {
      if (e.board) assert.ok(BOARDS[e.board]);
      if (e.music) assert.ok(SONGS[e.music]);
      for (const s of e.meta) { if (s.hint) assert.ok(HINTS[s.hint], s.hint); if (s.music) assert.ok(SONGS[s.music]); }
    }
    for (const id of [...c.pack.live.mobs, ...c.pack.live.bosses]) assert.ok(c.names.fighter.includes(id), id);
    for (const f of c.fighters) { const L = resolveLook(c, f); if (L.ki) assert.ok(c.fx[L.ki]); }
  }
});

test('every look builds valid geometry', () => {
  for (const c of [dbz, starter]) for (const [id, L] of Object.entries(c.pack.looks)) for (const v of [L, ...Object.values(L.variants ?? {}).map(v => ({ ...L, ...v }))]) {
    const ch = buildCharacter(kit.body, v, 2);
    assert.ok(ch.geo.index.length > 3000, id); assert.ok(ch.bones.length <= MAX_BONES, id);
    assert.ok(ch.geo.pos.every(Number.isFinite), id);
  }
});

test('every arena builds terrain and props', () => {
  for (const c of [dbz, starter]) for (const id in c.arenas) {
    const a = arenaData(c, id);
    assert.ok(a.heights.every(Number.isFinite)); assert.ok(a.props.length > 10);
    const g = buildPropGeometry(a.props, a.fn, a.def.palette, 0.4);
    assert.ok(g.index.length > 100 && g.pos.every(Number.isFinite), id);
  }
});

test('animation stays finite through a fight', () => {
  const core = newCore(), book = new MoveBook(kit.anims, starter.pack.anims), an = [];
  const g = setup(core, starter, 'tyrant', { ctrl: CTRL.auto, seed: 3 });
  for (let i = 0; i < 30 * 40; i++) {
    core.step(2); core.events();
    for (const f of core.live()) {
      const d = starter.fighters[f.def];
      const a = an[f.i] ??= new Animator(book, { ch: buildCharacter(kit.body, resolveLook(starter, d), 2) }, d.stats.height, f.uid);
      const m = a.update(f, [f.x, f.y, f.z], 1 / 30, { content: g.content, alt: 5, ground: 0, secondary: true });
      if (i % 20 === 0) assert.ok(m.every(Number.isFinite));
    }
  }
});

test('the starter kit is winnable with either hero', () => {
  const core = newCore();
  for (const e in starter.encounters) for (const player of ['warden', 'seer']) assert.equal(autoplay(starter, e, { core, player, limit: 300 }).outcome, 1, `${e}/${player}`);
});

test('custom packs load from the template', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async u => ({ ok: true, json: () => readJson(String(u)) });
  try {
    for (const id of ['dbz', 'starter']) {
      const c = await custom(JSON.stringify(template(id, await loadPack(packUrl(id), readJson))), kit);
      assert.ok(c.encounters.first && c.pack.custom);
      assert.ok(Object.values(c.encounters).every(e => !e.board), 'custom packs are unranked');
    }
    await assert.rejects(custom('{', kit), /Not valid JSON/);
    await assert.rejects(custom('{"extends":"https://example.com/x.json"}', kit), /built-in/);
    await assert.rejects(custom(JSON.stringify({ extends: 'starter', looks: { warden: { outfit: [{ type: 'kilt' }] } } }), kit), /Unknown garment/);
    await assert.rejects(custom(JSON.stringify({ extends: 'starter', anims: { loop: { hit: 'ready', cycle: ['loop'] } } }), kit), /cannot nest/);
  } finally { globalThis.fetch = real; }
});

test('the engine knows nothing about its content', async () => {
  const dir = new URL('../../games/freeflow/engine/', import.meta.url);
  for (const sub of ['js/', 'core/src/']) for (const f of await readdir(new URL(sub, dir))) {
    const src = await readFile(new URL(sub + f, dir), 'utf8');
    assert.doesNotMatch(src, /goku|frieza|kamehameha|saiyan|namek/i, sub + f);
    assert.doesNotMatch(src, /from '\.\.\/\.\.\//, sub + f);
  }
});

test('records and grades', () => {
  let d = records.initial; assert.ok(records.valid(d)); assert.equal(rankOf(d), 'Newcomer');
  d = fold(d, { won: true, kos: 20, combo: 30, board: 'duel-v1', ranked: true, score: 5000 });
  d = fold(d, { won: false, kos: 2, combo: 10, board: 'duel-v1', ranked: false, score: 9000 });
  assert.deepEqual([d.duel, d.wins, d.runs, d.combo, d.kos, d.cleared], [5000, 1, 2, 30, 22, 1]);
  d = fold(d, { live: true, liveWins: 1, liveWaves: 3 }); assert.ok(records.valid(d)); assert.equal(d.liveWaves, 3);
  assert.ok(!records.valid({ ...d, extra: 1 }));
  const good = grade({ score: 30000, won: true, time: 100, hp: 1, combo: 60, taken: 0, perfects: 5, variety: 15 });
  assert.equal(good.letter, 'S');
  assert.equal(grade({ score: 30000, won: false, time: 100, hp: 0, combo: 60, taken: 9, perfects: 0, variety: 3 }).letter, 'D');
  assert.equal(grade({ score: 1e12, won: true, time: 1, hp: 1, combo: 1, taken: 0, perfects: 0, variety: 0 }).total, MAX_SCORE);
  const p = loadPrefs({ getItem: () => '{"shake":7,"music":"loud","speed":0.1}' });
  assert.equal(p.shake, 1); assert.equal(p.music, 0.6); assert.equal(p.speed, 0.5);
  assert.equal(loadPrefs({ getItem: () => { throw new Error('denied'); } }).sfx, 0.8);
});

test('sounds and score render cleanly', () => {
  const ok = (a, n) => { let m = 0; for (const v of a) { assert.ok(Number.isFinite(v), n); m = Math.max(m, Math.abs(v)); } assert.ok(m > 0.1 && m <= 1.001, n); };
  for (const n of SOUND_NAMES) ok(renderSfx(n), n);
  for (const n of INST_NAMES) ok(renderInst(n), n);
  for (const n of LOOP_NAMES) ok(renderLoop(n), n);
  for (const s in SONGS) for (let b = 0; b < 8; b++) for (const [st, i, , g] of scoreBar(s, b, 1)) assert.ok(st >= 0 && st < 16 && INST_NAMES.includes(i) && g > 0);
  assert.ok(scoreBar('battle', 1, 1).length > scoreBar('battle', 1, 0).length, 'heat adds layers');
  for (const type of ['hit', 'ko', 'counter', 'evade', 'fire', 'beamFire', 'refuse', 'takeoff', 'grab', 'thud', 'lastStand']) assert.ok(SOUND_NAMES.includes(cueFor({ type, a: 0, b: 1, v: 1, w: 0, mv: -1 }, 0, dbz)[0]));
});

test('every example in the guide works', async () => {
  const guide = await readFile(new URL('../../games/freeflow/engine/GUIDE.md', import.meta.url), 'utf8');
  const blocks = [...guide.matchAll(/```json\n([\s\S]*?)```/g)].map(m => JSON.parse(m[1].startsWith('{') ? m[1] : `{${m[1]}}`));
  assert.equal(blocks.length, 5);
  const c = compilePack(blocks.reduce((p, b) => mergePacks(p, { ...b, extends: undefined }), base));
  assert.ok(buildCharacter(kit.body, c.pack.looks.caller, 2).geo.pos.every(Number.isFinite));
  assert.ok(arenaData(c, 'isles').props.length > 1);
  const book = new MoveBook(kit.anims, c.pack.anims);
  for (const n of ['mixup', 'skyUpper']) assert.ok(book.pick(n));
  const listed = guide.split('## Animation')[1].split('Add your own')[0];
  for (const [, n] of listed.matchAll(/`(\w+)`/g)) assert.ok(n === 'anim' || book.has(n), n);
  const keyed = guide.split('### Built-in clips')[1].split('### Writing your own')[0];
  for (const [, n] of keyed.matchAll(/`(\w+)~?`/g)) assert.ok(['anim', 'react', 'fall'].includes(n) || c.choreo.has(n), n);
  for (const n of ['craneKick', 'craneShove']) assert.ok(c.choreo.has(n) && book.pick(n));
  assert.ok(c.choreo.poses.crane && c.moveList.find(m => m.id === 'cometFlip').paired);
  assert.equal(autoplay(c, 'storm', { limit: 300 }).outcome, 1);
});
