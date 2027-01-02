// The `earth` material family: surfaces whose tint, roughness and metalness ride on the vertices,
// glowing parts, glass, decals, foliage, blended ground and windows with rooms behind them.
import * as THREE from '../three.js';
import { tex } from '../assets.js';
import { patch, U, noiseTexture, settings } from '../materials.js';
import { hub } from '../core/hub.js';
import { TUNE } from './tuning.js';

// Shared by every surface of the current place.
export const EU = {
  uE: { value: new THREE.Vector4(1, 1, 0, 1) },        // emission gain, lamp channel, daylight, window gain
  uAcc: { value: new THREE.Color(1, 1, 1) },           // colour of the accent channel
  uFar: { value: new THREE.Vector4(0, 0, 0, 0) },      // haze colour and density for distant buildings
  uDayC: { value: new THREE.Vector3(1, 1, 1) },        // light on distant buildings by day
  uM: { value: new THREE.Vector4(1, 1, 0, 0) },        // motion, flash comfort, firefall, unused
};

export function T(f, srgb = true, repeat = true) {
  if (!f) return null;
  return tex(f, { srgb, repeat, max: Math.max(hub.budget.tex, repeat ? 0 : 1024) });
}

const VH = '\nattribute vec4 srf; varying vec4 vS;';
const FH = 'varying vec4 vS; uniform vec4 uE, uM; uniform vec3 uAcc; uniform float uRm;\n';

function basic(d, map, key, frag, o = {}) {
  const m = new THREE.MeshBasicMaterial({ map, vertexColors: true, color: new THREE.Color(2, 2, 2), ...o.mat });
  noiseTexture();
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, EU, { uTime: U.uTime, uNoise: U.uNoise }, o.uniforms || {});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + VH + 'varying vec3 vW; varying vec3 vNw; varying vec2 vQ;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vS = srf/255.; vQ = uv; vec4 wp = vec4(transformed,1.); vec3 nw = normal;
        #ifdef USE_INSTANCING
        wp = instanceMatrix*wp; nw = mat3(instanceMatrix)*nw;
        #endif
        vW = (modelMatrix*wp).xyz; vNw = mat3(modelMatrix)*nw;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FH + 'varying vec3 vW; varying vec3 vNw; varying vec2 vQ; uniform float uTime; uniform sampler2D uNoise; uniform vec4 uFar; uniform vec3 uDayC;\n' + (o.head || ''))
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + frag);
  };
  m.customProgramCacheKey = () => 'earth' + key;
  return m;
}

const EMIT = `{ vec3 c = diffuseColor.rgb; float e = vS.x*16.;
  float ph = dot(floor(vW*0.5), vec3(1.7, 3.1, 2.3));
  if (vS.z > .5) e *= mix(1., .25 + .75*smoothstep(.2,.8,.5+.5*sin(uTime*${(TUNE.pulseHz * 6.283).toFixed(2)} + ph)), .3+.7*uM.y);
  if (vS.y > .5) e *= 1. - .25*uM.y*step(.93, fract(sin(floor(uTime*2.5)+ph)*4375.5));
  if (vS.w > .75) c *= uAcc; else if (vS.w > .25) e *= uE.y;
  diffuseColor.rgb = c*e*uE.x; }`;

const WINH = `uniform sampler2D tRooms;
float h21(vec2 p){ p = fract(p*vec2(.1031,.1030)); p += dot(p, p.yx+33.33); return fract((p.x+p.y)*p.x); }
vec3 roomAt(float i, vec2 uv, vec2 dx, vec2 dy){ vec2 c = vec2(mod(i,4.), 1.-floor(i/4.)); return textureGrad(tRooms, (c+clamp(uv,.02,.98))/vec2(4.,2.), dx/vec2(4.,2.), dy/vec2(4.,2.)).rgb; }
// A room behind the pane: the photograph is wrapped over a shallow box so that it shifts with the eye.
vec3 interior(vec2 f, vec3 d, float i, vec2 dx, vec2 dy){
  vec2 p = f*2.-1.; vec3 r = vec3(d.xy, max(d.z, .08));
  vec2 t2 = (1.-p*sign(r.xy+1e-5))/max(abs(r.xy), vec2(1e-3));
  float k = min(min(t2.x, t2.y), 1.4/r.z); vec3 q = vec3(p, 0.) + r*k;
  vec2 uv = q.xy/(1.+q.z*.75)*.5+.5;
  return roomAt(i, uv, dx, dy);
}
vec3 haze(vec3 c){ float d = length(vW-cameraPosition); return mix(c, uFar.rgb, 1.-exp(-d*uFar.a)); }`;

