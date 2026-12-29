import { levels } from './tuning.js';

// Original call-and-answer figures. Roots and melody are scale degrees, so the
// same little tune can follow Dad through a chord change or a whole key lift.
const major = [0, 2, 4, 5, 7, 9, 11], minor = [0, 2, 3, 5, 7, 8, 10];
export const songs = [
  { name: 'Moonlit Lullaby', bpm: 76, tonic: 60, scale: major, lift: 2, voice: 'bell',
    roots: [0, 3, 5, 4], hook: [2, 4, 7, 4, 2, 1, 0, 4] },
  { name: 'Rabbit on the Run', bpm: 88, tonic: 62, scale: major, lift: 5, voice: 'pluck',
    roots: [0, 5, 1, 4], hook: [4, 2, 4, 5, 7, 9, 7, 2] },
  { name: 'Shadow Puppets', bpm: 100, tonic: 57, scale: minor, lift: 3, voice: 'reed',
    roots: [0, 6, 3, 4], hook: [7, 6, 4, 2, 3, 4, 0, 2] },
  { name: 'Clockwork Crib', bpm: 112, tonic: 59, scale: minor, lift: 2, voice: 'pluck',
    roots: [0, 2, 5, 3, 6, 4], hook: [0, 7, 2, 9, 4, 2, 6, 4] },
  { name: 'Bedtime Bedlam', bpm: 124, tonic: 63, scale: major, lift: 5, voice: 'chip',
    roots: [0, 4, 5, 2, 3, 1, 4, 4], hook: [4, 7, 9, 7, 11, 9, 4, 2] },
];

// Sixteenths within a bar. A straight opening, two answers and a fill. Leave
// room at the end for the cub to sit up, even in the fastest arrangement.
const patterns = [
  [[0, 4, 8], [0, 8, 12], [0, 4, 8], [0, 6, 12]],
  [[0, 4, 8, 12], [0, 6, 8, 12], [0, 4, 8, 10, 14], [0, 4, 6, 10, 12]],
  [[0, 4, 6, 8, 12, 14], [0, 3, 6, 10, 12, 14], [0, 2, 5, 8, 10, 13], [0, 2, 4, 7, 9, 12, 14]],
  [[0, 2, 4, 6, 8, 11, 14], [0, 2, 5, 7, 9, 12, 14], [0, 3, 5, 8, 10, 12, 14], [0, 2, 4, 6, 8, 10, 12, 14]],
];

// The single tempo map for sequencer, inputs, lane and character key poses.
// Never extrapolate cue times from the opening BPM: each bar can accelerate.
export function chart(songIndex = 0, difficulty = 0) {
  const song = songs[songIndex], level = levels[difficulty];
  const bpm = Math.round(song.bpm * level.tempoRatio);
  const patBars = 4 + songIndex, tuckBars = 2 + Math.ceil(songIndex / 2);
  const steps = [], cues = [];
  let at = 0;
  function bar(section, index, progress, notes = [], length = 16) {
    const calm = section === 'hug' || section === 'hush' || section === 'quiet';
    const heat = .05 + .065 * songIndex + level.heat + .32 * progress;
    const tempo = bpm + Math.round(progress * (5 + 2 * songIndex + 3 * difficulty));
    const stepSec = 15 / tempo;
    const lift = section === 'tuck' || section === 'hush' || section === 'quiet';
    const key = song.tonic + (lift ? song.lift : 0);
    const root = calm || section === 'count' ? 0 : song.roots[index % song.roots.length];
    for (let tick = 0; tick < length; tick++) {
      const kind = notes.includes(tick) ? section : section === 'hug' && index === 1 && tick === 4 ? 'release' : null;
      const step = { at, stepSec, bpm: tempo, section, index, tick, kind, key, root, heat };
      steps.push(step);
      if (kind) cues.push(step);
      at += stepSec;
    }
  }
  function phrase(section, bars) {
    for (let i = 0; i < bars; i++) {
      const last = i === bars - 1, tuck = section === 'tuck';
      const variation = i === 0 ? 0 : last && tuck ? 3 : (i + songIndex) % 4;
      const pattern = difficulty === 0 && songIndex === 0 ? (tuck ? 0 : i % 3) : variation;
      const notes = patterns[difficulty][pattern].filter(tick => !last || tick <= (tuck ? 12 : 6));
      const progress = tuck ? .65 + .35 * i / (bars - 1) : .52 * i / (bars - 1);
      bar(section, i, progress, notes);
    }
  }
  bar('count', 0, 0, [], bpm < 96 ? 8 : 16);
  phrase('pat', patBars);
  const hug = steps.length;
  bar('hug', 0, .52, [0]);
  bar('hug', 1, .6);
  const tuck = steps.length;
  phrase('tuck', tuckBars);
  const hush = steps.length;
  bar('hush', 0, 1);
  bar('quiet', 0, 1, [0], 8);

  const time = i => steps[i].at;
  const poses = {
    stirSec: time(hug - 11), sitSec: time(hug - 9), sitEndSec: time(hug - 4),
    turnSec: time(hug - 5), turnEndSec: time(hug - 2), hugSec: time(hug), releaseSec: time(hug + 20),
    nuzzleSec: [11, 16, 20, 22].map(i => time(hug + i)), lieSec: time(hug + 22), lieEndSec: time(tuck - 2),
    leanSec: [tuck - 4, tuck + 6, hush - 7, hush - 1].map(time), feetSec: [tuck - 5, tuck + 1, hush - 5, hush + 1].map(time),
    sitBackSec: [hush - 3, hush + 3].map(time), facepalmSec: [hush + 3, hush + 9].map(time),
    hushSec: time(hush), stillSec: time(hush + 16), peekSec: time(hush + 20),
  };
  return { songIndex, difficulty, song, level, steps, cues, poses, durationSec: at, bpm, peakBpm: steps.at(-1).bpm,
    tuckCount: cues.filter(c => c.kind === 'tuck').length };
}

