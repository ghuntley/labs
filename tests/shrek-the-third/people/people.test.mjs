// Every person and costume builds, stays within budget and animates.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CAST, CLIPS } from '../../../games/shrek-the-third/core/vocab.js';
import { buildModel, variantsOf } from '../../../games/shrek-the-third/beasts/build/index.js';
import { KIND } from '../../../games/shrek-the-third/beasts/build/geo.js';
import { PEOPLE } from '../../../games/shrek-the-third/people/roster.js';
import { makeCast, spawn, play, finite, checkModel } from '../beasts/harness.mjs';

const mine = Object.keys(CAST).filter(id => CAST[id][4] === 'people');
const LEADS = ['artie', 'charming'], EXTRAS = ['townsman', 'townswoman', 'child', 'student'];

test('every person in CAST has a builder', () => { for (const id of mine) assert.ok(PEOPLE[id], id); });

test('every costume and variant is a valid model', () => {
  for (const id of mine) for (const c of CAST[id][3]) for (let v = 0; v < variantsOf(id, c); v++) {
    const m = buildModel(id, c, { detail: 0.65, variant: v });
    assert.deepEqual(checkModel(m, id), [], `${id}:${c}#${v}`);
    assert.equal(m.info.rig, 'biped');
  }
});

test('triangle budgets hold at full detail', () => {
  for (const id of mine) for (const c of CAST[id][3]) {
    const tris = buildModel(id, c).index.length / 3;
    if (LEADS.includes(id)) assert.ok(tris > 12000 && tris < 27000, `${id}:${c} ${tris}`);
    else assert.ok(tris < (EXTRAS.includes(id) ? 8000 : 15000), `${id}:${c} ${tris}`);
  }
});

test('generic extras vary with the seed', async () => {
  const K = await makeCast(0);
  for (const id of ['townsman', 'townswoman', 'child', 'student', 'pirate', 'witch']) {
    const a = spawn(K, id, { seed: 1 }), b = spawn(K, id, { seed: 2 });
    assert.notEqual(a.f.model, b.f.model, id);
    assert.equal(spawn(K, id, { seed: 1 }).f.model, a.f.model, 'same seed, same person');
  }
});

test('each lead stands in their own way', async () => {
  const K = await makeCast(0), seen = new Set();
  for (const id of ['shrek', 'puss', 'artie', 'charming']) { const s = spawn(K, id); s.step(0.2); seen.add(s.f.rig.style.stance); }
  assert.equal(seen.size, 4);
});

test('costumes that matter to the story differ', () => {
  const m = (id, c) => buildModel(id, c, { detail: 0.5 });
  const hair = x => { let n = 0; for (let i = 1; i < x.surf.length; i += 4) if (x.surf[i] === KIND.hair) n++; return n; };
  assert.ok(hair(m('rapunzel', 'bald')) < hair(m('rapunzel', 'gown')) * 0.3);
  for (const [id, c] of [['artie', 'crowned'], ['charming', 'king']]) assert.ok(m(id, c).springs.some(s => s.cape), `${id}:${c} cape`);
  assert.notEqual(m('snow', 'gown').index.length, m('snow', 'battle').index.length);
});

test('people animate in every costume family', async () => {
  const K = await makeCast(0);
  const clips = ['sit', 'cheer', 'fight_idle', 'ride', 'lie', 'dance', 'wave', 'slash', 'ko', 'curtsy', 'get_up', 'special'];
  for (const id of mine) {
    const s = spawn(K, `${id}:${CAST[id][3].at(-1)}`); s.step(0.1, 0.1);
    for (const c of clips) { if (CLIPS[c].loop) { s.a.base = c; s.step(0.2, 0.1); } else { s.a.base = 'idle'; play(s.a, c, { hold: true }); s.step(CLIPS[c].dur, CLIPS[c].dur / 4); s.a.act = null; } assert.ok(finite(s.f), `${id} ${c}`); }
    s.a.base = 'idle'; s.a.speed = 3; s.step(0.3, 0.1); assert.ok(finite(s.f), `${id} running`);
    s.f.dispose();
  }
});
