// Lakes and open sea. Wind-driven waves, the sky and the shore mirrored in them, colour that deepens
// away from the beach, and foam where waves break or lap.
import * as THREE from './three.js';
import { U, noiseTexture } from './materials.js';

let waves;
// A tiling field of wave slopes (rg) and height (b), summed from many travelling waves.
function waveTexture() {
  if (waves) return waves;
  const N = 256, H = new Float32Array(N * N); let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 48; k++) {
    const f = 2 + (k / 48) ** 1.5 * 40, a = (r() - 0.5) * 2.2 + (k % 5 === 0 ? 1.4 : 0), fx = Math.round(Math.cos(a) * f), fy = Math.round(Math.sin(a) * f);
    if (!fx && !fy) continue;
    const amp = 1 / Math.hypot(fx, fy) ** 1.25, ph = r() * 6.283, cx = fx * 6.2832 / N, cy = fy * 6.2832 / N;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const w = Math.sin(i * cx + j * cy + ph); H[j * N + i] += amp * (w + 0.25 * (w * w - 0.5)); }
  }
  let m = 0; for (const h of H) m = Math.max(m, Math.abs(h));
  const G = new Float32Array(N * N * 2); let gm = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const at = (x, y) => H[((y + N) % N) * N + ((x + N) % N)], o = (j * N + i) * 2;
    G[o] = at(i + 1, j) - at(i - 1, j); G[o + 1] = at(i, j + 1) - at(i, j - 1); gm += G[o] * G[o] + G[o + 1] * G[o + 1];
  }
  const gs = 0.35 / Math.sqrt(gm / (N * N * 2)), d = new Uint8Array(N * N * 4), b = v => Math.max(0, Math.min(255, Math.round(v * 127.5 + 127.5)));
  for (let i = 0; i < N * N; i++) { d[i * 4] = b(G[i * 2] * gs); d[i * 4 + 1] = b(G[i * 2 + 1] * gs); d[i * 4 + 2] = b(H[i] / m); d[i * 4 + 3] = 255; }
  waves = new THREE.DataTexture(d, N, N); waves.wrapS = waves.wrapT = THREE.RepeatWrapping; waves.magFilter = THREE.LinearFilter; waves.minFilter = THREE.LinearMipmapLinearFilter; waves.generateMipmaps = true; waves.anisotropy = 4; waves.needsUpdate = true;
  return waves;
}

const SWELL = `
uniform float uTime; uniform vec4 uP;
vec3 swell(vec2 p){
  // three long waves: height and slope
  vec3 o=vec3(0.); float t=uTime;
  vec2 d0=normalize(vec2(.3,1.)), d1=normalize(vec2(-.6,1.)), d2=normalize(vec2(.9,.5));
  float a=dot(p,d0)*.16+t*1.1, b=dot(p,d1)*.27+t*1.5, c=dot(p,d2)*.43+t*2.;
  o.x=sin(a)*.5+sin(b)*.32+sin(c)*.18; o.yz=d0*cos(a)*.08+d1*cos(b)*.086+d2*cos(c)*.077;
  return o*uP.x;
}`;

