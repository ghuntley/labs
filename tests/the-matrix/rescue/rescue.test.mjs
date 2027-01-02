// Rescue act: coverage, carried state, vocabulary and the timing rules of its mechanics.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS } from '../../../games/the-matrix/core/chapters.js';
import { loadChapter, SETS } from '../../../games/the-matrix/core/registry.js';
import { autoplay, makeEnv } from '../../../games/the-matrix/core/headless.js';
import { Game, flush } from '../../../games/the-matrix/core/game.js';
import * as V from '../../../games/the-matrix/core/vocab.js';
import { World } from '../../../games/the-matrix/core/world.js';
import * as C from '../../../games/the-matrix/acts/rescue/common.js';
import * as M from '../../../games/the-matrix/acts/rescue/mech.js';
import * as F from '../../../games/the-matrix/acts/rescue/flight.js';
import { TUNE } from '../../../games/the-matrix/acts/rescue/tuning.js';
import { city, path, ROUTE, APPROACH } from '../../../games/the-matrix/acts/rescue/city.js';
import { sets } from '../../../games/the-matrix/acts/rescue/index.js';

const mine = CHAPTERS.filter(c => c.act === 'rescue');

// A bare game running one async body, stepped by hand.
async function rig(body, o = {}) {
  const g = new Game(makeEnv(), { headless: true, quiet: true, ...o });
  const out = { g, done: false, value: undefined };
  await g.start({ id: 'rig', lines: {}, beats: [{ id: 'b', set: o.set || 'greybox', async run(g) { out.value = await body(g); out.done = true; await g.until(() => false); } }] });
  out.run = async (sec, each) => { for (let i = 0; i < Math.round(sec * 60); i++) { each?.(g, i); g.step(1 / 60); await flush(); } };
  await out.run(0.05);
  return out;
}

test('beats cover each chapter\'s film range without gaps', async () => {
  for (const c of mine) {
    const ch = await loadChapter(c.id); let t = c.film[0];
    for (const b of ch.beats) { assert.ok(b.title, b.id); assert.equal(b.film[0], t, `${c.id}/${b.id} starts at ${t}`); assert.ok(b.film[1] > t); t = b.film[1]; }
    assert.equal(t, c.film[1], c.id);
  }
});

