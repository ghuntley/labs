#!/usr/bin/env node
// Lists every voiced line for the kit's lip-sync builder (python -m face.build).
//   node tests/wrinkle-in-time/v2/voices.mjs [--extract /tmp/dir]
// Writes inventory/voices.jsonl and inventory/voices.config.json.
// Each line is a whole MP3 inside a chapter pack: `byteOffset` and `byteLength` locate it,
// `offset` (0) and `duration` are seconds within that clip. `file` is relative to the repo root.
// --extract also writes one MP3 per line outside the repo.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { compileAll, lines, MOODS, SPEAKERS } from '../story/compile.mjs';
import { GAME_REL, REPO, mod, voiceIndex, write, isMain } from './lib.mjs';

const { bodyOf } = await mod('js/cast.js');

// The game's moods as expressions of the kit's face module.
export const MOOD_MAP = {
  warm: 'warm', tender: 'tender', joy: 'joy', joke: 'amused', tease: 'wry', wonder: 'awe', curious: 'curious', think: 'thinking',
  firm: 'determined', brave: ['determined', 0.8], urgent: 'urgent', fear: 'afraid', dread: 'dread', sad: 'sad', grief: 'grief',
  angry: 'angry', cross: ['angry', 0.5], scorn: 'contempt', surprise: 'surprised', solemn: 'solemn', eerie: ['sly', 0.6],
  cold: 'cold', sly: 'sly', weary: 'tired', hope: 'relieved', whisper: { expr: 'tense', k: 0.5, delivery: ['whisper'] },
  grand: ['proud', 0.9], plead: 'pleading', proud: 'proud', shy: 'shy', confused: 'confused',
};
// How a line reaches the listener. `inner` and `telepathic` lines move no lips.
const MODE = { n: 'narration', think: 'inner', red: 'telepathic', it: 'telepathic', taken: 'possessed', beast: 'creature', tall: 'creature', mid: 'creature', thin: 'creature' };
const VOICE = { think: 'meg', taken: 'cw', it: 'red' };

export function voiceLines() {
  const out = [], seen = new Map();
  for (const ch of compileAll()) {
    const idx = voiceIndex(ch.n);
    for (const l of lines(ch)) {
      const [scene, ...where] = l.where.split(' ');
      // The same words from the same speaker share an id; the first recording serves both.
      if (seen.has(l.v)) { (seen.get(l.v).also ||= []).push(scene.split('.')[1]); continue; }
      const [byteOffset, byteLength, duration] = idx[l.v];
      const sounds = [...l.dir.say.matchAll(/\{([a-z]+)\}/g)].map(m => m[1]);
      const row = {
        id: l.v, file: `${GAME_REL}/assets/voice/ch${ch.n}.bin`, offset: 0, duration, byteOffset, byteLength,
        text: l.t, speaker: l.w, direction: `${l.m}: ${l.dir.note.replace(/@\S+ /, '') || MOODS[l.m].dir}`,
        group: `ch${String(ch.n).padStart(2, '0')}`, tag: l.m, mode: MODE[l.w] || 'spoken',
        body: l.w === 'n' ? null : bodyOf(l.w), voice: VOICE[l.w] || l.w, name: SPEAKERS[l.w] || 'Narrator',
        scene: scene.split('.')[1], where: where.join(' '), page: l.p,
      };
      if (sounds.length) { row.sounds = sounds; row.said = l.dir.say; }
      seen.set(l.v, row); out.push(row);
    }
  }
  return out;
}

export const config = () => ({
  moods: MOOD_MAP,
  lexicon: { Ixchel: 'eesh chel', Malak: 'mah lahk', Buncombe: 'bunkum', Goethe: 'gurta', Charlsie: 'charlsey', Camazotz: 'kam ah zots', tesser: 'tess er', tessering: 'tess er ing', tesseract: 'tess er act' },
  replace: [['\\bMrs\\.', 'missus'], ['\\bMr\\.', 'mister'], ['\\bIT\\b', 'it'], ['\\bCENTRAL\\b', 'central']],
  speakers: { red: { rest: 'sly' }, taken: { rest: 'cold' }, which: { rest: 'solemn' }, medium: { rest: 'joy' }, whatsit: { rest: 'warm' } },
});

export function main() {
  const rows = voiceLines();
  write('voices.jsonl', rows.map(r => JSON.stringify(r)).join('\n') + '\n');
  write('voices.config.json', config());
  const i = process.argv.indexOf('--extract');
  if (i > 0) {
    const dir = path.resolve(process.argv[i + 1]);
    if (dir.startsWith(REPO)) throw new Error('keep extracted audio out of the repository');
    mkdirSync(dir, { recursive: true });
    const packs = {};
    for (const r of rows) writeFileSync(path.join(dir, r.id + '.mp3'), (packs[r.file] ||= readFileSync(path.join(REPO, r.file))).subarray(r.byteOffset, r.byteOffset + r.byteLength));
  }
  console.log(`voices: ${rows.length} lines, ${(rows.reduce((s, r) => s + r.duration, 0) / 60).toFixed(1)} min`);
}
if (isMain(import.meta.url)) main();
