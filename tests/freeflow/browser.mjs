// End-to-end checks with real input against serve-realtime:
// node tests/freeflow/browser.mjs   (CHROME, playwright-core on NODE_PATH, FREEFLOW_URL, ONLY=desktop|brawl|touch|online|capture|offline, SHOTS=dir)
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.FREEFLOW_URL || 'http://localhost:8766/games/freeflow/';
const only = process.env.ONLY, shots = process.env.SHOTS;
const gl = process.env.GL === 'angle' ? ['--use-gl=angle', '--use-angle=gl'] : ['--enable-unsafe-swiftshader'];
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', ...gl] });
const errors = [];

async function open({ mobile, offline, q = '?q=min&nolock', size } = {}) {
  const ctx = await browser.newContext(mobile ? { viewport: size ?? { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: size ?? { width: 1280, height: 720 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(String(e.stack || e)));
  p.on('console', m => { if (/Shader|GL_INVALID|WebGL:/.test(m.text()) || (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text()))) errors.push(m.text()); });
  if (offline) await p.route('**/sdk/labs.js', r => r.abort());
  await p.goto(url + q);
  return p;
}
const wait = (p, fn, arg, timeout = 60000) => p.waitForFunction(fn, arg, { timeout, polling: 100 });
const screen = (p, s, t) => wait(p, s => document.body.dataset.screen === s, s, t);
const me = p => p.evaluate(() => { const S = freeflow.S, f = S.core.fighters[S.me]; return { x: f.x, y: f.y, z: f.z, st: f.state, hp: f.hp, ki: f.ki, fly: f.flying, combo: f.combo, dealt: f.dmg_dealt, def: S.content.fighters[f.def].id, serial: f.serial }; });
const shot = (p, n) => shots && p.screenshot({ path: `${shots}/${n}.png` });
const mid = async (p, sel) => { const r = await p.locator(sel).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
const record = p => p.evaluate(() => { window.seen = {}; freeflow.S.on((e, S) => { if (e.a === S.me) seen[e.type] = (seen[e.type] || 0) + 1; }); });
const saw = (p, t) => wait(p, t => seen[t] > 0, t);
const moved = (p, a, d = 2) => wait(p, ([a, d]) => { const S = freeflow.S, f = S.core.fighters[S.me]; return Math.hypot(f.x - a.x, f.z - a.z) > d; }, [a, d]);
async function mash(p, key, until, n = 60) { for (let i = 0; i < n; i++) { if (await p.evaluate(until)) return; await p.keyboard.press(key); await p.waitForTimeout(220); } assert.fail(`gave up pressing ${key}`); }
const fits = (p, sels) => p.evaluate(sels => sels.filter(s => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return false; const r = e.getBoundingClientRect(); return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }), sels);

async function desktop() {
  const p = await open();
  await screen(p, 'title');
  assert.equal(await p.textContent('#pick-name'), 'Goku vs Frieza');
  await p.click('#mode-training'); await p.click('#hero-1');
  assert.match(await p.textContent('#hero-blurb'), /Prince/);
  await p.click('#m-help'); await shot(p, 'help'); await p.keyboard.press('Escape');
  await p.click('#m-settings');
  await p.fill('input[data-k=shake]', '0'); await p.click('.bind[data-a=heavy]'); await p.keyboard.press('KeyH');
  assert.equal(await p.textContent('.bind[data-a=heavy] kbd'), 'H');
  await shot(p, 'settings'); await p.click('#panel-close');
  assert.equal(await p.evaluate(() => freeflow.S.cam.shakeScale), 0);

  await p.click('#play'); await screen(p, 'play'); await record(p);
  let a = await me(p); assert.equal(a.def, 'vegeta');
  await p.keyboard.down('KeyA'); await moved(p, a); await p.keyboard.up('KeyA');
  await p.keyboard.down('Space'); await saw(p, 'takeoff'); await p.waitForTimeout(500); await p.keyboard.up('Space');
  assert.equal((await me(p)).fly, 1);
  await p.keyboard.down('KeyC'); await saw(p, 'land'); await p.keyboard.up('KeyC');
  await wait(p, () => freeflow.S.core.live().some(f => f.team === 1 && f.state !== 19));
  await p.keyboard.press('KeyQ'); await wait(p, () => freeflow.S.lockTarget > 0);
  await mash(p, 'KeyJ', () => seen.hit >= 3);
  await mash(p, 'KeyH', () => seen.stun > 0 || seen.launched > 0 || seen.ko > 0);
  await p.mouse.click(640, 400); await saw(p, 'swing');
  await mash(p, 'ShiftLeft', () => seen.evade > 0);
  await p.waitForTimeout(500);
  await mash(p, 'KeyE', () => seen.fire > 0);
  await p.evaluate(() => { const S = freeflow.S; S.core.cmd('vitals', S.me, 0, 300, 100, 100); });
  await mash(p, 'KeyR', () => seen.transform > 0);
  await saw(p, 'transformed');
  await p.waitForTimeout(1500);
  for (let i = 0; i < 8 && !(await p.evaluate(() => seen.beamFire > 0)); i++) { await p.evaluate(() => { const S = freeflow.S; S.core.cmd('vitals', S.me, 0, 300, 100, -1); S.core.cmd('invuln', S.me, 0, 3); }); await p.keyboard.down('KeyE'); await p.waitForTimeout(700); await wait(p, () => seen.beamCharge > 0, null, 5000).catch(() => {}); await p.keyboard.up('KeyE'); await p.waitForTimeout(1200); }
  await saw(p, 'beamFire'); await shot(p, 'beam');
  assert.deepEqual(await fits(p, ['#h-me', '#h-menu', '#h-tally', '#h-acts']), []);
  assert.ok(await p.evaluate(() => !!freeflow.audio.mix), 'audio started');

  await p.keyboard.press('Escape'); await screen(p, 'pause');
  const t0 = await p.evaluate(() => freeflow.S.core.world.time); await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => freeflow.S.core.world.time), t0);
  await p.click('#p-tune'); await p.fill('input[data-r=reachOpenM]', '20'); await p.press('input[data-r=reachOpenM]', 'Tab');
  assert.equal(await p.evaluate(() => freeflow.S.core.rules.reachOpenM), 20);
  await p.click('#tn-reset'); await p.click('#panel-close');
  await p.click('#resume'); await screen(p, 'play');
  await p.click('#h-menu'); await p.click('#p-quit'); await screen(p, 'title');

  // custom pack: errors are explained, the template plays
  await p.click('#m-packs'); await wait(p, () => document.getElementById('pk-text').value.length > 10);
  const good = await p.inputValue('#pk-text');
  await p.click('#pk-guide'); await p.waitForSelector('.doc table'); await shot(p, 'guide'); await p.click('#doc-back');
  await p.click('#pk-credits'); await wait(p, () => /ACCAD/.test(document.querySelector('.doc')?.textContent)); await p.click('#doc-back');
  assert.equal(await p.inputValue('#pk-text'), good);
  await p.fill('#pk-text', good.replace('"mintRay" }', '"nope" }').replace(/"beam": "mintRay"/, '"beam": "nope"'));
  await p.click('#pk-load'); await wait(p, () => /unknown move "nope"/.test(document.getElementById('pk-err').textContent));
  await shot(p, 'packs');
  await p.fill('#pk-text', good); await p.click('#pk-load');
  await wait(p, () => document.getElementById('pick-name').textContent === 'First contact');
  await p.click('#play'); await screen(p, 'play'); assert.equal((await me(p)).def, 'rookie');
  await p.keyboard.press('Escape'); await p.click('#p-quit'); await screen(p, 'title');
  await p.click('#m-packs'); await p.click('[data-p=starter]');
  await wait(p, () => document.getElementById('pick-name').textContent === 'Hold the ruins');
  await p.context().close();

  // a shortened run to the results, then again
  const q = await open({ q: '?q=min&quick&auto&speed=3&play=ginyu' });
  await screen(q, 'results', 120000);
  assert.equal(await q.textContent('#r-body h1'), 'Victory');
  await q.waitForTimeout(1000); await shot(q, 'results');
  await q.click('#r-again'); await screen(q, 'play');
  // defeat offers the checkpoint
  await wait(q, () => freeflow.run.cp.stage > 0);
  await q.evaluate(() => { const S = freeflow.S; S.core.cmd('ko', S.me, -1, 0, 0, 1, 20); });
  await screen(q, 'results'); assert.equal(await q.textContent('#r-body h1'), 'Defeat');
  await q.click('#r-retry'); await screen(q, 'play');
  assert.ok(await q.evaluate(() => freeflow.S.core.world.stage > 0));
  await q.context().close();
}

