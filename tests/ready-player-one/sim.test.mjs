import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../../games/ready-player-one/core/sim.js';
import { Layout } from '../../games/ready-player-one/core/layout.js';
import { T, FEEL, gravity, jumpSpeed } from '../../games/ready-player-one/core/tuning.js';
import { GAMES, createGame, botInput } from '../../games/ready-player-one/core/arcade.js';
import { ABILITIES, FOES } from '../../games/ready-player-one/core/data.js';
import { Cues, LOOPS, scoreFor, ambienceFor } from '../../games/ready-player-one/js/cues.js';
import { SFX } from '../../games/ready-player-one/js/synth.js';
import { shapeStick, ACTIONS, DEFAULT_KEYS } from '../../games/ready-player-one/js/input.js';
import { Game, saveAt } from '../../games/ready-player-one/core/game.js';
import { Bot } from '../../games/ready-player-one/core/bot.js';
import { ZONES } from '../../games/ready-player-one/core/zones.js';
import { existsSync } from 'node:fs';

const H = 1 / 60;
function arena(o = {}) {
  const L = new Layout('test', { r: 100, ...o }); L.start(0, 0, 0);
  return new Sim(L, { lvl: 80, eq: [0, 0], perks: Array(8).fill(0), has: () => false }, { seed: 3 });
}
const run = (s, sec, inp = {}, h = H) => { for (let i = 0; i < Math.round(sec / h); i++) s.step(h, inp); };
const kinds = s => s.events.map(e => e.k);

test('jump height follows the tuning at any step rate', () => {
  assert.ok(Math.abs(jumpSpeed() ** 2 / (2 * gravity()) - T.jumpHeightM) < 1e-9);
  for (const hz of [30, 60, 144]) {
    const s = arena(); s.step(1 / hz, { jump: true, jumpHeld: true }); let top = 0;
    for (let i = 0; i < hz * 1.5; i++) { s.step(1 / hz, { jumpHeld: true }); top = Math.max(top, s.p.y); }
    assert.ok(Math.abs(top - T.jumpHeightM) < 0.2, `${hz} Hz: ${top}`); assert.ok(s.p.ground);
  }
  const s = arena(); s.step(H, { jump: true, jumpHeld: true }); let top = 0;
  for (let i = 0; i < 90; i++) { s.step(H, {}); top = Math.max(top, s.p.y); }
  assert.ok(top < T.jumpHeightM * 0.6, 'a tap is a short hop');
});

test('coyote time and jump buffering', () => {
  const ledge = late => { const s = arena(); run(s, 0.1); s.p.y = 5; s.p.ground = false; run(s, late); s.events.length = 0; s.step(H, { jump: true, jumpHeld: true }); return kinds(s).includes('jump'); };
  assert.ok(ledge(T.coyoteTimeS * 0.5)); assert.ok(!ledge(T.coyoteTimeS * 1.6));
  const early = lead => { const s = arena(); s.p.y = 3; s.p.ground = false; s.p.coyote = 0; s.p.vy = -10; s.p.y = 10 * lead; s.step(H, { jump: true }); run(s, 0.5, { jumpHeld: true }); return kinds(s).includes('jump'); };
  assert.ok(early(0.06)); assert.ok(!early(0.4));
  const s = arena(); s.step(H, { jump: true, jumpHeld: true }); s.events.length = 0; s.step(H, { jump: true, jumpHeld: true });
  assert.ok(!kinds(s).includes('jump'), 'no double jump');
});

test('movement reaches speed quickly and stops quicker', () => {
  const s = arena(); run(s, 0.2, { mz: 1 }); assert.ok(Math.abs(s.p.speed - T.runSpeedMps) < 0.01);
  run(s, 0.15, {}); assert.equal(s.p.speed, 0);
  run(s, 0.3, { mz: 1, sprint: true }); assert.ok(Math.abs(s.p.speed - T.sprintSpeedMps) < 0.01);
});

test('melee combos, buffered actions and refusals', () => {
  const s = arena(), e = s.spawn('golem', 0, 2.5, { exact: 1, hpK: 20 }); e.cd = 99;
  run(s, 1.5, { fire: true });
  assert.ok(e.hp < e.max); assert.ok(s.events.some(v => v.k === 'swing' && v.fin));
  const b = arena(); b.step(H, { fire: true }); b.step(H, { press: 'a0' }); run(b, 0.4);
  assert.ok(kinds(b).includes('cast'), 'buffered ability fires after the strike');
  b.step(H, { press: 'a0' }); run(b, 0.3); assert.ok(kinds(b).includes('deny'));
  b.events.length = 0; b.step(H, { press: 'heal' }); assert.deepEqual(kinds(b), ['deny']);
  const c = arena(); c.step(H, { fire: true, tap: 'attack' }); c.step(H, { shoot: true, tap: 'shoot' }); run(c, 0.4);
  assert.equal(kinds(c).filter(k => k === 'shoot').length, 1, 'a click during a strike still fires');
  c.events.length = 0; c.stop = 0.05; c.step(H, { fire: true, tap: 'attack' }); run(c, 0.3);
  assert.equal(kinds(c).filter(k => k === 'swing').length, 1, 'a click during hit stop still lands');
});

test('every ability hurts', () => {
  ABILITIES.forEach((ab, i) => {
    const s = arena(), e = s.spawn('golem', 0, ab.kind === 'nova' ? 3 : 8, { exact: 1, hpK: 20 }); e.cd = 99;
    s.step(H, { press: 'a' + i, aim: 0 }); run(s, 2.5);
    assert.ok(e.hp < e.max, ab.id);
  });
});

