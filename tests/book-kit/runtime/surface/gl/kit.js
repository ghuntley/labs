// Lights surfaces through the kit engine's lit() hooks.

import * as THREE from '../../three.gl.js';

const HOOKS = {
  key: 'surface1',
  pars: `
void sfKitSurface(inout KitSurface s){
  #ifdef KIT_TAA
  sfJit = kitNoise();
  #endif
  sfKitEval(s.V);
  s.albedo = sfAlb; s.rough = sfRough; s.metal = sfMetal; s.N = sfN; s.Ng = sfNg;
  s.ao *= sfAO; s.specular *= sfSpec; s.emissive += sfEmit;
}
`,
  surface: 'sfKitSurface(s);',
  direct: `
l.color *= sfKitLight(l.L, l.type == KIT_SUN, l.color);
kitBRDF(s, l, diffuse, specular);
diffuse += sfKitScatter(l.L, l.unshadowed * l.shadow) * l.diffuse;`,
  indirect: `
kitAmbient(s, i, diffuse, specular);
specular += sfKitSheen(i.E * i.ao);`,
  output: 'color = sfKitOut(color, kitExposure());',
};

const CUT = {
  shadowPars: `uniform sampler2D sfA; uniform vec4 sfM[23];`,
  shadow: `vec2 q = (vKitUv + sfM[1].zw) * sfM[1].xy; q = mat2(sfM[2].x, sfM[2].y, -sfM[2].y, sfM[2].x) * q; if (texture(sfA, q).a < 0.5) discard;`,
};

function glue(o, lamps) {
  return /* glsl */`
float sfFaceK = 1.0;
void sfKitEval(vec3 V){
  #ifdef DOUBLE_SIDED
  sfFaceK = gl_FrontFacing ? 1.0 : -1.0;
  #endif
  sfEval(V, sfFaceK);
  ${o.offset ? `{
    vec3 q = mix(vSfW, sfP, 1.0 - smoothstep(sfM[20].y * 0.7, max(sfM[20].y, 0.01), length(vSfW - cameraPosition)));
    float vz = (viewMatrix * vec4(q, 1.0)).z;
    float cz = vSfZ.x * vz + vSfZ.y, cw = vSfZ.z * vz + vSfZ.w;
    #ifdef USE_REVERSED_DEPTH_BUFFER
    gl_FragDepth = vSfZ.z == 0.0 && vSfZ.w == 0.0 ? gl_FragCoord.z : min(cz / cw, gl_FragCoord.z);
    #else
    gl_FragDepth = vSfZ.z == 0.0 && vSfZ.w == 0.0 ? gl_FragCoord.z : max(cz / cw * 0.5 + 0.5, gl_FragCoord.z);
    #endif
  }` : ''}
}
${o.lite ? `
float sfKitLight(vec3 L, bool sun, vec3 c){ return 1.0; }
vec3 sfKitScatter(vec3 L, vec3 c){ return vec3(0.0); }
vec3 sfKitSheen(vec3 E){ return vec3(0.0); }
vec3 sfKitOut(vec3 c, float ex){ return c; }
` : `
int sfShN = 0;
float sfKitLight(vec3 L, bool sun, vec3 c){
  float nl = dot(sfN, L);
  if (nl <= 0.0) return 1.0;
  float k = 1.0;
  ${o.pom ? `if (sfShK > 0.01 && dot(c, c) > 1e-5 && (sun || sfShN < ${lamps})) { k = sfShadow(L); if (!sun) sfShN++; }` : ''}
  // micro-shadowing: cavities also hide from grazing direct light
  return k * mix(sfSat(nl + 2.0 * sfAO * sfAO - 0.65), 1.0, 0.5 + 0.5 * sfWaterK);
}
vec3 sfKitScatter(vec3 L, vec3 c){
  float w = sfM[16].y;
  if (w <= 0.0) return vec3(0.0);
  float d = dot(sfNg, L);
  float wrap = max(sfSat((d + w) / (1.0 + w)) - sfSat(d), 0.0);
  return c * (wrap * 0.38) * sfAlb * sfAlb * (1.0 - sfMetal) * 2.0;
}
vec3 sfKitSheen(vec3 E){
  float w = sfM[16].x;
  if (w <= 0.0) return vec3(0.0);
  float f = 1.0 - sfSat(dot(sfN, sfNorm(cameraPosition - vSfW, sfN)));
  f *= f; f *= f;
  return E * (0.318 * f * w * 0.5) * (sfAlb * 1.5 + 0.04);
}
vec3 sfKitOut(vec3 c, float ex){
  if (sfG[0].w < 0.5) return c;
  vec3 d = sfG[0].w < 1.5 ? sfDbg : sfG[0].w < 2.5 ? sfAlb : sfG[0].w < 3.5 ? sfN * 0.5 + 0.5 : sfG[0].w < 4.5 ? vec3(sfRough) : sfG[0].w < 5.5 ? vec3(sfHit) : vec3(sfAO);
  return d * 0.8 / max(ex, 1e-3);
}`}
`;
}

