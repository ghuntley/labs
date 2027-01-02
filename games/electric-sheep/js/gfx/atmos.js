// Screen-space lighting gathered at half resolution: ambient occlusion, contact
// shadows, one bounce of nearby light, and light scattered in the air.
import * as THREE from './three.js';
import { COMMON } from './glsl.js';

const U = v => ({ value: v });
const _s = new THREE.Vector3();
export const MAX_VOL = 4;

const FRAG = (ao, cs, vol) => /* glsl */`
precision highp float;
in vec2 vUv; out vec4 o;
${COMMON}
uniform sampler2D tSrc; uniform highp sampler2D tDepth;
uniform vec2 uNF, uTan, uPx; uniform mat4 uInvView;
uniform vec4 uAo;    // radius in metres, strength, contact length, contact strength
uniform vec4 uAoS;   // largest radius as a share of the frame, share kept on the cast, share kept on the backdrop, reach in metres
uniform vec4 uKeyL;  // view-space direction to the key light, bounce strength
uniform vec4 uVol[${MAX_VOL}]; uniform vec3 uVolC[${MAX_VOL}]; // world position and reach; colour
uniform float uVolK; // softness of the core
uniform vec4 uShaftA, uShaftB; uniform vec3 uShaftC; // a cone of light from A (radius w) to B (radius w)
uniform vec4 uAir;   // density, time, slats, share of a shaft seen over the cast
uniform vec4 uSunS;  // screen position of the sun, strength
uniform vec3 uSunC;

float linZ(vec2 uv){ float z=texture(tDepth,uv).x*2.-1.; return min(uNF.y,2.*uNF.x*uNF.y/max(uNF.y+uNF.x-z*(uNF.y-uNF.x),1e-4)); }
vec3 vpos(vec2 uv, float z){ return vec3((uv*2.-1.)*uTan*z,-z); }
vec2 proj(vec3 p){ return p.xy/(-p.z)/uTan*.5+.5; }
bool plate(vec2 uv){ return texture(tSrc,uv).a>1.5; }
vec3 col(vec2 uv){ vec3 c=texture(tSrc,uv).rgb; return (c.r>=0.&&c.g>=0.&&c.b>=0.)?min(c,vec3(4.)):vec3(0.); }

void main(){
  float z=linZ(vUv); vec3 P=vpos(vUv,z); bool bg=plate(vUv);
  float rnd=hash12(gl_FragCoord.xy), ang=rnd*6.2832;
  float occ=1.; vec3 add=vec3(0.);
  if(z<min(uNF.y*.9,uAoS.w)&&uAo.y>0.){
    // normal from the nearer neighbours, so silhouettes stay clean
    vec2 ex=vec2(uPx.x,0), ey=vec2(0,uPx.y);
    vec3 r=vpos(vUv+ex,linZ(vUv+ex))-P, l=P-vpos(vUv-ex,linZ(vUv-ex)), t=vpos(vUv+ey,linZ(vUv+ey))-P, b=P-vpos(vUv-ey,linZ(vUv-ey));
    vec3 N=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
    // close shots are long lenses, so the reach follows the size of the frame
    float view=z*uTan.y*2., R=min(uAo.x,view*uAoS.x), rad=R/view, a=0.; vec3 gi=vec3(0.);
    float keep=bg?uAoS.z:uAoS.y;
    for(int i=0;i<${ao};i++){
      float f=(float(i)+.5)/${ao}.; float th=ang+f*18.85;
      vec2 uv=vUv+vec2(cos(th),sin(th))*rad*(.15+.85*f)*vec2(uTan.y/uTan.x,1.);
      vec3 d=vpos(uv,linZ(uv))-P; float dd=dot(d,d), dl=sqrt(dd)+1e-5;
      float h=max(dot(N,d)/dl-.15,0.)*(1.-smoothstep(R*.5,R*1.5,dl));
      // the backdrop is already occluded; only the cast darkens it
      if(bg&&plate(uv)) continue;
      a+=h; gi+=col(uv)*h;
    }
    float fade=1.-smoothstep(uAoS.w*.6,uAoS.w,z);
    a/=${ao}.; occ=1.-min(.75,sat(a*uAo.y)*keep)*fade;
    add+=gi/${ao}.*uKeyL.w*fade;
    // short rays toward the key light catch the small shadows the shadow map misses
    float s=0., len=uAo.z*R/max(uAo.x,1e-3);
    if(uAo.w>0.) for(int i=1;i<=${cs};i++){
      float f=(float(i)-rnd)/${cs}.;
      vec3 q=P+N*R*.05+uKeyL.xyz*len*f;
      vec2 uv=proj(q); float dz=-q.z-linZ(uv);
      if(dz>R*.04&&dz<R*.5&&!(bg&&plate(uv))){ s=1.-f*f; break; }
    }
    occ*=1.-s*uAo.w*keep*fade;
  }
  vec3 ro=uInvView[3].xyz, rw=(uInvView*vec4(P,1.)).xyz-ro; float len=length(rw); vec3 rd=rw/max(len,1e-4);
  // lamps glowing in the haze: in-scattering integrated along the ray up to the surface
  for(int i=0;i<${MAX_VOL};i++){
    if(uVol[i].w<=0.) continue;
    vec3 q=ro-uVol[i].xyz; float b=dot(rd,q), h=sqrt(max(dot(q,q)-b*b,0.)+.02+uVolK*uVolK*uVol[i].w*uVol[i].w);
    float I=(atan((len+b)/h)-atan(b/h))/h;
    add+=uVolC[i]*I*uAir.x*(1.-smoothstep(uVol[i].w*.5,uVol[i].w,h));
  }
  // a shaft of light, broken by slats and stopped by whoever stands in front of it
  if(uShaftA.w>0.){
    vec3 ax=uShaftB.xyz-uShaftA.xyz; float L=length(ax); ax/=L;
    float t0=max(0.,dot(uShaftA.xyz-ro,rd)-L), t1=min(len,dot(uShaftA.xyz-ro,rd)+L);
    if(t1>t0){
      vec3 sx=normalize(cross(ax,vec3(0,1,0))), sy=cross(sx,ax); float acc=0., dt=(t1-t0)/${vol}.;
      for(int i=0;i<${vol};i++){
        vec3 p=ro+rd*(t0+(float(i)+rnd)*dt), q=p-uShaftA.xyz; float u=dot(q,ax)/L;
        if(u<0.||u>1.) continue;
        float w=mix(uShaftA.w,uShaftB.w,u); vec2 c=vec2(dot(q,sx),dot(q,sy))/w;
        float m=(1.-smoothstep(.5,1.,max(abs(c.x),abs(c.y)*1.3)))*(1.-u*u)*smoothstep(0.,.08,u);
        if(m<=0.) continue;
        m*=mix(1.,smoothstep(.25,.6,abs(fract(c.y*4.)-.5)*2.),uAir.z);
        // mullions and drifting dust break the beam into rays
        m*=.25+1.5*smoothstep(.3,.75,vnoise(vec2(c.x*4.+c.y*1.5,uAir.y*.04)));
        acc+=m;
      }
      float ph=.8+1.*pow(sat(dot(rd,-ax)),4.);
      add+=uShaftC*acc*dt*ph*(bg?1.:uAir.w);
    }
  }
  // sunbeams streaming between the towers
  if(uSunS.z>0.){
    vec2 d=(uSunS.xy-vUv)/${vol}.; vec2 uv=vUv+d*rnd; float acc=0., w=1., ws=0.;
    for(int i=0;i<${vol};i++){ uv+=d; float sky=smoothstep(uSunS.w*.5,uSunS.w,linZ(clamp(uv,0.,1.))); acc+=sky*w; ws+=w; w*=.96; }
    float fall=1.-smoothstep(0.,1.,length((uSunS.xy-vUv)*vec2(uTan.x/uTan.y,1.)));
    // the open sky needs no more light; the beams show against what stands in front of it
    add+=uSunC*acc/ws*uSunS.z*fall*fall*mix(1.,.35,smoothstep(uSunS.w*.5,uSunS.w,z))*smoothstep(0.,uSunS.w*.08,z);
  }
  o=vec4((any(isnan(add))||any(isinf(add)))?vec3(0.):min(add,vec3(16.)),isnan(occ)?1.:occ);
}`;

