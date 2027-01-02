// Score, ambience, effects and the mixer the voices play through.
// The rest of the game relies only on: new Sound(prefs), c, voice, spoken, onReady, apply(), setDuck(on),
// play(name, v, r), score(name), update(state, dt), CAPTIONS, decodeAudio, and for offline mixing `offline`.
import { audioSession } from '../../../audio-session.js';
import { T } from '../core/tuning.js';
import { Synth } from './synth.js';
import { TRACKS, SAMPLES } from './tracks.js';

const REV = 'dev';
export const audioUrl = f => new URL(`../../assets/${f}?v=${REV}`, import.meta.url).href;
export const decodeAudio = (c, b) => new Promise((ok, no) => { const r = c.decodeAudioData(b, ok, no); r?.catch?.(no); });

// Captions for sounds that carry meaning.
export const CAPTIONS = { knock: 'Knocking', doorbell: 'Doorbell', phone: 'Phone ringing', cellphone: 'Cell phone ringing', beeper: 'Beeper', beep: 'Answering machine beeps', slam: 'Door slams',
  crash: 'Crash', smash: 'Glass shatters', strike: 'Pins crash', horn: 'Horn honks', siren: 'Siren', bark: 'Dog yaps', squeal: 'Squealing', splashbig: 'Big splash', boom: 'Boom', bang: 'Loud bang', warn: 'Incoming', snip: 'Snipping', buzzer: 'Buzzer' };

// low bed [gain, Hz], high bed [gain, Hz]
const AMB = { room: [0.05, 180, 0, 0], hall: [0.08, 260, 0.004, 900], alley: [0.14, 220, 0.012, 800], bar: [0.1, 240, 0.012, 700], diner: [0.08, 260, 0.012, 1200], store: [0.08, 200, 0.004, 2000],
  city: [0.16, 240, 0.008, 900], suburb: [0.08, 260, 0.004, 2000], night: [0.08, 260, 0.004, 3500], wind: [0.18, 420, 0.014, 1800], desert: [0.14, 400, 0.01, 2200], sea: [0.22, 500, 0.02, 1500],
  pool: [0.06, 300, 0.006, 2000], fire: [0.08, 200, 0.004, 3000], car: [0.3, 200, 0.01, 600], freeway: [0.3, 260, 0.03, 1200], party: [0.14, 300, 0.02, 900], drone: [0.16, 120, 0.004, 400], void: [0.06, 100, 0, 0], office: [0.05, 200, 0.003, 1500], theater: [0.07, 220, 0.004, 800], gallery: [0.06, 240, 0, 0], bath: [0.05, 300, 0.004, 2000], street: [0.18, 240, 0.01, 900], crowd: [0.16, 300, 0.02, 900], club: [0.2, 160, 0.02, 900], underwater: [0.3, 160, 0, 0] };
