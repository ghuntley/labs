// The temporal part of the frame: jittered projection, per-object motion vectors, temporal antialiasing and motion blur.
import * as THREE from '../three.js';
import { COMMON, FSQ_VERT } from '../glsl.js';
import { hub } from '../core/hub.js';
import { FRAME as T } from './tuning.js';

export const HEAD = `precision highp float; varying vec2 vUv; ${COMMON}\n`;
export const pass = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: FSQ_VERT, fragmentShader: HEAD + frag, uniforms, depthTest: false, depthWrite: false, ...extra });
export const U = v => ({ value: v });
export const SAFE = 'vec3 safe(vec3 c){ return (c.r>=0. && c.g>=0. && c.b>=0.) ? min(c, vec3(400.)) : vec3(0.); }\n';

const LAYER = 7;
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

// Motion of things that move on their own: skinned bodies and loose rigid meshes.
class Velocity {
  constructor(P) {
    this.P = P; this.track = new Map(); this.frame = 0; this.list = [];
    this.rt = new THREE.WebGLRenderTarget(4, 4, { ...P.hdr, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
    const blank = new THREE.DataTexture(new Float32Array(16), 4, 1, THREE.RGBAFormat, THREE.FloatType); blank.needsUpdate = true; this.blank = blank;
    this.u = { uPrevM: U(new THREE.Matrix4()), uCurVP: U(new THREE.Matrix4()), uPrevVP: U(new THREE.Matrix4()), tPrevB: U(blank), tDepth: P.common.tDepth, uNF: P.common.uNF, uRes: U(new THREE.Vector2()) };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.DoubleSide,
      vertexShader: `#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
uniform mat4 uPrevM, uCurVP, uPrevVP; uniform highp sampler2D tPrevB; varying vec4 vC, vP;
#ifdef USE_SKINNING
mat4 prevBone(float i){ int s=textureSize(tPrevB,0).x; int j=int(i)*4; int x=j%s, y=j/s;
  return mat4(texelFetch(tPrevB,ivec2(x,y),0),texelFetch(tPrevB,ivec2(x+1,y),0),texelFetch(tPrevB,ivec2(x+2,y),0),texelFetch(tPrevB,ivec2(x+3,y),0)); }
#endif
void main(){
#include <skinbase_vertex>
#include <begin_vertex>
#include <morphtarget_vertex>
vec3 was = transformed;
#include <skinning_vertex>
#ifdef USE_SKINNING
vec4 sv = bindMatrix*vec4(was,1.);
was = (bindMatrixInverse*((prevBone(skinIndex.x)*sv)*skinWeight.x+(prevBone(skinIndex.y)*sv)*skinWeight.y+(prevBone(skinIndex.z)*sv)*skinWeight.z+(prevBone(skinIndex.w)*sv)*skinWeight.w)).xyz;
#endif
vC = uCurVP*modelMatrix*vec4(transformed,1.); vP = uPrevVP*uPrevM*vec4(was,1.);
gl_Position = projectionMatrix*modelViewMatrix*vec4(transformed,1.);
}`,
      fragmentShader: `uniform sampler2D tDepth; uniform vec2 uNF, uRes; varying vec4 vC, vP;
float lz(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
void main(){ float a=lz(gl_FragCoord.z), b=lz(texture2D(tDepth,gl_FragCoord.xy/uRes).x);
  if (a > b*1.01+.02) discard;
  gl_FragColor = vec4((vC.xy/vC.w - vP.xy/max(vP.w,1e-4))*.5, 1., 1.); }`,
    });
    this.mat.onBeforeRender = (r, s, c, g, o) => {
      const t = this.track.get(o); if (!t) return;
      this.u.uPrevM.value.copy(t.prev); this.u.tPrevB.value = t.bones?.tex || this.blank; this.mat.uniformsNeedUpdate = true;
    };
    this.skel = new Map();
  }
  collect(root, cam) {
    this.list.length = 0;
    const walk = o => {
      if (!o.visible || o.userData.noVelocity) return;
      if (o.isMesh && !o.isInstancedMesh && o.geometry?.attributes.position) {
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        if (m && !m.transparent && !m.isShaderMaterial && m.depthWrite !== false && this.list.length < T.velocityMaxMeshes) {
          let t = this.track.get(o);
          if (!t) { t = { prev: o.matrixWorld.clone(), seen: -9 }; this.track.set(o, t); }
          if (t.seen !== this.frame - 1) { t.prev.copy(o.matrixWorld); t.fresh = true; } else t.fresh = false;
          t.seen = this.frame;
          if (o.isSkinnedMesh || !t.prev.equals(o.matrixWorld)) this.list.push(o);
        }
      }
      for (const c of o.children) walk(c);
    };
    walk(root);
  }
  render(scene, cam, roots, cur, prev) {
    const r = this.P.r; this.frame++;
    const all = [];
    for (const root of roots) { if (!root) continue; this.collect(root, cam); all.push(...this.list); }
    const was = r.getClearAlpha(), cc = r.getClearColor(new THREE.Color());
    r.setRenderTarget(this.rt); r.setClearColor(0, 0); r.clear();
    if (all.length) {
      for (const o of all) {
        const t = this.track.get(o); o.layers.enable(LAYER);
        if (o.isSkinnedMesh && o.skeleton?.boneTexture) {
          const sk = o.skeleton; let b = this.skel.get(sk);
          if (!b || b.data.length !== sk.boneMatrices.length) { b?.tex.dispose(); const data = sk.boneMatrices.slice(), n = sk.boneTexture.image.width; b = { data, tex: new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.FloatType), seen: -9 }; b.tex.needsUpdate = true; this.skel.set(sk, b); }
          if (b.seen < this.frame - 1) { b.data.set(sk.boneMatrices); b.tex.needsUpdate = true; }
          b.seen = this.frame; t.bones = b;
        } else if (o.isSkinnedMesh) o.layers.disable(LAYER);
      }
      this.u.uCurVP.value.copy(cur); this.u.uPrevVP.value.copy(prev); this.u.uRes.value.set(this.rt.width, this.rt.height);
      const mask = cam.layers.mask, om = scene.overrideMaterial, au = r.shadowMap.autoUpdate, bg = scene.background, mu = scene.matrixWorldAutoUpdate;
      cam.layers.set(LAYER); scene.overrideMaterial = this.mat; r.shadowMap.autoUpdate = false; scene.background = null; scene.matrixWorldAutoUpdate = false;
      r.render(scene, cam);
      cam.layers.mask = mask; scene.overrideMaterial = om; r.shadowMap.autoUpdate = au; scene.background = bg; scene.matrixWorldAutoUpdate = mu;
      for (const o of all) { o.layers.disable(LAYER); this.track.get(o).prev.copy(o.matrixWorld); }
      for (const [sk, b] of this.skel) if (b.seen === this.frame) { b.data.set(sk.boneMatrices); b.tex.needsUpdate = true; }
    }
    r.setClearColor(cc, was);
    if (this.frame % 120 === 0) {
      for (const [o, t] of this.track) if (t.seen < this.frame - 120) this.track.delete(o);
      for (const [sk, b] of this.skel) if (b.seen < this.frame - 120) { b.tex.dispose(); this.skel.delete(sk); }
    }
    return this.rt.texture;
  }
  reset() { this.frame += 5; }
  dispose() { this.rt.dispose(); this.mat.dispose(); this.blank.dispose(); for (const b of this.skel.values()) b.tex.dispose(); }
}