// The brawl verbs, each through real key presses.
async function brawl() {
  const p = await open({ q: '?q=min&nolock&play=training', size: { width: 960, height: 540 } });
  await screen(p, 'play'); await record(p);
  assert.match(await p.textContent('#h-acts [data-a=heavy]'), /Stun/);
  await wait(p, () => freeflow.S.core.live().filter(f => f.team === 1 && f.state === 0).length >= 5);
  // Hold the crowd back and stand one foe straight ahead of the camera.
  const stage = (d, side = 0) => p.evaluate(([d, side]) => {
    const S = freeflow.S, C = S.core, f = C.fighters[S.me], fw = S.cam.forward, rt = S.cam.right;
    const foes = C.live().filter(o => o.team === 1 && o.hp > 0 && o.state === 0);
    C.live().forEach(o => { if (o.team === 1) C.cmd('aiDelay', o.i, 0, 99); });
    foes.forEach((o, k) => {
      const a = k * 2.4, x = k ? f.x + Math.sin(a) * 12 : f.x + fw[0] * d + rt[0] * side, z = k ? f.z + Math.cos(a) * 12 : f.z + fw[2] * d + rt[2] * side;
      C.cmd('ctrl', o.i, k ? 5 : 1); C.cmd('place', o.i, 0, x, C.height(x, z), z, Math.atan2(f.x - x, f.z - z)); C.cmd('aiDelay', o.i, 0, 99);
    });
    C.cmd('maxHp', foes[0].i, 0, 400, 1); C.cmd('vitals', S.me, 0, f.max_hp, 50, 0);
    return (window.mark = foes[0].i);
  }, [d, side]);
  const calm = () => wait(p, () => { const S = freeflow.S; return S.core.fighters[S.me].state === 0 && S.core.live().some(o => o.team === 1 && o.state === 0); });
  const foe = () => p.evaluate(() => { const o = freeflow.S.core.fighters[mark]; return { st: o.state, hp: o.hp, dazed: o.dazed, pair: o.pair }; });
  const steer = async key => {
    await p.keyboard.down('KeyW'); await p.keyboard.press(key);
    await wait(p, () => !freeflow.input.pressed); await p.waitForTimeout(100); await p.keyboard.up('KeyW');
  };

  // framing: behind and above, the hero near the middle
  await stage(4); await p.waitForTimeout(1500);
  const cam = await p.evaluate(() => { const S = freeflow.S, v = S.views[S.me], c = S.R.project(v.pos); return { x: c[0] / S.R.cssW, y: c[1] / S.R.cssH, pitch: -S.cam.pitch * 57.3 }; });
  assert.ok(Math.abs(cam.x - 0.5) < 0.15 && cam.y > 0.5 && cam.y < 0.8 && cam.pitch > 14 && cam.pitch < 28, JSON.stringify(cam));

  await steer('KeyJ'); await saw(p, 'hit'); await calm();

  // stun, then beat down
  for (let i = 0; i < 4 && !(await p.evaluate(() => seen.stun > 0)); i++) { await stage(2.5); await steer('KeyK'); await wait(p, () => seen.stun > 0, null, 8000).catch(() => {}); }
  await saw(p, 'stun');
  assert.equal((await foe()).dazed, 1);
  await mash(p, 'KeyJ', () => freeflow.S.core.fighters[freeflow.S.me].beat >= 4);
  assert.ok(await p.evaluate(() => freeflow.S.cam.dist < 4.6), 'the camera pushes in');
  await shot(p, 'beatdown');
  await mash(p, 'KeyJ', () => seen.ko > 0); await calm();

  // vault
  for (let i = 0; i < 4 && !(await p.evaluate(() => freeflow.run.stats.vaults > 0)); i++) { await calm(); await stage(3); await p.waitForTimeout(400); await steer('ShiftLeft'); await p.waitForTimeout(300); }
  await wait(p, () => document.getElementById('hud').dataset.vaults > 0); await calm();
  assert.equal((await me(p)).fly, 0);

  // a paired counter
  for (let i = 0; i < 5 && !(await p.evaluate(() => seen.grab > 0)); i++) {
    await stage(3);
    await p.evaluate(() => { const S = freeflow.S; S.core.cmd('force', mark, S.content.names.move.indexOf('foeCross'), 3, 0, 0, S.me); });
    await wait(p, () => freeflow.S.core.fighters[mark].tele_kind === 1);
    await p.keyboard.press('KeyL'); await wait(p, () => seen.grab > 0 || !freeflow.S.core.fighters[mark].tele_kind, null, 15000).catch(() => {});
  }
  await saw(p, 'counter'); await saw(p, 'grab'); await calm();

  // a takedown
  for (let i = 0; i < 4 && !(await p.evaluate(() => seen.finisher > 0)); i++) {
    await calm(); await stage(3);
    await p.evaluate(() => { const S = freeflow.S; S.core.cmd('combo', S.me, 0, 20); S.core.cmd('vitals', S.me, 0, 400, 50, 0); });
    await steer('KeyF'); await wait(p, () => seen.finisher > 0, null, 8000).catch(() => {});
  }
  await saw(p, 'finisher');
  await wait(p, () => seen.ko >= 2);
  assert.ok(await p.evaluate(() => +document.getElementById('hud').dataset.grabs >= 2));
  await p.context().close();
}

