// One still for every camera cut in a stretch of a scene, with where the camera stands.
//   node tests/dark-city/tools/cuts.mjs out_dir chapter:scene:beat[:beats] ...
// Env: Q=low SIZE=480x270 MAX=16 AFTER=0.8
import fs from 'node:fs';
import { launch, serve, open } from './browser.mjs';

const [out, ...specs] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const [w, h] = (process.env.SIZE || '480x270').split('x').map(Number);
const max = +(process.env.MAX || 16), after = +(process.env.AFTER || 0.8);
const s = await serve(), b = await launch();
const p = await open(b, `${s.base}/games/dark-city/?trailer=1&q=${process.env.Q || 'low'}`, { w, h });
p.setDefaultTimeout(600000);
await p.waitForFunction(() => window.__TRAILER__);
for (const sp of specs) {
  const [ch, si, bi = 0, n = 1] = sp.split(':');
  try {
    const res = await p.evaluate(async ([ch, si, bi, n, max, after]) => {
      const A = window.__TRAILER__, R = A.R, draw = R.render, dt = 1 / 20;
      const { botInput } = await import('/games/dark-city/js/core/game.js');
      await A.scene(ch, si, { beat: bi, mute: true, pick: 0 }); const g = A.game;
      const dur = l => Math.min(3, 1.2 + l.text.length / 30);
      g.o.voice.dur = dur; if (g.line) g.line.dur = dur(g.line.l);
      A.script = g => { const k = botInput(g); k.next = false; k.skip = false; if (g.choice && g.beatT < 1) k.pick = -1; return k; };
      const rig = A.stage.rig, res = []; let seen = null, steps = 0, since = 0;
      const r1 = v => v.map(x => +x.toFixed(2)).join(',');
      try {
        R.render = () => {};
        while (res.length < max && !g.leaving && g.bi < bi + n && steps < 20 * 300) {
          A.step(dt); steps++; since += dt;
          const key = `${g.bi}/${g.cam.n}/${rig.key}/${g.vision ? 1 : 0}`;
          if (key === seen && since < 6) continue;
          seen = key; since = 0;
          for (let i = 0; i < after * 20 && !g.leaving; i++) { A.step(dt); steps++; }
          seen = `${g.bi}/${g.cam.n}/${rig.key}/${g.vision ? 1 : 0}`;
          R.render = o => draw({ ...o, cut: true, dt: 0.5 }); A.step(1 / 60);
          R.render = o => draw({ ...o, dt: 0.3 }); for (let m = 0; m < 3; m++) A.step(1 / 60);
          R.render = () => {};
          const who = [...g.actors.values()].filter(a => !a.hidden && a.p).map(a => `${a.id}@${r1(a.p)}${a.pose ? ':' + a.pose : ''}`).slice(0, 6).join(' ');
          res.push({ d: A.frame('image/jpeg', 0.85), tag: `${g.bi}${g.task?.b.k || ''}`, info: `${rig.mode} cam ${r1(R.camera.position.toArray())} ${g.line?.l.text.slice(0, 40) || ''} | ${who}` });
        }
      } finally { R.render = draw; }
      return res;
    }, [ch, +si, +bi, +n, max, after]);
    res.forEach((x, k) => { const f = `${ch}${si}_${String(k).padStart(2, '0')}_${x.tag}`; fs.writeFileSync(`${out}/${f}.jpg`, Buffer.from(x.d.split(',')[1], 'base64')); console.log(f, x.info); });
  } catch (e) { console.log('FAILED', sp, e.message.split('\n')[0]); }
}
await b.close(); s.stop();
