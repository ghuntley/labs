// Real touch, keyboard, two independent profiles, score publication, offline
// play and deterministic capture. Run against an empty serve-realtime.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.BOW_URL ?? 'http://localhost:8766/games/violin-hero/';
const src = readFileSync(new URL('./pilot.js', import.meta.url), 'utf8').replace(/export function/g, 'function');
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const desk = { viewport: { width: 1280, height: 720 } };

async function open(opts, { offline = false, q = '?debug' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  p.on('pageerror', e => errors.push(e.message));
  if (offline) await p.route('**/sdk/labs.js', r => r.abort());
  await p.goto(url + q);
  await p.waitForSelector('body[data-screen=title]');
  if (!offline) await p.waitForSelector('#labs-open');
  return p;
}
const ds = p => p.evaluate(() => ({ ...document.body.dataset }));
const until = (p, m, timeout) => p.waitForFunction(m => Object.entries(m).every(([k, v]) => document.body.dataset[k] === String(v)), m, { timeout });
const call = (p, fn, ...a) => p.evaluate(`(() => { ${src}\n return ${fn}(window, ${a.map(x => JSON.stringify(x)).join(',')}); })()`);
const touch = (s, type, ...pts) => s.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
const lane = (p, l) => p.evaluate(l => [window.bow.view.hw.xAt(l, 0), window.bow.view.hw.hitY], l);
const held = p => p.evaluate(() => window.bow.run.e.down.join(''));

// Jump just ahead of the first note matching `want` and widen the window so
// that the round trip through the test driver cannot miss it.
async function cue(p, want) {
  const n = await p.evaluate(want => {
    const r = window.bow.run, e = r.e, ok = new Function('n', 'e', `return ${want}`);
    const n = e.notes.find(n => n.st === 0 && n.t > r.t + 0.5 && ok(n, e));
    e.win = 0.6; window.bow.seek(n.t - 0.25);
    return { i: n.i, lane: n.lane, dir: n.dir, t: n.t, len: n.len };
  }, want);
  await p.waitForFunction(t => window.bow.run.t > t - 0.1, n.t);
  return n;
}
const state = (p, i) => p.evaluate(i => window.bow.run.e.notes[i].st, i);

try {
  // ---- phone, offline ----
  const m = await open(phone, { offline: true });
  const cdp = await m.context().newCDPSession(m);
  await m.tap('#mute');
  assert.equal(await m.getAttribute('#mute', 'aria-pressed'), 'true');
  await m.tap('#mute');

  // Scroll a long dialog with a finger, on its labels.
  await m.tap('#settings');
  await m.waitForTimeout(400);
  await touch(cdp, 'touchStart', [70, 600]);
  for (let y = 580; y >= 300; y -= 20) await touch(cdp, 'touchMove', [70, y]);
  await touch(cdp, 'touchEnd');
  await m.waitForFunction(() => document.getElementById('settingsBody').scrollTop > 50);
  await m.selectOption('#o-quality', 'low');
  await m.fill('#o-shake', '0');
  assert.equal(await m.evaluate(() => window.bow.view.stage.shake), 0);
  await m.tap('#settingsMenu [data-close]');

  await m.tap('#roster');
  await m.tap('#rosterList button:nth-child(3)');
  assert.equal(await m.evaluate(() => window.bow.prefs.look), 1);
  await m.tap('#rosterMenu [data-close]');

  await m.tap('#play');
  await until(m, { screen: 'setlist', style: 'quick', level: 'medium' });
  await m.tap('#go');
  await m.tap('#skipLesson');
  await until(m, { screen: 'play', mode: 'solo', bowing: 'quick' });
  await m.waitForFunction(() => window.bow.run.audio && window.bow.run.track);

  // Two thumbs at once, then a cancelled touch.
  const L = [await lane(m, 0), await lane(m, 1), await lane(m, 2), await lane(m, 3)];
  await touch(cdp, 'touchStart', L[0]);
  assert.equal(await held(m), '1000');
  await touch(cdp, 'touchStart', L[0], L[3]);
  assert.equal(await held(m), '1001');
  await touch(cdp, 'touchEnd');
  assert.equal(await held(m), '0000');
  await touch(cdp, 'touchStart', L[1]);
  await touch(cdp, 'touchCancel');
  assert.equal(await held(m), '0000');
  assert.equal(await m.evaluate(() => visualViewport.scale), 1);

  // Hold a sustain and wiggle for vibrato.
  let n = await cue(m, `n.vib && n.kind !== 'turn' && n.len > 1`);
  await touch(cdp, 'touchStart', L[n.lane]);
  assert.equal(await state(m, n.i), 1);
  for (let i = 0; i < 6; i++) { await touch(cdp, 'touchMove', [L[n.lane][0] + (i % 2 ? -14 : 14), L[n.lane][1]]); await m.waitForTimeout(40); }
  assert.ok(await m.evaluate(() => window.bow.run.e.vibrating), 'wiggling adds vibrato');
  await touch(cdp, 'touchEnd');

  // The vibrato button works under a second thumb.
  n = await cue(m, `n.vib && n.kind !== 'turn' && n.len > 0.8`);
  const vb = await m.evaluate(() => [window.bow.view.vibBox.x, window.bow.view.vibBox.y]);
  await touch(cdp, 'touchStart', L[n.lane]);
  await touch(cdp, 'touchStart', L[n.lane], vb);
  assert.ok(await m.evaluate(() => window.bow.run.e.vibrating), 'vibrato button');
  await touch(cdp, 'touchEnd');

  // Tap the meter to unleash Crescendo.
  await m.evaluate(() => { window.bow.run.e.charge = 1; });
  const mb = await m.evaluate(() => { const b = window.bow.view.meterBox; return [b.x + b.w / 2, b.y + b.h / 2]; });
  await touch(cdp, 'touchStart', mb); await touch(cdp, 'touchEnd');
  await until(m, { cresc: 1 });

  await call(m, 'rush', 1);
  await until(m, { screen: 'results', stars: 5, plays: 1 });
  await m.waitForTimeout(400);
  await m.tap('#again');
  await until(m, { screen: 'play', score: 0 });

  // True bow on touch: one thumb fingers, the other bows.
  await m.tap('#pause');
  await until(m, { screen: 'paused' });
  await m.tap('#swapStyle');
  await until(m, { screen: 'play', bowing: 'maestro' });
  await m.waitForTimeout(200);
  n = await cue(m, `n.hand && n.kind === 'bow'`);
  const pad = await m.evaluate(d => { const P = window.bow.view.pads; return [d < 0 ? (P.x0 + P.split) / 2 : (P.split + P.x1) / 2, P.y + P.h / 2]; }, n.dir);
  const at = await lane(m, n.lane);
  await touch(cdp, 'touchStart', at);
  assert.equal(await state(m, n.i), 0);
  await touch(cdp, 'touchStart', at, pad);
  assert.equal(await state(m, n.i), 1);
  await touch(cdp, 'touchEnd');
  await m.setViewportSize({ width: 844, height: 390 });
  await m.waitForFunction(() => window.bow.view.pads?.sideBySide);
  await m.tap('#pause');
  await m.tap('#quit');
  await until(m, { screen: 'setlist' });
  await m.reload();
  await until(m, { screen: 'title', stars: 5 });

  await m.tap('#live');
  await m.tap('#go');
  await until(m, { mode: 'live', net: 'offline', mates: 3, screen: 'play' });
  await call(m, 'hurry', 0.5);
  await until(m, { screen: 'results' });
  assert.equal(await m.locator('#standings li').count(), 4);
  await m.tap('#toSet');
  await until(m, { screen: 'setlist', net: 'off' });
  await m.context().close();
  console.log('Phone offline: scrolling, settings, roster, two-thumb touch, cancel, wiggle vibrato, crescendo, true bow pads, saved stars, bot quartet OK');

  // ---- desktop + second profile ----
  const a = await open(desk), b = await open(phone);
  await a.click('#labs-open');
  await a.check('#labs-publish');
  await a.waitForTimeout(500);
  await a.click('#labs-close');
  await a.click('#play');
  await until(a, { screen: 'setlist', style: 'maestro' });
  await a.keyboard.press('ArrowRight');
  await until(a, { level: 'hard' });
  await a.keyboard.press('Enter');
  await a.click('#startLesson');
  await until(a, { mode: 'lesson', screen: 'play' });
  await call(a, 'pilot');
  await a.waitForFunction(() => +document.body.dataset.hits >= 3);
  await call(a, 'rush', 1);
  await until(a, { screen: 'results' });
  await a.click('#nextSong');
  await until(a, { mode: 'solo', screen: 'play', bowing: 'maestro' });

  // A wrong-way stroke is refused; the right one scores.
  n = await cue(a, `n.hand && n.kind === 'bow' && n.lane2 < 0 && !n.len`);
  const k = await a.evaluate(() => window.bow.input.keys);
  await a.keyboard.down(k['s' + n.lane]);
  await a.keyboard.press(n.dir < 0 ? k.bowR : k.bowL);
  assert.equal(await state(a, n.i), 0);
  await a.keyboard.press(n.dir < 0 ? k.bowL : k.bowR);
  assert.equal(await state(a, n.i), 1);
  await a.keyboard.up(k['s' + n.lane]);
  await a.evaluate(() => { window.bow.run.e.win = 0.125; });

  await call(a, 'pilot');
  await a.waitForFunction(() => +document.body.dataset.hits >= 6);
  await a.keyboard.press('Escape');
  await until(a, { screen: 'paused' });
  const frozen = (await ds(a)).t; await a.waitForTimeout(400);
  assert.equal((await ds(a)).t, frozen);
  await a.keyboard.press('Escape');
  await until(a, { screen: 'play' });
  await call(a, 'rush', 1);
  await until(a, { screen: 'results', plays: 1 });
  const score = (await ds(a)).score;
  await a.waitForTimeout(500);
  await a.click('#labs-results');
  await a.waitForSelector(`#labs-rows li[data-score="${score}"]`);
  await a.click('#labs-close');
  console.log('Desktop: warm-up, directional bowing, pause, resume and opt-in score publication OK');

  await a.click('#toSet'); await a.click('#setBack');
  await a.click('#live'); await a.click('[data-song=tango]'); await a.click('#go');
  await until(a, { net: 'open', mates: 2, song: 'tango' });
  await b.tap('#live'); await b.tap('#go');
  await until(a, { net: 'live', peers: 1, mates: 1 });
  await until(b, { net: 'live', peers: 1, mates: 1, song: 'tango' });
  const [ta, tb] = await Promise.all([a, b].map(p => p.evaluate(() => Date.now() - window.bow.ens.t * 1000)));
  assert.ok(Math.abs(ta - tb) < 300, `clocks agree (${ta - tb})`);
  await call(a, 'pilot', { crescendo: false }); await call(b, 'pilot', { crescendo: false });
  await b.waitForFunction(() => window.bow.ens.members()[0]?.score > 0, null, { timeout: 30000 });
  await a.waitForFunction(() => +document.body.dataset.harmony > 0 || document.body.dataset.tutti === '1');

  // B wavers; A's crescendo lifts B over the wire.
  await b.evaluate(() => { window.bow.run.piloted = false; window.bow.run.e.crowd = 0.2; });
  await a.waitForFunction(() => window.bow.ens.members()[0]?.waver);
  await a.evaluate(() => { window.bow.run.e.charge = 1; });
  await a.keyboard.press(k.cresc);
  await b.waitForFunction(() => window.bow.run.e.crowd > 0.45);
  await a.waitForFunction(() => window.bow.ens.row(window.bow.ens.me).bonus > 0);

  await b.tap('#pause');
  await b.tap('#quit');
  await until(a, { net: 'open', peers: 0, mates: 2 });
  // A late arrival drops into the running piece.
  await b.tap('#go');
  await until(b, { net: 'live', peers: 1, song: 'tango' });
  assert.ok(await b.evaluate(() => window.bow.run.e.total < window.bow.run.e.notes.length));
  await a.context().close(); await b.context().close();
  console.log('Two profiles: shared piece and clock, live scores, harmony, lift, leave and hot join OK');

  // ---- capture ----
  const f = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const net = [];
  f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
  f.on('pageerror', e => errors.push(e.message));
  await f.goto(url + '?trailer=1');
  await f.waitForFunction(() => !!window.__TRAILER__);
  const take = () => f.evaluate(() => { const t = window.__TRAILER__; t.setup({ song: 'neon', seed: 5, mates: 3, at: 30, warm: 0.5 }); return t.step(1 / 60, 60); });
  const s1 = await take(), s2 = await take();
  assert.deepEqual(s1, s2);
  assert.ok(Math.abs(s1.t - 31) < 0.05 && s1.cast === 4);
  assert.deepEqual(net, []);
  console.log('Trailer hook: deterministic and offline OK');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
