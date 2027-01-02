// One batch of camera-facing strips for beams and electrical arcs.
import * as THREE from '../three.js';
import { shader, quadInstances, V3, rnd } from './shared.js';
import { VFX } from './tuning.js';

const V = `
attribute vec4 iA, iB, iC, iM; // a+width, b+width, colour+alpha, kind+seed+u0+u1
uniform float uPx;
varying vec2 vQ; varying vec4 vC; varying vec4 vM; varying float vCore;
void main(){
  vec4 a=viewMatrix*vec4(iA.xyz,1.), b=viewMatrix*vec4(iB.xyz,1.);
  // clip to the near plane
  float nz=-.12;
  if(a.z>nz&&b.z>nz){ gl_Position=vec4(2.,2.,2.,1.); vQ=vec2(0.); vC=vec4(0.); vM=vec4(0.); vCore=1.; return; }
  if(a.z>nz) a=mix(a,b,(nz-a.z)/(b.z-a.z)); else if(b.z>nz) b=mix(b,a,(nz-b.z)/(a.z-b.z));
  float t=position.x*.5+.5; vec4 p=mix(a,b,t); float w=mix(iA.w,iB.w,t);
  vec3 d=b.xyz-a.xyz; vec3 s=cross(d,p.xyz); float sl=length(s); s=sl>1e-7?s/sl:vec3(1.,0.,0.);
  float mn=uPx*max(-p.z,.05)*${VFX.beamMinPx.toFixed(2)}*3.;
  float W=max(w,mn); vCore=w/W;
  float ext=iM.x<.5?0.:w*.6;
  vec3 dn=nrmz(d);
  p.xyz+=s*position.y*W+dn*position.x*ext;
  vQ=vec2(t,position.y); vC=iC; vM=vec4(iM.xy,mix(iM.z,iM.w,t),length(iB.xyz-iA.xyz));
  gl_Position=projectionMatrix*p;
}`;
const F = `
varying vec2 vQ; varying vec4 vC; varying vec4 vM; varying float vCore;
void main(){
  float y=abs(vQ.y); vec3 c=vC.rgb; float pk=max(c.r,max(c.g,c.b)); vec3 o;
  float edge=1.-smoothstep(.7,1.,y);
  if(vM.x<.5){ // beam: white core, coloured sheath, dust drifting through
    float m=vQ.z;
    float n=texture2D(tN,vec2(m*.35-uT*.6,vM.y)).r, n2=texture2D(tN,vec2(m*1.7+uT*.2,vM.y+.3)).g;
    float pulse=.85+.15*sin(m*9.-uRaw*60.);
    float cw=max(.07,1.-vCore+.07);
    float core=exp(-y*y/(cw*cw)), sheath=exp(-y*y*14.), halo=exp(-y*4.)*.22;
    o=(mix(c,vec3(pk),.75)*core*1.6+c*sheath*.55*pulse+c*halo*(.4+n*1.2+n2*.8))*edge*mix(.35,1.,vCore);
  } else { // arc
    float cw=max(.1,1.-vCore+.1);
    float core=exp(-y*y/(cw*cw)), glow=exp(-y*5.)*.35;
    o=(mix(c,vec3(pk),.8)*core*1.5+c*glow)*edge*mix(.3,1.,vCore);
  }
  gl_FragColor=outp(o*vC.a*uGain,0.);
}`;

// Midpoint displacement between two points.
export function jag(a, b, levels, amp, out = []) {
  let pts = [a.clone(), b.clone()];
  for (let l = 0; l < levels; l++) {
    const nx = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) { const m = pts[i].clone().lerp(pts[i + 1], 0.5); m.x += rnd(amp); m.y += rnd(amp); m.z += rnd(amp); nx.push(m, pts[i + 1]); }
    pts = nx; amp *= 0.55;
  }
  return pts;
}

