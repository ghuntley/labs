// Real touch, keyboard, persistence, two-profile co-op and the capture hook.
// Run against an empty serve-realtime; each Playwright context is its own guest.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import * as S from '../../games/chrono-fantasy/js/state.js';
import { xpFor } from '../../games/chrono-fantasy/js/data.js';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.AEON_URL ?? 'http://localhost:8766/games/chrono-fantasy/';
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];
const phone = { width: 390, height: 844 }, desk = { width: 1280, height: 720 };

// A mid-game chronicle in Aldermoor, near a roaming pack of monsters.
function veteran(party = [0, 1, 2]) {
  const s = S.newGame();
  Object.assign(s, { stage: 5, map: S.MAPLIST.indexOf('vale'), x: 34 * 16, y: 46 * 16, xp: xpFor(8), gold: 900, roster: 31, party, aeons: 7, relics: 0b110 });
  s.eq[party[0]] = 1;
  S.flag(s, 'met');
  return s;
}

async function open({ touch = false, offline = false, save, viewport, query = '' } = {}) {
  const ctx = await browser.newContext({ viewport: viewport ?? (touch ? phone : desk), hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (save) await p.addInitScript(d => { if (!localStorage.getItem('labs.chrono-fantasy.auto-v1')) localStorage.setItem('labs.chrono-fantasy.auto-v1', JSON.stringify({ data: d, rev: 'local:0', dirty: true })); }, save);
  if (offline) await p.route('**/sdk/labs.js', r => r.abort());
  await p.goto(url + query);
  await wait(p, { screen: 'title' });
  if (!offline) await p.waitForSelector('#labs-open');
  return p;
}
const wait = (p, m, timeout) => p.waitForFunction(m => Object.entries(m).every(([k, v]) => (document.body.dataset[k] ?? '') === String(v)), m, { timeout });
const stat = (p, k) => p.evaluate(k => document.body.dataset[k] ?? '', k);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const pos = p => p.evaluate(() => [__aeon.field.p.x, __aeon.field.p.y]);
const touch = (s, type, ...pts) => s.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
const center = async (p, sel) => { const b = await p.locator(sel).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const onScreen = (p, fn) => p.evaluate(`(() => { const g = __aeon, [x, y] = (${fn})(g); return [(x - g.cam.x) * g.r.scale, (y - g.cam.y) * g.r.scale]; })()`);
const cmd = (p, key) => p.locator(`#b-list [data-key="${key}"]`);
const finishFight = p => p.evaluate(() => { const b = __aeon.arena.b; for (const u of b.units) if (u.side) u.hp = 1; __aeon.arena.setAuto(true); __aeon.arena.speed = 4; });

// Press through dialogue until a condition holds.
async function talkThrough(p, until, press = () => p.keyboard.press('Enter')) {
  for (let i = 0; i < 300; i++) {
    if (await p.evaluate(until)) return;
    await press(); await sleep(120);
  }
  throw new Error('dialogue never ended: ' + JSON.stringify(await p.evaluate(() => ({ ...document.body.dataset }))));
}

try {
  // ------------------------------------------------------------ offline desktop
  {
    const p = await open({ offline: true });
    assert.equal(await p.evaluate(() => !!__aeon.sound.ctx), false, 'audio waits for a gesture');
    await p.click('#open-settings');
    await p.fill('#opt-shake', '0');
    await p.click('#opt-text');
    assert.equal(await p.evaluate(() => __aeon.fx.opts.shake), 0);
    await p.waitForFunction(() => __aeon.sound.ctx?.state === 'running' && __aeon.sound.cur?.srcs.length > 0);
    await p.keyboard.press('Escape');
    await wait(p, { panel: '' });

    await p.click('#new-game');
    await wait(p, { dlg: 'nar' });
    await talkThrough(p, () => __aeon.dlg.cur?.kind === 'say');
    await p.click('#dlg-skip');
    await wait(p, { screen: 'field', map: 'pass', live: '' });
    assert.equal(await p.textContent('#live-text'), 'Solo');

    const [, y0] = await pos(p);
    await p.keyboard.down('KeyW'); await sleep(400); await p.keyboard.up('KeyW');
    const [, y1] = await pos(p);
    assert.ok(y1 < y0 - 15, 'W walks north');
    await sleep(200);
    const [, y2] = await pos(p); await sleep(200);
    assert.equal((await pos(p))[1], y2, 'release stops');

    await p.keyboard.press('Escape'); await wait(p, { panel: 'menu' });
    await p.keyboard.press('KeyE');
    assert.equal(await p.getAttribute('[data-tab="aeons"]', 'aria-selected'), 'true');
    await p.keyboard.press('Escape'); await wait(p, { panel: '' });

    // Walk into the first battle and fight by hand.
    await p.keyboard.press('KeyG');
    await talkThrough(p, () => __aeon.mode === 'battle');
    await wait(p, { fight: 'p1', coop: '' });
    await cmd(p, 'tech').click();
    await cmd(p, 'beam_f').click();
    await p.locator('#b-list [data-key^="t"]').first().click();
    for (let i = 0; i < 4 && !(await p.evaluate(() => __aeon.timings)); i++) {
      await p.waitForFunction(() => { const c = __aeon.arena.cur; return c?.win && !c.win.used && c.t > c.win.at - 0.06; }, null, { polling: 'raf' });
      await p.keyboard.press('Space');
    }
    assert.ok(await p.evaluate(() => __aeon.timings > 0), 'timed strike by keyboard');
    await p.keyboard.press('Escape'); await wait(p, { panel: 'ask' });
    const t = await p.evaluate(() => __aeon.arena.b.t); await sleep(300);
    assert.equal(await p.evaluate(() => __aeon.arena.b.t), t, 'pause holds the clock');
    await p.click('#resume');
    await p.keyboard.press('KeyF');
    assert.equal(await p.getAttribute('#b-auto', 'aria-pressed'), 'true');
    await finishFight(p);
    await wait(p, { panel: 'results', wins: 1 });
    await sleep(900);
    await p.click('#continue');
    await wait(p, { screen: 'field' });
    const gold = await stat(p, 'gold');
    assert.ok(+gold > 120);

    // The chronicle survives a reload.
    await p.reload();
    await wait(p, { screen: 'title' });
    assert.equal(await p.evaluate(() => __aeon.opts.shake), 0);
    await p.click('#continue-game');
    await wait(p, { screen: 'field', gold });
    await p.context().close();
    console.log('Offline desktop: settings, audio, dialogue, walking, menu, manual battle, timed strike, pause, save and continue OK');
  }

  // ------------------------------------------------------------ touch
  {
    const p = await open({ touch: true, offline: true, save: veteran() });
    const f = await p.context().newCDPSession(p);
    await p.tap('#continue-game');
    await wait(p, { screen: 'field', map: 'vale' });
    await p.waitForSelector('#btn-act');

    // Drag to walk; a second finger on A acts without dropping the stick.
    const [x0] = await pos(p);
    await touch(f, 'touchStart', [100, 700]);
    for (let i = 1; i <= 5; i++) await touch(f, 'touchMove', [100 - i * 8, 700]);
    await sleep(350);
    const [x1] = await pos(p);
    assert.ok(x1 < x0 - 10, 'stick walks west');
    const a = await center(p, '#btn-act');
    await touch(f, 'touchStart', [60, 700], a);
    await sleep(250);
    assert.ok((await pos(p))[0] < x1 - 5, 'walking continues under a second finger');
    await touch(f, 'touchCancel');
    await sleep(250);
    assert.equal(await p.evaluate(() => __aeon.input.x), 0, 'cancel releases the stick');
    assert.equal(await p.evaluate(() => visualViewport.scale), 1);

    // Tap the ground to walk there.
    const [x2, y2] = await pos(p);
    const target = await onScreen(p, 'g => [g.field.p.x + 30, g.field.p.y]');
    await p.touchscreen.tap(...target);
    await p.waitForFunction(([x, y]) => Math.hypot(__aeon.field.p.x - x, __aeon.field.p.y - y) > 15, [x2, y2]);

    // Talk to the peddler with A and buy something.
    await p.evaluate(() => { const g = __aeon, e = g.field.ents.find(e => e.id === 'shopV'); Object.assign(g.field.p, { x: e.x, y: e.y + 14, dir: 1 }); g.field.stopPath(); });
    await p.waitForSelector('#btn-act.can');
    await p.touchscreen.tap(...(await center(p, '#btn-act')));
    await wait(p, { dlg: 'say' });
    await talkThrough(p, () => document.body.dataset.panel === 'shop', () => p.tap('#dlg-box', { timeout: 1000 }).catch(() => {}));
    await p.tap('#shop [data-k="tonic"]');
    assert.equal(await p.evaluate(() => __aeon.s.gold), 870);
    await p.tap('#shop [data-close]');
    await wait(p, { screen: 'field' });

    // Menu: scroll with a finger, swap heroes, equip.
    await p.tap('#btn-menu .burger');
    await wait(p, { panel: 'menu' });
    await p.tap('[data-k="h0"]'); await p.tap('[data-k="h1"]');
    assert.deepEqual(await p.evaluate(() => __aeon.s.party), [1, 0, 2]);
    const [mx, my] = await center(p, '#menu .pbody');
    await touch(f, 'touchStart', [mx, my + 200]);
    for (let i = 1; i <= 12; i++) { await touch(f, 'touchMove', [mx, my + 200 - i * 25]); await sleep(16); }
    await touch(f, 'touchEnd');
    await p.waitForFunction(() => document.querySelector('#menu .pbody').scrollTop > 50);
    await p.tap('[data-tab="aeons"]');
    await p.tap('[data-k="a1"]');
    assert.equal(await p.evaluate(() => __aeon.s.eq[1]), 2);
    await p.tap('#menu [data-close]');
    await wait(p, { panel: '' });

    // Battle by touch: command, tap the foe itself, timed strike, rotate.
    await p.evaluate(() => { const g = __aeon; g.encounter(g.field.ents.find(e => e.t === 'foe')); });
    await wait(p, { screen: 'battle' });
    for (let i = 0; i < 4 && !(await p.evaluate(() => __aeon.timings)); i++) {
      await cmd(p, 'attack').tap();
      await p.locator('#b-list [data-key^="t"]').first().waitFor();
      await sleep(200);
      await p.touchscreen.tap(...(await onScreen(p, 'g => { const a = g.arena, v = a.views[a.list.cur.tid]; return [v.x, v.y - v.h / 2]; }')));
      assert.ok(await p.evaluate(() => __aeon.cmds > 0), 'tapping a foe targets it');
      const hit = await p.waitForFunction(() => { const c = __aeon.arena.cur; return c?.win && !c.win.used && c.t > c.win.at - 0.1; }, null, { polling: 'raf', timeout: 4000 }).catch(() => null);
      const box = hit && await p.locator('#b-strike').boundingBox({ timeout: 300 }).catch(() => null);
      if (box) await p.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    }
    assert.ok(await p.evaluate(() => __aeon.timings > 0), 'timed strike by touch');
    await p.setViewportSize({ width: 844, height: 390 });
    await cmd(p, 'attack').waitFor();
    const fits = await p.evaluate(() => { const l = document.getElementById('b-list'); return l.scrollHeight <= l.clientHeight + 1; });
    assert.ok(fits, 'every command fits in landscape');
    await p.tap('#b-auto');
    await finishFight(p);
    await wait(p, { panel: 'results' });
    await sleep(900);
    await p.tap('#continue');
    await wait(p, { screen: 'field' });

    // Offline raid with wandering allies.
    await p.setViewportSize(phone);
    await p.tap('#btn-live');
    await p.tap('#raid-go');
    await wait(p, { screen: 'battle', fight: 'raid', coop: '' });
    await p.tap('#b-pause');
    await p.getByText('Withdraw from the raid').tap();
    await wait(p, { screen: 'field', map: 'vale' });
    await p.context().close();
    console.log('Touch: stick, two fingers, cancel, tap to walk, shop, scrolling, party swap, battle, rotation, offline raid OK');
  }

  // ------------------------------------------------------------ two live profiles
  {
    const a = await open({ save: veteran([0, 1, 2]) });
    const b = await open({ touch: true, save: veteran([3, 4, 1]) });
    await a.click('#continue-game'); await b.tap('#continue-game');
    await wait(a, { live: 1, peers: 1 }); await wait(b, { live: 1, peers: 1 });
    assert.equal(await a.textContent('#live-text'), '2 online');

    await a.keyboard.down('KeyA'); await sleep(300); await a.keyboard.up('KeyA');
    await sleep(300);
    const [ax] = await pos(a);
    await b.waitForFunction(x => Math.abs([...__aeon.net.peers.values()][0].x - x) < 3, ax);
    await a.keyboard.press('Digit6');
    await b.waitForFunction(() => [...__aeon.net.peers.values()][0].emote?.s === 'Hi!');

    await a.keyboard.press('KeyT');
    await a.click('.peer .link');
    await b.tap('#accept-link');
    await wait(a, { mates: 1 }); await wait(b, { mates: 1 });
    await a.keyboard.press('Escape');

    // Walk into a pack: both players land in one hub-run battle.
    await a.evaluate(() => { Object.assign(__aeon.field.p, { x: 41 * 16, y: 46 * 16 }); });
    await a.keyboard.down('KeyD');
    await wait(a, { screen: 'battle', coop: 1 }).finally(() => a.keyboard.up('KeyD'));
    await wait(b, { screen: 'battle', coop: 1, fight: await stat(a, 'fight') });
    const id = await a.evaluate(() => __aeon.remote.id);
    assert.equal(await b.evaluate(() => __aeon.remote.id), id);
    const mine = p => p.evaluate(() => __aeon.arena.b.units.filter(u => __aeon.arena.src.mine(u)).map(u => u.id));
    const [ma, mb] = [await mine(a), await mine(b)];
    assert.ok(ma.length && mb.length && !ma.some(i => mb.includes(i)), 'each player commands their own heroes');

    // A resonant combo across both players.
    await Promise.all([a, b].map(p => p.waitForFunction(() => __aeon.arena.b.units.filter(u => !u.side).every(u => u.atb >= 100))));
    await cmd(a, 'combo').click();
    await a.locator('#b-list .reso:not(.off)').first().click();
    await a.locator('#b-list [data-key^="t"]').first().click({ timeout: 1500 }).catch(() => {});
    await b.waitForFunction(() => __aeon.arena.b.stats.reso === 1);

    await a.keyboard.press('KeyF'); await b.tap('#b-auto');
    for (const p of [a, b]) await wait(p, { panel: 'results', wins: 1 }, 90000);
    await sleep(900);
    await a.click('#continue'); await b.tap('#continue');
    for (const p of [a, b]) await wait(p, { screen: 'field' });

    // Raid together; one drops off the network and carries on alone.
    await b.tap('#btn-live'); await b.tap('#raid-go');
    for (const p of [a, b]) await wait(p, { screen: 'battle', fight: 'raid', coop: 1 });
    await a.context().setOffline(true);
    await a.evaluate(() => __aeon.net.client.close());
    await wait(a, { screen: 'battle', fight: 'raid', coop: '' });
    assert.ok(await a.evaluate(() => __aeon.arena.src.carried));
    await a.context().close();

    // An invite link joins a fresh guest to the host's party.
    await b.tap('#b-pause'); await b.getByText('Leave this battle').tap();
    await wait(b, { screen: 'field', mates: 0 }, 45000);
    const invite = await b.evaluate(() => __aeon.inviteURL());
    const c = await open({ save: veteran(), query: new URL(invite).search });
    await c.click('#continue-game');
    await wait(c, { mates: 1 }); await wait(b, { mates: 1 });
    await c.context().close(); await b.context().close();
    console.log('Two profiles: presence, emotes, linking, shared battle, resonant combo, shared victory, raid, fallback, invite OK');
  }

  // ------------------------------------------------------------ quick raid
  {
    const a = await open(), b = await open();
    await a.click('#quick-raid'); await a.click('#pick-hob');
    await wait(a, { fight: 'raid', coop: 1 });
    await b.click('#quick-raid'); await b.click('#pick-bram');
    await wait(b, { fight: 'raid', coop: 1 });
    assert.equal(await a.evaluate(() => __aeon.remote.id), await b.evaluate(() => __aeon.remote.id), 'strangers share a raid');
    await a.context().close(); await b.context().close();
    console.log('Quick raid: drop-in matchmaking OK');
  }

  // ------------------------------------------------------------ capture hook
  {
    const run = async () => {
      const p = await browser.newPage({ viewport: { width: 960, height: 540 } });
      const net = [];
      p.on('pageerror', e => errors.push(e.message));
      p.on('request', r => { if (/\/sdk\/|\/realtime\//.test(r.url())) net.push(r.url()); });
      await p.goto(url + '?trailer=1');
      await p.waitForFunction(() => !!window.__AEON__);
      const out = await p.evaluate(async () => {
        const A = __AEON__;
        await A.load({ map: 'vale', x: 28, y: 48, dir: 1, clear: true });
        const y = A.game.field.p.y, t = A.state().t;
        A.move(0, -1); await A.step(1 / 60, 60); A.move(0, 0);
        const moved = y - A.game.field.p.y, dt = A.state().t - t;
        await A.fight('b2'); A.auto(); await A.step(1 / 30, 150);
        return { moved, dt, hp: A.game.arena.b.units.map(u => u.hp), sfx: A.log.length > 0 };
      });
      assert.deepEqual(net, []);
      await p.close();
      return out;
    };
    const one = await run();
    assert.ok(Math.abs(one.dt - 1) < 1e-6 && one.moved > 70 && one.sfx);
    assert.deepEqual(await run(), one, 'capture is deterministic');
    console.log('Trailer hook: offline, stepped and deterministic OK');
  }
  assert.deepEqual(errors, []);
} catch (e) {
  console.error(errors);
  for (const c of browser.contexts()) for (const p of c.pages()) console.error(await p.evaluate(() => JSON.stringify(document.body.dataset)).catch(() => ''));
  throw e;
} finally {
  await browser.close();
}