test('dodging avoids telegraphs and a late dodge is perfect', () => {
  const s = arena(), e = s.spawn('orc', 0, 3, { exact: 1 }); e.cd = 99;
  s.hazard(e, { x: 0, z: 0, r: 3, dur: 0.15 });
  s.step(H, { press: 'dodge' }); run(s, 0.3);
  assert.equal(s.p.hp, s.st.hp); assert.ok(kinds(s).includes('perfect'));
  const t = arena(), f = t.spawn('orc', 0, 3, { exact: 1 }); f.cd = 99;
  t.hazard(f, { x: 0, z: 0, r: 3, dur: 0.2 }); run(t, 0.3);
  assert.ok(t.p.hp < t.st.hp);
  const hp = t.p.hp; assert.equal(t.hurt(50, f), false, 'mercy window'); assert.equal(t.p.hp, hp);
  t.step(H, { press: 'heal' }); assert.equal(t.p.heals, t.st.heals - 1); assert.ok(t.p.hp > hp);
});

test('attack tokens cap simultaneous attackers; death respawns', () => {
  const s = arena(); s.god = true;
  for (let i = 0; i < 8; i++) s.spawn('orc', Math.sin(i) * 6, Math.cos(i) * 6, { exact: 1, aggro: 1 });
  let most = 0; for (let i = 0; i < 600; i++) { s.step(H, {}); most = Math.max(most, s.ents.filter(e => e.st === 'wind').length); }
  assert.ok(most > 0 && most <= T.meleeTokens + 1, String(most));
  const d = arena(); d.hurt(1e6, null, true); assert.ok(d.p.dead > 0); run(d, T.respawnS + 0.1); assert.equal(d.p.hp, d.st.hp); assert.ok(kinds(d).includes('respawn'));
});

test('every foe can fight', () => {
  for (const [id, f] of Object.entries(FOES)) {
    if (f.giant) continue;
    const s = arena(); s.god = true; const e = s.spawn(id, 0, 8 + f.r, { exact: 1, aggro: 1 });
    run(s, 8, {}, 1 / 30); assert.ok(e.act > 0, id);
  }
});

test('a giant can walk out of the danger zones aimed at it', () => {
  for (const [id, f] of Object.entries(FOES)) {
    if (!f.giant) continue;
    const s = arena({ r: 600, giant: 10 }); s.god = true; s.spawn(id, 0, 60 + f.r, { exact: 1, aggro: 1 });
    const speed = T.giantSpeedMps * 10 / 8; let seen = 0;
    for (let i = 0; i < 30 * 40; i++) {
      s.step(1 / 30, {});
      for (const e of s.events.splice(0)) {
        if (e.k !== 'warn') continue; seen++; const h = e.h;
        const out = h.shape === 'line' ? h.w / 2 : h.shape === 'circle' && Math.hypot(h.x - s.p.x, h.z - s.p.z) < 1 ? h.r : 0;
        assert.ok(out / speed < h.dur - 0.25, `${id} ${h.src.move || 'slam'}: ${out.toFixed(0)} m in ${h.dur} s`);
      }
    }
    assert.ok(seen > 0 || f.ai === 'ranged', id);
  }
});

test('feel switches exist for the main patterns', () => { for (const k of ['coyote', 'buffer', 'hitStop', 'magnet', 'tokens', 'shake']) assert.equal(typeof FEEL[k], 'boolean'); });

test('every arcade game can be won', () => {
  for (const id in GAMES) for (const o of [{}, { easy: 1 }]) {
    const g = createGame(id, { ...o, seed: 2 }); let n = 0;
    while (!g.over && n++ < 60 * 300) { g.tick(H, botInput(g)); for (const c of new Cues().arcade(g.sfx)) assert.ok(SFX[c.name], c.name); g.sfx.length = 0; }
    assert.ok(g.won, `${id} ${JSON.stringify(o)}: ${g.msg}`);
  }
  const g = createGame('tempest', { target: 728329, seed: 2 }); let n = 0;
  while (!g.over && n++ < 60 * 300) g.tick(H, botInput(g));
  assert.ok(g.won && g.score > 728329);
});

test('controls', () => {
  assert.deepEqual(shapeStick(0.1, 0.1), [0, 0]); assert.ok(Math.abs(shapeStick(1, 0)[0] - 1) < 1e-9);
  const all = Object.values(DEFAULT_KEYS).flat(); assert.equal(new Set(all).size, all.length);
  for (const [a] of ACTIONS) assert.ok(DEFAULT_KEYS[a], a);
});

test('sound cues and music exist', () => {
  const seen = new Set(), c = new Cues();
  for (const ch of [8, 17, 35]) {
    const g = new Game(saveAt(ch), { crowd: 0, god: true, quick: true }); g.start(); const b = new Bot({ skipGames: true });
    while (g.cur.ch === ch) { g.step(1 / 30, b.input(g, 1 / 30)); for (const q of c.frame(g, g.events, 1 / 30)) { assert.ok(SFX[q.name], q.name); seen.add(q.name); } assert.ok(LOOPS[scoreFor(g)]); g.events.length = 0; }
  }
  assert.ok(seen.size > 15);
  for (const id in ZONES) { const g = { sim: { L: { music: 'explore', fx: [], ...ZONES[id] }, p: {}, ents: [] }, cur: {} }; assert.ok(LOOPS[scoreFor(g)]); assert.ok(SFX[ambienceFor(g)[0]]); }
  for (const n in LOOPS) assert.ok(existsSync(new URL(`../../games/ready-player-one/assets/music/${n}.mp3`, import.meta.url)), n);
  for (const n of ['ui', 'hit0', 'coin', 'a_win']) { const b = SFX[n](); assert.ok(b.length && b.every(Number.isFinite)); }
});
