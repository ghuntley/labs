// Loads a baked set and keeps its lighting uniforms.
import * as THREE from '../three.js';
import { loadPack, dropPack, fetchAsset, decodeImage, freeImage } from '../assets.js';
import { U as GU } from '../materials.js';
import { decodeGeo, decodeLight, decodeSH } from './codec.js';
import { buildBank } from './textures.js';
import { Batcher, surfaces } from './batch.js';
import { worldMaterial, MAXL, MAXO } from './shader.js';
import { Probes, LEVELS } from './probes.js';
import { BUILT } from './index.js';
import { PHONES, splitHandset, takeStands } from './parts.js';
import { LAYOUTS } from '../../../core/layouts.js';

export const fileOf = (id, v) => (v ? `${id}-${v}` : id);
export const hasWorld = (id, v) => BUILT.has(fileOf(id, v || ''));

// What each tier spends on a set.
export const BUDGET = {
  min: { size: 128, data: 0, mb: 12, aniso: 1, lod: 2, maxLod: 0, probe: 0, probes: 0, lights: 0, occ: 0, lm: 512 },
  low: { size: 512, data: 0.5, mb: 48, aniso: 2, lod: 1, maxLod: 1, probe: 128, probes: 1, lights: 2, occ: 2, lm: 1024, nowear: true },
  medium: { size: 512, data: 1, mb: 96, aniso: 4, lod: 0, maxLod: 2, probe: 256, probes: 2, lights: 4, occ: 4, lm: 2048, pom: 12, shadowTaps: 4 },
  high: { size: 1024, data: 0.5, mb: 256, aniso: 8, lod: 0, maxLod: 3, probe: 512, probes: 4, lights: 6, occ: 6, lm: 4096, pom: 24, shadowTaps: 8, a2c: true },
  ultra: { size: 1024, data: 1, mb: 420, aniso: 16, lod: 0, maxLod: 3, probe: 512, probes: 4, lights: 8, occ: 6, lm: 4096, pom: 40, shadowTaps: 12, a2c: true },
};

const pieces = new Map();
export function piece(name) {
  if (!pieces.has(name)) {
    const p = `world/kit/${name}.bin`;
    pieces.set(name, loadPack(p).then(pk => { const g = decodeGeo(pk, pk.meta); g.names = Object.keys(pk.meta.tex); dropPack(p); return g; }).catch(e => { pieces.delete(name); throw e; }));
  }
  return pieces.get(name);
}
export function trimPieces(keep) { for (const k of pieces.keys()) if (!keep.has(k) && pieces.size > 150) pieces.delete(k); }

export async function image(path, { srgb = false, max = 0, repeat = false, mips = false } = {}) {
  const img = await decodeImage(await fetchAsset(path), max);
  const t = new THREE.Texture(img); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.generateMipmaps = mips; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true; return t;
}
let grimeTex, roomsTex;
export const grime = () => (grimeTex ||= image('world/grime.webp', { repeat: true, mips: true, max: 1024 }));
export const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
const v4s = n => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0));

// Irradiance volume on the CPU, for lighting people and loose objects.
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
  // 3D textures for shaders: average radiance-like term and sun visibility.
  texture(dk = 1) {
    const [nx, ny, nz] = this.n, N = nx * ny * nz, d = new Uint16Array(N * 4), h = THREE.DataUtils.toHalfFloat, A = this.ind.sh, B = this.dir.sh;
    for (let i = 0; i < N; i++) { for (let c = 0; c < 3; c++) d[i * 4 + c] = h((A[i * 12 + c] + B[i * 12 + c] * dk) / Math.PI); d[i * 4 + 3] = h(this.ind.S ? this.ind.S[i] : 1); }
    const t = new THREE.Data3DTexture(d, nx, ny, nz); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  }
}

