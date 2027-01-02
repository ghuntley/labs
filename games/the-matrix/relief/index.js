// Surface relief: silhouette parallax occlusion mapping, imperfections, weathering, edge wear.
// The renderer calls these hooks. Every member of the returned object is optional.
//
// Module exports:
//   LIB_KEYS   extra glTF material extras passed through to R.material params
//   install(R) called once by createRenderer; may be async
//
// Hooks on the object install() returns:
//   built(m, id, params, def)      a library material was created (def is its MATLIB entry)
//   defines(m, d, q, h)            add shader defines (prefix them MX_X); h = {char, inner}
//   key(m)                         extra program cache key
//   compile(m, shader, q, h)       patch the shader after the author's hook and the library
//   draw(m, object, geometry)      before each lit draw; return a geometry to draw instead, or nothing
//   prepare(root, def, variant)    a set was built, before lighting is solved; may be async
//   enter(root, def)               a set (new or unstashed) is about to be shown; may repeat after a tier change
//   leave(root)                    that set is no longer shown
//   drop(root)                     that set is gone for good
//   frame(f, dt, rdt, cut)         once per frame before drawing; f is R.render's argument
//   pass(main)                     true just before the main pass, false after it
//   quality(q)  trim(keep, roots)  reset()  dispose()
//
// Shader seams in the direct lighting code, active when MX_XLIGHT is defined:
//   MX_XSUN(L)      multiplies sunlight; L points to the sun in world space
//   MX_XLAMP(L, i)  multiplies each lamp; i is the lamp index
//   MX_XAFTER(L)    statement after each light, with directLight set (view space)
// Library materials mark insertion points with /*mx:uv*/ (after `vec2 tuv` is known) and
// /*mx:surface*/ (after albedo, roughness, metalness and normals are read, before weathering).
import { TUNE, TIERS } from './tuning.js';
import { pomOf, libPom, parse, clamp, worthMarching, reachOf } from './config.js';
import { HEIGHTS } from './heights.js';
import { finishOf, setFinish, bespoke } from './finish.js';
import { splice, decodeOnly, usesLight, NO_LIGHT } from './splice.js';
import { createTextures, surveyHeight } from './textures.js';
import { eligible, triCount, standIn, createUploader, frameOf, matrixAt, placements, arrays, read3, readIndex, makeSpace, stampedWorker } from './meshes.js';
import { frameFrom, occupyWith, runJob } from './study.js';
import { MATLIB } from '../gfx/matlib.js';
import { isCharacter } from '../gfx/hook.js';

export const LIB_KEYS = ['pom', 'finish'];

const REC = Symbol('relief'), OBJ = Symbol('reliefObj');
const NAMES = ['min', 'low', 'medium', 'high', 'ultra'];
const tierOf = q => TIERS[q?.tier] || TIERS[NAMES[clamp(q?.detail | 0, 0, 4)]];
const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'lightMap', 'bumpMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'sheenColorMap', 'sheenRoughnessMap', 'specularMap', 'specularIntensityMap', 'specularColorMap', 'transmissionMap', 'thicknessMap', 'iridescenceMap', 'anisotropyMap'];
const SKIP_HOOK = /crowd|people|garment|tentacle|liquid|cast|skin|hair|cloth-sim/i;
const GLOWING = new Set(['paper_screen', 'curtain', 'flesh_pod']); // lit from behind by design
const hash = s => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return ((h >>> 0) % 997) / 997; };
const now = () => performance.now();
const off = v => { const p = parse(v); return p === false || p === 0; };

