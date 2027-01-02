// Injects baked light into three's physical materials. Owned by `light`; the interface is fixed in core/lighting.js.
import * as THREE from '../three.js';

const K = 4;
// Shared by every bound material.
export const G = {
  uBsGain: { value: new THREE.Vector4(1, 1, 0, 0) },   // gain on baked light, gain on reflections, share of live point diffuse kept, unused
  uBsTint: { value: new THREE.Color(1, 1, 1) },
  tBsVol0: { value: null }, tBsVol1: { value: null }, tBsVol2: { value: null }, tBsVol3: { value: null },
  uBsVolMin: { value: new THREE.Vector3() }, uBsVolInv: { value: new THREE.Vector3(1, 1, 1) }, uBsVol: { value: 0 },
};

const DECODE = 'vec3 bsDecode(vec3 c, float s){ return (exp2(c*12.)-1.)/255.*s; }';
const OBJ = `
uniform vec4 uBsSH[4]; uniform vec4 uBsKD[${K}]; uniform vec4 uBsKC[${K}]; uniform vec4 uBsO; // x on, y sun, z spec, w keys
vec3 bsSH(vec3 n){ return max(uBsSH[0].rgb + uBsSH[1].rgb*n.x + uBsSH[2].rgb*n.y + uBsSH[3].rgb*n.z, 0.); }`;
const VOL = `
uniform highp sampler3D tBsVol0, tBsVol1, tBsVol2, tBsVol3; uniform vec3 uBsVolMin, uBsVolInv; uniform float uBsVol;
vec3 bsVol(vec3 P, vec3 n, out float sun){ vec3 q = (P + n*.25 - uBsVolMin)*uBsVolInv; vec4 a = texture(tBsVol0,q);
  sun = a.a; return max(a.rgb + texture(tBsVol1,q).rgb*n.x + texture(tBsVol2,q).rgb*n.y + texture(tBsVol3,q).rgb*n.z, 0.); }`;

function objUniforms() {
  const v = n => ({ value: Array.from({ length: n }, () => new THREE.Vector4()) });
  const u = { uBsSH: v(4), uBsKD: v(K), uBsKC: v(K), uBsO: { value: new THREE.Vector4(0, 1, 1, 0) } };
  const set = s => {
    if (!s || !s.on) { u.uBsO.value.set(0, 1, 1, 0); return; }
    for (let i = 0; i < 4; i++) u.uBsSH.value[i].set(s.sh[i * 3], s.sh[i * 3 + 1], s.sh[i * 3 + 2], 0);
    const n = Math.min(K, s.keys.length);
    for (let i = 0; i < n; i++) { const k = s.keys[i]; u.uBsKD.value[i].set(k.dir[0], k.dir[1], k.dir[2], 0); u.uBsKC.value[i].set(k.col[0], k.col[1], k.col[2], 0); }
    u.uBsO.value.set(1, s.sun, s.spec, n);
  };
  return { uniforms: u, set };
}

export function custom() {
  const o = objUniforms();
  return { ...o, glsl: OBJ + `
float bsOn(){ return uBsO.x; } vec3 bsIrradiance(vec3 n){ return bsSH(n); } int bsKeys(){ return int(uBsO.w); }
void bsKey(int i, out vec3 d, out vec3 c){ d = uBsKD[i].xyz; c = uBsKC[i].rgb; }` };
}

// Splits three's light loop so that lamps and the sun can be treated apart.
function loop() {
  let src = THREE.ShaderChunk.lights_fragment_begin;
  const call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const at = src.indexOf('NUM_SUN_LIGHTS > 0 ) && defined'), spot = src.indexOf('NUM_SPOT_LIGHTS > 0 ) && defined');
  const a = src.slice(0, spot).replaceAll(call, 'bsLamp(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);');
  const b = src.slice(spot, at);
  const c = src.slice(at).replaceAll(call, 'directLight.color *= bsSun; ' + call);
  return a + b + c;
}
let LOOP = null;

