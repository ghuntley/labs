// Pre-recorded voices. Each chapter has one pack in voice/: a JSON index and
// one compressed clip per line. Only the current chapter is held in memory,
// and only a few clips are decoded at a time.
import { T } from './tuning.js';
import { hash } from './util.js';

const REV = 'c665f3ac';
export const packName = id => `voice/${id.replace('.', '-')}.bin`;
export const packUrl = id => `${packName(id)}?v=${REV}`;
export const lineKey = (who, text) => hash(`${who}|${text}`).toString(36);

// Every spoken line of a chapter, in reading order: [who, text, kind, beat].
export function spoken(ch) {
  const out = [['', `${ch.title}. ${ch.blurb}`, 'card', -1]];
  const add = (lines, kind, bi) => {
    for (const l of lines ?? []) {
      if (Array.isArray(l)) out.push([l[0], l[1], kind, bi]);
      else { out.push(['', l.q, 'ask', bi]); for (const o of l.o) add(o[1], 'reply', bi); }
    }
  };
  ch.beats.forEach((b, bi) => { add(b.say, 'say', bi); add(b.barks, 'bark', bi); for (const t of b.tasks ?? []) add(t.say, 'task', bi); add(b.after, 'after', bi); });
  return out;
}

// Layout: 'COV1', u32 header length, JSON { key: [offset, bytes, seconds, mood] }, clips.
export function parseVoices(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x31564f43) throw new Error('bad voice pack');
  const n = dv.getUint32(4, true), index = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n)));
  return { index, clip: k => { const e = index[k]; return e && buf.slice(8 + n + e[0], 8 + n + e[0] + e[1]); } };
}

const fetchPack = id => fetch(packUrl(id)).then(r => { if (!r.ok) throw new Error(`voice ${id}: ${r.status}`); return r.arrayBuffer(); }).then(parseVoices);

// Loudness of a clip 50 times a second, 0..1, for moving the speaker's mouth.
const ENV_HZ = 50;
export function envelope(buf) {
  if (buf.env) return buf.env;
  const d = buf.getChannelData?.(0); if (!d) return (buf.env = new Float32Array(0));
  const n = Math.max(1, Math.round(buf.sampleRate / ENV_HZ)), env = new Float32Array(Math.ceil(d.length / n)); let top = 1e-4;
  for (let i = 0; i < env.length; i++) { let s = 0; const a = i * n, b = Math.min(d.length, a + n); for (let k = a; k < b; k += 2) s += d[k] * d[k]; env[i] = Math.sqrt(s / Math.max(1, (b - a) / 2)); if (env[i] > top) top = env[i]; }
  for (let i = 0; i < env.length; i++) env[i] = Math.min(1, Math.max(0, (env[i] / top - 0.12) * 1.6));
  return (buf.env = env);
}

export class Voice {
  constructor(sound, prefs, load = fetchPack) {
    this.sound = sound; this.prefs = prefs; this.load = load;
    this.id = null; this.pack = null; this.pending = null; this.bufs = new Map(); this.cur = null; this.played = 0; this.state = 'idle';
  }
  get on() { return !this.off && this.prefs.voice > 0 && !this.prefs.muted; }
  get audible() { return this.on && this.sound.ctx?.state === 'running'; }
  get status() { return this.cur ? (this.cur.paused ? 'paused' : this.cur.src ? 'speaking' : 'waiting') : this.state; }

  // Fetches the next chapter's pack ahead of time.
  ahead(id) { if (this.on && id && id !== this.id && this.next?.id !== id) this.next = { id, p: this.load(id).catch(() => null) }; }
  open(id) {
    if (this.id === id && this.pending) return this.pending;
    this.stop(); this.id = id; this.pack = null; this.bufs.clear(); this.state = 'loading';
    const early = this.next?.id === id ? this.next.p.then(k => k ?? this.load(id)) : this.load(id); this.next = null;
    const p = this.pending = early.then(pack => { if (this.pending === p) { this.pack = pack; this.state = 'ready'; } return pack; })
      .catch(() => { if (this.pending === p) { this.pending = null; this.state = 'missing'; } return null; });
    return p;
  }
  close() { this.stop(); this.id = null; this.pack = null; this.pending = null; this.bufs.clear(); this.state = 'idle'; }

