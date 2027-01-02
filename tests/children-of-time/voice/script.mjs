// Joins the story with direction.txt into the recording script.
// node tests/children-of-time/voice/script.mjs > script.json
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compile } from '../compile.mjs';
import { spoken, lineKey } from '../../../games/children-of-time/js/voice.js';

export function direction() {
  const out = {}; let ch;
  for (const raw of readFileSync(new URL('./direction.txt', import.meta.url), 'utf8').split('\n')) {
    const l = raw.trim();
    if (l.startsWith('## ')) { ch = l.slice(3); out[ch] = []; continue; }
    if (!l || l.startsWith('#')) continue;
    const [mood, who, start, how, ...rest] = l.split(' | ');
    if (!how || rest.length) throw new Error(`${ch}: cannot read "${l}"`);
    out[ch].push({ mood, who: who === 'Narrator' ? '' : who, start, how });
  }
  return out;
}

export function script() {
  const D = direction(), out = [];
  for (const ch of compile()) {
    const lines = spoken(ch), d = D[ch.id] ?? [];
    if (d.length !== lines.length) throw new Error(`${ch.id}: ${d.length} directions for ${lines.length} lines`);
    lines.forEach(([who, text, kind, bi], i) => {
      const dir = d[i];
      if (dir.who !== who || !text.split(/\s+/).join(' ').startsWith(dir.start)) throw new Error(`${ch.id} #${i}: direction "${dir.who}: ${dir.start}" does not match "${who}: ${text}"`);
      const b = ch.beats[bi];
      out.push({ ch: ch.id, i, key: lineKey(who, text), who, text, kind, mood: dir.mood, how: dir.how, set: b?.set ?? '', mode: b?.mode ?? 'card' });
    });
  }
  return out;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(script()));
