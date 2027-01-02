import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { compile } from './story/compile.mjs';
import { CHAPTERS, SPEAKERS, CALLS } from '../../games/integral-trees/story/script.js';
import { Chapter, autopilot, along, TASKS } from '../../games/integral-trees/core/story.js';
import { STAGES } from '../../games/integral-trees/core/stages.js';
import { place, PLACE_IDS, loreSpots } from '../../games/integral-trees/core/places.js';
import { W, FRAMES, FOES } from '../../games/integral-trees/core/tuning.js';
import { LIMITS } from '../../games/integral-trees/core/save.js';
import { TRACKS } from '../../games/integral-trees/js/tracks.js';
import { ENVS } from '../../games/integral-trees/js/gfx/env.js';
import { envOf, castOf, WAR_CAST } from '../../games/integral-trees/js/scene.js';

const defs = c => c.beats.map(b => ({ ...STAGES[c.n].base, ...STAGES[c.n][b.id], id: b.id }));
function play(c, { dt = 1 / 30, limit = 240, until = () => c.state === 'done', each } = {}) {
  const ev = [];
  while (!until()) {
    autopilot(c, dt); c.sim.step(dt); c.sim.events.length = 0;
    for (const e of c.events.splice(0)) ev.push(e);
    each?.(c);
    if (c.state === 'dead') c.retry();
    assert.ok(c.bt < limit, `stuck in ${c.n}.${c.beat.id}: ${JSON.stringify(c.active.map(t => [t.t, t.n, t.of]))}`);
  }
  return ev;
}

test('the compiled script matches its sources', () => {
  const { chapters, war } = compile();
  assert.deepEqual(chapters, CHAPTERS, 'run node tests/integral-trees/story/compile.mjs'); assert.deepEqual(war, CALLS);
  assert.equal(CHAPTERS.length, 23); assert.equal(STAGES.length, 23);
  CHAPTERS.forEach((c, i) => { assert.equal(c.n, i); assert.ok(c.title && c.blurb); for (const b of c.beats) { assert.ok(b.goal, `${i}.${b.id}`); assert.ok(b.say.length + b.end.length > 0, `${i}.${b.id} is silent`); } });
});

test('every beat is staged with known places, skies, music, arms and foes', () => {
  for (const c of CHAPTERS) {
    for (const k of Object.keys(STAGES[c.n])) assert.ok(k === 'base' || c.beats.some(b => b.id === k), `stray stage ${c.n}.${k}`);
    for (const d of defs(c)) {
      const at = `${c.n}.${d.id}`;
      assert.ok(STAGES[c.n][d.id], at); assert.ok(PLACE_IDS.includes(d.place), at); assert.ok(SPEAKERS[d.as], at);
      assert.ok(TRACKS[d.music], `${at} music`); assert.ok(FRAMES[d.frame || 'flier'], at);
      if (d.env) assert.ok(ENVS[d.env], at);
      for (const k of d.kit || []) assert.ok(W[k], at);
      for (const t of d.do || []) {
        assert.ok(TASKS[t.t], at);
        for (const g of [...(t.waves || []).flat(), ...(t.spawn || [])]) assert.ok(FOES[g[0]], at);
        if (t.t === 'shoot' && !t.begin) assert.ok((d.kit || FRAMES[d.frame || 'flier'].kit || []).length, `${at} needs a weapon`);
        if (FRAMES[d.frame]?.carm) assert.ok((d.kit || []).every(k => FRAMES[d.frame].kit.includes(k)), `${at}: the CARM carries its own arms`);
        if (t.t === 'fight') assert.ok((d.kit || FRAMES[d.frame || 'flier'].kit || []).length, `${at} needs a weapon`);
      }
    }
  }
  for (const id of PLACE_IDS) assert.ok(ENVS[place(id).env], id);
});

test('every body the story calls for has a model', () => {
  const LOOKS = { denisse: 'squad', triunesq: 'squad', raider: 'navy', navysnipe: 'navy2', navyheavy: 'navy2', overseer: 'dloris', red3: 'horse', karal: 'navy', ordon: 'navy2', mark: 'silver' };
  for (const n of [...WAR_CAST, ...CHAPTERS.flatMap(c => castOf(c.n))]) assert.ok(existsSync(new URL(`../../games/integral-trees/assets/cast/${LOOKS[n] || n}.bin`, import.meta.url)), n);
});

for (const C of CHAPTERS) test(`chapter ${C.n}, ${C.title}, plays through and every line is heard`, () => {
  const c = new Chapter(C.n, { pace: 0.5 });
  const ev = play(c, { each: c => { assert.ok(c.me.p.every(Number.isFinite) && c.me.q.every(Number.isFinite)); } });
  const heard = new Set(ev.filter(e => e.k === 'line').map(e => e.line.v));
  for (const b of C.beats) for (const l of [...b.say, ...b.end]) assert.ok(heard.has(l[2]), `${b.id}: "${l[1]}" was never heard`);
  assert.equal(ev.filter(e => e.k === 'beat').length, C.beats.length);
  assert.ok(c.score > 0 && c.score <= LIMITS.score); assert.ok(c.deaths <= 2, `${c.deaths} deaths`);
});

