// wrinkle-in-time: MP3 clips concatenated in assets/voice/chN.bin with a sidecar chN.json of [offset, bytes, seconds, envelope].
// Notes written "first, then second" or "first, then@Word second" turn at the same sentence the recording turned at.
// Thoughts and telepathy are silent; possessed lines hold their stare. Runtime id: line.v.
//   node tests/book-kit/tools/face/extract/wrinkle-in-time.mjs [--all] [--group ch01] [--out lines.json]
import { imp, json, exists, args, emit } from './common.mjs';
const o = args();
const { compileAll, lines, MOODS } = await imp('tests/wrinkle-in-time/story/compile.mjs');
const MODE = { n: 'narration', think: 'inner', red: 'telepathic', it: 'telepathic', taken: 'possessed', beast: 'creature', tall: 'creature', mid: 'creature', thin: 'creature' };
const VOICE = { think: 'meg', taken: 'cw', it: 'red' };
const CUE = { hm: '{scoff}', oh: '{gasp}', um: '' };
const LANG = [['Le coeur a ses raisons', 'fr'], ['In flagrante delicto', 'la']];

function turns(say, note) {
  const m = /,? then(?=[ @]) ?(?:@(\S+) )?/.exec(note);
  const sents = say.replace(/\b(Mrs?)\. /g, '$1\u0001 ').split(/(?<=[.!?])\s+(?=[A-Z{])/).map(s => s.replace(/\u0001/g, '.'));
  if (!m || sents.length < 2) return [{ text: say, note: note.replace(/@\S+ /, ' ') }];
  let k = sents.length > 2 && sents.at(-1).length > 12 ? sents.length - 1 : Math.max(1, sents.length >> 1);
  if (m[1]) { const i = sents.findIndex((s, i) => i && s.startsWith(m[1])); if (i > 0) k = i; }
  return [{ text: sents.slice(0, k).join(' '), note: note.slice(0, m.index) }, { text: sents.slice(k).join(' '), note: note.slice(m.index + m[0].length).replace(/^an? /, '') }];
}
// A quotation in another language gets a part of its own.
function quotes(p) {
  for (const [q, lang] of LANG) {
    const i = p.text.indexOf(q); if (i < 0) continue;
    const end = i + q.length + (/^[.!?,]*/.exec(p.text.slice(i + q.length))[0].length);
    const out = [];
    if (p.text.slice(0, i).trim()) out.push({ ...p, text: p.text.slice(0, i).trim() });
    out.push({ ...(out.length ? {} : p), text: p.text.slice(i, end), lang });
    if (p.text.slice(end).trim()) out.push({ text: p.text.slice(end).trim() });
    return out;
  }
  return [p];
}

const out = [];
for (const ch of compileAll()) {
  const idx = `games/wrinkle-in-time/assets/voice/ch${ch.n}.json`; if (!exists(idx)) continue;
  const tab = json(idx);
  for (const l of lines(ch)) {
    const v = tab[l.v]; if (!v || (l.w === 'n' && !o.all)) continue;
    const mode = MODE[l.w] || 'spoken', say = (l.dir?.say || l.t).replace(/\{(hm|oh|um)\}\s*/g, (_, c) => CUE[c] ? CUE[c] + ' ' : '').trim();
    const parts = turns(say, l.dir?.note || MOODS[l.m]?.dir || '').flatMap((p, i) => quotes({ text: p.text, direction: i ? p.note : [l.m, p.note].filter(Boolean) }));
    const line = { id: l.v, file: `games/wrinkle-in-time/assets/voice/ch${ch.n}.bin`, byteOffset: v[0], byteLength: v[1], speaker: l.w, voice: VOICE[l.w] || l.w,
      group: `ch${String(ch.n).padStart(2, '0')}`, mode };
    if (parts.length > 1) line.parts = parts; else Object.assign(line, parts[0]);
    if (mode === 'inner' || mode === 'telepathic') line.silent = true;
    if (mode === 'possessed') line.blink = 0;
    out.push(line);
  }
}
emit({
  moods: { joke: 'amused', tease: 'wry', wonder: 'awe', think: 'thinking', firm: 'determined', brave: ['determined', 0.8], cross: ['angry', 0.5], scorn: 'contempt',
    eerie: ['sly', 0.6], hope: 'relieved', whisper: { expr: 'tense', k: 0.5, delivery: ['whisper'] }, grand: ['proud', 0.9] },
  lexicon: { Ixchel: 'eesh chel', Malak: 'mah lahk', Buncombe: 'bunkum', Goethe: '/G ER1 T AH0/', Charlsie: 'charlsey', Camazotz: 'kam ah zots', tesser: 'tess er',
    tessering: 'tess er ing', tesseract: 'tess er act', Euripides: '/Y UH0 R IH1 P IH0 D IY2 Z/', Messier: '/M EH1 S IY0 EY2/' },
  replace: [['\\bMrs\\.', 'missus'], ['\\bIT\\b', 'it'], ['\\bCENTRAL\\b', 'central']],
  speakers: { red: { rest: 'sly' }, taken: { rest: 'cold' }, which: { rest: 'solemn' }, medium: { rest: 'joy' }, whatsit: { rest: 'warm' } },
  lines: out,
}, o);
