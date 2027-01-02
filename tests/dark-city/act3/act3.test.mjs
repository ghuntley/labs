// Act 3 staging keeps the story whole, and every authored camera yields a usable view.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Game, botInput } from '../../../games/dark-city/js/core/game.js';
import { buildSet } from '../../../games/dark-city/js/core/kit.js';
import { Rig } from '../../../games/dark-city/js/view/camera.js';
import { sets, baseSets, story } from '../../../games/dark-city/js/story/content.js';
import { lines } from '../../../games/dark-city/js/story/index.js';
import base from '../../../games/dark-city/js/story/act3.js';
import act from '../../../games/dark-city/js/acts/act3/index.js';
import { T } from '../../../games/dark-city/js/acts/act3/tuning.js';
import { stag, flicker } from '../../../games/dark-city/js/acts/act3/kit.js';
import { live } from '../../../games/dark-city/js/acts/act3/shots.js';

const walk = (o, f, seen = new Set()) => {
  if (o == null || seen.has(o)) return;
  if (typeof o === 'string') return f(o);
  if (typeof o !== 'object') return;
  seen.add(o); f(o);
  for (const k in o) if (k !== 'fn' || typeof o[k] !== 'function') walk(o[k], f, seen);
};
function spoken(ch, scene) {
  const L = lines(ch), out = new Set(), clues = new Set();
  walk([scene.beats, scene.init], o => {
    if (typeof o === 'string') { const [g, r] = o.split(':'); if (!L[g]) return; const [a, b] = r ? r.split('-').map(Number) : [1, L[g].length]; for (let i = a; i <= (b || a); i++) out.add(`${g}:${i}`); }
    else if (Array.isArray(o.clue)) clues.add(o.clue[0]);
  });
  return { out: [...out].sort(), clues: [...clues].sort() };
}

test('every scene of act 3 is staged and keeps its lines, clues and kinds of play', () => {
  for (const ch of base) for (const s of ch.scenes) {
    const key = `${ch.id}/${s.id}`, now = story[ch.id].scenes.find(x => x.id === s.id);
    assert.ok(act.scenes[key], `${key} is not staged`);
    assert.deepEqual(spoken(ch.id, now), spoken(ch.id, s), key);
    const kinds = b => [...new Set(b.beats.map(x => x.k))].filter(k => k !== 'cut' && k !== 'do').sort();
    assert.deepEqual(kinds(now), kinds(s), key);
  }
});

function film(ch, si, world) {
  const g = new Game({ sets: world, lines, voice: { dur: () => 0.6, say() {}, stop() {} } });
  g.botThorough = true;
  g.start(story[ch], { scene: si, beat: 0 });
  const rig = new Rig(), where = `${ch}/${story[ch].scenes[si].id}`;
  for (let i = 0; i < 30 * 400 && !g.leaving; i++) {
    const inp = botInput(g); inp.next = false;
    g.update(1 / 30, inp); g.events.length = 0;
    if (g.leaving) break;
    rig.update(g, 1 / 30, null, 1.78);
    assert.ok([...rig.pos, ...rig.at, rig.fov].every(Number.isFinite), `${where}#${g.bi}: camera is not finite`);
  }
  assert.ok(g.leaving, `${where} did not finish (beat ${g.bi})`);
}

test('authored cameras hold up through every scene', () => { for (const ch of base) ch.scenes.forEach((s, i) => film(ch.id, i, sets)); });
test('scenes on borrowed sets also play on the plain versions', () => {
  const plain = { ...sets }; for (const id in baseSets) if (!act.defs[id]) plain[id] = baseSets[id];
  for (const ch of base) ch.scenes.forEach((s, i) => { if (!act.defs[s.set] && plain[s.set] !== sets[s.set]) film(ch.id, i, plain); });
});

test('rebuilt sets keep what other chapters use', () => {
  for (const ch of Object.values(story)) for (const s of ch.scenes) {
    if (!act.defs[s.set]) continue;
    const k = buildSet(sets[s.set], s.opts || {});
    for (const m of Object.values(k.marks)) assert.ok(m.p.every(Number.isFinite));
  }
  for (const o of [{}, { lesson: true }, { fire: true }]) {
    const a = buildSet(baseSets.shore, o), b = buildSet(sets.shore, o);
    for (const n of Object.keys(a.marks)) assert.ok(b.marks[n], n);
    for (const n of Object.keys(a.things)) assert.ok(b.things[n], n);
    for (const n of Object.keys(a.shots)) assert.ok(b.shots[n], n);
    assert.ok(b.world.floor(0, -40) < -0.5, 'the sea has a bed');
    assert.equal(b.world.floor(0, 14), 0.4);
  }
});

test('staggered parts start at rest and all arrive', () => {
  for (let i = 0; i < 7; i++) { assert.equal(stag(0, i, 7), 0); assert.equal(stag(1, i, 7), 1); }
  assert.ok(stag(0.3, 0, 7) > stag(0.3, 6, 7));
});

test('flicker is bounded and stops when flashes are off', () => {
  for (let t = 0; t < 20; t += 0.05) { const f = flicker(t, 2); assert.ok(f <= 1 && f >= 1 - T.flickerDepth - 1e-9); }
  live.flash = 0; for (let t = 0; t < 5; t += 0.05) assert.equal(flicker(t, 2), 1); live.flash = 1;
});

test('assets stay inside the budget and code avoids lookbehind', () => {
  const dir = new URL('../../../games/dark-city/assets/act3/', import.meta.url);
  assert.ok(fs.readdirSync(dir).reduce((n, f) => n + fs.statSync(new URL(f, dir)).size, 0) < 10e6);
  const src = new URL('../../../games/dark-city/js/acts/act3/', import.meta.url);
  for (const f of fs.readdirSync(src)) assert.ok(!/\(\?<[=!]/.test(fs.readFileSync(new URL(f, src), 'utf8')), f);
});
