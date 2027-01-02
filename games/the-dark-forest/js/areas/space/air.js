// The light that falls on smoke, dust and weather, and the weather itself.
import * as THREE from '../../gfx/three.js';
import { tex } from '../../gfx/assets.js';
import { U, noiseTexture } from '../../gfx/materials.js';
import { HEAT_GLSL } from './hull.js';

const LAMPS = 4;
export const AIR = {
  tVapour: { value: null }, tBurst: { value: null }, tFlame: { value: null }, uReady: { value: 0 },
  uKeyD: { value: new THREE.Vector3(0, 1, 0) }, uKey: { value: new THREE.Color(1, 1, 1) }, uSky: { value: new THREE.Color(0.3, 0.3, 0.3) }, uLow: { value: new THREE.Color(0.1, 0.1, 0.1) },
  uLP: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, 0, 0, 1)) }, uLC: { value: Array.from({ length: LAMPS }, () => new THREE.Color(0, 0, 0)) },
  uPix: { value: 0.002 }, uFloor: { value: 0.1 }, uExpI: { value: 1 },
};
let asked;
export function loadAir() {
  const o = { srgb: false, repeat: false };
  return asked ||= Promise.all([tex('space/vapour.webp', o), tex('space/fuel.webp', o), tex('space/flame.webp', o)])
    .then(([a, b, c]) => { AIR.tVapour.value = a; AIR.tBurst.value = b; AIR.tFlame.value = c; AIR.uReady.value = 1; }).catch(e => { asked = null; console.warn(e); });
}

export const AIR_GLSL = `uniform vec3 uKeyD,uKey,uSky,uLow; uniform vec4 uLP[${LAMPS}]; uniform vec3 uLC[${LAMPS}]; uniform float uFloor,uExpI;
vec3 lamps(vec3 p){ vec3 c=vec3(0.); for(int i=0;i<${LAMPS};i++){ vec3 L=uLP[i].xyz-p; float d=dot(L,L), r=uLP[i].w*uLP[i].w; if(d<r){ float w=1.-d/r; c+=uLC[i]*w*w/(d+1.); } } return c; }
${HEAT_GLSL}`;

const lum = c => c.r * 0.3 + c.g * 0.6 + c.b * 0.1;
const tmp = new THREE.Color(), near = [];
// Read the scene's light once a frame.
export function lightAir(R) {
  const env = R.env; if (!env) return;
  const o = env.o, E = env.E, k = (o.amb ?? 1) * (R.skyK ?? 1), cam = R.cam;
  AIR.uKeyD.value.copy(R.sunDir);
  AIR.uKey.value.copy(R.sun.color).multiplyScalar(R.sun.intensity / Math.PI * (o.noSky ? 0.4 : 1));
  const sky = AIR.uSky.value, low = AIR.uLow.value;
  if (E) { sky.setRGB((E[2][0] * 2 + E[0][0] + E[4][0]) / 4 * k, (E[2][1] * 2 + E[0][1] + E[4][1]) / 4 * k, (E[2][2] * 2 + E[0][2] + E[4][2]) / 4 * k); low.setRGB(E[3][0] * k, E[3][1] * k, E[3][2] * k); }
  else { sky.copy(R.hemi.color).multiplyScalar(0.3); low.copy(sky).multiplyScalar(0.4); }
  sky.add(tmp.copy(R.hemi.color).multiplyScalar(R.hemi.intensity / Math.PI)); low.add(tmp.copy(R.hemi.groundColor).multiplyScalar(R.hemi.intensity / Math.PI)).add(tmp.copy(U.uBounce.value).multiplyScalar(0.3));
  // never wholly black: callers chose their colours for an unlit sprite
  const exp = R.post?.grade?.uExp?.value || 1; AIR.uExpI.value = 1 / Math.max(0.5, Math.min(2.5, exp)); const fl = AIR.uFloor.value = (o.noSky ? 0.15 : 0.12) / exp;
  const l = lum(sky); if (l < fl) { const m = l > 1e-4 ? Math.min(fl / l, 12) : 0; if (m) sky.multiplyScalar(m); else sky.setRGB(fl, fl, fl); }
  if (lum(low) < fl * 0.4) low.lerp(sky, 0.5);
  AIR.uPix.value = 2 * Math.tan(cam.fov * Math.PI / 360) / Math.max(200, R.h || 720);
  near.length = 0;
  for (const f of R.flashes || []) if (f.life > 0) near.push({ l: f, k: f.life / f.max, d: -1 });
  for (const l of R.lights || []) { if ((l.k ?? 1) <= 0) continue; const d = l.pos.distanceToSquared(cam.position); if (d < 3600) near.push({ l, k: (l.k ?? 1) * (R.lampK ?? 1), d }); }
  if (R.spotOn) for (const s of R.spotList || []) if (!s.src?.off) near.push({ l: s, k: 0.5, d: s.pos.distanceToSquared(cam.position) });
  near.sort((a, b) => a.d - b.d);
  for (let i = 0; i < LAMPS; i++) {
    const n = near[i];
    if (!n) { AIR.uLC.value[i].setRGB(0, 0, 0); continue; }
    const l = n.l, fl2 = l.flicker ? 0.85 + 0.15 * Math.sin(R.time * 13 + l.pos.x) : 1;
    AIR.uLP.value[i].set(l.pos.x, l.pos.y, l.pos.z, Math.max(1, l.range || 10));
    AIR.uLC.value[i].set(l.color).multiplyScalar(Math.min(l.i * n.k * fl2, 400) * 0.12);
  }
}

