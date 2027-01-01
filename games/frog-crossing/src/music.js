// Original sequenced tunes, one per biome, layered by intensity.
import { midi } from './synth.js';

// Each song: eight bars of eight quavers. Chords and melody are semitones
// above the root; _ is a rest.
const _ = null;
export const SONGS = [
  { // Clover Commons: bouncy marimba strut in C
    name: 'Clover Strut', bpm: 118, root: 60, swing: 0.12, lead: 'marimba', bass: 'tuba',
    chords: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14], [0, 4, 7], [-3, 0, 4], [2, 5, 9], [7, 11, 14]],
    mel: [
      [12, _, 16, 19, _, 16, 21, 19], [16, _, 12, _, 9, 12, _, _], [17, _, 16, 17, _, 21, 19, 17], [14, _, 19, _, _, 14, 16, 17],
      [19, _, 24, 23, _, 19, 16, _], [21, _, 19, 16, _, 12, 16, _], [17, 16, 14, _, 17, _, 21, _], [19, _, _, 18, 19, _, _, _],
    ],
    drums: 'strut',
  },
  { // Maple Hollow: lilting pluck in A dorian-ish
    name: 'Leaves on the Line', bpm: 108, root: 57, swing: 0.16, lead: 'pluck', bass: 'upright',
    chords: [[0, 3, 7], [5, 9, 12], [0, 3, 7], [7, 10, 14], [-4, 0, 3], [3, 7, 10], [5, 9, 12], [7, 11, 14]],
    mel: [
      [12, 15, 19, _, 17, 15, 12, _], [14, _, 17, 21, _, 17, _, _], [19, _, 22, 19, 17, _, 15, _], [14, _, _, 10, 14, _, _, _],
      [15, _, 20, _, 19, 15, 12, _], [15, 17, 19, _, 22, _, 19, _], [21, _, 17, _, 14, 17, 21, _], [23, _, 19, _, 14, _, 11, _],
    ],
    drums: 'brush',
  },
  { // Neon Junction: synth drive in E minor
    name: 'Rush Hour Glow', bpm: 126, root: 52, swing: 0, lead: 'synth', bass: 'synth',
    chords: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5], [0, 3, 7], [-4, 0, 3], [5, 8, 12], [7, 11, 14]],
    mel: [
      [24, _, 19, 24, _, 22, 19, _], [20, _, 24, _, 27, _, 24, _], [22, _, 19, 22, _, 26, 27, _], [26, _, _, 22, _, 17, _, _],
      [24, 24, _, 27, _, 26, 24, _], [24, _, 20, _, 24, 27, _, 31], [29, _, 27, _, 24, _, 20, _], [23, _, 26, _, 31, _, _, _],
    ],
    drums: 'four',
  },
  { // Frostnip Pass: music-box bells in F
    name: 'Snowglobe Skip', bpm: 112, root: 65, swing: 0.08, lead: 'bell', bass: 'upright',
    chords: [[0, 4, 7], [4, 7, 11], [5, 9, 12], [0, 4, 7], [-3, 0, 4], [2, 5, 9], [5, 9, 12], [7, 11, 14]],
    mel: [
      [7, _, 12, _, 11, 12, 14, _], [11, _, 7, _, 4, _, _, _], [9, _, 12, _, 17, 16, 14, _], [12, _, _, _, 7, _, _, _],
      [9, 12, 16, _, 14, 12, 9, _], [14, _, 9, _, 5, _, 9, _], [12, _, 9, 12, _, 17, 16, _], [14, _, 11, _, 7, _, _, _],
    ],
    drums: 'sleigh',
  },
  { // Sunbake Canyon: twangy gallop in D mixolydian
    name: 'Dust Devil Gallop', bpm: 124, root: 62, swing: 0.1, lead: 'twang', bass: 'tuba',
    chords: [[0, 4, 7], [-2, 2, 5], [5, 9, 12], [0, 4, 7], [0, 4, 7], [-2, 2, 5], [-5, -1, 2], [-5, -1, 2]],
    mel: [
      [7, _, 7, 9, 12, _, 9, _], [10, _, 9, 7, 5, _, _, _], [5, 9, 12, _, 14, 12, 9, _], [7, _, 4, _, 0, _, _, _],
      [12, _, 12, 14, 16, _, 12, _], [14, _, 10, _, 17, _, 14, _], [11, _, 14, 11, 7, _, 11, _], [14, _, _, 13, 14, _, 7, _],
    ],
    drums: 'gallop',
  },
];