const BLUR = /* glsl */`
precision highp float; in vec2 vUv; out vec4 o;
uniform sampler2D tA; uniform highp sampler2D tDepth; uniform vec2 uDir, uNF;
float linZ(vec2 uv){ float z=texture(tDepth,uv).x*2.-1.; return min(uNF.y,2.*uNF.x*uNF.y/max(uNF.y+uNF.x-z*(uNF.y-uNF.x),1e-4)); }
void main(){ float z=linZ(vUv); vec4 acc=vec4(0.); float ws=0.;
  for(int i=-3;i<=3;i++){ vec2 uv=vUv+uDir*float(i); float w=exp(-float(i*i)/6.)*(1.-smoothstep(.02,.08,abs(linZ(uv)-z)/z)); acc+=texture(tA,uv)*w; ws+=w; }
  o=ws>1e-3?acc/ws:texture(tA,vUv); }`;

const VERT = 'out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';

export class Atmos {
  constructor(post, q) {
    this.post = post;
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.a = new THREE.WebGLRenderTarget(4, 4, o); this.b = new THREE.WebGLRenderTarget(4, 4, o);
    const [ao, cs, vol] = q.atmos;
    this.u = { tSrc: U(post.scene.texture), tDepth: post.common.tDepth, uNF: post.common.uNF, uTan: U(new THREE.Vector2(1, 1)), uPx: U(new THREE.Vector2()),
      uInvView: U(new THREE.Matrix4()), uAo: U(new THREE.Vector4(0.35, 1.6, 0.25, 0.35)), uAoS: U(new THREE.Vector4(0.07, 0.6, 0.8, 1e5)), uKeyL: U(new THREE.Vector4(0, 1, 0, 0.6)),
      uVol: U(Array.from({ length: MAX_VOL }, () => new THREE.Vector4())), uVolC: U(Array.from({ length: MAX_VOL }, () => new THREE.Vector3())),
      uShaftA: U(new THREE.Vector4()), uShaftB: U(new THREE.Vector4()), uShaftC: U(new THREE.Vector3()), uAir: U(new THREE.Vector4(0.01, 0, 0, 0.5)),
      uSunS: U(new THREE.Vector4()), uVolK: U(0), uSunC: U(new THREE.Vector3()) };
    const mk = (f, u) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false });
    this.m = mk(FRAG(ao, cs, vol), this.u);
    this.blur = mk(BLUR, { tA: U(null), tDepth: post.common.tDepth, uNF: post.common.uNF, uDir: U(new THREE.Vector2()) });
    this.key = new THREE.Vector3(0, 1, 0); this.on = true; this.div = q.atmos[3] || 2;
  }
  get texture() { return this.a.texture; }
  setSize(w, h) { this.w = Math.max(2, Math.round(w / this.div)); this.h = Math.max(2, Math.round(h / this.div)); this.a.setSize(this.w, this.h); this.b.setSize(this.w, this.h); this.u.uPx.value.set(1 / w, 1 / h); }
  clear() { this.u.uVolK.value = 0; for (const v of this.u.uVol.value) v.set(0, 0, 0, 0); this.u.uShaftA.value.set(0, 0, 0, 0); this.u.uSunS.value.set(0, 0, 0, 0); }
  lamp(i, p, reach, c) { this.u.uVol.value[i].set(p[0], p[1], p[2], reach); this.u.uVolC.value[i].set(c[0], c[1], c[2]); }
  shaft(a, ra, b, rb, c, slats = 0) { this.u.uShaftA.value.set(a.x, a.y, a.z, ra); this.u.uShaftB.value.set(b.x, b.y, b.z, rb); this.u.uShaftC.value.set(...c); this.u.uAir.value.z = slats; }
  // Sunbeams from a far point; they fade as it leaves the frame. `sky` is the depth counted as open.
  sun(p, cam, k, sky) {
    const v = _s.copy(p).project(cam), off = Math.max(Math.abs(v.x), Math.abs(v.y));
    const f = v.z > 1 ? 0 : 1 - Math.min(1, Math.max(0, (off - 0.9) / 0.8));
    this.u.uSunS.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, k * f, sky);
  }
  render(cam, time) {
    const u = this.u, e = cam.projectionMatrix.elements;
    u.uTan.value.set(1 / e[0], 1 / e[5]); u.uInvView.value.copy(cam.matrixWorld);
    const k = this.key.clone().transformDirection(cam.matrixWorldInverse); u.uKeyL.value.set(k.x, k.y, k.z, u.uKeyL.value.w);
    u.uAir.value.y = time;
    this.post.draw(this.m, this.a);
    const b = this.blur.uniforms;
    b.tA.value = this.a.texture; b.uDir.value.set(1 / this.w, 0); this.post.draw(this.blur, this.b);
    b.tA.value = this.b.texture; b.uDir.value.set(0, 1 / this.h); this.post.draw(this.blur, this.a);
  }
  dispose() { this.a.dispose(); this.b.dispose(); this.m.dispose(); this.blur.dispose(); }
}
