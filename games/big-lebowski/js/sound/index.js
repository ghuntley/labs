// Score, ambience, effects and the mixer the voices play through.
// The rest of the game relies only on: new Sound(prefs), c, voice, spoken, onReady, apply(), setDuck(on),
// play(name, v, r), score(name), update(state, dt), CAPTIONS, decodeAudio, and for offline mixing `offline`.
import { audioSession } from '../../../audio-session.js';
import { T } from '../core/tuning.js';
import { Synth } from './synth.js';
import { TRACKS, SAMPLES, BEDS, LOOPED } from './tracks.js';

const REV = 'dev';
export const audioUrl = f => new URL(`../../assets/${f}?v=${REV}`, import.meta.url).href;
export const decodeAudio = (c, b) => new Promise((ok, no) => { const r = c.decodeAudioData(b, ok, no); r?.catch?.(no); });

// Captions for sounds that carry meaning.
export const CAPTIONS = { knock: 'Knocking', doorbell: 'Doorbell', phone: 'Phone ringing', cellphone: 'Cell phone ringing', beeper: 'Beeper', beep: 'Answering machine beeps', slam: 'Door slams',
  crash: 'Crash', smash: 'Glass shatters', strike: 'Pins crash', horn: 'Horn honks', siren: 'Siren', bark: 'Dog yaps', squeal: 'Squealing', splashbig: 'Big splash', boom: 'Boom', bang: 'Loud bang', warn: 'Incoming', snip: 'Snipping', buzzer: 'Buzzer',
  gunshot: 'Gunshot', burstfire: 'Gunfire', scream: 'Scream', thunder: 'Thunder', skid: 'Tyres screech', brake: 'Brakes squeal', cheer: 'Cheering', applause: 'Applause', gasp: 'Gasp',
  ignition: 'Engine starts', fireworks: 'Fireworks', chopper: 'Helicopter', gong: 'Gong', flush: 'Toilet flushes', scratch: 'Record scratch', whistle: 'Whistle', dun: 'Ominous chord' };

// low bed [gain, Hz], high bed [gain, Hz]
const AMB = { room: [0.05, 180, 0, 0], hall: [0.08, 260, 0.004, 900], alley: [0.14, 220, 0.012, 800], bar: [0.1, 240, 0.012, 700], diner: [0.08, 260, 0.012, 1200], store: [0.08, 200, 0.004, 2000],
  city: [0.16, 240, 0.008, 900], suburb: [0.08, 260, 0.004, 2000], night: [0.08, 260, 0.004, 3500], wind: [0.18, 420, 0.014, 1800], desert: [0.14, 400, 0.01, 2200], sea: [0.22, 500, 0.02, 1500],
  pool: [0.06, 300, 0.006, 2000], fire: [0.08, 200, 0.004, 3000], car: [0.3, 200, 0.01, 600], freeway: [0.3, 260, 0.03, 1200], party: [0.14, 300, 0.02, 900], drone: [0.16, 120, 0.004, 400], void: [0.06, 100, 0, 0], office: [0.05, 200, 0.003, 1500], theater: [0.07, 220, 0.004, 800], gallery: [0.06, 240, 0, 0], bath: [0.05, 300, 0.004, 2000], street: [0.18, 240, 0.01, 900], crowd: [0.16, 300, 0.02, 900], club: [0.2, 160, 0.02, 900], underwater: [0.3, 160, 0, 0] };
const LOOPF = { fire: 500, waves: 500, rain: 3000, whale: 400, compressor: 200, chopper: 150, traffic: 300, fan: 300, bubbles: 600, murmur: 700, bike: 200, engine: 160, roll: 140, pour: 1400, wind: 600, scrub: 2500, motor: 400, breath: 500, projector: 900, siren: 1000, crowd: 800, static: 3000, hum: 120 };

