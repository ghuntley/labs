// node tests/dark-city/props/review.mjs outdir [--old] [--q high] [--size 512] [--view yaw,pitch,zoom] id.variant ...
// Draws each prop on its own, for contact sheets (see v2/sheet.py).
import fs from 'node:fs';
import { launch, serve, open } from '../tools/browser.mjs';
const [dir, ...av] = process.argv.slice(2), O = {}, ids = [];
for (let i = 0; i < av.length; i++) if (av[i] === '--old') O.old = 1; else if (av[i].startsWith('--')) O[av[i].slice(2)] = av[++i]; else ids.push(...av[i].split(','));
fs.mkdirSync(dir, { recursive: true });
const S = +(O.size || 512), [yaw, pitch, zoom, cx, cy] = (O.view || '0.6,0.28,1').split(',').map(Number);
const s = await serve(), b = await launch(); let bad = 0;
for (const old of O.old ? [true, false] : [false]) {
  const p = await open(b, `${s.base}/tests/dark-city/props/dev.html?batch=1&q=${O.q || 'high'}${old ? '&props=old' : ''}`, { w: S, h: S });
  await p.waitForFunction(() => window.ready, null, { timeout: 120000 });
  for (const id of ids) {
    const o = { yaw, pitch, zoom, cx, cy, color: O.color && '#' + O.color };
    for (const k of ['open', 'on', 't']) if (O[k] !== undefined) o[k] = +O[k];
    try {
      const r = await p.evaluate(([id, o]) => window.shoot(id, o), [id, o]);
      fs.writeFileSync(`${dir}/${id.replace(':', '~')}${old ? '.old' : ''}.jpg`, Buffer.from(r.url.split(',')[1], 'base64'));
      if (!old) console.log(id, r.tris, r.baked ? '' : 'LEGACY', r.missing ? 'MISSING' : '');
    } catch (e) { console.error(id, e.message); bad++; }
  }
  bad += p.errors.length; await p.close();
}
await b.close(); s.stop(); process.exit(bad ? 1 : 0);
