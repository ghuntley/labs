import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../games/the-hangover/js/core/save.js';
import { Game, tick } from '../../games/the-hangover/js/core/game.js';
import { autoplay, makeHost } from '../../games/the-hangover/js/core/autoplay.js';
import { loadChapter } from '../../games/the-hangover/js/core/registry.js';
import { CHAPTERS } from '../../games/the-hangover/js/core/chapters.js';
import { TUNE } from '../../games/the-hangover/js/core/tuning.js';
import { lines } from '../../games/the-hangover/js/core/lines.js';
import { clean, rebind, rebindPad, DEFAULTS } from '../../games/the-hangover/js/ui/prefs.js';
import { CLIPS } from '../../games/the-hangover/js/core/catalog.js';
import { KEYS, PAD } from '../../games/the-hangover/js/core/input.js';
import { stamped } from './stamp.mjs';

const L = lines(`
# hi
stu (panicked 3, too fast) {gasp >phil}: Where is my tooth?
=x melissa (annoyed) {~phone as="Mel"}: Call me.
`);
async function game(run, o = {}, extra = {}) {
  const g = new Game(makeHost(o.host), { quiet: true, ...o });
  await g.start({ id: 'wake-up', lines: L, clues: [{ id: 'k', title: 'K', scene: 0 }], scenes: [{ id: 'one', title: 'One', place: 'yard', run: async g => { g.pack(['phil', 'stu'], 'start'); await run(g); } }, { id: 'two', title: 'Two', place: 'yard', run: async g => { g.lead('phil', 'start'); await g.until(() => false); } }], ...extra }, o.scene || 0);
  return g;
}
const forever = g => g.until(() => false);

test('every clip has a length and strikes land inside it', () => {
  for (const [id, c] of Object.entries(CLIPS)) { assert.ok(c.sec > 0, id); if (c.hit !== null) assert.ok(c.hit > 0 && c.hit < c.sec, id); }
  assert.equal(CLIPS.punch.hit, 0.25);
});

test('lines parse direction and extras', () => {
  assert.deepEqual(L['hi.1'], { who: 'stu', text: 'Where is my tooth?', mood: 'panicked', power: 3, dir: 'too fast', gesture: 'gasp', to: 'phil' });
  assert.equal(L['hi.x'].phone, true); assert.equal(L['hi.x'].name, 'Mel'); assert.equal(L['hi.x'].power, 2);
});

test('walking, switching and using', async () => {
  let used = false;
  const g = await game(async g => { await g.use(null, 'Go'); used = true; await forever(g); });
  const z = g.me.pos[2]; g.input.y = 1; await g.run(60);
  assert.ok(Math.abs(g.me.pos[2] - z) > 2); assert.ok(g.me.speed <= TUNE.jogMps + 1e-6);
  g.input.held.run = true; await g.run(30); assert.ok(g.me.speed > TUNE.jogMps);
  g.input.clear(); await g.run(20); assert.equal(g.me.speed, 0);
  g.input.tap('swap'); await g.run(1); assert.equal(g.me.who, 'stu');
  g.input.tap('swap'); await g.run(1); assert.equal(g.me.who, 'stu', 'switching has a cooldown');
  g.input.tap('use'); await g.run(2); assert.ok(used);
});

test('an early press is remembered briefly', async () => {
  for (const [wait, want] of [[0.05, true], [0.6, false]]) {
    let used = false;
    const g = await game(async g => { await g.wait(0.5); await g.use(null, 'Go'); used = true; await forever(g); });
    await g.run(Math.round((0.5 - wait) * 60) > 0 ? Math.round((0.5 - wait) * 60) : 1);
    g.input.tap('use'); await g.run(60);
    assert.equal(used, want);
  }
});

test('dialogue follows recorded length and can be skipped', async () => {
  let after = 0;
  const g = await game(async g => { await g.cut(() => g.talk('hi')); after++; await forever(g); }, { host: { voice: () => 2 } });
  await g.run(2); assert.equal(g.line.id, 'hi.1'); assert.equal(g.line.sec, 2); assert.equal(g.find('stu').line, g.line);
  g.input.tap('use'); await g.run(2); assert.equal(g.line.id, 'hi.1', 'too soon to skip');
  await g.run(30); g.input.tap('use'); await g.run(3); assert.equal(g.line.id, 'hi.x'); assert.equal(g.line.body, null);
  g.skip(); await g.run(3); assert.equal(after, 1); assert.ok(!g.cine);
});

test('slowed play keeps speech at its own pace', async () => {
  const g = await game(async g => { await g.say('hi.1'); }, { rate: 0.5, host: { voice: () => 5 } });
  await g.run(30); assert.ok(Math.abs(g.line.t - 1) < 0.05);
});

test('failing and retrying restores the checkpoint', async () => {
  let n = 0;
  const g = await game(async g => { n++; g.memo.n = (g.memo.n || 0) + 1; g.points(100); if (n === 1) await g.fail('Nope'); await forever(g); });
  await g.run(2); assert.equal(g.state, 'failed'); assert.equal(g.why, 'Nope');
  g.retry(); await g.run(2); assert.equal(g.state, 'play'); assert.equal(g.memo.n, 1); assert.equal(g.stats.score, 100); assert.equal(g.stats.fails, 1);
  g.skipScene(); await g.run(2); assert.equal(g.index, 1);
});

test('timed prompts, knacks and photos', async () => {
  let r;
  const g = await game(async g => { g.photo('p', g.me.at(0, 0, 0)); r = await g.react({ sec: 2 }); await g.pick({ s: { at: 'c', hidden: true } }); }, {}, { photos: [{ id: 'p', title: 'P' }] });
  await g.run(Math.round(2 * 0.65 * 60)); g.input.tap('use'); await g.run(3);
  assert.equal(r, 'perfect'); assert.ok(g.photos.has('wake-up/p'));
  assert.equal(g.ui.pins.length, 0); g.input.tap('clue'); await g.run(2); assert.equal(g.ui.pins.length, 1);
  await g.run(Math.ceil(TUNE.knackPulseSec * 60) + 5); assert.equal(g.ui.pins.length, 0);
});

