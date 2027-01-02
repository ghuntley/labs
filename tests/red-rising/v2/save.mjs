#!/usr/bin/env node
// Records a save written by the game in a real browser, or checks that a recorded save still loads.
//   node tests/red-rising/v2/save.mjs record --root /tmp/rr-baseline
//   node tests/red-rising/v2/save.mjs check [--root <checkout>]
// baseline-save.json holds the localStorage the game wrote, what the title and resumed scene showed,
// and further bookmarks (a choice, an explored spot, a road) for the unit test in ../v2.test.mjs.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), FILE = path.join(HERE, 'baseline-save.json');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const root = path.resolve(opt('root', path.resolve(HERE, '../../..')));
const { chromium } = createRequire(path.join(process.env.KIT_NODE || '/tmp/kit/node_modules', 'x.js'))('playwright-core');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html';
  fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); s.end(b); });
}).listen(0);
await new Promise(r => server.once('listening', r));
const url = `http://localhost:${server.address().port}/games/red-rising/?debug&q=min`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || process.env.CHROME || '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];

async function open(storage) {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 450 } }), p = await ctx.newPage();
  p.setDefaultTimeout(90000);
  p.on('pageerror', e => errors.push(e.message));
  if (storage) await ctx.addInitScript(s => { if (!sessionStorage.seeded) { sessionStorage.seeded = 1; for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); } }, storage);
  await p.goto(url); await p.waitForFunction(() => window.RR && RR.screen === 'title');
  return p;
}
const playing = (p, id) => p.waitForFunction(id => RR.screen === 'play' && RR.game && (!id || document.body.dataset.scene === id) && document.body.dataset.mode, id);
const launch = async (p, id) => { await p.evaluate(id => RR.launch(RR.SCENES.findIndex(s => s.id === id)), id); await playing(p, id); };
// Play forward inside the page with the autopilot until `until` holds.
const forward = (p, until) => p.evaluate(until => {
  const g = RR.game, b = new RR.Bot(g, { talkS: 0.05 }), stop = new Function('g', `return ${until}`);
  g.god = true; g.o.manual = false;
  for (let i = 0; i < 60 * 300 && !g.done && !stop(g); i++) g.step(1 / 60, b.think(1 / 60));
  g.o.manual = true; g.events.length = 0;
  return g.bookmark();
}, until);

async function resume(storage) {
  const p = await open(storage);
  const title = await p.evaluate(() => ({ label: document.getElementById('playlabel').textContent, progress: RR.progress, prefs: { quality: RR.prefs.quality, shake: RR.prefs.shake, difficulty: RR.prefs.difficulty, music: RR.prefs.music } }));
  await p.click('#play'); await playing(p);
  const scene = await p.evaluate(() => ({ id: document.body.dataset.scene, top: RR.game.top, score: RR.game.score, log: RR.game.log, parley: RR.game.parley?.i ?? null }));
  await p.context().close();
  return { title, scene };
}

try {
  if (args[0] === 'record') {
    const p = await open();
    await p.click('#settings'); await p.selectOption('#o-quality', 'min'); await p.fill('#o-shake', '0.5'); await p.keyboard.press('Escape');
    await p.evaluate(() => { RR.prefs.live = false; });
    for (const id of ['1.3', '2.1', '6.4']) {
      await launch(p, id);
      await p.evaluate(() => { const g = RR.game; g.add(750); g.stats.good += 2; g.talk = g.choice = g.mode = g.explore = g.parley = null; g.finish(); });
      await p.waitForFunction(id => JSON.parse(localStorage.getItem('labs.red-rising.auto-v1') || '{}').data?.at > RR.SCENES.findIndex(s => s.id === id), id);
    }
    const marks = [];
    for (const [id, until] of [['3.1', 'g.log.length > 0 && g.explore && !g.talk && !g.mode'], ['21.1', 'g.mode && g.mode.d > 80'], ['13.1', 'g.log.length > 0 && g.choice']]) {
      await launch(p, id);
      const b = await forward(p, until); assert.ok(b, id);
      marks.push({ ...b, ...(await p.evaluate(id => ({ i: RR.SCENES.findIndex(s => s.id === id), id }), id)) });
    }
    marks.pop();
    await p.waitForFunction(() => JSON.parse(localStorage.getItem('red-rising.mark-v1') || '{}').log?.length > 0);
    await p.evaluate(() => dispatchEvent(new Event('pagehide')));
    const storage = await p.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => k.includes('red-rising')).sort().map(k => [k, localStorage.getItem(k)])));
    await p.context().close();
    const commit = execFileSync('git', ['-C', root, 'rev-parse', '--short=8', 'HEAD'], { encoding: 'utf8' }).trim();
    fs.writeFileSync(FILE, JSON.stringify({ commit, storage, expect: await resume(storage), marks }, null, 1) + '\n');
    console.log(`wrote ${path.relative(process.cwd(), FILE)}`);
  } else {
    const s = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    assert.deepEqual(await resume(s.storage), s.expect);
    console.log(`save from ${s.commit} loads and resumes at ${s.expect.scene.id}`);
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); server.close(); }
