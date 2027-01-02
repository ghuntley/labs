// Injects baked light into three's physical materials. Owned by `light`; the interface is fixed in core/lighting.js.
import * as THREE from '../three.js';

const K = 4;
export const MAX_PROBES = 8, MAX_LAMPS = 8;
const v4s = n => ({ value: Array.from({ length: n }, () => new THREE.Vector4()) });

// Shared by every bound material.
export const G = {
  uBsGain: { value: new THREE.Vector4(1, 1, 1, 0) },   // gain on baked light, gain on reflections, share of live lamp diffuse kept, mode of the scene's directional light (0 sun, 1 character shadows only)
  uBsTint: { value: new THREE.Color(1, 1, 1) },
  uBsGrp: { value: new THREE.Vector3(0, 0, 0) },        // gain - 1 of each animated group
  uBsKey: { value: new THREE.Vector4(0, 1, 0, 0) },     // world direction of the shadow-casting key, strength of character shadows on the set
  uBsMisc: { value: new THREE.Vector4(1, 0.5, 0.25, 1) }, // baked highlight strength, reference level, volume offset (m), character shadow on keys
  tBsVol: { value: null }, uBsVolMin: { value: new THREE.Vector3() }, uBsVolInv: { value: new THREE.Vector3(1, 1, 1) }, uBsVol: { value: 0 }, uBsVolZ: { value: new THREE.Vector2(1, 0) },
  tBsProbe: { value: null }, uBsPA: { value: new THREE.Vector4(0, 0, 1, 0) }, // 1/atlas w, 1/atlas h, decode scale, count
  uBsPL: v4s(5), uBsPP: v4s(MAX_PROBES), uBsPLo: v4s(MAX_PROBES), uBsPHi: v4s(MAX_PROBES),
  uBsSunC: { value: new THREE.Color(0, 0, 0) },
  uBsLP: v4s(MAX_LAMPS), uBsLC: v4s(MAX_LAMPS), uBsLD: v4s(MAX_LAMPS), uBsLN: { value: new THREE.Vector4(0, 1, 0, 0) }, // hybrid lamps: pos+range, colour+softening, dir+focus; count, gain
};

const DECODE = 'vec3 bsDecode(vec3 c, float s){ return (exp2(c*12.)-1.)/255.*s; }';
const COMMON = `
uniform vec4 uBsGain, uBsKey, uBsMisc; uniform vec3 uBsTint, uBsGrp, uBsSunC;
float bsOnF = 0., bsSun = 1., bsSpec = 1., bsSh = 1., bsRef = 0.; vec3 bsE = vec3(0.), bsW = vec3(0.), bsD = vec3(0.);
float bsLum(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }
vec3 bsNorm(vec3 v, vec3 f){ float l = dot(v,v); return l > 1e-10 ? v*inversesqrt(l) : f; }
`;
const OBJ = `
uniform vec4 uBsSH[4]; uniform vec4 uBsKD[${K}]; uniform vec4 uBsKC[${K}]; uniform vec4 uBsO; uniform vec4 uBsRim; // x on, y sun, z spec, w keys
vec3 bsSH(vec3 n){ return max(uBsSH[0].rgb + uBsSH[1].rgb*n.x + uBsSH[2].rgb*n.y + uBsSH[3].rgb*n.z, 0.); }`;
export const VOL = `
uniform highp sampler3D tBsVol; uniform vec3 uBsVolMin, uBsVolInv; uniform float uBsVol; uniform vec2 uBsVolZ;
vec3 bsVolQ(vec3 P){ vec3 q = clamp((P - uBsVolMin)*uBsVolInv, 0., 1.); q.z = clamp(q.z, uBsVolZ.x, 1.-uBsVolZ.x)*uBsVolZ.y; return q; }
vec4 bsVolAt(vec3 q, float k){ return texture(tBsVol, vec3(q.xy, q.z + k*uBsVolZ.y)); }`;
const HYB = `
uniform vec4 uBsLP[${MAX_LAMPS}], uBsLC[${MAX_LAMPS}], uBsLD[${MAX_LAMPS}], uBsLN; vec4 bsVis = vec4(1.); vec3 bsDir = vec3(0.); float bsD0 = 0.;`;

