// Loads a set built and lit offline by tests/spaceballs/stage/ and joins it to the renderer.
import * as THREE from '../gfx/three.js';
import { U as GU, MIRROR, settings, noiseTexture } from '../gfx/materials.js';
import { loadPack, fetchAsset, decodeImage, freeImage } from './assets.js';
import { decodeGeo, decodeLight, decodeSH } from './codec.js';
import { buildBank, trimBlobs } from './textures.js';
import { Batcher, surfaces } from './batch.js';
import { stageMaterial, MAXO, MAXF } from './shader.js';
import { Probes, LEVELS } from './probes.js';
import { BUILT } from './built.js';
import { flames } from './glow.js';

export const fileOf = (id, v) => (v && BUILT.has(`${id}-${v}`) ? `${id}-${v}` : id);

// What each tier spends on a set.
export const BUDGET = {
  min: { size: 128, data: 0, mb: 8, aniso: 1, lod: 2, maxLod: 0, probe: 0, probes: 0, occ: 0, lm: 512, lite: true },
  low: { size: 512, data: 0.5, mb: 40, aniso: 2, lod: 1, maxLod: 1, probe: 128, probes: 1, occ: 2, lm: 1024, nowear: true, shells: 4 },
  medium: { size: 512, data: 1, mb: 80, aniso: 4, lod: 0, maxLod: 2, probe: 256, probes: 2, occ: 4, lm: 2048, pom: 10, shells: 8 },
  high: { size: 1024, data: 0.5, mb: 220, aniso: 8, lod: 0, maxLod: 3, probe: 512, probes: 4, occ: 6, lm: 4096, pom: 20, a2c: true, shells: 12 },
  ultra: { size: 1024, data: 1, mb: 360, aniso: 16, lod: 0, maxLod: 3, probe: 512, probes: 4, occ: 6, lm: 4096, pom: 32, a2c: true, shells: 16 },
};

const pieces = new Map();
function piece(name) {
  if (!pieces.has(name)) pieces.set(name, loadPack(`kit/${name}.bin`).then(pk => { const g = decodeGeo(pk, pk.meta); g.names = Object.keys(pk.meta.tex); return g; }).catch(e => { pieces.delete(name); throw e; }));
  return pieces.get(name);
}

async function image(path, { srgb = false, max = 0, repeat = false, mips = false } = {}) {
  const img = await decodeImage(await fetchAsset(path), max);
  const t = new THREE.Texture(img); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.generateMipmaps = mips; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true; return t;
}
let grimeTex;
const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
const v4s = (n, w = 0) => Array.from({ length: n }, () => new THREE.Vector4(w, w, w, w));
const NONE = {};

// Irradiance volume: what light reaches any point of the set.
export class Volume {
  constructor(v, pk) { Object.assign(this, { lo: v.lo, hi: v.hi, n: v.n }); this.ind = decodeSH(pk, v.ind); this.dir = decodeSH(pk, v.dir); }
  at(src, x, y, z, out, o = 0) {
    const { lo, hi, n } = this, f = [x, y, z].map((p, i) => Math.max(0, Math.min(n[i] - 1.001, (p - lo[i]) / (hi[i] - lo[i]) * n[i] - 0.5)));
    const i0 = f.map(Math.floor), t = f.map((p, i) => p - i0[i]); out.fill(0, o, o + 12); let sun = 0;
    for (let c = 0; c < 8; c++) {
      const a = c & 1, b = (c >> 1) & 1, d = c >> 2, w = (a ? t[0] : 1 - t[0]) * (b ? t[1] : 1 - t[1]) * (d ? t[2] : 1 - t[2]);
      const k = ((i0[2] + d) * n[1] + i0[1] + b) * n[0] + i0[0] + a;
      for (let j = 0; j < 12; j++) out[o + j] += src.sh[k * 12 + j] * w;
      if (src.S) sun += src.S[k] * w;
    }
    return sun;
  }
}

