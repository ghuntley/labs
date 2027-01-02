import test from 'node:test';
import assert from 'node:assert/strict';
import SOURCE from '../../games/foundation/core/book.js';
import { loadBook, SIM_KEYS } from '../../games/foundation/core/story.js';
import { Chronicle } from '../../games/foundation/core/chronicle.js';
import { writeJournal } from '../../games/foundation/core/journal.js';
import { PIECES } from '../../games/foundation/core/pieces.js';
import { makeTrial, CLAUSES, SYSTEMS, LOCK, GLINT, CLUES } from '../../games/foundation/core/trials.js';
import { T, FEEL } from '../../games/foundation/core/tuning.js';
import { BY_ID } from '../../games/foundation/core/galaxy.js';

const book = loadBook(SOURCE), ids = Object.keys(PIECES);
const where = id => { for (const c of book.chapters) for (const [b, x] of c.beats.entries()) if (x.task?.kind === 'play' && x.task.args[0] === id) return [c.i, b]; };
const play = (t, fps = 60, max = 120) => { let s = 0; while (!t.won && s < max) { t.auto(); t.update(1 / fps); s += 1 / fps; } return s; };
const run = (t, sec, fps = 60) => { for (let i = 0; i < Math.round(sec * fps); i++) t.update(1 / fps); };
const types = t => t.events.splice(0).map(e => e.type);

test('every set piece has its place in the Chronicle, in every part', () => {
  const parts = new Set();
  for (const id of ids) {
    const P = PIECES[id], at = where(id); assert.ok(at, id); parts.add(book.chapters[at[0]].part);
    assert.ok(P.title && P.go && P.done && ['map', 'trial'].includes(P.view), id);
    for (const k in P.fx) assert.ok(['a', 'b', 'c', ...SIM_KEYS].includes(k), id);
    for (const s of P.at || []) assert.ok(Number.isInteger(BY_ID[s]), s);
    if (P.view === 'map') assert.ok(P.at.length > 1);
  }
  assert.equal(parts.size, 5);
});

test('every set piece can be won cleanly, at any frame rate', () => {
  for (const id of ids) {
    const times = [30, 60, 144].map(fps => { const t = makeTrial(id), s = play(t, fps); assert.ok(t.won, id); assert.equal(t.misses, 0, id); assert.equal(t.progress, 1, id); assert.equal(types(t).filter(e => e === 'won').length, 1); return s; });
    if (times[1] > 2) assert.ok(Math.max(...times) - Math.min(...times) < 0.5, `${id}: ${times}`);
    assert.ok(times[1] < 60, `${id} drags on`);
    const t = makeTrial(id, { assist: true }); play(t); assert.ok(t.won, id);
  }
});

test('timed pieces wait for the player, and nothing moves once won', () => {
  for (const id of ['plan', 'balance', 'gold', 'embargo']) {
    const t = makeTrial(id); run(t, 5); assert.equal(t.t, 0, id); assert.equal(t.live, false);
    t.act('begin'); run(t, 1); assert.ok(Math.abs(t.t - 1) < 1e-6);
  }
  for (const id of ids) { const t = makeTrial(id); play(t); const s = t.t; assert.equal(t.act('begin'), false); run(t, 1); assert.equal(t.t, s); }
});

test('slips ease what follows, within limits, and help costs the highest mark', () => {
  const t = makeTrial('gold'); assert.equal(t.ease, 1);
  t.slip('x'); assert.ok(t.ease > 1);
  for (let i = 0; i < 50; i++) t.slip('x');
  assert.equal(t.ease, T.trialEaseMaxScale);
  FEEL.trialEase = false; assert.equal(t.ease, 1); FEEL.trialEase = true;
  const h = makeTrial('plan'); h.hint(); assert.ok(h.assist && h.misses > T.trialCleanSlips);
  const f = makeTrial('logic'); f.hint(true); assert.equal(f.misses, 0); assert.ok(f.mark >= 0);
  assert.equal(makeTrial('plan', { misses: 3 }).misses, 3);
});

