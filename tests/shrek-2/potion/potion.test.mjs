// Act 2: vocabulary, film coverage, skipping, alternate choices, staging and the bespoke games.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as I from '../../../games/shrek-2/core/ids.js';
import { CHAPTERS } from '../../../games/shrek-2/core/chapters.js';
import { Game, flush } from '../../../games/shrek-2/core/game.js';
import { Collide } from '../../../games/shrek-2/core/collide.js';
import { autoplay, makeEnv } from '../../../games/shrek-2/core/autoplay.js';
import { loadChapter } from '../../../games/shrek-2/core/registry.js';
import { project } from '../../../games/shrek-2/core/layout.js';
import { MODEL_IDS } from '../../../games/shrek-2/acts/potion/lib/models.js';
import { stages } from '../../../games/shrek-2/acts/potion/index.js';
import { PRIZE, TOWER } from '../../../games/shrek-2/acts/potion/stages/vault.js';
import { MATDEFS } from '../../../games/shrek-2/acts/potion/view/matdefs.js';
import { T } from '../../../games/shrek-2/acts/potion/lib/tuning.js';
import * as G from '../../../games/shrek-2/acts/potion/lib/games.js';
import * as D from '../../../games/shrek-2/acts/potion/lib/director.js';
import { climb, GAPS, JARS, STOPS, SPAN, inGap } from '../../../games/shrek-2/acts/potion/lib/climb.js';
import { audit } from './audit.mjs';

const dir = new URL('../../../games/shrek-2/acts/potion/', import.meta.url);
const files = [...readdirSync(dir).filter(f => f.endsWith('.js')), ...readdirSync(new URL('lib/', dir)).map(f => 'lib/' + f)];
const src = f => readFileSync(new URL(f, dir), 'utf8');
const mine = CHAPTERS.filter(c => c.act === 'potion');
const has = (set, v) => (Array.isArray(set) ? set.includes(v) : v in set);
const passed = r => { assert.ifError(r.error); assert.deepEqual(r.warnings, []); assert.equal(r.state, 'done', `${r.scene} ${r.reason || JSON.stringify(r.stuck)}`); };

async function sandbox(run, o = {}, stage = 'meadow') {
  const g = new Game(makeEnv(), { headless: true, auto: false, quiet: true, ...o });
  const box = { g, out: undefined };
  await g.start({ id: 't', lines: { 'a.1': { who: 'shrek', text: 'Hm.', mood: 'calm' } }, scenes: [{ id: 's', stage, run: async g => { box.out = (await run(g)) ?? true; } }] });
  box.run = async (sec, each, dt = 1 / 30) => { for (let i = 0; i < sec / dt && box.out === undefined && g.state === 'play'; i++) { each?.(g, i * dt); g.step(dt); await flush(); } assert.ifError(g.error); return box.out; };
  return box;
}

