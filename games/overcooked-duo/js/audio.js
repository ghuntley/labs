// Web Audio output: one-shot effects and two-layer adaptive music.
import { audioSession } from '../../audio-session.js';
import { renderSfx, renderSong, SONGS } from './synth.js';
import { FX } from '../core/tuning.js';

const SR = 32000;
export const MENU_SONG = 6;
const VARY = new Set(['take', 'put', 'chop', 'scrub', 'clink', 'clank', 'step', 'dash', 'throw', 'plop']);

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.buf = new Map(); this.songs = new Map(); this.asked = new Set();
    this.want = MENU_SONG; this.cur = null; this.intensity = 0; this.level = 1; this.voices = {}; this.last = {}; this.rate = 1;
    this.session = audioSession({ connect: (ctx, out) => this.connect(ctx, out), muted: !!prefs.muted, gain: 0.9 });
  }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    comp.connect(out);
    this.sfx = ctx.createGain(); this.sfx.connect(comp);
    this.music = ctx.createGain(); this.duckG = ctx.createGain(); this.music.connect(this.duckG); this.duckG.connect(comp);
    this.apply();
    try {
      this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data }) => { if (data.sfx) { if (!this.buf.has(data.sfx)) this.buf.set(data.sfx, this.toBuf([data.d], SR)); } else this.loaded(data.song, data.stems, SR); };
      this.worker.onerror = () => { this.worker = null; this.asked.clear(); this.song(this.want); };
    } catch { this.worker = null; }
    this.song(this.want);
    this.worker?.postMessage({ sfx: true, sr: SR });
  }
  apply() {
    this.session.mute(!!this.prefs.muted);
    if (!this.ctx) return;
    this.sfx.gain.value = this.prefs.sfx * 0.8;
    this.music.gain.value = this.prefs.music * 0.7;
  }
  toBuf(chs, sr) { const b = this.ctx.createBuffer(chs.length, chs[0].length, sr); chs.forEach((c, i) => b.getChannelData(i).set(c)); return b; }
  get live() { return this.ctx && !this.prefs.muted && this.ctx.state === 'running'; }
  play(name, v = 0, gain = 1, pan = 0, duck = false, delay = 0) {
    if (!this.live) return;
    const ctx = this.ctx, now = ctx.currentTime;
    if (now - (this.last[name] ?? -1) < 0.035 || (this.voices[name] ?? 0) >= 4) return;
    this.last[name] = now;
    const key = name + v;
    let b = this.buf.get(key);
    if (!b) { try { b = this.toBuf([renderSfx(name, v, SR)], SR); } catch { return; } this.buf.set(key, b); }
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = b; g.gain.value = gain;
    if (VARY.has(name)) src.playbackRate.value = 1 + (Math.random() * 2 - 1) * FX.pitchJitter;
    src.connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(this.sfx); } else g.connect(this.sfx);
    this.voices[name] = (this.voices[name] ?? 0) + 1;
    src.onended = () => { this.voices[name]--; };
    src.start(now + delay);
    if (duck) this.duck();
  }
  cues(list) { for (const c of list) this.play(...c); }
  duck() {
    const g = this.duckG.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t); g.setTargetAtTime(10 ** (-FX.duckDb / 20), t, 0.02); g.setTargetAtTime(1, t + FX.duckSec, 0.3);
  }
  song(i) {
    this.want = i;
    if (!this.ctx || this.cur?.i === i) return;
    if (this.songs.has(i)) return this.start(i);
    if (this.cur) this.stop();
    if (this.asked.has(i)) return;
    this.asked.add(i);
    const stems = i === MENU_SONG ? ['base'] : ['base', 'drive'];
    if (this.worker) this.worker.postMessage({ song: i, sr: SR, stems });
    else setTimeout(() => { const s = renderSong(i, 22050, stems), o = {}; for (const k in s) o[k] = s[k].ch; this.loaded(i, o, 22050); }, 60);
  }
  loaded(i, stems, sr) {
    const bufs = {}; for (const k in stems) bufs[k] = this.toBuf(stems[k], sr);
    for (const k of [...this.songs.keys()]) if (this.songs.size >= 3 && k !== MENU_SONG && k !== this.cur?.i) { this.songs.delete(k); this.asked.delete(k); }
    this.songs.set(i, bufs);
    if (this.want === i) this.start(i);
  }
  stop() {
    const old = this.cur, t = this.ctx.currentTime; this.cur = null;
    if (!old) return;
    old.g.gain.setTargetAtTime(0, t, 0.12);
    for (const s of old.src) s.stop(t + 0.7);
  }
  start(i) {
    this.stop();
    const ctx = this.ctx, t = ctx.currentTime + 0.05, g = ctx.createGain();
    g.gain.value = 0; g.gain.setTargetAtTime(this.level, t, 0.1); g.connect(this.music);
    const cur = this.cur = { i, g, src: [], stems: {}, t0: t };
    for (const [k, b] of Object.entries(this.songs.get(i))) {
      const s = ctx.createBufferSource(), sg = ctx.createGain();
      s.buffer = b; s.loop = true; s.playbackRate.value = this.rate; sg.gain.value = k === 'drive' ? this.intensity : 1;
      s.connect(sg); sg.connect(g); s.start(t); cur.src.push(s); cur.stems[k] = sg;
    }
  }
  // The busy layer comes in on the next beat.
  heat(v) {
    if (v === this.intensity) return;
    this.intensity = v;
    const st = this.cur?.stems.drive; if (!st) return;
    const t = this.ctx.currentTime, beat = 60 / SONGS[this.cur.i].bpm;
    const at = this.cur.t0 + Math.ceil((t - this.cur.t0) / beat) * beat;
    st.gain.cancelScheduledValues(t); st.gain.setTargetAtTime(v, at, 0.25);
  }
  tempo(r) {
    if (r === this.rate) return;
    this.rate = r;
    for (const s of this.cur?.src ?? []) s.playbackRate.setTargetAtTime(r, this.ctx.currentTime, 0.4);
  }
  fade(level) {
    if (level === this.level) return;
    this.level = level;
    if (this.cur) this.cur.g.gain.setTargetAtTime(level, this.ctx.currentTime, 0.2);
  }
}
