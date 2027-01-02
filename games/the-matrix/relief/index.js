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
import { pomOf, libPom, parse, clamp } from './config.js';
import { patchLib, patchCustom, decodeOnly } from './patch.js';

export const LIB_KEYS = ['pom', 'finish'];

const REC = Symbol('relief');
const tierOf = q => TIERS[q?.tier] || TIERS[['min', 'low', 'medium', 'high', 'ultra'][clamp(q?.detail | 0, 0, 4)]];

export function install(R) {
  const THREE = R.THREE, renderer = R.renderer, debug = R.debug || {};
  const G = new Float32Array(16), uG = { value: G };
  G[2] = 1; G[3] = 1;
  let T = tierOf(R.q);
  const live = { pom: 1, shadow: 1, reach: 1 };

  // ------------------------------------------------------------ per-draw values
  const gl = renderer.getContext();
  const ON = [1, 1, 1, 1], OFF = [0, 1, 1, 1];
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

  const warned = new Set();
  const guard = (what, fn, dflt) => (...a) => { try { return fn(...a); } catch (e) { if (!warned.has(what)) { warned.add(what); console.warn('relief: ' + what, e); } return dflt; } };

  function rec(m) { return m[REC] || (m[REC] = { u: { value: new Float32Array(24) }, pom: null, on: false, key: '' }); }

  function settings(m) {
    const u = m.userData || {}, c = u.mx;
    if (c) {
      if (c.kind !== 'std' || !c.n || !m.normalMap || m.transparent) return null;
      const saved = c.relief || {};
      return libPom(c.id, u.pom !== undefined ? u.pom : saved.pom, saved.scale ?? 1);
    }
    if (!u.pom || !m.normalMap || m.normalMapType === THREE.ObjectSpaceNormalMap) return null;
    return pomOf(u.pom);
  }
  const isFx = (m, h) => {
    if (m.userData?.fxRefl !== undefined) return true;
    if (!h?.innerKey) return false;
    try { return String(h.innerKey.call(m)).includes('|fx:'); } catch { return false; }
  };

  function defines(m, d, q, h) {
    const u = m.userData || {}, lib = !!u.mx;
    if (!m.isMeshStandardMaterial) return;
    const packed = !lib && !!u.pom;
    if (packed) d.MX_XDEC = '';
    T = tierOf(q);
    const r = m[REC]; if (r) { r.on = false; r.key = ''; }
    if (!T.on || debug.nopom || h.char || isFx(m, h)) return;
    const pom = settings(m);
    if (!pom || (!pom.asked && pom.depth < T.minDepthM)) return;
    const R0 = rec(m), a = R0.u.value;
    R0.pom = pom; R0.on = true;
    a[0] = pom.depth; a[1] = 1 / Math.max(pom.hi - pom.lo, 0.05); a[2] = pom.lo; a[3] = pom.shadow;
    a[4] = clamp(pom.depth * TUNE.depthReach, Math.min(TUNE.minReachM, T.fadeM), T.fadeM);
    a[5] = pom.cut ? 1 : 0; a[6] = !lib && !m.aoMap ? TUNE.cavity : 0;
    d.MX_XPOM = T.level; delete d.MX_XDEC;
    if (T.shadowSteps) d.MX_XLIGHT = '';
    R0.key = '|rl' + T.level;
  }

  function compile(m, sh, q) {
    const d = m.defines || {};
    if ('MX_XDEC' in d) { sh.fragmentShader = decodeOnly(sh.fragmentShader); return; }
    if (!('MX_XPOM' in d)) return;
    const r = rec(m), t = tierOf(q);
    let fs = null;
    try { fs = m.userData.mx ? patchLib(sh.fragmentShader, t) : patchCustom(sh.fragmentShader, t); } catch (e) { console.warn('relief: compile', e); }
    if (!fs) {
      fs = m.userData.mx ? sh.fragmentShader : decodeOnly(sh.fragmentShader);
      sh.fragmentShader = '#define MX_XSUN(L) 1.0\n#define MX_XLAMP(L, i) 1.0\n#define MX_XAFTER(L)\n' + fs;
      return;
    }
    sh.uniforms.rlG = uG; sh.uniforms.rlM = r.u;
    sh.fragmentShader = fs;
  }

  function meshOff(o) {
    for (let p = o, i = 0; p && i < 4; p = p.parent, i++) {
      const u = p.userData; if (!u) continue;
      if (u.pom !== undefined) { const v = parse(u.pom); return v === false || v === 0; }
      if (u.fx === true || u.fxSurface) return true;
    }
    return false;
  }
  function draw(m, o) {
    const r = m[REC];
    if (!r || !r.on) { want = null; return; }
    if (o.__rlOff === undefined || o.__rlP !== o.parent) { o.__rlOff = meshOff(o) || !!o.isSkinnedMesh; o.__rlP = o.parent; }
    want = o.__rlOff ? OFF : ON;
  }

  return {
    built: guard('built', (m, id, p) => {
      const c = m.userData.mx; if (!c) return;
      const s = {};
      if (p.pom !== undefined) s.pom = p.pom;
      if (p.finish !== undefined) s.finish = p.finish;
      if (typeof p.scale === 'number' && p.scale !== 1) s.scale = p.scale;
      if (Object.keys(s).length) c.relief = s;
    }),
    defines: guard('defines', defines),
    key: m => m[REC]?.key || '',
    compile: guard('compile', compile),
    draw: guard('draw', draw),
    frame() {
      const cam = R.camera, hgt = R.sys?.post?.h || renderer.domElement.height || 720;
      G[1] = 2 / ((cam.projectionMatrix.elements[5] || 1) * hgt);
      G[2] = live.reach; G[3] = live.shadow;
    },
    pass(main) { G[0] = main ? live.pom : 0; if (!main) want = null; },
    quality(q) { T = tierOf(q); },
    reset() { slots = new WeakMap(); want = null; wrapState(); },
    // Live controls for review and tools.
    live,
    refresh(m) { R.sys.hook.refresh(m); },
    info: m => m[REC]?.pom || null,
  };
}
