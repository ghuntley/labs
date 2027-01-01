import test from 'node:test';
import assert from 'node:assert/strict';
import { T } from '../../games/music-tycoon/js/tuning.js';
import * as D from '../../games/music-tycoon/js/data.js';
import { EVENTS, CRITICS, RIVALS, GIGS, NEWS, rankFor } from '../../games/music-tycoon/js/content.js';
import { Game, END_TICK, bestSliders, comboFit, stageMatch, formatStrength, eraOf, yearOf } from '../../games/music-tycoon/js/sim.js';
import { autoplay, botStep } from '../../games/music-tycoon/js/bot.js';
import { encode, decode, validSave, EMPTY } from '../../games/music-tycoon/js/save.js';

const run = (g, n) => { for (let i = 0; i < n; i++) { if (g.s.pending) { if (g.s.pending.kind === 'event') g.choose(EVENTS[g.s.pending.i].opts.length - 1); else if (g.s.pending.kind === 'debt') g.rescue(); else g.dismiss(); } g.pulse(); } };
const until = (g, f, max = 2000) => { for (let i = 0; i < max && !f(); i++) run(g, 1); assert.ok(f(), 'condition never reached'); };
const make = (g, o = {}) => { const r = g.startRelease({ g: 1, t: 0, f: 0, sl: bestSliders(o.g ?? 1), seed: 5, ...o }); assert.ok(r.ok, r.why); until(g, () => !g.s.job); return g.s.songs.at(-1); };
const rich = (tier = 1, year = 1980) => { const g = new Game({ seed: 3 }); g.s.tick = (year - 1966) * 6; g.s.tier = tier; g.s.cash = 5e7; g.s.fans = 1e6; g.s.muse = 5000; g.s.eventAt = 1e4; return g; };
const learn = (g, ...ids) => { for (const id of ids) g.s.tech.push(D.researchIndex(id)); };

test('content tables are complete and consistent', () => {
  for (const t of D.THEMES) { assert.equal(t.fit.length, D.GENRES.length, t.name); assert.equal(t.titles.length, D.TITLE_COUNT); assert.ok(t.fit.every(v => v >= 0 && v <= 4)); assert.ok(D.MOODS[t.mood]); }
  D.GENRES.forEach((g, i) => {
    assert.equal(g.focus.length, 9); assert.equal(g.taste.length, D.ERAS.length);
    assert.ok(D.THEMES.filter(t => t.fit[i] === 4).length >= 4, g.name + ' has perfect themes');
  });
  for (const g of D.START_GENRES) assert.ok(D.START_THEMES.some(t => comboFit(g, t) >= 3), 'every starter genre has a good starter theme');
  for (const t of D.THEMES) assert.ok(Math.max(...t.fit) >= 3, t.name);
  assert.equal(new Set(D.RESEARCH.map(r => r.id)).size, D.RESEARCH.length);
  for (const r of D.RESEARCH) { if (r.req) assert.ok(D.researchIndex(r.req) >= 0); if (r.kind === 'gear') assert.ok(r.fx && D.AREAS[r.area]); }
  assert.equal(CRITICS.length, 6); assert.equal(RIVALS.length, 6); assert.equal(GIGS.length, 4);
  assert.ok(NEWS.every((n, i) => !i || n[0] >= NEWS[i - 1][0]));
  for (let y = 1966; y < 2100; y++) assert.ok(D.FORMATS.some((f, i) => i !== D.OWN_FORMAT && !f.fee && formatStrength(i, y) > 0), 'a free format exists in ' + y);
  assert.equal(D.FORMATS[D.OWN_FORMAT].id, 'own');
});

