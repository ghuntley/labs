// Every act 3 mechanic can be finished with touch controls alone, on a phone held either way,
// and its overlay keeps words out of the middle of the screen in every state.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, flush } from '../../../games/the-matrix/core/game.js';
import { makeEnv, autoplay } from '../../../games/the-matrix/core/headless.js';
import * as P from '../../../games/the-matrix/acts/betrayal/play.js';
import { D, visibleX, project } from '../../../games/the-matrix/acts/betrayal/draw.js';
import { recorder, problems, SIZES } from '../tools/overlay.mjs';
import { npc, seat } from '../../../games/the-matrix/acts/betrayal/lib.js';

const clamp = v => Math.max(-1, Math.min(1, v));
const steer = (s, x, y) => ({ mx: clamp((x - s.x) * 6), my: clamp((y - s.y) * 6) });

// Each entry starts a mechanic and plays it using only the stick and the buttons it offers.
const CASES = {
  drop: [g => P.phoneDrop(g, [g.spawn('w', 'apoc', [1, 0, 0])], g.player), s => ({ hold: s.phase === 'safe' && 'interact' })],
  look: [g => P.lookAround(g, [0, 1.6, 0], { targets: [{ pos: [-3, 2, 3], label: 'Noodle shop', must: true, live: true }], text: 'Watch the city go by', sub: 'Find the places you remember' }),
    s => ({ mx: clamp((s.yaw + Math.PI / 4) * 4), my: clamp((0.09 - s.pitch) * 4) })],
  spoon: [g => P.bendSpoon(g), s => ({ mx: clamp((P.swayAt(s.t + 0.1) - s.x) * 6) })],
  hands: [g => P.weighLives(g), s => ({ mx: s.l < s.need ? -1 : 1 })],
  scan: [g => P.scan(g, 'blueprint', 'Structural blueprints', [{ x: -0.62, y: -0.5, label: 'LOAD PLANS', ask: 'Find the main load-bearing plans' }, { x: 0.5, y: 0.6, label: 'WET WALL', ask: 'Locate the main wet wall' }]), s => steer(s, s.cur.x, s.cur.y)],
  climb: [g => P.descend(g, g.player, { len: 6 }), s => ({ my: s.phase === 'go' && s.noise < 0.6 ? -1 : 0 })],
  breath: [g => P.stifle(g, { title: 'Cypher: stifle the cough' }), (s, i) => ({ hold: (s.v > (s.lo + s.hi) / 2 + (i.down.interact ? -0.08 : 0.08)) && 'interact' })],
  wall: [g => { g.cam.drive(c => { c.pos = [0, 1.5, 0]; c.look = [0, 1.5, 1]; c.fov = 80; }); return P.wallFire(g, { toWorld: (x, y) => [-x, 1.5 + y, 1] }); },
    (s, i, g) => { const f = s.foes.find(f => f.alive); if (!f) return {}; assert.ok(Math.abs(f.x) <= visibleX(g), 'trooper inside the frame'); return { ...steer(s, f.x, f.y), hold: s.hot && 'attack' }; }],
  slide: [g => { g.player.mode = 'fixed'; g.player.place([0, 13, 0.7]); return P.slideDown(g, g.player, { floor: 0.3, bars: [{ y: 11, z: 1 }, { y: 8, z: -1 }], flip: -1 }); },
    (s, i, g) => { const b = s.bars.find(b => !b.passed); return { mx: -clamp(((b ? -Math.sign(b.z) * 0.9 : 0) - g.player.pos[2]) * 3) }; }],
  rifle: [g => { g.cam.drive(c => { c.pos = [0, 1.5, 0]; c.look = [0, 1.5, 4]; c.fov = 50; }); return P.arcRifle(g, () => [0, 1.4, 4], { text: 'Fire at Tank', sway: 1.5 }); },
    s => (s.tx === undefined ? {} : { ...steer(s, s.tx, s.ty), hold: s.hot && s.charge < 1 && 'attack' })],
  pull: [g => P.haul(g, { text: 'Shove the manhole cover aside', sub: 'Push' }), () => ({ hold: 'interact' })],
  gaze: [g => { g.cam.drive(c => { c.pos = [0, 1.6, 0]; c.look = [0, 1.6, 1.5]; c.fov = 30; }); return P.holdGaze(g, { eye: [0, 1.6, 1.5] }); }, s => (s.tx === undefined ? {} : steer(s, s.tx, s.ty))],
};

