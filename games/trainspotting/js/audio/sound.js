// Score, ambience, effects and the mixer the voices play through.
import { audioSession } from '../../../audio-session.js';
import { TRACKS, SAMPLES } from './tracks.js';
import { Synth, decodeAudio } from './synth.js';
import { T } from '../core/tuning.js';
import { asset } from '../core/rev.js';

export { decodeAudio };
export const CAPTIONS = { knock: 'Knocking', phone: 'Phone ringing', ring: 'Phone ringing', buzzer: 'Door buzzer', smash: 'Glass smashes', brakes: 'Brakes squeal', horn: 'Car horn', siren: 'Siren', alarm: 'Alarm', whistle: 'Whistle', slam: 'Door slams', bolt: 'Bolts slide shut', heartbeat: 'Heartbeat', cheer: 'Cheering', bark: 'Dog barks', meow: 'Kitten mews' };

const AMB = {
  room: [0.05, 180, 0, 0], flat: [0.06, 160, 0.003, 500], pub: [0.07, 260, 0.012, 700], crowd: [0.09, 300, 0.02, 800], club: [0.2, 140, 0.01, 900],
  street: [0.14, 240, 0.008, 900], traffic: [0.22, 300, 0.015, 1000], night: [0.08, 220, 0.004, 2000], park: [0.07, 350, 0.006, 2500], moor: [0.18, 420, 0.014, 1800],
  wind: [0.16, 420, 0.012, 1800], rain: [0.14, 500, 0.06, 3500], train: [0.25, 200, 0.01, 700], coach: [0.25, 160, 0.006, 600], hospital: [0.07, 240, 0.004, 1200],
  office: [0.06, 220, 0.004, 1000], underwater: [0.3, 220, 0, 0], drone: [0.18, 120, 0.004, 400], quiet: [0, 100, 0, 0],
};
const EVENTS = { nothing: 'deny', won: 'goal', fail: 'fail', end: 'done', chose: 'ui' };

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.bufs = {}; this.last = {}; this.duck = false; this.stepT = 0; this.onReady = null; this.level = 0.5;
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
    const bed = (type, buf) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; const g = bus(this.amb); g.gain.value = 0; s.connect(fl).connect(g); s.start(0, Math.random() * 2); return { fl, g }; };
    this.low = bed('lowpass', this.syn.brown); this.high = bed('bandpass', this.syn.noise);
    this.apply(); if (this.want) this.score(this.want);
    for (const n of SAMPLES) this.load(`sfx/${n}.mp3`).then(b => { if (b) this.syn.samples[n] = b; });
    this.onReady?.();
  }
  apply() {
    this.session.mute(this.prefs.muted); if (!this.c) return;
    const t = this.c.currentTime, p = this.prefs;
    this.music.gain.setTargetAtTime(p.music * 0.7, t, 0.1); this.sfx.gain.setTargetAtTime(p.sfx * 0.8, t, 0.05); this.amb.gain.setTargetAtTime(p.sfx * 0.9, t, 0.1);
    this.voice.gain.setTargetAtTime(p.voice * 1.1, t, 0.05);
    this.under.gain.setTargetAtTime(this.duck ? 10 ** (-T.duckDb / 20) : 1, t, this.duck ? 0.12 : 0.6);
  }
  setDuck(d) { if (d !== this.duck) { this.duck = d; this.apply(); } }
  load(f) {
    if (this.bufs[f]) return this.bufs[f];
    const tracks = Object.keys(this.bufs).filter(k => k.startsWith('music/')); while (tracks.length >= 3) delete this.bufs[tracks.shift()];
    return (this.bufs[f] = fetch(asset(f, 'music')).then(r => { if (!r.ok) throw new Error(f); return r.arrayBuffer(); }).then(b => decodeAudio(this.c, b)).catch(() => { delete this.bufs[f]; return null; }));
  }
  async score(n) {
    this.want = n; if (!this.c || (this.cur?.n || null) === (n || null)) return;
    if (this.cur) { const o = this.cur; o.g.gain.setTargetAtTime(0, this.c.currentTime, T.musicFadeSec / 3); o.s.stop(this.c.currentTime + T.musicFadeSec * 2); this.cur = null; }
    if (!n || !TRACKS[n]) return;
    const b = await this.load(`music/${n}.mp3`); if (!b || this.want !== n || this.cur) return;
    const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; s.loop = true; s.loopStart = 0.5; s.loopEnd = Math.min(b.duration, 0.5 + TRACKS[n]);
    g.gain.value = 0; g.gain.setTargetAtTime(1, this.c.currentTime, T.musicFadeSec / 3); s.connect(g).connect(this.music); s.start(0, 0.5); this.cur = { n, s, g };
  }
  // 0..1, how hard the music should push.
  intensity(v) { this.level = v; }
  play(name, v = 1, r = 1) {
    if (!this.syn || this.prefs.muted) return;
    const t = this.c.currentTime; if (t - (this.last[name] || -9) < 0.04) return; this.last[name] = t;
    this.syn.play(name, t, v, r * (1 + (Math.random() - 0.5) * 2 * T.pitchJitter));
  }
  handle(e, x) { if (e === 'sfx') this.play(x.name, x.v, x.r); else if (EVENTS[e]) this.play(EVENTS[e], 0.7); }
  update(d, dt) {
    if (!this.c) return;
    const t = this.c.currentTime, on = d && d.mode !== 'load' && d.mode !== 'idle';
    const name = on ? d.ambName || (d.w.indoor ? 'room' : 'street') : null, A = on ? AMB[name] || AMB.room : null;
    if (on) { this.score(d.musicName); this.intensity(d.intensity); }
    this.low.g.gain.setTargetAtTime(A ? A[0] * 2 : 0, t, 0.4); this.high.g.gain.setTargetAtTime(A ? A[2] : 0, t, 0.4);
    if (!A) return;
    this.low.fl.frequency.setTargetAtTime(A[1], t, 0.4); this.high.fl.frequency.setTargetAtTime(A[3] || 1000, t, 0.4);
    this.room.gain.setTargetAtTime(d.w.indoor ? 0.1 : 0.03, t, 0.3);
    const b = d.me.b;
    if (b.speed > 0.8 && (d.roam || d.game) && !b.free && !d.frozen) { this.stepT -= dt * b.speed; if (this.stepT <= 0) { this.stepT = b.speed > 3 ? 1.4 : 0.8; this.play(d.w.indoor ? 'step' : 'stepout', d.me.gait === 'sneak' ? 0.4 : 1); } }
  }
}
