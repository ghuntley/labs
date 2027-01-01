// Physically based surfaces for fighters (baked atlas) and capital ships (tiled hull).
import * as THREE from './three.js';
import { COMMON, ENV, BRDF, SHADOW } from './glsl.js';

export function makeEnvUniforms() {
  const v4 = n => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0));
  return {
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
    uEnv: { value: null }, uSH: { value: Array.from({ length: 9 }, () => new THREE.Vector3()) }, uEnvGain: { value: 1 },
    uFog: { value: new THREE.Vector4(0, 0, 0, 0) }, uFogSun: { value: new THREE.Vector4(0, 0, 0, 0.001) }, uFogP: { value: new THREE.Vector4(0, 1, 0, 0.6) },
    uTime: { value: 0 }, uKey: { value: new THREE.Vector4(0, 0, 0, 0) }, uPL: { value: v4(6) }, uPC: { value: v4(6) }, uPLn: { value: 0 },
    uShMap: { value: null }, uShMat: { value: new THREE.Matrix4() }, uShP: { value: new THREE.Vector4(0, 0, 0, 0) },
    uShMap2: { value: null }, uShMat2: { value: new THREE.Matrix4() }, uShP2: { value: new THREE.Vector4(0, 0, 0, 0) },
  };
}

const VERT = /* glsl */`
attribute vec4 aux;
attribute vec4 iM0; attribute vec4 iM1; attribute vec4 iM2;
attribute vec4 iA; // x foil angle, y flash, z damage, w glow
attribute vec4 iB; // rgb livery, w seed
uniform vec3 uHinge;
varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vLN; varying vec2 vUv;
varying vec4 vA; varying vec4 vB; varying vec4 vAux;
#ifdef ROCK
varying mat3 vRot;
#endif
void main(){
#ifdef ROCK
  vRot = mat3(normalize(vec3(iM0.x,iM1.x,iM2.x)), normalize(vec3(iM0.y,iM1.y,iM2.y)), normalize(vec3(iM0.z,iM1.z,iM2.z)));
#endif
  vec3 p = position, n = normal;
  vL = p; vLN = n;
#ifdef FOILS
  float g = aux.x;
  if (g > .5) {
    float sx = g < 2.5 ? 1. : -1.;
    float sy = mod(g, 2.) > .5 ? 1. : -1.;
    float a = iA.x * sx * sy; float c = cos(a), s = sin(a);
    mat2 R = mat2(c, s, -s, c);
    vec2 o = vec2(uHinge.x*sx, uHinge.y);
    p.xy = R*(p.xy-o)+o; n.xy = R*n.xy;
  }
#endif
  vec4 q = vec4(p,1.);
  vec3 w = vec3(dot(iM0,q), dot(iM1,q), dot(iM2,q));
  vN = vec3(dot(iM0.xyz,n), dot(iM1.xyz,n), dot(iM2.xyz,n));
  vW = w; vUv = uv; vA = iA; vB = iB; vAux = aux;
  gl_Position = projectionMatrix * viewMatrix * vec4(w,1.);
}
`;

const FRAG_HEAD = /* glsl */`
${COMMON}
${ENV}
${BRDF}
${SHADOW}
varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vLN; varying vec2 vUv;
varying vec4 vA; varying vec4 vB; varying vec4 vAux;
uniform sampler2D tA; uniform sampler2D tM; uniform sampler2D tN; uniform sampler2D tNoise;
uniform vec3 uGlow; uniform vec4 uGlowP; uniform float uNStr; uniform vec3 uTint;
mat3 cotangent(vec3 N, vec3 p, vec2 uv){
  vec3 dp1=dFdx(p), dp2=dFdy(p); vec2 du1=dFdx(uv), du2=dFdy(uv);
  vec3 dp2perp=cross(dp2,N), dp1perp=cross(N,dp1);
  vec3 T=dp2perp*du1.x+dp1perp*du2.x; vec3 B=dp2perp*du1.y+dp1perp*du2.y;
  float m=max(dot(T,T),dot(B,B)); float inv = m>0. ? inversesqrt(m) : 0.;
  return mat3(T*inv,B*inv,N);
}
`;

