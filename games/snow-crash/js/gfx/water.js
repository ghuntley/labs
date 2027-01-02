// Open water with rolling swell, sky and planar reflections, shaded with a
// GGX microfacet lobe and Fresnel for a refractive index of 1.33.
import * as THREE from './three.js';
import { TEX, U, FOG_GLSL } from './mats.js';
import { NOREFL } from './renderer.js';
import { BRDF } from './glsl.js';

// Same swell on CPU so hulls ride it.
const W = [[0.8, 0.6, 0.09, 0.55, 1.1], [-0.5, 0.86, 0.14, 0.35, 1.4], [0.96, -0.28, 0.23, 0.2, 1.9], [0.2, 0.98, 0.37, 0.1, 2.4]];
export function swell(x, z, t, amp = 1) { let h = 0; for (const [dx, dz, f, a, s] of W) h += Math.sin((x * dx + z * dz) * f + t * s) * a; return h * amp; }
const G = W.map(([dx, dz, f, a, s]) => `h += sin(dot(p, vec2(${dx.toFixed(3)}, ${dz.toFixed(3)})) * ${f.toFixed(3)} + uTime * ${s.toFixed(3)}) * ${a.toFixed(3)};`).join('\n');

export function makeWater(R, { amp = 1, deep = 0x06202a, shallow = 0x0e4a50, y = 0 } = {}) {
  // radial grid, dense near the camera
  const rings = R.q.detail ? 90 : 48, seg = R.q.detail ? 128 : 72, pos = [], idx = [];
  for (let i = 0; i <= rings; i++) { const r = i === 0 ? 0 : 2 * 1.085 ** (i * 90 / rings) - 2 + i * 0.3; for (let j = 0; j < seg; j++) { const a = j / seg * Math.PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); } }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg; idx.push(a, b, a + seg, b, b + seg, a + seg); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const M = R.mood, sky = R.sky.material.uniforms;
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uTime: U.uTime, tW: { value: TEX.waves }, tN: U.tNoise, tRefl: U.tRefl, uReflM: U.uReflM, uFieldP: U.uFieldP, tField: U.tField, uField: U.uField, uSunDir: U.uSunDir,
      uAmp: { value: amp }, uDeep: { value: new THREE.Color(deep) }, uShal: { value: new THREE.Color(shallow) }, uTop: { value: sky.uTop.value }, uHor: { value: sky.uHor.value }, uGlow: { value: sky.uGlow.value },
      uSun: { value: new THREE.Color(M.sun).multiplyScalar(M.sunK * (M.disc ?? 1)) }, uFogC: { value: R.scene.fog.color }, uFog: { value: new THREE.Vector2(R.scene.fog.near, R.scene.fog.far) },
      uLit: { value: 0.25 + M.sunK * 0.3 } },
    vertexShader: `uniform float uTime, uAmp; varying vec3 vW; varying float vH;
      float sw(vec2 p){ float h = 0.; ${G} return h; }
      void main(){ vec4 w = modelMatrix * vec4(position, 1.); float d = length(w.xz - cameraPosition.xz);
        vH = sw(w.xz) * uAmp * (1. - smoothstep(150., 500., d)); w.y += vH; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: FOG_GLSL + BRDF + `uniform float uTime, uAmp, uLit; uniform sampler2D tW, tN, tRefl, tField; uniform mat4 uReflM; uniform vec4 uFieldP, uField;
      uniform vec3 uSunDir, uDeep, uShal, uTop, uHor, uGlow, uSun, uFogC; uniform vec2 uFog; varying vec3 vW; varying float vH;
      void main(){
        vec3 V = cameraPosition - vW; float d = length(V); V /= d; vec2 p = vW.xz;
        vec3 a = texture2D(tW, p * .045 + uTime * vec2(.012, .02)).rgb, b = texture2D(tW, p * .11 - uTime * vec2(.03, .017)).rgb, c = texture2D(tW, p * .013 + uTime * .006).rgb;
        vec2 s = ((a.xy - .5) + (b.xy - .5) * .7 + (c.xy - .5) * .8) * (.55 + uAmp * .5) * mix(1., .35, smoothstep(30., 600., d));
        vec3 gn = normalize(cross(dFdx(vW), dFdy(vW))); if (gn.y < 0.) gn = -gn;
        vec3 N = normalize(vec3(s.x, 1., s.y) + vec3(gn.x, 0., gn.z) * .8);
        float fr = .02 + .98 * pow(1. - max(dot(N, V), 0.), 5.);
        vec3 Rf = reflect(-V, N); Rf.y = abs(Rf.y);
        vec3 sky = mix(uHor, uTop, pow(Rf.y, .45)) + uGlow * exp(-Rf.y * 7.) * .7;
        if (uFieldP.w > 0.) { vec4 rc = uReflM * vec4(vW, 1.); vec2 uv = rc.xy / rc.w + s * .06; sky = mix(sky, min(texture2D(tRefl, clamp(uv, .001, .999)).rgb, vec3(30.)), .85); }
        vec3 body = mix(uDeep, uShal, clamp(vH * .6 + .3 + (c.z - .5), 0., 1.)) * uLit;
        // sunlight scattered through the crests
        float crest = clamp(vH / max(uAmp, .01) * .8 + .2 + (a.x - .5), 0., 1.5);
        body += uShal * uSun * crest * (.15 + 1.6 * pow(max(dot(-V, normalize(vec3(uSunDir.x, uSunDir.y * .3, uSunDir.z))), 0.), 3.)) * .5;
        vec3 fl = texture2D(tField, (p - uField.xy) * uField.zw).rgb; body += fl * fl * uFieldP.x * .08;
        vec3 col = mix(body, sky, fr);
        float foam = smoothstep(.75, 1.15, vH / max(uAmp, .01) + (a.z - .5) * 1.2) * step(.3, uAmp);
        // ripples too small to resolve widen the lobe with distance
        float rough = mix(mix(.16, .3, smoothstep(20., 500., d)), .7, foam * .5);
        col += uSun * min(ggx(N, V, uSunDir, rough, vec3(.02)) * 6., vec3(14.));
        col = mix(col, vec3(.8, .85, .9) * uLit, foam * .5);
        col = mix(col, uFogC, min(.985, fogAmt(vW - cameraPosition, uFog.x, uFog.y)));
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.layers.set(NOREFL); mesh.position.y = y; mesh.renderOrder = 1;
  mesh.userData.follow = cam => mesh.position.set(Math.round(cam.position.x), y, Math.round(cam.position.z));
  return mesh;
}
