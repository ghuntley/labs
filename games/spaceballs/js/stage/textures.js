// Gathers the textures one set uses into two texture arrays, so the whole set draws in a few calls.
// Albedo array: rgb colour, a = height (or opacity for cut-outs). Data array: normal xy, roughness, metalness.
import * as THREE from '../gfx/three.js';
import { fetchAsset, decodeImage } from './assets.js';

const blobs = new Map();
function blob(name, owner) {
  const k = owner ? owner + name : name;
  if (!blobs.has(k)) { const p = fetchAsset(`tex/${name}.webp`, owner); p.catch(() => blobs.delete(k)); blobs.set(k, p); }
  return blobs.get(k);
}
export function trimBlobs(keep = 400) { for (const k of blobs.keys()) { if (blobs.size <= keep) break; blobs.delete(k); } }

let blit;
function blitter() {
  if (blit) return blit;
  const mat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    uniforms: { tA: { value: null }, tB: { value: null }, rect: { value: new THREE.Vector4() }, inner: { value: new THREE.Vector4() }, mode: { value: new THREE.Vector4() }, dflt: { value: new THREE.Vector4() }, adj: { value: new THREE.Vector4(1, 1, 0, 0) } },
    vertexShader: `in vec3 position; uniform vec4 rect; out vec2 vP;
      void main(){ vP = mix(rect.xy, rect.zw, position.xy); gl_Position = vec4(vP*2.0-1.0, 0.0, 1.0); }`,
    fragmentShader: `precision highp float; uniform sampler2D tA, tB; uniform vec4 inner, mode, dflt, adj; in vec2 vP; out vec4 o;
      void main(){
        vec2 uv = (vP-inner.xy)/(inner.zw-inner.xy); uv = clamp(uv, 0.0, 1.0); uv.y = 1.0-uv.y;
        vec4 a = mode.x > 0.5 ? texture(tA, uv) : dflt; vec4 b = mode.y > 0.5 ? texture(tB, uv) : vec4(1.0, dflt.w, 0.0, 1.0);
        if (mode.z < 0.5 && adj.w > 0.5) { float l = dot(a.rgb, vec3(0.2126,0.7152,0.0722)); a.rgb = max(adj.z + (mix(vec3(l), a.rgb, adj.x) - adj.z)*adj.y, 0.0); }
        if (mode.z < 0.5) o = vec4(a.rgb, mode.w > 0.5 ? a.a : b.r);       // albedo + height or opacity
        else o = vec4(a.rgb, mode.w > 0.5 ? b.g : dflt.w); }`,             // normal, roughness + metalness
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0], 3));
  const q = new THREE.Mesh(g, mat); q.frustumCulled = false;
  const sc = new THREE.Scene(); sc.add(q);
  return blit = { mat, sc, cam: new THREE.Camera() };
}
const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;

