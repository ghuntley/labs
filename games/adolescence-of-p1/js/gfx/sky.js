// Sky domes: open air and the dark inside a machine.
import * as THREE from './three.js';
import { U, NOISE } from './materials.js';

const VS = `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.0); }`;
const HEAD = `varying vec3 vD; uniform vec3 cTop, cHor, cBot, cSun, sunD; uniform vec4 K; uniform float soft; ${NOISE}
float fbm(vec2 p){ return texture2D(uNoise,p).b*0.5+texture2D(uNoise,p*2.3+0.3).r*0.35+texture2D(uNoise,p*7.1).g*0.15; }
float h31(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
`;
const SKIES = {
  // K: cloud cover, cloud scale, static, stars
  atmos: `void main(){ vec3 d = normalize(vD); float h = d.y;
    vec3 c = mix(cHor, cTop, pow(clamp(h,0.0,1.0),0.5)); c = mix(c, cBot, (1.0-smoothstep(-0.12,0.0,h)));
    float s = max(dot(d,sunD),0.0); c += cSun*(pow(s,6.0)*0.18+pow(s,48.0)*0.4+smoothstep(0.9992,0.9996,s)*16.0);
    if (h>0.0){ vec2 p = d.xz/(h+0.1)*K.y + uTime*0.0015; float n = fbm(p); float cl = smoothstep(1.0-K.x-0.2, 1.0-K.x+0.3, n);
      float n2 = fbm(p+sunD.xz*0.04); vec3 cc = mix(cHor*1.15, cTop*0.75, clamp((n2-n)*5.0*(1.0-soft*0.85)+0.35,0.0,1.0)) + cSun*pow(s,5.0)*0.5*(1.0-cl*0.6);
      if (K.w>0.0){ vec3 q = d*220.0; vec3 g = floor(q); float r = h31(g); c += step(0.995,r)*(1.0-smoothstep(0.0,0.5,length(fract(q)-0.5)))*K.w*3.0*smoothstep(0.0,0.3,h); }
      c = mix(c, cc, cl*smoothstep(0.0,0.18+soft*0.3,h)*(1.0-soft*0.4)); }
    if (K.z>0.0){ float st = h21(floor(gl_FragCoord.xy*0.5)+floor(uTime*12.0)*7.0); c *= 1.0+(st-0.5)*K.z; }
    gl_FragColor = vec4(c,1.0); }`,
  // The dark inside a machine: haze, drifting bits and a lit horizon. K: horizon glow, bits
  void: `void main(){ vec3 d = normalize(vD); float h = abs(d.y);
    vec3 c = mix(cHor, cTop, pow(h,0.45));
    vec2 p = d.xz/(h+0.08); float g = fbm(p*0.04+uTime*0.002);
    c += cBot*smoothstep(0.45,0.85,g)*0.6;
    float az = atan(d.z,d.x)/6.2832; vec2 q = vec2(az*240.0, d.y*40.0); vec2 id = floor(q); vec2 f = fract(q)-0.5; float r = h21(id);
    float on = step(0.93, r)*step(0.4, h21(id+floor(uTime*(0.5+r)+r*40.0)));
    c += cSun*on*(1.0-smoothstep(0.15,0.3,max(abs(f.x),abs(f.y))))*K.y*(1.0-smoothstep(0.2,0.7,h));
    c += cHor*exp(-h*16.0)*K.x;
    gl_FragColor = vec4(c,1.0); }`,
};

export function makeSky(kind, o = {}) {
  const C = (c, k = 1) => ({ value: new THREE.Color(c).multiplyScalar(k) });
  const m = new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: HEAD + SKIES[kind], side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { cTop: C(o.top || '#203040', o.k ?? 1), cHor: C(o.hor || '#8090a0', o.k ?? 1), cBot: C(o.bot || '#202020', o.k ?? 1), cSun: C(o.sun || '#000000', o.sunK ?? 1),
      sunD: { value: new THREE.Vector3(...(o.dir || [0.3, 0.3, -1])).normalize() }, K: { value: new THREE.Vector4(...(o.p || [0.5, 0.3, 0, 0])) },
      soft: { value: o.soft || 0 }, uTime: U.uTime, uNoise: U.uNoise },
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), m);
  mesh.frustumCulled = false; mesh.renderOrder = -100; mesh.userData.sky = true;
  return mesh;
}