async function touch() {
  const p = await open({ mobile: true });
  const cdp = await p.context().newCDPSession(p);
  const T = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type: 'touch' + type, touchPoints: pts.map((q, id) => ({ x: q.x, y: q.y, id: q.id ?? id })) });
  const tap = async sel => { const c = await mid(p, sel); await T('Start', c); await p.waitForTimeout(50); await T('End'); await p.waitForTimeout(120); };
  await screen(p, 'title'); await p.waitForTimeout(500); await shot(p, 'm-title');
  assert.deepEqual(await fits(p, ['#play', '#heroes', '.foot', '.brand']), []);
  // the mode strip scrolls sideways under one finger
  const s = await mid(p, '#modes');
  await T('Start', { x: 300, y: s.y }); for (let i = 1; i <= 10; i++) { await T('Move', { x: 300 - i * 20, y: s.y }); await p.waitForTimeout(16); } await T('End');
  await wait(p, () => document.querySelector('.menu').scrollLeft > 50);
  await p.waitForTimeout(1000); await p.locator('#mode-training').scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
  await tap('#mode-training'); assert.equal(await p.textContent('#pick-name'), 'Training');
  await tap('#m-settings');
  await T('Start', { x: 60, y: 600 }); for (let i = 1; i <= 10; i++) { await T('Move', { x: 60, y: 600 - i * 30 }); await p.waitForTimeout(16); } await T('End');
  await wait(p, () => document.getElementById('panel-body').scrollTop > 50);
  await p.waitForTimeout(1200);
  await tap('#panel-close');
  await tap('#m-packs'); await wait(p, () => document.getElementById('pk-text')?.value.length > 10);
  await p.locator('#pk-text').scrollIntoViewIfNeeded(); await p.waitForTimeout(200); await tap('#pk-text'); await p.keyboard.type(' ');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'pk-text');
  await tap('#panel-close');

  await tap('#play'); await screen(p, 'play'); await record(p);
  assert.ok(await p.isVisible('#touch'));
  assert.deepEqual(await fits(p, ['#h-me', '#h-menu', '.tb-strike', '.tb-ki', '.tb-rise']), []);
  const a = await me(p), o = { x: 90, y: 700, id: 0 }, up = { x: 90, y: 640, id: 0 };
  await T('Start', o); for (let i = 1; i <= 6; i++) { await T('Move', { x: 90, y: 700 - i * 10, id: 0 }); await p.waitForTimeout(20); }
  await moved(p, a, 1.5);
  // second finger takes off while the first keeps steering
  const r = { ...(await mid(p, '.tb-rise')), id: 1 };
  await T('Start', up, r); await saw(p, 'takeoff');
  assert.ok(await p.evaluate(() => freeflow.input.stick[1] > 0.5 && freeflow.input.held.has('rise')));
  await T('End', r); await p.waitForTimeout(100);
  assert.ok(await p.evaluate(() => freeflow.input.stick[1] > 0.5 && !freeflow.input.held.has('rise')));
  await T('End'); await wait(p, () => freeflow.input.stick[1] === 0);
  // drag to look
  // Only a turn by hand counts, so the automatic camera cannot pass this alone.
  await p.evaluate(() => { const c = freeflow.S.cam, look = c.look.bind(c); window.turned = 0; c.look = (x, y) => { const y0 = c.yaw; look(x, y); if (c.manual > 0) turned += Math.abs(Math.atan2(Math.sin(c.yaw - y0), Math.cos(c.yaw - y0))); }; });
  await T('Start', { x: 250, y: 350 }); for (let i = 1; i <= 6; i++) { await T('Move', { x: 250 - i * 15, y: 350 }); await p.waitForTimeout(30); } await T('End');
  await wait(p, () => turned > 0.2);
  for (let i = 0; i < 40 && !(await p.evaluate(() => seen.hit > 0)); i++) { await tap('.tb-strike'); await p.waitForTimeout(150); }
  await saw(p, 'hit'); await shot(p, 'm-play');
  assert.match(await p.textContent('.tb-heavy'), /Stun/);
  for (let i = 0; i < 20 && !(await p.evaluate(() => seen.evade > 0)); i++) await tap('.tb-evade');
  await saw(p, 'evade');
  assert.equal(await p.evaluate(() => visualViewport.scale), 1);
  await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(600); await shot(p, 'm-land');
  assert.deepEqual(await fits(p, ['#h-me', '#h-menu', '.tb-strike', '.tb-ki', '.tb-rise']), []);
  await tap('#h-menu'); await screen(p, 'pause'); await p.locator('#p-quit').scrollIntoViewIfNeeded(); await p.waitForTimeout(200); await tap('#p-quit'); await screen(p, 'title');
  await p.waitForTimeout(500); await shot(p, 'm-land-title');
  assert.deepEqual(await fits(p, ['#play', '.foot']), []);
  await p.context().close();
}

