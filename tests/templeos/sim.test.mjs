import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { PROGRAMS, CATS, TOUR, byId, loadSim } from '../../games/templeos/core/catalog.js';
import { T, G } from '../../games/templeos/core/tuning.js';
import * as Sim from '../../games/templeos/core/sim.js';
import { rng } from '../../games/templeos/core/util.js';
import { Hub } from '../../games/templeos/core/hub.js';
import { SONGS } from '../../games/templeos/core/data/hymns.js';
import { MAPS } from '../../games/templeos/core/data/maps.js';
import AfterEgypt, { DEEDS } from '../../games/templeos/core/games/egypt.js';
import { winner, bestMove, hexDist, TicTacToe, TreeCheckers } from '../../games/templeos/core/games/board.js';
import { Truss } from '../../games/templeos/core/games/physics.js';
import { Grid, makeMaze, solveMaze, Castle } from '../../games/templeos/core/games/roam.js';
import { varoomTrack } from '../../games/templeos/core/games/race.js';
import { evalCircuit } from '../../games/templeos/core/games/apps.js';
import { ZoneOut, TheDead } from '../../games/templeos/core/games/war.js';
import { SFX } from '../../games/templeos/js/synth.js';
import { LOOKS } from '../../games/templeos/js/gfx/people.js';
import { ENVS } from '../../games/templeos/js/gfx/env.js';
import { GROUNDS } from '../../games/templeos/js/gfx/world.js';
import { SETS } from '../../games/templeos/js/gfx/sets.js';

