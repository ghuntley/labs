import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { create, act, ai, turn, progress, skill, autoplay, replay, cuesIn, stars, ENGINES } from '../../games/project-hail-mary/core/play/index.js';
import { rnd } from '../../games/project-hail-mary/core/play/util.js';
import * as Path from '../../games/project-hail-mary/core/play/path.js';
import * as Scan from '../../games/project-hail-mary/core/play/scan.js';
import * as Talk from '../../games/project-hail-mary/core/play/talk.js';
import * as Dial from '../../games/project-hail-mary/core/play/dial.js';
import * as Lab from '../../games/project-hail-mary/core/play/lab.js';
import * as Fly from '../../games/project-hail-mary/core/play/fly.js';
import * as Beat from '../../games/project-hail-mary/core/play/beat.js';
import * as Grow from '../../games/project-hail-mary/core/play/grow.js';
import { PUZZLES, PUZZLE_IDS } from '../../games/project-hail-mary/core/puzzles/index.js';
import { WORDS } from '../../games/project-hail-mary/core/eridian.js';
import { blank, validSave, clampSave, has, mark, count, merge } from '../../games/project-hail-mary/core/save.js';
import { bookmark, markFor, kept } from '../../games/project-hail-mary/core/resume.js';

const stages = PUZZLE_IDS.flatMap(id => PUZZLES[id].stages.map((d, i) => ({ id: `${id}:${i}`, d, i })));
const plain = s => JSON.parse(JSON.stringify({ ...s, ev: [] }));
/** Carry on from any state with both seats automated. */
function finish(s, d, limit = 600) {
  for (let n = 0; n < limit && !s.over; n++) {
    let moved = false;
    for (const r of [1 - s.lead, s.lead]) { const a = ai(s, d, r); if (a && act(s, d, r, a)) { moved = true; break; } }
    if (!moved) break;
  }
  return s;
}

test('every stage of every puzzle can be solved cleanly', () => {
  for (const { id, d } of stages) for (const seed of [1, 7, 4242]) {
    assert.ok(d.goal, id);
    const { s, log, cues } = autoplay(d, { seed });
    assert.equal(s.over, 1, `${id} seed ${seed} after ${log.length}`);
    assert.equal(s.miss, 0, id);
    const known = new Set(cuesIn(d)); for (const c of cues) assert.ok(known.has(c), `${id} cue ${c}`);
    const [a, b] = progress(s, d); assert.equal(a, b, id);
    assert.deepEqual(turn(s, d), []); assert.equal(act(s, d, 0, log[0].slice(1)), false);
  }
});

test('a stage replays from its seed and moves', () => {
  for (const { id, d } of stages) {
    const o = { seed: 11 }, { log } = autoplay(d, o), half = log.slice(0, Math.ceil(log.length / 2));
    const a = create(d, o); for (const [r, ...m] of half) { assert.ok(act(a, d, r, m), id); const [x, y] = progress(a, d); assert.ok(x >= 0 && x <= y, `${id} ${x}/${y}`); }
    assert.deepEqual(plain(replay(d, o, JSON.parse(JSON.stringify(half)))), plain(a), id);
    assert.equal(replay(d, o, [[0, 77, 0, 0]]), null);
  }
});

test('nonsense moves are refused without damage', () => {
  for (const { id, d } of stages) {
    const s = create(d, { seed: 2 }), before = plain(s);
    for (const role of [0, 1]) for (const a of [null, 'x', [0, 0, 0], [50, 0, 0], [1, 900, 900], [1, -5, -5]]) {
      if (d.k === 'grow' || (d.k === 'path' && a?.[0] === 1)) continue;
      assert.equal(act(s, d, role, a), false, `${id} ${JSON.stringify(a)}`);
    }
    assert.equal(act(s, d, 2, [1, 0, 0]), false);
    assert.deepEqual(plain(s), before, id);
  }
});

test('random flailing never leaves a stage unsolvable', () => {
  for (const { id, d } of stages) {
    const s = create(d, { seed: 8, easy: true }), r = { rng: 99 };
    for (let n = 0; n < 40 && !s.over; n++) {
      const T = turn(s, d), role = T[Math.floor(rnd(r) * T.length)];
      const m = ai(s, d, role);
      const a = m && rnd(r) < 0.3 ? m : [1 + Math.floor(rnd(r) * 6), Math.floor(rnd(r) * 8), Math.floor(rnd(r) * 4)];
      act(s, d, role, a);
    }
    finish(s, d);
    assert.ok(s.over === 1 || (s.over === 2 && (d.air || d.fuel)), `${id}: stuck after flailing`);
  }
});

