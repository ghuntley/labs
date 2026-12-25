import assert from 'node:assert/strict';
import { errors, launch, phone } from './browser.mjs';

// Three separate cookie jars and actual ridge-v1 sockets. Stage a pack just
// before 50 km, then let the regular fixed-step loop carry it over the rebase.
const browsers = await Promise.all([launch(), launch(), launch()]);
try {
  const racers = await Promise.all(browsers.map(b => phone(b, 648, 390)));
  await Promise.all(racers.map(async ({ page, open, tap }, i) => {
    await open();
    await page.waitForSelector('#labs-open', { state: 'attached' });
    await page.evaluate(async index => {
      const { Race } = await import('./js/main.js');
      const { CHUNK, sector, origin } = await import('./js/course.js');
      const { racer } = await import('./js/race.js');
      const { start, frame } = Race.prototype;
      Race.prototype.start = function () {
        window.race = this;
        start.call(this);
        this.r = racer(49964 - 7 * index);
        this.bots.forEach(b => { b.s += this.r.s; });
        this.split = 49;
        window.seam = origin(sector(50_000)).z;
        window.draws = [];
        const view = this.view;
        view.scene.onAfterRender = (renderer, scene, camera) => {
          if (camera !== view.camera && camera !== view.rear) return;
          const visible = view.rivals.filter(r => r.remote && r.root.visible && r.renderedBy === camera);
          const combo = visible.some(r => Math.cos(r.turn.rotation.x) < -0.95 && Math.cos(r.frame.rotation.y) < -0.95 &&
            !r.fork.rotation.y && r.frame.children[0].parent === r.frame);
          const cork = visible.some(r => Math.cos(r.turn.rotation.z) < -0.95 && Math.cos(r.turn.rotation.y) < -0.95 &&
            r.arms.every(arm => arm.wrist.y > 1.6));
          draws.push({ count: visible.length, combo, cork, rear: camera === view.rear, s: this.r.s, origin: view.base.z,
            z: view.camera.position.z, active: this.peers.size, sector: Math.floor(this.r.s / CHUNK) });
          for (const rig of view.rivals) rig.renderedBy = null;
        };
      };
      Race.prototype.frame = function (now) {
        // Bound the test clock, not the production physics. Separate software
        // GPU processes can run at very different rates. Regroup after the
        // seam so the observer has a full frame with both peers in range.
        if (!window.roll || Date.now() < roll || (!window.free && this.r?.s >= 50011 - index * 5)) this.last = 0;
        else if (!window.free && this.last) this.last = now - Math.min(140, now - this.last);
        frame.call(this, now);
        for (const rig of this.view.rivals) {
          // Count articulated frame meshes actually submitted to each camera,
          // not just received packets, markers or offscreen scene objects.
          rig.frame.onAfterRender = (renderer, scene, camera) => {
            if (!rig.remote || !rig.root.visible) return;
            const projected = rig.root.position.clone(); projected.y += 0.98; projected.project(camera);
            if (Math.abs(projected.x) < 1 && Math.abs(projected.y) < 1 && Math.abs(projected.z) < 1) rig.renderedBy = camera;
          };
        }
      };
    }, i);
    await tap('play');
  }));
  const live = ({ page }) => page.waitForFunction(() => document.querySelector('#live').textContent === 'Live · 3 racers' &&
    race.peers.size === 2 && race.view.rivals.filter(r => r.remote && r.root.visible).length === 2);
  await Promise.all(racers.map(live));
  const [leader, middle, back] = racers;
  const projected = ({ page }, rear, after) => page.waitForFunction(({ rear, after }) => draws.some(d => d.rear === rear &&
    d.active === 2 && d.count === 2 && (after ? d.origin <= seam && d.s >= 50000 : d.s < 50000)), { rear, after });
  await Promise.all([projected(leader, true, false), projected(back, false, false)]);
  assert.ok(await leader.page.isVisible('#rear'));
  assert.match(await leader.page.textContent('#trailing'), /\+1$/);
  assert.ok(await back.page.evaluate(() => race.view.rivals.filter(r => r.remote && !r.tag.hidden).length === 2));
  const epoch = Date.now() + 900;
  await Promise.all(racers.map(({ page }) => page.evaluate(t => { window.roll = t; }, epoch)));
  await Promise.all([projected(leader, true, true), projected(back, false, true)]);
  for (const { page } of racers) {
    assert.equal(await page.locator('#dots b:not([hidden])').count(), 4);
    assert.ok(await page.evaluate(() => draws.every(d => Math.abs(d.z) < 130) &&
      race.r.v > 0 && race.r.s > 49950 && race.peers.size === 2));
  }
  // Start each move at a different tick so the two animations peak together.
  // Freeze the test clock there until both observers submit the actual meshes.
  for (const kind of ['combo', 'cork']) {
    if (kind === 'cork') await leader.page.evaluate(() => { race.r.s += 4; });
    await middle.page.evaluate(async kind => {
      const { racer, step, tricks } = await import('./js/race.js');
      const flip = kind === 'combo' ? 'backflip' : 'corkLeft', stunt = kind === 'combo' ? 'tailwhip' : 'noHander';
      const r = race.r = Object.assign(racer(race.r.s), { air: 0.1, vy: 2, v: 5 });
      const ticks = Math.round(tricks[flip].duration * 60), delay = ticks - Math.round(tricks[stunt].duration * 60);
      for (let i = 0; i < ticks; i++) step(r, {
        flipTap: !i && { steer: kind === 'cork' ? -1 : 0 },
        trickTap: i === delay && { stickY: kind === 'cork' ? 1 : 0 },
      }, 1 / 120);
      if (r.flip !== flip || r.trick !== stunt) throw Error('Missing aerial combo');
    }, kind);
    await Promise.all([leader.page.waitForFunction(k => draws.some(d => d[k] && d.rear), kind),
      back.page.waitForFunction(k => draws.some(d => d[k] && !d.rear), kind)]);
  }
  await Promise.all(racers.map(({ page }) => page.evaluate(() => { window.free = true; })));
  console.log('ok: live Backflip + Tailwhip and 360 Cork + No-Hander ahead and in the rear camera across 50 km');
  await leader.tap('pause'); await leader.view('paused');
  await middle.page.waitForFunction(() => race.peers.size === 1 && document.querySelector('#live').textContent === 'Live · 2 racers');
  assert.equal(await middle.page.locator('#dots b:not([hidden])').count(), 4);
  const distance = await back.page.evaluate(() => race.r.s);
  await leader.tap('resume'); await leader.view('play');
  await Promise.all(racers.map(({ page }) => page.waitForFunction(() =>
    document.querySelector('#live').textContent === 'Live · 3 racers' && [...race.peers.values()].every(p => p.samples.length > 0))));
  assert.ok(await back.page.evaluate(() => race.r.s) > distance);
  assert.deepEqual(errors, []);
  console.log('ok: live pause, pacer replacement and rejoin without resetting other riders');
} finally {
  await Promise.all(browsers.map(b => b.close()));
}
