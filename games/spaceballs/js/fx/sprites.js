// Instanced sprites. Each batch is one draw call; sprites are written afresh every frame.
import * as THREE from '../gfx/three.js';
import { COMMON, FSQ_VERT } from '../gfx/glsl.js';

// Shapes drawn by the glow batch.
export const G = { glow: 0, dot: 1, spark: 2, glint: 3, ring: 4, fire: 5, flame: 6, burst: 7, flare: 8, orb: 9, halo: 10, bolt: 11, wisp: 12, disc: 13, corona: 14, wave: 15 };
// Shapes drawn by the soft batch.
export const S = { smoke: 0, wisp: 1, dust: 2, drop: 3, bubble: 4, blob: 5, flake: 6, toon: 7, shade: 8, ring: 9, ball: 10, splat: 11 };
// Orientation.
export const O = { face: 0, stretch: 1, flat: 2, axis: 3, up: 4, plane: 5 };

const VERT = `
float sat(float x){ return clamp(x,0.,1.); }
attribute vec4 iP; attribute vec4 iC; attribute vec4 iA; attribute vec4 iV; attribute vec4 iB;
uniform float uPx; uniform float uMinPx; uniform float uDay;
varying vec2 vQ; varying vec4 vC; varying vec4 vA; varying vec4 vB; varying float vRot; varying float vH;
void main(){
  vQ=position.xy; vC=iC; vA=iA; vB=iB; vRot=iA.x;
  float size=iP.w; float mode=iV.w; float asp=iA.z;
  float s=sin(iA.x), c=cos(iA.x); vec2 q=mat2(c,s,-s,c)*(position.xy*vec2(asp,1.));
  vec4 mv=viewMatrix*vec4(iP.xyz,1.);
  float z=max(-mv.z,.01);
  // never thinner than a pixel: widen and dim instead
  float minS=uMinPx*uPx*z;
  #ifdef GLOW
  if(iA.y>.5&&iA.y<2.5) minS*=1.+.7*uDay; // sparks and embers need body in sunlight
  #endif
  vH=1.;
  if(mode<.5){
    if(size<minS){ vC.a*=max(size/minS,.0);
      #ifdef GLOW
      vC.a=mix(vC.a,iC.a,.5*uDay);
      #endif
      size=minS; }
    #ifdef GLOW
    if(iA.y<.5||(iA.y>2.5&&iA.y<3.5)||(iA.y>6.5&&iA.y<7.5)){ float cap=z*.45; if(size>cap){ vC.a*=mix(1.,.6,sat((size-cap)/cap)); size=cap+(size-cap)*.25; } } // keep flashes near the lens in check
    #endif
    mv.xy+=q*size;
    #ifdef ICON
    // accents step in front of the head they belong to, keeping their place and size on screen
    if(iB.z>0.&&mv.z<0.){ float pull=max(iB.z,z*(1.-smoothstep(1.,3.,z))*.7); mv.xyz*=max(1.-pull/z,.25); }
    else mv.xyz-=normalize(mv.xyz)*min(iB.w,z*.5);
    #else
    mv.xyz-=normalize(mv.xyz)*min(iB.w,z*.5);
    #endif
  } else if(mode<1.5){
    vec3 v=(viewMatrix*vec4(iV.xyz,0.)).xyz; float L=length(v);
    vec3 ax=L>1e-5?v/L:vec3(0.,1.,0.);
    vec3 side=cross(ax,normalize(mv.xyz)); float sl=length(side); side=sl>1e-4?side/sl:vec3(1.,0.,0.);
    float w=size; if(w<minS){ vC.a*=max(w/minS,.15+.4*uDay); w=minS; }
    mv.xyz+=ax*position.y*max(L*.5,w)+side*position.x*w;
  } else if(mode<2.5){
    vec3 w=iP.xyz+vec3(q.x,0.,-q.y)*size; vH=0.; mv=viewMatrix*vec4(w,1.);
  } else if(mode<3.5){
    vec3 n=normalize(iV.xyz); vec3 t=normalize(cross(n,abs(n.y)<.95?vec3(0.,1.,0.):vec3(1.,0.,0.))); vec3 b=cross(n,t);
    mv=viewMatrix*vec4(iP.xyz+(t*q.x+b*q.y)*size,1.);
  } else if(mode<4.5){
    vec3 r=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0])+1e-5);
    vH=position.y*.5+.5;
    mv=viewMatrix*vec4(iP.xyz+r*position.x*size*asp+vec3(0.,vH*2.*size,0.),1.);
  } else { // tumbling card: iV.xyz is its facing
    vec3 n=normalize(iV.xyz); vec3 t=normalize(cross(n,abs(n.y)<.95?vec3(0.,1.,0.):vec3(1.,0.,0.))); vec3 b=cross(n,t);
    mv=viewMatrix*vec4(iP.xyz+(t*q.x+b*q.y)*size,1.);
    vH=abs(dot(n,normalize(cameraPosition-iP.xyz)));
  }
  gl_Position=projectionMatrix*mv;
}`;

