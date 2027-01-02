// Draws the generated city of ../city.js with one material: recessed windows, weathered roofs,
// streets, and sun shadows and occlusion baked over the whole city, far beyond the live shadow range.
import * as THREE from '../../../vendor/three.module.min.js';
import * as TX from './tex.js';
import { makeCity, bakeLight, GROUND, MAP, NEAR } from '../city.js';

const PARS = /* glsl */`
uniform sampler2D cTex, cMap, cNear; uniform vec4 cMapXf, cNearXf; uniform vec3 cSun; uniform float cMix, cShade, cSky;
varying vec4 vF; varying vec4 vC; varying vec4 vI; varying vec3 vW; varying vec3 vN;
float cH(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
// Antialiased coverage of the interval [a,b].
float cIn(float x, float a, float b, float w){ return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x)); }
float cBox(vec2 p, vec2 a, vec2 b, float w){ return cIn(p.x,a.x,b.x,w)*cIn(p.y,a.y,b.y,w); }
`;

const BODY = /* glsl */`
vec3 cN=normalize(vN); vec3 cNw=cN;
float cKind=floor(vI.x+.5), cSeed=floor(vI.y+.5);
vec2 cP=vF.xy, cS=vF.zw;
vec3 cAlb=vC.rgb; float cRough=.85, cMetal=0., cVis=1., cAO=vC.a; vec3 cEm=vec3(0.);
vec2 cFw=fwidth(cP); float cPx=max(max(cFw.x,cFw.y),.002);
vec2 cPl=abs(cN.y)>.6?vW.xz:vec2(vW.x+vW.z,vW.y);
vec4 cNz=texture2D(cTex,cPl*.013), cNf=texture2D(cTex,cPl*.11+cSeed*.37);
vec3 cV=normalize(vW-cameraPosition);
vec3 cT=abs(cN.y)>.95?vec3(1.,0.,0.):normalize(cross(vec3(0.,1.,0.),cN));

if(cKind>.5&&cKind<6.5){
  vec2 bay=vI.zw/32.;
  vec2 g=cP/bay, id=floor(g), f=fract(g);
  float s1=cH(vec2(cSeed,3.1)), s2=cH(vec2(cSeed,7.7));
  vec2 lo, hi; float dep=.35, mull=1.;
  if(cKind<1.5){ float m=mix(.08,.2,s1); lo=vec2(m,mix(.22,.34,s2)); hi=vec2(1.-m,mix(.8,.9,s1)); dep=mix(.35,.8,s2); mull=2.; }
  else if(cKind<2.5){ lo=vec2(.03,mix(.12,.25,s1)); hi=vec2(.97,.97); dep=.06; }
  else if(cKind<3.5){ lo=vec2(.2,.14); hi=vec2(.8,.94); dep=.7; }
  else if(cKind<4.5){ float m=mix(.22,.3,s1); lo=vec2(m,.28); hi=vec2(1.-m,.82); dep=.25; }
  else if(cKind<5.5){ lo=vec2(-.1,mix(.3,.42,s1)); hi=vec2(1.1,mix(.82,.9,s2)); dep=.5; mull=3.; }
  else { lo=vec2(.12,.08); hi=vec2(.88,.85); dep=1.1; mull=2.; }
  vec2 pm=f*bay, a=lo*bay, b=hi*bay;
  float far=smoothstep(.12,.45,max(cFw.x/bay.x,cFw.y/bay.y));
  float cover=clamp((min(hi.x,1.)-max(lo.x,0.))*(hi.y-lo.y),0.,1.);
  vec2 hid=id+cSeed*1.37+floor(cN.xz*3.+.5)*17.;
  float h1=cH(hid), h2=cH(vec2(floor(id.x/3.),id.y)+cSeed), h3=cH(vec2(id.y,cSeed+5.));
  // wall
  vec3 wall=cAlb*(.82+.36*cNz.r)*(.9+.2*cNf.g);
  float close=1.-smoothstep(.02,.12,cPx);
  if(close>0.){ vec4 g1=texture2D(cTex,cPl*.9), g2=texture2D(cTex,cPl*4.3); wall*=1.+close*((g1.g-.5)*.3+(g2.g-.5)*.25);
    if(cKind>3.5&&cKind<4.5){ vec2 bq=cP/vec2(.5,.22); bq.x+=mod(floor(bq.y),2.)*.5; vec2 bf=fract(bq); wall*=1.-close*.25*(1.-cBox(bf,vec2(.04,.1),vec2(.96,.9),.06)); wall*=1.+close*(cH(floor(bq))-.5)*.2; }
    else { vec2 jf=abs(fract(cP/vec2(bay.x*.5,bay.y*.5))-.5)*bay*.5; wall*=1.-close*.25*(1.-smoothstep(.0,.02+cPx,min(bay.x*.25-jf.x,bay.y*.25-jf.y))); } }
  wall*=1.-.25*smoothstep(.5,.9,texture2D(cTex,vec2(cPl.x*.2,cPl.y*.012)).g);
  // streaks below each sill
  wall*=1.-.2*step(lo.x,f.x)*step(f.x,hi.x)*(1.-smoothstep(0.,lo.y+.01,lo.y-f.y))*step(f.y,lo.y)*(.4+.6*cNf.r)*(1.-far);
  if(cKind>1.5&&cKind<2.5){ wall=cAlb*.35; }
  else if(cKind>2.5&&cKind<3.5){ wall*=mix(1.,.55,cIn(f.x,.2,.8,cPx/bay.x)); }
  else if(cKind>3.5&&cKind<4.5){ float sill=cBox(f,vec2(lo.x-.05,lo.y-.07),vec2(hi.x+.05,lo.y),cPx/bay.x)+cBox(f,vec2(lo.x-.04,hi.y),vec2(hi.x+.04,hi.y+.06),cPx/bay.x); wall=mix(wall,vec3(.5,.47,.42),clamp(sill,0.,1.)*(1.-far)); }
  else if(cKind<1.5){ wall*=.82+.18*smoothstep(0.,.08+cPx,min(pm.x,bay.x-pm.x)); wall*=.85+.15*smoothstep(0.,.1+cPx,pm.y); }
  // solid margins at the corners and a plinth band
  float edge=min(cP.x,cS.x-cP.x);
  float keep=(cKind>1.5&&cKind<2.5)?1.:smoothstep(.5,.7,edge);
  // mechanical floors
  float band=mod(cSeed,5.)+5.; float mech=(cKind<3.5||(cKind>4.5&&cKind<5.5))?step(abs(mod(id.y+cSeed,band*2.)-.0),.1)*step(8.,cS.y/bay.y):0.;
  float win=cBox(pm,a,b,cPx)*keep;
  // recess
  vec3 rd=vec3(dot(cV,cT),cV.y,max(-dot(cV,cN),.08));
  vec3 sd=vec3(dot(cSun,cT),cSun.y,dot(cSun,cN));
  vec2 off=rd.xy/rd.z*dep;
  vec2 gp=pm+off;
  vec2 lim=vec2(off.x>0.?b.x:a.x,off.y>0.?b.y:a.y);
  vec2 tt=(lim-pm)/(off+vec2(1e-5));
  float glassIn=cBox(gp,a,b,cPx*1.5);
  vec3 reveal=wall*.8; vec3 rn=cN;
  if(tt.x<tt.y){ rn=cT*(off.x>0.?-1.:1.); } else { rn=vec3(0.,off.y>0.?-1.:1.,0.); reveal*=off.y>0.?.7:1.1; }
  // sun reaching the back of the recess
  vec2 sp=gp+sd.xy/max(sd.z,.1)*dep;
  float sunIn=cBox(sp,a,b,.06+cPx);
  // glazing
  vec2 gq=(gp-a)/(b-a);
  float mx=fract(gq.x*mull);
  float frameM=(1.-smoothstep(.03,.05+cPx,min(mx,1.-mx)*(b.x-a.x)/mull));
  if(cKind>3.5&&cKind<4.5) frameM=max(frameM,1.-smoothstep(.03,.05+cPx,abs(gq.y-.55)*(b.y-a.y)));
  frameM*=1.-far;
  float blind=step(1.-h1*h1*1.1,gq.y)*step(.45,h2);
  vec3 glassC=vec3(.035,.045,.05)*(.7+.8*h1);
  float gR=.08+.1*h1, gM=.0;
  if(cKind>1.5&&cKind<2.5){ glassC=cAlb*(.75+.5*h1)*1.3; gM=.85; gR=.06+.08*h2; blind*=.4; }
  else { gM=.5; glassC=mix(glassC,vec3(.16,.2,.22),.6+.4*h2); }
  vec3 blindC=mix(vec3(.3,.29,.26),vec3(.2,.22,.23),h2)*(.7+.4*h1);
  if(cKind>1.5&&cKind<2.5) blindC*=.45;
  // a hint of the room behind the glass: ceiling, back wall and furniture
  vec2 iq=gq+rd.xy/rd.z*.35;
  float room=cH(floor(vec2(iq.x*3.,0.))+hid);
  vec3 inner=mix(vec3(.05,.055,.06),vec3(.16,.16,.15),smoothstep(.55,.9,iq.y))*(.6+.8*h2);
  inner*=mix(.45,1.,step(.25+room*.3,iq.y));
  vec3 gc=mix(glassC,blindC,blind*.85);
  gc=mix(gc,cKind>3.5&&cKind<4.5?vec3(.45):vec3(.06),frameM);
  float gk=glassIn*(1.-frameM)*(1.-blind*.85);
  vec3 nearC=mix(reveal,gc,glassIn);
  vec3 avgC=mix(wall,(cKind>1.5&&cKind<2.5)?cAlb*1.1:vec3(.07,.085,.095)*(.8+.5*h3),cover*keep);
  cAlb=mix(wall,nearC,win);
  cAlb=mix(cAlb,avgC,far);
  float gl=win*gk;
  cRough=mix(mix(.85,gR,gl),mix(.85,.3,cover),far);
  cMetal=mix(gM*gl,gM*cover*.8,far);
  if(cKind>1.5&&cKind<2.5){ cRough=mix(cRough,.25,.3); cMetal=max(cMetal,.5); }
  if(win>.5&&far<.5){
    if(glassIn<.5) cNw=rn; else { cNw=normalize(cN+(cT*(h1-.5)+vec3(0.,h2-.5,0.))*(cKind>1.5&&cKind<2.5?.07:.03)); cVis=mix(sunIn,1.,.15); }
  }
  cAO*=mix(1.,mix(.75,1.,far),win);
  // a few lit rooms
  cEm=inner*gl*(1.-far)*(cKind>1.5&&cKind<2.5?.25:.9)+vec3(1.,.85,.65)*step(.985,h1)*gl*(1.-far)*.08;
  if(mech>.5){ float lv=.6+.4*step(.5,fract(cP.y*2.5)); cAlb=mix(cAlb*.4,vec3(.08),.6)*mix(lv,.8,far); cRough=.7; cMetal=.2; cNw=cN; cVis=1.; }
  // grime gathers toward the street and under the cornice
  cAlb*=.8+.2*smoothstep(0.,12.,cP.y);
  cAlb*=1.-.25*(1.-smoothstep(.8,2.5,cS.y-cP.y))*step(cKind,5.5);
}
else if(cKind<7.5&&cKind>6.5){ // roof
  float s1=cH(vec2(cSeed,1.3));
  vec2 tile=vec2(mix(2.,6.,s1),mix(2.,5.,fract(s1*7.)));
  vec2 tid=floor(cP/tile), tf=fract(cP/tile)*tile;
  float th=cH(tid+cSeed);
  float seam=1.-smoothstep(.03,.06+cPx,min(min(tf.x,tile.x-tf.x),min(tf.y,tile.y-tf.y)));
  float fk=1.-smoothstep(.3,1.2,cPx);
  cAlb*=(.75+.5*cNz.r)*(.85+.3*cNf.g)*mix(1.,.85+.3*th,fk);
  cAlb*=1.-.3*seam*fk;
  // patched and ponded areas
  vec2 pid=floor((cP+cSeed)/vec2(7.,5.)); float ph=cH(pid*1.7+cSeed);
  cAlb*=mix(1.,ph>.8?.6:ph<.12?1.35:1.,.8);
  cAlb*=1.-.25*smoothstep(.6,.75,cNz.a);
  float e=min(min(cP.x,cS.x-cP.x),min(cP.y,cS.y-cP.y));
  cAO*=.6+.4*smoothstep(.3,3.,e);
  // scattered vents painted on, so distant roofs keep some grain
  vec2 vc=floor(cP/4.), vf=fract(cP/4.); float vh=cH(vc+cSeed*3.);
  if(e>2.&&vh>.8){ vec2 o=vec2(fract(vh*13.),fract(vh*29.))*.4+.15; float sz=.08+fract(vh*7.)*.15;
    cAlb*=1.-.35*cBox(vf,o+vec2(.06,-.04),o+sz+vec2(.1,-.02),cPx/4.);
    cAlb=mix(cAlb,vh>.9?vec3(.32,.32,.31):vec3(.06),cBox(vf,o,o+sz,cPx/4.)*.7); }
  cRough=.9;
}
else if(cKind<8.5&&cKind>7.5){ // louvres
  float fk=1.-smoothstep(.1,.4,cPx);
  float sl=cBox(vec2(fract(cP.x/3.)*3.,cP.y),vec2(.3,.5),vec2(2.7,cS.y-.5),cPx);
  float l=fract(cP.y*3.);
  cAlb*=mix(1.,mix(.35,.9,l*fk+.4*(1.-fk)),sl)*(.9+.2*cNf.g);
  if(sl>.5) cNw=normalize(cN+vec3(0.,(l-.5)*1.2*fk,0.));
  cRough=.6;
}
else if(cKind<9.5&&cKind>8.5){ // fan deck
  float n=max(1.,floor(max(cS.x,cS.y)/min(cS.x,cS.y)+.5)); vec2 cell=cS.x>cS.y?vec2(cS.x/n,cS.y):vec2(cS.x,cS.y/n);
  vec2 q=(mod(cP,cell)/cell-.5)*2.; float r=length(q);
  float fan=1.-smoothstep(.72,.78,r);
  cAlb=mix(cAlb,vec3(.03)+.08*step(.5,fract(atan(q.y,q.x)*1.3))*(1.-smoothstep(.1,.3,cPx)),fan);
  cAlb=mix(cAlb,vec3(.3),1.-smoothstep(.12,.18,r));
  cRough=.5; cMetal=.3;
}
else if((cKind<10.5&&cKind>9.5)||(cKind<18.5&&cKind>17.5)){ // skylights and solar panels
  vec2 cell=cKind<11.?vec2(1.5,1.5):vec2(1.,1.6); vec2 q=fract(cP/cell);
  float fr=1.-cBox(q,vec2(.06),vec2(.94),cPx/cell.x);
  cAlb=mix(cAlb*(.8+.5*cH(floor(cP/cell))),vec3(.4),fr*.8);
  cRough=mix(.1,.5,fr); cMetal=mix(.7,0.,fr);
}
else if(cKind<11.5&&cKind>10.5){ // street
  float mid=cP.y-cS.y*.5, fk=1.-smoothstep(.2,.8,cPx);
  cAlb*=.8+.4*cNz.g;
  float dash=step(.5,fract(cP.x/8.));
  float lines=cIn(abs(mid),.15,.3,cPx*.5+.02);
  float lanes=cIn(abs(mod(abs(mid),3.5)-1.75),1.68,1.9,cPx*.5)*dash*step(abs(mid),cS.y*.5-3.)*step(1.,abs(mid));
  float cross_=cSeed>.5?cIn(min(cP.x,cS.x-cP.x),1.,4.,cPx)*step(.5,fract(cP.y/1.2)):0.;
  cAlb=mix(cAlb,vec3(.45,.36,.12),lines*fk*.8);
  cAlb=mix(cAlb,vec3(.5),max(lanes,cross_)*fk*.7);
  cRough=.8;
}
else if(cKind<12.5&&cKind>11.5){ vec2 q=fract(vW.xz/2.); cAlb*=(.85+.3*cNz.g)*(1.-.15*(1.-cBox(q,vec2(.03),vec2(.97),cPx*.5))*(1.-smoothstep(.1,.5,cPx))); }
else if((cKind<13.5&&cKind>12.5)||(cKind<21.5&&cKind>20.5)){ cAlb*=.55+.9*cNf.g*(.6+.8*cNz.r); if(cKind>20.){ vec2 q=abs(fract(cP/cS)-.5); cAlb=mix(cAlb,vec3(.3,.28,.24),(1.-smoothstep(.03,.05,min(q.x,q.y)))*.8); } cRough=.95; }
else if(cKind<14.5&&cKind>13.5){ vec2 q=(cP/cS-.5)*2.; float r=length(q); float ring=cIn(r,.68,.76,.02); float hh=max(cBox(vec2(abs(q.x),q.y),vec2(.16,-.32),vec2(.26,.32),.02),cBox(q,vec2(-.2,-.05),vec2(.2,.05),.02)); cAlb=mix(cAlb*(.8+.4*cNf.g),vec3(.6,.5,.15),ring); cAlb=mix(cAlb,vec3(.7),hh); }
else if(cKind<15.5&&cKind>14.5){ cAlb*=(.75+.4*cH(vec2(floor(cP.x*4.),1.)))*(1.-.6*step(.93,fract(cP.y/1.1))); }
else if(cKind<16.5&&cKind>15.5){ cAlb*=(.85+.3*cNf.g)*(1.-.2*step(.9,fract((cP.x+cP.y*.0)/1.2))*(1.-smoothstep(.1,.4,cPx))); cRough=.45; cMetal=.4; }
else if(cKind<17.5&&cKind>16.5){ if(cSeed>.5&&abs(cN.y)<.5){ cAlb=vec3(.03); cRough=.15; } else { cRough=.35; cMetal=.3; } }
else if(cKind<19.5&&cKind>18.5){ vec2 q=fract(cP/vec2(2.8,11.)); cAlb=mix(cAlb*.5,vec3(.5),step(.95,q.x)*step(q.y,.45)); }
else if(cKind<20.5&&cKind>19.5){ // open ground to the horizon
  vec2 q=vW.xz/vec2(90.,70.); vec2 id=floor(q), f=fract(q);
  float road=1.-cBox(f,vec2(.08),vec2(.92),.03);
  vec2 sub=floor(vW.xz/18.); float h=cH(sub);
  vec3 lot=mix(vec3(.12,.12,.11),vec3(.32,.3,.27),h); lot=mix(lot,vec3(.08,.11,.06),step(.85,cH(id)));
  cAlb=mix(lot,vec3(.07),road)*(.8+.4*cNz.r);
}
else if(cKind>21.5){ // shopfronts
  vec2 q=vec2(fract(cP.x/6.)*6.,cP.y); float w=cBox(q,vec2(.5,.4),vec2(5.5,3.6),cPx);
  float h=cH(vec2(floor(cP.x/6.),cSeed));
  vec3 aw=mix(vec3(.3,.06,.05),vec3(.05,.18,.12),step(.5,h)); aw=mix(aw,vec3(.5,.45,.35),step(.8,fract(h*7.)));
  cAlb=mix(cAlb,vec3(.03,.035,.04),w); cAlb=mix(cAlb,aw,cBox(q,vec2(.4,3.7),vec2(5.6,4.5),cPx)*step(.3,h));
  cRough=mix(.8,.15,w); cEm=vec3(.5,.4,.28)*w*step(.6,h)*.3;
}
else { cAlb*=(.85+.3*cNz.r)*(.92+.16*cNf.g); float close=1.-smoothstep(.02,.12,cPx); if(close>0.) cAlb*=1.+close*((texture2D(cTex,cPl*.9).g-.5)*.3+(texture2D(cTex,cPl*4.3).g-.5)*.25); }

// baked city light
vec2 cUv=(vW.xz+cN.xz*2.2-cMapXf.xy)*cMapXf.z;
vec4 cL=texture2D(cMap,cUv);
float cInMap=step(0.,cUv.x)*step(cUv.x,1.)*step(0.,cUv.y)*step(cUv.y,1.);
float cY=vW.y-cMapXf.w;
float cSh=mix(cL.r,cL.g,cMix);
float cLit=mix(1.,smoothstep(cSh-1.5,cSh+1.,cY+1.),cInMap);
vec2 nUv=(vW.xz+cN.xz*.7-cNearXf.xy)*cNearXf.z;
vec2 nE=abs(nUv-.5); float nK=(1.-smoothstep(.42,.49,max(nE.x,nE.y)))*cNearXf.w;
if(nK>0.){ vec4 nL=texture2D(cNear,nUv); float nSh=mix(nL.r,nL.g,cMix); cLit=mix(cLit,min(smoothstep(nSh-.4,nSh+.3,cY+.35),smoothstep(cSh-6.,cSh-3.,cY)),nK); }
cVis*=mix(1.,cLit,cShade);
float cOcc=clamp((cL.b-cY)/40.,0.,1.)*cInMap;
cAO*=mix(1.,.38,cOcc)*mix(.6,1.,smoothstep(0.,70.,cY+(1.-cInMap)*70.));
diffuseColor.rgb=cAlb;
`;