async function play(name, w, h, each) {
  const [start, pilot] = CASES[name]; let done = false, result;
  const g = new Game(makeEnv(), { headless: true, quiet: true, difficulty: 1 });
  g.btrView = { w, h }; g.input.device = 'touch'; g.input.assist = true;
  await g.start({ id: 'sandbox', lines: {}, sets: ['btr-tvshop'], mode: true, beats: [{ id: 's', set: 'btr-tvshop', async run(g) { g.hero('neo', [0, 0, 0], { control: 'none' }); g.btr = {}; result = await start(g); done = true; await g.until(() => false); } }] });
  const dt = 1 / 30;
  for (let n = 0; n < 30 * 90 && !done && g.state === 'play'; n++) {
    const s = g.ui.activity, i = g.input;
    if (s) {
      const o = pilot(s, i, g); i.mx = o.mx || 0; i.my = o.my || 0;
      for (const a of g.ui.touch || []) { if (o.hold === a) i.press(a); else i.release(a); }
      if (o.hold) assert.ok(g.ui.touch.includes(o.hold), `${name} offers ${o.hold}`);
      for (const a of g.ui.touch || []) if (a !== 'reload') assert.ok(g.ui.labels?.[a]?.length <= 7, `${name} names its ${a} button`);
      if (each && n % 20 === 0) each(s, g);
    }
    g.step(dt); await flush();
  }
  assert.ifError(g.error);
  assert.ok(done, `${name} at ${w}x${h}: ${g.failReason || 'timed out'}`);
  return result;
}

for (const name of Object.keys(CASES)) {
  test(`${name} can be finished by touch`, async () => {
    for (const [w, h] of [[390, 844], [844, 390]]) await play(name, w, h);
  });
}

const VIEWS = SIZES.split(',').map(v => [...v.replace('t', '').split('x').map(Number), v.endsWith('t')]);
function audit(kind, s, ui = {}, cine = false) {
  for (const [w, h, t] of VIEWS) {
    const g = { realTime: 10.6, cine, ui, input: { device: t ? 'touch' : 'keys', label: a => (t ? { attack: 'Act', interact: 'Use', move: 'left stick' }[a] : 'Mouse0') }, cam: { pos: [0, 1.5, 0], look: [0, 1.5, 5], fov: 60 } };
    const R = recorder(); D[kind](R.c, w, h, { t: 1, ...s }, g);
    assert.deepEqual(problems(R.out, w, h, t && !cine).map(([k, b]) => `${k}: ${b.s}`), [], `${kind} at ${w}x${h}`);
    for (const b of R.out) assert.ok(b.fs >= 12, `${kind}: "${b.s}" is ${b.fs}px`);
  }
}