const { inp, blankInput } = Sim;
const DT = 1 / 60;
const game = f => new URL('../../games/templeos/' + f, import.meta.url);
const pack = k => { const b = inflateSync(readFileSync(game(`assets/${k}.bin`))); return JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4)).toString()); };
const MODELS = new Set(['temple', 'beasts', 'craft', 'nature', 'props'].flatMap(k => Object.keys(pack(k))));
const CLIPS = pack('anim').clips;
const src = f => readFileSync(game(f), 'utf8');
const OVERS = new Set([...src('js/gfx/people.js').split('const OVER = {')[1].split('\n};')[0].matchAll(/^ {2}(\w+)\(/gm)].map(m => m[1]));
const viewSrc = src('js/gfx/view.js');
const EVENTS = new Set([...viewSrc.matchAll(/case '(\w+)'/g), ...src('js/main.js').matchAll(/case '(\w+)'/g)].map(m => m[1]));
const EMITS = new Set([...viewSrc.matchAll(/m\.k === '(\w+)'/g)].map(m => m[1]));
const GAMES = PROGRAMS.filter(p => p.mod);

function checkEnt(e, id) {
  assert.ok(Number.isFinite(e.x + e.y + e.z + (e.ry || 0)), `${id}: bad position on ${e.m || e.p}`);
  if (e.m) assert.ok(MODELS.has(e.m), `${id}: no model ${e.m}`);
  if (typeof e.hold === 'string') assert.ok(MODELS.has(e.hold), `${id}: no model ${e.hold}`);
  if (e.emit) assert.ok(EMITS.has(e.emit.k), `${id}: no emitter ${e.emit.k}`);
  if (e.p) {
    assert.ok(LOOKS[e.p], `${id}: no look ${e.p}`);
    for (const c of [e.clip, e.idle, e.upper]) if (c) assert.ok(CLIPS[c], `${id}: no clip ${c}`);
    if (e.over) assert.ok(OVERS.has(e.over), `${id}: no overlay ${e.over}`);
  }
  for (const p of e.parts || []) checkEnt({ x: 0, y: 0, z: 0, ...p }, id);
}
const tex = (m, id) => assert.ok(m.startsWith('#') || existsSync(game(`assets/${m}.webp`)), `${id}: no texture ${m}`);
function checkWorld(g, id) {
  const W = g.world;
  assert.ok(ENVS[W.env], `${id}: no environment ${W.env}`);
  if (W.set) assert.ok(SETS[W.set], `${id}: no set ${W.set}`);
  if (W.ground) W.ground.flat ? tex(W.ground.flat, id) : assert.ok(GROUNDS[W.ground.kind || 'grass'], `${id}: no ground ${W.ground.kind}`);
  if (g.song) assert.ok(SONGS[g.song], `${id}: no song ${g.song}`);
  assert.ok(['fixed', 'follow', 'frame', 'fps'].includes(g.cam.mode));
  for (const p of g.props) checkEnt(p, id);
  for (const b of g.blocks) { tex(b.mat, id); assert.ok(b.w > 0 && b.h > 0 && b.d > 0, `${id}: empty block`); }
  if (g.peer) checkEnt({ x: 0, y: 0, z: 0, ...g.peer }, id);
}
function check(g, id) {
  assert.ok(Number.isFinite(g.score) && g.score >= 0, `${id}: score ${g.score}`);
  assert.ok(Number.isFinite(g.progress) && g.progress > -1e-6 && g.progress < 1 + 1e-6, `${id}: progress ${g.progress}`);
  if (g.hp !== null) assert.ok(g.hp >= 0 && g.hp <= g.maxHp, `${id}: hp ${g.hp}`);
  for (const h of g.hud()) {
    if (Array.isArray(h)) assert.ok(!/NaN|undefined|Infinity/.test(String(h[1])), `${id}: hud ${h}`);
    else assert.ok(h.bar >= 0 && h.bar <= 1, `${id}: bar ${h.l} ${h.bar}`);
  }
  for (const e of g.ents) checkEnt(e, id);
  for (const e of g.emitters || []) checkEnt({ x: 0, y: 0, z: 0, ...e }, id);
  for (const l of g.lines) assert.ok(Number.isFinite(l.a[0] + l.a[1] + l.a[2] + l.b[0] + l.b[1] + l.b[2]), `${id}: bad line`);
  for (const it of g.ui?.items || []) assert.ok(it.id !== undefined && it.label, `${id}: bad ui item`);
}
function play(g, id, { max = 400, drive = () => g.bot(), until } = {}) {
  let n = 0, rev = g.wrev; checkWorld(g, id);
  while (g.state === 'play' && g.t < max && !until?.()) {
    g.tick(DT, drive(n));
    for (const e of g.events) {
      assert.ok(EVENTS.has(e.k), `${id}: unhandled event ${e.k}`);
      if (e.k === 'sfx') assert.ok(SFX[e.n], `${id}: no sound ${e.n}`);
    }
    g.events.length = 0;
    if (g.wrev !== rev) { rev = g.wrev; checkWorld(g, id); }
    if (++n % 45 === 0) check(g, id);
  }
  check(g, id);
  return g;
}

test('the catalogue holds fifty distinct programs', () => {
  assert.equal(PROGRAMS.length, 50);
  assert.equal(new Set(PROGRAMS.map(p => p.id)).size, 50);
  for (const p of PROGRAMS) { assert.ok(CATS.some(c => c[0] === p.cat)); assert.ok(p.title && p.blurb && p.keys && p.src); if (p.mod) assert.ok(G[p.id], p.id); }
  for (const [id] of TOUR) assert.ok(byId[id]);
  assert.equal(byId.constructor, undefined);
});

for (const p of GAMES) {
  test(`${p.title} can be won, quickly and in full`, async () => {
    const C = await loadSim(p.id); assert.ok(C);
    const q = play(new C({ seed: 1, quick: true }), p.id, { max: 30 });
    assert.equal(q.state, 'won', q.why);
    let won = null;
    for (const seed of [2, 3, 4]) { const g = play(new C({ seed }), p.id); assert.notEqual(g.state, 'play', 'full run ends'); if (g.state === 'won') { won = g; break; } }
    assert.ok(won, 'a full run is winnable');
    assert.ok([1, 2, 3].includes(won.stars) && won.why && won.progress === 1);
    for (let i = 0; i < 120; i++) won.tick(DT, blankInput());
    assert.equal(won.state, 'won');
  });
  test(`${p.title} survives random input`, async () => {
    const C = await loadSim(p.id), g = new C({ seed: 5, assist: true }), r = rng(9); let I = blankInput();
    play(g, p.id, { max: 12, drive: n => {
      if (n % 15 === 0) I = inp({ x: r.int(-1, 1), y: r.int(-1, 1), a: r() < .4, b: r() < .2, c: r() < .1, has: true, gx: r.sym(15), gy: r() * 15, gz: r.sym(15), down: r() < .3, touch: r() < .5 });
      const items = (g.ui?.items || []).filter(i => !i.off);
      return { ...I, pa: I.a && n % 15 === 0, ra: n % 15 === 14, pb: I.b && n % 15 === 0, pc: I.c && n % 15 === 0, click: n % 20 === 0, up: n % 20 === 10, moved: n % 15 === 0, rclick: n % 97 === 0,
        cmd: items.length && n % 40 === 39 ? String(r.pick(items).id) : '', key: n % 50 === 7 ? String(r.int(0, 9)) : '' };
    } });
  });
}

test('the same seed replays the same game', async () => {
  for (const id of ['zoneout', 'varoom', 'rawhide', 'tothefront']) {
    const C = await loadSim(id), run = () => { const g = new C({ seed: 11 }); for (let i = 0; i < 600; i++) { g.tick(DT, g.bot()); g.events.length = 0; } return JSON.stringify([g.score, g.pose(), g.hud()]); };
    assert.equal(run(), run(), id);
  }
});

test('doing nothing loses the games that can be lost', () => {
  for (const C of [TheDead, ZoneOut]) { const g = play(new C({ seed: 1 }), 'idle', { drive: () => blankInput(), max: 300 }); assert.equal(g.state, 'lost'); assert.ok(g.why.length > 10); }
});

test('every AfterEgypt deed can be finished on its own', () => {
  for (const [d] of DEEDS) {
    const g = new AfterEgypt({ seed: 2, scene: d === 'god' ? 'climb' : d });
    play(g, 'egypt/' + d, { max: 200, until: () => g.done.size > 0 });
    assert.ok(g.done.has(d), d);
  }
});
test('AfterEgypt remembers earlier deeds and allows free play', () => {
  const g = new AfterEgypt({ seed: 1, scene: 'court', done: ['god', 'water', 'quail', 'battle', 'map'] });
  play(g, 'egypt', { max: 60 }); assert.equal(g.state, 'won');
  const f = new AfterEgypt({ seed: 1, scene: 'court', free: true, done: DEEDS.map(d => d[0]) });
  play(f, 'egypt', { max: 40 }); assert.equal(f.state, 'play');
  const c = new AfterEgypt({ seed: 1, scene: 'camp' });
  c.tick(DT, inp({ pb: true })); assert.equal(c.ui.kind, 'menu');
  c.tick(DT, inp({ cmd: 'break' })); assert.equal(c.day, 2);
});

test('every station in the temple can be walked to', () => {
  const h0 = new Hub({ seed: 7 }); checkWorld(h0, 'hub');
  for (const c of CATS) if (c[0] !== 'core') assert.ok(h0.stations.some(s => s.id === 'cat:' + c[0] || s.id === c[0]), c[0]);
  for (const p of PROGRAMS) if (p.app) assert.ok(h0.stations.some(s => s.id === p.id), p.id);
  for (const from of [null, 'oracle']) for (const s of h0.stations) {
    const h = new Hub({ seed: 2 }); if (from) h.place(from); h.goal = s.id; let ok = false;
    while (h.t < 40 && !ok) { h.tick(DT, h.bot()); ok = h.events.some(e => e.k === 'open' && e.id === s.id); h.events.length = 0; }
    assert.ok(ok, `${from} -> ${s.id}`);
  }
  h0.setSeals(12); assert.equal(h0.seals.filter(s => !s.hide).length, 12);
});

// ---------------------------------------------------------------- feel
test('walking starts quickly and stops sooner', () => {
  const e = { x: 0, z: 0, ry: 0 }; let up = 0, down = 0;
  while ((e.speed || 0) < T.walkMps - 1e-6) { Sim.walk(e, DT, inp({ y: 1 })); up += DT; }
  while (e.speed > 1e-6) { Sim.walk(e, DT, inp()); down += DT; }
  assert.ok(Math.abs(up - T.accelSec) < .02 && Math.abs(down - T.stopSec) < .02 && down < up);
});
test('jumps reach their height on time and fall faster', () => {
  const j = Sim.jumper(), e = { y: 0 }; let t = 0, top = 0, apex = 0;
  assert.ok(Sim.jumpStep(j, e, DT, true, true));
  while (!j.ground) { t += DT; if (e.y > top) { top = e.y; apex = t; } Sim.jumpStep(j, e, DT, false, true); }
  assert.ok(Math.abs(top - T.jumpHeightM) < .1 && Math.abs(apex - T.jumpApexSec) < .05 && t - apex < apex);
  Sim.jumpStep(j, e, DT, true, true); let low = 0; while (!j.ground) { Sim.jumpStep(j, e, DT, false, false); low = Math.max(low, e.y); }
  assert.ok(low < top * .5, 'a tap is a short hop');
});
test('coyote time and jump buffering honour their windows', () => {
  const off = ms => { const j = Sim.jumper(), e = { y: 0 }; Sim.jumpStep(j, e, .01, false, false); Sim.jumpStep(j, e, .01, false, false, -5); for (let t = 0; t < ms; t += 10) Sim.jumpStep(j, e, .01, false, false, -5); return Sim.jumpStep(j, e, .01, true, true, -5); };
  assert.ok(off(T.coyoteMs - 40)); assert.ok(!off(T.coyoteMs + 40));
  const early = ms => { const j = { vy: -10, ground: false, coyote: -1, buf: 0 }, e = { y: ms / 100 }; Sim.jumpStep(j, e, .001, true, true); let got = false; for (let t = 0; t < 400; t++) got ||= Sim.jumpStep(j, e, .001, false, true); return got; };
  assert.ok(early(T.jumpBufferMs - 50)); assert.ok(!early(T.jumpBufferMs + 80));
});
test('buffered actions expire and mercy time holds', () => {
  const b = new Sim.Buffer(); b.press(0); assert.ok(!b.take(.05, false)); assert.ok(b.take(T.actionBufferMs / 1000, true)); assert.ok(!b.take(.2, true));
  b.press(1); assert.ok(!b.take(1 + T.actionBufferMs / 1000 + .01, true));
  const s = new Sim.Sim(); s.setHp(5); assert.ok(s.hurt()); assert.ok(!s.hurt());
  for (let t = 0; t < T.mercySec + .05; t += DT) s.tick(DT, blankInput());
  assert.ok(s.hurt()); assert.equal(s.hp, 3);
  const a = new Sim.Sim({ assist: true }); a.setHp(5); a.hurt(); assert.equal(a.hp, 4.5);
});
test('enemies wait, warn and attack in limited numbers', () => {
  const g = new ZoneOut({ seed: 1 });
  for (const f of g.foes) assert.ok(f.cd >= T.firstShotGraceSec);
  g.foes.forEach((f, i) => { f.x = 30 + i; f.z = 0; f.cd = .5; });
  g.tick(DT, blankInput()); assert.equal(g.foes.filter(f => f.halo).length, T.maxAttackers);
  const c = new Castle({ seed: 1 }), f = c.foes[0]; Object.assign(f, { x: c.me.x + 1.5, z: c.me.z, cd: 0 });
  let t = 0; while (c.hp === c.maxHp && t < 3) { c.tick(DT, blankInput()); t += DT; }
  assert.ok(t >= T.telegraphSec - .05 && t < 1.5, `wind-up ${t}`);
});

// ---------------------------------------------------------------- rules
test('tic-tac-toe rules and the live table', () => {
  assert.deepEqual(winner([1, 1, 1, 0, 2, 2, 0, 0, 0]), [0, 1, 2]);
  assert.equal(bestMove([1, 1, 0, 0, 2, 0, 0, 0, 0], 2), 2);
  const g = new TicTacToe({ seed: 1, pvp: true }), sent = []; g.net = (a, i) => sent.push([a, i]);
  g.sync({ b: Array(9).fill(0), side: 1, full: true });
  g.tick(DT, inp({ key: '5' })); assert.deepEqual(sent, [['move', 4]]); assert.equal(g.b[4], 0, 'the hub decides');
  g.sync({ b: [0, 0, 0, 0, 1, 0, 0, 0, 0], side: 1, full: true }); assert.equal(g.turn, 2);
  assert.equal(hexDist({ q: 0, r: 0 }, { q: 2, r: -1 }), 2);
});
test('cutting a TreeCheckers link fells everything beyond it', () => {
  const g = new TreeCheckers({ seed: 3 }), u = g.units.find(u => u.side && !u.king && g.below(u) > 0);
  assert.ok(g.cut(0, g.mid(u)).length >= 1 + g.below(u));
});
test('springs settle and snap', () => {
  const t = new Truss(10, 2), a = t.mass(0, 0, { fixed: true }), b = t.mass(0, -1); t.link(a, b);
  for (let i = 0; i < 600; i++) t.step(DT);
  assert.ok(Math.abs(b.y + 1.025) < .01);
  const u = new Truss(10), c = u.mass(0, 0, { fixed: true }), d = u.mass(0, -1, { w: 50 }), s = u.link(c, d, { ten: 100, comp: 100 });
  for (let i = 0; i < 120; i++) u.step(DT); assert.ok(s.broken);
});
test('mazes and the original floor plans are connected', () => {
  for (let s = 1; s < 6; s++) { const g = new Grid(makeMaze(12, rng(s)), 2); assert.ok(solveMaze(g, 1, 1, 23, 23).path.length > 40); }
  const g = new Grid(MAPS.CastleFrankenstein, 3), D = g.flow(1, 4);
  assert.ok(g.cells().filter(([i, j]) => D[j * g.W + i] >= 0).length > g.cells().length * .8);
});
test('the Varoom circuit closes and logic gates compute', () => {
  const { pts, len } = varoomTrack(); assert.ok(len > 500);
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 5); });
  assert.equal(evalCircuit([['AND', 'A', 'B'], ['NOT', 'G1']]).G2, 255 ^ 0xc0);
});
