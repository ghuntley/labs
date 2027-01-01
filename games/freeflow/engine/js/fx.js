// Visual effects: GPU-instanced particles, ribbons, beams, auras and shock shells.
import { COMMON, SKYFN } from './shaders.js';
import { rng } from './noise.js';

// sprite kinds
export const K = { glow: 0, smoke: 1, spark: 2, ring: 3, fire: 4, flare: 5, streak: 6, dust: 7, scorch: 8, aura: 9 };

const P_VS = COMMON + `
layout(location=0) in vec4 iPos;  // xyz size
layout(location=1) in vec4 iCol;
layout(location=2) in vec4 iVel;  // xyz stretch-vector, w rotation
layout(location=3) in vec4 iK;    // kind, seed, age01, extra
out vec2 vQ; out vec4 vCol; flat out vec4 vK; out float vDepth; out vec3 vW;
void main(){
  vec2 q=vec2(gl_VertexID&1, (gl_VertexID>>1)&1)*2.-1.;
  vec3 right=vec3(uView[0][0],uView[1][0],uView[2][0]), up=vec3(uView[0][1],uView[1][1],uView[2][1]);
  int k=int(iK.x); vec3 p=iPos.xyz; float s=iPos.w;
  if(k==2||k==6){ // velocity-stretched
    vec3 ax=iVel.xyz; float l=length(ax); vec3 d=l>1e-4?ax/l:up; vec3 toC=normalize(uCam.xyz-p); vec3 sd=normalize(cross(d,toC)+1e-5);
    p+=sd*q.x*s + d*q.y*(s+l);
  } else if(k==9){ // flame envelope: camera-facing around the axis iVel
    vec3 ax=normalize(iVel.xyz); vec3 toC=normalize(uCam.xyz-p); vec3 sd=cross(ax,toC); float sl=length(sd); sd=sl>1e-3?sd/sl:right;
    vec3 upv=normalize(mix(up,ax,sat(sl*1.5)));
    p+=sd*q.x*s*1.1 + upv*(q.y*1.7+0.55)*s - toC*s*.25;
  } else if(k==8||(k==3&&iK.w>0.5)){ // oriented flat on a plane with normal iVel
    vec3 n=normalize(iVel.xyz); vec3 t=normalize(cross(n,abs(n.y)<.9?vec3(0,1,0):vec3(1,0,0))); vec3 b=cross(n,t);
    p+=(t*q.x+b*q.y)*s;
  } else {
    float c=cos(iVel.w), sn=sin(iVel.w); vec2 r=vec2(q.x*c-q.y*sn,q.x*sn+q.y*c);
    p+=(right*r.x+up*r.y)*s;
  }
  vQ=q; vCol=iCol; vK=iK; vW=p;
  // Sprites that would swallow the lens thin out so the fight stays readable.
  float cd=distance(iPos.xyz,uCam.xyz), fill=s/max(cd,.1);
  if(k==1||k==7) vCol.a*=(1.-smoothstep(.18,.7,fill)*.85)*smoothstep(.5,3.,cd);
  else if(k==0||k==4||k==5||k==3) vCol.a*=mix(1.,.35,smoothstep(.5,1.6,fill))*smoothstep(.3,2.,cd);
  gl_Position=uViewProj*vec4(p,1.); vDepth=gl_Position.w;
}`;
const P_FS = COMMON + SKYFN + `
in vec2 vQ; in vec4 vCol; flat in vec4 vK; in float vDepth; in vec3 vW;
uniform sampler2D tNoise, tDepth; uniform vec2 uNF; out vec4 o;
float lin(float z){ z=z*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
void main(){
  int k=int(vK.x); float r=length(vQ); float seed=vK.y, age=vK.z; vec4 c=vCol; float a=0.; vec3 col=c.rgb;
  if(r>1. && k!=2 && k!=6 && k!=9) discard;
  if(k==0){ a=exp(-r*r*5.)*(1.-r); col*=1.+2.*exp(-r*r*30.); }
  else if(k==1||k==7||k==4){
    vec2 uv=vQ*.22+seed*7.31;
    float n=texture(tNoise,uv+vec2(0.,age*.08)).r, n2=texture(tNoise,uv*2.3+age*.1).g;
    float d=sat((1.-r)*1.6 - (n*.65+n2*.35-.25)*1.5 - age*.5);
    a=smoothstep(0.,.6,d);
    if(k==4){ float heat=sat(d*1.6-age*.9+(n2-.5)); col=mix(c.rgb*.6, mix(c.rgb,vec3(1.,.9,.7)*max(c.r,1.),.7), heat)*(0.4+heat*1.6); a*=1.-age*.6; }
    else {
      // fake volumetric shading from the sun
      vec3 sn=normalize(vec3(vQ,(1.-r)+.3)); vec3 L=mat3(uView)*uSunDir.xyz;
      float l=sat(dot(sn,L)*.5+.6)*(.7+.6*n2);
      col=c.rgb*(uSkyZen.rgb*.55+uSkyHor.rgb*.25+uSunCol.rgb*.28*l);
      col=applyFog(col,vW);
    }
  }
  else if(k==2){ a=sat(1.-abs(vQ.x))*sat(1.-abs(vQ.y)*.9); a*=a; }
  else if(k==6){ a=sat(1.-abs(vQ.x))*sat(1.-vQ.y*vQ.y); a*=.6+.4*texture(tNoise,vec2(vQ.x*.2+seed,vQ.y*.3-age)).r; }
  else if(k==3){ float w=.03+.08*(1.-age); float e=(r-.85)/w; float an=atan(vQ.y,vQ.x)/6.2832; a=exp(-e*e*2.)*(.5+.7*texture(tNoise,vec2(an*2.+seed,age*.3)).r); a+=smoothstep(.3,.85,r)*step(r,.85)*.12*(1.-age); }
  else if(k==5){ float an=atan(vQ.y,vQ.x)/6.2832; float sp=texture(tNoise,vec2(an*2.+seed,seed)).g; sp=pow(sat(sp*1.6-.5),4.);
    a=(exp(-r*7.)*1.5 + sp*pow(sat(1.-r),1.5)*1.4 + exp(-abs(vQ.y)*40.)*sat(1.-abs(vQ.x))*.6)*(1.-r*.5); }
  else if(k==9){
    float t=uCam.w; float y=vQ.y*.5+.5; // 0 feet .. 1 tip
    float n=texture(tNoise,vec2(vQ.x*.35+seed, y*.45-t*1.3)).r;
    float n2=texture(tNoise,vec2(vQ.x*.8-seed, y*.9-t*2.4)).g;
    float n3=texture(tNoise,vec2(vQ.x*1.6+seed*.7, y*.25-t*1.9)).g;
    // teardrop profile
    float prof=y<.28 ? sqrt(sat(1.-pow((.28-y)/.28,2.))) : pow(sat(1.-(y-.28)/.72),.6);
    float x=abs(vQ.x+(n-.5)*.6*y)/max(prof*.75,.02);
    float body=sat(1.-x);
    float fl=body*1.6 - (n*.7+n2*.6+n3*.5)*(.3+y*1.3);
    float edge=smoothstep(0.,.35,fl);
    float hollow=mix(.12,1.,smoothstep(.2,.8,x+max(y-.5,0.)*2.));
    a=edge*hollow*(.3+1.2*n3*n3+.3*n2)*smoothstep(1.,.75,abs(vQ.x))*smoothstep(0.,.1,y);
    col=mix(c.rgb, vec3(max(max(c.r,c.g),c.b)), sat(fl-.3)*.3);
  }
  else if(k==8){ float n=texture(tNoise,vQ*.4+seed).r; a=smoothstep(1.,.3,r+(n-.5)*.6); }
  a*=c.a;
#ifdef SOFT
  float sd=lin(texture(tDepth,gl_FragCoord.xy*uScreen.zw).r);
  float soft=(k==3||k==8)?.4:max(vK.w,.05);
  a*=sat((sd-vDepth+(k==8||k==3?.3:0.))/soft);
#endif
  a*=sat((vDepth-uNF.x)/1.5);
  if(a<.003) discard;
#ifdef ADDITIVE
  o=vec4(min(col*a,vec3(60.)),1.);
#else
  o=vec4(col,sat(a));
#endif
}`;

