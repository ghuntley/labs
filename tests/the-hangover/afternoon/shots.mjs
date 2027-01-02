// Batch screenshots in one browser. node shots.mjs list.json outdir [tier] [WxH]
// list: [{ name, place, variant, look, cast, props, cam:[x,y,z,lx,ly,lz,fov] } | { name, ch, scene, at, until, eval, hud }]
import { readFileSync, mkdirSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/chrome.mjs';

const [list, out = '/tmp/shots', q = 'medium', size = '960x540', only] = process.argv.slice(2);
const jobs = JSON.parse(readFileSync(list, 'utf8')).filter(j => !only || new RegExp(only).test(j.name));
const [w, h] = size.split('x').map(Number); mkdirSync(out, { recursive: true });
const server = await serve(0), browser = await launch(); let bad = 0;
try {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', e => { console.log('page error:', e.message); bad++; });
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type() + ':', m.text().slice(0, 600)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/games/the-hangover/?capture&q=${q}`);
  await page.waitForFunction(() => window.__capture?.ready, null, { timeout: 180000 });
  let cur = '';
  for (const j of jobs) {
    const t0 = Date.now();
    try {
      const key = j.ch ? `${j.ch}/${j.scene}/${j.name}` : [j.place, j.variant, j.look, j.cast, j.props, j.mark].join('|');
      const st = await page.evaluate(async ({ j, fresh }) => {
        const c = window.__capture; c.camera(null);
        if (fresh) {
          const o = { hud: !!j.hud, touch: !!j.touch, scene: j.scene || 0 };
          if (j.ch) await c.open(j.ch, o);
          else { const p = { place: j.place, cast: j.cast ?? 'phil:rough,stu:rough', props: j.props || '' }; if (j.variant) p.variant = j.variant; if (j.look) p.look = j.look; if (j.mark) p.at = j.mark; if (j.pose) p.pose = j.pose; await c.sandbox(p, o); }
        }
        if (j.until) await c.skipTo(400, new Function('g', `return (${j.until})`));
        if (j.at) await c.skipTo(j.at);
        if (j.eval) await new Function('g', 'view', 'cap', `return (async () => { ${j.eval} })()`)(c.g, c.view, c);
        if (j.cam) c.camera(j.cam.slice(0, 3), j.cam.slice(3, 6), j.cam[6] || 50, j.cam[7] || 0);
        // Let figures load and animation catch up after the skip.
        c.frozen = true;
        try { await c.warm?.(0.1); await c.settle?.(); await c.warm?.(0.5); return await c.step(1 / 30, j.warm || 4); } finally { c.frozen = false; }
      }, { j, fresh: key !== cur });
      cur = key;
      await page.screenshot({ path: `${out}/${j.name}.jpg`, type: 'jpeg', quality: 85, timeout: 240000 });
      console.log(j.name, `${((Date.now() - t0) / 1000).toFixed(1)}s`, JSON.stringify(st.stats), st.line || st.game || st.goal || '', st.error || '', st.faults.slice(-1).join(';'), st.warnings.join(';'));
      if (st.error || st.faults.length) bad++;
    } catch (e) { console.log(j.name, 'FAILED', e.message.slice(0, 500)); bad++; cur = ''; }
  }
} finally { await browser.close(); server.close(); }
process.exit(bad ? 1 : 0);
