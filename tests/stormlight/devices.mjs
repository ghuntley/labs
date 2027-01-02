// Plays through the game on iPhone and iPad (WebKit) and on Android phones,
// tablets and desktop (Chromium), checking that controls can be reached and
// that no text sits in the middle of the play screen.
// Needs playwright-core on NODE_PATH with its WebKit, and CHROME.
// DEVICES=iphone,ipad,... limits the run; SHOTS=dir keeps screenshots.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const pw = createRequire(import.meta.url)('playwright-core');
const url = process.env.STORMLIGHT_URL ?? 'http://localhost:8766/games/stormlight/';
const only = process.env.DEVICES?.split(','), shots = process.env.SHOTS, q = process.env.Q || 'min';
const dev = (name, o = {}) => ({ ...pw.devices[name], deviceScaleFactor: 1, ...o });
const DEVICES = {
  iphone: ['webkit', dev('iPhone 15')],
  'iphone-se': ['webkit', dev('iPhone SE')],
  'iphone-wide': ['webkit', dev('iPhone 15 landscape')],
  ipad: ['webkit', dev('iPad (gen 7)')],
  'ipad-wide': ['webkit', dev('iPad (gen 7) landscape')],
  safari: ['webkit', dev('Desktop Safari', { viewport: { width: 1280, height: 720 } })],
  android: ['chromium', dev('Pixel 7')],
  'android-wide': ['chromium', dev('Pixel 7 landscape')],
  tablet: ['chromium', dev('Galaxy Tab S9')],
  'tablet-wide': ['chromium', dev('Galaxy Tab S9 landscape')],
  desktop: ['chromium', { viewport: { width: 1366, height: 768 } }],
};

/** Text drawn over the middle of the screen, or off its edges. */
const stray = () => {
  const W = innerWidth, H = innerHeight, out = [];
  for (const e of document.querySelectorAll('.dock > *, #d-box')) {
    const r = e.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(e).visibility === 'hidden') continue;
    const cx = (r.left + r.right) / 2 / W, cy = (r.top + r.bottom) / 2 / H;
    const edge = e.id === 'd-box' ? (document.body.dataset.dock === 'side' ? r.left > W * 0.45 : r.top > H * 0.45) : !(cx > 0.3 && cx < 0.7 && cy > 0.38 && cy < 0.62);
    if (!edge) out.push(`${e.id} in the middle`);
    if (r.left < -2 || r.top < -2 || r.right > W + 2 || r.bottom > H + 2) out.push(`${e.id} off screen`);
  }
  return out;
};

