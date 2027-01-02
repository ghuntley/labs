// Many glowing streaks and points in two draws: beams, tracers, engine glows and markers.
import * as THREE from './three.js';
import { U } from './materials.js';

const C = new THREE.Color();

export class Streaks {
  constructor(parent, max = 600) {
    this.max = max; this.n = 0; this.live = [];
    const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const mk = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.A = mk('ia', 4); this.B = mk('ib', 4); this.C = mk('ic', 4);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: U.uTime },
      vertexShader: `attribute vec4 ia, ib, ic; varying vec2 vUv; varying vec4 vC; varying float vL; varying float vT;
        void main(){ vT=ic.w<0.?1.:0.; vec3 a=(viewMatrix*vec4(ia.xyz,1.)).xyz, b=(viewMatrix*vec4(ib.xyz,1.)).xyz;
          vec3 p=mix(a,b,position.y), d=b-a; float l=length(d); vec3 s=cross(d/max(l,1e-4), normalize(p)); s=normalize(s+vec3(1e-5,0.,0.));
          float w=max(ia.w, -p.z*.0012); // never thinner than a pixel
          vC=vec4(ic.rgb*min(1.,ia.w/w*1.5+.3), ib.w); vUv=position.xy; vL=l*max(ic.w,0.); w*=mix(1.,.4+.6*position.y,vT);
          gl_Position=projectionMatrix*vec4(p+s*position.x*w,1.); }`,
      fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec4 vC; varying float vL; varying float vT;
        void main(){ float x=abs(vUv.x); float core=exp(-x*x*22.), halo=(1.-x)*(1.-x)*.3+exp(-x*5.)*.1*(1.-x);
          float ends=smoothstep(0.,.04,vUv.y)*(1.-smoothstep(.96,1.,vUv.y));
          ends=mix(ends,vUv.y*vUv.y*1.6*(1.-smoothstep(.93,1.,vUv.y)),vT); // a bolt burns brightest at its head
          float ph=vUv.y*vL-uTime*30.; float run=vL>0.?.65+.25*sin(ph)+.15*sin(ph*2.7+uTime*11.):1.;
          gl_FragColor=vec4((vC.rgb*(halo+core)+vec3(core*.6*dot(vC.rgb,vec3(.33))))*vC.a*ends*run,1.); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 21; parent.add(this.mesh);
  }
  // One streak for this frame only.
  add(ax, ay, az, bx, by, bz, w, color, i = 3, a = 1, run = 0) {
    if (this.n >= this.max) return;
    const o = this.n++ * 4, A = this.A.array, B = this.B.array, K = this.C.array; C.set(color);
    A[o] = ax; A[o + 1] = ay; A[o + 2] = az; A[o + 3] = w; B[o] = bx; B[o + 1] = by; B[o + 2] = bz; B[o + 3] = a;
    K[o] = C.r * i; K[o + 1] = C.g * i; K[o + 2] = C.b * i; K[o + 3] = run;
  }
  // A streak that fades by itself, or a bolt travelling from a to b.
  flash(a, b, w, color, i = 3, life = 0.2, bolt = 0) { if (this.live.length < this.max / 2) this.live.push({ ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, w, color, i, life, t: 0, bolt }); }
  update(dt) {
    let k = 0;
    for (const s of this.live) {
      s.t += dt; const u = s.t / s.life; if (u >= 1) continue;
      this.live[k++] = s;
      if (s.bolt) { const u0 = Math.max(0, u - s.bolt), L = (p, q, t) => p + (q - p) * t; this.add(L(s.ax, s.bx, u0), L(s.ay, s.by, u0), L(s.az, s.bz, u0), L(s.ax, s.bx, u), L(s.ay, s.by, u), L(s.az, s.bz, u), s.w, s.color, s.i, 1, -1); }
      else this.add(s.ax, s.ay, s.az, s.bx, s.by, s.bz, s.w * (1 - u * 0.5), s.color, s.i, 1 - u);
    }
    this.live.length = k;
    this.g.instanceCount = this.n;
    for (const a of [this.A, this.B, this.C]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; }
    this.n = 0;
  }
  dispose() { this.mesh.removeFromParent(); this.g.dispose(); this.mesh.material.dispose(); }
}

// Soft round sprites redrawn every frame.
export class Glows {
  constructor(parent, max = 600) {
    this.max = max; this.n = 0;
    const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const mk = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.P = mk('ip', 4); this.C = mk('ic', 4);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 ip, ic; varying vec2 vUv; varying vec4 vC;
        void main(){ vUv=position.xy; vC=ic; vec4 mv=viewMatrix*vec4(ip.xyz,1.); mv.xy+=position.xy*max(ip.w,-mv.z*.004); gl_Position=projectionMatrix*mv; }`,
      // kind 0 glow, 1 ring, 2 diamond, 3 bracket
      fragmentShader: `varying vec2 vUv; varying vec4 vC; void main(){ float r=length(vUv); float a;
        if(vC.a<.5){ if(r>1.) discard; float q=(1.-r)*(1.-r); a=q*q*1.1+exp(-r*r*40.)*.6+exp(-r*4.)*.08*(1.-r); }
        else if(vC.a<1.5) a=(exp(-abs(r-.8)*28.)*1.1+exp(-abs(r-.8)*9.)*.3)*smoothstep(1.,.9,r);
        else if(vC.a<2.5){ float d=abs(vUv.x)+abs(vUv.y); a=exp(-abs(d-.8)*24.)*1.1+exp(-abs(d-.8)*9.)*.3; }
        else { vec2 b=abs(vUv); float d=max(b.x,b.y); a=exp(-abs(d-.85)*40.)*step(.55,min(b.x,b.y)); }
        gl_FragColor=vec4(vC.rgb*a,1.); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 22; parent.add(this.mesh);
  }
  add(x, y, z, s, color, i = 2, kind = 0) {
    if (this.n >= this.max) return;
    const o = this.n++ * 4, P = this.P.array, K = this.C.array; C.set(color);
    P[o] = x; P[o + 1] = y; P[o + 2] = z; P[o + 3] = s; K[o] = C.r * i; K[o + 1] = C.g * i; K[o + 2] = C.b * i; K[o + 3] = kind;
  }
  update() {
    this.g.instanceCount = this.n;
    for (const a of [this.P, this.C]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; }
    this.n = 0;
  }
  dispose() { this.mesh.removeFromParent(); this.g.dispose(); this.mesh.material.dispose(); }
}
