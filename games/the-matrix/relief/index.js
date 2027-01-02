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

export const LIB_KEYS = ['pom', 'finish'];

export function install(R) {
  return {
    defines(m, d) { if (m.userData.pom && !m.userData.mx) d.MX_XPOM = ''; },
    compile(m, shader) {
      if (!m.defines || !('MX_XPOM' in m.defines)) return;
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>',
        R.THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.z = sqrt(max(1.0 - dot(mapN.xy, mapN.xy), 0.05));\nmapN.xy *= normalScale;'));
    },
  };
}
