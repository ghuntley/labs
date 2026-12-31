import { audioSession } from '../../audio-session.js';

const scale = [293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.25, 739.99, 880, 987.77, 1174.66];
export function sound(prefs, onPlaying) {
  let ctx,
    music,
    effects,
    hiss,
    worker,
    playing = false;
  const session = audioSession({ gain: 0.81, connect, onState: report });
  function report() {
    onPlaying?.(playing && ctx.state === 'running' && !prefs.mute && prefs.music);
  }
  function load() {
    if (worker || playing || !prefs.music || prefs.mute) return;
    // Only synthesis is asynchronous. The context and SFX are already live.
    try {
      worker = new Worker(new URL('./studio.js', import.meta.url), { type: 'module' });
    } catch { return; } // A blocked worker must not disable the effects.
    worker.onmessage = ({ data: { channels, rate } }) => {
      const buf = ctx.createBuffer(2, channels[0].length, rate);
      channels.forEach((a, i) => buf.getChannelData(i).set(a));
      const tape = ctx.createBufferSource();
      tape.buffer = buf;
      tape.loop = true;
      tape.connect(music);
      tape.start();
      playing = true;
      worker.terminate();
      worker = null;
      mix();
    };
    worker.onerror = () => {
      worker.terminate();
      worker = null;
    };
  }
  function mix() {
    session.mute(prefs.mute || (!prefs.music && !prefs.sfx));
    report();
    if (!ctx) return;
    const set = (node, v) => {
      node.gain.cancelScheduledValues(ctx.currentTime);
      node.gain.setTargetAtTime(v, ctx.currentTime, 0.025);
    };
    set(music, playing && prefs.music ? 0.65 : 0);
    set(effects, prefs.sfx ? 0.74 : 0);
    load();
  }
  function connect(context, master) {
    ctx = context;
    music = ctx.createGain();
    music.gain.value = 0;
    effects = ctx.createGain();
    music.connect(master);
    effects.connect(master);
    const delay = ctx.createDelay(),
      send = ctx.createGain();
    delay.delayTime.value = 0.145;
    send.gain.value = 0.116;
    effects.connect(delay).connect(send).connect(master);
    hiss = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.24), ctx.sampleRate);
    const a = hiss.getChannelData(0);
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
    mix();
  }
  function note(freq, vol, len, offset = 0, end = freq) {
    const start = ctx.currentTime + offset;
    const tone = ctx.createOscillator(),
      env = ctx.createGain();
    tone.frequency.setValueAtTime(freq, start);
    tone.frequency.exponentialRampToValueAtTime(end, start + len * 0.57);
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(vol, start + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, start + len);
    tone.connect(env).connect(effects);
    tone.start(start);
    tone.stop(start + len + 0.01);
  }
  function chime(i, t = 0, amp = 0.12, len = 0.68) {
    const f = scale[i % scale.length] * (0.996 + Math.random() * 0.008);
    note(f, amp, len, t);
    note(f * 2.002, amp * 0.34, len * 0.48, t);
    note(f * 3.01, amp * 0.12, len * 0.23, t);
  }
  function cue(type, count = 0, streak = 0) {
    // The first action can precede the 'running' event. Schedule it on the
    // context clock now so it plays as soon as the gesture takes effect.
    if (!ctx || document.hidden || !prefs.sfx || prefs.mute) return;
    const at = ctx.currentTime;
    switch (type) {
      case 'launch': {
        const src = ctx.createBufferSource(),
          band = ctx.createBiquadFilter(),
          env = ctx.createGain();
        band.type = 'bandpass';
        band.frequency.setValueAtTime(560, at);
        band.frequency.exponentialRampToValueAtTime(2400, at + 0.16);
        env.gain.setValueAtTime(0, at);
        env.gain.linearRampToValueAtTime(0.2, at + 0.031);
        env.gain.exponentialRampToValueAtTime(0.0001, at + 0.19);
        src.buffer = hiss;
        src.connect(band).connect(env).connect(effects);
        src.start();
        note(225, 0.073, 0.19, 0, 440);
        break;
      }
      case 'pop': {
        const base = Math.min(5, Math.max(streak - 1, 0)),
          n = Math.min(6, Math.ceil(count / 2));
        for (let i = 0; i < n; i++) chime(base + i, i * 0.055, 0.12 - i * 0.01);
        note(146.83, 0.11, 0.35);
        if (playing && prefs.music) {
          music.gain.setTargetAtTime(0.4, at, 0.026);
          music.gain.setTargetAtTime(0.65, at + 0.18, 0.19);
        }
        break;
      }
      case 'drop':
        for (let i = 0; i < Math.min(5, count); i++) chime(i + 6, 0.18 + i * 0.07, 0.068, 0.55);
        break;
      case 'swap':
        chime(2, 0, 0.065, 0.23);
        chime(4, 0.067, 0.066, 0.19);
        break;
      case 'turn':
        chime(4, 0, 0.08);
        chime(7, 0.142, 0.08);
        break;
      case 'bounce':
        chime(1 + count, 0, 0.096, 0.195);
        note(164.81, 0.08, 0.11);
        break;
      case 'low':
        chime(2, 0, 0.1);
        chime(0, 0.21, 0.125);
        break;
      case 'clear':
        [0, 4, 5, 7, 9, 10].forEach((i, j) => chime(i, 0.1 * j, 0.11, 1.4));
        break;
      case 'miss':
        note(230, 0.14, 0.28, 0, 146.83);
        break;
      default:
        chime(1, 0, 0.043, 0.14);
    }
  }
  return { mix, cue };
}
