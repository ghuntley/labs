// The drawn language of the future's displays, shared by wall screens and floating panels.
// ui(p, size, kind, seed, t) returns (ink, accent, backing) for a point p in metres from the centre.
export const UI_GLSL = /* glsl */`
float uh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float uh1(float n){ return uh(vec2(n,n*.37+1.7)); }
float uAA;
float sq(float x){ return x*x; }
float ln(float d, float w){ float a=max(uAA,1e-5); return (1.-smoothstep(w-a,w+a,abs(d)))*min(1.,w/a*1.2+.15); }
float fl(float d){ return 1.-smoothstep(-uAA,uAA,d); }
float sdBox(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
float seg(vec2 p, vec2 a, vec2 b){ vec2 pa=p-a, ba=b-a; return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.)); }
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }

// rows of glyph-like marks that read as text from a distance
float glyphs(vec2 p, vec2 b, float rows, float seed, float t){
  vec2 q=(p+b)/(2.*b); if(q.x<0.||q.x>1.||q.y<0.||q.y>1.) return 0.;
  float r=floor(q.y*rows), y=fract(q.y*rows); float len=.35+.65*uh(vec2(r,seed));
  float cw=rows*b.x/b.y*1.6; float c=floor(q.x*cw), x=fract(q.x*cw);
  float word=step(.18,uh(vec2(floor(c/4.+uh(vec2(r,seed))*3.),r+seed)));
  float g=uh(vec2(c,r+seed*7.));
  float m=step(.3,y)*step(y,.72)*step(.12,x)*step(x,.88)*word*step(q.x,len);
  float detail=step(.35,fract(g*7.+floor(y*6.)*.37+floor(x*3.)*.21));
  float far=smoothstep(.25,.8,uAA*rows/(2.*b.y)*2.);
  return mix(m*(.45+.55*detail), .28*step(q.x,len), far);
}
float ticks(vec2 p, float r, float n, float len, float w){ float a=atan(p.y,p.x)/6.2832*n; float d=(fract(a)-.5)/n*6.2832*r; return ln(d,w)*step(abs(length(p)-r),len); }
float arc(vec2 p, float r, float w, float a0, float a1){ float a=fract(atan(p.y,p.x)/6.2832-a0); return ln(length(p)-r,w)*step(a,a1); }
float bars(vec2 p, vec2 b, float n, float seed, float t){
  vec2 q=(p+b)/(2.*b); if(q.x<0.||q.x>1.||q.y<0.||q.y>1.) return 0.;
  float c=floor(q.x*n), x=fract(q.x*n); float h=.15+.8*uh(vec2(c,seed))*(.75+.25*sin(t*(.7+uh1(c+seed))+c));
  return step(.2,x)*step(x,.8)*(step(q.y,h)*(.35+.5*q.y/h)+step(abs(q.y-h-.06),.02));
}
float wave(vec2 p, vec2 b, float seed, float t, float w){
  vec2 q=p/b; if(abs(q.x)>1.||abs(q.y)>1.) return 0.;
  float x=q.x*4.+t*.8+seed; float y=(sin(x)*.4+sin(x*2.3+seed)*.25+sin(x*5.1+t)*.12)*(1.-q.x*q.x*.5);
  float grid=ln((fract(q.x*4.)-.5)*b.x/4.,w*.4)*.25+ln((fract(q.y*2.)-.5)*b.y/2.,w*.4)*.25;
  return ln((q.y-y)*b.y*.8,w)+step(q.y,y)*.08+grid;
}
float gauge(vec2 p, float r, float v, float w){
  float a=fract(.625-atan(p.y,p.x)/6.2832);
  return ln(length(p)-r,w)*step(a,.75)*.25+ln(length(p)-r,w*2.2)*step(a,.75*v)+ticks(p,r*1.18,40.,r*.05,w*.5)*.5;
}

vec3 ui(vec2 p, vec2 S, float kind, float seed, float t){
  vec2 h=S*.5; float u=min(S.x,S.y), w=u*.005; vec3 o=vec3(0.);
  float k=mod(kind,6.);
  // frame: corner brackets, a hairline and a header
  float d=sdBox(p,h-w*3.,u*.04);
  o.z=fl(d);
  vec2 ap=abs(p); float corner=step(h.x-u*.14,ap.x)*step(h.y-u*.14,ap.y);
  o.x+=ln(d,w*.6)*.35+ln(d,w*1.6)*corner;
  float hy=h.y-u*.11;
  o.x+=ln(p.y-hy,w*.5)*step(ap.x,h.x-u*.05)*.5;
  o.x+=glyphs(p-vec2(-h.x+u*.3,hy+u*.045),vec2(u*.24,u*.022),1.,seed+3.,t)*1.2;
  for(int i=0;i<3;i++) o.y+=fl(length(p-vec2(h.x-u*(.08+.04*float(i)),hy+u*.045))-u*.009)*(.4+.6*step(.3,fract(t*.4+float(i)*.3+seed)));
  vec2 c=vec2(0.,-u*.04), q=p-c; vec2 B=vec2(h.x-u*.06,h.y-u*.12);
  bool wide=S.x>S.y*1.15;
  vec2 m=wide?vec2(-B.x+B.y,0.):vec2(0.,B.y-B.x*.8); float R=wide?B.y*.92:B.x*.8;
  vec2 sc=wide?vec2(B.y*.95+u*.02,0.):vec2(0.,-B.y+ (B.y*2.-R*2.2)*.5), sb=wide?vec2(B.x-B.y-u*.04,B.y*.92):vec2(B.x,(B.y*2.-R*2.2)*.45);
  vec2 r=q-m; float rr=length(r);
  if(k<.5){ // vital signs
    vec2 e=q-vec2(0.,B.y*.35); vec2 eb=vec2(B.x,B.y*.55);
    if(abs(e.x)<eb.x&&abs(e.y)<eb.y){
      float x=(e.x/eb.x*.5+.5); float ph=fract(x*3.+seed);
      float y=.5*exp(-sq((ph-.5)*40.))-.15*exp(-sq((ph-.54)*40.))+.1*exp(-sq((ph-.3)*14.))+.12*exp(-sq((ph-.72)*10.));
      float sweep=fract(t*.3+seed); float age=fract(sweep-x);
      o.x+=ln((e.y/eb.y-y-.0)*eb.y*.5,w*1.3)*(1.-age*.85)*step(.03,age);
      o.x+=(ln((fract(x*12.)-.5)*eb.x/6.,w*.4)+ln((fract(e.y/eb.y*3.)-.5)*eb.y/3.,w*.4))*.15;
    }
    for(int i=0;i<3;i++){ vec2 g=q-vec2((float(i)-1.)*B.x*.62,-B.y*.6); float gr=min(B.y*.3,B.x*.25); o.y+=gauge(g,gr,.5+.4*sin(t*.3+float(i)*2.+seed),w); }
  } else if(k<1.5){ // star chart
    o.x+=ln(rr-R,w)*.8+ln(rr-R*.66,w*.5)*.35+ln(rr-R*.33,w*.5)*.35+ticks(r,R*1.04,72.,R*.025,w*.6)*.6;
    o.x+=(ln(r.x,w*.4)+ln(r.y,w*.4))*step(rr,R)*.25;
    vec2 s=rot(t*.03+seed)*r/R;
    if(rr<R){
      vec2 g=s*5., id=floor(g); vec2 f=fract(g)-.5-(vec2(uh(id),uh(id+5.))-.5)*.6; float st=uh(id+9.+seed);
      o.x+=step(.72,st)*(fl(length(f)/5.*R-w*(.6+st*1.6))+exp(-length(f)*12.)*.25);
      vec2 prev=vec2(-.6,-.3);
      for(int i=0;i<6;i++){ vec2 nx=prev+vec2(.22,(uh1(float(i)+seed)-.45)*.5); o.x+=ln(seg(s,prev,nx)*R,w*.6)*.5; o.y+=fl(length(s-nx)*R-w*2.5); prev=nx; }
      vec2 tg=vec2(.25,.3); o.y+=ln(length(s-tg)*R-R*(.08+.02*sin(t*3.)),w*1.2);
    }
    o.y+=arc(r,R*1.1,w*1.5,fract(t*.05),.18);
    o.x+=glyphs(q-sc-vec2(0.,sb.y*.4),vec2(sb.x,sb.y*.55),9.,seed,t)*.8;
    o.x+=bars(q-sc+vec2(0.,sb.y*.62),vec2(sb.x,sb.y*.32),14.,seed,t)*.8;
  } else if(k<2.5){ // telemetry
    vec2 a=vec2(B.x*.58,B.y*.5);
    o.x+=bars(q-vec2(-B.x+a.x,B.y*.45),a,18.,seed,t);
    o.x+=wave(q-vec2(-B.x+a.x,-B.y*.58),vec2(a.x,B.y*.38),seed,t,w);
    vec2 cc=vec2(B.x*.62,0.); float cw=B.x*.34;
    for(int i=0;i<6;i++){ float y=B.y*(.8-float(i)*.32); vec2 g=q-vec2(cc.x,y); float v=.2+.75*uh1(float(i)*3.+seed);
      o.x+=glyphs(g-vec2(0.,B.y*.08),vec2(cw,B.y*.04),1.,seed+float(i),t)*.7;
      o.x+=fl(sdBox(g+vec2(0.,B.y*.04),vec2(cw,w*1.5),w))*.2;
      o.y+=fl(sdBox(g+vec2(cw*(1.-v),B.y*.04),vec2(cw*v,w*1.5),w)); }
  } else if(k<3.5){ // signals
    for(int i=0;i<3;i++){ float y=B.y*(.62-float(i)*.64); vec2 g=q-vec2(-B.x*.25,y);
      float v=wave(g,vec2(B.x*.72,B.y*.27),seed+float(i)*4.,t*(1.+float(i)*.4),w); if(i==1) o.y+=v; else o.x+=v;
      vec2 gg=q-vec2(B.x*.76,y); o.x+=gauge(gg,min(B.y*.22,B.x*.18),.3+.6*uh1(float(i)+seed)*(.8+.2*sin(t+float(i))),w); }
  } else if(k<4.5){ // helm: a wire globe in gimbals
    o.x+=ln(rr-R,w)*.7+ticks(r,R*.95,90.,R*.02,w*.5)*.5+ticks(r,R*.93,12.,R*.05,w);
    o.y+=arc(r,R*1.06,w*2.,fract(-t*.07+seed),.3)+arc(r,R*1.06,w*2.,fract(-t*.07+seed+.5),.08);
    float gr=R*.7;
    if(rr<gr*1.02){
      vec2 s=r/gr; float z=sqrt(max(1.-dot(s,s),0.));
      for(int f=0;f<2;f++){ vec3 n=vec3(s,f==0?z:-z); n.yz=rot(.4)*n.yz; n.xz=rot(t*.2+seed)*n.xz;
        float lo=atan(n.z,n.x)/6.2832*12., la=asin(clamp(n.y,-1.,1.))/3.1416*8.;
        float g=max(ln((fract(lo)-.5)/12.*6.2832*gr*max(z,.2),w*.6),ln((fract(la)-.5)/8.*3.1416*gr*max(z,.2),w*.6));
        o.x+=g*(f==0?.55:.15)*step(rr,gr); }
      o.x+=ln(rr-gr,w);
    }
    vec2 e1=rot(.5+t*.1)*r; e1.y*=3.; o.y+=ln((length(e1)-R*.85)/2.,w)*.8;
    vec2 sp=rot(-(.5+t*.1))*vec2(cos(t*.6)*R*.85,sin(t*.6)*R*.85/3.); o.y+=fl(length(r-sp)-w*4.);
    o.x+=glyphs(q-sc-vec2(0.,sb.y*.5),vec2(sb.x,sb.y*.42),7.,seed+1.,t)*.8;
    for(int i=0;i<4;i++){ vec2 g=q-sc-vec2((mod(float(i),2.)-.5)*sb.x,-sb.y*(.3+.42*floor(float(i)/2.))); vec2 bb=vec2(sb.x*.44,sb.y*.16);
      float bd=sdBox(g,bb,u*.015); float on=step(.6,uh1(float(i)+floor(t*.5)+seed)); o.y+=ln(bd,w)*.8+fl(bd)*.25*on; o.x+=glyphs(g,bb*vec2(.7,.3),1.,float(i)+seed,t); }
  } else { // a list of records beside a portrait frame
    o.x+=glyphs(q-vec2(B.x*.3,0.),vec2(B.x*.65,B.y*.9),14.,seed,t)*.8;
    vec2 g=q-vec2(-B.x*.68,B.y*.35); vec2 bb=vec2(B.x*.28,B.y*.55);
    o.x+=ln(sdBox(g,bb,u*.02),w)*.7;
    float head=length((g-vec2(0.,bb.y*.2))/vec2(1.,1.25))-bb.x*.38, body=length((g+vec2(0.,bb.y*.95))/vec2(1.,.9))-bb.x*.8;
    o.x+=fl(max(min(head,body),sdBox(g,bb,u*.02)))*.3;
    o.y+=bars(q-vec2(-B.x*.68,-B.y*.62),vec2(bb.x,B.y*.3),8.,seed,t)*.8;
  }
  o.xy*=o.z;
  return o;
}`;
