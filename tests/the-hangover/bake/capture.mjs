// Exports each surveyed place for the baker.
//   node tests/the-hangover/bake/capture.mjs /tmp/bake [--only regex] [--force]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/chrome.mjs';

const dir = process.argv[2] || '/tmp/bake', arg = k => { const i = process.argv.indexOf('--' + k); return i < 0 ? null : process.argv[i + 1] || true; };
export const nameOf = e => [e.place, e.variant, e.look].filter(Boolean).join('.');
const list = JSON.parse(readFileSync(`${dir}/survey.json`, 'utf8')).filter(e => !arg('only') || new RegExp(arg('only')).test(nameOf(e)));
mkdirSync(`${dir}/scene`, { recursive: true });
const server = await serve(0), browser = await launch();
let page, n = 0;
const open = async () => {
  await page?.close();
  page = await browser.newPage({ viewport: { width: 320, height: 180 } });
  page.on('pageerror', e => console.log('pageerror', e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/games/the-hangover/?capture&q=high&bake=0`);
  await page.waitForFunction(() => window.__capture?.ready, null, { timeout: 120000 });
};
await open();
for (const e of list) {
  const f = `${dir}/scene/${nameOf(e)}`;
  if (existsSync(f + '.json') && !arg('force')) continue;
  if (++n % 10 === 0) await open();
  try {
    const r = await page.evaluate(async e => {
      const c = window.__capture, { grab } = await import('/tests/the-hangover/bake/grab.js');
      await c.sandbox(`place=${e.place}&variant=${e.variant}&look=${e.look}&cast=`);
      if (Object.keys(e.over || {}).length) { c.view.R.setLook(e.look, e.over, 0); await c.view.R.relight(); }
      await c.warm(0.1); await c.settle();
      return grab(c.view, e.area);
    }, e);
    writeFileSync(f + '.pos', Buffer.from(r.pos, 'base64')); writeFileSync(f + '.att', Buffer.from(r.att, 'base64'));
    writeFileSync(f + '.json', JSON.stringify({ ...r.meta, sec: e.sec }));
    console.log(nameOf(e), r.meta.tris, 'tris', r.meta.lamps.length, 'lamps', r.meta.indoor ? 'indoor' : 'outdoor', JSON.stringify(r.meta.box));
  } catch (err) { console.log('FAIL', nameOf(e), err.message.slice(0, 300)); await open(); }
}
await browser.close(); process.exit(0);
