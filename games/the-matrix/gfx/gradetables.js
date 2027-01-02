// Grading tables: a small cache of baked grades, plus edits other systems lay over them.
//
// fx/grade.js edits the bytes of the current table (`R.sys.post.lutB`) in place. That table must
// stay a LUT_SIZE cube of RGBA bytes, red fastest, on the log axis of grade.js. Edits made through
// the public hook go into a separate copy, so the two never overwrite each other.
import * as THREE from '../vendor/three.module.min.js';
import { buildLUT, gradeColor, resolveGrade, logDecode, LUT_SIZE } from './grade.js';

const N = LUT_SIZE, CELLS = N * N * N;
const AXIS = Array.from({ length: N }, (_, i) => (i === 0 ? 0 : logDecode(i / (N - 1))));
const byte = v => (v > 0 ? (v < 1 ? Math.round(v * 255) : 255) : 0);
const unit = v => (v > 0 ? Math.min(1, +v) : 0);

function table(data) {
  const t = new THREE.Data3DTexture(data, N, N, N);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}

function pure(grade) {
  const f = buildLUT(grade), d = new Uint8Array(f.length);
  for (let i = 0; i < f.length; i++) d[i] = Math.round(f[i] * 255);
  return d;
}

export function createGradeTables() {
  const cache = new Map(), info = new Map(), edits = [];
  let cur = null, rev = 0;

  function get(grade, keep = []) {
    const key = JSON.stringify(grade);
    let t = cache.get(key);
    if (t) { cache.delete(key); cache.set(key, t); info.get(t).spec = grade; return t; }
    const d = pure(grade);
    t = table(d); cache.set(key, t);
    info.set(t, { key, spec: grade, born: t.version, G: grade.gains !== undefined ? grade : resolveGrade(grade), out: null, sig: '', solved: new Map(), pure: null });
    if (cache.size > 10) for (const [k, o] of cache) if (o !== t && !keep.includes(o)) { drop(k, o); break; }
    return t;
  }
  function drop(k, t) { info.get(t)?.out?.dispose(); info.delete(t); t.dispose(); cache.delete(k); }

  // Cells an edit changes on one table, and what it changes them to.
  function solve(e, I, src) {
    let s = I.solved.get(e);
    if (s && s.rev === e.rev) return s;
    const idx = [], to = [], o = [0, 0, 0];
    try {
      for (const c of e.cells) {
        const p = c * 4, r = c % N, g = ((c / N) | 0) % N, b = (c / (N * N)) | 0;
        o[0] = src[p] / 255; o[1] = src[p + 1] / 255; o[2] = src[p + 2] / 255;
        const v = e.fn(AXIS[r], AXIS[g], AXIS[b], o, I.spec) || o;
        const x = byte(v[0]), y = byte(v[1]), z = byte(v[2]);
        if (x !== src[p] || y !== src[p + 1] || z !== src[p + 2]) { idx.push(p); to.push(x, y, z); }
      }
    } catch (err) { console.warn('gfx: grade edit failed', err); idx.length = 0; to.length = 0; e.dead = true; }
    s = { rev: e.rev, idx: Int32Array.from(idx), to: Uint8Array.from(to) };
    I.solved.set(e, s);
    return s;
  }

  // The table to draw with.
  function shown(t) {
    if (!edits.length || !t) return t;
    const I = info.get(t); if (!I) return t;
    let sig = '';
    for (const e of edits) if (e.amount > 0 && !e.dead) sig += `${e.id}:${e.rev}:${e.amount};`;
    if (!sig) return t;
    sig += t.version;
    if (sig === I.sig) return I.out;
    I.out ||= table(new Uint8Array(CELLS * 4));
    const src = t.image.data, d = I.out.image.data;
    d.set(src);
    for (const e of edits) {
      if (!(e.amount > 0) || e.dead) continue;
      if (!I.pure) I.pure = t.version === I.born ? src.slice() : pure(I.spec);
      const s = solve(e, I, I.pure), k = e.amount;
      for (let j = 0; j < s.idx.length; j++) for (let i = 0; i < 3; i++) { const p = s.idx[j] + i; d[p] = Math.round(d[p] + (s.to[j * 3 + i] - d[p]) * k); }
    }
    I.out.needsUpdate = true; I.sig = sig;
    return I.out;
  }

  let ids = 0;
  function edit(fn, o = {}) {
    if (typeof fn !== 'function') throw new TypeError('R.grade.edit needs a function');
    const cells = [];
    for (let c = 0; c < CELLS; c++) if (!o.where || o.where(AXIS[c % N], AXIS[((c / N) | 0) % N], AXIS[(c / (N * N)) | 0])) cells.push(c);
    const e = { id: ++ids, fn, cells: Int32Array.from(cells), amount: unit(o.amount ?? 1), rev: ++rev, dead: false };
    edits.push(e);
    const h = {
      get amount() { return e.amount; },
      set amount(v) { e.amount = Math.round(unit(v) * 64) / 64; },
      set(v) { h.amount = v; return h; },
      // Run `fn` again, after something it reads has changed.
      refresh() { e.rev = ++rev; return h; },
      remove() {
        const i = edits.indexOf(e); if (i < 0) return;
        edits.splice(i, 1); e.dead = true;
        for (const I of info.values()) { I.solved.delete(e); I.sig = ''; if (!edits.length && I.out) { I.out.dispose(); I.out = null; } }
      },
    };
    h.dispose = h.remove;
    return h;
  }

  const api = {
    get key() { return cur ? info.get(cur).key : ''; },
    get spec() { return cur ? info.get(cur).spec : null; },
    // Display colour (0..1) for exposed scene light, before any edit.
    color(r, g, b, out = [0, 0, 0]) { return gradeColor(r, g, b, cur ? info.get(cur).G : resolveGrade({}), out); },
    edit,
  };

  return {
    get, shown, api,
    use(t) { cur = t; },
    trim(keep) { for (const [k, o] of cache) if (!keep.includes(o)) drop(k, o); },
    dispose() { edits.length = 0; for (const [k, o] of [...cache]) drop(k, o); cur = null; },
  };
}
