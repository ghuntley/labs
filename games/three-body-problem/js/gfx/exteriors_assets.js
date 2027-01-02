// Assets for outdoor sets and the work that waits for them. Sets are described synchronously;
// anything that needs these assets is queued on the kit and runs in settle(), before the kit is built.
import * as THREE from './three.js';
import { loadTex, loadBitmap, loadPack, texOpts } from './assets.js';
import { SURF, surf, loadSurfs, LOOK, patch } from './mats.js';
import { LAND, MEAN } from './exteriors_index.js';

export const EXT = { land: null, tex: {} };
const jobs = new Map();
const once = (key, f) => { if (!jobs.has(key)) jobs.set(key, f().catch(e => { jobs.delete(key); console.warn('ext', key, e.message); })); return jobs.get(key); };

const queue = k => k.ext ||= { loads: new Set(), later: [], built: [], S: null };
// Start loading `key` and hold the kit's build until it arrives.
export function want(k, key, f) { if (k.dry) return; queue(k).loads.add(once(key, f)); }
// Run f once every asset has arrived and the whole set is described.
export function defer(k, f, order = 0) { if (k.dry) return; queue(k).later.push([order, f]); }
// Run f(group, options) once the kit has been built.
export function built(k, f) {
  if (k.dry) return;
  const q = queue(k); q.built.push(f);
  if (q.hooked) return; q.hooked = true;
  const b = k.build;
  k.build = function (g, o) { const r = b.call(this, g, o); for (const fn of q.built.splice(0)) fn(r, o || {}); return r; };
}

export async function settle(S) {
  const kits = [S.k, ...Object.values(S.layers).map(l => l.k), ...(S.k.ext?.more || [])];
  for (const k of kits) {
    const q = k.ext; if (!q) continue;
    q.S = S;
    while (q.loads.size || q.later.length) {
      const l = [...q.loads]; q.loads.clear(); await Promise.all(l);
      if (q.loads.size) continue;
      q.later.sort((a, b) => a[0] - b[0]);
      const job = q.later.shift(); if (job) job[1](S);
    }
  }
}
// A kit of its own (a moving piece) that should settle with the set.
export function adopt(S, k) { if (!S.dry) (queue(S.k).more ||= []).push(k); }

// ---------------------------------------------------------------- textures
export function tex(k, name, o = {}) {
  want(k, 't:' + name, () => loadTex(`ext/${name}.webp`, o).then(t => { EXT.tex[name] = t; }));
}

function pixels(img, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
  return x.getImageData?.(0, 0, w, h)?.data;
}
function arrayTex(img, S, srgb) {
  const cols = 4, rows = Math.ceil(LAND.length / cols), d = pixels(img, S * cols, S * rows);
  let t;
  if (!d) { t = new THREE.DataArrayTexture(new Uint8Array(LAND.length * 4).fill(128), 1, 1, LAND.length); }
  else {
    const out = new Uint8Array(S * S * 4 * LAND.length);
    for (let i = 0; i < LAND.length; i++) {
      const cx = (i % cols) * S, cy = Math.floor(i / cols) * S;
      for (let y = 0; y < S; y++) { const o = ((cy + y) * S * cols + cx) * 4; out.set(d.subarray(o, o + S * 4), (i * S + y) * S * 4); }
    }
    t = new THREE.DataArrayTexture(out, S, S, LAND.length);
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = Math.min(8, texOpts.aniso);
  }
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true; return t;
}
export function wantLand(k) {
  want(k, 'land', async () => {
    const [a, d, p] = await Promise.all([loadBitmap('ext/land_a.webp', 4096), loadBitmap('ext/land_d.webp', 4096), loadPack('ext/land.bin', false)]);
    EXT.landA = arrayTex(a, texOpts.detail ? 512 : 256, true); EXT.landD = arrayTex(d, texOpts.detail ? 256 : 128, false);
    a.close?.(); d.close?.();
    const n = p.meta.n; EXT.land = { n };
    for (const [name, f] of Object.entries(p.meta.f)) {
      const q = p.u16(f.h), h = new Float32Array(n * n); let v = 0;
      for (let i = 0; i < q.length; i++) { v = (v + q[i]) & 0xffff; h[i] = v / 2047; }
      EXT.land[name] = { h, f: Float32Array.from(p.u8(f.f), x => x / 248) };
    }
  });
}
export const layerOf = n => { const i = LAND.indexOf(n); if (i < 0) throw new Error('no ground layer ' + n); return i; };

