import * as T from '../vendor/three.module.min.js';
import { DESCENT, STRIDE } from './course.js';

// The disc, shafts, shadow frustum, transmission and water glints all use
// this direction, in the (non-rotating) frame of the ridge.
export const SUN = new T.Vector3(0.56, 0.36, -0.77).normalize();
const across = new T.Vector3(SUN.z, 0, -SUN.x).normalize();
const up = new T.Vector3().crossVectors(SUN, across);
export function followSun(light, p, base) {
  const target = light.target.position.copy(p), shadow = light.shadow;
  const step = (shadow.camera.right - shadow.camera.left) / shadow.mapSize.x;
  // Snap in absolute light space, but send only the small correction to
  // the GPU. The sampling grid mustn't slide when the origin changes.
  for (const axis of [across, up]) {
    const d = target.dot(axis) + base.y * axis.y + base.z * axis.z;
    target.addScaledVector(axis, Math.round(d / step) * step - d);
  }
  light.position.copy(target).addScaledVector(SUN, 55);
}

// Integrate two banks of mist along the eye ray. Height above the descending
// valley floor is invariant under a whole-chunk rebase. Work in scene-linear
// light (three's built-in fog chunk runs *after* the output transform).
export const mist = `
  float density(float h) {
    return .00091 + .0031 * (1. - smoothstep(-105., 9., h))
      + .0025 * (1. - smoothstep(0., 32., abs(h + 38.)));
  }
  vec3 aerial(vec3 rgb, vec3 toEye, vec3 lightDir) {
    float d = length(toEye);
    vec3 delta = -toEye * mat3(viewMatrix);
    const vec3 grade = vec3(0., 1., -${DESCENT / STRIDE});
    float h = dot(cameraPosition, grade), dh = dot(delta, grade);
    float depth = .5 * (density(h + .25*dh) + density(h + .75*dh));
    float haze = 1. - exp2(-max(0., d-6.) * (depth + .000005*d));
    float mu = max(0., dot(-toEye / max(d, .001), lightDir));
    float mie = .032 / pow(1.49 - 1.4*mu, 1.5);
    vec3 air = mix(vec3(.067,.195,.37), vec3(.235,.47,.78), smoothstep(-130.,30.,h+dh));
    return mix(rgb, air + vec3(1.76,.89,.34)*mie, haze);
  }`;

// Share three's skinning/instancing, derivative tangent frames, direct PBR
// and PCF code. Only the finish differs between families of batched meshes.
export function alpine(material, rim, scatter = 0, finish = '') {
  material.customProgramCacheKey = () => 'alpine:' + finish;
  material.onBeforeCompile = shader => {
    shader.uniforms.edgeLight = { value: new T.Vector2(rim, scatter) };
    let source = shader.fragmentShader;
    // R/G/B of the same linear texture: AO, roughness and either strap
    // metalness or light behind glass. One filtered sample for all three.
    if (material.aoMap) {
      source = source.replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= texelRoughness.r;
        reflectedLight.directDiffuse *= .67 + .33 * texelRoughness.r;`);
      if (material.metalnessMap) source = source.replace('#include <metalnessmap_fragment>',
        'float metalnessFactor = metalness * texelRoughness.b;');
    }
    if (finish === 'kit') source = source.replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor += .28 * (1. - smoothstep(.015,.18,max3(vColor.rgb)));`);
    const lamps = finish === 'kit' || finish === 'markers' ? `
      // HDR vertex ink encodes lamps without splitting a batch per light.
      outgoingLight += vColor.rgb * smoothstep(1.5,2.,max3(vColor.rgb));` : '';
    const windows = finish === 'windows' ? `
      float pane = 1. - smoothstep(.25,.58,roughnessFactor);
      outgoingLight += pane * vec3(.055,.16,.27) * (.28 + fresnel);
      outgoingLight += vec3(5.1,1.87,.32) * texelRoughness.b;` : '';
    const snow = finish === 'snow';
    shader.fragmentShader = `uniform vec2 edgeLight;\n${mist}\n` + source
      .replace('#include <fog_fragment>', '')
      .replace('#include <opaque_fragment>', `
        vec3 V = normalize(vViewPosition), L = directionalLights[0].direction;
        float fresnel = pow(1. - saturate(dot(normal,V)), 3.0);
        float lit = saturate(.38 + dot(normal,L));
        outgoingLight += edgeLight.x * fresnel * mix(vec3(.23,.47,.76),vec3(1.68,1.09,.48),lit);
        // Thin boughs, fabric and snow scatter on the side facing away
        // from the sun, strongest looking towards it through the surface.
        if (edgeLight.y > 0.) {
          float forward = saturate(dot(-V,L));
          float through = saturate(.38 - dot(normal,L));
          vec3 tint = sqrt(max(diffuseColor.rgb,vec3(0.))) * vec3(1.75,1.,.36);
          outgoingLight += edgeLight.y * tint * through * (.11 + forward*forward) * (.42 + fresnel);
        }
        ${windows}${lamps}
        ${snow ? 'outgoingLight = mix(outgoingLight, vec3(.21,.46,.76), .26);' :
          'outgoingLight = aerial(outgoingLight, vViewPosition, L);'}
        #include <opaque_fragment>`);
  };
  return material;
}
