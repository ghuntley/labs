// Screen-space lighting and lens for lit scenes: ambient occlusion, contact
// shadows, volumetric sunlight, depth fog and depth of field.
import * as THREE from './three.js';
import { U, fsMat } from './core.js';
import { ENV } from './env.js';

const COMMON = `
uniform highp sampler2D tDepth; uniform vec4 uProj; uniform vec2 uNF; uniform mat4 uViewInv; uniform vec2 uPx;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float rawZ(vec2 uv){ return textureLod(tDepth,uv,0.).r; }
float linZ(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
// uProj = 1/P[0], 1/P[5], P[8], P[9], which also covers off-centre frusta
vec3 viewAt(vec2 uv,float z){ vec2 n=uv*2.-1.; return vec3((n+uProj.zw)*uProj.xy*z,-z); }
vec2 uvAt(vec3 p){ return ((p.xy/-p.z)/uProj.xy-uProj.zw)*.5+.5; }
`;

const FOG = `
uniform vec4 uFog;   // density, height falloff, base height, start distance
uniform vec4 uFogC;  // tint, share of sky colour
uniform vec4 uVol;   // density of lit haze, reach, anisotropy, ambient share
uniform vec3 uSunD, uSunC;
float fogAt(float y){ return exp(-max(y-uFog.z,-20.)*uFog.y); }
// optical depth of exponential height fog along a ray
float fogDepth(vec3 o,vec3 d,float L){
  float k=uFog.y, a=uFog.x*fogAt(o.y), dy=d.y*k;
  return abs(dy)<1e-5?a*L:a*(1.-exp(clamp(-dy*L,-60.,20.)))/dy;
}
float phase(float mu,float g){ float g2=g*g; return (1.-g2)/pow(1.+g2-2.*g*mu,1.5)*.25; }
`;

export const defaultFx = () => ({
  cam: null, light: null,
  ao: 1, aoRadius: 1.5, contact: 0.6, contactLen: 0.5,
  fog: 0, fogFall: 0.02, fogBase: 0, fogStart: 0, fogTint: [1, 1, 1], fogSky: 1, fogMax: 1, fogSun: 0.3, fogGain: 0, fogSkyDist: 3000,
  vol: 0, volReach: 120, volG: 0.6, volFall: 0.03, volCol: [1, 1, 1],
  focus: 30, aperture: 0, maxBlur: 0.012, near: 1,
});

