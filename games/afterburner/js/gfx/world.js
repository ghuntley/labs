import { ENV, BRDF } from './common.js';
import { WX, WZ, MAP, UPSCALE, BAKE_HEIGHT, BAKE_LIGHT, albedoShader } from './terrain.js';

export const TERRAIN_COMMON = MAP + `
uniform sampler2D uHeight;
uniform sampler2D uLight;
uniform sampler2D uAlbedo;
`;

const TERRAIN_VS = TERRAIN_COMMON + `
layout(location=0) in vec2 aXZ;
uniform mat4 uVP;
uniform vec3 uCam;
uniform vec3 uGrid;
uniform float uTexelM;
out vec3 vRel;
void main(){
  vec2 xz=uGrid.xy+aXZ;
  float r=max(abs(aXZ.x),abs(aXZ.y));
  float spacing=uGrid.z+r*GROWTH;
  float lod=max(log2(spacing/uTexelM),0.);
  float h=max(decodeH(textureLod(uHeight,tUv(xz),lod)),0.);
  vec2 d=xz-uCam.xz;
  h-=dot(d,d)/12742000.;
  vRel=vec3(xz.x,h,xz.y)-uCam;
  gl_Position=uVP*vec4(vRel,1.);
}`;

const TERRAIN_FS = ENV + BRDF + TERRAIN_COMMON + `
in vec3 vRel;
out vec4 o;
uniform sampler2D uNoise;
uniform sampler2D uRock;
uniform sampler2D uCanopy;
uniform sampler2D uWater;
uniform sampler2D uCloudShadow;
uniform vec4 uWaterA; // deep colour, wave strength
uniform vec4 uWaterB; // scatter colour, absorption per metre
uniform vec4 uWaterC; // foam, reflection, glitter, shore foam
uniform vec4 uMat;    // detail, snow, lava glow, canopy
uniform vec4 uCS;     // 1/tile, strength, 0, altitude
uniform vec3 uLamps[4]; uniform vec3 uLampCol[4];

float sat(float x){return clamp(x,0.,1.);}
float hsh(float n){ return fract(sin(n*127.1+3.7)*43758.5453); }
float cloudShadow(vec3 p){
  vec2 q=p.xz+uSunDir.xz*((uCS.w-p.y)/max(uSunDir.y,.08));
  return mix(1.,textureLod(uCloudShadow,q*uCS.x,1.).r,uCS.y);
}
float sunVis(vec4 t,float h,float soft){ return smoothstep(-soft,soft,h-t.b); }
vec3 lamps(vec3 rel,vec3 n){
  vec3 c=vec3(0);
  for(int i=0;i<4;i++){ vec3 d=uLamps[i]-rel; float q=dot(d,d); c+=uLampCol[i]*max(dot(n,d*inversesqrt(q+1.)),0.)/(1.+q*.002); }
  return c;
}

vec3 landLight(vec3 alb,vec3 n,float ao,float vis,float cav){
  float nl=max(dot(n,uSunDir),0.);
  float occ=ao*ao*(1.5-.5*ao);
  vec3 amb=ambient(n)*occ;
  // light bounced from sunlit surroundings
  amb+=uSunCol*(alb*.5+.03)*(.2+.8*(1.-n.y))*ao*ao*max(uSunDir.y,.15)*.7;
  return alb*(uSunCol*nl*vis+amb);
}

vec3 shadeLand(vec3 p,vec3 rel,float dist,vec3 V,vec4 ht){
  vec2 uv=tUv(p.xz);
  vec4 lt=texture(uLight,uv);
  vec4 al=texture(uAlbedo,uv);
  vec3 alb=al.rgb*al.rgb;
  vec3 n=vec3(lt.x*2.-1.,0.,lt.y*2.-1.); n.y=sqrt(max(1.-dot(n.xz,n.xz),.02));
  vec3 n0=n;
  float h=decodeH(ht), ao=lt.z, cav=lt.a*2.-1.;
  float vis=sunVis(ht,h+3.,7.+dist*.004)*cloudShadow(p);
  float steep=smoothstep(.06,.35,1.-n.y);
  float near=1.-smoothstep(800.,6000.,dist);
  float snow=al.a*step(.01,uMat.y);
  float canopy=al.a*step(.01,uMat.w);
  if(uMat.y>0.) canopy=smoothstep(1.5,1.9,alb.g/(alb.r+1e-3));

  vec3 w=n*n; w*=w; w/=w.x+w.y+w.z;
  const float S1=1./380.;
  vec4 ry=texture(uRock,p.xz*S1);
  vec3 pert=vec3(0); float rh=ry.z, grain=ry.a;
  #ifdef DETAIL
  vec4 rx=texture(uRock,p.zy*S1*vec2(1.,1.3)), rz=texture(uRock,p.xy*S1*vec2(1.,1.3)+.37);
  rh=rx.z*w.x+ry.z*w.y+rz.z*w.z; grain=rx.a*w.x+ry.a*w.y+rz.a*w.z;
  pert=vec3(0.,-(rx.y*2.-1.),-(rx.x*2.-1.))*w.x + vec3(-(rz.x*2.-1.),-(rz.y*2.-1.),0.)*w.z + vec3(-(ry.x*2.-1.),0.,-(ry.y*2.-1.))*w.y;
  if(near>0.){
    const float S2=1./97.;
    vec4 fx=texture(uRock,p.zy*S2+.11), fz=texture(uRock,p.xy*S2+.53), fy=texture(uRock,p.xz*S2);
    vec3 pf=vec3(0.,-(fx.y*2.-1.),-(fx.x*2.-1.))*w.x + vec3(-(fz.x*2.-1.),-(fz.y*2.-1.),0.)*w.z + vec3(-(fy.x*2.-1.),0.,-(fy.y*2.-1.))*w.y;
    pert+=pf*near*.9;
    float fh=fx.z*w.x+fy.z*w.y+fz.z*w.z;
    rh=mix(rh,rh*.6+fh*.4,near);
  }
  #else
  vec4 rx=texture(uRock,vec2(p.x+p.z,p.y*1.3)*S1);
  rh=mix(ry.z,rx.z,steep);
  pert=mix(vec3(-(ry.x*2.-1.),0.,-(ry.y*2.-1.)),vec3(-(rx.x*2.-1.),-(rx.y*2.-1.),-(rx.x*2.-1.)),steep);
  #endif
  float macro=texture(uNoise,p.xz/3100.).r, meso=texture(uNoise,p.xz/700.+p.y/900.).g;
  if(uMat.y>0.){
    // snow settles in hollows and on ledges; rock ribs poke through
    float rib=(rh-.5)*1.5+(meso-.5)*.5;
    float s2=snow*1.25-rib*.55*smoothstep(.1,.4,1.-n0.y)-.12;
    snow=smoothstep(.38,.52,s2);
    alb=mix(alb,vec3(.80,.83,.88),snow);
  }
  float k=uMat.x*mix(.3,1.,steep)*(1.-snow*.6)*(1.-canopy*.7);
  n=normalize(n+pert*k*1.05);
  alb*=mix(1.,.55+.9*rh,sat(k*.9))*(.75+.5*macro)*(.8+.4*meso);
  float micro=mix(1.,.45+.75*rh,sat(k)*.9);
  #ifdef STRATA
  {
    // Per-pixel bedding so steep faces don't show stretched map texels.
    float face=smoothstep(.2,.5,1.-n0.y);
    vec2 cw=vec2(p.x*.6+p.z*.8,-p.x*.8+p.z*.6);
    float y=p.y+texture(uNoise,p.xz/2400.).r*40.+rh*3.;
    float i1=floor(y/31.), f1=fract(y/31.);
    float r1=hsh(i1), r2=hsh(floor(y/9.+r1*7.)), r0=hsh(floor(y/120.)+31.);
    vec3 rockc=mix(vec3(.34,.105,.05),vec3(.47,.21,.09),r1);
    rockc=mix(rockc,vec3(.50,.35,.24),step(.72,r0)*.7);
    rockc=mix(rockc,vec3(.20,.085,.05),step(r0,.2)*.6);
    rockc*=.82+.3*r2;
    vec4 jx=texture(uRock,vec2(p.z/150.,p.y/260.)), jz=texture(uRock,vec2(p.x/150.,p.y/260.)+.5);
    float wx=w.x/(w.x+w.z+1e-3);
    vec4 jr=mix(jz,jx,wx);
    float varnish=texture(uNoise,vec2(cw.x/200.+cw.y/310.,p.y/900.)).g;
    rockc*=(.6+.8*jr.z)*mix(.65,1.1,smoothstep(.35,.6,varnish));
    alb=mix(alb,rockc,face*.85);
    // each bed tilts its own way, catching light as a ledge
    float lip=smoothstep(.75,1.,f1)*.9-smoothstep(.25,0.,f1)*.5;
    vec3 jn=vec3(0.,-(jr.y*2.-1.),0.)+mix(vec3(-(jr.x*2.-1.),0.,0.),vec3(0.,0.,-(jr.x*2.-1.)),wx);
    float fade=1.-smoothstep(1500.,5000.,dist);
    n=normalize(mix(n,normalize(n0+jn*.9+vec3(0.,(lip+(r1-.5)*.5)*.6*fade,0.)),face));
    micro=mix(micro,(.55+.6*jr.z)*mix(1.,.75+.25*smoothstep(0.,.2,f1),fade),face);
  }
  #endif
  if(canopy>.01){
    vec4 c1=texture(uCanopy,p.xz/150.);
    #ifdef DETAIL
    vec4 c2=texture(uCanopy,p.zx/410.+.3);
    #else
    vec4 c2=c1;
    #endif
    float cm=canopy*smoothstep(.0,.25,c1.z+canopy*.6-.3+(c2.z-.5)*.5);
    vec3 cn=normalize(n0+vec3(-(c1.x*2.-1.)-(c2.y*2.-1.)*.6,0.,-(c1.y*2.-1.)-(c2.x*2.-1.)*.6)*1.3);
    n=normalize(mix(n,cn,cm));
    vec3 tint=mix(vec3(.75,.9,.75),vec3(1.3,1.15,.85),c1.a)*(.75+.5*c2.a);
    float crown=c1.z*.65+c2.z*.35;
    alb=mix(alb*(1.-.3*canopy),alb*tint*(.35+1.2*crown),cm);
    micro=mix(micro,.3+.85*crown,cm);
  }
  float wet=smoothstep(5.,.5,h);
  alb*=1.-.4*wet;
  vec3 c=landLight(alb,n,ao*micro,vis,cav);
  c+=alb*lamps(rel,n);
  if(snow>.01){
    vec3 hv=normalize(uSunDir+V);
    c+=uSunCol*snow*vis*(pow(max(dot(n,hv),0.),40.)*.12);
    c+=alb*snow*uSkyAmb*.15;
  }
  if(uMat.z>0.&&al.a>.01){
    float fl=texture(uNoise,p.xz/260.+vec2(uTime*.004,uTime*.006)).g;
    float cr=texture(uRock,p.xz/120.).z;
    float lv=smoothstep(.15,.8,al.a+(fl-.5)*.8+(cr-.5)*.6);
    float heat=lv*(.55+.9*fl);
    c+=mix(vec3(1.,.12,.01),vec3(1.,.45,.08),sat(heat-.5))*heat*heat*uMat.z;
  }
  return c;
}

vec3 cheapLand(vec3 q){
  vec2 uv=tUv(q.xz);
  vec4 ht=textureLod(uHeight,uv,1.), lt=textureLod(uLight,uv,1.), al=textureLod(uAlbedo,uv,2.);
  vec3 n=vec3(lt.x*2.-1.,0.,lt.y*2.-1.); n.y=sqrt(max(1.-dot(n.xz,n.xz),.02));
  vec3 c=landLight(mix(al.rgb*al.rgb,vec3(.8,.83,.88),smoothstep(.3,.6,al.a)*step(.01,uMat.y)),n,lt.z,sunVis(ht,decodeH(ht)+5.,15.),0.);
  return c+vec3(1.,.25,.03)*al.a*uMat.z*.5;
}

vec3 shadeWater(vec3 p,vec3 rel,float dist,vec3 V,vec4 ht){
  vec2 xz=p.xz, uv=tUv(xz);
  float depth=max(-decodeH(ht),0.);
  float t=uTime, str=uWaterA.a;
  mat2 rot=mat2(.8,.6,-.6,.8);
  vec4 w1=texture(uWater,xz/420.+vec2(.003,.002)*t);
  vec4 w0=texture(uWater,mat2(.6,-.8,.8,.6)*xz/233.+vec2(.004,-.005)*t);
  vec4 w2=texture(uWater,rot*xz/131.+vec2(-.008,.006)*t);
  vec4 w3=texture(uWater,xz/41.+vec2(.02,-.014)*t);
  vec2 s=(w1.xy-.5)*1.1+(w0.yx-.5)*1.0+(w2.xy-.5)*1.2+(w3.xy-.5)*.9;
  #ifdef DETAIL
  vec4 w4=texture(uWater,rot*xz.yx/12.+vec2(.04,.03)*t);
  s+=(w4.xy-.5)*.7;
  #endif
  float gust=texture(uNoise,xz/4200.+t*.002).r;
  float far=dist/(dist+1800.);
  s*=str*(.55+.9*gust)*mix(1.,.45,far)*mix(.5,1.,smoothstep(0.,12.,depth));
  vec3 n=normalize(vec3(-s.x,1.,-s.y));
  // keep normals facing the viewer at grazing angles
  float nv=dot(n,V);
  if(nv<.02){ n=normalize(n+V*(.02-nv)); nv=.02; }
  nv=min(nv,1.);
  float F=.02+.98*pow(1.-nv,5.);
  F*=mix(1.,.8,far);
  vec3 R=reflect(-V,n); R.y=abs(R.y); R=normalize(R);
  vec3 Rs=normalize(mix(R,vec3(-V.x,V.y+.04,-V.z),.55));
  vec3 refl=envCol(Rs,2.5+far*2.+str*3.);
  refl=mix(refl,skyCol(Rs),.35);
  #ifdef REFLECT
  if(uWaterC.y>0.){
    vec2 pert=(w1.xy-.5)*.5+(w0.xy-.5)*.5+(w2.xy-.5)*.5+(w3.xy-.5)*.4;
    vec3 rr=normalize(vec3(-V.x,V.y,-V.z)+vec3(pert.x*.25,pert.y*1.3,pert.x*.25)*(.10+str*.6)*(1.-far*.6));
    rr.y=max(rr.y,.015);
    float d=40.; float hit=-1., pd=d;
    for(int i=0;i<REFLECT;i++){
      vec3 q=p+rr*d;
      float hh=decodeH(textureLod(uHeight,tUv(q.xz),1.5));
      if(hh>q.y){hit=d;break;}
      pd=d; d=d*GROW+10.;
      if(q.y>3200.)break;
    }
    if(hit>0.){
      for(int i=0;i<3;i++){ float m=.5*(pd+hit); vec3 q=p+rr*m; if(decodeH(textureLod(uHeight,tUv(q.xz),1.5))>q.y)hit=m; else pd=m; }
      vec3 lc=applyFog(cheapLand(p+rr*hit),rr,hit);
      refl=mix(refl,lc,uWaterC.y);
    }
  }
  #endif
  float vis=sunVis(ht,2.,10.)*cloudShadow(p);
  vec3 hv=normalize(uSunDir+V);
  float a=clamp(.05+str*.15+far*.12,.04,.35);
  float nl=max(dot(n,uSunDir),0.);
  float Fs=.02+.98*pow(1.-sat(dot(hv,V)),5.);
  vec3 spec=uSunCol*min(D_GGX(max(dot(n,hv),0.),a)*V_Smith(nv,max(nl,.05),a)*Fs*nl*3.14159,40.)*vis*uWaterC.z;

  vec3 sunIn=uSunCol*max(uSunDir.y,.0)*vis;
  vec3 lightIn=sunIn+uSkyAmb;
  vec3 body=uWaterA.rgb*lightIn;
  float crest=sat((w1.z+w2.z+w3.z-1.5)*1.6+.3);
  vec2 vh=normalize(-V.xz+1e-5), sh=normalize(uSunDir.xz+1e-5);
  float toward=pow(max(dot(vh,sh),0.),4.);
  body+=uWaterB.rgb*uSunCol*vis*crest*(.04+.30*toward)*(.4+str*2.);
  if(depth<80.){
    vec3 bed=texture(uAlbedo,uv+n.xz*.0004).rgb; bed*=bed;
    float pathLen=depth*(1./max(sqrt(1.-(1.-nv*nv)*.56),.3)+1.);
    vec3 tr=exp(-pathLen*uWaterB.a*vec3(2.6,1.,.75));
    #ifdef DETAIL
    if(depth<14.&&uWaterB.a<.3){
      float ca=texture(uWater,xz/17.+t*.03).x+texture(uWater,rot*xz/21.-t*.025).y-1.;
      bed*=1.+smoothstep(.1,.35,ca)*.5*exp(-depth*.25)*(1.-smoothstep(200.,1200.,dist));
    }
    #endif
    vec3 under=bed*(sunIn*.9+uSkyAmb)*tr + uWaterB.rgb*lightIn*(1.-exp(-pathLen*uWaterB.a*.8));
    body=mix(under+body*(1.-tr.g),body,smoothstep(30.,80.,depth));
  }
  body+=lamps(rel,vec3(0,1,0))*(uWaterB.rgb+.02);
  vec3 c=body*(1.-F)+refl*F+spec;

  // foam
  float fn=texture(uNoise,xz/90.+n.xz*.05).g*.6+texture(uNoise,xz/23.+t*.01).a*.6;
  float shore=0.;
  if(depth<8.){
    float wv=sin(depth*2.2-t*1.2+w1.z*9.+gust*20.)*.5+.5;
    float edge=smoothstep(1.6,0.,depth);
    shore=sat(edge*1.2+smoothstep(7.,1.,depth)*smoothstep(.55,.95,wv)*.8)*uWaterC.w;
    shore=smoothstep(.45,.8,shore*(fn+.25));
  }
  float caps=0.;
  if(uWaterC.x>0.){ float cn=texture(uNoise,xz/70.+vec2(t*.01,0.)).g; caps=smoothstep(.80,.95,w2.z*.55+w3.z*.45+(cn-.5)*.8+(gust-.5)*.6+(uWaterC.x-.5)*.3)*min(uWaterC.x*1.5,1.)*.45*(1.-far); }
  float foam=sat(shore+caps)*mix(1.,.5,far);
  vec3 fc=vec3(.75)*(uSunCol*(max(uSunDir.y,0.)*.8+.2)*vis+uSkyAmb*1.1);
  return mix(c,fc,foam*.9);
}

void main(){
  float dist=length(vRel);
  vec3 rd=vRel/dist; vec3 V=-rd;
  vec3 p=vRel+uCam;
  vec4 ht=texture(uHeight,tUv(p.xz));
  float h=decodeH(ht);
  vec3 c;
  if(h<=0.) c=shadeWater(vec3(p.x,0.,p.z),vRel,dist,V,ht);
  else { vec2 dd=p.xz-uCam.xz; float gy=p.y+dot(dd,dd)/12742000.; c=shadeLand(vec3(p.x,mix(h,gy,.85),p.z),vRel,dist,V,ht); }
  o=vec4(applyFog(c,rd,dist),1.);
}`;

