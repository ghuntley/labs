// Scanned and painted textures of the friday and morning sets, built by tests/the-hangover/morning/art2.
//   surf(k, 'morning/tex/onyx', { tile, relief, kind, ... })   a tiling PBR surface (<path>.webp, _n, _h = height, occlusion, roughness)
//   sheet(k, 'morning/art/villa', CELLS)                        an atlas of pictures: s.pic(name, w, h, x, y, z, ry, o)
import * as THREE from '../../../../vendor/three.js';
import { geo } from './kit.js';

const flat = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
let HOLD;
const hold = () => (HOLD ||= { c: flat(128, 120, 110), n: flat(128, 128, 255), h: flat(128, 255, 160) });

export function tex(k, path, o = {}) {
  if (!k.R.texture || k.lite) return Promise.resolve(null);
  const max = o.max || [256, 512, 1024, 2048, 2048][k.d] || 1024;
  return k.R.texture(`assets/${path}.webp`, { srgb: o.srgb ?? true, repeat: o.repeat ?? true, max }).catch(e => { console.warn('texture', path, e.message); return null; });
}

// Load ahead so that the first frame is complete. Call with await at the top of a view.
export const preload = (k, list) => Promise.all(list.flatMap(p => (p.includes('/tex/') ? [tex(k, p), tex(k, p + '_n', { srgb: false, max: nmax(k) }), tex(k, p + '_h', { srgb: false, max: nmax(k) })] : [tex(k, p, { repeat: false })])));
const nmax = k => (k.d >= 3 ? 1024 : k.d === 2 ? 512 : 256);

// Broad mottling in world space that hides the repeat of a tiled scan.
const MACRO = `{ float mq = texture2D(hgNoise, vHgW.xz * 0.043 + vHgW.y * 0.031).r, mq2 = texture2D(hgNoise, vHgW.zx * 0.17 + vHgW.y * 0.11).g; diffuseColor.rgb *= 1.0 + ((mq - 0.5) * 1.4 + (mq2 - 0.5) * 0.6) * obS.w; }`;
const HOOK = (u, o, x) => ({
  key: 'obsurf' + (o.glow ? 'g' : '') + (o.macro ? 'm' : '') + (x ? x.key : ''),
  uniforms: x ? { ...u, ...x.uniforms } : u,
  fhead: 'uniform sampler2D obH; uniform vec4 obS; uniform vec3 obGlow;' + (x?.fhead || ''),
  sample: `vec3 obM = textureGrad(obH, sUv, sGx, sGy).rgb; sOcc = mix(1.0, obM.g, obS.z); sRough = clamp(obS.x + (obM.b - 0.5) * obS.y, 0.03, 1.0); sH = obM.r; sCrest = obM.r;` + (o.macro ? MACRO : '') + (x?.sample || ''),
  emit: (o.glow ? 'totalEmissiveRadiance += diffuseColor.rgb * obGlow;' : '') + (x?.emit || ''),
  post: x?.post || '',
});