// ---------------------------------------------------------------- surfaces of our own
// name: [the shared surface whose relief and ageing it borrows, metres per tile, roughness scale]
const OWN = {
  larchbark: ['bark', 1.6, 1], greybark: ['bark', 1.4, 1], darkbark: ['bark', 1.4, 1], palmbark: ['bark', 1.5, 1], birchbark: ['bark', 1.3, 0.9], endgrain: ['wood', 1, 1],
  rooftile: ['roof', 2.4, 1], greybrick: ['brick', 2.2, 1.2], ashlar: ['block', 4, 1], flagstone: ['paving', 4, 1], redwall: ['plaster', 6, 1], adobe: ['oldplaster', 3, 1],
  crag: ['rock', 6, 1], mossrock: ['rock', 5, 1], earthwall: ['cliff', 8, 1], brickfloor: ['paving', 2.5, 1], glaze: ['roof', 3.2, 0.6, 'rooftile'], citybrick: ['brick', 5, 1.2, 'greybrick'],
};
const own = new Map();
export const ownTile = n => OWN[n]?.[1] || SURF[n]?.[0] || 2;

// Returns a material key for the kit. The shared surface stands in until ours has loaded.
export function skin(k, name, ground = false) {
  const o = OWN[name]; if (!o) return name;
  if (k.dry) return o[0];
  const key = 'x:' + name + (ground ? 'g' : '');
  if (k.custom[key]) return key;
  k.need.add(o[0]);
  const hi = texOpts.max > 256;
  want(k, 's:' + name, async () => {
    const f = o[3] || name, [a, d, h] = await Promise.all([loadTex(`ext/${f}.webp`), hi ? loadTex(`ext/${f}_n.webp`, { srgb: false }) : null, hi ? loadTex(`ext/${f}_h.webp`, { srgb: false }) : null, loadSurfs([o[0]])]);
    EXT.tex['s:' + name] = { a, d, h };
  });
  k.custom[key] = own.get(key) || stand();
  defer(k, () => { k.custom[key] = ownMat(name, ground); }, -10);
  return key;
}
let blank;
const stand = () => blank ||= Object.assign(new THREE.MeshStandardMaterial(), { userData: { shared: true } });

