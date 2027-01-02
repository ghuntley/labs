// A fixed set of views for judging the look of the game, most-seen places first.
//   node tests/stormlight/shots.mjs OUTDIR [name,name,...]
// Needs playwright-core on NODE_PATH. Uses WebKit unless CHROME is set.
// STORMLIGHT_URL, Q (tier), W (width) and SURVEY=n (one view of every nth chapter) are optional.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const pw = createRequire(import.meta.url)('playwright-core');
const url = process.env.STORMLIGHT_URL ?? 'http://localhost:8766/games/stormlight/';
const [out = '/tmp/stormlight-shots', only] = process.argv.slice(2);
const W = +(process.env.W || 960), q = process.env.Q || 'high';

// [name, chapter, beat, how, arg]  how: talk (line), play (seconds), face (speaker)
export const SHOTS = [
  ['opening', 'wok-prelude', 0, 'play', 1.5],
  ['plains-fight', 'wok-066', 5, 'play', 3],
  ['plains-talk', 'wok-056', 6, 'talk', 1],
  ['tower-walk', 'ob-039', 4, 'play', 1.5],
  ['tower-talk', 'row-027', 0, 'talk', 1],
  ['palace-walk', 'wok-024', 0, 'play', 1.5],
  ['palace-talk', 'wor-038', 0, 'talk', 1],
  ['chasm-walk', 'wor-009', 0, 'play', 1.5],
  ['chasmfiend', 'wor-072', 2, 'play', 2.5],
  ['warcamp-walk', 'wor-002', 0, 'play', 1.5],
  ['warcamp-night', 'ob-076', 0, 'talk', 1],
  ['chamber-tower', 'ob-016', 2, 'talk', 1],
  ['chamber-manor', 'wok-029', 0, 'talk', 1],
  ['chamber-night', 'wor-060', 0, 'play', 1],
  ['barrack', 'wok-051', 1, 'talk', 1],
  ['library', 'wok-007', 1, 'play', 1.5],
  ['library-tower', 'row-049', 1, 'talk', 0],
  ['shadesmar', 'row-032', 0, 'play', 1.5],
  ['wilds', 'ob-003', 3, 'play', 1.5],
  ['village', 'wok-037', 1, 'play', 1.5],
  ['ship', 'ds-004', 0, 'play', 1.5],
  ['kholinar', 'ob-069', 0, 'play', 1.5],
  ['prison', 'wor-062', 1, 'talk', 1],
  ['duel', 'wor-057', 1, 'play', 2.5],
  ['thunderclast', 'ob-120', 4, 'play', 2.5],
  ['depths', 'ob-029', 3, 'play', 1],
  ['tavern', 'wor-049', 1, 'talk', 1],
  ['face-kaladin', 'wok-056', 6, 'face', 'Kaladin'],
  ['face-shallan', 'wok-029', 0, 'face', 'Shallan'],
  ['face-dalinar', 'wor-038', 0, 'face', 'Dalinar'],
];

async function stage([, id, beat, how, arg]) {
  const T = window.__TRAILER__, V = T.view, m0 = performance.now();
  await T.chapter(id, beat, { seed: 3 }); const load = performance.now() - m0, m = T.m;
  if (how === 'play') { T.until(() => m.phase === 'play', 20); T.skip(arg); }
  else {
    T.until(() => m.phase === 'talk' || m.phase === 'play', 20); T.hold(true);
    const u = m.ui;
    if (u?.kind === 'lines') { const i = how === 'face' ? u.lines.findIndex(l => l[0] === arg) : arg; u.i = Math.max(0, Math.min(i, u.lines.length - 1)); }
    T.skip(2);
    if (how === 'face') {
      const b = V.bodyOf(arg); if (b?.fig) {
        b.root.updateMatrixWorld(true); const h = b.fig.bones[5].getWorldPosition(b.root.position.clone()); h.y += 0.07 * b.fig.height / 1.8;
        const a = b.root.rotation.y + 0.45, d = 0.95;
        T.camera(() => ({ pos: [h.x + Math.sin(a) * d, h.y + 0.02, h.z + Math.cos(a) * d], look: [h.x, h.y - 0.04, h.z], fov: 32 }));
        T.skip(0.5);
      }
    }
  }
  const g = T.gfx, info = g.r.info; info.autoReset = false; T.step(1 / 30); info.reset(); T.step(1 / 30);
  const calls = info.render.calls, tris = info.render.triangles; info.autoReset = true;
  const c = document.createElement('canvas'); c.width = 64; c.height = 36; const x = c.getContext('2d'); x.drawImage(g.canvas, 0, 0, 64, 36);
  const d = x.getImageData(0, 0, 64, 36).data, L = [];
  for (let i = 0; i < d.length; i += 4) L.push(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
  L.sort((a, b) => a - b);
  return { env: m.env + (V.W.site?.kind ? '/' + V.W.site.kind : ''), mood: m.mood, load: Math.round(load), calls, ktris: Math.round(tris / 1000), mean: Math.round(L.reduce((a, b) => a + b) / L.length), p5: Math.round(L[L.length * 0.05 | 0]), p95: Math.round(L[L.length * 0.95 | 0]), errors: g.shaderErrors, img: g.canvas.toDataURL('image/jpeg', 0.9).slice(23) };
}

mkdirSync(out, { recursive: true });
const b = process.env.CHROME && !process.env.WEBKIT ? await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }) : await pw.webkit.launch();
const p = await b.newPage({ viewport: { width: W, height: +(process.env.H || Math.round(W * 9 / 16)) } }); p.setDefaultTimeout(300000);
p.on('pageerror', e => console.log('pageerror', e.message)); p.on('console', m => { if (m.type() === 'error') console.log('console', m.text().slice(0, 1500)); });
await p.goto(`${url}?trailer=1&q=${q}`); await p.waitForFunction(() => window.__TRAILER__);
let list = SHOTS.filter(s => !only || only.split(',').some(o => s[0].startsWith(o)));
if (process.env.SURVEY) list = await p.evaluate(n => { const C = window.__TRAILER__.app.C; return C.arcs.all.filter((_, i) => i % n === 0).map((c, i) => [C.index[c].id, C.index[c].id, 0, i % 2 ? 'talk' : 'play', i % 2 ? 0 : 1.5]); }, +process.env.SURVEY);
const stats = {};
for (const s of list) {
  try { const { img, ...r } = await p.evaluate(stage, s); writeFileSync(`${out}/${s[0]}.jpg`, Buffer.from(img, 'base64')); stats[s[0]] = r; console.log(s[0], JSON.stringify(r)); }
  catch (e) { console.log(s[0], 'FAILED', e.message); }
}
writeFileSync(`${out}/stats.json`, JSON.stringify(stats, null, 1));
await b.close();
