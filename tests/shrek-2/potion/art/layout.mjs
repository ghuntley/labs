// Dumps stage layouts (constants, marks, solids, terrain samples) to JSON for the Blender builders.
import { writeFileSync, mkdirSync } from 'node:fs';
const out = process.argv[2] || '/tmp/pot-layout'; mkdirSync(out, { recursive: true });
const dir = new URL('../../../../games/shrek-2/acts/potion/', import.meta.url);
const climb = await import(new URL('lib/climb.js', dir));
for (const f of ['forest', 'palace-hall', 'garden', 'works', 'reception', 'factory', 'study', 'vault', 'farm', 'barn', 'chamber']) {
  const mod = await import(new URL(`stages/${f}.js`, dir)), d = mod.default, o = { marks: d.marks, solids: d.solids, props: d.props, bounds: d.bounds };
  for (const [k, v] of Object.entries(mod)) if (k !== 'default' && typeof v !== 'function') o[k] = v;
  if (f === 'vault') Object.assign(o, { GAPS: climb.GAPS, JARS: climb.JARS, SPAN: climb.SPAN, STOPS: climb.STOPS });
  if (f === 'forest') { o.road = []; o.brook = []; for (let z = -120; z <= 120; z += 2) { o.road.push([mod.roadX(z), z]); o.brook.push([mod.brookX(z), z]); } }
  if (f === 'works') { o.stream = []; for (let x = -70; x <= 70; x += 2) o.stream.push([x, mod.streamZ(x)]); }
  if (d.terrain) {
    const [x0, , z0, x1, , z1] = d.bounds, pad = 30, n = 128, H = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) H.push(+d.terrain(x0 - pad + ((x1 - x0 + 2 * pad) * i) / n, z0 - pad + ((z1 - z0 + 2 * pad) * j) / n).toFixed(2));
    o.H = { b: [x0 - pad, z0 - pad, x1 + pad, z1 + pad], n, h: H };
  }
  writeFileSync(`${out}/${f}.json`, JSON.stringify(o));
}
