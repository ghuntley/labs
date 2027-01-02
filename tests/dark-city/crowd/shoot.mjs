// Photographs crowds in the game, loading each scene once.
//   node tests/dark-city/crowd/shoot.mjs out_dir [--list file.json] [--only regex] [--q medium] [--size 960x540]
//        [--tune 'T.ranks.upK=2'] [--eval 'js over A, g, C'] [--args 'crowd=0'] [--strip n --every s]
// A shot: { id, ch, scene, beat, at, cam: {pos, at, fov} | name, eval, bow, frozen }. Shots of one scene run in order on the same load.
import fs from 'node:fs';
import { launch, serve, open } from '../tools/browser.mjs';

const [out, ...av] = process.argv.slice(2), O = {};
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) O[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true;
let list = JSON.parse(fs.readFileSync(O.list || new URL('./ranks.json', import.meta.url), 'utf8'));
if (O.only) list = list.filter(s => new RegExp(O.only).test(s.id));
const [w, h] = (O.size || '960x540').split('x').map(Number);
fs.mkdirSync(out, { recursive: true }); fs.rmSync(`${out}/log.jsonl`, { force: true });
const srv = await serve(), browser = await launch();
const page = await open(browser, `${srv.base}/games/dark-city/?trailer=1&q=${O.q || 'medium'}${O.args ? '&' + O.args : ''}`, { w, h });
page.setDefaultTimeout(300000);
await page.waitForFunction(() => window.__TRAILER__, null, { timeout: 90000 });
if (O.tune) await page.evaluate(async code => { const { TUNE: T } = await import('/games/dark-city/js/crowd/tuning.js'); new Function('T', code)(T); }, O.tune);
let cur = '';
for (const s of list) {
  const key = `${s.ch}/${s.scene}/${s.beat || 0}/${s.line || ''}`, t0 = Date.now();
  const r = await page.evaluate(async ([s, O, fresh]) => {
    const A = window.__TRAILER__, R = A.R;
    const { locate, trigger, drive, LIMIT } = await import('/tests/dark-city/bench/seek.mjs');
    const { botInput } = await import('/games/dark-city/js/core/game.js');
    const dt = 1 / 30;
    if (fresh) {
      const { si, beat } = locate(A.STORY[s.ch], s), cond = trigger(s);
      await A.scene(s.ch, si, { beat, mute: true, seed: 7, setup: g => { for (let t = 0; cond && !cond(g) && !g.leaving && t < LIMIT; t += dt) { g.update(dt, drive(botInput, g, true)); g.events.length = 0; } } });
      const g = A.game; if (g.line) await A.prepare([g.line.l.key]);
      A.script = g => drive(botInput, g, false, s.idle);
      A.advance(s.at ?? 1, dt); await R.ready?.();
    }
    const g = A.game, C = A.stage.cast.crowds;
    const run = code => new Function('A', 'g', 'C', `return (async () => { ${code} })()`)(A, g, C);
    if (s.bow !== undefined) g.exec({ set: ['ranks', s.bow], dur: 0, bg: true });
    if (s.frozen !== undefined) g.frozen = s.frozen;
    if (s.eval) await run(s.eval); if (O.eval) await run(O.eval);
    if (typeof s.cam === 'string') { const sh = g.kit.shots[s.cam]; A.cam((d, g, rig) => rig.authored(g, sh, (sh.dur || 0) * 0.5)); } else if (s.cam) A.cam({ ap: 0, ...s.cam }); else if (s.cam !== undefined || fresh) A.cam(null);
    A.advance(s.wait ?? 0.5, dt);
    const frames = [];
    for (let i = 0; i < (+O.strip || 1); i++) {
      if (i) A.advance(+O.every || 0.25, dt);
      A.settle(O.settle ? +O.settle : undefined); frames.push(A.frame('image/jpeg', 0.9));
    }
    const st = R.stats?.() || {};
    return { frames, st: { calls: st.calls, tris: st.tris, crowd: C?.stats?.() } };
  }, [s, O, key !== cur || !!s.fresh]);
  cur = key;
  r.frames.forEach((d, i) => fs.writeFileSync(`${out}/${s.id}${r.frames.length > 1 ? '_' + i : ''}.jpg`, Buffer.from(d.split(',')[1], 'base64')));
  const row = { id: s.id, ms: Date.now() - t0, ...r.st };
  fs.appendFileSync(`${out}/log.jsonl`, JSON.stringify(row) + '\n'); console.log(JSON.stringify(row));
}
await browser.close(); srv.stop();
