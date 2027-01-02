// Simplifies meshes for lib.py with meshoptimizer, keeping seams. Install once: npm i --prefix /tmp/pw meshoptimizer
// Reads jobs from stdin as [u32 header length, json, positions, attributes, locks, indices]; answers [u32 count, indices].
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
let mod;
for (const base of [process.cwd() + '/', '/tmp/pw/']) { try { mod = await import(pathToFileURL(createRequire(base + 'x.js').resolve('meshoptimizer')).href); break; } catch {} }
if (!mod) { console.error('npm i --prefix /tmp/pw meshoptimizer'); process.exit(1); }
const S = mod.MeshoptSimplifier; await S.ready;
let buf = Buffer.alloc(0);
process.stdin.on('data', d => {
  buf = Buffer.concat([buf, d]);
  while (buf.length >= 4) {
    const hl = buf.readUInt32LE(0); if (buf.length < 4 + hl) return;
    const h = JSON.parse(buf.subarray(4, 4 + hl).toString());
    const sizes = [h.nv * 12, h.nv * h.na * 4, h.nv, h.ni * 4], total = sizes.reduce((a, b) => a + b, 0);
    if (buf.length < 4 + hl + total) return;
    let o = 4 + hl; const take = n => { const s = new Uint8Array(n); s.set(buf.subarray(o, o + n)); o += n; return s.buffer; };
    const P = new Float32Array(take(sizes[0])), A = new Float32Array(take(sizes[1])), L = new Uint8Array(take(sizes[2])), I = new Uint32Array(take(sizes[3]));
    buf = buf.subarray(o);
    const [out] = h.sloppy ? S.simplifySloppy(I, P, 3, null, h.target, h.err) : S.simplifyWithAttributes(I, P, 3, A, h.na, h.w, L, h.target, h.err, h.flags || []);
    const head = Buffer.alloc(4); head.writeUInt32LE(out.length);
    process.stdout.write(head); process.stdout.write(Buffer.from(out.buffer, out.byteOffset, out.byteLength));
  }
});
