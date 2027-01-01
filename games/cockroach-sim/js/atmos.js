// Sky dome, image-based light and shared material patches
// (sun-tinted height fog, wind sway, foliage translucency, caustics).
import * as THREE from 'three';
import { noiseTex } from './tex.js';

// Uniforms shared by every patched material in the current habitat.
export const G = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSkySun: { value: new THREE.Vector3(0, 1, 0) },
  uSunCol: { value: new THREE.Color(1, 1, 1) },
  uFogSun: { value: new THREE.Color(1, 1, 1) },
  uFogP: { value: new THREE.Vector4(0, 0.01, 0, 0) }, // x: height falloff, y: base density, z: sun scatter, w: start
  uNoise: { value: null },
  uPush: { value: new THREE.Vector4(0, -100, 0, 0) }, // player position for foliage push
  uCaustic: { value: 0 },
  uWind: { value: 1 },
};

const SKY_V = `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position = p.xyww; }`;
const SKY_F = `precision highp float; varying vec3 vDir;
uniform vec3 uZen, uHor, uGnd, uSunCol, uSunDir, uCloudCol, uCloudDark; uniform float uTime, uCloud, uSunSize, uGlow, uEnv; uniform sampler2D uNoise;
float fbm(vec2 p){ return texture2D(uNoise,p).r*.55 + texture2D(uNoise,p*2.7+.3).g*.3 + texture2D(uNoise,p*7.1+.7).b*.15; }
void main(){
  vec3 d = normalize(vDir); float h = d.y;
  float sd = max(dot(d,uSunDir),0.);
  vec3 c = mix(uHor, uZen, pow(clamp(h,0.,1.), .45));
  c += uSunCol*(pow(sd,6.)*.25 + pow(sd,48.)*.6)*uGlow;
  c = mix(c, uHor*1.05+uSunCol*.12*pow(sd,3.)*uGlow, exp(-max(h,0.)*14.)*.5);
  if (uCloud > 0. && h > 0.) {
    vec2 uv = d.xz/(h+.12)*.09 + vec2(uTime*.0015, uTime*.0006);
    float n = fbm(uv); float cov = smoothstep(1.-uCloud, 1.-uCloud+.28, n)*smoothstep(0.,.18,h);
    float n2 = fbm(uv + uSunDir.xz*.02);
    float lit = clamp(.55 + (n-n2)*5., 0., 1.);
    vec3 cc = mix(uCloudDark, uCloudCol, lit) + uSunCol*pow(sd,8.)*.5*(1.-cov*.5);
    c = mix(c, cc, cov*.92);
  }
  float disc = smoothstep(1.-uSunSize, 1.-uSunSize*.6, sd);
  c += uSunCol*disc*mix(30., 4., uEnv);
  c = mix(c, uGnd, smoothstep(0., -.08, h));
  gl_FragColor = vec4(c, 1.);
}`;

export function makeSky(o) {
  const col = (c, k = 1) => new THREE.Color(c).multiplyScalar(k);
  const m = new THREE.ShaderMaterial({
    vertexShader: SKY_V, fragmentShader: o.frag || SKY_F, side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uZen: { value: col(o.zenith, o.k ?? 1) }, uHor: { value: col(o.horizon, o.k ?? 1) }, uGnd: { value: col(o.ground ?? 0x202020, o.k ?? 1) },
      uSunCol: { value: col(o.sun ?? 0xffffff, o.sunK ?? 1) }, uSunDir: G.uSkySun, uTime: G.uTime, uNoise: { value: noiseTex() },
      uCloud: { value: o.cloud ?? 0 }, uCloudCol: { value: col(o.cloudCol ?? 0xffffff, o.k ?? 1) }, uCloudDark: { value: col(o.cloudDark ?? 0x8090a0, o.k ?? 1) },
      uSunSize: { value: o.sunSize ?? 0.0006 }, uGlow: { value: o.glow ?? 1 }, uEnv: { value: 0 },
    },
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), m);
  mesh.frustumCulled = false; mesh.renderOrder = -10;
  mesh.onBeforeRender = (r, s, cam) => { mesh.position.copy(cam.position); mesh.updateMatrixWorld(); };
  return mesh;
}

