// A fixed list of views for judging the look of the game, and a survey of every set.
//   node tests/project-hail-mary/shots.mjs OUT [filter]        capture the list
//   ALL=1 node tests/project-hail-mary/shots.mjs OUT           one frame of every set, with exposure and cost
//   LIST=file.mjs node tests/project-hail-mary/shots.mjs OUT    capture the SHOTS exported by another module
// Env: PHM_URL, Q (default high), SIZE (default 1280x720), HUD=1, ARGS (extra query).
// extra: { poses, shown, say, mood, close, size, cam: {x,y,z,yaw,pitch,size}, wide, warm, speak, at, setup(X) }
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { CHAPTERS } from '../../games/project-hail-mary/js/story/index.js';
import { sceneAt } from '../../games/project-hail-mary/core/script.js';
const pw = createRequire(import.meta.url)('playwright-core');

// [name, set, cast, extra] or [name, { play, stage, moves }]
export const SHOTS = [
  ['title', 'space', ''],
  ['wake', 'dorm+bodies+wake', 'grace=toga@bed', { poses: { grace: 'lie' } }],
  ['dorm', 'dorm+bodies', 'grace=toga@floor'],
  ['lab', 'lab', 'grace=yaosuit@table'],
  ['lab-rocky', 'lab+rocky', 'grace@table rocky@tube', { say: 'grace' }],
  ['cockpit', 'cockpit', 'grace@seat', { poses: { grace: 'sit' } }],
  ['cockpit-rocky', 'cockpit+rocky+adrian', 'grace@seat rocky@bulb', { poses: { grace: 'sit' }, say: 'grace' }],
  ['cockpit-red', 'cockpit+rocky+adrian+red', 'grace@seat rocky@bulb', { poses: { grace: 'sit' } }],
  ['tunnel', 'tunnel+lock+laptops', 'grace@near rocky@far', { poses: { grace: 'float' }, say: 'rocky' }],
  ['tunnel-big', 'tunnel+big', 'grace@wall rocky=scarred@wall2', { poses: { grace: 'float' }, say: 'grace' }],
  ['dorm-rocky', 'dorm+rocky', 'grace=hurt@left rocky@right', { say: 'grace' }],
  ['wardroom', 'wardroom', 'stratt@head grace=yellow@side leclerc@t1 dimitri@t2', { say: 'stratt' }],
  ['earthlab', 'earthlab', 'grace=teacher@left stratt@right', { say: 'stratt' }],
  ['office', 'office+baikonur+dusk', 'grace=teacher@left stratt@right guard@door', { poses: { stratt: 'sit' }, say: 'stratt' }],
  ['classroom', 'classroom', 'grace=teacher@front abby@d1 larry@d2 jeff@d3', { say: 'grace' }],
  ['dome', 'dome+meet', 'grace=old@left rocky@right', { say: 'rocky' }],
  ['hull', 'hull+adrian', 'grace=eva@start'],
  ['blip', 'space+blip', ''],
  ['lab-dim', 'lab+rocky+dim', 'grace=hurt@table rocky@tube'],
  ['face-grace', 'lab', 'grace@table', { close: 'grace' }],
  ['face-stratt', 'earthlab', 'stratt@right', { close: 'stratt' }],
  ['face-rocky', 'tunnel+shop', 'rocky@far', { close: 'rocky', size: 0.9 }],
  ['talk', { play: 'common', moves: 3, set: true }],
  ['bench', { play: 'limits', moves: 2 }],
  ['explore', { play: 'explore', moves: 3 }],
  ['hover', { play: 'hover', moves: 2 }],
];

