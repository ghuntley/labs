// Loader for .ffk containers (gzip-wrapped JSON header + typed arrays).
const T = { f32: Float32Array, i16: Int16Array, u16: Uint16Array, u8: Uint8Array, i8: Int8Array, u32: Uint32Array };

export async function gunzip(buf) {
  const u = new Uint8Array(buf);
  if (u[0] !== 0x1f || u[1] !== 0x8b) return buf;
  const s = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(s).arrayBuffer();
}

export async function parsePack(buf) {
  buf = await gunzip(buf);
  const dv = new DataView(buf);
  if (dv.getUint32(0, false) !== 0x46464b31) throw new Error('Not a Freeflow asset pack');
  const n = dv.getUint32(4, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n)));
  const base = 8 + n, v = {};
  for (const [k, [t, off, len]] of Object.entries(meta.views)) v[k] = new T[t](buf, base + off, len);
  const pack = { ...meta, v, f(k) { const a = v[k], s = meta.scale?.[k]; if (!a) throw new Error(`Missing ${k}`); if (!s) return a; const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] * s; return o; } };
  return pack;
}

export async function fetchBuf(url) { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.arrayBuffer(); }
export const loadFfk = async url => parsePack(await fetchBuf(url));
export async function loadImage(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const b = await r.blob();
  if (typeof createImageBitmap === 'function') { try { return await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch { /* older Safari */ } }
  const img = new Image(); img.src = URL.createObjectURL(b); await img.decode(); return img;
}