export function bind(mat, o = {}) {
  const mode = o.mode || 'object';
  let h;
  if (mode === 'object') h = objUniforms();
  else if (mode === 'map') h = { uniforms: { tBsMap: { value: o.map }, tBsDir: { value: o.dir || null }, uBsS: { value: new THREE.Vector4(o.scale || 1, o.dir ? 1 : 0, o.spec ?? 1, 0) } } };
  else h = { uniforms: { uBsS: { value: new THREE.Vector4(o.scale || 1, 1, o.spec ?? 1, 0) } } };
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey.bind(mat), base = prevKey();
  const dir = mode === 'map' && !!o.dir;
  mat.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r);
    Object.assign(sh.uniforms, G, h.uniforms);
    let vh = '', vb = '', fh = 'uniform vec4 uBsGain; uniform vec3 uBsTint;\nfloat bsOnF = 0., bsSun = 1., bsSpec = 1.; vec3 bsE = vec3(0.);\n', pre = '', keys = '';
    if (mode === 'object') {
      fh += OBJ;
      pre = `bsOnF = uBsO.x; if (bsOnF > .5) { bsE = bsSH(inverseTransformDirection(normal, viewMatrix)); bsSun = uBsO.y; bsSpec = uBsO.z; }`;
      keys = `if (bsOnF > .5) for (int i = 0; i < ${K}; i++) { if (float(i) >= uBsO.w) break; IncidentLight kl; kl.direction = normalize((viewMatrix*vec4(uBsKD[i].xyz,0.)).xyz); kl.color = uBsKC[i].rgb; kl.visible = true;
        RE_Direct(kl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); }`;
    } else {
      fh += 'uniform vec4 uBsS;\n' + DECODE + '\nfloat bsRelight(vec3 d, vec3 n, vec3 g){ float l = length(d); if (l < .02) return 1.; d /= l; float a = max(dot(g,d)*.5+.5, .1), b = dot(n,d)*.5+.5; return mix(1., clamp(b/a, .3, 2.5), min(l*1.5, 1.)); }\n';
      const W = 'vec3 bsN = inverseTransformDirection(normal, viewMatrix), bsG = inverseTransformDirection(nonPerturbedNormal, viewMatrix);';
      if (mode === 'map') {
        vh = '#ifndef USE_UV1\nattribute vec2 uv1;\n#endif\nvarying vec2 vBsUv;'; vb = 'vBsUv = uv1;';
        fh += 'uniform sampler2D tBsMap; varying vec2 vBsUv;' + (dir ? 'uniform sampler2D tBsDir;' : '');
        pre = `{ ${W} bsOnF = 1.; bsE = bsDecode(texture2D(tBsMap, vBsUv).rgb, uBsS.x); bsSpec = uBsS.z;
          ${dir ? 'vec4 bd = texture2D(tBsDir, vBsUv); bsE *= bsRelight(bd.xyz*2.-1., bsN, bsG); bsSun = bd.a;' : ''} }`;
      } else if (mode === 'vertex') {
        vh = 'attribute vec4 bakeE; attribute vec3 bakeD; varying vec4 vBsE; varying vec3 vBsD;'; vb = 'vBsE = bakeE; vBsD = bakeD;';
        fh += 'varying vec4 vBsE; varying vec3 vBsD;';
        pre = `{ ${W} bsOnF = 1.; bsE = vBsE.rgb*uBsS.x*bsRelight(vBsD, bsN, bsG); bsSun = vBsE.a; bsSpec = uBsS.z; }`;
      } else {
        vh = 'varying vec3 vBsW;'; vb = `{ vec4 w = vec4(transformed,1.);
          #ifdef USE_INSTANCING
          w = instanceMatrix*w;
          #endif
          vBsW = (modelMatrix*w).xyz; }`;
        fh += 'varying vec3 vBsW;' + VOL;
        pre = `{ ${W} bsOnF = uBsVol; if (bsOnF > .5) { bsE = bsVol(vBsW, bsN, bsSun); bsSpec = uBsS.z; } }`;
      }
    }
    const lamp = `void bsLamp(IncidentLight L, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 cn, const in PhysicalMaterial m, inout ReflectedLight rl){
      if (bsOnF < .5) { RE_Direct(L, p, n, v, cn, m, rl); return; }
      vec3 keep = rl.directDiffuse; RE_Direct(L, p, n, v, cn, m, rl); rl.directDiffuse = mix(keep, rl.directDiffuse, uBsGain.z); }`;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + vh).replace('#include <project_vertex>', '#include <project_vertex>\n' + vb);
    let f = sh.fragmentShader;
    f = f.replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n' + fh + lamp);
    f = f.replace('#include <lights_fragment_begin>', pre + '\n' + (LOOP ||= loop()));
    f = f.replace('#include <lights_fragment_end>', keys + `
      if (bsOnF > .5) { vec3 e = bsE*uBsGain.x*uBsTint; irradiance = e;
        float lv = dot(e, vec3(.2126,.7152,.0722));
        radiance *= bsSpec*uBsGain.y*clamp(lv*1.5, .15, 1.5); }
      #include <lights_fragment_end>`);
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => base + '|bs' + mode + (dir ? 'd' : '');
  mat.userData.bs = h; mat.needsUpdate = true;
  return h;
}
