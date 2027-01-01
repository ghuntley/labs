// Real input end to end against an empty local serve-realtime.
// ONLY=desktop|touch|live|conquest|capture node tests/asi-factory/browser.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.MINDFORGE_URL || 'http://localhost:8766/games/asi-factory/';
assert.equal(new URL(url).hostname, 'localhost');
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] });
const errors = [];

async function open(query = 'debug', { mobile, dead } = {}) {
  const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(String(e.stack || e)));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (dead) await p.route('**/sdk/labs.js', r => r.abort());
  await p.goto(`${url}?q=low&${query}`);
  await wait(p, () => document.body.dataset.ready === '1');
  return p;
}
const wait = (p, fn, arg, timeout = 45000) => p.waitForFunction(fn, arg, { timeout, polling: 100 });
const ds = p => p.evaluate(() => ({ ...document.body.dataset }));
const until = (p, test, timeout) => wait(p, new Function(`const d = document.body.dataset; return ${test};`), null, timeout);
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const at = (p, x, y) => ev(p, ([x, y]) => __asi.view.toScreen(x, y), [x, y]);
const cam = p => ev(p, () => ({ ...__asi.view.goal }));
const hint = p => ev(p, () => {
  const h = __asi.hint; if (!h) return null;
  if (h.k !== undefined) return { place: [h.x + 1, h.y + 1] };
  const t = h.to || __asi.sim.core;
  return { from: [h.from.x + 1, h.from.y + 1], to: [t.x + t.s / 2, t.y + t.s / 2] };
});
async function settle(p) {
  await p.waitForTimeout(650);
  await wait(p, () => { const { cam: c, goal: g } = __asi.view; return Math.hypot(c.x - g.x, c.y - g.y) < 0.05 && Math.abs(c.z - g.z) < 0.005; });
}
// A point on the canvas that no panel covers, nearest to a world position.
const clear = (p, x, y) => ev(p, ([x, y]) => {
  const [sx, sy] = __asi.view.toScreen(x, y);
  for (let r = 0; r < 400; r += 12) for (let a = 0; a < 6.3; a += 0.5) {
    const px = sx + Math.cos(a) * r, py = sy + Math.sin(a) * r;
    if (document.elementFromPoint(px, py)?.id === 'game') { const [wx, wy] = __asi.view.toWorld(px, py); if (r === 0 || __asi.sim.at(Math.floor(wx), Math.floor(wy)) === __asi.sim.at(Math.floor(x), Math.floor(y))) return [px, py]; }
  }
  return [sx, sy];
}, [x, y]);
async function drag(p, a, b, button = 'left') {
  await p.mouse.move(...a); await p.mouse.down({ button }); await p.mouse.move(...b, { steps: 8 }); await p.mouse.up({ button });
}
const close = p => p.context().close();

