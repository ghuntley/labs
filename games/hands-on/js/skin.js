import * as THREE from '../../skyspine/vendor/three.module.min.js';

export const TONES = ['a', 'b', 'c', 'd'];
export const TONE_NAMES = { d: 'Fair', a: 'Light', b: 'Tan', c: 'Deep' };

const loader = new THREE.TextureLoader();
const cache = new Map();
export function tex(url, srgb = false) {
  if (!cache.has(url)) cache.set(url, loader.loadAsync(url).then(t => {
    t.flipY = false;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }));
  return cache.get(url);
}

// Wrapped, per-channel diffuse approximates light bleeding through skin;
// a second, broader specular lobe gives the soft sheen of real skin.
const SKIN_DIRECT = `
void RE_Direct_Skin( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  float nl = dot( geometryNormal, directLight.direction );
  float nlSoft = dot( skinSoftN, directLight.direction );
  float dotNL = saturate( nl );
  vec3 wrap = vec3( 0.42, 0.16, 0.10 );
  vec3 sc = saturate( ( vec3( nlSoft, mix( nlSoft, nl, 0.5 ), nl ) + wrap ) / ( 1.0 + wrap ) );
  sc = sc * sc * ( 3.0 - 2.0 * sc ) * 0.6 + sc * 0.4;
  vec3 diff = mix( sc, vec3( dotNL ), skinNail * 0.7 );
  reflectedLight.directDiffuse += diff * directLight.color * BRDF_Lambert( material.diffuseColor );
  // light passing through thin flesh (fingers, webbing)
  float back = pow( saturate( dot( geometryViewDir, -normalize( directLight.direction + geometryNormal * 0.4 ) ) ), 3.0 );
  reflectedLight.directDiffuse += back * skinThin * vec3( 1.0, 0.28, 0.14 ) * directLight.color * material.diffuseColor * 0.35;
  vec3 irradiance = dotNL * directLight.color;
  PhysicalMaterial m2 = material;
  reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material ) * 0.85;
  m2.roughness = min( 1.0, material.roughness * 1.45 );
  reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, m2 ) * 0.3;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Skin
`;

export function skinMaterial({ map, normalMap, ormMap, color = 0xffffff }) {
  const m = new THREE.MeshPhysicalMaterial({
    map, normalMap, roughnessMap: ormMap, aoMap: ormMap, color,
    roughness: 1, metalness: 0, ior: 1.4, specularIntensity: 0.9,
    sheen: 0.25, sheenRoughness: 0.5, sheenColor: new THREE.Color(0.9, 0.6, 0.5),
  });
  m.normalScale.set(1, 1);
  m.aoMapIntensity = 0.8;
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vThin;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vThin = clamp( smoothstep( -0.09, -0.13, position.z ) + smoothstep( -0.045, -0.07, position.x ) * step( position.z, 0.0 ), 0.0, 1.0 );`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vThin; vec3 skinSoftN; float skinNail; float skinThin;')
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + SKIN_DIRECT)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        skinSoftN = normalize( mix( nonPerturbedNormal, normal, 0.35 ) );
        skinNail = texture2D( roughnessMap, vRoughnessMapUv ).b;
        skinThin = vThin;`)
      .replace('#include <aomap_fragment>', `
        float aoS = texture2D( aoMap, vAoMapUv ).r;
        vec3 aoC = mix( vec3( aoS ), vec3( 1.0 ), vec3( 0.45, 0.2, 0.12 ) );
        reflectedLight.indirectDiffuse *= aoC;
        reflectedLight.directDiffuse *= mix( vec3( 1.0 ), aoC, 0.5 );
        reflectedLight.indirectSpecular *= aoS;`);
  };
  m.customProgramCacheKey = () => 'skin1';
  return m;
}

export async function loadSkin(base, tone = 'a') {
  const [map, normalMap, ormMap] = await Promise.all([tex(`${base}skin_${tone}.jpg`, true), tex(`${base}skin_n.jpg`), tex(`${base}skin_orm.jpg`)]);
  return skinMaterial({ map, normalMap, ormMap });
}
