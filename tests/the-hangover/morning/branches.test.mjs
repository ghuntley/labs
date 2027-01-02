// Plays chapters 1-11 the way the autopilot never does: other answers, wrong guesses, optional extras,
// hidden photos, missed prompts, expired timers and skipped cutscenes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../../../games/the-hangover/js/core/game.js';
import { CHAPTERS } from '../../../games/the-hangover/js/core/chapters.js';
import { loadChapter } from '../../../games/the-hangover/js/core/registry.js';
import { autoplay } from '../../../games/the-hangover/js/core/autoplay.js';
import { SOUNDS, EFFECTS } from '../../../games/the-hangover/js/core/catalog.js';
import * as K from '../../../games/the-hangover/js/story/morning/kit.js';
import { cover, clutter } from '../../../games/the-hangover/js/story/morning/cover.js';

const P = Game.prototype, orig = { menu: P.menu, pick: P.pick, job: P.job, play: P.play, timer: P.timer, minigame: P.minigame, photo: P.photo };
let mode = null, log = null;

P.menu = function (items, o = {}) {
  if (!mode) return orig.menu.call(this, items, o);
  const open = items.map((c, i) => (c.off ? -1 : i)).filter(i => i >= 0), def = o.auto ?? open[0];
  const key = `${this.scene.id}|${o.title}|${items.map(c => c.text).join('/')}`;
  let pick = def;
  if (o.kind === 'deduce') {
    const wrong = open.filter(i => i !== def), seen = (this.tried ||= new Set());
    if (mode.wrong && wrong.length && !seen.has(this.scene.id + o.title + items[def].text)) { seen.add(this.scene.id + o.title + items[def].text); pick = wrong[0]; }
    else if (mode.wrong && items.some(c => c.off) && wrong.length) pick = wrong[0];
  } else if (mode.alt) {
    const seen = (log.seen[key] ||= new Set());
    pick = open.find(i => !seen.has(i) && i !== def) ?? open.find(i => !seen.has(i)) ?? def;
    seen.add(pick); log.menus[key] = open.length;
  }
  if (mode.idle && o.limit) { mode.hold = true; const r = orig.menu.call(this, items, { ...o, limit: 0.3 }); mode.hold = false; return r; }
  return orig.menu.call(this, items, { ...o, auto: pick }).then(i => { if (mode && !mode.alt) (log.seen[key] ||= new Set()).add(i); return i; });
};
P.job = function (fn, o = {}) { return orig.job.call(this, fn, mode?.hold ? { ...o, bot: null } : o); };
P.pick = function (items, o = {}) {
  if (!mode?.extras) return orig.pick.call(this, items, o);
  const keys = Object.keys(items).filter(k => !items[k].off);
  const k = keys.find(k => items[k].extra) ?? keys[keys.length - 1];
  return orig.pick.call(this, items, { ...o, auto: k });
};
P.timer = function (sec, end, label) { return orig.timer.call(this, mode?.idle ? 0.05 : sec, end, label); };
P.play = function (kind, spec = {}) {
  if (mode?.idle) {
    if (spec.onMiss) spec.onMiss(this, 1);
    if (spec.onSeen) this.side(() => spec.onSeen(this, this.find(spec.watchers[0].actor)));
  }
  return orig.play.call(this, kind, spec);
};
P.minigame = function (def) {
  if (mode?.idle && def.kind === 'strain') def = { ...def, bot: () => {} };
  if (mode?.idle && def.kind === 'crawl') def = { ...def, bot: (s, inp) => { inp.y = 1; inp.tap('alt'); } };
  return orig.minigame.call(this, def);
};
const react = P.react;
P.react = function (o = {}) {
  if (!mode?.idle) return react.call(this, o);
  if (o.once) return Promise.resolve('miss');
  return react.call(this, o);
};
P.photo = function (id, at, o) { log?.photos.set(id, this.scene.id); return orig.photo.call(this, id, at, o); };

const fresh = () => ({ seen: {}, menus: {}, photos: new Map() });
const check = (r, what) => {
  assert.ok(!r.error, `${what} ${r.scene}: ${r.error?.stack || r.error}`);
  assert.equal(r.state, 'done', `${what} ${r.scene}: ${r.why || JSON.stringify(r.stuck)}`);
  assert.deepEqual(r.warnings, [], `${what}`);
  for (const s of r.heard.sound) assert.ok(SOUNDS.includes(s), `${what}: unknown sound ${s}`);
  for (const s of r.heard.effect) assert.ok(EFFECTS.includes(s), `${what}: unknown effect ${s}`);
};
const run = async (ch, m, o = {}) => { mode = m; try { return await autoplay(ch, { quick: true, limit: 240, ...o }); } finally { mode = null; } };

