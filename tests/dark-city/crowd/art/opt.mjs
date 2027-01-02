// Mesh simplification through meshoptimizer, for geo.py.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const req = createRequire((process.env.DC_NODE || '/tmp/crowd-node') + '/');
const { MeshoptSimplifier: S } = await import(req.resolve('meshoptimizer'));
await S.ready;
const [mode, inp, out, nv, ni, na, target, err, flags, weights] = process.argv.slice(2);
const buf = readFileSync(inp); let o = 0;
const take = (T, n) => { const a = new T(buf.buffer.slice(buf.byteOffset + o, buf.byteOffset + o + n * T.BYTES_PER_ELEMENT)); o += n * T.BYTES_PER_ELEMENT; return a; };
const V = take(Float32Array, nv * 3), I = take(Uint32Array, +ni), A = take(Float32Array, nv * na), L = take(Uint8Array, +nv);
const fl = flags === '-' ? [] : flags.split(',');
let r;
if (mode === 'l') r = S.simplifySloppy(I, V, 3, null, target * 3, +err)[0];
else r = S.simplifyWithAttributes(I, V, 3, A, +na, weights.split(',').map(Number), L, target * 3, +err, fl)[0];
writeFileSync(out, Buffer.from(r.buffer, r.byteOffset, r.byteLength));