// n, colour, width, height, fall, strength, shape, box
const KINDS = {
  rain: [7000, 0xb8c4d8, 0.005, 0.3, -16, 0.4, 0, 30], storm: [9000, 0xb8c4d8, 0.006, 0.4, -20, 0.42, 0, 30],
  snow: [6000, 0xffffff, 0.028, 0.028, -1.3, 1, 1, 26], ash: [2200, 0xa09890, 0.035, 0.035, -0.7, 0.85, 2, 26], petals: [700, 0xffc8d4, 0.045, 0.045, -0.8, 0.95, 3, 24],
  dust: [1400, 0xd0b090, 0.016, 0.016, 0.1, 0.6, 1, 30],
  embers: [1200, 0xff7020, 0.03, 0.03, 1.1, 5, 4, 28], motes: [600, 0xffe0a0, 0.022, 0.022, 0.1, 2, 5, 28], fireflies: [500, 0xc8ff70, 0.16, 0.16, 0.05, 5, 6, 36],
  bubbles: [600, 0xa0e0ff, 0.03, 0.03, 1.5, 1.2, 7, 80], data: [1200, 0x40c0ff, 0.05, 0.4, 6, 3, 0, 80], gossamer: [200, 0xa0e0ff, 0.09, 0.09, 0.1, 3, 5, 36],
};
// a second, far layer of drifting veils: count, size, strength
const VEILS = { rain: [10, 9, 0.05], storm: [14, 10, 0.08], snow: [10, 8, 0.05], ash: [10, 9, 0.06], dust: [14, 9, 0.1] };

