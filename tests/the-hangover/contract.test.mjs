// Checks that every part honours the shared contract. ONLY=<owner> limits it to one owner.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUDGET, OWNERS, ACTS, pathsOf, areasOf } from './owners.mjs';
import * as C from '../../games/the-hangover/js/core/catalog.js';
import { CHAPTERS } from '../../games/the-hangover/js/core/chapters.js';
import shared from '../../games/the-hangover/js/core/shared.js';
import { PLACES, LOADERS, loadChapter } from '../../games/the-hangover/js/core/registry.js';
import { autoplay } from '../../games/the-hangover/js/core/autoplay.js';
import { World } from '../../games/the-hangover/js/core/world.js';
import { GAMES } from '../../games/the-hangover/js/play/index.js';
import { CLIP_INFO } from '../../games/the-hangover/js/people/clips.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const only = process.env.ONLY, mine = o => !only || areasOf(only).includes(o);
const walk = d => (existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])) : []);

// Words that break the content rules for this adaptation.
const BANNED = /\b(roofies?|rohypnol|rufi[a-z]+nol|ruphylin|ecstasy|cocaine|meth|heroin|date[- ]rape|rape[ds]?|faggot|fag|retard(ed)?|holocaust|nigg\w*|whore|hooker|blowjob|strippers?|naked|nude|penis|condom)\b/i;

