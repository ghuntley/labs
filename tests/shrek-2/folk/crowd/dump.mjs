// Unpacks built folk packs into raw arrays the crowd builder reads.
// node dump.mjs <outdir> <dir>:<pack> ...
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { readPack } from '../../../../games/shrek-2/folk/runtime/pack.js';

const [out, ...list] = process.argv.slice(2);
const GAME = resolve(import.meta.dirname, '../../../../games/shrek-2');
mkdirSync(out, { recursive: true });
const KEEP = ['jawOpen', 'smileL', 'smileR', 'browUpL', 'browUpR', 'eyeWide', 'cheekL', 'cheekR', 'wide', 'browDnL', 'browDnR', 'frownL', 'frownR', 'lipUpL', 'lipUpR', 'lipDown'];
for (const e of list) {
  const [dir, name] = e.includes(':') ? e.split(':') : [join(GAME, 'assets/folk'), e];
  const b = readFileSync(join(dir, name + '.glb')), P = await readPack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const chunks = []; let off = 0;
  const put = (a, t) => { const buf = Buffer.from(a.buffer, a.byteOffset, a.byteLength); const r = { o: off, n: a.length, t }; chunks.push(buf); off += buf.length; const pad = (4 - off % 4) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } return r; };
  const { parts, ...ex } = P, man = { ...ex, dir, name, parts: {} };
  for (const p of Object.values(parts)) {
    const m = { n: p.n, kind: p.kind, bones: p.bones, eyes: p.ex.eyes, group: p.ex.group, double: p.ex.double,
      pos: put(p.pos, 'f4'), nrm: put(p.nrm, 'f4'), uv: put(Float32Array.from(p.uv, v => v / 65535), 'f4'), j: put(Uint8Array.from(p.joints), 'u1'), w: put(Uint8Array.from(p.weights), 'u1'),
      s: put(Uint8Array.from(p.surf), 'u1'), dye: p.dye ? put(Uint8Array.from(p.dye), 'u1') : null, idx: put(Uint32Array.from(p.index), 'u4'), morphs: {} };
    for (const k of KEEP) { const M = p.morphs?.[k]; if (M) m.morphs[k] = { i: put(M.idx, 'u4'), d: put(M.d, 'f4') }; }
    man.parts[p.name] = m;
  }
  writeFileSync(join(out, name + '.bin'), Buffer.concat(chunks)); writeFileSync(join(out, name + '.json'), JSON.stringify(man));
}
