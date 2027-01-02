// Worlds seen from orbit. Relief is ray-marched through a spherical shell, so
// mountains and towers stand out against space and shade their neighbours.
import * as THREE from './three.js';
import { tex, U, GLSL, ADD } from './core.js';
import { BRDF } from './pbr.js';

// relief: height of the shell as a share of the radius. sss: light scattered under ice, snow and cloud.
export const KINDS = {
  city: { a: 'trantor', m: 'trantor_m', mode: 0, metal: 1, atmo: [0.30, 0.50, 1.0], dens: 1.0, light: [1.0, 0.62, 0.3], glow: 2.2, relief: 0.010, bump: 1.0, sss: [0, 0, 0], alb: [.32, .31, .3] },
  terra: { a: 'terra', m: 'terra_m', mode: 0, atmo: [0.22, 0.45, 1.0], dens: 1.0, light: [1.0, 0.7, 0.4], glow: 1.5, relief: 0.008, bump: 0.8, sss: [.06, .06, .05], alb: [.2, .24, .26] },
  ocean: { a: 'ocean', m: 'ocean_m', mode: 0, atmo: [0.2, 0.48, 1.0], dens: 1.1, light: [1.0, 0.75, 0.45], glow: 2.0, relief: 0.007, bump: 0.8, sss: [.04, .06, .08], alb: [.14, .2, .3] },
  desert: { a: 'desert', m: 'misc_m', mode: 1, atmo: [0.9, 0.55, 0.35], dens: 0.5, light: [1, 0.7, 0.4], glow: 1.0, relief: 0.012, bump: 1.0, sss: [.12, .06, .03], alb: [.45, .28, .17] },
  ice: { a: 'ice', m: 'misc_m', mode: 1, atmo: [0.4, 0.65, 1.0], dens: 0.7, light: [0.7, 0.85, 1], glow: 1.0, relief: 0.010, bump: 0.9, sss: [.2, .4, .7], alb: [.6, .68, .78] },
  ember: { a: 'ember', m: 'misc_m', mode: 2, atmo: [1.0, 0.4, 0.2], dens: 0.6, light: [1, 0.35, 0.08], glow: 3.0, relief: 0.014, bump: 1.0, sss: [0, 0, 0], alb: [.2, .1, .07] },
  giant: { a: 'giant', m: 'misc_m', mode: 3, atmo: [0.8, 0.6, 0.45], dens: 0.6, light: [0, 0, 0], glow: 0, relief: 0, bump: 0, sss: [.5, .35, .25], alb: [.5, .4, .3] },
};

