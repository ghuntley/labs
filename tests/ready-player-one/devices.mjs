// Plays through the main screens on phones, tablets and desktops, checking that
// every control is reachable and that no text sits in the middle of the view.
//   node tests/ready-player-one/devices.mjs            (Chromium, plus WebKit when installed)
// ONLY=iphone,ipad picks devices; SHOTS=dir saves screenshots.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const pw = createRequire(import.meta.url)('playwright-core');
const url = process.env.RPO_URL ?? 'http://localhost:8766/games/ready-player-one/';
const only = process.env.ONLY?.split(','), shots = process.env.SHOTS, q = process.env.Q || 'min';

const touch = (w, h) => ({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
const desk = (w, h) => ({ viewport: { width: w, height: h } });
const DEVICES = [
  ['iphone', 'webkit', touch(390, 664)], ['iphone-side', 'webkit', touch(750, 340)], ['ipad', 'webkit', touch(820, 1100)], ['ipad-side', 'webkit', touch(1180, 760)],
  ['android', 'chromium', touch(360, 740)], ['android-side', 'chromium', touch(800, 360)], ['tablet', 'chromium', touch(1280, 800)],
  ['laptop', 'chromium', desk(1280, 720)], ['desktop', 'chromium', desk(1920, 1080)], ['small', 'chromium', desk(1024, 640)],
].filter(d => !only || only.includes(d[0]));

// Runs in the page: visible text inside the central box, and controls that are covered or off screen.
function audit() {
  const W = innerWidth, H = innerHeight, mid = [], bad = [];
  const vis = el => { for (let e = el; e && e !== document.body; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.05) return false; } return true; };
  const name = el => el.id || el.className || el.parentElement.id || el.tagName;
  const walk = document.createTreeWalker(document.getElementById('hud'), NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) {
    const el = n.parentElement; if (!n.textContent.trim() || el.closest('#panel, #arcade, #card') || !vis(el)) continue;
    const r = document.createRange(); r.selectNodeContents(n);
    for (const b of r.getClientRects()) {
      // the middle fifth of the width and height
      if (b.width && b.right > W * 0.4 && b.left < W * 0.6 && b.bottom > H * 0.4 && b.top < H * 0.6) { mid.push(`${name(el)} "${n.textContent.trim().slice(0, 30)}" @${Math.round(b.top)}-${Math.round(b.bottom)}`); break; }
    }
  }
  for (const b of document.querySelectorAll('#hud button, #touch button, #talkbox')) {
    if (b.closest('#pbody, #ptabs, .card') || !vis(b) || b.closest('#hud.busy #play-ui')) continue;
    const r = b.getBoundingClientRect(); if (!r.width) continue;
    const x = r.left + r.width / 2, y = r.top + r.height / 2, hit = document.elementFromPoint(x, y);
    if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) bad.push(`${name(b)} ${b.dataset.act || ''} off screen`);
    else if (!b.contains(hit)) bad.push(`${name(b)} ${b.dataset.act || b.dataset.a || ''} covered by ${hit && name(hit)}`);
    else if (Math.min(r.width, r.height) < 40) bad.push(`${name(b)} ${b.dataset.act || ''} is ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  for (const c of document.querySelectorAll('#ask .card, #card .card, .sheet, #ascreen')) {
    if (!vis(c)) continue; const r = c.getBoundingClientRect();
    if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) bad.push(`${name(c)} off screen`);
  }
  return { mid, bad };
}

const LONG = 'The first key is ringed in red metal, the second in green stone; the third is clearest crystal and cannot be unlocked alone, however hard a single gunter might try to force it.';
const LORE = "Anorak's Almanac mixes diary entries, statistics and endless lists of favourite things. Gunters study it like scripture and call its contents the canon. It runs to thousands of pages and nobody has read all of it twice.";

async function run(browser, [dev, , opts]) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage(), errors = [], fails = [];
  p.setDefaultTimeout(90000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  await p.route(/\/(sdk|realtime)\//, r => r.abort());
  const ev = (f, a) => p.evaluate(f, a), tap = s => (opts.hasTouch ? p.tap(s) : p.click(s));
  const frames = (n = 3) => ev(n => new Promise(r => { const f = () => (--n > 0 ? requestAnimationFrame(f) : r()); requestAnimationFrame(f); }), n);
  const settled = () => p.waitForFunction(() => RPO.screen === 'play' && !RPO.loading && RPO.game && RPO.view.sim === RPO.game.sim && RPO.game.t > 0.1);
  const modal = k => p.waitForFunction(k => (RPO.game.modal?.k || '') === k && document.getElementById('hud').dataset.modal === k && !RPO.loading, k);
  const check = async (what, strict = true) => {
    await p.waitForTimeout(350); await frames();
    const r = await ev(audit);
    for (const f of [...r.bad, ...(strict ? r.mid : [])]) fails.push(`${dev} ${what}: ${f}`);
    if (shots) await p.screenshot({ path: `${shots}/${dev}-${what}.png` });
  };
  const quiet = () => ev(() => { const H = RPO.hud; H.bq = []; H.tq = []; H.bT = 0; H.bOn = false; H.zoneBanner = null; H.left = {}; H.crowded = false; for (const id of ['banner', 'caption', 'hint', 'warn']) document.getElementById(id).classList.remove('on', 'out'); document.getElementById('toasts').replaceChildren(); });
  const jump = async (ch, kind) => { await ev(([ch, kind]) => { const g = RPO.game; g.leaveStep(); g.modal = null; Object.assign(g.d, RPO.saveAt(ch, g.d)); g.d.st = RPO.STORY[ch].steps.findIndex(s => s.k === kind); g.cur = { ch, st: g.d.st }; g.roam = false; const s = g.stepDef; g.enter(s.zone, s.from, { story: 1 }); RPO.handle(g); }, [ch, kind]); await settled(); };
  // Drag a finger (or hold a key) to walk.
  const drag = async (x, y, dx, dy, until) => {
    await ev(([x, y, dx, dy]) => {
      const el = document.elementFromPoint(x, y), fire = (t, i) => el.dispatchEvent(new PointerEvent(t, { pointerId: 41, pointerType: 'touch', isPrimary: true, bubbles: true, clientX: x + dx * i / 5, clientY: y + dy * i / 5 }));
      fire('pointerdown', 0); for (let i = 1; i <= 5; i++) fire('pointermove', i); window.lift = () => fire('pointerup', 5);
    }, [x, y, dx, dy]);
    await until(); await ev(() => window.lift());
  };
  const { width: W, height: H } = opts.viewport;

  await p.goto(`${url}?debug&q=${q}&ch=3`);
  await p.waitForFunction(() => window.RPO);
  assert.equal(await ev(() => document.body.classList.contains('touch')), !!opts.hasTouch);
  await ev(() => { RPO.prefs.auto = false; RPO.prefs.hints = false; });
  await tap('#solo'); await settled();
  await quiet(); await check('walk');

  // walk up to Aech with the real controls, then talk
  const p0 = await ev(() => ({ x: RPO.game.sim.p.x, z: RPO.game.sim.p.z }));
  const moved = () => p.waitForFunction(a => Math.hypot(RPO.game.sim.p.x - a.x, RPO.game.sim.p.z - a.z) > 0.8 || RPO.game.modal, p0);
  if (opts.hasTouch) await drag(W * 0.2, H * 0.85, 0, -45, moved);
  else { await p.keyboard.down('KeyW'); await moved(); await p.keyboard.up('KeyW'); }
  await tap('#extras [data-a=walk]'); await modal('talk');
  await ev(t => { const g = RPO.game; g.modal.lines = [{ who: 'aech', text: t }, ...g.modal.lines]; g.modal.i = 0; g.line(); RPO.ui.line(); }, LONG);
  await check('talk');
  if (opts.hasTouch) { await tap('#t-menu'); await p.waitForSelector('body[data-screen=paused]'); await tap('#resume'); await p.waitForSelector('body[data-screen=play]'); }
  await tap('#t-skip'); await modal('');

  await jump(3, 'quiz'); await ev(() => RPO.game.trigger()); await modal('quiz');
  await check('quiz', W > H && H >= 540); await p.waitForTimeout(250);
  while (await ev(() => RPO.game.modal?.k === 'quiz')) { await tap('#askopts [data-ok]'); await frames(); }
  await ev(() => { const g = RPO.game; g.d.lvl = 20; while (g.modal?.k !== 'chapter') g.skipStep(); }); await modal('chapter');
  await check('card'); await p.waitForTimeout(300); await tap('#croam'); await modal('');

  await ev(() => { const g = RPO.game; g.leaveStep(); g.modal = null; Object.assign(g.d, RPO.saveAt(30, g.d)); g.d.lvl = 80; g.cur = { ch: 30, st: 0 }; g.roam = true; g.enter('gygax'); g.sim.god = true; RPO.handle(g); });
  await settled(); await p.waitForTimeout(500);
  await quiet(); await check('roam');
  await ev(t => RPO.hud.caption('Grail Diary · The Almanac', t, 30, true), LORE); await check('lore');
  await quiet(); await ev(() => RPO.hud.banner('The Plains of Gygax', 'Level One · Chapter 8', 'Marble halls and cultivated desolation, where the first key waits.', 30)); await check('banner');
  await quiet(); await ev(() => { RPO.hud.toast('Level 80 reached', 'gold', 'A perk point is waiting'); RPO.hud.toast('+2,500 on the Scoreboard', 'gold'); RPO.hud.toast('Vex logged in'); }); await check('toasts');

  // combat
  await quiet();
  await ev(() => {
    const g = RPO.game, s = g.sim, q = s.p; s.clear(e => e.team === 1); for (const c of s.camps) c.mute = true;
    const e = s.spawn('orc', q.x + Math.sin(RPO.view.yaw) * 5, q.z + Math.cos(RPO.view.yaw) * 5, { exact: 1, y: q.y, aggro: 1 }); e.d = { ...e.d, speed: 0 }; e.cd = 999; e.max = e.hp = 1e6; window.foe = e;
  });
  await frames(4);
  if (opts.hasTouch) {
    const at = await ev(() => { const e = window.foe, o = RPO.view.project(e.x, e.y + 1, e.z); return [o.x, o.y]; });
    await p.touchscreen.tap(at[0], at[1]); await p.waitForFunction(() => RPO.game.sim.p.target === window.foe, null, { timeout: 5000 });
    await tap('[data-act=shoot]');
  } else { await ev(() => { RPO.game.sim.p.target = window.foe; }); await p.keyboard.down('KeyF'); }
  await p.waitForFunction(() => window.foe.hp < window.foe.max, null, { timeout: 15000 }); if (!opts.hasTouch) await p.keyboard.up('KeyF');
  await p.waitForSelector('#focus:not([hidden])');
  await ev(() => { RPO.hud.caption('Aech', 'Z! Over here, I could use a hand with this thing before it flattens us both!', 30); RPO.game.findPrompt = function () { this.prompt = { label: 'Enter the Tomb of Horrors', act() {} }; }; });
  await check('fight');
  await quiet();
  // the busiest the tracker gets: a contract, a world boss elsewhere, a notice and damage numbers
  await ev(() => {
    const g = RPO.game; Object.assign(g.local.b, { id: 90, r: 1, hp: 500, max: 1000, st: 1, t0: 0, end: 1e12, by: [] }); g.syncRaid();
    g.accept(g.contracts().find(c => c.open).i); RPO.handle(g);
    window.hitting = setInterval(() => RPO.hud.num('1,465!', '#ffc94a', 1.3), 300);
  });
  await check('crowded');
  await quiet(); await check('tracker');
  await ev(() => { clearInterval(window.hitting); const g = RPO.game; g.dropSide(); Object.assign(g.local.b, { st: 0, end: 1e12 }); g.syncRaid(); RPO.handle(g); });
  await quiet();
  await ev(() => { const g = RPO.game, s = g.sim, q = s.p; delete g.findPrompt; s.clear(e => e.team === 1); const e = s.spawn('redDragon', q.x + Math.sin(RPO.view.yaw) * 20, q.z + Math.cos(RPO.view.yaw) * 20, { exact: 1, y: q.y, aggro: 1 }); e.cd = 999; window.foe = e; });
  await p.waitForSelector('#boss:not([hidden])'); await quiet();
  await ev(() => RPO.hud.hint('Step out of the red zone or dodge at the last instant', 30)); await check('boss');
  await quiet();
  await ev(() => { const s = RPO.game.sim; s.p.dead = 30; s.emit('died', { src: window.foe }); }); await check('death');
  await ev(() => { RPO.game.sim.p.dead = 0.01; }); await p.waitForFunction(() => !RPO.game.sim.p.dead);

  // arcade and puzzles
  await ev(() => RPO.game.openGame('daggorath')); await modal('game'); await check('intro');
  await tap('#ago'); await p.waitForFunction(() => RPO.game.modal.phase === 'play'); await check('arcade');
  const d0 = await ev(() => RPO.game.modal.g.p.d);
  if (opts.hasTouch) await tap('#adpad [data-d=r]'); else await p.keyboard.down('ArrowRight');
  await p.waitForFunction(d => RPO.game.modal.g.p.d !== d, d0); if (!opts.hasTouch) await p.keyboard.up('ArrowRight');
  await tap('#aquit'); await modal('');
  for (const id of ['joust', 'rhythm', 'ttt']) {
    await ev(id => { RPO.game.openGame(id); RPO.game.startGame(); }, id); await modal('game'); await check(id);
    if (id === 'ttt') {
      const b = await p.locator('#acanvas').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
      if (opts.hasTouch) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y);
      await p.waitForFunction(() => RPO.game.modal.g.b[4] === 'X');
    }
    await tap('#aquit'); await modal('');
  }

  // panels and the menu
  if (await p.isVisible('#quick [data-panel=emote]')) await tap('#quick [data-panel=emote]'); else await ev(() => RPO.game.panel('emote'));
  await modal('panel'); await p.waitForTimeout(150); assert.equal(await ev(() => RPO.game.modal?.id), 'emote', 'the tap that opens a panel leaves it open'); await check('emote'); await tap('#pclose'); await modal('');
  await tap('#pause'); await p.waitForSelector('body[data-screen=paused]');
  await tap('[data-open=map]'); await modal('panel'); await check('map'); await tap('#pclose'); await modal('');
  await ctx.close();
  return [...fails, ...errors.map(e => `${dev} error: ${e}`)];
}

const all = [];
for (const kind of ['chromium', 'webkit']) {
  const list = DEVICES.filter(d => d[1] === kind); if (!list.length) continue;
  let b;
  if (kind === 'webkit') { try { b = await pw.webkit.launch(); } catch (e) { console.log('WebKit is not installed; skipping', list.map(d => d[0]).join(', ')); continue; } }
  else b = await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try { for (const d of list) { const f = await run(b, d).catch(e => [`${d[0]}: ${e.message}`]); all.push(...f); console.log(d[0], f.length ? '\n  ' + f.join('\n  ') : 'OK'); } } finally { await b.close(); }
}
assert.equal(all.length, 0, `${all.length} layout problems`);
