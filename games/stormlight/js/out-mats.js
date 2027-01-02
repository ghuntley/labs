// Surfaces of the outdoor builders' own: windows that wake at dusk, cloth in the wind, grown crem and shell.
import * as THREE from './three.js';
import { lib, loadTex, variant, surface, DEPTH } from './models.js';
import { LIGHT, LIGHT_PARS, litShader, BOUNCE, rim } from './light.js';

/** How far lamps are lit, 0 by day and 1 at night. */
export const dusk = W => clamp01(((W.lampK ?? 0.25) - 0.25) / 0.75);
const clamp01 = v => Math.max(0, Math.min(1, v));

/** Shared per-world uniforms that follow the mood. */
export function moodU(O) {
  if (O.U) return O.U;
  const U = (O.U = { uNight: { value: 0 }, uBurn: { value: 0 }, uSkyC: { value: new THREE.Color(0.5, 0.6, 0.7) }, uSunK: { value: new THREE.Color(1, 1, 1) }, uFogK: { value: 0.002 } });
  O.moods = [];
  O.W.onMood = (g, mood) => {
    U.uNight.value = dusk(O.W); U.uBurn.value = mood === 'fire' ? 1 : 0; U.uSkyC.value.copy(g.scene.fog.color); U.uSunK.value.copy(g.sun.color).multiplyScalar(g.sun.intensity); U.uFogK.value = g.scene.fog.density;
    for (const f of O.moods) f(g, mood);
  };
  return U;
}

/** Window panes and lamp glass: dark by day, lit after dusk. Vertex colour is the light; uv.x > 0.5 keeps it lit by day too. */
export function paneMat(O) {
  if (O.mats.pane) return O.mats.pane;
  const U = moodU(O), m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.3 });
  m.userData.raw = true;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, LIGHT, { uNight: U.uNight, uTime: lib.time });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPn; varying vec3 vPW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPn = uv; vPW = (modelMatrix*vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPn; varying vec3 vPW; uniform float uNight, uTime;')
      .replace('#include <color_fragment>', 'vec3 lampC = vColor.rgb; diffuseColor.rgb = vec3(0.025, 0.022, 0.02) + lampC*0.03;')
      .replace('#include <emissivemap_fragment>', `float on = max(uNight, vPn.x); float fl = 0.92 + 0.08*sin(uTime*7.0 + vPW.x*3.1 + vPW.z*1.7);
        totalEmissiveRadiance += lampC*(0.04 + 2.6*on)*fl*(0.55 + 0.9*vPn.y);`);
  };
  m.customProgramCacheKey = () => 'out-pane';
  return (O.mats.pane = m);
}

/** Embers and coals that glow whatever the hour. */
export function emberMat(O) {
  if (O.mats.ember) return O.mats.ember;
  const U = moodU(O), m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  m.userData.raw = true;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uTime: lib.time, uBurn: U.uBurn, tNz: { value: lib.noise } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPn; varying vec3 vPW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPn = uv; vPW = (modelMatrix*vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPn; varying vec3 vPW; uniform float uTime, uBurn; uniform sampler2D tNz;')
      .replace('#include <color_fragment>', 'vec3 ec = vColor.rgb; diffuseColor.rgb = vec3(0.02, 0.015, 0.012);')
      .replace('#include <emissivemap_fragment>', `float e1 = texture2D(tNz, vPW.xz*0.9 + vPW.y*0.7 + vec2(0.0, uTime*0.03)).r, e2 = texture2D(tNz, vPW.zy*2.3 + vPW.x - uTime*0.05).g;
        float heat = smoothstep(0.35, 0.75, e1*0.6 + e2*0.5 + (vPn.x - 0.5)); totalEmissiveRadiance += ec*heat*(3.0 + uBurn*3.0);`);
  };
  m.customProgramCacheKey = () => 'out-ember';
  return (O.mats.ember = m);
}

/**
 * Cloth that moves in the wind. uv.x is how freely the point swings (0 pinned), uv.y a phase.
 * `o.rag` tears holes toward the free end.
 */
