// Shoots benchmark shots with and without baked light, in the same frame.
//   node tests/dark-city/bake/compare.mjs out [--only regex] [--sets hotel,home] [--list file] [--q medium] [--size 960x540]
//        [--variants 'name={tune json};name2={...}'] [--debug 1,2,5] [--nooff] [--args x=1] [--keep] [--part i/n]
// Writes out/on/<id>.jpg, out/off/<id>.jpg, out/<variant>/<id>.jpg and out/log.jsonl.
import fs from 'node:fs';
import { launch, serve, open } from '../tools/browser.mjs';

const [out, ...av] = process.argv.slice(2), O = {};
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) O[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true;
let list = JSON.parse(fs.readFileSync(O.list || new URL('../bench/shots.json', import.meta.url), 'utf8'));
const index = JSON.parse(fs.readFileSync(new URL('../../../games/dark-city/assets/bake/index.json', import.meta.url), 'utf8'));
if (O.only) list = list.filter(s => new RegExp(O.only).test(s.id));
else list = list.filter(s => (O.sets ? O.sets.split(',').includes(s.set) : index.sets[s.set]));
if (O.part) { const [i, n] = O.part.split('/').map(Number); list = list.filter((_, k) => k % n === i); }
if (O.keep) list = list.filter(s => !fs.existsSync(`${out}/on/${s.id}.jpg`));
const variants = O.variants ? O.variants.split(';').map(v => [v.slice(0, v.indexOf('=')), JSON.parse(v.slice(v.indexOf('=') + 1))]) : [];
for (const d of (O.debug ? String(O.debug).split(',') : [])) variants.push([`d${d}`, { debug: +d }]);
const [w, h] = (O.size || '960x540').split('x').map(Number);
for (const d of ['on', 'off', ...variants.map(v => v[0])]) fs.mkdirSync(`${out}/${d}`, { recursive: true });

const srv = await serve(), browser = await launch();
let page, logs = [], n = 0, bad = 0;
const fresh = async () => {
  await page?.close().catch(() => {});
  page = await open(browser, `${srv.base}/games/dark-city/?trailer=1&q=${O.q || 'medium'}${O.args ? '&' + O.args : ''}`, { w, h });
  page.setDefaultTimeout(600000);
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text().slice(0, 300)); });
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  await page.waitForFunction(() => window.__TRAILER__);
};
await fresh();
for (const s of list) {
  if (n++ && n % 20 === 0) await fresh();
  logs = []; const t0 = Date.now();
  try {
    const r = await page.evaluate(async ([s, variants, off]) => {
      const A = window.__TRAILER__, R = A.R, B = R.baker;
      const { locate, trigger, drive, LIMIT } = await import('/tests/dark-city/bench/seek.mjs');
      const { botInput } = await import('/games/dark-city/js/core/game.js');
      const { si, beat } = locate(A.STORY[s.ch], s), cond = trigger(s), dt = 1 / 30;
      let lost = false; const t0 = performance.now();
      await A.scene(s.ch, si, { beat, mute: true, pick: s.pick || 0, seed: s.seed || 7, setup: g => {
        for (let t = 0; cond && !cond(g); t += dt) { if (g.leaving || t > LIMIT) { lost = true; break; } g.update(dt, drive(botInput, g, true)); g.events.length = 0; }
      } });
      if (lost) throw new Error('never reached');
      const load = performance.now() - t0, g = A.game;
      A.script = g => drive(botInput, g, false, s.idle);
      const at = s.line && g.line ? Math.min(s.at ?? 1, g.line.dur * 0.7) : s.at ?? 1, warm = Math.min(at, s.warm ?? 1.5);
      if (at > warm) A.skip(at - warm);
      if (typeof s.cam === 'string') { const sh = g.kit.shots[s.cam]; A.cam((d, g, rig) => rig.authored(g, sh, (sh.dur || 0) * 0.5)); } else if (s.cam) A.cam(s.cam);
      A.advance(warm, dt); await R.ready?.();
      const shot = () => { A.settle(); return A.frame('image/jpeg', 0.9); };
      const im = { on: shot() }, st = B.status;
      for (const [name, t] of variants) {
        const keep = { ...B.tune }; Object.assign(B.tune, t); B.sync(); im[name] = shot(); Object.assign(B.tune, keep); B.sync();
      }
      let tOn = 0, tOff = 0;
      if (off && st?.active) {
        let t = performance.now(); R.rebake(); tOn = performance.now() - t;
        const sup = B.supply, rdy = B.ready; B.supply = () => { B.clear(); return null; }; B.ready = () => false;
        t = performance.now(); R.rebake(); tOff = performance.now() - t;
        im.off = shot(); B.supply = sup; B.ready = rdy;
      }
      return { im, st: { set: g.setId, ...st, load: Math.round(load), tOn: Math.round(tOn), tOff: Math.round(tOff) } };
    }, [s, variants, !O.nooff]);
    for (const k in r.im) fs.writeFileSync(`${out}/${k}/${s.id}.jpg`, Buffer.from(r.im[k].split(',')[1], 'base64'));
    const row = { id: s.id, ms: Date.now() - t0, ...r.st, logs: [...new Set(logs)].slice(0, 4) };
    fs.appendFileSync(`${out}/log.jsonl`, JSON.stringify(row) + '\n');
    console.log(`${s.id.padEnd(16)} ${String(row.file).padEnd(22)} ${row.why} geo=${(row.geo ?? 0).toFixed(2)} lamps=${(row.lamps ?? 0).toFixed(2)} tagged=${row.tagged} blend=${(row.blend ?? 0).toFixed(2)} bake ${row.tOn}/${row.tOff}ms ${row.logs.join(' | ')}`);
  } catch (e) { bad++; console.log('FAIL', s.id, String(e.message).slice(0, 300), logs.slice(0, 3).join(' ')); await fresh(); }
}
await browser.close(); srv.stop();
process.exit(bad ? 1 : 0);