function arrayTarget(size, layers, srgb, aniso) {
  const rt = new THREE.WebGLArrayRenderTarget(size, size, layers, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const t = rt.texture; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return rt;
}

// Shelf packer over square layers, in units of 1/G of a layer.
function packer(G = 16) {
  const pages = [];
  return {
    pages,
    alloc(w, h) {
      for (let p = 0; ; p++) {
        if (!pages[p]) pages[p] = new Uint8Array(G * G);
        const pg = pages[p];
        for (let y = 0; y + h <= G; y++) for (let x = 0; x + w <= G; x++) {
          let ok = true;
          for (let j = 0; j < h && ok; j++) for (let i = 0; i < w; i++) if (pg[(y + j) * G + x + i]) { ok = false; x += i; break; }
          if (ok) { for (let j = 0; j < h; j++) pg.fill(1, (y + j) * G + x, (y + j) * G + x + w); return { p, x: x / G, y: y / G, w: w / G, h: h / G }; }
        }
      }
    },
  };
}

// table: { name: entry }. budget: { size, data, mb }.
// Returns { alb, dat, info: Map(name -> {layer, rect|null, e}), params: DataTexture, dispose }.
export async function buildBank(renderer, table, budget) {
  const names = Object.keys(table).sort((a, b) => (table[b].w * table[b].h) - (table[a].w * table[a].h) || (a < b ? -1 : 1));
  const G = 16;
  let size = budget.size, plan;
  const layout = (scale) => {
    const info = new Map(), pk = packer(G); let tiles = 1; // layer 0 is plain white
    for (const n of names) {
      const e = table[n];
      if (e.plain) { info.set(n, { layer: 0, rect: null, e }); continue; }
      if (!e.atlas) { info.set(n, { layer: tiles++, rect: null, e }); continue; }
      const k = Math.min(1, size / Math.max(e.w, e.h)) * scale * (budget.atlasK || 1);
      const cw = Math.max(1, Math.min(G, Math.round(e.w * k / size * G))), ch = Math.max(1, Math.min(G, Math.round(e.h * k / size * G)));
      info.set(n, { cell: pk.alloc(cw, ch), e });
    }
    for (const v of info.values()) if (v.cell) { v.layer = tiles + v.cell.p; }
    return { info, layers: tiles + pk.pages.length };
  };
  const cost = (s, l) => l * (s * s + (budget.data ? (s * budget.data) ** 2 : 0)) * 4 * 1.34 / 1048576;
  plan = layout(1);
  let scale = 1;
  while (cost(size, plan.layers) > budget.mb || plan.layers > 250) {
    if (scale > 0.5) { scale *= 0.7; plan = layout(scale); }
    else if (size > 128) { size /= 2; scale = 1; plan = layout(scale); }
    else break;
  }
  const dsize = budget.data ? Math.max(64, Math.round(size * budget.data)) : 0;
  const alb = arrayTarget(size, plan.layers, true, budget.aniso), dat = dsize ? arrayTarget(dsize, plan.layers, false, Math.min(4, budget.aniso)) : null;
  const B = blitter(), U = B.mat.uniforms;

  // decode in parallel, a few at a time
  const jobs = [...plan.info.entries()].filter(([, v]) => v.layer > 0);
  const want = v => v.cell ? Math.max(v.cell.w, v.cell.h) * size : size;
  const load = async ([n, v]) => {
    const e = v.e, s = Math.ceil(want(v)), ds = Math.ceil(s * (budget.data || 0.5));
    const get = async (suf, m) => decodeImage(await (e.gfx ? blob(e.gfx + (suf === '_x' ? '_h' : suf), 'gfx') : blob(n + suf)), Math.max(16, m));
    const [a, b, x] = await Promise.all([get('', s), dsize && !e.flat ? get('_n', ds) : null, (e.d && budget.pom) || (e.mm && dsize) ? get('_x', ds) : null]);
    return { n, v, a, b, x };
  };
  const tex = (img, srgb) => { const t = new THREE.Texture(img); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; };
  const free = (t, img) => { t?.dispose(); if (img) { if (img.close) img.close(); else if (img.getContext) img.width = img.height = 0; } };

  const draw = (rt, layer, v, S) => {
    let r = [0, 0, 1, 1], inner = r;
    if (v.cell) { const c = v.cell, pad = Math.max(2, S / 256) / S; r = [c.x, c.y, c.x + c.w, c.y + c.h]; inner = [c.x + pad, c.y + pad, c.x + c.w - pad, c.y + c.h - pad]; }
    U.rect.value.fromArray(r); U.inner.value.fromArray(inner);
    renderer.setRenderTarget(rt, layer); renderer.render(B.sc, B.cam);
  };
  const begin = () => { const st = { rt: renderer.getRenderTarget(), ac: renderer.autoClear, f: renderer.getActiveCubeFace(), m: renderer.getActiveMipmapLevel() }; renderer.autoClear = false; return st; };
  const end = st => { renderer.setRenderTarget(st.rt, st.f, st.m); renderer.autoClear = st.ac; };
  // allocate with mip storage, then stop three from rebuilding mips after every blit
  for (const rt of [alb, dat]) if (rt) { const st = begin(); renderer.setRenderTarget(rt, 0); end(st); rt.texture.generateMipmaps = false; }
  {
    const st = begin(); U.tA.value = U.tB.value = white;
    U.mode.value.set(0, 0, 0, 0); U.dflt.value.set(1, 1, 1, 1); draw(alb, 0, {}, size);
    if (dat) { U.mode.value.set(0, 0, 1, 0); U.dflt.value.set(0.5, 0.5, 0.5, 0); draw(dat, 0, {}, dsize); }
    end(st);
  }
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const { v, a, b, x } = await load(jobs[next++]); const e = v.e;
      const ta = tex(a, true), tb = b && tex(b, false), tx = x && tex(x, false);
      const st = begin();
      U.tA.value = ta; U.tB.value = tx || white; U.dflt.value.set(1, 1, 1, e.m); U.mode.value.set(1, tx && e.d ? 1 : 0, 0, e.cut ? 1 : 0); if (e.adj) U.adj.value.set(e.adj[0], e.adj[1], e.adj[2], 1); draw(alb, v.layer, v, size); U.adj.value.w = 0;
      if (dat) { U.tA.value = tb || white; U.dflt.value.set(0.5, 0.5, e.r, e.m); U.mode.value.set(tb ? 1 : 0, tx ? 1 : 0, 1, tx && e.mm ? 1 : 0); draw(dat, v.layer, v, dsize); }
      end(st); free(ta, a); free(tb, b); free(tx, x);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  U.tA.value = U.tB.value = null;
  for (const rt of [alb, dat]) if (rt) {
    rt.texture.generateMipmaps = true;
    const st = begin(); U.rect.value.set(0, 0, 0, 0); renderer.setRenderTarget(rt, 0); renderer.render(B.sc, B.cam); end(st);
  }
  const pad = Math.max(2, size / 256) / size;
  for (const v of plan.info.values()) if (v.cell) { const c = v.cell; v.rect = [c.x + pad, c.y + pad, c.w - 2 * pad, c.h - 2 * pad]; }
  // per-layer parameters: mean roughness, relief depth in uv units, flags
  const P = new Float32Array(256 * 4);
  for (const v of plan.info.values()) {
    if (v.rect) { P.set([0.5, 0, 1, 0], v.layer * 4); continue; }
    P.set([v.e.r, v.e.d && budget.pom ? v.e.d : 0, 0, v.e.cut ? 1 : 0], v.layer * 4);
  }
  const params = new THREE.DataTexture(P, 256, 1, THREE.RGBAFormat, THREE.FloatType); params.needsUpdate = true;
  return { alb: alb.texture, dat: dat?.texture || null, info: plan.info, params, layers: plan.layers, size, mb: cost(size, plan.layers), dispose() { alb.dispose(); dat?.dispose(); params.dispose(); } };
}
