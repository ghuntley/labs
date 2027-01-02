// The campaign script is complete, consistent and playable end to end.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { compile } from './story/compile.mjs';
import { CHAPTERS, BARKS } from '../../games/hammers-slammers/core/story.js';
import { ACTS, missionFor } from '../../games/hammers-slammers/core/missions.js';
import { Campaign, CAMPAIGN, FLAGS, packFlags, unpackFlags, isDone, markDone, countDone } from '../../games/hammers-slammers/core/campaign.js';
import { UNITS, WEAPONS } from '../../games/hammers-slammers/core/units.js';
import { World, BIOMES } from '../../games/hammers-slammers/core/world.js';
import { LIMITS, blank, validSave } from '../../games/hammers-slammers/core/net.js';
import { CODEX } from '../../games/hammers-slammers/core/codex.js';
import { T } from '../../games/hammers-slammers/core/tuning.js';
import { LOOKS } from '../../games/hammers-slammers/js/gfx/render.js';
import { CAMO } from '../../games/hammers-slammers/js/gfx/models.js';
import { ALBEDO, SKIES } from '../../games/hammers-slammers/js/gfx/baked.js';
import { SURFACES, ROUGH } from '../../games/hammers-slammers/js/gfx/surfaces.js';

const root = new URL('../../games/hammers-slammers/', import.meta.url);
const src = f => readFileSync(new URL(f, root), 'utf8');
const has = f => existsSync(new URL('assets/' + f, root));
const meta = f => { const b = inflateSync(readFileSync(new URL('assets/models/' + f, root))); assert.equal(String(b.subarray(0, 4)), 'HS01'); return JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4))); };
const at = id => CHAPTERS.findIndex(c => c.id === id);
const KINDS = ['move', 'tow', 'run', 'fight', 'sweep', 'take', 'chase', 'escort', 'hold', 'defend', 'sky'];
const DT = 1 / 30;
const run = (c, sec, auto = true) => { for (let i = 0; i < Math.round(sec / DT); i++) { c.update(DT, auto); c.sim.events.length = 0; } };
const skipTo = (c, mode) => { for (let i = 0; i < 60 && c.mode !== mode && c.mode !== 'done'; i++) c.mode === 'talk' ? c.skip() : c.mode === 'choice' ? c.choose(0) : c.skipFight(); assert.equal(c.mode, mode); };

function checkMission(m) {
  const why = s => `${m.id}: ${s}`;
  assert.ok(BIOMES[m.map], why(m.map)); assert.ok(LOOKS[m.sky], why(m.sky)); assert.ok(CAMO[m.camo], why(m.camo));
  assert.ok(UNITS[m.veh]?.main && UNITS[m.veh].alt, why(m.veh));
  for (const a of m.allies) assert.ok(UNITS[a], why(a));
  assert.ok(m.phases.length >= 2);
  for (const p of m.phases) {
    assert.ok(KINDS.includes(p.k), why(p.k)); assert.ok(p.goal.length > 5);
    const foes = Object.keys(p.foes);
    for (const f of foes) {
      assert.ok(UNITS[f] || f === 'mines' || f === 'barrage', why(f));
      assert.ok(!UNITS[f]?.protected, why('noncombatants are never targets'));
      assert.ok(p.foes[f] > 0);
    }
    if (['fight', 'sweep', 'chase', 'hold', 'defend', 'sky'].includes(p.k)) assert.ok(foes.length, why(`${p.k} is empty`));
    if (p.k === 'hold' || p.k === 'defend') assert.ok(p.secs > 10);
    if (p.k === 'chase') assert.ok(UNITS[foes[0]].speed > 0);
    if (m.holdFire) assert.ok(foes.every(f => UNITS[f]?.marker), why('no enemies under weapons hold'));
  }
}

test('core/story.js matches the script sources', () => {
  const { chapters, barks } = compile();
  assert.deepEqual(CHAPTERS, JSON.parse(JSON.stringify(chapters)), 'run node tests/hammers-slammers/story/compile.mjs');
  assert.deepEqual(BARKS, barks);
});

