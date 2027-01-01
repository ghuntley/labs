// Real touch, keyboard, two independent profiles, score publication, offline
// play and deterministic capture. Run against an empty serve-realtime.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.FARTY_URL ?? 'http://localhost:8766/games/farty-bird/';
const pilotSrc = readFileSync(new URL('./pilot.js', import.meta.url), 'utf8').replace('export function', 'function');
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const desk = { viewport: { width: 1280, height: 720 } };

async function open(opts, { offline = false } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => {
    window.sounds = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer?.length > 1) window.sounds++; return start.apply(this, a); };
  });
  if (offline) await p.route('**/sdk/labs.js', r => r.abort());
  await p.goto(url + '?debug');
  await p.waitForSelector('body[data-screen=title]');
  if (!offline) await p.waitForSelector('#labs-open');
  return p;
}
const ds = p => p.evaluate(() => ({ ...document.body.dataset }));
const until = (p, m, timeout) => p.waitForFunction(m => Object.entries(m).every(([k, v]) => document.body.dataset[k] === String(v)), m, { timeout });
const pilot = (p, o = {}) => p.evaluate(`(${pilotSrc.replace(/^\/\/.*\n/gm, '')})(window, ${JSON.stringify(o)})`);
const touch = (s, type, ...pts) => s.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });

