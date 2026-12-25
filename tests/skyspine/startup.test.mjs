import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, readdir } from 'node:fs/promises';
import { CHUNK } from '../../games/skyspine/js/course.js';
import { controls } from '../../games/skyspine/js/input.js';
import { racer, step } from '../../games/skyspine/js/race.js';
const read = path => readFile(new URL(`../../games/skyspine/${path}`, import.meta.url), 'utf8');
const html = await read('index.html');

test('single Rocket Loader bypass, direct clicks, early loading and late failure guard', async () => {
  assert.deepEqual(html.match(/<script\b[^>]*>/gi), ['<script data-cfasync="false">']);
  assert.match(html, /button\.onclick\s*=/);
  assert.match(html, /Loading…/);
  assert.match(html, /location\.reload\(\)/);
  assert.match(html, /import\('\.\/js\/main\.js'\)[\s\S]*if \(failed\) return;[\s\S]*game\.init/);
  assert.equal(html.match(/id="play"/g).length, 1);
  assert.match(html, /Endless ridge/);
  assert.match(html, new RegExp(`Every ${CHUNK} m`));
  assert.match(html, /id="endRun"/);
  assert.doesNotMatch(html, /1\.2 km|await saves|Promise\.race/);
  for (const path of ['../index.html', '../../srv/index.html']) {
    const page = await read(path);
    assert.equal(page.split('href="/games/skyspine/"').length, 2);
    assert.match(page, /Skyspine<\/a>.*endless alpine ridge.*canyon gaps/);
  }
});

test('one ollie and one trick control, documented for touch and keyboard', () => {
  assert.equal(html.match(/id="tuck"/g).length, 1);
  assert.equal(html.match(/id="trick"/g).length, 1);
  assert.doesNotMatch(html, /id="hop"|<kbd>Space<\/kbd> Hop/);
  assert.match(html, /id="keys".*W.*↑.*Space.*Release jump.*<kbd>J<\/kbd> Trick/);
  assert.match(html, /id="guide"[\s\S]*Hold to tuck, release to jump[\s\S]*Backflip[\s\S]*Frontflip[\s\S]*360 spin/);
});

test('only the final physical release pops; pause, blur, pointer cancellation and lost capture disarm it', t => {
  const buttons = ['left', 'right', 'brake', 'tuck', 'trick'];
  const nodes = Object.fromEntries([...buttons, 'scene', 'game', 'drive'].map(id => [id, Object.assign(new EventTarget(), {
    id, setAttribute(_, value) { this.pressed = value; }, setPointerCapture() {},
  })]));
  nodes.drive.querySelectorAll = () => buttons.map(id => nodes[id]);
  globalThis.window = new EventTarget();
  globalThis.document = { getElementById: id => nodes[id], querySelector: () => null, body: { dataset: { screen: 'play' } } };
  t.after(() => { delete globalThis.window; delete globalThis.document; });
  const r = racer(), { keys, clear } = controls(() => {}, () => {}, () => { r.charge = r.pump = 0; });
  const key = (type, code) => window.dispatchEvent(Object.assign(new Event(type), { code }));
  const pointer = type => nodes.tuck.dispatchEvent(Object.assign(new Event(type), { pointerId: 1 }));
  for (const code of ['KeyW', 'ArrowUp', 'Space']) key('keydown', code);
  for (let i = 0; i < 45; i++) step(r, keys, 1 / 120);
  assert.ok(r.charge > 0.5 && !r.air);
  key('keyup', 'Space'); key('keyup', 'KeyW');
  assert.ok(keys.tuck && !keys.jump);
  key('keyup', 'ArrowUp');
  assert.ok(!keys.tuck && keys.jump);
  clear(); // even a release waiting for the next physics tick is cancelled
  for (const cancel of [clear, () => window.dispatchEvent(new Event('blur')), () => pointer('pointercancel'), () => pointer('lostpointercapture')]) {
    pointer('pointerdown'); step(r, keys, 1 / 120); cancel(); pointer('pointerup');
    assert.ok(!keys.jump && !keys.tuck && !r.charge);
    step(r, keys, 1 / 120);
    assert.equal(r.air, 0);
  }
  pointer('pointerdown'); pointer('pointerup'); pointer('lostpointercapture');
  step(r, keys, 1 / 120);
  assert.ok(r.air > 0 && !r.tuck);
  key('keydown', 'KeyS'); key('keydown', 'KeyJ'); key('keyup', 'KeyJ'); key('keyup', 'KeyS');
  step(r, keys, 1 / 120);
  assert.equal(r.trick, 'backflip');
  clear(); assert.ok(!keys.trickTap && !keys.jump);
});

test('vendored r170 and no CDN, import maps, Array.at or delegated taps in game code', async () => {
  assert.equal(await read('vendor/three.module.min.js'), await read('../sniper/vendor/three-0.170.0.module.min.js'));
  const files = await readdir(new URL('../../games/skyspine/js/', import.meta.url));
  for (const src of [html, ...await Promise.all(files.map(path => read('js/' + path)))]) {
    assert.doesNotMatch(src, /\.at\s*\(|importmap|cdn\.|unpkg|composedPath|\.closest\(|https:\/\/|\bfetch\(/);
  }
});

test('Safari viewport and pointer-only prevention, capture cleanup, audio and context isolation', async () => {
  assert.match(html, /width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover/);
  const input = await read('js/input.js');
  for (const name of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick', 'touchstart', 'touchmove', 'touchend', 'passive: false',
    'lostpointercapture', 'pointercancel', 'setPointerCapture']) assert.ok(input.includes(name), name);
  assert.match(input, /\[\$\('scene'\), \.\.\.\$\('drive'\)\.querySelectorAll\('button'\)\]/);
  assert.match(await read('js/audio.js'), /try \{[\s\S]*AudioContext/);
  assert.match(await read('js/view.js'), /if \(!gl\) throw/);
  const css = await read('style.css');
  for (const edge of ['left', 'right', 'top', 'bottom']) assert.ok(css.includes(`env(safe-area-inset-${edge})`));
  for (const name of ['touch-action:none', 'touch-action:manipulation', '-webkit-touch-callout:none', 'overscroll-behavior:none', '-webkit-user-select:none']) assert.ok(css.includes(name));
});
