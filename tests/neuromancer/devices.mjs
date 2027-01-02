// Plays through every kind of scene on phone, tablet and desktop screens and checks that
// controls are reachable and that no text sits in the middle of the gameplay screen.
// ENGINE=webkit runs Safari's engine (needs `playwright-core install webkit`).
// ONLY=iphone,tablet picks devices. SHOTS=dir saves screenshots.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { hudText, inMiddle } from './layout.mjs';
const pw = createRequire(import.meta.url)('playwright-core');
const url = process.env.NEUROMANCER_URL ?? 'http://localhost:8766/games/neuromancer/';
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
  line: 'They only smiled. In a Memphis hotel they burned out his nerves with a wartime toxin. Thirty hours of hallucination. The body was meat, and Case fell into the prison of his own flesh.',
  look: 'Beyond the docks, gulls wheel over drifting shoals of white styrofoam. The quartz floods drown even the Fuji Electric hologram.',
  sub: 'No. I saw her death coming, in the patterns of the street. I brought her here, hoping to bring you.',
  optic: "CASE: GENERAL GIRLING TRAINED CORTO. W/MUTE CONTROLS A THROUGH GIRLING. HE'S CRACKING. DIXIE",
};

async function run(name, opts) {
  const touch = !!opts.hasTouch, ctx = await browser.newContext(opts), p = await ctx.newPage();
  await ctx.addInitScript(() => localStorage.setItem('neuromancer.prefs-v1', JSON.stringify({ autoText: false, textSpeed: 3, online: false })));
  p.setDefaultTimeout(90000);
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource|WebSocket|GPU stall|GL Driver|Automatic fallback|AudioContext/.test(m.text())) errors.push(`${name}: ${m.text()}`); });
  await p.goto(`${url}?debug&q=${q}&voice=0`);
  await p.waitForSelector('body[data-screen=title]', { state: 'attached' }); await wait(p, () => window.NM);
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
    await wait(p, () => !NM.input.touch.x && !NM.input.touch.y);
  };
  const press = (id, key) => touch ? p.tap(id) : p.keyboard.press(key);
  const mode = m => wait(p, m => !NM.busy && NM.game?.mode === m && document.getElementById('hud').dataset.mode === m, m);
  const go = async (id, want) => {
    const [c, s] = id.split('.').map(Number); await ev(p, ([c, s]) => { NM.startGame(c - 1, s - 1); }, [c, s]);
    await wait(p, id => !NM.busy && NM.game?.sc.id === id && NM.game.mode !== 'next', id);
    await ev(p, want => {
      const g = NM.game;
      for (let i = 0; i < 2000; i++) {
        const k = g.mode === 'play' ? g.goal.t : g.mode;
        if (k === want || g.mode === want) break;
        if (k === 'say' || k === 'wait') g.mode = 'next'; else if (k === 'choose') g.choose(0);
        else if (want === 'task' && k === 'task') g.startTask(g.goal);
        else if (['play', 'task', 'run'].includes(g.mode)) g.skipGoal();
        if (g.mode === 'next') g.next(); else break;
      }
    }, want);
    await wait(p, w => !NM.busy && (NM.game.mode === w || NM.game.goal?.t === w) && document.getElementById('hud').dataset.mode === NM.game.mode, want);
  };
  // Fill the corner a busy live room would use.
  await ev(p, () => {
    const $ = id => document.getElementById(id), vis = NM.hud.vis.bind(NM.hud);
    NM.hud.vis = (id, on) => vis(id, id === 'linkbox' || on); $('linkbox').hidden = false; $('linklabel').textContent = 'Link 4/12';
    new MutationObserver(() => { if (!$('crew').children.length) $('crew').innerHTML = '<li>Cowboy 7072486 · here</li><li>Cowboy 7F79051 · elsewhere</li><li>Cowboy 83C88A3 · here</li>'; }).observe($('crew'), { childList: true });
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
      if ([...document.querySelectorAll('#marks *')].some(e => e.textContent.trim())) out.push('text on a world marker');
      return out;
    });
    for (const b of bad) faults.push(`${name} ${what}: ${b}`);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${engine}-${name}-${what}.jpg`, quality: 70 });
  };

  // menus fit and scroll
  for (const id of ['#play', '#chapters', '#raid', '#settings']) { await p.locator(id).scrollIntoViewIfNeeded(); const [x, y] = await mid(id); assert.ok(await ev(p, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${name}: ${id} reachable`); }
  await tap('#settings'); await tap('#o-invert'); await tap('#o-invert'); await tap('#dlg-settings [data-close]');
  await tap('#chapters'); await p.locator('#chlist [data-ch="23"]').scrollIntoViewIfNeeded(); await tap('#dlg-ch [data-close]');

  // dialogue
  await tap('#play'); await mode('say'); await check('open');
  await wait(p, () => NM.game.lineT > 0.2); await tap('#next'); await wait(p, () => !NM.game.line?.text.startsWith('The sky'));
  if (touch) await holdOn('#skip', () => NM.game.mode === 'play'); else { await p.keyboard.down('Tab'); await mode('play'); await p.keyboard.up('Tab'); }
  await mode('play'); await check('play');
  const at = await ev(p, () => [NM.game.p.x, NM.game.p.z]);
  await steer(0, -60, ([x, z]) => Math.hypot(NM.game.p.x - x, NM.game.p.z - z) > 0.8, at);
  await ev(p, () => { const l = NM.game.looks[0]; NM.game.p.x = l.x; NM.game.p.z = l.z; });
  await p.waitForSelector('#prompt'); await check('prompt');
  await tap('#prompt'); await wait(p, () => NM.game.stats.looks === 1 && document.getElementById('toast').classList.contains('on'));
  await ev(p, L => { NM.hud.toast({ title: 'The docks', text: L.look }, true, 20); const t = NM.game.targets()[0]; NM.game.p.x = t.x; NM.game.p.z = t.z; }, LONG);
  await p.waitForSelector('#prompt'); await check('look');
  await press('#t-act', 'KeyE'); await wait(p, () => NM.game.sc.id === '1.2' && !NM.busy); await mode('say');
  await ev(p, L => { NM.game.line = { t: 'say', who: 'ratz', text: L.line }; NM.hud.hint('Dialogue plays on by itself · tap to skip a line · hold <b>Skip</b> to pass the scene', 20); NM.hud.caption('A phone rings'); }, LONG);
  await wait(p, () => NM.hud.line === NM.game.line); await ev(p, () => { document.getElementById('again').hidden = false; });
  await check('long-line');
  await ev(p, () => { NM.hud.optic("CASE: GENERAL GIRLING TRAINED CORTO. W/MUTE CONTROLS A THROUGH GIRLING. HE'S CRACKING. DIXIE"); }); await check('optic');

  await go('8.5', 'choose'); await check('choose'); await tap('#opts-c button'); await wait(p, () => NM.game.mode !== 'choose');

  // tasks
  await go('1.6', 'task'); await check('hold');
  if (touch) await holdOn('#taskb', () => NM.game.mode !== 'task'); else { await p.keyboard.down('Space'); await wait(p, () => NM.game.mode !== 'task'); await p.keyboard.up('Space'); }
  await go('6.1', 'task'); await check('sequence'); await ev(p, () => { NM.game.task.show = 0; });
  const k = await ev(p, () => NM.game.task.pattern[0]); await tap(`#seq button:nth-child(${k + 1})`); await wait(p, () => NM.game.task.got === 1);

  // chase, fight, stealth
  await go('2.7', 'chase'); await check('chase'); await press('#t-act', 'Space'); await wait(p, () => NM.game.p.dashCool > 0);
  await go('4.6', 'fight');
  await ev(p, () => { const g = NM.game; g.foes.forEach((f, i) => Object.assign(f, { x: g.p.x, z: g.p.z - 1.5 - i * 3, cool: 99 })); });
  await check('fight');
  await press('#t-act', 'KeyE'); await wait(p, () => NM.game.foes.some(f => f.hp < f.max));
  await press('#t-alt', 'KeyF'); await wait(p, () => NM.game.p.shotCool > 0);
  await press('#t-dash', 'Space'); await wait(p, () => NM.game.p.dashCool > 0);
  await go('16.2', 'sneak'); await ev(p, () => NM.hud.optic('STOP. GO BACK. DANGER.')); await check('sneak');
  await press('#t-alt', 'KeyF'); await wait(p, () => NM.game.p.cloaked);

  // a flight, failure, the end of a chapter
  await go('4.4', 'run'); await wait(p, () => NM.view.cv);
  await ev(p, L => { NM.game.course.hurt = () => false; NM.hud.sub({ who: 'dixie', text: L.sub }, 30); }, LONG); await check('run');
  const x0 = await ev(p, () => NM.game.course.x);
  await steer(60, 0, x => Math.abs(NM.game.course.x - x) > 1, x0);
  if (touch) { await holdOn('#t-run', () => NM.game.course.boosting); await holdOn('#t-alt', () => NM.input.down('walk')); }
  await ev(p, () => NM.game.fail('You were overwhelmed')); await p.waitForSelector('#failed:not([hidden])'); await check('failed');
  await tap('#retry'); await mode('run');
  await ev(p, () => { const g = NM.game; g.si = g.ch.scenes.length - 1; g.course = null; g.foes = []; g.stack = []; g.mode = 'next'; });
  await p.waitForSelector('#endc:not([hidden])'); await check('end');
  await tap('#go'); await wait(p, () => NM.game.ci === 4 && !NM.busy && NM.game.mode !== 'next');
  await tap('#pause'); await p.waitForSelector('body[data-screen=paused]', { state: 'attached' });
  await tap('#quit'); await p.waitForSelector('body[data-screen=title]', { state: 'attached' });
  assert.equal(await p.textContent('#playt'), 'Continue');

  await tap('#raid'); await wait(p, () => NM.raid?.view && !NM.busy); await check('raid');
  await ctx.close();
  console.log(`${engine} ${name} ${opts.viewport.width}x${opts.viewport.height}: played through`);
}

// Voices decode and play after the first tap, and the fuller renderer draws.
async function voiced() {
  const ctx = await browser.newContext(DEVICES.iphone), p = await ctx.newPage(); p.setDefaultTimeout(120000);
  p.on('pageerror', e => errors.push(`voiced: ${e.message}`));
  p.on('console', m => { if (m.type() === 'error' && /THREE|WebGL|shader/i.test(m.text())) errors.push(`voiced: ${m.text().slice(0, 300)}`); });
  await p.goto(`${url}?debug&q=${process.env.Q || 'medium'}`);
  await p.waitForSelector('body[data-screen=title]', { state: 'attached' }); await wait(p, () => window.NM);
  await p.tap('#play');
  await wait(p, () => NM.voice.speaking && NM.voice.pos > 0.3 && NM.voice.mouth);
  const lit = await ev(p, () => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); NM.view.fade = 0; NM.view.update(0.016); NM.view.render(0.016); x.drawImage(document.getElementById('scene'), 0, 0, 32, 32); const d = x.getImageData(0, 0, 32, 32).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / 3072; });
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