const PROBE = `
uniform sampler2D tBsProbe; uniform vec4 uBsPA; uniform vec4 uBsPL[5]; uniform vec4 uBsPP[${MAX_PROBES}], uBsPLo[${MAX_PROBES}], uBsPHi[${MAX_PROBES}];
int bsPick(vec3 p){ int best = 0; float bd = 1e9;
  for (int i = 0; i < ${MAX_PROBES}; i++) { if (float(i) >= uBsPA.w) break;
    vec3 o = max(max(uBsPLo[i].xyz - p, p - uBsPHi[i].xyz), 0.); float d = dot(o,o)*16. + dot(p-uBsPP[i].xyz, p-uBsPP[i].xyz)*.02 + uBsPLo[i].w;
    if (d < bd) { bd = d; best = i; } }
  return best; }
vec3 bsTap(int i, int l, vec2 uv){ vec4 r = uBsPL[l]; vec2 px = uBsPA.xy*.5/r.zw;
  uv = vec2(fract(uv.x), clamp(uv.y, px.y, 1.-px.y));
  return textureLod(tBsProbe, r.xy + vec2(0., float(i)*uBsPA.z) + uv*r.zw, 0.).rgb; }
vec3 bsProbe(int i, vec3 d, vec3 p, float rough){
  if (uBsPHi[i].w > .5) { vec3 inv = 1./(d + vec3(equal(d, vec3(0.)))*1e-5); vec3 q = clamp(p, uBsPLo[i].xyz, uBsPHi[i].xyz);
    vec3 tm = max((uBsPHi[i].xyz-q)*inv, (uBsPLo[i].xyz-q)*inv); float t = max(min(min(tm.x,tm.y),tm.z), 0.);
    d = bsNorm(mix(bsNorm(q + d*t - uBsPP[i].xyz, d), d, rough*rough*.6), d); }
  vec2 uv = vec2(atan(d.z, d.x + 1e-7)*.15915494+.5, acos(clamp(d.y,-1.,1.))*.31830989);
  float f = clamp(rough,0.,1.)*4.; int l = int(min(f, 3.)); return mix(bsTap(i,l,uv), bsTap(i,l+1,uv), f-float(l)); }`;

function objUniforms(share) {
  if (share) return share;
  const u = { uBsSH: v4s(4), uBsKD: v4s(K), uBsKC: v4s(K), uBsO: { value: new THREE.Vector4(0, 1, 1, 0) }, uBsRim: { value: new THREE.Vector4() } };
  const set = s => {
    if (!s || !s.on) { u.uBsO.value.set(0, 1, 1, 0); return; }
    for (let i = 0; i < 4; i++) u.uBsSH.value[i].set(s.sh[i * 3], s.sh[i * 3 + 1], s.sh[i * 3 + 2], 0);
    const n = Math.min(K, s.keys.length); let lv = 0.2126 * s.sh[0] + 0.7152 * s.sh[1] + 0.0722 * s.sh[2];
    for (let i = 0; i < n; i++) {
      const k = s.keys[i]; u.uBsKD.value[i].set(k.dir[0], k.dir[1], k.dir[2], k.shadow || 0); u.uBsKC.value[i].set(k.col[0], k.col[1], k.col[2], k.soft || 0);
      lv += (0.2126 * k.col[0] + 0.7152 * k.col[1] + 0.0722 * k.col[2]) * 0.25;
    }
    u.uBsSH.value[0].w = lv;
    if (s.rim) u.uBsRim.value.set(s.rim[0], s.rim[1], s.rim[2], 1); else u.uBsRim.value.set(0, 0, 0, 0);
    u.uBsO.value.set(1, s.sun, s.spec, n);
  };
  return { uniforms: u, set };
}

export function custom() {
  const o = objUniforms();
  return { ...o, glsl: OBJ + `
float bsOn(){ return uBsO.x; } vec3 bsIrradiance(vec3 n){ return bsSH(n); } int bsKeys(){ return int(uBsO.w); }
void bsKey(int i, out vec3 d, out vec3 c){ d = uBsKD[i].xyz; c = uBsKC[i].rgb; }
float bsSunVis(){ return uBsO.y; } vec3 bsRim(){ return uBsRim.rgb; }` };
}

// Splits three's light loop so that lamps and the sun can be treated apart.
function loop() {
  const src = THREE.ShaderChunk.lights_fragment_begin;
  const call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const args = 'directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight';
  const at = src.indexOf('NUM_SUN_LIGHTS > 0 ) && defined'), spot = src.indexOf('NUM_SPOT_LIGHTS > 0 ) && defined'), dir = src.indexOf('NUM_DIR_LIGHTS > 0 ) && defined'), end = src.indexOf('NUM_RECT_AREA_LIGHTS > 0 ) && defined');
  const a = src.slice(0, spot).replaceAll(call, `bsLamp(${args});`);
  const d = src.slice(dir, end).replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); { vec3 bsRaw = directLight.color;')
    .replace('( directLight.visible && receiveShadow )', '( directLight.visible && (receiveShadow || bsOnF > .5) )')
    .replace(call, `bsSh = bsLum(directLight.color)/max(bsLum(bsRaw), 1e-5); if (!(bsOnF > .5 && uBsGain.w > .5)) { directLight.color *= bsSun; ${call} } }`);
  return a + src.slice(spot, at) + src.slice(at, dir).replaceAll(call, 'directLight.color *= bsSun; ' + call) + d + src.slice(end);
}
let LOOP = null;