const HEAD = COMMON + `
uniform sampler2D tNoise, tSmoke, tIcon; uniform float uTime, uCover, uDay, uGain, uHasSmoke;
uniform vec3 uAmb, uKey, uKeyV;
varying vec2 vQ; varying vec4 vC; varying vec4 vA; varying vec4 vB; varying float vRot; varying float vH;
vec3 cell(float i, vec2 q){ vec2 uv=clamp(q*.5+.5,.01,.99); vec2 o=vec2(mod(i,4.),1.-floor(i/4.)); return texture2D(tSmoke,(o+uv)*vec2(.25,.5)).rgb; }
// ember red through orange and yellow to white
vec3 fireRamp(float t){ t=max(t,0.);
  vec3 c=mix(vec3(.5,.04,.01),vec3(1.,.28,.04),smoothstep(0.,.4,t));
  c=mix(c,vec3(1.,.58,.16),smoothstep(.4,.9,t)); c=mix(c,vec3(1.,.88,.72),smoothstep(.9,1.5,t));
  return c*(t*t*2.2+t*.6); }
// the same in sunlight: soot in the folds and a deeper orange that holds against a bright backdrop
vec3 dayRamp(float t){ t=max(t,0.);
  vec3 c=mix(vec3(.03,.022,.018),vec3(.35,.05,.005),smoothstep(.1,.4,t));
  c=mix(c,vec3(1.3,.2,.005),smoothstep(.4,.7,t)); c=mix(c,vec3(2.6,.6,.02),smoothstep(.7,1.05,t));
  return mix(c,vec3(5.,2.,.3),smoothstep(1.05,1.6,t)); }
`;

