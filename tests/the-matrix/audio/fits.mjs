// Keeps replaced takes from being cut off in play. Reads {chapter: {id: [old, new]}} seconds and prints the
// replacements to undo so that every chapter still plays through with each line heard out, as release.test.mjs checks.
//   node tests/the-matrix/audio/fits.mjs lengths.json
import { readFileSync } from 'node:fs';
import { audit } from '../tools/overlay.mjs';
import { loadChapter } from '../../../games/the-matrix/core/registry.js';

async function faults(ch, len) {
  const cut = []; let cur = null;
  const end = g => { if (cur && !g.skipping && cur.t < cur.dur - 0.4 && cur.t < cur.dur * 0.8) cut.push(cur.id); cur = null; };
  const r = await audit(ch, {
    every: 1, env: { voice: (k, id) => (k === ch.id ? len[id] || 0 : 0) },
    tap: (e, g) => { if (e.type === 'line' && !e.line.bark) { end(g); cur = e.line; } else if ((e.type === 'lineEnd' && e.line === cur) || e.type === 'lineStop' || e.type === 'chapterDone') end(g); },
  });
  const g = r.game;
  if (g.error || r.state !== 'done' || g.errors.length || r.found.length) cut.push('*');
  return cut;
}

const all = JSON.parse(readFileSync(process.argv[2], 'utf8')), undo = [];
for (const [id, lines] of Object.entries(all)) {
  const ch = await loadChapter(id);
  const keep = Object.keys(lines).filter(k => lines[k][0] !== lines[k][1]);
  const len = ks => Object.fromEntries(Object.entries(lines).map(([k, [a, b]]) => [k, ks.includes(k) ? b : a]));
  const base = (await faults(ch, len([]))).length;
  const fine = async ks => (await faults(ch, len(ks))).length <= base;
  if (await fine(keep)) continue;
  // Drop the lines that were cut, then add the rest back one at a time if that was not enough.
  const cut = new Set(await faults(ch, len(keep)));
  const rest = keep.filter(k => !cut.has(k));
  let good = rest;
  if (!(await fine(rest))) { good = []; for (const k of rest) if (await fine([...good, k])) good.push(k); }
  for (const k of keep) if (!good.includes(k)) undo.push(`${id}/${k}`);
}
console.log(JSON.stringify(undo));
