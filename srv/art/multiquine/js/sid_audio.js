// Pure WebAudio C64 SID 6581-inspired synth for Multiquine (mqc)
// Features:
//  - Safe autoplay policy: starts muted until explicitly enabled via SID button
//  - Dark demoscene progression (Dm -> Bb -> C -> Am | Dm -> Bb -> Gm -> A7)
//  - Signature 50 Hz 3-note rapid C64 chord arpeggiator
//  - Driving dual-sawtooth bass + deep sub-bass sine
//  - Crisp 808-style kick, filtered noise snare & 16th hi-hats
//  - Distinct musical chime per language node (0..4 pentagram voices)
//  - Self-quine shimmer & Eulerian 25-edge completion fanfare

const CHORDS = [
  [50, 53, 57], // Dm
  [46, 50, 53], // Bb
  [48, 52, 55], // C
  [45, 48, 52], // Am
  [50, 53, 57], // Dm
  [46, 50, 53], // Bb
  [43, 46, 50], // Gm
  [45, 49, 52], // A7
];

const BASS = [38, 34, 36, 33, 38, 34, 31, 33];

// 64-step (8-bar x 8 eighth-notes) hypnotic pentagram lead hook
const LEAD = [
  74, 0, 77, 81, 79, 77, 76, 74,
  70, 0, 74, 77, 81, 77, 74, 72,
  72, 0, 76, 79, 84, 81, 79, 76,
  69, 0, 72, 76, 79, 76, 72, 74,
  74, 0, 81, 82, 81, 79, 77, 74,
  77, 0, 74, 70, 69, 70, 74, 77,
  79, 77, 74, 79, 82, 81, 79, 74,
  73, 76, 81, 79, 76, 73, 69, 73,
];

// Distinct harmonic D-minor pentatonic pitches for the 5 pentagram vertices
const NODE_MIDI = [74, 77, 79, 81, 84]; // D5, F5, G5, A5, C6

