// Run against serve-realtime, with NODE_PATH pointing at a temporary
// playwright-core install. CHROME selects Chromium; WEBKIT=1 adds WebKit.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium, webkit } = createRequire(import.meta.url)('playwright-core');
const origin = process.env.DOOF_URL ?? 'http://localhost:8766/games/doof-screen/';
const errors = [];
async function exercise(browser, width, height, cdp) {
  const phone = width < 1000;
  const page = await browser.newPage({ viewport:{ width,height }, hasTouch:true, isMobile:phone, deviceScaleFactor:phone?2:1 });
  page.setDefaultTimeout(6500);
  page.on('pageerror', e => errors.push(e.message));
  const screen = name => page.waitForSelector(`body[data-screen="${name}"]`);
  const centre = (id, touchId=1) => page.locator('#'+id).evaluate((button, id) => {
    const r = button.getBoundingClientRect(), x = r.x+r.width/2, y = r.y+r.height/2;
    if (!button.contains(document.elementFromPoint(x,y)) || r.width < 48 || r.height < 48 ||
        r.x < 0 || r.y < 0 || r.right > innerWidth || r.bottom > innerHeight) throw Error('Unreachable ' + button.id);
    return { x,y,id };
  }, touchId);
  const tap = async id => {
    const { x,y } = await centre(id);
    await page.touchscreen.tap(x,y);
  };
  const gate = Promise.withResolvers();
  await page.route('**/sdk/labs.js',async route => { await gate.promise; await route.continue(); });
  await page.goto(origin, { waitUntil:'domcontentloaded' });
  await page.evaluate(() => {
    window.touches = [];
    for (const name of ['touchstart','touchend','click']) document.addEventListener(name,e=>{
      if (e.composedPath().includes(document.getElementById('play'))) window.touches.push([name,e.defaultPrevented]);
    });
  });
  const play = await centre('play');
  if (cdp) {
    const client = await page.context().newCDPSession(page);
    const send = (type,...touchPoints) => client.send('Input.dispatchTouchEvent',{ type,touchPoints });
    await send('touchStart', play);
    gate.resolve(); await page.waitForSelector('#labs-open',{state:'attached'});
    assert.deepEqual(await centre('play'),play, 'SDK arrival must not move PLAY');
    await send('touchEnd'); await screen('hud');
    const a = await centre('left'), b = await centre('m2',2);
    await send('touchStart',a); await send('touchStart',a,b);
    await page.waitForSelector('#m2[aria-pressed=true]');
    assert.equal(await page.getAttribute('#left','data-held'), 'true');
    await send('touchCancel'); await page.waitForSelector('#left[data-held=false]');
    const pinch = (type, radius) => send(type,{x:width/2-radius,y:height*.4,id:1},{x:width/2+radius,y:height*.4,id:2});
    await pinch('touchStart',24); await pinch('touchMove',72); await pinch('touchMove',95); await send('touchEnd');
    for(let i=0;i<2;i++){ await send('touchStart',{x:width/2,y:height*.45,id:1}); await send('touchEnd'); }
    assert.equal(await page.evaluate(() => visualViewport.scale),1);
  } else {
    await tap('play'); await screen('hud'); gate.resolve();
  }
  assert.deepEqual(await page.evaluate(() => window.touches), [['touchstart',false],['touchend',false],['click',false]]);
  for (const id of ['left','right','m0','m1','m2','m3']) {
    await tap(id);
    if(id.startsWith('m')) await page.waitForSelector(`#${id}[aria-pressed=true]`);
  }
  await tap('pause'); await screen('paused'); await tap('effects');
  const originalMotion = await page.getAttribute('body','data-motion');
  await tap('motion'); assert.notEqual(await page.getAttribute('body','data-motion'),originalMotion);
  await tap('resume'); await screen('hud');
  await tap('pause'); await tap('quit'); await screen('title');
  await tap('help'); await screen('guide'); await tap('guideMotion');
  assert.equal(await page.getAttribute('body','data-motion'),originalMotion);
  await tap('gotIt');
  await tap('workshop'); await screen('shed');
  for (const id of ['pole','panels','bank','tape','again']) await centre(id);
  await tap('back'); await screen('title');
  await page.waitForSelector('#labs-open',{state:'attached'});
  await tap('scores'); await page.locator('#labs-progress').tap(); await page.locator('#labs-close').tap();
  await tap('play'); await screen('hud'); await page.keyboard.press('Digit3');
  await page.keyboard.down('ArrowRight'); await screen('result'); await page.keyboard.up('ArrowRight');
  await centre('replay'); await centre('home'); await tap('upgrade'); await tap('pole');
  assert.equal(await page.getAttribute('#pole','data-level'),'1');
  await tap('again'); await screen('hud');
  await page.close(); console.log(browser.browserType().name(), width, height, 'first tap, controls, shed, replay OK');
}
// Real touch start/end with a controlled browser clock, so the downbeat
// cannot slip between a test observation and the next dispatched tap.
async function timing(browser) {
  const page = await browser.newPage({ viewport:{width:390,height:844}, hasTouch:true, isMobile:true, reducedMotion:'reduce' });
  page.on('pageerror', e => errors.push(e.message));
  await page.clock.install({ time:new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
  await page.goto(origin, { waitUntil:'domcontentloaded' });
  const tap = async id => {
    const { x,y,width,height } = await page.locator('#'+id).boundingBox();
    await page.touchscreen.tap(x+width/2,y+height/2);
  };
  const elapse = async ms => {
    // Keep each simulated interval below the game's background catch-up cap.
    while (ms > 0) { await page.clock.fastForward(Math.min(ms,50)); ms -= 50; }
  };
  assert.equal(await page.getAttribute('body','data-motion'),'off');
  await tap('play'); await tap('m2'); await elapse(1550);
  assert.equal(await page.textContent('#m0 #next'),'Next');
  await elapse(400);
  assert.equal(await page.textContent('#next'),'Tap');
  await tap('m0');
  assert.equal(await page.getAttribute('#m0','data-held'),'false');
  assert.equal(await page.textContent('#next'),'Queued');
  await elapse(100);
  assert.equal(await page.textContent('#streak'),'2');
  assert.equal(await page.textContent('#instruction'),'Perfect!');
  assert.equal(await page.evaluate(() => document.getAnimations().length),0);
  await elapse(1900);
  assert.ok(await page.isVisible('#warning'));
  assert.equal(await page.textContent('#force'),'Gust');
  await tap('m1'); assert.equal(await page.textContent('#next'),'Queued');
  await page.keyboard.down('KeyA'); await tap('pause'); await elapse(200);
  await tap('resume'); await page.keyboard.down('KeyA'); // OS auto-repeat, not a fresh press
  assert.equal(await page.getAttribute('#left','data-held'),'false');
  await page.keyboard.up('KeyA'); await elapse(100);
  assert.equal(await page.textContent('#instruction'),'Tap Crying');
  assert.equal(await page.textContent('#streak'),'2');
  assert.equal(await page.isVisible('#warning'),false);
  await page.close(); console.log('Reduced motion, early touch release, brace, pause and held key reset OK');
}
async function saves(browser) {
  const page = await browser.newPage({ viewport:{width:390,height:844}, hasTouch:true,isMobile:true });
  page.on('pageerror',e => errors.push(e.message));
  page.setDefaultTimeout(8000);
  const tap = id => page.locator('#'+id).tap();
  const gate = Promise.withResolvers();
  await page.route('**/main.js', async route => { await gate.promise; await route.continue(); });
  await page.route('**/sdk/labs.js', route => route.abort());
  await page.addInitScript(() => { window.AudioContext = class { constructor() { throw Error('unavailable'); } }; });
  await page.goto(origin,{ waitUntil:'commit' }); await tap('play'); gate.resolve();
  await page.waitForSelector('#hud'); await page.keyboard.down('KeyD'); await page.waitForSelector('#result');
  const best = await page.textContent('#total');
  await page.reload(); await page.waitForFunction(b => document.getElementById('best').textContent === b, best);
  await page.close(); console.log('Early PLAY, no SDK or Web Audio, local-only result and reload OK');
  const online = await browser.newPage({ hasTouch:true });
  online.setDefaultTimeout(8000); online.on('pageerror',e => errors.push(e.message));
  const click = id => online.locator('#'+id).tap();
  const scores = [];
  online.on('request', r => { if (r.url().endsWith('/scores') && r.method()==='POST') scores.push(r.url()); });
  await online.goto(origin); await online.waitForSelector('#labs-open',{state:'attached'});
  await click('scores'); await online.waitForSelector('#labs-feed:text("Live")');
  await click('labs-publish'); await click('labs-close'); await click('play'); await click('m2');
  await online.keyboard.down('KeyD'); await online.waitForSelector('#result'); await online.keyboard.up('KeyD');
  await click('upgrade'); await click('bank'); await click('back'); await click('scores');
  await online.waitForSelector('#labs-rows [data-mine=true]');
  await online.selectOption('#labs-category','streak-v1'); await online.waitForSelector('#labs-rows [data-mine=true]');
  assert.equal(await online.getAttribute('#labs-rows [data-mine=true]','data-score'),'1');
  await click('labs-progress'); await online.waitForSelector('#labs-current:text("Bank 1")');
  await online.reload(); await click('workshop'); await online.waitForSelector('#bank[data-level="1"]');
  assert.equal(scores.length,2); await online.close(); console.log('Both opt-in boards, one submission each, auto/1 and purchase reload OK');
}
for (const engine of process.env.WEBKIT ? [chromium,webkit] : [chromium]) {
  const browser = await engine.launch(engine === chromium ? { executablePath:process.env.CHROME } : {});
  try {
    for (const [w,h] of [[390,844],[375,667],[844,390],[667,375],[1280,800]]) await exercise(browser,w,h,engine===chromium);
    if (engine === chromium) { await timing(browser); await saves(browser); }
  } finally { await browser.close(); }
}
assert.deepEqual(errors, []);
