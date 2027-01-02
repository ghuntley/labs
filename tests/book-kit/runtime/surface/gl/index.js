// gl backend of the surface module.
import * as THREE from '../../three.gl.js';
import { vertexPars, vertexMain, litePars, fullPars, NG, NM } from './glsl.js';
import { reachOf, LAYERBY, resolveParams } from '../params.js';
import { TUNE } from '../tuning.js';
import { hostPatch } from './host.js';
import { kitPatch } from './kit.js';
import * as extra from './extra.js';
import { KINDS } from '../kinds.js';

const solid = (r, g, b, a = 255) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t; };
const SIDE = { front: THREE.FrontSide, back: THREE.BackSide, double: THREE.DoubleSide };

export function create(ctx) {
  const { engine } = ctx;
  const G = new Float32Array(NG * 4);
  const blank = { a: solid(255, 255, 255), n: solid(128, 128, 180), h: solid(128, 255, 0), d: solid(0, 0, 128), z: solid(128, 128, 128), e: solid(0, 0, 0) };
  const shared = { sfG: { value: G }, sfD: { value: blank.d }, sfNoise: { value: blank.z } };
  const useKit = typeof engine.impl?.lit === 'function' && ctx.options.lighting !== 'host';
  const adapter = (useKit ? kitPatch : hostPatch)(ctx, shared);
  const size = new THREE.Vector2(), lamps = new Set();

  function features(rec, v = {}) {
    const T = ctx.T, p = rec.p, e = rec.custom || ctx.tex.get(rec.id);
    const o = { lite: !T.steps, vcol: !!v.vcol, tri: !!(p.triplanar || v.tri), kit: !!adapter.kit };
    if (o.lite) return o;
    o.local = p.anchor === 'object' || p.triplanar === 'object';
    o.pom = reachOf(p.depth, T) > 0;
    o.stoch = T.stochastic > 0 && (p.tiling === 'hex' || p.tiling === 'shift') && !(o.tri && T.level < 3);
    o.courses = p.tiling === 'courses' && !!p.courses && !o.stoch;
    o.alpha = p.cut;
    o.emit = rec.custom ? !!e?.e : !!(rec.info.maps || '').includes('e');
    o.layer = !!p.layer;
    o.cut = o.pom && !p.cut && p.side === 'front' && p.silhouette !== false && (p.silhouette === true || !!v.cut) && p.depth >= T.cutDepthM;
    o.flank = o.pom && T.level >= 3;
    o.offset = o.pom && T.offsetM > 0 && (p.depthOffset ?? (T.level >= 4 || o.cut || !!v.offset));
    return o;
  }
  const keyOf = o => `sf${ctx.T.level}:` + Object.keys(o).filter(k => o[k]).map(k => k + (o[k] === true ? '' : o[k])).join(',');

  function fill(rec) {
    const p = rec.p, M = rec.M, T = ctx.T, e = rec.custom || ctx.tex.get(rec.id), U = rec.U;
    const put = (i, a, b, c, d) => { M[i * 4] = a; M[i * 4 + 1] = b; M[i * 4 + 2] = c; M[i * 4 + 3] = d; };
    const c4 = (i, c, d) => put(i, c ? c[0] : 0, c ? c[1] : 0, c ? c[2] : 0, d);
    const loaded = !!e?.a && (!!e.n || !T.steps);
    c4(0, p.tint, p.roughShift);
    put(1, p.uvScale[0], p.uvScale[1], p.offset[0], p.offset[1]);
    put(2, Math.cos(p.rotate), Math.sin(p.rotate), p.normal, p.ao);
    put(3, p.depth, reachOf(p.depth, T), p.shadow, p.metal);
    put(4, p.wear, p.dirt, p.streak, p.dust);
    put(5, p.imperfect, p.macro, p.style, p.chip);
    c4(6, p.under, p.under ? 1 : 0);
    put(7, p.under ? p.under[3] : 0.5, p.under ? p.under[4] : 0, p.porous, p.mossy);
    put(8, p.wet, p.puddles, p.rain, p.snow);
    put(9, p.moss, p.weather, p.maskB, p.metalConst);
    put(10, ...p.hq);
    put(11, p.hMean, p.seed, p.metalMap ? 1 : 0, p.groundY ?? -1e5);
    c4(12, p.emissive.map(v => v * (ctx.g.emissive ?? 1)), e?.e || (!rec.custom && (rec.info.maps || '').includes('e')) ? 1 : 0);
    c4(13, p.avg, loaded ? 1 : 0);
    c4(14, p.dirtColor, p.dirtColor ? 1 : 0);
    c4(15, p.dustColor, p.dustColor ? 1 : 0);
    put(16, p.sheen, p.scatter, p.worldScale, 1);
    if (p.layer) {
      const l = p.layer, q = l.p, le = ctx.tex.get(l.rid);
      c4(17, q.tint, le?.ready ? l.amount : 0);
      const k = q.worldScale / p.worldScale;
      put(18, p.triplanar ? k : q.uvScale[0] / p.uvScale[0], p.triplanar ? k : Math.abs(q.uvScale[1] / p.uvScale[1]), Math.max(0, LAYERBY.indexOf(l.by)), l.sharp);
      put(19, q.roughShift, q.metal >= 0 ? q.metal : q.metalConst, q.hMean, q.metalMap && q.metal < 0 ? 1 : 0);
      U.sfA2.value = le?.a || blank.a; U.sfT2.value = le?.n || blank.n; U.sfH2.value = le?.h || blank.h;
    }
    const hard = !['ground', 'sand', 'grass', 'snow', 'fabric', 'bark', 'organic', 'rock'].includes(p.kind);
    put(20, rec.info.rough, T.offsetM || 0, T.cutM || 0, hard ? (rec.o.bevel ?? 1) : 0);
    put(21, p.nominal, p.rust, p.depth >= 0.008 ? p.flank : 0, p.tiling === 'hex' ? 1 : 0);
    if (p.courses && p.tiling === 'courses') put(22, ...p.courses);
    else if (p.bays && p.tiling === 'bays') put(22, p.bays[0], p.bays[1] ?? 2, p.bays[2] ?? 2, p.bays[3] ?? 2); else put(22, 0, 2, 2, 2);
    U.sfA.value = e?.a || blank.a; U.sfT.value = e?.n || blank.n; U.sfH.value = e?.h || blank.h; U.sfE.value = e?.e || blank.e;
  }

  function build(rec, v) {
    const st = { v, o: features(rec, v) };
    st.key = keyOf(st.o);
    st.src = () => ({ vpars: vertexPars(st.o), vmain: vertexMain(st.o), fpars: st.o.lite ? litePars(st.o) : fullPars(ctx.T, TUNE, st.o) });
    const m = adapter.make(rec, st, { side: SIDE[rec.p.side] ?? THREE.FrontSide });
    m.defaultAttributeValues = { ...(m.defaultAttributeValues || {}), mask: [0, 0, 0, 1], relief0: [0, 0, 0, 1], relief1: [0, 0, 0, 1], relief2: [0, 0, 0, 0] };
    recs.set(m, rec);
    st.m = m;
    // a clone is an independent copy in the same variant
    if (rec.mat) m.clone = () => variant(rec.mat.clone(), v);
    return st;
  }
  const recs = new WeakMap();

  function sync(rec) {
    for (const st of rec.states) {
      const m = st.m, p = rec.p;
      m.roughness = p.rough; m.metalness = p.metal >= 0 ? p.metal : p.metalConst;
      m.side = SIDE[p.side] ?? THREE.FrontSide;
      if (rec.mat && m !== rec.mat) { m.userData.avg = rec.mat.userData.avg; }
    }
    const em = rec.p.emissive;
    if (em[0] + em[1] + em[2] > 0) rec.mat.userData.emit = em.map((x, i) => x * (rec.info.emit ? rec.info.emit[i] : rec.p.avg[i]));
  }

  function make(rec) {
    rec.M = new Float32Array(NM * 4);
    rec.U = { ...shared, sfM: { value: rec.M } };
    for (const k of ['sfA', 'sfT', 'sfH', 'sfE', 'sfA2', 'sfT2', 'sfH2']) rec.U[k] = { value: blank.a };
    fill(rec);
    const st = build(rec, { vcol: rec.o.vertexColors === true });
    rec.states = [st]; rec.variants = new Map(); rec.mat = st.m;
    st.m.addEventListener('dispose', () => { for (const s of rec.states.slice(1)) s.m.dispose(); });
    sync(rec);
    return st.m;
  }

  function update(rec, structural) {
    fill(rec); sync(rec);
    if (structural) for (const st of rec.states) {
      const o = features(rec, st.v), k = keyOf(o);
      if (k !== st.key) { st.o = o; st.key = k; adapter.rebuild(rec, st); }
    }
  }

  // A sibling material sharing this one's parameters, compiled for what one mesh needs.
  function variant(m, v) {
    const rec = recs.get(m); if (!rec) return m;
    const base = rec.states[0];
    const want = { vcol: rec.o.vertexColors ?? v.vcol, cut: v.cut, offset: v.offset, tri: v.tri };
    if (keyOf(features(rec, want)) === base.key) return base.m;
    const k = `${+!!want.vcol}${+!!want.cut}${+!!want.offset}${+!!want.tri}`;
    let st = rec.variants.get(k);
    if (!st) {
      st = build(rec, want); rec.variants.set(k, st); rec.states.push(st);
      st.m.name = base.m.name;
      const { kit, ...rest } = base.m.userData;
      Object.assign(st.m.userData, rest);
      if (kit) Object.defineProperty(st.m.userData, 'kit', { value: kit, enumerable: false, configurable: true, writable: true });
      if (rec.light) adapter.setLight(rec, st, rec.light);
      sync(rec);
    }
    return st.m;
  }

  function prepared(mesh, g) {
    const v = { cut: !!g.userData.relief?.cut, vcol: !!g.attributes.color, offset: !!mesh.userData.depthOffset };
    const sw = m => {
      const rec = recs.get(m); if (!rec) return m;
      // geometry without UVs, or with a 0..1 unwrap when asked to guess, is mapped in world space
      const tri = !rec.custom && (!g.attributes.uv || (rec.o.uv === 'auto' && ctx.stretched?.(mesh, rec.info.sizeM)));
      return variant(m, { ...v, tri: !!tri });
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(sw) : sw(mesh.material);
  }

  function frame() {
    const env = engine.env, g = ctx.g, cam = engine.camera, r = engine.renderer;
    let h = engine.height > 1 ? engine.height : 720;
    if (r?.getDrawingBufferSize) { r.getDrawingBufferSize(size); if (size.y > 1) h = size.y; }
    const pm = cam.projectionMatrix.elements;
    const indoor = !!env.indoor, weather = ctx.options.weather !== false;
    G.set([engine.time, 2 / (Math.abs(pm[5]) * h), g.relief, g.debug || 0], 0);
    G.set([g.wear, g.dirt, g.dust, g.streak], 4);
    G.set([Math.max(g.wet, weather ? env.wet || 0 : 0), Math.max(g.snow, weather ? env.snow || 0 : 0), Math.max(g.rain, env.rain || 0), g.moss], 8);
    G.set([g.groundY ?? env.groundY ?? 0, g.imperfect, g.macro, indoor ? 0 : 1], 12);
    G.set([...g.dirtColor, 0], 16);
    G.set([...g.dustColor, weather ? env.dust || 0 : 0], 20);
    G.set([pm[10], pm[14], pm[11], pm[15]], 24);
    shared.sfD.value = ctx.shared.detail || blank.d; shared.sfNoise.value = ctx.shared.noise || blank.z;
    adapter.frame?.();
  }

  // Caller-supplied maps in glTF packing, repacked on the GPU into the kit layout.
  function custom(p) {
    const mapped = !!(p.ormMap || p.metalnessMap), rmap = !!(p.ormMap || p.roughnessMap);
    const depth = p.heightMap || p.displacementMap ? p.depth || 0 : 0;
    const info = { id: p.name || 'custom', kind: KINDS[p.kind] ? p.kind : 'concrete', sizeM: p.sizeM || 1, depthM: depth, avg: p.avg || [0.5, 0.5, 0.5],
      rough: rmap ? 0.5 : p.roughness ?? p.rough ?? 0.6, metal: mapped ? 0.5 : p.metalness ?? p.metal ?? 0, tags: [], tile: 'none', aux: mapped ? 'metal' : 'cavity', cut: !!p.alphaTest || p.kind === 'cutout' };
    const o = { uv: p.sizeM ? 'm' : 'tile', macro: 0, wear: 0.2, dirt: 0.15, dust: 0, imperfect: 0.2, ...p, tint: p.tint ?? p.color, depth };
    delete o.rough; delete o.metal;
    if (p.doubleSide || p.double) o.side = 'double';
    if (p.emissiveMap && o.emissive == null) o.emissive = 1;
    const rec = { id: info.id, info, o, custom: extra.repack(engine, p, info) };
    if (p.emissiveMap) rec.custom.e = p.emissiveMap;
    const fix = () => { rec.p = resolveParams(info, rec.o); if (mapped && rec.o.metal == null) rec.p.metal = -1; if (p.emissiveMap && o.emissive === 1 && rec.o.emissive === 1) rec.p.emissive = [1, 1, 1].map(v => v * (rec.o.emissiveIntensity ?? 1)); };
    fix();
    const m = make(rec); ctx.recs.add(rec);
    if (p.bake && !adapter.kit) adapter.setBake(rec, p.bake);
    m.name = info.id;
    m.userData.avg = rec.p.avg; m.userData.surface = { id: info.id, kind: info.kind, impact: p.impact || 'stone' };
    const prev = m.userData.kit || {};
    const kit = { ...prev,
      setLight: s => { rec.light = s; rec.states.forEach(st => adapter.setLight(rec, st, s)); return kit; },
      setBake: b => { adapter.setBake(rec, b); return kit; },
      set(n, v) { rec.o[n] = v; fix(); update(rec, true); return kit; },
      get: n => rec.o[n] ?? rec.p[n], dispose: () => m.dispose() };
    Object.defineProperty(m.userData, 'kit', { value: kit, enumerable: false, configurable: true, writable: true });
    m.addEventListener('dispose', () => { ctx.recs.delete(rec); rec.custom.dispose?.(); });
    return m;
  }

  return {
    make, update, frame, prepared, custom, variant,
    setTier() {},
    glow(k) {
      for (const r of ctx.recs) for (let i = 0; i < 3; i++) r.M[48 + i] = r.p.emissive[i] * k;
      for (const f of lamps) f();
    },
    setLight: (rec, s) => { rec.light = s; rec.states.forEach(st => adapter.setLight(rec, st, s)); },
    setBake: (rec, b) => adapter.setBake?.(rec, b),
    forward: (rec, n, v) => adapter.forward?.(rec, n, v),
    glass: p => extra.glass(ctx, shared, adapter, p),
    emissive: p => extra.emissive(ctx, shared, adapter, p, lamps),
    reflector: d => adapter.reflector?.(d),
    dispose() { Object.values(blank).forEach(t => t.dispose()); adapter.dispose?.(); },
    adapter,
  };
}
