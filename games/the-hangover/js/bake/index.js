// Light traced offline for each place and applied through R.extend. See README.md.
import * as THREE from '../../vendor/three.js';
import { BAKED } from './index-data.js';
import { signature, layout } from './sign.js';
import { TUNE, gunzip, parse, matchLamps, compose, packGrid, cellAt, reference } from './grid.js';
import { liveLight } from './live.js';

const HAVE = new Set(BAKED);
const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], clamp01 = v => Math.min(1, Math.max(0, v));
export const gridFor = (place, variant, look) => {
  const k = [place, variant, look].filter(Boolean).join('.');
  return HAVE.has(k) ? k : null;
};

const HEAD = `
uniform highp sampler3D bkVol; uniform vec3 bkLo, bkK, bkOff, bkG; uniform vec4 bkP, bkS; uniform float bkL, bkView;
vec4 bkA = vec4(0.0), bkB = vec4(0.5), bkC = vec4(1.0); float bkW = 0.0, bkChar = 0.0; vec3 bkE = vec3(0.0);
vec4 bkAt(vec3 q, float s){ return textureLod(bkVol, vec3(q.x, (clamp(q.y, bkP.w, 1.0 - bkP.w) + s) / 3.0, q.z), 0.0); }
float bkLamp(float tag){
  if (tag < 0.5 || bkW <= 0.0) return 1.0;
  float v = tag < 1.5 ? bkC.x : tag < 2.5 ? bkC.y : tag < 3.5 ? bkC.z : bkC.w;
  float k = (bkChar > 0.5 ? bkS.y : bkS.x) * min(fract(tag) * 2.5, 1.0);
  return mix(1.0, mix(1.0, v, k) * bkL, bkW);
}
#define HG_EXT_LAMP(i, att, L) att *= bkLamp(hgLX[i].x);
`;
const PRE = `
if (bkP.x > 0.0) {
  bkChar = hgRimK > 0.0 || hgObj.z > 0.5 ? 1.0 : 0.0;
  vec3 bn = transformNormalByInverseViewMatrix(nonPerturbedNormal, viewMatrix), bp = hgWorld(-vViewPosition);
  vec3 bq = (bp + bn * bkOff - bkLo) * bkK;
  vec3 be = min(bq, 1.0 - bq);
  bkW = bkP.x * (bkS.z > 0.5 ? 1.0 : saturate(min(min(be.x, be.z), be.y + 0.5) / bkS.w));
  if (bkW > 0.0) {
    bq = clamp(bq, 0.0, 1.0); bkA = bkAt(bq, 0.0); bkB = bkAt(bq, 1.0); bkC = bkAt(bq, 2.0);
  }
}
`;
const INDIRECT = `
if (bkW > 0.0) {
  vec3 bm = bkA.rgb * bkA.rgb * bkP.y * bkG, bd = (bkB.xyz - 0.5) * 3.2;
  float bl = length(bd);
  // Irradiance toward wN, kept positive however one-sided the light is.
  float f = 1.0;
  if (bl > 1e-3) { float r = min(bl * 0.5, 0.95), c = dot(wN, bd / bl), p = 1.0 + 2.0 * r, a = (1.0 - r) / (1.0 + r); f = a + (1.0 - a) * (p + 1.0) * pow(saturate(0.5 + 0.5 * c), p); }
  vec3 bE = bm * f;
  float lvl = dot(bm, vec3(0.2126, 0.7152, 0.0722)) / max(bkP.z, 1e-3);
  E = mix(E, bE, bkW); up *= 1.0 - bkW; bkE = bE;
  specK *= mix(1.0, clamp(0.25 + 0.75 * lvl, 0.35, 1.6), 0.8 * bkW);
}
`;
const POST = `
if (bkView > 0.5) {
  vec3 dv = bkView < 1.5 ? bkE * 0.3 : bkView < 2.5 ? (bkB.xyz - 0.5) + 0.5 : vec3(bkA.a * 0.5);
  reflectedLight.directDiffuse = dv; reflectedLight.indirectDiffuse = reflectedLight.directSpecular = reflectedLight.indirectSpecular = totalEmissiveRadiance = vec3(0.0);
}
`;

