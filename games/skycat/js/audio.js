// Skycat Web Audio Engine:
// - Proven iOS + desktop unlock (capture listeners + silent audio loop + #unmute pill)
// - Sound Occlusion (low-pass muffle in plane cabin, inside clouds, behind balloons)
// - Audio Prioritization (10-voice budget: P0 critical preempts P2 filler)
// - Audio Ducking (music + wind duck cleanly under hit confirms, combo banks, warnings)
// - Dynamic skate-punk / surf skydiving soundtrack + altitude wind + prop rumble + cat SFX

const VOL_KEY = "skycat_vol_v1";

export class SkyAudio {
  constructor(unmuteBtn) {
    this.unmuteBtn = unmuteBtn;
    this.ctx = null;
    this.muted = false;
    this.vol = { music: 0.55, sfx: 0.85 };
    this.loadVol();

    // Telemetry state
    this.occlusionHz = 18000;
    this.targetOcclusionHz = 18000;
    this.duckDb = 0;
    this.duckUntil = 0;
    this.voices = []; // { prio, endAt, stop }
    this.maxVoices = 10;

    // Music sequencer state
    this.step = 0;
    this.nextNote = 0;
    this.mode = "menu"; // menu | ramp | freefall | canopy | results
    this.comboHeat = 0;
    this.windLevel = 0;
    this.propLevel = 0;
    this.silentEl = null;

    this.bindUnlock();
  }

  loadVol() {
    try {
      const raw = localStorage.getItem(VOL_KEY);
      if (raw) {
        const v = JSON.parse(raw);
        if (typeof v.music === "number") this.vol.music = v.music;
        if (typeof v.sfx === "number") this.vol.sfx = v.sfx;
        if (typeof v.muted === "boolean") this.muted = v.muted;
      }
    } catch {}
  }

  saveVol() {
    try {
      localStorage.setItem(VOL_KEY, JSON.stringify({
        music: this.vol.music, sfx: this.vol.sfx, muted: this.muted
      }));
    } catch {}
  }

  bindUnlock() {
    const unlock = () => {
      this.ensure();
      if (this.ctx && this.ctx.state !== "running") {
        this.ctx.resume().catch(() => {});
      }
      this.startSilentLoop();
      this.syncUnmuteBtn();
    };
    for (const ev of ["pointerdown", "touchstart", "keydown", "click"]) {
      window.addEventListener(ev, unlock, { capture: true, passive: true });
    }
    if (this.unmuteBtn) {
      this.unmuteBtn.addEventListener("click", unlock);
    }
  }

  // iOS silent-switch workaround: tiny silent WAV loop in an <audio> element
  startSilentLoop() {
    if (this.silentEl) return;
    try {
      const a = document.createElement("audio");
      a.setAttribute("playsinline", "");
      a.loop = true;
      a.volume = 0.01;
      a.src = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
      a.play().catch(() => {});
      this.silentEl = a;
    } catch {}
  }

  ensure() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const c = new AC();
    this.ctx = c;

    // Master limiter
    this.limiter = c.createDynamicsCompressor();
    this.limiter.threshold.value = -6;
    this.limiter.knee.value = 8;
    this.limiter.ratio.value = 10;
    this.limiter.attack.value = 0.003;
    this.limiter.release.value = 0.14;

    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : 0.92;
    this.master.connect(this.limiter).connect(c.destination);

    // Sound Occlusion filter (shared by music + ambient wind/prop)
    this.occlFilter = c.createBiquadFilter();
    this.occlFilter.type = "lowpass";
    this.occlFilter.frequency.value = 18000;
    this.occlFilter.Q.value = 0.7;

    // Audio Ducking bus
    this.duckBus = c.createGain();
    this.duckBus.gain.value = 1.0;
    this.duckBus.connect(this.occlFilter).connect(this.master);

    this.musicBus = c.createGain();
    this.musicBus.gain.value = this.vol.music * 0.58;
    this.musicBus.connect(this.duckBus);

    this.ambientBus = c.createGain();
    this.ambientBus.gain.value = this.vol.sfx * 0.75;
    this.ambientBus.connect(this.duckBus);

    // Direct SFX bus (bypasses ducking so critical cues always cut through!)
    this.sfxBus = c.createGain();
    this.sfxBus.gain.value = this.vol.sfx * 0.95;
    this.sfxBus.connect(this.master);

