// Browser regression tests, alongside (not instead of) Bombadil. Run serve-realtime, then:
// tmp=$(mktemp -d); npm install --prefix "$tmp" playwright-core@1.56.1
// NODE_PATH="$tmp/node_modules" node tests/rambo/touch.mjs [port]
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = `http://localhost:${Number(process.argv[2]) || 8766}/games/rambo/`;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--enable-unsafe-swiftshader'] });

async function test(name, run, width = 390, height = 844) {
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 3,
  });
  const cdp = await page.context().newCDPSession(page);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const open = async () => {
    await page.goto(url, { waitUntil: 'commit' });
    await page.waitForSelector('#play');
  };
  // Never auto-scroll or use DOM click(). Exercise hit testing and the browser's
  // trusted touch -> pointer -> click synthesis, including a tap spanning reflow.
  const center = selector =>
    page.locator(selector).evaluate(el => {
      const { x, y, width, height } = el.getBoundingClientRect();
      const point = { x: x + width / 2, y: y + height / 2 };
      if (!el.contains(document.elementFromPoint(point.x, point.y))) throw Error(`Blocked target: ${el.id}`);
      return point;
    });
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const tap = async target => {
    await touch('touchStart', typeof target === 'string' ? await center(target) : target);
    await touch('touchEnd');
  };
  const playing = async () => {
    await page.waitForSelector('body[data-screen=play] #hud');
    assert.match(await page.textContent('#enemies'), /hostiles/);
    assert.equal(await page.evaluate(() => visualViewport.scale), 1);
    // Sample in the same frame as the game, before the drawing buffer clears.
    const colors = await page.evaluate(
      () =>
        new Promise(resolve => {
          requestAnimationFrame(() => {
            const gl = document.getElementById('scene').getContext('webgl2');
            const sample = new Uint8Array(16 * 16 * 4);
            gl.readPixels(80, 80, 16, 16, gl.RGBA, gl.UNSIGNED_BYTE, sample);
            resolve(new Set(sample).size);
          });
        })
    );
    assert.ok(colors > 3, 'expected a nonblank scene behind the HUD');
  };
  try {
    await run({ page, open, tap, touch, center, playing });
    assert.deepEqual(errors, []);
    console.log('ok', name);
  } finally {
    await page.close();
  }
}

async function hold(page, path) {
  const gate = Promise.withResolvers();
  await page.route(path, async route => {
    await gate.promise;
    await route.continue();
  });
  return gate.resolve;
}

async function combat({ page, open, tap, touch, center, playing }) {
  await open();
  await page.waitForSelector('#labs-open');
  await tap('#labs-open');
  await tap('#labs-progress');
  await page.waitForSelector('#labs-checkpoints');
  await tap('#labs-close');
  await tap('#help');
  assert.match(await page.textContent('#guide'), /3 Chainsaw/);
  await tap('#guide .icon.close');
  await tap('#play');
  await page.waitForSelector('#shield');
  assert.equal(await page.textContent('#hp'), '100');
  await playing();
  await tap('#switch');
  await page.waitForFunction(() => document.getElementById('mag').textContent === '8');
  await tap('#puff');
  await page.waitForSelector('#puff:disabled');
  await tap('#fire');
  await page.waitForFunction(() => Number(document.getElementById('ammo').textContent) < 8);
  assert.ok(await page.isHidden('#shield'));
  await tap('#switch');
  await page.waitForFunction(() => document.getElementById('ammo').textContent === 'INF');
  assert.equal(await page.textContent('#weapon'), 'Chainsaw');
  assert.ok(await page.isVisible('#saw'));
  assert.ok(await page.isHidden('#capacity'));
  await touch('touchStart', await center('#fire'));
  await page.waitForFunction(() => document.getElementById('ammo').textContent === 'REV');
  await touch('touchEnd');
  await page.waitForFunction(() => document.getElementById('ammo').textContent === 'INF');
  await tap('#switch');
  await page.waitForFunction(() => document.getElementById('mag').textContent === '100');
  assert.equal(await page.textContent('#ammo'), '100');
  await tap('#pause');
  await page.waitForSelector('#paused');
  await tap('#resume');
  await playing();
}

