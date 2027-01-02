import test from 'node:test';
import assert from 'node:assert/strict';
import { layout, clearZone, inClear, dockText, project } from '../../games/the-matrix/core/layout.js';
import { SCREENS, drawActivity } from '../../games/the-matrix/app/screens.js';
import { recorder, problems, SIZES } from './tools/overlay.mjs';

const views = SIZES.split(',').map(v => [...v.replace('t', '').split('x').map(Number), v.endsWith('t')]);
const fake = touch => ({ realTime: 10, cine: false, input: { device: touch ? 'touch' : 'keys' }, ui: {}, cam: { pos: [0, 0, 0], look: [0, 0, 5], fov: 50 } });

test('docks stay outside the clear middle on every screen shape', () => {
  for (const [w, h, t] of views) {
    const L = layout(w, h, fake(t));
    for (const d of ['top', 'bottom', 'left', 'right', 'bottom']) {
      const r = L.claim(d, 30, 300);
      assert.ok(!inClear(w, h, r.x, r.y, r.w, r.h, t), `${d} at ${w}x${h}`);
      assert.ok(r.x >= 0 && r.y >= 0 && r.r <= w && r.b <= h);
    }
    assert.ok(inClear(w, h, w / 2, clearZone(w, h, t).cy, 0, 0, t));
  }
});

test('built-in overlays keep text at the edges', () => {
  for (const [w, h, t] of views) {
    const g = fake(t), R = recorder();
    SCREENS.terminal(R.c, w, h, { t0: 0, lines: ['Wake up', 'Follow the white rabbit'] }, g);
    SCREENS.card(R.c, w, h, { t0: 0, text: 'Some choices only lead back', sub: 'The road you know' }, g);
    SCREENS.cctv(R.c, w, h, { t0: 0, label: 'ROOM 7' }, g);
    drawActivity(R.c, w, h, { text: 'Keep the marker inside the band while the signal drifts', bars: [{ label: 'Signal', v: 0.5 }, { label: 'Balance', v: 0.4, lo: 0.3, hi: 0.6 }] }, g);
    dockText(R.c, layout(w, h, g), 'right', 'Perfect');
    assert.ok(R.out.length > 6);
    assert.deepEqual(problems(R.out, w, h, t), []);
  }
  const R = recorder(); R.c.fillText('Middle', 600, 360); assert.equal(problems(R.out, 1280, 720)[0][0], 'middle');
});

test('projection centres the look point', () => { const [x, y, z] = project(fake(false), [0, 0, 5], 800, 600); assert.deepEqual([x, y, z], [400, 300, 5]); });

test('the pause menu covers the HUD, so open choices cannot take its clicks', async () => {
  const css = (await import('node:fs')).readFileSync(new URL('../../games/the-matrix/style.css', import.meta.url), 'utf8');
  const z = sel => +(new RegExp(`^${sel} \\{[^}]*z-index: *(\\d+)`, 'm').exec(css)?.[1] ?? 0);
  assert.ok(z('\\.modal') > z('#hud'), `modal ${z('\\.modal')} under HUD ${z('#hud')}`);
});