const STRIDE = 16;
export class Particles {
  constructor(G, max, additive, soft) {
    this.G = G; this.max = max; this.n = 0; this.add = additive;
    this.buf = new Float32Array(max * STRIDE);
    // sim state
    this.s = new Float32Array(max * 24); this.flags = new Uint8Array(max); this.extra = new Float32Array(max); this.imm = 0; this.rand = rng(additive ? 5 : 9);
    const gl = G.gl, b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, this.buf.byteLength, gl.DYNAMIC_DRAW);
    this.mesh = G.mesh([0, 1, 2, 3].map(i => ({ loc: i, buf: b, data: this.buf, size: 4, stride: 64, offset: i * 16, divisor: 1 })), null, { mode: gl.TRIANGLE_STRIP, count: 4 });
    this.vbo = b;
    const defs = {}; if (additive) defs.ADDITIVE = 1; if (soft) defs.SOFT = 1;
    this.prog = G.program('particles' + additive, P_VS, P_FS, defs);
  }
  clear() { this.n = 0; }
  /** o: {p,v,size,size1,life,col,col1,a,a1,kind,drag,grav,stretch,rot,spin,delay,soft,axis} */
  emit(o) {
    if (this.n >= this.max) return;
    const s = this.s, i = this.n++ * 24, v = o.v || Z, c = o.col || W, c1 = o.col1 || c;
    s[i] = o.p[0]; s[i + 1] = o.p[1]; s[i + 2] = o.p[2]; s[i + 3] = v[0]; s[i + 4] = v[1]; s[i + 5] = v[2];
    s[i + 6] = -(o.delay || 0); s[i + 7] = o.life || 1; s[i + 8] = o.size ?? 1; s[i + 9] = o.size1 ?? o.size ?? 1;
    s[i + 10] = c[0]; s[i + 11] = c[1]; s[i + 12] = c[2]; s[i + 13] = c1[0]; s[i + 14] = c1[1]; s[i + 15] = c1[2];
    s[i + 16] = o.a ?? 1; s[i + 17] = o.a1 ?? 0; s[i + 18] = o.kind || 0; s[i + 19] = o.drag || 0; s[i + 20] = o.grav || 0;
    s[i + 21] = o.stretch || 0; s[i + 22] = o.rot ?? this.rand() * 6.283; s[i + 23] = o.seed ?? this.rand();
    this.flags[i / 24] = (o.flat ? 1 : 0) | (o.hold ? 2 : 0) | (o.fadeIn ? 4 : 0);
    this.extra[i / 24] = o.soft ?? (o.kind === K.smoke || o.kind === K.dust || o.kind === K.fire ? Math.max(0.5, (o.size1 ?? o.size ?? 1) * 0.5) : 0.3);
  }
  update(dt) {
    const s = this.s;
    for (let n = 0; n < this.n; n++) {
      const i = n * 24; s[i + 6] += dt;
      if (s[i + 6] >= s[i + 7]) { const l = --this.n; if (l !== n) { s.copyWithin(i, l * 24, l * 24 + 24); this.flags[n] = this.flags[l]; this.extra[n] = this.extra[l]; n--; } continue; }
      if (s[i + 6] < 0 || this.flags[n] & 1) continue;
      const dr = Math.exp(-s[i + 19] * dt);
      s[i + 3] *= dr; s[i + 4] = s[i + 4] * dr - s[i + 20] * dt; s[i + 5] *= dr;
      s[i] += s[i + 3] * dt; s[i + 1] += s[i + 4] * dt; s[i + 2] += s[i + 5] * dt;
      s[i + 22] += dt * (s[i + 23] - 0.5) * 1.5;
    }
  }
  /** Immediate sprite for this frame only. */
  sprite(x, y, z, size, r, g, b, a, kind = 0, vx = 0, vy = 0, vz = 0, age = 0, seed = 0, extra = 0.3, rot = 0) {
    if (this.imm >= this.max) return; const o = this.imm++ * STRIDE, B = this.buf;
    B[o] = x; B[o + 1] = y; B[o + 2] = z; B[o + 3] = size; B[o + 4] = r; B[o + 5] = g; B[o + 6] = b; B[o + 7] = a;
    B[o + 8] = vx; B[o + 9] = vy; B[o + 10] = vz; B[o + 11] = rot; B[o + 12] = kind; B[o + 13] = seed; B[o + 14] = age; B[o + 15] = extra;
  }
  draw(noise, depth, nf) {
    const s = this.s; let m = this.imm;
    for (let n = 0; n < this.n && m < this.max; n++) {
      const i = n * 24; if (s[i + 6] < 0) continue;
      const t = s[i + 6] / s[i + 7], e = 1 - (1 - t) * (1 - t), f = this.flags[n];
      let a = f & 2 ? s[i + 16] * (t > 0.7 ? (1 - t) / 0.3 : 1) : s[i + 16] + (s[i + 17] - s[i + 16]) * t;
      if (f & 4) a *= Math.min(1, t * 6);
      const st = f & 1 ? 1 : s[i + 21];
      this.sprite(s[i], s[i + 1], s[i + 2], s[i + 8] + (s[i + 9] - s[i + 8]) * e, s[i + 10] + (s[i + 13] - s[i + 10]) * t, s[i + 11] + (s[i + 14] - s[i + 11]) * t, s[i + 12] + (s[i + 15] - s[i + 12]) * t, a,
        s[i + 18], s[i + 3] * st, s[i + 4] * st, s[i + 5] * st, t, s[i + 23], s[i + 18] === 3 ? (f & 1) : this.extra[n], s[i + 22]);
      m = this.imm;
    }
    this.imm = 0;
    if (!m) return;
    const gl = this.G.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.buf, 0, m * STRIDE);
    this.prog.use().set('tNoise', noise).set('uNF', nf); if (depth) this.prog.set('tDepth', depth);
    this.mesh.draw(4, 0, m);
  }
}
const Z = [0, 0, 0], W = [1, 1, 1];

