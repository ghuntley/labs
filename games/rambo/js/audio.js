// Non-musical effects only. All nodes run on the audio clock; no game timers
// left over on restart. Reuse the same broadband sample at random offsets.
export function sound() {
  let ctx,
    bus,
    noise,
    motor,
    cylinder,
    muted = false,
    active = false;
  let track;
  // Don't require a working media element to boot or play without a track.
  async function music(file) {
    if (!track) {
      track = new Audio();
      track.loop = true;
      track.volume = 0.28;
      track.muted = muted;
    }
    if (file) track.src = URL.createObjectURL(file);
    if (!track.paused) {
      track.pause();
      return false;
    }
    try {
      await track.play();
      return true;
    } catch (err) {
      URL.revokeObjectURL(track.src);
      track.removeAttribute('src');
      throw err;
    }
  }
  function stopMusic() {
    track?.pause();
  }
  function clearMusic() {
    stopMusic();
    if (track?.src) URL.revokeObjectURL(track.src);
  }
  function gain(value) {
    const g = ctx.createGain();
    g.gain.value = value;
    return g;
  }
  function disconnect() {
    const old = ctx;
    ctx = bus = noise = motor = cylinder = null;
    try {
      old?.close?.()?.catch(() => {});
    } catch {
      /* Already closed or interrupted. */
    }
  }
  function level() {
    try {
      if (bus) bus.gain.setTargetAtTime(!muted && active ? 0.52 : 0, ctx.currentTime, 0.02);
    } catch {
      disconnect();
    }
  }
  function unlock() {
    try {
      if (ctx) {
        ctx.resume?.()?.catch(() => {});
        return;
      }
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      ctx = new Context();
      bus = gain(0);
      const compressor = ctx.createDynamicsCompressor();
      bus.connect(compressor).connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const wind = ctx.createBufferSource(),
        air = ctx.createBiquadFilter();
      wind.buffer = noise;
      wind.loop = true;
      air.type = 'lowpass';
      air.frequency.value = 435;
      wind.connect(air).connect(gain(0.17)).connect(bus);
      wind.start();
      level();
    } catch {
      // A partially connected bus must not break screen changes or retries.
      disconnect();
    }
  }
  function hiss(duration, volume, frequency, delay = 0, q = 0.6) {
    if (!ctx || muted || !active) return;
    const src = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter(),
      amp = gain(0),
      time = ctx.currentTime + delay;
    src.buffer = noise;
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = q;
    src.connect(filter).connect(amp).connect(bus);
    amp.gain.setValueAtTime(volume, time);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    src.start(time, Math.random());
    src.stop(time + duration + 0.01);
  }
  function punch(duration, volume, frequency, delay = 0) {
    if (!ctx || muted || !active) return;
    const src = ctx.createOscillator(),
      amp = gain(0),
      t = ctx.currentTime + delay;
    src.frequency.setValueAtTime(frequency, t);
    src.frequency.exponentialRampToValueAtTime(30, t + duration * 0.45);
    amp.gain.setValueAtTime(volume, t);
    amp.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(amp).connect(bus);
    src.start(t);
    src.stop(t + duration);
  }
  // One looping cylinder, not one oscillator per frame. Uneven combustion
  // pulses and a spitting exhaust speed up together as the throttle opens.
  function ignition() {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let start = 0; start < data.length;) {
      const period = Math.round(ctx.sampleRate * (0.022 + Math.random() * 0.008));
      const power = 0.53 + Math.random() * 0.47;
      for (let i = 0; i < period && start + i < data.length; i++) {
        const t = i / period;
        const thump = Math.sin(t * (24 - 7 * t));
        data[start + i] = power * Math.exp(-4 * t) * (thump + (Math.random() - 0.5) * 1.1);
      }
      start += period;
    }
    return buffer;
  }
  function saw(equipped, rev, grind) {
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      if (!active || !equipped || muted) {
        if (motor) {
          motor.amp.gain.setTargetAtTime(0, t, 0.014);
          motor.src.stop(t + 0.09);
          motor = null;
        }
        return;
      }
      if (!motor) {
        const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), amp = gain(0);
        cylinder ??= ignition();
        src.buffer = cylinder;
        src.loop = true;
        filter.type = 'lowpass';
        filter.frequency.value = 690;
        src.connect(filter).connect(amp).connect(bus);
        src.start();
        motor = { src, filter, amp };
      }
      const state = grind ? 'grind' : rev ? 'rev' : 'idle';
      if (motor.state === state) return;
      motor.state = state;
      motor.src.playbackRate.setTargetAtTime(grind ? 3.3 : rev ? 4.4 : 1, t, rev ? 0.044 : 0.12);
      motor.filter.frequency.setTargetAtTime(rev ? 3600 : 690, t, 0.07);
      motor.amp.gain.setTargetAtTime(rev ? 0.74 : 0.31, t, 0.03);
    } catch {
      disconnect();
    }
  }
  function shot(pump = false, far = false) {
    const v = far ? 0.2 : 1;
    punch(pump ? 0.61 : 0.31, v * 1.62, pump ? 171 : 145);
    hiss(0.14, v * 2.35, 2700);
    hiss(pump ? 1.18 : 0.65, v * 2.8, pump ? 235 : 418);
    hiss(0.49, v * 0.7, 782, 0.063);
    hiss(0.41, v * 0.43, 680, 0.14);
    hiss(0.27, v * 0.34, 525, 0.22);
  }
  function rack() {
    for (const t of [0, 0.164]) {
      hiss(0.16, 0.75, 3064, t);
      hiss(0.081, 1.16, 756, t + 0.055);
      punch(0.09, 0.42, 214, t + 0.05);
    }
  }
  function splat(full, kill) {
    const v = full ? 1 : kill ? 0.63 : 0.31;
    punch(0.245, v, 207);
    hiss(0.36, v * 1.8, 560);
    for (let i = 0; i < (full ? 15 : 5); i++)
      hiss(0.077, v, 400 + Math.random() * 2900, Math.random() * (full ? 0.28 : 0.1), 3);
    if (full) {
      hiss(0.41, 0.74, 2865, 0.07);
      punch(0.41, 1.12, 95, 0.045);
    }
  }
  function inhale() {
    hiss(0.99, 0.32, 2670);
    hiss(1.5, 0.25, 710, 0.53);
    for (let i = 0; i < 12; i++) hiss(0.029, 0.13, 4400, Math.random() * 0.46);
  }
  return {
    unlock,
    saw,
    grind() {
      punch(0.113, 0.54, 150 + Math.random() * 80);
      hiss(0.21, 1.25, 490);
      for (let i = 0; i < 3; i++) hiss(0.063, 0.48, 1100 + Math.random() * 2000, i * 0.031, 2);
    },
    shot,
    splat,
    rack,
    inhale,
    clink() {
      hiss(0.21, 0.16, 5373, 0, 25);
      hiss(0.09, 0.105, 4210, 0.08, 19);
    },
    streak() {
      hiss(0.48, 0.77, 4310);
      punch(0.68, 1.05, 145);
      hiss(0.34, 0.94, 887, 0.11);
    },
    alert() {
      hiss(0.16, 0.27, 1511, 0, 4);
      hiss(0.44, 0.43, 510, 0.085, 1.6);
    },
    music,
    stopMusic,
    clearMusic,
    toggle() {
      muted = !muted;
      if (track) track.muted = muted;
      level();
      return muted;
    },
    play(on) {
      active = on;
      if (!on) saw(false);
      level();
    },
  };
}
