import assert from 'node:assert/strict';
import { launch, open, errors } from './browser.mjs';
import { passAt, upcoming } from '../../games/gapshift/js/course.js';

const browser = await launch();
try {
  const clients = await Promise.all([0,1].map(() => open(browser, 540, 360, true)));
  const both = f => Promise.all(clients.map(({page}, i) => f(page, i)));
  await both(p => p.locator('#play').tap());
  await both(p => p.waitForFunction(() => ride.field?.online && ride.field.peers.size === 1 && ride.view.rivals[0]?.root.visible));
  const seats = await both(p => p.evaluate(() => ({ name: [...ride.field.peers.values()][0].name, room: ride.field.room.view.roomId })));
  assert.equal(seats[0].room, seats[1].room);
  assert.notEqual(seats[0].name, seats[1].name);
  // Restart together near the middle of the same server-clock beat.
  // Only keyboard inputs drive the run. Observe received samples and meshes
  // every frame so even a single snapshot of a short rotation is enough.
  await both(p => p.evaluate(async () => {
    const { phase, truckX, LANE } = await import('./js/course.js');
    window.historyFrames = [];
    function observe() {
      const { field, view, r, run, clock } = ride;
      if (run >= 2 && r) {
        const peer = [...field.peers.values()][0];
        const samples = peer?.samples?.map(x => x.pose).filter(o => o.run === run) || [];
        const rig = view.rivals[0], trucks = view.scene.children.filter(n => n.name === 'semi');
        const aligned = trucks.length === 2 && [-1, 1].every(lane => trucks.some(n =>
          n.visible && Math.cos(n.rotation.y) === lane * r.gate.direction &&
          Math.abs(n.position.z - (r.s - r.gate.s - lane * LANE)) < .01 &&
          Math.abs(n.position.x - truckX(r.gate, clock, lane)) < .01));
        historyFrames.push({ s: r.s, t: clock, phase: phase(r.gate, clock), gap: r.gate.index, aligned,
          skew: field.client.now() / 1000 - clock, green: r.green, released: r.armed && !r.tow, stunt: r.trick, bonus: r.bonus,
          mesh: !!rig?.root.visible, pose: !!(rig?.frame.rotation.y || rig?.fork.rotation.y || rig?.turn.rotation.x),
          name: !!rig?.tag.textContent, remote: samples.some(o => o.trick || o.flip),
          received: samples.some(o => o.s > 119.8), cleared: r.cleared, reason: r.reason });
      }
      if (!ride.r?.crash) requestAnimationFrame(observe);
    }
    requestAnimationFrame(observe);
  }));
  const g = upcoming(0), now = Date.now() / 1000;
  // A full tow from rest puts the first opening about 4.9 seconds out.
  const restart = passAt(g, now + 4.9) - 4.9;
  await new Promise(done => setTimeout(done, (restart - now) * 1000));
  await both(async (p,i) => {
    await p.keyboard.press('r');
    await p.keyboard.down('w');
    await p.keyboard.down('e');
    if (i === 1) await p.keyboard.down('f');
    await p.keyboard.press('c');
    await p.waitForFunction(() => ride.r.green || ride.r.crash);
    await p.keyboard.up('w');
  });
  await both(p => p.waitForFunction(() => ride.r.crash || (ride.r.s > 138 && historyFrames.some(x => x.received)), null, { timeout: 22000 }));
  const runs = await both(p => p.evaluate(() => historyFrames));
  const centres = runs.map(frames => {
    const last = frames.at(-1);
    assert.equal(last.reason, '');
    assert.ok(frames.some(f => f.green && f.gap === 0) && frames.some(f => f.released && f.s < 104));
    assert.ok(frames.some(f => f.cleared && f.bonus === 'Tunnel stunt'));
    assert.ok(frames.some(f => f.remote && f.mesh) && frames.some(f => f.pose && f.mesh),
      `animated remote rig: ${JSON.stringify(frames.filter(f => f.s >= 95 && f.s <= 133))}`);
    assert.ok(frames.some(f => f.name) && frames.some(f => f.received), 'nameplate and landing snapshot');
    const f = frames.find(x => x.s > 108 && x.gap === 0 && Math.abs(x.skew) < 0.5);
    assert.ok(f?.aligned && frames.filter(x => x.s > 0).every(x => x.aligned), 'exactly two opposed rigs match the active pass');
    const at = f.t - f.phase;
    assert.ok(Math.abs(passAt(g, at - g.beat / 2) - at) < .001, 'opening falls on the server-clock grid');
    return at;
  });
  assert.ok(Math.abs(centres[0] - centres[1]) < 0.002, 'same sub-second opening, not just the same course');
  await clients[1].page.keyboard.press('Escape');
  await clients[0].page.waitForFunction(() => !ride.field.peers.size);
  await clients[1].page.keyboard.press('Escape');
  await clients[0].page.waitForFunction(() => ride.field.peers.size === 1);
  // Publication is opt-in at the start of a fresh run. Watch the other
  // profile's scoreboard update without refreshing or fetching it again.
  await both(async p => {
    await p.keyboard.press('Escape'); await p.locator('#quit').tap(); await p.locator('#ranking').tap();
    await p.waitForSelector('#board[open]');
  });
  const [a,b] = clients;
  await a.page.locator('#publish').check();
  await a.page.locator('#closeBoard').tap(); await a.page.locator('#play').tap();
  await a.page.waitForFunction(() => ride.r.s > 10);
  await a.page.keyboard.press('Escape'); await a.page.locator('#quit').tap();
  await b.page.waitForFunction(name => document.querySelector('#leaders').textContent.includes(name), seats[1].name);
  assert.deepEqual(errors, []);
  console.log('Two independent profiles: one two-truck pass, live stunts, meshes, nameplates, landing, leave/rejoin and live opted-in score.');
} finally { await browser.close(); }