test('shared stages give both seats something to do', () => {
  for (const { id, d } of stages) if (d.split) {
    const used = new Set(autoplay(d, { seed: 3 }).log.map(l => l[0]));
    assert.equal(used.size, 2, id);
  }
});

test('every look, theme and word a puzzle names is drawn', () => {
  const src = f => readFileSync(new URL(`../../games/project-hail-mary/js/${f}`, import.meta.url), 'utf8');
  const props = src('gfx/props.js'), cut = props.indexOf('const SPEC'), things = props.slice(0, cut), specs = props.slice(cut);
  const has = (text, k) => new RegExp(`\\n  ${k}: `).test(text);
  for (const { id, d } of stages) {
    if (d.k === 'lab' && d.theme !== 'class') for (const o of d.objs) assert.ok(has(things, o.look), `${id} ${o.look}`);
    if (d.k === 'scan') for (const w of d.waves || [d]) for (const k of Object.values(w.kinds || {})) assert.ok(has(specs, k.look), `${id} ${k.look}`);
    if (d.k === 'path') {
      for (const it of Object.values(d.items || {})) { assert.ok(has(things, it.look), `${id} ${it.look}`); if (it.becomes) assert.ok(has(things, it.becomes), it.becomes); }
      if (d.goalLook && !['grace', 'star', 'disc'].includes(d.goalLook)) assert.ok(has(things, d.goalLook), `${id} ${d.goalLook}`);
    }
    if (['path', 'dial', 'beat'].includes(d.k)) assert.ok(has(src(`play/${d.k}.js`), d.theme), `${id} theme ${d.theme}`);
    if (d.k === 'scan') assert.ok(src('play/scan.js').includes(`case '${d.theme}'`), id);
    if (d.k === 'talk') for (const r of d.rounds) for (const w of [r.w, ...(r.opts || []), ...(r.pal || []), ...(r.alt || []), ...(r.learn || [])]) if (typeof w === 'string') for (const x of w.split(' ')) assert.ok(WORDS[x], `${id} ${x}`);
    if (d.k === 'fly') for (const e of Fly.engines(d)) assert.ok(WORDS[e.w || 'push'], id);
  }
});

test('conversation: echo, hear, speak, make and base six', () => {
  const d = { k: 'talk', rounds: [{ k: 'echo', w: 'me' }, { k: 'hear', w: 'you', opts: ['me'] }, { k: 'speak', w: 'me good', pal: ['bad'] }, { k: 'make', w: 'astrophage', pal: ['go'] }, { k: 'write', n: 9 }] };
  const s = create(d), O = Talk.OP;
  act(s, d, 0, [O.CHORD, 1, 0]); assert.equal(s.miss, 1);
  act(s, d, 0, [O.CHORD, Talk.mask(WORDS.me.chords[0]), 0]); assert.ok(s.ev.some(e => e.e === 'learn'));
  assert.deepEqual(turn(s, d), [1]); assert.equal(act(s, d, 0, [O.PICK, 0, 0]), false);
  act(s, d, 1, [O.SING, 0, 0]);
  const wrong = Talk.round(s).opts.indexOf('me'); act(s, d, 0, [O.PICK, wrong, 0]); assert.equal(act(s, d, 0, [O.PICK, wrong, 0]), false);
  act(s, d, 0, ai(s, d, 0));
  const say = w => act(s, d, 0, [O.WORD, Talk.round(s).pal.indexOf(w), 0]);
  say('bad'); act(s, d, 0, [O.UNDO, 0, 0]); say('good'); say('me'); assert.equal(s.i, 3, 'two words in either order');
  say('eat'); say('star'); assert.equal(s.i, 4);
  act(s, d, 0, [O.SEND, 0, 0]); assert.equal(s.miss, 3);
  act(s, d, 0, [O.ROTOR, 0, 1]); for (let i = 0; i < 3; i++) act(s, d, 0, [O.ROTOR, 1, 1]);
  assert.equal(Talk.rotorValue(s.rot), 9); act(s, d, 0, [O.SEND, 0, 0]); assert.equal(s.over, 1);
});

