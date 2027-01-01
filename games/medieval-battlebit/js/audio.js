// Web Audio output: pooled one-shots, ambience beds and a two-stem score.
import { audioSession } from '../../audio-session.js';

const FIRST = ['click', 'horn', 'warcry', 'step0', 'step1', 'step2', 'swing0', 'swing1', 'swing2', 'hit0', 'hit1', 'bow', 'xbow', 'repeater', 'wind', 'battle'];

export class Sound {
  constructor(vol = { master: 0.8, music: 0.6, sfx: 1 }) {
    this.vol = { ...vol }; this.pcm = {}; this.bufs = {}; this.songs = {}; this.want = null; this.cur = null; this.voices = 0; this.loops = {}; this.intensity = 0; this.asked = new Set();
    this.session = audioSession({ gain: this.vol.master, connect: (ctx, out) => this.connect(ctx, out) });
  }
  prepare(names) {
    if (this.worker !== undefined) return;
    const order = [...FIRST, ...names.filter(n => !FIRST.includes(n))];
    try {
      this.worker = new Worker(new URL('./studio.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data }) => this.got(data);
      this.worker.onerror = () => { this.worker = null; this.fallback(order); };
      this.worker.postMessage({ sfx: order.slice(0, FIRST.length) }); this.request('camp');
      this.worker.postMessage({ sfx: order.slice(FIRST.length) }); this.request('war');
    } catch { this.worker = null; this.fallback(order); }
  }
  async fallback(order) {
    const S = await import('./synth.js'); this.S = S;
    for (const n of order) { if (this.pcm[n]) continue; this.got({ sfx: n, pcm: S.SFX[n](), rate: S.SR }); await new Promise(r => setTimeout(r, 4)); }
  }
  request(song) { if (this.asked.has(song) || !this.worker) return; this.asked.add(song); this.worker.postMessage({ song }); }
  got(d) {
    if (d.sfx) { this.pcm[d.sfx] = d; if (this.ctx && this.loops[d.sfx] === undefined && (d.sfx === 'wind' || d.sfx === 'battle')) this.bed(d.sfx); }
    else { this.songs[d.song] = d; if (this.want === d.song) this.music(d.song); }
  }
  connect(ctx, out) {
    this.ctx = ctx; this.master = out;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2; comp.connect(out);
    this.sfxBus = ctx.createGain(); this.sfxBus.connect(comp);
    this.musBus = ctx.createGain(); this.musBus.connect(comp);
    this.duckG = ctx.createGain(); this.duckG.connect(this.musBus);
    this.apply(); this.bed('wind'); this.bed('battle');
    if (this.want) this.music(this.want);
  }
  apply() {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.master, t, 0.02); this.sfxBus.gain.setTargetAtTime(this.vol.sfx, t, 0.02); this.musBus.gain.setTargetAtTime(this.vol.music * 0.55, t, 0.05);
  }
  setVol(k, v) { this.vol[k] = v; this.apply(); }
  buffer(pcm, rate) { const b = this.ctx.createBuffer(1, pcm.length, rate); b.copyToChannel ? b.copyToChannel(pcm, 0) : b.getChannelData(0).set(pcm); return b; }
  get(name) { if (!this.bufs[name] && this.pcm[name]) { this.bufs[name] = this.buffer(this.pcm[name].pcm, this.pcm[name].rate); } return this.bufs[name]; }
  bed(name) {
    const b = this.get(name); if (!b || this.loops[name]) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(this.sfxBus); s.start(); this.loops[name] = g;
  }
  ambience(wind, battle) { if (!this.ctx) return; const t = this.ctx.currentTime; this.loops.wind?.gain.setTargetAtTime(wind, t, 0.5); this.loops.battle?.gain.setTargetAtTime(battle, t, 0.6); }
  play(c) {
    if (!this.ctx || this.ctx.state !== 'running' || this.voices > 28) return;
    const b = this.get(c.name); if (!b) return;
    const ctx = this.ctx, s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.playbackRate.value = c.rate || 1; g.gain.value = c.vol ?? 1; s.connect(g);
    if (c.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = c.pan; g.connect(p); p.connect(this.sfxBus); } else g.connect(this.sfxBus);
    this.voices++; s.onended = () => { this.voices--; };
    const t = ctx.currentTime + (c.delay || 0); s.start(t);
    if (c.duck) { const d = this.duckG.gain; d.cancelScheduledValues(t); d.setTargetAtTime(1 - c.duck * 0.6, t, 0.03); d.setTargetAtTime(1, t + 0.4 + c.duck, 0.5); }
  }
  ui(name = 'click') { this.play({ name, vol: 0.6 }); }
  music(name) {
    this.want = name; if (!this.ctx) return;
    if (this.cur?.name === name) return;
    const t = this.ctx.currentTime;
    if (this.cur) { const old = this.cur; old.g.gain.setTargetAtTime(0, t, 0.5); old.src.forEach(s => s.stop(t + 3)); this.cur = null; }
    if (!name) return;
    const d = this.songs[name]; if (!d) { this.request(name); return; }
    const g = this.ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(1, t, 0.6); g.connect(this.duckG);
    d.bufs ||= [this.buffer(d.base, d.rate), d.drive && this.buffer(d.drive, d.rate)];
    const start = (b, dest) => { const s = this.ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(dest); s.start(t + 0.05); return s; };
    const src = [start(d.bufs[0], g)]; let dg = null;
    if (d.bufs[1]) { dg = this.ctx.createGain(); dg.gain.value = this.intensity; dg.connect(g); src.push(start(d.bufs[1], dg)); }
    this.cur = { name, g, dg, src, t0: t, bar: 240 / d.bpm };
  }
  // The driving stem enters and leaves on bar lines.
  heat(v) {
    this.intensity = v; const c = this.cur; if (!c?.dg) return;
    const target = v > 0.35 ? 1 : v < 0.12 ? 0.15 : c.target ?? 0.15;
    if (target === c.target) return; c.target = target;
    const t = this.ctx.currentTime, next = c.t0 + Math.ceil((t - c.t0) / (c.bar / 2)) * (c.bar / 2);
    c.dg.gain.setTargetAtTime(target, target > 0.5 ? t : next, target > 0.5 ? 0.25 : 1.2);
  }
}