    // Shared noise buffer (2s)
    const len = c.sampleRate * 2;
    this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    // Altitude wind generator
    this.windSrc = c.createBufferSource();
    this.windSrc.buffer = this.noiseBuf;
    this.windSrc.loop = true;
    this.windFilter = c.createBiquadFilter();
    this.windFilter.type = "bandpass";
    this.windFilter.frequency.value = 420;
    this.windFilter.Q.value = 1.1;
    this.windGain = c.createGain();
    this.windGain.gain.value = 0.0001;
    this.windSrc.connect(this.windFilter).connect(this.windGain).connect(this.ambientBus);
    this.windSrc.start();

    // Twin-prop plane rumble
    this.propOsc = c.createOscillator();
    this.propOsc.type = "sawtooth";
    this.propOsc.frequency.value = 46;
    this.propLfo = c.createOscillator();
    this.propLfo.frequency.value = 11.5;
    this.propLfoGain = c.createGain();
    this.propLfoGain.gain.value = 0.09;
    this.propFilter = c.createBiquadFilter();
    this.propFilter.type = "lowpass";
    this.propFilter.frequency.value = 190;
    this.propGain = c.createGain();
    this.propGain.gain.value = 0.0001;
    this.propLfo.connect(this.propLfoGain).connect(this.propGain.gain);
    this.propOsc.connect(this.propFilter).connect(this.propGain).connect(this.ambientBus);
    this.propOsc.start();
    this.propLfo.start();

