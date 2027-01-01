import { NOISE } from './common.js';

// Each stage flies down a pre-eroded strip, 8 km wide and 16 km long, that
// repeats along the flight direction and mirrors sideways.
export const WX = 8192, WZ = 16384;

export const MAP = `
#define WX ${WX}.
#define WZ ${WZ}.
vec2 tUv(vec2 xz){ return vec2(xz.x/WX+.5, xz.y/WZ); }
float decodeH(vec4 t){ return t.r+t.g; }
`;

// Corridor centre x for distance s (s = -z). Must match the baked strips.
export function pathX(path, s) {
  let x = 0;
  for (const [k, a, ph] of path) x += a * Math.sin((s / WZ) * Math.PI * 2 * k + ph);
  return x;
}
export function pathSlope(path, s) {
  let x = 0;
  for (const [k, a, ph] of path) { const w = (Math.PI * 2 * k) / WZ; x += a * w * Math.cos(s * w + ph); }
  return x;
}

export async function inflate(buf) {
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export function decodeTerrain(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0) !== 0x54524e31) throw new Error('Unreadable terrain data');
  const nx = dv.getUint16(4, true), nz = dv.getUint16(6, true), lo = dv.getFloat32(8, true), step = dv.getFloat32(12, true);
  const n = nx * nz, q = new Int32Array(n), h = new Float32Array(n);
  const A = 16, B = 16 + n;
  let max = 0;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const o = j * nx + i;
    const a = i ? q[o - 1] : j ? q[o - nx] : 0, b = j ? q[o - nx] : a, c = i && j ? q[o - nx - 1] : b;
    const pr = Math.min(Math.max(a, b), Math.max(Math.min(a, b), a + b - c));
    const z = bytes[A + o] | (bytes[B + o] << 8);
    q[o] = pr + (z & 1 ? -((z + 1) >> 1) : z >> 1);
    h[o] = lo + q[o] * step;
    if (h[o] > max) max = h[o];
  }
  return { nx, nz, h, max, mask: bytes.slice(16 + 2 * n, 16 + 2 * n + n / 4) };
}

const COMMON = NOISE + MAP + `
uniform vec2 uSize;
float sat(float x){return clamp(x,0.,1.);}
float sfbm(vec2 uv,int per,int oct,int seed){
  float a=.5,s=0.,n=0.;
  for(int i=0;i<oct;i++){ s+=a*gnoise2(vec2(uv.x,uv.y*2.)*float(per),ivec2(per,per*2),seed+i); n+=a; a*=.5; per*=2; }
  return s/n;
}
`;

// Upsample baked heights with a cubic B-spline and add fine relief on slopes.
export const UPSCALE = COMMON + `
uniform sampler2D uSrc; uniform sampler2D uMask; uniform vec2 uSrcSize; uniform float uDetail;
float src(ivec2 i){ ivec2 s=ivec2(uSrcSize); i.x=clamp(i.x,0,s.x-1); i.y=(i.y+s.y*4)%s.y; return texelFetch(uSrc,i,0).r; }
vec4 cub(float v){ // Catmull-Rom, slightly softened
  float v2=v*v,v3=v2*v; vec4 c=vec4(-.5*v3+v2-.5*v,1.5*v3-2.5*v2+1.,-1.5*v3+2.*v2+.5*v,.5*v3-.5*v2);
  vec4 n=vec4(1,2,3,4)-v; vec4 s=n*n*n; float x=s.x, y=s.y-4.*s.x, z=s.z-4.*s.y+6.*s.x; return mix(c,vec4(x,y,z,6.-x-y-z)/6.,.35); }
void main(){
  vec2 t=vUv*uSrcSize-.5; vec2 f=fract(t); ivec2 i=ivec2(floor(t));
  vec4 cx=cub(f.x), cy=cub(f.y); float h=0.;
  for(int y=0;y<4;y++) h+=(src(i+ivec2(-1,y-1))*cx.x+src(i+ivec2(0,y-1))*cx.y+src(i+ivec2(1,y-1))*cx.z+src(i+ivec2(2,y-1))*cx.w)*cy[y];
  float cell=WX/uSrcSize.x;
  float slope=length(vec2(src(i+ivec2(2,0))-src(i-ivec2(1,0)),src(i+ivec2(0,2))-src(i-ivec2(0,1))))/(3.*cell);
  float r=0.,a=1.; int per=96;
  for(int k=0;k<4;k++){ float g=gnoise2(vec2(vUv.x,vUv.y*2.)*float(per),ivec2(per,per*2),40+k); r+=a*(.35-abs(g)*1.6); a*=.5; per*=2; }
  h+=r*uDetail*smoothstep(.15,1.,slope)*smoothstep(0.,30.,h);
  o=vec4(h,texture(uMask,vUv).r,slope,1.);
}`;