export class Post {
  constructor(gfx) {
    this.gfx = gfx; const q = this.q = gfx.q;
    const ldr = gfx.hdr ? {} : { LDR: 1 };
    const hdr = { type: gfx.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    const rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { ...hdr, ...o });
    const v3 = () => U(new THREE.Vector3()), v4 = () => U(new THREE.Vector4());
    const S = this.S = { tDepth: U(null), uProj: v4(), uNF: U(new THREE.Vector2()), uViewInv: U(new THREE.Matrix4()), uPx: U(new THREE.Vector2()), tCol: U(null),
      uFog: v4(), uFogC: v4(), uVol: v4(), uSunD: v3(), uSunC: v3(), tEnv: U(null) };

    // ---- occlusion and contact shadows
    if (q.ao) {
      const o8 = { type: THREE.UnsignedByteType };
      this.occ = [rt(o8), rt(o8)];
      this.occM = fsMat(`${COMMON} uniform vec3 uSunV; uniform vec3 uAO;
        vec3 at(vec2 uv){ return viewAt(uv,linZ(rawZ(uv))); }
        void main(){
          float d=rawZ(vUv); if(d>=.99999){ gl_FragColor=vec4(1.); return; }
          float z=linZ(d); vec3 P=viewAt(vUv,z);
          vec3 r=at(vUv+vec2(uPx.x,0.))-P, l=P-at(vUv-vec2(uPx.x,0.)), t=at(vUv+vec2(0.,uPx.y))-P, b=P-at(vUv-vec2(0.,uPx.y));
          vec3 N=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b)+vec3(0,0,1e-7));
          float R=uAO.x*(1.+z*.01), n0=ign(gl_FragCoord.xy), n1=fract(n0*7.13+.37);
          vec2 sr=min(vec2(R)/uProj.xy/z*.5,vec2(.1));
          float occ=0.;
          for(int i=0;i<AO;i++){
            float f=(float(i)+n1)/float(AO), a=float(i)*2.39996+n0*6.2831853;
            vec3 v=at(vUv+vec2(cos(a),sin(a))*sr*(.06+.94*f*f))-P; float vv=dot(v,v);
            occ+=max(dot(v,N)*inversesqrt(vv+1e-8)-.1,0.)*clamp(1.-vv/(R*R),0.,1.);
          }
          float ao=clamp(1.-occ*(2.6/float(AO))*uAO.y,0.,1.);
          float cs=1.;
        #if CONTACT>0
          if(uAO.z>0.&&dot(N,uSunV)>.05){
            float L=uAO.z*(1.+z*.02), st=L/float(CONTACT); vec3 p=P+N*(L*.03+z*.0015)+uSunV*st*n1;
            for(int i=0;i<CONTACT;i++){
              p+=uSunV*st; float dz=-p.z-linZ(rawZ(uvAt(p)));
              if(dz>L*.03+z*.001&&dz<L*.5){ cs=smoothstep(0.,1.,float(i)/float(CONTACT))*.6; break; }
            }
          }
        #endif
          gl_FragColor=vec4(ao,cs,0.,1.);
        }`, { ...S, uSunV: v3(), uAO: v3() }, { defines: { AO: q.ao, CONTACT: q.contact } });
    }

    // ---- volumetric light: sunlight scattered by haze, shadowed by the scene
    if (q.vol) {
      this.vol = [rt(), rt()];
      this.volM = fsMat(`${COMMON}${FOG}${ENV}
        uniform highp sampler2D tShadow; uniform mat4 uShadowM; uniform float uHasSh, uTime; uniform vec3 uVolC; uniform sampler2D tNoise;
        void main(){
          float d=rawZ(vUv), z=linZ(d); vec3 pv=viewAt(vUv,z); float L=length(pv);
          vec3 dir=normalize(mat3(uViewInv)*pv), o=uViewInv[3].xyz;
          float reach=min(L,uVol.y), j=ign(gl_FragCoord.xy);
          float acc=0., tr=1., prev=0.;
          for(int i=0;i<VOL;i++){
            float f=(float(i)+j)/float(VOL), f1=(float(i)+1.)/float(VOL);
            float t=uVol.y*f*f, seg=uVol.y*(f1*f1-prev*prev); prev=f1;
            if(t>reach) break;
            vec3 p=o+dir*t;
            float lit=1.;
            if(uHasSh>.5){ vec3 s=(uShadowM*vec4(p,1.)).xyz; if(s.x>0.&&s.y>0.&&s.x<1.&&s.y<1.) lit=step(s.z,textureLod(tShadow,s.xy,0.).r); }
            float n=textureLod(tNoise,p.xz*.013+p.y*.02+uTime*.004,0.).r;
            float den=uVol.x*exp(-max(p.y-uFog.z,0.)*uVol.w)*(.45+1.1*n);
            float a=exp(-den*seg);
            acc+=lit*tr*(1.-a); tr*=a;
          }
          float mu=dot(dir,uSunD);
          vec3 c=uSunC*uVolC*acc*(phase(mu,uVol.z)*.8+.06);
          gl_FragColor=vec4(c,tr);
        }`, { ...S, tShadow: U(null), uShadowM: U(new THREE.Matrix4()), uHasSh: U(0), uTime: U(0), uVolC: v3(), tNoise: U(null) }, { defines: { VOL: q.vol, ...ldr } });
    }

    // depth-aware separable blur for the half-size buffers
    this.blurM = fsMat(`${COMMON} uniform sampler2D t; uniform vec2 uDir;
      void main(){ float z=linZ(rawZ(vUv)); vec4 s=texture2D(t,vUv); float w=1.;
        for(int i=-3;i<=3;i++){ if(i==0) continue; vec2 uv=vUv+uDir*float(i); float k=exp(-float(i*i)*.25)*exp(-abs(linZ(rawZ(uv))-z)/(z*.03+1e-3)); s+=texture2D(t,uv)*k; w+=k; }
        gl_FragColor=s/w; }`, { ...S, t: U(null), uDir: U(new THREE.Vector2()) });

    // ---- composite; alpha carries the signed circle of confusion
    this.comp = rt();
    this.compM = fsMat(`${COMMON}${FOG}${ENV}
      uniform sampler2D tCol,tOcc,tVol; uniform vec4 uK; uniform vec4 uDof; uniform vec3 uAmbK;
      void main(){
        vec4 c=texture2D(tCol,vUv); float d=rawZ(vUv); bool sky=d>=.99999;
        float z=sky?uNF.y:linZ(d); vec3 pv=viewAt(vUv,z); float L=length(pv);
        vec3 col=c.rgb;
        if(!sky){
          vec2 oc=texture2D(tOcc,vUv).rg;
          float amb=clamp(c.a,0.,1.);
          col*=mix(1.,oc.r,amb*.9+.1*step(.001,amb));
          col*=mix(1.,oc.g,uK.x*(1.-amb));
        }
        vec3 dir=normalize(mat3(uViewInv)*pv), o=uViewInv[3].xyz;
        if(uFog.x>0.){
          float Lf=max((sky?uK.w:L)-uFog.w,0.);
          float f=min(1.-exp(-fogDepth(o+dir*uFog.w,dir,Lf)),uK.y);
          if(sky) f*=smoothstep(.35,-.02,dir.y);
          vec3 fc=mix(uFogC.rgb,envAt(equirect(normalize(vec3(dir.x,max(dir.y,.03),dir.z))),3.)*uFogC.rgb*uAmbK,uFogC.a);
          fc+=uSunC*phase(dot(dir,uSunD),.7)*uK.z;
          col=mix(col,fc,f);
        }
        if(uVol.x>0.){ vec4 v=texture2D(tVol,vUv); col=col*mix(1.,v.a,.5)+v.rgb; }
        // thin lens: blur grows with distance from the focal plane
        float coc=uDof.y*(z-uDof.x)/max(z,1e-3);
        if(coc<0.) coc*=uDof.w;
        gl_FragColor=vec4(col,clamp(coc,-1.,1.));
      }`, { ...S, tOcc: U(null), tVol: U(null), uK: v4(), uDof: v4(), uAmbK: v3() }, { defines: ldr });

    // ---- depth of field, gathered at half size on a golden-angle disc
    if (q.dof && gfx.hdr) {
      this.dof = [rt(), rt()]; this.out = rt();
      this.preM = fsMat(`uniform sampler2D t; uniform vec2 px;
        void main(){ vec4 a=texture2D(t,vUv+px*vec2(-.5,-.5)),b=texture2D(t,vUv+px*vec2(.5,-.5)),c=texture2D(t,vUv+px*vec2(-.5,.5)),d=texture2D(t,vUv+px*vec2(.5,.5));
          float m=min(min(a.a,b.a),min(c.a,d.a)), M=max(max(a.a,b.a),max(c.a,d.a));
          gl_FragColor=vec4(min((a.rgb+b.rgb+c.rgb+d.rgb)*.25,vec3(24.)),-m>M?m:M); }`, { t: U(null), px: U(new THREE.Vector2()) });
      this.dofM = fsMat(`uniform sampler2D t; uniform vec2 uR;
        void main(){ vec4 c=texture2D(t,vUv); float r0=abs(c.a);
          vec3 acc=c.rgb; float w=1., cov=r0;
          for(int i=0;i<DOF;i++){
            float f=sqrt((float(i)+.5)/float(DOF)), a=float(i)*2.39996;
            vec4 s=texture2D(t,vUv+vec2(cos(a),sin(a))*f*uR);
            float r=abs(s.a); if(s.a>c.a) r=min(r,r0*2.);
            float k=smoothstep(f-.08,f+.08,r);
            acc+=mix(acc/w,s.rgb,k); w+=1.;
            if(s.a<0.) cov=max(cov,r*k);
          }
          gl_FragColor=vec4(acc/w,cov); }`, { t: U(null), uR: U(new THREE.Vector2()) }, { defines: { DOF: q.dof } });
      this.mixM = fsMat(`uniform sampler2D t,tb; uniform float uMaxPx;
        void main(){ vec4 c=texture2D(t,vUv), b=texture2D(tb,vUv); float k=smoothstep(.6,2.5,max(abs(c.a),b.a*.8)*uMaxPx); gl_FragColor=vec4(mix(c.rgb,b.rgb,k),1.); }`, { t: U(null), tb: U(null), uMaxPx: U(1) });
    }
    const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true; this.white = white;
    const none = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); none.needsUpdate = true; this.none = none;
    this.setSize(gfx.pw, gfx.ph);
  }
  setSize(w, h) {
    const k = this.q.post || 0.5, hw = Math.max(2, Math.round(w * k)), hh = Math.max(2, Math.round(h * k));
    this.w = w; this.h = h; this.hw = hw; this.hh = hh;
    for (const t of [...(this.occ || []), ...(this.vol || []), ...(this.dof || [])]) t.setSize(hw, hh);
    this.comp.setSize(w, h); this.out?.setSize(w, h);
  }
  blur(pair) {
    const u = this.blurM.uniforms, g = this.gfx;
    u.t.value = pair[0].texture; u.uDir.value.set(1 / this.hw, 0); g.pass(this.blurM, pair[1]);
    u.t.value = pair[1].texture; u.uDir.value.set(0, 1 / this.hh); g.pass(this.blurM, pair[0]);
    return pair[0].texture;
  }
  // Returns the finished HDR target.
  run(src, fx) {
    const g = this.gfx, S = this.S, cam = fx.cam, L = fx.light, e = cam.projectionMatrix.elements;
    S.tDepth.value = src.depthTexture; S.tCol.value = src.texture;
    S.uProj.value.set(1 / e[0], 1 / e[5], e[8], e[9]); S.uNF.value.set(cam.near, cam.far); S.uViewInv.value.copy(cam.matrixWorld); S.uPx.value.set(1 / this.w, 1 / this.h);
    S.tEnv.value = L.u.tEnv.value; S.uSunD.value.copy(L.u.uSunD.value); S.uSunC.value.copy(L.u.uSunC.value);
    S.uFog.value.set(fx.fog, fx.fogFall, fx.fogBase, fx.fogStart); S.uFogC.value.set(...fx.fogTint, fx.fogSky);
    const vol = this.vol && fx.vol > 0 && fx.noise;
    S.uVol.value.set(vol ? fx.vol : 0, fx.volReach, fx.volG, fx.volFall);

    let occ = this.white, vt = this.none;
    if (this.occ && fx.ao > 0) {
      const u = this.occM.uniforms; u.uSunV.value.copy(L.u.uSunD.value).transformDirection(cam.matrixWorldInverse); u.uAO.value.set(fx.aoRadius, fx.ao, fx.contact > 0 ? fx.contactLen : 0);
      g.pass(this.occM, this.occ[0]); occ = this.blur(this.occ);
    }
    if (vol) {
      const u = this.volM.uniforms; u.tShadow.value = L.shadow?.texture || this.white; u.uHasSh.value = L.shadow ? 1 : 0; if (L.shadow) u.uShadowM.value = L.shadow.mat;
      u.uTime.value = g.time; u.uVolC.value.set(...fx.volCol); u.tNoise.value = fx.noise;
      g.pass(this.volM, this.vol[0]); vt = this.blur(this.vol);
    }
    const dof = this.dof && fx.aperture > 0 && (g.dof ?? 1) > 0;
    const u = this.compM.uniforms; u.tOcc.value = occ; u.tVol.value = vt;
    u.uK.value.set(fx.contact, fx.fogMax, fx.fogSun, fx.fogSkyDist ?? 3000); if (fx.fogGain) u.uAmbK.value.setScalar(fx.fogGain); else u.uAmbK.value.copy(L.u.uAmb.value);
    u.uDof.value.set(fx.focus, dof ? fx.aperture * (g.dof ?? 1) : 0, 0, fx.near);
    g.pass(this.compM, this.comp);
    if (!dof) return this.comp;
    this.preM.uniforms.t.value = this.comp.texture; this.preM.uniforms.px.value.set(1 / this.w, 1 / this.h); g.pass(this.preM, this.dof[0]);
    const R = fx.maxBlur; this.dofM.uniforms.t.value = this.dof[0].texture; this.dofM.uniforms.uR.value.set(R * this.h / this.w, R); g.pass(this.dofM, this.dof[1]);
    const m = this.mixM.uniforms; m.t.value = this.comp.texture; m.tb.value = this.dof[1].texture; m.uMaxPx.value = R * this.h; g.pass(this.mixM, this.out);
    return this.out;
  }
  dispose() {
    for (const t of [...(this.occ || []), ...(this.vol || []), ...(this.dof || []), this.comp, this.out, this.white, this.none, this.occM, this.volM, this.blurM, this.compM, this.preM, this.dofM, this.mixM]) t?.dispose();
  }
}
