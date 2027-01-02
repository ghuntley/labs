// Screen-space lighting and lens effects: ambient occlusion, contact shadows,
// volumetric sunlight marched through the shadow map, and depth of field.
import * as THREE from './three.js';
import { G } from './shade.js';

export const SCREEN_TIERS = [
  null,
  { div: 3, ao: 6, contact: 6, vol: 10, dof: 8 },
  { div: 2, ao: 10, contact: 10, vol: 16, dof: 14 },
  { div: 2, ao: 14, contact: 14, vol: 24, dof: 20 },
];

const COMMON = /* glsl */`
uniform sampler2D tDepth; uniform vec2 uNF;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float linZ(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
float zAt(vec2 uv){ return linZ(texture2D(tDepth,uv).x); }
uniform vec2 uTan;
vec3 vpos(vec2 uv, float z){ return vec3((uv*2.-1.)*uTan*z,-z); }
vec2 vproj(vec3 p){ return p.xy/(-p.z)/uTan*.5+.5; }
`;

export class ScreenFX {
  constructor(post, tier, mk) {
    const T = this.T = SCREEN_TIERS[tier];
    const rt = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.a = rt(); this.b = rt(); this.dof = rt(); this.post = post;
    const shared = this.shared = { tDepth: { value: post.rt.depthTexture }, uNF: { value: new THREE.Vector2(0.5, 5000) }, uTan: { value: new THREE.Vector2(1, 1) } };
    this.u = { ...shared, uSunV: { value: new THREE.Vector3() }, uCamW: { value: new THREE.Matrix4() }, uShM: { value: new THREE.Matrix4() }, tSh: { value: null }, uVol: { value: new THREE.Vector4(0.004, 0.03, 0, 0.6) }, uSunW: G.uSunDir, uFull: { value: new THREE.Vector2() }, uHasSh: { value: 0 }, tNoise: G.tNoise, uTime: G.uTime };
    this.light = mk(COMMON + THREE.ShaderChunk.packing + `
      uniform vec3 uSunV, uSunW; uniform mat4 uCamW, uShM; uniform sampler2D tSh, tNoise; uniform vec4 uVol; uniform vec2 uFull; uniform float uHasSh, uTime;
      float sunVis(vec3 w){
        if(uHasSh<.5) return 1.;
        vec4 s=uShM*vec4(w,1.); vec3 c=s.xyz/s.w;
        if(c.x<0.||c.y<0.||c.x>1.||c.y>1.||c.z>1.) return 1.;
        return step(c.z-.001,unpackRGBAToDepth(texture2D(tSh,c.xy)));
      }
      void main(){
        float d=texture2D(tDepth,vUv).x; float z=linZ(d); vec3 P=vpos(vUv,z);
        float j=ign(gl_FragCoord.xy), j2=ign(gl_FragCoord.xy+17.31);
        float ao=1., cs=1.;
        if(d<.99999&&z<400.){
          // normal from the flatter neighbour on each axis
          vec2 e=uFull;
          vec3 r=vpos(vUv+vec2(e.x,0.),zAt(vUv+vec2(e.x,0.)))-P, l=P-vpos(vUv-vec2(e.x,0.),zAt(vUv-vec2(e.x,0.)));
          vec3 t=vpos(vUv+vec2(0.,e.y),zAt(vUv+vec2(0.,e.y)))-P, b=P-vpos(vUv-vec2(0.,e.y),zAt(vUv-vec2(0.,e.y)));
          vec3 N=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
          float rad=clamp(z*.06,.8,6.);
          float occ=0.; float ang=j*6.2832;
          for(int i=0;i<${T.ao};i++){
            float f=(float(i)+.5)/${T.ao}.; float a=ang+float(i)*2.39996;
            vec2 o=vec2(cos(a),sin(a))*f*rad;
            vec2 uv=vUv+o/z/uTan*.5;
            vec3 v=vpos(uv,zAt(uv))-P; float vv=dot(v,v);
            occ+=max(0.,dot(v,N)*inversesqrt(vv+1e-4)-.12)*(1.-smoothstep(rad*rad*.5,rad*rad*2.5,vv));
          }
          ao=clamp(1.-occ/${T.ao}.*2.2,0.,1.);
          ao=mix(ao,1.,smoothstep(200.,400.,z));
          // contact shadows
          if(z<120.&&dot(N,uSunV)>0.){
            float len=clamp(z*.035,.5,2.5); vec3 S=P+N*(.03+z*.004);
            for(int i=0;i<${T.contact};i++){
              vec3 Q=S+uSunV*len*(float(i)+j)/${T.contact}.;
              vec2 uv=vproj(Q); if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) break;
              float dz=-Q.z-zAt(uv);
              if(dz>.02+z*.002&&dz<.6+z*.01){ cs=0.; break; }
            }
            cs=mix(cs,1.,smoothstep(70.,120.,z));
          }
        }
        // volumetric in-scattering
        float vol=0.;
        if(uVol.x>0.){
          vec3 O=uCamW[3].xyz; vec3 D=normalize(mat3(uCamW)*P);
          float L=min(length(P),260.); float acc=0.;
          for(int i=0;i<${T.vol};i++){
            float f=(float(i)+j)/${T.vol}.; float s=f*f*L; float ds=2.*f*L/${T.vol}.;
            vec3 w=O+D*s;
            float den=uVol.x*exp(-max(w.y-uVol.z,0.)*uVol.y);
            den*=.55+.9*texture2D(tNoise,w.xz*.006+w.y*.01+uTime*.01).r;
            acc+=den*ds*sunVis(w);
          }
          float g=uVol.w, ct=dot(D,uSunW);
          float ph=(1.-g*g)/pow(1.+g*g-2.*g*ct,1.5)*.25;
          vol=(1.-exp(-acc))*(.06+min(ph,2.5));
        }
        gl_FragColor=vec4(ao,cs,vol,min(z,4000.));
      }`, this.u);
    this.blur = mk(`uniform vec2 uDir; void main(){ vec4 c=texture2D(tSrc,vUv); vec3 acc=c.rgb; float w=1.;
      for(int i=-3;i<=3;i++){ if(i==0) continue; vec4 s=texture2D(tSrc,vUv+uDir*uPx*float(i)); float k=exp(-float(i*i)*.15)*max(0.,1.-abs(s.a-c.a)/(c.a*.06+.2)); acc+=s.rgb*k; w+=k; }
      gl_FragColor=vec4(acc/w,c.a); }`, { uDir: { value: new THREE.Vector2() } });
    // uF: focus distance, aperture, max blur (fraction of height), near-field weight
    this.fu = { ...shared, uF: { value: new THREE.Vector4(25, 0, 0.006, 0) }, uAsp: { value: 1 } };
    this.dofM = mk(COMMON + COC + `uniform float uAsp;
      void main(){
        float z=zAt(vUv); float c0=coc(z);
        vec3 acc=texture2D(tSrc,vUv).rgb; if(any(isnan(acc))) acc=vec3(0.); acc=min(acc,vec3(64.)); float w=1.; float cmax=c0;
        float R=uF.z;
        for(int i=0;i<${T.dof};i++){
          float f=sqrt((float(i)+.5)/${T.dof}.); float a=float(i)*2.39996;
          vec2 o=vec2(cos(a)/uAsp,sin(a))*f*R; vec2 uv=vUv+o;
          float sz=zAt(uv); float sc=coc(sz);
          if(sz>z) sc=min(sc,c0*2.);
          float k=smoothstep(f-.1,f+.1,sc);
          vec3 sm=texture2D(tSrc,uv).rgb; if(any(isnan(sm))) sm=vec3(0.); acc+=min(sm,vec3(12.))*k; w+=k;
          if(sz<z) cmax=max(cmax,sc*k);
        }
        gl_FragColor=vec4(acc/w,cmax);
      }`, this.fu);
  }
  size(w, h) { const a = Math.max(2, Math.round(w / this.T.div)), b = Math.max(2, Math.round(h / this.T.div)); for (const t of [this.a, this.b, this.dof]) t.setSize(a, b); this.u.uFull.value.set(1 / w, 1 / h); this.fu.uAsp.value = w / h; }
  render(R) {
    const cam = R.cam, P = this.post, u = this.u;
    this.shared.uNF.value.set(cam.near, cam.far);
    const ty = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2); this.shared.uTan.value.set(ty * cam.aspect, ty);
    u.uSunV.value.copy(G.uSunDir.value).transformDirection(cam.matrixWorldInverse);
    u.uCamW.value.copy(cam.matrixWorld);
    const sm = R.sun.castShadow && R.sun.shadow.map;
    u.uHasSh.value = sm ? 1 : 0; u.tSh.value = sm ? sm.texture : null; u.uShM.value.copy(R.sun.shadow.matrix);
    P.pass(this.light, P.rt, this.a);
    this.blur.uniforms.uDir.value.set(1, 0); P.pass(this.blur, this.a, this.b);
    this.blur.uniforms.uDir.value.set(0, 1); P.pass(this.blur, this.b, this.a);
    if (this.fu.uF.value.y > 0.001) P.pass(this.dofM, P.rt, this.dof);
  }
  dispose() { for (const t of [this.a, this.b, this.dof]) t.dispose(); for (const m of [this.light, this.blur, this.dofM]) m.dispose(); }
}

export const COC = /* glsl */`
uniform vec4 uF;
float coc(float z){ float c=(z-uF.x)/max(z,1.); c=c<0.?-c*uF.w:max(c-.25,0.)*1.33; return clamp(c*uF.y,0.,1.); }
`;
