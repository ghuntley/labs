// Horizon-based occlusion, bokeh depth of field and metered exposure for the temporal frame.
import * as THREE from '../three.js';
import { pass, U, SAFE } from './frame.js';
import { FRAME as T } from './tuning.js';

// rgb: light bounced off nearby surfaces. a: visibility.
export function gtao(DEPTH, q) {
  const S = q.ao > 1 ? 3 : 2, N = q.ao > 1 ? 5 : 4, C = q.ao > 1 ? 10 : 6;
  return DEPTH + `
uniform vec2 uPx; uniform sampler2D tSrc; uniform vec4 uKey; uniform vec3 uK; uniform float uFrame, uRad;
void main(){
  float d=texture2D(tDepth,vUv).x;
  if (d>=.99999){ gl_FragColor=vec4(0.,0.,0.,1.); return; }
  vec3 p=vpos(vUv); float z=-p.z;
  vec3 pr=vpos(vUv+vec2(uPx.x,0)), pl=vpos(vUv-vec2(uPx.x,0)), pu=vpos(vUv+vec2(0,uPx.y)), pd=vpos(vUv-vec2(0,uPx.y));
  vec3 dx = abs(pr.z-p.z)<abs(p.z-pl.z)? pr-p : p-pl; vec3 dy = abs(pu.z-p.z)<abs(p.z-pd.z)? pu-p : p-pd;
  vec3 n=cross(dx,dy); n=dot(n,n)>1e-20?normalize(n):vec3(0.,0.,1.);
  vec3 V=-p/max(length(p),1e-4);
  float rad=clamp(uRad*(.6+z*.08), .25, uRad*3.);
  vec2 sr=min(rad/(z*uTan)*.5, vec2(.12));
  vec2 fc=gl_FragCoord.xy+uFrame*5.588238;
  float j=ign(fc), j2=ign(fc.yx+17.);
  float vis=0.; vec3 gi=vec3(0.);
  for(int s=0;s<${S};s++){
    float a=(float(s)+j)/${S}.*PI; vec2 dir=vec2(cos(a),sin(a));
    vec3 dv=vec3(dir,0.), o=dv-V*dot(dv,V), ax=cross(o,V); ax=dot(ax,ax)>1e-10?normalize(ax):vec3(1,0,0);
    vec3 pn=n-ax*dot(n,ax); float pl2=length(pn); pn/=max(pl2,1e-4);
    float cn=clamp(dot(pn,V),-1.,1.), an=sign(dot(o,pn))*acos(cn);
    vec2 hc=vec2(-1.);
    for(int k=0;k<2;k++){
      float sg=k==0?1.:-1., lo=cos(an+sg*PI*.5), h=lo;
      for(int i=0;i<${N};i++){
        float t=(float(i)+j2)/${N}.; t=t*t*.85+t*.15;
        vec2 uv=vUv+dir*sg*max(sr*t, uPx*1.5*(float(i)+1.));
        vec3 sv=vpos(uv)-p; float l=length(sv)+1e-4;
        float c=dot(sv/l,V); float w=sat(1.-(l-rad*.4)/(rad*.8));
        h=max(h,mix(lo,c,w));
      }
      if(k==0) hc.x=h; else hc.y=h;
    }
    float h1=an+min(acos(clamp(hc.x,-1.,1.))-an,PI*.5), h0=an+max(-acos(clamp(hc.y,-1.,1.))-an,-PI*.5);
    float sn=sin(an);
    vis+=pl2*.25*((cn+2.*h0*sn-cos(2.*h0-an))+(cn+2.*h1*sn-cos(2.*h1-an)));
    if (uK.y>0.) for(int k=0;k<2;k++){
      vec2 g=vUv+dir*(k==0?1.:-1.)*sr*(1.5+j2*4.);
      vec3 s2=vpos(g)-p; float l2=length(s2)+1e-3;
      float w=sat(dot(n,s2/l2))*(1.-smoothstep(rad*3.,rad*10.,l2));
      vec3 gc=texture2D(tSrc,g).rgb; if(gc.r>=0.&&gc.g>=0.&&gc.b>=0.) gi+=min(gc,vec3(4.))*w;
    }
  }
  float fade=smoothstep(60.,160.,z);
  float ao=mix(pow(sat(vis/${S}.),1.4),1.,fade);
  float cs=1.;
  if (uK.x>0. && z<40.){
    vec3 L = uKey.w>.5 ? normalize(uKey.xyz-p) : uKey.xyz; float nl=dot(n,L);
    if (nl>.05){
      float len=clamp(z*.05,.12,1.2); vec3 o=p+n*(.01+z*.004);
      for(int i=0;i<${C};i++){
        float t=(float(i)+j2)/${C}.; vec3 s=o+L*len*t;
        vec2 su=toUv(s); if (su.x<0.||su.y<0.||su.x>1.||su.y>1.) break;
        float dz=-s.z-linZ(texture2D(tDepth,su).x);
        if (dz>.004+z*.002 && dz<len*.5){ cs=t*t; break; }
      }
      cs=mix(1.,cs,uK.x*smoothstep(.05,.3,nl)*(1.-smoothstep(25.,40.,z)));
    }
  }
  gl_FragColor=vec4(gi/${S * 2}.*uK.y*(1.-fade), mix(1.,ao,uK.z)*cs);
}`;
}

