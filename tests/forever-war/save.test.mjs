import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS } from '../../games/forever-war/js/story/index.js';
import { Director } from '../../games/forever-war/js/director.js';
import { Bookmarks, whereabouts } from '../../games/forever-war/js/bookmark.js';
import { Bot } from '../../games/forever-war/js/bot.js';
import { blankInput } from '../../games/forever-war/js/sim.js';
import * as C from '../../games/forever-war/js/campaign.js';

const idx = id => CHAPTERS.findIndex(c => c.id === id);
const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
const copy = o => JSON.parse(JSON.stringify(o));

// A session that saves the way the game does.
function session(save, marks = new Bookmarks(store()), o = {}) {
  const S = { save, base: null, marks, heard: [] };
  const keep = () => { const m = S.d.bookmark(); if (m) marks.write(S.base, m); };
  S.d = new Director(CHAPTERS, save, {
    checkpoint: (ci, bi) => { save.ch = ci; save.beat = bi; S.base = { ...save }; },
    moved: keep, line: l => l && S.heard.push(l),
  }, { quick: true, god: true, speak: true, ...o });
  S.keep = keep;
  S.resume = () => { const T2 = session(copy(S.base), marks, o); return T2.d.start(T2.save.ch, T2.save.beat, marks.find(T2.save, CHAPTERS)).then(() => T2); };
  return S;
}
async function run(d, until, pick = 0) {
  let bot;
  for (let k = 0; k < 60 * 600 && d.state !== 'end'; k++) {
    if (until(d)) return;
    if (d.state === 'talk' || d.state === 'card') { await d.advance(pick); continue; }
    if (!['do', 'task', 'cmd', 'ride', 'transit'].includes(d.state)) { await null; continue; }
    let inp = blankInput();
    if (d.state === 'do') { if (bot?.ob !== d.sim.obj) { bot = new Bot(d.sim, { cheat: true }); bot.ob = d.sim.obj; } inp = bot.step(1 / 60); } else d.mode.auto(inp);
    d.step(1 / 60, inp);
  }
}

test('leaving mid-conversation resumes on the same line without repeating a choice', async () => {
  const S = session(C.fresh()); await S.d.start(idx('anniversary'));
  await run(S.d, d => d.line?.opts);
  await S.d.advance(1); await S.d.advance(0); await S.d.advance(0);
  const was = S.d.line.t, trust = S.save.trust;
  assert.equal(trust, 48); assert.equal(S.base.trust, 50, 'the synced save stays at the start of the beat');
  const R = await S.resume();
  assert.equal(R.d.line.t, was); assert.equal(R.save.trust, trust); assert.ok(C.hasFlag(R.save, 1));
  assert.equal(R.heard.length, 1, 'only the resumed line is shown');
});

test('work done inside an objective and the conversation it opened are kept', async () => {
  const S = session(C.fresh(), undefined, { quick: false }); await S.d.start(idx('skye'));
  await run(S.d, d => d.beat.t === 'free');
  const use = i => { const s = S.d.sim, it = s.items[i]; s.place({ x: it.x, z: it.z, yaw: 0 }); for (let k = 0; k < 200 && !it.done; k++) S.d.step(1 / 60, { ...blankInput(), use: true }); };
  use(1); use(0); assert.equal(S.d.state, 'talk');
  const R = await S.resume();
  assert.equal(R.d.state, 'talk'); assert.equal(R.d.line.w, 'Croupier');
  assert.equal(R.save.spent, 25); assert.equal(R.d.sim.obj.n, 2);
  assert.ok(Math.hypot(R.d.sim.p.x - S.d.sim.p.x, R.d.sim.p.z - S.d.sim.p.z) < 0.1);
  await R.d.advance(0); assert.equal(R.d.state, 'do');
});

test('a plotted course and the running tally survive a reload', async () => {
  const S = session(C.fresh()); await S.d.start(idx('heaven'));
  S.d.stats.kills = 7;
  await run(S.d, d => d.state === 'transit', 2); S.keep();
  const R = await S.resume();
  assert.equal(R.d.state, 'transit'); assert.equal(R.d.mode.choice, 0.5); assert.equal(R.d.stats.kills, 7);
});

test('a bookmark never applies to a different save', () => {
  const st = store(), a = new Bookmarks(st), save = { ...C.fresh(), ch: 3, beat: 5 };
  a.write(save, { id: CHAPTERS[3].id, bi: 5, trail: [] });
  assert.ok(new Bookmarks(st).find(save, CHAPTERS));
  assert.equal(new Bookmarks(st).find({ ...save, bond: 90 }, CHAPTERS), null);
  a.clear(); assert.equal(new Bookmarks(st).find(save, CHAPTERS), null);
  st.setItem('forever-war.mark-v1', '{broken'); assert.equal(new Bookmarks(st).find(save, CHAPTERS), null);
  assert.doesNotThrow(() => new Bookmarks(null).write(save, { id: 'x', bi: 0 }));
});

test('every beat of every chapter can be resumed and played on', async () => {
  for (let ci = 0; ci < CHAPTERS.length; ci++) {
    const B = CHAPTERS[ci].beats;
    for (let bi = 0; bi < B.length; bi++) {
      if (B[bi].k === 'fx') continue;
      assert.ok(whereabouts(CHAPTERS[ci], bi));
      const d = new Director(CHAPTERS, C.fresh(), {}, { quick: true, god: true });
      await d.start(ci, bi);
      assert.ok(['talk', 'card', 'do', 'task', 'cmd', 'ride', 'transit'].includes(d.state), `${CHAPTERS[ci].id} ${bi}: ${d.state}`);
      if (d.sim) assert.ok(Number.isFinite(d.sim.p.x) && Number.isFinite(d.sim.p.y));
      if (d.beat.meet || d.beat.calm) assert.ok(d.sim.ents.length > 0);
      if (d.beat.calm) assert.ok(d.sim.foes().length > 0, 'watchers are still there');
      if (bi % 5 === 0) { await run(d, q => q.bi > bi + 1); assert.ok(d.bi > bi); }
    }
  }
});
