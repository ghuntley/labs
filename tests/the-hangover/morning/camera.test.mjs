// Camera work in chapters 1-11: composed gameplay views, clear cutscene shots, car mounts and the traffic jam.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS } from '../../../games/the-hangover/js/core/chapters.js';
import { loadChapter } from '../../../games/the-hangover/js/core/registry.js';
import { autoplay } from '../../../games/the-hangover/js/core/autoplay.js';
import { lines } from '../../../games/the-hangover/js/core/lines.js';
import { flat, headingTo, wrapAngle } from '../../../games/the-hangover/js/core/math.js';
import * as K from '../../../games/the-hangover/js/story/morning/kit.js';
import { cover } from '../../../games/the-hangover/js/story/morning/cover.js';
import { framing, chaseCost, chaseYaw } from '../../../games/the-hangover/js/story/morning/framing.js';
import { cams as friday } from '../../../games/the-hangover/js/story/friday/cams.js';
import { cams as morning } from '../../../games/the-hangover/js/story/morning/cams.js';

const OWN = CHAPTERS.filter(c => c.act === 'friday' || c.act === 'morning');
const CAMS = { ...friday, ...morning };
const scene = async (run, o = {}) => {
  const r = await autoplay({ id: 't', lines: o.lines || {}, scenes: [{ id: 's', title: 's', place: o.place || 'yard', run }] }, o);
  assert.ok(!r.error, r.error?.stack || String(r.error));
  return r;
};
// People standing between the lens and a point, or right beside the lens.
function inTheWay(g, at, skip = []) {
  const p = g.cam.pos, dx = at[0] - p[0], dz = at[2] - p[2], L = Math.hypot(dx, dz) || 1;
  return [...g.actors.values()].filter(a => {
    if (!a.visible || a.gone || a.creature || a.ride || skip.includes(a) || /^lie/.test(a.pose)) return false;
    const rx = a.pos[0] - p[0], rz = a.pos[2] - p[2], t = (rx * dx + rz * dz) / L, off = Math.abs(rx * dz - rz * dx) / L;
    return Math.hypot(rx, rz) < 0.7 || (t > 0 && t < L - 0.3 && off < 0.35);
  }).map(a => a.id);
}
// Play one scene and call fn(g) on every step while `when(g)` holds.
async function watch(id, sceneId, when, fn, o = {}) {
  const ch = await loadChapter(id); let n = 0;
  await autoplay(ch, { scene: ch.scenes.findIndex(s => s.id === sceneId), single: true, limit: 120, ...o, each(g) { if (when(g)) { n++; fn(g); } } });
  assert.ok(n > 0, `${id}/${sceneId}: the moment never came`);
}

test('every authored framing belongs to a scene', async () => {
  const ids = new Set();
  for (const c of OWN) for (const s of (await loadChapter(c.id)).scenes) ids.add(`${c.id}/${s.id}`);
  assert.deepEqual(Object.keys(CAMS).filter(k => !ids.has(k)), []);
});

test('the gameplay camera turns toward the goal and ignores photos', async () => {
  let err;
  await scene(async g => {
    framing(g, {});
    const a = g.lead('phil', [0, 0, 10, 0]);
    g.reach([8, 10], 'Go'); g.ui.pins.push({ at: [0, 0, 12], photo: true });
    await g.wait(0.1);
    err = Math.abs(wrapAngle(g.cam.yaw - headingTo(a.pos, [8, 0, 10]) - K.FEEL.frameOffRad));
  });
  assert.ok(err < 0.05, `off by ${err}`);
});

test('the gameplay camera steps around someone standing in front of it', async () => {
  let before, after;
  await scene(async g => {
    const a = g.lead('phil', [0, 0, 10, 0]), L = { dist: 3.5, height: 1.5, shoulder: 0, pitch: -0.1 };
    g.add('stu', [0, 0, 8, 0]);
    before = chaseCost(g, a, 0, L); after = chaseCost(g, a, chaseYaw(g, a, 0, L), L);
  });
  assert.ok(before >= 4 && after < 0.6, `${before} -> ${after}`);
});

test('friends who tag along start beside the player', async () => {
  let worst;
  await scene(async g => {
    framing(g, { yaw: 0 });
    const c = K.crew(g, ['phil', 'stu', 'alan'], [0, 0, 10, 0], 'day');
    await g.wait(0.1);
    worst = Math.min(...[c.stu, c.alan].map(p => p.pos[2] - c.phil.pos[2]));
  });
  assert.ok(worst > -0.1, `a friend stands ${-worst} m behind`);
});

test('a long move back to the gameplay camera is a cut', async () => {
  let blended;
  await scene(async g => {
    framing(g, {}); g.lead('phil', [0, 0, 10, 0]); await g.wait(0.1);
    await g.cut(async () => { g.cam.shot({ from: [10, 2, 20], at: [0, 1, 10] }); await g.wait(0.2); });
    await g.wait(0.05); blended = !!g.cam.blend;
  });
  assert.equal(blended, false);
});