async function desktop() {
  const p = await open('debug&turbo=4&offline');
  assert.equal(await ev(p, () => __asi.audio.ready), false, 'no audio before a gesture');
  await p.click('#b-settings');
  await p.fill('#set-shake', '0');
  assert.equal(await ev(p, () => __asi.view.shake), 0);
  await p.click('#m-keys'); await p.click('[data-a=bind][data-v=codex]'); await p.keyboard.press('KeyK');
  assert.equal(await p.textContent('[data-a=bind][data-v=codex]'), 'K');
  await p.keyboard.press('Escape'); await until(p, "d.modal === 'settings'");
  await p.click('#m-done');
  await p.click('#b-play'); await until(p, "d.screen === 'play' && d.step === 'miner'");
  await wait(p, () => __asi.audio.ready);

  // refused placement
  await p.keyboard.press('Digit1'); await settle(p);
  await p.mouse.click(...await at(p, 27, 36));
  await p.waitForSelector('.toast.bad');
  assert.equal((await ds(p)).built, '0');
  await p.mouse.click(700, 300, { button: 'right' }); await until(p, "d.tool === 'select'");

  // the whole guided opening, by mouse
  for (let i = 0; i < 30 && (await ds(p)).step !== 'lab'; i++) {
    await wait(p, () => !!__asi.hint || document.body.dataset.step === 'lab');
    await settle(p);
    const h = await hint(p); if (!h) break;
    if (h.place) {
      if ((await ds(p)).tool === 'select') { await p.click('#b-goal'); await settle(p); }
      const s = await at(p, ...h.place); await p.mouse.move(...s); await p.mouse.click(...s);
    } else {
      await p.click('#b-goal'); await settle(p);
      await drag(p, await clear(p, ...h.from), await clear(p, ...h.to));
    }
    await p.waitForTimeout(300);
  }
  await until(p, "d.step === 'lab'");
  assert.equal((await ds(p)).tool, 'select');

  // keyboard cursor, undo, inspect
  await p.keyboard.press('KeyJ'); await until(p, "d.tool === 'lab'");
  const spot = await ev(p, () => { const s = __asi.sim; for (let r = 4; r < 12; r++) for (let a = 0; a < 40; a++) { const x = Math.round(31 + Math.cos(a) * r), y = Math.round(31 + Math.sin(a) * r); if (!s.check(6, x, y) && s.covered(x, y, 2)) return [x, y]; } });
  await ev(p, ([x, y]) => { __asi.ctl.lookAt(x + 1, y + 1); }, spot); await settle(p);
  await p.keyboard.press('ArrowRight');
  const cur = await ev(p, () => __asi.ctl.cursor);
  for (let dx = Math.round(spot[0] + 1 - cur[0]); dx; dx -= Math.sign(dx)) await p.keyboard.press(dx > 0 ? 'ArrowRight' : 'ArrowLeft');
  for (let dy = Math.round(spot[1] + 1 - cur[1]); dy; dy -= Math.sign(dy)) await p.keyboard.press(dy > 0 ? 'ArrowDown' : 'ArrowUp');
  await p.keyboard.press('Enter'); await until(p, "d.step === 't-photonics'");
  await p.keyboard.press('KeyZ'); await until(p, "d.step === 'lab'");
  await p.keyboard.press('Enter'); await until(p, "d.step === 't-photonics'");
  await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
  await p.mouse.click(...await at(p, spot[0] + 1, spot[1] + 1)); await until(p, "d.sel === 'lab'");
  await p.click('#i-del'); await until(p, "d.step === 'lab' && !d.sel");
  await p.click('#b-undo'); await until(p, "d.step === 't-photonics'");

  // camera
  const c0 = await cam(p);
  await drag(p, [800, 400], [700, 350], 'right');
  await p.mouse.wheel(0, 200);
  const c1 = await cam(p);
  assert.ok(c1.x > c0.x && c1.z < c0.z);
  await p.keyboard.down('KeyA'); await p.waitForTimeout(300); await p.keyboard.up('KeyA');
  assert.ok((await cam(p)).x < c1.x);

  // research, codex on the remapped key, power, speed
  await p.keyboard.press('KeyK'); await until(p, "d.modal === 'codex'"); await p.keyboard.press('KeyK');
  await p.click('#m-power'); await until(p, "d.modal === 'power'"); await p.keyboard.press('Escape');
  await p.click('#b-speed'); await until(p, "d.speed === '2'");
  await p.click('#b-goal'); await p.click('#tech-neural'); await p.waitForSelector('.toast.bad');
  await p.click('#tech-photonics'); await until(p, "d.research === 'photonics' && !d.modal");
  await until(p, "d.era === '1'", 90000);

  // pause holds time; save and resume across a reload
  await p.click('#b-menu'); await until(p, "d.modal === 'menu'");
  const t0 = await ev(p, () => __asi.sim.tick); await p.waitForTimeout(300);
  assert.equal(await ev(p, () => __asi.sim.tick), t0);
  const before = await ds(p);
  await p.click('#m-quit'); await until(p, "d.screen === 'title'");
  await p.reload(); await until(p, "d.ready === '1'");
  assert.equal(await p.textContent('#play-label'), 'Continue');
  assert.equal(await ev(p, () => __asi.view.shake), 0, 'settings persist');
  await p.click('#b-play'); await until(p, "d.screen === 'play'");
  const after = await ds(p);
  for (const k of ['era', 'techs', 'built', 'belts']) assert.equal(after[k], before[k], k);
  await p.click('#b-menu'); await p.click('#m-quit');
  await p.click('#b-new'); await p.click('#m-yes'); await until(p, "d.screen === 'play' && d.built === '0' && d.era === '0'");
  await close(p);
  console.log('desktop: settings, remap, refusal, guided opening, keyboard build, undo, inspect, camera, research, save and resume ok');
}