test('a release moves through three stages, gets four reviews and sells', () => {
  const g = new Game({ seed: 1, manual: true });
  const cash = g.s.cash;
  assert.ok(g.startRelease({ g: 0, t: 3, f: 0 }).ok);
  assert.ok(g.s.cash < cash);
  assert.equal(g.startRelease({ g: 0, t: 3, f: 0 }).ok, false);
  for (let st = 0; st < 3; st++) {
    assert.equal(g.s.job.stage, st); assert.ok(g.s.job.wait);
    run(g, 5); assert.equal(g.s.job.p, 0, 'waits for the player');
    assert.equal(g.release().ok, false);
    g.setSlider(st * 3, 99); assert.equal(g.s.job.sl[st * 3], 10);
    assert.ok(g.confirmStage().ok);
    until(g, () => g.s.job.stage > st);
  }
  until(g, () => g.s.job.ready);
  assert.ok(g.s.job.soul > 0 && g.s.job.craft > 0);
  g.release();
  const e = g.events.find(e => e.type === 'release');
  assert.equal(e.reviews.length, 4);
  assert.equal(new Set(e.reviews.map(r => r.quip)).size, 4);
  assert.ok(e.reviews.every(r => r.v >= 1 && r.v <= 10));
  assert.ok(g.knowsFit(0, 3)); assert.equal(e.learned.areas.length, 1);
  const sold = e.song.sold; run(g, 8 * 12);
  assert.ok(e.song.sold > sold); assert.equal(e.song.live, 0); assert.ok(g.s.fans > T.startFans);
});

test('good combos and fitting focus outscore bad ones', () => {
  const score = o => { let sum = 0; for (let seed = 1; seed <= 6; seed++) { const g = new Game({ seed }); g.s.stats.releases = 1; g.s.themes.push(14, 23); sum += make(g, { seed, ...o }).score; } return sum / 6; };
  const good = score({ g: 1, t: 0 }), badFit = score({ g: 0, t: 23 }), badFocus = score({ g: 1, t: 0, sl: bestSliders(1).map(v => 11 - v) });
  assert.ok(good > badFit + 15, `${good} vs ${badFit}`);
  assert.ok(good > badFocus + 15, `${good} vs ${badFocus}`);
  for (let i = 0; i < D.GENRES.length; i++) for (let k = 0; k < 3; k++) assert.ok(stageMatch(bestSliders(i), D.GENRES[i].focus, k) > 0.9);
});

test('repeating a combo is penalised and flubs hurt', () => {
  const g = new Game({ seed: 2 }); make(g);
  g.startRelease({ g: 1, t: 0, f: 0, sl: bestSliders(1) });
  const j = g.s.job; j.soul = 20; j.craft = 15;
  const a = g.evaluate(j); assert.equal(a.rep, T.repeatPenalty);
  j.flub = 6; assert.ok(g.evaluate(j).score < a.score);
});

test('the simulation is deterministic and frame-rate independent', () => {
  const play = fps => { const g = new Game({ seed: 9 }); g.startRelease({ g: 1, t: 4, f: 0, seed: 3 }); for (let i = 0; i < fps * 40; i++) { if (g.s.pending) g.s.pending = null; g.advance(1 / fps + 1e-9); } return g; };
  const a = play(30), b = play(60), c = play(144);
  assert.equal(a.s.tick, b.s.tick); assert.equal(b.s.tick, c.s.tick);
  assert.equal(a.s.cash, c.s.cash); assert.deepEqual(a.s.songs[0], c.s.songs[0]);
});