// Signed circle of confusion in units of the widest blur: negative in front of the focus.
const COC = `uniform vec3 uDof;
float coc(float z){ float f=max(uDof.x,.1), r=(z-f)/max(z,.05);
  float a=sign(r)*sat((abs(r)-.15)*1.4)*uDof.y*(r<0.?.7:1.);
  float b=smoothstep(f*4.,f*16.+20.,z)*uDof.z - sat((f*.45-z)/f)*uDof.z*2.;
  return clamp(abs(a)>abs(b)?a:b,-1.,1.); }`;

export class Lens {
  constructor(P, DEPTH) {
    this.P = P; const N = P.q.dof > 1 ? 48 : 24;
    this.a = new THREE.WebGLRenderTarget(4, 4, P.hdr); this.b = new THREE.WebGLRenderTarget(4, 4, P.hdr); this.out = new THREE.WebGLRenderTarget(4, 4, P.hdr);
    const u = { ...P.common, uDof: P.grade.uDof, uPx: U(new THREE.Vector2()), uMax: U(new THREE.Vector2()) };
    this.u = u;
    this.down = pass(SAFE + DEPTH + COC + `uniform sampler2D tSrc; uniform vec2 uPx;
void main(){ vec3 c=vec3(0.); float k=0., w=0.;
  for(int i=0;i<4;i++){ vec2 uv=vUv+(vec2(i&1,i>>1)-.5)*uPx; vec3 s=min(safe(texture2D(tSrc,uv).rgb),24.); float q=coc(linZ(texture2D(tDepth,uv).x));
    c+=s; if(abs(q)>abs(k)||i==0) k=q; }
  gl_FragColor=vec4(c*.25,k); }`, { ...u, tSrc: U(null) });
    this.gather = pass(COC + `uniform sampler2D tSrc; uniform vec2 uMax;
void main(){ vec4 c0=texture2D(tSrc,vUv); float r0=abs(c0.a);
  vec3 far=c0.rgb, near=vec3(0.); float fw=1., nw=0., cover=0.;
  float rot=ign(gl_FragCoord.xy)*.5;
  for(int i=0;i<${N};i++){
    float t=sqrt((float(i)+.5)/${N}.), a=float(i)*2.39996+rot; vec2 o=vec2(cos(a),sin(a))*t;
    vec4 s=texture2D(tSrc,vUv+o*uMax); float r=abs(s.a);
    float hit=smoothstep(t-.06,t+.02,r);
    if (s.a<0.){ near+=s.rgb*hit; nw+=hit; cover+=hit; }
    // background never spills over what is in front of it
    float lim=s.a>c0.a?min(r,r0):r; float w=smoothstep(t-.06,t+.02,lim);
    far+=s.rgb*w; fw+=w;
  }
  far/=fw; near/=max(nw,1e-3);
  float na=sat(cover/${N}.*2.2);
  if (c0.a<0.) na=max(na,smoothstep(.05,.3,r0));
  gl_FragColor=vec4(mix(far,near,na), max(na, r0)); }`, { ...u, tSrc: U(this.a.texture) });
    this.mix = pass(DEPTH + COC + `uniform sampler2D tSrc, tB; uniform vec2 uPx;
void main(){ vec3 c=texture2D(tSrc,vUv).rgb; vec4 b=vec4(0.);
  for(int i=0;i<4;i++) b+=texture2D(tB,vUv+(vec2(i&1,i>>1)-.5)*uPx*2.); b*=.25;
  float k=abs(coc(linZ(texture2D(tDepth,vUv).x)));
  gl_FragColor=vec4(mix(c,b.rgb,smoothstep(.04,.2,max(k,b.a*.8))),1.); }`, { ...u, tSrc: U(null), tB: U(this.b.texture) });
  }
  setSize(w, h) {
    this.a.setSize(w >> 1, h >> 1); this.b.setSize(w >> 1, h >> 1); this.out.setSize(w, h);
    this.u.uPx.value.set(1 / w, 1 / h); this.u.uMax.value.set(T.dofMaxFrac * h / w, T.dofMaxFrac);
  }
  render(src) {
    const d = this.u.uDof.value; if (d.y < 0.01 && d.z < 0.01) return src;
    this.down.uniforms.tSrc.value = src.texture; this.P.draw(this.down, this.a); this.P.draw(this.gather, this.b);
    this.mix.uniforms.tSrc.value = src.texture; this.P.draw(this.mix, this.out); return this.out;
  }
  dispose() { for (const o of [this.a, this.b, this.out, this.down, this.gather, this.mix]) o.dispose(); }
}

