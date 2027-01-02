// Checks for the quest chapters and their own mechanics. node --test tests/shrek-the-third/quest/quest.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { CHAPTERS } from '../../../games/shrek-the-third/core/chapters.js';
import { loadChapter } from '../../../games/shrek-the-third/core/registry.js';
import { autoplay } from '../../../games/shrek-the-third/core/headless.js';
import { Game } from '../../../games/shrek-the-third/core/game.js';
import { makeEnv } from '../../../games/shrek-the-third/core/headless.js';
import * as G from '../../../games/shrek-the-third/story/quest/play/games.js';
import * as H from '../../../games/shrek-the-third/story/quest/play/show.js';
import * as Q from '../../../games/shrek-the-third/story/quest/play/lib.js';
import { TUNE } from '../../../games/shrek-the-third/story/quest/play/tune.js';
import { checkOverlay } from '../tools/overlay.mjs';

const ROOT = new URL('../../../games/shrek-the-third/', import.meta.url);
const mine = CHAPTERS.filter(c => c.owner === 'quest');

const GAMES = {
  timing: g => G.timing(g, { rounds: 3 }),
  charge: g => G.charge(g, { rounds: 2 }),
  trace: g => G.trace(g, {}),
  hush: g => G.hushGame(g, { who: ['donkey', 'puss'], cues: [{ i: 0 }, { i: 1 }, { i: 0 }] }),
  carry: g => G.carry(g, { text: 'Carry', goal: [0, 0, -14] }),
  crank: g => G.crank(g, {}),
  dodge: g => G.dodge(g, { n: 6 }),
  scan: g => G.scan(g, { from: [0, 2, 0], targets: [{ at: 'donkey' }, { at: 'puss' }] }),
  swing: g => G.swing(g, { pivot: [0, 9, 0], len: 5, yaw: 0, to: [0, 0, 6] }),
  helm: g => G.helm(g, { len: 200, hazards: [{ x: 5, z: 60, good: true }, { x: 0, z: 120 }, { x: -6, z: 170, good: true }] }),
  sustain: g => G.sustain(g, { dur: 4 }),
  spotlight: g => { g.cam.shot({ pos: [0, 4, 8], look: [0, 1, -10], fov: 60 }); return H.spotlight(g, { targets: [{ at: 'donkey' }, { at: 'puss' }] }); },
  parade: g => H.parade(g, { at: [0, 0, 0], yaw: 0, items: ['slash', 'hop', 'slash', 'hop', 'hop', 'slash'].map(kind => ({ kind })) }),
  hops: g => H.hops(g, { pads: [{ pos: [0, 1, -4] }, { pos: [0, 2, -8], sway: [1, 0, 0] }, { pos: [0, 1, -12] }] }),
  sway: g => H.sway(g, { dur: 6, groups: [{ who: 'donkey', name: 'Donkeys' }, { who: 'puss', name: 'Cats' }] }),
};
const fixture = {
  id: 'qfix', mode: true, sets: ['meadow'], cast: [], lines: {},
  beats: Object.entries(GAMES).map(([id, fn]) => ({ id, title: id, set: 'meadow', async run(g) {
    g.hero('shrek', [0, 0, 0, Math.PI]); g.spawn('donkey', [-3, 0, -10]); g.spawn('puss', [3, 0, -10]);
    const r = await fn(g); g.vars[id] = r.score;
  } })),
};

for (const difficulty of [0, 1, 2]) test(`quest mechanics can be won on difficulty ${difficulty}`, async () => {
  const r = await autoplay(fixture, { difficulty, limit: 120 });
  assert.equal(r.state, 'done', `${r.beat}: ${r.error?.stack || JSON.stringify(r.stuck)}`);
  assert.deepEqual(r.warnings, []);
  for (const k of Object.keys(GAMES)) assert.ok(r.game.vars[k] >= 0.6, `${k} scored ${r.game.vars[k]}`);
});
test('quest mechanics keep text out of the middle', async () => assert.deepEqual((await checkOverlay(fixture)).bad, []));

