// Recorded voices: one pack of MP3 clips per chapter, fetched when the chapter starts.
import { audioSession } from '../../../audio-session.js';
import { Sound } from '../audio/index.js';
import { VOICE } from '../lines/voice.js';
import { assetUrl } from './assets.js';
import { T } from '../core/tuning.js';

// The colour of the sound over a clip, for shaping the lips: per frame [round, wide, hiss] in 0..1.
// Energy in three bands tells an "oo" from an "ee" from an "s". Brightness is judged against the clip's own
// range, so that a deep voice is not taken for one long "oo".
export function toneTrack(buf) {
  if (buf.tone || !buf.getChannelData) return buf.tone || null;
  const x = buf.getChannelData(0), sr = buf.sampleRate, n = Math.max(1, Math.round(sr / T.mouthHz)), m = Math.ceil(x.length / n);
  const a1 = 1 - Math.exp(-2 * Math.PI * 700 / sr), a2 = 1 - Math.exp(-2 * Math.PI * 2800 / sr);
  const out = new Float32Array(m * 3), bright = new Float32Array(m), hiss = new Float32Array(m), e = new Float32Array(m); let l1 = 0, l2 = 0;
  for (let i = 0; i < m; i++) {
    let lo = 0, mid = 0, hi = 0;
    for (let j = i * n, end = Math.min(x.length, j + n); j < end; j++) {
      const v = x[j]; l1 += (v - l1) * a1; l2 += (v - l2) * a2;
      const b = l2 - l1, c = v - l2; lo += l1 * l1; mid += b * b; hi += c * c;
    }
    e[i] = lo + mid + hi; bright[i] = Math.log((mid + 1e-9) / (lo + 1e-9)); hiss[i] = hi / (e[i] + 1e-9);
  }
  const top = Float32Array.from(e).sort()[Math.floor(m * 0.95)] || 1;
  const voiced = Array.from(bright).filter((_, i) => e[i] > top * 0.03 && hiss[i] < 0.3).sort((p, q) => p - q);
  const mid = voiced.length ? voiced[voiced.length >> 1] : -2.5;
  const spread = Math.min(1.2, Math.max(0.5, voiced.length ? (voiced[Math.floor(voiced.length * 0.85)] - voiced[Math.floor(voiced.length * 0.15)]) / 2 : 1));
  for (let i = 0; i < m; i++) {
    if (e[i] < top * 0.005) continue;
    const z = (bright[i] - mid) / spread, h = clamp01((hiss[i] - 0.15) / 0.35);
    out[i * 3] = clamp01((-z - 0.3) / 1.2) * (1 - h);
    out[i * 3 + 1] = clamp01((z - 0.3) / 1.2) * (1 - h);
    out[i * 3 + 2] = h;
  }
  return (buf.tone = out);
}
const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
export function toneAt(track, t, out = [0, 0, 0]) {
  const i = Math.floor((t + T.mouthLeadS) * T.mouthHz) * 3;
  if (!track || i < 0 || i + 2 >= track.length) { out[0] = out[1] = out[2] = 0; return out; }
  out[0] = track[i]; out[1] = track[i + 1]; out[2] = track[i + 2]; return out;
}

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

export const durations = ch => { const o = {}; for (const c of ['common', ch]) for (const [k, e] of Object.entries(VOICE[c]?.clips || {})) o[k] = e[2]; return o; };

export class Mixer {
  constructor(prefs) {
    this.prefs = prefs; this.c = null; this.sound = null; this.packs = new Map(); this.bufs = new Map(); this.cur = null; this.played = 0; this.want = { music: 'none', amb: 'none' }; this.tone = [0, 0, 0];
    this.session = audioSession({ muted: !!prefs.muted, connect: (c, out) => this.connect(c, out) });
  }
  connect(c, out) {
    this.c = c; const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(out);
    const bus = () => { const g = c.createGain(); g.connect(comp); return g; };
    this.vox = bus(); this.duck = bus(); const sub = () => { const g = c.createGain(); g.connect(this.duck); return g; };
    this.buses = { music: sub(), amb: sub(), sfx: bus() };
    this.apply();
    try { this.sound = new Sound(c, this.buses); this.sound.music(this.want.music); this.sound.ambience(this.want.amb); if (this.ch) this.sound.load?.(this.ch); } catch (e) { console.error(e); }
  }
  apply() {
    const p = this.prefs; this.session.mute(!!p.muted); if (!this.c) return;
    this.vox.gain.value = p.voice; this.buses.music.gain.value = p.music * 0.8; this.buses.amb.gain.value = p.sfx * 0.8; this.buses.sfx.gain.value = p.sfx;
  }
  get live() { return this.c?.state === 'running'; }
  sfx(n, o) { if (this.live && !this.prefs.muted) this.sound?.sfx(n, o); }
  music(id, o) { this.want.music = id; this.sound?.music(id, o); }
  loop(e) {
    const L = (this.loops ||= new Map()); let h = L.get(e.id);
    if (e.stop) { h?.stop(); L.delete(e.id); return; }
    if (!h) { if (!this.live || !this.sound?.loop) return; h = this.sound.loop(e.name, { vol: e.vol, rate: e.rate }); if (h) L.set(e.id, h); } else h.set?.(e.vol, e.rate);
  }
  stopLoops() { for (const h of this.loops?.values() || []) h.stop(); this.loops?.clear(); }
  ambience(id) { this.want.amb = id; this.sound?.ambience(id); }

