import { NOISE, ENV } from './common.js';

// Volumetric clouds. A tileable weather map places them; sunlight reaching
// each region is baked into a coarse 3D volume, and two short taps per step
// add the crisp local self-shadowing.
export const CTILE = 32768;

const SHAPE = `
uniform sampler2D uWeather;
uniform sampler3D uVol;
uniform vec4 uLayer; // base m, thickness m, extinction 1/m, shape repeats per tile
uniform vec4 uShape; // erosion, anvil, edge hardness, base rounding
uniform float uSea;  // >0: solid cloud sea whose nominal top is this fraction
#define CTILE ${CTILE}.
float sat(float x){return clamp(x,0.,1.);}

float cloudBase(vec3 p,vec4 w,float lod,out float hn){
  float hf=(p.y-uLayer.x)/uLayer.y;
  hn=hf/max(w.g,.05);
  if(hf<=0.||hf>=1.||w.r<.01) return 0.;
  vec3 q=p*(uLayer.w/CTILE);
  vec4 nz=textureLod(uVol,q,lod);
  vec4 nm=textureLod(uVol,q*3.+.31,lod+.5);
  float n=nz.r*.62+nm.r*.38;
  n=sat((n-.5)*1.5+.5);
  // vertical profile
  if(uSea>0.){
    // heightfield-like sea: solid below the local top, billows carved by noise
    float topm=w.g*uLayer.y, hm=hf*uLayer.y;
    float depth=(topm-hm);
    float tall=sat((w.g-uSea)*2.5);
    float amp=mix(420.,1500.,tall);
    float nn=n;
    if(tall>0.){ nn=mix(n,sat((textureLod(uVol,q*.5+.17,lod).r*.6+n*.5-.55)*1.6+.5),tall); }
    float d=(depth+(nn-.5)*amp*1.5-tall*250.)/(amp*.6);
    hn=sat(.25+hf*1.2-max(depth,0.)/1500.);
    return sat(d)*sat(hf/uShape.w);
  }
  float bottom=sat(hf/uShape.w);
  float top=sat((1.-hn)/.7);
  float grad=bottom*top;
  float cov=w.r;
  float anvil=uShape.y*w.a*sat((hf-.6)/.2)*sat((1.-hf)/.12);
  float c=max(cov*grad,anvil*.8);
  float d=sat((n - (1.-c))/max(c,1e-3));
  return d*sat(c*1.5);
}
`;

