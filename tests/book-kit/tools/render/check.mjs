#!/usr/bin/env node
// Browser checks for the engine.
//   node tests/book-kit/tools/render/check.mjs [--tiers min,low,high] [--gfx webgl] [--out dir] [--quick] [--only features|smoke]
// Runs harness/render-features.js on each tier and smoke-tests render-check.js in every mode.
import fs from 'node:fs'; import path from 'node:path';
import { open, serve, launch } from '../shoot.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const gfx = opt('gfx', 'webgl'), out = opt('out', ''), only = opt('only', ''), quick = args.includes('--quick');
const tiers = opt('tiers', quick ? 'low' : 'min,low,medium').split(',');
const server = await serve(), browser = await launch(gfx); let failed = 0;
if (out) fs.mkdirSync(out, { recursive: true });
const report = (ok, name, info = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${typeof info === 'string' ? info : JSON.stringify(info)}`); };

try {
  if (only !== 'smoke') for (const tier of tiers) {
    const s = await open({ scene: './render-features.js', tier, gfx, size: '480x270', query: out ? 'shots' : '', server, browser });
    for (const r of await s.eval(() => KIT.demo.run())) {
      report(r.ok, `${tier} ${r.name}`, r.info);
      if (out && r.shot) fs.writeFileSync(path.join(out, `${tier}-${r.name}.jpg`), Buffer.from(r.shot.split(',')[1], 'base64'));
    }
    report(!s.errors.length, `${tier} no errors`, s.errors.join('\n').slice(0, 500));
    await s.close();
  }
  if (only !== 'features') {
    const modes = quick ? [['low', 'fx&dof']] : [['min', ''], ['min', 'fx'], ['low', 'fx&dof&vol'], ['medium', 'fx&dof&on=ssr,ssgi'], ['low', 'indoor'],
      ...(gfx === 'webgl' ? [['low', 'compat'], ['low', 'compat&embed=host'], ['low', 'embed=host'], ['low', 'embed=kit'], ['low', 'embed=post'], ['low', 'embed=both']] : [])];
    for (const [tier, query] of modes) {
      const name = `smoke ${tier} ${query}`;
      try {
        const s = await open({ scene: './render-check.js', tier, gfx, size: '320x180', query, server, browser });
        const file = path.join(out || '/tmp', `smoke-${tier}-${query.replace(/\W+/g, '_') || 'plain'}.jpg`);
        await s.shot(null, file, { settle: 2 });
        const mean = await s.eval(async () => {
          const url = await KIT.capture('image/png', { settle: 0 }), img = await createImageBitmap(await (await fetch(url)).blob());
          const c = new OffscreenCanvas(32, 18), g = c.getContext('2d'); g.drawImage(img, 0, 0, 32, 18);
          const d = g.getImageData(0, 0, 32, 18).data; let t = 0; for (let i = 0; i < d.length; i += 4) t += d[i + 1]; return t / 576;
        });
        report(!s.errors.length && mean > 8 && mean < 245, name, s.errors.join('\n').slice(0, 500) || `mean ${Math.round(mean)}`);
        await s.close();
      } catch (e) { report(false, name, e.message); }
    }
  }
} finally { await browser.close(); server.close(); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
