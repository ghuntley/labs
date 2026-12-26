import { exposure } from './race.js';

// All effects are synthesized on demand. Never block the first reach on
// AudioContext permission or on an interrupted iOS audio session.
export class Sound {
  enabled = true;
  constructor(context) { this.c = context; }
  unlock() {
    if (!this.enabled) return;
    try {
      if (!this.air) {
        const c = this.c ??= new (window.AudioContext || window.webkitAudioContext)();
        this.master = c.createGain();
        this.master.gain.value = .52;
        this.master.connect(c.destination);
        this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        this.wind = this.hiss(230, 'lowpass');
        this.air = this.hiss(580, 'bandpass');
      }
    } catch { this.enabled = false; return; }
    // iOS can also report 'interrupted' after a phone call. Retry on the
    // next gesture, without scheduling sounds against a stopped clock.
    if (this.c.state !== 'running') {
      try { this.c.resume()?.catch(() => {}); } catch { /* unavailable for now */ }
    }
  }
  sleep() {
    try { this.c?.suspend()?.catch(() => {}); } catch { /* already interrupted */ }
  }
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
  hit(event, combo = 0) {
    if (!this.enabled || !this.air || this.c.state !== 'running') return;
    const c = this.c;
    const pulse = (freq, to, duration, strength, delay = 0, type = 'sine') => {
      const osc = c.createOscillator(), env = c.createGain(), t = c.currentTime + delay;
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t); osc.frequency.exponentialRampToValueAtTime(to, t + duration);
      env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(strength, t + .008);
      env.gain.exponentialRampToValueAtTime(.0001, t + duration);
      osc.connect(env).connect(this.master); osc.start(t); osc.stop(t + duration);
    };
    // Keep the impact low and tactile; only the ringing overtones climb.
    const ring = 440 + 640 * combo / (combo + 12);
    if (event === 'grab') {
      this.hiss(1550, 'bandpass', .105, .34);
      pulse(197, 67, .13, .55, 0, 'triangle');
      pulse(ring * 1.02, ring, .28, .19);
      pulse(ring * 2, ring * 2, .13, .07);
      if (combo >= 5) pulse(ring * 1.5, ring * 1.5, .21, .09, .025);
    } else if (event === 'reach') {
      this.hiss(2100, 'bandpass', .092, .19);
      pulse(275, 146, .09, .13, 0, 'triangle');
    } else if (event === 'kick') {
      this.hiss(540, 'lowpass', .18, .35);
      pulse(125, 58, .124, .24);
    } else if (event === 'flail') {
      this.hiss(840, 'bandpass', .38, .46);
      pulse(430, 96, .37, .19, 0, 'triangle');
      pulse(260, 73, .24, .18, .09);
    } else if (event === 'launch') {
      this.hiss(990, 'bandpass', .2, .62);
      pulse(190, 430, .12, .14, 0, 'triangle');
    } else if (event === 'perfect') {
      pulse(660, 990, .085, .18);
      pulse(1320, 1320, .17, .13, .045);
    } else if (event === 'dyno2' || event === 'dyno3') {
      pulse(ring, ring * 1.5, .13, .16, .045, 'triangle');
      if (event === 'dyno3') pulse(ring * 1.5, ring * 2, .15, .14, .105);
    } else if (event === 'streak') {
      for (const [i, ratio] of [1.25, 1.5, 2].entries()) pulse(ring * ratio, ring * ratio, .32, .14, .07 + i * .045);
    } else if (event === 'chalk') {
      this.hiss(1600, 'highpass', .34, .21, .13); this.hiss(2100, 'bandpass', .39, .3, .31);
    } else if (event === 'slip') {
      this.hiss(625, 'lowpass', 1.17, .86);
    } else if (event === 'ropeCatch') {
      // Sharp webbing snap, low arrest thump and a short tension twang.
      this.hiss(3400, 'highpass', .075, .69);
      pulse(223, 49, .22, .82, 0, 'triangle');
      pulse(380, 770, .29, .27, .022);
    } else if (event === 'ropeOff') {
      // The gate clicks open, followed by an upward rush past the last anchor.
      this.hiss(3800, 'highpass', .064, .53, .035);
      pulse(1840, 1290, .11, .3, .045, 'triangle');
      pulse(2440, 2440, .31, .19, .12);
      this.hiss(1280, 'bandpass', .62, .54, .14);
      pulse(370, 1480, .55, .37, .15, 'triangle');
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
    if (!this.enabled || !this.air || this.c.state !== 'running') return;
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
