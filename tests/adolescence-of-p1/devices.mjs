// Plays through every kind of scene on phone, tablet and desktop screens and checks that
// controls are reachable and that no text sits in the middle of the gameplay screen.
// ENGINE=webkit runs Safari's engine (needs `playwright-core install webkit`).
// ONLY=iphone,tablet picks devices. SHOTS=dir saves screenshots.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { hudText, inMiddle } from './layout.mjs';
import { screen, wait, ev, mode, go, near, finish, pos, answer, steady, calm } from './drive.mjs';
import { CHAPTERS } from '../../games/adolescence-of-p1/js/story/index.js';
import { linesOf } from '../../games/adolescence-of-p1/core/game.js';
const pw = createRequire(import.meta.url)('playwright-core');
const url = process.env.P1_URL ?? 'http://localhost:8766/games/adolescence-of-p1/';
const engine = process.env.ENGINE || 'chromium', q = process.env.Q || 'min';
const browser = engine === 'webkit' ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const like = (name, w, h) => { const { defaultBrowserType, ...d } = pw.devices[name]; return { ...d, viewport: { width: w, height: h }, deviceScaleFactor: 1 }; };
const DEVICES = {
  iphone: like('iPhone 14', 390, 664), 'iphone-wide': like('iPhone 14 landscape', 750, 340),
  android: like('Pixel 7', 412, 839), 'android-small': like('Galaxy S9+', 360, 640), 'android-wide': like('Pixel 7 landscape', 863, 360),
  tablet: like('iPad (gen 7)', 810, 1080), 'tablet-wide': like('iPad (gen 7) landscape', 1080, 810),
  desktop: { viewport: { width: 1280, height: 720 } }, laptop: { viewport: { width: 1024, height: 600 } },
};
const errors = [], faults = [];

// The longest strings the story has, so the check covers the worst case.
const longest = a => a.reduce((x, y) => (y.t.length > x.t.length ? y : x));
const steps = CHAPTERS.flatMap(c => c.scenes.flatMap(s => s.steps));
const LONG = { line: longest(CHAPTERS.flatMap(linesOf).filter(l => l.w !== 'n')), sub: longest(steps.flatMap(s => s.during || [])) };

