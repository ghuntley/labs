// Captures the fixed comparison shots in shots.json.
//   node tests/dark-city/bench/shoot.mjs out_dir [--only regex] [--tag act1,face,hero,hotel] [--list file.json]
//        [--q high] [--size 1280x720] [--args 'x=1'] [--settle n] [--keep] [--eval 'js over A and g'] [--bars] [--flags '...']
// Besides the fields in seek.mjs a shot may carry `lens` (['single', 'emma', 'cu', {...}], see js/view/lens.js), `cam` (a camera for A.cam, or a shot name), `eval` (js over A and g),
// `warm` (seconds of full simulation before the still, default 1.5) and `seed`.
// Writes <id>.jpg and appends cost and camera facts to log.jsonl. Compare with sheet.py.
import fs from 'node:fs';
import { launch, serve, open } from '../tools/browser.mjs';

const [out, ...av] = process.argv.slice(2), O = {};
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) O[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true;
let list = JSON.parse(fs.readFileSync(O.list || new URL('./shots.json', import.meta.url), 'utf8'));
if (O.only) list = list.filter(s => new RegExp(O.only).test(s.id));
if (O.tag) list = list.filter(s => O.tag.split(',').some(x => [s.act, s.ch, s.set, ...(s.tags || [])].includes(x)));
if (O.keep) list = list.filter(s => !fs.existsSync(`${out}/${s.id}.jpg`));
const [w, h] = (O.size || '1280x720').split('x').map(Number);
fs.mkdirSync(out, { recursive: true });

const srv = await serve(), browser = await launch(typeof O.flags === 'string' ? O.flags.split(' ') : []);
let page, logs = [], n = 0, bad = 0;
const fresh = async () => {
  await page?.close().catch(() => {});
  page = await open(browser, `${srv.base}/games/dark-city/?trailer=1&q=${O.q || 'high'}${O.args ? '&' + O.args : ''}`, { w, h });
  page.setDefaultTimeout(600000);
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text().slice(0, 240)); });
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  await page.waitForFunction(() => window.__TRAILER__);
};
await fresh();
for (const s of list) {
  if (n++ && n % 25 === 0) await fresh();
  const t0 = Date.now(); logs = [];
  try {
    const r = await page.evaluate(async ([s, O]) => {
      const A = window.__TRAILER__, R = A.R;
      const { locate, trigger, drive, LIMIT } = await import('/tests/dark-city/bench/seek.mjs');
      const { botInput } = await import('/games/dark-city/js/core/game.js');
      const { si, beat } = locate(A.STORY[s.ch], s), cond = trigger(s), dt = 1 / 30;
      let seeking = !!cond, lost = false;
      await A.scene(s.ch, si, { beat, mute: true, pick: s.pick || 0, seed: s.seed || 7, bars: !!O.bars, setup: g => {
        for (let t = 0; cond && !cond(g); t += dt) {
          if (g.leaving || t > LIMIT) { lost = true; break; }
          g.update(dt, drive(botInput, g, true)); g.events.length = 0;
        }
        seeking = false;
      } });
      if (lost) throw new Error('never reached');
      const g = A.game;
      if (g.line) await A.prepare([g.line.l.key]);
      A.script = g => drive(botInput, g, seeking, s.idle);
      const at = s.line && g.line ? Math.min(s.at ?? 1, g.line.dur * 0.7) : s.at ?? 1, warm = Math.min(at, s.warm ?? 1.5);
      if (at > warm) A.skip(at - warm);
      const run = code => new Function('A', 'g', `return (async () => { ${code} })()`)(A, g);
      if (s.eval) await run(s.eval);
      if (O.eval) await run(O.eval);
      if (s.lens) { const L = await import('/games/dark-city/js/view/lens.js'), [kind, ...args] = s.lens, sh = L[kind](...args); let t = 0; A.cam((d, g, rig) => rig.authored(g, sh, t += d)); }
      if (typeof s.cam === 'string') { const sh = g.kit.shots[s.cam]; A.cam((d, g, rig) => rig.authored(g, sh, (sh.dur || 0) * 0.5)); } else if (s.cam) A.cam(s.cam);
      A.advance(warm, dt);
      await R.ready?.();
      A.settle(O.settle ? +O.settle : undefined);
      const st = R.stats?.() || {}, rig = A.stage.rig;
      return { d: A.frame('image/jpeg', 0.9), st: { set: g.setId, beat: g.bi, kind: g.task?.b.k, mode: rig.mode, fov: +rig.fov.toFixed(1), cam: rig.pos.map(v => +v.toFixed(2)), calls: st.calls, tris: st.tris, look: st.look, stats: st } };
    }, [s, O]);
    fs.writeFileSync(`${out}/${s.id}.jpg`, Buffer.from(r.d.split(',')[1], 'base64'));
    const { stats, ...st } = r.st, row = { id: s.id, ms: Date.now() - t0, ...st, logs: [...new Set(logs)].slice(0, 5) };
    fs.appendFileSync(`${out}/log.jsonl`, JSON.stringify({ ...row, stats }) + '\n');
    console.log(JSON.stringify(row));
  } catch (e) { bad++; console.log('FAIL', s.id, String(e.message).slice(0, 300), logs.slice(0, 3).join(' ')); await fresh(); }
}
await browser.close(); srv.stop();
process.exit(bad ? 1 : 0);