test('every line is reachable and every id used is in the vocabulary', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const dir = new URL('../../../games/the-matrix/acts/rescue/', import.meta.url);
  const src = readdirSync(dir).filter(f => f.endsWith('.js')).map(f => readFileSync(new URL(f, dir), 'utf8')).join('\n');
  for (const c of mine) for (const id of Object.keys((await loadChapter(c.id)).lines)) assert.ok(src.includes(`'${id}'`), `line ${id} is never spoken`);
  const check = (re, list, what) => { for (const m of src.matchAll(re)) assert.ok(list.includes(m[1]), `${what} ${m[1]}`); };
  check(/g\.sfx\('(\w+)'/g, V.SFX, 'sfx');
  check(/g\.fx\('(\w+)'/g, V.FX, 'fx');
  check(/g\.emit\('(\w+)'/g, V.EMITTERS, 'emitter');
  check(/g\.music\('(\w+)'/g, V.MUSIC, 'music');
  check(/g\.ambience\('(\w+)'/g, V.AMBIENCE, 'ambience');
  check(/\.emote\('(\w+)'/g, V.FACES, 'face');
  check(/\.effect\('(\w+)'/g, V.BODY_FX, 'body fx');
  check(/\.(?:anim|pose)\('(\w+)'/g, Object.keys(V.CLIPS), 'clip');
  for (const c of mine) { const ch = await loadChapter(c.id); for (const k of ch.clips || []) assert.ok(V.CLIPS[k], k); for (const k of ch.fx || []) assert.ok(V.FX.includes(k), k); }
});

test('chapters play through using only known effects and sounds', async () => {
  const bad = new Set();
  for (const c of mine) {
    const r = await autoplay(c.id, { quick: true, each(g) {
      g.tap ||= e => {
        if (e.type === 'sfx' && !V.SFX.includes(e.name)) bad.add('sfx ' + e.name);
        if (e.type === 'fx' && !V.FX.includes(e.name)) bad.add('fx ' + e.name);
        if (e.type === 'emit' && !V.EMITTERS.includes(e.name)) bad.add('emitter ' + e.name);
      };
      for (const v of [...g.cam.pos, ...g.cam.look]) assert.ok(Number.isFinite(v), `${c.id} camera in beat ${g.beat}`);
      for (const a of g.actors.values()) assert.ok(a.pos.every(Number.isFinite) && Number.isFinite(a.yaw), `${c.id} ${a.id}`);
    } });
    assert.equal(r.state, 'done');
  }
  assert.deepEqual([...bad], []);
});

// Records every place the autopilot had to teleport because it could not walk there.
function watchWalks(stuck) {
  return g => {
    if (g.walkWatched) return; g.walkWatched = true;
    const walk = g.botWalk.bind(g);
    g.botWalk = (target, t, run) => {
      const a = g.player, before = a?.teleported; walk(target, t, run);
      if (a && a.teleported !== before) stuck.push(`${g.chapter.id}/${g.chapter.beats[g.beat].id}: ${g.ui.objective || target?.id || target} (ctrl ${g.ctrl}, mode ${a.mode})`);
    };
  };
}

test('cutscenes can be skipped and every objective can be walked to', async () => {
  for (const c of mine) {
    const stuck = [];
    const r = await autoplay(c.id, { autoSkip: true, limit: 200, each: watchWalks(stuck) });
    assert.deepEqual(stuck, []);
    assert.ifError(r.error); assert.deepEqual(r.warnings, []);
    assert.equal(r.state, 'done', `${c.id} stopped in ${r.beat}: ${r.reason || JSON.stringify(r.stuck)}`);
  }
});

test('the loadout travels in g.carry and falls back without it', async () => {
  const carry = {};
  const plan = await loadChapter('plan');
  await autoplay(plan, { quick: true, carry, beat: plan.beats.findIndex(b => b.id === 'guns') });
  assert.equal(carry.rescue.loadout, 'dual_smg'); assert.equal(carry.rescue.edge, 'vest'); assert.equal(typeof carry.rescue.will, 'number');

  let weapon, hp, asked = false;
  await autoplay('lobby', { quick: true, single: true, carry: { rescue: { loadout: 'shotgun', edge: 'boots' } }, each(g) { if (g.ui.choices) asked = true; if (g.combat.enc) { weapon = g.player.weapon; hp = g.player.maxHp; } } });
  assert.equal(asked, false); assert.equal(weapon, 'shotgun'); assert.equal(hp, 100);

  await autoplay('lobby', { quick: true, single: true, each(g) { if (g.ui.choices) asked = true; } });
  assert.equal(asked, true, 'a cold start offers the choice');

  const bare = { vars: {} };
  assert.equal(C.loadout(bare).weapon, 'dual_smg'); assert.equal(C.hasLoadout(bare), false);
  C.setLoadout(bare, 'rifle', 'focus'); assert.equal(C.loadout(bare).weapon, 'rifle'); assert.equal(C.loadout(bare).stunt, 0.5);
  assert.equal(C.loadout({ vars: {}, carry: { rescue: { loadout: 'nonsense' } } }).weapon, 'dual_smg');
});

test('anchors stand on clear floor', () => {
  for (const id of ['gov-lobby', 'gov-roof', 'gov-office']) {
    const w = new World(sets[id]);
    for (const [k, a] of Object.entries(sets[id].anchors)) {
      if (/chair|seat/.test(k)) continue;
      assert.ok(w.ground(a[0], a[1], a[2]), `${id}.${k} has floor`);
      assert.equal(w.collide([a[0], a[1], a[2]], 0.25), null, `${id}.${k} is inside a collider`);
    }
  }
  assert.ok(SETS['neb-core'].anchors.chair1);
});

test('flight corridors stay clear of towers', () => {
  for (const [pts, pad] of [[ROUTE, 14], [APPROACH.slice(0, 5), 14]]) {
    const P = path(pts);
    for (let s = 0; s < P.len; s += 5) {
      const [x, y, z] = P.at(s);
      for (const b of city()) if (Math.abs(x - b.x) < b.w / 2 + pad && Math.abs(z - b.z) < b.d / 2 + pad) assert.ok(b.top < y - 15, `${b.id} blocks the route at ${s}`);
    }
  }
});

test('activities expose their painter to the HUD', async () => {
  const r = await rig(g => M.timing(g, ['A']));
  assert.equal(typeof r.g.ui.activity.draw, 'function');
});

test('timing: a press inside the gate counts, outside widens it after misses', async () => {
  const r = await rig(g => M.timing(g, ['A', 'B']));
  const s = r.g.ui.activity; await r.run(0.4);
  const w0 = s.width;
  for (let i = 0; i < TUNE.assistAfterMisses; i++) { s.gate = s.x > 0.5 ? 0.1 : 0.9; s.ph = s.x > 0.5 ? Math.PI / 2 : -Math.PI / 2; s.gate = s.x > 0.5 ? 0.1 : 0.9; r.g.input.tap('interact'); await r.run(0.25); }
  assert.equal(s.i, 0); assert.ok(s.width > w0);
  for (let i = 0; i < 2; i++) { s.gate = 0.5 + 0.5 * Math.sin(s.ph); r.g.input.tap('interact'); await r.run(0.25); }
  assert.equal(r.done, true);
});

test('dodge: leaning in the window scores, waiting it out misses', async () => {
  const r = await rig(g => M.dodge(g, { cues: [[1, 0], [-1, 0]] }));
  const s = r.g.ui.activity;
  await r.run(0.6); assert.ok(s.cue);
  await r.run(0.3, g => { g.input.mx = 1; }); assert.deepEqual(s.res, [true]);
  r.g.input.mx = 0;
  await r.run(0.7 + TUNE.dodgeTelegraphSec + TUNE.dodgeWindowSec + 1);
  assert.equal(r.value, 1);
});

test('resist fails when ignored and holds when steered', async () => {
  const idle = await rig(g => M.resist(g, { dur: 60 }));
  await idle.run(40, g => { g.input.mx = 1; });
  assert.equal(idle.g.state, 'failed');
  const bot = await rig(g => M.resist(g, { dur: 8 }), { auto: true });
  await bot.run(9); assert.ok(bot.done && bot.value.low > 0.5);
});

test('strain: mashing fills, holding alone does not unless assist is on', async () => {
  const a = await rig(g => M.strain(g, { fill: true, presses: 5, drain: 0.1 }));
  a.g.input.press('interact'); await a.run(2); assert.equal(a.done, false);
  await a.run(1.5, (g, i) => { if (i % 6 === 0) g.input.tap('interact'); }); assert.equal(a.done, true);
  const b = await rig(g => M.strain(g, { fill: true, presses: 5, drain: 0.1 }), { autoMash: true });
  b.g.input.press('interact'); await b.run(2); assert.equal(b.done, true);
  const c = await rig(g => M.strain(g, { dur: 10, fail: 'dropped' }));
  await c.run(6); assert.equal(c.g.state, 'failed');
});

test('minigun overheats under sustained fire and recovers', async () => {
  const r = await rig(g => {
    const h = C.fresh(g, 'heli', { rotor: 1 }); const { neo } = C.crew(g, h);
    const a = g.spawn('x', 'soldier', [3, 0, 2]);
    return F.minigun(g, h, neo, { waves: [() => [{ a, hp: 1e9, spots: [[3, 0, 2]] }]] });
  }, { set: 'gov-air' });
  const s = r.g.ui.activity; s.p = 0.2; s.y = 0.4;
  r.g.input.press('attack');
  await r.run(TUNE.gunSpinUpSec * 0.5); assert.equal(s.firing, false, 'barrels spin up first');
  await r.run(1 / TUNE.gunHeatPerSec + 0.6); assert.ok(s.over > 0);
  r.g.input.release('attack'); await r.run(TUNE.gunOverheatSec + 0.2); assert.ok(s.over <= 0 && s.heat < 0.7);
});

test('helicopter frame matches the view transform', () => {
  const h = { pos: [10, 0, 0], rot: [0, Math.PI / 2, 0] };
  const p = C.heliPoint(h, [0, 0, 1]); assert.ok(Math.abs(p[0] - 11) < 1e-9 && Math.abs(p[2]) < 1e-9);
  const q = C.heliPoint(h, [-1, 0, 0]); assert.ok(Math.abs(q[2] - 1) < 1e-9, 'starboard faces +Z when heading east');
});
