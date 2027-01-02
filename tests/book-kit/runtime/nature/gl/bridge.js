// Adapter between nature's material specs and the render backend's lighting (render/gl/lighting.js).
// Every nature material is described once as a spec; this file turns it into a kit `lit` material,
// or into a stand-in when the backend has none.
//
// spec = { key, defines, uniforms, attrs:{name:type}, varyings:{name:type},
//   vpars, world,            // world: statements over nPos (world, editable), nNrm (world), nObj, nObjN, nModel, nUv
//   pars, surface, direct, indirect, output,   // same bodies as render's lit hooks
//   spar, shadow,            // shadow pass: declarations and statements that may discard
//   side, cutout:{map, alphaTest}, backLight, fog, scene, planar, samplers, avg, bake }
import * as THREE from '../../three.gl.js';
import { createFallback, fallbackLit, fallbackShader } from './fallback.js';

const decl = (kw, o) => Object.entries(o || {}).map(([k, t]) => `${kw} ${t} ${k};`).join('\n');

function parts(spec) {
  const vary = decl('varying', spec.varyings);
  return {
    vdecl: `${decl('attribute', spec.attrs)}\n${vary}\n${spec.vpars || ''}`,
    vbody: `mat4 nModel = modelMatrix;
#ifdef USE_INSTANCING
nModel = modelMatrix * instanceMatrix;
#endif
vec3 nObj = position; vec3 nObjN = normal; vec2 nUv = uv;
vec3 nPos = (nModel * vec4(position, 1.0)).xyz; vec3 nNrm = normalize(mat3(nModel) * normal);
${spec.world || ''}`,
    fdecl: `${vary}\n${spec.pars || ''}`,
    sdecl: `${vary}\n${spec.spars || ''}`,
  };
}

export function createBridge(engine) {
  const impl = engine.impl || {};
  const native = typeof impl.lit === 'function';
  const fb = native ? null : createFallback(engine);

  function lit(spec) {
    const P = parts(spec);
    let m;
    if (native) {
      const base = { color: 0xffffff, roughness: spec.roughness ?? 0.8, metalness: 0, side: spec.side ?? THREE.FrontSide };
      if (spec.cutout?.map) { base.map = spec.cutout.map; base.alphaTest = spec.cutout.alphaTest ?? 0.5; }
      if (spec.transparent) base.transparent = true;
      const hooks = {
        key: 'nature:' + spec.key, defines: { KIT_Q: engine.q.level, ...(spec.defines || {}) }, uniforms: spec.uniforms || {},
        vertexPars: `${P.vdecl}\nvarying vec3 vKitN;`,
        world: `{ ${P.vbody}\nworldPosition.xyz = nPos; vKitN = nNrm; }`,
        pars: `${P.fdecl}\nvarying vec3 vKitN;`,
        surface: `s.N = normalize(vKitN); ${spec.side === THREE.DoubleSide ? 'if (!gl_FrontFacing) s.N = -s.N;' : ''} s.Ng = s.N; s.albedo = vec3(1.0); s.alpha = 1.0; s.ao = 1.0; s.custom0 = vec4(0.0); s.custom1 = vec4(0.0);\n${spec.surface || ''}`,
        samplers: spec.samplers ?? 2, backLight: !!spec.backLight, reflections: spec.reflections ?? false, scene: !!spec.scene, fog: spec.fog ?? true, varyings: true,
      };
      for (const k of ['direct', 'indirect', 'output']) if (spec[k]) hooks[k] = spec[k];
      if (spec.shadow) { hooks.shadow = spec.shadow; hooks.shadowPars = P.sdecl; }
      if (spec.bake) hooks.bake = spec.bake;
      m = impl.lit.length >= 3 ? impl.lit(engine, base, hooks) : impl.lit(base, hooks);
    } else m = fallbackLit(fb, engine, spec, P);
    m.userData.avg = spec.avg || [0.2, 0.2, 0.2];
    const prev = m.userData.kit || {};
    const U = spec.uniforms || {};
    m.userData.kit = {
      setLight() {}, setBake() {}, ...prev,
      set(name, v) { const u = U[spec.params?.[name] || name]; if (!u) return prev.set?.(name, v); if (u.value?.fromArray && v?.length) u.value.fromArray(v); else if (u.value?.setRGB && v?.length) u.value.setRGB(v[0], v[1], v[2]); else u.value = v; },
      get(name) { const u = U[spec.params?.[name] || name]; return u ? u.value : prev.get?.(name); },
    };
    return m;
  }

  function shader(p) {
    if (native && typeof impl.shader === 'function') {
      const q = { ...p, defines: { KIT_Q: engine.q.level, ...(p.defines || {}) } }; delete q.planar;
      return impl.shader.length >= 2 ? impl.shader(engine, q) : impl.shader(q);
    }
    return fallbackShader(fb || createFallback(engine), engine, p);
  }

  const target = native ? impl : fb;
  return {
    native, fb, lit, shader,
    hasTAA: native && engine.q.level >= 2 && impl.features?.taa !== false,
    hasA2C: !native && engine.q.level >= 2,
    setEnvironment(d) { return target.setEnvironment?.(d); },
    updateEnvironment(d) { return (target.updateEnvironment || target.setEnvironment)?.call(target, d); },
    setSunMask(m) { return target.setSunMask?.(m); },
    addReflector(d) { return target.addReflector?.(d) || null; },
    sync() { fb?.sync(); },
    dispose() { fb?.dispose(); },
  };
}