export async function loadStage(B, id, o = {}) {
  const R = B.R, file = fileOf(id, o.variant ?? B.variant), tier = BUDGET[R.level] ? R.level : 'high', Q = { ...BUDGET[tier] };
  const lpk = await loadPack(`set/${file}.lit.bin`), L = lpk.meta;
  const opt = (on, suf, op) => (on ? image(`set/${file}_${suf}.webp`, op) : null);
  if (!Q.lite && !Q.nowear) grimeTex ||= image('grime.webp', { repeat: true, mips: true });
  const [gpk, lm, ld, ls, grime] = await Promise.all([loadPack(`set/${L.geo}.bin`), opt(L.lm, 'lm', { max: Q.lm }), opt(L.lm && !Q.lite, 'ld'), opt(L.ls, 'ls', { max: Q.lm }), !Q.lite && !Q.nowear ? grimeTex : null]);
  const G = gpk.meta, kit = await Promise.all(G.kit.map(piece));
  for (const k of pieces.keys()) if (!G.kit.includes(k)) pieces.delete(k);
  const table = { ...G.tex }; for (const k of kit) Object.assign(table, k.m.tex);
  const bank = await buildBank(R.r, table, { ...Q, aniso: Math.min(Q.aniso, R.r.capabilities.getMaxAnisotropy()) });
  trimBlobs(Q.lite || tier === 'low' ? 40 : 120);
  const look = { ...(L.meta.look || {}), ...(o.look || {}) };
  const W = new Stage(B, id, file, L, G, Q, bank, look);
  W.tex = [lm, ld, ls].filter(Boolean); W.vol = new Volume(L.vol, lpk);
  const u = W.u, sun = L.sun;
  Object.assign(u, MIRROR, {
    tAlb: { value: bank.alb }, tDat: { value: bank.dat || bank.alb }, tPar: { value: bank.params }, tLM: { value: lm || black }, tLD: { value: ld || black }, tLS: { value: ls || black },
    tNoise: { value: noiseTexture() }, tGrime: { value: grime || black }, stTime: GU.uTime, stWash: GU.uWash || { value: new THREE.Color(0, 0, 0) }, stKeyV: GU.uSunV,
    stBake: { value: new THREE.Vector3(1, 1, 1) }, stWet: { value: look.wet || 0 }, stEmit: { value: (L.emit ?? 1) * (look.emit ?? 1) }, stWind: { value: look.wind ?? 1 }, stFlash: { value: 1 }, stExtra: { value: look.extra ?? 0 },
    stSunD: { value: new THREE.Vector3(...(sun?.d || [0, 1, 0])) }, stSunC: { value: new THREE.Vector3(...(sun?.c || [0, 0, 0])) },
    stWear: { value: new THREE.Vector4(look.wear ?? 0.5, look.grime ?? 0.3, look.imp ?? 0.6, look.ground ?? 0) },
    stMisc: { value: new THREE.Vector4(look.spec ?? 1, look.bspec ?? 0.5, 0, 1) },
    stLive: { value: new THREE.Vector4(look.key ?? (sun ? 1 : 0), look.shadow ?? 0.4, look.live ?? 0.5, look.fx ?? 1) },
    stFire: { value: new THREE.Vector4(look.fire || 0, look.fireScale ?? 0.08, look.fireSpeed ?? 1, look.amb ?? 0) },
    stOcc: { value: v4s(MAXO) }, stNO: { value: 0 }, stFx: { value: v4s(MAXF) }, stNF: { value: 0 }, stChan: { value: v4s(8, 1) },
  });
  W.chan = u.stChan.value; W.emit0 = u.stEmit.value; W.gain = look.bake ?? 1; W.tint.setRGB(...(look.tint || [1, 1, 1]));
  const probes = (L.meta.probes || []).slice(0, Q.probes);
  if (Q.probe && probes.length) { W.probes = new Probes(R.r, probes.length, Q.probe, R.floatOK ? THREE.HalfFloatType : THREE.UnsignedByteType); probes.forEach((p, i) => W.probes.place(i, p)); Object.assign(u, W.probes.u); W.probeList = probes; }
  else Object.assign(u, { tProbe: { value: black }, uProbeL: { value: v4s(LEVELS) }, uProbeA: { value: new THREE.Vector4(1, 1, 1, 0) }, uProbeP: { value: v4s(4) }, uProbeLo: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, uProbeHi: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) } });

  const names = Object.keys(G.tex), mq = { ...Q, sun: !!sun, a2c: Q.a2c && !!R.q.msaa, albedo: meanAlbedo(G.lm || G.vl) };
  mq.tri = [G.lm, G.vl, ...kit.map(k => k.m)].some(m => m?.surfs.some(s => s[7] === 24));
  const material = (kind, lit, pom) => { const k = `${kind}|${lit}|${pom}`; if (!W.mats.has(k)) W.mats.set(k, stageMaterial(kind, lit, u, { ...mq, pom: pom ? Q.pom : 0 })); return W.mats.get(k); };
  const Bt = new Batcher(L.meta.chunk || 0); Bt.shells = Q.shells || 0;
  let decals = 0;
  const count = S => { for (const s of S) if (s.kind === 'decal') decals++; return S; };
  if (G.lm) { const g = decodeGeo(gpk, G.lm); Bt.add(g, count(surfaces(g, names, bank)), g.I, 'lm', { pom: !!Q.pom }); }
  const sl = Q.maxLod >= 2 ? 0 : Q.maxLod === 1 ? 1 : 2, pickI = g => g.lods[Math.min(sl, g.lods.length - 1)];
  if (G.vl) { const g = decodeGeo(gpk, G.vl); Bt.add(g, count(surfaces(g, names, bank)), pickI(g), 'vl', { light: { ...decodeLight(lpk, L.vl), off: 0 } }); }
  if (G.nl) { const g = decodeGeo(gpk, G.nl); Bt.add(g, surfaces(g, names, bank), pickI(g), 'nl'); }
  const inst = G.inst[1] ? gpk.f32(G.inst) : new Float32Array(0), IS = decodeLight(lpk, L.is), IP = decodeSH(lpk, L.ip);
  const ksurf = kit.map(g => count(surfaces(g, g.names, bank))), klists = new Map(), ksplit = new Batcher(0);
  let so = 0, po = 0;
  for (let i = 0; i < inst.length / 13; i++) {
    const ki = inst[i * 13], g = kit[ki], M = inst.subarray(i * 13 + 1, i * 13 + 13), x = G.ix[i] || {};
    let light;
    if (L.ik[i] === 's') { light = { E: IS.E, D: IS.D, S: IS.S, off: so }; so += g.m.np; }
    else { light = { sh: IP.sh.subarray(po * 12, po * 12 + 12), sun: IP.S ? IP.S[po] : 1 }; po++; }
    if ((x.lod || 0) > Q.maxLod) continue;
    if (x.thin && Q.maxLod < 2 && i % x.thin) continue;
    const lod = Math.min(g.lods.length - 1, Q.lod + (x.far ? 1 : 0)), key = ki * 4 + lod;
    if (!klists.has(key)) klists.set(key, ksplit.split(g, ksurf[ki], g.lods[lod]));
    Bt.add(g, ksurf[ki], g.lods[lod], 'vl', { M, light, tint: x.tint, glow: x.glow, grp: x.g || 0, at: [M[3], M[11]], lists: klists.get(key) });
  }
  // A free copy of a piece used in this set, lit by the light that reaches `at`.
  W.loose = (name, at, k = 1, tint) => {
    const ki = G.kit.indexOf(name); if (ki < 0) return null;
    const g = kit[ki], sh = new Float32Array(12); W.vol.at(W.vol.ind, at.x, at.y, at.z, _a); W.vol.at(W.vol.dir, at.x, at.y, at.z, _b);
    for (let i = 0; i < 12; i++) sh[i] = (_a[i] + _b[i]) * k;
    const b = new Batcher(0); b.add(g, ksurf[ki], g.lods[Math.min(Q.lod, g.lods.length - 1)], 'vl', { light: { sh, sun: 1 }, tint });
    const root = new THREE.Group(); for (const m of b.build(material)) { m.castShadow = true; m.userData.bake = false; root.add(m); }
    root.userData.dispose = () => root.children.forEach(m => m.geometry.dispose());
    return root;
  };
  const cast = !!sun && look.cast !== false;
  for (const m of Bt.build(material)) {
    W.tris += m.geometry.index.count / 3;
    const k = m.userData.kind; m.castShadow = cast && (k === 'opaque' || k === 'cut' || k === 'leaf');
    if (m.userData.grp) { m.userData.bake = false; W.part(G.groups[m.userData.grp - 1]).userData.inner.add(m); } else W.static.add(m);
  }
  for (const n of G.groups || []) W.part(n);
  for (const n of L.meta.hide || []) W.show(n, false);
  B.stats.decals = (B.stats.decals || 0) + decals; B.stats.clutter += inst.length / 13 + (L.meta.clutter || 0); B.stats.models += inst.length / 13;
  B.root.add(W.group);
  W.join(o);
  return W;
}