async function touch() {
  const p = await open('debug&turbo=3', { mobile: true, dead: true });
  const cdp = await p.context().newCDPSession(p);
  const T = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type: 'touch' + type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const swipe = async (a, b) => { await T('Start', a); for (let i = 1; i <= 10; i++) await T('Move', [a[0] + ((b[0] - a[0]) * i) / 10, a[1] + ((b[1] - a[1]) * i) / 10]); await p.waitForTimeout(120); await T('End'); };
  await p.waitForSelector('.labs-offline');
  await p.tap('#b-settings');
  await p.tap('label:has(#set-mute)');
  assert.equal(await ev(p, () => __asi.prefs.mute), true);
  const box = await p.locator('.cbody').boundingBox();
  await swipe([box.x + 20, box.y + box.height - 30], [box.x + 20, box.y + 60]);
  await wait(p, () => document.querySelector('.cbody').scrollTop > 0);
  await p.tap('#m-close');
  await p.tap('#b-play'); await until(p, "d.screen === 'play' && d.allies === '2' && d.live === 'false'");

  await p.tap('#b-goal'); await settle(p);
  const g0 = await ev(p, () => __asi.ctl.ghost.d);
  await p.tap('#b-rot'); assert.equal(await ev(p, () => __asi.ctl.ghost.d), (g0 + 1) % 4);
  for (let i = 0; i < 3; i++) await p.tap('#b-rot');
  await p.tap('#b-build'); await until(p, "d.step === 'smelter' && d.tool === 'smelter'");
  await settle(p);
  let h = await hint(p);
  await p.touchscreen.tap(...await at(p, ...h.place)); await until(p, "d.step === 'belt'");
  await settle(p); await p.tap('#b-goal'); await settle(p);
  h = await hint(p);
  await p.touchscreen.tap(...await clear(p, ...h.to)); await until(p, "+d.belts > 0 && d.tool === 'select'");
  await until(p, "d.step === 'wire'");

  // drag a ghost, then draw a belt with one finger
  await p.tap('#b-goal'); await settle(p);
  h = await hint(p);
  const s = await at(p, ...h.place);
  await swipe(s, [s[0], s[1] + 70]);
  assert.ok(await ev(p, y => __asi.ctl.ghost.y + 1 > y, h.place[1]));
  await p.touchscreen.tap(...s);
  assert.ok(await ev(p, y => __asi.ctl.ghost.y + 1 === y, h.place[1]));
  await p.tap('#b-build'); await until(p, "d.tool === 'smelter'");
  await p.tap('#b-build'); await until(p, "d.tool === 'select'");
  await settle(p);
  h = await hint(p);
  await ev(p, () => { __asi.ctl.lookAt(...__asi.mid(__asi.hint), 0.5); }); await settle(p);
  const n = +(await ds(p)).belts;
  await p.tap('[data-tool=belt]');
  await swipe(await at(p, ...h.from), await clear(p, ...h.to));
  await until(p, `+d.belts > ${n}`);
  await p.tap('#b-done');

  // pan, pinch, cancel
  await ev(p, () => __asi.ctl.lookAt(32, 40, 0.7)); await settle(p);
  const c0 = await cam(p);
  await swipe([200, 560], [260, 480]); await settle(p);
  const c1 = await cam(p); assert.ok(Math.hypot(c1.x - c0.x, c1.y - c0.y) > 2, 'pan');
  await T('Start', [150, 500], [240, 500]);
  for (let i = 1; i <= 8; i++) await T('Move', [150 - i * 8, 500], [240 + i * 8, 500]);
  await T('End');
  const c2 = await cam(p); assert.ok(c2.z > c1.z * 1.5, 'pinch');
  assert.equal(await ev(p, () => visualViewport.scale), 1);
  const built = (await ds(p)).built;
  await p.tap('#tool-smelter');
  const g = await ev(p, () => __asi.view.toScreen(__asi.ctl.ghost.x + 1, __asi.ctl.ghost.y + 1));
  await T('Start', g); await T('Cancel');
  assert.equal((await ds(p)).built, built);
  assert.equal(await ev(p, () => __asi.ctl.ptrs.size), 0);
  await p.tap('#b-done');

  // inspect and remove
  await ev(p, () => __asi.ctl.lookAt(32, 32, 0.8)); await settle(p);
  await p.touchscreen.tap(...await at(p, 32, 32)); await until(p, "d.sel === 'core'");
  await p.tap('[data-a=unsel]'); await until(p, "!d.sel");

  for (const vp of [{ width: 844, height: 390 }, { width: 390, height: 844 }]) {
    await p.setViewportSize(vp); await p.waitForTimeout(500);
    for (const id of ['#b-menu', '#m-power', '#m-research', '#b-concord', '#goal-head', '#b-goal', '[data-tool=belt]', '#b-undo', '#tool-miner']) {
      const r = await p.locator(id).boundingBox();
      assert.ok(r && r.x >= 0 && r.y >= 0 && r.x + r.width <= vp.width + 1 && r.y + r.height <= vp.height + 1 && r.height >= 43.5 && r.width >= 43.5, `${id} in ${vp.width}x${vp.height}: ${JSON.stringify(r)}`);
    }
  }
  // progress survives without the SDK
  await p.tap('#b-menu'); await p.tap('#m-quit'); await until(p, "d.screen === 'title'");
  await p.reload(); await until(p, "d.ready === '1'");
  assert.equal(await p.textContent('#play-label'), 'Continue');
  await close(p);

  const t = await open('offline', { mobile: true });
  await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
  await t.tap('#labs-code'); await t.keyboard.type('abc');
  assert.equal(await t.inputValue('#labs-code'), 'abc');
  await close(t);
  console.log('touch: dead SDK, settings scroll, build, drag ghost, tap and swipe belts, pan, pinch, cancel, rotation, text entry ok');
}

