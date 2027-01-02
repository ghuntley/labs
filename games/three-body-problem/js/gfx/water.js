// Water with rolling swell, colour that deepens away from the shore, foam at the margins and on crests,
// and reflections of the sky and of whatever stands on the bank.
import * as THREE from './three.js';
import { TEX, U, FOG_GLSL } from './mats.js';
import { NOREFL } from './renderer.js';
import { COMMON } from './glsl.js';
import { HDRI_GLSL } from './hdri.js';

// Same swell on CPU so hulls ride it.
const W = [[0.8, 0.6, 0.09, 0.55, 1.1], [-0.5, 0.86, 0.14, 0.35, 1.4], [0.96, -0.28, 0.23, 0.2, 1.9], [0.2, 0.98, 0.37, 0.1, 2.4]];
export function swell(x, z, t, amp = 1) { let h = 0; for (const [dx, dz, f, a, s] of W) h += Math.sin((x * dx + z * dz) * f + t * s) * a; return h * amp; }
const G = W.map(([dx, dz, f, a, s]) => `h += sin(dot(p, vec2(${dx.toFixed(3)}, ${dz.toFixed(3)})) * ${f.toFixed(3)} + uTime * ${s.toFixed(3)}) * ${a.toFixed(3)};`).join('\n');

// Depth below the surface and distance to the nearest shore, over a rectangle.
function chart({ box, depth, shore, max = 16, reach = 30 }, n) {
  const [x0, z0, x1, z1] = box, w = x1 - x0, d = z1 - z0, nx = w >= d ? n : Math.max(8, Math.round(n * w / d)), nz = d >= w ? n : Math.max(8, Math.round(n * d / w));
  const px = new Uint8Array(nx * nz * 4);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + (i + 0.5) / nx * w, z = z0 + (j + 0.5) / nz * d, o = (j * nx + i) * 4, h = depth(x, z);
    px[o] = Math.min(1, Math.sqrt(Math.max(0, h) / max)) * 255;
    px[o + 1] = Math.min(1, Math.sqrt(Math.max(0, shore ? shore(x, z) : h * 4) / reach)) * 255;
    px[o + 3] = 255;
  }
  const t = new THREE.DataTexture(px, nx, nz); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return { t, r: new THREE.Vector4(x0, z0, 1 / w, 1 / d), k: new THREE.Vector4(max, reach, 1, 0) };
}

/* o: amp swell height; deep, shallow body colours; bed colour seen through the shallows; murk how fast light is lost per metre;
 * chop ripple strength; scale ripple size; flow [x,z] drift; foam shoreline foam; refl reflection gain; gloss sun glitter;
 * map { box, depth(x,z), shore(x,z), max, reach }; scum floating weed near the banks. */
