// Skinned, facially animated people. Skeletons and clips come from
// tests/electric-sheep/art/cast.py; faces are driven procedurally here.
import * as THREE from './three.js';
import { COMMON, LIGHT, POM } from './glsl.js';
import { SURFACE } from './surface.js';
import { pack, tex, cached, forget, evict } from './assets.js';
import { smooth, lids, lashes, grip } from './smooth.js';

const NB = 22;
export const B = { pelvis: 0, spine: 1, spine1: 2, chest: 3, neck: 4, head: 5, lClav: 6, lArm: 7, lFore: 8, lHand: 9, rClav: 10, rArm: 11, rFore: 12, rHand: 13 };
export const BONE = B;

const VERT = /* glsl */`
in vec4 bi; in vec4 bw; in vec2 mask;
uniform mat4 uBones[${NB}];
out vec3 vP; out vec3 vN; out vec2 vUv; out vec2 vM; out vec3 vR;
void main(){
  mat4 m=uBones[int(bi.x)]*bw.x+uBones[int(bi.y)]*bw.y+uBones[int(bi.z)]*bw.z+uBones[int(bi.w)]*bw.w;
  vec4 w=modelMatrix*m*vec4(position,1.);
  vP=w.xyz; vN=normalize(mat3(modelMatrix)*mat3(m)*normal); vUv=uv; vM=mask; vR=position;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

// Hair is shaded as one soft mass around the skull, so single cards do not flicker between light and dark.
const HAIR_V = VERT.replace('out vec3 vP;','uniform vec4 uLid; out vec3 vO; out vec3 vP;').replace('vUv=uv;','vO=mat3(modelMatrix)*mat3(m)*normalize(vec3(position.x,max(position.y-uLid.y,-.03)+.02,position.z-uLid.z+.08)); vUv=uv;');

const FRAG_HEAD = /* glsl */`
precision highp float;
${COMMON}
${LIGHT}
${SURFACE}
in vec3 vP; in vec3 vN; in vec2 vUv; in vec2 vM; in vec3 vR;
uniform sampler2D tCol, tNrm, tMask, tPore;
uniform vec4 uFace;   // blush, pallor, sweat, tension
uniform vec4 uTint;   // rgb multiplier, desaturate
uniform vec4 uFx;     // flash, xray, fade, time
uniform vec4 uBeam;   // xyz beam target, w strength
uniform vec3 uBeamO;
uniform vec4 uStripe; uniform float uHand; uniform float uNeck; uniform vec4 uLid;
out vec4 o;

