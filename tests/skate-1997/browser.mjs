// Real input against an empty local serve-realtime: keyboard, multi-touch,
// offline play, persistence and two independent profiles in one live city.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const base = process.env.SKATE_URL || 'http://localhost:8766/games/skate-1997/';
assert.equal(new URL(base).hostname, 'localhost');
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];

async function open({ mobile = false, offline = false, query = '?q=min' } = {}) {
  const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 800, height: 500 } });
  const p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(String(e)));
  p.on('console', m => { if (/Shader Error|GL_INVALID|WebGL context lost|atlas full|no art for/i.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route('**/sdk/labs.js', r => r.abort());
  await p.goto(base + query);
  return p;
}
const wait = (p, f, arg) => p.waitForFunction(f, arg, { timeout: 60000 });
const screen = (p, s) => wait(p, s => document.body.dataset.screen === s, s);
const hud = p => p.locator('#hud').evaluate(e => ({ ...e.dataset }));
const until = (p, expr) => wait(p, new Function(`const h = document.getElementById('hud').dataset; return ${expr};`));

async function skipTo(p, press) {
  await screen(p, 'cine');
  for (let i = 0; i < 6 && await p.evaluate(() => document.body.dataset.screen) === 'cine'; i++) { await press('#skip'); await p.waitForTimeout(300); }
  await screen(p, 'play');
}

async function touch() {
  const p = await open({ mobile: true, offline: true });
  await screen(p, 'title');
  const cdp = await p.context().newCDPSession(p);
  const fingers = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type: 'touch' + type, touchPoints });
  const mid = async (id, n) => { const r = await p.locator('#' + id).boundingBox(); assert.ok(r.width >= 43.5 && r.height >= 43.5, `${id} is ${r.width}x${r.height}`); return { x: r.x + r.width / 2, y: r.y + r.height / 2, id: n }; };

  // menus scroll natively
  await p.tap('#setbtn');
  const r = await p.locator('#setbody').boundingBox(), at = { x: r.x + 30, y: r.y + r.height - 20, id: 1 };
  await fingers('Start', at); for (let i = 1; i <= 10; i++) await fingers('Move', { ...at, y: at.y - i * 25 }); await fingers('End');
  await wait(p, () => document.getElementById('setbody').scrollTop > 0);
  await p.tap('#d-set [data-close]');

  await p.tap('#play'); await skipTo(p, s => p.tap(s));
  await until(p, "h.mission === 'tape'");
  assert.equal((await hud(p)).online, '0');

  // steer and push with one thumb, flip with the other
  const s = await mid('stick', 11), f = await mid('t-flip', 12), up = { ...s, y: s.y - 50 };
  await fingers('Start', s); await fingers('Move', up);
  await until(p, '+h.speed > 5');
  await fingers('Start', up, f);
  await wait(p, () => document.getElementById('t-flip').getAttribute('aria-pressed') === 'true' && document.getElementById('stick').getAttribute('aria-pressed') === 'true');
  await until(p, '+h.tricks >= 1');
  await fingers('End');
  await wait(p, () => !document.querySelector('[data-game-controls] [aria-pressed=true]'));
  await until(p, '+h.score > 0');

  await fingers('Start', await mid('t-jump', 13)); await fingers('Cancel');
  await wait(p, () => !document.querySelector('[data-game-controls] [aria-pressed=true]'));
  assert.equal(await p.evaluate(() => visualViewport.scale), 1);

  await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(300);
  for (const id of ['stick', 't-jump', 't-flip', 't-grab', 't-boost', 't-pose', 't-manual', 'pause']) { const c = await mid(id, 1); assert.ok(c.x > 0 && c.x < 844 && c.y > 0 && c.y < 390, id); }
  await p.tap('#mapwrap'); await wait(p, () => document.getElementById('d-map').open);
  await p.tap('#d-map [data-close]'); await screen(p, 'play');
  await p.tap('#pause'); await screen(p, 'paused'); await p.tap('#resume'); await screen(p, 'play');
  await p.context().close();
  console.log('ok  touch: offline start, menu scroll, simultaneous stick and flip, cancel, rotation, map, pause');
}

