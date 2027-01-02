// Real keyboard, mouse and multi-touch input, resuming, voices, layout on phones and tablets,
// WebKit, rendering tiers, two live profiles, leaderboard, offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { strays, unreachable } from './edges.mjs';
const { chromium, webkit, devices } = createRequire(import.meta.url)('playwright-core');
const url = process.env.COT_URL ?? 'http://localhost:8766/games/children-of-time/';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const phase = (p, s) => wait(p, s => COT.G.phase === s, s);
async function open(opts = desk, { offline = false, query = '?debug&q=min' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.COT); await ev(p, () => { COT.prefs.text = 0; COT.prefs.flow = false; }); }
  return p;
}
const through = p => ev(p, () => { while (COT.G.phase === 'talk') { const c = document.querySelector('#choices button'); if (c) c.click(); else COT.skipTalk(); } });
async function go(p, id, bi, online = false) {
  await ev(p, ([id, bi, online]) => { COT.link.leave(); COT.begin(online, COT.CHAPTERS.findIndex(c => c.id === id), bi); }, [id, bi, online]);
  await phase(p, 'card'); await ev(p, () => { COT.G.cardT = 0; COT.G.cardV = null; }); await wait(p, () => COT.G.phase !== 'card'); await through(p); await phase(p, 'play');
}
const want = k => !only || only.split(',').includes(k);

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!COT.sound.ctx), false, 'no audio before a gesture');
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close');
    await a.click('#settings'); await a.fill('#o-shake', '0');
    await a.click('#k-alt'); await a.keyboard.press('KeyL'); assert.match(await a.textContent('#k-alt'), /L/);
    await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    assert.equal(await ev(a, () => COT.view.opt.shake), 0);

    // the opening, by hand
    await a.click('#solo'); await phase(a, 'card');
    assert.equal(await a.textContent('#cardtitle'), 'Just a Barrel of Monkeys');
    await a.keyboard.press('Space'); await phase(a, 'talk');
    assert.equal(await a.textContent('#net'), 'Solo');
    await wait(a, () => COT.sound.ctx?.state === 'running' && COT.sound.cur?.name === 'theme');
    const first = await a.textContent('#line'); await a.click('#next'); assert.notEqual(await a.textContent('#line'), first);
    await a.keyboard.press('Enter'); await a.click('#line');
    await wait(a, () => COT.G.bi === 1 && COT.G.phase === 'talk');
    assert.equal(await a.textContent('#who'), 'Kern');
    await a.click('#skip'); await a.waitForSelector('#choices button');
    await a.keyboard.press('Digit2'); assert.equal(await ev(a, () => COT.G.stats.choices), 1);
    await through(a);

    // run
    await wait(a, () => COT.G.bi === 2 && COT.G.phase === 'talk'); await through(a); await phase(a, 'play');
    await a.keyboard.down('KeyW'); await wait(a, () => COT.G.sim.p.z < -3); await a.keyboard.press('Space'); await wait(a, () => COT.G.sim.p.y > 0.2); await a.keyboard.up('KeyW');
    await a.keyboard.press('ShiftLeft'); await wait(a, () => COT.G.sim.p.dashCd > 0);
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    const frozen = await ev(a, () => COT.G.sim.t); await a.waitForTimeout(400); assert.equal(await ev(a, () => COT.G.sim.t), frozen);
    await a.keyboard.press('Escape'); await screen(a, 'play');
    await ev(a, () => { COT.G.sim.p.z = -COT.G.sim.L.len + 1; });
    await wait(a, () => COT.G.phase === 'talk'); await through(a);

    // puzzle, with real clicks
    await wait(a, () => COT.G.bi === 3 && COT.G.phase === 'talk'); await through(a);
    await a.waitForSelector('.route');
    for (let i = 0; i < 80 && await ev(a, () => COT.G.sim?.state === 'play'); i++) { const c = await ev(a, () => COT.G.sim.solve()[1]); await a.click(`[data-k=c${c}]`); }
    await wait(a, () => COT.G.phase === 'talk'); await through(a);
    await wait(a, () => COT.G.bi === 4 && COT.G.phase === 'talk'); await through(a);
    await screen(a, 'result'); assert.equal(await a.getAttribute('#result', 'data-won'), '1');
    assert.ok(+(await a.getAttribute('#result', 'data-score')) > 500);
    await a.click('#rgo'); await wait(a, () => COT.G.ci === 1 && COT.G.phase === 'card');

    // hunt and fight
    await ev(a, () => { COT.G.cardT = 0; COT.G.cardV = null; }); await phase(a, 'talk'); await through(a);
    await ev(a, () => { const S = COT.G.sim; S.p.x = S.marks[0].x; S.p.z = S.marks[0].z + 1; });
    await a.waitForSelector('#prompt:not([hidden])'); await a.keyboard.press('KeyJ'); await a.waitForSelector('#lurecore');
    await ev(a, () => { COT.G.auto = true; }); await wait(a, () => COT.G.phase === 'talk'); await ev(a, () => { COT.G.auto = false; }); await through(a);
    await wait(a, () => COT.G.bi === 1 && COT.G.phase === 'talk'); await through(a);
    await wait(a, () => COT.G.sim.target);
    await a.keyboard.press('KeyL'); await wait(a, () => COT.G.sim.p.altCd > 0);
    await ev(a, () => { const S = COT.G.sim; S.p.x = S.target.x; S.p.z = S.target.z + 1.5; });
    await a.mouse.click(640, 400); await wait(a, () => COT.G.sim.p.comboT > 0);
    // defeat and retry
    await ev(a, () => { COT.G.sim.p.hp = 0; COT.G.sim.lose('Test defeat'); });
    await screen(a, 'result'); assert.match(await a.textContent('#rtext'), /Test defeat/);
    await a.click('#rgo'); await wait(a, () => COT.G.sim?.state === 'play' && COT.G.deaths === 1);

    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close');
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /1\/56 chapters/); assert.match(await a.textContent('#play'), /1\.2/);
    await a.click('#codex'); assert.match(await a.textContent('#codexlist'), /Non Ultra Natura/); await a.click('#dlg-codex [data-close]');
    await a.click('#chapters'); assert.equal(await a.locator('.chap').count(), 56);
    await a.click('[data-ch="8.1"]'); await wait(a, () => COT.G.ci === 55 && COT.G.phase === 'card');
    await a.context().close();
    console.log('desktop: audio, settings, remap, dialogue, choices, run, puzzle, hunt, fight, retry, leaderboard, persistence, codex, chapters OK');
  }

  if (want('resume')) {
    const a = await open(desk, { offline: true });
    const back = async () => { await a.reload(); await screen(a, 'title'); await wait(a, () => window.COT); await ev(a, () => { COT.prefs.text = 0; COT.prefs.flow = false; }); };
    assert.equal(await a.textContent('#play'), 'Begin');
    await a.click('#solo'); await phase(a, 'card'); await a.keyboard.press('Space'); await phase(a, 'talk');
    await a.click('#next'); const second = await a.textContent('#line');
    await back(); assert.match(await a.textContent('#play'), /Continue · 1\.1/); assert.match(await a.textContent('#place'), /scene 1 of 5/);
    await a.click('#solo'); await phase(a, 'talk'); assert.equal(await a.textContent('#line'), second);
    // a choice already made stays made
    await through(a); await wait(a, () => COT.G.bi === 1 && COT.G.phase === 'talk');
    await a.click('#skip'); await a.waitForSelector('#choices button'); await a.keyboard.press('Digit2');
    const reply = await a.textContent('#line'), score = await ev(a, () => COT.G.score);
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#solo'); await phase(a, 'talk');
    assert.equal(await a.textContent('#line'), reply); assert.equal(await ev(a, () => COT.G.score), score); assert.equal(await ev(a, () => COT.G.stats.choices), 1);
    // discoveries and the unread one
    await go(a, '2.4', 0);
    await ev(a, () => { const S = COT.G.sim; S.p.x = S.marks[0].x; S.p.z = S.marks[0].z + 1; });
    await wait(a, () => COT.G.sim.near); await a.keyboard.press('KeyJ'); await phase(a, 'talk');
    const found = await a.textContent('#line');
    await back(); await a.click('#solo'); await phase(a, 'talk');
    assert.equal(await a.textContent('#line'), found); assert.ok(await ev(a, () => COT.G.sim.marks[0].done));
    await through(a); await phase(a, 'play'); assert.match(await a.textContent('#objective'), /3 more/);
    // a puzzle keeps its moves; the closing lines come back too
    await go(a, '2.5', 2);
    await a.click(`[data-k=o${await ev(a, () => COT.G.sim.solve()[1])}]`); await phase(a, 'talk'); await through(a);
    await back(); await a.click('#solo'); await phase(a, 'play'); assert.equal(await ev(a, () => COT.G.sim.round), 1);
    for (let i = 0; i < 20 && await ev(a, () => COT.G.sim.state === 'play'); i++) { await a.click(`[data-k=o${await ev(a, () => COT.G.sim.solve()[1])}]`); await through(a); }
    await wait(a, () => COT.G.stage === 'close' && COT.G.phase === 'talk'); const last = await a.textContent('#line');
    await back(); await a.click('#solo'); await phase(a, 'talk'); assert.equal(await a.textContent('#line'), last);
    await through(a); await wait(a, () => COT.G.bi === 3 && COT.G.phase === 'talk');
    // other chapters keep their place and their codex entries
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#codex'); assert.match(await a.textContent('#codexlist'), /Kern's World/); await a.click('#dlg-codex [data-close]');
    await a.click('#chapters'); assert.match(await a.textContent('[data-ch="1.1"]'), /Resume · 2\/5/);
    await a.click('[data-ch="1.1"]'); await wait(a, () => COT.G.ci === 0 && COT.G.bi === 1 && COT.G.phase === 'talk');
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#chapters'); await a.click('.chaprow:has([data-ch="2.5"]) .again'); await wait(a, () => COT.G.bi === 0 && COT.G.phase === 'card');
    await a.context().close();
    console.log('resume: line, choice, score, discovery, puzzle, closing lines, per-chapter places, codex OK');
  }

  if (want('voice')) {
    const a = await open(desk, { offline: true });
    const packs = []; a.on('request', r => { if (r.url().includes('/voice/')) packs.push(r.url().split('/voice/')[1].split('?')[0]); });
    const speaking = () => wait(a, () => document.getElementById('hud').dataset.voice === 'speaking');
    await a.click('#solo'); await phase(a, 'card'); await speaking();
    assert.deepEqual(packs, ['1-1.bin'], 'only the current chapter is loaded');
    await a.keyboard.press('Space'); await phase(a, 'talk'); await speaking();
    const first = await a.textContent('#line');
    assert.equal(await ev(a, () => COT.G.talk.v.buf.duration > 3), true);
    // the voice is really in the mix
    const level = await ev(a, async () => { const s = COT.sound, an = s.ctx.createAnalyser(); s.vox.connect(an); const d = new Float32Array(2048); let m = 0; for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 50)); an.getFloatTimeDomainData(d); for (const v of d) m = Math.max(m, Math.abs(v)); } s.vox.disconnect(an); return m; });
    assert.ok(level > 0.02, `audible voice (${level})`);
    await a.keyboard.press('Escape'); await wait(a, () => COT.voice.status === 'paused');
    await a.click('#settings2'); await a.fill('#o-voice', '0.5'); await a.uncheck('#o-subs');
    assert.ok(Math.abs(await ev(a, () => COT.sound.vox.gain.value / COT.T.voiceGain) - 0.5) < 0.01);
    await a.click('#dlg-settings [data-close]'); await a.click('#resume'); await speaking();
    assert.equal(await ev(a, () => getComputedStyle(document.getElementById('line')).opacity), '0');
    await a.click('#pause'); await a.click('#settings2'); await a.check('#o-subs'); await a.click('#dlg-settings [data-close]'); await a.click('#resume');
    assert.equal(await ev(a, () => getComputedStyle(document.getElementById('line')).opacity), '1');
    await a.click('#replay'); await speaking(); assert.equal(await a.textContent('#line'), first);
    // automatic advance waits for the end of the line
    await a.click('#flow'); await ev(a, () => { const v = COT.voice, h = v.cur; v.pause(); h.at = h.buf.duration - 0.3; v.resume(); });
    await wait(a, f => document.getElementById('line').textContent !== f, first); await speaking();
    await a.click('#flow');
    // choices are voiced and wait for an answer
    await a.click('#next'); await a.click('#next'); await wait(a, () => COT.G.bi === 1 && COT.G.phase === 'talk');
    await a.click('#skip'); await a.waitForSelector('#choices button'); await speaking();
    await a.keyboard.press('Digit1'); await speaking();
    // barks during play
    await ev(a, () => COT.enter(2)); await phase(a, 'talk'); await through(a); await phase(a, 'play');
    await wait(a, () => COT.voice.status === 'ready');
    await ev(a, () => { COT.G.sim.emit('bark', { line: COT.CHAPTERS[0].beats[2].barks[0] }); });
    await speaking(); assert.match(await a.textContent('#bark'), /Sering/);
    // turning voices off leaves the text
    await a.click('#pause'); await a.click('#settings2'); await a.fill('#o-voice', '0'); await a.click('#dlg-settings [data-close]');
    await a.click('#restart'); await phase(a, 'talk'); assert.equal(await ev(a, () => COT.G.talk.v), null);
    await a.context().close();
    // a missing pack falls back to text
    const b = await open(phone, { offline: true });
    await b.route(/\/voice\//, r => r.abort());
    await b.tap('#solo'); await phase(b, 'card'); await b.tap('#card'); await phase(b, 'talk');
    await wait(b, () => COT.voice.state === 'missing' && !COT.voice.cur);
    const t0 = await b.textContent('#line'); await b.tap('#next'); assert.notEqual(await b.textContent('#line'), t0);
    await b.context().close();
    const c = await open(phone, { offline: true });
    await c.tap('#solo'); await phase(c, 'card'); await c.tap('#card'); await phase(c, 'talk');
    await wait(c, () => COT.voice.status === 'speaking');
    await c.tap('#replay'); await wait(c, () => COT.voice.status === 'speaking'); await c.tap('#flow');
    assert.equal(await c.getAttribute('#flow', 'aria-pressed'), 'true');
    await c.context().close();
    console.log('voice: per-chapter pack, audible speech, pause, volume, subtitles, replay, auto advance, barks, fallback, touch OK');
  }

  if (want('puzzles')) {
    const a = await open(desk, { offline: true });
    for (const [id, bi] of [['1.3', 1], ['2.1', 2], ['2.3', 3], ['2.5', 2], ['3.7', 2], ['3.10', 1], ['3.12', 1]]) {
      await go(a, id, bi);
      for (let i = 0; i < 120; i++) {
        await through(a);
        const m = await ev(a, () => { const S = COT.G.sim; return !S || S.state !== 'play' ? null : COT.G.phase === 'play' ? [S.type, ...(S.solve() ?? [])] : []; });
        if (!m) break; if (!m.length) continue; const [type, act, v] = m;
        if (type === 'tune') { if (act) await a.fill('#tune-' + act, String(Math.round(v * 1000))); else await a.waitForTimeout(200); }
        else if (act === 'pick') await a.click(`[data-k=o${v}]`);
        else if (act === 'shift') await a.click(`[data-k=${v < 0 ? 'l' : 'r'}]`);
        else if (act === 'node') await a.click(`[data-k=n${v}]`);
        else if (act === 'add') await a.click(`[data-k=a${v}]`);
        else await a.click(`[data-k=${act}]`);
      }
      await wait(a, () => !COT.G.sim || COT.G.sim.state === 'won' || COT.G.phase === 'talk');
      assert.ok(await ev(a, bi => COT.G.bi !== bi || !COT.G.sim || COT.G.sim.state === 'won', bi), `${id} solved`);
    }
    await a.context().close(); console.log('puzzles: every kind solved through the interface OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#chapters'); await m.waitForSelector('#dlg-chapters[open]');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.getElementById('chapterlist').scrollTop > 50);
    // Chromium spends a tap made during the glide on stopping it, so let the list settle.
    await ev(m, async () => { const L = document.getElementById('chapterlist'); let y = -1, still = 0; while (still < 10) { await new Promise(requestAnimationFrame); still = L.scrollTop === y ? still + 1 : 0; y = L.scrollTop; } });
    await m.tap('#dlg-chapters [data-close]');
    await m.tap('#play'); await phase(m, 'card'); await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await m.tap('#card'); await phase(m, 'talk');
    const first = await m.textContent('#line'); await m.tap('#next'); assert.notEqual(await m.textContent('#line'), first);

    await go(m, '3.2', 1, true); await m.waitForSelector('#touch:not([hidden])');
    await ev(m, () => { COT.G.sim.dmgMul = 0; });
    const act = await mid('[data-act=act]', 1), jump = await mid('[data-act=jump]', 2);
    await touch('touchStart', [80, 650]); await touch('touchMove', [80, 620]); await touch('touchMove', [80, 590]);
    await touch('touchStart', [80, 590], act); await touch('touchStart', [80, 590], act, jump);
    await wait(m, () => COT.input.touch.y < -0.8 && COT.input.held.has('act') && COT.input.held.has('jump') && !COT.G.sim.p.ground);
    assert.equal(await m.getAttribute('[data-act=act]', 'aria-pressed'), 'true');
    await touch('touchMove', [130, 650], act, jump); await wait(m, () => COT.input.touch.x > 0.8);
    await touch('touchEnd'); await wait(m, () => COT.input.touch.x === 0 && !COT.input.held.size && !COT.input.touch.held.size);
    await m.tap('[data-act=dash] span'); await wait(m, () => COT.G.sim.p.dashCd > 0);
    await m.tap('[data-act=alt]'); await wait(m, () => COT.G.sim.p.altCd > 0);
    await touch('touchStart', [80, 650]); await touch('touchMove', [120, 620]); await touch('touchCancel');
    await wait(m, () => COT.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    const yaw = await ev(m, () => COT.view.yaw);
    await touch('touchStart', [300, 400]); await touch('touchMove', [260, 400]); await touch('touchMove', [220, 400]); await touch('touchEnd');
    await wait(m, y => Math.abs(COT.view.yaw - y) > 0.2, yaw);
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => COT.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => COT.view.cam.aspect > 2);
    for (const id of ['[data-act=act]', '[data-act=alt]', '[data-act=jump]', '[data-act=dash]', '#pause']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.setViewportSize({ width: 390, height: 844 });
    await go(m, '2.5', 2); assert.ok(await m.isHidden('#touch'));
    const i = await ev(m, () => COT.G.sim.solve()[1]); await m.tap(`[data-k=o${i}]`); await phase(m, 'talk');
    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    await m.context().close();
    console.log('touch: scrolling, taps, move+act+jump, dodge, cancel, camera drag, settings, landscape, puzzle, offline OK');
  }

  if (want('edges')) {
    const sizes = [['desktop', desk], ['phone', phone], ['landscape phone', { ...phone, viewport: { width: 844, height: 390 } }], ['small phone', { ...phone, viewport: { width: 360, height: 640 } }],
      ['tablet', { ...phone, viewport: { width: 820, height: 1180 } }], ['landscape tablet', { ...phone, viewport: { width: 1180, height: 820 } }]];
    for (const [name, opts] of sizes) {
      const p = await open(opts, { offline: true });
      const check = async what => {
        await p.waitForTimeout(450);
        assert.deepEqual(await ev(p, strays), [], `${name}: text in the middle during ${what}`);
        assert.deepEqual(await ev(p, unreachable), [], `${name}: unreachable control during ${what}`);
      };
      await check('title');
      await ev(p, () => COT.begin(false, 0, 1)); await phase(p, 'card'); await ev(p, () => { COT.G.cardT = 60; }); await check('card');
      // the longest title and the longest line in the story
      await ev(p, () => { const c = COT.CHAPTERS.find(c => c.id === '2.1'); document.getElementById('cardtitle').textContent = c.title; document.getElementById('cardblurb').textContent = c.blurb; }); await check('long card');
      await ev(p, () => { COT.G.cardT = 0; COT.G.cardV = null; }); await phase(p, 'talk'); await check('dialogue');
      await ev(p, () => { const all = COT.CHAPTERS.flatMap(c => c.beats.flatMap(b => b.say)).filter(Array.isArray); COT.G.talk.q.unshift(all.reduce((a, b) => (b[1].length > a[1].length ? b : a))); COT.advance(); }); await check('long line');
      await ev(p, () => COT.skipTalk()); await p.waitForSelector('#choices button'); await check('choices');
      await go(p, '2.4', 0); await p.waitForSelector('#way:not([hidden])');
      await ev(p, () => { const S = COT.G.sim; COT.G.weave.open = true; COT.G.weave.next = 1e12; S.emit('bark', { line: ['Bianca', 'Observe carefully. Every creature follows a pattern, and every pattern can be unpicked if you look closely enough.'] }); S.emit('caught', {}); S.emit('score', { x: S.p.x, z: S.p.z, n: 150 }); });
      await check('exploration');
      assert.equal(await ev(p, () => document.getElementById('tags').textContent), '', 'world markers carry no text');
      await ev(p, () => { const S = COT.G.sim; S.p.x = S.marks[0].x; S.p.z = S.marks[0].z + 1; }); await p.waitForSelector('#prompt:not([hidden])'); await check('prompt');
      await go(p, '7.3', 4); await ev(p, () => { COT.G.sim.dmgMul = 0; }); await p.waitForSelector('#boss:not([hidden])'); await check('flight');
      await ev(p, () => { COT.G.sim.p.hp = 0; COT.G.sim.lose('Test defeat'); }); await screen(p, 'result'); await check('result');
      await go(p, '3.12', 1); await check('council');
      const c = await p.locator('#commit').boundingBox(); assert.ok(c.y + c.height <= opts.viewport.height, `${name}: commit on screen`);
      await p.context().close();
    }
    console.log('edges: text stays at the edges and controls stay reachable on desktop, phones and tablets OK');
  }

  if (want('webkit')) {
    // Safari's engine, when Playwright's WebKit is installed.
    const wk = await webkit.launch().catch(() => null);
    if (!wk) console.log('webkit: skipped, not installed');
    else try {
      for (const dev of ['iPhone 13', 'iPad (gen 7) landscape']) {
        const p = await wk.newPage({ ...devices[dev], deviceScaleFactor: 1 }); p.setDefaultTimeout(90000);
        p.on('pageerror', e => errors.push(`${dev}: ${e.message}`));
        await p.route(/\/(sdk|realtime)\//, r => r.abort());
        await p.goto(url + '?debug&q=min'); await screen(p, 'title'); await wait(p, () => window.COT);
        await ev(p, () => { COT.prefs.text = 0; COT.prefs.flow = false; });
        assert.deepEqual(await ev(p, unreachable), []);
        await p.tap('#chapters'); await p.waitForSelector('#dlg-chapters[open]'); await p.tap('#dlg-chapters [data-close]');
        await p.tap('#solo'); await phase(p, 'card'); await p.tap('#card'); await phase(p, 'talk');
        await wait(p, () => COT.voice.status === 'speaking');
        await p.tap('#line'); await p.tap('#line'); assert.equal(await ev(p, () => COT.G.talk.i), 3, 'quick taps both count');
        await through(p); await wait(p, () => COT.G.bi === 1 && COT.G.phase === 'talk');
        await p.tap('#skip'); await p.tap('#choices button'); assert.equal(await ev(p, () => COT.G.stats.choices), 1);
        await through(p); await wait(p, () => COT.G.bi === 2 && COT.G.phase === 'talk'); await through(p);
        await p.tap('[data-act=jump]'); await wait(p, () => COT.G.sim.p.y > 0.1);
        assert.deepEqual(await ev(p, strays), []); assert.deepEqual(await ev(p, unreachable), []);
        await ev(p, () => COT.enter(3)); await phase(p, 'talk'); await through(p);
        for (let i = 0; i < 80 && await ev(p, () => COT.G.sim?.state === 'play'); i++) await p.tap(`[data-k=c${await ev(p, () => COT.G.sim.solve()[1])}]`);
        await phase(p, 'talk'); await through(p); await wait(p, () => COT.G.bi === 4 && COT.G.phase === 'talk'); await through(p);
        await screen(p, 'result'); await p.tap('#rgo'); await wait(p, () => COT.G.ci === 1 && COT.G.phase === 'card');
        await p.tap('#card'); await phase(p, 'talk'); await p.tap('#pause'); await p.tap('#quit'); await screen(p, 'title');
        await p.reload(); await screen(p, 'title'); assert.match(await p.textContent('#play'), /Continue · 1\.2/);
        await p.close();
      }
      // The tier phones default to compiles its relief and post-processing shaders in WebKit.
      const r = await wk.newPage({ viewport: { width: 320, height: 180 } }); r.setDefaultTimeout(120000);
      r.on('pageerror', e => errors.push(`webkit render: ${e.message}`));
      await r.goto(url + '?trailer=1&q=medium'); await wait(r, () => window.__TRAILER__);
      for (const [ch, beat] of [['2.3', 0], ['2.6', 1]]) {
        const d = await ev(r, async ([ch, beat]) => { const A = window.__TRAILER__; await A.setup({ ch, beat, skip: 0.5, warm: 1 }); A.step(1 / 60); return { ...A.view.drawn, err: document.getElementById('scene').dataset.shaderError }; }, [ch, beat]);
        assert.ok(!d.err && d.relief > 0 && d.hdri === 1, `webkit ${ch}:${beat} ${JSON.stringify(d)}`);
      }
      await r.close();
      console.log('webkit: iPhone and iPad play through the first chapter with voices and resume, and relief shaders compile OK');
    } finally { await wk.close(); }
  }

  if (want('live')) {
    const small = { viewport: { width: 960, height: 540 } };
    const p1 = await open(small), p2 = await open(small);
    await go(p1, '2.4', 0, true); await wait(p1, () => COT.link.live);
    await go(p2, '1.2', 1, true);
    for (const p of [p1, p2]) await p.waitForSelector('#net:text("Live · 2 travellers")');
    await p2.waitForSelector('#joinpeer:text("2.4")'); await p2.click('#joinpeer');
    await phase(p2, 'card'); await ev(p2, () => { COT.G.cardT = 0; COT.G.cardV = null; }); await wait(p2, () => COT.G.phase !== 'card'); await through(p2);
    for (const p of [p1, p2]) await wait(p, () => COT.view.peers.size === 1);
    await p1.keyboard.down('KeyW'); await wait(p1, () => COT.G.sim.p.z < COT.G.sim.L.start.z - 3); await p1.keyboard.up('KeyW');
    await wait(p2, () => [...COT.view.peers.values()][0].z < COT.G.sim.L.start.z - 2);
    // a discovery is shared
    await ev(p1, () => { const S = COT.G.sim; S.p.x = S.marks[0].x; S.p.z = S.marks[0].z + 1; });
    await wait(p1, () => COT.G.sim.near); await p1.keyboard.press('KeyJ');
    await wait(p2, () => COT.G.sim.marks[0].done);
    await wait(p2, () => COT.link.weave.kin >= 2);
    // combat assists cross over
    for (const p of [p1, p2]) { await ev(p, () => COT.enter(2)); await phase(p, 'talk'); await through(p); await phase(p, 'play'); }
    await wait(p2, () => COT.view.peers.size === 1);
    await ev(p1, () => { COT.G.auto = true; }); await wait(p2, () => COT.G.assists > 0); await ev(p1, () => { COT.G.auto = false; });
    await p2.keyboard.press('Escape'); await screen(p2, 'paused');
    await wait(p1, () => COT.link.peers.size === 0 && COT.view.peers.size === 0);
    await p2.click('#resume'); await p1.waitForSelector('#net:text("Live · 2 travellers")');
    await p2.context().close(); await wait(p1, () => COT.link.peers.size === 0);
    await p1.context().close();
    console.log('weave: presence, join, movement, shared discovery, kinship, assists, pause and rejoin OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await wait(q, () => document.body.dataset.loading === '0');
    await q.click('#settings'); await q.selectOption('#o-quality', 'medium');
    await wait(q, () => COT.view.gfx.qName === 'medium' && document.body.dataset.loading === '0' && COT.view.st);
    await q.context().close();
    console.log('text entry and quality switching OK');
  }

  if (want('render')) {
    // Every tier compiles its shaders and draws a lit, varied picture; relief appears from medium up.
    for (const [q, scenes] of [['low', [['2.4', 1]]], ['medium', [['2.3', 0], ['2.6', 2]]], ['high', [['2.3', 0], ['2.6', 1], ['4.4', 1]]]]) {
      const f = await open({ viewport: { width: 320, height: 180 } }, { query: `?trailer=1&q=${q}` });
      await wait(f, () => window.__TRAILER__);
      for (const [ch, beat] of scenes) {
        const r = await f.evaluate(async ([ch, beat]) => {
          const A = window.__TRAILER__; await A.setup({ ch, beat, skip: 0.5, warm: 1 }); A.step(1 / 60);
          const c = document.getElementById('scene'), o = document.createElement('canvas'); o.width = 64; o.height = 36;
          const g = o.getContext('2d'); g.drawImage(c, 0, 0, 64, 36); const d = g.getImageData(0, 0, 64, 36).data; let s = 0, s2 = 0;
          for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; s += l; s2 += l * l; }
          const n = d.length / 4, m = s / n; return { ...A.view.drawn, mean: m, sd: Math.sqrt(Math.max(0, s2 / n - m * m)), err: c.dataset.shaderError };
        }, [ch, beat]);
        const at = `${q} ${ch}:${beat} ${JSON.stringify(r)}`;
        assert.ok(!r.err && r.hdri === 1 && r.lit > 0, at); assert.ok(r.mean > 8 && r.mean < 245 && r.sd > 6, at);
        assert.ok(r.decals > 0 && r.clutter > 0, at);
        if (q === 'low') assert.equal(r.relief, 0, at); else assert.ok(r.relief > 0 && r.silhouette > 0, at);
      }
      await f.context().close();
    }
    console.log('rendering tiers OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.setup({ ch: '2.6', beat: 1, skip: 2, hud: true });
      A.skip(3); A.step(1 / 60);
      return { dt: A.state().t - s0.t, s: A.state(), cues: A.cues().map(c => c.name) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.dt > 2 && one.dt < 3.1); assert.deepEqual(one, two); assert.deepEqual(net, []);
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
