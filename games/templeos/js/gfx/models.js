// Blender-built models. Every model draws through one instanced PBR material
// whose surface comes from vertex data; joints swing in the vertex shader.
import * as THREE from './three.js';
import { loadPack, tex, ready } from './assets.js';
import { Q, light, defines, glf } from './shade.js';
import { LOOK } from '../../core/tuning.js';

export const U = { uTime: { value: 0 }, uWind: { value: 1 }, uDetail: { value: null }, uDetailK: { value: 1 }, uGlow: { value: 1 } };
export const models = new Map();
export const KITS = ['temple', 'beasts', 'craft', 'nature', 'props', 'clutter'];

const srgb = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });

const CLEAN = new Set(['piece', 'kingpiece', 'xpiece', 'opiece', 'hex', 'cube', 'disc', 'coin', 'u_inf', 'u_art', 'u_lt', 'u_md', 'target', 'core']);
function decode(name, e, pk, kit) {
  const n = e.n, raw = pk.u8(e.v), at = (k, i) => raw[k * n + i];
  const pos = new Float32Array(n * 3), nrm = new Int8Array(n * 4), col = new Uint8Array(n * 4), att = new Uint8Array(n * 4), edg = new Uint8Array(n * 4), frm = new Uint8Array(n * 4), wide = e.w >= 27;
  const i8 = v => (v > 127 ? v - 256 : v);
  let cards = false, soft = false, hard = false;
  for (let i = 0; i < n; i++) {
    for (let a = 0; a < 3; a++) { let q = at(a * 2, i) | (at(a * 2 + 1, i) << 8); if (q > 32767) q -= 65536; pos[i * 3 + a] = q / 32767 * e.s + e.c[a]; }
    nrm[i * 4] = i8(at(8, i)); nrm[i * 4 + 1] = i8(at(9, i)); nrm[i * 4 + 2] = i8(at(10, i)); nrm[i * 4 + 3] = at(6, i);
    col[i * 4] = at(12, i); col[i * 4 + 1] = at(13, i); col[i * 4 + 2] = at(14, i); col[i * 4 + 3] = at(11, i);
    const layer = at(15, i);
    if (wide) { edg[i * 4] = at(19, i); edg[i * 4 + 1] = at(20, i); edg[i * 4 + 2] = at(21, i); edg[i * 4 + 3] = at(25, i); frm[i * 4] = at(22, i); frm[i * 4 + 1] = at(23, i); frm[i * 4 + 2] = at(24, i); frm[i * 4 + 3] = at(26, i); }
    else { edg.fill(128, i * 4, i * 4 + 4); frm[i * 4 + 3] = 1; }
    const fk = frm[i * 4 + 3]; if (layer < 8) { if (fk >= 3 && fk <= 5) soft = true; else if (fk !== 6) hard = true; }
    att[i * 4] = at(16, i); att[i * 4 + 1] = at(17, i); att[i * 4 + 2] = at(18, i); att[i * 4 + 3] = at(7, i);
    if (layer >= 8) { cards = true; att[i * 4] = layer; }
    else att[i * 4] = (at(16, i) & 0xf8) | layer; // roughness in the top five bits, detail layer below
  }
  const idx = n < 65536 ? pk.u16(e.i) : pk.u32(e.i);
  const mk = (index, card) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aN', new THREE.BufferAttribute(nrm, 4, false));
    g.setAttribute('aC', new THREE.BufferAttribute(col, 4, true));
    g.setAttribute('aA', new THREE.BufferAttribute(att, 4, false));
    g.setAttribute('aE', new THREE.BufferAttribute(edg, 4, false)); g.setAttribute('aF', new THREE.BufferAttribute(frm, 4, false));
    if (card) {
      const uv = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) { const l = at(15, i) - 8; if (l < 0) continue; uv[i * 2] = ((l % 4) + .01 + .98 * at(17, i) / 255) / 4; uv[i * 2 + 1] = ((l >> 2) + .99 - .98 * at(18, i) / 255) / 2; }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    g.setIndex(new THREE.BufferAttribute(index, 1));
    const lo = new THREE.Vector3(...e.lo), hi = new THREE.Vector3(...e.hi);
    g.boundingBox = new THREE.Box3(lo, hi); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    return g;
  };
  const m = { name, ...e, lo: new THREE.Vector3(...e.lo), hi: new THREE.Vector3(...e.hi) };
  m.size = m.hi.clone().sub(m.lo); m.group = kit; m.soft = soft; m.hard = hard;
  const big = Math.max(m.size.x, m.size.y, m.size.z);
  // seam spacing, size, stands on the ground, how much it ages
  m.kit = { value: new THREE.Vector4(e.seam || 0, big, e.air || m.lo.y < -1 && big < 20 ? 0 : 1, kit === 'nature' ? .5 : kit === 'temple' ? .4 : CLEAN.has(name) ? .25 : .85) };
  if (cards) {
    const a = [], b = [];
    for (let i = 0; i < idx.length; i += 3) (at(15, idx[i]) >= 8 ? b : a).push(idx[i], idx[i + 1], idx[i + 2]);
    const T = idx.constructor;
    m.solid = a.length ? mk(new T(a), false) : null; m.leaf = mk(new T(b), true);
  } else m.solid = mk(idx, false);
  if (e.j) {
    const J = [];
    for (let i = 0; i < 8; i++) { const j = e.j[i] || [0, 0, 0, 0, 1, 0, 0, 0, 0, 0]; J.push(new THREE.Vector4(j[0], j[1], j[2], j[6]), new THREE.Vector4(j[3], j[4], j[5], j[7]), new THREE.Vector4(j[8], j[9], 0, 0)); }
    m.joints = { value: J };
  }
  return m;
}

