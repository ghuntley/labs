// Image-based lighting from high dynamic range skies, and the sun's shadow map.
import * as THREE from './three.js';
import { tex, U, fsMat } from './core.js';
import { SKIES, SKY_KEEP } from './skies.js';

export const HDR = `
vec3 hdrDec(vec3 e){ return (exp2(e*9.0028)-1.)/16.; }
vec3 hdrEnc(vec3 c){ return log2(1.+16.*clamp(c,0.,32.))/9.0028; }
vec3 dirOf(vec2 uv){ float a=(uv.x-.5)*6.2831853, e=(uv.y-.5)*3.14159265; return vec3(cos(e)*cos(a),sin(e),cos(e)*sin(a)); }
`;

// Radiance arriving from direction d, before filtering.
const SOURCE = `${HDR}
uniform sampler2D tSrc; uniform mat3 uRot; uniform vec3 uGain, uGround, uSunD, uGlow; uniform vec4 uBody, uBodyC; uniform float uKeep, uSat;
vec3 source(vec3 d){
  vec3 s=uRot*d; vec2 uv=equirect(s);
  vec3 c;
  if(uKeep<1.){
    float v=clamp((1.-uv.y)/uKeep,.002,.995);
    c=hdrDec(textureLod(tSrc,vec2(uv.x,1.-v),0.).rgb);
  } else c=hdrDec(textureLod(tSrc,uv,0.).rgb);
  c=mix(vec3(luma(c)),c,uSat)*uGain;
  if(uKeep<1.) c=mix(c,uGround,smoothstep(.02,-.12,d.y));
  if(uBody.w>-1.){
    // a lit world hanging in the sky: its day side and the glow of its air
    float k=dot(d,uBody.xyz), disc=smoothstep(uBody.w-.03,uBody.w+.03,k);
    vec3 n=normalize(d*(dot(d,uBody.xyz))-uBody.xyz-uBody.xyz*sqrt(max(1.-uBody.w*uBody.w,1e-3))*.8+1e-5);
    float lit=clamp(dot(n,uSunD)*.6+.5,0.,1.);
    c=mix(c,uBodyC.rgb*lit,disc);
    c+=uBodyC.rgb*uBodyC.a*pow(max(k,0.),3.)*(.4+.6*lit);
  }
  c+=uGlow*pow(max(dot(d,uSunD),0.),6.);
  return c;
}`;

const LEVELS = 6, EW = 256, EH = 128;
export const ENV = `
uniform sampler2D tEnv;
vec3 envAt(vec2 uv,float l){ float v=clamp(uv.y,.5/${EH}.,1.-.5/${EH}.); vec3 c=textureLod(tEnv,vec2(uv.x,(l+v)/${LEVELS}.),0.).rgb;
#ifdef LDR
  return (exp2(c*9.0028)-1.)/16.;
#else
  return c;
#endif
}
vec3 envSpec(vec3 r,float rough){ vec2 uv=equirect(r); float l=clamp(rough,0.,1.)*4.; float i=floor(l); return mix(envAt(uv,i),envAt(uv,min(i+1.,4.)),l-i); }
vec3 envDiff(vec3 n){ return envAt(equirect(n),5.); }
`;

const OUT = `
#ifdef LDR
#define OUTC(c) hdrEnc(c)
#else
#define OUTC(c) (c)
#endif
`;

let bake, filt;
export const loadSky = name => tex(`pbr/env_${name}.webp`, { srgb: false, aniso: 1 }).then(t => { t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; });

// Rotation taking world directions into a sky whose sun stands at azimuth `az`.
export const skyRot = az => new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationY(az));
export const sunDir = (az, el) => new THREE.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));

