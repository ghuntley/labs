// Web Audio playback of the synthesized effects and layered score.
import { audioSession } from '../../audio-session.js';
import { Cues } from './cues.js';

export class Sound {
  constructor({ muted = false, music = 0.7, sfx = 0.9 } = {}) {
    this.vol = { music, sfx };
    this.muted = muted;
    this.pcm = {}; this.bufs = {}; this.songs = {}; this.want = null; this.cur = null;
    this.cues = new Cues();
    this.voices = 0;
    this.session = audioSession({ muted, gain: 0.9, connect: (ctx, out) => this.connect(ctx, out) });
    this.started = false;
  }

  // Begin synthesis early; playback still waits for a gesture.
  prepare() {
    if (this.started) return;
    this.started = true;
    try {
      this.worker = new Worker(new URL('./studio.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = e => this.receive(e.data);
      this.worker.onerror = () => { this.worker = null; this.fallback(); };
      this.worker.postMessage({ sfx: true });
    } catch { this.fallback(); }
  }
  async fallback() {
    if (this.fb) return;
    this.fb = import('./synth.js');
    const S = await this.fb;
    const names = Object.keys(S.SFX);
    const next = () => {
      const n = names.shift();
      if (!n) { for (const k in this.songs) if (this.songs[k] === 'pending') this.renderLocal(k); return; }
      if (!this.pcm[n] && !this.bufs[n]) this.receive({ sfx: n, pcm: S.SFX[n](), rate: S.SR });
      setTimeout(next, 0);
    };
    next();
  }
  async renderLocal(key) {
    const S = await this.fb, [song, tr] = key.split(':');
    setTimeout(() => this.receive({ song: key, ...S.renderSong(song, { transpose: +tr }) }), 50);
  }
  receive(d) {
    if (d.sfx) { this.pcm[d.sfx] = d; if (this.ctx) this.buffer(d.sfx); }
    if (d.song) { this.songs[d.song] = d; if (this.want) this.score(this.want); }
  }
  toBuffer(pcm, rate) { const b = this.ctx.createBuffer(1, pcm.length, rate); b.copyToChannel ? b.copyToChannel(pcm, 0) : b.getChannelData(0).set(pcm); return b; }
  buffer(name) {
    if (this.bufs[name]) return this.bufs[name];
    const d = this.pcm[name];
    if (!d || !this.ctx) return null;
    this.bufs[name] = this.toBuffer(d.pcm, d.rate);
    delete this.pcm[name];
    if (name === 'engine' || name === 'burner') this.loop(name);
    return this.bufs[name];
  }

  connect(ctx, out) {
    this.ctx = ctx;
    this.prepare();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    comp.connect(out);
    this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = this.vol.sfx; this.sfxBus.connect(comp);
    this.musicBus = ctx.createGain(); this.musicBus.gain.value = this.vol.music * 0.6; this.musicBus.connect(comp);
    this.duckBus = ctx.createGain(); this.duckBus.connect(this.musicBus);
    this.engFilter = ctx.createBiquadFilter(); this.engFilter.type = 'lowpass'; this.engFilter.frequency.value = 1200; this.engFilter.connect(this.sfxBus);
    this.loops = {};
    for (const n of Object.keys(this.pcm)) this.buffer(n);
    if (this.want) this.score(this.want);
  }
  loop(name) {
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = this.bufs[name]; src.loop = true; g.gain.value = 0;
    src.connect(g); g.connect(name === 'engine' ? this.engFilter : this.sfxBus); src.start();
    this.loops[name] = { src, g };
  }

  setMuted(m) { this.muted = m; this.session.mute(m); }
  setVolume(kind, v) {
    this.vol[kind] = v;
    if (!this.ctx) return;
    (kind === 'music' ? this.musicBus : this.sfxBus).gain.setTargetAtTime(kind === 'music' ? v * 0.6 : v, this.ctx.currentTime, 0.05);
  }

  play(name, gain = 1, rate = 1, pan = 0, duck = 0) {
    const ctx = this.ctx;
    if (!ctx || this.muted || ctx.state !== 'running') return;
    const b = this.buffer(name);
    if (!b || this.voices > 28) return;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = b; src.playbackRate.value = rate; g.gain.value = gain;
    src.connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.sfxBus); }
    else g.connect(this.sfxBus);
    this.voices++;
    src.onended = () => { this.voices--; };
    src.start();
    if (duck) {
      const t = ctx.currentTime, d = this.duckBus.gain;
      d.cancelScheduledValues(t); d.setTargetAtTime(1 - 0.5 * duck, t, 0.02); d.setTargetAtTime(1, t + 0.25, 0.3);
    }
  }

