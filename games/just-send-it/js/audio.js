// Playback: pooled one-shots, layered music and a wind bed.
import { audioSession } from '../../audio-session.js';
import { SR } from './synth.js';
import { STEMS, songInfo } from './music.js';
import { cuesFor, DUCK, CAPTIONS } from './cues.js';
import { T } from './tuning.js';

export class Sound {
  constructor({ muted = false, music = 0.7, sfx = 0.9, onCaption } = {}) {
    this.vol = { music, sfx }; this.muted = muted; this.onCaption = onCaption;
    this.bank = {}; this.tracks = {}; this.want = null; this.now = null; this.last = {}; this.live = {}; this.st = {}; this.asked = new Set(['menu']);
    this.level = { lead: 1, hype: 0, muffle: 0 };
    try {
      this.worker = new Worker(new URL('./studio.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = e => this.receive(e.data);
      this.worker.onerror = () => { this.worker = null; };
      this.worker.postMessage({ bank: true });
    } catch { this.worker = null; }
    this.session = audioSession({ muted, gain: 0.9, connect: (ctx, out) => this.connect(ctx, out) });
  }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(out);
    this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = this.vol.sfx; this.sfxBus.connect(comp);
    this.musicBus = ctx.createGain(); this.musicBus.gain.value = this.vol.music * 0.75; this.musicBus.connect(comp);
    this.duckBus = ctx.createGain(); this.duckBus.connect(this.musicBus);
    this.filter = ctx.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 18000; this.filter.connect(this.duckBus);
    // wind
    const nb = ctx.createBuffer(1, SR * 2, SR), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = nb; src.loop = true;
    this.windF = ctx.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 500; this.windF.Q.value = 0.8;
    this.wind = ctx.createGain(); this.wind.gain.value = 0; src.connect(this.windF).connect(this.wind).connect(this.sfxBus); src.start();
    for (const k in this.bank) this.bank[k] = this.bank[k].map(b => this.wrap(b));
    for (const k in this.tracks) for (const s in this.tracks[k]) this.tracks[k][s] = this.wrap(this.tracks[k][s]);
    if (this.want) this.startTrack();
  }
  wrap(x) {
    if (!this.ctx || !x || x.getChannelData) return x;
    const chs = Array.isArray(x) ? x : [x], b = this.ctx.createBuffer(chs.length, chs[0].length, SR);
    chs.forEach((c, i) => b.getChannelData(i).set(c));
    return b;
  }
  receive(m) {
    if (m.pcm) (this.bank[m.name] ??= [])[m.v] = this.wrap(m.pcm);
    else if (m.track) {
      if (!this.asked.has(m.track)) return;
      (this.tracks[m.track] ??= {})[m.stem] = this.wrap(m.ch);
      if (m.track === this.want && this.now?.name !== m.track) this.startTrack();
      else if (this.now?.name === m.track) this.addStem(m.stem);
    }
  }
  get running() { return this.ctx?.state === 'running'; }

  setMuted(m) { this.muted = m; this.session.mute(m); }
  setVolume(kind, v) { this.vol[kind] = v; if (this.ctx) (kind === 'music' ? this.musicBus : this.sfxBus).gain.setTargetAtTime(kind === 'music' ? v * 0.75 : v, this.ctx.currentTime, 0.05); }

  play(name, vol = 1, semi = 0, delay = 0, vary = true) {
    if (CAPTIONS[name] && this.onCaption) this.onCaption(CAPTIONS[name], name);
    const set = this.bank[name];
    if (!set || !this.running || this.muted) return;
    const now = this.ctx.currentTime;
    const rec = this.live[name] = (this.live[name] ?? []).filter(t => t > now);
    if (rec.length >= 4) return;
    let i = Math.floor(Math.random() * set.length);
    if (set.length > 1 && i === this.last[name]) i = (i + 1) % set.length;
    this.last[name] = i;
    const b = set[i] ?? set[0]; if (!b) return;
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = b;
    src.playbackRate.value = 2 ** (semi / 12) * (vary && set.length > 1 ? 0.95 + Math.random() * 0.1 : 1);
    g.gain.value = vol * (vary ? 0.92 + Math.random() * 0.08 : 1);
    src.connect(g).connect(this.sfxBus);
    src.start(now + delay);
    rec.push(now + delay + Math.min(0.25, b.duration));
    if (DUCK.has(name) && T.feel.duck) {
      const p = this.duckBus.gain, t = now + delay;
      p.cancelScheduledValues(t); p.setTargetAtTime(0.6, t, 0.02); p.setTargetAtTime(1, t + 0.3, 0.25);
    }
  }
  event(e) { for (const [n, v, s, d] of cuesFor(e, this.st)) this.play(n, v, s, d); }

  // ---- music
  preload(name) { if (name && !this.asked.has(name) && this.worker) { this.asked.add(name); this.worker.postMessage({ track: name }); } }
  music(name) {
    if (this.want === name) return;
    this.want = name;
    this.preload(name);
    this.stopTrack(0.6);
    // Keep at most the menu and two race tracks in memory.
    for (const k of [...this.asked]) if (k !== 'menu' && k !== name && k !== this.keep) { this.asked.delete(k); delete this.tracks[k]; }
    this.startTrack();
  }
  startTrack() {
    const name = this.want, tr = this.tracks[name];
    if (!this.ctx || !tr?.base || this.now?.name === name) return;
    const out = this.ctx.createGain(); out.gain.value = 0; out.gain.setTargetAtTime(1, this.ctx.currentTime, 0.15); out.connect(this.filter);
    this.now = { name, out, t0: this.ctx.currentTime + 0.05, stems: {}, info: songInfo(name) };
    for (const s of STEMS) if (tr[s]) this.addStem(s);
  }
  addStem(s) {
    const n = this.now, b = this.tracks[n.name][s];
    if (n.stems[s]) return;
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = b; src.loop = true; src.connect(g).connect(n.out);
    const t = Math.max(this.ctx.currentTime + 0.02, n.t0);
    g.gain.value = this.stemLevel(s);
    src.start(t, (t - n.t0) % b.duration);
    n.stems[s] = { src, g };
  }
  stemLevel(s) { return s === 'base' ? 1 : this.now?.name === 'menu' ? 0.9 : this.level[s]; }
  stopTrack(fade) {
    const n = this.now; if (!n) return;
    this.now = null;
    n.out.gain.setTargetAtTime(0, this.ctx.currentTime, fade / 3);
    for (const k in n.stems) n.stems[k].src.stop(this.ctx.currentTime + fade * 1.5);
  }
  // lead/hype 0..1 change on the next beat; muffle closes a low-pass at once.
  mix({ lead = 1, hype = 0, muffle = 0, wind = 0 }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, L = this.level;
    if (this.now && (lead !== L.lead || hype !== L.hype)) {
      L.lead = lead; L.hype = hype;
      const beat = 60 / this.now.info.bpm, next = this.now.t0 + Math.ceil((t - this.now.t0) / beat) * beat;
      for (const s of ['lead', 'hype']) this.now.stems[s]?.g.gain.setTargetAtTime(this.stemLevel(s), Math.max(t, next), s === 'hype' && hype ? 0.05 : 0.3);
    } else if (!this.now) { L.lead = lead; L.hype = hype; }
    if (muffle !== L.muffle) { L.muffle = muffle; this.filter.frequency.setTargetAtTime(muffle ? 18000 * (1 - muffle) ** 3 + 350 : 18000, t, 0.12); }
    if (Math.abs(wind - (this.windV ?? 0)) > 0.03) { this.windV = wind; this.wind.gain.setTargetAtTime(wind * 0.16, t, 0.15); this.windF.frequency.setTargetAtTime(350 + wind * 900, t, 0.2); }
  }
}
