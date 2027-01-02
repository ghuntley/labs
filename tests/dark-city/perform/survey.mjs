// Plays the story and measures how every posed body meets its set.
//   node tests/dark-city/perform/survey.mjs out.json [chapter...]
// Env: Q=low OFF=1 (without automatic fitting) PART=i/n ONLY=regex
import fs from 'node:fs';
import { launch, serve, open } from '../tools/browser.mjs';
import { Game, botInput } from '../../../games/dark-city/js/core/game.js';
import { sets, story } from '../../../games/dark-city/js/story/content.js';
import { lines, CHAPTERS } from '../../../games/dark-city/js/story/index.js';

const [out, ...chs] = process.argv.slice(2);
const WANT = /^(sit|sleepSlump|sleepCounter|sleepWall|lie|kneel|work|lean|play|caged|crouch|row|recline|hang|write|cower|climb)/;
const [part, parts] = (process.env.PART || '0/1').split('/').map(Number);

// which scenes hold posed bodies
const todo = [];
for (const ch of chs.length ? chs : Object.keys(story)) {
  const g = new Game({ sets, lines, voice: { dur: () => 0.6, say() {}, stop() {} } }); g.start(story[ch]);
  const seen = new Set(); let t = 0;
  while (!g.ended && t < 3000) {
    g.update(1 / 15, botInput(g)); g.events.length = 0; t += 1 / 15;
    for (const a of g.actors.values()) if (a.show && WANT.test(a.pose || '')) { seen.add(g.si); break; }
  }
  for (const si of seen) if (!process.env.ONLY || new RegExp(process.env.ONLY).test(`${ch}/${story[ch].scenes[si].id}`)) todo.push([ch, si]);
}
const mine = todo.filter((_, i) => i % parts === part);
console.log(mine.length, 'scenes');

const srv = await serve(), b = await launch();
let page, rows = [], n = 0;
const fresh = async () => {
  await page?.close().catch(() => {});
  page = await open(b, `${srv.base}/games/dark-city/?trailer=1&q=${process.env.Q || 'low'}`, { w: 320, h: 180 });
  page.setDefaultTimeout(300000); await page.waitForFunction(() => window.__TRAILER__);
};
await fresh();
for (const [ch, si] of mine) {
  if (n++ && n % 15 === 0) await fresh();
  const t0 = Date.now();
  try {
    const r = await page.evaluate(async ([ch, si, want, off]) => {
      const A = window.__TRAILER__, WANT = new RegExp(want), { measure } = await import('/tests/dark-city/perform/measure.mjs');
      const { TUNE } = await import('/games/dark-city/js/perform/tuning.js');
      if (off) { TUNE.autoFit = 0; TUNE.footLock = 0; }
      await A.scene(ch, si, { mute: true });
      const g = A.game, st = A.stage, W = st.perform.surfaces(), rows = [], seen = new Map();
      A.hurry = true;
      let cost = 0, tris = 0, k = 0;
      for (let i = 0; i < 1500 && !g.leaving; i++) {
        if (g.line && g.line.t > 0.3) g.line.t = Math.max(g.line.t, g.line.dur);
        A.advance(0.2, 0.1);
        for (const a of g.actors.values()) {
          if (!a.show || !WANT.test(a.pose || '') || a.speed > 0.1) continue;
          const key = `${a.id}|${a.pose}|${a.ride || a.p.map(v => Math.round(v * 2)).join()}`;
          const m = (seen.get(key) || 0) + 1; seen.set(key, m);
          if (m !== 8) continue;
          const f = st.figs.get(a.id)?.fig; if (!f?.cur) continue;
          const t1 = performance.now(), P = W.patch(a.p[0], a.p[1] + 0.9, a.p[2], 1.3, 1.5, 1.3); cost += performance.now() - t1; tris = Math.max(tris, P.n); k++;
          const props = W.near(a.p[0], a.p[1], a.p[2], 0.5).map(o => o.userData.id || o.userData.kind || o.name).slice(0, 4);
          rows.push({ ch, sc: g.scene.id, set: g.setId, b: g.bi, t: +g.beatT.toFixed(1), who: a.id, model: a.model, pose: a.pose, clip: f.cur.name, ride: a.ride || '', car: f.ride?.kind || '', p: a.p.map(v => +v.toFixed(2)), yaw: +a.yaw.toFixed(2), props, ...measure(f, P), fit: f.fitReport?.() });
        }
      }
      return { rows, cost: k ? cost / k : 0, tris, meshes: W.list.length };
    }, [ch, si, WANT.source, !!process.env.OFF]);
    const act = CHAPTERS.find(c => c.id === ch)?.act;
    for (const x of r.rows) rows.push({ act, ...x });
    console.log(`${ch}/${story[ch].scenes[si].id} ${r.rows.length} bodies, patch ${r.cost.toFixed(1)} ms, ${r.tris} tris, ${r.meshes} meshes, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    fs.writeFileSync(out, JSON.stringify(rows));
  } catch (e) { console.log('FAIL', ch, si, e.message.slice(0, 300)); await fresh(); }
}
await b.close(); srv.stop();