// How much room each recorded bed leaves for voices.
const ROOM = { hall: 0.22, theater: 0.2, gallery: 0.18, bath: 0.2, alley: 0.14 };
const BED_AT = 0.25;
const FIXED = /^(hit|perfect|sting|reveal|dream|wahwah|rimshot|dun|tada|gong|chime|doorbell|phone|cellphone|beeper|beep|dial|buzzer)$/;
const BIG = /^(strike|crash|boom|smash|slam|gunshot|burstfire|splashbig|thunder)$/;
// Effects wanted at once; the rest decode as they are first asked for, or in the background.
const FIRST = ['step', 'stepOut', 'take', 'paper', 'whoosh', 'clink', 'bowlrelease', 'pins', 'strike', 'thud', 'knock', 'door'];
let packBytes = null;
const fetchPack = () => (packBytes ||= fetch(audioUrl('sfx/pack.bin')).then(r => { if (!r.ok) throw new Error('sfx'); return r.arrayBuffer(); }).catch(() => (packBytes = null)));
async function decodeSample(c, n) {
  const e = SAMPLES[n], b = e && await fetchPack(); if (!b) return null;
  try { return { b: await decodeAudio(c, b.slice(e[0], e[0] + e[1])), takes: e[2], last: -1 }; } catch { return null; }
}

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.bufs = {}; this.last = {}; this.duck = false; this.onReady = null; this.loops = {}; this.loading = {};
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
    this.preload();
    this.onReady?.();
  }
  sample(n) { return (this.loading[n] ||= decodeSample(this.c, n).then(s => { if (s) this.syn.samples[n] = s; else delete this.loading[n]; return s; })); }
  async preload() {
    if (!Object.keys(SAMPLES).length) return;
    const q = [...new Set([...FIRST, ...Object.keys(SAMPLES)])].filter(n => SAMPLES[n]);
    // Phones keep fewer decoded; the rest arrive on demand.
    const cap = matchMedia?.('(pointer: coarse)').matches ? 40 : q.length;
    for (const n of q.slice(0, cap)) await this.sample(n);
  }
  apply() {
    this.session.mute(this.prefs.muted);
    if (!this.c) return;
    const t = this.c.currentTime, p = this.prefs;
    this.music.gain.setTargetAtTime(p.music * T.musicGain, t, 0.1); this.sfx.gain.setTargetAtTime(p.sfx * T.sfxGain, t, 0.05); this.amb.gain.setTargetAtTime(p.sfx * T.ambGain, t, 0.1);
    this.voice.gain.setTargetAtTime(p.voice * 1.1, t, 0.05);
    this.under.gain.cancelScheduledValues(t); this.under.gain.setTargetAtTime(this.duck ? 10 ** (-T.duckDb / 20) : 1, t, this.duck ? 0.12 : 0.6);
  }
  setDuck(d) { if (d !== this.duck) { this.duck = d; this.apply(); } }
  load(f) {
    if (this.bufs[f]) { const b = this.bufs[f]; delete this.bufs[f]; return (this.bufs[f] = b); }
    const dir = f.split('/')[0] + '/', same = Object.keys(this.bufs).filter(k => k.startsWith(dir));
    while (same.length >= 3) delete this.bufs[same.shift()];
    return (this.bufs[f] = fetch(audioUrl(f)).then(r => { if (!r.ok) throw new Error(f); return r.arrayBuffer(); }).then(b => decodeAudio(this.c, b)).catch(() => { delete this.bufs[f]; return null; }));
  }
  // Fetches a track ahead of need.
  warm(n) { if (this.c && TRACKS[n]) this.load(`music/${n}.mp3`); }
  loopSrc(b, at, len, to, from = 0) {
    const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; s.loop = true; s.loopStart = at; s.loopEnd = Math.min(b.duration, at + len);
    g.gain.value = 0; s.connect(g).connect(to); s.start(0, at + from); return { s, g };
  }
  drop(o, sec) { const t = this.c.currentTime; o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, sec / 4); try { o.s.stop(t + sec * 1.5); } catch { /* stopped */ } }
  async score(n) {
    this.want = n || null; const tr = TRACKS[n];
    if (!this.c || (this.cur?.n || null) === (tr ? n : null)) return;
    if (this.cur) { this.drop(this.cur, T.musicFadeSec); this.cur = null; }
    if (!tr) return;
    const b = await this.load(`music/${n}.mp3`); if (!b || this.want !== n || this.cur) return;
    const o = this.loopSrc(b, tr.start || 0, tr.len, this.music);
    o.g.gain.setTargetAtTime(1, this.c.currentTime, T.musicFadeSec / 4);
    this.cur = { n, ...o, at: this.c.currentTime }; this.syn.key = tr.key || 0;
  }
  // Seconds into the current track, for keeping gameplay in time. Zero is a downbeat.
  musicTime() {
    const tr = this.cur && TRACKS[this.cur.n]; if (!tr || this.c.state !== 'running') return null;
    return Math.max(0, this.c.currentTime - this.cur.at - (this.c.outputLatency || 0)) % tr.len;
  }
  play(name, v = 1, r = 1) {
    if (!this.syn || this.prefs.muted) return;
    const t = this.c.currentTime; if (t - (this.last[name] || -9) < 0.04) return; this.last[name] = t;
    const rate = FIXED.test(name) ? r : r * (1 + (Math.random() - 0.5) * 2 * T.pitchJitter);
    if (BIG.test(name) && v > 0.6 && !this.duck) { const g = this.under.gain; g.cancelScheduledValues(t); g.setTargetAtTime(10 ** (-T.impactDuckDb / 20), t, 0.02); g.setTargetAtTime(1, t + 0.35, 0.3); }
    if (SAMPLES[name] && !this.syn.samples[name]) {
      this.sample(name).then(s => { const now = this.c.currentTime; if (!s || now - t < 0.6) this.syn.play(name, now, v, rate); });
      return;
    }
    this.syn.play(name, t, v, rate);
  }
  async setBed(n) {
    this.bedWant = n;
    if (this.bedCur) { this.drop(this.bedCur, 1.2); this.bedCur = null; }
    if (!n || !BEDS[n]) return;
    const b = await this.load(`amb/${n}.mp3`); if (!b || this.bedWant !== n || this.bedCur) return;
    this.bedCur = this.loopSrc(b, BED_AT, BEDS[n], this.amb, Math.random() * BEDS[n]); this.bedCur.g.gain.setTargetAtTime(1, this.c.currentTime, 0.4);
  }
  loop(n) {
    let l = this.loops[n]; if (l) return l;
    if (LOOPED[n]) {
      l = this.loops[n] = { v: 0, r: 1 };
      this.load(`amb/loop_${n}.mp3`).then(b => { if (this.loops[n] !== l) return; if (!b) { delete this.loops[n]; return; } Object.assign(l, this.loopSrc(b, BED_AT, LOOPED[n], this.sfx, Math.random() * LOOPED[n])); l.s.playbackRate.value = l.r; l.g.gain.setTargetAtTime(l.v, this.c.currentTime, 0.05); });
      return l;
    }
    const f = LOOPF[n] || 500; return (this.loops[n] = { ...this.bed(f < 400 ? 'lowpass' : 'bandpass', f < 400 ? this.syn.brown : this.syn.noise, this.sfx), f });
  }
  // st: { amb, indoor, loops: {name: {v, r}}, walk: speed } or null for silence.
  update(st, dt) {
    if (!this.c) return;
    const t = this.c.currentTime, seen = this.seen ||= new Map();
    const set = (p, v, k = 0.3) => { const o = seen.get(p); if (o !== undefined && Math.abs(o - v) <= Math.abs(o) * 0.02 + 1e-4) return; seen.set(p, v); p.setTargetAtTime(v, t, k); };
    const name = st ? st.amb || (st.indoor ? 'room' : 'suburb') : null, rec = name && BEDS[name] ? name : null;
    if (rec !== (this.bedWant || null)) this.setBed(rec);
    const A = name && !rec ? AMB[name] : null;
    set(this.low.g.gain, A ? A[0] * 2 : 0); set(this.high.g.gain, A ? A[2] : 0);
    if (A) { set(this.low.fl.frequency, A[1]); set(this.high.fl.frequency, A[3] || 1000); }
    if (st) { set(this.room.gain, ROOM[name] || (st.indoor ? 0.1 : 0.03)); this.syn.wet = st.indoor ? 1 : 0.3; }
    const L = st?.loops || {};
    for (const n in L) {
      const l = this.loop(n), v = Math.min(1.5, L[n].v), r = Math.min(3, Math.max(0.3, L[n].r || 1)); l.idle = 0;
      if (l.fl) { set(l.g.gain, v * (l.f < 400 ? 0.8 : 0.12), 0.08); set(l.fl.frequency, l.f * r, 0.1); }
      else { l.v = v; l.r = r; if (l.g) { set(l.g.gain, v, 0.06); set(l.s.playbackRate, r, 0.08); } }
    }
    for (const n in this.loops) if (!L[n]) {
      const l = this.loops[n]; l.v = 0; l.idle = (l.idle || 0) + dt;
      if (l.g) set(l.g.gain, 0, 0.08);
      if (l.idle > 4 || !st) { if (l.g) { seen.delete(l.g.gain); this.drop(l, 0.3); } delete this.loops[n]; }
    }
    if (st?.walk > 0.8) { this.stepT = (this.stepT || 0) - dt * st.walk; if (this.stepT <= 0) { this.stepT = st.walk > 3 ? 1.3 : 0.8; this.play(st.indoor ? 'step' : 'stepOut', 0.8); } }
  }
}

// For the trailer: a player of effects on an offline context.
export async function offline(c, out, names = []) {
  const s = new Synth(c, out);
  await Promise.all([...new Set(names)].filter(n => SAMPLES[n]).map(async n => { const x = await decodeSample(c, n); if (x) s.samples[n] = x; }));
  return s;
}