const VERT = `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const ATMO = `
uniform vec3 uC, uSunD, uRay; uniform float uR, uH, uDens;
vec2 sph(vec3 o, vec3 d, float r){ float b=dot(o,d), c=dot(o,o)-r*r, h=b*b-c; if(h<0.) return vec2(1e9,-1e9); h=sqrt(h); return vec2(-b-h,-b+h); }
vec3 scatter(vec3 ro, vec3 rd, float tmax, out vec3 trans){
  vec3 o=ro-uC; float Ra=uR*(1.+uH); vec2 t=sph(o,rd,Ra); trans=vec3(1.);
  t.x=max(t.x,0.); t.y=min(t.y,tmax); if(t.y<=t.x) return vec3(0.);
  float ds=(t.y-t.x)/float(STEPS); float H=uR*uH*.22;
  vec3 beta=uRay*(.55*uDens)/(H*4.);
  float od=0.; vec3 sum=vec3(0.), mie=vec3(0.);
  float mu=dot(rd,uSunD);
  for(int i=0;i<STEPS;i++){
    vec3 p=o+rd*(t.x+ds*(float(i)+.5)); float h=length(p)-uR; float d=exp(-max(h,0.)/H)*ds; od+=d;
    vec3 n=normalize(p); float cz=dot(n,uSunD);
    float l=H*exp(-max(h,0.)/H)/max(cz+.15,.04);
    float vis=smoothstep(-.25,.05,cz);
    vec3 tr=exp(-beta*(od+l))*vis; sum+=tr*d; mie+=tr*d*exp(-max(h,0.)/(H*.5));
  }
  trans=exp(-beta*od);
  float pr=.0597*(1.+mu*mu); float g=.76; float pm=.0796*(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5);
  return (sum*beta*pr+mie*beta.g*pm*.03)*16.;
}`;

const SURF = `${GLSL}${ATMO}${BRDF}
uniform sampler2D tA,tM,tS; uniform int uMode; uniform vec3 uLight,uSss,uFill; uniform float uGlow,uTime,uRuin,uCloud,uRel,uBump,uMetal,uTexW; uniform mat3 uRot; varying vec3 vW;
vec2 gX,gY; float gLod;
vec4 tx(sampler2D t, vec2 uv){ return textureGrad(t,uv,gX,gY); }
float hgt(vec3 p){ return textureLod(tS,equirect(normalize(p)),gLod).r; }
void main(){
  // work in the planet's own frame, in radii
  vec3 ro=uRot*((cameraPosition-uC)/uR), rd=normalize(uRot*(vW-uC)/uR-ro), L=uRot*uSunD;
  vec2 outer=sph(ro,rd,1.+uRel);
  vec3 p0=ro+rd*(outer.y<0.?-dot(ro,rd):outer.x);
  vec2 uv0=equirect(normalize(p0));
  gX=dFdx(uv0); gY=dFdy(uv0); gX.x-=floor(gX.x+.5); gY.x-=floor(gY.x+.5);
  gLod=max(0.,log2(max(max(length(gX),length(gY))*uTexW,1e-6))-.5);

  if(outer.y<0.) discard;
  float t=outer.x;
#if RELIEF>0
  if(uRel>0.){
    vec2 inner=sph(ro,rd,1.); bool core=inner.y>0.;
    float t1=core?inner.x:outer.y;
    // fewer steps looking straight down
    float graze=1.-max(dot(normalize(p0),-rd),0.);
    int n=int(mix(float(RELIEF)*.4,float(RELIEF),graze*graze));
    float dt=(t1-t)/float(n), ta=t, ga=uRel*(1.-hgt(p0)), tb=t, gb=ga; bool hit=ga<=0.;
    if(!hit) for(int i=1;i<=RELIEF;i++){
      if(i>n) break;
      tb=t+dt*float(i); vec3 q=ro+rd*tb; gb=length(q)-1.-uRel*hgt(q);
      if(gb<=0.){ hit=true; break; }
      ta=tb; ga=gb;
    }
    if(!hit&&!core) discard;
    if(hit&&tb>ta){
      for(int i=0;i<4;i++){ float m=.5*(ta+tb); vec3 q=ro+rd*m; float g=length(q)-1.-uRel*hgt(q); if(g>0.){ ta=m; ga=g; } else { tb=m; gb=g; } }
      t=mix(ta,tb,clamp(ga/max(ga-gb,1e-7),0.,1.));
    } else t=tb;
  }
#endif
  vec3 p=ro+rd*t, n=normalize(p); vec2 uv=equirect(n);
  vec2 cuv=uv+vec2(uTime*.0015,0.);
  vec3 alb=tx(tA,uv).rgb, m=tx(tM,uv).rgb; float cl=tx(tM,cuv).r*uCloud;
  float water=0., city=0.;
  if(uMode==0){ water=m.g; city=m.b; } else if(uMode==1){ city=m.g*.6; cl*=.8; } else if(uMode==2){ city=m.b; cl=0.; } else cl=0.;

  vec3 S=uMode==3?vec3(0.,1.,1.):tx(tS,uv).rgb;
  float rough=S.g, metal=uMetal*S.b, ao=uMetal>0.?mix(.6,1.,smoothstep(0.,.5,S.r)):S.b;
  vec3 east=normalize(vec3(-n.z,0.,n.x)+1e-6), north=cross(east,n);
  vec3 nb=n; float sh=1.;
  float ndl=dot(n,L);
  if(uRel>0.){
    // slopes from a softened level, so that eight-bit steps never show as terraces
    float lod=max(gLod+.5,uMetal>0.?.5:1.2), e=exp2(lod)/uTexW, cl_=max(length(n.xz),.2);
    vec2 ex=vec2(e,0.), ey=vec2(0.,e*2.);
    float hx=textureLod(tS,uv+ex,lod).r-textureLod(tS,uv-ex,lod).r, hy=textureLod(tS,uv+ey,lod).r-textureLod(tS,uv-ey,lod).r;
    vec2 g=vec2(hx/(2.*e*6.2832*cl_),hy/(4.*e*3.1416))*uRel*uBump*1.6;
    g*=min(1.,1.2/max(length(g),1e-4));
    nb=normalize(n-(east*g.x+north*g.y)*(1.-water));
  #if RELIEF>8
    if(ndl>-.05&&ndl<.7&&water<.9){
      float occ=0.; vec3 q=n*(1.+uRel*S.r+uRel*.03);
      for(int i=1;i<=6;i++){ float s=uRel*float(i*i)*.35; vec3 r=q+L*s; occ=max(occ,(1.+uRel*hgt(r)-length(r))/uRel); }
      sh=1.-smoothstep(.02,.35,occ)*.7;
    }
  #endif
  }
  float nd=dot(nb,L), d=max(nd,0.)*smoothstep(-.06,.12,ndl);
  vec3 sunT=mix(vec3(1.,.45,.2),vec3(1.,.97,.92),smoothstep(0.,.35,ndl))*5.4;
  // clouds float above the ground and throw their shadows along the sun's direction
  float csh=0.;
  if(uMode<2){ vec2 off=vec2(dot(L,east)*.5,dot(L,north))*.012/max(ndl+.3,.3); csh=tx(tM,cuv+off).r*uCloud; }
  vec3 V=-rd, Hh=normalize(L+V); float nv=max(dot(nb,V),1e-3), a=max(rough*rough,.02);
  vec3 f0=mix(vec3(.04),alb*1.6+.08,metal), F=F_Schlick(f0,max(dot(V,Hh),0.));
  if(water>0.) f0=mix(f0,vec3(.02),water);
  float gloss=max(max(water,metal),1.-smoothstep(.35,.7,rough));
  vec3 spec=min(D_GGX(max(dot(nb,Hh),0.),a)*V_Smith(nv,max(nd,1e-3),a)*F,vec3(8.))*gloss;
  vec3 c=(alb*(1.-metal*.6)/PI+spec)*d*sunT*sh*(1.-csh*.55)*mix(.6,1.,ao);
  // light carried through ice, snow, sea and deep air past the terminator
  c+=alb*uSss*sunT/PI*max(clamp((ndl+.25)/1.25,0.,1.)-max(ndl,0.),0.)*1.5;
  c+=alb*water*vec3(.02,.08,.1)*max(ndl+.2,0.);
  // sky light over the day side, and its sheen on water and metal
  float day=smoothstep(-.15,.4,ndl);
  c+=alb*uRay*.05*day*ao*uDens;
  vec2 eb=envBRDF(rough,nv); c+=(f0*eb.x+eb.y)*uRay*.3*day*(1.-csh*.5)*ao*max(water,metal*.6);
  c+=alb*uFill*ao;

  // cloud deck, lit softly through its depth
  float cd=clamp(ndl*.85+.15,0.,1.)*smoothstep(-.12,.1,ndl);
  float thick=uMode<2?tx(tM,cuv+vec2(.003,.003)).r:0.;
  vec3 cc=vec3(.8)*sunT/PI*cd*(1.05-.35*clamp(thick-cl,0.,1.))*(.75+.25*cl)+uRay*.03*day;
  cc+=sunT/PI*vec3(1.,.6,.4)*.08*smoothstep(-.15,.05,ndl)*smoothstep(.3,0.,ndl);
  c=mix(c,cc,cl*.78);

  float night=uMode==2?1.:smoothstep(.12,-.15,ndl);
  c+=uLight*city*city*uGlow*3.*night*(1.-cl*.7)*(1.-uRuin*.85)*(uMode==2?(.7+.3*sin(uTime+uv.x*80.)):1.);
  c=mix(c,c*vec3(.8,.6,.5),uRuin*.6);
  vec3 wd=normalize(vW-cameraPosition), tr; vec3 sc=scatter(cameraPosition,wd,t*uR,tr);
  gl_FragColor=vec4(c*tr+sc,0.);
}`;

export async function loadPlanet(kind, q, sun) {
  const K = KINDS[kind] || KINDS.terra;
  const wrap = t => { t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; return t; };
  const [A, M, S] = (await Promise.all([tex(K.a + '.webp', { aniso: 8 }), tex(K.m + '.webp', { srgb: false }), K.relief ? tex(K.a + '_s.webp', { srgb: false, aniso: 4 }) : tex(K.m + '.webp', { srgb: false })])).map(wrap);
  const rel = q.relief ? K.relief : 0;
  const u = { tA: U(A), tM: U(M), tS: U(S), uC: U(new THREE.Vector3()), uSunD: U(sun), uRay: U(new THREE.Vector3(...K.atmo)), uR: U(1), uH: U(0.035 + rel * 0.5), uDens: U(K.dens),
    uMode: U(K.mode), uLight: U(new THREE.Vector3(...K.light)), uGlow: U(K.glow), uTime: U(0), uRot: U(new THREE.Matrix3()), uRuin: U(0), uCloud: U(1),
    uRel: U(rel), uBump: U(K.bump), uMetal: U(K.metal || 0), uSss: U(new THREE.Vector3(...K.sss)), uFill: U(new THREE.Vector3(0.012, 0.013, 0.016)), uTexW: U(S.image.width) };
  const defines = { STEPS: q.atmo, RELIEF: rel ? q.relief : 0 };
  // The bounding mesh stands a little proud of the shell so that its facets never clip it.
  const pad = 1 + rel + 1.6 * (Math.PI / q.seg) ** 2 / 2 + 0.004;
  const surf = new THREE.Mesh(new THREE.SphereGeometry(pad, q.seg, q.seg / 2), new THREE.ShaderMaterial({ defines, uniforms: u, vertexShader: VERT, fragmentShader: SURF }));
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1.05 + rel, q.seg, q.seg / 2), new THREE.ShaderMaterial({ defines, uniforms: u, vertexShader: VERT, side: THREE.BackSide, ...ADD,
    fragmentShader: `${ATMO} uniform float uRel; varying vec3 vW; void main(){ vec3 rd=normalize(vW-cameraPosition); vec2 t=sph(cameraPosition-uC,rd,uR); if(t.x>0.&&t.x<1e8) discard; vec3 tr; gl_FragColor=vec4(scatter(cameraPosition,rd,1e9,tr),1.); }` }));
  const g = new THREE.Group(); g.add(surf, shell); shell.renderOrder = 2;
  g.userData = { u, K, spin: 0, tilt: new THREE.Matrix4().makeRotationZ(0.3) };
  return g;
}
