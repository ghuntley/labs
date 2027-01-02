// Real keyboard, mouse and multi-touch input, voices, two live profiles, the
// leaderboard, offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.RPO_URL ?? 'http://localhost:8766/games/ready-player-one/';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

async function open(opts = desk, { offline = false, query = '?debug&q=min' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.RPO); }
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const settled = p => wait(p, () => RPO.screen === 'play' && !RPO.loading && RPO.game && RPO.view.sim === RPO.game.sim && RPO.game.t > 0.1);
const start = async (p, id, how = 'click') => { await p[how](id); await settled(p); };
const modal = (p, k) => wait(p, k => (RPO.game.modal?.k || '') === k && document.getElementById('hud').dataset.modal === k && !RPO.loading, k);
const pos = p => ev(p, () => ({ x: RPO.game.sim.p.x, z: RPO.game.sim.p.z, yaw: RPO.view.yaw }));
const moved = (p, a, d = 1) => wait(p, ([a, d]) => Math.hypot(RPO.game.sim.p.x - a.x, RPO.game.sim.p.z - a.z) > d, [a, d]);
// Jump to a step of a chapter inside the running game.
const jump = async (p, ch, kind) => { await ev(p, ([ch, kind]) => { const g = RPO.game; g.leaveStep(); g.modal = null; Object.assign(g.d, RPO.saveAt(ch, g.d)); g.d.st = kind ? RPO.STORY[ch].steps.findIndex(s => s.k === kind) : 0; g.cur = { ch, st: g.d.st }; g.sim.refresh(); g.sim.p.hp = g.sim.st.hp; g.roam = false; const s = g.stepDef; g.enter(s.zone, s.from, { story: 1 }); RPO.handle(g); }, [ch, kind]); await settled(p); };
const roam = async (p, ch, zone) => { await ev(p, ([ch, zone]) => { const g = RPO.game; g.leaveStep(); g.modal = null; Object.assign(g.d, RPO.saveAt(ch, g.d)); g.cur = { ch, st: 0 }; g.roam = true; g.enter(zone); g.sim.god = true; RPO.handle(g); }, [ch, zone]); await settled(p); };
const foe = (p, d = 2.5) => ev(p, d => { const s = RPO.game.sim, q = s.p; s.clear(e => e.team === 1); for (const c of s.camps) c.mute = true; const e = s.spawn('orc', q.x + Math.sin(q.a) * d, q.z + Math.cos(q.a) * d, { exact: 1, y: q.y }); e.cd = 999; e.st = 'chase'; e.d = { ...e.d, speed: 0 }; window.foe = e; }, d);
const want = k => !only || only.split(',').includes(k);

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!RPO.sound.ctx), false, 'no audio before a gesture');
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close');
    await a.click('#settings');
    await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.8');
    await a.click('#k-target'); await a.keyboard.press('KeyN');
    assert.match(await a.textContent('#k-target'), /N/);
    await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));

    await start(a, '#solo');
    assert.equal(await a.textContent('#net'), 'Solo');
    assert.equal(await ev(a, () => RPO.view.opts.shake), 0);
    // the first line is voiced, with subtitles, and flows into the next
    await modal(a, 'talk');
    await wait(a, () => RPO.ui.h?.started && RPO.ui.h.t > 0.3);
    assert.equal(await ev(a, () => RPO.ui.h.pack), 'c00');
    assert.match(await a.textContent('#line'), /January, 2041/);
    await a.click('#t-auto'); assert.equal(await ev(a, () => RPO.prefs.auto), false);
    await wait(a, () => RPO.sound.cur?.name === 'theme');
    if (await ev(a, () => RPO.game.modal.i > 0)) await ev(a, () => { RPO.game.modal.i = 0; RPO.game.line(); });
    await wait(a, () => RPO.ui.lineT > 0.2);
    await a.keyboard.press('Space'); await wait(a, () => RPO.game.modal.i === 1 && RPO.ui.h?.started);
    assert.equal(await a.textContent('#whoname'), 'Newsfeed');
    await a.keyboard.press('KeyX'); await modal(a, '');
    assert.equal(await ev(a, () => RPO.sound.voice.busy), false);

    let p0 = await pos(a);
    await a.keyboard.down('KeyW'); await moved(a, p0, 1.5); await a.keyboard.up('KeyW');
    await a.mouse.move(640, 300); await a.mouse.down(); await a.mouse.move(760, 300, { steps: 6 }); await a.mouse.up();
    assert.ok(Math.abs((await pos(a)).yaw - p0.yaw) > 0.3, 'dragging orbits the camera');
    await a.keyboard.press('KeyZ'); await modal(a, 'talk');
    await wait(a, () => RPO.ui.lineT > 0.2); await a.keyboard.press('KeyE'); await wait(a, () => RPO.game.modal.i === 1);
    assert.equal(await a.textContent('#whoname'), 'James Halliday');
    // the speaker's face follows the recording
    await wait(a, () => { const v = RPO.view, f = v.speaker && v.figs.get(v.speaker.id)?.f; return f && f.jaw > 0.1 && v.speech.face === 'happy'; });
    await a.click('#t-next'); await modal(a, '');

    await a.keyboard.press('Escape'); await screen(a, 'paused');
    const frozen = await ev(a, () => RPO.game.t); await a.waitForTimeout(400); assert.equal(await ev(a, () => RPO.game.t), frozen);
    await a.keyboard.press('Escape'); await screen(a, 'play');

    // arcade and quiz
    await jump(a, 0, 'play');
    await ev(a, () => RPO.game.trigger()); await modal(a, 'game');
    await a.waitForTimeout(400); await a.click('#ago'); await wait(a, () => RPO.game.modal.phase === 'play');
    await a.keyboard.down('ArrowDown'); await wait(a, () => RPO.game.modal.g.p.y > 7.5); await a.keyboard.up('ArrowDown');
    await ev(a, () => RPO.game.modal.g.end(true, 'ok')); await wait(a, () => RPO.game.modal.phase === 'end');
    await a.waitForTimeout(500); await a.click('#ago'); await wait(a, () => RPO.game.modal?.k !== 'game');
    await jump(a, 0, 'quiz'); await ev(a, () => RPO.game.trigger()); await modal(a, 'quiz'); await a.waitForTimeout(400);
    await a.click('#askopts button:not([data-ok]) >> nth=0'); await a.waitForSelector('#askopts button:disabled');
    await a.click('#askopts [data-ok]'); await wait(a, () => RPO.game.modal?.k !== 'quiz');
    await ev(a, () => RPO.game.advance(true)); await modal(a, 'chapter');
    await a.waitForTimeout(600); await a.click('#cgo'); await settled(a);
    assert.equal(await ev(a, () => RPO.game.zone), 'stacks');

    // combat
    await roam(a, 20, 'gygax');
    await foe(a); await a.mouse.click(640, 360); await wait(a, () => window.foe.hp < window.foe.max);
    await a.keyboard.down('KeyJ'); await wait(a, () => window.foe.dead); await a.keyboard.up('KeyJ');
    await foe(a, 12); await a.mouse.click(640, 360, { button: 'right' }); await wait(a, () => window.foe.hp < window.foe.max);
    await a.keyboard.press('KeyN'); await wait(a, () => RPO.game.sim.p.target === window.foe);
    await a.keyboard.press('Digit2'); await wait(a, () => RPO.game.sim.p.cd.fireball > 0);
    await a.waitForSelector('.slot[data-a=a1].cd');
    await a.click('.slot[data-a=a3]'); await wait(a, () => RPO.game.sim.p.cd.storm > 0);
    await a.keyboard.press('KeyQ'); await wait(a, () => RPO.game.sim.p.dodgeCd > 0);
    await ev(a, () => { RPO.game.sim.p.hp = 50; RPO.game.sim.p.hurtT = 0; }); await a.keyboard.press('KeyR'); await wait(a, () => RPO.game.sim.p.hp > 100);
    await a.keyboard.press('Space'); await wait(a, () => !RPO.game.sim.p.ground);

    // panels
    await a.keyboard.press('KeyI'); await modal(a, 'panel');
    await a.click('#pbody [data-do=perk] >> nth=0'); await wait(a, () => RPO.game.d.perks.some(Boolean));
    await a.click('#pbody [data-do=skin][data-v="3"]'); await wait(a, () => RPO.view.hero?.key.startsWith('skin3'));
    await a.click('#ptabs [data-tab=contracts]'); await a.click('#pbody [data-do=accept] >> nth=0'); await modal(a, '');
    assert.ok(await ev(a, () => !!RPO.game.side));
    await ev(a, () => { RPO.game.d.cr = 50000; RPO.game.panel('shop'); }); await modal(a, 'panel');
    const item = await a.getAttribute('#pbody [data-do=buy] >> nth=0', 'data-v');
    await a.click(`#pbody [data-do=buy][data-v=${item}]`); await wait(a, i => RPO.game.has(i) && RPO.game.d.cr < 50000, item);
    await a.click('#pclose'); await modal(a, '');
    await ev(a, () => { RPO.game.sim.clear(e => e.team === 1); RPO.game.sim.p.combat = 0; });
    await a.keyboard.press('KeyG'); await wait(a, () => RPO.game.sim.p.mount && RPO.view.horse);
    await a.click('#quick [data-panel=journal]'); await modal(a, 'panel');
    await a.click('#ptabs [data-tab=board]'); await a.waitForSelector('.board tr.me');
    await a.click('#ptabs [data-tab=map]'); await a.click('#pbody [data-do=go][data-v=incipio]'); await settled(a);
    assert.equal(await ev(a, () => RPO.game.zone), 'incipio');
    await a.keyboard.press('KeyB'); await modal(a, 'panel'); await a.click('#pbody [data-do=emote] >> nth=0'); await wait(a, () => RPO.view.emote);

    // finishing a chapter publishes the score
    await jump(a, 12, 'use'); await ev(a, () => { const g = RPO.game; while (g.modal?.k !== 'chapter') g.skipStep(); }); await modal(a, 'chapter');
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    await a.click('#quit'); await screen(a, 'title');
    await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close');
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /Chapter 13/);
    assert.equal(await a.textContent('#playlabel'), 'Continue');
    await a.click('#chapters'); await a.click('#chlist [data-do=replay][data-v="3"]'); await settled(a);
    assert.ok(await ev(a, () => RPO.game.replay && RPO.game.cur.ch === 3));
    // closing the tab mid-walk resumes on the same spot
    await ev(a, () => RPO.toTitle()); await screen(a, 'title'); await start(a, '#solo');
    await roam(a, 13, 'gygax'); await ev(a, () => { const s = RPO.game.sim; s.clear(e => e.team === 1); for (const c of s.camps) c.mute = true; });
    p0 = await pos(a); await a.keyboard.down('KeyW'); await moved(a, p0, 4); await a.keyboard.up('KeyW'); await wait(a, () => RPO.game.sim.p.speed < 0.1 && RPO.game.sim.p.ground);
    p0 = await pos(a); await a.reload(); await screen(a, 'title'); await start(a, '#solo');
    const p2 = await pos(a); assert.equal(await ev(a, () => RPO.game.zone), 'gygax'); assert.ok(Math.hypot(p2.x - p0.x, p2.z - p0.z) < 1, 'resumes where the player stood');
    await a.context().close();
    console.log('desktop: voices, settings, remap, movement, camera, arcade, quiz, combat, panels, travel, leaderboard, persistence, replay OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 40 && b.height >= 40, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    // Rest before lifting: a tap that stops a fling is spent on stopping it.
    const swipe = async () => { await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]); await m.waitForTimeout(250); await touch('touchEnd'); };
    await m.tap('#help'); await m.waitForSelector('#dlg-help[open]');
    await swipe();
    await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
    await m.tap('#dlg-help [data-close]');
    await start(m, '#play', 'tap');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await modal(m, 'talk'); assert.ok(await m.isHidden('#touch'));
    await m.waitForTimeout(400); await m.tap('#talkbox'); await wait(m, () => RPO.game.modal.i === 1);
    await m.tap('#t-skip'); await modal(m, ''); await m.waitForSelector('#touch:not([hidden])');

    await roam(m, 20, 'gygax');
    await ev(m, () => { const s = RPO.game.sim; s.clear(e => e.team === 1); for (const c of s.camps) c.mute = true; });
    const p0 = await pos(m), atk = await mid('[data-act=attack]', 1), jmp = await mid('[data-act=jump]', 2);
    const [sx, sy] = await mid('#stick');
    await touch('touchStart', [sx, sy]); await touch('touchMove', [sx, sy - 20]); await touch('touchMove', [sx, sy - 45]);
    await moved(m, p0, 1);
    await touch('touchStart', [sx, sy - 45], atk);
    await wait(m, () => RPO.game.sim.p.st === 'strike' || RPO.game.sim.p.st === 'heavy');
    assert.equal(await m.getAttribute('[data-act=attack]', 'aria-pressed'), 'true');
    await touch('touchStart', [sx, sy - 45], atk, jmp); await wait(m, () => !RPO.game.sim.p.ground);
    await touch('touchEnd');
    await wait(m, () => RPO.input.touch.y === 0 && !RPO.input.touch.held.size && RPO.game.sim.p.ground);
    const p1 = await pos(m);
    await touch('touchStart', [300, 420]); for (let x = 300; x > 200; x -= 20) await touch('touchMove', [x, 420]); await touch('touchEnd');
    assert.ok(Math.abs((await pos(m)).yaw - p1.yaw) > 0.3);
    await touch('touchStart', [sx, sy]); await touch('touchMove', [sx + 40, sy - 40]); await touch('touchCancel');
    await wait(m, () => RPO.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    await foe(m, 3); await wait(m, () => RPO.game.sim.p.st === 'move');
    await m.tap('[data-act=a0]'); await wait(m, () => RPO.game.sim.p.cd.whirl > 0);
    await m.tap('[data-act=dodge]'); await wait(m, () => RPO.game.sim.p.dodgeCd > 0);

    await m.tap('#quick [data-panel=map]'); await modal(m, 'panel');
    await swipe();
    await wait(m, () => document.getElementById('pbody').scrollTop > 50);
    await m.tap('#pclose'); await modal(m, '');

    await ev(m, () => RPO.game.openGame('galaga')); await modal(m, 'game'); await m.waitForTimeout(400);
    await m.tap('#ago'); await wait(m, () => RPO.game.modal.phase === 'play');
    const left = await mid('#adpad [data-d=l]'); await touch('touchStart', left); await wait(m, () => RPO.game.modal.g.p.x < 200); await touch('touchEnd');
    await m.tap('#aquit'); await modal(m, '');

    await m.tap('#pause'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => RPO.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => RPO.hud.w === 844);
    for (const id of ['[data-act=attack]', '[data-act=jump]', '[data-act=shoot]', '[data-act=dodge]', '[data-act=heal]', '[data-act=a0]', '[data-act=a4]', '#pause', '#qgo']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.tap('#qgo'); await settled(m); assert.ok(await ev(m, () => !!RPO.game.run));
    await ev(m, () => RPO.pause()); await screen(m, 'paused'); await m.tap('#quit'); await screen(m, 'title');
    await m.context().close();
    console.log('touch: scrolling, dialogue, move+attack+jump, look, cancel, abilities, arcade pad, settings, landscape, offline OK');
  }

  if (want('live')) {
    const small = { viewport: { width: 800, height: 450 } }, query = '?debug&q=min&ch=20&zone=gygax&god';
    const p1 = await open(small, { query }), p2 = await open(small, { query });
    await start(p1, '#play'); await wait(p1, () => RPO.link.status === 'live');
    await start(p2, '#play');
    for (const p of [p1, p2]) await p.waitForSelector('#net:text("Live · 2 gunters")');
    await wait(p1, () => RPO.view.peers.size === 1);
    const x0 = await ev(p1, () => [...RPO.game.peers.values()][0]);
    await p2.keyboard.down('KeyW'); await wait(p1, o => { const q = [...RPO.game.peers.values()][0]; return Math.hypot(q.x - o.x, q.z - o.z) > 2; }, x0); await p2.keyboard.up('KeyW');
    await p2.keyboard.press('KeyB'); await modal(p2, 'panel'); await p2.keyboard.press('Digit2');
    await wait(p1, () => [...RPO.hud.bubbles.values()].some(b => b.text === 'Follow me!'));
    await ev(p1, () => RPO.game.rally());
    for (const p of [p1, p2]) await wait(p, () => RPO.game.world.rally && RPO.game.raidEnt?.raid === RPO.game.raid.id && RPO.game.raid.zone === 'gygax');
    const hit = p => ev(p, () => { const s = RPO.game.sim, e = RPO.game.raidEnt; if (e) s.damage(e, e.max * 0.05); });
    await hit(p1); await wait(p2, () => RPO.game.raid.hp < RPO.game.raid.max);
    await hit(p2); await wait(p1, () => RPO.game.raid.by.length === 2);
    for (let i = 0; i < 80 && await ev(p1, () => RPO.game.raid.st === 1); i++) { await hit(p1); await hit(p2); await p1.waitForTimeout(500); }
    for (const p of [p1, p2]) await wait(p, () => RPO.game.d.raids === 1);
    await ev(p2, () => RPO.game.travel('incipio')); await wait(p1, () => [...RPO.game.peers.values()][0].zone === 'incipio');
    await p1.click('#net'); await modal(p1, 'panel'); await p1.click('#pbody [data-do=join]'); await settled(p1);
    assert.equal(await ev(p1, () => RPO.game.zone), 'incipio');
    await p2.keyboard.press('Escape'); await screen(p2, 'paused');
    assert.match(await p2.textContent('#pausenote'), /rejoin/);
    await wait(p1, () => RPO.game.peers.size === 0);
    await p2.click('#resume'); await p1.waitForSelector('#net:text("Live · 2 gunters")');
    await p2.context().close(); await p1.context().close();
    console.log('live: presence, movement, call-outs, shared boss, rewards, joining a friend, pause and rejoin OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await q.click('#settings'); await q.selectOption('#o-quality', 'low');
    await wait(q, () => document.getElementById('scene').dataset.quality === 'low' && RPO.view.world);
    await q.selectOption('#o-quality', 'min'); await wait(q, () => document.getElementById('scene').dataset.quality === 'min');
    await q.click('#dlg-settings [data-close]');
    await start(q, '#solo'); await q.waitForTimeout(1000);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.setup({ ch: 8, st: 2, seed: 4, skip: 6, hud: true });
      A.skip(3); A.step(1 / 60);
      return { dt: A.state().t - s0.t, s: A.state(), cues: A.cues().map(c => c.name), line: A.line('Greetings, Parzival')?.pack };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(Math.abs(one.dt - 3) < 0.05); assert.deepEqual(one, two); assert.deepEqual(net, []); assert.equal(one.line, 'c08');
    console.log('capture: deterministic and offline OK');
  }

  if (want('visit')) { // any later chapter can be played on its own without touching the campaign
    const v = await open();
    await v.click('#chapters'); assert.equal(await v.locator('#chlist [data-do=visit]').count(), 0);
    await v.click('#chall'); assert.equal(await v.locator('#chlist [data-do=visit]').count(), 39);
    await v.click('#chlist [data-do=visit][data-v="17"]'); await settled(v);
    assert.ok(await ev(v, () => RPO.game.cur.ch === 17 && RPO.game.level >= RPO.STORY[17].lvl));
    assert.match(await v.textContent('#qch'), /Visit/);
    await ev(v, () => { const g = RPO.game; g.modal = null; g.skipStep(); RPO.handle(g); RPO.pause(); }); await screen(v, 'paused');
    assert.equal(await v.textContent('#quit'), 'Leave visit');
    await v.click('#quit'); await screen(v, 'title');
    await v.reload(); await screen(v, 'title');
    assert.equal(await v.textContent('#playlabel'), 'Enter the OASIS', 'the campaign is untouched');
    await v.click('#chapters'); assert.equal(await v.getAttribute('#chall', 'aria-pressed'), 'true');
    await v.click('#chlist [data-do=continue]'); await settled(v);
    assert.ok(await ev(v, () => RPO.game.cur.ch === 0 && !RPO.sandbox));
    await v.context().close();
    console.log('visit: any chapter opens on its own and leaves the campaign alone OK');
  }

  if (want('render')) { // every shader family compiles, indoors and out, on a phone tier and a desktop tier
    for (const q of ['low', 'high']) {
      const f = await open({ viewport: { width: 320, height: 180 } }, { query: `?trailer=1&q=${q}` });
      await wait(f, () => window.__TRAILER__);
      for (const zone of ['tomb', 'columbus', 'ludus']) {
        const lit = await ev(f, async zone => {
          const A = window.__TRAILER__; await A.setup({ ch: 39, zone, still: true, warm: 0.1, crowd: 0.2 }); A.step(1 / 60);
          const c = document.createElement('canvas'); c.width = 32; c.height = 18; const g = c.getContext('2d'); g.drawImage(A.view.S.renderer.domElement, 0, 0, 32, 18);
          const d = g.getImageData(0, 0, 32, 18).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2];
          return !!A.view.S.post && s / (32 * 18 * 3) > 8;
        }, zone);
        assert.ok(lit, `${zone} renders on ${q}`);
      }
      await f.context().close();
    }
    console.log('render: relief, decals and post-processing on low and high OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