// ---------- dynamic ribbons: trails, lightning, beams ----------
const R_VS = COMMON + `layout(location=0) in vec3 aPos; layout(location=1) in vec4 aCol; layout(location=2) in vec4 aUv; // u,v,kind,param
out vec4 vCol; out vec4 vUv; out vec3 vW; void main(){ vCol=aCol; vUv=aUv; vW=aPos; gl_Position=uViewProj*vec4(aPos,1.);} `;
const R_FS = COMMON + `in vec4 vCol; in vec4 vUv; in vec3 vW; uniform sampler2D tNoise; out vec4 o;
void main(){
  float x=abs(vUv.x); int k=int(vUv.z+.5); vec3 c=vCol.rgb; float a=vCol.a; float t=uCam.w;
  if(k==0){ // soft trail
    float n=texture(tNoise,vec2(vUv.x*.15+vUv.w,vUv.y*.05)).r; a*=pow(sat(1.-x),1.5)*(.55+.9*n);
  } else if(k==1){ // energy beam: white core, turbulent sheath
    float n=texture(tNoise,vec2(vUv.x*.35+vUv.w, vUv.y*.045-t*2.2)).r;
    float n2=texture(tNoise,vec2(vUv.x*.8-vUv.w, vUv.y*.11-t*3.7)).g;
    float edge=x+(n-.5)*.55+(n2-.5)*.25;
    float body=smoothstep(1.,.5,edge)*smoothstep(1.,.85,x), core=smoothstep(.45,.15,edge);
    float bands=.8+.4*sin(vUv.y*.9-t*40.+n*6.);
    c=mix(c*bands, mix(c,vec3(1.)*max(max(c.r,c.g),c.b),.8)*1.2, core);
    a*=body;
  } else if(k==2){ // bolt
    a*=pow(sat(1.-x),2.); c=mix(c,vec3(max(max(c.r,c.g),c.b)),sat(1.-x*2.5));
  } else if(k==3){ // outer glow of a beam
    a*=pow(sat(1.-x),2.5);
  } else if(k==4){ // slash arc
    float n=texture(tNoise,vec2(vUv.y*.5,vUv.x*.2+vUv.w)).g; a*=smoothstep(1.,.2,x)*smoothstep(-1.,.6,vUv.x)*(.5+n);
  }
  o=vec4(min(c*a,vec3(60.)),1.);
}`;

