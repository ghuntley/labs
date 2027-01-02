// Plays the game in WebKit as an iPhone and an iPad: menus, voices, touch
// controls, every kind of praxis, rotation, saving and the live arena.
// Needs serve-realtime and playwright-core with its WebKit on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { inspectLayout } from './layout.mjs';
import { probeRender } from './probe.mjs';
const { webkit, devices } = createRequire(import.meta.url)('playwright-core');
const url = process.env.ANATHEM_URL ?? 'http://localhost:8766/games/anathem/';
const browser = await webkit.launch();
const errors = [];
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const phase = (p, ph) => p.waitForSelector(`#hud[data-ph=${ph}]`, { state: 'attached' });
const skipTo = async (p, ph) => { await ev(p, ph => { const g = AN.game; for (let i = 0; i < 60 * 400 && g.ph !== ph; i++) { const inp = g.auto(1 / 60); if (g.ph === ph) break; g.update(1 / 60, inp); } }, ph); await phase(p, ph); await wait(p, () => AN.game.phT > 0.3); };
const goto = async (p, id) => { await ev(p, id => { AN.play(id, true); }, id); await wait(p, id => AN.screen === 'play' && AN.game?.id === id && AN.game.t > 0.3, id); };
const tidy = async (p, what) => { await p.waitForTimeout(450); assert.deepEqual(await ev(p, inspectLayout), { middle: [], outside: [], covered: [], clash: [] }, what); };
// A finger, as the pointer events Safari sends.
const finger = (p, type, x, y, id = 7) => ev(p, ([type, x, y, id]) => {
  window.held ||= {}; const t = type === 'pointerdown' ? (window.held[id] = document.elementFromPoint(x, y)) : window.held[id];
  t.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: id, pointerType: 'touch', isPrimary: id === 7, clientX: x, clientY: y }));
}, [type, x, y, id]);
const mid = async (p, sel) => { const b = await p.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const on = async (p, x, y) => { const b = await p.locator('canvas.pc').boundingBox(); return [b.x + x * b.width, b.y + y * b.height]; };

async function open(name, query = '?debug&q=min', setup) {
  const ctx = await browser.newContext({ ...devices[name], deviceScaleFactor: 1 }), p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket|Load failed|cancelled/i.test(m.text())) errors.push(m.text()); });
  await setup?.(p);
  await p.goto(url + query); await screen(p, 'title'); await wait(p, () => window.AN);
  assert.equal(await ev(p, () => AN.input.device), 'touch'); assert.ok(await ev(p, () => AN.view.R.handheld));
  return p;
}

