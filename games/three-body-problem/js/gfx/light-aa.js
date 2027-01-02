// Antialiasing after the grade: an edge-directed filter that works on a single frame, a temporal resolve that
// steadies shimmer while the camera moves, and contrast-adaptive sharpening with grain on the way out.

const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
// Sub-pixel offsets in pixels for frame n.
export const jitter = (n, spread = 0.8) => { const i = (n % 8) + 1; return [(halton(i, 2) - 0.5) * spread, (halton(i, 3) - 0.5) * spread]; };

// Edge-directed filter (after FXAA 3.11): finds which way an edge runs, walks along it to both ends and blends across.
export const edgeAA = steps => `
float L(vec2 uv){ return textureLod(tSrc, uv, 0.).a; }
vec3 edgeAA(vec2 uv, vec4 M, float amount){
  float n=L(uv+vec2(0,uPx.y)), s=L(uv-vec2(0,uPx.y)), e=L(uv+vec2(uPx.x,0)), w=L(uv-vec2(uPx.x,0));
  float mx=max(max(max(n,s),max(e,w)),M.a), mn=min(min(min(n,s),min(e,w)),M.a), range=mx-mn;
  if (range<max(.04,mx*.12)) return M.rgb;
  float nw=L(uv+vec2(-uPx.x,uPx.y)), ne=L(uv+uPx), sw=L(uv-uPx), se=L(uv+vec2(uPx.x,-uPx.y));
  float eh=abs(nw+sw-2.*w)+2.*abs(n+s-2.*M.a)+abs(ne+se-2.*e), ev=abs(nw+ne-2.*n)+2.*abs(w+e-2.*M.a)+abs(sw+se-2.*s);
  bool hor=eh>=ev;
  float l1=hor?s:w, l2=hor?n:e, g1=abs(l1-M.a), g2=abs(l2-M.a);
  bool first=g1>=g2; float grad=.25*max(g1,g2);
  float stp=hor?uPx.y:uPx.x; float avg;
  if (first){ stp=-stp; avg=.5*(l1+M.a); } else avg=.5*(l2+M.a);
  vec2 c=uv; if (hor) c.y+=stp*.5; else c.x+=stp*.5;
  vec2 off=hor?vec2(uPx.x,0):vec2(0,uPx.y);
  vec2 a=c-off, b=c+off; float ea=L(a)-avg, eb=L(b)-avg; bool da=abs(ea)>=grad, db=abs(eb)>=grad;
  for(int i=0;i<${steps};i++){
    if (da&&db) break;
    float k=i<3?1.:i<6?1.5:2.5;
    if(!da){ a-=off*k; ea=L(a)-avg; da=abs(ea)>=grad; }
    if(!db){ b+=off*k; eb=L(b)-avg; db=abs(eb)>=grad; }
  }
  float d1=hor?uv.x-a.x:uv.y-a.y, d2=hor?b.x-uv.x:b.y-uv.y;
  bool nearA=d1<d2; float o=.5-min(d1,d2)/(d1+d2);
  if (((nearA?ea:eb)<0.)==(M.a<avg)) o=0.;
  float f=(2.*(n+s+e+w)+nw+ne+sw+se)/12.; f=sat(abs(f-M.a)/range); f=f*f*(3.-2.*f); f=f*f*.6;
  o=max(o,f)*amount;
  vec2 q=uv; if (hor) q.y+=o*stp; else q.x+=o*stp;
  return textureLod(tSrc,q,0.).rgb;
}`;