export function buildCity(S, suns) {
  const detail = S.q.detail ?? 2, city = makeCity({ detail, radius: detail ? 900 : 600 });
  const hf = THREE.DataUtils.toHalfFloat;
  const tex = (L, ch) => {
    const { N } = L, data = new Uint16Array(N * N * ch), src = [L.shade[0], L.shade[1] || L.shade[0], L.mean];
    for (let i = 0; i < N * N; i++) for (let c = 0; c < Math.min(ch, 3); c++) data[i * ch + c] = hf(src[c][i]);
    const t = S.keep(new THREE.DataTexture(data, N, N, ch === 2 ? THREE.RGFormat : THREE.RGBAFormat, THREE.HalfFloatType));
    t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  };
  const map = tex(bakeLight(city.solids, suns, detail ? 512 : 256), 4);
  const near = detail ? tex(bakeLight(city.solids, suns, detail > 1 ? 768 : 512, NEAR, false), 2) : map;
  const dirs = suns.map(d => new THREE.Vector3(...d).normalize());
  const u = { cTex: { value: TX.noise4() }, cMap: { value: map }, cNear: { value: near }, cNearXf: { value: new THREE.Vector4(NEAR.x0, NEAR.z0, 1 / NEAR.size, detail ? 1 : 0) }, cMapXf: { value: new THREE.Vector4(MAP.x0, MAP.z0, 1 / MAP.size, GROUND) }, cSun: { value: dirs[0].clone() }, cMix: { value: 0 }, cShade: { value: 1 }, cSky: { value: 0.85 } };
  const mat = S.keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0 }));
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'attribute vec4 aC; attribute vec4 aF; attribute vec4 aI; varying vec4 vF; varying vec4 vC; varying vec4 vI; varying vec3 vW; varying vec3 vN;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvF=aF; vI=aI; vC=vec4(pow(aC.rgb,vec3(2.2)),aC.a); vW=(modelMatrix*vec4(position,1.)).xyz; vN=normal;');
    sh.fragmentShader = PARS + sh.fragmentShader
      .replace('#include <map_fragment>', BODY)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=cRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=cMetal;')
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(cNw,0.)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=cEm;')
      .replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\nreflectedLight.directDiffuse*=cVis; reflectedLight.directSpecular*=cVis;')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=cAO*cSky; reflectedLight.indirectSpecular*=mix(cAO,1.,.3);');
  };
  mat.customProgramCacheKey = () => 'tr-city3';
  // The facades draw their own weathering; the shared finish would only cost time out here.
  mat.name = 'city_backdrop'; mat.userData.finish = false;
  const group = new THREE.Group(); group.name = 'city';
  for (const c of city.chunks) {
    const g = S.keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(c.pos, 3));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(c.nrm, 4), 3, 0, true));
    g.setAttribute('aC', new THREE.BufferAttribute(c.col, 4, true));
    g.setAttribute('aF', new THREE.BufferAttribute(c.face, 4));
    g.setAttribute('aI', new THREE.BufferAttribute(c.info, 4, false));
    g.setIndex(new THREE.BufferAttribute(c.idx, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    const m = new THREE.Mesh(g, mat); m.name = 'city_' + c.id; m.receiveShadow = c.id === 'near'; m.castShadow = false; m.userData.noGI = true; m.matrixAutoUpdate = false;
    group.add(m);
  }
  S.root.add(group);
  return { group, tris: city.tris, u, sun(i) { u.cMix.value = i; u.cSun.value.copy(dirs[i] || dirs[0]); } };
}