export async function clothMat(O, key = 'flag', o = {}) {
  if (O.mats[key]) return O.mats[key];
  const [a, n] = await Promise.all([loadTex('linen'), loadTex('linen_n')]);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
  m.userData.raw = true; m.userData.albedo = [0.8, 0.8, 0.8];
  const amp = (o.amp ?? 0.25).toFixed(3);
  const move = `{ float fr = uv.x, ph = uv.y*6.283; vec3 wp = (modelMatrix*vec4(position, 1.0)).xyz; float w = (0.6 + 0.5*uWind)*fr*${amp};
    float t = uTime*(2.2 + uWind*1.3) + ph + wp.x*0.3 + wp.z*0.2;
    float wave = sin(t - fr*5.0)*0.7 + sin(t*1.9 - fr*9.0 + wp.y)*0.3;
    transformed += objectNormal*wave*w; transformed.y += wave*w*0.25; }`;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, LIGHT, { uTime: lib.time, uWind: lib.wind, tL: { value: a }, tLN: { value: n }, tNz: { value: lib.noise }, uWet: lib.wet });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWind; varying vec3 vCW; varying vec2 vCF; varying vec2 vCU;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${move}\nvCW = (modelMatrix*vec4(transformed, 1.0)).xyz; vCF = uv; vCU = vec2(position.x + position.z, position.y)*1.5;`);
    let fs = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tL, tLN, tNz; uniform float uWet; varying vec3 vCW; varying vec2 vCF; varying vec2 vCU;' + LIGHT_PARS)
      .replace('#include <map_fragment>', `float gr = texture2D(tL, vCU).g - 0.5; vec3 nz = texture2D(tNz, vCU*0.21 + vCF.y).rgb;
        ${o.rag ? 'float tear = texture2D(tNz, vCU*0.9 + vCF.y*3.0).g + texture2D(tNz, vCU*3.1).b*0.3; if (tear*1.1 < vCF.x*vCF.x*1.05 - 0.05) discard;' : ''}
        diffuseColor.rgb *= (1.0 + gr*1.6)*(0.8 + 0.4*nz.r)*(1.0 - uWet*0.35);`)
      .replace('#include <emissivemap_fragment>', 'gScatter = vec3(0.5, 0.45, 0.4); gThrough = 0.6;');
    fs = litShader(fs, true).replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      vec3 wP = vCW, wN = transformDirectionByInverseViewMatrix(normal, viewMatrix); vec4 fld = fieldAt(wP); ${BOUNCE}`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vColor.a; reflectedLight.directDiffuse *= mix(1.0, vColor.a, 0.5); reflectedLight.indirectSpecular *= 0.5;');
    sh.fragmentShader = fs;
  };
  m.customProgramCacheKey = () => 'out-cloth' + amp + !!o.rag;
  return (O.mats[key] = m);
}

/** A scanned surface under a name of our own, for grown stone, crem and the like. */
export async function scan(O, key, tex, o = {}) {
  if (O.mats[key]) return O.mats[key];
  const [a, n, h] = await Promise.all([loadTex(tex, true), loadTex(tex + '_n'), loadTex(tex + '_h')]);
  const tile = o.tile || 3;
  const m = surface(a, n, { h, depth: o.depth ?? DEPTH[tex], tile, form: true, cut: false, wear: 0.3, age: 0.7, imp: 0.4, grow: 0.6, cav: 0.6, rough: 1.1, ...o });
  m.userData.tile = tile; m.userData.tex = tex; if (o.gain) m.color.setScalar(o.gain);
  return (O.mats[key] = m);
}
export function vary(O, key, name, o = {}, gain) { if (O.mats[key]) return O.mats[key]; const m = variant(name, o); if (gain) m.color.multiplyScalar(gain); return (O.mats[key] = m); }

/**
 * Hard organic surface for shells, carapace, bone and thick leaves: the vertex colour carries the hue,
 * a scan adds grain. uv.x gloss, uv.y how much light passes through.
 */