// o: { tile (m), color, rough, spread, relief, bump, kind, wear, dirt, glow: [r,g,b] | k, avg, ao, coat, double, vc, opacity, macro }
// x: extra shader code { key, uniforms, fhead, sample, emit, post }, such as strips() returns.
export function surf(k, path, o = {}, x) {
  if (k.lite || !k.real) return k.m(o.fallback || 'plaster', o.avg || o.color || '#8a8078');
  const key = `surf:${path}:${JSON.stringify(o)}${x ? x.key + (x.id || '') : ''}`;
  const tile = o.tile || 2;
  return k.custom(key, T => {
    const H = hold(), P = { color: o.color || '#ffffff', map: H.c, normalMap: H.n, roughness: o.rough ?? 0.6, metalness: o.metal || 0, vertexColors: !!o.vc };
    const m = o.coat && k.d >= 2 ? new T.MeshPhysicalMaterial({ ...P, clearcoat: o.coat, clearcoatRoughness: 0.08 }) : new T.MeshStandardMaterial(P);
    if (o.bump !== undefined) m.normalScale.set(o.bump, o.bump);
    if (o.double) m.side = T.DoubleSide;
    if (o.opacity !== undefined) { m.transparent = true; m.opacity = o.opacity; m.depthWrite = false; }
    const g = o.glow === undefined ? [0, 0, 0] : Array.isArray(o.glow) ? o.glow : [o.glow, o.glow, o.glow];
    const u = { obH: { value: H.h }, obS: { value: new T.Vector4(o.rough ?? 0.6, o.spread ?? 0.6, o.ao ?? 1, o.macro || 0) }, obGlow: { value: new T.Vector3(...g) } };
    m.userData.avg = new T.Color(o.avg || '#7a7068'); m.userData.u = u;
    const t = { kind: o.kind || 'plain', wear: o.wear ?? 0.4, dirt: o.dirt ?? 0.4, hook: HOOK(u, o, x), ...(o.treat || {}) };
    for (const f of ['scatter', 'trans', 'scatterColor', 'imperfections', 'dust', 'reflect', 'clip', 'wearColor', 'dirtColor']) if (o[f] !== undefined) t[f] = o[f];
    if (o.relief) { t.relief = o.relief; t.height = `assets/${path}_h.webp`; }
    k.R.treat(m, t);
    const job = Promise.all([tex(k, path, { max: o.max }), tex(k, path + '_n', { srgb: false, max: nmax(k) }), tex(k, path + '_h', { srgb: false, max: nmax(k) })]).then(([c, n, h]) => {
      if (c) m.map = c; if (n) m.normalMap = n;
      if (h) u.obH.value = h;
    });
    k.R.track?.(job);
    return m;
  }, { uvs: 1 / tile, vc: !!o.vc });
}

