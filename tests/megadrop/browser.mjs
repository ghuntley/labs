// Run against an empty serve-realtime. Use CHROME from devenv and install
// playwright-core outside the repo (NODE_PATH points at its node_modules).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.MEGADROP_URL || 'http://localhost:8766/games/megadrop/';
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--enable-unsafe-swiftshader', '--no-sandbox'] });
const errors = [];
async function open(width, height, trailer = false) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, isMobile: true });
  page.setDefaultTimeout(45000);
  page.on('pageerror', e => errors.push(e.message));
  let offline = false;
  page.on('console', msg => {
    if (msg.type() !== 'error') return;
    // A full offline series outlasts the SDK heartbeat. Only its session
    // reconnects are expected to fail during the deliberate outage.
    const source = msg.location().url;
    if (offline && source.endsWith('/realtime/v1/games/megadrop/session') && msg.text().includes('net::ERR_INTERNET_DISCONNECTED')) return;
    errors.push(`${source}: ${msg.text()}`);
  });
  await page.goto(url + (trailer ? '?trailer=1' : ''));
  if (trailer) await page.waitForFunction(() => !!window.__MEGADROP_TRAILER__);
  else await page.waitForSelector('#scene[data-ready]');
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const point = id => page.locator('#' + id).evaluate(node => {
    const rect = node.getBoundingClientRect(), x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
    if (rect.width < 44 || rect.height < 44 || !node.contains(document.elementFromPoint(x, y))) {
      throw Error(`Unreachable: ${node.id} in ${document.body.dataset.phase}, hit ${document.elementFromPoint(x, y)?.id}`);
    }
    return { x, y };
  });
  const tap = async id => { await touch('touchStart', await point(id)); await touch('touchEnd'); };
  const ready = count => page.waitForFunction(n => document.getElementById('live').textContent === `${n}/8 Live`, count);
  const disconnect = value => { offline = value; return page.context().setOffline(value); };
  return { page, tap, touch, point, ready, disconnect };
}
try {
  const a = await open(390, 844), b = await open(844, 390);
  await Promise.all([a.ready(2), b.ready(2)]);
  await b.page.emulateMedia({ reducedMotion: 'reduce' });
  await b.page.waitForSelector('body.reduced #lines[hidden]', { state: 'attached' });
  await b.page.emulateMedia({ reducedMotion: 'no-preference' });
  await b.page.waitForSelector('body:not(.reduced) #lines');
  await a.tap('help'); await a.page.waitForSelector('#manual');
  await a.tap('motion'); await a.page.waitForSelector('body.reduced #reduceMotion:checked');
  await a.tap('close');
  await a.page.waitForFunction(() => document.getElementById('gear').style.getPropertyValue('--bob') === '0');
  assert.equal(await a.page.evaluate(() => localStorage.getItem('megadrop.reduceMotion')), '1');
  await a.tap('camera'); await a.page.waitForSelector('body[data-camera=chase]');
  await a.tap('camera'); await a.page.waitForSelector('body[data-camera=pov]');
  await a.tap('presence'); await a.page.waitForSelector('#boards');
  await a.page.waitForFunction(() => document.querySelectorAll('#standings div').length === 2 &&
    Array.from(document.querySelectorAll('#standings small')).every(el => el.textContent.includes('F1 · 0X · 0 pins')));
  await a.page.locator('#publish').tap(); await a.tap('close');
  let submitted = 0;
  a.page.on('request', q => { if (q.url().endsWith('/bowl-55-v1/scores')) submitted++; });
  await b.tap('camera');
  await b.page.waitForSelector('#labels span:not([hidden])');
  await a.tap('drop'); await a.page.waitForSelector('#tuck');
  await a.tap('pause'); await a.page.waitForSelector('#paused'); await b.ready(1);
  await a.tap('motion'); await a.page.waitForSelector('body:not(.reduced) #reduceMotion:not(:checked)');
  await a.tap('resume'); await b.ready(2);
  const [steer, tuck] = await Promise.all([a.point('steer'), a.point('tuck')]);
  steer.x += 28;
  await a.touch('touchStart', { ...steer, id: 1 });
  await a.touch('touchStart', { ...steer, id: 1 }, { ...tuck, id: 2 });
  await a.page.waitForSelector('#tuck.held');
  assert.ok(await a.page.locator('#steer i').evaluate(el => el.style.transform.includes('translateX')));
  assert.equal(await a.page.evaluate(() => visualViewport.scale), 1);
  await a.touch('touchCancel');
  await a.page.waitForSelector('#tuck:not(.held)', { state: 'attached' });
  async function finishSeries(player) {
    for (let i = 0; i < 7; i++) {
      await player.page.waitForSelector('#launch:visible, #result:visible');
      if (await player.page.isVisible('#result')) return;
      const turn = await player.page.evaluate(() => ({ ...document.body.dataset,
        standing: document.querySelectorAll('#rack i:not(.down)').length }));
      assert.ok(Number(turn.frame) > 1 || turn.ball === '2');
      if (turn.ball === '1') assert.equal(turn.standing, 10);
      if (player === a) assert.equal(submitted, 0, 'no mid-series publication');
      await player.tap('drop');
      await player.page.waitForSelector('body[data-phase=plunge]');
    }
    assert.fail('series did not end');
  }
  await finishSeries(a);
  await b.tap('presence');
  await b.page.waitForFunction(() => document.querySelector('#standings').textContent.includes('F3'));
  await b.tap('close');
  await a.tap('boardBtn'); await a.page.waitForSelector('#standings strong');
  assert.equal(submitted, 1);
  await a.tap('close'); await a.tap('again'); await a.page.waitForSelector('#launch');
  assert.equal(await a.page.textContent('#score'), '0');
  assert.ok(Number(await a.page.textContent('#stat')) > 0);
  await a.page.close(); await b.ready(1);
  await b.tap('drop'); await b.page.waitForSelector('#tuck');
  await Promise.all(['steer', 'tuck', 'pump', 'flip', 'trick'].map(b.point));
  await b.disconnect(true);
  await finishSeries(b);
  await b.tap('again'); await b.page.waitForSelector('#launch');
  await b.disconnect(false); await b.ready(1);
  await b.page.close();
  console.log('Touch, cancellation, two live profiles, leave/rejoin, publication and offline ride passed');
  const { page } = await open(768, 432, true);
  assert.equal(await page.locator('#hud').isVisible(), false);
  const demo = () => page.evaluate(() => {
    const t = window.__MEGADROP_TRAILER__;
    t.reset(2); t.camera('rack'); t.spawnRivals(7); t.drop(); t.camera('chase'); t.frames(250);
    t.camera('kicker'); t.frames(36); t.trick('flip'); t.trick('grab');
    t.camera('pov'); t.step(1 / 240); t.frames(66); t.camera('impact');
    const result = t.frames(30);
    return { result, image: document.querySelector('canvas').toDataURL() };
  });
  const first = await demo(), second = await demo();
  assert.deepEqual(first.result, second.result);
  assert.ok(first.image === second.image, 'identical pixels on replay');
  assert.equal(first.result.rivals.length, 7);
  assert.equal(first.result.rider.phase, 'impact');
  assert.equal(first.result.rider.moves.length, 2);
  assert.ok(first.result.rider.pocket && first.result.rider.boosts === 2);
  assert.equal(first.result.rider.down, 10);
  assert.equal(first.result.rider.result.mark, 'X');
  assert.deepEqual(errors, []);
  console.log('Deterministic strike capture in all five cameras passed');
} finally { await browser.close(); }
