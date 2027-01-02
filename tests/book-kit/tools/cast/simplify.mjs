// Vertex-preserving mesh simplification through meshoptimizer (tools/setup.sh installs it).
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const req = createRequire((process.env.KIT_NODE || (process.env.KIT_HOME || '/tmp/kit') + '/node_modules') + '/');
const { MeshoptSimplifier: S } = await import(req.resolve('meshoptimizer'));
await S.ready;
const [inp, out, nv, ni, na, target, err, flags, weights] = process.argv.slice(2);
const buf = readFileSync(inp); let o = 0;
const take = (T, n) => { const a = new T(buf.buffer.slice(buf.byteOffset + o, buf.byteOffset + o + n * T.BYTES_PER_ELEMENT)); o += n * T.BYTES_PER_ELEMENT; return a; };
const V = take(Float32Array, nv * 3), I = take(Uint32Array, +ni), A = take(Float32Array, nv * na), L = take(Uint8Array, +nv);
const fl = flags === '-' ? [] : flags.split(',');
let r;
if (fl.includes('sloppy')) r = S.simplifySloppy(I, V, 3, null, target * 3, +err);
else r = S.simplifyWithAttributes(I, V, 3, A, +na, weights.split(',').map(Number), L, target * 3, +err, fl);
writeFileSync(out, Buffer.from(r[0].buffer, r[0].byteOffset, r[0].byteLength));
