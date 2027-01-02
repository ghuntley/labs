// Sea, lake and river: layered swell, depth colour over the bed, foam on the shore and a sky reflected in the chop.
import * as THREE from './three.js';
import { lib } from './models.js';
import { moodU } from './out-mats.js';

const VERT = `uniform float uTime, uAmp, uGeo; varying vec3 vW; varying float vCrest;
float wv(vec2 p, vec2 d, float f, float s){ return sin(dot(p, d)*f + uTime*s); }
void main(){ vec4 w = modelMatrix*vec4(position, 1.0); float c = 0.0;
  if (uGeo > 0.0) { vec2 p = w.xz; float k = uGeo*(1.0 - smoothstep(80.0, 400.0, distance(p, cameraPosition.xz)));
    c = wv(p, vec2(0.8, 0.6), 0.21, 1.1)*0.5 + wv(p, vec2(0.96, -0.28), 0.33, 1.5)*0.3 + wv(p, vec2(0.5, 0.86), 0.57, 1.9)*0.2;
    c = c + 0.25*(c*c - 0.3); w.y += c*uAmp*0.45*k; }
  vCrest = c; vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;

const FRAG = `uniform sampler2D tN, tNz, tBed; uniform float uTime, uFogD, uAmp, uChop, uFoam, uFlow, uClarity, uNight; uniform vec3 uSky, uSunC, uSunD, uDeep, uShallow, uZen; uniform vec4 uBed, uWake;
varying vec3 vW; varying float vCrest;
vec2 nrm(vec2 uv){ return texture2D(tN, uv).xy - 0.5; }
void main(){
  vec3 V = cameraPosition - vW; float d = length(V); V /= d; vec2 p = vW.xz;
  float near = 1.0 - smoothstep(30.0, 300.0, d), mid = 1.0 - smoothstep(200.0, 1400.0, d);
  mat2 r1 = mat2(0.8, 0.6, -0.6, 0.8), r2 = mat2(0.28, -0.96, 0.96, 0.28), r3 = mat2(-0.6, 0.8, -0.8, -0.6);
  vec2 fl = vec2(0.0, -uFlow*uTime);
  vec3 big = texture2D(tNz, p*0.0021 + uTime*0.002).rgb;
  // gusts ruffle some reaches and leave others calm
  float gust = 0.55 + 0.9*smoothstep(0.3, 0.7, big.r);
  vec2 g = nrm(r3*p*0.006 + uTime*vec2(0.004, 0.002))*r3*0.8;
  g += nrm(p*0.023 + fl*0.02 + uTime*vec2(0.011, 0.006))*0.6*(0.4 + 0.6*mid);
  g += nrm(r1*p*0.061 + fl*0.05 - uTime*vec2(0.013, 0.019))*r1*0.55*(0.25 + 0.75*mid);
  g += nrm(r2*p*0.17 + fl*0.12 + uTime*vec2(-0.02, 0.027))*r2*0.6*near;
  g += nrm(p*0.43 + uTime*vec2(0.04, -0.03))*0.35*near*near;
  // long swell running in one direction
  float sw = sin(dot(p, vec2(0.8, 0.6))*0.21 + uTime*1.1 + big.g*6.0), sw2 = sin(dot(p, vec2(0.96, -0.28))*0.33 + uTime*1.5 + big.b*5.0);
  g += (vec2(0.8, 0.6)*sw*0.10 + vec2(0.96, -0.28)*sw2*0.07)*mid;
  g *= uChop*gust*(0.45 + 0.55*mid)*(0.65 + 0.35*near);
  vec3 n = normalize(vec3(g.x, 1.0, g.y));

  float depth = 60.0;
  if (uBed.w > 0.0) { vec2 bu = (p - uBed.xy)*uBed.z + 0.5; vec2 ed = abs(bu - 0.5); float e = texture2D(tBed, bu).r; depth = mix(e*e*uBed.w - 1.0, 60.0, smoothstep(0.44, 0.5, max(ed.x, ed.y))); }
  float lightK = 0.25 + dot(uSky, vec3(0.33))*1.6 + dot(uSunC, vec3(0.33))*0.25;
  float tr = exp(-max(depth, 0.0)/uClarity);
  vec3 body = mix(uDeep, uShallow, tr*tr*(3.0 - 2.0*tr)*0.9 + tr*0.1)*lightK;
  body *= 0.85 + 0.3*big.g;
  // light gathered into a net over the shallows
  if (tr > 0.05) { float c1 = texture2D(tNz, p*0.21 + g*0.08 + uTime*0.02).r, c2 = texture2D(tNz, r1*p*0.17 - uTime*0.017).g; body += uSunC*uShallow*pow(1.0 - abs(c1 - c2), 14.0)*tr*near*1.6; }
  // light through the backs of waves
  float sss = pow(max(dot(normalize(vec3(-V.x, 0.0, -V.z)), normalize(vec3(uSunD.x, 0.0, uSunD.z) + 1e-4)), 0.0), 3.0);
  float crest = clamp(vCrest*0.8 + sw*0.3 + length(g)*1.5, 0.0, 1.5);
  body += uShallow*uSunC*(0.06 + 0.4*sss)*crest*0.4;

  float ndv = max(dot(n, V), 0.0);
  float fr = 0.02 + 0.98*pow(1.0 - ndv, 5.0); fr = mix(fr, 0.02 + 0.98*pow(1.0 - max(V.y, 0.0), 5.0), 0.5*(1.0 - near)); fr = min(fr, mix(0.5, 0.8, near));
  vec3 R = reflect(-V, n); R.y = abs(R.y);
  vec3 sky = mix(uSky*1.05, uZen, pow(clamp(R.y*1.6, 0.0, 1.0), 0.6));
  // broken reflections of cloud
  vec2 cp = R.xz/(R.y + 0.12); float cl = texture2D(tNz, cp*0.05 + uTime*0.001).r;
  sky *= 0.9 + 0.2*smoothstep(0.4, 0.7, cl);
  vec3 col = mix(body, sky, fr);
  float sd = max(dot(R, uSunD), 0.0);
  col += uSunC*(pow(sd, 1200.0)*mix(2.0, 8.0, near) + pow(sd, 160.0)*mix(0.15, 0.5, near) + pow(sd, 16.0)*0.04);

  // foam: lace along the shore, lines of surf rolling in, caps offshore
  float fn = texture2D(tNz, p*0.09 + uTime*0.01).g, fn2 = texture2D(tNz, p*0.31 - uTime*0.02).b;
  float lace = fn*0.6 + fn2*0.4;
  float shore = 1.0 - smoothstep(0.0, 0.5 + fn*0.6, depth);
  float roll = sin(depth*5.0 - uTime*1.3 + fn*5.0 + big.g*8.0)*0.5 + 0.5;
  float surf = smoothstep(0.72, 0.95, roll)*(1.0 - smoothstep(0.3, 2.6, depth))*smoothstep(0.35, 0.6, lace);
  float capN = texture2D(tNz, r1*p*vec2(0.05, 0.11) + uTime*0.008).r; float caps = smoothstep(0.66, 0.8, capN*0.55 + lace*0.5 + (sw*0.5 + sw2*0.5)*0.06 + vCrest*0.2 + (gust - 1.0)*0.2)*uFoam*mid*smoothstep(2.0, 6.0, depth)*(1.0 - 0.6*smoothstep(80.0, 400.0, d));
  float foam = clamp(max(shore*smoothstep(0.25, 0.55, lace + shore*0.3), surf*0.8)*min(1.0, 0.15 + uFoam*1.5) + caps*0.6, 0.0, 1.0);
  if (uWake.w > 0.0) { // wash along a hull under way, and the wake trailing astern
    vec2 q = vec2(abs(p.x - uWake.x), p.y - uWake.y); float hl = uWake.w, hw = uWake.z;
    float beam = hw*mix(0.15, 1.0, smoothstep(-hl*1.15, -hl*0.5, q.y));
    float off = q.x - beam;
    float wash = (1.0 - smoothstep(0.0, 2.5 + fn*2.5, off))*step(-hl*1.15, q.y)*step(q.y, hl);
    float back = max(q.y - hl*0.6, 0.0), arm = abs(q.x - hw - back*0.32);
    float wake = (1.0 - smoothstep(0.0, 2.0 + back*0.06, arm))*exp(-back/160.0)*step(0.01, back) + (1.0 - smoothstep(hw*0.3, hw*1.1 + back*0.05, q.x))*exp(-back/70.0)*step(hl, q.y);
    float streak = texture2D(tNz, vec2(p.x*0.12, p.y*0.03 - uTime*0.15)).g;
    foam = max(foam, clamp((wash + wake)*smoothstep(0.25, 0.65, streak*0.6 + lace*0.5 + wash*0.2), 0.0, 0.9));
  }
  col = mix(col, vec3(0.85, 0.9, 0.92)*(lightK*0.75), foam*0.85);

  float alpha = uBed.w > 0.0 ? clamp(max(smoothstep(0.0, 0.35, depth)*(1.0 - tr*0.55), max(fr, foam))*smoothstep(-0.05, 0.12, depth), 0.0, 1.0) : 1.0;
  col = mix(col, uSky, 1.0 - exp(-pow(d*uFogD, 2.0)));
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * A sheet of water at height y. `bed(x, z)` gives the ground height beneath, over a square `span` wide around (cx, cz).
 */
export function sea(O, y, { deep = [0.01, 0.05, 0.075], shallow = [0.08, 0.26, 0.24], size = 4400, amp = 1, chop = 1, foam = 0.5, flow = 0, clarity = 3, bed, span = 400, cx = 0, cz = 0, geo = true, x = 0, z = 0, wake = [0, 0, 0, 0] } = {}) {
  const U = moodU(O), { W } = O; let tBed = null; const range = 40;
  if (bed) {
    const N = O.hi ? 256 : 128, d = new Uint8Array(N * N * 4);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const v = Math.max(0, Math.min(1, (y - bed(cx + ((i + 0.5) / N - 0.5) * span, cz + ((j + 0.5) / N - 0.5) * span) + 1) / range)); d[(j * N + i) * 4] = Math.sqrt(v) * 255; d[(j * N + i) * 4 + 3] = 255; }
    tBed = new THREE.DataTexture(d, N, N); tBed.magFilter = tBed.minFilter = THREE.LinearFilter; tBed.needsUpdate = true;
  }
  const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: !!bed, depthWrite: !bed,
    uniforms: { tN: { value: lib.waterN }, tNz: { value: lib.noise }, tBed: { value: tBed || lib.noise }, uTime: lib.time, uSky: { value: new THREE.Color(0.5, 0.6, 0.7) }, uSunC: { value: new THREE.Color(1, 1, 1) }, uSunD: { value: new THREE.Vector3(0, 1, 0) }, uFogD: { value: 0.002 },
      uDeep: { value: new THREE.Color(...deep) }, uShallow: { value: new THREE.Color(...shallow) }, uZen: { value: new THREE.Color(0.2, 0.3, 0.5) }, uAmp: { value: amp }, uChop: { value: chop }, uFoam: { value: foam }, uFlow: { value: flow }, uClarity: { value: clarity }, uNight: U.uNight,
      uWake: { value: new THREE.Vector4(...wake) }, uGeo: { value: geo && O.hi ? 1 : 0 }, uBed: { value: new THREE.Vector4(cx, cz, 1 / span, bed ? range : 0) } } });
  O.moods.push(g => { const u = m.uniforms; u.uZen.value.copy(g.skyU.uZen.value).lerp(g.scene.fog.color, 0.25); const st = W.M?.storm || 0; u.uChop.value = chop * (1 + st * 0.6); u.uFoam.value = Math.min(1.5, foam * (1 + st * 1.5)); });
  const seg = geo && O.hi ? 160 : 1, G = new THREE.PlaneGeometry(2, 2, seg, seg).rotateX(-Math.PI / 2), P = G.attributes.position;
  for (let i = 0; i < P.count; i++) { const f = v => Math.sign(v) * (Math.abs(v) * 0.08 + Math.abs(v) ** 3 * 0.92) * size / 2; P.setXYZ(i, seg > 1 ? f(P.getX(i)) : (P.getX(i) * size) / 2, 0, seg > 1 ? f(P.getZ(i)) : (P.getZ(i) * size) / 2); }
  G.computeBoundingSphere();
  const o = new THREE.Mesh(G, m); o.position.set(x, y, z); if (bed) { o.renderOrder = 1; m.addEventListener('dispose', () => tBed.dispose()); }
  W.add(o); (W.water ||= []).push(m); return o;
}
