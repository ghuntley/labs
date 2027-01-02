// Web Audio playback: synthesized effects, ambience and the score.
import { audioSession } from '../../audio-session.js';
import { SFX, SR } from './synth.js';
import { T } from './tuning.js';

const REV = '498e2a3a'; // set by tests/forever-war/stamp.mjs
const L = (bars, bpm) => bars * 240 / bpm;
export const MUSIC = { theme: L(16, 72), calm: L(8, 66), sad: L(8, 58), cold: L(8, 60), tense: L(16, 96), battle: L(24, 132), stasis: L(16, 112), earth: L(16, 92), home: L(8, 70) };
const LOOPS = ['beam', 'wind', 'hum', 'rain', 'engine', 'fire'];
const url = n => new URL(`../assets/music/${n}.mp3?v=${REV}`, import.meta.url).href;

export class Sound {
  constructor({ muted = false, music = 0.6, sfx = 0.85, voice = 1 } = {}) {
    this.vol = { music, sfx, voice }; this.muted = muted; this.bufs = {}; this.files = {}; this.voices = 0; this.want = null; this.cur = null; this.loops = {}; this.levels = {}; this.last = {}; this.log = null;
  }
  open() { this.session ||= audioSession({ muted: this.muted, gain: 0.9, connect: (c, o) => this.connect(c, o) }); }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(out);
    // music and effects dip while someone is speaking
    this.underS = ctx.createGain(); this.underS.connect(comp); this.underM = ctx.createGain(); this.underM.connect(comp);
    this.voiceBus = ctx.createGain(); this.voiceBus.gain.value = this.vol.voice * T.voiceGain; this.voiceBus.connect(comp);
    this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = this.vol.sfx; this.sfxBus.connect(this.underS);
    this.musicBus = ctx.createGain(); this.musicBus.gain.value = this.vol.music * 0.7; this.musicBus.connect(this.underM);
    this.duckG = ctx.createGain(); this.duckG.connect(this.musicBus);
    const names = [...LOOPS, ...Object.keys(SFX).filter(n => !LOOPS.includes(n))];
    const next = () => { const t = performance.now(); while (names.length && performance.now() - t < 6) this.buffer(names.shift()); if (names.length) setTimeout(next, 20); };
    next();
    if (this.want) this.score(this.want);
  }
  buffer(n) {
    if (this.bufs[n] || !this.ctx || !SFX[n]) return this.bufs[n];
    const pcm = SFX[n](), b = this.ctx.createBuffer(1, pcm.length, SR); b.getChannelData(0).set(pcm); this.bufs[n] = b;
    if (LOOPS.includes(n)) { const src = this.ctx.createBufferSource(), g = this.ctx.createGain(); src.buffer = b; src.loop = true; g.gain.value = 0; src.connect(g); g.connect(this.sfxBus); src.start(); this.loops[n] = { src, g }; this.loop(n, this.levels[n] || 0); }
    return b;
  }
  loop(n, v, rate = 1) {
    this.levels[n] = v; const l = this.loops[n]; if (!l) return;
    if (l.v !== v) { l.v = v; l.g.gain.setTargetAtTime(v, this.ctx.currentTime, n === 'beam' ? 0.02 : 0.4); }
    if (rate !== 1 || l.r !== 1) { l.r = rate; l.src.playbackRate.setTargetAtTime(rate, this.ctx.currentTime, 0.2); }
  }
  ambience(n, v = 0.12) { this.amb = [n, v]; for (const k of LOOPS) if (k !== 'beam') this.loop(k, k === n ? v : 0); }
  quiet(on) { const [n, v] = this.amb || [null, 0]; for (const k of LOOPS) if (k !== 'beam') this.loop(k, !on && k === n ? v : 0); }
  file(n) {
    return this.files[n] ||= fetch(url(n)).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); })
      .then(a => new Promise((res, rej) => this.ctx.decodeAudioData(a, res, rej))).catch(() => { delete this.files[n]; return null; });
  }
  setMuted(m) { this.muted = m; this.session?.mute(m); }
  setVolume(k, v) { this.vol[k] = v; if (this.ctx) this[k + 'Bus'].gain.setTargetAtTime(v * ({ music: 0.7, voice: T.voiceGain }[k] || 1), this.ctx.currentTime, 0.05); }
  under(on) {
    if (!this.ctx || this.isUnder === on) return; this.isUnder = on;
    const t = this.ctx.currentTime, k = on ? 0.08 : 0.6;
    this.underM.gain.setTargetAtTime(on ? 1 - T.voiceDuckMusic : 1, t, k); this.underS.gain.setTargetAtTime(on ? 1 - T.voiceDuckSfx : 1, t, k);
  }
  play(name, gain = 1, rate = 1, pan = 0, gap = 0.03) {
    if (this.log) { this.log.push({ name, gain, rate, pan }); return; }
    const ctx = this.ctx; if (!ctx || this.muted || ctx.state !== 'running' || this.voices > 24) return;
    const t = ctx.currentTime; if (t - (this.last[name] ?? -1) < gap) return; this.last[name] = t;
    const b = this.buffer(name); if (!b) return;
    const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = b; src.playbackRate.value = rate; g.gain.value = gain; src.connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(this.sfxBus); } else g.connect(this.sfxBus);
    this.voices++; src.onended = () => this.voices--; src.start();
  }
  duck(k, hold = 0.5) {
    if (!this.ctx) return; const t = this.ctx.currentTime, d = this.duckG.gain;
    d.cancelScheduledValues(t); d.setTargetAtTime(1 - k, t, 0.05); if (hold) d.setTargetAtTime(1, t + hold, 0.5);
  }
  async score(name) {
    this.want = name; const ctx = this.ctx; if (!ctx) return;
    if (this.cur?.name === name) return;
    if (this.cur) { const o = this.cur; this.cur = null; o.g.gain.setTargetAtTime(0, ctx.currentTime, 0.6); o.s.stop(ctx.currentTime + 4); }
    if (!name || !MUSIC[name]) return;
    const b = await this.file(name);
    if (this.want !== name || !b || this.cur) return;
    // keep only a few decoded tracks in memory
    const keys = Object.keys(this.files); if (keys.length > 4) for (const k of keys) if (k !== name && k !== 'theme') { delete this.files[k]; break; }
    const g = ctx.createGain(), s = ctx.createBufferSource(); g.gain.value = 0; g.connect(this.duckG); g.gain.setTargetAtTime(1, ctx.currentTime, 0.8);
    s.buffer = b; s.loop = true; s.loopStart = 0.5; s.loopEnd = 0.5 + MUSIC[name]; s.connect(g); s.start(ctx.currentTime + 0.05, 0.5);
    this.cur = { name, g, s };
  }

  // Map a simulation event to sound. `ear` = {x, z, yaw}.
  event(e, ear, sim) {
    const rnd = this.rnd || Math.random, j = (k = 0.08) => 1 + (rnd() - 0.5) * 2 * k;
    let att = 1, pan = 0; const at = e.x !== undefined ? e : e.from;
    if (ear && at && at.x !== undefined) {
      const dx = at.x - ear.x, dz = at.z - ear.z, d = Math.hypot(dx, dz); att = Math.max(0.08, 1 / (1 + d / 18));
      if (d > 1) pan = -(dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / d * 0.7;
    }
    const P = (n, g = 1, r = 1, gap) => this.play(n, g, r, 0, gap), S = (n, g = 1, r = 1, gap) => this.play(n, g * att, r, pan, gap);
    const boom = () => (rnd() < 0.5 ? 'boom0' : 'boom1');
    switch (e.type) {
      case 'fire': P('zap', 0.5, j()); break;
      case 'shot': P(e.w === 'pistol' ? 'pistol' : e.w === 'carbine' ? 'carbine' : 'rifle', 0.7, j()); break;
      case 'reload': P('reload', 0.7); break;
      case 'launch': P(e.w === 'rocket' ? 'rocket' : 'launch', 0.8, j()); break;
      case 'loose': P(e.w === 'bow' ? 'bow' : 'throw', 0.8, j()); break;
      case 'swing': P('swing', 0.8, j(0.15)); break;
      case 'eswing': S('swing', 0.8, 0.85); break;
      case 'impact': if (!e.blocked) P(sim?.wid === 'fists' ? 'punch' : 'slash', e.fin ? 1 : 0.75, j(0.1)); break;
      case 'glance': P('clang', 0.5, 0.6); break;
      case 'weak': P('punch', 1, 0.6); P('good', 0.4, 0.8); break;
      case 'slipped': P('bad', 0.7); break;
      case 'rage': P('roar', 1, 0.8); break;
      case 'hit': if (e.by === 'me') P('hit', 0.6, j(), 0.07); break;
      case 'kill': if (e.big && e.flesh) { P(e.foe === 'shark' ? 'roar' : 'kill', 1, 0.7); this.duck(0.4, 1); } else if (e.big) { S('bigboom', 1.6); this.duck(0.5, 1); } else if (e.by === 'me') P('kill', 0.7, j()); if (/drone|turret/.test(e.foe)) S(boom(), 1.2, 1.2); break;
      case 'boom': S(boom(), 1.8, j(0.1), 0.08); if (att > 0.5) this.duck(0.35); break;
      case 'efire': S(e.dart ? 'throw' : 'bolt', 0.9, j(0.1), 0.06); break;
      case 'afire': S(sim?.suit ? 'zap' : 'rifle', 0.5, j(0.1), 0.1); break;
      case 'windup': if (e.boss) P('roar', 0.8); else S('windup', e.snipe ? 2 : 1, e.melee ? 0.7 : 1, 0.25); break;
      case 'charge': P('dodge', 1, 0.6); break;
      case 'hurt': P('hurt', 0.8, j()); break;
      case 'block': P(sim?.wid === 'fists' ? 'punch' : 'clang', sim?.wid === 'fists' ? 0.4 : 0.7, sim?.wid === 'fists' ? 1.4 : j()); break;
      case 'parry': P('parry', 0.9); break;
      case 'jump': if (sim) P('jump', 0.7, j()); else { P('warp', 0.8); this.duck(0.4, 1.5); } break;
      case 'land': P('land', Math.min(1, e.v / 12), j()); break;
      case 'dodge': P('dodge', 0.8, j()); break;
      case 'perfect': P('good', 0.8, 1.3); break;
      case 'deny': P('deny', 0.6, 1, 0.25); break;
      case 'overheat': P('overheat', 0.8); break;
      case 'crouch': P('step0', 1, 0.8); break;
      case 'rally': P('rally', 0.9); break;
      case 'pickup': P('pickup', 0.8); break;
      case 'swap': P('reload', 0.6, 1.3); break;
      case 'useStart': P('tick', 0.8); break;
      case 'used': case 'deliver': case 'caught': P('use', 0.9, j(0.05)); break;
      case 'take': P('land', 0.6, 1.3); break;
      case 'warn': P(e.kind === 'bubbles' ? 'warn' : 'alarm', 0.8); break;
      case 'hazard': if (e.kind === 'quake') P('quake', 1); else if (e.kind === 'darts') P('throw', 0.8, 1.4); break;
      case 'backlash': case 'slip': P('bad', 1, 0.7); break;
      case 'wave': if (e.n > 1) P('alarm', 0.5, 0.8); break;
      case 'toss': S('throw', 0.6, 1.2); break;
      case 'complete': P('done', 0.7); break;
      case 'dead': case 'fail': P('dead', 0.9); break;
      // rides
      case 'gate': P('gate', 0.8, 1 + Math.min(e.n, 12) * 0.04); break;
      case 'crash': P('hurt', 1, 0.8); P('boom1', 0.5, 1.4); break;
      case 'rfire': P('zap', 0.4, j()); break;
      case 'rkill': P(boom(), 0.6, 1.2); break;
      // command
      case 'zap': P('zap', 0.7, 0.6); break;
      case 'icept': P('rocket', 0.5, 1.3); break;
      case 'shelter': P('rally', 0.6, 0.7); break;
      case 'ckill': P(e.big ? 'bigboom' : boom(), 0.45, 1.3); break;
      case 'chit': P('hurt', 0.9, 0.7); P('alarm', 0.5); break;
      case 'split': P('warn', 0.5, 1.5); break;
      // tasks
      case 'good': P('good', 0.8, 1 + Math.min(e.n || 0, 10) * 0.03); break;
      case 'bad': P('bad', 0.8); break;
      case 'tick': case 'key': P('tick', 1, j()); break;
    }
  }
}