vec3 finish(vec3 c, vec3 n, vec3 v){
  if(uFx.y>0.){ // x-ray glimpse of the machine inside
    float rim=pow(1.-sat(dot(n,v)),2.5);
    vec3 g=abs(fract(vR*60.)-.5); float grid=smoothstep(.45,.5,max(g.x,max(g.y,g.z)));
    float scan=.7+.3*sin(vR.y*400.-uFx.w*20.), sweep=exp(-pow((fract(vR.y*.8-uFx.w*.9)-.5)*14.,2.));
    vec3 x=vec3(.15,.75,1.)*(rim*2.2*scan+grid*.35+sweep*.5+.03)+c*vec3(.1,.4,.6)*.5;
    c=mix(c,x,uFx.y);
  }
  if(uFx.x>0.) c=c*(1.+uFx.x)+vec3(1.,.3,.12)*uFx.x*(.05+1.4*pow(1.-sat(dot(n,v)),2.));
  return applyFog(c,vP);
}
`;

const SKIN = FRAG_HEAD + /* glsl */`
void main(){
  vec3 alb=texture(tCol,vUv).rgb;
  vec3 mk=texture(tMask,vUv).rgb;
  float skin=mk.g, inner=mk.b;
  vec3 gN=normalize(vN); vec3 v=normalize(cameraPosition-vP);
  vec3 tn=texture(tNrm,vUv).xyz*2.-1.; tn.xy*=.8;
#ifdef DETAIL
  vec3 pore=texture(tPore,vUv*26.).xyz*2.-1., pore2=texture(tPore,vUv.yx*17.+.37).xyz*2.-1.;
  tn.xy+=(pore.xy+pore2.yx)*.11*skin*(.4+vnoise(vUv*90.));
#endif
  vec3 n=perturb(gN,vP,vUv,normalize(tn));
  vec3 nSoft=normalize(mix(gN,n,.35));
  // capillary response and pallor
  float bl=vM.x*uFace.x*skin;
  alb=mix(alb, alb*vec3(1.12,.62,.6), sat(bl)*.85);
  float l=luma(alb);
  alb=mix(alb,vec3(l),.1*skin);
  alb=mix(alb, vec3(l)*vec3(.95,1.,1.08)*1.08, uFace.y*skin*.55);
  alb*=uTint.rgb; alb=mix(alb,vec3(luma(alb)),uTint.a);
  float rough=mix(mix(.75,mk.r,skin),.36,uFace.z*skin);
  rough=clamp(rough+(texture(tWear,vUv*3.).r-.5)*.12,.1,1.); // uneven sheen
  float ao=mix(.25,1.,vM.y); ao*=mix(1.,.35,inner);
  float nv=clamp(dot(n,v),1e-3,1.);
  // below the jaw the mesh is coarse and the collar crowds it, so shadows there are kept faint
  float neck=(1.-smoothstep(uNeck-.06,uNeck,vR.y));
  float sh=mix(shadowAt(vP,gN*(1.5+neck*4.)),1.,.25+neck*.5);
  vec3 c=vec3(0.);
  vec3 wrap=mix(vec3(.12),vec3(.42,.24,.18),skin);
  for(int i=0;i<NL;i++){ if(i>=uLN) break; vec3 L; vec3 lc=lightAt(i,vP,L);
    float s=i==0?sh:1.;
    vec3 nl=vec3(dot(nSoft,L),dot(mix(nSoft,n,.5),L),dot(n,L));
    vec3 wr=i==1?wrap*.3:wrap;
    if(i==1) lc*=mix(1.,.3,smoothstep(-.07,-.02,vR.z-uLid.z)); // keep the rim off the front of the face
    vec3 d=clamp((nl+wr)/(1.+wr),0.,1.); d=d*d*(3.-2.*d)*.35+d*.65;
    vec3 ss=mix(vec3(s),vec3(s)+vec3(.3,.12,.06)*s*(1.-s)*1.5,skin);
    vec3 dif=alb*d*ss/PI;
    // light bleeding through thin tissue
    dif+=alb*vec3(.5,.15,.08)*pow(sat(dot(v,-L)),4.)*.08*skin;
    dif+=alb*sssAt(gN,v,L,vec3(1.,.3,.18))*.025*skin;
    float r=max(rough,uLCol[i].w);
    vec3 f0=vec3(.028);
    vec3 sp=(specGGX(n,v,L,max(r,.5),f0)*(i==1?.15:.4)+specGGX(n,v,L,max(r*.8,.42),f0)*(.06+uFace.z*.5))*s*mix(.4,1.,skin);
    c+=lc*(dif+sp)*mix(1.,ao,.5);
  }
  vec3 amb=shIrr(nSoft)+bounceAt(vP,nSoft);
  c+=alb*amb*ao;
  c+=envAt(reflect(-v,n),rough)*envBRDF(vec3(.028),rough,nv)*ao*(.7+uFace.z);
  // peach fuzz sheen
  c+=amb*pow(1.-nv,4.)*.12*skin*ao;
  c+=rimAt(nSoft,v)*ao*.35;
  if(uBeam.w>0.){
    vec3 bd=normalize(uBeam.xyz-uBeamO);
    float rr=length(vP-uBeam.xyz);
    c+=alb*vec3(1.,.95,.85)*(1.-smoothstep(.01,.026,rr))*(.4+.6*sat(-dot(gN,bd)+.3))*uBeam.w*.3;
  }
  o=vec4(finish(c,n,v),1.);
}`;

const CLOTH = FRAG_HEAD + /* glsl */`
vec2 gDx, gDy; const float WEAVE=46.;
float pomH(vec2 uv){ return textureGrad(tGrain,uv*WEAVE,gDx*WEAVE,gDy*WEAVE).b; }
${POM}
void main(){
  vec3 gN=normalize(vN); vec3 v=normalize(cameraPosition-vP);
  gDx=dFdx(vUv); gDy=dFdy(vUv);
  vec3 gu, gv; uvFrame(vP,gN,vUv,gu,gv);
  // the weave stands off the cloth and frays its outline
  float px=length(fwidth(vP)), D=.0022*smoothstep(.5,2.,.0022/px);
  float isHand=step(.42,abs(vR.x))*uHand;
  D*=1.-isHand;
  Pom pm=Pom(vUv,0.,0.,true);
  if(D>0.){ pm=pomMarch(vUv,-vec2(dot(gu,v),dot(gv,v)),dot(gN,v),D,.07,1e9); if(!pm.hit) discard; }
  vec2 uv=pm.uv;
  vec3 alb=textureGrad(tCol,uv,gDx,gDy).rgb;
  vec3 t=textureGrad(tNrm,uv,gDx,gDy).rgb;
  vec3 tn=vec3(t.xy*2.-1.,0.);
  vec3 wv=textureGrad(tGrain,uv*WEAVE,gDx*WEAVE,gDy*WEAVE).rgb;
  float l=luma(alb);
  // keep hands out of costume tints
  float hand=smoothstep(.03,.08,alb.r-alb.b)*uHand*step(.42,abs(vR.x));
  float cloth=1.-hand;
  tn.xy+=(wv.xy*2.-1.)*.35*cloth*smoothstep(.3,.6,t.b);
  tn.z=sqrt(max(1.-dot(tn.xy,tn.xy),.05));
  vec3 n=perturb(gN,vP,uv,tn);
  vec3 col=alb*uTint.rgb; col=mix(col,vec3(luma(col)),uTint.a);
  if(uStripe.a>0.){ float s=step(.5,fract((vR.x+vR.z*.3)*uStripe.a)); col=mix(col,uStripe.rgb*(.3+l*2.5),s*.8); }
  alb=mix(col,alb,hand);
  // wear: creases pale along their ridges, dust settles toward the hem
  vec3 wr=texture(tWear,vR.xy*2.3+vR.z).rgb;
  float ridge=sat(length(t.xy*2.-1.)*2.2)*cloth;
  alb=mix(alb,alb*1.25+.012,ridge*.35*(.5+wr.r));
  alb=mix(alb,vec3(.28,.24,.2),(1.-smoothstep(.05,.6,vR.y+(wr.b-.5)*.4))*.3*cloth);
  alb*=mix(1.,.9+.2*wv.b,cloth*.6);
  float rough=clamp(t.b+(wr.r-.5)*.15,.1,1.); float ao=mix(.3,1.,vM.y)*mix(1.,.85,pm.z);
  float nv=clamp(dot(n,v),1e-3,1.);
  // clothing is coarsely meshed: look up its shadow well off the surface to avoid acne
  float sh=shadowAt(vP+(uLPos[0].w>0.?normalize(uLPos[0].xyz-vP):uLPos[0].xyz)*.03,gN*6.);
  vec3 c=vec3(0.);
  for(int i=0;i<NL;i++){ if(i>=uLN) break; vec3 L; vec3 lc=lightAt(i,vP,L); if(i==0) lc*=mix(sh,1.,.35);
    float nl=sat((dot(n,L)+.15)/1.15);
    c+=lc*(alb*nl/PI*(1.+pow(1.-nv,3.)*1.5)+specGGX(n,v,L,max(rough,uLCol[i].w),vec3(.04)));
    c+=lc*alb*sssAt(gN,v,L,vec3(1.,.4,.25))*hand*.1;
  }
  vec3 amb=shIrr(n)+bounceAt(vP,n);
  c+=alb*amb*ao*(1.+pow(1.-nv,3.))+envAt(reflect(-v,n),rough)*envBRDF(vec3(.04),rough,nv)*ao;
  c+=rimAt(n,v)*ao*(.25+luma(alb)*1.5);
  o=vec4(finish(c,n,v),1.);
}`;

const HAIR = FRAG_HEAD + /* glsl */`
uniform float uPass; in vec3 vO;
void main(){
  vec4 t=texture(tCol,vUv);
  vec3 le=(vec3(abs(vR.x),vR.yz)-uLid.xyz)/uLid.w;
  if(length(le)<1.7&&le.y<-.12) t.a*=.55;
#ifdef A2C
  float a=sat((t.a-.3)/max(fwidth(t.a)*1.5,.12)+.5); if(a<.02) discard;
#else
  float a=t.a;
  if(uPass<.5){ if(a<.6) discard; a=1.; } else { if(a>=.6||a<.03) discard; }
#endif
  vec3 alb=t.rgb*uTint.rgb; alb=mix(alb,vec3(luma(alb)),uTint.a);
  vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n;
  vec3 v=normalize(cameraPosition-vP);
  n=normalize(mix(n,normalize(vO),.7));
  vec3 T=normalize(cross(n,vec3(1,0,0))+vec3(0,-1,0)*.5);
  float sh=shadowAt(vP,n*3.);
  vec3 c=alb*shIrr(n)*.9;
  for(int i=0;i<NL;i++){ if(i>=uLN) break; vec3 L; vec3 lc=lightAt(i,vP,L); if(i==0) lc*=mix(sh,1.,.4);
    float nl=sat((dot(n,L)+.5)/1.5);
    vec3 h=normalize(L+v); float th=dot(T,h); float sp=pow(sqrt(max(1.-th*th,0.)),40.)*.04;
    c+=lc*(alb*nl/PI+sp*nl*(alb*2.+.12));
  }
  c+=rimAt(n,v)*(.15+luma(alb));
  o=vec4(finish(c,n,v),a);
}`;

const LASH = FRAG_HEAD + /* glsl */`
void main(){
  float clump=floor(vUv.x*11.); float cc=(clump+.5)/11.;
  float x=mix(vUv.x,cc,vUv.y*.45)*52.; float i=floor(x); float f=abs(fract(x)-.5+(hash12(vec2(i,7.))-.5)*.3);
  float len=.5+.5*hash12(vec2(i,3.)); float t=vUv.y/len;
  float strand=(1.-smoothstep(.1,.5,f+t*.35))*step(t,1.)*(.6+.4*hash12(vec2(i,5.)));
  // far away the strands merge into a soft dark line
  float far=smoothstep(.4,1.2,fwidth(x));
  float a=mix(strand*.8, .5*(1.-vUv.y), far);
  a=max(a,(1.-smoothstep(0.,.35,vUv.y))*.9)*smoothstep(0.,.12,vUv.x)*(1.-smoothstep(.9,1.,vUv.x));
  o=vec4(applyFog(vec3(.01,.007,.005)+shIrr(vec3(0,0,1))*.015,vP),a*.9);
}`;

const EYE_V = /* glsl */`
out vec3 vL; out vec3 vP; out vec3 vN; out vec3 vAx;
uniform mat4 uHead;
void main(){ vL=position; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=normalize(mat3(modelMatrix)*position);
  vAx=(uHead*vec4(position,0.)).xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const EYE_F = /* glsl */`
precision highp float;
${COMMON}
${LIGHT}
in vec3 vL; in vec3 vP; in vec3 vN; in vec3 vAx;
uniform vec3 uIris; uniform vec4 uEye; // pupil, beam, lid, seed
uniform mat3 uRot; uniform vec4 uFx; uniform vec3 uUp, uDn; uniform vec2 uSpan;
out vec4 o;
void main(){
  vec3 d=normalize(vL); vec3 n=normalize(vN); vec3 v=normalize(cameraPosition-vP);
  // refract into the cornea to find the iris plane
  vec3 vl=transpose(uRot)*v;
  float irisR=.35;
  vec3 rd=refract(-vl,d,1./1.38);
  float plane=.9; float t=(plane-d.z)/min(rd.z,-.05);
  vec2 q=(d+rd*max(t,0.)).xy;
  float r=length(q)/irisR;
  float front=step(0.,d.z);
  float inIris=(1.-smoothstep(.96,1.04,r))*front;
  float ang=atan(q.y,q.x);
  float pup=uEye.x;
  float k=sat((r-pup)/(1.-pup));
  vec2 pol=vec2(cos(ang),sin(ang));
  float fib=vnoise(pol*9.+k*3.+uEye.w)*.6+vnoise(pol*23.+k*5.)*.4;
  float crypt=smoothstep(.55,.75,vnoise(pol*5.+k*6.+3.));
  vec3 iris=uIris*(.5+1.2*fib);
  iris=mix(iris,uIris*vec3(1.5,1.15,.7)*1.2,(1.-smoothstep(.1,.45,k))*.6);
  iris*=1.-crypt*.45; iris*=mix(1.,.25,smoothstep(.72,1.,r));
  iris*=smoothstep(pup-.03,pup+.04,r);
  iris+=vec3(.004);
  // sclera
  float side=length(d.xy);
  float vein=smoothstep(.62,.7,fbm(d.xy*9.+uEye.w))*smoothstep(.55,.95,side);
  vec3 h=normalize(vAx);
  float corner=sat(abs((h.x-(uSpan.x+uSpan.y)*.5)/((uSpan.y-uSpan.x)*.5)));
  vec3 scl=mix(vec3(.52,.47,.44),vec3(.5,.25,.21),sat(smoothstep(.45,1.05,corner)*.8+vein*.2));
  vec3 alb=mix(scl,iris,inIris);
  // shadow of the lids, in head space
  vec3 q3=vec3(1.,h.x,h.x*h.x); float top=dot(uUp,q3), bot=dot(uDn,q3);
  float occ=mix(.3,1.,smoothstep(-.02,.2,top-h.y)); occ*=mix(.7,1.,smoothstep(-.02,.08,h.y-bot)); occ*=mix(1.,.55,smoothstep(.5,1.,corner));
  occ*=uEye.z;
  float sh=mix(shadowAt(vP,n),1.,.5);
  vec3 c=alb*shIrr(n)*occ;
  for(int i=0;i<NL;i++){ if(i>=uLN) break; vec3 L; vec3 lc=lightAt(i,vP,L); if(i==0) lc*=sh;
    float nl=sat((dot(n,L)+.3)/1.3);
    // caustic on the far side of the iris
    vec3 ll=transpose(uRot)*L; float caus=inIris*sat(dot(normalize(vec3(-q,.3)),ll))*.8;
    c+=lc*alb*(nl+caus)/PI*occ;
    c+=lc*min(specGGX(n,v,L,.12,vec3(.03)),vec3(6.))*occ*.5;
  }
  float nv=clamp(dot(n,v),1e-3,1.);
  vec3 fr=F_S(vec3(.025),nv);
  c+=envAt(reflect(-v,n),.05)*fr*occ*1.5;
  // a soft catchlight that keeps eyes alive in dark rooms
  vec3 cl=normalize(v+vec3(-.28,.1,0.));
  c+=vec3(1.,.97,.92)*smoothstep(.9986,.9996,dot(n,normalize(v+cl)))*.6*occ;
  if(uEye.y>0.){ // the pencil beam of the test apparatus
    // It lifts the fibres enough to read the pupil against, gathers low in the iris and leaves the pupil black.
    float edge=smoothstep(pup-.01,pup+.05,r)*(1.-smoothstep(max(.8,pup+.1),1.,r));
    float pool=mix(.55,1.15,sat(.5-q.y/irisR*.7))*(.45+1.1*fib)*(1.-crypt*.4);
    vec3 lit=uIris/max(luma(uIris),.02)*mix(1.,.6,smoothstep(.05,.15,luma(uIris)));
    c+=lit*.042*pool*edge*inIris*uEye.y*mix(occ,1.,.4);
    c+=vec3(2.2,2.05,1.85)*smoothstep(.9992,.9998,dot(n,normalize(v+normalize(v+vec3(-.08,-.05,0.)))))*uEye.y;
  }
  c*=1.+uFx.x;
  o=vec4(applyFog(c,vP),1.);
}`;

const DEPTH_F = `precision highp float; out vec4 o; void main(){ o=vec4(1.); }`;

let poreTex;
function pores() {
  if (poreTex) return poreTex;
  const S = 128, h = new Float32Array(S * S); let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 900; i++) {
    const cx = rnd() * S, cy = rnd() * S, r = 1 + rnd() * 2.2, a = 0.4 + rnd();
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
      const px = (Math.floor(cx) + x + S) % S, py = (Math.floor(cy) + y + S) % S;
      h[py * S + px] -= a * Math.exp(-(x * x + y * y) / (r * r));
    }
  }
  const d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const H = (i, j) => h[((y + j + S) % S) * S + (x + i + S) % S];
    const dx = (H(1, 0) - H(-1, 0)) * 0.6, dy = (H(0, 1) - H(0, -1)) * 0.6, l = Math.hypot(dx, dy, 1);
    d.set([(-dx / l * 0.5 + 0.5) * 255, (-dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255], (y * S + x) * 4);
  }
  poreTex = new THREE.DataTexture(d, S, S); poreTex.wrapS = poreTex.wrapT = THREE.RepeatWrapping;
  poreTex.generateMipmaps = true; poreTex.minFilter = THREE.LinearMipmapLinearFilter; poreTex.magFilter = THREE.LinearFilter; poreTex.needsUpdate = true;
  return poreTex;
}

