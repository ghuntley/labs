// Sky, water and drifting matter for scenes on the ground.
import * as THREE from './three.js';
import { U, GLSL, fsMat, ADD } from './core.js';
import { HDR, ENV, SKY_KEEP } from './env.js';
import { LIGHT, definesFor } from './pbr.js';
import { rng } from '../../core/galaxy.js';

const v3 = (a = [0, 0, 0]) => U(new THREE.Vector3(...a)), v4 = (a = [0, 0, 0, 0]) => U(new THREE.Vector4(...a));

// The photographed sky, its sun, and whatever hangs beyond the air: stars, a moon, the Galaxy.
export function skyDome() {
  return fsMat(`${HDR}
    uniform sampler2D tSrc,tStars,tGal,tMoon; uniform mat4 uInv; uniform vec3 uCam; uniform mat3 uRot,uGalRot,uMoonRot;
    uniform vec3 uGain,uSunD,uSunC,uGround,uMoonL; uniform vec4 uMoon,uFx; // uFx: stars, galaxy, saturation, moon size
    void main(){
      vec4 p=uInv*vec4(vUv*2.-1.,1.,1.); vec3 d=normalize(p.xyz/p.w-uCam);
      vec2 uv=equirect(uRot*d); float v=clamp((1.-uv.y)/${SKY_KEEP},.002,.995);
      vec3 c=hdrDec(textureLod(tSrc,vec2(uv.x,1.-v),0.).rgb);
      c=mix(vec3(luma(c)),c,uFx.z)*uGain;
      float up=smoothstep(-.02,.25,d.y);
      if(uFx.x>0.){ vec3 s=textureLod(tStars,equirect(uGalRot*d),0.).rgb; c+=min(s*s*1.5,vec3(.6))*uFx.x*up; }
      if(uFx.y>0.){
        vec3 g=uGalRot*d; if(g.y<0.){ vec2 q=vec2(g.x*.55,g.z*1.6)/(-g.y)+.5; if(q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.){ vec3 t=pow(textureLod(tGal,q,1.).rgb,vec3(2.2)); t=t/max(1.-t,.08); c+=t*uFx.y*up*smoothstep(.5,.3,length(q-.5)); } }
      }
      if(uFx.w>0.){
        vec3 m=uMoon.xyz; float k=dot(d,m), r=uFx.w;
        vec3 o=(d-m*k)/r; float l=length(o);
        if(k>0.&&l<1.){
          vec3 n=o-m*sqrt(1.-l*l); vec3 t=textureLod(tMoon,equirect(uMoonRot*n),2.5).rgb; t=mix(vec3(luma(t)),t,.6);
          float nl=dot(n,uMoonL), lit=smoothstep(-.1,.25,nl)*(.25+.75*max(nl,0.));
          float edge=smoothstep(1.,.96,l), air=.35+.65*smoothstep(0.,.3,d.y);
          // seen through the air in front of it
          c=c*(1.-edge*.25*uMoon.w)+t*lit*uMoon.w*edge*air*(.6+luma(uSunC)*.12);
        }
      }
      float mu=max(dot(d,uSunD),0.);
      c+=uSunC*(smoothstep(.99985,.99993,mu)*12.+pow(mu,1200.)*.6+pow(mu,60.)*.04);
      c=mix(c,uGround,smoothstep(0.,-.08,d.y));
      gl_FragColor=vec4(c,0.);
    }`, { tSrc: U(null), tStars: U(null), tGal: U(null), tMoon: U(null), uInv: U(new THREE.Matrix4()), uCam: v3(), uRot: U(new THREE.Matrix3()), uGalRot: U(new THREE.Matrix3()), uMoonRot: U(new THREE.Matrix3()),
    uGain: v3([1, 1, 1]), uSunD: v3([0, 1, 0]), uSunC: v3(), uGround: v3(), uMoonL: v3([0, 1, 0]), uMoon: v4([0, 1, 0, 0]), uFx: v4() });
}

