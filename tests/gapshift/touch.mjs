import assert from 'node:assert/strict';
import { launch, open, errors } from './browser.mjs';

const browser = await launch();
try {
  for (const [w,h] of [[390,844], [844,390], [320,568]]) {
    const { page, tap, touch, view, center } = await open(browser, w, h);
    await page.evaluate(() => {
      // Capture checks can outlast an unattended run under software WebGL.
      // Keep the bike at the start only during the input/layout checks.
      const frame = ride.frame.bind(ride);
      let camera;
      ride.frame = now => {
        if (ride.screen === 'play' && ride.last && camera === ride.chase) return;
        camera = ride.chase;
        ride.last = 0;
        frame(now);
      };
      window.unfreeze = () => { ride.frame = frame; };
      window.events = [];
      for (const t of ['touchstart','touchmove','touchend']) document.addEventListener(t, e => {
        const target = e.composedPath().find(n => n.id && ['stick','tuck','flip','trick','play','camera','pause'].includes(n.id));
        if (target) events.push([target.id, t, e.defaultPrevented]);
      });
    });
    await tap('help'); await page.waitForSelector('#guide[open]');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForSelector('body[data-motion=reduced]');
    assert.ok(await page.isChecked('#reduceMotion') && await page.isDisabled('#reduceMotion'));
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.waitForSelector('body[data-motion=full]');
    await page.locator('#guide .motion').tap();
    await page.waitForSelector('body[data-motion=reduced]');
    await tap('closeHelp');
    await tap('ranking'); await page.waitForSelector('#board[open]'); await tap('closeBoard');
    await tap('sound'); assert.equal(await page.getAttribute('#sound','aria-pressed'), 'false');
    await tap('sound'); await tap('play'); await view('play');
    assert.equal(await page.getAttribute('#hud','data-camera'), 'pov');
    const ids = ['stick','tuck','flip','trick'];
    const points = await Promise.all(ids.map(async (id, i) => ({ id:i+1, ...await center(id) })));
    const geometry = await page.evaluate(ids => ids.map(id => {
      const n = document.getElementById(id), r = n.getBoundingClientRect();
      return [r.left >= 0 && r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth, getComputedStyle(n).touchAction];
    }), ids);
    assert.ok(geometry.every(([inside,action]) => inside && action === 'none'));
    await touch('touchStart', ...points);
    await touch('touchMove', ...points.map((p,i) => ({...p, x:p.x+(i ? -13 : 17), y:p.y-7})));
    await page.waitForFunction(() => ride.input.keys.steer > 0 && ride.input.keys.stickY < 0);
    const held = await page.evaluate(() => {
      const { steer, stickY, tuck, flip, trick } = ride.input.keys;
      return { steer, stickY, tuck, flip, trick };
    });
    assert.ok(held.steer > 0.15 && held.steer < 0.9 && held.stickY < 0 && held.tuck && held.flip && held.trick);
    await touch('touchEnd');
    assert.ok(await page.evaluate(() => !ride.input.keys.steer && !ride.input.keys.stickY &&
      !ride.input.keys.tuck && !ride.input.keys.flip && !ride.input.keys.trick && !document.getElementById('knob').style.transform));
    await touch('touchStart', points[0]); await touch('touchCancel');
    await tap('camera'); await page.waitForSelector('#hud[data-camera=chase]');
    await tap('pause'); await view('paused');
    assert.ok(await page.isChecked('#pauseMotion'));
    await page.locator('#paused .motion').tap();
    await page.waitForSelector('body[data-motion=full]');
    assert.equal(await page.isChecked('#reduceMotion'), false);
    await tap('resume'); await view('play');
    const events = await page.evaluate(() => window.events);
    for (const id of ids) for (const type of ['touchstart','touchmove','touchend']) {
      assert.ok(events.some(([key,t]) => key === id && t === type), `${id} ${type}`);
    }
    for (const id of ['camera','play','pause']) {
      assert.ok(events.some(([key]) => key === id));
      assert.ok(!events.some(([key,,cancelled]) => key === id && cancelled));
    }
    assert.ok(events.some(([,t,cancelled]) => t === 'touchmove' && cancelled));
    assert.deepEqual(await page.evaluate(() => ['gesturestart','gesturechange','gestureend'].map(type =>
      !document.querySelector('canvas').dispatchEvent(new Event(type,{bubbles:true,cancelable:true})))), [true,true,true]);
    const pinch = (type, dx) => touch(type, {id:1, x:w/2-dx, y:h/2}, {id:2, x:w/2+dx, y:h/2});
    await pinch('touchStart', 18); await pinch('touchMove', 62); await pinch('touchMove', 120); await touch('touchEnd');
    for (let i = 0; i < 2; i++) { await touch('touchStart', {x:w/2, y:h/2}); await touch('touchEnd'); }
    assert.deepEqual(await page.evaluate(() => [visualViewport.scale, scrollX, scrollY]), [1, 0, 0]);
    if (w === 390) {
      // Start a real towed run after the four-way chord. Release on the
      // actual green signal and keep Trick held across the launch lip.
      await tap('pause'); await page.evaluate(() => window.unfreeze());
      await tap('restart'); await view('play');
      await touch('touchStart', points[1]);
      await page.waitForFunction(() => ride.r.tow && ride.r.charge === 1);
      // Observe each rendered frame; selector polling can sleep through a
      // large fraction of the actual release window.
      const green = () => page.waitForFunction(() => ride.r.green && !!document.querySelector('#tuck.go'));
      await green();
      await touch('touchEnd'); await touch('touchStart', points[3]);
      await page.waitForFunction(() => ride.r.cleared || ride.r.crash);
      await touch('touchEnd');
      const result = await page.evaluate(() => [ride.r.cleared,ride.r.bonus,ride.r.reason]);
      assert.deepEqual(result, [1, 'Tunnel stunt','']);
      // The identical input without a release must stay on the rope, even
      // after the cue expires. A held touch can no longer jump for us.
      await tap('pause'); await view('paused'); await tap('restart'); await view('play');
      await touch('touchStart', points[1]);
      await green();
      await page.waitForFunction(() => ride.r.tow && !ride.r.green && ride.r.error < 0 && !ride.r.armed);
      await view('result'); await touch('touchEnd');
      assert.equal(await page.textContent('#gates'), '0');
      assert.equal(await page.textContent('#releaseNote'), 'Held past the lip');
      assert.match(await page.textContent('#reason'), /strike|Bulkhead/);
    }
    assert.deepEqual(errors, []);
    console.log(`${w}×${h} real four-touch start/move/end, cancellation, camera, menus, no zoom or errors`);
    await page.context().close();
  }
} finally { await browser.close(); }
