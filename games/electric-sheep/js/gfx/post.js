// HDR post chain: depth of field, bloom, halation, filmic tone map and grade.
import * as THREE from './three.js';
import { COMMON, FSQ_VERT } from './glsl.js';
import { Atmos } from './atmos.js';

const U = v => ({ value: v });
const pass = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({
  vertexShader: FSQ_VERT, fragmentShader: `precision highp float; varying vec2 vUv; ${COMMON}\n${frag}`, uniforms, depthTest: false, depthWrite: false, ...extra,
});

export class Post {
  constructor(r, q, hdrOK) {
    this.r = r; this.q = q;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.fs = new THREE.Mesh(g); this.fs.frustumCulled = false; this.cam = new THREE.Camera();
    const o = { type: hdrOK ? THREE.HalfFloatType : THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.scene = new THREE.WebGLRenderTarget(4, 4, { ...o, depthBuffer: true, samples: q.msaa });
    this.scene.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.mips = Array.from({ length: q.bloom }, () => new THREE.WebGLRenderTarget(4, 4, o));
    this.dofRT = q.dof ? new THREE.WebGLRenderTarget(4, 4, o) : null;
    this.dof = { focus: 2, amount: 0, range: 1 };

    this.down = pass(`uniform sampler2D tSrc, tAtm; uniform vec2 uPx; uniform float uFirst, uHasAtm;
      vec3 S(vec2 d){ vec3 c=texture2D(tSrc,vUv+d*uPx).rgb; return (c.r>=0.&&c.g>=0.&&c.b>=0.)?min(c,vec3(40.)):vec3(0.); }
      void main(){ vec3 c=S(vec2(0))*.5+(S(vec2(-1,-1))+S(vec2(1,-1))+S(vec2(-1,1))+S(vec2(1,1)))*.125;
        if(uFirst>.5){ if(uHasAtm>.5){ vec4 a=texture2D(tAtm,vUv); c=c*a.a+a.rgb; } float b=max(c.r,max(c.g,c.b)); float k=clamp(b-.7,0.,.8); k=k*k/1.6; c*=max(k,b-1.1)/max(b,1e-4); }
        gl_FragColor=vec4(c,1.); }`, { tSrc: U(null), uPx: U(new THREE.Vector2()), uFirst: U(0), tAtm: U(null), uHasAtm: U(0) });
    this.up = pass(`uniform sampler2D tSrc; uniform vec2 uPx;
      vec3 S(vec2 d){ return texture2D(tSrc,vUv+d*uPx).rgb; }
      void main(){ vec3 c=S(vec2(0))*4.+(S(vec2(1,0))+S(vec2(-1,0))+S(vec2(0,1))+S(vec2(0,-1)))*2.+S(vec2(1,1))+S(vec2(-1,1))+S(vec2(1,-1))+S(vec2(-1,-1));
        gl_FragColor=vec4(c/16.,1.); }`, { tSrc: U(null), uPx: U(new THREE.Vector2()) }, { blending: THREE.AdditiveBlending, transparent: true });

    const COC = `uniform sampler2D tDepth, tSrc; uniform vec2 uNF; uniform vec3 uDof;
      float linZ(vec2 uv){ float z=texture2D(tDepth,uv).x*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
      float coc(float z){ float d=(z-uDof.x)/uDof.x; d=sign(d)*max(abs(d)-uDof.z,0.); return clamp(d*uDof.y,-1.,1.); }
      // the backdrop carries its own defocus in alpha and always counts as lying behind the cast
      float lens(vec2 uv, inout float z){ float a=texture2D(tSrc,uv).a; if(a<1.5) return coc(z); z=2e4; return clamp(a-2.,0.,1.); }`;
    this.common = { tDepth: U(this.scene.depthTexture), uNF: U(new THREE.Vector2(0.05, 500)), uDof: U(new THREE.Vector3(2, 0, 0.1)) };
    this.atmos = q.atmos && hdrOK ? new Atmos(this, q) : null;
    this.atm = { tAtm: U(this.atmos?.texture ?? null), uHasAtm: U(0) };
    Object.assign(this.down.uniforms, this.atm);
    const taps = q.dof || 8;
    this.dofM = pass(COC + `uniform vec2 uPx; uniform float uMax; uniform sampler2D tAtm; uniform float uHasAtm;
      void main(){ float z=linZ(vUv); float c0=lens(vUv,z); float r0=abs(c0)*uMax;
        vec3 acc=texture2D(tSrc,vUv).rgb; float ws=1.; float rad=max(r0,uMax*.35);
        float a0=hash12(gl_FragCoord.xy)*6.283; float cover=abs(c0);
        for(int i=0;i<${taps};i++){ float f=(float(i)+.5)/${taps}.; float rr=sqrt(f)*rad; float a=a0+float(i)*2.39996;
          vec2 uv=vUv+vec2(cos(a),sin(a))*rr*uPx; float zs=linZ(uv); float cs=lens(uv,zs); float rs=abs(cs)*uMax;
          if(zs>z) rs=min(rs,r0*2.); else if(zs>1e4) rs=max(rs,r0);
          float w=smoothstep(rr-1.,rr+1.,rs);
          vec3 s=min(texture2D(tSrc,uv).rgb,vec3(12.)); w*=1.+luma(s)*.3;
          acc+=s*w; ws+=w; if(zs<z) cover=max(cover,abs(cs)*step(rr,rs)); }
        acc/=ws; if(uHasAtm>.5){ vec4 a=texture2D(tAtm,vUv); acc=acc*a.a+a.rgb; }
        gl_FragColor=vec4(acc,cover); }`, { ...this.common, ...this.atm, tSrc: U(this.scene.texture), uPx: U(new THREE.Vector2()), uMax: U(10) });

    this.final = pass(COC + `uniform sampler2D tBloom, tDof; uniform vec2 uPx;
      uniform float uBloom, uExp, uTime, uGrain, uVig, uCA, uFade, uSat, uCon, uHasDof, uFxaa, uFlash, uWarp, uMono, uScan;
      uniform vec3 uLift, uGain, uFadeC, uFlashC; uniform sampler2D tAtm; uniform float uHasAtm;
      vec3 aces(vec3 x){ x*=.8; const mat3 i=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777);
        const mat3 o=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
        x=i*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return clamp(o*x,0.,1.); }
      vec3 S(vec2 uv){ return texture2D(tSrc,uv).rgb; }
      float L(vec3 c){ float l=luma(c); return l/(1.+l); }
      void main(){
        vec2 uv=vUv; vec2 cc=uv-.5;
        if(uWarp>0.) uv+=vec2(sin(uv.y*9.+uTime*2.),cos(uv.x*7.+uTime*1.7))*.006*uWarp;
        vec3 c=S(uv);
        if(uFxaa>.5){
          float m=L(c), n=L(S(uv+vec2(0,uPx.y))), s=L(S(uv-vec2(0,uPx.y))), e=L(S(uv+vec2(uPx.x,0))), w=L(S(uv-vec2(uPx.x,0)));
          float mx=max(m,max(max(n,s),max(e,w))), mn=min(m,min(min(n,s),min(e,w)));
          if(mx-mn>max(.03,mx*.12)){ vec2 dir=vec2(-((n)-(s)),(e-w)); vec2 g=vec2(abs(e-w),abs(n-s));
            vec2 st=g.x>g.y?vec2(uPx.x*.5,0):vec2(0,uPx.y*.5); c=(c*2.+S(uv+st)+S(uv-st))*.25; }
        }
        if(uCA>0.){ vec2 d=cc*dot(cc,cc)*uCA; c.r=mix(c.r,S(uv-d).r,.8); c.b=mix(c.b,S(uv+d).b,.8); }
        if(uHasAtm>.5){ vec4 a=texture2D(tAtm,uv); c=c*a.a+a.rgb; }
        if(uHasDof>.5){ vec4 b=texture2D(tDof,uv); float z=linZ(uv); float k=max(abs(lens(uv,z)),b.a*.8); c=mix(c,b.rgb,smoothstep(.03,.25,k)); }
        if(uBloom>0.){ vec3 b=texture2D(tBloom,uv).rgb; c+=b*uBloom*vec3(1.,.92,.85); }
        c*=uExp;
        c=c*uGain+uLift*(1.-clamp(c,0.,1.))*.1;
        c=aces(c);
        float l=luma(c); c=mix(vec3(l),c,uSat*(1.-uMono));
        c=pow(max(c,0.),vec3(1./2.2));
        c=mix(c,c*c*(3.-2.*c),uCon);
        float v=length(cc*vec2(1.,.85)); c*=mix(1.,(1.-smoothstep(.25,.95,v)),uVig);
        if(uScan>0.) c*=1.-uScan*.25*(.5+.5*sin(gl_FragCoord.y*1.6));
        float gr=hash12(gl_FragCoord.xy+fract(uTime*7.13)*431.)-.5;
        c+=gr*uGrain*(1.-l*.6);
        c=mix(c,uFlashC,uFlash);
        c=mix(c,uFadeC,uFade);
        gl_FragColor=vec4(c,1.); }`, {
      ...this.common, ...this.atm, tSrc: U(this.scene.texture), tBloom: U(null), tDof: U(this.dofRT?.texture ?? null), uPx: U(new THREE.Vector2()),
      uBloom: U(q.bloom ? 0.12 : 0), uExp: U(1), uTime: U(0), uGrain: U(0.035), uVig: U(0.6), uCA: U(q.detail ? 0.012 : 0), uFade: U(0), uSat: U(1), uCon: U(0.15),
      uHasDof: U(0), uFxaa: U(q.msaa ? 0 : 1), uFlash: U(0), uWarp: U(0), uMono: U(0), uScan: U(0),
      uLift: U(new THREE.Vector3()), uGain: U(new THREE.Vector3(1, 1, 1)), uFadeC: U(new THREE.Vector3()), uFlashC: U(new THREE.Vector3(1, 1, 1)),
    });
    this.u = this.final.uniforms;
  }
  setSize(w, h) {
    this.w = w; this.h = h; this.scene.setSize(w, h);
    this.mips.forEach((m, i) => m.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
    this.dofRT?.setSize(w >> 1, h >> 1); this.atmos?.setSize(w, h);
    this.u.uPx.value.set(1 / w, 1 / h);
    this.dofM.uniforms.uPx.value.set(1 / w, 1 / h); this.dofM.uniforms.uMax.value = h * 0.016;
  }
  draw(mat, rt) { this.fs.material = mat; this.r.setRenderTarget(rt); this.r.render(this.fs, this.cam); }
  render(cam, time) {
    this.common.uNF.value.set(cam.near, cam.far);
    const dof = this.dofRT && this.dof.amount > 0.01;
    const atm = this.atmos?.on; this.atm.uHasAtm.value = atm ? 1 : 0; if (atm) this.atmos.render(cam, time);
    this.common.uDof.value.set(this.dof.focus, this.dof.amount, this.dof.range);
    this.u.uHasDof.value = dof ? 1 : 0;
    if (dof) this.draw(this.dofM, this.dofRT);
    if (this.mips.length) {
      let src = this.scene;
      this.mips.forEach((m, i) => { const u = this.down.uniforms; u.tSrc.value = src.texture; u.uPx.value.set(1 / src.width, 1 / src.height); u.uFirst.value = i ? 0 : 1; this.draw(this.down, m); src = m; });
      for (let i = this.mips.length - 1; i > 0; i--) { const u = this.up.uniforms, s = this.mips[i]; u.tSrc.value = s.texture; u.uPx.value.set(1 / s.width, 1 / s.height); this.draw(this.up, this.mips[i - 1]); }
      this.u.tBloom.value = this.mips[0].texture;
    }
    this.u.uTime.value = time;
    this.draw(this.final, null);
  }
  dispose() { this.atmos?.dispose(); for (const t of [this.scene, this.dofRT, ...this.mips]) t?.dispose(); for (const m of [this.down, this.up, this.dofM, this.final]) m.dispose(); }
}
