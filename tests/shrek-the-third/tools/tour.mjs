// One picture from each of several scenes, in a single browser.
//   node tools/tour.mjs out "pirates:2:12 shipwreck:0:play+3 ..." [--size 960x540] [--q medium] [--hud none]
// A moment is seconds into the scene, or play+N for N seconds after control begins.
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { args, serve, browser, page } from './lib.mjs';

const a = args(), out = resolve(a._[0] || '/tmp/tour'); mkdirSync(out, { recursive: true });
const list = (a._[1] || '').split(/[\s,]+/).filter(Boolean);
const srv = await serve(), b = await browser();
const p = await page(b, `${srv.url}?trailer=1&q=${a.q || 'medium'}`, { size: a.size || '960x540', touch: a.touch });
await p.waitForFunction(() => window.capture?.ready);
let code = 0;
for (const item of list) {
  const [id, beat = '0', at = 'play+3'] = item.split(':'), t0 = Date.now();
  try {
    const info = await p.evaluate(async ([id, beat, at, hud]) => {
      const C = window.capture; C.V.faults.length = 0;
      await C.load(id, { beat, hud });
      const m = /^play\+?([\d.]*)$/.exec(at);
      if (m) { await C.seek(0.5, 0); await C.until(g => !g.cine && g.player && (g.ui.activity || g.play?.enc || g.tasks.some(t => t.bot && t.kind !== "line")), 90); await C.seek(+m[1] || 2, 1); }
      else await C.seek(+at, 1);
      await C.V.R.ready?.();
      await C.step(1 / 30, 2); await C.step(1 / 30); await C.settle?.();
      const i = C.info(); return { id: i.id, set: i.set, act: i.act, line: i.line, cine: i.cine, bad: [...i.warnings, ...i.faults, i.error].filter(Boolean), stats: i.stats };
    }, [id, +beat, at, a.hud || 'none']);
    const f = join(out, `${a.name || id}${a.flat ? '' : `-${beat}-${at}`}.${a.ext || 'jpg'}`);
    await p.screenshot({ path: f, ...(f.endsWith('.jpg') ? { quality: 85 } : {}) });
    console.log(item, ((Date.now() - t0) / 1000).toFixed(0) + 's', JSON.stringify(info));
    if (info.bad.length) code = 1;
  } catch (e) { console.log(item, 'FAILED', e.message); code = 1; }
}
await b.close(); srv.close(); process.exit(code);
