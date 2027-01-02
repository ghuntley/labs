// Loads and shares the kit geometry and the atlases. Reference counted per set, released by trim().
import * as THREE from '../vendor/three.module.min.js';
import { PAGES } from './catalog.js';

const DIR = 'assets/dress/';

function canvas2d(w, h) {
  let c = null, x = null;
  if (globalThis.document) { c = document.createElement('canvas'); c.width = w; c.height = h; x = c.getContext('2d', { willReadFrequently: true }); }
  else if (typeof OffscreenCanvas !== 'undefined') { try { c = new OffscreenCanvas(w, h); x = c.getContext('2d', { willReadFrequently: true }); } catch { x = null; } }
  return x ? { c, x } : null;
}

// Smaller copy of an image. Canvases lose colour under clear pixels, so alpha maps are resized
// by the decoder where possible and otherwise keep a floor under their alpha.
async function shrink(img, k, alpha) {
  const w = Math.max(4, Math.round(img.width * k)), h = Math.max(4, Math.round(img.height * k));
  if (alpha && typeof createImageBitmap === 'function') {
    try {
      const b = await createImageBitmap(img, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      if (b.width === w && b.height === h) return b;
      b.close?.();
    } catch { /* fall through */ }
  }
  const s = canvas2d(w, h); if (!s) return null;
  s.x.imageSmoothingEnabled = true; s.x.imageSmoothingQuality = 'high'; s.x.drawImage(img, 0, 0, w, h);
  const d = s.x.getImageData(0, 0, w, h).data; s.c.width = s.c.height = 1;
  const out = new Uint8Array(d.buffer, d.byteOffset, d.length);
  if (alpha) for (let i = 0; i < out.length; i += 4) if (out[i + 3] < 8) { out[i] = out[i + 1] = out[i + 2] = 128; }
  return { data: out, width: w, height: h };
}

function readAttr(a, n, Type, scale = 1) {
  const out = new Type(a.count * n), get = ['getX', 'getY', 'getZ', 'getW'];
  if (!a.isInterleavedBufferAttribute && a.itemSize === n && a.array instanceof Type && scale === 1) { out.set(a.array); return out; }
  for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) out[i * n + c] = a[get[c]](i) * scale;
  return out;
}

// glTF scene -> { name: {pos, nor, uv, col, srf, idx} }
export function unpackKit(gltf) {
  const kit = {};
  const nodes = gltf.parser?.json?.nodes || [];
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    const g = o.geometry, A = g.attributes, S = A._surf || A._SURF;
    if (!S) return;
    const assoc = gltf.parser?.associations?.get(o);
    const name = (assoc && nodes[assoc.nodes]?.name) || o.name;
    const n = A.position.count;
    kit[name] = {
      name, n,
      pos: readAttr(A.position, 3, Float32Array),
      nor: readAttr(A.normal, 3, Int8Array, 127),
      uv: readAttr(A.uv, 2, Float32Array),
      col: readAttr(A.color, 4, Uint8Array, 255.49),
      srf: readAttr(S, 4, Uint8Array),
      idx: g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i),
    };
  });
  return kit;
}

export function createResources(R) {
  const assets = R.assets;
  const held = new Map(); // key -> {p, v, users, used, free}
  let epoch = 0;

  const aniso = () => Math.max(1, Math.min(R.q?.aniso ?? 4, R.renderer?.capabilities?.getMaxAnisotropy?.() ?? 4));

  async function loadTex(path, srgb, k, alpha) {
    const t = await assets.texture(DIR + path, { srgb, flipY: false, aniso: aniso() });
    assets.release?.(`t:${DIR}${path}:`);
    let out = t;
    const img = t.image;
    let scale = k;
    if (R.software && img?.width) { const m = Math.max(img.width, img.height) * k; scale = Math.pow(2, Math.round(Math.log2(m))) / Math.max(img.width, img.height); if (scale > 1) scale = 1; }
    if (scale < 0.99 && img?.width && !img.data) {
      let s = null; try { s = await shrink(img, scale, alpha); } catch { s = null; }
      if (s) {
        out = s.data ? new THREE.DataTexture(s.data, s.width, s.height) : new THREE.Texture(s);
        out.colorSpace = t.colorSpace; out.generateMipmaps = true; out.minFilter = THREE.LinearMipmapLinearFilter; out.magFilter = THREE.LinearFilter;
        t.dispose();
      }
    }
    out.flipY = false; out.wrapS = out.wrapT = THREE.ClampToEdgeWrapping; out.anisotropy = aniso();
    out.premultiplyAlpha = false; out.needsUpdate = true; out.name = 'dress:' + path; out.userData.keepGpu = true;
    return out;
  }
  const freeTex = t => { t.dispose(); t.image?.close?.(); };

  function get(key, make, free) {
    let e = held.get(key);
    if (!e) {
      e = { key, users: 0, used: epoch, v: null, free };
      e.p = make().then(v => (e.v = v), err => { if (held.get(key) === e) held.delete(key); throw err; });
      held.set(key, e);
    }
    e.used = epoch;
    return e;
  }
  const kitEntry = () => get('kit', async () => {
    const g = await assets.gltf(DIR + 'kit.glb');
    const kit = unpackKit(g);
    assets.release?.(`g:${DIR}kit.glb`);
    return kit;
  }, () => {});
  const kitTex = L => get(`kittex@${L.tex}/${L.dataTex}`, async () => {
    const [c, n, o] = await Promise.all([loadTex('kit_c.webp', true, L.tex), loadTex('kit_n.webp', false, L.dataTex), loadTex('kit_o.webp', false, L.dataTex)]);
    return { c, n, o };
  }, v => { freeTex(v.c); freeTex(v.n); freeTex(v.o); });
  const pageEntry = (i, L) => get(`page${i}@${L.tex}/${L.dataTex}`, async () => {
    const name = PAGES[i][0];
    const [c, n] = await Promise.all([loadTex(`decals/${name}_c.webp`, true, L.tex, true), loadTex(`decals/${name}_n.webp`, false, L.dataTex)]);
    return { c, n, name };
  }, v => { freeTex(v.c); freeTex(v.n); });

  // A lease holds what one set uses.
  function lease(L) {
    const mine = new Set(); let done = false;
    const take = e => { if (!done && !mine.has(e)) { mine.add(e); e.users++; } return e.p; };
    return {
      kit: () => take(kitEntry()),
      kitTex: () => take(kitTex(L)),
      page: i => take(pageEntry(i, L)),
      release() { if (done) return; done = true; for (const e of mine) { e.users--; e.used = epoch; } mine.clear(); },
    };
  }
  function drop(e) { held.delete(e.key); e.p.then(v => e.free(v), () => {}); }

  return {
    lease,
    // Between chapters. Unused resources survive `keep` chapters.
    trim(keep = 1) {
      epoch++; let n = 0;
      for (const e of [...held.values()]) if (e.users <= 0 && epoch - e.used > keep) { drop(e); n++; }
      return n;
    },
    dispose() { for (const e of [...held.values()]) drop(e); },
    stats() {
      let bytes = 0;
      for (const e of held.values()) if (e.v) for (const k of ['c', 'n', 'o']) { const im = e.v[k]?.image; if (im) bytes += im.width * im.height * 5.33; }
      return { held: [...held.keys()], texMB: +(bytes / 1e6).toFixed(1) };
    },
  };
}
