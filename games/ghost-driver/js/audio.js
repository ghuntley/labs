// Web Audio playback: effects, engine loops, the layered score and voices.
import { audioSession } from '../../audio-session.js';
import { Cues, loopsFor } from './cues.js';

const STEMS = ['base', 'drums', 'bass', 'lead', 'rush'];
const LOOPS = ['engine', 'wind', 'siren', 'rush', 'skid', 'rotor', 'grind'];
const FIRST = ['uiMove', 'uiOk', 'uiBack', 'engine', 'wind', 'go', 'wisp', 'pass1', 'pass2', 'pass3', 'surge', 'vanish'];

export class Sound {
  constructor({ muted = false, music = 0.8, sfx = 0.8, voice = 0.9 } = {}) {
    this.vol = { music, sfx, voice };
    this.muted = muted;
    this.pcm = {}; this.bufs = {}; this.songs = {}; this.loops = {};
    this.want = null; this.cur = null; this.voices = 0;
    this.cues = new Cues();
    this.session = audioSession({ muted, gain: 0.9, connect: (ctx, out) => this.connect(ctx, out) });
  }
  get ready() { return !!this.ctx && this.ctx.state === 'running' && !this.muted; }

  prepare() {
    if (this.started) return;
    this.started = true;
    this.voiceData = fetch(new URL('../assets/voice.mp3', import.meta.url)).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
    this.meta = import('./synth.js').then(S => {
      this.S = S;
      const names = [...FIRST, ...Object.keys(S.SFX).filter(n => !FIRST.includes(n))];
      try {
        this.worker = new Worker(new URL('./studio.js', import.meta.url), { type: 'module' });
        this.worker.onmessage = e => this.receive(e.data);
        this.worker.onerror = () => { this.worker?.terminate(); this.worker = null; this.local(names); for (const k in this.songs) this.localSong(k); };
        this.worker.postMessage({ sfx: FIRST });
        for (const k in this.songs) this.worker.postMessage({ song: k });
        this.worker.postMessage({ sfx: names.slice(FIRST.length) });
      } catch { this.worker = null; this.local(names); for (const k in this.songs) this.localSong(k); }
      if (this.want) this.score(this.want);
    }).catch(() => {});
  }
  local(names) {
    const q = names.filter(n => !this.pcm[n] && !this.bufs[n]);
    const next = () => { const n = q.shift(); if (!n) return; this.receive({ sfx: n, pcm: this.S.SFX[n](), rate: this.S.SR }); setTimeout(next, 16); };
    next();
  }
  localSong(song) {
    const q = STEMS.filter(s => !this.songs[song]?.[s]);
    const next = () => { const s = q.shift(); if (!s) return; this.receive({ song, stem: s, ch: this.S.renderStem(song, s), rate: this.S.SR }); setTimeout(next, 50); };
    setTimeout(next, 50);
  }
  receive(d) {
    if (d.sfx) { this.pcm[d.sfx] = d; if (this.ctx) this.buffer(d.sfx); return; }
    const song = this.songs[d.song]; if (!song) return;
    song[d.stem] = d;
    if (this.want?.song === d.song) this.score(this.want);
  }
  toBuffer(ch, rate) {
    const b = this.ctx.createBuffer(ch.length, ch[0].length, rate);
    ch.forEach((c, i) => b.getChannelData(i).set(c));
    return b;
  }
  buffer(name) {
    if (this.bufs[name]) return this.bufs[name];
    const d = this.pcm[name];
    if (!d || !this.ctx) return null;
    this.bufs[name] = this.toBuffer([d.pcm], d.rate); delete this.pcm[name];
    if (LOOPS.includes(name)) {
      const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
      src.buffer = this.bufs[name]; src.loop = true; g.gain.value = 0;
      src.connect(g); g.connect(name === 'engine' ? this.engF : this.loopBus); src.start();
      this.loops[name] = { src, g };
    }
    return this.bufs[name];
  }

  connect(ctx, out) {
    this.ctx = ctx;
    this.prepare();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.25;
    comp.connect(out);
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    this.bus = { sfx: gain(this.level('sfx'), comp), music: gain(this.level('music'), comp), voice: gain(this.level('voice'), comp) };
    this.loopBus = gain(1, this.bus.sfx);
    this.engF = ctx.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.frequency.value = 1400; this.engF.connect(this.loopBus);
    this.duck = gain(1, this.bus.music);
    this.talk = gain(1, this.duck);
    this.musicF = ctx.createBiquadFilter(); this.musicF.type = 'lowpass'; this.musicF.frequency.value = 16000; this.musicF.Q.value = 0.9; this.musicF.connect(this.talk);
    for (const n of Object.keys(this.pcm)) this.buffer(n);
    this.voiceData.then(a => a && new Promise((ok, no) => ctx.decodeAudioData(a, ok, no))).then(b => { this.voiceBuf = b; }).catch(() => {});
    if (this.want) this.score(this.want);
  }
  level(k) { return this.vol[k] * { music: 0.75, sfx: 0.8, voice: 1.5 }[k]; }
  setMuted(m) { this.muted = m; this.session.mute(m); }
  setVolume(k, v) { this.vol[k] = v; if (this.ctx) this.bus[k].gain.setTargetAtTime(this.level(k), this.ctx.currentTime, 0.05); }

