// Renders the chapter thumbnails in assets/app/thumbs/ from the game itself.
//   node tests/the-matrix/tools/thumbs.mjs [--only dojo,lobby] [--q high] [--out dir] [--list file.json]
// Each entry: [beat, seconds] or [beat, condition, seconds after it holds]. Needs CHROME and playwright-core.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { serve } from './serve.mjs';

const L = id => `g.line?.id==='${id}'`, K = k => (k ? `g.ui.activity?.kind==='${k}'` : 'g.ui.activity');
export const SHOTS = {
  trace: [3, 'g.scale<0.05', 0.6],
  rooftops: [2, 'g.awk.chasm>0.7&&!g.actor("brown")', 2],
  'white-rabbit': [3, 2],
  metacortex: [5, K(), 2],
  interrogation: [0, 'g.cam.pos[0]<10', 4.5],
  'adams-street': [2, L('ultimatum.1'), 0.5],
  'red-pill': [3, 'g.awk.reflect', 0.5],
  pod: [2, 4],
  neb: [3, 4],
  construct: [2, 6],
  dojo: [6, 'g.combat.enc', 3],
  jump: [1, 8],
  'red-dress': [1, 6],
  sentinel: [3, 10],
  cypher: [2, 8],
  'back-in': [4, 10],
  oracle: [2, 10],
  ambush: [3, 'g.combat.enc', 5],
  walls: [8, 'g.combat.enc', 4],
  unplugged: [6, 8],
  plan: [7, 10],
  lobby: [1, 'g.combat.enc', 4],
  'bullet-time': [1, 'g.scale<0.1', 2.5],
  helicopter: [1, K(), 4],
  subway: [4, 'g.combat.enc', 3],
  chase: [3, 1.2],
  'fire-escape': [3, "g.setId==='sewer'", 4],
  'the-one': [3, 'g.ui.qte', 3.5],
  flight: [2, K('fly'), 2.5],
};

if (process.argv[1] === import.meta.filename) {
  const av = process.argv.slice(2), opt = (k, d) => { const i = av.indexOf('--' + k); return i < 0 ? d : av[i + 1]; };
  const { chromium } = createRequire(import.meta.url)('playwright-core');
  const out = opt('out', resolve(import.meta.dirname, '../../../games/the-matrix/assets/app/thumbs')); mkdirSync(out, { recursive: true });
  const list = opt('list') ? JSON.parse(readFileSync(opt('list'), 'utf8')) : Object.entries(SHOTS).map(([ch, s]) => [ch, ch, ...s]);
  const only = opt('only')?.split(','), [w, h] = opt('size', '960x540').split('x').map(Number);
  const srv = await serve(0);
  const gl = existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl'] : ['--enable-unsafe-swiftshader'];
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--ignore-gpu-blocklist', ...gl] });
  let page, n = 0, bad = 0;
  const open = async () => {
    await page?.close(); page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', e => console.log('[pageerror]', e.message));
    await page.goto(`http://127.0.0.1:${srv.address().port}/games/the-matrix/?trailer=1&q=${opt('q', 'high')}`);
    await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 180000 });
    await page.addStyleTag({ content: '#overlay,#combat-cues,#veil{display:none!important}' });
  };
  await open();
  for (const [name, ch, beat, a, b] of list) {
    if (only && !only.includes(ch)) continue;
    if (++n % 12 === 0) await open();
    try {
      const data = await page.evaluate(async ([ch, beat, a, b, W]) => {
        const T = window.__TRAILER__, key = ch + '/' + beat, was = window.__at;
        let sec = typeof a === 'string' ? b : a;
        if (typeof a === 'number' && was?.key === key && a > was.t) sec = a - was.t; else await T.load(ch, beat, { bars: false });
        window.__at = typeof a === 'number' ? { key, t: a } : null;
        if (typeof a === 'string' && await T.until(new Function('g', `try{return !!(${a})}catch{return false}`), 240) < 0) throw new Error('never: ' + a);
        await T.skip(sec, Math.min(sec, 0.6));
        await T.step(1 / 30, 4);
        const src = document.getElementById('scene'), c = document.createElement('canvas'); c.width = W; c.height = Math.round(W * src.height / src.width);
        const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; T.draw(); x.drawImage(src, 0, 0, c.width, c.height);
        return c.toDataURL('image/webp', 0.78);
      }, [ch, beat, a, b, +opt('width', 480)]);
      writeFileSync(`${out}/${name}.webp`, Buffer.from(data.split(',')[1], 'base64')); console.log('ok', name);
    } catch (e) { bad++; console.log('FAIL', name, String(e.message).slice(0, 200)); }
  }
  await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
}
