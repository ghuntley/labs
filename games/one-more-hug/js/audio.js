import { T } from './tuning.js';

// Close-miked cloth, a little wooden cot and a sleepy squeak. No audio assets.
export class Sound {
  unlock() {
    try {
      if (!this.ctx) {
        const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state !== 'running') this.ctx.resume()?.catch(() => {});
    } catch { /* The visual lane is sufficient on its own. */ }
  }
  suspend() { this.ctx?.suspend()?.catch(() => {}); }
  play(kind, grade, streak) {
    const c = this.ctx;
    if (!c || c.state === 'closed') return;
    const now = c.currentTime;
    if (!grade && now - this.last < T.sfxGapSec) return;
    this.last = now;
    const pitch = 1 + (Math.random() * 2 - 1) * T.pitchVarianceRatio;
    function sound(fromHz, toHz, durationSec, volume, noise = false, delaySec = 0) {
      const at = now + delaySec;
      const source = noise ? c.createBufferSource() : c.createOscillator();
      const gain = c.createGain();
      let tone = source;
      if (noise) {
        source.buffer = noise;
        tone = c.createBiquadFilter();
        tone.type = 'lowpass';
        source.connect(tone);
      }
      tone.frequency.setValueAtTime(fromHz * pitch, at);
      tone.frequency.exponentialRampToValueAtTime(toHz * pitch, at + durationSec);
      gain.gain.setValueAtTime(.0001, at);
      gain.gain.linearRampToValueAtTime(volume * pitch, at + (noise ? .03 : .006));
      gain.gain.exponentialRampToValueAtTime(.0001, at + durationSec);
      tone.connect(gain).connect(c.destination);
      source.start(at); source.stop(at + durationSec);
    }
    if (grade === 'miss' || ['shh', 'wait', 'letgo'].includes(kind)) return sound(500, 195, .17, .08, this.noise);
    if (kind === 'tick') return sound(720, 630, .1, .028);
    if (kind === 'hug' || kind === 'reach') {
      sound(230, 470, .36, .074); sound(420, 290, .46, .053, false, .17);
      sound(1650, 270, .71, .13, this.noise);
    } else if (kind === 'release') {
      sound(1220, 1600, .1, .09, this.noise); sound(330, 960, .14, .086, false, .07);
    } else if (kind === 'tuck' || kind === 'pat') {
      sound(160, 64, .17, .14);
      sound(kind === 'tuck' ? 2380 : 1360, 240, kind === 'tuck' ? .36 : .135, .11, this.noise);
    } else if (kind === 'quiet') sound(330, 610, .43, .06);
    else sound(450, 275, .12, .068);
    if (grade === 'perfect') {
      const hz = 810 * 1.06 ** Math.min(streak, T.maxPitchSteps);
      sound(hz, hz * .98, .29, .05);
    }
  }
}