const MOTION = `
uniform sampler2D tDepth, tVel; uniform mat4 uReproj; uniform vec2 uPx;
vec2 motionAt(vec2 uv, float d){ vec4 v = texture2D(tVel, uv); if (v.z > .5) return v.xy;
  vec4 p = uReproj*vec4(uv*2.-1., min(d,.99999)*2.-1., 1.); return (uv - (p.xy/max(p.w,1e-5)*.5+.5)); }`;

export class Temporal {
  constructor(P) {
    this.P = P; this.vel = new Velocity(P); this.n = 0; this.i = 0;
    this.hist = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, P.hdr));
    this.out = new THREE.WebGLRenderTarget(4, 4, P.hdr);
    this.cur = new THREE.Matrix4(); this.prev = new THREE.Matrix4(); this.jit = new THREE.Vector2(); this.lastPos = new THREE.Vector3(); this.lastDir = new THREE.Vector3();
    this.m = { tDepth: P.common.tDepth, tVel: U(null), uReproj: U(new THREE.Matrix4()), uPx: U(new THREE.Vector2()) };
    this.taa = pass(SAFE + MOTION + `
uniform sampler2D tSrc, tHist; uniform vec4 uK; // blend, valid, still, unused
vec3 tm(vec3 c){ return c/(1.+max(c.r,max(c.g,c.b))); } vec3 itm(vec3 c){ return c/max(1.-max(c.r,max(c.g,c.b)), 1e-3); }
vec3 yc(vec3 c){ return vec3(dot(c,vec3(.25,.5,.25)), dot(c,vec3(.5,0.,-.5)), dot(c,vec3(-.25,.5,-.25))); }
vec3 rgb(vec3 c){ return vec3(c.x+c.y-c.z, c.x+c.z, c.x-c.y-c.z); }
vec3 hist(vec2 uv){ // Catmull-Rom in five taps
  vec2 sz=1./uPx, p=uv*sz, c=floor(p-.5)+.5, f=p-c;
  vec2 w0=f*(-.5+f*(1.-.5*f)), w1=1.+f*f*(-2.5+1.5*f), w2=f*(.5+f*(2.-1.5*f)), w3=f*f*(-.5+.5*f), w12=w1+w2;
  vec2 a=(c-1.)*uPx, b=(c+w2/w12)*uPx, d=(c+2.)*uPx;
  vec3 s=texture2D(tHist,vec2(b.x,a.y)).rgb*w12.x*w0.y+texture2D(tHist,vec2(a.x,b.y)).rgb*w0.x*w12.y+texture2D(tHist,b).rgb*w12.x*w12.y+texture2D(tHist,vec2(d.x,b.y)).rgb*w3.x*w12.y+texture2D(tHist,vec2(b.x,d.y)).rgb*w12.x*w3.y;
  return max(s/(w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y), 0.); }
void main(){
  vec3 c0=tm(safe(texture2D(tSrc,vUv).rgb));
  if (uK.y<.5){ gl_FragColor=vec4(itm(c0),1.); return; }
  vec3 m1=vec3(0.), m2=vec3(0.), lo=vec3(9.), hi=vec3(-9.); float dn=1.; vec2 duv=vUv;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 uv=vUv+vec2(x,y)*uPx; vec3 s=yc(tm(safe(texture2D(tSrc,uv).rgb)));
    m1+=s; m2+=s*s; lo=min(lo,s); hi=max(hi,s); float d=texture2D(tDepth,uv).x; if(d<dn){dn=d;duv=uv;} }
  m1/=9.; vec3 sd=sqrt(max(m2/9.-m1*m1,0.));
  vec2 mv=motionAt(duv,dn); float sp=length(mv/uPx); vec2 huv=vUv-mv;
  if (huv.x<0.||huv.y<0.||huv.x>1.||huv.y>1.){ gl_FragColor=vec4(itm(c0),1.); return; }
  vec3 h=yc(tm(safe(hist(huv))));
  float g=mix(1.6,1.,sat(sp/8.))+uK.z*2.;
  vec3 a=max(lo,m1-sd*g), b=min(hi,m1+sd*g); if(uK.z>.5){a=min(a,lo);b=max(b,hi);}
  vec3 ctr=(a+b)*.5, ext=(b-a)*.5+1e-4, o=h-ctr, q=abs(o/ext); float mx=max(q.x,max(q.y,q.z)); if(mx>1.) h=ctr+o/mx;
  float k=mix(uK.x, max(uK.x,.2), sat(sp/24.));
  gl_FragColor=vec4(itm(clamp(rgb(mix(h,yc(c0),k)),0.,.9975)),1.);
}`, { ...this.m, tSrc: U(null), tHist: U(null), uK: U(new THREE.Vector4()) });
    this.blur = pass(SAFE + MOTION + `
uniform sampler2D tSrc; uniform vec2 uK;
void main(){ vec3 c=texture2D(tSrc,vUv).rgb; vec2 mv=motionAt(vUv,texture2D(tDepth,vUv).x)*uK.x;
  float l=length(mv/uPx); if(l<1.){ gl_FragColor=vec4(c,1.); return; }
  mv*=min(1.,uK.y/l); float j=ign(gl_FragCoord.xy)-.5; vec3 s=vec3(0.);
  for(int i=0;i<8;i++) s+=safe(texture2D(tSrc,vUv+mv*((float(i)+.5+j)/8.-.5)).rgb);
  gl_FragColor=vec4(s/8.,1.); }`, { ...this.m, tSrc: U(null), uK: U(new THREE.Vector2()) });
  }
  setSize(w, h) { this.w = w; this.h = h; for (const t of [...this.hist, this.out, this.vel.rt]) t.setSize(w, h); this.m.uPx.value.set(1 / w, 1 / h); this.reset(); }
  reset() { this.n = 0; this.vel.reset(); }

  // Before the scene is drawn.
  begin(cam, cuts, time = 0) {
    this.prev.copy(this.cur); this.cur.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const dir = cam.getWorldDirection(new THREE.Vector3());
    if (cuts !== this.cuts || time - this.time > 0.25 || cam.position.distanceTo(this.lastPos) > T.cutJumpM || dir.dot(this.lastDir) < 0.8) this.reset();
    this.cuts = cuts; this.time = time; this.lastPos.copy(cam.position); this.lastDir.copy(dir);
    if (!this.n) this.prev.copy(this.cur);
    const k = (this.n % T.taaSamples) + 1; this.jit.set(halton(k, 2) - 0.5, halton(k, 3) - 0.5);
    const e = cam.projectionMatrix.elements; this.e8 = e[8]; this.e9 = e[9];
    e[8] += this.jit.x * 2 / this.w; e[9] += this.jit.y * 2 / this.h; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  // After the scene is drawn, while the projection is still jittered.
  end(scene, cam, roots) {
    this.m.tVel.value = this.vel.render(scene, cam, roots, this.cur, this.prev);
    const e = cam.projectionMatrix.elements; e[8] = this.e8; e[9] = this.e9; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    this.m.uReproj.value.copy(this.cur).invert().premultiply(this.prev);
  }
  resolve(src, dt) {
    const P = this.P, a = this.hist[this.i], b = this.hist[1 - this.i], u = this.taa.uniforms, still = dt === 0;
    u.tSrc.value = src.texture; u.tHist.value = a.texture;
    u.uK.value.set(Math.max(still ? 1 / (this.n + 1) : T.taaBlend, 1 / (this.n + 1)), this.n ? 1 : 0, still ? 1 : 0, 0);
    P.draw(this.taa, b); this.i = 1 - this.i; this.n++;
    const mo = (hub.comfort?.motion ?? 1) * T.blurShutter;
    if (this.P.q.blur && mo > 0 && dt > 0 && this.n > 2) {
      this.blur.uniforms.tSrc.value = b.texture; this.blur.uniforms.uK.value.set(mo * Math.min(1, 1 / 60 / dt) * (dt < 1 / 60 ? (1 / 60) / dt * 0.5 + 0.5 : 1), T.blurMaxPx * this.h / 1080);
      P.draw(this.blur, this.out); return this.out;
    }
    return b;
  }
  dispose() { for (const t of [...this.hist, this.out]) t.dispose(); this.taa.dispose(); this.blur.dispose(); this.vel.dispose(); }
}