export class Ribbons {
  constructor(max) {
    this.max = max; this.n = 0; this.list = [];
    this.I = quadInstances(max, { iA: 4, iB: 4, iC: 4, iM: 4 });
    this.mesh = new THREE.Mesh(this.I.g, shader({ vert: V, frag: F }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 21; this.mesh.visible = false;
  }
  seg(a, b, w0, w1, c, al, kind, seed, u0 = 0, u1 = 1) {
    if (this.n >= this.max) return;
    const { iA, iB, iC, iM } = this.I.A, o = this.n++ * 4;
    iA.array[o] = a.x; iA.array[o + 1] = a.y; iA.array[o + 2] = a.z; iA.array[o + 3] = w0;
    iB.array[o] = b.x; iB.array[o + 1] = b.y; iB.array[o + 2] = b.z; iB.array[o + 3] = w1;
    iC.array[o] = c.r; iC.array[o + 1] = c.g; iC.array[o + 2] = c.b; iC.array[o + 3] = al;
    iM.array[o] = kind; iM.array[o + 1] = seed; iM.array[o + 2] = u0; iM.array[o + 3] = u1;
  }
  beam(a, b, c, w, life) { this.list.push({ k: 0, a: a.clone(), b: b.clone(), c, w, life, t: 0, seed: Math.random() }); }
  arc(a, b, c, w, life, j, levels = VFX.arcLevels, branches = VFX.arcBranches) {
    const e = { k: 1, a: a.clone(), b: b.clone(), c, w, life, t: 0, j, levels, branches, next: 0, paths: [], base: null, flick: 1 };
    this.strike(e, true); this.list.push(e); return e;
  }
  strike(e, fresh) {
    const len = e.a.distanceTo(e.b), amp = len * e.j * 0.9;
    if (fresh || !e.base) e.base = jag(e.a, e.b, Math.min(3, e.levels), amp);
    // later strikes keep the trunk and redraw the fine detail
    const trunk = [];
    for (let i = 0; i < e.base.length - 1; i++) { const s = jag(e.base[i], e.base[i + 1], Math.max(1, e.levels - 3), amp * 0.12); trunk.push(...(i ? s.slice(1) : s)); }
    e.paths = [{ pts: trunk, w: 1, al: 1 }];
    const dir = e.b.clone().sub(e.a);
    for (let i = 0; i < e.branches; i++) {
      const s = trunk[Math.floor((0.1 + Math.random() * 0.7) * trunk.length)], l = len * (0.15 + Math.random() * 0.25);
      const d = dir.clone().normalize().add(V3(rnd(0.9), rnd(0.9), rnd(0.9))).normalize();
      e.paths.push({ pts: jag(s, s.clone().addScaledVector(d, l), 3, l * 0.25), w: 0.55, al: 0.6, taper: true });
    }
    e.next = e.t + VFX.arcRestrikeS * (0.7 + Math.random() * 0.8);
  }
  path(pts, w, c, al, taper) {
    const n = pts.length - 1;
    for (let i = 0; i < n; i++) { const u0 = i / n, u1 = (i + 1) / n, k0 = taper ? 1 - u0 * 0.85 : 1, k1 = taper ? 1 - u1 * 0.85 : 1; this.seg(pts[i], pts[i + 1], w * k0, w * k1, c, al * (taper ? 1 - u0 * 0.7 : 1), 1, 0, u0, u1); }
  }
  // `now` collects strips drawn for this frame only.
  update(dt, calm = 1) {
    this.list = this.list.filter(e => {
      e.t += dt; const u = e.t / e.life; if (u >= 1) return false;
      if (e.k === 0) { const f = 1 - u * u; this.seg(e.a, e.b, e.w * (1 - u * 0.5), e.w * (1 - u * 0.5), e.c, f, 0, e.seed, 0, e.a.distanceTo(e.b)); }
      else {
        if (e.t > e.next) { this.strike(e, false); e.flick = 1 - (0.45 * calm) * Math.random(); }
        const f = (1 - u * u) * e.flick;
        for (const p of e.paths) this.path(p.pts, e.w * p.w, e.c, f * p.al, p.taper);
      }
      return true;
    });
    this.I.flush(this.n); this.mesh.visible = this.n > 0; this.n = 0;
  }
  clear() { this.list = []; this.n = 0; this.I.flush(0); this.mesh.visible = false; }
  dispose() { this.I.g.dispose(); this.mesh.material.dispose(); }
}
