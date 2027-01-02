// red-rising: MP3 clips concatenated in assets/voice/cNN.bin, indexed by js/voices.js as [offset, bytes, seconds].
// Emotion tags and acting notes come from the chapter scripts. Runtime id: line.id.
//   node tests/book-kit/tools/face/extract/red-rising.mjs [--all] [--group c01] [--out lines.json]
import { imp, args, emit } from './common.mjs';
const o = args();
const { load, lines } = await imp('tests/red-rising/compile.mjs');
const { VOICES } = await imp('games/red-rising/js/voices.js');
const out = [];
for (const ch of load()) {
  const g = `c${String(ch.n).padStart(2, '0')}`, tab = VOICES[g] || {};
  for (const l of lines(ch)) {
    const v = tab[l.id]; if (!v) continue;
    if (l.n && !o.all) continue;                       // inner narration
    out.push({ id: l.id, file: `games/red-rising/assets/voice/${g}.bin`, byteOffset: v[0], byteLength: v[1], text: l.x, speaker: l.w,
      direction: [l.e, l.dir?.note].filter(Boolean), group: g, ...(l.dir?.key ? { emphasis: 1.15 } : {}) });
  }
}
emit({
  moods: { hushed: { expr: 'tense', k: 0.4, delivery: ['whisper'] }, fierce: ['angry', 0.7], command: ['stern', 0.75], triumph: ['joy', 0.9],
    sing: { expr: 'tender', k: 0.6, delivery: ['sing'] }, grave: 'solemn', resolve: 'determined', think: 'thinking', shock: 'shocked', scorn: 'contempt' },
  lexicon: { eo: '/EY1 OW0/', roque: '/R AA1 K/', au: '/AW1/', cu: '/K UW1/', agea: '/AA0 JH IY1 AH0/', caius: '/K AY1 AH0 S/', mu: '/M UW1/',
    lea: '/L IY1 AH0/', haemanthus: '/HH IY0 M AE1 N TH AH0 S/', lykos: '/L AY1 K OW0 S/', sevro: '/S EH1 V R OW0/', fitchner: '/F IH1 CH N ER0/' },
  replace: [['([bB])loodydamn', '$1loody damn'], ['([gG])orydamn', '$1ory damn'], ['medBots', 'med bots'], ['ionBlades', 'ion blades']],
  lines: out,
}, o);
