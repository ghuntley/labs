import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, readdir } from 'node:fs/promises';
import { CHUNK } from '../../games/skyspine/js/course.js';
import { controls } from '../../games/skyspine/js/input.js';
import { disarm, racer, step } from '../../games/skyspine/js/race.js';
import { tuning } from '../../games/skyspine/js/tuning.js';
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

test('one stick and three distinct actions, documented for touch and keyboard', async () => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const name of ['stick', 'knob', 'flipIcon', 'flip', 'trick', 'tuck']) assert.ok(ids.includes(name));
  assert.doesNotMatch(html, /id="(hop|left|right|brake)"|brak|drift/i);
  assert.match(html, /id="keys".*W.*↑.*Space.*Release jump.*S.*↓.*F.*Flip.*E.*J.*Shift.*Trick/);
  assert.match(html, /id="guide"[\s\S]*Hold to tuck, release to jump[\s\S]*Double Backflip[\s\S]*Frontflip[\s\S]*360 Cork[\s\S]*Barrel Roll/);
  assert.doesNotMatch(await read('style.css'), /#(left|right|brake)\b/);
  for (const name of ['audio', 'bike', 'input', 'main', 'net', 'race', 'valley', 'view']) {
    assert.doesNotMatch(await read(`js/${name}.js`), /\b(brak\w*|drift|skid)\b/i, name);
  }
});

function setup(t, options = tuning) {
  const buttons = ['tuck', 'flip', 'trick'];
  const nodes = Object.fromEntries([...buttons, 'scene', 'game', 'drive', 'stick', 'knob'].map(id => [id, Object.assign(new EventTarget(), {
    id, style: {}, offsetWidth: 60, classList: { add() {}, remove() {} },
    getBoundingClientRect: () => ({ left: 20, top: 20, width: 160, height: 160 }),
    setAttribute(_, value) { this.pressed = value; }, setPointerCapture() {},
  })]));
  nodes.drive.querySelectorAll = () => buttons.map(id => nodes[id]);
  globalThis.window = new EventTarget();
  globalThis.document = { getElementById: id => nodes[id], querySelector: () => null, body: { dataset: { screen: 'play' } } };
  t.after(() => { delete globalThis.window; delete globalThis.document; });
  const r = racer(), commands = [];
  const input = controls(id => commands.push(id), () => {}, name => disarm(r, name), options);
  const key = (type, code) => window.dispatchEvent(Object.assign(new Event(type), { code }));
  const pointer = (type, name = 'tuck', pointerId = 1, x = 0, y = 0) => {
    const target = type === 'pointerdown' || type === 'lostpointercapture' ? nodes[name] : window;
    target.dispatchEvent(Object.assign(new Event(type), { pointerId, clientX: 100 + x, clientY: 100 + y }));
  };
  return { ...input, key, pointer, r, nodes, commands };
}

test('only the final physical release pops; pause, blur, pointer cancellation and lost capture disarm it', t => {
  const { r, keys, clear, key, pointer } = setup(t);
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
  clear(); assert.ok(!keys.flipTap && !keys.trickTap && !keys.jump);
});

test('all keyboard aliases share analogue steering, preserve tap direction and never slow a grounded bike', t => {
  const { keys, clear, key, commands } = setup(t);
  for (const code of ['KeyS', 'ArrowDown', 'KeyF']) {
    const rider = racer(), coast = racer();
    key('keydown', code);
    assert.ok(keys.flip && !('brake' in keys));
    while (rider.time < 0.54) {
      step(rider, keys, tuning.stepSec); step(coast, {}, tuning.stepSec);
      keys.flipTap = false; // Race.frame consumes one press, not a new tap on every step.
    }
    assert.deepEqual(rider, coast);
    key('keyup', code);
    key('keydown', code); key('keyup', code);
    step(rider, { ...keys, jump: true }, tuning.stepSec);
    assert.equal(rider.flip, 'backflip');
    clear();
  }
  for (const [code, steer] of [['KeyA', -1], ['ArrowLeft', -1], ['KeyD', 1], ['ArrowRight', 1]]) {
    key('keydown', code);
    assert.equal(keys.steer, steer);
    key('keydown', 'KeyF'); key('keyup', 'KeyF'); key('keyup', code);
    assert.equal(keys.steer, 0);
    assert.equal(keys.flipTap.steer, steer);
    clear();
  }
  for (const code of ['KeyE', 'KeyJ', 'ShiftLeft', 'ShiftRight']) {
    key('keydown', code); key('keyup', code);
    const r = racer();
    step(r, { ...keys, jump: true }, 1 / 120);
    assert.equal(r.trick, 'tailwhip');
    clear();
  }
  for (const code of ['KeyC', 'KeyR', 'Escape']) key('keydown', code);
  assert.deepEqual(commands, ['camera', 'restart', 'pause']);
});

