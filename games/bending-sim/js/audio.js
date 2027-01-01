// Web Audio output: one-shots, looping beds and layered adaptive music.
import { audioSession } from '../../audio-session.js';
import { SFX, renderSfx, renderSong, streakRate, SONGS } from './synth.js';
import { F } from './tuning.js';

const SR = 32000, MSR = 24000;
export const TITLE_SONG = SONGS.length - 1;

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.bufs = new Map(); this.songs = new Map(); this.asked = new Set();
    this.want = TITLE_SONG; this.cur = null; this.levels = { calm: 1, war: 0, soar: 0 };
    this.last = {}; this.beds = {}; this.bedWant = {}; this.voices = 0; this.streak = 0; this.streakAt = 0; this.variant = {};
    this.session = audioSession({ connect: (c, out) => this.connect(c, out), muted: !!prefs.muted, gain: 0.9 });
  }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(out);
    this.sfx = ctx.createGain(); this.sfx.connect(comp);
    this.mus = ctx.createGain(); this.duckG = ctx.createGain(); this.mus.connect(this.duckG); this.duckG.connect(comp);
    this.apply();
    try {
      this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data }) => { if (data.key) { if (!this.bufs.has(data.key)) this.bufs.set(data.key, this.buffer([data.d], SR)); } else this.loaded(data.song, data.stems); };
      this.worker.onerror = () => { this.worker = null; this.asked.clear(); this.song(this.want); };
      this.worker.postMessage({ song: this.want, sr: MSR }); this.asked.add(this.want);
      this.worker.postMessage({ sfx: true, sr: SR });
    } catch { this.worker = null; this.song(this.want); }
  }
  apply() {
    this.session.mute(!!this.prefs.muted);
    if (!this.ctx) return;
    this.sfx.gain.value = this.prefs.sfx ?? 0.8; this.mus.gain.value = (this.prefs.music ?? 0.6) * 0.8;
  }
  buffer(chs, sr) { const b = this.ctx.createBuffer(chs.length, chs[0].length, sr); chs.forEach((c, i) => b.getChannelData(i).set(c)); return b; }
  get(name, v = 0) {
    const k = name + v; let b = this.bufs.get(k);
    if (!b) { b = this.buffer([renderSfx(name, v, SR)], SR); this.bufs.set(k, b); }
    return b;
  }
  get live() { return this.ctx && !this.prefs.muted && this.ctx.state !== 'closed'; }
  play(name, gain = 1, { pan = 0, rate = 1, gap = 0.04, vary = true } = {}) {
    if (!this.live || !SFX[name]) return;
    const now = this.ctx.currentTime;
    if (now - (this.last[name] ?? -9) < gap || this.voices > 24) return;
    this.last[name] = now;
    const n = SFX[name][0], v = this.variant[name] = ((this.variant[name] ?? 0) + 1 + ((Math.random() * (n - 1)) | 0)) % n;
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = this.get(name, v); src.playbackRate.value = rate * (vary && n > 1 ? 0.94 + Math.random() * 0.12 : 1); g.gain.value = gain;
    src.connect(g);
    if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(this.sfx); } else g.connect(this.sfx);
    this.voices++; src.onended = () => this.voices--;
    src.start();
  }
  cue(c, pan = 0, gain = 1) { if (!c) return; this.play(c[0], c[1] * gain, { pan, gap: c[2] }); if (c[3]) this.duck(); }
  // Rising pentatonic note for chains of kills and reactions.
  chime(gain = 0.35) {
    if (!this.live) return;
    const now = this.ctx.currentTime;
    this.streak = now - this.streakAt < F.streakResetS * 2 ? this.streak + 1 : 0; this.streakAt = now;
    this.play('chime', gain, { rate: F.on.streakPitch ? streakRate(this.streak % 8) * 0.75 : 0.75, gap: 0.07 });
  }
  duck(depth = 0.5, hold = 0.5) {
    if (!this.ctx || !F.on.ducking) return;
    const g = this.duckG.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t); g.setTargetAtTime(depth, t, 0.03); g.setTargetAtTime(1, t + hold, 0.4);
  }
  bed(name, level) {
    if (!this.ctx) return;
    let b = this.beds[name];
    if (!b) {
      if (level < 0.01) return;
      const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
      src.buffer = this.get(name); src.loop = true; g.gain.value = 0; src.connect(g); g.connect(this.sfx); src.start(0, Math.random());
      b = this.beds[name] = { g, v: 0 };
    }
    if (Math.abs(b.v - level) > 0.02 || (level === 0 && b.v !== 0)) { b.v = level; b.g.gain.setTargetAtTime(level, this.ctx.currentTime, 0.12); }
  }
  quiet() { for (const k in this.beds) this.bed(k, 0); }

  song(i) {
    this.want = i;
    if (!this.ctx || this.cur?.i === i) return;
    if (this.songs.has(i)) return this.startSong(i);
    if (this.asked.has(i)) return;
    this.asked.add(i);
    if (this.worker) this.worker.postMessage({ song: i, sr: MSR });
    else setTimeout(() => this.loaded(i, renderSong(i, MSR)), 50);
  }
  loaded(i, stems) {
    if (this.songs.size > 2) for (const k of this.songs.keys()) if (k !== this.cur?.i && k !== TITLE_SONG) { this.songs.delete(k); this.asked.delete(k); break; }
    this.songs.set(i, Object.fromEntries(Object.entries(stems).map(([k, ch]) => [k, this.buffer(ch, MSR)])));
    if (i === this.want) this.startSong(i);
  }
  startSong(i) {
    const t = this.ctx.currentTime;
    if (this.cur) for (const s of Object.values(this.cur.stems)) { s.g.gain.setTargetAtTime(0, t, 0.4); s.src.stop(t + 2); }
    const stems = {};
    for (const [k, b] of Object.entries(this.songs.get(i))) {
      const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
      src.buffer = b; src.loop = true; g.gain.value = 0; g.gain.setTargetAtTime(this.levels[k], t, 0.5);
      src.connect(g); g.connect(this.mus); src.start(t + 0.05); stems[k] = { src, g };
    }
    this.cur = { i, stems, t0: t + 0.05 };
  }
  // Layers change on the next beat boundary-ish, with a slow fade.
  mix(levels) {
    for (const k in levels) {
      if (Math.abs((this.levels[k] ?? 0) - levels[k]) < 0.05) continue;
      this.levels[k] = levels[k];
      const s = this.cur?.stems[k]; if (!s) continue;
      const beat = 60 / SONGS[this.cur.i].bpm, now = this.ctx.currentTime, at = this.cur.t0 + Math.ceil((now - this.cur.t0) / beat) * beat;
      s.g.gain.setTargetAtTime(levels[k], at, 0.6);
    }
  }
}
