// Rescue act: coverage, carried state, vocabulary and the timing rules of its mechanics.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS } from '../../../games/the-matrix/core/chapters.js';
import { loadChapter, SETS } from '../../../games/the-matrix/core/registry.js';
import { autoplay, makeEnv } from '../../../games/the-matrix/core/headless.js';
import { Game, flush, lineSeconds } from '../../../games/the-matrix/core/game.js';
import * as V from '../../../games/the-matrix/core/vocab.js';
import { World } from '../../../games/the-matrix/core/world.js';
import * as C from '../../../games/the-matrix/acts/rescue/common.js';
import * as M from '../../../games/the-matrix/acts/rescue/mech.js';
import * as F from '../../../games/the-matrix/acts/rescue/flight.js';
import { TUNE } from '../../../games/the-matrix/acts/rescue/tuning.js';
import { city, path, ROUTE, APPROACH } from '../../../games/the-matrix/acts/rescue/city.js';
import * as H from '../../../games/the-matrix/acts/rescue/hud.js';
import { ACTIONS } from '../../../games/the-matrix/core/input.js';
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
  check(/\.effect\('(\w+)'/g, [...V.BODY_FX, 'coatOpen', 'coatPart'], 'body fx');   // coatOpen and coatPart are cast extras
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

test('lines voiced half again as long are never cut off', async () => {
  for (const c of mine) {
    const ch = await loadChapter(c.id), clipped = [];
    let cur = null, beat = '';
    const done = () => { if (cur && cur.t < cur.dur - 0.1) clipped.push(`${c.id}/${beat}: ${cur.id} cut at ${cur.t.toFixed(1)} of ${cur.dur.toFixed(1)} s`); cur = null; };
    const event = Game.prototype.event;
    Game.prototype.event = function (type, d) {
      if (type === 'beat') beat = d.id;
      else if (type === 'line' && !d.line.bark) { done(); cur = d.line; }
      else if ((type === 'lineEnd' && d.line === cur) || type === 'lineStop') done();
      return event.call(this, type, d);
    };
    try {
      const r = await autoplay(ch, { env: { voice: (id, l) => (id === c.id && ch.lines[l] ? lineSeconds(ch.lines[l].text) * 1.5 : 0) } });
      assert.equal(r.state, 'done', c.id);
    } finally { Game.prototype.event = event; }
    assert.deepEqual(clipped, []);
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

test('every beat asks something of the player', async () => {
  for (const c of mine) {
    const ch = await loadChapter(c.id), seen = new Set();
    await autoplay(c.id, { quick: true, each(g) { if (!g.cine && g.tasks.some(t => /activity|qte|choose|reach|interact|fight/.test(t.kind || '') || g.combat?.enc)) seen.add(g.beat); } });
    assert.deepEqual(ch.beats.filter((b, i) => !seen.has(i)).map(b => b.id), [], c.id);
  }
});

test('lobby openings keep the camera clear of heads', async () => {
  for (const beat of [1, 2]) {
    let worst = 9;
    await autoplay('lobby', { beat, single: true, limit: 8, each(g) {
      if (g.realTime < 0.2 || g.cam.mode === 'custom') return;
      for (const a of g.actors.values()) if (a.visible && a.alive && (g.cine || a === g.player)) worst = Math.min(worst, C.dist(g.cam.pos, C.headOf(a)));
    } });
    assert.ok(worst > 1.2, `beat ${beat}: camera came within ${worst.toFixed(2)} m of a head`);
  }
});

// A canvas stand-in that records the text drawn.
function fakeCanvas() {
  const text = [], grad = { addColorStop() {} };
  const c = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'fillText' ? s => text.push(String(s)) : k === 'measureText' ? s => ({ width: String(s).length * 7 }) : /Gradient/.test(k) ? () => grad : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  return { c, text };
}

test('HUD hints name the control bound on the current device', async () => {
  const { readFileSync } = await import('node:fs');
  for (const f of ['flight.js', 'mech.js', 'hud.js', 'plan.js', 'lobby.js', 'helicopter.js', 'bullet-time.js']) {
    const src = readFileSync(new URL(`../../../games/the-matrix/acts/rescue/${f}`, import.meta.url), 'utf8');
    for (const m of src.matchAll(/(?:sub|title)\b[^\n]*/g)) for (const t of m[0].matchAll(/['`][^'`]*\{(\w+)\}[^'`]*['`]/g)) for (const k of t[0].matchAll(/(?<!\$)\{(\w+)\}/g)) assert.ok(k[1] === 'move' || ACTIONS.includes(k[1]), `${f}: {${k[1]}}`);
  }
  const r = await rig(g => M.volley(g, {}));
  r.g.input.device = 'touch'; r.g.input.namer = a => ({ attack: 'Act', special: 'Power', move: 'left stick' })[a];
  assert.equal(H.key(r.g, 'special'), 'Power'); assert.equal(H.key(r.g, 'move'), 'Stick');
  const { c, text } = fakeCanvas(); r.g.ui.activity.draw(c, 1280, 720, r.g.ui.activity, r.g);
  assert.ok(text.includes('Act')); assert.ok(!text.some(t => /\{|Fire\b/.test(t)), text.join('|'));
});

test('every HUD painter runs through a playthrough', async () => {
  const kinds = new Set(); let n = 0;
  for (const c of mine) await autoplay(c.id, { quick: true, each(g) {
    if (n++ % 4) return;
    const s = g.ui.activity, sc = g.ui.screen;
    for (const [w, h] of [[1280, 720], [390, 780]]) {
      if (s?.draw) { kinds.add(s.kind); s.draw(fakeCanvas().c, w, h, s, g); }
      if (sc?.paint) { kinds.add(sc.kind); sc.paint(fakeCanvas().c, w, h, sc, g); }
    }
  } });
  for (const k of ['resist', 'timing', 'dodge', 'volley', 'search', 'track', 'strain', 'ride', 'flight', 'hover', 'minigun', 'sprint', 'drag']) assert.ok(kinds.has(k), k);
});

test('a free mouse aims the door gun under the pointer', async () => {
  const r = await rig(g => {
    const h = C.fresh(g, 'heli', { rotor: 1 }); const { neo } = C.crew(g, h);
    const a = g.spawn('x', 'soldier', [3, 0, 2]);
    return F.minigun(g, h, neo, { waves: [() => [{ a, hp: 1e9, spots: [[3, 0, 2]] }]] });
  }, { set: 'gov-air' });
  const s = r.g.ui.activity; s.view = { w: 1280, h: 720, free: true };
  r.g.input.ax = 0.3; r.g.input.ay = 0.1; r.g.input.lookX = 0.01;
  await r.run(1.5);
  const p = H.project(r.g, s.aim, 1280, 720);
  assert.ok(Math.abs(p[0] - 640 * 1.3) < 20 && Math.abs(p[1] - 360 * 0.9) < 20, `reticle at ${p}`);
});

test('helicopter: the rotor ambience returns after the approach', async () => {
  const r = await autoplay('helicopter', { quick: true, single: true });
  assert.equal(r.beat, 'minigun');
  assert.equal(r.game.ambId, 'helicopter');
});

test('scripted shots keep the camera out of Neo', async () => {
  for (const [id, beat] of [['plan', 'breaking-in'], ['lobby', 'elevator']]) {
    const ch = await loadChapter(id); let near = Infinity;
    await autoplay(ch, { beat: ch.beats.findIndex(b => b.id === beat), single: true, quick: true, each(g) {
      const p = g.player, c = g.cam;
      if (p?.visible && g.cine && c.mode === 'shot' && !c.blend && c.pos[1] < p.pos[1] + p.height) near = Math.min(near, Math.hypot(c.pos[0] - p.pos[0], c.pos[2] - p.pos[2]));
    } });
    assert.ok(near > 0.3, `${id}/${beat}: camera ${near.toFixed(2)} m from Neo's centre`);
  }
});
