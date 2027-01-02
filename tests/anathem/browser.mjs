// Real keyboard, mouse and multi-touch input, every praxis board, two live
// profiles, leaderboard, offline play, layout on every kind of screen, deterministic capture and the detailed renderer.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { inspectLayout } from './layout.mjs';
import { probeRender } from './probe.mjs';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.ANATHEM_URL ?? 'http://localhost:8766/games/anathem/';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

async function open(opts = desk, { offline = false, query = '?debug&q=min' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(45000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await p.waitForFunction(() => window.AN); }
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const phase = (p, ph) => p.waitForSelector(`#hud[data-ph=${ph}]`, { state: 'attached' });
const start = async (p, id = '#play', how = 'click') => { await p[how](id); await screen(p, 'play'); await wait(p, () => AN.game?.t > 0.3); };
// Let the autopilot carry the chapter to a phase.
const skipTo = async (p, ph) => { await ev(p, ph => { const g = AN.game; for (let i = 0; i < 60 * 400 && g.ph !== ph; i++) { const inp = g.auto(1 / 60); if (g.ph === ph) break; g.update(1 / 60, inp); } }, ph); await phase(p, ph); await wait(p, () => AN.game.phT > 0.3); };
const goto = async (p, id) => { await ev(p, id => { AN.play(id); }, id); await wait(p, id => AN.screen === 'play' && AN.game?.id === id && AN.game.t > 0.3, id); };
// Stand beside the first open source and keep the rival still.
const approach = p => ev(p, () => { const g = AN.game, s = g.src.find(s => s.open && !s.read); g.rival.wait = 1e9; s.owner = 0; let q = g.L.nav.snap(s.x + 1.6, s.z); for (let k = 1; k < 16 && Math.hypot(q.x - s.x, q.z - s.z) > 2; k++) q = g.L.nav.snap(s.x + Math.cos(k * 0.4) * 1.6, s.z + Math.sin(k * 0.4) * 1.6); g.p.x = q.x; g.p.z = q.z; return s.i; });
const want = k => !only || only.split(',').includes(k);
const closed = p => wait(p, () => !document.querySelector('dialog[open]'));

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!AN.sound.ctx), false, 'no audio before a gesture');
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close');
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.fill('#o-dof', '0.5'); await a.click('#o-online');
    await a.click('#k-dash'); await a.keyboard.press('KeyF'); assert.match(await a.textContent('#k-dash'), /F/);
    await a.keyboard.press('Escape'); await closed(a);
    await a.click('#codex'); await a.click('[data-tab=dict]'); await a.fill('#codexbody input', 'incanter'); assert.match(await a.textContent('#codexbody dl'), /Halikaarn/);
    await a.click('[data-tab=time]'); assert.match(await a.textContent('#codexbody'), /Third Sack/); await a.click('#dlg-codex [data-close]');

    await start(a); assert.equal(await a.textContent('#net'), 'Solo'); assert.equal(await ev(a, () => AN.view.opts.shake), 0); assert.equal(await ev(a, () => AN.view.opts.dof), 0.5);
    await wait(a, () => AN.sound.ctx?.state === 'running' && AN.sound.score.name);
    await a.keyboard.press('Enter'); await phase(a, 'study');
    const z0 = await ev(a, () => AN.game.p.z);
    await a.keyboard.down('KeyW'); await wait(a, z => AN.game.p.z < z - 1.5, z0);
    await a.keyboard.down('ShiftLeft'); await wait(a, () => AN.game.p.sprinting); await a.keyboard.up('ShiftLeft'); await a.keyboard.up('KeyW');
    await a.keyboard.press('KeyF'); await wait(a, () => AN.game.p.dashCd > 0);
    const yaw = await ev(a, () => AN.view.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y => AN.view.yaw < y - 0.2, yaw);
    await ev(a, () => { AN.game.ins = 2; }); await a.keyboard.press('KeyQ'); await wait(a, () => AN.game.focus > 0);
    await approach(a); await a.waitForSelector('#prompt:not([hidden])'); await a.keyboard.press('KeyE');
    await a.waitForSelector('#reader:not([hidden])'); assert.ok((await a.textContent('#rtext')).length > 40);
    await a.click('#rnext'); await a.waitForSelector('#reader', { state: 'hidden' });
    // click a marker to walk there
    await ev(a, () => { const g = AN.game, s = g.src.find(s => s.open && !s.read); const path = g.L.nav.path(s.x, s.z, 0, 0); let q = path[0]; const d = Math.hypot(q.x - s.x, q.z - s.z) || 1, k = Math.min(1, 6 / d); q = g.L.nav.snap(s.x + (q.x - s.x) * k, s.z + (q.z - s.z) * k); g.p.x = q.x; g.p.z = q.z; AN.view.yaw = Math.atan2(q.x - s.x, q.z - s.z); AN.view.snap = true; window.target = s.i; });
    await a.waitForTimeout(500);
    const hit = await ev(a, () => { const h = AN.hud.hits.find(h => h.t.x === AN.game.src[target].x) || AN.hud.hits[0]; return [h.x, h.y]; });
    await a.mouse.click(...hit); await a.waitForSelector('#reader:not([hidden])');
    await a.waitForTimeout(300); await a.keyboard.press('Enter'); await a.waitForSelector('#reader', { state: 'hidden' });
    await a.keyboard.press('KeyJ'); await a.waitForSelector('#dlg-codex[open]'); assert.equal(await a.locator('#codexbody dt').count() >= 2, true); await a.keyboard.press('KeyJ'); await closed(a);
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    const frozen = await ev(a, () => AN.game.t); await a.waitForTimeout(400); assert.equal(await ev(a, () => AN.game.t), frozen);
    await a.keyboard.press('Escape'); await screen(a, 'play');

    await skipTo(a, 'brief'); await a.click('#next'); await phase(a, 'praxis');
    const lane = await ev(a, () => { const P = AN.game.P; P.t = P.notes[0].t - 0.05; P.win = 30; P.notes.forEach((n, i) => { if (i) n.t += 100; }); return P.notes[0].lane; });
    await a.keyboard.press(lane ? 'ArrowRight' : 'ArrowLeft'); await wait(a, () => ['good', 'perfect'].includes(AN.game.P.notes[0].res));
    await a.click('#pause'); await a.click('#skip'); await phase(a, 'dialog');
    const ok = await ev(a, () => AN.game.D.ok); await a.keyboard.press('Digit' + (ok + 1)); await a.waitForSelector('#qopts .ok');
    await a.click('#qnext'); await wait(a, () => AN.game.D.k === 1 && !AN.game.D.shown);
    await a.locator('#qopts button').nth(await ev(a, () => (AN.game.D.ok + 1) % 3)).click(); await a.waitForSelector('#qopts .bad');
    await skipTo(a, 'outro'); await a.click('#next'); await phase(a, 'done');
    await a.click('#dnext'); await wait(a, () => AN.screen === 'play' && AN.game?.id === 1);
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close');
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /1\/61 chapters/); assert.match(await a.textContent('#play'), /Continue.*Ant Vlor/s);
    // chapter select and the choice of tendency
    await a.click('#chapters'); assert.equal(await a.locator('#chlist button').count(), 61);
    await a.click('#chlist [data-ch="33"]'); await wait(a, () => AN.screen === 'play' && AN.game?.id === 33);
    await skipTo(a, 'brief'); await a.click('#next'); await phase(a, 'choose'); await a.click('#pick-rhetor'); await phase(a, 'dialog');
    assert.equal(await a.locator('#pbtns button').count(), 2);
    await a.click('#pw0'); await wait(a, () => AN.game.D.struck > 0);
    await goto(a, 34); assert.equal(await ev(a, () => AN.game.f), 1);
    await a.context().close();
    console.log('desktop: audio, settings, remap, codex, movement, powers, study, click-to-walk, journal, pause, praxis, dialog, save, leaderboard, chapter select, tendency OK');
  }

  if (want('voice')) {
    const a = await open(desk, { offline: true }), got = [];
    a.on('request', r => { const m = /\/voice\/(\w+)\.bin/.exec(r.url()); if (m) got.push(m[1]); });
    await start(a);
    await wait(a, () => AN.voice.speaker && AN.voice.progress > 0.05);
    assert.deepEqual(got.sort(), ['c0', 'common'], 'only this chapter is fetched');
    await a.waitForSelector('#card .seg.lit'); assert.ok(await a.isHidden('#subs'), 'the page itself is the caption');
    await wait(a, () => AN.sound.under.gain.value < 0.7);
    await a.keyboard.press('Enter'); await phase(a, 'study');
    await a.waitForSelector('#subs:not([hidden])'); assert.ok((await a.textContent('#subtext')).length > 5);
    await a.keyboard.press('KeyV'); await wait(a, () => !AN.voice.busy); await a.waitForSelector('#subs', { state: 'hidden' });
    await a.click('#b-voice'); await wait(a, () => AN.voice.speaker);
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    const at = await ev(a, () => AN.voice.progress); await a.waitForTimeout(500); assert.equal(await ev(a, () => AN.voice.progress), at);
    await a.click('#settings2'); await a.fill('#o-voice', '0.5'); await a.click('#o-subs'); await a.click('#dlg-settings [data-close]');
    await a.click('#resume'); await wait(a, p => AN.voice.progress > p + 0.05, at); assert.ok(await a.isHidden('#subs'));
    await wait(a, () => Math.abs(AN.sound.voiceBus.gain.value - 0.5) < 0.02);
    await ev(a, () => { AN.prefs.subs = true; });
    const i = await approach(a); await a.waitForSelector('#prompt:not([hidden])'); await a.keyboard.press('KeyE');
    await wait(a, i => AN.voice.cur?.key === 'c0.s' + i && AN.voice.speaker, i); await a.waitForSelector('#rtext .seg.lit');
    await wait(a, () => AN.view.marks.src[AN.game.reading.s.i].a?.talk === 1 || AN.voice.speaker === 'narrator');
    await a.click('#rnext'); await a.waitForSelector('#subs:not([hidden])');
    await skipTo(a, 'dialog'); await wait(a, () => AN.voice.cur?.key === 'c0.q0' && AN.voice.speaker === 'jesry');
    assert.ok(await ev(a, () => AN.game.D.hold > 0 && AN.game.D.t < 0.5), 'the clock waits for the question');
    await wait(a, () => AN.view.loctor?.mouth > 0.1);
    await a.keyboard.press('Digit' + (await ev(a, () => AN.game.D.ok) + 1)); await wait(a, () => AN.voice.cur?.key === 'c0.a0');
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title'); assert.equal(await ev(a, () => AN.voice.busy), false);
    // voices off: nothing is fetched and play is unchanged
    await a.click('#settings'); await a.fill('#o-voice', '0'); await a.click('#dlg-settings [data-close]'); got.length = 0;
    await goto(a, 5); await a.waitForTimeout(400); assert.deepEqual(got, []); assert.ok(await a.isHidden('#b-voice'));
    await a.context().close();
    // a missing pack never blocks play
    const m = await open(phone, { offline: true }); await m.route(/\/voice\//, r => r.abort());
    await start(m, '#play', 'tap'); await m.tap('#next'); await phase(m, 'study'); await wait(m, () => !AN.voice.busy);
    await m.context().close();
    const n = await open(phone, { offline: true });
    await start(n, '#play', 'tap'); await wait(n, () => AN.voice.speaker); await n.tap('#next'); await n.waitForSelector('#subs:not([hidden])');
    const box = await n.locator('#subs > div').boundingBox(); assert.ok(box.x >= 0 && box.x + box.width <= 390 && box.y > 0);
    await n.tap('#b-voice'); await wait(n, () => !AN.voice.busy);
    await n.context().close();
    console.log('voice: per-chapter loading, captions, ducking, stop and replay, pause, volume, lip sync, dialog hold, missing packs, touch OK');
  }

  if (want('resume')) {
    const a = await open(); await start(a); await a.keyboard.press('Enter'); await phase(a, 'study');
    const i = await approach(a); await a.waitForSelector('#prompt:not([hidden])'); await a.keyboard.press('KeyE'); await a.waitForSelector('#reader:not([hidden])');
    const before = await ev(a, () => ({ score: AN.game.score, x: AN.game.p.x, z: AN.game.p.z }));
    const back = async () => { await a.waitForTimeout(600); await a.reload(); await screen(a, 'title'); await a.waitForFunction(() => window.AN); await wait(a, () => AN.progress.data.c.length > 0); };
    await back(); assert.match(await a.textContent('#play'), /Continue.*1 of \d studied/s);
    await start(a); await phase(a, 'study');
    const after = await ev(a, i => ({ score: AN.game.score, x: AN.game.p.x, z: AN.game.p.z, read: AN.game.src[i].read }), i);
    assert.ok(after.read && after.score === before.score && Math.hypot(after.x - before.x, after.z - before.z) < 1);
    await skipTo(a, 'praxis'); await a.click('#pause'); assert.match(await a.textContent('#pausenote'), /saved automatically/); await a.click('#quit'); await screen(a, 'title');
    await start(a); await phase(a, 'brief');
    await skipTo(a, 'dialog'); await a.keyboard.press('Digit' + (await ev(a, () => AN.game.D.ok) + 1)); await a.waitForSelector('#qopts .ok');
    await back(); await a.click('#chapters'); assert.match(await a.textContent('#chlist [data-ch="0"]'), /In progress/); await a.click('#chlist [data-ch="0"]');
    await phase(a, 'dialog'); assert.deepEqual(await ev(a, () => [AN.game.D.k, AN.game.D.right]), [1, 1]); await wait(a, () => AN.view.loctor);
    await a.click('#pause'); await a.click('#restart'); await wait(a, () => AN.screen === 'play' && AN.game?.ph === 'intro');
    assert.equal(await ev(a, () => AN.progress.data.c.length), 0);
    await skipTo(a, 'done'); assert.equal(await ev(a, () => AN.progress.data.c.length), 0);
    await a.context().close();
    console.log('resume: autosave mid-chapter, reload, chapter list, restart OK');
  }

  if (want('boards')) {
    const a = await open({ viewport: { width: 1100, height: 700 } }, { offline: true });
    const at = async (x, y) => { const b = await a.locator('canvas.pc').boundingBox(); return [b.x + x * b.width, b.y + y * b.height]; };
    const praxis = async id => { await goto(a, id); await skipTo(a, 'praxis'); };
    await praxis(3); await a.locator('.bins button').nth(await ev(a, () => AN.game.P.items[0][1])).click(); await wait(a, () => AN.game.P.right === 1);
    await praxis(10); await ev(a, () => { AN.game.P.grace = 0; }); await wait(a, () => AN.game.P.t > 1.2);
    for (let i = 0; i < 6; i++) { await a.mouse.move(...await at(...await ev(a, () => [AN.game.P.tx, AN.game.P.ty]))); await a.waitForTimeout(80); } await wait(a, () => AN.game.P.acc > 0);
    await praxis(24); await wait(a, () => AN.game.P.spark); await ev(a, () => { AN.game.P.life = 30; }); await a.mouse.click(...await at(...await ev(a, () => [AN.game.P.spark.x, AN.game.P.spark.y]))); await wait(a, () => AN.game.P.hits === 1);
    await praxis(11); { const a0 = await ev(a, () => AN.game.P.rings[2].a); await a.mouse.move(...await at(0.5 + 280 / 640, 0.5)); await a.mouse.down(); await a.mouse.move(...await at(0.5 + 0.4, 0.65), { steps: 6 }); await a.mouse.up(); assert.notEqual(await ev(a, () => AN.game.P.rings[2].a), a0); }
    await praxis(12); for (const c of await ev(a, () => AN.game.P.solve().map(p => AN.hud.board.cpos(p).map(v => v / 640)))) await a.mouse.click(...await at(...c)); await wait(a, () => AN.game.P.gap > 0 || AN.game.P.k > 0);
    await praxis(14); await wait(a, () => AN.game.P.st === 'recite'); await a.locator('.mem button').nth(await ev(a, () => AN.game.P.seq[0])).click(); await wait(a, () => AN.game.P.i === 1);
    await praxis(17); await a.mouse.click(...await at(...await ev(a, () => { const R = AN.game.P.goal(); return [0.1 + R.ecc, 0.9 - R.inc / 120 * 0.8]; }))); await wait(a, () => AN.game.P.gap > 0 || AN.game.P.k > 0);
    await praxis(30); for (const i of [0, 1]) await a.mouse.click(...await at(...await ev(a, i => AN.hud.board.gpos(i).map(v => v / 640), i))); await wait(a, () => AN.game.P.edges.length === 1);
    await praxis(38); { const pts = await ev(a, () => { const P = AN.game.P; return P.sol.slice(0, 4).map(c => [0.1 + (c % P.size + 0.5) / P.size * 0.8, 0.1 + (((c / P.size) | 0) + 0.5) / P.size * 0.8]); });
      await a.mouse.move(...await at(...pts[0])); await a.mouse.down(); for (const p of pts.slice(1)) await a.mouse.move(...await at(...p), { steps: 5 }); await a.mouse.up(); await wait(a, () => AN.game.P.path.length === 4); }
    await praxis(23); await wait(a, () => AN.game.P.st === 'wind'); const side = await ev(a, () => { AN.game.P.win = 5; return AN.game.P.side; }); await a.keyboard.press(side < 0 ? 'ArrowLeft' : 'ArrowRight'); await wait(a, () => AN.game.P.pts > 0);
    await praxis(15); await a.keyboard.down('ShiftLeft'); await wait(a, () => AN.game.P.sneaking); await a.keyboard.up('ShiftLeft');
    await a.context().close();
    console.log('boards: judge, track, pin, align, cake, memory, orbit, graph, teglon, vlor, stealth OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#chapters'); await m.waitForSelector('#dlg-chapters[open]');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.getElementById('chlist').scrollTop > 50);
    await m.tap('#dlg-chapters [data-close]');
    await m.tap('#codex'); await m.tap('[data-tab=dict]'); await m.tap('#codexbody input'); await m.keyboard.type('vlor'); await wait(m, () => /martial/.test(document.querySelector('#codexbody dl').textContent)); await m.tap('#dlg-codex [data-close]');
    await start(m, '#play', 'tap');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    assert.ok(await m.isHidden('#touch'));
    await m.tap('#next'); await phase(m, 'study'); await m.waitForSelector('#touch:not([hidden])');
    await ev(m, () => { AN.game.rival.wait = 1e9; AN.game.ins = 3; });
    const dash = await mid('[data-act=dash]', 1), yaw = await ev(m, () => AN.view.yaw);
    await touch('touchStart', [90, 700]); await touch('touchMove', [90, 680]); await touch('touchMove', [90, 660]);
    await wait(m, () => AN.game.p.speed > 2);
    await touch('touchStart', [90, 660], dash); await wait(m, () => AN.game.p.dashCd > 0 && AN.input.touch.y > 0.3);
    await touch('touchEnd');
    await wait(m, () => AN.input.touch.y === 0);
    // move and look together
    await touch('touchStart', [90, 700]); await touch('touchMove', [90, 720]); await touch('touchStart', [90, 720], [300, 450, 2]);
    for (let i = 1; i <= 5; i++) await touch('touchMove', [90, 720], [300 - i * 12, 450, 2]);
    await wait(m, y => Math.abs(AN.view.yaw - y) > 0.15 && AN.input.touch.y < 0, yaw); await touch('touchEnd');
    await touch('touchStart', [90, 700]); await touch('touchMove', [120, 660]); await touch('touchCancel');
    await wait(m, () => AN.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    await m.tap('#pw0'); await wait(m, () => AN.game.focus > 0);
    await approach(m); await m.waitForSelector('#t-act.ready'); await m.tap('#t-act'); await m.waitForSelector('#reader:not([hidden])');
    await m.tap('#rnext'); await m.waitForSelector('#reader', { state: 'hidden' });
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => AN.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => AN.hud.w === 844); await m.waitForTimeout(300);
    for (const id of ['#t-act', '[data-act=dash]', '#pw0', '#pause', '#b-journal']) { const [x, y] = await mid(id); assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`); }
    await skipTo(m, 'brief'); await m.tap('#next'); await phase(m, 'praxis');
    const lane = await ev(m, () => { const P = AN.game.P; P.t = P.notes[0].t - 0.05; P.win = 30; P.notes.forEach((n, i) => { if (i) n.t += 100; }); return P.notes[0].lane; });
    const b = await m.locator('canvas.pc').boundingBox(); await m.touchscreen.tap(b.x + b.width * (lane ? 0.75 : 0.25), b.y + b.height / 2);
    await wait(m, () => ['good', 'perfect'].includes(AN.game.P.notes[0].res));
    await skipTo(m, 'dialog'); await m.locator('#qopts button').nth(await ev(m, () => AN.game.D.ok)).tap(); await m.waitForSelector('#qopts .ok'); await m.tap('#qnext');
    await skipTo(m, 'done'); await m.waitForTimeout(500); assert.ok(await m.isHidden('#touch'));
    await m.tap('#dquit'); await screen(m, 'title');
    await m.context().close();
    console.log('touch: scrolling, text entry, move+dash, move+look, cancel, powers, study, settings, landscape, rhythm, dialog, offline OK');
  }

  if (want('layout')) {
    // Every kind of screen: words keep to the edges and every control can be reached.
    const sizes = [['desktop', 1280, 720], ['phone', 390, 844, 1], ['small phone', 360, 640, 1], ['phone sideways', 844, 390, 1], ['tablet', 820, 1180, 1], ['tablet sideways', 1180, 820, 1]];
    const faults = [];
    for (const touch of [0, 1]) {
      const mine = sizes.filter(s => !!s[3] === !!touch);
      const a = await open({ viewport: { width: mine[0][1], height: mine[0][2] }, ...(touch ? { hasTouch: true, isMobile: true } : {}) }, { offline: true });
      await ev(a, () => { AN.view.noDraw = true; AN.prefs.voice = 0; const s = document.createElement('style'); s.textContent = '#hud *{animation:none!important;transition:none!important}'; document.head.append(s); });
      const settle = () => ev(a, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
      const check = async what => {
        for (const [name, width, height] of mine) {
          await a.setViewportSize({ width, height }); await wait(a, w => AN.hud.w === w, width); await settle();
          const r = await ev(a, inspectLayout);
          for (const [k, v] of Object.entries(r)) if (v.length) faults.push(`${what} on ${name}, ${k}: ${v.join('; ')}`);
        }
      };
      const speak = on => ev(a, on => { const V = AN.voice; if (on) { V.cur = { key: 'test', buf: { duration: 99 }, t0: 0 }; AN.hud.speak({ key: 'test', i: 0, n: 1, who: 'orolo', text: 'Tell me, what do you suppose we would see if we looked a little more carefully at the sky tonight?' }); } else { V.cur = null; AN.hud.speak(null); } }, on);
      await goto(a, 1); await check('opening card');
      await skipTo(a, 'study'); await ev(a, () => { AN.game.rival.wait = 1e9; }); await check('banner');
      await ev(a, () => { AN.hud.bT = 0; AN.hud.feed('Lio reached a source'); AN.hud.hint('Follow the golden light.', 60); }); await check('hint');
      assert.ok((await a.textContent('#aim')).length > 3, 'the target ahead is named at the edge');
      await speak(true); await ev(a, () => { AN.hud.hint('Left thumb moves, right thumb looks. Push far to sprint. Follow the golden light.', 60); }); await check('hint beside subtitles');
      assert.ok(await ev(a, () => AN.hud.hT > 0), 'a hint need not wait for a voice to finish');
      await ev(a, () => AN.hud.toast('Lore discovered', 'The Dictionary', '')); await check('subtitles'); await speak(false);
      await approach(a); await wait(a, () => AN.game.near); await check('prompt');
      await ev(a, () => AN.game.study1(AN.game.near)); await check('reader');
      await skipTo(a, 'brief'); await check('briefing');
      await skipTo(a, 'praxis'); await check('course');
      await skipTo(a, 'dialog'); await speak(true); await check('question'); await speak(false);
      await ev(a, () => AN.game.answer((AN.game.D.ok + 1) % 3)); await check('answer');
      await skipTo(a, 'done'); await check('result');
      await goto(a, 33); await skipTo(a, 'choose'); await check('choice');
      await ev(a, () => AN.game.choose(2)); await phase(a, 'dialog'); await check('question with powers');
      await goto(a, 34); await skipTo(a, 'study'); await check('two powers');
      for (const id of [0, 5, 14, 17, 38, 23, 15]) { await goto(a, id); await skipTo(a, 'praxis'); await check('praxis of chapter ' + (id + 1)); }
      await ev(a, () => { AN.arena(1, false); }); await wait(a, () => AN.screen === 'play' && AN.game?.mode === 'arena');
      const until = ph => ev(a, ph => { const g = AN.game; for (let i = 0; i < 60 * 300 && g.v.ph !== ph; i++) g.update(1 / 60, g.auto(1 / 60)); }, ph);
      await until(1); await phase(a, 'study'); await check('arena');
      await ev(a, () => { const g = AN.game; for (let i = 0; i < 3000 && !g.reading; i++) g.update(1 / 60, g.auto(1 / 60)); g.reading.c.text = (g.reading.c.text + ' ').repeat(4); }); await check('arena reading');
      await until(2); await phase(a, 'ask'); await check('arena question');
      await until(4); await phase(a, 'result'); await check('arena result');
      await a.context().close();
    }
    assert.deepEqual(faults, []);
    console.log('layout: words at the edges and controls in reach on desktop, phones and tablets OK');
  }

  if (want('live')) {
    const small = { viewport: { width: 800, height: 450 } };
    const p1 = await open(small), p2 = await open(small);
    await start(p1); await wait(p1, () => AN.link.status === 'live'); await start(p2);
    for (const p of [p1, p2]) { await p.waitForSelector('#net:text("Live · 2 travellers")'); await p.click('#next'); await phase(p, 'study'); }
    await wait(p1, () => [...AN.view.peers.values()].some(e => e.a));
    const z0 = await ev(p1, () => AN.link.here[0].z);
    await p2.keyboard.down('KeyW'); await wait(p1, z => AN.link.here[0].z < z - 1, z0); await p2.keyboard.up('KeyW');
    const i = await approach(p2); await p2.waitForSelector('#prompt:not([hidden])'); await p2.keyboard.press('KeyE');
    await wait(p1, i => AN.game.src[i].peer && AN.link.tally[0] >= 1, i);
    await p1.keyboard.press('KeyG'); await p1.keyboard.press('Digit4'); await p2.waitForSelector('#feed:has-text("Upsight!")', { state: 'attached' });
    for (const p of [p1, p2]) { await p.click('#pause'); await p.click('#quit'); await screen(p, 'title'); }

    await p1.click('#arena'); await p1.click('#side-rhetor'); await wait(p1, () => AN.game?.net && AN.game.me);
    await p2.click('#arena'); await p2.click('#side-incanter'); await wait(p2, () => AN.game?.net && AN.game.me);
    for (const p of [p1, p2]) await p.waitForSelector('#net:text("Live · 2 players")');
    assert.equal(await ev(p1, () => AN.game.f), 1); assert.equal(await ev(p2, () => AN.game.f), 2);
    await wait(p1, () => AN.game.v.ph === 1, null, 150000);
    const c = await ev(p1, () => { const g = AN.game, i = g.v.cards.findIndex((c, i) => g.open(i)), s = g.station(i); g.p.x = s.x + 1; g.p.z = s.z; return i; });
    await wait(p1, c => AN.game.near === c, c); await p1.waitForTimeout(300); await p1.keyboard.press('KeyE');
    await wait(p2, c => AN.game.v.players.find(p => !p.bot && p.f === 1).read >> c & 1, c);
    await wait(p1, () => AN.game.me.score > 0);
    await p2.keyboard.press('KeyQ'); await wait(p1, () => AN.game.v.players.find(p => !p.bot && p.f === 2).fore > 0);
    await wait(p1, () => AN.game.v.ph === 2, null, 70000);
    await p1.locator('#qopts button').nth(await ev(p1, () => AN.game.question().ok)).click();
    await wait(p2, () => AN.game.v.players.find(p => !p.bot && p.f === 1).right === 1);
    await p2.keyboard.press('Escape'); await screen(p2, 'paused');
    await wait(p1, () => AN.game.v.players.filter(p => !p.bot).length === 1);
    await p2.click('#resume'); await p1.waitForSelector('#net:text("Live · 2 players")');
    await p1.context().close(); await p2.context().close();
    console.log('live: shared road, movement, contested claims, tally, signals, refereed arena, powers, answers, rejoin OK');
  }

  if (want('misc')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await q.click('#arena'); await q.click('#offline'); await q.click('#side-any'); await wait(q, () => AN.screen === 'play' && AN.game?.mode === 'arena');
    assert.equal(await q.textContent('#net'), 'Solo');
    await ev(q, () => { const g = AN.game; for (let i = 0; i < 60 * 300 && g.v.ph !== 4; i++) g.update(1 / 60, g.auto(1 / 60)); });
    await phase(q, 'result'); assert.equal(await ev(q, () => AN.progress.data.ar), 1);
    await q.click('#pause'); await q.click('#settings2'); await q.selectOption('#o-quality', 'low');
    await wait(q, () => AN.view.R.level === 'low' && AN.view.me && !document.body.dataset.loading);
    await q.click('#dlg-settings [data-close]'); await q.click('#resume'); await q.waitForTimeout(800);
    await q.context().close();
    console.log('text entry, offline arena round and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => { const A = window.__TRAILER__, s0 = await A.setup({ ch: 40, f: 2, seed: 4, until: 'praxis', hud: true }); A.skip(3); A.step(1 / 60); return { dt: A.state().t - s0.t, s: A.state(), cues: A.cues().map(c => c.name) }; });
    const one = await shoot(), two = await shoot();
    assert.ok(Math.abs(one.dt - 3) < 0.05); assert.deepEqual(one, two); assert.deepEqual(net, []);
    console.log('capture: deterministic and offline OK');
  }
  if (want('render')) {
    // Every detailed tier compiles its shaders and draws a lit, dressed frame.
    for (const [q, places] of [['low', [['cloister', 'day']]], ['medium', [['library', 'day']]], ['high', [['library', 'day'], ['foundry', 'day'], ['meadow', 'dusk'], ['cellar', 'dark'], ['orbit', 'space']]]]) {
      await probeRender(browser, url, q, places, errors);
    }
    console.log('render: relief, dressing and post-processing on low, medium and high OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
