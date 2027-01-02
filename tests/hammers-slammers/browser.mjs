// Real keyboard, mouse and multi-touch input, saved progress, contracts, voices, two live
// profiles, the leaderboard, offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.HAMMERS_URL ?? 'http://localhost:8766/games/hammers-slammers/';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

// Most flows step through dialogue by hand with voices off; the voice flow covers the defaults.
async function open(opts = desk, { offline = false, query = '?debug=1&q=min&voice=0', prefs = { auto: false, mouseLook: false } } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  if (prefs) await ctx.addInitScript(pr => { if (!localStorage.getItem('hammers-slammers.prefs-v1')) localStorage.setItem('hammers-slammers.prefs-v1', JSON.stringify(pr)); }, prefs);
  p.setDefaultTimeout(90000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource|WebSocket|GPU stall|GL Driver|Automatic fallback|AudioContext/.test(m.text())) errors.push(m.text().slice(0, 500)); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) await screen(p, /ch=|op=/.test(query) ? 'play' : 'title');
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const mode = (p, m) => wait(p, m => HS.screen === 'play' && HS.camp?.mode === m && document.body.dataset.mode === m, m);
const seek = async (p, m) => { await ev(p, m => HS.seek(m), m); await mode(p, m); };
const chapter = async (p, id) => { await ev(p, id => { HS.startChapter(HS.CHAPTERS.findIndex(c => c.id === id)); }, id); await wait(p, id => HS.screen === 'play' && HS.camp?.ch.id === id, id); };
const pos = p => ev(p, () => [HS.sim.player.x, HS.sim.player.z]);
const moved = (p, [x, z], d = 3) => wait(p, ([x, z, d]) => Math.hypot(HS.sim.player.x - x, HS.sim.player.z - z) > d, [x, z, d]);
const hold = async (p, k, fn, arg) => { await p.keyboard.down(k); await wait(p, fn, arg); await p.keyboard.up(k); };
const god = p => ev(p, () => { HS.sim.god = true; });
// Stand a harmless enemy in front of the player.
const dummy = p => ev(p, () => {
  const S = HS.sim, P = S.player, x = P.x - Math.sin(P.yaw) * 90, z = P.z - Math.cos(P.yaw) * 90;
  const u = S.spawn('t11', 1, x, z, P.yaw); u.guns = []; u.hp = u.maxHp = 5000; u.noSurrender = true; u.group = S.phase; u.ai.mode = 'idle'; u.optional = true;
  S.world.los = () => true; window.__dummy = u; HS.view.cam.yaw = P.yaw; HS.view.cam.pitch = -0.06;
});
const want = k => !only || only.split(',').includes(k);

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!HS.sound.ctx), false, 'no audio before a gesture');
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close');
    await a.click('#codex'); await a.click('#tabs button:nth-child(2)'); assert.ok(await a.locator('#codexbody h3').count() > 2);
    await a.click('#tabs button:last-child'); assert.match(await a.textContent('#codexbody'), /Fish Audio/); await a.click('#dlg-codex [data-close]');
    await a.click('#settings');
    await a.fill('#o-shake', '0');
    await a.click('#k-sweep'); await a.keyboard.press('KeyH'); assert.equal(await a.textContent('#k-sweep'), 'H');
    await a.selectOption('#o-quality', 'low'); assert.equal(await ev(a, () => HS.R.level), 'min'); // ?q= pins it
    await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    await a.click('#chapters'); assert.equal(await a.locator('#chlist button').count(), 44); await a.click('#dlg-ch [data-close]');

    await a.click('#play'); await mode(a, 'talk');
    assert.equal(await ev(a, () => HS.view.shakeK), 0);
    await wait(a, () => HS.sound.ctx?.state === 'running' && Object.keys(HS.sound.bank).length > 20);
    assert.match(await a.textContent('#cardt'), /Auxiliary/);
    await a.keyboard.press('Space'); await wait(a, () => HS.camp.li === 1);
    await a.click('#nextb'); await wait(a, () => HS.camp.li === 2);
    await a.click('#skipb'); await mode(a, 'fight');
    assert.match(await a.textContent('#goal'), /firebase/);
    await god(a);
    const at = await pos(a); await a.keyboard.down('KeyW'); await moved(a, at); await a.keyboard.up('KeyW');
    const y0 = await ev(a, () => HS.sim.player.yaw); await hold(a, 'KeyA', y => Math.abs(HS.sim.player.yaw - y) > 0.15, y0);
    const c0 = await ev(a, () => HS.view.cam.yaw); await hold(a, 'ArrowLeft', y => Math.abs(HS.view.cam.yaw - y) > 0.15, c0);

    // mouse fire at a target under the cursor
    await ev(a, () => { HS.camp.skipFight(); HS.pump(); HS.camp.skipped = false; });
    await dummy(a); await a.waitForTimeout(800);
    const aimAt = () => ev(a, () => { const u = window.__dummy; return HS.view.project(u.x, HS.sim.center(u), u.z, {}); });
    let t = await aimAt(); await a.mouse.move(t.x, t.y); await wait(a, () => HS.aim.target === window.__dummy).catch(async () => { t = await aimAt(); await a.mouse.move(t.x, t.y); });
    await a.mouse.down(); await wait(a, () => HS.sim.stats.shots > 0); await a.mouse.up();
    await wait(a, () => window.__dummy.hp < 5000);
    await a.mouse.down({ button: 'right' }); await wait(a, () => HS.sim.player.alt.heat > 0); await a.mouse.up({ button: 'right' });
    await a.keyboard.press('Space'); await wait(a, () => HS.sim.player.jinkCd > 0);
    await a.keyboard.press('KeyH'); await wait(a, () => HS.sim.player.sweepCd > 0);
    await ev(a, () => { HS.sim.player.artyCd = 0; }); await a.keyboard.press('KeyE'); await wait(a, () => HS.sim.player.artyCd > 0);
    await a.keyboard.press('Tab'); await wait(a, () => HS.aim.target && !document.getElementById('tgt').hidden);
    await hold(a, 'ShiftLeft', () => HS.view.cam.aimZoom > 0.5);

    // pause, restart, defeat, retry
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    const clock = await ev(a, () => HS.sim.time); await a.waitForTimeout(500); assert.equal(await ev(a, () => HS.sim.time), clock);
    await a.click('#restart'); await mode(a, 'fight'); assert.equal(await ev(a, () => HS.camp.deaths), 1);
    await ev(a, () => { HS.sim.kill(HS.sim.player, null); HS.advance(3); }); await screen(a, 'result');
    assert.match(await a.textContent('#rest'), /Vehicle lost/);
    await a.click('#resgo'); await mode(a, 'fight'); assert.ok(await ev(a, () => HS.sim.player.alive && HS.sim.phase === 1));
    await ev(a, () => { HS.camp.skipped = false; HS.win(); }); await screen(a, 'result');
    assert.equal(await a.textContent('#resk'), 'Mission complete');
    assert.ok(await ev(a, () => HS.save.d0 === 1 && HS.save.ch === 1 && HS.save.best > 0));
    await a.click('#resq'); await screen(a, 'title');
    await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close');
    await a.reload(); await screen(a, 'title');
    assert.equal(await a.textContent('#playt'), 'Continue'); assert.match(await a.textContent('#chaps'), /^1 of 44/);
    assert.equal(await ev(a, () => HS.prefs.keys.sweep[0]), 'KeyH');
    await a.context().close();
    console.log('desktop: audio, manual, settings, remap, dialogue, driving, mouse fire, abilities, pause, defeat, retry, leaderboard, persistence OK');
  }
  if (want('resume')) {
    const r = await open(desk, { offline: true });
    const again = async () => { await r.reload(); await screen(r, 'title'); assert.equal(await r.textContent('#playt'), 'Continue'); await r.click('#play'); await screen(r, 'play'); };
    await r.click('#chapters'); await r.click('#chlist [data-ch="30"]'); await mode(r, 'talk');
    await r.click('#nextb'); await wait(r, () => HS.camp.li === 1);
    const said = await r.textContent('#line');
    await again(); await mode(r, 'talk'); assert.equal(await r.textContent('#line'), said, 'resumes on the same line');
    await seek(r, 'choice'); await wait(r, () => HS.camp.t > HS.T.choiceGuardSec); await r.click('#opts button:nth-child(2)'); await wait(r, () => HS.camp.mode !== 'choice');
    await seek(r, 'fight'); const step = await ev(r, () => HS.camp.step);
    await ev(r, () => { HS.sim.stats.score += 700; });
    await r.keyboard.press('Escape'); await r.click('#quit'); await screen(r, 'title');
    await again(); await mode(r, 'fight');
    assert.deepEqual(await ev(r, () => [HS.camp.step, !!HS.camp.flags.talk, HS.sim.stats.score >= 700]), [step, true, true], 'resumes at the same objective with the choice and score');
    await r.context().close();
    console.log('resume: same line, choice, objective and score after reload, offline OK');
  }
  if (want('contract')) {
    const c = await open(desk, { offline: true });
    await c.click('#contracts'); assert.equal(await c.locator('.offers button').count(), 3);
    await c.click('.offers button'); await c.click('#congo'); await wait(c, () => HS.screen === 'play' && HS.mode === 'contract');
    await ev(c, () => { HS.sim.kill(HS.sim.player, null); }); await screen(c, 'result');
    await c.click('#resgo'); await wait(c, () => HS.screen === 'play' && HS.sim.player.alive);
    await ev(c, () => HS.win()); await screen(c, 'result');
    const bank = await ev(c, () => HS.save.cbank); assert.ok(bank >= 300);
    await c.click('#resgo'); await c.waitForSelector('#dlg-con[open]');
    await c.click('.refits button:not([disabled])'); assert.ok(await ev(c, b => HS.save.cup > 0 && HS.save.cbank < b, bank));
    await c.reload(); await screen(c, 'title'); assert.ok(await ev(c, () => HS.save.cup > 0));
    await c.context().close();
    console.log('contract: offer, defeat, retry, victory, pay, refit, persistence OK');
  }
  if (want('voice')) {
    const v = await open(desk, { offline: true, query: '?debug=1&q=min', prefs: null });
    const packs = []; v.on('request', r => { const m = /assets\/voice\/(\w+)/.exec(r.url()); if (m) packs.push(m[1]); });
    const speaking = () => wait(v, () => HS.voice.cur?.st === 'play' && HS.voice.pos > 0.3);
    await v.click('#play'); await mode(v, 'talk'); await speaking();
    assert.deepEqual([...new Set(packs)].sort(), ['auxiliaries', 'barks'], 'only the chapter being played is fetched');
    assert.match(await v.textContent('#line'), /^Humankind/);
    await wait(v, () => HS.sound.duckK === 2);
    await v.keyboard.press('Escape'); await screen(v, 'paused');
    const held = await ev(v, () => HS.voice.pos); await v.waitForTimeout(400);
    assert.equal(await ev(v, () => HS.voice.pos), held);
    await v.click('#resume'); await wait(v, h => HS.voice.cur?.st === 'play' && HS.voice.pos > h, held);
    // jump near the end of the clip and let it move on by itself
    await ev(v, () => { const c = HS.voice.cur; HS.voice.cut(c); c.pos = c.buf.duration - 0.3; HS.voice.start(c); });
    await wait(v, () => HS.camp.li === 1); await speaking();
    await v.click('#autob'); assert.equal(await ev(v, () => HS.prefs.auto), false);
    await v.click('#skipb'); await mode(v, 'fight');
    await wait(v, () => HS.camp.say && HS.voice.cur?.st === 'play'); assert.ok(await v.isVisible('#sub'));
    await v.keyboard.press('Escape'); await v.click('#settings2');
    await v.fill('#o-voice', '0.5'); await wait(v, () => Math.abs(HS.sound.voice.gain.value - 0.75) < 0.03);
    await v.click('#o-subtitles'); await v.click('#dlg-set [data-close]'); await v.click('#resume');
    await ev(v, () => HS.hud.sub(HS.camp.say || { n: 'x', x: 'y' })); assert.ok(await v.isHidden('#sub'));
    await v.context().close();
    // a missing pack falls back to text
    const f = await open(desk, { offline: true, query: '?debug=1&q=min', prefs: null });
    await f.route(/assets\/voice\//, r => r.fulfill({ status: 404, body: '' }));
    await f.click('#play'); await mode(f, 'talk');
    await wait(f, () => HS.voice.state === 'failed' && HS.voice.cur?.st === 'none');
    await ev(f, () => HS.advance(20)); assert.ok(await ev(f, () => HS.camp.li > 0 || HS.camp.step > 0));
    await f.context().close();
    console.log('voice: per-chapter loading, ducking, pause, auto advance, radio, volume, subtitles, fallback OK');
  }
  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#chapters'); await m.waitForSelector('#dlg-ch[open]'); await m.waitForTimeout(300);
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.getElementById('chlist').scrollTop > 50);
    await m.tap('#dlg-ch [data-close]');
    await m.tap('#play'); await mode(m, 'talk');
    await m.tap('#line'); await wait(m, () => HS.camp.li === 1);
    await m.tap('#skipb'); await mode(m, 'fight'); await god(m);
    await m.waitForSelector('#touch:not([hidden])');
    assert.equal(await m.textContent('#netlabel'), 'Offline');
    // drive, fire and look at once
    const at = await pos(m), fire = await mid('#t-fire', 1), yaw = await ev(m, () => HS.view.cam.yaw);
    await touch('touchStart', [90, 740]); await touch('touchMove', [90, 710]); await touch('touchMove', [90, 680]);
    await touch('touchStart', [90, 680], fire);
    await wait(m, () => HS.input.stick[1] > 0.8 && HS.input.held('fire') && HS.sim.stats.shots > 0);
    await touch('touchStart', [90, 680], fire, [300, 400, 2]); await touch('touchMove', [90, 680], fire, [270, 400, 2]); await touch('touchMove', [90, 680], fire, [240, 400, 2]);
    await wait(m, y => HS.view.cam.yaw > y + 0.1, yaw);
    await moved(m, at); await touch('touchEnd');
    await wait(m, () => HS.input.stick[1] === 0 && !HS.input.held('fire'));
    await touch('touchStart', [90, 740]); await touch('touchMove', [130, 700]); await touch('touchCancel');
    await wait(m, () => HS.input.stick[0] === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    // the gunner finds a target by itself
    await ev(m, () => { HS.camp.skipFight(); HS.pump(); HS.input.lookAt = -1e9; HS.aim.free = 0; }); await dummy(m);
    await wait(m, () => !!HS.aim.target);
    await m.tap('#t-jink'); await wait(m, () => HS.sim.player.jinkCd > 0);
    await m.tap('#t-sweep'); await wait(m, () => HS.sim.player.sweepCd > 0);
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => HS.R.cw === 844);
    for (const id of ['#t-fire', '#t-alt', '#t-jink', '#t-sweep', '#pausebtn']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.tap('#pausebtn'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => HS.prefs.invert), true);
    await m.tap('#dlg-set [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await ev(m, () => HS.win()); await screen(m, 'result'); assert.ok(await m.isHidden('#touch'));
    await m.tap('#resq'); await screen(m, 'title');
    // offline joint operation with AI wingmen
    await m.tap('#coop'); await wait(m, () => HS.screen === 'play' && HS.op?.view);
    assert.equal(await ev(m, () => HS.op.bots.length), 2);
    await ev(m, () => { HS.sim.god = true; HS.advance(40); });
    await wait(m, () => HS.op.score > 0 && HS.op.wave >= 1);
    await m.context().close();
    console.log('touch: scrolling, taps, multi-touch, cancel, auto targeting, landscape, offline operation OK');
  }
  if (want('live')) {
    const small = { viewport: { width: 800, height: 450 } }, q = { query: '?debug=1&q=min&voice=0&ch=falls&fight=0' };
    const p1 = await open(small, q), p2 = await open(small, q);
    // Written to hold on the public server too, where strangers may share the room.
    for (const p of [p1, p2]) { await god(p); await wait(p, () => HS.link.live && HS.link.count >= 2 && HS.peers.map.size >= 1); }
    await p1.waitForSelector('#netlabel'); await wait(p1, () => /^(Net · \d online|Combined fire)$/.test(document.getElementById('netlabel').textContent));
    const seat2 = await ev(p2, () => HS.link.seat); await wait(p1, s => HS.peers.map.has(s), seat2);
    const was = await ev(p1, s => { const u = HS.peers.map.get(s); return [u.x, u.z, s]; }, seat2);
    await p2.keyboard.down('KeyW');
    await wait(p1, ([x, z, s]) => { const u = HS.peers.map.get(s); return Math.hypot(u.x - x, u.z - z) > 4; }, was); await p2.keyboard.up('KeyW');
    await p2.keyboard.press('KeyG'); await p1.waitForSelector('#feed:has-text("Contact here")', { state: 'attached' });
    await ev(p1, () => { const e = HS.view.event.bind(HS.view); window.__seen = 0; HS.view.event = v => { if (v.t === 'beam' && v.u.ghost) window.__seen++; e(v); }; });
    await hold(p2, 'KeyJ', () => HS.sim.stats.shots > 0); await wait(p1, () => window.__seen > 0);
    const s0 = await ev(p2, () => HS.link.world.surges - (HS.sim.surging ? 1 : 0));
    for (let i = 1; i <= 8 && !await ev(p2, s => HS.link.world.surges > s, s0); i++) { const n = await ev(p2, () => { HS.link.charge(4); return HS.link.world.net; }); await wait(p2, ([s, n]) => HS.link.world.surges > s || HS.link.world.net >= n + 4, [s0, n]); }
    for (const p of [p1, p2]) await wait(p, () => HS.sim.surging);
    // joint operation
    for (const p of [p1, p2]) await ev(p, () => { HS.startOp(); });
    for (const p of [p1, p2]) { await wait(p, () => HS.screen === 'play' && HS.op?.state === HS.link.state && HS.op.view && HS.peers.map.size >= 1 && HS.op.bots.length === 0); await god(p); }
    assert.equal(await ev(p1, () => HS.op.round), await ev(p2, () => HS.op.round));
    const target = async () => (await wait(p1, () => { const f = HS.op.view?.foes.find(f => f[2] > 60 && HS.op.map.has(f[0])); return f && [f[0], f[2]]; })).jsonValue();
    const [id, hp] = await target();
    await ev(p1, id => { const u = HS.op.map.get(id); if (u) HS.sim.damage(u, 40, HS.sim.player, { splash: true }); }, id);
    await wait(p2, ([id, hp]) => !(HS.op.view.foes.find(f => f[0] === id)?.[2] >= hp), [id, hp]);
    // keep hitting until the hub credits the damage; a stranger may have finished the first target
    const credit = (p, amt) => wait(p, amt => { const u = [...HS.op.map.values()][0]; if (!HS.op.score && u && !HS.op.dealt.has(u.netId)) HS.op.hit(u, amt); return HS.op.score > 0; }, amt);
    await credit(p1, 40);
    const [id2] = await target();
    await ev(p2, id => { const u = HS.op.map.get(id); if (u) HS.op.hit(u, 600); }, id2);
    await wait(p1, id => !HS.op.map.has(id), id2); await credit(p2, 600);
    // wingmen fill in only when nobody else is left
    const gone = s => !HS.peers.map.has(s) && !HS.link.here().some(p => p.id === s) && HS.op.bots.length === (HS.link.here().length ? 0 : 2);
    let s2 = await ev(p2, () => HS.link.seat);
    await p2.keyboard.press('Escape'); await screen(p2, 'paused');
    await wait(p1, gone, s2);
    await p2.click('#resume'); await wait(p2, () => HS.link.live && HS.op.state === HS.link.state && HS.op.view);
    s2 = await ev(p2, () => HS.link.seat);
    await wait(p1, s => HS.op.bots.length === 0 && HS.peers.map.has(s), s2);
    await p2.context().close(); await wait(p1, gone, s2);
    await p1.context().close();
    console.log('live: shared ground, movement, signals, gunfire, combined fire, joint operation, handback OK');
  }
  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug=1&voice=0', offline: true });
    await q.click('#settings'); await q.selectOption('#o-quality', 'low');
    await wait(q, () => HS.R.level === 'low'); await q.click('#dlg-set [data-close]');
    await q.click('#play'); await mode(q, 'talk');
    await q.click('#storypause'); await q.click('#settings2'); await q.selectOption('#o-quality', 'min');
    await wait(q, () => HS.R.level === 'min'); await q.click('#dlg-set [data-close]'); await q.click('#resume');
    await q.click('#skipb'); await mode(q, 'fight');
    await hold(q, 'KeyW', () => HS.sim.player.speed > 4);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }
  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, out = [];
      await A.scene({ id: 'pohwiel', at: 8, hud: true }); A.skip(3); A.step(1 / 60); out.push(A.state(), A.cues().map(c => c.name));
      await A.coop({ hud: true, at: 10 }); A.skip(1); A.step(1 / 60, 0.5); out.push(A.state());
      return out;
    });
    const one = await shoot(), two = await shoot();
    assert.equal(one[0].k, 'fight'); assert.equal(one[2].k, 'op');
    assert.deepEqual(one, two); assert.deepEqual(net, []);
    assert.ok(await f.evaluate(async () => {
      const A = window.__TRAILER__, l = await A.line('auxiliaries', 'Humankind');
      const pcm = atob(await A.audio({ sec: 1, rate: 22050, cues: [{ t: 0.1, name: 'boom' }], voices: [{ t: 0, id: 'auxiliaries', text: 'Humankind' }] }));
      let loud = 0; for (let i = 1; i < pcm.length; i += 2) { const b = pcm.charCodeAt(i); if (b > 8 && b < 248) loud++; }
      return l.sec > 1 && loud > 100;
    }), 'trailer mixes voices and effects');
    await f.context().close();
    console.log('capture: deterministic and offline OK');
  }
  if (want('render')) { // every quality tier compiles its materials and draws a lit frame
    for (const q of (process.env.TIERS || 'low,high').split(',')) {
      const f = await open({ viewport: { width: 320, height: 180 } }, { query: `?trailer=1&q=${q}` });
      await wait(f, () => window.__TRAILER__);
      for (const id of ['weststar', 'eastport', 'kohang']) {
        const lit = await f.evaluate(async id => {
          const A = window.__TRAILER__; await A.scene({ id, warm: 0.2 });
          const P = A.sim.player; A.view.fx.scorch(P.x + 8, P.z, 6); A.view.fx.explode(P.x, P.y, P.z - 30, 1); A.view.fx.spray(P.x, P.y, P.z - 10, 3, 0, 2, 0); A.step(1 / 30);
          const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'); x.drawImage(document.getElementById('scene'), 0, 0, 16, 16);
          const d = x.getImageData(0, 0, 16, 16).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / 768;
        }, id);
        assert.ok(lit > 6, `${q} ${id} is drawn (${lit})`);
      }
      await f.context().close();
    }
    console.log('render: quality tiers compile and draw OK');
  }
  assert.deepEqual(errors, []);
} catch (e) { if (errors.length) console.error(errors); throw e; } finally { await browser.close(); }
