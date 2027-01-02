// Models that move through a course: pieces from the world's kit, drawn with the same PBR
// shader under live light.
import * as THREE from '../three.js';
import { U as GU } from '../materials.js';
import { buildBank } from '../world/textures.js';
import { Batcher, surfaces } from '../world/batch.js';
import { worldMaterial, MAXL, MAXO } from '../world/shader.js';
import { piece, grime, black, BUDGET } from '../world/world.js';
import { Probes, LEVELS } from '../world/probes.js';
import { WHEELS, splitWheels } from '../world/parts.js';

const V4 = (x = 0, y = 0, z = 0, w = 0) => ({ value: new THREE.Vector4(x, y, z, w) });
const V3 = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) });
const v4s = n => Array.from({ length: n }, () => new THREE.Vector4());
const v3s = n => Array.from({ length: n }, () => new THREE.Vector3());
const C = (c, k = 1) => new THREE.Color(c).multiplyScalar(k);
const set3 = (v, c) => v.set(c.r, c.g, c.b);

export const noProbe = () => ({ tProbe: { value: black }, uProbeL: { value: v4s(LEVELS) }, uProbeA: V4(1, 1, 1, 0), uProbeP: { value: v4s(4) }, uProbeLo: { value: v3s(4) }, uProbeHi: { value: v3s(4) } });

// Per-object controls. `tint` multiplies the paint, `glow` recolours whatever shines.
function controls({ tint, glow, emit = 1, fog } = {}) {
  const u = { uTint: V4(1, 1, 1, emit), uGlowT: V4(), uSwim: V4(), uFlashD: V4() };
  if (fog) u.uFog = V4(...fog);
  if (tint) { const c = C(tint); u.uTint.value.set(c.r, c.g, c.b, emit); }
  if (glow) { const c = C(glow); u.uGlowT.value.set(c.r, c.g, c.b, 1); }
  return u;
}