export async function loadWorld(R, id, variant) {
  const file = fileOf(id, variant), tier = R.tier, Q = { ...BUDGET[tier], lite: !!R.q.lite };
  const lp = `world/set/${file}.lit.bin`, lpk = await loadPack(lp); dropPack(lp); const L = lpk.meta;
  const gp = `world/set/${L.geo}.bin`;
  const opt = (on, suf, o) => (on ? image(`world/set/${file}_${suf}.webp`, o) : null);
  grimeTex ||= image('world/grime.webp', { repeat: true, mips: true, max: 1024 });
  const [gpk, lm, ld, ls, skyT, grime] = await Promise.all([loadPack(gp), opt(L.lm, 'lm', { max: Q.lm }), opt(L.lm && !Q.lite, 'ld'), opt(L.ls, 'ls', { max: Q.lm }), L.sky ? image(L.sky.f ? `world/sky/${L.sky.f}.webp` : `world/set/${file}_sky.webp`, { max: Q.lite ? 512 : tier === 'low' ? 1024 : 4096 }) : null, Q.lite ? null : grimeTex]);
  dropPack(gp);
  const G = gpk.meta, kit = await Promise.all(G.kit.map(piece));
  const table = { ...G.tex }; for (const k of kit) Object.assign(table, k.m.tex);
  const bank = await buildBank(R.r, table, { ...Q, aniso: Math.min(Q.aniso, R.r.capabilities.getMaxAnisotropy()) });
  const look = L.meta.look || {};
  const W = new World(R, id, variant, L, G, Q, bank);
  W.tex = [lm, ld, ls, skyT].filter(Boolean); W.setVolume(lpk);
  const u = W.u;
  Object.assign(u, {
    tAlb: { value: bank.alb }, tDat: { value: bank.dat || bank.alb }, tPar: { value: bank.params }, tLM: { value: lm || black }, tLD: { value: ld || black }, tLS: { value: ls || black },
    tNoise: GU.uNoise, tGrime: { value: grime || black }, uTime: GU.uTime, uGlow: GU.uGlow, uBake: { value: look.bake ?? 1 }, uWet: { value: look.wet || 0 }, uEmit: { value: (L.emit ?? 1) * (look.emit ?? 1) }, uTexel: { value: 1 / bank.size },
    uWind: { value: look.wind ?? 1 }, uSunD: { value: new THREE.Vector3(...(L.sun?.d || [0, 1, 0])) }, uSunC: { value: new THREE.Vector3(...(L.sun?.c || [0, 0, 0])) },
    uFog: { value: new THREE.Vector4(0, 0, 0, 0) }, uFog2: { value: new THREE.Vector4(0, 0, 1, 0) }, uWear: { value: new THREE.Vector4(look.wear ?? 0.5, look.grime ?? 0.3, look.imp ?? 0.6, look.ground ?? 0) },
    uLP: { value: v4s(MAXL) }, uLC: { value: v4s(MAXL) }, uLD: { value: v4s(MAXL) }, uNL: { value: 0 }, uOcc: { value: v4s(MAXO) }, uNO: { value: 0 },
    tSh: { value: black }, uShM: { value: new THREE.Matrix4() }, uShK: { value: new THREE.Vector4(0, 0, 0, 0) },
    tRefl: GU.uRefl, uReflM: GU.uReflM, uReflK: GU.uReflK, uMisc: { value: new THREE.Vector4(look.spec ?? 1, look.bspec ?? 0.5, 0, 1) }, uRich: { value: new THREE.Vector4(look.relief ?? 1, 1, 1, 1) },
    tRooms: { value: black }, uRooms: { value: new THREE.Vector4(8, 4, 0, look.rooms ?? 1) }, uFacade: { value: new THREE.Vector4(...(look.facade || [0.05, 0.05, 0.055, 1])) },
  });
  if (look.fog) { const f = look.fog, c = new THREE.Color(f.c).multiplyScalar(f.k ?? 1); u.uFog.value.set(c.r, c.g, c.b, f.d); u.uFog2.value.set(f.h || 0, f.y || 0, f.max ?? 1, f.sun || 0); }
  const probes = (L.meta.probes || []).slice(0, Q.probes);
  if (Q.probe && probes.length) { W.probes = new Probes(R.r, probes.length, Q.probe, R.post.type); probes.forEach((p, i) => W.probes.place(i, p)); Object.assign(u, W.probes.u); W.probeList = probes; }
  else Object.assign(u, { tProbe: { value: black }, uProbeL: { value: v4s(LEVELS) }, uProbeA: { value: new THREE.Vector4(1, 1, 1, 0) }, uProbeP: { value: v4s(4) }, uProbeLo: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, uProbeHi: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) } });
  W.skyTex = skyT;
  const wins = g => g && g.surfs.some(s => s[7] === 4 || s[7] === 7);
  if (wins(G.lm) || wins(G.vl) || wins(G.nl) || kit.some(k => wins(k.m))) {
    roomsTex ||= image('world/rooms.webp', { srgb: true, mips: true, max: Q.lite ? 512 : 2048 });
    u.tRooms.value = await roomsTex; u.uRooms.value.z = 1;
  }

  // ---- geometry
  const names = Object.keys(G.tex), mq = { ...Q, sun: !!L.sun, rain: !!look.rain, a2c: Q.a2c && !!R.q.msaa, rich: !!Q.pom };
  const mats = new Map(); W.mats = mats;
  const material = (kind, lit, pom) => { const k = `${kind}|${lit}|${pom}`; if (!mats.has(k)) mats.set(k, worldMaterial(kind, lit, u, { ...mq, pom: pom ? Q.pom : 0 })); return mats.get(k); };
  W.material = material;
  // a repeated length of track is cut into slices, each with a cheaper copy for the distance
  const wrap = L.meta.wrap || 0, slices = wrap ? 4 : 0, base = wrap && tier === 'medium' ? 1 : Q.lod;
  const B = new Batcher(wrap ? wrap / slices : L.meta.chunk || 0, slices), F = wrap && !Q.lite ? new Batcher(wrap / slices, slices) : null;
  if (G.lm) {
    const g = decodeGeo(gpk, G.lm), S = surfaces(g, names, bank);
    // lightmapped faces are not subdivided, so one triangle may run the length of a track
    B.over = wrap ? B.chunk / 4 : 0; B.add(g, S, g.I, 'lm', { pom: !!Q.pom }); B.over = 0;
  }
  const sl = Q.maxLod >= 2 ? 0 : Q.maxLod === 1 ? 1 : 2, pickI = g => g.lods[Math.min(sl, g.lods.length - 1)];
  const last = g => g.lods[g.lods.length - 1];
  if (G.vl) { const g = decodeGeo(gpk, G.vl), S = surfaces(g, names, bank), light = { ...decodeLight(lpk, L.vl), off: 0 }; let I = pickI(g);
    if (names.includes('crowd') && !wrap) { const cut = takeStands(g, names, I, light); if (cut) { W.stands = cut.strips; I = cut.rest; } }
    B.add(g, S, I, 'vl', { light }); F?.add(g, S, last(g), 'vl', { light }); }
  if (G.nl) { const g = decodeGeo(gpk, G.nl), S = surfaces(g, names, bank); B.add(g, S, pickI(g), 'nl'); F?.add(g, S, last(g), 'nl'); }
  const inst = pk32(gpk, G.inst), IS = decodeLight(lpk, L.is), IP = decodeSH(lpk, L.ip);
  const ksurf = kit.map(g => surfaces(g, g.names, bank)), klists = new Map(), ksplit = new Batcher(0);
  let so = 0, po = 0; const dyn = [];
  // the telephone beside the spot where calls are taken keeps its handset apart
  const marks = LAYOUTS[id]?.marks || {}, spot = L.meta.call?.at || marks.phone || marks.phones; let hook = -1, hd = 2.5;
  if (spot) for (let i = 0; i < inst.length / 13; i++) {
    const d = Math.hypot(inst[i * 13 + 4] - spot[0], inst[i * 13 + 12] - spot[1]);
    if (PHONES[G.kit[inst[i * 13]]] && d < hd) { hd = d; hook = i; }
  }
  for (let i = 0; i < inst.length / 13; i++) {
    const ki = inst[i * 13], g = kit[ki], M = inst.subarray(i * 13 + 1, i * 13 + 13), x = G.ix[i] || {};
    let light;
    if (L.ik[i] === 's') { light = { E: IS.E, D: IS.D, S: IS.S, off: so }; so += g.m.np; }
    else { light = { sh: IP.sh.subarray(po * 12, po * 12 + 12), sun: IP.S ? IP.S[po] : 1 }; po++; }
    if ((x.lod || 0) > Q.maxLod) continue;
    if (wrap && (Q.lite || tier === 'low')) {
      const ext = g.m.ext ? Math.max(...g.m.ext) * Math.hypot(M[0], M[4], M[8]) : 9;
      if (Q.lite ? (x.thin ? i % 4 : ext < 1.5) : x.thin && i % 2) continue;
    }
    let lod = Math.min(g.lods.length - 1, base + (x.far ? 1 : 0));
    const lists = l => { const key = ki * 4 + l; if (!klists.has(key)) klists.set(key, ksplit.split(g, ksurf[ki], g.lods[l])); return klists.get(key); };
    const o = { M, light, tint: x.tint, glow: x.glow, grp: x.g || 0, at: [M[3], M[11]], lists: lists(lod) };
    if (x.anim || x.dyn || x.tag?.[0] === '#') { dyn.push({ g, S: ksurf[ki], o, x, name: G.kit[ki] }); continue; }
    if (i === hook) {
      const P = PHONES[G.kit[ki]], cut = splitHandset(g, g.lods[lod], P), b = new Batcher(0), handset = new THREE.Group();
      B.add(g, ksurf[ki], cut.rest, 'vl', { ...o, lists: null });
      b.add(g, ksurf[ki], cut.parts[0], 'vl', { ...o, lists: null });
      for (const m of b.build(material)) handset.add(m);
      W.static.add(handset);
      const [cx, cy, cz] = P.cord, cord = new THREE.Vector3(M[0] * cx + M[1] * cy + M[2] * cz + M[3], M[4] * cx + M[5] * cy + M[6] * cz + M[7], M[8] * cx + M[9] * cy + M[10] * cz + M[11]);
      W.phone = { handset, cord, steel: !!P.steel, tint: P.tint, rest: P.rest ? { y: M[7], r: P.rest } : null };
      continue;
    }
    B.add(g, ksurf[ki], g.lods[lod], 'vl', o);
    if (F) {
      // far off: coarsest models, and only one in `thin` of a dense scatter
      const l = g.lods.length - 1;
      if (!x.thin || i % x.thin === 0) F.add(g, ksurf[ki], g.lods[l], 'vl', { ...o, lists: lists(l) });
    }
  }
  W.tris = 0;
  for (const m of B.build(material)) {
    W.tris += m.geometry.index.count / 3; W.static.add(m);
    if (m.userData.grp) (W.groups[G.groups[m.userData.grp - 1]] ||= []).push(m);
    if (F && m.userData.slice >= 0 && m.material.name.split('-')[2] !== 'lm') m.userData.near = true;
  }
  if (F) for (const m of F.build(material)) { if (m.userData.slice < 0) { m.geometry.dispose(); continue; } m.userData.far = true; m.visible = false; W.static.add(m); }
  W.slices = slices;
  for (const d of dyn) { // movable pieces keep their own transform; lighting stays as baked in place
    const b = new Batcher(0); b.add(d.g, d.S, null, 'vl', d.o);
    const pivot = new THREE.Group(), inner = new THREE.Group(), M = d.o.M;
    const mw = new THREE.Matrix4().set(M[0], M[1], M[2], M[3], M[4], M[5], M[6], M[7], M[8], M[9], M[10], M[11], 0, 0, 0, 1);
    // pivot carries translation and rotation only
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); mw.decompose(p, q, s);
    pivot.position.copy(p); pivot.quaternion.copy(q); pivot.updateMatrix(); inner.matrix.copy(pivot.matrix).invert(); inner.matrixAutoUpdate = false;
    for (const m of b.build(material)) inner.add(m);
    pivot.add(inner); pivot.userData = { ...d.x, name: d.name, home: p.clone(), q: q.clone(), marks: d.g.m.marks, scale: s.x };
    W.group.add(pivot); W.movers.push(pivot); if (d.x.tag) W.tagged[d.x.tag] = pivot; if (d.x.tag?.[0] === '#') pivot.visible = false;
  }
  W.kitNames = new Set(G.kit);
  return W;
}
const pk32 = (pk, r) => (r[1] ? pk.f32(r) : new Float32Array(0));