// Bake an environment map from the sky plus optional bright cards / dark masses.
export function bakeEnv(renderer, sky, extras = []) {
  const scene = new THREE.Scene();
  const s = new THREE.Mesh(sky.geometry, sky.material);
  sky.material.uniforms.uEnv.value = 1;
  scene.add(s);
  for (const e of extras) scene.add(e);
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(scene, 0.02, 0.5, 200);
  pm.dispose();
  sky.material.uniforms.uEnv.value = 0;
  for (const e of extras) { e.geometry.dispose(); e.material.dispose(); }
  return rt;
}
export function envCard(color, k, w, h, x, y, z) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
  m.position.set(x, y, z); m.lookAt(0, 0, 0); return m;
}
export function envBlob(color, k, r, x, y, z, sy = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) }));
  m.position.set(x, y, z); m.scale.y = sy; return m;
}

const NOISE_F = `
float causticAt(vec2 p, float t){
  vec2 wq = (texture2D(uNoise, p*.012+t*.015).rg-.5)*.12;
  vec2 a = p*.011 + wq + vec2(t*.012, t*.007), b = p*.017 - wq*.7 - vec2(t*.009, -t*.011);
  float c1 = texture2D(uNoise, a).a;
  float c2 = texture2D(uNoise, b).a;
  float m = .4+.9*texture2D(uNoise, p*.004+t*.005).r;
  return (pow(1.-c1, 4.)*1. + pow(1.-c2, 4.)*.8 + pow(1.-max(c1,c2), 2.5)*1.)*m;
}`;

/**
 * Patch a built-in material.
 * o.wind: sway amplitude (uses uv.y or vertex height), o.flutter, o.trans: translucency,
 * o.push: bend away from the player, o.world: world-space variation.
 */
