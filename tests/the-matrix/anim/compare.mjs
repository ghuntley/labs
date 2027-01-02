// Side-by-side strips from any source.
//   node compare.mjs out.jpg g:jab k:jab b:jab m:am2_E1_JabLeft@0:1 t:jab [--view p] [--n 8] [--w 170] [--h 200]
// c guide then built, g guide, b built, k every generated sample (k:name.1 one), t kept take, m mocap, f file.bin
import { writeFileSync, readFileSync } from 'node:fs';
import { open } from './lib/browser.mjs';
import { encode } from './lib/encode.mjs';
import { mocap, clamp } from './lib/motion.mjs';
import { guide, loadBuilt, samples, jobOf, genTake, fromBin } from './lib/store.mjs';

const A = {}, pos = [], av = process.argv.slice(2);
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true; else pos.push(av[i]);
const out = pos.shift(), N = +(A.n || 8);
const clips = {}, rows = [];
const add = (label, seq, o = {}) => {
  const id = 'c' + rows.length; clips[id] = { seq, tol: 0.003, info: o.info || {} };
  for (const view of String(A.view || 'p').split(',')) rows.push({ clip: id, label, view, ...o, info: undefined });
};
const span = (a, b, hits = []) => {
  const t = Array.from({ length: N }, (_, i) => a + ((b - a) * i) / (N - 1));
  for (const h of hits) { let k = 1; for (let i = 1; i < N - 1; i++) if (Math.abs(t[i] - h) < Math.abs(t[k] - h)) k = i; t[k] = h; }
  return t;
};
const gen = (label, s, j) => {
  const [a, b] = j?.win && !A.full ? j.win : [0, s.dur], hits = (j?.at || []).filter(h => h > a && h < b);
  if (!j?.clip) s.center(0);
  add(label, s, { times: span(a, b, hits), hits, follow: !j?.clip || !!A.follow });
};
for (const spec of pos.flatMap(p => p.split(',')).flatMap(p => (p.startsWith('c:') ? ['g:' + p.slice(2), 'b:' + p.slice(2)] : [p]))) {
  const kind = spec[0], [n, r] = spec.slice(2).split('@');
  const cut = s => (r ? s.cut(...r.split(':').map(Number)) : s);
  if (kind === 'g' || kind === 'b') {
    const c = kind === 'g' ? guide(n) : loadBuilt('built', n), s = c.seq, hits = c.meta.hits || [];
    const { kind: k, seat } = c.info;
    add(`${kind === 'g' ? 'old' : 'new'} ${n}`, s, { times: span(0, s.dur, hits), hits, info: { kind: k, seat }, dress: n, follow: !!A.follow });
  } else if (kind === 'k') {
    const [j, i] = n.split('.'), job = jobOf(j);
    samples(j).forEach((s, q) => { if (i === undefined || +i === q) gen(`${j}.${q}`, cut(s), r ? null : job); });
  } else if (kind === 't') { const s = genTake(n); gen('take ' + n, s, s.job); }
  else if (kind === 'm') { const s = cut(mocap(n)).center(0).face(0); add(n + (r ? '@' + r : ''), s, { follow: true }); }
  else if (kind === 'f') add(n, fromBin(readFileSync(n)), { follow: !!A.follow });
}
const file = `/tmp/mx-cmp-${process.pid}.mxa`; writeFileSync(file, encode(clips));
const b = await open(); await b.load(file);
const num = k => (A[k] !== undefined ? +A[k] : undefined);
await b.shot(out, 'sheet', { rows, n: N, w: num('w') || 160, h: num('h') || 190, dist: num('dist'), cy: num('cy'), per: num('per'), cast: A.cast, focus: A.focus });
await b.close();
