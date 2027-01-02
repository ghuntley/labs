// Recorded voices. Each chapter is one pack of independent MP3 clips, fetched whole
// when the chapter is entered; only the clips about to be heard are decoded.
import { VOICES } from './lines.js';
import { CHAPTERS } from './story.js';
import { T } from './tuning.js';
import { toneTrack, toneAt } from './acting.js';

const index = new Map();
for (const c of CHAPTERS) {
  const pack = VOICES[c.id]; if (!pack) continue;
  for (const s of c.scenes) s.beats.forEach((b, i) => {
    const id = `${s.id}.${i}`;
    const make = k => {
      const e = pack.clips[id + k]; if (!e) return null;
      const turns = Array.isArray(e[3]) ? e[3] : [[0, e[3] ?? b.s ?? '']];
      const time = {};
      turns.forEach(([at, w], j) => { time[w] = (time[w] || 0) + ((turns[j + 1]?.[0] ?? e[2]) - at) + (w ? 1 : 0); });
      return { id: id + k, ch: c.id, off: e[0], len: e[1], dur: e[2], turns, lead: e[4] || '', who: Object.keys(time).sort((x, y) => time[y] - time[x])[0] };
    };
    index.set(b, !b.q ? make('') : { q: make('q'), r: b.quiz ? [make('a')] : b.opts.map((_, j) => make('r' + j)) });
  });
}

// The clip for a beat; `pick` chooses the reply to a question.
export function clipFor(b, pick = null) {
  const c = b && index.get(b); if (!c) return null;
  return b.q ? (pick === null || pick === undefined ? c.q : c.r[pick] || null) : c;
}
export const clipOfTalk = g => (g?.talk && g.line ? clipFor(g.line, g.talk.reply ? g.talk.pick : null) : null);
export const spokenS = b => clipFor(b)?.dur || 0;
// Who is heard `t` seconds into a clip ('' is the narrator).
export function speakerAt(c, t) { let who = c.turns[0][1]; for (const [at, w] of c.turns) if (t >= at - 0.05) who = w; return who; }
// The speaker a line is labelled with: the first character heard, or '' for pure narration.
export const labelOf = c => (c.turns.find(x => x[1]) || c.turns[0])[1];
export const hasVoices = ch => !!VOICES[ch];

// How far a mouth opens over a clip, 0..1 at `T.mouthHz`, from the loudness of its samples.
export function mouthTrack(buf) {
  if (buf.mouth || !buf.getChannelData) return buf.mouth || null;
  const x = buf.getChannelData(0), n = Math.max(1, Math.round(buf.sampleRate / T.mouthHz)), m = Math.ceil(x.length / n), e = new Float32Array(m);
  for (let i = 0; i < m; i++) {
    let s = 0, c = 0;
    for (let j = i * n, end = Math.min(x.length, j + n); j < end; j += 2) { s += x[j] * x[j]; c++; }
    e[i] = Math.sqrt(s / Math.max(1, c));
  }
  const top = Float32Array.from(e).sort()[Math.floor(m * 0.95)] || 1;
  for (let i = 0; i < m; i++) e[i] = Math.min(1, Math.max(0, (e[i] / top - 0.12) / 0.7));
  // deepen the dips between syllables so that the lips meet there
  const w = Math.round(T.mouthHz * 0.12), out = new Float32Array(m);
  for (let i = 0; i < m; i++) {
    let peak = 0; for (let j = Math.max(0, i - w); j <= Math.min(m - 1, i + w); j++) peak = Math.max(peak, e[j]);
    out[i] = peak > 0 ? e[i] * (0.35 + 0.65 * (e[i] / peak) ** 2) : 0;
  }
  return (buf.mouth = out);
}
// The mouth leads the sound a little, as lips do.
export function mouthAt(track, t) {
  if (!track || t < 0) return 0;
  const u = (t + T.mouthLeadS) * T.mouthHz, i = Math.floor(u);
  return i + 1 < track.length ? track[i] + (track[i + 1] - track[i]) * (u - i) : 0;
}