const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class SidAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.filter = null;
    this.delayL = null;
    this.delayR = null;
    this.noiseBuf = null;
    this.enabled = false;
    this.step16 = 0;
    this.arpTick = 0;
    this.stepTimer = null;
    this.arpTimer = null;
    this.lastChimeAt = 0;
  }

  _ensureContext() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return true;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    this.ctx = new AudioCtx();

    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.frequency.value = 2600;
    this.filter.Q.value = 3.5;

    const bassShelf = this.ctx.createBiquadFilter();
    bassShelf.type = "lowshelf";
    bassShelf.frequency.value = 110;
    bassShelf.gain.value = 9;

    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.knee.value = 14;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.14;

    this.master = this.ctx.createGain();
    this.master.gain.value = this.enabled ? 0.24 : 0;

    // Stereo cracktro echo
    this.delayL = this.ctx.createDelay(0.5);
    this.delayR = this.ctx.createDelay(0.5);
    this.delayL.delayTime.value = 0.22;
    this.delayR.delayTime.value = 0.33;
    const fb = this.ctx.createGain();
    fb.gain.value = 0.32;
    const wet = this.ctx.createGain();
    wet.gain.value = 0.3;
    const panL = this.ctx.createStereoPanner();
    const panR = this.ctx.createStereoPanner();
    panL.pan.value = -0.62;
    panR.pan.value = 0.62;

    this.delayL.connect(fb);
    fb.connect(this.delayR);
    this.delayR.connect(wet);
    this.delayL.connect(panL);
    panL.connect(this.master);
    this.delayR.connect(panR);
    panR.connect(this.master);

    this.filter.connect(this.master);
    this.master.connect(bassShelf);
    bassShelf.connect(comp);
    comp.connect(this.ctx.destination);

    // Pre-generate crisp white noise buffer for snare & hats
    const len = Math.floor(this.ctx.sampleRate * 0.25);
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;

    this._startSequencer();
    return true;
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) {
      this._ensureContext();
    }
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.enabled ? 0.24 : 0, this.ctx.currentTime, 0.03);
    }
    return this.enabled;
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    if (this.enabled) this._ensureContext();
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.enabled ? 0.24 : 0, this.ctx.currentTime, 0.03);
    }
  }

  setFilterCutoff(norm) {
    if (!this.filter || !this.ctx) return;
    const clamped = Math.max(0, Math.min(1, norm));
    this.filter.frequency.setTargetAtTime(1200 + clamped * 3600, this.ctx.currentTime, 0.12);
  }

  _startSequencer() {
    if (this.stepTimer) return;
    const stepMs = 60000 / (136 * 4); // 136 BPM 16ths
    this.stepTimer = setInterval(() => {
      if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      const s16 = this.step16;
      const bar = Math.floor(s16 / 16) % 8;
      const inBar = s16 % 16;

      // CH1: Square lead melody
      if (inBar % 2 === 0) {
        const m = LEAD[Math.floor(s16 / 2) % LEAD.length];
        if (m > 0) {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = "square";
          osc.frequency.setValueAtTime(midiHz(m), now);
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(0.11, now + 0.01);
          g.gain.exponentialRampToValueAtTime(0.012, now + 0.19);
          osc.connect(g);
          g.connect(this.filter);
          g.connect(this.delayL);
          osc.start(now);
          osc.stop(now + 0.2);
        }
      }

      // CH2: Detuned dual-sawtooth bass
      const bRoot = BASS[bar] + (inBar % 4 >= 2 ? 12 : 0);
      const bHz = midiHz(bRoot);
      const b1 = this.ctx.createOscillator();
      const b2 = this.ctx.createOscillator();
      const bg = this.ctx.createGain();
      b1.type = "sawtooth";
      b2.type = "sawtooth";
      b1.frequency.setValueAtTime(bHz, now);
      b2.frequency.setValueAtTime(bHz * 1.006, now);
      bg.gain.setValueAtTime(0.24, now);
      bg.gain.exponentialRampToValueAtTime(0.01, now + 0.105);
      b1.connect(bg);
      b2.connect(bg);
      bg.connect(this.filter);
      b1.start(now);
      b2.start(now);
      b1.stop(now + 0.11);
      b2.stop(now + 0.11);

      // Sub sine anchor
      if (inBar % 2 === 0) {
        const sub = this.ctx.createOscillator();
        const sg = this.ctx.createGain();
        sub.type = "sine";
        sub.frequency.setValueAtTime(midiHz(BASS[bar]), now);
        sg.gain.setValueAtTime(0.01, now);
        sg.gain.linearRampToValueAtTime(0.42, now + 0.008);
        sg.gain.exponentialRampToValueAtTime(0.015, now + 0.21);
        sub.connect(sg);
        sg.connect(this.master);
        sub.start(now);
        sub.stop(now + 0.22);
      }

      // CH3: Kick
      if (inBar % 4 === 0) {
        const kick = this.ctx.createOscillator();
        const kg = this.ctx.createGain();
        kick.type = "sine";
        kick.frequency.setValueAtTime(160, now);
        kick.frequency.exponentialRampToValueAtTime(38, now + 0.13);
        kg.gain.setValueAtTime(0.6, now);
        kg.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        kick.connect(kg);
        kg.connect(this.master);
        kick.start(now);
        kick.stop(now + 0.18);
      }

      // Snare on 2 & 4
      if (inBar === 4 || inBar === 12) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const hp = this.ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 1200;
        const sg = this.ctx.createGain();
        sg.gain.setValueAtTime(0.18, now);
        sg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        src.connect(hp);
        hp.connect(sg);
        sg.connect(this.master);
        src.start(now);
        src.stop(now + 0.1);
      }

      // Crisp 16th hi-hat
      const hh = this.ctx.createBufferSource();
      hh.buffer = this.noiseBuf;
      const hhf = this.ctx.createBiquadFilter();
      hhf.type = "highpass";
      hhf.frequency.value = 6800;
      const hhg = this.ctx.createGain();
      hhg.gain.setValueAtTime(inBar % 2 === 1 ? 0.048 : 0.022, now);
      hhg.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
      hh.connect(hhf);
      hhf.connect(hhg);
      hhg.connect(this.master);
      hh.start(now);
      hh.stop(now + 0.034);

      this.step16++;
    }, stepMs);

    // CH4: Signature 50 Hz rapid-fire C64 chord arpeggiator
    this.arpTimer = setInterval(() => {
      if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      const bar = Math.floor(this.step16 / 16) % 8;
      const note = CHORDS[bar][this.arpTick % 3];
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(midiHz(note), now);
      g.gain.setValueAtTime(0.042, now);
      g.gain.exponentialRampToValueAtTime(0.007, now + 0.02);
      osc.connect(g);
      g.connect(this.filter);
      osc.start(now);
      osc.stop(now + 0.022);
      this.arpTick++;
    }, 20);
  }

  playTransition(fromIdx, toIdx, ok = true) {
    if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    if (now - this.lastChimeAt < 0.045) return;
    this.lastChimeAt = now;

    if (!ok) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.16);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.19);
      return;
    }

    const fromMidi = NODE_MIDI[Math.abs(fromIdx) % NODE_MIDI.length];
    const toMidi = NODE_MIDI[Math.abs(toIdx) % NODE_MIDI.length];

    if (fromIdx === toIdx) {
      // Self-quine shimmering fifth chime
      [fromMidi, fromMidi + 7, fromMidi + 12].forEach((m, k) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(midiHz(m), now + k * 0.025);
        g.gain.setValueAtTime(0.09, now + k * 0.025);
        g.gain.exponentialRampToValueAtTime(0.001, now + k * 0.025 + 0.22);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + k * 0.025);
        osc.stop(now + k * 0.025 + 0.24);
      });
      return;
    }

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(midiHz(fromMidi), now);
    osc.frequency.exponentialRampToValueAtTime(midiHz(toMidi), now + 0.075);
    g.gain.setValueAtTime(0.1, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playTourFanfare() {
    if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const chord = [62, 65, 69, 74, 81, 86];
    chord.forEach((m, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      const t = now + idx * 0.055;
      osc.frequency.setValueAtTime(midiHz(m), t);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.6);
    });
  }
}
