// Mesh simplification service for the crowd builder. Reads jobs from stdin, one JSON line each.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { createInterface } from 'node:readline';
const req = createRequire(import.meta.url);
let mo;
for (const p of [process.env.MESHOPT, 'meshoptimizer', '/tmp/pw/node_modules/meshoptimizer'].filter(Boolean)) { try { mo = await import(pathToFileURL(req.resolve(p)).href); break; } catch {} }
if (!mo) { console.error('npm i --prefix /tmp/pw meshoptimizer'); process.exit(1); }
const S = mo.MeshoptSimplifier; await S.ready;
const rl = createInterface({ input: process.stdin });
for await (const line of rl) {
  const J = JSON.parse(line), b = readFileSync(J.file); let o = 0;
  const take = (T, n) => { const a = new T(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + n * 4)); o += n * 4; return a; };
  const out = [], counts = [];
  for (const j of J.jobs) {
    const V = take(Float32Array, j.nv * 3), I = take(Uint32Array, j.ni), A = j.na ? take(Float32Array, j.nv * j.na) : null;
    let L = null; if (j.lock) { L = new Uint8Array(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + j.nv)); o += Math.ceil(j.nv / 4) * 4; }
    const target = Math.max(3, Math.floor(j.target) * 3);
    let r;
    if (j.sloppy) r = S.simplifySloppy(I, V, 3, L, target, j.err ?? 1)[0];
    else if (A || L) r = S.simplifyWithAttributes(I, V, 3, A || new Float32Array(j.nv), j.na || 1, j.w || [0], L, target, j.err ?? 1, j.flags || [])[0];
    else r = S.simplify(I, V, 3, target, j.err ?? 1, j.flags || [])[0];
    if (j.fallback && r.length > target * j.fallback) r = S.simplify(I, V, 3, target, 1, ['Permissive', 'Prune'])[0];
    r = Uint32Array.from(r); out.push(Buffer.from(r.buffer)); counts.push(r.length);
  }
  writeFileSync(J.out, Buffer.concat(out));
  process.stdout.write(JSON.stringify(counts) + '\n');
}
