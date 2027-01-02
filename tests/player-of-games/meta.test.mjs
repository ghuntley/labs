import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../../games/player-of-games/core/azad.js';
import * as M from '../../games/player-of-games/core/meta.js';
import * as P from '../../games/player-of-games/core/profile.js';
import * as S from '../../games/player-of-games/core/save.js';
import { GAME_IDS } from '../../games/player-of-games/core/games/index.js';
import { FX_NAMES } from '../../games/player-of-games/core/script.js';

const board = (cy, win) => { const n = cy.foes.length + 1; return { win, scores: Array.from({ length: n }, (_, i) => (i === win ? 60 : win ? 20 + i : 30)), out: new Array(n).fill(0) }; };
function run(cy, career, win = 0) {
  let out;
  for (let i = 0; i < 40; i++) {
    if (cy.event) assert.ok(M.chooseEvent(cy, M.EVENTS.find(e => e.id === cy.event).opts.length - 1));
    while (cy.days > 0 && M.cyclePrep(cy, 'rest')) { /* rest */ }
    const m = M.cycleMatch(cy); assert.equal(A.create(m.opts).pl.length, cy.foes.length + 1);
    out = M.cycleResult(cy, career, board(cy, win));
    if (cy.phase === 'draft') assert.ok(M.cycleDraft(cy, cy.draft[0]));
    if (cy.phase === 'won' || cy.phase === 'lost') return out;
  }
  assert.fail('cycle never ended');
}

test('preparation costs focus and reaches the board', () => {
  const p = M.newProfile();
  assert.ok(M.doPrep(p, 'drill')); assert.equal(M.doPrep(p, 'drill'), false); assert.equal(p.focus, 68);
  assert.equal(M.doPrep(p, 'pact'), false, 'pacts need a group');
  assert.ok(M.doPrep(p, 'gland'));
  const s = A.create(M.buildMatch(p, { board: 0, foes: [{ skill: 0.5 }] }, 3).opts);
  assert.equal(s.orders, 4); assert.ok(s.pc.filter(q => q.o === 0).every(q => q.m === 3));
  p.focus = 10; assert.equal(M.loadout(p, 0).player.mods.atk, -1);
});

test('low standing turns a group against you; a pact wins an ally', () => {
  const spec = { board: 0, foes: [{}, {}, {}] };
  assert.equal(M.buildMatch(M.newProfile({ standing: 10 }), spec, 1).opts.players[1].focus, 0);
  const p = M.newProfile(); M.doPrep(p, 'pact', { group: true });
  const o = M.buildMatch(p, spec, 1).opts; assert.equal(o.players[3].team, 0); assert.ok(o.pact > 0);
});

test('studies cost insight and are learned once', () => {
  const p = M.newProfile({ insight: 3 });
  assert.ok(M.learn(p, 'opening')); assert.equal(p.insight, 0); assert.equal(M.learn(p, 'opening'), false); assert.equal(M.learn(p, M.PERKS[1].id), false);
  for (const k of M.PERKS) { const q = M.newProfile({ perks: [k.id] }); assert.ok(A.create(M.buildMatch(q, { board: 1, foes: [{}] }, 2).opts).pc.length); }
  for (const a of M.ARMIES) for (const d of M.DECKS) assert.ok(A.create(M.buildMatch(M.newProfile({ army: a.id, deck: d.id }), { board: 3, foes: [{}] }, 2).opts));
});

test('winning every board takes the crown', () => {
  const c = M.newCareer(), cy = M.newCycle(c, { seed: 9, level: 2 });
  assert.equal(cy.field.length, 31);
  const out = run(cy, c);
  assert.ok(out.champion); assert.equal(c.crowns, 1); assert.equal(c.cycles, 1); assert.equal(c.deepest, M.STAGES.length);
  for (const l of ['first', 'echron', 'final', 'crown', 'flawless', 'hard']) assert.ok(c.laurels.includes(l), l);
  assert.ok(c.rating > 1000 && c.renown > 0); assert.equal(cy.p.perks.length, M.STAGES.length - 1);
});

