// Plays every chapter headlessly and checks the rules behind each task.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, IDLE } from '../../games/gravitys-rainbow/js/core/game.js';
import { Bot } from '../../games/gravitys-rainbow/js/core/bot.js';
import { World } from '../../games/gravitys-rainbow/js/core/world.js';
import { Watcher } from '../../games/gravitys-rainbow/js/core/tasks.js';
import { T } from '../../games/gravitys-rainbow/js/core/tuning.js';
import { CHAPTERS, NAMES } from '../../games/gravitys-rainbow/js/story/index.js';
import { SETS, setData, layoutOf } from '../../games/gravitys-rainbow/js/sets/index.js';
import { CLUES, SONGS } from '../../games/gravitys-rainbow/js/core/clues.js';

const L = {}; for (const id of SETS) L[id] = layoutOf(id, await setData(id));
const load = async n => (await import(`../../games/gravitys-rainbow/js/story/c${n}.js`)).default;
const chapters = await Promise.all(CHAPTERS.map(c => load(c.n)));
const barks = (await load(0)).scenes[0].steps;
const layout = id => L[id];
const dt = 1 / 60;
const flat = steps => steps.flatMap(s => (s.opts ? [s, ...s.opts.flatMap(o => flat(o.body))] : [s]));

function play(g, limit = 600, bot = new Bot(g, { talkS: 0 })) {
  for (let i = 0; i < limit * 60 && g.mode !== 'done'; i++) {
    g.step(dt, bot.input(dt)); g.drain();
    if (g.task && g.task.t > 240) assert.fail(`stuck in ${g.sceneKey} ${g.task.kind}: ${g.task.d.goal}`);
    if (g.fails > 5) assert.fail(`cannot pass ${g.sceneKey} ${g.task?.kind}`);
  }
  assert.equal(g.mode, 'done');
  return g;
}
// A game standing at the start of the first task of a kind.
function at(kind, opts = {}, pick = () => true) {
  for (const c of chapters) for (const [si, sc] of c.scenes.entries()) for (const [i, s] of sc.steps.entries()) if (s.k === kind && pick(s)) return new Game(c, { layout, scene: si, step: i, ...opts });
  throw new Error('no ' + kind);
}
const run = (g, s, I = IDLE) => { for (let i = 0; i < Math.round(s * 60); i++) g.step(dt, I); };

test('every mark the script names exists and can be reached', () => {
  for (const c of chapters) for (const sc of c.scenes) {
    const l = L[sc.set]; assert.ok(l, sc.set); const w = new World(l);
    const need = m => { assert.ok(l.marks[m], `${sc.set} lacks mark ${m}`); return w.mark(m); };
    const start = need(sc.at), from = l.fixed ? start : w.nearest(start.x, start.z);
    const reach = (m, r) => { const q = need(m); if (l.fixed) return; const p = w.path(from.x, from.z, q.x, q.z); assert.ok(p, `${sc.set}: no path to ${m}`); const e = p.at(-1); assert.ok(Math.hypot(e.x - q.x, e.z - q.z) <= r, `${sc.set}: ${m} is out of reach`); };
    for (const s of flat(sc.steps)) {
      if (s.v) assert.ok(NAMES[s.w]);
      if (s.c === 'cast') need(s.at);
      if (s.c === 'walk') need(s.a[1]);
      if (s.k === 'go') reach(s.at, T.arriveM - 0.2);
      if (s.k === 'sneak') { reach(s.to, T.arriveM - 0.2); assert.ok(l.patrols?.length); }
      if (s.k === 'find') for (const it of s.items) (s.look || it.watch) ? need(it.at) : reach(it.at, T.reachM);
      if (s.k === 'link') for (const it of s.items) for (const k of it.at.split('>')) { need(k); assert.ok(CLUES[sc.set][k], k); }
      if (s.k === 'song') { assert.ok(SONGS[s.song]); need('stage'); }
      if (s.k === 'grid') need('grid');
      if (s.k === 'seance') need('seance');
      if (s.k === 'lure') { need('octopus'); assert.ok(l.arena); }
    }
  }
});

for (const c of chapters) test(`chapter ${c.n} ${c.title} can be finished`, () => {
  const g = play(new Game(c, { layout, barks }));
  assert.ok(g.stats.tasks > 0 && g.points > 0 && g.points <= T.maxScore);
});

test('the second branch of every choice also finishes', () => {
  for (const c of chapters) { const g = new Game(c, { layout, assist: true, quick: true }); const ch = g.choose.bind(g); g.choose = () => ch(g.ask.opts.length - 1); play(g); }
});

test('a bookmark resumes at the same task with the cast in place', () => {
  const g = at('link'); const b = g.bookmark;
  const h = new Game(g.ch, { layout, ...b });
  assert.equal(h.mode, 'play'); assert.equal(h.task.d, g.task.d); assert.deepEqual(Object.keys(h.cast), Object.keys(g.cast));
});

test('skipping dialogue stops at the next task or choice', () => {
  const g = new Game(chapters[0], { layout }); assert.equal(g.mode, 'talk'); g.skipTalk(); assert.equal(g.mode, 'play');
});

test('walking reaches full speed quickly and stops at walls', () => {
  const g = at('go'); const p = g.p, x = p.x, z = p.z;
  run(g, 0.2, { ...IDLE, wx: 0, wz: -1 }); assert.ok(p.speed > T.walkMps * 0.95);
  run(g, 0.15); assert.equal(p.speed, 0);
  run(g, 6, { ...IDLE, wx: 0, wz: -1 }); assert.ok(g.world.free(p.x, p.z)); assert.ok(Math.hypot(p.x - x, p.z - z) > 1);
});

