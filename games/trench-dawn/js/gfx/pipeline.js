// Shadow map, planar reflection, HDR target, bloom and the final grade.
import * as THREE from 'three';
import { depthMaterial } from './shade.js';

const FSV = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export class Pipeline {
  constructor(canvas, U, quality) {
    this.U = U; this.q = quality;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: !!canvas.dataset.keep });
    r.autoClear = true;
    r.toneMapping = THREE.NoToneMapping;
    this.hdr = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    this.type = this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const ss = quality > 1 ? 2048 : 1024;
    this.shadowRT = new THREE.WebGLRenderTarget(ss, ss, { depthBuffer: true });
    this.shadowRT.depthTexture = new THREE.DepthTexture(ss, ss, THREE.UnsignedIntType);
    this.shadowCam = new THREE.OrthographicCamera(-26, 26, 26, -26, 1, 140);
    this.depthMat = depthMaterial();
    U.uShadow.value = this.shadowRT.depthTexture;

    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.qScene = new THREE.Scene(); this.qScene.add(this.quad);
    this.qCam = new THREE.Camera();
    const sm = (f, u) => new THREE.ShaderMaterial({ vertexShader: FSV, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false });
    this.bright = sm(`uniform sampler2D t; uniform vec2 px; varying vec2 vUv;
      void main(){ vec3 c = vec3(0.0);
        for (int i=0;i<4;i++){ vec2 o = vec2(i==0||i==2?-1.0:1.0, i<2?-1.0:1.0); c += min(texture2D(t, vUv+o*px).rgb, vec3(30.0)); }
        c *= 0.25; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(0.5, 1.6, l), 1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.blur = sm(`uniform sampler2D t; uniform vec2 dir; varying vec2 vUv;
      void main(){ vec3 c = texture2D(t, vUv).rgb*0.227;
        c += (texture2D(t, vUv+dir*1.385).rgb + texture2D(t, vUv-dir*1.385).rgb)*0.316;
        c += (texture2D(t, vUv+dir*3.231).rgb + texture2D(t, vUv-dir*3.231).rgb)*0.070;
        gl_FragColor = vec4(c, 1.0); }`, { t: { value: null }, dir: { value: new THREE.Vector2() } });
    this.grade = sm(GRADE, {
      t: { value: null }, b1: { value: null }, b2: { value: null }, uNoise: U.uNoise,
      uRes: { value: new THREE.Vector2(1, 1) }, uT: { value: 0 }, uExposure: { value: 1 },
      uMask: { value: 0 }, uBreath: { value: 0 }, uFear: { value: 0 }, uHurt: { value: 0 }, uFade: { value: 0 },
      uGasT: { value: 0 }, uDawn: { value: 0 }, uBloom: { value: 1 }, uGrain: { value: 1 }, uDesat: { value: 0.25 }, uBlur: { value: 0 },
      uFadeCol: { value: new THREE.Color(0, 0, 0) }, uDaze: { value: 0 },
    });
    this.G = this.grade.uniforms;
    this.reflCam = new THREE.PerspectiveCamera();
    this.clip = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)];
  }

  setSize(w, h, scale) {
    this.w = Math.max(2, Math.round(w * scale)); this.h = Math.max(2, Math.round(h * scale));
    this.r.setPixelRatio(1);
    this.r.setSize(this.w, this.h, false);
    for (const t of this.targets ?? []) t.dispose();
    const mk = (d, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, this.w / d | 0), Math.max(2, this.h / d | 0), { type: this.type, depthBuffer: false, ...o });
    this.rt = mk(1, { depthBuffer: true, samples: this.q > 1 ? 4 : 0 });
    this.b = [mk(4), mk(4), mk(8), mk(8)];
    this.reflRT = mk(this.q > 1 ? 2 : 3, { depthBuffer: true });
    this.targets = [this.rt, ...this.b, this.reflRT];
    this.G.uRes.value.set(this.w, this.h);
  }

  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.qScene, this.qCam); }

  shadow(scene, dir, focus) {
    const c = this.shadowCam;
    c.position.copy(focus).addScaledVector(dir, 70);
    c.up.set(0, 1, 0); if (Math.abs(dir.y) > 0.99) c.up.set(0, 0, -1);
    c.lookAt(focus); c.updateMatrixWorld();
    this.U.uShadowMat.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    const hidden = [];
    scene.traverse(o => { if (o.userData.noShadow && o.visible) { o.visible = false; hidden.push(o); } });
    scene.overrideMaterial = this.depthMat;
    this.U.uShadow.value = null;
    this.r.setRenderTarget(this.shadowRT); this.r.render(scene, c);
    this.U.uShadow.value = this.shadowRT.depthTexture;
    scene.overrideMaterial = null;
    for (const o of hidden) o.visible = true;
  }

  reflect(scene, cam, water, y) {
    const rc = this.reflCam;
    const p = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld);
    const look = new THREE.Vector3(0, 0, -1).transformDirection(cam.matrixWorld).add(p);
    const up = new THREE.Vector3(0, 1, 0).transformDirection(cam.matrixWorld);
    rc.position.set(p.x, 2 * y - p.y, p.z);
    rc.up.set(up.x, -up.y, up.z);
    rc.lookAt(look.x, 2 * y - look.y, look.z);
    rc.updateMatrixWorld();
    rc.projectionMatrix.copy(cam.projectionMatrix);
    water.u.uReflMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(rc.projectionMatrix).multiply(rc.matrixWorldInverse);
    // Oblique near plane so nothing under the surface is mirrored.
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y + 0.02).applyMatrix4(rc.matrixWorldInverse);
    const cp = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = rc.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    cp.multiplyScalar(2 / cp.dot(q));
    e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w;
    rc.projectionMatrixInverse.copy(rc.projectionMatrix).invert();
    const hidden = [];
    for (const o of scene.children) if ((o === water.mesh || o.userData.noRefl) && o.visible) { o.visible = false; hidden.push(o); }
    water.u.uRefl.value = null;
    this.r.setRenderTarget(this.reflRT); this.r.render(scene, rc);
    for (const o of hidden) o.visible = true;
    water.u.uRefl.value = this.reflRT.texture;
  }

  render(scene, cam) {
    this.r.setRenderTarget(this.rt);
    this.r.render(scene, cam);
    const [a, b, c, d] = this.b;
    if (this.q > 0) {
      this.bright.uniforms.t.value = this.rt.texture; this.bright.uniforms.px.value.set(1 / this.w, 1 / this.h);
      this.pass(this.bright, a);
      const bl = (src, dst, x, y) => { this.blur.uniforms.t.value = src.texture; this.blur.uniforms.dir.value.set(x / src.width, y / src.height); this.pass(this.blur, dst); };
      bl(a, b, 1, 0); bl(b, a, 0, 1);
      bl(a, c, 1.5, 0); bl(c, d, 0, 1.5); bl(d, c, 2.5, 0); bl(c, d, 0, 2.5);
    }
    this.G.t.value = this.rt.texture; this.G.b1.value = a.texture; this.G.b2.value = d.texture;
    this.G.uBloom.value = this.q > 0 ? 1 : 0;
    this.pass(this.grade, null);
  }
}

const GRADE = /* glsl */`
uniform sampler2D t, b1, b2, uNoise;
uniform vec2 uRes; uniform float uT, uExposure, uMask, uBreath, uFear, uHurt, uFade, uGasT, uDawn, uBloom, uGrain, uDesat, uBlur, uDaze;
uniform vec3 uFadeCol;
varying vec2 vUv;
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
void main(){
  vec2 uv = vUv;
  float asp = uRes.x/uRes.y;
  vec2 c = (uv-0.5)*vec2(asp,1.0);
  // Respirator eyepieces.
  float lens = 1.0, rimD = 0.0;
  if (uMask > 0.001) {
    float sep = min(0.36, asp*0.24), rad = mix(1.6, min(0.47, asp*0.36), uMask);
    vec2 cc = c - vec2(0.0, (1.0-uMask)*-0.3);
    float d1 = length(cc-vec2(-sep,0.02)), d2 = length(cc-vec2(sep,0.02));
    float k = 0.12; float hh = clamp(0.5+0.5*(d2-d1)/k,0.0,1.0); float d = mix(d2,d1,hh)-k*hh*(1.0-hh);
    rimD = d - rad;
    lens = 1.0 - smoothstep(-0.05, 0.0, rimD);
    vec2 ctr = (d1<d2? vec2(-sep,0.02): vec2(sep,0.02));
    vec2 o = cc-ctr; float rr = length(o)/rad;
    uv -= o/vec2(asp,1.0) * rr*rr*0.12*uMask;
  }
  if (uDaze > 0.001) uv += vec2(sin(uv.y*9.0+uT*2.0), cos(uv.x*7.0+uT*1.7))*0.004*uDaze;
  vec2 off = (uv-0.5);
  float ca = (0.0015 + uFear*0.004 + uDaze*0.006) ;
  vec3 col;
  col.r = texture2D(t, uv + off*ca).r; col.g = texture2D(t, uv).g; col.b = texture2D(t, uv - off*ca).b;
  float fogging = 0.0;
  if (uMask > 0.001) {
    float n = texture2D(uNoise, c*0.8+vec2(0.0,uT*0.01)).r;
    fogging = uMask * clamp(smoothstep(-0.28, 0.0, rimD)*0.8 + (uBreath*0.4)*((1.0-smoothstep(-0.5,0.1,c.y))+n*0.5) + 0.12*n, 0.0, 1.0);
  }
  float soft = max(max(uBlur, fogging), uDaze*0.6);
  if (soft > 0.01) {
    vec3 acc = col; float R = soft*0.012;
    for (int i=0;i<8;i++){ float a=float(i)*2.4; float rr=sqrt((float(i)+0.5)/8.0)*R; acc += texture2D(t, uv+vec2(cos(a)/asp,sin(a))*rr).rgb; }
    col = acc/9.0;
  }
  if (uBloom > 0.0) col += texture2D(b1, uv).rgb*0.35 + texture2D(b2, uv).rgb*0.55;
  col *= uExposure;
  col = aces(col);
  float l = dot(col, vec3(0.2126,0.7152,0.0722));
  col = mix(col, vec3(l), clamp(uDesat + uFear*0.35, 0.0, 1.0));
  // Split tone: cold shadows, faintly warm lights.
  col = mix(col, col*vec3(0.92,1.0,1.08), (1.0-l)*(1.0-uDawn*0.7));
  col += vec3(0.004,0.006,0.010)*(1.0-l);
  col = pow(col, vec3(1.0/2.2));
  col = mix(col, col*col*(3.0-2.0*col), 0.45);
  // Gas tint creeps at the edges.
  float vr = length(c*vec2(0.85,1.1));
  float gn = texture2D(uNoise, c*0.6+vec2(uT*0.02,0.0)).r;
  col = mix(col, vec3(0.42,0.42,0.22)*(0.4+l), uGasT*smoothstep(0.35,1.0,vr+gn*0.3)*0.45);
  float vig = 1.0 - smoothstep(0.25, 1.15 - uFear*0.3, vr);
  col *= mix(0.45 - uFear*0.2, 1.0, vig);
  col = mix(col, vec3(0.28,0.02,0.01), uHurt*smoothstep(0.3,1.0,vr)*0.85);
  if (uMask > 0.001) {
    col = mix(col, col*vec3(0.93,0.98,0.88)+vec3(0.03,0.033,0.03), fogging*0.6);
    col *= 1.0 - 0.5*smoothstep(-0.12,0.0,rimD)*uMask;
    float edge = (1.0-smoothstep(0.0,0.03,abs(rimD-0.012)))*uMask;
    vec3 rubber = vec3(0.025,0.024,0.02) + vec3(0.05,0.05,0.045)*edge*(0.5+0.5*sin(atan(c.y,c.x)*3.0)) ;
    rubber += texture2D(uNoise, c*2.0).g*0.015;
    col = mix(rubber, col, lens);
  }
  float gr = h12(uv*uRes + fract(uT*7.13)*100.0) - 0.5;
  col += gr*0.045*uGrain*(1.0-l*0.5);
  col = mix(col, uFadeCol, uFade);
  gl_FragColor = vec4(col, 1.0);
}`;
