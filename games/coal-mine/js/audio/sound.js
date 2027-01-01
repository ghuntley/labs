// Mixes the pit: one-shots placed in the world, beds, breath and the score.
import { audioSession } from '../../../audio-session.js';
import * as M from '../mine.js';
import { clamp } from '../tuning.js';

const CAPTIONS = { rumble: '[deep rumbling]', groan: '[the roof groans]', creak: '[timber creaks]', whistle: '[pit hooter, far above]', bellS: '[a bell]', farHit: '[picking in the distance]', trickle: '[grit trickles down]' };

export class Sound {
  constructor(settings, onCaption) {
    this.s = settings; this.onCaption = onCaption;
    this.bufs = {}; this.cues = {}; this.last = {}; this.loops = {};
    this.ear = { x: 0, y: 0, z: 0, yaw: 0 };
    this.breathT = 2; this.inhale = false; this.heartT = 0; this.ambT = 8; this.farT = 5; this.musicT = 6; this.cueI = 0;
    this.want = new Set(); this.voices = 0; this.capT = {};
    this.session = audioSession({ gain: 0.9, muted: !settings.sound, connect: (c, m) => this.connect(c, m) });
  }
  connect(ctx, master) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.25;
    comp.connect(master);
    this.out = ctx.createGain(); this.out.connect(comp);
    this.muffle = ctx.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 18000; this.muffle.connect(this.out);
    this.sfx = ctx.createGain(); this.sfx.connect(this.muffle);
    this.amb = ctx.createGain(); this.amb.connect(this.out);
    this.mus = ctx.createGain(); this.mus.connect(this.out);
    this.duckG = ctx.createGain(); this.duckG.connect(this.mus);
    this.verb = ctx.createConvolver(); this.verbIn = ctx.createGain(); this.verbOut = ctx.createGain();
    this.verbIn.connect(this.verb); this.verb.connect(this.verbOut); this.verbOut.connect(this.sfx);
    this.verbOut.gain.value = 0.9;
    this.apply();
    try {
      this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data }) => this.got(data);
      this.worker.onerror = () => { this.worker = null; this.fallback(); };
    } catch { this.fallback(); }
  }
  async fallback() {
    if (this.fb) return; this.fb = true;
    const S = await import('./synth.js');
    this.got({ type: 'ir', chans: S.impulse(), rate: S.RATE });
    for (const name of Object.keys(S.SOUNDS)) { if (this.bufs[name]) continue; await new Promise((r) => setTimeout(r, 15)); this.got({ type: 'sfx', name, v: 0, chans: [S.render(name, 0)], rate: S.RATE }); }
    for (const name of Object.keys(S.BEDS)) this.got({ type: 'bed', name, chans: [S.BEDS[name](1)], rate: S.RATE });
  }
  got({ type, name, v, i, chans, rate }) {
    if (type === 'ir' && rate !== this.ctx.sampleRate) {
      // A convolver insists on the context's own rate.
      const k = rate / this.ctx.sampleRate;
      chans = chans.map((c) => Float32Array.from({ length: Math.floor(c.length / k) }, (_, j) => { const x = j * k, a = x | 0; return c[a] + ((c[a + 1] ?? 0) - c[a]) * (x - a); }));
      rate = this.ctx.sampleRate;
    }
    const b = this.ctx.createBuffer(chans.length, chans[0].length, rate);
    chans.forEach((c, k) => b.getChannelData(k).set(c));
    if (type === 'ir') this.verb.buffer = b;
    else if (type === 'sfx') (this.bufs[name] ||= [])[v] = b;
    else if (type === 'bed') {
      const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
      src.buffer = b; src.loop = true; g.gain.value = 0; src.connect(g); g.connect(this.amb); src.start(0, Math.random() * b.duration);
      this.loops[name] = g;
    } else if (type === 'cue') { this.want.delete(i); this.cues[i] = b; if (this.cueNow === i) { this.cueNow = -1; this.playCue(i, true); } }
  }
  apply() {
    this.session.mute(!this.s.sound);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sfx.gain.setTargetAtTime(this.s.volume, t, 0.05);
    this.amb.gain.setTargetAtTime(this.s.volume * 0.8, t, 0.05);
    this.mus.gain.setTargetAtTime(this.s.music * 0.55, t, 0.1);
  }
  pause(on) { if (this.ctx) this.muffle.frequency.setTargetAtTime(on ? 500 : 18000, this.ctx.currentTime, 0.08); if (this.ctx) this.out.gain.setTargetAtTime(on ? 0.5 : 1, this.ctx.currentTime, 0.1); }

  // o: { vol, rate, at:[x,y,z], wet, delay, vary, pan }
  play(name, o = {}) {
    if (CAPTIONS[name] && this.onCaption && (o.vol ?? 1) > 0.15) {
      const now = performance.now();
      if (now - (this.capT[name] || 0) > 12000) { this.capT[name] = now; this.onCaption(CAPTIONS[name], o.at); }
    }
    const set = this.bufs[name];
    if (!set || !this.ctx || this.ctx.state !== 'running' || !this.s.sound) return;
    if (this.voices > 28 && !o.force) return;
    const have = set.filter(Boolean);
    let k = Math.floor(Math.random() * have.length);
    if (have.length > 1 && k === this.last[name]) k = (k + 1) % have.length;
    this.last[name] = k;
    let vol = o.vol ?? 1, pan = o.pan || 0, wet = o.wet ?? 0.25, lp = 0;
    if (o.at) {
      const dx = o.at[0] - this.ear.x, dz = o.at[2] - this.ear.z, d = Math.hypot(dx, dz), max = o.range || 30;
      if (d > max) return;
      vol *= (1 - d / max) ** 1.5 / (1 + d * 0.25);
      const rx = Math.cos(this.ear.yaw), rz = -Math.sin(this.ear.yaw);
      pan = d > 0.5 ? clamp(((dx * rx + dz * rz) / d) * 0.8, -1, 1) : 0;
      lp = 16000 / (1 + d * 0.35); wet = Math.min(0.9, wet + d / max);
    }
    if (vol < 0.004) return;
    const c = this.ctx, src = c.createBufferSource(), g = c.createGain();
    src.buffer = have[k];
    const vary = o.vary ?? 0.06;
    src.playbackRate.value = (o.rate || 1) * (1 + (Math.random() * 2 - 1) * vary);
    g.gain.value = vol * (1 + (Math.random() * 2 - 1) * vary * 1.5);
    let node = src;
    if (lp && lp < 9000) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(300, lp); node.connect(f); node = f; }
    node.connect(g); node = g;
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
    node.connect(this.sfx);
    if (wet > 0) { const w = c.createGain(); w.gain.value = wet; node.connect(w); w.connect(this.verbIn); }
    this.voices++; src.onended = () => this.voices--;
    src.start(c.currentTime + (o.delay || 0));
  }
  duck(db = 5, sec = 0.6) {
    if (!this.ctx) return;
    const g = this.duckG.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t); g.setTargetAtTime(10 ** (-db / 20), t, 0.03); g.setTargetAtTime(1, t + sec, 0.5);
  }

  // ------------------------------------------------------------ score
  request(i) { if (this.cues[i] || this.want.has(i) || !this.worker) return; this.want.add(i); this.worker.postMessage({ cue: i }); }
  playCue(i, sting = false) {
    if (!this.ctx || this.s.music <= 0) return;
    if (!this.cues[i]) { this.request(i); if (sting) this.cueNow = i; return; }
    this.stopCue(sting ? 0.8 : 3);
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = this.cues[i]; src.connect(g); g.connect(this.duckG); src.start();
    const cur = (this.cur = { src, g, i });
    src.onended = () => { if (this.cur === cur) { this.cur = null; this.musicT = 25 + Math.random() * 35; } if (i !== 3) delete this.cues[i]; };
  }
  stopCue(f = 2) {
    if (!this.cur) return;
    const { src, g } = this.cur; this.cur = null;
    g.gain.setTargetAtTime(0, this.ctx.currentTime, f / 3); src.stop(this.ctx.currentTime + f + 0.2);
  }

  // ------------------------------------------------------------ game events
  fx(type, d, g) {
    const P = (n, vol = 1, o = {}) => this.play(n, { vol, ...o });
    const R = Math.random;
    switch (type) {
      case 'lift': P('cloth', 0.5); if (R() < 0.5) P('breathIn', 0.35, { wet: 0.05, rate: 1.3 }); break;
      case 'swing': P('swing', d.q === 'weak' ? 0.3 : 0.7, { wet: 0.05 }); if (d.q !== 'weak' && R() < 0.55) P('strain', 0.32, { delay: 0.08, wet: 0.15 }); break;
      case 'hit': {
        const hard = d.q === 'clean' || d.q === 'perfect';
        P(d.q === 'weak' ? 'chipHit' : hard ? 'hitHard' : 'hit', d.q === 'weak' ? 0.7 : hard ? 0.95 : 0.8, { wet: 0.35, force: true, rate: d.grade === 4 ? 1.12 : d.grade === 2 ? 0.92 : 1 });
        if (d.cleat) P('cleat', 0.16 + (d.streak || 0) * 0.02, { rate: 2 ** ([0, 0, 2, 3, 5, 7][d.streak || 0] / 12) * 0.75, vary: 0, wet: 0.4 });
        if (d.frac > 0.55) P('crackle', 0.25 + d.frac * 0.3, { delay: 0.08 });
        if (hard) this.duck(3, 0.3);
        break;
      }
      case 'glance': P('glance', 0.6, { wet: 0.4 }); break;
      case 'lodged': P('lodge', 0.6, { delay: 0.03 }); break;
      case 'wrench': P('wrench', 0.6); if (R() < 0.5) P('strain', 0.3); break;
      case 'freed': P('chipHit', 0.6); P('scrape', 0.3, { rate: 1.4 }); break;
      case 'hang': P('crackle', 0.8); P('creak', 0.4, { rate: 1.6 }); break;
      case 'creak': P('crackle', 0.4 + d.k * 0.4, { rate: 0.8 + d.k * 0.4 }); if (R() < 0.5) P('strain', 0.3); break;
      case 'break': {
        const s = M.SLOTS[d.slot];
        if (d.mine || Math.hypot(s.x - g.p.x, s.z - g.p.z) < 4) { P('crumble', 1, { wet: 0.45, force: true }); P('trickle', 0.5, { delay: 0.5 }); this.duck(6, 1.5); }
        else P('crumble', 0.8, { at: [s.x, s.y, s.z] });
        break;
      }
      case 'matehit': P(Math.hypot(d.x - g.p.x, d.z - g.p.z) < 8 ? 'hit' : 'farHit', 0.55, { at: [d.x, d.y, d.z], wet: 0.4 }); break;
      case 'matetip': P('tub', 0.5, { at: [d.x, 0, d.z] }); break;
      case 'matefall': P('bodyfall', 0.8, { at: [d.x, 0, d.z] }); P('hurt', 0.5, { at: [d.x, 0, d.z], rate: 0.9 }); break;
      case 'step': {
        const S = M.SURF, heavy = d.kg > 14, v = 0.32 + Math.min(0.4, d.kg / 80), pan = d.foot ? 0.12 : -0.12;
        const n = d.surf === S.water ? 'stepWater' : d.surf === S.mud ? 'stepMud' : d.surf === S.plank || d.surf === S.steps || (d.surf === S.rail && R() < 0.5) ? 'stepWood' : heavy ? 'stepHeavy' : 'stepRock';
        P(n, n === 'stepWater' ? v * 1.3 : v, { pan, wet: 0.18, vary: 0.09 });
        if (d.surf === S.rubble) P('rattle', 0.35, { pan });
        if (heavy && R() < 0.45) P('rattle', 0.12 + d.kg / 300, { delay: 0.04, rate: 0.8 });
        if (heavy && R() < 0.15) P('strap', 0.25);
        break;
      }
      case 'lurch': P('rattle', 0.5); P('scrape', 0.35, { rate: 1.3 }); if (d.k > 0.6) P('strain', 0.3, { rate: 1.15 }); break;
      case 'tipping': P('strap', 0.6); P('breathIn', 0.5, { rate: 1.6, wet: 0 }); break;
      case 'fall': P('hurt', 0.6, { force: true }); P('bodyfall', 1, { delay: 0.25, wet: 0.35, force: true }); this.duck(8, 2); break;
      case 'rose': P('sigh', 0.45); P('cloth', 0.6); break;
      case 'winded': P('sigh', 0.5, { rate: 1.1 }); break;
      case 'task':
        P('cloth', 0.5);
        if (d.kind === 'heave' || d.kind === 'shoulder') { P('heaveV', 0.4, { delay: 0.25 }); P('scrape', 0.4); }
        if (d.kind === 'drink') P('gulp', 0.6, { delay: 0.5, wet: 0.05 });
        break;
      case 'effort':
        if (d.kind === 'heave' || d.kind === 'shoulder') { P('scrape', 0.3); if (R() < 0.4) P('strain', 0.35); }
        else if (d.kind === 'split' || d.kind === 'knap') P(d.kind === 'split' ? 'hit' : 'chipHit', 0.55);
        else if (d.kind === 'sharpen') P('grind', 0.5);
        else if (d.kind === 'unload') P('strain', 0.25);
        break;
      case 'heaved': P('breathOut', 0.6, { wet: 0.05 }); P('rattle', 0.4); break;
      case 'pack': P('strap', 0.4); P('stow', 0.3, { rate: 0.7 }); break;
      case 'packed': if (d.kg > 5) { P('strap', 0.5); P('rattle', 0.4); if (d.kg > 20) P('strain', 0.35); } break;
      case 'stow': P('stow', 0.7, { wet: 0.1, vary: 0.1 }); if (d.full) P('chime', 0.4, { vary: 0 }); else if (d.course) P('course', 0.35, { vary: 0 }); break;
      case 'unstow': P('lift1', 0.6, { wet: 0.05 }); break;
      case 'discard': P('land', 0.5, { delay: 0.15 }); break;
      case 'split': P('hitHard', 0.9); P('land', 0.5, { delay: 0.1 }); break;
      case 'knap': P('crumble', 0.35, { rate: 1.5 }); break;
      case 'setdown': P('land', 0.6); P('sigh', 0.4, { delay: 0.3 }); break;
      case 'shoulder': P('rattle', 0.5); P('strap', 0.5); P('strain', 0.4); break;
      case 'unload': P('tub', 0.75, { delay: 0.4, wet: 0.35, rate: 1.15 - Math.min(0.3, d.kg / 60) }); break;
      case 'paid': P('bellS', 0.35, { vary: 0, wet: 0.4 }); P('stamp', 0.8, { delay: 0.5, wet: 0.1 }); for (let i = 0; i < Math.min(6, 2 + (d.pay >> 4)); i++) P('coin', 0.4, { delay: 0.8 + i * 0.11, wet: 0.1 }); this.duck(5, 2); break;
      case 'share': P('coin', 0.35, { wet: 0.1 }); break;
      case 'wagon': P('whistle', 0.4, { wet: 0.6, vary: 0 }); P('chain', 0.4, { delay: 0.5 }); P('clank', 0.3, { delay: 1.2, wet: 0.6 }); break;
      case 'promoted': this.stopCue(0.5); setTimeout(() => this.playCue(3, true), 1200); this.musicT = 40; break;
      case 'bought': P('coin', 0.5); P('stamp', 0.5, { delay: 0.15 }); P('knock', 0.3, { delay: 0.3 }); break;
      case 'shop': case 'board': P('paper', 0.6, { wet: 0 }); break;
      case 'fill': P('pour', 0.6); break;
      case 'drank': P('sigh', 0.35, { rate: 1.15 }); break;
      case 'sharpened': P('cleat', 0.3, { rate: 1.5, vary: 0 }); break;
      case 'refuse': P('nope', 0.35, { wet: 0, vary: 0 }); break;
      case 'gate': P('knock', 0.6); break;
      case 'squareup': P('cloth', 0.5); P('stepRock', 0.4); break;
      case 'stepback': P('cloth', 0.4); break;
      case 'retarget': P('click', 0.3, { wet: 0 }); break;
      case 'whiff': P('swing', 0.35); break;
      case 'help': case 'aided': case 'helpup': case 'helpedup': P('strap', 0.5); P('knock', 0.25, { rate: 1.3 }); break;
      case 'signal': P('knock', 0.5, { rate: 1.5, at: d.at }); break;
    }
  }

  // ------------------------------------------------------------ continuous
  update(g, dt, cam, active) {
    this.ear.x = cam.x; this.ear.y = cam.y; this.ear.z = cam.z; this.ear.yaw = cam.yaw;
    if (!this.ctx) { if (active) this.ambience(g, dt); return; }
    const t = this.ctx.currentTime;
    if ((this.bedT = (this.bedT || 0) - dt) <= 0) {
      this.bedT = 0.25;
      const hall = clamp(1 - (-cam.z - 2) / 14), wet = clamp(1 - Math.hypot(cam.x - 11, cam.z + 37) / 16);
      const set = (n, v) => this.loops[n] && this.loops[n].gain.setTargetAtTime(v, t, 0.6);
      set('air', 0.5 - hall * 0.2); set('fan', 0.05 + hall * 0.22); set('water', wet * 0.4);
      this.verbOut.gain.setTargetAtTime(hall > 0.5 ? 1.0 : 0.75, t, 1);
    }

    // score
    if (this.s.music > 0 && this.s.sound && !this.cur) {
      const order = [0, 2, 1, 2, 0, 1];
      let next = order[this.cueI % order.length];
      if (g && active && g.carried > 15 && next === 1) next = 2;
      if (this.musicT < 8) this.request(next);
      if (active && !this.cues[3] && this.cueI > 0) this.request(3);
      this.musicT -= dt;
      if (this.musicT <= 0 && this.cues[next]) { this.playCue(next); this.cueI++; this.musicT = 30; }
    }
    if (!active || !g) return;
    // breath follows exertion
    const p = g.p, ex = clamp(Math.max(p.effort, 1 - p.wind / 100) + (p.winded ? 0.4 : 0));
    this.breathT -= dt;
    if (this.breathT <= 0) {
      this.inhale = !this.inhale;
      const period = 3.6 - ex * 2.5;
      this.breathT = period * (this.inhale ? 0.45 : 0.55);
      if (ex > 0.18 || (!this.inhale && Math.random() < 0.3)) this.play(this.inhale ? 'breathIn' : 'breathOut', { vol: 0.08 + ex * 0.5, rate: 0.85 + ex * 0.55, wet: 0.04 });
    }
    if (p.wind < 35 || p.winded) {
      this.heartT -= dt;
      if (this.heartT <= 0) { this.heartT = 0.62; this.play('heart', { vol: 0.25 + clamp(1 - p.wind / 35) * 0.4, wet: 0, vary: 0.02 }); }
    }
    this.ambience(g, dt);
  }
  ambience(g, dt) {
    const p = g.p, R = Math.random;
    const around = (d) => { const a = R() * 6.28; return [p.x + Math.cos(a) * d, p.y, p.z + Math.sin(a) * d]; };
    if ((this.ambT -= dt) <= 0) {
      this.ambT = 9 + R() * 16;
      const deep = clamp(-p.z / 60), k = R();
      if (k < 0.4) this.play('creak', { vol: 0.5, at: around(4 + R() * 6), wet: 0.5 });
      else if (k < 0.6) this.play('trickle', { vol: 0.6, at: around(3 + R() * 4) });
      else if (k < 0.6 + 0.15 + deep * 0.2) { this.play('rumble', { vol: 0.35 + deep * 0.3, wet: 0.5 }); this.onRumble?.(); }
      else if (k < 0.93) this.play('groan', { vol: 0.35, at: around(8), wet: 0.6 });
      else this.play('chain', { vol: 0.4, at: [0, 2, 8], range: 40 });
    }
    if ((this.farT -= dt) <= 0) {
      // someone, somewhere, always at it
      this.farT = 6 + R() * 10;
      const at = around(18), n = 3 + Math.floor(R() * 5), per = 1.1 + R() * 0.5;
      for (let i = 0; i < n; i++) this.play('farHit', { vol: 0.9, at, delay: i * per + R() * 0.1, wet: 0.8, range: 40 });
    }
    if ((this.dripT = (this.dripT ?? 1) - dt) <= 0) { this.dripT = 0.8 + R() * 3.5; if (p.z < -6) this.play('drip', { vol: 0.25 + R() * 0.3, at: around(2 + R() * 8), wet: 0.7, vary: 0.15 }); }
  }
}