test('literal ids are known', () => {
  const RULES = [
    [/\bg\.sound\(\s*'(\w+)'/g, I.SOUNDS], [/\b(?:sound|slipSound|missSound|dropSound):\s*'(\w+)'/g, I.SOUNDS],
    [/\bg\.fx\(\s*'(\w+)'/g, I.EFFECTS], [/\bfx:\s*'(\w+)'/g, I.EFFECTS], [/\bg\.emit\(\s*'(\w+)'/g, I.EMITTERS],
    [/\bg\.music\(\s*'(\w+)'/g, I.MUSIC], [/\bg\.ambience\(\s*'(\w+)'/g, I.AMBIENCE], [/\bg\.light\(\s*'(\w+)'/g, I.LIGHTING],
    [/\.(?:play|idle)\(\s*'(\w+)'/g, I.MOVES], [/\bstrike\(\w+,\s*'(\w+)'/g, I.MOVES], [/\b(?:pose|move):\s*'(\w+)'/g, I.MOVES], [/\.emote\(\s*'(\w+)'/g, I.FACES], [/\bface:\s*'(\w+)'/g, I.FACES],
    [/\.hold\(\s*'(\w+)'/g, I.HAND_PROPS], [/(?:hand_[rl]|mouth):\s*'(\w+)'/g, I.HAND_PROPS], [/\.effect\(\s*'(\w+)'/g, I.BODY_FX],
    [/\bprop\(g,\s*[^,]+,\s*'(\w+)'/g, MODEL_IDS], [/\btype:\s*'(\w+)'/g, I.FOES], [/\bkit:\s*'(\w+)'/g, I.KITS],
  ];
  const bad = [];
  for (const f of files) for (const [re, set] of RULES) for (const m of src(f).matchAll(re)) if (!has(set, m[1])) bad.push(`${f}: ${m[0]}`);
  for (const s of Object.values(stages)) for (const v of [s, ...Object.values(s.variants || {})]) for (const e of v.emitters || []) if (!I.EMITTERS.includes(e.fx)) bad.push(`${s.id}: ${e.fx}`);
  for (const [k, d] of Object.entries(MATDEFS)) if (d.lib && !I.MATERIALS.includes(d.lib)) bad.push(`material ${k}: ${d.lib}`);
  assert.deepEqual(bad, []);
});

test('every line is used somewhere', async () => {
  const bad = [];
  for (const c of mine) {
    const ch = await loadChapter(c.id), s = src(c.id + '.js');
    for (const id of Object.keys(ch.lines)) {
      const [grp, n] = id.split('.');
      const ranged = [...s.matchAll(new RegExp(`L\\('${grp}', (\\d+), (\\d+)\\)`, 'g'))].some(m => +n >= +m[1] && +n <= +m[2]);
      if (!ranged && !s.includes(`'${id}'`) && !s.includes(`'${grp}'`) && !s.includes(`'${grp}.'`)) bad.push(`${c.id}: ${id}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('scenes cover each chapter of the film without gaps, with a secret and something to play', async () => {
  for (const c of mine) {
    const ch = await loadChapter(c.id), s = src(c.id + '.js'); let t = c.film[0];
    for (const sc of ch.scenes) { assert.equal(sc.film[0], t, `${c.id}/${sc.id}`); assert.ok(sc.film[1] > t); assert.ok(sc.title); assert.ok(ch.stages.includes(sc.stage), `${c.id}/${sc.id} stage`); t = sc.film[1]; }
    assert.equal(t, c.film[1], c.id);
    assert.match(s, /extras\(g,/, `${c.id} has extras`);
    assert.match(s, /coin/, `${c.id} has coins`);
  }
});

test('ground marks stand on open floor', () => {
  const air = /^(perch|seat|brewer|hover|shelves\d?|face|far\d)$/;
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

test('the shared forest road and hall corridor stay clear', () => {
  const f = new Collide(stages.forest), M = stages.forest.marks, road = ['road_s', 'road1', 'road2', 'road3', 'road4', 'road_n'];
  for (let i = 1; i < road.length; i++) assert.ok(f.walkable(M[road[i - 1]], M[road[i]], 1.5), road[i]);
  const h = new Collide(stages['palace-hall']), H = stages['palace-hall'].marks;
  assert.ok(h.walkable(H.east, H.corridor_end, 0.8)); assert.ok(h.walkable(H.gallery_e, H.balcony, 0.4)); assert.ok(h.walkable(H.center, H.porch, 0.8));
});

for (const c of mine) {
  test(`${c.id}: survives skipped cutscenes`, async () => passed(await autoplay(c.id, { quick: true, autoSkip: true, limit: 300 })));
  for (const pick of [1, 2]) test(`${c.id}: survives choice ${pick + 1}`, async () => passed(await autoplay(c.id, { quick: true, limit: 300, difficulty: pick === 1 ? 2 : 0, each: g => { for (const t of g.tasks) if (t.kind === 'choose') t.bot = i => { i.choice = Math.min(pick, g.ui.choices.items.length - 1); }; } })));
}

// Inserts and deliberate over-the-back shots.
const MEANT = new Set(['diary:restless.2', 'diary:restless.4', 'diary:creep.2', 'diary:creep.3', 'diary:box.1', 'ambush:claws.6', 'ambush:duel.1',
  'factory:reveal.4', 'factory:catwalk.1', 'heist:disguise.1',
  'impostor:trapped.3']);
for (const c of mine) test(`${c.id}: speakers are in clear view`, async () => {
  const { rows, stat, r } = await audit(c.id);
  passed(r);
  assert.deepEqual(rows.filter(x => x.issues.length && !MEANT.has(`${c.id}:${x.line}`)).map(x => `${x.line} ${x.issues}`), []);
  assert.ok(stat.tries >= 3, 'enough chances to earn stars');
});

// ---------------------------------------------------------------- direction
test('framing keeps the eyes in view and avoids bystanders', async () => {
  for (const aspect of [16 / 9, 390 / 844]) {
    const b = await sandbox(async g => {
      D.direct(g);
      const a = g.spawn('shrek', [0, 0, 0, 0]), o = g.spawn('donkey', [0, 0, 3, Math.PI]); g.spawn('harold', [1.2, 0, 2, 0]);
      const cat = g.spawn('puss', [-6, 0, 0, 1]);
      for (const [who, from] of [[a, o], [o, a], [cat, null]]) for (const k of ['close', 'medium', 'full', 'low', 'high', 'ots', 'two']) {
        g.cam.frame(who, k, { from });
        const q = project(g, D.eyes(who), 1000 * aspect, 1000);
        assert.ok(q[2] > 0.3 && q[0] > 0 && q[0] < 1000 * aspect && q[1] > 0 && q[1] < 1000, `${who.id} ${k} @${aspect.toFixed(2)}: ${q}`);
      }
    }, { aspect });
    await b.run(1); assert.ok(b.out);
  }
});

test('reverse shots stay on one side of the line', async () => {
  const b = await sandbox(async g => {
    D.direct(g); const a = g.spawn('fiona', [-1.5, 0, 0, Math.PI / 2]), o = g.spawn('harold', [1.5, 0, 0, -Math.PI / 2]);
    g.cam.shot({ pos: [0, 2, 6], look: [0, 1, 0] });
    for (const k of ['medium', 'close', 'ots', 'two']) { g.cam.frame(a, k, { from: o }); assert.ok(g.cam.pos[2] > 0, k); g.cam.frame(o, k, { from: a }); assert.ok(g.cam.pos[2] > 0, k + ' reverse'); }
  });
  await b.run(1); assert.ok(b.out);
});

test('two-shots lean toward the speaker and close pairs open up', async () => {
  const b = await sandbox(async g => {
    D.direct(g); const a = g.hero('shrek', [-1, 0, 0, Math.PI / 2], { control: 'none' }), o = g.spawn('harold', [1, 0, 0, -Math.PI / 2]);
    for (const side of [1, -1]) {
      D.cover(g, a, 'two', { from: o, side }); assert.ok(g.cam.pos[0] > 0.2, 'cover ' + side);
      D.duo(g, o, a, { side }); assert.ok(g.cam.pos[0] < -0.2, 'duo ' + side);
    }
    g.cam.shot({ pos: [0, 2, -6], look: [0, 1, 0] });
    const talk = g.talk(['a.1'], { cam: true, shots: ['medium'], side: 1, keep: true });
    await g.wait(0.2);
    assert.ok(g.cam.pos[2] < 0, 'kept to the asked side');
    assert.ok(Math.cos(a.yaw) < -0.1 && Math.cos(o.yaw) < -0.1, 'both opened toward the camera');
    await talk;
  });
  assert.ok(await b.run(10));
});

test('a chase keeps its quarry in view and ends within reach', async () => {
  let hero, foe;
  const b = await sandbox(g => { hero = g.hero('fiona', [0, 0, 0, 0]); foe = g.spawn('harold', [6, 0, 0]); return G.pursue(g, foe, [[8, 0, 0]]); });
  await b.run(3);
  assert.ok(Math.abs(b.g.cam.yaw - Math.PI / 2) < T.fleeCamFreeRad + 0.15, 'camera swung round');
  hero.place([6.5, 0, 0]); assert.ok(await b.run(1));
  assert.ok(Math.abs(hero.distTo(foe) - T.fleeGrabM) < 0.05);
});

// ---------------------------------------------------------------- bespoke games
const GAMES = { wiggle: [true], charge: [true], steady: [true], resist: [true], catcher: [true], trace: [true], sweet: [false], step: [false] };
for (const [name, [idle]] of Object.entries(GAMES)) for (const auto of idle ? [true, false] : [true]) {
  test(`${name} ${auto ? 'is winnable' : 'never softlocks'}`, async () => {
    const b = await sandbox(g => { g.hero('shrek', 'start'); return G[name](g, {}); }, { auto });
    const out = await b.run(150);
    assert.deepEqual(b.g.warnings, []); assert.ok(out, 'finished');
    if (auto && name !== 'step') assert.ok(out.score >= 0.7, `score ${out.score}`);
  });
}

test('games take the same time at 30, 60 and 144 Hz', async () => {
  for (const name of ['charge', 'trace', 'steady']) {
    const t = [];
    for (const hz of [30, 60, 144]) { const b = await sandbox(g => { g.hero('shrek', 'start'); return G[name](g, {}); }, { auto: true }); await b.run(30, null, 1 / hz); t.push(b.g.clock); }
    assert.ok(Math.max(...t) - Math.min(...t) < 0.5, `${name}: ${t}`);
  }
});

test('holding the button stands in for mashing', async () => {
  const b = await sandbox(g => { g.hero('shrek', 'start'); return G.wiggle(g, {}); });
  await b.run(0.1); b.g.input.press('act');
  assert.ok(await b.run(T.assistAfterSec - 1));
});

test('an early press is remembered, a stale one is not', async () => {
  for (const [early, want] of [[T.bufferSec * 0.5, true], [T.bufferSec * 2, false]]) {
    const b = await sandbox(g => { g.hero('shrek', 'start'); return G.step(g, { wait: 1 }); });
    await b.run(1 - early); b.g.input.tap('act'); await b.run(early + 0.2);
    assert.equal(!!b.out, want);
  }
});

test('hazards: the first misses, later ones hurt, mercy protects', async () => {
  let H;
  const b = await sandbox(async g => { g.hero('shrek', 'start'); H = G.hazards(g, { gap: 0.5, warn: 0.5, delay: 0.1, lives: 9 }); await g.wait(100); });
  await b.run(0.8); assert.equal(H.lives, 9);
  await b.run(0.6); assert.equal(H.lives, 8);
  await b.run(T.mercySec * 0.5); assert.equal(H.lives, 8);
});

test('the shelf climb is fair and finishable', async () => {
  const goal = [PRIZE.row, PRIZE.u - 0.9];
  for (const [r, u] of [...STOPS, goal]) { assert.ok(!inGap(r, u) && Math.abs(u) < SPAN && r < TOWER.rows); for (const [jr, ju] of JARS) assert.ok(jr !== r || Math.abs(ju - u) > 0.8, `jar near ${r},${u}`); }
  for (const [r, a, z] of GAPS) assert.ok(r > 0 && z > a);
  // Every row can be reached from the one below somewhere along the wall.
  for (let r = 1; r <= PRIZE.row; r++) { let ok = false; for (let u = -SPAN; u <= SPAN; u += 0.25) if (!inGap(r, u) && !inGap(r - 1, u)) ok = true; assert.ok(ok, `row ${r}`); }
  const b = await sandbox(async g => {
    const p = g.hero('puss', 'foot', { control: 'none', mode: 'fixed' }), st = { u: 0, row: 0 };
    for (const [row, u] of [...STOPS, goal]) { const t0 = g.clock; await climb(g, p, st, { row, u }); assert.ok(g.clock - t0 < 19, 'bot found a way'); }
  }, { auto: true }, 'pot-vault');
  assert.ok(await b.run(90));
});