try {
  // ---- phone, offline ----
  const m = await open(phone, { offline: true });
  const cdp = await m.context().newCDPSession(m);
  await m.tap('#perch');
  await m.waitForFunction(() => window.sounds > 0);
  await m.tap('#mute');
  assert.equal(await m.getAttribute('#mute', 'aria-pressed'), 'true');
  await m.tap('#mute');

  // Scroll a long dialog with a finger.
  await m.tap('#wardrobe');
  await m.waitForTimeout(450);
  await touch(cdp, 'touchStart', [200, 600]);
  for (let y = 580; y >= 300; y -= 20) await touch(cdp, 'touchMove', [200, y]);
  await touch(cdp, 'touchEnd');
  await m.waitForFunction(() => document.getElementById('wardrobeMenu').scrollTop > 50);
  await m.tap('#wardrobeMenu [data-close]');

  await m.tap('#settings');
  await m.selectOption('#oSpeed', '90');
  await m.selectOption('#oSpeed', '100');
  await m.tap('#settingsMenu [data-close]');

  await m.tap('#play');
  await until(m, { screen: 'ready' });
  await touch(cdp, 'touchStart', [200, 500]);
  await until(m, { screen: 'play', toots: 1 });
  await touch(cdp, 'touchMove', [205, 505]);
  await until(m, { rip: 1 }); // holding lets rip
  await touch(cdp, 'touchStart', [205, 505], [100, 600]); // second thumb
  await until(m, { toots: 2 });
  await touch(cdp, 'touchEnd');
  await touch(cdp, 'touchStart', [200, 500]);
  await touch(cdp, 'touchCancel');
  assert.equal(await m.evaluate(() => window.farty.me.held), false);
  assert.equal(await m.evaluate(() => visualViewport.scale), 1);
  await pilot(m, { gates: 3 });
  await until(m, { screen: 'over' }, 25000);
  const r1 = await ds(m);
  assert.ok(+r1.gates >= 3 && +r1.best === +r1.score && r1.runs === '1');
  await m.waitForTimeout(500);
  await m.tap('#again');
  await until(m, { screen: 'ready', score: 0 });
  await m.tap('#pause');
  await until(m, { screen: 'paused' });
  await m.tap('#quit');
  await m.reload();
  await until(m, { screen: 'title', best: r1.best });
  await m.tap('#battle');
  await until(m, { mode: 'battle', net: 'offline', flock: 4, phase: 'fly' });
  await m.setViewportSize({ width: 844, height: 390 });
  await m.tap('#pause');
  await m.tap('#quit');
  await until(m, { screen: 'title' });
  await m.context().close();
  console.log('Phone offline: audio, scrolling, hold and two-thumb touch, cancel, flight, retry, saved best, bot battle OK');

  // ---- desktop + second profile ----
  const a = await open(desk), b = await open(phone);
  await a.click('#labs-open');
  await a.check('#labs-publish');
  await a.waitForTimeout(500);
  await a.click('#labs-close');
  await a.evaluate(() => document.activeElement?.blur());
  await a.keyboard.press('Space');
  await until(a, { screen: 'ready' });
  await a.keyboard.press('Space');
  await pilot(a, { gates: 2 });
  await a.keyboard.press('Escape');
  await until(a, { screen: 'paused' });
  await a.keyboard.press('Escape');
  await until(a, { screen: 'play' });
  await a.keyboard.press('Space');
  await until(a, { screen: 'over' }, 25000);
  const score = (await ds(a)).score;
  await a.waitForSelector(`#labs-results`);
  await a.waitForTimeout(500);
  await a.click('#labs-results');
  await a.waitForSelector(`#labs-rows li[data-score="${score}"]`);
  await a.click('#labs-close');
  console.log('Desktop: keyboard flight, pause, resume and opt-in score publication OK');

  await a.click('#overBattle');
  await until(a, { net: 'open', flock: 4 });
  await b.tap('#battle');
  await until(a, { net: 'live', peers: 1, flock: 2 });
  await until(b, { net: 'live', peers: 1, flock: 2 });
  assert.equal((await ds(a)).seed, (await ds(b)).seed);
  await until(a, { phase: 'fly' }); await until(b, { phase: 'fly' });
  await pilot(a); await pilot(b);
  await b.waitForFunction(() => [...window.farty.flock.heat.peers.values()][0]?.score > 0);
  // A rips with a real key; B is steered into the cloud that arrives over the
  // wire. The victim reports it and the culprit is paid.
  for (let i = 0; i < 20 && (await ds(a)).dusts === '0'; i++) {
    await a.evaluate(() => { window.farty.me.gas = 99; });
    await a.keyboard.press('ShiftLeft');
    await b.evaluate(() => new Promise(done => {
      let n = 0;
      const t = setInterval(() => {
        const { world, me } = window.farty, c = world.clouds.find(c => c.owner !== me.id);
        if (c && me.alive && !me.dustedN) {
          world.clearInput(me);
          Object.assign(me, { x: c.x, y: c.y, mercy: 0, immune: 0, inferno: 0 });
          world.sniff(me);
        }
        if (++n > 20 || me.dustedN) { clearInterval(t); done(); }
      }, 25);
    }));
    await a.waitForTimeout(600);
  }
  assert.ok(+(await ds(b)).dusted >= 1 && +(await ds(a)).dusts >= 1, 'crop dusting crossed the wire');
  await b.tap('#pause');
  await b.tap('#quit');
  await until(a, { net: 'open', peers: 0 });
  // A late arrival drops into the running heat.
  await b.tap('#battle');
  await until(b, { net: 'live', peers: 1, phase: 'fly' });
  assert.equal((await ds(a)).seed, (await ds(b)).seed);
  await a.context().close(); await b.context().close();
  console.log('Two profiles: shared heat, live scores, crop dusting, leave and hot join OK');

  // ---- capture ----
  const f = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const net = [];
  f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
  f.on('pageerror', e => errors.push(e.message));
  await f.goto(url + '?trailer=1');
  await f.waitForFunction(() => !!window.__TRAILER__);
  const take = () => f.evaluate(() => { const t = window.__TRAILER__; t.reset({ seed: 5, rivals: 3, at: 4 }); let s; for (let i = 0; i < 60; i++) s = t.step(); return s; });
  const s1 = await take(), s2 = await take();
  assert.deepEqual(s1, s2);
  assert.ok(Math.abs(s1.t - 5) < 0.02);
  assert.deepEqual(net, []);
  console.log('Trailer hook: deterministic and offline OK');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
