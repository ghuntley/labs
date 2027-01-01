// Real touch, keyboard, saving, two independent profiles, score publication,
// offline play and deterministic capture. Run against an empty serve-realtime.
// HELL_URL overrides the address; HELL_LIVE_ONLY=1 skips posting a score.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.HELL_URL ?? 'http://localhost:8766/games/enterprise-hell/';
const liveOnly = !!process.env.HELL_LIVE_ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const desk = { viewport: { width: 1280, height: 720 } };

async function open(opts, { offline = false, query = '?seed=11' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => {
    window.sounds = 0; const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer?.length > 1) window.sounds++; return start.apply(this, a); };
  });
  if (offline) await p.route('**/sdk/labs.js', r => r.abort());
  await p.goto(url + query);
  await p.waitForSelector('body[data-screen=title]', { state: 'attached' });
  if (!offline) await p.waitForSelector('#labs-open');
  return p;
}
const ds = p => p.evaluate(() => ({ ...document.body.dataset }));
const until = (p, m, timeout) => p.waitForFunction(m => Object.entries(m).every(([k, v]) => document.body.dataset[k] === String(v)), m, { timeout });
const touch = (s, type, pts = []) => s.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
const mid = async (p, sel) => { const b = await p.locator(sel).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
// A calm office with no surprises, so scripted steps are repeatable.
const calm = p => p.evaluate(() => { const w = eh.w; w.s.plan = []; w.s.cal = []; w.noAmbush = true; for (const n of w.s.npcs) { const [f, x] = w.post(n); n.sched = [{ a: 0, b: 999, k: 'desk', f, x }]; w.place(n); } });
const place = (p, f, x) => p.evaluate(([f, x]) => { const w = eh.w; w.auto = w.travel = null; w.s.p.f = f; w.s.p.x = x; w.vx = 0; w.cool = 0; eh.view.snap = true; }, [f, x]);

try {
  // ---------- phone, offline, real touch ----------
  const m = await open(phone, { offline: true });
  const cdp = await m.context().newCDPSession(m);
  const tapAt = async (sel, ms = 60) => { const [x, y] = await mid(m, sel); await touch(cdp, 'touchStart', [[x, y, 9]]); await m.waitForTimeout(ms); await touch(cdp, 'touchEnd'); };
  await m.tap('#howBtn'); await until(m, { panel: 'help' });
  await m.waitForFunction(() => window.sounds > 0);
  await m.waitForTimeout(300);
  const [sx, sy] = await mid(m, '#sheetBody');
  await touch(cdp, 'touchStart', [[sx, sy + 150]]);
  for (let i = 1; i <= 15; i++) await touch(cdp, 'touchMove', [[sx, sy + 150 - i * 20]]);
  await touch(cdp, 'touchEnd');
  await m.waitForFunction(() => document.querySelector('#sheetBody').scrollTop > 50);
  await m.tap('#sheetClose'); await until(m, { panel: '' });

  await m.tap('#play'); await until(m, { screen: 'setup' });
  await m.tap('[data-start="1"]'); await m.locator('[data-dept="4"]').scrollIntoViewIfNeeded(); await m.tap('[data-dept="4"]');
  assert.match(await m.textContent('#summary'), /Account Rep/);
  await m.tap('#begin'); await until(m, { screen: 'intro' }); await m.tap('#clockIn'); await until(m, { screen: 'play', net: 'offline', peers: 3 });
  await calm(m); await place(m, 2, 500);
  const right = await mid(m, '[data-t=right]'), left = await mid(m, '[data-t=left]'), rush = await mid(m, '[data-t=dash]');
  // walk with one thumb and power walk with the other
  await touch(cdp, 'touchStart', [[...right, 1]]); await m.waitForTimeout(200);
  await touch(cdp, 'touchStart', [[...right, 1], [...rush, 2]]);
  await m.waitForFunction(() => eh.w.input.x === 1 && eh.w.dashCd > 0 && eh.w.s.p.x > 560);
  await touch(cdp, 'touchMove', [[...left, 1], [...rush, 2]]);
  await m.waitForFunction(() => eh.w.input.x === -1);
  await touch(cdp, 'touchCancel'); await m.waitForFunction(() => eh.w.input.x === 0);
  assert.equal(await m.evaluate(() => visualViewport.scale), 1);
  // stairs by touch
  await place(m, 2, 95); await tapAt('[data-t=up]'); await until(m, { floor: 3 });
  await m.waitForFunction(() => !eh.w.travel);
  // tap the goal to walk to the desk and read the wiki
  await m.tap('#goal'); await until(m, { dialog: 'wiki', floor: 5 });
  await m.tap('#dlg .opt'); await until(m, { dialog: '' });
  await until(m, { dialog: 'talk' });
  await m.tap('#dlg .opt.hot'); await until(m, { dialog: 'silo' });
  await m.locator('#dlg .opt', { hasText: 'Call in a Favor' }).tap(); await until(m, { dialog: '' });
  // desk work with real taps on the timing bar
  await m.evaluate(() => { const d = eh.w.desk; eh.w.s.p.f = d.f; eh.w.s.p.x = d.x; });
  await m.waitForTimeout(100); await tapAt('[data-t=act]'); await until(m, { mode: 'work' });
  await m.waitForSelector('.sweep');
  await m.evaluate(() => { eh.w.zoneLock = setInterval(() => { if (eh.w.work) eh.w.work.zone = eh.w.work.cur; }, 5); });
  await tapAt('.sweep'); await m.waitForFunction(() => !eh.w.work || eh.w.work.combo > 0);
  await m.evaluate(() => { clearInterval(eh.w.zoneLock); const t = eh.w.s.tasks[0]; eh.w.addWork(t, 1e4); });
  await until(m, { mode: 'walk' });
  await m.tap('#goal'); await until(m, { dialog: 'talk' }); await m.tap('#dlg .opt.hot'); await until(m, { shipped: 1 });
  // planners
  await m.tap('[data-panel=people]'); await until(m, { panel: 'people' }); await m.tap('.prow'); await m.waitForSelector('.pdet');
  await m.tap('[data-tab=time]'); await until(m, { panel: 'time' }); assert.equal(await m.locator('.miles li').count(), 10);
  await m.tap('#sheetClose');
  // the career survives a reload
  await m.evaluate(() => eh.w.endDay()); await until(m, { screen: 'night' });
  await m.reload(); await until(m, { screen: 'title' }); await m.tap('#continue'); await until(m, { screen: 'night', shipped: 1 });
  await m.tap('#nextDay'); await until(m, { screen: 'play', day: 2 });
  await m.setViewportSize({ width: 844, height: 390 }); await m.waitForTimeout(300);
  await calm(m); await tapAt('[data-t=right]', 200);
  await m.tap('#pauseBtn'); await until(m, { screen: 'paused' }); await m.tap('#quit'); await until(m, { screen: 'title' });
  await m.context().close();
  console.log('Phone offline: audio, scrolling, setup, two-thumb touch, cancel, stairs, a full project, planners, resume OK');

  // ---------- desktop keyboard, settings, leaderboard ----------
  const a = await open(desk), b = await open(phone, { query: '?seed=12' });
  if (!liveOnly) { await a.click('#labs-open'); await a.check('#labs-publish'); await a.waitForTimeout(500); await a.click('#labs-close'); }
  await a.click('#setBtn'); await a.click('[data-bind=go]'); await a.keyboard.press('KeyH');
  assert.equal(await a.evaluate(() => eh.prefs.keys.go), 'KeyH'); await a.click('#resetKeys');
  await a.fill('[data-set=shake]', '0'); assert.equal(await a.evaluate(() => eh.view.opts.shake), 0);
  await a.click('#sheetClose');
  await a.click('#play'); await a.click('#begin'); await until(a, { screen: 'intro' }); await a.keyboard.press('Enter'); await until(a, { screen: 'play' });
  await calm(a); await place(a, 2, 700);
  await a.keyboard.down('KeyD'); await a.waitForTimeout(200); await a.keyboard.down('KeyA');
  await a.waitForFunction(() => eh.w.input.x === -1);
  await a.keyboard.up('KeyA'); await a.waitForFunction(() => eh.w.input.x === 1); await a.keyboard.up('KeyD');
  // click to walk
  await place(a, 2, 700); await a.waitForTimeout(200);
  const [cx, cy] = await a.evaluate(() => eh.view.toScreen(1000, (6 - 2) * 270 + 200));
  await a.mouse.click(cx, cy); await a.waitForFunction(() => Math.abs(eh.w.s.p.x - 1000) < 30);
  // a meeting, played by keyboard
  await a.evaluate(() => { const w = eh.w, o = w.boss(); w.s.cal = [{ id: 9999, a: Math.ceil(w.s.t) + 1, b: w.s.t + 60, att: 0, state: 'due', title: 'Sync', f: 2, org: o.id, who: [o.id], kind: 'sync' }]; });
  await a.keyboard.press('KeyG'); await until(a, { mode: 'meet' });
  await a.keyboard.press('Digit3'); assert.equal(await a.evaluate(() => eh.w.meet.stance), 'network');
  await a.waitForFunction(() => eh.w.meet?.prompt); await a.keyboard.press('KeyE'); await a.waitForFunction(() => eh.w.s.vis >= 2);
  await a.keyboard.press('Escape'); await until(a, { screen: 'paused' });
  const frozen = await a.evaluate(() => eh.w.s.t); await a.waitForTimeout(300); assert.equal(await a.evaluate(() => eh.w.s.t), frozen);
  await a.keyboard.press('Escape'); await until(a, { screen: 'play' });
  await a.keyboard.press('KeyX'); await until(a, { mode: 'walk' });
  await a.keyboard.press('KeyC'); await until(a, { panel: 'cal' }); await a.keyboard.press('KeyT'); await until(a, { panel: 'time' }); await a.keyboard.press('Escape'); await until(a, { panel: '' });
  // promotion and perk choice
  await a.evaluate(() => { const w = eh.w; w.s.cal = []; w.s.impact = 100; w.s.vis = 100; });
  await a.keyboard.press('KeyG'); await until(a, { dialog: 'talk' });
  await a.locator('#dlg .opt', { hasText: 'Ask for a promotion' }).click(); await until(a, { dialog: 'pitch' });
  await a.keyboard.press('Digit1'); await until(a, { dialog: 'promoted', rank: 1 });
  await a.keyboard.press('Digit2'); await until(a, { dialog: '' }); assert.equal(await a.evaluate(() => eh.w.s.perks.length), 1);

  // ---------- two profiles ----------
  await until(a, { net: 'open' });
  await b.tap('#play'); await b.locator('[data-dept="1"]').scrollIntoViewIfNeeded(); await b.tap('[data-dept="1"]'); await b.tap('#begin'); await b.tap('#clockIn');
  await until(a, { net: 'live', peers: 1 }); await until(b, { net: 'live', peers: 1 });
  await calm(b);
  await place(a, 3, 1200);
  await b.waitForFunction(() => { const p = eh.w.peers[0]; return p && p.f === 3 && Math.abs(p.x - 1200) < 5 && p.rank === 1; });
  // A needs Finance data; B, who works in Finance, unblocks it from the alert
  await a.evaluate(() => { const w = eh.w, n = w.s.tasks[0].needs[0], top = w.s.topics.find(t => t.home === 1); n.topic = top.id; w.learn(n); w.useSilo(1); });
  await until(a, { dialog: 'silo' }); await a.locator('#dlg .opt', { hasText: 'Ping the shared office' }).click();
  await b.tap('[data-do=give]');
  await a.waitForFunction(() => eh.w.s.tasks[0].needs[0].how === 'peer');
  await b.waitForFunction(() => eh.w.s.stats.assists === 1);
  // coffee in person, kudos from the panel
  await place(b, 3, 1260); await a.waitForFunction(() => Math.abs(eh.w.peers[0].x - 1260) < 5);
  await a.evaluate(() => { eh.w.s.p.energy = 20; });
  await b.evaluate(() => { eh.w.s.p.coffees = 1; eh.w.ext.talk(eh.w.peers[0].id); });
  await b.locator('#dlg .opt', { hasText: 'Hand them a coffee' }).tap();
  await a.waitForFunction(() => eh.w.s.p.energy > 50);
  await a.keyboard.press('KeyO'); await until(a, { panel: 'office' }); await a.click('[data-do=kudos]');
  await b.waitForFunction(() => eh.session.crew.row.k === 1);
  assert.equal(await a.locator('.rank li').count(), 2); await a.click('#sheetClose');
  // leaving drops the other back to computer coworkers; rejoining works
  await b.tap('#pauseBtn'); await until(a, { net: 'open', peers: 3 });
  await b.tap('#resume'); await until(b, { net: 'live', peers: 1 }); await until(a, { net: 'live', peers: 1 });
  await b.context().close();
  console.log('Two profiles: shared office, mirrored movement, cross-team unblock, coffee, kudos, leave and rejoin OK');

  await a.evaluate(() => { eh.w.s.score = 4321; eh.w.finish('review'); }); await until(a, { screen: 'over', runs: 1, best: 4321 });
  if (!liveOnly) { await a.click('#labs-results'); await a.waitForSelector('#labs-rows li[data-score="4321"]'); await a.click('#labs-close'); }
  await a.click('#again'); await until(a, { screen: 'setup' }); await a.click('#setupBack'); await until(a, { screen: 'title' });
  assert.ok(await a.locator('#continue').isHidden());
  await a.context().close();
  console.log(`Desktop: rebinding, settings, keyboard, click to walk, meeting, pause, promotion, results${liveOnly ? '' : ' and score publication'} OK`);

  // ---------- capture ----------
  const f = await (await browser.newContext(desk)).newPage(), net = [];
  f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
  f.on('pageerror', e => errors.push(e.message));
  await f.goto(url + '?trailer=1'); await f.waitForFunction(() => !!window.__TRAILER__);
  const take = () => f.evaluate(() => { const t = window.__TRAILER__; t.reset({ seed: 5, day: 2, t: 60, crew: 3, auto: true, at: 5 }); const s = t.step(1 / 60, 120); return [s, t.events().length]; });
  assert.deepEqual(await take(), await take()); assert.deepEqual(net, []);
  console.log('Trailer hook: deterministic and offline OK');
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
