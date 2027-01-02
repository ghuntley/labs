// Plays through menus, dialogue, a choice, combat, defeat and a joint operation on phone,
// tablet and desktop screens. Checks that controls are reachable, panels do not overlap and
// no text sits in the middle of the gameplay screen.
// ENGINE=webkit runs Safari's engine (needs `playwright-core install webkit`).
// ONLY=iphone,tablet picks devices. SHOTS=dir saves screenshots.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { hudText, inMiddle } from './layout.mjs';
import { CHAPTERS } from '../../games/hammers-slammers/core/story.js';
const pw = createRequire(import.meta.url)('playwright-core');
const url = process.env.HAMMERS_URL ?? 'http://localhost:8766/games/hammers-slammers/';
const engine = process.env.ENGINE || 'chromium', q = process.env.Q || 'min';
const browser = engine === 'webkit' ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const like = (name, w, h) => { const { defaultBrowserType, ...d } = pw.devices[name]; return { ...d, viewport: { width: w, height: h }, deviceScaleFactor: 1 }; };
const DEVICES = {
  iphone: like('iPhone 14', 390, 664), 'iphone-wide': like('iPhone 14 landscape', 750, 340),
  android: like('Pixel 7', 412, 839), 'android-small': like('Galaxy S9+', 360, 640), 'android-wide': like('Pixel 7 landscape', 863, 360),
  tablet: like('iPad (gen 7)', 810, 1080), 'tablet-wide': like('iPad (gen 7) landscape', 1080, 810),
  desktop: { viewport: { width: 1280, height: 720 } }, laptop: { viewport: { width: 1024, height: 600 } },
};
// The longest strings in the story, so the check covers the worst case.
const steps = CHAPTERS.flatMap(c => c.steps), longest = a => a.reduce((m, s) => (s.length > m.length ? s : m), '');
const LONG = {
  line: longest(steps.filter(s => s.t === 'scene').flatMap(s => s.lines.map(l => l.x))),
  sub: longest(steps.filter(s => s.t === 'fight').flatMap(s => s.lines.map(l => l.x))),
  goal: longest(steps.filter(s => s.t === 'fight').map(s => s.goal)),
  title: longest(CHAPTERS.map(c => c.title)),
};
const choiceAt = CHAPTERS.findIndex(c => c.id === 'kanturk');
const errors = [], faults = [];
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const ev = (p, fn, arg) => p.evaluate(fn, arg);