export const BAKE_COMMON = COMMON + `
uniform sampler2D uH;
uniform vec3 uSun;
uniform float uMaxH;
vec4 H(vec2 uv){ return textureLod(uH,uv,0.); }
float hgt(vec2 uv){ return H(uv).r; }
vec2 mUv(vec2 m){ return m/vec2(WX,WZ); }
vec3 nrm(vec2 uv,float e){
  vec2 t=e/uSize; float m=WX/uSize.x*e*2.;
  return normalize(vec3(hgt(uv-vec2(t.x,0))-hgt(uv+vec2(t.x,0)),m,hgt(uv-vec2(0,t.y))-hgt(uv+vec2(0,t.y))));
}
`;

// r+g = split height whose sum filters exactly; b = altitude above which the
// sun is visible (gives terrain shadows on the ground and in the air); a = mask.
export const BAKE_HEIGHT = BAKE_COMMON + `
void main(){
  vec4 g=H(vUv);
  float h=g.r;
  vec2 dir=normalize(uSun.xz+1e-5);
  float rise=uSun.y/max(length(uSun.xz),1e-3);
  float cl=-1e4; float st=max(WX/uSize.x,8.); float d=st*1.5;
  for(int i=0;i<120;i++){
    float s=max(hgt(vUv+mUv(dir*d)),0.)-d*rise;
    cl=max(cl,s);
    d=d*1.04+st*.5;
    if(uMaxH-d*rise<max(cl,-100.)||d>9000.)break;
  }
  float hc=floor(h/8.)*8.;
  o=vec4(hc,h-hc,clamp(cl,-100.,4000.),g.g);
}`;

export const BAKE_LIGHT = BAKE_COMMON + `
void main(){
  float h0=hgt(vUv); float h=max(h0,0.);
  vec3 n=nrm(vUv,max(1.,uSize.x/1024.));
  float ao=0.;
  for(int i=0;i<10;i++){
    float a=float(i)*2.39996+.3; vec2 dv=vec2(cos(a),sin(a));
    float occ=0.; float d=14.;
    for(int j=0;j<7;j++){
      float s=max(hgt(vUv+mUv(dv*d)),0.)-h;
      occ=max(occ,s/sqrt(s*s+d*d));
      d*=2.;
    }
    ao+=1.-occ;
  }
  ao/=10.;
  float cav=0.;
  for(int k=0;k<2;k++){
    float r=k==0?28.:100.; vec2 t=mUv(vec2(r));
    cav+=((hgt(vUv+vec2(t.x,0))+hgt(vUv-vec2(t.x,0))+hgt(vUv+vec2(0,t.y))+hgt(vUv-vec2(0,t.y)))*.25-h0)/r;
  }
  o=vec4(n.x*.5+.5,n.z*.5+.5,ao,sat(.5+cav*1.2));
}`;

