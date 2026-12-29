import { pitch, voices } from './songs.js';
import { T } from './tuning.js';

const hz = midi => 440 * 2 ** ((midi - 69) / 12);

// One transport per page. The timer only fills the lookahead queue; no timer
// or animation-frame deltas are ever added to the playhead.
export class Sound {
  unlock() {
    try {
      if (!this.ctx) {
        const c = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
        this.master = c.createGain();
        this.master.gain.value = this.muted ? 0 : 1;
        this.master.connect(c.destination);
        this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        this.crush = Float32Array.from({ length: 257 }, (_, i) => Math.round((i - 128) / 32) / 4);
        // Prime the output inside the gesture itself (including iOS touchend).
        const prime = c.createBufferSource();
        prime.buffer = c.createBuffer(1, 1, c.sampleRate);
        prime.connect(c.destination);
        prime.start();
        this.ctx = c;
      }
      if (this.ctx.state !== 'running') this.ctx.resume()?.catch(() => {});
    } catch { /* No Web Audio: the visual score still runs. */ }
  }
  mute(value) {
    this.muted = value;
    if (this.master) this.master.gain.value = value ? 0 : 1;
  }
  suspend() { this.ctx?.suspend()?.catch(() => {}); }
  start(chart, offsetSec, rate) {
    this.stop();
    this.chart = chart;
    this.rate = rate;
    this.anchor(offsetSec);
    this.schedule();
    this.timer = setInterval(() => this.schedule(), T.schedulerMs);
  }
  stop() {
    clearInterval(this.timer);
    this.bus?.disconnect();
    this.bus = this.chart = null;
  }
  anchor(offsetSec) {
    this.bus?.disconnect();
    this.bus = null;
    this.offsetSec = offsetSec;
    this.wallSec = performance.now() / 1000 + T.startLeadSec;
    const c = this.ctx;
    if (c?.state !== 'running') return;
    this.bus = c.createGain();
    this.bus.connect(this.master);
    this.startSec = c.currentTime + T.startLeadSec;
    this.latencySec = Math.min(T.maxLatencySec, c.outputLatency || 0);
    this.cursor = this.chart.steps.findIndex(s => s.at >= offsetSec);
    if (this.cursor < 0) this.cursor = this.chart.steps.length;
  }
  time() {
    const elapsed = this.bus ? this.ctx.currentTime - this.startSec - this.latencySec : performance.now() / 1000 - this.wallSec;
    const position = this.offsetSec + Math.max(0, elapsed) * this.rate;
    // A delayed resume, blocked audio or an interruption must not restart a song.
    if (this.chart && Boolean(this.bus) !== (this.ctx?.state === 'running')) this.anchor(position);
    return position;
  }
  schedule() {
    if (!this.chart) return;
    this.time();
    if (!this.bus) return;
    const now = this.ctx.currentTime;
    while (this.cursor < this.chart.steps.length) {
      const step = this.chart.steps[this.cursor];
      const at = this.startSec + (step.at - this.offsetSec) / this.rate;
      if (at > now + T.lookaheadSec) break;
      this.cursor++;
      if (at < now || this.muted) continue; // never bunch missed steps together after a stall
      const unit = step.stepSec / this.rate;
      for (const n of voices(this.chart.song, step)) this.note(n, at + n.delay * unit, n.length * unit);
    }
  }
  note({ voice, midi, gain }, at, duration) {
    const c = this.ctx;
    const noise = voice === 'hat' || voice === 'snare';
    const source = noise ? c.createBufferSource() : c.createOscillator();
    let node = source;
    if (noise) {
      source.buffer = this.noise;
      node = c.createBiquadFilter();
      node.type = voice === 'hat' ? 'highpass' : 'bandpass';
      node.frequency.value = voice === 'hat' ? 7200 : 1750;
      source.connect(node);
    } else {
      source.type = ({ pluck: 'triangle', reed: 'sawtooth', chip: 'square', bass: 'triangle' })[voice] || 'sine';
      const f = hz(midi);
      source.frequency.setValueAtTime(voice === 'kick' ? 146 : voice === 'bass' ? f / 4 : f, at);
      if (voice === 'kick' || voice === 'wood') source.frequency.exponentialRampToValueAtTime(voice === 'kick' ? 47 : f * .6, at + duration * .45);
      if (voice === 'reed' || voice === 'chip') {
        node = c.createBiquadFilter();
        node.frequency.setValueAtTime(f * 3, at);
        node.frequency.exponentialRampToValueAtTime(f, at + duration);
        source.connect(node);
        gain *= .68;
      } else if (voice === 'crush') {
        node = c.createWaveShaper();
        node.curve = this.crush;
        source.connect(node);
      }
    }
    const env = c.createGain();
    env.gain.setValueAtTime(.0001, at);
    env.gain.linearRampToValueAtTime(gain, at + Math.min(duration / 4, voice === 'pad' ? .08 : .004));
    if (voice === 'pad') env.gain.linearRampToValueAtTime(gain * .75, at + duration * .68);
    env.gain.exponentialRampToValueAtTime(.0001, at + duration);
    node.connect(env).connect(this.bus);
    source.start(at); source.stop(at + duration);
  }
  // Close-miked cloth, wooden cot and sleepy squeak over the score.
  play(kind, grade, game) {
    const c = this.ctx;
    if (!c || c.state !== 'running' || this.muted) return;
    const now = c.currentTime;
    if ((!grade || grade === 'miss') && now - this.last < T.sfxGapSec) return;
    this.last = now;
    const vary = 1 + (Math.random() * 2 - 1) * T.pitchVarianceRatio;
    const sound = (fromHz, toHz, durationSec, volume, noise = false, delaySec = 0) => {
      const at = now + delaySec;
      const source = noise ? c.createBufferSource() : c.createOscillator();
      const gain = c.createGain();
      let tone = source;
      if (noise) {
        source.buffer = this.noise;
        tone = c.createBiquadFilter();
        tone.type = 'lowpass';
        source.connect(tone);
      }
      tone.frequency.setValueAtTime(fromHz, at);
      tone.frequency.exponentialRampToValueAtTime(toHz, at + durationSec);
      gain.gain.setValueAtTime(.0001, at);
      gain.gain.linearRampToValueAtTime(volume * vary, at + (noise ? .018 : .005));
      gain.gain.exponentialRampToValueAtTime(.0001, at + durationSec);
      tone.connect(gain).connect(this.bus ?? this.master);
      source.start(at); source.stop(at + durationSec);
    };
    if (grade === 'miss') {
      sound(240, 88, .14, .082);
      return sound(650, 195, .17, .09, true);
    }
    if (['shh', 'wait', 'letgo'].includes(kind)) return sound(500, 195, .17, .08, true);
    if (kind === 'hug' || kind === 'reach') {
      sound(230, 470, .36, .074); sound(420, 290, .46, .053, false, .17);
      sound(1650, 270, .71, .13, true);
    } else if (kind === 'release') {
      sound(1220, 1600, .1, .09, true); sound(330, 960, .14, .086, false, .07);
    } else if (kind === 'tuck' || kind === 'pat') {
      sound(160 * vary, 64, .17, .14);
      sound(kind === 'tuck' ? 2380 : 1360, 240, kind === 'tuck' ? .32 : .135, .11, true);
    } else if (kind === 'quiet') sound(330, 610, .43, .06);
    else sound(450, 275, .12, .068);
    if (grade === 'perfect' || grade === 'great') {
      const degree = Math.min(game.streak, T.maxPitchSteps) + 7;
      const f = hz(pitch(game.chart.song, game.chart.cues[game.next - 1], degree));
      sound(f, f, .19, grade === 'perfect' ? .056 : .03);
    }
  }
}
