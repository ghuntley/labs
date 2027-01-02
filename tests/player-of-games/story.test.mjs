import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import * as A from '../../games/player-of-games/core/azad.js';
import * as M from '../../games/player-of-games/core/meta.js';
import * as K from '../../games/player-of-games/core/campaign.js';
import { playTurn } from '../../games/player-of-games/core/ai.js';
import { parse, walk, holds, sceneAt, castOf, FX_NAMES, fxText } from '../../games/player-of-games/core/script.js';
import { GAMES, GAME_IDS, autoplay } from '../../games/player-of-games/core/games/index.js';
import * as X from '../../games/player-of-games/core/tactics.js';
import { SCENARIOS } from '../../games/player-of-games/core/scenarios.js';
import { CHAPTERS, PARTS, FLAGS, PEOPLE, CODEX, lore, stageBefore } from '../../games/player-of-games/js/story/index.js';
import { CAST } from '../../games/player-of-games/js/gfx/cast.js';

const src = f => readFileSync(new URL(`../../games/player-of-games/${f}`, import.meta.url), 'utf8');
const keys = (f, from, to) => { const t = src(f), i = t.indexOf(from); return new Set([...t.slice(i, to ? t.indexOf(to, i) : undefined).matchAll(/^  ([a-z]+): /gm)].map(m => m[1])); };
const all = CHAPTERS.flatMap(c => [...walk(c.beats)].map(b => ({ ...b, ch: c })));

test('the script language', () => {
  const b = parse('@set hall\n> Dusk.\ngurgeh(smile): Hello.\n? Choose\n- Yes {focus+5} [eager] =>\n    yay: Good.\n- No\n[!eager] ~ Hm.\n!azad lesson');
  assert.deepEqual(b.map(x => x.k), ['set', 'say', 'say', 'choice', 'say', 'play']);
  assert.equal(b[2].mood, 'smile'); assert.deepEqual(b[3].opts[0].fx, { focus: 5 }); assert.equal(b[3].opts[0].then.length, 1);
  assert.equal(holds(b[4], new Set(['eager'])), false);
  assert.equal(sceneAt(b, 3).set, 'hall'); assert.throws(() => parse('@nope'));
  assert.equal(fxText({ focus: -5 }), '−5 focus');
});

test('the whole novel is covered, page by page', () => {
  assert.equal(PARTS.length, 4); assert.equal(CHAPTERS.length, 30);
  assert.equal(new Set(CHAPTERS.map(c => c.id)).size, CHAPTERS.length);
  let end = 0;
  for (const c of CHAPTERS) {
    const [a, b = a] = c.pages.split('–').map(Number);
    assert.ok(a >= end - 1 && a <= end + 1 && b >= a, `${c.id} ${c.pages} after ${end}`); end = b;
    assert.ok(c.beats.length < 255);
  }
  assert.ok(end >= 300);
});

test('every reference in the script resolves', () => {
  const sets = keys('js/gfx/sets.js', 'export const SETS'), machines = keys('js/gfx/actors.js', 'MACHINES', '};'), fx = new Set([...src('js/director.js').matchAll(/case '([a-z]+)'/g)].map(m => m[1]));
  const table = { azad: K.MATCHES, game: K.LESSER, tac: SCENARIOS, prep: K.PREPS };
  for (const b of all) {
    const at = `${b.ch.id}: ${b.k} ${b.text || b.id || ''}`;
    if (b.cond) assert.ok([...FLAGS, 'won', 'lost'].includes(b.cond.flag), at);
    if (b.k === 'say' && b.who) assert.ok(PEOPLE[b.who], at);
    if (b.k === 'set') assert.ok(sets.has(b.args[0].split('+')[0]), at);
    if (b.k === 'cast' || b.k === 'enter') for (const c of castOf(b.args)) { const look = c.look || PEOPLE[c.id]?.look || c.id; assert.ok(CAST[look] || machines.has(look) || ['enum', 'enumerator', 'feyl', 'troshae', 'exo'].includes(look), `${at} ${look}`); }
    if (b.k === 'lore') for (const id of b.args) assert.ok(lore(id), `${at} ${id}`);
    if (b.k === 'fx') assert.ok(fx.has(b.args[0]), at);
    if (b.k === 'music') assert.ok(existsSync(new URL(`../../games/player-of-games/assets/m_${b.args[0]}.mp3`, import.meta.url)), at);
    if (b.k === 'stage') assert.ok(K.LADDER[+b.args[0]], at);
    if (b.k === 'play' && table[b.kind]) assert.ok(table[b.kind][b.id], at);
    if (b.k === 'choice') { assert.ok(b.opts.length >= 2, at); for (const o of b.opts) { if (o.flag) assert.ok(FLAGS.includes(o.flag), at); for (const k in o.fx) assert.ok(k === "perk" ? M.perk(o.fx[k]) : FX_NAMES[k], `${at} ${k}`); } }
  }
  const used = new Set(CHAPTERS.flatMap(c => c.lore));
  assert.deepEqual(CODEX.filter(c => !used.has(c.id)).map(c => c.id), []);
  assert.ok(CODEX.length <= 93);
  for (const [kind, t] of Object.entries(table)) for (const id in t) assert.ok(all.some(b => b.k === 'play' && b.kind === kind && b.id === id), `${kind} ${id} is never played`);
  assert.equal(stageBefore(0), -1); assert.equal(stageBefore(29), K.LADDER.length - 1);
});