// Grid centred on the camera: fine in the middle, exponentially coarser outward.
export function terrainGrid(G, n, radius, inner) {
  const v = new Float32Array((n + 1) * (n + 1) * 2);
  const half = n / 2;
  let k = 4;
  for (let i = 0; i < 50; i++) k = Math.log(1 + (radius * k) / (inner * half));
  const f = u => Math.sign(u) * ((inner * half) / k) * (Math.exp(k * Math.abs(u)) - 1);
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    v[(j * (n + 1) + i) * 2] = f((i / n) * 2 - 1);
    v[(j * (n + 1) + i) * 2 + 1] = f((j / n) * 2 - 1);
  }
  const quads = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) quads.push([Math.hypot(i - half + .5, j - half + .5), i, j]);
  quads.sort((a, b) => a[0] - b[0]);
  const idx = new Uint32Array(n * n * 6);
  quads.forEach(([, i, j], q) => {
    const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
    idx.set((i < half) === (j < half) ? [a, c, d, a, d, b] : [a, c, b, b, c, d], q * 6);
  });
  const m = G.mesh(v, [[0, 2]], idx);
  m.inner = inner; m.growth = k / half;
  return m;
}

export function terrainProgram(G, env, q) {
  let d = `#define GROWTH ${(q.growth).toFixed(5)}\n`;
  if (q.detail) d += '#define DETAIL\n';
  if (q.reflect && env.waterC[1] > 0) d += `#define REFLECT ${q.reflect}\n#define GROW ${Math.pow(12000 / 60, 1 / q.reflect).toFixed(4)}\n`;
  if (env.kind === 'canyon') d += '#define STRATA\n';
  return G.program(TERRAIN_VS, TERRAIN_FS, d, 'terrain');
}

