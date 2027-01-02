// Writes tests/the-dark-forest/voice/lines.jsonl: every voiced line and where its clip lies.
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { clips } from '../../../games/the-dark-forest/js/voice.js';
const lines = JSON.parse(execFileSync(process.execPath, [fileURLToPath(new URL('../voice/lines.mjs', import.meta.url))], { maxBuffer: 1e8 }));
const out = lines.map(l => { const c = clips(l.ch)?.[l.i] || { o: 0, len: 0, dur: 0 };
  return JSON.stringify({ id: `${l.ch}:${l.i}`, file: `assets/voice/c${String(l.ch).padStart(2, '0')}.bin`, offset: 0, byteOffset: c.o, byteLength: c.len, duration: c.dur, text: l.text, speaker: l.as, voice: l.who, mood: l.mood, direction: l.d, scene: l.b === undefined ? null : `${l.ch}.${l.b}`, set: l.set }); });
writeFileSync(new URL('../voice/lines.jsonl', import.meta.url), out.join('\n') + '\n');
console.log(out.length, 'lines');