  entry(who, text) { return this.pack?.index[lineKey(who, text)] ?? null; }
  mood(who, text) { return this.entry(who, text)?.[3] ?? ''; }
  length(who, text) { return this.entry(who, text)?.[2] ?? 0; }

  decode(k) {
    if (!this.bufs.has(k)) {
      const ctx = this.sound.ctx, bytes = this.pack?.clip(k);
      if (!ctx || !bytes) return Promise.resolve(null);
      this.bufs.set(k, new Promise((res, rej) => ctx.decodeAudioData(bytes, res, rej)).catch(() => null));
      if (this.bufs.size > 6) this.bufs.delete(this.bufs.keys().next().value);
    }
    return this.bufs.get(k);
  }
  warm(line) { if (line && this.pack && this.audible) this.decode(Array.isArray(line) ? lineKey(line[0], line[1]) : lineKey('', line.q)); }

  // Starts a line. Returns a handle, or null when the line will stay silent.
  say(who, text) {
    this.stop();
    const ctx = this.sound.ctx;
    if (ctx?.state === 'running') this.asleep = false;
    if (!this.on || !ctx || !this.pending || (ctx.state !== 'running' && (this.asleep || ctx.state === 'closed'))) return null;
    const k = lineKey(who, text);
    if (this.pack && !this.pack.index[k]) return null;
    const h = this.cur = { k, src: null, buf: null, at: 0, t0: 0, done: false, failed: false, paused: false, waited: 0 };
    // Sound may still be waking from the first tap.
    const waking = ctx.state === 'running' ? this.pending : Promise.all([this.pending, Promise.resolve(ctx.resume?.()).catch(() => {})]).then(([p]) => (ctx.state === 'running' ? p : null));
    waking.then(p => (p && this.cur === h ? this.decode(k) : null)).then(buf => {
      if (this.cur !== h) return;
      if (!buf) { this.end(h, true); return; }
      h.buf = buf; if (!h.paused) this.start(h);
    });
    return h;
  }
  start(h) {
    const ctx = this.sound.ctx, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = h.buf; src.connect(g).connect(this.sound.vox);
    h.src = src; h.g = g; h.t0 = ctx.currentTime - h.at;
    src.onended = () => { if (h.src === src) this.end(h); };
    src.start(0, h.at); this.sound.hold?.(true);
  }
  halt(h) {
    const src = h.src; if (!src) return; h.src = null;
    const t = this.sound.ctx.currentTime; h.at = Math.min(h.buf.duration, t - h.t0);
    h.g.gain.setTargetAtTime(0, t, T.voiceFadeS / 3); src.stop(t + T.voiceFadeS);
  }
  end(h, failed = false) {
    if (this.cur !== h) return;
    this.halt(h); h.done = true; h.failed = failed; if (!failed && h.buf) this.played++;
    this.cur = null; this.sound.hold?.(false);
  }
  stop() { if (this.cur) { const h = this.cur; this.halt(h); h.done = true; h.cut = true; this.cur = null; this.sound.hold?.(false); } }
  pause() { const h = this.cur; if (h && !h.paused) { h.paused = true; this.halt(h); this.sound.hold?.(false); } }
  resume() { const h = this.cur; if (h?.paused) { h.paused = false; if (h.buf) { if (h.at >= h.buf.duration - 0.05) this.end(h); else this.start(h); } } }
  // Seconds into the line, and a guard against a clip that never arrives.
  // How open the speaker's mouth is now, or null when no voice is carrying the line.
  mouth(h) { if (!h || h.failed || h.cut) return null; if (!h.src) return 0; const e = envelope(h.buf); return e[Math.floor(this.time(h) * ENV_HZ) + 1] ?? 0; }
  time(h) { return !h ? 0 : h.src ? this.sound.ctx.currentTime - h.t0 : h.at; }
  tick(dt) {
    const h = this.cur; if (!h || h.paused) return;
    if (!this.on) { this.end(h, true); return; }
    if (h.src || (h.waited += dt) <= T.voiceWaitS) return;
    this.asleep = this.sound.ctx.state !== 'running'; this.end(h, true);
  }
}