// Output is premultiplied: rgb adds, alpha covers what lies behind.
const GLOW = HEAD + `
void main(){
  vec2 q=vQ; float r=length(q); float k=vA.y; float seed=vA.w; float a=0.; vec3 col=vC.rgb; float cover=uCover;
  if(k<.5){ a=max(1.-r,0.); a=a*a*(1.+2.*a*a*a);
    // a hot flash keeps a tight core and a long tail, where the plain falloff would burn out into a disc
    if(vB.x>0.) a=mix(a,(.12/(r*r+.04)-.115)*1.05*smoothstep(1.,.6,r),vB.x); }
  else if(k<1.5){ a=smoothstep(1.,.3,r); col=mix(col,vec3(max(col.r,max(col.g,col.b))),smoothstep(.6,0.,r)*.6*(1.-.7*uDay)); cover+=.5*uDay; }
  else if(k<2.5){ float x=1.-abs(q.x); float y=q.y*.5+.5; a=x*x*smoothstep(0.,.7,y)*smoothstep(1.,.85,y); col=mix(col,vec3(max(col.r,max(col.g,col.b))),x*x*y*.5*(1.-.6*uDay)); cover+=.5*uDay; }
  else if(k<3.5){ // four-point star glint
    vec2 p=abs(q); float sp=max(exp(-p.x*28.)*max(1.-p.y,0.),exp(-p.y*28.)*max(1.-p.x,0.));
    vec2 d=abs(vec2(q.x+q.y,q.x-q.y)*.7071); sp+=.35*max(exp(-d.x*30.)*max(1.-d.y*1.8,0.),exp(-d.y*30.)*max(1.-d.x*1.8,0.));
    a=sp*1.4+exp(-r*r*40.)*1.5+max(1.-r,0.)*max(1.-r,0.)*.25; }
  else if(k<4.5){ float w=max(vB.x,.02); float e=(r-(1.-w*2.))/w; a=exp(-e*e*1.5)*.8+(e<0.?exp(e*.4)*.18*vB.y:0.); a*=smoothstep(1.,.95,r); }
  else if(k<5.5){ // fireball: vB.x heat, vB.y erosion, vB.z 1 for the detailed cell, +2 for tinted fire, +4 for clean exhaust
    float det=mod(vB.z,2.); float day=vB.z>3.5?0.:uDay; float tinted=mod(vB.z,4.);
    vec3 nn=texture2D(tNoise,q*.4+seed*7.+vec2(0.,-uTime*.25)).rgb;
    vec2 wq=q+(nn.rg-.5)*.18;
    vec3 t=uHasSmoke>.5?cell(det>.5?7.:mod(floor(seed*4.),4.),wq):vec3(1.-r,.5,smoothstep(1.,.3,r));
    float d=sat((t.b-vB.y*.8+(nn.r-.5)*.5)*2.);
    float body=det>.5?t.r:sat(t.b*.6+(1.-r)*.5);
    float clot=det>.5?t.g:nn.g;
    float heat=max((body*.7+(clot-.5)*.9+(nn.b-.4)*.3)*vB.x*1.2,0.);
    col = tinted<1.5 ? fireRamp(heat)*vC.rgb : (vC.rgb*heat*heat*2.2+vC.rgb*heat*.4+vec3(max(heat-.75,0.)*2.5));
    if(day>0.&&tinted<1.5) col=mix(col,dayRamp((body*.75+(clot-.5)*1.3+(nn.b-.4)*.4)*min(vB.x,1.6)*1.05)*vC.rgb,day);
    a=d; cover=max(cover,.55+.4*day);
  }
  else if(k<6.5){ // tongue of flame
    float y=q.y*.5+.5; vec3 n=texture2D(tNoise,vec2(q.x*.25+seed*5.,y*.4-uTime*.9+seed)).rgb; float n2=texture2D(tNoise,vec2(q.x*.5+seed,y*.7-uTime*1.5)).r;
    float x=q.x+(n.r-.5)*1.3*y+(n2-.5)*.4*y; float w=pow(max(1.-y,0.),.7)*smoothstep(-.05,.3,y)*.8+.02;
    float f=sat(1.-abs(x)/w); f=sat(f*1.3-(y*.9)*(1.2-n.g)-max(n2-.45,0.)*y*1.5);
    float heat=f*(1.15-y*.75)*vB.x*(.8+.4*n.b);
    col = vB.z<1.5 ? fireRamp(heat)*vC.rgb : vC.rgb*heat*heat*2.2+vC.rgb*heat*.4+vec3(max(heat-.75,0.)*2.5);
    if(uDay>0.&&vB.z<1.5) col=mix(col,dayRamp(.4+heat*1.15)*vC.rgb,uDay);
    a=smoothstep(.02,.35,f)*smoothstep(1.,.8,abs(q.x)); cover=max(cover,.3+.5*uDay);
  }
  else if(k<7.5){ // spiky burst
    float an=atan(q.y,q.x)/6.2832+.5; float N=11.; float x=an*N+seed*7.; float id=mod(floor(x),N); float h=hash12(vec2(id,floor(seed*50.)));
    float tri=1.-abs(fract(x)-.5)*2.; float len=(.35+.6*h)*tri*tri+.2;
    a=smoothstep(len,len*.5,r)*1.1+exp(-r*r*14.); a*=smoothstep(1.,.85,r);
    col=mix(col,vec3(max(col.r,max(col.g,col.b))),exp(-r*r*14.)*.8); }
  else if(k<8.5){ a=exp(-abs(q.y)*9.)*pow(max(1.-abs(q.x),0.),2.)+exp(-dot(q*vec2(4.,1.),q*vec2(4.,1.))*8.)*.6; }
  else if(k<9.5){ a=smoothstep(1.,.82,r)*(.75+.25*(1.-r))+0.; col=mix(col,vec3(max(col.r,max(col.g,col.b))),smoothstep(.9,.1,r)*.7); }
  else if(k<10.5){ float e=smoothstep(1.,.92,r); a=e*(pow(min(r,1.),3.)*1.2+.08); }
  else if(k<11.5){ // energy bolt: white core in a coloured sheath, tapered at both ends
    float y=q.y*.5+.5; float w=max(smoothstep(0.,.6,y)*smoothstep(1.,.85,y),.08); float x=abs(q.x)/w;
    float core=smoothstep(.3,0.,x), sh=max(1.-x,0.);
    col=col*sh*sh*1.6+mix(col,vec3(max(col.r,max(col.g,col.b))),.6)*core*1.2; a=sat(sh*1.6)*smoothstep(0.,.15,y)*smoothstep(1.,.9,y); cover=max(cover,.6)*sh; }
  else if(k<12.5){ vec3 t=uHasSmoke>.5?cell(4.+floor(seed*2.),q):vec3(.5,.5,max(1.-r,0.)); a=t.b*1.3; }
  else if(k<13.5){ a=smoothstep(1.,.9,r); }
  else if(k<14.5){ // frayed corona of radial streaks around a blast
    float an=atan(q.y,q.x)/6.2832;
    float s1=texture2D(tNoise,vec2(an*2.+seed,seed)).r, s2=texture2D(tNoise,vec2(an*9.+seed*3.,r*.15-vB.x*.1+seed)).r, s3=texture2D(tNoise,q*.8+seed).g;
    float reach=.72+(s1-.5)*.25+(s2-.5)*.2; float f=smoothstep(reach,.3,r);
    a=f*f*(.6+s2*.6+s3*.4)*smoothstep(1.,.8,r); }
  else { // ragged pressure wave
    float an=atan(q.y,q.x)/6.2832; vec3 n=texture2D(tNoise,vec2(an*3.+seed,r*.3-vB.x*.2)).rgb; float fine=texture2D(tNoise,vec2(an*11.+seed*3.,r*.08+seed)).r;
    float w=max(vB.y,.03); float e=(r-(.85-w)+(n.r-.5)*.05)/w;
    a=(e>0.?exp(-e*e*2.):exp(e*.6))*(.6+.5*n.g)*(.7+.6*fine)*smoothstep(1.,.9,r)*smoothstep(.0,.3,r); }
  if(uDay>0.&&k>.5&&k<2.5){ // deepen sparks in sunlight so they hold their colour
    float m=max(max(col.r,max(col.g,col.b)),.001); vec3 h=col/m; float lo=min(h.r,min(h.g,h.b));
    h=(h-lo*.7)/(1.-lo*.7); h=h*h; col=mix(col,h*min(m,2.2),uDay); a=mix(a,sat(a*2.2),uDay); }
  a*=vC.a;
  if(a<.002) discard;
  gl_FragColor=vec4(col*a*uGain, sat(a)*cover);
}`;

