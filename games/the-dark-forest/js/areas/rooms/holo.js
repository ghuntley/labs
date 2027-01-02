// Floating interfaces, projected globes and the live screens of consoles.
import * as THREE from '../../gfx/three.js';
import { U, noiseTexture, unlit } from '../../gfx/materials.js';
import { tex } from '../../gfx/assets.js';
import { own } from '../../gfx/props.js';
import { glowMat, cu, beamMaterial } from '../../gfx/scenery.js';
import { smooth } from '../../util.js';
import { UI_GLSL } from './ui.js';

let earth = null;
export async function loadHolo(L) { if (L.extras.some(e => e.k === 'holo')) earth = await tex('tex/earth.webp', { clampV: true }); }

const VERT = 'varying vec2 vUv; varying vec3 vV; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vV=normalize((inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz-position); gl_Position=projectionMatrix*mv; }';

// A gently curved sheet of light with a smoked backing, so that it reads against bright walls too.
export function panel(v, e) {
  const bright = v.L.id === 'ward' || v.L.id === 'sphere', gain = bright ? 2.0 : 1.4;
  const g = new THREE.PlaneGeometry(e.w * 1.1, e.h * 1.1, 16, 1), p = g.attributes.position, bend = e.w * 3;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, bend - Math.sqrt(bend * bend - x * x)); }
  const c = new THREE.Color(e.color), hsl = c.getHSL({});
  const acc = hsl.h > 0.4 && hsl.h < 0.75 ? new THREE.Color(1, 0.62, 0.3) : new THREE.Color(1, 0.92, 0.8);
  const u = { uTime: U.uTime, uC: { value: c }, uC2: { value: acc }, uA: { value: gain }, uS: { value: new THREE.Vector2(e.w, e.h) }, uK: { value: new THREE.Vector3(e.kind || 0, (e.x * 3.1 + e.z * 1.7) % 10 + 10, 1) } };
  const m = own(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, transparent: true, depthWrite: false, side: THREE.DoubleSide, premultipliedAlpha: true,
    fragmentShader: UI_GLSL + `uniform float uTime,uA; uniform vec3 uC,uC2,uK; uniform vec2 uS; varying vec2 vUv; varying vec3 vV;
      void main(){ vec2 p=(vUv-.5)*uS*1.1; if(!gl_FrontFacing) p.x=-p.x; uAA=max(length(fwidth(p))*.7,.0008);
        vec3 V=normalize(vV); float open=uK.z; vec2 q=p/vec2(1.,max(open,.02));
        vec3 a=ui(q,uS,uK.x,uK.y,uTime);
        // a second, fainter layer sits behind the first
        vec2 b=q-V.xy/max(abs(V.z),.3)*.06;
        float d=sdBox(q,uS*.5,min(uS.x,uS.y)*.04), back=fl(sdBox(b,uS*.5,min(uS.x,uS.y)*.04));
        vec2 gr=abs(fract(b*8.)-.5)/8.; float grid=ln(min(gr.x,gr.y),.0015)*back*.12;
        float halo=exp(-max(d,0.)*28.)*(1.-a.z)*.25;
        float scan=.92+.08*sin(q.y*500.)*(1.-smoothstep(.002,.006,uAA));
        float sweep=exp(-abs(fract(vUv.y-uTime*.12+uK.y)-.5)*30.)*.08*a.z;
        float sheen=(1.-smoothstep(0.,.25,abs(vUv.x+vUv.y*.5-.6-V.x*.5)))*.05*a.z;
        vec3 col=(uC*(a.x*1.6+grid+halo+sweep+a.z*.06*(.5+vUv.y))+uC2*a.y*1.4)*scan+sheen;
        float alpha=clamp(a.z*.62+back*.15,0.,.85);
        gl_FragColor=vec4(col*uA,alpha*min(1.,uA)); }` }), v.root, 8);
  m.position.set(e.x, e.y, e.z); m.rotation.y = e.ry;
  (v.panels ||= []).push(m);
  const t = e.id && v.g.task(e.id); let age = t ? 0 : 1;
  return (dt, T) => {
    m.position.y = e.y + Math.sin(T * 0.8 + e.x) * 0.02;
    age = Math.min(1, age + dt * 1.5); u.uK.value.z = smooth(age);
    if (t) u.uA.value = gain * (t.done ? 1.5 : 1);
    if (v.g.fx.has('alert') && e.id === 'helm') { u.uC.value.set(0xff4030); u.uC2.value.set(0xffc0a0); }
  };
}