export function makeWeather(kind, o, k) {
  const W = KINDS[kind]; if (!W) return null;
  const [n0, color, w, h, vy, I, shape, box] = W, veil = VEILS[kind] || [0, 0, 0];
  const n = Math.round(n0 * Math.max(0.3, k)), nv = Math.round(veil[0] * Math.max(0.4, k)), N = n + nv;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const S = Float32Array.from({ length: N * 4 }, Math.random); for (let i = 0; i < nv; i++) S[i * 4 + 3] += 2; // veils first, marked by w > 1
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(S, 4)); g.instanceCount = N;
  const glow = I > 1, wind = o.wind ?? (kind === 'storm' ? 6 : kind === 'dust' ? 5 : kind === 'rain' ? 1.5 : 0.6);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide, defines: { SHAPE: shape, GLOW: glow ? 1 : 0 },
    uniforms: { ...AIR, uTime: U.uTime, tNoise: { value: noiseTexture() }, uC: { value: new THREE.Color(o.color ?? color).multiplyScalar(glow ? I : 1) }, uA: { value: glow ? 1 : I },
      uS: { value: new THREE.Vector4(w, h, vy, box) }, uWind: { value: new THREE.Vector2(wind, wind * 0.4 + 0.2) }, uVeil: { value: new THREE.Vector2(veil[1], veil[2]) }, uPl: U.uPlayer },
    vertexShader: `attribute vec4 seed; uniform float uTime,uPix,uA; uniform vec4 uS; uniform vec2 uWind,uVeil; uniform vec3 uC,uPl; varying vec2 vUv; varying vec4 vC; varying vec2 vS;
      ${AIR_GLSL}
      void main(){ vUv=position.xy; float B=uS.w; bool veil=seed.w>1.5; float s=fract(seed.w), s2=fract(s*57.31+seed.x*13.7), s3=fract(s*91.17+seed.z*7.1);
        if(veil) B*=2.4;
        vec3 p=seed.xyz*B; float sp=.6+s*.8; float t=uTime;
        // gusts that roll through the field
        float gust=sin(t*.35+p.x*.08)*.5+sin(t*.83+p.z*.11)*.25;
        vec3 vel=vec3(uWind.x,uS.z,uWind.y)*sp;
        if(veil){ vel=vec3(uWind.x*1.5+.5,-.2,uWind.y*1.5); p+=vel*t; }
        else { p+=vel*t;
          #if SHAPE!=0
          float sw=SHAPE==6?1.6:SHAPE==4?.9:.5;
          p+=vec3(sin(t*(.5+s2)+s*30.),sin(t*(.4+s3)+s2*20.)*.5,cos(t*(.45+s3)+s3*30.))*sw*(.5+s2);
          p.xz+=uWind*gust*.4;
          #endif
        }
        p=cameraPosition+mod(p-cameraPosition+B*.5,B)-B*.5;
        #if SHAPE==6
        p.y=uPl.y+.3+seed.y*seed.y*3.5+sin(t*.5+s*20.)*.3;
        #endif
        vec3 tc=cameraPosition-p; float d=length(tc); tc/=max(d,1e-3);
        vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), Up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
        float a=(1.-smoothstep(B*.32,B*.5,d))*smoothstep(.4,1.6,d)*uA;
        float fwd=pow(max(dot(-tc,uKeyD),0.),6.);
        vec3 lit=uSky*1.6+uKey*(.5+fwd*1.5)+lamps(p)*1.5;
        vec3 w; vS=vec2(s,0.);
        if(veil){ vS.y=1.; w=p+(R*position.x*1.6+Up*position.y)*uVeil.x; vC=vec4(uC*(uSky*1.1+uKey*(.2+fwd*.5)),uVeil.y*(1.-smoothstep(B*.3,B*.5,d))*smoothstep(8.,20.,d)); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); return; }
        float sz=uS.x*(.5+s2), px=d*uPix, wd=max(sz,px*.9); a*=min(1.,sz/wd*(SHAPE==0?2.2:1.2));
        #if SHAPE==0
          vec3 ax=normalize(vel); vec3 sd=normalize(cross(ax,tc)+1e-5); w=p+ax*position.y*uS.y*(.6+.8*s3)+sd*position.x*wd;
        #elif SHAPE==2||SHAPE==3
          float an=t*(1.+s2*3.)+s*40., cs=cos(an), sn=sin(an), fl=cos(t*(2.+s3*4.)+s2*30.);
          vec2 q=mat2(cs,sn,-sn,cs)*vec2(position.x*(.25+.75*abs(fl)),position.y); w=p+(R*q.x+Up*q.y)*wd; lit*=.65+.5*abs(fl);
        #elif SHAPE==4
          vec3 ax=normalize(vel+vec3(cos(t*(.5+s2)+s*30.),0.,-sin(t*(.45+s3)+s3*30.))*.8); vec3 sd=normalize(cross(ax,tc)+1e-5);
          w=p+ax*position.y*wd*(1.5+s3*3.)+sd*position.x*wd;
        #else
          float blur=1.+max(0.,2.5-d)*.6; a/=blur*blur; w=p+(R*position.x+Up*position.y)*wd*blur;
        #endif
        vec3 c=uC;
        #if GLOW==1
          #if SHAPE==4
          float life=fract(t*(.15+s2*.2)+s3); c=blackbody(.75-life*.5)*uC.r*.35*(.6+.4*sin(t*9.+s*80.))*smoothstep(0.,.1,life);
          #elif SHAPE==6
          float ph=fract(t*(.12+s2*.15)+s3); a*=.15+.85*smoothstep(0.,.1,ph)*smoothstep(.6,.3,ph); c*=.6+.8*s;
          #else
          a*=.5+.5*sin(t*(1.+s2*2.)+s*50.); c*=.4+1.2*s3*s3;
          #endif
        #else
          c*=lit*(.75+.5*s3);
          #if SHAPE==0
          c=uC*(uSky*1.5+uKey*(.3+fwd*2.)+lamps(p)*3.+uFloor*.8)*(.5+s3);
          #endif
          #if SHAPE==3
          c=mix(uC,vec3(1.),s3*.5)*lit;
          #endif
        #endif
        vC=vec4(c,a); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `uniform sampler2D tNoise; uniform float uTime; varying vec2 vUv; varying vec4 vC; varying vec2 vS;
      void main(){ float r=length(vUv), a;
        if(vS.y>.5){ float n=texture2D(tNoise,vUv*vec2(.5,.3)+vS.x*7.+vec2(uTime*.02,0.)).r; a=max(1.-r,0.); a=a*a*smoothstep(.3,.8,n)*1.5; gl_FragColor=vec4(vC.rgb,a*vC.a); return; }
        #if SHAPE==0
        a=max(1.-abs(vUv.x),0.)*(1.-vUv.y*vUv.y);
        #elif SHAPE==2
        vec2 q=vUv; a=smoothstep(1.,.7,max(abs(q.x)*.9+q.y*.3,abs(q.y)+abs(q.x)*.4));
        #elif SHAPE==3
        vec2 q=vec2(vUv.x*1.25,vUv.y); q.x*=1.-q.y*.35; float e=length(q); a=smoothstep(1.,.8,e)*smoothstep(.0,.25,length(q-vec2(0.,1.05)));
        #elif SHAPE==4
        a=max(1.-r,0.); a*=a*1.5;
        #elif SHAPE==6
        a=(exp(-r*r*40.)*1.5+exp(-r*5.)*.2)*smoothstep(1.,.7,r);
        #elif SHAPE==7
        a=(exp(-abs(r-.8)*10.)*.8+exp(-dot(vUv-vec2(-.35,.35),vUv-vec2(-.35,.35))*30.)+ .08)*step(r,1.);
        #elif SHAPE==5
        a=max(1.-r,0.); a=a*a*1.6;
        #else
        a=smoothstep(1.,.4,r);
        #endif
        gl_FragColor=vec4(vC.rgb,clamp(a*vC.a,0.,1.)); }`,
  });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 15; return m;
}
