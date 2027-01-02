// Contact sheets of effects in a real stage.
//   node tests/shrek-2/fx/shoot.mjs [hit,transform,@fire|all|emitters] [--stage city] [--light night] [--out /tmp/fx] [--q medium] [--per 12]
//   node tests/shrek-2/fx/shoot.mjs --ch showdown --scene 4 --fx wand_beam [--after 0.2,0.6,1.2] [--nth 1]
import { mkdirSync, writeFileSync } from 'node:fs';
import { open, args } from '../tools/browser.mjs';
import { EFFECTS, EMITTERS } from '../../../games/shrek-2/core/ids.js';

const A = args(), [w, h] = (A.size || '640x360').split('x').map(Number), out = A.out || '/tmp/fx', per = +(A.per || 12);
mkdirSync(out, { recursive: true });
const B = await open({ w, h, query: `trailer=1&q=${A.q || 'medium'}` });
const save = (f, d) => { writeFileSync(f, Buffer.from(d.split(',')[1], 'base64')); console.log(f); };
await B.page.evaluate(async () => { window.G = await import('/tests/shrek-2/fx/gallery.js'); });

if (A.ch) {
  const times = String(A.after || '0.2,0.6,1.2').split(',').map(Number);
  const d = await B.page.evaluate(([a, t, w]) => window.G.strip(a.ch, +(a.scene || 0), a.fx, t, +(a.nth || 1), Math.min(3, t.length), w), [A, times, w]);
  if (!d) { console.log('never fired'); process.exitCode = 1; } else save(`${out}/${A.ch}-${A.fx}.jpg`, d);
} else {
  const sel = A._[0] || 'all', list = sel === 'all' ? EFFECTS : sel === 'emitters' ? EMITTERS.map(e => '@' + e) : sel.split(',');
  await B.page.evaluate(a => window.G.stage(a.stage || 'city', { variant: a.variant, light: a.light, cast: a.cast }), A);
  for (let i = 0; i < list.length; i += per) save(`${out}/sheet-${i / per}.jpg`, await B.page.evaluate(([l, c, w]) => window.G.sheet(l, c, w), [list.slice(i, i + per), +(A.cols || 4), w]));
}
const st = await B.page.evaluate(() => ({ ...window.__TRAILER__.V.fx.stats(), faults: [...window.__TRAILER__.V.faults] }));
console.log(JSON.stringify(st));
await B.close();
if (st.errors || B.errors.length) process.exitCode = 1;