test('defeat ends the cycle, unless a second series was bought', () => {
  const c = M.newCareer(); let cy = M.newCycle(c, { seed: 4 });
  run(cy, c, 1); assert.equal(cy.phase, 'lost'); assert.equal(c.cycles, 1); assert.ok(c.rating < 1000);
  c.renown = 100; assert.ok(M.buy(c, 'second')); assert.equal(M.buy(c, 'second'), false);
  cy = M.newCycle(c, { seed: 4 });
  const out = M.cycleResult(cy, c, board(cy, 1)); assert.ok(out.repechage); assert.equal(cy.phase, 'prep'); assert.equal(cy.foes.length, 3);
  M.cycleResult(cy, c, board(cy, 1)); assert.equal(cy.phase, 'lost');
});

test('a repechage in the final still finds an opponent', () => {
  const c = M.newCareer(); c.unlocks.push('second'); const cy = M.newCycle(c, { seed: 5 });
  while (cy.stage < M.STAGES.length - 1) { M.cycleResult(cy, c, board(cy, 0)); if (cy.phase === 'draft') M.cycleDraft(cy, null); }
  let out; do out = M.cycleResult(cy, c, board(cy, 1)); while (!out.done);
  assert.ok(out.repechage); assert.equal(M.foesOf(cy).length, 1); assert.ok(M.foesOf(cy)[0]);
});

test('unlocks open doctrines and tiers', () => {
  const c = M.newCareer(); assert.equal(M.docOpen(c, 3), false); assert.equal(M.buy(c, 'doc3'), false);
  c.renown = 50; M.buy(c, 'doc3'); M.buy(c, 'perks1'); assert.ok(M.docOpen(c, 3)); assert.equal(M.tierOf(c, 'perks'), 1);
  assert.equal(M.rankOf(1000).name, 'Lieutenant'); assert.equal(M.rankOf(2500).next, null);
});

test('every effect has a label', () => {
  for (const fx of [...M.PREP.map(a => a.fx), ...M.EVENTS.flatMap(e => e.opts.map(o => o.fx))]) for (const k in fx) assert.ok(FX_NAMES[k], k);
});

test('the checkpoint round-trips and rejects bad data', () => {
  const d = S.blank(); assert.ok(S.validSave(d));
  assert.ok(M.PERKS.length <= 20 && M.UNLOCKS.length <= 16 && M.LAURELS.length <= 16 && GAME_IDS.length <= 8);
  const p = M.newProfile({ focus: 33, standing: 71, insight: 9, perks: M.PERKS.map(k => k.id), doc: 4, army: M.ARMIES.at(-1).id, deck: M.DECKS.at(-1).id });
  const c = { rating: 1500, renown: 40, unlocks: M.UNLOCKS.map(u => u.id), laurels: M.LAURELS.map(l => l.id), cycles: 3, crowns: 1, deepest: 5 };
  P.writeProfile(d, p); P.writeCareer(d, c);
  assert.deepEqual(P.readProfile(d), p); assert.deepEqual(P.readCareer(d), c);
  for (let i = 0; i < 40; i++) P.markDone(d, i); assert.equal(P.countDone(d), 40);
  assert.ok(P.learnLore(d, 80)); assert.equal(P.learnLore(d, 80), false);
  assert.deepEqual(GAME_IDS.map(id => P.markLesser(d, id)).at(-1), true);
  assert.ok(S.validSave(d)); assert.ok(JSON.stringify(d).length < 1000);
  for (const bad of [null, [], {}, { ...d, x: 1 }, { ...d, focus: 101 }, { ...d, ch: -1 }, { ...d, ch: 1.5 }]) assert.equal(S.validSave(bad), false);
  assert.ok(S.validSave(S.clampSave({ focus: 500, ch: 'x' })));
  assert.ok(P.ladderScore({ scores: [50, 20], won: true, kills: [3, 1] }, 2) > P.ladderScore({ scores: [50, 20], won: true, kills: [3, 1] }, 0));
});
