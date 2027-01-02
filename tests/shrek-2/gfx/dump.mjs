// Writes lib.json: what the Blender helpers need to know about each library material.
//   node tests/shrek-2/gfx/dump.mjs
import { writeFileSync } from 'node:fs';
import { LIBRARY } from '../../../games/shrek-2/gfx/library.js';
import { TEX } from '../../../games/shrek-2/gfx/texdata.js';
const enc = v => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0');
const rows = Object.entries(LIBRARY).map(([id, L]) => `  "${id}": ${JSON.stringify({ tex: L.tex, size: L.size, color: L.color || '#' + TEX[L.tex].avg.map(enc).join(''), rough: L.rough, metal: L.metal || 0, kind: L.kind })}`);
writeFileSync(new URL('./lib.json', import.meta.url), '{\n' + rows.join(',\n') + '\n}\n');
