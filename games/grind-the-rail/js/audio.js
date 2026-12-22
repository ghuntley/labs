// All instruments share a mono noise buffer and a muted-at-source master bus.
export class AudioFX {
  constructor(muted) {
    this.muted = muted;
    this.loops = {};
  }
  unlock() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    if (!this.ctx) {
      const ctx = (this.ctx = new Context());
      this.master = ctx.createGain();
      this.master.connect(ctx.destination);
      this.master.gain.value = this.muted ? 0 : 0.45;
      this.buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = this.buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.loop('wind', this.noise(345, 'lowpass'));
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }
  mute(value) {
    this.muted = value;
    if (this.ctx) this.master.gain.setTargetAtTime(value ? 0 : 0.45, this.ctx.currentTime, 0.02);
  }
  noise(hz, type = 'bandpass', q = 1) {
    const ctx = this.ctx,
      src = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter();
    src.buffer = this.buffer;
    src.loop = true;
    filter.type = type;
    filter.frequency.value = hz;
    filter.Q.value = q;
    src.connect(filter);
    return { src, node: filter, pitch: filter.frequency };
  }
  wave(hz, type) {
    const src = this.ctx.createOscillator();
    src.type = type;
    src.frequency.value = hz;
    return { src, node: src, pitch: src.frequency };
  }
  loop(name, voice) {
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    voice.node.connect(gain);
    gain.connect(this.master);
    voice.src.start();
    this.loops[name] = { ...voice, volume: gain.gain };
  }
  hit(voice, vol, duration, delay = 0, endHz) {
    const t = this.ctx.currentTime + delay;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    if (endHz) {
      voice.pitch.setValueAtTime(voice.pitch.value, t);
      voice.pitch.exponentialRampToValueAtTime(endHz, t + duration);
    }
    voice.node.connect(gain);
    gain.connect(this.master);
    voice.src.start(t);
    voice.src.stop(t + duration + 0.01);
  }
  tone(hz, vol, duration, delay = 0, endHz, type = 'sine') {
    if (this.ctx && !this.muted) this.hit(this.wave(hz, type), vol, duration, delay, endHz);
  }
  snap(hz, vol, duration, delay = 0) {
    if (this.ctx && !this.muted) this.hit(this.noise(hz), vol, duration, delay);
  }
  tap() {
    this.tone(570, 0.1, 0.082, 0, 380, 'triangle');
  }
  plank() {
    this.tone(141, 0.21, 0.13, 0, 62, 'triangle');
    this.snap(543, 0.23, 0.075);
  }
  pop() {
    this.snap(1260, 0.61, 0.21);
    this.tone(282, 0.46, 0.17, 0, 64, 'triangle');
    this.snap(3100, 0.15, 0.22, 0.046);
  }
  joint() {
    this.snap(2600, 0.14, 0.1);
    this.tone(678, 0.1, 0.082);
  }
  clank() {
    this.snap(2185, 0.32, 0.21);
    [328, 878, 1275, 2376].forEach((f, i) => this.tone(f, 0.16 / (i + 1), 0.5 - i * 0.065));
  }
  chime(clear = false) {
    (clear ? [659, 831, 988, 1319, 1661] : [988, 1319]).forEach((hz, i) => this.tone(hz, 0.13, 0.46, i * 0.079));
  }
  crash() {
    this.snap(487, 0.9, 0.6, 0.29);
    this.tone(122, 0.78, 0.42, 0.29, 39);
    this.snap(2645, 0.36, 0.82, 0.34);
    for (let i = 0; i < 5; i++) this.tone(360 + i * 165, 0.18, 0.17, 0.32 + i * 0.094, 102, 'triangle');
  }
  update(mode, speed, time) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now < this.next && this.mode === mode) return;
    this.mode = mode;
    this.next = now + 0.031;
    const v = speed / 25,
      shake = 0.7 + Math.random() * 0.42;
    const level = (name, vol, hz, wave, q) => {
      if (!this.loops[name]) {
        if (!vol) return;
        this.loop(name, wave ? this.wave(hz, wave) : this.noise(hz, 'bandpass', q));
      }
      const { volume, pitch } = this.loops[name];
      volume.setTargetAtTime(vol, now, 0.027);
      pitch.setTargetAtTime(hz, now, 0.03);
    };
    const metal = mode === 'grind',
      roll = mode === 'runway',
      saw = mode === 'cut',
      weld = mode === 'weld';
    level('wind', 0.074 + 0.024 * Math.sin(time) + v * 0.05, 310 + 50 * Math.sin(time * 1.53) + v * 180);
    level('wood', roll ? 0.24 * shake * v : 0, 200 + v * 220);
    level('scrape', metal ? 0.205 * shake * v : 0, 1450 + v * 1390 * shake);
    level('resonance', metal ? 0.025 * shake : 0, 298 + v * 138 + shake * 8, 'triangle');
    level('blade', saw ? 0.066 : 0, 618 + shake * 48, 'sawtooth');
    level('tool', saw ? 0.36 : weld ? 0.14 * shake : 0, saw ? 3660 : 1478 * shake, null, 2);
    if (weld) this.snap(1820 + Math.random() * 3100, Math.random() * 0.54, 0.03 + Math.random() * 0.09);
  }
}
