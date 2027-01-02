// Loads content-stamped assets: .slk packs (gzip JSON header + typed arrays), textures and data.
const REV = 'b104d055';
const VREV = '0f0fd0e7';
export const url = p => `${p}?v=${p.startsWith('voice/') ? VREV : REV}`;
const T = { f32: Float32Array, i16: Int16Array, u16: Uint16Array, u8: Uint8Array, i8: Int8Array, u32: Uint32Array };

export async function inflate(buf, fmt = 'gzip') {
  const s = new Blob([buf]).stream().pipeThrough(new DecompressionStream(fmt));
  return new Response(s).arrayBuffer();
}
export async function parsePack(buf) {
  const u = new Uint8Array(buf);
  if (u[0] === 0x1f && u[1] === 0x8b) buf = await inflate(buf);
  const dv = new DataView(buf);
  if (dv.getUint32(0, false) !== 0x534c4b31) throw new Error('Bad asset pack');
  const n = dv.getUint32(4, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n)));
  const v = {};
  for (const [k, [t, off, len]] of Object.entries(meta.views)) v[k] = new T[t](buf, 8 + n + off, len);
  return { ...meta, v };
}
const cache = new Map();
const once = (k, f) => { if (!cache.has(k)) cache.set(k, f().catch(e => { cache.delete(k); throw e; })); return cache.get(k); };
export const fetchOk = async p => { const r = await fetch(url(p)); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r; };
export const pack = name => once(name, async () => parsePack(await (await fetchOk(`assets/${name}.slk`)).arrayBuffer()));
export const json = p => once(p, async () => (await fetchOk(p)).json());
export const image = p => once(p, async () => {
  const b = await (await fetchOk(`assets/${p}.webp`)).blob();
  if (typeof createImageBitmap === 'function') { try { return await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch { /* fall through */ } }
  const img = new Image(); img.src = URL.createObjectURL(b); await img.decode(); return img;
});
