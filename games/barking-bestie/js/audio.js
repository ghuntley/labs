import { audioSession } from '../../audio-session.js';
import { BANK, RATE } from './synth.js';
import { cue } from './cues.js';
import { F } from './tuning.js';

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
export class Sound {
  constructor(prefs) {
    Object.assign(this, { prefs, bank: {}, songs: new Map(), asked: new Set(), want: null, early: [], lastI: {}, ends: {}, cur: null, streak: 0, streakT: 0, lastDeny: 0 });
    this.session = audioSession({ gain: 0.9, muted: !!prefs.muted, connect: (c, out) => this.connect(c, out) });
    try { this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); this.worker.onmessage = e => this.take(e.data); this.worker.onerror = () => { this.worker = null; }; this.worker.postMessage({ bank: true }); } catch { this.worker = null; }
  }
  take(d) {
    if (!this.ctx) { this.early.push(d); return; }
    if (!d.song) return void this.store(d.k, d.i, d.pcm);
    const b = this.ctx.createBuffer(2, d.ch[0].length, RATE); d.ch.forEach((c, i) => b.getChannelData(i).set(c));
    this.songs.set(d.song, b);
    for (const k of this.songs.keys()) if (this.songs.size > 4 && k !== d.song && k !== this.want && k !== this.cur?.id) { this.songs.delete(k); this.asked.delete(k); }
    this.sync();
  }
  store(k, i, pcm) { const b = this.ctx.createBuffer(1, pcm.length, RATE); b.getChannelData(0).set(pcm); (this.bank[k] ??= [])[i] = b; return b; }
  connect(ctx, out) {
    this.ctx = ctx; const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 4; comp.connect(out);
    this.sfx = ctx.createGain(); this.sfx.connect(comp); this.mus = ctx.createGain(); this.mus.connect(comp); this.dk = ctx.createGain(); this.dk.connect(this.mus);
    this.mix(); for (const d of this.early.splice(0)) this.take(d); this.sync();
  }
  mix() { const p = this.prefs; this.session.mute(!!p.muted); if (!this.ctx) return; this.sfx.gain.setTargetAtTime(p.sfx * 0.8, this.ctx.currentTime, 0.02); this.mus.gain.setTargetAtTime(p.music * 0.5, this.ctx.currentTime, 0.05); }
  music(id) { if (id === this.want) return; this.want = id; this.sync(); }
  prepare(id, now) { if (this.worker && !this.asked.has(id) && !this.songs.has(id)) { this.asked.add(id); this.worker.postMessage({ song: id, now: !!now }); } }
  sync() {
    const id = this.want; if (!id) return;
    if (!this.songs.has(id)) return this.prepare(id, true);
    if (!this.ctx || this.cur?.id === id) return;
    const t = this.ctx.currentTime, fd = id === 'frenzy' || id === 'boss' ? 0.4 : F.musicFadeSec;
    if (this.cur) { const o = this.cur; o.g.gain.cancelScheduledValues(t); o.g.gain.setValueAtTime(o.g.gain.value, t); o.g.gain.linearRampToValueAtTime(0, t + fd); o.src.stop(t + fd + 0.05); }
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain(); src.buffer = this.songs.get(id); src.loop = true;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + fd); src.connect(g); g.connect(this.dk); src.start(); this.cur = { id, src, g };
  }
  get on() { return !!this.ctx && !this.prefs.muted && this.prefs.sfx > 0 && !document.hidden; }
  play(k, vol = 1, o = {}) {
    if (!this.on || !BANK[k]) return;
    const now = this.ctx.currentTime, live = (this.ends[k] = (this.ends[k] ?? []).filter(e => e > now));
    if (live.length >= F.maxVoices) return;
    if (k === 'deny') { if (now - this.lastDeny < 0.25) return; this.lastDeny = now; }
    const list = [].concat(BANK[k]); let i = Math.floor(Math.random() * list.length); if (list.length > 1 && i === this.lastI[k]) i = (i + 1) % list.length; this.lastI[k] = i;
    const b = this.bank[k]?.[i] ?? this.store(k, i, list[i]());
    let rate = o.rate ?? 1;
    if (o.streak) { this.streak = now - this.streakT < F.streakResetSec * 3 ? this.streak + 1 : 0; this.streakT = now; rate = 2 ** (SCALE[this.streak % 8] / 12) * 0.8; }
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain(); src.buffer = b; src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * (o.vary ?? 0)); g.gain.value = vol;
    src.connect(g); g.connect(this.sfx); src.start(now + (o.at ?? 0)); live.push(now + b.duration / rate);
    if (o.duck) { const G = this.dk.gain, lv = 10 ** (-F.duckDb / 20); G.cancelScheduledValues(now); G.setTargetAtTime(lv, now, 0.03); G.setTargetAtTime(1, now + o.duck, F.duckSec); }
    if (o.also) this.play(o.also, vol * 0.7, { at: o.alsoAt ?? 0 });
  }
  event(e, g) { const c = cue(e, g); if (c) this.play(c[0], c[1], c[2]); return c; }
}