const SHIP_FRAG = FRAG_HEAD + /* glsl */`
void main(){
  vec3 ng = normalize(vN);
  vec3 v = normalize(cameraPosition - vW);
  vec3 alb = texture2D(tA, vUv).rgb * uTint;
  vec3 orm = texture2D(tM, vUv).rgb;
  vec3 nm = texture2D(tN, vUv).rgb;
  vec2 nxy = (nm.xy*2.-1.)*uNStr;
  vec3 tn = vec3(nxy, sqrt(max(1.-dot(nxy,nxy), .05)));
#ifdef PAINT
  alb = mix(alb, alb*vB.rgb, nm.z);
#endif
  vec3 n = normalize(cotangent(ng, vW-cameraPosition, vUv)*tn);
  // specular anti-aliasing
  vec3 dn = fwidth(n); float rough = clamp(orm.g + min(length(dn)*.6, .3), .06, 1.);
  float ao = orm.r, metal = orm.b;
  vec3 emis = vec3(0.);
#ifdef GLOW
  // engine throats: radial turbine pattern in the exhaust disc
  vec3 lp = vec3(abs(vL.x), abs(vL.y), vL.z);
  if (uGlowP.w > 0.) lp.y = vL.y;
  vec2 e = lp.xy - uGlowP.xy; float er = length(e)/abs(uGlowP.w);
  if (vL.z > uGlowP.z - .3 && er < 1.25 && vLN.z > .3) {
    float ang = atan(e.y, e.x);
    float blades = smoothstep(.2,.8,.5+.5*sin(ang*16.+er*2.));
    float ringm = smoothstep(.3,.5,er)*(1.-smoothstep(.75,1.05,er));
    float core = exp(-er*er*30.)*.9;
    float pat = core + ringm*(.35+.8*blades) + .12*(1.-smoothstep(.6,1.1,er));
    emis = uGlow*pat*vA.w;
    alb *= .1;
  }
#endif
  if (vA.z > 0.) {
    // battle damage: scorching and embers
    vec2 q = vL.xz*.35 + vL.y*.21 + vB.w;
    float d = texture2D(tNoise, q).r*.65 + texture2D(tNoise, q*3.1).g*.35;
    float burn = smoothstep(1.-vA.z*.75, 1.1-vA.z*.7, d);
    alb *= 1.-burn*.85; rough = mix(rough,.8,burn); metal *= 1.-burn;
    float ember = smoothstep(.0,.08,burn)*smoothstep(.5,.1,burn) * step(.55, texture2D(tNoise,q*5.).b);
    emis += vec3(4.,1.1,.2)*ember*vA.z*(.6+.4*sin(uTime*13.+d*40.));
  }
  float sh = shadowAt(vW, ng, true);
  sh *= smoothstep(-.1,.15,dot(ng,uSunDir));
  vec3 col = shade(vW, n, ng, v, alb, rough, metal, ao, sh);
  col += emis;
  col += vA.y * vec3(1.,.75,.55) * (.25+1.2*pow(1.-sat(dot(ng,v)),2.));
  gl_FragColor = vec4(applyFog(col, vW), 1.);
}
`;