const SOFT = HEAD + `
void main(){
  vec2 q=vQ; float r=length(q); float k=vA.y; float seed=vA.w; float a; vec3 col=vC.rgb; vec3 emit=vec3(0.);
  float s=sin(vRot), c=cos(vRot);
  if(k<2.5){
    float id = k<.5?floor(seed*3.999):k<1.5?4.+floor(seed*1.999):6.;
    vec3 t;
    if(uHasSmoke>.5) t=cell(id,q);
    else { float n=texture2D(tNoise,q*.3+seed*9.).r; t=vec3(.5+q.x*.3,.5+q.y*.3,smoothstep(1.,.2,r+(n-.5)*.8)); }
    // light the puff from the key, in the sprite's own frame
    vec2 L=vec2(c*uKeyV.x+s*uKeyV.y, -s*uKeyV.x+c*uKeyV.y);
    vec2 nxy=t.rg*2.-1.; vec3 N=normalize(vec3(nxy*1.3,sqrt(max(1.-dot(nxy,nxy),.1))));
    float lit=sat(dot(N,vec3(L,uKeyV.z))*.6+.4);
    lit+=sat(-uKeyV.z)*(1.-t.b)*.6; // thin edges glow when the light is behind
    float up=dot(nxy,vec2(s,c));
    float er=vB.y; a=sat((t.b-er)/(1.-er*.6)); a=a*a*(3.-2.*a)*.5+a*.5;
    vec3 amb=uAmb; float soft=k>1.5?.6:0.;
    if(uDay>0.){ // sunlight scatters through a cloud, so single billows read less like solid balls
      lit=mix(lit,.55+.3*(lit-.5)+.15*up,uDay*(.6+soft*.5)); amb=mix(uAmb,vec3(luma(uAmb))*vec3(1.06,1.,.94),.85*uDay);
      a=mix(a,a*(.55+.45*t.b),uDay); }
    col*=amb*(.85+.35*up)+uKey*lit;
    if(vB.x>.001) emit=fireRamp(vB.x*(.3+t.b*.7))*vB.x;
    if(vB.z>0.) emit+=vC.rgb*vB.z;
  }
  else if(k<3.5){ a=smoothstep(1.,.6,r); emit=vC.rgb*vB.z; col*=uAmb+uKey*.7; emit+=(uAmb+uKey)*smoothstep(.35,0.,length(q-vec2(-.3,.35)))*.8; }
  else if(k<4.5){ a=smoothstep(1.,.9,r)*(.12+pow(min(r,1.),4.)*.8); col*=uAmb+uKey; emit=(uAmb+uKey)*smoothstep(.25,0.,length(q-vec2(-.4,.4))); a=max(a,smoothstep(.25,0.,length(q-vec2(-.4,.4)))); }
  else if(k<5.5){ // glossy glob; vB.x how lumpy, vB.y gloss
    vec3 n=texture2D(tNoise,q*.3+seed*5.).rgb; float rr=r+(n.r-.5)*.9*vB.x+(n.g-.5)*.3*vB.x; a=smoothstep(.82,.74,rr)*smoothstep(1.,.9,r);
    vec2 sq=vec2(c*q.x-s*q.y,s*q.x+c*q.y);
    vec3 N=normalize(vec3(sq+(n.gr-.5)*1.6*vB.x,sqrt(max(1.-r*r,.08))));
    col*=(uAmb+uKey*sat(dot(N,uKeyV)*.6+.4))*(.7+.6*n.g)*(1.-.35*vB.x*smoothstep(.5,.8,rr));
    vec3 H=normalize(vec3(-.4,.6,.7)); emit=(uAmb*.5+uKey)*pow(sat(dot(N,H)),60.)*.7*vB.y+vC.rgb*vB.z; }
  else if(k<6.5){ vec2 e=abs(q); a=step(max(e.x,e.y),.98); col*=(uAmb+uKey*(.35+.65*vH)); if(vB.x>.5){ a*=.75+.25*step(.3,fract(q.y*4.+.1)*step(e.x,.7)+step(.7,e.x)); } emit=vC.rgb*vB.z; }
  else if(k<7.5){ // cartoon puff: crisp lobes, two tones
    float d=1.; for(int i=0;i<5;i++){ float fi=float(i); float an=fi*1.2566+seed*6.; vec2 o=vec2(cos(an),sin(an))*.42; d=min(d,length(q-o)-(.4+.1*sin(fi*7.+seed*20.))); }
    d=min(d,r-.5)+vB.y*.3;
    a=smoothstep(.02,-.02,d);
    vec2 sq=vec2(c*q.x-s*q.y,s*q.x+c*q.y);
    float tone=smoothstep(-.25,-.15,sq.y-sq.x*.4+(d)*.8);
    vec3 li=uAmb*1.1+uKey*.8; float lum=dot(li,vec3(.3,.59,.11)); li=mix(vec3(lum),li,.45); // cartoons keep their own colour
    col*=max(li,vec3(vB.x))*mix(.72,1.05,tone); col*=mix(.55,1.,smoothstep(-.01,-.07,d)); emit=vC.rgb*vB.z; }
  else if(k<8.5){ a=max(1.-r,0.); a*=a; }
  else if(k<9.5){ float an=atan(q.y,q.x)*.6+seed; float n=texture2D(tNoise,vec2(an,r*.5-vB.x)).r; float n2=texture2D(tNoise,vec2(an*3.,r*1.2-vB.x)).g; a=smoothstep(.25,0.,abs(r-.72)+(n-.5)*.3+(n2-.5)*.12)*step(r,1.)*mix(1.,.4+.9*n2,uDay); vec3 li=uAmb+uKey*.7; col*=mix(li,vec3(luma(li))*vec3(1.08,1.,.9),.8*uDay); }
  else if(k>10.5){ // a burst of goo: fingers thrown outward, breaking up as vB.y grows
    float an=atan(q.y,q.x)/6.2832; float ray=texture2D(tNoise,vec2(an*2.+seed*3.,seed)).r, ray2=texture2D(tNoise,vec2(an*5.+seed,seed+.4)).r;
    vec3 n=texture2D(tNoise,q*.7+seed*5.).rgb; vec3 n2=texture2D(tNoise,q*2.1+seed).rgb;
    float edge=min(.95,.3+(ray-.35)*1.1+max(ray2-.55,0.)*1.2)+(n.r-.5)*.2;
    float m=edge-r; float drop=smoothstep(.62,.66,n2.g)*smoothstep(.95,.5,r)*step(.4,n.g);
    a=max(smoothstep(0.,.03,m-vB.y*(.25+n.g*.6)),drop*(1.-vB.y));
    vec2 sq=vec2(c*q.x-s*q.y,s*q.x+c*q.y); vec3 N=normalize(vec3(sq*.6+(n.rg-.5)*2.2+(n2.rg-.5)*1.2,.8));
    col*=(uAmb+uKey*sat(dot(N,uKeyV)*.6+.4))*(.55+.8*n2.g)*mix(.6,1.,smoothstep(0.,.15,m));
    emit=(uAmb*.5+uKey)*pow(sat(dot(N,normalize(vec3(-.4,.6,.7)))),50.)*.6+vC.rgb*vB.z; }
  else { a=smoothstep(1.,.85,r); vec3 N=normalize(vec3(q,sqrt(max(1.-r*r,.05)))); col*=uAmb+uKey*sat(dot(N,uKeyV)*.7+.3); emit=vC.rgb*vB.z; }
  a*=vC.a;
  if(a<.003) discard;
  gl_FragColor=vec4((col+emit)*a,a);
}`;