const browsers = {};
const launch = k => (browsers[k] ||= k === 'webkit' ? pw.webkit.launch() : pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }));
let failed = 0;
try {
  for (const [name, [kind, opts]] of Object.entries(DEVICES)) {
    if (only && !only.includes(name)) continue;
    const ctx = await (await launch(kind)).newContext(opts), p = await ctx.newPage(), errors = [], touch = !!opts.hasTouch;
    p.setDefaultTimeout(90000);
    p.on('pageerror', e => errors.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket|realtime|sdk|Load failed|access control/i.test(m.text())) errors.push(m.text()); });
    const ev = (fn, a) => p.evaluate(fn, a), wait = (fn, a, timeout) => p.waitForFunction(fn, a, { timeout });
    const screen = s => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
    const ui = k => wait(k => (document.getElementById('dlg').hidden ? '' : document.getElementById('dlg').dataset.kind) === k, k);
    const shot = async n => { if (shots) await p.screenshot({ path: `${shots}/${name}-${n}.png` }); };
    const box = async sel => { await p.locator(sel).first().scrollIntoViewIfNeeded(); const b = await p.locator(sel).first().boundingBox(); assert.ok(b, `${sel} visible`); return [b.x + b.width / 2, b.y + b.height / 2, b]; };
    const tap = async sel => {
      const [x, y] = await box(sel);
      assert.ok(await ev(([s, x, y]) => document.querySelector(s).contains(document.elementFromPoint(x, y)), [sel, x, y]), `${sel} can be reached`);
      if (touch) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y);
    };
    const tidy = async what => assert.deepEqual(await ev(stray), [], what);
    // WebKit's driver has single taps only, so drags and holds are sent as pointer events.
    const ptr = (sel, type, x, y, id = 7) => ev(([sel, type, x, y, id, touch]) => document.querySelector(sel).dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: id, pointerType: touch ? 'touch' : 'mouse', isPrimary: id === 7, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1 })), [sel, type, x, y, id, touch]);
    const go = async (id, beat) => { await ev(([id, beat]) => stormlight.startChapter(stormlight.C.at[id], 'all', beat), [id, beat]); await screen('play'); await ev(() => { const m = stormlight.m; if (m.phase === 'go') { m.w.p.x = m.g.at.x; m.w.p.z = m.g.at.z + 2.4; m.interact({ kind: 'goal' }); } while (m.ui?.kind === 'lines') m.act('skip'); }); };
    try {
      await p.goto(`${url}?q=${q}`); await screen('title'); await p.waitForTimeout(400); await shot('title');
      await tap('#m-settings'); await tap('#tab-sound'); await tap('#o-autoVoice'); await tap('#o-voiceChoices'); await tap('#panel-close');
      await tap('#m-chapters'); await screen('chapters'); await tap('#c-find'); await p.keyboard.type('Stormblessed'); await wait(() => document.querySelectorAll('.ch').length < 10); await shot('chapters'); await tap('#c-back'); await screen('title');
      await tap('#m-play'); await screen('select'); await tap('#h-shallan'); await p.waitForTimeout(500); await shot('select');
      await tap('#s-go'); await screen('intro'); await tap('#i-go'); await screen('play');
      assert.equal(await p.getAttribute('body', 'data-device'), touch ? 'touch' : 'keys');
      await wait(() => document.getElementById('h-way').textContent); await tidy('walking'); await shot('walk');

      const at = await ev(() => [stormlight.m.w.p.x, stormlight.m.w.p.z]), { width: W, height: H } = opts.viewport;
      if (touch) { const [x, y] = await box('.stick'); await ptr('#stickzone', 'pointerdown', x, y); await ptr('#stickzone', 'pointermove', x, y - 45); }
      else await p.keyboard.down('KeyW');
      await wait(([x, z]) => Math.hypot(stormlight.m.w.p.x - x, stormlight.m.w.p.z - z) > 1, at);
      if (touch) await ptr('#stickzone', 'pointerup', 0, 0); else await p.keyboard.up('KeyW');
      const yaw = await ev(() => stormlight.view.cam.yaw);
      await ptr('#scene', 'pointerdown', W * 0.7, H * 0.45); await ptr('#scene', 'pointermove', W * 0.6, H * 0.45); await ptr('#scene', 'pointerup', W * 0.6, H * 0.45);
      await wait(y => Math.abs(stormlight.view.cam.yaw - y) > 0.1, yaw);

      await ev(() => { const m = stormlight.m, a = m.g.at; m.w.p.x = a.x + 0.5; m.w.p.z = a.z + 2.6; });
      await tap(touch ? '.tb-interact.on' : '#h-prompt'); await ui('lines'); await p.waitForTimeout(1200); await tidy('dialogue'); await shot('lines');
      // the scene is really drawn
      const lit = await ev(() => { const g = stormlight.gfx, c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'); stormlight.view.frame(0); x.drawImage(g.canvas, 0, 0, 16, 16); const d = x.getImageData(0, 0, 16, 16).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / 768; });
      assert.ok(lit > 8, `scene is lit (${lit})`);
      await wait(() => [...stormlight.view.bodies.values()].some(b => b.fig?.face));
      // the line is spoken, and its sound decodes
      await wait(() => stormlight.voice.played > 0 && stormlight.hud.vh?.buf);
      assert.ok(await ev(() => { const h = stormlight.hud.vh, d = h.buf.getChannelData(0); let s = 0; for (let i = 0; i < d.length; i += 7) s += d[i] * d[i]; return Math.abs(h.dur - h.c.dur) < 0.25 && Math.sqrt(s / (d.length / 7)) > 0.01; }), 'voice decodes');
      await tap('#d-next'); if (await p.isVisible('#d-skip')) await tap('#d-skip');
      await ui('choice'); await p.waitForTimeout(600); await tidy('choice'); await shot('choice');
      assert.equal(await p.getAttribute('body', 'data-dock'), W >= 640 && W / H > 1.15 ? 'side' : 'low');
      await tap('#opt1'); await wait(() => stormlight.m.stats.tones.length === 1);

      await go('wok-003', 1); await ui('game'); await tidy('trace'); await shot('trace');
      for (let i = 0; i < 5; i++) await tap('#tr' + i); await wait(() => stormlight.m.g.stepN === 1);
      await go('wok-007', 3); await ui('game'); await tidy('sequence'); await tap('#d-skip');
      await go('wok-008', 3); await ui('game'); await tidy('timing'); await tap('#g-press');
      await go('wok-prelude', 2); await ui('debate'); await tidy('debate'); await shot('debate'); await tap('#opt0');

      await go('wok-067', 6); await ui('hold'); await tidy('oath');
      const [hx, hy] = await box('#hold'); await ptr('#hold', 'pointerdown', hx, hy); await p.waitForTimeout(300); await shot('oath'); await wait(() => stormlight.m.w.S.ideal === 2); await ptr('body', 'pointerup', hx, hy);

      await go('wok-067', 7);
      await ev(() => { const m = stormlight.m; m.w.god = true; for (const f of m.w.foes) { f.hold = true; f.hp = f.maxHp = 1e5; } const f = m.w.foes[0]; m.w.p.x = f.x; m.w.p.z = f.z + 2; m.w.p.yaw = Math.PI; });
      await wait(() => document.body.dataset.fight === '1');
      if (touch) {
        for (const a of ['light', 'heavy', 'dodge', 'block', 'a0', 'a1', 'a2', 'tonic']) { const [x, y, b] = await box('.tb-' + a); assert.ok(b.width >= 43 && await ev(([a, x, y]) => document.querySelector('.tb-' + a).contains(document.elementFromPoint(x, y)), [a, x, y]), `${a} reachable`); }
        const [x, y] = await box('.stick'), [bx, by] = await box('.tb-block');
        await ptr('#stickzone', 'pointerdown', x, y); await ptr('#stickzone', 'pointermove', x + 40, y); await ptr('.tb-block', 'pointerdown', bx, by, 8);
        await wait(() => stormlight.m.w.p.blocking && stormlight.input.stick[0] > 0.5);
        await ptr('#stickzone', 'pointerup', x, y); await ptr('.tb-block', 'pointerup', bx, by, 8);
        await ev(() => { const m = stormlight.m, f = m.w.foes[0]; m.w.p.x = f.x; m.w.p.z = f.z + 2; m.w.p.yaw = Math.PI; });
        await tap('.tb-light'); await wait(() => document.getElementById('h-dealt').textContent);
        await p.waitForTimeout(500); await tap('.tb-a2');
      } else {
        await p.keyboard.press('KeyJ'); await wait(() => document.getElementById('h-dealt').textContent);
        await p.waitForTimeout(500); await p.keyboard.press('Digit3');
      }
      await wait(() => stormlight.m.w.p.cds[2] > 0);
      await ev(() => { const h = stormlight.hud; h.banner('Reckoning', 'A long name for a champion', 'Somewhere'); h.call('Perfect dodge'); h.sub('Kaladin', 'We hold this line together, whatever comes over that ridge. Nobody is left behind today.', 8); h.feed('+20 experience'); h.feed('Lashing'); });
      await p.waitForTimeout(700); await tidy('fight'); await shot('fight');

      await go('wok-023', 2);
      await ev(() => { const m = stormlight.m, f = m.g.guards[0]; m.g.chances = 99; f.wait = 99; m.w.p.x = f.x; m.w.p.z = f.z + (f.z > 0 ? -9 : 9); f.yaw = f.z > 0 ? 0 : Math.PI; });
      await p.waitForSelector('#h-prompt:not([hidden])'); await tidy('stealth'); await shot('stealth');
      if (touch) await tap('.tb-interact.on'); else await p.keyboard.press('KeyE');
      await wait(() => stormlight.m.g.lures === 1);
      await go('wok-001', 3); await ev(() => { const w = stormlight.m.w, d = w.dodge.bind(w); w.god = true; w.dodge = (...a) => { w.dodged = true; d(...a); }; });
      if (touch) { await p.waitForSelector('#touch[data-mode=evade]'); await tap('.tb-dodge'); } else await p.keyboard.press('Space');
      await wait(() => stormlight.m.w.dodged); await tidy('escape'); await shot('escape');

      await tap('#h-pause'); await screen('pause'); await shot('pause'); await tap('#p-sheet'); await tap('#panel-close'); await tap('#p-resume'); await screen('play');
      await ev(() => { const m = stormlight.m; while (m.phase !== 'done') m.skip(); }); await screen('results'); await shot('results');
      await tap('#r-menu'); await screen('title');
      assert.equal(await ev(() => visualViewport.scale), 1);
      assert.deepEqual(errors, []);
      console.log(`${name} (${kind} ${W}x${H}): OK`);
    } catch (e) { failed++; console.log(`${name}: FAILED ${e.message}\n${errors.join('\n')}`); await p.screenshot({ path: `${shots || '/tmp'}/${name}-fail.png` }).catch(() => {}); }
    await ctx.close();
  }
} finally { for (const b of Object.values(browsers)) await (await b).close(); }
process.exit(failed ? 1 : 0);