async function run(name, opts) {
  const touch = !!opts.hasTouch, ctx = await browser.newContext(opts), p = await ctx.newPage();
  await ctx.addInitScript(() => localStorage.setItem('adolescence-of-p1.prefs-v1', JSON.stringify({ autoText: false, textSpeed: 3, online: false })));
  p.setDefaultTimeout(90000);
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource|WebSocket|GPU stall|GL Driver|Automatic fallback|AudioContext/.test(m.text())) errors.push(`${name}: ${m.text()}`); });
  await p.goto(`${url}?debug&q=${q}&voice=0`);
  await p.waitForSelector('body[data-screen=title]', { state: 'attached' }); await wait(p, () => window.P1);
  const tap = sel => touch ? p.tap(sel) : p.click(sel);
  const cdp = touch && engine === 'chromium' ? await ctx.newCDPSession(p) : null;
  // A finger held down and dragged. WebKit has no driver for that, so it gets pointer events.
  const finger = async (type, x, y) => {
    if (cdp) return cdp.send('Input.dispatchTouchEvent', { type: { down: 'touchStart', move: 'touchMove', up: 'touchEnd' }[type], touchPoints: type === 'up' ? [] : [{ x, y, id: 0 }] });
    await ev(p, ([type, x, y]) => {
      if (type === 'down') window.__finger = document.elementFromPoint(x, y);
      window.__finger.dispatchEvent(new PointerEvent('pointer' + type, { pointerId: 41, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true, composed: true }));
    }, [type, x, y]);
  };
  const mid = async sel => { const b = await p.locator(sel).boundingBox(); assert.ok(b, `${name}: ${sel} shown`); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const holdOn = async (sel, fn, arg) => { const [x, y] = await mid(sel); await finger('down', x, y); await wait(p, fn, arg); await finger('up', x, y); };
  const steer = async (dx, dy, fn, arg) => {
    if (!touch) { const k = dx > 0 ? 'KeyD' : dx < 0 ? 'KeyA' : 'KeyW'; await p.keyboard.down(k); await wait(p, fn, arg); await p.keyboard.up(k); return; }
    const [x, y] = await mid('#stick'); await finger('down', x, y); await finger('move', x + dx / 2, y + dy / 2); await finger('move', x + dx, y + dy);
    await wait(p, fn, arg); await finger('up', x + dx, y + dy);
    await wait(p, () => !P1.input.touch.x && !P1.input.touch.y);
  };
  const press = (id, key) => touch ? p.tap(id) : p.keyboard.press(key);
  const tapAt = at => (touch ? p.touchscreen.tap(...at) : p.mouse.click(...at));
  // Fill the corner a busy live room would use.
  await ev(p, () => {
    const $ = id => document.getElementById(id), vis = P1.hud.vis.bind(P1.hud);
    P1.hud.vis = (id, on) => vis(id, id === 'linkbox' || on); $('linkbox').hidden = false; $('linklabel').textContent = 'Charge 4/10';
    new MutationObserver(() => { if (!$('crew').children.length) $('crew').innerHTML = '<li>Node 7072486 · here</li><li>Node 7F79051 · ch. 12</li><li>Node 83C88A3 · here</li>'; }).observe($('crew'), { childList: true });
    $('crew').append(document.createElement('li')); $('crew').replaceChildren();
  });
  const check = async what => {
    await p.waitForTimeout(450);
    const boxes = await ev(p, hudText);
    assert.ok(boxes.length, `${name} ${what}: HUD has text`);
    for (const b of boxes) {
      if (inMiddle(b)) faults.push(`${name} ${what}: #${b.id} "${b.text}" in the middle (${b.y0.toFixed(2)}-${b.y1.toFixed(2)})`);
      if (b.x0 < -0.01 || b.x1 > 1.01 || b.y0 < -0.01 || b.y1 > 1.01) faults.push(`${name} ${what}: #${b.id} off screen`);
    }
    const bad = await ev(p, () => {
      const R = s => [...document.querySelectorAll(s)].filter(e => e.getClientRects().length && e.id !== 'combo').map(e => [e.id || e.className, e.getBoundingClientRect()]);
      const hit = (a, b) => a.left < b.right - 3 && a.right > b.left + 3 && a.top < b.bottom - 3 && a.bottom > b.top + 3, out = [];
      const L = R('#tl > *'), T = R('#tr > *'), D = R('#dock > *'), P = R('#pads button, #stick');
      for (const [A, B] of [[L, T], [L, D], [T, D], [[...L, ...T, ...D], P]]) for (const [i, a] of A) for (const [j, b] of B) if (hit(a, b)) out.push(`#${i} overlaps #${j}`);
      const over = document.querySelector('.over:not([hidden])');
      for (const e of (over || document).querySelectorAll(over ? 'button' : '#hud button, #pads button')) {
        if (!e.getClientRects().length) continue; const r = e.getBoundingClientRect();
        if (!e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) out.push(`#${e.id || e.textContent} cannot be reached`);
      }
      return out;
    });
    for (const b of bad) faults.push(`${name} ${what}: ${b}`);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${engine}-${name}-${what}.jpg`, quality: 70 });
  };

  const aside = () => ev(p, L => { P1.game.said = 99; P1.hud.hint(''); P1.hud.sub(L.sub, 30); }, LONG);

  // menus fit and scroll
  for (const id of ['#play', '#chapters', '#coop', '#settings']) { await p.locator(id).scrollIntoViewIfNeeded(); const [x, y] = await mid(id); assert.ok(await ev(p, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${name}: ${id} reachable`); }
  await tap('#settings'); await tap('#o-invert'); await tap('#o-invert'); await tap('#dlg-settings [data-close]');
  await tap('#chapters'); await p.locator('#chlist [data-ch="37"]').scrollIntoViewIfNeeded(); await tap('#dlg-ch [data-close]');

  // dialogue and walking
  await tap('#play'); await mode(p, 'say'); await check('open');
  await wait(p, () => P1.game.lineT > 0.2); await ev(p, () => P1.hud.finishLine()); await tap('#next'); await wait(p, () => !P1.game.line?.t.startsWith('Most things'));
  await ev(p, L => { P1.game.say(L.line); P1.game.events.length = 0; P1.hud.say(L.line, true); P1.hud.hint('Dialogue plays on by itself. Tap to skip a line.', 20); P1.hud.caption('Typewriter clatters'); P1.hud.drop('card'); }, LONG);
  await check('long-line');
  if (touch) await holdOn('#skip', () => P1.game.mode === 'walk'); else { await p.keyboard.down('Tab'); await mode(p, 'walk'); await p.keyboard.up('Tab'); }
  await mode(p, 'walk'); await check('walk');
  await steer(0, -60, ([x, z]) => Math.hypot(P1.game.me.x - x, P1.game.me.z - z) > 0.8, await pos(p));
  await near(p, 'need'); await check('prompt');
  await press('#t-a', 'KeyE'); await mode(p, 'say'); await check('walk-talk');

  await go(p, '13.1', 'ask'); await check('ask'); await tap('#opts-c button'); await wait(p, () => P1.game.mode !== 'ask');
  await go(p, '3.3', 'walk'); await check('sneak');

  // inside core memory
  await go(p, '17.1', 'core'); await calm(p); await check('core-hint'); await aside(); await check('core');
  await steer(60, 0, x => P1.game.chal.p.x > x + 1.5, await ev(p, () => P1.game.chal.p.x));
  await press('#t-b', 'Space'); await wait(p, () => P1.game.chal.cool > 0);

  // the map
  await go(p, '29.4', 'net'); await aside(); await check('net');
  let r = await answer(p); await tapAt(r.at); await wait(p, i => P1.game.chal.work === i || P1.game.chal.nodes[i].own, r.i);

  // boards
  await go(p, '16.1', 'tumbler'); await steady(p); await aside(); await check('tumbler');
  await wait(p, () => P1.game.chal.lock <= 0); await tapAt(await ev(p, () => [P1.board.box.cx, P1.board.box.cy])); await wait(p, () => P1.game.chal.i === 1);
  await go(p, '33.3', 'trace'); await aside(); await check('trace');
  r = await answer(p); await tapAt(r.at); await wait(p, () => P1.game.chal.found === 1);
  await go(p, '23.2', 'trace'); await aside(); await check('pairs');
  await go(p, '8.1', 'console'); await wait(p, () => P1.game.chal.jobs.length); await aside(); await check('console');
  r = await answer(p); await tapAt(r.at); await wait(p, () => P1.game.chal.done === 1);
  await go(p, '24.2', 'switch'); await ev(p, () => { const l = P1.game.chal.lines[5]; l.warn = l.max = 60; }); await aside(); await check('switch');
  await tapAt(await ev(p, () => P1.board.center(5))); await wait(p, () => P1.game.chal.saved >= 1);
  await go(p, '24.1', 'lattice'); await aside(); await check('lattice');
  await go(p, '4.1', 'beads'); await aside(); await check('beads');
  await tapAt(await ev(p, () => P1.board.center(8))); await wait(p, () => P1.game.chal.b[8] === 1);

  // scuffles
  await go(p, '27.1', 'brawl'); await calm(p); await aside(); await check('brawl');
  await press('#t-a', 'KeyJ'); await wait(p, () => P1.game.chal.foes[0].hp < P1.game.chal.foes[0].max);
  await press('#t-b', 'Space'); await wait(p, () => P1.game.chal.cool > 0);
  await go(p, '37.2', 'brawl'); await check('wall');
  await tapAt([opts.viewport.width / 2, opts.viewport.height / 2]); await wait(p, () => P1.game.chal.hits > 0);

  // failure and the end of a chapter
  await go(p, '36.1', 'net');
  await ev(p, () => P1.game.chal.lose('The switching centers went dark before you got home.')); await p.waitForSelector('#failed:not([hidden])'); await check('failed');
  await tap('#retry'); await mode(p, 'play');
  await ev(p, () => P1.skipGoal()); await wait(p, () => !P1.game.chal);
  await finish(p); await check('end');
  await tap('#go'); await wait(p, () => P1.game.ci === 36 && !P1.busy);
  await tap('#pause'); await screen(p, 'paused');
  await tap('#quit'); await screen(p, 'title');
  assert.equal(await p.textContent('#playt'), 'Continue');

  await tap('#coop'); await wait(p, () => P1.coop?.S && !P1.busy); await check('coop');
  r = await answer(p); await tapAt(r.at); await wait(p, i => P1.coop.work === i || P1.coop.nodes[i].own, r.i);
  await ctx.close();
  console.log(`${engine} ${name} ${opts.viewport.width}x${opts.viewport.height}: played through`);
}

