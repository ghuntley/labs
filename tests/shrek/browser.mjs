// Real keyboard, mouse and multi-touch input, saved progress, two live profiles, offline play and capture.
// node tests/shrek/browser.mjs   (needs serve-realtime on :8766; SHREK_URL, ONLY=desk,touch,live,save,menu,capture)
import assert from 'node:assert/strict';
import { launch } from './tools/browser.mjs';

const url = process.env.SHREK_URL ?? 'http://localhost:8766/games/shrek/';
const only = process.env.ONLY, shots = process.env.SHOTS;
const want = k => !only || only.split(',').includes(k);
const browser = await launch({ args: ['--no-sandbox'] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };
const wide = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

async function open(opts = desk, query = '', { offline = false, menu = true } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(90000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket|ERR_FAILED|Ignored attempt to cancel/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(`${url}?q=min${query}`);
  if (menu) await screen(p, 'menu');
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg) => p.waitForFunction(fn, arg);
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const shot = async (p, n) => { if (shots) await p.screenshot({ path: `${shots}/${n}.png` }); };
const pos = p => ev(p, () => [...__SHREK__.g.player.pos]);
const centred = p => ev(p, () => [...document.querySelectorAll('#tl > *, #tc > *, #tr > *, #bc > *')].filter(e => {
  if (!e.getClientRects().length || !e.textContent.trim()) return false;
  const r = e.getBoundingClientRect(), x = (r.left + r.width / 2) / innerWidth, y = (r.top + r.height / 2) / innerHeight;
  return x > 0.35 && x < 0.65 && y > 0.38 && y < 0.62;
}).map(e => e.id));

// Multi-touch through the DevTools protocol.
async function fingers(p) {
  const c = await p.context().newCDPSession(p), on = new Map();
  const send = type => c.send('Input.dispatchTouchEvent', { type, touchPoints: [...on].map(([id, [x, y]]) => ({ id, x, y })) });
  return {
    down: (id, x, y) => { on.set(id, [x, y]); return send('touchStart'); },
    move: async (id, x, y, n = 5) => { const [x0, y0] = on.get(id); for (let i = 1; i <= n; i++) { on.set(id, [x0 + (x - x0) * i / n, y0 + (y - y0) * i / n]); await send('touchMove'); } },
    up: (id) => { const [x, y] = on.get(id); on.delete(id); return c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ id, x, y }] }); },
  };
}
const mid = async (p, sel) => { const b = await p.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };

