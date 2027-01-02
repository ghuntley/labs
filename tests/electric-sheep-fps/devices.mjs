// Plays through every kind of scene on phone, tablet and desktop screens and checks that
// controls are reachable and that no text sits in the middle of the gameplay screen.
// ENGINE=webkit runs Safari's engine (needs `playwright-core install webkit`).
// ONLY=iphone,tablet picks devices. SHOTS=dir saves screenshots.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { hudText, inMiddle } from './layout.mjs';
const pw = createRequire(import.meta.url)('playwright-core');
const url = process.env.SHEEP_URL ?? 'http://localhost:8766/games/electric-sheep-fps/';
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
const LONG = { line: 'Every unit we make now is a Nexus-six. If your little test fails, we lose everything, because you police cannot do your jobs without our help.', goal: 'Lasers are jammed. Stop Polokov with your revolver' };

async function run(name, opts) {
  const touch = !!opts.hasTouch, ctx = await browser.newContext(opts), p = await ctx.newPage();
  await ctx.addInitScript(() => localStorage.setItem('electric-sheep-fps.prefs-v1', JSON.stringify({ autoText: false, online: false, autoFire: false })));
  p.setDefaultTimeout(90000);
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource|WebSocket|GPU stall|GL Driver|Automatic fallback|AudioContext/.test(m.text())) errors.push(`${name}: ${m.text()}`); });
  await p.goto(`${url}?debug&q=${q}&voice=0&nolock`);
  await p.waitForSelector('body[data-screen=title]', { state: 'attached' }); await wait(p, () => window.ES);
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
    await wait(p, () => !ES.input.touch.x && !ES.input.touch.y);
  };
  const press = (id, key) => touch ? p.tap(id) : p.keyboard.press(key);
  const mode = m => wait(p, m => !ES.busy && ES.mode === m && document.getElementById('hud').dataset.mode === m, m);
  const go = async (id, kind = '', nth = 0) => {
    const [c, s] = id.split('.').map(Number);
    await ev(p, ([c, s, kind, nth]) => { const st = ES.CHAPTERS[c - 1].scenes[s - 1].steps; const i = kind ? st.findIndex(q => (q.t === kind || q.kind === kind) && nth-- === 0) : 0; ES.startGame(c, s - 1, i); ES.game.sim.p.god = true; }, [c, s, kind, nth]);
    await wait(p, ([c, s]) => !ES.busy && ES.game?.ch.n === c && ES.game.si === s - 1 && ES.game.sceneT > 0.8, [c, s]);
  };
  const near = () => ev(p, () => { const g = ES.game, t = g.targets()[0]; g.sim.place(t.stand.x, t.stand.z, Math.atan2(t.x - t.stand.x, t.z - t.stand.z)); const q = g.sim.p; q.pitch = Math.atan2(t.y - g.sim.eyeY, Math.hypot(t.x - q.x, t.z - q.z)); });
  const chatter = () => ev(p, L => { const g = ES.game; g.bg = []; g.bgLine = { id: 'x', who: 'rachael', name: 'Rachael Rosen', text: L.line, t: 0, dur: 99, voiced: false }; if (g.act) g.act.label = L.goal; }, LONG);
  // Fill the corner a busy live room would use.
  await ev(p, () => {
    const $ = id => document.getElementById(id), vis = ES.hud.vis.bind(ES.hud);
    ES.hud.vis = (id, on) => vis(id, id === 'linkbox' || id === 'signal' || on); $('linkbox').hidden = false; $('linklabel').textContent = 'Fusion 4/10';
    ES.hud.crew = () => { if (!$('crew').children.length) $('crew').innerHTML = '<li>Hunter 7072486 · here</li><li>Hunter 7F79051 · elsewhere</li><li>Hunter 83C88A3 · here</li>'; };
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
      const L = R('#tl > *'), T = R('#tr > *'), D = R('#dock > *'), P = R('#pads button, #stick'), C = R('#hud > #boss, #hud > #vitals, #hud > #arms, #shelf > *, #dock > #vk');
      for (const [A, B] of [[L, T], [L, D], [T, D], [C, [...L, ...T, ...D]], [[...L, ...T, ...D, ...C], P]]) for (const [i, a] of A) for (const [j, b] of B) if (a !== b && i !== j && hit(a, b)) out.push(`#${i} overlaps #${j}`);
      const over = document.querySelector('.over:not([hidden])');
      for (const e of (over || document).querySelectorAll(over ? 'button' : '#hud button, #pads button')) {
        if (!e.getClientRects().length) continue; const r = e.getBoundingClientRect();
        if (!e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) out.push(`#${e.id || e.textContent} cannot be reached`);
      }
      if ([...document.querySelectorAll('#marks *')].some(e => e.textContent.trim())) out.push('text on a world marker');
      return out;
    });
    for (const b of bad) faults.push(`${name} ${what}: ${b}`);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${engine}-${name}-${what}.jpg`, quality: 70 });
  };

  for (const id of ['#play', '#chapters', '#sweep', '#settings']) { await p.locator(id).scrollIntoViewIfNeeded(); const [x, y] = await mid(id); assert.ok(await ev(p, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${name}: ${id} reachable`); }
  await tap('#settings'); await tap('#o-invert'); await tap('#o-invert'); await tap('#dlg-settings [data-close]');
  await tap('#chapters'); await p.locator('#chlist [data-ch="22"]').scrollIntoViewIfNeeded(); await tap('#dlg-ch [data-close]');

  // dialogue, then the opening fight
  await tap('#play'); await mode('talk'); await check('open');
  await wait(p, () => ES.game.line.t > 0.3); await tap('#next'); await wait(p, () => ES.game.line?.who === 'bryant');
  await ev(p, L => { ES.game.line = { ...ES.game.line, text: L.line, voiced: false, dur: 99 }; ES.hud.hint('Dialogue plays on by itself · tap to skip a line · hold <b>Skip</b> to pass ahead', 20); }, LONG);
  await wait(p, () => ES.hud.line === ES.game.line); await ev(p, () => { ES.game.line.voiced = true; }); await check('long-line');
  if (touch) await holdOn('#skip', () => ES.game.act?.type === 'fight'); else { await p.keyboard.down('Tab'); await mode('fight'); await p.keyboard.up('Tab'); }
  await mode('fight'); await ev(p, () => { ES.game.sim.p.god = true; }); await check('fight');
  const at = await ev(p, () => [ES.game.sim.p.x, ES.game.sim.p.z]);
  await steer(0, -60, ([x, z]) => Math.hypot(ES.game.sim.p.x - x, ES.game.sim.p.z - z) > 0.8, at);
  await press('#t-fire', 'KeyJ'); await wait(p, () => ES.game.sim.stats.shots > 0);
  await press('#t-dash', 'KeyQ'); await wait(p, () => ES.game.sim.p.dashCd > 0);

  // walking, using, choosing
  await go('1.2', 'use'); await mode('walk'); await check('walk');
  await near(); await p.waitForSelector('#prompt:not([hidden])'); await check('prompt');
  await press('#t-use', 'KeyE'); await wait(p, () => !ES.game.act);
  await go('1.2', 'choose'); await mode('choose'); await check('choose'); await tap('#opts-c button'); await wait(p, () => !ES.game.choice);

  // the empathy test and tasks
  await go('5.1', 'test'); await mode('talk'); await ev(p, L => { ES.game.line = { ...ES.game.line, text: L.line, dur: 99 }; }, LONG); await check('test');
  await ev(p, () => ES.game.skipTalk()); await mode('choose'); await check('reading'); await tap('#opts-c button'); await wait(p, () => ES.game.score.asked === 1);
  await go('8.3', 'pulse'); await near(); await mode('task'); await check('hold');
  if (touch) await holdOn('#taskb', () => ES.game.act?.type !== 'task'); else { await p.keyboard.down('Space'); await wait(p, () => ES.game.act?.type !== 'task'); await p.keyboard.up('Space'); }
  await go('10.1', 'boneli'); await mode('task'); await check('reflex');
  await go('22.1', 'catch'); await near(); await mode('task'); await check('timing');

  // a boss, falling, flying, the end of a chapter
  await go('19.2', 'fight', 4); await mode('fight'); await wait(p, () => !document.getElementById('boss').hidden); await chatter(); await check('boss');
  await press('#t-stasis', 'KeyV'); await wait(p, () => ES.game.sim.stasisCd > 0);
  await ev(p, () => { const s = ES.game.sim; Object.assign(s.p, { god: false, hp: 1, mercy: 0 }); s.hurt(50, { x: 0, z: 0, d: { name: 'Mission Street officer' } }); });
  await p.waitForSelector('#failed:not([hidden])'); await check('down'); await tap('#retry'); await mode('fight');
  await go('17.1', 'fly'); await mode('fly'); await chatter(); await check('fly');
  const y0 = await ev(p, () => ES.game.flight.y); await steer(0, -60, y => ES.game.flight.y > y + 3, y0);
  if (touch) await holdOn('#t-run', () => ES.input.down('run'));
  await ev(p, () => { const g = ES.game; g.hush(); Object.assign(g.score, { kills: 24, shots: 200, hits: 120, asked: 6, right: 5, gates: 9 }); g.deaths = 2; g.act = null; g.si = g.ch.scenes.length - 1; g.stack = [{ steps: [], i: 0 }]; g.gap = 0; });
  await p.waitForSelector('#endc:not([hidden])'); await check('end');
  await tap('#go'); await wait(p, () => ES.game.ch.n === 18 && !ES.busy);
  await tap('#pause'); await p.waitForSelector('body[data-screen=paused]', { state: 'attached' });
  await tap('#quit'); await p.waitForSelector('body[data-screen=title]', { state: 'attached' });
  assert.equal(await p.textContent('#playt'), 'Continue');

  await tap('#sweep'); await wait(p, () => ES.sweep?.view && !ES.busy); await ev(p, L => ES.hud.aside({ who: 'bryant', text: L.line }, 30), LONG); await check('sweep');
  await ctx.close();
  console.log(`${engine} ${name} ${opts.viewport.width}x${opts.viewport.height}: played through`);
}

// Voices decode and play after the first tap, and the fuller renderer draws.
async function voiced() {
  const ctx = await browser.newContext(DEVICES.iphone), p = await ctx.newPage(); p.setDefaultTimeout(120000);
  p.on('pageerror', e => errors.push(`voiced: ${e.message}`));
  p.on('console', m => { if (m.type() === 'error' && /THREE|WebGL|shader/i.test(m.text())) errors.push(`voiced: ${m.text().slice(0, 300)}`); });
  await p.goto(`${url}?debug&q=${process.env.Q || 'medium'}`);
  await p.waitForSelector('body[data-screen=title]', { state: 'attached' }); await wait(p, () => window.ES);
  await p.tap('#play');
  await wait(p, () => ES.voice.speaking && ES.voice.pos > 0.3 && ES.voice.mouth);
  const lit = await ev(p, () => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); ES.view.fade = 0; const g = ES.game; ES.view.frame(0.016, { sim: g.sim, cast: g.cast }); x.drawImage(document.getElementById('scene'), 0, 0, 32, 32); const d = x.getImageData(0, 0, 32, 32).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / 3072; });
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
