// Use serve-realtime, CHROME from devenv and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
export const url = process.env.GAPSHIFT_URL || 'http://localhost:8766/games/gapshift/';
export const launch = () => chromium.launch({ executablePath: process.env.CHROME,
  args: ['--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
export const errors = [];
export async function open(browser, width, height, live = false) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.goto(url + (live ? '' : '?demo=1'));
  await page.waitForSelector('#scene[data-engine=webgl2]');
  await page.evaluate(async () => { window.ride = (await import('./js/main.js')).game; });
  const cdp = await page.context().newCDPSession(page);
  const center = id => page.locator('#' + id).evaluate(n => {
    const box = n.getBoundingClientRect(), x = box.x + box.width / 2, y = box.y + box.height / 2;
    if (box.width < 44 || box.height < 44 || !n.contains(document.elementFromPoint(x, y))) throw Error(`Unreachable ${n.id}`);
    return { x, y };
  });
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const tap = async id => {
    // Wait for the previous tap's native click and pressed-scale transition.
    // CDP can acknowledge touchEnd before either on a busy renderer.
    await page.waitForFunction(id => {
      const button = document.getElementById(id), r = button.getBoundingClientRect();
      return r.width >= 44 && r.height >= 44 && button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }, id);
    await page.evaluate(id => {
      window.tapped = null;
      document.getElementById(id).addEventListener('click', e => { if (e.isTrusted) window.tapped = id; }, {once:true});
    }, id);
    await touch('touchStart', await center(id)); await touch('touchEnd');
    await page.waitForFunction(id => window.tapped === id, id);
  };
  const view = screen => page.waitForSelector(`body[data-screen="${screen}"]`);
  assert.equal(await page.locator('#brake,#left,#right,#hop').count(), 0);
  return { page, cdp, center, touch, tap, view };
}
