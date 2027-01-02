// Size and cost of the built assets: node tests/the-matrix/betrayal/build/budget.mjs [area]
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { AREA_OF, AREAS } from '../../../../games/the-matrix/acts/betrayal/areas/index.js';
const DIR = fileURLToPath(new URL('../../../../games/the-matrix/assets/betrayal/', import.meta.url));
const kb = n => (n / 1024).toFixed(0).padStart(6) + 'K';
const size = f => statSync(DIR + f).size;
const walk = d => readdirSync(DIR + d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(d + e.name + '/') : [d + e.name]));
const per = {}, seen = new Set();
for (const f of readdirSync(DIR).filter(f => f.endsWith('.glb'))) {
  const n = f.slice(0, -4), a = n.startsWith('kit-') ? n.slice(4) : AREA_OF[n] || Object.keys(AREAS).find(a => n.startsWith(a)) || 'other';
  const b = readFileSync(DIR + f), J = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()), c = { all: [0, 0], hi: [0, 0], lo: [0, 0] };
  const visit = (i, t, k) => {
    const o = J.nodes[i]; t = o.extras?.tier || t;
    if (o.extras?.inst) { k = { all: 0, hi: 0, lo: 0 }; for (const [g, l] of Object.entries(JSON.parse(o.extras.inst))) k[g.split('@')[1] || 'all'] += l.length; }
    if (o.mesh !== undefined) for (const p of J.meshes[o.mesh].primitives) for (const [w, n] of Object.entries(k)) if (n) { const to = c[t === 'all' ? w : t]; to[0] += J.accessors[p.indices].count / 3 * n; to[1]++; }
    for (const ch of o.children || []) visit(ch, t, k);
  };
  for (const i of J.scenes[0].nodes) visit(i, 'all', { all: 1 });
  const P = per[a] ||= { glb: 0, tex: 0 }; P.glb += b.length;
  for (const m of J.materials || []) if (m.extras?.surf) { const d = JSON.parse(m.extras.surf), t = m.name.split('.')[0]; for (const x of d.unlit ? [d.map || t] : [d.map || t, d.normal || t + '_n', d.orm || t + '_o']) if (!seen.has(x)) { seen.add(x); P.tex += size(`tex/${x}.webp`); } }
  if (!process.argv[2] || process.argv[2] === a) console.log(`${n.padEnd(14)} ${kb(b.length)}  hi ${String(c.all[0] + c.hi[0]).padStart(7)} tris ${String(c.all[1] + c.hi[1]).padStart(4)} calls   lo ${String(c.all[0] + c.lo[0]).padStart(7)} tris ${String(c.all[1] + c.lo[1]).padStart(4)} calls`);
}
for (const [a, P] of Object.entries(per)) console.log(`${a.padEnd(8)} models ${kb(P.glb)}  own textures ${kb(P.tex)}  total ${((P.glb + P.tex) / 2 ** 20).toFixed(2)} MB`);
console.log(`all assets ${(walk('').reduce((s, f) => s + size(f), 0) / 2 ** 20).toFixed(2)} MB of 20`);
