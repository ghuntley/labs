// Against serve-realtime with playwright-core on NODE_PATH. Set CHROME or WEBKIT
// to the browser executable. This meters samples, not the iPhone's physical route.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, test } from 'node:test';
const { chromium, webkit, devices } = createRequire(import.meta.url)('playwright-core');
const browser = process.env.WEBKIT
  ? await webkit.launch({ executablePath: process.env.WEBKIT })
  : await chromium.launch({ executablePath: process.env.CHROME, args: ['--enable-unsafe-swiftshader'] });
after(() => browser.close());

// Insert a unity analyser just before the speakers, after all game gains.
function meter() {
  const connect = AudioNode.prototype.connect, play = HTMLMediaElement.prototype.play;
  const start = AudioBufferSourceNode.prototype.start;
  window.tapes = 0;
  AudioBufferSourceNode.prototype.start = function (...args) {
    if (this.loop) window.tapes++;
    return start.apply(this, args);
  };
  HTMLMediaElement.prototype.play = function () {
    window.wav = this;
    return play.call(this);
  };
  AudioNode.prototype.connect = function (to, ...args) {
    if (!(this instanceof GainNode && to === this.context.destination)) return connect.call(this, to, ...args);
    const analyser = this.context.createAnalyser();
    analyser.fftSize = 4096;
    const samples = new Float32Array(analyser.fftSize);
    window.ctx = this.context;
    window.peak = 0;
    setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      for (const v of samples) window.peak = Math.max(window.peak, Math.abs(v));
    }, 20);
    connect.call(this, analyser);
    return connect.call(analyser, to);
  };
}

for (const game of ['lantern-pop', 'grand-theft-raccoon', 'raccoon-sudoku']) {
  test(`${game}: touch unlock, effects, music, master mute and restore`, async t => {
    const page = await browser.newPage({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
    t.after(() => page.close());
    page.setDefaultTimeout(12000);
    await page.addInitScript(meter);
    await page.route('**/sdk/labs.js', route => route.abort());
    await page.goto(`http://localhost:${process.env.PORT ?? 8766}/games/${game}/`);
    const river = game === 'lantern-pop', heist = game === 'grand-theft-raccoon';
    const tap = selector => page.tap(selector);
    const toggle = () => tap(river ? '#mute' : '#sound');
    const reset = () => page.evaluate(() => { window.peak = 0; });
    const audible = () => page.waitForFunction(() =>
      window.peak > 0.001 && ctx.state === 'running' && wav.loop && !wav.paused && wav.readyState >= 2);
    const muted = async () => {
      await page.waitForTimeout(250); // drain the analyser's previous sample window
      await reset();
      await page.waitForTimeout(500);
      assert.deepEqual(await page.evaluate(() => [peak, wav.paused]), [0, true]);
    };
    assert.equal(await page.evaluate(() => !!window.ctx || !!window.wav), false);
    await tap(river ? '#track' : heist ? '#play:enabled' : '#solo');
    if (!river && !heist) {
      await tap('#pause');
      await tap('#prefs');
      await page.selectOption('#music', '0');
      await tap('#settings .close');
      await tap('#resume');
    }
    await page.waitForTimeout(500);
    await reset();
    if (river) await page.keyboard.press('s');
    else await tap(heist ? '#honk' : '#notes');
    await audible();
    await toggle();
    if (river) {
      await tap('#track');
      await page.waitForFunction(() => tapes > 0); // even a late worker reply cannot override mute
    }
    await muted();
    await toggle();
    if (!river) {
      await tap('#pause');
      if (heist) await tap('#set-music');
      else {
        await tap('#prefs');
        await page.selectOption('#music', '2');
        await tap('#sfx');
        await tap('#settings .close');
      }
      await tap('#resume');
    }
    await page.waitForTimeout(850); // no button effects left; only music
    await reset();
    await audible();
    await toggle();
    await muted();
    await toggle();
    for (const type of ['visibilitychange', 'pageshow']) {
      await page.evaluate(async event => {
        await ctx.suspend();
        wav.pause();
        (event === 'pageshow' ? window : document).dispatchEvent(new Event(event));
      }, type);
      await reset();
      await audible();
    }
    if (river) assert.equal(await page.evaluate(() => tapes), 1);
  });
}