function simulate(id, seed, skill = 0.8, o = {}) {
  const ch = CHAPTERS.findIndex(c => c.plays.some(b => b.kind === 'azad' && b.id === id));
  const g = K.campaignMatch(id, K.catchUp(M.newProfile(), ch), { seed, ...o }), s = g.state; s.pl[0].skill = skill; s.pl[0].style = 6;
  let n = 0;
  while (!s.over && n++ < 200) {
    for (const b of g.script) { if (b.done || (b.round && (s.round < b.round || (s.turn !== 0 && !b.any))) || (b.if && !b.if(s))) continue; b.done = true; b.fx?.(s); }
    playTurn(s); s.ev = [];
  }
  assert.ok(s.over, id);
  const rank = A.ranking(s), r = { won: s.win === 0, scores: A.scores(s), out: s.pl.map(p => p.out), place: rank.indexOf(0) + 1 };
  return (g.goal.pass || (x => x.won))(r);
}

test('every campaign match can be won', () => {
  const venues = keys('js/gfx/venues.js', 'const V');
  for (const id in K.MATCHES) {
    const m = K.MATCHES[id]; assert.ok(venues.has(m.venue), m.venue);
    let w = 0; for (let k = 0; k < 8 && !w; k++) w += simulate(id, 11 + k * 17, 0.9, { level: 0 }) ? 1 : 0;
    assert.ok(w, `${id} was never won`);
  }
  const hard = K.campaignMatch('krowo', M.newProfile(), { seed: 1 }), eased = K.campaignMatch('krowo', M.newProfile(), { seed: 1, tries: 2 });
  assert.ok(eased.state.pl[1].skill < hard.state.pl[1].skill, 'retries ease the opposition');
});

test('rewards and preparation carry through the campaign', () => {
  const p = M.newProfile(); M.doPrep(p, 'drill');
  K.reward(p, 'azad', 'lesser1', { won: true }); assert.equal(M.prepped(p, 'lead'), 1); assert.equal(M.prepped(p, 'first'), 1);
  K.reward(p, 'azad', 'comeback', { won: true }); assert.deepEqual(p.prep, {});
  p.focus = 0; K.reward(p, 'tac', 'storm', { won: false }); K.reward(p, 'azad', 'ram3', { won: false }); assert.equal(p.focus, 35);
  const d = K.draftFor(p, 20, 3); assert.equal(new Set(d).size, 3);
  for (const id in K.PREPS) assert.ok(K.MATCHES[K.PREPS[id].next]);
});

test('each of the other games plays to a finish', () => {
  assert.equal(GAME_IDS.length, 8);
  const runs = [...GAME_IDS.map(id => [id, {}]), ...Object.values(K.LESSER).map(l => [l.id, l.opts || {}])];
  for (const [id, o] of runs) for (let seed = 1; seed <= 3; seed++) {
    const G = GAMES[id], s = autoplay(id, { seed, ...o });
    assert.ok(s.over, `${id} did not finish`);
    const r = G.result(s); assert.ok(r.win >= -1 && r.win < s.n, id); assert.equal(typeof G.status(s), 'string');
    assert.ok(G.view === 'table' ? G.table(s) : G.board(s));
    assert.ok(G.rules.length && G.blurb);
  }
});

test('a careful player beats a careless one at the other games', () => {
  for (const id of ['fourcolours', 'deploy', 'stricken', 'possession']) {
    let w = 0; for (let seed = 1; seed <= 10; seed++) if (autoplay(id, { seed }, [1, 0.1]).win === 0) w++;
    assert.ok(w >= 6, `${id}: ${w}/10`);
  }
});

test('every encounter can be won and every line has a trigger', () => {
  for (const id in SCENARIOS) {
    let w = 0;
    for (let k = 0; k < 6; k++) {
      const s = X.create(SCENARIOS[id], k ? { seed: k * 101 } : {}); let n = 0;
      while (!s.over && n++ < 60) { X.auto(s); s.ev = []; }
      assert.ok(s.over, `${id} stalled`); if (s.won) w++;
    }
    assert.ok(w >= 2, `${id}: ${w}/6`);
    for (const k in K.ENCOUNTERS[id]?.lines || {}) assert.ok(/^t\d+$/.test(k) || SCENARIOS[id].items?.some(i => i[2] === k), `${id} ${k}`);
  }
});
