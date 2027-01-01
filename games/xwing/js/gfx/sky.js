// Backdrop: baked nebula, stars, sun, ray-traced planets with atmosphere and rings,
// or an atmospheric sky over an endless sea.
import * as THREE from './three.js';
import { COMMON, ENV } from './glsl.js';
import { fullscreen } from './post.js';
import { assetUrl } from './assets.js';

const VERT = /* glsl */`
varying vec3 vDir; uniform mat4 uInvVP; uniform float uCapture;
void main(){
  vec4 p = uInvVP * vec4(position.xy, 1., 1.);
  vDir = p.xyz / p.w;
  gl_Position = vec4(position.xy, 1., 1.);
}`;

const HEAD = /* glsl */`
${COMMON}
${ENV}
varying vec3 vDir;
uniform float uCapture; uniform sampler2D tNoise; uniform float uPix;
uniform vec3 uSunGlow; uniform float uSunSize;

vec2 sph(vec3 ro, vec3 rd, float r){ float b=dot(ro,rd); float c=dot(ro,ro)-r*r; float h=b*b-c; if(h<0.) return vec2(-1.); h=sqrt(h); return vec2(-b-h,-b+h); }
`;

const SPACE = HEAD + /* glsl */`
uniform samplerCube tSky; uniform float uSkyMax; uniform float uSkyGain; uniform mat3 uSkyRot; uniform float uStars;
uniform vec4 uPlanet;      // centre relative to the viewer, radius
uniform mat3 uPlRot;       // world -> planet
uniform sampler2D tPlA; uniform sampler2D tPlM; uniform sampler2D tRing;
uniform vec3 uAtmo;        // rayleigh coefficients (per radius unit)
uniform vec4 uAtmoP;       // x thickness, y mie, z gain, w patch scale
uniform vec4 uRing;        // inner, outer, opacity
uniform vec4 uMoon; uniform vec3 uPlTint; uniform vec3 uFill;

vec3 stars(vec3 d){
  vec3 c=vec3(0.);
  for(int i=0;i<2;i++){
    float sc = i==0? 60. : 160.;
    vec3 p=d*sc; vec3 id=floor(p); vec3 h=hash33(id+float(i)*31.);
    if(h.x < (i==0?.95:.975)) continue;
    vec3 sp = normalize(id+.25+.5*hash33(id+7.7));
    float a = length(sp-d)/max(uPix,.0007);
    float mag = pow(h.y, i==0?10.:6.)*(i==0?1.6:.22)+.015;
    vec3 tint = mix(vec3(1.,.9,.8), vec3(.82,.9,1.), h.z);
    c += tint*mag*exp(-a*a*3.);
  }
  return c;
}

vec3 backdrop(vec3 d){
  vec3 s = pow(textureLod(tSky, uSkyRot*d, uCapture>.5?3.:0.).rgb, vec3(2.4))*uSkyMax*uSkyGain;
  if(uCapture<.5) s += stars(d)*uStars*(1.-sat(luma(s)*3.));
  return s;
}

vec3 sunDisc(vec3 d){
  float c=dot(d,uSunDir); float a=acos(clamp(c,-1.,1.));
  if(uCapture>.5) return uSunGlow*pow(sat(c),8.)*.15;
  float disc=smoothstep(uSunSize,uSunSize*.8,a);
  return uSunGlow*(disc*60. + exp(-a*28.)*1.2 + exp(-a*7.)*.12 + exp(-a*2.)*.02);
}

// optical depth toward the sun through an exponential shell
float sunDepth(vec3 p, float R, float H){
  float r=length(p); float mu=dot(p,uSunDir)/r; float h=r-R;
  float x = mu*sqrt(r/H*.5);
  // Chapman-like approximation
  float ch = x>=0. ? 1./(x+sqrt(x*x+1.27)) : (2.*exp(min(x*x,20.))-1./(-x+sqrt(x*x+1.27)));
  float hz = -sqrt(max(1.-(R*R)/(r*r),0.));
  float vis = smoothstep(hz-.06,hz+.04,mu);
  return exp(-h/H)*H*sqrt(r/H*1.57)*ch*1.13 + (1.-vis)*1e3*H;
}

vec2 patchUv(vec3 n){ // azimuthal patch centred on +z of planet space
  float a=acos(clamp(n.z,-1.,1.)); vec2 q=n.xy/max(length(n.xy),1e-5);
  return .5+q*a*uAtmoP.w;
}
vec2 eqUv(vec3 n){ return vec2(atan(n.x,n.z)/6.2831853+.5, asin(clamp(n.y,-1.,1.))/PI+.5); }

float ringDens(float r){ float t=(r-uRing.x)/(uRing.y-uRing.x); if(t<0.||t>1.) return 0.; return textureLod(tRing,vec2(t,.25),0.).r*uRing.z; }

vec3 planetSurface(vec3 n, vec3 rd, vec3 lp){
  vec3 L=uSunDir; float nl=dot(n,L);
  vec3 pn=uPlRot*n; vec3 pl=uPlRot*L;
#ifdef GIANT
  vec2 uv=eqUv(pn);
  vec2 uv2=vec2(fract(uv.x+.5),uv.y);
  vec2 gx=dFdx(uv), gy=dFdy(uv); if(abs(gx.x)>.5||abs(gy.x)>.5){gx=dFdx(uv2);gy=dFdy(uv2);}
  vec3 alb=textureGrad(tPlA,uv,gx,gy).rgb*uPlTint;
  float lit=sat((nl+.08)/1.08); lit=pow(lit,.8);
  float mu=sat(dot(n,-rd));
  vec3 c=alb*lit*(.55+.45*pow(mu,.5));
#ifdef RINGS
  vec3 rn=vec3(0,1,0)*uPlRot; // transpose: planet y in world
  float dn=dot(L,rn); float t=-dot(lp,rn)/dn;
  if(t>0.) c*=1.-.85*ringDens(length(lp+L*t)/uPlanet.w);
#endif
  return c*uSunCol*.32 + alb*uFill;
#else
  vec2 uv=patchUv(pn);
  vec3 alb=texture2D(tPlA,uv).rgb*uPlTint;
  vec3 m=texture2D(tPlM,uv).rgb;
  vec2 off=(patchUv(normalize(pn+pl*.004))-uv);
  float cl=smoothstep(.12,.95,m.r)*.92;
  float csh=smoothstep(.12,.95,texture2D(tPlM,uv+off*1.5).r);
  float lit=sat(nl*1.05+.02);
  // cloud self shadowing
  float c2=smoothstep(.12,.95,texture2D(tPlM,uv+off*.5).r)*.92;
  float cshade=clamp(1.- (c2-cl)*2.2,.45,1.25);
  vec3 H=normalize(L-rd);
  float spec=pow(sat(dot(n,H)),180.)*2.5+pow(sat(dot(n,H)),18.)*.12;
  float fres=.02+.98*pow(1.-sat(dot(n,-rd)),5.);
  vec3 g=alb*lit*(1.-.65*csh);
  g+=m.g*(spec*lit+fres*.10*lit)*(1.-csh)*vec3(1.,.95,.85);
  vec3 cc=vec3(.8)*sat(nl*1.1+.06)*cshade;
  g=mix(g,cc,sat(cl*1.1));
  return g*uSunCol*.30 + alb*uFill*(1.-cl*.5);
#endif
}

vec3 atmo(vec3 ro, vec3 rd, float tmax, out vec3 trans){
  float R=uPlanet.w, A=R*(1.+uAtmoP.x), H=R*uAtmoP.x*.22;
  trans=vec3(1.);
  vec2 t=sph(ro,rd,A); if(t.y<0.) return vec3(0.);
  float t0=max(t.x,0.), t1=min(t.y,tmax); if(t1<=t0) return vec3(0.);
  const int N=ATM_N; float ds=(t1-t0)/float(N);
  float mu=dot(rd,uSunDir);
  float pr=.0596831*(1.+mu*mu); float pm=hg(mu,.76);
  vec3 sr=vec3(0.), sm=vec3(0.); float od=0.;
  vec3 beta=uAtmo/H; float bm=uAtmoP.y/H;
  for(int i=0;i<N;i++){
    vec3 p=ro+rd*(t0+ds*(float(i)+.5));
    float h=max(length(p)-R,0.); float dn=exp(-h/H)*ds; od+=dn;
    float ld=sunDepth(p,R,H);
    vec3 att=exp(-(beta*(od+ld)+bm*1.1*(od+ld)*.5));
    sr+=att*dn; sm+=att*dn*exp(-h/(H*.6));
  }
  trans=exp(-(beta*od+bm*od*.5));
  return (sr*beta*pr+sm*bm*pm)*uSunCol*uAtmoP.z;
}

void main(){
  vec3 rd=normalize(vDir);
  vec3 col=backdrop(rd)+sunDisc(rd);
  // moon
  if(uMoon.w>0.){
    vec3 ro=-uMoon.xyz; vec2 t=sph(ro,rd,uMoon.w);
    if(t.x>0.){ vec3 n=normalize(ro+rd*t.x); vec3 a=textureLod(tPlM,eqUv(n.zyx*vec3(1,1,1)),uCapture*3.).rgb;
#ifdef GIANT
      col=a*a*2.*sat(dot(n,uSunDir))*uSunCol*.3;
#endif
    }
  }
  vec3 ro=-uPlanet.xyz; float R=uPlanet.w;
  vec2 t=sph(ro,rd,R);
  float tp=t.x>0.?t.x:1e20;
  // soft limb
  float b=dot(ro,rd); float dmin=length(ro-rd*b);
  vec3 trans; vec3 ins=atmo(ro,rd,tp,trans);
  if(t.x>0.){
    vec3 lp=ro+rd*t.x; vec3 n=lp/R;
    float H=R*uAtmoP.x*.22;
    vec3 sunT=exp(-uAtmo/H*sunDepth(lp*1.0005,R,H));
    vec3 s=planetSurface(n,rd,lp)*mix(vec3(1.),sunT,.8);
    col=s*trans+ins;
  } else col=col*trans+ins;
#ifdef RINGS
  vec3 rn=vec3(0,1,0)*uPlRot; float dn=dot(rd,rn);
  if(abs(dn)>1e-5){
    float tr=-dot(ro,rn)/dn;
    if(tr>0.&&tr<tp){
      vec3 p=ro+rd*tr; float r=length(p)/R; float d=ringDens(r);
      if(d>0.){
        vec3 rc=textureLod(tRing,vec2((r-uRing.x)/(uRing.y-uRing.x),.75),0.).rgb;
        vec2 st=sph(p,uSunDir,R); float sh=st.x>0.?.03:1.;
        float side=dot(uSunDir,rn)*dn<0.?1.:.45; // lit face vs back-lit
        float fwd=pow(sat(dot(rd,uSunDir)),6.)*1.5;
        vec3 c=rc*rc*(side*(.25+abs(dot(uSunDir,rn))*1.1)+fwd)*sh*uSunCol*.28;
        col=mix(col,c,sat(d));
      }
    }
  }
#endif
  gl_FragColor=vec4(col,1.);
}
`;