test('experiments: order, traps, findings and questions', () => {
  const d = PUZZLES.lure.stages[0], s = create(d), t = id => Lab.toolsOf(d).findIndex(x => x.id === id);
  act(s, d, 0, [1, t('f'), 0]); assert.equal(s.miss, 0, 'an early try is only a note here');
  act(s, d, 0, [1, t('m'), 0]); assert.equal(s.miss, 1);
  for (const id of ['l', 'h', 'f']) act(s, d, 0, [1, t(id), 0]);
  assert.equal(s.over, 1);
  const p = PUZZLES.probe.stages[1], q = create(p);
  for (let i = 0; i < 4; i++) act(q, p, 0, [1, i, 0]);
  assert.equal(q.seen.length, 4); assert.equal(Lab.asking(q, p), 0);
  act(q, p, 0, [2, q.asks[0].indexOf(1), 0]); assert.equal(q.miss, 1);
  act(q, p, 0, [2, q.asks[0].indexOf(0), 0]); assert.equal(q.over, 1);
});

test('calibration: coupled gauges and blind partners', () => {
  const d = PUZZLES.spinup.stages[1], s = create(d);
  assert.ok(Dial.solve(s, d)); act(s, d, 0, [Dial.OP.SET, 0, 8]); assert.equal(Dial.value(d, s.v, 0), 100);
  const b = { k: 'dial', blind: 1, split: 1, dials: [{ name: 'a', min: 0, max: 9, at: 0, role: 1 }], gauges: [{ name: 'g', mix: [1], see: 0 }], goals: [{ want: [2] }] };
  const t = create(b);
  assert.equal(ai(t, b, 1), null, 'the partner waits to be told');
  assert.equal(act(t, b, 0, [Dial.OP.TURN, 0, 1]), false);
  act(t, b, 0, [Dial.OP.CALL, 0, 1]); act(t, b, 1, ai(t, b, 1)); assert.equal(t.v[0], 1);
  finish(t, b); assert.equal(t.over, 1);
});

test('search: a computer seeker follows the guide\'s mark', () => {
  const d = { k: 'scan', guide: 1, kinds: { t: { name: 't', want: 1 }, x: { name: 'x', n: 3 } } };
  const s = create(d, { duo: 1, human: 1 });
  assert.equal(ai(s, d, 0), null);
  const wrong = s.ents.findIndex(e => e.k === 'x');
  act(s, d, 1, [Scan.OP.MARK, wrong, 0]);
  assert.deepEqual(ai(s, d, 0), [Scan.OP.TAKE, wrong, 0]);
  act(s, d, 0, ai(s, d, 0)); assert.equal(s.miss, 1); assert.ok(!s.ents[wrong].mark);
  const n = PUZZLES.needle.stages[0], m = create(n); assert.equal(skill(m, n, ai(m, n, 0)), 'tap');
});

test('expeditions: routes, tethers, loads and guides', () => {
  const d = PUZZLES.catch.stages[0], s = create(d), plan = Path.planOf(s, d), to = plan.path.at(-1);
  assert.deepEqual(Path.routeTo(s, d, to), plan.path);
  for (let i = 0; i < 3; i++) act(s, d, 0, ai(s, d, 0));
  const at = s.at; act(s, d, 0, [Path.OP.MOVE, 1, 0]); assert.equal(s.at, at, 'the tether holds');
  assert.deepEqual(ai(s, d, 0), [Path.OP.CLIP, 0, 0]);
  const g = { k: 'path', map: ['S.a', '#.G'], dark: 1, split: 1, items: { a: { name: 'a' } } }, t = create(g);
  act(t, g, 1, ai(t, g, 1)); assert.equal(t.call, 1);
  act(t, g, 0, [Path.OP.MOVE, 2, 0]); assert.equal(t.miss, 1);
  const c = { k: 'path', map: ['S.aa'], carry: 1, items: { a: { name: 'a' } } }, u = create(c);
  for (let i = 0; i < 3; i++) act(u, c, 0, [1, 1, 0]);
  assert.equal(u.hand.length, 1); assert.equal(u.took.length, 1);
  finish(u, c); assert.equal(u.over, 1);
});

