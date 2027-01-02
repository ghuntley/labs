// Renders the views seen through windows from the game's own outdoor sets, into one sheet.
//   CHROME=... OUT=/tmp/vistas node tests/cryptonomicon/art/vistas.mjs && python3 tests/cryptonomicon/art/vistas.py /tmp/vistas
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';

// name, set, variant, era, camera, target (heights above the ground). The order is the sheet's layout in js/gfx/vista.js.
export const VISTAS = [
  ['city', 'london', {}, 40, [0, 6, 20], [0, 7, -40]], ['city90', 'modern', { kind: 'asia', look: 'day' }, 90, [0, 14, 30], [0, 12, -60]],
  ['trees', 'forest', { kind: 'autumn' }, 40, [0, 2.5, 12], [0, 5, -30]], ['pine', 'baltic', {}, 40, [-6, 2.5, 12], [-16, 4, -30]],
  ['garden', 'estate', { look: 'day' }, 40, [-6, 3, 25], [-4, 5, -30]], ['sea', 'beach', {}, 40, [0, 4, 10], [0, 4, -60]],
  ['tropic', 'intramuros', {}, 90, [0, 8, 20], [0, 6, -40]], ['suburb', 'modern', { kind: 'suburb' }, 90, [0, 4, 20], [0, 4, -40]],
  ['night', 'modern', { kind: 'asia' }, 90, [0, 14, 30], [0, 12, -60]], ['night40', 'manila', { night: true }, 40, [0, 6, 20], [0, 7, -40]],
  ['nighttrees', 'forest', { kind: 'night' }, 40, [0, 2.5, 12], [0, 5, -30]], ['air', 'open', { look: 'day' }, 90, [0, 30, 20], [0, 34, -80]],
  ['dusk', 'bluff', { look: 'dusk' }, 90, [0, 4, 6], [0, 6, -80]], ['moor', 'moor', {}, 40, [0, 4, 10], [-50, 2, -30]],
  ['jungle', 'jungle', {}, 40, [0, 3, 12], [0, 5, -30]], ['fields', 'estate', { look: 'day' }, 40, [0, 4, -5], [30, 5, 60]],
];
const { chromium } = createRequire(import.meta.url)('playwright-core');
const out = process.env.OUT || '/tmp/vistas'; mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const p = await b.newPage({ viewport: { width: 1024, height: 576 } }); p.setDefaultTimeout(180000);
await p.goto((process.env.CRYPTO_URL ?? 'http://localhost:8766/games/cryptonomicon/') + '?trailer=1&q=high');
await p.waitForFunction(() => window.__TRAILER__);
for (const [i, [n, set, v, era, f, a]] of VISTAS.entries()) {
  if (process.env.ONLY && !new RegExp(process.env.ONLY).test(n)) continue;
  const url = await p.evaluate(async ([set, v, era, f, a]) => {
    const T = window.__TRAILER__, W = T.W; await T.setup({ set, v, era, seed: 5 }); W.fx.clear();
    Object.assign(W.R.look, { vignette: 0, grain: 0 }); W.R.lens.user = 0; const y = W.h(f[0], f[2]);
    T.camera({ from: [f[0], y + f[1], f[2]], at: [a[0], y + a[1], a[2]], fov: 60 }); T.skip(0.1); for (let k = 0; k < 6; k++) T.step(1 / 60);
    return W.R.canvas.toDataURL('image/jpeg', 0.93);
  }, [set, v, era, f, a]);
  writeFileSync(`${out}/${String(i).padStart(2, '0')}-${n}.jpg`, Buffer.from(url.split(',')[1], 'base64')); console.log(n);
}
await b.close();