async function online() {
  const a = await open({ q: '?q=min&nolock&auto', size: { width: 800, height: 450 } }), b = await open({ mobile: true, q: '?q=min&auto' });
  for (const p of [a, b]) { await screen(p, 'title'); await p.waitForSelector('#labs-open'); }
  const ses = (p, f, t) => wait(p, new Function(`const s = freeflow.run?.session; return s && (${f});`), null, t);
  await a.click('#mode-live-duel'); await a.click('#play'); await screen(a, 'play');
  await ses(a, "s.online && s.phase === 'wait' && s.bot >= 0");
  await b.locator('#mode-live-duel').scrollIntoViewIfNeeded(); await b.tap('#mode-live-duel'); await b.tap('#hero-2'); await b.tap('#play'); await screen(b, 'play');
  await ses(a, 's.humans === 2 && s.bot < 0'); await ses(b, 's.humans === 2');
  assert.equal(await a.evaluate(() => { const s = freeflow.run.session; return s.content.fighters[s.rival() >= 0 ? s.core.fighters[s.rival()].def : 0].id; }), 'friezaHero');
  await ses(a, "s.phase === 'fight'");
  await ses(a, 's.w.n > 3', 90000);
  await wait(a, () => { const s = freeflow.run.session, f = s.self; return Math.abs(f.hp / f.max_hp - s.w.seats[s.seat].hp / 1000) < 0.05; });
  await wait(b, () => { const s = freeflow.run.session; return Object.values(s.w.seats).some(x => x.hp < 1000); });
  await shot(a, 'live-duel'); await shot(b, 'live-duel-m');
  // pausing steps out; the other fighter goes back to sparring
  await a.keyboard.press('Escape'); await screen(a, 'pause');
  await ses(b, "s.humans === 1 && s.phase === 'wait' && s.bot >= 0");
  await a.click('#resume'); await ses(b, 's.humans === 2');
  await a.keyboard.press('Escape'); await a.click('#p-quit'); await screen(a, 'title');
  await b.tap('#h-menu'); await b.tap('#p-quit'); await screen(b, 'title');

  await a.click('#mode-live-coop'); await a.click('#play'); await ses(a, "s.online && s.leading && s.phase === 'fight'");
  await b.locator('#mode-live-coop').scrollIntoViewIfNeeded(); await b.tap('#mode-live-coop'); await b.tap('#play');
  await ses(b, 's.online && s.humans === 2 && !s.leading && s.foes.some(f => f && f.i >= 0)');
  await ses(b, 's.w.foes.some(h => h < 1000) || s.w.wave > 0', 90000);
  await shot(b, 'live-coop');
  await a.keyboard.press('Escape'); await a.click('#p-quit');
  await ses(b, 's.leading && s.humans === 1');
  await a.click('#labs-open'); await a.waitForSelector('#labs-panel[open]'); await a.click('#labs-close');
  await a.context().close(); await b.context().close();
}