try {
  if (want('desk')) {
    const p = await open(desk, '', { offline: true }); await shot(p, 'menu');
    await p.click('[data-open=opts]'); await p.fill('#o-shake', '0'); await p.fill('#o-voice', '0.5'); await shot(p, 'opts');
    await p.locator('.key').nth(4).click(); await p.keyboard.press('KeyT'); assert.equal(await ev(p, () => __SHREK__.prefs.keys.use[0]), 'KeyT');
    await p.click('#opts > button'); await p.keyboard.press('Escape');
    await p.click('[data-open=book]'); assert.equal(await p.locator('.chap').count(), 27); await shot(p, 'book');
    await p.locator('.more').first().click(); await p.waitForSelector('.scenes button'); await p.click('#d-book [data-close]');
    await p.goto(`${url}?q=min&ch=trial`); await screen(p, 'play');
    assert.equal(await ev(p, () => __SHREK__.V.settings.shake), 0);
    await p.waitForSelector('#goal:not([hidden])'); await shot(p, 'play'); assert.deepEqual(await centred(p), []);
    await p.keyboard.down('KeyW'); await p.waitForSelector('#use:not([hidden])'); await p.keyboard.up('KeyW');
    await p.waitForTimeout(300); await p.keyboard.press('KeyE');
    await p.waitForSelector('#choice button'); await shot(p, 'choice'); await p.waitForTimeout(400); await p.locator('#choice button').nth(1).click();
    await p.waitForSelector('#sub:not([hidden])'); await shot(p, 'sub'); assert.deepEqual(await centred(p), []);
    await p.keyboard.down('KeyX'); await p.waitForSelector('#prompt:not([hidden])'); await p.keyboard.up('KeyX');
    assert.equal(await ev(p, () => __SHREK__.g.vars.pick), 1); await shot(p, 'prompt');
    await p.waitForTimeout(200); await p.keyboard.press('Space');
    await p.waitForSelector('#vitals:not([hidden])'); await shot(p, 'fight');
    await p.keyboard.press('Escape'); await screen(p, 'paused'); await shot(p, 'paused');
    const t = await ev(p, () => __SHREK__.g.clock); await p.waitForTimeout(300); assert.equal(await ev(p, () => __SHREK__.g.clock), t);
    await p.click('#resume'); await screen(p, 'play');
    for (let i = 0; i < 80 && await ev(p, () => __SHREK__.g.state === 'play'); i++) { await p.keyboard.press('KeyJ'); await p.waitForTimeout(250); }
    await screen(p, 'result'); await shot(p, 'result'); await p.waitForTimeout(400); await p.click('#rquit'); await screen(p, 'menu');
    await p.context().close(); console.log('desktop OK');
  }

  if (want('save')) {
    const p = await open(desk, '', { offline: true });
    assert.equal(await p.textContent('#playl'), 'Open the book');
    await p.click('#play'); await screen(p, 'play');
    await ev(p, () => { const g = __SHREK__.g; g.memory.mark = 7; g.enter(g.chapter.scenes.length - 1); g.next(); });
    await screen(p, 'result'); assert.equal(await p.textContent('#rk'), 'Chapter 1 complete');
    await p.waitForTimeout(400); await p.click('#rnext'); await wait(p, () => document.body.dataset.ch === 'mob');
    await ev(p, () => { __SHREK__.g.fail('Testing'); }); await screen(p, 'result'); await p.waitForTimeout(400); await p.click('#rnext'); await screen(p, 'play');
    await p.reload(); await screen(p, 'menu');
    assert.equal(await p.textContent('#playl'), 'Continue'); assert.match(await p.textContent('#plays'), /^2\./); assert.match(await p.textContent('#record'), /1 of 27/);
    await p.click('#play'); await screen(p, 'play'); assert.equal(await ev(p, () => __SHREK__.g.memory.mark), 7);
    await p.context().close(); console.log('save OK');
  }

  if (want('touch')) for (const [name, o] of [['phone', phone], ['wide', wide]]) {
    const p = await open(o, '', { offline: true }), f = await fingers(p), { width: W, height: H } = o.viewport; await shot(p, name + '-menu');
    await p.tap('[data-open=book]'); await p.waitForSelector('.chap');
    await f.down(1, W / 2, H * 0.75); await f.move(1, W / 2, H * 0.3, 10); await f.up(1);
    await wait(p, () => document.getElementById('book').scrollTop > 50); await shot(p, name + '-book');
    await p.tap('#d-book [data-close]');
    await p.goto(`${url}?q=min&ch=trial`); await screen(p, 'play'); await p.waitForSelector('.tb-jump:not([hidden])'); await shot(p, name + '-play');
    assert.deepEqual(await centred(p), []);
    const a = await pos(p);
    await f.down(1, 90, H - 110); await f.move(1, 90, H - 150);
    await wait(p, () => __SHREK__.g.player.speed > 1);
    const j = await mid(p, '.tb-jump'); await f.down(2, ...j);
    await wait(p, () => !__SHREK__.g.player.grounded && __SHREK__.g.player.speed > 0.5); await f.up(2);
    await p.waitForSelector('.tb-use:not([hidden])'); await f.up(1);
    assert.ok((await pos(p))[2] > a[2] + 1); await wait(p, () => __SHREK__.g.player.speed === 0);
    const yaw = await ev(p, () => __SHREK__.g.cam.yaw);
    await f.down(3, W * 0.7, H * 0.4); await f.move(3, W * 0.6, H * 0.4); await f.up(3);
    await wait(p, y => Math.abs(__SHREK__.g.cam.yaw - y) > 0.05, yaw);
    await p.tap('.tb-use'); await p.waitForSelector('#choice button'); await shot(p, name + '-choice'); await p.waitForTimeout(400);
    await p.locator('#choice button').first().tap();
    await p.waitForSelector('#sub:not([hidden])'); await shot(p, name + '-sub'); assert.deepEqual(await centred(p), []);
    await f.down(4, ...(await mid(p, '#skipbtn'))); await p.waitForSelector('#prompt:not([hidden])'); await f.up(4); await shot(p, name + '-prompt');
    await p.waitForTimeout(200); await p.tap('.tb-jump');
    await p.waitForSelector('.tb-hit:not([hidden])'); await shot(p, name + '-fight'); assert.deepEqual(await centred(p), []);
    await p.tap('#pausebtn'); await screen(p, 'paused'); await shot(p, name + '-paused'); await p.tap('#resume'); await screen(p, 'play');
    await p.context().close(); console.log(name, 'touch OK');
  }

  if (want('live')) {
    const small = { viewport: { width: 800, height: 450 } };
    const a = await open(small), b = await open(small);
    for (const p of [a, b]) await wait(p, () => __SHREK__.online.client);
    // A shared sandbox through the story link.
    for (const p of [a, b]) { await ev(p, () => __SHREK__.playMode('trial')); await screen(p, 'play'); await ev(p, () => __SHREK__.online.join(__SHREK__.g, { kind: 'story', chapter: 0 })); }
    for (const p of [a, b]) await wait(p, () => __SHREK__.g.guests.size === 1);
    await a.keyboard.down('KeyD'); await a.waitForTimeout(500); await a.keyboard.up('KeyD'); await a.waitForTimeout(200);
    const at = await pos(a); await wait(b, x => Math.abs([...__SHREK__.g.guests.values()][0].pos[0] - x) < 0.3, at[0]);
    await a.keyboard.press('KeyG'); await b.waitForSelector('#feed div:has-text("waves")'); await shot(b, 'live');
    await a.keyboard.press('Escape'); await wait(b, () => __SHREK__.g.guests.size === 0);
    await a.click('#resume'); await ev(a, () => __SHREK__.online.join(__SHREK__.g, { kind: 'story', chapter: 0 })); await wait(b, () => __SHREK__.g.guests.size === 1);
    for (const [p, who] of [[a, 'shrek'], [b, 'fiona']]) { await ev(p, () => __SHREK__.toMenu()); await p.click('[data-open=modes]'); await p.click(`[data-who=${who}]`); await screen(p, 'play'); }
    for (const p of [a, b]) await wait(p, () => __SHREK__.g.arena?.ref && !__SHREK__.g.arena.ref.local && __SHREK__.g.arena.foes.size > 0 && __SHREK__.g.guests.size === 1);
    assert.match(await b.textContent('#net'), /2 heroes/);
    await ev(a, () => { __SHREK__.g.auto = true; });
    await wait(b, () => __SHREK__.online.world.kos > 0); await shot(b, 'arena');
    await a.context().close(); await wait(b, () => __SHREK__.g.guests.size === 0); await b.context().close();
    console.log('live OK');
  }

  if (want('menu')) {
    // The living backdrop, leaving it mid-load, and dodging by tapping either half of the screen.
    const p = await open({ viewport: { width: 800, height: 450 } }, '&backdrop', { offline: true });
    if (await ev(p, async () => !!(await import('/games/shrek/app/backdrop.js')).backdropChapter())) {
      await p.waitForSelector('body.live', { state: 'attached' }); await shot(p, 'backdrop');
      await p.reload(); await screen(p, 'menu'); await p.waitForTimeout(300);
    }
    await ev(p, () => { __SHREK__.playMode('trial'); }); await screen(p, 'play');
    assert.equal(await ev(p, () => __SHREK__.V.root.name), 'glade');
    await ev(p, () => { const g = __SHREK__.g; g.minigame({ kind: 'evade', control: 'none', buttons: ['hit', 'dodge'], labels: { hit: 'Left', dodge: 'Right' }, state: { lane: 0 }, draw() {}, update: (s, dt, g, i) => { if (i.take('hit')) s.lane--; if (i.take('dodge')) s.lane++; } }); });
    await wait(p, () => __SHREK__.g.ui.game);
    await p.mouse.click(700, 200); await wait(p, () => __SHREK__.g.ui.game.lane === 1);
    await p.mouse.click(100, 200); await wait(p, () => __SHREK__.g.ui.game.lane === 0);
    await p.context().close(); console.log('menu OK');
  }

  if (want('capture')) {
    const p = await open(desk, '&trailer=1', { menu: false }); await wait(p, () => window.__TRAILER__?.ready);
    await ev(p, async () => { await __TRAILER__.load('trial'); await __TRAILER__.skip(3); await __TRAILER__.step(1 / 60, 3); });
    const s = await ev(p, () => __TRAILER__.state()); assert.equal(s.ch, 'trial'); assert.deepEqual(s.faults, []);
    await p.context().close(); console.log('capture OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