const WEATHER = NOISE + `
uniform vec4 uW;  // coverage, seed, period, tower bias
uniform vec4 uW2; // min top, max top, cellular mix, deck fill
uniform vec4 uW3; // lane clearing width (uv), lane max top, deck relief, 0
void main(){
  int seed=int(uW.y); int per=int(uW.z);
  vec2 w=vec2(fbm(vUv,per,4,seed+1),fbm(vUv,per,4,seed+2))*.08;
  float base=fbm(vUv+w,per,5,seed)*1.3+.5;
  // individual cells with their own heights
  float cov=0., top=0.;
  for(int L=0;L<2;L++){
    int P=per*(L==0?2:4);
    vec2 x=(vUv+w*.6)*float(P); ivec2 i=ivec2(floor(x)); vec2 f=fract(x);
    for(int b=-1;b<=1;b++)for(int a=-1;a<=1;a++){
      ivec2 id=wrapi(i+ivec2(a,b),P)+seed*13+L*101;
      vec2 r=h2(id); float t=h1(id+71), t2=h1(id+171);
      if(t>uW.x*(L==0?1.:.8))continue;
      float cxl=fract((float(i.x+a)+r.x)/float(P)+.5)-.5;
      vec2 d=vec2(a,b)+r-f;
      float rad=(L==0?.75:.6)*(.6+.6*t2);
      float v=sat1(1.-length(d)/rad);
      float c=smoothstep(0.,.55,v);
      float ht=mix(uW2.x,uW2.y,pow(t2,mix(2.5,.6,uW.w)))*(L==0?1.:.6);
      ht=max(ht,uW2.x*.8)*sqrt(sat1(v*1.8));
      if(uW3.x>0.&&abs(cxl)<uW3.x+rad/float(P)*.6){ if(L==0||t2>.3) continue; }
      cov=max(cov,c); top=max(top,ht*step(.001,c));
    }
  }
  float fcov=smoothstep(1.-uW.x-.15,1.-uW.x+.25,base);
  float ftop=mix(uW2.x,uW2.y,sat1(base*1.2-.1))*(.5+.5*fcov);
  cov=mix(fcov,cov,uW2.z); top=mix(ftop,top,uW2.z);
  if(uW3.x>0.){ float lx=abs(fract(vUv.x+.5)-.5); top=min(top,mix(uW3.y,1.,smoothstep(uW3.x*.5,uW3.x*1.3,lx))); }
  if(uW3.w>0.){
    // unbroken sea of cloud with rolling relief; towers rise out of it
    float rel=fbm(vUv+w,per*3,5,seed+30)*1.6;
    vec2 cl=worley((vUv+w*.5)*float(per*5),per*5,seed+5);
    float dtop=uW2.x*(1.+rel*uW3.z+(0.45-cl.x)*uW3.z);
    // towers flanking the lane
    float tw=0.;
    int P=per*2;
    vec2 x=(vUv+w*.35)*float(P); ivec2 i=ivec2(floor(x)); vec2 f=fract(x);
    for(int b=-1;b<=1;b++)for(int a=-1;a<=1;a++){
      ivec2 id=wrapi(i+ivec2(a,b),P)+seed*7;
      vec2 r=h2(id)*.6+.2; float t=h1(id+71), t2=h1(id+171);
      if(t>uW.x)continue;
      float lx=abs(fract((float(i.x+a)+r.x)/float(P)+.5)-.5);
      float rad=.45+.45*h1(id+9);
      if(lx<uW3.x+rad/float(P)*.7)continue;
      vec2 dv=(vec2(a,b)+r-f); dv.x*=.8+.5*t/uW.x; float dd=length(dv)/rad+(fbm(vUv,per*6,3,seed+77))*.5;
      float prof=sqrt(sat1(1.-dd*dd));
      float ht=mix(.45,uW2.y,sat1(t2*.8+uW.w*.3));
      tw=max(tw,mix(dtop,ht,smoothstep(1.05,.2,dd))*(.75+.25*prof));
    }
    float lx2=abs(fract(vUv.x+.5)-.5);
    tw*=smoothstep(uW3.x*.6,uW3.x*1.6,lx2);
    o=vec4(1.,clamp(max(tw,dtop),.05,1.),base,0.); return;
  }
  if(uW2.w>0.){
    float rel=fbm(vUv+w,per*3,5,seed+30)*1.4;
    float deck=uW2.w*smoothstep(-.55,-.15,rel+.25*(uW2.w-.5)+ (base-.5));
    float dtop=uW2.x*(1.+rel*uW3.z);
    top=max(top*smoothstep(0.,.3,cov),dtop); cov=max(cov,deck);
  }
  o=vec4(cov,max(top,.05),base,0.);
}`.replace('void main(){', 'float sat1(float x){return clamp(x,0.,1.);}\nvoid main(){');

// Spread tall towers outward for anvils; soften tops.
const WEATHER2 = `
uniform sampler2D uSrc;
void main(){
  vec4 c=texture(uSrc,vUv); float an=0., tp=c.g, ws=1.;
  tp=c.g*c.r; ws=c.r+1e-3; float mx=0.;
  for(int i=0;i<16;i++){
    float a=float(i)*2.4; float r=.004+.03*float(i)/16.;
    vec4 s=texture(uSrc,vUv+vec2(cos(a),sin(a))*r);
    an=max(an,smoothstep(.6,.85,s.g)*s.r*(1.-float(i)/20.));
    if(i<6){tp+=s.g*s.r;ws+=s.r;}
  }
  o=vec4(c.r,max(c.r>.01?mix(c.g,tp/ws,.5):tp/ws,.05),c.b,an);
}`;

const BAKE = SHAPE + `
uniform float uZ; uniform vec3 uSun;
float dens(vec3 p){ float hn; return cloudBase(p,textureLod(uWeather,p.xz/CTILE,1.),1.5,hn); }
void main(){
  vec3 p=vec3(vUv.x*CTILE,uLayer.x+uZ*uLayer.y,vUv.y*CTILE);
  float od=0., t=250., prev=150.;
  for(int i=0;i<12;i++){
    vec3 q=p+uSun*t; if(q.y>uLayer.x+uLayer.y)break;
    od+=dens(q)*(t-prev); prev=t; t*=1.4;
  }
  float up=0.; t=100.; prev=0.;
  for(int i=0;i<6;i++){ up+=dens(p+vec3(0,t,0))*(t-prev); prev=t; t*=1.9; }
  o=vec4(dens(p),clamp(od*uLayer.z/40.,0.,1.),clamp(up*uLayer.z/40.,0.,1.),1.);
}`;

