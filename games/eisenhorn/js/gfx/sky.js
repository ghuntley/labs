// Sky dome: photographic skies, starfields with planets, and the churning warp.
import * as THREE from './three.js';
import { COMMON } from './glsl.js';
import { G, GREY } from './materials.js';
import { SKY } from './manifest.js';
import { tex } from './assets.js';

const U = v => ({ value: v });

export function makeSky() {
  const u = {
    tSky: U(GREY), uNoise: G.uNoise, uTime: G.uTime, uFogC: G.uFogC, uFogS: G.uFogS, uSunD: G.uSunD,
    uMode: U(0), uRot: U(0), uGain: U(new THREE.Vector3(1, 1, 1)), uA: U(new THREE.Color()), uB: U(new THREE.Color()), uC: U(new THREE.Color()),
    uSunC: U(new THREE.Color()), uPlanet: U(new THREE.Vector4(0, 0.2, -1, 0)), uPlanetC: U(new THREE.Color()), uMisc: U(new THREE.Vector4(0, 0, 0, 0)), uCap: U(0), uProbe: U(new THREE.Vector2(0, 1)),
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false, depthTest: true,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: COMMON + `
      varying vec3 vD; uniform sampler2D tSky, uNoise; uniform float uMode, uRot, uTime, uCap;
      uniform vec3 uGain, uA, uB, uC, uSunC, uFogC, uFogS, uSunD, uPlanetC; uniform vec4 uPlanet, uMisc; uniform vec2 uProbe;
      float n2(vec2 p){ return texture2D(uNoise, p).r * .65 + texture2D(uNoise, p * 2.7 + .3).g * .35; }
      vec3 stars(vec3 d){
        vec3 c = vec3(0.);
        for (int i = 0; i < 2; i++) {
          vec3 p = d * (90. + float(i) * 110.); vec3 id = floor(p); vec3 h = hash33(id);
          float s = length(fract(p) - .5 - (h - .5) * .5);
          c += mix(vec3(1., .8, .6), vec3(.7, .8, 1.), h.y) * smoothstep(.12, 0., s) * step(.93, h.x) * (h.z * 3.);
        }
        return c;
      }
      void main(){
        vec3 d = normalize(vD); vec3 c;
        float az = atan(d.z, d.x) / 6.2831853 + .5;
        if (uMode < .5) {
          float v = acos(clamp(d.y, -1., 1.)) / PI;
          vec2 uv = vec2(fract(az + uRot), min(v, .5) / .5625);
          vec3 t = textureLod(tSky, uv, uCap * 2.).rgb; c = t * t * 8. * uGain;
          c = min(c, vec3(12.));
          float hz = smoothstep(.12, -.02, d.y);
          c = mix(c, uFogC + uFogS * pow(max(dot(d, uSunD), 0.), 6.), hz * uMisc.x);
        } else if (uMode < 1.5) {
          vec2 p = vec2(az * 2., d.y);
          float n = n2(d.xy * .35 + d.z * .2) ; float m = n2(d.zy * .6 + 3.);
          c = uA * smoothstep(.35, .8, n) * .5 + uB * smoothstep(.45, .85, m) * .35 + vec3(.004, .005, .01);
          if (uCap < .5) c += stars(d);
          if (uPlanet.w > 0.) {
            vec3 pd = normalize(uPlanet.xyz); float r = uPlanet.w; float cd = dot(d, pd);
            float ang = acos(clamp(cd, -1., 1.));
            vec3 tx = normalize(cross(pd, vec3(0, 1, 0))), ty = cross(tx, pd);
            vec2 q = vec2(dot(d, tx), dot(d, ty)) / sin(r);
            float l = length(q);
            if (cd > 0.) {
              if (l < 1.) {
                vec3 n3 = vec3(q, sqrt(1. - l * l)); vec3 wn = tx * n3.x + ty * n3.y - pd * n3.z;
                float band = n2(vec2(q.x * .15 + uTime * .002, q.y * (uMisc.y > .5 ? 1.2 : .3)));
                float lit = sat(dot(wn, uSunD) * 1.1 + .05);
                vec3 pc = uPlanetC * (.45 + band) * lit * 1.6;
                pc += uPlanetC * pow(1. - n3.z, 3.) * (.2 + lit) * 1.5;
                if (uMisc.z > .5) { // hive lights clustered on the night side
                  float land = smoothstep(.5, .7, n2(q * .5 + 7.));
                  vec2 g = q * 70.; vec3 h = hash33(vec3(floor(g), 3.));
                  float dot_ = smoothstep(.45, .05, length(fract(g) - .5 - (h.xy - .5) * .4)) * step(.55, h.z);
                  pc += vec3(1., .62, .3) * (dot_ * 1.2 + .12) * land * (1. - smoothstep(0., .3, lit));
                }
                c = pc;
              }
              c += uPlanetC * exp(-max(l - 1., 0.) * 14.) * step(1., l) * .5;
              if (uMisc.y > .5) { vec2 rq = vec2(q.x, q.y * 4. + q.x * .8); float rl = length(rq);
                if (rl > 1.3 && rl < 2.3 && (l > 1. || rq.y < 0.)) c = mix(c, uPlanetC * (.5 + .5 * sin(rl * 40.)), .6); }
            }
          }
        } else if (uMode < 2.5) {
          // the warp
          vec2 p = d.xz / (abs(d.y) + .35);
          float t = uTime * .03;
          vec2 w = vec2(n2(p * .12 + t), n2(p * .12 - t + 5.));
          float n = n2(p * .15 + w * .8 + t);
          float v = texture2D(uNoise, p * .2 + w).b;
          c = mix(uA, uB, smoothstep(.3, .7, n)) * (.3 + n * 1.4);
          c += uC * pow(1. - v, 10.) * .8 * (.6 + .4 * sin(uTime * 2. + n * 9.));
          c = mix(c, uFogC, smoothstep(.25, 0., abs(d.y)) * .8);
        } else {
          c = mix(uB, uA, sat(d.y * 1.5 + .2));
          c += uC * pow(sat(sin(az * 6.2831 * 7.) * .5 + .5), 8.) * smoothstep(.0, .3, d.y) * smoothstep(.8, .4, d.y);
        }
        if (uCap > .5 && uMode > .5 && uProbe.x > 0.) {
          // photographed HDRI structure shapes the light of places with a painted backdrop
          float v = acos(clamp(d.y, -1., 1.)) / PI;
          vec3 t = textureLod(tSky, vec2(fract(az + uRot), min(v, .5) / .5625), 3.).rgb; t = min(t * t * 8., 10.);
          float l = luma(t) / uProbe.y;
          c *= mix(vec3(1.), mix(vec3(l), t / uProbe.y, .3), uProbe.x);
        }
        float sd = max(dot(d, uSunD), 0.);
        if (uMode < 1.5 && uCap < .5) c += uSunC * (smoothstep(.9993, .9997, sd) * 20. + pow(sd, 300.) * 1.5 + pow(sd, 12.) * .12);
        if (uMisc.w > 0.) { // eclipse or the Eye
          vec3 ed = normalize(vec3(.25, .32, -1.)); float e = acos(clamp(dot(d, ed), -1., 1.));
          if (uMisc.w < 1.5) { c = mix(c, vec3(0.), smoothstep(.09, .085, e)); c += vec3(1., .35, .15) * exp(-abs(e - .09) * 40.) * 3. + vec3(.8, .1, .05) * exp(-e * 5.) * .6; }
          else { vec2 q = vec2(dot(d, normalize(cross(ed, vec3(0, 1, 0)))), d.y - ed.y); float a = atan(q.y, q.x);
            float sw = n2(vec2(a * .3 + e * 3. - uTime * .02, e * .8)); float eye = length(q * vec2(1., 1.8));
            c += mix(vec3(.9, .1, .5), vec3(1., .5, .2), sw) * exp(-eye * 4.) * (sw * 2.5); c *= mix(.1, 1., smoothstep(.02, .06, length(q * vec2(3., 1.)))); }
        }
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -10;
  return mesh;
}

// Rotation that puts the photographed sun at azimuth `az` (radians, atan2(z, x)).
export const skyRot = (name, az) => SKY[name].sun[0] - (az / (Math.PI * 2) + 0.5);
export const skyElev = name => (0.5 - SKY[name].sun[1]) * Math.PI;
export const loadSky = name => tex(`sky/${name}.webp`, { cap: 2048 }).then(t => { t.wrapS = THREE.RepeatWrapping; return t; });
