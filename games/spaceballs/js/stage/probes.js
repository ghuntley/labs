// Reflection probes captured from the lit set and prefiltered for roughness into one atlas.
import * as THREE from '../gfx/three.js';

export const LEVELS = 5;
// Each probe owns a band: level 0 on the left, the blurrier levels stacked on the right.
export function probeLayout(w) {
  const h = w / 2, L = [[0, 0, w, h]]; let y = 0, x = w;
  for (let i = 1; i < LEVELS; i++) { const lw = Math.max(8, w >> i), lh = lw / 2; if (y + lh > h) { x += w >> 1; y = 0; } L.push([x, y, lw, lh]); y += lh; }
  return { L, W: w * 2, H: h };
}

export const PROBE_GLSL = `
uniform sampler2D tProbe; uniform vec4 uProbeL[${LEVELS}]; uniform vec4 uProbeA; // xy: 1/atlas size, z: band height in uv, w: count
uniform vec4 uProbeP[4]; uniform vec3 uProbeLo[4]; uniform vec3 uProbeHi[4];
vec2 eqUv(vec3 d){ return vec2(atan(d.z, d.x)*0.15915494+0.5, acos(clamp(d.y,-1.0,1.0))*0.31830989); }
vec3 probeTap(int i, int l, vec2 uv){ vec4 r = uProbeL[l]; vec2 px = uProbeA.xy*0.5/r.zw;
  uv = vec2(fract(uv.x), clamp(uv.y, px.y, 1.0-px.y));
  return textureLod(tProbe, r.xy + vec2(0.0, float(i)*uProbeA.z) + uv*r.zw, 0.0).rgb; }
vec3 probeAt(int i, vec3 d, float rough){ vec2 uv = eqUv(d); float f = clamp(rough,0.0,1.0)*${LEVELS - 1}.0; int l = int(f); int l2 = min(l+1, ${LEVELS - 1});
  return mix(probeTap(i,l,uv), probeTap(i,l2,uv), f-float(l)); }
vec3 boxProject(int i, vec3 d, vec3 p){
  if (uProbeP[i].w < 0.5) return d;
  vec3 inv = 1.0/(d + vec3(equal(d, vec3(0.0)))*1e-5);
  vec3 t1 = (uProbeHi[i]-p)*inv, t0 = (uProbeLo[i]-p)*inv; vec3 tm = max(t0,t1); float t = max(min(min(tm.x,tm.y),tm.z), 0.0);
  return normalize(p + d*t - uProbeP[i].xyz); }
`;

const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.0,1.0); }`;
let filt;
function filter() {
  if (filt) return filt;
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { tC: { value: null }, rough: { value: 0 }, n: { value: 32 } },
    vertexShader: VS,
    fragmentShader: `uniform samplerCube tC; uniform float rough; varying vec2 vUv;
      
      float rad(uint b){ b = (b<<16u)|(b>>16u); b = ((b&0x55555555u)<<1u)|((b&0xAAAAAAAAu)>>1u); b = ((b&0x33333333u)<<2u)|((b&0xCCCCCCCCu)>>2u); b = ((b&0x0F0F0F0Fu)<<4u)|((b&0xF0F0F0F0u)>>4u); b = ((b&0x00FF00FFu)<<8u)|((b&0xFF00FF00u)>>8u); return float(b)*2.3283064365386963e-10; }
      void main(){
        float ph = (vUv.x-0.5)*6.2831853, th = vUv.y*3.14159265; vec3 N = vec3(sin(th)*cos(ph), cos(th), sin(th)*sin(ph));
        if (rough < 0.01) { gl_FragColor = vec4(min(textureCube(tC, N).rgb, vec3(64.0)), 1.0); return; }
        vec3 up = abs(N.y) < 0.99 ? vec3(0,1,0) : vec3(1,0,0); vec3 T = normalize(cross(up,N)), B = cross(N,T);
        float a = rough*rough; vec3 acc = vec3(0.0); float w = 0.0;
        const int S = 48;
        for (int i=0;i<S;i++){ vec2 u = vec2(float(i)/float(S), rad(uint(i)));
          float p = 6.2831853*u.x, ct = sqrt((1.0-u.y)/(1.0+(a*a-1.0)*u.y)), st = sqrt(1.0-ct*ct);
          vec3 H = T*(cos(p)*st)+B*(sin(p)*st)+N*ct; vec3 L = reflect(-N,H); float nl = dot(N,L);
          if (nl>0.0){ float d = (ct*ct*(a*a-1.0)+1.0); float pdf = a*a/(3.14159265*d*d)*0.25+1e-4; float lod = 0.5*log2(1.0/(float(S)*pdf)/(12.566371/(6.0*128.0*128.0)))+1.0;
            acc += min(textureLod(tC, L, max(lod,0.0)).rgb, vec3(32.0))*nl; w += nl; } }
        gl_FragColor = vec4(acc/max(w,1e-4),1.0); }`,
  });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); q.frustumCulled = false; const sc = new THREE.Scene(); sc.add(q);
  return filt = { mat, sc, cam: new THREE.Camera() };
}

export class Probes {
  constructor(renderer, count, w, type) {
    this.r = renderer; this.lay = probeLayout(w); this.count = Math.max(1, count);
    const { W, H, L } = this.lay;
    this.rt = new THREE.WebGLRenderTarget(W, H * this.count, { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.cube = new THREE.WebGLCubeRenderTarget(w / 2, { type, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.cam = new THREE.CubeCamera(0.1, 1500, this.cube);
    const AH = H * this.count;
    this.u = {
      tProbe: { value: this.rt.texture }, uProbeL: { value: L.map(([x, y, lw, lh]) => new THREE.Vector4(x / W, y / AH, lw / W, lh / AH)) },
      uProbeA: { value: new THREE.Vector4(1 / W, 1 / AH, H / AH, this.count) },
      uProbeP: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) }, uProbeLo: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, uProbeHi: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
    };
  }
  place(i, p) {
    this.u.uProbeP.value[i].set(p.p[0], p.p[1], p.p[2], p.box ? 1 : 0);
    if (p.box) { this.u.uProbeLo.value[i].fromArray(p.box, 0); this.u.uProbeHi.value[i].fromArray(p.box, 3); }
  }
  capture(i, scene) {
    const r = this.r, prev = r.getRenderTarget();
    { const p = this.u.uProbeP.value[i]; this.cam.position.set(p.x, p.y, p.z); } this.cam.updateMatrixWorld(true); this.cam.update(r, scene);
    const F = filter(); F.mat.uniforms.tC.value = this.cube.texture;
    const ac = r.autoClear; r.autoClear = false;
    this.lay.L.forEach(([x, y, w, h], l) => {
      F.mat.uniforms.rough.value = l / (LEVELS - 1);
      this.rt.viewport.set(x, y + i * this.lay.H, w, h); this.rt.scissor.set(x, y + i * this.lay.H, w, h); this.rt.scissorTest = true;
      r.setRenderTarget(this.rt); r.render(F.sc, F.cam);
    });
    r.autoClear = ac; r.setRenderTarget(prev);
  }
  dispose() { this.rt.dispose(); this.cube.dispose(); }
}
