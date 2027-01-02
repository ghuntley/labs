// Contact sheets from the studio.
// node tests/shrek-2/folk/shoot.mjs <ref[,ref]> <out.jpg> [--set turn|face|expr|pose|vis|fx|lineup] [--size 512] [--views "full:0,face:30"] [--js code]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { serve } from '../tools/serve.mjs';
import { playwright, glArgs, args } from '../tools/browser.mjs';
const sharp = createRequire('/tmp/pw/')('sharp');
const A = args(), [refs, out = '/tmp/s/shot.jpg'] = A._;
const size = +(A.size || 448), [cw, chh] = A.wh ? A.wh.split('x').map(Number) : [size, size];
const EX = 'neutral smile grin laugh smirk angry rage fear pain surprise shock sad grief cry disgust focus awe love sly bored confused pleading sleep effort kiss'.split(' ');
const sets = {
  turn: ['full:0', 'full:35', 'full:90', 'full:180', 'face:0', 'face:35', 'face:90', 'bust:20'],
  body: ['full:0', 'full:35', 'full:90', 'full:180'],
  face: ['face:0', 'face:35', 'face:90'],
  expr: (A.only ? A.only.split(',') : EX).map(e => `face:${A.yaw || 12}:${e}`),
  vis: ['A', 'E', 'I', 'O', 'U', 'M', 'F'].map(v => `face:15:neutral:${v}`),
  pose: ['stand', 'walk', 'run', 'cheer', 'reach', 'sit', 'fight', 'bend'].map(p => `full:30:::${p}`),
  fx: ['', 'glow', 'sparkle', 'morph', 'dissolve', 'bubbles', 'wet', 'mud', 'soot', 'flour', 'flash', 'ghost', 'frost', 'gold', 'shadow', 'bigeyes', 'dizzy'].map(e => `${A.frame || 'full'}:20::::${e}`),
};
let views = A.views ? A.views.split(',') : sets[A.set || 'turn'];
const list = refs.split(refs.includes('|') ? '+' : ','), each = A.each || A.set === 'lineup';
const jobs = each ? list.flatMap(r => (A.set === 'lineup' && !A.views ? ['full:20'] : views).map(v => [r, v])) : views.map(v => [list, v]);
const srv = await serve(0);
const browser = await playwright().chromium.launch({ executablePath: '/usr/local/bin/google-chrome', args: glArgs() });
const page = await browser.newPage({ viewport: { width: cw, height: chh } });
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${m.type()}]`, m.text().slice(0, 1500)); });
page.on('pageerror', e => console.log('[pageerror]', e.stack || e));
await page.goto(`http://127.0.0.1:${srv.address().port}/tests/shrek-2/folk/studio.html?level=${A.level ?? 3}`);
await page.waitForFunction(() => window.S?.ready, null, { timeout: 60000 });
const tiles = []; let cur = '';
for (const [r, v] of jobs) {
  const [frame, yaw, ex, vis, ps, fx] = v.split(':');
  if (r[0] === 'crowd') { const url = await page.evaluate(async ({ frame, yaw, ex, A }) => { await S.people(+(A.n || 24), { kind: frame, mood: ex, area: [-4, -2.5, 4, 2.5], face: 0 }, +(A.t || 1.3)); S.cam({ at: [0, frame === 'elves' || frame === 'workers' ? 0.6 : 1, 0], d: +(A.d || 9) }, +yaw, 0.18); return S.shot(); }, { frame, yaw, ex, A });
    tiles.push(await sharp(Buffer.from(url.split(',')[1], 'base64')).composite([{ input: Buffer.from(`<svg width="${cw}" height="24"><text x="6" y="17" font-size="15" font-family="sans-serif" fill="#fff" stroke="#000" stroke-width="0.5">${frame} ${ex}</text></svg>`), top: 0, left: 0 }]).png().toBuffer()); continue; }
  const key = JSON.stringify([r, ps, fx]);
  const url = await page.evaluate(async ({ r, frame, yaw, ex, vis, ps, fx, reload, A }) => {
    if (reload) {
      await S.show(r, { pose: ps || A.pose || 'stand', gap: A.gap ? +A.gap : undefined, detail: A.detail !== undefined ? +A.detail : 1, seed: A.seed ? +A.seed : undefined });
      if (fx) for (const f of S.figs) f.effect(fx, +(A.fxv || (['dissolve', 'morph', 'bubbles'].includes(fx) ? 0.5 : 1)));
      if (fx) S.step(40);
      if (A.js) await new Function('S', `return (async()=>{${A.js}})()`)(S);
    }
    S.face(ex || A.face || 'neutral', vis ? (vis === 'M' ? 0.3 : 0.8) : +(A.open || 0), vis || undefined);
    if (vis === 'M') for (const f of S.figs) { f.mouth(0.3, 'A'); f.update(0.05, {}); f.mouth(0.02, 'M'); f.faceRig.quiet = 0; for (let i = 0; i < 6; i++) f.update(0.03, {}); }
    const fr = frame.includes('/') ? (([a, d]) => ({ at: a.split('_').map(Number), d: +d }))(frame.split('/')) : frame;
    S.cam(fr, +yaw, A.pitch ? +A.pitch : 0.05, +(A.zoom || 1));
    return S.shot();
  }, { r, frame, yaw, ex, vis, ps, fx, reload: key !== cur, A });
  cur = key;
  let img = sharp(Buffer.from(url.split(',')[1], 'base64'));
  const label = [each ? r : '', ex, vis, ps, fx].filter(Boolean).join(' ');
  if (label) img = sharp(await img.composite([{ input: Buffer.from(`<svg width="${cw}" height="24"><text x="6" y="17" font-size="15" font-family="sans-serif" fill="#fff" stroke="#000" stroke-width="0.5">${label}</text></svg>`), top: 0, left: 0 }]).png().toBuffer());
  tiles.push(await img.png().toBuffer());
}
if (A.stats) console.log(JSON.stringify(await page.evaluate(() => S.cast.lib.stats())));
await browser.close(); srv.close();
for (const f of A.ref ? A.ref.split(',') : []) tiles.push(await sharp(f).resize({ height: chh }).png().toBuffer());
const metas = await Promise.all(tiles.map(t => sharp(t).metadata()));
const cols = +(A.cols || Math.min(tiles.length, A.set === 'expr' ? 7 : A.set === 'fx' ? 6 : 4));
const rows = []; for (let i = 0; i < tiles.length; i += cols) rows.push(tiles.slice(i, i + cols).map((t, j) => [t, metas[i + j].width]));
const Wt = Math.max(...rows.map(r => r.reduce((s, [, w]) => s + w, 0)));
const comp = []; rows.forEach((r, y) => { let x = 0; for (const [t, w] of r) { comp.push({ input: t, left: x, top: y * chh }); x += w; } });
mkdirSync(dirname(out), { recursive: true });
await sharp({ create: { width: Wt, height: rows.length * chh, channels: 3, background: '#222' } }).composite(comp).jpeg({ quality: 88 }).toFile(out);
console.log(out);
