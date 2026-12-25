import assert from 'node:assert/strict';
import { drive, errors, launch, phone, url } from './browser.mjs';

const browser = await launch();
try {
  for (const [w, h] of [[390, 844], [844, 390], [320, 568]]) {
    const { page, open, tap, center, touch, view } = await phone(browser, w, h);
    await open();
    // A software GPU can take longer than a whole turn to deliver two CDP
    // events. Don't ride off the ridge while checking simultaneous presses.
    await page.evaluate(async () => {
      const { Race } = await import('./js/main.js');
      const frame = Race.prototype.frame;
      Race.prototype.frame = function (now) {
        if (this.screen === 'play' && this.last) this.last = Math.max(this.last, now - 50);
        frame.call(this, now);
      };
    });
    await tap('help'); await page.waitForSelector('#guide[open]'); await tap('closeHelp');
    await tap('sound');
    assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'false');
    await tap('sound'); await tap('play'); await view('play');
    await page.waitForSelector('#hud[data-camera=pov]');
    await tap('camera'); await page.waitForSelector('#hud[data-camera=chase]');
    await tap('camera'); await page.waitForSelector('#hud[data-camera=pov]');
    for (const id of drive) {
      await center(id);
      assert.ok(await page.locator('#' + id).evaluate(b => {
        const rect = b.getBoundingClientRect();
        return rect.width >= 48 && rect.height >= 48 && getComputedStyle(b).touchAction === 'none';
      }));
    }
    assert.ok(await page.locator('#drive button').evaluateAll(buttons => {
      const boxes = buttons.map(b => b.getBoundingClientRect());
      return boxes.every((r, i) => r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight &&
        boxes.slice(i + 1).every(b => b.top >= r.bottom || b.bottom <= r.top || b.left >= r.right || b.right <= r.left));
    }), 'thumb targets fit and do not overlap');
    const left = { ...await center('left'), id: 7 }, tuck = { ...await center('tuck'), id: 9 };
    await touch('touchStart', left);
    await touch('touchStart', left, tuck);
    for (const key of ['left', 'tuck']) assert.equal(await page.getAttribute('#' + key, 'aria-pressed'), 'true');
    await touch('touchCancel');
    for (const key of ['left', 'tuck']) assert.equal(await page.getAttribute('#' + key, 'aria-pressed'), 'false');
    const pinch = (type, x) => touch(type, { id: 1, x: w / 2 - x, y: h / 2 }, { id: 2, x: w / 2 + x, y: h / 2 });
    await pinch('touchStart', 20); await pinch('touchMove', 67); await pinch('touchMove', 126); await touch('touchEnd');
    for (let i = 0; i < 2; i++) { await touch('touchStart', { x: w / 2, y: h / 2 }); await touch('touchEnd'); }
    assert.deepEqual(await page.evaluate(() => [visualViewport.scale, scrollX, scrollY]), [1, 0, 0]);
    assert.ok(await page.evaluate(() => ['gesturestart', 'gesturechange', 'gestureend', 'dblclick'].every(name =>
      !document.getElementById('scene').dispatchEvent(new Event(name, { bubbles: true, cancelable: true })))));
    await tap('tuck'); await tap('trick'); await tap('pause'); await view('paused');
    await tap('resume'); await view('play');
    await tap('pause'); await view('paused'); await tap('endRun'); await view('result');
    assert.equal(await page.textContent('#total'), await page.textContent('#meters'));
    assert.equal(await page.textContent('#score'), await page.textContent('#points'));
    await tap('again'); await view('play'); await tap('pause'); await view('paused');
    await tap('quit'); await view('title');
    await tap('ranking'); await page.waitForSelector('#labs-panel[open]');
    assert.deepEqual(await page.locator('#labs-category option').evaluateAll(opts => opts.map(o => o.value)), ['distance-v1', 'score-v2']);
    await tap('labs-progress'); await page.waitForSelector('#labs-checkpoints'); await tap('labs-close');
    await page.close();
    console.log(`ok: ${w}x${h} native taps, simultaneous steer/tuck, cancel, pinch, double tap, pause/resume and progress`);
  }
  {
    const { page, open, tap, touch, center, view } = await phone(browser, 390, 844);
    await open();
    // Drive the real frame loop at precise input boundaries, independent of
    // software GPU speed. Touch and key events still go through the browser.
    await page.evaluate(async () => {
      const { Race } = await import('./js/main.js');
      const { start, frame } = Race.prototype;
      Race.prototype.start = function () {
        start.call(this);
        this.frame = () => {};
        const hits = [], hit = this.audio.hit.bind(this.audio);
        this.audio.hit = kind => { hits.push(kind); hit(kind); };
        window.advance = ms => {
          while (ms > 0) {
            const dt = Math.min(ms, 500), now = performance.now();
            this.last = now - dt;
            frame.call(this, now);
            ms -= dt;
          }
          return { ...this.r, hits };
        };
      };
    });
    const advance = ms => page.evaluate(ms => window.advance(ms), ms);
    await tap('play'); await view('play');
    const tuck = { ...await center('tuck'), id: 3 }, trick = { ...await center('trick'), id: 5 };
    await touch('touchStart', tuck);
    assert.ok((await advance(350)).charge > 0.48);
    await touch('touchCancel');
    assert.equal((await advance(30)).air, 0);
    await touch('touchStart', tuck);
    const crouch = await advance(800);
    assert.ok(crouch.tuck && crouch.charge === 1 && !crouch.air);
    await touch('touchEnd');
    assert.ok((await advance(50)).air > 0);
    await touch('touchStart', trick);
    assert.equal((await advance(200)).trick, 'tailwhip');
    assert.equal((await advance(480)).trick, 'barspin');
    assert.match(await page.textContent('#callout'), /Tailwhip \+ Barspin×2\s+\+1,100/);
    await touch('touchEnd');
    const bank = await advance(870);
    assert.ok(!bank.air && bank.bank === 1100 && bank.hits.filter(k => k === 'bank').length === 1);
    assert.match(await page.textContent('#callout'), /Banked ×2/);
    await page.keyboard.down('Space'); await advance(50);
    await tap('pause'); await view('paused'); await tap('resume'); await view('play');
    await page.keyboard.up('Space');
    const resume = await advance(50);
    assert.ok(!resume.charge && !resume.air && !resume.pump && !resume.tuck);
    await advance(550); // automatic timber takeoff
    await touch('touchStart', tuck); await touch('touchStart', tuck, trick);
    assert.equal((await advance(440)).trick, 'frontflip');
    assert.match(await page.textContent('#cue'), /Frontflip/);
    await touch('touchEnd');
    const caught = await advance(1800);
    assert.ok(caught.bank === 550 && !caught.crash && !caught.combo.length);
    assert.equal(await page.evaluate(() => visualViewport.scale), 1);
    await page.close();
    console.log('ok: native preload, cancel, release, held trick chain, bank cue, paused Space and two-finger frontflip');
  }
  {
    const { page, tap, view } = await phone(browser, 375, 667);
    const gate = Promise.withResolvers();
    await page.route('**/js/main.js', async route => { await gate.promise; await route.continue(); });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'onLine', { value: false });
      Object.defineProperty(window, 'localStorage', { get() { throw Error('No storage'); } });
      AudioContext.prototype.resume = () => { throw Error('Audio unavailable'); };
      Array.prototype.at = undefined;
      // WebGL2 without float colour attachments must use the direct ACES path.
      const extension = WebGL2RenderingContext.prototype.getExtension;
      WebGL2RenderingContext.prototype.getExtension = function (name) {
        return name.startsWith('EXT_color_buffer') ? null : extension.call(this, name);
      };
    });
    await page.goto(url, { waitUntil: 'commit' });
    await page.waitForSelector('#play'); await tap('play');
    assert.equal(await page.textContent('#play'), 'Loading…');
    gate.resolve(); await view('play');
    await page.waitForFunction(() => Number(document.getElementById('meters').dataset.metres) > 20);
    assert.equal(await page.textContent('#live'), 'AI pacers');
    assert.equal(await page.locator('#dots b:not([hidden])').count(), 4);
    await tap('pause'); await view('paused'); await page.close();
    console.log('ok: early PLAY offline without float targets, audio, storage or Array.at, moving pacers');
  }
  {
    const { page, tap } = await phone(browser, 390, 844);
    await page.addInitScript(() => {
      if (sessionStorage.justTried) return;
      sessionStorage.justTried = '1';
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === 'webgl2' ? null : get.call(this, type, ...args);
      };
    });
    await page.goto(url); await page.waitForSelector('#notice');
    assert.equal(await page.textContent('#play'), 'Reload');
    await tap('play'); await page.waitForSelector('#scene[data-engine]');
    await tap('play'); await page.waitForSelector('#hud');
    await page.evaluate(() => document.getElementById('scene').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
    await page.waitForSelector('#notice');
    assert.equal(await page.textContent('#play'), 'Reload');
    await Promise.all([page.waitForEvent('load'), tap('play')]);
    await page.waitForSelector('#scene[data-engine]'); await tap('play'); await page.waitForSelector('#hud');
    await page.close();
    console.log('ok: unavailable WebGL 2 and context loss during play, native Reload and first tap recovery');
  }
  {
    const { page, open, tap, view } = await phone(browser, 390, 844);
    const posts = [], external = [];
    page.on('request', req => {
      if (new URL(req.url()).origin !== new URL(url).origin) external.push(req.url());
      if (req.method() === 'POST' && req.url().endsWith('/scores')) posts.push([req.url().split('/').slice(-2)[0], req.postDataJSON().score]);
    });
    await open(); await page.waitForSelector('#labs-open', { state: 'attached' });
    await tap('ranking'); await page.waitForSelector('#labs-panel[open]');
    await page.waitForFunction(() => document.getElementById('labs-feed').textContent === 'Live');
    await page.locator('#labs-publish').check(); await tap('labs-close');
    await page.evaluate(async () => {
      const { Race } = await import('./js/main.js');
      const start = Race.prototype.start;
      Race.prototype.start = function () { window.race = this; return start.call(this); };
    });
    await tap('play'); await view('play');
    await page.waitForFunction(() => Number(document.getElementById('meters').dataset.metres) > 60);
    await page.waitForFunction(() => document.getElementById('callout').textContent.includes('Big air'));
    // Seek through the real renderer, including very distant and negative
    // (behind the start) slots. Recycled buffers must have bounded residency.
    const info = await page.evaluate(async () => {
      const { racer } = await import('./js/race.js');
      const T = await import('./vendor/three.module.min.js');
      const v = race.view, media = new Set(), mapped = new Set(), result = [];
      const renderer = v.renderer, gl = renderer.getContext();
      v.draw(racer(33), [], true, 0);
      const lake = v.water.target, hdr = v.bloom.main;
      const pixels = new Uint8Array(lake.width * lake.height * 4);
      renderer.readRenderTargetPixels(lake, 0, 0, lake.width, lake.height, pixels);
      const reflected = new Set();
      for (let i = 0; i < pixels.length; i += 4) reflected.add(pixels[i]);
      const pipeline = renderer.shadowMap.type === T.PCFSoftShadowMap && !!v.sun.shadow.map &&
        renderer.toneMapping === T.ACESFilmicToneMapping && renderer.outputColorSpace === T.SRGBColorSpace &&
        hdr.texture.type === T.HalfFloatType && hdr.width === gl.drawingBufferWidth && hdr.height === gl.drawingBufferHeight &&
        Math.max(lake.width, lake.height) <= 384 && reflected.size > 32;
      // A slot can grow on the first pass, and its previously hidden meshes
      // upload on first visibility. All later passes must reuse the buffers.
      for (let pass = 0; pass < 3; pass++) {
        for (const s of [250, 2500, 10000, 50000]) v.draw(racer(s), [], false, 0);
        const ids = [];
        v.scene.traverse(m => {
          if (m.material?.map?.isCanvasTexture) media.add(m.material.map);
          if (m.material?.normalMap?.isDataTexture && m.material.normalMap.colorSpace === T.NoColorSpace &&
            m.material.roughnessMap === m.material.aoMap && m.material.aoMap?.isDataTexture) mapped.add(m.material.map);
          if (m.geometry) ids.push(m.geometry.id);
        });
        result.push([renderer.info.memory.geometries, renderer.info.memory.textures, ids,
          v.water.target.texture.uuid, v.bloom.main.texture.uuid, v.sun.shadow.map.texture.uuid]);
      }
      race.r = racer(50001);
      return { result, media: media.size, height: v.camera.position.y, z: v.camera.position.z,
        mapped: mapped.size, pipeline, restored: renderer.getRenderTarget() === null && gl.getError() === gl.NO_ERROR };
    });
    assert.ok(info.mapped >= 6 && info.pipeline && info.restored, 'linear relief maps, HDR/PCF, populated mirror and restored display');
    assert.ok(info.media >= 7 && Math.abs(info.z) < 2 && Math.abs(info.height) < 4);
    assert.deepEqual(info.result[1], info.result[2]);
    await page.waitForFunction(() => document.getElementById('meters').textContent.includes('50.') && !document.getElementById('record').hidden);
    assert.equal(posts.length, 0);
    await tap('pause'); await view('paused'); await tap('endRun'); await view('result');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('labs.skyspine.auto-v1')).data);
    assert.ok(saved.bestDistance >= 50000 && saved.bestScore >= 500000 && saved.runs === 1);
    await tap('boards'); await page.waitForSelector('#labs-panel[open]');
    // This sheet is bottom anchored. Wait for the live rows to arrive (and
    // move its header) before measuring the native close target.
    await page.waitForSelector(`#labs-rows li[data-mine="true"][data-score="${saved.bestDistance}"]`);
    await page.waitForFunction(() => document.getElementById('labs-receipt').textContent === 'Run recorded');
    await tap('labs-close'); await page.waitForSelector('#labs-panel', { state: 'hidden' });
    await tap('home'); await view('title');
    assert.deepEqual(posts.sort(), [['distance-v1', saved.bestDistance], ['score-v2', saved.bestScore]]);
    assert.deepEqual(external, []);
    await page.close(); console.log('ok: procedural maps, bounded GPU buffers, far rebase, private split and one publish per endless board');
  }
  assert.deepEqual(errors, []);
  console.log('zero page or console errors');
} finally { await browser.close(); }
