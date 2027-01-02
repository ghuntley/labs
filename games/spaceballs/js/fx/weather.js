// Weather and drifting matter wrapped around the camera, moved entirely on the GPU.
import * as THREE from '../gfx/three.js';
import { COMMON } from '../gfx/glsl.js';
import { PREMUL } from './sprites.js';
import { rng } from '../core/util.js';

// n, colour, half width, half length, fall speed, brightness (>1 glows), shape, box, wind, sway
// shapes: 0 soft dot, 1 streak, 2 tumbling flake, 3 twinkle
export const WEATHER = {
  rain: [5000, 0xc8d4e8, 0.012, 0.4, -20, 0.6, 1, 18, 1.5, 0],
  storm: [6000, 0xc8d4e8, 0.014, 0.5, -26, 0.6, 1, 22, 6, 0],
  snow: [3500, 0xffffff, 0.05, 0.05, -1.3, 1, 0, 16, 0.6, 0.6],
  ash: [2400, 0x6e6868, 0.03, 0.027, -0.8, 1, 2, 12, 0.6, 0.6],
  embers: [600, 0xff7020, 0.025, 0.025, 1.2, 5, 3, 26, 0.6, 0.8],
  motes: [400, 0xffe0b0, 0.014, 0.014, 0.05, 1.8, 3, 14, 0.15, 0.5],
  fireflies: [220, 0xc0ff80, 0.06, 0.06, 0.05, 5, 3, 28, 0.2, 1],
  dust: [900, 0xd0b090, 0.03, 0.03, 0.05, 0.6, 0, 24, 5, 0.5],
  sandstorm: [2500, 0xd8b890, 0.02, 0.35, -0.3, 0.6, 1, 22, 16, 0.3],
  petals: [900, 0xffb0c8, 0.06, 0.045, -0.9, 1, 2, 14, 0.6, 0.8],
  confetti: [1600, 0xffffff, 0.05, 0.032, -1.4, 1, 4, 14, 0.4, 0.7],
  bubbles: [500, 0xa0e0ff, 0.07, 0.07, 1.5, 1.5, 5, 14, 0.3, 0.5],
  glitter: [700, 0xffc860, 0.03, 0.03, -0.5, 4, 3, 20, 0.3, 0.5],
  data: [1200, 0x40c0ff, 0.05, 0.4, 6, 3, 1, 80, 0, 0],
  gossamer: [200, 0xa0e0ff, 0.09, 0.09, 0.1, 3, 0, 36, 0.6, 0.6],
};

export function weather(kind, U, k = 1, o = {}) {
  const W = WEATHER[kind]; if (!W) return null;
  const [n0, color, w, h, vy, I, shape, box, wind, sway] = W, n = Math.max(16, Math.round(n0 * Math.max(0.25, k) * (o.density || 1))), r = rng(n * 3 + 1);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, r), 4)); g.instanceCount = n;
  const glow = I > 1, B = o.box || box;
  const mat = new THREE.ShaderMaterial({
    ...PREMUL, side: THREE.DoubleSide,
    uniforms: { uTime: U.uTime, uDay: U.uDay, uAmb: U.uAmb, uKey: U.uKey, uPx: U.uPx, uC: { value: new THREE.Color(o.color ?? color).multiplyScalar(glow ? I : 1) }, uA: { value: glow ? 1 : I }, uK: { value: 1 },
      uS: { value: new THREE.Vector4(w, h, vy, B) }, uW: { value: new THREE.Vector4(o.wind ?? wind, (o.wind ?? wind) * 0.4, sway, shape) }, uGlow: { value: glow ? 1 : 0 }, uFloor: { value: o.floor ?? -1e5 }, uMono: { value: o.color !== undefined ? 1 : 0 } },
    vertexShader: COMMON + `attribute vec4 seed; uniform float uTime, uPx, uK, uFloor, uMono; uniform vec4 uS, uW; uniform vec3 uC; varying vec2 vQ; varying float vA; varying vec3 vC;
      void main(){ vQ=position.xy; float B=uS.w; float sp=.7+seed.w*.6; vec3 vel=vec3(uW.x,uS.z,uW.y)*sp;
        vec3 p=seed.xyz*B+vel*uTime;
        p+=vec3(sin(uTime*.9+seed.w*30.),sin(uTime*.7+seed.y*20.)*.3,cos(uTime*.8+seed.x*30.))*uW.z;
        vec3 mid=cameraPosition-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2])*B*.3; // most of the box lies ahead of the eye
        p=mid+mod(p-mid+B*.5,B)-B*.5;
        vec4 mv=viewMatrix*vec4(p,1.); float d=max(-mv.z,.05);
        vA=smoothstep(B*.5,B*.35,max(max(abs(p.x-mid.x),abs(p.y-mid.y)),abs(p.z-mid.z)))*smoothstep(.2,1.2,d)*step(uFloor,p.y)*step(fract(seed.x*57.3),uK);
        vec2 s=uS.xy*(.6+seed.w*.8); float mn=uPx*d*1.1; if(s.x<mn){ vA*=max(s.x/mn,.45); s=max(s,vec2(mn)); }
        vC=uC;
        if(uW.w>.5&&uW.w<1.5){ vec3 v=(viewMatrix*vec4(vel,0.)).xyz; vec2 ax=normalize(v.xy+1e-4); mv.xy+=ax*position.y*s.y+vec2(-ax.y,ax.x)*position.x*s.x; }
        else if((uW.w>1.5&&uW.w<2.5)||(uW.w>3.5&&uW.w<4.5)){ float a=uTime*(1.+seed.w*3.)+seed.x*40.; float fl=cos(uTime*(3.+seed.y*5.)+seed.z*30.);
          vec2 q=position.xy*s*vec2(1.,.4+.6*abs(fl)); mv.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*q; vC*=.65+.35*abs(fl);
          if(uW.w>3.5&&uMono<.5) vC*=.15+.85*clamp(abs(fract(floor(seed.w*6.)/6.+vec3(0.,.667,.333))*6.-3.)-1.,0.,1.); }
        else { if(uW.w>2.5&&uW.w<3.5){ float tw=.5+.5*sin(uTime*(1.5+seed.w*3.)+seed.x*60.); vA*=tw*tw; } mv.xy+=position.xy*s; }
        gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform float uA, uGlow, uDay; uniform vec4 uW; uniform vec3 uAmb, uKey; varying vec2 vQ; varying float vA; varying vec3 vC;
      void main(){ float a;
        if(uW.w>4.5){ float r=length(vQ); a=smoothstep(1.,.9,r)*(.1+pow(min(r,1.),4.))+smoothstep(.25,0.,length(vQ-vec2(-.35,.4)))*.8; } else if(uW.w>3.5) a=1.; else if(uW.w>1.5&&uW.w<2.5) a=smoothstep(1.,.8,length(vQ)); else if(uW.w>.5&&uW.w<1.5) a=min(1.,max(1.-abs(vQ.x),0.)*1.5)*(1.-abs(vQ.y)); else { a=max(1.-length(vQ),0.); a=min(1.,a*a*2.); }
        a*=vA*uA; if(a<.003) discard;
        if(uGlow>.5) gl_FragColor=vec4(vC*a*(1.+uDay),min(a*(1.+uDay),1.)*.6*uDay); else gl_FragColor=vec4(vC*(uAmb*1.5+uKey*.9)*a,a); }`,
  });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 15; m.userData.kind = kind;
  m.userData.dispose = () => { m.removeFromParent(); g.dispose(); mat.dispose(); };
  return m;
}
