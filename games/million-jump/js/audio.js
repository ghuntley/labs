import { tuning } from './tuning.js';

// Filtered noise for wheels, urethane, spray and spectators. Nothing loads
// from the network or creates an audio graph before a user gesture.
const chimes = [392, 494, 587, 659, 784, 988, 1175, 1568];
export class Effects {
  constructor(enabled) {
    this.enabled = enabled;
  }
  unlock() {
    if (!this.enabled) return;
    try {
      if (!this.ctx) {
        const c = new (window.AudioContext || window.webkitAudioContext)();
        this.out = c.createGain();
        this.out.gain.value = 0.58;
        this.out.connect(c.destination);
        this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
        const wave = this.noise.getChannelData(0);
        for (let i = 0; i < wave.length; i++) wave[i] = Math.random() * 2 - 1;
        this.wheel = c.createBufferSource();
        this.wheel.buffer = this.noise;
        this.wheel.loop = true;
        this.roll = c.createGain();
        this.roll.gain.value = 0;
        const filter = c.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 780;
        this.wheel.connect(filter).connect(this.roll).connect(this.out);
        this.wheel.start();
        this.ctx = c;
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    } catch {
      /* silent play on devices without Web Audio */
    }
  }
  toggle() {
    this.enabled = !this.enabled;
    this.unlock();
    if (this.ctx) this.out.gain.setTargetAtTime(this.enabled ? 0.58 : 0, this.ctx.currentTime, 0.008);
  }
  rolling(r) {
    if (!this.ctx) return;
    const time = this.ctx.currentTime;
    const v = r?.state === 'roll' ? r.speed : 0;
    this.roll.gain.setTargetAtTime(v ? 0.132 + 0.032 * Math.sin(r.s * 35) : 0, time, 0.016);
    this.wheel.playbackRate.value = 0.22 + v * 0.12;
  }
  reset() {
    // Cut the last run's splash or fanfare without popping the speakers or
    // tearing down the rolling loop and gesture-unlocked context.
    if (!this.bus) return;
    this.bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.008);
    this.bus = null;
  }
  sound(kind, from, to, volume, duration, delay = 0, attack = 0.006) {
    const c = this.ctx;
    if (!c || !this.enabled) return;
    const time = c.currentTime + delay,
      env = c.createGain();
    let src, pitch;
    if (kind === 'noise') {
      src = c.createBufferSource();
      src.buffer = this.noise;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 0.78;
      pitch = filter.frequency;
      src.connect(filter).connect(env);
    } else {
      src = c.createOscillator();
      src.type = kind;
      src.connect(env);
      pitch = src.frequency;
    }
    pitch.setValueAtTime(from, time);
    pitch.exponentialRampToValueAtTime(to, time + duration);
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(volume, time + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    if (!this.bus) {
      this.bus = c.createGain();
      this.bus.connect(this.out);
    }
    env.connect(this.bus);
    src.start(time);
    src.stop(time + duration);
  }
  hit(event, r) {
    if (!this.enabled) return;
    const fx = (...args) => this.sound(...args);
    const vibrate = patternMs => {
      if (!this.reducedMotion) navigator.vibrate?.(patternMs);
    };
    if (event === 'tick') fx('sine', 635, 590, 0.23, 0.14);
    if (event === 'go') fx('triangle', 1010, 1280, 0.32, 0.28);
    if (event === 'pop') {
      vibrate(tuning.vibration.popMs);
      fx('sine', 122, 62, 0.5, 0.12);
      fx('noise', 3900, 1700, 0.61, 0.089);
      fx('triangle', 472, 89, 0.48, 0.113);
      fx('noise', 510, 2700, 0.25, 0.42, 0.02, 0.07);
    }
    if (event === 'land' || event === 'win') {
      fx('sine', 144, 39, 0.7, 0.24);
      fx('noise', 2100, 180, 0.61, 0.21);
      fx('noise', 2700, 780, 0.29, 0.083, 0.047);
    }
    if (event === 'land' && r.landing) {
      if (!r.streak) {
        vibrate(tuning.vibration.edgeMs);
        fx('noise', 4400, 680, 0.47, 0.26);
        fx('triangle', 176, 352, 0.27, 0.18, 0.06);
      } else {
        const f = chimes[r.streak - 1];
        fx('sine', f, f, 0.33, 0.38, 0.016);
        if (r.perfect) {
          vibrate(tuning.vibration.perfectMs);
          fx('triangle', f * 1.5, f * 1.5, 0.18, 0.28, 0.07);
        }
      }
    }
    if (event === 'slip') {
      fx('sawtooth', 459, 109, 0.16, 0.277);
      fx('noise', 1980, 5300, 0.52, 0.39);
    }
    if (event === 'splash') {
      fx('sine', 184, 43, 0.52, 0.428);
      fx('noise', 539, 3690, 1.14, 1.26, 0, 0.066);
      for (let i = 0; i < 13; i++) fx('sine', 222 + Math.random() * 260, 997, 0.084, 0.124, 0.085 + i * 0.043);
    }
    if (event === 'bump') fx('triangle', 202, 44, 0.77, 0.256);
    if (event === 'win') {
      vibrate(tuning.vibration.winMs);
      fx('sine', 195, 48, 0.53, 0.33, 0.065);
      fx('noise', 456, 1612, 0.97, 1.97, 0, 0.37);
      fx('noise', 1562, 622, 0.54, 1.94, 0.58, 0.46);
      for (let i = 0; i < 12; i++)
        fx('sine', 476 + Math.random() * 550, 660 + Math.random() * 900, 0.03, 1.17, i * 0.056, 0.28);
      [392, 587, 784, 988, chimes.at(-1)].forEach((f, i) => fx('triangle', f, f, 0.27, 0.67, i * 0.094));
    }
  }
}