const ICON = HEAD + `
void main(){
  float i=vA.y; vec2 uv=clamp(vQ*.5+.5,.004,.996); vec2 o=vec2(mod(i,8.),3.-floor(i/8.));
  vec4 t=texture2D(tIcon,(o+uv)*vec2(.125,.25));
  float a=t.a*vC.a; if(a<.01) discard;
  vec3 c=t.rgb*vC.rgb*uGain;
  if(vB.x>0.) c=mix(c,t.rgb*vC.rgb*(uAmb+uKey*(.4+.6*vH)),vB.x); // loose matter takes some of the scene's light
  gl_FragColor=vec4(c*a,a);
}`;

export function shared(noise) {
  const U = v => ({ value: v });
  return { tNoise: U(noise), tSmoke: U(null), tIcon: U(null), uTime: U(0), uCover: U(0), uDay: U(0), uGain: U(1), uHasSmoke: U(0), uPx: U(0.001), uAmb: U(new THREE.Color(0.3, 0.3, 0.3)), uKey: U(new THREE.Color(1, 1, 1)), uKeyV: U(new THREE.Vector3(0, 1, 0)) };
}

// The scene's alpha keeps how much of the background still shows, so that post effects spare what effects cover.
export const PREMUL = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };
export const KEEP = { ...PREMUL, blendDstAlpha: THREE.OneFactor };
// Sets that alpha back to 1 just before effects are drawn.
export function veilReset() {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: FSQ_VERT, fragmentShader: 'void main(){ gl_FragColor=vec4(0.,0.,0.,1.); }', transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor }));
  m.frustumCulled = false; m.renderOrder = 9; m.visible = false; m.userData.reactive = 0; return m;
}

