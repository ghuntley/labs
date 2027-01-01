// Playback: pooled one-shots and a look-ahead sequencer for the score.
import { audioSession } from '../../audio-session.js';
import { SR, variants, render, inst } from './synth.js';
import { notesAt, STEP, swing } from './music.js';
import { cueFor, DUCK } from './cues.js';

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.pcm = new Map(); this.bufs = new Map(); this.last = {}; this.loops = {}; this.recent = {};
    this.mood = { high: 0, drive: 0.3, calm: 1, dims: 4 }; this.want = { ...this.mood };
    this.session = audioSession({ connect: (ctx, out) => this.connect(ctx, out), muted: prefs.muted, gain: 0.9 });
    this.musicOn = true;
  }
  prepare() {
    if (this.worker !== undefined) return;
    try {
      this.worker = new Worker(new URL('./studio.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = e => { if (e.data.key) this.pcm.set(e.data.key, e.data.pcm); else this.ready = true; };
      this.worker.onerror = () => { this.worker = null; };
    } catch { this.worker = null; }
  }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(out);
    this.sfx = ctx.createGain(); this.sfx.connect(comp);
    this.mus = ctx.createGain(); this.duck = ctx.createGain(); this.filt = ctx.createBiquadFilter(); this.filt.type = 'lowpass'; this.filt.frequency.value = 18000; this.filt.Q.value = 0.8;
    this.mus.connect(this.filt); this.filt.connect(this.duck); this.duck.connect(comp);
    // dub echo
    this.send = ctx.createGain(); const d1 = ctx.createDelay(2), d2 = ctx.createDelay(2), fb = ctx.createGain(), lp = ctx.createBiquadFilter(), o = ctx.createGain();
    d1.delayTime.value = d2.delayTime.value = STEP * 3; fb.gain.value = 0.42; lp.type = 'lowpass'; lp.frequency.value = 1800; o.gain.value = 0.5;
    this.send.connect(d1); d1.connect(lp); lp.connect(d2); d2.connect(fb); fb.connect(d1); lp.connect(o); d2.connect(o); o.connect(this.mus);
    this.apply();
    this.i = 0; this.next = ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.pump(), 40);
  }
  apply() {
    this.session.mute(!!this.prefs.muted);
    if (!this.ctx) return;
    this.sfx.gain.value = this.prefs.sfx; this.mus.gain.value = this.prefs.music * 0.55;
  }
  buffer(key) {
    let b = this.bufs.get(key); if (b) return b;
    let pcm = this.pcm.get(key);
    if (!pcm) {
      if (this.worker) return null; // still cooking
      const [n, m] = key.includes('#') ? key.split('#') : key.split(':');
      pcm = key.includes('#') ? render(n, +m) : inst(n, +m);
    }
    b = this.ctx.createBuffer(1, pcm.length, SR); b.copyToChannel ? b.copyToChannel(pcm, 0) : b.getChannelData(0).set(pcm);
    this.bufs.set(key, b); this.pcm.delete(key); return b;
  }
  play(name, vol = 1, rate = 1, variant, pan = 0) {
    if (!this.ctx || this.prefs.muted || this.ctx.state !== 'running') return null;
    const now = this.ctx.currentTime;
    if (now - (this.recent[name] ?? -1) < 0.03) return null;
    this.recent[name] = now;
    const nv = variants(name);
    let v = variant ?? (nv > 1 ? (this.last[name] = ((this.last[name] ?? 0) + 1 + Math.floor(Math.random() * (nv - 1))) % nv) : 0);
    const b = this.buffer(`${name}#${v}`) ?? this.buffer(`${name}#0`); if (!b) return null;
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain(); src.buffer = b; src.playbackRate.value = rate; g.gain.value = vol;
    src.connect(g); this.out(g, this.sfx, pan); src.start();
    if (DUCK[name] && vol > 0.4) { const d = this.duck.gain; d.cancelScheduledValues(now); d.setTargetAtTime(1 - 0.45 * DUCK[name], now, 0.03); d.setTargetAtTime(1, now + 0.35 * DUCK[name] + 0.2, 0.4); }
    return { src, g };
  }
  out(node, dest, pan) {
    if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); node.connect(p); p.connect(dest); } else node.connect(dest);
  }
  ui(back) { this.play(back ? 'back' : 'ui', 0.7, 0.95 + Math.random() * 0.1); }
  stopLoop(k) { const l = this.loops[k]; if (!l) return; delete this.loops[k]; const t = this.ctx.currentTime; l.g.gain.setTargetAtTime(0, t, 0.03); try { l.src.stop(t + 0.15); } catch { /* done */ } }
  event(e, mine, pan = 0) {
    if (!this.ctx) return;
    if (mine && (e.type === 'exhale' || e.type === 'fizzle' || e.type === 'arrive' || e.type === 'bonk')) this.stopLoop('inhale');
    const cues = cueFor(e, mine); if (!cues) return;
    for (const [n, v, r, variant] of cues) {
      const vary = n === 'step' || n === 'land' || n === 'bonk' || n === 'exhale' ? 0.95 + Math.random() * 0.1 : 1;
      const h = this.play(n, v, r * vary, variant, pan);
      if (n === 'inhale' && h) { this.stopLoop('inhale'); this.loops.inhale = h; }
    }
  }
  setMood(m) { if (m.dims && m.dims !== this.want.dims) this.worker?.postMessage(m.dims); Object.assign(this.want, m); }
  muffle(on) { if (this.ctx) this.filt.frequency.setTargetAtTime(on ? 700 : 18000, this.ctx.currentTime, 0.15); }
  pump() {
    const ctx = this.ctx; if (!ctx || ctx.state !== 'running') return;
    if (this.next < ctx.currentTime - 0.2) this.next = ctx.currentTime + 0.05;
    while (this.next < ctx.currentTime + 0.16) {
      // Mood moves on the beat, layers on the half bar.
      if (this.i % 4 === 0) { const M = this.mood, W = this.want; M.high += (W.high - M.high) * 0.6; if (Math.abs(W.high - M.high) < 0.1) M.high = W.high; M.drive = W.drive; M.calm = W.calm; M.dims = W.dims; }
      if (!this.prefs.muted && this.prefs.music > 0.01 && this.musicOn) for (const [n, m, v, pan, send] of notesAt(this.i, this.mood)) {
        const b = this.buffer(n + ':' + m); if (!b) continue;
        const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = v; s.connect(g); this.out(g, this.mus, pan);
        if (send) { const sg = ctx.createGain(); sg.gain.value = send * 0.6; g.connect(sg); sg.connect(this.send); }
        s.start(this.next + swing(this.i));
      }
      this.i++; this.next += STEP;
    }
  }
}