const VERT_PARS = `
attribute vec4 aN; attribute vec4 aC; attribute vec4 aA; attribute vec4 aE; attribute vec4 aF; attribute vec4 iT; attribute vec4 iA;
uniform float uTime; uniform float uWind;
varying vec4 vC; varying vec4 vA; varying vec4 vP4; varying vec4 vN4; varying vec4 vE4; flat varying vec4 vF;
#ifdef JOINTS
uniform vec4 uJ[24];
vec3 rotA(vec3 v, vec3 k, float a){ float c=cos(a), s=sin(a); return v*c+cross(k,v)*s+k*dot(k,v)*(1.0-c); }
float jAng(int j){ vec4 A=uJ[j*3], B=uJ[j*3+1], C=uJ[j*3+2];
  if(C.x<0.5) return A.w*sin(iA.x+B.w)*iA.y;
  if(C.x<1.5) return iA.x*A.w;
  if(C.x<2.5) return A.w*sin(iA.x+B.w)*iA.y;
  return iA.z*A.w; }
void joint(inout vec3 p, inout vec3 n){ int j=int(aN.w+0.5)-1;
  for(int k=0;k<2;k++){ if(j<0) break; float a=jAng(j); vec3 o=uJ[j*3].xyz, ax=uJ[j*3+1].xyz; p=o+rotA(p-o,ax,a); n=rotA(n,ax,a); j=int(uJ[j*3+2].y+0.5)-1; } }
#endif
vec3 sway(vec3 p){
#if defined(LEAF) || defined(SWAY)
  vec3 w=(instanceMatrix*vec4(0,0,0,1)).xyz; float h=max(p.y,0.0); float ph=uTime*1.6+w.x*.37+w.z*.21;
  float k=uWind*(0.012*h+0.02);
#ifdef SWAY
  k=uWind*.12*h;
#endif
  p.x+=sin(ph+p.y*.8)*k+sin(ph*3.1+p.z*4.0)*.012*uWind; p.z+=cos(ph*.8+p.x)*.7*k;
#endif
  return p; }
`;
const VERT_MAIN = `
vec3 objectNormal=aN.xyz/127.0; vec3 kP=position;
#ifdef JOINTS
joint(kP,objectNormal);
#endif
kP=sway(kP);
#ifdef SWAY
objectNormal=normalize(vec3(objectNormal.x*.3,1.,objectNormal.z*.3));
#endif
`;
const FRAG_PARS = `
uniform sampler2D uDetail; uniform float uDetailK; uniform float uGlow; uniform vec4 uKit; // x seam spacing, y size, z stands on the ground, w wear
varying vec4 vC; varying vec4 vA; varying vec4 vP4; varying vec4 vN4; varying vec4 vE4; flat varying vec4 vF;
#define vP vP4.xyz
#define vH vP4.w
#define vON vN4.xyz
#define vFlash vN4.w
#define vE vE4.xyz
#define vGlow vE4.w
vec3 detG(vec2 uv,float l,vec2 gx,vec2 gy){ vec2 c=vec2(mod(l,4.0),floor(l/4.0)); vec2 g=vec2(4.0,2.0);
  return textureGrad(uDetail,(c+.004+fract(uv)*.992)/g,gx/g,gy/g).rgb; }
// the shortest turn from one direction to another: carries detail from model space into the world
mat3 turnTo(vec3 a,vec3 b){ vec3 v=cross(a,b); float c=dot(a,b);
  if(c<-.99){ vec3 t=normalize(cross(a,abs(a.y)<.9?vec3(0,1,0):vec3(1,0,0))); return mat3(2.*t.x*t-vec3(1,0,0),2.*t.y*t-vec3(0,1,0),2.*t.z*t-vec3(0,0,1)); }
  float k=1./(1.+c); return mat3(v.x*v.x*k+c,v.y*v.x*k+v.z,v.z*v.x*k-v.y, v.x*v.y*k-v.z,v.y*v.y*k+c,v.z*v.y*k+v.x, v.x*v.z*k+v.y,v.y*v.z*k-v.x,v.z*v.z*k+c); }
float detH(vec2 uv,float l,float lod){ vec2 c=vec2(mod(l,4.0),floor(l/4.0)); return textureLod(uDetail,(c+.01+fract(uv)*.98)/vec2(4.,2.),lod).b; }
`;

