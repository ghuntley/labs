// An original score: one scurrying motif dressed four ways.
// Steps are sixteenths. Level 0 calm, 1 foraging, 2 danger or frenzy.
import { mtof } from './synth.js';

// The motif, in scale degrees over two bars: [step, degree, len]
const MOTIF = [[0, 0, 2], [3, 2, 1], [4, 4, 2], [6, 3, 2], [8, 2, 3], [12, 4, 2], [14, 5, 2], [16, 7, 4], [20, 6, 2], [22, 4, 2], [24, 5, 2], [26, 4, 2], [28, 2, 4]];
const ANSWER = [[0, 4, 2], [3, 5, 1], [4, 7, 2], [6, 8, 2], [8, 9, 3], [12, 8, 2], [14, 7, 2], [16, 5, 3], [19, 4, 1], [20, 2, 4], [24, 1, 2], [26, 2, 2], [28, 0, 4]];
const MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10], DOR = [0, 2, 3, 5, 7, 9, 10], LYD = [0, 2, 4, 6, 7, 9, 11];
const deg = (root, sc, d) => root + sc[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);

export const SONGS = {
  title: { bpm: 84, root: 62, sc: MAJ, prog: [0, 5, 3, 4], style: 'title' },
  glasshouse: { bpm: 108, root: 62, sc: MAJ, prog: [0, 5, 3, 4, 0, 2, 3, 4], style: 'garden' },
  avenue: { bpm: 100, root: 57, sc: DOR, prog: [0, 0, 3, 3, 5, 6, 4, 4], style: 'city' },
  mainframe: { bpm: 118, root: 52, sc: MIN, prog: [0, 5, 2, 6, 0, 5, 3, 4], style: 'chip' },
  reef: { bpm: 76, root: 60, sc: LYD, prog: [0, 1, 0, 1, 5, 4, 1, 4], style: 'sea' },
  molt: { bpm: 70, root: 57, sc: MIN, prog: [0, 5, 3, 4], style: 'title' },
};