// Voices decode and play after the first tap, and the fuller renderer draws.
async function voiced() {
  const ctx = await browser.newContext(DEVICES.iphone), p = await ctx.newPage(); p.setDefaultTimeout(120000);
  p.on('pageerror', e => errors.push(`voiced: ${e.message}`));
  p.on('console', m => { if (m.type() === 'error' && /THREE|WebGL|shader/i.test(m.text())) errors.push(`voiced: ${m.text().slice(0, 300)}`); });
  await p.goto(`${url}?debug&q=${process.env.Q || 'medium'}`);
  await p.waitForSelector('body[data-screen=title]', { state: 'attached' }); await wait(p, () => window.P1);
  await p.tap('#play');
  await wait(p, () => P1.voice.speaking && P1.voice.pos > 0.3 && P1.voice.mouth);
  const lit = await ev(p, () => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); P1.view.fade = 0; P1.view.update(0.016); P1.view.render(0.016); x.drawImage(document.getElementById('scene'), 0, 0, 32, 32); const d = x.getImageData(0, 0, 32, 32).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / 3072; });
  assert.ok(lit > 8, `the scene is drawn (${lit})`);
  await ctx.close();
  console.log(`${engine} voiced: speech plays and the scene is drawn`);
}

try {
  const names = process.env.ONLY ? process.env.ONLY.split(',') : [...Object.keys(DEVICES), 'voiced'];
  for (const n of names) await (n === 'voiced' ? voiced() : run(n, DEVICES[n]));
  assert.deepEqual(faults, []);
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
