import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { setImmediate as turn } from 'node:timers/promises';
import { runInNewContext } from 'node:vm';
import { audio } from '../../games/hydroplane/js/audio.js';

const html = await readFile(new URL('../../games/hydroplane/index.html', import.meta.url), 'utf8');
const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];

test('Rocket Loader cannot rewrite or reorder the PLAY bootstrap', () => {
  assert.equal(scripts.length, 1);
  assert.match(scripts[0][1], /^\s*data-cfasync="false"\s*$/);
  assert.doesNotMatch(scripts[0][2], /\.bind\s*=|composedPath/);
});

// Exercise the actual inline script, with controlled module delivery instead
// of loading browser modules in Node. No click delegation or event path stub.
function title(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const button = id => ({ id, setAttribute(k, v) { this[k] = v; }, removeAttribute(k) { delete this[k]; } });
  const label = { textContent: 'Play' }, play = button('play'), showdown = button('showdown'), gas = button('gas');
  play.querySelector = () => label;
  const notice = { hidden: true }, scene = button('scene'), drive = { contains: b => b === gas };
  const document = {
    getElementById: id => ({ play, drive, notice, scene })[id],
    querySelectorAll: () => [play, showdown, gas],
  };
  const requests = {}, presses = [], reload = t.mock.fn();
  const load = url => (requests[url] = Promise.withResolvers()).promise;
  runInNewContext(scripts[0][2].replace(/\bimport\(/g, 'load('), {
    document, load, location: { reload }, setTimeout, clearTimeout, console: { warn() {} },
  });
  const init = t.mock.fn(() => {
    label.textContent = 'Play';
    return id => presses.push(id);
  });
  function failed() {
    assert.equal(label.textContent, 'Reload');
    assert.equal(play['aria-busy'], undefined);
    assert.equal(notice.hidden, false);
    assert.match(notice.textContent, /reload/i);
    assert.deepEqual(presses, []);
    play.onclick();
    assert.equal(reload.mock.callCount(), 1);
  }
  return { init, play, label, gas, showdown, presses, failed, main: requests['./js/main.js'],
    view: requests['./js/view.js'], saves: requests['../progress.js'] };
}

for (const slow of ['main', 'view']) test(`a delayed ${slow} queues the mode and exactly one PLAY`, async t => {
  const b = title(t), storage = {};
  b.saves.resolve(storage);
  const modules = { main: { init: b.init }, view: { createView() {} } };
  const fast = slow === 'main' ? 'view' : 'main';
  b[fast].resolve(modules[fast]);
  await turn();
  assert.equal(b.gas.onclick, undefined);
  b.showdown.onclick(); b.play.onclick(); b.play.onclick();
  assert.equal(b.label.textContent, 'Loading…');
  assert.equal(b.play['aria-busy'], 'true');
  assert.equal(b.init.mock.callCount(), 0);
  b[slow].resolve(modules[slow]);
  await turn();
  t.mock.timers.tick(60000);
  assert.equal(b.init.mock.callCount(), 1);
  assert.equal(b.init.mock.calls[0].arguments[2], storage);
  assert.equal(b.play['aria-busy'], undefined);
  assert.deepEqual(b.presses, ['showdown', 'play']);
});

test('a stalled optional save module cannot hold PLAY or initialize the game twice', async t => {
  const b = title(t);
  b.play.onclick(); b.main.resolve({ init: b.init }); b.view.resolve({});
  await turn();
  t.mock.timers.tick(1000);
  await turn();
  b.saves.resolve({});
  await turn();
  assert.equal(b.init.mock.callCount(), 1);
  assert.deepEqual(b.presses, ['play']);
});

test('a timed-out download cannot replace Reload or run a stale tap', async t => {
  const b = title(t);
  b.play.onclick(); b.saves.resolve({}); b.main.resolve({ init: b.init });
  t.mock.timers.tick(15000);
  b.view.resolve({});
  await turn();
  assert.equal(b.init.mock.callCount(), 0);
  b.failed();
});

for (const fault of ['module', 'init', 'frame']) test(`${fault} failure leaves a visible, working Reload`, async t => {
  const b = title(t);
  b.saves.reject(Error('offline'));
  if (fault !== 'frame') b.play.onclick();
  if (fault === 'module') b.main.reject(Error('network'));
  else b.main.resolve({ init: fault === 'init' ? () => { throw Error('WebGL'); } : b.init });
  b.view.resolve({});
  await turn();
  if (fault === 'frame') b.init.mock.calls[0].arguments[1](Error('context lost'));
  t.mock.timers.tick(60000);
  b.failed();
});

test('partially initialized webkitAudioContext cannot break pause, resume or later frames', async t => {
  const close = t.mock.fn(async () => { throw Error('already closed'); });
  globalThis.window = { webkitAudioContext: class {
    createGain() { return { gain: {}, connect() {} }; }
    createBuffer() { throw Error('unavailable'); }
    close = close;
  } };
  t.after(() => delete globalThis.window);
  const sound = audio();
  sound.resume(); sound.stop(); sound.update({}); sound.resume();
  await turn();
  assert.equal(close.mock.callCount(), 1);
});

test('a rejected audio resume is retried by gesture; interrupted automation falls back to silence', async t => {
  const resume = t.mock.fn(async () => { throw Error('gesture required'); }), close = t.mock.fn();
  const node = () => ({ connect() {}, start() {}, frequency: {} });
  globalThis.window = { AudioContext: class {
    sampleRate = 32;
    createGain() { return { ...node(), gain: { setTargetAtTime() { throw Error('interrupted'); } } }; }
    createBuffer() { return { getChannelData: () => new Float32Array(64) }; }
    createBiquadFilter = node;
    createOscillator = node;
    createBufferSource = node;
    resume = resume;
    close = close;
  } };
  t.after(() => delete globalThis.window);
  const sound = audio();
  sound.resume(); await turn(); sound.resume(); await turn();
  assert.equal(resume.mock.callCount(), 2);
  sound.update({ car: { motor: 'V8', top: 75, hz: 47 }, phase: 'pier', speed: 12 });
  sound.stop();
  assert.equal(close.mock.callCount(), 1);
});
