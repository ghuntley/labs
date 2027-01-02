// Catalogue queries. Mirrored by py/build/props.py.
import { hash } from '../core/util.js';

const globs = new Map();
const glob = p => { let g = globs.get(p); if (!g) globs.set(p, g = new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$')); return g; };
const arr = v => (v == null ? null : Array.isArray(v) ? v : [v]);

export function matches(e, q) {
  if (q == null || q === '*') return true;
  if (typeof q === 'string') {
    if (q === e.id) return true;
    if (q[0] === '#') { const t = q.slice(1); return e.role === t || e.theme === t || !!e.tags?.includes(t) || !!e.themes?.includes(t); }
    return q.includes('*') && glob(q).test(e.id);
  }
  if (Array.isArray(q)) return q.some(x => matches(e, x));
  if (q.id && !matches(e, q.id)) return false;
  if (q.role && !arr(q.role).includes(e.role)) return false;
  if (q.theme && !arr(q.theme).some(t => e.theme === t || e.themes?.includes(t))) return false;
  if (q.era && e.era?.length && !e.era.includes('any') && !arr(q.era).some(t => e.era.includes(t))) return false;
  if (q.tag && !arr(q.tag).every(t => e.tags?.includes(t) || e.role === t)) return false;
  if (q.mount && e.mount !== q.mount) return false;
  if (q.not && matches(e, q.not)) return false;
  if (q.maxSize && e.size) { const m = arr(q.maxSize); if (m.length === 1 ? Math.max(...e.size) > m[0] : e.size.some((s, i) => m[i] && s > m[i])) return false; }
  if (q.minSize && e.size && Math.max(...e.size) < q.minSize) return false;
  return true;
}

export class Catalog {
  constructor(items = {}) { this.items = new Map(); this.add(items); }
  add(items) { for (const e of Array.isArray(items) ? items : Object.entries(items).map(([id, e]) => ({ id, ...e }))) this.items.set(e.id, e); }
  get(id) { return this.items.get(id) || null; }
  has(id) { return this.items.has(id); }
  list(q) { const out = []; for (const e of this.items.values()) if (matches(e, q)) out.push(e); return out.sort((a, b) => (a.id < b.id ? -1 : 1)); }
  // Exact id, or a stable pick among matches.
  pick(q, seed = 0) {
    if (typeof q === 'string' && this.items.has(q)) return this.items.get(q);
    const l = this.list(q); if (!l.length) return null;
    return l[hash(String(seed) + JSON.stringify(q)) % l.length];
  }
}
