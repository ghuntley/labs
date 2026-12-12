// Songs are data. The synth plays every event and the chart is the lead line,
// so what you tap is exactly what you hear.
const rng = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);

export const SONGS = [
  {
    id: "stomp", title: "Ute Muster Stomp", style: "Pub rock", diff: "Easy", bpm: 116, approach: 1.9, seed: 11,
    root: 0, scale: [0, 2, 4, 7, 9], verse: [0, 0, 5, 7], chorus: [5, 0, 7, 0], drums: "pub", density: 0,
  },
  {
    id: "tamworth", title: "Last Train to Tamworth", style: "Oz rock", diff: "Medium", bpm: 136, approach: 1.55, seed: 23,
    root: 7, scale: [0, 3, 5, 7, 10], verse: [0, 0, 10, 5], chorus: [3, 10, 5, 0], drums: "oz", density: 1,
  },
  {
    id: "bondi", title: "Bondi Swell", style: "Surf rock", diff: "Hard", bpm: 168, approach: 1.3, seed: 5,
    root: 7, scale: [0, 1, 4, 5, 7, 8, 10], verse: [0, 1, 0, -2], chorus: [5, 1, 0, 0], drums: "surf", density: 2,
  },
];

// Rhythms as [eighth-note slot, length in eighths], by density.
const RHYTHMS = [
  [[[0, 2], [4, 2]], [[0, 2], [2, 2], [4, 4]], [[0, 4], [4, 2], [6, 2]], [[2, 2], [4, 2], [6, 2]]],
  [[[0, 1], [2, 1], [3, 1], [4, 2], [6, 2]], [[0, 2], [2, 1], [3, 1], [4, 1], [6, 2]], [[0, 1], [1, 1], [2, 2], [4, 2], [6, 1], [7, 1]], [[0, 3], [3, 1], [4, 2], [6, 2]]],
  [[[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1]], [[0, 1], [1, 1], [3, 1], [4, 1], [5, 1], [6, 2]], [[0, 2], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1]], [[0, 1], [2, 1], [3, 1], [4, 1], [6, 1], [7, 1]]],
];
const PHRASE_END = [[0, 2], [2, 6]];

const SECTIONS = [["intro", 2], ["verse", 8], ["chorus", 8], ["solo", 8], ["chorus", 8], ["outro", 2]];

// Events: { b: beat, k: kind, n: semitones above A1, d: beats }.
export function build(song) {
  const r = rng(song.seed);
  const ev = [], chart = [];
  const deg = song.scale.length;
  let bar = 0, d = deg, lane = 1, lastD = d;
  const add = (b, k, n = 0, dur = 0.5) => ev.push({ b, k, n, d: dur });
  for (const [name, bars] of SECTIONS) {
    for (let i = 0; i < bars; i++, bar++) {
      const b = bar * 4;
      const prog = name === "chorus" ? song.chorus : song.verse;
      const ch = song.root + prog[i % 4];
      if (name === "intro" && i === 0) { for (let k = 0; k < 4; k++) add(b + k, "click"); continue; }
      if (i === 0) add(b, "crash");
      drums(song.drums, b, add, i === bars - 1 && name !== "outro");
      if (name === "outro") { add(b, "chord", ch, 7); add(b, "bass", ch, 7); add(b, "crash"); break; }
      bass(song.drums, b, ch, add);
      guitar(song.drums, b, ch, add);
      if (name === "intro") continue;
      // Lead: pick a rhythm, walk the scale, land long notes at phrase ends.
      const dens = Math.min(2, song.density + (name === "solo" ? 1 : 0));
      const pool = RHYTHMS[dens];
      const pattern = i % 4 === 3 ? PHRASE_END : pool[Math.floor(r() * pool.length)];
      for (const [slot, len] of pattern) {
        if (slot === 0 && i % 2 === 0) d = deg + chordDegree(song.scale, prog[i % 4]);
        else d = Math.max(0, Math.min(deg * 2 + 2, d + [-2, -1, -1, 1, 1, 2, 3, -3][Math.floor(r() * 8)]));
        const n = song.root + 24 + Math.floor(d / deg) * 12 + song.scale[d % deg];
        const step = Math.sign(d - lastD) * Math.min(2, Math.abs(d - lastD));
        lane += step || (r() < 0.3 ? (r() < 0.5 ? -1 : 1) : 0);
        if (lane < 0) lane = 1;
        if (lane > 3) lane = 2;
        lastD = d;
        const beat = b + slot / 2;
        add(beat, "lead", n, len / 2);
        chart.push({ b: beat, lane, hold: len >= 4 ? len / 2 : 0 });
      }
    }
  }
  ev.sort((a, b) => a.b - b.b);
  return { events: ev, chart, beats: bar * 4 + 4 };
}

// Scale degree at or just above the chord root, so phrases start on the chord.
function chordDegree(scale, semis) {
  const pc = ((semis % 12) + 12) % 12;
  const i = scale.findIndex((s) => s >= pc);
  return i < 0 ? 0 : i;
}

function drums(style, b, add, fill) {
  for (let s = 0; s < 8; s++) add(b + s / 2, "hat", s % 2 ? 0.5 : 1);
  if (style === "surf") {
    for (const k of [0, 1.5, 2]) add(b + k, "kick");
    for (const k of [1, 3]) add(b + k, "snare");
    if (fill) for (let s = 0; s < 4; s++) add(b + 3 + s / 4, "tom", 220 - s * 30);
  } else {
    for (const k of style === "oz" ? [0, 0.5, 2, 2.5] : [0, 2.5]) add(b + k, "kick");
    for (const k of [1, 3]) add(b + k, "snare");
    if (fill) for (let s = 0; s < 4; s++) add(b + 3 + s / 4, "tom", 200 - s * 30);
  }
}

function bass(style, b, ch, add) {
  if (style === "surf") [0, 7, 12, 7, 0, 7, 10, 7].forEach((o, s) => add(b + s / 2, "bass", ch + o, 0.45));
  else if (style === "oz") for (let s = 0; s < 8; s++) add(b + s / 2, "bass", ch, 0.4);
  else for (const k of [0, 1, 2, 3]) add(b + k, "bass", ch + (k === 3 ? 7 : 0), 0.9);
}

function guitar(style, b, ch, add) {
  if (style === "surf") for (const k of [0, 1.5, 3]) add(b + k, "chord", ch + 12, 0.6);
  else if (style === "oz") for (let s = 0; s < 8; s++) add(b + s / 2, "chord", ch + 12, s === 0 ? 1 : 0.3);
  else for (const k of [0, 1.5, 2.5]) add(b + k, "chord", ch + 12, k ? 0.7 : 1.4);
}
