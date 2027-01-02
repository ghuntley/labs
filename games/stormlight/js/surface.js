// Physically based world surfaces: silhouette parallax occlusion, imperfections, weathering, edge wear and seams.
import * as THREE from './three.js';
import { LIGHT, LIGHT_PARS, litShader, BOUNCE, rim } from './light.js';
import { groundChunks, groundUniforms } from './ground.js';

export const SURF_STATE = { q: { pom: 0, pomRange: 0, pomShadow: 0, detail: 0 }, live: new Set(), noise: null, wear: null, time: { value: 0 }, wind: { value: 1 }, wet: { value: 0 } };

/** Recompiles every surface for a new quality tier. */
export function setSurfaceTier(q) {
  const o = SURF_STATE.q; SURF_STATE.q = q;
  if (o.pom !== q.pom || o.pomShadow !== q.pomShadow || o.detail !== q.detail) for (const m of SURF_STATE.live) m.needsUpdate = true;
}

const f = v => (+v).toFixed(4);

const VERT_PARS = `
attribute vec4 aEdge; attribute vec4 aForm;
varying vec4 vEdge; varying vec4 vForm; varying vec3 vW;
uniform float uTime, uWind;`;

// Depth below the outer surface, in 0..1, including panel seams.
const RELIEF_PARS = `
uniform sampler2D tH, tH2, tWear; uniform vec4 uRel, uFin, uSeam; uniform vec3 uWearC, uSss, uChasm, uSplatC; uniform float uTile;
float gSpl = 0.0; float gLod = 0.0;
vec2 patchOff(float i){ return fract(sin(vec2(3.1, 7.3)*i + vec2(1.7, 4.1))*437.585); }
float seamAt(vec2 m){
  // m in metres; returns 1 inside a seam
  vec2 g = m/uSeam.xy; g.x += mod(floor(g.y), 2.0)*uSeam.w;
  vec2 d = (0.5 - abs(fract(g) - 0.5))*uSeam.xy;
  return 1.0 - smoothstep(uSeam.z*0.4, uSeam.z, min(d.x, d.y));
}
`;

/**
 * o: rough, metal, side, color, vc, splat, splatN, h, h2, depth (m), tile (m), macro, ground, sway, glow, detail, grain, rust, cards,
 *    wear (0..1), wearC, age (0..1), imp (0..1), cav, seam [w, h, width, stagger], sss [r,g,b], through, rim, form (has measured attributes)
 */
