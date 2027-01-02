// Music streaming and synthesized effects.
import { audioSession } from '../../audio-session.js';
import { audio } from './assets.js';
import { T } from './tuning.js';

const PENTA = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22];
const hz = n => 293.66 * 2 ** (n / 12); // D, the key of the score

// Each cue is a list of layers: [kind, f0, f1, dur, gain, delay, filter]
const CUES = {
  swing: [['n', 900, 2600, 0.12, 0.25]],
  hit: [['n', 2400, 500, 0.1, 0.4], ['sine', 160, 60, 0.12, 0.5]],
  heavy: [['n', 3000, 300, 0.2, 0.5], ['sine', 130, 40, 0.25, 0.7]],
  kill: [['n', 1800, 200, 0.3, 0.45], ['sine', 110, 35, 0.35, 0.7], ['triangle', 587, 880, 0.15, 0.12, 0.03]],
  hurt: [['sawtooth', 180, 70, 0.25, 0.3, 0, 900], ['n', 1200, 300, 0.2, 0.4]],
  gun: [['n', 5000, 600, 0.14, 0.4], ['square', 220, 50, 0.08, 0.2, 0, 1500]],
  gun2: [['n', 3000, 500, 0.1, 0.15]],
  sling: [['triangle', 200, 500, 0.12, 0.3], ['n', 1500, 3000, 0.1, 0.15]],
  web: [['n', 4000, 1500, 0.18, 0.25]],
  throw: [['n', 500, 1500, 0.25, 0.2]],
  jump: [['n', 400, 1400, 0.15, 0.15], ['sine', 200, 320, 0.1, 0.12]],
  land: [['n', 500, 150, 0.1, 0.2]],
  dash: [['n', 600, 3000, 0.22, 0.25]],
  leap: [['n', 300, 2500, 0.3, 0.3], ['sine', 150, 400, 0.2, 0.15]],
  slam: [['sine', 100, 30, 0.4, 0.8], ['n', 1500, 100, 0.35, 0.5]],
  boom: [['n', 2500, 60, 1.1, 0.8], ['sine', 90, 25, 0.8, 0.8]],
  gas: [['n', 3000, 800, 0.7, 0.3]],
  fire: [['n', 400, 1600, 0.6, 0.4]],
  splat: [['n', 1200, 300, 0.2, 0.35], ['sine', 300, 90, 0.15, 0.3]],
  laser: [['sawtooth', 1800, 80, 0.5, 0.25, 0, 3000], ['n', 4000, 400, 0.4, 0.3]],
  wind: [['sawtooth', 220, 440, 0.3, 0.08, 0, 1200]],
  warn: [['square', 880, 880, 0.08, 0.06, 0, 2000], ['square', 880, 880, 0.08, 0.06, 0.14, 2000]],
  refuse: [['square', 140, 120, 0.1, 0.08, 0, 700]],
  click: [['triangle', 900, 700, 0.04, 0.15]],
  ui: [['sine', 660, 990, 0.07, 0.12]],
  page: [['n', 2500, 3500, 0.05, 0.05]],
  wrong: [['sawtooth', 200, 150, 0.25, 0.15, 0, 800], ['sawtooth', 207, 155, 0.25, 0.12, 0, 800]],
  tick: [['sine', 1200, 1100, 0.04, 0.12]],
  alert: [['triangle', 500, 900, 0.2, 0.2]],
  boost: [['n', 300, 2000, 0.6, 0.3], ['sawtooth', 80, 160, 0.6, 0.12, 0, 500]],
  gate: [['sine', 587, 587, 0.4, 0.18], ['sine', 880, 880, 0.5, 0.14, 0.07]],
  perfect: [['sine', 880, 1760, 0.3, 0.15], ['triangle', 1318, 1318, 0.5, 0.1, 0.05]],
  solved: [0, 7, 12, 15].map((n, i) => ['triangle', hz(n + 12), hz(n + 12), 0.6, 0.13, i * 0.07]),
  task: [0, 5, 7, 12].map((n, i) => ['sine', hz(n + 12), hz(n + 12), 0.9, 0.14, i * 0.09]),
  win: [0, 7, 12, 16, 19, 24].map((n, i) => ['triangle', hz(n), hz(n), 1.4, 0.13, i * 0.1]).concat([['sine', 147, 147, 1.8, 0.3]]),
  lose: [12, 10, 7, 3, 0].map((n, i) => ['sawtooth', hz(n - 12), hz(n - 12), 0.7, 0.1, i * 0.16, 900]),
  signal: [0, 12, 7, 19].map((n, i) => ['sine', hz(n + 12), hz(n + 12), 0.5, 0.12, i * 0.12]),
  boon: [0, 4, 7, 11, 14, 19].map((n, i) => ['sine', hz(n), hz(n), 2, 0.1, i * 0.06]),
};