async function keyboard() {
  const p = await open();
  await screen(p, 'title');
  // text entry in the shared panel still accepts typing
  await p.click('#labs-open'); await p.click('#labs-progress'); await p.click('#labs-devices summary');
  await p.fill('#labs-code', 'abc'); assert.equal(await p.inputValue('#labs-code'), 'abc'); await p.click('#labs-close');

  await p.click('#shopbtn'); await p.click('[data-tab=look]'); await p.click('#shopgrid .item[data-i="1"]');
  await wait(p, () => document.querySelector('#shopgrid .item[data-i="1"]').classList.contains('on'));
  await p.click('#d-shop [data-close]');
  await p.waitForTimeout(500); await p.reload(); await screen(p, 'title');
  assert.equal(await p.evaluate(() => window.__skate.game.save.look), 1, 'choice survives reload');

  await p.click('#session'); await screen(p, 'play');
  const a = await hud(p);
  await p.keyboard.down('KeyW'); await until(p, '+h.speed > 6');
  await p.keyboard.down('KeyD'); await p.waitForTimeout(250); await p.keyboard.up('KeyD');
  await p.keyboard.press('Space'); await until(p, "h.mode === 'air'");
  await until(p, "h.mode === 'ride'");
  await p.keyboard.press('KeyJ'); await until(p, '+h.score > 0');
  await p.keyboard.up('KeyW');
  const b = await hud(p); assert.ok(Math.hypot(b.x - a.x, b.z - a.z) > 5);
  await p.keyboard.press('Escape'); await screen(p, 'paused');
  await p.keyboard.press('Escape'); await screen(p, 'play');
  await p.context().close();
  console.log('ok  keyboard: text entry, shop choice persists, push, ollie, flip, pause');
}

async function live() {
  const a = await open(), b = await open();
  for (const p of [a, b]) { await screen(p, 'title'); await p.click('#play'); await skipTo(p, s => p.click(s)); }
  for (const p of [a, b]) await until(p, "h.online === '1' && h.peers === '1'");
  const peerX = p => p.evaluate(() => window.__skate.game.peers[0].x);
  await wait(b, () => !!document.querySelector('#tags .name'));
  const x0 = await peerX(b);
  await a.keyboard.down('KeyW'); await wait(b, x => window.__skate.game.peers[0].x > x + 5, x0); await a.keyboard.up('KeyW');
  await a.keyboard.press('Digit2'); await wait(b, () => document.getElementById('toasts').textContent.includes('Sick one!'));

  // both join the hub's event and one of them scores in it
  for (const p of [a, b]) { await p.keyboard.press('Escape'); await p.click('#p-quitm'); await screen(p, 'play'); }
  await wait(a, () => ['gather', 'play'].includes(document.getElementById('hud').dataset.event));
  for (const p of [a, b]) if (await p.isVisible('#joinbtn')) await p.keyboard.press('KeyG');
  await until(a, "h.event === 'play'"); await until(b, "h.event === 'play'");
  await a.evaluate(async () => {
    const g = window.__skate.game, L = await import('./js/rules.js'), w = g.ref, k = g.eventKind;
    const [x, z] = k === 'rush' ? L.canSpot(w, 0) : k === 'sprint' ? L.SPRINTS[w.venue].gates[0] : L.CAN_SPOTS[w.venue][0];
    g.place(x, z, 0); await new Promise(r => setTimeout(r, 300));
    if (k === 'jam' || k === 'crew') { g.player.addTrick('gap', 900); g.player.bank(); }
  });
  await wait(b, () => { const g = window.__skate.game; return Object.keys(g.ref.scores).some(id => +id !== g.me && g.ref.scores[id] > 0); });
  await wait(b, () => document.querySelectorAll('#crew li').length > 0);

  await a.keyboard.press('Escape'); await until(b, "h.peers === '0'");
  await a.click('#resume'); await until(b, "h.peers === '1'");
  await a.context().close(); await b.context().close();
  console.log('ok  live: two profiles see each other move, emote, share a refereed event, leave and rejoin');
}

async function capture() {
  const p = await open({ query: '?trailer=1&q=min' });
  await wait(p, () => !!window.__trailer);
  const run = () => p.evaluate(() => { const A = window.__trailer; A.setup({ start: { x: -80, z: 0, yaw: Math.PI / 2 }, drive: { path: [[0, 0]], v0: 8, moves: [{ at: 0.2, do: 'flip' }] } }); A.warm(1); return A.state(); });
  const s1 = await run(), s2 = await run(); assert.deepEqual(s1, s2); assert.ok(s1.x > -75);
  await p.context().close();
  console.log('ok  capture hook is deterministic');
}

try { await touch(); await keyboard(); await live(); await capture(); assert.deepEqual(errors, []); }
finally { await browser.close(); }