export async function createBake(R) {
  const off = typeof location !== 'undefined' && /[?&]bake=0/.test(location.search);
  const view = typeof location !== 'undefined' ? ['irr', 'dir', 'vis'].indexOf(/[?&]bakeview=(\w+)/.exec(location.search)?.[1]) + 1 : 0;
  const api = { active: false, name: null, tune: TUNE, async prepare() {}, trim() { cache.clear(); }, refresh: () => R.relight() };
  if (off || !R.extend || typeof DecompressionStream === 'undefined') return api;

  const cache = new Map();
  const load = name => {
    if (!cache.has(name)) {
      const path = `assets/bake/${name}.bin`;
      cache.set(name, R.assets.buffer(path).then(gunzip).then(parse).finally(() => R.assets.forget?.(p => p === path)).catch(e => { console.warn('bake:', e.message); cache.delete(name); return null; }));
      for (const k of cache.keys()) if (cache.size > 3) cache.delete(k);
    }
    return cache.get(name);
  };
  const blank = new THREE.Data3DTexture(new Uint8Array(12).fill(255), 1, 3, 1); blank.needsUpdate = true;
  const U = {
    bkVol: { value: blank }, bkLo: { value: new THREE.Vector3() }, bkK: { value: new THREE.Vector3(1, 1, 1) }, bkOff: { value: new THREE.Vector3() },
    bkP: { value: new THREE.Vector4() },   // on, range, reference level, half texel
    bkL: { value: 1 }, bkG: { value: new THREE.Vector3(1, 1, 1) }, bkView: { value: view },
    bkS: { value: new THREE.Vector4() },   // shadow, shadow on characters, indoor, edge fade
  };
  let cur = null, tagged = [];
  const drop = () => {
    for (const l of tagged) l.tag = 0; tagged = [];
    if (cur) cur.tex.dispose();
    U.bkVol.value = blank;
    cur = null; U.bkP.value.x = 0; api.active = false; api.name = null;
  };
  const usable = (env, q) => env?.bake !== false && env?.volume !== false && env?.bounce !== 0 && !env?.baked && q.detail >= 1;

  api.prepare = async (def, root, g) => { const n = usable(def.env, R.q) && gridFor(def.id, def.variant, g.lookId); if (n) load(n); };

  R.extend({
    uniforms: U, head: HEAD, pre: PRE, indirect: INDIRECT, post: view ? POST : '',
    async light(X) {
      drop();
      if (!usable(X.env, X.q) || !X.place) return false;
      const name = gridFor(X.def.id, X.def.variant, X.lookId); if (!name) return false;
      const G = await load(name); if (!G || G.head.indoor !== !!X.indoor) return false;
      const { tags, gain, kept } = matchLamps(G.head, X.lamps);
      // A set rebuilt since its bake keeps live light until it is baked again.
      if (G.head.plan && G.head.plan !== layout(X.def)) return false;
      if (X.q.detail === 3 && G.head.sign > 50) { const k = signature(X.root, THREE) / G.head.sign; if (k < 0.6 || k > 1.6) return false; }
      if (kept < 0.4 && G.head.lamps.length > 3) return false;
      const over = typeof X.env.bake === 'object' ? X.env.bake : {};
      const extra = [].concat(X.env.probes || []).filter(p => p.pos && (p.color || p.power)).map(p => { const c = new THREE.Color(p.color ?? 0xffffff), k = p.power ?? 1; return { p: p.pos, c: [c.r * k, c.g * k, c.b * k], r: p.radius ?? p.range ?? 5 }; });
      const sun = X.sun.power > 0 ? X.sun.c : null, bounce = X.look.bounce ?? 1;
      const windows = [].concat(X.env.windows || []).map(w => ({ p: w.pos || w, c: X.sun.c.map((v, i) => (v * 0.25 + X.ambient[i] * 0.5) * (w.power ?? 1)), r: w.radius ?? 6 })).filter(w => Array.isArray(w.p));
      const lit = X.lamps.filter(l => l.fixed && l.bake && l.k > 0);
      let ref = null;
      try {
        const gc = new THREE.Color(X.look.ground ?? 0x6a5e50);
        const live = liveLight({ def: X.def, place: X.place, indoor: X.indoor, bounce, budget: X.q.lights, ground: [gc.r, gc.g, gc.b], extra: [...extra, ...windows], floor: X.calib?.openFloor, multi: X.calib?.bounceMulti,
          lamps: lit.map(l => ({ p: l.p, c: l.c.map(c => c * l.k), r: l.r, d: l.d, cos: Math.cos(l.angle), cosIn: Math.cos(l.angle * (1 - l.penumbra)) })),
          sun: sun ? { d: X.sun.dir, c: sun } : null, sunVis: X.indoor && sun ? (x, y, z) => G.sunVis[cellAt(G.head, [x, y + 0.25, z])] : null });
        ref = reference(G, live, X.ambient, X.bounce);
      } catch (e) { console.warn('bake:', e.message); }
      const spill = lit.length > X.q.lights ? 0.25 * (1 - X.q.lights / lit.length) + 0.1 : 0;
      const C = compose(G, { amb: X.ambient, sun, sunDir: X.sun.dir, lampGain: gain, bounce, night: X.night, extra, windows, ref, spill, ambSat: X.calib?.ambSat, over });
      const pk = packGrid(G, C), [nx, ny, nz] = G.head.n, S = G.head.size;
      const tex = new THREE.Data3DTexture(pk.bytes, nx, ny * 3, nz);
      tex.format = THREE.RGBAFormat; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.unpackAlignment = 1; tex.needsUpdate = true;
      for (const [i, t] of tags) { const l = X.lamps[i].lamp; l.tag = t; l.tagAt = l.o?.position.clone(); tagged.push(l); }
      const T = { ...TUNE, ...over };
      // How much of the light follows the ambient level, should a scene change it later.
      const share = ref ? clamp01(1 - lum(ref.bounce) / Math.max(1e-4, lum(ref.E))) : 0.7;
      cur = { G, C, tex, amb: [...X.ambient], share, T }; U.bkG.value.set(1, 1, 1);
      U.bkVol.value = tex; U.bkLo.value.fromArray(G.head.lo); U.bkK.value.set(1 / S[0], 1 / S[1], 1 / S[2]);
      U.bkOff.value.set(S[0] / nx, S[1] / ny, S[2] / nz).multiplyScalar(0.6);
      U.bkP.value.set(over.k ?? 1, pk.range, Math.max(0.02, C.level), 0.5 / ny);
      U.bkL.value = T.lamps;
      U.bkS.value.set(T.shadow, T.charShadow, G.head.indoor ? 1 : 0, 0.08);
      api.active = true; api.name = name; api.mean = C.level; api.ref = ref && lum(ref.E);
      return true;
    },
    bound(U2, d) {
      if (!cur) return;
      const g = [0, 1, 2].map(k => 1 + (Math.min(4, Math.max(0, d.amb[k] / Math.max(1e-4, cur.amb[k]))) - 1) * cur.share);
      U.bkG.value.set(g[0], g[1], g[2]);
    },
    at(p, out, near) {
      if (!cur) return;
      const H = cur.G.head;
      if (!H.indoor && (p[0] < H.lo[0] || p[2] < H.lo[2] || p[0] > H.lo[0] + H.size[0] || p[2] > H.lo[2] + H.size[2])) return;
      const i = cellAt(H, p), E = cur.C.E, v = 1 - cur.T.charShadow * (1 - cur.G.agg[i]), g = U.bkG.value.toArray();
      out.ambient = [0, 1, 2].map(k => E[i * 3 + k] * g[k] + near[k] * 0.5 * v);
      out.baked = [E[i * 3], E[i * 3 + 1], E[i * 3 + 2]];
      out.from = [cur.C.D[i * 3], cur.C.D[i * 3 + 1], cur.C.D[i * 3 + 2]];
      if (H.sun.on) { out.sunVis = cur.G.sunVis[i]; if ('vis' in out && out.vis == null) out.vis = out.sunVis; }
    },
    clear: drop,
  });
  // A lamp that is moved during play gives up its baked shadow.
  let tick = 0;
  R.before?.(() => {
    if (!tagged.length || ++tick % 20) return;
    for (const l of tagged) if (l.tag && l.tagAt && l.o.position.distanceToSquared(l.tagAt) > 0.25) l.tag = 0;
  });
  return api;
}