export function makeWater(R, o = {}) {
  const { amp = 1, deep = 0x06202a, shallow = 0x0e4a50, y = 0, bed = 0x6a6048, murk = 0.6, chop = 1, scale = 1, flow = [0.3, 0.1], foam = 1, foamW = 1.5, refl = 1, gloss = 1, scum = 0, scumC = 0x3a4a20, caps = amp > 0.3 ? 1 : 0, distort = 1 } = o;
  const hi = !!R.q.detail;
  // radial grid, dense near the camera
  const flat = amp < 0.2, rings = flat ? 24 : hi ? 110 : 56, seg = flat ? 48 : hi ? 144 : 80, pos = [], idx = [];
  for (let i = 0; i <= rings; i++) { const r = i === 0 ? 0 : 2 * 1.085 ** (i * 90 / rings) - 2 + i * 0.3 * 90 / rings; for (let j = 0; j < seg; j++) { const a = j / seg * Math.PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); } }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg; idx.push(a, b, a + seg, b, b + seg, a + seg); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const M = R.mood, sky = R.sky.material.uniforms;
  const C = o.map ? chart(o.map, hi ? 512 : 256) : { t: U.tNoise.value, r: new THREE.Vector4(0, 0, 1, 1), k: new THREE.Vector4(16, 30, 0, 0) };
  const env = sky.tEnv && sky.uEnv && sky.uBand && sky.uEnvG && sky.uEnvGain && sky.uEnvMean;
  const sunC = new THREE.Color(M.sun).multiplyScalar(M.sunK), ambC = new THREE.Color(M.top).lerp(new THREE.Color(M.hor), 0.5).multiplyScalar(0.5 + (M.amb || 0.4));
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, defines: { ...(hi ? { HI: 1 } : {}), ...(env ? { ENV: 1 } : {}) },
    uniforms: { uTime: U.uTime, tW: { value: TEX.waves }, tN: U.tNoise, tC: U.tCloud, tRefl: U.tRefl, uReflM: U.uReflM, uFieldP: U.uFieldP, tField: U.tField, uField: U.uField, uSunDir: U.uSunDir, uFogSun: U.uFogSun,
      uAmp: { value: amp }, uDeep: { value: new THREE.Color(deep) }, uShal: { value: new THREE.Color(shallow) }, uBed: { value: new THREE.Color(bed) }, uScumC: { value: new THREE.Color(scumC) },
      uTop: { value: sky.uTop.value }, uHor: { value: sky.uHor.value }, uGlow: { value: sky.uGlow.value },
      uSun: { value: sunC.clone().multiplyScalar(M.disc ?? 1) }, uSunL: { value: sunC }, uAmb: { value: ambC }, uFogC: { value: R.scene.fog.color }, uFog: { value: new THREE.Vector2(R.scene.fog.near, R.scene.fog.far) },
      tMap: { value: C.t }, uMapR: { value: C.r }, uMapK: { value: C.k },
      uA: { value: new THREE.Vector4(murk, chop, 1 / scale, distort) }, uB: { value: new THREE.Vector4(foam, foamW, refl, gloss) }, uF: { value: new THREE.Vector4(flow[0], flow[1], scum, caps) },
      uLit: { value: o.lit ?? 0.25 + M.sunK * 0.3 },
      ...(env ? { tEnv: sky.tEnv, uEnv: sky.uEnv, uBand: sky.uBand, uEnvG: sky.uEnvG, uEnvGain: sky.uEnvGain, uEnvMean: sky.uEnvMean } : {}) },
    vertexShader: `uniform float uTime, uAmp; uniform sampler2D tMap; uniform vec4 uMapR, uMapK; varying vec3 vW; varying float vH;
      float sw(vec2 p){ float h = 0.; ${G} return h; }
      void main(){ vec4 w = modelMatrix * vec4(position, 1.); float d = length(w.xz - cameraPosition.xz);
        float calm = 1.; if (uMapK.z > 0.) { float s = texture2D(tMap, (w.xz - uMapR.xy) * uMapR.zw).r; calm = smoothstep(0., 3., s * s * uMapK.x); }
        vH = sw(w.xz) * uAmp * calm * (1. - smoothstep(150., 500., d)); w.y += vH; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: COMMON + FOG_GLSL + (env ? HDRI_GLSL : '') + `
      uniform float uTime, uAmp, uLit; uniform sampler2D tW, tN, tC, tRefl, tField, tMap; uniform mat4 uReflM; uniform vec4 uFieldP, uField, uMapR, uMapK, uA, uB, uF;
      uniform vec3 uSunDir, uDeep, uShal, uBed, uScumC, uTop, uHor, uGlow, uSun, uSunL, uAmb, uFogC, uFogSun; uniform vec2 uFog; varying vec3 vW; varying float vH;
      float sw(vec2 p){ float h = 0.; ${G} return h; }
      vec3 skyAt(vec3 d){
        vec3 c = mix(uHor, uTop, pow(d.y, .45)) + uGlow * exp(-d.y * 7.) * .7;
        #ifdef ENV
        if (uEnv.z > 0.) { vec3 e = min(envAt(d, 3.), vec3(8.)) * uEnvGain; c = mix(c, e * uEnvG.w, uEnv.z * (1. - uEnvG.y * .6)); }
        #endif
        return c;
      }
      void main(){
        vec3 V = cameraPosition - vW; float d = length(V); V /= d; vec2 p = vW.xz;
        float depth = 40., shore = 100.;
        if (uMapK.z > 0.) { vec2 q = texture2D(tMap, (p - uMapR.xy) * uMapR.zw).rg; depth = q.r * q.r * uMapK.x; shore = q.g * q.g * uMapK.y; }
        // wind lays rougher and calmer patches across the surface
        float gust = texture2D(tC, p * .004 + uTime * .002).g, slick = smoothstep(.3, .7, gust);
        vec2 fl = uF.xy * uTime, q = p * uA.z;
        mat2 r1 = mat2(.8, .6, -.6, .8), r2 = mat2(.28, -.96, .96, .28);
        vec3 a = texture2D(tW, (q - fl) * .045 + uTime * vec2(.006, .01)).rgb;
        vec3 b = texture2D(tW, r1 * (q - fl * .7) * .13 + uTime * vec2(-.017, .012)).rgb;
        vec3 c = texture2D(tW, r2 * q * .011 + uTime * .004).rgb;
        float nearK = 1. - smoothstep(20., 400., d);
        vec2 s = (a.xy - .5) + ((b.xy - .5) * r1) * .8 * (.3 + .7 * nearK) + ((c.xy - .5) * r2) * .7;
        #ifdef HI
        vec3 e = texture2D(tW, r2 * (q - fl * 1.3) * .37 + uTime * vec2(.03, -.02)).rgb;
        s += ((e.xy - .5) * r2) * .6 * (1. - smoothstep(5., 60., d));
        #endif
        s *= (.32 + uAmp * .45) * uA.y * mix(.55, 1.25, slick) * mix(.4, 1., nearK) * mix(.5, 1., smoothstep(0., 6., shore));
        vec2 gn = vec2(0.);
        if (uAmp > .15) { float k = uAmp * (1. - smoothstep(150., 500., d)) * .5; gn = vec2(sw(p - vec2(.5, 0.)) - sw(p + vec2(.5, 0.)), sw(p - vec2(0., .5)) - sw(p + vec2(0., .5))) * k; }
        vec3 N = normalize(vec3(s.x + gn.x, 1., s.y + gn.y));
        float nv = max(dot(N, V), 0.);
        float fr = (.02 + .98 * pow(1. - nv, 5.)) * uB.z;
        fr = min(fr, mix(.95, .7, smoothstep(100., 1500., d)));
        vec3 Rf = reflect(-V, N); Rf.y = abs(Rf.y) + .01; Rf = normalize(Rf);
        vec3 rc3;
        if (uFieldP.w > 0.) {
          vec4 rc = uReflM * vec4(vW, 1.); vec2 uv = rc.xy / rc.w;
          vec2 off = vec2(s.x, s.y * 1.6) * .09 * uA.w * mix(1., .5, smoothstep(20., 300., d));
          rc3 = min(texture2D(tRefl, clamp(uv + off, .002, .998)).rgb, vec3(24.));
          #ifdef HI
          rc3 = rc3 * .5 + .25 * (min(texture2D(tRefl, clamp(uv + off * 1.5 + vec2(0., .006), .002, .998)).rgb, vec3(24.)) + min(texture2D(tRefl, clamp(uv + off * .6 - vec2(0., .006), .002, .998)).rgb, vec3(24.)));
          #endif
        } else rc3 = skyAt(Rf);
        // light in the water: the bed shows through the shallows, then the body colour takes over
        float path = depth / max(V.y, .25);
        float murkN = .8 + .4 * texture2D(tC, p * .01 + fl * .002).r;
        float T = exp(-path * uA.x * murkN);
        vec3 lightIn = uAmb * .9 + uSunL * (.12 + .3 * max(uSunDir.y, 0.));
        vec3 body = mix(uDeep, uShal, exp(-depth * uA.x * .35)) * lightIn * 1.6;
        body *= .85 + .3 * (c.z - .5 + .5) * (.6 + .4 * nv);
        // sun through the backs of waves
        float back = pow(sat(dot(V, -normalize(vec3(uSunDir.x, .2, uSunDir.z)))), 3.);
        body += uShal * uSunL * back * (.15 + sat(vH / max(uAmp, .05)) * .6 * step(.15, uAmp)) * .5;
        vec2 bp = p - V.xz / max(V.y, .3) * min(depth, 4.) * .5 + s * 1.5;
        vec3 bedC = uBed * (.6 + .8 * texture2D(tN, bp * .15).r) * lightIn;
        #ifdef HI
        float ca = texture2D(tN, bp * .4 + uTime * .03).b * texture2D(tN, bp * .33 - uTime * .025).b; bedC *= 1. + smoothstep(.1, .4, ca) * .8 * T;
        #endif
        body = mix(body, bedC * mix(vec3(1.), uShal * 4., .5), T);
        vec3 fl3 = texture2D(tField, (p - uField.xy) * uField.zw).rgb; body += fl3 * fl3 * uFieldP.x * .08;
        vec3 col = mix(body, rc3, fr);
        // glitter: a tight core and a broad road of light
        float sp = max(dot(Rf, uSunDir), 0.), rough = mix(900., 160., smoothstep(30., 800., d));
        col += uSun * (pow(sp, rough) * rough * .03 + pow(sp, 60.) * .12) * uB.w;
        // foam
        float fn = texture2D(tN, (p - fl) * .35).r * .6 + texture2D(tN, (p + fl * .5) * 1.3).g * .4, lace = texture2D(tN, p * .8 + s).b;
        float lap = .5 + .5 * sin(shore * 2.2 / uB.y - uTime * 1.3 + fn * 5.);
        float edge = 1. - smoothstep(0., uB.y, shore + (fn - .5) * uB.y);
        float brk = smoothstep(.35, .65, texture2D(tC, p * .05 + uTime * .003).g);
        float fm = sat(edge * 1.2 - .2) * smoothstep(.45, .75, fn + edge * .25) * (.25 + .75 * brk) + (1. - smoothstep(0., uB.y * 3., shore)) * smoothstep(.75, 1., lap) * smoothstep(.45, .7, fn) * .6 * brk;
        fm *= uB.x;
        if (uF.w > 0.) { float crest = vH / max(uAmp, .01); fm += smoothstep(.7, 1.2, crest + (a.z - .5) * 1.4 + (fn - .5)) * uF.w * .7 * smoothstep(.2, .6, lace + .2); }
        vec3 foamC = vec3(.85, .87, .88) * (uAmb * 1.2 + uSunL * (.25 + .5 * max(dot(N, uSunDir), 0.)));
        if (uF.z > 0.) { // weed and scum gathered along the banks
          float w = texture2D(tC, p * .03 + fl * .001).r * .7 + fn * .4;
          float sc = smoothstep(.62, .72, w + (1. - smoothstep(0., 8., shore)) * .25) * uF.z;
          col = mix(col, uScumC * lightIn * (.6 + .8 * lace), sc);
        }
        col = mix(col, foamC, sat(fm) * .85);
        float fa = min(.985, fogAmt(vW - cameraPosition, uFog.x, uFog.y));
        col = mix(col, uFogC, fa) + uFogSun * pow(max(dot(-V, uSunDir), 0.), 6.) * fa;
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  if (o.map) m.addEventListener('dispose', () => C.t.dispose());
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.layers.set(NOREFL); mesh.position.y = y; mesh.renderOrder = 1;
  mesh.userData.follow = cam => mesh.position.set(Math.round(cam.position.x), y, Math.round(cam.position.z));
  return mesh;
}