test('play can resume from any beat', () => {
  for (const C of CHAPTERS) C.beats.forEach((b, i) => {
    const c = new Chapter(C.n, { beat: i, quick: true }); c.sim.god = true;
    assert.equal(c.i, i); assert.ok(ENVS[envOf(c)]);
    for (const o of c.sim.bodies) assert.ok(o.p.every(Number.isFinite), `${C.n}.${b.id} ${o.kind}`);
    play(c, { until: () => c.i !== i || c.state === 'done', each: () => { c.sim.god = true; } });
  });
});

test('every hidden record can be found', () => {
  for (const C of CHAPTERS) {
    const seen = new Set();
    C.beats.forEach((_, i) => {
      const c = new Chapter(C.n, { beat: i });
      for (const b of c.sim.bodies) if (b.lore) {
        if (c.me.fixed && c.me.def.fixed) { assert.ok(c.w.clear(c.me.p, b.p)); seen.add(b.key); }
        else if (!c.me.fixed) { assert.ok(c.w.sd(b.p) > 1, b.key); assert.ok(Math.hypot(...b.p.map((v, k) => v - c.w.center[k])) < c.w.radius, `${b.key} lies outside`); seen.add(b.key); }
      }
    });
    for (const l of C.lore) assert.ok(seen.has(`${C.n}.${l.id}`), `${C.n}.${l.id} cannot be reached`);
  }
  const c = new Chapter(1), b = c.sim.bodies.find(b => b.lore);
  c.me.p = [...b.p]; c.sim.step(1 / 30); assert.ok(c.lore.has(b.key));
  assert.ok(!new Chapter(1, { lore: [b.key] }).sim.bodies.some(o => o.key === b.key));
  assert.ok(loreSpots('tuft').length);
});

test('falling retries the moment more gently, and any moment can be skipped', () => {
  const c = new Chapter(1, { beat: 4 });
  c.sim.kill(c.me, null, 'x'); assert.equal(c.state, 'dead');
  c.sim.step(0.1); c.retry(); assert.equal(c.state, 'play'); assert.equal(c.i, 4); assert.ok(c.sim.dmgMul < 1); assert.ok(c.me.alive);
  for (const C of CHAPTERS) {
    const s = new Chapter(C.n, { quick: true });
    for (let n = 0; s.state !== 'done' && n < 20000; n++) { s.skip(); s.skipLine(); s.sim.step(0.1); s.sim.events.length = 0; s.events.length = 0; }
    assert.equal(s.state, 'done', `chapter ${C.n}`);
  }
});

test('dialogue waits its turn, can be skipped, and uses recorded lengths', () => {
  const c = new Chapter(0, { dur: () => 3 });
  for (let i = 0; i < 30; i++) c.sim.step(1 / 30);
  assert.equal(c.line.dur, 3); const first = c.line.v; c.skipLine(); assert.equal(c.line, null);
  for (let i = 0; i < 10; i++) c.sim.step(1 / 30); assert.notEqual(c.line.v, first);
});

test('paths pass through their ends', () => {
  const P = [[0, 0, 0], [10, 5, 0], [20, 0, 5]];
  assert.deepEqual(along(P, 0), P[0]); assert.ok(along(P, 1).every((v, i) => Math.abs(v - P[2][i]) < 1e-9));
});

test('foes that harry the way are marked, bounded and flee when the moment ends', () => {
  const i = CHAPTERS[11].beats.findIndex(b => b.id === 'fall'), c = new Chapter(11, { beat: i });
  c.sim.god = true; let most = 0;
  while (c.state === 'play') {
    c.sim.step(1 / 30); c.sim.events.length = 0; c.events.length = 0;
    const live = c.harriers.filter(b => b.alive && b.team === 1); most = Math.max(most, live.length);
    assert.equal(c.objectives().filter(o => o.kind === 'foe').length, live.length);
  }
  assert.ok(most > 0 && most <= 6, `${most}`);
  assert.ok(!c.sim.bodies.some(b => b.alive && b.team === 1));
});

test('the battle in the background never wounds the player', () => {
  const c = new Chapter(18, { beat: 1 }); c.tasks[0].harry = null;
  const f = c.s.crowd[0]; f.p = [c.me.p[0], c.me.p[1], c.me.p[2] - 10];
  c.sim.shoot(f, 'ebolt', [0, 0, 1]); c.sim.shoot(f, 'epod', [0, 0, 1]);
  for (let i = 0; i < 20; i++) c.sim.stepShots(1 / 30);
  assert.equal(c.me.hp, c.me.max);
});