export function cueFor(e) {
  switch (e.type) {
    case 'hit': return e.mine ? (e.heavy ? 'heavy' : 'hit') : null;
    case 'kill': return e.big ? 'boom' : 'kill';
    case 'shoot': return e.kind === 'ally' ? 'gun2' : ['pistol', 'nailgun', 'rifle'].includes(e.kind) ? 'gun' : e.kind === 'web' ? 'web' : 'sling';
    case 'blast': return { bomb: 'gas', flame: 'fire', spit: 'splat', gunfire: 'gun', laser: 'laser', gust: 'dash', debris: 'slam' }[e.kind] ?? 'boom';
    case 'strike': return e.atk === 'shot' ? 'gun' : e.atk === 'spit' ? 'splat' : 'swing';
    case 'mote': return 'mote'; case 'pluck': return 'pluck';
    case 'lureStart': case 'lured': case 'convert': case 'lock': return 'gate';
    case 'sour': case 'caught': case 'rebuff': case 'miss': return 'wrong';
    case 'bluff': return 'gas'; case 'bump': return 'land'; case 'turn': return 'tick';
    default: return CUES[e.type] ? e.type : null;
  }
}

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.want = null; this.cur = null; this.bufs = {}; this.last = {};
    this.session = audioSession({ gain: 0.9, muted: !!prefs.muted, connect: (ctx, out) => this.connect(ctx, out) });
  }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.connect(out);
    this.mus = ctx.createGain(); this.sfx = ctx.createGain(); this.duckG = ctx.createGain();
    this.musHold = ctx.createGain(); this.sfxHold = ctx.createGain(); this.vox = ctx.createGain();
    this.mus.connect(this.duckG).connect(this.musHold).connect(comp); this.sfx.connect(this.sfxHold).connect(comp); this.vox.connect(out);
    const n = ctx.sampleRate * 2; this.noise = ctx.createBuffer(1, n, ctx.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    // a short reverb send
    const ir = ctx.createBuffer(2, ctx.sampleRate * 1.5, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const a = ir.getChannelData(c); for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / a.length) ** 3; }
    const rev = ctx.createConvolver(); rev.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.25; this.sfx.connect(rev).connect(wet).connect(this.sfxHold);
    // ambience bed
    const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true; this.ambF = ctx.createBiquadFilter(); this.ambF.type = 'lowpass'; this.ambG = ctx.createGain(); this.ambG.gain.value = 0;
    src.connect(this.ambF).connect(this.ambG).connect(this.sfx); src.start();
    this.apply(); if (this.want) this.music(this.want);
  }
  apply() {
    this.session.mute(!!this.prefs.muted);
    if (!this.ctx) return; this.mus.gain.value = this.prefs.music * 0.7; this.sfx.gain.value = this.prefs.sfx * 0.8; this.vox.gain.value = (this.prefs.voice ?? 1) * T.voiceGain;
  }
  ambience(kind) {
    if (!this.ctx) return; const [f, g] = { forest: [700, 0.05], ship: [160, 0.25], wind: [900, 0.12], fire: [500, 0.15], space: [120, 0.12], none: [400, 0] }[kind] ?? [400, 0];
    this.ambF.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.5); this.ambG.gain.setTargetAtTime(g, this.ctx.currentTime, 0.5);
  }
  // Music and effects make room while someone speaks.
  hold(on) {
    if (!this.ctx) return; const n = this.ctx.currentTime, k = on ? T.voiceDuckInS : T.voiceDuckOutS;
    this.musHold.gain.setTargetAtTime(on ? T.voiceDuckMusic : 1, n, k); this.sfxHold.gain.setTargetAtTime(on ? T.voiceDuckSfx : 1, n, k);
  }
  duck(a = 0.5, t = 1) { if (!this.ctx) return; const g = this.duckG.gain, n = this.ctx.currentTime; g.cancelScheduledValues(n); g.setTargetAtTime(a, n, 0.05); g.setTargetAtTime(1, n + t, 0.4); }
  async music(name) {
    this.want = name; if (!this.ctx || this.cur?.name === name) return;
    try {
      this.bufs[name] ??= audio(name).then(b => new Promise((res, rej) => this.ctx.decodeAudioData(b, res, rej)));
      const buf = await this.bufs[name];
      if (this.want !== name || this.cur?.name === name) return;
      const t = this.ctx.currentTime;
      if (this.cur) { this.cur.g.gain.setTargetAtTime(0, t, 0.5); this.cur.s.stop(t + 3); }
      const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = buf; s.loop = true; s.loopStart = 0.5; s.loopEnd = buf.duration - 0.5;
      g.gain.value = 0; g.gain.setTargetAtTime(1, t, 0.6); s.connect(g).connect(this.mus); s.start(t, 0.5);
      this.cur = { name, s, g };
      for (const k of Object.keys(this.bufs)) if (k !== name && Object.keys(this.bufs).length > 2) delete this.bufs[k]; // decoded scores are large
    } catch { delete this.bufs[name]; }
  }
  play(name, k = 0) {
    const ctx = this.ctx; if (!ctx || !name || ctx.state !== 'running') return;
    const now = ctx.currentTime; if (now - (this.last[name] ?? -1) < 0.04) return; this.last[name] = now;
    let layers = CUES[name];
    if (name === 'mote') { const f = hz(PENTA[k % PENTA.length] + 12); layers = [['sine', f, f, 0.3, 0.16], ['sine', f * 2, f * 2, 0.15, 0.05]]; }
    if (name === 'pluck') { const f = hz(PENTA[k % 6]); layers = [['triangle', f, f, 0.8, 0.3], ['sine', f * 2, f * 2, 0.4, 0.1], ['sawtooth', f, f, 0.15, 0.1, 0, 2000]]; }
    if (!layers) return;
    if (name === 'win' || name === 'lose' || name === 'boom') this.duck(0.5, 1.2);
    const j = layers.length > 3 ? 1 : 0.94 + Math.random() * 0.12;
    for (const [kind, f0, f1, dur, gain, delay = 0, filt] of layers) {
      const t = now + delay, g = ctx.createGain(); let src;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      if (kind === 'n') {
        src = ctx.createBufferSource(); src.buffer = this.noise; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.8;
        f.frequency.setValueAtTime(f0 * j, t); f.frequency.exponentialRampToValueAtTime(f1 * j, t + dur); src.connect(f).connect(g); src.start(t, Math.random());
      } else {
        src = ctx.createOscillator(); src.type = kind; src.frequency.setValueAtTime(f0 * j, t); src.frequency.exponentialRampToValueAtTime(f1 * j, t + dur);
        if (filt) { const f = ctx.createBiquadFilter(); f.frequency.value = filt; src.connect(f).connect(g); } else src.connect(g);
        src.start(t);
      }
      g.connect(this.sfx); src.stop(t + dur + 0.05);
    }
  }
}
