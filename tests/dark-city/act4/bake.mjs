// Renders the painted pictures of paint.js into assets/act4.
//   node tests/dark-city/act4/bake.mjs [names...]
// Lettering uses open fonts fetched once into /tmp/fonts (see assets/act4/CREDITS.md).
import fs from 'node:fs';
import { launch, serve } from '../tools/browser.mjs';

const OUT = new URL('../../../games/dark-city/assets/act4/', import.meta.url).pathname;
const FONTS = { Script: ['kaushanscript', 'KaushanScript-Regular'], Hand: ['gochihand', 'GochiHand-Regular'], Chalk: ['patrickhand', 'PatrickHand-Regular'], Tall: ['bebasneue', 'BebasNeue-Regular'] };
fs.mkdirSync('/tmp/fonts', { recursive: true }); fs.mkdirSync(OUT, { recursive: true });
const faces = { Deco: fs.readFileSync(OUT + '../app/limelight-400.woff2').toString('base64'), Geo: fs.readFileSync(OUT + '../app/josefin-sans-600.woff2').toString('base64') };
for (const [k, [dir, f]] of Object.entries(FONTS)) {
  const p = `/tmp/fonts/${f}.ttf`;
  if (!fs.existsSync(p)) fs.writeFileSync(p, Buffer.from(await (await fetch(`https://raw.githubusercontent.com/google/fonts/main/ofl/${dir}/${f}.ttf`)).arrayBuffer()));
  faces[k] = fs.readFileSync(p).toString('base64');
}
const s = await serve(), b = await launch(), p = await b.newPage();
p.on('pageerror', e => console.error(e.message)); p.on('console', m => m.type() === 'error' && console.error(m.text()));
await p.goto(s.base + '/games/touch-lock.js');
await p.evaluate(async faces => {
  for (const [k, d] of Object.entries(faces)) { const f = new FontFace(k, Uint8Array.from(atob(d), c => c.charCodeAt(0)), { weight: k === 'Geo' ? '600' : '400' }); document.fonts.add(await f.load()); }
  window.ART = (await import('/tests/dark-city/act4/paint.js')).ART;
}, faces);
const names = process.argv.slice(2).length ? process.argv.slice(2) : await p.evaluate(() => Object.keys(ART));
for (const n of names) {
  const d = await p.evaluate(n => { const [w, h, fn] = ART[n], c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c.toDataURL('image/webp', 0.8); }, n);
  fs.writeFileSync(OUT + n + '.webp', Buffer.from(d.split(',')[1], 'base64')); console.log(n, fs.statSync(OUT + n + '.webp').size);
}
await b.close(); s.stop();
