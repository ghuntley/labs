// Street light for the canyon under the great leap. The lamps along the street, the spill from shop windows
// and a wash up the facades are added inside each surface's own shading, so dozens of pools of light cost no
// extra lights and still fall off across relief, normal maps and roughness.
import { THREE, gain } from './kit.js';

export function canyonLight(R, K, ground) {
  const zc = (K.z0 + K.z1) / 2, half = (K.z1 - K.z0) / 2 - K.walk, f = v => v.toFixed(2);
  const U = { awK: { value: new THREE.Vector3(1, 1, 1) } };
  const PARS = `
uniform vec3 awK;
float awH(float n){ return fract(sin(n*127.1)*43758.5453); }
vec3 awShop(float i){ float h=awH(i); return h<.35? vec3(.55,1.,.8) : h<.7? vec3(1.,.62,.3) : h<.82? vec3(1.,.3,.22) : vec3(.5,.75,1.); }
`;
  // Lamps stand every 16 m on each kerb, staggered by 8, as in sets/roofs.js.
  const BODY = `
#if defined(RE_Direct) && defined(STANDARD)
{
  vec3 aW = cameraPosition + transpose(mat3(viewMatrix)) * geometryPosition;
  float aY = aW.y - ${f(ground)}, aZ = aW.z - ${f(zc)};
  mat3 aV = mat3(viewMatrix);
  vec3 aKeep = reflectedLight.directSpecular; reflectedLight.directSpecular = vec3(0.);
  if (aY < 30.) for (int s = 0; s < 2; s++) {
    float sg = s == 0 ? -1. : 1., o = s == 0 ? -120. : -112.;
    float i0 = floor((aW.x - o) / 16.);
    for (int j = 0; j < 2; j++) {
      float i = i0 + float(j), lx = o + i * 16.;
      if (abs(lx - ${f(K.cross)}) <= 8.) continue;
      vec3 d = vec3(lx, ${f(K.lampH + 0.3)} - aY, sg * ${f(half - 1.4)} - aZ); float d2 = dot(d, d) + 1.;
      vec3 l = d * inversesqrt(d2);
      float cone = mix(.12, 1., smoothstep(-.1, .6, l.y));
      vec3 c = mod(i, 3.) < .5 ? vec3(.7, 1., .88) : vec3(1., .66, .36);
      directLight.color = c * (70. / d2) * cone * awK.x * smoothstep(400., 150., d2);
      directLight.direction = aV * l; directLight.visible = true;
      RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    }
    // shop windows
    float cellI = floor(aW.x / 6.), sx = (cellI + .5) * 6.;
    if (aY < 8. && awH(cellI + sg * 31.) > .35) {
      vec3 d = vec3((sx - aW.x) * .5, 1.8 - aY, sg * ${f((K.z1 - K.z0) / 2 - 0.6)} - aZ); float d2 = dot(d, d) + 1.5;
      float edge = smoothstep(3., 1.5, abs(sx - aW.x));
      directLight.color = awShop(cellI * 1.7 + sg) * (5. / d2) * edge * awK.x;
      directLight.direction = aV * normalize(d); directLight.visible = true;
      RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    }
  }
  // Light thrown back up the walls from the street, strongest low down and broken into bays.
  if (aY > 1. && abs(aZ) < 12.) {
    float bay = .55 + .45 * sin(aW.x * .21 + sign(aZ) * 2.) * sin(aW.x * .07 + 1.);
    float fall = exp(-max(aY - 4., 0.) / 18.) * .8 + .1;
    vec3 l = normalize(vec3(.35, -.75, -sign(aZ) * .55));
    directLight.color = mix(vec3(1., .74, .5), vec3(.5, .95, .8), smoothstep(6., 24., aY)) * fall * bay * awK.y;
    directLight.direction = aV * l; directLight.visible = true;
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }
  reflectedLight.directSpecular = aKeep + min(reflectedLight.directSpecular, vec3(awK.z));
}
#endif
`;
  const done = new Map();
  const apply = src => {
    if (!src?.isMeshStandardMaterial || src.transparent || /^scr_|^glow/.test(src.name)) return src;
    if (done.has(src)) return done.get(src);
    const m = src.userData.mx && R.cloneMaterial ? R.cloneMaterial(src) : src.clone(), inner = src.awHook;
    m.onBeforeCompile = sh => {
      inner?.(sh); Object.assign(sh.uniforms, U);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS).replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\n' + BODY);
    };
    m.customProgramCacheKey = () => (inner ? 'awk-canyon|awDetail' : 'awk-canyon');
    done.set(src, m); return m;
  };
  return {
    light(...roots) { for (const r of roots) r.traverse(o => { if (o.isMesh) { o.material = apply(o.material); o.castShadow = false; } }); },
    set(lamps, wash) { const g = gain(R); U.awK.value.set(lamps * g, wash * g, 1.5 * g); },
    dispose() { for (const m of done.values()) m.dispose(); },
  };
}