test('sparks: caught inside the grace window, lost after it, and they fill Flow', () => {
  const g = new Game({ seed: 4 });
  assert.equal(g.startFlow().ok, false);
  g.startRelease({ g: 1, t: 0, f: 0 });
  const spawn = () => { g.sparkClock = 0; g.feel(0.001); return g.sparks.at(-1); };
  let sp = spawn(); const before = g.s.job.soul;
  g.sparkClock = 99; g.feel(T.sparkLifeSec + T.sparkGraceMs / 2000);
  assert.ok(g.catchSpark(sp.id).ok, 'late tap inside grace counts');
  assert.ok(g.s.job.soul > before); assert.equal(g.catchSpark(sp.id).ok, false, 'no double catch');
  sp = spawn(); g.sparkClock = 99; g.feel(T.sparkLifeSec + T.sparkGraceMs / 1000 + 0.01);
  assert.equal(g.catchSpark(sp.id).ok, false); assert.equal(g.streak, 0);
  while (g.flow < 100) g.catchSpark(spawn().id);
  assert.ok(g.startFlow().ok); assert.equal(g.startFlow().ok, false);
  g.sparkClock = 99; g.feel(T.flowSec - T.flowWarnSec + 0.01);
  assert.ok(g.events.some(e => e.type === 'flowEnding'));
  g.feel(T.flowWarnSec); assert.equal(g.flowLeft, 0);
  g.autoSparks = true; const n = g.s.job.sparks; spawn(); assert.equal(g.s.job.sparks, n + 1); assert.equal(g.sparks.length, 0);
});

test('research runs alongside production and unlocks things', () => {
  const g = new Game({ seed: 5 });
  assert.equal(g.research('tech', D.researchIndex('daw')).ok, false);
  g.startRelease({ g: 1, t: 0, f: 0 });
  assert.ok(g.research('tech', 0).ok);
  assert.equal(g.research('theme', 0).ok, false);
  until(g, () => !g.s.lab); assert.ok(g.has('report'));
  g.s.muse = 100; assert.ok(g.research('theme', 0).ok); until(g, () => !g.s.lab);
  assert.equal(g.s.themes.length, D.START_THEMES.length + 1);
  g.s.muse = 0; assert.equal(g.research('genre', 4).ok, false);
});

test('moving, hiring, training and firing', () => {
  const g = new Game({ seed: 6 });
  assert.equal(g.move().ok, false); assert.equal(g.search().ok, false);
  g.s.cash = 100000; g.s.fans = 5000;
  assert.ok(g.move().ok); assert.equal(g.s.tier, 1);
  assert.ok(g.search(1).ok); assert.equal(g.s.cands.length, 3);
  assert.ok(g.hire(0).ok); assert.equal(g.s.crew.length, 2);
  assert.equal(g.fire(0).ok, false);
  assert.equal(g.train(1, 0).ok, false);
  learn(g, 'training'); const v = g.s.crew[1].st[0];
  assert.ok(g.train(1, 0).ok); assert.equal(g.working.length, 1);
  run(g, 8 * T.trainTicks + 1); assert.equal(g.s.crew[1].st[0], v + T.trainGain);
  assert.ok(g.fire(1).ok); assert.equal(g.s.crew.length, 1);
});

test('bigger releases, fusions, sequels, deals, tours and promo', () => {
  const g = rich(2, 1990);
  assert.equal(g.startRelease({ g: 1, t: 0, f: 3, size: 1 }).ok, false);
  learn(g, 'ep', 'album', 'fusion', 'sequel', 'tour', 'promo', 'target', 'deals');
  assert.equal(g.sizeOk(1).ok, false, 'needs crew');
  g.search(0); g.hire(0);
  const x = make(g, { f: 4, size: 1, g2: 0, aud: 1 });
  assert.equal(x.g2, 0); assert.ok(g.s.licences.includes(4)); assert.equal(g.licence(4), 0);
  x.score = 90; run(g, 80);
  assert.ok(g.sequelable().includes(x));
  g.makeOffer(); g.s.offer.g = 1; g.s.offer.min = 10; const c = g.s.cash;
  assert.ok(g.acceptDeal().ok); assert.ok(g.s.cash > c);
  const y = make(g, { f: 4, seq: x.id }); assert.equal(y.isSeq, 1); assert.equal(g.s.deal, null);
  assert.ok(g.promo(0).ok); assert.ok(g.s.hype >= 25); assert.equal(g.promo(2).ok, false);
  assert.ok(g.startTour().ok); until(g, () => !g.s.job); assert.equal(g.s.stats.tours, 1);
  assert.equal(g.startTour().ok, false, 'tours have a cooldown');
});

