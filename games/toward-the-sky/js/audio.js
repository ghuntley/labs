// Toward the Sky — Web Audio Synthesizer with iOS silent-switch unlock & nostalgic music
import { icon } from './icons.js';
const VOL_KEY = 'toward_the_sky_vol_v1';

export class RocketAudio {
  constructor(unmuteBtn, muteBtn) {
    this.unmuteBtn = unmuteBtn;
    this.muteBtn = muteBtn;
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.muted = false;
    this.vol = { music: 0.42, sfx: 0.8 };
    this.silentEl = null;
    this.mode = 'workshop'; // workshop | pad | flight | space
    this.step = 0;
    this.nextNote = 0;
    this.noiseBuf = null;
    this.thrustNode = null;
    this.thrustGain = null;
    this.thrustFilter = null;
    this.loadVol();
    this.bindUnlock();
    this.syncButtons();
  }

  loadVol() {
    try {
      const raw = localStorage.getItem(VOL_KEY);
      if (raw) {
        const v = JSON.parse(raw);
        if (typeof v.muted === 'boolean') this.muted = v.muted;
      }
    } catch {}
  }

  saveVol() {
    try {
      localStorage.setItem(VOL_KEY, JSON.stringify({ muted: this.muted }));
    } catch {}
  }

  bindUnlock() {
    const unlock = (event) => {
      if (this.unmuteBtn?.contains(event.target)) return;
      if (this.ctx?.state === 'running' && this.silentEl) return;
      this.ensure();
      if (this.ctx && this.ctx.state !== 'running') {
        this.ctx.resume().catch(() => {});
      }
      this.startSilentLoop();
      this.syncButtons();
    };
    for (const ev of ['pointerdown', 'touchstart', 'keydown', 'click']) {
      window.addEventListener(ev, unlock, { capture: true, passive: true });
    }
    this.unmuteBtn?.addEventListener('click', () => {
      if (this.muted || this.ctx?.state === 'running') this.toggleMute();
      if (this.ctx?.state !== 'running') {
        this.ensure()
          ?.resume()
          .catch(() => {});
        this.startSilentLoop();
      }
      this.syncButtons();
    });
  }

  startSilentLoop() {
    if (this.silentEl) return;
    try {
      const a = document.createElement('audio');
      a.setAttribute('playsinline', '');
      a.loop = true;
      a.volume = 0.01;
      a.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
      a.play().catch(() => {});
      this.silentEl = a;
    } catch {}
  }

  ensure() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    this.ctx = new AC();
    this.ctx.onstatechange = () => this.syncButtons();
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 6;

    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.vol.music;
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.vol.sfx;

    this.musicGain.connect(comp);
    this.sfxGain.connect(comp);
    comp.connect(this.master);
    this.master.connect(this.ctx.destination);

