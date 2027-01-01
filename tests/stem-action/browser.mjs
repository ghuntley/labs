// Real keyboard, mouse and multi-touch input, the code editor, two live
// profiles, the leaderboard, offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.STEM_URL ?? 'http://localhost:8766/games/stem-action/';
const shots = process.env.STEM_SHOTS;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

async function open(opts = desk, { offline = false, query = '?debug&q=min' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(40000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await p.waitForFunction(() => window.ER); }
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg) => p.waitForFunction(fn, arg);
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const snap = async (p, n) => { if (shots) await p.screenshot({ path: `${shots}/${n}.png` }); };
const hudv = (p, k) => ev(p, k => document.getElementById('hud').dataset[k], k);
// Put one known core in front of the rover on a quiet field.
const stage1 = (p, spec = {}) => ev(p, async spec => {
  const W = await import('./js/world.js'), g = ER.game, w = g.w;
  g.opts.god = true; g.opts.autoZap = false;
  if (w.phase !== W.PH.FIGHT) { w.phaseT = 0; }
  await new Promise(r => { const f = () => (w.phase === W.PH.FIGHT ? r() : setTimeout(f, 30)); f(); });
  w.hold = true; w.foes = []; w.queueF = []; w.queueC = []; w.shots = []; w.zones = [];
  Object.assign(g.p, { x: 0, z: 3, vx: 0, vz: 0 });
  const f = W.spawnCore(w, { topic: 'add10', shell: spec.shell }, [4, 1]); f.stT = 0;
  if (spec.multi) f.core = { k: 0, v: 16, v0: 16, o: [-10, -6, -3], p: 2, p0: 2, par: 2, t: 3 };
  g.setLock(f.id, true); window.coreId = f.id;
  return f.core.o.indexOf(f.core.v);
}, spec);
const winNow = p => ev(p, () => { const w = ER.game.w; w.hold = false; w.foes = []; w.queueF = []; w.queueC = []; w.wave = 2; });

try {
  // ------------------------------------------------------------ desktop
  const a = await open();
  assert.equal(await ev(a, () => !!ER.sound.ctx), false, 'no audio before a gesture');
  await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close');
  await a.click('#mapbtn'); assert.ok(await a.isDisabled('#map button[data-stage="1"]')); await snap(a, 'map');
  await a.check('#freeplay'); assert.ok(await a.isEnabled('#map button[data-stage="11"]')); await a.uncheck('#freeplay'); await a.click('#dlg-map [data-close]');
  await a.click('#bookbtn'); assert.equal(await a.locator('#book section').count(), 4); await a.keyboard.press('Escape');
  await a.click('#setbtn'); await a.fill('#o-shake', '0'); await a.click('#k-dash'); await a.keyboard.press('KeyG');
  assert.equal(await a.textContent('#k-dash'), 'G'); await snap(a, 'settings'); await a.click('#dlg-set [data-close]');

  await a.click('#play'); await screen(a, 'brief'); assert.equal(await a.locator('#br-cards .card').count(), 3);
  await a.click('#br-go'); await screen(a, 'play');
  await wait(a, () => ER.sound.ctx?.state === 'running');
  assert.equal(await ev(a, () => ER.view.settings.shake), 0);
  await a.keyboard.down('KeyD'); await wait(a, () => ER.game.p.x > 2); await a.keyboard.up('KeyD');
  await a.keyboard.down('ArrowLeft'); await wait(a, () => ER.game.p.x < 0); await a.keyboard.up('ArrowLeft');
  await a.keyboard.press('KeyG'); await wait(a, () => ER.game.stats.dashes === 1);
  await a.keyboard.press('KeyE'); await wait(a, () => ER.game.stats.surges === 1);

  // wrong then right answer, by keyboard and by mouse
  let i = await stage1(a);
  await wait(a, () => ER.game.target && document.getElementById('hud').dataset.lock === '1');
  await a.keyboard.press(`Digit${((i + 1) % 3) + 1}`);
  await wait(a, () => ER.game.stats.misses === 1); assert.match(await a.textContent('#feed'), /too (small|big)/);
  await wait(a, () => ER.game.cd.miss === 0);
  await a.click(`.round[data-r="${i}"]`); await wait(a, () => ER.game.stats.solves === 1);
  await wait(a, () => +document.getElementById('hud').dataset.score >= 150);
  // a shelled two-step core
  await stage1(a, { shell: 'N', multi: true });
  await wait(a, () => /South/.test(document.getElementById('rule').textContent));
  await wait(a, () => ER.game.cd.surge === 0); await a.keyboard.press('KeyQ');
  await wait(a, () => ER.game.target && !ER.game.target.shell);
  await a.keyboard.press('Digit1'); await wait(a, () => ER.game.target?.core.v === 6);
  await wait(a, () => ER.game.cd.round === 0); await a.keyboard.press('Digit2'); await wait(a, () => ER.game.stats.solves === 2);

  // code editor: blocks, text, errors, undo
  await a.keyboard.press('KeyC'); await screen(a, 'code');
  const frozen = await ev(a, () => ER.game.time); await a.waitForTimeout(300); assert.equal(await ev(a, () => ER.game.time), frozen);
  await a.click('#ed-clear'); await a.click('.blk[data-blk*="repeat"]'); await a.click('.blk[data-blk*="laser"]'); await a.click('.blk[data-blk*="turn"]');
  await a.locator('#ed-blocks .row').first().locator('.st').nth(1).click();
  assert.equal(await a.textContent('#ed-count'), '3/8 lines');
  await a.click('#ed-tab-text'); assert.equal(await a.inputValue('#ed-text'), 'repeat 4:\n    laser()\n    turn(90)');
  await a.fill('#ed-text', 'repeat 4:\n    boom()'); assert.ok(await a.isDisabled('#ed-run')); assert.match(await a.textContent('#ed-msg'), /Line 2/);
  await a.click('#ed-tab-blocks'); assert.equal(await a.getAttribute('#dlg-code', 'data-mode'), 'text');
  await a.fill('#ed-text', 'repeat 4:'); await a.press('#ed-text', 'End'); await a.keyboard.press('Enter'); await a.keyboard.type('zap()');
  assert.equal(await a.inputValue('#ed-text'), 'repeat 4:\n    zap()');
  await a.click('#ed-run'); await screen(a, 'play');
  assert.equal(await ev(a, () => ER.game.drone.src), 'repeat 4:\n    zap()');
  await wait(a, () => ER.run.goal);

  await a.keyboard.press('Escape'); await screen(a, 'paused'); await a.keyboard.press('Escape'); await screen(a, 'play');
  await a.keyboard.press('KeyM'); assert.equal(await ev(a, () => ER.sound.muted), true); await a.keyboard.press('KeyM');

  // upgrade pick between waves
  await ev(a, () => { ER.game.w.hold = false; });
  await a.waitForSelector('#perkrow button'); await snap(a, 'perks');
  // restarting mid-choice must bring the controls back
  await a.keyboard.press('Escape'); await a.click('#restart'); await screen(a, 'play');
  assert.equal(await ev(a, () => getComputedStyle(document.getElementById('powers')).visibility), 'visible');
  i = await stage1(a); await wait(a, () => ER.game.target && document.getElementById('hud').dataset.lock === '1');
  await a.keyboard.press(`Digit${i + 1}`); await wait(a, () => ER.game.stats.solves === 1 && ER.run.goal);
  await ev(a, () => { ER.game.w.hold = false; }); await a.waitForSelector('#perkrow button');
  await a.waitForTimeout(500); await a.click('#perkrow button >> nth=1'); await wait(a, () => ER.game.perks.length === 1);
  await wait(a, () => ER.game.w.wave === 1 && ER.game.w.phase === 1);
  await winNow(a); await screen(a, 'results');
  assert.equal(await a.getAttribute('#results', 'data-stars'), '3');
  await a.waitForTimeout(1500); await snap(a, 'results');
  await a.click('#labs-results'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close');
  await a.click('#next'); await screen(a, 'brief'); assert.match(await a.textContent('#br-title'), /Iron Orchard/);
  await a.click('#br-go'); await screen(a, 'play');
  await ev(a, () => { const g = ER.game; g.p.iframes = 0; g.p.hp = 5; g.hurt(20, 'Hit by a plasma bolt', 0, 0); });
  await screen(a, 'results'); assert.match(await a.textContent('#rkicker'), /plasma bolt/); assert.ok(await a.isHidden('#next'));
  await snap(a, 'lost');
  await a.click('#again'); await screen(a, 'play'); assert.equal(await hudv(a, 'hp'), '100');
  await a.click('#btn-pause'); await a.click('#quit'); await screen(a, 'title');
  await a.reload(); await screen(a, 'title'); await wait(a, () => window.ER);
  assert.match(await a.textContent('#record'), /★ 3\/36/); assert.match(await a.textContent('#playsub'), /1-2/);
  await a.click('#garagebtn'); await a.click('#paints button >> nth=1'); assert.equal(await ev(a, () => ER.prefs.paint), 1);
  await a.context().close();
  console.log('desktop: menus, remap, movement, answers, shells, editor, perks, results, leaderboard, persistence OK');

  // ------------------------------------------------------------ touch, offline
  const m = await open(phone, { offline: true });
  const cdp = await m.context().newCDPSession(m);
  const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
  const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, `${sel} is ${b.width}x${b.height}`); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
  await m.tap('#helpbtn'); await m.waitForSelector('#dlg-help[open]'); await m.waitForTimeout(300);
  await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 25) await touch('touchMove', [195, y]); await touch('touchEnd');
  await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
  await m.tap('#dlg-help [data-close]');
  await m.tap('#play'); await screen(m, 'brief'); await m.tap('#br-go'); await screen(m, 'play');
  await ev(m, () => { ER.game.opts.god = true; });
  assert.ok(await m.isVisible('#touch'));
  const dash = await mid('#pwdash', 1), pw = await mid('#pw2', 2);
  await touch('touchStart', [90, 560]); await touch('touchMove', [120, 560]); await touch('touchMove', [150, 560]);
  await wait(m, () => ER.game.p.x > 1.5);
  await touch('touchStart', [150, 560], dash); await wait(m, () => ER.game.stats.dashes === 1);
  await touch('touchStart', [150, 560], dash, pw); await wait(m, () => ER.game.stats.surges === 1 && ER.game.mode === 2);
  await touch('touchMove', [30, 560], dash, pw); await touch('touchMove', [20, 560], dash, pw);
  await wait(m, () => ER.game.p.vx < -3);
  await touch('touchEnd'); await wait(m, () => ER.input.touch.id === null && ER.game.input.mx === 0);
  await touch('touchStart', [90, 560]); await touch('touchMove', [130, 540]); await touch('touchCancel');
  await wait(m, () => ER.input.touch.id === null);
  assert.equal(await ev(m, () => visualViewport.scale), 1);
  i = await stage1(m); await wait(m, () => document.getElementById('hud').dataset.lock === '1'); await m.waitForTimeout(300);
  await mid(`.round[data-r="${i}"]`); await m.tap(`.round[data-r="${i}"]`); await wait(m, () => ER.game.stats.solves === 1);
  // editor by touch, including text entry
  await m.tap('#btn-code'); await screen(m, 'code');
  await m.tap('#ed-templates .chip >> nth=1'); await m.tap('#ed-tab-text'); await m.tap('#ed-text');
  await m.keyboard.press('Control+End'); await m.keyboard.type('\nzap()');
  assert.match(await m.inputValue('#ed-text'), /zap\(\)$/);
  await m.tap('#ed-run'); await screen(m, 'play');
  await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => ER.view.w === 844);
  await stage1(m); await wait(m, () => document.getElementById('hud').dataset.lock === '1'); await m.waitForTimeout(400);
  for (const id of ['#pw1', '#pw2', '#pwdash', '#btn-pause', '#btn-code', '.round[data-r="0"]', '.round[data-r="2"]']) {
    const [x, y] = await mid(id); assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
  }
  await m.tap('#btn-pause svg'); await screen(m, 'paused'); await m.tap('#quit'); await screen(m, 'title');
  await m.tap('#squadbtn'); await screen(m, 'play');
  await m.waitForSelector('#net:text("OFFLINE")'); assert.equal(await hudv(m, 'squad'), '2');
  await m.context().close();
  console.log('touch: scrolling, stick + two buttons, cancel, answers, editor typing, landscape, offline squad OK');

  // ------------------------------------------------------------ two live profiles
  const p1 = await open(desk, { query: '?debug&q=min&auto' }), p2 = await open(phone);
  await p1.click('#squadbtn'); await wait(p1, () => document.getElementById('hud').dataset.online === '1');
  await p2.tap('#squadbtn');
  for (const p of [p1, p2]) await p.waitForSelector('#net:text("LIVE · 2 CADETS")');
  await wait(p2, () => ER.view.peers.size === 1 && ER.game.w.players.size === 2);
  const id1 = await ev(p1, () => ER.game.host.me);
  const x0 = await ev(p2, id => ER.game.w.players.get(id).x, id1);
  await wait(p2, ([id, x0]) => Math.abs(ER.game.w.players.get(id).x - x0) > 1, [id1, x0]);
  await wait(p2, id => ER.game.w.players.get(id).solves > 0, id1);
  await ev(p2, () => { ER.game.opts.god = true; });
  // p2 answers a shared core itself
  await wait(p2, () => { const g = ER.game; if (g.stats.solves) return true; const k = g.hint(); if (k >= 0 && !g.inFlight.size) g.pressFire(k); return false; });
  await wait(p1, () => [...ER.game.w.players.values()].every(q => q.solves > 0));
  await snap(p2, 'squad');
  // p2 goes down and p1's autopilot comes to revive
  await wait(p2, () => ER.game.w.phase === 1);
  await ev(p2, () => { const g = ER.game; g.opts.god = false; g.p.iframes = 0; g.p.shield = 0; g.p.hp = 3; g.p.sinceDash = 9; g.p.dashT = 0; g.hurt(30, 'test', 0, 0); g.opts.god = true; window.revived = 0; const o = g.onEvent.bind(g); g.onEvent = e => { if (e.type === 'revive') window.revived = 1; o(e); }; });
  await wait(p2, () => window.revived === 1 && !ER.game.p.down);
  // pausing frees the seat, resuming rejoins
  await p2.tap('#btn-pause'); await screen(p2, 'paused');
  await p1.waitForSelector('#net:text("LIVE · OPEN SQUAD")');
  await p2.tap('#resume'); await p1.waitForSelector('#net:text("LIVE · 2 CADETS")');
  await p1.keyboard.press('Escape'); await p1.click('#restart'); await screen(p1, 'results');
  assert.ok(+(await p1.getAttribute('#results', 'data-score')) > 0);
  await p1.context().close(); await p2.context().close();
  console.log('squad: join, shared arena, movement, answers from both, revive, pause and rejoin, results OK');

  // ------------------------------------------------------------ capture
  const f = await open({ viewport: { width: 640, height: 360 } }, { query: '?trailer=1&q=min' });
  const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
  await f.reload(); await wait(f, () => window.__TRAILER__);
  const shoot = () => f.evaluate(() => { const A = window.__TRAILER__; A.setup({ stage: 1, seed: 4, skip: 5, mates: 2 }); for (let i = 0; i < 20; i++) A.step(1 / 20); return { s: A.state(), e: A.events().map(e => e.type) }; });
  const one = await shoot(), two = await shoot();
  assert.ok(Math.abs(one.s.t - 1) < 1e-3); assert.deepEqual(one, two); assert.deepEqual(net, []);
  console.log('capture: deterministic and offline OK');
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
