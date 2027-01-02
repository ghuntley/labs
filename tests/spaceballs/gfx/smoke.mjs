// Renders a few scenes at each quality and fails on any error, or when a baked set comes up without its bake.
//   node tests/spaceballs/gfx/smoke.mjs [--q min,low,high] [--out dir] [--only regex]      WEBKIT=1 for WebKit
import { mkdirSync, writeFileSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
import { launch } from './browser.mjs';

const av = process.argv.slice(2), A = {};
for (let i = 0; i < av.length; i += 2) A[av[i].slice(2)] = av[i + 1];
const SCENES = [
  { id: 'rv', ch: 'debt', scene: 1, at: 22, bake: true },
  { id: 'rv-desert', ch: 'crash', scene: 1, at: 55, bake: true },
  { id: 'bridge', ch: 'arrival', scene: 2, at: 20, bake: true },
  { id: 'alarm', ch: 'countdown', scene: 0, at: 5, bake: true },
  { id: 'duel', ch: 'duel', scene: 1, at: 8, bake: true },
  { id: 'fire', ch: 'campfire', scene: 0, at: 10 },
  { id: 'desert', ch: 'crash', scene: 2, at: 6 },
  { id: 'temple', ch: 'temple', scene: 0, at: 17 },
  { id: 'space', ch: 'arrival', scene: 1, at: 4 },
].filter(s => !A.only || new RegExp(A.only).test(s.id));
if (A.out) mkdirSync(A.out, { recursive: true });
const srv = await serve(0), browser = await launch();
let bad = 0;
for (const q of (A.q || 'min,low,high').split(',')) {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } }); let logs = [];
  page.on('pageerror', e => logs.push(e.message));
  page.on('console', m => { if (m.type() === 'error' || /^(bake |THREE\.WebGLProgram)/.test(m.text())) logs.push(m.text().slice(0, 600)); });
  await page.goto(`http://127.0.0.1:${srv.address().port}/games/spaceballs/?capture=1&q=${q}`);
  await page.waitForFunction('window.__CAP__', null, { timeout: 180000 });
  for (const s of SCENES) {
    logs = [];
    try {
      const r = await page.evaluate(async ([s, shot]) => {
        const C = window.__CAP__, V = C.V; await C.open({ ch: s.ch, scene: s.scene });
        await C.S.advance(Math.max(0, s.at - 1)); await C.ready(); await C.S.advance(1, { draw: 0.1 }); await C.ready(); await C.step(1 / 30, 3); V.settle?.(2);
        const c = document.createElement('canvas'); c.width = V.R.canvas.width; c.height = V.R.canvas.height; V.R.grab(c);
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let sum = 0; for (let i = 0; i < d.length; i += 40) sum += d[i + 1] * d[i + 3] / 255;
        return { set: C.g.setId, gi: V.R.gi.on ? V.R.gi.key : V.R.gi.why, match: +(V.R.gi.match || 0).toFixed(2), lum: Math.round(sum / (d.length / 40)), err: C.info().viewErrors, img: shot ? c.toDataURL('image/jpeg', 0.85) : null };
      }, [s, !!A.out]);
      if (r.img) writeFileSync(`${A.out}/${q}-${s.id}.jpg`, Buffer.from(r.img.split(',')[1], 'base64'));
      delete r.img;
      const fail = logs.length || r.err || r.lum < 2 || (s.bake && q !== 'min' && ['changed', 'lamps', 'none', 'look', 'off'].includes(r.gi));
      if (fail) bad++;
      console.log(fail ? 'FAIL' : 'ok  ', q, s.id, JSON.stringify(r), logs.slice(0, 3).join(' | '));
    } catch (e) { bad++; console.log('FAIL', q, s.id, e.message.slice(0, 300), logs.slice(0, 3).join(' | ')); }
  }
  await page.close();
}
await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
