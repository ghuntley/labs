// The shared story kit: cameras, conversation over play, choices, covered moves and world toys.
import test from 'node:test';
import assert from 'node:assert/strict';
import { autoplay } from '../../../games/shrek/engine/autoplay.js';
import { SETS } from '../../../games/shrek/engine/registry.js';
import * as K from '../../../games/shrek/realms/swamp/kit/index.js';
import { screen, span, set } from '../../../games/shrek/realms/swamp/kit/build.js';
import { SONG } from '../../../games/shrek/realms/swamp/kit/tune.js';
import { enliven } from '../../../games/shrek/realms/swamp/kit/crowd.view.js';

const lines = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`t.${i + 1}`, { who: i % 2 ? 'shrek' : 'donkey', to: i % 2 ? 'donkey' : 'shrek', mood: 'excited', power: 0.8, text: 'This is a line of ordinary length for testing.' }]));
const room = set('t-room', { floor: 0, bounds: [-30, -5, -30, 30, 20, 30], colliders: [screen(2, 0, 1.6, 1.4, 4, 1.4)], marks: { a: [0, 0, 0, 0], b: [0, 0, 12, 0], c: [0, 0, -12, 0] }, shots: { c: { from: [3, 2, -9], at: [0, 1, -12] } } });
async function play(fn, o = {}) {
  let cine = 0, all = 0;
  const r = await autoplay(K.chapter('t', lines, 'shrek donkey', [K.scene('s', 'S', [0, 1], 't-room', fn)]), { dt: 1 / 20, env: { sets: { ...SETS, 't-room': room } }, each(g) { all++; if (g.cine) cine++; }, ...o });
  assert.ifError(r.error); assert.deepEqual(r.warnings, []); assert.equal(r.state, 'done');
  return { ...r, cine: cine / all };
}

test('act() frames the way the hero is about to face and avoids blocked views', async () => {
  await play(async g => {
    const s = g.hero('shrek', [0, 0, 0, Math.PI]);
    await K.here(g, async () => {
      await g.wait(0.6);
      assert.ok(Math.abs(K.angle(s.yaw)) < 0.01, 'hero faces the target');
      assert.ok(g.cam.pos[2] > 0, 'camera is in front of the hero');
      assert.ok(g.world.clear(g.cam.look, g.cam.pos, true));
      assert.ok(!(g.cam.pos[0] > 1.3 && g.cam.pos[0] < 2.7 && g.cam.pos[2] > 0.9 && g.cam.pos[2] < 2.3), 'camera stays out of the screen');
      assert.ok(K.dist(g.cam.pos, s.chest) < 5, 'camera is close');
    }, { face: [0, 5] });
    await K.act(g, 'c', null, async () => { await g.wait(0.6); assert.deepEqual(g.cam.look, [0, 1, -12]); }, { stand: 'c' });
  }, { quick: true });
});

test('walking and talking carries the lines without a cutscene', async () => {
  const r = await play(async g => {
    g.hero('shrek', [0, 0, -20, 0]); const d = g.add('donkey', [2, 0, -20, 0]);
    await K.walkTalk(g, [[-10, 0], [-10, 20]], 't', { with: [d], todo: 'ogre' });
  });
  assert.equal(r.said.length, 8); assert.ok(r.cine < 0.2, `cutscene share ${r.cine}`);
});

test('activities stretch to carry a conversation', async () => {
  const r = await play(async g => {
    g.hero('shrek', 'a'); g.add('donkey', [0, 0, 4, 0]);
    await K.during(g, 't:1-4', () => K.here(g, () => K.scrub(g, {})));
    await K.during(g, 't:5-6', () => K.here(g, () => g.games.tug({})));
    await K.pursue(g, 'donkey', [[-8, 0], [-8, 8]], 't:7-');
  });
  assert.equal(r.said.length, 8); assert.ok(r.cine < 0.25, `cutscene share ${r.cine}`);
});

test('choices leave distinct marks', async () => {
  for (const pick of [0, 1]) {
    const r = await play(async g => {
      g.hero('shrek', 'a'); const d = g.add('donkey', [0, 0, 3, 0]);
      await K.choose(g, '?', [{ text: 'A', me: 'grin laugh', them: 'shock gasp', flag: ['k', 'a'] }, { text: 'B', line: 't.2', me: 'angry scoff', flag: ['k', 'b'] }], { with: d });
    }, { pick });
    assert.equal(r.g.memory.k, pick ? 'b' : 'a');
  }
});

test('moves in view happen on a camera cut', async () => {
  await play(async g => {
    const s = g.hero('shrek', 'a'), d = g.add('donkey', [0, 0, 6, 0]);
    await g.wait(0.5); const c = g.cam.cuts;
    K.meet(g, s, d); assert.ok(g.cam.cuts > c);
  });
});

