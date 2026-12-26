// serve-realtime in another devenv shell. Install playwright-core in a temporary
// prefix, then NODE_PATH=<prefix>/node_modules node tests/sniper/touch.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.SNIPER_URL || 'http://localhost:8766/games/sniper/';
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--enable-unsafe-swiftshader'] });
const errors = [];
async function phone(width = 390, height = 844) {
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  page.on('pageerror', (err) => errors.push(err.message));
  const cdp = await page.context().newCDPSession(page);
  const center = (id) =>
    page.locator('#' + id).evaluate((node) => {
      const r = node.getBoundingClientRect(),
        x = r.x + r.width / 2,
        y = r.y + r.height / 2;
      if (r.width < 44 || r.height < 44 || !node.contains(document.elementFromPoint(x, y)))
        throw Error(`Unreachable: ${node.id}`);
      return { x, y };
    });
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const tap = async (id) => {
    await touch('touchStart', await center(id));
    await touch('touchEnd');
  };
  const view = (screen) => page.waitForSelector(`body[data-screen=${screen}]`);
  return { page, center, touch, tap, view };
}
try {
  for (const [w, h] of [
    [390, 844],
    [844, 390],
    [375, 667],
  ]) {
    const { page, center, touch, tap, view } = await phone(w, h);
    const gate = Promise.withResolvers();
    await page.route('**/sdk/labs.js', async (route) => {
      await gate.promise;
      await route.continue();
    });
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await tap('help');
    await page.waitForSelector('#guide[open]');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForSelector('#motion[aria-pressed=true]');
    await tap('motion');
    await page.waitForSelector('#motion[aria-pressed=false]');
    if (w > h) {
      await touch('touchStart', { x: w / 2, y: h - 75 });
      for (const y of [240, 160, 85]) await touch('touchMove', { x: w / 2, y });
      await touch('touchEnd');
      await page.waitForFunction(() => document.getElementById('guide').scrollTop > 0);
      await page.locator('#ok').tap();
    } else await tap('close');
    const point = await center('play');
    await touch('touchStart', point);
    gate.resolve();
    await page.waitForSelector('#labs-open');
    assert.deepEqual(await center('play'), point);
    await touch('touchEnd');
    await view('play');
    await touch('touchStart', await center('scope'));
    await page.waitForSelector('#readout'); // before lifting the finger
    await touch('touchEnd');
    await tap('zoom');
    await page.waitForFunction(() => document.querySelector('#zoomText').textContent === '8×');
    await touch('touchStart', await center('focus'));
    await page.waitForSelector('#focus[aria-pressed=true]');
    await touch('touchEnd');
    await touch('touchStart', await center('fire'));
    await view('cinema');
    await touch('touchEnd');
    await tap('skip');
    await view('play');
    await tap('postReplay');
    await view('cinema');
    await tap('skip');
    await view('play');
    await tap('crouch');
    await page.waitForSelector('#crouch[aria-pressed=true]');
    const stick = { ...(await center('stick')), id: 1 };
    await touch('touchStart', stick);
    stick.x += 22;
    await touch('touchMove', stick);
    await touch('touchStart', stick, { ...(await center('scope')), id: 2 });
    await page.waitForSelector('#readout');
    await touch('touchCancel');
    assert.equal(await page.locator('#stick i').evaluate((node) => node.style.transform), '');
    const pinch = (type, x) => touch(type, { x: w / 2 - x, y: h * 0.5, id: 1 }, { x: w / 2 + x, y: h * 0.5, id: 2 });
    await pinch('touchStart', 30);
    await pinch('touchMove', 80);
    await pinch('touchMove', 115);
    await touch('touchEnd');
    assert.equal(await page.evaluate(() => visualViewport.scale), 1);
    await tap('pause');
    await view('paused');
    await tap('resume');
    await view('play');
    await tap('pause');
    await tap('quit');
    await view('title');
    await tap('labs-open');
    await tap('labs-progress');
    await page.waitForSelector('#labs-checkpoints');
    await page.locator('#labs-devices summary').tap();
    const field = page.locator('#labs-code');
    await field.tap();
    await page.keyboard.type('wasd');
    assert.equal(await field.inputValue(), 'wasd');
    assert.ok(await field.evaluate((node) => parseFloat(getComputedStyle(node).fontSize) >= 16));
    assert.equal(await page.evaluate(() => visualViewport.scale), 1);
    await tap('labs-close');
    assert.ok(Number(await page.textContent('#best')) > 0);
    await page.close();
    console.log('ok touch', w, h);
  }
  {
    const { page, tap, view } = await phone();
    const gate = Promise.withResolvers();
    await page.route('**/main.js', async (route) => {
      await gate.promise;
      await route.continue();
    });
    await page.route(/\/(progress|audio|net)\.js$/, (route) => route.abort());
    await page.goto(url, { waitUntil: 'commit' });
    await page.waitForSelector('#play');
    await tap('play');
    assert.match(await page.textContent('#play'), /Deploying/);
    gate.resolve();
    await view('play');
    assert.equal(await page.textContent('#live'), 'Offline');
    await tap('pause');
    await tap('quit');
    await page.close();
    console.log('ok early PLAY with optional modules unavailable');
  }
  {
    const { page, tap, view } = await phone();
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        if (type === 'webgl2' && !window.retry) return null;
        return get.call(this, type, ...args);
      };
      AudioContext.prototype.resume = () => {
        throw Error('blocked');
      };
    });
    await page.goto(url);
    await tap('play');
    await page.waitForSelector('#notice');
    assert.match(await page.textContent('#notice'), /WebGL 2/);
    await page.evaluate(() => (window.retry = true));
    await tap('play');
    await view('play');
    await page.close();
    console.log('ok context allocation retry and rejected audio');
  }
  {
    const page = await browser.newPage();
    page.on('pageerror', (err) => errors.push(err.message));
    await page.goto(url);
    await page.evaluate(async () => {
      const { Game } = await import('./js/game.js'),
        start = Game.prototype.start;
      Game.prototype.start = function (record) {
        window.valley = this;
        return start.call(this, record);
      };
    });
    await page.click('#play');
    await page.waitForSelector('#hud');
    // A mouse shot also requests pointer lock, even when the kill happens
    // before the grant. Skip must be reachable without having to press Esc.
    await page.mouse.click(600, 300);
    await page.waitForSelector('#skip');
    await page.click('#skip');
    await page.waitForSelector('#hud');
    assert.equal(await page.evaluate(() => !!document.pointerLockElement), false);
    const routes = await page.evaluate(async () => {
      const { walk, spawns } = await import('./js/world.js');
      const { blockFraction, eye } = await import('./js/rules.js');
      const { map, npcs } = window.valley;
      if (npcs.length !== 9 || npcs.filter((a) => !a.hp).length !== 1) throw Error('Unexpected garrison');
      for (const spawn of spawns) {
        if (!map.posts.some((a) => blockFraction(eye(spawn), eye(a), map.solids) === 1))
          throw Error(`No sightline at ${spawn.x},${spawn.z}`);
        const p = { ...spawn };
        walk(map, p, 0.1, 0.1);
        if (p.x === spawn.x || p.z === spawn.z) throw Error(`Blocked spawn at ${p.x},${p.z}`);
      }
      const ramps = map.floors.filter((f) => f.slope);
      for (const f of ramps)
        for (const dir of [-1, 1]) {
          const z = dir === 1 ? f.z1 : f.z2,
            end = dir === 1 ? f.z2 : f.z1;
          const p = { x: (f.x1 + f.x2) / 2, y: f.y + f.slope * (z - f.z1), z };
          while (Math.abs(p.z - end) > 0.001) {
            const prev = p.z;
            walk(map, p, 0, dir * Math.min(0.19, Math.abs(end - p.z)));
            if (p.z === prev) throw Error(`Blocked stair at ${p.x},${p.z}`);
          }
          if (Math.abs(p.y - (f.y + f.slope * (end - f.z1))) > 0.01) throw Error('Wrong elevation');
        }
      return ramps.length;
    });
    assert.ok(routes >= 15);
    await page.close();
    console.log('ok mouse kill and Skip, all spawns and stair routes');
  }
  {
    // Independent device cookies. Set up one unobstructed duel on the south
    // terrace; use actual controls, SDK snapshots and victim-confirmed events.
    const a = await phone(),
      b = await phone();
    for (const { page, tap, view } of [a, b]) {
      await page.goto(url);
      await page.evaluate(async () => {
        const { Game } = await import('./js/game.js'),
          start = Game.prototype.start;
        Game.prototype.start = function (record) {
          window.localGame = this;
          return start.call(this, record);
        };
      });
      await tap('play');
      await view('play');
    }
    for (const { page } of [a, b])
      await page.waitForFunction(() => document.querySelector('#live').textContent === 'Live · 2 snipers');
    await a.page.waitForFunction(() => {
      const [peer] = localGame.peers.values();
      return peer?.shield && peer.rig.root.visible && !peer.scope;
    });
    await a.page.evaluate(() => {
      Object.assign(localGame.player, { x: -4, y: 18, z: 65, yaw: Math.PI / 2, pitch: 0 });
    });
    await b.page.evaluate(() => {
      Object.assign(localGame.player, { x: 4, y: 18, z: 65, yaw: Math.PI, pitch: 0.1 });
    });
    await b.tap('crouch');
    await b.tap('fire');
    await b.tap('scope');
    await a.page.waitForFunction(() => {
      const [peer] = localGame.peers.values();
      const { root } = peer.rig;
      return (
        peer.crouch &&
        peer.scope &&
        !peer.shield &&
        peer.x === 4 &&
        root.visible &&
        root.position.equals({ x: 4, y: 18, z: 65 }) &&
        Math.abs(Math.abs(root.rotation.y) - Math.PI) < 0.001 &&
        peer.pitch === 0.1 &&
        root.getObjectByProperty('isSprite', true).visible
      );
    });
    await b.tap('crouch');
    await a.page.waitForFunction(() =>
      [...localGame.peers.values()].some((p) => p.hp && !p.crouch && p.scope && !p.shield)
    );
    // Both views are transient; start observing before the press, not after release.
    await Promise.all([b.view('dead'), a.view('cinema'), a.tap('fire')]);
    await a.tap('skip');
    await a.view('play');
    assert.match(await a.page.textContent('#banner'), /Sniper duel/);
    await a.tap('pause');
    await b.page.waitForFunction(() => document.querySelector('#live').textContent === 'Live · 1 sniper');
    await b.view('play');
    assert.equal(await b.page.textContent('#hp'), '100');
    assert.match(await b.page.textContent('#guard'), /^Shield /);
    await a.tap('resume');
    await a.page.waitForFunction(() =>
      [...localGame.peers.values()].some((p) => p.life === 1 && p.hp === 100 && p.shield)
    );
    assert.equal(await a.page.textContent('#streak'), '1');
    await a.page.close();
    await b.page.close();
    console.log('ok live duel, victim confirmation, leave and respawn');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