  play(name, gain = 1, rate = 1, pan = 0, duck = 0) {
    if (!this.ready || this.voices > 24) return;
    const b = this.buffer(name); if (!b) return;
    const ctx = this.ctx, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = b; src.playbackRate.value = rate; g.gain.value = gain; src.connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.bus.sfx); } else g.connect(this.bus.sfx);
    this.voices++; src.onended = () => { this.voices--; };
    src.start();
    if (duck) { const t = ctx.currentTime, d = this.duck.gain; d.cancelScheduledValues(t); d.setTargetAtTime(1 - 0.45 * duck, t, 0.02); d.setTargetAtTime(1, t + 0.3, 0.35); }
  }

  speak(l) {
    if (!this.ready || !this.voiceBuf || this.vol.voice <= 0) return;
    this.hush();
    const ctx = this.ctx, t = ctx.currentTime, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = this.voiceBuf; g.gain.value = l.who === 'n' ? 1 : 0.8;
    src.connect(g); g.connect(this.bus.voice);
    src.start(t, l.at, l.len);
    this.speaking = src;
    const d = this.talk.gain, depth = l.who === 'n' ? 0.55 : 0.75;
    d.cancelScheduledValues(t); d.setTargetAtTime(depth, t, 0.08); d.setTargetAtTime(1, t + l.len, 0.4);
  }
  hush() {
    if (this.speaking) { try { this.speaking.stop(); } catch { /* done */ } this.speaking = null; }
    if (this.talk) { const t = this.ctx.currentTime; this.talk.gain.cancelScheduledValues(t); this.talk.gain.setTargetAtTime(1, t, 0.2); }
  }

  update(g, events, dt) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const L = g ? loopsFor(g) : null;
    for (const k in this.loops) {
      const l = this.loops[k], v = L ? L[k] : null;
      l.g.gain.setTargetAtTime(v ? v[0] : 0, t, v ? 0.08 : 0.05);
      if (v) l.src.playbackRate.setTargetAtTime(v[1], t, 0.06);
    }
    if (!g) return;
    this.engF.frequency.setTargetAtTime(700 + g.p.v * 18, t, 0.1);
    for (const c of this.cues.frame(g, events, dt)) this.play(c.name, c.gain, c.rate * (0.75 + 0.25 * g.timeScale), c.pan, c.duck);
  }

  request(song) {
    if (this.songs[song]) return;
    this.prepare();
    // keep at most two songs in memory
    const old = Object.keys(this.songs).filter(k => k !== this.cur?.song);
    while (old.length > 1) delete this.songs[old.shift()];
    this.songs[song] = {};
    if (this.worker) this.worker.postMessage({ song }); else if (this.S) this.localSong(song);
  }

  score(s) {
    this.want = s;
    this.request(s.song);
    if (!this.ctx || !this.S) return;
    const ctx = this.ctx, t = ctx.currentTime, song = this.songs[s.song];
    if (this.cur && this.cur.song !== s.song && song.base) {
      const old = this.cur; this.cur = null;
      old.out.gain.setTargetAtTime(0, t, 0.5);
      for (const k in old.layers) old.layers[k].src.stop(t + 3);
    }
    if (!this.cur && song.base) {
      const out = ctx.createGain(); out.gain.value = 0; out.connect(this.musicF);
      this.cur = { song: s.song, out, layers: {}, t0: t + 0.05, level: -1, cut: -1 };
    }
    const c = this.cur; if (!c || c.song !== s.song) return;
    if (c.level !== s.level) { c.level = s.level; c.out.gain.setTargetAtTime(s.level, t, 0.3); }
    if (c.cut !== s.cut) { c.cut = s.cut; this.musicF.frequency.setTargetAtTime(s.cut, t, s.cut < 4000 ? 0.06 : 0.2); }
    for (const k of STEMS) {
      let L = c.layers[k];
      const v = (s[k] || 0) * this.S.STEM_GAIN[k];
      if (!L) {
        const d = song[k]; if (!d) continue;
        if (d.ch) song[k] = this.toBuffer(d.ch, d.rate);
        const src = ctx.createBufferSource(), g = ctx.createGain();
        src.buffer = song[k]; src.loop = true; g.gain.value = 0; src.connect(g); g.connect(c.out);
        // late stems join in phase
        const start = Math.max(c.t0, t + 0.02);
        src.start(start, (start - c.t0) % src.buffer.duration);
        L = c.layers[k] = { src, g, v: -1 };
        g.gain.setTargetAtTime(v, start, 0.15); L.v = v;
        continue;
      }
      if (L.v === v) continue;
      const up = v > L.v; L.v = v;
      // layers enter on the beat; the rush layer answers at once
      const grid = k === 'rush' ? 0.125 : k === 'lead' ? 1 : 0.5;
      const at = up ? c.t0 + Math.ceil(Math.max(0, t - c.t0) / grid) * grid : t;
      L.g.gain.cancelScheduledValues(t);
      L.g.gain.setTargetAtTime(v, at, up ? 0.05 : k === 'rush' ? 0.5 : 0.35);
    }
  }
}