test('every event choice applies cleanly', () => {
  EVENTS.forEach((e, i) => e.opts.forEach((o, k) => {
    for (const seed of [1, 2, 3]) {
      const g = rich(1); g.s.rng = seed * 7919; g.s.pending = { kind: 'event', i };
      const r = g.choose(k); assert.ok(r.ok); assert.ok(r.text, e.id);
      assert.ok(Number.isFinite(g.s.cash) && g.s.fans >= 0);
    }
  }));
  for (const e of EVENTS) assert.ok(e.opts.some(o => !(o.fx.cash < 0)), e.id + ' has a free way out');
});

test('gigs pay, debt is rescued, and the career ends in 2026', () => {
  const g = new Game({ seed: 8 }); const c = g.s.cash;
  g.startGig(0); until(g, () => !g.s.job); assert.ok(g.s.cash > c);
  g.s.cash = -1e6; g.s.pending = null; for (let i = 0; i < 9; i++) g.pulse();
  assert.equal(g.s.pending.kind, 'debt'); assert.ok(g.rescue().ok); assert.ok(g.s.cash > 0);
  g.s.tick = END_TICK - 1; for (let i = 0; i < 9; i++) g.pulse();
  assert.ok(g.over && g.s.complete); assert.equal(yearOf(g.s.tick), 2026); assert.equal(eraOf(g.s.tick), 5);
  assert.ok(g.keepPlaying().ok); run(g, 20); assert.ok(!g.over);
});

test('a sensible player can climb from the bedroom to the grand studio', () => {
  for (const seed of [11, 12]) {
    const g = autoplay(new Game({ seed }), END_TICK + 1, 0.5);
    assert.ok(g.over); assert.ok(g.s.tier >= 2, 'tier ' + g.s.tier);
    const avg = g.s.stats.scoreSum / g.s.stats.releases / 10;
    assert.ok(avg > 6 && avg < 9, 'average ' + avg);
    assert.ok(g.s.stats.releases > 25);
    assert.notEqual(rankFor(g.legacy), 'Bedroom hopeful');
  }
});

test('careers survive a save round trip at any moment and stay under 3 KiB', () => {
  const g = new Game({ seed: 21 });
  let worst = 0;
  for (let i = 0; i < 400 && !g.over; i++) {
    for (let k = 0; k < 7; k++) { botStep(g, 1); g.feel(0.4); g.pulse(); }
    g.events.length = 0;
    const doc = { best: 5, careers: 1, run: encode(g.s) };
    worst = Math.max(worst, JSON.stringify(doc).length);
    assert.ok(validSave(doc), 'valid at tick ' + g.s.tick);
    const s = decode(doc.run);
    assert.equal(encode(s), doc.run);
    assert.equal(s.cash, g.s.cash); assert.equal(s.crew.length, g.s.crew.length);
    if (i % 40 === 0) { const h = new Game({ state: s }); autoplay(h, 12); assert.ok(h.s.tick > g.s.tick); }
  }
  assert.ok(worst < 3000, 'worst ' + worst);
});

test('the save validator rejects junk', () => {
  const good = encode(new Game({ seed: 1 }).s);
  assert.ok(validSave(EMPTY)); assert.ok(validSave({ ...EMPTY, run: good }));
  for (const bad of [null, [], 'x', {}, { ...EMPTY, extra: 1 }, { ...EMPTY, best: -1 }, { ...EMPTY, best: 1.5 }, { ...EMPTY, careers: '1' }, { ...EMPTY, run: 5 },
    { ...EMPTY, run: good + 'A' }, { ...EMPTY, run: good.slice(0, -3) }, { ...EMPTY, run: '<script>' }, { ...EMPTY, run: 'A'.repeat(5000) }, { ...EMPTY, run: '_'.repeat(50) }])
    assert.equal(validSave(bad), false, JSON.stringify(bad)?.slice(0, 60));
});