const SHADOW = `
uniform sampler3D uCloudVol;
void main(){
  float s=0.;
  for(int i=0;i<16;i++) s+=texture(uCloudVol,vec3(vUv,(float(i)+.5)/16.)).r;
  o=vec4(exp(-s*.8),0.,0.,1.);
}`;

export const CLOUD_MARCH = SHAPE + `
uniform sampler3D uCloudVol;
uniform vec4 uCloudLit;   // sun gain, ambient gain, forward glow, multi-scatter
uniform vec3 uCloudAmbTop;
uniform vec3 uCloudAmbBot;
uniform vec2 uWind;
uniform vec4 uFlash;
uniform vec3 uFlashCol;

float hg(float c,float g){ float g2=g*g; return (1.-g2)/pow(1.+g2-2.*g*c,1.5); }

float cloudDens(vec3 p,vec4 w,float lod,bool detail,out float hn){
  float b=cloudBase(p,w,lod,hn);
  if(b<=0.||!detail) return b;
  vec3 q=p*(uLayer.w*7./CTILE);
  vec4 dn=textureLod(uVol,q,lod);
  float det=dn.g*.6+dn.b*.4;
  float e=(uSea>0.?1.-det:mix(det*.8,1.-det,sat(hn*6.)))*uShape.x;
  return sat(sat((b-e)/max(1.-e,.1))*uShape.z);
}

vec4 marchClouds(vec3 ro,vec3 rd,float tmax,float jit,int steps,float maxDist,out float tHit){
  tHit=-1.;
  float y0=uLayer.x, y1=uLayer.x+uLayer.y;
  float t0=0.,t1=maxDist;
  if(abs(rd.y)>1e-5){ float a=(y0-ro.y)/rd.y, b=(y1-ro.y)/rd.y; t0=max(min(a,b),0.); t1=min(max(a,b),maxDist); }
  else if(ro.y<y0||ro.y>y1) return vec4(0,0,0,1);
  t1=min(t1,tmax);
  if(t1<=t0) return vec4(0,0,0,1);
  vec3 off=vec3(uWind.x,0.,uWind.y);
  ro+=off;
  float cth=dot(rd,uSunDir);
  float ph=mix(hg(cth,.75),hg(cth,-.2),.5);
  ph=min(ph,6.)*uCloudLit.z+ (1.-uCloudLit.z);
  float ph2=mix(1.,hg(cth,.4),.5);
  vec3 acc=vec3(0); float T=1., tw=0., ws=0.;
  float base=(t1-t0)/float(steps);
  float minStep=max(uLayer.y/float(steps)*1.2,25.);
  float t=t0+ (minStep+t0*.012)*jit;
  int empty=0;
  int lim=uSea>0.?steps*2:steps+steps/2;
  for(int i=0;i<steps*2;i++){
    if(t>t1||i>=lim)break;
    float ds=clamp(minStep+t*.018,minStep,max(base*1.5,minStep));
    vec3 p=ro+rd*t;
    vec4 w=textureLod(uWeather,p.xz/CTILE,0.);
    float hf=(p.y-y0)/uLayer.y;
    if(uSea>0.){ float gap=(hf-w.g)*uLayer.y-mix(330.,1150.,sat((w.g-uSea)*2.5)); if(gap>0.){ t+=clamp(gap*.5,ds,900.); continue; } ds=min(ds*(40./float(steps)+.2),max(minStep*.5,40.)+t*.016); }
    else if((w.r<.01||hf>w.g*1.05+.02)&&!(uShape.y>0.&&w.a>.01&&hf>.6)){ t+=ds*2.5; continue; }
    float lod=clamp(log2(max(t,1.)/2500.),0.,3.);
    float hn;
    float b=cloudBase(p,w,lod,hn);
    if(b<=0.){ t+=ds*(uSea>0.?1.2:1.5); empty=1; continue; }
    if(uSea>0.&&empty==1){ empty=2; t-=ds*(.3+.6*jit); continue; }
    if(uSea>0.&&T>.98) ds*=.6;
    float d=cloudDens(p,w,lod,true,hn);
    if(d>.003){
      vec4 cv=textureLod(uCloudVol,vec3(p.x/CTILE,p.z/CTILE,hf),0.);
      float h2;
      float l1=cloudDens(p+uSunDir*45.,w,lod,true,h2);
      float l2=cloudBase(p+uSunDir*160.,w,lod+1.,h2);
      float od=(l1*70.+l2*160.)*uLayer.z+cv.g*40.;
      float sun=exp(-od)*ph + exp(-od*.25)*.5*ph2*uCloudLit.w + exp(-od*.06)*.18*uCloudLit.w;
      float powder=mix(.55,1.,sat(od*.5+d*.5));
      sun*=mix(powder,1.,sat(cth));
      float ao=exp(-cv.b*40.*.08);
      float hgt=sat(hn);
      vec3 amb=mix(uCloudAmbBot,uCloudAmbTop,sat(hgt*.7+ao*.5))*(.45+.55*ao)*(.7+.3*(1.-d));
      vec3 L=uSunCol*sun*uCloudLit.x+amb*uCloudLit.y;
      if(uFlash.w>0.){ vec3 fd=(p-off)-uFlash.xyz; L+=uFlashCol*uFlash.w/(1.+dot(fd,fd)/1.5e6); }
      float ext=d*uLayer.z*(1.-smoothstep(maxDist*.6,maxDist,t));
      if(uSea>0.) ext*=smoothstep(20.,250.,t);
      float st=exp(-ext*ds);
      float wgt=T*(1.-st);
      acc+=L*wgt; tw+=t*wgt; ws+=wgt; T*=st;
      if(T<.03){ acc/= (1.-T); ws/=(1.-T); tw/=(1.-T); T=0.; break; }
    }
    t+=ds;
  }
  if(ws>1e-4){
    tHit=tw/ws;
    vec3 col=acc/ws;
    col=mix(col,fogColor(rd),fogAmount(rd,tHit)*.9);
    acc=col*(1.-T);
  }
  return vec4(acc,T);
}
`;