async function run(name, opts) {
  const touch = !!opts.hasTouch, ctx = await browser.newContext(opts), p = await ctx.newPage();
  await ctx.addInitScript(() => localStorage.setItem('hammers-slammers.prefs-v1', JSON.stringify({ auto: false, online: false, captions: true })));
  p.setDefaultTimeout(90000);
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource|WebSocket|GPU stall|GL Driver|Automatic fallback|AudioContext/.test(m.text())) errors.push(`${name}: ${m.text().slice(0, 400)}`); });
  await p.goto(`${url}?debug=1&q=${q}&voice=0`);
  const screen = s => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
  const mode = m => wait(p, m => HS.screen === 'play' && HS.camp?.mode === m && document.body.dataset.mode === m, m);
  await screen('title');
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
  const mid = async sel => { const b = await p.locator(sel).first().boundingBox(); assert.ok(b, `${name}: ${sel} shown`); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const act = async (a, key, fn) => {
    if (!touch) { await p.keyboard.down(key); await wait(p, fn); await p.keyboard.up(key); return; }
    const [x, y] = await mid('#t-' + a); await finger('down', x, y); await wait(p, fn); await finger('up', x, y);
    await wait(p, a => !HS.input.held(a), a);
  };
  const shot = async what => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${engine}-${name}-${what}.jpg`, quality: 70 }); };
  const check = async what => {
    await p.waitForTimeout(500);
    const boxes = await ev(p, hudText);
    assert.ok(boxes.length, `${name} ${what}: text is shown`);
    for (const b of boxes) {
      if (inMiddle(b)) faults.push(`${name} ${what}: #${b.id} "${b.text}" in the middle (${b.y0.toFixed(2)}-${b.y1.toFixed(2)})`);
      if (b.x0 < -0.01 || b.x1 > 1.01 || b.y0 < -0.01 || b.y1 > 1.01) faults.push(`${name} ${what}: #${b.id} off screen`);
    }
    const bad = await ev(p, () => {
      const R = s => [...document.querySelectorAll(s)].filter(e => e.getClientRects().length && e.getBoundingClientRect().height > 0).map(e => [e.id || e.className, e.getBoundingClientRect()]);
      const hit = (a, b) => a.left < b.right - 3 && a.right > b.left + 3 && a.top < b.bottom - 3 && a.bottom > b.top + 3, out = [];
      const G = ['#tl', '#tr > :not(#feed)', '#feed', '#bl', '#br', '#alert.on', '#hint, #caption', '#sub', '#pads button, #stick', '#card > *', '#talk, #choice'].map(R);
      for (let i = 0; i < G.length; i++) for (let j = i + 1; j < G.length; j++) for (const [m, a] of G[i]) for (const [n, b] of G[j]) if (hit(a, b)) out.push(`#${m} overlaps #${n}`);
      for (const e of document.querySelectorAll('#hud button, #pads button, #story button')) {
        if (!e.getClientRects().length) continue; const r = e.getBoundingClientRect();
        if (!e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) out.push(`#${e.id || e.textContent} cannot be reached`);
      }
      return out;
    });
    for (const b of bad) faults.push(`${name} ${what}: ${b}`);
    await shot(what);
  };
  const reach = async sel => { await p.locator(sel).scrollIntoViewIfNeeded(); const [x, y] = await mid(sel); assert.ok(await ev(p, ([s, x, y]) => document.querySelector(s).contains(document.elementFromPoint(x, y)), [sel, x, y]), `${name}: ${sel} reachable`); };

  // menus
  for (const id of ['#play', '#chapters', '#contracts', '#coop', '#codex', '#settings']) await reach(id);
  await shot('title');
  await tap('#settings'); await tap('#o-invert'); await tap('#o-invert'); await tap('#dlg-set [data-close]');
  await tap('#chapters'); await reach(`#chlist [data-ch="${CHAPTERS.length - 1}"]`); await tap('#dlg-ch [data-close]');
  await tap('#contracts'); await tap('.offers button'); await reach('#congo'); await tap('#dlg-con [data-close]');

  // dialogue
  await tap('#play'); await mode('talk'); await check('open');
  await ev(p, L => { document.getElementById('line').textContent = L.line; document.getElementById('cardt').textContent = L.title; }, LONG); await check('long-line');
  await tap('#nextb'); await wait(p, () => HS.camp.li === 1);
  await tap('#skipb'); await mode('fight'); await check('drive');

  // driving and fighting
  await ev(p, () => { HS.sim.god = true; });
  const at = await ev(p, () => [HS.sim.player.x, HS.sim.player.z]), far = ([x, z]) => Math.hypot(HS.sim.player.x - x, HS.sim.player.z - z) > 3;
  if (touch) {
    const [x, y] = await mid('#stick'); await finger('down', x, y); await finger('move', x, y - 25); await finger('move', x, y - 55);
    await wait(p, far, at); await finger('up', x, y - 55); await wait(p, () => !HS.input.stick[0] && !HS.input.stick[1]);
  } else await act('fwd', 'KeyW', () => HS.sim.player.speed > 6);
  await ev(p, () => { HS.camp.skipFight(); HS.pump(); HS.advance(4); });
  await act('fire', 'KeyJ', () => HS.sim.stats.shots > 0);
  await act('jink', 'Space', () => HS.sim.player.jinkCd > 0);
  await act('sweep', 'KeyQ', () => HS.sim.player.sweepCd > 0);
  await ev(p, () => { HS.sim.player.artyCd = 0; });
  await act('arty', 'KeyE', () => HS.sim.player.artyCd > 0);
  // the busiest the display gets
  await ev(p, L => {
    const H = HS.hud, $ = id => document.getElementById(id), text = H.text.bind(H);
    HS.sim.ph.goal = L.goal; const hint = 'Follow the gold marker. The pause menu can skip this objective.'; text('hint', hint); H.text = (id, s) => text(id, id === 'hint' ? hint : s);
    const sub = H.sub.bind(H); sub({ n: 'Lieutenant Pritchard', x: L.sub }); H.sub = () => {};
    H.alert('Targeted · heavy gun · jink!', 30); H.caption('heavy gun charging'); H.capT = 30;
    for (let i = 0; i < 5; i++) H.feed('Gladius tank destroyed ×3');
    $('netbox').className = 'live'; $('netlabel').textContent = 'Net · 6 online'; $('signal').hidden = false;
    $('crew').innerHTML = '<li>Cmdr 7072486 · 1,200</li><li>Cmdr 7F79051 · 900</li><li>Cmdr 83C88A3 · 400</li><li>Cmdr 11C88A3 · 300</li><li>Cmdr 22C88A3 · 100</li>';
    const u = HS.sim.foesLeft()[0]; if (u) { H.shown = u; H.shownT = 30; }
    const ob = HS.sim.objective.bind(HS.sim); HS.sim.objective = () => { const o = ob(); if (o) o.hp = 0.7; return o; };
    window.__calm = () => { H.text = text; H.sub = sub; HS.sim.objective = ob; H.cache = {}; H.alertT = 0.01; };
  }, LONG);
  await check('busy');
  await ev(p, () => window.__calm());

  // defeat, retry, the end of a chapter
  await ev(p, () => { HS.sim.god = false; HS.sim.kill(HS.sim.player, null); HS.advance(HS.T.respawnSec + 0.5); });
  await screen('result'); await reach('#resgo'); await reach('#resq'); await shot('lost');
  await tap('#resgo'); await mode('fight');
  await ev(p, () => HS.seek('done')); await screen('result'); await reach('#resgo'); await reach('#resq'); await shot('won');
  await tap('#resq'); await screen('title');

  // a choice
  await ev(p, i => { HS.startChapter(i); }, choiceAt); await mode('talk');
  await ev(p, () => HS.seek('choice')); await mode('choice'); await check('choice');
  await wait(p, () => HS.camp.t > HS.T.choiceGuardSec); await tap('#opts button'); await wait(p, () => HS.camp.mode !== 'choice');
  await tap(await ev(p, () => HS.camp.mode) === 'talk' ? '#storypause' : '#pausebtn'); await screen('paused'); await reach('#quit'); await shot('paused');
  await tap('#quit'); await screen('title');
  assert.equal(await p.textContent('#playt'), 'Continue');

  await tap('#coop'); await wait(p, () => HS.screen === 'play' && HS.op?.view); await check('op');
  await ctx.close();
  console.log(`${engine} ${name} ${opts.viewport.width}x${opts.viewport.height}: played through`);
}

// Voices decode and play after the first tap, and the fuller renderer draws.
async function voiced() {
  const ctx = await browser.newContext(DEVICES.iphone), p = await ctx.newPage(); p.setDefaultTimeout(150000);
  p.on('pageerror', e => errors.push(`voiced: ${e.message}`));
  p.on('console', m => { if (m.type() === 'error' && /THREE|WebGL|shader/i.test(m.text())) errors.push(`voiced: ${m.text().slice(0, 600)}`); });
  await p.goto(`${url}?debug=1&q=${process.env.Q || 'medium'}`);
  await p.waitForSelector('body[data-screen=title]', { state: 'attached' });
  await p.tap('#play');
  await wait(p, () => HS.voice.cur?.st === 'play' && HS.voice.pos > 0.3);
  const lit = await ev(p, () => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); HS.view.frame(0.016); x.drawImage(document.getElementById('scene'), 0, 0, 32, 32); const d = x.getImageData(0, 0, 32, 32).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / 3072; });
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