function patchVert(sh, m, leaf) {
  Object.assign(sh.uniforms, U); if (m.joints) sh.uniforms.uJ = m.joints;
  sh.uniforms.uKit = m.kit;
  sh.vertexShader = (m.joints ? '#define JOINTS\n' : '') + (leaf ? '#define LEAF\n' : '') + (m.sway ? '#define SWAY\n' : '') + sh.vertexShader
    .replace('#include <common>', '#include <common>\n' + VERT_PARS)
    .replace('#include <beginnormal_vertex>', VERT_MAIN)
    .replace('#include <begin_vertex>', `vec3 transformed=kP;
      vC=vec4(pow(aC.rgb,vec3(2.2))*mix(vec3(1.0),iT.rgb,${leaf ? '1.0' : 'aC.a'}),1.0); vN4=vec4(aN.xyz/127.0,iT.a);
      float r=floor(aA.x/8.0); vA=vec4(r/31.0,aA.y/255.0,aA.z/255.0*8.0,aA.w/255.0); vC.a=aA.x-r*8.0; vE4=vec4(aE.xyz/127.5-1.,iA.w);
      vF=vec4(exp2(aF.xyz/14.-10.)*step(.5,aF.xyz),aF.w+floor(aE.w)*16.);
      vP4=vec4(position,kP.y*length(instanceMatrix[1].xyz));`);
}