export class Kit {
  // names: piece names, or [name, extraLod].
  static async load(R, names, o = {}) {
    const k = new Kit(); k.R = R; k.models = {}; k.mats = []; k.own = []; k.shared = new Map();
    const Q = k.Q = { ...BUDGET[R.tier], lite: !!R.q.lite };
    const want = new Map(); for (const n of names) { if (!n) continue; const [id, l = 0] = Array.isArray(n) ? n : [n]; want.set(id, Math.min(want.get(id) ?? 9, l)); }
    const ids = [...want.keys()];
    const geos = await Promise.all(ids.map(n => piece(n).catch(e => { console.warn(e); return null; })));
    const table = {}; for (const g of geos) if (g) Object.assign(table, g.m.tex);
    const budget = { ...Q, size: Math.min(Q.size, 512), data: Q.data ? 1 : 0, mb: Math.max(6, Q.mb * 0.3), aniso: Math.min(Q.aniso, R.r.capabilities.getMaxAnisotropy()) };
    const [bank, gr] = await Promise.all([buildBank(R.r, table, budget), Q.lite ? null : grime()]);
    k.bank = bank;
    k.u = {
      tAlb: { value: bank.alb }, tDat: { value: bank.dat || bank.alb }, tPar: { value: bank.params }, tLM: { value: black }, tLD: { value: black }, tLS: { value: black },
      tNoise: GU.uNoise, tGrime: { value: gr || black }, uTime: GU.uTime, uGlow: GU.uGlow, uBake: { value: 1 }, uWet: { value: 0 }, uEmit: { value: 1 }, uTexel: { value: 1 / bank.size },
      uWind: { value: 0 }, uSunD: V3(0, 1, 0), uSunC: V3(), uFog: V4(), uFog2: V4(0, 0, 1, 0), uWear: V4(0.7, 0.3, 0.8, -50),
      uLP: { value: v4s(MAXL) }, uLC: { value: v4s(MAXL) }, uLD: { value: v4s(MAXL).map(v => v.set(0, -1, 0, -2)) }, uNL: { value: 0 }, uOcc: { value: v4s(MAXO) }, uNO: { value: 0 },
      tSh: { value: black }, uShM: { value: new THREE.Matrix4() }, uShK: V4(),
      tRefl: GU.uRefl, uReflM: GU.uReflM, uReflK: GU.uReflK, uMisc: V4(1, 0.4, 0, 1),
      tRooms: { value: black }, uRooms: V4(8, 4, 0, 1), uFacade: V4(0.05, 0.05, 0.055, 1),
      ...noProbe(),
      uSH: { value: v3s(4) }, uKD: V3(0, 1, 0), uKC: V3(), uRimD: V4(), uDynK: V4(1, 0, 0, 0),
      ...controls(),
    };
    k.sq = { ...Q, dyn: true, sun: true, nowear: false, a2c: Q.a2c && !!R.q.msaa };
    ids.forEach((n, i) => {
      const g = geos[i]; if (!g) return;
      const S = surfaces(g, g.names, bank), lod = Math.min(g.lods.length - 1, Q.lod + want.get(n)), box = new THREE.Box3();
      const build = (I, M) => {
        const B = new Batcher(0), parts = []; B.add(g, S, I, 'dyn', { pom: !!Q.pom, M });
        for (const m of B.build((kind, lit, pom) => { const mat = k.material(kind, lit, pom); mat.userData.key = [kind, lit, pom]; return mat; })) {
          k.own.push(m.geometry); parts.push({ geo: m.geometry, kind: m.userData.kind, key: m.material.userData.key, order: m.renderOrder });
        }
        return parts;
      };
      const W = WHEELS[n], cut = W && splitWheels(g, g.lods[lod], W), parts = build(cut ? cut.rest : g.lods[lod]);
      for (const p of parts) box.union(p.geo.boundingBox);
      const wheels = (W || []).map(([x, y, z, r], j) => {
        const wp = build(cut.parts[j], [1, 0, 0, -x, 0, 1, 0, -y, 0, 0, 1, -z]), at = new THREE.Vector3(x, y, z);
        for (const p of wp) box.union(p.geo.boundingBox.clone().translate(at));
        return { at, r, parts: wp };
      }).filter(w => w.parts.length);
      k.models[n] = { parts, wheels, box, marks: g.m.marks || {}, size: box.getSize(new THREE.Vector3()), tris: g.lods[lod].length / 3 };
    });
    return k;
  }
  material(kind, lit, pom, own) {
    const key = `${kind}|${lit}|${pom}`;
    if (!own && this.shared.has(key)) return this.shared.get(key);
    const m = worldMaterial(kind, lit, own ? { ...this.u, ...own } : this.u, { ...this.sq, pom: pom ? this.sq.pom : 0 });
    this.mats.push(m); if (!own) this.shared.set(key, m);
    return m;
  }
  has(n) { return !!this.models[n]; }
  size(n) { return this.models[n]?.size || new THREE.Vector3(1, 1, 1); }
  mark(n, m, dflt = [0, 0, 0]) { return this.models[n]?.marks[m] || dflt; }
  // One copy of a model. With `own` (or any control given) it carries private controls in userData.u.
  make(n, o = {}) {
    const M = this.models[n], g = new THREE.Group(); g.userData.kit = n;
    if (!M) { g.userData.u = controls(o); return g; }
    const u = o.own || o.tint || o.glow || o.fog || o.emit !== undefined ? controls(o) : null;
    if (u) g.userData.u = u;
    const mats = new Map(), mat = key => { const id = key.join(); if (!mats.has(id)) mats.set(id, this.material(...key, u)); return mats.get(id); };
    const fill = (to, parts) => {
      for (const p of parts) {
        const m = new THREE.Mesh(p.geo, mat(p.key)); m.matrixAutoUpdate = false; m.renderOrder = p.order; m.userData.kind = p.kind;
        if (o.cast && (p.kind === 'opaque' || p.kind === 'cut')) m.layers.enable(1);
        to.add(m);
      }
      return to;
    };
    fill(g, M.parts);
    if (M.wheels.length) g.userData.wheels = M.wheels.map(w => { const h = fill(new THREE.Group(), w.parts); h.position.copy(w.at); h.userData.r = w.r; g.add(h); return h; });
    return g;
  }
  // Many copies of one model, placed each frame or once.
  many(n, count, o = {}) {
    const M = this.models[n], g = new THREE.Group(), list = []; g.userData.kit = n;
    const u = o.own || o.tint || o.glow || o.emit !== undefined ? controls(o) : null; if (u) g.userData.u = u;
    for (const p of M?.parts || []) {
      const m = new THREE.InstancedMesh(p.geo, this.material(...p.key, u), Math.max(1, count)); m.frustumCulled = false; m.renderOrder = p.order;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (o.colors) { m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, count) * 3).fill(1), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage); }
      g.add(m); list.push(m); this.own.push(m);
    }
    g.max = count;
    g.set = (i, mat) => { for (const m of list) m.setMatrixAt(i, mat); };
    g.color = (i, c) => { for (const m of list) m.setColorAt(i, c); };
    g.flush = c => { g.visible = c > 0; for (const m of list) { m.count = c; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } };
    g.flush(0);
    return g;
  }
  // o: { top, bottom, k, side: [dir, colour, k], key: [dir, colour, power], fill: [...], rim: [colour, power], wear: [wear, grime, imp], scale, spec }
  light(o) {
    const u = this.u, k = o.k ?? 1, top = C(o.top ?? '#808080', k), bot = C(o.bottom ?? '#202020', k), sh = u.uSH.value;
    sh[0].set((top.r + bot.r) / 2, (top.g + bot.g) / 2, (top.b + bot.b) / 2); sh[2].set((top.r - bot.r) / 2, (top.g - bot.g) / 2, (top.b - bot.b) / 2);
    sh[1].set(0, 0, 0); sh[3].set(0, 0, 0);
    for (const [d, c, s = 1] of o.side || []) { const cc = C(c, s), v = new THREE.Vector3(...d).normalize(); [v.x, v.y, v.z].forEach((a, i) => sh[i + 1].add(new THREE.Vector3(cc.r * a, cc.g * a, cc.b * a))); }
    if (o.key) { u.uSunD.value.set(...o.key[0]).normalize(); set3(u.uSunC.value, C(o.key[1], o.key[2])); } else u.uSunC.value.set(0, 0, 0);
    if (o.fill) { u.uKD.value.set(...o.fill[0]).normalize(); set3(u.uKC.value, C(o.fill[1], o.fill[2])); } else u.uKC.value.set(0, 0, 0);
    if (o.rim) { const c = C(o.rim[0]); u.uRimD.value.set(c.r, c.g, c.b, o.rim[1]); } else u.uRimD.value.w = 0;
    if (o.wear) u.uWear.value.set(o.wear[0], o.wear[1], o.wear[2] ?? 0.8, -50);
    u.uDynK.value.set(o.scale ?? 1, o.norm ?? 0, 0, 0);
    u.uMisc.value.x = o.spec ?? 1;
    return this;
  }
  // Take reflections from a probe set. Materials already made share the uniform objects.
  useProbe(P) {
    for (const key in P.u) this.u[key].value = P.u[key].value;
  }
  // Capture what surrounds the models into a probe of their own.
  capture(scene, at = [0, 0, 0]) {
    if (!this.Q.probe) return null;
    this.probes ||= new Probes(this.R.r, 1, this.Q.probe, this.R.post.type);
    this.probes.place(0, { p: at }); this.probes.capture(0, scene);
    this.useProbe(this.probes); return this.probes;
  }
  fog(c, d, max = 1, k = 1) { const f = C(c, k); this.u.uFog.value.set(f.r, f.g, f.b, d); this.u.uFog2.value.set(0, 0, max, 0); }
  // list of { x, y, z, r, c: [r,g,b], i }
  lights(list) {
    const n = this.Q.lite ? 0 : Math.min(MAXL, this.Q.lights + 2, list.length); this.u.uNL.value = n;
    for (let i = 0; i < n; i++) { const L = list[i]; this.u.uLP.value[i].set(L.x, L.y, L.z, L.r); this.u.uLC.value[i].set(L.c[0] * L.i, L.c[1] * L.i, L.c[2] * L.i, 1); }
  }
  dispose() { for (const g of this.own) g.dispose(); for (const m of this.mats) m.dispose(); this.bank.dispose(); this.probes?.dispose(); }
}