const FRAME = `vec3 N = normalize(vNw), V = normalize(vW-cameraPosition); vec3 Tn = normalize(cross(vec3(0.,1.,0.), N)+vec3(1e-5,0.,0.));
  vec3 d = vec3(dot(V,Tn), V.y, -dot(V,N)); vec2 cell = floor(vQ), f = fract(vQ), dx = dFdx(vQ), dy = dFdy(vQ);
  float fr = pow(1.-clamp(dot(-V,N),0.,1.), 4.);`;

const WIN = `{ ${FRAME}
  float seed = vS.z*91.7 + h21(cell)*7.; float room = floor(vS.y*255.+.5); room = room > .5 ? room-1. : floor(h21(cell+seed)*4.);
  float on = step(h21(cell*1.3+seed), vS.x); float e = vS.w*8.;
  vec3 inside = interior(f, d, room, dx, dy);
  vec3 tint = mix(vec3(1.), diffuseColor.rgb, .55);
  float blind = h21(cell+seed*3.); float cover = room < 3.5 && blind > .55 ? step(1.-(blind-.4)*.9, f.y) : 0.;
  vec3 lit = mix(inside*tint, tint*(.18+.05*sin(f.y*160.)), cover)*e*uE.w;
  vec3 dark = inside*.03 + vec3(.01,.012,.016);
  vec3 c = mix(dark, lit, on);
  vec3 sky = mix(vec3(.03,.04,.07), uDayC*vec3(.7,.8,1.), uE.z);
  c = mix(c, inside*.25*uDayC + sky*.35, uE.z);
  c += sky*(.04+.5*fr);
  diffuseColor.rgb = haze(c); }`;

const FACADE = `{ ${FRAME}
  float seed = floor(vS.z*255.); float st = h21(vec2(seed, 3.));
  vec2 m = st < .4 ? vec2(.08,.22) : st < .75 ? vec2(.2,.25) : vec2(.04,.35);
  vec2 aa = clamp(fwidth(vQ), vec2(.001), vec2(.5));
  vec2 w2 = smoothstep(m-aa, m+aa, f)*smoothstep(m-aa, m+aa, 1.-f); float win = w2.x*w2.y;
  float far = smoothstep(.25,.7,max(aa.x,aa.y)); win = mix(win, (1.-2.*m.x)*(1.-2.*m.y), far);
  float fl = h21(vec2(cell.y, seed)); float grp = h21(floor(cell/vec2(3.,1.))+seed);
  float on = step(h21(cell+seed)*.6+grp*.4, vS.x*(.4+1.2*fl));
  vec3 tint = mix(diffuseColor.rgb, h21(cell+seed+5.) > .7 ? vec3(.7,.85,1.2) : vec3(1.,.75,.5), .35);
  float br = .35+1.1*h21(cell*1.7+seed);
  vec3 inside = far < .9 ? interior((f-m)/(1.-2.*m), d, floor(h21(cell+seed+9.)*4.), dx*1.5, dy*1.5)*2.2 : vec3(.3);
  inside = mix(inside, vec3(.3), far);
  vec3 glow = mix(inside*tint*br*on, tint*.3*vS.x, far)*vS.w*8.*uE.w;
  float face = .6+.4*dot(N, normalize(vec3(.5,.3,.6)));
  vec3 wall = mix(vec3(.012,.013,.017), vec3(.02,.018,.016), st)*face;
  vec3 night = mix(wall, vec3(.015,.02,.03)*(.5+fr*2.) + glow, win);
  vec3 dayw = mix(vec3(.42,.4,.38), vec3(.3,.32,.35), st)*uDayC*face;
  vec3 dayg = mix(uDayC*vec3(.18,.22,.28), uDayC*vec3(.6,.7,.85), .25+.6*fr)*(.8+.4*h21(cell+seed));
  diffuseColor.rgb = haze(mix(night, mix(dayw, dayg, win), uE.z)); }`;

