// Closing shots an encounter can name with "ending". Each is drawn by a
// full-screen ray-traced shader through the renderer's HDR chain.
import { FS_VERT } from './gl.js';

const PLANET = `
in vec2 vUv; out vec4 o;
uniform vec4 uP;   // time, aspect, fade, unused
uniform vec3 uCol, uLand;

float sat(float x){ return clamp(x,0.,1.); }
float h3(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<OCT;i++){ s+=a*n3(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s+a; }
float ridge(vec3 p){ float a=.5,s=0.; for(int i=0;i<OCT;i++){ s+=a*(1.-abs(n3(p)*2.-1.)); p=p*2.1+3.3; a*=.5; } return s+a; }

vec2 sph(vec3 ro, vec3 rd, float r){ float b=dot(ro,rd), c=dot(ro,ro)-r*r, h=b*b-c; if(h<0.) return vec2(-1.); h=sqrt(h); return vec2(-b-h,-b+h); }

const vec3 N=vec3(-.42,.9,.2);   // normal of the cutting plane (normalised in main)

// distance along the ray to one hemisphere; face=1 when the cut face is hit
float hemi(vec3 ro, vec3 rd, vec3 n, out float face){
  face=0.; vec2 t=sph(ro,rd,1.); if(t.y<0.) return -1.;
  float dn=dot(rd,n), on=dot(ro,n);
  float tp=-on/(abs(dn)<1e-5?1e-5:dn);
  if(on+dn*t.x>=0. && t.x>0.) return t.x;
  if(dn>0. && tp>t.x && tp<t.y && tp>0.){ face=1.; return tp; }
  return -1.;
}

void main(){
  float T=uP.x, asp=uP.y;
  vec2 uv=(vUv*2.-1.)*vec2(asp,1.);
  vec3 n=normalize(N);
  vec3 along=normalize(cross(n,vec3(0,0,1)));      // direction the beam travels
  float pull=1.-pow(1.-clamp(T/3.2,0.,1.),3.);
  float dist=mix(1.3, asp<1.? 6.2:3.7, pull)+max(T-3.2,0.)*.1;
  vec3 ro=normalize(vec3(mix(.15,-.1,pull),mix(-.55,.05,pull),1.))*dist;
  vec3 fw=normalize(-ro+vec3(0,mix(.25,0.,pull),0)), rt=normalize(cross(fw,vec3(0,1,0))), up=cross(rt,fw);
  vec3 rd=normalize(fw*1.9+rt*uv.x+up*uv.y);
  vec3 L=normalize(vec3(.8,.45,.45));

  float crack=clamp(T/2.6,0.,1.);
  float cut=clamp((T-2.7)/.5,0.,1.);
  float heat=smoothstep(2.6,3.0,T)*(1.-smoothstep(3.6,6.5,T)*.85);
  float gap=pow(max(T-3.0,0.),1.2)*.06;

  // stars
  vec3 c=vec3(0);
  vec2 sg=rd.xy/(abs(rd.z)+.3)*160.; vec2 si=floor(sg); float sh=h2(si);
  if(sh>.993) c+=vec3(.8,.9,1.)*smoothstep(.35,0.,length(fract(sg)-.5))*(sh-.993)*90.;

  float best=1e9, face=0.; vec3 P=vec3(0), nn=vec3(0); float side=0.;
  for(int i=0;i<2;i++){
    float s=i==0?1.:-1.; vec3 off=n*gap*s+along*gap*.4*s; float f;
    float t=hemi(ro-off,rd,n*s,f);
    if(t>0.&&t<best){ best=t; face=f; P=ro-off+rd*t; nn=n*s; side=s; }
  }
  if(best<1e8){
    if(face<.5){
      vec3 q=normalize(P); vec3 w=q*2.2+vec3(4.,1.,2.);
      float warp=fbm(w*1.3);
      float land=fbm(w+warp*1.2);
      land+=.06+dot(q,vec3(.1,-.2,1.))*.08; float isLand=smoothstep(.46,.49,land);
      float rg=ridge(w*3.+warp);
      vec3 ground=mix(uLand*.9,uLand*vec3(1.25,1.1,.95),smoothstep(.3,.7,fbm(w*6.)));
      ground=mix(ground,vec3(.12,.14,.09),smoothstep(.55,.7,fbm(w*2.+7.))*.5);
      ground*=.4+1.*rg*rg;
      vec3 sea=mix(vec3(.01,.05,.11),vec3(.03,.14,.2),smoothstep(.4,.48,land));
      vec3 alb=mix(sea,ground,isLand);
      float cl=smoothstep(.6,.82,fbm(q*vec3(3.,6.,3.)+warp*1.5+vec3(T*.01,0,0)));
      alb=mix(alb,vec3(.9),cl*.7);
      vec3 bn=normalize(q+(vec3(rg,warp,land)-.5)*.25*isLand);
      float dif=max(dot(bn,L),0.)*smoothstep(-.15,.25,dot(q,L));
      c=alb*dif*1.9+alb*.015;
      c+=vec3(1.,.9,.8)*pow(max(dot(reflect(rd,q),L),0.),60.)*(1.-isLand)*(1.-cl)*.8;
      float fr=pow(1.-max(dot(q,-rd),0.),3.)*mix(1.,smoothstep(0.,.2,dot(q,nn)),cut);
      c+=vec3(.25,.5,1.)*fr*1.4*smoothstep(-.3,.4,dot(q,L));
      c=mix(c,vec3(.3,.5,.9)*dif*1.5,.12);
      // the fissure
      float jag=(fbm(q*5.)-.5)*.16*(1.-cut*.8)+(n3(q*30.)-.5)*.02;
      float d=abs(dot(q,n)+jag);
      float reach=smoothstep(crack*2.4-.2,crack*2.4-.6,acos(clamp(dot(q,normalize(vec3(.1,-.3,1.))),-1.,1.)));
      float wdt=.01+.016*crack+.02*cut;
      float fis=smoothstep(wdt,wdt*.3,d)*reach;
      float br=smoothstep(.035,0.,abs(n3(q*9.)-.5))*smoothstep(.25,0.,d)*reach*(1.-cut);
      c=mix(c,vec3(.01),max(fis,br*.8));
      float fx5=(acos(clamp(dot(q,normalize(vec3(.1,-.3,1.))),-1.,1.))-crack*2.4+.4)*5.; float front=exp(-fx5*fx5)*(1.-cut);
      c+=uCol*(fis*(.6+front*8.)+exp(-d*30.)*front*1.2);
      c+=mix(uCol,vec3(1),.4)*exp(-d*25.)*heat*3.5;
      c+=vec3(1.,.45,.15)*exp(-d*40.)*cut*.8;
    } else {
      float r=length(P);
      float g=fbm(P*8.);
      vec3 rock=mix(vec3(.16,.13,.11),vec3(.4,.33,.27),g)*(.7+.3*sin(r*40.+g*6.));
      c=rock*(.12+.5*max(dot(nn,L),0.))*(.5+g);
      c+=vec3(1.,.4,.1)*smoothstep(.6,.0,r)*g*.9;
      c+=mix(uCol,vec3(1),.3)*heat*heat*1.6;
    }
  }
  // atmosphere halo
  for(int i=0;i<2;i++){
    float s=i==0?1.:-1.; vec3 o2=ro-(n*gap*s+along*gap*.4*s);
    float tc=max(-dot(o2,rd),0.); vec3 cp=o2+rd*tc; float r=length(cp);
    if(r>1. && dot(cp,n*s)>0. && tc<best){ float a=exp(-(r-1.)*28.)*smoothstep(0.,.25,dot(cp,n*s)+ (1.-cut)); c+=vec3(.25,.5,1.)*a*1.3*smoothstep(-.5,.5,dot(cp/r,L)); }
  }
  // the beam that cuts through
  vec3 bo=along*-2.2; float tb;
  { vec3 w0=ro-bo; float b=dot(rd,along), d0=dot(rd,w0), e0=dot(along,w0); float den=max(1.-b*b,1e-4); tb=(e0-b*d0)/den; float ta=max((b*e0-d0)/den,0.);
    float dd=length(ro+rd*ta-(bo+along*tb));
    float head=cut*4.6;
    float on=step(tb,head)*smoothstep(0.,.8,tb)*smoothstep(4.6,3.8,tb)*step(.001,cut)*(1.-smoothstep(3.3,4.2,T));
    float vis=ta<best?1.:.35;
    c+=on*vis*(vec3(1)*exp(-dd*dd*3000.)*6.+uCol*exp(-dd*16.)*2.5+uCol*exp(-dd*6.)*.25); }
  // debris drifting out of the cut
  float tp=-dot(ro,n)/dot(rd,n);
  if(tp>0. && T>3.){
    vec3 q=ro+rd*tp; float age=T-3.;
    vec3 b2=cross(n,along); vec2 pl=vec2(dot(q,along),dot(q,b2));
    for(int k=0;k<5;k++){
      float fk=float(k);
      float tk=(-dot(ro,n)+(fk-2.)*.035*(1.+age))/dot(rd,n);
      if(tk<0.||tk>best) continue;
      vec3 qq=ro+rd*tk; vec2 pp=vec2(dot(qq,along),dot(qq,b2));
      float r=length(pp); float spread=.95+age*(.1+.03*fk);
      vec2 g=pp/spread*(7.+fk*3.)+fk*7.;
      vec2 id=floor(g), f=fract(g)-.5; float hh=h2(id+fk*31.);
      vec2 jit=vec2(h2(id+3.1),h2(id+7.7))-.5;
      vec2 o3=(f-jit*.4)*vec2(1.,1.3); float sz=.12+.2*fract(hh*7.);
      float rock=smoothstep(sz,sz*.6,length(o3)+.05*sin(atan(o3.y,o3.x)*3.+hh*20.))*step(.55,hh);
      float nz=fbm(vec3(pp*3.,fk*3.+age*.15));
      float m=smoothstep(spread*1.35,spread*.75,r+(nz-.5)*.6)*smoothstep(.0,.6,age);
      float lit=.35+.9*smoothstep(-1.2,1.2,pp.x);
      c=mix(c,vec3(.42,.39,.36)*lit,m*smoothstep(.35,.8,nz)*.3);
      c=mix(c,vec3(.6,.55,.5)*lit*(.6+.6*sat(o3.x*4.+.5))+uCol*heat*heat*2.,rock*m);
    }
    if(tp<best) c+=uCol*heat*heat*exp(-length(pl)*1.5)*1.2;
  }
  o=vec4(c*uP.z,1.);
}`;

