#!/usr/bin/env node
// Bakes a nature sky for offline lighting, with the same model the runtime uses.
//   node tools/nature/sky.mjs --preset earth --time 17.5 --out /tmp/sky [--width 256] [--with-sun] [--hdr]
//   node tools/nature/sky.mjs --desc sky.json --out /tmp/sky
//   node tools/nature/sky.mjs --sun 200,9 --out /tmp/sky          azimuth and elevation in degrees
// Writes sky.json (sun, ambient, fog, exposure), sky.bin (RGBE equirect pack) and optionally sky.hdr.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { SkyModel, SKIES } from '../../runtime/nature/skymodel.js';
import { encodeRGBE } from '../../runtime/nature/util.js';
import { writePack } from './pack.mjs';

export function bakeSky(desc, { width = 256, sun = false } = {}) {
  const m = new SkyModel(desc, { skyLut: [96, 64], skySteps: 24, envW: width });
  const img = m.environment({ width, sun }), rgbe = encodeRGBE(img.data), s = m.state;
  const json = { ...s, sh: Array.from(s.sh), env: { file: 'sky.bin', width: img.width, height: img.height, sun } };
  const pack = writePack({ kind: 'sky', v: 1, width: img.width, height: img.height, enc: 'rgbe', sunDir: s.sunDir, sunColor: s.sunColor, sunIntensity: s.sunIntensity }, { rgbe: [rgbe, 4] });
  const hdr = () => Buffer.concat([Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${img.height} +X ${img.width}\n`), Buffer.from(rgbe)]);
  return { json, pack, hdr, img };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opt = k => { const i = args.indexOf('--' + k); return i < 0 ? undefined : args[i + 1]; }, has = k => args.includes('--' + k);
  const out = opt('out');
  if (!out) { console.error(`usage: sky.mjs --out dir [--preset name] [--time hours] [--sun az,el] [--desc file.json] [--width 256] [--with-sun] [--hdr]\npresets: ${Object.keys(SKIES).join(' ')}`); process.exit(1); }
  const desc = opt('desc') ? JSON.parse(fs.readFileSync(opt('desc'), 'utf8')) : {};
  if (opt('preset')) { if (!SKIES[opt('preset')]) { console.error(`unknown preset ${opt('preset')}`); process.exit(1); } desc.preset = opt('preset'); }
  if (opt('time')) desc.time = +opt('time');
  if (opt('sun')) { const [azimuthDeg, elevationDeg] = opt('sun').split(',').map(Number); desc.sun = { azimuthDeg, elevationDeg }; }
  const r = bakeSky(desc, { width: +(opt('width') || 256), sun: has('with-sun') });
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'sky.json'), JSON.stringify(r.json, null, 1));
  fs.writeFileSync(path.join(out, 'sky.bin'), r.pack);
  if (has('hdr')) fs.writeFileSync(path.join(out, 'sky.hdr'), r.hdr());
  console.log(`${r.json.preset}: sun ${r.json.sunIntensity.toFixed(2)}, exposure ${r.json.exposure.toFixed(2)} -> ${out}`);
}
