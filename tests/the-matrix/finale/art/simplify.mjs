// Reduce triangle counts of scanned props, keeping their texture seams. Used by scans_prep.py.
//   node simplify.mjs job.json
// job: [{ in, out, verts, tris, target }] where `in` holds float32 [x y z nx ny nz u v] per vertex, then uint32 indices.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

let S;
for (const p of [process.env.MESHOPT, 'meshoptimizer', '/tmp/gt/node_modules/meshoptimizer/index.js'].filter(Boolean)) {
  try { S = (await import(p.startsWith('/') ? pathToFileURL(p).href : p)).MeshoptSimplifier; break; } catch {}
}
if (!S) { console.error('meshoptimizer missing: npm i --prefix /tmp/gt meshoptimizer'); process.exit(1); }
await S.ready;

for (const j of JSON.parse(readFileSync(process.argv[2], 'utf8'))) {
  const b = readFileSync(j.in), ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  const V = new Float32Array(ab, 0, j.verts * 8), I = new Uint32Array(ab, j.verts * 32, j.tris * 3);
  const P = new Float32Array(j.verts * 3), A = new Float32Array(j.verts * 5);
  for (let i = 0; i < j.verts; i++) { P.set(V.subarray(i * 8, i * 8 + 3), i * 3); A.set(V.subarray(i * 8 + 3, i * 8 + 8), i * 5); }
  const want = j.target * 3, W = [0.4, 0.4, 0.4, 1, 1];
  let [out] = S.simplifyWithAttributes(I, P, 3, A, 5, W, null, want, 0.05, ['Prune']);
  if (out.length > want * 1.3) [out] = S.simplifyWithAttributes(I, P, 3, A, 5, W, null, want, 0.2, ['Prune', 'Permissive']);
  if (out.length > want * 1.6) [out] = S.simplifySloppy(I, P, 3, null, want, 0.5);
  if (out.length < 12) out = I;
  writeFileSync(j.out, Buffer.from(out.buffer, out.byteOffset, out.byteLength));
}
