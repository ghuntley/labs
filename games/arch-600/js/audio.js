import { exposure } from './race.js';

// All effects are synthesized on demand. Never block the first reach on
// AudioContext permission or on an interrupted iOS audio session.
export class Sound {
  enabled = true;
  unlock() {
    if (!this.enabled) return;
    try {
      if (!this.c) {
        const c = this.c = new (window.AudioContext || window.webkitAudioContext)();
        this.master = c.createGain();
        this.master.gain.value = .52;
        this.master.connect(c.destination);
        this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        this.wind = this.hiss(230, 'lowpass');
        this.air = this.hiss(580, 'bandpass');
      }
      this.c.resume().catch(() => {});
    } catch { this.enabled = false; }
  }
  sleep() { this.c?.suspend().catch(() => {}); }
  hiss(hz, type = 'bandpass', duration, level, delay = 0) {
    const c = this.c, source = c.createBufferSource(), filter = c.createBiquadFilter(), gain = c.createGain();
    source.buffer = this.noise;
    source.loop = true;
    filter.type = type; filter.frequency.value = hz;
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(this.master);
    const t = c.currentTime + delay;
    source.start(t, Math.random());
    if (duration) {
      gain.gain.linearRampToValueAtTime(level, t + duration * .19);
      gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
      source.stop(t + duration);
    }
    return { volume: gain.gain, hz: filter.frequency };
  }
  hit(event) {
    if (!this.enabled || !this.master) return;
    const c = this.c;
    const pulse = (freq, to, duration, strength, delay = 0, type = 'sine') => {
      const osc = c.createOscillator(), env = c.createGain(), t = c.currentTime + delay;
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t); osc.frequency.exponentialRampToValueAtTime(to, t + duration);
      env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(strength, t + .008);
      env.gain.exponentialRampToValueAtTime(.0001, t + duration);
      osc.connect(env).connect(this.master); osc.start(t); osc.stop(t + duration);
    };
    if (event === 'grab') {
      this.hiss(1550, 'bandpass', .105, .34);
      pulse(197, 67, .13, .55, 0, 'triangle');
      for (const ratio of [1, 2.41, 3.76]) pulse(601 * ratio, 596 * ratio, .34 / ratio, .13 / ratio);
      pulse(283, 152, .13, .065, .074, 'triangle');
    } else if (event === 'chalk') {
      this.hiss(1600, 'highpass', .34, .21, .13); this.hiss(2100, 'bandpass', .39, .3, .31);
    } else if (event === 'slip' || event === 'launch') {
      this.hiss(625, 'lowpass', event === 'slip' ? 1.17 : .5, .86);
    } else if (event === 'impact') {
      pulse(164, 29, .52, .95, 0, 'triangle');
      this.hiss(2500, 'highpass', .16, .8);
      this.hiss(980, 'lowpass', .68, 1.35, .03);
      this.hiss(330, 'bandpass', .45, .9, .19);
    } else if (event === 'pulse') {
      pulse(85, 44, .18, .48); pulse(68, 38, .16, .41, .18);
    } else if (typeof event === 'number') {
      const f = 700 + event * .5;
      for (const ratio of [1, 2.16, 3.78]) pulse(f * ratio, f * ratio, 1.55 / ratio, .31 / ratio, .07);
      if (event === 600) {
        this.hiss(760, 'bandpass', 3.6, .88);
        for (let i = 0; i < 38; i++) {
          this.hiss(1900, 'highpass', .068, .091, Math.random() * 2.4);
          if (i < 15) pulse(275 + Math.random() * 260, 548 + Math.random() * 430, 1.37, .039, Math.random(), 'triangle');
        }
      }
    }
  }
  update(r) {
    if (!this.enabled || !this.wind) return;
    const t = this.c.currentTime, dive = r.fall ? r.fall.speed / 65 : 0;
    const rush = r.finished || r.fall?.impact ? 0 : r.fall ? .4 + 1.3 * dive :
      .19 + .46 * exposure(r.bar) + Math.abs(r.wind) * .38;
    this.wind.volume.setTargetAtTime(.55 * rush, t, r.fall ? .035 : .15);
    this.wind.hz.setTargetAtTime(190 + rush * 420, t, .18);
    this.air.volume.setTargetAtTime(rush * (.027 + (r.fall ? .37 * dive : .044 * Math.abs(r.omega))), t, .05);
    this.air.hz.setTargetAtTime(610 + 560 * rush + 1450 * dive, t, .1);
    if (rush && !r.fall && Math.min(...r.grip) < 22 && t >= (this.next || 0)) {
      this.hit('pulse'); this.next = t + .77;
    }
  }
}
