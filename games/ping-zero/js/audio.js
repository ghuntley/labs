// As in Roo, route Web Audio through iOS's media channel with a silent WAV.
function silentWav() {
  const n = 2205, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
  const s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 22050, true); v.setUint32(28, 44100, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 2, true);
  return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
}

export class Sound {
  constructor(settings, notify) {
    this.settings = settings;
    this.notify = notify;
    this.beat = 0;
    const evs = ['pointerdown', 'touchstart', 'touchend', 'mousedown', 'keydown', 'click'];
    const unlock = () => {
      this.start();
      if (this.ctx?.state === 'running') evs.forEach(e => removeEventListener(e, unlock, true));
    };
    this.arm = () => evs.forEach(e => addEventListener(e, unlock, { capture: true, passive: true }));
    this.arm();
    const resume = () => { if (!document.hidden) this.ctx?.resume().catch(() => {}); };
    addEventListener('focus', resume);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.silent?.pause();
        this.ctx?.suspend().catch(() => {});
        this.arm();
      } else resume();
    });
  }

  start() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC({ latencyHint: 'interactive' });
        this.ctx.onstatechange = () => {
          if (this.ctx.state !== 'running') this.arm();
          this.notify();
        };
        this.build();
        setInterval(() => this.tick(), 25);
      }
      if (this.ctx.state !== 'running') this.ctx.resume().then(this.notify, () => {});
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
      if (!this.silent) {
        this.silent = new window.Audio(silentWav());
        this.silent.loop = true;
        this.silent.setAttribute('playsinline', '');
      }
      if (this.silent.paused) this.silent.play().catch(() => {});
      this.notify();
    } catch { /* Denied audio must not gate a dive. */ }
  }

  build() {
    const c = this.ctx;
    this.master = c.createGain();
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -12; comp.knee.value = 8; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
    const makeup = c.createGain();
    makeup.gain.value = 1.3;
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -1.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
    this.master.connect(comp).connect(makeup).connect(lim).connect(c.destination);
    this.music = c.createGain();
    this.duck = c.createGain();
    this.music.connect(this.duck).connect(this.master);
    this.sfx = c.createGain();
    this.sfx.connect(this.master);
    this.master.gain.value = 0;
    this.mix();
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const bed = c.createBufferSource(), water = c.createBiquadFilter(), gain = c.createGain();
    bed.buffer = this.noise; bed.loop = true;
    water.type = 'lowpass'; water.frequency.value = 126; water.Q.value = 2;
    gain.gain.value = 0.32;
    bed.connect(water).connect(gain).connect(this.sfx);
    bed.start();
    this.next = c.currentTime;
  }
  mix() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.settings.muted ? 0 : 1, t, 0.02);
    this.music.gain.setTargetAtTime(this.settings.music, t, 0.03);
    this.sfx.gain.setTargetAtTime(this.settings.sfx * 1.2, t, 0.03);
  }

  // A pitched oscillator or a swept band of cavitation noise.
  note(t, hz, endHz, sec, volume, type = 'sine', bus = this.sfx) {
    const c = this.ctx, g = c.createGain(), noisy = type === 'noise';
    const src = noisy ? c.createBufferSource() : c.createOscillator();
    const node = noisy ? c.createBiquadFilter() : src;
    if (noisy) {
      src.buffer = this.noise;
      node.type = 'bandpass';
      src.connect(node);
    } else src.type = type;
    node.frequency.setValueAtTime(hz, t);
    node.frequency.exponentialRampToValueAtTime(endHz, t + sec);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + sec);
    node.connect(g).connect(bus);
    src.start(t);
    src.stop(t + sec + 0.02);
  }
  tick() {
    const c = this.ctx;
    if (c.state !== 'running' || document.hidden || !this.playing) return;
    this.next = Math.max(c.currentTime, this.next);
    while (this.next < c.currentTime + 0.1) {
      const beat = this.beat++ % 16, root = [55, 55, 65.41, 51.91][beat >> 2];
      if (beat % 4 === 0 || beat === 7 || (this.danger && beat % 2 === 0)) {
        this.note(this.next, root * 1.2, root, 1.18, 0.32, 'triangle', this.music);
        this.note(this.next, root * 2, root * 1.96, 0.56, 0.14, 'sine', this.music);
      } else if (beat % 4 === 1) this.note(this.next, 330, 326, 0.62, 0.052, 'sine', this.music);
      this.next += 0.38;
    }
  }
  play(name, chain = 0) {
    if (this.ctx?.state !== 'running' || this.settings.muted) return;
    const t = this.ctx.currentTime + 0.004, r = 0.95 + Math.random() * 0.1;
    const tone = (a, b, s, v, delay = 0, type) => this.note(t + delay, a, b, s, v, type);
    const hiss = (a, b, s, v, delay) => tone(a, b, s, v, delay, 'noise');
    if (['ping', 'hit', 'sunk'].includes(name)) {
      const gain = this.duck.gain;
      gain.cancelScheduledValues(t);
      gain.setTargetAtTime(0.5, t, 0.02);
      gain.setTargetAtTime(1, t + 0.23, 0.16);
    }
    switch (name) {
      case 'ping':
        tone(880, 872, 2.2, 0.32); tone(1760, 1754, 0.72, 0.09);
        tone(878, 869, 2.4, 0.14, 0.24); tone(875, 861, 1.75, 0.06, 0.56); break;
      case 'contact': tone(440, 406, 1.6, 0.14); tone(659, 632, 1.3, 0.05, 0.15); break;
      case 'tick': tone(320 * r, 210, 0.11, 0.16); break;
      case 'echo': tone(1320 * r, 1280, 0.24, 0.08); break;
      case 'boost': hiss(220, 3200, 0.83, 0.9); tone(90, 225, 0.39, 0.34); hiss(1700, 220, 0.64, 0.38, 0.12); break;
      case 'lock': tone(1320, 1760, 0.12, 0.16); tone(1760, 1760, 0.1, 0.08, 0.06); break;
      case 'fire': hiss(2400 * r, 256, 0.64, 0.72); tone(175, 42, 0.49, 0.63); hiss(730, 200, 0.56, 0.57, 0.09); break;
      case 'warning': for (const d of [0, 0.18, 0.36]) tone(680, 480, 0.21, 0.23, d, 'triangle'); break;
      case 'enemyFire': tone(230, 61, 0.54, 0.38); hiss(730, 152, 0.45, 0.44); break;
      case 'hit': case 'sunk':
        for (const d of [0, 0.04, 0.09]) hiss(1800 * r, 135, 0.31, 0.75, d);
        tone(142 * r, 34, 0.65, 0.74, 0, 'triangle');
        if (name === 'sunk') { tone(86, 27, 1.85, 0.95, 0.05); hiss(400, 80, 1.6, 0.8, 0.12); }
        break;
      case 'box':
        [660, 880, 1320].forEach((f, i) => {
          const pitch = f * 2 ** (chain / 12);
          tone(pitch, pitch, 0.68, 0.19, i * 0.074);
        });
        break;
      case 'empty': tone(163, 115, 0.16, 0.22, 0, 'triangle'); break;
      case 'dive': tone(330, 82, 1.1, 0.32); tone(660, 165, 1.6, 0.1, 0.1); break;
      default: tone(660, 880, 0.16, 0.16);
    }
  }
}
