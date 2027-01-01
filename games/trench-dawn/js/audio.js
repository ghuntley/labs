// Web Audio playback: positioned one-shots, weather beds, the layered score
// and the voice out in the dark.
import { audioSession } from '../../audio-session.js';
import { cuesFor, bedFor } from './cues.js';
import { VOICES } from './voices.js';
import { T } from './tuning.js';

const BEDS = ['rain', 'rainHeavy', 'drips', 'wind', 'rumble', 'flareHiss', 'fuse', 'pour', 'gasHiss'];
const BED_GAIN = { rain: 0.5, rainHeavy: 0.42, drips: 0.3, wind: 0.4, rumble: 0.75, flareHiss: 0.22, fuse: 0.25, pour: 0.4, gasHiss: 0.35 };
const MUSIC = ['m_dread', 'm_lament', 'm_pulse', 'm_dawn'];
const MUSIC_GAIN = { m_dread: 0.5, m_lament: 0.6, m_pulse: 0.55, m_dawn: 0.75 };

export class Sound {
  constructor(prefs) {
    this.prefs = prefs;
    this.bank = {}; this.loops = {}; this.last = {}; this.live = {}; this.pending = [];
    this.ear = { x: 0, z: 0, yaw: 0 };
    this.bed = null; this.heartT = 0; this.breathT = 2; this.larkT = 3; this.farT = 8;
    this.session = audioSession({ muted: prefs.muted, gain: 0.9, connect: (c, o) => this.connect(c, o) });
  }
  prepare() {
    if (this.started) return; this.started = true;
    try {
      const w = new Worker(new URL('./studio.js', import.meta.url), { type: 'module' });
      w.onmessage = e => { if (e.data.done) w.terminate(); else this.store(e.data); };
      w.onerror = () => { w.terminate(); this.fallback(); };
      w.postMessage(1);
    } catch { this.fallback(); }
    this.voiceData = fetch(new URL('../assets/voices.mp3', import.meta.url)).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
  }
  async fallback() {
    if (this.fb) return; this.fb = true;
    const S = await import('./synth.js');
    const names = ['rain', 'wind', 'rumble', ...S.SOUND_NAMES.filter(n => !['rain', 'wind', 'rumble'].includes(n))];
    const next = () => { const n = names.shift(); if (!n) return; if (!this.bank[n]) this.store({ name: n, i: 0, pcm: S.render(n, 0), sr: S.SR }); setTimeout(next, 30); };
    next();
  }
  store(d) {
    if (!this.ctx) { this.pending.push(d); return; }
    const b = this.ctx.createBuffer(1, d.pcm.length, d.sr);
    b.getChannelData(0).set(d.pcm);
    (this.bank[d.name] ??= [])[d.i] = b;
    if (BEDS.includes(d.name) || MUSIC.includes(d.name)) this.startLoop(d.name, b);
  }
  connect(ctx, out) {
    this.ctx = ctx; this.prepare();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.3;
    comp.connect(out);
    const g = (v, to) => { const n = ctx.createGain(); n.gain.value = v; n.connect(to); return n; };
    this.sfx = g(1, comp); this.music = g(1, comp);
    this.duckG = g(1, this.music);
    // Everything outside the head passes through the muffling filter.
    this.muffle = ctx.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 18000; this.muffle.Q.value = 0.5; this.muffle.connect(this.sfx);
    this.world = g(1, this.muffle); this.near = g(1, this.sfx); this.amb = g(1, this.muffle);
    // Open-air reverb.
    this.verb = ctx.createConvolver();
    const len = Math.round(ctx.sampleRate * 2.8), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const t = i / ctx.sampleRate; lp += ((Math.random() * 2 - 1) - lp) * (0.5 - 0.4 * Math.min(1, t / 2)); d[i] = lp * Math.exp(-t * 2.4) * Math.min(1, t / 0.02); } }
    this.verb.buffer = ir; this.verbIn = g(0.9, this.verb); this.verb.connect(g(0.8, this.muffle));
    this.mix();
    for (const d of this.pending.splice(0)) this.store(d);
    this.voiceData.then(a => a && new Promise((res, rej) => { const p = ctx.decodeAudioData(a, res, rej); p?.catch?.(rej); })).then(b => { if (b) this.voiceBuf = b; }).catch(() => {});
  }
  mix() {
    this.session.mute(!!this.prefs.muted);
    if (!this.ctx) return;
    this.sfx.gain.value = this.prefs.sfx; this.music.gain.value = this.prefs.music * 0.8;
  }
  startLoop(name, b) {
    if (this.loops[name]) return;
    const ctx = this.ctx, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = b; src.loop = true; g.gain.value = 0;
    const music = name.startsWith('m_');
    src.connect(g); g.connect(music ? this.duckG : this.amb);
    if (music) { this.musicT0 ??= ctx.currentTime; src.start(0, (ctx.currentTime - this.musicT0) % b.duration); }
    else {
      src.start(0, Math.random() * b.duration);
      // A second, offset copy on each side widens the weather.
      if ((name === 'rain' || name === 'rainHeavy' || name === 'wind') && ctx.createStereoPanner) {
        const s2 = ctx.createBufferSource(), pl = ctx.createStereoPanner(), pr = ctx.createStereoPanner();
        s2.buffer = b; s2.loop = true; pl.pan.value = -0.7; pr.pan.value = 0.7;
        src.disconnect(); src.connect(pl); pl.connect(g); s2.connect(pr); pr.connect(g); s2.start(0, (b.duration / 2) % b.duration);
        s2.playbackRate.value = 0.97;
      }
    }
    this.loops[name] = { src, g };
    if (this.bed) this.applyBed(this.bed, 1.5);
  }
  applyBed(bed, tc = 0.6) {
    const now = this.ctx.currentTime;
    for (const n of BEDS) this.loops[n]?.g.gain.setTargetAtTime((bed[n] ?? 0) * BED_GAIN[n] * (n.startsWith('rain') ? 0.7 : 1), now, n === 'fuse' ? 0.05 : tc);
    for (const n of MUSIC) this.loops[n]?.g.gain.setTargetAtTime((bed[n] ?? 0) * MUSIC_GAIN[n], now, n === 'm_pulse' ? 0.8 : 2.2);
    const m = bed.muffle ?? 0;
    this.muffle.frequency.setTargetAtTime(18000 * Math.pow(500 / 18000, m), now, 0.12);
  }
  setBed(bed) { this.bed = bed; if (this.ctx) this.applyBed(bed); }

  pick(name) {
    const list = this.bank[name]?.filter(Boolean); if (!list?.length) return null;
    let i = Math.floor(Math.random() * list.length);
    if (list.length > 1 && i === this.last[name]) i = (i + 1) % list.length;
    this.last[name] = i; return list[i];
  }
  spatial(c) {
    if (c.x === undefined) return { pan: c.pan ?? 0, att: 1, d: 0, behind: 0 };
    const dx = c.x - this.ear.x, dz = c.z - this.ear.z, d = Math.hypot(dx, dz) || 0.01;
    // Listener right vector for yaw.
    const rx = Math.cos(this.ear.yaw), rz = -Math.sin(this.ear.yaw), fx = -Math.sin(this.ear.yaw), fz = -Math.cos(this.ear.yaw);
    const pan = (dx * rx + dz * rz) / d * Math.min(1, d / 1.5) * 0.85;
    const behind = Math.max(0, -(dx * fx + dz * fz) / d);
    const att = c.far ? Math.max(0.35, 1 / (1 + d / 45)) : 1 / (1 + Math.max(0, d - 1.5) / 5);
    return { pan, att, d, behind };
  }
  out(node, pan, dest, send = 0) {
    const ctx = this.ctx; let n = node;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); n.connect(p); n = p; }
    n.connect(dest);
    if (send) { const s = ctx.createGain(); s.gain.value = send; n.connect(s); s.connect(this.verbIn); }
  }
  play(c) {
    if (!this.ctx || this.ctx.state === 'closed') return;
    if (c.voice) return this.voice(c);
    const b = this.pick(c.s); if (!b) return;
    const now = this.ctx.currentTime;
    // Cap simultaneous copies of one sound.
    const L = (this.live[c.s] = (this.live[c.s] ?? []).filter(t => t > now));
    if (L.length >= 4) return;
    const t0 = now + (c.delay ?? 0);
    const src = this.ctx.createBufferSource(); src.buffer = b;
    const vary = c.bus === 'ui' || c.s === 'gong' ? 0 : 0.06;
    src.playbackRate.value = (c.rate ?? 1) * (1 + (Math.random() * 2 - 1) * vary);
    L.push(t0 + Math.min(1.5, b.duration));
    const sp = this.spatial(c), g = this.ctx.createGain();
    g.gain.value = c.vol * sp.att * (1 - sp.behind * 0.2);
    let node = src;
    const lp = c.lp ?? (c.x !== undefined ? Math.max(900, 16000 / (1 + sp.d / 18)) * (1 - sp.behind * 0.5) : 0);
    if (lp && lp < 15000) { const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; src.connect(f); node = f; }
    node.connect(g);
    const dest = c.bus === 'near' || c.bus === 'ui' ? this.near : this.world;
    this.out(g, sp.pan, dest, c.bus ? 0.05 : c.far ? 0.35 : 0.12);
    src.start(t0);
    if (c.duck && T.feel.ducking) this.duck(c.duck, t0);
  }
  duck(k, t0 = this.ctx.currentTime) {
    for (const [g, depth] of [[this.duckG.gain, 0.5], [this.amb.gain, 0.35]]) {
      g.cancelScheduledValues(t0); g.setTargetAtTime(1 - depth * k, t0, 0.02); g.setTargetAtTime(1, t0 + 0.35, 0.6);
    }
  }
  voice(c) {
    const id = c.s.slice(2), ctx = this.ctx, now = ctx.currentTime;
    const sp = this.spatial(c);
    let src = ctx.createBufferSource(), off = 0, dur;
    const clip = VOICES[id];
    if (this.voiceBuf && clip) { src.buffer = this.voiceBuf; [off, dur] = clip; }
    else { const b = this.pick(id === 'whisper' ? 'breath' : id === 'moan' ? 'moan' : 'cry'); if (!b) return; src.buffer = b; dur = b.duration; if (id === 'moan') src.playbackRate.value = 1.25; }
    if (this.cur) { try { this.cur.g.gain.setTargetAtTime(0, now, 0.08); this.cur.src.stop(now + 0.4); } catch {} }
    const close = c.near ? 1 : Math.max(0, 1 - sp.d / 30);
    // Distance strips the top and bottom off a voice; gusts swallow syllables.
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 320 - close * 180;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = (1500 + close * 3500) * (id === 'whisper' ? 1.6 : 1);
    const g = ctx.createGain(), base = c.vol * (c.near ? 0.9 : 0.75 + close * 0.3) * (id === 'moan' ? 0.5 : 1);
    g.gain.setValueAtTime(base, now);
    if (!c.near) for (let t = 0.2; t < dur; t += 0.25 + Math.random() * 0.4) g.gain.linearRampToValueAtTime(base * (0.45 + Math.random() * 0.55 + close * 0.3), now + t);
    src.connect(hp); hp.connect(lp); lp.connect(g);
    this.out(g, sp.pan * 0.9, this.world, c.near ? 0.15 : 0.9);
    if (!c.near) { // a slap of echo across the empty ground
      const dl = ctx.createDelay(1); dl.delayTime.value = 0.31; const fb = ctx.createGain(); fb.gain.value = 0.22;
      const f2 = ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 900;
      g.connect(dl); dl.connect(f2); f2.connect(fb); fb.connect(dl); this.out(f2, -sp.pan * 0.5, this.verbIn);
      setTimeout(() => { try { fb.disconnect(); } catch {} }, (dur + 4) * 1000);
    }
    src.start(now, off, dur);
    this.cur = { src, g };
    // Let the cry through the weather.
    const a = this.amb.gain; a.cancelScheduledValues(now); a.setTargetAtTime(0.6, now, 0.15); a.setTargetAtTime(1, now + dur, 0.8);
  }

  event(e, w) { if (!this.ctx) return; for (const c of cuesFor(e, w, this.ear)) this.play(c); }

  update(dt, w, ear) {
    this.ear = ear;
    if (!this.ctx) return;
    this.bedT = (this.bedT ?? 0) - dt;
    const bed = this.curBed = (this.bedT <= 0 || !this.curBed) ? bedFor(w) : this.curBed;
    if (this.bedT <= 0) { this.bedT = 0.2; this.setBed(bed); }
    if (w.over && !w.over.won) return;
    // Heart and breath.
    if (bed.heart > 0.05) { this.heartT -= dt; if (this.heartT <= 0) { this.heartT = 1.05 - bed.heart * 0.5; this.play({ s: 'heart', vol: 0.25 + bed.heart * 0.5, bus: 'ui' }); } }
    this.breathT -= dt;
    if (this.breathT <= 0 && !w.over) {
      if (w.p.mask) { this.play({ s: 'maskBreath', vol: 0.5, bus: 'near', rate: 1 + w.fear * 0.3 }); this.breathT = 2.5 - w.fear * 0.7; }
      else if (w.fear > 0.4 || w.out || w.p.health < 40) { this.play({ s: 'breath', vol: 0.18 + w.fear * 0.25, bus: 'near' }); this.breathT = 2.6 - w.fear + Math.random(); }
      else this.breathT = 1;
    }
    // Life along the whole front.
    this.farT -= dt;
    if (this.farT <= 0) {
      this.farT = 6 + Math.random() * 14;
      if (w.dawn < 0.4 && !w.flags.hush) { const r = Math.random(); this.play({ s: r < 0.4 ? 'mgFar' : r < 0.8 ? 'rifleFar' : 'wirewind', vol: r < 0.8 ? 0.22 : 0.2, pan: Math.random() * 1.6 - 0.8 }); }
    }
    if (w.dawn > 0.5) { this.larkT -= dt; if (this.larkT <= 0) { this.larkT = 5 + Math.random() * 6; this.play({ s: 'lark', vol: 0.35 * w.dawn, pan: Math.random() - 0.5 }); } }
  }
  ui(s = 'tick', vol = 0.5) { this.play({ s, vol, bus: 'ui' }); }
  quiet() { if (this.cur) { try { this.cur.src.stop(); } catch {} this.cur = null; } }
}
