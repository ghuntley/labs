// A fixed set of views for judging the look of the game, most-seen places first.
//   node tests/stormlight/shots.mjs OUTDIR [name,name,...]
// Needs playwright-core on NODE_PATH (see studio/setup.sh). Uses WebKit unless CHROME is set and WEBKIT is not.
// Without STORMLIGHT_URL it serves this checkout itself.
// Optional: Q (tier), W (width), MORE=1 (further places and subjects), LIST=file.json (own shots),
// WARM=n (frames of temporal settling after each cut), SURVEY=n (one view of every nth chapter).
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { serve, STAGE } from './studio/serve.mjs';
const pw = createRequire(import.meta.url)('playwright-core');
const [out = '/tmp/stormlight-shots', only] = process.argv.slice(2);
const W = +(process.env.W || 960), q = process.env.Q || 'high';

// [name, chapter, beat, how, arg, opts]  how: talk (line), play (seconds), face (speaker)
// [name, who, opts, 'fig']  [name, list, opts, 'row']  [name, model, opts, 'model']  [name, env, mood, 'view', opts]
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
  // further places and subjects, taken with MORE=1
];
export const MORE = [
  ['bridge-run', 'wok-006', 2, 'play', 2],
  ['command', 'wok-047', 2, 'play', 3],
  ['storm', 'wor-082', 1, 'play', 2],
  ['market', 'wor-047', 4, 'play', 1.5],
  ['kharbranth', 'wok-003', 2, 'play', 1.5],
  ['feast', 'wok-022', 0, 'play', 1.5],
  ['infirmary', 'wok-050', 2, 'talk', 1],
  ['cabin', 'wor-003', 0, 'play', 1],
  ['chamber-day', 'wor-075', 3, 'talk', 1],
  ['shore', 'wok-i1', 0, 'play', 1.5],
  ['flight', 'ob-050', 0, 'play', 3],
  ['urithiru', 'row-018', 0, 'play', 3],
  ['vision', 'wok-075', 1, 'play', 1.5],
  ['meadow', 'wok-i4', 0, 'play', 1.5],
  ['caravan', 'wor-021', 4, 'play', 1.5],
  ['cast-leads', ['Kaladin', 'Shallan', 'Dalinar', 'Adolin', 'Jasnah', 'Navani'], { at: 300 }, 'row'],
  ['cast-singers', ['Eshonai', 'Venli', 'Leshwi', 'Rlain', 'Raboniel'], { at: 300 }, 'row'],
  ['cast-foes', [['a', { foe: 'soldier' }], ['b', { foe: 'shardbearer' }], ['c', { foe: 'warform' }], ['d', { foe: 'fused' }], ['e', { foe: 'thug' }]], { fight: true, anim: 'guard', gap: 1.4 }, 'row'],
  ['beast-chasmfiend', 'chasmfiend', {}, 'model'],
  ['beast-thunderclast', 'thunderclast', {}, 'model'],
  ['beast-chull', 'chull', {}, 'model'],
  ['beast-axehound', 'axehound', {}, 'model'],
  ['beast-whitespine', 'whitespine', {}, 'model'],
];

const srv = process.env.STORMLIGHT_URL ? null : await serve();
const url = process.env.STORMLIGHT_URL ?? srv.url;
mkdirSync(out, { recursive: true });
const b = process.env.CHROME && !process.env.WEBKIT ? await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }) : await pw.webkit.launch();
const p = await b.newPage({ viewport: { width: W, height: +(process.env.H || Math.round((W * 9) / 16)) } }); p.setDefaultTimeout(300000);
let bad = 0;
p.on('pageerror', e => { bad++; console.log('pageerror', e.message); }); p.on('console', m => { if (m.type() === 'error') { bad++; console.log('console', m.text().slice(0, 1500)); } });
await p.goto(`${url}?trailer=1&q=${q}${process.env.WARM ? '&warm=' + process.env.WARM : ''}`); await p.waitForFunction(() => window.__TRAILER__);
await p.addScriptTag({ content: STAGE }); await p.evaluate(() => window.READY);
let list = process.env.LIST ? JSON.parse(readFileSync(process.env.LIST, 'utf8')) : process.env.MORE || only ? [...SHOTS, ...MORE] : SHOTS;
list = list.filter(s => !only || only.split(',').some(o => s[0].startsWith(o)));
if (process.env.SURVEY) list = await p.evaluate(n => { const C = window.__TRAILER__.app.C; return C.arcs.all.filter((_, i) => i % n === 0).map((c, i) => [C.index[c].id, C.index[c].id, 0, i % 2 ? 'talk' : 'play', i % 2 ? 0 : 1.5]); }, +process.env.SURVEY);
const stats = {};
for (const s of list) {
  try {
    const r = await p.evaluate(s => window.S.run(s), s);
    writeFileSync(`${out}/${s[0]}.jpg`, Buffer.from(await p.evaluate(() => window.G.canvas.toDataURL('image/jpeg', 0.9).slice(23)), 'base64'));
    stats[s[0]] = r; console.log(s[0], JSON.stringify(r));
  } catch (e) { bad++; console.log(s[0], 'FAILED', e.message); }
}
writeFileSync(`${out}/stats.json`, JSON.stringify(stats, null, 1));
await b.close(); srv?.close();
process.exitCode = bad ? 1 : 0;
