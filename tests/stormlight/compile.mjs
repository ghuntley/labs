// Compiles per-chapter adaptation files into the shipped chronicle.
//   node tests/stormlight/compile.mjs <chapter dir> <manifest.json>
// The shipped data has since been edited in place to paraphrase quoted passages.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { arcOf, HERO } from '../../games/stormlight/core/data.js';

const [dir, manifest] = process.argv.slice(2);
const out = new URL('../../games/stormlight/data/', import.meta.url);
const man = JSON.parse(readFileSync(manifest, 'utf8'));
const read = f => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'));

// Editorial fixes applied on top of the adapted text.
const FIX = {
  'row-105': s => s.replace('A body falls from above. It is Teft.', 'Moash has struck down Teft.').replace('only for Moash to drop Teft\'s body before him', 'only to find that Moash has killed Teft'),
  'ob-i13': s => s.replace('convinced her life ended with her fall', 'convinced that nothing lies ahead of her since her fall'),
};

// Epigraphs left out because they dwell on wanting release through death.
const QUIET = new Set(['wok-003', 'wok-054', 'wok-060', 'wok-063', 'wok-067', 'row-091']);

const label = m => m.kind === 'chapter' ? `${+m.id.split('-')[1]}` : m.kind === 'interlude' ? `I-${m.id.split('-i')[1]}` : { prelude: 'Prelude', prologue: 'Prologue', epilogue: 'Epilogue' }[m.kind];
const index = [], books = {}, codex = [];
const clean = s => typeof s === 'string' ? s.replace(/^>\s*/, '').replace(/\s+/g, ' ').trim() : s;
const deep = o => typeof o === 'string' ? clean(o) : Array.isArray(o) ? o.map(deep) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, deep(v)])) : o;

for (const m of man) {
  if (!existsSync(`${dir}/${m.id}.json`)) { console.warn('missing', m.id); continue; }
  let raw = readFileSync(`${dir}/${m.id}.json`, 'utf8'); if (FIX[m.id]) raw = FIX[m.id](raw);
  const d = deep(JSON.parse(raw));
  if (d.appendix) { codex.push({ book: m.book, title: d.title, kind: 'appendix', items: d.details.map(x => [x.title, x.text, x.cat]) }); continue; }
  const { coverage, omitted, supporting, reward, ...ch } = d;
  if (QUIET.has(ch.id)) ch.epigraph = '';
  if (!ch.epigraph) ch.source = '';
  ch.epigraph = ch.epigraph.replace(/^“([^“”]*)”$/, '$1'); ch.source = ch.source.replace(/^[—–-]\s*/, '');
  const povArcs = [...new Set(ch.beats.map(b => arcOf(b.pov || ch.pov)))];
  ch.arcs = povArcs;
  for (const b of ch.beats) { if (b.pov === ch.pov) delete b.pov; if (b.env === ch.env) delete b.env; if (b.mood === ch.mood) delete b.mood; for (const k of ['lines', 'after']) if (b[k] && !b[k].length) delete b[k]; }
  if (!ch.era) delete ch.era; if (!ch.care) delete ch.care; if (!ch.epigraph) { delete ch.epigraph; delete ch.source; }
  ch.n = label(m); if (reward) ch.reward = reward;
  (books[m.book] ||= []).push(ch);
  const e = { id: ch.id, book: m.book, n: ch.n, t: ch.title, pov: ch.pov, arcs: povArcs, sup: supporting.filter(a => HERO[a] && !povArcs.includes(a)), env: ch.env };
  if (reward) e.rw = [reward.name, reward.kind];
  if (ch.care) e.care = 1; if (ch.era) e.era = ch.era; if (m.part) e.part = m.part;
  if (ch.beats.some(b => ['fight', 'duel', 'boss', 'defend', 'command'].includes(b.type))) e.fight = 1;
  index.push(e);
}
const plates = {};
for (const f of readdirSync(dir).filter(f => f.startsWith('plates')).sort()) for (const p of read(f)) {
  if (/^(Part |Interludes)/.test(p.title) || !p.text) continue;
  (plates[p.book] ||= []).push([clean(p.title), clean(p.text), 'art']);
}
for (const [book, items] of Object.entries(plates)) codex.push({ book, title: 'Sketchbook and maps', kind: 'art', items });
const w = (f, o) => writeFileSync(new URL(f, out), JSON.stringify(o));
w('index.json', index); w('codex.json', codex); for (const b in books) w(`${b}.json`, books[b]);
console.log(index.length, 'chapters,', codex.reduce((n, c) => n + c.items.length, 0), 'codex entries');
