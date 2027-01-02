// Builds library materials and extends custom ones.
import * as THREE from '../vendor/three.module.min.js';
import { LIBRARY, KINDS, ALIASES } from './library.js';
import { TEX } from './texdata.js';
import { install, uninstall } from './surface.js';
import { flat, toColor } from './shared.js';

const u = value => ({ value });
const v4 = (x = 0, y = 0, z = 0, w = 0) => u(new THREE.Vector4(x, y, z, w));
const num = (v, d = 0) => (v === undefined || v === null || v === '' ? d : v === true ? 1 : v === false ? 0 : Number.isFinite(+v) ? +v : d);
const srgb8 = v => Math.round(255 * Math.min(1, Math.max(0, v)) ** (1 / 2.2));
const CHAR_KINDS = /^(skin|fur|hair|eye|character)$/;

export const resolveId = id => {
  if (typeof id !== 'string') return null;
  if (LIBRARY[id]) return id;
  const k = id.toLowerCase().replace(/^lib_/, '').split(/__|\./)[0];
  return LIBRARY[k] ? k : ALIASES[k] || null;
};

export class Materials {
  constructor(T, q) {
    this.T = T; this.q = q; this.cache = new Map(); this.sets = new Map(); this.custom = new Set(); this.warned = new Set();
    this.flatN = flat(128, 128, 255); this.flatM = flat(255, 128, 255);
  }

  // ------------------------------------------------------------ texture sets
  set(name) {
    let S = this.sets.get(name);
    const info = TEX[name];
    if (S) { for (const e of S.files) this.T.touch(e); return S; }
    S = { name, info, files: [], users: new Set(), c: flat(...info.avg.map(srgb8), 255, true), n: this.flatN, m: this.flatM, ready: null };
    this.sets.set(name, S);
    const maps = this.q.detail > 0, max = this.q.texSize;
    const get = (e, k, o) => { const f = `tex/${name}${e}.webp`; S.files.push(f); return this.T.load(f, { max, ...o }).then(t => { S[k] = t; for (const fn of S.users) fn(S); }, () => {}); };
    S.ready = Promise.all([get('', 'c', { srgb: true }), maps && get('_n', 'n'), maps && get('_m', 'm')]);
    return S;
  }
  // Calls fn(set) now and whenever one of its maps arrives.
  use(name, fn, owner) { const S = this.set(name); fn.owner = owner; S.users.add(fn); fn(S); return S; }
  release(owner) { for (const S of this.sets.values()) for (const fn of S.users) if (fn.owner === owner) S.users.delete(fn); }
  load(ids) { return Promise.all([].concat(ids || []).map(id => resolveId(id)).filter(Boolean).map(id => this.set(LIBRARY[id].tex).ready)); }

  // ------------------------------------------------------------ library
  material(id, p = {}) {
    p = p || {};
    let key = resolveId(id);
    if (!key) { if (!this.warned.has(id)) { this.warned.add(id); console.warn(`gfx: unknown material "${id}"`); } key = 'plaster'; p = { tint: '#8c8478', ...p }; }
    const ck = key + stable(p);
    let m = this.cache.get(ck);
    if (m) { this.set(LIBRARY[key].tex); return m; }
    m = this.build(key, p);
    this.cache.set(ck, m);
    return m;
  }

