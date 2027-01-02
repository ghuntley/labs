// Sky domes: the dust over Earth, and the painted backdrop behind Mercer.
import * as THREE from './three.js';
import { U, NOISE } from './materials.js';

const VS = `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.0); }`;
const HEAD = `varying vec3 vD; uniform vec3 cTop, cHor, cBot, cSun, sunD; uniform vec4 K; ${NOISE}
float fbm(vec2 p){ return texture2D(uNoise,p).b*0.5+texture2D(uNoise,p*2.3+0.3).r*0.35+texture2D(uNoise,p*7.1).g*0.15; }
float soft(vec2 p){ return texture2D(uNoise,p).b*0.6+texture2D(uNoise,p*1.7+0.3).r*0.3+texture2D(uNoise,p*3.9).g*0.1; }
`;
const SKIES = {
  // K: cloud cover, cloud scale, dust haze, city glow
  dust: `void main(){ vec3 d = normalize(vD); float h = d.y;
    vec3 c = mix(cHor, cTop, pow(clamp(h,0.0,1.0),0.55));
    float s = max(dot(d,sunD),0.0);
    c += cSun*(pow(s,4.0)*0.16+pow(s,24.0)*0.35+pow(s,400.0)*1.6*(1.0-K.z*0.7));
    if (h>0.0){ vec2 p = d.xz/(h+0.2)*K.y*0.55 + vec2(uTime*0.0015, uTime*0.0005);
      float w = soft(p*0.6+3.0); float n = soft(p+w*0.25);
      float cl = smoothstep(1.0-K.x-0.35, 1.0-K.x+0.4, n);
      float n2 = soft(p+w*0.25+sunD.xz*0.06);
      vec3 cc = mix(cHor*1.05, cTop*0.82, clamp((n2-n)*2.5+0.45+(n-0.5)*0.8,0.0,1.0)) + cSun*pow(s,5.0)*0.35*(1.0-cl*0.6);
      cc += cSun*K.w*0.25*(1.0-smoothstep(0.0,0.5,h));
      c = mix(c, cc, cl*0.75*smoothstep(0.02,0.35,h));
      float veil = soft(vec2(atan(d.z,d.x)*0.5+uTime*0.003, h*1.2));
      c = mix(c, cHor*(0.94+0.12*veil), K.z*(1.0-smoothstep(0.0,0.5,h))*0.85); }
    c += cSun*K.w*exp(-max(h,0.0)*9.0)*0.5;
    c = mix(c, cBot, 1.0-smoothstep(-0.15,0.0,h));
    gl_FragColor = vec4(c,1.0); }`,
  // A studio backdrop: flat washes, brush marks and a painted moon. K.x reveals the strokes.
  painted: `float ring(float u, float n, float y){ return texture2D(uNoise, vec2(u*n, y)).b*0.65+texture2D(uNoise, vec2(u*n*2.0, y+0.3)).r*0.35; }
  void main(){ vec3 d = normalize(vD); float h = d.y; float u = atan(d.x,-d.z)/6.2831853;
    vec2 p = vec2(u*8.0, h*2.2);
    float stroke = texture2D(uNoise, vec2(u*3.0, p.y*3.0+sin(u*6.2831853*4.0)*0.05)).g;
    float wash = texture2D(uNoise,vec2(u*4.0,p.y*0.5)).b*0.5+texture2D(uNoise,vec2(u*9.0,p.y*1.15)+0.3).r*0.35+texture2D(uNoise,vec2(u*28.0,p.y*3.5)).g*0.15;
    vec3 c = mix(cHor, cTop, smoothstep(0.0,0.7,h+(wash-0.5)*0.25));
    c *= 0.86+0.28*mix(wash, stroke, 0.35+0.65*K.x);
    vec3 md = normalize(vec3(0.75,0.3,-0.8)); vec3 mx = normalize(cross(md,vec3(0,1,0))); vec3 my = cross(mx,md);
    vec2 mq = vec2(dot(d,mx),dot(d,my)); float m = dot(d,md)>0.0 ? length(mq) : 9.0;
    float moon = 1.0-smoothstep(0.07,0.078,m+(stroke-0.5)*0.008);
    float crater = soft(mq*4.0+1.0);
    c = mix(c, cSun*(0.7+0.3*crater+0.15*stroke)*(0.75+0.35*clamp(0.5-mq.x*8.0,0.0,1.0)), moon*0.75);
    c += cSun*exp(-m*9.0)*0.1;
    // painted far ridges, each nearer one lower than the last and fading into haze at its foot
    float r1 = 0.1+0.16*ring(u,3.0,0.13), r2 = min(0.04+0.1*ring(u,5.0,0.61), r1-0.03);
    float br = 0.9+0.2*stroke;
    c = mix(c, mix(cHor,cBot,0.35-0.15*(1.0-smoothstep(r1-0.1,r1,h)))*br, 1.0-smoothstep(r1-0.005,r1,h));
    c = mix(c, mix(cHor,cBot,0.55-0.25*(1.0-smoothstep(r2-0.1,r2,h)))*br, 1.0-smoothstep(r2-0.005,r2,h));
    float seam = (1.0-smoothstep(0.0,0.012,abs(fract(u*10.0)-0.5)/1.6))*K.x; c *= 1.0-seam*0.25;
    c = mix(c, cHor*0.82, 1.0-smoothstep(-0.04,0.07,h));
    gl_FragColor = vec4(c,1.0); }`,
};

export function makeSky(kind, o = {}) {
  const C = (c, k = 1) => ({ value: new THREE.Color(c).multiplyScalar(k) });
  const m = new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: HEAD + (SKIES[kind] || SKIES.dust), side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { cTop: C(o.top || '#50504c', o.k ?? 1), cHor: C(o.hor || '#a09888', o.k ?? 1), cBot: C(o.bot || '#302c28', o.k ?? 1), cSun: C(o.sun || '#000000', o.sunK ?? 1),
      sunD: { value: new THREE.Vector3(...(o.dir || [0.3, 0.3, -1])).normalize() }, K: { value: new THREE.Vector4(...(o.p || [0.6, 0.3, 0.6, 0])) },
      uTime: U.uTime, uNoise: U.uNoise },
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), m);
  mesh.frustumCulled = false; mesh.renderOrder = -100; mesh.userData.sky = true;
  return mesh;
}
