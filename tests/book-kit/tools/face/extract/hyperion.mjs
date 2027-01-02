// hyperion: MP3 clips concatenated in assets/voice/<chapter>.mp3, indexed by js/lines.js.
// A clip may hold several speakers and several moods. Each speaker's turn becomes its own track, cut from the clip by time.
// Runtime id: "<scene>.<beat>" for a single speaker, "<scene>.<beat>/<turn>" otherwise, with t measured from the turn's start.
//   node tests/book-kit/tools/face/extract/hyperion.mjs [--all] [--group prologue] [--out lines.json]
import { imp, args, emit } from './common.mjs';
const o = args();
const { script } = await imp('tests/hyperion/voice/script.mjs');
const { VOICES } = await imp('games/hyperion/js/lines.js');
const K = { 1: 0.7, 2: 1, 3: 1.25 }, CUE = { sigh: '{sigh} ', gasp: '{gasp} ', laugh: '{laugh} ' }, DL = ['whisper', 'soft', 'shout', 'laugh'];
const part = p => ({ text: p.mods.map(m => CUE[m] || '').join('') + p.text, direction: [p.emo, p.note].filter(Boolean), emphasis: K[p.k] });
const out = [];
for (const l of script()) {
  const e = VOICES[l.ch]?.clips[l.id]; if (!e) continue;
  const turns = Array.isArray(e[3]) ? e[3] : [[0]];
  const groups = [];
  for (const p of l.parts) { const g = groups.at(-1); if (g && g[0].who === p.who) g.push(p); else groups.push([p]); }
  groups.forEach((g, i) => {
    const who = g[0].who; if (who === 'narr' && !o.all) return;
    const line = { id: groups.length > 1 ? `${l.id}/${i}` : l.id, file: `games/hyperion/assets/voice/${l.ch}.mp3`, byteOffset: e[0], byteLength: e[1], speaker: who, group: l.ch };
    if (groups.length > 1) { line.offset = turns[i][0]; line.duration = +((turns[i + 1]?.[0] ?? e[2]) - turns[i][0]).toFixed(2); }
    if (g.length > 1) line.parts = g.map(part); else Object.assign(line, part(g[0]));
    const dl = [...new Set(g.flatMap(p => p.mods).filter(m => DL.includes(m)))]; if (dl.length) line.delivery = dl;
    out.push(line);
  });
}
emit({
  moods: { flat: 'deadpan', excite: 'joy', triumph: ['joy', 0.9], menace: ['cold', 0.85], annoy: ['angry', 0.5], command: 'stern', guilt: 'worried', bitter: ['angry', 0.55], hope: ['warm', 0.6] },
  replace: [['TC²', 'T C squared'], ['\\bM\\. (?=Lamia)', 'Miz '], ['\\bM\\. ', 'Mister '], ['AIDS II', 'AIDS two'], ['\\bFORCE\\b', 'Force'], ['\\bBB\\b', 'bee bee']],
  lexicon: { dure: 'duh ray', silenus: 'sigh lee nus', pacem: 'pah chem', cybrid: 'sigh brid', mnemosyne: 'neh moss ih nee' },
  lines: out,
}, o);
