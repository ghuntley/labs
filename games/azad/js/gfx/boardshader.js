// GLSL for the great board. Every kind of ground is a carved height field: inlaid
// tesserae, furrows, cracks and coursed terrace walls, marched per pixel so that the
// relief occludes itself, shadows itself and breaks the outline of each terrace.
import { PLAIN, FOREST, MARSH, WATER, ASH, WALL, GRID, BLOOM, FIRE } from '../../core/data.js';
import { T } from '../tuning.js';
import { pomHead } from './shade.js';

export const VERT_PARS = 'attribute vec3 aCol; attribute vec3 aCol2; attribute vec4 aInfo; attribute vec3 aLoc; attribute vec4 aRim; attribute vec2 aEnd; varying vec3 vA; varying vec3 vB; varying vec4 vI; varying vec3 vL; varying vec3 vW; varying vec4 vR; varying vec2 vE;\n';
export const VERT_MAIN = 'vA=aCol; vB=aCol2; vI=aInfo; vL=aLoc; vW=position; vR=aRim; vE=aEnd;';

export function head(t, tier) {
  return /* glsl */`
varying vec3 vA; varying vec3 vB; varying vec4 vI; varying vec3 vL; varying vec3 vW; varying vec4 vR; varying vec2 vE;
uniform sampler2D tCell, tStone, tStoneN, tStoneM, tSoil, tSoilN, tSoilM, tCinder, tCinderN, tCinderM; uniform float uN, uTime, uAsh, uStyle, uGlow; uniform vec3 uInlay;
${t ? pomHead(t) : ''}
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y); }

int gTer, gStyle, gSet; float gRnd, gLod, gRep, gDrop, gE0; vec2 gC, gP0, gEG;
// x: distance to the joint in cell units (0..0.5), y: id, z: distance to centre
vec3 cells(vec2 p, float per){ vec3 c=textureLod(tWear, vec3(p*per/8., 2.), gLod).rgb; return vec3(c.r*.5, c.g, c.b); }
vec3 fine(vec2 p, float per){ vec3 c=textureLod(tWear, vec3(p*per/16., 3.), gLod).rgb; return vec3(c.r*.5, c.g, c.b); }
float mottle(vec2 p){ return textureLod(tWear, vec3(p, 0.), gLod).r; }
float scanH(vec2 p){ vec2 u=p*gRep; return gSet==1?textureLod(tSoilN,u,gLod).b:gSet==2?textureLod(tCinderN,u,gLod).b:textureLod(tStoneN,u,gLod).b; }
float edgeAt(vec2 p){ return gE0+dot(gEG,p-gP0); }
float rimAt(vec2 p){ return vR.z-dot(vR.xy,p); }

// The carved pattern of a cell. Returns (height 0..1, inlay mix, grout, id).
vec4 carve(vec2 p, float e){
  vec2 L=p-gC; float h=.85, pat=0., grout=0., id=0.;
  if(gTer==${PLAIN}){
    if(gStyle==0){ // concentric terraces of inlay
      float k=fract(e*4.), j=min(k,1.-k); pat=step(.5,fract(e*2.+.25)); grout=1.-smoothstep(0.,.07,j);
      h=.62+.3*pat+.08*sin(k*3.1416); h=mix(.25,h,smoothstep(0.,.16,j));
    } else if(gStyle==1){ // tesserae
      vec3 v=cells(p,5.); id=v.y; pat=step(.55,v.y); grout=1.-smoothstep(.01,.05,v.x);
      h=mix(.2,.7+.28*v.y,smoothstep(0.,.1,v.x));
    } else if(gStyle==2){ // radiating star
      float an=atan(L.y,L.x), k=fract(an/6.2832*(6.+floor(gRnd*3.)*3.)+gRnd), j=min(k,1.-k)*min(length(L)*1.4,1.4);
      float inn=step(.25,e); pat=max(step(.5,k)*inn,step(e,.12)); grout=max((1.-smoothstep(0.,.04,j))*inn,1.-smoothstep(0.,.015,abs(e-.25)));
      h=mix(.9,mix(.3,.68+.3*step(.5,k),smoothstep(0.,.09,j)),inn); h*=mix(.5,1.,smoothstep(0.,.03,abs(e-.25)));
      h=mix(h,.95,step(e,.12));
    } else { // flowing strata across the whole board
      float w=sin((p.x*1.3+p.y*.7)+sin(p.x*.45+sin(p.y*.6)*1.5)*2.2+sin(p.y*.8-p.x*.3)*1.2); pat=smoothstep(.1,.2,w); grout=1.-smoothstep(0.,.1,abs(w-.15));
      h=.55+.4*smoothstep(-.2,.9,w); h-=.3*(1.-smoothstep(0.,.25,abs(w-.15)));
    }
  } else if(gTer==${WALL}){
    vec2 b=p*vec2(2.2,3.4); b.x+=step(1.,mod(floor(b.y),2.))*.5; vec2 f=fract(b); float j=min(min(f.x,1.-f.x)*1.5,min(f.y,1.-f.y));
    id=h21(floor(b)); grout=1.-smoothstep(0.,.08,j); h=mix(.1,.75+.25*id,smoothstep(0.,.16,j));
  } else if(gTer==${FOREST}){
    vec3 v=cells(p,4.); id=v.y; grout=(1.-smoothstep(0.,.06,v.x))*.6; h=.35+.65*(1.-smoothstep(.1,.75,v.z))*(.6+.4*v.y);
  } else if(gTer==${MARSH}){
    float w=mottle(p*.21)*.75+mottle(p*.63)*.35; id=w; h=clamp(1.25-w*1.3,.3,1.);
  } else if(gTer==${GRID}){
    vec2 g=p*2.5, q=.5-abs(fract(g)-.5); float j=min(q.x,q.y); id=mod(floor(g.x)+floor(g.y),2.);
    pat=1.-smoothstep(.03,.06,j); grout=1.-smoothstep(.0,.03,abs(j-.09));
    h=j<.07?1.:mix(.15,.7+.15*id,smoothstep(.08,.16,j));
  } else if(gTer==${BLOOM}){
    vec3 v=cells(p+mottle(p*.3)*.4,3.); id=v.y; pat=v.x; h=.3+.7*(1.-smoothstep(0.,.8,v.z));
  } else if(gTer==${ASH}||gTer==${FIRE}){
    vec3 v=cells(p,3.5); id=v.y; grout=1.-smoothstep(0.,.07,v.x); h=mix(0.,.6+.4*v.y,smoothstep(0.,.14,v.x));
  }
  return vec4(h,pat,grout,id);
}
float ground(vec2 p){
  float e=edgeAt(p); vec4 c=carve(p,e); float h=c.x;
  ${tier > 1 ? 'h-=(1.-scanH(p))*(gSet==0?.16:.4);' : ''}
  float r=rimAt(p);
  if(gDrop>.01){ // an exposed lip, rounded and chipped
    float chip=textureLod(tWear,vec3(p*.9,1.),gLod).g;
    h=min(h,mix(.15,1.,smoothstep(0.,.05+.09*chip,r)));
  } else { // brass seam standing between neighbours, with a groove inside it
    h=mix(h,1.,1.-smoothstep(.02,.035,r)); h-=.35*(1.-smoothstep(0.,.02,abs(r-.05)));
  }
  return clamp(h,0.,1.);
}
// Terrace walls: coursed blocks under a moulded cap. s = (along, height) in metres.
const float COURSE=${(T.stepM / 2).toFixed(3)};
vec3 wallAt(vec2 s){
  float below=vR.z-s.y;
  vec2 b=vec2(s.x/.5,below/COURSE); b.x+=mod(floor(b.y),2.)*.5; vec2 f=fract(b);
  float j=min(min(f.x,1.-f.x)*.5,min(f.y,1.-f.y)*COURSE), id=h21(floor(b));
  float h=mix(.05,.6+.3*id,smoothstep(0.,.03,j));
  float cap=1.-smoothstep(.07,.085,below);
  float capH=mix(.55,1.,smoothstep(0.,.03,below))*(1.-.5*(1.-smoothstep(0.,.012,abs(below-.075))));
  return vec3(mix(h,capH,cap),id,cap);
}
float flank(vec2 s){ return clamp(wallAt(s).x${tier > 1 ? '-(1.-textureLod(tStoneN,s*.8,gLod).b)*.3' : ''},0.,1.); }
`;
}