test('the campaign runs in order and fits in a save', () => {
  assert.equal(CAMPAIGN, 33); assert.equal(CHAPTERS.length, 44);
  assert.equal(new Set(CHAPTERS.map(c => c.id)).size, CHAPTERS.length);
  assert.equal(new Set(CHAPTERS.map(c => c.title)).size, CHAPTERS.length);
  assert.ok(CHAPTERS.length <= 60 && CHAPTERS.length < LIMITS.ch);
  assert.equal(new Set(FLAGS).size, FLAGS.length); assert.ok(FLAGS.length <= 16);
  CHAPTERS.forEach((c, i) => {
    assert.ok(ACTS[c.act] && c.world && c.title);
    if (i) assert.ok(c.act >= CHAPTERS[i - 1].act);
    if (i && i < CAMPAIGN) assert.ok(+c.year >= +CHAPTERS[i - 1].year, c.id);
    assert.equal(c.steps[0].k, 'brief', c.id); assert.notEqual(c.steps.at(-1).t, 'fight', `${c.id} ends on a scene`);
    assert.ok(c.steps.length < LIMITS.step);
    for (const s of c.steps) {
      if (s.t === 'choice') assert.ok(s.opts.length >= 2 && s.opts.length <= 3 && s.opts.every(o => o.lines.length));
      else assert.ok(s.lines.length <= LIMITS.line);
    }
  });
});

test('every mission names things that exist', () => {
  const view = src('js/gfx/view.js'), extra = [...src('core/missions.js').match(/const EXTRA = \{([\s\S]*?)\n\};/)[1].matchAll(/^  (\w+):/gm)].map(m => m[1]);
  for (const id of extra) assert.ok(at(id) >= 0, id);
  for (const [, id, body] of src('core/missions.js').matchAll(/^  (\w+): (.*)$/gm)) for (const [, k] of body.matchAll(/(\d): \{/g)) assert.ok(missionFor(at(id)).phases[k], `${id} has no phase ${k}`);
  const kinds = new Set();
  CHAPTERS.forEach((c, i) => {
    const m = missionFor(i); checkMission(m);
    for (const p of m.phases) { kinds.add(p.k); if (p.obj) assert.match(view, new RegExp(`\\b${p.obj}: \\[`), p.obj); }
    for (const f of FLAGS) if (c.steps.some(s => s.opts?.some(o => o.flag === f))) checkMission(missionFor(i, { [f]: true }));
  });
  assert.deepEqual([...kinds].sort(), [...KINDS].sort(), 'every kind of objective is used');
});

test('every unit, sky, surface and obstacle has its art', () => {
  const V = meta('vehicles.bin'), P = meta('props.bin');
  for (const [k, u] of Object.entries(UNITS)) {
    const R = V.rigs[u.model]; assert.ok(R && V.m[R.hull], k);
    for (const g of [...u.guns, u.main, u.alt].filter(Boolean)) assert.ok(WEAPONS[g], g);
  }
  assert.ok(V.rigs.m2a4);
  for (const lib of [V, P]) for (const [k, m] of Object.entries(lib.m)) assert.ok(m.n > 0 && m.n < 65536 && m.f && m.x, k);
  for (const [, n] of src('js/gfx/view.js').matchAll(/'p:(\w+)'/g)) assert.ok(P.m[n], n);
  for (const L of Object.values(LOOKS)) assert.ok(SKIES[L.sky] && has(`tex/sky_${L.sky}.webp`), L.sky);
  for (const s of SURFACES) assert.ok(has(`tex/pbr/${s}.webp`), s);
  for (const f of readdirSync(new URL('js/gfx/', root))) for (const [, n] of src('js/gfx/' + f).matchAll(/'(tex\/\w+\.webp)'/g)) assert.ok(has(n), n);
  const drawn = new Set(['block', 'factory', 'rock', 'house', 'wreck']);
  for (const [b, B] of Object.entries(BIOMES)) {
    for (const l of B.layers) { assert.ok(ALBEDO[l] && ROUGH[l] !== undefined, l); for (const x of ['', '_n', '_r']) assert.ok(has(`tex/${l}${x}.webp`), l + x); }
    const W = new World(7, b, 5, { shrine: true, castle: true, arcology: true, drop: true, fort: true });
    for (const o of [...W.solids, ...W.decor]) assert.ok(drawn.has(o.kind) || P.m[o.kind], `${b}: ${o.kind}`);
  }
});

test('every crew remark the game asks for exists, and every one is used', () => {
  const main = src('js/main.js'), used = new Set();
  for (const [, a] of main.matchAll(/\bsay\(([^)]*?)(?:, [^,)]*)?\)/g)) for (const [, k] of a.replace(/=== '\w+'/g, '').matchAll(/'(\w+)'/g)) used.add(k);
  for (const [, k] of src('core/contract.js').matchAll(/bark: '(\w+)'/g)) used.add(k);
  for (const k of used) assert.ok(BARKS[k]?.length, k);
  for (const k of Object.keys(BARKS)) assert.ok(used.has(k) || /^(title|tr\d)$/.test(k), `${k} is never said`);
});