// Capital hulls: aux.x material, aux.y tone, uv = (baked occlusion, emissive)
const HULL_FRAG = FRAG_HEAD + /* glsl */`
uniform sampler2D tAO; uniform vec4 uAOB; uniform vec2 uAOY;
uniform float uScale; uniform vec3 uWin; uniform vec4 uBurn[8]; uniform vec3 uPal[6];
void main(){
  vec3 ng = normalize(vN);
  vec3 v = normalize(cameraPosition - vW);
  vec3 ln = normalize(vLN); vec3 an = abs(ln);
  vec2 uv;
  if (an.y >= an.x*.9 && an.y >= an.z) uv = vL.zx;
  else if (an.x >= an.z) uv = vL.zy;
  else uv = vL.xy;
  int mi = int(vAux.x+.5);
  float ao = vUv.x, em = vUv.y, tone = vAux.y/255.;
#ifdef AOMAP
  {
    vec2 q = (vL.xz + ln.xz*uAOB.z*.006 - uAOB.xy)/uAOB.zw;
    vec3 o = texture2D(tAO, q).rgb;
    float below = (uAOY.x + o.b*uAOY.y) - vL.y;
    float deep = uAOY.y*.12;
    float topA = o.r*mix(1., .55, smoothstep(deep*.3, deep*2., below));
    float k = ln.y < -.4 ? 0. : (ln.y > .4 ? 1. : 1.-smoothstep(deep, deep*3., below));
    ao = min(ao, 1.) * mix(.35, 1., mix(o.g, topA, k));
    ao = mix(ao, mix(o.g, o.r, step(0., ln.y)), .5*step(.4, an.y));
  }
#endif
  vec2 st = uv/uScale + tone*vec2(7.31, 3.17);
  vec3 A = texture2D(tA, st).rgb;
  vec3 M = texture2D(tM, st).rgb;
  vec3 nm = texture2D(tN, st).xyz*2.-1.;
  float albT = A.r;
  float dist = length(cameraPosition-vW);
#ifdef DETAIL
  float near = 1.-smoothstep(120., 600., dist);
  vec2 st2 = st*4.7+.37;
  float a2 = texture2D(tA, st2).r; vec2 n2 = texture2D(tN, st2).xy*2.-1.;
  albT *= mix(1., .4+a2, near*.6);
  nm.xy += n2*near*.7;
#endif
  float macro = texture2D(tNoise, uv/(uScale*11.)).r;
  vec3 pal = uPal[0];
  if (mi==1) pal=uPal[1]; else if (mi==2) pal=uPal[2]; else if (mi==3) pal=uPal[3]; else if (mi==4) pal=uPal[4]; else if (mi==5) pal=uPal[5];
  vec3 alb = pal * albT * 1.65 * (.92+.16*tone) * (.93+.14*macro);
  float rough = clamp(M.g, .15, 1.), metal = M.b;
  ao *= M.r;
  vec3 n = normalize(cotangent(ng, vW-cameraPosition, uv)*vec3(nm.xy*uNStr, 1.));
  vec3 emis = vec3(0.);
  if (mi < 3) {
    float wall = an.y < .6 ? 1. : .25;
    emis += uWin * A.g * em * wall * smoothstep(.35,.6,macro+em*.3);
  }
  if (mi == 4) { emis = uGlow*(.8+.4*A.r)*vA.w; alb*=.1; }
  if (mi == 5) { emis = pal*(1.+3.*em)*vA.w; alb*=.1; }
  for (int i=0;i<8;i++){
    if (uBurn[i].w <= 0.) break;
    float d = length(vL-uBurn[i].xyz)/uBurn[i].w;
    if (d < 1.8) {
      float nz = texture2D(tNoise, uv*.006).g;
      float b = 1.-smoothstep(.5,1.4,d+(nz-.5)*1.2);
      alb *= 1.-.88*b; rough=mix(rough,.9,b); emis*=1.-b;
      emis += vec3(6.,1.6,.3)*b*smoothstep(.6,.85,texture2D(tNoise,uv*.02+uTime*.01).b)*(1.-smoothstep(.2,1.,d));
    }
  }
  if (vA.z > 0.) {
    float d = texture2D(tNoise, uv*.004).r;
    float b = smoothstep(1.-vA.z, 1.2-vA.z, d);
    alb *= 1.-.8*b; emis = emis*(1.-b) + vec3(5.,1.3,.25)*b*smoothstep(.65,.9,texture2D(tNoise,uv*.015).b);
  }
  float sh = shadowAt(vW, ng, false);
  sh *= smoothstep(-.05,.1,dot(ng,uSunDir));
  vec3 col = shade(vW, n, ng, v, alb, rough, metal, ao, sh*(.55+.45*ao)) + emis;
  col += vA.y*vec3(1.,.6,.4)*(.4+1.5*pow(1.-sat(dot(ng,v)),2.));
  gl_FragColor = vec4(applyFog(col, vW), 1.);
}
`;

// Asteroids: triplanar rock. iB.rgb tint, iB.w texture scale.
const ROCK_FRAG = FRAG_HEAD + /* glsl */`
varying mat3 vRot;
void main(){
  vec3 ng = normalize(vN); vec3 ln = normalize(vLN);
  vec3 v = normalize(cameraPosition - vW);
  vec3 w = pow(abs(ln), vec3(5.)); w /= w.x+w.y+w.z;
  vec3 p = vL*vB.w + vA.x;
  vec3 ax = texture2D(tA,p.zy).rgb, ay = texture2D(tA,p.xz).rgb, az = texture2D(tA,p.xy).rgb;
  vec3 nx = texture2D(tN,p.zy).rgb, ny = texture2D(tN,p.xz).rgb, nz = texture2D(tN,p.xy).rgb;
  vec3 alb = ax*w.x+ay*w.y+az*w.z;
  float cav = nx.z*w.x+ny.z*w.y+nz.z*w.z;
  vec2 tx=(nx.xy*2.-1.)*uNStr, ty=(ny.xy*2.-1.)*uNStr, tz=(nz.xy*2.-1.)*uNStr;
  vec3 off = vec3(0.,tx.y,tx.x)*w.x + vec3(ty.x,0.,ty.y)*w.y + vec3(tz.x,tz.y,0.)*w.z;
#ifdef DETAIL
  vec3 q = p*5.1;
  vec3 mx = texture2D(tN,q.zy).rgb, my = texture2D(tN,q.xz).rgb, mz = texture2D(tN,q.xy).rgb;
  off += (vec3(0.,mx.y*2.-1.,mx.x*2.-1.)*w.x + vec3(my.x*2.-1.,0.,my.y*2.-1.)*w.y + vec3(mz.xy*2.-1.,0.)*w.z)*.6;
  alb *= .7+.4*(mx.z*w.x+my.z*w.y+mz.z*w.z);
#endif
  vec3 n = normalize(vRot*normalize(ln+off));
  alb *= vB.rgb;
  float ao = vUv.x*mix(.5,1.,cav);
  float sh = shadowAt(vW, ng, false);
  float nl = dot(n,uSunDir);
  float wrap = smoothstep(-.15,.25,dot(ng,uSunDir));
  vec3 col = alb/PI*uSunCol*max(nl,0.)*sh*wrap;
  for (int i=0;i<6;i++){
    if (i>=uPLn) break;
    vec3 L = uPL[i].xyz-vW; float d2=dot(L,L); float r=uPL[i].w; float att=sat(1.-d2/(r*r)); att*=att;
    col += alb/PI*uPC[i].rgb*att*max(dot(n,L*inversesqrt(d2+1e-4)),0.);
  }
  col += alb*(shIrr(n)*uEnvGain*1.4 + uKey.rgb*.5)*ao;
  gl_FragColor = vec4(applyFog(col, vW), 1.);
}
`;

