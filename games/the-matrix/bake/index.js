// Lighting baked offline for each set. The renderer calls these hooks; every member is optional.
//
//   install(R) -> hooks            called once by createRenderer; may be async
//   prepare(root, def, variant, env)  a set was built and its lights adopted, before bounce light is solved; may be async
//   solve({root, def, variant, env, st, lights, box, look, sig})
//                                  return a probe grid {min, step, n, sh} in the layout of gfx/gi.js, or null to solve live
//   solved(root, def)              bounce light is in place, before probes are captured
//   defines(m, d, q, h)  key(m)  compile(m, shader, q, h)  draw(m, object, geometry)   as in relief/index.js
//   enter  leave  drop  frame  pass  quality  trim  reset  dispose  settle              as in relief/index.js
//
// Shader seams, active when the material defines MX_BLIGHT (each macro is optional):
//   MX_BSETUP                      statements before any light; mxWorldPos, mxWorldN and mxChar are set
//   MX_BSUN(L)                     multiplies sunlight
//   MX_BLAMP(L, i, A, flags)       multiplies one lamp; A.xyz is its position, A.w its range
//   MX_BDIFF(i, A, flags)          multiplies only the diffuse share of one lamp
//   MX_BIRR(irr, amb)              statements that may replace indirect irradiance
//   MX_BRAD(rad, R)                statements that may adjust probe reflections
export function install() { return {}; }
