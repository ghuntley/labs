// Recorded voices. Each chapter is one pack of separately encoded clips, fetched when the chapter opens.
import { T } from '../core/tuning.js';
import { lineKey, envelope } from '../core/voice.js';
import { VOICES } from './voice-index.js';

const REV = 'f764a348'; // set by tests/project-hail-mary/stamp.mjs
const url = id => new URL(`../assets/voice/${id}.bin?v=${REV}`, import.meta.url).href;
const HZ = 30;
let WHERE = null;
/** The pack holding a line, for lines spoken outside their chapter. */
export const packOf = (who, text) => (WHERE ||= new Map(Object.entries(VOICES).flatMap(([id, m]) => Object.keys(m).map(k => [k, id])))).get(lineKey(who, text));

export class Voices {
  constructor(sound) {
    this.sound = sound; this.packs = new Map(); this.ready = new Set(); this.clips = new Map(); this.id = null; this.cur = null; this.held = false; this.played = 0;
  }
  get on() { const s = this.sound; return !s.muted && s.vol.voice > 0 && !s.log; }
  /** Can a line be heard? The context appears on the first gesture and may still be waking. */
  get live() { return this.on && !!this.sound.ctx && this.sound.ctx.state !== 'closed'; }

  load(id) {
    if (!VOICES[id]) return Promise.resolve(null);
    if (!this.packs.has(id)) {
      this.packs.set(id, fetch(url(id)).then(r => { if (!r.ok) throw new Error(id); return r.arrayBuffer(); }).then(b => { this.ready.add(id); return b; }).catch(() => { this.packs.delete(id); return null; }));
      // hold on to this chapter and its neighbours only
      for (const k of this.packs.keys()) if (this.packs.size > 4 && k !== this.id && k !== 'crew') { this.packs.delete(k); this.ready.delete(k); for (const c of this.clips.keys()) if (c.startsWith(k + '/')) this.clips.delete(c); }
    }
    return this.packs.get(id);
  }
  /** Open a chapter's pack and start fetching the one after it. */
  open(id, next) {
    this.id = id;
    if (!this.on) { this.next = next; return Promise.resolve(null); }
    const p = this.load(id); this.next = next;
    if (next) p.then(() => { if (this.id === id) this.load(next); });
    return p;
  }
  entry(who, text, id = this.id) { const key = lineKey(who, text); if (!VOICES[id]?.[key]) id = packOf(who, text); const e = VOICES[id]?.[key]; return e ? { id, key, off: e[0], len: e[1], dur: e[2] / 1000, mood: e[3] || '' } : null; }
  clip(e) {
    const k = e.id + '/' + e.key;
    if (!this.clips.has(k)) {
      if (this.clips.size > 24) this.clips.delete(this.clips.keys().next().value);
      this.clips.set(k, this.load(e.id).then(buf => {
        const ctx = this.sound.ctx; if (!buf || !ctx) throw new Error('no audio');
        return new Promise((res, rej) => ctx.decodeAudioData(buf.slice(e.off, e.off + e.len), res, rej));
      }).then(buf => ({ buf, env: envelope(buf.getChannelData(0), buf.sampleRate, HZ) })).catch(() => { this.clips.delete(k); return null; }));
    }
    return this.clips.get(k);
  }
  warm(who, text) { const e = this.live && this.entry(who, text); if (e) this.clip(e); }

  /** Speak a line. Returns a handle, or null when there is nothing to hear. */
  say(who, text, o = {}) {
    this.stop();
    const e = this.entry(who, text, o.id || this.id);
    if (!e || !this.live) return null;
    const h = this.cur = { ...e, state: 'wait', at: 0, pos: 0, gain: o.gain ?? 1, aside: !!o.aside };
    document.body.dataset.voice = 'wait';
    this.clip(e).then(c => {
      if (this.cur !== h) return;
      if (!c) { this.end(h, 'lost'); return; }
      clearTimeout(h.timer);
      h.clip = c; h.dur = c.buf.duration; this.played++;
      document.body.dataset.voiced = String(this.played);
      if (this.held && !h.aside) { h.state = 'held'; document.body.dataset.voice = 'held'; } else this.run(h);
    });
    h.timer = setTimeout(() => { if (h.state === 'wait') this.end(h, 'lost'); }, (this.ready.has(e.id) ? T.voiceWaitS : T.voiceLoadS) * 1000);
    return h;
  }
  run(h) {
    const ctx = this.sound.ctx, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = h.clip.buf; g.gain.value = h.gain; src.connect(g); g.connect(this.sound.voiceBus);
    h.src = src; h.g = g; h.at = ctx.currentTime - h.pos; h.state = 'play';
    src.onended = () => { if (h.src === src && h.state === 'play') this.end(h, 'done'); };
    src.start(0, Math.min(h.pos, h.dur));
    document.body.dataset.voice = 'play'; this.sound.hush(true);
    this.watch(h, src);
  }
  /** A silenced or interrupted context must not hold the story up. */
  watch(h, src) {
    clearTimeout(h.timer);
    h.timer = setTimeout(() => {
      if (h.src !== src || h.state !== 'play') return;
      if (this.sound.ctx.state !== 'running' && !document.hidden) return this.end(h, 'lost');
      this.watch(h, src);
    }, T.voiceWaitS * 1000);
  }
  cut(h) {
    if (!h.src) return;
    clearTimeout(h.timer);
    const t = this.sound.ctx.currentTime, src = h.src; h.src = null;
    h.g.gain.setTargetAtTime(0, t, T.voiceCutS / 3); src.stop(t + T.voiceCutS);
  }
  end(h, state) {
    clearTimeout(h.timer); this.cut(h); h.state = state;
    if (this.cur === h) { this.cur = null; document.body.dataset.voice = ''; this.sound.hush(false); }
  }
  stop() { if (this.cur) this.end(this.cur, 'stopped'); }
  hold(on) {
    if (on === this.held) return; this.held = on;
    const h = this.cur; if (!h || h.aside) return;
    if (on && h.state === 'play') { h.pos = this.time(h); h.state = 'held'; this.cut(h); document.body.dataset.voice = 'held'; this.sound.hush(false); }
    else if (!on && h.state === 'held') this.run(h);
  }
  time(h) { return h.state === 'play' ? Math.max(0, this.sound.ctx.currentTime - h.at) : h.pos; }
  busy(h) { return !!h && (h.state === 'play' || h.state === 'held' || h.state === 'wait'); }
  /** What an actor needs to mouth a line. */
  handle(h) {
    if (!h) return null;
    return { dur: h.dur, key: h.key, pack: h.id, mood: h.mood, time: () => this.time(h), level: () => this.level(h), done: () => !this.busy(h),
      env: () => h.clip?.env || null, pcm: () => (h.clip ? { data: h.clip.buf.getChannelData(0), rate: h.clip.buf.sampleRate } : null) };
  }
  level(h) { return h?.state === 'play' ? h.clip.env[Math.floor(this.time(h) * HZ)] || 0 : 0; }
}