// A sheet of pictures. cells: { name: [u0, v0, u1, v1] }.
export function sheet(k, path, cells, o = {}) {
  const mats = new Map();
  let map = null; const waiting = [];
  if (!k.lite) { const job = tex(k, path, { repeat: false, max: o.max }).then(t => { map = t; for (const f of waiting) f(t); }); k.R.track?.(job); }
  const mat = (kind = 'matte', glow = 0) => {
    const key = `${kind}${glow}`; if (mats.has(key)) return mats.get(key);
    const h = k.custom(`sheet:${path}:${key}`, T => {
      let m;
      if (kind === 'lit') m = new T.MeshBasicMaterial({ vertexColors: true, fog: o.fog ?? true, map: hold().c });
      else if (kind === 'neon') m = new T.MeshBasicMaterial({ vertexColors: true, fog: false, map: hold().c, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
      else if (kind === 'soft') m = new T.MeshBasicMaterial({ vertexColors: true, fog: o.fog ?? true, map: hold().c, transparent: true, depthWrite: false });
      else {
        m = new T.MeshStandardMaterial({ map: hold().c, vertexColors: true, roughness: { matte: 0.85, satin: 0.5, gloss: 0.22, cut: 0.7, leaf: 0.6, decal: 0.8 }[kind] ?? 0.7 });
        if (glow) { m.emissive.set(0xffffff); m.emissiveIntensity = glow; m.emissiveMap = hold().c; }
      }
      if (kind === 'cut' || kind === 'leaf' || (kind === 'lit' && o.cut)) { m.alphaTest = 0.5; m.side = T.DoubleSide; }
      if (kind === 'decal') { m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
      if (o.double) m.side = T.DoubleSide;
      const set = t => { if (!t) return; m.map = t; if (glow && m.emissiveMap) m.emissiveMap = t; };
      map ? set(map) : waiting.push(set);
      m.userData.avg = new T.Color(0.3, 0.28, 0.26);
      if (!m.isMeshBasicMaterial && kind !== 'decal' && k.real) k.R.treat(m, kind === 'leaf' ? { kind: 'foliage', scatter: 0.6, wear: 0, dirt: 0, edges: false, sway: !!o.sway } : { kind: 'paper', wear: 0, dirt: 0.15, edges: false, ...(o.treat || {}) });
      return m;
    }, { vc: true, noShadow: kind === 'decal' || kind === 'lit' });
    mats.set(key, h); return h;
  };
  const unit = geo.memo('unit', () => { const g = new geo.G(); g.v(-0.5, -0.5, 0, 0, 0, 1, 0, 0); g.v(0.5, -0.5, 0, 0, 0, 1, 1, 0); g.v(0.5, 0.5, 0, 0, 0, 1, 1, 1); g.v(-0.5, 0.5, 0, 0, 0, 1, 0, 1); g.quad(0, 1, 2, 3); return g.done(); });
  const handle = (p = {}) => { const h = mat(p.kind || (p.lit ? 'lit' : o.kind || 'matte'), p.glow || 0); return p.tint || p.k || p.lit ? k.tint(h, p.tint || '#ffffff', p.k ?? (typeof p.lit === 'number' ? p.lit : 1)) : h; };
  const S = {
    cells, mat: handle,
    has: n => !!cells[n],
    // aspect ratio of a cell
    aspect: n => { const c = cells[n]; const z = cells._; return c ? (c[2] - c[0]) * (z ? z[0] / z[1] : 1) / (c[3] - c[1]) : 1; },
    cell: (n, sub) => { const c = cells[n]; if (!c) (k.missing ||= new Set()).add(`${path}:${n}`); if (!c || !sub) return c; const w = c[2] - c[0], h = c[3] - c[1]; return [c[0] + w * sub[0], c[1] + h * sub[1], c[0] + w * sub[2], c[1] + h * sub[3]]; },
    // A picture centred at x, y, z facing +Z. h omitted keeps the aspect.
    pic(n, w, h, x, y, z, ry = 0, p = {}) {
      const c = S.cell(n, p.sub); if (!c || k.lite) return;
      k.put(handle(p), unit, x, y, z, ry, [w, h || w / S.aspect(n), 1], p.rx || 0, p.rz || 0, c);
    },
    // Lying on the floor.
    flat(n, w, d, x, y, z, ry = 0, p = {}) { S.pic(n, w, d, x, y, z, ry, { ...p, rx: -Math.PI / 2 }); },
    // Any geometry with 0..1 UVs.
    put(n, g, x = 0, y = 0, z = 0, ry = 0, s, p = {}) { const c = S.cell(n, p.sub); if (c && !k.lite) k.put(handle(p), g, x, y, z, ry, s, p.rx || 0, p.rz || 0, c); },
    // A box whose four sides carry the picture.
    box(n, w, h, d, x, y, z, ry = 0, p = {}) {
      const c = S.cell(n, p.sub); if (!c || k.lite) return;
      const g = geo.memo('ubox', () => {
        const g = new geo.G();
        const f = (a, b, cc, dd, nn, v0 = 0, v1 = 1) => { const i = g.v(...a, ...nn, 0, v0); g.v(...b, ...nn, 1, v0); g.v(...cc, ...nn, 1, v1); g.v(...dd, ...nn, 0, v1); g.quad(i, i + 1, i + 2, i + 3); };
        f([-.5, 0, .5], [.5, 0, .5], [.5, 1, .5], [-.5, 1, .5], [0, 0, 1]); f([.5, 0, -.5], [-.5, 0, -.5], [-.5, 1, -.5], [.5, 1, -.5], [0, 0, -1]);
        f([.5, 0, .5], [.5, 0, -.5], [.5, 1, -.5], [.5, 1, .5], [1, 0, 0]); f([-.5, 0, -.5], [-.5, 0, .5], [-.5, 1, .5], [-.5, 1, -.5], [-1, 0, 0]);
        f([-.5, 1, .5], [.5, 1, .5], [.5, 1, -.5], [-.5, 1, -.5], [0, 1, 0], 0.9, 0.98);
        return g.done();
      });
      k.put(handle(p), g, x, y, z, ry, [w, h, d], p.rx || 0, p.rz || 0, c);
    },
  };
  return S;
}

// One picture as a material of its own. o: { lit: k (unlit), glow, rough, color, repeat, fog, cut }
export function picture(k, path, o = {}) {
  return k.custom(`pic:${path}:${JSON.stringify(o)}`, T => {
    let m;
    if (o.lit !== undefined) { m = new T.MeshBasicMaterial({ map: hold().c, fog: !!o.fog, color: new T.Color(o.color || '#ffffff').multiplyScalar(o.lit) }); }
    else {
      m = new T.MeshStandardMaterial({ map: hold().c, roughness: o.rough ?? 0.5, color: o.color || '#ffffff', metalness: o.metal || 0 });
      if (o.glow) { m.emissive.set(o.glowColor || '#ffffff'); m.emissiveIntensity = o.glow; m.emissiveMap = hold().c; }
      m.userData.avg = new T.Color(o.avg || '#7a7068');
      if (k.real) k.R.treat(m, { kind: o.kind || 'plain', wear: o.wear ?? 0, dirt: o.dirt ?? 0.1, edges: false, ...(o.treat || {}) });
    }
    if (o.cut) { m.alphaTest = 0.5; m.side = T.DoubleSide; }
    if (o.double) m.side = T.DoubleSide;
    const job = tex(k, path, { repeat: !!o.repeat, max: o.max }).then(t => { if (!t) return; m.map = t; if (m.emissiveMap) m.emissiveMap = t; });
    k.R.track?.(job);
    return m;
  }, { noShadow: o.lit !== undefined || o.noShadow, uvs: o.uvs });
}

// A photographed view wrapped on an arc around (x, z). `at` is the heading it is centred on, `span` its width in radians,
// `horizon` the share of the picture's height (from the bottom) that sits at eye level y. Beyond the arc the picture mirrors.
export function backdrop(k, path, o = {}) {
  if (k.lite) return;
  const R = o.r || 300, span = o.span || 1.6, at = o.at ?? Math.PI, H = R * span / (o.aspect || 16 / 9), y0 = (o.y ?? 1.6) - H * (o.horizon ?? 0.6);
  const wings = o.wings ?? 1, n = 24, g = new geo.G(), below = o.below ?? 0.6;
  for (let w = -wings; w <= wings; w++) {
    const base = g.p.length / 3, flip = Math.abs(w) % 2 === 1;
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = at - (w + t - 0.5) * span, x = (o.x || 0) + Math.sin(a) * R, z = (o.z || 0) + Math.cos(a) * R, u = flip ? 1 - t : t;
      g.v(x, y0 - H * below, z, -Math.sin(a), 0, -Math.cos(a), u, 0.002);
      g.v(x, y0, z, -Math.sin(a), 0, -Math.cos(a), u, 0.002);
      g.v(x, y0 + H, z, -Math.sin(a), 0, -Math.cos(a), u, 0.998);
      g.v(x, y0 + H * (1 + (o.above ?? 0.5)), z, -Math.sin(a), 0, -Math.cos(a), u, 0.998);
      if (i) for (let j = 0; j < 3; j++) { const q = base + (i - 1) * 4 + j; g.quad(q, q + 4, q + 5, q + 1); }
    }
  }
  k.in('far_view', () => k.put(picture(k, path, { lit: o.lit ?? 1, color: o.color, double: true, max: o.max }), g.done()));
}

// Light cast by straight strips of lamps, worked out per pixel so that long coves and kerbs glow evenly.
// list: [{ a: [x,y,z], b: [x,y,z], color, k, reach }]. Returns extra shader code for surf() and packOpts.
export function strips(list, id = '') {
  const n = list.length, V4 = (v, w) => new THREE.Vector4(v[0], v[1], v[2], w);
  return {
    key: 'st' + n, id,
    uniforms: { obA: { value: list.map(s => V4(s.a, s.reach || 1.5)) }, obB: { value: list.map(s => V4(s.b, 0)) }, obC: { value: list.map(s => { const c = new THREE.Color(s.color).multiplyScalar(s.k ?? 1); return new THREE.Vector3(c.r, c.g, c.b); }) } },
    fhead: `uniform vec4 obA[${n}], obB[${n}]; uniform vec3 obC[${n}];`,
    post: `{ vec3 wN = transformNormalByInverseViewMatrix(normal, viewMatrix); vec3 acc = vec3(0.0);
  for (int i = 0; i < ${n}; i++) { vec3 ab = obB[i].xyz - obA[i].xyz; float t = clamp(dot(vHgW - obA[i].xyz, ab) / dot(ab, ab), 0.0, 1.0);
    vec3 d = obA[i].xyz + ab * t - vHgW; float l = length(d); float f = obA[i].w * obA[i].w / (l * l + obA[i].w * obA[i].w * 0.15);
    acc += obC[i] * f * (0.25 + 0.75 * saturate(dot(wN, d / max(l, 1e-3)) * 0.8 + 0.2)) * (1.0 - smoothstep(obA[i].w * 3.0, obA[i].w * 6.0, l)); }
  reflectedLight.directDiffuse += acc * material.diffuseContribution * mix(1.0, sOcc, 0.7); }`,
  };
}
