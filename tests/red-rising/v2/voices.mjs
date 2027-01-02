#!/usr/bin/env node
// Voice lines for lip sync: inventory/voices.jsonl and inventory/voices.config.json.
//   node tests/red-rising/v2/voices.mjs [--extract /tmp/rr-voice]
// Each line is a self-contained MP3 inside its chapter pack, addressed by byteOffset and byteLength.
// `offset` is seconds into that clip (always 0), as the face tools read it.
// --extract writes one MP3 per line to a folder outside the repo and a manifest pointing at them.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { HERE, REPO, asset, rel, write, scenes, sceneLines, survey, isMain, arg } from './lib.mjs';
import { VOICES } from '../../../games/red-rising/js/voices.js';
import { CAST } from '../../../games/red-rising/js/cast.js';

// The game's 32 emotions as expressions of the kit's face module.
export const MOODS = {
  calm: ['neutral', 0.5], warm: ['warm', 0.7], joy: ['joy', 0.8], laugh: { expr: 'amused', k: 0.9, delivery: ['laugh'] }, wry: ['wry', 0.7], proud: ['proud', 0.75],
  angry: ['angry', 0.8], cold: ['cold', 0.8], scorn: ['contempt', 0.8], sad: ['sad', 0.7], grief: ['grief', 0.85], fear: ['afraid', 0.75], dread: ['dread', 0.75],
  awe: ['awe', 0.8], tense: ['tense', 0.7], urgent: ['urgent', 0.8], weary: ['tired', 0.75], grave: ['solemn', 0.75], sly: ['sly', 0.75], tender: ['tender', 0.7],
  curious: ['curious', 0.7], fierce: ['determined', 0.95], resolve: ['determined', 0.75], hushed: { expr: 'tense', k: 0.4, delivery: ['whisper'] },
  pain: { expr: 'pain', k: 0.8, delivery: ['strained'] }, shock: ['shocked', 0.85], command: ['stern', 0.85], triumph: ['joy', 0.95], think: ['thinking', 0.7],
  sing: { expr: 'sad', k: 0.5, delivery: ['sing'] }, smug: ['smug', 0.8], plead: ['pleading', 0.8],
};
// Pronunciations the voices were recorded with.
const LEXICON = { Eo: '/EY1 OW0/', Roque: 'rock', au: 'ow', cu: 'koo', Agea: 'ah jee ah', Caius: 'ky us', Chi: 'kai', Mu: 'moo', Lea: 'leah', haemanthus: 'hee manthus', Valles: 'vallis', goodman: 'good man', Helldiver: 'hell diver' };
const REPLACE = [['([bB])loodydamn', '$1loody damn'], ['([gG])orydamn', '$1ory damn'], ['([a-z])([A-Z])', '$1 $2'], ['N-nobody', 'Nuh, nobody']];

// The acting direction each line was recorded with, from tests/red-rising/voice/direct.py.
function directions(lines) {
  const py = `import sys, json, re
sys.dont_write_bytecode = True
sys.path.insert(0, sys.argv[1])
from direct import job
print(json.dumps({l['id']: re.match(r'\\[(.*?)\\]', job(l)['takes'][0]['text']).group(1) for l in json.load(sys.stdin)}))`;
  return JSON.parse(execFileSync('python3', ['-c', py, path.join(HERE, '../voice')], { input: JSON.stringify(lines), encoding: 'utf8', maxBuffer: 1e8 }));
}

// Whether the speaker has a body on stage while the line plays. Lines the autopilot heard are measured;
// the rest (other answers, optional spots) count when the speaker appeared in that scene.
function onStage(S, s, l) {
  if (l.n || l.fx || !CAST[l.w]?.body) return false;
  return S.heard[l.id] ?? !!S.people[l.w]?.scenes.has(s.id);
}

export function voiceLines() {
  const rows = [], seen = new Set(), raw = [], S = survey();
  for (const s of scenes(false)) for (const [l, ctx] of sceneLines(s.scene.steps)) {
    if (seen.has(l.id)) continue; seen.add(l.id);
    const [byteOffset, byteLength, duration] = VOICES[s.f][l.id];
    raw.push({ ...l, ...l.dir, ch: s.ch });
    rows.push({ id: l.id, file: rel(asset(`voice/${s.f}.bin`)), offset: 0, duration, text: l.x, speaker: l.w, direction: '',
      byteOffset, byteLength, group: s.f, emotion: l.e, kind: l.n ? 'narration' : l.fx || 'speech', context: ctx, visible: onStage(S, s, l),
      scene: s.id, ...(l.as ? { as: l.as } : {}), ...(l.dir.key ? { key: true } : {}) });
  }
  const d = directions(raw);
  for (const r of rows) r.direction = `${r.emotion}: ${d[r.id]}`;
  return rows;
}

export function main() {
  const rows = voiceLines();
  write('voices.jsonl', rows.map(r => JSON.stringify(r)).join('\n') + '\n');
  write('voices.config.json', { moods: MOODS, lexicon: LEXICON, replace: REPLACE });
  const dir = arg('extract');
  if (dir) {
    const out = path.resolve(dir);
    if (out.startsWith(REPO + path.sep)) throw new Error('keep extracted audio out of the repo');
    fs.mkdirSync(out, { recursive: true });
    const packs = {}, lines = rows.map(({ byteOffset, byteLength, ...r }) => {
      const b = (packs[r.file] ||= fs.readFileSync(path.join(REPO, r.file))), f = path.join(out, `${r.id}.mp3`);
      fs.writeFileSync(f, b.subarray(byteOffset, byteOffset + byteLength)); return JSON.stringify({ ...r, file: f });
    });
    fs.writeFileSync(path.join(out, 'voices.jsonl'), lines.join('\n') + '\n');
    console.log(`extracted ${rows.length} clips to ${out}`);
  }
}
if (isMain(import.meta.url)) main();
