// Batch screenshots in one browser.
//   node tests/the-hangover/morning/shots.mjs list.json outdir [--q medium] [--size 960x540]
// list: [{ name, place, variant, look, cast, props, mark, ch, scene, at, until, live, cam: [x,y,z,lx,ly,lz,fov], eval, post, hud }]
//   `live` runs that many more seconds with animation playing, to catch a gesture part-way.
//   node tests/the-hangover/morning/shots.mjs --scenes friday,morning outdir [--at 4] [--play] [--hud] [--touch]   (one frame per scene)
//   --play waits for the first moment the player has control and holds it.
import { readFileSync, mkdirSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/chrome.mjs';

const args = process.argv.slice(2), opt = (f, d) => { const i = args.indexOf('--' + f); return i < 0 ? d : args.splice(i, 2)[1]; };
const q = opt('q', 'medium'), [w, h] = opt('size', '960x540').split('x').map(Number), acts = opt('scenes', ''), at = +opt('at', 4), only = opt('only', ''), warm = +opt('warm', 2), touch = args.includes('--touch'), hud = args.includes('--hud'), play = args.includes('--play');
let list, out;
if (acts) {
  out = args[0]; list = [];
  const { CHAPTERS } = await import('../../../games/the-hangover/js/core/chapters.js'); const { loadChapter } = await import('../../../games/the-hangover/js/core/registry.js');
  for (const c of CHAPTERS) if (acts.split(',').some(a => a === c.act || a === c.id)) (await loadChapter(c.id)).scenes.forEach((s, i) => list.push({ name: `${c.id}-${i}-${s.id}`, ch: c.id, scene: i, ...(play ? { play: true } : { at }), clear: true, hud }));
} else { list = JSON.parse(readFileSync(args[0], 'utf8')); out = args[1]; }
if (only) list = list.filter(s => new RegExp(only).test(s.name));
mkdirSync(out, { recursive: true });
const server = await serve(0), browser = await launch(); let bad = 0;
try {
  const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: touch });
  page.on('pageerror', e => { console.log('page error:', e.message); bad++; });
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type() + ':', m.text().slice(0, 800)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/games/the-hangover/?capture&q=${q}`);
  await page.waitForFunction(() => window.__capture?.ready || document.body.dataset.screen === 'error', null, { timeout: 180000 });
  let last = '';
  for (const s of list) {
    const key = JSON.stringify([s.ch, s.scene, s.place, s.variant, s.look, s.cast, s.props, s.mark, s.eval, s.until]);
    const t0 = Date.now();
    const st = await page.evaluate(async ({ s, fresh, warm, touch }) => {
      const c = window.__capture;
      if (fresh) {
        c.camera(null); c.frozen = false; c.view.faults.length = 0;
        const o = { hud: !!s.hud, touch, scene: s.scene || 0 };
        if (s.ch) await c.open(s.ch, o);
        else await c.sandbox(Object.fromEntries(Object.entries({ place: s.place, variant: s.variant, look: s.look, cast: s.cast ?? 'phil,stu', props: s.props, at: s.mark }).filter(([, v]) => v !== undefined)), o);
        if (s.until) await c.skipTo(600, new Function('g', `return (${s.until})`));
        if (s.play) {
          await c.skipTo(120, g => { const ok = !g.cine && !g.loading && g.jobs.some(j => j.bot); if (ok) { g.auto = false; g.input.clear(); } return ok; });
          c.g.auto = false; c.g.input.clear(); await c.skipTo(1, g => g.cine || g.index !== s.scene);
        }
        if (s.eval) await new Function('g', 'view', 'c', `return (async () => { ${s.eval} })()`)(c.g, c.view, c);
        if (s.at) await c.skipTo(s.at);
        if (s.clear) await c.skipTo(6, g => g.fx.fade < 0.05 && !g.loading);
      }
      if (s.post) await new Function('g', 'view', 'c', `return (async () => { ${s.post} })()`)(c.g, c.view, c);
      c.camera(s.cam ? s.cam.slice(0, 3) : null, s.cam?.slice(3, 6), s.cam?.[6] || 50, s.cam?.[7] || 0);
      // hold the moment while people and props load and their animation settles
      c.frozen = true;
      if (c.warm) { await c.warm(0.05); await c.settle(); await c.warm(fresh ? 0.6 : 0.1); if (s.live) { c.frozen = false; await c.warm(s.live); c.frozen = true; } }
      else { await c.step(1 / 30, 1); await c.settle(); }
      return c.step(1 / 30, warm);
    }, { s, fresh: key !== last || !!s.ch, warm, touch });
    last = key;
    await page.screenshot({ path: `${out}/${s.name}.jpg`, type: 'jpeg', quality: 88, timeout: 180000 });
    console.log(s.name, `${Date.now() - t0}ms`, JSON.stringify(st.stats), st.faults.join('; '), st.error || '', st.warnings.join('; '));
    if (st.faults.length || st.error) bad++;
  }
} finally { await browser.close(); server.close(); }
process.exit(bad ? 1 : 0);
