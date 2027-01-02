// Every device: overlays keep to the edges at phone, tablet and desktop sizes, and every mechanic can be
// finished by touch alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { flush } from '../../../games/the-matrix/core/game.js';
import { autoplay } from '../../../games/the-matrix/core/headless.js';
import { chapters } from '../../../games/the-matrix/acts/awakening/index.js';
import * as play from '../../../games/the-matrix/acts/awakening/play.js';
import { makeFinger, feed } from '../../../games/the-matrix/acts/awakening/touch.js';
import { huntBox, signBox, pillBox, traceBox } from '../../../games/the-matrix/acts/awakening/hud.js';
import { A } from '../../../games/the-matrix/acts/awakening/tuning.js';
import { frame, shot, bodyPoint } from '../../../games/the-matrix/acts/awakening/lib.js';
import { project, viewFov } from '../../../games/the-matrix/core/layout.js';
import { audit, recorder, problems, SIZES } from '../tools/overlay.mjs';
import { CASES, OVERLAYS, show, stage } from './gallery.mjs';

const VIEWS = SIZES.split(',').map(v => { const [w, h] = v.replace('t', '').split('x').map(Number); return { v, w, h, touch: v.endsWith('t') }; });
const DT = 1 / 60;

test('every painter keeps words at the edges and readable on every screen', async () => {
  const bad = [];
  for (const name of [...Object.keys(CASES), ...Object.keys(OVERLAYS)]) for (const V of VIEWS) {
    const S = await show(name, V.touch), o = S.s || S.g.ui.screen, R = recorder();
    S.draw(R.c, V.w, V.h);
    if (o.diegetic) continue;
    for (const [what, b] of problems(R.out, V.w, V.h, V.touch && !S.g.cine)) bad.push(`${name} ${V.v}: ${what} "${b.s}"`);
    for (const b of R.out) if (b.s.trim().length > 1 && b.fs < 11.9) bad.push(`${name} ${V.v}: ${b.fs}px "${b.s}"`);
    if (V.touch) for (const b of R.out) if (/\{|Press |any key|WASD/.test(b.s)) bad.push(`${name} ${V.v}: keyboard wording "${b.s}"`);
  }
  assert.deepEqual(bad, []);
});

for (const id of Object.keys(chapters)) test(`${id}: overlays keep to the edges`, async () => {
  const r = await audit(id, { every: 1 });
  assert.equal(r.state, 'done'); assert.deepEqual(r.found, []);
});

test('instruments and pill targets fit on screen and are large enough to touch', async () => {
  for (const V of VIEWS) {
    const g = await stage(); g.input.device = V.touch ? 'touch' : 'keys';
    const H = huntBox(V.w, V.h, g); assert.ok(H.hx >= 0 && H.hx + H.hw <= V.w && H.hy >= 0 && H.hy + H.hh <= V.h && H.R > 50, `hunt ${V.v}`);
    if (V.h > V.w) assert.ok(H.hy > V.h * 0.6, `hunt leaves the picture clear ${V.v}`);
    const B = signBox(V.w, V.h, g); assert.ok(B.x >= 0 && B.y >= 0 && B.x + B.w <= V.w && B.y + B.h <= V.h, `sign ${V.v}`);
    const P = pillBox(V.w, V.h, g); assert.ok(P.bw >= 88 && V.w / 2 - P.dx - P.bw / 2 >= 0 && P.y > 0 && P.y < V.h, `pills ${V.v}`);
  }
});

// ---------------------------------------------------------------- touch
async function phone(w = 390, h = 844) {
  const g = await stage(); g.input.device = 'touch';
  const f = g.awkFinger = makeFinger(); f.w = w; f.h = h;
  let t = 0;
  const T = {
    g, w, h, get t() { return t; }, get s() { return g.ui.activity; },
    down: (x, y) => feed(g, 'down', 1, x, y, t), move: (x, y) => feed(g, 'move', 1, x, y, t), up: () => feed(g, 'up', 1, f.x, f.y, t),
    async step(sec = DT) { for (let i = 0; i < Math.max(1, Math.round(sec / DT)); i++) { g.step(DT); await flush(); t += DT; } },
    async tap(x = w / 2, y = h / 2) { T.down(x, y); await T.step(); T.up(); await T.step(); },
    async drag(x, y, dx, dy, sec = 0.3) { T.down(x, y); const n = Math.round(sec / DT); for (let i = 1; i <= n; i++) { T.move(x + dx * i / n, y + dy * i / n); await T.step(); } T.up(); await T.step(); },
    start(p) { const r = { done: false }; p.then(v => { r.done = true; r.value = v; }); return r; },
    async ready(p) { const r = T.start(p); await flush(); if (T.s) T.s.view = [w, h]; await T.step(0.3); return r; },
    async until(r, each, max = 30) { const end = t + max; while (!r.done && t < end) { await each(T.s); await T.step(); } assert.ok(r.done, 'finished by touch'); return r.value; },
  };
  return T;
}
const eye = [0, 1.6, 0];

test('touch: holding and tapping anywhere drives press mechanics', async () => {
  for (const [w, h] of [[390, 844], [844, 390]]) {
    const T = await phone(w, h), { g } = T;
    for (const f of [() => play.breathe(g, { n: 1 }), () => play.struggle(g, { need: 6 }), () => play.climb(g, g.spawn('x', 'trinity', [0, 0, 0]), [0, 3, 0])]) {
      const r = await T.ready(f());
      if (/climb/.test(T.s.kind)) await T.until(r, () => T.tap()); else { T.down(w / 2, h / 2); await T.until(r, () => {}); T.up(); }
      assert.ok(!g.input.down.interact, 'the hold is released');
    }
    let r = await T.ready(play.tap(g, 'x')); await T.tap(); assert.ok(r.done);
    r = await T.ready(play.possessed(g, 'hello')); await T.until(r, () => T.tap(), 3);
    r = await T.ready(play.timing(g, { n: 2 })); await T.until(r, s => (Math.abs(s.v - s.c) < s.w * 0.5 && s.t > 0.4 ? T.tap() : 0));
    r = await T.ready(play.rhythm(g, { n: 4 })); await T.until(r, s => { const i = Math.round(s.b); return i > 0 && i !== s.last && Math.abs(s.b - i) < 0.05 ? T.tap() : 0; });
    assert.equal(r.value, true);
  }
});

test('touch: corner buttons follow the device in use', async () => {
  const T = await phone(), { g } = T; g.input.device = 'keys';
  const r = await T.ready(play.tap(g, 'x')); assert.deepEqual(g.ui.touch, ['interact']);
  g.input.device = 'touch'; await T.step(); assert.deepEqual(g.ui.touch, []);
  await T.tap(); assert.ok(r.done);
});

test('touch: dragging steers the trace, the probe, the lock and the signature', async () => {
  const T = await phone(), { g, w, h } = T;
  let r = await T.ready(play.trace(g)); T.down(w / 2, h / 2);
  await T.until(r, s => { const B = traceBox(w, h, s); T.move(w / 2, B.y0 + B.bh * (1 - s.band)); }, 40);
  r = await T.ready(play.signalLock(g)); let x = w / 2; T.down(x, h / 2);
  await T.until(r, s => { x += (s.target - s.cur) / 1.2 * w; T.move(x, h / 2); });
  r = await T.ready(play.extract(g)); x = w / 2; let y = h / 2; T.down(x, y);
  while (!T.s.phase && T.t < 200) { const k = huntBox(w, h, g).R / 1.3; x += (T.s.bx - T.s.cx) * k; y -= (T.s.by - T.s.cy) * k; T.move(x, y); await T.step(); }
  assert.equal(T.s.phase, 1); T.up(); await T.step();
  await T.until(r, s => (s.t - s.t1 > 0.5 && Math.abs(s.needle - 0.5) < s.win * 0.5 ? T.tap() : 0));
  r = await T.ready(play.sign(g)); const B = signBox(w, h, g); await T.drag(B.x + 20, B.y + 20, B.w - 40, B.h - 40); await T.drag(B.x + 20, B.y + B.h - 20, B.w - 40, 40 - B.h); await T.step(0.5);
  assert.ok(r.done, 'signed');
  r = await T.ready(play.swipe(g, { dir: [0, 1] })); await T.drag(w / 2, h / 2, 0, -w * A.touchSwipe * 1.1); assert.ok(r.done, 'swiped');
  r = await T.ready(play.swipe(g, { dir: [0, 1] })); await T.drag(w / 2, h / 2, 0, w * 0.3); assert.ok(!r.done, 'the wrong way does nothing');
  T.down(w / 2, h / 2); await T.until(r, () => {});
});

test('touch: pills, targets and points of interest answer a finger on them', async () => {
  for (const [w, h] of [[390, 844], [844, 390], [1180, 820]]) {
    const T = await phone(w, h), { g } = T, B = pillBox(w, h, g);
    let r = await T.ready(play.pills(g)); T.down(w / 2 - B.dx, B.y); assert.equal(await T.until(r, () => {}, 3), 'blue');
    r = await T.ready(play.spots(g, { spots: [{ at: [0.3, 1.5, 5] }, { at: [-0.3, 1.8, 5] }] }));
    await T.tap(5, 5); assert.equal(T.s.found, 0);
    for (const p of [[0.3, 1.5, 5], [-0.3, 1.8, 5]]) { const [x, y] = project(g, p, w, h); await T.tap(x + 15, y + 10); }
    assert.ok(r.done, 'spots');
    r = await T.ready(play.lookAround(g, eye, 0, [{ at: [0.8, 1.7, 5], label: 'x' }], { dwell: 20 }));
    const [x, y] = project(g, [0.8, 1.7, 5], w, h); await T.tap(x, y); await T.until(r, () => {}, 2);
    r = await T.ready(play.lookAround(g, eye, 0, [{ at: [3, 1.6, 5], label: 'x' }], { dwell: 0.3 }));
    const y0 = T.s.yaw; await T.drag(w * 0.3, h / 2, w * 0.2, 0); assert.ok(T.s.yaw > y0, 'the view follows the finger'); g.tasks.find(k => k.kind === 'activity').cancel(1); await T.step();
    r = await T.ready(play.attend(g, { eye, at: [0, 1.6, 5], lines: [3], spots: [{ at: [0.9, 1.6, 5], label: 'x' }] }));
    const [ax, ay] = project(g, [0.9, 1.6, 5], w, h); await T.tap(ax, ay); assert.equal(await T.until(r, () => {}), 1);
    r = await T.ready(play.focus(g, { eye, at: [0, 1.6, 5], sec: 2 })); T.down(w / 2, h / 2); let fx = w / 2, fy = h / 2;
    await T.until(r, s => { const k = h / (2 * Math.tan(s.fov * Math.PI / 360)) / A.touchLookGain; fx -= s.ox * k * 0.3; fy -= s.oy * k * 0.3; T.move(fx, fy); });
  }
});

test('touch: the ledge can be walked with the stick alone', async () => {
  const T = await phone(), { g } = T;
  const r = await T.ready(play.ledge(g, { onMove() {} }));
  const v = await T.until(r, s => { g.input.mx = Math.max(-1, Math.min(1, -s.sway * 5 - s.vel)); g.input.my = 0.8; }, 30);
  assert.equal(v, 'end');
});

test('a finger held across two activities does not leak into the second', async () => {
  const T = await phone(), { g } = T;
  const a = await T.ready(play.struggle(g, { need: 2 })); T.down(100, 100); await T.until(a, () => {});
  const b = await T.ready(play.struggle(g, { need: 2 })); await T.step(0.5); assert.ok(!b.done);
  T.up(); T.down(100, 100); await T.until(b, () => {});
});

test('upright screens keep framed subjects near the centre', async () => {
  const g = await stage(), a = g.spawn('a', 'neo', [0, 0, 0, 0]), b = g.spawn('b', 'trinity', [0, 0, 2, Math.PI]);
  for (const [w, h] of [[390, 844], [820, 1180]]) {
    g.aspect = w / h;
    frame(g, a, 'mcu', { x: -0.4, ang: 20 }); await g.advance(1);
    const [x] = project(g, a.eye, w, h); assert.ok(Math.abs(x / w - 0.5) < 0.12, `single at ${x / w}`);
    frame(g, a, 'ms', { with: b }); await g.advance(1);
    for (const p of [a, b]) { const [px] = project(g, p.eye, w, h); assert.ok(px > 0 && px < w, `two-shot subject at ${px}`); }
    for (const side of [1, -1]) {
      frame(g, a, 'ms', { with: b, side, ang: 10 }); await g.advance(1);
      assert.ok(g.cam.pos[2] > 1, 'two-shot faces its subject');
      for (const p of [a, b]) { const [px] = project(g, p.eye, w, h); assert.ok(px > w * 0.08 && px < w * 0.92, `two-shot subject at ${px}`); }
    }
    frame(g, a, 'ms', { tall: { x: 0.4, y: 0.3 } }); await g.advance(1);
    const [tx, ty] = project(g, bodyPoint(a), w, h); assert.ok(Math.abs(tx / w - 0.7) < 0.03 && Math.abs(ty / h - 0.35) < 0.03, `override at ${tx / w}, ${ty / h}`);
    shot(g, [0, 1, -6], [0, 1, 0], { fov: 30, span: 3 }); await g.advance(1);
    const [l] = project(g, [-1.4, 1, 0], w, h); assert.ok(l > 0 && l < w || viewFov(g.cam.fov, w / h) >= A.tallMaxFov - 1, 'span fits');
  }
});

test('every target to inspect lies inside the picture on upright screens', async () => {
  for (const [w, h] of [[390, 844], [820, 1180]]) for (const [ch, beat] of [['rooftops', 6], ['white-rabbit', 1], ['interrogation', 1], ['adams-street', 4]]) {
    let seen = 0;
    await autoplay(ch, { beat, single: true, quick: true, aspect: w / h, each(g) {
      const s = g.ui.activity; if (s?.kind !== 'spots') return;
      s.view = [w, h]; if (s.fitted === undefined) return;
      seen++;
      for (const t of s.list) { const [x, y, z] = project(g, t.at, w, h); assert.ok(z > 0 && x > 20 && x < w - 20 && y > 60 && y < h - 60, `${ch} ${w}x${h}: ${t.label} at ${Math.round(x)},${Math.round(y)}`); }
    } });
    assert.ok(seen, `${ch} has targets`);
  }
  // Fitting targets keeps the composition chosen for upright screens.
  const T = await phone(); T.g.aspect = 390 / 844;
  shot(T.g, [0, 1.6, 0], [0, 1.6, 5], { fov: 40, tall: { pos: [1, 2, 0], look: [0, 1.6, 5] } });
  await T.ready(play.spots(T.g, { spots: [{ at: [0.5, 1.6, 5] }] }));
  assert.ok(Math.abs(T.g.cam.pos[0] - 1) < 0.01);
});

test('in portrait, direct-touch prompts sit below the picture where the corner controls would be', async () => {
  for (const name of ['swipe', 'struggle', 'lock', 'tap', 'timing', 'breathe', 'pills']) {
    const S = await show(name, true), R = recorder(); S.draw(R.c, 390, 844);
    assert.ok(R.out.some(b => b.y > 844 - 250), `${name} uses the free strip`);
  }
});

test('act 1 code avoids what Safari on iOS lacks', () => {
  const dir = new URL('../../../games/the-matrix/acts/awakening/', import.meta.url), bad = [];
  const walk = d => { for (const e of readdirSync(d, { withFileTypes: true })) { const u = new URL(e.name + (e.isDirectory() ? '/' : ''), d); if (e.isDirectory()) walk(u); else if (e.name.endsWith('.js')) { const s = readFileSync(u, 'utf8'); for (const re of [/\(\?<[=!]/, /\b(c|ctx|x|g2)\.filter\s*=/, /deviceMemory/, /requestIdleCallback/, /OffscreenCanvas/, /requestPointerLock/, /backdrop-filter/, /\.roundRect\(/]) if (re.test(s)) bad.push(`${e.name}: ${re}`); } } };
  walk(dir); assert.deepEqual(bad, []);
});

test('the crane kick orbit holds Trinity from head to foot on every screen', async () => {
  for (const [w, h] of [[1280, 720], [844, 390], [390, 844], [820, 1180]]) {
    let seen = 0;
    await autoplay('trace', { beat: 3, single: true, aspect: w / h, each(g) {
      if (!g.awk?.stage || g.scale > 0.05) return;
      seen++;
      const p = g.player.pos, bar = h > w ? 0.07 : 0.105;
      for (const y of [1.15, 2.35]) {
        const [x, sy, z] = project(g, [p[0], y, p[2]], w, h);
        assert.ok(z > 0 && x > w * 0.1 && x < w * 0.9 && sy > h * bar && sy < h * (1 - bar), `${w}x${h}: ${y} m at ${Math.round(x)},${Math.round(sy)}`);
      }
    } });
    assert.ok(seen > 30, 'orbit ran');
  }
});

test('direct touch leaves other acts\' set pieces alone', async () => {
  const T = await phone();
  // rescue keeps its own finger state, an object, under the same name.
  T.g.activity({ control: 'none', state: { finger: { down: true, x: 10, y: 10 } }, update() {} });
  assert.equal(T.down(100, 700), false);
  T.s.finger = 'drag';
  assert.equal(T.down(100, 700), true);
});
