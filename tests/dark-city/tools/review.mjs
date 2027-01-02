// Deterministic stills through the capture hook, for judging sets and staging.
//   node tests/dark-city/tools/review.mjs out_dir spec ...
// spec: chapter[:scene[:beat[:seconds[:shot]]]]
//   scene  index or id; omitted means every scene of the chapter
//   beat   index, kind or part of a goal (use + for spaces); omitted means the first beat and the first playable one
//   shot   a shot name of the set, or * for every shot of the set
//   set=hotel  every shot of the first scene that uses that set
// Env: Q=medium SIZE=960x540 BOT=1 (autopilot plays) HUD=1 EVAL='js with A and g in scope' FRAMES=6
import fs from 'node:fs';
import { launch, serve, open } from './browser.mjs';
import { story } from '../../../games/dark-city/js/story/content.js';

const [out, ...specs] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const [w, h] = (process.env.SIZE || '960x540').split('x').map(Number);
const jobs = [];
for (const spec of specs) {
  if (spec.startsWith('set=')) {
    const id = spec.slice(4); let hit;
    for (const c in story) story[c].scenes.forEach((s, i) => { if (!hit && s.set === id) hit = [c, i]; });
    if (!hit) { console.log('no scene uses', id); continue; }
    jobs.push({ ch: hit[0], si: hit[1], beat: 0, secs: 1, shot: '*', tag: id }); continue;
  }
  const [ch, sc, bt, secs = 2, shot] = spec.split(':');
  if (ch === 'shift') { jobs.push({ ch, si: 0, beat: 0, secs: +secs, shot }); continue; }
  const scenes = story[ch].scenes;
  scenes.forEach((s, si) => {
    if (sc !== undefined && sc !== '' && sc !== String(si) && sc !== s.id) return;
    if (bt) { const q = bt.replace(/\+/g, ' '); jobs.push({ ch, si, ...(/^\d+$/.test(q) ? { beat: +q } : { to: q }), secs: +secs, shot }); return; }
    jobs.push({ ch, si, beat: 0, secs: +secs, shot });
    const p = s.beats.findIndex(b => b.k !== 'cut' && b.k !== 'do' && !b.when);
    if (p > 0 && !shot) jobs.push({ ch, si, beat: p, secs: +secs });
  });
}
const s = await serve(), b = await launch();
const p = await open(b, `${s.base}/games/dark-city/?trailer=1&q=${process.env.Q || 'medium'}`, { w, h });
p.setDefaultTimeout(300000);
await p.waitForFunction(() => window.__TRAILER__);
const save = (name, d) => fs.writeFileSync(`${out}/${name}.jpg`, Buffer.from(d.split(',')[1], 'base64'));
for (const j of jobs) {
  const t0 = Date.now();
  try {
    const r = await p.evaluate(async ([j, bot, hud, code, frames]) => {
      const A = window.__TRAILER__;
      await A.scene(j.ch, j.si, { beat: j.beat, to: j.to, mute: true, idle: !bot, hud });
      const g = A.game;
      for (let i = 0; i < j.secs * 30; i++) { if (!bot && g.line && g.line.t > 1.5 && i < j.secs * 30 - 60) g.line.t = g.line.dur; A.skip(1 / 30); }
      if (code) await (new Function('A', 'g', `return (async () => { ${code} })()`))(A, g);
      const names = j.shot === '*' ? Object.keys(g.kit.shots) : [j.shot];
      const res = [];
      for (const n of names) {
        if (n) { const sh = g.kit.shots[n]; if (!sh) throw new Error('no shot ' + n); A.cam((dt, g, rig) => { const v = rig.authored(g, sh, (sh.dur || 0) * 0.5); return v; }); }
        A.stage.rig.key = '';
        for (let i = 0; i < frames; i++) A.step(1 / 30);
        res.push({ n, d: A.frame('image/jpeg', 0.88), st: A.state() });
      }
      return { res, stats: A.R.stats?.() };
    }, [j, !!process.env.BOT, !!process.env.HUD, process.env.EVAL, +(process.env.FRAMES || 6)]);
    for (const x of r.res) {
      if (process.env.HUD) { await p.screenshot({ path: `${out}/${j.ch}_${j.si}_${x.st.beat}.jpg`, quality: 88 }); continue; }
      save(`${j.tag || j.ch}_${j.si}_${String(j.beat ?? x.st.beat).padStart(2, '0')}${x.n ? '_' + x.n : ''}`, x.d);
    }
    console.log(`${j.ch}:${j.si}:${r.res[0]?.st.beat} ${r.res[0]?.st.task} "${r.res[0]?.st.goal}" ${((Date.now() - t0) / 1000).toFixed(1)}s ${JSON.stringify(r.stats || {}).slice(0, 200)}`);
  } catch (e) { console.log('FAILED', JSON.stringify(j), e.message.split('\n')[0]); }
}
await b.close(); s.stop();
