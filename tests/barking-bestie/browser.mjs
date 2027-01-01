// Real touch, keyboard, saving, two independent profiles, score publication,
// offline play and deterministic capture. Run against an empty serve-realtime.
// BESTIE_URL overrides the address; BESTIE_LIVE_ONLY=1 skips posting a score.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.BESTIE_URL ?? 'http://localhost:8766/games/barking-bestie/';
const liveOnly = !!process.env.BESTIE_LIVE_ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const desk = { viewport: { width: 1280, height: 720 } };

async function open(opts, { offline = false, query = '?debug&seed=11' } = {}) {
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
const until = (p, m, timeout) => p.waitForFunction(m => Object.entries(m).every(([k, v]) => document.body.dataset[k] === String(v)), m, { timeout });
const touch = (s, type, pts = []) => s.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
const mid = async (p, sel) => { const b = await p.locator(sel).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const ev = (p, f, arg) => p.evaluate(f, arg);
// Skip ahead: beat bosses up to n and age the life so a re-pup is allowed.
const boost = (p, n) => ev(p, n => { const g = bestie.g; while (g.s.boss < n) g.beatBoss(); g.s.run = 600; g.calc(); bestie.pump(); bestie.refresh(true); }, n);
const strong = p => ev(p, () => { const g = bestie.g; g.s.lv[0] = 400; g.s.lv[1] = 400; g.calc(); });
const tab = async (p, id, how = 'click') => { const t = p.locator(`#tabs [data-tab="${id}"]`); await t.scrollIntoViewIfNeeded(); await t[how](); await until(p, { tab: id }); };

try {
  // ---------- phone, offline, real touch ----------
  const m = await open(phone, { offline: true });
  const cdp = await m.context().newCDPSession(m);
  const tapAt = async (pt, ms = 60) => { await touch(cdp, 'touchStart', [[...pt, 9]]); await m.waitForTimeout(ms); await touch(cdp, 'touchEnd'); };
  const swipe = async (sel, dx, dy) => {
    const [x, y] = await mid(m, sel); await touch(cdp, 'touchStart', [[x - dx / 2, y - dy / 2]]);
    for (let i = 1; i <= 12; i++) await touch(cdp, 'touchMove', [[x - dx / 2 + (dx * i) / 12, y - dy / 2 + (dy * i) / 12]]);
    await touch(cdp, 'touchEnd');
  };
  await m.tap('#howBtn'); await until(m, { modal: 1 }); await m.tap('#mClose'); await until(m, { modal: '' });
  await m.tap('#setBtn'); await until(m, { modal: 1 });
  await m.waitForFunction(() => window.sounds > 0);
  await m.waitForTimeout(300);
  await swipe('#mBody', 0, -300);
  await m.waitForFunction(() => document.querySelector('#mBody').scrollTop > 40);
  await m.tap('#mClose'); await until(m, { modal: '' });

  await m.tap('#newBtn'); await until(m, { screen: 'pick' });
  await m.tap('[data-breed="2"]'); assert.equal(await ev(m, () => bestie.breed), 2);
  await m.tap('#startBtn'); await until(m, { screen: 'play', net: 'offline', peers: 3, tab: 'train' });
  assert.equal(await ev(m, () => bestie.g.s.breed), 2);
  await m.waitForSelector('#hint');
  await m.tap('[data-a="p0"]'); await m.waitForFunction(() => bestie.g.s.alloc[0] > 0);
  await m.tap('[data-a="m0"]'); await m.waitForFunction(() => bestie.g.s.alloc[0] === 0);
  await m.tap('[data-a="split"]'); await m.waitForFunction(() => bestie.g.s.alloc[1] > 0);

  // hold bark with one thumb, dodge with the other
  await m.waitForFunction(() => !!bestie.g.a.foe);
  await ev(m, () => { const f = bestie.g.a.foe; f.hp = f.max = 1e6; f.t = 99; });
  const bark = await mid(m, '[data-m=bark]'), dodge = await mid(m, '[data-m=dodge]');
  await touch(cdp, 'touchStart', [[...bark, 1]]);
  await m.waitForFunction(() => bestie.g.s.n.barks >= 2);
  await ev(m, () => { const f = bestie.g.a.foe; f.wind = f.windMax = 5; });
  await touch(cdp, 'touchStart', [[...bark, 1], [...dodge, 2]]);
  await m.waitForFunction(() => bestie.g.s.n.dodges === 1 && bestie.holds.size === 2);
  await touch(cdp, 'touchCancel'); await m.waitForFunction(() => bestie.holds.size === 0);
  assert.equal(await ev(m, () => visualViewport.scale), 1);
  // tap the cat on the stage
  const before = await ev(m, () => bestie.g.s.n.barks); await m.waitForTimeout(250);
  const sb = await m.locator('#stage').boundingBox();
  await tapAt([sb.x + sb.width * 0.8, sb.y + sb.height * 0.6]);
  await m.waitForFunction(n => bestie.g.s.n.barks > n, before);

  await strong(m); await m.tap('#qFight'); await until(m, { mode: 'boss' });
  await m.waitForFunction(() => bestie.g.s.boss >= 1);
  await boost(m, 12); await ev(m, () => { bestie.g.leave(); for (let i = 0; i < 6; i++) bestie.g.addItem(i, 5); bestie.pump(); bestie.refresh(true); });
  await swipe('#tabs', -220, 0); await m.waitForFunction(() => document.querySelector('#tabs').scrollLeft > 40);
  await m.waitForTimeout(600);
  await tab(m, 'gear', 'tap');
  await swipe('#panel', 0, -160); await m.waitForFunction(() => document.querySelector('#panel').scrollTop > 30);
  await m.waitForTimeout(500);
  await m.tap('[data-a="it0"]'); await m.waitForSelector('.detail');
  await tab(m, 'shop', 'tap'); await m.tap('[data-a="shop1"]'); await m.waitForFunction(() => bestie.g.s.shop[1] === 1);
  await tab(m, 'rebirth', 'tap'); await m.tap('[data-a="reborn"]'); await m.tap('#confirmYes'); await until(m, { pups: 1, boss: 0 });
  await tab(m, 'pack', 'tap'); await m.tap('[data-a="howlBtn"]'); await m.waitForFunction(() => bestie.crew().left('howl') > 0);
  await m.tap('[data-a="callRaid"]'); await until(m, { mode: 'raid' }); await m.tap('#qRetreat'); await until(m, { mode: 'hunt' });

  // text entry and export
  await m.tap('#menuBtn'); await m.tap('#mSaves'); await m.tap('#exportBtn');
  const code = await m.inputValue('#codeBox'); assert.match(code, /^MBB1\./);
  await m.fill('#codeBox', ''); await m.tap('#codeBox'); await m.keyboard.type('nonsense');
  assert.equal(await m.inputValue('#codeBox'), 'nonsense');
  await m.tap('#importBtn'); assert.equal(await m.textContent('#mTitle'), 'Save & export');
  await m.fill('#codeBox', code); await m.tap('#importBtn'); await m.tap('#confirmYes'); await until(m, { modal: '', pups: 1 });

  // survives a reload, and time away counts
  await ev(m, () => { bestie.g.autoTrain(); bestie.save(); const s = bestie.save.bind(bestie); bestie.save = () => {}; s(); });
  await ev(m, async () => { const S = await import('./js/save.js'); bestie.g.s.savedAt = Date.now() - 3600e3; bestie.progress.checkpoint(S.pack(bestie.g.s)); });
  await m.reload(); await until(m, { screen: 'title' }); await m.tap('#continueBtn'); await until(m, { screen: 'play', pups: 1, best: 12, modal: 1 });
  await m.tap('#welcomeOk'); await until(m, { modal: '' });
  await m.setViewportSize({ width: 844, height: 390 }); await m.waitForTimeout(300);
  await tab(m, 'invade', 'tap');
  await m.tap('#menuBtn'); await m.tap('#quitBtn'); await until(m, { screen: 'title' });
  await m.tap('#newBtn'); await until(m, { modal: 1 }); await m.tap('#mClose');
  await m.context().close();
  console.log('Phone offline: audio, scrolling, picker, allocation, two-thumb touch, cancel, boss, gear, shop, re-pup, raid, export/import, offline progress OK');

  // ---------- desktop keyboard, settings, leaderboard ----------
  const a = await open(desk), b = await open(phone, { query: '?debug&seed=12' });
  await a.click('#setBtn'); await a.click('[data-a="key-dodge"]'); await a.keyboard.press('KeyG');
  assert.equal(await ev(a, () => bestie.prefs.keys.dodge), 'KeyG');
  await a.fill('[data-k=shake]', '0'); assert.equal(await ev(a, () => bestie.view.o.shake), 0);
  await a.click('#mClose');
  await a.click('#newBtn'); await a.click('#startBtn'); await until(a, { screen: 'play' });
  await a.click('[data-a="split"]');
  await a.waitForFunction(() => !!bestie.g.a.foe);
  await ev(a, () => { const f = bestie.g.a.foe; f.hp = f.max = 1e6; f.t = 99; });
  await a.keyboard.press('Space'); await a.waitForFunction(() => bestie.g.s.n.barks === 1); // a clicked button does not swallow Space
  await ev(a, () => { const f = bestie.g.a.foe; f.wind = f.windMax = 5; });
  await a.keyboard.press('KeyG'); await a.waitForFunction(() => bestie.g.s.n.dodges === 1);
  await ev(a, () => { bestie.g.a.hype = 100; }); await a.keyboard.press('KeyR'); await a.waitForFunction(() => bestie.g.a.frenzy > 0);
  await ev(a, () => { bestie.g.s.skills = 255; bestie.buildMoves(); bestie.g.s.auto.skills = 0; });
  await a.keyboard.press('Digit1'); await a.waitForFunction(() => bestie.g.a.cd[0] > 0);
  await a.keyboard.press('KeyE'); await until(a, { tab: 'invade' }); await a.keyboard.press('KeyQ'); await until(a, { tab: 'train' });
  await a.keyboard.press('KeyM'); assert.equal(await ev(a, () => bestie.prefs.muted), true); await a.keyboard.press('KeyM');
  await strong(a); await a.keyboard.press('KeyB'); await until(a, { mode: 'boss' }); await a.keyboard.press('KeyB'); await until(a, { mode: 'hunt' });
  await a.keyboard.press('Escape'); await until(a, { modal: 1 }); await a.keyboard.press('Escape'); await until(a, { modal: '' });

  // ---------- two profiles ----------
  await a.waitForFunction(() => ['open', 'live'].includes(bestie.session.status));
  await b.tap('#newBtn'); await b.tap('[data-breed="5"]'); await b.tap('#startBtn');
  await until(a, { net: 'live' }); await until(b, { net: 'live' });
  const ida = await ev(a, () => bestie.crew().me), idb = await ev(b, () => bestie.crew().me);
  await a.waitForFunction(id => bestie.crew().peers.get(id)?.breed === 5, idb);
  await a.click('#netBtn'); await until(a, { tab: 'pack' }); await b.tap('#netBtn'); await until(b, { tab: 'pack' });
  await a.keyboard.press('KeyH'); await b.waitForFunction(() => bestie.crew().w.howl > 0);
  await a.click(`[data-a="gift${idb}"]`); await b.waitForFunction(() => bestie.g.giftT > 30); await a.waitForFunction(() => bestie.g.s.n.gifts === 1);
  await ev(b, () => bestie.crew().emote(1)); await a.waitForFunction(id => bestie.crew().bubbles.has(id), idb);
  await boost(b, 5); await a.waitForFunction(id => bestie.crew().peers.get(id).r === 5, idb);
  await a.waitForFunction(() => bestie.crew().feed.some(f => f.text.includes('beat boss 5')));
  // a shared raid
  await a.waitForFunction(() => bestie.crew().raid || bestie.crew().canCall(), null, { timeout: 70000 });
  await a.click('[data-a="callRaid"], [data-a="joinRaid"]');
  await until(a, { mode: 'raid' }); await b.tap('#raidCall'); await until(b, { mode: 'raid' });
  await a.waitForFunction(ids => ids.every(id => bestie.crew().w.rows.find(r => r.id === id)?.d > 0), [ida, idb], { timeout: 30000 });
  await b.waitForFunction(() => { const r = bestie.crew().raid; return r && r.hp < r.max; });
  // leaving drops the other back to strays; rejoining works
  await b.tap('#menuBtn'); await b.tap('#quitBtn'); await a.waitForFunction(id => !bestie.session.live?.peers.has(id), idb);
  if (!liveOnly) await until(a, { net: 'open', peers: 3, mode: 'hunt' });
  await b.tap('#continueBtn'); await until(b, { net: 'live' }); await until(a, { net: 'live' });
  await b.context().close();
  console.log('Two profiles: shared pack, looks, howl, gift, emote, news, shared raid damage, leave and rejoin OK');

  if (!liveOnly) {
    await a.click('#menuBtn'); await a.click('#mBoard'); await a.click('#goBoard');
    assert.ok(await a.locator('#labs-progress').isHidden());
    await a.check('#labs-publish'); await a.waitForTimeout(600); await a.click('#labs-close');
    await a.waitForFunction(() => bestie.armed);
    await boost(a, 7); await tab(a, 'rebirth'); await a.click('[data-a="reborn"]'); await a.click('#confirmYes'); await until(a, { pups: 1 });
    await a.click('#menuBtn'); await a.click('#quitBtn'); await until(a, { screen: 'title' });
    await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-score="7"]'); await a.click('#labs-close');
  }
  await a.context().close();
  console.log(`Desktop: rebinding, settings, keyboard${liveOnly ? '' : ' and score publication'} OK`);

  // ---------- every tab of a late game ----------
  const l = await (await browser.newContext(desk)).newPage(); l.on('pageerror', e => errors.push(e.message));
  await l.goto(url + '?demo=end'); await until(l, { screen: 'play' });
  const tabs = await ev(l, () => bestie.tabList()); assert.equal(tabs.length, 23);
  for (const t of tabs) { await tab(l, t); assert.doesNotMatch(await l.textContent('#panel'), /NaN|undefined|Infinity/); }
  await l.context().close();
  console.log('All 23 tabs render OK');

  // ---------- capture ----------
  const f = await (await browser.newContext(desk)).newPage(), net = [];
  f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
  f.on('pageerror', e => errors.push(e.message));
  await f.goto(url + '?trailer=1'); await f.waitForFunction(() => !!window.__TRAILER__);
  const take = () => f.evaluate(() => { const t = window.__TRAILER__; t.reset({ stage: 'mid', seed: 5, auto: true }); t.do(g => g.fightBoss()); const s = t.step(1 / 60, 180); return [s, t.events().length]; });
  assert.deepEqual(await take(), await take()); assert.deepEqual(net, []);
  console.log('Trailer hook: deterministic and offline OK');
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
