// Web Audio API 142 BPM Razor 1911-style C64 cracktro / SID 6581 4-channel tracker synth!
// Features:
//  - Lead pulse melody (Am -> F -> C -> G | Am -> F -> G -> E7) with vibrato & stereo echo delay
//  - Signature 50 Hz rapid-fire C64 SID 3-note chord arpeggiator
//  - Driving 16th-note octave-jumping sawtooth bassline
//  - Punchy triangle kick + noise snare (2 & 4) + crisp 16th hi-hats
//  - Live stage-handoff pitched blips & lap-closure fanfare

const CHORDS = [
  [57, 60, 64], // Am
  [53, 57, 60], // F
  [60, 64, 67], // C
  [55, 59, 62], // G
  [57, 60, 64], // Am
  [53, 57, 60], // F
  [55, 59, 62], // G
  [52, 56, 59], // E7
];

const BASS = [33, 29, 36, 31, 33, 29, 31, 28];

// Catchy 64-step (8-bar x 8 eighth-notes) Razor 1911 cracktro hook (0 = rest)
const LEAD = [
  69, 0, 72, 76, 76, 74, 72, 71,
  69, 0, 72, 77, 77, 76, 74, 72,
  72, 0, 76, 79, 84, 83, 79, 76,
  74, 0, 79, 78, 79, 0, 74, 71,
  81, 0, 79, 76, 72, 74, 76, 72,
  77, 0, 76, 72, 69, 72, 77, 76,
  79, 76, 79, 83, 81, 79, 76, 74,
  76, 80, 83, 80, 76, 74, 71, 74,
];