// A hand-driven game for timing rules.
async function manual(fn) {
  const g = new Game(makeEnv(), { headless: true, quiet: true }); const out = {};
  await g.start({ id: 'm', lines: {}, beats: [{ id: 'm', set: 'meadow', async run(g) { g.hero('shrek', [0, 0, 0, 0]); g.spawn('donkey', [0, 0, -8]); out.r = await fn(g); await g.until(() => false); } }] });
  await g.advance(2); return { g, out, s: g.ui.activity };
}
test('a swing cannot be released before it is high enough', async () => {
  const { g, out, s } = await manual(g => G.swing(g, { pivot: [0, 9, 0], len: 5, yaw: 0, to: [0, 0, 6] }));
  g.input.tap('jump'); await g.advance(10);
  assert.equal(g.ui.activity, s); assert.equal(s.ready, false); assert.equal(out.r, undefined);
  await g.advance(60 * 30); assert.ok(s.ready, 'the swing builds up on its own');
});
test('a hop pressed just before landing is remembered', async () => {
  const { g, s } = await manual(g => H.parade(g, { items: [{ kind: 'slash' }, { kind: 'slash', gap: 3 }] }));
  g.input.tap('jump'); await g.advance(Math.round((TUNE.paradeHopSec - TUNE.paradeBufferSec / 2) * 60));
  g.input.tap('jump'); await g.advance(12);
  assert.ok(s.hop >= 0 && s.hop < 0.5, 'second hop started');
});
test('a slash out of reach does nothing', async () => {
  const { g, s } = await manual(g => H.parade(g, { items: [{ kind: 'slash' }] }));
  g.input.tap('attack'); await g.advance(5); assert.equal(s.hits, 0); assert.equal(s.items[0].state, 'wait');
});
test('prompts outside cutscenes receive the press', async () => {
  const { g, out } = await manual(g => Q.mustQte(g, 'Dodge', { action: 'dodge' }));
  await g.advance(20); g.input.tap('dodge'); await g.advance(5);
  assert.ok(out.r && out.r !== 'miss'); assert.equal(g.ctrl, 'walk');
});

// Play by hand with keys only: the autopilot steers cursors directly and would hide a stuck stick.
async function byHand(g, out, drive, sec = 40) {
  for (let i = 0; i < sec * 60 && out.r === undefined; i++) { g.input.mx = g.input.my = 0; if (g.ui.activity) drive(g.ui.activity, g.input, i); await g.advance(1); }
  assert.ok(out.r, 'finished by hand'); return out.r;
}
const toward = (i, s, x, y) => { i.mx = Math.abs(x - s.x) > 0.04 ? Math.sign(x - s.x) : 0; i.my = Math.abs(y - s.y) > 0.04 ? Math.sign(y - s.y) : 0; };
test('mechanics answer plain key presses', async () => {
  const tapper = (s, i, n) => { if (n % 8 === 0) i.tap('attack'); };
  const cases = [
    [g => G.trace(g, {}), (s, i) => toward(i, s, s.tx, s.ty)],
    [g => { g.aspect = 0.46; g.cam.shot({ pos: [0, 3, 6], look: [0, 1, -8], fov: 50 }); return H.spotlight(g, { targets: [{ at: 'donkey' }, { at: [14, 1, -8] }] }); }, (s, i) => { const t = s.live()[0]; if (t) toward(i, s, ...s.scr(t)); }],
    [g => G.crank(g, {}), tapper],
    [g => G.sustain(g, { dur: 2 }), (s, i, n) => { if (s.v < s.c && n % 8 === 0) i.tap('attack'); }],
    [g => G.timing(g, { rounds: 2 }), (s, i) => { if (Math.abs(s.v - s.c) < 0.03) i.tap('attack'); }],
    [g => G.charge(g, {}), (s, i) => { if (s.cool <= 0 && s.v < s.lo + 0.05) i.press('attack'); else i.release('attack'); }],
    [g => G.scan(g, { from: [0, 2, 0], targets: [{ at: [6, 1, -8] }] }), (s, i) => { i.mx = s.cur ? 0 : 1; }],
    [g => H.hops(g, { pads: [{ pos: [0, 1, -4] }, { pos: [0, 2, -8] }] }), (s, i) => { if (s.ready) i.tap('jump'); }],
    [g => G.swing(g, { pivot: [0, 9, 0], len: 5, yaw: 0, to: [0, 0, 6] }), (s, i) => { i.my = Math.sign(s.v); if (s.ready) i.tap('jump'); }],
  ];
  for (const [fn, drive] of cases) { const { g, out } = await manual(fn); await byHand(g, out, drive); }
});
test('every chapter finishes on a portrait screen', async () => {
  for (const c of mine) { const r = await autoplay(c.id, { aspect: 0.46, quick: true, limit: 300 }); assert.equal(r.state, 'done', `${c.id} ${r.beat}: ${r.error?.stack || JSON.stringify(r.stuck)}`); }
});