  load(ch) {
    this.ch = ch; this.sound?.load?.(ch);
    for (const k of this.packs.keys()) if (k !== ch && k !== 'common') this.packs.delete(k);
    return Promise.race([Promise.all(['common', ch].map(c => this.pack(c))), new Promise(r => setTimeout(r, T.voiceWaitS * 1000))]);
  }
  pack(ch) {
    const v = VOICE[ch]; if (!v) return Promise.resolve(null);
    if (!this.packs.has(ch)) this.packs.set(ch, fetch(assetUrl(`voice/${ch}.mp3`).replace(/v=.*/, 'v=' + v.rev)).then(r => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
    return this.packs.get(ch);
  }
  find(key) { for (const c of [this.ch, 'common']) { const e = VOICE[c]?.clips[key]; if (e) return { c, e }; } return null; }
  decode(key) {
    if (this.bufs.has(key)) return this.bufs.get(key);
    const f = this.find(key); if (!f || !this.c) return Promise.resolve(null);
    const job = this.pack(f.c).then(d => d && new Promise((res, rej) => { this.c.decodeAudioData(d.slice(f.e[0], f.e[0] + f.e[1]), res, rej)?.catch?.(rej); })).catch(() => null);
    this.bufs.set(key, job); while (this.bufs.size > T.voiceCacheClips) this.bufs.delete(this.bufs.keys().next().value);
    return job;
  }
  warm(L) { if (L?.key && this.c) this.decode(L.key); }
  say(line) {
    // a line that is cut into may ring on for a moment
    if (this.cur) { const c = this.cur, rang = c.state === 'play' && this.c.currentTime - c.t0 >= c.line.dur - 0.02; if (rang) this.cur = null; else this.hush(line.L.cut ? 0.15 : T.voiceFadeS); }
    if (!this.live || this.prefs.muted || this.prefs.voice < 0.01 || !this.find(line.L.key)) return;
    const cur = this.cur = { line, state: 'wait', waited: 0, at: 0 };
    this.decode(line.L.key).then(buf => { if (this.cur !== cur) return; if (!buf) { this.cur = null; return; } cur.buf = buf; cur.mouth = mouthTrack(buf); cur.tone = toneTrack(buf); cur.state = 'ready'; if (!this.paused) this.start(cur); });
  }
  start(cur) {
    const s = this.c.createBufferSource(), g = this.c.createGain(), t = this.c.currentTime; s.buffer = cur.buf; s.connect(g).connect(this.vox);
    s.onended = () => { if (cur.src === s) { cur.src = null; cur.state = 'ended'; } };
    s.start(t, Math.min(cur.at, cur.buf.duration - 0.01)); Object.assign(cur, { src: s, g, t0: t - cur.at, state: 'play' }); if (!cur.at) this.played++;
  }
  halt(cur, fade = T.voiceFadeS) { const s = cur.src; if (!s) return; cur.src = null; const t = this.c.currentTime; cur.g.gain.setValueAtTime(1, t); cur.g.gain.linearRampToValueAtTime(0, t + fade); try { s.stop(t + fade + 0.01); } catch { /* done */ } }
  hush(fade) { if (this.cur) { this.halt(this.cur, fade); this.cur = null; } }
  // Keeps the simulation's line clock on the recording.
  clock(line, dt) {
    const c = this.cur; if (!c || c.line !== line) return dt;
    if (c.state === 'wait' || c.state === 'ready') { c.waited += dt; if (c.waited > 1.5) { this.hush(); return dt; } return 0; }
    if (c.state === 'ended') return Math.max(dt, line.dur - line.t + 0.001);
    if (!this.live) { this.hush(); return dt; }
    const at = this.c.currentTime - c.t0;
    if (at >= line.dur) return Math.max(dt, line.dur - line.t + 0.001); // the echo rings on
    return Math.max(0, at - line.t);
  }
  mouth(line) {
    const c = this.cur; if (!c || c.line !== line || c.state !== 'play') return null;
    const t = this.c.currentTime - c.t0; return { t, mouth: mouthAt(c.mouth, t), tone: toneAt(c.tone, t, this.tone) };
  }
  pause(on) {
    this.paused = on; const c = this.cur;
    if (c) { if (on && c.state === 'play') { c.at = this.c.currentTime - c.t0; this.halt(c); c.state = 'ready'; } else if (!on && c.state === 'ready') this.start(c); }
    this.sound?.pause?.(on);
  }
  update(dt, g) {
    if (!this.c) return;
    const talking = this.cur && this.cur.state === 'play';
    this.duckT = talking ? 0.5 : Math.max(0, (this.duckT || 0) - dt);
    const want = this.duckT > 0 ? T.duckK : 1; if (want !== this.duckV) { this.duckV = want; this.duck.gain.setTargetAtTime(want, this.c.currentTime, 0.15); }
    if (this.cur && g && g.line !== this.cur.line && this.cur.state !== 'play') this.cur = null;
    this.sound?.update?.(dt, g);
  }
}