try {
  const p = await open('iPhone 13', '?debug', p => p.addInitScript(() => { if (!localStorage.getItem('anathem.prefs-v1')) localStorage.setItem('anathem.prefs-v1', JSON.stringify({ quality: 'low' })); }));
  assert.ok(await ev(p, () => !!AN.view.R.post), 'the full lighting path runs');
  await p.tap('#chapters'); await p.waitForSelector('#dlg-chapters[open]');
  assert.ok(await ev(p, () => { const c = document.getElementById('chlist'); c.scrollTop = 200; return c.scrollTop > 100; })); await p.tap('#dlg-chapters [data-close]');
  await p.tap('#codex'); await p.tap('[data-tab=dict]'); await p.tap('#codexbody input'); await p.keyboard.type('vlor');
  await wait(p, () => /martial/.test(document.querySelector('#codexbody dl').textContent)); await p.tap('#dlg-codex [data-close]');
  await p.tap('#settings'); await p.tap('#o-online'); await p.selectOption('#o-quality', 'min'); await wait(p, () => AN.view.R.level === 'min' && !document.body.dataset.loading); await p.tap('#dlg-settings [data-close]');

  await p.tap('#play'); await screen(p, 'play');
  await wait(p, () => AN.sound.ctx?.state === 'running' && AN.voice.speaker && AN.voice.progress > 0.05);
  await tidy(p, 'opening card');
  await p.tap('#next'); await phase(p, 'study'); await p.waitForSelector('#subs:not([hidden])'); await tidy(p, 'subtitles');
  await ev(p, () => { AN.game.rival.wait = 1e9; AN.game.ins = 3; });
  await finger(p, 'pointerdown', 90, 560); await finger(p, 'pointermove', 90, 520); await wait(p, () => AN.game.p.speed > 2);
  const st = await mid(p, '#stick'); assert.ok(Math.hypot(st[0] - 90, st[1] - 560) < 3, 'the stick sits under the thumb');
  const dash = await mid(p, '[data-act=dash]'); await finger(p, 'pointerdown', ...dash, 8); await wait(p, () => AN.game.p.dashCd > 0 && AN.input.touch.y > 0.3); await finger(p, 'pointerup', ...dash, 8);
  const yaw = await ev(p, () => AN.view.yaw);
  await finger(p, 'pointerdown', 300, 330, 9); for (let i = 1; i < 6; i++) await finger(p, 'pointermove', 300 - i * 12, 330, 9);
  await wait(p, y => Math.abs(AN.view.yaw - y) > 0.15, yaw); await finger(p, 'pointerup', 240, 330, 9); await finger(p, 'pointerup', 90, 520);
  await p.tap('#pw0'); await wait(p, () => AN.game.focus > 0);
  await ev(p, () => { const g = AN.game, s = g.src.find(s => s.open && !s.read); const q = g.L.nav.snap(s.x + 1.4, s.z + 0.4); g.p.x = q.x; g.p.z = q.z; });
  await p.waitForSelector('#t-act.ready'); await p.tap('#t-act'); await p.waitForSelector('#reader:not([hidden])'); await tidy(p, 'reader');
  await p.waitForTimeout(400); await p.tap('#rnext'); await p.waitForSelector('#reader', { state: 'hidden' });

  // saved, and offered again after a reload
  await p.waitForTimeout(600); await p.reload(); await screen(p, 'title'); await wait(p, () => window.AN && AN.progress.data.c.length > 0);
  await p.tap('#play'); await phase(p, 'study'); assert.equal(await ev(p, () => AN.game.readN), 1);

  await p.setViewportSize({ width: 750, height: 342 }); await wait(p, () => document.body.dataset.lay === 'short'); await tidy(p, 'sideways');
  await skipTo(p, 'brief'); await tidy(p, 'briefing sideways'); await p.tap('#next'); await phase(p, 'praxis'); await tidy(p, 'rhythm sideways');
  const lane = await ev(p, () => { const P = AN.game.P; P.t = P.notes[0].t - 0.05; P.win = 30; P.notes.forEach((n, i) => { if (i) n.t += 100; }); return P.notes[0].lane; });
  await p.touchscreen.tap(...await on(p, lane ? 0.75 : 0.25, 0.5)); await wait(p, () => ['good', 'perfect'].includes(AN.game.P.notes[0].res));
  await skipTo(p, 'dialog'); await tidy(p, 'question sideways');
  await p.locator('#qopts button').nth(await ev(p, () => AN.game.D.ok)).tap(); await p.waitForSelector('#qopts .ok'); await p.tap('#qnext');
  await p.setViewportSize({ width: 390, height: 664 }); await wait(p, () => document.body.dataset.lay === 'tall');
  await skipTo(p, 'done'); await tidy(p, 'result'); await p.tap('#dnext'); await wait(p, () => AN.screen === 'play' && AN.game?.id === 1);
  await ev(p, () => { AN.prefs.voice = 0; AN.view.noDraw = true; });

  const praxis = async id => { await goto(p, id); await skipTo(p, 'praxis'); await tidy(p, 'praxis ' + id); };
  const tap = async (x, y) => p.touchscreen.tap(...await on(p, x, y));
  await praxis(3); await p.locator('.bins button').nth(await ev(p, () => AN.game.P.items[0][1])).tap(); await wait(p, () => AN.game.P.right === 1);
  await praxis(10); await ev(p, () => { AN.game.P.grace = 0; }); await wait(p, () => AN.game.P.t > 1.2);
  let at = await on(p, ...await ev(p, () => [AN.game.P.tx, AN.game.P.ty])); await finger(p, 'pointerdown', ...at);
  for (let i = 0; i < 6; i++) { at = await on(p, ...await ev(p, () => [AN.game.P.tx, AN.game.P.ty])); await finger(p, 'pointermove', ...at); await p.waitForTimeout(80); }
  await wait(p, () => AN.game.P.acc > 0); await finger(p, 'pointerup', ...at);
  await praxis(24); await wait(p, () => AN.game.P.spark); await ev(p, () => { AN.game.P.life = 30; }); await tap(...await ev(p, () => [AN.game.P.spark.x, AN.game.P.spark.y])); await wait(p, () => AN.game.P.hits === 1);
  await praxis(11); { const a0 = await ev(p, () => AN.game.P.rings[2].a); await finger(p, 'pointerdown', ...await on(p, 0.5 + 280 / 640, 0.5)); at = await on(p, 0.9, 0.65); await finger(p, 'pointermove', ...at); await finger(p, 'pointerup', ...at); assert.notEqual(await ev(p, () => AN.game.P.rings[2].a), a0); }
  await praxis(12); for (const c of await ev(p, () => AN.game.P.solve().map(c => AN.hud.board.cpos(c).map(v => v / 640)))) await tap(...c); await wait(p, () => AN.game.P.gap > 0 || AN.game.P.k > 0);
  await praxis(14); await wait(p, () => AN.game.P.st === 'recite'); await p.locator('.mem button').nth(await ev(p, () => AN.game.P.seq[0])).tap(); await wait(p, () => AN.game.P.i === 1);
  await praxis(17); await tap(...await ev(p, () => { const R = AN.game.P.goal(); return [0.1 + R.ecc, 0.9 - R.inc / 120 * 0.8]; })); await wait(p, () => AN.game.P.gap > 0 || AN.game.P.k > 0);
  await praxis(30); for (const i of [0, 1]) await tap(...await ev(p, i => AN.hud.board.gpos(i).map(v => v / 640), i)); await wait(p, () => AN.game.P.edges.length === 1);
  await praxis(38); { const pts = await ev(p, () => { const P = AN.game.P; return P.sol.slice(0, 4).map(c => [0.1 + (c % P.size + 0.5) / P.size * 0.8, 0.1 + (((c / P.size) | 0) + 0.5) / P.size * 0.8]); });
    await finger(p, 'pointerdown', ...await on(p, ...pts[0])); for (const c of pts.slice(1)) { at = await on(p, ...c); await finger(p, 'pointermove', ...at); } await finger(p, 'pointerup', ...at); await wait(p, () => AN.game.P.path.length === 4); }
  await praxis(23); await wait(p, () => AN.game.P.st === 'wind'); const side = await ev(p, () => { AN.game.P.win = 5; return AN.game.P.side; }); await p.tap(`#vlor [data-side="${side}"]`); await wait(p, () => AN.game.P.pts > 0);
  await praxis(15); at = await mid(p, '#t-sneak'); await p.tap('#t-sneak'); await wait(p, () => AN.game.P.sneaking); await p.tap('#t-sneak'); await wait(p, () => !AN.game.P.sneaking);
  await goto(p, 33); await skipTo(p, 'choose'); await tidy(p, 'choice'); await p.tap('#pick-incanter'); await phase(p, 'dialog'); await tidy(p, 'powers in dialog');
  await p.tap('#pause'); await p.tap('#quit'); await screen(p, 'title');
  await p.context().close();
  console.log('webkit iPhone: menus, text entry, voices, touch controls, saving, rotation, every praxis OK');

  // An iPad, and a Safari too old for DecompressionStream.
  const t = await open('iPad (gen 7) landscape', '?debug&q=min', p => p.addInitScript(() => { delete window.DecompressionStream; window.DecompressionStream = undefined; }));
  await t.tap('#labs-open'); await t.waitForSelector('#labs-feed:text("Live")'); await t.tap('#labs-close');
  await t.tap('#arena'); await t.tap('#side-rhetor'); await wait(t, () => AN.game?.net && AN.game.me);
  await wait(t, () => AN.game.v.ph === 1, null, 150000); await tidy(t, 'arena on a tablet');
  const c = await ev(t, () => { const g = AN.game, i = g.v.cards.findIndex((c, i) => g.open(i)), s = g.station(i); g.p.x = s.x + 1; g.p.z = s.z; return i; });
  await wait(t, c => AN.game.near === c, c); await t.tap('#t-act'); await wait(t, c => AN.game.me.read >> c & 1, c);
  await t.context().close();
  console.log('webkit iPad: fallback decoding, leaderboard, live arena OK');

  // Recent iPhones start on Medium.
  await probeRender(browser, url, 'medium', [['library', 'day'], ['cloister', 'dusk']], errors);
  console.log('webkit: relief and post-processing on medium OK');
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