export class Batch {
  constructor(kind, max, U, order) {
    this.max = max; this.n = 0; this.kind = kind;
    const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.attrs = ['iP', 'iC', 'iA', 'iV', 'iB'].map(n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; });
    [this.P, this.C, this.A, this.V, this.B] = this.attrs.map(a => a.array);
    g.instanceCount = 0;
    this.u = { ...U, uMinPx: { value: kind === 'glow' ? 1.3 : kind === 'icon' ? 2 : 0.9 } };
    if (kind === 'icon') this.u.uGain = { value: 1 };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: kind === 'glow' ? GLOW : kind === 'soft' ? SOFT : ICON, uniforms: this.u, side: THREE.DoubleSide, defines: kind === 'glow' ? { GLOW: 1 } : kind === 'icon' ? { ICON: 1 } : {}, ...PREMUL }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
  }
  // Returns the float offset of a fresh sprite, or -1 when full.
  push(x, y, z, size, r, g, b, a, shape, rot = 0, asp = 1, seed = 0, mode = 0, vx = 0, vy = 0, vz = 0, b0 = 0, b1 = 0, b2 = 0, b3 = 0) {
    if (this.n >= this.max) return -1;
    const o = this.n++ * 4, P = this.P, C = this.C, A = this.A, V = this.V, B = this.B;
    P[o] = x; P[o + 1] = y; P[o + 2] = z; P[o + 3] = size;
    C[o] = r; C[o + 1] = g; C[o + 2] = b; C[o + 3] = a;
    A[o] = rot; A[o + 1] = shape; A[o + 2] = asp; A[o + 3] = seed;
    V[o] = vx; V[o + 1] = vy; V[o + 2] = vz; V[o + 3] = mode;
    B[o] = b0; B[o + 1] = b1; B[o + 2] = b2; B[o + 3] = b3;
    return o;
  }
  flush() {
    this.g.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.n) for (const a of this.attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; }
    this.n = 0;
  }
  dispose() { this.mesh.removeFromParent(); this.g.dispose(); this.mesh.material.dispose(); }
}
