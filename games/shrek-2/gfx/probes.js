// Loads baked probe grids and feeds them to every lit surface.
import * as THREE from '../vendor/three.module.min.js';
import { GFX_TUNE as K } from './tiers.js';
import { unpack, relight, sample, signature, likeness, pipe } from './baked.js';
import { BAKES } from './bakedata.js';

const u = value => ({ value });
const blank = () => { const t = new THREE.Data3DTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, 1); t.needsUpdate = true; return t; };
const NONE = blank();
export const PROBE_U = {
  s2Vol: u(NONE),
  s2VolA: u(new THREE.Vector4()), // origin, weight
  s2VolB: u(new THREE.Vector4(1, 1, 1, 0)), // 1 / extent, offset along the normal
  s2VolC: u(new THREE.Vector4(1, 1, 1, 0)), // half texel
  s2VolD: u(new THREE.Vector4(1, 0, 1, 0)), // ambient scale, shaping of the key, its gain, local reflections
};

// rgb: light added. a: scale on the surroundings.
export const PROBE_PARS = /* glsl */`
uniform highp sampler3D s2Vol; uniform vec4 s2VolA, s2VolB, s2VolC;
vec4 s2Probe(vec3 w, vec3 n){
  if (s2VolA.w <= 0.) return vec4(0., 0., 0., 1.);
  vec3 q = (w + n * s2VolB.w - s2VolA.xyz) * s2VolB.xyz;
  vec3 e = min(q, 1. - q);
  // fade out past the sides; above and below the edge values hold
  float k = s2VolA.w * smoothstep(-.02, .06, min(e.x, e.z));
  if (k <= 0.) return vec4(0., 0., 0., 1.);
  q = clamp(q, s2VolC.xyz, 1. - s2VolC.xyz); q.z /= 6.;
  vec3 n2 = n * n;
  vec4 s = textureLod(s2Vol, q + vec3(0., 0., (n.x > 0. ? 0. : 1.) / 6.), 0.) * n2.x
         + textureLod(s2Vol, q + vec3(0., 0., (n.y > 0. ? 2. : 3.) / 6.), 0.) * n2.y
         + textureLod(s2Vol, q + vec3(0., 0., (n.z > 0. ? 4. : 5.) / 6.), 0.) * n2.z;
  return mix(vec4(0., 0., 0., 1.), s, k);
}
`;
// per vertex: for dense, finely divided surfaces
export const probeVert = up => up ? 'vS2Vol = s2Probe(vS2W, vec3(0., 1., 0.));' : `{ vec3 bn = objectNormal;
#ifdef USE_INSTANCING
bn = mat3(instanceMatrix) * bn;
#endif
#ifdef USE_SKINNING
bn = mat3(skinMatrix) * bn;
#endif
vS2Vol = s2Probe(vS2W, normalize(mat3(modelMatrix) * bn + vec3(0., 1e-5, 0.))); }`;
export const probeFrag = (vert, char, spec = true) => /* glsl */`
${vert ? 'varying vec4 vS2Vol; uniform vec4 s2VolA;' : PROBE_PARS}
uniform vec4 s2VolD;
vec4 s2Bk = vec4(0., 0., 0., 1.);
#define S2_BAKE_PRE { s2Bk = ${vert ? 'vS2Vol' : 's2Probe(vS2W, inverseTransformDirection(geometryNormal, viewMatrix))'}; ${char ? 's2Bk.a = mix(1., s2Bk.a, .7);' : ''} }
#define S2_BAKE_SUN directLight.color *= mix(1., s2Bk.a * s2VolD.z, s2VolD.y${char ? ' * .5' : ''});
#define S2_BAKE_HOOK { float ba = s2Bk.a * s2VolD.x; iblIrradiance = iblIrradiance * ba + s2Bk.rgb * PI; irradiance *= ba; }
${spec ? '#define S2_BAKE_SPEC { vec3 bl = s2Ambient * (s2Bk.a * s2VolD.x) + s2Bk.rgb; vec3 br = clamp(bl / max(s2Luma(s2Ambient), .02), 0., 2.5); radiance *= mix(vec3(1.), br, s2VolD.w * s2VolA.w); }' : ''}
`;

const key = (id, v) => (v ? `${id}/${v}` : id);
export function bakeFor(id, variant) {
  if (!id) return null;
  const k = key(id, variant);
  if (BAKES[k]) return BAKES[k];
  return BAKES[id] || null;
}