for (const o of OWNERS.filter(mine)) {
  test(`${o}: assets fit ${BUDGET[o]} MB and carry credits`, () => {
    const files = walk(join(root, pathsOf(o)[1])), size = files.reduce((s, f) => s + statSync(f).size, 0);
    assert.ok(size <= BUDGET[o] * 1048576, `${(size / 1048576).toFixed(1)} MB exceeds ${BUDGET[o]} MB`);
    for (const f of files) assert.ok(!/\.(blend\d?|psd|exr\.tmp|fbx|wav|zip|py)$/i.test(f), `${f} does not belong in assets`);
    if (files.some(f => !f.endsWith('CREDITS.md'))) assert.ok(files.some(f => f.endsWith('/CREDITS.md')), `assets/${o}/CREDITS.md is missing`);
  });
  test(`${o}: code stays self-contained`, () => {
    for (const f of walk(join(root, pathsOf(o)[0])).filter(f => f.endsWith('.js'))) {
      const src = readFileSync(f, 'utf8');
      assert.ok(!/(fetch|import|load|src\s*=)\s*\(?\s*['"`]https?:\/\//.test(src), `${f} loads from the network`);
      assert.ok(!/from ['"]three/.test(src), `${f}: import three from vendor/three.js`);
      assert.ok(!/\(\?<[=!]/.test(src), `${f}: regex lookbehind fails on older iOS`);
    }
  });
}

if (mine('play')) test('play: every set piece exists', () => {
  for (const k of ['timing', 'balance', 'effort', 'search', 'inspect', 'deduce', 'bluff', 'drive', 'ride', 'push', 'dodge', 'scuffle', 'sneak', 'toss', 'catch', 'haul', 'rhythm', 'craps', 'blackjack', 'fiddle']) assert.equal(typeof GAMES[k], 'function', k);
});
if (mine('sound')) test('sound: interface', async () => {
  const s = (await import('../../games/the-hangover/js/sound/index.js')).createSound({});
  for (const k of ['attach', 'volume', 'load', 'unload', 'length', 'mouth', 'speak', 'hush', 'play', 'loop', 'music', 'energy', 'ambience', 'place', 'update', 'pause', 'stopAll', 'locate']) assert.equal(typeof s[k], 'function', k);
});

for (const [id, base] of Object.entries(shared)) {
  if (!mine(base.owner)) continue;
  test(`shared place ${id} keeps its marks`, () => {
    const def = PLACES[id];
    for (const [k, m] of Object.entries(base.marks)) {
      const n = def.marks[k]; assert.ok(n, k);
      assert.ok(Math.hypot(n[0] - m[0], n[2] - m[2]) <= 1.01, `${id}.${k} moved more than 1 m`);
    }
    for (const v of Object.keys(base.variants || {})) assert.ok(def.variants[v], `${id} lost variant ${v}`);
  });
}

const known = (list, extra = []) => new Set([...list, ...extra]);
const VOCAB = { sound: known(C.SOUNDS), effect: known(C.EFFECTS), loop: known(C.EMITTERS), hum: known(C.HUMS), music: known(C.MUSIC), ambience: known(C.AMBIENCE), look: known(C.LOOKS) };

for (const act of ACTS.filter(mine)) {
  const mod = await import(`../../games/the-hangover/js/story/${act}/index.js`);
  test(`${act}: places are well formed`, () => {
    for (const id of Object.keys(mod.places || {})) {
      if (shared[id]) assert.equal(shared[id].owner, act, `${id} belongs to ${shared[id].owner}`);
      else assert.ok(id.startsWith(act.slice(0, 3) + '-'), `prefix own places with ${act.slice(0, 3)}- (${id})`);
      const def = PLACES[id];
      assert.ok(C.LOOKS.includes(def.look), `${id}: unknown look ${def.look}`);
      assert.ok(C.AMBIENCE.includes(def.amb || 'none'), `${id}: unknown ambience ${def.amb}`);
      assert.ok(def.bounds?.length === 6, `${id}: bounds`);
      const w = new World(def);
      if (def.marks?.start && !def.road) { const [x, y, z] = def.marks.start; assert.ok(!w.blocked(x, y, z, 0.2), `${id}: start is inside a solid`); }
    }
  });
  for (const meta of CHAPTERS.filter(c => c.act === act)) {
    test(`${meta.id}: lines and scenes`, async () => {
      assert.ok(LOADERS[meta.id], 'chapter missing');
      const ch = await loadChapter(meta.id);
      assert.equal(ch.id, meta.id);
      assert.ok(ch.scenes.length >= 1 && ch.scenes.length <= 16, 'between 1 and 16 scenes');
      assert.equal(new Set(ch.scenes.map(s => s.id)).size, ch.scenes.length, 'scene ids repeat');
      for (const p of ch.places || []) assert.ok(PLACES[p], `unknown place ${p}`);
      for (const c of ch.cast || []) { const [w, l] = c.split(':'); assert.ok(C.CREATURES[w] || (C.PEOPLE[w] && (!l || C.PEOPLE[w].looks.includes(l))), `unknown cast ${c}`); }
      for (const [k, l] of Object.entries(ch.lines || {})) {
        assert.ok(C.PEOPLE[l.who] || l.who in C.VOICES, `${k}: unknown speaker ${l.who}`);
        assert.ok(C.MOODS.includes(l.mood), `${k}: unknown mood ${l.mood}`);
        assert.ok(l.text.length <= 240, `${k}: split lines over 240 characters`);
        assert.ok(!BANNED.test(l.text), `${k}: "${BANNED.exec(l.text)?.[0]}" breaks the content rules`);
        if (l.gesture) assert.ok(C.CLIPS[l.gesture] || CLIP_INFO[l.gesture], `${k}: unknown gesture ${l.gesture}`);
        if (l.voice) assert.ok(C.EXTRA_VOICES.includes(l.voice) || C.PEOPLE[l.voice], `${k}: unknown voice ${l.voice}`);
        if (l.face) assert.ok(C.FACES.includes(l.face), `${k}: unknown face ${l.face}`);
      }
      for (const p of ch.photos || []) assert.ok(p.id && p.title, 'photos need id and title');
      for (const s of ch.scenes) { assert.ok(s.title, `${s.id}: title`); if (s.place) assert.ok(PLACES[s.place], `${s.id}: unknown place ${s.place}`); }
      const r = await autoplay(ch, { quick: true, limit: 240 });
      assert.equal(r.state, 'done', `${r.scene}: ${r.error?.stack || r.why || JSON.stringify(r.stuck)}`);
      assert.deepEqual(r.warnings, []);
      const extra = mod.extra || {};
      for (const [k, set] of Object.entries(r.heard)) for (const n of set) assert.ok(VOCAB[k].has(n) || extra[k]?.includes(n), `unknown ${k} ${n}`);
    });
  }
}
