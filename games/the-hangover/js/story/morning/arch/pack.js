// Authored model packs built by tests/the-hangover/morning/art2.
// A pack is <path>.glb with one node per piece, plus <path>_c/_n/_m.webp: colour, normal and
// occlusion-roughness-metal for the atlas every piece of the pack shares.
import * as THREE from '../../../../vendor/three.js';

const cache = new Map();
export const BAKED = ['atlas', 'cut', 'two'];

// Fine weave and grain laid over the baked atlas, so that upholstery holds up in close shots.
let detailTex = null;
function detail() {
  if (detailTex) return detailTex;
  const N = 256, d = new Uint8Array(N * N * 4), h = new Float32Array(N * N);
  let s = 12345; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const row = Float32Array.from({ length: 64 }, r), colm = Float32Array.from({ length: 64 }, r);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = x >> 2, j = y >> 2, over = (i + j) & 1, fx = (x & 3) / 4, fy = (y & 3) / 4;
    h[y * N + x] = (over ? Math.sin(fx * Math.PI) * (0.6 + 0.4 * colm[i]) : Math.sin(fy * Math.PI) * (0.6 + 0.4 * row[j])) + r() * 0.25;
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const at = (a, b) => h[((b + N) % N) * N + ((a + N) % N)], o = (y * N + x) * 4;
    d[o] = 128 + (at(x - 1, y) - at(x + 1, y)) * 90; d[o + 1] = 128 + (at(x, y - 1) - at(x, y + 1)) * 90; d[o + 2] = Math.min(255, h[y * N + x] * 200); d[o + 3] = 255;
  }
  detailTex = new THREE.DataTexture(d, N, N); detailTex.wrapS = detailTex.wrapT = THREE.RepeatWrapping;
  detailTex.generateMipmaps = true; detailTex.minFilter = THREE.LinearMipmapLinearFilter; detailTex.magFilter = THREE.LinearFilter; detailTex.anisotropy = 4; detailTex.needsUpdate = true;
  return detailTex;
}

const HOOK = (orm, o, rich) => ({
  key: 'obpack' + (rich ? 1 : 0) + (o.x ? o.x.key : ''),
  uniforms: { obOrm: { value: orm }, obDet: { value: rich ? detail() : orm }, obK: { value: new THREE.Vector4(o.weave ?? 0.5, o.ao ?? 1, o.sheen ?? 0.25, o.gain ?? 1) }, ...o.x?.uniforms },
  fhead: 'uniform sampler2D obOrm, obDet; uniform vec4 obK;' + (o.x?.fhead || ''),
  sample: `
vec3 obM = texture2D(obOrm, vHgUv).rgb; sRough = obM.g; sMetal = obM.b; sOcc = mix(1.0, obM.r, obK.y);
float obCloth = smoothstep(0.62, 0.8, obM.g) * (1.0 - obM.b);
${rich ? `{ vec3 an = abs(transformNormalByInverseViewMatrix(sN, viewMatrix)); vec2 q = (an.y > max(an.x, an.z) ? vHgW.xz : an.x > an.z ? vHgW.zy : vHgW.xy) * 14.0;
  vec3 dt = texture2D(obDet, q).rgb; float k = obCloth * obK.x * (1.0 - smoothstep(2.0, 7.0, sDist));
  sMap += (dt.xy - 0.5) * 0.45 * k; diffuseColor.rgb *= 1.0 + (dt.z - 0.45) * 0.16 * k; }` : ''}`,
  age: 'foot *= 0.3; cav *= 0.4;',
  after: 'diffuseColor.rgb *= obK.w;',
  pre: 'hgLampK = mix(1.0, sOcc, 0.55);',
  post: (rich ? `{ float fr = pow(1.0 - saturate(dot(normal, geometryViewDir)), 4.0) * obCloth * obK.z; reflectedLight.indirectDiffuse += (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse * 0.3) * fr * 2.0; }` : '') + (o.x?.post || ''),
});

function read(geo, fromThree, xform, M) { const g = fromThree(geo); xform(g, M); return g; }

// Loads geometry and maps once per path and tier.
export function loadPack(ctx, path, fromThree, xform) {
  const d = ctx.q?.detail ?? 2, key = path + d;
  const R = ctx.R, max = [256, 512, 1024, 2048, 4096][d] || 2048, nmax = d >= 3 ? max : max / 2;
  const tex = (s, srgb, m) => (R.texture ? R.texture(`${path}_${s}.webp`, { srgb, repeat: false, flipY: false, max: m }) : Promise.resolve(null));
  const maps = () => Promise.all([tex('c', true, max), tex('n', false, nmax), tex('m', false, nmax)]);
  // asking again keeps the maps in the renderer's cache
  if (cache.has(key)) return cache.get(key).then(async p => { if (p.maps.length) p.maps = await maps(); return p; });
  const p = (async () => {
    const gl = await ctx.assets.gltf(path + '.glb'); gl.scene.updateMatrixWorld(true);
    const pieces = {}; let textured = false;
    for (const node of gl.scene.children) {
      const parts = [];
      node.traverse(m => {
        if (!m.isMesh) return;
        const slot = m.material.name || 'atlas';
        if (BAKED.includes(slot)) textured = true;
        parts.push({ g: read(m.geometry, fromThree, xform, m.matrixWorld), slot, pack: path });
      });
      parts.info = { ...(node.userData || {}) }; parts.pack = path;
      pieces[node.name] = parts;
    }
    return { path, pieces, maps: textured ? await maps() : [] };
  })().catch(e => { console.warn('pack', path, e.message); cache.delete(key); return { path, pieces: {}, maps: [] }; });
  cache.set(key, p);
  return p;
}
// Forget packs the next place did not ask for.
export function trimPacks(keep, assets) {
  for (const k of [...cache.keys()]) {
    const path = k.slice(0, -1);
    if (!keep.includes(path)) { cache.delete(k); assets?.forget?.(f => f.startsWith(path + '.')); }
  }
}

// The kit handle for a pack's atlas.
export function packMat(k, pack, kind, o = {}) {
  const [c, n, orm] = pack.maps, cut = kind === 'cut';
  return k.custom(`${pack.path}:${kind}${o.tag || ''}`, T => {
    const m = new T.MeshStandardMaterial({ map: c || null, normalMap: n || null, vertexColors: true, roughness: 1, metalness: 1 });
    if (!c) { m.color.set(0x8a8078); m.roughness = 0.7; m.metalness = 0; }
    if (cut) { m.alphaTest = 0.45; m.side = T.DoubleSide; }
    else if (o.double || kind === 'two') m.side = T.DoubleSide;
    m.userData.avg = new T.Color(o.avg || '#6a6058');
    if (orm && k.real) k.R.treat(m, { kind: cut ? 'foliage' : kind === 'two' ? 'cloth' : o.kind || 'plain', wear: cut || kind === 'two' ? 0 : o.wear ?? 0.25, dirt: o.dirt ?? 0.25, imperfections: 0.6, edges: false, ...(o.treat || {}), hook: HOOK(orm, o, k.d >= 2 && !cut) });
    else if (orm) { m.aoMap = m.roughnessMap = m.metalnessMap = orm; }
    return m;
  }, { vc: true });
}
