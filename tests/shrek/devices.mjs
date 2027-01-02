// Real scenes on phone, tablet and desktop viewports: nothing off screen, no words in the middle,
// touch controls clear of one another. Serves the game itself.
// node tests/shrek/devices.mjs   (ENGINE=webkit for Safari's engine, SHOTS=dir, ONLY=phone,tablet, Q=low)
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { serve } from './tools/serve.mjs';
import { launch, playwright } from './tools/browser.mjs';

const SIZES = { phone: [390, 844, 1], wide: [844, 390, 1], small: [667, 375, 1], tablet: [820, 1180, 1], tabwide: [1180, 820, 1], desk: [1280, 720, 0] };
// [chapter, scene, what to wait for]
const MOMENTS = [
  ['storybook', 0, 'use'], ['onions', 0, 'talk'], ['tournament', 2, 'fight'], ['tournament', 3, 'game'],
  ['trueform', 0, 'choice'], ['storybook', 4, 'game'], ['keep', 4, 'choice'], ['everafter', 2, 'game'],
];
const WAIT = {
  use: 'g.ui.use', talk: 'g.line && g.ui.goal && !g.cine', fight: 'g.sys.fight && g.sceneT > 6',
  game: 'g.ui.game && (g.ui.game.t ?? 2) > 1.5', choice: 'g.ui.choice',
};
const shots = process.env.SHOTS; if (shots) mkdirSync(shots, { recursive: true });
const srv = await serve(0), url = `http://127.0.0.1:${srv.address().port}/games/shrek/?q=${process.env.Q || 'min'}`;
const browser = process.env.ENGINE === 'webkit' ? await playwright().webkit.launch() : await launch();
const problems = [];

// Everything with words or a control, measured in the page.
function measure() {
  const W = innerWidth, H = innerHeight, out = [], boxes = [];
  const seen = e => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0.05 ? r : null; };
  const name = e => e.id || e.className || e.tagName;
  for (const e of document.querySelectorAll('#tl > *, #tc > *, #tr > *, #bc > *, #touch button, #stick')) {
    const r = seen(e); if (!r) continue;
    const text = e.textContent.trim(), x = (r.left + r.right) / 2 / W, y = (r.top + r.bottom) / 2 / H;
    if (r.left < -2 || r.top < -2 || r.right > W + 2 || r.bottom > H + 2) out.push(`${name(e)} off screen`);
    if (text && e.id !== 'choice' && x > 0.35 && x < 0.65 && y > 0.38 && y < 0.62) out.push(`${name(e)} in the middle`);
    boxes.push([name(e), r, !!e.closest('#touch')]);
  }
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const [a, A, ta] = boxes[i], [b, B, tb] = boxes[j]; if (!ta && !tb) continue;
    const w = Math.min(A.right, B.right) - Math.max(A.left, B.left), h = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
    if (w > 6 && h > 6) out.push(`${a} overlaps ${b}`);
  }
  return out;
}

try {
  for (const [dev, [width, height, touch]] of Object.entries(SIZES)) {
    if (process.env.ONLY && !process.env.ONLY.split(',').includes(dev)) continue;
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: !!touch, deviceScaleFactor: 1 }), p = await ctx.newPage();
    p.setDefaultTimeout(120000);
    p.on('pageerror', e => problems.push(`${dev}: ${e.message}`));
    const press = s => (touch ? p.tap(s) : p.click(s)), snap = n => shots && p.screenshot({ path: `${shots}/${dev}-${n}.png` });
    await p.goto(url); await p.waitForSelector('body[data-screen=menu]', { state: 'attached' }); await snap('menu');
    for (const d of ['book', 'modes', 'opts', 'help']) {
      await press(`[data-open=${d}]`); await p.waitForSelector(`#d-${d}[open]`); await p.waitForTimeout(250); await snap(d);
      const r = await p.locator(`#d-${d}`).boundingBox();
      if (r.x < -1 || r.y < -1 || r.x + r.width > width + 1 || r.y + r.height > height + 1) problems.push(`${dev}: ${d} dialog off screen`);
      await press(`#d-${d} [data-close]`); await p.waitForSelector(`#d-${d}:not([open])`, { state: 'attached' });
    }
    await p.goto(`${url}&trailer=1`); await p.waitForFunction(() => window.__TRAILER__?.ready);
    for (const [ch, sc, what] of MOMENTS) {
      const res = await p.evaluate(async ({ ch, sc, cond, touch }) => {
        const T = window.__TRAILER__; document.body.classList.remove('capture'); await T.load(ch, sc, { hud: true }); T.touch(touch); const g = T.app.g; g.input.namer = a => T.app.dev.label(a);
        const t = await T.until(new Function('g', `return (${cond})`), 240);
        if (/use|choice/.test(cond)) g.auto = false;
        await T.step(1 / 30, 12, true); await T.step(1 / 30, 4); await new Promise(r => setTimeout(r, 500)); await T.step(1 / 60, 2);
        return { t, ...T.state() };
      }, { ch, sc, cond: WAIT[what], touch: !!touch });
      const at = `${dev} ${ch}/${sc} ${what}`;
      if (res.t < 0) problems.push(`${at}: never happened`);
      for (const f of [...(res.faults || []), ...(res.error ? [res.error] : []), ...await p.evaluate(measure)]) problems.push(`${at}: ${f}`);
      await snap(`${ch}-${sc}`);
    }
    await ctx.close(); console.log(dev, 'checked');
  }
  assert.deepEqual(problems, []);
} finally { await browser.close(); srv.close(); }