// Temporal resolve. History is carried along by the camera's motion, and by the motion of the people nearest the lens.
// It is clipped to what the neighbourhood allows and dropped where the depth no longer matches.
export const MOVERS = 4;
export const TAA = `
uniform sampler2D tSrc, tHist; uniform vec2 uPx; uniform mat4 uReproj, uCamW; uniform vec4 uTaa; // history weight, edge filter, jitter xy in uv
uniform vec4 uMovA[${MOVERS}], uMovB[${MOVERS}]; uniform int uMovN;
${edgeAA(6)}
vec3 ycc(vec3 c){ return vec3(dot(c,vec3(.25,.5,.25)), dot(c,vec3(.5,0,-.5)), dot(c,vec3(-.25,.5,-.25))); }
vec3 rgb(vec3 c){ return vec3(c.x+c.y-c.z, c.x+c.z, c.x-c.y-c.z); }
vec3 hist(vec2 uv){
  // five-tap Catmull-Rom keeps the history sharp
  vec2 sz=1./uPx, p=uv*sz, t=floor(p-.5)+.5, f=p-t;
  vec2 w0=f*(-.5+f*(1.-.5*f)), w1=1.+f*f*(-2.5+1.5*f), w2=f*(.5+f*(2.-1.5*f)), w3=f*f*(-.5+.5*f), w12=w1+w2;
  vec2 t0=(t-1.)*uPx, t3=(t+2.)*uPx, t12=(t+w2/w12)*uPx;
  vec3 r=textureLod(tHist,vec2(t12.x,t0.y),0.).rgb*w12.x*w0.y+textureLod(tHist,vec2(t0.x,t12.y),0.).rgb*w0.x*w12.y+textureLod(tHist,t12,0.).rgb*w12.x*w12.y
    +textureLod(tHist,vec2(t3.x,t12.y),0.).rgb*w3.x*w12.y+textureLod(tHist,vec2(t12.x,t3.y),0.).rgb*w12.x*w3.y;
  return max(r/(w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y),0.);
}
void main(){
  vec4 M=textureLod(tSrc,vUv,0.);
  float d0=textureLod(tDepth,vUv,0.).x, z0=min(linZ(d0),2000.);
  vec3 cur=uTaa.y>0.?edgeAA(vUv,M,uTaa.y):M.rgb;
  if (uTaa.x<=0.){ gl_FragColor=vec4(cur,z0); return; }
  vec3 m1=vec3(0.), m2=vec3(0.), lo=vec3(9.), hi=vec3(-9.); float dmin=d0, dmax=d0; vec2 duv=vUv;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 uv=vUv+vec2(i,j)*uPx; vec3 c=ycc(textureLod(tSrc,uv,0.).rgb); m1+=c; m2+=c*c; lo=min(lo,c); hi=max(hi,c);
    if (i*j!=0){ float d=textureLod(tDepth,uv,0.).x; dmax=max(dmax,d); if(d<dmin){dmin=d;duv=uv;} }
  }
  m1/=9.; vec3 sd=sqrt(max(m2/9.-m1*m1,0.));
  vec4 pr=uReproj*vec4(duv*2.-1.,dmin*2.-1.,1.);
  vec2 vel=duv-(pr.xy/pr.w*.5+.5); float moving=0.;
  if (uMovN>0){
    float zn=linZ(dmin); vec3 w=(uCamW*vec4((duv*2.-1.)*uTan*zn,-zn,1.)).xyz;
    for(int i=0;i<${MOVERS};i++){ if(i>=uMovN) break;
      vec3 q=w-uMovA[i].xyz;
      if (dot(q.xz,q.xz)<uMovA[i].w*uMovA[i].w && q.y>-.05 && q.y<2.1){ vel+=uMovB[i].xy; moving=uMovB[i].z; break; } }
  }
  vec2 huv=vUv-vel;
  if (pr.w<=0. || any(lessThan(huv,vec2(0.)))||any(greaterThan(huv,vec2(1.)))){ gl_FragColor=vec4(cur,z0); return; }
  float speed=length(vel/uPx);
  vec3 h=ycc(hist(huv)), c=ycc(cur);
  // something that stood in front has moved away
  float zh=textureLod(tHist,huv,0.).a, zn=min(linZ(dmin),2000.), zf=min(linZ(dmax),2000.);
  float lost=max(smoothstep(.08,.25,(zn-zh)/zn), smoothstep(.15,.4,(zh-zf)/zf));
  vec3 ext=sd*mix(1.25,.75,max(sat(speed/16.),moving))+.003;
  vec3 bl=max(m1-ext,lo-.003), bh=min(m1+ext,hi+.003), mid=.5*(bl+bh); ext=.5*(bh-bl)+1e-4;
  vec3 dv=h-mid; vec3 u=abs(dv/ext); float mxu=max(u.x,max(u.y,u.z));
  if (mxu>1.) h=mid+dv/mxu;
  float w=uTaa.x*mix(1.,.6,sat(speed/12.))*mix(1.,.8,moving)*(1.-lost*.85);
  gl_FragColor=vec4(sat3(rgb(mix(c,h,w))),z0);
}`;

// Final pass: optional edge filter, contrast-adaptive sharpening, grain.
export const finalAA = (steps, edge) => `
uniform sampler2D tSrc; uniform vec2 uPx; uniform float uSharp, uOn, uEdgeK, uGrain, uTime;
${edge ? edgeAA(steps) : ''}
void main(){
  vec4 M=textureLod(tSrc,vUv,0.); vec3 c=M.rgb;
  if (uOn>0.){
    ${edge ? 'c=edgeAA(vUv,M,uEdgeK);' : ''}
    if (uSharp>0.){
      vec3 n=textureLod(tSrc,vUv+vec2(0,uPx.y),0.).rgb, s=textureLod(tSrc,vUv-vec2(0,uPx.y),0.).rgb, e=textureLod(tSrc,vUv+vec2(uPx.x,0),0.).rgb, w=textureLod(tSrc,vUv-vec2(uPx.x,0),0.).rgb;
      vec3 mn=min(min(min(n,s),min(e,w)),M.rgb), mx=max(max(max(n,s),max(e,w)),M.rgb);
      vec3 amp=sqrt(sat3(min(mn,1.-mx)/max(mx,1e-3)));
      vec3 k=-amp*uSharp*.2;
      vec3 sh=(M.rgb+(n+s+e+w)*k)/(1.+4.*k);
      c=sat3(c+(sh-M.rgb));
    }
  }
  if (uGrain>0.){ float gr=(hash12(gl_FragCoord.xy+fract(uTime)*311.)+hash12(gl_FragCoord.yx*1.37+fract(uTime*.71)*173.)-1.)*uGrain; c+=gr*(1.-abs(luma(c)*2.-1.)*.7); }
  gl_FragColor=vec4(c,1.);
}`;
