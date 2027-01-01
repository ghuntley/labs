// Maps game events to sounds and crossfades the soundtrack.
import { audioSession } from '../../audio-session.js';
import { BANK, RATE } from './synth.js';

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16];
const semi = n => 2 ** (n / 12);
// event -> [sound, volume, options]. `cap` is the caption for players who need one.
export function cue(e, w) {
  switch (e.type) {
    case 'dash': return ['dash', 0.6, { vary: 0.08 }];
    case 'stairs': return ['stairs', 0.6];
    case 'liftGo': return ['lift', 0.6];
    case 'ding': return ['ding', 0.55, { cap: 'Lift dings' }];
    case 'refuse': case 'denied': return ['refuse', 0.5];
    case 'dialog': return e.kind === 'saas' || e.kind === 'promoted' ? null : ['open', 0.5];
    case 'choose': return ['ui', 0.5];
    case 'read': return ['paper', 0.8];
    case 'hit': return [e.perfect ? 'perfect' : 'hit', 0.55, { rate: semi(PENTA[Math.min(7, (e.combo - 1) % 8)]) }];
    case 'miss': return ['miss', 0.5];
    case 'flow': return ['flow', 0.8, { duck: 0.6, cap: 'In the zone!' }];
    case 'built': return ['good', 0.7];
    case 'data': return ['data', 0.75, { duck: 0.4 }];
    case 'learn': return e.why === 'memory' ? null : ['learn', 0.6];
    case 'verified': case 'fixed': case 'fetch': case 'handover': case 'covered': case 'favorDone': return ['good', 0.55];
    case 'signed': return ['stamp', 0.8];
    case 'wrong': case 'exposed': return ['wrong', e.type === 'wrong' ? 0.7 : 0.4];
    case 'aff': return e.v > 0 ? ['heart', 0.45, { vary: 0.06 }] : ['bad', 0.35];
    case 'tier': return ['tier', 0.6];
    case 'pour': return ['pour', 0.6];
    case 'drink': case 'gift': return ['sip', 0.6];
    case 'soon': return ['ping', 0.6, { cap: `Reminder: ${e.title}` }];
    case 'ring': return ['ring', 0.45, { cap: 'Phone ringing: meeting started' }];
    case 'invite': return ['invite', 0.6, { cap: 'New meeting invite' }];
    case 'join': return ['open', 0.6];
    case 'prompt': return ['prompt', 0.4];
    case 'buzz': return ['buzzword', 0.6];
    case 'glare': return ['glare', 0.7, { cap: 'The organiser is looking at you' }];
    case 'caughtTyping': case 'caught': case 'lostBake': return ['wrong', 0.7];
    case 'dodgedGlare': case 'dodged': return ['dash', 0.5, { rate: 1.4 }];
    case 'meetEnd': return ['good', 0.4];
    case 'missed': case 'late': case 'rejected': return ['bad', 0.6];
    case 'ambushWarn': return ['ahem', 0.8, { cap: `“${e.text}”` }];
    case 'shipped': return [e.late ? 'stamp' : 'ship', 0.85, { duck: 1.2 }];
    case 'ready': return ['tier', 0.5, { at: 0.5 }];
    case 'promoted': return ['promote', 1, { duck: 3, also: 'cheer' }];
    case 'perk': return ['cash', 0.6];
    case 'vendor': return ['vendor', 0.8, { duck: 1, cap: 'Smooth jazz sting: a SaaS vendor arrived' }];
    case 'vendorOut': return ['poof', 0.8];
    case 'cancelled': return ['shred', 1, { duck: 2.2, cap: 'Paper shredder roars' }];
    case 'page': return ['page', 0.5, { streak: true }];
    case 'ticket': return ['ticket', 0.6];
    case 'fired': return ['fired', e.friend ? 0.7 : 0.4, { cap: 'Sad clarinet: someone left' }];
    case 'hired': return ['hired', 0.4];
    case 'assigned': return ['paper', 0.6];
    case 'night': return ['dayEnd', 0.7, { duck: 1.5 }];
    case 'day': return ['dayStart', 0.6];
    case 'over': return e.how === 'fired' ? ['lose', 0.9, { duck: 3 }] : e.how === 'won' ? null : ['dayEnd', 0.9, { duck: 2 }];
    case 'pip': return ['alarm', 0.5];
    case 'party': case 'incDone': return ['cheer', 0.7];
    case 'saved': case 'assist': case 'unblocked': case 'kudos': return ['tier', 0.5];
    case 'peerAsk': return e.own ? ['invite', 0.35] : null;
    case 'incident': return ['alarm', 0.3, { cap: `Alarm: ${e.name}` }];
    case 'helpInc': return ['hit', 0.5, { vary: 0.1 }];
    case 'gain': return e.kind === 'favors' && e.v > 0 ? ['cash', 0.5] : null;
    case 'speak': { if (e.id === 0) return null; const n = w?.npc?.(e.id); const v = n ? (n.role === 'ceo' ? 0 : (n.look % 5) + 1) : 3; return [`v${v}`, 0.32, { vary: 0.05 }]; }
  }
  return null;
}

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.bank = {}; this.songs = new Map(); this.asked = new Set(); this.want = null; this.early = []; this.lastI = {}; this.ends = {}; this.cur = null; this.streak = 0; this.streakT = 0;
    this.session = audioSession({ gain: 0.9, muted: !!prefs.muted, connect: (c, out) => this.connect(c, out) });
    try {
      this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = e => this.take(e.data); this.worker.onerror = () => { this.worker = null; };
      this.worker.postMessage({ bank: true });
    } catch { this.worker = null; }
  }
  take(d) {
    if (!this.ctx) { this.early.push(d); return; }
    if (d.song) {
      const b = this.ctx.createBuffer(2, d.ch[0].length, RATE); d.ch.forEach((c, i) => b.copyToChannel ? b.copyToChannel(c, i) : b.getChannelData(i).set(c));
      this.songs.set(d.song, b);
      for (const k of this.songs.keys()) if (this.songs.size > 4 && k !== d.song && k !== this.want && k !== this.cur?.id) { this.songs.delete(k); this.asked.delete(k); }
      this.sync();
    } else this.store(d.k, d.i, d.pcm);
  }
  store(k, i, pcm) { const b = this.ctx.createBuffer(1, pcm.length, RATE); b.getChannelData(0).set(pcm); (this.bank[k] ??= [])[i] = b; return b; }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(out);
    this.sfx = ctx.createGain(); this.sfx.connect(comp); this.mus = ctx.createGain(); this.mus.connect(comp); this.dk = ctx.createGain(); this.dk.connect(this.mus);
    this.mix(); for (const d of this.early.splice(0)) this.take(d); this.sync();
  }
  mix() {
    const p = this.prefs; this.session.mute(!!p.muted); if (!this.ctx) return;
    this.sfx.gain.setTargetAtTime(p.sfx * 0.8, this.ctx.currentTime, 0.02); this.mus.gain.setTargetAtTime(p.music * 0.55, this.ctx.currentTime, 0.05);
  }
  music(id) { if (id === this.want) return; this.want = id; this.sync(); }
  sync() {
    const id = this.want; if (!id) return;
    if (!this.songs.has(id)) { if (!this.asked.has(id) && this.worker) { this.asked.add(id); this.worker.postMessage({ song: id }); } return; }
    if (!this.ctx || this.cur?.id === id) return;
    const t = this.ctx.currentTime;
    if (this.cur) { const o = this.cur; o.g.gain.cancelScheduledValues(t); o.g.gain.setValueAtTime(o.g.gain.value, t); o.g.gain.linearRampToValueAtTime(0, t + 0.8); o.src.stop(t + 0.85); }
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain(); src.buffer = this.songs.get(id); src.loop = true;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.6); src.connect(g); g.connect(this.dk); src.start(); this.cur = { id, src, g };
  }
  get on() { return !!this.ctx && !this.prefs.muted && this.prefs.sfx > 0 && !document.hidden; }
  play(k, vol = 1, o = {}) {
    if (!this.on || !BANK[k]) return;
    const now = this.ctx.currentTime, live = (this.ends[k] = (this.ends[k] ?? []).filter(e => e > now));
    if (live.length >= 3) return;
    const list = [].concat(BANK[k]); let i = Math.floor(Math.random() * list.length); if (list.length > 1 && i === this.lastI[k]) i = (i + 1) % list.length; this.lastI[k] = i;
    const b = this.bank[k]?.[i] ?? this.store(k, i, list[i]());
    let rate = o.rate ?? 1;
    if (o.streak) { this.streak = now - this.streakT < 1.5 ? this.streak + 1 : 0; this.streakT = now; rate = semi(PENTA[Math.min(7, this.streak)]); }
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain(); src.buffer = b; src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * (o.vary ?? 0)); g.gain.value = vol;
    src.connect(g); g.connect(this.sfx); src.start(now + (o.at ?? 0)); live.push(now + b.duration);
    if (o.duck) { const G = this.dk.gain; G.cancelScheduledValues(now); G.setTargetAtTime(0.5, now, 0.03); G.setTargetAtTime(1, now + o.duck, 0.3); }
    if (o.also) this.play(o.also, vol * 0.6, { at: 0.4 });
  }
  event(e, w) { const c = cue(e, w); if (c) this.play(c[0], c[1], c[2]); return c; }
}