// Names of every model a chapter may ask for.
const glbNames = f => { const b = readFileSync(new URL(`assets/quest/${f}.glb`, ROOT)); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()).nodes.map(n => n.name); };
const kit = ['props', 'things'].map(f => readFileSync(new URL(`story/quest/kit/${f}.js`, ROOT), 'utf8')).join('\n');
const known = new Set([...kit.matchAll(/^ {2}([a-zA-Z0-9]+)\(g/gm)].map(m => m[1]).concat(['ring', 'rope', 'drop']));
for (const f of ['academy', 'ship', 'stage']) for (const n of glbNames(f)) known.add(n);
const { PACKS } = await import('../../../games/shrek-the-third/story/quest/kit/heromap.js');
const hero = new Set(Object.values(PACKS).flatMap(p => p.models)); for (const n of hero) known.add(n);

for (const c of mine) test(`${c.id}: coverage, secret, models and voices`, async () => {
  const ch = await loadChapter(c.id);
  assert.equal(ch.beats[0].film[0], c.film[0]); assert.equal(ch.beats.at(-1).film[1], c.film[1]);
  ch.beats.forEach((b, i) => { if (i) assert.equal(b.film[0], ch.beats[i - 1].film[1], `${b.id} leaves a gap`); });
  const secrets = new Set(), missing = new Set(), mute = new Set(), wrong = new Set(); let longest = 0, run = 0, where = '';
  const swapped = ['dressing-room', 'jailbreak', 'rescue', 'showtime', 'happily'].includes(c.id);
  const r = await autoplay(ch, { limit: 600, tap(e, g) {
    if (e.type === 'propAdd' && e.prop.model === 'q') { const d = e.prop.data; if (!known.has(d.make) && !d.make.startsWith('flat_')) missing.add(d.make); if (d.hero && !hero.has(d.hero)) missing.add(d.hero); if (d.file && !hero.has(d.make) && !existsSync(new URL(`assets/quest/${d.file}.glb`, ROOT))) missing.add(d.file); }
    if (e.type === 'line') {
      const l = e.line, a = l.actorRef;
      if (!a && !l.vo && !['narrator', 'crowd', 'chorus', 'herald'].includes(l.who)) mute.add(l.id);
      if (swapped && a && (l.who === 'donkey' || l.who === 'puss')) { const after = c.id === 'happily' && /^swap\.[456]/.test(l.id); if ((a.cast !== l.who) === after) wrong.add(l.id); }
    }
  }, each(g) {
    for (const p of g.pickups.values()) if (p.kind === 'secret') secrets.add(p.id);
    if (g.tasks.some(t => t.bot)) run = 0; else if ((run += 1 / 30) > longest) { longest = run; where = ch.beats[g.beat].id; }
  } });
  assert.equal(r.state, 'done');
  assert.equal(secrets.size, 1, 'one golden onion');
  assert.deepEqual([...missing], [], 'unknown models');
  assert.deepEqual([...wrong], [], 'wrong body speaking');
  assert.deepEqual([...mute], [], 'lines without a speaker on stage');
  assert.ok(longest < 45, `${longest.toFixed(0)} s of watching in ${where}`);
});

test('wrong answers and skipped scenes still finish', async () => {
  for (const c of mine) {
    const seen = new Map();
    const r = await autoplay(c.id, { quick: true, autoSkip: true, limit: 300, each(g) {
      const t = g.tasks.find(t => t.kind === 'choose'); if (!t || t.flipped) return; t.flipped = true;
      const key = g.ui.choices.items.join('|'); if (seen.has(key)) return; seen.set(key, 1);
      const bot = t.bot; t.bot = (i, k) => { bot(i, k); i.choice = (i.choice + 1) % g.ui.choices.items.length; };
    } });
    assert.equal(r.state, 'done', `${c.id} ${r.beat}: ${r.error?.stack || JSON.stringify(r.stuck)}`);
    assert.deepEqual(r.warnings, [], c.id);
  }
});

test('framing stays on the face side', async () => {
  const { g } = await manual(() => 1), a = g.player, d = g.actor('donkey');
  const off = yaw => Math.abs(Q.wrap(Q.yawTo(a.pos, g.cam.pos) - yaw));
  for (const side of [1, -1]) for (const kind of ['close', 'medium', 'ots']) { Q.frame(g, a, kind, { from: d, side }); assert.ok(off(a.yaw) < 1, `${kind} ${side} with the listener behind`); }
  a.turn(2.5); Q.frame(g, a, 'medium'); assert.ok(off(2.5) < 0.7, 'allows for a turn under way');
});
test('a hero keeps no leftover turn after a scene', async () => {
  const { g } = await manual(g => Q.scene(g, async () => { g.player.turn(g.actor('donkey')); }));
  await g.advance(5); assert.equal(g.player.faceTarget, null); assert.ok(Math.abs(Q.wrap(g.player.yaw - Math.PI)) < 0.01);
});

test('crowded sets fit the texture slots and keep their main surfaces', async () => {
  const { plan, room, FLAT } = await import('../../../games/shrek-the-third/story/quest/kit/slots.js');
  const { IDS } = await import('../../../games/shrek-the-third/story/quest/kit/mats.js');
  const { Geo } = await import('../../../games/shrek-the-third/story/quest/kit/geo.js');
  const area = new Map(IDS.slice(0, 50).map((id, i) => [id, 1000 / (i + 1)]));
  assert.equal(plan(area, 0).size, 0);
  for (const n of [32, 40]) {
    const fold = plan(area, n, new Set(['bark'])), live = new Set(['bark', ...[...area.keys()].map(id => fold.get(id) || id)].filter(id => !FLAT.has(id)));
    assert.ok(live.size <= room(n), `${live.size} of ${n}`);
    assert.ok(!fold.has(IDS[0]) && !fold.has('bark'));
  }
  const geo = new Geo(); geo.use('gold').box(1, 1, 1); geo.use('brick').box(4, 4, 4);
  assert.deepEqual(geo.ids, ['brick', 'gold']);
});
