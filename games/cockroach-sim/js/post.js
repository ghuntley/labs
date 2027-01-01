// HDR post chain: ambient occlusion, bloom, light shafts, depth of field,
// filmic tone map and grade.
import * as THREE from 'three';

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const HEAD = `precision highp float; varying vec2 vUv;
uniform sampler2D tDepth; uniform vec2 uNF;
float linZ(float d){ float z = d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x - z*(uNF.y-uNF.x)); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }
`;

const AO = HEAD + `uniform vec2 uPx; uniform vec2 uProj; uniform float uRad;
vec3 vp(vec2 uv){ float z = linZ(texture2D(tDepth, uv).x); return vec3((uv*2.-1.)*uProj*z, z); }
void main(){
  float d = texture2D(tDepth, vUv).x; if (d > .9999) { gl_FragColor = vec4(1.); return; }
  vec3 p = vp(vUv);
  vec3 r = vp(vUv+vec2(uPx.x,0.)), l = vp(vUv-vec2(uPx.x,0.)), t = vp(vUv+vec2(0.,uPx.y)), b = vp(vUv-vec2(0.,uPx.y));
  vec3 dx = abs(r.z-p.z) < abs(p.z-l.z) ? r-p : p-l; vec3 dy = abs(t.z-p.z) < abs(p.z-b.z) ? t-p : p-b;
  vec3 n = normalize(cross(dy, dx));
  float rad = uRad * clamp(p.z/20., .6, 3.);
  vec2 sr = rad / (p.z*uProj) * .5;
  sr = min(sr, vec2(.08));
  float a = ign(gl_FragCoord.xy)*6.283, occ = 0.;
  for (int i=0;i<SAMPLES;i++){
    float f = (float(i)+.5)/float(SAMPLES); float an = a + float(i)*2.39996;
    vec2 o = vec2(cos(an), sin(an))*sr*f;
    vec3 v = vp(vUv+o)-p; float vv = dot(v,v);
    occ += max(0., dot(v,n) - .02*p.z*.1) / (vv + .05) * (1.-smoothstep(rad*rad*.5, rad*rad*2.5, vv));
  }
  float ao = clamp(1. - occ*rad*1.6/float(SAMPLES), 0., 1.);
  gl_FragColor = vec4(ao, ao, ao, 1.);
}`;

const BRIGHT = HEAD + `uniform sampler2D tSrc; uniform vec2 uPx; uniform float uThr; uniform vec3 uSun; uniform float uShaft;
void main(){
  vec3 c = vec3(0.);
  c += texture2D(tSrc, vUv+uPx*vec2(-1.,-1.)).rgb; c += texture2D(tSrc, vUv+uPx*vec2(1.,-1.)).rgb;
  c += texture2D(tSrc, vUv+uPx*vec2(-1.,1.)).rgb; c += texture2D(tSrc, vUv+uPx*vec2(1.,1.)).rgb;
  c = min(c*.25, vec3(40.));
  float l = max(c.r, max(c.g,c.b));
  float k = clamp(l-uThr+.5, 0., 1.); k = k*k*.5; k = max(k, l-uThr)/max(l,1e-4);
  float sky = step(.99999, texture2D(tDepth, vUv).x);
  gl_FragColor = vec4(c*k, sky);
}`;
const DOWN = HEAD + `uniform sampler2D tSrc; uniform vec2 uPx;
void main(){ vec4 c = texture2D(tSrc,vUv)*.25;
  c += (texture2D(tSrc,vUv+uPx*vec2(1,1))+texture2D(tSrc,vUv+uPx*vec2(-1,1))+texture2D(tSrc,vUv+uPx*vec2(1,-1))+texture2D(tSrc,vUv+uPx*vec2(-1,-1)))*.1875;
  gl_FragColor = c; }`;
const UP = HEAD + `uniform sampler2D tSrc; uniform sampler2D tBase; uniform vec2 uPx; uniform float uMix;
void main(){ vec4 c = vec4(0.);
  for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++){ float w = (x==0?2.:1.)*(y==0?2.:1.); c += texture2D(tSrc, vUv+vec2(x,y)*uPx)*w; }
  gl_FragColor = texture2D(tBase,vUv) + c/16.*uMix; }`;