async function offline() {
  const p = await open({ offline: true, q: '?q=min&nolock&play=live-coop' });
  await screen(p, 'play');
  await wait(p, () => /Offline/.test(document.getElementById('h-net').textContent));
  assert.ok(await p.evaluate(() => freeflow.run.session.foes.length > 0));
  await p.context().close();
}

async function capture() {
  const p = await open({ q: '?trailer=1&q=low', size: { width: 640, height: 360 } });
  await wait(p, () => !!window.__TRAILER__);
  const run = () => p.evaluate(async () => { const T = __TRAILER__; await T.reset({ enc: 'duel', stage: 1, seed: 5, showHud: true }); T.skip(3); for (let i = 0; i < 5; i++) T.step(1 / 30); const c = document.createElement('canvas'); c.width = 64; c.height = 36; const g = c.getContext('2d'); g.drawImage(T.R.G.canvas, 0, 0, 64, 36); const d = g.getImageData(0, 0, 64, 36).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return { st: JSON.stringify(T.state()), lum: s / (64 * 36 * 3) }; });
  const x = await run(), y = await run();
  assert.equal(x.st, y.st); assert.ok(x.lum > 20, 'frame is lit'); assert.ok(Math.abs(x.lum - y.lum) < 6);
  const pcm = await p.evaluate(() => __TRAILER__.audio({ seconds: 1, cues: [{ t: 0.1, s: 'hit' }], bars: [{ t: 0, song: 'duel', bar: 0 }] }));
  assert.ok(pcm.length > 200000);
  await p.context().close();
}

let failed = 0;
for (const [n, f] of Object.entries({ desktop, brawl, touch, online, offline, capture })) {
  if (only && !only.split(',').includes(n)) continue;
  const t = Date.now();
  try { await f(); console.log(`ok   ${n} (${((Date.now() - t) / 1000).toFixed(0)}s)`); }
  catch (e) { failed++; console.log(`FAIL ${n}: ${e.stack || e}`); for (const c of browser.contexts()) { for (const p of c.pages()) { await shot(p, 'fail-' + n)?.catch?.(() => {}); console.log(await p.evaluate(() => JSON.stringify({ s: document.body.dataset.screen, h: { ...document.getElementById('hud')?.dataset }, seen: window.seen })).catch(() => '')); } await c.close(); } }
}
if (errors.length) { failed++; console.log('page errors:\n' + [...new Set(errors)].join('\n')); }
await browser.close();
process.exit(failed ? 1 : 0);