const FRAG = SWELL + `
varying vec3 vW; varying vec4 vC;
uniform sampler2D tW, tNoise, tBed, tRefl; uniform samplerCube tEnv;
uniform vec3 uDeep, uShal, uSunD, uSunC, uHor, uZen, uAmb; uniform vec4 uBed, uK; uniform float uOp, uHaze;
void main(){
  vec3 V=cameraPosition-vW; float dist=length(V); V/=dist;
  vec2 p=vW.xz+uP.zw*uTime;
  float sc=uK.x;
  vec2 w1=texture2D(tW,p*sc*.045+vec2(.011,.007)*uTime).rg*2.-1.;
  vec2 w2=texture2D(tW,mat2(.6,.8,-.8,.6)*p*sc*.13+vec2(-.017,.012)*uTime).rg*2.-1.;
  vec2 w3=texture2D(tW,mat2(.8,-.6,.6,.8)*p*sc*.41+vec2(.02,-.03)*uTime).rg*2.-1.;
  float gust=texture2D(tNoise,p*.004+uTime*.002).r;
  float near=1.-smoothstep(20.,160.,dist);
  vec2 g=(w1*.8+w2*.6+w3*.45*near)*uK.y*(.55+.9*gust);
  g*=mix(1.,.35,smoothstep(60.,900.,dist));
  vec3 sw=swell(vW.xz);
  g-=sw.yz*(1.-smoothstep(200.,900.,dist));
  vec3 n=normalize(vec3(-g.x,1.,-g.y));

  // depth of water beneath
  float depth=30.;
  if(uBed.z>0.){ vec2 bu=(vW.xz-uBed.xy)/uBed.zw; if(bu.x>0.&&bu.y>0.&&bu.x<1.&&bu.y<1.) depth=max(texture2D(tBed,bu).r,0.); }
  float ndv=clamp(dot(n,V),0.,1.);
  float fr=.02+.98*pow(1.-ndv,5.);
  fr=mix(fr,min(fr,.75),smoothstep(100.,1200.,dist)*.6);
  vec3 R=reflect(-V,n); R.y=abs(R.y)+.01; R=normalize(R);
  vec3 refl=textureLod(tEnv,R,uK.w).rgb*uK.z;
  #ifdef MIRROR
  vec2 su=vC.xy/vC.w*.5+.5;
  vec2 off=n.xz*vec2(.5,1.6)*.12/(1.+dist*.01);
  vec4 m=texture2D(tRefl,clamp(su+off,.002,.998));
  refl=mix(refl,mix(m.rgb,uHor,uHaze*(.4+.6*smoothstep(0.,400.,dist))),clamp(m.a,0.,1.));
  #endif

  // light scattered back out of the body of water
  float path=depth/max(V.y,.15);
  vec3 tr=exp(-path*vec3(.9,.32,.26));
  float lit=max(uSunD.y,0.);
  vec3 inc=uAmb+uSunC*lit*.3;
  vec3 body=mix(uDeep,uShal,.15+.85*exp(-depth*.25))*inc;
  body=mix(body,uShal*inc*1.6+vec3(.05,.045,.03)*inc,(tr.g)*.55);
  // crests glow when the sun is behind them
  float back=pow(max(dot(-V,normalize(vec3(uSunD.x,0.,uSunD.z)+1e-4)),0.),4.);
  body+=uShal*uSunC*back*max(sw.x+.3*uP.x,0.)*.12;

  vec3 col=mix(body,refl,fr);
  float rough=mix(900.,160.,clamp(dist/700.,0.,1.));
  float sp=pow(max(dot(R,uSunD),0.),rough);
  col+=uSunC*min(sp*(rough*.02),40.)*(.3+fr*2.);

  // foam
  float fn=texture2D(tNoise,p*.35+uTime*.03).b*.6+texture2D(tNoise,p*.11-uTime*.02).g*.4;
  float lap=sin(uTime*1.1+fn*4.+vW.x*.2)*.5+.5;
  float foam=(1.-smoothstep(.0,.25+lap*.25,depth))*smoothstep(.35,.6,fn)*.7;
  float crest=texture2D(tW,p*sc*.045+vec2(.011,.007)*uTime).b*2.-1.;
  foam+=step(.5,uP.x)*smoothstep(.55,1.1,sw.x/max(uP.x,.01)*.6+crest*.8+(fn-.5)*1.2)*.6*(1.-smoothstep(100.,400.,dist));
  col=mix(col,vec3(.7)*(uAmb*.8+uSunC*(.1+lit*.3)),clamp(foam,0.,1.)*.75);
  float a=uOp<1.?mix(uOp,1.,fr):1.;
  gl_FragColor=vec4(col,a);
}`;

const _n = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3(), _t = new THREE.Vector3(), _l = new THREE.Vector3(), _m = new THREE.Matrix4(), _pl = new THREE.Plane(), _c = new THREE.Vector4(), _q = new THREE.Vector4(), _p = new THREE.Vector3();