test('cars drive along paths and the baby rides safely', async () => {
  const g = await game(forever);
  const car = g.car('car', 'classic', [0, 0, 0, 0]); 
  let done = false; car.driveAlong([[0, 0, 10]], { sec: 1 }).then(() => { done = true; }); await g.run(70);
  assert.ok(done); assert.ok(Math.abs(car.pos[2] - 10) < 0.01);
  car.seat(g.me, 0); const off = g.every(() => { car.pos[2] += 1; }); await g.run(3); off();
  assert.ok(Math.abs(g.me.pos[2] - car.at(...g.me.ride.off)[2]) < 1e-9, 'riders keep up with a car moved by a job'); car.unseat(g.me);
  const c2 = g.car('c', 'classic', [0, 0, 0]); c2.place('c'); assert.equal(c2.pos[2], -8, 'a thing sent to its own name goes to the mark');
  const baby = g.add('baby', 'a'); baby.carriedBy(g.me); assert.equal(g.me.marks.carrier, 1);
  baby.carriedBy(null, 'a'); car.seat(baby, 3); assert.ok(g.things.has('carseat:baby'));
});

test('saved progress', () => {
  let d = S.blank(); assert.ok(S.validSave(d));
  d = S.markAt(d, 3, 2); assert.equal(d.at, 3); assert.equal(d.scene, 2);
  d = S.finish(d, 3, { score: 1500, helped: 2 }); assert.ok(S.isDone(d, 3)); assert.equal(d.at, 4); assert.equal(d.scene, 0); assert.equal(d.best[3], 1500);
  d = S.finish(d, 3, { score: 900 }); assert.equal(d.best[3], 1500); assert.equal(d.total, 2400);
  d = S.addPhoto(S.addPhoto(d, 5, 1), 5, 9); assert.equal(S.countPhotos(d), 1);
  assert.deepEqual(S.photosOf(d, 5, { id: 'c', photos: [{ id: 'a' }, { id: 'b' }] }), ['c/b']);
  d = S.finishSide(S.finish(d, CHAPTERS.length - 1, { score: 1e9 }), 1e9); assert.ok(S.validSave(d)); assert.equal(d.at, CHAPTERS.length - 1);
  assert.match(S.describe(d), /2\/23/); assert.equal(S.rank({ score: 3000, fails: 0 }), 'High Roller'); assert.equal(S.rank({ score: 0, fails: 0 }), 'Tourist');
});

test('a bookmark resumes with choices and score', async () => {
  const g = await game(async g => { g.memo.lied = true; g.carry.ring = 1; g.points(300); g.clue('k'); });
  await g.run(3); assert.equal(g.index, 1); g.goal('Find Doug');
  const d = S.markAt(S.blank(), 6, 1), b = JSON.parse(JSON.stringify(S.bookmark(6, 1, g))), m = S.resume(d, b);
  assert.deepEqual(m.memo, { lied: true }); assert.deepEqual(m.carry, { ring: 1 }); assert.equal(m.stats.score, 400); assert.equal(m.goal, 'Find Doug');
  const r = await game(forever, { scene: 1, memo: m.memo, stats: m.stats, carry: m.carry });
  assert.equal(r.memo.lied, true); assert.equal(r.stats.score, 400); assert.equal(r.clues.length, 1);
  assert.equal(S.resume(S.markAt(d, 2, 0), b).stats, null); assert.equal(S.resume(d, 'junk'), null);
  assert.deepEqual(S.trim({ a: 1, f() {}, big: 'x'.repeat(5000) }), { a: 1 });
  assert.equal(S.resume(d, { ...b, stats: { score: 'lots' } }).stats.score, 0);
});

test('every scene can be resumed cold', async () => {
  for (const c of CHAPTERS) {
    const ch = await loadChapter(c.id);
    for (let i = 1; i < ch.scenes.length; i++) {
      const r = await autoplay(ch, { quick: true, scene: i, single: true, limit: 240 });
      assert.ok(r.scenes.length === 1 && !r.warnings.length, `${c.id}/${ch.scenes[i].id}: ${r.error?.stack || r.why || r.warnings.join('; ') || JSON.stringify(r.stuck)}`);
    }
  }
});

test('preferences are cleaned and controls rebind', () => {
  assert.deepEqual(clean(null), DEFAULTS); assert.equal(clean(null, true).shake, 0);
  const p = clean({ master: 9, voice: 'x', subs: false, tier: 'godlike', keys: { use: ['KeyK'], alt: ['<b>'] }, pad: { use: 9, alt: 5 } });
  assert.equal(p.master, 1); assert.equal(p.voice, 1); assert.equal(p.subs, false); assert.equal(p.tier, 'auto'); assert.deepEqual(p.keys, { use: ['KeyK'] }); assert.deepEqual(p.pad, { alt: 5 });
  const k = {}; assert.equal(rebind(k, 'use', 'KeyF'), 'alt'); assert.deepEqual(k.alt, [KEYS.use[0]]); assert.equal(k.use[0], 'KeyF');
  const pad = {}; assert.equal(rebindPad(pad, 'use', PAD.alt), 'alt'); assert.equal(pad.alt, PAD.use);
});

test('scripts, styles and assets carry fresh cache stamps', async () => {
  for (const [f, now, want] of await stamped()) assert.ok(now === want, `${f} is stale: run node tests/the-hangover/stamp.mjs`);
});
