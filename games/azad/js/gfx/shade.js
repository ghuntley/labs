// Shared surface and lighting code for every lit material in the game.
//
// Silhouette parallax occlusion mapping: each surface carries a height field carved
// down from its polygons. The view ray is marched through that field; where it leaves
// the solid again, over an exposed edge or around a curve, the fragment is dropped and
// the outline takes the shape of the relief. A second march toward the key light
// gives self-shadowing.
//
// The same materials share a stack of wear textures (mottle, smudges, scratches,
// streaks, chips, cracks) and one lighting extension: light bounced up off the floor,
// a rim light, and subsurface scattering wrapped around the terminator.
import * as THREE from './three.js';
import { url } from './assets.js';

// tier 0 is flat. steps: [facing, grazing]; refine: bisection steps; shade: self-shadow steps;
// reach: pixels of relief below which the effect fades out; props: relief on modelled props.
export const TIERS = [
  null,
  { steps: [4, 8], refine: 0, shade: 0, reach: 4, props: 0 },
  { steps: [6, 14], refine: 2, shade: 5, reach: 2.4, props: 0 },
  { steps: [10, 24], refine: 4, shade: 10, reach: 1.3, props: 1 },
  { steps: [14, 36], refine: 5, shade: 14, reach: 1, props: 1 },
];
export const shade = { tier: 0, rich: false, wear: false };

/** Relief tier for a quality level. Phones and tablets stay on the light tiers. */
export const tierFor = (want, mobile, chosen) => (mobile ? Math.min(want, chosen && want >= 3 ? 2 : 1) : want);

const blank = new THREE.DataArrayTexture(new Uint8Array([128, 128, 0, 255, 128, 128, 0, 255, 128, 128, 128, 255, 128, 128, 128, 255]), 1, 1, 4);
blank.needsUpdate = true;

export const U = {
  uSun: { value: new THREE.Vector3(0.4, 1, 0.3).normalize() }, // world direction toward the key light
  uPom: { value: new THREE.Vector2(800, 1) }, // pixels per radian, live strength
  uBounce: { value: new THREE.Color(0.1, 0.08, 0.06) }, // light thrown back up by the floor
  uEdgeL: { value: new THREE.Color(0.2, 0.2, 0.25) }, // rim light
  uAge: { value: new THREE.Vector4(0.5, 0.5, 0, 0) }, // weathering, edge wear, moss, soot
  uGrime: { value: new THREE.Color(0.3, 0.26, 0.22) },
  tWear: { value: blank },
};

/** Loads a vertical strip of square layers into an array texture. */
export function layers(file) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => {
      const n = im.width, c = document.createElement('canvas'); c.width = n; c.height = im.height;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
      const t = new THREE.DataArrayTexture(new Uint8Array(x.getImageData(0, 0, n, im.height).data.buffer), n, n, im.height / n);
      t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
      res(t);
    };
    im.onerror = () => rej(new Error(file + ' failed to load')); im.src = url(file);
  });
}
export const loadWear = () => layers('wear.webp').then(t => { U.tWear.value = t; shade.wear = true; }, () => {});

export function pomHead(t) {
  return /* glsl */`
#define POM_MIN ${t.steps[0]}.
#define POM_MAX ${t.steps[1]}
#define POM_REFINE ${t.refine}
#define POM_SHADE ${t.shade}
float pomFade(float depth, float dist){ return smoothstep(${t.reach.toFixed(2)}, ${(t.reach * 3).toFixed(2)}, depth * uPom.x / max(dist, .05)) * uPom.y; }
float pomSteps(float facing, float fade){ return max(3., floor(mix(float(POM_MAX), POM_MIN, facing) * mix(.6, 1., fade))); }
`;
}

export const HEAD = /* glsl */`
uniform vec3 uSun, uBounce, uEdgeL, uGrime; uniform vec2 uPom; uniform vec4 uAge; uniform highp sampler2DArray tWear;
vec3 wearA(vec2 p){ return texture(tWear, vec3(p, 0.)).rgb; } // mottle, smudge, scratches
vec3 wearB(vec2 p){ return texture(tWear, vec3(p, 1.)).rgb; } // streaks, chips, cracks
float azSunVis = 1.; vec3 azScatter = vec3(0.); float azThin = 0.;
`;

// Subsurface scattering: per-channel wrapped diffuse past the terminator, plus light
// carried through thin parts toward the eye.
const SCATTER = THREE.ShaderChunk.lights_physical_pars_fragment.replace('void RE_Direct_Physical(', 'void RE_Direct_Base(') + /* glsl */`
void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  RE_Direct_Base(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  if (azScatter.r + azScatter.g > 0.) {
    float nl = dot(geometryNormal, directLight.direction);
    vec3 w = azScatter * .6;
    vec3 wrap = max(clamp((nl + w) / ((1. + w) * (1. + w)), 0., 1.) - clamp(nl, 0., 1.), 0.);
    float back = pow(clamp(dot(geometryViewDir, -normalize(directLight.direction + geometryNormal * .4)), 0., 1.), 4.) * azThin;
    reflectedLight.directDiffuse += (wrap + back * azScatter) * directLight.color * material.diffuseColor * RECIPROCAL_PI;
  }
}`;

/**
 * Hooks the shared lighting into a patched standard material.
 * o.scatter: enable subsurface scattering (set azScatter / azThin in the colour stage).
 * o.rim: rim light strength. o.bounce: bounce light strength.
 */
export function light(sh, { scatter = false, rim = 0, bounce = 1, head = '' } = {}) {
  Object.assign(sh.uniforms, U);
  let f = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD).replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + head);
  if (scatter) f = f.replace('#include <lights_physical_pars_fragment>', SCATTER);
  f = f.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= azSunVis;'));
  f = f.replace('#include <lights_fragment_end>', `{
      vec3 wn = inverseTransformDirection(geometryNormal, viewMatrix);
      // floor bounce reaches undersides and walls, fading with height above the floor
      vec3 wp = cameraPosition - transpose(mat3(viewMatrix)) * vViewPosition;
      irradiance += uBounce * ${bounce.toFixed(2)} * (.55 - .45 * wn.y) * mix(1., .35, smoothstep(0., 14., wp.y));
    }
    #include <lights_fragment_end>` + (rim ? `
    { // rim light from behind and above the subject
      vec3 V = geometryViewDir; float fr = 1. - saturate(dot(geometryNormal, V));
      vec3 up = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);
      float k = fr * fr * fr * saturate(.55 + .6 * dot(geometryNormal, up));
      reflectedLight.directDiffuse += uEdgeL * ${rim.toFixed(2)} * k * (.3 + .7 * diffuseColor.rgb);
    }` : ''));
  sh.fragmentShader = f;
  return sh;
}

/** Tangent-space normal from a map whose blue channel holds height. */
export const normalXY = (v = 'pomTex') => `vec3 mapN = vec3(${v}.xy * 2. - 1., 0.); mapN.z = sqrt(max(1. - dot(mapN.xy, mapN.xy), .05)); mapN.xy *= normalScale; normal = normalize(tbn * mapN);`;