  build(id, p) {
    const L = LIBRARY[id], info = TEX[L.tex], q = this.q;
    const avg = new THREE.Color().setRGB(...info.avg);
    const tint = p.tint ?? p.color;
    const base = tint !== undefined && tint !== null && tint !== '' ? toColor(tint) : L.color ? toColor(L.color) : avg.clone();
    const recol = tint !== undefined && tint !== null && tint !== '' || !!L.color;
    const scale = num(p.scale, 1) || 1, size = L.size * scale;
    const rough = num(p.rough ?? p.roughness, L.rough), metal = num(p.metal ?? p.metalness, L.metal || 0);
    const sp = L.special;
    const m = new THREE.MeshStandardMaterial({ color: base, roughness: rough, metalness: metal });
    m.name = 'lib_' + id;
    m.userData = { lib: id, kind: L.kind, params: p };
    const opacity = num(p.opacity, L.opacity ?? 1);
    if (opacity < 1) { m.transparent = true; m.opacity = opacity; m.depthWrite = sp === 'water'; }
    if (p.side === 'double' || p.double || p.side === 2 || sp === 'glass' || sp === 'stained') m.side = THREE.DoubleSide;
    if (p.vertexColors) m.vertexColors = true;

    const glow = num(p.glow, p.emissive !== undefined ? 2 : L.glow || 0);
    if (p.emissive !== undefined && p.emissive !== null && p.emissive !== false) m.emissive.copy(p.emissive === true ? base : toColor(p.emissive));
    else if (glow > 0) m.emissive.copy(sp === 'lava' || sp === 'stained' ? (tint ? base : new THREE.Color(1, 1, 1)) : base);
    m.emissiveIntensity = glow;

    const pom = num(p.pom, (L.pom || 0) * Math.min(scale, 2));
    const moss = num(p.moss, L.moss || 0), sss = num(p.sss, L.sss || 0);
    const maps = q.detail > 0;
    const steps = maps && q.pom && pom >= (q.level >= 3 ? 0.004 : 0.012) ? (pom < 0.012 ? Math.max(6, q.pom >> 1) : q.pom) : 0;
    const seam = num(p.seam, L.seam || 0);
    const f = {
      lib: 1, detail: q.detail, maps: maps ? 1 : 0, form: maps && !p.noEdges ? 1 : 0, pom: steps, pomShadow: steps && pom >= 0.01 ? q.pomShadow : 0, pomRange: steps ? q.pomRange : 0,
      clip: steps && q.clip && pom >= 0.012 && p.clip !== false && L.kind !== 'ground' ? 1 : 0,
      tile: L.tile && q.detail > 1 && p.tile !== false ? 1 : 0, moss: moss > 0 ? 1 : 0, seam: seam > 0 ? 1 : 0,
      sss: sss > 0 ? 1 : 0, sheen: L.sheen && q.detail > 0 ? 1 : 0, coat: L.coat && q.detail > 0 ? 1 : 0, aniso: L.aniso && q.detail > 1 ? 1 : 0,
      sparkle: L.sparkle && q.detail > 1 ? 1 : 0, glass: (sp === 'glass' || sp === 'water') && opacity < 1 ? 1 : 0, water: sp === 'water' ? 1 : 0,
      lava: sp === 'lava' ? 1 : 0, stained: sp === 'stained' ? 1 : 0, sway: p.sway ? 1 : 0,
    };
    if (sp === 'water' || sp === 'mirror' || sp === 'glow') { f.form = 0; }
    const plain = sp === 'glass' || sp === 'mirror' || sp === 'glow' || sp === 'water';
    const sssC = L.sssColor ? toColor(L.sssColor) : base.clone().lerp(new THREE.Color(1, 0.8, 0.6), 0.35);
    sssC.multiplyScalar(1 / Math.max(sssC.r, sssC.g, sssC.b, 0.01));
    const accent = p.accent !== undefined ? toColor(p.accent) : base.clone().lerp(new THREE.Color(1, 0.75, 0.4), 0.35).multiplyScalar(1.25);
    const uni = {
      s2A: v4(1 / size, pom, num(p.normal ?? p.bump, L.nrm ?? 1), info.px),
      s2B: v4(plain ? 0 : num(p.wear, L.wear || 0), plain ? num(p.grime, 0) : num(p.grime, L.grime || 0), moss, num(p.wet, L.wet || 0)),
      s2C: v4(num(p.macro, L.macro || 0), (L.rv ?? 0.1) * (info.rs <= 0.081 ? 0.6 : 1), recol ? (L.keep ?? 0.3) : 1, L.accent ? num(p.accentMix, p.accent !== undefined ? 1 : L.accent) : 0),
      s2D: v4(seam / size, L.sparkle || 0, info.h, 0),
      s2E: v4(metal > 0.5 ? 1 : 0, f.clip, 0, sp === 'glow' ? 0 : 0.6),
      s2Avg: u(avg), s2Chip: u(L.chip ? toColor(L.chip) : new THREE.Color(-1, -1, -1)), s2Accent: u(accent),
      s2Mask: u(this.flatM),
      ...this.lightUniforms({ sss, sssC, sheen: L.sheen || 0, coat: L.coat || 0, kind: L.kind, aniso: L.aniso || 0, rim: num(p.rim, 1) }),
    };
    if (f.sway) uni.s2Sway = swayUniform(p.sway);
    if (moss > 0) { uni.s2Moss = u(null); this.use('moss', (S, _, un = uni) => { un.s2Moss.value = S.c; }, m); }
    this.use(L.tex, (S, mm = m, un = uni) => { mm.map = S.c; if (maps) { mm.normalMap = S.n; un.s2Mask.value = S.m; } }, m);
    install(m, clean(f), uni);
    m.userData.pom = steps ? pom : 0;
    return m;
  }

  lightUniforms({ sss = 0, sssC, sheen = 0, coat = 0, kind = '', aniso = 0, rim = 1, fill = 1, thin, bounce = 1 }) {
    const tr = thin ?? ({ foliage: 1, cloth: 0.6, skin: 0.5, food: 0.35, wax: 0.6, fur: 0.3, hair: 0.4, glass: 0.5 }[kind] ?? 0.15);
    return { s2L: v4(sss, sheen, coat, rim), s2L2: v4(fill, tr, bounce, aniso), s2SssC: u(sssC || new THREE.Color(1, 0.75, 0.6)) };
  }