export const ENDINGS = {
  planetSplit: { fs: PLANET, delay: 1.6, duration: 6.5 },
};

/** Plays an ending over the renderer. */
export class Ending {
  static has(id) { return Object.hasOwn(ENDINGS, id); }
  constructor(R, id, { color = [0.2, 0.55, 1], land = [0.36, 0.26, 0.17] } = {}) {
    this.R = R; this.def = ENDINGS[id]; this.t = 0; this.color = color; this.land = land;
    R.endingProgs ??= {};
    this.prog = R.endingProgs[id] ??= R.G.program('ending-' + id, FS_VERT, this.def.fs, { OCT: R.q.detail ? 6 : 4 });
    this.keep = { rays: R.post.fx.rays, exposure: R.post.fx.exposure };
    R.custom = () => {
      const gl = R.gl; gl.disable(gl.DEPTH_TEST);
      this.prog.use().all({ uP: [this.t, R.W / R.H, 1, 0], uCol: this.color, uLand: this.land });
      R.G.fullscreen();
      R.discard();
    };
    R.post.fx.rays = 0; R.post.fx.exposure = 1;
  }
  get done() { return this.t >= this.def.duration; }
  update(dt) {
    this.t += dt; const f = this.R.post.fx;
    f.blur = 0; f.waves.fill(0); f.impact = 0; f.aberration = 0;
  }
  stop() { this.R.custom = null; Object.assign(this.R.post.fx, this.keep); }
}
