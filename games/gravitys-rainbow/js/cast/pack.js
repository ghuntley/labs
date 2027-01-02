// Reader for the packed container written by tests/gravitys-rainbow/art/cast/lib/geo.py.
import { MeshoptDecoder } from '../vendor/addons/libs/meshopt_decoder.module.js';

const TYPES = { f32: Float32Array, i16: Int16Array, u16: Uint16Array, u8: Uint8Array, i8: Int8Array, u32: Uint32Array, i32: Int32Array };

async function inflate(buf) {
  const s = new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Response(s).arrayBuffer();
}

export async function unpack(buf) {
  const raw = await inflate(buf), dv = new DataView(raw), n = dv.getUint32(4, true);
  await MeshoptDecoder.ready;
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 8, n))), base = 8 + n;
  const view = r => {
    const T = TYPES[r[0]], len = r[2], k = r[3];
    if (!k) return new T(raw, base + r[1], len);
    const isz = T.BYTES_PER_ELEMENT;
    if (k < 0) {
      const out = new T(len), c = -k;
      MeshoptDecoder.decodeGltfBuffer(new Uint8Array(out.buffer), len / c, c * isz, new Uint8Array(raw, base + r[1], Math.abs(r[4])), r[4] < 0 ? 'TRIANGLES' : 'ATTRIBUTES');
      return out;
    }
    const rows = len / k, src = new Uint8Array(raw, base + r[1], len * isz), out = new T(len);
    const mask = isz === 4 ? 0xffffffff : (1 << (isz * 8)) - 1;
    for (let c = 0; c < k; c++) {
      let acc = 0;
      for (let i = 0; i < rows; i++) {
        let z = 0;
        for (let b = 0; b < isz; b++) z |= src[(b * k + c) * rows + i] << (b * 8);
        acc = (acc + ((z >>> 1) ^ -(z & 1))) & mask;
        out[i * k + c] = acc;
      }
    }
    return out;
  };
  return { meta, view, f32: (r, s = 1) => { const a = view(r), o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] * s; return o; } };
}
