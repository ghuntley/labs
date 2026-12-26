// Run separately against serve-realtime with CHROME and playwright-core on NODE_PATH.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright-core");
const url = process.env.IBIS_URL ?? "http://localhost:8766/games/ibis/";
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];

async function exercise(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, isMobile: true });
  page.setDefaultTimeout(5000);
  page.on("pageerror", error => errors.push(error.message));
  const client = await page.context().newCDPSession(page);
  const send = (type, ...touchPoints) => client.send("Input.dispatchTouchEvent", { type, touchPoints });
  const tap = id => page.locator("#" + id).tap();
  const screen = mode => page.waitForSelector(`body[data-state=${mode}]`);
  const sdk = Promise.withResolvers();
  await page.route("**/sdk/labs.js", async route => { await sdk.promise; await route.continue(); });
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    window.touches = [];
    for (const type of ["touchstart", "touchend", "click"]) document.addEventListener(type, e => {
      if (e.composedPath().includes(document.getElementById("play"))) window.touches.push([type, e.defaultPrevented]);
    });
  });
  const play = await page.locator("#play").boundingBox();
  await send("touchStart", { x: play.x + play.width / 2, y: play.y + play.height / 2, id: 1 });
  sdk.resolve();
  await page.waitForSelector("#labs-open", { state: "attached" });
  await send("touchEnd");
  await screen("play");
  assert.deepEqual(await page.evaluate(() => window.touches), [["touchstart", false], ["touchend", false], ["click", false]]);

  const pads = await page.locator("#touch button").evaluateAll(list => Object.fromEntries(list.map((b, i) => {
    const r = b.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    if (r.left < 0 || r.right > innerWidth || r.bottom > innerHeight || r.width < 44 || r.height < 44 ||
        !b.contains(document.elementFromPoint(x, y))) throw Error("Unreachable " + b.dataset.act);
    return [b.dataset.act, { x, y, id: i + 1 }];
  })));
  await send("touchStart", pads.right);
  await send("touchStart", pads.right, pads.flap);
  assert.equal(await page.locator("#touch .on").count(), 2);
  await send("touchCancel");
  assert.equal(await page.locator("#touch .on").count(), 0);
  for (const act of ["left", "tuck", "peck", "peck", "honk"]) {
    await send("touchStart", pads[act]);
    await send("touchEnd");
  }
  await page.waitForSelector("#honk-state:not(:empty)");
  const pinch = (type, radius) => send(type, ...[-1, 1].map((sign, id) => ({ id, x: width / 2 + radius * sign, y: height / 2 })));
  await pinch("touchStart", 20);
  await pinch("touchMove", 65);
  await pinch("touchMove", 105);
  await send("touchEnd");
  for (let i = 0; i < 2; i++) await page.touchscreen.tap(width / 2, height / 2);
  assert.equal(await page.evaluate(() => visualViewport.scale), 1);
  await tap("pause-btn");
  await screen("paused");
  await tap("pause-reduce");
  await tap("resume");
  await screen("play");
  assert.equal(await page.locator("#touch .on").count(), 0);
  await tap("pause-btn");
  await tap("quit");
  await screen("menu");
  assert.ok(await page.locator("#reduce-motion").isChecked());
  await tap("reduce-motion");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForSelector('body[data-reduced="true"]');
  assert.ok(await page.locator("#reduce-motion").isChecked());
  await page.close();
  console.log(`${width}×${height}: touch start, simultaneous pads, cancel, zoom, pause and motion OK`);
}

try {
  for (const [w, h] of [[390, 844], [320, 568], [844, 390]]) await exercise(w, h);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
