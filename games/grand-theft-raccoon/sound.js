import { T, RIDES, clamp } from './tuning.js';
import { street } from './world.js';

// Short one-shots, a persistent filtered motor, and a separate night radio bus.
// The score is original and synthesized in small quantised look-ahead windows.
export class Sound {
  voices = 0;
  step = 0;
  next = 0;
  constructor(settings) {
    this.settings = settings;
  }
  unlock() {
    try {
      if (!this.ctx) {
        const c = (this.ctx = new AudioContext());
        this.out = c.createGain();
        this.out.connect(c.destination);
        this.radio = c.createGain();
        this.radio.connect(this.out);
        this.motor = c.createOscillator();
        this.motor.type = 'sawtooth';
        this.throttle = c.createGain();
        this.throttle.gain.value = 0;
        const filter = c.createBiquadFilter();
        filter.frequency.value = 291;
        this.motor.connect(filter).connect(this.throttle).connect(this.out);
        this.motor.start();
        this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      this.ctx.resume().catch(() => {});
      this.volume();
    } catch {
      /* Audio is optional in embedded browsers. */
    }
  }
  volume() {
    if (this.out) this.out.gain.setTargetAtTime(this.settings.sound ? 0.52 : 0, this.ctx.currentTime, 0.01);
  }
  pause() {
    if (!this.ctx) return;
    for (const node of [this.throttle, this.radio]) {
      node.gain.cancelScheduledValues(this.ctx.currentTime);
      node.gain.setValueAtTime(0, this.ctx.currentTime);
    }
    this.ctx.suspend().catch(() => {});
  }
  note(hz, end, sec, volume, shape = 'sine', delay = 0, bus = this.out) {
    const c = this.ctx;
    if (!c || !this.settings.sound || this.voices >= T.soundCapCount) return;
    const at = c.currentTime + delay,
      gain = c.createGain();
    let src;
    if (shape === 'noise') {
      src = c.createBufferSource();
      src.buffer = this.noise;
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = hz;
      src.connect(f).connect(gain);
    } else {
      src = c.createOscillator();
      src.type = shape;
      src.frequency.setValueAtTime(hz, at);
      src.frequency.exponentialRampToValueAtTime(end, at + sec);
      src.connect(gain);
    }
    gain.connect(bus);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + sec);
    this.voices++;
    src.onended = () => {
      this.voices--;
      src.disconnect();
      gain.disconnect();
    };
    src.start(at);
    src.stop(at + sec + 0.01);
  }
  fx(type, o, game) {
    if (!this.ctx) return;
    const n = this.note.bind(this),
      r = 1 + (Math.random() - 0.5) * 0.15,
      combo = game?.world.combo || 0;
    if (type === 'step' || type === 'land') {
      const wet = street(o);
      n(wet ? 3000 : 1300, 160, 0.115, (type === 'land' ? 0.26 : 0.126) * r, 'noise');
      n(107 * r, 43, 0.1, 0.115);
    } else if (type === 'jump') n(215, 687, 0.18, 0.22, 'triangle');
    else if (type === 'tip' || type === 'scatter') {
      n(1300, 300, 0.31, 0.42, 'noise');
      n(382 * r, 98, 0.27, 0.19, 'triangle');
      n(120, 54, 0.27, 0.31);
      n(229, 93, 0.14, 0.16, 'square', 0.09);
      n(4300, 400, 0.11, 0.264, 'noise', 0.29);
      const pitch = 440 * 2 ** ([0, 2, 3, 5, 7, 10, 12, 14, 15][combo] / 12);
      n(pitch, pitch, 0.23, 0.245, 'sine', 0.26);
      n(pitch * 1.5, pitch * 1.5, 0.24, 0.18, 'sine', 0.34);
    } else if (type === 'honk') {
      const f = RIDES[o.ride]?.hornHz || 710;
      n(f, o.ride ? f : f * 1.95, 0.42, 0.212, 'triangle');
      n(f * 1.26, f * (o.ride ? 1.26 : 0.62), 0.4, 0.161, 'square', 0.067);
    } else if (type === 'alarm' || type === 'warning') {
      if (o.type === 1)
        for (const d of [0, 0.186]) {
          n(288 * r, 112, 0.22, 0.196, 'sawtooth', d);
          n(830, 500, 0.154, 0.285, 'noise', d);
        }
      else if (o.type === 0) {
        n(327, 220, 0.42, 0.16, 'triangle');
        n(267, 120, 0.42, 0.162, 'sawtooth', 0.13);
      } else {
        n(536, 1110, 0.58, 0.127, 'triangle');
        n(1110, 509, 0.61, 0.146, 'triangle', 0.48);
      }
    } else if (type === 'job' || type === 'passed' || type === 'recovered') {
      const now = this.ctx.currentTime;
      this.radio.gain.cancelScheduledValues(now);
      this.radio.gain.setTargetAtTime(0.18, now, 0.04);
      this.duck = now + 0.7;
      const chord = type === 'passed' ? [0, 3, 7, 10, 14, 19, 22] : [0, 7, 12];
      chord.forEach((offset, i) => {
        const f = 220 * 2 ** (offset / 12);
        n(f * 0.99, f, 0.62, 0.33, 'triangle', i * 0.088);
      });
      n(128, 34, 1, 0.379);
    } else if (['busted', 'hit', 'bump'].includes(type)) {
      n(174, 45, 0.418, 0.24, 'sawtooth');
      n(550, 92, 0.317, 0.422, 'noise');
    } else if (type === 'ride') {
      n(134, 63, 0.21, 0.23);
      n(2110, 630, 0.16, 0.243, 'noise');
    } else if (type === 'miss') n(149, 97, 0.112, 0.131, 'triangle');
    else if (type === 'ui') n(528, 724, 0.123, 0.168);
  }
  update(game) {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const { p, world } = game,
      ride = RIDES[p.ride],
      now = c.currentTime;
    if (ride) this.motor.frequency.setTargetAtTime(ride.pitchHz * (1 + (p.speed / ride.speedMps) * 1.85), now, 0.065);
    this.throttle.gain.setTargetAtTime(ride ? (p.ride > 2 ? 0.176 : 0.035 * clamp(p.speed / 9, 0, 1)) : 0, now, 0.096);
    this.radio.gain.setTargetAtTime(!this.settings.music ? 0 : now < this.duck ? 0.18 : 0.62, now, 0.23);
    if (!this.settings.music) return;
    const eighth = 30 / T.musicBpm;
    if (this.next < now) this.next = now;
    while (this.next < now + 0.15) {
      const delay = this.next - now,
        i = this.step++ % 64,
        b = i % 8,
        root = [45, 41, 48, 43, 45, 50, 41, 40][Math.floor(i / 8)];
      const play = (key, vol, length, shape = 'triangle') => {
        const f = 440 * 2 ** ((key - 69) / 12);
        this.note(f, f, length * eighth, vol, shape, delay, this.radio);
      };
      if (!b) for (const k of [0, 7, 15, 22]) play(root + k, 0.066, 6.8);
      if ([0, 3, 4, 6].includes(b)) play(root - 12 + (b === 3 ? 7 : 0), 0.27, 2);
      if (b % 4 === 0) this.note(134, 31, 0.27, 0.42, 'sine', delay, this.radio);
      if (b % 4 === 2) this.note(1740, 320, 0.22, 0.22, 'noise', delay, this.radio);
      if (i % 2 || p.speed > 7) this.note(8400, 200, 0.087, 0.115, 'noise', delay, this.radio);
      if ((world.heat || game.daySec % T.daySec > 60) && b !== 3)
        play(root + [24, 31, 39, 36, 34, 27, 31, 26][b], 0.071, 1.63, 'sine');
      this.next += eighth;
    }
  }
}