// A globe of light over a table: coastlines in points, meridians, orbits and a sweeping scan.
export function holo(v, e) {
  const g = new THREE.Group(); g.position.set(e.x, e.y, e.z); v.root.add(g);
  const r = e.r, c2 = e.color2 || 0xffa040;
  const globe = own(new THREE.SphereGeometry(r, 64, 32), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { ...cu(e.color, 1.2), uC2: { value: new THREE.Color(c2) }, uTime: U.uTime, tMap: { value: earth }, uHot: { value: e.color === 0xff9040 || e.color === 0xffb060 ? 1 : 0 }, tNoise: { value: noiseTexture() } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vUv=uv; vP=normalize(position); vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
    fragmentShader: UI_GLSL + `uniform float uTime,uA,uHot; uniform vec3 uC,uC2; uniform sampler2D tMap,tNoise; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      float land(vec2 uv){ vec3 t=texture2D(tMap,uv).rgb; return smoothstep(.75,1.05,max(t.r,t.g)/max(t.b,.004)); }
      void main(){ float f=abs(dot(normalize(vN),normalize(vV))); float side=gl_FrontFacing?1.:.18; uAA=.06;
        vec2 n=vec2(160.,80.); float row=floor(vUv.y*n.y); float cols=max(8.,floor(n.x*sin((row+.5)/n.y*3.1416)));
        vec2 gq=vec2(vUv.x*cols,vUv.y*n.y), cell=(floor(gq)+.5)/vec2(cols,n.y);
        float L=uHot>.5?smoothstep(.5,.62,texture2D(tNoise,cell*vec2(2.,1.)).r):land(cell);
        float dot_=1.-smoothstep(.2,.38,length(fract(gq)-.5));
        vec2 gg=vUv*vec2(24.,12.); uAA=max(fwidth(gg.y),.01); float grid=max(ln(fract(gg.x)-.5,.012),ln(fract(gg.y)-.5,.012));
        float scan=exp(-abs(fract(vUv.y-uTime*.15)-.5)*25.);
        vec3 col=uC*(dot_*(L*1.6+.06)+L*.12+grid*.3+pow(1.-f,4.)*.8+scan*(.08+L*.8));
        if(uHot>.5) col+=uC2*smoothstep(.6,.8,texture2D(tNoise,vUv*3.+uTime*.03).g)*.8*f;
        else { vec2 mk=vec2(.09,.85); float d=length((vUv-mk)*vec2(2.,1.)); col+=uC2*(exp(-d*60.)*2.+(1.-smoothstep(0.,.004,abs(d-fract(uTime*.5)*.08)))*(1.-fract(uTime*.5))*1.5); }
        gl_FragColor=vec4(col*side*uA,1.); }` }), g, 8);
  globe.rotation.z = 0.3;
  const rings = [0, 1, 2].map(i => {
    const o = own(new THREE.RingGeometry(r * 1.15, r * 1.6, 96, 1), glowMat(UI_GLSL + `uniform float uI, uRr; void main(){ vec2 p=vP.xy/uRr; float d=length(p); uAA=max(fwidth(d),.003); float a=atan(p.y,p.x)/6.2832;
      float k=ln(d-1.25-uI*.1,.006)*.6+arc(p,1.3+uI*.1,.014,fract(uTime*(.1+.05*uI)+uI*.3),.25)+ticks(p,1.36+uI*.1,60.,.02,.005)*.5*step(uI,.5);
      gl_FragColor=vec4(uC*k*uA,1.); }`, { ...cu(i === 1 ? c2 : e.color, 1.1), uI: { value: i }, uRr: { value: r } }), g, 8);
    o.rotation.set(Math.PI / 2 + (i - 1) * 0.5, i * 0.4, 0); return o;
  });
  const base = own(new THREE.CircleGeometry(r * 1.3, 64).rotateX(-Math.PI / 2), glowMat(UI_GLSL + `uniform float uRr; void main(){ vec2 p=vP.xz/uRr; float d=length(p); uAA=max(fwidth(d),.003);
    float k=ln(d-1.2,.01)+ln(d-.9,.006)*.6+ticks(rot(uTime*.2)*p,1.05,72.,.06,.006)*.7+exp(-d*2.)*.3; gl_FragColor=vec4(uC*k*uA,1.); }`, { ...cu(e.color, 1), uRr: { value: r } }), g, 8);
  base.position.y = -r * 1.15;
  const cone = own(new THREE.CylinderGeometry(r * 0.95, r * 0.5, r * 1.1, 32, 1, true), beamMaterial(e.color, 0.18), g, 8); cone.position.y = -r * 0.6; cone.rotation.x = Math.PI;
  v.sc.hooks.holo = g;
  return (dt, T) => { globe.rotation.y = T * 0.15; rings.forEach((o, i) => { o.rotation.z = T * (0.2 - i * 0.13); }); };
}

// Console screens: each quarter of the old atlas becomes a live instrument.
export async function screen() {
  const m = unlit('rooms_screen', `{ vec2 cell=floor(min(vQ,.999)*2.), f=vQ*2.-cell; float id=cell.x+cell.y*2.;
    // recover the true shape and place of this screen from how position runs with the coordinates
    vec3 dx=dFdx(vW), dy=dFdy(vW); vec2 tx=dFdx(vQ), ty=dFdy(vQ); float det=tx.x*ty.y-tx.y*ty.x; det=abs(det)<1e-12?1e-12:det;
    vec3 Tu=(dx*ty.y-dy*tx.y)/det, Tv=(dy*tx.x-dx*ty.x)/det;
    vec3 mid=vW+(Tu*(.5-f.x)+Tv*(.5-f.y))*.5;
    float seed=floor(mid.x*1.3+.5)+floor(mid.z*1.3+.5)*7.+floor(mid.y*2.+.5)*3.+id;
    vec2 S=vec2(clamp(length(Tu)/max(length(Tv),1e-4),.6,3.),1.); vec2 p=(f-.5)*S; uAA=max(length(fwidth(p))*.7,.001);
    float kind=id<.5?1.:id<1.5?5.:id<2.5?4.:(fract(seed*.37)<.5?3.:2.);
    vec3 a=ui(p,S*.94,kind,mod(abs(seed),17.),uTime);
    vec3 ink=id==1.?vec3(.35,1.,.55):id==3.?vec3(1.,.7,.3):vec3(.3,.7,1.);
    vec3 col=ink*(.05+.05*f.y)+ink*a.x*1.8+vec3(1.,.75,.4)*a.y*1.6;
    col*=.9+.1*sin(f.y*400.);
    diffuseColor.rgb=col*vColor.rgb*1.3; }`);
  const f0 = m.onBeforeCompile; m.onBeforeCompile = sh => { f0(sh); sh.fragmentShader = sh.fragmentShader.replace('varying vec2 vQ;', 'varying vec2 vQ;\n' + UI_GLSL); };
  return m;
}