test('plan: a missed passage is played again', () => {
  const t = makeTrial('plan'); t.act('aim', 0.95); run(t, T.planGateSec + 0.1);
  assert.equal(t.misses, 1); assert.equal(t.g, 0); assert.ok(t.back > 0); assert.match(t.note, /below/);
  run(t, T.planRewindSec / 2); assert.ok(t.x < t.gate.x);
  t.act('aim', t.gate.y); run(t, T.planRewindSec + 0.2); assert.equal(t.g, 1); assert.ok(t.years < 30000);
  t.act('steer', 1); const y = t.to; run(t, 0.1); assert.ok(t.to > y);
});

test('logic: empty clauses go, binding ones stay', () => {
  const t = makeTrial('logic'), real = CLAUSES.findIndex(c => c[1]), empty = CLAUSES.findIndex(c => !c[1]);
  t.act('strike', real); assert.equal(t.cut[real], 2); assert.equal(t.misses, 1);
  assert.equal(t.act('strike', real), false); assert.equal(t.act('strike', 99), false);
  t.act('strike', empty); assert.equal(t.struck, 1);
  assert.ok(!t.stuck); run(t, T.trialHintAfterSec + 1); assert.ok(t.stuck);
  t.hint(); assert.ok(!CLAUSES[t.mark][1] && !t.cut[t.mark]);
  play(t); assert.ok(t.cut.every((c, i) => c === (CLAUSES[i][1] ? 2 : 1)));
});

test('balance: rivals check an advance, one court at a time', () => {
  const t = makeTrial('balance');
  t.act('rouse', 0); assert.equal(t.misses, 1);
  t.act('rouse', 1); assert.equal(t.checks, 1); assert.equal(t.threats.length, 0);
  assert.equal(t.act('rouse', 2), false); assert.equal(t.misses, 1);
  run(t, T.balanceLullSec + 0.05);
  assert.equal(t.threats.length, 1); assert.ok(![0, 1].includes(t.threats[0]));
  assert.equal(t.act('rouse', 1), false);
  types(t); run(t, 20); const seen = types(t);
  assert.ok(seen.indexOf('warn') >= 0 && seen.indexOf('warn') < seen.indexOf('miss'));
  while (t.checks < T.balanceCheckCount / 2) { t.auto(); run(t, 0.1); }
  run(t, T.balanceLullSec + 0.05); assert.equal(t.threats.length, 2);
});

test('curse: the lock holds inside its window, with a little grace after', () => {
  const at = off => { const t = makeTrial('curse'); run(t, T.curseLeadSec + 0.02); t.p = LOCK + off / t.sweep; t.act('lock'); return t; };
  const w = T.curseWindowSec, g = T.curseGraceSec;
  assert.equal(at(-w + 0.01).i, 1); assert.equal(at(-w - 0.01).misses, 1); assert.match(at(-w - 0.01).note, /soon/);
  assert.equal(at(w + g - 0.01).i, 1); assert.equal(at(w + g + 0.01).misses, 1); assert.match(at(w + g + 0.01).note, /late/);
  FEEL.trialGrace = false; assert.equal(at(w + g / 2).i, 0); FEEL.trialGrace = true;
  const t = makeTrial('curse'); assert.equal(t.act('lock'), false); assert.equal(t.misses, 0);
  const u = at(0); assert.equal(u.act('lock'), false); assert.equal(u.misses, 0); assert.ok(u.power < 1);
  run(u, T.curseRestSec + 0.05); assert.ok(u.events.some(e => e.type === 'say' && e.k === 's1'));
  play(u); assert.equal(u.i, SYSTEMS.length); assert.ok(u.power < 0.1);
});

test('gold: the band fills the work and too much power cuts it', () => {
  const t = makeTrial('gold'); t.act('feed', true); run(t, 0.5); assert.ok(t.v > 0.2);
  t.act('feed', false); const v = t.v; run(t, 1); assert.ok(t.v < v);
  t.act('feed', true); run(t, 5); assert.ok(t.misses >= 1); assert.ok(types(t).includes('warn'));
  const u = makeTrial('gold'); u.begin(); run(u, 10); assert.equal(u.fill, 0); assert.equal(u.misses, 0);
});

