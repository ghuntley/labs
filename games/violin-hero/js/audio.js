// Audio engine: backing tracks, the live violin, effects and the song clock.
import { audioSession } from '../../audio-session.js';
import { Violin, loadZones, impulse, Conductor, soundLead } from './violin.js';
import { SFX, SFX_RATE } from './sfx.js';
import { T } from './tuning.js';

const PRE = 0.25, MARK = (0.05 * 44100 + 100) / 44100; // sync tick hidden before each track
const asset = f => new URL(`../assets/${f}`, import.meta.url).href;

export function trackOffset(buf) {
  const d = buf.getChannelData(0), lim = Math.min(d.length, Math.floor(buf.sampleRate * 0.2));
  let pk = 0, at = 0;
  for (let i = 0; i < lim; i++) { const a = Math.abs(d[i]); if (a > pk) { pk = a; at = i; } }
  const shift = at / buf.sampleRate - MARK;
  return PRE + (pk > 0.2 && Math.abs(shift) < 0.1 ? shift : 0);
}

export class Sound {
  constructor({ muted = false } = {}) {
    this.ctx = null; this.vol = { music: 0.8, violin: 0.85, sfx: 0.7 };
    this.raw = new Map(); this.tracks = new Map(); this.bank = null; this.bankP = null; this.fx = {}; this.last = {}; this.scrapeI = 0;
    this.cur = null; this.preview = null; this.muted = muted;
    this.session = audioSession({ muted, gain: 0.9, connect: (ctx, out) => this.connect(ctx, out) });
  }
  connect(ctx, out) {
    this.ctx = ctx;
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -6; lim.knee.value = 6; lim.ratio.value = 8; lim.attack.value = 0.003; lim.release.value = 0.2;
    lim.connect(out); this.master = lim;
    const G = (v, to = lim) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    this.musicBus = G(1); this.duck = G(1, this.musicBus);
    this.tone = ctx.createBiquadFilter(); this.tone.type = 'lowshelf'; this.tone.frequency.value = 160; this.tone.gain.value = 0; this.tone.connect(this.duck);
    this.leadBus = G(1); this.sfxBus = G(1);
    this.verb = ctx.createConvolver(); this.verb.buffer = impulse(ctx, 2.3, 3.4);
    this.verbIn = G(0.32, this.verb); this.verb.connect(this.leadBus);
    this.leadIn = G(1, this.leadBus); this.leadIn.connect(this.verbIn);
    // a soft echo joins in for electric tones and crescendos
    this.echo = ctx.createDelay(1); this.echoFb = ctx.createGain(); this.echoFb.gain.value = 0.28; this.echoIn = G(0, this.echo);
    const elp = ctx.createBiquadFilter(); elp.type = 'lowpass'; elp.frequency.value = 3000;
    this.echo.connect(elp); elp.connect(this.echoFb); this.echoFb.connect(this.echo); elp.connect(this.leadBus); this.leadIn.connect(this.echoIn);
    this.setVolumes(this.vol);
    this.loadBank().catch(() => {});
    try {
      const w = new Worker(new URL('./sfx-worker.js', import.meta.url), { type: 'module' });
      let left = Object.keys(SFX).length; this.warming = true;
      w.onmessage = ({ data }) => { this.store(data.k, data.d); if (--left === 0) { this.warming = false; w.terminate(); } };
      w.onerror = () => { this.warming = false; w.terminate(); };
    } catch { this.warming = false; }
    this.onReady?.();
  }
  get running() { return !!this.ctx && this.ctx.state === 'running'; }
  mute(m) { this.muted = m; this.session.mute(m); }
  setVolumes(v) {
    Object.assign(this.vol, v); if (!this.ctx) return;
    this.musicBus.gain.value = this.vol.music * 0.95; this.leadBus.gain.value = this.vol.violin * 0.95; this.sfxBus.gain.value = this.vol.sfx * 0.6;
  }
  fetch(name) {
    if (!this.raw.has(name)) { const p = fetch(asset(name)).then(r => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.arrayBuffer(); }); p.catch(() => this.raw.delete(name)); this.raw.set(name, p); }
    return this.raw.get(name);
  }
  decode(ab) { return new Promise((res, rej) => { const p = this.ctx.decodeAudioData(ab.slice(0), res, rej); if (p && p.catch) p.catch(rej); }); }
  loadBank() {
    if (!this.ctx) return Promise.reject(new Error('locked'));
    return this.bankP ||= this.fetch('violin.mp3').then(ab => this.decode(ab)).then(b => (this.bank = loadZones(b))).catch(e => { this.bankP = null; throw e; });
  }
  load(id) {
    if (!this.ctx) return Promise.reject(new Error('locked'));
    if (!this.tracks.has(id)) {
      // Decoded audio is large; keep only the two most recent.
      while (this.tracks.size >= 2) { const k = [...this.tracks.keys()].find(k => k !== this.cur?.id); this.tracks.delete(k); }
      const p = this.fetch(id + '.mp3').then(ab => this.decode(ab)).then(buf => ({ buf, off: trackOffset(buf) }));
      p.catch(() => this.tracks.delete(id));
      this.tracks.set(id, p);
    }
    return Promise.all([this.tracks.get(id), this.loadBank()]).then(([t]) => t);
  }

  // ------------------------------------------------------------ transport
  // Starts `sc` so that song time `from` is heard `delay` seconds from now.
  start(sc, track, engine, from = 0, delay = 0.05) {
    this.stop(); this.stopPreview();
    const ctx = this.ctx, t0 = ctx.currentTime + delay - from;
    const cur = this.cur = { id: sc.id, sc, t0, track, src: null, gain: ctx.createGain() };
    cur.gain.connect(this.tone);
    if (track) {
      const s = cur.src = ctx.createBufferSource(); s.buffer = track.buf; s.connect(cur.gain);
      const begin = Math.max(0, from), when = t0 + begin;
      if (begin + track.off < track.buf.duration) s.start(Math.max(when, ctx.currentTime), track.off + begin + Math.max(0, ctx.currentTime - when));
    }
    this.duck.gain.cancelScheduledValues(ctx.currentTime); this.duck.gain.setValueAtTime(1, ctx.currentTime);
    this.tone.gain.value = 0;
    this.echo.delayTime.value = Math.min(0.9, sc.spb * 0.75);
    cur.echo = sc.song.tone === 'electric' ? 0.22 : sc.song.tone === 'rock' ? 0.1 : 0.04;
    this.echoIn.gain.value = cur.echo;
    if (this.bank) {
      cur.violin = new Violin(ctx, this.bank, this.leadIn, { tone: sc.song.tone });
      if (engine) { cur.cond = new Conductor(cur.violin, sc, engine, t => cur.t0 + t); cur.cond.seek(from); }
    }
    this.sm = null;
    return cur;
  }
  get latency() { const c = this.ctx; return c ? Math.min(0.3, c.outputLatency || c.baseLatency || 0) : 0; }
  // Song time now leaving the speakers, smoothed against the coarse audio clock.
  time(perf = performance.now()) {
    const c = this.cur; if (!c || !this.ctx) return 0;
    let heard;
    const ts = this.ctx.getOutputTimestamp?.();
    if (ts && ts.performanceTime > 0 && ts.contextTime > 0 && this.running) heard = ts.contextTime + Math.min(0.1, Math.max(-0.1, (perf - ts.performanceTime) / 1000));
    else heard = this.ctx.currentTime - this.latency;
    const raw = heard - c.t0;
    if (!this.running) { this.sm = null; return raw; }
    if (!this.sm || Math.abs(raw - (this.sm.t + (perf - this.sm.p) / 1000)) > 0.08) this.sm = { t: raw, p: perf };
    else { const pred = this.sm.t + (perf - this.sm.p) / 1000; this.sm = { t: pred + (raw - pred) * 0.08, p: perf }; }
    return this.sm.t;
  }
  stop(fade = 0.04) {
    const c = this.cur; if (!c) return; this.cur = null;
    const now = this.ctx.currentTime;
    c.gain.gain.setTargetAtTime(0, now, fade);
    try { c.src?.stop(now + fade * 6); } catch { /* never started */ }
    if (c.violin) { c.violin.silence(now, 0.03); setTimeout(() => { c.violin.dispose(); c.gain.disconnect(); }, 400); }
  }
  handle(ev) {
    const c = this.cur; if (!c) return;
    c.cond?.handle(ev);
    const now = this.ctx.currentTime;
    switch (ev.type) {
      case 'miss': case 'stray': case 'wrongWay': this.scrape(ev.type === 'miss' ? 0.5 : 0.32); break;
      case 'drop': this.play('fizzle', 0.12, 1.6); break;
      case 'hit': if (ev.n.kind === 'open') this.play('whoosh', 0.25, 1.3); break;
      case 'snap': this.play('snap', 0.3); break;
      case 'mult': this.play('mult', 0.16, this.keyRate()); break;
      case 'phrase': this.play('chime', 0.3, this.keyRate()); break;
      case 'ready': this.play('ready', 0.25, this.keyRate(9)); break;
      case 'refuse': this.play('refuse', 0.4); break;
      case 'streak': this.play('cheerS', 0.5); break;
      case 'crescOn':
        this.play('boom', 0.6); this.play('cheer', 0.55);
        if (c.violin) c.violin.double = 1;
        this.echoIn.gain.setTargetAtTime(c.echo + 0.15, now, 0.1); this.tone.gain.setTargetAtTime(3.5, now, 0.1);
        this.duck.gain.setValueAtTime(0.6, now); this.duck.gain.setTargetAtTime(1, now + 0.15, 0.25);
        break;
      case 'crescOff': if (c.violin) c.violin.double = 0; this.echoIn.gain.setTargetAtTime(c.echo, now, 0.3); this.tone.gain.setTargetAtTime(0, now, 0.3); this.play('fizzle', 0.15); break;
      case 'fail': this.play('snap', 0.6); this.play('boo', 0.7); break;
    }
  }
  // Shift chimes (written in D, or A for `ready`) into the key of the piece.
  keyRate(base = 2) { const sc = this.cur?.sc; if (!sc) return 1; let root = sc.song.tonic % 12; if (sc.song.scale[2] === 3) root = (root + 3) % 12; let d = ((root - base) % 12 + 12) % 12; if (d > 6) d -= 12; return 2 ** (d / 12); }
  update(t, e) {
    const c = this.cur; if (!c) return;
    c.cond?.update(t);
    const v = !!e?.vibrating; if (c.violin && v !== c.vib) { c.vib = v; c.violin.setVibrato(v); }
  }

  // ------------------------------------------------------------ menu preview
  async playPreview(sc, from) {
    this.stopPreview();
    const token = this.preview = { id: sc.id };
    let tr; try { tr = await this.load(sc.id); } catch { return; }
    if (this.preview !== token || !this.running) return;
    const ctx = this.ctx, len = Math.min(18, sc.length - from), t0 = ctx.currentTime + 0.05;
    const g = token.g = ctx.createGain(); g.connect(this.musicBus);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.6, t0 + 0.8);
    const lg = token.lg = ctx.createGain(); lg.gain.value = 0.6; lg.connect(this.leadIn);
    token.v = new Violin(ctx, this.bank, lg, { tone: sc.song.tone });
    const loop = (at) => {
      const s = ctx.createBufferSource(); s.buffer = tr.buf; const sg = ctx.createGain(); s.connect(sg); sg.connect(g);
      sg.gain.setValueAtTime(1, at); sg.gain.setValueAtTime(1, at + len - 1); sg.gain.linearRampToValueAtTime(0, at + len);
      if (at > t0 + 1) { sg.gain.setValueAtTime(0, at); sg.gain.linearRampToValueAtTime(1, at + 0.5); }
      s.start(at, tr.off + from, len); token.s = s;
      token.i = sc.lead.findIndex(n => n.t >= from); token.at = at;
    };
    loop(t0);
    token.timer = setInterval(() => {
      if (this.preview !== token) return;
      const now = ctx.currentTime;
      if (now > token.at + len) loop(now + 0.05);
      while (token.i >= 0 && token.i < sc.lead.length) { const n = sc.lead[token.i]; if (n.t > from + len - 0.5) break; const w = token.at + n.t - from; if (w > now + 0.3) break; if (w >= now - 0.05) soundLead(token.v, sc, token.i, Math.max(w, now)); token.i++; }
    }, 60);
  }
  stopPreview() {
    const p = this.preview; if (!p) return; this.preview = null; clearInterval(p.timer);
    if (p.g) { const now = this.ctx.currentTime; p.g.gain.cancelScheduledValues(now); p.g.gain.setTargetAtTime(0, now, 0.08); p.lg.gain.setTargetAtTime(0, now, 0.08); try { p.s.stop(now + 0.5); } catch { /* done */ } setTimeout(() => { p.v.dispose(); p.g.disconnect(); p.lg.disconnect(); }, 600); }
  }
  // A single plucked or bowed note for menus and warm-up.
  pluck(p, o = { pizz: true }) {
    if (!this.running || !this.bank) return;
    this.solo ||= new Violin(this.ctx, this.bank, this.leadIn);
    this.solo.play(p, this.ctx.currentTime + 0.005, o.dur || 0.3, { vel: 0.7, ...o });
  }

  // ------------------------------------------------------------ effects
  store(k, d) { const b = this.ctx.createBuffer(1, d.length, SFX_RATE); b.getChannelData(0).set(d); return (this.fx[k] = b); }
  buffer(k) { return this.fx[k] || (this.warming ? null : this.store(k, SFX[k]())); }
  play(k, vol = 0.5, rate = 1) {
    if (!this.running || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - (this.last[k] ?? -1) < T.sfxGapSec) return;
    const buf = this.buffer(k); if (!buf) return; this.last[k] = now;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = buf; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g); g.connect(this.sfxBus); s.start(now);
  }
  scrape(vol) { this.scrapeI = (this.scrapeI + 1 + Math.floor(Math.random() * 3)) % 4; const now = this.ctx?.currentTime ?? 0; if (now - (this.last.scr ?? -1) < 0.09) return; this.last.scr = now; this.play('scrape' + this.scrapeI, vol, 0.92 + Math.random() * 0.16); }
}
