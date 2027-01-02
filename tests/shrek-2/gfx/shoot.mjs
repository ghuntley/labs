// Captures look-development frames.
//   node tests/shrek-2/gfx/shoot.mjs village hall:tavern --q high --size 1280x720 --out /tmp/dev
//   node tests/shrek-2/gfx/shoot.mjs village --lights day,night,storm      one frame per preset
//   --cam x,y,z,lx,ly,lz,fov[,blur]   --eval "js using dev, R, g"   --post '{"dream":1}'   --over '{...}'   --measure
import { mkdirSync, writeFileSync } from 'node:fs';
import { playwright, glArgs, args } from '../tools/browser.mjs';
import { serve } from '../tools/serve.mjs';

const A = args(), [w, h] = (A.size || '1280x720').split('x').map(Number), out = A.out || '/tmp/dev';
mkdirSync(out, { recursive: true });
export async function openDev({ w = 1280, h = 720, q = 'high', extra = '' } = {}) {
  const srv = await serve(0), base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await playwright().chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: glArgs() });
  const page = await browser.newPage({ viewport: { width: w, height: h } }), errors = [];
  const B = { page, browser, base, close: async () => { await browser.close(); srv.close(); } };
  let fail; const failed = new Promise((_, rej) => { fail = rej; }); failed.catch(() => {});
  page.on('pageerror', e => { errors.push('ERROR ' + e); console.log('[pageerror]', e.stack || e); fail(e); });
  page.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) console.log('[http]', r.status(), r.url()); });
  B.page.on('console', m => { if (/favicon|404/.test(m.text())) return; if (m.type() === 'error' || (m.type() === 'warning' && !/GPU stall|ReadPixels|does not belong to this context|too many errors/.test(m.text()))) { errors.push(m.text()); if (errors.length < 12) console.log(`[${m.type()}]`, m.text().slice(0, 3000)); } });
  await B.page.goto(`${B.base}/tests/shrek-2/gfx/lookdev.html?still&q=${q}${extra}`);
  try { await Promise.race([failed, page.waitForFunction(() => window.dev?.ready, null, { timeout: 120000 })]); } catch (e) { await B.close(); throw e; }
  return { ...B, errors };
}
export async function grab(page, file) {
  const url = await page.evaluate(() => { window.dev?.R.grab?.(); return document.getElementById('c').toDataURL('image/jpeg', 0.9); });
  writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
}

if (process.argv[1] === import.meta.filename) {
  const B = await openDev({ w, h, q: A.q || 'high', extra: A.extra || '' });
  for (const spec of A._.length ? A._ : ['village']) {
    const [scene, light] = spec.split(':');
    let t = Date.now();
    await B.page.evaluate(([s, l, v, c]) => window.dev.load(s, { light: l, variant: v, cast: c }), [scene, light, A.variant, A.cast]);
    console.log(spec, 'loaded', Date.now() - t, 'ms');
    const lights = A.lights === 'all' ? await B.page.evaluate(() => window.dev.R.ids.lighting) : A.lights ? A.lights.split(',') : [null];
    for (const l of lights) {
      t = Date.now();
      const info = await B.page.evaluate(async ({ l, A }) => {
        const dev = window.dev, R = dev.R, g = dev.g;
        if (l || A.over) dev.light(l || g.lighting, A.over ? JSON.parse(A.over) : {});
        if (A.cam) { const c = A.cam.split(',').map(Number); dev.cam(c.slice(0, 3), c.slice(3, 6), c[6] || 50, c[7] || 0); }
        if (A.post) Object.assign(g.post, JSON.parse(A.post));
        if (A.eval) await new Function('dev', 'R', 'g', `return (async()=>{${A.eval}})()`)(dev, R, g);
        await dev.step(+(A.wait || 0.1));
        return { ...R.stats(), ...(A.measure ? dev.measure() : {}) };
      }, { l, A });
      const f = `${out}/${A.name || scene}${l || light ? '-' + (l || light) : ''}.jpg`;
      await grab(B.page, f);
      console.log(f, Date.now() - t, 'ms', JSON.stringify(info));
    }
  }
  await B.close();
  process.exit(B.errors.some(e => /Shader Error|ERROR/.test(e)) ? 1 : 0);
}