test('an early dash press is buffered', () => {
  const g = at('dodge'); g.step(dt, { ...IDLE, dash: true, wx: 1, wz: 0 }); assert.ok(g.p.dashT > 0);
  run(g, T.dashCooldownS - 0.1); g.step(dt, { ...IDLE, dash: true, wx: -1, wz: 0 }); run(g, 0.12); assert.ok(g.p.dashT > 0);
});

test('hidden clues appear only under suspicion', () => {
  const g = at('find', {}, s => s.sense); run(g, 1); assert.ok(g.task.targets.every(o => !o.seen));
  run(g, 0.5, { ...IDLE, altHeld: true }); assert.ok(g.task.targets.some(o => o.seen));
});

test('a wrong link unsettles and a right one scores', () => {
  const g = at('link'), t = g.task, [a, b] = t.pairs[0].ab, c = t.pairs[1].ab[0], id = k => t.targets.find(o => o.key === k).id;
  const pick = k => g.step(dt, { ...IDLE, pick: id(k) });
  pick(a); pick(c); assert.ok(g.paranoia > 0.1); assert.equal(t.n, 0);
  pick(a); pick(b); assert.equal(t.n, 1); assert.ok(g.points >= T.ptsLink);
});

test('watchers see ahead, not behind or through cover', () => {
  const w = new World({ walk: [[-20, -20, 20, 20]], block: [[4, -2, 5, 2, 2]], marks: {} });
  const q = new Watcher([[0, 0], [0, 5]], () => 0);
  assert.ok(q.notice({ x: 0, z: 5 }, w) > 0); assert.equal(q.notice({ x: 0, z: -5 }, w), 0);
  q.yaw = Math.PI / 2; assert.equal(q.notice({ x: 7, z: 0 }, w), 0);
});

test('being caught offers a retry that is a little kinder', () => {
  const g = at('sneak'), t = g.task; t.alert = 1; const w = t.watchers[0];
  Object.assign(g.p, g.world.nearest(w.x + Math.sin(w.yaw), w.z + Math.cos(w.yaw))); run(g, 0.1);
  assert.equal(g.mode, 'lost'); g.retry(); assert.equal(g.mode, 'play'); assert.ok(g.task.easy > t.easy);
});

test('a tossed coin turns a watcher away', () => {
  const g = at('sneak'), t = g.task, w = t.watchers[0];
  Object.assign(g.p, g.world.nearest(w.x - 6, w.z)); g.step(dt, { ...IDLE, act: true });
  assert.ok(t.watchers.some(w => w.lure > 0)); assert.ok(t.decoy > 0);
});

test('standing still under falling masonry costs nerve, with mercy between hits', () => {
  const g = at('dodge'), t = g.task; assert.ok(t.hurt('x')); assert.ok(!t.hurt('x'));
  run(g, 30); assert.equal(g.mode, 'lost');
});

test('assist mode never fails', () => {
  for (const k of ['dodge', 'grid', 'ride', 'fling']) { const g = at(k, { assist: true, quick: true }); run(g, 60); assert.notEqual(g.mode, 'lost', k); }
});

test('songs forgive a slightly early press and never fail', () => {
  const g = at('song'), t = g.task, n = t.notes[0];
  while (t.t < n.t - T.songGoodS * 0.7) g.step(dt);
  g.step(dt, { ...IDLE, lane: n.lane }); assert.equal(n.hit, 1);
  run(g, t.len); assert.notEqual(g.task, t);
});

test('the circuit graph is connected', () => {
  const t = at('circuit').task; assert.equal(t.steps(t.at).size, t.nodes.length);
});

test('every row of the rail ride leaves a way through', () => {
  const t = at('ride').task, rows = {};
  for (const o of t.obs) if (o.kind !== 'paper' && o.kind !== 'beam') (rows[o.s] ||= new Set()).add(o.lane);
  for (const r of Object.values(rows)) assert.ok(r.size < 3);
});

test('skipping a task moves on', () => { const g = at('grid'); g.skipTask(); assert.notEqual(g.task?.kind, 'grid'); assert.equal(g.stats.skipped, 1); });

test('tapping something out of reach walks over and uses it', () => {
  const g = at('find', {}, s => s.items[0].at === 'f1'), o = g.task.targets[0];
  g.step(dt, { ...IDLE, pick: o.id }); assert.ok(g.task.stroll); run(g, 8); assert.ok(o.off);
});

test('walking covers the same ground at 30, 60 and 144 steps a second', () => {
  const d = [30, 60, 144].map(hz => { const g = at('go', {}, s => s.at === 'gallery'), z = g.p.z; for (let i = 0; i < hz * 2; i++) g.step(1 / hz, { ...IDLE, wx: 0, wz: -1 }); return z - g.p.z; });
  assert.ok(Math.max(...d) - Math.min(...d) < 0.1, d.join());
});

test('a dash pressed too early is dropped', () => {
  const g = at('dodge'); g.step(dt, { ...IDLE, dash: true, wx: 1, wz: 0 }); run(g, 0.3);
  g.step(dt, { ...IDLE, dash: true, wx: 1, wz: 0 }); run(g, 0.6); assert.ok(g.p.dashT <= 0);
});