const LOOPF = { engine: 160, roll: 140, pour: 1400, wind: 600, scrub: 2500, motor: 400, breath: 500, projector: 900, siren: 1000, crowd: 800, static: 3000, hum: 120 };

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.bufs = {}; this.last = {}; this.duck = false; this.onReady = null; this.loops = {};
    this.session = audioSession({ muted: prefs.muted, connect: (c, o) => this.connect(c, o) });
  }
  connect(c, out) {
    this.c = c;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 3; comp.connect(out);
    const bus = to => { const g = c.createGain(); g.connect(to); return g; };
    this.under = bus(comp); this.music = bus(this.under); this.sfx = bus(comp); this.amb = bus(this.under); this.voice = bus(comp);
    this.syn = new Synth(c, this.sfx);
    this.room = c.createGain(); this.room.gain.value = 0.08; this.spoken = c.createGain(); this.spoken.connect(this.voice);
    const rv = c.createConvolver(), rg = bus(this.voice); rv.buffer = this.syn.verb.buffer; rg.gain.value = 0.3; this.spoken.connect(this.room).connect(rv).connect(rg);
    this.bed = (type, buf, to = this.amb) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; const g = bus(to); g.gain.value = 0; s.connect(fl).connect(g); s.start(0, Math.random() * 2); return { fl, g, s }; };
    this.low = this.bed('lowpass', this.syn.brown); this.high = this.bed('bandpass', this.syn.noise);
    this.apply(); if (this.want) this.score(this.want);
    for (const n of SAMPLES) this.load(`sfx/${n}.mp3`).then(b => { if (b) this.syn.samples[n] = b; });
    this.onReady?.();
  }
  apply() {
    this.session.mute(this.prefs.muted);
    if (!this.c) return;
    const t = this.c.currentTime, p = this.prefs;
    this.music.gain.setTargetAtTime(p.music * 0.7, t, 0.1); this.sfx.gain.setTargetAtTime(p.sfx * 0.8, t, 0.05); this.amb.gain.setTargetAtTime(p.sfx * 0.9, t, 0.1);
    this.voice.gain.setTargetAtTime(p.voice * 1.1, t, 0.05);
    this.under.gain.setTargetAtTime(this.duck ? 10 ** (-T.duckDb / 20) : 1, t, this.duck ? 0.12 : 0.6);
  }
  setDuck(d) { if (d !== this.duck) { this.duck = d; this.apply(); } }
  load(f) {
    if (this.bufs[f]) return this.bufs[f];
    const tracks = Object.keys(this.bufs).filter(k => k.startsWith('music/'));
    while (tracks.length >= 3) delete this.bufs[tracks.shift()];
    return (this.bufs[f] = fetch(audioUrl(f)).then(r => { if (!r.ok) throw new Error(f); return r.arrayBuffer(); }).then(b => decodeAudio(this.c, b)).catch(() => { delete this.bufs[f]; return null; }));
  }
  async score(n) {
    this.want = n || null; const tr = TRACKS[n];
    if (!this.c || (this.cur?.n || null) === (tr ? n : null)) return;
    if (this.cur) { const o = this.cur; o.g.gain.setTargetAtTime(0, this.c.currentTime, T.musicFadeSec / 3); o.s.stop(this.c.currentTime + T.musicFadeSec * 2); this.cur = null; }
    if (!tr) return;
    const b = await this.load(`music/${n}.mp3`); if (!b || this.want !== n || this.cur) return;
    const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; s.loop = true; s.loopStart = tr.start || 0; s.loopEnd = Math.min(b.duration, (tr.start || 0) + tr.len);
    g.gain.value = 0; g.gain.setTargetAtTime(1, this.c.currentTime, T.musicFadeSec / 3); s.connect(g).connect(this.music); s.start(0, tr.start || 0);
    this.cur = { n, s, g, at: this.c.currentTime };
  }
  // Seconds into the current track, for keeping gameplay in time.
  musicTime() { const tr = this.cur && TRACKS[this.cur.n]; return tr ? (this.c.currentTime - this.cur.at) % tr.len : null; }
  play(name, v = 1, r = 1) {
    if (!this.syn || this.prefs.muted) return;
    const t = this.c.currentTime; if (t - (this.last[name] || -9) < 0.04) return; this.last[name] = t;
    this.syn.play(name, t, v, /^(hit|perfect)$/.test(name) ? r : r * (1 + (Math.random() - 0.5) * 2 * T.pitchJitter));
  }
  // st: { amb, indoor, loops: {name: {v, r}}, walk: speed } or null for silence.
  update(st, dt) {
    if (!this.c) return;
    const t = this.c.currentTime, seen = this.seen ||= new Map();
    const set = (p, v, k = 0.3) => { const o = seen.get(p); if (o !== undefined && Math.abs(o - v) <= Math.abs(o) * 0.02 + 1e-4) return; seen.set(p, v); p.setTargetAtTime(v, t, k); };
    const A = st ? AMB[st.amb || (st.indoor ? 'room' : 'suburb')] : null;
    set(this.low.g.gain, A ? A[0] * 2 : 0); set(this.high.g.gain, A ? A[2] : 0);
    if (A) { set(this.low.fl.frequency, A[1]); set(this.high.fl.frequency, A[3] || 1000); set(this.room.gain, st.indoor ? 0.1 : 0.03); }
    const L = st?.loops || {};
    for (const n in L) { const f = LOOPF[n] || 500; const l = this.loops[n] ||= this.bed(f < 400 ? 'lowpass' : 'bandpass', f < 400 ? this.syn.brown : this.syn.noise, this.sfx); set(l.g.gain, L[n].v * (f < 400 ? 0.8 : 0.12), 0.08); set(l.fl.frequency, f * (L[n].r || 1), 0.1); }
    for (const n in this.loops) if (!L[n]) set(this.loops[n].g.gain, 0, 0.1);
    if (st?.walk > 0.8) { this.stepT = (this.stepT || 0) - dt * st.walk; if (this.stepT <= 0) { this.stepT = st.walk > 3 ? 1.3 : 0.8; this.play(st.indoor ? 'step' : 'stepOut', 0.8); } }
  }
}

// For the trailer: a player of effects on an offline context.
export async function offline(c, out, names = []) {
  const s = new Synth(c, out);
  await Promise.all(SAMPLES.filter(n => names.includes(n)).map(async n => { s.samples[n] = await c.decodeAudioData(await (await fetch(audioUrl(`sfx/${n}.mp3`))).arrayBuffer()); }));
  return s;
}
