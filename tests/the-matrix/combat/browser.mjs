// Plays both standalone modes with real keyboard, mouse and touch input.
//   node tests/the-matrix/combat/browser.mjs [--out /tmp/combat-live] [--root <repo>] [--only desk|touch]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', '/tmp/pw/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch { /* next */ } }
if (!pw) { console.error('playwright-core missing: npm i --prefix /tmp/pw playwright-core'); process.exit(1); }
const A = {}; const av = process.argv.slice(2); for (let i = 0; i < av.length; i += 2) A[av[i].slice(2)] = av[i + 1];
const { serve } = await import(pathToFileURL(resolve(A.root || resolve(import.meta.dirname, '../../..'), 'tests/the-matrix/tools/serve.mjs')));
const out = A.out || '/tmp/combat-live'; mkdirSync(out, { recursive: true });
const srv = await serve(0), url = `http://127.0.0.1:${srv.address().port}/games/the-matrix/?debug&q=${A.q || 'min'}`;
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];

async function open(opts) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage(); p.setDefaultTimeout(90000);
  p.on('pageerror', e => errors.push(e.stack || e.message));
  p.on('console', m => { if ((m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) || /^combat/.test(m.text())) errors.push(m.text()); });
  await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url); await p.waitForSelector('body[data-screen=title]', { state: 'attached' });
  return p;
}
const ev = (p, fn, a) => p.evaluate(fn, a);
const wait = (p, fn, a) => p.waitForFunction(fn, a, { timeout: 90000 }).catch(async e => { console.log('timed out:', String(fn), await ev(p, () => ({ s: __MX__.screen, st: __MX__.g?.state, f: __MX__.g?.player?.f?.state, err: __MX__.g?.errors }))); throw e; });
const snap = (p, n) => p.screenshot({ path: `${out}/${n}.png`, timeout: 120000 });
const fighting = p => wait(p, () => __MX__.g?.combat.enc && __MX__.g.combat.enemies.length > 0 && __MX__.g.free);
const choose = async (p, n, how = 'click') => { await p.waitForSelector('#choices:not([hidden]) button'); await p.waitForTimeout(400); await p[how](`#choices button:nth-of-type(${n})`); };
const count = (p, k) => wait(p, k => __MX__.g.combat.counts[k] > 0, k);
const wipe = p => ev(p, () => { const g = __MX__.g, e = g.combat.enc; e.pending.length = 0; for (const f of g.combat.enemies) g.combat.kill(f, g.player); });
const cuesOn = p => ev(p, () => getComputedStyle(document.getElementById('combat-cues')).visibility === 'visible');

