// Act 3: vocabulary, film coverage, skipping, alternate choices and idle players.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as I from '../../../games/shrek-2/core/ids.js';
import { CHAPTERS } from '../../../games/shrek-2/core/chapters.js';
import { Game, flush } from '../../../games/shrek-2/core/game.js';
import { Collide } from '../../../games/shrek-2/core/collide.js';
import { autoplay, makeEnv } from '../../../games/shrek-2/core/autoplay.js';
import { loadChapter } from '../../../games/shrek-2/core/registry.js';
import { MODELS } from '../../../games/shrek-2/acts/ball/lib/models.js';
import { stages } from '../../../games/shrek-2/acts/ball/index.js';
import * as G from '../../../games/shrek-2/acts/ball/lib/games.js';

const dir = new URL('../../../games/shrek-2/acts/ball/', import.meta.url);
const files = [...readdirSync(dir).filter(f => f.endsWith('.js')), ...readdirSync(new URL('lib/', dir)).map(f => 'lib/' + f)];
const mine = CHAPTERS.filter(c => c.act === 'ball');
const has = (set, v) => (Array.isArray(set) ? set.includes(v) : v in set);

test('literal ids are known', () => {
  const RULES = [
    [/\bg\.sound\(\s*'(\w+)'/g, I.SOUNDS], [/\bsfx\(g,\s*'(\w+)'/g, I.SOUNDS], [/\b(?:sound|tick|end|warnSound|missSound):\s*'(\w+)'/g, I.SOUNDS],
    [/\bg\.fx\(\s*'(\w+)'/g, I.EFFECTS], [/\bfx:\s*'(\w+)'/g, I.EFFECTS], [/\bg\.emit\(\s*'(\w+)'/g, I.EMITTERS],
    [/\bg\.music\(\s*'(\w+)'/g, I.MUSIC], [/\bg\.ambience\(\s*'(\w+)'/g, I.AMBIENCE], [/\bg\.light\(\s*'(\w+)'/g, I.LIGHTING],
    [/\.(?:play|idle)\(\s*'(\w+)'/g, I.MOVES], [/\b(?:pose|move):\s*'(\w+)'/g, I.MOVES], [/\.emote\(\s*'(\w+)'/g, I.FACES], [/\bface:\s*'(\w+)'/g, I.FACES],
    [/\.hold\(\s*'(\w+)'/g, I.HAND_PROPS], [/hand_[rl]:\s*'(\w+)'/g, I.HAND_PROPS], [/\.effect\(\s*'(\w+)'/g, I.BODY_FX],
    [/\bprop\(g,\s*[^,]+,\s*'(\w+)'/g, MODELS], [/\btype:\s*'(\w+)'/g, I.FOES],
  ];
  const bad = [];
  for (const f of files) {
    const src = readFileSync(new URL(f, dir), 'utf8');
    for (const [re, set] of RULES) for (const m of src.matchAll(re)) if (!has(set, m[1])) bad.push(`${f}: ${m[0]}`);
    for (const m of src.matchAll(/moves:\s*(\[\[[^\n]*?\]\]|\[[^\]\n]*\])/g)) for (const w of m[1].matchAll(/'(\w+)'/g)) if (!I.MOVES[w[1]]) bad.push(`${f}: move ${w[1]}`);
  }
  for (const s of Object.values(stages)) for (const e of s.emitters || []) if (!I.EMITTERS.includes(e.fx)) bad.push(`${s.id}: ${e.fx}`);
  assert.deepEqual(bad, []);
});

test('every line is used somewhere', async () => {
  const bad = [];
  for (const c of mine) {
    const ch = await loadChapter(c.id), src = readFileSync(new URL(c.id + '.js', dir), 'utf8');
    for (const id of Object.keys(ch.lines)) {
      const [grp, n] = id.split('.');
      const ranged = [...src.matchAll(new RegExp(`L\\('${grp}', (\\d+), (\\d+)\\)`, 'g'))].some(m => +n >= +m[1] && +n <= +m[2]);
      if (!ranged && !src.includes(`'${id}'`) && !src.includes(`'${grp}'`) && !src.includes(`'${grp}.'`)) bad.push(`${c.id}: ${id}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('scenes cover each chapter of the film without gaps', async () => {
  for (const c of mine) {
    const ch = await loadChapter(c.id); let t = c.film[0];
    for (const s of ch.scenes) { assert.equal(s.film[0], t, `${c.id}/${s.id}`); assert.ok(s.film[1] > t); assert.ok(s.title); assert.ok(ch.stages.includes(s.stage), `${c.id}/${s.id} stage`); t = s.film[1]; }
    assert.equal(t, c.film[1], c.id);
  }
});

test('ground marks stand on open floor', () => {
  const air = /hang|lock|below|window_|sink|desk_top|^sill$|counter|perch|^top|captain|vat$|^bridge$/;
  for (const s of Object.values(stages)) {
    const w = new Collide(s);
    for (const [k, m] of Object.entries(s.marks)) {
      if (air.test(k)) continue;
      const gr = w.ground(m[0], m[1] + 0.2, m[2], 0.3);
      assert.ok(gr && Math.abs(gr.y - m[1]) < 0.3, `${s.id}.${k} floats`);
      assert.ok(!w.push([m[0], m[1], m[2]], 0.2, 1.5), `${s.id}.${k} is inside a wall`);
    }
  }
});

for (const c of mine) {
  test(`${c.id}: survives skipped cutscenes`, async () => {
    const r = await autoplay(c.id, { quick: true, autoSkip: true, limit: 300 });
    assert.ifError(r.error); assert.deepEqual(r.warnings, []); assert.equal(r.state, 'done', `${r.scene} ${r.reason || JSON.stringify(r.stuck)}`);
  });
  test(`${c.id}: survives the other choices`, async () => {
    const r = await autoplay(c.id, { quick: true, limit: 300, difficulty: 2, each: g => { for (const t of g.tasks) if (t.kind === 'choose') t.bot = i => { i.choice = g.ui.choices.items.length - 1; }; } });
    assert.ifError(r.error); assert.deepEqual(r.warnings, []); assert.equal(r.state, 'done', `${r.scene} ${r.reason || JSON.stringify(r.stuck)}`);
  });
}

// Bespoke games end on their own even if nobody touches the controls, and can be won by the bot.
const GAMES = {
  fill: {}, pour: {}, wiggle: {}, struggle: {}, strike: { n: 2, strict: true }, temper: {}, catcher: {}, rewind: {}, fend: { n: 3 }, chimes: { n: 2 },
  eavesdrop: { parts: [['a.1'], ['a.2'], ['a.3']] }, lower: {}, noseRun: {}, climb: {},
};
for (const [name, o] of Object.entries(GAMES)) for (const auto of [true, false]) {
  if (!auto && [].includes(name)) continue;
  test(`${name} ${auto ? 'is winnable' : 'never softlocks'}`, async () => {
    let out; const L = { who: 'shrek', text: 'Hm.', mood: 'calm' };
    const g = new Game(makeEnv(), { headless: true, auto, quiet: true });
    await g.start({ id: 't', lines: { 'a.1': L, 'a.2': L, 'a.3': L }, scenes: [{ id: 's', stage: 'meadow', run: async g => { g.hero('shrek', 'start'); out = await G[name](g, o); } }] });
    for (let i = 0; i < 30 * 150 && !out && g.state === 'play'; i++) { g.step(1 / 30); await flush(); }
    assert.ifError(g.error); assert.deepEqual(g.warnings, []); assert.ok(out, 'finished');
    if (auto) assert.ok(out.score >= 0.7, `score ${out.score}`);
  });
}

test('every model and stage has art', async () => {
  const { existsSync } = await import('node:fs');
  const root = new URL('../../../games/shrek-2/', import.meta.url);
  const b = readFileSync(new URL('assets/ball/props.glb', root)), gltf = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)));
  const live = [...readFileSync(new URL('view/live.js', dir), 'utf8').matchAll(/export (?:async )?function (\w+)/g)].map(m => m[1]);
  const { ACT_MODELS } = await import('../../../games/shrek-2/core/registry.js');
  const lent = [...readFileSync(new URL('view/props.js', dir), 'utf8').match(/BORROWED = \{([^}]*)\}/)[1].matchAll(/(\w+): '([\w-]+)'/g)];
  for (const [, , m] of lent) assert.ok(ACT_MODELS[m], m);
  const have = new Set([...gltf.nodes.map(n => n.name), ...live, ...lent.map(m => m[1])]);
  assert.deepEqual(Object.keys(MODELS).filter(k => !have.has(k)), []);
  for (const s of Object.values(stages)) for (const a of s.assets) assert.ok(existsSync(new URL(a, root)), a);
});