export function bakeClouds(G, cfg, vol, sunDir, res = 128) {
  const gl = G.gl;
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
  const w0 = G.target(512, 512, gl.RGBA8, { wrap: 'repeat' });
  let p = G.pass(WEATHER, '', 'weather');
  G.bind(w0); p.use().all({ uW: cfg.weather, uW2: cfg.weather2, uW3: cfg.weather3 || [0, 1, 0.5, 0] }); G.fullscreen();
  gl.deleteProgram(p.p);
  const weather = G.target(512, 512, gl.RGBA8, { wrap: 'repeat', mips: true });
  p = G.pass(WEATHER2, '', 'weather2');
  G.bind(weather); p.use().set('uSrc', w0); G.fullscreen();
  gl.deleteProgram(p.p);
  let topAt = null;
  if (cfg.weather3?.[3]) { // CPU copy of tower heights, for placing lightning
    const px = new Uint8Array(512 * 512 * 4);
    gl.readPixels(0, 0, 512, 512, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const cell = v => ((Math.floor((v / CTILE) * 512) % 512) + 512) % 512;
    topAt = (x, z) => cfg.layer[0] + (px[(cell(z) * 512 + cell(x)) * 4 + 1] / 255) * cfg.layer[1];
  }
  G.mip(weather.color); G.free(w0);
  const nz = Math.max(16, Math.round(res / 4));
  const cvol = G.texture3D(res, res, nz, gl.RGBA8, null, { wrap: 'repeat' });
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
  const u = { uWeather: weather, uVol: vol, uLayer: cfg.layer, uShape: cfg.shape, uSea: cfg.weather3?.[3] ? cfg.weather2[0] : 0 };
  p = G.pass(BAKE, '', 'cloudbake');
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, res, res);
  p.use().all(u).set('uSun', sunDir);
  for (let z = 0; z < nz; z++) {
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, cvol.tex, 0, z);
    p.set('uZ', (z + 0.5) / nz); G.fullscreen();
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteProgram(p.p);
  const shadow = G.target(res, res, gl.RGBA8, { wrap: 'repeat', mips: true });
  p = G.pass(SHADOW, '', 'cloudshadow');
  G.bind(shadow); p.use().set('uCloudVol', cvol); G.fullscreen();
  gl.deleteProgram(p.p); G.mip(shadow.color);
  return { weather, cvol, shadow, topAt, u: { ...u, uCloudVol: cvol }, free() { G.free(weather); G.free(cvol); G.free(shadow); } };
}

export const CLOUD_FS = ENV + CLOUD_MARCH + `
uniform mat4 uInvVP;
uniform sampler2D uDepth;
uniform float uJit;
uniform float uMaxDist;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
void main(){
  vec3 rd=normalize((uInvVP*vec4(vUv*2.-1.,0.,1.)).xyz);
  float z=texture(uDepth,vUv).r;
  float tmax=1e9;
  if(z<1.){ vec4 b=uInvVP*vec4(vUv*2.-1.,z*2.-1.,1.); tmax=length(b.xyz/b.w); }
  float th;
  o=marchClouds(uCam,rd,tmax,fract(ign(gl_FragCoord.xy)+uJit),STEPS,uMaxDist,th);
}`;