export const samplersOf = o => (o.lite ? 1 : 5 + (o.emit ? 1 : 0) + (o.layer ? 3 : 0));

// lit() keeps its hook table on the material. Finding it lets a live material change program.
function tableOf(m) {
  for (const s of Object.getOwnPropertySymbols(m)) { const v = m[s]; if (v && v.hooks && typeof v.hash === 'string') return v; }
  return null;
}

export function kitPatch(ctx) {
  const impl = ctx.engine.impl;

  function code(rec, st) {
    const s = st.src(), o = st.o;
    const zv = o.offset ? 'varying vec4 vSfZ;\n' : '';
    // Projection terms of whichever camera draws this, so depth stays right in probe passes.
    const zb = o.offset ? 'vSfZ = abs(projectionMatrix[0][2]) + abs(projectionMatrix[1][2]) > 1e-6 ? vec4(0.0) : vec4(projectionMatrix[2][2], projectionMatrix[3][2], projectionMatrix[2][3], projectionMatrix[3][3]);\n' : '';
    st.vpars = s.vpars + zv; st.vmain = s.vmain + zb;
    return {
      key: st.key,
      pars: zv + s.fpars + glue(o, ctx.T.lamps || 0) + HOOKS.pars,
      samplers: Math.min(samplersOf(o), 8) - 1,   // the engine counts one for the chained compile
    };
  }

  return {
    kit: true,
    make(rec, st, init) {
      const p = rec.o;
      const c = code(rec, st);
      // The vertex body goes in ahead of lit(), which leaves the engine's shared shadow program in use.
      const m = new THREE.MeshStandardMaterial({ ...init, roughness: rec.p.rough });
      m.onBeforeCompile = sh => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', () => '#include <common>\n' + st.vpars)
          .replace('#include <project_vertex>', () => '#include <project_vertex>\n' + st.vmain);
      };
      impl.lit(m, { ...HOOKS, ...c, bridge: false, ...(p.bake ? { bake: p.bake } : {}), ...(rec.p.cut && !rec.p.triplanar ? CUT : {}),
        uniforms: rec.U, cutaway: p.cutaway ?? true, backLight: rec.p.scatter > 0 && ctx.T.level > 0, ...(p.receiveShadow === false ? { receiveShadow: false } : {}) });
      st.kit = m.userData.kit; st.table = tableOf(m); st.base = st.table?.hash;
      return m;
    },
    rebuild(rec, st) {
      const t = st.table; if (!t) return;
      Object.assign(t.hooks, code(rec, st));
      t.hash = st.base + '|' + st.key;
      // re-applying the bake makes the engine recount samplers
      if (rec.o.bake) { st.kit.setBake(null); st.kit.setBake(rec.o.bake); }
      st.m.needsUpdate = true;
    },
    setLight(rec, st, s) { st.kit.setLight(s); },
    setBake(rec, b) { rec.o.bake = b; for (const st of rec.states) st.kit.setBake(b); },
    forward(rec, n, v) { for (const st of rec.states) st.kit.set(n, v); },
  };
}