test('every world toy finishes', async () => {
  await play(async g => {
    const s = g.hero('shrek', [-10, 0, -10, 0]), d = g.add('donkey', [-10, 0, -6, 0]);
    await K.fry(g, [-10, 1, -9]); await K.pourIn(g, [-10, 2, -9], [-10, 1, -9], { vessel: [0.3, 0.4] });
    await K.paintOn(g, [-10, 1, -9], Math.PI, [[0, 0], [0.5, 1], [1, 0]]); await K.peel(g); await K.petals(g); await K.inflate(g, 'toad');
    await K.duet(g, d, { rounds: [[0, 1]] }); await K.wind(g, [-10, 1, -9]); await K.wipe(g, [-10, 0, -9]);
    await K.swat(g, { targets: [[-10, 1, -6]], need: 2 }); await K.catchHere(g, null, { need: 2 });
    for (const kind of ['block', 'fall', 'fire', 'roll']) await K.dodgeRun(g, [[-10, -10], [-10, 10]], { kind, count: 2 });
    await K.errands(g, 't.1', [[[-12, 8], 'Do it']], { todo: 'fiona' }); await K.steps(g, [[[-12, 4], 'Next', 't.2']]);
    assert.ok(s);
  });
});

test('span colliders follow the deck', () => {
  const S = span({ from: [0, 0, 0], to: [0, 0, -40], sag: 3, width: 2 });
  assert.equal(S.y(0.5), -3); assert.equal(S.colliders({ id: 'b' }).length, 20);
});

test('set-piece moves finish and hand control back', async () => {
  await play(async g => {
    const s = g.hero('shrek', [-12, 0, -20, 0]), d = g.add('donkey', [-12, 0, -22, 0]);
    await K.coax(g, d, [[-12, -5]]);
    await K.bounce(g, [[-12, 0, -5], [-12, 0, 10]], d);
    await K.haul(g, d, [[-12, 18]]);
    await K.swingOn(g, [-12, 10, 10], [-12, 0, 2], { kind: 'chain' });
    assert.ok(s.distTo([-12, 2]) < 0.5);
    await K.tagAlong(g, d, [[-20, 0], [-20, 12], [-8, 12]]);
    const rats = [0, 1, 2].map(i => g.add('critter:rat', [-14 + i * 3, 0, 6, 0]));
    assert.equal(await K.roundUp(g, rats, { need: 2, around: [-12, 6] }), 2);
    await K.steadyOn(g, { dur: 1 }); await K.combo(g, [['Go', 'punch', () => {}]]);
    assert.equal(await K.persuade(g, '?', [{ text: 'No', me: 'sad sigh' }, { text: 'Yes', right: true, me: 'grin nod' }], { with: d }), 2);
    await K.brawl(g, 'Fight', [-12, 0], [{ merryman: 2 }]);
    assert.equal(s.mode, 'walk'); assert.equal(d.mode, 'walk'); assert.equal(g.control, 'walk');
    assert.ok(!Object.hasOwn(g.sys, 'spawn'));
  }, { pick: 0, limit: 400 });
});

test('mashing stays short and rhythm follows the music', async () => {
  let took = 0, bpm = 0;
  await play(async g => {
    g.hero('shrek', 'a'); g.add('donkey', [0, 0, 4, 0]);
    await K.during(g, 't', async () => { const t = g.clock; await g.games.tug({ pull: 0.22 }); took = g.clock - t; }, { finish: false });
  });
  assert.ok(took <= K.FEEL.tugMaxSec + 1, `tug took ${took}`);
  await play(async g => {
    g.hero('shrek', 'a'); g.add('donkey', [0, 0, 4, 0]); g.on('music', e => { bpm = e.bpm ?? bpm; });
    const r = g.games.rhythm; g.games.rhythm = o => { bpm = o.bpm; return r(o); };
    await K.perform(g, 't.1', { music: 'romp', bpm: 90 });
  });
  assert.equal(bpm, 124);
  let cue;
  await play(async g => {
    g.hero('shrek', 'a'); g.add('donkey', [0, 0, 4, 0]); g.on('music', e => { cue = e; });
    const r = g.games.rhythm; g.games.rhythm = o => { bpm = o.bpm; return r(o); };
    await K.perform(g, 't.1', { music: 'duloc', song: SONG.duloc });
  });
  assert.equal(bpm, SONG.duloc); assert.equal(cue.id, 'duloc'); assert.equal(cue.bpm, undefined);
});