try {
  for (const [w, h] of [
    [390, 844],
    [375, 667],
    [430, 932],
    [844, 390],
  ]) {
    await test(`${w}x${h} menus, play and combat`, combat, w, h);
  }

  await test('motion follows the system until changed by touch, including from pause', async ({ page, open, tap, playing }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open();
    await page.waitForSelector('body[data-reduced=true]');
    await tap('#help');
    assert.equal(await page.getAttribute('#reduce', 'aria-pressed'), 'true');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.waitForSelector('#reduce[aria-pressed=false]');
    await tap('#reduce');
    assert.equal(await page.textContent('#reduce-state'), 'On');
    await page.reload();
    await page.waitForSelector('body[data-reduced=true]');
    assert.ok(await page.isHidden('#embers'));
    await tap('#play');
    await playing();
    assert.ok(await page.isHidden('#hitmark'));
    await tap('#pause');
    await tap('#bindings');
    await tap('#reduce');
    assert.equal(await page.textContent('#reduce-state'), 'Off');
    await tap('#close-guide');
    await tap('#resume');
    await playing();
    assert.ok(await page.isVisible('#hitmark'));
  });

  await test('swap and fire while steering, then cancel', async ({ page, open, tap, touch, center, playing }) => {
    await open();
    await tap('#play');
    await playing();
    const stick = { ...(await center('#stick')), id: 1 };
    stick.x += 20;
    await touch('touchStart', stick);
    await touch('touchStart', stick, { ...(await center('#switch')), id: 2 });
    await page.waitForFunction(() => document.getElementById('mag').textContent === '8');
    await touch('touchEnd');
    await touch('touchStart', stick);
    await touch('touchStart', stick, { ...(await center('#fire')), id: 3 });
    await page.waitForSelector('#fire.held');
    await page.waitForFunction(() => Number(document.getElementById('ammo').textContent) < 8);
    await touch('touchCancel');
    await page.waitForSelector('#fire:not(.held)');
    assert.equal(await page.locator('#stick i').evaluate(el => el.style.transform), '');
  });

  await test('saw under a second thumb breaks protection, cancels and survives a checkpoint', async ({ page, open, tap, touch, center }) => {
    await open();
    await page.waitForSelector('#labs-open');
    await tap('#play');
    await page.waitForSelector('#shield');
    await page.keyboard.press('3');
    await page.waitForSelector('#saw');
    // Measure before the restart so even slow software GL has the full
    // shield window for the trusted simultaneous input.
    const stick = { ...(await center('#stick')), id: 1 };
    const fire = { ...(await center('#fire')), id: 2 };
    await tap('#pause');
    await tap('#quit');
    await page.waitForSelector('#again');
    await page.evaluate(() => {
      document.getElementById('fire').addEventListener('pointerdown', e => {
        window.protectedTap = e.isTrusted && !e.isPrimary && !document.getElementById('shield').hidden &&
          document.getElementById('ammo').textContent === 'INF';
      }, { once: true });
    });
    await tap('#again');
    await page.waitForSelector('#shield');
    await touch('touchStart', stick);
    await touch('touchStart', stick, fire);
    assert.ok(await page.evaluate(() => window.protectedTap));
    await page.waitForFunction(() => document.getElementById('ammo').textContent === 'REV');
    assert.ok(await page.isHidden('#shield'));
    await touch('touchCancel');
    await page.waitForFunction(() => document.getElementById('ammo').textContent === 'INF');
    assert.equal(await page.textContent('#weapon'), 'Chainsaw');
  });

  await test('pinching the scene cannot zoom the page', async ({ page, open, tap, touch, playing }) => {
    await open();
    await tap('#play');
    await playing();
    const pinch = (type, dx) => touch(type, { id: 1, x: 150 - dx, y: 350 }, { id: 2, x: 260 + dx, y: 350 });
    await pinch('touchStart', 0);
    for (let dx = 20; dx <= 100; dx += 20) await pinch('touchMove', dx);
    await touch('touchEnd');
    await playing();
  });

  await test('panel appearing mid-tap does not move PLAY', async ({ page, open, touch, center, playing }) => {
    const release = await hold(page, '**/sdk/labs.js');
    await open();
    const point = await center('#play');
    await touch('touchStart', point);
    release();
    await page.waitForSelector('#labs-open');
    assert.deepEqual(await center('#play'), point);
    await touch('touchEnd');
    await playing();
  });

  for (const file of ['main', 'engine']) {
    await test(`double tap before ${file}.js arrives`, async ({ page, open, tap, center, playing }) => {
      const release = await hold(page, `**/${file}.js`);
      await open();
      const point = await center('#play');
      await tap(point);
      await tap(point);
      assert.match(await page.textContent('#play'), /Deploying/);
      release();
      await playing();
    });
  }

  await test('warm import fails, first PLAY fetches a fresh copy', async ({ page, open, tap, playing }) => {
    await page.route('**/engine.js', route => route.abort());
    await open();
    await tap('#play');
    await playing();
  });

  for (const file of ['main.js', 'world.js']) {
    await test(`failed ${file} offers a working reload`, async ({ page, open, tap, playing }) => {
      const path = `**/${file}`;
      await page.route(path, route => route.abort());
      await open();
      if (file === 'world.js') {
        await tap('#play');
        await page.waitForSelector('#notice');
        await tap('#play'); // Retry in place first, even on browsers caching a failed dependency.
      }
      await page.waitForFunction(() => document.getElementById('play').textContent.includes('Reload'));
      assert.ok(await page.isVisible('#notice'));
      await page.unroute(path);
      await Promise.all([page.waitForEvent('domcontentloaded'), tap('#play')]);
      await tap('#play');
      await playing();
    });
  }

  await test('timeout unlocks the menu and ignores the late response', async ({ page, open, tap, playing }) => {
    const release = await hold(page, '**/engine.js');
    await open();
    await tap('#play');
    await page.waitForSelector('#menu[inert]');
    await page.waitForSelector('#notice');
    assert.match(await page.textContent('#notice'), /download failed/i);
    await tap('#play');
    await playing();
    await tap('#pause');
    await page.waitForSelector('#paused');
    const loaded = page.waitForResponse('**/engine.js');
    release();
    await (await loaded).finished();
    assert.equal(await page.getAttribute('body', 'data-screen'), 'paused');
  });

  await test('audio resume can throw synchronously on PLAY', async ({ page, open, tap, playing }) => {
    await page.addInitScript(() => {
      AudioContext.prototype.resume = () => {
        window.interrupted = true;
        throw new Error('Audio interrupted');
      };
    });
    await open();
    await page.waitForSelector('#labs-open');
    await tap('#mute'); // Create the context before PLAY tries to resume it.
    await tap('#play');
    await playing();
    assert.ok(await page.evaluate(() => window.interrupted));
  });

  await test('optional modules can be offline', async ({ page, open, tap, playing }) => {
    await page.route(/\/(audio|net|progress)\.js$/, route => route.abort());
    await open();
    await tap('#play');
    await playing();
    await page.keyboard.press('3');
    await page.waitForSelector('#saw');
    await tap('#fire');
    await page.waitForFunction(() => document.getElementById('ammo').textContent === 'REV');
    await tap('#pause');
    await tap('#quit');
    await page.waitForSelector('#results');
  });

  await test('canvas allocation can recover, and the minimap is optional', async ({ page, open, tap, playing }) => {
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        if (type === '2d' && (!window.retry || this.id === 'map')) return null;
        return get.call(this, type, ...args);
      };
    });
    await open();
    await tap('#play');
    await page.waitForSelector('#notice');
    assert.match(await page.textContent('#notice'), /Could not start 3D/);
    await page.evaluate(() => (window.retry = true));
    await tap('#play');
    await playing();
    assert.ok(await page.isHidden('#map'));
  });

  await test('WebGL failure is readable and does not intercept the retry', async ({ page, open, tap, playing }) => {
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        if (type === 'webgl2' && !window.retry) return null;
        return get.call(this, type, ...args);
      };
    });
    await open();
    await tap('#play');
    await page.waitForSelector('#notice');
    assert.match(await page.textContent('#notice'), /WebGL 2/);
    const visibleAndUnlocked = await page.evaluate(() => {
      window.retry = true;
      const banner = document.getElementById('notice');
      const r = banner.getBoundingClientRect();
      banner.style.pointerEvents = 'auto'; // probe actual paint order
      const top = document.elementFromPoint(r.left + 5, r.top + 5) === banner;
      banner.style.pointerEvents = '';
      const locked = document.querySelector('#menu[inert], #play[aria-busy]');
      return top && r.top >= 0 && r.bottom <= innerHeight && !locked;
    });
    assert.ok(visibleAndUnlocked);
    await tap('#play');
    await playing();
  });

  await test('a real shader link error returns to a retryable title', async ({ page, open, tap, playing }) => {
    await page.addInitScript(() => {
      const gl = WebGL2RenderingContext.prototype;
      const source = gl.shaderSource;
      gl.shaderSource = function (shader, code) {
        if (code.includes('uniform sampler2D frame;')) {
          gl.shaderSource = source;
          code = 'invalid GLSL';
        }
        source.call(this, shader, code);
      };
    });
    await open();
    await tap('#play');
    await page.waitForSelector('#notice');
    assert.match(await page.textContent('#notice'), /Could not start 3D/);
    await tap('#play');
    await playing();
  });
} finally {
  await browser.close();
}