function wrapMirror(G, t) {
  const gl = G.gl;
  gl.bindTexture(gl.TEXTURE_2D, t.tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  return t;
}

export function bakeTerrain(G, env, data, sunDir, n) {
  const gl = G.gl;
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
  const nx = n, nz = n * 2;
  const srcT = G.texture(data.nx, data.nz, gl.R32F, { data: data.h, filter: 'nearest' });
  const maskT = wrapMirror(G, G.texture(data.nx / 2, data.nz / 2, gl.R8, { data: data.mask }));
  const run = (fs, rt, u, name, strips = 1) => {
    const p = G.pass(fs, '', name);
    G.bind(rt); p.use().all(u);
    if (strips > 1) {
      gl.enable(gl.SCISSOR_TEST);
      for (let i = 0; i < strips; i++) { gl.scissor(0, (i * rt.h) / strips, rt.w, rt.h / strips); G.fullscreen(); gl.flush(); }
      gl.disable(gl.SCISSOR_TEST);
    } else G.fullscreen();
    gl.deleteProgram(p.p);
  };
  const rawFmt = G.float && G.floatLinear ? gl.RGBA32F : gl.RGBA16F;
  const mk = (fmt, o = {}) => wrapMirror(G, G.target(nx, nz, fmt, { wrap: 'repeat', ...o }));
  const raw = mk(rawFmt);
  const size = [nx, nz];
  run(UPSCALE, raw, { uSrc: srcT, uMask: maskT, uSrcSize: [data.nx, data.nz], uSize: size, uDetail: env.relief ?? 6 }, 'upscale');
  G.free(srcT); G.free(maskT);
  const u = { uH: raw, uSun: sunDir, uSize: size, uMaxH: data.max + 20 };
  const height = mk(gl.RGBA16F, { mips: true });
  run(BAKE_HEIGHT, height, u, 'bakeH', 4);
  G.mip(height.color);
  const light = mk(gl.RGBA8, { mips: true, aniso: 4 });
  run(BAKE_LIGHT, light, u, 'bakeL', 4);
  G.mip(light.color);
  const albedo = mk(gl.RGBA8, { mips: true, aniso: 8 });
  run(albedoShader(env.kind), albedo, { ...u, uL: light }, 'albedo', 2);
  G.mip(albedo.color);

  // Low-res CPU copy of the shadow ceiling.
  const mx = 128, mz = 256;
  const small = G.target(mx, mz, gl.RGBA8, { filter: 'nearest' });
  run(`uniform sampler2D uHeight;
  void main(){ float v=clamp(textureLod(uHeight,vUv,${Math.max(0, Math.log2(nx / mx)).toFixed(1)}).b/4000.,0.,1.)*255.; o=vec4(floor(v)/255.,fract(v),0,1); }`,
  small, { uHeight: height }, 'down');
  const px = new Uint8Array(mx * mz * 4);
  gl.readPixels(0, 0, mx, mz, gl.RGBA, gl.UNSIGNED_BYTE, px);
  G.free(small); G.free(raw);
  const cs = new Float32Array(mx * mz);
  for (let i = 0; i < mx * mz; i++) cs[i] = ((px[i * 4] + px[i * 4 + 1] / 255) / 255) * 4000;
  const sample = (arr, w, h, x, z) => {
    let u = x / WX + 0.5; u = Math.abs(((u % 2) + 2) % 2 - 1); u = 1 - u;
    const fx = Math.min(w - 1.001, Math.max(0, u * w - 0.5)), fz = (z / WZ) * h - 0.5;
    const ix = Math.floor(fx), iz = Math.floor(fz), ax = fx - ix, az = fz - iz;
    const r0 = (((iz % h) + h) % h) * w, r1 = ((((iz + 1) % h) + h) % h) * w;
    return (arr[r0 + ix] * (1 - ax) + arr[r0 + ix + 1] * ax) * (1 - az) + (arr[r1 + ix] * (1 - ax) + arr[r1 + ix + 1] * ax) * az;
  };
  return {
    height, light, albedo, texel: WX / nx,
    heightAt: (x, z) => sample(data.h, data.nx, data.nz, x, z),
    sunAt: (x, y, z) => Math.min(1, Math.max(0, (y - sample(cs, mx, mz, x, z) + 15) / 40)),
    free() { G.free(height); G.free(light); G.free(albedo); },
  };
}