test('overlays keep to the edges in every state', async () => {
  const busy = [{}, { sub: {}, hint: 'x' }, { timer: {}, sub: {} }];
  for (const name of Object.keys(CASES)) { let n = 0; await play(name, 390, 844, s => { if (n++ < 4) for (const ui of busy) audit(name, s, ui); }); }
  const foe = { alive: true, x: 0.2, y: 0, hp: 2, tele: 0.5 };
  const extra = [
    ['drop', { phase: 'watch', hold: 0 }], ['drop', { phase: 'warn', hold: 0.2 }],
    ['spoon', { forcing: true, force: 1, calm: 0, x: 0, tx: 0, band: 0.3, v: 0.2 }],
    ['climb', { phase: 'warn', noise: 0.9, p: 0.5, left: 4 }], ['climb', { phase: 'hold', noise: 0.2, p: 0.5, left: 4 }],
    ['breath', { who: 'Cypher: stifle the cough', v: 0.9, lo: 0.25, hi: 0.7, p: 0.3 }], ['breath', { v: 0.1, lo: 0.25, hi: 0.7, p: 0.3 }],
    ['wall', { foes: [foe], r: 0.16, hp: 0.2, lag: 0.4, x: 0, y: 0, left: 1, ammo: 0, reload: 0.5, max: 3 }],
    ['slide', { hp: 0.3, left: 5, warn: 1 }],
    ['rifle', { aim: [0, 1.5, 5], r: 0.14, x: 0, y: 0, charge: 1, hot: true, text: 'End it' }],
    ['stealth', { v: 0.7, seen: true, from: [5, 1.5, -3] }], ['stealth', { v: 0.2, seen: false }],
  ];
  for (const [k, s] of extra) for (const ui of busy) audit(k, s, ui);
  audit('vitals', { t0: 8, name: 'SWITCH', after: 0.3 }, {}, true); audit('vitals', { t0: 10.5 }, { sub: {} }, true);
  audit('dial', { t0: 10 }, { sub: {} }, true);
});

test('an actor named after its anchor sits on that anchor', async () => {
  const g = new Game(makeEnv(), { headless: true, quiet: true }); let pos;
  await g.start({ id: 'sandbox', lines: {}, sets: ['btr-tvshop'], mode: true, beats: [{ id: 's', set: 'btr-tvshop', async run(g) { pos = [...seat(npc(g, 'mid', 'apoc', 'mid'), 'mid').pos]; await g.until(() => false); } }] });
  for (let n = 0; n < 30 && !pos; n++) { g.step(1 / 30); await flush(); }
  assert.deepEqual(pos, g.anchor('mid').slice(0, 3));
});

test('chapters play through on a portrait screen with every target in view', async () => {
  for (const ch of ['back-in', 'oracle', 'ambush', 'walls', 'unplugged']) {
    const r = await autoplay(ch, { quick: true, aspect: 390 / 844, each(g) {
      const s = g.ui.activity; if (!s?.aim || s.t < 0.05) return;
      assert.ok(project(g, s.aim, 390, 844).on, `${ch}/${g.chapter.beats[g.beat].id}: ${s.kind} target off screen`);
    } });
    assert.equal(r.state, 'done', `${ch}: ${r.error?.stack || r.reason}`);
  }
});

test('lines spoken over play are heard out, however quickly the player acts', async () => {
  for (const ch of ['back-in', 'oracle', 'ambush', 'walls', 'unplugged']) {
    const cut = []; let hooked = false;
    const r = await autoplay(ch, { env: { voice: (c, id) => (id === 'grab.2' ? 2.2 : 3) }, each(g) {
      if (hooked) return; hooked = true;
      const end = g.clearLine.bind(g);
      g.clearLine = () => { const L = g.line; if (L && L.t < L.dur - 0.1) cut.push(`${L.id} at ${L.t.toFixed(1)}s`); end(); };
    } });
    assert.equal(r.state, 'done', `${ch}: ${r.error?.stack || r.reason}`);
    assert.deepEqual(cut, [], ch);
  }
});

for (const [name, ch, beat, sec] of [["Mouse's last stand", 'ambush', 3, 27], ['Covering Trinity in the basement', 'walls', 6, 15]]) {
  test(`${name} bites without putting a first-time player down`, async () => {
    const { play } = await import('../combat/players.mjs');
    const fight = async (who, seed) => (await play(ch, who, { difficulty: 1, seed, beat, single: true, story: true, until: (g, o) => o.fights.length > 0 })).fights[0];
    let low = 0; const n = 4;
    for (let seed = 1; seed <= n; seed++) {
      const f = await fight('novice', seed);
      assert.ok(f.won && f.t > sec, `seed ${seed}: down after ${f.t.toFixed(1)} s`);
      low += f.low / n;
    }
    assert.ok(low > 0.25 && low < 0.7, `a novice ends with ${Math.round(low * 100)}% health`);
    const idle = await fight('idle', 1);
    assert.ok(idle.low < 0.6, `standing still leaves ${Math.round(idle.low * 100)}% health`);
  });
}