const AIR = HEAD + /* glsl */`
uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uSea; uniform vec3 uSeaDeep;
uniform vec4 uCloudP; // sun gain, sky gain, opacity
uniform sampler2D tWave; uniform sampler2D tCloud; uniform sampler2D tShore; uniform vec4 uShore; // xy origin, z size

vec3 skyCol(vec3 d, bool disc){
  float y=max(d.y,0.);
  float c=dot(d,uSunDir);
  vec3 s=mix(uHorizon,uZenith,pow(y,.45));
  s+=uFogSun.rgb*(hg(c,uFogP.w)*PI+.25*pow(sat(c*.5+.5),4.));
  if(disc){
    float a=acos(clamp(c,-1.,1.));
    s+=uSunGlow*(smoothstep(uSunSize,uSunSize*.7,a)*40.+exp(-a*20.)*.8);
  }
  return s;
}

// Baked volumetric cloud dome: r sun light, g sky light, b cover.
vec4 clouds(vec3 d, float lod){
  float az=fract(atan(d.z,d.x)/6.2831853);
  float el=asin(clamp(d.y,0.,1.));
  vec2 uv=vec2(az,sqrt(el/1.5707963));
  vec3 c=textureLod(tCloud,uv,lod).rgb;
  vec3 col=uSunCol*c.r*c.r*4.*uCloudP.x + (uZenith*1.6+uHorizon*.35)*c.g*uCloudP.y;
  return vec4(col,c.b*uCloudP.z);
}

void main(){
  vec3 rd=normalize(vDir);
  vec3 ro=uCapture>.5?vec3(0.,600.,0.):cameraPosition;
  vec3 col;
  if(rd.y>-0.0){
    col=skyCol(rd,uCapture<.5);
    vec4 cl=clouds(rd,uCapture>.5?4.:0.);
    col=mix(col,cl.rgb,cl.a);
    col=mix(col,fogColor(rd),(1.-smoothstep(-.01,.16,rd.y))*.9);
  } else {
    float t=-ro.y/min(rd.y,-1e-4);
    vec3 p=ro+rd*t;
    vec2 w=p.xz;
    float fp=t*uPix/max(-rd.y,.02); // pixel footprint in metres
    mat2 r1=mat2(.8,.6,-.6,.8), r2=mat2(.28,-.96,.96,.28);
    vec3 w1=texture2D(tWave,w/610.+uTime*vec2(.002,.0015)).xyz;
    vec2 s0=texture2D(tWave,r2*w/1730.+uTime*vec2(.001,-.0006)).xy*2.-1.;
    vec2 s2=texture2D(tWave,r1*w/173.-uTime*vec2(.005,-.006)).xy*2.-1.;
    vec2 s3=texture2D(tWave,r2*w/41.+uTime*vec2(.015,.011)).xy*2.-1.;
    float gust=texture2D(tNoise,w/5200.).r;
    float amp=.6+.6*gust;
    vec2 sl=((w1.xy*2.-1.)*.4+(s0*r2)*.3+(s2*r1)*.4+(s3*r2)*.3)*amp;
    vec3 n=normalize(vec3(sl.x*.3,1.,sl.y*.3));
    vec3 v=-rd;
    float nv=sat(dot(n,v));
    float F=.02+.98*pow(1.-nv,5.);
    vec3 R=reflect(rd,n); R.y=abs(R.y)+.02;
    vec3 Rn=normalize(R);
    vec3 refl=skyCol(Rn,false);
    vec4 rc=clouds(Rn,5.); refl=mix(refl,rc.rgb,rc.a*.5);
    vec2 su=(w-uShore.xy)/uShore.z;
    vec2 sm=vec2(0.,1.);
    if(su.x>0.&&su.y>0.&&su.x<1.&&su.y<1.) sm=textureLod(tShore,su,2.).rg;
    float shore=sm.r, ssh=mix(1.,sm.g,.6*sat(shore*6.));
    vec3 body=mix(uSeaDeep,uSea,sat(shore*1.1))*(.75+.5*gust)*(.85+.3*w1.z);
    body*=uSunCol*.12*(.4+.6*ssh)+uZenith*.8;
    col=mix(body,refl,max(F,.06)*.8);
    vec3 H=normalize(uSunDir+v);
    float nh=sat(dot(n,H));
    float rough=.09+.10*sat(fp/25.);
    float a2=rough*rough; float dd=nh*nh*(a2-1.)+1.; float D=a2/(PI*dd*dd);
    float spec=D*(.02+.98*pow(1.-sat(dot(v,H)),5.));
    if(uCapture<.5){
      // glitter: sparse round facets whose size follows the pixel footprint
      float lv=log2(max(t*uPix*2.2,1.5));
      float c0=exp2(floor(lv)); float fr=fract(lv);
      float wide=pow(sat(dot(normalize(vec3(n.x*.5,1.,n.z*.5)),H)),45.);
      float gl=0.;
      if(wide>.002) for(int i=0;i<2;i++){
        float cell=c0*(i==0?1.:2.);
        vec2 gp=w/cell; vec2 g=mod(floor(gp),512.);
        vec3 h=hash33(vec3(g,mod(floor(uTime*4.+hash12(g)*7.),64.)));
        vec3 fn=normalize(vec3(n.x+(h.x-.5)*.4,1.,n.z+(h.y-.5)*.4));
        vec2 o=fract(gp)-.25-.5*h.yx;
        float spot=exp(-dot(o,o)*14.);
        gl+=pow(sat(dot(fn,H)),400.)*step(.6,h.z)*spot*(i==0?1.-fr:fr);
      }
      gl*=1.-smoothstep(25.,90.,fp);
      col+=ssh*uSunCol*(min(spec,20.)*.07+gl*(1.5+8.*wide)*(.03+wide*1.3));
      float foam=smoothstep(.95,1.,shore)*smoothstep(.45,.8,texture2D(tNoise,w/60.+uTime*.01).g*.7+w1.z*.4);
      col=mix(col,vec3(.5)*(uSunCol*.15*ssh+uZenith),sat(foam)*.25);
    } else col+=uSunCol*min(spec,20.)*.2;
    col=mix(col,fogColor(rd),fogAmount(ro,rd,t));
  }
  gl_FragColor=vec4(col,1.);
}
`;

