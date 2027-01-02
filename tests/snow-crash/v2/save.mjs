// Checks in a browser that progress and settings saved by the game before the
// overhaul still load and resume.
//   node tests/snow-crash/v2/save.mjs [--root checkout] [--gfx webgl|webgpu]
//   node tests/snow-crash/v2/save.mjs --record --root <baseline checkout>   writes baseline-save.json
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { HERE, REPO, args } from './common.mjs';
import { serve, launch } from './serve.mjs';

const FILE = path.join(HERE, 'baseline-save.json');
const { opt } = args(), gfx = opt.gfx || 'webgl';
const srv = await serve(path.resolve(opt.root || REPO)), browser = await launch(gfx);
const errors = [];

async function open(storage = {}, query = '') {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
  await ctx.route(/\/(sdk|realtime)\//, r => r.abort());
  await ctx.addInitScript(s => { if (!sessionStorage.seeded) { for (const k in s) localStorage.setItem(k, s[k]); sessionStorage.seeded = '1'; } }, storage);
  const p = await ctx.newPage(); p.setDefaultTimeout(90000);
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(`${srv.url}/games/snow-crash/?debug&gfx=${gfx}${query}`);
  await p.waitForSelector('body[data-screen=title]', { state: 'attached' });
  return p;
}
const inBeat = (p, ch, b) => p.waitForFunction(([ch, b]) => SC.game && SC.game.ch === ch && SC.game.bi === b && !SC.loading && SC.game.t > 0.2, [ch, b]);
const click = (p, id) => p.evaluate(id => document.getElementById(id).click(), id);
async function win(p, ch, b) {
  await p.evaluate(() => { const g = SC.game; if (g.narr) g.narr.over = true; g.add(600); g.count('near', 2); g.win(); });
  if (await p.evaluate(([ch, b]) => b + 1 < SC.C.chapter(ch).beats.length, [ch, b])) await inBeat(p, ch, b + 1);
  else await p.waitForFunction(() => SC.result?.won);
}
const summary = p => p.evaluate(() => ({ data: SC.data, at: document.getElementById('play').dataset.at, label: document.getElementById('playlbl').textContent, record: document.getElementById('record').textContent, prefs: SC.prefs }));

async function record() {
  const p = await open({}, '&q=min');
  await click(p, 'online');
  await click(p, 'settings');
  await p.selectOption('#o-quality', 'low');
  await p.fill('#o-shake', '0.5'); await p.fill('#o-dof', '0.6'); await p.fill('#o-flash', '0.8'); await p.fill('#o-voice', '0'); await p.fill('#o-music', '0.3');
  await p.selectOption('#o-diff', 'hard');
  await click(p, 'k-emote'); await p.keyboard.press('KeyH');
  await p.keyboard.press('Escape');
  for (const ch of [1, 3, 5]) {
    await p.evaluate(ch => SC.play(ch, 0), ch); await inBeat(p, ch, 0);
    const n = await p.evaluate(ch => SC.C.chapter(ch).beats.length, ch);
    for (let b = 0; b < n; b++) await win(p, ch, b);
  }
  await p.evaluate(() => SC.play(6, 0)); await inBeat(p, 6, 0);
  await win(p, 6, 0);
  for (let i = 1; i <= 3; i++) {
    // the first press may only finish typing out the line
    for (let n = 0; await p.evaluate(i => SC.game.i < i, i); n++) {
      assert.ok(n < 60, 'dialogue advances');
      await p.waitForTimeout(300); await p.keyboard.press('Space'); await p.waitForTimeout(200);
    }
  }
  const line = await p.evaluate(() => ({ i: SC.game.i, text: SC.game.cur.text, score: SC.run.score }));
  await click(p, 'pause'); await p.waitForSelector('body[data-screen=paused]', { state: 'attached' });
  await click(p, 'quit'); await p.waitForSelector('body[data-screen=title]', { state: 'attached' });
  const expect = { ...(await summary(p)), line };
  const storage = await p.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])));
  const commit = execFileSync('git', ['-C', opt.root || REPO, 'rev-parse', '--short=8', 'HEAD'], { encoding: 'utf8' }).trim();
  fs.writeFileSync(FILE, JSON.stringify({ about: 'localStorage written by the game before the visual overhaul, and what it showed. Check with tests/snow-crash/v2/save.mjs.', commit, storage, expect }, null, 1) + '\n');
  console.log(`wrote ${FILE}: ${expect.record}`);
}

async function check() {
  const { storage, expect } = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const p = await open(storage);
  const now = await summary(p);
  assert.deepEqual(now.data, expect.data, 'progress');
  for (const k of ['at', 'label', 'record']) assert.equal(now[k], expect[k], k);
  for (const k in expect.prefs) assert.deepEqual(now.prefs[k], expect.prefs[k], `setting ${k}`);
  assert.equal(await p.getAttribute('#scene', 'data-quality'), expect.prefs.quality, 'quality level');
  await click(p, 'play'); await inBeat(p, expect.data.ch, expect.data.b);
  const got = await p.evaluate(() => ({ i: SC.game.i, text: SC.game.cur.text, score: SC.run.score, opts: SC.view.opts }));
  assert.deepEqual({ i: got.i, text: got.text, score: got.score }, expect.line, 'resumed line');
  for (const k of ['shake', 'flash', 'motion', 'dof']) assert.equal(got.opts[k], expect.prefs[k], `comfort ${k}`);
  await win(p, expect.data.ch, expect.data.b);
  await p.context().close();

  // the same progress through the fallback used when the shared save module is missing
  const q = await browser.newContext({ viewport: { width: 640, height: 360 } });
  await q.route(/\/(sdk|realtime)\/|progress\.js/, r => r.abort());
  await q.addInitScript(d => localStorage.setItem('snow-crash.save-v1', d), JSON.stringify(expect.data));
  const f = await q.newPage(); f.setDefaultTimeout(90000); f.on('pageerror', e => errors.push(e.message));
  await f.goto(`${srv.url}/games/snow-crash/?debug&q=min&gfx=${gfx}`);
  await f.waitForSelector('body[data-screen=title]', { state: 'attached' });
  assert.deepEqual(await f.evaluate(() => SC.data), expect.data, 'fallback progress');
  console.log(`baseline save loads and resumes: ${expect.record}`);
}

try {
  await (opt.record ? record() : check());
  assert.deepEqual(errors, []);
} finally { await browser.close(); srv.close(); }