const KIT_MAP = `
  diffuseColor.rgb=vC.rgb; float kR=vA.x, kM=vA.y, kAO=vA.w; vec3 kD=vec3(0.0);
  float layer=floor(vC.a+0.5), fin=mod(vF.w,16.), vCv=(floor(vF.w/16.)-128.)/127.;
  vec3 on=normalize(vON), an=abs(on);
  vec3 wn=normalize((vec4(vNormal,0.)*viewMatrix).xyz); mat3 toW=turnTo(on,wn);
  float kd=length(vViewPosition);
  vec3 gx=dFdx(vP), gy=dFdy(vP); float foot=max(length(gx),length(gy));
  // the plane this point mostly faces
  float pax=an.x>an.y&&an.x>an.z?0.:an.y>an.z?1.:2.;
  #define PL(v) (pax<.5?(v).zy:pax<1.5?(v).xz:(v).xy)
  vec2 pp=PL(vP), pgx=PL(gx), pgy=PL(gy);
  float cav=.5;
  bool live=fin!=6.&&vA.z<.3;
  float sc=(layer<1.5?0.9:layer<2.5?0.45:layer<3.5?1.1:layer<4.5?2.5:layer<6.5?3.0:1.6)*clamp(3./max(uKit.y,.5),.25,2.5);
#if LEAN == 0
  if(layer>0.5&&uDetailK>0.0&&foot*sc<.12){
    vec3 q=vP*sc;
#if POM > 0
    // shallow relief in stone, wood and hammered metal
    if(layer==2.&&kd<10.&&foot*sc*256.<4.){
      vec3 V=normalize(vViewPosition); V=normalize((vec4(-V,0.)*viewMatrix).xyz*toW);
      float vz=max(-dot(V,on),.25), D=.012*(1.-smoothstep(6.,10.,kd));
      vec2 dir=PL(V)/vz*D; float lod=max(0.,log2(foot*sc*256.)); vec2 o=PL(q); float t=0.;
      for(int i=0;i<5;i++){ float h=clamp(.5-(detH(o+dir*t,layer,lod)-.5)*2.2,0.,1.); if(h<=t) break; t+=.2; }
      vec2 sh=dir*t; q+=pax<.5?vec3(0.,sh.y,sh.x):pax<1.5?vec3(sh.x,0.,sh.y):vec3(sh,0.);
    }
#endif
    vec3 w=an*an; w*=w*w; w/=w.x+w.y+w.z+1e-4;
#if SURF > 0
    if(max(w.x,max(w.y,w.z))<.9){
      vec3 dx=detG(q.zy,layer,gx.zy*sc,gy.zy*sc), dy=detG(q.xz,layer,gx.xz*sc,gy.xz*sc), dz=detG(q.xy,layer,gx.xy*sc,gy.xy*sc);
      cav=dx.b*w.x+dy.b*w.y+dz.b*w.z;
      kD=vec3(0.0,dx.g-.5,dx.r-.5)*w.x+vec3(dy.r-.5,0.0,dy.g-.5)*w.y+vec3(dz.r-.5,dz.g-.5,0.0)*w.z;
    } else
#endif
    { vec3 d1=detG(PL(q),layer,pgx*sc,pgy*sc); cav=d1.b; d1-=.5; kD=pax<.5?vec3(0.,d1.g,d1.r):pax<1.5?vec3(d1.r,0.,d1.g):vec3(d1.rg,0.); }
    float str=(layer>6.5?0.35:layer<1.5?0.5:1.0)*uDetailK; kD*=str*1.6;
    diffuseColor.rgb*=1.0+(cav-.5)*(kM>.5?0.5:0.9)*uDetailK;
    kR=clamp(kR+(cav-.5)*0.5,0.05,1.0);
  }
#endif
  float ws=clamp(1.6/max(uKit.y,.3),.12,3.);
#if LEAN > 0
  if(live&&fin<2.5){ // the same wear and dirt without texture lookups
    vec3 ed=(1.-abs(vE))*vF.xyz, has=step(1e-4,vF.xyz);
    float lo=min(ed.x,min(ed.y,ed.z)), mid=ed.x+ed.y+ed.z-lo-max(ed.x,max(ed.y,ed.z));
    float wear=has.x*has.y*has.z*(1.-smoothstep(0.,clamp(uKit.y*.015,.01,.08),mid))*uLook.z*uKit.w;
    float dirt=uKit.z*(1.-smoothstep(0.,min(1.2,uKit.y*.3)+.05,vH))*uLook.y*uKit.w*.35;
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.35+.03,wear*.6)*(1.-dirt*.5); kR=mix(kR,.9,dirt);
  }
#else
  if(live&&foot*ws<.25){
    vec3 wr=detG(pp*ws+.31,0.,pgx*ws,pgy*ws);
    bool hard=fin<2.5||fin>6.5;
    // blemishes
    float imp=uLook.x*(hard?1.:.4);
    kR=clamp(kR+imp*((wr.r-.5)*.2+wr.g*.15),.05,1.);
    diffuseColor.rgb*=1.+imp*(wr.r-.5)*.1;
#ifdef HARD
    if(hard){
      // distance to the nearest edge of this part
      vec3 has=step(1e-4,vF.xyz), ed=(1.-abs(vE))*vF.xyz+(1.-has)*1e3;
      float lo=min(ed.x,min(ed.y,ed.z)), hi=max(ed.x,max(ed.y,ed.z)), mid=ed.x+ed.y+ed.z-lo-hi;
      float framed=step(2.5,has.x+has.y+has.z), e=framed>.5?mid:1e3;
      float big=max(vF.x,max(vF.y,vF.z)), midH=vF.x+vF.y+vF.z-big-min(vF.x,min(vF.y,vF.z));
      float ww=clamp(midH*.2,.004,max(.012,uKit.y*.012));
      vec3 ch=wr;
#if SURF > 0
      if(e<ww*3.||(framed<.5&&vCv>.35)) ch=detG(pp*ws*3.7,0.,pgx*ws*3.7,pgy*ws*3.7);
#endif
      float wear=framed>.5?1.-smoothstep(ww*.3,ww,(e+(ch.b-.3)*ww*1.6+(ch.r-.5)*ww)):smoothstep(.35,.8,vCv)*(.4+.6*ch.b)*.6;
      wear*=uLook.z*uKit.w*(1.-smoothstep(ww*2.,ww*6.,foot)*.7)*smoothstep(.15,.5,kAO);
      if(kM>.7){ diffuseColor.rgb=mix(diffuseColor.rgb,min(diffuseColor.rgb*1.4+.08,vec3(1.)),wear*.8); kR=mix(kR,max(.1,kR*.6),wear); }
      else if(layer==1.||fin==2.){ // paint chips to bare metal
        float c=smoothstep(.35,.6,wear); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.41,.4),c*.85); kM=mix(kM,.9,c); kR=mix(kR,.35,c); }
      else { diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.35+.03,wear*.7); kR=mix(kR,kR*.85,wear); }

      // joints between panels, courses of masonry, planks
      if(uKit.x>0.&&uLook2.y>0.&&(fin==2.||fin>6.5)){
        float s=uKit.x; vec2 cell=fin==7.?vec2(s*2.,s):fin==8.?vec2(s,s*12.):vec2(s*1.3,s);
        vec2 c=pp/cell; float row=floor(c.y);
        if(fin==7.) c.x+=mod(row,2.)*.5; else if(fin==2.) c.x+=hash12(vec2(row,3.))*.7; else c.y+=hash12(vec2(floor(c.x),1.));
        vec2 f=(fract(c)-.5)*cell, d=cell*.5-abs(f);
        float w0=s*.012, w1=max(w0,foot*.8), vis=(1.-smoothstep(s*.03,s*.12,foot))*uLook2.y;
        if(framed>.5) vis*=smoothstep(s*.5,s*.9,big*2.)*step(ww*1.5,e);
        vec2 g=1.-smoothstep(w0,w0+w1,d); float sm=max(g.x,g.y)*vis;
        vec2 lip=(1.-smoothstep(w0,w0*3.+w1,d))*-sign(f)*vis*.6;
        kD+=pax<.5?vec3(0.,lip.y,lip.x):pax<1.5?vec3(lip.x,0.,lip.y):vec3(lip,0.);
        float id=hash12(floor(c)+pax*13.);
        diffuseColor.rgb*=(1.+(id-.5)*(fin==2.?.1:.22)*vis)*(1.-sm*.65); kR=clamp(kR+(id-.5)*.12*vis+sm*.3,.05,1.); kAO*=1.-sm*.5;
      }
      // weathering: dirt thrown up from the ground, settled in creases and on top
      float age=uLook.y*uKit.w;
      float splash=uKit.z*(1.-smoothstep(0.,min(1.2,uKit.y*.3)+.05,vH+(wr.r-.5)*.6*min(1.,uKit.y*.4)));
      float crease=(1.-smoothstep(.25,.7,kAO))*.8+smoothstep(.1,.5,-vCv)*.4;
      float topd=smoothstep(.7,1.,wn.y)*smoothstep(.5,.8,wr.r)*.35;
      float dirt=clamp(splash*.6+crease*.5+topd*.5,0.,1.)*age*(kM>.7?.3:.7);
      float kl=dot(diffuseColor.rgb,vec3(.3,.59,.11)); vec3 soil=uDust.rgb/max(dot(uDust.rgb,vec3(.3,.59,.11)),.05)*clamp(kl*1.1,.03,.35);
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb*.7,soil,.45),dirt);
      kR=mix(kR,.9,dirt*.7); kM*=1.-dirt*.5;
      if(layer==2.&&uDust.w>0.){ float moss=uDust.w*age*smoothstep(.6,1.,wn.y*.4+wr.r+crease*.3-.2); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.06,.02)*(.6+cav),moss*.6); }
    }
#endif
    if(uWet>0.){ diffuseColor.rgb*=1.-.25*uWet*(1.-kM); kR=mix(kR,.2,.6*uWet); }
  }
#endif
#ifdef SSS
  if(fin==3.){ gScatter=vec3(.5,.22,.14); gTrans=.12; gSheen=layer==6.?.4:0.; }
  else if(fin==4.){ gScatter=vec3(.25); gTrans=.4; gSheen=.35; }
  else if(fin==5.){ gScatter=vec3(.6,.45,.35); gTrans=.25; }
#endif
  gRim=live?${glf(LOOK.rimThings)}*(.4+.6*kAO)*(1.-.7*smoothstep(6.,20.,uKit.y)):0.;
`;

