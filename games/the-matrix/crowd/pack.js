// Reader for the containers written by tests/the-matrix/crowd/pack.mjs.
import { MeshoptDecoder } from '../vendor/addons/libs/meshopt_decoder.module.js';

async function inflate(u8) {
  const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

export async function unpack(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, false) !== 0x4d584331) throw new Error('crowd: bad container');
  const n = dv.getUint32(4, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), base = 8 + n;
  await MeshoptDecoder.ready;
  const data = {};
  for (const [k, [off, len, count, stride, mode]] of Object.entries(meta.b)) {
    const src = new Uint8Array(buf, base + off, len);
    if (mode === 'Z') data[k] = await inflate(src);
    else if (mode === 'R') data[k] = src.slice();
    else { const out = new Uint8Array(count * stride); MeshoptDecoder.decodeGltfBuffer(out, count, stride, src, mode); data[k] = out; }
  }
  return { meta, data };
}