export class Music {
  constructor(synth) {
    this.s = synth;
    this.song = 0;
    this.next = 0;
    this.i = 0; // eighth-note counter
    this.level = 1; // 0 calm, 1 groove, 2 driving, 3 frenzy
    this.want = 0;
    this.playing = false;
    const c = synth.ctx;
    this.bus = c.createGain();
    this.filter = c.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 18000;
    const send = c.createGain(); send.gain.value = 0.5;
    this.bus.connect(this.filter); this.filter.connect(synth.music);
    this.filter.connect(send); send.connect(synth.verbIn);
  }
  get root() { const r = SONGS[this.song].root; return r < 58 ? r + 12 : r; }
  start(song = this.song) {
    this.song = this.want = song;
    if (this.playing) return;
    this.playing = true; this.i = 0; this.next = this.s.now + 0.08;
  }
  stop() { this.playing = false; }
  setSong(n) { this.want = n; }
  muffle(on) { this.filter.frequency.setTargetAtTime(on ? 700 : 18000, this.s.now, 0.08); }

  // Schedule everything up to `until` (context seconds).
  pump(until = this.s.ctx.currentTime + 0.15) {
    if (!this.playing) return;
    if (this.next < this.s.now - 0.3) this.next = this.s.now + 0.05;
    const keep = this.s.when;
    while (this.next < until) {
      if (this.i % 8 === 0 && this.want !== this.song) { this.song = this.want; this.i = 0; }
      const S = SONGS[this.song];
      const e = 60 / (S.bpm * (this.level >= 3 ? 1.12 : 1)) / 2;
      this.s.when = this.next + (this.i % 2 ? e * S.swing : 0);
      this.tick(S, this.i, e);
      this.next += e;
      this.i++;
    }
    this.s.when = keep;
  }

