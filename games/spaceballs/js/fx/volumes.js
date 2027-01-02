// Shaped volumes of light and gas: beams, columns, shells, plumes and funnels. Meshes are pooled per kind.
import * as THREE from '../gfx/three.js';
import { COMMON } from '../gfx/glsl.js';
import { PREMUL } from './sprites.js';

// Tubes run along +Y from 0 to 1 with unit radius; uR gives the radius at each end.
const TUBE_V = `uniform vec4 uR; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vZ;
void main(){ vUv=uv; float t=position.y; float r=mix(uR.x,uR.y,pow(t,uR.z)); if(uR.w>0.) r*=sin(min(t*uR.w,1.)*1.5708)*.85+.15;
  vec3 p=vec3(position.x*r,t,position.z*r); vec4 mv=modelViewMatrix*vec4(p,1.);
  float slope=(uR.y-uR.x);
  vN=normalize(mat3(modelViewMatrix)*vec3(position.x,-slope/max(dot(modelMatrix[1].xyz,modelMatrix[1].xyz),1e-6),position.z)); vV=normalize(-mv.xyz); vZ=-mv.z; gl_Position=projectionMatrix*mv; }`;
const BALL_V = `varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vL; varying float vZ;
void main(){ vUv=uv; vL=position; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); vZ=-mv.z; gl_Position=projectionMatrix*mv; }`;
const HEAD = COMMON + `uniform sampler2D tNoise; uniform float uTime, uCover, uGain, uA, uSeed, uLen; uniform vec3 uC, uC2, uAmb, uKey; uniform vec4 uP;
varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vZ;
float facing(){ return abs(dot(normalize(vN),normalize(vV))); }
float nz(vec2 p){ return texture2D(tNoise,p).r; } float nz2(vec2 p){ return texture2D(tNoise,p).g; }
vec4 glowOut(vec3 c, float a){ a=max(a,0.)*uA*smoothstep(.1,1.,vZ); return vec4(c*a*uGain, sat(a)*uCover); }
`;