export function playStep(s, song, i, t, level) {
  const S = SONGS[song]; if (!S) return;
  const st = 60 / S.bpm / 4, bar = Math.floor(i / 16), b = i % 16, ch = S.prog[bar % S.prog.length];
  const n = d => deg(S.root, S.sc, d), tri = [n(ch), n(ch + 2), n(ch + 4)];
  const sect = Math.floor(bar / 2) % 4, phrase = sect === 3 ? ANSWER : MOTIF, pos = (bar % 2) * 16 + b;
  const mel = (sect === 1 || sect === 3 || (level > 1 && sect === 2)) ? phrase.find(p => p[0] === pos) : null;
  const melN = mel ? n(mel[1]) : 0;

  switch (S.style) {
    case 'title':
      if (b === 0) s.pad(t, tri.map(x => x - 12), st * 18, 0.018, { lp: 700 });
      if (b % 4 === 0) s.pluck(t, tri[(b / 4 + bar) % 3] + (b === 8 ? 12 : 0), 0.06, { dur: 1, pan: (b - 6) / 12, echo: 1 });
      if (b === 0) s.bass(t, n(ch) - 24, st * 12, 0.12);
      if (mel) s.bell(t, melN + 12, 0.04, { echo: 1 });
      break;
    case 'garden': {
      if (b === 0) s.pad(t, tri, st * 17, 0.012, { lp: 1100, type: 'triangle' });
      const pat = [0, -1, 2, 1, -1, 2, 0, -1, 1, -1, 2, -1, 0, 2, 1, -1][b];
      if (pat >= 0 && (level > 0 || b % 4 === 0)) s.pluck(t, tri[pat] + (b > 11 ? 12 : 0), 0.055, { dur: 0.35, pan: b % 2 ? 0.35 : -0.35 });
      if ([0, 6, 8, 14].includes(b)) s.bass(t, n(ch + (b === 8 ? 4 : 0)) - 24, st * 2.5, 0.16);
      if (level > 0) { if (b % 2 === 0) s.shaker(t, b % 4 === 2 ? 0.035 : 0.018); if (b === 0 || b === 10) s.kick(t, 0.22); if (b === 4 || b === 12) s.tone(t, 900, 0.05, { m: 1, to: 700, vol: 0.05 }); }
      if (level > 1) { if (b % 2 === 0) s.strings(t, n(ch) - 12 + (b % 4 ? 12 : 0), st * 1.6, 0.022); if (b === 4 || b === 12) s.snare(t, 0.1); if (b === 7 || b === 15) s.tom(t, 140, 0.15); }
      if (mel) s.reed(t, melN + 12, st * mel[2] * 1.1, 0.03, { lp: 1800 });
      if (b === 14 && bar % 4 === 3) s.bell(t, n(ch + 4) + 24, 0.025);
      break;
    }
    case 'city': {
      const sw = b % 2 ? st * 0.18 : 0;
      if (b === 0 || b === 7) for (const x of [...tri, n(ch + 6)]) s.tone(t + sw, mtof(x), st * 6, { m: 1, type: 'triangle', vol: 0.035, a: 0.01, lp: 1500, pan: -0.2 });
      const bl = { 0: 0, 3: 0, 6: 4, 8: 7, 10: 6, 11: 4, 14: 2 }[b];
      if (bl !== undefined) s.bass(t + sw, n(ch + bl) - 24, st * 2, 0.17, { type: 'sawtooth', lp: 500 });
      if (level > 0) {
        if (b === 0 || b === 7 || b === 10) s.kick(t, 0.3);
        if (b === 4 || b === 12) s.snare(t, 0.13);
        if (b % 2 === 0 || level > 1) s.hat(t + sw, b % 4 === 2 ? 0.05 : 0.025, b === 14 ? 0.15 : 0.04);
      }
      if (level > 1 && (b === 0 || b === 3 || b === 6)) for (const x of tri) s.strings(t, x + 12, st * 1.5, 0.016, { lp: 3000 });
      if (mel) s.reed(t + sw, melN + 12, st * mel[2] * 1.2, 0.028, { type: 'sawtooth', lp: 1600, a: 0.03 });
      break;
    }
    case 'chip': {
      if (b === 0) s.pad(t, tri.map(x => x + 12), st * 17, 0.014, { lp: 600, fto: 1800 });
      const a = [0, 1, 2, 1, 0, 2, 1, 2][b % 8];
      if (level > 0 || b % 2 === 0) s.tone(t, mtof(tri[a] + 12 + (b >= 8 ? 12 : 0)), st * 1.4, { m: 1, type: 'square', vol: 0.022, lp: 1200 + (bar % 4) * 500, fto: 400, pan: b % 2 ? 0.4 : -0.4, echo: b % 4 === 0 });
      if (b % 2 === 0) s.bass(t, n(ch) - 12 + (b % 4 === 2 ? 12 : 0), st * 1.7, 0.12, { type: 'sawtooth', lp: 700 });
      if (level > 0) { if (b % 4 === 0) s.kick(t, 0.3); if (b % 4 === 2) s.hat(t, 0.045, 0.08); if (b === 4 || b === 12) s.snare(t, 0.1); }
      if (level > 1) { if (b % 2) s.hat(t, 0.025); if (b % 4 === 0) s.strings(t, n(ch) + 12, st * 3, 0.02, { lp: 2500 }); }
      if (mel) s.tone(t, mtof(melN + 24), st * mel[2] * 1.3, { m: 1, type: 'sawtooth', vol: 0.03, lp: 2600, a: 0.01, hold: 0.5, echo: 1, vib: 10 });
      break;
    }
    case 'sea': {
      if (b === 0) { s.pad(t, [...tri, n(ch + 8)], st * 20, 0.016, { lp: 800, a: st * 6 }); s.bass(t, n(ch) - 24, st * 14, 0.08, { type: 'sine', hold: 0.5 }); }
      if (b % 3 === 0 && b < 15) s.bell(t, tri[(b / 3 + bar) % 3] + 12, 0.03, { pan: Math.sin(b) * 0.6, echo: 1, dur: 2 });
      if (level > 0 && (b === 0 || b === 10)) s.tom(t, 70, 0.16);
      if (level > 0 && b % 4 === 2) s.shaker(t, 0.02);
      if (level > 1) { if (b % 2 === 0) s.strings(t, n(ch) - 12, st * 1.8, 0.025, { lp: 1200 }); if (b === 6 || b === 8 || b === 14) s.tom(t, 95, 0.18); }
      if (mel) s.tone(t, mtof(melN + 12), st * mel[2] * 1.8, { m: 1, vol: 0.06, a: 0.08, hold: 0.5, vib: 12, vibF: 4.5, echo: 1 });
      break;
    }
  }
}

export class Sequencer {
  constructor(synth) { this.s = synth; this.song = null; this.level = 1; this.i = 0; this.next = 0; }
  set(song, level = 1) {
    this.level = level;
    if (song === this.song) return;
    this.song = song; this.i = 0; this.next = this.s.ctx.currentTime + 0.08;
  }
  pump() {
    if (!this.song) return;
    const now = this.s.ctx.currentTime, st = 60 / SONGS[this.song].bpm / 4;
    if (this.next < now - 0.2) this.next = now + 0.05;
    while (this.next < now + 0.15) { playStep(this.s, this.song, this.i++, this.next, this.level); this.next += st; }
  }
}
