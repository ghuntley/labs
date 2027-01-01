// Playback: maps simulation events to sounds and crossfades the soundtrack.
import { audioSession } from '../../audio-session.js';
import { BANK, RATE } from './synth.js';
import { T } from './tuning.js';

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
const semis = n => 2 ** (n / 12);

// event → [sound, volume, opts]. Shared with offline capture.
export function cue(e, mine) {
  const q = mine ? 1 : 0.3;
  switch (e.type) {
    case 'jump': return mine && ['jump', 0.5, { vary: 0.05 }];
    case 'doubleJump': return mine && ['jump2', 0.5];
    case 'land': return mine && e.v > 500 && ['land', 0.5, { vary: 0.1 }];
    case 'kick': return ['kick', 0.6 * q, { vary: 0.08 }];
    case 'beep': return [e.horn ? 'honk' : 'beep', (e.horn ? 0.6 : 0.55) * q];
    case 'refuse': case 'noZap': return mine && ['refuse', 0.6];
    case 'bonk': return ['bonk', 0.7 * q, { vary: 0.06 }];
    case 'wallBonk': return mine && ['knock', 0.4];
    case 'steer': return ['steer', 0.6 * (mine ? 1 : 0.5)];
    case 'nag': return ['tick', 0.8];
    case 'resist': return ['resist', 0.6];
    case 'hack': return ['hack', 0.6 * q];
    case 'press': return ['press', 0.7];
    case 'choose': return ['click', 0.5];
    case 'arrive': return ['arrive', 0.6];
    case 'trained': return mine && [e.steered === false ? 'yes' : 'good', 0.65, { duck: 0.5 }];
    case 'learned': return ['learn', 0.6, { at: 0.35 }];
    case 'eat': return [e.kind === 'gold' ? 'good' : 'eat', 0.65 * q, { vary: 0.08, also: e.caught && mine && e.kind !== 'gold' ? ['catch', 0.45, { rate: semis(SCALE[Math.min(7, (e.p?.combo ?? 0) % 8)]) }] : null }];
    case 'pickup': return mine && (e.kind === 'coin' ? ['coin', 0.4, { rate: semis(SCALE[(e.p?.picks ?? 0) % 6]) }] : ['power', 0.6]);
    case 'zap': return mine && ['power', 0.35];
    case 'bop': return ['bop', 0.6 * q, { rate: semis(SCALE[Math.min(7, (e.n ?? 1) - 1)]) }];
    case 'ballPop': return ['pop', 0.5];
    case 'boot': return ['knock', 0.5 * q];
    case 'poop': return ['poop', 0.7 * q, { vary: 0.08 }];
    case 'rocket': return ['zoom', 0.4];
    case 'explode': return ['boom', 0.8, { duck: 0.5 }];
    case 'splat': return [e.kind === 'fly' ? 'pop' : 'splat', 0.75, { vary: 0.1 }];
    case 'splatter': return ['splat', 0.4, { rate: 0.8 }];
    case 'stun': return ['stun', 0.5];
    case 'pestIn': return ['spawn', 0.45];
    case 'shoved': return ['bonk', 0.8, { rate: 1.3 }];
    case 'hurt': return mine ? ['hurt', 0.75, { duck: 0.4 }] : null;
    case 'ward': case 'blocked': return ['catch', 0.5];
    case 'faint': return mine && ['faint', 0.8, { duck: 1.5 }];
    case 'waveWarn': return ['waveWarn', 0.6];
    case 'waveGo': return ['wave', 0.7];
    case 'swept': return ['splash', 0.8 * q];
    case 'hop': case 'surf': case 'dodge': return mine && ['yes', 0.35, { rate: 1.2 }];
    case 'needleWarn': case 'pokeWarn': case 'glitchWarn': return ['warn', 0.55];
    case 'dropWarn': return ['tick', 0.9];
    case 'flyAim': return ['tick', 0.9, { rate: 0.7 }];
    case 'needle': return ['needle', 0.7];
    case 'poke': return ['thud', 0.9, { duck: 0.3 }];
    case 'drop': return ['knock', 0.7, { rate: 0.7 }];
    case 'glitchZap': return ['zap', 0.6];
    case 'shakeWarn': return ['warn', 0.6, { rate: 0.75 }];
    case 'shakeGo': return ['rattle', 0.8];
    case 'mult': return mine && ['mult', 0.5, { rate: semis(SCALE[Math.min(7, e.mult)]) }];
    case 'goal': return ['goal', 0.6, { at: 0.15 }];
    case 'zoomies': case 'party': return ['zoom', 0.7, { duck: 0.6, also: ['cheer', 0.5] }];
    case 'busted': return ['busted', 0.8, { duck: 1.2 }];
    case 'lookWarn': return ['ahem', 0.9];
    case 'look': return ['warn', 0.5, { rate: 0.6 }];
    case 'dadStir': return ['creak', 0.9];
    case 'trickNew': return ['arrive', 0.6, { rate: 1.3 }];
    case 'trickDone': return ['cheer', 0.75, { also: ['good', 0.5] }];
    case 'trickFail': return ['aww', 0.7];
    case 'goldIn': return ['learn', 0.45];
    case 'dayEnd': return ['win', 0.8, { duck: 1.8 }];
    case 'lesson': return ['yes', 0.3];
    case 'say': return ['v_' + (e.who === 'crowd' ? 'tank' : e.who), 0.5, { vary: 0.04, at: 0.05 }];
  }
  return null;
}

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.bank = {}; this.songs = new Map(); this.asked = new Set(); this.want = -1; this.pending = []; this.last = {}; this.voices = {}; this.playing = null;
    this.session = audioSession({ gain: 0.9, muted: !!prefs.muted, connect: (c, m) => this.connect(c, m) });
    try {
      this.worker = new Worker(new URL('./studio.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = e => this.receive(e.data);
      this.worker.onerror = () => { this.worker?.terminate(); this.worker = null; };
      this.worker.postMessage({ bank: true });
    } catch { this.worker = null; }
  }
  receive(d) {
    if (!this.ctx) { this.pending.push(d); return; }
    if (d.song != null) {
      const b = this.ctx.createBuffer(2, d.ch[0].length, RATE);
      d.ch.forEach((c, i) => b.getChannelData(i).set(c));
      this.songs.set(d.song, b);
      for (const k of this.songs.keys()) if (this.songs.size > 3 && k !== d.song && k !== this.want && k !== 0) { this.songs.delete(k); this.asked.delete(k); }
      this.sync();
    } else this.store(d.k, d.i, d.pcm);
  }
  store(k, i, pcm) { const b = this.ctx.createBuffer(1, pcm.length, RATE); b.getChannelData(0).set(pcm); (this.bank[k] ??= [])[i] = b; return b; }
  connect(ctx, master) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2; comp.connect(master);
    this.sfx = ctx.createGain(); this.sfx.connect(comp);
    this.mus = ctx.createGain(); this.mus.connect(comp);
    this.duckG = ctx.createGain(); this.duckG.connect(this.mus);
    this.mix();
    for (const d of this.pending.splice(0)) this.receive(d);
    this.sync();
  }
  mix() {
    const p = this.prefs; this.session.mute(!!p.muted);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sfx.gain.setTargetAtTime(p.sfx * 0.8, t, 0.02);
    this.mus.gain.setTargetAtTime(p.music * 0.5 * (this.hushed ? 0.4 : 1), t, 0.1);
  }
  hush(on) { if (this.hushed !== on) { this.hushed = on; this.mix(); } }
  ask(i) { if (i >= 0 && !this.asked.has(i) && this.worker) { this.asked.add(i); this.worker.postMessage({ song: i }); } }
  music(i) { if (i === this.want) return; this.want = i; this.ask(i); this.sync(); }
  sync() {
    if (!this.ctx || this.playing?.id === this.want) return;
    const b = this.songs.get(this.want); if (!b) { this.ask(this.want); return; }
    const t = this.ctx.currentTime;
    if (this.playing) { const o = this.playing; o.g.gain.cancelScheduledValues(t); o.g.gain.setValueAtTime(o.g.gain.value, t); o.g.gain.linearRampToValueAtTime(0, t + 0.6); o.src.stop(t + 0.65); }
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = b; src.loop = true; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.5);
    src.connect(g).connect(this.duckG); src.start();
    this.playing = { id: this.want, src, g };
  }
  duck(sec) {
    const g = this.duckG.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t); g.setTargetAtTime(10 ** (-T.duckDb / 20), t, 0.02); g.setTargetAtTime(1, t + sec, 0.25);
  }
  get live() { return !!this.ctx && !this.prefs.muted && this.prefs.sfx > 0 && !document.hidden; }
  play(k, vol = 1, { rate = 1, vary = 0, at = 0, pan = 0, duck = 0 } = {}) {
    if (!this.live || !BANK[k]) return;
    const now = this.ctx.currentTime, v = (this.voices[k] = (this.voices[k] ?? []).filter(e => e > now));
    if (v.length >= 3 || (v.length && now - (this['t' + k] ?? 0) < 0.03)) return;
    this['t' + k] = now;
    const list = [].concat(BANK[k]); let i = Math.floor(Math.random() * list.length);
    if (list.length > 1 && i === this.last[k]) i = (i + 1) % list.length;
    this.last[k] = i;
    const b = this.bank[k]?.[i] ?? this.store(k, i, list[i]());
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = b; src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary); g.gain.value = vol;
    let out = src.connect(g);
    if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; out = out.connect(p); }
    out.connect(this.sfx); src.start(now + at); v.push(now + at + b.duration);
    if (duck) this.duck(duck);
  }
  event(e, mine, W = 960) {
    if (!this.live) return;
    const c = cue(e, mine); if (!c) return;
    const [k, vol, o = {}] = c, x = e.x ?? e.p?.x;
    this.play(k, vol, { ...o, pan: x == null ? 0 : Math.max(-0.6, Math.min(0.6, (x / W - 0.5) * 1.1)) });
    if (o.also) this.play(o.also[0], o.also[1], o.also[2]);
  }
}
