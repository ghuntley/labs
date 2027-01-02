// Adapter between nature's material specs and render's `lit` hooks (render/gl/lighting.js).
//
// spec = { key, defines, uniforms, attrs:{name:type}, varyings:{name:type},
//   vpars, world,            // world: statements over nPos (world, editable), nNrm (world), nObj, nObjN, nModel, nUv
//   pars, surface, direct, indirect, output,   // same bodies as render's lit hooks
//   spars, shadow,           // shadow pass: declarations and statements that may discard
//   side, backLight, fog, scene, reflections, transparent, samplers, avg, bake, params }
import * as THREE from '../../three.gl.js';

const decl = (kw, o) => Object.entries(o || {}).map(([k, t]) => `${kw} ${t} ${k};`).join('\n');

export function createBridge(engine) {
  const impl = engine.impl;
  if (typeof impl?.lit !== 'function') return null;
  const host = impl.mode?.lighting === 'host';

  function lit(spec) {
    const vary = decl('varying', spec.varyings);
    const base = { color: 0xffffff, roughness: spec.roughness ?? 0.8, metalness: 0, side: spec.side ?? THREE.FrontSide };
    if (spec.transparent) { base.transparent = true; base.depthWrite = spec.depthWrite ?? true; }
    if (spec.side === THREE.DoubleSide) base.shadowSide = THREE.DoubleSide;
    const hooks = {
      key: 'nature:' + spec.key, defines: { ...(spec.defines || {}) }, uniforms: spec.uniforms || {}, params: spec.params || {},
      vertexPars: `${decl('attribute', spec.attrs)}\n${vary}\nvarying vec3 vNatN;\n${spec.vpars || ''}`,
      world: `mat4 nModel = modelMatrix;
#ifdef USE_INSTANCING
nModel = modelMatrix * instanceMatrix;
#endif
vec3 nObj = position; vec3 nObjN = normal; vec2 nUv = uv;
vec3 nPos = worldPosition.xyz; vec3 nNrm = normalize(mat3(nModel) * normal);
${spec.world || ''}
worldPosition.xyz = nPos; vNatN = nNrm;`,
      pars: `${vary}\nvarying vec3 vNatN;\n${spec.pars || ''}`,
      surface: `s.N = normalize(vNatN); ${spec.side === THREE.DoubleSide ? 'if (!gl_FrontFacing) s.N = -s.N;' : ''} s.Ng = s.N; s.albedo = vec3(1.0); s.alpha = 1.0; s.rough = 0.8;\n${spec.surface || ''}`,
      samplers: spec.samplers ?? 2, backLight: !!spec.backLight, reflections: spec.reflections ?? false, scene: !!spec.scene, fog: spec.fog ?? true, varyings: true,
    };
    for (const k of ['direct', 'indirect', 'output']) if (spec[k]) hooks[k] = spec[k];
    if (spec.shadow) { hooks.shadow = spec.shadow; hooks.shadowPars = `${vary}\n${spec.spars || ''}`; }
    if (spec.castShadow === false) hooks.castShadow = false;
    if (spec.cutaway && engine.services.nature?.options.cutaway !== false) hooks.cutaway = true;
    if (spec.bake) hooks.bake = spec.bake;
    const m = impl.lit(base, hooks);
    m.name = 'nature:' + spec.key;
    m.userData.avg = spec.avg || [0.2, 0.2, 0.2];
    return m;
  }

  // Unlit shader. The fragment code writes linear radiance through nOut(c).
  function unlit(p) {
    const fs = `vec4 nOut(vec3 c, float a){ gl_FragColor = vec4(clamp(c, 0.0, 256.0), a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
return gl_FragColor; }\n` + p.fragmentShader;
    return new THREE.ShaderMaterial({ fog: false, ...p, fragmentShader: fs });
  }

  return {
    host, lit, unlit,
    shader: p => impl.shader(p),
    get taa() { return impl.features?.aa === 'taa'; },
    get features() { return impl.features || {}; },
    setEnvironment(d) { return impl.setEnvironment?.(d); },
    updateEnvironment(d) { return impl.updateEnvironment?.(d); },
    setSunMask(m) { return impl.setSunMask?.(m); },
    addReflector(d) { return engine.addReflector ? engine.addReflector(d) : impl.addReflector?.(d) || null; },
    dispose() {},
  };
}