export function patch(mat, o = {}, uni) {
  G.uNoise.value = noiseTex();
  const key = JSON.stringify(o);
  mat.userData.patch = o;
  mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, G, uni);
    let vhead = 'uniform float uTime; uniform float uWind; uniform vec4 uPush; varying vec3 vWPos;\n' + (o.vhead || '') + '\n';
    let fhead = 'uniform float uTime; uniform vec3 uSunDir, uSkySun, uSunCol, uFogSun; uniform vec4 uFogP; uniform sampler2D uNoise; uniform float uCaustic; uniform vec4 uPush; varying vec3 vWPos;\n' + NOISE_F + '\n' + (o.fhead || '') + '\n';
    let vbegin = '#include <begin_vertex>\n' + (o.vert || '') + '\n';
    let vproj = `
vec4 wPos = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
wPos = instanceMatrix * wPos;
#endif
wPos = modelMatrix * wPos;
`;
    if (o.wind) {
      const w = o.windH ? `clamp((position.y)/${o.windH.toFixed(1)},0.,1.5)` : o.atlas ? `clamp(fract(uv.y*2.)*${(o.atlas).toFixed(2)},0.,1.)` : `clamp(uv.y,0.,1.)`;
      vproj += `{
 float wk = ${w}; wk *= wk;
 float ph = dot(wPos.xz, vec2(.045,.031));
 float g = sin(uTime*1.3+ph)*.6 + sin(uTime*2.9+ph*2.3+wPos.y*.2)*.3 + sin(uTime*.7+ph*.5)*.5;
 wPos.x += g*wk*${o.wind.toFixed(3)}*uWind; wPos.z += cos(uTime*1.1+ph*1.3)*wk*${(o.wind * 0.6).toFixed(3)}*uWind;
 ${o.flutter ? `wPos.y += sin(uTime*7.+wPos.x*1.7+wPos.z*1.3)*wk*${o.flutter.toFixed(3)}*uWind;` : ''}
 ${o.push ? `vec3 dp = wPos.xyz-uPush.xyz; float dl = length(dp.xz); float pk = (1.-smoothstep(1.,${o.push.toFixed(1)},dl))*(1.-smoothstep(2.,8.,abs(dp.y)));
 wPos.xz += dp.xz/max(dl,.01)*pk*2.2*(.3+wk); wPos.y -= pk*1.2*wk;` : ''}
}`;
    }
    if (o.vworld) vproj += o.vworld + '\n';
    vproj += `vWPos = wPos.xyz;
vec4 mvPosition = viewMatrix * wPos;
gl_Position = projectionMatrix * mvPosition;`;
    sh.vertexShader = vhead + sh.vertexShader.replace('#include <begin_vertex>', vbegin).replace('#include <project_vertex>', vproj)
      .replace('#include <worldpos_vertex>', `#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
vec4 worldPosition = wPos;
#endif`);

    let f = sh.fragmentShader;
    if (o.vary) f = f.replace('#include <map_fragment>', `#include <map_fragment>
{ float mv = texture2D(uNoise, vWPos.xz*${(o.varyScale ?? 0.004).toFixed(4)}).r; float mv2 = texture2D(uNoise, vWPos.xz*.021+vWPos.y*.01).g;
  diffuseColor.rgb *= 1. + (mv-.5)*${o.vary.toFixed(2)} + (mv2-.5)*${(o.vary * 0.5).toFixed(2)}; }`);
    if (o.map) f = f.replace('#include <map_fragment>', '#include <map_fragment>\n' + o.map);
    if (o.metal) f = f.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + o.metal);
    if (o.norm) f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + o.norm);
    if (o.frag) f = f.replace('#include <color_fragment>', '#include <color_fragment>\n' + o.frag);
    if (o.rough) f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + o.rough);
    if (o.soft) f = f.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;');
    if (o.fade) f = f.replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
{ float cd = length(vWPos - cameraPosition); float dz = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
  if (cd < ${o.fade.toFixed(1)}*(.45+.55*dz)) discard;
  ${o.cut ? `if (uPush.w > 0.) { vec3 ax = uPush.xyz + vec3(0.,1.,0.) - cameraPosition; float al = length(ax); ax /= al; vec3 rv = vWPos - cameraPosition; float along = dot(rv, ax);
    if (along > 0. && along < al - 1.5) { float rad = length(rv - ax*along); float keep = smoothstep(1.5, 4.5 + along*.08, rad); if (keep*.8 + .2 < dz) discard; } }` : ''} }`);
    let light = '';
    if (o.trans) light += `{
 vec3 V = normalize(vWPos - cameraPosition);
 vec3 Nw = inverseTransformDirection(normal, viewMatrix);
 float back = pow(max(dot(V, uSunDir),0.), 3.)*.8 + max(dot(-Nw, uSunDir),0.)*.5 + .12;
 float sh = 1.;
 #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
 sh = .35 + .65*getShadowMask();
 #endif
 reflectedLight.indirectDiffuse += diffuseColor.rgb * uSunCol * back * ${o.trans.toFixed(2)} * sh;
}`;
    if (o.caustic !== false) light += `
if (uCaustic > 0.) { vec3 Nw2 = inverseTransformDirection(normal, viewMatrix);
 float ck = causticAt(vWPos.xz + vWPos.y*.3, uTime) * clamp(Nw2.y*.8+.3,0.,1.);
 reflectedLight.directDiffuse += diffuseColor.rgb*uSunCol*ck*uCaustic*(.4+length(reflectedLight.directDiffuse)); }`;
    if (o.emit) light += '\n' + o.emit;
    if (o.trans) f = f.replace('void main() {', '#include <shadowmask_pars_fragment>\nvoid main() {');
    f = f.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + light);
    f = f.replace('#include <fog_fragment>', `#ifdef USE_FOG
{ vec3 fv = vWPos - cameraPosition; float fd = length(fv); vec3 fdir = fv/max(fd,1e-3);
  float dist = max(fd - uFogP.w, 0.);
  #ifdef FOG_EXP2
  float ff = 1.0 - exp(-fogDensity*fogDensity*dist*dist);
  #else
  float ff = smoothstep(fogNear, fogFar, fd);
  #endif
  float hf = uFogP.y * exp(-max(vWPos.y,0.)*uFogP.x) * (1.-exp(-dist*.01));
  ff = clamp(ff + hf*(1.-ff), 0., 1.);
  float sc = pow(max(dot(fdir,uSkySun),0.), 5.)*uFogP.z;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor + uFogSun*sc, ff); }
#endif`);
    sh.fragmentShader = fhead + f;
  };
  return mat;
}
