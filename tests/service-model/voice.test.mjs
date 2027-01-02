import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { CHAPTERS } from '../../games/service-model/js/story/index.js';
import { script, performer } from '../../games/service-model/js/story/script.js';
import { VOICE } from '../../games/service-model/js/voices.js';
import { LOOPS } from '../../games/service-model/js/loops.js';
import { SFX, BEDS, render } from '../../games/service-model/js/synth.js';
import { ACTS } from '../../games/service-model/js/act.js';
import { cues } from '../../games/service-model/js/cues.js';
import { Game } from '../../games/service-model/js/sim.js';
import { Pilot } from '../../games/service-model/js/pilot.js';
import { buildWorld, WORLDS } from '../../games/service-model/js/world/index.js';

const here = f => new URL(f, import.meta.url), assets = f => here('../../games/service-model/assets/audio/' + f);
const spoken = c => script(c).filter(l => /[A-Za-z]/.test(l.text));
const cast = readFileSync(here('audio/cast.py'), 'utf8');
const keys = block => new Set([...cast.split(block)[1].split('\n}')[0].matchAll(/^    '(\w+)':/gm)].map(m => m[1]));
const CAST = keys('CAST = {'), MOODS = keys('MOODS = {');
const ALIAS = new Set([...cast.match(/ALIAS = \{(.*)\}/)[1].matchAll(/'(\w+)':/g)].map(m => m[1]));
const DIR = new Map(readFileSync(here('audio/direction.txt'), 'utf8').split('\n').filter(l => l.trim() && l[0] !== '#').map(l => {
  const head = l.split('  #')[0], bar = head.indexOf('|'), [c, k, mood, ...stress] = (bar < 0 ? head : head.slice(0, bar)).trim().split(/\s+/);
  return [c + ' ' + k, { mood, stress: stress.join(' '), note: bar < 0 ? '' : head.slice(bar + 1).trim() }];
}));
const letters = t => t.replace(/\[[^\]]*\]|<\/?\w+>/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

test('every line has a performer and a direction', () => {
  let n = 0;
  for (const c of CHAPTERS) for (const l of spoken(c)) {
    n++;
    assert.ok(CAST.has(l.cast) || ALIAS.has(l.cast), `${c.id}: nobody plays ${l.cast}`);
    const d = DIR.get(c.id + ' ' + l.key);
    assert.ok(d && MOODS.has(d.mood), `${c.id} ${l.key} is undirected: ${l.text}`);
    if (d.stress) assert.ok(l.text.toLowerCase().includes(d.stress.toLowerCase()), `${c.id} ${l.key}: ${d.stress}`);
    if (d.note.includes('[')) assert.equal(letters(d.note), letters(l.text), `${c.id} ${l.key}: marked-up reading differs from the line`);
  }
  assert.equal(DIR.size, n);
  assert.equal(new Set(['wonk', 'stranger', 'wonkR', 'wonkU', 'RADIO'].map(k => performer(k))).size, 1);
});

test('every line is recorded, one pack per chapter', () => {
  assert.deepEqual(readdirSync(assets('v/')).sort(), CHAPTERS.map(c => c.id + '.bin').sort());
  for (const c of CHAPTERS) {
    const bin = readFileSync(assets(`v/${c.id}.bin`)), ix = VOICE[c.id].l, L = spoken(c);
    assert.equal(Object.keys(ix).length, L.length, c.id);
    let end = 0;
    for (const l of L) {
      assert.ok(ix[l.key], `${c.id} unvoiced: ${l.text}`);
      const [off, len, ms, act] = ix[l.key];
      assert.ok(ACTS[act], `${c.id} ${l.key} has no bearing`);
      assert.equal(off, end); end += len;
      assert.ok(bin[off] === 0xff && (bin[off + 1] & 0xe0) === 0xe0, `${c.id} ${l.key} is not mp3`);
      const cps = l.text.length / (ms / 1000);
      assert.ok(ms > 250 && cps < 32 && (l.text.length < 30 || cps > (/\d/.test(l.text) ? 3 : 4.5)), `${c.id} ${l.key}: ${ms}ms for "${l.text}"`);
    }
    assert.equal(end, bin.length);
  }
});

test('everything said in play is in the script', () => {
  for (const c of CHAPTERS) {
    const known = new Set(script(c).map(l => l.key));
    const g = new Game(c, buildWorld(c.at), { idx: c.idx, god: true, voice: () => 0.2 }), P = new Pilot({ read: 9, watch: true });
    for (let i = 0; i < 30 * 900 && !g.done; i++) {
      g.update(1 / 30, P.input(g, 1 / 30));
      for (const e of g.events) if (e.key) assert.ok(known.has(e.key), `${c.id}: ${e.text}`);
      for (const [name] of cues(g, g.events)) assert.ok(SFX[name], `${c.id}: no sound ${name}`);
      g.events.length = 0;
    }
    assert.ok(g.done, c.id);
  }
});

test('music and ambience exist', () => {
  for (const k of [...Object.keys(LOOPS), 'done']) assert.ok(existsSync(assets(`music/${k}.mp3`)), k);
  for (const [id, w] of Object.entries(WORLDS)) {
    assert.ok(LOOPS[w.music], id); if (w.amb) assert.ok(BEDS[w.amb], `${id} ${w.amb}`);
    for (const z of buildWorld(id).zones) if (z.amb) assert.ok(BEDS[z.amb], `${id} ${z.amb}`);
  }
  for (const c of CHAPTERS) {
    if (c.music) assert.ok(LOOPS[c.music], c.id); if (c.amb) assert.ok(BEDS[c.amb], c.id);
    const txt = JSON.stringify([c.setup, c.steps]);
    for (const m of txt.matchAll(/["';>] ?music (\w+)/g)) assert.ok(LOOPS[m[1]], `${c.id} music ${m[1]}`);
    for (const m of txt.matchAll(/["';>] ?amb (\w+)/g)) assert.ok(BEDS[m[1]], `${c.id} amb ${m[1]}`);
    for (const m of txt.matchAll(/["';>] ?sfx (\w+)/g)) assert.ok(SFX[m[1]], `${c.id} sfx ${m[1]}`);
  }
  for (const k of ['ui', 'confirm', 'back', 'commend', 'step0', 'hard3']) assert.ok(SFX[k], k);
  const pcm = render('good'); assert.ok(pcm.length > 100 && pcm.every(Number.isFinite) && pcm.some(v => Math.abs(v) > 0.05));
});
