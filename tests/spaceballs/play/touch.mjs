// Trusted multi-touch input and layout for the set pieces, in portrait and landscape.
// node tests/spaceballs/play/touch.mjs [shotdir]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/browser.mjs';

const shots = process.argv[2]; if (shots) mkdirSync(shots, { recursive: true });
const srv = await serve(0), b = await launch(), errors = [], faults = [];
try {
  for (const [W, H] of [[390, 844], [844, 390]]) {
    const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true }), p = await ctx.newPage(), cdp = await ctx.newCDPSession(p);
    p.setDefaultTimeout(30000);
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await p.route(/\/(sdk|realtime)\//, r => r.abort());
    await p.goto(`http://127.0.0.1:${srv.address().port}/games/spaceballs/?play=mash&q=min`);
    await p.waitForSelector('body[data-screen=play]', { state: 'attached' });
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const frames = (n = 3) => p.evaluate(n => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }), n);
    const S = f => p.evaluate(`(${f})(__SB__.g.activity?.s, __SB__.g)`);
    const until = f => p.waitForFunction(`(${f})(__SB__.g.activity?.s, __SB__.g)`);
    const mid = async sel => { await p.locator(sel).first().waitFor(); const r = await p.locator(sel).first().boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
    const tap = async (x, y) => { await touch('touchStart', [x, y]); await frames(2); await touch('touchEnd'); await frames(2); };
    const open = async key => {
      await p.evaluate(async key => { const { demoChapter } = await import('/games/spaceballs/js/play/demo.js'); __SB__.launch('dev', 0, 0, { chapter: demoChapter(key) }); }, key);
      await p.waitForFunction(k => __SB__.screen === 'play' && __SB__.g?.ch.scenes[0].id === k && __SB__.g.activity?.s.t > 0.3, key); await frames(3);
    };
    const stick = [W * 0.2, H * 0.8];

    // steer and fire together
    await open('fly');
    const fire = [...await mid('.tb[data-btn=a]'), 1];
    await touch('touchStart', stick); await touch('touchMove', [stick[0] + 50, stick[1]]); await touch('touchStart', [stick[0] + 50, stick[1]], fire);
    await until(s => s.x > 1 && s.shots > 0 || (s.x > 1 && s.bolts.length)); await touch('touchEnd'); await until((s, g) => !g.input.x && !g.input.down.a);

    // tap a target
    await open('aim');
    const [tx, ty] = await S(s => [s.list[0].c.x, s.list[0].c.y]); await tap((tx + 1) / 2 * W, (1 - ty) / 2 * H); await until(s => s.got + s.pend > 0);

    // lanes by side of the screen
    await open('rhythm');
    for (let i = 0; i < 3; i++) {
      const lane = await S(s => s.notes.find(n => !n.done).lane);
      await until(s => { const n = s.notes.find(n => !n.done); return n.t - s.t < 0.12; });
      const before = await S(s => s.hits); await tap(W * (lane + 0.5) / 3, H * 0.4); assert.ok(await S(s => s.hits) > before, 'rhythm tap');
    }

    // one thumb drags the spark
    await open('focus');
    let fx = W * 0.7, fy = H * 0.35; await touch('touchStart', [fx, fy]); await frames(2);
    for (let i = 0; i < 12; i++) { const [dx, dy] = await S(s => [s.panel.tx - s.cx, s.panel.ty - s.cy]); fx += dx * 60; fy -= dy * 60; await touch('touchMove', [fx, fy]); await frames(3); }
    await until(s => s.k > 0.05); await touch('touchEnd');

    // dragging the picture winds the tape
    await open('scrub');
    await touch('touchStart', [W * 0.55, H * 0.3]); for (let i = 1; i <= 8; i++) { await touch('touchMove', [W * 0.55 + i * 12, H * 0.3]); await frames(1); } await touch('touchEnd'); await until(s => s.v > 0.05);

    // any tap works the next control
    await open('steps'); await tap(W / 2, H * 0.35); await until(s => s.i === 1); await p.waitForTimeout(300); await tap(W / 2, H * 0.35); await until(s => s.i === 2 && !s.miss);

    // tap to jump while running
    await open('run'); await tap(W * 0.6, H * 0.3); await until(s => s.h > 0 || s.air > 0);

    for (const key of ['fly', 'aim', 'shoot', 'duel', 'tug', 'rhythm', 'focus', 'balance', 'sneak', 'search', 'run', 'scrub', 'keypad', 'steps-mix', 'stash', 'herd', 'scan', 'mash']) {
      await open(key); await p.waitForTimeout(500);
      const bad = await p.evaluate(() => {
        const W = innerWidth, H = innerHeight, out = [], seen = e => e && e.getClientRects().length > 0 && getComputedStyle(e).opacity !== '0';
        const box = e => e.getBoundingClientRect(), hit = (a, b) => a.left < b.right - 3 && b.left < a.right - 3 && a.top < b.bottom - 3 && b.top < a.bottom - 3;
        const P = document.getElementById('panel');
        if (seen(P)) { const r = box(P); if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) out.push('panel offscreen'); for (const e of document.querySelectorAll('.tb, #tl, #pauseBtn')) if (seen(e) && hit(r, box(e))) out.push('panel over ' + (e.id || e.dataset.btn)); }
        for (const e of document.querySelectorAll('.tb, #panel button')) { if (!seen(e)) continue; const r = box(e); if (!e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) out.push('covered ' + (e.dataset.btn || e.textContent)); }
        return out;
      });
      for (const f of bad) faults.push(`${W}x${H} ${key}: ${f}`);
      if (shots) await p.screenshot({ path: `${shots}/${key}-${W}x${H}.jpg`, type: 'jpeg', quality: 80 });
    }
    console.log(`${W}x${H}: touch OK`);
    await ctx.close();
  }
  assert.deepEqual(errors, []); assert.deepEqual(faults, []);
} finally { await b.close(); srv.close(); }