export class Voice {
  constructor(sound, prefs) {
    this.sound = sound; this.prefs = prefs; this.packs = new Map(); this.bufs = new Map();
    this.cur = null; this.token = 0; this.paused = false; this.played = 0; this.failed = 0;
  }
  get on() { return !this.prefs.muted && this.prefs.voice > 0.01; }
  get live() { return this.on && this.sound.c?.state === 'running'; }
  has(ch) { return !!this.packs.get(ch)?.data; }

  load(ch) {
    const v = VOICES[ch]; if (!v) return Promise.resolve(false);
    let p = this.packs.get(ch);
    if (!p) {
      p = { data: null }; this.packs.set(ch, p);
      p.job = fetch(new URL(`../assets/voice/${ch}.mp3?v=${v.rev}`, import.meta.url).href)
        .then(r => { if (!r.ok) throw new Error(ch); return r.arrayBuffer(); })
        .then(d => { p.data = d; return true; })
        .catch(() => { if (this.packs.get(ch) === p) this.packs.delete(ch); this.failed++; return false; });
    }
    return p.job;
  }
  // Wait for a chapter, but never hold the game up for long.
  ready(ch, s = T.voiceWaitS) { return Promise.race([this.load(ch), new Promise(r => setTimeout(() => r(false), s * 1000))]); }
  keep(...chs) {
    for (const k of this.packs.keys()) if (!chs.includes(k)) this.packs.delete(k);
    for (const [k, b] of this.bufs) if (!chs.includes(b.ch)) this.bufs.delete(k);
  }
  decode(c) {
    let b = this.bufs.get(c.id);
    if (b) { this.bufs.delete(c.id); this.bufs.set(c.id, b); return b.job; }
    b = { ch: c.ch };
    b.job = this.load(c.ch).then(ok => {
      const d = ok && this.packs.get(c.ch)?.data, ctx = this.sound.c;
      if (!d || !ctx) throw new Error('no audio');
      return new Promise((res, rej) => { ctx.decodeAudioData(d.slice(c.off, c.off + c.len), res, rej)?.catch?.(rej); });
    }).catch(() => { if (this.bufs.get(c.id) === b) this.bufs.delete(c.id); return null; });
    this.bufs.set(c.id, b);
    while (this.bufs.size > T.voiceCacheClips) this.bufs.delete(this.bufs.keys().next().value);
    return b.job;
  }
  warm(c) { if (c && this.on && this.sound.c && this.has(c.ch)) this.decode(c); }

