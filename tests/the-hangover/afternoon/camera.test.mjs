// Camera work in chapters 12-23: clear coverage, composed play views and the small games added to the kit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS } from '../../../games/the-hangover/js/core/chapters.js';
import { loadChapter } from '../../../games/the-hangover/js/core/registry.js';
import { autoplay } from '../../../games/the-hangover/js/core/autoplay.js';
import { flat, headingTo, wrapAngle, sub, unit, length } from '../../../games/the-hangover/js/core/math.js';
import * as k from '../../../games/the-hangover/js/story/afternoon/kit.js';
import { direct, compose, onScreen, eyeOf } from '../../../games/the-hangover/js/story/afternoon/lens.js';

const OWN = CHAPTERS.filter(c => c.act === 'afternoon' || c.act === 'homecoming').map(c => c.id);
async function scene(run, o = {}) {
  const r = await autoplay({ id: 't', lines: {}, scenes: [{ id: 's', title: 's', place: o.place || 'lakebed', run: g => { direct(g); return run(g); } }] }, { limit: 60, ...o });
  assert.ok(!r.error, r.error?.stack || String(r.error));
  assert.equal(r.state, 'done', JSON.stringify(r.stuck));
  return r;
}
// How far a point lies off the segment from a to b, on the ground.
const off = (a, b, p) => { const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz), t = ((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / L; return t < 0 || t > L ? 99 : Math.abs((p[0] - a[0]) * dz - (p[2] - a[2]) * dx) / L; };

test('coverage steps around someone in the way', async () => {
  await scene(async g => {
    const a = g.add('phil', [0, 0, 0, 0]), first = compose(g, a, 'medium');
    const mid = [first.p[0] * 0.5, 0, first.p[2] * 0.5], b = g.add('alan', mid);
    const next = compose(g, a, 'medium');
    assert.ok(off(next.p, eyeOf(a), b.pos) > 0.4, 'the blocker is still in frame');
    const v = onScreen(g, eyeOf(a), next.p, next.at, next.fov);
    assert.ok(v && Math.abs(v[0]) < 0.6 && v[1] > 0 && v[1] < 0.8);
  });
});

test('coverage keeps out of parked cars', async () => {
  await scene(async g => {
    const a = g.add('phil', [0, 0, 0, 0]), first = compose(g, a, 'medium');
    const c = g.car('car', 'classic', [first.p[0], 0, first.p[2] + 0.8, Math.PI / 2]);
    const next = compose(g, a, 'medium');
    assert.ok(next.p[1] > 1.5 || Math.abs(next.p[0] - c.pos[0]) > 2.4 || Math.abs(next.p[2] - c.pos[2]) > 0.9, String(next.p));
  });
});

test('a pinned axis holds both sides of a conversation', async () => {
  await scene(async g => {
    const a = g.add('phil', [-1, 0, 0, k.E]), b = g.add('stu', [1, 0, 0, k.W]);
    for (const [yaw, sign] of [[k.S, 1], [k.N, -1]]) {
      k.axis(g, yaw);
      for (const [x, y] of [[a, b], [b, a]]) assert.ok(compose(g, x, 'two', { with: y, force: true }).p[2] * sign > 0);
    }
  });
});

test('standing still to act gets a view of the face', async () => {
  let seen;
  await scene(async g => {
    const a = g.lead('phil', [0, 0, 0, 0]);
    g.after(0.2, () => { seen = Math.abs(wrapAngle(headingTo(a.pos, g.cam.pos) - a.heading)); });
    await g.react({ label: 'Go' });
  });
  assert.ok(seen < 1.6, `camera ${seen} rad off the face`);
});

test('walking hands over to the directed camera', async () => {
  let mode;
  await scene(async g => {
    g.lead('phil', [0, 0, 10, k.N]);
    g.after(0.5, () => { mode = g.director.mode; });
    await g.reach([0, 0, 0], { text: 'Go' });
  });
  assert.equal(mode, 'roam');
});

test('focus and spot can be finished', async () => {
  for (const quick of [false, true]) await scene(async g => {
    g.lead('phil', [0, 0, 0, 0]);
    assert.ok((await k.focus(g, {})).won);
    assert.equal(g.fx.blur || 0, 0);
    let ran = 0;
    assert.ok((await k.spot(g, { from: [0, 1.6, 0], spots: [{ at: [-4, 1, 8], label: 'a', run: () => { ran++; } }, { at: [4, 1, 8], label: 'b' }, { at: [0, 1, 8], label: 'c', wrong: 'No' }] })).won);
    assert.equal(ran, 1);
    assert.equal(g.director.lock, false);
  }, { quick });
});

test("Alan's line in the lobby has a clear shot", async () => {
  const ch = await loadChapter('found'); let checked = false;
  await autoplay(ch, { scene: 3, single: true, limit: 90, each(g) {
    if (checked || g.line?.id !== 'drive.2' || g.line.t < 0.3) return; checked = true;
    const a = g.find('alan'), e = eyeOf(a), d = sub(e, g.cam.pos), L = length(d);
    assert.equal(g.world.ray(g.cam.pos, unit(d), L - 0.3), null);
    for (const o of g.actors.values()) if (o !== a) assert.ok(off(g.cam.pos, e, o.pos) > 0.35, `${o.id} is in the way`);
    assert.ok(Math.abs(wrapAngle(headingTo(a.pos, g.cam.pos) - a.heading)) < 1.6);
  } });
  assert.ok(checked);
});

test('play rarely falls back to the chase camera, and background cars are cheap', async () => {
  for (const id of OWN) {
    let play = 0, chase = 0; const cars = new Set();
    await autoplay(id, { quick: true, dt: 1 / 15, each(g) {
      if (g.free && !g.me.ride && !g.ui.game && g.jobs.some(j => j.kind === 'use' || j.kind === 'reach')) { play++; if (g.cam.mode === 'chase') chase++; }
      for (const t of g.things.values()) if (t.vehicle && t.data?.traffic) cars.add(t.id);
    } });
    assert.ok(chase <= play * 0.1 + 5, `${id}: chase camera for ${chase} of ${play} steps`);
    if (id === 'trunk') assert.ok(cars.size > 0, 'no background cars in the impound lot');
  }
});

test('nobody on foot stands inside furniture', async () => {
  const bad = new Set();
  for (const id of OWN) await autoplay(id, { quick: true, dt: 1 / 10, each(g) {
    if (!g.line) return;
    for (const a of g.actors.values()) {
      if (!a.visible || a.ride || a.fixed || a.trip || a.leader || a.creature || a.speed > 0.1 || flat(a.pos, g.cam.pos) > 30) continue;
      const s = g.world.solids.find(s => !s.soft && s.y0 < a.pos[1] + 1 && s.y1 > a.pos[1] + 0.5 && g.world.inside(s, a.pos[0], a.pos[2], 0));
      if (s) bad.add(`${id}/${g.scene.id}: ${a.id} in ${s.tag || 'solid'}`);
    }
  } });
  assert.deepEqual([...bad], []);
});

test('tall screens keep the subject in hand-placed and taped shots', async () => {
  const aspect = 390 / 844; let seen = 0;
  await autoplay('blackjack', { aspect, scene: 1, single: true, limit: 40, each(g) {
    if (g.line?.id !== 'split.1' || seen) return; seen++;
    const v = onScreen(g, eyeOf(g.find('gambler')));
    assert.ok(v && Math.abs(v[0]) < 0.8, 'the gambler is off screen');
  } });
  let off2 = 0, n = 0;
  await autoplay('footage', { aspect, scene: 1, single: true, limit: 30, each(g) {
    if (g.ui.game?.kind !== 'scrub') return; n++;
    const t = g.find(g.cam.pos[0] > 0 ? 't_alan' : g.find('t_doug').visible ? 't_doug' : 't_phil'), v = onScreen(g, eyeOf(t));
    if (!v || Math.abs(v[0]) > 1) off2++;
  } });
  assert.equal(seen, 1);
  assert.ok(n > 0 && off2 < n * 0.2, `tape subject off screen for ${off2} of ${n} steps`);
});

test('scripted walks arrive, and the walkway camera stays inside the railing', async () => {
  const bad = new Set(); let leo = null, walk = 0;
  for (const id of OWN) await autoplay(id, { dt: 1 / 15, each(g) {
    for (const a of g.actors.values()) if (a.trip && !a.trip.soft && a.trip.t > a.trip.limit - 0.1 && a.path && flat(a.pos, a.path[a.path.length - 1]) > 0.8) bad.add(`${id}/${g.scene.id}: ${a.id}`);
    if (id === 'footage' && g.line?.id === 'door.1') leo = g.find('leonard').pos[2];
    if (id === 'jade' && g.scene.id === 'walkway' && g.director.mode === 'roam') { walk++; if (g.cam.pos[2] > 2.6) bad.add('walkway camera outside the railing'); }
  } });
  assert.deepEqual([...bad], []);
  assert.ok(leo > 1, 'Leonard stayed behind the door');
  assert.ok(walk > 0);
});

test('conversation is covered on long lenses and stays in frame', async () => {
  const fovs = []; let off2 = 0, n = 0;
  for (const id of ['jade', 'lockup', 'exchange', 'wedding']) await autoplay(id, { dt: 1 / 15, each(g) {
    const l = g.line, D = g.director; if (!l || l.seen || l.t < 0.3) return; l.seen = true;
    if (!D?.kind || !D.subject || g.cam.shotNow?.mount || g.cam.mode !== 'shot') return;
    n++; fovs.push(g.cam.fov);
    const v = onScreen(g, eyeOf(D.subject)); if (!v || Math.abs(v[0]) > 0.95 || Math.abs(v[1]) > 0.9) off2++;
    assert.ok(g.cam.about, `${id}/${l.id}: the shot names no subject`);
  } });
  fovs.sort((a, b) => a - b);
  assert.ok(n > 50 && fovs[n >> 1] < 28, `median fov ${fovs[n >> 1]}`);
  assert.ok(off2 <= n * 0.03, `${off2} of ${n} subjects out of frame`);
});

test('scene moods ride on the look and survive a treatment', async () => {
  let seen = [];
  await autoplay('jade', { scene: 2, single: true, limit: 2, each(g) { if (!seen.length) seen = [g.lookOver]; } });
  assert.ok(seen[0]?.exposure < 0, 'the flat has no mood');
  await scene(async g => { g.look('flashback'); assert.deepEqual(g.lookOver, {}); });
});
