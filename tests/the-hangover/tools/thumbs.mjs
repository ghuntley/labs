// Renders the chapter thumbnails and the title backdrop from the game itself.
//   node tests/the-hangover/tools/thumbs.mjs [chapter,chapter|backdrop|all] [tier] [outDir]
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';
import { launch } from './chrome.mjs';

// chapter: [scene, seconds in, { until, frame: [who, kind, { angle, with, zoom }], cam, car: [right, up, fwd, fov] }]
const SHOTS = {
  'cold-open': [0, 3],
  fitting: [1, 4],
  pickup: [0, 5],
  'road-trip': [0, 8, { car: [2.2, 1.7, 5.5, 40] }],
  'check-in': [0, 3],
  rooftop: [1, 6],
  'wake-up': [0, 12],
  clues: [2, 5],
  cruiser: [1, 6],
  hospital: [0, 8],
  chapel: [1, 8],
  jade: [1, 6],
  lockup: [5, 6],
  trunk: [3, 3],
  champ: [1, 8],
  tiger: [1, 10],
  footage: [1, 6],
  ransom: [1, 8],
  blackjack: [0, 4],
  exchange: [1, 4],
  found: [2, 4],
  'race-home': [1, 6, { car: [-3, 1.6, 6, 42] }],
  wedding: [0, 8],
  backdrop: [1, 6, { ch: 'rooftop', big: true }],
};

async function stage({ id, scene, at, o }) {
  const c = window.__capture;
  c.camera(null); c.frozen = false;
  await c.open(o.ch || id, { scene, hud: false, seed: 7 });
  const g = c.g;
  if (o.until) await c.skipTo(300, new Function('g', `return (${o.until})`));
  await c.skipTo(at, g => g.index !== scene);
  g.fx.fade = 0; g.fx.flash = 0; g.fx.daze = 0; g.fx.blur = 0; g.fxTo = {};
  if (o.frame) { const [who, kind, p = {}] = o.frame; g.cam.frame(who, kind, { ...p, push: 0 }); }
  if (o.cam) c.camera(o.cam.slice(0, 3), o.cam.slice(3, 6), o.cam[6] || 45, o.cam[7] ?? 0.2);
  if (o.car) { const car = g.me.ride.host, [r, u, f, fov] = o.car; c.camera(() => ({ pos: car.at(r, u, f), look: car.at(0, 0.9, 0), fov, roll: 0, blur: 0.15, focus: Math.hypot(r, u, f), jolt: [0, 0, 0] })); }
  c.frozen = true;
  await c.warm(0.1); await c.settle(); await c.warm(0.8);
  await c.step(1 / 30, 6);
  const src = document.getElementById('game'), out = document.createElement('canvas');
  [out.width, out.height] = o.big ? [1600, 900] : [480, 270];
  const x = out.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, out.width, out.height);
  return { url: out.toDataURL('image/webp', o.big ? 0.8 : 0.78), faults: c.view.faults.splice(0) };
}

const [what = 'all', tier = 'high', dir] = process.argv.slice(2);
const ids = what === 'all' ? Object.keys(SHOTS) : what.split(',');
const root = dir || fileURLToPath(new URL('../../../games/the-hangover/assets/ui/', import.meta.url));
mkdirSync(root + '/thumbs', { recursive: true });
const server = await serve(0), browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('pageerror', e => console.log('page error:', e.message));
  page.on('console', m => { if (m.type() === 'error') console.log('error:', m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/games/the-hangover/?capture&q=${tier}`);
  await page.waitForFunction(() => window.__capture?.ready, null, { timeout: 180000 });
  for (const id of ids) {
    const [scene, at, o = {}] = SHOTS[id], [w, h] = o.big ? [1600, 900] : [960, 540];
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(([w, h]) => window.__capture.view.R.resize(w, h), [w, h]);
    const r = await page.evaluate(stage, { id, scene, at, o });
    writeFileSync(o.big ? `${root}/backdrop.webp` : `${root}/thumbs/${id}.webp`, Buffer.from(r.url.split(',')[1], 'base64'));
    console.log(id, r.faults.join('; '));
  }
} finally { await browser.close(); server.close(); }
process.exit(0);
