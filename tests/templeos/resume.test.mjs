import test from 'node:test';
import assert from 'node:assert/strict';
import { PROGRAMS, loadSim } from '../../games/templeos/core/catalog.js';
import { Recorder, inputs, print, replay, replaying, validPlace, blankPlace, MAX_STEPS } from '../../games/templeos/core/resume.js';
import { inp } from '../../games/templeos/core/sim.js';
import { rng } from '../../games/templeos/core/util.js';
import AfterEgypt from '../../games/templeos/core/games/egypt.js';

const DT = 1 / 60;

test('recorded inputs come back exactly', () => {
  const r = new Recorder(), seen = [];
  const src = [inp(), inp(), inp({ x: .123456, y: -1, a: true, pa: true }), inp({ x: .123456, y: -1, a: true }), inp({ cmd: 'go', key: 'k', has: true, gx: 12.3456, gz: -3, strafe: .5, k1: true, tap: true }), inp()];
  for (const I of src) seen.push({ ...r.add({ ...I }) });
  const back = [...inputs(JSON.parse(JSON.stringify(r.log)))];
  assert.equal(back.length, src.length); assert.equal(r.log[0][0], 2);
  back.forEach((I, i) => { for (const k of Object.keys(I)) assert.equal(I[k], seen[i][k], k); });
  r.steps = MAX_STEPS; r.add(inp()); assert.ok(r.full && !r.log.length);
});

test('every game resumes from its recorded inputs', async () => {
  for (const p of PROGRAMS) {
    if (!p.mod || p.id === 'egypt') continue;
    const C = await loadSim(p.id), opts = { seed: 4242, assist: false, skipIntro: false };
    const s = new C({ ...opts }), rec = new Recorder();
    let run = null; const other = rng(9);
    for (let i = 0; i < 60 * 8; i++) {
      // the scripted player must not draw on the game's own dice
      const own = s.r; s.r = other; const I = rec.add({ ...s.bot() }); s.r = own; delete s.o.bot;
      s.tick(DT, I); s.events.length = 0; if (s.state !== 'play') break;
      if (i % 4 === 0) s.hud();
      if (i % 60 === 59 || i === 20) run = JSON.parse(JSON.stringify({ id: p.id, opts, log: rec.log, print: print(s), pct: 10 }));
    }
    assert.ok(run, p.id);
    const kept = validPlace({ ...blankPlace(), run }).run; assert.ok(kept, p.id);
    const back = replay(C, kept, DT); assert.ok(back, `${p.id} did not replay`);
    // and carries on identically, recording as it goes
    for (let i = 0; i < 30; i++) { back.sim.tick(DT, back.rec.add(inp({ x: .5 }))); back.sim.events.length = 0; }
    if (back.sim.state === 'play') assert.ok(replay(C, { ...kept, log: back.rec.log, print: print(back.sim) }, DT), `${p.id} second replay`);
  }
});

test('a replay that drifts is refused', async () => {
  const C = await loadSim('elephant'), opts = { seed: 1, assist: false, skipIntro: false };
  const s = new C(opts), rec = new Recorder();
  for (let i = 0; i < 300; i++) s.tick(DT, rec.add(inp({ y: 1 })));
  const it = replaying(C, { opts, log: rec.log, print: print(s) }); assert.ok(it.next().value > 0);
  assert.equal(replay(C, { opts, log: rec.log, print: 'nope' }), null);
  assert.equal(replay(class { constructor() { throw new Error('x'); } }, { opts, log: [], print: '' }), null);
});

test('stored places are checked', () => {
  assert.equal(validPlace(null), null); assert.equal(validPlace({ v: 2 }), null);
  assert.deepEqual(validPlace(blankPlace()), blankPlace());
  const d = validPlace({ v: 1, net: 1, at: [1, 2, 3], prog: 'library', apps: { library: 'faq', egypt: 'x', demos: 5 }, shell: { hist: ['Dir;', 4], mine: 'x;' }, egypt: { day: 3, people: 5000, score: 10, t: 20, comic: 2 }, run: { id: 'nope' }, fire: 500 });
  assert.deepEqual(d.apps, { library: 'faq' }); assert.deepEqual(d.shell.hist, ['Dir;']); assert.equal(d.egypt.people, 1024); assert.equal(d.run, null); assert.equal(d.fire, 59);
  assert.equal(validPlace({ v: 1, prog: 'toString', at: [1e9, 0, 0] }).prog, '');
  assert.equal(validPlace({ v: 1, run: { id: 'maze', opts: { seed: 1 }, print: 'a', log: [[-1]] } }).run, null);
});

test('AfterEgypt picks up its journey', () => {
  const kept = { day: 4, people: 180, score: 300, t: 90, comic: 7 };
  const g = new AfterEgypt({ seed: 1, skipIntro: true, done: ['water', 'map'], kept });
  assert.deepEqual([g.scene, g.day, g.people, g.score, g.t, g.comic, g.done.size], ['camp', 4, 180, 300, 90, 7, 2]);
  const f = new AfterEgypt({ seed: 1, skipIntro: true, done: ['god', 'water', 'map', 'quail', 'court', 'battle'], kept });
  assert.equal(f.done.size, 5);
});