export const loadClips = () => pack('cast/clips');

let detail = { smooth: true, max: 2048 };
export const setCastDetail = o => { detail = { ...detail, ...o }; };
const loaded = new Map(); // id -> last use
let uses = 0;
// Free the cast that has been off stage longest, so a long session stays within a phone's memory.
export function trimCast(keep, most = 6) {
  const old = [...loaded].filter(([id]) => !keep.includes(id)).sort((a, b) => a[1] - b[1]);
  for (const [id] of old.slice(0, Math.max(0, loaded.size - most))) { loaded.delete(id); forget('c:' + id); forget('p:cast/' + id); evict(`cast/${id}_`); }
}
const shrink = t => {
  const im = t?.image; if (!im || im.width <= detail.max) return t;
  const c = document.createElement('canvas'); c.width = detail.max; c.height = Math.round(im.height * detail.max / im.width); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); t.image = c; t.needsUpdate = true; return t;
};

export function loadCast(id) {
  loaded.set(id, ++uses);
  return cached('c:' + id, async () => {
    const m = await pack('cast/' + id);
    const has = k => m.parts.some(p => p[0] === k);
    const f = s => `cast/${id}_${s}.webp`;
    const [h, hn, hm, b, bn, a, x] = (await Promise.all([tex(f('h')), tex(f('hn'), { srgb: false }), tex(f('hm'), { srgb: false }), tex(f('b')), tex(f('bn'), { srgb: false }),
      has('hair') ? tex(f('a')) : null, has('extra') ? tex(f('x')) : null])).map(shrink);
    const nv = m.pos.length / 3, pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
    for (let i = 0; i < nv * 3; i++) { const k = i % 3; pos[i] = m.lo[k] + m.pos[i] / 65535 * (m.hi[k] - m.lo[k]); nrm[i] = m.nrm[i] / 127; }
    for (let i = 0; i < nv * 2; i++) uv[i] = m.uv[i] / 65535;
    const restP = m.rest.map(r => new THREE.Vector3(r[0], r[1], r[2]));
    const restQ = m.rest.map(r => new THREE.Quaternion(r[3], r[4], r[5], r[6]).normalize());
    const restInv = restQ.map(q => q.clone().invert());
    const d = { id, m, nv, pos, nrm, uv, tex: { h, hn, hm, b, bn, a, x }, restP, restQ, restInv,
      shape: Object.fromEntries(m.shapes.map(([n, s, c]) => [n, [s, c]])) };
    d.lids = lids(d);
    return lashes(detail.smooth ? smooth(d) : d);
  });
}