test('coverage keeps bystanders out of the lens', async () => {
  let gap;
  await scene(async g => {
    const a = g.add('phil', [0, 0, 0, 0]);
    g.cam.frame(a, 'medium', { sec: 1 }); const p = g.cam.shotNow.A.pos;
    const o = g.add('stu', [p[0] + 0.2, 0, p[2] + 0.3, 0]);
    cover(g); g.cam.frame(a, 'medium', { sec: 1 });
    gap = flat(o.pos, g.cam.shotNow.A.pos);
  });
  assert.ok(gap >= K.FEEL.lensClearM, `${gap} m from the lens`);
});

test('both tiger reveals have a clear view of its face', async () => {
  const seen = g => {
    const t = g.find('tiger'), face = t.at(0, 0.85, 0.85);
    assert.ok(t.visible);
    assert.deepEqual(inTheWay(g, face), []);
    const f = g.cam.forward, d = face.map((v, i) => v - g.cam.pos[i]), l = Math.hypot(...d);
    assert.ok((f[0] * d[0] + f[1] * d[1] + f[2] * d[2]) / l > 0.97, 'the face is off centre');
    assert.ok(l < 3, `the lens is ${l} m away`);
  };
  await watch('wake-up', 'tiger', g => g.line?.id === 'tiger.1', seen);
  await watch('wake-up', 'tiger', g => g.find('tiger')?.act?.clip === 'roar' && g.find('tiger').act.t < K.FEEL.roarHoldSec - 0.1, seen);
  await watch('wake-up', 'check', g => g.find('tiger')?.act?.clip === 'roar' && g.find('tiger').act.t > 0.5 && g.find('tiger').act.t < K.FEEL.roarHoldSec * 0.8 - 0.1, seen);
});

test('nobody is left hidden after the tiger reveals', async () => {
  for (const id of ['tiger', 'check']) await watch('wake-up', id, g => !g.cine && g.jobs.some(j => j.bot), g => assert.ok(g.me.visible));
});

test('the reported cutscene shots are clear', async () => {
  await watch('rooftop', 'wolves', g => g.line?.id === 'speech6.1', g => assert.deepEqual(inTheWay(g, g.find('alan').pos, [g.find('alan')]), []));
  for (const [id, line] of [['ambush', 'babygoat.1'], ['escape', 'after.1']]) await watch('chapel', id, g => g.line?.id === line, g => {
    const s = g.cam.shotNow, a = g.line.body;
    assert.equal(s?.mount, a.ride.host);
    // on the speaker's side of the cage, across the bench
    assert.ok(s.rel[2] < -0.36 && Math.sign(s.rel[0]) !== Math.sign(a.ride.off[0]));
  });
  await watch('check-in', 'satchel', g => g.clock > 0.2 && g.clock < 1.5, g => assert.deepEqual(inTheWay(g, g.find('alan').pos, [g.find('alan')]), []));
});

test('car talk frames each passenger from inside the cabin or a clear mount', async () => {
  const L = lines('# ride\nphil {>stu}: One.\nalan {>phil}: Two.\nstu: Three.\nalan: Four.\nphil: Five.');
  for (const model of ['classic', 'cruiser']) {
    const shots = [];
    await scene(async g => {
      const car = g.car('car', model, [0, 0, 10, 0]);
      const c = K.crew(g, ['phil', 'stu', 'alan'], [0, 10], 'day', { idle: false });
      K.load(g, car, [c.phil, c.stu, c.alan]);
      g.car('other', 'sedan', [car.at(-1.5, 0, 0.5)[0], 0, 10.5, 0], { solid: false });
      g.on('line', e => { const a = e.line.body; queueMicrotask(() => shots.push({ id: a.id, off: a.ride.off, rel: g.cam.shotNow.rel, fov: g.cam.fov, eyes: !!a.gaze?.car })); });
      await K.carTalk(g, car, 'ride');
      for (const a of c.all) assert.equal(a.gaze?.car, undefined);
    }, { lines: L });
    assert.equal(shots.length, 5);
    for (const s of shots) if (s.id === 'alan') {
      // across the bench from the far side: behind the cage in the cruiser, on a long lens outside the convertible
      assert.ok(Math.sign(s.rel[0]) !== Math.sign(s.off[0]) && s.rel[2] > s.off[2], `${model}: ${s.rel}`);
      if (model === 'cruiser') assert.ok(Math.abs(s.rel[0]) < 0.9 && s.rel[2] < -0.36, `${model}: ${s.rel}`);
      else assert.ok(s.fov < 22, `${model}: fov ${s.fov}`);
      assert.ok(s.eyes);
    }
    assert.ok(shots.every(s => s.rel[0] > -1.4), `${model}: a mount sits inside the next car`);
  }
});

test('the traffic jam uses a few cheap cars that keep pace', async () => {
  let first;
  await watch('cruiser', 'jam', g => g.ui.game?.kind === 'crawl', g => {
    const car = g.find('cruiser'), jam = [...g.things.values()].filter(t => t.id.startsWith('jam'));
    assert.ok(jam.length > 4 && jam.length <= 10);
    assert.ok(jam.every(t => t.data.traffic));
    const gaps = jam.map(t => +(t.pos[2] - car.pos[2]).toFixed(2));
    first ||= gaps; assert.deepEqual(gaps, first);
  });
});
