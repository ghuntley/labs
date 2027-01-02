#!/usr/bin/env node
// Renders each prop alone into <outdir>/<id>.jpg. `python -m build.sheet` tiles them into a labelled contact sheet.
//   node tools/build/sheet.mjs <outdir> [ids|all|#query] [--size 320x320] [--tier medium] [--yaw 0.55]
import fs from 'node:fs';
import { open } from '../shoot.mjs';
const a = process.argv.slice(2), opt = (k, d) => (a.includes('--' + k) ? a[a.indexOf('--' + k) + 1] : d);
const [out, what = 'all'] = a;
const q = what.startsWith('#') || what.includes('*') ? `props=all&q=${encodeURIComponent(what)}` : `props=${what}`;
const s = await open({ scene: './build.js', tier: opt('tier', 'medium'), size: opt('size', '320x320'), query: `${q}&each&yaw=${opt('yaw', 0.55)}&lod=${opt('lod', 0)}` });
const ids = await s.eval(() => window.BUILD_IDS);
fs.mkdirSync(out, { recursive: true });
for (const id of ids) await s.shot(id, `${out}/${id}.jpg`, { steps: 1, settle: 6 });
fs.writeFileSync(`${out}/ids.json`, JSON.stringify(ids));
await s.close();
console.log(`${ids.length} props in ${out}`);
