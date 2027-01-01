import test from 'node:test';
import assert from 'node:assert/strict';
import { drain } from '../../games/monkey-island/js/engine.js';
import * as S from '../../games/monkey-island/js/state.js';
import { SPOTS, ITEMS, STEPS, CAST, context, intro, perform, visible, nextStep, solved, findSpot } from '../../games/monkey-island/js/story.js';
import { ROOMS, GEO, inside } from '../../games/monkey-island/js/world.js';
import { createDuel, attack, attackOptions, foeAttack, defend, defendOptions, FOES, seeded } from '../../games/monkey-island/js/duel.js';
import { COVE } from '../../games/monkey-island/js/tuning.js';
import { SOLUTION } from './walk.mjs';

// A sensible duellist: right answers most of the time, prefers jabs the foe may not know.
export function autoDuel(foe, s, r, skill = 0.85) {
  const d = createDuel(foe, s, { seed: Math.floor(r() * 1e9), secrets: S.secrets(s) });
  for (let i = 0; i < 60 && !d.over; i++) {
    if (d.turn === 'ned') {
      const o = attackOptions(d);
      assert.ok(o.length > 0);
      const best = o.find(q => q.secret) || o.find(q => !d.foe.knows.includes(q.id)) || o.find(q => !(s.backs & (1 << q.id))) || o[0];
      attack(d, (r() < skill ? best : o[0]).id);
    } else {
      const { id } = foeAttack(d), o = defendOptions(d);
      assert.ok(o.length > 0 && new Set(o.map(q => q.id)).size === o.length);
      defend(d, r() < skill && o.some(q => q.id === id) ? id : o[Math.floor(r() * o.length)].id);
    }
  }
  assert.ok(d.over, 'duel ends');
  return d.over;
}

function game(seed = 1) {
  const s = S.fresh(), g = context(s), r = seeded(seed);
  const play = (gen, picks = [], duel) => {
    const q = [...picks];
    const log = drain(gen, c => {
      if (c.t === 'duel') return duel || autoDuel(c.foe, s, r, 1);
      const want = q.shift() ?? 'bye';
      assert.ok(c.options.some(o => o.id === want), `option ${want} in ${c.options.map(o => o.id)}`);
      return want;
    });
    for (const c of log) if (c.t === 'say') { assert.ok(CAST[c.who], c.who); assert.ok(c.text && !c.text.includes('undefined'), c.text); }
    assert.ok(S.validState(S.pack(s)));
    return log;
  };
  play(intro(g));
  return { s, g, play, r };
}

test('the whole adventure can be finished, and every step is hinted until then', () => {
  const { s, g, play } = game();
  for (const step of SOLUTION) {
    assert.ok(nextStep(s) >= 0);
    if (step.spot) assert.ok(findSpot(g, step.spot), `${step.spot} in ${g.room}`);
    if (step.item) assert.ok(g.holds(step.item), step.item);
    play(perform(g, step), step.pick);
  }
  assert.ok(g.has('won'));
  assert.equal(nextStep(s), -1);
  assert.equal(S.progress(s), S.MAX_PROGRESS);
  assert.equal(solved(s), 2 ** STEPS.length - 1);
  assert.ok(S.score(s).total <= S.MAX_SCORE && S.score(s).total > 3000);
});

test('losing duels costs nothing but a retry', () => {
  const { g, s, play } = game();
  for (const step of SOLUTION.slice(0, 13)) play(perform(g, step), step.pick);
  play(perform(g, SOLUTION[13]), ['duel'], 'lost');
  assert.ok(!g.has('lorenzo') && g.holds('cutlass') && s.losses === 1);
  play(perform(g, { a: 'use', item: 'cutlass', spot: 'lorenzo' }));
  assert.ok(g.holds('favor'));
});

test('the rowboat waits for all three goals', () => {
  const { g, play } = game();
  for (const f of ['lantern', 'glowcap', 'filled', 'lensset', 'wisp', 'idol']) g.set(f);
  play(perform(g, { a: 'act', spot: 'boat' }));
  assert.equal(g.room, 'docks');
});

test('random meddling never breaks a script or strands the story', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const { s, g, r } = game(seed);
    const any = l => l[Math.floor(r() * l.length)];
    for (let i = 0; i < 700 && !g.has('won'); i++) {
      const spots = visible(g), inv = S.inventory(s), sp = any(spots), k = r();
      // lean toward real solutions so random walks reach the later scenes
      const useful = spots.flatMap(q => Object.keys(q.use || {}).filter(it => inv.includes(it)).map(it => ({ a: 'use', item: it, spot: q.id })));
      const intent = k < 0.3 && useful.length ? any(useful) : k < 0.36 ? { a: 'use', item: any(inv), other: any(inv) }
        : k < 0.42 ? { a: 'use', item: any(inv), spot: sp.id } : k < 0.5 ? { a: 'look', spot: sp.id } : { a: 'act', spot: sp.id };
      let n = 0;
      drain(perform(g, intent), c => c.t === 'duel' ? autoDuel(c.foe, s, r, 0.7) : ++n > 4 ? 'bye' : any(c.options).id);
      assert.ok(S.validState(S.pack(s)));
      assert.equal(new Set(S.inventory(s)).size, S.inventory(s).length);
      if (!g.has('won')) assert.ok(nextStep(s) >= 0);
    }
  }
});

test('content tables line up', () => {
  assert.equal(STEPS.length, COVE.puzzles);
  assert.equal(ROOMS.length, COVE.rooms);
  assert.ok(S.FLAGS.length <= 64 && new Set(S.FLAGS).size === S.FLAGS.length);
  for (const [flag, room, req, ...text] of STEPS) {
    for (const f of [flag, ...req]) assert.ok(S.FLAGS.includes(f), f);
    assert.ok(room === null || ROOMS.includes(room));
    assert.equal(text.length, 3);
  }
  for (const room of ROOMS) {
    assert.ok(inside(GEO[room].floor, ...GEO[room].start), room);
    const ids = SPOTS[room].map(s => s.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const s of SPOTS[room]) {
      assert.ok(s.box || GEO[room].cast[s.actor], s.id);
      for (const it of Object.keys(s.use || {})) assert.ok(ITEMS[it], it);
      if (s.at) assert.ok(inside(GEO[room].floor, ...s.at), `${room}.${s.id} stand point`);
    }
  }
});

test('a thoughtful newcomer beats each foe within a few tries', () => {
  for (const foe of Object.keys(FOES)) {
    let tries = 0;
    for (let seed = 0; seed < 100; seed++) {
      const r = seeded(seed), s = S.fresh();
      for (const i of [0, 1, 2, 10]) { s.jabs |= 1 << i; s.backs |= 1 << i; }
      for (const f of ['log', 'parrot', 'chest']) S.set(s, f);
      let n = 1;
      while (autoDuel(foe, s, r, 0.8) !== 'won' && n < 20) n++;
      tries += n;
    }
    assert.ok(tries / 100 < 2.2, `${foe}: ${tries / 100}`);
  }
});

test('saves reject anything unexpected', () => {
  const ok = S.pack(S.fresh());
  assert.ok(S.validState(ok));
  for (const bad of [null, [], {}, { ...ok, x: 1 }, { ...ok, room: 6 }, { ...ok, f: [1] }, { ...ok, f: [-1, 0] }, { ...ok, jabs: 1.5 }]) assert.equal(S.validState(bad), false);
});
