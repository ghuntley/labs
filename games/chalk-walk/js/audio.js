import { T } from './tuning.js';

// A dry filtered-noise rub, a short falling pop and a pitched overtone.
// No samples or running soundtrack; only create the graph on a gesture.
export class Sound {
  constructor(prefs) { this.prefs = prefs; this.last = -Infinity; }
  unlock() {
    if (!this.prefs.sound) return;
    try {
      if (!this.ctx) {
        const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this.out = c.createGain(); this.out.connect(c.destination);
        this.noise = c.createBuffer(1, c.sampleRate * T.scrapeSec, c.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (.6 + Math.random() * .4);
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    } catch { this.ctx = null; }
  }
  mix() {
    if (this.out) this.out.gain.value = Number(this.prefs.sound);
  }
  voice(source, peak, sec, filter) {
    const c = this.ctx, at = c.currentTime, g = c.createGain();
    g.gain.setValueAtTime(.0001, at);
    g.gain.linearRampToValueAtTime(peak, at + T.attackSec);
    if (filter) g.gain.linearRampToValueAtTime(peak * .6, at + T.rubHoldSec);
    g.gain.exponentialRampToValueAtTime(.0001, at + sec);
    if (filter) source.connect(filter).connect(g); else source.connect(g);
    g.connect(this.out); source.start(at); source.stop(at + sec);
  }
  pop(freq, end, sec, gain) {
    const c = this.ctx, osc = c.createOscillator();
    osc.frequency.setValueAtTime(freq, c.currentTime);
    osc.frequency.exponentialRampToValueAtTime(end, c.currentTime + sec);
    this.voice(osc, gain, sec);
  }
  pick(i) {
    this.unlock();
    if (this.ctx && this.prefs.sound) this.pop(T.popHz + T.pickStepHz * i, T.popHz * .55, T.popSec, T.pickGain);
  }
  rub(streak, move) {
    const c = this.ctx;
    if (!this.prefs.sound || !c || (!move.advanced && c.currentTime - this.last < T.audioGapSec)) return;
    this.last = c.currentTime;
    const source = c.createBufferSource(), band = c.createBiquadFilter();
    source.buffer = this.noise; source.playbackRate.value = .92 + Math.random() * .16;
    band.type = 'bandpass'; band.frequency.value = T.filterHz * (.75 + Math.random() * .5); band.Q.value = .7;
    band.frequency.exponentialRampToValueAtTime(T.filterHz * .52, c.currentTime + T.scrapeSec);
    this.voice(source, T.scrapeGain, T.scrapeSec, band);
    const step = T.pitchSteps[Math.min(T.pitchSteps.length - 1, Math.max(0, streak - 1))];
    const hz = T.popHz * 2 ** (step / 12);
    this.pop(hz, hz * .38, T.popSec, T.popGain);
    if (move.fresh) this.pop(hz, hz, T.chimeSec, move.advanced ? T.completeGain : T.chimeGain);
    if (move.advanced || move.milestone) this.pop(hz * 1.5, hz * 1.5, T.ringSec, T.ringGain);
  }
}
