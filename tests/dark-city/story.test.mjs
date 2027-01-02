// The whole film, played headlessly.
import test from 'node:test';
import assert from 'node:assert/strict';
import { play } from './play.mjs';
import { Game, botInput, blankInput } from '../../games/dark-city/js/core/game.js';
import { sets, story, extra } from '../../games/dark-city/js/story/content.js';
import { CHAPTERS, lines } from '../../games/dark-city/js/story/index.js';
import * as V from '../../games/dark-city/js/core/vocab.js';
import { buildSet } from '../../games/dark-city/js/core/kit.js';
import { PICTURES } from '../../games/dark-city/js/view/art.js';
import { hasSurface } from '../../games/dark-city/js/gfx/registry.js';
import { R } from '../../games/dark-city/js/core/rules.js';

const make = () => new Game({ sets, lines, voice: { dur: () => 0.5, say() {}, stop() {} } });

test('every chapter of the film is present', () => {
  assert.equal(CHAPTERS.length, 29);
  for (const c of CHAPTERS) {
    const ch = story[c.id]; assert.ok(ch, c.id);
    assert.ok(ch.scenes.length > 0 && ch.scenes.length <= 16, `${c.id}: scene count`);
    assert.equal(new Set(ch.scenes.map(s => s.id)).size, ch.scenes.length, `${c.id}: repeated scene id`);
    for (const s of ch.scenes) assert.ok(s.beats.length < 255 && sets[s.set], `${c.id}/${s.id}`);
    const kinds = ch.scenes.flatMap(s => s.beats.map(b => b.k)).filter(k => k !== 'cut' && k !== 'do');
    assert.ok(kinds.length >= 2, `${c.id} has too little to do`);
  }
});

for (const c of CHAPTERS) test(`chapter ${c.n} (${c.id}) plays through on every branch`, () => {
  const heard = new Set();
  for (const pick of [0, 1, 2, 3]) {
    const r = play(c.id, { pick });
    assert.ok(r.ok, r.where); assert.equal(r.g.warps, undefined, `autopilot stuck at ${r.g.warps}`);
    assert.ok(r.g.score > 0 && r.g.score <= R.maxScore);
    for (const h of r.heard) heard.add(h);
  }
  assert.deepEqual(Object.keys(lines(c.id)).filter(g => !heard.has(g)), [], 'lines never spoken');
});

test('play resumes from any beat and any beat can be skipped', () => {
  for (const c of CHAPTERS) story[c.id].scenes.forEach((s, si) => {
    const g = make(); g.start(story[c.id], { scene: si, beat: 0 });
    for (let i = 0; i < s.beats.length && !g.leaving; i++) { g.update(1 / 30, botInput(g)); g.skip(); }
    assert.ok(g.leaving, `${c.id}/${s.id} could not be skipped through`);
    for (const bi of new Set([s.beats.length >> 1, s.beats.length - 1])) {
      const h = make(); h.start(story[c.id], { scene: si, beat: bi });
      for (let i = 0; i < 20; i++) h.update(1 / 30, botInput(h));
      if (h.me) assert.ok(h.me.p.every(Number.isFinite));
    }
  });
});

