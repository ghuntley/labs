// Lists every line to be voiced: node tests/rendezvous-with-rama/voice/lines.mjs > lines.json
import { compile } from '../compile.mjs';
import { spoken, textOf, whoOf } from '../../../games/rendezvous-with-rama/js/lines.js';
import { readFileSync } from 'node:fs';
const moods = new Map(readFileSync(new URL('notes.txt', import.meta.url), 'utf8').split('\n').filter(r => r && r[0] !== '#').map(r => r.split('|').map(s => s.trim())).map(([t, m]) => [t, m]));
const noteMood = t => { if (!moods.has(t)) throw new Error(`no direction for the note ${t}`); return moods.get(t); };
const out = [];
for (const ch of compile().chapters) {
  const where = new Map();
  ch.beats.forEach((b, i) => { for (const l of spoken({ beats: [b] })) where.set(l, { b: i, mode: b.mode, set: b.set, cast: b.o.cast || [] }); });
  const ls = spoken(ch);
  ls.forEach((l, i) => out.push({ ch: ch.n, i, pov: ch.pov, who: whoOf(l), mood: l.m || '', text: textOf(l), q: l.q !== undefined ? 1 : 0, ...where.get(l) }));
  // field notes follow the lines of their chapter
  ch.notes.forEach((n, i) => out.push({ ch: ch.n, i: ls.length + i, who: 'Narrator', mood: noteMood(n.title), text: n.text, q: 0, b: n.b, note: n.title }));
}
console.log(JSON.stringify(out));
