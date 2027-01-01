import { audioSession } from '../../audio-session.js';
import { BANK, RATE } from './synth.js';
import { MRATE } from './music.js';
import { T } from './tuning.js';

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19];

export class Sound {
  constructor(prefs) {
    this.prefs = prefs;
    this.bank = {};
    this.songs = new Map();
    this.want = 0;
    this.asked = new Set();
    this.last = {};
    this.voices = {};
    this.session = audioSession({ gain: 0.9, muted: prefs.muted, connect: (c, m) => this.connect(c, m) });
    // Synthesis can start before any gesture; playback cannot.
    try {
      this.worker = new Worker(new URL('./studio.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = e => this.receive(e.data);
      this.worker.onerror = () => { this.worker?.terminate(); this.worker = null; };
      this.pending = [];
      this.worker.postMessage({ bank: true });
      this.ask(0);
    } catch { this.worker = null; this.pending = []; }
  }

  receive(d) {
    if (d.bankDone) { this.bankDone = true; return; }
    if (!this.ctx) { this.pending.push(d); return; }
    if (d.song !== undefined) {
      const b = this.ctx.createBuffer(2, d.ch[0].length, MRATE);
      d.ch.forEach((c, i) => b.getChannelData(i).set(c));
      this.songs.set(d.song, b);
      if (this.songs.size > 3) for (const k of this.songs.keys()) if (k !== d.song && k !== this.playing?.id && k !== 4) { this.songs.delete(k); this.asked.delete(k); break; }
      this.syncMusic();
    } else this.store(d.k, d.i, d.many, d.pcm);
  }
  store(k, i, many, pcm) {
    const b = this.ctx.createBuffer(1, pcm.length, RATE);
    b.getChannelData(0).set(pcm);
    if (many) (this.bank[k] ??= [])[i] = b; else this.bank[k] = b;
    return b;
  }
  get(k, i) {
    const def = BANK[k];
    if (Array.isArray(def)) {
      if (i === undefined) {
        const have = this.bank[k];
        const ready = have ? have.map((b, j) => (b ? j : -1)).filter(j => j >= 0) : [];
        if (ready.length > 1 || (ready.length && this.worker && !this.bankDone)) {
          do i = ready[(Math.random() * ready.length) | 0]; while (ready.length > 1 && i === this.last[k]);
          this.last[k] = i;
        } else i = (Math.random() * Math.min(def.length, 3)) | 0;
      }
      return this.bank[k]?.[i] ?? this.store(k, i, true, def[i]());
    }
    return this.bank[k] ?? this.store(k, 0, false, def());
  }

  connect(ctx, master) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
    comp.connect(master);
    this.sfx = ctx.createGain(); this.sfx.connect(comp);
    this.musicBus = ctx.createGain(); this.musicBus.connect(comp);
    this.duckBus = ctx.createGain(); this.duckBus.connect(this.musicBus);
    this.mix();
    for (const d of this.pending.splice(0)) this.receive(d);
    this.syncMusic();
  }

  mix() {
    const p = this.prefs;
    this.session.mute(!!p.muted);
    if (!this.ctx) return;
    this.sfx.gain.setTargetAtTime(p.sfx, this.ctx.currentTime, 0.02);
    this.musicBus.gain.setTargetAtTime(p.music * 0.55 * (this.hushed ? 0.35 : 1), this.ctx.currentTime, 0.08);
  }
  hush(on) { this.hushed = on; this.mix(); }

  ask(i) {
    if (this.asked.has(i)) return;
    this.asked.add(i);
    if (this.worker) this.worker.postMessage({ song: i });
  }
  music(i) {
    if (this.want === i && this.playing?.id === i) return;
    this.want = i;
    this.ask(i);
    this.syncMusic();
  }
  syncMusic() {
    if (!this.ctx || this.playing?.id === this.want) return;
    const b = this.songs.get(this.want);
    if (!b) { this.ask(this.want); return; }
    const t = this.ctx.currentTime, fade = this.want === 4 || this.playing?.id === 4 ? 0.25 : 1.0;
    if (this.playing) {
      const old = this.playing;
      old.g.gain.cancelScheduledValues(t); old.g.gain.setValueAtTime(old.g.gain.value, t); old.g.gain.linearRampToValueAtTime(0, t + fade);
      old.src.stop(t + fade + 0.05);
    }
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = b; src.loop = true;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + fade);
    src.connect(g).connect(this.duckBus);
    src.start();
    this.playing = { id: this.want, src, g };
  }
  duck(sec = 0.35) {
    if (!this.ctx) return;
    const g = this.duckBus.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(10 ** (-T.duckDb / 20), t, 0.02);
    g.setTargetAtTime(1, t + sec, 0.25);
  }

  get live() { return this.ctx && !this.prefs.muted && this.prefs.sfx > 0 && !document.hidden; }