test('clearShot swings round obstructions and leaves clear shots alone', async () => {
  await play(async g => {
    const s = g.hero('shrek', [0, 0, 0, 0]), from = [4, 1.6, 3.2], look = [0, 1.6, 0];
    assert.ok(!g.world.clear(s.eye, from, true));
    K.clearShot(g, from, look, 45, { on: s }); await g.wait(0.3);
    assert.ok(g.world.clear(s.eye, g.cam.pos, true));
    K.clearShot(g, [-3, 1.6, 3], look); await g.wait(0.3);
    assert.ok(K.dist(g.cam.pos, [-3, 1.6, 3]) < 0.2, 'a clear shot stays put');
  });
});

test('haul finishes for slow tappers and even when left alone', async () => {
  for (const [every, max] of [[0.35, K.FEEL.tugMaxSec + 2], [Infinity, K.FEEL.tugMaxSec + 6]]) {
    let took = 0;
    await play(async g => {
      g.hero('shrek', 'a'); const d = g.add('donkey', [0, 0, -1.5, 0]);
      const m = g.minigame.bind(g);
      g.minigame = def => m({ ...def, bot: (s, i) => { if (K.tick(s, 'slow', every)) i.tap('use'); } });
      await K.during(g, 't', async () => { const t = g.clock; await K.haul(g, d, [[0, 0, 6]]); took = g.clock - t; }, { finish: false });
    });
    assert.ok(took > 1 && took <= max, `haul took ${took}`);
  }
});

test('camera helpers pass light and subject on and accept tighter framing', async () => {
  await play(async g => {
    const s = g.hero('shrek', [-10, 0, 0, 0]), d = g.add('donkey', [-10, 0, 3, Math.PI]);
    const L = { preset: 'side' }, lit = () => g.cam.staging();
    const far = () => K.dist(g.cam.pos, s.eye) * Math.tan(g.cam.fov / 114.6);
    for (const f of [o => K.camOn(g, s, o), o => K.camWork(g, s, { ...o, blend: 0 }), o => K.camGroup(g, [s, d], o), o => K.chase(g, s, { ...o, blend: 0 }), o => K.frameOn(g, s, 'close', o), o => K.frameAll(g, [s, d], o), o => K.frameOver(g, s, d, o)]) {
      f({ light: L, subject: d });
      assert.equal(lit().light, L); assert.deepEqual(lit().subjects, [d]);
      const a = far(); f({ zoom: 0.6 }); assert.ok(far() < a * 0.95, 'zoom tightens ' + f);
    }
    K.camThing(g, [0, 1, 0], { light: 'soft' }); assert.equal(lit().light, 'soft');
    await K.here(g, async () => assert.equal(lit().light, 'candle'), { light: 'candle' });
    await K.here(g, async () => assert.equal(lit().light, 'top'), { light: 'top', cam: { from: [-8, 2, 3], at: [-10, 1, 0] } });
    await K.film(g, async () => { g.cam.shot({ from: [-8, 2, 3], at: s }); assert.equal(lit().light, 'back'); K.cover(g, s, { light: 'hard' }); }, { light: 'back' });
    assert.equal(g.cam.sceneLight, undefined);
    await g.wait(0.3);
    K.cover(g, s, { light: 'hard', kind: 'close' });
  });
});

test('composed shots keep faces in frame on wide and tall screens', async () => {
  for (const aspect of [16 / 9, 9 / 19.5]) await play(async g => {
    g.aspect = aspect;
    const s = g.hero('shrek', [-10, 0, 0, 0]), d = g.add('donkey', [-10, 0, 3, Math.PI]);
    const seen = a => assert.ok(g.cam.spread(a, g.cam.pos, g.cam.look, g.cam.fov) < 0.85, `${a.id} in frame at ${aspect}`);
    await K.film(g, async () => {
      for (const k of Object.keys(K.SHOT_SIZES)) for (const a of [s, d]) { K.frameOn(g, a, k, { ang: 0.8 }); seen(a); }
      K.frameAll(g, [s, d]); seen(s); seen(d);
      K.frameOver(g, s, d); seen(s); K.frameOver(g, d, s); seen(d);
    });
  });
});

test('talk takes per-line cameras and tighter coverage', async () => {
  const got = [];
  await play(async g => {
    const s = g.hero('shrek', [-10, 0, 0, 0]), d = g.add('donkey', [-10, 0, 3, Math.PI]);
    const watch = g.every(() => { if (g.line && got.at(-1)?.id !== g.line.id) got.push({ id: g.line.id, ...g.cam.staging(), d: K.dist(g.cam.pos, s.eye) }); });
    await K.chat(g, 't:1-2', { light: 'soft', cams: { 't.1': K.onFace('close'), 't.2': K.twoShot({ light: 'back' }) } });
    await K.chat(g, 't:3-4', { cams: K.coverage() });
    await K.chat(g, 't.6', { shots: ['medium'] }); await K.chat(g, 't.8', { shots: ['medium'], tight: 0.6 });
    watch();
  });
  assert.deepEqual(got.map(x => x.light), ['soft', 'back', undefined, undefined, undefined, undefined]);
  assert.equal(got[1].kind, 'two'); assert.equal(got[2].kind, 'two'); assert.equal(got[3].kind, 'close');
  assert.ok(got[5].d < got[4].d * 0.8);
});

