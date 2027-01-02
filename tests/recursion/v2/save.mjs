// Records saves written by the real game, or checks that recorded saves still load.
//   node tests/recursion/v2/save.mjs record --root <baseline checkout> [--file baseline-save.json]
//   node tests/recursion/v2/save.mjs check [--root <checkout>] [--gfx webgl|webgpu] [--tier min]
// Each case holds the localStorage the game wrote and where play stood at that moment.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { HERE, REPO, arg } from './lib.mjs';
import { serve, launch } from './browser.mjs';

const cmd = process.argv[2]?.startsWith('--') || !process.argv[2] ? 'check' : process.argv[2], file = path.resolve(arg('file', path.join(HERE, 'baseline-save.json'))), root = path.resolve(arg('root', REPO)), gfx = arg('gfx');
if (!['record', 'check'].includes(cmd)) { console.error('usage: save.mjs record|check [--root dir]'); process.exit(1); }
const srv = await serve(root), browser = await launch(gfx || 'webgl'), errors = [];
const url = `${srv.url}/games/recursion/?debug&voice=0&q=${arg('tier', 'min')}${gfx ? '&gfx=' + gfx : ''}`;

async function open(storage = {}) {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } }), p = await ctx.newPage();
  await ctx.addInitScript(s => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1'); for (const k in s) localStorage.setItem(k, s[k]); }, storage);
  p.setDefaultTimeout(90000); p.on('pageerror', e => errors.push(e.message));
  await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url); await p.waitForFunction(() => window.RC && RC.screen === 'title');
  return p;
}
const live = p => p.waitForFunction(() => !RC.busy && RC.game && RC.game.mode !== 'load');
const where = p => p.evaluate(() => {
  const g = RC.game;
  return { ch: g.ch.n, scene: g.sc.id, set: `${g.sc.set}:${g.sc.look}`, step: g.stepI, mode: g.mode, kind: g.eng?.kind || null, line: g.line?.t || null, score: g.score,
    done: g.spots.filter(s => s.done).map(s => s.i), found: g.found.length, cast: [g.p, ...g.actors.values()].map(a => `${a.look}${a.pose ? ':' + a.pose : ''}`).sort(), fx: Object.keys(g.fx).sort() };
});
const title = p => p.evaluate(() => ({ play: document.getElementById('playt').textContent, sub: document.getElementById('plays').textContent, chaps: document.getElementById('chaps').textContent }));

// [name, chapter, scene, step, what to do there]
const CASES = [
  ['mid-conversation', 10, 0, 0, 'talk'],
  ['part-explored', 4, 2, 1, 'explore'],
  ['seated-after-exploring', 3, 0, 2, 'one'],
  ['inside-a-memory', 6, 0, 1, 'game'],
  ['on-a-journey', 9, 2, 0, 'game'],
  ['in-stealth', 15, 2, 0, 'game'],
  ['frozen', 22, 0, 1, 'explore'],
  ['last-chapter', 23, 1, 1, 'explore'],
];

try {
  if (cmd === 'record') {
    const p = await open({ 'recursion.prefs-v1': JSON.stringify({ autoText: false, online: false, shake: 0.5, flash: 0.4, motion: 0.6, textSize: 1.1 }) });
    await p.click('#settings'); await p.click('#o-captions'); await p.click('#close');
    // finish two chapters so records and the done mask are filled in
    for (const n of [1, 2]) {
      await p.evaluate(n => { RC.startGame(n, 0); }, n); await live(p);
      await p.evaluate(n => { const g = RC.game; g.score = 700 * n; g.si = g.ch.scenes.length - 1; g.stepI = 99; g.next(); }, n);
      await p.waitForFunction(() => RC.screen === 'result'); await p.waitForTimeout(1100);
    }
    const cases = [];
    for (const [name, ch, sc, step, how] of CASES) {
      await p.evaluate(([ch, sc, step]) => { RC.startGame(ch, sc, { step, score: 350 }); }, [ch, sc, step]); await live(p);
      if (how === 'talk' || how === 'one') for (let i = 0; i < (how === 'one' ? 1 : 2); i++) { await p.waitForFunction(() => RC.game.lt > 0.2); await p.keyboard.press('KeyE'); await p.waitForTimeout(100); }
      if (how === 'explore') {
        await p.evaluate(() => { const g = RC.game, t = g.targets().find(s => s.kind === 'need'); if (t.layer === 'echo') g.setEcho(true); g.p.x = t.x; g.p.z = t.z; g.use(t); g.skipTalk(); });
        await p.waitForFunction(() => RC.game.mode === 'explore');
      }
      await p.waitForTimeout(200);
      const at = await where(p);
      await p.click('#pauseb'); await p.click('#quit'); await p.waitForFunction(() => RC.screen === 'title'); await p.waitForTimeout(300);
      const storage = await p.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])));
      cases.push({ name, title: await title(p), save: await p.evaluate(() => RC.save), expect: at, storage });
      console.log('recorded', name, JSON.stringify(at));
    }
    const commit = execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    fs.writeFileSync(file, JSON.stringify({ note: 'Saves written by the game before the visual overhaul. Check with: node tests/recursion/v2/save.mjs check', commit, cases }, null, 1) + '\n');
  } else {
    const { cases } = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const [i, c] of cases.entries()) {
      // the last case also proves the shared save is enough without the bookmark
      const storage = { ...c.storage }; if (i === cases.length - 1) delete storage['recursion.mark-v1'];
      const p = await open(storage);
      assert.deepEqual(await title(p), c.title, c.name);
      assert.deepEqual(await p.evaluate(() => RC.view.opt), { shake: 0.5, flash: 0.4, motion: 0.6 }, 'comfort settings');
      await p.click('#play'); await live(p);
      const at = await where(p);
      assert.deepEqual(at, c.expect, c.name);
      assert.ok(await p.evaluate(() => !!RC.view.K || !!RC.view.cv), 'a scene is drawn');
      console.log('ok', c.name); await p.context().close();
    }
    assert.deepEqual(errors, []);
  }
} finally { await browser.close(); srv.close(); }
