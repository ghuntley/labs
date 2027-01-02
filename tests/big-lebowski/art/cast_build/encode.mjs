// Batch meshoptimizer encoding. Input: JSON manifest of [file, count, stride, mode]; writes <file>.z
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const req = createRequire((process.env.CAST_NODE || '/tmp/pw') + '/');
const { MeshoptEncoder: E } = await import(req.resolve('meshoptimizer'));
await E.ready;
const dir = process.argv[2];
for (const [f, count, stride, mode] of JSON.parse(readFileSync(dir + '/m.json', 'utf8'))) {
  const b = new Uint8Array(readFileSync(`${dir}/${f}`));
  writeFileSync(`${dir}/${f}.z`, E.encodeGltfBuffer(b, count, stride, mode, 0));
}