export class Ribbons {
  constructor(G, max = 24000) {
    this.G = G; this.max = max; this.buf = new Float32Array(max * 11); this.n = 0;
    const gl = G.gl; this.vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo); gl.bufferData(gl.ARRAY_BUFFER, this.buf.byteLength, gl.DYNAMIC_DRAW);
    const at = (loc, size, off) => ({ loc, buf: this.vbo, data: this.buf, size, stride: 44, offset: off * 4 });
    this.mesh = G.mesh([at(0, 3, 0), at(1, 4, 3), at(2, 4, 7)], null, { count: max });
    this.prog = G.program('ribbon', R_VS, R_FS); this.cam = [0, 0, 0];
  }
  v(x, y, z, c, a, u, w, k, p) { const o = this.n++ * 11, B = this.buf; B[o] = x; B[o + 1] = y; B[o + 2] = z; B[o + 3] = c[0]; B[o + 4] = c[1]; B[o + 5] = c[2]; B[o + 6] = a; B[o + 7] = u; B[o + 8] = w; B[o + 9] = k; B[o + 10] = p; }
  /** pts: array of [x,y,z]; width(i,t), alpha(i,t) */
  strip(pts, width, col, alpha, kind = 0, param = 0, vscale = 1) {
    const n = pts.length; if (n < 2 || this.n + n * 6 > this.max) return;
    let prev = null, acc = 0; const C = this.cam;
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], t = i / (n - 1);
      if (i) acc += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]);
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], cx = C[0] - p[0], cy = C[1] - p[1], cz = C[2] - p[2];
      let sx = dy * cz - dz * cy, sy = dz * cx - dx * cz, sz = dx * cy - dy * cx; const l = Math.hypot(sx, sy, sz) || 1;
      const w = (typeof width === 'function' ? width(i, t) : width) / l; sx *= w; sy *= w; sz *= w;
      const al = typeof alpha === 'function' ? alpha(i, t) : alpha, cc = typeof col === 'function' ? col(i, t) : col;
      const cur = [p[0] - sx, p[1] - sy, p[2] - sz, p[0] + sx, p[1] + sy, p[2] + sz, al, acc * vscale, cc];
      if (prev) {
        const q = prev;
        this.v(q[0], q[1], q[2], q[8], q[6], -1, q[7], kind, param); this.v(q[3], q[4], q[5], q[8], q[6], 1, q[7], kind, param); this.v(cur[3], cur[4], cur[5], cc, al, 1, cur[7], kind, param);
        this.v(q[0], q[1], q[2], q[8], q[6], -1, q[7], kind, param); this.v(cur[3], cur[4], cur[5], cc, al, 1, cur[7], kind, param); this.v(cur[0], cur[1], cur[2], cc, al, -1, cur[7], kind, param);
      }
      prev = cur;
    }
  }
  bolt(a, b, jag, width, col, alpha, r = Math.random, segs = 8) {
    const pts = [], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    for (let i = 0; i <= segs; i++) { const t = i / segs, j = Math.sin(t * Math.PI) * jag * L; pts.push([a[0] + (b[0] - a[0]) * t + (r() - 0.5) * j, a[1] + (b[1] - a[1]) * t + (r() - 0.5) * j, a[2] + (b[2] - a[2]) * t + (r() - 0.5) * j]); }
    this.strip(pts, width, col, alpha, 2);
  }
  draw(noise) {
    if (!this.n) return; const gl = this.G.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.buf, 0, this.n * 11);
    this.prog.use().set('tNoise', noise); this.mesh.draw(this.n); this.n = 0;
  }
}

