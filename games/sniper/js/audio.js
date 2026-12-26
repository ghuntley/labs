import { tuning } from './tuning.js';

// Non-musical Web Audio foley. A blocked or interrupted context is never a
// dependency of simulation, including the synchronous unlock on first PLAY.
export function effects() {
  let ctx,
    bus,
    noise,
    wind,
    muted = false,
    active = false;
  function mix() {
    if (bus) bus.gain.setTargetAtTime(active && !muted ? 0.55 : 0, ctx.currentTime, 0.025);
  }
  function unlock() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      bus = ctx.createGain();
      const limiter = ctx.createDynamicsCompressor();
      bus.connect(limiter);
      limiter.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 331;
      filter.Q.value = 0.68;
      wind = ctx.createGain();
      wind.gain.value = 0.094;
      source.connect(filter).connect(wind).connect(bus);
      source.start();
      mix();
    }
    if (ctx.state !== 'running') ctx.resume()?.catch(() => {});
  }
  function burst(delay, length, volume, hz, end, type = 'lowpass') {
    if (!bus || !noise || !active || muted) return;
    const t = ctx.currentTime + delay,
      gain = ctx.createGain(),
      filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(hz, t);
    filter.frequency.exponentialRampToValueAtTime(end, t + length);
    filter.Q.value = type === 'bandpass' ? 2.8 : 0.64;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    let source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    source.connect(filter).connect(gain).connect(bus);
    source.start(t, Math.random());
    source.stop(t + length + 0.015);
  }
  function thud(start, len, level, frequency) {
    if (!bus || !active || muted) return;
    const s = ctx.createOscillator(),
      g = ctx.createGain(),
      t = ctx.currentTime + start;
    s.frequency.setValueAtTime(frequency, t);
    s.frequency.exponentialRampToValueAtTime(31, t + len);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(level, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(g).connect(bus);
    s.start(t);
    s.stop(t + len);
  }
  function shot() {
    burst(0, 0.16, 2.3, 14600, 1000);
    burst(0.014, 0.64, 2.8, 1740, 88);
    thud(0, 0.47, 1.4, 173);
    for (const [delay, g] of [
      [0.193, 0.52],
      [0.346, 0.35],
      [0.516, 0.29],
      [0.75, 0.16],
      [1.1, 0.09],
    ])
      burst(delay, 0.83, g, 2600, 230);
    for (const t of [0.52, 0.575, 0.86, 0.93]) {
      burst(t, 0.13, 0.68, 4960, 740, 'bandpass');
      burst(t + 0.015, 0.17, 0.8, 910, 360);
    }
  }
  function impact() {
    thud(0, 0.94, 0.98, 104);
    burst(0, 0.84, 2.1, 1920, 140);
    for (let i = 0; i < 28; i++)
      burst(0.96 * Math.random() ** 2, 0.07 + 0.36 * Math.random(), 0.55, 460 + Math.random() * 3900, 92, 'bandpass');
  }
  const fx = {
    unlock,
    shot,
    blocked() {
      burst(0, tuning.clickSec, tuning.clickGainRatio, tuning.clickStartHz, tuning.clickEndHz, 'bandpass');
    },
    impact,
    toggle() {
      muted = !muted;
      mix();
      return muted;
    },
    active(on) {
      active = on;
      mix();
    },
    wind(value) {
      wind?.gain.setTargetAtTime(0.05 + Math.abs(value) * 0.016, ctx.currentTime, 0.4);
    },
    beat() {
      thud(0, 0.24, 0.61, 94);
      thud(0.183, 0.25, 0.44, 75);
    },
    crack() {
      burst(0, 0.12, 1.32, 12100, 1380);
      burst(0.035, 0.36, 0.42, 4820, 290, 'bandpass');
    },
    distant() {
      burst(0, 0.24, 0.61, 3860, 300);
      burst(0.135, 0.64, 0.4, 1450, 112);
    },
    boom() {
      thud(0, 1.15, 1.32, 166);
      burst(0, 1.8, 3.1, 4300, 106);
    },
  };
  return Object.fromEntries(
    Object.entries(fx).map(([name, fn]) => [
      name,
      (...args) => {
        try {
          return fn(...args);
        } catch {
          /* audio policy */
        }
      },
    ])
  );
}
