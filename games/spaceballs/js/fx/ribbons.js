// Camera-facing strips for beams, lightning, trails and streams. All strips of a frame share one draw call.
import * as THREE from '../gfx/three.js';
import { COMMON } from '../gfx/glsl.js';
import { PREMUL } from './sprites.js';

// Styles: 0 energy (white core, coloured sheath), 1 soft glow, 2 flowing energy, 3 liquid, 4 smoke trail, 5 flat streak, 6 soft glow tapered at both ends
export const RB = { energy: 0, soft: 1, flow: 2, liquid: 3, smoke: 4, streak: 5, taper: 6 };

export class Ribbons {
  constructor(max, U) {
    this.max = max; this.n = 0; this.ni = 0;
    const g = this.g = new THREE.BufferGeometry();
    const mk = (name, s) => { const a = new THREE.BufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.attrs = [mk('position', 3), mk('aC', 4), mk('aT', 4)];
    [this.P, this.C, this.T] = this.attrs.map(a => a.array);
    this.I = new Uint32Array(max * 3); this.idx = new THREE.BufferAttribute(this.I, 1); this.idx.setUsage(THREE.DynamicDrawUsage); g.setIndex(this.idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...PREMUL, side: THREE.DoubleSide, uniforms: U,
      vertexShader: 'attribute vec4 aC; attribute vec4 aT; varying vec4 vC; varying vec4 vT; void main(){ vC=aC; vT=aT; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: COMMON + `uniform sampler2D tNoise; uniform float uTime, uCover, uGain; uniform vec3 uAmb, uKey; varying vec4 vC; varying vec4 vT;
        void main(){ float x=abs(vT.x); float k=vT.z; vec3 col=vC.rgb; float a=vC.a; float hot=max(col.r,max(col.g,col.b));
          if(k<.5){ float core=smoothstep(.32,0.,x), sh=pow(max(1.-x,0.),2.); gl_FragColor=vec4((col*sh*1.4+mix(col,vec3(hot),.65)*core*1.3)*a*uGain, sat(sh*a)*max(uCover,.3)); }
          else if(k<1.5){ float s=max(1.-x,0.); s*=s; gl_FragColor=vec4(col*s*a*uGain, s*a*uCover); }
          else if(k<2.5){ float n=texture2D(tNoise,vec2(vT.y*.5-uTime*2.2,vT.x*.25+vT.w)).r; float n2=texture2D(tNoise,vec2(vT.y*1.3-uTime*3.7,vT.w+.3)).g;
            float xx=abs(vT.x+(n-.5)*.5); float core=smoothstep(.3,0.,xx), sh=pow(max(1.-x,0.),1.6)*(.5+n2);
            gl_FragColor=vec4((col*sh*1.3+mix(col,vec3(hot),.5)*core*(.5+n))*a*uGain, sat(sh*a)*uCover); }
          else if(k<3.5){ float s=smoothstep(1.,.7,x); float n=texture2D(tNoise,vec2(vT.y*.8-uTime*1.5,vT.w)).r;
            vec3 c=col*(uAmb+uKey*.8)*(.6+.6*(1.-x))*(.85+.3*n)+(uAmb+uKey)*smoothstep(.25,0.,abs(vT.x+.35))*.6+col*vT.w;
            gl_FragColor=vec4(c*s*a,s*a); }
          else if(k<4.5){ float n=texture2D(tNoise,vec2(vT.y*.15,vT.x*.2+vT.w)).r; float s=sat((1.-x)*1.4+(n-.5)*1.2)*smoothstep(1.,.6,x)*a; gl_FragColor=vec4(col*(uAmb+uKey*.6)*s,s); }
          else if(k>5.5){ float s=max(1.-x,0.); s*=s*sin(sat(vT.y)*3.14159); gl_FragColor=vec4(col*s*a*uGain, s*a*uCover); }
          else { float s=smoothstep(1.,.4,x); gl_FragColor=vec4(col*s*a*uGain,s*a*uCover); }
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 22;
    this.cam = new THREE.Vector3(); this.px = 0.001;
  }
  // pts: flat array [x,y,z,...] with count points. w(u) or number; a(u) or number. len scales the flow coordinate.
  strip(pts, count, w, col, a, style = 0, { len = 1, seed = 0, minPx = 1.5, flat = false } = {}) {
    if (count < 2 || this.n + count * 2 > this.max) return;
    const cam = this.cam, base = this.n, W = typeof w === 'function' ? w : null, A = typeof a === 'function' ? a : null;
    let run = 0;
    for (let i = 0; i < count; i++) {
      const o = i * 3, x = pts[o], y = pts[o + 1], z = pts[o + 2], p = Math.max(0, i - 1) * 3, q = Math.min(count - 1, i + 1) * 3;
      const dx = pts[q] - pts[p], dy = pts[q + 1] - pts[p + 1], dz = pts[q + 2] - pts[p + 2];
      if (i) run += Math.hypot(x - pts[o - 3], y - pts[o - 2], z - pts[o - 1]);
      let ex = cam.x - x, ey = cam.y - y, ez = cam.z - z; const far = Math.hypot(ex, ey, ez) || 1;
      if (flat) { ex = 0; ey = 1; ez = 0; }
      let sx = dy * ez - dz * ey, sy = dz * ex - dx * ez, sz = dx * ey - dy * ex; const sl = Math.hypot(sx, sy, sz) || 1; sx /= sl; sy /= sl; sz /= sl;
      const u = i / (count - 1); let r = W ? W(u) : w, al = A ? A(u) : a;
      const min = this.px * far * minPx; if (r < min && r > 0) { al *= Math.max(0.25, r / min); r = min; }
      for (let s = -1; s <= 1; s += 2) {
        const v = this.n++;
        this.P[v * 3] = x + sx * r * s; this.P[v * 3 + 1] = y + sy * r * s; this.P[v * 3 + 2] = z + sz * r * s;
        this.C[v * 4] = col.r; this.C[v * 4 + 1] = col.g; this.C[v * 4 + 2] = col.b; this.C[v * 4 + 3] = al;
        this.T[v * 4] = s; this.T[v * 4 + 1] = run / len; this.T[v * 4 + 2] = style; this.T[v * 4 + 3] = seed;
      }
      if (i) { const j = base + i * 2, I = this.I; I[this.ni++] = j - 2; I[this.ni++] = j - 1; I[this.ni++] = j + 1; I[this.ni++] = j - 2; I[this.ni++] = j + 1; I[this.ni++] = j; }
    }
  }
  line(a, b, w, col, al, style = 0, o) { const t = this._l ||= new Float32Array(6); t[0] = a.x; t[1] = a.y; t[2] = a.z; t[3] = b.x; t[4] = b.y; t[5] = b.z; this.strip(t, 2, w, col, al, style, o); }
  flush() {
    this.mesh.visible = this.ni > 0;
    if (this.ni) {
      for (const a of this.attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
      this.idx.clearUpdateRanges(); this.idx.addUpdateRange(0, this.ni); this.idx.needsUpdate = true;
      this.g.setDrawRange(0, this.ni);
    }
    this.n = this.ni = 0;
  }
  dispose() { this.mesh.removeFromParent(); this.g.dispose(); this.mesh.material.dispose(); }
}

// A jagged path from a to b by midpoint displacement, written into `out`. Returns the point count.
export function jag(out, a, b, levels, amp, rnd) {
  const n = (1 << levels);
  out[0] = a.x; out[1] = a.y; out[2] = a.z; out[n * 3] = b.x; out[n * 3 + 1] = b.y; out[n * 3 + 2] = b.z;
  for (let step = n; step > 1; step >>= 1, amp *= 0.55) for (let i = step >> 1; i < n; i += step) {
    const l = (i - (step >> 1)) * 3, r = (i + (step >> 1)) * 3;
    for (let k = 0; k < 3; k++) out[i * 3 + k] = (out[l + k] + out[r + k]) / 2 + (rnd() * 2 - 1) * amp;
  }
  return n + 1;
}
