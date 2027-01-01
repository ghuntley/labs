import { audioSession } from '../../audio-session.js';
import { T } from './tuning.js';

export class Sound {
  constructor() {
    this.muted = false;
    this.session = audioSession({
      muted: false,
      connect: (ctx, master) => {
        this.ctx = ctx;
        this.master = master;
        this.music = ctx.createGain();
        this.music.gain.value = 0.07;
        this.music.connect(master);
        this.nextBeat = ctx.currentTime + 0.05;
        this.beat = 0;
      },
    });
  }
  mute(value) {
    this.muted = value;
    this.session.mute(value);
  }
  tone(freq, dur, type, gain, slide) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, gain) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = this.ctx.createBufferSource();
    const g = this.ctx.createGain();
    src.buffer = buffer; g.gain.value = gain;
    src.connect(g); g.connect(this.master); src.start(t);
  }
  play(event) {
    if (!this.ctx) return;
    if (event === 'hop') this.tone(T.hopHz * (0.96 + Math.random() * 0.08), 0.07, 'triangle', 0.08, 280);
    else if (event === 'leap') this.tone(T.leapHz, 0.14, 'sawtooth', 0.06, 520);
    else if (event === 'land') { this.tone(T.landHz, 0.06, 'sine', 0.07); this.noise(0.05, 0.04); }
    else if (event === 'tongue') this.tone(T.tongueHz, 0.08, 'square', 0.04, 220);
    else if (event === 'fly') this.tone(T.flyHz + Math.random() * 40, 0.09, 'triangle', 0.07, 980);
    else if (event === 'near') this.tone(T.missHz, 0.12, 'sine', 0.06, 1400);
    else if (event === 'death') { this.tone(T.deathHz, 0.28, 'sawtooth', 0.08, 70); this.noise(0.18, 0.08); }
    else if (event === 'cross') { this.tone(523, 0.12, 'triangle', 0.08); this.tone(784, 0.18, 'triangle', 0.07); }
    else if (event === 'refuse') this.tone(160, 0.05, 'square', 0.03);
    else if (event === 'grab') this.tone(360, 0.1, 'sine', 0.06, 240);
  }
  tick() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const step = 60 / T.musicBpm / 2;
    while (this.nextBeat < now + 0.12) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const bass = this.beat % 4 === 0;
      o.type = bass ? 'triangle' : 'sine';
      o.frequency.value = bass ? 110 : this.beat % 2 ? 196 : 164;
      g.gain.setValueAtTime(bass ? 0.9 : 0.35, this.nextBeat);
      g.gain.exponentialRampToValueAtTime(0.001, this.nextBeat + 0.16);
      o.connect(g); g.connect(this.music);
      o.start(this.nextBeat); o.stop(this.nextBeat + 0.18);
      this.nextBeat += step;
      this.beat++;
    }
  }
}
