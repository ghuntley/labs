// Hands stage layouts and terrain samples to the Blender builders.  node tests/shrek-2/ball/dump.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
const out = '/tmp/bal-tex'; mkdirSync(out, { recursive: true });
const AREAS = { moat: [-160, 10, 160, 320, 4], isle: [-80, -60, 80, 140, 2], road: [-110, -300, 110, 300, 4] };
for (const n of ['court', 'moat', 'isle', 'cell', 'bakery', 'tower', 'road']) {
  const m = await import(`../../../games/shrek-2/acts/ball/stages/${n}.js`), d = { marks: m.default.marks, props: m.default.props };
  for (const k in m) if (k !== 'default' && typeof m[k] !== 'function') d[k] = m[k];
  const A = AREAS[n];
  if (A) {
    const [x0, z0, x1, z1, c] = A, nx = Math.round((x1 - x0) / c) + 1, nz = Math.round((z1 - z0) / c) + 1, h = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h.push(+m.terrain(x0 + i * c, z0 + j * c).toFixed(2));
    d.grid = { x0, z0, c, nx, nz, h };
  }
  if (m.roadX) d.line = Array.from({ length: 151 }, (_, i) => { const z = 300 - i * 4; return [m.roadX(z), m.roadY(z), z, m.openness(z)]; });
  writeFileSync(`${out}/${n}.json`, JSON.stringify(d));
}
