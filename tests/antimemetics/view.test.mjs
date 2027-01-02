// Builds every set and films every scene without a GPU.
import test from 'node:test';
import assert from 'node:assert/strict';
import { headlessView } from './headless.mjs';
import { SCENES } from '../../games/antimemetics/js/campaign.js';
import { Game } from '../../games/antimemetics/js/sim.js';
import { Bot } from '../../games/antimemetics/js/bot.js';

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

test('aiming targets stay on screen and in reach on phones', async () => {
  const { view } = await world;
  for (const [w, h] of [[390, 844], [844, 390]]) {
    view.resize(w, h, 1);
    for (const s of SCENES) for (const [i, b] of s.beats.entries()) {
      if (!['recall', 'shoot', 'link', 'sketch'].includes(b.k)) continue;
      const S = await view.enter(s), g = new Game(s, S.L, { beat: i }); g.noIntro = true; view.bind(g);
      for (let n = 0; n < 200; n++) {
        g.step(0.1); for (const e of g.events.splice(0)) view.handle(e);
        if (n % 20) continue;
        view.render(1);
        for (const m of g.beat.motes) {
          const p = view.moteScreen(g.beat, m), where = `${s.key} ${b.k} at ${w}x${h}`;
          assert.ok(p.x > 20 && p.x < w - 20 && p.y > 20 && p.y < h - 20, `${where}: ${p.x},${p.y}`);
          assert.ok(Math.abs(m.x) <= 1 && Math.abs(m.y) <= 1, `${where} out of keyboard reach`);
        }
      }
    }
  }
});

test('resuming partway restores what the set had revealed', async () => {
  const { view } = await world; view.resize(1280, 720, 1);
  const s = SCENES.find(s => s.key === 'walkers/shore'), S = await view.enter(s);
  const g = new Game(s, S.L, { beat: s.beats.findIndex(b => b.k === 'sketch') }); view.bind(g);
  g.step(1 / 60); for (const e of g.events.splice(0)) view.handle(e); view.render(0.1);
  assert.ok(S.layers.reveal.on && S.layers.reveal.group.visible);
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