// Meters the frame on the GPU and eases exposure toward the look's target.
export class Meter {
  constructor(P) {
    this.P = P; this.small = new THREE.WebGLRenderTarget(32, 32, P.hdr); this.st = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { ...P.hdr, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })); this.i = 0; this.fresh = true;
    this.k = U(new THREE.Vector4(0.12, 0.5, 0.6, 1.8)); // target, strength, lowest, highest
    this.down = pass(SAFE + `uniform sampler2D tSrc; void main(){ float s=0.; for(int i=0;i<16;i++){ vec2 o=(vec2(i&3,i>>2)-1.5)/128.; s+=log2(clamp(luma(safe(texture2D(tSrc,vUv+o).rgb)),.002,8.)); } gl_FragColor=vec4(s/16.,0.,0.,1.); }`, { tSrc: U(null) });
    this.adapt = pass(`uniform sampler2D tSrc, tPrev; uniform vec4 uK, uT; uniform float uExp;
void main(){ float s=0., w=0.;
  for(int y=0;y<16;y++)for(int x=0;x<16;x++){ vec2 uv=(vec2(x,y)+.5)/16.; vec2 c=uv-.5; float l=texture2D(tSrc,uv).r; float k=exp(-dot(c,c)*5.)*(l<-8.5?.15:1.); s+=l*k; w+=k; }
  float avg=exp2(s/w)*uExp; float want=clamp(pow(uK.x/max(avg,1e-4),uK.y),uK.z,uK.w);
  float was=texture2D(tPrev,vec2(.5)).r; if(!(was>0.)||uT.y>.5) was=want;
  float r=want<was?uT.z:uT.w; gl_FragColor=vec4(was+(want-was)*(1.-exp(-uT.x*r)),avg,0.,1.); }`, { tSrc: U(this.small.texture), tPrev: U(null), uK: this.k, uT: U(new THREE.Vector4()), uExp: P.grade.uExp });
  }
  set(o) { const m = o.meter || []; this.k.value.set(m[0] ?? T.meterTarget, m[1] ?? T.meterStrength, m[2] ?? T.meterMin, m[3] ?? T.meterMax); }
  render(src, dt, cut) {
    this.down.uniforms.tSrc.value = src.texture; this.P.draw(this.down, this.small);
    const u = this.adapt.uniforms; u.tPrev.value = this.st[this.i].texture; u.uT.value.set(dt, cut || this.fresh ? 1 : 0, T.meterDownPerS, T.meterUpPerS);
    this.i = 1 - this.i; this.P.draw(this.adapt, this.st[this.i]); this.fresh = false; return this.st[this.i].texture;
  }
  dispose() { for (const o of [this.small, ...this.st, this.down, this.adapt]) o.dispose(); }
}