export class Env {
  constructor(gfx) {
    this.gfx = gfx;
    const ldr = !gfx.hdr, defines = ldr ? { LDR: 1 } : {};
    const o = { type: ldr ? THREE.UnsignedByteType : THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.rt = new THREE.WebGLRenderTarget(EW, EH * LEVELS, o);
    if (!bake || bake.userData.ldr !== ldr) {
      bake = fsMat(`${SOURCE}${OUT} void main(){ gl_FragColor=vec4(OUTC(source(dirOf(vUv))),1.); }`,
        { tSrc: U(null), uRot: U(new THREE.Matrix3()), uGain: U(new THREE.Vector3(1, 1, 1)), uGround: U(new THREE.Vector3()), uSunD: U(new THREE.Vector3(0, 1, 0)), uGlow: U(new THREE.Vector3()), uBody: U(new THREE.Vector4(0, 1, 0, -2)), uBodyC: U(new THREE.Vector4()), uKeep: U(1), uSat: U(1) }, { defines });
      bake.userData.ldr = ldr;
      bake.userData.src = new THREE.WebGLRenderTarget(512, 256, { ...o, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
      filt = fsMat(`${HDR}${OUT} uniform sampler2D tS;
        vec3 S(vec3 d,float lod){ vec3 c=textureLod(tS,equirect(d),lod).rgb;
        #ifdef LDR
          return hdrDec(c);
        #else
          return c;
        #endif
        }
        vec2 ham(int i,int n){ uint b=uint(i); b=(b<<16u)|(b>>16u); b=((b&0x55555555u)<<1u)|((b&0xAAAAAAAAu)>>1u); b=((b&0x33333333u)<<2u)|((b&0xCCCCCCCCu)>>2u); b=((b&0x0F0F0F0Fu)<<4u)|((b&0xF0F0F0F0u)>>4u); b=((b&0x00FF00FFu)<<8u)|((b&0xFF00FF00u)>>8u); return vec2(float(i)/float(n),float(b)*2.3283064365386963e-10); }
        void main(){
          float y=vUv.y*${LEVELS}., l=floor(y); vec3 N=dirOf(vec2(vUv.x,y-l));
          if(l<.5){ gl_FragColor=vec4(OUTC(S(N,1.)),1.); return; }
          vec3 T=normalize(cross(abs(N.y)<.99?vec3(0,1,0):vec3(1,0,0),N)), B=cross(N,T);
          vec3 sum=vec3(0.); float wsum=0.; const int NS=48; float texel=12.566/float(512*256);
          for(int i=0;i<NS;i++){
            vec2 x=ham(i,NS); float ph=6.2831853*x.x;
            if(l>4.5){ // cosine-weighted irradiance
              float r=sqrt(x.y), ct=sqrt(1.-x.y); vec3 L=T*(r*cos(ph))+B*(r*sin(ph))+N*ct;
              float pdf=max(ct,1e-3)/3.14159; sum+=S(L,clamp(.5*log2(1./(float(NS)*pdf)/texel)+1.,0.,8.)); wsum+=1.;
            } else {
              float ro=l/4., a=ro*ro, a2=a*a; float ct=sqrt((1.-x.y)/(1.+(a2-1.)*x.y)), st=sqrt(1.-ct*ct);
              vec3 H=T*(st*cos(ph))+B*(st*sin(ph))+N*ct; vec3 L=reflect(-N,H); float nl=dot(N,L);
              if(nl>0.){ float dd=ct*ct*(a2-1.)+1.; float pdf=a2/(3.14159*dd*dd)*.25+1e-4; sum+=S(L,clamp(.5*log2(1./(float(NS)*pdf)/texel)+1.,0.,8.))*nl; wsum+=nl; }
            }
          }
          gl_FragColor=vec4(OUTC(sum/max(wsum,1e-4)),1.);
        }`, { tS: U(null) }, { defines });
    }
  }
  get texture() { return this.rt.texture; }
  // o: { src, ground (bool: upper-hemisphere sky), rot, gain, floor, sun, glow, body:{dir,cos,col,halo}, sat }
  build(o) {
    const u = bake.uniforms;
    u.tSrc.value = o.src; u.uKeep.value = o.ground ? SKY_KEEP : 1; u.uRot.value.copy(o.rot || new THREE.Matrix3());
    u.uGain.value.set(...(o.gain || [1, 1, 1])); u.uGround.value.set(...(o.floor || [0, 0, 0])); u.uGlow.value.set(...(o.glow || [0, 0, 0])); u.uSat.value = o.sat ?? 1;
    if (o.sun) u.uSunD.value.copy(o.sun);
    if (o.body) { u.uBody.value.set(o.body.dir.x, o.body.dir.y, o.body.dir.z, o.body.cos); u.uBodyC.value.set(...o.body.col, o.body.halo || 0); } else u.uBody.value.w = -2;
    const prev = this.gfx.r.getRenderTarget();
    this.gfx.pass(bake, bake.userData.src);
    filt.uniforms.tS.value = bake.userData.src.texture;
    this.gfx.pass(filt, this.rt);
    this.gfx.r.setRenderTarget(prev);
    return this;
  }
  dispose() { this.rt.dispose(); }
}
export { SKIES, SKY_KEEP };

// One orthographic depth map from the sun, fitted around a sphere of interest.
export class Shadow {
  constructor(gfx, size) {
    this.gfx = gfx; this.size = size;
    const d = new THREE.DepthTexture(size, size); d.type = THREE.UnsignedIntType; d.minFilter = d.magFilter = THREE.NearestFilter;
    this.rt = new THREE.WebGLRenderTarget(size, size, { depthTexture: d, format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    this.mat = new THREE.Matrix4(); this.texel = 1;
    this.depth = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  }
  get texture() { return this.rt.depthTexture; }
  fit(center, radius, sun, reach = radius * 2) {
    const c = this.cam; c.left = c.bottom = -radius; c.right = c.top = radius; c.near = 0.1; c.far = reach + radius * 2;
    c.position.copy(center).addScaledVector(sun, reach + radius); c.up.set(0, Math.abs(sun.y) > 0.99 ? 0 : 1, Math.abs(sun.y) > 0.99 ? 1 : 0); c.lookAt(center);
    c.updateProjectionMatrix(); c.updateMatrixWorld();
    this.mat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    this.texel = 2 * radius / this.size; this.range = c.far - c.near;
  }
  render(scene) {
    const r = this.gfx.r, prev = r.getRenderTarget(), hidden = [];
    scene.traverseVisible(o => { if ((o.isMesh || o.isPoints || o.isLine) && !o.userData.cast) hidden.push(o); });
    for (const o of hidden) o.visible = false;
    scene.overrideMaterial = this.depth;
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, this.cam);
    scene.overrideMaterial = null; for (const o of hidden) o.visible = true;
    r.setRenderTarget(prev);
  }
  dispose() { this.rt.depthTexture.dispose(); this.rt.dispose(); this.depth.dispose(); }
}
