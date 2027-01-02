// Sample a set's terrain so Blender builds can sit on it. node heights.mjs <set id> [x0 z0 x1 z1 step]
import { writeFileSync, mkdirSync } from 'node:fs';
import { SETS } from '../../../games/shrek/engine/registry.js';
import { terrainOf } from '../../../games/shrek/engine/terrain.js';
const [id, ...a] = process.argv.slice(2), T = terrainOf(SETS[id].terrain) || { x0: -1, z0: -1, w: 2, d: 2, height: () => SETS[id].floor || 0 };
const [x0, z0, x1, z1, st] = a.length ? a.map(Number) : [T.x0, T.z0, T.x0 + T.w, T.z0 + T.d, 1];
const nx = Math.round((x1 - x0) / st) + 1, nz = Math.round((z1 - z0) / st) + 1, h = [];
for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h.push(+T.height(x0 + i * st, z0 + j * st).toFixed(3));
mkdirSync('/tmp/heights', { recursive: true });
writeFileSync(`/tmp/heights/${id}.json`, JSON.stringify({ x0, z0, st, nx, nz, h, marks: SETS[id].marks, layout: SETS[id].layout || {} }));
