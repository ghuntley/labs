// The cue layer keeps every word at the edges of the screen, on phones, tablets and desktops.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, open } from './harness.mjs';
import { recorder, problems, SIZES } from '../tools/overlay.mjs';
import { createPainter, cuesOn, docks } from '../../../games/the-matrix/combat/cues.js';
import { layout, inClear } from '../../../games/the-matrix/core/layout.js';
import * as ML from '../../../games/the-matrix/combat/melee.js';
import { findCover, takeCover } from '../../../games/the-matrix/combat/cover.js';

const VIEWS = (SIZES + ',390x844,1920x1080,667x375t').split(',').map(v => { const [w, h] = v.replace('t', '').split('x').map(Number); return { v, w, h, touch: v.endsWith('t') }; });

// Draw the current state at every size and return the words seen at the first.
async function check(h, want = [], o = {}) {
  const g = h.g, was = g.input.device; let first = null;
  for (const V of VIEWS) {
    g.input.device = V.touch ? 'touch' : 'keys';
    g.combat.hud = g.combat.buildHud(g.player);
    assert.ok(cuesOn(g));
    const R = recorder(), P = createPainter(R.c, { prefs: () => ({ hud: o.hud || 1 }) });
    for (const e of o.events || []) P.event(e, g);
    P.draw(g, V.w, V.h, 1 / 60);
    assert.deepEqual(problems(R.out, V.w, V.h, V.touch).map(([k, b]) => `${k}: ${b.s}`), [], V.v);
    for (const b of R.out) assert.ok(b.fs >= 12, `${b.s} is ${b.fs}px at ${V.v}`);
    const words = [...new Set(R.out.map(b => b.s))];
    // no two lines of text on top of each other
    const uniq = R.out.filter((b, i) => i === 0 || R.out[i - 1].s !== b.s);
    for (let i = 0; i < uniq.length; i++) for (let j = i + 1; j < uniq.length; j++) {
      const a = uniq[i], b = uniq[j];
      assert.ok(!(a.x < b.x + b.w - 2 && a.x + a.w > b.x + 2 && a.y + 3 < b.y + b.h - 3 && a.y + a.h - 3 > b.y + 3), `"${a.s}" overlaps "${b.s}" at ${V.v}`);
    }
    for (const s of want) assert.ok(words.some(x => x.includes(s)), `"${s}" missing at ${V.v}: ${words.join(' | ')}`);
    first ||= words;
  }
  g.input.device = was;
  return first;
}
const LOW = { colliders: [{ box: [0, 0.55, 1.5, 4, 1.1, 0.5] }] };

test('telegraph lessons, callouts and finishers dock at the edges', async () => {
  const h = await setup({ fight: open() }); const e = h.dummy();
  h.c.command(e, 'cross'); await h.run(0.1);
  h.c.callout('Perfect parry', 'perfect'); h.c.callout('Wall slam', 'slam'); h.c.callout('Unblockable: dodge it', 'warn');
  await check(h, ['COUNTER', 'UNBLOCKABLE']);
  await check(h, ['COUNTER'], { hud: 1.4 });
  h.c.interrupt(e); e.hp = 5; await h.run(0.2);
  await check(h, ['FINISH']);
});

test('repeated and counted callouts replace the earlier one', async () => {
  const h = await setup({ fight: open() }); h.dummy();
  for (const s of ['Counter', 'Strikes 1/4', 'Counter', 'Strikes 2/4']) h.c.callout(s, 'good');
  assert.deepEqual(h.c.callouts.map(q => q.text), ['Counter', 'Strikes 2/4']);
  await check(h, ['STRIKES 2/4']);
});

test('the grab prompt docks with its progress', async () => {
  const h = await setup({ fight: open() }); const e = h.dummy({ type: 'master' });
  ML.startGrab(h.c, e, h.p); await h.run(0.2);
  await check(h, ['BREAK FREE']);
});

test('openings and boss phases are named at the edges', async () => {
  let h = await setup({ fight: open({ duel: false }) }); let e = h.dummy({ type: 'agent', at: [0, 0, 3] }); h.dummy({ at: [3, 0, 4] });
  ML.guardBreak(h.c, e); await h.run(0.1);
  await check(h, ['OPEN']);
  h.c.interrupt(e); e.f.tired = 2;
  await check(h, ['WORN DOWN']);
  h = await setup({ fight: open() }); e = h.dummy({ type: 'boss_smith', boss: true, at: [0, 0, 3] }); await h.run(0.1);
  await check(h, ['CONTEMPT'], { events: [{ type: 'phase', actor: e, name: 'Contempt' }] });
  ML.guardBreak(h.c, e); await h.run(0.1);
  await check(h, ['GUARD BROKEN']);
  // a script may clear the boss between the last step and the draw
  h.g.ui.boss = null; const R = recorder(); createPainter(R.c).draw(h.g, 1280, 720, 0.016);
});

test('ammunition, cover and pickups are named at the edges', async () => {
  const h = await setup({ set: LOW, fight: open({ weapon: 'rifle', weapons: ['shotgun'] }), hero: { weapons: ['shotgun'] } });
  h.dummy({ type: 'soldier', at: [0, 0, 12] }); await h.run(0.2);
  await check(h, ['TAKE COVER', 'SHOTGUN']);
  h.p.f.ammo = 3; await check(h, ['RELOAD']);
  await h.tap('reload', 0.2); await check(h, ['RELOADING']);
  await h.run(2); h.p.f.ammo = 0; h.p.f.reserve = 0; await check(h, ['NO AMMO']);
  h.p.f.ammo = 30; h.p.f.reserve = 90;
  takeCover(h.c, h.p, findCover(h.c, h.p)); await h.run(0.5);
  await check(h, ['IN COVER'], { events: [{ type: 'cover', actor: h.p, on: true }] });
  h.p.f.shelter.flank = true; await check(h, ['FLANKED']);
  h.c.addPickup('minigun', [2, 0, 10], { auto: true }); await check(h, ['MINIGUN']);
});

