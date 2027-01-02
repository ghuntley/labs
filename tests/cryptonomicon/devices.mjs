// Plays the game by touch on phones and tablets, in Chromium and (when Playwright's WebKit is installed) WebKit,
// and checks that text stays at the edges of the screen on every size.
//   ENGINE=webkit,chromium SIZES=iphone,ipad SWEEP=1 node tests/cryptonomicon/devices.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const pw = createRequire(import.meta.url)('playwright-core');
const url = (process.env.CRYPTO_URL ?? 'http://localhost:8766/games/cryptonomicon/') + '?debug&q=min';
const touchDev = (w, h) => ({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
const dev = n => ({ ...pw.devices[n], deviceScaleFactor: 1 });
const PLAN = {
  webkit: { iphone: dev('iPhone 13'), 'iphone-wide': dev('iPhone 13 landscape'), ipad: dev('iPad (gen 7)') },
  chromium: { pixel: touchDev(412, 915), 'pixel-wide': touchDev(915, 412), tablet: touchDev(1280, 800) },
};
const SIZES = [[1280, 720], [1920, 1080], [1024, 768], [820, 1180], [390, 844], [360, 640], [844, 390], [667, 375]];
const errors = [];

// Runs in the page. Lists anything that sits in the middle, leaves the screen, overlaps or cannot be pressed.
function audit() {
  const W = innerWidth, H = innerHeight, out = [], R = [];
  const vis = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const box = (id, e = document.getElementById(id)) => { if (!vis(e)) return null; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 ? r : null; };
  for (const id of ['tl', 'banner', 'toasts', 'tc', 'tr', 'bl', 'br', 'tip', 'subs', 'prompt', 'guide', 'puzzle', 'talk']) {
    const r = box(id); if (!r) continue; R.push([id, r]);
    const at = [r.left, r.top, r.right, r.bottom].map(Math.round).join(',');
    if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) out.push(`${id} off screen ${at}`);
    if (r.left < W / 2 && r.right > W / 2 && r.top < H / 2 && r.bottom > H / 2) out.push(`${id} covers the centre ${at}`);
    if (Math.min(r.left, W - r.right) > W * 0.12 && Math.min(r.top, H - r.bottom) > H * 0.34) out.push(`${id} floats mid-screen ${at}`);
  }
  const c = box('card', document.querySelector('#card:not([hidden]) .panel'));
  if (c) { R.push(['card', c]); if (c.left < -1 || c.top < -1 || c.right > W + 1 || c.bottom > H + 1) out.push('card off screen'); if (Math.min(c.left, H - c.bottom) > 80) out.push('card floats mid-screen'); }
  for (const e of document.querySelectorAll('#pads button, #stick')) { const r = box('', e); if (r) R.push([e.dataset.act || 'stick', r]); }
  for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
    const [a, p] = R[i], [b, q] = R[j];
    if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 2 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 2) out.push(`${a} overlaps ${b}`);
  }
  for (const e of document.querySelectorAll('#hud button, #talk footer button, #pads button, #desk footer button')) {
    const r = box('', e); if (!r) continue;
    const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!e.contains(t)) out.push(`${e.id || e.dataset.act || e.textContent} is covered by ${t?.id || t?.className}`);
    else if (r.height < 43 && !e.closest('#puzzle')) out.push(`${e.id || e.dataset.act} is only ${r.height}px tall`);
  }
  const f = document.querySelector('#talk:not([hidden]) footer'); if (f && f.scrollWidth > f.clientWidth + 1) out.push('page buttons overflow');
  if (document.getElementById('tags').textContent.trim() || document.getElementById('waypoint').textContent.trim()) out.push('text on a world marker');
  return out;
}

async function session(browser, opts, name) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url);
  await p.waitForFunction(() => window.CN && document.body.dataset.screen === 'title');
  const ev = (fn, a) => p.evaluate(fn, a), wait = (fn, a) => p.waitForFunction(fn, a);
  const mode = m => wait(m => CN.G.mode === m && !CN.G.busy, m);
  const card = k => p.waitForSelector(`#card[data-kind=${k}]:not([hidden])`);
  const op = async (m, kind, arg) => { await ev(([m, kind, arg]) => { CN.playSingle(CN.MISSIONS.find(d => d.mode === m && d.kind === kind && (!arg || d.arg === arg))); }, [m, kind, arg]); await mode('mission'); };
  return { ctx, p, ev, wait, mode, card, op, name };
}

// Pointer drags that work the same in every engine.
const drag = (p, sel, dx, dy, id = 7, hold = false) => p.evaluate(async ([sel, dx, dy, id, hold]) => {
  const e = document.querySelector(sel), r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  const cap = e.setPointerCapture; e.setPointerCapture = () => {};
  const fire = (t, k) => e.dispatchEvent(new PointerEvent(t, { pointerId: id, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, clientX: x + dx * k, clientY: y + dy * k }));
  fire('pointerdown', 0); for (let i = 1; i <= 5; i++) fire('pointermove', i / 5);
  window.release = () => { fire('pointerup', 1); e.setPointerCapture = cap; };
  if (!hold) window.release();
}, [sel, dx, dy, id, hold]);

