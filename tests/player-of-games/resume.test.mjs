import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../../games/player-of-games/core/azad.js';
import * as M from '../../games/player-of-games/core/meta.js';
import * as K from '../../games/player-of-games/core/campaign.js';
import * as X from '../../games/player-of-games/core/tactics.js';
import { playTurn } from '../../games/player-of-games/core/ai.js';
import { GAMES, GAME_IDS } from '../../games/player-of-games/core/games/index.js';
import { SCENARIOS } from '../../games/player-of-games/core/scenarios.js';
import { freezeGame, thawGame, bookmark } from '../../games/player-of-games/core/resume.js';
import { CHAPTERS } from '../../games/player-of-games/js/story/index.js';
import { sceneAt } from '../../games/player-of-games/core/script.js';

const trip = f => JSON.parse(JSON.stringify(f));

test('an Azad board resumes exactly where it was left', () => {
  for (const id of ['lesson', 'comeback', 'alliance', 'final3']) {
    const s = K.campaignMatch(id, M.newProfile(), { seed: 5 }).state;
    for (let i = 0; i < 4 && !s.over; i++) playTurn(s);
    s.ev = [];
    const r = thawGame(trip(freezeGame('azad', s)), 'azad');
    assert.ok(r, id);
    for (let i = 0; i < 6 && !s.over; i++) { playTurn(s); playTurn(r); }
    assert.deepEqual(trip(r), trip(s), id);
  }
});

test('every encounter resumes exactly', () => {
  for (const id in SCENARIOS) {
    const s = X.create(SCENARIOS[id]); X.auto(s); s.ev = [];
    if (s.over) continue;
    const r = thawGame(trip(freezeGame('tac', s)), 'tac', id);
    assert.ok(r, id); assert.equal(r.def, SCENARIOS[id]);
    let n = 0; while (!s.over && n++ < 40) { X.auto(s); X.auto(r); }
    assert.deepEqual(freezeGame('tac', r), freezeGame('tac', s), id);
  }
});

test('every lesser game resumes exactly', () => {
  for (const id of GAME_IDS) {
    const G = GAMES[id], s = G.create({ seed: 9 });
    for (let i = 0; i < 5 && !s.over; i++) G.act(s, G.ai(s));
    s.ev = [];
    if (s.over) continue;
    const r = thawGame(trip(freezeGame('game', s)), 'game', id);
    assert.ok(r, id);
    let n = 0; while (!s.over && n++ < 300) { G.act(s, G.ai(s)); G.act(r, G.ai(r)); s.ev = []; r.ev = []; }
    assert.deepEqual(freezeGame('game', r), freezeGame('game', s), id);
  }
});

test('damaged or mismatched saves are refused', () => {
  const s = A.create({ seed: 1 }), f = trip(freezeGame('azad', s));
  assert.equal(thawGame(null, 'azad'), null);
  assert.equal(thawGame(f, 'tac', 'shoot'), null);
  assert.equal(thawGame({ ...f, v: 0 }, 'azad'), null);
  assert.equal(thawGame({ ...f, s: { ...f.s, turn: 9 } }, 'azad'), null);
  assert.equal(thawGame({ ...f, s: { ...f.s, over: 1 } }, 'azad'), null);
  assert.equal(thawGame({ v: 1, kind: 'game', s: { n: 2, turn: 0 } }, 'game', 'deploy'), null);
  assert.equal(thawGame(trip(freezeGame('tac', X.create(SCENARIOS.shoot))), 'tac', 'hunt'), null);
});

test('a bookmark only extends the checkpoint it grew from', () => {
  const d = { ch: 2, beat: 5 }, m = { base: '2:5', ch: 2, beat: 9 };
  assert.equal(bookmark(d, m, CHAPTERS), m);
  assert.equal(bookmark({ ch: 3, beat: 0 }, m, CHAPTERS), null);
  assert.equal(bookmark(d, { ...m, beat: 2 }, CHAPTERS), null);
  assert.equal(bookmark(d, { ...m, beat: 250 }, CHAPTERS), null);
  assert.equal(bookmark(d, null, CHAPTERS), null);
});

test('resuming mid-scene restores poses', () => {
  const c = CHAPTERS.find(c => c.id === 'blackmail'), i = c.beats.findIndex(b => b.k === 'pose');
  assert.equal(sceneAt(c.beats, i + 1).poses.length, 1);
  assert.equal(sceneAt(c.beats, i).poses.length, 0);
});