export function water(o, L, sc) {
  const { y = 0, size = 6000, color = 0x0a2a30, shallow = 0x1a6a70, wave = 0.3, chop = 1, flow = [0, 0], x = 0, z = 0, w, d, opacity = 1, R } = o;
  const sea = wave > 0.5, mirror = !sea && R.q.mirror && R.floatOK;
  // the bed beneath, so that shallows show
  let bed = null; const bedBox = new THREE.Vector4();
  if (L.terrain && w && d) {
    const N = 128, M = Math.min(256, Math.max(64, Math.round(N * d / w))), data = new Uint16Array(N * M);
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) data[j * N + i] = THREE.DataUtils.toHalfFloat(Math.min(60, y - L.height(x - w / 2 + (i + 0.5) / N * w, z - d / 2 + (j + 0.5) / M * d)));
    bed = new THREE.DataTexture(data, N, M, THREE.RedFormat, THREE.HalfFloatType); bed.magFilter = bed.minFilter = THREE.LinearFilter; bed.needsUpdate = true;
    bedBox.set(x - w / 2, z - d / 2, w, d);
  }
  const deep = new THREE.Color(color), shal = new THREE.Color(shallow);
  // natural water is greener and darker than paint
  if (!o.keep) { deep.lerp(new THREE.Color(0x06201f), 0.55); shal.lerp(new THREE.Color(0x2f5a48), 0.6); }
  const u = {
    uTime: U.uTime, tNoise: { value: noiseTexture() }, tW: { value: waveTexture() }, tBed: { value: bed || noiseTexture() }, tRefl: { value: null }, tEnv: { value: null },
    uDeep: { value: deep }, uShal: { value: shal }, uSunD: { value: R.sunDir }, uSunC: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uZen: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() },
    uP: { value: new THREE.Vector4(wave, chop, flow[0], flow[1]) }, uOp: { value: opacity }, uHaze: { value: 0.2 }, uBed: { value: bedBox },
    uK: { value: new THREE.Vector4(sea ? 0.35 : wave > 0 ? 0.6 : 1, sea ? 0.4 : 0.1 + chop * 0.5, 1, sea ? 1.5 : 0.5) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, defines: mirror ? { MIRROR: 1 } : {}, transparent: opacity < 1, depthWrite: opacity >= 1,
    vertexShader: SWELL + `varying vec3 vW; varying vec4 vC; void main(){ vec4 w=modelMatrix*vec4(position,1.); float f=1.-smoothstep(200.,900.,length(w.xz-cameraPosition.xz)); w.y+=swell(w.xz).x*f; vW=w.xyz; vC=projectionMatrix*viewMatrix*w; gl_Position=vC; }`,
    fragmentShader: FRAG,
  });
  const seg = sea ? 192 : 1, g = new THREE.PlaneGeometry(w || size, d || size, seg, seg).rotateX(-Math.PI / 2);
  if (seg > 1) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = v => Math.sign(v) * (Math.abs(v) / (size / 2)) ** 2.5 * size / 2; p.setX(i, f(p.getX(i))); p.setZ(i, f(p.getZ(i))); } }
  const mesh = new THREE.Mesh(g, mat); mesh.position.set(x, y, z); mesh.userData.own = mesh.userData.ownMat = true; mesh.frustumCulled = false; mesh.userData.noBake = true;
  if (bed) mesh.userData.tex = bed;

  const light = () => {
    const { L: S, E } = R.env;
    const f = R.post.grade.uFog.value; u.uHor.value.copy(R.env.L.hor).multiplyScalar(R.post.grade.uSkyK.value.x); u.uHaze.value = Math.min(0.45, 0.12 + f.w * 150);
    u.uSunC.value.copy(R.sun.color).multiplyScalar(Math.min(R.sun.intensity, 6));
    u.tEnv.value = R.envRT.texture; u.uK.value.z = R.post.grade.uSkyK.value.x;
    const e = E ? E[2] : [S.zen.r, S.zen.g, S.zen.b]; u.uAmb.value.setRGB(e[0], e[1], e[2]).multiplyScalar(1.5);
  };
  light();
  mesh.onBeforeRender = light;

  if (mirror) {
    const rt = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType }), cam = new THREE.PerspectiveCamera();
    u.tRefl.value = rt.texture; let n = 0;
    mesh.userData.free = () => rt.dispose();
    // The world seen from beneath the surface, clipped at the waterline.
    R.mirror = () => {
      const c = R.cam; if (c.position.y < y + 0.05 || !mesh.visible) return;
      if (R.hold && n++ > 0 && rt.width > 16) return;
      const W = Math.max(64, Math.round(R.w * 0.5)), H = Math.max(64, Math.round(R.h * 0.5)); if (rt.width !== W || rt.height !== H) rt.setSize(W, H);
      _p.set(c.position.x, y, c.position.z);
      _v.subVectors(_p, c.position).reflect(_n).negate().add(_p);
      _m.extractRotation(c.matrixWorld); _l.set(0, 0, -1).applyMatrix4(_m).add(c.position);
      _t.subVectors(_p, _l).reflect(_n).negate().add(_p);
      cam.position.copy(_v); cam.up.set(0, 1, 0).applyMatrix4(_m).reflect(_n); cam.lookAt(_t);
      cam.near = c.near; cam.far = c.far; cam.updateMatrixWorld(); cam.projectionMatrix.copy(c.projectionMatrix);
      _pl.setFromNormalAndCoplanarPoint(_n, _p).applyMatrix4(cam.matrixWorldInverse); _c.set(_pl.normal.x, _pl.normal.y, _pl.normal.z, _pl.constant);
      const e = cam.projectionMatrix.elements;
      _q.set((Math.sign(_c.x) + e[8]) / e[0], (Math.sign(_c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); _c.multiplyScalar(2 / _c.dot(_q));
      e[2] = _c.x; e[6] = _c.y; e[10] = _c.z + 1 - 0.003; e[14] = _c.w;
      const hide = [mesh, R.sky.mesh, sc.hooks.grass, sc.fx?.root, ...(R.noMirror || [])].filter(h => h?.visible); for (const h of hide) h.visible = false;
      const r = R.r, au = r.shadowMap.autoUpdate; if (R.sun.shadow.map) r.shadowMap.autoUpdate = false;
      const prev = r.getRenderTarget(); r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(R.scene, cam); r.setRenderTarget(prev);
      r.shadowMap.autoUpdate = au; for (const h of hide) h.visible = true;
    };
    const free = mesh.userData.free; mesh.userData.free = () => { free(); R.mirror = null; };
  }
  return mesh;
}