// Rough mean colour of a set's surfaces, for an outside baker. Tints are scaled up against mid-grey layers.
function meanAlbedo(m) {
  const c = [0, 0, 0], l = m?.surfs || []; if (!l.length) return [0.2, 0.2, 0.2];
  for (const s of l) for (let i = 0; i < 3; i++) c[i] += Math.min(0.8, s[i + 1] * 0.4) / l.length;
  return c;
}

const _a = new Float32Array(12), _b = new Float32Array(12);

export class Stage {
  constructor(B, id, file, L, G, Q, bank, look) {
    Object.assign(this, { B, R: B.R, V: B.V, id, file, L, G, Q, bank, look, meta: L.meta, keys: L.keys || [] });
    this.u = {}; this.group = new THREE.Group(); this.static = new THREE.Group(); this.group.add(this.static);
    this.P = {}; this.mats = new Map(); this.lamps = []; this.tris = 0; this.t = 0; this.tint = new THREE.Color(1, 1, 1); this.level = 1;
  }
  // A moving part: a group at the pivot it was modelled about.
  part(name) {
    if (this.P[name]) return this.P[name];
    const [x, y, z, ry] = this.meta.pivots?.[name] || [0, 0, 0, 0], p = new THREE.Group(), inner = new THREE.Group();
    p.position.set(x, y, z); p.rotation.y = ry; p.updateMatrix(); inner.matrix.copy(p.matrix).invert(); inner.matrixAutoUpdate = false;
    p.add(inner); p.userData = { inner, home: p.position.clone(), ry }; this.group.add(p);
    return (this.P[name] = p);
  }
  move(name, x = 0, y = 0, z = 0) { const p = this.part(name), h = p.userData.home; p.position.set(h.x + x, h.y + y, h.z + z); return p; }
  // Move a part in its own frame.
  slide(name, x = 0, y = 0, z = 0) { const a = this.part(name).userData.ry, c = Math.cos(a), s = Math.sin(a); return this.move(name, x * c + z * s, y, -x * s + z * c); }
  show(name, on) { if (this.P[name]) this.P[name].visible = !!on; }
  st(g, id) { return g.props.get(id)?.st || NONE; }
  // Hand the parts modelled for a set prop to that prop. `names` default to the prop's own name and `name.*`.
  // update(dt, p, parts, V) runs each frame. Parts return to the set when the prop goes.
  prop(id, update, names) {
    names ||= Object.keys(this.P).filter(n => n === id || n.startsWith(id + '.'));
    return (V, p) => {
      const root = new THREE.Group(), parts = {}, at = this.B.def.props[id].at, ry = at[3] || 0;
      const inv = new THREE.Matrix4().makeRotationY(ry).setPosition(at[0], at[1], at[2]).invert();
      for (const n of names) {
        const q = this.part(n), h = q.userData.home; q.position.copy(h).applyMatrix4(inv); q.rotation.set(0, q.userData.ry - ry, 0); q.scale.set(1, 1, 1); q.visible = true;
        q.userData.rest = q.position.clone(); root.add(q); parts[n === id ? 'main' : n.slice(id.length + 1)] = q;
      }
      const up = (dt, pp) => update?.(dt, pp, parts, V, root);
      up(0, p);
      return { root, update: up, dispose: () => { for (const n of names) { const q = this.P[n]; if (q.parent !== root) continue; q.position.copy(q.userData.home); q.rotation.set(0, q.userData.ry, 0); q.scale.set(1, 1, 1); q.visible = false; this.group.add(q); } } };
    };
  }
  // Glow channel 0..7: brightness and an optional tint.
  glow(i, k, r = 1, g = 1, b = 1) { this.chan[i].set(r, g, b, k); }
  // Mean irradiance arriving at a point.
  lightAt(pos, out = new THREE.Color()) {
    this.vol.at(this.vol.ind, pos.x, pos.y, pos.z, _a); this.vol.at(this.vol.dir, pos.x, pos.y, pos.z, _b);
    const k = this.u.stBake.value; return out.setRGB((_a[0] + _b[0]) * k.x, (_a[1] + _b[1]) * k.y, (_a[2] + _b[2]) * k.z);
  }

