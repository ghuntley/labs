// Plays through every kind of scene on phone, tablet and desktop screens and checks that
// controls are reachable and that no text sits in the middle of the gameplay screen.
// ENGINE=webkit runs Safari's engine (needs `playwright-core install webkit`).
// ONLY=iphone,tablet picks devices. SHOTS=dir saves screenshots.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { hudText, inMiddle } from './layout.mjs';
const pw = createRequire(import.meta.url)('playwright-core');
const url = process.env.RECURSION_URL ?? 'http://localhost:8766/games/recursion/';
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
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const ev = (p, fn, arg) => p.evaluate(fn, arg);

// The longest strings the story has, so the check covers the worst case.
const LONG = {
  narr: 'She pictures the machine she has dreamed of for years, and the title of a patent she has never filed. An immersive platform for projecting long-term memories.',
  line: "There is no past. When our ancestors crawled out of the sea they could suddenly see farther than they could reach. That's where planning began. Where mind began.",
  cue: 'Cliffs and fog. A fire at Timber Cove. She crushes her phone under her boot so he can never use her parents to find her.',
  clue: 'Shifts in Hong Kong, Seoul, Paris, Glasgow. Memory tourism in São Paulo.',
};

async function run(name, opts) {
  const touch = !!opts.hasTouch, ctx = await browser.newContext(opts), p = await ctx.newPage();
  await ctx.addInitScript(() => localStorage.setItem('recursion.prefs-v1', JSON.stringify({ autoText: false, online: false, captions: true })));
  p.setDefaultTimeout(90000);
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource|WebSocket|GPU stall|GL Driver|Automatic fallback|AudioContext|styleMedia/.test(m.text())) errors.push(`${name}: ${m.text()}`); });
  await p.goto(`${url}?debug&q=${q}&voice=0${(process.env.RC_GFX ? `&gfx=${process.env.RC_GFX}` : '')}`);
  const screen = s => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
  await screen('title'); await wait(p, () => window.RC);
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
    await wait(p, fn, arg); await finger('up', x + dx, y + dy); await wait(p, () => !RC.input.sx && !RC.input.sy);
  };
  const press = (id, key) => touch ? p.tap(id) : p.keyboard.press(key);
  const mode = m => wait(p, m => !RC.busy && RC.game?.mode === m && document.getElementById('hud').dataset.mode === m, m);
  const go = async (c, s, k) => { await ev(p, ([c, s, k]) => { RC.startGame(c, s, { step: k }); }, [c, s, k]); await wait(p, ([c, s, k]) => { const d = document.getElementById('hud').dataset; return !RC.busy && d.ch == c && d.sc == s && d.step == k; }, [c, s, k]); };
  const cue = () => ev(p, L => { RC.game.cue = { w: 'n', t: L.cue }; RC.game.cueT = 60; }, LONG);
  const shot = async what => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${engine}-${name}-${what}.jpg`, quality: 70 }); };
  const check = async what => {
    await p.waitForTimeout(500);
    const boxes = await ev(p, hudText);
    assert.ok(boxes.length, `${name} ${what}: HUD has text`);
    for (const b of boxes) {
      if (inMiddle(b)) faults.push(`${name} ${what}: #${b.id} "${b.text}" in the middle (${b.y0.toFixed(2)}-${b.y1.toFixed(2)})`);
      if (b.x0 < -0.01 || b.x1 > 1.01 || b.y0 < -0.01 || b.y1 > 1.01) faults.push(`${name} ${what}: #${b.id} off screen`);
    }
    const bad = await ev(p, () => {
      const R = s => [...document.querySelectorAll(s)].filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').map(e => [e.id || e.className, e.getBoundingClientRect()]);
      const hit = (a, b) => a.left < b.right - 3 && a.right > b.left + 3 && a.top < b.bottom - 3 && a.bottom > b.top + 3, out = [];
      const L = R('#tl > *'), T = R('#tr > *'), D = R('#bottom > *'), P = R('#t-act, #stick, #skip, #side button');
      for (const [A, B] of [[L, T], [L, D], [T, D], [[...L, ...T, ...D], P]]) for (const [i, a] of A) for (const [j, b] of B) if (hit(a, b)) out.push(`#${i} overlaps #${j}`);
      for (const e of document.querySelectorAll('#hud button:not(#todo button)')) {
        if (!e.getClientRects().length) continue; const r = e.getBoundingClientRect();
        if (!e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) out.push(`#${e.id || e.textContent} cannot be reached`);
      }
      return out;
    });
    for (const b of bad) faults.push(`${name} ${what}: ${b}`);
    await shot(what);
  };
  const menu = async (what, ids) => {
    await p.waitForTimeout(250);
    for (const id of ids) { await p.locator(id).scrollIntoViewIfNeeded(); const [x, y] = await mid(id); if (!await ev(p, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y])) faults.push(`${name} ${what}: ${id} cannot be reached`); }
    await shot(what);
  };

  await menu('title', ['#play', '#chapters', '#coop', '#settings', '#about']);
  await tap('#settings'); await tap('#o-invert'); await tap('#o-invert'); await tap('#close');
  await tap('#chapters'); await p.locator('[data-ch="23"]').scrollIntoViewIfNeeded(); await shot('chapters'); await tap('#close');

  // dialogue
  await tap('#play'); await mode('say'); await check('open');
  await wait(p, () => RC.game.lt > 0.2); await tap('#skip'); await wait(p, () => !RC.game.line?.t.startsWith('November'));
  await ev(p, L => { RC.game.line = { w: 'slade', fx: 'phone', t: L.line }; RC.hud.hint('Tap for the next line · hold <b>Next</b> to skip ahead', 20); RC.hud.caption('Helicopter approaching'); RC.hud.timers.caption = 20; RC.hud.toast('Clue', L.clue, '', 20); }, LONG);
  await check('long-line');
  await ev(p, L => { RC.game.line = { w: 'n', t: L.narr }; }, LONG); await check('long-narration');
  await holdOn('#skip', () => RC.game.mode === 'explore');
  await mode('explore'); await check('explore');
  const at = await ev(p, () => [RC.game.p.x, RC.game.p.z]);
  await steer(0, -50, ([x, z]) => Math.hypot(RC.game.p.x - x, RC.game.p.z - z) > 0.6, at);

  // Fill the corner a busy live room would use.
  await ev(p, () => {
    const $ = id => document.getElementById(id), vis = RC.hud.vis.bind(RC.hud), ctl = RC.hud.controls.bind(RC.hud);
    RC.hud.vis = (id, on) => vis(id, id === 'linkbox' || on); $('linkl').textContent = 'Resonance 4/10'; $('net').textContent = '3 timelines live';
    RC.hud.crew = () => {}; $('crew').innerHTML = '<li>Echo 7072486 · here</li><li>Echo 7F79051 · elsewhere</li><li>Echo 83C88A3 · here</li>';
    RC.hud.controls = (t, pads, a, r, side) => ctl(t, pads, a, r, pads && RC.game?.mode === 'explore' ? [...side, 'sigb'] : side);
  });
  await go(5, 2, 1);
  await ev(p, L => { const g = RC.game, t = g.targets()[0]; g.p.x = t.x; g.p.z = t.z; RC.hud.vis('card', false); RC.hud.toast('Clue', L.clue, 'echo', 20); RC.hud.hint('Tap <b>Echo</b> to see the gray memory of another timeline', 20); }, LONG);
  await p.waitForSelector('#prompt'); await check('prompt'); await cue(); await check('prompt-cue');
  await tap('#echob'); await wait(p, () => RC.game.echo); await tap('#echob'); await wait(p, () => !RC.game.echo);
  await press('#t-act', 'KeyE'); await mode('say');

  await go(1, 1, 4); await ev(p, () => RC.game.skipTalk()); await mode('choose'); await check('choose'); await tap('#opts button'); await mode('say');
  await go(10, 0, 1); await ev(p, () => { RC.game.eng.next(); }); await check('deduce');
  let r = await ev(p, () => RC.game.eng.opts.findIndex(o => o.right)); await tap(`#opts button:nth-child(${r + 1})`); await wait(p, () => RC.game.stats.right === 1);
  await go(17, 1, 1); await ev(p, () => { RC.game.eng.i = 1; RC.game.eng.next(); RC.game.eng.limit = 600; }); await check('sort');
  r = await ev(p, () => RC.game.eng.opts.findIndex(o => o.right)); await tap(`#opts button:nth-child(${r + 1})`); await wait(p, () => RC.game.stats.right === 1);

  await go(6, 1, 1); await cue(); await check('hold');
  if (touch) { await finger('down', opts.viewport.width / 2, opts.viewport.height * 0.45); await wait(p, () => RC.game.eng.y > 0.6); await finger('up', 10, 10); }
  else { await p.keyboard.down('Space'); await wait(p, () => RC.game.eng.y > 0.6); await p.keyboard.up('Space'); }
  await go(21, 2, 1); await cue(); await check('map'); await steer(50, 0, () => RC.game.eng.x > 1.5);
  await go(9, 2, 0); await cue(); await check('run'); await steer(-50, 0, () => RC.game.eng.x < -1); await press('#t-act', 'Space'); await wait(p, () => RC.game.eng.boost > 0);
  await go(15, 2, 0); await check('sneak'); await steer(0, -50, () => RC.game.eng.progress > 0.02);

  await tap('#pauseb'); await screen('paused'); await menu('paused', ['#resume', '#skipg', '#restart', '#psettings', '#quit']); await tap('#skipg'); await screen('play');
  await wait(p, () => !RC.busy && RC.game.si === 3);
  await ev(p, () => { const g = RC.game; g.score = 1200; g.stats.right = 3; g.stats.games = 2; g.si = g.ch.scenes.length - 1; g.stepI = 99; g.next(); });
  await screen('result'); await menu('result', ['#next', '#again', '#home']);
  await tap('#home'); await screen('title'); assert.equal(await p.textContent('#playt'), 'Continue');

  await tap('#coop'); await wait(p, () => RC.kase?.K && !RC.busy);
  await ev(p, () => { const c = RC.kase, t = c.targets()[0]; c.p.x = t.x; c.p.z = t.z; }); await p.waitForSelector('#prompt'); await check('case');
  await press('#t-act', 'KeyE'); await wait(p, () => RC.kase.me.score > 0);
  await tap('#nameb'); await p.waitForSelector('#opts button'); await check('accuse');
  const who = await ev(p, () => RC.kase.K.who); await tap(`#opts button:nth-child(${who + 1})`); await wait(p, () => RC.kase.K.st === 1); await check('closed');
  await ctx.close();
  console.log(`${engine} ${name} ${opts.viewport.width}x${opts.viewport.height}: played through`);
}

