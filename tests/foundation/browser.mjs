// Real keyboard, mouse and multi-touch input, two live profiles, leaderboard,
// offline play, edge-only layout on phones, tablets and desktops, and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium, webkit } = createRequire(import.meta.url)('playwright-core');
const url = process.env.FOUNDATION_URL ?? 'http://localhost:8766/games/foundation/';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

async function open(opts = desk, { offline = false, query = '?debug&q=min&auto=0' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(45000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) await screen(p, 'title');
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const view = (p, v) => p.waitForSelector(`body[data-view=${v}]`, { state: 'attached' });
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const want = k => !only || only.split(',').includes(k);
// Settle the camera and return where a sector is drawn.
const spot = (p, i) => ev(p, i => { const G = FND.stage.gal; G.offsetX = G.tx || 0; G.offsetY = G.ty || 0; G.update(0, true); const q = G.project(i); return [q.x, q.y]; }, i);
const skipCard = p => ev(p, () => { if (FND.story.cardT > 0) FND.story.endCard(); });
const projected = p => p.waitForSelector('#rad[data-final="1"]', { state: 'attached' });
const finishChapter = p => ev(p, () => { const c = FND.chron; FND.story.endCard(); for (let n = 0; n < 100; n++) { if (c.ready && c.b === c.ch.beats.length - 1) break; c.auto(); } FND.story.render(); FND.story.next(); });
// Open the page that holds a set piece.
const toPiece = (p, id) => ev(p, id => {
  const is = b => b.task?.kind === 'play' && b.task.args[0] === id, ch = FND.book.chapters.find(c => c.beats.some(is));
  FND.play(ch.i, ch.beats.findIndex(is)); FND.story.endCard();
}, id);

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!FND.sound.ctx), false, 'no audio before a gesture');
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close');
    await a.click('#settings');
    await a.fill('#o-shake', '0');
    await a.click('#k-home'); await a.keyboard.press('KeyJ');
    assert.match(await a.textContent('#k-home'), /J/);
    await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));

    // Chronicle
    await a.click('#chronicle'); await screen(a, 'chronicle');
    await wait(a, () => FND.sound.ctx?.state === 'running' && FND.sound.cur?.name === 'chronicle');
    await a.keyboard.press('Enter'); // dismiss the title card
    await a.click('#details button >> nth=0'); assert.match(await a.textContent('#detaild'), /Helicon/);
    await a.click('#taskgo'); await view(a, 'map');
    await a.mouse.click(...await spot(a, 0)); assert.match(await a.textContent('#tasknote'), /Trantor/);
    await a.mouse.click(...await spot(a, await ev(a, () => FND.chron.task.ids[0])));
    await a.waitForSelector('#task[data-state=done]'); await a.click('#taskdo'); await view(a, 'scene');
    await a.click('#next'); await a.keyboard.press('Digit1'); await a.waitForSelector('#outcome:not([hidden])');
    assert.equal(await a.getAttribute('#story', 'data-page'), '8');
    await finishChapter(a); await a.waitForSelector('#done:not([hidden])');
    await a.click('#dnext'); await wait(a, () => FND.chron.ch.i === 1);
    await wait(a, () => FND.stage.view === 'plate');
    // jump to another part and run a projection task
    await a.click('#smenu'); await a.click('#pparts'); await a.click('#parttabs [data-p="3"]'); await a.click('.chap[data-ch="16"]');
    await wait(a, () => FND.chron.ch.i === 16);
    await ev(a, () => { FND.play(16, 5); }); await skipCard(a);
    await a.click('#taskgo'); await view(a, 'radiant'); await projected(a);
    await a.click('#taskdo'); await a.click('#taskdo'); await view(a, 'scene');
    await ev(a, () => { FND.play(20, 0); }); await skipCard(a);
    await a.click('#taskgo'); await view(a, 'map'); await a.mouse.click(...await spot(a, 2)); await a.click('#acts .want');
    await a.waitForSelector('#task[data-state=done]'); await a.keyboard.press('Enter'); await view(a, 'scene');
    await a.click('#smenu'); await a.click('#quit'); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /1\/48 chapters/);
    await a.click('#codex'); await a.fill('#codexq', 'Korell'); assert.ok(await a.locator('#codexlist article').count() > 3); await a.click('#dlg-codex [data-close]');

    // Solo Galaxy
    await a.click('#solo'); await screen(a, 'galaxy');
    assert.equal(await a.textContent('#net'), 'Solo');
    assert.equal(await ev(a, () => FND.stage.opts.shake), 0);
    assert.ok(await ev(a, () => FND.session.mine.ins) > 60, 'Chronicle insight carries over');
    await wait(a, () => FND.session.sim.year > 3);
    await a.keyboard.press('Space'); await wait(a, () => FND.session.speed === 0);
    const x0 = await ev(a, () => FND.stage.gal.goal.x);
    await a.mouse.move(700, 400); await a.mouse.down(); await a.mouse.move(760, 420, { steps: 5 }); await a.mouse.move(800, 430, { steps: 5 }); await a.mouse.up();
    assert.notEqual(await ev(a, () => FND.stage.gal.goal.x), x0);
    const d0 = await ev(a, () => FND.stage.gal.goal.dist); await a.mouse.wheel(0, -300); await wait(a, d => FND.stage.gal.goal.dist < d, d0);
    await a.keyboard.press('KeyJ'); await wait(a, () => FND.stage.gal.goal.x === 0);
    await a.keyboard.down('KeyD'); await wait(a, () => FND.stage.gal.goal.x !== 0); await a.keyboard.up('KeyD');
    await ev(a, () => FND.stage.gal.flyTo(2, 120));
    await a.mouse.click(...await spot(a, 2)); await a.waitForSelector('#sector:not([hidden])');
    assert.equal(await a.textContent('#sname'), 'Anacreon');
    const ins = await ev(a, () => FND.session.mine.ins);
    await a.click('#acts [data-a="0"]'); assert.equal(await ev(a, () => FND.session.mine.ins), ins - 20);
    await a.click('#undo'); assert.equal(await ev(a, () => FND.session.mine.ins), ins);
    await a.keyboard.press('Digit2'); assert.equal(await ev(a, () => FND.session.mine.ins), ins - 20);
    await a.click('#acts [data-a="4"]', { force: true }); await a.waitForSelector('#toast.bad.on');
    await a.click('#visit'); await view(a, 'orbit'); await wait(a, () => FND.stage.view === 'orbit');
    await a.click('#land'); await a.waitForSelector('body[data-ground=down]', { state: 'attached' });
    assert.equal(await ev(a, () => FND.stage.view + FND.stage.site.cur.P.d.id), 'siteanacreon');
    const yaw0 = await ev(a, () => FND.stage.site.goal.yaw);
    await a.mouse.move(400, 400); await a.mouse.down(); await a.mouse.move(460, 410, { steps: 5 }); await a.mouse.up();
    assert.ok(await ev(a, () => FND.stage.site.goal.yaw) < yaw0);
    const near0 = await ev(a, () => FND.stage.site.goal.dist); await a.click('#lzin'); assert.ok(await ev(a, () => FND.stage.site.goal.dist) < near0);
    const yaw1 = await ev(a, () => FND.stage.site.goal.yaw); await a.keyboard.down('KeyD'); await wait(a, y => FND.stage.site.goal.yaw > y, yaw1); await a.keyboard.up('KeyD');
    await a.click('#land'); await wait(a, () => FND.stage.view === 'orbit' && !document.body.dataset.ground);
    await a.keyboard.press('KeyL'); await a.waitForSelector('body[data-ground=down]', { state: 'attached' });
    await a.click('#leaveorbit'); await view(a, 'map'); assert.equal(await ev(a, () => document.body.dataset.ground), '');
    await a.click('#modes [data-m="tech"]'); assert.equal(await ev(a, () => FND.stage.gal.mode), 'tech');
    await a.click('#doctrines [data-d="2"]'); await a.click('#doctrines [data-d="2"]'); assert.equal(await ev(a, () => FND.session.sim.doctrine), 2);
    await a.keyboard.press('KeyP'); await view(a, 'radiant'); await projected(a);
    assert.ok(await ev(a, () => !!FND.oracle.w), 'projection runs in a worker');
    await a.click('#series [data-s="empire"]'); assert.equal(await a.getAttribute('#rad', 'data-series'), 'empire');
    await a.click('#whatifs button >> nth=0'); await a.waitForSelector('#rad[data-alt="1"]', { state: 'attached' });
    await a.click('#forecasts button >> nth=0'); await a.waitForSelector('#sealed');
    await a.click('#v-map'); await view(a, 'map');
    await ev(a, () => { FND.Sim.advanceCanon(FND.session.sim, 49); FND.session.sim.manual = true; FND.session.c.speed = 4; });
    await a.waitForSelector('#crisis:not([hidden])'); await a.click('#cropts button >> nth=0'); await wait(a, () => FND.session.sim.crisis === 1);
    await a.keyboard.press('Escape'); await a.keyboard.press('Escape'); await a.waitForSelector('#pausemenu:not([hidden])');
    const frozen = await ev(a, () => FND.session.sim.year); await a.waitForTimeout(400); assert.equal(await ev(a, () => FND.session.sim.year), frozen);
    await a.click('#quit'); await screen(a, 'title');
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#chlabel'), /Continue/); assert.match(await a.textContent('#sololabel'), /Resume/);
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close');
    await a.click('#solo'); await screen(a, 'galaxy'); assert.ok(await ev(a, () => FND.session.sim.year) >= frozen);
    await ev(a, () => { for (let i = 0; i < 130; i++) FND.session.sim.own[i] = 1; FND.session.c.speed = 4; });
    await a.waitForSelector('#ending:not([hidden])'); assert.equal(await a.getAttribute('#ending', 'data-won'), '1');
    await a.click('#eon'); await wait(a, () => !FND.session.over);
    await a.click('#menu'); await a.click('#quit'); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /earliest Second Empire/);
    await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close');
    await a.context().close();
    console.log('desktop: audio, settings, remap, chronicle, tasks, chapter jump, codex, map, undo, orbit, landing, doctrine, projection, forecast, crisis, pause, persistence, ending, leaderboard OK');
  }

  if (want('resume')) {
    const r = await open({ viewport: { width: 960, height: 600 } });
    const here = () => ev(r, () => { const c = FND.chron; return { ch: c.ch.i, b: c.b, pts: c.run.pts, m: c.run.m.join(), seen: [...c.seen].join(), pick: c.beat.choices.indexOf(c.chosen), over: c.over }; });
    const back = async () => { await r.reload(); await screen(r, 'title'); await r.click('#chronicle'); await screen(r, 'chronicle'); await skipCard(r); };
    await r.click('#chronicle'); await screen(r, 'chronicle'); await skipCard(r);
    await finishChapter(r); await r.waitForSelector('#done:not([hidden])');
    await r.click('#smenu'); await r.click('#quit'); await screen(r, 'title');
    await r.click('#chronicle'); await screen(r, 'chronicle'); await skipCard(r);
    const first = await here(); assert.equal(first.ch, 1, 'leaving on the summary moves on'); assert.ok(first.pts > 0, 'the part carries over');
    await ev(r, () => { const c = FND.chron; while (!c.choices.length) c.auto(); FND.story.render(); });
    await r.click('#details button >> nth=0'); await r.click('#choices button >> nth=1'); await r.waitForSelector('#outcome:not([hidden])');
    const mid = await here();
    await back(); assert.deepEqual(await here(), mid); await r.waitForSelector('#outcome:not([hidden])');
    assert.equal(await r.locator('#details button.seen').count(), 1);
    // another part keeps its own place, including a half-finished route
    await r.click('#smenu'); await r.click('#pparts'); await r.click('#parttabs [data-p="2"]'); await r.click('.chap[data-ch="8"]');
    await wait(r, () => FND.chron.ch.i === 8); await skipCard(r);
    await ev(r, () => { const c = FND.chron; while (!c.task) c.auto(); FND.story.render(); });
    await r.click('#taskgo'); await view(r, 'map'); await ev(r, () => FND.story.pick(FND.chron.task.ids[0]));
    await back(); assert.equal(await ev(r, () => FND.chron.task.got.length), 1);
    await r.click('#smenu'); await r.click('#pparts'); await r.click('#parttabs [data-p="1"]'); await r.click('#partgo');
    await wait(r, () => FND.chron.ch.i === 1); assert.deepEqual(await here(), mid);
    await skipCard(r); await r.click('#smenu'); await r.click('#pagain'); await wait(r, () => FND.chron.b === 0); assert.equal((await here()).pts, first.pts);
    // the end of a part comes back as its epilogue
    await ev(r, () => FND.play(7)); await finishChapter(r); await back(); await r.waitForSelector('#done:not([hidden])');
    await r.click('#dgal'); await screen(r, 'galaxy');
    await ev(r, () => { FND.command([4, 1, 0]); FND.command([6, 1, 0]); });
    await r.waitForTimeout(1500); await r.reload(); await screen(r, 'title');
    assert.match(await r.getAttribute('#solo', 'class'), /primary/);
    await r.click('#solo'); await screen(r, 'galaxy'); assert.ok(await ev(r, () => !!FND.session.mine.fc && FND.session.speed === 1));
    await r.click('#menu'); await r.click('#quit'); await screen(r, 'title');
    await r.click('#chronicle'); await r.waitForSelector('#done:not([hidden])');
    await r.click('#dgal'); assert.match(await r.textContent('#dgal'), /Replace/); assert.equal(await ev(r, () => FND.screen), 'chronicle');
    await r.click('#dgal'); await screen(r, 'galaxy');
    await r.context().close();
    console.log('resume: page, choice, details, route, per-part places, epilogue, galaxy OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#help'); await m.waitForSelector('#dlg-help[open]');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
    await m.tap('#dlg-help [data-close]');
    await m.tap('#live'); await screen(m, 'galaxy');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await m.tap('#speeds [data-sp="0"]'); await wait(m, () => FND.session.speed === 0);
    const g0 = await ev(m, () => ({ ...FND.stage.gal.goal }));
    await touch('touchStart', [150, 450]); for (let i = 1; i <= 8; i++) await touch('touchMove', [150 + i * 10, 450 + i * 4]); await touch('touchEnd');
    await wait(m, x => FND.stage.gal.goal.x !== x, g0.x);
    // pinch with two fingers
    await touch('touchStart', [150, 450, 0]); await touch('touchStart', [150, 450, 0], [240, 450, 1]);
    for (let i = 1; i <= 8; i++) await touch('touchMove', [150 - i * 8, 450, 0], [240 + i * 8, 450, 1]);
    await touch('touchEnd');
    await wait(m, d => FND.stage.gal.goal.dist < d * 0.8, g0.dist);
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    await touch('touchStart', [150, 450]); await touch('touchMove', [190, 470]); await touch('touchCancel');
    await wait(m, () => FND.input.pts.size === 0 && !FND.input.drag);
    await m.tap('#home svg'); await wait(m, () => FND.stage.gal.goal.x === 0);
    await ev(m, () => FND.stage.gal.flyTo(2, 120));
    await m.touchscreen.tap(...await spot(m, 2)); await m.waitForSelector('#sector:not([hidden])');
    const ins = await ev(m, () => FND.session.mine.ins);
    await m.tap('#acts [data-a="0"]'); assert.equal(await ev(m, () => FND.session.mine.ins), ins - 20);
    await m.tap('#visit'); await view(m, 'orbit'); await m.tap('#land'); await m.waitForSelector('body[data-ground=down]', { state: 'attached' });
    const s0 = await ev(m, () => ({ ...FND.stage.site.goal }));
    await touch('touchStart', [150, 350]); for (let i = 1; i <= 8; i++) await touch('touchMove', [150 + i * 10, 350]); await touch('touchEnd');
    await wait(m, y => FND.stage.site.goal.yaw < y, s0.yaw);
    await touch('touchStart', [150, 350, 0]); await touch('touchStart', [150, 350, 0], [240, 350, 1]);
    for (let i = 1; i <= 8; i++) await touch('touchMove', [150 - i * 8, 350, 0], [240 + i * 8, 350, 1]);
    await touch('touchEnd');
    await wait(m, d => FND.stage.site.goal.dist < d * 0.8, s0.dist);
    await m.tap('#lzout'); await m.tap('#leaveorbit'); await view(m, 'map');
    await m.tap('#sclose'); await m.tap('#v-rad'); await view(m, 'radiant'); await projected(m);
    await m.tap('#radtoggle'); await m.tap('#whatifs button >> nth=0'); await m.waitForSelector('#rad[data-alt="1"]', { state: 'attached' });
    await m.tap('#v-map'); await view(m, 'map');
    await m.tap('#menu svg'); await m.tap('#settings2'); await m.tap('#o-assist'); assert.equal(await ev(m, () => FND.prefs.assist), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#quit'); await screen(m, 'title');
    await m.tap('#chronicle'); await screen(m, 'chronicle');
    await m.touchscreen.tap(200, 200); await wait(m, () => FND.story.cardT <= 0);
    await m.tap('#details button >> nth=1'); await m.waitForSelector('#detail:not([hidden])');
    await m.tap('#taskgo'); await view(m, 'map');
    const target = await ev(m, () => FND.chron.task.ids[0]); await ev(m, i => FND.stage.gal.flyTo(i, 120), target);
    await m.touchscreen.tap(...await spot(m, target)); await m.tap('#taskdo'); await view(m, 'scene');
    await m.tap('#next'); await m.tap('#choices button >> nth=0'); await m.waitForSelector('#outcome:not([hidden])');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => FND.stage.gfx.w === 844);
    for (const id of ['#next', '#smap', '#srad', '#smenu']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await ev(m, () => FND.launch('solo')); await screen(m, 'galaxy');
    for (const id of ['#menu', '#v-rad', '#speeds [data-sp="4"]', '#find', '#modes [data-m="tech"]']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.context().close();
    console.log('touch: scrolling, drag, pinch, cancel, select, intervene, landing, projection, settings, chronicle, landscape, offline OK');
  }

  if (want('pieces')) {
    // The seven set pieces, played with real keys, mouse and touch.
    const g = await open(desk, { offline: true });
    const T_ = (p, f) => ev(p, `(() => { const U = FND.story.trial, t = U.t; return ${f}; })()`);
    const field = p => ev(p, () => { const U = FND.story.trial; FND.lay.measure(); U.stamp = FND.lay.stamp; U.measure(); FND.frame(0); return U.F; });
    const enter = async (p, id, press = s => p.click(s)) => {
      await toPiece(p, id);
      if (await ev(p, () => !FND.chron.due)) { assert.ok(await p.isHidden('#taskgo')); await press('#choices button >> nth=0'); await p.waitForSelector('#outcome:not([hidden])'); }
      await press('#taskgo'); await p.waitForSelector(`body[data-piece=${id}]`, { state: 'attached' });
      await wait(p, () => !FND.story.trial.loading); await ev(p, () => { FND.T.trialEndSec = 0.1; });
      return field(p);
    };
    const finish = async (p, press = s => p.click(s)) => {
      await ev(p, () => { const U = FND.story.trial; for (let i = 0; i < 400 && !U.t.won; i++) U.autoplay(0.5); U.endT = Math.min(U.endT, 0.1); });
      await p.waitForSelector('#task[data-state=done]'); await press('#taskdo'); await view(p, 'scene');
      assert.ok(await p.isHidden('#field')); assert.equal(await p.getAttribute('#story', 'data-task'), 'done');
    };
    await g.click('#chronicle'); await screen(g, 'chronicle');

    let F = await enter(g, 'plan'); await view(g, 'trial');
    await g.keyboard.down('ArrowUp'); await wait(g, () => FND.story.trial.t.to < 0.4); await g.keyboard.up('ArrowUp');
    assert.equal(await T_(g, 't.dir'), 0);
    await g.mouse.move(F.x + 100, F.y + F.h * 0.8); await g.mouse.down(); await g.mouse.move(F.x + 100, F.y + F.h * 0.7); await g.mouse.up();
    assert.ok(Math.abs(await T_(g, 't.to') - 0.7) < 0.05);
    // pausing holds the piece; stepping back keeps it
    await g.click('#smenu'); const x0 = await T_(g, 't.x'); await g.waitForTimeout(300); assert.equal(await T_(g, 't.x'), x0); await g.click('#resume');
    await g.keyboard.press('Escape'); await view(g, 'scene'); await g.keyboard.press('Enter'); await view(g, 'trial');
    assert.ok(await T_(g, 't.x') >= x0);
    await finish(g); assert.match(await g.textContent('#outcome'), /Masterfully/);

    await enter(g, 'logic');
    await g.click('.clause[data-i="1"]'); assert.match(await g.textContent('#tasknote'), /Binding/);
    await g.click('.clause[data-i="0"]'); await g.keyboard.press('Digit3'); assert.equal(await T_(g, 't.struck'), 2);
    await g.click('#taskhint'); await g.click('.clause.want'); assert.equal(await T_(g, 't.struck'), 3);
    await finish(g); assert.match(await g.textContent('#outcome .after'), /Well played/);

    await enter(g, 'balance'); await view(g, 'map'); assert.ok(await g.isHidden('#tools'));
    await g.click('.realm.want'); assert.equal(await T_(g, 't.checks'), 1);
    await wait(g, () => FND.story.trial.t.best() >= 0); await g.keyboard.press('Digit' + (1 + await T_(g, 't.best()')));
    await wait(g, () => FND.story.trial.t.best() >= 0); await field(g);
    await g.mouse.click(...await T_(g, 'U.V.spots[t.best()].slice(0, 2)')); assert.equal(await T_(g, 't.checks'), 3);
    await finish(g);

    F = await enter(g, 'curse');
    await wait(g, () => FND.story.trial.t.rest <= 0);
    await ev(g, () => { const t = FND.story.trial.t; t.p = 0.1; }); await g.keyboard.press('Space'); assert.equal(await T_(g, 't.misses'), 1);
    await ev(g, () => { FND.T.curseWindowSec = 5; });
    await g.mouse.click(F.x + F.w / 2, F.y + F.h / 2); assert.equal(await T_(g, 't.i'), 1);
    await ev(g, () => { FND.story.trial.t.rest = 0.01; }); await wait(g, () => FND.story.trial.t.rest <= 0);
    await g.click('#tmain'); assert.equal(await T_(g, 't.i'), 2);
    await finish(g); assert.ok(await ev(g, () => FND.stage.space.power < 0.1 && !FND.stage.space.camPath));

    F = await enter(g, 'gold'); assert.equal(await ev(g, () => FND.stage.view), 'dio');
    await g.keyboard.down('Space'); await wait(g, () => FND.story.trial.t.v > 0.3); await g.keyboard.up('Space'); assert.equal(await T_(g, 't.on'), false);
    await g.mouse.move(F.x + 200, F.y + 200); await g.mouse.down(); assert.equal(await T_(g, 't.on'), true); await g.mouse.up(); assert.equal(await T_(g, 't.on'), false);
    await g.click('#ttoggle'); assert.equal(await T_(g, 't.on'), true); await g.keyboard.press('KeyF'); assert.equal(await T_(g, 't.on'), false);
    await ev(g, () => FND.stage.setQuality('low')); await wait(g, () => FND.stage.dio.cur?.name === 'gold' && FND.stage.dio.state.live);
    await ev(g, () => FND.stage.setQuality('min')); await wait(g, () => !!FND.stage.dio.cur);
    await finish(g);

    F = await enter(g, 'record');
    await g.click('#tmain'); assert.equal(await T_(g, 't.misses'), 1);
    await g.keyboard.down('ArrowRight'); await wait(g, () => FND.story.trial.t.pos > 0.15); await g.keyboard.up('ArrowRight');
    const K = await T_(g, 'U.V.track(U.F)');
    await g.mouse.move(K.x + K.w * 0.3, K.y); await g.mouse.down(); await g.mouse.move(K.x + K.w * 0.68, K.y, { steps: 4 }); await g.mouse.up();
    await g.keyboard.press('Enter'); assert.equal(await T_(g, 't.phase'), 1);
    F = await field(g); const [hx, hy] = await T_(g, '[t.clues[0].x, t.clues[0].y]');
    await g.mouse.click(F.x + hx * F.w, F.y + hy * F.h); await g.mouse.move(F.x + 20, F.y + 20); assert.ok(await T_(g, 't.near()?.id') === 'hand'); await g.click('#tmain');
    await finish(g);

    await enter(g, 'embargo');
    await g.click('#tbegin'); await wait(g, () => FND.story.trial.t.ships.length > 0); await field(g);
    await g.mouse.click(...await T_(g, 'Object.values(U.V.spots)[0]')); assert.equal(await T_(g, 't.recalled'), 1);
    await g.click('#taid'); assert.ok(await T_(g, 't.cool') > 0);
    await ev(g, () => { FND.story.trial.t.years = 0.61; }); await g.click('#thold'); assert.equal(await T_(g, 't.demand'), 0);
    await g.click('#taskskip'); await view(g, 'scene'); assert.match(await g.textContent('#outcome .after'), /Passed over/);
    await g.click('#smap'); await view(g, 'map'); assert.ok(await g.isVisible('#tools'));
    await g.context().close();

    // touch
    const m = await open(phone, { offline: true }), tap = s => m.tap(s);
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async sel => { const b = await m.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    await m.tap('#chronicle'); await screen(m, 'chronicle');
    F = await enter(m, 'plan', tap);
    await touch('touchStart', [F.x + 150, F.y + F.h * 0.5]); for (let i = 1; i <= 5; i++) await touch('touchMove', [F.x + 150, F.y + F.h * (0.5 - i * 0.05)]); await touch('touchEnd');
    assert.ok(await T_(m, 't.to') < 0.3);
    await touch('touchStart', await mid('[aria-label="Steer down"]')); await wait(m, () => FND.story.trial.t.dir === 1); await touch('touchEnd'); assert.equal(await T_(m, 't.dir'), 0);
    await finish(m, tap);
    F = await enter(m, 'gold', tap);
    await touch('touchStart', await mid('#tmain')); assert.equal(await T_(m, 't.on'), true); await touch('touchEnd'); assert.equal(await T_(m, 't.on'), false);
    await touch('touchStart', [F.x + 100, F.y + 100, 0]); await touch('touchStart', [F.x + 100, F.y + 100, 0], [F.x + 200, F.y + 150, 1]);
    assert.equal(await T_(m, 't.on'), true); await touch('touchCancel'); assert.equal(await T_(m, 't.on'), false);
    await finish(m, tap);
    await enter(m, 'balance', tap); await m.tap('#tbegin'); await m.tap('.realm.want'); assert.equal(await T_(m, 't.checks'), 1);
    await wait(m, () => FND.story.trial.t.best() >= 0); await field(m);
    await m.touchscreen.tap(...await T_(m, 'U.V.spots[t.best()].slice(0, 2)')); assert.equal(await T_(m, 't.checks'), 2);
    await m.tap('#taskback'); await view(m, 'scene');
    await enter(m, 'curse', tap); await ev(m, () => { FND.T.curseWindowSec = 5; FND.T.curseRestSec = 0.05; });
    for (let i = 1; i <= 3; i++) { await wait(m, () => FND.story.trial.t.rest <= 0); await m.touchscreen.tap(200, 250); assert.equal(await T_(m, 't.i'), i); }
    await finish(m, tap);
    await enter(m, 'record', tap);
    const K2 = await T_(m, 'U.V.track(U.F)'); await m.touchscreen.tap(K2.x + K2.w * 0.68, K2.y); await m.tap('#tmain');
    F = await field(m); const [mx, my] = await T_(m, '[t.clues[0].x, t.clues[0].y]');
    await m.touchscreen.tap(F.x + mx * F.w, F.y + my * F.h); assert.equal(await T_(m, 't.won'), false);
    await m.tap('#tmain'); await finish(m, tap);
    await m.context().close();

    // without its models a piece can still be played
    const n = await open({ viewport: { width: 800, height: 500 } }, { offline: true });
    await n.route(/assets\/figures\.bin/, r => r.abort());
    await n.click('#chronicle'); await enter(n, 'record'); assert.equal(await T_(n, 'U.V.flat'), true); await finish(n);
    await n.context().close();
    console.log('pieces: seven set pieces by key, mouse and touch, pause, resume, quality, fallback OK');
  }

  if (want('live')) {
    const small = { viewport: { width: 900, height: 600 } };
    const p1 = await open(small), p2 = await open(small);
    await p1.click('#live'); await wait(p1, () => FND.session?.live);
    await p2.click('#live');
    for (const p of [p1, p2]) await p.waitForSelector('#net:text("Live · 2 Speakers")');
    await wait(p1, () => !FND.session.free);
    await ev(p1, () => { FND.select(2); }); await p1.click('#acts [data-a="0"]');
    await wait(p2, () => FND.session.sim.infl[2] > 0.2 && [...FND.link.peers.values()][0]?.s === 2);
    await ev(p2, () => { FND.select(2); }); await p2.click('#acts [data-a="1"]');
    await wait(p1, () => FND.session.concord === 1);
    await ev(p1, () => { const f = FND.session.ping.bind(FND.session); FND.session.ping = (...a) => { window.sawPing = a[1]; f(...a); }; });
    await p2.click('#pingb'); await wait(p1, () => window.sawPing === 2);
    await ev(p1, () => { FND.command([6, 4, 0]); }); // refused while two are present
    assert.equal(await ev(p1, () => FND.session.free), false);
    await p2.click('#menu'); assert.match(await p2.textContent('#pausenote'), /runs on while you are away/);
    await wait(p1, () => FND.session.free);
    // the second player reads the Chronicle and sends an echo
    await p2.click('#quit'); await screen(p2, 'title'); await p2.click('#chronicle'); await wait(p2, () => FND.link.live);
    await wait(p2, () => document.getElementById('snet').textContent.includes('1 other'));
    await finishChapter(p2);
    await wait(p1, () => FND.echoes > 0); assert.match(await p1.textContent('#feed'), /in the Chronicle/);
    await p2.context().close();
    await wait(p1, () => FND.link.peers.size === 0);
    await p1.context().close();
    console.log('live: shared Galaxy, selection, concord, signal, pause, Chronicle echo OK');
  }

  if (want('voice')) {
    const v = await open(desk, { offline: true, query: '?debug&q=min&auto=1' });
    const packs = []; v.on('request', r => { const m = /assets\/voice\/(\w+)\.mp3/.exec(r.url()); if (m) packs.push(m[1]); });
    const speaking = re => wait(v, s => new RegExp(s).test(document.body.dataset.voice || ''), re);
    await v.click('#chronicle'); await speaking('^common\\.intro1');
    assert.ok(await ev(v, () => FND.story.cardT > 0), 'the card holds while the part is announced');
    await v.keyboard.press('Enter'); await speaking('^c00\\.0\\.l0');
    assert.equal(await v.locator('#lines .seg.on').count(), 1);
    assert.ok(await ev(v, () => FND.sound.ducked && FND.voice.cur.src.buffer.duration > 2));
    assert.deepEqual([...new Set(packs)].sort(), ['c00', 'common'], 'only this chapter is loaded');
    await v.click('#smenu'); await wait(v, () => !document.body.dataset.voice);
    await v.click('#resume'); await speaking('^c00\\.0\\.l0');
    assert.ok(await ev(v, () => FND.voice.cur.clip.at > 0), 'resumes mid-line');
    await v.click('#srad'); await v.waitForSelector('#subs:not([hidden])'); assert.match(await v.textContent('#subt'), /Gaal Dornick|Hari Seldon/); await v.click('#taskback'); await view(v, 'scene');
    await v.click('#taskgo'); await speaking('^c00\\.0\\.t'); assert.ok(await v.isHidden('#subs'), 'the task panel carries its own text');
    await v.click('#taskskip'); await view(v, 'scene');
    await ev(v, () => FND.voice.skip()); await wait(v, () => FND.chron.b === 1); // auto page turn
    await ev(v, () => FND.play(0, 2)); await skipCard(v); await speaking('^c00\\.2\\.l0');
    await v.click('#lines p >> nth=1'); await speaking('^c00\\.2\\.l1');
    assert.match(await v.textContent('#vwho'), /officer/i);
    await ev(v, () => FND.story.choose(FND.chron.choices.findIndex(c => c.q === 2)));
    await speaking('^c00\\.2\\.c0'); await ev(v, () => FND.voice.skip()); await speaking('^c00\\.2\\.r0\\.0');
    await v.click('#vauto'); assert.equal(await ev(v, () => FND.prefs.auto), false);
    await v.click('#vmute'); await wait(v, () => !document.body.dataset.voice && FND.prefs.voice === 0);
    await v.click('#smenu'); await v.click('#settings2'); await v.fill('#o-voice', '0.5');
    assert.equal(await ev(v, () => FND.sound.vol.voice), 0.5);
    await v.click('#dlg-settings [data-close]'); await v.click('#resume');
    await v.keyboard.press('KeyR'); await speaking('^c00\\.2\\.c0');
    // an opened detail is read, then the page picks up again
    await ev(v, () => FND.play(0, 0)); await skipCard(v); await speaking('^c00\\.0\\.l0');
    await v.click('#details button >> nth=0'); await speaking('^c00\\.0\\.d0');
    await v.click('#details button >> nth=0'); await speaking('^c00\\.0\\.l0');
    // a set piece that follows a choice is announced after its outcome, and its cast is subtitled
    await toPiece(v, 'balance'); await ev(v, () => FND.story.choose(FND.chron.choices.findIndex(c => c.q === 2)));
    await speaking('\\.r0\\.'); await ev(v, () => { FND.voice.queue = FND.voice.queue.filter(q => q.k === 't'); FND.voice.skip(); }); await speaking('\\.t\\.0');
    await v.click('#taskgo'); await v.click('#tbegin'); await speaking('\\.s_start\\.'); await v.waitForSelector('#subs:not([hidden])');
    assert.match(await v.textContent('#subt'), /each king/);
    await ev(v, () => FND.launch('solo')); await speaking('^galaxy\\.'); await v.waitForSelector('#subs:not([hidden])');
    await ev(v, () => FND.toTitle()); assert.equal(await ev(v, () => document.body.dataset.voice), '');
    await v.context().close();
    // a missing pack never blocks the story
    const x = await open({ viewport: { width: 640, height: 400 } }, { offline: true });
    await x.route(/assets\/voice\//, r => r.abort());
    await x.click('#chronicle'); await wait(x, () => FND.story.cardT <= 0 && !FND.voice.busy);
    await x.context().close();
    console.log('voice: per-chapter loading, highlight, pause, subtitles, auto, replay, volume, galaxy, failure OK');
  }

  if (want('layout')) {
    // Every panel, prompt and caption stays at an edge, on phones, tablets and desktops.
    // ENGINE=webkit runs this in Safari's engine.
    const wk = process.env.ENGINE === 'webkit' ? await webkit.launch() : null;
    const sizes = [[390, 844, 'tall'], [360, 640, 'tall'], [844, 390, 'short'], [667, 375, 'short'], [820, 1180, 'tall'], [1024, 768, 'wide'], [1180, 820, 'wide'], [1440, 900, 'wide']];
    const audit = (p, at) => ev(p, () => {
      FND.lay.measure();
      const W = innerWidth, H = innerHeight, bad = [], seen = [];
      for (const id of ['top', 'stop', 'realm', 'seats', 'feed', 'crisis', 'ending', 'cardin', 'page', 'task', 'done', 'modes', 'camctl', 'sector', 'orbitbar', 'series', 'readout', 'radpanel', 'radlegend', 'banner', 'toast', 'hint', 'subs', 'undo', 'crshow']) {
        const e = document.getElementById(id), r = e.getBoundingClientRect();
        if (!r.width || !r.height || e.classList.contains('wait') || (id === 'cardin' && e.parentNode.classList.contains('out'))) continue;
        if (r.left < W * 0.54 && r.right > W * 0.46 && r.top < H * 0.54 && r.bottom > H * 0.46) bad.push(`${id} covers the middle`);
        if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) bad.push(`${id} leaves the screen`);
        if (getComputedStyle(e).visibility !== 'hidden') seen.push(...(id === 'top' || id === 'stop' ? [...e.children].map(c => [c.id, c.getBoundingClientRect()]) : [[id, r]]));
      }
      seen.forEach(([a, A], i) => seen.slice(i + 1).forEach(([b, B]) => {
        if (Math.min(A.right, B.right) - Math.max(A.left, B.left) > 4 && Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 4) bad.push(`${a} overlaps ${b}`);
      }));
      return bad;
    }).then(bad => assert.deepEqual(bad, [], at));
    const reach = async (p, at, ...ids) => {
      for (const id of ids) {
        const ok = await ev(p, id => { const e = document.querySelector(id); e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = e.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.width >= 43 && r.height >= 43 && e.contains(hit) ? '' : `${Math.round(r.width)}x${Math.round(r.height)} under ${hit?.id || hit?.className || hit?.tagName}`; }, id);
        assert.equal(ok, '', `${at}: ${id} reachable`);
      }
    };
    for (const [width, height, lay] of wk ? sizes.filter((_, i) => [0, 2, 4, 5].includes(i)) : sizes) {
      const touch = width < 1400, at = `${width}x${height}`;
      const ctx = await (wk || browser).newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
      const p = await ctx.newPage(); p.setDefaultTimeout(45000);
      p.on('pageerror', e => errors.push(`${at}: ${e.message}`));
      await p.route(/\/(sdk|realtime)\//, r => r.abort());
      await p.goto(url + '?debug&q=min&auto=0'); await screen(p, 'title');
      await p.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important}' });
      assert.equal(await p.getAttribute('body', 'data-lay'), lay, at);
      const press = s => touch ? p.tap(s) : p.click(s);
      await reach(p, at, '#chronicle', '#live', '#solo', '#parts', '#settings');
      await press('#chronicle'); await screen(p, 'chronicle');
      await ev(p, () => { FND.story.cardT = 60; }); await audit(p, at + ' card');
      await skipCard(p); await audit(p, at + ' page'); await reach(p, at, '#taskgo', '#smenu', '#vmute');
      if (lay === 'tall') { await press('#fold'); assert.ok(await p.isHidden('#pagebody')); await press('#fold'); assert.ok(await p.isVisible('#pagebody')); }
      await press('#srad'); await view(p, 'radiant'); await audit(p, at + ' free projection'); await reach(p, at, '#smenu', '#srad', '#radtoggle', '#taskback');
      await press('#taskback'); await view(p, 'scene');
      await press('#taskgo'); await view(p, 'map'); await audit(p, at + ' task'); await reach(p, at, '#taskhint', '#taskskip', '#taskback');
      await press('#taskskip'); await view(p, 'scene'); await press('#next');
      await ev(p, () => FND.voice.stop()); await press('#choices button >> nth=0'); await p.waitForSelector('#outcome:not([hidden])'); await audit(p, at + ' outcome'); await reach(p, at, '#next');
      await ev(p, () => { FND.play(16, 5); FND.story.endCard(); FND.story.enter('radiant'); }); await audit(p, at + ' projection task'); await reach(p, at, '#taskdo', '#radtoggle');
      for (const id of ['plan', 'logic', 'balance', 'curse', 'gold', 'record', 'embargo']) {
        await toPiece(p, id);
        await ev(p, () => { const c = FND.chron; if (!c.due) FND.story.choose(0); FND.voice.stop(); });
        await audit(p, `${at} ${id} page`); await reach(p, `${at} ${id}`, '#taskgo');
        await ev(p, async () => { FND.story.enter(FND.chron.due.view); await FND.story.trial.ready; FND.voice.stop(); });
        const controls = async when => {
          await audit(p, `${at} ${id} ${when}`);
          const n = await ev(p, () => [...document.querySelectorAll('#trial button')].filter(b => (delete b.dataset.n, true)).filter(b => b.getClientRects().length).map((b, i) => (b.dataset.n = i, i)).length);
          assert.ok(n > 0, `${at} ${id} ${when} has controls`);
          await reach(p, `${at} ${id} ${when}`, ...Array.from({ length: n }, (_, i) => `#trial [data-n="${i}"]`), '#taskskip', '#taskback');
          // Whatever must be touched on the field lies clear of the panels.
          const hidden = await ev(p, () => {
            const U = FND.story.trial, t = U.t, G = FND.stage.gal, F = (FND.lay.measure(), U.measure(), U.F);
            G.offsetX = G.tx || 0; G.offsetY = G.ty || 0; G.update(0, true); FND.frame(0);
            const pts = U.P.view === 'map' ? U.task.at.map(i => { const q = U.V.at(i); return [q.x, q.y]; })
              : U.id === 'curse' ? [0, 1, 2, 3, 4].map(i => U.hull(i)) : U.id === 'record' ? t.clues.map(c => [F.x + c.x * F.w, F.y + c.y * F.h]) : [];
            return pts.filter(([x, y]) => document.elementFromPoint(x, y)?.id !== 'field').map(q => q.map(Math.round).join(','));
          });
          assert.deepEqual(hidden, [], `${at} ${id} ${when}: targets in the open`);
        };
        await controls('start');
        await ev(p, () => {
          const U = FND.story.trial; U.act('begin');
          if (U.id === 'record') U.autoplay(); if (U.id === 'embargo') U.t.years = 0.61;
          U.t.tell('A smuggler reached Korell with spare parts, and the Council grumbled about it.'); U.update(0.02);
          document.getElementById('subt').textContent = 'Attack them, Mallow! The people demand action!'; document.getElementById('subs').hidden = false;
        });
        await controls('play');
        await ev(p, () => { document.getElementById('subs').hidden = true; const U = FND.story.trial; for (let i = 0; i < 400 && !U.t.won; i++) U.autoplay(0.5); FND.voice.stop(); U.endT = 0.01; U.update(0.02); FND.voice.stop(); });
        await audit(p, `${at} ${id} won`); await reach(p, `${at} ${id} won`, '#taskdo');
        await ev(p, () => FND.story.leaveTask());
      }
      await ev(p, () => FND.play(16, 5)); await finishChapter(p);      await ev(p, () => FND.story.leaveTask()); await finishChapter(p); await audit(p, at + ' summary'); await reach(p, at, '#dnext', '#dquit');
      await ev(p, () => { FND.launch('solo'); document.getElementById('subt').textContent = 'The exiles have landed on Terminus. Guide the Foundation through a thousand years of night.'; document.getElementById('subs').hidden = false; });
      await audit(p, at + ' galaxy'); await reach(p, at, '#menu', '#v-rad', '#speeds [data-sp="0"]', '#find', '#modes [data-m="tech"]', '#realmhead');
      await ev(p, () => { document.getElementById('subs').hidden = true; FND.command([6, 0, 0]); for (let i = 0; i < 6; i++) FND.hud.push(i, 'Anacreon stirs against the Empire and crowns a king.', 'revolt', 2); });
      await audit(p, at + ' feed');
      if (lay !== 'wide') { await press('#realmhead'); await audit(p, at + ' doctrines'); await reach(p, at, '#doctrines [data-d="2"]', '#realmhead'); await press('#realmhead'); }
      await press('#find'); await p.waitForSelector('#sector:not([hidden])'); await audit(p, at + ' sector'); await reach(p, at, '#acts [data-a="0"]', '#visit', '#sclose');
      await press('#acts [data-a="0"]'); await p.waitForSelector('#undo:not([hidden])'); await audit(p, at + ' undo'); await reach(p, at, '#undo');
      await press('#visit'); await view(p, 'orbit'); await audit(p, at + ' orbit'); await reach(p, at, '#leaveorbit', '#land');
      await press('#land'); await p.waitForSelector('body[data-ground=down]', { state: 'attached' }); await audit(p, at + ' surface'); await reach(p, at, '#leaveorbit', '#land', '#lzin', '#lzout'); await press('#leaveorbit');
      await press('#v-rad'); await view(p, 'radiant'); await audit(p, at + ' projection');
      await ev(p, () => FND.rui.fold(false)); await audit(p, at + ' projection panel');
      await press('#v-map'); await view(p, 'map');
      await ev(p, () => { FND.Sim.advanceCanon(FND.session.sim, 49); FND.session.sim.manual = true; FND.session.c.speed = 4; });
      await p.waitForSelector('#crisis:not([hidden])'); await audit(p, at + ' crisis'); await reach(p, at, '#cropts button', '#crfore', '#crhide');
      await press('#crhide'); await p.waitForSelector('#crshow:not([hidden])'); await audit(p, at + ' hidden crisis'); await reach(p, at, '#crshow');
      await press('#menu'); await reach(p, at, '#resume', '#quit'); await press('#resume');
      await ev(p, () => { FND.command([2, 0, 0]); for (let i = 0; i < 130; i++) FND.session.sim.own[i] = 1; FND.session.c.speed = 4; });
      await p.waitForSelector('#ending:not([hidden])'); await audit(p, at + ' ending'); await reach(p, at, '#enext', '#equit');
      await ctx.close();
    }
    await wk?.close();
    console.log(`layout: edges only and controls in reach on phones, tablets and desktop (${wk ? 'webkit' : 'chromium'}) OK`);
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await q.click('#settings'); await q.selectOption('#o-quality', 'low');
    await wait(q, () => FND.stage.level === 'low'); await q.selectOption('#o-quality', 'medium');
    await wait(q, () => FND.stage.level === 'medium'); await q.click('#dlg-settings [data-close]');
    await q.click('#solo'); await screen(q, 'galaxy'); await q.waitForTimeout(1000);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('render')) {
    // The lit renderer on a tier with every pass enabled: each effect must visibly change the frame.
    const g = await open({ viewport: { width: 320, height: 180 } }, { query: '?trailer=1&q=medium' });
    g.setDefaultTimeout(120000); await wait(g, () => window.__TRAILER__);
    const out = await ev(g, async () => {
      const A = window.__TRAILER__, st = A.stage, G = st.gfx, gl = G.r.getContext();
      const grab = () => { A.step(0); const b = new Uint8Array(G.pw * G.ph * 4); gl.readPixels(0, 0, G.pw, G.ph, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
      const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length / 4) / 3; };
      const mean = a => { let s = 0; for (let i = 0; i < a.length; i += 4) s += a[i] + a[i + 1] + a[i + 2]; return s / (a.length / 4) / 3; };
      G.look.grain = 0;
      await A.setup({ kind: 'site', shot: { kind: 'desert', seed: 4, sky: 'haze', flip: 1, realm: 'kingdom', tech: 0.3 } });
      const S = st.site, fx = S.fx, u = S.light.u, res = {};
      S.camPath = c => { c.position.set(6, 2.2, 24); c.lookAt(0, 2, 0); }; S.focus = 12;
      S.aperture = 1.5; grab(); const base = grab(); res.mean = mean(base); res.same = diff(base, grab());
      const without = (k, off, on) => { off(); res[k] = diff(base, grab()); on(); };
      for (const k of ['ao', 'contact', 'fog', 'vol']) { const v = fx[k]; without(k, () => fx[k] = 0, () => fx[k] = v); }
      without('dof', () => st.opts.dof = 0, () => st.opts.dof = 1);
      for (const k of ['uBounceC', 'uRimC', 'uAmb']) { const v = u[k].value.clone(); without(k, () => u[k].value.setScalar(0), () => u[k].value.copy(v)); }
      for (const k of ['uGrime', 'uDust']) { const v = u[k].value.w; without(k, () => u[k].value.w = 0, () => u[k].value.w = v); }
      const mats = new Set(); S.scene.traverse(o => { if (o.material?.defines?.POM) mats.add(o.material); });
      const set = d => mats.forEach(m => { Object.assign(m.defines, d); m.needsUpdate = true; });
      const pom = G.q.pom; without('pom', () => set({ POM: 0 }), () => set({ POM: pom }));
      without('shadow', () => set({ PCF: 0 }), () => set({ PCF: G.q.pcf }));
      await A.setup({ kind: 'space', shot: { space: 'trade', kind: 'terra' } }); grab(); res.space = mean(grab()); res.lit = !!G.fx;
      await A.setup({ kind: 'dio', shot: { name: 'gold' } }); grab(); const idle = grab(); res.gold = mean(idle);
      Object.assign(st.dio.state, { live: true, power: 0.6, fill: 0.5 }); res.powered = diff(idle, grab());
      await A.setup({ kind: 'dio', shot: { name: 'record', pos: 0.1 } }); grab(); const early = grab(); res.record = mean(early);
      Object.assign(st.dio.state, { pos: 0.68, glint: 1 }); res.moved = diff(early, grab());
      await A.setup({ kind: 'story', chapter: 9 }); res.story = A.state().stage;
      return res;
    });
    assert.ok(out.mean > 30 && out.mean < 220, JSON.stringify(out)); assert.ok(out.same < 0.5, JSON.stringify(out));
    for (const k of ['ao', 'contact', 'fog', 'vol', 'dof', 'uBounceC', 'uRimC', 'uAmb', 'uGrime', 'uDust', 'pom', 'shadow']) assert.ok(out[k] > 0.02, `${k} has no visible effect: ${JSON.stringify(out)}`);
    assert.ok(out.space > 5 && out.lit); assert.equal(out.story, 'site');
    assert.ok(out.gold > 20 && out.gold < 220 && out.record > 15 && out.record < 220 && out.powered > 0.3 && out.moved > 0.3, JSON.stringify(out));
    await g.context().close();
    // quality and depth of field change under a landed player; a failed load returns to orbit
    const q = await open({ viewport: { width: 480, height: 270 } }, { offline: true });
    await q.click('#settings'); await q.fill('#o-dof', '0'); await q.click('#dlg-settings [data-close]');
    await ev(q, () => { FND.launch('solo'); FND.command([6, 0, 0]); FND.select(1); FND.toggleLand(); });
    await q.waitForSelector('body[data-ground=down]', { state: 'attached' });
    assert.equal(await ev(q, () => FND.stage.gfx.dof), 0);
    await ev(q, () => { FND.session.sim.embargo[1] = 999; FND.ground.t = 0; });
    await wait(q, () => FND.stage.site.cur.P.d.embargo === true);
    await ev(q, () => FND.stage.setQuality('low')); await wait(q, () => FND.stage.site.cur?.key.endsWith('low') && FND.stage.view === 'site');
    await ev(q, () => { FND.setView('map'); FND.stage.site.reset(); });
    await q.route(/assets\/pbr\/(?!hull|trim|wear|decals|env_space)/, r => r.abort());
    await ev(q, () => { FND.select(40); FND.toggleLand(); });
    await wait(q, () => FND.stage.view === 'orbit' && !document.body.dataset.ground);
    await q.context().close();
    console.log('render: relief, shadows, occlusion, fog, volumetrics, lens, bounce, rim, weathering, rebuild, quality, failure OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__; await A.setup({ kind: 'map', year: 100, seed: 4, speed: 20, hud: true });
      A.act(0, A.Sim.frontier(A.app.sim())); A.skip(2); A.step(1 / 60);
      const s = A.state(), cues = A.cues().map(c => c.name);
      await A.setup({ kind: 'radiant', year: 100, runs: 3 }); A.step(1 / 60); const r = A.state();
      await A.setup({ kind: 'plate', plate: 'court' }); A.step(1 / 60); const pl = A.state();
      await A.setup({ kind: 'story', chapter: 14, hud: true }); A.step(1 / 60);
      return { s, cues, r, pl, t: A.state() };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.s.year >= 139); assert.equal(one.r.stage, 'radiant'); assert.equal(one.pl.stage, 'plate'); assert.equal(one.t.stage, 'plate');
    assert.deepEqual(one, two); assert.deepEqual(net, []);
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