const SURF = `
float bsRelight(vec3 d, vec3 n, vec3 g){ float l = length(d); if (l < .02) return 1.; d /= l;
  float a = max(dot(g,d)*.5+.5, .15), b = dot(n,d)*.5+.5; return mix(1., clamp(b/a, .35, 2.2), min(l*1.6, 1.)); }
`;
const KIND = { skin: 0.5, cloth: 0.8, hair: 1.2, eye: 0, creature: 1, prop: 0 };

// bind(mat, { mode, kind, share }) — `share` is a handle returned earlier, so that several materials follow one object.
export function bind(mat, o = {}) {
  const mode = o.mode || 'object';
  let h;
  if (mode === 'object') h = objUniforms(o.share);
  else h = { uniforms: { tBsMap: { value: o.map || null }, tBsDir: { value: o.dir || null }, tBsGrp: { value: o.grp || null }, uBsS: { value: new THREE.Vector4(o.scale || 1, o.dir ? 1 : 0, o.spec ?? 1, o.ao ?? 0) } } };
  const prev = mat.onBeforeCompile, base = mat.customProgramCacheKey.call(mat);
  const dir = mode === 'map' && !!o.dir, grp = !!o.grp || !!o.groups, sunA = !!o.sun, rimK = KIND[o.kind] ?? 0.8, lean = !!o.lean;
  const probes = o.probes !== false, hyb = mode === 'hybrid';
  mat.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r);
    Object.assign(sh.uniforms, G, h.uniforms);
    let vh = '', vb = '', fh = COMMON + (probes ? PROBE : ''), pre = '', keys = '';
    if (mode === 'object') {
      fh += OBJ;
      pre = `bsOnF = uBsO.x; if (bsOnF > .5) { bsE = bsSH(inverseTransformDirection(normal, viewMatrix)); bsSun = uBsO.y; bsSpec = uBsO.z; bsRef = uBsSH[0].w; }`;
      keys = `if (bsOnF > .5) {
        for (int i = 0; i < ${K}; i++) { if (float(i) >= uBsO.w) break; IncidentLight kl; kl.direction = normalize((viewMatrix*vec4(uBsKD[i].xyz,0.)).xyz);
          float sw = uBsKD[i].w*uBsMisc.w*smoothstep(.8,.97,dot(uBsKD[i].xyz,uBsKey.xyz))*step(.001,uBsKey.w);
          kl.color = uBsKC[i].rgb * mix(vec3(1.), ${o.kind === 'skin' ? 'pow(vec3(max(bsSh,.001)), vec3(.7,1.,1.15))' : 'vec3(bsSh)'}, sw); kl.visible = true;
          float r0 = material.roughness; ${o.kind === 'eye' ? '' : 'material.roughness = max(r0, uBsKC[i].w);'}
          RE_Direct(kl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); material.roughness = r0; }
        ${rimK ? `if (uBsRim.w > 0.) { float fr = pow(1.-saturate(dot(nonPerturbedNormal, geometryViewDir)), 3.);
          vec3 back = normalize(vec3(0., .5, -1.)); float side = saturate(dot(nonPerturbedNormal, back)*.7+.5);
          reflectedLight.indirectDiffuse += uBsRim.rgb*fr*side*${rimK.toFixed(2)}*(material.diffuseContribution*.8+.04); }` : ''}
      }`;
    } else {
      fh += 'uniform vec4 uBsS;\n' + DECODE + SURF;
      const W = 'vec3 bsN = inverseTransformDirection(normal, viewMatrix), bsG = inverseTransformDirection(nonPerturbedNormal, viewMatrix);';
      const A = sunA ? 'bsSun = ba;' : '';
      const grpF = 'bsE *= max(1. + dot(bg, uBsGrp), 0.);';
      if (mode === 'map') {
        vh = '#ifndef USE_UV1\nattribute vec2 uv1;\n#endif\nvarying vec2 vBsUv;'; vb = 'vBsUv = uv1;';
        fh += 'uniform sampler2D tBsMap; varying vec2 vBsUv;' + (dir ? 'uniform sampler2D tBsDir;' : '') + (grp ? 'uniform sampler2D tBsGrp;' : '');
        pre = `{ ${W} bsOnF = 1.; bsE = bsDecode(texture2D(tBsMap, vBsUv).rgb, uBsS.x); bsSpec = uBsS.z;
          ${grp ? `vec3 bg = texture2D(tBsGrp, vBsUv).rgb; ${grpF}` : ''}
          ${dir ? 'vec4 bd = texture2D(tBsDir, vBsUv); bsD = bd.xyz*2.-1.; float ba = bd.a; bsE *= bsRelight(bsD, bsN, bsG); ' + A : ''} }`;
      } else if (mode === 'vertex') {
        vh = 'attribute vec4 bakeE; attribute vec3 bakeD; varying vec4 vBsE; varying vec3 vBsD;' + (grp ? 'attribute vec3 bakeG; varying vec3 vBsG;' : '');
        vb = 'vBsE = vec4(bakeE.rgb*bakeE.rgb*bakeE.rgb*bakeE.rgb, bakeE.a); vBsD = bakeD;' + (grp ? 'vBsG = bakeG;' : '');
        fh += 'varying vec4 vBsE; varying vec3 vBsD;' + (grp ? 'varying vec3 vBsG;' : '');
        pre = `{ ${W} bsOnF = 1.; bsE = vBsE.rgb*uBsS.x; bsD = vBsD; float ba = vBsE.a; bsE *= bsRelight(bsD, bsN, bsG); bsSpec = uBsS.z; ${A}
          ${grp ? `vec3 bg = vBsG; ${grpF}` : ''} }`;
      } else if (hyb) {
        fh += VOL + HYB;
        pre = `{ ${W} bsOnF = uBsVol; if (bsOnF > .5) { vec3 q = bsVolQ(bsW + bsG*uBsMisc.z); vec4 c0 = bsVolAt(q, 0.), cx = bsVolAt(q,1.), cy = bsVolAt(q,2.), cz = bsVolAt(q,3.);
          bsE = max(c0.rgb + cx.rgb*bsN.x + cy.rgb*bsN.y + cz.rgb*bsN.z, c0.rgb*.15); bsSpec = uBsS.z; bsD0 = c0.a;
          bsDir = bsVolAt(q,4.).rgb * max(c0.a + dot(vec3(cx.a, cy.a, cz.a), bsN), 0.); bsVis = bsVolAt(q,5.); } }`;
      } else {
        fh += VOL;
        pre = `{ ${W} bsOnF = uBsVol; if (bsOnF > .5) { vec3 q = bsVolQ(bsW + bsG*uBsMisc.z); vec4 c0 = bsVolAt(q, 0.);
          vec3 cx = bsVolAt(q,1.).rgb, cy = bsVolAt(q,2.).rgb, cz = bsVolAt(q,3.).rgb;
          bsE = max(c0.rgb + cx*bsN.x + cy*bsN.y + cz*bsN.z, c0.rgb*.12); bsSun = c0.a; bsSpec = uBsS.z;
          bsD = clamp(vec3(bsLum(cx), bsLum(cy), bsLum(cz))/max(bsLum(c0.rgb)*2., 1e-4), -1., 1.); } }`;
      }
      // characters shade the baked light beneath them
      keys = `float bsOcc = 1.;
      if (bsOnF > .5 && uBsGain.w > .5 && uBsKey.w > 0.) { float f = saturate(dot(inverseTransformDirection(nonPerturbedNormal, viewMatrix), uBsKey.xyz)*1.5+.2);
        bsOcc = 1. - (1.-bsSh)*uBsKey.w*f; ${hyb ? 'bsE *= mix(1., bsOcc, .4);' : 'bsE *= bsOcc;'} }`;
      if (hyb) keys += `
      if (bsOnF > .5) { float cov = 0.; vec3 gk = uBsGain.x*uBsTint; float r0 = material.roughness; material.roughness = max(r0, .22);
        for (int i = 0; i < ${MAX_LAMPS}; i++) { if (float(i) >= uBsLN.x) break;
          vec3 L = uBsLP[i].xyz - bsW; float d2 = dot(L,L), r2 = uBsLP[i].w*uBsLP[i].w; if (d2 >= r2) continue;
          L *= inversesqrt(max(d2, 1e-6)); float w = 1.-(d2/r2)*(d2/r2); w *= w;
          int ch = int(uBsLD[i].w); float fo = fract(uBsLD[i].w)*2.;
          w *= (1. - fo*(1.-smoothstep(-.5,.6,-dot(L,uBsLD[i].xyz)))) / (d2 + uBsLC[i].w);
          w *= ch == 0 ? bsVis.x : ch == 1 ? bsVis.y : ch == 2 ? bsVis.z : bsVis.w;
          vec3 lc = uBsLC[i].rgb*w; cov += bsLum(lc)*.25;
          IncidentLight kl; kl.direction = normalize((viewMatrix*vec4(L,0.)).xyz); kl.color = lc*gk*bsOcc; kl.visible = true;
          RE_Direct(kl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); }
        material.roughness = r0;
        bsE += bsDir*saturate(1. - cov/max(bsD0, 1e-4)); }`;
    }
    const lamp = `void bsLamp(IncidentLight L, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 cn, const in PhysicalMaterial m, inout ReflectedLight rl){
      if (bsOnF < .5) { RE_Direct(L, p, n, v, cn, m, rl); return; }
      if (!L.visible) return;
      vec3 keep = rl.directDiffuse; RE_Direct(L, p, n, v, cn, m, rl); rl.directDiffuse = mix(keep, rl.directDiffuse, uBsGain.z); }`;
    if (vh) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + vh).replace('#include <project_vertex>', '#include <project_vertex>\n' + vb);
    let f = sh.fragmentShader;
    f = f.replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n' + fh + lamp);
    f = f.replace('#include <lights_fragment_begin>', 'bsW = ((vec4(-vViewPosition, 1.) - viewMatrix[3]) * viewMatrix).xyz;\n' + pre + '\n' + (LOOP ||= loop()) + '\n' + keys);
    const gain = mode === 'object' ? 'vec3(1.)' : 'uBsGain.x*uBsTint';
    const spec = mode === 'object' || lean ? '' : `
        { float l = length(bsD); if (l > .15 && uBsMisc.x > 0.) { vec3 L = normalize((viewMatrix*vec4(bsD/l, 0.)).xyz);
          float nl = saturate(dot(geometryNormal, L)), ng = max(dot(nonPerturbedNormal, L), .25);
          if (nl > 0.) { float r0 = material.roughness; material.roughness = clamp(max(r0, mix(.75, .32, saturate(l*1.2))), .3, 1.);
            vec3 s = BRDF_GGX(L, geometryViewDir, geometryNormal, material)*material.multiScatteringCompensation; material.roughness = r0;
            reflectedLight.indirectSpecular += min(s*nl, vec3(4.))*e/ng*saturate((l-.15)*1.8)*uBsMisc.x*mix(.35, 1., smoothstep(.1,.5,r0)); } } }`;
    if (mode !== 'object') f = f.replace('reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= vAO;', 'reflectedLight.indirectDiffuse *= mix(1., vAO, .6); reflectedLight.indirectSpecular *= mix(1., vAO, .6);');
    f = f.replace('#include <lights_fragment_end>', `
      if (bsOnF > .5) { vec3 e = bsE*${gain}; irradiance = e;
        float lv = ${mode === 'object' ? 'bsRef' : 'bsLum(e) + bsLum(uBsSunC)*bsSun*.25'};
        ${probes ? `if (uBsPA.w > .5) { int pi = bsPick(bsW);
          vec3 rv = reflect(-geometryViewDir, radianceNormal); rv = inverseTransformDirection(bsNorm(mix(rv, radianceNormal, pow(material.roughness, 4.)), radianceNormal), viewMatrix);
          float k = clamp(lv/max(uBsPP[pi].w, 1e-3), .08, 2.5); k = mix(1., k, .75)*bsSpec*uBsGain.y;
          radiance = bsProbe(pi, rv, bsW, material.roughness)*k*${gain};
          #ifdef USE_CLEARCOAT
          clearcoatRadiance = bsProbe(pi, inverseTransformDirection(reflect(-geometryViewDir, geometryClearcoatNormal), viewMatrix), bsW, material.clearcoatRoughness)*k*${gain};
          #endif
        } else` : ''} { float k = bsSpec*uBsGain.y*clamp(lv/max(uBsMisc.y, 1e-3), .1, 2.); radiance *= k; clearcoatRadiance *= k; }
        ${spec} }
      #include <lights_fragment_end>`);
    sh.fragmentShader = f;
  };
  const key = base + '|bs' + mode + (dir ? 'd' : '') + (grp ? 'g' : '') + (sunA ? 's' : '') + (lean ? 'l' : '') + (hyb ? 'h' : '') + (probes ? 'p' : '') + (mode === 'object' ? rimK : '');
  mat.customProgramCacheKey = () => key;
  mat.userData.bs = h; mat.needsUpdate = true;
  return h;
}