async function play(browser, opts, name) {
  const { ctx, p, ev, wait, mode, card, op } = await session(browser, opts, name);
  const check = async what => { await p.waitForTimeout(300); assert.deepEqual(await ev(audit), [], `${name}: ${what}`); };
  await p.tap('#chapters'); await p.waitForSelector('#dlg-chapters[open]'); await p.tap('#dlg-chapters [data-close]');
  await p.tap('#play'); await mode('explore');
  assert.ok(await p.isVisible('#touch'), `${name}: touch controls`);
  await wait(() => CN.sound.ctx);
  // the bundled decoder works in this engine
  const secs = await ev(async () => { const b = await CN.voice.clip('0', 'title'); return b ? b.duration : 0; });
  assert.ok(secs > 0.3, `${name}: voice decodes`);
  await ev(() => CN.voice.stop());
  await check('exploring');
  await drag(p, '#stickzone', 0, -60, 7, true); await wait(() => CN.G.ex.p.speed > 2); await ev(() => window.release());
  await wait(() => CN.input.stick.id === null);
  const y0 = await ev(() => CN.W.orbit.yaw); await drag(p, '#scene', 120, 0); await wait(y => Math.abs(CN.W.orbit.yaw - y) > 0.2, y0);
  await ev(() => CN.G.ex.placeNear()); await p.tap('#prompt');
  await mode('talk'); await ev(() => CN.finishTyping()); await check('reading');
  await p.tap('#tnext'); await wait(() => CN.G.step === 1); await ev(() => CN.finishTyping());
  await p.tap('#tnext'); await card('brief'); await check('briefing');
  await p.tap('#cgo'); await mode('mission');
  await drag(p, '#stickzone', 60, 0, 7, true); await wait(() => CN.G.m.x > 1); await ev(() => window.release());
  await ev(() => CN.G.m.win()); await card('won'); await check('result');
  await p.tap('#cnext'); await mode('explore');
  if (await p.isVisible('#guide')) { await p.tap('#guide'); await wait(() => CN.G.ex.guided || CN.G.ex.inReach || CN.G.mode === 'talk'); }

  await op('field', 'assault', 'raider');
  await ev(() => { const g = CN.G.m; g.o.god = true; g.waveT = 1e9; CN.G.intel = 1; });
  await drag(p, '[data-act=fire]', 0, 0, 8, true); await wait(() => CN.G.m.p.ammo < CN.G.m.mag - 1); await ev(() => window.release());
  await check('fighting');
  await p.tap('#kreload'); await wait(() => CN.G.m.p.reload > 0 || CN.G.m.p.ammo === CN.G.m.mag);
  await p.tap('[data-act=alt]'); await wait(() => CN.G.m.p.nade > 0);
  await p.tap('#kwind'); await wait(() => CN.G.intel === 0);
  await p.tap('[data-act=roll]'); await wait(() => CN.G.m.p.rollCd > 0);
  await p.tap('#pause'); await p.waitForSelector('body[data-screen=paused]'); await p.tap('#resume'); await p.waitForSelector('body[data-screen=play]');

  await op('tunnel', 'dig', 'incline'); await p.waitForTimeout(400);
  const [cx, cy, b0] = await ev(() => { const m = CN.G.m, i = m.nextRoute().path[0], [x, y] = CN.G.view.xy(i), q = CN.W.project(x, y, 0.8); return [q.x, q.y, m.budget]; });
  await p.touchscreen.tap(cx, cy); await wait(b => CN.G.m.budget < b, b0);

  await op('cipher', 'pad');
  await p.locator('#dbody .opt', { hasText: await ev(() => CN.G.m.out[0]) }).first().tap(); await wait(() => CN.G.m.i === 1);

  await ev(() => { CN.startDig(); }); await mode('dig');
  await p.tap('#kping'); await wait(() => CN.G.pingAt > 0);
  await ev(() => { Object.assign(CN.G.m.p, { x: -24, z: 15 }); });
  await p.waitForSelector('#prompt:not([hidden])'); await p.tap('#prompt'); await p.waitForSelector('#puzzle:not([hidden])');
  await check('intercept');
  await p.locator('#puzzle button', { hasText: await ev(() => CN.G.m.puzzle.word) }).tap(); await wait(() => CN.G.m.score > 0);
  await ctx.close(); console.log(`${name}: played by touch OK`);
}

