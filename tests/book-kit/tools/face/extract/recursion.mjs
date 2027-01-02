// recursion: MP3 clips concatenated in assets/voice/chN.bin with a sidecar chN.json of [offset, bytes, seconds, envelope].
// Every line has a mood key and a free-text acting note; {laugh}-style cues sit inside the text. Runtime id: line.v.
//   node tests/book-kit/tools/face/extract/recursion.mjs [--all] [--group ch1] [--out lines.json]
import { imp, json, exists, args, emit } from './common.mjs';
const o = args();
const { compileAll, compileSide, lines, MOODS } = await imp('tests/recursion/story/compile.mjs');
const out = [];
for (const ch of [compileSide(), ...compileAll()]) {
  const g = `ch${ch.n}`, idx = `games/recursion/assets/voice/${g}.json`; if (!exists(idx)) continue;
  const tab = json(idx);
  for (const l of lines(ch)) {
    const v = tab[l.v]; if (!v || (l.w === 'n' && !o.all)) continue;
    out.push({ id: l.v, file: `games/recursion/assets/voice/${g}.bin`, byteOffset: v[0], byteLength: v[1], text: l.dir?.say || l.t, speaker: l.w,
      direction: [l.m, l.dir?.note || MOODS[l.m]?.dir].filter(Boolean), group: g });
  }
}
emit({
  moods: { noir: ['solemn', 0.4], eerie: ['dread', 0.5], grand: ['proud', 0.8], cross: ['angry', 0.5], dry: ['wry', 0.5], firm: ['determined', 0.6],
    brave: ['determined', 0.7], joke: 'amused', tease: 'amused', wonder: 'awe', think: ['thinking', 0.5], hope: 'relieved', scorn: 'contempt',
    whisper: { expr: 'tense', k: 0.45, delivery: ['whisper'] } },
  replace: [['\\bFMS\\b', 'F M S'], ['\\bNYPD\\b', 'N Y P D'], ['\\bMEG\\b', 'M E G'], ['\\bDARPA\\b', 'Darpa']],
  lines: out,
}, o);
