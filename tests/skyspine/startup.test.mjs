import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, readdir } from 'node:fs/promises';
import { CHUNK } from '../../games/skyspine/js/course.js';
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
