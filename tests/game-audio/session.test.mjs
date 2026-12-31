import test from 'node:test';
import assert from 'node:assert/strict';
import { audioSession } from '../../games/audio-session.js';

// Keep resume pending so no await, timer or worker can satisfy the gesture checks.
function browser(t, navigator = { userAgent: 'iPhone', audioSession: {} }) {
  const calls = [], media = [];
  class Context {
    state = 'suspended';
    sampleRate = 48000;
    currentTime = 0;
    destination = {};
    constructor() { calls.push('create'); }
    resume() { calls.push('resume'); return new Promise(() => {}); }
    async suspend() { this.state = 'suspended'; }
    createBuffer(channels, frames) { return { channels, frames }; }
    createBufferSource() {
      const { destination } = this;
      return {
        connect(to) { this.output = to; },
        start() {
          assert.equal(this.output, destination);
          assert.equal(this.buffer.frames, 1);
          calls.push('prime');
        },
      };
    }
    createGain() {
      const gain = {
        cancelScheduledValues() {},
        setValueAtTime() {},
        linearRampToValueAtTime(v) { this.value = v; },
      };
      return { connect() {}, gain };
    }
  }
  globalThis.window = Object.assign(new EventTarget(), { navigator, webkitAudioContext: Context });
  globalThis.document = new EventTarget();
  document.hidden = false;
  document.createElement = tag => {
    assert.equal(tag, 'audio');
    const el = {
      paused: true,
      setAttribute(k, v) { this[k] = v; },
      async play() { calls.push('play'); this.paused = false; },
      pause() { this.paused = true; },
    };
    media.push(el);
    return el;
  };
  t.after(() => { delete globalThis.window; delete globalThis.document; });
  const fire = type => (type === 'visibilitychange' ? document : window).dispatchEvent(new Event(type));
  return { calls, media, fire };
}

for (const first of ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown']) {
  test(`${first} primes Web Audio and the inline loop synchronously, even before resume settles`, t => {
    const { calls, media, fire } = browser(t);
    let ctx;
    audioSession({ connect(c) { ctx = c; calls.push('connect'); } });
    fire('pageshow');
    fire('visibilitychange');
    assert.deepEqual(calls, []);
    fire(first);
    assert.deepEqual(calls, ['create', 'play', 'resume', 'prime', 'connect']);
    assert.equal(window.navigator.audioSession.type, 'playback');
    assert.equal(media[0].playsinline, '');
    assert.ok(media[0].loop && !media[0].paused);
    const wav = Buffer.from(media[0].src.split(',')[1], 'base64');
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
    assert.equal(wav.readUInt32LE(40), wav.length - 44);
    assert.ok(wav.length > 44 && wav.subarray(44).every(n => !n));
    calls.length = 0;
    fire(first);
    assert.deepEqual(calls, ['resume', 'prime']);
    ctx.state = 'running';
    fire(first);
    assert.deepEqual(calls, ['resume', 'prime']);
    assert.equal(media.length, 1);
  });
}

test('saved mute, unmute, interruption and page restores reuse one graph and respect silence', t => {
  const { calls, media, fire } = browser(t, { platform: 'MacIntel', maxTouchPoints: 5 });
  let ctx, master;
  const session = audioSession({ muted: true, gain: 0.52, connect(c, out) { ctx = c; master = out; } });
  fire('touchstart');
  assert.equal(master.gain.value, 0);
  assert.equal(media.length, 0);
  session.mute(false);
  assert.equal(master.gain.value, 0.52);
  assert.equal(media[0].paused, false);
  calls.length = 0;
  ctx.state = 'interrupted';
  ctx.onstatechange();
  assert.deepEqual(calls, ['resume']);
  document.hidden = true;
  fire('visibilitychange');
  assert.ok(media[0].paused);
  ctx.state = 'interrupted';
  ctx.onstatechange();
  assert.deepEqual(calls, ['resume']);
  document.hidden = false;
  fire('visibilitychange');
  assert.deepEqual(calls.slice(1), ['play', 'resume']);
  session.mute(true);
  calls.length = 0;
  fire('pagehide');
  fire('pageshow');
  fire('click');
  assert.deepEqual(calls, ['resume', 'resume', 'prime']);
  assert.equal(master.gain.value, 0);
  assert.ok(media[0].paused);
  session.mute(false);
  assert.equal(media.length, 1);
  assert.equal(media[0].paused, false);
});

test('a fast page restore recovers even if the old suspend resolves late, without a desktop media loop', async t => {
  const { calls, media, fire } = browser(t, { userAgent: 'desktop' });
  let ctx, finish;
  audioSession({ connect(c) { ctx = c; } });
  fire('keydown');
  ctx.state = 'running';
  ctx.suspend = () => new Promise(resolve => { finish = resolve; });
  calls.length = 0;
  fire('pagehide');
  fire('pageshow');
  assert.deepEqual(calls, []);
  ctx.state = 'suspended';
  finish();
  await Promise.resolve();
  assert.deepEqual(calls, ['resume']);
  assert.deepEqual(media, []);
});

test('denied playback routing cannot block sound, and a rejected media play retries on touchend', t => {
  const { calls, media, fire } = browser(t, { userAgent: 'iPhone', get audioSession() { throw Error('blocked'); } });
  const create = document.createElement;
  document.createElement = tag => {
    const el = create(tag), play = el.play;
    el.play = () => { el.play = play; return Promise.reject(Error('not yet activated')); };
    return el;
  };
  audioSession({ connect() { calls.push('connect'); } });
  fire('pointerdown');
  assert.ok(media[0].paused && calls.includes('connect'));
  fire('touchend');
  assert.equal(media[0].paused, false);
});