test('record: find the moment, then the hand', () => {
  const t = makeTrial('record');
  t.act('scrub', GLINT - t.window - 0.005); t.act('take'); assert.equal(t.phase, 0); assert.equal(t.misses, 1);
  t.act('scrub', GLINT + 0.01); run(t, 0.05); assert.ok(types(t).includes('chime')); assert.ok(t.glint > 0.5);
  t.act('take'); assert.equal(t.phase, 1); assert.equal(t.pos, GLINT);
  const gun = CLUES.find(c => c.id === 'gun'); t.act('lens', [gun.x, gun.y]); t.act('take'); assert.ok(t.seen.has('gun')); assert.equal(t.misses, 2);
  t.act('lens', [0.02, 0.98]); t.act('take'); assert.equal(t.misses, 3);
  t.act('pan', [1, 0]); run(t, 0.2); assert.ok(t.lx > 0.02); t.act('pan', [0, 0]);
  t.place({ hand: [0.5, 0.5], lamp: [-0.2, 0.3], gun: [0.2, 0.6] }, 1); assert.deepEqual(t.clues.map(c => c.id), ['hand', 'gun']);
  t.act('lens', [0.5 + t.reach * 0.9, 0.5]); t.act('take'); assert.ok(t.won);
});

test('embargo: smugglers, markets and the demand for war', () => {
  const t = makeTrial('embargo'); t.begin(); run(t, 2);
  assert.equal(t.ships.length, 1); t.act('recall', t.ships[0].n); assert.equal(t.recalled, 1);
  assert.equal(t.act('recall'), false);
  const r = t.resolve; t.act('aid'); assert.ok(t.resolve > r); assert.equal(t.act('aid'), false);
  assert.equal(t.act('hold'), false);
  run(t, T.embargoYearSec * 0.6); assert.ok(t.demand > 0);
  const y = t.years; t.act('attack'); assert.ok(t.years < y); assert.equal(t.demand, 0);
  const idle = makeTrial('embargo'); idle.begin(); run(idle, 60); assert.ok(!idle.won && idle.misses > 3 && idle.years >= 0 && idle.resolve >= 0);
  play(idle, 60, 200); assert.ok(idle.won, 'a neglected embargo can still be recovered');
});

test('the Chronicle grades set pieces and keeps them in order', () => {
  const [ch, b] = where('curse'), c = new Chronicle(book).start(ch, b);
  assert.equal(c.due.piece, 'curse'); assert.equal(c.scene.power, undefined);
  const m = c.run.m[1]; assert.equal(c.win(), 'done'); assert.equal(c.task.q, 2); assert.equal(c.run.m[1], m + PIECES.curse.fx.b);
  assert.equal(c.scene.power, PIECES.curse.after.power); assert.equal(c.win(), '');
  for (const [n, q] of [[T.trialCleanSlips, 2], [T.trialCleanSlips + 1, 1], [T.trialFairSlips + 1, 0]]) {
    const d = new Chronicle(book).start(ch, b); for (let i = 0; i < n; i++) d.slip(); d.win(); assert.equal(d.task.q, q);
  }
  const e = new Chronicle(book).start(...where('balance'));
  assert.equal(e.due, null); assert.equal(e.win(), ''); e.slip(); assert.equal(e.task.misses, 0);
  assert.ok(e.choose(0)); assert.equal(e.due.piece, 'balance'); assert.equal(e.next(), '');
  e.skip(); assert.ok(e.ready);
});

test('journals saved before the set pieces still read', () => {
  const [ch, b] = where('plan'), part = book.chapters[ch].part;
  const c = new Chronicle(book); assert.ok(c.resume(part, writeJournal([{ ch, from: b, pages: [{ pick: 0, task: -2, seen: 0 }], over: true }])));
  assert.ok(c.chosen && c.task.done && c.over);
  const [ch2, b2] = where('curse');
  const d = new Chronicle(book); assert.ok(d.resume(book.chapters[ch2].part, writeJournal([{ ch: ch2, from: b2, pages: [{ pick: 1, task: -2, seen: 1 }, { pick: -1, task: -2, seen: 0 }], over: false }])));
  assert.equal(d.b, b2 + 1);
  const [ch3, b3] = where('logic');
  const f = new Chronicle(book); assert.ok(f.resume(book.chapters[ch3].part, writeJournal([{ ch: ch3, from: b3, pages: [{ pick: 0, task: -2, seen: 0 }], over: false }])));
  assert.equal(f.due.piece, 'logic');
});