// Open water, or a lake of lava.
export function water(gfx, light, noise, { level, deep, shallow, lava = false }) {
  const g = new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ defines: definesFor(gfx), uniforms: { ...light.u, tN: U(noise), uDeep: v3(deep), uShallow: v3(shallow) },
    vertexShader: `varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: `${GLSL}${LIGHT} uniform sampler2D tN; uniform vec3 uDeep,uShallow; varying vec3 vW;
    float wv(vec2 p){ return texture2D(tN,p*.02+uTime*vec2(.004,.002)).r+texture2D(tN,p*.071-uTime*vec2(.006,-.004)).g*.5+texture2D(tN,p*.23+uTime*vec2(-.01,.012)).b*.25; }
    void main(){
      vec3 V=normalize(cameraPosition-vW); float dist=length(cameraPosition-vW);
      ${lava ? `
      vec2 p=vW.xz*.012; float a=texture2D(tN,p+uTime*.002).r, b=texture2D(tN,p*3.1-uTime*.003+a*.3).g;
      float crust=smoothstep(.42,.6,a*.6+b*.5); float heat=(1.-crust)*(.7+.3*sin(uTime*.8+a*20.));
      vec3 c=mix(vec3(.02,.015,.012)*(envDiff(vec3(0,1,0))+uSunC*.1),mix(uDeep,uShallow,heat*heat)*4.,heat);
      gl_FragColor=vec4(c,0.);` : `
      float e=.6+dist*.004, h=wv(vW.xz); vec2 s=vec2(wv(vW.xz+vec2(e,0.))-h,wv(vW.xz+vec2(0.,e))-h)/e;
      vec3 N=normalize(vec3(-s.x*5.,1.,-s.y*5.)); N=normalize(mix(N,vec3(0,1,0),smoothstep(200.,2500.,dist)*.7));
      float nv=max(dot(N,V),.02), F=.02+.98*pow(1.-nv,5.);
      vec3 R=reflect(-V,N); R.y=abs(R.y);
      float vis=sunShadow(vW,vec3(0,1,0));
      vec3 H=normalize(uSunD+V); float sp=D_GGX(max(dot(N,H),0.),.06)*.25/max(nv,.1);
      // light scattered back out of the water, brightest looking toward the sun through crests
      float thru=pow(max(dot(V,-normalize(vec3(uSunD.x,.2,uSunD.z))),0.),3.);
      vec3 body=mix(uDeep,uShallow,clamp(h-.5+thru*.6,0.,1.))*(envDiff(vec3(0,1,0))*uAmb+uSunC*max(uSunD.y,0.)*.3*vis)+uShallow*uSunC*thru*.05*h;
      vec3 c=mix(body,envSpec(R,.08)*uAmb,F)+uSunC*min(sp,60.)*vis*max(dot(N,uSunD),0.);
      gl_FragColor=vec4(c,.5);` }
    }` }));
  m.position.y = level; m.frustumCulled = false;
  return m;
}

// Motes that wrap around the camera: snow, dust, ash, embers, pollen.
export function motes(n, { color, size = 0.05, fall = 1, wind = [0.5, 0.2], box = 40, glow = 1, seed = 3, additive = true }) {
  const R = rng(seed), p = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) p[i] = R();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('seed', new THREE.BufferAttribute(p, 4));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ ...(additive ? ADD : { transparent: true, depthWrite: false }), uniforms: { uTime: U(0), uC: v3(color.map(c => c * glow)), uVel: v3([wind[0], -fall, wind[1]]), uBox: U(box), uSize: U(size), uScale: U(500) },
    vertexShader: `attribute vec4 seed; uniform float uTime,uBox,uSize,uScale; uniform vec3 uVel; varying float vA;
    void main(){ vec3 p=seed.xyz*uBox+uVel*uTime*(.6+.8*seed.w); p.x+=sin(uTime*.7+seed.w*40.)*.4; p.z+=cos(uTime*.6+seed.x*40.)*.4;
      p=mod(p-cameraPosition+uBox*.5,uBox)-uBox*.5; vec3 w=cameraPosition+p;
      vec4 mv=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*mv;
      float s=uSize*(.5+seed.w)*uScale/-mv.z; gl_PointSize=clamp(s,1.5,24.);
      vA=min(1.,s/1.5)*smoothstep(uBox*.5,uBox*.3,length(p))*smoothstep(.3,1.5,-mv.z); }`,
    fragmentShader: `uniform vec3 uC; varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=max(0.,1.-r*r)*vA; gl_FragColor=${additive ? 'vec4(uC*a,1.)' : 'vec4(uC,a*.8)'}; }` }));
  m.frustumCulled = false; m.renderOrder = 5; return m;
}

// Camera-facing cards. list: [[x,y,z,size], ...]
function cards(list, per = 1) {
  const n = list.length * per, c = new Float32Array(n * 4 * 4), k = new Float32Array(n * 4 * 3), idx = [];
  const R = rng(17);
  for (let i = 0; i < n; i++) {
    const s = R();
    for (let j = 0; j < 4; j++) { c.set(list[i % list.length], (i * 4 + j) * 4); k.set([j & 1 ? 1 : -1, j & 2 ? 1 : -1, s], (i * 4 + j) * 3); }
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 12), 3));
  g.setAttribute('ctr', new THREE.BufferAttribute(c, 4)); g.setAttribute('cor', new THREE.BufferAttribute(k, 3)); g.setIndex(idx);
  return g;
}

export function flames(list, noise) {
  const m = new THREE.Mesh(cards(list, 3), new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, uniforms: { uTime: U(0), tN: U(noise) },
    vertexShader: `attribute vec4 ctr; attribute vec3 cor; varying vec3 vK; void main(){ vK=cor; vec3 r=vec3(viewMatrix[0][0],0.,viewMatrix[2][0]); float s=ctr.w*(.7+.5*cor.z);
      vec3 w=ctr.xyz+vec3(sin(cor.z*50.),0.,cos(cor.z*50.))*ctr.w*.35+normalize(r)*cor.x*s*.6+vec3(0,(cor.y*.5+.5)*s*1.8,0); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `uniform sampler2D tN; uniform float uTime; varying vec3 vK; void main(){ float y=vK.y*.5+.5;
      float n=texture2D(tN,vec2(vK.x*.15+vK.z,y*.25-uTime*.5)).g*.6+texture2D(tN,vec2(vK.x*.3-vK.z,y*.5-uTime*.9)).r*.6;
      float f=clamp((1.-abs(vK.x)*1.3)*(1.1-y)*1.6-(n-.45)*1.8*(.4+y),0.,1.)*smoothstep(0.,.12,y);
      gl_FragColor=vec4(mix(vec3(1.,.18,.02),vec3(1.,.7,.3),f*f)*f*5.,1.); }` }));
  m.frustumCulled = false; m.renderOrder = 4; return m;
}

