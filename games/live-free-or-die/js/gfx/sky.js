// Backdrop: stars, sun and a ray-traced world with atmosphere, or a photographed panorama.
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
uniform sampler2D tPlA; uniform sampler2D tPlM; uniform sampler2D tMoon;
uniform vec4 uDark[4];     // directions where the city lights have gone out, w radius
uniform float uCity; uniform float uCloud;
uniform vec3 uAtmo;        // rayleigh coefficients (per radius unit)
uniform vec4 uAtmoP;       // x thickness, y mie, z gain, w patch scale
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
  float disc=smoothstep(uSunSize,uSunSize*.8,a); float k=.008/max(uSunSize,.008); float b=max(a-uSunSize*.5,0.)*mix(1.,k,.7);
  return uSunGlow*(disc*40. + exp(-b*28.)*1.2 + exp(-b*7.)*.12 + exp(-b*2.)*.02);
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


vec2 eqUv(vec3 n){ return vec2(atan(n.x,n.z)/6.2831853+.5, asin(clamp(n.y,-1.,1.))/PI+.5); }
vec3 eqTex(sampler2D t, vec3 n){
  vec2 uv=eqUv(n); vec2 uv2=vec2(fract(uv.x+.5),uv.y);
  vec2 gx=dFdx(uv), gy=dFdy(uv); if(abs(gx.x)>.5||abs(gy.x)>.5){gx=dFdx(uv2);gy=dFdy(uv2);}
  return textureGrad(t,uv,gx,gy).rgb;
}
vec3 planetSurface(vec3 n, vec3 rd){
  vec3 L=uSunDir; float nl=dot(n,L);
  vec3 pn=uPlRot*n; vec3 pl=uPlRot*L;
  vec3 alb=eqTex(tPlA,pn)*uPlTint;
#if defined(GIANT)
  float lit=pow(sat((nl+.08)/1.08),.8); float mu=sat(dot(n,-rd));
  return alb*lit*(.55+.45*pow(mu,.5))*uSunCol*.32 + alb*uFill;
#elif defined(BARE)
  float l2=luma(eqTex(tPlA,normalize(pn+pl*.006)));
  float bump=clamp(1.+(luma(alb/uPlTint)-l2)*2.5,.75,1.3);
  return alb*pow(sat(nl*1.1),.7)*bump*uSunCol*.36 + alb*uFill;
#else
  vec3 cn=normalize(pn+vec3(0.));
  float ca=cos(uCloud), sa=sin(uCloud); cn=vec3(ca*pn.x-sa*pn.z, pn.y, sa*pn.x+ca*pn.z);
  vec3 m=eqTex(tPlM,pn);
  float cl=smoothstep(.1,.9,eqTex(tPlM,cn).r)*.9;
  float csh=smoothstep(.1,.9,eqTex(tPlM,normalize(cn+pl*.004)).r);
  float c2=smoothstep(.1,.9,eqTex(tPlM,normalize(cn+pl*.0015)).r)*.9;
  float lit=sat(nl*1.05+.02);
  float cshade=clamp(1.-(c2-cl)*2.,.5,1.2);
  vec3 H=normalize(L-rd);
  float spec=pow(sat(dot(n,H)),160.)*2.+pow(sat(dot(n,H)),16.)*.1;
  float fres=.02+.98*pow(1.-sat(dot(n,-rd)),5.);
  vec3 g=alb*lit*(1.-.6*csh);
  g+=m.g*(spec*lit+fres*.08*lit)*(1.-csh)*vec3(1.,.95,.85);
  g=mix(g,vec3(.8)*sat(nl*1.1+.06)*cshade,sat(cl*1.1));
  float city=m.b*m.b*uCity;
  for(int i=0;i<4;i++) if(uDark[i].w>0.) city*=smoothstep(uDark[i].w*.6,uDark[i].w,length(pn-uDark[i].xyz));
  vec3 night=vec3(1.,.62,.3)*city*(1.-smoothstep(-.12,.08,nl))*(1.-cl*.7);
  return g*uSunCol*.30 + alb*uFill*(1.-cl*.5) + night;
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
  if(uMoon.w>0.){
    vec3 ro=-uMoon.xyz; vec2 t=sph(ro,rd,uMoon.w);
    if(t.x>0.){ vec3 n=normalize(ro+rd*t.x); vec3 a=textureLod(tMoon,eqUv(n),uCapture*3.).rgb; col=a*a*sat(dot(n,uSunDir)*1.1)*uSunCol*.4+a*.004; }
  }
#ifndef VOID
  vec3 ro=-uPlanet.xyz; float R=uPlanet.w;
  vec2 t=sph(ro,rd,R);
  float tp=t.x>0.?t.x:1e20;
#ifdef BARE
  if(t.x>0.) col=planetSurface(normalize(ro+rd*t.x),rd);
#else
  vec3 trans; vec3 ins=atmo(ro,rd,tp,trans);
  if(t.x>0.){
    vec3 lp=ro+rd*t.x; vec3 n=lp/R;
    float H=R*uAtmoP.x*.22;
    vec3 sunT=exp(-uAtmo/H*sunDepth(lp*1.0005,R,H));
    col=planetSurface(n,rd)*mix(vec3(1.),sunT,.8)*trans+ins;
  } else col=col*trans+ins;
#endif
#endif
  gl_FragColor=vec4(col,1.);
}
`;

// A photographed or pre-rendered panorama, or one framed plate of it.
const PANO = HEAD + /* glsl */`
uniform sampler2D tPano; uniform mat3 uSkyRot; uniform vec3 uTint; uniform vec4 uPano; // gain, blur, ground fade, span
uniform vec4 uWin; // plate window: centre yaw, centre pitch, half width, half height (radians)
void main(){
  vec3 d=normalize(uSkyRot*normalize(vDir));
  float yaw=atan(d.x,-d.z), pit=asin(clamp(d.y,-1.,1.));
  vec2 uv;
#ifdef PLATE
  uv=vec2((yaw-uWin.x)/uWin.z, (pit-uWin.y)/uWin.w)*.5+.5;
  uv=1.-abs(1.-abs(uv)); // mirror beyond the edges
#else
  uv=vec2(fract(yaw/6.2831853+.5), pit/PI+.5);
#endif
  vec3 c=textureLod(tPano,uv,uPano.y+uCapture*4.).rgb;
  c=pow(c,vec3(1.24)); c=.64*c/(1.-.7*min(c,vec3(1.))); // undo the display curve, approximately
  c*=uTint*uPano.x;
  gl_FragColor=vec4(c,1.);
}
`;

// Open air over the ground: a graded sky with drifting cloud.
const AIR = HEAD + /* glsl */`
uniform vec3 uZenith, uHorizon, uGround; uniform vec4 uAir; // cloud cover, stars, cloud scale, brightness
void main(){
  vec3 d=normalize(vDir); float h=d.y; float c=sat(dot(d,uSunDir));
  vec3 col=mix(uHorizon,uZenith,pow(sat(h),.45));
  col+=uSunGlow*(pow(c,8.)*.25+pow(c,64.)*.4);
  if(h>0.){
    vec2 q=d.xz/(h+.08)*uAir.z+vec2(uTime*.004,0.);
    float n=texture2D(tNoise,q*.15).r*.6+texture2D(tNoise,q*.5).g*.3+texture2D(tNoise,q*1.7).b*.1;
    float cl=smoothstep(1.-uAir.x,1.25-uAir.x,n)*smoothstep(0.,.15,h);
    if(uAir.y>0.){ vec3 p=d*180.; vec3 id=floor(p); float s=hash13(id); col+=vec3(step(.997,s))*uAir.y*smoothstep(.5,0.,length(fract(p)-.5))*(1.-cl); }
    vec3 cc=mix(uHorizon*1.1,uZenith*.8+uHorizon*.3,sat(n-.4))+uSunGlow*pow(c,6.)*.5;
    col=mix(col+uSunGlow*smoothstep(.9995,.9998,c)*20.*(1.-uCapture),cc,cl*.9);
  } else col=mix(uHorizon,uGround,sat(-h*6.));
  gl_FragColor=vec4(col*uAir.w,1.);
}`;

// An HDRI used only to light the scene. Multiplier in the lower half of the image.
export function makeHdri(t, gain, yaw, under) {
  const mat = new THREE.ShaderMaterial({ uniforms: { uInvVP: { value: new THREE.Matrix4() }, uCapture: { value: 1 }, tE: { value: t }, uG: { value: new THREE.Vector3(gain, Math.cos(yaw), Math.sin(yaw)) } }, vertexShader: VERT, depthWrite: false, depthTest: false,
    transparent: !!under, blending: THREE.AdditiveBlending,
    fragmentShader: `varying vec3 vDir; uniform sampler2D tE; uniform vec3 uG;