  play(k, { vol = 1, rate = 1, vary = 0, at = 0, i, pan = 0, max = 4 } = {}) {
    if (!this.live) return null;
    const now = this.ctx.currentTime;
    const v = (this.voices[k] = (this.voices[k] ?? []).filter(e => e > now));
    if (v.length >= max) return null;
    const b = this.get(k, i), src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = b;
    src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary);
    g.gain.value = vol;
    let out = src.connect(g);
    if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; out = out.connect(p); }
    out.connect(this.sfx);
    src.start(now + at);
    v.push(now + at + Math.min(0.4, b.duration / rate));
    return src;
  }

  rip(on, voice = 1, fire = false) {
    if (this.loop) {
      const { src, g } = this.loop, t = this.ctx.currentTime;
      g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.03); src.stop(t + 0.2);
      this.loop = null;
    }
    if (!on || !this.live) return;
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain(), b = this.get('rips');
    src.buffer = b; src.loop = true;
    const t = this.ctx.currentTime, r = voice * (fire ? 0.8 : 1);
    src.playbackRate.setValueAtTime(r * 1.15, t);
    src.playbackRate.linearRampToValueAtTime(r * 0.92, t + 1.5);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.75, t + 0.04);
    src.connect(g).connect(this.sfx);
    src.start(t, Math.random() * 1.5);
    this.loop = { src, g };
  }

  // Map a simulation event for the local bird to sound.
  event(e, mine, voice = 1) {
    if (!this.live) { if (mine && this.loop && (e.type === 'ripEnd' || e.type === 'crash')) this.rip(false); return; }
    if (!mine) {
      if (e.type === 'toot' && Math.random() < 0.3) this.play('toots', { vol: 0.13, rate: 1.1, vary: 0.2, max: 2, pan: 0.2 });
      else if (e.type === 'crash') this.play('squawks', { vol: 0.18, vary: 0.2, max: 1 });
      else if (e.type === 'gassed') this.play('cough', { vol: 0.3, vary: 0.15, max: 1 });
      return;
    }
    const P = (k, o) => this.play(k, o);
    switch (e.type) {
      case 'toot': P('toots', { vol: 0.62, rate: voice * (e.b.inferno > 0 ? 0.75 : 1), vary: 0.08, max: 3 }); break;
      case 'ripStart': P('ripStart', { vol: 0.7, rate: voice }); this.rip(true, voice, e.b.inferno > 0); this.duck(0.6); break;
      case 'ripEnd': this.rip(false); P('ripEnds', { vol: 0.55, rate: voice, vary: 0.06 }); break;
      case 'empty': P('squeak', { vol: 0.5, vary: 0.1 }); break;
      case 'bean': P('bean', { vol: 0.32, rate: 2 ** (PENTA[Math.min(e.chain, PENTA.length - 1)] / 12) }); break;
      case 'feast': P('feast', { vol: 0.6 }); break;
      case 'cake': P('feast', { vol: 0.5 }); P('perfect', { vol: 0.5, at: 0.1 }); break;
      case 'gate': P('gate', { vol: 0.22 }); break;
      case 'perfect': P('perfect', { vol: 0.3 }); break;
      case 'shave': P('shave', { vol: 0.5, vary: 0.08 }); break;
      case 'mult': P('mult', { vol: 0.4, rate: 1 + (e.mult - 2) * 0.06 }); break;
      case 'multLost': P('multLost', { vol: 0.3 }); break;
      case 'snob': P('gasps', { vol: 0.5, vary: 0.12, at: 0.06, max: 2 }); break;
      case 'freshened': P('swat', { vol: 0.6, rate: 0.7 }); P('cough', { vol: 0.5, at: 0.1 }); break;
      case 'swat': P('swat', { vol: 0.5, vary: 0.1 }); break;
      case 'smash': P('smash', { vol: 0.8, vary: 0.08 }); this.duck(); break;
      case 'boom': P('boom', { vol: 0.95, vary: 0.05 }); this.duck(0.8); break;
      case 'wreck': P('boom', { vol: 0.6, rate: 1.3, vary: 0.1, max: 2 }); P('smash', { vol: 0.5 }); break;
      case 'inferno': P('inferno', { vol: 0.8 }); this.duck(0.6); break;
      case 'infernoWarn': for (let i = 0; i < 3; i++) P('count', { vol: 0.25, at: i * 0.5, rate: 1.5 }); break;
      case 'fizz': P('fizz', { vol: 0.6 }); break;
      case 'shieldPop': P('pop', { vol: 0.8 }); break;
      case 'gold': P('gold', { vol: 0.6 }); this.duck(); break;
      case 'nudge': case 'bonk': case 'bounce': P('nudge', { vol: 0.35, max: 1 }); break;
      case 'gassed': P('cough', { vol: 0.8 }); this.duck(); break;
      case 'dust': P('cough', { vol: 0.45, rate: 1.25 }); P('mult', { vol: 0.4, at: 0.1 }); break;
      case 'crash': this.rip(false); P('bonk', { vol: 0.9 }); P('squawks', { vol: 0.5, rate: voice, at: 0.05 }); this.duck(0.8); break;
      case 'land': P('thud', { vol: 0.7 }); break;
      case 'respawn': P('respawn', { vol: 0.4 }); break;
    }
  }
}
