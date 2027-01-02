// Plays every kind of moment on phone, tablet and desktop screens and checks that
// controls are reachable and that no text sits in the middle of the gameplay screen.
// ENGINE=webkit runs Safari's engine (needs `playwright-core install webkit`).
// ONLY=iphone,tablet picks devices. SHOTS=dir saves screenshots.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { hudText, inMiddle } from './layout.mjs';
import { CHAPTERS, SPEAKERS } from '../../games/integral-trees/story/script.js';
const pw = createRequire(import.meta.url)('playwright-core');
const url = process.env.INTEGRAL_URL ?? 'http://localhost:8766/games/integral-trees/';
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
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]:not([data-loading])`, { state: 'attached' });
const longest = a => a.reduce((x, y) => (y.length > x.length ? y : x));
// The longest strings the story has, so the check covers the worst case.
const LONG = {
  line: longest(CHAPTERS.flatMap(c => c.beats.flatMap(b => [...b.say, ...b.end]).concat(c.lore.map(l => l.line))).map(l => l[1])),
  goal: longest(CHAPTERS.flatMap(c => c.beats.map(b => b.goal))), title: longest(CHAPTERS.map(c => c.title)), who: longest(Object.values(SPEAKERS)),
};

async function run(name, opts) {
  const touch = !!opts.hasTouch, ctx = await browser.newContext(opts), p = await ctx.newPage();
  const { width: W, height: H } = opts.viewport;
  p.setDefaultTimeout(90000);
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource|WebSocket|GPU stall|GL Driver|Automatic fallback|AudioContext/.test(m.text())) errors.push(`${name}: ${m.text()}`); });
  await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(`${url}?debug&q=${q}`);
  await screen(p, 'title');
  const tap = sel => (touch ? p.tap(sel) : p.click(sel));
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
  const hold = async (sel, key, fn, arg) => {
    if (!touch) { await p.keyboard.down(key); await wait(p, fn, arg); await p.keyboard.up(key); return; }
    const [x, y] = await mid(sel); await finger('down', x, y); await wait(p, fn, arg); await finger('up', x, y);
  };
  const press = (sel, key) => (touch ? p.tap(sel) : p.keyboard.press(key));
  const fly = async (fn, arg) => {
    if (!touch) return hold('', 'KeyW', fn, arg);
    const [x, y] = await mid('#stick'); await finger('down', x, y); await finger('move', x, y - 25); await finger('move', x, y - 50);
    await wait(p, fn, arg); await finger('up', x, y - 50);
    await wait(p, () => !IT.input.touch.x && !IT.input.touch.y);
  };
  const look = async () => {
    await ev(p, () => { window.q0 = [...(IT.ch || IT.war).me.q]; });
    const turned = () => (IT.ch || IT.war).me.q.some((v, i) => Math.abs(v - q0[i]) > 0.03);
    if (!touch) return hold('', 'ArrowLeft', turned);
    const x = W * 0.7, y = H * 0.5;
    await finger('down', x, y); for (let i = 1; i <= 5; i++) await finger('move', x - i * 12, y);
    await finger('up', x - 60, y); await wait(p, turned);
  };
  const frames = () => ev(p, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const go = async (c, b) => {
    await ev(p, ([c, b]) => { IT.startChapter(c, b); }, [c, b]);
    await wait(p, ([c, b]) => IT.screen === 'play' && !IT.busy && IT.ch?.n === c && IT.ch.i === b, [c, b]);
    await ev(p, () => { IT.ch.sim.god = true; IT.ch.d.linger = 999; });
  };
  // Put the longest text the game has into the HUD.
  const crowd = (extra = {}) => ev(p, ([L, extra]) => {
    const c = IT.ch;
    IT.hud.feed('Record found: The long drought of Quinn Tuft', 'gold'); IT.hud.feed('Driven off', 'good');
    IT.hud.hint('Hold <kbd>Shift</kbd> to jet. Speed you build carries on after you let go.', 30);
    if (extra.banner) IT.hud.banner(L.title, 'Chapter 20', '', 30);
    if (c) { c.line = { who: 'scientist', name: L.who, text: L.line, v: '', t: 0, dur: 999 }; c.events.push({ k: 'goal', goal: L.goal }); }
    else IT.hud.sub(L.who, L.line, 30);
  }, [LONG, extra]);
  const check = async what => {
    await frames(); await p.waitForTimeout(350);
    const boxes = await ev(p, hudText);
    assert.ok(boxes.length, `${name} ${what}: HUD has text`);
    for (const b of boxes) {
      if (inMiddle(b)) faults.push(`${name} ${what}: #${b.id} "${b.text}" in the middle (${b.y0.toFixed(2)}-${b.y1.toFixed(2)})`);
      if (b.x0 < -0.01 || b.x1 > 1.01 || b.y0 < -0.01 || b.y1 > 1.01) faults.push(`${name} ${what}: #${b.id} off screen`);
    }
    const bad = await ev(p, () => {
      const R = s => [...document.querySelectorAll(s)].filter(e => e.getClientRects().length && (e.matches('button, #stick') || e.textContent.trim() || e.id === 'meter')).map(e => [e.id || e.dataset.act || e.className, e.getBoundingClientRect()]);
      const hit = (a, b) => a.left < b.right - 3 && a.right > b.left + 3 && a.top < b.bottom - 3 && a.bottom > b.top + 3, out = [];
      const groups = [R('#kicker, #goal, #meta, #feed'), R('#boss, #scorebar, #banner.on'), R('#trrow, #score, #kills'), R('#bl'), R('#arms'), R('#bc > *'), R('#touch button, #stick')];
      groups.forEach((A, i) => groups.slice(i + 1).forEach(B => { for (const [a, ra] of A) for (const [b, rb] of B) if (hit(ra, rb)) out.push(`#${a} overlaps #${b}`); }));
      for (const e of document.querySelectorAll('#hud button, #touch button')) {
        if (!e.getClientRects().length) continue; const r = e.getBoundingClientRect();
        if (!e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) out.push(`#${e.id || e.dataset.act} cannot be reached`);
        if (r.width < 43.5 || r.height < 43.5) out.push(`#${e.id || e.dataset.act} is small`);
      }
      return out;
    });
    for (const b of bad) faults.push(`${name} ${what}: ${b}`);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${engine}-${name}-${what}.jpg`, quality: 70 });
  };
  const fits = async sel => {
    for (const s of sel) {
      await p.locator(s).scrollIntoViewIfNeeded();
      const ok = await ev(p, s => { const e = document.querySelector(s), r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1 && e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }, s);
      if (!ok) faults.push(`${name}: ${s} out of reach`);
    }
  };
  const pause = async () => { await press('#pause', 'Escape'); await screen(p, 'paused'); };

  // menus
  await fits(['#play', '#chapters', '#skirmish', '#journal', '#settings', '#help']);
  await tap('#settings'); await fits(['#o-voice', '#o-quality', '#o-relief', '#o-dof', '#dlg-settings [data-close]']); await tap('#dlg-settings [data-close]');
  await tap('#help'); await tap('#dlg-help [data-close]');
  await tap('#chapters'); await screen(p, 'chapters'); await fits(['[data-ch="22"]', '[data-ch="0"]']);
  await tap('[data-ch="0"]'); await screen(p, 'play');

  // looking from a fixed eye
  await crowd({ banner: true }); await check('look');
  await look();
  await ev(p, () => { const c = IT.ch, b = c.active[0].items[0]; window.aimAt = b.p; });
  await aim(p); await wait(p, () => IT.ch.meter); await check('scan');
  await wait(p, () => IT.ch.tasks[0].n >= 1);
  await press('#q-skip', 'Enter'); await wait(p, () => IT.ch.line?.dur !== 999);

  // flight, jets and a fight
  await go(7, 2); await crowd({ banner: true }); await check('fight');
  await fly(() => Math.hypot(...IT.ch.me.v) > 5);
  await hold('[data-act=jet]', 'ShiftLeft', () => IT.ch.me.jetting);
  await press('[data-act=dash]', 'KeyV'); await wait(p, () => IT.ch.me.dashCd > 0);
  await hold('#t-fire', 'KeyJ', () => IT.ch.me.cd > 0);
  await press('[data-act=swap]', 'KeyK'); await wait(p, () => IT.ch.me.wi === 1);

  // holding a control
  await go(3, 2);
  await ev(p, () => { const c = IT.ch, g = c.active[0].items[0]; c.me.p = [...g.p]; });
  await wait(p, () => IT.ch.active[0]?.t === 'use');
  await ev(p, () => { const c = IT.ch, b = c.active[0].items[0]; c.me.p = c.w.free([b.p[0], b.p[1], b.p[2] + 3], 1.5); c.me.v = [0, 0, 0]; });
  await wait(p, () => IT.ch.prompt); await crowd(); await check('use');
  await hold('#t-use', 'KeyF', () => IT.ch.tasks[1].n >= 1);

  // rhythm, the grapnel, rolling
  await go(15, 0); await crowd(); await check('work');
  await press('#t-use', 'KeyF'); await wait(p, () => IT.ch.s.work > 0);
  await go(1, 3);
  await ev(p, () => { const c = IT.ch, b = c.active[0].items[0]; c.me.p = c.w.free([b.p[0], b.p[1], b.p[2] + 40], 3); window.aimAt = b.p; });
  await aim(p); await crowd(); await check('hook');
  await hold('[data-act=line]', 'KeyR', () => IT.ch.tasks[0].done);
  await go(19, 5); await crowd(); await check('spin');
  await hold('[data-act=rollL]', 'KeyQ', () => IT.ch.tasks[0].v > 0.05);

  await pause(); await fits(['#resume', '#retry', '#skipbeat', '#settings2', '#quit']);
  await tap('#quit'); await screen(p, 'title');
  assert.equal(await p.textContent('#playlabel'), 'Continue');

  // skirmish
  await tap('#skirmish'); await screen(p, 'warmenu'); await fits(['#arenas [data-v="2"]', '#levels [data-v="hard"]', '#golive', '#gosolo']);
  await tap('#gosolo'); await screen(p, 'play');
  await crowd({ banner: true }); await check('war');
  await ev(p, () => { const w = IT.war; w.m.o.botShips = false; w.m.ships[w.me.team].ready = true; w.me.p = [...w.m.w.bases[w.me.team].pad]; w.me.v = [0, 0, 0]; w.me.shield = 99; });
  await wait(p, () => IT.war.canBoard()); await crowd(); await check('board');
  await press('#t-use', 'KeyF'); await wait(p, () => IT.war.me.ship);
  await press('#q-call', 'Digit4'); await wait(p, () => IT.war.m.orders[IT.war.me.team]);
  await pause(); await fits(['#resume', '#quit', '#pcalls [data-v="0"]', '#switch']);
  await tap('#resume'); await screen(p, 'play');
  await ev(p, () => { IT.war.m.score[0] = 1; IT.war.m.end(); }); await screen(p, 'result');
  await fits(['#rgo', '#rquit']); await tap('#rquit'); await screen(p, 'title');
  await ctx.close();
  console.log(`${engine} ${name} ${W}x${H}: played through`);
}

// Face a point. Turning by hand is checked separately.
const aim = p => ev(p, async () => {
  const M = await import('./core/math.js'), me = IT.ch.me;
  me.q = M.qlook(M.sub(aimAt, me.p)); me.pq = [...me.q];
});

// Voices decode and play after the first tap, and the fuller renderer draws.
async function voiced() {
  const ctx = await browser.newContext(DEVICES.iphone), p = await ctx.newPage(); p.setDefaultTimeout(180000);
  p.on('pageerror', e => errors.push(`voiced: ${e.message}`));
  p.on('console', m => { if (m.type() === 'error' && /THREE|WebGL|shader/i.test(m.text())) errors.push(`voiced: ${m.text().slice(0, 300)}`); });
  await p.goto(`${url}?debug&q=${process.env.Q || 'low'}`);
  await screen(p, 'title');
  await p.tap('#play');
  await wait(p, () => IT.sound.voices.speaking && IT.sound.voices.now.src && IT.ch.line?.t > 0.3);
  const lit = await ev(p, () => {
    const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d');
    IT.view.fade = 0; IT.view.draw(IT.ch.sim, 1, 0.016); x.drawImage(document.getElementById('scene'), 0, 0, 32, 32);
    const d = x.getImageData(0, 0, 32, 32).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / 3072;
  });
  assert.ok(lit > 4, `the scene is drawn (${lit})`);
  await ctx.close();
  console.log(`${engine} voiced: speech plays and the scene is drawn`);
}

try {
  const names = process.env.ONLY ? process.env.ONLY.split(',') : [...Object.keys(DEVICES), 'voiced'];
  for (const n of names) await (n === 'voiced' ? voiced() : run(n, DEVICES[n]));
  assert.deepEqual(faults, []);
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