async function live() {
  const a = await open('demo=early'), b = await open('demo=mid', { mobile: true });
  for (const p of [a, b]) await until(p, "d.live === 'true' && d.peers === '1'");
  const ida = await ev(a, () => __asi.link.me), idb = await ev(b, () => __asi.link.me);
  await a.click('#b-concord'); await a.click(`[data-a=aid][data-v="${idb}"]`);
  await until(a, "d.aidout === '1'"); await until(b, "d.aidin === '1'");
  await a.keyboard.press('Escape');
  await ev(a, () => __asi.link.news(2));
  await b.waitForSelector('.toast:has-text("superintelligence")');
  for (const p of [a, b]) await until(p, "d.siege === 'siege'", 60000);
  await wait(a, () => !__asi.link.canSync);
  await a.click('#b-strike');
  await wait(b, () => __asi.link.canSync || __asi.link.w.log.some(e => e[1] === 'sync'));
  await b.tap('#b-strike');
  await wait(a, id => __asi.link.w.m.find(q => q.id === id).dmg > 60, idb);
  await wait(b, id => __asi.link.w.m.find(q => q.id === id).dmg > 60, ida);
  // pausing releases the seat; resuming rejoins
  await a.click('#b-menu'); await until(b, "d.peers === '0' && d.allies === '2'");
  await a.click('#m-resume'); await until(b, "d.peers === '1'");
  await b.tap('#b-concord'); await b.tap('#c-live');
  await until(b, "d.live === 'false' && d.allies === '2'"); await until(a, "d.peers === '0'");
  await close(a); await close(b);
  console.log('live: two profiles, aid, news, shared siege, pause and leave ok');
}