test('newest physical direction wins through overlaps and restores aliases, then the captured stick', t => {
  const { key, pointer, keys, clear } = setup(t);
  pointer('pointerdown', 'stick', 7, -28);
  assert.ok(Math.abs(keys.steer + 0.5) < 1e-9);
  key('keydown', 'KeyA'); key('keydown', 'ArrowRight');
  window.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyA', repeat: true }));
  assert.equal(keys.steer, 1);
  key('keydown', 'KeyF'); key('keyup', 'KeyF');
  key('keydown', 'ArrowLeft');
  assert.equal(keys.steer, -1);
  assert.equal(keys.flipTap.steer, 1);
  key('keyup', 'ArrowLeft'); assert.equal(keys.steer, 1);
  key('keyup', 'ArrowRight'); assert.equal(keys.steer, -1);
  key('keyup', 'KeyA'); assert.ok(Math.abs(keys.steer + 0.5) < 1e-9);
  key('keydown', 'KeyD'); clear(); key('keyup', 'KeyD');
  assert.equal(keys.steer, 0);
});

test('the shared input adapter retains neutral overlap without the Skyspine switch', t => {
  const { key, keys } = setup(t, {});
  key('keydown', 'KeyD'); key('keydown', 'KeyA');
  assert.equal(keys.steer, 0);
});

test('radial stick has a dead zone, continuous throw and independent capture, even when capture fails', t => {
  const { keys, pointer, clear, nodes, key } = setup(t);
  nodes.stick.setPointerCapture = () => { throw Error('no capture'); };
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur', 'resize', 'clear']) {
    pointer('pointerdown', 'stick', 7, -6);
    assert.equal(keys.steer, 0);
    for (const x of [7, 17, 28, 40, 50, 100]) {
      pointer('pointermove', 'stick', 7, x);
      assert.ok(Math.abs(keys.steer - Math.min(1, (x - 6) / 44)) < 1e-9);
    }
    pointer('pointermove', 'stick', 7, -300, -400);
    assert.equal(keys.steer, -0.6); assert.equal(keys.stickY, -0.8);
    assert.match(nodes.knob.style.transform, /-30px,-40px/);
    pointer('pointerdown', 'stick', 8, 50); pointer('pointerup', 'stick', 8);
    key('keydown', 'KeyD'); assert.equal(keys.steer, 1);
    key('keyup', 'KeyD'); assert.equal(keys.steer, -0.6);
    pointer('pointerdown', 'tuck', 1); pointer('pointerdown', 'flip', 2); pointer('pointerdown', 'trick', 3);
    assert.ok(keys.tuck && keys.flip && keys.trick && keys.flipTap.tuck);
    assert.equal(keys.trickTap.stickY, -0.8);
    if (end === 'clear') clear();
    else if (end === 'blur' || end === 'resize') window.dispatchEvent(new Event(end));
    else pointer(end, 'stick', 7);
    pointer('pointermove', 'stick', 7, 50);
    assert.equal(keys.steer, 0); assert.equal(keys.stickY, 0);
    assert.equal(nodes.knob.style.transform, '');
    if (end.startsWith('pointer') || end === 'lostpointercapture') assert.ok(keys.tuck && keys.flip && keys.trick);
    clear();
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
  assert.match(input, /\[\$\('scene'\), stick, \.\.\.\$\('drive'\)\.querySelectorAll\('button'\)\]/);
  assert.match(await read('js/audio.js'), /try \{[\s\S]*AudioContext/);
  assert.match(await read('js/view.js'), /if \(!gl\) throw/);
  const css = await read('style.css');
  for (const edge of ['left', 'right', 'top', 'bottom']) assert.ok(css.includes(`env(safe-area-inset-${edge})`));
  for (const name of ['touch-action:none', 'touch-action:manipulation', '-webkit-touch-callout:none', 'overscroll-behavior:none', '-webkit-user-select:none']) assert.ok(css.includes(name));
});