// Voices decode and play after the first tap, and the fuller renderer draws.
async function voiced() {
  const ctx = await browser.newContext(DEVICES.iphone), p = await ctx.newPage(); p.setDefaultTimeout(120000);
  p.on('pageerror', e => errors.push(`voiced: ${e.message}`));
  p.on('console', m => { if (m.type() === 'error' && /THREE|WebGL|shader/i.test(m.text())) errors.push(`voiced: ${m.text().slice(0, 300)}`); });
  await p.goto(`${url}?debug&q=${process.env.Q || 'medium'}`);
  await p.waitForSelector('body[data-screen=title]', { state: 'attached' }); await wait(p, () => window.RC);
  await p.tap('#play');
  await wait(p, () => RC.sound.speaking && RC.view.mouth);
  const lit = await ev(p, () => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); RC.view.fade = 0; RC.view.update(0.016); RC.view.render(0.016); x.drawImage(document.getElementById('view'), 0, 0, 32, 32); const d = x.getImageData(0, 0, 32, 32).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / 3072; });
  assert.ok(lit > 8, `the scene is drawn (${lit})`);
  await ctx.close();
  console.log(`${engine} voiced: speech plays and the scene is drawn`);
}

try {
  const names = process.env.ONLY ? process.env.ONLY.split(',') : [...Object.keys(DEVICES), 'voiced'];
  for (const n of names) await (n === 'voiced' ? voiced() : run(n, DEVICES[n]));
  assert.deepEqual(faults, []);
  assert.deepEqual(errors, []);
} finally { if (faults.length) console.log(faults.join('\n')); await browser.close(); }