function ownMat(name, ground) {
  const key = 'x:' + name + (ground ? 'g' : '');
  if (own.has(key)) return own.get(key);
  const [like, tile, rough] = OWN[name], T = EXT.tex['s:' + name], base = surf(like, ground);
  if (!T) return base;
  const m = derive(base, key, {
    map: T.a, normalMap: T.d,
    u: s => {
      if (s.uniforms.tRelief && T.h) s.uniforms.tRelief = { value: T.h };
      if (s.uniforms.uRel) { const r = s.uniforms.uRel.value.clone(); r.y = tile; r.x = Math.min(r.x, tile * 0.03); s.uniforms.uRel = { value: r }; }
      if (s.uniforms.uM) { const r = s.uniforms.uM.value.clone(); r.x = rough; s.uniforms.uM = { value: r }; }
      s.uniforms.uTileK = { value: 2 / tile };
    },
    // the kit lays custom surfaces out at two metres a tile
    edit: s => { s.vertexShader = 'uniform float uTileK;\n' + s.vertexShader.replace('vEdge = aEdge; vForm = aForm;', 'vEdge = vec4(4096.0); vForm = vec2(0.06, 0.0);').replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv *= uTileK;\n#endif\n#ifdef USE_NORMALMAP\nvNormalMapUv *= uTileK;\n#endif'); },
  });
  m.userData.shared = true; own.set(key, m); return m;
}

// A copy of a patched material with its own maps and extra shader edits, so that it keeps relief, wear and light.
export function derive(base, key, { map, normalMap, u, edit, props = {} } = {}) {
  const m = new THREE.MeshStandardMaterial({ map: map ?? base.map, normalMap: normalMap === undefined ? base.normalMap : normalMap, roughness: base.roughness, metalness: base.metalness, vertexColors: base.vertexColors, side: base.side, ...props });
  m.normalScale.copy(base.normalScale);
  m.userData = { ...base.userData, shared: false };
  m.onBeforeCompile = (s, r) => { base.onBeforeCompile(s, r); u?.(s); edit?.(s); };
  m.customProgramCacheKey = () => base.customProgramCacheKey() + '|' + key + LOOK.tier;
  return m;
}

export const meanOf = n => MEAN[OWN[n]?.[3] || n] || [0.2, 0.2, 0.2];

// Ship's plating under weathered paint: the shared steel without its bare-metal sheen, streaked with rust.
export function painted(k) {
  if (k.dry) return 'steel';
  const key = 'x:painted';
  if (k.custom[key]) return key;
  k.need.add('steel'); want(k, 'painted', () => loadSurfs(['steel']));
  k.custom[key] = own.get(key) || stand();
  defer(k, () => {
    if (!own.has(key)) {
      const base = surf('steel');
      const m = derive(base, 'painted', {
        props: { metalness: 0.08 },
        u: s => { if (s.uniforms.uRel) { const r = s.uniforms.uRel.value.clone(); r.y = 4; r.z = 6; r.w = 2.5; s.uniforms.uRel = { value: r }; } },
        edit: s => {
          s.vertexShader = s.vertexShader.replace('vEdge = aEdge; vForm = aForm;', 'vEdge = vec4(4096.0); vForm = vec2(0.06, 0.0);').replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv *= 0.5;\n#endif\n#ifdef USE_NORMALMAP\nvNormalMapUv *= 0.5;\n#endif');
          s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', `{
            float wall = 1.0 - smoothstep(0.5, 0.8, abs(vWN.y)); vec2 q = wall > 0.5 ? vec2(vW.x + vW.z, vW.y) : vW.xz;
            float broad = texture2D(tCloud, q * 0.021).r, fine = texture2D(tNoise, q * 0.23).g;
            float run = texture2D(tNoise, vec2(q.x * 0.11, q.y * 0.006)).r * 0.7 + texture2D(tNoise, vec2(q.x * 0.4, q.y * 0.02)).g * 0.4;
            float rust = mix(smoothstep(0.62, 0.8, broad * 0.6 + fine * 0.55), smoothstep(0.64, 0.82, run) * smoothstep(0.4, 0.65, broad), wall);
            diffuseColor.rgb *= 0.86 + 0.28 * broad;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.065, 0.025) * (0.6 + 0.8 * fine), rust * 0.4);
            roughnessFactor = clamp(0.52 + (roughnessFactor - 0.5) * 0.5 + rust * 0.3 + (fine - 0.5) * 0.15, 0.35, 1.0);
          }
          #include <lights_physical_fragment>`);
        },
      });
      if (base.map) { m.userData.shared = true; own.set(key, m); }
      k.custom[key] = m;
    } else k.custom[key] = own.get(key);
  }, -10);
  return key;
}

// Painted ornament, glazing and signs share one atlas. `glow` > 0 lights it from within.
export function orn(k, glow = 0) {
  if (k.dry) return 'matte';
  const key = 'x:orn' + glow;
  if (k.custom[key]) return key;
  tex(k, 'orn', { repeat: false, max: texOpts.detail ? 2048 : 1024 }); if (texOpts.detail) tex(k, 'orn_d', { repeat: false, srgb: false });
  k.custom[key] = own.get(key) || stand();
  defer(k, () => {
    if (!own.has(key)) {
      const map = EXT.tex.orn || null, d = EXT.tex.orn_d || null;
      const m = patch(new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.6 }), 'surf', {
        key: 'orn' + (d ? 'd' : '') + (glow ? 'g' : ''), macro: 0.08, u: { tOrn: { value: d }, uOrnG: { value: glow } }, fpars: 'uniform sampler2D tOrn; uniform float uOrnG;\n',
        frag: [
          ...(d ? [['float roughnessFactor = clamp(roughness * uM.x, 0.05, 1.0);', 'vec3 od = texture2D(tOrn, vMapUv).rgb; float roughnessFactor = od.b;'],
            ['#include <normal_fragment_maps>', `{ vec2 q = od.xy * 2.0 - 1.0; vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition); vec2 du1 = dFdx(vMapUv), du2 = dFdy(vMapUv);
              vec3 T = dp1 * du2.y - dp2 * du1.y, B = dp2 * du1.x - dp1 * du2.x; float sg = sign(du1.x * du2.y - du2.x * du1.y);
              T *= inversesqrt(max(dot(T, T), 1e-20)) * sg; B *= inversesqrt(max(dot(B, B), 1e-20)) * sg;
              normal = normalize(normal + (T * q.x + B * q.y) * 0.8); }`]] : []),
          ...(glow ? [['#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * uOrnG; diffuseColor.rgb *= 0.3;']] : []),
        ],
      });
      m.userData.noShadow = true;
      if (map) { m.userData.shared = true; own.set(key, m); }
      k.custom[key] = m;
    } else k.custom[key] = own.get(key);
  }, -10);
  return key;
}