test('piloting: inertia, braking and relayed burns', () => {
  const d = { k: 'fly', from: [10, 30], to: [[60, 30, 6]], slow: 2 }, s = create(d);
  act(s, d, 0, [1, 1, 0]); assert.deepEqual([s.x, s.vx], [12, 2]);
  act(s, d, 0, [1, 4, 0]); assert.equal(s.x, 14);
  act(s, d, 0, [1, 0, 0]); assert.equal(s.vx, 0);
  const r = { ...d, relay: 1, split: 1 }, t = create(r);
  assert.equal(act(t, r, 1, [1, 1, 0]), false);
  act(t, r, 0, [2, 1, 0]); act(t, r, 1, [1, 0, 0]); assert.equal(t.miss, 1);
  act(t, r, 1, [1, 1, 0]); assert.equal(t.vx, 2);
});

test('timing patterns and breeding', () => {
  const d = { k: 'beat', rounds: [{ pat: 'sl' }] }, s = create(d);
  act(s, d, 0, [1, 2, 1]); assert.equal(s.miss, 1);
  act(s, d, 0, [1, 1, 0]); assert.equal(Beat.expect(s, d), 1);
  act(s, d, 0, [1, 2, 1]); assert.equal(s.over, 1);
  const g = { k: 'grow', tanks: 4, gens: 6, split: 1 }, t = create(g);
  act(t, g, 0, [Grow.OP.DOSE, 0, 3]); const o = Grow.odds(t, 0);
  act(t, g, 1, [Grow.OP.TEND, 0, 0]); assert.equal(Grow.odds(t, 0), o + 20);
  act(t, g, 1, [Grow.OP.TEND, 1, 0]); assert.equal(act(t, g, 1, [Grow.OP.TEND, 2, 0]), false);
  for (let i = 0; i < 4; i++) act(t, g, 0, [Grow.OP.DOSE, i, 3]);
  for (let i = 0; i < 30 && !t.over; i++) { act(t, g, 0, [Grow.OP.RUN, 0, 0]); assert.ok(t.t.some(x => x.live)); for (let k = 0; k < 4; k++) { act(t, g, 0, [Grow.OP.SEED, k, 0]); act(t, g, 0, [Grow.OP.DOSE, k, 3]); } }
  assert.deepEqual([stars(0), stars(2), stars(9)], [3, 2, 1]);
});

test('saves are bounded and merge what was earned', () => {
  const a = blank(), b = blank();
  assert.ok(validSave(a)); assert.ok(!validSave({ ...a, ch: 99 })); assert.ok(!validSave({ ...a, x: 1 })); assert.ok(!validSave(null));
  assert.ok(validSave(clampSave({ ch: 1e9, best: -4 })));
  assert.ok(mark(a, 'words', 70)); assert.ok(!mark(a, 'words', 70)); mark(b, 'words', 3); mark(b, 'done', 29);
  a.ch = 5; b.ch = 9; b.best = 100;
  const m = merge(a, b); assert.ok(has(m, 'words', 70) && has(m, 'words', 3) && has(m, 'done', 29)); assert.equal(count(m, 'words'), 2); assert.equal(m.ch, 5); assert.equal(m.best, 100);
});

test('bookmarks and half-finished puzzles survive a reload', () => {
  const C = [{ beats: Array(20) }, { beats: Array(20) }], d = { ...blank(), ch: 1, beat: 4 }, m = markFor(d, 9);
  assert.equal(bookmark(d, m, C).beat, 9);
  assert.equal(bookmark({ ...d, beat: 5 }, m, C), null); assert.equal(bookmark(d, { ...m, beat: 50 }, C), null); assert.equal(bookmark(d, null, C), null);
  const P = PUZZLES.spinup, { log } = autoplay(P.stages[1], { seed: 78 });
  const f = { id: 'spinup', at: '7:3', i: 1, seed: 77, easy: false, log: log.slice(0, 1), miss: 2, fired: ['split'] };
  const k = kept(JSON.parse(JSON.stringify(f)), P, '7:3'); assert.equal(k.i, 1); assert.equal(k.log.length, 1); assert.equal(k.miss, 2);
  assert.equal(kept(f, P, '7:4'), null); assert.equal(kept(f, PUZZLES.seal), null);
  assert.equal(kept({ ...f, i: 9 }, P), null); assert.equal(kept({ ...f, log: [[0, 9, 0, 0]] }, P), null); assert.equal(kept({ ...f, log: 'x' }, P), null);
  const first = autoplay(P.stages[0], { seed: 77 }).log;
  assert.deepEqual([kept({ ...f, i: 0, log: first }, P).i, kept({ ...f, i: 0, log: first }, P).log.length], [1, 0]);
  assert.equal(Object.keys(ENGINES).length, 8);
});
