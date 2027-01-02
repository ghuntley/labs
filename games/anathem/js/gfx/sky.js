// Sky dome: photographed skies, stars, and a procedural planet for orbit.
import * as THREE from './three.js';
import { G, FOG } from './materials.js';

export const SKIES = { day: 0.838, gold: 0.138, dusk: 0.043, dawn: 0.15, night: 1.062, grey: 0.402, hall: 0.565 };

const FRAG = `
varying vec3 vD; uniform sampler2D tSky, uNoise; uniform float uRot, uGain, uStars, uSpace, uCap, uTime, uHaze, uCloud; uniform vec3 uTint, uSunCol, uGroundCol, uPlanet;
${FOG}
float h31(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < OCT; i++) { s += a * n3(p); p = p * 2.03 + 1.7; a *= .5; } return s; }
vec3 stars(vec3 d){ vec3 c = vec3(0.);
  for (int k = 0; k < 2; k++) { vec3 p = d * (k == 0 ? 160. : 320.); vec3 i = floor(p); float h = h31(i);
    if (h > .985) { vec3 o = vec3(h31(i + 3.1), h31(i + 7.7), h31(i + 1.3)) * .6 + .2; float s = (1. - smoothstep(0., .35, length(fract(p) - o)));
      c += s * (h - .985) * 90. * mix(vec3(1., .8, .6), vec3(.7, .8, 1.), h31(i + 9.)); } }
  float bd = dot(d, normalize(vec3(.3, .5, .8))) * 3.5; float band = exp(-bd * bd);
  return c + band * fbm(d * 4.) * vec3(.05, .05, .07); }
vec3 space(vec3 d){
  vec3 c = uCap > .5 ? vec3(.01, .012, .016) : stars(d);
  float sd = max(dot(d, uSunDir), 0.);
  c += uSunCol * (smoothstep(.99985, .99995, sd) * 40. + pow(sd, 800.) * 2. + pow(sd, 40.) * .08);
  // planet
  float R = 6.4; vec3 ce = uPlanet; float b = dot(d, ce); float h = b * b - dot(ce, ce) + R * R;
  float atm = R * 1.025; float ha = b * b - dot(ce, ce) + atm * atm;
  vec3 ac = vec3(.25, .5, 1.);
  if (h > 0. && b > 0.) {
    vec3 p = d * (b - sqrt(h)); vec3 n = normalize(p - ce); float l = dot(n, uSunDir);
    vec3 q = n * 3. + vec3(uTime * .002, 0., 0.);
    float e = fbm(q * 1.3); float land = smoothstep(.5, .53, e);
    vec3 col = mix(vec3(.01, .04, .1), mix(vec3(.08, .12, .04), vec3(.3, .24, .15), smoothstep(.5, .65, fbm(q * 4.))), land);
    col = mix(col, vec3(.8), smoothstep(.75, .85, abs(n.z) + e * .2));
    float cl = smoothstep(.48, .75, fbm(q * 2.6 + fbm(q * 5.) * .6 + 7.));
    col = mix(col, vec3(.9), cl * .9);
    float day = smoothstep(-.1, .3, l);
    vec3 pc = col * uSunCol * max(l, 0.) * .9;
    pc += land * (1. - cl) * (1. - day) * step(.72, n3(q * 60.)) * smoothstep(.5, .6, e) * vec3(1., .6, .25) * .25;
    float fr = pow(max(1. - max(dot(n, -d), 0.), 0.), 3.);
    c = pc + ac * (fr * 1.2 + .06) * day * 1.5 + vec3(1., .4, .15) * exp(-abs(l) * 12.) * fr * .6;
  } else if (ha > 0. && b > 0.) {
    vec3 p = d * b; vec3 n = normalize(p - ce); float t = 1. - (length(p - ce) - R) / (atm - R);
    c += ac * t * t * t * smoothstep(-.3, .4, dot(n, uSunDir)) * 2.5;
  }
  return c; }
void main(){ vec3 d = normalize(vD); vec3 c;
  if (uSpace > .5) { c = space(d);
    if (uCap > .5) { // a trace of photographed sky gives metal in orbit something to reflect
      vec2 uv = vec2(fract((atan(d.z, d.x) - uRot) / 6.2831853 + .5), asin(clamp(abs(d.y), 0., 1.)) / 3.14159265 + .5);
      vec3 e = texture2D(tSky, uv).rgb; e *= e; c += min(e / max(1. - e, .04), vec3(2.)) * uTint * .08; } }
  else {
    float a = atan(d.z, d.x) - uRot; vec2 uv = vec2(fract(a / 6.2831853 + .5), asin(clamp(d.y, -1., 1.)) / 3.14159265 + .5);
    vec3 e = texture2D(tSky, uv).rgb; e *= e; c = min(e / max(1. - e, .04), vec3(uCap > .5 ? 3. : 24.)) * uGain * uTint;
    if (uStars > 0. && uCap < .5) c += stars(d) * uStars * smoothstep(0., .25, d.y);
    if (uCloud > 0.) { vec2 cp = d.xz / (d.y + .12); float n = texture2D(uNoise, cp * .08 + uTime * .002).r * .6 + texture2D(uNoise, cp * .21 + uTime * .003).g * .4;
      c = mix(c, uFogCol * (.6 + .8 * n) + uFogSun * .3, smoothstep(.35, .7, n) * uCloud * smoothstep(0., .2, d.y)); }
    float s = pow(max(dot(d, uSunDir), 0.), 6.);
    vec3 fc = uFogCol + uFogSun * s;
    c = mix(c, fc, uHaze * (1. - smoothstep(-.02, .22, d.y)));
    if (uCap > .5) c = mix(c, uGroundCol, (1. - smoothstep(-.15, 0., d.y)));
    else c = mix(c, fc, (1. - smoothstep(-.08, .0, d.y)) * step(.001, uHaze));
  }
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function makeSky(detail) {
  const U = v => ({ value: v });
  const mat = new THREE.ShaderMaterial({
    defines: { OCT: detail ? 6 : 3 }, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth,
    uniforms: { ...G, tSky: U(null), uRot: U(0), uGain: U(1), uStars: U(0), uSpace: U(0), uCap: U(0), uHaze: U(0.6), uCloud: U(0), uTint: U(new THREE.Color(1, 1, 1)),
      uGroundCol: U(new THREE.Color(0.1, 0.1, 0.1)), uPlanet: U(new THREE.Vector3(0, -7.2, -2)) },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }',
    fragmentShader: FRAG,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), mat); m.frustumCulled = false; m.renderOrder = -10;
  return m;
}