const KINDS = {
  // tractor beam: uP.x flow direction and speed
  tractor: [TUBE_V, `void main(){ float f=facing(), t=vUv.y, s=t*uLen;
    float body=pow(f,1.3); float core=pow(f,7.);
    float rings=smoothstep(.7,1.,sin((s*2.-uTime*uP.x)*3.14159)*.5+.5);
    float str=texture2D(tNoise,vec2(vUv.x*2.,s*.2-uTime*uP.x*.25+uSeed)).b;
    float ends=smoothstep(0.,.03,t)*smoothstep(1.,.93,t);
    vec3 c=uC*(body*.7+rings*body*.25+str*body*.6)+mix(uC,vec3(1.),.45)*core*.7;
    gl_FragColor=glowOut(c,ends); }`],
  // a plain cone of light in hazy air
  spot: [TUBE_V, `void main(){ float f=facing(), t=vUv.y;
    float dust=nz(vec2(vUv.x*2.+uSeed,t*.6-uTime*.03))*.6+nz2(vec2(vUv.x*5.,t*2.+uTime*.02))*.4;
    float a=pow(f,2.)*(1.-t*.75)*smoothstep(0.,.06,t)*smoothstep(1.,.8,t)*(.6+.8*dust);
    gl_FragColor=glowOut(uC,a); }`],
  // engine plume
  plume: [TUBE_V, `void main(){ float f=facing(), t=vUv.y;
    float n=nz(vec2(vUv.x*2.+uSeed,t*.8-uTime*4.)); float dia=.75+.25*sin(t*28.-uTime*10.);
    float a=pow(f,1.5)*pow(max(1.-t,0.),1.3)*(.75+.5*n)*smoothstep(0.,.04,t);
    vec3 c=mix(uC,mix(uC,vec3(1.),.7),pow(f,5.)*(1.-t))*mix(1.,dia,uP.x);
    gl_FragColor=glowOut(c,a*1.6); }`],
  // transporter column: fine golden filaments sliding around a body-shaped field
  column: [TUBE_V, `void main(){ float f=facing(), t=vUv.y;
    float rows=t*70.; float row=floor(rows); float h=hash12(vec2(row,uSeed)), h2=hash12(vec2(row,uSeed+3.));
    float x=fract(vUv.x*(1.+floor(h*4.))+uTime*(h-.5)*2.4+h*7.);
    float dash=smoothstep(0.,.08,x)*smoothstep(.15+h2*.4,.05,x)*smoothstep(.5,.1,abs(fract(rows)-.5))*step(.45,h2);
    float tw=.4+.6*sin(uTime*(8.+h*14.)+h*40.);
    float sw=(t-uP.x)*5.; float sweep=exp(-sw*sw);
    float shape=smoothstep(0.,.06,t)*smoothstep(1.,.88,t);
    float a=(dash*(.5+tw)*(.7+sweep*1.4)*(.35+.65*f)+sweep*.06*f)*shape;
    gl_FragColor=glowOut(mix(uC,vec3(1.),.2*tw)*1.8,a); }`],
  // swirling column of air. uP.x: +1 drawn toward t=0, -1 blown out. uP.y near fade, uP.z self light
  funnel: [TUBE_V, `void main(){ float f=facing(), t=vUv.y; float dir=uP.x;
    float along=t*clamp(uLen*1.5,1.,4.);
    vec2 p=vec2(vUv.x*2.+along*1.2+uTime*.5*dir, along*.8+uTime*.9*dir);
    vec3 n=texture2D(tNoise,p+uSeed).rgb; float n2=nz(vec2(vUv.x*4.+along*2.+uTime*.7*dir,along*.35+uTime*.6*dir)+uSeed);
    // fine streaks drawn out along the flow
    float st=nz(vec2(vUv.x*9.+along*1.5+uTime*.6*dir+n.r*.4,along*.12+uTime*.25*dir)+uSeed), st2=nz2(vec2(vUv.x*14.+along*2.+uTime*.8*dir,along*.2+uTime*.4*dir));
    float band=.5+.5*sin((vUv.x*3.+along*2.+uTime*1.2*dir+n.r)*6.2832);
    float d=smoothstep(.3,1.,n.r*.4+n.g*.15+n2*.3+band*.2+st*.3);
    d*=.55+.9*st*(.5+st2);
    float a=sat(d*smoothstep(0.,.85,f+(n.r-.5)*.3)*smoothstep(0.,.12,t)*smoothstep(1.,.8,t)*uA*smoothstep(.5,4.,vZ/max(uP.y,1.)));
    float side=.55+.45*dot(normalize(vN),vec3(.5,.6,.6));
    vec3 c=uC*(uAmb*1.1+uKey*.8*side+uP.z)*(.55+.5*n.g+.25*st);
    gl_FragColor=vec4(c*a,a); }`],
  // rising aura around a body
  aura: [TUBE_V, `void main(){ float f=facing(), t=vUv.y;
    vec3 n=texture2D(tNoise,vec2(vUv.x*2.+uSeed,t*.5-uTime*.35)).rgb; float n2=nz(vec2(vUv.x*3.,t*.9-uTime*.6));
    float a=smoothstep(.1,.6,f)*(1.-f*.6)*smoothstep(.4,.85,n.r*.6+n2*.4+n.b*.3)*(1.-t)*(1.-t*.5)*smoothstep(0.,.12,t)*smoothstep(1.,.6,t)*1.5;
    gl_FragColor=glowOut(uC,a); }`],
  // hologram projector cone
  holo: [TUBE_V, `void main(){ float f=facing(), t=vUv.y;
    float scan=.6+.4*sin(t*120.-uTime*6.); float rays=.5+nz(vec2(vUv.x*4.,uSeed+uTime*.05));
    float fl=.85+.15*step(.1,hash12(vec2(floor(uTime*15.),uSeed)));
    gl_FragColor=glowOut(uC,(.25+pow(1.-f,2.)*.6)*scan*rays*(1.-t*.8)*fl*smoothstep(0.,.05,t)); }`],
  // force shell. uP.xyz hit direction, uP.w hit age
  shield: [BALL_V, `varying vec3 vL; void main(){ float f=1.-facing(); vec3 l=normalize(vL);
    vec2 g=vec2(atan(l.z,l.x)*3.8197,l.y*7.); vec2 r=vec2(1.,1.732); vec2 h=r*.5; vec2 a=mod(g,r)-h, b=mod(g-h,r)-h; vec2 q=dot(a,a)<dot(b,b)?a:b;
    vec2 aq=abs(q); float e=max(dot(aq,normalize(r)),aq.x); float hex=smoothstep(.4,.5,e);
    vec2 id=g-q; float cellN=hash12(floor(id*2.+.5));
    float pulse=.5+.5*sin(uTime*2.+cellN*6.28+l.y*4.);
    float hit=0.; if(uP.w<1.){ float d=acos(clamp(dot(l,normalize(uP.xyz)),-1.,1.)); float hw=(d-uP.w*2.5)*5.; hit=exp(-hw*hw)*(1.-uP.w)+exp(-d*4.)*(1.-uP.w); }
    float k=pow(f,2.5)*1.3+hex*(.08+.5*f)*(.4+.6*pulse)+.03+hit*(.6+hex);
    gl_FragColor=glowOut(uC*(1.+hit),k); }`],
  // expanding blast shell
  shell: [BALL_V, `varying vec3 vL; void main(){ float f=1.-facing(); vec3 n=texture2D(tNoise,vUv*vec2(3.,1.5)+uSeed+uTime*.05).rgb;
    gl_FragColor=glowOut(uC,pow(f,4.)*smoothstep(.3,.9,n.r+n.g*.4)*1.5); }`],
};