const BACK = `diffuseColor.rgb = haze(diffuseColor.rgb*vS.x*16.*uE.x);`;

export async function family(d) {
  const mode = d.mode, rep = d.repeat !== false;
  const [map, nrm, rooms, map2, nrm2] = await Promise.all([T(d.map, true, rep), T(d.normalMap, false, rep), T(d.rooms, true, false), T(d.map2), T(d.normal2, false)]);
  let m;
  if (mode === 'emit' || mode === 'add') {
    m = basic(d, map, 'emit', EMIT, { mat: mode === 'add' ? { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide } : {} });
  } else if (mode === 'win' || mode === 'facade') {
    m = basic(d, null, mode, mode === 'win' ? WIN : FACADE, { head: WINH, uniforms: { tRooms: { value: rooms } } });
  } else if (mode === 'back') {
    m = basic(d, map, 'back', BACK, { head: 'vec3 haze(vec3 c){ float d = length(vW-cameraPosition); return mix(c, uFar.rgb, 1.-exp(-d*uFar.a)); }' });
  } else if (mode === 'glass') {
    m = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.3, 0.3, 0.3), vertexColors: true, roughness: 0.06, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, premultipliedAlpha: true });
    patch(m, 'earthglass', { alpha: true, rim: false, vhead: VH, vbegin: 'vS = srf/255.;', fhead: FH, uniforms: { ...EU },
      roughAll: 'float roughnessFactor = .04 + .08*texture2D(uNoise, vW.xy*.7+vW.z*.5).r;',
      out: `{ float nv = saturate(dot(normal, normalize(vViewPosition))); float fr = .04+.96*pow(1.-nv,5.);
        diffuseColor.a = clamp(vS.x*.5 + fr*.5, .02, .9); outgoingLight = min(outgoingLight, vec3(8.)) + (reflectedLight.directSpecular+reflectedLight.indirectSpecular)*(1.-diffuseColor.a)/diffuseColor.a*.5; }` });
  } else {
    const leaf = mode === 'leaf', cut = mode === 'cut', decal = mode === 'decal', cloth = mode === 'cloth', lit = mode === 'lit', terr = mode === 'terrain';
    const atlas = !!d.atlas, plain = !map;
    m = new THREE.MeshStandardMaterial({ map, normalMap: nrm, vertexColors: true, color: new THREE.Color(2, 2, 2), roughness: 1, metalness: 1 });
    if (leaf || cut) { m.alphaTest = leaf ? 0.4 : 0.5; m.side = THREE.DoubleSide; m.shadowSide = THREE.DoubleSide; }
    if (decal) Object.assign(m, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    if (cloth) m.side = THREE.DoubleSide;
    const tile = !atlas && !leaf && !cut && !decal && (d.antiTile || terr) && settings.tier > 1;
    const o = {
      alpha: true, rim: false, scatter: leaf,
      uniforms: { ...EU, uRm: { value: d.rmean || 0.5 }, tMap2: { value: map2 }, tN2: { value: nrm2 } },
      vhead: VH + 'uniform vec4 uM;', vbegin: 'vS = srf/255.;', fhead: FH + (terr ? 'uniform sampler2D tMap2, tN2;\n' : ''),
    };
    if (leaf) o.vbegin += `{ vec3 ip = vec3(0.);
      #ifdef USE_INSTANCING
      ip = instanceMatrix[3].xyz;
      #endif
      float ph = ip.x*.37+ip.z*.23+position.x*1.3+position.z*.9; float k = vS.z*uWind*uM.x*${TUNE.leafSwayM.toFixed(3)}*clamp(.25+position.y*.25, 0., 1.5);
      transformed.x += (sin(uTime*1.5+ph) + .4*sin(uTime*4.3+ph*3.))*k; transformed.z += cos(uTime*1.2+ph*1.3)*k*.7; }`;
    let mp = 'vec2 eUv = vec2(0.); vec2 eOff = vec2(0.); float eK = 0.;\n';
    mp += '#ifdef USE_MAP\neUv = vMapUv;\n#elif defined(USE_NORMALMAP)\neUv = vNormalMapUv;\n#endif\n';
    mp += 'vec2 eDx = dFdx(eUv), eDy = dFdy(eUv);\n';
    if (tile) mp += `{ float k = texture2D(uNoise, eUv*.071).r*8.; float i = floor(k); eK = smoothstep(.2,.8,fract(k)); vec2 a = sin(vec2(3.,7.)*i); eOff = sin(vec2(3.,7.)*(i+1.)); eUv += a; eOff -= a; }\n`;
    const S = (t, uv = 'eUv') => (tile ? `mix(textureGrad(${t}, ${uv}, eDx, eDy), textureGrad(${t}, ${uv}+eOff, eDx, eDy), eK)` : `textureGrad(${t}, ${uv}, eDx, eDy)`);
    if (leaf) mp += `{ vec4 tx = texture2D(map, eUv); vec2 ts = vec2(textureSize(map,0)); float lod = max(0., .5*log2(max(max(dot(eDx*ts,eDx*ts), dot(eDy*ts,eDy*ts)), 1e-6))); tx.a *= 1.+lod*.2; diffuseColor *= tx; }`;
    else if (map) mp += `diffuseColor *= ${S('map')};\n`;
    mp += `vec3 nT = vec3(.5,.5,uRm);\n#ifdef USE_NORMALMAP\nnT = ${S('normalMap')}.xyz;\n#endif\n`;
    if (terr) mp += `{ vec2 u2 = eUv*1.3; vec4 c2 = ${S('tMap2', 'u2')}; vec3 n2 = ${S('tN2', 'u2')}.xyz;
      float nz = texture2D(uNoise, vW.xz*.21).r*.6 + texture2D(uNoise, vW.xz*1.3).g*.4;
      float b = smoothstep(.35,.65, vS.z + (nz-.5)*.7 + (dot(c2.rgb, vec3(.33)) - dot(diffuseColor.rgb, vec3(.33)))*1.5);
      diffuseColor.rgb = mix(diffuseColor.rgb, c2.rgb, b); nT = mix(nT, n2, b); }`;
    o.map = mp;
    o.color = decal ? 'diffuseColor.a *= vS.w;' : leaf ? 'diffuseColor.rgb *= .85+.3*texture2D(uNoise, vW.xz*.07+vW.y*.05).r;'
      : plain ? 'diffuseColor.rgb *= .94+.12*texture2D(uNoise, vW.xz*.9+vW.y*.7).r;' : atlas ? '' : 'diffuseColor.rgb *= .92+.16*texture2D(uNoise, vW.xz*.11+vW.y*.09).r;';
    if (terr) o.color = 'diffuseColor.rgb *= .8+.4*texture2D(uNoise, vW.xz*.03).r;';
    o.roughAll = `float roughnessFactor = clamp(${atlas ? 'nT.b*vS.x*2.' : plain ? 'vS.x + (nT.b-.5)*.35' : 'vS.x + (nT.b-uRm)'}, .05, 1.);`;
    o.metal = `float metalnessFactor = ${terr ? '0.' : 'vS.y'};`;
    o.normal = leaf ? 'normal = normalize(vNormal);' : `#ifdef USE_NORMALMAP
      vec3 mapN = vec3((nT.xy*2.-1.)*${plain ? '.5' : 'normalScale'}, 0.); mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05)); normal = normalize(tbn*mapN);
      #endif`;
    if (leaf) { o.pre = 'gScatter = vec3(1.,1.1,.55); gWrap = .5; gThrough = 1.4; gScatterN = normal;'; }
    if (lit) o.emit = 'totalEmissiveRadiance += diffuseColor.rgb*vS.z*4.*uE.x;';
    if (cloth) o.light = `{ float nv = saturate(dot(normal, geometryViewDir)); reflectedLight.indirectDiffuse += reflectedLight.indirectDiffuse*pow(1.-nv,3.)*.6; }`;
    if (plain) o.light = `{ // light through thin things such as lamp shades and drinks
      reflectedLight.indirectDiffuse += reflectedLight.indirectDiffuse*vS.z*.8; }`;
    patch(m, `earth${mode}${atlas ? 'a' : ''}${plain ? 'p' : ''}${tile ? 't' : ''}`, o);
  }
  m.userData.desc = d; m.userData.kind = d.kind || 'opaque';
  return m;
}
