import { clamp } from './physics.js';

// Entirely synthesized: filtered air and crowd beds, wheel impacts and
// one-shot envelopes. No audio clock or audio assets drive the simulation.
export class Sound {
  enabled = true;
  unlock() {
    if (!this.enabled) return;
    try {
      if (!this.c) {
        const c = this.c = new (window.AudioContext || window.webkitAudioContext)();
        this.master = c.createGain(); this.master.gain.value = .58;
        this.master.connect(c.createDynamicsCompressor()).connect(c.destination);
        this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
        const a = this.noise.getChannelData(0);
        for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
        this.wind = this.layer('lowpass', 520);
        this.crowd = this.layer('bandpass', 690);
        this.wheels = this.layer('lowpass', 160);
      }
      this.c.resume().catch(() => {});
    } catch { this.enabled = false; }
  }
  stop() { this.c?.suspend().catch(() => {}); }
  layer(type, hz) {
    const c = this.c, f = c.createBiquadFilter(), source = c.createBufferSource(), gain = c.createGain();
    source.buffer = this.noise; source.loop = true;
    f.type = type; f.frequency.value = hz; f.Q.value = 2;
    gain.gain.value = 0;
    source.connect(f).connect(gain).connect(this.master); source.start(0, Math.random() * 2);
    return { volume: gain.gain, hz: f.frequency };
  }
  update(r) {
    if (!this.c || !this.enabled) return;
    const t = this.c.currentTime, speed = r.slam ? 0 : clamp(r.v / 43);
    this.wind.hz.setTargetAtTime(270 + speed * 1220, t, .14);
    this.wind.volume.setTargetAtTime(.028 + speed ** 2 * .48, t, .08);
    this.wheels.volume.setTargetAtTime(['plunge', 'lane'].includes(r.phase) ? speed * (.76 + Math.random() * .36) : 0, t, .032);
    const roar = r.phase === 'result' ? .07 : r.slam ? .09 + .075 * r.down + (r.result ? .28 : 0) : .056 + .22 * clamp(1 - r.y / 50);
    this.crowd.volume.setTargetAtTime(roar * (.87 + .12 * Math.sin(t * 3.6)), t, .13);
    this.crowd.hz.setTargetAtTime(594 + 108 * Math.sin(t * 2) + roar * 720, t, .15);
  }
  hit(id, r) {
    if (!this.c || !this.enabled) return;
    const c = this.c;
    const sound = (type, a, b, sec, strength, delay = 0, attack = .006) => {
      const t = c.currentTime + delay, g = c.createGain();
      const noise = type === 'noise', src = noise ? c.createBufferSource() : c.createOscillator();
      let f = src;
      if (noise) {
        src.buffer = this.noise;
        f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = .93; src.connect(f);
      } else src.type = type;
      f.frequency.setValueAtTime(a, t); f.frequency.exponentialRampToValueAtTime(b, t + sec);
      g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(strength, t + attack);
      g.gain.exponentialRampToValueAtTime(.0001, t + sec);
      f.connect(g).connect(this.master); src.start(t); src.stop(t + sec);
    };
    if (id === 'pin') {
      // Let the actual contact sequence set the rhythm of the rack crash.
      const wood = 435 + Math.random() * 240;
      sound('sine', 127, 36, .39, .27 + r.down * .047);
      sound('triangle', wood, wood * .83, .13, .41, 0, .002);
      sound('noise', 4600, 315, .26, .78);
      for (let i = 0; i < 3; i++) {
        const t = .06 + i * .085 + Math.random() * .07, hz = wood * (2.5 + Math.random() * 2);
        sound('sine', hz, hz * .95, .15, .11, t, .001);
        sound('noise', hz, 520, .075, .58 - i * .13, t);
      }
    } else if (id === 'strike' || id === 'spare') {
      const strike = id === 'strike';
      for (const hz of strike ? [196, 294, 392, 494, 587] : [784, 1175]) {
        sound(strike ? 'triangle' : 'sine', hz * .99, hz, strike ? 1.24 : .92, .32, .115, .03);
        sound('sine', hz * 2, hz * 2, .8, .08, .13);
      }
      sound('noise', 680, 1460, 1.66, strike ? 1 : .62, 0, .34);
    } else if (id === 'boost') {
      sound('sine', 275, 1040, .38, .23, 0, .095); sound('noise', 640, 3050, .55, .67, 0, .1);
    } else if (id === 'seam') {
      sound('noise', 740, 180, .07, r.v * .011); sound('sine', 165, 52, .11, r.v * .0037);
    } else if (id === 'combo') {
      const pitch = 725 + r.moves.length * 130;
      sound('sine', pitch, pitch * 1.22, .36, .31); sound('sine', pitch * 2.4, pitch * 2.2, .22, .11);
    } else if (id === 'bowl') sound('noise', 142, 1930, 1.34, 1.08, 0, .46);
    else if (id === 'gutter') {
      sound('noise', 4270, 215, .57, 1.14); sound('sawtooth', 137, 45, .28, .12);
      for (const hz of [334, 956, 2173]) sound('sine', hz, hz * .94, .71, .17);
    }
    else if (id === 'pump' || id === 'drop' || id === 'bail') {
      sound('triangle', 183, 46, .34, .64); sound('noise', 460, 2233, .57, .71, 0, .1);
    } else if (id !== 'miss') sound('noise', 3240, 209, .56, .63, 0, .12);
  }
}
