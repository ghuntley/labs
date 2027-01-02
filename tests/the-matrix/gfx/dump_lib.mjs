// Writes tests/the-matrix/gfx/matlib.json for the Blender pipeline. node tests/the-matrix/gfx/dump_lib.mjs
import { writeFileSync } from 'node:fs';
import { MATLIB, ALIASES } from '../../../games/the-matrix/gfx/matlib.js';
import { TEX } from '../../../games/the-matrix/gfx/texmanifest.js';
export function libTable() {
  const materials = {};
  for (const [id, d] of Object.entries(MATLIB)) {
    const t = TEX[d.tex] || { size: 1, avg: [1, 1, 1], rough: 0.5, metal: 0, maps: '' };
    materials[id] = { tex: d.tex, maps: t.maps, size: t.size, avg: t.avg, nk: t.nk ?? 1, rough: d.rough ?? t.rough, metal: d.metal ?? t.metal, color: d.color ?? null, kind: d.kind || 'std', surf: d.surf, double: !!d.double, cutout: !!d.cutout, emitK: d.emitK ?? 0 };
  }
  return { materials, aliases: ALIASES };
}
if (process.argv[1] === import.meta.filename) writeFileSync(new URL('./matlib.json', import.meta.url), JSON.stringify(libTable(), null, 0).replace(/\},"/g, '},\n"') + '\n');
