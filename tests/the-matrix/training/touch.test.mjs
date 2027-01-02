// Plays every training chapter as a touch player would: only the stick, a drag, and the buttons the
// shell actually shows. Also checks that portrait reframing keeps subjects in frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, flush } from '../../../games/the-matrix/core/game.js';
import { autoplay, makeEnv } from '../../../games/the-matrix/core/headless.js';
import { loadChapter } from '../../../games/the-matrix/core/registry.js';
import { CHAPTERS } from '../../../games/the-matrix/core/chapters.js';
import { project } from '../../../games/the-matrix/core/layout.js';
import { Input } from '../../../games/the-matrix/core/input.js';
import { eyeOf } from '../../../games/the-matrix/acts/training/lib.js';

const mine = CHAPTERS.filter(c => c.act === 'training');
const TOUCH = ['jump', 'attack', 'heavy', 'aim', 'dodge', 'counter', 'interact', 'focus', 'special', 'sprint', 'crouch', 'reload', 'swap', 'lock'];

// Drive activities by hand through the controls on screen. `drag` steers with a finger instead of the stick.
async function touchRun(id, { drag = false } = {}) {
  const ch = await loadChapter(id), g = new Game(makeEnv(), { headless: true, auto: true, quiet: true, autoSkip: true, aspect: 390 / 844 });
  g.input.device = 'touch'; g.input.assist = true;
  const bad = new Set(), kinds = new Set(), ghost = new Input(), results = [];
  const activity = g.activity.bind(g);
  g.activity = def => activity({ ...def, update(s, dt, g, inp) { const r = def.update(s, dt, g, inp); if (r === 'timeout' || r === def.timeout && def.timeout !== undefined) bad.add(`${def.kind} timed out`); if (r) results.push({ kind: def.kind, r }); return r; } });
  await g.start(ch);
  let held = null;
  while (g.state === 'play' && g.beatT < 300) {
    const t = g.tasks.find(t => t.kind === 'activity'), at = `${id}/${ch.beats[g.beat].id}`;
    if (g.ui.prompt && !TOUCH.includes(g.ui.prompt.action)) bad.add(`${at}: prompt ${g.ui.prompt.action}`);
    if (g.combat.enc && g.free && g.combat.hud?.touch) for (const [, a] of (g.ui.hint || '').matchAll(/\{(\w+)\}/g)) if (a !== 'move' && !g.combat.hud.touch.includes(a)) bad.add(`${at}: hint names ${a}, which has no button`);
    if (t) {
      const s = g.ui.activity, pads = g.ui.touch || ['attack', 'interact', 'jump']; kinds.add(s.kind);
      if (held !== t) { held = t; g.input.clear(); ghost.clear(); }
      g.auto = false; ghost.mx = ghost.my = 0; ghost.hit = {}; ghost.up = {};
      t.bot(ghost, t);
      const I = g.input;
      if (drag) { I.lookX = ghost.mx * 0.012; I.lookY = -ghost.my * 0.012; } else { I.mx = ghost.mx; I.my = ghost.my; }
      for (const a of Object.keys(ghost.hit)) if (ghost.hit[a]) { if (pads.includes(a)) I.tap(a); else bad.add(`${at}: ${s.kind} needs ${a}`); }
      for (const a of pads) { if (ghost.down[a]) I.press(a); else if (I.down[a]) I.release(a); }
    } else if (!g.auto) { g.auto = true; g.input.clear(); }
    g.input.device = 'touch';
    g.step(1 / 30); await flush();
  }
  assert.ifError(g.error); assert.equal(g.state, 'done', `${id} stopped in ${ch.beats[g.beat]?.id}`);
  assert.deepEqual([...bad], []);
  return { kinds, results };
}

test('every set piece can be finished with the stick and the buttons shown', async () => {
  const all = new Set();
  for (const c of mine) for (const k of (await touchRun(c.id)).kinds) all.add(k);
  for (const k of ['struggle', 'look', 'glide', 'swim', 'timing', 'steady', 'balance', 'runup', 'fall', 'land', 'readcode', 'table']) assert.ok(all.has(k), k);
});

test('steering set pieces also answer a dragging finger', async () => {
  for (const id of ['pod', 'construct', 'sentinel']) for (const { kind, r } of (await touchRun(id, { drag: true })).results) {
    if (kind === 'glide') assert.ok(r.got >= r.n / 2, `${id}: ${r.got}/${r.n} gates by dragging`);
    if (kind === 'balance') assert.ok(r.miss <= 1, `${id}: ${r.miss} slips by dragging`);
  }
});

test('portrait reframing keeps the people a shot is about in frame', async () => {
  const lost = new Set(); let n = 0;
  for (const c of mine) {
    let seen = -1, due = null;
    const r = await autoplay(c.id, { dt: 1 / 20, aspect: 390 / 844, each(g) {
      const C = g.cam;
      assert.ok([...C.pos, ...C.look, C.fov].every(Number.isFinite), `${c.id}: camera`);
      if (C.cuts !== seen) { seen = C.cuts; due = g.realTime + 0.6; }
      if (due === null || g.realTime < due) return; due = null;
      const R = C.reframer; if (!R?.out || !R.plan?.keep) return; n++;
      for (const a of R.plan.keep) if (a?.eye && a.visible) { const [x] = project(g, eyeOf(a), 390, 844); if (x < 0 || x > 390) lost.add(`${c.id}/${g.chapter.beats[g.beat].id} ${a.id}`); }
    } });
    assert.ifError(r.error); assert.equal(r.state, 'done');
  }
  assert.ok(n > 40); assert.deepEqual([...lost], []);
});

test('widescreen shots are left alone', async () => {
  let moved = false;
  await autoplay('dojo', { beat: 2, single: true, dt: 1 / 20, each(g) { if (g.cam.reframer?.out) moved = true; } });
  assert.equal(moved, false);
});
