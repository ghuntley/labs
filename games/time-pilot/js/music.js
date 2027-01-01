// Original chiptune-orchestral score: one theme per era, a boss theme and a title theme.
// Each song is 8 bars of 16 steps. Layers: base (bass, chords), drive (drums, arp), lead.
import { mtof } from './synth.js';

const N = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const note = s => { const m = /^([A-G])([#b]?)(\d)$/.exec(s); return 12 * (+m[3] + 1) + N[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); };
// "E5 . G5 - ..." : one token per eighth note; '-' holds, '.' rests.
function mel(str) {
  const out = []; let cur = null;
  str.trim().split(/\s+/).filter(x => x !== '|').forEach((tok, i) => {
    if (tok === '-') { if (cur) cur.len += 2; return; }
    cur = null;
    if (tok !== '.') out.push(cur = { at: i * 2, n: note(tok), len: 2 });
  });
  return out;
}
const CH = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], M7: [0, 4, 7, 11], s: [0, 5, 7] };
function chords(str) {
  return str.split(' ').map(c => { const m = /^([A-G][#b]?)(.*)$/.exec(c); const r = note(m[1] + '3'); return { root: r > 50 ? r - 12 : r, iv: CH[m[2]] }; });
}

export const SONGS = {
  title: { bpm: 112, ch: chords('Am F C G Am F G E'), lead: 'brass', bass: 'x..x..x.x..x..x.', kick: 'x.....x.x.......', snare: '....x.......x...', hat: '..x...x...x...x.', arp: 2, comp: 'pad',
    mel: mel(`A4 - - E5 - - D5 C5 | C5 - - - A4 - - - | G4 - C5 - E5 - G5 - | G5 - - - D5 - - - |
              A4 - - E5 - - D5 C5 | F5 - - - E5 - C5 - | D5 - - - B4 - D5 - | E5 - - - - - . .`) },
  // 1910: jaunty music-hall march
  e0: { bpm: 132, ch: chords('C C G7 C F C G7 C'), lead: 'reed', bass: 'x...o...x...o...', kick: 'x.......x.......', snare: '....x.......x.x.', hat: 'x.x.x.x.x.x.x.x.', arp: 0, comp: 'stab', swing: 0.12,
    mel: mel(`E5 . G5 . C6 - G5 . | E5 G5 A5 G5 E5 - . . | D5 . F5 . B5 - A5 . | G5 - E5 - C5 - . . |
              A5 . A5 G5 F5 - A5 . | G5 . G5 F5 E5 - G5 . | F5 E5 D5 . G5 . B4 . | C5 - E5 - C5 . . .`) },
  // 1940: driving swing-minor
  e1: { bpm: 144, ch: chords('Dm Dm Gm A7 Dm Bb Gm A7'), lead: 'brass', bass: 'x..xo..xx..xo.x.', kick: 'x.....x.x.......', snare: '....x..x.x..x...', hat: 'x.xxx.xxx.xxx.xx', arp: 0, comp: 'stab', swing: 0.16,
    mel: mel(`D5 - - F5 - - A5 - | G5 F5 E5 - D5 - . . | G5 - - Bb5 - - A5 G5 | A5 - - - E5 - C#5 . |
              D5 - - F5 - - A5 - | D6 - - C6 Bb5 - F5 . | G5 - Bb5 - A5 - G5 . | E5 - - - C#5 - . .`) },
  // 1970: fuzzy funk rock
  e2: { bpm: 108, ch: chords('Em7 Em7 A7 Em7 C D Em7 B7'), lead: 'fuzz', bass: 'x..x..xox..x.ox.', kick: 'x.....x...x.....', snare: '....x.......x..x', hat: 'x.x.x.x.x.x.x.xo', arp: 0, comp: 'funk', swing: 0.08,
    mel: mel(`E5 - G5 A5 - . B5 . | . . A5 G5 E5 - . . | C#5 - E5 . G5 - E5 . | E5 - - - . . . . |
              G5 - E5 G5 - . C6 . | A5 - F#5 A5 - . D6 . | B5 - A5 G5 E5 - G5 . | F#5 - - - D#5 - . .`) },
  // 1982: outrun synthwave
  e3: { bpm: 124, ch: chords('Am F C G Am F D E'), lead: 'saw', bass: 'xoxoxoxoxoxoxoxo', kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..o...o...o...o.', arp: 1, comp: 'pad',
    mel: mel(`A5 - - - E5 - A5 - | C6 - - - A5 - - . | G5 - - - E5 - G5 - | B5 - - - G5 - . . |
              A5 - - - C6 - E6 - | D6 - C6 - A5 - - . | F#5 - A5 - D6 - C6 . | B5 - - - G#5 - . .`) },
  // 2001: glassy space arps
  e4: { bpm: 136, ch: chords('Cm Ab Eb Bb Cm Ab Fm G'), lead: 'bell', bass: 'x..x..x...x..x..', kick: 'x.....x...x.....', snare: '....x.......x...', hat: 'xxx.xxx.xxx.xxx.', arp: 1, comp: 'pad',
    mel: mel(`G5 . C6 . D6 . Eb6 - | . . C6 . Ab5 - . . | G5 . Bb5 . Eb6 . D6 - | . . Bb5 . F5 - . . |
              Eb6 - D6 . C6 . G5 . | Ab5 - C6 . Eb6 - . . | F6 - Eb6 . C6 . Ab5 . | G5 - - - B5 - D6 .`) },
  boss: { bpm: 152, ch: chords('Em Em C D Em Em C B7'), lead: 'saw', bass: 'xxxoxxxoxxxoxxxo', kick: 'x..x..x.x..x..x.', snare: '....x.......x.xx', hat: 'x.x.x.x.x.x.x.x.', arp: 1, comp: 'stab',
    mel: mel(`E5 . E5 G5 . E5 B5 . | A5 . G5 . F#5 . D5 . | E5 . E5 G5 . C6 - . | A5 - - . F#5 - . . |
              B5 . B5 C6 . B5 G5 . | E6 - D6 . B5 - G5 . | C6 . B5 . G5 . E5 . | D#5 - F#5 - B5 - . .`) },
};
for (const s of Object.values(SONGS)) { s.byStep = new Map(s.mel.map(m => [m.at, m])); }

function lead(s, kind, t, n, dur, bus, v = 1) {
  const f = mtof(n);
  switch (kind) {
    case 'reed': s.tone(t, f, dur, { type: 'square', vol: 0.05 * v, lp: 2200, a: 0.01, hold: 0.6, bus, verb: 1 }); s.tone(t, f * 2, dur * 0.7, { type: 'triangle', vol: 0.03 * v, bus }); break;
    case 'brass': for (const d of [-7, 7]) s.tone(t, f, dur, { type: 'sawtooth', detune: d, vol: 0.04 * v, lp: 900, lpTo: 2600, a: 0.03, hold: 0.7, bus, verb: 1 }); break;
    case 'fuzz': s.tone(t, f, dur, { type: 'sawtooth', vol: 0.055 * v, lp: 1800, q: 4, a: 0.01, hold: 0.6, bus, echo: 1 }); s.tone(t, f / 2, dur, { type: 'square', vol: 0.03 * v, lp: 900, hold: 0.6, bus }); break;
    case 'saw': for (const d of [-10, 10]) s.tone(t, f, dur, { type: 'sawtooth', detune: d, vol: 0.035 * v, lp: 3200, lpTo: 1200, a: 0.01, hold: 0.6, bus, verb: 1, echo: 1 }); break;
    case 'bell': s.tone(t, f, dur + 0.4, { type: 'sine', vol: 0.1 * v, bus, verb: 1, echo: 1 }); s.tone(t, f * 3.01, 0.25, { type: 'sine', vol: 0.025 * v, bus }); break;
  }
}

// Schedule one sixteenth step. level 0 calm, 1 normal, 2 intense.
export function playStep(s, song, step, t, level = 2, bus = s.duck, key = 0) {
  const S = SONGS[song], spb = 60 / S.bpm / 4;
  const i = step % 128, bar = i >> 4, st = i & 15, ch = S.ch[bar];
  if (S.swing && st % 4 === 2) t += S.swing * spb * 2;
  const root = ch.root + key;
  const loop = Math.floor(step / 128);
  // bass
  const b = S.bass[st];
  if (b !== '.') {
    const n = root - 12 + (b === 'o' ? (S.comp === 'stab' && song === 'e0' ? 7 : 12) : 0);
    const type = song === 'e0' ? 'triangle' : 'sawtooth';
    s.tone(t, mtof(n), spb * (song === 'e0' ? 3 : 1.8), { type, vol: type === 'triangle' ? 0.22 : 0.11, lp: 700, lpTo: 180, bus, hold: 0.4 });
  }
  // chords
  const cv = ch.iv.map(v => root + 12 + v);
  if (S.comp === 'pad' && st === 0) for (const n of cv) for (const d of [-8, 8]) s.tone(t, mtof(n), spb * 16, { type: 'sawtooth', detune: d, vol: 0.016, lp: 1100, a: 0.25, hold: 0.7, bus, verb: 1 });
  if (S.comp === 'stab' && (song === 'e0' ? st % 8 === 4 : [0, 3, 6, 10, 12].includes(st))) for (const n of cv) s.tone(t, mtof(n), spb * 1.6, { type: song === 'e0' ? 'triangle' : 'sawtooth', vol: song === 'e0' ? 0.06 : 0.022, lp: 1800, bus });
  if (S.comp === 'funk' && [2, 5, 8, 11, 14].includes(st)) for (const n of cv) s.tone(t, mtof(n), spb * 1.2, { type: 'square', vol: 0.016, lp: 1400, q: 3, bus });
  if (level >= 1) {
    if (S.kick[st] === 'x') s.kick(t, 0.42, bus);
    if (S.snare[st] === 'x') s.snare(t, 0.16, bus);
    if (S.hat[st] !== '.') s.hat(t, st % 4 ? 0.035 : 0.05, S.hat[st] === 'o', bus);
    if (bar === 7 && st >= 12 && level >= 2) s.tom(t, 160 - (st - 12) * 25, 0.18, bus);
    if (S.arp) { const n = cv[(st * (st % 3 === 2 ? 2 : 1)) % cv.length] + 12 * (1 + ((st >> 2) & 1)); if (st % S.arp === 0) s.tone(t, mtof(n), spb * 1.5, { type: 'square', vol: 0.016, lp: 2600, bus, pan: st % 2 ? 0.4 : -0.4, echo: 1 }); }
  }
  const m = S.byStep.get(i);
  if (m && level >= 1) {
    lead(s, S.lead, t, m.n + key, m.len * spb * 0.95, bus, level >= 2 ? 1 : 0.7);
    if (level >= 2 && loop % 2 === 1) s.tone(t, mtof(m.n + key + 12), m.len * spb * 0.8, { type: 'triangle', vol: 0.025, bus });
  }
}
export const stepDur = song => 60 / SONGS[song].bpm / 4;

// Lookahead sequencer. Song changes land on the next beat.
export class Sequencer {
  constructor(synth) { this.s = synth; this.song = null; this.next = null; this.step = 0; this.t = 0; this.level = 2; this.want = 2; }
  set(song, level = 2) {
    this.want = level;
    if (song === this.song) { this.next = null; return; }
    this.next = song;
    if (!this.song || !song) this.swap(this.s.ctx.currentTime + 0.05);
  }
  swap(t) {
    if (this.bus) { const old = this.bus; old.gain.setTargetAtTime(0, t, 0.08); setTimeout(() => old.disconnect(), 1500); }
    this.song = this.next; this.next = null; this.step = 0; this.t = t; this.level = this.want;
    if (this.song) {
      this.bus = this.s.ctx.createGain(); this.bus.connect(this.s.duck);
      this.s.echo.delayTime.setValueAtTime(stepDur(this.song) * 3, t);
    } else this.bus = null;
  }
  pump() {
    if (!this.song) return;
    const now = this.s.ctx.currentTime;
    if (this.t < now - 0.2) this.t = now + 0.05;
    while (this.song && this.t < now + 0.15) {
      if (this.step % 4 === 0 && this.next) this.swap(this.t);
      if (this.step % 16 === 0) this.level = this.want;
      playStep(this.s, this.song, this.step, this.t, this.level, this.bus);
      this.t += stepDur(this.song); this.step++;
    }
  }
}