test('the field manual has content in every section', () => {
  assert.ok(Object.keys(CODEX).length >= 4);
  for (const [tab, rows] of Object.entries(CODEX)) { assert.ok(rows.length >= 3, tab); for (const [t, x] of rows) assert.ok(t && x.length > 40, t); }
});

test('every chapter can be walked from its briefing to its end on either choice', () => {
  CHAPTERS.forEach((c, i) => {
    for (const pick of c.steps.some(s => s.t === 'choice') ? [0, 1] : [0]) {
      const C = new Campaign(i, { quick: true, god: true }); let n = 0, fights = 0;
      while (C.mode !== 'done' && n++ < 5000) {
        if (C.mode === 'choice') C.choose(pick);
        if (C.mode === 'fight' && !C.sim.st.done) { assert.equal(C.sim.phase, C.phaseAt(C.step)); fights++; C.sim.completePhase(); }
        C.update(0.1); C.sim.events.length = 0;
        const { ch, step, line, pts, flags } = C.bookmark(); assert.ok(validSave({ ...blank(), ch, step, line, pts, flags }));
      }
      assert.equal(C.mode, 'done', c.id); assert.equal(fights, C.m.phases.length, c.id);
    }
  });
});

test('a bookmark resumes at the same line, objective, choice and score', () => {
  const i = at('kanturk'), C = new Campaign(i);
  C.next(); C.next();
  let b = C.bookmark(), D = new Campaign(b.ch, b);
  assert.equal(D.line, C.line);
  skipTo(C, 'choice'); const o = C.cur.opts[1]; C.choose(1);
  assert.equal(C.line, o.lines[0]); assert.equal(C.bookmark().step, C.step + 1);
  skipTo(C, 'fight'); C.sim.stats.score = 900; b = C.bookmark();
  D = new Campaign(b.ch, { ...b, flags: unpackFlags(b.flags) });
  assert.equal(D.mode, 'fight'); assert.equal(D.step, C.step); assert.ok(D.flags[o.flag]); assert.equal(D.sim.stats.score, 900);
  C.sim.completePhase(); assert.equal(C.bookmark().step, C.step + 1, 'a finished objective is not replayed');
  // resuming anywhere lands in a playable state on the right ground
  for (const k of [0, 9, 29, 32]) { const E = new Campaign(k, { step: CHAPTERS[k].steps.length - 1 }); assert.equal(E.mode, 'talk'); assert.ok(E.sim.player.alive); }
});

test('choices change the fight that follows and replace an earlier answer', () => {
  const i = at('thrush'), C = new Campaign(i, { flags: { barrage: true } });
  skipTo(C, 'choice'); C.choose(0);
  assert.deepEqual(C.flags, { spare: true });
  assert.deepEqual(C.sim.phases[3].foes, missionFor(i, { spare: true }).phases[3].foes);
  assert.notDeepEqual(missionFor(i, { spare: true }).phases[3].foes, missionFor(i, { barrage: true }).phases[3].foes);
});

test('a lost fight is retried on the same ground, a little gentler, or skipped', () => {
  const C = new Campaign(0); skipTo(C, 'fight'); C.skipFight();
  const S = C.sim; S.stats.score = 400; S.kill(S.player, null);
  run(C, T.respawnSec - 0.2); assert.equal(C.mode, 'fight');
  run(C, 0.4); assert.equal(C.mode, 'lost');
  C.retry(); assert.equal(C.mode, 'fight'); assert.equal(C.sim.world, S.world); assert.equal(C.sim.phase, 1);
  assert.ok(C.sim.player.alive && C.sim.ease < 1); assert.equal(C.sim.stats.score, 400); assert.equal(C.sim.stats.deaths, 1);
  for (let k = 0; k < 6; k++) C.retry(); assert.equal(C.sim.ease, 0.7);
  C.sim.kill(C.sim.player, null); run(C, 3); const step = C.step; C.skipFight();
  assert.equal(C.step, step + 1); assert.ok(C.skipped && C.sim.player.alive);
});

test('finished chapters and choices pack into the save', () => {
  let d = blank(); for (let i = 0; i < CHAPTERS.length; i += 3) d = { ...d, ...markDone(d, i) };
  assert.ok(validSave(d)); assert.equal(countDone(d), 15);
  CHAPTERS.forEach((_, i) => assert.equal(isDone(d, i), i % 3 === 0));
  const f = Object.fromEntries(FLAGS.map(k => [k, true])); assert.deepEqual(unpackFlags(packFlags(f)), f); assert.ok(packFlags(f) <= LIMITS.flags);
});