    // Reusable white noise buffer
    const len = this.ctx.sampleRate * 2;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // One soft, filtered noise bed. A slow oscillator adds gusts without
    // scheduling a stream of short-lived audio nodes on mobile.
    const bed = this.ctx.createBufferSource();
    bed.buffer = this.noiseBuf;
    bed.loop = true;
    const tone = this.ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 390;
    const gust = this.ctx.createOscillator(),
      depth = this.ctx.createGain();
    gust.frequency.value = 0.135;
    depth.gain.value = 153;
    gust.connect(depth).connect(tone.frequency);
    this.ambient = this.ctx.createGain();
    this.ambient.gain.value = 0;
    bed.connect(tone).connect(this.ambient).connect(this.sfxGain);
    bed.start();
    gust.start();
    this.updateAmbience();
    this.nextNote = this.ctx.currentTime + 0.1;
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    this.saveVol();
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.03);
    }
    this.syncButtons();
  }

  syncButtons() {
    const running = this.ctx && this.ctx.state === 'running';
    for (const b of [this.unmuteBtn, this.muteBtn]) {
      if (!b) continue;
      const enabled = !!running && !this.muted;
      if (b.dataset.enabled === String(enabled)) continue;
      b.dataset.enabled = String(enabled);
      b.innerHTML = icon(enabled ? 'audio' : 'mute');
      b.setAttribute('aria-label', enabled ? 'Mute sound' : 'Enable sound');
    }
  }

  updateAmbience() {
    const level = { workshop: 0.017, pad: 0.052, flight: 0.105, space: 0 }[this.mode];
    this.ambient?.gain.setTargetAtTime(level, this.ctx.currentTime, 0.27);
  }

  setMode(mode) {
    if (this.mode === mode) return;
    this.mode = mode;
    this.updateAmbience();
  }

  // Call every frame to drive nostalgic sequencer
  tick() {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;
    if (this.nextNote < now - 0.5) this.nextNote = now + 0.05;
    while (this.nextNote < now + 0.18) {
      this.scheduleNote(this.step, this.nextNote);
      const stepDur = this.mode === 'flight' ? 0.22 : this.mode === 'space' ? 0.42 : 0.32;
      this.nextNote += stepDur;
      this.step = (this.step + 1) % 16;
    }
  }

  scheduleNote(step, t) {
    // Warm childhood C-major / Am7 / Fmaj7 / G6 progression
    const chords = [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 392.0],
    ];
    const bar = Math.floor(step / 4) % 4;
    const noteIdx = step % 4;
    const freq = chords[bar][noteIdx] * (this.mode === 'space' ? 2 : 1);

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = this.mode === 'space' ? 'sine' : this.mode === 'flight' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, t);

    const peak = this.mode === 'space' ? 0.08 : 0.065;
    const decay = this.mode === 'space' ? 0.9 : 0.38;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);

    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(t);
    osc.stop(t + decay + 0.04);

    // Gentle bass root on beat 0
    if (noteIdx === 0) {
      const b = this.ctx.createOscillator();
      const bg = this.ctx.createGain();
      b.type = 'triangle';
      b.frequency.setValueAtTime(chords[bar][0] * 0.5, t);
      bg.gain.setValueAtTime(0.0001, t);
      bg.gain.linearRampToValueAtTime(0.08, t + 0.03);
      bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      b.connect(bg);
      bg.connect(this.musicGain);
      b.start(t);
      b.stop(t + 0.95);
    }
  }

  playTone(freq, dur = 0.12, type = 'triangle', gainVal = 0.22, slideTo = null) {
    if (!this.ensure() || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gainVal, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  playNoise(dur = 0.18, freq = 1200, gainVal = 0.25, q = 1.2) {
    if (!this.ensure() || this.muted || !this.noiseBuf) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(freq, t);
    flt.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainVal, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  sfxClick() {
    this.playTone(540, 0.06, 'triangle', 0.16, 760);
  }
  sfxSnap() {
    this.playTone(320, 0.08, 'square', 0.12, 620);
  }
  sfxCash() {
    this.playTone(880, 0.09, 'triangle', 0.2);
    setTimeout(() => this.playTone(1320, 0.18, 'triangle', 0.22), 70);
  }
  sfxPump(psiRatio) {
    this.playNoise(0.14, 700 + psiRatio * 1800, 0.28, 1.8);
    this.playTone(140 + psiRatio * 190, 0.09, 'sine', 0.14, 210 + psiRatio * 220);
  }
  sfxPop() {
    this.playTone(280, 0.14, 'sine', 0.35, 65);
    this.playNoise(0.22, 1600, 0.35, 0.8);
  }
  sfxChute() {
    this.playNoise(0.32, 600, 0.3, 0.7);
    this.playTone(420, 0.18, 'triangle', 0.16, 660);
  }
  sfxStage() {
    this.playTone(180, 0.15, 'sawtooth', 0.24, 90);
    this.playNoise(0.25, 900, 0.3, 1.0);
  }
  sfxCrash() {
    this.playNoise(0.55, 280, 0.5, 0.5);
    this.playTone(120, 0.4, 'sawtooth', 0.3, 35);
  }
  sfxPour() {
    this.playNoise(0.05, 2800, 0.08, 2.5);
  }

  startThrust(mode) {
    this.stopThrust();
    if (!this.ensure() || this.muted || !this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const flt = this.ctx.createBiquadFilter();
    flt.type = mode === 'water' ? 'bandpass' : 'lowpass';
    flt.frequency.value = mode === 'water' ? 1500 : 520;
    const g = this.ctx.createGain();
    g.gain.value = mode === 'water' ? 0.32 : 0.42;
    src.connect(flt);
    flt.connect(g);
    g.connect(this.sfxGain);
    src.start();
    this.thrustNode = src;
    this.thrustGain = g;
    this.thrustFilter = flt;
  }

  updateThrust(alt, burning) {
    if (!this.thrustGain || !this.ctx) return;
    const t = this.ctx.currentTime;
    const atmo = Math.max(0.18, 1 - alt / 75000);
    this.thrustGain.gain.setTargetAtTime(burning ? 0.38 * atmo : 0.0001, t, 0.06);
    if (this.thrustFilter) {
      this.thrustFilter.frequency.setTargetAtTime(burning ? 320 + atmo * 900 : 200, t, 0.08);
    }
  }

  stopThrust() {
    if (this.thrustNode) {
      try {
        this.thrustNode.stop();
      } catch {}
      this.thrustNode = null;
      this.thrustGain = null;
      this.thrustFilter = null;
    }
  }
}
