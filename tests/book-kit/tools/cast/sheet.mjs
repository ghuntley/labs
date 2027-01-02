#!/usr/bin/env node
// Contact sheet of a built cast: a face and a body for every figure.
//   node tools/cast/sheet.mjs <cast dir> <out.jpg> [--only a,b] [--views face,body] [--light neutral] [--cols 8] [--size 320]
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), args = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) o[args[i].slice(2)] = args[++i]; else pos.push(args[i]);
const [dir, out] = pos;
if (!out) { console.error('usage: sheet.mjs <cast dir> <out.jpg> [--only a,b] [--views face,body] [--light neutral]'); process.exit(1); }
const b = zlib.inflateSync(fs.readFileSync(path.join(dir, 'cast.bin')));
const figs = JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4)).toString()).meta.figures;
const only = o.only?.split(','), ids = Object.keys(figs).filter(id => !only || only.includes(id) || only.includes(figs[id].person));
const views = (o.views || 'face,body').split(','), size = +(o.size || 320), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cast-sheet-'));
const shots = [], tiles = [];
ids.forEach((id, i) => views.forEach((v, j) => {
  const n = `${i}_${j}`; shots.push(`${n}@id=${id};view=${v};light=${o.light || 'neutral'}`);
  tiles.push(`${tmp}/${n}.jpg=${j ? '' : `${id} ${Math.round(figs[id].age)}y ${figs[id].tier}`}`);
}));
const run = (c, a) => { const r = spawnSync(c, a, { stdio: 'inherit' }); if (r.status) process.exit(r.status); };
run(process.execPath, [path.join(here, 'shoot.mjs'), tmp, '--mount', `/sheet/=${path.resolve(dir)}`, '--query', 'manifest=/sheet/cast.bin&lazy', '--size', `${size}x${Math.round(size * 1.25)}`, '--tier', o.tier || 'medium', ...shots]);
const py = process.env.PYTHON || [path.join(process.env.KIT_HOME || '/tmp/kit', 'venv/bin/python')].find(fs.existsSync) || 'python3';
run(py, [path.join(here, 'montage.py'), out, String(o.cols || Math.min(tiles.length, 8)), ...tiles]);
fs.rmSync(tmp, { recursive: true }); console.log(out);
