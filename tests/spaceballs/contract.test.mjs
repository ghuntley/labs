// Keeps every module inside the shared contract. SB_ONLY=<module> limits the run.
import './tools/fresh.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OWNERS, TOTAL_MB } from './tools/owners.mjs';
import { check } from './tools/play.mjs';
import { content, loadChapter, CHAPTERS } from '../../games/spaceballs/js/core/content.js';
import * as V0 from '../../games/spaceballs/js/core/vocab.js';
import { LOOKS } from '../../games/spaceballs/js/gfx/looks.js';

// Providers may add ids through `export const extra = { SFX: [...], FX: [...] }` in their pure module.
const V = { ...V0 }; for (const [k, l] of Object.entries(content.extra)) V[k] = [...V0[k], ...l];
const root = fileURLToPath(new URL('../../', import.meta.url)), G = join(root, 'games/spaceballs');
const frozen = JSON.parse(readFileSync(new URL('./tools/frozen.json', import.meta.url)));
const only = process.env.SB_ONLY?.split(',');
const on = m => !only || only.includes(m);
const walk = d => (existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])) : []);

for (const [m, o] of Object.entries(OWNERS)) if (on(m)) test(`${m}: assets within ${o.mb} MB`, () => {
  const files = walk(join(G, 'assets', m)), size = files.reduce((n, f) => n + statSync(f).size, 0);
  assert.ok(size <= o.mb * 1048576, `${(size / 1048576).toFixed(1)} MB`);
  for (const f of files) assert.doesNotMatch(f, /\.(blend\d?|psd|wav|py|zip)$/);
});
for (const [m, o] of Object.entries(OWNERS)) if (on(m)) test(`${m}: no remote loads or stray globals`, () => {
  for (const f of walk(join(root, o.paths[0])).filter(f => f.endsWith('.js'))) {
    const s = readFileSync(f, 'utf8');
    assert.doesNotMatch(s, /(import|fetch|src\s*=|load)\s*\(?\s*['"`]https?:/, f);
  }
});
const kept = JSON.parse(readFileSync(new URL('./tools/frozen2.json', import.meta.url)));
if (!only) test(`the whole game stays within ${TOTAL_MB} MB`, () => { const size = walk(G).reduce((n, f) => n + statSync(f).size, 0); assert.ok(size <= TOTAL_MB * 1048576, `${(size / 1048576).toFixed(1)} MB`); });
test('saved progress still points at the same scenes', async () => { for (const [id, l] of Object.entries(kept.scenes)) assert.deepEqual((await loadChapter(id)).ch.scenes.map(s => s.id), l, id); });
if (on('stage')) test('stage: act sets keep their names', () => {
  for (const [id, f] of Object.entries(kept.sets)) {
    const s = content.sets[id]; assert.ok(s, id);
    for (const k of ['marks', 'shots', 'variants']) for (const n of f[k]) assert.ok(s[k]?.[n], `${id}.${k}.${n}`);
    for (const [n, st] of Object.entries(f.props)) { assert.ok(s.props?.[n], `${id}.props.${n}`); for (const c of st) assert.ok(c in (s.props[n].st || {}), `${id}.props.${n}.st.${c}`); }
  }
});
if (on('gfx')) test('gfx: every look exists', () => { for (const l of V.LOOKS) assert.ok(LOOKS[l], l); });
if (on('sets')) test('sets: promised names survive', () => {
  for (const [id, f] of Object.entries(frozen.sets)) { const s = content.sets[id]; assert.ok(s, id); for (const k of ['marks', 'props', 'shots', 'variants']) for (const n of f[k]) assert.ok(s[k]?.[n], `${id}.${k}.${n}`); }
});
if (on('fleet')) test('fleet: promised models survive', () => {
  for (const [id, f] of Object.entries(frozen.models)) { const s = content.models[id]; assert.ok(s, id); for (const n of f.st) assert.ok(n in s.st, `${id}.st.${n}`); for (const n of f.marks) assert.ok(s.marks[n], `${id}.marks.${n}`); f.size.forEach((v, i) => assert.ok(Math.abs(s.size[i] - v) <= v * 0.35 + 0.2, `${id} size ${s.size} drifted from ${f.size}`)); }
});
if (on('play')) test('play: promised activities survive', () => { for (const id of frozen.plays) assert.ok(content.plays[id]?.update && content.plays[id]?.bot, id); });
test('sets are well formed', () => {
  for (const [id, s] of Object.entries(content.sets)) {
    const l = typeof s.look === 'string' ? s.look : s.look?.base; assert.ok(LOOKS[l], `${id} look ${l}`);
    if (s.amb) assert.ok(V.AMBIENCE.includes(s.amb), `${id} amb ${s.amb}`);
    for (const [k, m] of Object.entries(s.marks || {})) assert.ok(Array.isArray(m) && m.length >= 2 && m.every(Number.isFinite), `${id}.${k}`);
  }
});
for (const c of CHAPTERS) if (on(c.act) || on('stage')) test(`${c.act}/${c.id} plays through`, async () => {
  const { ch } = await loadChapter(c.id);
  const ids = new Set();
  for (const s of ch.scenes) { assert.ok(s.id && !ids.has(s.id), `scene id ${s.id}`); ids.add(s.id); assert.ok(s.title, `${s.id} needs a title`); assert.ok(content.sets[s.set], `${s.id} set ${s.set}`); assert.ok(s.src >= c.src[0] - 1 && s.src <= c.src[1] + 1, `${s.id} src ${s.src}`); }
  for (const k of ch.cast || []) assert.ok(V.CAST[k.split(':')[0]], `cast ${k}`);
  const bad = [];
  const r = await check(c.id, { onEvent: (e, g) => {
    if (e.type === 'sfx' && !V.SFX.includes(e.name)) bad.push(`sfx ${e.name}`);
    if (e.type === 'fx' && !V.FX.includes(e.name)) bad.push(`fx ${e.name}`);
    if (e.type === 'music' && !V.MUSIC.includes(e.id)) bad.push(`music ${e.id}`);
    for (const m of g.emitters.values()) if (!V.EMITTERS.includes(m.name)) bad.push(`emitter ${m.name}`);
    for (const a of g.actors.values()) { if (!V.CAST[a.kind]) bad.push(`cast ${a.kind}`); else if (!V.CAST[a.kind].c.includes(a.costume)) bad.push(`costume ${a.kind}:${a.costume}`); if (!V.LOOPS.includes(a.loop)) bad.push(`pose ${a.loop}`); if (a.act && !V.ACTS.includes(a.act.name)) bad.push(`act ${a.act.name}`); for (const h of [a.held.R, a.held.L]) if (h && !V.HELD.includes(h)) bad.push(`held ${h}`); }
  } });
  assert.deepEqual([...r.problems, ...new Set(bad)], []);
});