const SHAFT = HEAD + `uniform sampler2D tSrc; uniform vec3 uSun; uniform float uAspect; uniform float uDecay;
void main(){
  vec2 d = (uSun.xy - vUv); float j = ign(gl_FragCoord.xy);
  vec2 st = d/ float(SAMPLES) * .9; vec2 uv = vUv + st*j; float w = 1., acc = 0.;
  for(int i=0;i<SAMPLES;i++){ uv += st; vec2 q = (uv-uSun.xy)*vec2(uAspect,1.);
    float m = texture2D(tSrc, uv).a * exp(-dot(q,q)*5.);
    acc += m*w; w *= uDecay; }
  gl_FragColor = vec4(vec3(acc/float(SAMPLES)*uSun.z), 1.);
}`;
const BLUR = HEAD + `uniform sampler2D tSrc; uniform vec2 uDir;
void main(){ vec4 c = texture2D(tSrc,vUv)*.227;
  c += (texture2D(tSrc,vUv+uDir*1.385)+texture2D(tSrc,vUv-uDir*1.385))*.316;
  c += (texture2D(tSrc,vUv+uDir*3.231)+texture2D(tSrc,vUv-uDir*3.231))*.0703;
  gl_FragColor = c; }`;

const FINAL = HEAD + `uniform sampler2D tSrc, tBloom, tAO, tShaft, tBlur;
uniform vec2 uPx; uniform float uBloom, uAO, uExp, uFocus, uDof, uDofMax, uTime, uVig, uGrain, uCA, uSpeed, uSat, uCon, uFade, uHurt, uUnder;
uniform vec3 uShaftCol, uLift, uGain, uFadeCol, uTint;
vec3 aces(vec3 x){ // ACES fit (Hill)
  x = mat3(.59719,.07600,.02840, .35458,.90834,.13383, .04823,.01566,.83777)*x;
  vec3 a = x*(x+.0245786)-.000090537; vec3 b = x*(.983729*x+.4329510)+.238081; x = a/b;
  return clamp(mat3(1.60475,-.10208,-.00327, -.53108,1.10813,-.07276, -.07367,-.00605,1.07602)*x, 0., 1.); }
float coc(float z){ float c = (z-uFocus)/max(z, .1); c = c < 0. ? -c*1.3-.25 : c-.12; return clamp(c*uDof, 0., 1.); }
void main(){
  vec2 uv = vUv; vec2 cc = uv-.5;
  if (uUnder > 0.) uv += vec2(sin(uv.y*18.+uTime*1.7), cos(uv.x*14.+uTime*1.3))*.0012*uUnder;
  float r2 = dot(cc,cc);
  vec3 col;
  if (uCA > 0.) { vec2 o = cc*r2*uCA; col = vec3(texture2D(tSrc, uv+o).r, texture2D(tSrc, uv).g, texture2D(tSrc, uv-o).b); }
  else col = texture2D(tSrc, uv).rgb;
  float d = texture2D(tDepth, uv).x; float z = linZ(d);
#ifdef USE_AO
  col *= mix(1., texture2D(tAO, uv).r, uAO * (1.-smoothstep(150., 400., z)));
#endif
#ifdef USE_DOF
  float c0 = coc(z);
  if (uDof > 0.) {
    float a = ign(gl_FragCoord.xy)*6.283; vec3 acc = col; float wsum = 1.;
    float R = uDofMax;
    for (int i=0;i<DOFN;i++){
      float f = sqrt((float(i)+.5)/float(DOFN)); float an = a+float(i)*2.39996;
      vec2 o = vec2(cos(an),sin(an))*f*R; vec2 suv = uv+o*uPx;
      float sz = linZ(texture2D(tDepth,suv).x); float sc = coc(sz);
      if (sz > z) sc = min(sc, c0*1.5+.05);
      float w = smoothstep(f-.15, f+.05, sc);
      acc += min(texture2D(tSrc,suv).rgb, vec3(12.))*w; wsum += w;
    }
    col = acc/wsum;
#ifdef USE_AO
    col *= mix(1., texture2D(tAO, uv).r, uAO * (1.-smoothstep(150., 400., z)));
#endif
  }
#endif
  if (uSpeed > 0.01) {
    vec3 acc = col; float m = smoothstep(.04,.3,r2)*uSpeed;
    for (int i=1;i<6;i++) acc += texture2D(tSrc, uv - cc*float(i)*.012*m).rgb;
    col = acc/6.;
  }
  col += texture2D(tBloom, uv).rgb*uBloom;
  col += texture2D(tShaft, uv).rgb*uShaftCol;
  col *= uExp * uTint;
  col = aces(col*1.0);
  col = col*uGain + uLift*(1.-col);
  float l = dot(col, vec3(.2126,.7152,.0722));
  col = max(mix(vec3(l), col, uSat), 0.);
  col = pow(col, vec3(1./2.2));
  col = clamp((col-.5)*uCon+.5, 0., 1.);
  col *= 1. - uVig*smoothstep(.15,.85,r2*1.6);
  col = mix(col, vec3(.55,.04,.02)*(.4+l), uHurt*smoothstep(.08,.5,r2));
  col += (ign(gl_FragCoord.xy + fract(uTime)*100.)-.5)*uGrain;
  col = mix(col, uFadeCol, uFade);
  gl_FragColor = vec4(col, 1.);
}`;

