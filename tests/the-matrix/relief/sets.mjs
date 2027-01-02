// Before-and-after close-ups of real sets.
//   node tests/the-matrix/relief/sets.mjs dojo,hotel --q high --out /tmp/relief-sets [--kinds graze,edge,wear,base] [--mat brick]
//   --views file.json   reuse viewpoints ({set: [{kind, pos, look, fov}]}); found ones are written to <out>/views.json
//   --only pom|finish|cut|sss   compare one feature
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from '../tools/serve.mjs';
import { launch } from './shoot.mjs';

const A = {}; const av = process.argv.slice(2), list = [];
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true; else list.push(...av[i].split(','));
const [width, height] = (A.size || '960x540').split('x').map(Number), out = A.out || '/tmp/relief-sets';
mkdirSync(out, { recursive: true });
const given = A.views ? JSON.parse(readFileSync(A.views, 'utf8')) : {};
const file = join(out, 'views.json'), found = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
const keys = A.only ? [A.only] : ['pom', 'finish'];
const srv = await serve(0), browser = await launch();
let page, n = 0, bad = 0;
async function open() {
  await page?.close();
  page = await browser.newPage({ viewport: { width, height } }); page.setDefaultTimeout(300000);
  page.on('console', m => { const t = m.text(); if (m.type() === 'error' || /^relief/.test(t)) { bad++; console.log(`[${m.type()}]`, t.slice(0, 2500)); } });
  page.on('pageerror', e => { bad++; console.log('[pageerror]', e.stack || e); });
  await page.route('**/tests/the-matrix/relief/views.js', rt => rt.fulfill({ contentType: 'text/javascript', body: readFileSync(new URL('./views.js', import.meta.url), 'utf8') }));
  await page.goto(`http://127.0.0.1:${srv.address().port}/games/the-matrix/?trailer=1&q=${A.q || 'high'}${A.args ? '&' + A.args : ''}`);
  await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 180000 });
}
for (const item of list) {
  const [id, variant = ''] = item.split(':');
  if (n++ % 4 === 0) await open();
  try {
    const r = await page.evaluate(async ([id, variant, views, o]) => {
      const T = window.__TRAILER__, R = T.V.R; await T.sandbox(id, { variant, cast: '' }); await T.skip(0.3); await R.ext.settle();
      const { findViews } = await import('/tests/the-matrix/relief/views.js');
      return { stats: R.ext.stats(), r: R.stats(), views: views || findViews(T, o) };
    }, [id, variant, given[item] || null, { kinds: A.kinds?.split(','), mat: A.mat, per: +(A.per || 1), seed: +(A.seed || 7) }]);
    found[item] = r.views; writeFileSync(file, JSON.stringify(found, null, 1));
    console.log(item, JSON.stringify(r.stats), 'load', r.r.loadMs, 'programs', r.r.programs);
    if (A.dry) continue;
    for (const [i, v] of r.views.entries()) {
      const tag = `${item.replace(':', '_')}-${v.kind}${A.per ? i : ''}`;
      for (const [mode, on] of [['off', 0], ['on', 1]]) {
        const url = await page.evaluate(async ([v, keys, on]) => {
          const T = window.__TRAILER__, R = T.V.R;
          for (const k of keys) R.ext.live[k] = on;
          T.lens(() => ({ pos: v.pos, look: v.look, fov: v.fov || 50, aperture: 0 }));
          await T.step(1 / 60, 3); T.draw();
          return R.canvas.toDataURL('image/jpeg', 0.92);
        }, [v, keys, on]);
        writeFileSync(join(out, `${tag}-${mode}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
      }
      console.log(' ', tag, v.name || '', JSON.stringify(v.pos), JSON.stringify(v.look));
    }
  } catch (e) { bad++; console.log('FAIL', item, e.message.slice(0, 500)); }
}
await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