const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class SidSynth {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.bassBoost = null;
    this.compressor = null;
    this.filter = null;
    this.delayL = null;
    this.delayR = null;
    this.noiseBuf = null;
    this.muted = false;
    this.step16 = 0;
    this.arpTick = 0;
    this.timer = null;
    this.arpTimer = null;
    this.lastBlipAt = 0;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();

    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.frequency.value = 3000;
    this.filter.Q.value = 3.2;

    // Celebration BASS boost shelf + glue compressor on the master bus
    this.bassBoost = this.ctx.createBiquadFilter();
    this.bassBoost.type = "lowshelf";
    this.bassBoost.frequency.value = 115;
    this.bassBoost.gain.value = 10.5;

    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -11;
    this.compressor.knee.value = 14;
    this.compressor.ratio.value = 6;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.14;

    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.27;

    // Stereo cracktro echo delay for the lead voice (~211 ms)
    this.delayL = this.ctx.createDelay(0.5);
    this.delayR = this.ctx.createDelay(0.5);
    this.delayL.delayTime.value = 0.211;
    this.delayR.delayTime.value = 0.317;
    const fb = this.ctx.createGain();
    fb.gain.value = 0.34;
    const wet = this.ctx.createGain();
    wet.gain.value = 0.38;
    const panL = this.ctx.createStereoPanner(); panL.pan.value = -0.65;
    const panR = this.ctx.createStereoPanner(); panR.pan.value = 0.65;

    this.delayL.connect(fb); fb.connect(this.delayR);
    this.delayR.connect(wet);
    this.delayL.connect(panL); panL.connect(this.master);
    this.delayR.connect(panR); panR.connect(this.master);

    this.filter.connect(this.master);
    this.master.connect(this.bassBoost);
    this.bassBoost.connect(this.compressor);
    this.compressor.connect(this.ctx.destination);

    // Pre-generate crisp white noise buffer for snare & 16th hi-hats
    const nLen = Math.floor(this.ctx.sampleRate * 0.25);
    this.noiseBuf = this.ctx.createBuffer(1, nLen, this.ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < nLen; i++) data[i] = Math.random() * 2 - 1;

    this.startLoop();
  }

  setMuted(m) {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.27, this.ctx.currentTime, 0.03);
    }
  }

  setIntensity(norm) {
    if (!this.filter || !this.ctx) return;
    const freq = 1400 + Math.min(1, Math.max(0, norm)) * 3800;
    this.filter.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.12);
  }

  startLoop() {
    if (this.timer) return;
    // 142 BPM: 16th note = 105.6 ms
    const stepMs = 60000 / (142 * 4);
    this.timer = setInterval(() => {
      if (!this.ctx || this.muted || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      const s16 = this.step16;
      const bar = Math.floor(s16 / 16) % 8;
      const inBar = s16 % 16;

      // CH 1: Heroic Razor 1911 lead melody on 8th notes
      if (inBar % 2 === 0) {
        const idx = Math.floor(s16 / 2) % LEAD.length;
        const m = LEAD[idx];
        if (m > 0) {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = "square";
          osc.frequency.setValueAtTime(midiHz(m), now);
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(0.14, now + 0.01);
          g.gain.exponentialRampToValueAtTime(0.015, now + 0.18);
          osc.connect(g);
          g.connect(this.filter);
          g.connect(this.delayL);
          osc.start(now);
          osc.stop(now + 0.195);
        }
      }

      // CH 2: MASSIVE celebration bass — detuned dual sawtooth + deep sub-bass sine (41-65 Hz)!
      const bRoot = BASS[bar] + ((inBar % 4 >= 2) ? 12 : 0);
      const bHz = midiHz(bRoot);
      const bass1 = this.ctx.createOscillator();
      const bass2 = this.ctx.createOscillator();
      const bg = this.ctx.createGain();
      bass1.type = "sawtooth";
      bass2.type = "sawtooth";
      bass1.frequency.setValueAtTime(bHz, now);
      bass2.frequency.setValueAtTime(bHz * 1.007, now);
      bg.gain.setValueAtTime(0.32, now);
      bg.gain.exponentialRampToValueAtTime(0.012, now + 0.105);
      bass1.connect(bg);
      bass2.connect(bg);
      bg.connect(this.filter);
      bass1.start(now);
      bass2.start(now);
      bass1.stop(now + 0.11);
      bass2.stop(now + 0.11);

      // Dedicated pure sub-bass sine locked to the root (41.2 - 65.4 Hz) for chest-thumping weight!
      if (inBar % 2 === 0) {
        const sub = this.ctx.createOscillator();
        const sgSub = this.ctx.createGain();
        sub.type = "sine";
        sub.frequency.setValueAtTime(midiHz(BASS[bar]), now);
        sgSub.gain.setValueAtTime(0.01, now);
        sgSub.gain.linearRampToValueAtTime(0.56, now + 0.008);
        sgSub.gain.exponentialRampToValueAtTime(0.02, now + 0.21);
        sub.connect(sgSub);
        sgSub.connect(this.master);
        sub.start(now);
        sub.stop(now + 0.22);
      }

      // CH 3: Booming 808-style celebration kick (four-on-the-floor)
      if (inBar % 4 === 0) {
        const kick = this.ctx.createOscillator();
        const kg = this.ctx.createGain();
        kick.type = "sine";
        kick.frequency.setValueAtTime(175, now);
        kick.frequency.exponentialRampToValueAtTime(36, now + 0.14);
        kg.gain.setValueAtTime(0.72, now);
        kg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        kick.connect(kg);
        kg.connect(this.master);
        kick.start(now);
        kick.stop(now + 0.19);
      }

      // Snare on beats 2 & 4
      if (inBar === 4 || inBar === 12) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const hp = this.ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 1100;
        const sg = this.ctx.createGain();
        sg.gain.setValueAtTime(0.22, now);
        sg.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        src.connect(hp);
        hp.connect(sg);
        sg.connect(this.master);
        src.start(now);
        src.stop(now + 0.11);
      }

      // Crispy 16th hi-hat
      const hh = this.ctx.createBufferSource();
      hh.buffer = this.noiseBuf;
      const hhf = this.ctx.createBiquadFilter();
      hhf.type = "highpass";
      hhf.frequency.value = 6500;
      const hhg = this.ctx.createGain();
      hhg.gain.setValueAtTime(inBar % 2 === 1 ? 0.055 : 0.025, now);
      hhg.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
      hh.connect(hhf);
      hhf.connect(hhg);
      hhg.connect(this.master);
      hh.start(now);
      hh.stop(now + 0.036);

      this.step16++;
    }, stepMs);

    // CH 4: Signature 50 Hz rapid-fire C64 SID chord arpeggiator!
    this.arpTimer = setInterval(() => {
      if (!this.ctx || this.muted || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      const bar = Math.floor(this.step16 / 16) % 8;
      const note = CHORDS[bar][this.arpTick % 3];
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(midiHz(note), now);
      g.gain.setValueAtTime(0.055, now);
      g.gain.exponentialRampToValueAtTime(0.008, now + 0.021);
      osc.connect(g);
      g.connect(this.filter);
      osc.start(now);
      osc.stop(now + 0.023);
      this.arpTick++;
    }, 20);
  }

  blipForStage(outBytes) {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    if (now - this.lastBlipAt < 0.07) return;
    this.lastBlipAt = now;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const pitch = 520 + ((Math.log2(Math.max(16, outBytes)) * 65) % 880);
    osc.type = "triangle";
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.72, now + 0.035);
    g.gain.setValueAtTime(0.038, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.042);
  }

  celebrateLap(exact) {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const freqs = exact ? [523.25, 659.25, 783.99, 1046.5] : [220, 185];
    freqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = exact ? "triangle" : "sawtooth";
      osc.frequency.setValueAtTime(f, now + idx * 0.04);
      g.gain.setValueAtTime(0.18, now + idx * 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.04 + 0.48);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now + idx * 0.04);
      osc.stop(now + idx * 0.04 + 0.52);
    });
  }
}