test('the crew keeps pace behind Trinity in the chase without stopping and starting', async () => {
  const was = {}; let stops = 0, running = 0, still = 0, far = 0, close = 0;
  const r = await autoplay('unplugged', { beat: 2, single: true, each(g) {
    const F = ['neo', 'apoc', 'switch'].map(id => g.actor(id)), T = g.player;
    if (!F[0]?.ctrl) return;
    F.forEach((a, i) => {
      const moving = a.speed > 0.5;
      if (was[a.id] && !moving && T.speed > 3) stops++;
      was[a.id] = moving; far = Math.max(far, a.distTo(T));
      if (T.speed > 4) { running++; if (a.speed < 1) still++; for (const b of F.slice(i + 1)) if (a.distTo(b) < 0.4) close++; }
    });
  } });
  assert.ifError(r.error);
  assert.ok(running > 300, 'the chase ran');
  assert.ok(stops <= 3, `${stops} stops while Trinity ran`);
  assert.ok(still / running < 0.05, `standing ${Math.round(still / running * 100)}% of the run`);
  assert.ok(far < 12, `fell ${far.toFixed(1)} m behind`);
  assert.ok(close / running < 0.02, 'runners overlap');
});

test('small staging: the cane is in reach, the offer is held, and Apoc and Switch stand apart', async () => {
  let old;
  await autoplay('back-in', { beat: 5, single: true, quick: true, each(g) { const a = g.actor('oldman'); if (a && !old) old = { d: Math.hypot(a.ik.handR[0] - a.pos[0], a.ik.handR[2] - a.pos[2]), y: a.ik.handR[1], vary: a.data.vary }; } });
  assert.ok(old.d < 0.5 && old.y < 0.95 && old.vary === false, JSON.stringify(old));
  let held = 0;
  await autoplay('ambush', { beat: 6, single: true, limit: 60, each(g) { if (g.actor('neo')?.act?.clip === 'take' && g.actor('apoc')?.act?.clip === 'give') held += 1 / 30; } });
  assert.ok(held > 0.4, `offer held ${held.toFixed(2)} s`);
  let gap = 0;
  await autoplay('ambush', { beat: 2, single: true, each(g) { const a = g.actor('apoc'), s = g.actor('switch'); if (a?.pos[1] > 5.9 && s?.pos[1] > 5.9) gap = a.distTo(s); } });
  assert.ok(gap > 0.8, `Apoc and Switch ${gap.toFixed(2)} m apart`);
});

test("stray fire marks the walls during Mouse's stand without touching the game's random stream", async () => {
  const { wreck } = await import('../../../games/the-matrix/acts/betrayal/wreck.js');
  let hits = [];
  const r = await autoplay('ambush', { beat: 3, single: true, limit: 40, each(g) { const p = g.props.get('btr_wreck'); if (p) hits = p.data.hits; } });
  assert.ifError(r.error);
  assert.ok(hits.filter(h => h.scar).length > 10, `${hits.length} hits`);
  for (const h of hits) assert.ok([...h.p, ...h.n, h.k].every(Number.isFinite) && ['plaster', 'wood', 'tile'].includes(h.kind));
  const g = new Game(makeEnv(), { headless: true, quiet: true, seed: 3 });
  let same;
  await g.start({ id: 'sandbox', lines: {}, sets: ['btr-tvshop'], mode: true, beats: [{ id: 's', set: 'btr-tvshop', async run(g) {
    const W = wreck(g), real = g.rand; let used = 0;
    g.rand = Object.assign(() => { used++; return real(); }, real, { range: (a, b) => { used++; return real.range(a, b); } });
    W.burst([0, 1.4, 0], [0, 1.4, 1], 4); W.shoot([0, 1.4, 0], [1, 1.4, 0]); W.inView();
    g.rand = real; same = used === 0;
    await g.until(() => false);
  } }] });
  await g.advance(10, 1 / 30);
  assert.ok(same);
});
