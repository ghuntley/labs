// Renders each benchmark shot once per variant, loading the scene once.
//   node tests/dark-city/gfx/variants.mjs out --v 'name=js over R, A, g' --v 'other=...' [--only re] [--tag t] [--list f]
//        [--q medium] [--size 640x360] [--args x=1] [--settle n] [--part i/n] [--scenes] [--keep] [--live n] [--webkit]
// Writes out/<name>/<id>.jpg and log.jsonl in the form measure.py and bench/sheet.py read.
// --webkit renders in WebKit. --scenes visits every scene of the story instead of the benchmark shots. --live n plays n frames instead of settling.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { launch, serve, open } from '../tools/browser.mjs';

const [out, ...av] = process.argv.slice(2), O = { v: [] };
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) { const k = av[i].slice(2), v = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true; if (k === 'v') O.v.push([v.slice(0, v.indexOf('=')), v.slice(v.indexOf('=') + 1)]); else O[k] = v; }
if (!O.v.length) O.v.push(['a', '']);
let list;
if (O.scenes) {
  const { story } = await import('../../../games/dark-city/js/story/content.js');
  list = Object.entries(story).flatMap(([ch, c]) => c.scenes.map(s => ({ id: `${ch}_${s.id}`, ch, scene: s.id, set: s.set, beat: +(O.beat || 0), at: +(O.at || 2.5) })));
} else list = JSON.parse(fs.readFileSync(O.list || new URL('../bench/shots.json', import.meta.url), 'utf8'));
if (O.only) list = list.filter(s => new RegExp(O.only).test(s.id));
if (O.tag) list = list.filter(s => O.tag.split(',').some(x => [s.act, s.ch, s.set, ...(s.tags || [])].includes(x)));
if (O.part) { const [i, n] = O.part.split('/').map(Number), k = Math.ceil(list.length / n); list = list.slice(i * k, i * k + k); }
if (O.keep) list = list.filter(s => !fs.existsSync(`${out}/${O.v.at(-1)[0]}/${s.id}.jpg`));
for (const [n] of O.v) fs.mkdirSync(`${out}/${n}`, { recursive: true });
const [w, h] = (O.size || '640x360').split('x').map(Number);
const webkit = () => { const req = createRequire(import.meta.url); let pw; for (const p of ['playwright-core', '/tmp/pw/node_modules/playwright-core']) { try { pw = req(p); break; } catch {} } return pw.webkit.launch(); };
const srv = await serve(), browser = await (O.webkit ? webkit() : launch());
let page, logs = [], n = 0, bad = 0;
const fresh = async () => {
  await page?.close().catch(() => {});
  page = await open(browser, `${srv.base}/games/dark-city/?trailer=1&q=${O.q || 'medium'}${O.args ? '&' + O.args : ''}`, { w, h });
  page.setDefaultTimeout(600000);
  page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/404/.test(m.text())) logs.push(m.text().slice(0, 240)); });
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  await page.waitForFunction(() => window.__TRAILER__);
};
await fresh();
for (const s of list) {
  if (n++ && n % 30 === 0) await fresh();
  const t0 = Date.now(); logs = [];
  try {
    const r = await page.evaluate(async ([s, V, settle, live]) => {
      const A = window.__TRAILER__, R = A.R;
      const { locate, trigger, drive, LIMIT } = await import('/tests/dark-city/bench/seek.mjs');
      const { botInput } = await import('/games/dark-city/js/core/game.js');
      const { si, beat } = locate(A.STORY[s.ch], s), cond = trigger(s), dt = 1 / 30;
      let lost = false;
      await A.scene(s.ch, si, { beat, mute: true, pick: s.pick || 0, seed: s.seed || 7, bars: false, setup: g => {
        for (let t = 0; cond && !cond(g); t += dt) { if (g.leaving || t > LIMIT) { lost = true; break; } g.update(dt, drive(botInput, g, true)); g.events.length = 0; }
      } });
      if (lost) throw new Error('never reached');
      const g = A.game;
      if (g.line) await A.prepare([g.line.l.key]);
      A.script = g => drive(botInput, g, false, s.idle);
      const at = s.line && g.line ? Math.min(s.at ?? 1, g.line.dur * 0.7) : s.at ?? 1, warm = Math.min(at, s.warm ?? 1.5);
      if (at > warm) A.skip(at - warm);
      const run = code => new Function('R', 'A', 'g', `return (async () => { ${code} })()`)(R, A, g);
      if (s.eval) await run(s.eval);
      if (typeof s.cam === 'string') { const sh = g.kit.shots[s.cam]; A.cam((d, g, rig) => rig.authored(g, sh, (sh.dur || 0) * 0.5)); } else if (s.cam) A.cam(s.cam);
      A.advance(warm, dt); await R.ready?.();
      const res = [];
      for (const [name, code] of V) {
        const note = code ? await run(code) : undefined;
        await R.ready?.();
        if (live) { for (let i = 0; i < live; i++) A.step(dt); } else A.settle(settle || undefined);
        const st = R.stats(), P = R.post; let meter = 1, con = 1;
        if (P && P.u.uMeter.value > 0) { const b = new Uint16Array(4); R.renderer.readRenderTargetPixels(P.meterRT[P.meterI], 0, 0, 1, 1, b); meter = R.THREE.DataUtils.fromHalfFloat(b[0]); con = R.THREE.DataUtils.fromHalfFloat(b[1]); }
        res.push({ name, d: A.frame('image/jpeg', 0.88), row: { set: g.setId, scene: `${g.chapter?.id}/${g.scene.id}`, beat: g.bi, kind: g.task?.b.k, mode: A.stage.rig.mode, look: st.look, calls: st.calls, tris: st.tris, meter: +meter.toFixed(3), con: +con.toFixed(2), exp: P ? +P.u.uExp.value.toFixed(3) : 0, rig: st.rig, note } });
      }
      return res;
    }, [s, O.v, +(O.settle || 0), +(O.live || 0)]);
    for (const { name, d, row } of r) {
      fs.writeFileSync(`${out}/${name}/${s.id}.jpg`, Buffer.from(d.split(',')[1], 'base64'));
      fs.appendFileSync(`${out}/${name}/log.jsonl`, JSON.stringify({ id: s.id, ms: Date.now() - t0, ...row, logs: [...new Set(logs)].slice(0, 5) }) + '\n');
    }
    console.log(s.id, Date.now() - t0, [...new Set(logs)].slice(0, 3).join(' | '));
  } catch (e) { bad++; console.log('FAIL', s.id, String(e.message).slice(0, 300), logs.slice(0, 3).join(' ')); await fresh(); }
}
await browser.close(); srv.stop();
process.exit(bad ? 1 : 0);
