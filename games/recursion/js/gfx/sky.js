// Sky domes: weather, polar aurora and the inside of a memory.
import * as THREE from './three.js';
import { U, NOISE } from './materials.js';

const VS = `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.0); }`;
const HEAD = `varying vec3 vD; uniform vec3 cTop, cHor, cBot, cSun, sunD; uniform vec4 K; ${NOISE}
float fbm(vec2 p){ return texture2D(uNoise,p).b*0.55+texture2D(uNoise,mat2(0.8,0.6,-0.6,0.8)*p*1.7+0.3).b*0.3+texture2D(uNoise,mat2(0.28,0.96,-0.96,0.28)*p*1.3).r*0.15; }
float h31(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
vec3 stars(vec3 d, float k){ vec3 c = vec3(0.0);
  for (int i=0;i<2;i++){ vec3 q = d*(150.0+float(i)*130.0); vec3 g = floor(q); float r = h31(g);
    c += step(0.994,r)*(1.0-smoothstep(0.0,0.5,length(fract(q)-0.5)))*(0.5+2.5*fract(r*977.0))*mix(vec3(1.0,0.85,0.7),vec3(0.7,0.82,1.0),fract(r*331.0)); }
  return c*k; }
`;
const SKIES = {
  // K: cloud cover, cloud scale, glow on the horizon, stars
  atmos: `void main(){ vec3 d = normalize(vD); float h = d.y;
    vec3 c = mix(cHor, cTop, pow(clamp(h,0.0,1.0),0.5)); c = mix(c, cBot, (1.0-smoothstep(-0.12,0.0,h)));
    float s = max(dot(d,sunD),0.0); c += cSun*(pow(s,6.0)*0.18+pow(s,48.0)*0.4+smoothstep(0.9992,0.9996,s)*16.0);
    if (K.z>0.0) c += cSun*K.z*exp(-abs(h)*7.0)*(0.4+0.6*s);
    if (h>0.0){ if (K.w>0.0) c += stars(d,K.w)*smoothstep(0.0,0.3,h);
      vec2 p = d.xz/(h+0.12)*K.y*0.6 + uTime*0.0015; float n = fbm(p); float cl = smoothstep(1.0-K.x-0.25, 1.0-K.x+0.3, n);
      float n2 = fbm(p+sunD.xz*0.04); vec3 cc = mix(cHor*1.12, mix(cHor,cTop,0.6)*0.8, clamp((n2-n)*4.0+0.3,0.0,1.0)) + cSun*pow(s,5.0)*0.5*(1.0-cl*0.6);
      c = mix(c, cc, cl*smoothstep(0.0,0.18,h)); }
    gl_FragColor = vec4(max(c,0.0),1.0); }`,
  // Polar night with the Milky Way and curtains of aurora. K.x: aurora strength
  aurora: `void main(){ vec3 d = normalize(vD); float h = d.y;
    vec3 c = mix(cHor, cTop, pow(clamp(h,0.0,1.0),0.5)); c = mix(c, cBot, (1.0-smoothstep(-0.12,0.0,h)));
    if (h>0.0){ float band = exp(-pow(abs(dot(d,normalize(vec3(0.6,0.5,0.6))))*3.5,2.0));
      c += (stars(d,1.0)+vec3(0.05,0.05,0.08)*band*fbm(d.xz*0.9+d.y)*1.6)*smoothstep(0.0,0.2,h);
      vec3 a = vec3(0.0);
      for (int i=0;i<14;i++){ float f = float(i)/14.0; vec2 p = d.xz/(h+0.06)*(0.5+f*0.35);
        float w = sin(p.x*0.9+p.y*0.4+fbm(p*0.05+uTime*0.004)*6.0+uTime*0.05)*0.5+0.5;
        float cur = pow(w,6.0)*(0.5+fbm(vec2(p.x*0.4,uTime*0.01)));
        a += mix(vec3(0.1,1.0,0.45), vec3(0.6,0.2,0.9), f*f)*cur*(1.0-f)*0.16; }
      c += a*K.x*smoothstep(0.02,0.2,h); }
    gl_FragColor = vec4(max(c,0.0),1.0); }`,
  // Inside a memory: drifting filaments and sparks.
  mind: `void main(){ vec3 d = normalize(vD); float h = abs(d.y);
    vec3 c = mix(cHor, cTop, pow(h,0.6));
    vec2 p = d.xz/(1.0+h)*0.5 + d.y*0.2;
    float w = fbm(p*0.6+uTime*0.003); float f = texture2D(uNoise,p*0.8+w*0.5-uTime*0.004).b;
    float fil = pow(1.0-abs(f*2.0-1.0), 16.0)*0.6+pow(1.0-abs(texture2D(uNoise,p*1.9-w*0.6).b*2.0-1.0),20.0)*0.3;
    c += cBot*fil*K.x + cBot*smoothstep(0.4,0.9,w)*0.3;
    vec3 q = d*90.0; vec3 id = floor(q); float r = h31(id);
    c += cSun*step(0.985,r)*(1.0-smoothstep(0.0,0.4,length(fract(q)-0.5)))*(0.5+0.5*sin(uTime*1.5+r*300.0))*2.5;
    gl_FragColor = vec4(max(c,0.0),1.0); }`,
};

export function makeSky(kind, o = {}) {
  const C = (c, k = 1) => ({ value: new THREE.Color(c).multiplyScalar(k) });
  const m = new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: HEAD + SKIES[kind], side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { cTop: C(o.top || '#203040', o.k ?? 1), cHor: C(o.hor || '#8090a0', o.k ?? 1), cBot: C(o.bot || '#202020', o.k ?? 1), cSun: C(o.sun || '#000000', o.sunK ?? 1),
      sunD: { value: new THREE.Vector3(...(o.dir || [0.3, 0.3, -1])).normalize() }, K: { value: new THREE.Vector4(...(o.p || [0.5, 0.3, 0, 0])) },
      uTime: U.uTime, uNoise: U.uNoise },
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), m);
  mesh.frustumCulled = false; mesh.renderOrder = -100; mesh.userData.sky = true;
  return mesh;
}