  play(c, delay = 0, tag = 'line') {
    this.stop();
    if (!c || !this.on || !this.sound.c) return null;
    const cur = this.cur = { c, tag, state: 'loading', at: 0, t0: 0, buf: null, src: null, delay, endedAt: 0, waited: 0 };
    const tok = ++this.token;
    this.decode(c).then(buf => {
      if (tok !== this.token) return;
      if (!buf) { cur.state = 'lost'; return; }
      cur.buf = buf; cur.mouth = mouthTrack(buf); cur.tone = toneTrack(buf); cur.state = 'ready';
      if (!this.paused) this.start(cur, cur.delay);
    });
    return cur;
  }
  start(cur, delay = 0) {
    const ctx = this.sound.c, s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime + delay;
    s.buffer = cur.buf; s.connect(g).connect(this.sound.vox);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.015);
    s.onended = () => { if (cur.src === s) { cur.src = null; cur.state = 'ended'; cur.at = cur.buf.duration; cur.endedAt = ctx.currentTime; } };
    s.start(t, Math.min(cur.at, Math.max(0, cur.buf.duration - 0.01)));
    Object.assign(cur, { src: s, g, t0: t - cur.at, state: 'playing' });
    if (!cur.at) this.played++;
  }
  halt(cur) {
    const s = cur.src; if (!s) return;
    cur.src = null; const t = this.sound.c.currentTime;
    cur.g.gain.cancelScheduledValues(t); cur.g.gain.setValueAtTime(t < cur.t0 + cur.at ? 0 : 1, t); cur.g.gain.linearRampToValueAtTime(0, t + T.voiceFadeS);
    try { s.stop(t + T.voiceFadeS + 0.01); } catch { /* already stopped */ }
  }
  get time() { const c = this.cur; return !c ? 0 : c.state === 'playing' ? Math.max(0, this.sound.c.currentTime - c.t0) : c.at; }
  get busy() { return !!this.cur && (this.cur.state === 'loading' || this.cur.state === 'ready' || this.cur.state === 'playing'); }
  get speaking() { return this.cur?.state === 'playing'; }
  get since() { return this.cur?.state === 'ended' ? this.sound.c.currentTime - this.cur.endedAt : 0; }
  stop() { if (this.cur) this.halt(this.cur); this.cur = null; this.token++; }
  pause() {
    if (this.paused) return; this.paused = true;
    const c = this.cur; if (c?.state === 'playing') { c.at = this.time; c.delay = 0; this.halt(c); c.state = 'ready'; }
  }
  resume() {
    if (!this.paused) return; this.paused = false;
    const c = this.cur; if (!c) return;
    if (c.state === 'ready') this.start(c, c.delay); else if (c.state === 'ended') c.endedAt = this.sound.c.currentTime;
  }

  // ---------------------------------------------------------------- following a scene
  begin(g) { this.stop(); this.paused = false; this.g = g; this.key = null; this.fresh = true; this.duckT = 0; }
  end() { this.stop(); this.paused = false; this.g = null; this.key = null; this.sound.setVoice?.(false); }

  // Called once a frame after the simulation. Keeps the voice on whatever line is showing.
  // Returns true when the line has been heard and the dialogue should move on.
  follow(g, dt, { auto = true, hold = false, extra = 0 } = {}) {
    if (g !== this.g) this.begin(g);
    const k = g.talk, b = k ? g.line : g.bark;
    const c = g.failed ? null : k ? clipOfTalk(g) : clipFor(b);
    const key = c ? c.id : null;
    if (key !== this.key) {
      this.key = key;
      if (!c) this.stop();
      else {
        const delay = k ? (this.fresh ? T.voiceOpenS : k.reply ? (b.quiz ? T.voiceRightS : T.voiceLeadS) : k.i === 0 && k.at ? T.voiceVisitS : T.voiceLeadS) : 0;
        this.play(c, delay, k ? 'line' : 'bark');
        this.ahead(g);
      }
    } else if (c && !this.cur && this.live && k && k.t < T.voiceGraceS) this.play(c, T.voiceLeadS); // audio woke up late
    this.fresh = false;
    const cur = this.cur;
    if (cur) {
      if (!this.on) this.stop();
      else if (cur.state === 'loading' && (cur.waited += dt) > T.voiceWaitS) { this.stop(); }
      else if (cur.state === 'playing' && !this.live && (cur.waited += dt) > T.voiceGraceS) this.stop();
      else if (k && cur.tag === 'bark') cur.tag = 'line';
    }
    const now = this.cur, mine = now && c && now.c === c;
    g.holdBark = !!(mine && !k && this.busy);
    const at = mine && now.state === 'playing' ? this.sound.c.currentTime - now.t0 : -1;
    g.voice = mine ? { c, who: speakerAt(c, this.time), on: this.busy, t: this.time, mouth: mouthAt(now.mouth, at), tone: toneAt(now.tone, at, this.tone ||= [0, 0, 0]) } : null;
    this.duckT = this.busy ? 0.6 : Math.max(0, this.duckT - dt);
    this.sound.setVoice?.(this.duckT > 0);
    if (!auto || hold || !k || !mine || now.state !== 'ended' || (b.q && !k.reply)) return false;
    const last = !k.beats.slice(k.i + 1).some(x => x.t || x.q);
    return this.since > (last ? T.voiceEndGapS : T.voiceGapS) + extra;
  }
  // Decode what is likely to be heard next.
  ahead(g) {
    const k = g.talk;
    if (k) {
      const b = g.line;
      if (b.q && !k.reply) (b.quiz ? [0] : b.opts.map((_, i) => i)).forEach(i => this.warm(clipFor(b, i)));
      else this.warm(clipFor(k.beats.slice(k.i + 1).find(x => x.t || x.q)));
    } else this.warm(clipFor(g.barks[0] || g.script?.[g.told] || g.choices?.[0]));
  }
}