// Columns of smoke, lit by sun and sky.
export function smoke(list, noise, light, dark = 0.08) {
  const m = new THREE.Mesh(cards(list, 22), new THREE.ShaderMaterial({ defines: definesFor(light.gfx), transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: { uTime: U(0), tN: U(noise), uSunD: light.u.uSunD, uSunC: light.u.uSunC, tEnv: light.u.tEnv, uAmb: light.u.uAmb, uDark: U(dark) },
    vertexShader: `attribute vec4 ctr; attribute vec3 cor; uniform float uTime; varying vec4 vK; varying float vH;
    void main(){ float t=fract(uTime*.03+cor.z); vH=t; vK=vec4(cor,t); float s=ctr.w*(1.6+t*9.);
      vec3 c=ctr.xyz+vec3(t*t*22.+sin(cor.z*30.)*t*3.,t*42.,t*t*8.+cos(cor.z*30.)*t*3.)*ctr.w;
      vec4 mv=viewMatrix*vec4(c,1.); float a=cor.z*40.+uTime*.05; mv.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*cor.xy*s; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `${GLSL}${ENV} uniform sampler2D tN; uniform vec3 uSunD,uSunC,uAmb; uniform float uDark; varying vec4 vK; varying float vH;
    void main(){ float r=length(vK.xy); float n=texture2D(tN,vK.xy*.2+vK.z*7.).r; float a=smoothstep(1.,.2,r+(n-.5)*.9)*smoothstep(0.,.08,vH)*smoothstep(1.,.5,vH);
      vec3 c=uDark*(envDiff(vec3(0,1,0))*uAmb*1.5+uSunC*(.12+.2*n))+vec3(1.,.35,.1)*(1.-smoothstep(0.,.12,vH))*.6;
      gl_FragColor=vec4(c,a*.4); }` }));
  m.frustumCulled = false; m.renderOrder = 4; return m;
}

// Soft halo around a lamp, standing in for light scattered in the air beside it.
export function halos(list) {
  const g = cards(list.map(l => [...l.p, l.s])), col = new Float32Array(list.length * 12);
  list.forEach((l, i) => { for (let j = 0; j < 4; j++) col.set(l.c, i * 12 + j * 3); });
  g.setAttribute('col', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, uniforms: { uA: U(1) },
    vertexShader: `attribute vec4 ctr; attribute vec3 cor,col; varying vec2 vK; varying vec3 vC; void main(){ vK=cor.xy; vC=col; vec4 mv=viewMatrix*vec4(ctr.xyz,1.); mv.xy+=cor.xy*ctr.w; mv.z+=min(ctr.w*.5,-mv.z*.5); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform float uA; varying vec2 vK; varying vec3 vC; void main(){ float r=dot(vK,vK); gl_FragColor=vec4(vC*(exp(-r*9.)+.25*exp(-r*3.))*max(0.,1.-r)*uA,1.); }` }));
  m.frustumCulled = false; m.renderOrder = 4; return m;
}
