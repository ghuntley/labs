import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { C, chapters, index, codex } from './load.mjs';
import { BOOKS, FOES, GEAR, VIRTUES, arcOf } from '../../games/stormlight/core/data.js';
import { ENVS } from '../../games/stormlight/core/layout.js';
import { GAMES, stageEnv, Mission } from '../../games/stormlight/core/mission.js';
import { lookFor, foeLook, lookCtx, companionFor } from '../../games/stormlight/core/looks.js';
import { ARENA_LOOK } from '../../games/stormlight/core/arena.js';
import { newSave } from '../../games/stormlight/core/rpg.js';
import { parsePack } from '../../games/stormlight/js/assets.js';

const load = async n => { const b = readFileSync(new URL(`../../games/stormlight/assets/${n}.slk`, import.meta.url)); return parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const MOODS = ['dawn', 'day', 'dusk', 'night', 'overcast', 'rain', 'highstorm', 'everstorm', 'fire', 'gloom', 'radiant', 'festive'];
const TYPES = ['talk', 'debate', 'explore', 'search', 'gather', 'fight', 'duel', 'boss', 'defend', 'survive', 'escape', 'chase', 'stealth', 'escort', 'fly', 'bridge', 'command', 'craft', 'oath', 'resolve'];
const strings = o => typeof o === 'string' ? [o] : o && typeof o === 'object' ? Object.values(o).flatMap(strings) : [];

test('all six books are present in full', () => {
  const n = b => index.filter(c => c.book === b && /^\d+$/.test(c.n)).length;
  assert.deepEqual(BOOKS.map(b => n(b.id)), [75, 89, 20, 122, 19, 117]);
  assert.equal(new Set(index.map(c => c.id)).size, index.length); assert.ok(index.length <= 640);
  for (const b of BOOKS) assert.ok(codex.some(c => c.book === b.id), b.id);
});

test('every chapter is well formed', async () => {
  const P = await load('props');
  for (const e of index) {
    const ch = chapters[e.id], at = m => assert.fail(`${e.id}: ${m}`), ok = (c, m) => c || at(m);
    ok(ch.title && ch.summary && ch.place && ch.pov, 'header'); ok(ENVS[ch.env] && MOODS.includes(ch.mood), 'setting');
    ok(ch.beats.length >= 1 && ch.details.length >= 1, 'content'); if (ch.reward) ok(ch.reward.kind in GEAR, 'reward');
    const cast = new Set(ch.cast.map(c => c.name));
    for (const d of ch.details) ok(d.title && d.text && P.models[d.prop], `detail ${d.title} ${d.prop}`);
    for (const b of ch.beats) {
      ok(TYPES.includes(b.type) && b.obj, `beat ${b.type}`); ok(ENVS[stageEnv(b, ch)], 'stage'); if (b.mood) ok(MOODS.includes(b.mood), b.mood);
      if (b.npc) ok(cast.has(b.npc), `npc ${b.npc}`); if (b.foe) ok(FOES[b.foe], b.foe);
      for (const l of [...(b.lines || []), ...(b.after || [])]) ok(Array.isArray(l) && typeof l[1] === 'string', 'line');
      if (b.type === 'talk' || b.type === 'debate') ok(b.npc, 'needs npc');
      for (const c of b.choices || []) ok(c.text && VIRTUES.some(v => v.id === c.tone), 'choice');
      if (b.type === 'debate') ok(b.rounds.length && b.rounds.every(r => r.options.filter(o => o.good).length === 1), 'debate');
      if (b.type === 'search') ok(b.items.length && b.items.every(i => P.models[i.prop]), 'items');
      if (b.type === 'gather') ok(b.count > 0 && P.models[b.prop], 'gather');
      if (b.type === 'craft') ok(GAMES[b.skill] && b.steps.length, 'craft');
      if (b.type === 'resolve') ok(b.steps.length, 'resolve'); if (b.type === 'oath') ok(b.words && b.ideal, 'oath');
      if (b.type === 'fight') ok(b.count > 0 && b.foe, 'fight');
    }
  }
});

test('sensitive content stays within bounds', () => {
  const banned = /\b(suicid\w*|self-harm|kill (him|her|my|your|them)sel(f|ves)|(end|take|ending|taking) (his|her|my|your|their) own li(fe|ves)|honor chasm|rap(e|ed|ist)|sexual\w*|prostitut\w*|brothel)\b/i;
  for (const ch of Object.values(chapters)) for (const s of strings(ch)) assert.ok(!banned.test(s), `${ch.id}: ${s}`);
  for (const s of strings(codex)) assert.ok(!banned.test(s), s);
});

test('every detail has a home in some scene of its chapter', () => {
  for (const e of index.filter((_, i) => i % 10 === 0)) { const m = new Mission(chapters[e.id], C, newSave(), { arc: 'all' }); const envs = new Set(m.beats.map(b => stageEnv(b, m.ch))); assert.ok(m.homes.every(h => envs.has(h))); }
});

test('every person and foe has a buildable look', async () => {
  const B = { m: await load('body_m'), f: await load('body_f'), c: await load('body_c') }, P = await load('props');
  const check = (l, who) => {
    if (l.kind === 'creature') return assert.ok(P.rigs[l.model], who);
    if (['wisp', 'sword', 'swarm'].includes(l.kind)) return;
    const body = B[l.body || 'm']; assert.ok(body, who);
    for (const p of l.parts) assert.ok(body.parts[Array.isArray(p) ? p[0] : p === 'brows' ? 'lashes' : p], `${who}: ${p} on ${l.body}`); // brows are painted on
    if (l.weapon) assert.ok(P.models[l.weapon], `${who}: ${l.weapon}`);
  };
  for (const e of index) {
    const ch = chapters[e.id], ctx = lookCtx(C, C.at[e.id], { era: ch.era, ideal: 3 });
    for (const c of ch.cast) check(lookFor(c.name, c.look, c.note, ctx), c.name);
    for (const b of ch.beats) { const pov = b.pov || ch.pov; for (const fight of [false, true]) for (const ideal of [0, 4]) check(lookFor(pov, '', '', { ...ctx, fight, ideal, arc: arcOf(pov) }), pov); if (b.foe) check(foeLook(b.foe, b.foeName, ctx, 1), b.foeName); const k = companionFor(pov, ctx); if (k) check(lookFor(k, '', '', ctx), k); }
  }
  for (const n of Object.values(ARENA_LOOK)) check(lookFor(n, '', '', lookCtx(C, 500)), n);
  for (const E of Object.values(ENVS)) for (const m of [...E.solid.map(s => s[0]), ...E.scatter]) assert.ok(P.models[m], m);
});

test('ancient knights and disguised characters look the part', () => {
  const at = id => lookCtx(C, C.at[id]);
  assert.ok(lookFor('Radiant', 'radiant', '', at('wok-prelude')).parts.includes('plate'));
  assert.equal(lookFor('Radiant', 'radiant', '', at('row-090')).body, 'f');
  assert.deepEqual(lookFor('Figure in gold', 'noble_m', '', at('wok-075')), lookFor('Honor', 'noble_m', '', at('ob-001')));
  assert.equal(lookFor('Sah', 'singer_m', 'Traveling with his daughter', at('ob-017')).body, 'm');
  assert.equal(lookFor('Iyatil', 'rogue', 'Masked Ghostblood', at('wor-063')).body, 'f');
});
