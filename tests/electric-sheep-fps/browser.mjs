// Real keyboard, mouse and multi-touch input, saved progress, voices, two live profiles,
// leaderboard, offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.SHEEP_URL ?? 'http://localhost:8766/games/electric-sheep-fps/';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

// Most flows step through dialogue by hand with voices off; the voice flow covers the defaults.
async function open(opts = desk, { offline = false, query = '?debug&q=min&voice=0&nolock', manual = true } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  if (manual) await ctx.addInitScript(() => { const k = 'electric-sheep-fps.prefs-v1'; if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ autoText: false, follow: false })); });
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource|WebSocket|GPU stall|GL Driver|Automatic fallback|AudioContext/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.ES); }
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const mode = (p, m) => wait(p, m => !ES.busy && ES.mode === m && document.getElementById('hud').dataset.mode === m, m);
// Start chapter.scene at the nth step of a kind.
const goto = async (p, id, kind = '', nth = 0) => {
  const [c, s] = id.split('.').map(Number);
  await ev(p, ([c, s, kind, nth]) => { const st = ES.CHAPTERS[c - 1].scenes[s - 1].steps; const i = kind ? st.findIndex(q => (q.t === kind || q.kind === kind) && nth-- === 0) : 0; if (i < 0) throw new Error('no ' + kind); ES.startGame(c, s - 1, i); }, [c, s, kind, nth]);
  await wait(p, ([c, s]) => !ES.busy && ES.game?.ch.n === c && ES.game.si === s - 1 && ES.game.sceneT > 0.8, [c, s]);
};
const near = (p, name) => ev(p, name => {
  const g = ES.game, t = name ? { ...g.aimAt(name), stand: g.spot(name) } : g.targets()[0];
  g.sim.place(t.stand.x, t.stand.z, Math.atan2(t.x - t.stand.x, t.z - t.stand.z)); const q = g.sim.p; q.pitch = Math.atan2(t.y - g.sim.eyeY, Math.hypot(t.x - q.x, t.z - q.z));
}, name);
const finish = async p => { await ev(p, () => { const g = ES.game; g.hush(); g.sim.clearFoes(); g.act = g.choice = g.aside = null; g.si = g.ch.scenes.length - 1; g.stack = [{ steps: [], i: 0 }]; g.gap = 0; }); await p.waitForSelector('#endc:not([hidden])'); };
const sim = 'ES.game?.sim || ES.sweep?.sim';
const pos = p => ev(p, `(() => { const s = ${sim}; return [s.p.x, s.p.z]; })()`);
const yaw = p => ev(p, `(${sim}).p.yaw`);
const moved = (p, [x, z], d = 0.6) => wait(p, `(() => { const s = ${sim}; return Math.hypot(s.p.x - ${x}, s.p.z - ${z}) > ${d}; })()`);
const turned = (p, y, d) => wait(p, `(() => { const a = (${sim}).p.yaw - ${y}, w = Math.atan2(Math.sin(a), Math.cos(a)); return ${d > 0 ? `w > ${d}` : `w < ${d}`}; })()`);
const hold = async (p, k, fn, arg) => { await p.keyboard.down(k); await wait(p, fn, arg); await p.keyboard.up(k); };
const said = p => ev(p, () => ES.game.line?.text);
const next = async p => { const t = await said(p); await wait(p, () => ES.game.line?.t > 0.3); await p.keyboard.press('KeyE'); await wait(p, t => ES.game.line?.text !== t, t); };
// Stand one frozen enemy in front of the player.
const dummy = p => ev(p, `(() => { const s = ${sim}; s.p.god = true; s.queue = []; s.foes.forEach(f => { f.dead = true; f.deadT = 9; }); const q = s.L.snap(s.p.x + Math.sin(s.p.yaw) * 4, s.p.z + Math.cos(s.p.yaw) * 4); const f = s.spawn('fighter', q.x, q.z); f.frozen = 99; const c = s.center(f); s.p.yaw = Math.atan2(c[0] - s.p.x, c[2] - s.p.z); s.p.pitch = Math.atan2(c[1] - s.eyeY, Math.hypot(c[0] - s.p.x, c[2] - s.p.z)); window.dummy = f; })()`);
const want = k => !only || only.split(',').includes(k);

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!ES.sound.syn), false, 'no audio before a gesture');
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close');
    await a.click('#settings');
    await a.fill('#o-shake', '0');
    await a.click('#k-signal'); await a.keyboard.press('KeyH'); assert.match(await a.textContent('#k-signal'), /H/);
    await a.selectOption('#o-quality', 'low'); assert.equal(await a.getAttribute('#scene', 'data-quality'), 'min'); // ?q= pins it
    await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));

    await a.click('#play'); await mode(a, 'talk');
    assert.equal(await ev(a, () => ES.view.opt.shake), 0);
    await wait(a, () => ES.sound.syn?.c.state === 'running' && ES.sound.syn.moodName === 'tense');
    assert.match(await a.textContent('#line'), /^Once, a tortoise/);
    await next(a); await mode(a, 'talk'); assert.equal(await a.textContent('#who'), 'Inspector Bryant');
    await wait(a, () => ES.game.line?.t > 0.3); await a.click('#line'); await wait(a, () => ES.game.line?.who === 'rick');
    await wait(a, () => ES.game.line?.t > 0.3); await a.click('#next'); await mode(a, 'fight');
    assert.match(await a.textContent('#goal'), /T-14/); await wait(a, () => ES.sound.syn.moodName === 'action');

    // movement, looking, shooting
    await ev(a, () => { ES.game.sim.p.god = true; });
    let at = await pos(a); await a.keyboard.down('KeyW'); await moved(a, at); await a.keyboard.up('KeyW');
    let y = await yaw(a); await hold(a, 'ArrowLeft', `Math.atan2(Math.sin(ES.game.sim.p.yaw - ${y}), Math.cos(ES.game.sim.p.yaw - ${y})) > 0.2`);
    y = await yaw(a); await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up(); await turned(a, y, -0.2);
    await dummy(a); await wait(a, () => ES.game.sim.cd <= 0 && ES.game.sim.swapT <= 0);
    await a.mouse.click(640, 300); await wait(a, () => dummy.hp < dummy.max);
    await wait(a, () => +document.getElementById('ammov').textContent < 12);
    await a.keyboard.press('KeyR'); await wait(a, () => ES.game.sim.reloadT > 0);
    await hold(a, 'KeyK', () => ES.game.sim.reloadT <= 0 && ES.game.sim.aimK > 0.5);
    await a.keyboard.press('KeyQ'); await wait(a, () => ES.game.sim.p.dashCd > 0);
    await a.keyboard.press('Space'); await wait(a, () => !ES.game.sim.p.ground);
    await ev(a, () => { const s = ES.game.sim; s.damage(dummy, 9999, false, { x: 0, y: 0, z: 0 }, 'me'); });
    await wait(a, () => ES.game.act?.label === 'Finish the job');

    // falling, retry, pause, skip
    await ev(a, () => { const s = ES.game.sim; Object.assign(s.p, { god: false, hp: 1, mercy: 0 }); s.hurt(50, { x: 0, z: 0, d: { name: 'T-14 gunner' } }); });
    await a.waitForSelector('#failed:not([hidden])'); assert.equal(await a.textContent('#why'), 'Brought down by a T-14 gunner');
    await a.click('#retry'); await mode(a, 'fight'); assert.equal(await ev(a, () => ES.game.sim.p.hp), 100);
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    const frozen = await ev(a, () => ES.game.time); await a.waitForTimeout(300); assert.equal(await ev(a, () => ES.game.time), frozen);
    await a.click('#log'); assert.ok((await a.locator('#loglist p').count()) >= 3); await a.click('#dlg-log [data-close]');
    await a.click('#skipg2'); await screen(a, 'play'); await mode(a, 'talk'); assert.equal(await a.textContent('#bounty'), '$4,000');
    await next(a); await wait(a, () => ES.game.si === 1 && !ES.busy); await mode(a, 'talk');
    assert.equal(await ev(a, () => ES.save.sc), 1);
    await hold(a, 'Tab', () => ES.game.act?.type === 'use');

    // looking around and using things
    await near(a, 'window'); await a.waitForSelector('#prompt.look:not([hidden])'); await a.click('#prompt'); await wait(a, () => ES.game.score.found === 1);
    await mode(a, 'talk'); await next(a); await mode(a, 'walk');
    await near(a); await a.waitForSelector('#prompt:not([hidden])'); await a.keyboard.press('KeyE'); await wait(a, () => ES.game.line?.who === 'iran');
    await goto(a, '1.2', 'choose'); await mode(a, 'choose'); await a.waitForTimeout(500); await a.click('#opts-c button:nth-child(2)');
    await wait(a, () => /Four eighty-one/.test(ES.game.line?.text));

    // the empathy test
    await goto(a, '5.3', 'test'); await mode(a, 'talk'); await a.waitForSelector('#vk:not([hidden])'); await next(a); await mode(a, 'choose');
    await a.waitForTimeout(500); await a.keyboard.press('Digit2'); await wait(a, () => ES.game.score.right === 1); await mode(a, 'choose');
    await a.waitForTimeout(500); await a.click('#opts-c button:has-text("Human")'); await a.waitForSelector('#ask:has-text("Look again")');
    await a.waitForTimeout(500); await a.click('#opts-c button:has-text("Android")'); await wait(a, () => !ES.game.act);

    // tasks and flight
    await goto(a, '8.3', 'pulse'); await near(a); await mode(a, 'task'); await hold(a, 'Space', () => ES.game.act?.type !== 'task');
    await goto(a, '10.1', 'boneli'); await mode(a, 'task'); await wait(a, () => ES.game.act.task.lit); await a.click('#taskv'); await wait(a, () => ES.game.act.task.i === 1);
    await goto(a, '22.1', 'catch'); await near(a); await mode(a, 'task'); await ev(a, () => { ES.T.catchWindow = 3; }); await a.keyboard.press('KeyE'); await wait(a, () => ES.game.act.task.i === 1);
    await goto(a, '19.2', 'scan'); await near(a); await wait(a, () => ES.game.act?.type !== 'task');
    await goto(a, '7.1', 'fly'); await mode(a, 'fly'); const fy = await ev(a, () => ES.game.flight.y);
    await hold(a, 'KeyW', y => ES.game.flight.y > y + 5, fy); await hold(a, 'ShiftLeft', () => ES.game.flight.speed > 55);

    // weapons and stasis
    await goto(a, '19.2', 'fight'); await mode(a, 'fight'); await a.keyboard.press('Digit2'); await wait(a, () => ES.game.sim.arm.id === 'carbine');
    await a.mouse.move(600, 300); await a.mouse.wheel(0, 100); await wait(a, () => ES.game.sim.arm.id === 'scatter');
    await a.keyboard.press('KeyV'); await wait(a, () => ES.game.sim.stasisCd > 0);

    // finishing a chapter, leaderboard, persistence
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#chapters'); assert.equal(await a.locator('#chlist button').count(), 22);
    await a.click('#chlist [data-ch="12"]'); await wait(a, () => ES.game?.ch.n === 12 && !ES.busy);
    await finish(a); await a.click('#go'); await wait(a, () => ES.game.ch.n === 13 && !ES.busy);
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close');
    await a.reload(); await screen(a, 'title');
    assert.equal(await a.textContent('#playt'), 'Continue'); assert.match(await a.textContent('#record'), /Chapter 13 · 1\/22/);
    await goto(a, '22.2'); await finish(a); assert.equal(await a.textContent('#go'), 'Finish');
    await a.click('#go'); await screen(a, 'title');
    await a.context().close();
    console.log('desktop: audio, settings, remap, dialogue, movement, mouse, combat, test, tasks, flight, pause, chapters, leaderboard, persistence OK');
  }

  if (want('lock')) {
    const l = await open(desk, { offline: true, query: '?debug&q=min&voice=0' });
    await l.click('#play'); await mode(l, 'talk'); await hold(l, 'Tab', () => ES.game.act?.type === 'fight'); await mode(l, 'fight');
    if (!await ev(l, () => !!document.pointerLockElement)) await l.mouse.click(640, 300);
    await wait(l, () => document.pointerLockElement || ES.input.noLock, null, 5000).catch(() => {});
    if (await ev(l, () => !!document.pointerLockElement)) {
      const y = await yaw(l); await l.mouse.move(700, 300, { steps: 4 }); await l.mouse.move(800, 300, { steps: 4 }); await turned(l, y, -0.1);
      await l.mouse.down(); await wait(l, () => ES.game.sim.stats.shots > 0); await l.mouse.up();
      await ev(l, () => document.exitPointerLock()); await screen(l, 'paused');
      console.log('pointer lock: look, fire, release to pause OK');
    } else console.log('pointer lock: unavailable here');
    await l.context().close();
  }

  if (want('resume')) {
    const r = await open(desk, { offline: true });
    const again = async () => { await r.reload(); await screen(r, 'title'); await wait(r, () => window.ES); assert.equal(await r.textContent('#playt'), 'Continue'); await r.click('#play'); await wait(r, () => !ES.busy && ES.game); };
    await r.click('#play'); await mode(r, 'talk'); await next(r); await mode(r, 'talk');
    await again(); await mode(r, 'talk');
    assert.match(await said(r), /^Deckard, you/, 'resumes on the same line');
    assert.ok(await ev(r, () => ES.hud.log[0].text.startsWith('Once')), 'the recap remembers earlier lines');
    await goto(r, '1.2', 'use'); await near(r); await r.waitForSelector('#prompt:not([hidden])'); await r.keyboard.press('KeyE'); await mode(r, 'talk');
    const line = await said(r), score = await ev(r, () => ES.game.points); assert.ok(score > 0);
    await r.click('#pause'); await r.click('#quit'); await screen(r, 'title'); assert.match(await r.textContent('#plays'), /San Francisco/);
    await ev(r, () => localStorage.removeItem('electric-sheep-fps.mark-v1')); // the shared save alone is enough on another device
    await again(); await mode(r, 'talk'); assert.equal(await said(r), line); assert.equal(await ev(r, () => ES.game.points), score);
    await r.click('#pause'); await r.click('#restart'); await wait(r, () => !ES.busy && /Penfield/.test(ES.game?.line?.text));
    await r.context().close();
    console.log('resume: same line after reload, score, shared save, restart OK');
  }

  if (want('voice')) {
    const v = await open(desk, { offline: true, query: '?debug&q=min&nolock', manual: false });
    const packs = []; v.on('request', r => { const m = /assets\/voice\/(\d+)/.exec(r.url()); if (m) packs.push(m[1]); });
    const speaking = () => wait(v, () => ES.voice.speaking && ES.voice.pos > 0.3);
    await v.click('#play'); await mode(v, 'talk'); await speaking();
    assert.deepEqual(packs, ['01'], 'only the chapter being played is fetched');
    await wait(v, () => ES.voice.ducked);
    await v.keyboard.press('Escape'); await screen(v, 'paused');
    const held = await ev(v, () => ES.voice.pos); await v.waitForTimeout(400);
    assert.equal(await ev(v, () => ES.voice.pos), held); assert.equal(await ev(v, () => ES.voice.speaking), false);
    await v.click('#resume'); await wait(v, h => ES.voice.speaking && ES.voice.pos > h, held);
    await wait(v, () => ES.game.line?.text.startsWith('Deckard, you')); await speaking();
    await v.click('#autov'); assert.equal(await ev(v, () => ES.prefs.autoText), false);
    const before = await ev(v, () => ES.voice.played);
    await v.click('#again'); await wait(v, b => ES.voice.played === b + 1, before);
    await v.keyboard.press('KeyR'); await wait(v, b => ES.voice.played === b + 2, before);
    assert.match(await said(v), /^Deckard, you/, 'hearing a line again stays on it');
    await v.click('#pause'); await v.click('#quit'); await screen(v, 'title'); await v.click('#play'); await mode(v, 'talk');
    assert.match(await v.textContent('#line'), /^Deckard, you/); await speaking();
    await v.keyboard.press('KeyE'); await wait(v, () => ES.game.line?.who === 'rick'); await speaking();
    await v.keyboard.press('KeyE'); await mode(v, 'fight'); await ev(v, () => { ES.game.sim.p.god = true; });
    await wait(v, () => ES.game.bgLine?.voiced && ES.voice.speaking); await v.waitForSelector('#sub.on');

    await v.click('#pause'); await v.click('#settings2');
    await v.fill('#o-voice', '0.5'); await wait(v, () => Math.abs(ES.voice.out.gain.value - 0.5 * ES.T.voiceGain) < 0.02);
    await v.click('#o-subtitles'); await v.click('#dlg-settings [data-close]'); await v.click('#restart');
    await wait(v, () => document.getElementById('talk').classList.contains('mute') && ES.voice.speaking);
    await v.click('#pause'); await v.click('#settings2'); await v.fill('#o-voice', '0'); await v.click('#dlg-settings [data-close]'); await v.click('#resume');
    await wait(v, () => !ES.voice.cur && !document.getElementById('talk').classList.contains('mute'));
    assert.ok(await v.isVisible('#line'), 'text returns when voices are off');
    await v.context().close();

    const m = await open(desk, { offline: true, query: '?debug&q=min&nolock', manual: false });
    await m.route(/assets\/voice\//, r => r.fulfill({ status: 404, body: '' }));
    await m.click('#play'); await mode(m, 'talk');
    await wait(m, () => ES.voice.state === 'failed' && ES.game.line && !ES.game.line.voiced);
    await m.context().close();
    console.log('voice: per-chapter loading, auto advance, pause, replay, skip, battle chatter, settings, fallback OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, `${sel} ${b.width}x${b.height}`); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#help'); await m.waitForSelector('#dlg-help[open]');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
    await m.tap('#dlg-help [data-close]');
    await m.tap('#play'); await mode(m, 'talk');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await wait(m, () => ES.game.line?.t > 0.3);
    await m.tap('#line'); await wait(m, () => ES.game.line?.who === 'bryant');
    await wait(m, () => ES.game.line?.t > 0.3); await m.touchscreen.tap(200, 400); await wait(m, () => ES.game.line?.who === 'rick');
    await touch('touchStart', await mid('#skip')); await mode(m, 'fight'); await touch('touchEnd');
    await m.waitForSelector('#t-fire:not([hidden])'); await ev(m, () => { ES.game.sim.p.god = true; ES.prefs.autoFire = false; });

    // move, fire and aim at once
    const at = await pos(m), fire = await mid('#t-fire', 1), y = await yaw(m);
    await touch('touchStart', [90, 700]); await touch('touchMove', [90, 670]); await touch('touchMove', [90, 640]);
    await wait(m, () => ES.input.touch.y > 0.8 && ES.game.sim.p.sprint);
    await touch('touchStart', [90, 640], fire); await wait(m, () => ES.input.down('fire') && ES.game.sim.stats.shots > 0);
    await touch('touchMove', [90, 640], [fire[0] - 20, fire[1], 1]); await touch('touchMove', [90, 640], [fire[0] - 50, fire[1], 1]);
    await turned(m, y, 0.1); await moved(m, at); await touch('touchEnd');
    await wait(m, () => ES.input.touch.y === 0 && !ES.input.touch.held.size);
    await touch('touchStart', [90, 700]); await touch('touchMove', [130, 660]); await touch('touchCancel');
    await wait(m, () => ES.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    await m.tap('#t-reload'); await wait(m, () => ES.game.sim.reloadT > 0);
    await m.tap('#t-dash'); await wait(m, () => ES.game.sim.p.dashCd > 0);
    await m.tap('#t-aim'); await wait(m, () => ES.game.sim.aimK > 0.5); await m.tap('#t-aim'); await wait(m, () => ES.game.sim.aimK === 0);
    await dummy(m); await ev(m, () => { ES.prefs.autoFire = true; }); await wait(m, () => dummy.hp < dummy.max);

    await goto(m, '1.2', 'use'); await mode(m, 'walk'); await near(m); await m.waitForSelector('#prompt:not([hidden])'); await m.tap('#t-use'); await wait(m, () => !ES.game.act);
    await goto(m, '1.2', 'choose'); await mode(m, 'choose'); await m.waitForTimeout(500); await m.tap('#opts-c button'); await wait(m, () => !ES.game.choice);
    await goto(m, '8.3', 'pulse'); await near(m); await mode(m, 'task'); await touch('touchStart', await mid('#taskb')); await wait(m, () => ES.game.act?.type !== 'task'); await touch('touchEnd');
    await goto(m, '7.1', 'fly'); await mode(m, 'fly'); await touch('touchStart', await mid('#t-run')); await wait(m, () => ES.game.flight.speed > 55); await touch('touchEnd');

    await goto(m, '19.2', 'fight'); await mode(m, 'fight'); await ev(m, () => { ES.game.sim.p.god = true; });
    for (const size of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
      await m.setViewportSize(size); await wait(m, w => ES.view.R.cw === w, size.width);
      for (const id of ['#t-fire', '#t-aim', '#t-dash', '#t-reload', '#t-swap', '#t-jump', '#t-stasis', '#t-melee', '#pause']) {
        const [x, yy] = await mid(id);
        assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, yy]), `${id} reachable at ${size.width}`);
      }
    }
    await m.tap('#t-swap'); await wait(m, () => ES.game.sim.cur === 1); await m.tap('#t-stasis'); await wait(m, () => ES.game.sim.stasisCd > 0);
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => ES.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await finish(m); await m.waitForTimeout(400); assert.ok(await m.isHidden('#touch'));
    await m.tap('#endq'); await screen(m, 'title');

    // offline sweep with automatic fire
    await m.tap('#sweep'); await wait(m, () => ES.sweep?.view && !ES.busy);
    await ev(m, () => { const s = ES.sweep.sim; s.p.god = true; ES.hub.now += 6000; setInterval(() => { const f = s.foes.find(f => !f.dead); if (!f) return; const c = s.center(f); if (!s.L.sees(s.p.x, s.eyeY, s.p.z, ...c)) s.place(f.x + 2, f.z + 2); s.p.yaw = Math.atan2(c[0] - s.p.x, c[2] - s.p.z); s.p.pitch = Math.atan2(c[1] - s.eyeY, Math.hypot(c[0] - s.p.x, c[2] - s.p.z)); }, 30); });
    await wait(m, () => ES.sweep.score > 0);
    await m.context().close();
    console.log('touch: scrolling, taps, hold to skip, multi-touch, tasks, flight, fight, landscape, offline sweep OK');
  }

  if (want('live')) {
    const small = { viewport: { width: 800, height: 450 } };
    const p1 = await open(small), p2 = await open(small);
    await p1.click('#play'); await wait(p1, () => ES.link.live && !ES.busy);
    await p2.click('#play');
    for (const p of [p1, p2]) { await p.waitForSelector('#net:text("Live · 2 hunters")'); await wait(p, () => ES.ghosts.length === 1 && ES.view.ents.get(ES.ghosts[0])?.f); }
    await hold(p2, 'Tab', () => ES.game.act?.type === 'fight'); await p2.keyboard.down('KeyW');
    await wait(p1, () => ES.ghosts[0].z < 10); await p2.keyboard.up('KeyW');
    await p2.keyboard.press('KeyG'); await p1.waitForSelector('#feed:has-text("Over here")');
    for (let i = 1; i <= 4; i++) { await ev(p2, () => ES.link.charge(3)); await wait(p2, i => ES.link.world?.fusions > 0 || ES.link.world?.fuse >= i * 3, i); }
    await wait(p1, () => ES.game.buff > 0); await wait(p2, () => ES.game.buff > 0);

    await p1.click('#pause'); await p1.click('#quit'); await p1.click('#sweep');
    await wait(p1, () => ES.sweep?.view && !ES.sweep.solo && !ES.busy && ES.sweep.sim.allies.length === 1);
    await p2.click('#pause'); await p2.click('#quit'); await p2.click('#sweep');
    for (const p of [p1, p2]) { await wait(p, () => ES.sweep?.view && !ES.sweep.solo && !ES.busy && ES.sweep.peers.length === 1 && !ES.sweep.sim.allies.length); await ev(p, () => { ES.sweep.sim.p.god = true; }); }
    assert.equal(await ev(p1, () => ES.sweep.round), await ev(p2, () => ES.sweep.round));
    assert.deepEqual([await ev(p1, () => ES.sweep.lead), await ev(p2, () => ES.sweep.lead)], [true, false]);
    await wait(p1, () => document.querySelectorAll('#crew li').length === 2);
    await wait(p2, () => [...ES.sweep.map.values()].some(f => f.nx !== undefined));
    const [id, hp] = await ev(p1, () => { const f = ES.sweep.view.foes[0]; return [f[0], f[2]]; });
    const hit = (p, id, k) => ev(p, ([id, k]) => { const s = ES.sweep, f = s.map.get(id); s.sim.damage(f, k / (s.sim.buff || 1), false, { x: f.x, y: f.y, z: f.z }, 'me'); }, [id, k]);
    await hit(p1, id, 30); await wait(p2, ([id, hp]) => ES.sweep.view.foes.find(f => f[0] === id)?.[2] === hp - 30, [id, hp]);
    await hit(p2, id, 300); await wait(p1, id => !ES.sweep.map.has(id), id); await wait(p2, () => ES.sweep.kills === 1);
    await p2.keyboard.press('KeyJ'); await wait(p1, () => ES.sweep.peers[0].shootT < 5);
    await p2.keyboard.press('Escape'); await screen(p2, 'paused');
    await wait(p1, () => ES.sweep.peers.length === 0 && ES.sweep.sim.allies.length === 1);
    await p2.click('#resume'); await wait(p1, () => ES.sweep.peers.length === 1);
    // the lead leaves and the other takes over
    await wait(p2, () => !ES.sweep.solo && ES.sweep.view); await p1.context().close(); await wait(p2, () => ES.sweep.lead && !ES.sweep.sim.puppet);
    await p2.context().close();
    console.log('live: echoes, movement, signals, fusion, shared sweep, handback OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug&nolock&voice=0', offline: true });
    await q.click('#settings'); await q.selectOption('#o-quality', 'low');
    await wait(q, () => ES.view.R.tier === 'low' && ES.view.K); await q.click('#dlg-settings [data-close]');
    await goto(q, '12.2');
    await q.click('#pause'); await q.click('#settings2'); await q.selectOption('#o-quality', 'min');
    await wait(q, () => ES.view.R.tier === 'min' && ES.view.K && !ES.busy);
    await q.click('#dlg-settings [data-close]'); await q.click('#resume'); await mode(q, 'talk');
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, out = [];
      await A.scene({ id: '8.2', until: 'fight', hud: true }); A.skip(4); A.step(1 / 60); out.push(A.state(), A.cues().map(c => c.name));
      await A.scene({ id: '7.1', until: 'fly' }); A.skip(2); A.step(1 / 60, 0.5); out.push(A.state());
      await A.coop({ hud: true }); A.skip(1); A.step(); out.push(A.state());
      return out;
    });
    const one = await shoot(), two = await shoot();
    assert.equal(one[0].mode, 'fight'); assert.equal(one[2].mode, 'fly'); assert.equal(one[3].mode, 'sweep');
    assert.deepEqual(one, two); assert.deepEqual(net, []);
    assert.ok(await f.evaluate(async () => {
      const A = window.__TRAILER__; await A.scene({ id: '1.2', until: 'Touch my dial', hud: true });
      const l = await A.line(1, 'Touch my dial'); A.step(1 / 60);
      const pcm = atob(await A.audio({ sec: 1, rate: 22050, moods: [[0, 'action']], cues: [{ t: 0.1, name: 'laser' }], voices: [{ t: 0, ch: 1, text: 'Touch my dial' }] }));
      let loud = 0; for (let i = 1; i < pcm.length; i += 2) { const b = pcm.charCodeAt(i); if (b > 8 && b < 248) loud++; }
      return l.sec > 0.5 && l.who === 'iran' && loud > 100;
    }), 'trailer mixes voices');
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