  // Per-frame game audio.
  update(g, events, dt, active = true) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const on = active && g && g.p.alive;
    const burn = on ? g.p.burn : 0, slow = g ? g.timeScale : 1;
    const E = this.loops.engine, B = this.loops.burner;
    if (E) {
      E.g.gain.setTargetAtTime(on ? 0.32 + burn * 0.1 : 0, t, 0.15);
      E.src.playbackRate.setTargetAtTime((0.9 + burn * 0.25 + (on ? Math.min(0.1, Math.abs(g.p.vx) / 500) : 0)) * (0.6 + 0.4 * slow), t, 0.2);
      this.engFilter.frequency.setTargetAtTime(900 + burn * 2500, t, 0.2);
    }
    if (B) B.g.gain.setTargetAtTime(burn * 0.4, t, 0.12);
    if (!g || !active) return;
    for (const c of this.cues.frame(g, events, dt)) this.play(c.name, c.gain, c.rate * (0.7 + 0.3 * slow), c.pan, c.duck);
  }

  request(song, tr = 0) {
    const key = `${song}:${tr}`;
    if (!this.songs[key]) {
      this.prepare();
      this.songs[key] = 'pending';
      if (this.worker) this.worker.postMessage({ song, tr, key }); else if (this.fb) this.renderLocal(key);
    }
    return key;
  }

  // Choose the score and layer levels. Layer changes land on bar lines.
  score(s) {
    this.want = s;
    if (!this.ctx) return;
    const key = this.request(s.song, s.tr || 0), song = this.songs[key], ctx = this.ctx, t = ctx.currentTime;
    if (this.cur && this.cur.key !== key) {
      const old = this.cur; this.cur = null;
      old.out.gain.setTargetAtTime(0, t, 0.4);
      for (const l of Object.values(old.layers)) l.src.stop(t + 2.5);
    }
    if (song === 'pending') return;
    if (!this.cur) {
      song.bufs ||= Object.fromEntries(Object.entries(song.stems).map(([k, v]) => [k, this.toBuffer(v, song.rate)]));
      song.stems = null;
      const out = ctx.createGain(); out.gain.value = 0; out.connect(this.duckBus);
      const layers = {};
      for (const [k, b] of Object.entries(song.bufs)) {
        const src = ctx.createBufferSource(), g = ctx.createGain();
        src.buffer = b; src.loop = true; g.gain.value = k === 'base' ? 1 : s[k] || 0;
        src.connect(g); g.connect(out); src.start(t + 0.05);
        layers[k] = { src, g, v: g.gain.value };
      }
      this.cur = { key, out, layers, t0: t + 0.05, bar: 240 / song.bpm, level: -1 };
      // keep memory bounded
      const keys = Object.keys(this.songs).filter(k => k !== key && this.songs[k] !== 'pending');
      while (keys.length > 2) delete this.songs[keys.shift()];
    }
    const c = this.cur, level = s.level ?? 1;
    if (level !== c.level) { c.level = level; c.out.gain.setTargetAtTime(level, t, level ? 0.3 : 0.15); }
    for (const k of ['drive', 'lead']) {
      const L = c.layers[k], v = s[k] || 0;
      if (L.v === v) continue;
      L.v = v;
      const next = c.t0 + Math.ceil((t - c.t0) / (c.bar / 2)) * (c.bar / 2);
      L.g.gain.cancelScheduledValues(t);
      L.g.gain.setTargetAtTime(v, Math.max(t, next - 0.05), v ? 0.08 : 0.5);
    }
  }
}
