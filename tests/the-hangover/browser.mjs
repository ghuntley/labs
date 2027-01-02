// Real keyboard, mouse and multi-touch input, saving, two live profiles, the
// leaderboard, offline play and deterministic capture.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
import assert from 'node:assert/strict';
import { launch } from './tools/chrome.mjs';

const url = process.env.HANGOVER_URL ?? 'http://localhost:8770/games/the-hangover/';
const local = ['localhost', '127.0.0.1'].includes(new URL(url).hostname); // never publish test scores to production
const browser = await launch();
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };
const Q = '?test&stay&cold&q=min';

async function open(opts = desk, { offline = false, query = Q, screen = 'title' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  await until(p, { screen });
  if (!offline && screen === 'title') await p.waitForSelector('#labs-open');
  return p;
}
const ds = p => p.evaluate(() => ({ ...document.body.dataset }));
const until = (p, m, timeout) => p.waitForFunction(m => Object.entries(m).every(([k, v]) => document.body.dataset[k] === String(v)), m, { timeout });
const peek = (p, fn, arg) => p.evaluate(fn, arg);
const wait = (p, fn, arg) => p.waitForFunction(fn, arg);
const touch = (s, type, pts = [], timestamp) => s.send('Input.dispatchTouchEvent', { type, timestamp, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
const mid = async (p, sel) => { await p.waitForSelector(sel); const b = await p.locator(sel).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const pos = p => peek(p, () => [...__game.g.me.pos]);
const moved = (p, from, d = 1) => wait(p, ([f, d]) => { const q = __game.g.me.pos; return Math.hypot(q[0] - f[0], q[2] - f[2]) > d; }, [from, d]);
const put = (p, at) => peek(p, at => { __game.g.me.place(at); }, at);
// Swap a fixed scene into a real chapter so that two players meet on known ground.
const stage = (p, lead) => peek(p, lead => {
  const g = __game.g, run = async g => {
    g.pack([lead, ...['phil', 'stu', 'alan'].filter(w => w !== lead)], 'start');
    await g.gather({ one: { at: 'a', label: 'One' }, two: { at: 'b', label: 'Two' }, three: { at: 'c', label: 'Three' } }, { text: 'Search the yard' });
    await g.until(() => false);
  };
  g.chapter = { ...g.chapter, scenes: [{ id: 't0', title: 'Staged', place: 'yard', run }, { id: 't1', title: 'Staged again', place: 'yard', run }] };
  g.fx.fade = 0; g.enter(0);
}, lead);
const crowded = p => peek(p, async () => {
  const { clearZone } = await import('./js/ui/overlay.js'), z = clearZone(innerWidth, innerHeight);
  return ['goal', 'top', 'sub', 'hint', 'prompt', 'cue', 'menu', 'card', 'pack', 'party'].filter(id => {
    const e = document.getElementById(id); if (e.hidden || !e.textContent.trim()) return false;
    const r = e.getBoundingClientRect(); return r.width && r.height && r.right > z.x0 + 2 && r.left < z.x1 - 2 && r.bottom > z.y0 + 2 && r.top < z.y1 - 2;
  });
});

try {
  // ---------- phone, offline, real touch ----------
  const m = await open(phone, { offline: true });
  const cdp = await m.context().newCDPSession(m);
  const tapAt = async (sel, ms = 60) => { const [x, y] = await mid(m, sel), t0 = Date.now() / 1000; await touch(cdp, 'touchStart', [[x, y, 9]], t0); await m.waitForTimeout(ms); await touch(cdp, 'touchEnd', [], ms < 200 ? t0 + ms / 1000 : undefined); };

  await m.tap('#chapters'); await until(m, { menu: 'chapters' });
  assert.equal(await m.locator('.chap').count(), 23);
  await wait(m, () => __game.sound.ready);
  await peek(m, () => { document.querySelector('#screens .scroll').scrollTop = 0; });
  await touch(cdp, 'touchStart', [[195, 600]]);
  for (let i = 1; i <= 15; i++) await touch(cdp, 'touchMove', [[195, 600 - i * 20]]);
  await touch(cdp, 'touchEnd');
  await wait(m, () => document.querySelector('#screens .scroll').scrollTop > 50);
  await m.waitForTimeout(1200);
  await m.tap('#back'); await until(m, { menu: 'title' });
  await m.tap('#settings'); await m.tap('#tab-sound'); await m.tap('#set-muted');
  assert.equal(await m.getAttribute('#set-muted', 'aria-checked'), 'true'); await m.tap('#set-muted'); await m.tap('#back');

  await peek(m, () => { __game.app.play('yard'); }); await until(m, { screen: 'play', chapter: 'yard', who: 'phil' });
  // Walk with one thumb and switch friends with the other.
  const st = await mid(m, '.stick'), sw = await mid(m, '.tb-swap'), p0 = await pos(m);
  await touch(cdp, 'touchStart', [[...st, 1]]);
  for (let i = 1; i <= 5; i++) await touch(cdp, 'touchMove', [[st[0], st[1] - i * 9, 1]]);
  await moved(m, p0);
  await touch(cdp, 'touchStart', [[st[0], st[1] - 45, 1], [...sw, 2]]);
  await until(m, { who: 'stu' });
  const p1 = await pos(m); await moved(m, p1, 0.8);
  await touch(cdp, 'touchCancel');
  await wait(m, () => __game.g.me.speed === 0 && __game.g.input.y === 0);
  assert.equal(await peek(m, () => visualViewport.scale), 1);
  // Drag on the right to look around.
  const yaw = await peek(m, () => __game.g.cam.yaw);
  await touch(cdp, 'touchStart', [[300, 400, 3]]);
  for (let i = 1; i <= 6; i++) await touch(cdp, 'touchMove', [[300 - i * 15, 400, 3]]);
  await touch(cdp, 'touchEnd');
  await wait(m, y => Math.abs(__game.g.cam.yaw - y) > 0.2, yaw);
  await tapAt('.tb-clue'); await wait(m, () => __game.g.pulse > 0);
  await tapAt('#party .pal:not(.me)'); await until(m, { who: 'phil' });
  assert.deepEqual(await crowded(m), []);

  await put(m, 'c'); await m.waitForSelector('#prompt'); await m.waitForTimeout(200);
  await tapAt('.tb-use'); await m.waitForSelector('#menu .opt'); await m.waitForTimeout(400);
  assert.deepEqual(await crowded(m), []);
  await m.tap('#menu .opt:nth-child(2)'); await until(m, { cine: 1 });
  assert.equal(await peek(m, () => __game.g.memo.pick), 1);
  await m.waitForSelector('#sub'); assert.deepEqual(await crowded(m), []);
  await tapAt('#skip'); await until(m, { cine: 0 });
  await m.waitForSelector('#cue'); await m.waitForTimeout(300); await tapAt('#cue');
  await until(m, { scene: 1 });

  await m.setViewportSize({ width: 844, height: 390 });
  await put(m, 'a'); await m.waitForSelector('#prompt'); await m.waitForTimeout(250);
  assert.deepEqual(await crowded(m), []);
  await m.tap('#prompt'); await until(m, { clues: 1 });
  await tapAt('#boardBtn'); await until(m, { screen: 'pause', menu: 'board' });
  assert.match(await m.textContent('.clue'), /test clue/);
  await m.tap('#back'); await until(m, { screen: 'play' });
  await m.tap('#pauseBtn'); await until(m, { screen: 'pause' }); await m.tap('#quit'); await until(m, { screen: 'title' });

  // A real chapter saves and resumes with no server at all.
  await m.tap('#play'); await until(m, { screen: 'play', chapter: 'cold-open' });
  await peek(m, () => { __game.g.points(200); __game.g.skipScene(); });
  await wait(m, () => __game.save.begun === 1 && (__game.save.scene > 0 || __game.save.done > 0));
  const saved = await peek(m, () => [__game.save.at, __game.save.scene]);
  await m.reload(); await until(m, { screen: 'title' });
  assert.match(await m.textContent('#play'), /Continue/);
  await m.tap('#play'); await until(m, { screen: 'play' });
  assert.deepEqual(await peek(m, () => [__game.app.ci, __game.g.index]), saved);
  await m.context().close();
  console.log('Phone offline: menus, scrolling, two-thumb play, touch actions, landscape, autosave and resume OK');

  // ---------- desktop keyboard, mouse and leaderboard ----------
  const a = await open(desk);
  if (local) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
  await a.click('#settings'); await a.click('#tab-picture'); await a.fill('#set-shake', '0');
  assert.equal(await peek(a, () => __game.app.prefs.shake), 0);
  await a.click('#tab-keys'); await a.click('.bind[data-a=swap]'); await a.keyboard.press('KeyK');
  assert.equal(await a.textContent('.bind[data-a=swap]'), 'K');
  await a.keyboard.press('Escape'); await until(a, { menu: 'title' });
  await a.click('#modeSolo'); assert.equal(await a.getAttribute('#modeSolo', 'aria-pressed'), 'true');

  await peek(a, () => { __game.app.play('yard'); }); await until(a, { screen: 'play', net: 'solo' });
  const q0 = await pos(a); await a.keyboard.down('KeyW'); await moved(a, q0); await a.keyboard.up('KeyW');
  await a.keyboard.press('KeyK'); await until(a, { who: 'stu' });
  await a.keyboard.press('KeyR'); await wait(a, () => __game.g.pulse > 0);
  const y0 = await peek(a, () => __game.g.cam.yaw);
  await a.mouse.move(640, 300); await a.mouse.down(); await a.mouse.move(760, 300, { steps: 6 }); await a.mouse.up();
  await wait(a, y => Math.abs(__game.g.cam.yaw - y) > 0.2, y0);
  await put(a, 'c'); await a.waitForSelector('#prompt'); await a.waitForTimeout(200); await a.keyboard.press('KeyE');
  await a.waitForSelector('#menu .opt'); await a.waitForTimeout(400); await a.keyboard.press('ArrowDown'); await a.keyboard.press('Enter');
  await until(a, { cine: 1 }); assert.equal(await peek(a, () => __game.g.memo.pick), 1);
  await a.keyboard.down('KeyV'); await until(a, { cine: 0 }); await a.keyboard.up('KeyV');
  await a.waitForSelector('#cue'); await a.waitForTimeout(300); await a.mouse.click(640, 300); await until(a, { scene: 1 });
  await a.keyboard.press('Escape'); await until(a, { screen: 'pause' });
  const frozen = await peek(a, () => __game.g.clock); await a.waitForTimeout(400); assert.equal(await peek(a, () => __game.g.clock), frozen);
  await a.keyboard.press('Escape'); await until(a, { screen: 'play' });
  await peek(a, () => { __game.g.fail('Testing failure'); }); await until(a, { screen: 'failed' });
  assert.equal(await a.textContent('#why'), 'Testing failure'); await a.click('#again'); await until(a, { screen: 'play', state: 'play' });
  await a.keyboard.press('Escape'); await a.click('#quit'); await until(a, { screen: 'title' });

  // Finish a chapter chosen from the list.
  await a.click('#chapters'); await a.click('.chap[data-id="wake-up"]'); await a.click('#startChapter');
  await until(a, { screen: 'play', chapter: 'wake-up' });
  await wait(a, () => __game.sound.stats.voices > 0 || !__game.g.line && __game.g.clock > 8 || (Object.keys(__game.g.lines).length && !__game.sound.length('wake-up', Object.keys(__game.g.lines)[0])));
  await peek(a, async () => { const g = __game.g; g.points(1234); while (g.state === 'play') { g.skipScene(); await new Promise(r => setTimeout(r, 20)); } });
  await until(a, { screen: 'results', done: 1 });
  assert.ok(+(await a.getAttribute('#final', 'data-v')) >= 1234);
  await a.click('#next'); await until(a, { screen: 'play', chapter: 'clues' });
  await a.keyboard.press('Escape'); await a.click('#quit'); await until(a, { screen: 'title', done: 1 });
  if (local) {
    // Skipping keeps a score off the board, so finish one cleanly.
    await peek(a, () => { __game.app.play('fitting'); }); await until(a, { screen: 'play', chapter: 'fitting' });
    await peek(a, () => { const g = __game.g; g.points(1500); g.index = g.chapter.scenes.length - 1; g.next(); });
    await until(a, { screen: 'results', done: 2 }); await a.click('#home'); await until(a, { screen: 'title' });
    await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close');
  }
  console.log('Desktop: settings, rebinding, keyboard and mouse, pause, failure, chapter select, results' + (local ? ' and score publication' : '') + ' OK');

  // ---------- two profiles ----------
  await a.click('#modeOnline');
  const b = await open(phone);
  await peek(a, () => { __game.app.play('hospital'); }); await until(a, { screen: 'play', net: 'live' }); await stage(a, 'phil');
  await peek(b, () => { __game.app.play('hospital'); }); await until(b, { screen: 'play', net: 'live', peers: 1 }); await stage(b, 'stu');
  await until(a, { peers: 1, guests: 1 }); await until(b, { guests: 1 });
  assert.match(await a.textContent('#pals'), /with you/);
  await put(b, [4, 0, 4]); await wait(a, () => Math.abs(__game.g.find('stu').pos[0] - 4) < 0.3);
  await put(b, 'a'); await b.waitForSelector('#prompt'); await b.waitForTimeout(250); await b.tap('#prompt');
  await wait(a, () => __game.g.stats.helped === 1 && /1\/3/.test(__game.g.ui.goal));
  await wait(a, () => __game.pack.link.canBack); await a.keyboard.press('KeyG');
  await wait(b, () => __game.pack.boost > 0 && __game.g.assist > 0.5);
  await b.tap('#cheerBtn'); await wait(a, () => __game.pack.boost > 0);
  await peek(b, () => { for (let i = 0; i < 3; i++) __game.g.emit('feat', { kind: 'test', n: 1 }); });
  await wait(a, () => __game.pack.link.world.pot >= 5);
  // Pausing leaves; resuming rejoins; the pause menu can jump to a friend.
  await b.tap('#pauseBtn'); await until(a, { peers: 0, guests: 0 });
  await b.tap('#resume'); await until(a, { peers: 1 }); await until(b, { peers: 1 });
  await peek(a, () => { __game.g.next(); }); await wait(b, () => [...__game.pack.link.peers.values()][0]?.scene % 16 === 1);
  await b.tap('#pauseBtn'); await b.waitForSelector('.pals button');
  await b.context().close(); await until(a, { peers: 0 });
  await a.context().close();
  console.log('Two profiles: shared scene, shared finds, backing up, luck pot, pause and rejoin OK');

  // ---------- text entry on a phone ----------
  const c = await open(phone);
  await c.tap('#labs-open'); await c.tap('#labs-progress'); await c.tap('#labs-devices summary');
  await c.tap('#labs-code'); await c.keyboard.type('abc');
  assert.equal(await c.inputValue('#labs-code'), 'abc');
  await c.context().close();

  // ---------- capture ----------
  const f = await (await browser.newContext({ viewport: { width: 640, height: 360 } })).newPage();
  const net = [];
  f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
  f.on('pageerror', e => errors.push(e.message));
  await f.goto(url + '?trailer=1&q=min'); await wait(f, () => window.__capture?.ready);
  const take = () => f.evaluate(async () => {
    const C = window.__capture; await C.open('yard', { seed: 5 }); C.events();
    await C.skipTo(6); const s = await C.step(1 / 60, 5);
    return [s.scene, s.t, s.goal, s.line, C.g.me.pos.map(v => v.toFixed(3)).join(), C.events().map(e => e.type).join()];
  });
  assert.deepEqual(await take(), await take());
  assert.deepEqual(net, []);
  console.log('Trailer hook: deterministic and offline OK');
  assert.deepEqual(errors, []);
} finally { await browser.close(); }

// WEBKIT=1 also plays on an iPhone and an iPad in WebKit (npx playwright-core install webkit).
if (process.env.WEBKIT) {
  const { webkit, devices } = await (await import('./tools/chrome.mjs')).playwright();
  const wk = await webkit.launch();
  try {
    for (const name of ['iPhone 13', 'iPad (gen 7) landscape']) {
      const ctx = await wk.newContext({ ...devices[name], deviceScaleFactor: 1 }), p = await ctx.newPage();
      p.setDefaultTimeout(90000);
      p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
      p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket|404/.test(m.text())) errors.push(`${name}: ${m.text()}`); });
      await p.goto(url + Q); await until(p, { screen: 'title' });
      await p.tap('#chapters'); await until(p, { menu: 'chapters' });
      await p.tap('.chap[data-id="wake-up"]'); await p.tap('#startChapter');
      await until(p, { screen: 'play', chapter: 'wake-up' }, 120000);
      await wait(p, () => __game.g.clock > 1.5);
      assert.deepEqual(await crowded(p), []);
      assert.deepEqual(await peek(p, () => __game.view.faults), []);
      // Recorded speech and effects must decode.
      const heard = await peek(p, async () => {
        const { assets } = await import('./js/ui/assets.js'), { BANK } = await import('./js/sound/bank.js');
        const O = window.OfflineAudioContext || window.webkitOfflineAudioContext, c = new O(1, 1, 24000), out = [];
        const v = __game.sound.locate('wake-up', Object.keys(__game.g.lines)[0]), e = BANK.shots.win[0];
        for (const [path, at, n] of [['assets/sound/fx.mp3', e[0], e[1]], ...(v ? [[v.path, v.offset, v.bytes]] : [])]) {
          const b = await (await fetch(assets.url(path))).arrayBuffer();
          out.push(await new Promise((ok, no) => { c.decodeAudioData(b.slice(at, at + n), d => ok(d.duration), no)?.catch?.(no); }));
        }
        return out;
      });
      assert.ok(heard.every(d => d > 0.1));
      await p.tap('#pauseBtn'); await until(p, { screen: 'pause' }); await p.tap('#quit'); await until(p, { screen: 'title' });
      await peek(p, () => { __game.app.play('yard'); }); await until(p, { screen: 'play', chapter: 'yard', who: 'phil' });
      await p.tap('.tb-swap'); await until(p, { who: 'stu' });
      await put(p, 'c'); await p.waitForSelector('#prompt'); await p.waitForTimeout(250); await p.tap('#prompt');
      await p.waitForSelector('#menu .opt'); await p.waitForTimeout(400); assert.deepEqual(await crowded(p), []);
      await p.tap('#menu .opt:nth-child(2)'); await until(p, { cine: 1 });
      await ctx.close();
      console.log(`WebKit ${name}: menus, a real chapter, audio decoding and touch OK`);
    }
    assert.deepEqual(errors, []);
  } finally { await wk.close(); }
}
