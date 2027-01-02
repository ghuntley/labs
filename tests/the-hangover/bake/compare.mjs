// Renders views with and without baked light. node tests/the-hangover/bake/compare.mjs out [--only regex] [--list shots.json] [--q high] [--tune json] [--size 640x360] [--args '&bakeview=irr'] [--only-on]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/chrome.mjs';
const out = process.argv[2] || '/tmp/bakecmp', arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const list = JSON.parse(readFileSync(arg('list', new URL('./shots.json', import.meta.url)), 'utf8')).filter(s => new RegExp(arg('only', '.')).test(s.id));
mkdirSync(out + '/off', { recursive: true }); mkdirSync(out + '/on', { recursive: true });
const [w, h] = arg('size', '640x360').split('x').map(Number);
const server = await serve(0), browser = await launch(), page = await browser.newPage({ viewport: { width: w, height: h } });
page.on('console', m => { if (m.type() === 'error' || /bake|extension/.test(m.text())) console.log(m.text().slice(0, 500)); });
page.on('pageerror', e => console.log('pageerror', e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/games/the-hangover/?capture&q=${arg('q', 'high')}${arg('args', '')}`);
await page.waitForFunction(() => window.__capture?.ready, null, { timeout: 120000 });
for (const s of list) {
  const r = await page.evaluate(async ({ s, tune, solo }) => {
    const c = window.__capture, V = c.view; Object.assign(V.bake.tune, tune);
    c.camera(null); c.frozen = false;
    await c.open(s.ch, { scene: s.scene, hud: false, seed: 7 });
    const g = c.g;
    if (s.line) await c.skipTo(300, () => g.line?.id === s.line);
    await c.skipTo(s.at ?? 0.5);
    if (s.cam) c.camera(s.cam.slice(0, 3), s.cam.slice(3, 6), s.cam[6] || 50, 0);
    await c.warm(0.5); await c.settle(); c.frozen = true; g.fx.fade = 0; g.fx.flash = 0;
    const shot = async () => { g.cam.cuts++; await c.still(3); return document.getElementById('game').toDataURL('image/jpeg', 0.9).split(',')[1]; };
    const name = V.bake.name, mean = V.bake.mean, ref = V.bake.ref, on = await shot();
    let off = null;
    if (!solo) { const env = V.R.env, was = env.bake; env.bake = false; await V.R.relight(); off = await shot(); env.bake = was; }
    return { name, mean, ref, on, off, amb: V.R.lighting().ambient };
  }, { s, tune: JSON.parse(arg('tune', '{}')), solo: process.argv.includes('--only-on') });
  writeFileSync(`${out}/on/${s.id}.jpg`, Buffer.from(r.on, 'base64')); if (r.off) writeFileSync(`${out}/off/${s.id}.jpg`, Buffer.from(r.off, 'base64'));
  console.log(s.id, r.name, r.mean?.toFixed(3), 'live', r.ref?.toFixed(3), r.amb.map(v => v.toFixed(2)).join(','));
}
await browser.close(); process.exit(0);