for (const meta of CHAPTERS.filter(c => c.act === 'friday' || c.act === 'morning')) {
  test(`${meta.id}: alternate branches`, async () => {
    const ch = await loadChapter(meta.id); log = fresh();
    const said = new Set(), keep = r => r.said.forEach(s => said.add(s));
    keep(await run(ch, {}));
    // walk every menu until each answer has been taken
    for (let i = 0; i < 4; i++) {
      const r = await run(ch, { alt: true, wrong: i === 0, extras: i === 0 }); check(r, `${meta.id} alt ${i}`); keep(r);
      if (Object.entries(log.menus).every(([k, n]) => log.seen[k].size >= n)) break;
    }
    const idle = await run(ch, { idle: true, wrong: true }); check(idle, `${meta.id} idle`); keep(idle);
    check(await run(ch, {}, { autoSkip: true, easy: true }), `${meta.id} skipped`);
    // every hidden photo can be collected
    for (const p of ch.photos || []) {
      const scene = log.photos.get(p.id); assert.ok(scene, `${meta.id}: photo ${p.id} is never placed`);
      let got = false;
      await run(ch, {}, { scene: ch.scenes.findIndex(s => s.id === scene), single: true, each: g => {
        const t = g.things.get('photo:' + p.id);
        if (t && g.free && !g.ui.game && !g.me.fixed) g.me.place(g.world.free(t.pos));
        if (g.photos.has(`${ch.id}/${p.id}`)) got = true;
      } });
      assert.ok(got, `${meta.id}: photo ${p.id} cannot be collected`);
    }
    assert.deepEqual(Object.keys(ch.lines).filter(id => !said.has(id)), [], `${meta.id}: lines never heard`);
    log = null;
  });
}

test('K.drive sends a car to the mark that shares its name', async () => {
  let end;
  const ch = { id: 't', lines: {}, scenes: [{ id: 's', title: 's', place: 'forecourt', async run(g) { const car = g.car('car', 'classic', 'car_in'); await K.drive(g, car, 'car', { sec: 1 }); end = [...car.pos]; } }] };
  await autoplay(ch, { quick: true });
  assert.deepEqual(end, [0, 0, 3]);
});

test('the arriving cars reach their marks', async () => {
  for (const [id, scene, car] of [['check-in', 0, 'classic'], ['cruiser', 2, 'cruiser'], ['chapel', 0, 'cruiser']]) {
    let gap = Infinity;
    await autoplay(id, { scene, single: true, limit: 6, each: g => { const c = g.things.get(car); if (c) gap = Math.min(gap, K.flat(c.pos, g.placeDef.marks.car)); } });
    assert.ok(gap < 0.05, `${id}: stopped ${gap} m short`);
  }
});

test('coverage steps around a bystander', async () => {
  let before, after;
  const ch = { id: 't', lines: {}, scenes: [{ id: 's', title: 's', place: 'yard', async run(g) {
    const a = g.add('phil', [0, 0, 0, 0]), o = { sec: 1 };
    g.cam.frame(a, 'medium', o); const p = g.cam.shotNow.A.pos;
    g.add('stu', [p[0] * 0.6, 0, p[2] * 0.6, 0]);
    before = clutter(g, a, null, 'medium', p, a.eye);
    cover(g); g.cam.frame(a, 'medium', o);
    after = clutter(g, a, null, 'medium', g.cam.shotNow.A.pos, a.eye, g.cam.fov);
  } }] };
  await autoplay(ch, {});
  assert.ok(before > 2 && after < 1.5, `${before} -> ${after}`); // at most a sliver at the edge of the frame
});

test('K.strain lasts its set time at any step rate and clears its meter', async () => {
  for (const dt of [1 / 30, 1 / 60, 1 / 144]) {
    let took, left, res;
    const ch = { id: 't', lines: {}, scenes: [{ id: 's', title: 's', place: 'yard', async run(g) { g.lead('phil', [0, 0]); const t = g.clock; res = await K.strain(g, { sec: 2 }); took = g.clock - t; left = g.ui.game; } }] };
    await autoplay(ch, { dt });
    assert.ok(Math.abs(took - 2) < 0.1 && res.won && !left, `${dt}: ${took}`);
  }
});

test('seated and waiting friends stay put', async () => {
  let moved;
  const ch = { id: 't', lines: {}, scenes: [{ id: 's', title: 's', place: 'yard', async run(g) {
    const c = K.crew(g, ['stu', 'phil', 'doug'], [0, 0], 'day', { spots: [[-4, 0], [4, 0]] });
    c.phil.sit([-4, 0, 0, 0]); K.stay(c.doug);
    await g.wait(1.5); moved = K.flat(c.phil.pos, [-4, 0, 0]) + K.flat(c.doug.pos, [4, 0, 0]);
  } }] };
  await autoplay(ch, {});
  assert.ok(moved < 0.01, `moved ${moved}`);
});
