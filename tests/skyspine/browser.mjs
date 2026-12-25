// Run serve-realtime first. Install playwright-core outside the checkout and
// point NODE_PATH at its node_modules. CHROME comes from the devenv shell.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
export const url = process.env.SKYSPINE_URL || 'http://localhost:8766/games/skyspine/';
export const launch = () => chromium.launch({ executablePath: process.env.CHROME, args: ['--enable-unsafe-swiftshader'] });
export const errors = [];
export const drive = ['stick', 'flip', 'trick', 'tuck'];
export async function phone(browser, width, height) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  const cdp = await page.context().newCDPSession(page);
  const center = id => page.locator('#' + id).evaluate(node => {
    const r = node.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    if (r.width < 44 || r.height < 44 || !node.contains(document.elementFromPoint(x, y))) throw Error(`Unreachable: ${node.id}`);
    return { x, y };
  });
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const tap = async id => { await touch('touchStart', await center(id)); await touch('touchEnd'); };
  const view = screen => page.waitForSelector(`body[data-screen="${screen}"]`);
  async function open() {
    await page.goto(url);
    await page.waitForSelector('#scene[data-engine]');
    assert.equal(await page.locator('#title .primary').count(), 1);
    assert.match(await page.textContent('#title .facts'), /Endless ridge.*Big air.*1 km splits/);
    assert.equal(await page.locator('#endRun').count(), 1);
    assert.equal(await page.locator('#room,#solo,#multi,#invite,#code,#hop,#left,#right,#brake').count(), 0);
    assert.equal(await page.locator('[id="flip"]').count(), 1);
    assert.deepEqual(await page.locator('#stick,#drive button').evaluateAll(buttons => buttons.map(b => b.id)), drive);
    assert.equal(await page.locator('#flip use').getAttribute('href'), '#flipIcon');
    assert.doesNotMatch(await page.textContent('#game'), /brak|drift/i);
  }
  return { page, center, touch, tap, view, open };
}
