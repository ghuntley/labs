// Plays through every kind of screen on phone, tablet and desktop viewports.
// Checks that text stays at the edges, that HUD pieces never overlap and that
// every control can be reached. BROWSER=webkit runs it in Safari's engine.
// SHOTS=dir also saves a screenshot of each state; SIZES=390x844,844x390 picks viewports.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { auditEdges } from './edges.mjs';
const pw = createRequire(import.meta.url)('playwright-core');
const kind = process.env.BROWSER || 'chromium';
const url = process.env.FOREVER_WAR_URL ?? 'http://localhost:8766/games/forever-war/';
const shots = process.env.SHOTS; if (shots) fs.mkdirSync(shots, { recursive: true });
const browser = kind === 'webkit' ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

const SIZES = {
  touch: [[390, 844], [390, 664], [375, 667], [360, 740], [844, 390], [750, 340], [667, 375], [932, 430], [820, 1180], [1180, 820], [1024, 768]],
  desk: [[1280, 720], [1920, 1080], [1024, 768], [800, 600]],
};
const problems = [], errors = [];

if (process.env.SIZES) SIZES.touch = SIZES.desk = process.env.SIZES.split(',').map(s => s.split('x').map(Number));
for (const [cls, sizes] of Object.entries(SIZES)) {
  if (process.env.ONLY && !process.env.ONLY.split(',').includes(cls)) continue;
  const touch = cls === 'touch';
  const base = touch ? (kind === 'webkit' ? { ...pw.devices['iPhone 13'] } : { hasTouch: true, isMobile: true }) : {};
  const ctx = await browser.newContext({ ...base, deviceScaleFactor: 1, viewport: { width: sizes[0][0], height: sizes[0][1] } });
  const p = await ctx.newPage(); p.setDefaultTimeout(90000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket|Load failed|network/i.test(m.text())) errors.push(m.text()); });
  await p.route(/\/(sdk|realtime)\//, r => r.abort());
  const ev = (f, a) => p.evaluate(f, a), wait = (f, a) => p.waitForFunction(f, a);
  const press = sel => (touch ? p.tap(sel) : p.click(sel));
  const state = s => wait(s => document.body.dataset.state === s && !document.body.dataset.loading, s);
  const screen = s => wait(s => document.body.dataset.screen === s, s);
  const frames = () => ev(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60)))));
  const go = async (ch, k, want, nth = 0) => {
    await ev(([ch, k, nth]) => { const ci = FW.CHAPTERS.findIndex(c => c.id === ch); const i = FW.CHAPTERS[ci].beats.map((b, i) => ((b.t || b.kind || b.k) === k ? i : -1)).filter(i => i >= 0)[nth]; FW.play(ci, i); }, [ch, k, nth]);
    await wait(ch => FW.dir?.ch.id === ch, ch); await state(want);
  };
  const sweep = async (label, prep) => {
    if (process.env.STATES && !process.env.STATES.split(',').includes(label)) return;
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height });
      if (prep) await ev(prep);
      await frames();
      if (shots) { await ev(() => FW.draw()); await p.screenshot({ path: `${shots}/${label}-${width}x${height}.png` }); }
      for (const m of await ev(auditEdges)) { problems.push(`${label} ${m}`); console.log(`${label} ${m}`); }
    }
    await p.setViewportSize({ width: sizes[0][0], height: sizes[0][1] }); await frames();
  };

  await p.goto(url + '?debug&q=min'); await screen('title'); await wait(() => window.FW && !document.body.dataset.loading);
  assert.equal(await ev(() => document.body.classList.contains('touch')), touch);
  await ev(() => { const s = document.createElement('style'); s.textContent = '*,*::before{animation:none!important;transition:none!important}'; document.head.append(s); FW.T.voiceCardGapS = FW.T.voiceGapS = 600; FW.prefs.autoTalk = false; FW.ui.later = () => {}; });
  // layout is what matters here, so draw the world sparingly
  await ev(on => { const draw = FW.R.render.bind(FW.R); let n = 0; FW.draw = () => draw(0); FW.R.render = dt => { if (on && n++ % 20 === 0) draw(dt); }; }, !!shots);
  // canvas text would land in the middle of the picture
  await ev(() => { window.canvasText = 0; for (const id of ['hudc', 'cmdc']) { const g = document.getElementById(id).getContext('2d'); g.fillText = g.strokeText = () => { window.canvasText++; }; } });
  await sweep('title');
  await press('#settings'); await p.waitForSelector('#dlg-settings[open]'); await sweep('settings'); await press('#dlg-settings [data-close]');
  await press('#chapters'); await screen('select'); await sweep('select'); await press('#selback');

  await press('#play'); await state('card'); await sweep('card');
  await press('#knext'); await state('talk');
  await wait(() => !document.getElementById('replay').hidden);
  const long = await ev(() => { let best = ''; for (const c of FW.CHAPTERS) for (const b of c.beats) for (const l of b.lines || []) if (l.w !== 'N' && l.t && l.t.length > best.length) best = l.t; return best; });
  await sweep('talk');
  await ev(t => { document.getElementById('who').textContent = 'Commodore Antopol'; document.getElementById('talk').classList.remove('nar'); document.getElementById('line').textContent = t; }, long);
  await sweep('talklong');
  await press('#skiptalk'); await p.waitForSelector('#choices button'); await sweep('choice');
  await press('#choices button >> nth=1'); await wait(() => FW.dir.line && !FW.dir.line.opts); await press('#next'); await state('do');
  await ev(() => { const s = FW.dir.sim, it = s.items[1]; s.place({ x: it.x, z: it.z, yaw: 0 }); });
  await p.waitForSelector(touch ? '#t-use' : '#prompt'); await sweep('use');
  await press(touch ? '#t-use' : '#pause');
  if (touch) { await wait(() => FW.dir.sim.obj.n === 1); await press('#pause'); }
  await screen('paused'); await sweep('pause'); await press('#resume'); await screen('play');

  await go('return', 'card', 'card', await ev(() => FW.CHAPTERS.find(c => c.id === 'return').beats.filter(b => b.k === 'card').findIndex(b => b.text.length > 300)));
  await sweep('letter');

  await go('fireteam', 'fight', 'do');
  await ev(() => { const s = FW.dir.sim; s.god = true; for (const e of s.ents) { e.fights = false; if (e.team === 'foe') { e.hp = 4000; e.maxHp = 5000; e.cd = 1e9; } } });
  await sweep('fight', () => { FW.ui.radioQ = []; FW.ui.radioT = 1e9; FW.ui.radioOn = false; document.getElementById('radio').innerHTML = '<div><b>Sgt. Cortez</b>Hold the line and keep your heads down. Nobody fires until I give the word.</div>'; FW.ui.hint('Fire the laser in bursts. Watch the heat.'); FW.ui.warn('Darts incoming'); if (!document.getElementById('feed').children.length) FW.ui.feed('Perfect dodge +25'); document.getElementById('banner').classList.remove('on'); });
  if (touch) {
    // steer and fire at once; WebKit has no driver for held touches, so these are pointer events
    const finger = (sel, type, id, dx = 0, dy = 0) => ev(([sel, type, id, dx, dy]) => {
      const e = document.querySelector(sel), r = e.getBoundingClientRect();
      e.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', isPrimary: id === 11, clientX: r.left + r.width / 2 + dx, clientY: r.top + r.height / 2 + dy }));
    }, [sel, type, id, dx, dy]);
    await ev(() => { FW.dir.sim.p.heat = FW.dir.sim.p.lock = 0; });
    await finger('#stickzone', 'pointerdown', 11); await finger('#stickzone', 'pointermove', 11, 0, -40); await finger('#t-fire', 'pointerdown', 12);
    await wait(() => FW.dir.sim.beam && FW.dir.sim.p.speed > 1);
    await finger('#stickzone', 'pointerup', 11); await finger('#t-fire', 'pointerup', 12);
    await wait(() => !FW.dir.sim.beam && FW.input.stick.id === null);
    // holding fire eases the view onto a target just off the crosshair
    const off = await ev(() => {
      const s = FW.dir.sim, c = FW.view.cam, o = FW.view.aimO, [e, ...rest] = s.foes(), y = c.yaw + 0.15;
      for (const q of rest) q.x += 500;
      Object.assign(e, { x: o.x + Math.sin(y) * 16, z: o.z + Math.cos(y) * 16, y: o.y - e.h / 2, d: { ...e.d, ai: 'static' } });
      s.p.heat = s.p.lock = 0; c.pitch = 0; FW.input.lookAt = 0;
      window.offBy = () => { const t = s.center(e), d = Math.atan2(t.x - o.x, t.z - o.z) - c.yaw; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); };
      return offBy();
    });
    await finger('#t-fire', 'pointerdown', 12); await wait(o => offBy() < o * 0.6, off); await finger('#t-fire', 'pointerup', 12);
  }
  await sweep('banner', () => { FW.ui.clearRadio(); FW.ui.banner('Private Mandella · 1997', 'In Terms of Centuries'); document.getElementById('warn').textContent = ''; });
  await ev(() => { document.getElementById('banner').classList.remove('on'); document.getElementById('hint').classList.remove('on'); document.getElementById('feed').replaceChildren(); });
  await ev(() => { const s = FW.dir.sim; s.god = false; s.p.hp = 1; s.p.mercy = 0; s.hurt(50, 'a test'); });
  await screen('dead'); await sweep('dead'); await press('#retry'); await state('do');

  await go('charon', 'ride', 'ride'); await sweep('ride');
  await go('heaven', 'transit', 'transit'); await ev(() => { FW.dir.mode.dur = 1e6; }); await sweep('transit');
  for (const [ch, k] of [['charon', 'hold'], ['darkside', 'seq'], ['major', 'code'], ['sade', 'pick'], ['landfall', 'balance'], ['quake', 'mash']]) { await go(ch, k, 'task'); await sweep(k); }
  for (let i = 0; i < 3; i++) await press('#tact');
  await wait(() => FW.dir.mode.n >= 3);
  await go('charon', 'hold', 'task');
  { const b = await p.locator('#tbody button').boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await wait(() => FW.dir.mode.held && FW.dir.mode.v > 0.1); await p.mouse.up(); await wait(() => !FW.dir.mode.held); }
  await go('contact', 'cmd', 'cmd', 1); await wait(() => FW.dir.mode.foes.length > 0); await ev(() => { FW.dir.mode.heat = 0; for (const f of FW.dir.mode.foes) f.sp = 0.001; }); await sweep('cmd');
  await press('#cmdfire'); await wait(() => FW.dir.mode.lasers.some(l => l.cd > 0));
  // a finger or click on the plot itself engages a contact
  await ev(() => { for (const l of FW.dir.mode.lasers) l.cd = 0; });
  const plot = await p.locator('#cmdc').boundingBox();
  await (touch ? p.touchscreen.tap(plot.x + plot.width / 2, plot.y + plot.height / 2) : p.mouse.click(plot.x + plot.width / 2, plot.y + plot.height / 2));
  await wait(() => FW.dir.mode.lasers.some(l => l.cd > 0));

  await ev(() => { const d = FW.dir; d.skip(); return new Promise(r => setTimeout(r, 50)).then(() => { d.mode = null; d.line = null; d.host.line(null, d); d.host.card(null, d); d.host.ended({ k: 'task' }); d.host.ended({ k: 'cmd' }); d.finish(); }); });
  await screen('debrief'); await sweep('debrief');
  assert.equal(await ev(() => window.canvasText), 0, 'no text drawn over the world');
  await ctx.close();
  console.log(`${kind} ${cls}: ${sizes.length} viewports checked`);
}
await browser.close();
assert.deepEqual(errors, []);
assert.equal(problems.length, 0, 'layout problems');
console.log('devices: edges, overlap and reach OK');