  // ------------------------------------------------------------ custom materials
  shade(m, p = {}) {
    if (!m || !m.isMeshStandardMaterial) return m;
    if (m.userData.lib && m.s2) return m;
    if (p && Object.keys(p).length) Object.assign(m.userData, p);
    const d = m.userData;
    if (d.noshade) return m;
    if (m.s2) { if (!p || !Object.keys(p).length) return m; uninstall(m); }
    const q = this.q, kind = d.kind || '', K = KINDS[kind] || {};
    const char = !!d.character || CHAR_KINDS.test(kind);
    const sss = num(d.sss, K.sss || 0), sheen = num(d.sheen, m.sheen > 0 ? 0 : K.sheen || 0), coat = num(d.coat, 0);
    const sssC = toColor(d.sssColor || K.sssColor || '#ffc8a0');
    const light = this.lightUniforms({ sss, sssC, sheen, coat, kind, rim: num(d.rim, 1), fill: num(d.fill, 1), thin: d.thin !== undefined ? num(d.thin) : undefined, bounce: num(d.bounce, 1) });
    const f = { sss: sss > 0 ? 1 : 0, sheen: sheen > 0 && q.detail > 0 ? 1 : 0, coat: coat > 0 && q.detail > 0 ? 1 : 0, char: char ? 1 : 0, sway: d.sway ? 1 : 0 };
    const uni = { ...light };
    if (f.sway) uni.s2Sway = swayUniform(d.sway);
    const pom = m.normalMap ? num(d.pom, 0) : 0;
    const hinted = kind || ['wear', 'grime', 'moss', 'wet', 'macro'].some(k => d[k] !== undefined);
    if (char || d.lite || (!pom && !hinted && (m.transparent || q.detail === 0)) || m.transmission > 0) {
      install(m, clean({ ...f, lite: 1 }), uni);
      this.custom.add(m); return m;
    }
    const moss = num(d.moss, 0);
    const steps = pom > 0 && q.pom ? q.pom : 0;
    const img = m.normalMap?.image, px = img?.width || 1024;
    Object.assign(f, {
      detail: q.detail, form: q.detail > 0 && !d.noEdges ? 1 : 0, nmap: m.normalMap ? 1 : 0, cmap: !m.normalMap && m.map ? 1 : 0,
      pom: steps, pomShadow: steps ? q.pomShadow : 0, pomRange: steps ? q.pomRange : 0,
      clip: steps && q.clip && pom >= 0.01 && d.clip !== false && !m.transparent && !(m.alphaTest > 0) ? 1 : 0, moss: moss > 0 ? 1 : 0,
      keepNormal: m.normalMap && m.normalMapType === THREE.ObjectSpaceNormalMap || (!m.normalMap && m.bumpMap) ? 1 : 0,
    });
    const def = hinted ? K : { wear: 0.2, grime: 0.15, macro: 0.1 };
    Object.assign(uni, {
      s2A: v4(1, pom, 1, px),
      s2B: v4(num(d.wear, def.wear || 0), num(d.grime, def.grime || 0), moss, num(d.wet, 0)),
      s2C: v4(num(d.macro, def.macro || 0), 0, 1, 0), s2D: v4(0, 0, 0.8, 0),
      s2E: v4(kind === 'metal' || m.metalness > 0.5 ? 1 : 0, f.clip, d.flipY || (m.normalMap && !m.normalMap.flipY) ? 1 : 0, 0),
      s2Avg: u(new THREE.Color(1, 1, 1)), s2Chip: u(d.chip ? toColor(d.chip) : new THREE.Color(-1, -1, -1)), s2Accent: u(new THREE.Color()),
    });
    if (moss > 0) { uni.s2Moss = u(null); this.use('moss', (S, _, un = uni) => { un.s2Moss.value = S.c; }, m); }
    install(m, clean(f), uni);
    this.custom.add(m);
    return m;
  }

  // An independent copy that keeps its surface treatment.
  clone(m) {
    const c = m.clone();
    if (!m.s2) return c;
    const uni = {};
    for (const k in m.s2.uni) { const v = m.s2.uni[k].value; uni[k] = { value: v && v.clone && !v.isTexture && !Array.isArray(v) ? v.clone() : v }; }
    for (const S of this.sets.values()) for (const fn of [...S.users]) if (fn.owner === m) { const g = S2 => fn(S2, c, uni); g.owner = c; S.users.add(g); }
    if (m.s2.prev) { c.onBeforeCompile = m.s2.prev; const pk = m.s2.prevKey; c.customProgramCacheKey = () => pk; }
    return install(c, { ...m.s2.f }, uni);
  }

  // Light-only treatment for figures that did not ask for anything themselves.
  character(m) {
    if (!m || !m.isMeshStandardMaterial || m.s2 || m.userData.noshade || m.userData.lib) return m;
    if (m.transparent && m.blending !== THREE.NormalBlending) return m;
    return this.shade(m, { character: true });
  }
}

function swayUniform(s) {
  const o = typeof s === 'object' ? s : { amount: num(s, 1) };
  return v4(0.04 * num(o.amount, 1), num(o.base, 0), 0.02 * num(o.flutter, 1), 0);
}
const stable = p => JSON.stringify(p, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) && !v.isColor ? Object.fromEntries(Object.keys(v).sort().map(n => [n, v[n]])) : v));
function clean(f) { for (const k in f) if (!f[k]) delete f[k]; return f; }
export { num };