export function body(t, tier, detail) {
  // One loop walks the view ray, refines the hit, tests the shadow ray and measures the slope,
  // so the height field is compiled once.
  const march = (fn, exit) => t ? `
    float D=DEPTH*fade;
    if(fade>.01){
      vec2 dir=-Vt.xy/max(Vt.z,.18)*D; // travel over the full depth
      float zEnd=1.; bool open=false; ${exit}
      float n=pomSteps(Vt.z,fade), dz=zEnd/n, z0=0., z1=0., g0=0., g1=0., sh=0., eps=max(.006,px*.8);
      vec2 ld=Lt.xy/max(Lt.z,.25)*D; vec4 hs=vec4(0.);
      int mode=0, i=0; // 0 march, 1 refine, 2 shadow, 3 slope
      for(int it=0;it<POM_MAX+POM_REFINE+POM_SHADE+8;it++){
        vec2 S; float z=0., f=0.;
        if(mode==0){ z=float(i)*dz; S=P+dir*z; }
        else if(mode==1){ z=.5*(z0+z1); S=P+dir*z; }
        else if(mode==2){ f=float(i+1)/float(max(POM_SHADE,1)); z=z1*f; S=P+ld*z; }
        else S=P+(i==0?vec2(eps,0.):i==1?vec2(-eps,0.):i==2?vec2(0.,eps):vec2(0.,-eps));
        float gap=1.-${fn}(S);
        if(mode==0){
          g1=gap-z; z1=z;
          if(g1<=.002||float(i)>=n){
            if(g1>.002&&open) discard;
            mode=POM_REFINE>0&&i>0&&g1<=.002?1:2; i=0;
          } else { z0=z; g0=g1; i++; continue; }
        } else if(mode==1){
          float gm=gap-z; if(gm<=0.){z1=z;g1=gm;}else{z0=z;g0=gm;}
          if(++i<POM_REFINE) continue; mode=2; i=0;
        } else if(mode==2){
          sh=max(sh,((z1-z)-gap)*(1.-f*.5));
          if(++i<POM_SHADE) continue; mode=3; i=0; continue;
        } else { hs[i]=-gap; if(++i<4) continue; break; }
        // leaving the search
        if(z1>0.) z1=mix(z0,z1,clamp(g0/max(g0-g1,1e-5),0.,1.));
        P+=dir*z1;
        if(POM_SHADE==0||Lt.z<=.05||z1<=.05) mode=3;
      }
      sunk=z1*fade;
      azSunVis=mix(1.,1.-smoothstep(.03,.35,sh)*.8,fade);
      slope=clamp(vec2(hs.x-hs.y,hs.z-hs.w)/(2.*eps)*D,-2.5,2.5);
    }` : '';
  return /* glsl */`
  float cell=floor(vI.x+.5); float edge=vI.y; int ter=int(vI.z+.5); float side=vI.w;
  vec4 own=texture2D(tCell,vec2((cell+.5)/uN,.25)); vec4 hl=texture2D(tCell,vec2((cell+.5)/uN,.75));
  vec3 col=vA; vec3 emit=vec3(0.); float rgh=.38, met=0., occ=1.; vec3 tilt=vec3(0.);
  float rnd=h21(vec2(cell,3.1));
  float dist=length(cameraPosition-vW); vec3 V=(cameraPosition-vW)/dist;
  vec3 dWx=dFdx(vW), dWy=dFdy(vW); float dEx=dFdx(vI.y), dEy=dFdy(vI.y);
  float px=max(length(dWx),length(dWy));
  float aa=fwidth(edge)*1.2+.002;
  gTer=ter; gRnd=rnd; gDrop=vR.w; gStyle=int(mod(floor(rnd*4.)+uStyle,4.));
  bool soil=ter==${FOREST}||ter==${MARSH}||ter==${BLOOM}, burnt=ter==${ASH}||ter==${FIRE};
  gSet=soil?1:burnt?2:0; gRep=soil||burnt?.6:.45;
  gLod=clamp(log2(max(px*220.,1.)),0.,6.);
  float sunk=0.; vec2 slope=vec2(0.);
  if(side>.5){
    vec2 T2=vR.xy; vec3 Tw=vec3(T2.x,0.,T2.y), Nw=vec3(vL.x,0.,vL.y);
        vec2 P=vec2(vI.y,vW.y);
    ${t ? `{ vec3 Vt=vec3(dot(V,Tw),V.y,dot(V,Nw)), Lt=vec3(dot(uSun,Tw),uSun.y,dot(uSun,Nw));
      const float DEPTH=.05; float fade=pomFade(DEPTH,dist);
      ${march('flank', `
        if(dir.y>1e-5){ float z=(vR.z-P.y)/dir.y; if(z<zEnd){zEnd=max(z,0.);open=true;} }
        float lim=dir.x>0.?vE.y:vE.x; if(abs(dir.x)>1e-5&&lim<50.){ float z=lim/abs(dir.x); if(z<zEnd){zEnd=z;open=true;} }`)} }` : ''}
    vec3 w=wallAt(P); vec2 su=P*.8, sx=vec2(dot(dWx.xz,T2),dWx.y)*.8, sy=vec2(dot(dWy.xz,T2),dWy.y)*.8;
    float st=textureGrad(tStone,su,sx,sy).r; vec3 sm=textureGrad(tStoneM,su,sx,sy).rgb; vec3 sn=textureGrad(tStoneN,su,sx,sy).rgb; occ=sm.r;
    float below=vR.z-P.y, above=P.y-vR.w;
    float band=(1.-smoothstep(.012,.018+px,abs(below-.05)))*(1.-smoothstep(.05,.15,px)*.6);
    float joint=1.-smoothstep(.1,.5,w.x);
    col=vA*(.55+.6*st)*(.85+.3*w.y)*(1.-joint*.45); col=mix(col,col*1.15,w.z);
    col=mix(col,uInlay*.8,band*.8); met=band; rgh=mix(.3+sm.g*.8,.3,band);
    // weathering runs down from the lip; the cap's edge is rubbed pale
    vec3 wb=textureGrad(tWear,vec3(P*vec2(.5,.25),1.),sx,sy).rgb;
    col*=1.-smoothstep(.5,.9,wb.r)*.35; col*=1.+.35*(1.-smoothstep(0.,.012+.03*wb.g,below));
    col*=mix(.55,1.,clamp(above/.4,0.,1.)); occ*=mix(.5,1.,clamp(above/.3,0.,1.))*(1.-sunk*.4);
    vec2 tl=(sn.xy-.5)*.7-slope*.8; tilt=Tw*tl.x+vec3(0.,tl.y,0.);
    emit+=own.rgb*own.a*.25*(1.-smoothstep(0.,.15,below));
  } else {
    vec2 P=vW.xz; gC=vW.xz-vL.xy; gP0=P; gE0=edge;
    float det=dWx.x*dWy.z-dWx.z*dWy.x;
    gEG=abs(det)>1e-10?vec2(dEx*dWy.z-dEy*dWx.z,dEy*dWx.x-dEx*dWy.x)/det:-vR.xy;
    if(dot(gEG,gEG)>16.) gEG=-vR.xy;
    ${t ? `if(ter!=${WATER}){ vec3 Vt=vec3(V.x,V.z,V.y), Lt=vec3(uSun.x,uSun.z,uSun.y);
      float DEPTH=soil||burnt||ter==${WALL}?.075:.05; float fade=pomFade(DEPTH,dist);
      ${march('ground', `float toward=dot(dir,vR.xy); if(gDrop>.01&&toward>1e-5){ float z=rimAt(P)/toward; if(z<zEnd){zEnd=max(z,0.);open=true;} }`)}
      edge=clamp(edgeAt(P),0.,1.); }` : ''}
    vec2 L=P-gC; float rim=max(rimAt(P),0.);
    vec2 tuv=P*gRep, tx=dWx.xz*gRep, ty=dWy.xz*gRep;
    vec3 stone=soil?textureGrad(tSoil,tuv,tx,ty).rgb:burnt?textureGrad(tCinder,tuv,tx,ty).rgb*6.:textureGrad(tStone,tuv,tx,ty).rgb;
    vec3 orm=soil?textureGrad(tSoilM,tuv,tx,ty).rgb:burnt?textureGrad(tCinderM,tuv,tx,ty).rgb:textureGrad(tStoneM,tuv,tx,ty).rgb;
    vec2 bump=vec2(0.);
    ${detail || t ? 'vec3 sn=soil?textureGrad(tSoilN,tuv,tx,ty).rgb:burnt?textureGrad(tCinderN,tuv,tx,ty).rgb:textureGrad(tStoneN,tuv,tx,ty).rgb; bump=(sn.xy*2.-1.)*(soil||burnt?.45:.3);' : ''}
    float grain=soil?dot(stone,vec3(.3,.59,.11))*5.:stone.r; occ=orm.r;
    vec4 cv=carve(P,edge); float pat=cv.y, grout=cv.z, id=cv.w;
    vec3 wa=textureGrad(tWear,vec3(P*.31,0.),dWx.xz*.31,dWy.xz*.31).rgb, wb=textureGrad(tWear,vec3(P*.6,1.),dWx.xz*.6,dWy.xz*.6).rgb;
    if(ter==${PLAIN}){
      if(gStyle==1) col*=.85+.3*id;
      col=mix(col,vB*(.85+.3*rnd),pat*.75);
    } else if(ter==${WALL}){ col=vA*(.8+.3*id); rgh=.75;
    } else if(ter==${FOREST}){
      col=mix(vA,vB,id)*(.7+.5*wa.g); rgh=.7; azScatter=vec3(.3,.5,.15);
    } else if(ter==${MARSH}){
      float wet=smoothstep(.62,.7,id);
      col=mix(vA*(.7+.5*id),vec3(.05,.08,.07),wet*.8); rgh=mix(.8,.08,wet); bump*=1.-wet*.8; slope*=1.-wet;
    } else if(ter==${WATER}){
      vec2 q=P*1.6; float t=uTime*.6;
      float w1=vn(q+vec2(t,-t*.7)), w2=vn(q*1.9-vec2(t*.8,t));
      bump=vec2(w1-.5,w2-.5)*.35;
      // the bed lies below, bent by the surface
      float deep=.08+.3*smoothstep(0.,.6,edge);
      vec2 B=P-V.xz/max(V.y,.35)*deep*.75+bump*.25;
      float caus=pow(1.-abs(vn(B*2.1+w1+t*.3)*2.-1.),6.);
      vec3 bed=cells(B,6.); float peb=.6+.5*bed.y*smoothstep(0.,.12,bed.x);
      col=mix(vA*.35,vB*.8,smoothstep(.0,.7,edge)*.3+(1.-smoothstep(0.,.35,edge))*.7)*mix(peb,1.,smoothstep(.1,.7,edge)*.7);
      emit+=vB*caus*.12; col+=vB*caus*.25; rgh=.06; met=.1;
      col+=vec3(.5,.6,.6)*.2*vE.y*(1.-smoothstep(0.,.04+.08*w1,rim));
    } else if(ter==${GRID}){
      col=mix(vA*.8,vB,id*.5); col=mix(col,uInlay,pat); met=pat*.8; rgh=.3;
      emit+=vec3(.3,.7,1.)*pat*(.25+.25*sin(uTime*2.-length(P)));
    } else if(ter==${BLOOM}){
      col=mix(vA,vB,smoothstep(.6,.9,id))*(.75+.8*pat); emit+=vB*.18*(.5+.5*sin(uTime*1.5+id*6.))*smoothstep(.1,.3,pat); rgh=.5;
      azScatter=vec3(.8,.6,.7); azThin=.3;
    } else if(burnt){
      col=vA*(.6+.6*id); rgh=.9;
      float heat=ter==${FIRE}?1.:.12; emit+=vec3(1.,.32,.06)*grout*heat*(1.5+sin(uTime*5.+id*20.)*.6)*2.;
      if(ter==${FIRE}) emit+=vec3(1.,.25,.05)*.35*vn(P*3.+uTime*2.);
      grout=0.;
    }
    if(ter!=${WATER}){
      col*=clamp(.72+.5*grain,.5,1.5); col*=1.-grout*.3; occ*=(1.-grout*.5)*(1.-sunk*.35);
      rgh=clamp((soil&&ter!=${MARSH}?max(rgh,.8):rgh)+(orm.g-(soil||burnt?.9:.4))*1.2+grout*.25,.08,1.);
      if(!soil&&!burnt){
        // handling marks: smudges and hairline scratches in the polish
        float gloss=1.-smoothstep(.3,.7,rgh); rgh+=(wa.g-.5)*.2*gloss+wa.b*.22*gloss; col+=wa.b*.02*gloss;
        // age: grime in the hollows, the odd crack, rubbed and chipped lips
        col*=mix(vec3(1.),vec3(.62,.56,.5),clamp(sunk*.8+(1.-cv.x)*.5,0.,1.)*(.4+.6*wa.r));
        float crack=wb.b*step(.6,h21(vec2(cell,8.3))); col*=1.-crack*.55; occ*=1.-crack*.5;
        float worn=gDrop>.01?(1.-smoothstep(0.,.02+.07*wb.g,rim)):0.;
        col=mix(col,col*1.35+.04,worn*.6); rgh=mix(rgh,.6,worn*.5);
        // moss creeps in from neighbouring growth
        col=mix(col,vec3(.08,.12,.04),vE.x*(1.-smoothstep(0.,.35,rim+(wa.g-.5)*.4))*.55);
      }
      // battle scars left where pieces fell
      float scar=hl.g;
      if(scar>.01){ float s=scar*(1.-smoothstep(.2,.95,length(L)+(wa.r-.5)*.7+(wb.g-.5)*.3)); col=mix(col,vec3(.03,.025,.02),s*.75); col*=1.-wb.b*scar; rgh=mix(rgh,.9,s); }
    } else occ=1.;
    // ownership: a stained wash and a bright border
    float o=own.a;
    if(o>.01){
      float nbc=floor(vL.z+.5);
      vec4 other=nbc<0.?vec4(0.):texture2D(tCell,vec2((nbc+.5)/uN,.25));
      float border=clamp(length(other.rgb-own.rgb)*3.+(1.-other.a),0.,1.);
      float lum=dot(col,vec3(.3,.59,.11));
      col=mix(col,own.rgb*(.22+lum*1.2),.36*o);
      float rimm=(1.-smoothstep(.05,.05+aa*2.+.02,edge))*mix(.18,1.,border);
      float inner=(1.-smoothstep(.0,.45,edge))*border;
      col=mix(col,own.rgb,clamp(rimm*.85+inner*.25,0.,1.)*o);
      emit+=own.rgb*(rimm*1.1+inner*.22+.03)*o;
    }
    // brass seam between cells
    float seam=1.-smoothstep(.018,.018+aa+.01,edge);
    if(ter!=${WATER}){ col=mix(col,uInlay*.7,seam*.8); met=max(met,step(.5,seam)); rgh=mix(rgh,.3,seam); }
    // highlights
    int hk=int(hl.r*255.+.5);
    if(hk>0){
      vec3 hc=hk==1?vec3(.35,.85,1.):hk==2?vec3(1.,.22,.15):hk==3?vec3(1.,.75,.3):hk==4?vec3(1.,.95,.8):hk==5?vec3(.5,1.,.5):hk==6?vec3(1.):hk==7?vec3(1.,.4,.1):vec3(1.,.85,.3);
      float pulse=.75+.25*sin(uTime*4.);
      float fill=hk==6?.12:hk==7?.10+.12*step(.5,fract((P.x+P.y)*1.5)):.16;
      float ring=1.-smoothstep(.05,.16,edge);
      float k=(hk==5||hk==8||hk==4)?pulse:1.;
      if(hk==8) ring+=(1.-smoothstep(0.,.06,abs(fract(edge*1.5-uTime*.8)-.5)))*.8;
      col=mix(col,hc,fill*.8);
      emit+=hc*(fill+ring*1.3+(1.-smoothstep(0.,.5,edge))*.25)*k;
    }
    vec2 tl=bump-slope*.7; tilt=vec3(tl.x,0.,tl.y);
  }
  col=mix(col,vec3(dot(col,vec3(.33)))*.25,uAsh); emit*=1.-uAsh; rgh=mix(rgh,.9,uAsh);
  diffuseColor.rgb=col;`;
}