    this.nextNote = c.currentTime + 0.08;
    c.onstatechange = () => this.syncUnmuteBtn();
    this.syncUnmuteBtn();
    return c;
  }

  syncUnmuteBtn() {
    if (!this.unmuteBtn) return;
    const running = this.ctx && this.ctx.state === "running";
    this.unmuteBtn.hidden = !!running;
  }

  setVolume(music, sfx) {
    this.vol.music = music;
    this.vol.sfx = sfx;
    this.saveVol();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.musicBus.gain.setTargetAtTime(music * 0.58, t, 0.04);
    this.ambientBus.gain.setTargetAtTime(sfx * 0.75, t, 0.04);
    this.sfxBus.gain.setTargetAtTime(sfx * 0.95, t, 0.04);
  }

  toggleMute() {
    this.muted = !this.muted;
    this.saveVol();
    if (this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.92, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }

  // Sound Occlusion: 0 = clear air (18kHz), 1 = deep cloud/cabin (620Hz)
  setOcclusion(amount) {
    const a = Math.max(0, Math.min(1, amount));
    this.targetOcclusionHz = 18000 * Math.pow(620 / 18000, a);
  }

  // Audio Ducking: smoothly duck music + ambient wind for important SFX
  duck(db = 7, holdSec = 0.24) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime;
    const lin = Math.pow(10, -db / 20);
    this.duckDb = Math.max(this.duckDb, db);
    this.duckUntil = Math.max(this.duckUntil, t + holdSec);
    this.duckBus.gain.cancelScheduledValues(t);
    this.duckBus.gain.setTargetAtTime(lin, t, 0.02);
  }

  // Audio Prioritization: P0 = critical, P1 = gameplay, P2 = filler
  claimVoice(prio, durSec, stopFn) {
    const now = this.ctx ? this.ctx.currentTime : 0;
    this.voices = this.voices.filter(v => v.endAt > now);
    if (this.voices.length >= this.maxVoices) {
      // Find lowest priority (highest number) voice to preempt
      let worstIdx = -1;
      let worstPrio = prio;
      for (let i = 0; i < this.voices.length; i++) {
        if (this.voices[i].prio > worstPrio) {
          worstPrio = this.voices[i].prio;
          worstIdx = i;
        }
      }
      if (worstIdx === -1) return false; // drop lower-priority sound
      try { this.voices[worstIdx].stop(); } catch {}
      this.voices.splice(worstIdx, 1);
    }
    this.voices.push({ prio, endAt: now + durSec, stop: stopFn });
    return true;
  }

  get activeVoices() {
    if (!this.ctx) return 0;
    const now = this.ctx.currentTime;
    this.voices = this.voices.filter(v => v.endAt > now);
    return this.voices.length;
  }

  update(dt, state) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime;
    this.mode = state.mode || "menu";
    this.comboHeat = state.comboHeat || 0;

    // Smooth Sound Occlusion filter
    this.occlusionHz += (this.targetOcclusionHz - this.occlusionHz) * Math.min(1, dt * 8);
    this.occlFilter.frequency.setTargetAtTime(this.occlusionHz, t, 0.05);

    // Release Audio Ducking
    if (t > this.duckUntil && this.duckDb > 0.05) {
      this.duckDb *= Math.max(0, 1 - dt * 5);
      this.duckBus.gain.setTargetAtTime(1.0, t, 0.14);
    }

    // Wind & Prop dynamics
    const speed01 = Math.max(0, Math.min(1, state.speed01 || 0));
    const windG = this.mode === "freefall" ? 0.09 + speed01 * 0.28 :
                  this.mode === "canopy" ? 0.06 + speed01 * 0.10 :
                  this.mode === "ramp" ? 0.11 : 0.025;
    this.windGain.gain.setTargetAtTime(windG, t, 0.08);
    this.windFilter.frequency.setTargetAtTime(280 + speed01 * 1350, t, 0.08);

    const propG = this.mode === "ramp" ? 0.22 : (this.mode === "menu" ? 0.04 : 0.0001);
    this.propGain.gain.setTargetAtTime(propG, t, 0.12);

    // Schedule skate-punk / surf synth soundtrack (148 BPM -> 16th note ~0.101s)
    const stepDur = this.mode === "freefall" ? (0.101 - Math.min(0.014, this.comboHeat * 0.003)) : 0.125;
    while (this.nextNote < t + 0.14) {
      this.scheduleStep(this.nextNote, this.step, stepDur);
      this.nextNote += stepDur;
      this.step = (this.step + 1) % 32;
    }
  }

  scheduleStep(t, step, dur) {
    const c = this.ctx;
    if (this.vol.music <= 0.01) return;

    // Chord roots in E major / surf punk (E, B, C#m, A)
    const bar = Math.floor(step / 8);
    const roots = [82.41, 123.47, 138.59, 110.00];
    const root = roots[bar];

    // Kick on 0, 4, 6 (driving skate punk)
    const isPlaying = this.mode === "freefall" || this.mode === "canopy";
    if (isPlaying && (step % 8 === 0 || step % 8 === 4 || (this.comboHeat >= 1 && step % 8 === 6))) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(140, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.09);
      g.gain.setValueAtTime(0.45, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      o.connect(g).connect(this.musicBus);
      o.start(t); o.stop(t + 0.12);
    }

    // Crisp snare on 2, 6
    if (isPlaying && (step % 4 === 2)) {
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.noiseBuf;
      f.type = "highpass"; f.frequency.value = 1400;
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      s.connect(f).connect(g).connect(this.musicBus);
      s.start(t); s.stop(t + 0.1);
    }

    // Driving bass (8th notes)
    if (step % 2 === 0) {
      const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(root, t);
      f.type = "lowpass"; f.frequency.value = this.mode === "freefall" ? 680 + this.comboHeat * 180 : 380;
      g.gain.setValueAtTime(this.mode === "menu" ? 0.12 : 0.24, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur * 1.7);
      o.connect(f).connect(g).connect(this.musicBus);
      o.start(t); o.stop(t + dur * 1.8);
    }

    // Bright Tony-Hawk surf/punk lead riff (intensifies with comboHeat)
    const riff = [0, 4, 7, 11, 12, 11, 7, 4, 7, 11, 14, 12, 11, 7, 4, 2];
    if ((isPlaying && (step % 2 === 0 || this.comboHeat >= 2)) || (this.mode === "menu" && step % 4 === 0)) {
      const semi = riff[step % riff.length];
      const freq = root * 4 * Math.pow(2, semi / 12);
      const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(freq, t);
      f.type = "lowpass"; f.frequency.value = 3200;
      const amp = this.mode === "menu" ? 0.07 : (0.11 + Math.min(0.10, this.comboHeat * 0.025));
      g.gain.setValueAtTime(amp, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur * 1.4);
      o.connect(f).connect(g).connect(this.musicBus);
      o.start(t); o.stop(t + dur * 1.5);
    }
  }

  // --- SFX with Priority + Ducking ---
  playHitConfirm(comboMult = 1) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const c = this.ctx, t = c.currentTime;
    const o1 = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain();
    if (!this.claimVoice(0, 0.22, () => { o1.stop(); o2.stop(); })) return;
    this.duck(6.5, 0.16);
    const base = 520 * Math.pow(1.07, Math.min(12, comboMult));
    o1.type = "triangle"; o2.type = "sine";
    o1.frequency.setValueAtTime(base, t);
    o1.frequency.exponentialRampToValueAtTime(base * 1.5, t + 0.09);
    o2.frequency.setValueAtTime(base * 2, t);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o1.connect(g); o2.connect(g); g.connect(this.sfxBus);
    o1.start(t); o2.start(t); o1.stop(t + 0.21); o2.stop(t + 0.21);
  }

  playTrick(mult = 1) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    if (!this.claimVoice(1, 0.28, () => s.stop())) return;
    s.buffer = this.noiseBuf;
    f.type = "bandpass"; f.Q.value = 3.0;
    f.frequency.setValueAtTime(420, t);
    f.frequency.exponentialRampToValueAtTime(1900 + mult * 140, t + 0.22);
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    s.connect(f).connect(g).connect(this.sfxBus);
    s.start(t); s.stop(t + 0.27);
  }

  playSwat() {
    if (!this.ctx || this.ctx.state !== "running") return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    if (!this.claimVoice(1, 0.14, () => o.stop())) return;
    o.type = "sawtooth";
    o.frequency.setValueAtTime(760, t);
    o.frequency.exponentialRampToValueAtTime(240, t + 0.12);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    o.connect(g).connect(this.sfxBus);
    o.start(t); o.stop(t + 0.14);
  }

  playMeow(excited = false) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    if (!this.claimVoice(1, 0.34, () => o.stop())) return;
    o.type = "sawtooth";
    const f0 = excited ? 640 : 480;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f0 * 1.48, t + 0.11);
    o.frequency.exponentialRampToValueAtTime(f0 * 0.85, t + 0.30);
    f.type = "bandpass"; f.Q.value = 4.5;
    f.frequency.setValueAtTime(1150, t);
    f.frequency.linearRampToValueAtTime(1850, t + 0.12);
    f.frequency.linearRampToValueAtTime(950, t + 0.30);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.24, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    o.connect(f).connect(g).connect(this.sfxBus);
    o.start(t); o.stop(t + 0.33);
  }

  playChuteCrack() {
    if (!this.ctx || this.ctx.state !== "running") return;
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    if (!this.claimVoice(0, 0.55, () => s.stop())) return;
    this.duck(8.5, 0.42);
    s.buffer = this.noiseBuf;
    f.type = "lowpass";
    f.frequency.setValueAtTime(2400, t);
    f.frequency.exponentialRampToValueAtTime(260, t + 0.45);
    g.gain.setValueAtTime(0.55, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.52);
    s.connect(f).connect(g).connect(this.sfxBus);
    s.start(t); s.stop(t + 0.54);
  }

  playComboBank(big = false) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const c = this.ctx, t = c.currentTime;
    const notes = big ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25];
    this.duck(7.5, 0.32);
    notes.forEach((freq, i) => {
      const o = c.createOscillator(), g = c.createGain();
      if (!this.claimVoice(0, 0.32, () => o.stop())) return;
      o.type = "triangle";
      o.frequency.setValueAtTime(freq, t + i * 0.055);
      g.gain.setValueAtTime(0.24, t + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.055 + 0.28);
      o.connect(g).connect(this.sfxBus);
      o.start(t + i * 0.055); o.stop(t + i * 0.055 + 0.3);
    });
  }

  playBalloonPop() {
    if (!this.ctx || this.ctx.state !== "running") return;
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    if (!this.claimVoice(1, 0.18, () => s.stop())) return;
    s.buffer = this.noiseBuf;
    f.type = "bandpass"; f.frequency.value = 900; f.Q.value = 0.8;
    g.gain.setValueAtTime(0.45, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    s.connect(f).connect(g).connect(this.sfxBus);
    s.start(t); s.stop(t + 0.17);
  }

  playOneshotSave() {
    if (!this.ctx || this.ctx.state !== "running") return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    if (!this.claimVoice(0, 0.55, () => o.stop())) return;
    this.duck(9.5, 0.55);
    o.type = "sawtooth";
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(880, t + 0.42);
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    o.connect(g).connect(this.sfxBus);
    o.start(t); o.stop(t + 0.52);
  }

  playAltBeep(urgent = false) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    if (!this.claimVoice(0, 0.12, () => o.stop())) return;
    if (urgent) this.duck(6, 0.15);
    o.type = "square";
    o.frequency.setValueAtTime(urgent ? 1480 : 1040, t);
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    o.connect(g).connect(this.sfxBus);
    o.start(t); o.stop(t + 0.1);
  }

  playLoot(tierIdx = 0) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const c = this.ctx, t = c.currentTime;
    const notes = tierIdx >= 3 ? [587.33, 880, 1174.66, 1567.98] : [587.33, 880];
    notes.forEach((freq, i) => {
      const o = c.createOscillator(), g = c.createGain();
      if (!this.claimVoice(tierIdx >= 3 ? 0 : 1, 0.25, () => o.stop())) return;
      o.type = "sine";
      o.frequency.setValueAtTime(freq, t + i * 0.045);
      g.gain.setValueAtTime(0.22, t + i * 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.045 + 0.22);
      o.connect(g).connect(this.sfxBus);
      o.start(t + i * 0.045); o.stop(t + i * 0.045 + 0.24);
    });
  }
}
