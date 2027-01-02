// One-off materials that the views and sets ask for by name.
import * as THREE from './three.js';
import { TEX, U, patch } from './mats.js';
import { BRDF } from './glsl.js';
import { loadTex } from './assets.js';

export const loadEarthMap = () => loadTex('mat/earth.webp', { repeat: false, max: 1280 });

// The Earth globe: longitude 0 faces +z, east is +x.
export function earthMaterial(earthTex) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { tE: { value: earthTex }, tC: { value: TEX.clouds }, uTime: U.uTime },
    vertexShader: 'varying vec3 vN; varying vec3 vO; varying vec3 vV; void main(){ vO = normalize(position); vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: BRDF + `uniform sampler2D tE, tC; uniform float uTime; varying vec3 vN; varying vec3 vO; varying vec3 vV;
      void main(){ vec3 o = normalize(vO); float lon = atan(o.x, o.z), lat = asin(clamp(o.y, -1., 1.));
        vec2 uv = vec2(lon / 6.2831853 + .5, .5 - lat / 3.14159265);
        vec3 c = texture2D(tE, uv).rgb;
        float sea = smoothstep(.02, .12, c.b - c.r);
        vec3 L = normalize(vec3(-.5, .4, .8)); float d = max(dot(vN, L), 0.);
        float cl = smoothstep(.55, .8, texture2D(tC, uv * vec2(4., 2.) + vec2(uTime * .004, 0.)).r) * .55;
        vec3 col = c * (.2 + d * 1.3) * 1.3 + vec3(.01, .03, .08) * sea;
        // smooth seas, rough land
        col += vec3(1., .9, .8) * min(ggx(normalize(vN), normalize(vV), L, mix(.85, .32, sea), vec3(.04)), vec3(4.)) * 2.2;
        col = mix(col, vec3(.3 + d * 1.2), cl);
        vec2 gd = abs(fract(vec2(lon, lat) / .2618 + .5) - .5); col += vec3(.1, .5, 1.) * smoothstep(.03, 0., min(gd.x, gd.y)) * .12;
        float fr = pow(1. - max(dot(vN, vV), 0.), 3.); col += vec3(.2, .5, 1.2) * fr * 1.5;
        gl_FragColor = vec4(col, 1.); }`,
  });
  return mat;
}
export function atmosphereMaterial() {
  return new THREE.ShaderMaterial({ transparent: true, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec3 vN; varying vec3 vV; void main(){ float a = pow(clamp(-dot(vN, vV) * 2.2, 0., 1.), 2.5); gl_FragColor = vec4(vec3(.2, .5, 1.3) * a, 1.); }' });
}

// Soft halos around lamps.
export function haloMaterial(scale) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, uniforms: { uS: { value: scale } },
    vertexShader: 'uniform float uS; varying vec3 vC; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = min(uS * 3. / -mv.z, 200.); vC *= 1. - smoothstep(150., 600., -mv.z); }',
    fragmentShader: 'varying vec3 vC; void main(){ float r = max(0., 1. - length(gl_PointCoord - .5) * 2.); gl_FragColor = vec4(vC * r * r * r * .5, 1.); }' });
  return m;
}

// The basin at night, seen from the air.
let cityM;
export function cityMaterial() {
  if (cityM) return cityM;
  cityM = patch(new THREE.MeshStandardMaterial({ roughness: 0.8 }), 'city', { frag: [['#include <emissivemap_fragment>', `{
        vec2 p = vW.xz; vec3 c = vec3(0.);
        vec2 g = abs(fract(p / 120.) - .5) * 120.; float fw = length(fwidth(p));
        float st = smoothstep(5. + fw, 3., min(g.x, g.y));
        vec2 cell = floor(p / 6.); float on = step(.72, h21(cell));
        float dots = mix(on * smoothstep(.5, .1, length(fract(p / 6.) - .5)) * 3., .12, smoothstep(1., 5., fw));
        vec3 tint = mix(vec3(1., .6, .25), vec3(.8, .9, 1.), step(.8, h21(cell + 3.)));
        c += tint * dots * (.4 + st * 2.5) * .9;
        vec2 G = abs(fract(p / 600. + .3) - .5) * 600.; float fw2 = smoothstep(10. + fw, 6., min(G.x, G.y));
        c += mix(vec3(1., .15, .1), vec3(1., .9, .7), step(G.x, G.y)) * fw2 * 1.2;
        c += vec3(1., .5, .2) * st * .12;
        totalEmissiveRadiance = c; diffuseColor.rgb = vec3(.03, .03, .035) * (.7 + .6 * h21(floor(p / 24.)));
      }`]] });
  cityM.userData.shared = true; cityM.userData.noShadow = true;
  return cityM;
}