test('bystanders make way for a shot and scene lamps ease', async () => {
  await play(async g => {
    const s = g.hero('shrek', [-10, 0, 0, 0]), v = g.add('villager', [-10, 0, 2, 0]), w = g.add('villager', [-6, 0, 2, 0]);
    g.cam.shot({ from: [-10, 1.8, 4], at: [-10, 1.8, 0], subject: s });
    K.makeWay(g, [s, v, w]);
    assert.ok(Math.abs(v.pos[0] + 10) > 0.6); assert.equal(w.pos[0], -6); assert.equal(s.pos[0], -10);
    const L = K.lamp(g, { actor: s, off: [0, 2, 0], intensity: 8 });
    assert.equal(L.where()[1], 2);
    L.to(0, 1); await g.wait(0.5); assert.ok(L.intensity > 0 && L.intensity < 8);
    await L.to(4, 0.2); await g.wait(0.6); assert.equal(L.intensity, 4);
  });
});

test('ownEnv keeps daylight grading out of variants with another mood', () => {
  const d = set('t-env', { ownEnv: true, light: 'swamp_day', env: { wind: [1, 0], key: 0.1, sun: { azimuth: 20, intensity: 6 } }, variants: { night: { light: 'swamp_night', env: { key: 0.03 } }, same: {} } });
  const env = { ...d.env, ...d.variants.night.env };
  assert.deepEqual(env.sun, { azimuth: 20 }); assert.equal(env.key, 0.03); assert.deepEqual(env.wind, [1, 0]);
  assert.equal(d.variants.same.env, undefined); assert.equal(d.ownEnv, undefined);
  assert.equal({ ...SETS['swamp-home'].env, ...SETS['swamp-home'].variants.empty.env }.sun.intensity, undefined);
});

test('a live crowd makes way, follows cues and resets with the scene', async () => {
  await play(async g => {
    const s = g.hero('shrek', [-10, 0, 0, 0]), F = [], ticks = [];
    const f = i => (F[i] ||= { shown: true });
    const C = { set: (i, p, yaw) => Object.assign(f(i), { p, yaw }), mood: (m, i) => { f(i).mood = m; }, show: (i, on) => { f(i).shown = on; }, look() {} };
    const spots = [[-9.5, 0, 0, 0], [-10, 0, 4, 0, 'laugh'], [-4, 0, 8, 0, 'sit'], [-16, 0, 6, 0], [-20, 0, -10, 0]];
    enliven({ g, y: () => 0, tick: t => ticks.push(t) }, C, { id: 'c', live: { part: 1, sight: 0.7, walks: [[[-20, -10], [-20, -4]]] } }, spots);
    const run = sec => { for (let t = 0; t < sec; t += 0.05) ticks.forEach(k => k(0.05, g)); };
    run(2);
    assert.ok(K.flat(F[0].p, s.pos) >= 1 + s.r - 0.01, 'steps aside for the hero');
    assert.equal(F[1].mood, 'laugh');
    C.cue({ mood: 'cheer', face: s }); run(1);
    assert.equal(F[1].mood, 'cheer'); assert.equal(F[2].mood, 'sit_cheer');
    assert.ok(Math.abs(K.angle(F[1].yaw - Math.PI)) < 0.3, 'faces the hero');
    C.cue({ zones: [{ at: [-16, 0, 6], r: 2, mood: 'gasp', away: [-16, 0, 4], back: 1 }] }); run(2);
    assert.equal(F[3].mood, 'gasp'); assert.ok(F[3].p[2] > 6.5, 'backs away');
    C.cue({ zones: [], gather: { at: [-16, 0], r: 12, k: 0.5, near: 2 } }); run(3);
    assert.ok(Math.abs(F[3].p[2] - 3) < 0.05, 'draws in');
    C.cue({ gather: null, clear: [[-16, 6, 2]] }); run(3);
    assert.ok(K.flat(F[3].p, [-16, 0, 6]) > 1.9);
    g.cam.shot({ from: [-10, 1.6, 7], at: [-10, 1.6, 0] }); run(0.1);
    assert.equal(F[1].shown, false, 'keeps out of a staged shot');
    g.cam.follow({ snap: true }); run(0.1); assert.equal(F[1].shown, true);
    C.cue({ mood: 'home' }); run(6); assert.equal(F[1].mood, 'laugh'); assert.ok(F[4].p[2] > -10, 'wanders');
    C.cue({ mood: 'clap' }); g.gen++; run(0.1); g.gen--;
    assert.equal(F[1].mood, 'laugh');
  });
});