void main(){ vec3 d=normalize(vDir); d=vec3(uG.y*d.x-uG.z*d.z, d.y, uG.z*d.x+uG.y*d.z);
  vec2 uv=vec2(atan(d.x,-d.z)/6.2831853+.5, clamp(.5-asin(clamp(d.y,-1.,1.))/3.14159265,.004,.996)*.5);
  vec3 c=texture2D(tE,uv).rgb*texture2D(tE,uv+vec2(0.,.5)).r*32.; gl_FragColor=vec4(c*uG.x,1.); }` });
  const mesh = new THREE.Mesh(fullscreen().geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 20;
  const v = new THREE.Matrix4();
  mesh.onBeforeRender = (r, s, cam) => { v.copy(cam.matrixWorldInverse).setPosition(0, 0, 0); mat.uniforms.uInvVP.value.multiplyMatrices(cam.projectionMatrix, v).invert(); };
  return mesh;
}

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
  if (kind === 'giant') defines.GIANT = 1; if (kind === 'bare') defines.BARE = 1; if (kind === 'void') defines.VOID = 1; if (kind === 'plate') defines.PLATE = 1;
  const U = v => ({ value: v });
  const u = {
    ...env, uInvVP: U(new THREE.Matrix4()), uCapture: U(0), uPix: U(0.001), uSunGlow: U(new THREE.Color(1, 1, 1)), uSunSize: U(0.01),
    tNoise: U(null), uMoon: U(new THREE.Vector4(0, 0, 0, 0)), ...uniforms,
  };
  const mat = new THREE.ShaderMaterial({ defines, uniforms: u, vertexShader: VERT, fragmentShader: kind === 'pano' || kind === 'plate' ? PANO : kind === 'air' ? AIR : SPACE, depthWrite: false, depthFunc: THREE.LessEqualDepth });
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
