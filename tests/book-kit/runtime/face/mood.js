// Resolves any emotion word or short direction to an authored expression. Mirrors py/face/emotion.py.
import { LEXICON as L } from './lexicon.js';
import { EXPRESSIONS } from './expressions.js';

let IX = null;
const pair = v => { const [e, k] = v.split('@'); return [e, k === undefined ? 0.75 : +k]; };
function index() {
  if (IX) return IX;
  const syn = new Map(), tags = new Map(), dl = new Map(), tx = new Map(), plain = new Map();
  for (const e in L.syn) for (let g of L.syn[e].split('|')) {
    let k = 0.75; const m = g.match(/^\s*([\d.]+):(.*)$/s); if (m) { k = +m[1]; g = m[2]; }
    for (const w of g.split(/\s+/)) if (w && !syn.has(w)) syn.set(w, [e, k]);
  }
  for (const w in L.tags) tags.set(w, pair(L.tags[w]));
  for (const [src, dst] of [[L.delivery, dl], [L.text, tx]]) for (const e in src) for (const w of src[e].split(' ')) if (w && !dst.has(w)) dst.set(w, e);
  for (const e in L.plain) for (const w of L.plain[e].split(' ')) plain.set(w, pair(e));
  const set = s => new Set(s.split(' '));
  return IX = { syn, tags, dl, tx, plain, up: set(L.up), down: set(L.down), neg: set(L.neg), mild: set(L.mild || ''), held: set(L.held || ''), weak: new Map((L.weak || '').split(' ').map(w => [w, 1])) };
}
const norm = s => String(s).trim().toLowerCase().replace(/[\s-]+/g, '_');
const toks = s => String(s).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/’/g, "'").replace(/[_-]/g, ' ').match(/[a-zà-ÿ0-9']+|[,.;:!?]/g) || [];
const SUF = [['ly', ''], ['ily', 'y'], ['ally', 'al'], ['ally', ''], ['ness', ''], ['iness', 'y'], ['ing', ''], ['ing', 'e'], ['ed', ''], ['ed', 'e'], ['s', ''], ['es', ''], ['ful', ''], ['fully', '']];
function find(map, w) {
  if (map.has(w)) return map.get(w);
  for (const [s, r] of SUF) if (w.endsWith(s) && w.length - s.length >= 3) {
    const b = w.slice(0, -s.length) + r;
    if (map.has(b)) return map.get(b);
    if (!r && b.length > 3 && b.at(-1) === b.at(-2) && map.has(b.slice(0, -1))) return map.get(b.slice(0, -1));
    if (s === 'ing' && map.has(b + 'ed')) return map.get(b + 'ed');
  }
  return null;
}
function plainOf(s) {
  const { plain } = index(), t = toks(s); let hit = null;
  for (let i = 0; i < t.length; i++) { const h = plain.get(t[i] + '_' + t[i + 1]) || plain.get(t[i]); if (h && (!hit || h[0] === 'neutral')) hit = h; }
  return hit;
}

const WARM = new Set(['warm', 'tender', 'joy', 'amused', 'shy', 'relieved', 'smug', 'sly', 'wry']);
const soften = r => WARM.has(r.expr) && r.k > 0.55 ? { ...r, k: 0.55 } : r;
const MANNER = new Set(['whisper', 'whispering', 'whispered', 'hushed', 'hush', 'shout', 'shouting', 'loud', 'soft', 'quiet', 'sing', 'singing', 'song', 'chant']);

export function makeResolver(overrides = {}) {
  const over = new Map(), cache = new Map(), loose = new Set();
  const result = (expr, k, delivery = [], known = true) => ({ expr, mood: EXPRESSIONS[expr]?.mood || 'neutral', k: expr === 'neutral' ? 0 : k, delivery, known });
  function tag(s) {
    const I = index(), n = norm(s), d = I.dl.has(n) ? [I.dl.get(n)] : [];
    const p = plainOf(s); if (p) return result(p[0], p[1]);
    if (over.has(n)) return I.mild.has(n) ? soften(over.get(n)) : over.get(n);
    if (I.mild.has(n)) return result('warm', 0.5);
    if (EXPRESSIONS[s]) return result(s, 0.75, d);
    const h = I.tags.get(n) || (EXPRESSIONS[n] ? [n, 0.75] : null) || find(I.syn, n) || (n.includes('_') ? null : find(I.tags, n));
    if (h) return result(h[0], h[1], d);
    return d.length ? result('neutral', 0, d) : null;
  }
  function scan(s) {
    const I = index(), t = toks(s), sc = {}, dl = new Set(), found = []; let rank = 0, mod = 1, neg = 0, boost = 1, held = false, mild = false;
    for (let i = 0; i < t.length; i++) {
      if (/^[,.;:!?]$/.test(t[i])) { neg = 0; mod = 1; boost = 1; held = false; continue; }
      let hit = null, d = null, kind = null, n = 1, weak = false;
      for (let m = Math.min(5, t.length - i); m >= 1; m--) {
        const g = t.slice(i, i + m).join('_'); n = m;
        if (over.has(g)) { const o = over.get(g); hit = [o.expr, o.k || 0.75]; break; }
        if (I.mild.has(g)) { hit = ['warm', 0.5]; weak = mild = true; break; }
        if (I.neg.has(g)) { kind = 'neg'; break; } if (I.held.has(g)) { kind = 'held'; break; } if (I.up.has(g)) { kind = 'up'; break; } if (I.down.has(g) && !I.syn.has(g)) { kind = 'down'; break; }
        d = m > 1 ? I.dl.get(g) : find(I.dl, g); hit = m > 1 ? I.syn.get(g) : find(I.syn, g);
        if (d || hit) { weak = !!(m > 1 ? I.weak.get(g) : find(I.weak, g)); break; }
      }
      i += n - 1;
      if (kind === 'neg') { neg = 3; continue; } if (kind === 'up') { mod = 1.25; continue; } if (kind === 'down') { mod = 0.7; continue; } if (kind === 'held') { held = true; continue; }
      if ((hit || d) && neg <= 0) {
        if (d && !held) dl.add(d);
        if (hit) {
          let w = (1 / (1 + 0.25 * rank)) * (hit[0] === 'neutral' ? 0.5 : 1) * (n > 1 ? 1.3 : 1) * boost;
          if (held) { mod = 0.6; w *= 0.5; weak = true; }
          found.push([hit[0], w * mod, Math.min(1, hit[1] * mod), weak]); rank += weak ? 0.5 : 1;
        }
        mod = 1; held = false;
      } else if (hit || d) { neg = 0; mod = 1; held = false; } else { if (t[i] === 'but' || t[i] === 'yet') { neg = 0; boost = 1.6; } else neg--; }
    }
    const clear = found.some(f => !f[3] && f[0] !== 'neutral') || found.filter(f => f[0] === 'neutral').length >= 2;
    for (const [e, w, k, weak] of found) { const c = sc[e] ||= [0, 0]; c[0] += weak && clear ? w * 0.4 : w; c[1] = Math.max(c[1], k); }
    const best = Object.keys(sc).sort((a, b) => sc[b][0] - sc[a][0])[0];
    const r = best ? result(best, sc[best][1], [...dl]) : result('neutral', 0, [...dl], dl.size > 0);
    return mild ? soften(r) : r;
  }
  // A leading tag decides unless it only names a manner of speaking or no feeling at all.
  function lead(a, b, name) {
    const delivery = [...new Set([...a.delivery, ...b.delivery])];
    const r = b.known && b.expr !== 'neutral' && (a.expr === 'neutral' || MANNER.has(norm(name)) || loose.has(norm(name))) ? b : a;
    return { ...r, delivery };
  }
  function resolve(s) {
    if (s == null || s === '') return result('neutral', 0, [], false);
    if (Array.isArray(s)) {
      const hit = s.filter(x => typeof x === 'string').map(plainOf).filter(Boolean).sort((a, b) => a[1] - b[1])[0]; if (hit) return result(hit[0], hit[1]);
      const rs = s.map(resolve).filter(r => r.known); if (!rs.length) return result('neutral', 0, [], false);
      const other = rs.slice(1).find(r => r.expr !== 'neutral') || rs[0], r = lead(rs[0], other, s.find(x => resolve(x).known));
      return { ...r, delivery: [...new Set(rs.flatMap(x => x.delivery))] };
    }
    if (typeof s === 'object') return s.expr || s.mood || s.name ? fromSpec(s) : resolve(Object.values(s).filter(v => typeof v === 'string'));
    let r = cache.get(s); if (r) return r;
    const m = !over.has(norm(s)) && /^\s*([\w-]+(?: [\w-]+)?)\s*[:|]\s*(\S[\s\S]*)/.exec(s), head = m && !plainOf(s) && tag(m[1]);
    r = head ? lead(head, scan(m[2]), m[1]) : (toks(s).length <= 3 || over.has(norm(s)) ? tag(s) : null) || (plainOf(s) ? tag(s) : scan(s));
    if (cache.size > 500) cache.clear(); cache.set(s, r); return r;
  }
  function fromSpec(v) {
    if (typeof v === 'string') { const [e, k] = v.split('@'); const r = resolve(e); return k === undefined ? r : result(r.expr, +k, r.delivery, r.known); }
    if (Array.isArray(v)) { const r = resolve(v[0]); return result(r.expr, v[1] ?? r.k, v[2] || r.delivery, r.known); }
    const r = resolve(v.expr || v.mood || v.name); return result(r.expr, v.k ?? r.k, v.delivery || r.delivery, r.known);
  }
  for (const k in overrides) { over.set(norm(k), fromSpec(overrides[k])); if (overrides[k]?.loose) loose.add(norm(k)); }
  cache.clear();
  return resolve;
}

// A guess from the spoken words alone.
export function moodFromText(text) {
  const { tx, neg } = index(), t = toks(text || ''), sc = {};
  for (let i = 0; i < t.length; i++) for (let m = Math.min(5, t.length - i); m >= 1; m--) {
    const key = t.slice(i, i + m).join('_'), e = tx.get(key) || (/[?!]/.test(t[i + m] || '') ? tx.get(key + t[i + m]) : null);
    if (e) { if (!neg.has(t[i - 1])) sc[e] = (sc[e] || 0) + 1 + 0.4 * (m - 1); i += m - 1; break; }
  }
  const best = Object.keys(sc).sort((a, b) => sc[b] - sc[a])[0];
  return best ? { expr: best, mood: EXPRESSIONS[best].mood, k: Math.min(0.65, 0.4 + 0.12 * sc[best]) } : null;
}
export const affect = e => L.av[e] || L.av.neutral;