test('words make way for subtitles, hints and a crowded screen', async () => {
  const h = await setup({ set: LOW, fight: open({ weapon: 'rifle' }), hero: { weapons: ['shotgun'] } });
  const e = h.dummy({ type: 'agent', at: [0, 0, 12], boss: true }); await h.run(0.2);
  h.g.ui.sub = { who: 'Tank', text: 'A long line of dialogue that fills the bottom of the screen.' }; h.g.hint('A hint', 5); h.g.banner('Title', 'Sub', 3);
  h.p.f.ammo = 2; h.c.addPickup('minigun', [2, 0, 10], { auto: true }); h.c.callout('Headshot', 'good'); e.f.tired = 2;
  await check(h, ['TAKE COVER']);
});

test('docks skip the shell HUD and give up rather than overlap', () => {
  const L = layout(1280, 720, { ui: {}, input: {} }), block = { x: 500, y: L.bottom.b - 40, r: 780, b: L.bottom.b };
  const D = docks(L, [block]);
  const r = D.take(['bottom'], 200, 30); assert.ok(r.b <= block.y);
  assert.equal(D.put(600, 340, 80, 20), null);
  let n = 0; while (D.take(['bottom', 'top'], 200, 30)) { assert.ok(++n < 20); }
  assert.ok(n > 3);
  for (const V of VIEWS) {
    const M = layout(V.w, V.h, { ui: {}, input: { device: V.touch ? 'touch' : 'keys' } }), E = docks(M);
    for (let i = 0; i < 8; i++) { const q = E.take(['right', 'bottom', 'top', 'left'], 180, 28); if (q) assert.ok(!inClear(V.w, V.h, q.x, q.y, q.w, q.h, M.thumbs, 0)); }
  }
});

test('with a measured HUD, words avoid its stacks and urgent prompts always show', async () => {
  const box = (x, y, w, h) => ({ x, y, w, h, r: x + w, b: y + h, cx: x + w / 2, cy: y + h / 2 });
  const h = await setup({ fight: open({ weapon: 'rifle' }), hero: { weapons: ['shotgun'] } });
  const e = h.dummy({ type: 'boss_smith', boss: true, at: [0, 0, 3] }); await h.run(0.2);
  h.g.combat.combo = h.p.f.combo = 8; h.c.callout('Perfect parry', 'perfect'); h.c.callout('Guard broken', 'break'); ML.guardBreak(h.c, e, h.p);
  h.p.f.ammo = 3;
  const cases = [
    [1280, 720, false, { tl: box(22, 22, 300, 60), tr: box(1150, 16, 108, 60), bl: box(22, 620, 260, 78), br: box(1130, 420, 128, 278), combo: box(1200, 420, 58, 70), keys: box(1130, 480, 128, 130), ammo: box(1140, 620, 118, 78), boss: box(360, 22, 560, 40), sub: box(340, 620, 600, 75) }, 48, 83],
    [390, 844, true, { tl: box(12, 12, 190, 70), tr: box(270, 6, 108, 110), combo: box(300, 50, 78, 30), ammo: box(290, 82, 88, 34), boss: box(12, 124, 366, 26), sub: box(12, 530, 366, 64) }, 146, 72],
    [844, 390, true, { tl: box(12, 12, 170, 60), tr: box(740, 6, 92, 110), combo: box(760, 50, 72, 30), ammo: box(750, 82, 82, 34), boss: box(236, 12, 372, 26), sub: box(250, 300, 344, 76) }, 34, 84],
  ];
  for (const [w, ht, touch, R, top, bottom] of cases) {
    h.g.input.device = touch ? 'touch' : 'keys'; h.g.ui.frame = { w, h: ht, touch, safe: { t: 0, r: 0, b: 0, l: 0 }, scale: 1, top, bottom };
    h.c.hud = h.c.buildHud(h.p);
    const rec = recorder(); createPainter(rec.c, { rect: id => R[id] }).draw(h.g, w, ht, 1 / 60);
    assert.deepEqual(problems(rec.out, w, ht, touch), []);
    for (const b of rec.out) for (const [id, r] of Object.entries(R)) assert.ok(!(b.x < r.r - 2 && b.x + b.w > r.x + 2 && b.y + 3 < r.b - 2 && b.y + b.h - 3 > r.y + 2), `"${b.s}" over #${id} at ${w}x${ht}`);
    const words = rec.out.map(b => b.s);
    if (!touch) { assert.ok(words.includes('PERFECT PARRY')); assert.equal(words.filter(s => s === 'GUARD BROKEN').length, 1, 'said once'); }
  }
  // no room left in either dock
  h.g.input.device = 'touch'; h.g.ui.frame = { w: 390, h: 844, touch: true, safe: { t: 0, r: 0, b: 0, l: 0 }, scale: 1, top: 300, bottom: 300 };
  h.c.arm(h.p, 'fists'); h.c.interrupt(e); e.place([0, 0, 1.2]); ML.startGrab(h.c, e, h.p); await h.run(0.1);
  const rec = recorder(); createPainter(rec.c).draw(h.g, 390, 844, 1 / 60);
  assert.ok(rec.out.some(b => b.s.includes('BREAK FREE'))); assert.deepEqual(problems(rec.out, 390, 844, true), []);
});