async function conquest() {
  // A real saved run one step from the end, so victory is recorded and published.
  const p = await open('debug&turbo=4&offline&fast');
  await p.click('#labs-open'); await p.waitForSelector('#labs-feed:text("Live")');
  await p.check('#labs-publish'); await p.click('#labs-close');
  await ev(p, async () => {
    const { SCENES } = await import('./js/scenes.js'), { toSave, fromSave } = await import('./js/save.js');
    const s = fromSave(SCENES.late); for (let i = 1; i < 15; i++) s.capture(i);
    s.stock[16] = 500; s.stock[17] = 110; s.stock[18] = 18;
    __asi.progress.checkpoint(toSave(s)); __asi.toTitle(__asi.sim);
  });
  await p.click('#b-play'); await until(p, "d.step === 'throne'");
  await p.click('#b-goal'); await until(p, "d.mode === 'galaxy' && d.gsel === '15'");
  await p.click('#g-all'); await p.click('#g-launch');
  await p.click('#g-lance');
  await until(p, "d.won === '1' && d.modal === 'victory'");
  assert.equal(await p.locator('.stats > div').count(), 6);
  await p.click('#m-keep'); await p.click('#b-leave'); await until(p, "d.mode === 'factory' && d.era === '4'");
  await p.click('#b-menu'); await p.click('#m-quit');
  assert.match(await p.textContent('#career'), /Dominion reached 1×/);
  await p.click('#labs-open'); await p.waitForSelector('#labs-panel:has-text("Run recorded")');
  await close(p);

  const q = await open('demo=eve&turbo=4&offline');
  await q.click('#b-galaxy'); await until(q, "d.mode === 'galaxy'");
  await q.click('#g-panel [data-a=awaken]'); await q.click('#doc-dyson');
  await q.click('#b-skip'); await until(q, "d.mode === 'galaxy' && d.era === '3' && d.gsel === '1'");
  assert.equal(await ev(q, () => __asi.view.shownEra), 3, 'skipping the cinematic still transforms the Core');
  const pos = await ev(q, () => __asi.gview.pos(2));
  await q.mouse.click(...pos); await until(q, "d.gsel === '2'");
  await q.keyboard.press('ArrowUp'); await until(q, "d.gsel !== '2'");
  await ev(q, () => __asi.pickSystem(1));
  await q.click('[data-a=adj][aria-label=Fewer]'); await q.click('[data-a=auto]');
  await q.click('#g-launch'); await q.click('#g-recall'); await until(q, "d.fleets === '0'");
  await q.click('#g-launch'); await until(q, "d.held === '1'");
  await q.keyboard.press('Escape'); await until(q, "d.mode === 'factory' && d.step === 'yard'");
  await q.click('#tool-yard'); await until(q, "d.tool === 'yard'");
  await close(q);
  console.log('conquest: awakening, targeting, retreat, capture, lance, victory, career and leaderboard ok');
}

async function capture() {
  const p = await open('trailer=1');
  const net = []; p.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
  await p.reload(); await wait(p, () => !!window.__TRAILER__);
  const shoot = () => ev(p, () => {
    const T = __TRAILER__, t0 = T.state().tick;
    T.scene('war', { allies: true }); T.camera(32, 32, 1); T.siege(); T.step(1 / 30, 20);
    T.app.strike(); T.step(1 / 30, 5);
    const a = T.state(), cues = T.events().map(e => e.cue || e.type);
    T.galaxy(true); T.app.launch(); T.step(1 / 30, 10);
    return { a: { ...a, time: 0 }, cues, b: T.state().mode, t0: t0 > 0 };
  });
  const r1 = await shoot(), r2 = await shoot();
  assert.deepEqual(r1, r2); assert.equal(r1.b, 'galaxy'); assert.ok(r1.cues.includes('link:siege'));
  const tick = await ev(p, () => __TRAILER__.state().tick); await p.waitForTimeout(300);
  assert.equal(await ev(p, () => __TRAILER__.state().tick), tick, 'nothing moves without step()');
  const looks = await ev(p, () => {
    const T = __TRAILER__; T.scene('eve'); T.app.awaken(0);
    T.step(0.1, Math.round(T.F.awakenClimaxSec * 10) - 2); const before = [T.state().era, T.view.shownEra];
    T.step(0.1, 4); return [...before, T.view.shownEra];
  });
  assert.deepEqual(looks, [3, 2, 3], 'the Core transforms at the climax of the awakening');
  assert.deepEqual(net, []);
  await close(p);
  console.log('capture: deterministic, offline, stepped ok');
}

try {
  for (const [name, fn] of Object.entries({ desktop, touch, live, conquest, capture })) if (!process.env.ONLY || process.env.ONLY.split(',').includes(name)) await fn();
  assert.deepEqual(errors, []);
} finally { if (errors.length) console.error(errors); await browser.close(); }
