// Real keyboard, mouse and multi-touch input, recorded voices, two live profiles, saves,
// offline play, layout on phones, tablets and desktop, WebKit and deterministic capture.
// ONLY=desk,touch,... picks sections. TOA_SHOTS=dir keeps a picture of every layout.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
const { chromium, webkit, devices } = createRequire(import.meta.url)('playwright-core');
const url = process.env.TOA_URL ?? 'http://localhost:8766/games/tomb-of-annihilation/';
const only = process.env.ONLY, live = !!process.env.TOA_SMOKE; // smoke runs publish no scores
const mute = !!process.env.TOA_MUTE; // before the voices are packed
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } }, small = { viewport: { width: 800, height: 450 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg) => p.waitForFunction(fn, arg);
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const want = k => !only || only.split(',').includes(k);
async function open(opts = desk, { offline = false, query = '?debug&q=min', every = 6 } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) {
    await screen(p, 'title'); await wait(p, () => window.TOA);
    // software rendering is slow: keep the simulation and camera running, draw every few frames
    if (every > 1) await ev(p, n => { const R = TOA.view.R, draw = R.render.bind(R); let i = 0; R.render = (...a) => { if (i++ % n === 0) draw(...a); }; }, every);
  }
  return p;
}
const mode = (p, m, site) => wait(p, ([m, site]) => window.TOA?.screen === 'play' && TOA.game?.mode === m && (!site || TOA.game.S.site === site) && document.getElementById('hud').dataset.mode === m && !TOA.game.events.length, [m, site]);
const go = async (p, site, o = {}) => {
  await ev(p, ([site, o]) => { const S = TOA.R.startAt(site, { ...TOA.R.defaultHero(), ...o.hero }, 5); if (!o.enter) S.done[site + '.enter'] = 1; if (o.lvl) TOA.R.setLevel(S, o.lvl); Object.assign(S.flags, { camped: 1, hagmark: 1 }); S.campDay = 0; TOA.launch(S); }, [site, o]);
  await mode(p, o.enter ? 'talk' : 'walk', site); await ev(p, () => { TOA.game.auto = false; });
};
const stage = (p, body) => ev(p, body => { const g = TOA.game; g.converse(g.site, { id: 'test', body }, { loose: true }); }, body);
const clear = async p => { await ev(p, () => { const g = TOA.game; for (let i = 0; i < 100 && g.mode === 'talk'; i++) { if (g.talk.opts) g.choose(g.talk.opts.find(o => !o.poor).i); else { g.talk.wait = null; g.advance(true); } } }); };
const ASK = [{ w: 'tamsin', v: 'none', t: 'Which way?', m: 'calm' }, { c: [{ l: 'Left', fx: '+left', ok: [] }, { l: 'Right', fx: '+right', ok: [] }] }];
const speaking = p => mute || wait(p, () => TOA.game.talk?.line && TOA.sound.voices.now?.src && TOA.sound.voices.now.v === TOA.game.talk.line.v);
const line = p => wait(p, () => TOA.game.talk?.line && TOA.game.talk.t > 0.3 && !document.getElementById('talk').hidden);
const near = (p, id) => ev(p, id => { const g = TOA.game, sp = g.open.find(s => (id ? s.id === id : !s.exit)); Object.assign(g.p, g.L.approach(sp, g.p)); TOA.view.snap = true; return sp.id; }, id);
const trial = async (p, id, board) => { await stage(p, [{ play: id }]); await mode(p, 'trial'); if (!board) { await p.waitForSelector('#card[data-kind=intro]:not([hidden])'); } };
const done = async p => { await ev(p, () => TOA.game.finishTrial('skip')); await mode(p, 'walk'); };
const holdNote = p => ev(p, () => { const T = TOA.game.trial.tr, n = T.notes[0], step = T.step.bind(T); T.step = (dt, i) => { if (!n.done) T.t = n.t; step(dt, i); }; });
const frames = p => ev(p, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
// Screen point of a battle cell, once the camera rests.
const cell = async (p, pick) => {
  await wait(p, () => TOA.game.myTurn && document.body.dataset.turn === 'mine');
  await ev(p, () => { TOA.view.snap = true; }); await frames(p);
  return ev(p, pick => {
    const g = TOA.game, F = g.fight, B = F.B, u = B.cur;
    let c;
    if (pick === 'move') c = [...B.reach(u).values()].filter(c => c.c === 2 && !B.units.some(o => Math.abs(o.x - c.x) <= 1 && Math.abs(o.y - c.y) <= 1)).pop() || [...B.reach(u).values()].filter(c => c.c === 1).pop();
    else c = B.alive(1).find(f => g.plan(f)) || B.alive(1)[0];
    const w = g.L.cellPos(c.x, c.y), s = TOA.view.project(w.x, pick === 'move' ? 0 : 0.8, w.z);
    return { x: s.x, y: s.y, cx: c.x, cy: c.y, uid: u.uid };
  }, pick);
};
const bring = p => ev(p, () => { const g = TOA.game, F = g.fight, B = F.B, u = B.cur, f = B.alive(1)[0]; B.blocks.clear(); const c = [[1, 0], [1, 1], [1, -1], [0, 1], [0, -1]].map(([i, j]) => ({ x: u.x + i, y: u.y + j })).find(c => B.free(c.x, c.y)); Object.assign(f, c); Object.assign(F.units[f.uid], g.L.cellPos(c.x, c.y)); u.hit = 100; f.hp = F.units[f.uid].hp = 1; });
const slay = (p, side = 1) => ev(p, side => { const g = TOA.game, B = g.fight.B; for (const u of B.alive(side)) { u.saved = true; B.hurt(u, 99999, B.alive(1 - side)[0], 'fire'); } B.check(); g.pull(); }, side);

try {
  if (want('desk')) {
    const a = await open();
    const packs = []; a.on('request', r => { const m = /voice\/(\w+)\.bin/.exec(r.url()); if (m) packs.push(m[1]); });
    assert.equal(await ev(a, () => !!TOA.sound.c), false, 'no audio before a gesture');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.5'); await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    assert.deepEqual(packs, [], 'voices load only with their chapter');

    // making a hero
    await a.click('#m-solo'); await a.click('#play'); await screen(a, 'create');
    await a.fill('#heroname', 'Wren'); await a.click('[data-k="gender:woman"]'); await a.click('[data-k="pr:she/they"]');
    await a.click('[data-tab=calling]'); await a.click('[data-k="cls:paladin"]'); await a.click('[data-k="race:tiefling"]');
    await a.click('[data-tab=look]'); await a.click('[data-k="hair:afro"]'); await wait(a, () => TOA.view.model);
    assert.match(await a.textContent('#csum'), /Wren \(she\/they\) · Tiefling Paladin/);
    await a.click('#cgo'); await mode(a, 'talk', 'manor');
    assert.equal(await a.textContent('#net'), 'Solo'); assert.equal(await ev(a, () => TOA.view.opts.shake), 0);
    await wait(a, () => TOA.sound.c?.state === 'running' && TOA.sound.cur && Math.abs(TOA.sound.voice.gain.value - 0.55) < 0.02);

    // the voice speaks, the subtitle matches and the story moves on by itself
    await speaking(a);
    if (!mute) {
      assert.ok(packs.includes('port') && !packs.includes('green'));
      assert.ok(await ev(a, () => Math.abs(TOA.sound.voices.now.src.buffer.duration - TOA.sound.voices.len(TOA.game.talk.line)) < 0.3), 'the recording is whole');
      assert.ok(await ev(a, () => Math.abs(TOA.game.talk.dur - TOA.sound.voices.len(TOA.game.talk.line) - TOA.T.lineGapS) < 1e-6));
    }
    assert.ok(await ev(a, () => document.getElementById('talktext').textContent === TOA.game.talk.line.t));
    const n0 = await ev(a, () => { TOA.game.talk.t = TOA.game.talk.dur; return TOA.game.talk.n; });
    await wait(a, n => TOA.game.talk.n > n, n0); await speaking(a);
    await a.click('#autobtn'); assert.equal(await ev(a, () => TOA.game.auto), false);
    await line(a); const n1 = await ev(a, () => TOA.game.talk.n);
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    assert.equal(await ev(a, () => TOA.sound.voices.speaking), false, 'pausing silences the voice');
    await a.fill('#qvoice', '0.8'); assert.equal(await ev(a, () => TOA.prefs.voice), 0.8);
    const frozen = await ev(a, () => TOA.game.t); await a.waitForTimeout(300); assert.equal(await ev(a, () => TOA.game.t), frozen);
    await a.click('#resume'); await screen(a, 'play'); await speaking(a);
    await a.keyboard.press('Space'); await wait(a, n => TOA.game.talk.n > n, n1);
    await a.keyboard.press('KeyX'); await a.waitForSelector('#choices button');
    await a.keyboard.press('Digit1'); await wait(a, () => !TOA.game.talk.opts && TOA.game.S.traits.kind === 1);
    await a.keyboard.press('KeyX'); await mode(a, 'talk', 'harbor'); await a.keyboard.press('KeyX'); await mode(a, 'walk', 'harbor');

    // walking, looking, talking
    const p0 = await ev(a, () => ({ x: TOA.game.p.x, z: TOA.game.p.z }));
    await a.keyboard.down('KeyW'); await wait(a, p => Math.hypot(TOA.game.p.x - p.x, TOA.game.p.z - p.z) > 0.6, p0); await a.keyboard.up('KeyW');
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, () => Math.abs(TOA.view.yaw) > 0.2);
    await a.mouse.click(640, 500); await wait(a, () => TOA.game.route || TOA.game.mode === 'talk');
    await near(a, 'volo'); await a.waitForSelector('#prompt:not([hidden])');
    await a.keyboard.press('KeyE'); await mode(a, 'talk'); await a.keyboard.press('KeyX');
    await a.click('#choices button >> nth=0'); await wait(a, () => !TOA.game.talk?.opts); await clear(a); await mode(a, 'walk');

    // company, journal, trade
    await a.keyboard.press('KeyJ'); await a.click('[data-k=sable]'); assert.ok(await ev(a, () => TOA.game.S.active.includes('sable')));
    await a.click('[data-tab=bonds]'); assert.equal(await a.locator('#sheetbody .member').count(), 5);
    await a.click('[data-tab=journal]'); await a.waitForSelector('#sheetbody .entry');
    if (!mute) { await a.click('#sheetbody .entry button >> nth=0'); await wait(a, () => TOA.sound.voices.now?.src); }
    await a.keyboard.press('Escape'); await mode(a, 'walk');
    await a.keyboard.press('KeyM'); await a.click('[data-go=market]'); await mode(a, 'talk', 'market'); await clear(a); await mode(a, 'walk');
    await ev(a, () => { const g = TOA.game; g.visit(g.open.find(s => s.id === 'shop')); }); await clear(a); await mode(a, 'menu');
    const sup = await ev(a, () => TOA.game.S.sup); await a.click('[data-buy=sup]'); assert.equal(await ev(a, () => TOA.game.S.sup), sup + 5);
    await a.click('#sheetclose'); await mode(a, 'walk');

    // the dinosaur race, a failure, a retry
    await trial(a, 'race easy'); await a.click('#cgo2'); await wait(a, () => TOA.game.trial.tr.t > 1.3);
    await a.keyboard.press('KeyD'); await wait(a, () => TOA.game.trial.tr.lane === 1);
    await a.keyboard.press('Space'); await wait(a, () => TOA.game.trial.tr.h > 0);
    await ev(a, () => TOA.game.trial.tr.lose('Test failure')); await a.waitForSelector('#card.lost:not([hidden])');
    await a.click('#cgo2'); await wait(a, () => TOA.game.trial.tries === 1); await a.click('#cgo2');
    await a.click('#pause'); await a.click('#skipnow'); await mode(a, 'walk', 'market');

    // battle by mouse and keys
    await go(a, 'mezro', { lvl: 3 });
    if (!mute) await wait(a, () => TOA.sound.voices.live.has('green'));
    await stage(a, [{ fight: 'zombie zombie' }]); await mode(a, 'fight');
    let c = await cell(a, 'move'); await a.mouse.click(c.x, c.y);
    await wait(a, c => { const u = TOA.game.fight.B.units[c.uid]; return u.x === c.cx && u.y === c.cy && TOA.game.myTurn; }, c);
    await a.keyboard.press('KeyZ'); await wait(a, c => { const u = TOA.game.fight.B.units[c.uid]; return (u.x !== c.cx || u.y !== c.cy) && TOA.game.myTurn; }, c);
    await a.click('[data-ab=guard]'); await wait(a, c => !TOA.game.fight.B.units[c.uid].act, c);
    await wait(a, () => TOA.game.myTurn); await a.keyboard.press('KeyF'); await wait(a, c => TOA.game.fight.B.cur.uid !== c.uid, c);
    await wait(a, () => TOA.game.myTurn); await bring(a); c = await cell(a, 'foe');
    await a.mouse.move(c.x, c.y); await wait(a, () => /to hit/.test(document.getElementById('tip').textContent));
    await a.mouse.click(c.x, c.y); await wait(a, () => TOA.game.fight.B.kills === 1); await a.waitForSelector('#log div');
    await slay(a); await a.waitForSelector('#card[data-kind=won]:not([hidden])'); await a.click('#cgo2'); await mode(a, 'walk');
    assert.equal(await ev(a, () => TOA.game.S.stats.fights), 1);
    await stage(a, [{ fight: 'zombie' }]); await wait(a, () => TOA.game.myTurn); await slay(a, 0);
    await a.click('#calt1'); await mode(a, 'walk');

    // camp
    await a.keyboard.press('KeyC'); await wait(a, () => TOA.game.kind === 'camp'); await mode(a, 'walk');
    await a.click('[data-mate=bram]'); await mode(a, 'menu'); await a.click('#camptalk'); await mode(a, 'talk'); await speaking(a); await clear(a); await mode(a, 'walk');
    await a.click('[data-mate=dengo]'); await a.click('[data-act=gift]'); await a.click('[data-gift=tej]'); await mode(a, 'walk');
    assert.equal(await ev(a, () => TOA.game.S.camp.left), 1); await a.waitForSelector('#bark.on');
    await a.click('#leave'); await wait(a, () => TOA.game.kind === 'site'); await mode(a, 'walk');

    // challenges
    await trial(a, 'ritual'); await a.click('#cgo2'); await holdNote(a); await a.keyboard.press('Space'); await wait(a, () => TOA.game.trial.tr.got === 1); await done(a);
    await trial(a, 'climb'); await a.click('#cgo2'); await wait(a, () => TOA.game.trial.tr.t > 1); await a.keyboard.down('KeyD'); await wait(a, () => TOA.game.trial.tr.vel > 0.3); await a.keyboard.up('KeyD'); await done(a);
    await trial(a, 'path ijin', true); await a.click(`[data-i="${await ev(a, () => TOA.game.trial.tr.answer())}"]`); await a.click('#p-undo'); await wait(a, () => !TOA.game.trial.tr.trail.length);
    await a.click('#p-hint'); await a.waitForSelector('.cell.hint'); await a.click('#p-skip'); await mode(a, 'walk');
    await trial(a, 'maze', true); const k = await ev(a, () => { const t = TOA.game.trial.tr; return t.answer() - t.at === 1 ? 'ArrowRight' : 'ArrowDown'; }); await a.keyboard.press(k); await wait(a, () => TOA.game.trial.tr.at !== 12); await done(a);
    await trial(a, 'keys', true); await a.keyboard.press(`Digit${1 + await ev(a, () => TOA.game.trial.tr.answer())}`); await mode(a, 'walk');
    await trial(a, 'flight'); await a.click('#cgo2');
    await a.keyboard.down('KeyD'); await wait(a, () => TOA.game.trial.tr.x > 3); await a.keyboard.up('KeyD');
    await a.keyboard.down('Space'); await wait(a, () => TOA.game.trial.tr.soaring); await a.keyboard.up('Space'); await done(a);

    // travel, chapters, the end
    await a.click('#b-map'); await a.click('[data-dest=firefinger]'); await a.click('#travel'); await wait(a, () => TOA.game.mode === 'talk' && (TOA.game.kind === 'enc' || TOA.game.S.site === 'firefinger'));
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#chapters'); await screen(a, 'select'); assert.equal(await a.locator('#chaplist li').count(), 8);
    await a.click('[data-ch=tomb3]'); await a.click('[data-site=level6]'); await a.click('#cgo'); await mode(a, 'talk', 'level6');
    await go(a, 'epilogue', { enter: true }); await ev(a, () => { TOA.game.S.flags.won = 1; }); await clear(a); await screen(a, 'ending');
    await a.click('#ehome'); await screen(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title'); await wait(a, () => /curse broken 1/.test(document.getElementById('record').textContent));
    await a.context().close();
    console.log('desktop: creation, voices, settings, dialogue, movement, journal, trade, race, retry, battle, camp, challenges, travel, chapters, ending OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#help'); await m.waitForSelector('#dlg-help[open]');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]);
    await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
    await m.waitForTimeout(300); await touch('touchEnd'); // rest before lifting, so the next tap is not spent stopping a fling
    await m.tap('#dlg-help [data-close]'); await m.waitForSelector('#dlg-help:not([open])', { state: 'attached' });
    await m.tap('#play'); await screen(m, 'create');
    await m.tap('#heroname'); await m.fill('#heroname', ''); await m.keyboard.type('Sol'); await m.tap('[data-k="gender:agender"]');
    await m.tap('#cgo'); await mode(m, 'talk', 'manor'); assert.equal(await ev(m, () => TOA.game.S.hero.name), 'Sol');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await speaking(m); await ev(m, () => { TOA.game.auto = false; });
    await line(m); const i0 = await ev(m, () => TOA.game.talk.n);
    await m.tap('#next'); await wait(m, i => TOA.game.talk.n > i, i0);
    await line(m); await m.tap('#skiptalk'); await m.tap('#choices button >> nth=0'); await wait(m, () => !TOA.game.talk.opts);

    await go(m, 'mezro', { lvl: 3 });
    const p0 = await ev(m, () => ({ x: TOA.game.p.x, z: TOA.game.p.z }));
    // walk and turn the view at once
    await touch('touchStart', [80, 740]); await touch('touchMove', [80, 720]); await touch('touchMove', [80, 690]);
    await touch('touchStart', [80, 690], [330, 450, 1]); for (let x = 320; x > 220; x -= 15) await touch('touchMove', [80, 690], [x, 450, 1]);
    await wait(m, p => Math.hypot(TOA.game.p.x - p.x, TOA.game.p.z - p.z) > 0.5 && Math.abs(TOA.view.yaw) > 0.2, p0);
    await touch('touchEnd'); await wait(m, () => TOA.input.touch.x === 0 && TOA.input.touch.y === 0);
    await touch('touchStart', [90, 700]); await touch('touchMove', [120, 650]); await touch('touchCancel');
    await wait(m, () => TOA.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    await near(m); await m.tap('#prompt'); await wait(m, () => TOA.game.mode !== 'walk'); await m.waitForSelector('#touch', { state: 'hidden' });
    await go(m, 'mezro', { lvl: 3 });

    await stage(m, [{ fight: 'zombie zombie' }]); await mode(m, 'fight');
    let c = await cell(m, 'move'); await m.touchscreen.tap(c.x, c.y);
    await wait(m, c => { const u = TOA.game.fight.B.units[c.uid]; return u.x === c.cx && u.y === c.cy && TOA.game.myTurn; }, c);
    await m.tap('#f-undo'); await wait(m, () => TOA.game.myTurn && !TOA.game.fight.undo);
    await bring(m); c = await cell(m, 'foe'); await m.touchscreen.tap(c.x, c.y); await wait(m, () => TOA.game.fight.B.kills === 1);
    await wait(m, () => TOA.game.myTurn); await m.tap('#f-end'); await wait(m, c => TOA.game.fight.B.cur.uid !== c.uid, c);
    await slay(m); await m.tap('#cgo2'); await mode(m, 'walk');

    await trial(m, 'run'); await m.tap('#cgo2'); await wait(m, () => TOA.game.trial.tr.t > 1.3);
    await touch('touchStart', await mid('#t-left')); await touch('touchEnd'); await wait(m, () => TOA.game.trial.tr.lane === -1);
    await touch('touchStart', [150, 400]); await touch('touchMove', [200, 400]); await touch('touchMove', [240, 400]); await touch('touchEnd'); await wait(m, () => TOA.game.trial.tr.lane === 0);
    await touch('touchStart', await mid('#t-act')); await touch('touchEnd'); await wait(m, () => TOA.game.trial.tr.h > 0); await done(m);
    await trial(m, 'ritual'); await m.tap('#cgo2'); await holdNote(m);
    await touch('touchStart', [195, 400]); await touch('touchEnd'); await wait(m, () => TOA.game.trial.tr.got === 1); await done(m);
    await trial(m, 'beams'); await m.tap('#cgo2'); await wait(m, () => TOA.game.trial.tr.t > 1);
    await touch('touchStart', await mid('#t-right')); await wait(m, () => TOA.game.trial.tr.vel > 0.3); await touch('touchEnd'); await done(m);
    await trial(m, 'flight'); await m.tap('#cgo2');
    const act = await mid('#t-act', 1);
    await touch('touchStart', [90, 700]); await touch('touchMove', [110, 700]); await touch('touchMove', [140, 700]);
    await touch('touchStart', [140, 700], act);
    await wait(m, () => TOA.game.trial.tr.x > 3 && TOA.game.trial.tr.soaring);
    assert.equal(await m.getAttribute('#t-act', 'aria-pressed'), 'true');
    await touch('touchEnd'); await wait(m, () => TOA.input.touch.x === 0 && !TOA.input.touch.held.size);
    assert.equal(await ev(m, () => visualViewport.scale), 1); await done(m);
    await trial(m, 'logic wongo', true); await m.tap(`[data-i="${await ev(m, () => TOA.game.trial.tr.answer())}"]`); await mode(m, 'walk');

    await m.tap('#b-camp'); await wait(m, () => TOA.game.kind === 'camp'); await mode(m, 'walk');
    await m.tap('[data-mate=ione]'); await m.tap('[data-act=stars]'); await mode(m, 'walk'); await m.tap('#leave'); await wait(m, () => TOA.game.kind === 'site'); await mode(m, 'walk');
    await m.tap('#b-map'); await m.tap('[data-dest] >> nth=0'); await m.waitForSelector('#travel'); await m.tap('#sheetclose');
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invertFly'); assert.equal(await ev(m, () => TOA.prefs.invertFly), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => TOA.hud.w === 844);
    for (const id of ['#b-map', '#pause', '#b-party']) { const [x, y] = await mid(id); assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`); }
    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    assert.equal(await m.textContent('#playlabel'), 'Continue');
    await m.tap('#chapters'); await m.tap('[data-ch=fane]'); await m.tap('#chapgo'); await m.tap('#cgo'); await mode(m, 'talk', 'fane');
    await m.context().close();
    console.log('touch: scrolling, text entry, dialogue, walk+look, battle, lanes, rhythm, balance, steer+soar, puzzle, camp, map, settings, landscape, offline OK');
  }

  if (want('layout')) {
    // Every kind of play on phones, tablets and desktop: words keep to the edges and controls stay reachable.
    const shots = process.env.TOA_SHOTS, faults = new Set();
    const audit = () => {
      const W = innerWidth, H = innerHeight, out = [], $ = id => document.getElementById(id);
      const seen = e => e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
      const box = e => e.getBoundingClientRect();
      const hit = (a, b, m = 2) => a.left < b.right - m && b.left < a.right - m && a.top < b.bottom - m && b.top < a.bottom - m;
      const name = e => e.id || e.className || e.tagName;
      const core = { left: W * 0.36, right: W * 0.64, top: H * 0.36, bottom: H * 0.64 };
      const parts = ['tl', 'banner', 'hint', 'trialhead', 'stores', 'party', 'company', 'bark', 'meterbox', 'prompt', 'leave', 'fireside', 'said', 'choices', 'talkbar', 'order', 'callout', 'warn', 'log', 'cmd', 'stick', 't-act', 't-left', 't-right', 'b-map', 'pause', 'net']
        .map($).filter(e => seen(e) && box(e).width > 0 && box(e).height > 0);
      for (const e of parts) {
        const r = box(e);
        if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) out.push(`${name(e)} off screen`);
        if (hit(r, core, 0)) out.push(`${name(e)} in the middle (${Math.round(r.left)},${Math.round(r.top)} to ${Math.round(r.right)},${Math.round(r.bottom)})`);
        for (const f of parts) if (parts.indexOf(f) > parts.indexOf(e) && !e.contains(f) && !f.contains(e) && hit(r, box(f))) out.push(`${name(e)} over ${name(f)}`);
      }
      for (const e of [$('boardbox'), document.querySelector('#card .panel')].filter(seen)) {
        const r = box(e), gap = Math.min(r.left, W - r.right, H - r.bottom);
        if (gap > Math.max(W, H) * 0.08) out.push(`${name(e)} floats away from the edge`);
        if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) out.push(`${name(e)} off screen`);
      }
      for (const b of document.querySelectorAll('#hud button, #touch button')) {
        if (!seen(b) || b.closest('#kit, .k-maze, #boardbox, #choices')) continue;
        const r = box(b), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!b.contains(at)) out.push(`${name(b)} covered`);
        if (r.width < 40 || r.height < 40) out.push(`${name(b)} is ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
      return out;
    };
    const company = on => {
      const h = TOA.hud, $ = id => document.getElementById(id);
      if (!h.solo) {
        const solo = h.solo = { vis: h.vis.bind(h), text: h.text.bind(h) };
        h.vis = (id, v) => solo.vis(id, h.crowd && id === 'party' ? true : v);
        h.text = (id, v) => solo.text(id, h.crowd && id === 'net' ? 'Live · 3' : v);
        $('roster').innerHTML = '<li class="here"><span>Ada</span><span>here</span></li><li><span>Bo</span><span>Camp Vengeance</span></li>';
      }
      h.crowd = on; h.vis('party', on); h.text('net', 'Offline');
    };
    const LONG = 'A jungle city, far to the south, locked inside a ring of cliffs. Snakes seethe through its streets. And above it all, a black obelisk wrapped in vines.';
    const groups = [[false, [[1280, 720], [1920, 1080], [1024, 640]]], [true, [[390, 844], [844, 390], [360, 640], [667, 375], [820, 1180], [1180, 820]]]];
    for (const [touchy, sizes] of groups) {
      const p = await open(touchy ? phone : desk, { offline: true, every: 1 });
      await ev(p, draw => { const c = TOA.hud.ctx; c.fillText = c.strokeText = t => { window.worldText = t; }; if (!draw) TOA.view.R.render = () => {}; }, !!shots);
      const check = async kind => {
        for (const [width, height] of sizes) {
          await p.setViewportSize({ width, height }); await wait(p, ([w, h]) => TOA.hud.w === w && TOA.hud.h === h, [width, height]);
          for (const on of [false, true]) {
            await ev(p, company, on); await frames(p); if (shots) await p.waitForTimeout(500); else await ev(p, () => document.getAnimations().forEach(a => { if (a.effect?.getTiming().iterations !== Infinity && !a.effect.target.closest('#notes, #log, #feed')) a.finish(); }));
            for (const f of await ev(p, audit)) faults.add(`${width}x${height} ${kind}${on ? ' live' : ''}: ${f}`);
            if (shots) await p.screenshot({ path: `${shots}/${width}x${height}-${kind}${on ? '-live' : ''}.png` });
          }
        }
        await ev(p, company, false);
      };
      const calm = () => ev(p, () => { TOA.hud.bannerT = 0.001; TOA.hud.hint('Walk with the stick or tap where you want to go. Drag to turn the view.', 1e6); });
      await go(p, 'mezro', { lvl: 3 }); await calm(); await frames(p); await check('walk');
      await near(p); await p.waitForSelector('#prompt:not([hidden])');
      await ev(p, () => { const g = TOA.game; g.bark('defeat'); g.barkT = 1e6; }); await frames(p); await check('near');
      await stage(p, [{ ...ASK[0], t: LONG }, { c: [...ASK[1].c, { l: 'Ask whether anyone here has seen the missing expedition', ck: ['prs', 12], ok: [] }] }]); await mode(p, 'talk'); await check('talk');
      await ev(p, () => TOA.game.skipTalk()); await p.waitForSelector('#choices button'); await check('ask'); await clear(p); await mode(p, 'walk');
      await stage(p, [{ fight: 'tinder zombie' }]); await wait(p, () => TOA.game.myTurn);
      await ev(p, () => { const g = TOA.game, F = g.fight, h = TOA.hud; h.bannerT = 0.001; F.dooms.push({ u: F.B.alive(1)[0], id: 'breath', x: 2, y: 2, cells: F.B.area('breath', 2, 2) }); h.fightUi(g); h.callout('Fire breath', true); h.callT = 1e6; h.pop(F.units[0], '−12', 'hurt', F.units[5]); });
      await check('fight');
      await ev(p, () => { const g = TOA.game; g.campBark('ione_win'); g.barkT = 1e6; }); await frames(p); await check('fightbark');
      await slay(p); await p.waitForSelector('#card:not([hidden])'); await check('won'); await ev(p, () => document.getElementById('cgo2').click()); await mode(p, 'walk');
      await trial(p, 'grid rivals', true); await check('board'); await done(p);
      await trial(p, 'climb'); await check('intro'); await ev(p, () => { document.getElementById('cgo2').click(); TOA.game.trial.tr.step = () => {}; }); await check('climb'); await done(p);
      await trial(p, 'run'); await ev(p, () => { document.getElementById('cgo2').click(); TOA.game.trial.tr.step = () => {}; }); await check('run'); await done(p);
      await ev(p, () => TOA.game.camp()); await wait(p, () => TOA.game.kind === 'camp'); await mode(p, 'walk'); await calm(); await ev(p, () => { const g = TOA.game; g.campBark('tamsin_no'); g.barkT = 1e6; }); await frames(p); await check('camp');
      assert.equal(await ev(p, () => window.worldText), undefined, 'no words drawn over the world');
      await p.context().close();
    }
    assert.deepEqual([...faults], []);
    console.log('layout: edges only and reachable controls on phone, tablet and desktop OK');
  }

  // Safari's engine on an iPhone and an iPad, when Playwright's WebKit is installed.
  if (want('webkit') && (only || (!live && existsSync(webkit.executablePath())))) {
    const wk = await webkit.launch();
    try {
      for (const name of ['iPhone 14', 'iPad (gen 7) landscape']) {
        const ctx = await wk.newContext({ ...devices[name], deviceScaleFactor: 1 }), w = await ctx.newPage();
        w.setDefaultTimeout(90000);
        w.on('pageerror', e => errors.push(`webkit: ${e.message}`));
        w.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket|Load failed|cancelled/i.test(m.text())) errors.push(`webkit: ${m.text()}`); });
        await w.goto(url + '?debug&q=min'); await screen(w, 'title'); await wait(w, () => window.TOA && TOA.demo);
        assert.equal(await ev(w, () => TOA.input.device), 'touch');
        await w.tap('#play'); await w.tap('#cgo'); await mode(w, 'talk', 'manor');
        await wait(w, () => TOA.link.status === 'live' && TOA.sound.c);
        if (!mute) assert.ok(await ev(w, async () => (await TOA.sound.voices.decode(TOA.sound.c, TOA.game.talk.line.v))?.duration > 0.5), 'voice decodes in WebKit');
        await ev(w, () => { TOA.game.auto = false; }); await line(w);
        const i0 = await ev(w, () => TOA.game.talk.n); await w.tap('#next'); await wait(w, i => TOA.game.talk.n > i, i0);
        await line(w); await w.tap('#skiptalk'); await w.tap('#choices button >> nth=0'); await wait(w, () => !TOA.game.talk.opts);
        const drag = (sel, dx, dy) => ev(w, ([sel, dx, dy]) => {
          const e = document.querySelector(sel), r = e.getBoundingClientRect(), x = r.left + Math.min(90, r.width / 2), y = r.top + r.height / 2, id = 40 + sel.length;
          const fire = (type, a, b) => e.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: true, clientX: x + a, clientY: y + b, bubbles: true, cancelable: true }));
          fire('pointerdown', 0, 0); for (let i = 1; i <= 5; i++) fire('pointermove', dx * i / 5, dy * i / 5);
          (window.lift ||= []).push(() => fire('pointerup', dx, dy));
        }, [sel, dx, dy]);
        const lift = () => ev(w, () => { (window.lift || []).forEach(f => f()); window.lift = []; });
        await go(w, 'mezro');
        const p0 = await ev(w, () => ({ x: TOA.game.p.x, z: TOA.game.p.z }));
        await drag('#stickzone', 0, -50); await wait(w, p => Math.hypot(TOA.game.p.x - p.x, TOA.game.p.z - p.z) > 0.3, p0); await lift();
        await stage(w, [{ fight: 'zombie zombie' }]); const c = await cell(w, 'move'); await w.touchscreen.tap(c.x, c.y);
        await wait(w, c => TOA.game.fight.B.units[c.uid].moved, c); await slay(w); await w.tap('#cgo2'); await mode(w, 'walk');
        await trial(w, 'flight'); await w.tap('#cgo2'); await drag('#stickzone', 50, 0); await drag('#t-act', 0, 0);
        await wait(w, () => TOA.game.trial.tr.x > 3 && TOA.game.trial.tr.soaring); await lift(); await done(w);
        await w.tap('#pause'); await screen(w, 'paused'); await w.tap('#quit'); await screen(w, 'title');
        await w.reload(); await screen(w, 'title'); assert.equal(await w.textContent('#playlabel'), 'Continue');
        await ctx.close();
        console.log(`webkit ${name}: live, voice, dialogue, walking, battle, flight, saves OK`);
      }
    } finally { await wk.close(); }
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, 'mezro'); await wait(p1, () => TOA.link.status === 'live');
    await go(p2, 'mezro', { hero: { cls: 'wizard' } });
    for (const p of [p1, p2]) { await wait(p, () => TOA.link.here.length >= 1 && TOA.view.peerFigs.get(TOA.link.here[0].id)?.f); await p.waitForSelector('#party:not([hidden])'); }
    const x = await ev(p2, () => (TOA.game.p.x = Math.round(TOA.game.p.x) + 2));
    await wait(p1, x => TOA.link.here.some(q => Math.abs(q.x - x) < 0.5), x);
    await ev(p1, () => { TOA.game.S.hp.hero = 0.5; });
    await p2.click('#aid'); await wait(p1, () => TOA.game.S.hp.hero > 0.6);
    await p2.click('#emote'); await wait(p1, () => TOA.view.peerFigs.get(TOA.link.here[0].id).emote > 0);
    // another expedition's hero joins the fight, and blows wear down the shared quarry
    await wait(p1, () => !TOA.link.world.hunt.rest);
    const hp = await ev(p1, () => TOA.link.world.hunt.hp);
    await stage(p1, [{ fight: 'zombie zombie' }]); await mode(p1, 'fight');
    assert.ok(await ev(p1, () => TOA.game.fight.B.units.some(u => u.aid)));
    await ev(p1, () => { TOA.game.fight.auto = true; TOA.game.fast = true; });
    await wait(p2, hp => TOA.link.world.hunt.hp < hp || TOA.link.world.slain > 0, hp);
    await ev(p1, () => { const g = TOA.game; if (g.fight && !g.fight.over) { g.fight.loot = []; g.finishFight('skip'); } });
    await go(p2, 'righteous'); await wait(p1, () => [...TOA.link.peers.values()].some(q => q.site === 'righteous'));
    await p1.click('#pause'); await p1.click('#follow button >> nth=0');
    await wait(p1, () => TOA.game.mode === 'talk' && (TOA.game.S.site === 'righteous' || TOA.game.req.next === 'righteous'));
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, movement, aid, emotes, allied hero, shared hunt, follow OK');
  }

  if (want('resume')) {
    const r = await open(small, { offline: true });
    await go(r, 'mezro'); await ev(r, () => { const g = TOA.game; g.S.gold = 777; g.p.x = 2; g.emit('save'); });
    await wait(r, () => TOA.progress.lvl === 2);
    await r.reload(); await screen(r, 'title');
    assert.equal(await r.textContent('#playlabel'), 'Continue'); assert.match(await r.textContent('#playsub'), /Mezro/);
    await r.click('#play'); await mode(r, 'walk', 'mezro');
    assert.deepEqual(await ev(r, () => [TOA.game.S.gold, Math.round(TOA.game.p.x)]), [777, 2]);
    await r.click('#b-camp'); await wait(r, () => TOA.game.kind === 'camp'); await mode(r, 'walk');
    await r.click('#pause'); await r.click('#quit'); await screen(r, 'title');
    await r.reload(); await screen(r, 'title'); await r.click('#play'); await wait(r, () => TOA.game?.kind === 'camp');
    // a checkpoint from another device still resumes
    await ev(r, () => { TOA.keep(); }); await r.click('#pause'); await r.click('#quit'); await screen(r, 'title');
    await ev(r, () => localStorage.removeItem('tomb-of-annihilation.save-v1')); await r.reload(); await screen(r, 'title');
    await r.click('#play'); await mode(r, 'talk', 'mezro');
    await r.context().close();
    console.log('resume: autosave, camp and checkpoint OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true, every: 1 });
    await wait(q, () => TOA.demo);
    await q.click('#settings'); await q.selectOption('#o-quality', 'low'); await wait(q, () => TOA.view.R.level === 'low');
    await q.click('#dlg-settings [data-close]'); await go(q, 'harbor'); await q.waitForTimeout(800);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.scene('mezro', { seed: 4, fight: 'zombie raptor', skip: 2, hud: true });
      A.skip(6); A.step(1 / 60); return { dt: A.state().t - s0.t, s: A.state(), cues: A.cues().map(c => c.n) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.dt > 5); assert.ok(one.cues.length); assert.deepEqual(one, two); assert.deepEqual(net, []);
    const more = await f.evaluate(async () => { const A = window.__TRAILER__; const a = await A.scene('manor', { line: 'Six of us.' }); A.step(); const b = await A.scene('market', { trial: 'race easy', skip: 3, cam: { a: 0.5, d: 8, h: 3 } }); A.step(); return [a.mode, b.mode]; });
    assert.deepEqual(more, ['talk', 'trial']);
    await f.context().close();
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} catch (err) {
  // say where the game stood when a wait ran out
  for (const p of browser.contexts().flatMap(c => c.pages())) {
    console.error(await p.evaluate(() => { const g = window.TOA?.game; return JSON.stringify({ screen: window.TOA?.screen, mode: g?.mode, kind: g?.kind, site: g?.S?.site, talk: g?.talk && { n: g.talk.n, line: g.talk.line?.t, opts: !!g.talk.opts, wait: !!g.talk.wait }, events: g?.events?.length, trial: g?.trial?.tr?.id, link: window.TOA?.link?.status }); }).catch(() => ''));
    if (process.env.TOA_SHOTS) await p.screenshot({ path: `${process.env.TOA_SHOTS}/failure.png` }).catch(() => {});
  }
  if (errors.length) console.error(errors);
  throw err;
} finally { await browser.close(); }