const out = process.argv[2] || '/tmp/phm-shots', filter = new RegExp(process.argv[3] || '.');
const [W, H] = (process.env.SIZE || '1280x720').split('x').map(Number);
let list = process.env.LIST ? (await import(pathToFileURL(resolve(process.env.LIST)).href)).SHOTS : SHOTS;
if (process.env.ALL) {
  const seen = new Set(); list = [];
  for (const c of CHAPTERS) c.beats.forEach((b, i) => {
    if (b.k !== 'set' || seen.has(b.args[0])) return; seen.add(b.args[0]);
    let j = i + 1; while (j < c.beats.length && !['say', 'play', 'set'].includes(c.beats[j].k)) j++;
    const s = sceneAt(c.beats, j), who = c.beats[j]?.who;
    list.push([b.args[0].replace(/\+/g, '-'), s.set, s.cast, { poses: s.poses, shown: s.shown, say: who !== 'narr' ? who : null }]);
  });
}
mkdirSync(out, { recursive: true });
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const p = await browser.newPage({ viewport: { width: W, height: H } });
p.setDefaultTimeout(300000);
const errors = [];
p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/\/(sdk|realtime)\//.test(m.location().url || '')) errors.push(m.text().match(/ERROR:.*/)?.[0] || m.text().slice(0, 600) + (/Failed to load/.test(m.text()) ? ' ' + m.location().url : '')); });
await p.goto((process.env.PHM_URL ?? 'http://localhost:8766/games/project-hail-mary/') + `?trailer=1&q=${process.env.Q || 'high'}${process.env.ARGS || ''}`);
await p.waitForFunction(() => window.__TRAILER__);
const report = [];
for (const [name, a, cast, x = {}] of list) {
  if (!filter.test(name)) continue;
  const hud = !!process.env.HUD && typeof a === 'object';
  const r = await p.evaluate(async ([a, cast, x, hud]) => {
    const X = window.__TRAILER__, st = X.st;
    if (typeof a === 'object') { if (a.mission) { await X.mission(a.mission, { ...a, hud }); await X.skip(a.warm ?? 1.2); } else await X.play(a.play, { stage: a.stage || 0, moves: a.moves, set: !!a.set, hud, warm: a.warm ?? 1.2 }); if (a.setup) await (0, eval)(`(${a.setup})`)(X); }
    else {
      await X.scene(a, cast, { poses: x.poses, shown: x.shown, warm: 0.3 });
      const d = X.view, s = x.say && d.get(x.say);
      if (s) { d.line = { who: s.id, text: '', mood: x.mood || 'eager' }; s.mood(x.mood || 'eager'); d.speak(s.id); }
      for (const k of d.actors.values()) k.snap();
      if (x.close) { const k = d.get(x.close); k.turnTo(d.yaw + 0.3, true); k.snap(); const h = k.head(); st.look({ x: h.x, y: h.y - 0.05, z: h.z, size: x.size || 0.28, yaw: d.yaw, pitch: 0.05 }, true); }
      else if (x.cover) { d.cover = { n: 0, held: 0, kind: 'two', on: null }; d.cover.n = x.cover - 1; d.cover.held = 9; d.shoot(s.id, x.mood || 'eager'); if (d.cover.kind === 'two') console.error('no clear single'); }
      else if (d.actors.size && !x.wide) d.frame(s ? s.id : null, true);
      else d.wide(true);
      if (x.cam) st.look(x.cam, true);
      if (x.setup) await (0, eval)(`(${x.setup})`)(X);
      await X.skip(x.warm ?? 1);
      if (x.speak) { await X.speak(x.speak, x.say); await X.skip(x.at ?? 0.6); }
    }
    const info = st.renderer.info; info.autoReset = false; info.reset();
    const t0 = performance.now(); await X.step(); st.renderer.getContext().finish(); let url = X.shot(0.9); const ms = performance.now() - t0;
    const calls = info.render.calls, tris = info.render.triangles; info.autoReset = true;
    if (st.post?.taa) { X.settle(+(new URLSearchParams(location.search).get('settle') || 5)); url = X.shot(0.9); }
    const c = document.createElement('canvas'); c.width = 64; c.height = 36; const g = c.getContext('2d'); g.drawImage(st.canvas, 0, 0, 64, 36);
    const px = g.getImageData(0, 0, 64, 36).data, L = []; for (let i = 0; i < px.length; i += 4) L.push((px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255);
    L.sort((m, n) => m - n);
    return { url: hud ? null : url, mean: +(L.reduce((m, n) => m + n) / L.length).toFixed(3), p10: +L[230].toFixed(3), p99: +L[2280].toFixed(3), calls, tris, ms: Math.round(ms), tex: info.memory.textures };
  }, [typeof a === 'object' && a.setup ? { ...a, setup: String(a.setup) } : a, cast, x.setup ? { ...x, setup: String(x.setup) } : x, hud]);
  if (r.url) writeFileSync(`${out}/${name}.jpg`, Buffer.from(r.url.split(',')[1], 'base64')); else await p.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 90 });
  delete r.url; report.push({ name, ...r });
  console.log(name.padEnd(28), `mean ${r.mean} p10 ${r.p10} p99 ${r.p99}  ${r.calls} calls ${(r.tris / 1000).toFixed(0)}k tris ${r.ms}ms`);
  for (const e of new Set(errors.splice(0))) console.log('  ERROR', e);
}
writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 1));
await browser.close();
