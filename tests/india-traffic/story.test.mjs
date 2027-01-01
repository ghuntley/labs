import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, NO_INPUT } from '../../games/india-traffic/js/game.js';
import { Autopilot } from '../../games/india-traffic/js/auto.js';
import { STORY, CAST } from '../../games/india-traffic/js/story.js';
import { pushCircle, onRoad } from '../../games/india-traffic/js/city.js';
import { STATIONS, ADS, NEWS } from '../../games/india-traffic/js/audio/radio.js';
import { SONGS, renderSong } from '../../games/india-traffic/js/audio/music.js';
import { SFX, HORNS, LOOPS } from '../../games/india-traffic/js/audio/sfx.js';
import { VEHICLES } from '../../games/india-traffic/js/vehicles.js';
import * as Rules from '../../games/india-traffic/js/rules.js';

const dt = 1 / 60;
function stage(i, seed = 11 + i) {
  const log = [];
  const g = new Game({ seed, traffic: 50, peds: 8, crew: false, save: { done: (1 << i) - 1 }, onEvent: (t, d) => { if (t === 'missionFail') log.push(d.why); } });
  g.teleport(STORY[i].start.x, STORY[i].start.z, 0);
  return { g, log };
}

test('the job book is well formed and unlocks in order', () => {
  assert.equal(STORY.length, 7);
  STORY.forEach((m, i) => {
    assert.ok(CAST[m.giver]?.tag);
    for (const n of m.needs || []) assert.ok(n < i);
    assert.ok(onRoad(m.start.x, m.start.z) && !pushCircle(m.start.x, m.start.z, 1), m.id);
    for (const [who] of [...m.intro, ...m.outro]) assert.ok(CAST[who]);
    for (const s of m.steps) {
      for (const q of [s.at, s.to, s.spawn, ...(s.drops || [])]) if (q) assert.equal(pushCircle(q.x, q.z, 0.5), null, `${m.id} ${s.t}`);
      for (const r of s.ramps || []) assert.ok(r, 'named ramp exists');
    }
    assert.ok(NEWS[m.id === 'stunt' ? 'single' : m.id], `radio reacts to ${m.id}`);
  });
  const { g } = stage(0);
  assert.deepEqual(g.missions.available(), [0]);
  g.save.done = 1;
  assert.deepEqual(g.missions.available(), [1, 2]);
});

STORY.forEach((m, i) => test(`"${m.title}" can be completed`, () => {
  const why = [];
  for (const seed of [11 + i, 50 + i, 90 + i]) {
    const { g, log } = stage(i, seed);
    const cash = g.save.cash;
    assert.ok(g.missions.start(i));
    const A = new Autopilot(g, { events: false });
    for (let k = 0; k < 60 * 330 && g.missions.cur; k++) g.step(A.step(dt), dt);
    if (g.missions.done(i)) {
      assert.ok(g.save.cash >= cash + m.reward);
      assert.equal(g.police.stars, 0);
      assert.equal(g.noHeat, false);
      assert.equal(g.street.suspended, false);
      return;
    }
    why.push(log[0] || `stuck on "${g.missions.text}"`);
  }
  assert.fail(why.join('; '));
}));

test('failing offers a retry and eases the clock', () => {
  const { g } = stage(0);
  g.missions.start(0);
  g.missions.cur.st.limit = 0.01;
  g.step(NO_INPUT, dt);
  assert.equal(g.missions.cur, null);
  for (let k = 0; k < 70; k++) g.step(NO_INPUT, dt);
  assert.equal(g.context().short, 'Retry');
  g.press('use'); g.step(NO_INPUT, dt);
  assert.ok(g.missions.cur.st.limit > STORY[0].steps[1].limit);
  g.missions.abandon();
  assert.equal(g.missions.retry, null);
});

test('side fares pay on arrival', () => {
  const { g } = stage(1);
  g.teleport(-333, 150, Math.PI);
  assert.equal(g.context().short, 'Fare');
  g.press('use');
  const f = g.missions.fare;
  g.teleport(f.s.x, f.s.z, f.s.a); g.step(NO_INPUT, dt);
  assert.equal(f.stage, 1);
  g.teleport(f.s.x, f.s.z, f.s.a); g.step(NO_INPUT, dt);
  assert.equal(g.save.fares, 1);
  assert.ok(g.save.cash > 500);
});

test('the local crew plays street events with you', () => {
  const g = new Game({ seed: 2, traffic: 30, peds: 0, save: { done: 1 } });
  g.noHeat = true;
  Rules.reschedule(g.street.w, g.street.now, 500, Rules.KIND.MANGO);
  const A = new Autopilot(g, { events: 'always', jobs: false });
  for (let k = 0; k < 60 * 110 && !g.save.events; k++) g.step(A.step(dt), dt);
  assert.equal(g.save.events, 1);
  assert.ok(g.street.w.board.length > 1, 'crew joined in');
});

test('radio and effects synthesize clean audio', () => {
  const check = (b, name) => {
    let peak = 0, bad = 0;
    for (let i = 0; i < b.length; i += 3) { if (!Number.isFinite(b[i])) bad++; else if (Math.abs(b[i]) > peak) peak = Math.abs(b[i]); }
    assert.equal(bad, 0, name);
    assert.ok(peak > 0.01, `${name} is silent`);
  };
  for (const st of STATIONS) { assert.ok(SONGS[st.id]); assert.ok(st.hello.length && st.talk.length && st.songs.length === 2); }
  assert.ok(ADS.length > 5);
  for (const v of VEHICLES) if (v) assert.ok(HORNS[v.horn], v.horn);
  for (const [k, f] of Object.entries({ ...SFX, ...HORNS, ...LOOPS })) check(f(16000, 0), k);
  const s = renderSong('chase', 0, 16000);
  check(s.L, 'chase'); assert.ok(s.L.length > 16000 * 10);
});