export class World {
  constructor(R, id, v, L, G, Q, bank) {
    Object.assign(this, { R, id, v, L, G, Q, bank, meta: L.meta, look: L.meta.look || {}, keys: L.keys || [] });
    this.u = {}; this.group = new THREE.Group(); this.static = new THREE.Group(); this.group.add(this.static);
    this.groups = {}; this.movers = []; this.tagged = {}; this.extra = [];
  }
  setVolume(pk) { this.vol = new Volume(this.L.vol, pk); }
  // Capture reflections once everything static is in the scene.
  capture(scene) {
    if (!this.probes) return;
    const k = this.u.uReflK.value.x; this.u.uReflK.value.x = 0;
    const spec = this.u.uMisc.value.x, hidden = [];
    for (const o of scene.children) if (o !== this.group && o.visible && !o.isLight) { o.visible = false; hidden.push(o); }
    const fog = this.u.uFog.value.w; this.u.uFog.value.w = fog * 0.5;
    this.u.uProbeA.value.w = 0; const t = this.u.tProbe.value; this.u.tProbe.value = black;
    // two passes would need a second atlas; one pass with a flat stand-in for reflections is close enough
    this.probeList.forEach((p, i) => this.probes.capture(i, scene));
    this.u.tProbe.value = t; this.u.uProbeA.value.w = this.probeList.length; this.u.uMisc.value.x = spec; this.u.uFog.value.w = fog;
    for (const o of hidden) o.visible = true;
    this.u.uReflK.value.x = k; this.captured = true;
  }
  // Choose the live lights nearest the focus.
  focus(p) {
    const n = Math.min(MAXL, this.Q.lights + (this.extra.length ? 2 : 0)); if (!this.Q.lights && !this.extra.length) return;
    const max = this.Q.lite ? 0 : Math.min(MAXL, Math.max(n, this.extra.length));
    const list = this.extra.slice(0, max);
    if (this.Q.lights) {
      const sc = this.keys.map(k => { const d = Math.hypot(k.p[0] - p.x, k.p[1] - p.y, k.p[2] - p.z); return [d / (k.r + 1) - Math.log(1 + k.c[0] + k.c[1] + k.c[2]) * 0.15 - (k.spec || 0), k, d]; }).filter(a => a[2] < a[1].r + 6).sort((a, b) => a[0] - b[0]);
      for (const [, k] of sc) { if (list.length >= max) break; list.push(k); }
    }
    const u = this.u, gain = this.look.live ?? 0.6;
    list.forEach((k, i) => {
      let [x, y, z] = k.p;
      if (k.u) { const [ux, uy, uz] = k.u, t = Math.max(-1, Math.min(1, ((p.x - x) * ux + (p.y - y) * uy + (p.z - z) * uz) / (ux * ux + uy * uy + uz * uz || 1))); x += ux * t; y += uy * t; z += uz * t; }
      u.uLP.value[i].set(x, y, z, k.r); const g = k.full ? 1 : gain * (k.t === 2 ? 0.5 : 1);
      u.uLC.value[i].set(k.c[0] * g, k.c[1] * g, k.c[2] * g, k.full ? 1 : 0);
      if (k.t === 1) u.uLD.value[i].set(k.d[0], k.d[1], k.d[2], k.k[0]); else if (k.t === 2) u.uLD.value[i].set(k.d[0], k.d[1], k.d[2], -0.1); else u.uLD.value[i].set(0, -1, 0, -2);
    });
    u.uNL.value = list.length;
  }
  occluders(list) { const n = Math.min(list.length, this.Q.occ, MAXO); for (let i = 0; i < n; i++) this.u.uOcc.value[i].set(list[i][0], list[i][1], list[i][2], list[i][3] || 0.3); this.u.uNO.value = n; }
  show(name, on) { for (const m of this.groups[name] || []) m.visible = on; }
  dispose() {
    this.group.removeFromParent(); this.group.traverse(o => o.geometry?.dispose());
    for (const m of this.mats.values()) m.dispose();
    for (const t of this.tex) { t.dispose(); freeImage(t.image); }
    this.bank.dispose(); this.probes?.dispose(); this.volTex?.dispose(); this.airTex?.dispose();
  }
}