// A set whose materials shape the key light themselves was lit by hand.
export function handLit(stage) {
  if (stage.handLit === undefined && stage.root) {
    let own = false;
    stage.root.traverse(o => { const f = !own && o.isMesh && o.material?.s2?.f; if (f && !f.char && /directDiffuse\s*\*=/.test(f.pre || '')) own = true; });
    stage.handLit = own;
  }
  return !!stage.handLit;
}

export class Probes {
  constructor(T) { this.T = T; this.cache = new Map(); this.cur = null; this.on = true; this.since = 0; this.level = 2; }
  setTier(q) { this.level = q.bake ?? 0; this.direct = q.lampShadows ? K.lampShadowDirect : 1; if (this.cur) this.cur.dirty = true; this.bind(); }

  load(file) {
    let p = this.cache.get(file);
    if (!p) {
      p = this.T.track((async () => {
        if (typeof DecompressionStream === 'undefined') return null;
        const path = `assets/gfx/bake/${file}.bin`;
        const buf = this.T.assets?.buffer ? await this.T.assets.buffer(path) : await fetch(this.T.url(path)).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); });
        const b = new Uint8Array(buf);
        // some servers unpack gzip on the way
        return unpack(b[0] === 0x1f && b[1] === 0x8b ? await pipe(b, new DecompressionStream('gzip')) : b);
      })().catch(e => { console.warn('gfx: baked light', file, e?.message || e); return null; }));
      this.cache.set(file, p);
      // decoded grids are large; keep only the latest few
      if (this.cache.size > 4) this.cache.delete(this.cache.keys().next().value);
    }
    return p;
  }
  // Starts fetching before the stage is built.
  prefetch(def, variant) { const f = this.level && def?.env?.bake !== false && bakeFor(def?.id, variant); if (f) this.load(f); }

  async attach(stage) {
    const f = this.level && stage.root && stage.env.bake !== false && bakeFor(stage.def.id, stage.variant);
    if (!f) return;
    const G = await this.load(f); if (!G) return;
    // a set rebuilt since the bake falls back to live light
    const fit = likeness(G.sig, signature(stage.root, G.box));
    const w = clamp01((fit - K.bakeFitMin) / (K.bakeFitFull - K.bakeFitMin));
    if (w <= 0) { stage.bakeFit = fit; return; }
    const own = handLit(stage);
    G.near = Object.values(stage.def.marks || {}).filter(m => m && m.length >= 3); G.prep = null;
    const [nx, ny, nz] = G.n, vol = new Float32Array(G.count * 24), half = new Uint16Array(vol.length);
    const tex = new THREE.Data3DTexture(half, nx, ny, nz * 6);
    tex.format = THREE.RGBAFormat; tex.type = THREE.HalfFloatType; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.unpackAlignment = 1;
    stage.probes = { G, vol, half, tex, w, fit, own, dirty: true, power: G.power || 0, look: null };
    if (this.stage === stage) this.use(stage);
  }
  use(stage) { this.stage = stage; this.cur = stage?.probes || null; if (this.cur) this.cur.dirty = true; this.bind(); }
  drop(stage) { stage.probes?.tex.dispose(); stage.probes = null; if (this.stage === stage) this.use(null); }

  bind() {
    const c = this.cur;
    if (!c || !this.level || !this.on || !c.look) { PROBE_U.s2VolA.value.w = 0; if (!c) PROBE_U.s2Vol.value = NONE; return; }
    const G = c.G, ext = G.n.map((n, a) => n * G.cell[a]);
    PROBE_U.s2Vol.value = c.tex;
    PROBE_U.s2VolA.value.set(G.o[0] - G.cell[0] / 2, G.o[1] - G.cell[1] / 2, G.o[2] - G.cell[2] / 2, c.w * (c.look.bakeK ?? 1));
    PROBE_U.s2VolB.value.set(1 / ext[0], 1 / ext[1], 1 / ext[2], Math.max(...G.cell) * 0.6);
    PROBE_U.s2VolC.value.set(0.5 / G.n[0], 0.5 / G.n[1], 0.5 / G.n[2], 0);
    const w = PROBE_U.s2VolA.value.w, g = c.vol.gains;
    PROBE_U.s2VolD.value.set(1 + (g.amb - 1) * w, g.key * w, g.keyGain, G.indoor ? K.bakeSpecIn : K.bakeSpec);
  }

  // L: the look. lamps: the pool's lamps. force: relight now.
  update(L, lamps, dt, force) {
    const c = this.cur; if (!c || !this.level) return;
    this.since += dt;
    if (!force && !c.dirty && this.since < Math.max(K.bakeRelightSec, (this.cost || 0) * 0.02)) return;
    this.since = 0;
    let power = 0;
    for (const l of lamps) if (!l.dead && !l.follow && !l.parent && l.visible) power += l.intensity * (0.2126 * l.color.r + 0.7152 * l.color.g + 0.0722 * l.color.b);
    if (!c.marked) { c.marked = true; const b = c.G.box; for (const l of lamps) { const p = l.position; l.baked = !l.follow && !l.parent && !l.fixedGain && !l.def.auto && l.visible && p.x > b[0] && p.x < b[3] && p.z > b[2] && p.z < b[5] && p.y > b[1] - 1 && p.y < b[4] + 4; } }
    if (!c.dirty && c.look === L && Math.abs(power - c.power) <= Math.max(c.power, 1) * 0.08) return;
    c.look = L; c.power = power; c.dirty = false;
    if (c.unseen === undefined) c.unseen = unseen(c.G, lamps, L);
    const t0 = performance.now();
    relight(c.G, L, c.vol, power, c.unseen, c.own, this.direct);
    const v = c.vol, h = c.half, to = THREE.DataUtils.toHalfFloat;
    for (let i = 0; i < v.length; i++) h[i] = to(v[i]);
    this.cost = this.fixed ? 0 : Math.min(40, performance.now() - t0); // ms; long fades relight less often on slow machines
    c.tex.needsUpdate = true;
    this.bind();
  }
  get weight() { return PROBE_U.s2VolA.value.w; }
  // Share of fixed lamps' light left to real lights.
  get live() { const w = this.weight; return w > 0 ? 1 + (this.cur.vol.gains.live - 1) * w : 1; }
  // Surrounding light at a point, or null.
  ambientAt(p, L) {
    const c = this.cur; if (!c?.look || this.weight <= 0) return null;
    const s = sample(c.G, c.vol, p), w = this.weight;
    const r = [0, 1, 2].map(i => L.amb[i] + (L.amb[i] * s[3] * c.vol.gains.amb + s[i] - L.amb[i]) * w * 0.6);
    const y = v => 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2], k = y(r) / Math.max(y(L.amb), 1e-4), lim = Math.min(1.3, Math.max(0.7, k)) / Math.max(k, 1e-4);
    return r.map(v => v * lim);
  }
}
// Average unshadowed lamp light over the occupied part of the grid, in the tracer's units.
function unseen(G, lamps, L) {
  if (!G.lamps || !G.avg?.direct) return 0;
  const [nx, ny, nz] = G.n, n = G.count; let sum = 0, cnt = 0;
  const step = Math.max(1, Math.floor(n / 600));
  for (let i = 0; i < n; i += step) {
    let lit = 0; for (const a of [0, 1, 2, 4, 5]) lit += G.lamps[(a * n + i) * 3 + 1];
    if (lit <= 1e-4) continue;
    const x = G.o[0] + (i % nx) * G.cell[0], y = G.o[1] + (((i / nx) | 0) % ny) * G.cell[1], z = G.o[2] + ((i / (nx * ny)) | 0) * G.cell[2];
    let e = 0, got = 0;
    for (const a of [0, 1, 2, 4, 5]) { const b = (a * n + i) * 3; got += (0.2126 * G.lamps[b] + 0.7152 * G.lamps[b + 1] + 0.0722 * G.lamps[b + 2]) / 5; }
    for (const l of lamps) {
      if (!l.baked || l.spot) continue;
      const dx = l.position.x - x, dy = l.position.y - y, dz = l.position.z - z, r = Math.hypot(dx, dy, dz), R = l.distance * L.lampReach;
      if (r >= R || r < 1e-3) continue;
      const w = 1 - (r / R) ** 2, f = w * w * 1.15 / (r ** l.decay + 0.8) / Math.PI * l.intensity * (0.2126 * l.color.r + 0.7152 * l.color.g + 0.0722 * l.color.b);
      e += f * (Math.abs(dx) + Math.max(dy, 0) + Math.abs(dz)) / r / 5;
    }
    sum += e; cnt += got;
  }
  return cnt > 0 ? G.avg.direct * sum / cnt : 0;
}
const clamp01 = v => Math.min(1, Math.max(0, v));
