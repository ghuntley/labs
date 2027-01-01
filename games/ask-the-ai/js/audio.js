// Web Audio output: one-shot effects and layered music that follows the action.
import { audioSession } from '../../audio-session.js';
import { renderSfx, renderSong, BPM, VARIANTS } from './synth.js';
import { FX } from './tuning.js';

const SR = 32000;
export const MENU_SONG = 5;
const VARY = new Set(['hit', 'swing', 'talk', 'ouch', 'nope', 'swat', 'link']);

export class Sound {
  constructor(prefs) {
    this.prefs = prefs;
    this.bufs = new Map(); this.songs = new Map(); this.asked = new Set();
    this.want = MENU_SONG; this.cur = null; this.mix = { base: 1, drive: 1, hype: 0 }; this.level = 1;
    this.last = {};
    this.session = audioSession({ gain: 0.9, muted: !!prefs.muted, connect: (ctx, out) => this.connect(ctx, out) });
  }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
    comp.connect(out);
    this.sfx = ctx.createGain(); this.sfx.connect(comp);
    this.music = ctx.createGain(); this.duckG = ctx.createGain();
    this.music.connect(this.duckG); this.duckG.connect(comp);
    this.apply();
    try {
      this.worker = new Worker(new URL('./synth-worker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data }) => { if (data.key) { if (!this.bufs.has(data.key)) this.bufs.set(data.key, this.buffer([data.d], SR)); } else this.loaded(data.song, data.stems, SR); };
      this.worker.onerror = () => { this.worker = null; this.asked.clear(); this.song(this.want); };
    } catch { this.worker = null; }
    this.song(this.want);
    this.worker?.postMessage({ sfx: true, sr: SR });
  }
  buffer(chs, sr) { const b = this.ctx.createBuffer(chs.length, chs[0].length, sr); chs.forEach((c, i) => b.getChannelData(i).set(c)); return b; }
  apply() {
    this.session.mute(!!this.prefs.muted);
    if (!this.ctx) return;
    this.sfx.gain.value = this.prefs.sfx * 0.9;
    this.music.gain.value = this.prefs.music * 0.8;
  }
  play(name, v = 0, gain = 1, pan = 0, duck = false) {
    const ctx = this.ctx;
    if (!ctx || this.prefs.muted || ctx.state !== 'running' || !this.prefs.sfx) return;
    const now = ctx.currentTime;
    if (now - (this.last[name] ?? -1) < (name === 'mate' ? 0.12 : 0.035)) return;
    this.last[name] = now;
    v = Math.min(v, (VARIANTS[name] ?? 1) - 1);
    const key = name + v;
    let b = this.bufs.get(key);
    if (!b) { try { b = this.buffer([renderSfx(name, v, SR)], SR); } catch { return; } this.bufs.set(key, b); }
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = b; g.gain.value = gain;
    if (VARY.has(name)) src.playbackRate.value = 0.95 + Math.random() * 0.1;
    src.connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.sfx); } else g.connect(this.sfx);
    src.start();
    if (duck) {
      const a = this.duckG.gain;
      a.cancelScheduledValues(now); a.setTargetAtTime(10 ** (-FX.duckDb / 20), now, 0.02); a.setTargetAtTime(1, now + FX.duckSec, 0.3);
    }
  }
  cues(list) { for (const c of list) this.play(...c); }

  song(i) {
    this.want = i;
    if (!this.ctx || this.cur?.i === i) return;
    if (this.songs.has(i)) return this.start(i);
    if (this.asked.has(i)) return;
    this.asked.add(i);
    const only = i === MENU_SONG ? ['base', 'drive'] : ['base', 'drive', 'hype'];
    if (this.worker) this.worker.postMessage({ song: i, sr: SR, only });
    else setTimeout(() => this.loaded(i, renderSong(i, 22050, only), 22050), 60);
  }
  loaded(i, stems, sr) {
    const bufs = {};
    for (const k in stems) bufs[k] = this.buffer(stems[k], sr);
    for (const k of this.songs.keys()) if (this.songs.size >= 3 && k !== MENU_SONG && k !== this.cur?.i) { this.songs.delete(k); this.asked.delete(k); }
    this.songs.set(i, bufs);
    if (this.want === i) this.start(i);
  }
  start(i) {
    const ctx = this.ctx, t = ctx.currentTime + 0.05;
    if (this.cur) { this.cur.g.gain.setTargetAtTime(0, t, 0.12); for (const s of this.cur.src) s.stop(t + 0.7); }
    const g = ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(this.level, t, 0.08); g.connect(this.music);
    const cur = this.cur = { i, g, t0: t, src: [], stems: {} };
    for (const [k, b] of Object.entries(this.songs.get(i))) {
      const s = ctx.createBufferSource(), sg = ctx.createGain();
      s.buffer = b; s.loop = true; sg.gain.value = this.mix[k] ?? 0;
      s.connect(sg); sg.connect(g); s.start(t);
      cur.src.push(s); cur.stems[k] = sg;
    }
  }
  // Layers enter on the next beat unless the moment can't wait.
  layers(mix, now = false) {
    for (const k in mix) {
      if (this.mix[k] === mix[k]) continue;
      this.mix[k] = mix[k];
      const st = this.cur?.stems[k];
      if (!st) continue;
      const t = this.ctx.currentTime, beat = 60 / BPM;
      const at = now ? t : this.cur.t0 + Math.ceil((t - this.cur.t0) / beat) * beat;
      st.gain.cancelScheduledValues(t); st.gain.setTargetAtTime(mix[k], at, now ? 0.06 : 0.25);
    }
  }
  fade(level) {
    if (level === this.level) return;
    this.level = level;
    if (this.cur) { const t = this.ctx.currentTime; this.cur.g.gain.cancelScheduledValues(t); this.cur.g.gain.setTargetAtTime(level, t, 0.15); }
  }
}