  tick(S, i, e) {
    const s = this.s, bus = this.bus;
    const bar = Math.floor(i / 8) % 8, b = i % 8, pass = Math.floor(i / 64) % 4;
    const ch = S.chords[bar], R = S.root, L = this.level;
    const T = o => s.tone({ bus, ...o });
    const N = o => s.noise({ bus, ...o });

    // Drums
    const kick = (v = 0.5) => { T({ f: 130, f2: 45, dur: 0.16, slide: 0.1, vol: v * 0.6 }); };
    const snare = (v = 0.16) => { N({ f: 1900, dur: 0.13, vol: v, q: 0.7 }); T({ f: 210, f2: 160, dur: 0.07, vol: v * 0.8, type: 'triangle' }); };
    const hat = (v = 0.05, d = 0.03) => N({ f: 8000, ft: 'highpass', dur: d, vol: v });
    const clap = (v = 0.12) => { for (let k = 0; k < 3; k++) N({ f: 1300, at: k * 0.012, dur: 0.08, vol: v, q: 1.2 }); };
    if (L >= 1) {
      switch (S.drums) {
        case 'four':
          if (b % 2 === 0) kick(0.55);
          if (b % 2 === 1) hat(0.07, 0.08);
          if (b === 2 || b === 6) clap(0.13);
          break;
        case 'brush':
          if (b === 0 || b === 5) kick(0.4);
          if (b === 2 || b === 6) N({ f: 3000, dur: 0.12, a: 0.02, vol: 0.07 });
          hat(b % 2 ? 0.025 : 0.04, 0.05);
          break;
        case 'sleigh':
          if (b === 0 || b === 4) kick(0.35);
          if (b === 2 || b === 6) T({ f: 1800, dur: 0.03, vol: 0.06, type: 'triangle' });
          N({ f: 7000, dur: 0.07, vol: b % 2 ? 0.03 : 0.05, q: 3 }); N({ f: 9000, at: e / 2, dur: 0.04, vol: 0.02, q: 3 });
          break;
        case 'gallop':
          if (b === 0 || b === 3 || b === 4) kick(0.45);
          if (b === 2 || b === 6) snare(0.13);
          T({ f: b % 2 ? 900 : 1200, at: 0, dur: 0.03, vol: 0.05 }); if (b % 2) T({ f: 700, at: e / 2, dur: 0.03, vol: 0.04 });
          break;
        default:
          if (b === 0 || b === 4 || (b === 7 && bar % 2)) kick(0.45);
          if (b === 2 || b === 6) clap(0.1);
          hat(b % 2 ? 0.05 : 0.03);
      }
      if (L >= 2) { hat(0.035, 0.02); N({ f: 9000, ft: 'highpass', at: e / 2, dur: 0.02, vol: 0.035 }); }
      if (L >= 2 && bar % 4 === 3 && b >= 6) { snare(0.1); s.noise({ bus, f: 2200, at: e / 2, dur: 0.08, vol: 0.1 }); }
    } else if (b % 2 === 1) hat(0.02, 0.05);

    // Bass
    const bn = R - 12 + ch[0] - (R - 12 + ch[0] > 52 ? 12 : 0);
    if (S.bass === 'synth') {
      const n = bn + (b % 2 ? 12 : 0);
      if (L >= 1 || b % 2 === 0) T({ f: midi(n), type: 'sawtooth', dur: e * 0.9, vol: 0.13, lp: 900, lp2: 160, q: 4 });
    } else if (S.bass === 'tuba') {
      const pat = L >= 2 ? [0, _, 7, 0, _, 0, 7, 12] : [0, _, _, 7, 0, _, 7, _];
      if (pat[b] !== null && (L >= 1 || b === 0)) {
        T({ f: midi(bn + pat[b]), type: 'triangle', dur: e * 1.3, vol: 0.3, a: 0.01 });
        T({ f: midi(bn + pat[b]), type: 'square', dur: e * 0.8, vol: 0.05, lp: 500, a: 0.01 });
      }
    } else {
      const pat = [0, _, _, 7, _, _, 12, _];
      const walk = L >= 2 ? [0, _, 7, _, 12, _, 7, 10] : pat;
      if (walk[b] !== null) { T({ f: midi(bn + walk[b]), f2: midi(bn + walk[b]) * 0.995, dur: e * 2.2, vol: 0.32, a: 0.008 }); T({ f: midi(bn + walk[b] + 12), type: 'triangle', dur: 0.08, vol: 0.06 }); }
    }

    // Chords
    const cr = R < 58 ? R + 12 : R;
    if (S.lead === 'synth' || S.lead === 'bell') {
      if (b === 0) for (const n of ch) for (const d of [-7, 7]) T({ f: midi(cr + n - (S.lead === 'bell' ? 12 : 0)), detune: d, type: S.lead === 'bell' ? 'triangle' : 'sawtooth', a: 0.25, hold: e * 5, dur: e * 3, vol: S.lead === 'bell' ? 0.035 : 0.022, lp: 1400 });
      if (L >= 1) { const arp = ch[[0, 1, 2, 1, 0, 2, 1, 2][b]] + (b > 3 ? 12 : 0); T({ f: midi(cr + arp), type: S.lead === 'bell' ? 'sine' : 'square', dur: 0.12, vol: S.lead === 'bell' ? 0.05 : 0.025, lp: 2400 }); }
    } else if (L >= 1 ? b % 2 === 1 : b === 0 || b === 4) {
      // Off-beat skank.
      ch.forEach((n, k) => T({ f: midi(cr + n), at: k * 0.008, type: 'triangle', dur: L >= 1 ? 0.11 : 0.5, vol: 0.055, lp: 2200 }));
    }

    // Lead. Rests on some passes at low intensity so it never nags.
    const m = S.mel[bar][b];
    const leadOn = L >= 2 || (L >= 1 ? pass !== 3 : pass % 2 === 1);
    if (m !== null && leadOn) {
      const nn = R + m;
      switch (S.lead) {
        case 'marimba': s.marimba(nn, 0, 0.2, bus); if (pass === 2 || L >= 3) s.bell(nn + 12, 0, 0.035, bus, 0.3); break;
        case 'pluck': s.pluck(nn, 0, 0.17, bus, 0.35); if (pass === 2) T({ f: midi(nn + 12), dur: 0.3, vol: 0.04, a: 0.03, vib: 5, vibAmt: 5 }); break;
        case 'bell': s.bell(nn, 0, 0.11, bus, 0.8); if (L >= 2) s.marimba(nn, 0, 0.1, bus); break;
        case 'synth':
          for (const d of [-8, 8]) T({ f: midi(nn), detune: d, type: 'sawtooth', dur: e * 1.4, vol: 0.045, lp: 3200, lp2: 700, q: 2 });
          T({ f: midi(nn), at: e * 1.5, type: 'square', dur: 0.12, vol: 0.012, lp: 1500 });
          break;
        case 'twang':
          T({ f: midi(nn) * 0.97, f2: midi(nn), slide: 0.04, type: 'sawtooth', dur: 0.3, vol: 0.07, lp: 2600, lp2: 500, q: 3 });
          T({ f: midi(nn), type: 'triangle', dur: 0.3, vol: 0.12 });
          break;
      }
      if (L >= 3) T({ f: midi(nn + 12), type: 'square', dur: 0.1, vol: 0.025, lp: 4000 });
    }
  }
}
