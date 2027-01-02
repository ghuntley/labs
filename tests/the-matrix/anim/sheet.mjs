// Render contact sheets.
//   node sheet.mjs out.jpg clip1,clip2|/regex/ [--view q] [--n 8] [--w 200] [--h 240] [--src] [--cast neo] [--pair [--whole]] [--per 4] [--at 0.5]
// --src reads retargeted mocap from $MX_SRC/lib (names like rm_walk_neutral, am2_E1_JabLeft, c140_01, u1_Roll).
import { readdirSync } from 'node:fs';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { open } from './lib/browser.mjs';

const A = {}; const av = process.argv.slice(2), pos = [];
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true; else pos.push(av[i]);
const [out, sel] = pos;
const pick = names => (sel.startsWith('/') ? names.filter(n => new RegExp(sel.slice(1, -1)).test(n)) : sel.split(','));
const game = resolve(import.meta.dirname, '../../../games/the-matrix');
const b = await open();
let names, meta = {};
if (A.src) {
  const { mocap, libIndex } = await import('./lib/motion.mjs'); const { encode } = await import('./lib/encode.mjs');
  const clips = {};
  for (const spec of pick(Object.keys(libIndex()))) {
    const [n, r] = spec.split('@'); let s = mocap(n);
    if (r) { const [a, z] = r.split(':').map(Number); s = s.cut(a, z); }
    s.center(0).face(0); clips[spec] = { seq: s, tol: 0.004 };
  }
  writeFileSync('/tmp/mx-src.mxa', encode(clips)); names = await b.load('/tmp/mx-src.mxa');
} else {
  for (const f of readdirSync(game + '/assets/anim').filter(f => f.endsWith('.mxa'))) await b.load('/games/the-matrix/assets/anim/' + f);
  const info = await b.pg.evaluate(() => window.P.info());
  meta = (await import(game + '/anim/meta.js')).CLIP_META;
  names = pick(Object.keys(info));
  for (const n of names) meta[n] = { ...(meta[n] || {}), dur: info[n]?.d };
}
const N = +(A.n || 8), views = String(A.view || 'q').split(',');
const rows = [];
for (const n of names) for (const view of views) {
  const m = meta[n] || {}, r = { clip: n, view, hits: m.hits };
  if (A.at) r.times = String(A.at).split(',').map(v => (v === 'hit' ? m.hits?.[0] ?? m.dur / 2 : +v <= 1 && A.rel ? +v * m.dur : +v));
  else if (m.hits?.length && !A.even) {
    // even samples with the nearest ones snapped to contact times
    const t = Array.from({ length: N }, (_, i) => (m.dur * i) / (N - 1));
    for (const h of m.hits) { let k = 1; for (let i = 1; i < N - 1; i++) if (Math.abs(t[i] - h) < Math.abs(t[k] - h)) k = i; if (!m.hits.includes(t[k])) t[k] = h; }
    r.times = t.sort((a, b) => a - b);
  }
  if (A.pair && m.pair) r.pair = m.pair;
  rows.push(r);
}
const num = k => (A[k] !== undefined ? +A[k] : undefined);
await b.shot(out, 'sheet', { rows, n: N, w: num('w'), h: num('h'), dist: num('dist'), cy: num('cy'), per: num('per'), cast: A.cast, cast2: A.cast2, focus: A.focus, follow: !!A.src || !!A.follow, whole: !!A.whole, props: !A.noprops });
await b.close();
