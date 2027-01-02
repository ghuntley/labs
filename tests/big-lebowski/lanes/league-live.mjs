// League Night with two browser profiles against the real server.
//   bash tests/big-lebowski/tools/live.sh &   then   node tests/big-lebowski/lanes/league-live.mjs [outdir]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { launch } from '../tools/shot.mjs';

const url = (process.env.BL_URL || 'http://localhost:8766/games/big-lebowski/') + `?league&debug&q=${process.env.Q || 'min'}`;
const out = process.argv[2]; if (out) fs.mkdirSync(out, { recursive: true });
const browser = await launch(), errors = [];
const open = async (w = 960, h = 540) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } }), p = await ctx.newPage();
  p.setDefaultTimeout(90000);
  p.on('pageerror', e => errors.push(e.stack || e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  await p.goto(url);
  await p.waitForFunction(() => window.BL?.game?.ch.i === 63 && BL.link.status === 'live');
  return p;
};
const shot = (p, n) => out && p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 85 });
const L = (p, f, a) => p.evaluate(f, a);
// Lets the autopilot drive this page's game, faster than real time.
const auto = (p, on = true, k = 4) => L(p, ([on, k]) => {
  clearInterval(window.__auto); if (!on) return;
  window.__auto = setInterval(() => { const g = BL.game; if (!g || BL.screen !== 'play') return; for (let i = 0; i < k; i++) { if (g.ask && g.state.league.phase === 'final') break; g.update(1 / 60, BL.pilot(g, { pace: Infinity })); } }, 16);
}, [on, k]);
const rolls = p => L(p, () => BL.game.state.league.card?.all.length || 0);

try {
  const a = await open();
  await a.waitForSelector('#choicelist button'); await a.waitForTimeout(600); await shot(a, 'menu');
  await a.click('#choicelist button >> nth=2'); // quick three
  await a.waitForFunction(() => BL.game.game?.kind === 'bowl');
  await a.waitForTimeout(1200); await shot(a, 'solo');
  // one ball by hand
  for (let i = 0; i < 60 && !(await rolls(a)); i++) { await a.keyboard.press('Space'); await a.waitForTimeout(400); }
  assert.ok(await rolls(a), 'rolled from the keyboard');
  await a.waitForFunction(() => BL.link.world.ph === 1);

  const b = await open();
  await b.waitForFunction(() => /Join the game/.test(document.getElementById('choicelist').textContent));
  await b.waitForTimeout(600); await shot(b, 'join');
  await b.click('#choicelist button >> nth=0');
  for (const p of [a, b]) await p.waitForFunction(() => BL.game.state.league.others.length === 1 && BL.game.state.league.others[0].peer);
  await b.waitForFunction(() => document.querySelectorAll('#panel .blsheet tr').length === 3);
  await L(b, () => { window.__saw = false; BL.game.tick(() => { if (BL.game.state.league.others[0]?.run.st.phase === 'roll') window.__saw = true; }); });
  await auto(a); await b.waitForFunction(() => window.__saw); await auto(a, false);
  await b.waitForTimeout(500); await shot(b, 'peer');
  console.log('second player joined mid-game and saw a throw');

  await auto(b); await b.waitForFunction(() => BL.game.state.league.card.all.length >= 1); await auto(b, false);
  await b.waitForFunction(() => !BL.game.state.league.rolling);
  const had = await rolls(b);
  await b.keyboard.press('Escape'); await b.waitForFunction(() => BL.screen === 'paused');
  await a.waitForFunction(() => !BL.game.state.league.others.some(o => o.peer));
  await b.click('#resume');
  await a.waitForFunction(n => BL.game.state.league.others.some(o => o.peer && o.peer.rolls.length >= n), had);
  console.log('pause and rejoin kept the card');

  await auto(a); await auto(b);
  await a.waitForTimeout(3000); await shot(a, 'play');
  for (const p of [a, b]) await p.waitForFunction(() => BL.game.state.league.phase === 'final', null, { timeout: 180000 });
  const ra = await L(a, () => BL.game.state.league.result), rb = await L(b, () => BL.game.state.league.result);
  assert.equal(ra.rows.length, 2); assert.equal(ra.rows.find(r => r[0] !== 'You')[1], rb.score); assert.equal(rb.rows.find(r => r[0] !== 'You')[1], ra.score);
  await a.waitForSelector('#choicelist button'); await a.waitForTimeout(800); await shot(a, 'final');
  console.log('both finished with matching standings', JSON.stringify(ra.rows));

  await auto(a, false); await auto(b, false);
  await b.context().close();
  await a.click('#choicelist button >> nth=0');
  await a.waitForFunction(() => BL.game.ask && BL.game.ask.list.length === 3);
  await a.waitForTimeout(500); await a.click('#choicelist button >> nth=2');
  await a.waitForFunction(() => BL.game.state.league.others.filter(o => o.ai).length === 3);
  console.log('another game against the regulars after the other player left');
  assert.deepEqual(errors, []);
  console.log('league live OK');
} catch (e) { console.error(e, errors); process.exitCode = 1; }
await browser.close();
