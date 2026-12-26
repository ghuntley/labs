import { clamp, phase, truckX, LANES } from './course.js';

// Non-musical effects. No downloaded buffers and no dependency on the audio
// clock for simulation. A pair of oppositely panned diesels passes the helmet.
export class Effects {
  enabled = true;
  unlock() {
    if (!this.enabled) return;
    try {
      if (!this.ctx) this.setup();
      this.ctx.resume().catch(() => {});
    } catch { this.enabled = false; }
  }
  setup() {
    const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = c.createGain(); this.master.gain.value = 0.47;
    this.master.connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const bed = (hz, type, engine = false) => {
      const source = engine ? c.createOscillator() : c.createBufferSource();
      if (engine) source.type = 'sawtooth';
      else { source.buffer = this.noise; source.loop = true; }
      const filter = c.createBiquadFilter(), vol = c.createGain(), pan = c.createStereoPanner();
      filter.frequency.value = hz; filter.type = type;
      vol.gain.value = 0;
      source.connect(filter).connect(vol).connect(pan).connect(this.master);
      source.start();
      return (gain, pitch, x = 0) => {
        vol.gain.setTargetAtTime(gain, c.currentTime, 0.042);
        pan.pan.setTargetAtTime(x, c.currentTime, 0.06);
        (engine ? source.frequency : filter.frequency).setTargetAtTime(pitch, c.currentTime, 0.054);
      };
    };
    this.wind = bed(820, 'lowpass'); this.roll = bed(340, 'bandpass');
    this.car = bed(221, 'lowpass', true);
    this.trucks = [bed(194, 'lowpass', true), bed(235, 'lowpass', true)];
  }
  hit(kind) {
    if (!this.enabled || !this.master) return;
    const c = this.ctx, t = c.currentTime;
    const pulse = (pitch, end, life, level, type = 'sine', attack = 0.011) => {
      const vol = c.createGain(), noise = type === 'noise';
      const src = noise ? c.createBufferSource() : c.createOscillator();
      if (noise) src.buffer = this.noise;
      else src.type = type;
      const tone = noise ? c.createBiquadFilter() : src;
      if (noise) { tone.type = 'bandpass'; src.connect(tone); }
      tone.frequency.setValueAtTime(pitch, t); tone.frequency.exponentialRampToValueAtTime(end, t + life);
      vol.gain.setValueAtTime(0.001, t); vol.gain.linearRampToValueAtTime(level, t + attack);
      vol.gain.exponentialRampToValueAtTime(0.001, t + life);
      tone.connect(vol).connect(this.master); src.start(t); src.stop(t + life);
    };
    if (kind === 'horn') {
      pulse(192, 133, 0.72, 0.19, 'sawtooth', 0.12); pulse(241, 165, 0.72, 0.15, 'sawtooth', 0.12);
      pulse(450, 2300, 0.81, 0.86, 'noise', 0.25);
    } else if (kind === 'bail') {
      pulse(4500, 332, 0.92, 1.24, 'noise'); pulse(168, 37, 0.56, 0.65, 'triangle');
    } else if (kind === 'ramp' || kind === 'land') {
      pulse(kind === 'ramp' ? 228 : 115, 38, 0.27, 0.47, 'triangle');
      pulse(730, 260, 0.19, 0.52, 'noise');
    } else if (kind === 'spin') pulse(2100, 400, 0.43, 0.6, 'noise', 0.12);
    else {
      const hz = kind === 'green' ? 1430 : 939;
      for (const k of [1, 2.72, 4.1]) pulse(hz * k, (hz - 22) * k, 0.72 / k, 0.21 / k);
    }
  }
  update(r, clock) {
    if (!this.enabled || !this.wind) return;
    const v = r ? r.v / 29 : 0, d = r ? r.gate.s - r.s : 200;
    this.wind(v ** 2 * 0.48, 270 + v * 1200);
    this.roll(r?.flight ? 0 : v * (0.22 + Math.random() * 0.36), 160 + v * 240);
    this.car(d < 142 && d > 10 ? v * (r.tow ? 0.22 : 0.12) : 0, 36 + 69 * v, -0.31);
    this.trucks.forEach((engine, i) => {
      if (!r || Math.abs(d) > 56) return engine(0, 55);
      const x = truckX(r.gate, clock, LANES[i]), range = Math.hypot(d, x - r.x);
      const doppler = clamp(phase(r.gate, clock) * 4, -1, 1);
      engine(0.31 / (1 + range * 0.16), 52 + i * 7 - doppler * 9, clamp(x * 0.13, -1, 1));
    });
  }
  mute() { this.enabled = false; this.ctx?.suspend().catch(() => {}); }
}
