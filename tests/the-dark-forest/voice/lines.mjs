// Lists every line to be voiced: node tests/the-dark-forest/voice/lines.mjs > lines.json
import { compile } from '../compile.mjs';
import { spoken, textOf, whoOf } from '../../../games/the-dark-forest/js/lines.js';
const out = [];
for (const ch of compile(true).chapters) {
  const where = new Map();
  ch.beats.forEach((b, i) => { for (const l of spoken({ beats: [b] })) where.set(l, { b: i, mode: b.mode, set: b.set }); });
  const ls = spoken(ch);
  ls.forEach((l, i) => {
    if (!l.m) throw new Error(`chapter ${ch.n}: no mood for "${textOf(l)}"`);
    out.push({ ch: ch.n, i, who: l.v0 || whoOf(l), as: whoOf(l), mood: l.m, d: l.d || '', x: l.x || '', text: textOf(l), q: l.q !== undefined ? 1 : 0, ...where.get(l) });
  });
  ch.notes.forEach((n, i) => {
    if (!n.m) throw new Error(`chapter ${ch.n}: no mood for the note ${n.title}`);
    out.push({ ch: ch.n, i: ls.length + i, who: 'Narrator', as: 'Narrator', mood: n.m, d: n.d || '', x: n.x || '', text: n.text, q: 0, b: n.b, note: n.title });
  });
}
console.log(JSON.stringify(out));
