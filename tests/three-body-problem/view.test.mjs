// Builds every set and films every scene without a GPU.
import test from 'node:test';
import assert from 'node:assert/strict';
import { headlessView } from './headless.mjs';
import { SCENES } from '../../games/three-body-problem/js/campaign.js';
import { Game } from '../../games/three-body-problem/js/sim.js';
import { Bot } from '../../games/three-body-problem/js/bot.js';

const world = headlessView('min');

test('every scene can be staged and filmed', async () => {
  const { view, missing } = await world;
  for (const s of SCENES) {
    const S = await view.enter(s), g = new Game(s, S.L), bot = new Bot(g, { talkS: 0.1, gap: 0.1 });
    view.bind(g); view.peers = [{ id: 1, x: g.p.x + 1, y: g.p.y, z: g.p.z, yaw: 0, a: 3, speed: 0 }];
    for (let n = 0; n < 12000 && !g.done; n++) {
      g.step(1 / 20, bot.think(1 / 20));
      const ev = g.events.splice(0); for (const e of ev) view.handle(e);
      if (!ev.length && n % 15) continue;
      view.render(0.3);
      const c = view.camPos, l = view.camLook;
      assert.ok(Number.isFinite(c.x + c.y + c.z + l.x + l.y + l.z + view.fov), `${s.key}: camera lost in ${g.mode}`);
      const B = g.beat;
      if (B?.motes && B.t > 0.5) for (const m of B.motes) {
        if (m.done) continue;
        const p = view.moteScreen(B, m); assert.ok(p.vis, `${s.key}: ${B.k} target ${m.i} is off screen`);
        const q = view.toAim(B, p.x, p.y); assert.ok(Math.hypot(q.x - m.x, q.y - m.y) < 0.1, `${s.key}: aim mapping`);
      }
    }
    assert.ok(g.done, s.key);
  }
  assert.deepEqual([...missing], []);
});

test('targets and instruments stay on screen and in reach on phones', async () => {
  const { view } = await world;
  for (const [w, h] of [[390, 844], [844, 390]]) {
    view.resize(w, h, 1);
    for (const s of SCENES) for (const [i, b] of s.beats.entries()) {
      if (!['recall', 'shoot', 'link', 'sketch', 'track', 'tune', 'orbit', 'pool'].includes(b.k)) continue;
      // leaving each one partway through also checks that it can be abandoned
      const S = await view.enter(s), g = new Game(s, S.L, { beat: i }); g.noIntro = true; view.bind(g);
      const where = `${s.key} ${b.k} at ${w}x${h}`;
      for (let n = 0; n < (b.k === 'track' ? 100 : 60); n++) {
        g.step(0.1); for (const e of g.events.splice(0)) view.handle(e);
        if (n % 10 !== 9) continue;
        view.render(1);
        for (const m of g.beat.motes || []) {
          const p = view.moteScreen(g.beat, m);
          assert.ok(p.x > 20 && p.x < w - 20 && p.y > 20 && p.y < h - 20, `${where}: ${p.x},${p.y}`);
          assert.ok(Math.abs(m.x) <= 1 && Math.abs(m.y) <= 1, `${where} out of keyboard reach`);
        }
      }
      if (g.beat.mode === 'play') {
        assert.ok(view.beatV.inst, where);
        for (const [x, y] of [[0.9, 0.9], [-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9]]) assert.ok(view.moteScreen(g.beat, { x, y }).vis, `${where}: corner off screen`);
        if (b.kind === 'evolve') {
          const at = (x, y) => Math.floor((view.toPlay(g.beat, x, y).x + 1) * 1.5);
          assert.deepEqual(w < h ? [at(w / 2, h * 0.3), at(w / 2, h * 0.5), at(w / 2, h * 0.7)] : [at(w * 0.25, h / 2), at(w / 2, h / 2), at(w * 0.75, h / 2)], [0, 1, 2], where);
        }
      }
    }
  }
});

test('resuming partway restores what the set had revealed and the sky above it', async () => {
  const { view } = await world; view.resize(1280, 720, 1);
  const s = SCENES.find(s => s.key === 'newton/qin1'), S = await view.enter(s);
  const g = new Game(s, S.L, { beat: s.beats.findIndex(b => b.k === 'recall') }); view.bind(g);
  g.step(1 / 60); for (const e of g.events.splice(0)) view.handle(e); view.render(0.1);
  assert.ok(S.layers.formation.on && S.layers.formation.group.visible);
  assert.equal(view.sky.name, 'syzygy');
});

test('a scene opened cold brings every model it uses', async () => {
  const { view } = await world; view.resize(1280, 720, 1);
  const { MODELS, GROUPS } = await import('../../games/three-body-problem/js/gfx/models.js');
  const { buildSet } = await import('../../games/three-body-problem/js/world/sets.js');
  const { modelsOf } = await import('../../games/three-body-problem/js/view.js');
  const pack = {}; for (const g in GROUPS) for (const n of GROUPS[g].split(' ')) pack[n] = g;
  const kept = { ...MODELS };
  try {
    for (const s of SCENES) {
      const S0 = buildSet(s), have = new Set([...S0.props.map(p => p.name), ...S0.need, ...modelsOf(s, S0)].map(n => GROUPS[n] ? n : pack[n]));
      for (const n in kept) if (have.has(pack[n])) MODELS[n] = kept[n]; else delete MODELS[n];
      const S = await view.enter(s), g = new Game(s, S.L), bot = new Bot(g, { talkS: 0.1, gap: 0.1 });
      view.bind(g);
      for (let n = 0; n < 12000 && !g.done; n++) {
        g.step(1 / 20, bot.think(1 / 20));
        const ev = g.events.splice(0); for (const e of ev) view.handle(e);
        if (ev.length || n % 30 === 0) view.render(0.3);
      }
      assert.ok(g.done, s.key);
    }
  } finally { Object.assign(MODELS, kept); }
});

test('resuming at a choice keeps the whole head in frame', async () => {
  const { view } = await world; view.resize(1280, 720, 1);
  for (const s of SCENES) {
    const beat = s.beats.findIndex(b => b.k === 'choice'); if (beat < 0) continue;
    const S = await view.enter(s), g = new Game(s, S.L, { beat }); g.noIntro = true; view.bind(g);
    for (let n = 0; n < 20; n++) { g.step(0.05); for (const e of g.events.splice(0)) view.handle(e); view.render(0.05); }
    if (!view.shot?.subj) continue;
    const top = view.head(view.shot.subj); top.y += 0.14; view.R.cam.updateMatrixWorld(); top.project(view.R.cam);
    assert.ok(top.y < 1 && Math.abs(top.x) < 1, `${s.key}: head at ${top.x.toFixed(2)}, ${top.y.toFixed(2)}`);
  }
});