export const QUALITY = {
  lite: { scale: 0.5, maxDpr: 1, shadow: 0, ao: 0, dof: 0, shaft: 0, msaa: 0, bloom: 0, tex: 256, density: 0.3, post: false, lite: true },
  low: { scale: 0.6, maxDpr: 1, shadow: 0, ao: 0, dof: 0, shaft: 0, msaa: 0, bloom: 3, tex: 256, density: 0.45, post: true },
  medium: { scale: 1, maxDpr: 1.25, shadow: 1024, ao: 0, dof: 8, shaft: 16, msaa: 2, bloom: 4, tex: 512, density: 0.7, post: true },
  high: { scale: 1, maxDpr: 1.75, shadow: 2048, ao: 10, dof: 14, shaft: 24, msaa: 4, bloom: 5, tex: 512, density: 1, post: true },
  ultra: { scale: 1, maxDpr: 2, shadow: 4096, ao: 14, dof: 24, shaft: 40, msaa: 4, bloom: 6, tex: 1024, density: 1.2, post: true },
};

export class Post {
  constructor(renderer) {
    this.r = renderer;
    this.hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    this.type = this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.quad);
    const u = v => ({ value: v });
    this.common = { tDepth: u(null), uNF: u(new THREE.Vector2(0.5, 2000)) };
    const mk = (fs, uni, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: fs, uniforms: { ...this.common, ...uni }, defines, depthTest: false, depthWrite: false });
    this.mk = mk;
    this.bright = mk(BRIGHT, { tSrc: u(null), uPx: u(new THREE.Vector2()), uThr: u(1), uSun: u(new THREE.Vector3()), uShaft: u(0) });
    this.down = mk(DOWN, { tSrc: u(null), uPx: u(new THREE.Vector2()) });
    this.up = mk(UP, { tSrc: u(null), tBase: u(null), uPx: u(new THREE.Vector2()), uMix: u(1) });
    this.blur = mk(BLUR, { tSrc: u(null), uDir: u(new THREE.Vector2()) });
    this.U = {
      tSrc: u(null), tBloom: u(null), tAO: u(null), tShaft: u(null), tBlur: u(null), uPx: u(new THREE.Vector2()),
      uBloom: u(0.08), uAO: u(0.8), uExp: u(1), uFocus: u(15), uDof: u(1), uDofMax: u(6), uTime: u(0), uVig: u(0.35), uGrain: u(0.025),
      uCA: u(0.006), uSpeed: u(0), uSat: u(1.05), uCon: u(1.05), uFade: u(0), uHurt: u(0), uUnder: u(0),
      uShaftCol: u(new THREE.Color(0, 0, 0)), uLift: u(new THREE.Color(0, 0, 0)), uGain: u(new THREE.Color(1, 1, 1)), uFadeCol: u(new THREE.Color(0, 0, 0)), uTint: u(new THREE.Color(1, 1, 1)),
    };
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
    this.targets = [];
    this.look = { thr: 1.2, shaft: new THREE.Color(0, 0, 0) };
    this.sun = new THREE.Vector3();
  }
  rt(w, h, o = {}) {
    const t = new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: this.type, depthBuffer: false, ...o });
    this.targets.push(t); return t;
  }
  setup(q, w, h) {
    for (const t of this.targets) { t.depthTexture?.dispose(); t.dispose(); }
    this.targets = [];
    if (this.q !== q) {
      this.q = q;
      const u = v => ({ value: v });
      this.ao?.dispose(); this.shaftM?.dispose(); this.final?.dispose();
      this.ao = q.ao ? this.mk(AO, { uPx: u(new THREE.Vector2()), uProj: u(new THREE.Vector2()), uRad: u(2.2) }, { SAMPLES: q.ao }) : null;
      this.shaftM = q.shaft ? this.mk(SHAFT, { tSrc: u(null), uSun: u(new THREE.Vector3()), uAspect: u(1), uDecay: u(Math.pow(0.25, 1 / q.shaft)) }, { SAMPLES: q.shaft }) : null;
      const defs = {}; if (q.ao) defs.USE_AO = 1; if (q.dof) { defs.USE_DOF = 1; defs.DOFN = q.dof; }
      this.final = this.mk(FINAL, this.U, defs);
    }
    this.w = w; this.h = h;
    if (!q.post) return;
    const samples = Math.min(q.msaa, this.r.capabilities.maxSamples || 0);
    this.main = this.rt(w, h, { depthBuffer: true, samples });
    this.main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.common.tDepth.value = this.main.depthTexture;
    this.mips = []; this.ups = [];
    let mw = w >> 1, mh = h >> 1;
    for (let i = 0; i < q.bloom; i++) { this.mips.push(this.rt(mw, mh)); this.ups.push(this.rt(mw, mh)); mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); }
    if (q.ao) { this.aoA = this.rt(w >> 1, h >> 1, { type: THREE.UnsignedByteType }); this.aoB = this.rt(w >> 1, h >> 1, { type: THREE.UnsignedByteType }); }
    if (q.shaft) { this.shA = this.rt(w >> 2, h >> 2); this.shB = this.rt(w >> 2, h >> 2); }
    this.U.uPx.value.set(1 / w, 1 / h);
  }
  pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  blurPass(src, tmp, dst, s = 1) {
    this.blur.uniforms.tSrc.value = src.texture; this.blur.uniforms.uDir.value.set(s / src.width, 0); this.pass(this.blur, tmp);
    this.blur.uniforms.tSrc.value = tmp.texture; this.blur.uniforms.uDir.value.set(0, s / src.height); this.pass(this.blur, dst);
  }
  render(scene, cam) {
    const r = this.r, U = this.U;
    if (!this.q.post) { r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = U.uExp.value * 1.25; r.setRenderTarget(null); r.clear(); r.render(scene, cam); return; }
    r.toneMapping = THREE.NoToneMapping;
    r.setRenderTarget(this.main); r.clear(); r.render(scene, cam);
    this.common.uNF.value.set(cam.near, cam.far);
    if (this.ao) {
      const t = Math.tan((cam.fov * Math.PI) / 360);
      this.ao.uniforms.uProj.value.set(t * cam.aspect, t); this.ao.uniforms.uPx.value.set(1 / this.w, 1 / this.h);
      this.pass(this.ao, this.aoA); this.blurPass(this.aoA, this.aoB, this.aoA, 1);
      U.tAO.value = this.aoA.texture;
    }
    const b = this.bright.uniforms;
    b.tSrc.value = this.main.texture; b.uPx.value.set(0.5 / this.w, 0.5 / this.h); b.uThr.value = this.hdr ? this.look.thr : Math.min(0.8, this.look.thr);
    this.pass(this.bright, this.mips[0]);
    for (let i = 1; i < this.mips.length; i++) {
      const s = this.mips[i - 1];
      this.down.uniforms.tSrc.value = s.texture; this.down.uniforms.uPx.value.set(1 / s.width, 1 / s.height);
      this.pass(this.down, this.mips[i]);
    }
    let src = this.mips[this.mips.length - 1];
    for (let i = this.mips.length - 2; i >= 0; i--) {
      const u = this.up.uniforms; u.tSrc.value = src.texture; u.tBase.value = this.mips[i].texture; u.uPx.value.set(1 / src.width, 1 / src.height);
      this.pass(this.up, this.ups[i]); src = this.ups[i];
    }
    U.tBloom.value = src.texture;
    const sc = this.look.shaft;
    if (this.shaftM && this.sun.z > 0.01 && sc.r + sc.g + sc.b > 0) {
      const u = this.shaftM.uniforms; u.tSrc.value = this.mips[0].texture; u.uSun.value.copy(this.sun); u.uAspect.value = this.w / this.h;
      this.pass(this.shaftM, this.shA); this.blurPass(this.shA, this.shB, this.shA, 1.5);
      U.tShaft.value = this.shA.texture; U.uShaftCol.value.copy(sc);
    } else { U.tShaft.value = this.black; U.uShaftCol.value.setRGB(0, 0, 0); }
    U.tSrc.value = this.main.texture;
    this.pass(this.final, null);
  }
}