// Every kind of screen at every size, on one page.
async function sweep(browser, name) {
  const { ctx, p, ev, wait, mode, op } = await session(browser, touchDev(1280, 720), name);
  await p.addStyleTag({ content: '*{animation:none!important;transition:none!important}' });
  const bad = [];
  const all = async what => {
    for (const [w, h] of SIZES) for (const d of w > 1000 && h >= 720 ? ['keys', 'touch'] : ['touch']) {
      await p.setViewportSize({ width: w, height: h }); await wait(w => CN.W.W === w, w);
      await ev(d => { CN.input.device = d; CN.syncUi(); dispatchEvent(new Event('resize')); CN.step(1 / 60); }, d);
      for (const x of await ev(audit)) bad.push(`${w}x${h} ${d} ${what}: ${x}`);
    }
  };
  const sub = () => ev(() => CN.subtitle({ who: 'shaftoe', text: 'That one nearly took my head off, Sergeant.' }));
  await ev(() => CN.startChapter(0, 0)); await mode('explore'); await ev(() => { CN.voice.stop(); CN.banner('Prologue', 'Prologue', 'Shanghai', 600); });
  await all('exploring'); await sub(); await all('subtitle');
  await ev(() => CN.G.ex.placeNear()); await all('prompt');
  await ev(() => { CN.subtitle(null); CN.interact(); CN.finishTyping(); CN.next(); CN.finishTyping(); document.getElementById('treplay').hidden = false; }); await all('reading');
  await ev(() => CN.next()); await sub(); await all('briefing');
  await ev(() => { CN.closeCard(); CN.setMode('explore'); CN.G.step = CN.G.ch.steps.length - 1; CN.advance(); }); await sub(); await all('chapter end');
  await op('field', 'assault', 'raider'); await ev(() => { CN.G.intel = 2; CN.G.m.o.god = true; CN.G.m.waveT = 1e9; }); await all('fighting'); await sub(); await all('fighting, subtitle');
  await op('hunt', 'search', 'crates'); await ev(() => { const m = CN.G.m, i = m.items[0]; Object.assign(m.p, { x: i.x, z: i.z + 1.5 }); }); await all('searching');
  await op('hunt', 'survey', 'gps'); await all('surveying');
  await ev(() => { CN.playSingle(CN.MISSIONS.find(d => d.mode === 'drive')); }); await mode('mission'); await sub(); await all('driving');
  await ev(() => { CN.startDig(); }); await mode('dig'); await ev(() => { Object.assign(CN.G.m.p, { x: -24, z: 15 }); }); await sub(); await all('dig');
  await ev(() => CN.input.press('use')); await p.waitForSelector('#puzzle:not([hidden])'); await all('intercept');
  await op('tunnel', 'dig', 'incline'); await sub(); await all('tunnel');
  await op('cipher', 'pad'); await sub(); await all('desk');

  // every desk puzzle fits the width and can be scrolled to its last control
  for (const [w, h] of [[360, 640], [667, 375], [820, 1180]]) {
    await p.setViewportSize({ width: w, height: h });
    const r = await ev(async () => {
      const { Desk } = await import('./js/desk.js'), { createMission, isArena } = await import('./core/games/index.js');
      const root = document.getElementById('dbody'), seen = new Set(), out = [];
      for (const d of CN.MISSIONS) {
        if (isArena(d) || d.mode === 'drive' || d.mode === 'tunnel') continue;
        const m = createMission(d, {}); if (m.view !== 'desk' || seen.has(m.ui + m.arg)) continue; seen.add(m.ui + m.arg);
        document.getElementById('dtitle').textContent = m.title; document.getElementById('dhelp').textContent = m.help;
        const v = new Desk(root, m); v.frame(0.016);
        if (root.scrollWidth > root.clientWidth + 4) out.push(`${m.ui}:${m.arg} is ${root.scrollWidth - root.clientWidth}px too wide`);
        if (root.clientHeight < 120) out.push(`${m.ui}:${m.arg} has only ${root.clientHeight}px of room`);
        if (getComputedStyle(root).overflowY !== 'auto') out.push(`${m.ui} cannot scroll`);
        v.destroy();
      }
      return out;
    });
    bad.push(...r.map(x => `${w}x${h} ${x}`));
  }
  await ctx.close();
  assert.deepEqual(bad, []);
  console.log(`${name}: layout at ${SIZES.length} sizes OK`);
}

for (const eng of (process.env.ENGINE ?? 'chromium,webkit').split(',')) {
  let browser;
  try { browser = eng === 'chromium' ? await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }) : await pw[eng].launch(); }
  catch (e) { if (eng === 'chromium' || process.env.ENGINE) throw e; console.log(`${eng} is not installed; skipped`); continue; }
  try {
    for (const [n, o] of Object.entries(PLAN[eng])) if (!process.env.SIZES || process.env.SIZES.split(',').includes(n)) await play(browser, o, `${eng} ${n}`);
    if (process.env.SWEEP ? process.env.SWEEP !== '0' : eng === 'chromium') await sweep(browser, eng);
  } finally { await browser.close(); }
}
assert.deepEqual(errors, []);