const DEPTH_FRAG = `void main(){ gl_FragColor = vec4(1.); }`;

export function surfaceMaterial(env, kind, o = {}) {
  const defines = {};
  if (o.shadows) defines.SHADOWS = 1;
  if (o.foils) defines.FOILS = 1;
  if (o.paint) defines.PAINT = 1;
  if (o.glowP) defines.GLOW = 1;
  if (o.detail) defines.DETAIL = 1;
  if (kind === 'rock') defines.ROCK = 1;
  if (o.aoMap) defines.AOMAP = 1;
  const uniforms = {
    ...env,
    uHinge: { value: new THREE.Vector3(...(o.hinge || [0, 0]), 0) },
    tA: { value: o.a }, tM: { value: o.m }, tN: { value: o.n }, tNoise: { value: o.noise },
    uGlow: { value: new THREE.Color(...(o.glow || [1, 0.2, 0.3])) },
    uGlowP: { value: new THREE.Vector4(...(o.glowP || [0, 0, 0, 0])) },
    uNStr: { value: o.nstr ?? 1 }, uTint: { value: new THREE.Color(...(o.tint || [1, 1, 1])) },
    uScale: { value: o.scale || 120 }, uWin: { value: new THREE.Color(...(o.win || [1, 0.9, 0.7])) },
    tAO: { value: o.aoMap || null }, uAOB: { value: new THREE.Vector4(...(o.aoBox || [0, 0, 1, 1]).slice(0, 4)) }, uAOY: { value: new THREE.Vector2(...(o.aoBox || [0, 0, 1, 1, 0, 1]).slice(4)) },
    uBurn: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uPal: { value: (o.pal || [[.5, .5, .5], [.3, .3, .3], [.1, .1, .1], [.4, .4, .4], [1, 1, 1], [1, 0, 0]]).map(c => new THREE.Color(...c)) },
  };
  const mat = new THREE.ShaderMaterial({ defines, uniforms, vertexShader: VERT, fragmentShader: kind === 'hull' ? HULL_FRAG : kind === 'rock' ? ROCK_FRAG : SHIP_FRAG });
  mat.depth = new THREE.ShaderMaterial({ defines: o.foils ? { FOILS: 1 } : {}, uniforms: { uHinge: uniforms.uHinge }, vertexShader: VERT, fragmentShader: DEPTH_FRAG, colorWrite: false, side: THREE.DoubleSide });
  return mat;
}

// A batch of instances of one model.
export class Batch {
  constructor(geo, mat, max) {
    const g = new THREE.InstancedBufferGeometry();
    g.index = geo.index;
    for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    this.data = new Float32Array(max * 20);
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, 20, 1).setUsage(THREE.DynamicDrawUsage);
    ['iM0', 'iM1', 'iM2', 'iA', 'iB'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    g.instanceCount = 0;
    this.geo = g; this.max = max; this.n = 0;
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false;
    this.mesh.userData.batch = this;
  }
  begin() { this.n = 0; }
  // m: Matrix4
  push(m, a0 = 0, a1 = 0, a2 = 0, a3 = 1, r = 1, g = 1, b = 1, seed = 0) {
    if (this.n >= this.max) return;
    const d = this.data, o = this.n++ * 20, e = m.elements;
    d[o] = e[0]; d[o + 1] = e[4]; d[o + 2] = e[8]; d[o + 3] = e[12];
    d[o + 4] = e[1]; d[o + 5] = e[5]; d[o + 6] = e[9]; d[o + 7] = e[13];
    d[o + 8] = e[2]; d[o + 9] = e[6]; d[o + 10] = e[10]; d[o + 11] = e[14];
    d[o + 12] = a0; d[o + 13] = a1; d[o + 14] = a2; d[o + 15] = a3;
    d[o + 16] = r; d[o + 17] = g; d[o + 18] = b; d[o + 19] = seed;
  }
  end() {
    this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * 20); this.buf.needsUpdate = true; }
  }
}