// Expression presets: weights for the exported FACS shapes.
export const EXPR = {
  neutral: {},
  calm: { smile: 0.12 },
  warm: { smile: 0.55, cheek: 0.35, squint: 0.15 },
  grin: { smile: 1, cheek: 0.7, squint: 0.3, jaw: 0.15 },
  smug: { smirk: 0.8, browOne: 0.6, squint: 0.25 },
  cold: { press: 0.35, squint: 0.3, browDown: 0.2 },
  wary: { squint: 0.45, browDown: 0.35, press: 0.3 },
  stern: { browDown: 0.6, press: 0.5, frown: 0.3 },
  angry: { browDown: 1, sneer: 0.5, frown: 0.4, squint: 0.4, stretch: 0.2 },
  sad: { browUp: 1, frown: 0.7, press: 0.2 },
  grief: { browUp: 1, frown: 1, squint: 0.6, cheek: 0.4, stretch: 0.3 },
  fear: { wide: 1, browUp: 0.9, browOut: 0.5, stretch: 0.6, jaw: 0.2 },
  shock: { wide: 1, browOut: 1, browUp: 0.6, jaw: 0.55 },
  disgust: { sneer: 0.9, browDown: 0.6, squint: 0.6, frown: 0.6, cheek: 0.4 },
  doubt: { browOne: 1, browDown: 0.25, press: 0.4, squint: 0.2 },
  tired: { squint: 0.35, blink: 0.3, frown: 0.3, browUp: 0.3 },
  pain: { squint: 1, browDown: 0.8, sneer: 0.6, stretch: 0.7, cheek: 0.6 },
  awe: { wide: 0.7, browOut: 0.7, browUp: 0.4, jaw: 0.25, smile: 0.2 },
  nervous: { browUp: 0.7, stretch: 0.35, wide: 0.3, press: 0.2 },
  flinch: { squint: 0.9, browDown: 0.5, browUp: 0.4, sneer: 0.4, stretch: 0.4 },
};
const VIS = ['aa', 'oh', 'ee', 'mm', 'ff'], VIS_K = [0.62, 0.85, 0.8, 0.8, 0.7];
const visFor = ch => 'a'.includes(ch) ? 0 : 'ouwq'.includes(ch) ? 1 : 'eiy'.includes(ch) ? 2 : 'mbp'.includes(ch) ? 3 : 'fv'.includes(ch) ? 4 : /[a-z]/.test(ch) ? 2 : -1;

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _e = new THREE.Euler();
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
let eyeGeo, flatN;
const _f = new THREE.Vector3(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q3 = new THREE.Quaternion(), _aim = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _side = new THREE.Vector3(), _top = new THREE.Vector3();
// Rotation that carries the frame (f, n, w) onto a forward direction with the palm turned inward.
function hold(g, dir, out) {
  _side.crossVectors(_up, dir).normalize(); _top.crossVectors(dir, _side);
  _m.makeBasis(_v.fromArray(g.n), _v2.fromArray(g.w), _f.fromArray(g.f)).transpose();
  return out.setFromRotationMatrix(_m2.makeBasis(_side, _top, dir).multiply(_m));
}

export class Actor {
  constructor(data, clips, env, look = {}) {
    this.d = data; this.clips = clips; this.look = look; this.id = data.id;
    const { m, nv } = data;
    this.root = new THREE.Group();
    this.pos = data.pos.slice(); this.nrm = data.nrm.slice();
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nrm, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(data.uv, 2));
    g.setAttribute('bi', new THREE.BufferAttribute(m.bi, 4));
    g.setAttribute('bw', new THREE.BufferAttribute(m.bw, 4, true));
    g.setAttribute('mask', new THREE.BufferAttribute(m.mask, 2, true));
    g.setIndex(new THREE.BufferAttribute(m.idx, 1));
    this.nv = nv;
    this.bones = Array.from({ length: NB }, () => new THREE.Matrix4());
    this.wq = Array.from({ length: NB }, () => new THREE.Quaternion());
    this.wp = Array.from({ length: NB }, () => new THREE.Vector3());
    this.pq = Array.from({ length: NB }, () => new THREE.Quaternion());
    this.pp = new THREE.Vector3();
    const U = v => ({ value: v });
    this.u = { uBones: U(this.bones), uFace: U(new THREE.Vector4()), uFx: U(new THREE.Vector4()), uBeam: U(new THREE.Vector4()), uBeamO: U(new THREE.Vector3()), uNeck: U(m.lm.mouth[1] - 0.045), uLid: U(new THREE.Vector4(Math.abs(m.eyes[0][0]), m.eyes[0][1], m.eyes[0][2], m.eyes[0][3])) };
    const defines = { ...env.defines };
    const mk = (frag, extra, o = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: frag === HAIR ? HAIR_V : VERT, fragmentShader: frag, defines, uniforms: { ...env.u, ...this.u, ...extra }, ...o });
    const tint = (t = [1, 1, 1, 0]) => U(new THREE.Vector4(t[0], t[1], t[2], t[3] ?? 0));
    if (!flatN) { flatN = new THREE.DataTexture(new Uint8Array([128, 128, 150, 255]), 1, 1); flatN.needsUpdate = true; }
    const T = data.tex, mats = [];
    const a2c = !!env.a2c;
    m.parts.forEach(([k, s, c]) => {
      let mat;
      if (k === 'head') mat = mk(SKIN, { tCol: U(T.h), tNrm: U(T.hn), tMask: U(T.hm), tPore: U(pores()), uTint: tint(look.skin) });
      else if (k === 'body') mat = mk(CLOTH, { tCol: U(T.b), tNrm: U(T.bn), uTint: tint(look.cloth), uStripe: U(new THREE.Vector4(...(look.stripe || [0, 0, 0, 0]))), uHand: U(1) });
      else if (k === 'extra') mat = mk(CLOTH, { tCol: U(T.x), tNrm: U(flatN), uTint: tint(look.cloth), uStripe: U(new THREE.Vector4()), uHand: U(0) });
      else if (k === 'lash') mat = mk(LASH, {}, { side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
      else mat = mk(HAIR, { tCol: U(T.a), uTint: tint(look.hair), uPass: U(0) }, { side: THREE.DoubleSide, ...(a2c ? { defines: { ...defines, A2C: 1 }, alphaToCoverage: true } : {}) });
      g.addGroup(s, c, mats.length); mats.push(mat);
      if (k === 'hair' && !a2c) {
        g.addGroup(s, c, mats.length);
        mats.push(mk(HAIR, { tCol: U(T.a), uTint: tint(look.hair), uPass: U(1) }, { side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
      }
    });
    this.mesh = new THREE.Mesh(g, mats); this.mesh.frustumCulled = false;
    this.depthMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: DEPTH_F, uniforms: { uBones: this.u.uBones }, side: THREE.DoubleSide });
    // hair cards are mostly empty, so they cast no shadow
    const hair = m.parts.find(p => p[0] === 'hair' || p[0] === 'lash'); this.solid = hair ? hair[1] : m.idx.length;
    this.root.add(this.mesh);

    // eyes
    eyeGeo ||= new THREE.SphereGeometry(1, 40, 28).rotateX(Math.PI / 2);
    this.headM = new THREE.Matrix4();
    const iris = new THREE.Color().setRGB(...(look.iris || [0.3, 0.18, 0.1]), THREE.SRGBColorSpace);
    this.eyes = m.eyes.map((e, i) => {
      const u = { ...env.u, uFx: this.u.uFx, uIris: U(iris), uEye: U(new THREE.Vector4(0.36, 0, 1, i * 3.1 + data.id.length)), uHead: U(new THREE.Matrix4()), uRot: U(new THREE.Matrix3()),
        uUp: U(new THREE.Vector3(...data.lids[i].up)), uDn: U(new THREE.Vector3(...data.lids[i].dn)), uSpan: U(new THREE.Vector2(data.lids[i].x0, data.lids[i].x1)) };
      const mesh = new THREE.Mesh(eyeGeo, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: EYE_V, fragmentShader: EYE_F, defines, uniforms: u }));
      mesh.scale.setScalar(e[3] * 1.0); mesh.frustumCulled = false; mesh.userData.c = new THREE.Vector3(e[0], e[1], e[2]);
      this.root.add(mesh); return mesh;
    });
    this.attach = new THREE.Group(); this.attach.matrixAutoUpdate = false; this.root.add(this.attach);
    this.handR = new THREE.Group(); this.handR.matrixAutoUpdate = false; this.root.add(this.handR);

    this.w = {}; this.target = {}; this.pulse = {}; this.vis = [0, 0, 0, 0, 0];
    this.clip = 'idle'; this.prev = null; this.blend = 1; this.t = (look.seed ?? Math.random()) * 10; this.pt = 0;
    this.rng = ((look.seed ?? 0.37) * 1e6) | 1;
    this.blinkT = 1 + this.rand() * 3; this.blink = 0; this.sacT = 0; this.sac = new THREE.Vector2(); this.sacC = new THREE.Vector2();
    this.gaze = null; this.headYaw = 0; this.headPitch = 0; this.eyeYaw = 0; this.eyePitch = 0; this.follow = 0.7;
    this.tilt = { yaw: 0, pitch: 0, roll: 0, lean: 0 }; this.tiltC = { yaw: 0, pitch: 0, roll: 0, lean: 0 };
    this.face = { blush: 0, pallor: 0, sweat: 0, pupil: 0.36 }; this.faceC = { ...this.face };
    this.speech = null; this.still = look.still ?? 0; this.beam = 0; this.time = 0; this.expr = 'neutral';
    this.arm = 0; this.armC = 0; this.recoil = 0; this.fall = 0; this.fist = 0; this.gripAt = new THREE.Vector3(); this.aimAt = null; this.aimYaw = 0; this.aimPitch = 0;
    this.scale = look.scale || 1; this.root.scale.setScalar(this.scale);
  }
  rand() { this.rng = (this.rng * 16807) % 2147483647; return this.rng / 2147483647; }

  play(clip, fade = 0.5) {
    if (clip === this.clip) return;
    this.prev = this.clip; this.pt = this.t; this.clip = clip; this.blend = fade > 0 ? 0 : 1; this.fade = fade || 1; this.t = this.rand() * 4;
  }
  emote(name, k = 1) {
    this.expr = name; const e = typeof name === 'string' ? EXPR[name] || {} : name;
    this.target = {}; for (const s in e) this.target[s] = e[s] * k;
  }
  react(name, k = 1) { const e = EXPR[name] || name; for (const s in e) this.pulse[s] = Math.max(this.pulse[s] || 0, e[s] * k); }
  // `voice` optionally drives the mouth from a recording: { dur, time(), level(), done() }.
  say(text, dur, voice) { this.speech = text ? { text: text.toLowerCase(), t: 0, dur: dur || voice?.dur || Math.min(6, 0.4 + text.length * 0.05), voice } : null; }
  get speaking() { return !!this.speech; }

  sample(name, t, outQ, outP, w) {
    const c = this.clips.clips[`${this.d.m.sex}_${name}`] || this.clips.clips[`${this.d.m.sex}_idle`];
    const f = ((t / c.dur) % 1 + 1) % 1 * c.n, i0 = Math.floor(f) % c.n, i1 = (i0 + 1) % c.n, a = f - Math.floor(f);
    const Q = this.clips.q, P = this.clips.p, o0 = (c.off + i0), o1 = (c.off + i1);
    for (let b = 0; b < NB; b++) {
      let j = (o0 * NB + b) * 4; _q.set(Q[j] / 32767, Q[j + 1] / 32767, Q[j + 2] / 32767, Q[j + 3] / 32767);
      j = (o1 * NB + b) * 4; _q2.set(Q[j] / 32767, Q[j + 1] / 32767, Q[j + 2] / 32767, Q[j + 3] / 32767);
      _q.normalize().slerp(_q2.normalize(), a);
      if (w >= 1) outQ[b].copy(_q); else outQ[b].slerp(_q, w);
    }
    _v.set(P[o0 * 3], P[o0 * 3 + 1], P[o0 * 3 + 2]).lerp(_v2.set(P[o1 * 3], P[o1 * 3 + 1], P[o1 * 3 + 2]), a);
    if (w >= 1) outP.copy(_v); else outP.lerp(_v, w);
  }

  update(dt) {
    this.time += dt; const rate = 1 - this.still * 0.7;
    this.t += dt * rate; this.pt += dt * rate;
    if (this.blend < 1) { this.blend = Math.min(1, this.blend + dt / this.fade); this.sample(this.prev, this.pt, this.pq, this.pp, 1); const s = this.blend * this.blend * (3 - 2 * this.blend); this.sample(this.clip, this.t, this.pq, this.pp, Math.max(s, 1e-4)); }
    else this.sample(this.clip, this.t, this.pq, this.pp, 1);
    const { restP, restInv, m } = this.d;
    const k = restP[0].y / (m.sex === 'f' ? 0.92 : 0.9);
    this.pp.multiplyScalar(k);
    this.root.updateMatrixWorld();

    // gaze in root space
    let yaw = 0, pitch = 0;
    const headRest = _v2.copy(this.wp[B.head]); if (headRest.y === 0) headRest.copy(restP[B.head]);
    if (this.gaze) {
      _v.copy(this.gaze); this.root.worldToLocal(_v); _v.sub(headRest); _v.y -= 0.09;
      yaw = Math.atan2(_v.x, _v.z); pitch = Math.atan2(_v.y, Math.hypot(_v.x, _v.z));
      yaw = THREE.MathUtils.clamp(yaw, -1.3, 1.3); pitch = THREE.MathUtils.clamp(pitch, -0.6, 0.6);
    }
    for (const s in this.tilt) this.tiltC[s] = damp(this.tiltC[s], this.tilt[s], 5, dt);
    const tc = this.tiltC;
    const nod = this.speech ? Math.sin(this.time * 7) * 0.012 + Math.sin(this.time * 3.1) * 0.015 : 0;
    const sway = (1 - this.still) * 0.02;
    this.headYaw = damp(this.headYaw, THREE.MathUtils.clamp(yaw * this.follow, -0.9, 0.9) + tc.yaw + Math.sin(this.time * 0.7) * sway, 4, dt);
    this.headPitch = damp(this.headPitch, pitch * this.follow + tc.pitch + nod + Math.sin(this.time * 0.53) * sway * 0.6, 4, dt);
    this.recoil = damp(this.recoil, 0, 4.5, dt);
    this.armC = damp(this.armC, this.arm, 10, dt);
    if (this.arm > 0) { // bear on the target from the gun shoulder
      let ay = 0, ap = 0;
      if (this.aimAt) { _v.copy(this.aimAt); this.root.worldToLocal(_v); _v.sub(this.wp[B.rArm]); ay = THREE.MathUtils.clamp(Math.atan2(_v.x, _v.z), -0.7, 0.7); ap = THREE.MathUtils.clamp(Math.atan2(_v.y, Math.hypot(_v.x, _v.z)), -0.5, 0.5); }
      const k = this.armC < 0.05 ? 1e3 : 8; this.aimYaw = damp(this.aimYaw, ay, k, dt); this.aimPitch = damp(this.aimPitch, ap, k, dt);
    }

    const breathe = Math.sin(this.time * 1.5) * 0.008 * (1 - this.still * 0.8);
    const lean = tc.lean + breathe - this.recoil * 0.35;
    for (let b = 0; b < NB; b++) {
      const p = m.parent[b];
      // delta from rest, in root space
      _q.copy(this.pq[b]).multiply(restInv[b]);
      if (b >= 2 && b <= 5 || (b >= 6 && b <= 13)) {
        const share = b === 2 ? 0.3 : b === 3 || b > 5 ? 0.6 : b === 4 ? 0.8 : 1;
        const hs = b === 4 ? 0.4 : b === 5 ? 1 : b === 3 || b > 5 ? 0.12 : 0;
        // drawing turns the gun shoulder forward
        _e.set(lean * share - this.headPitch * hs, this.headYaw * hs + (this.recoil * 0.3 + this.armC * 0.2) * share, tc.roll * hs + this.recoil * 0.08 * share, 'YXZ');
        _q.premultiply(_q2.setFromEuler(_e));
      }
      if (b === 5 && this.gaze && this.follow > 0) {
        // cancel most of the clip's own head wander so eyes can meet the camera
        _e.set(lean - this.headPitch, this.headYaw, tc.roll, 'YXZ');
        _q.slerp(_q2.setFromEuler(_e), 0.75 * Math.min(1, this.follow * 1.4));
      }
      if (this.armC > 0.001 && b >= B.rArm && b <= B.rHand) {
        // raise the right arm to aim forward, elbow a little bent and the palm turned in
        const g = this.d.grip ||= grip(this.d, B.rHand), lift = Math.tan(this.aimPitch) + Math.min(this.recoil, 1) * 0.2;
        const bear = (x, y) => _aim.set(x, lift + y, 1).applyAxisAngle(_up, this.aimYaw).normalize();
        if (b === B.rHand) hold(g, bear(0, -0.2), _q2);
        else {
          const upper = b === B.rArm;
          bear(upper ? -0.08 : 0.1, upper ? -0.12 : 0.12);
          _q2.setFromUnitVectors(_v.subVectors(restP[b + 1], restP[b]).normalize(), _aim);
          if (!upper) _q2.slerp(hold(g, _aim, _q3), 0.6); // the forearm takes part of the twist
        }
        _q.slerp(_q2, this.armC);
      }
      this.wq[b].copy(_q);
      if (p < 0) this.wp[b].copy(this.pp);
      else this.wp[b].subVectors(restP[b], restP[p]).applyQuaternion(this.wq[p]).add(this.wp[p]);
      _v.copy(restP[b]).applyQuaternion(_q).negate().add(this.wp[b]);
      this.bones[b].compose(_v, _q, _v2.set(1, 1, 1));
    }
    this.attach.matrix.copy(this.bones[B.head]); this.attach.matrixWorldNeedsUpdate = true;
    this.handR.matrix.compose(this.wp[B.rHand], this.wq[B.rHand], _v2.set(1, 1, 1)); this.handR.matrixWorldNeedsUpdate = true;
    if (this.d.grip) {
      this.gripAt.fromArray(this.d.grip.at).applyQuaternion(this.wq[B.rHand]).add(this.wp[B.rHand]);
      this.fist = Math.round(sat1(this.armC * 4) * 8) / 8;
    }
    this.updateFace(dt, yaw, pitch);
  }

  updateFace(dt, yaw, pitch) {
    // saccades
    this.sacT -= dt;
    if (this.sacT <= 0) {
      const amp = (this.darting ? 0.16 : 0.035) * (1 - this.still * 0.85);
      this.sac.set((this.rand() - 0.5) * 2 * amp, (this.rand() - 0.5) * amp);
      this.sacT = this.darting ? 0.25 + this.rand() * 0.5 : 0.6 + this.rand() * 2.2;
    }
    this.sacC.x = damp(this.sacC.x, this.sac.x, 40, dt); this.sacC.y = damp(this.sacC.y, this.sac.y, 40, dt);
    // blink
    this.blinkT -= dt;
    if (this.blinkT <= 0) { this.blink = 1e-3; this.blinkT = (2 + this.rand() * 4) * (1 + this.still * 3) * (this.darting ? 0.5 : 1); }
    let bl = 0;
    if (this.blink > 0) { this.blink += dt / 0.16; bl = this.blink < 0.4 ? this.blink / 0.4 : Math.max(0, 1 - (this.blink - 0.4) / 0.6); if (this.blink >= 1) this.blink = 0; }
    if (this.closed) bl = 1;

    // head-relative eye direction
    _e.setFromQuaternion(this.wq[B.head], 'YXZ');
    const ey = THREE.MathUtils.clamp(yaw - _e.y + this.sacC.x, -0.5, 0.5), ep = THREE.MathUtils.clamp(pitch + _e.x + this.sacC.y, -0.35, 0.35);
    this.eyeYaw = damp(this.eyeYaw, ey, 30, dt); this.eyePitch = damp(this.eyePitch, ep, 30, dt);

    // speech
    let vi = -1, amp = 0;
    if (this.speech) {
      const s = this.speech; if (s.voice) { s.t = s.voice.time(); s.dur = s.voice.dur || 1; } else s.t += dt;
      if (s.voice ? s.voice.done() : s.t >= s.dur) this.speech = null;
      else {
        const i = Math.floor(Math.min(0.999, Math.max(0, s.t / s.dur)) * s.text.length); let ch = s.text[i] || ' ';
        if (s.voice) { for (let k = 0; k < 4 && visFor(ch) < 0; k++) ch = s.text[i + k] || 'e'; vi = Math.max(0, visFor(ch)); amp = s.voice.level() * (vi === 2 && !'eiy'.includes(ch) ? 0.7 : 0.95); }
        else { vi = visFor(ch); amp = 0.55 + 0.35 * Math.sin(s.t * 17); }
      }
    }
    for (let i = 0; i < 5; i++) this.vis[i] = damp(this.vis[i], i === vi ? amp : 0, 22, dt);
    this.stress = damp(this.stress || 0, amp, 5, dt);

    const W = this.w, keys = new Set([...Object.keys(W), ...Object.keys(this.target), ...Object.keys(this.pulse)]);
    const out = {};
    for (const s of keys) {
      W[s] = damp(W[s] || 0, this.target[s] || 0, 7, dt);
      let p = this.pulse[s] || 0;
      if (p) { this.pulse[s] = p < 0.01 ? 0 : damp(p, 0, 2.2, dt); }
      this.pc ||= {}; this.pc[s] = damp(this.pc[s] || 0, p, 25, dt);
      out[s] = Math.min(1.2, W[s] + this.pc[s]);
    }
    for (let i = 0; i < 5; i++) if (this.vis[i] > 0.01) out[VIS[i]] = (out[VIS[i]] || 0) + this.vis[i] * VIS_K[i];
    if (this.stress > 0.02) { // lips let go of a held expression to speak, and brows lift on stressed words
      if (out.press) out.press *= 1 - this.stress * 0.7;
      out.browOut = (out.browOut || 0) + this.stress * 0.18 * (0.5 + 0.5 * Math.sin(this.time * 1.7));
    }
    out.blink = Math.max(out.blink || 0, bl);
    if (bl > 0) { out.wide = (out.wide || 0) * (1 - bl); out.squint = (out.squint || 0) * (1 - bl); }
    out.lookDown = Math.max(0, -this.eyePitch) * 2.2 * (1 - bl); out.lookUp = Math.max(0, this.eyePitch) * 2 * (1 - bl);
    this.applyShapes(out);

    for (const s in this.face) this.faceC[s] = damp(this.faceC[s], this.face[s], s === 'blush' ? 5 : 3, dt);
    this.u.uFace.value.set(this.faceC.blush, this.faceC.pallor, this.faceC.sweat, 0);
    this.u.uFx.value.w = this.time;
    this.u.uFx.value.x = damp(this.u.uFx.value.x, 0, 12, dt);

    _q2.setFromEuler(_e.set(-this.eyePitch, this.eyeYaw, 0, 'YXZ'));
    this.eyes.forEach((e, i) => {
      e.position.copy(e.userData.c).applyMatrix4(this.bones[B.head]);
      e.quaternion.copy(this.wq[B.head]).multiply(_q2);
      e.updateMatrixWorld();
      const u = e.material.uniforms;
      u.uRot.value.setFromMatrix4(e.matrixWorld);
      u.uHead.value.makeRotationFromQuaternion(_q2);
      u.uEye.value.x = this.faceC.pupil; u.uEye.value.y = i === 0 ? this.beam : this.beam * 0.1;
      u.uEye.value.z = 1 - sat1((out.squint || 0) * 0.4);
    });
    if (this.beam > 0) { this.eyeWorld(0, _v); this.u.uBeam.value.set(_v.x, _v.y, _v.z, this.beam); } else this.u.uBeam.value.w = 0;
  }

  applyShapes(out) {
    const { m, pos, nrm, shape } = this.d;
    let sig = this.fist * 7.77, i = 1;
    for (const s in out) sig += out[s] * (i++ * 1.37);
    if (Math.abs(sig - (this.sig ?? -1)) < 0.002) return;
    this.sig = sig;
    this.pos.set(pos); this.nrm.set(nrm);
    const { mi, md, mn } = m;
    for (const s in out) {
      const w = out[s]; if (w < 0.005 || !shape[s]) continue;
      const [st, c] = shape[s], kd = w / 400000, kn = w / 127;
      for (let j = st; j < st + c; j++) {
        const v = mi[j] * 3, o = j * 3;
        this.pos[v] += md[o] * kd; this.pos[v + 1] += md[o + 1] * kd; this.pos[v + 2] += md[o + 2] * kd;
        this.nrm[v] += mn[o] * kn; this.nrm[v + 1] += mn[o + 1] * kn; this.nrm[v + 2] += mn[o + 2] * kn;
      }
    }
    if (this.fist > 0) {
      const { idx, dp, dn } = this.d.grip, k = this.fist;
      for (let j = 0; j < idx.length; j++) for (let q = 0; q < 3; q++) { const v = idx[j] * 3 + q; this.pos[v] += dp[j * 3 + q] * k; this.nrm[v] += dn[j * 3 + q] * k; }
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.normal.needsUpdate = true;
  }

  eyeWorld(i, out = new THREE.Vector3()) { return this.eyes[i].getWorldPosition(out); }
  faceWorld(out = new THREE.Vector3()) { const a = this.eyeWorld(0, out), b = this.eyeWorld(1, new THREE.Vector3()); return a.add(b).multiplyScalar(0.5); }
  landmark(name, out = new THREE.Vector3()) { return out.fromArray(this.d.m.lm[name]).applyMatrix4(this.bones[B.head]).applyMatrix4(this.root.matrixWorld); }
  snap() { // settle all smoothing immediately
    for (let i = 0; i < 30; i++) this.update(0.1);
  }
  dispose() {
    this.root.removeFromParent(); this.geo.dispose(); this.depthMat.dispose();
    for (const m of this.mesh.material) m.dispose();
    for (const e of this.eyes) e.material.dispose();
  }
}
const sat1 = x => Math.min(1, Math.max(0, x));
