// Walks the whole story in a real browser with staging switched on: every scene, entrance, exit, pose and effect,
// every choice and the opening of every game. FROM and TO pick a range of chapters. PICK=n shifts which answers are taken.
// Q=high walks it with the full set dressing built.
// CHROME=... NODE_PATH=... node tests/player-of-games/walkthrough.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const pw = createRequire(import.meta.url)('playwright-core');
const url = process.env.POG_URL ?? 'http://localhost:8766/games/player-of-games/';
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
try {
  const p = await browser.newPage({ viewport: { width: 480, height: 270 } });
  p.on('pageerror', e => errors.push(e.stack || e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + `?debug&q=${process.env.Q || 'min'}&ch=${+process.env.FROM || 0}`);
  await p.waitForFunction(() => window.POG?.app.director, null, { timeout: 90000 });
  await p.evaluate(([to, shift]) => {
    const { app, T, A, step } = POG, st = app.stage, $ = id => document.getElementById(id);
    st.render = () => {}; T.fadePerS = 200; T.resultGuardS = 0; app.prefs.voice = 0; app.sound.setVolume('voice', 0);
    const W = window.W = { ch: 0, lines: 0, games: 0, picks: 0, sets: new Set(), done: false, odd: [] };
    let held = 0;
    const nap = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
    (async () => {
      while (!W.done) {
        await nap();
        const d = app.director, b = document.body.dataset;
        if (b.screen === 'error') return;
        if (!d || d.ch >= to) { W.done = true; return; }
        W.ch = d.ch;
        if (b.loading) { await new Promise(r => setTimeout(r, 5)); continue; }
        step(0.1);
        const g = app.session;
        if (b.sheet) {
          const c = document.querySelector('#sheet [data-draft], #sheet [data-choice]'), go = $('go');
          if (c) c.click(); else if (b.sheet === 'result' && /again/.test(go?.textContent)) $('alt1').click(); else go?.click();
        } else if (g?.el && b.screen === 'play' && !g.over) {
          if ((held += 0.1) < 3) continue;
          held = 0; W.games++;
          if (g.kind === 'azad') { g.s.pl[0].glory += 500; A.finish(g.s); g.flush(); g.run(); }
          else g.finish({ won: true, passed: true, why: 'Walked through.', text: 'Walked through.', turns: 1, scores: [] });
        } else if (d.pick) d.pick((W.picks++ + shift) % document.querySelectorAll('#choices button').length);
        else if (d.line && d.line.t > 1.2) {
          const v = app.view; W.lines++; if (v) W.sets.add(v.id);
          const c = st.cam; if (![c.x, c.y, c.z, c.size, c.yaw].every(Number.isFinite)) W.odd.push(`camera at ${b.ch}:${b.beat}`);
          for (const a of v?.actors.values() || []) if (![a.pos.x, a.pos.y, a.pos.z, a.yaw].every(Number.isFinite)) W.odd.push(`${a.id} at ${b.ch}:${b.beat}`);
          d.done();
        }
      }
    })().catch(e => { console.error(e.stack || String(e)); W.done = true; });
  }, [+process.env.TO || 99, +process.env.PICK || 0]);
  let last = '', since = Date.now();
  for (;;) {
    await p.waitForTimeout(2000);
    const w = await p.evaluate(() => ({ ...W, sets: W.sets.size, at: document.body.dataset.ch + ':' + document.body.dataset.beat + ' ' + (document.body.dataset.sheet || '') }));
    if (errors.length) { console.log('at', w.at); break; }
    if (w.done) { console.log(`walkthrough: ${w.lines} lines, ${w.picks} choices, ${w.games} games, ${w.sets} scenes`); assert.deepEqual(w.odd, []); break; }
    if (w.at !== last) { last = w.at; since = Date.now(); } else assert.ok(Date.now() - since < 60000, 'stalled at ' + w.at);
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