const MATERIALS = {
  islands: `
vec4 mat(vec2 uv,vec4 g,vec3 n,float cav,float ao){
  float h=g.r, fl=g.g, sl=1.-n.y;
  float a=sfbm(uv,48,4,3), b=sfbm(uv,10,4,8), f=sfbm(uv,256,2,5);
  vec3 sand=vec3(.56,.49,.36)*(.9+.2*a);
  vec3 grass=mix(vec3(.05,.075,.022),vec3(.10,.11,.04),sat(b*2.+.5));
  vec3 forest=mix(vec3(.016,.036,.012),vec3(.045,.07,.02),sat(f*1.6+.5+a*.8));
  forest=mix(forest,vec3(.09,.10,.03),smoothstep(.15,.4,b+a*.5)*.5);
  vec3 rock=mix(vec3(.07,.068,.06),vec3(.17,.155,.13),sat(a*2.+.5-cav));
  rock=mix(rock,vec3(.04,.07,.025),.5*sat(f*2.+.6+cav));
  float trees=smoothstep(-.8,-.3,a+b*.8+cav*.8+fl*.5-sl*.5);
  float bare=smoothstep(.55,.72,sl+a*.12-fl*.1+cav*-.1);
  vec3 c=mix(mix(grass,forest,trees),rock,bare);
  float beach=smoothstep(7.,3.,h+a*6.)*(1.-smoothstep(.25,.45,sl));
  c=mix(c,sand,beach);
  float reef=smoothstep(-.05,.25,sfbm(uv,64,4,44)+sfbm(uv,16,2,45)*.6);
  vec3 bed=mix(vec3(.60,.56,.42),vec3(.13,.14,.09),reef*smoothstep(-1.,-6.,h)*.85);
  c=mix(c,bed,smoothstep(.5,-1.,h));
  return vec4(c,trees*(1.-bare)*(1.-beach)*step(1.,h));
}`,
  canyon: `
float layer(float i){ return h1(ivec2(int(i)+400,7)); }
vec4 mat(vec2 uv,vec4 g,vec3 n,float cav,float ao){
  float h=g.r, fl=g.g, sl=1.-n.y;
  float a=sfbm(uv,48,4,3), b=sfbm(uv,8,4,8), f=sfbm(uv,256,2,5);
  float band=(h+b*30.+a*5.)/34.;
  float i0=floor(band), fr=fract(band);
  float L=mix(layer(i0),layer(i0+1.),smoothstep(.7,1.,fr));
  float L2=layer(floor(band*.31)+50.);
  vec3 red=vec3(.36,.11,.05), orange=vec3(.46,.19,.08), cream=vec3(.52,.36,.24), choc=vec3(.17,.07,.04), mauve=vec3(.26,.14,.12);
  vec3 rock=mix(red,orange,smoothstep(.2,.6,L));
  rock=mix(rock,cream,smoothstep(.72,.9,L)*.85);
  rock=mix(rock,choc,smoothstep(.25,.05,L)*.8);
  rock=mix(rock,mauve,smoothstep(.6,.9,L2)*.45);
  rock*=.82+.36*(f*.5+.5);
  rock*=1.-.35*sat(fl*1.2+cav);
  vec3 sand=mix(vec3(.36,.20,.11),vec3(.46,.29,.18),sat(a*2.+.5));
  sand=mix(sand,rock,.35);
  float veg=smoothstep(.12,.4,f*.8+b*.6+a*.5+fl*.4);
  float wash=smoothstep(.1,.5,abs(sfbm(uv,20,3,71))*-1.+.35);
  sand=mix(sand,vec3(.24,.14,.09),smoothstep(.0,.35,b+a*.6)*.5);
  sand=mix(sand,vec3(.52,.36,.24),wash*.35);
  vec3 c=mix(mix(sand,vec3(.16,.12,.07),veg*.5),rock,smoothstep(.10,.30,sl+a*.1));
  float wet=smoothstep(9.,2.,h+a*8.);
  c=mix(c,mix(vec3(.25,.17,.12),vec3(.10,.10,.05),smoothstep(.15,.45,f+a*.7)),wet*.7);
  if(h<0.)c=vec3(.20,.15,.10);
  return vec4(c,veg*(1.-smoothstep(.1,.3,sl)));
}`,
  alpine: `
vec4 mat(vec2 uv,vec4 g,vec3 n,float cav,float ao){
  float h=g.r, fl=g.g, sl=1.-n.y;
  float a=sfbm(uv,48,4,3), b=sfbm(uv,8,4,8), f=sfbm(uv,256,2,5);
  vec3 rock=mix(vec3(.085,.085,.09),vec3(.21,.195,.18),sat(a*1.8+.5-cav*.8+b*.5));
  rock=mix(rock,vec3(.20,.16,.12),smoothstep(.1,.4,b)*.5);
  rock*=.75+.5*(f*.5+.5);
  rock*=1.-.3*fl;
  vec3 grass=mix(vec3(.06,.075,.035),vec3(.14,.13,.07),sat(b*2.+.4+h/1400.+a*.5));
  vec3 forest=mix(vec3(.016,.034,.018),vec3(.035,.06,.028),sat(f*2.+.5));
  float trees=smoothstep(700.,450.,h+b*350.+a*100.)*smoothstep(-.6,-.2,a*.8+b+cav*.5)*(1.-smoothstep(.4,.55,sl));
  vec3 c=mix(grass,forest,trees);
  float bare=sat(smoothstep(.36,.52,sl+a*.15+f*.1)+smoothstep(750.,1150.,h+b*400.+a*150.));
  c=mix(c,rock,bare);
  float snowLine=600.+b*450.+a*150.-cav*120.-fl*80.;
  float above=h-snowLine;
  float g2=sfbm(uv,96,3,61);
  float hold=1.-smoothstep(.42,.80,sl+a*.10+g2*.14-cav*.15-fl*.05-clamp(above,0.,1200.)*.0002);
  float snow=smoothstep(-150.,200.,above+g2*200.)*hold;
  snow=max(snow,smoothstep(.3,.9,fl*.6+cav*.6+g2*.5)*smoothstep(-450.,-100.,above)*.6*(1.-smoothstep(.45,.7,sl)));
  c=mix(c,vec3(.10,.10,.09)*(.8+.4*f),smoothstep(8.,2.,h+a*8.)*.7);
  return vec4(c,snow); // blended per pixel so the snow line stays crisp
}`,
  volcanic: `
vec4 mat(vec2 uv,vec4 g,vec3 n,float cav,float ao){
  float h=g.r, lv=g.g, sl=1.-n.y;
  float a=sfbm(uv,48,4,3), b=sfbm(uv,8,4,8), f=sfbm(uv,256,2,5);
  vec3 basalt=mix(vec3(.03,.029,.03),vec3(.075,.068,.064),sat(a*2.+.5-cav));
  vec3 ash=vec3(.11,.10,.095)*(.8+.4*(f+.5));
  vec3 c=mix(ash,basalt,smoothstep(.12,.35,sl+a*.2));
  c=mix(c,vec3(.15,.065,.035),smoothstep(.05,.4,b+a*.4)*.55);
  c=mix(c,vec3(.045,.06,.025),smoothstep(220.,60.,h)*smoothstep(.0,.3,b+a)*(1.-smoothstep(.2,.4,sl))*.8);
  float lava=smoothstep(.45,.95,lv+f*.45+a*.3);
  lava*=.45+.55*smoothstep(-.3,.3,sfbm(uv,160,3,77)+cav);
  c=mix(c,vec3(.02),sat(lv*2.));
  return vec4(c,sat(lava));
}`,
};

export function albedoShader(kind) {
  return BAKE_COMMON + `uniform sampler2D uL;` + MATERIALS[kind] + `
void main(){
  vec4 g=H(vUv); vec4 l=textureLod(uL,vUv,0.);
  vec4 m=mat(vUv,g,nrm(vUv,max(1.5,uSize.x/700.)),l.a*2.-1.,l.b);
  o=vec4(sqrt(clamp(m.rgb,0.,1.)),m.a);
}`;
}
