#!/usr/bin/env node
// Records saves written by the baseline build, for the compatibility test in ../v2.test.mjs.
//   node tests/wrinkle-in-time/v2/record-save.mjs <baseline checkout> [out.json]
// One save comes out of the running game in a browser, exactly as it was stored. The others are
// produced by the same build's simulation, to cover later chapters and every kind of bookmark.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || '.'), out = path.resolve(process.argv[3] || path.join(here, 'baseline-save.json'));
const commit = execFileSync('git', ['-C', root, 'rev-parse', '--short=8', 'HEAD']).toString().trim();
const mod = f => import(pathToFileURL(path.join(root, 'games/wrinkle-in-time/js', f)).href);
const C = await mod('campaign.js'), { Game } = await mod('sim.js'), { Bot } = await mod('bot.js');
const { expectOf } = await import('./save-expect.mjs');

// ---- through the running game
const { chromium } = createRequire(path.join(process.env.KIT_NODE || '/tmp/kit/node_modules', 'x.js'))('playwright-core');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, s) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
  fs.readFile(path.join(root, u), (e, b) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': MIME[path.extname(u)] || 'application/octet-stream' }); s.end(b); });
}).listen(0);
await new Promise(r => srv.once('listening', r));
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await browser.newPage({ viewport: { width: 640, height: 360 } });
p.setDefaultTimeout(90000);
await p.goto(`http://localhost:${srv.address().port}/games/wrinkle-in-time/?debug&q=min`);
const playing = id => p.waitForFunction(id => WIT.screen === 'play' && WIT.game?.scene.id === id, id);
await p.waitForSelector('body[data-screen=title]', { state: 'attached' });
await p.click('#settings'); await p.fill('#o-shake', '0.5'); await p.selectOption('#o-quality', 'low'); await p.keyboard.press('Escape');
await p.click('#m-solo'); await p.click('#play'); await playing('attic');
await p.evaluate(() => { WIT.game.stats.secrets = 1; WIT.game.finish(); });
await playing('kitchen');
await p.evaluate(() => {
  const g = WIT.game, b = new WIT.Bot(g, { talkS: 0.05 });
  for (let n = 0; n < 60000 && !(g.mode === 'walk' && g.bookmark.spots); n++) { if (g.talk?.ask) g.choose(0); g.step(1 / 60, b.think(1 / 60)); g.events.length = 0; }
  g.events.push({ type: 'step' });
});
await p.waitForFunction(() => WIT.progress.spots > 0);
await p.click('#pause'); await p.click('#quit'); await p.waitForSelector('body[data-screen=title]', { state: 'attached' });
const storage = await p.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
const label = await p.textContent('#record');
await browser.close(); srv.close();

const key = 'labs.wrinkle-in-time.auto-v1', saved = JSON.parse(storage[key]).data;
const describe = async d => expectOf(d, C, Game);
const saves = [{ name: 'browser', data: saved, expect: await describe(saved) }];

// ---- through the simulation
let d = C.blank();
const want = { 8: 'talk', 12: 'look', 20: 'game', 23: 'walk', 33: 'talk' };
for (const s of C.SCENES) {
  const g = new Game(await C.loadScene(s.i), { quick: 4 }); g.god = true;
  const b = new Bot(g, { talkS: 0.05, secrets: true }); let took = false;
  for (let n = 0; n < 36000 && !g.done; n++) {
    if (g.talk?.ask && g.talk.t > 0.5) g.choose(0);
    g.step(1 / 60, b.think(1 / 60)); g.events.length = 0;
    const w = want[s.i], m = g.bookmark;
    if (w && !took && !g.done && (w === 'talk' ? g.line && m.line > 4 : w === 'look' ? g.line && g.st.look !== g.scene.look : w === 'game' ? g.game && g.phase === 'play' : g.mode === 'walk' && m.spots)) {
      took = true; const data = C.bookmark(d, s.i, m); saves.push({ name: `${s.id}-${w}`, data, expect: await describe(data) });
    }
  }
  if (!g.done) throw new Error(s.id + ' did not finish');
  if (want[s.i] && !took) throw new Error(`no ${want[s.i]} bookmark in ${s.id}`);
  d = C.record(d, s.i, g.score, g.stats);
}
saves.push({ name: 'finished', data: d, expect: await describe(d) });
fs.writeFileSync(out, JSON.stringify({ about: 'Saves written by the baseline build. `storage` is the localStorage of a real session.', commit, key, label, storage, saves }, null, 1) + '\n');
console.log(`recorded ${saves.length} saves from ${commit}: ${label}`);
