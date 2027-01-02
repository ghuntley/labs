// Codec and decoder for the recorded play traces in traces.js. Pure JS.

export const CELL = 0.5;       // metres per walk cell
export const FIGHT_CELL = 1;   // metres per fight cell

const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const INDEX = new Map([...ALPHA].map((c, i) => [c, i]));

// Rows of `k` integers, delta coded per column, zigzag varints in 5-bit groups.
export function encodeInts(list, k) {
  let s = '';
  for (let i = 0; i < list.length; i++) {
    const d = list[i] - (i >= k ? list[i - k] : 0);
    let z = d < 0 ? -2 * d - 1 : 2 * d;
    while (z >= 32) { s += ALPHA[32 + (z % 32)]; z = Math.floor(z / 32); }
    s += ALPHA[z];
  }
  return s;
}
export function decodeInts(s, k) {
  const out = []; if (!s) return out;
  let z = 0, mul = 1;
  for (let i = 0; i < s.length; i++) {
    const v = INDEX.get(s[i]);
    z += (v & 31) * mul;
    if (v & 32) { mul *= 32; continue; }
    const d = z % 2 ? -(z + 1) / 2 : z / 2, n = out.length;
    out.push(d + (n >= k ? out[n - k] : 0)); z = 0; mul = 1;
  }
  return out;
}

const rows = (a, k, f) => { const r = []; for (let i = 0; i + k <= a.length; i += k) r.push(f(a.slice(i, i + k))); return r; };
const m = v => v / 10;

// -> { walk:[[x,y,z]], lie:[...], fight:[...], cams:[{pos,look}], use:[{pos,r}], props:[[x0,y0,z0,x1,y1,z1]], arenas:[{y, hull:[[x,z]]}], moving:Set }
export function decodeTrace(t) {
  const o = { walk: [], lie: [], fight: [], cams: [], use: [], props: [], arenas: [], moving: new Set() };
  if (!t) return o;
  const c = (s, k, ys) => rows(decodeInts(s, 3), 3, ([i, y, j]) => [(i + 0.5) * k, y * ys, (j + 0.5) * k]);
  o.walk = c(t.w, CELL, 0.5); o.lie = c(t.l, CELL, 0.5); o.fight = c(t.f, FIGHT_CELL, 1);
  o.cams = rows(decodeInts(t.c, 6), 6, a => ({ pos: a.slice(0, 3).map(m), look: a.slice(3).map(m) }));
  o.use = rows(decodeInts(t.i, 4), 4, a => ({ pos: a.slice(0, 3).map(m), r: m(a[3]) }));
  o.props = rows(decodeInts(t.p, 6), 6, a => a.map(m));
  for (const s of t.a || []) { const v = decodeInts(s, 2); o.arenas.push({ y: m(v[0]), hull: rows(v.slice(2), 2, ([x, z]) => [m(x), m(z)]) }); }
  if (t.m) for (const id of t.m.split(' ')) o.moving.add(id);
  return o;
}

export const encodeArena = a => encodeInts([Math.round(a.y * 10), 0, ...a.hull.flat().map(v => Math.round(v * 10))], 2);
