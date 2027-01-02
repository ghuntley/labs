// A contact reel: plays scenes through and keeps stills spread over each one.
//   node tests/dark-city/tools/reel.mjs out_dir chapter[:scene] ...
// Env: Q=low SIZE=480x270 N=6 (stills per scene) PICK=0
import fs from 'node:fs';
import { launch, serve, open } from './browser.mjs';
import { story } from '../../../games/dark-city/js/story/content.js';

const [out, ...specs] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const [w, h] = (process.env.SIZE || '480x270').split('x').map(Number), N = +(process.env.N || 6), pick = +(process.env.PICK || 0);
const order = Object.keys(story), jobs = [];
for (const sp of specs.length ? specs : order) {
  const [c, i] = sp.split(':');
  story[c].scenes.forEach((_, j) => { if (i === undefined || +i === j) jobs.push([c, j]); });
}
const s = await serve(), b = await launch();
const p = await open(b, `${s.base}/games/dark-city/?trailer=1&q=${process.env.Q || 'low'}`, { w, h });
p.setDefaultTimeout(600000);
await p.waitForFunction(() => window.__TRAILER__);
for (const [c, i] of jobs) {
  try {
    const r = await p.evaluate(async ([c, i, N, pick]) => {
      const A = window.__TRAILER__, R = A.R, draw = R.render, dt = 1 / 15;
      const { Game, botInput } = await import('/games/dark-city/js/core/game.js');
      const { lines } = await import('/games/dark-city/js/story/index.js');
      const dur = l => Math.min(3, 1 + l.text.length / 30);
      const input = g => { const k = botInput(g); k.next = false; k.skip = false; if (g.choice && g.beatT < 0.6) k.pick = -1; return k; };
      const probe = new Game({ sets: A.SETS, lines, voice: { dur, say() {}, stop() {} }, seed: 7, deft: true }); probe.botPick = pick;
      probe.start(A.STORY[c], { scene: i }); let total = 0;
      while (!probe.leaving && total < 15 * 600) { probe.update(dt, input(probe)); probe.events.length = 0; total++; }
      await A.scene(c, i, { mute: true, pick }); const g = A.game;
      g.o.voice.dur = dur; if (g.line) g.line.dur = dur(g.line.l);
      A.script = input;
      const res = []; let n = 0, calls = 0;
      try {
        for (let k = 0; k < N; k++) {
          const at = Math.max(12, Math.round(total * (k + 0.35) / N));
          R.render = () => {};
          while (n < at && !g.leaving) { A.step(dt); n++; }
          if (g.leaving) break;
          R.render = o => draw({ ...o, cut: true, dt: 0.5 }); A.step(1 / 60);
          R.render = o => draw({ ...o, dt: 0.3 }); for (let m = 0; m < 4; m++) A.step(1 / 60);
          calls = Math.max(calls, R.stats?.().calls || 0);
          res.push({ d: A.frame('image/jpeg', 0.85), tag: `${g.bi}${g.task?.b.k || ''}` });
        }
      } finally { R.render = draw; }
      return { res, calls, secs: total / 15 };
    }, [c, i, N, pick]);
    const pre = `${String(order.indexOf(c) + 1).padStart(2, '0')}${c}${i}`;
    r.res.forEach((x, k) => fs.writeFileSync(`${out}/${pre}_${k}_${x.tag}.jpg`, Buffer.from(x.d.split(',')[1], 'base64')));
    console.log(`${c}:${i} ${story[c].scenes[i].set} ${r.secs.toFixed(0)}s ${r.res.length} stills, up to ${r.calls} calls`);
  } catch (e) { console.log('FAILED', c, i, e.message.split('\n')[0]); }
}
await b.close(); s.stop();