// ---------- shells: flame auras, energy spheres, shock domes ----------
const S_VS = COMMON + `layout(location=0) in vec3 aPos; uniform mat4 uModel; uniform vec4 uShape; // kind, time, power, seed
out vec3 vL; out vec3 vW; out vec3 vN;
void main(){ vec3 p=aPos; vL=aPos; vN=normalize(mat3(uModel)*aPos);
  if(uShape.x<.5){ // teardrop flame envelope
    float y=aPos.y; float k=y>0.? 1.-y*.55 : 1.; p=vec3(aPos.x*k, y>0.? y*1.9 : y*.9, aPos.z*k);
    p.xz*=1.+.08*sin(uShape.y*30.+y*8.);
  }
  vec4 w=uModel*vec4(p,1.); vW=w.xyz; gl_Position=uViewProj*w; }`;
const S_FS = COMMON + `in vec3 vL; in vec3 vW; in vec3 vN; uniform vec4 uShape; uniform vec3 uCol, uCore; uniform sampler2D tNoise; out vec4 o;
void main(){
  vec3 V=normalize(uCam.xyz-vW); vec3 N=normalize(vN); float f=abs(dot(N,V)); float t=uShape.y, pw=uShape.z; vec3 c; float a;
  vec3 L=normalize(vL); float an=atan(L.z,L.x)/6.2832;
  if(uShape.x<.5){
    float n=texture(tNoise,vec2(an*3.+uShape.w, L.y*.35-t*1.6)).r, n2=texture(tNoise,vec2(an*6.-uShape.w, L.y*.7-t*2.6)).g;
    float tongue=n*.65+n2*.45;
    float rim=1.-f;
    float body=smoothstep(.35,.75,tongue+rim*.55-max(L.y,0.)*.55);
    a=body*smoothstep(0.,.35,f)*(.25+rim*1.3)*smoothstep(-1.,-.5,L.y);
    c=mix(uCol,uCore,sat(body*rim*1.2-.3)*.6)*pw;
  } else if(uShape.x<1.5){ // plasma sphere
    float n=texture(tNoise,vec2(an*2.+t*.3,L.y*.5+t*.2)).r+texture(tNoise,vec2(an*4.-t*.5,L.y+t*.4)).g*.5;
    float fr=pow(1.-f,2.);
    c=mix(uCore*(1.2+n),uCol,sat(fr*1.3+ (n-.7)))*pw; a=smoothstep(0.,.25,f)*(.7+.5*n);
  } else { // shock dome
    float n=texture(tNoise,vec2(an*4.,L.y*.8-t)).r;
    float fr=pow(1.-f,4.); a=(fr*.9+.02)*(.4+n)*pw; c=uCol;
  }
  o=vec4(min(c*a,vec3(60.)),1.); }`;

export class Shells {
  constructor(G) {
    this.G = G; const P = [], I = [], nu = 24, nv = 16;
    for (let y = 0; y <= nv; y++) for (let x = 0; x <= nu; x++) { const th = y / nv * Math.PI, ph = x / nu * Math.PI * 2; P.push(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)); }
    for (let y = 0; y < nv; y++) for (let x = 0; x < nu; x++) { const a = y * (nu + 1) + x, b = a + nu + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
    this.mesh = G.mesh([{ loc: 0, data: new Float32Array(P), size: 3 }], new Uint16Array(I));
    this.prog = G.program('shell', S_VS, S_FS); this.list = [];
  }
  add(kind, model, col, core, power, time, seed = 0) { this.list.push({ kind, model, col, core, power, time, seed }); }
  draw(noise) {
    if (!this.list.length) return; const gl = this.G.gl;
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    this.prog.use().set('tNoise', noise);
    for (const s of this.list) { this.prog.all({ uModel: s.model, uShape: [s.kind, s.time, s.power, s.seed], uCol: s.col, uCore: s.core }); this.mesh.draw(); }
    gl.disable(gl.CULL_FACE); this.list.length = 0;
  }
}