try {
  if (!A.only || A.only === 'desk') {
    const p = await open({ viewport: { width: 1280, height: 720 } });
    await p.click('#help'); assert.match(await p.textContent('#helptext'), /chevron/); await p.keyboard.press('Escape');
    await p.click('#programs'); assert.equal(await p.locator('[data-mode=arena]').count(), 0); await snap(p, 'programs');
    await p.click('[data-mode=ladder]');
    await p.waitForSelector('#choices:not([hidden]) button'); await snap(p, 'ladder-pick');
    await choose(p, 2); await fighting(p);
    assert.equal(await ev(p, () => __MX__.g.player.cast), 'trinity');
    await ev(p, () => { __MX__.g.player.invulnerable = true; });
    await p.keyboard.press('KeyJ'); await count(p, 'light'); await p.waitForTimeout(500);
    await p.keyboard.press('KeyK'); await count(p, 'heavy'); await p.waitForTimeout(700);
    await p.keyboard.press('KeyC'); await count(p, 'dodge'); await p.waitForTimeout(600);
    await p.keyboard.down('KeyF'); await wait(p, () => __MX__.g.player.f.blocking); await p.keyboard.up('KeyF');
    await p.mouse.click(640, 360); await wait(p, () => __MX__.g.combat.counts.light > 1);
    await wait(p, () => __MX__.g.combat.enemies.some(e => e.f.tele)); assert.ok(await cuesOn(p)); await snap(p, 'ladder-fight');
    await wipe(p); await wait(p, () => !__MX__.g.combat.enc); await wait(p, () => getComputedStyle(document.getElementById('combat-cues')).visibility === 'hidden');
    await wait(p, () => JSON.parse(localStorage.getItem('the-matrix.combat-v1') || '{}')['ladder.warmup'] > 0);
    await wait(p, () => __MX__.g.beat === 1); await fighting(p);
    assert.equal(await ev(p, () => __MX__.g.player.cast), 'trinity');
    await ev(p, () => { __MX__.g.combat.kill(__MX__.g.player, __MX__.g.combat.enemies[0]); });
    await p.waitForSelector('body[data-screen=result]', { state: 'attached' }); assert.match(await p.textContent('#rtext'), /bout 2/); await snap(p, 'ladder-lost');
    await p.waitForTimeout(400); await p.click('#rnext'); await fighting(p); assert.equal(await ev(p, () => __MX__.g.beat), 1);
    await ev(p, () => __MX__.toTitle()); await p.waitForSelector('body[data-screen=title]', { state: 'attached' });
    console.log('ladder: menu, fighter choice, strikes, dodge, block, cues, record, next bout, defeat and retry OK');

    await p.click('#programs'); await p.click('[data-mode=survival]'); await choose(p, 1); await fighting(p);
    await ev(p, () => { __MX__.g.player.invulnerable = true; });
    const ammo = await ev(p, () => __MX__.g.player.f.ammo);
    for (let i = 0; i < 6; i++) { await p.keyboard.press('KeyJ'); await p.waitForTimeout(150); }
    await wait(p, a => __MX__.g.player.f.ammo < a, ammo); await snap(p, 'survival-fight');
    await p.keyboard.press('KeyX'); await wait(p, () => __MX__.g.player.f.reload > 0);
    await p.keyboard.press('KeyQ'); await wait(p, () => __MX__.g.combat.focusing); await p.waitForTimeout(300); await p.keyboard.press('KeyQ'); await wait(p, () => !__MX__.g.combat.focusing);
    await p.keyboard.press('KeyG'); await wait(p, () => __MX__.g.player.weapon === 'fists'); await p.waitForTimeout(500); await p.keyboard.press('KeyG'); await wait(p, () => __MX__.g.player.weapon === 'dual_pistol');
    await wipe(p); await p.waitForSelector('#choices:not([hidden]) button'); await snap(p, 'survival-perk'); await choose(p, 1);
    await wait(p, () => /wave 2/i.test(__MX__.g.combat.enc?.spec.text || ''));
    await ev(p, () => { __MX__.g.combat.kill(__MX__.g.player, null); });
    await p.waitForSelector('body[data-screen=result]', { state: 'attached' }); await snap(p, 'survival-end');
    assert.equal(await ev(p, () => JSON.parse(localStorage.getItem('the-matrix.combat-v1'))['survival.wave']), 1);
    await p.context().close();
    console.log('survival: loadout, firing, reload, bullet time, swap, upgrade, end of run OK');
  }
  if (!A.only || A.only === 'touch') {
    const p = await open({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    const cdp = await p.context().newCDPSession(p);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async sel => { const b = await p.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2, 1]; };
    await p.tap('#programs'); await p.tap('[data-mode=survival]'); await choose(p, 2, 'tap'); await fighting(p);
    await ev(p, () => { __MX__.g.player.invulnerable = true; });
    await p.waitForSelector('[data-act=attack]'); const hit = await mid('[data-act=attack]');
    await touch('touchStart', [100, 300]); await touch('touchMove', [70, 300]); await touch('touchStart', [70, 300], hit);
    await wait(p, () => __MX__.g.player.f.shots > 3 && __MX__.dev.stick[0] < -0.2); await snap(p, 'touch-fight'); await touch('touchEnd');
    await wait(p, () => !__MX__.dev.held.size);
    await p.tap('[data-act=dodge]'); await wait(p, () => __MX__.g.combat.counts.dodge + __MX__.g.combat.counts.dive > 0);
    await wait(p, () => __MX__.g.player.f.state === 'idle'); await ev(p, () => { __MX__.g.combat.pickups = []; __MX__.g.combat.enc.spec.drops = false; }); await p.tap('[data-act=swap]'); await wait(p, () => __MX__.g.player.weapon === 'fists');
    await p.waitForSelector('[data-act=special]'); await p.tap('[data-act=attack]'); await count(p, 'light'); await snap(p, 'touch-melee');
    await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(800); await snap(p, 'touch-portrait');
    await p.context().close();
    console.log('touch: move and fire together, dodge, swap, strike OK');
  }
} finally { await browser.close(); srv.close(); }
if (errors.length) { console.log(errors.join('\n')); process.exit(1); }
process.exit(0);