export function pitch(song, step, degree) {
  const n = step.root + degree;
  return step.key + song.scale[n % 7] + 12 * Math.floor(n / 7);
}

// One step of the arrangement. Durations and echoes are in local sixteenths.
// The melody itself plays the target accents; the player adds cloth and chimes.
export function voices(song, step) {
  const { tick, index, heat, section, kind } = step;
  const notes = [];
  const add = (voice, degree, gain, length, delay = 0) => notes.push({ voice, midi: pitch(song, step, degree), gain, length, delay });
  const beat = tick % 4 === 0, eighth = tick % 2 === 0;
  if (section === 'count') {
    if (beat) add('wood', tick === 0 ? 7 : 4, .09, 1);
    if (!tick) add('pad', 2, .042, 8);
    return notes;
  }
  if (section === 'hush' || section === 'quiet') {
    if (!tick) for (const degree of [0, 4, 9]) add('pad', degree, .036, section === 'quiet' ? 7 : 12, degree / 12);
    if (kind) add('bell', 7, .072, 7);
    return notes;
  }
  if (section === 'hug') {
    // A held chord for the embrace, a rising answer for the kiss and a breath
    // before the blanket comes up in the new key.
    if (!tick) for (const degree of [0, 2, 4, 7]) add('pad', degree, .043, index ? 11 : 17, degree / 10);
    if (kind) add('bell', kind === 'hug' ? 7 : 9, .12, 5);
    if (beat && tick < 12) add('pluck', [0, 2, 4][tick / 4], .05, 3);
    if (index && tick >= 12 && (eighth || heat > .65)) add('hat', 0, .026 + .006 * (tick - 12), 1);
    return notes;
  }

  const phrase = (Math.floor(tick / 2) + index % 2 * 4) % 8;
  const tune = song.hook[phrase];
  if (!tick) for (const degree of [0, 2, 4]) add('pad', degree, .029, 15);
  if (kind) {
    add(song.voice, tune, .098, heat > .55 ? 2.5 : 4);
    add('wood', 7, .047, .75);
  } else if (beat || heat > .38 && eighth || heat > .78 && tick % 4 === 3) {
    add('bell', tune, .047, 2);
  }
  if (heat > .53 && tick % 4 === 2) add('reed', tune + 2, .022, 2.5);
  if (heat > .3 && (eighth || heat > .64)) {
    const arp = [0, 2, 4, 7, 9, 7, 4, 2];
    add('pluck', arp[(tick + index) % 8] + 7, .019, 1.45);
  }
  if (tick % 8 === 0 || heat > .27 && tick === 6 || heat > .48 && tick === 11 || heat > .71 && tick === 15) {
    add('bass', tick === 8 || tick === 11 ? 4 : 0, .095, heat < .33 ? 7 : 3);
  }
  if (tick % 8 === 0 || heat > .44 && tick === 6 || heat > .67 && tick === 11) add('kick', 0, .134, 2);
  if (tick % 8 === 4 || heat > .74 && tick === 14) add('snare', 0, .067, 1.6);
  if (beat || heat > .18 && eighth || heat > .57) add('hat', 0, eighth ? .031 : .018, .65);
  if (heat > .72 && (tick === 15 || heat > .88 && tick === 7)) {
    for (let j = 0; j < 3; j++) add('crush', tune + (j === 1 ? 7 : 0), .029, .32, j / 3);
  }
  return notes;
}
