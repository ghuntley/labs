import assert from 'node:assert/strict';
import { errors, launch, phone } from './browser.mjs';

// Independent browser processes and profiles. Observe the actual Three draw
// callback, not just a packet, HUD counter, hidden tab or CSS name marker.
const browsers = await Promise.all([launch(), launch()]);
try {
  const racers = await Promise.all(browsers.map(b => phone(b, 684, 420)));
  await Promise.all(racers.map(async ({ page, open }) => {
    await open();
    await page.waitForSelector('#labs-open', { state: 'attached' });
    await page.evaluate(async () => {
      const { Race } = await import('./js/main.js');
      const start = Race.prototype.start;
      Race.prototype.start = function () {
        window.race = this;
        return start.call(this);
      };
    });
  }));
  await Promise.all(racers.map(({ tap }) => tap('play')));
  const live = ({ page }) => page.waitForFunction(() => document.querySelector('#live').textContent === 'Live · 2 racers' &&
    race.view.rivals.some(r => r.remote && r.root.visible));
  await Promise.all(racers.map(live));
  const [a, b] = racers;
  await Promise.all(racers.map(({ page }) => page.evaluate(() => {
    window.draws = [];
    const rig = race.view.rivals.find(r => r.remote);
    const frame = rig.bike.children[0];
    frame.onAfterRender = (renderer, scene, camera) => {
      if (!rig.remote || !rig.root.visible) return;
      const projected = rig.root.position.clone(); projected.y += 0.98; projected.project(camera);
      if (Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1 || Math.abs(projected.z) > 1) return;
      draws.push({ s: race.r.s, y: rig.root.position.y, z: rig.root.position.z, wheel: rig.bike.children[1].rotation.x,
        rear: camera === race.view.rear, local: document.querySelector('#live').textContent });
    };
  })));
  await Promise.all([a.page.keyboard.down('w'), b.page.keyboard.down('s')]);
  await Promise.all(racers.map(({ page }, i) => page.waitForFunction(rear => {
    const points = draws.filter(p => p.rear === rear && p.local === 'Live · 2 racers');
    const first = points[0], last = points[points.length - 1];
    return points.length > 2 && last.s > first.s + 4 && last.z < first.z - 4 && last.y < first.y && last.wheel !== first.wheel;
  }, i === 0)));
  assert.ok(await a.page.isVisible('#rear'));
  assert.ok(await b.page.evaluate(() => race.view.rivals.some(r => r.remote && !r.tag.hidden && r.tag.textContent.includes(' m'))));
  for (const { page } of racers) {
    assert.equal(await page.textContent('#live'), 'Live · 2 racers');
    assert.equal(await page.locator('#dots b:not([hidden])').count(), 4);
    assert.ok(await page.evaluate(() => race.r.s > 4 && race.r.v > 0 && race.peers.size === 1));
  }
  await Promise.all([a.page.keyboard.up('w'), b.page.keyboard.up('s')]);
  console.log('ok: concurrent downhill, two independent Live · 2 racers HUDs, moving and projected 3D remote frames and wheels');
  await a.tap('pause'); await a.view('paused');
  await b.page.waitForFunction(() => race.peers.size === 0 && document.querySelector('#live').textContent === 'Live · 1 racer');
  assert.equal(await b.page.locator('#dots b:not([hidden])').count(), 4);
  const distance = await b.page.evaluate(() => race.r.s);
  await a.tap('resume');
  await a.view('play');
  // By now the gap might exceed the mesh culling distance. Confirm the new
  // baseline in both directions even if one of the bikes is around a bend.
  await Promise.all(racers.map(({ page }) => page.waitForFunction(() =>
    document.querySelector('#live').textContent === 'Live · 2 racers' && [...race.peers.values()][0]?.samples.length > 0)));
  assert.ok(await b.page.evaluate(() => race.r.s) > distance);
  assert.deepEqual(errors, []);
  console.log('ok: live pause, pacer replacement and rejoin without resetting the other rider; zero page or console errors');
} finally {
  await Promise.all(browsers.map(b => b.close()));
}
