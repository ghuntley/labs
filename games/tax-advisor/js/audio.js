export class Sound {
  constructor() {
    this.muted = false;
    this.ctx = null;
  }
  unlock() {
    try {
      if (!this.ctx) {
        const c = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
        this.master = c.createGain();
        this.master.gain.value = this.muted ? 0 : 1;
        this.master.connect(c.destination);
        const prime = c.createBufferSource();
        prime.buffer = c.createBuffer(1, 1, c.sampleRate);
        prime.connect(c.destination);
        prime.start();
        this.ctx = c;
      }
      if (this.ctx.state !== 'running') this.ctx.resume()?.catch(() => {});
    } catch { /* Visual play still works without audio. */ }
  }
  mute(value) {
    this.muted = value;
    if (this.master) this.master.gain.value = value ? 0 : 1;
  }
  tone(freq, dur, type = 'triangle', gain = 0.05, slide = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  play(kind, combo = 0) {
    this.unlock();
    if (kind === 'stamp') this.tone(180, 0.08, 'square', 0.04);
    else if (kind === 'good') this.tone(520 + Math.min(8, combo) * 28, 0.14, 'triangle', 0.06, 80);
    else if (kind === 'bad') this.tone(140, 0.22, 'sawtooth', 0.05, -60);
    else if (kind === 'check') this.tone(360, 0.1, 'sine', 0.04, 40);
    else if (kind === 'refuse') this.tone(90, 0.07, 'square', 0.03);
    else if (kind === 'menu') this.tone(240, 0.08, 'sine', 0.035);
    else if (kind === 'end') { this.tone(392, 0.16, 'triangle', 0.05); this.tone(523, 0.22, 'triangle', 0.04); }
  }
}
