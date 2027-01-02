// Describes every set as data, so that sets can be rebuilt or their light baked elsewhere.
// node tests/three-body-problem/export-sets.mjs OUTDIR [set ...]
// Metres, +y up. Angles turn about +y from +z.
import { mkdirSync, writeFileSync } from 'node:fs';
import { headlessView } from './headless.mjs';

const plain = (k, v) => (typeof v === 'function' ? undefined : typeof v === 'number' ? Math.round(v * 1000) / 1000 : v?.isColor ? '#' + v.getHexString() : v?.isObject3D || v?.isMaterial ? undefined : v);
const hex = c => (typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c);

export async function exporter() {
  const { view } = await headlessView('high');
  const { buildSet } = await import('../../games/three-body-problem/js/world/sets.js');
  const { SCENES } = await import('../../games/three-body-problem/js/campaign.js');
  const { BOUNDS } = await import('../../games/three-body-problem/js/gfx/modelindex.js');
  const sets = {}; for (const s of SCENES) (sets[s.set] ||= []).push(s);
  const one = id => {
    const S = buildSet(sets[id][0], view.R), L = S.L; S.raiseWalls();
    const box = b => ({ mat: b.mat, color: b.col, c: b.c, half: b.h, axes: b.ax });
    return JSON.parse(JSON.stringify({
      id, scenes: sets[id].map(s => s.key), inside: S.inside, mood: { name: S.mood, ...S.M }, dressing: S.dressing, water: S.water,
      walkable: L.zones.map(z => ({ ...z, terrain: !!z.fn })),
      collision: L.solids.map(s => ({ x: s.x, z: s.z, w: s.hw * 2, d: s.hd * 2, h: s.h, a: Math.atan2(s.s, s.c) })),
      marks: L.spots, cast: L.cast, paths: L.paths, cameras: L.cams, extras: L.extras,
      rooms: S.rooms.map(({ r, walls, wc, fc, cc, trim, ...o }) => ({ ...r, ...o, wc: hex(wc), fc: hex(fc), cc: hex(cc), trim: hex(trim) })),
      openings: S.windows.map(w => ({ ...w, c: hex(w.c) })),
      lights: S.k.lights.map(({ c, ...l }) => ({ ...l, c: '#' + c.getHexString() })), lamps: S.lampsAt.map(l => ({ ...l, c: hex(l.c) })),
      props: S.props.map(p => ({ name: p.name, x: p.x, y: p.y, z: p.z, a: p.ry, rx: p.rx, rz: p.rz, s: p.s, c: hex(p.c), layer: p.layer || undefined, bounds: BOUNDS[p.name] })),
      boxes: S.k.boxes.map(box), floors: S.k.slabs.filter(b => b.slab).map(box), layers: Object.keys(S.layers),
    }, plain));
  };
  return { ids: Object.keys(sets), one };
}

if (process.argv[1]?.endsWith('export-sets.mjs')) {
  const [out = '/tmp/sets', ...ids] = process.argv.slice(2), X = await exporter(); mkdirSync(out, { recursive: true });
  for (const id of ids.length ? ids : X.ids) writeFileSync(`${out}/${id}.json`, JSON.stringify(X.one(id)));
  console.log(`wrote ${(ids.length || X.ids.length)} sets to ${out}`);
}