export function surface(map, nrm, o = {}) {
  const m = new THREE.MeshStandardMaterial({ map, normalMap: nrm, roughness: o.rough ?? 1, metalness: o.metal ?? 0, vertexColors: o.vc ?? true, side: o.side ?? THREE.FrontSide, color: o.color ?? 0xffffff });
  const S = SURF_STATE, seam = o.seam || [1, 1, 0, 0];
  const u = {
    uSplat: { value: o.splat || null }, uSplatN: { value: o.splatN || null }, uMacro: { value: S.noise }, uWet: S.wet, uTime: S.time, uWind: S.wind, uGlow: { value: o.glow || 0 },
    tH: { value: o.h || null }, tH2: { value: o.h2 || o.h || null }, tWear: { value: S.wear },
    uRel: { value: new THREE.Vector4(o.depth || 0, o.cav ?? 0.5, o.h?.image?.width || 256, o.through || 0) },
    uFin: { value: new THREE.Vector4(o.wear ?? 0.5, o.age ?? 0.6, o.imp ?? 0.5, o.grow ?? 0.5) },
    uSeam: { value: new THREE.Vector4(...seam) }, uWearC: { value: new THREE.Color(...(o.wearC || [1.3, 1.25, 1.2])) },
    uSss: { value: new THREE.Vector3(...(o.sss || [0, 0, 0])) }, uTile: { value: o.tile || 2 }, uSplatC: { value: new THREE.Color(...(o.splatC || [1, 1, 1])) }, uChasm: { value: new THREE.Vector3(...(o.chasm || [0, 1, 1])) },
  };
  if (o.bed) Object.assign(u, groundUniforms(o.bed));
  m.userData.u = u; m.userData.o = o;
  const scatterUv = !!o.macro && !o.keep, metal = o.metal > 0.5, scatter = !!o.sss, form = !!o.form;

  m.onBeforeCompile = sh => {
    const q = S.q, D = q.detail, hasH = !!o.h && D > 0, steps = hasH && o.depth > 0 ? q.pom : 0, cut = steps > 0 && form && o.cut !== false, seams = !!o.seam && D > 0;
    Object.assign(sh.uniforms, LIGHT, u);
    let vs = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS + (o.splat ? 'attribute float splat; varying float vSplat;' : ''));
    vs = vs.replace('#include <begin_vertex>', `#include <begin_vertex>
      ${o.splat ? 'vSplat = splat;' : ''}
      ${o.sway ? `{ vec4 wp = modelMatrix*vec4(position,1.0);
        #ifdef USE_INSTANCING
        wp = modelMatrix*instanceMatrix*vec4(position,1.0);
        #endif
        float k = clamp(position.y*0.6, 0.0, 1.5)*uWind; transformed.x += sin(uTime*1.7+wp.x*0.7+wp.z*0.4)*0.05*k; transformed.z += cos(uTime*1.3+wp.z*0.8)*0.04*k; }` : ''}`);
    vs = vs.replace('#include <project_vertex>', `#include <project_vertex>
      { mat4 mm = modelMatrix;
      #ifdef USE_INSTANCING
      mm = modelMatrix*instanceMatrix;
      #endif
      vW = (mm*vec4(transformed,1.0)).xyz;
      ${form ? `float sc = (length(mm[0].xyz) + length(mm[1].xyz) + length(mm[2].xyz))/3.0;
      vEdge = aEdge*sc; vForm = vec4(aForm.xy/sc, aForm.z*sc, aForm.w);` : 'vEdge = vec4(1000.0); vForm = vec4(0.0, 0.0, -10.0, 0.0);'} }`);

    const G = o.bed ? groundChunks(o, q) : null;
    const relief = G ? G.pars : `
float relief(vec2 uv){
  float h = ${hasH ? 'textureLod(tH, uv, gLod).r' : '1.0'};
  ${o.splat && hasH ? 'if (gSpl > 0.01) h = mix(h, textureLod(tH2, uv*0.8, gLod).r, gSpl);' : ''}
  float d = 1.0 - h;
  ${seams ? 'd = max(d, seamAt(uv*uTile));' : ''}
  return d;
}`;
    let fs = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uSplat, uSplatN, uMacro; uniform float uClear, uWet, uGlow, uTime; varying vec3 vW; varying vec4 vEdge; varying vec4 vForm;' + (o.splat ? 'varying float vSplat;' : '') + LIGHT_PARS + RELIEF_PARS + relief);

    if (o.cards) {
      fs = fs.replace('#include <map_fragment>', `
      vec4 sampledDiffuseColor = texture2D(map, vMapUv);
      diffuseColor.a = clamp((sampledDiffuseColor.a - 0.4)/max(fwidth(sampledDiffuseColor.a), 0.0001) + 0.5, 0.0, 1.0); sampledDiffuseColor.a = sampledDiffuseColor.a > 0.4 ? 1.0 : 0.0;
      diffuseColor *= sampledDiffuseColor; diffuseColor.rgb *= 1.0 - uWet*0.35;
      // leaves between the lens and the subject thin away
      if (vW.y > 1.0 && vViewPosition.z < uClear) { float keep = smoothstep(uClear*0.6, uClear, vViewPosition.z); if (fract(52.9829189*fract(dot(gl_FragCoord.xy + uTaaPhase*5.588238, vec2(0.06711056, 0.00583715)))) > keep) discard; }`)
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); nonPerturbedNormal = normal;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb*0.05; gScatter = uSss; gThrough = uRel.w;');
      // leaves deep in a crown see little sky, and none of them mirror it
      fs = fs.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularF90 = 0.25; material.specularColor *= 0.6; material.specularColorBlended = material.specularColor;');
      fs = litShader(fs, true).replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        vec3 wP = vW, wN = transformDirectionByInverseViewMatrix(normal, viewMatrix); vec4 fld = fieldAt(wP); ${BOUNCE}
        irradiance *= vec3(1.2, 1.25, 0.9);`)
        .replace('#include <aomap_fragment>', `{ float cao = 1.0;
        #ifdef USE_COLOR_ALPHA
        cao = vColor.a;
        #endif
        reflectedLight.indirectDiffuse *= mix(1.0, cao, 0.7); reflectedLight.indirectSpecular *= cao*0.5*(1.0 - uShut*0.6); reflectedLight.directDiffuse *= mix(1.0, cao, 0.5); }`);
      sh.vertexShader = vs; sh.fragmentShader = fs; return;
    }

    // ---------------------------------------------------------------- relief march
    const march = steps ? `
    float rD = min(uRel.x, abs(vForm.z));
    float rFade = 1.0 - smoothstep(${f(q.pomRange * 0.6)}, ${f(q.pomRange)}, camD);
    rD *= rFade;
    float hitD = 0.0; vec4 eHit = vEdge;
    if (rD > 0.0004 && frameOk) {
      vec3 R = -normalize(vViewPosition);
      float c = -dot(R, gN); vec3 lat = R + gN*c; float s = length(lat);
      vec2 duv = vec2(dot(gU, lat), dot(gV, lat));          // uv per metre travelled
      vec2 dm = vec2(dot(tU, lat), dot(tV, lat));           // metres along u and v per metre travelled
      bool canCut = ${cut ? 'vForm.z > 0.0 && gl_FrontFacing' : 'false'};
      float kk = 0.0;
      if (canCut && s > 1e-4) { vec2 w2 = dm*dm; kk = 0.8*(vForm.x*w2.x + vForm.y*w2.y)/max(w2.x + w2.y, 1e-8); }
      if (!canCut && c < 0.18) { float k2 = 0.18/max(c, 0.02); duv /= k2; dm /= k2; c = max(c, 0.02); }
      c = max(c, 0.015);
      float A = 0.5*kk*s*s, tMax = rD/c; bool exits = false;
      if (A > 1e-5) { float disc = c*c - 4.0*A*rD; if (disc < 0.0) { tMax = c/A; exits = true; } else tMax = (c - sqrt(disc))/(2.0*A); }
      if (canCut) {
        vec2 ex = vec2(dm.x > 0.0 ? vEdge.z : vEdge.x, dm.y > 0.0 ? vEdge.w : vEdge.y)/max(abs(dm), vec2(1e-5));
        float te = min(ex.x, ex.y); if (te < tMax) { tMax = te; exits = true; }
      }
      if (canCut && !exits && tMax > rD*8.0) { float k2 = tMax/(rD*8.0); duv /= k2; dm /= k2; tMax /= k2; c *= k2; A *= k2*k2; }
      tMax = min(tMax, rD*16.0);
      int n = int(mix(float(${steps}), float(${Math.max(4, steps >> 2)}), clamp(c, 0.0, 1.0)));
      float dt = tMax/float(n), t = 0.0, prevGap = relief(uv0)*rD; bool hit = prevGap <= 0.0;
      ${cut ? 'if (canCut) prevGap = max(prevGap, prevGap*0.7 - min(min(vEdge.x, vEdge.y), min(vEdge.z, vEdge.w)));' : ''}
      float jit = fract(52.9829189*fract(dot(gl_FragCoord.xy + uTaaPhase*5.588238, vec2(0.06711056, 0.00583715))))*0.6;
      #define GAP(T, G) { float d1 = (T)*c - A*(T)*(T); float r1 = relief(uv0 + duv*(T))*rD; G = r1 - d1; ${cut ? 'if (canCut) { vec2 sh1 = dm*(T); vec4 e1 = vEdge + vec4(sh1, -sh1); G = max(G, r1*0.7 - min(min(e1.x, e1.y), min(e1.z, e1.w))); }' : ''} }
      if (!hit) for (int i = 1; i <= ${steps}; i++) {
        if (i > n) break;
        float t1 = i == n ? tMax : dt*(float(i) - jit), g1; GAP(t1, g1)
        if (g1 <= 0.0) {
          float t0 = t, g0 = prevGap;
          ${D > 1 ? 'for (int j = 0; j < 3; j++) { float tm = 0.5*(t0 + t1), gm; GAP(tm, gm) if (gm <= 0.0) { t1 = tm; g1 = gm; } else { t0 = tm; g0 = gm; } }' : ''}
          t = mix(t0, t1, clamp(g0/max(g0 - g1, 1e-6), 0.0, 1.0)); hit = true; break;
        }
        prevGap = g1; t = t1;
      }
      #undef GAP
      ${cut ? 'if (!hit && exits) discard;' : ''}
      suv = uv0 + duv*t; hitD = max(t*c - A*t*t, 0.0);
      vec2 shm = dm*t; eHit = vEdge + vec4(shm, -shm);
      ${q.pomShadow ? `vec3 Lv = (viewMatrix*vec4(uSunW, 0.0)).xyz; float lc = dot(Lv, gN);
      if (lc > 0.02 && hitD > rD*0.04) {
        vec3 ll = Lv - gN*lc; vec2 luv = vec2(dot(gU, ll), dot(gV, ll))/max(lc, 0.12);
        float occ = 0.0;
        for (int i = 1; i <= ${q.pomShadow}; i++) { float up = hitD*float(i)/${f(q.pomShadow)}; float r2 = relief(suv + luv*up)*rD; occ = max(occ, ((hitD - up) - r2)/rD*(1.0 - float(i)/${f(q.pomShadow + 2)})); }
        gSunVis = mix(1.0, 1.0 - clamp(occ*5.0, 0.0, 0.85), rFade);
      }` : ''}
    }` : 'vec4 eHit = vEdge;';

    let pre = `
    vec3 wP = vW; float camD = length(vViewPosition);
    vec3 gN = normalize(vNormal);
    #ifdef DOUBLE_SIDED
    gN *= gl_FrontFacing ? 1.0 : -1.0;
    #endif
    vec3 wN = transformDirectionByInverseViewMatrix(gN, viewMatrix);
    vec2 uv0 = vMapUv, suv = vMapUv; vec2 gx = dFdx(uv0), gy = dFdy(uv0);
    vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
    vec3 fnrm = cross(px, py); float fl = length(fnrm); fnrm = fl > 1e-12 ? fnrm/fl : gN;
    vec3 c1 = cross(py, fnrm), c2 = cross(fnrm, px); float det = dot(px, c1);
    bool frameOk = abs(det) > 1e-14;
    vec3 gU = frameOk ? (c1*gx.x + c2*gy.x)/det : vec3(0.0), gV = frameOk ? (c1*gx.y + c2*gy.y)/det : vec3(0.0);
    float lu = length(gU), lv = length(gV); frameOk = frameOk && lu > 1e-5 && lv > 1e-5;
    vec3 tU = gU/max(lu, 1e-5), tV = gV/max(lv, 1e-5);
    gLod = max(0.0, log2(max(max(length(gx), length(gy))*uRel.z, 1e-4)) - 0.5);
    ${o.macro ? 'float mac = texture2D(uMacro, vW.xz*0.013 + vW.y*0.01).r, mac2 = texture2D(uMacro, vW.xz*0.071).g;' : ''}
    ${scatterUv ? `// each patch of ground takes the texture from its own place, so that no repeat shows
    float pk = textureLod(uMacro, uv0*0.045 + 0.13, 0.0).b*14.0, pi = floor(pk), pf = smoothstep(0.35, 0.65, fract(pk));
    vec2 oA = patchOff(pi), oB = patchOff(pi + 1.0); bool pB = pf > 0.5;
    vec2 pOther = pB ? oA - oB : oB - oA; float pMix = pB ? 1.0 - pf : pf;
    uv0 += pB ? oB : oA; suv = uv0;` : ''}
    ${o.splat ? (hasH ? `float hA = textureLod(tH, uv0, gLod + 1.0).r, hB = textureLod(tH2, uv0*0.8, gLod + 1.0).r;
    gSpl = smoothstep(0.42, 0.58, vSplat + (mac2 - 0.5)*0.9 + (hB - hA)*0.35);` : o.patches ? 'gSpl = smoothstep(0.42, 0.58, vSplat*0.5 + (texture2D(uMacro, vW.xz*0.009 + 0.2).g - 0.5)*2.2 + 0.3 + (mac2-0.5)*0.7);' : 'gSpl = smoothstep(0.35, 0.65, vSplat + (mac2-0.5)*0.9);') : ''}
    ${march}
    float spl = gSpl;
    float dep = ${hasH || seams ? 'relief(suv)' : '0.0'};
    `;

    // ---------------------------------------------------------------- colour, wear and weathering
    let colour = `
    vec4 sampledDiffuseColor = textureGrad(map, suv, gx, gy);
    ${scatterUv ? `float farK = smoothstep(30.0, 160.0, camD); mat2 turn = mat2(0.8, 0.6, -0.6, 0.8)*0.17;
    ${D > 0 ? `if (pMix > 0.0) sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, textureGrad(map, suv + pOther, gx, gy).rgb, pMix);` : ''}
    // far off, a larger and turned copy keeps some structure
    if (farK > 0.0) sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, textureGrad(map, turn*vMapUv + 0.37, turn*gx, turn*gy).rgb, 0.6*farK);` : ''}
    ${o.macro ? 'sampledDiffuseColor.rgb *= 0.74 + 0.52*mac;' : ''}
    ${o.splat ? `vec3 sc2 = textureGrad(uSplat, suv*0.8, gx*0.8, gy*0.8).rgb;
      ${scatterUv ? `${D > 0 ? 'if (pMix > 0.0 && spl > 0.0) sc2 = mix(sc2, textureGrad(uSplat, (suv + pOther)*0.8, gx*0.8, gy*0.8).rgb, pMix);' : ''}
      if (farK > 0.0) sc2 = mix(sc2, textureGrad(uSplat, turn*vMapUv*1.3 + 0.61, turn*gx*1.3, turn*gy*1.3).rgb, 0.55*farK);` : ''}
      sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, sc2*uSplatC*(0.75+0.5*mac), spl);` : ''}
    ${scatterUv && o.ground ? `// broad weathering seen from afar: paler scoured rock and darker drifts of crem
    vec3 broad = texture2D(uMacro, vW.xz*0.0045 + 0.5).rgb; float broadK = 0.35 + 0.65*farK;
    sampledDiffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.78, 0.76, 0.78), vec3(1.16, 1.12, 1.06), smoothstep(0.3, 0.7, broad.r))*(0.85 + 0.3*broad.g), broadK);` : ''}
    ${o.chasm ? `// level strata through every cliff, and the dark that gathers below
    float below = max(uChasm.x - wP.y, 0.0), along = wP.x*0.7 + wP.z*0.7;
    float warp = texture2D(uMacro, wP.xz*0.004).r*6.0;
    float st1 = texture2D(uMacro, vec2(along*0.0006, (wP.y + warp)*0.011)).g, st2 = texture2D(uMacro, vec2(along*0.002, (wP.y + warp)*0.045)).r;
    sampledDiffuseColor.rgb *= mix(vec3(0.78, 0.8, 0.86), vec3(1.18, 1.08, 0.98), smoothstep(0.35, 0.65, st1))*(0.8 + 0.4*st2);
    float drip = texture2D(uMacro, vec2(along*0.03, wP.y*0.002)).b; sampledDiffuseColor.rgb *= 0.82 + 0.36*drip;
    float sunReach = uChasm.y*uSunW.y/max(length(uSunW.xz), 0.05)*1.3 + 1.0 + (st2 - 0.5)*5.0;
    gSunVis *= 1.0 - smoothstep(sunReach*0.75, sunReach*1.25, below);
    float deep = 1.0 - smoothstep(0.0, uChasm.z, below); deep = 0.06 + 0.94*deep*deep;` : ''}
    ${o.detail ? 'sampledDiffuseColor.rgb = clamp(vec3(0.6) + (sampledDiffuseColor.ggg - 0.25)*2.2, 0.15, 1.2);' : ''}
    ${o.grain ? `float gr = sampledDiffuseColor.g - 0.5; sampledDiffuseColor.rgb = vec3(clamp(${o.grain.toFixed(2)}*(1.0 + gr*2.4), 0.1, 1.4));` : ''}
    ${o.rust ? 'float rust = smoothstep(0.08, 0.25, -gr); sampledDiffuseColor.rgb *= mix(vec3(1.0), vec3(1.25, 0.8, 0.55), rust*0.7);' : 'float rust = 0.0;'}
    diffuseColor *= sampledDiffuseColor;
    #ifdef USE_COLOR
    diffuseColor.rgb *= vColor.rgb;
    #endif
    float vao = 1.0;
    #ifdef USE_COLOR_ALPHA
    vao = vColor.a;
    #endif
    vec4 fld = fieldAt(wP);

    // masks in metres on the surface
    vec2 mtr = suv*uTile;
    vec3 wm = textureGrad(tWear, mtr*0.37, gx*uTile*0.37, gy*uTile*0.37).rgb;
    ${D > 0 ? 'vec3 wf = textureGrad(tWear, mtr*1.31 + 0.21, gx*uTile*1.31, gy*uTile*1.31).rgb;' : 'vec3 wf = vec3(wm.r, 0.0, wm.b);'}
    float age = uFin.y*uAge.w, upright = 1.0 - abs(wN.y), top = smoothstep(0.55, 0.9, wN.y);

    // edge wear: chipped along convex edges and on raised relief
    float eMin = min(min(eHit.x, eHit.y), min(eHit.z, eHit.w));
    float eW = clamp(abs(vForm.z)*1.6, 0.012, 0.09);
    float chip = wf.b*0.6 + wm.b*0.6;
    float worn = clamp((1.0 - eMin/eW)*1.5 - chip*0.9 + 0.15, 0.0, 1.0);
    worn = max(worn, vForm.w*smoothstep(0.35, 0.7, wf.b));
    ${hasH ? 'worn = max(worn, smoothstep(0.12, 0.0, dep)*smoothstep(0.55, 0.8, wm.b)*0.5);' : ''}
    worn = smoothstep(0.1, 0.5, worn)*uFin.x;
    diffuseColor.rgb = mix(diffuseColor.rgb, ${metal ? 'min(diffuseColor.rgb*uWearC + 0.04, vec3(1.0))' : 'diffuseColor.rgb*uWearC'}, worn);
    rust *= 1.0 - worn;

    // weathering: grime rising from the ground and gathering in hollows, streaks down walls, dust on top, growth in damp corners
    float hollow = clamp(dep*1.2 + (1.0 - vao)*1.3, 0.0, 1.0);
    ${o.ground ? 'float low = 0.0;' : `float low = 1.0 - smoothstep(0.0, 0.5 + wm.r*1.3, wP.y - ${f(o.base || 0)}); low *= smoothstep(-8.0, -3.0, wP.y - ${f(o.base || 0)});`}
    float grime = clamp((low*0.9 + hollow*0.55 + (wm.r - 0.55)*1.2)*uAge.x*age*1.6, 0.0, 0.85);
    ${D > 0 && !o.ground ? `vec2 sq = vec2((vW.x + vW.z)*0.9, vW.y*0.07);
    float streak = smoothstep(0.55, 0.8, texture2D(tWear, sq).r)*upright*age*uAge.x; grime = max(grime, streak*0.6);` : ''}
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*uGrimeC*1.6 + uGrimeC*0.08, grime);
    ${o.ground ? 'float dust = 0.0;' : `float dust = top*smoothstep(0.3, 0.75, wm.r + dep*0.4)*uAge.y*age; diffuseColor.rgb = mix(diffuseColor.rgb, uDustC, dust*0.6);`}
    float grow = 0.0;
    ${D > 0 ? `float gk = uAge.z*uFin.w; if (gk > 0.08) { grow = smoothstep(0.0, 0.15, (wm.r - 0.5)*0.8 + (wf.r - 0.5)*0.4 + hollow*0.12 + low*0.12 + top*0.08 + gk*0.4 - 0.5);
      diffuseColor.rgb = mix(diffuseColor.rgb, uGrowC*(0.5 + 0.7*wf.b), grow*0.7); }` : ''}
    ${seams ? 'float sm = seamAt(mtr); diffuseColor.rgb *= 1.0 - sm*0.55;' : ''}

    // rain darkens and pools in hollows
    float wet = uWet*${o.ground ? 'smoothstep(0.3, 0.7, mac2 + dep*0.35)' : '(0.45 + 0.4*top)'};
    float pool = ${o.ground ? 'uWet*smoothstep(0.55, 0.8, dep*0.6 + mac2*0.7)' : '0.0'};
    diffuseColor.rgb *= 1.0 - max(wet, pool)*${metal ? '0.1' : '0.35'};
    `;

    let rough = `
    vec4 nr = textureGrad(normalMap, suv, gx, gy); ${scatterUv && D > 0 ? 'if (pMix > 0.0) nr = mix(nr, textureGrad(normalMap, suv + pOther, gx, gy), pMix);' : ''}
    ${o.splat ? 'nr = mix(nr, textureGrad(uSplatN, suv*0.8, gx*0.8, gy*0.8), spl);' : ''}
    float roughnessFactor = clamp(${o.grain ? 'roughness*(0.55 + nr.b*0.9)' : 'roughness*nr.b'}, 0.05, 1.0);
    // imperfections: smudges and fine scratches break up reflections
    float imp = uFin.z;
    roughnessFactor += ((wm.r - 0.5)*0.35 + (wf.r - 0.5)*0.15)*imp + wf.g*0.3*imp;
    roughnessFactor = mix(roughnessFactor, ${metal ? '0.22' : o.polish ? '0.35' : 'roughnessFactor*0.85'}, worn*0.8);
    roughnessFactor = mix(roughnessFactor, 0.95, max(max(grime*0.6, dust), grow));
    roughnessFactor = clamp(roughnessFactor, 0.05, 1.0);
    roughnessFactor = mix(roughnessFactor, 0.3, wet); roughnessFactor = mix(roughnessFactor, 0.06, pool);`;

    const metalness = `float metalnessFactor = metalness*(1.0 - rust*0.7)*(1.0 - max(grime*0.7, max(dust, grow)));`;

    let normal = `{ vec3 mapN = vec3(nr.xy*2.0-1.0, 0.0); mapN.y = -mapN.y; mapN.z = sqrt(max(0.0, 1.0-dot(mapN.xy,mapN.xy))); mapN.xy *= normalScale${scatterUv ? '*(1.0 - 0.5*farK)' : ''};
      ${scatterUv && o.ground ? 'if (farK > 0.0) { vec2 fn = textureGrad(normalMap, turn*vMapUv + 0.37, turn*gx, turn*gy).xy*2.0 - 1.0; mapN.xy += vec2(fn.x, -fn.y)*turn*(1.1*farK); }' : ''}
      ${D > 1 ? `vec2 fo = vec2(0.004); float sx = textureGrad(tWear, mtr*1.31 + 0.21 + vec2(fo.x, 0.0), gx*uTile*1.31, gy*uTile*1.31).g - wf.g, sy = textureGrad(tWear, mtr*1.31 + 0.21 + vec2(0.0, fo.y), gx*uTile*1.31, gy*uTile*1.31).g - wf.g;
      mapN.xy += vec2(sx, sy)*0.5*imp;` : ''}
      ${seams ? `vec2 so = vec2(uSeam.z); mapN.xy += vec2(seamAt(mtr + vec2(so.x, 0.0)) - seamAt(mtr - vec2(so.x, 0.0)), seamAt(mtr + vec2(0.0, so.y)) - seamAt(mtr - vec2(0.0, so.y)))*0.6;` : ''}
      mapN.xy *= 1.0 - pool;
      normal = normalize(tbn*mapN);
      ${form && D > 0 ? `// softened arris on hard edges
      float bw = clamp(abs(vForm.z)*0.25, 0.004, 0.015);
      vec2 bend = vec2(max(1.0 - eHit.z/bw, 0.0) - max(1.0 - eHit.x/bw, 0.0), max(1.0 - eHit.w/bw, 0.0) - max(1.0 - eHit.y/bw, 0.0));
      normal = normalize(normal + (tU*bend.x + tV*bend.y)*0.8);` : ''}
    }`;

    if (G) { pre = pre.slice(0, pre.indexOf('gLod = max')) + G.pre + march + G.post; ({ colour, rough, normal } = G); }
    fs = fs.replace('#include <map_fragment>', pre + colour).replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', rough).replace('#include <metalnessmap_fragment>', metalness).replace('#include <normal_fragment_maps>', normal);
    // dry earth and rough stone throw back little light at a glance
    if (o.matte) fs = fs.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      { float dry = 1.0 - max(wet, pool); material.specularF90 = mix(1.0, ${f(o.matte)}, dry); material.specularColor *= mix(1.0, 0.7, dry); material.specularColorBlended = mix(material.specularColor, diffuseColor.rgb, metalnessFactor); }`);
    fs = fs.replace('#include <emissivemap_fragment>', `${o.glow ? 'totalEmissiveRadiance += diffuseColor.rgb*uGlow;' : ''} ${scatter ? 'gScatter = uSss; gThrough = uRel.w;' : ''}`);
    fs = litShader(fs, scatter);
    fs = fs.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      wN = transformDirectionByInverseViewMatrix(normal, viewMatrix); ${BOUNCE}`);
    fs = fs.replace('#include <aomap_fragment>', `{
      float ao = vao*(1.0 - uRel.y*smoothstep(0.15, 1.0, dep));
      ${G ? G.ao : ''}
      ${o.ground ? 'ao *= 1.0 - fld.a;' : 'ao *= 1.0 - fld.a*0.6*(1.0 - smoothstep(0.0, 0.8, wP.y));'}
      if (uRoom.w > 0.0) { vec3 rd = max(vec3(uRoom.x - abs(wP.x), min(wP.y, uRoom.y - wP.y), uRoom.z - abs(wP.z)), 0.0);
        float mid = max(min(rd.x, rd.y), min(max(rd.x, rd.y), rd.z)); ao *= 1.0 - uRoom.w*(1.0 - smoothstep(0.0, 1.6, mid)); }
      ${o.chasm ? 'ao *= deep; reflectedLight.directDiffuse *= deep;' : ''}
      reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= 1.0 - uShut*0.6;
      reflectedLight.indirectSpecular *= computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), ao, material.roughness);
      reflectedLight.directDiffuse *= mix(1.0, ao, 0.45); reflectedLight.directSpecular *= mix(1.0, ao, 0.6);
    } ${o.rim ? rim(o.rim) : ''}`);
    sh.vertexShader = vs; sh.fragmentShader = fs;
  };
  m.customProgramCacheKey = () => ['s2', S.q.pom, S.q.pomShadow, S.q.pomRange, S.q.detail, !!o.h, o.depth > 0, form, o.cut !== false, !!o.splat, !!o.macro, !!o.ground, !!o.keep, !!o.sway, !!o.glow, !!o.detail, !!o.cards, o.grain || 0, !!o.rust, metal, scatter, !!o.seam, !!o.polish, o.rim || 0, !!o.chasm, o.matte || 0, !!o.patches, o.base || 0, o.bed ? [o.bed.loose, o.bed.two, o.bed.S, o.bed.fine].join() : 0].join();
  S.live.add(m); m.addEventListener('dispose', () => S.live.delete(m));
  return m;
}