test('the story uses only shared names', () => {
  const bad = [];
  const need = (list, v, what) => { if (v != null && v !== '' && !extra.has(v) && !(Array.isArray(list) ? list.includes(v) : v in list)) bad.push(`${what}: ${v}`); };
  const walk = (o, where) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { for (const x of o) walk(x, where); return; }
    if (typeof o.sfx === 'string') need(V.SFX, o.sfx, where + ' sfx');
    if (typeof o.sound === 'string') need(V.SFX, o.sound, where + ' sfx');
    if (typeof o.done === 'string') need(V.SFX, o.done, where + ' sfx');
    if (typeof o.burst === 'string') need(V.FX, o.burst, where + ' fx');
    if (Array.isArray(o.fx)) need(V.FX, o.fx[0], where + ' fx'); else if (typeof o.fx === 'string') need(V.FX, o.fx, where + ' fx');
    if (typeof o.music === 'string') need(V.MUSIC, o.music, where + ' music');
    if (typeof o.amb === 'string') need(V.AMBIENCE, o.amb, where + ' amb');
    if (typeof o.grade === 'string') need(V.LOOKS, o.grade, where + ' look');
    if (typeof o.look === 'string') need(V.LOOKS, o.look, where + ' look');
    if (typeof o.vision === 'string') need(PICTURES, o.vision.split('#')[0], where + ' picture');
    if (Array.isArray(o.pose)) need(V.POSES, o.pose[1], where + ' pose'); else if (typeof o.pose === 'string') need(V.POSES, o.pose, where + ' pose');
    if (Array.isArray(o.upper)) need(V.POSES, o.upper[1], where + ' pose');
    if (Array.isArray(o.act)) need(V.ACTS, o.act[1], where + ' act'); else if (typeof o.act === 'string') need(V.ACTS, o.act, where + ' act');
    if (Array.isArray(o.hold)) need(V.HELD, o.hold[1], where + ' held'); else if (typeof o.hold === 'string') need(V.HELD, o.hold, where + ' held');
    if (Array.isArray(o.swap)) need(V.CAST, o.swap[1], where + ' cast');
    if (typeof o.is === 'string') need(V.CAST, o.is, where + ' cast');
    if (Array.isArray(o.gait)) need(V.GAITS, o.gait[1], where + ' gait'); else if (typeof o.gait === 'string') need(V.GAITS, o.gait, where + ' gait');
    for (const k in o) walk(o[k], where);
  };
  for (const c of CHAPTERS) {
    for (const l of Object.values(lines(c.id)).flat()) { need(V.MOODS, l.mood, c.id + ' mood'); assert.ok(V.CAST[l.who]?.[1] || V.VOICES[l.who], `${c.id}: no voice for ${l.who}`); }
    for (const s of story[c.id].scenes) {
      const where = `${c.id}/${s.id}`; walk(s, where);
      for (const [id, spec] of Object.entries(s.cast || {})) { need(V.CAST, Array.isArray(spec) && typeof spec[0] === 'string' ? spec[0] : spec.is || id, where + ' cast'); if (Array.isArray(spec) && typeof spec[2] === 'string') need(V.POSES, spec[2], where + ' pose'); }
      if (s.me) need(V.CAST, [].concat(s.me)[0], where + ' cast');
      for (const m of s.preload || []) need(V.CAST, m, where + ' cast');
      const def = sets[s.set], k = buildSet(def, s.opts || {});
      need(V.LOOKS, def.look, s.set + ' look'); need(V.AMBIENCE, def.amb, s.set + ' amb'); need(V.MUSIC, def.music, s.set + ' music');
      for (const o of [...k.ops, ...Object.values(k.things).flatMap(t => t.ops)]) {
        if (typeof o.mat === 'string' && !(o.mat.includes('/') && hasSurface(o.mat))) need(V.MATERIALS, o.mat, s.set + ' material');
        if (o.t === 'prop') need(V.PROPS, o.id, s.set + ' prop');
        if (o.t === 'emit') need(V.EMITTERS, o.kind, s.set + ' emitter');
        if (o.t === 'decal') need(V.DECALS, o.kind, s.set + ' decal');
        if (o.t === 'pic' && typeof o.kind === 'string') if (!o.src) for (const p of [o.kind, ...(o.slides || [])]) need(PICTURES, p.split('#')[0], s.set + ' picture');
      }
      for (const b of k.world.city?.list || []) { need(V.STYLES, b.style, s.set + ' style'); need(V.STYLES, b.style2, s.set + ' style'); }
    }
  }
  assert.deepEqual([...new Set(bad)], []);
});

test('Mr. Sleep is never fought', () => {
  for (const c of CHAPTERS) for (const s of story[c.id].scenes) for (const b of s.beats) if (b.k === 'fight') for (const f of b.foes) {
    const id = f.id || f, spec = s.cast?.[id], model = f.is || (Array.isArray(spec) ? spec[0] : spec?.is) || id;
    assert.notEqual(model, 'sleep');
  }
});

test('choices are remembered across a resume', () => {
  const s = story.waking.scenes[1], bi = s.beats.findIndex(b => b.k === 'choose');
  const g = make(); g.botPick = 0; g.start(story.waking, { scene: 1, beat: bi });
  for (let i = 0; i < 600 && g.bi === bi; i++) g.update(1 / 30, botInput(g));
  assert.ok(g.flags.savedFish); assert.ok(g.soul > 0);
  const h = make(); h.start(story.waking, { scene: 1, beat: bi + 1, flags: g.flags });
  assert.ok(h.things.swim.show); assert.equal(h.soul, 0, 'the same choice is not counted twice');
  h.update(1 / 30, blankInput());
});