  join(o) {
    const B = this.B, look = this.look;
    // live lamps for the people in the set
    let lamps = this.meta.lamps || [];
    if (!lamps.length) lamps = this.keys.slice(0, 8).map(k => { const m = Math.max(...k.c, 1e-4); return { p: k.p, c: k.c.map(v => v / m), i: Math.min(24, m * 1.5), r: Math.min(20, k.r), flick: k.flick }; });
    for (const l of lamps) {
      const c = new THREE.Color(l.c[0], l.c[1], l.c[2]), { p, c: _, i, r, flick, ...rest } = l;
      const L = B.light(p[0], p[1], p[2], c.getHex(), i * (look.lamp ?? 1), r, !!flick, { own: true, ...rest });
      L.i0 = L.i; L.c0 = L.color; this.lamps.push(L);
    }
    // the strongest sources the bake used, in the form the renderer's own baker reads
    this.sources = this.keys.map(k => {
      const m = Math.max(...k.c, 1e-4), s = { pos: new THREE.Vector3(...k.p), color: new THREE.Color(k.c[0] / m, k.c[1] / m, k.c[2] / m).getHex(), i: m, range: k.r, bake: 'only', own: true };
      if (k.d) s.dir = k.d;
      if (k.k) s.cone = Math.round(Math.acos(Math.max(-1, Math.min(1, k.k[0]))) * 360 / Math.PI);
      if (k.u) { s.to = [k.p[0] + k.u[0], k.p[1] + k.u[1], k.p[2] + k.u[2]]; s.pos.set(k.p[0] - k.u[0], k.p[1] - k.u[1], k.p[2] - k.u[2]); }
      if (k.a) s.size = k.a / 2;
      if (k.name) s.name = k.name;
      return s;
    });
    // declared for the renderer's baker and shot rig, scaled so that together they weigh about as much as the live lamps
    const live = this.lamps.reduce((n, l) => n + l.i, 0), all = this.sources.reduce((n, s) => n + s.i, 0), sk = (look.sources ?? 0.6) * live / Math.max(all, 1e-3);
    for (const s of this.sources) s.i *= sk;
    if (sk > 0 && this.R.sources) for (const { pos, color, i, range, ...rest } of this.sources) B.light(pos.x, pos.y, pos.z, color, i, Math.min(range, 16), false, rest);
    const lit = { corners: 0, fall: 0, pools: 0, tame: 0, fresh: true, surf: [1, 1, 1], surfSat: 1, ...(look.lit || {}), ...(o.lit || {}) };
    if (look.box) lit.box = look.box;
    B.lighting(lit);
    // standing effects and candle flames
    if (this.meta.emit?.length) {
      const keep = this.Q.lite ? 2 : 1;
      B.flames = [...(B.flames || []), ...this.meta.emit.filter((e, i) => i % keep === 0 || e.keep)];
    }
    if (this.meta.flames?.length) { this.flames = flames(this.meta.flames, look.flame ?? 1); this.group.add(this.flames); }
    if (look.floor) B.floorC = new THREE.Color(look.floor);
    if (look.refl && settings.mirror) B.refl = { y: look.refl.y || 0, k: look.refl.k ?? 0.8, blur: look.refl.blur ?? 0.5, hide: [] };
    // What the renderer may ask of a set that carries its own light.
    B.baked = { stage: this, keys: this.keys, sources: this.sources, lamps: this.lamps, sun: this.L.sun || null, sample: (p, out) => this.lightAt(p, out), uniforms: this.u };
    // live effect lights are chosen inside R.render, so read them just before the first surface draws
    for (const m of this.static.children) if (m.userData.kind === 'opaque') m.onBeforeRender = () => this.sync();
    const drop = B.dispose.bind(B); B.dispose = () => { this.dispose(); drop(); };
    this.apply();
  }
  sync() {
    const R = this.R, f = R.r.info.render.frame; if (f === this.frame) return; this.frame = f;
    let n = 0; const F = this.u.stFx.value;
    for (const l of R.pool || []) {
      if (l.intensity <= 0 || n >= MAXF) continue;
      let own = false; for (const m of this.lamps) if (m.pos.distanceToSquared(l.position) < 1e-4) { own = true; break; }
      if (!own) F[n++].set(l.position.x, l.position.y, l.position.z, 1);
    }
    this.u.stNF.value = n;
  }
  apply() {
    const R = this.R, k = this.gain * this.level * (R.dim ?? 1);
    this.u.stBake.value.set(this.tint.r * k, this.tint.g * k, this.tint.b * k);
  }
  capture() {
    if (!this.probes || this.captured) return;
    this.captured = true;
    const R = this.R, r = R.r, sc = new THREE.Scene(), parent = this.group.parent, hidden = [];
    const mk = MIRROR.uMirror.value.x; MIRROR.uMirror.value.x = 0;
    const bake = this.u.stBake.value.clone(); this.u.stBake.value.setScalar(this.gain);
    const t = this.u.tProbe.value; this.u.uProbeA.value.w = 0; this.u.tProbe.value = black;
    const auto = r.autoClear, cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
    r.autoClear = true; r.setClearColor(this.look.clear ?? 0x000000, 1);
    sc.add(this.group);
    // parts lent to props belong in the reflection too
    const lent = [];
    for (const p of Object.values(this.P)) if (p.parent !== this.group && p.parent) { lent.push([p, p.parent, p.position.clone(), p.quaternion.clone()]); sc.add(p); p.position.copy(p.userData.home); p.rotation.set(0, p.userData.ry, 0); }
    for (const x of this.noProbe || []) if (x.visible) { x.visible = false; hidden.push(x); }
    const sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    this.probeList.forEach((p, i) => this.probes.capture(i, sc));
    r.shadowMap.autoUpdate = sh;
    for (const [p, par, pos, q] of lent) { par.add(p); p.position.copy(pos); p.quaternion.copy(q); }
    for (const x of hidden) x.visible = true;
    parent.add(this.group);
    r.autoClear = auto; r.setClearColor(cc, ca);
    this.u.tProbe.value = t; this.u.uProbeA.value.w = this.probeList.length; MIRROR.uMirror.value.x = mk; this.u.stBake.value.copy(bake);
  }
  update(dt, g) {
    this.t += dt;
    if (!this.captured) this.capture();
    const fl = this.V.opts?.flash ?? 1; this.u.stFlash.value = fl; this.u.stFire.value.x = (this.look.fire || 0) * (0.3 + 0.7 * fl);
    if (this.flames) this.flames.material.uniforms.uFl.value = 0.3 + 0.7 * fl;
    this.apply();
    // gameplay cameras often name nobody; lend the shot rig the player so that they stay readable
    const play = this.look.play ?? 0.5, R = this.R;
    if (play && g && R.shotLight) {
      const who = !g.cutscene && !g.cam?.focusOn && g.player?.visible && g.player.isActor ? g.player : null;
      if (who !== (this.lit || null) || (who && R.rig && !R.rig.standing)) { this.lit = who; R.shotLight(who ? { subject: who, play, wide: [3, 7], fade: 0.4 } : null); }
    }
    const n = Math.min(this.Q.occ, MAXO);
    if (n && g) {
      const f = this.V.focus, list = this._occ ||= []; list.length = 0;
      for (const a of g.actors.values()) if (a.visible && !a.feed && a.h > 0.5) { const d = (a.x - f.x) ** 2 + (a.z - f.z) ** 2; if (d < 400) list.push([d, a]); }
      list.sort((a, b) => a[0] - b[0]);
      const m = Math.min(n, list.length);
      for (let i = 0; i < m; i++) { const a = list[i][1]; this.u.stOcc.value[i].set(a.x, a.y, a.z, Math.min(0.4, Math.max(0.2, (a.r || 0.35) * 0.8))); }
      this.u.stNO.value = m;
    }
  }
  dispose() {
    if (this.dead) return; this.dead = true;
    this.group.removeFromParent();
    const free = o => o.geometry?.dispose();
    this.group.traverse(free); for (const p of Object.values(this.P)) if (p.parent !== this.group) { p.traverse(free); p.removeFromParent(); }
    for (const m of this.mats.values()) m.dispose();
    for (const t of this.tex) { t.dispose(); freeImage(t.image); }
    this.flames?.material.dispose();
    this.bank.dispose(); this.probes?.dispose();
    if (this.B.baked?.stage === this) this.B.baked = null;
  }
}

// Wrap a set builder. fn(S, B, def) returns { props, update(dt, g), reset(), hooks, dispose() }.
// If the baked files cannot be fetched, the first version of the set stands in.
export const built = (id, o, fn) => async (B, def, original) => {
  let S;
  try { S = await loadStage(B, id, typeof o === 'function' ? o(B, def) : o); }
  catch (e) { if (!original) throw e; console.error(`stage ${id}:`, e); B.V.errors = (B.V.errors || 0) + 1; return original(B, def); }
  const out = (await fn?.(S, B, def)) || {};
  return { ...out, built: S, update(dt, g) { out.update?.(dt, g); S.update(dt, g); }, dispose() { out.dispose?.(); S.dispose(); } };
};

export const lookId = g => (typeof g.look === 'string' ? g.look : g.look?.base);
export const alarmed = g => { const l = lookId(g); return l === 'alarm' || l === 'bridgeRed' || g.set?.variant === 'alarm'; };
// Eases toward a target; snaps on the first frame.
export function ease(rate = 6) { let v; const f = (to, dt) => (v = v === undefined || !(dt >= 0) ? to : v + (to - v) * (1 - Math.exp(-rate * dt))); f.reset = () => { v = undefined; }; return f; }
