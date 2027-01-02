// Maps free-text material names and tag lists onto surface ids. Mirrors find() in py/surface/__init__.py.
import { ALIASES } from './aliases.js';

const prefer = new Set(ALIASES.prefer);
export const words = s => String(s).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z]+/).filter(w => w.length > 1)
  .flatMap(w => (ALIASES.words[w] ?? w).split(' ')).filter(Boolean);

function bigrams(s) { const o = new Map(); for (let i = 0; i < s.length - 1; i++) { const b = s.slice(i, i + 2); o.set(b, (o.get(b) || 0) + 1); } return o; }
function similar(a, b) {
  const A = bigrams(a), B = bigrams(b); let n = 0;
  for (const [k, v] of A) n += Math.min(v, B.get(k) || 0);
  return (2 * n) / Math.max(1, a.length + b.length - 2);
}

// table: { id: info }. hints: { color:[r,g,b], rough, metal }
export function find(table, query, hints = null, ids = Object.keys(table)) {
  const pool = new Set(ids);
  let ws;
  if (typeof query === 'string') {
    if (pool.has(query)) return query;
    const ex = ALIASES.exact[query.toLowerCase()];
    if (ex && pool.has(ex)) return ex;
    ws = words(query);
    if (ex && table[ex]) ws = [...ws, ...table[ex].tags.slice(0, 4)];
  } else ws = query.flatMap(w => (ALIASES.words[w] ?? String(w).toLowerCase()).split(' ')).filter(Boolean);
  let best = null, score = 0;
  for (const k of ids) {
    const s = table[k], parts = k.split('_');
    let sc = 0;
    ws.forEach((w, i) => {
      const wt = 1 + 0.1 * Math.min(i, 5);
      if (w === parts[0]) sc += 3 * wt;
      else if (parts.includes(w)) sc += 2 * wt;
      else if (w === s.kind || w === s.group) sc += 2.5 * wt;
      else if (s.tags.includes(w)) sc += 1.2 * wt;
    });
    if (sc <= 0 && !(hints && !ws.length)) continue;
    if (hints) sc += hintScore(s, hints);
    sc += (prefer.has(k) ? 0.2 : 0) - 0.01 * k.length + 1;
    if (sc > score) { best = k; score = sc; }
  }
  if (!best && typeof query === 'string') {
    let top = 0.55;
    for (const k of ids) { const v = similar(query.toLowerCase(), k); if (v > top) { top = v; best = k; } }
  }
  if (!best && hints) { let top = -1e9; for (const k of ids) { const v = hintScore(table[k], hints); if (v > top) { top = v; best = k; } } }
  return best;
}

function hintScore(s, h) {
  let v = 0;
  if (h.metal != null) v -= 3 * Math.abs(h.metal - s.metal);
  if (h.rough != null) v -= 1.5 * Math.abs(h.rough - s.rough);
  if (h.color) v -= 4 * Math.hypot(...[0, 1, 2].map(i => Math.sqrt(h.color[i]) - Math.sqrt(s.avg[i])));
  return v;
}

// The id in `have` that best stands in for `id`.
export function standin(catalog, have, id) {
  if (have[id]) return id;
  const ids = Object.keys(have);
  if (!ids.length) return null;
  const s = catalog[id];
  if (!s) return find(have, id, null, ids) || (have.concrete_wall ? 'concrete_wall' : ids[0]);
  let best = ids[0], top = -1;
  for (const k of ids) {
    const o = have[k];
    const v = o.tags.filter(t => s.tags.includes(t)).length + 4 * (o.kind === s.kind) + 3 * (o.group === s.group) + 2 * (k.split('_')[0] === id.split('_')[0]) + (o.impact === s.impact);
    if (v > top) { top = v; best = k; }
  }
  return best;
}