export async function install(R) {
  const THREE = R.THREE, renderer = R.renderer, debug = R.debug || {};
  const G = new Float32Array(16), uG = { value: G };
  let T = tierOf(R.q);
  const live = { pom: 1, shadow: 1, reach: 1, cut: 1, finish: 1, sss: 1 };
  const dbg = debug.rlwear ? 1 : debug.rlheight ? 2 : debug.rledge ? 3 : 0;
  const tex = createTextures(R), uploader = createUploader(renderer);
  const stats = { meshes: 0, tris: 0, ms: 0, cutEdges: 0, blocked: 0, curved: 0, cutDraws: 0, pending: 0 };

  const warned = new Set();
  const warn = (what, e) => { if (!warned.has(what)) { warned.add(what); console.warn('relief: ' + what, e); } };
  const guard = (what, fn, dflt) => (...a) => { try { return fn(...a); } catch (e) { warn(what, e); return dflt; } };

  // ------------------------------------------------------------ per-draw values
  const gl = renderer.getContext();
  const interned = new Map();
  const vec = (x, y, z, w = 1) => { w = Math.round(w * 100) / 100; const k = `${x},${y},${z},${w}`; let v = interned.get(k); if (!v) interned.set(k, (v = [x, y, z, w])); return v; };
  const NONE = vec(0, 0, 0), PLAIN = vec(1, 0, 1);
  let slots = new WeakMap(), want = null;
  function wrapState() {
    const st = renderer.state; if (!st || st.__rl) return; st.__rl = true;
    const use = st.useProgram;
    st.useProgram = function (prog) {
      const changed = use.call(this, prog);
      if (want !== null && prog) {
        let s = slots.get(prog);
        if (s === undefined) slots.set(prog, (s = { loc: gl.getUniformLocation(prog, 'rlO'), v: null }));
        if (s.loc !== null && s.v !== want) { gl.uniform4f(s.loc, want[0], want[1], want[2], want[3]); s.v = want; }
      }
      return changed;
    };
  }
  wrapState();

  // ------------------------------------------------------------ materials
  const rec = m => m[REC] || (m[REC] = { u: { value: new Float32Array(36) }, pom: null, fin: null, o: null, on: false, key: '', clip: false, canCut: false, progs: [null, null], hm: null, onH: null });
  const hookKey = (m, h) => { if (!h?.inner) return ''; try { return String(h.innerKey ? h.innerKey.call(m) : h.innerStr || ''); } catch { return ''; } };

  function pomFor(m) {
    const u = m.userData || {}, c = u.mx;
    if (c) {
      if (c.kind !== 'std' || !c.n || !m.normalMap || m.transparent) return null;
      const saved = c.relief || {};
      return libPom(c.id, u.pom !== undefined ? u.pom : saved.pom, saved.scale ?? 1);
    }
    if (!u.pom || !m.normalMap || m.normalMapType === THREE.ObjectSpaceNormalMap || m.wireframe) return null;
    return pomOf(u.pom);
  }
  const glows = m => m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) * (m.emissiveIntensity ?? 1) > (m.emissiveMap ? 0.3 : 0.6);

  function finishFor(m, hint) {
    const u = m.userData || {}, c = u.mx;
    if (c) {
      if (c.kind !== 'std') return null;
      const saved = c.relief || {}, raw = u.finish !== undefined ? u.finish : saved.finish;
      const f = raw === undefined && (m.transparent || (glows(m) && !GLOWING.has(c.id))) ? null : libFinish(c, raw, MATLIB[c.id] || {}, m);
      // Scattering set through the library's own parameter outlives the rest of the finish.
      if (!f && c.P?.[23] > 0) { const s = libFinish(c, { imperfect: 0, weather: 0, wear: 0, sss: c.P[23] }, MATLIB[c.id] || {}, m); if (s) s.keepG = s.keepW = 1; return s; }
      return f;
    }
    const raw = u.finish, asked = raw !== undefined && raw !== null && !off(raw);
    if (m.wireframe || m.colorWrite === false || m.visible === false && !asked) return null;
    const clear = m.transparent || m.transmission > 0 || m.depthWrite === false || m.blending !== THREE.NormalBlending;
    if (!asked) {
      if (clear || glows(m) || m.polygonOffset || u.character || u.glow || u.kind === 'd' || u.kind === 'mirror' || u.kind === 'water' || u.decal) return null;
    }
    const col = Array.isArray(u.avg) ? u.avg : [m.color.r, m.color.g, m.color.b];
    const mapped = !!m.metalnessMap && m.metalness > 0.3;
    const t = typeof u.tex === 'string' ? u.tex : typeof u.surf === 'string' ? u.surf : m.map?.name || '';
    const rough = u.avgRough > 0 ? m.roughness * u.avgRough : m.roughnessMap && m.roughness >= 1 ? 0.6 : m.roughness;
    const f = finishOf({ name: m.name, tex: t, hint: hint || '', rough, metal: m.metalness, color: col, mapped, textured: !!m.normalMap, palette: !!m.vertexColors && !m.map, double: m.side === THREE.DoubleSide, raw });
    if (!f) return null;
    if (clear) {
      // See-through surfaces take only the scattering their author asked for.
      if (!f.askedSSS) return null;
      f.imperfect = f.weather = f.wear = 0;
    } else if (m.alphaTest > 0 && !f.asked) { f.wear = 0; f.weather *= 0.5; }
    else if (m.polygonOffset || u.kind === 'd') {
      // Pictures and plates laid on a wall: light handling only.
      const g = parse(raw) || {};
      if (g.wear === undefined) f.wear = 0;
      if (g.weather === undefined) f.weather *= 0.4;
      if (g.imperfect === undefined) f.imperfect *= 0.6;
    }
    return f;
  }
  function libFinish(c, raw, def, m) {
    const f = finishOf({ lib: c.id, name: c.id, raw, sss: c.P?.[23] || 0, double: m.side === THREE.DoubleSide });
    if (!f) return null;
    const saved = c.relief || {}, o = parse(raw), given = k => o && typeof o === 'object' && o[k] !== undefined;
    f.keepG = TUNE.keepGrime[0]; f.keepW = TUNE.keepWear[0];
    // Grime and wear an author set through the library's own parameters stay, and steer this layer.
    if (saved.grime !== undefined && !given('weather')) { f.keepG = TUNE.keepGrime[1]; f.weather = saved.grime > 0 ? clamp(f.weather * 0.5 + saved.grime * 0.7) : 0; }
    if (saved.wear !== undefined && !given('wear')) { f.keepW = TUNE.keepWear[1]; f.wear = saved.wear > 0 ? clamp(Math.max(f.wear * 0.7, saved.wear * 1.2)) : 0; }
    if (def.wearColor) { f.wearColor = [c.P[16], c.P[17], c.P[18]]; if (def.wearMetal) f.style = 1; }
    if (def.porous !== undefined) f.porous = def.porous;
    if (c.masks) { f.keepG = f.keepW = 1; }
    return f;
  }

  const pomOn = pom => !debug.nopom && worthMarching(pom, T);
  const cuttable = (m, pom) => !!pom && pom.cut && T.cutM > 0 && pom.depth >= T.cutDepthM && !m.transparent && !(m.alphaTest > 0) && m.side === THREE.FrontSide && !debug.nocut;

  function units(m, d, h) {
    let used = 5 + ('MX_REFL' in d ? 1 : 0) + ('MX_SSR' in d ? 2 : 0);
    for (const k of MAPS) if (m[k]) used++;
    return (R.sys?.hook?.state?.units || renderer.capabilities.maxTextures || 16) - used - (h?.inner ? 3 : 0);
  }

  function bindHeight(m, r) {
    const a = r.u.value, pom = r.pom, c = m.userData.mx;
    if (r.hm && r.onH) r.hm.users.delete(r.onH);
    r.hm = null; r.onH = null; r.blue = false;
    if (!pom) return;
    const key = MATLIB[c.id]?.tex;
    // Sets without a cleaned height map fall back on the height in their normal map.
    a.set([0.3, 0.5, 0.7, 0.9], 32);
    if (HEIGHTS[key] === undefined) { r.blue = true; a[7] = 0.6; a[28] = 1; a[31] = 1; return; }
    const h = r.hm = tex.height(key, T.heightPx);
    a[1] = 1; a[2] = 0; a[7] = HEIGHTS[key];
    r.onH = () => { a[0] = h.ready ? pom.depth : 0; a[31] = h.ready ? 1 : 0; if (h.ready && h.levels) a.set(h.levels, 32); };
    h.users.add(r.onH); r.onH();
  }

  function defines(m, d, q, h) {
    if (!m.isMeshStandardMaterial) return;
    const u = m.userData || {}, c = u.mx, lib = !!c;
    const packed = !lib && !!u.pom;
    if (packed) d.MX_XDEC = '';
    T = tierOf(q);
    let r = m[REC];
    if (r) { r.on = false; r.key = ''; r.clip = false; r.canCut = false; r.progs[0] = r.progs[1] = null; r.pom = r.fin = null; r.o = null; }
    if (!T.on || (debug.nopom && debug.nofinish) || h.char || u.fxRefl !== undefined) return;
    const hk = hookKey(m, h);
    if (hk.includes('|fx:')) return;
    const uber = lib && 'MX_UBER' in d;
    if (lib && !uber) return;
    if (!lib && h.inner && SKIP_HOOK.test(hk.slice(0, 80)) && u.finish === undefined && !u.pom) return;

    let pom = pomFor(m); if (!pomOn(pom)) pom = null;
    let fin = debug.nofinish ? null : finishFor(m, r?.hint);
    // Hand-built shading that replaces the stock surface keeps its own look unless finish is asked for.
    if (fin && !lib && !fin.asked && h.inner && bespoke(h.innerStr || '')) fin = null;
    const o = { lib, pom: !!pom, finish: !!fin && fin.imperfect + fin.weather + fin.wear > 0, sss: !!fin && fin.sss > 0, geo: true, cut: false, decode: packed, debug: dbg };
    if (uber) {
      // Every ordinary library material shares one program; uniforms switch features per material.
      o.pom = !debug.nopom; o.finish = o.sss = !debug.nofinish; o.geo = true;
    } else {
      // Plain opaque materials that take no finish share the finish program with nothing applied,
      // which saves building a second one.
      if (!o.pom && !o.finish && !debug.nofinish && !h.inner && !packed && !m.transparent && m.depthWrite !== false && !m.wireframe && !(m.transmission > 0) && m.blending === THREE.NormalBlending) o.finish = true;
      if (o.finish && units(m, d, h) < 1) o.finish = false;
      if (!o.pom && !o.finish && !o.sss) return;
      // Scattering rides along in the shared finish program.
      if (o.finish) o.sss = true;
      o.geo = o.pom || o.finish;
    }
    r = rec(m);
    const a = r.u.value; a.fill(0);
    r.pom = pom; r.fin = fin; r.o = o; r.on = true;
    if (pom) {
      a[0] = pom.depth; a[1] = 1 / Math.max(pom.hi - pom.lo, 0.05); a[2] = pom.lo; a[3] = pom.shadow;
      a[4] = reachOf(pom.depth, T);
      r.canCut = cuttable(m, pom); a[5] = r.canCut ? 1 : 0;
      a[6] = !lib && !m.aoMap ? TUNE.cavity : 0;
      if (!lib) { const s = surveyHeight(m.normalMap); a[7] = s.mean; a[31] = 1; if (s.ripple && m.normalMap.minFilter !== THREE.LinearFilter && m.normalMap.minFilter !== THREE.NearestFilter) a.set(s.ripple, 32); }
    }
    if (lib) bindHeight(m, r);
    a[29] = a[30] = 1;
    if (fin) {
      a.set([o.finish ? fin.imperfect : 0, o.finish ? fin.weather : 0, o.finish ? fin.wear : 0, fin.sss], 8);
      a.set([fin.smudge, fin.scratch, fin.grain, fin.style], 12);
      a.set([fin.grime, fin.dust, fin.streak, fin.damp], 16);
      a.set([fin.rust, fin.porous, fin.thin, hash(m.name || String(m.id))], 20);
      if (fin.wearColor) a.set([...fin.wearColor, 1], 24);
      if (lib) { a[29] = fin.keepG; a[30] = fin.keepW; }
    }
    d.MX_XRL = T.level * 10 + (o.pom ? 1 : 0) + (o.finish ? 2 : 0) + (o.sss ? 4 : 0);
    if (o.pom) { d.MX_XPOM = T.level; delete d.MX_XDEC; }
    if (usesLight(T, o)) d.MX_XLIGHT = '';
    r.key = '|rl' + d.MX_XRL + (packed && !o.pom ? 'd' : '') + (dbg ? 'g' + dbg : '');
    if (o.finish) tex.loadDetail(T.detailPx);
  }

  function compile(m, sh, q) {
    const d = m.defines || {}, r = m[REC];
    if (m.isMeshStandardMaterial) {
      // three.js keeps the uniforms of the first program a material builds, so always offer ours.
      const k = rec(m); sh.uniforms.rlG = uG; sh.uniforms.rlM = k.u; sh.uniforms.rlDetail = tex.detail;
      if (m.userData?.mx) sh.uniforms.rlHeight = k.hu || (k.hu = { get value() { return k.blue ? m.normalMap : k.hm ? k.hm.u.value : tex.flat; }, set value(v) {} });
    }
    if (!('MX_XRL' in d) || !r?.o) { if ('MX_XDEC' in d) sh.fragmentShader = decodeOnly(sh.fragmentShader); return; }
    const t = tierOf(q), o = { ...r.o, cut: r.clip };
    let out = null;
    try {
      out = splice(sh.vertexShader, sh.fragmentShader, t, o);
      if (!out && o.geo) out = splice(sh.vertexShader, sh.fragmentShader, t, { ...o, geo: false, cut: false });
    } catch (e) { warn('compile', e); }
    if (!out) {
      const fs = o.decode ? decodeOnly(sh.fragmentShader) : sh.fragmentShader;
      sh.fragmentShader = ('MX_XLIGHT' in d ? NO_LIGHT : '') + fs; return;
    }
    sh.vertexShader = out.vs; sh.fragmentShader = out.fs;
  }

  // ------------------------------------------------------------ clipping program per draw
  // `discard` lives in a second program of the same material, used only for draws that need it.
  const KEEP = ['currentProgram', 'uniformsList', 'lightsStateVersion', 'needsLights', 'environment', 'fog', 'envMap', 'envMapRotation', 'outputColorSpace', 'batching', 'batchingColor', 'instancing', 'instancingColor', 'instancingMorph', 'skinning', 'morphTargets', 'morphNormals', 'morphColors', 'morphTargetsCount', 'numClippingPlanes', 'numIntersection', 'vertexAlphas', 'vertexTangents', 'toneMapping'];
  function choose(m, r, clip) {
    if (r.clip === clip) return;
    const P = renderer.properties.get(m), from = r.clip ? 1 : 0;
    if (P.currentProgram && P.__version === m.version) { const s = r.progs[from] || (r.progs[from] = {}); for (const k of KEEP) s[k] = P[k]; s.v = m.version; s.owner = P; }
    else r.progs[from] = null;
    r.clip = clip;
    const s = r.progs[clip ? 1 : 0];
    if (s && s.v === m.version && s.owner === P && P.__version === m.version) { for (const k of KEEP) P[k] = s[k]; return; }
    m.version++;
    if (r.progs[from]) r.progs[from].v = m.version;
    r.progs[clip ? 1 : 0] = null;
  }

  // ------------------------------------------------------------ objects
  let cur = null; // the set on screen
  const sets = new Map();
  let main = false, gen = 1, frameNo = 0;

  function describe(o) {
    let noPom = false, noFin = false, skip = !!o.isSkinnedMesh, inSet = false, pomSeen = false, finSeen = false;
    for (let p = o; p; p = p.parent) {
      const u = p.userData;
      if (cur && p === cur.root) { inSet = true; break; }
      if (!u) continue;
      if (!pomSeen && u.pom !== undefined) { pomSeen = true; noPom = off(u.pom); }
      if (!finSeen && u.finish !== undefined) { finSeen = true; noFin = off(u.finish); }
      if (u.fx === true || u.fxSurface || u.sky) skip = true;
    }
    if (!skip && !inSet) { try { skip = isCharacter(o); } catch { /* ignore */ } }
    return { parent: o.parent, set: cur, ep: cur?.ep, noPom, noFin, skip, inSet, v: null, code: -1, k: 1, g: null, e: null };
  }
  const info = o => { let i = o[OBJ]; if (i === undefined || i.parent !== o.parent || i.set !== cur || i.ep !== cur?.ep) i = o[OBJ] = describe(o); return i; };

  // The stand-in for this draw, or null.
  function entry(i, o, g) {
    if (!cur || !main) return null;
    if (i.g !== g) { i.g = g; i.e = cur.geos.get(g) || null; if (!i.e && i.inSet) late(o, g); }
    const e = i.e;
    if (!e || !e.rec) return null;
    const s = e.rec;
    if (s.dead) return null;
    if (s.quick() || (s.seen !== frameNo && ((frameNo + g.id) & 31) === 0 && s.stale())) { s.free(); e.rec = null; e.dead = true; return null; }
    s.seen = frameNo;
    if (s.up !== gen) { if (!queue.includes(s)) queue.push(s); return null; }
    return e;
  }
  let queue = [];

  function near(o, g, reach) {
    const src = o.isInstancedMesh ? o : g;
    if (!src.boundingSphere) src.computeBoundingSphere();
    const b = src.boundingSphere;
    const e = o.matrixWorld.elements, c = b.center, p = R.camera.matrixWorld.elements;
    const x = e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12] - p[12], y = e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13] - p[13], z = e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14] - p[14];
    const rad = b.radius * Math.sqrt(Math.max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10]));
    const lim = reach + rad;
    return x * x + y * y + z * z < lim * lim;
  }

  let chosen = null;
  const inner = renderer.renderBufferDirect;
  const outer = function (camera, scene, geometry, material, object, group) {
    const r = material[REC];
    if (r !== undefined && r.on) {
      let clip = false;
      chosen = null;
      if (main && camera === R.camera && scene === R.scene) {
        try {
          const i = info(object);
          const e = i.skip ? null : entry(i, object, geometry);
          chosen = e;
          if (e && r.canCut && e.rec.cut && !i.noPom && live.cut > 0 && live.pom > 0) clip = near(object, geometry, Math.min(T.cutM, r.u.value[4] * live.reach));
        } catch (err) { warn('draw', err); chosen = null; }
      } else if (main) { const was = main; main = false; choose(material, r, false); try { return inner.call(this, camera, scene, geometry, material, object, group); } finally { main = was; } }
      if (r.clip !== clip) choose(material, r, clip);
      if (clip) stats.cutDraws++;
    }
    return inner.call(this, camera, scene, geometry, material, object, group);
  };
  renderer.renderBufferDirect = outer;

  function draw(m, o, g) {
    const r = m[REC];
    if (r === undefined || !r.on) { want = null; return; }
    if (r.hm !== null && r.hm.idle) tex.height(r.hm.key, T.heightPx);
    if (!main) { want = PLAIN; return; }
    const i = info(o);
    if (i.skip) { want = NONE; return; }
    const e = chosen && chosen.src === g ? chosen : null;
    // Automatic finish belongs to the set; outside it only what an author asked for applies.
    const fin = i.noFin || (cur && !i.inSet && !r.o.lib && !r.fin?.asked) ? 0 : 1;
    let k = 1;
    if (e && e.users > 1 && e.max > 0) { k = o.matrixWorld.getMaxScaleOnAxis() / e.max; if (Math.abs(k - 1) < 0.02) k = 1; }
    const code = (i.noPom ? 0 : 1) + (e ? 2 : 0) + fin * 4;
    if (i.code !== code || i.k !== k) { i.code = code; i.k = k; i.v = vec(code & 1, (code >> 1) & 1, fin, k); }
    want = i.v;
    return e ? e.rec.geo : undefined;
  }

  // ------------------------------------------------------------ sets
  const matsOf = o => (Array.isArray(o.material) ? o.material : [o.material]);
  const shown = (o, root) => { for (let p = o; p && p !== root; p = p.parent) if (!p.visible) return false; return true; };

  function look(def, variant) {
    const S = R.sys?.set, env = S?.env || def?.env || {};
    return setFinish(def?.id || '', R.lookId || def?.look || 'neutral', variant || '', R.look?.finish ?? env.finish);
  }

  function plan(S) {
    const root = S.root; root.updateMatrixWorld(true);
    const list = [], solid = [], box = new THREE.Box3(), b = new THREE.Box3();
    root.traverse(o => {
      if (!o.isMesh || !o.geometry || o.name.startsWith('col_') || o.parent?.name?.startsWith('col_')) return;
      const i = describe(o);
      let skip = i.skip;
      for (let p = o; p && p !== root && !skip; p = p.parent) if (p.userData?.fx === true || p.userData?.sky || p.userData?.character) skip = true;
      if (skip || o.isSkinnedMesh) return;
      const ms = matsOf(o).filter(Boolean); if (!ms.length) return;
      const g = o.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      if (o.isInstancedMesh) { if (!o.boundingBox) o.computeBoundingBox(); b.copy(o.boundingBox); } else b.copy(g.boundingBox);
      b.applyMatrix4(o.matrixWorld);
      if (!Number.isFinite(b.min.x) || b.isEmpty()) return;
      const size = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z);
      const vis = shown(o, root), m0 = ms[0];
      const backdrop = size > 400 || (o.userData.noGI && size > 150);
      if (vis && !backdrop && !(m0.isShaderMaterial) && !(m0.blending === THREE.AdditiveBlending) && !(m0.transparent && size > 60)) solid.push(o);
      if (backdrop || !eligible(o, g)) return;
      let pom = null, fin = false, cut = false;
      for (const m of ms) {
        if (!m.isMeshStandardMaterial || m.userData?.fxRefl !== undefined) continue;
        const p = i.noPom ? null : pomFor(m);
        if (pomOn(p)) { if (!pom || p.depth > pom.depth) pom = p; if (cuttable(m, p)) cut = true; }
        if (!fin && !debug.nofinish && !i.noFin && !S.look.off) { const f = finishFor(m, m[REC]?.hint); fin = !!f && (f.wear > 0 || f.weather > 0) && f.kind !== 'facade'; }
      }
      if (!pom && !fin) return;
      const nt = triCount(g); if (nt < 2) return;
      let e = S.geos.get(g);
      if (e) { e.users++; if (e.objs.length < 4) e.objs.push(o); if (cut && !e.cut) { e.cut = true; e.depth = pom.depth; } return; }
      e = { src: g, obj: o, objs: [o], users: 1, nt, cut, depth: pom?.depth || 0, pom: !!pom, rec: null, box: b.clone(), size, dead: false };
      S.geos.set(g, e); list.push(e);
      if (vis) box.union(b);
    });
    // Where play happens.
    const A = Object.values(S.def?.anchors || {}).filter(a => a && a.length >= 3).map(a => new THREE.Vector3(a[0], a[1], a[2]));
    const play = new THREE.Box3(); for (const a of A) play.expandByPoint(a);
    if (play.isEmpty()) { if (S.def?.bounds) play.set(new THREE.Vector3().fromArray(S.def.bounds), new THREE.Vector3().fromArray(S.def.bounds, 3)); else play.copy(box); }
    play.expandByScalar(Math.max(T.finishM * 0.6, 12));
    S.play = play;
    for (const e of list) {
      let d = 0; if (A.length) { d = 1e9; for (const a of A) d = Math.min(d, e.box.distanceToPoint(a)); }
      e.rank = d - (e.cut ? 30 : e.pom ? 10 : 0) - Math.min(e.size, 10);
      if (e.cut && (e.nt > T.cutTris || d > 60)) e.cut = false;
    }
    list.sort((p, q) => p.rank - q.rank);
    let total = 0; S.todo = [];
    for (const e of list) {
      if (e.nt > T.meshTris || total + e.nt > T.geoTris || !e.box.intersectsBox(play) || (e.size < 0.08 && !e.cut)) continue;
      total += e.nt; e.queued = true; S.todo.push(e);
    }
    S.solid = solid;
  }

  function jobFor(e) {
    const o = e.obj, F = frameOf(o); if (!F) return null;
    const many = e.users > 1 || !!o.isInstancedMesh, others = [];
    if (many && e.cut) for (const x of e.objs) {
      if (x.isInstancedMesh) { const n = x.count; for (let k = 1; k < Math.min(n, 4); k++) others.push(frameFrom(matrixAt(x, Math.floor((k * n) / 4)))); }
      else if (x !== o) others.push(frameOf(x));
    }
    e.max = o.matrixWorld.getMaxScaleOnAxis();
    return { ...arrays(e.src), F, many, others: others.filter(Boolean).slice(0, 3), cut: e.cut, depth: e.depth };
  }
  function solids(S) {
    const out = []; let left = 250000;
    for (const o of S.solid) {
      const g = o.geometry, nt = triCount(g); if (left <= 0) break; if (!nt || !g.attributes.position) continue;
      const M = placements(o, o.isInstancedMesh ? Math.min(left, 20000) : left); if (!M.length) continue;
      left -= nt * M.length; out.push({ P: read3(g.attributes.position), I: readIndex(g), M });
    }
    S.solid = null; return out;
  }
  const boxOf = p => [p.min.x, p.min.y - 6, p.min.z, p.max.x, p.max.y, p.max.z];

  function adopt(S, e, r) {
    if (!r || e.dead || e.obj.geometry !== e.src) return;
    e.rec = standIn(e.src, r, r.cut);
    queue.push(e.rec);
    S.stats.meshes++; S.stats.tris += e.nt; S.stats.cutEdges += r.stats.cut; S.stats.blocked += r.stats.blocked; S.stats.curved += r.stats.curvedCut || 0;
  }

  // ---- background analysis
  let worker = null, noWorker = (!!R.capture && !debug.rlworker) || !!debug.noworker || typeof Worker === 'undefined', batch = 0, active = null;
  function lostWorker() { stopWorker(); noWorker = true; const S = active; active = null; if (S) { S.sent = null; S.done = []; if (S === cur) start(S); else S.tier = null; } }
  // Stands in for the worker while its modules load.
  function getWorker() {
    if (worker || noWorker) return worker;
    const held = [], w = worker = { real: null, free: null, postMessage(m, tr) { if (w.real) w.real.postMessage(m, tr); else held.push([m, tr]); } };
    stampedWorker(new URL('./worker.js', import.meta.url).href).then(({ worker: real, free }) => {
      if (worker !== w) { real.terminate(); free(); return; }
      w.real = real; w.free = free;
      real.onmessage = ({ data: m }) => {
        if (w.free) { w.free(); w.free = null; }
        const S = active; if (!S || m.batch !== batch) return;
        if (m.filled !== undefined) { S.stats.ms += m.filled; return; }
        if (m.error) { warn('geometry', m.error); return; }
        S.stats.ms += m.ms; S.done.push([S.sent[m.id], m.r]);
      };
      real.onerror = ev => { ev.preventDefault?.(); if (worker === w) lostWorker(); };
      for (const [m, tr] of held) real.postMessage(m, tr);
      held.length = 0;
    }).catch(() => { if (worker === w) lostWorker(); });
    return worker;
  }
  function stopWorker() { worker?.real?.terminate(); worker?.free?.(); worker = null; }
  function cancel(S) {
    if (active !== S) return;
    active = null; batch++; worker?.postMessage({ cancel: true, batch });
    S.sent = null; S.done = [];
  }
  function send(S) {
    const w = getWorker(); if (!w) return false;
    if (active) { const o = active; cancel(o); o.tier = null; }
    const solid = solids(S), jobs = [], sent = [];
    for (const e of S.todo) { const j = jobFor(e); if (j) { jobs.push(j); sent.push(e); } }
    S.todo = []; S.sent = sent; S.done = []; S.left = jobs.length; active = S;
    const tr = new Set(); for (const x of [...solid, ...jobs]) for (const k of ['P', 'N']) if (x[k]) tr.add(x[k].buffer);
    w.postMessage({ batch: ++batch, box: boxOf(S.play), solid, jobs }, [...tr]);
    return true;
  }
  function collect(S, ms) {
    if (!S.sent) return;
    const t0 = now();
    while (S.done.length) {
      const [e, r] = S.done.shift(); S.left--;
      try { adopt(S, e, r); } catch (err) { warn('geometry', err); }
      if (now() - t0 > ms) break;
    }
    if (S.left <= 0) { S.sent = null; if (active === S) active = null; }
  }

  function run(S, ms) {
    if (S.sent) { collect(S, ms); return; }
    if (!S.todo?.length) { S.space = null; return; }
    const t0 = now();
    if (!S.space && S.solid) { S.space = makeSpace(boxOf(S.play)); solids(S).forEach((s, i) => { for (const M of s.M) occupyWith(S.space, s.P, s.I, M, i); }); }
    while (S.todo.length) {
      const e = S.todo.shift();
      try { if (e.obj.geometry === e.src && !e.dead) { const j = jobFor(e); if (j) adopt(S, e, runJob(j, S.space)); } } catch (err) { warn('geometry', err); }
      if (now() - t0 > ms) break;
    }
    S.stats.ms += now() - t0;
    if (!S.todo.length) S.space = null;
  }
  const pendingOf = S => (S ? S.todo.length + (S.sent ? S.left : 0) : 0);

  // Geometry that joins the set after it was built.
  function late(o, g) {
    if (!T.on || !cur || cur.late > 200 || !eligible(o, g)) return;
    const nt = triCount(g); if (nt < 2 || nt > 6000) return;
    const m = matsOf(o)[0], r = m?.[REC]; if (!r?.on || (!r.pom && !(r.fin?.wear > 0))) return;
    cur.late++;
    const e = { src: g, obj: o, objs: [o], users: 2, nt, cut: false, depth: r.pom?.depth || 0, pom: !!r.pom, rec: null, dead: false, late: true };
    cur.geos.set(g, e); (cur.extra ||= []).push(e);
    o[OBJ].e = e;
  }
  function runLate(S) {
    if (!S.extra?.length) return;
    const t0 = now();
    while (S.extra.length && now() - t0 < 2) {
      const e = S.extra.shift();
      try {
        const F = frameOf(e.obj); if (!F || e.obj.geometry !== e.src) continue;
        const r = runJob({ ...arrays(e.src), F, many: true, cut: false, depth: e.depth }, null);
        if (r) { e.rec = standIn(e.src, r, false); e.max = e.obj.matrixWorld.getMaxScaleOnAxis(); queue.push(e.rec); }
      } catch (err) { warn('geometry', err); }
    }
  }

  function release(S) { S.ep = (S.ep || 0) + 1; cancel(S); for (const e of S.geos.values()) { e.rec?.free(); e.rec = null; } S.geos.clear(); S.todo = []; S.extra = []; S.space = null; S.solid = null; for (const k in S.stats) S.stats[k] = 0; }
  function start(S) {
    release(S); S.tier = T; S.late = 0;
    if (!T.on || debug.nogeo || (debug.nopom && debug.nofinish)) return;
    const t0 = now(); plan(S);
    let sent = false;
    if (S.todo.length) try { sent = send(S); } catch (err) { warn('worker', err); noWorker = true; stopWorker(); active = null; S.sent = null; }
    S.stats.ms += now() - t0;
    if (!sent) run(S, R.capture ? Infinity : T.loadMs);
  }
  function flush() {
    if (!queue.length) return;
    const list = queue.filter(s => !s.dead); queue = [];
    uploader.upload(list); for (const s of list) s.up = gen;
  }

  // Build clipping programs ahead of their first use.
  function warm(S) {
    const seen = new Set(), grp = new THREE.Group();
    for (const e of S.geos.values()) {
      if (!(e.rec ? e.rec.cut : e.cut && e.queued)) continue;
      for (const m of matsOf(e.obj)) {
        const r = m?.[REC]; if (!r?.canCut) continue;
        const k = r.key + (e.obj.isInstancedMesh ? 'i' : '') + (m.vertexColors ? 'v' : '') + (m.lightMap ? 'l' : '') + (r.o.lib ? '' : m.customProgramCacheKey());
        if (seen.has(k)) continue; seen.add(k);
        const g = e.rec?.geo || e.src, x = e.obj.isInstancedMesh ? new THREE.InstancedMesh(g, m, 1) : new THREE.Mesh(g, m);
        grp.add(x);
      }
    }
    if (!grp.children.length) return;
    const ms = grp.children.map(x => x.material);
    try {
      for (const m of ms) { const r = m[REC]; r.clip = true; r.progs[0] = r.progs[1] = null; m.version++; }
      renderer.compile(grp, R.camera, R.scene);
    } catch (e) { warn('warm', e); }
    finally { for (const m of ms) { m[REC].clip = false; m.version++; } for (const x of grp.children) if (x.isInstancedMesh) x.dispose(); }
  }

  async function prepare(root, def, variant) {
    if (!root) return;
    let S = sets.get(root); if (S) release(S);
    S = { root, def: def || {}, variant: variant || '', geos: new Map(), todo: [], stats: { meshes: 0, tris: 0, ms: 0, cutEdges: 0, blocked: 0, curved: 0 }, look: look(def, variant), late: 0 };
    sets.set(root, S);
    if (!T.on) { S.tier = T; return; }
    const waits = [];
    if (!debug.nofinish) waits.push(tex.loadDetail(T.detailPx));
    root.traverse(o => {
      if (!o.isMesh) return;
      for (const m of matsOf(o)) {
        if (!m?.isMeshStandardMaterial) continue;
        const c = m.userData?.mx;
        if (c) { const key = MATLIB[c.id]?.tex; if (HEIGHTS[key] !== undefined && pomOn(pomFor(m))) waits.push(tex.height(key, T.heightPx).promise); }
        else if (!m.name) { const r = rec(m); r.hint ||= (o.name || '') && !o.name.startsWith('set:') ? o.name : ''; }
      }
    });
    const prev = cur; cur = S;
    try { start(S); } finally { cur = prev; }
    if (waits.length) await Promise.race([Promise.all(waits), new Promise(r => setTimeout(r, R.capture ? 30000 : TUNE.heightWaitMs))]);
  }

  let lookSeen = null, lookId = null;
  function apply() {
    const L = cur ? cur.look : setFinish('', R.lookId || 'neutral', '', R.look?.finish);
    const st = R.sys?.state, S = R.sys?.set;
    G[4] = L.imperfect; G[5] = L.weather; G[6] = L.wear;
    G[8] = L.damp; G[9] = L.dust; G[10] = st?.interior ? 0 : 1; G[11] = S?.floor ?? cur?.def?.floor ?? 0;
    G[15] = T.finishM || 1;
  }

  function enter(root, def) {
    let S = sets.get(root);
    if (!S) { S = { root, def: def || {}, variant: R.sys?.set?.variant || '', geos: new Map(), todo: [], stats: { meshes: 0, tris: 0, ms: 0, cutEdges: 0, blocked: 0, curved: 0 }, look: look(def, ''), late: 0 }; sets.set(root, S); }
    cur = S; if (def) S.def = def;
    S.look = look(S.def, S.variant); lookSeen = R.look; lookId = R.lookId;
    if (S.tier !== T) start(S);
    apply(); flush();
    if (T.on && T.cutM > 0 && !debug.nowarm) warm(S);
  }

  function frame() {
    frameNo++; stats.cutDraws = 0;
    if (R.look !== lookSeen || R.lookId !== lookId) { lookSeen = R.look; lookId = R.lookId; if (cur) cur.look = look(cur.def, cur.variant); apply(); }
    if (cur && T.on) { if (pendingOf(cur)) run(cur, R.capture ? Infinity : T.frameMs); runLate(cur); }
    flush();
    const cam = R.camera, hgt = R.sys?.post?.h || renderer.domElement.height || 720;
    G[1] = 2 / ((cam.projectionMatrix.elements[5] || 1) * hgt);
    G[2] = live.reach; G[3] = live.shadow; G[7] = live.sss * (live.finish > 0 ? 1 : 0);
    G[12] = live.cut > 0 ? (T.cutM || 0) : 0; G[14] = dbg;
  }
  function pass(on) {
    main = on; G[0] = on ? live.pom : 0; G[13] = on ? live.finish : 0;
    if (!on) { want = null; chosen = null; G[7] = 0; } else G[7] = live.sss * (live.finish > 0 ? 1 : 0);
  }
  apply();

  return {
    built: guard('built', (m, id, p) => {
      const c = m.userData.mx; if (!c) return;
      const s = {};
      if (p.pom !== undefined) s.pom = p.pom;
      if (p.finish !== undefined) s.finish = p.finish;
      if (typeof p.scale === 'number' && p.scale !== 1) s.scale = p.scale;
      if (typeof p.grime === 'number') s.grime = p.grime;
      if (typeof p.wear === 'number') s.wear = p.wear;
      if (Object.keys(s).length) c.relief = s;
    }),
    defines: guard('defines', defines),
    key: m => { const r = m[REC]; return r ? (r.clip ? r.key + 'c' : r.key) : ''; },
    compile: guard('compile', compile),
    draw: guard('draw', draw),
    prepare, enter, frame, pass,
    leave(root) { if (cur?.root === root) { cur = null; apply(); } },
    drop(root) { const S = sets.get(root); if (!S) return; release(S); sets.delete(root); if (cur === S) cur = null; },
    quality(q) { T = tierOf(q); G[15] = T.finishM || 1; },
    trim(keep, roots) {
      const used = new Set();
      for (const root of roots || []) root?.traverse(o => { if (o.isMesh) for (const m of matsOf(o)) { const c = m?.userData?.mx; if (c) used.add(MATLIB[c.id]?.tex); } });
      tex.trim(keep ?? 1, used);
    },
    reset() { slots = new WeakMap(); want = null; gen++; uploader.reset(); wrapState(); for (const S of sets.values()) for (const e of S.geos.values()) if (e.rec) queue.push(e.rec); },
    dispose() { for (const S of sets.values()) release(S); sets.clear(); stopWorker(); cur = null; tex.dispose(); uploader.dispose(); if (renderer.renderBufferDirect === outer) renderer.renderBufferDirect = inner; },
    // Live controls for review and tools.
    live,
    refresh(m) { R.sys.hook.refresh(m); },
    info: m => m[REC]?.pom || null,
    // Relief a library material gets on this tier, known before it is first drawn.
    libPom: (id, raw, scale) => { const p = libPom(id, raw, scale); return pomOn(p) ? p : null; },
    finish: m => m[REC]?.fin || null,
    geometry: o => { const e = cur?.geos.get(o.geometry); return e?.rec ? Object.defineProperty({ ...e.rec.stats, clipping: e.rec.cut, shared: e.rec.shared }, 'stand', { value: e.rec.geo }) : null; },
    async settle() {
      const S = cur;
      if (S) { while (S.sent) { collect(S, Infinity); if (S.sent) await new Promise(r => setTimeout(r, 10)); } run(S, Infinity); while (S.extra?.length) runLate(S); flush(); }
      return tex.settle();
    },
    stats: () => ({ ...(cur?.stats || stats), ms: Math.round(cur?.stats.ms || 0), pending: pendingOf(cur), cutDraws: stats.cutDraws, heightMB: +(tex.bytes() / 1e6).toFixed(1), set: cur?.look || null}),
  };
}