function solidMat(m) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 });
  const defs = defines() + (m.hard ? '#define HARD\n' : '');
  mat.customProgramCacheKey = () => 'kit' + (m.joints ? 'j' : '') + (m.sway ? 's' : '') + (m.soft ? 'f' : '') + defs;
  mat.onBeforeCompile = sh => {
    patchVert(sh, m, false);
    sh.fragmentShader = defs + sh.fragmentShader
      .replace('#include <map_fragment>', KIT_MAP)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=kR;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=kM;')
      .replace('#include <normal_fragment_maps>', 'normal=normalize(normal+(mat3(viewMatrix)*(toW*kD)));')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=vC.rgb*vA.z*uGlow*vGlow+vec3(1.0,.85,.7)*vFlash;')
      .replace('#include <aomap_fragment>', `{ float ao=mix(0.25,1.0,kAO); reflectedLight.indirectDiffuse*=ao;
        reflectedLight.indirectSpecular*=computeSpecularOcclusion(saturate(dot(geometryNormal,geometryViewDir)),ao,material.roughness);
        reflectedLight.directDiffuse*=mix(0.7,1.0,kAO); }`);
    light(sh, { rim: true, sss: m.soft, sheen: m.soft });
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', FRAG_PARS + '\nvoid main() {');
  };
  return mat;
}
function leafMat(m) {
  const mat = new THREE.MeshStandardMaterial({ map: tex('foliage', { repeat: false }), alphaTest: .42, side: THREE.DoubleSide, roughness: .7, metalness: 0 });
  mat.customProgramCacheKey = () => 'leaf';
  mat.onBeforeCompile = sh => {
    patchVert(sh, m, true);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb*=vC.rgb*2.1; float kAO=vA.w; gTrans=.5; gScatter=vec3(.35,.4,.2);`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection=1.0; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;')
      .replace('#include <aomap_fragment>', `reflectedLight.directSpecular*=0.3; reflectedLight.indirectSpecular*=0.4;
        reflectedLight.indirectDiffuse*=mix(.6,1.3,kAO); reflectedLight.directDiffuse*=mix(.7,1.0,kAO);`);
    light(sh, { sss: true });
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', FRAG_PARS + '\nvoid main() {');
  };
  return mat;
}
function depthMat(m, leaf) {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, ...(leaf ? { map: tex('foliage', { repeat: false }), alphaTest: .42, side: THREE.DoubleSide } : {}) });
  mat.customProgramCacheKey = () => 'kitd' + (m.joints ? 'j' : '') + (leaf ? 'l' : '') + (m.sway ? 's' : '');
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U); if (m.joints) sh.uniforms.uJ = m.joints;
    sh.vertexShader = (m.joints ? '#define JOINTS\n' : '') + (leaf ? '#define LEAF\n' : '') + (m.sway ? '#define SWAY\n' : '') + sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_PARS)
      .replace('#include <begin_vertex>', VERT_MAIN + 'vec3 transformed=kP;');
  };
  return mat;
}

let shared = {}, sharedKey = '';
function mats(m) {
  if (sharedKey !== Q.key) { shared = {}; sharedKey = Q.key; }
  if (m.mat && m.matKey === Q.key) return m.mat;
  m.matKey = Q.key;
  shared.l ||= leafMat(m); shared.ld ||= depthMat(m, true); shared.d ||= depthMat({}, false);
  // each model keeps its own numbers but shares one program
  return m.mat = { s: m.solid ? solidMat(m) : null, d: m.joints || m.sway ? depthMat(m, false) : shared.d, l: shared.l, ld: shared.ld };
}

export async function loadKits(list = KITS) {
  U.uDetail.value ||= tex('detail', { srgb: false });
  const leaf = tex('foliage', { repeat: false });
  await Promise.all([ready(U.uDetail.value, leaf, tex('puff', { srgb: false, repeat: false }), tex('noise', { srgb: false }), tex('water_n', { srgb: false })), ...list.map(async k => {
    const pk = await loadPack(k + '.bin');
    for (const [name, e] of Object.entries(pk.meta)) if (!models.has(name)) models.set(name, decode(name, e, pk, k));
  })]);
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

/** A growable instanced batch of one model. */
export class Batch {
  constructor(name, parent, cap = 16, shadow = true) {
    this.m = models.get(name); if (!this.m) throw new Error('no model ' + name);
    this.parent = parent; this.shadow = shadow; this.n = 0; this.meshes = []; this.alloc(cap);
  }
  alloc(cap) {
    const old = this.meshes; this.cap = cap; this.meshes = [];
    this.T = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.A = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const M = mats(this.m); let im = null;
    for (const [g, mat, d] of [[this.m.solid, M.s, M.d], [this.m.leaf, M.l, M.ld]]) {
      if (!g) continue;
      const geo = new THREE.BufferGeometry();
      for (const k in g.attributes) geo.setAttribute(k, g.attributes[k]);
      geo.setIndex(g.index); geo.boundingSphere = g.boundingSphere; geo.boundingBox = g.boundingBox;
      geo.setAttribute('iT', this.T); geo.setAttribute('iA', this.A);
      const mesh = new THREE.InstancedMesh(geo, mat, cap);
      if (im) mesh.instanceMatrix = im; else { im = mesh.instanceMatrix; im.setUsage(THREE.DynamicDrawUsage); }
      mesh.customDepthMaterial = d; mesh.castShadow = this.shadow; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0;
      this.parent.add(mesh); this.meshes.push(mesh);
    }
    this.im = im;
    if (old.length) { im.array.set(old[0].instanceMatrix.array); this.T.array.set(old[0].geometry.attributes.iT.array); this.A.array.set(old[0].geometry.attributes.iA.array); this.drop(old); }
  }
  drop(list) { for (const o of list) { this.parent.remove(o); for (const k of Object.keys(o.geometry.attributes)) if (k[0] !== 'i') o.geometry.deleteAttribute(k); o.geometry.setIndex(null); o.geometry.dispose(); o.dispose(); } }
  begin() { this.n = 0; }
  /** o: {x,y,z,ry,rx,rz,s,sx,sy,sz,tint,flash,ph,amp,aim,glow,q} */
  add(o) {
    if (this.n >= this.cap) this.alloc(this.cap * 2);
    const i = this.n++, s = o.s ?? 1;
    _p.set(o.x || 0, o.y || 0, o.z || 0); _s.set(s * (o.sx ?? 1), s * (o.sy ?? 1), s * (o.sz ?? 1));
    if (o.q) _q.copy(o.q); else _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'));
    _m.compose(_p, _q, _s); _m.toArray(this.im.array, i * 16);
    const T = this.T.array, A = this.A.array, k = i * 4;
    if (o.tint !== undefined) { _c.set(o.tint); T[k] = _c.r; T[k + 1] = _c.g; T[k + 2] = _c.b; } else T[k] = T[k + 1] = T[k + 2] = 1;
    T[k + 3] = o.flash || 0;
    A[k] = o.ph || 0; A[k + 1] = o.amp ?? 1; A[k + 2] = o.aim || 0; A[k + 3] = o.glow ?? 1;
    return i;
  }
  end() {
    for (const o of this.meshes) { o.count = this.n; o.visible = this.n > 0; }
    if (!this.n) return;
    for (const [a, w] of [[this.im, 16], [this.T, 4], [this.A, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * w); a.needsUpdate = true; }
  }
  dispose() { this.drop(this.meshes); this.meshes = []; }
}

/** Decides which instances are worth drawing: those in view, plus any near enough to cast a visible shadow. */
export class Culler {
  constructor() { this.f = new THREE.Frustum(); this.m = new THREE.Matrix4(); this.s = new THREE.Sphere(); this.focus = new THREE.Vector3(); this.reach = 0; this.eye = new THREE.Vector3(); this.min = .0025; }
  set(cam, focus, reach) { this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.f.setFromProjectionMatrix(this.m); this.eye.copy(cam.position); if (focus) this.focus.copy(focus); this.reach = reach; }
  sees(x, y, z, r, shadow) {
    const c = this.s.center.set(x, y, z); this.s.radius = r;
    if (c.distanceToSquared(this.eye) * this.min * this.min > r * r) return false;
    return this.f.intersectsSphere(this.s) || (shadow && this.reach > 0 && Math.abs(x - this.focus.x) < this.reach + r && Math.abs(z - this.focus.z) < this.reach + r);
  }
}
const radius = (m, o) => { const b = (m.solid || m.leaf).boundingSphere; return (b.radius + b.center.length()) * (o.s ?? 1) * Math.max(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1); };

/** Immediate-mode collection of batches: call put() per object each frame. */
export class Herd {
  constructor(parent, shadow = true) { this.parent = parent; this.b = new Map(); this.shadow = shadow; this.cull = null; }
  begin() { for (const b of this.b.values()) b.begin(); }
  put(name, o) {
    let b = this.b.get(name); if (!b) { if (!models.has(name)) return; b = new Batch(name, this.parent, 8, this.shadow); this.b.set(name, b); }
    if (this.cull && !this.cull.sees(o.x || 0, o.y || 0, o.z || 0, radius(b.m, o), this.shadow)) return;
    b.add(o);
  }
  end() { for (const b of this.b.values()) b.end(); }
  dispose() { for (const b of this.b.values()) b.dispose(); this.b.clear(); }
}
/** Static scatter. cull() repacks the visible instances when the view has moved. */
export function scatter(parent, list, shadow = true) {
  const h = new Herd(parent, shadow); for (const o of list) h.put(o.m, o); h.end();
  const sets = [...h.b.values()].filter(b => b.n > 12).map(b => {
    const M = b.im.array.slice(0, b.n * 16), S = new Float32Array(b.n * 4), bs = (b.m.solid || b.m.leaf).boundingSphere;
    for (let i = 0; i < b.n; i++) { _m.fromArray(M, i * 16); _p.copy(bs.center).applyMatrix4(_m); S.set([_p.x, _p.y, _p.z, bs.radius * _m.getMaxScaleOnAxis() * 1.1 + .5], i * 4); }
    return { b, n: b.n, M, S, T: b.T.array.slice(0, b.n * 4), A: b.A.array.slice(0, b.n * 4), on: new Uint8Array(b.n).fill(1) };
  });
  h.cull = c => {
    for (const s of sets) {
      let changed = false;
      for (let i = 0; i < s.n; i++) { const v = c.sees(s.S[i * 4], s.S[i * 4 + 1], s.S[i * 4 + 2], s.S[i * 4 + 3], shadow) ? 1 : 0; if (v !== s.on[i]) { s.on[i] = v; changed = true; } }
      if (!changed) continue;
      const b = s.b; let k = 0;
      for (let i = 0; i < s.n; i++) if (s.on[i]) { b.im.array.set(s.M.subarray(i * 16, i * 16 + 16), k * 16); b.T.array.set(s.T.subarray(i * 4, i * 4 + 4), k * 4); b.A.array.set(s.A.subarray(i * 4, i * 4 + 4), k * 4); k++; }
      b.n = k; b.end();
    }
  };
  return h;
}
export { srgb };