export function loadCube(name) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const n = img.width / 3, faces = [];
      for (let i = 0; i < 6; i++) {
        const c = document.createElement('canvas'); c.width = c.height = n;
        c.getContext('2d').drawImage(img, (i % 3) * n, Math.floor(i / 3) * n, n, n, 0, 0, n, n); faces.push(c);
      }
      const t = new THREE.CubeTexture(faces); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
      res(t);
    };
    img.onerror = () => rej(new Error('missing ' + name)); img.src = assetUrl(name);
  });
}

export function makeSky(env, kind, uniforms, q) {
  const defines = { ATM_N: q.sky >= 2 ? 10 : q.sky === 1 ? 6 : 4 };
  if (kind === 'giant') { defines.GIANT = 1; defines.RINGS = 1; }
  const U = v => ({ value: v });
  const u = {
    ...env, uInvVP: U(new THREE.Matrix4()), uCapture: U(0), uPix: U(0.001), uSunGlow: U(new THREE.Color(1, 1, 1)), uSunSize: U(0.01),
    tNoise: U(null), uMoon: U(new THREE.Vector4(0, 0, 0, 0)), ...uniforms,
  };
  const mat = new THREE.ShaderMaterial({ defines, uniforms: u, vertexShader: VERT, fragmentShader: kind === 'air' ? AIR : SPACE, depthWrite: false, depthFunc: THREE.LessEqualDepth });
  const mesh = new THREE.Mesh(fullscreen().geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 10; mesh.matrixAutoUpdate = false;
  const m = new THREE.Matrix4(), v = new THREE.Matrix4();
  mesh.onBeforeRender = (r, s, cam) => {
    v.copy(cam.matrixWorldInverse).setPosition(0, 0, 0);
    m.multiplyMatrices(cam.projectionMatrix, v).invert();
    u.uInvVP.value.copy(m);
    const rt = r.getRenderTarget(); const h = rt ? rt.height : 720;
    u.uPix.value = 2 / (cam.projectionMatrix.elements[5] * h);
  };
  return mesh;
}