export async function hideMat(O, key = 'hide', o = {}) {
  if (O.mats[key]) return O.mats[key];
  const tex = o.tex || 'coral', [a, n] = await Promise.all([loadTex(tex, true), loadTex(tex + '_n')]);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.rough ?? 0.6, side: o.side ?? THREE.DoubleSide });
  m.userData.raw = true; m.userData.albedo = [0.9, 0.9, 0.9]; if (o.sway) m.userData.leafy = true; const sc = (1 / (o.tile || 1.2)).toFixed(3), k = (o.grain ?? 0.6).toFixed(2), avg = new THREE.Color().setRGB(...lib.avg[tex], THREE.SRGBColorSpace);
  const L = (avg.r * 0.3 + avg.g * 0.6 + avg.b * 0.1).toFixed(3), sway = (o.sway || 0).toFixed(3);
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, LIGHT, { tH_: { value: a }, tHN: { value: n }, uTime: lib.time, uWind: lib.wind, uWet: lib.wet });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWind; varying vec3 vHW; varying vec3 vHN; varying vec2 vHM; varying vec3 vHL;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vHL = position; vHM = uv;
      ${o.sway ? `{ vec4 sw = modelMatrix*vec4(position, 1.0);
        #ifdef USE_INSTANCING
        sw = modelMatrix*instanceMatrix*vec4(position, 1.0);
        #endif
        float k = uv.y*uWind*${sway}; transformed.x += sin(uTime*1.9 + sw.x*0.8 + sw.z*0.5)*k; transformed.z += cos(uTime*1.5 + sw.z*0.9 + sw.y)*k*0.7; }` : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      { mat4 mm = modelMatrix;
      #ifdef USE_INSTANCING
      mm = modelMatrix*instanceMatrix;
      #endif
      vHW = (mm*vec4(transformed, 1.0)).xyz; vHN = normalize(mat3(mm)*objectNormal); }`);
    let fs = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tH_, tHN; uniform float uWet, uClear; varying vec3 vHW; varying vec3 vHN; varying vec2 vHM; varying vec3 vHL;' + LIGHT_PARS)
      .replace('#include <map_fragment>', `
      ${o.clear ? `float clr = max(uClear, ${(+o.clear).toFixed(2)}); if (vViewPosition.z < clr && fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > smoothstep(clr*0.5, clr, vViewPosition.z)) discard;` : ''}
      vec3 gW = normalize(vHN)*(gl_FrontFacing ? 1.0 : -1.0); vec3 bw = pow(abs(gW), vec3(4.0)); bw /= bw.x + bw.y + bw.z;
      vec3 q = vHL*${sc};
      vec3 hc = texture2D(tH_, q.zy).rgb*bw.x + texture2D(tH_, q.xz).rgb*bw.y + texture2D(tH_, q.xy).rgb*bw.z;
      float hl = clamp(dot(hc, vec3(0.3, 0.6, 0.1))/${L}, 0.3, 2.0);
      vec3 n1 = texture2D(tHN, q.zy).rgb, n2 = texture2D(tHN, q.xz).rgb, n3 = texture2D(tHN, q.xy).rgb;
      vec3 pert = vec3(0.0, n1.y*2.0 - 1.0, n1.x*2.0 - 1.0)*bw.x + vec3(n2.x*2.0 - 1.0, 0.0, 1.0 - n2.y*2.0)*bw.y + vec3(n3.x*2.0 - 1.0, n3.y*2.0 - 1.0, 0.0)*bw.z;
      diffuseColor.rgb *= mix(1.0, hl, ${k})*(1.0 - uWet*0.3);
      vec3 wN = normalize(gW + pert*${k}); vec3 wP = vHW; vec4 fld = fieldAt(wP);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(roughness, 0.22, vHM.x)*(0.8 + 0.4*(n1.b*bw.x + n2.b*bw.y + n3.b*bw.z)) - uWet*0.25, 0.08, 1.0);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix*vec4(wN, 0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', `gScatter = vec3(${(o.sss || [0.4, 0.25, 0.15]).map(v => v.toFixed(2)).join()}); gThrough = ${(o.through || 0).toFixed(2)}*vHM.y;`);
    fs = litShader(fs, true).replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${BOUNCE}`)
      .replace('#include <aomap_fragment>', `{ float ao = vColor.a*(1.0 - fld.a*0.5); reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao*(1.0 - uShut*0.6); reflectedLight.directDiffuse *= mix(1.0, ao, 0.45); reflectedLight.directSpecular *= ao; } ${o.rim ? rim(o.rim) : ''}`);
    sh.fragmentShader = fs;
  };
  m.customProgramCacheKey = () => ['hide', sc, k, L, sway, o.clear || 0, o.through || 0, o.rim || 0, String(o.sss)].join();
  return (O.mats[key] = m);
}

/** Plain painted and glazed stuff for small wares, leaves in boxes and dark window glass. */
export function wareMats(O) {
  if (O.mats.leafy) return;
  const mk = (key, rough, metal, vc = true) => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: vc, roughness: rough, metalness: metal }); m.userData.raw = true; m.userData.albedo = [0.8, 0.8, 0.8];
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, LIGHT);
      sh.fragmentShader = litShader(sh.fragmentShader.replace('#include <common>', '#include <common>' + LIGHT_PARS), false)
        .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        vec3 wP = cameraPosition + (-vViewPosition)*mat3(viewMatrix), wN = transformDirectionByInverseViewMatrix(normal, viewMatrix); vec4 fld = fieldAt(wP); ${BOUNCE}`)
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= 0.5 + vColor.a*0.5; reflectedLight.indirectSpecular *= 1.0 - uShut*0.6;'); };
    m.customProgramCacheKey = () => 'out-ware'; return (O.mats[key] = m);
  };
  mk('leafy', 0.7, 0); mk('glass', 0.12, 0.5);
}
