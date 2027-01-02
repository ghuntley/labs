// Asset loading. REV is stamped by tests/azad/stamp.mjs.
import * as THREE from './three.js';

const REV = '562a2c03';
export const url = f => new URL(`../../assets/${f}?v=${REV}`, import.meta.url).href;
const TYPES = { f32: Float32Array, i16: Int16Array, u16: Uint16Array, u8: Uint8Array, i8: Int8Array, u32: Uint32Array };
const cache = new Map();
export let aniso = 4;
export const setAniso = a => { aniso = a; };

export function decode(buf) {
  const len = new DataView(buf).getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, len)));
  const base = 8 + len, out = { ...head, v: {} };
  for (const k in head.views) { const [t, o, n] = head.views[k]; out.v[k] = new TYPES[t](buf, base + o, n); }
  return out;
}
const once = (k, f) => { if (!cache.has(k)) cache.set(k, f().catch(e => { cache.delete(k); throw e; })); return cache.get(k); };

export const pack = f => once(f, async () => {
  const r = await fetch(url(f)); if (!r.ok) throw new Error(`${f}: ${r.status}`);
  let buf = await r.arrayBuffer();
  const b = new Uint8Array(buf, 0, 2);
  if (b[0] === 0x1f && b[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return decode(buf);
});

const loader = new THREE.TextureLoader();
/** o: { srgb=true, repeat=true, flip=true } */
export const tex = (f, o = {}) => once(f + JSON.stringify(o), () => new Promise((res, rej) => loader.load(url(f), t => {
  if (o.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
  if (o.repeat !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (o.flip === false) { t.flipY = false; }
  t.anisotropy = aniso; t.needsUpdate = true; res(t);
}, undefined, () => rej(new Error(`${f} failed to load`)))));

export const bytes = f => once(f, async () => { const r = await fetch(url(f)); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.arrayBuffer(); });