function tubeGeo() { const g = new THREE.CylinderGeometry(1, 1, 1, 32, 12, true); g.translate(0, 0.5, 0); return g; }

export class Volumes {
  constructor(U, max) { this.U = U; this.max = max; this.free = {}; this.live = new Set(); this.group = new THREE.Group(); this.tube = tubeGeo(); this.ball = new THREE.SphereGeometry(1, 40, 24); }
  get(kind, color = 0xffffff) {
    const pool = this.free[kind] ||= [];
    let m = pool.pop();
    if (!m) {
      const [vs, fs] = KINDS[kind], U = v => ({ value: v });
      const mat = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: HEAD + fs, side: kind === 'shell' ? THREE.FrontSide : THREE.DoubleSide, ...PREMUL,
        uniforms: { ...this.U, uA: U(1), uSeed: U(0), uLen: U(1), uC: U(new THREE.Color()), uC2: U(new THREE.Color()), uP: U(new THREE.Vector4()), uR: U(new THREE.Vector4(1, 1, 1, 0)) } });
      m = new THREE.Mesh(vs === TUBE_V ? this.tube : this.ball, mat); m.frustumCulled = false; m.renderOrder = kind === 'funnel' ? 12 : 18; m.userData.kind = kind; m.u = mat.uniforms;
    }
    if (Array.isArray(color)) m.u.uC.value.setRGB(color[0], color[1], color[2]); else m.u.uC.value.set(color); m.u.uC2.value.copy(m.u.uC.value); m.u.uA.value = 1; m.u.uSeed.value = (this.n = (this.n || 0) + 0.37) % 1; m.u.uP.value.set(0, 0, 0, 9); m.u.uR.value.set(1, 1, 1, 0);
    m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1); m.visible = true;
    this.group.add(m); this.live.add(m); return m;
  }
  put(m) { if (!m || !this.live.delete(m)) return; this.group.remove(m); this.free[m.userData.kind].push(m); }
  clear() { for (const m of [...this.live]) this.put(m); }
  dispose() { this.clear(); for (const l of Object.values(this.free)) for (const m of l) m.material.dispose(); this.tube.dispose(); this.ball.dispose(); this.group.removeFromParent(); }
}

const UP = new THREE.Vector3(0, 1, 0), D = new THREE.Vector3();
// Stretch a tube from a to b with radii r0 and r1.
export function span(m, a, b, r0, r1, curve = 1, open = 0) {
  D.set(b.x - a.x, b.y - a.y, b.z - a.z); const len = D.length() || 1e-3;
  m.position.set(a.x, a.y, a.z); m.quaternion.setFromUnitVectors(UP, D.divideScalar(len)); m.scale.set(1, len, 1);
  m.u.uR.value.set(r0, r1, curve, open); m.u.uLen.value = len / Math.max(r0, r1, 1e-3) * 0.25;
  return len;
}
