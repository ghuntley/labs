import test from 'node:test';
import assert from 'node:assert/strict';
import { SFX, build, cues, caption, LADDER } from '../../games/bunker-crawl/js/sfx.js';
import { render, RATE, BPM, BARS } from '../../games/bunker-crawl/js/score.js';
import { createGame, step } from '../../games/bunker-crawl/js/sim.js';
import { createHero, autoBuild, randomLook } from '../../games/bunker-crawl/js/hero.js';
import { createBot, drive } from '../../games/bunker-crawl/js/bot.js';
import { heroModel } from '../../games/bunker-crawl/js/models.js';
import { foeModel, hasModel } from '../../games/bunker-crawl/js/foes.js';
import { buildWorld } from '../../games/bunker-crawl/js/world.js';
import { genLevel } from '../../games/bunker-crawl/js/level.js';
import { ENEMIES } from '../../games/bunker-crawl/js/bestiary.js';
import { LOOK, LOOK_KEYS, PETS } from '../../games/bunker-crawl/js/content.js';
import { Pose } from '../../games/bunker-crawl/js/rig.js';
import { animate, newAnim, play } from '../../games/bunker-crawl/js/anim.js';
import { ACTS } from '../../games/bunker-crawl/js/live.js';
import { m4 } from '../../games/bunker-crawl/js/gl.js';
import { rng } from '../../games/bunker-crawl/js/util.js';

const level = b => { let peak = 0, sum = 0; for (const v of b) { if (!Number.isFinite(v)) return null; peak = Math.max(peak, Math.abs(v)); sum += v * v; } return { peak, rms: Math.sqrt(sum / b.length) }; };

test('sound effects are finite, audible and unclipped', () => {
  for (const n in SFX) { const l = level(build(n)); assert.ok(l && l.peak > 0.1 && l.peak <= 1 && l.rms > 0.005, `${n} ${JSON.stringify(l)}`); }
});

test('game events map to real sounds', () => {
  const heard = new Set();
  for (const cls of [0, 1, 3, 4]) {
    const h = createHero({ cls }); h.lv = 12; autoBuild(h, cls % 3);
    const g = createGame(h, { floor: 3, seed: 4, small: true, god: true }), b = createBot();
    for (let i = 0; i < 60 * 60 && !g.done; i++) { drive(b, g); step(g); for (const e of g.events.splice(0)) { caption(e); for (const [n, gain, rate] of cues(e)) { assert.ok(SFX[n], n); assert.ok(gain > 0 && rate > 0.4 && rate < 4); heard.add(e.type); } } }
  }
  for (const t of ['cast', 'hit', 'kill', 'windup', 'pickup']) assert.ok(heard.has(t), t);
  for (const type of ['levelup', 'rampage', 'rampageReady', 'bossdead', 'phase', 'cleared', 'locked', 'down', 'revive', 'flask', 'perfect', 'shrine', 'note', 'implant', 'full', 'rally', 'emote', 'crew', 'descend', 'streak', 'proc'])
    for (const [n] of cues({ type })) assert.ok(SFX[n], n);
  assert.ok(cues({ type: 'chain', n: 3 })[0][2] > cues({ type: 'chain', n: 1 })[0][2]);
  assert.ok(LADDER.length > 5);
});

test('score layers line up', () => {
  const want = Math.round((60 / BPM) * 4 * BARS * RATE);
  for (const s of ['camp', 'base', 'fight']) {
    const [L, R] = render(s), l = level(L);
    assert.equal(L.length, R.length); if (s !== 'camp') assert.equal(L.length, want);
    assert.ok(l && l.peak <= 1 && l.rms > 0.03 && l.rms < 0.5, `${s} ${JSON.stringify(l)}`);
  }
});

const sane = (m, what) => { assert.ok(m.n > 0 && m.ni > 0, what); for (let i = 0; i < m.n * 20; i++) if (!Number.isFinite(m.v[i])) assert.fail(`${what}: bad vertex`); };

test('every model builds cleanly and animates', () => {
  const kinds = [...ENEMIES.map(e => e.look), ...PETS.filter(p => p.id !== 'none').map(p => p.id), 'raccoon', 'pigeon', 'dove', 'goose', 'turret', 'turret-flame', 'turret-tesla', 'decoy', 'shelter'];
  const pose = (m, acts) => {
    const P = new Pose(m.sk), A = newAnim(1), out = new Float32Array(m.sk.n * 12);
    for (const a of acts) { play(A, a, 0.4); for (let i = 0; i < 4; i++) (m.anim || animate)(P, A, 0.08, { speed: 1, hold: m.hold, style: m.style }); P.solve(m4.id()); P.write(out, 0); assert.ok(out.every(Number.isFinite)); }
    A.die = 0; for (let i = 0; i < 10; i++) (m.anim || animate)(P, A, 0.1, { speed: 0 }); P.solve(m4.id()); P.write(out, 0); assert.ok(out.every(Number.isFinite));
  };
  for (const k of kinds) { assert.ok(hasModel(k), k); const m = foeModel(k); sane(m.mesh, k); pose(m, ['hit', 'punch']); }
  const R = rng(1);
  for (let i = 0; i < 14; i++) {
    const look = randomLook(R, i % 6); for (const k of LOOK_KEYS) look[k] = i % LOOK[k].opts.length;
    const m = heroModel(i % 6, look, { weapon: i, offhand: i % 8, rarity: i % 6 }, 0.5); sane(m.mesh, 'hero ' + i);
    if (i < 2) pose(m, ACTS);
  }
});

test('each stratum builds geometry and baked light', () => {
  for (const f of [1, 4, 7, 12]) { const w = buildWorld(genLevel(3, f, { small: true }), 'low'); assert.ok(w.chunks.length && w.lights.length); for (const c of w.chunks) sane(c.mesh, 'chunk'); assert.ok(w.maps.light.some((v, i) => i % 4 === 0 && v > 20)); }
});
