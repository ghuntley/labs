// Dust, glows, beams, sparks and live screens.
import * as THREE from './three.js';
import { COMMON } from './glsl.js';

const U = v => ({ value: v });
// additive light that leaves the alpha channel, which the lens pass reads, alone
const add = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

// Motes drifting through a box in front of the camera.
export class Dust {
  constructor(n = 600) {
    const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), s = new Float32Array(n);
    let a = 7; const r = () => (a = (a * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) { p.set([r(), r(), r()], i * 3); s[i] = r(); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 1));
    this.u = { uT: U(0), uC: U(new THREE.Vector3()), uBox: U(new THREE.Vector3(8, 5, 8)), uCol: U(new THREE.Color(1, 0.9, 0.8)), uK: U(0.5), uPx: U(500), uWind: U(new THREE.Vector3(0.05, -0.02, 0)), uSize: U(0.012) };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ ...add, uniforms: this.u,
      vertexShader: `attribute float seed; uniform float uT,uPx,uSize; uniform vec3 uC,uBox,uWind; varying float vA;
        void main(){ vec3 q=position+uWind*uT*(.5+seed)/uBox + vec3(sin(uT*.3+seed*40.),sin(uT*.23+seed*17.),cos(uT*.27+seed*29.))*.01;
          vec3 w=uC+(fract(q-uC/uBox)-.5)*uBox; vec4 mv=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*mv;
          float sz=uSize*(.5+seed)*uPx/max(-mv.z,.1); gl_PointSize=clamp(sz,1.,24.);
          vA=min(1.,sz)*(.4+.6*sin(uT*(.5+seed)+seed*90.)*.5+.3)*smoothstep(.2,1.,-mv.z); }`,
      fragmentShader: `uniform vec3 uCol; uniform float uK; varying float vA; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(uCol*uK*vA*(1.-smoothstep(0.,1.,d)),1.); }` }));
    this.points.frustumCulled = false; this.points.renderOrder = 5; this.n = n;
  }
  set({ col = [1, 0.9, 0.8], k = 0.4, wind = [0.05, -0.02, 0.02], size = 0.012, count = 1, box = 8 } = {}) {
    this.u.uCol.value.setRGB(...col); this.u.uK.value = k; this.u.uWind.value.set(...wind); this.u.uSize.value = size; this.u.uBox.value.set(box, box * 0.7, box);
    this.points.geometry.setDrawRange(0, Math.floor(this.n * Math.min(1, count))); this.points.visible = k > 0;
  }
}

const QUAD = new THREE.PlaneGeometry(1, 1);
export function glowSprite(col, r, k) {
  const m = new THREE.Mesh(QUAD, new THREE.ShaderMaterial({ ...add, uniforms: { uCol: U(new THREE.Color(...col)), uK: U(k), uR: U(r) },
    vertexShader: `uniform float uR; varying vec2 vU; void main(){ vU=uv*2.-1.; vec4 c=modelViewMatrix*vec4(0,0,0,1.); c.xy+=position.xy*2.*uR; c.z+=min(uR*.5,.5); gl_Position=projectionMatrix*c; }`,
    fragmentShader: `uniform vec3 uCol; uniform float uK; varying vec2 vU; void main(){ float d=max(1.-length(vU),0.); gl_FragColor=vec4(uCol*uK*(d*d*d*.6+pow(d,12.)),1.); }` }));
  m.frustumCulled = false; m.renderOrder = 6; return m;
}

// A camera-facing ribbon of light between two points.
export class Beam {
  constructor(col = [1, 0.9, 0.8], width = 0.01, fade = 0) {
    const g = new THREE.PlaneGeometry(1, 1, 1, 1); g.translate(0.5, 0, 0);
    this.u = { uA: U(new THREE.Vector3()), uB: U(new THREE.Vector3()), uW: U(width), uCol: U(new THREE.Color(...col)), uK: U(0), uF: U(fade) };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: `uniform vec3 uA,uB; uniform float uW; varying vec2 vU; void main(){ vU=vec2(position.x,position.y*2.); vec3 p=mix(uA,uB,position.x);
        vec3 s=normalize(cross(uB-uA,cameraPosition-p)); p+=s*position.y*2.*uW; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform vec3 uCol; uniform float uK, uF; varying vec2 vU; void main(){ float d=max(1.-abs(vU.y),0.); float f=uF>0.?(1.-smoothstep(1.-uF,1.,vU.x))*smoothstep(0.,.5,vU.x):1.; gl_FragColor=vec4(uCol*uK*(d*d*.5+pow(d,8.)*1.5)*smoothstep(0.,.05,vU.x)*f,1.); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.visible = false;
  }
  set(a, b, k) { this.u.uA.value.copy(a); this.u.uB.value.copy(b); this.u.uK.value = k; this.mesh.visible = k > 0.001; }
}

// A laser discharge: a white-hot core in a coloured sheath that shimmers and
// thins as it dies, with a flare where it strikes.
export class Bolt {
  constructor() {
    const g = new THREE.PlaneGeometry(1, 1, 24, 1); g.translate(0.5, 0, 0);
    this.u = { uA: U(new THREE.Vector3()), uB: U(new THREE.Vector3()), uW: U(0.09), uCol: U(new THREE.Color(1, 0.2, 0.08)), uK: U(0), uT: U(0), uLen: U(1) };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: `uniform vec3 uA,uB; uniform float uW,uK; varying vec2 vU; void main(){ vU=vec2(position.x,position.y*2.); vec3 p=mix(uA,uB,position.x);
        vec3 s=normalize(cross(uB-uA,cameraPosition-p)); p+=s*position.y*2.*uW*(.45+.55*uK); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform vec3 uCol; uniform float uK,uT,uLen; varying vec2 vU; ${COMMON}
        void main(){ float d=abs(vU.y), x=vU.x*uLen;
          float n=vnoise(vec2(x*9.-uT*60.,3.)), m=vnoise(vec2(x*2.5-uT*14.,7.));
          float core=exp(-d*d*260.), sheath=exp(-d*d*22.)*(.6+.8*n), haze=exp(-d*5.)*(1.-d)*(.4+.8*m);
          float ends=smoothstep(0.,.12,vU.x)*(1.-smoothstep(.97,1.,vU.x));
          vec3 c=mix(uCol,vec3(1.,.9,.85),.6)*core*5.*uK+uCol*(sheath*1.5+haze*.4);
          gl_FragColor=vec4(c*uK*ends,1.); }` }));
    this.flare = new THREE.Mesh(QUAD, new THREE.ShaderMaterial({ ...add, uniforms: this.u,
      vertexShader: `uniform vec3 uB; uniform float uK; varying vec2 vU; void main(){ vU=uv*2.-1.; vec4 c=viewMatrix*vec4(uB,1.); c.xy+=position.xy*2.*(.18+.22*uK); c.z+=.25; gl_Position=projectionMatrix*c; }`,
      fragmentShader: `uniform vec3 uCol; uniform float uK,uT; varying vec2 vU; ${COMMON}
        void main(){ float r=length(vU), a=atan(vU.y,vU.x+1e-5); float e=max(1.-r,0.);
          float rays=pow(vnoise(vec2(cos(a),sin(a))*3.+floor(uT*20.)),3.)*3.;
          float streak=exp(-abs(vU.y)*40.)*e*e;
          vec3 c=vec3(1.,.85,.7)*exp(-r*r*120.)*5.+uCol*(exp(-r*8.)*1.5+rays*exp(-r*5.)*.8+streak*1.)*e;
          gl_FragColor=vec4(c*uK,1.); }` }));
    this.group = new THREE.Group(); this.group.add(this.mesh, this.flare); this.group.visible = false;
    for (const m of this.group.children) { m.frustumCulled = false; m.renderOrder = 7; }
    this.t = 0; this.life = 0.3;
  }
  fire(a, b, col, life, flare = true) {
    this.u.uA.value.copy(a); this.u.uB.value.copy(b); this.u.uCol.value.setRGB(...col); this.u.uLen.value = a.distanceTo(b);
    this.flare.visible = flare; this.life = life; this.t = life; this.update(0);
  }
  update(dt) {
    this.t = Math.max(0, this.t - dt); this.group.visible = this.t > 0;
    const k = this.t / this.life; this.u.uK.value = k * k * (3 - 2 * k); this.u.uT.value += dt;
  }
}

// Short-lived sparks, drawn as streaks along their flight that cool as they fall.
export class Sparks {
  constructor(n = 240) {
    this.n = n; this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n).fill(1); this.i = 0;
    this.base = new Float32Array(n * 3); this.seed = 3; this.live = false;
    this.q = new Float32Array(n * 12); this.c = new Float32Array(n * 12);
    const g = new THREE.BufferGeometry(), idx = [];
    for (let i = 0; i < n; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    g.setIndex(idx);
    g.setAttribute('position', new THREE.BufferAttribute(this.q, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('col', new THREE.BufferAttribute(this.c, 3).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 col; varying vec3 vC; void main(){ vC=col; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec3 vC; void main(){ gl_FragColor=vec4(vC,1.); }` }));
    this.points.frustumCulled = false; this.points.renderOrder = 8; this.points.visible = false;
  }
  r() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647 - 0.5; }
  // `dir` biases the spray, usually back toward the shooter.
  burst(at, col = [1, 0.6, 0.3], n = 24, speed = 2.5, life = 0.6, dir) {
    for (let k = 0; k < n; k++) {
      const i = this.i = (this.i + 1) % this.n, s = speed * (0.4 + (this.r() + 0.5) * 1.3);
      this.p.set([at.x, at.y, at.z], i * 3);
      this.v.set([this.r() * s + (dir?.x || 0) * s * 0.15, this.r() * s + s * 0.25 + (dir?.y || 0) * s * 0.15, this.r() * s + (dir?.z || 0) * s * 0.15], i * 3);
      const g = 2 + (this.r() + 0.5) * 3; this.base.set(col.map(c => c * g), i * 3); this.life[i] = this.max[i] = life * (0.4 + this.r() + 0.5);
    }
    this.live = true;
  }
  update(dt, eye) {
    if (!this.live) return;
    let any = false;
    for (let i = 0; i < this.n; i++) {
      const o = i * 3, q = i * 12;
      if (this.life[i] <= 0) { this.q.fill(0, q, q + 12); continue; }
      any = true;
      this.life[i] -= dt; this.v[o + 1] -= 5 * dt;
      for (let k = 0; k < 3; k++) { this.v[o + k] *= Math.exp(-dt * 2.2); this.p[o + k] += this.v[o + k] * dt; }
      const f = Math.max(0, this.life[i] / this.max[i]);
      const x = this.p[o], y = this.p[o + 1], z = this.p[o + 2], vx = this.v[o], vy = this.v[o + 1], vz = this.v[o + 2];
      const ex = (eye?.x || 0) - x, ey = (eye?.y || 0) - y, ez = (eye?.z || 0) - z;
      let sx = vy * ez - vz * ey, sy = vz * ex - vx * ez, sz = vx * ey - vy * ex;
      const l = (Math.hypot(sx, sy, sz) || 1) / (0.0015 + 0.002 * f); sx /= l; sy /= l; sz /= l;
      const T = 0.03, tx = x - vx * T, ty = y - vy * T - 0.004, tz = z - vz * T;
      this.q.set([x + sx, y + sy, z + sz, x - sx, y - sy, z - sz, tx + sx * 0.3, ty + sy * 0.3, tz + sz * 0.3, tx - sx * 0.3, ty - sy * 0.3, tz - sz * 0.3], q);
      const hot = f * f, r = this.base[o] * f, g = this.base[o + 1] * hot + hot * hot * 0.8, b = this.base[o + 2] * hot * f + hot * hot * hot * 0.5;
      this.c.set([r, g, b, r, g, b, r * 0.1, 0, 0, r * 0.1, 0, 0], q);
    }
    this.live = this.points.visible = any;
    this.points.geometry.attributes.position.needsUpdate = true; this.points.geometry.attributes.col.needsUpdate = true;
  }
  clear() { this.life.fill(0); this.live = true; this.update(0); }
}

// In-world screens: test card static, a broadcast, or Mercer's hill.
export function screenMesh(s) {
  const u = { uT: U(0), uMode: U(s.id === 'empathy' ? 2 : 1), uK: U(1), tImg: U(null), uImg: U(0) };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), new THREE.ShaderMaterial({ uniforms: u,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `precision highp float; varying vec2 vUv; uniform float uT,uMode,uK,uImg; uniform sampler2D tImg; ${COMMON}
      void main(){ vec2 uv=vUv; vec2 c=uv-.5; uv=c*(1.+dot(c,c)*.15)+.5;
        float n=hash12(floor(uv*vec2(160.,120.))+floor(uT*24.));
        vec3 col;
        if(uMode<.5) col=vec3(.01);
        else if(uMode<1.5){ // variety show: sweeping colour bars and a spotlight
          float a=uT*.4; vec3 bg=mix(vec3(.9,.25,.1),vec3(.1,.4,.9),.5+.5*sin(a+uv.x*3.));
          bg=mix(bg,vec3(1.,.8,.2),step(.5,fract((uv.x+uv.y*.5)*6.+uT*.5))*.35);
          float spot=(1.-smoothstep(.0,.45,length((uv-vec2(.5+.2*sin(uT),.55))*vec2(1.3,1.))));
          col=bg*.35+spot*vec3(1.,.9,.7)*.6; col*=.6+.4*step(.12,uv.y);
          if(uImg>.5) col=mix(col*.5,texture2D(tImg,uv).rgb*1.4,texture2D(tImg,uv).a); }
        else if(uMode<2.5){ float h=.25+uv.x*.5+fbm(uv*6.)*.12; col=mix(vec3(.5,.36,.24),vec3(.16,.11,.08),step(uv.y,h))*(.7+.5*fbm(uv*14.+uT*.05));
          col+=vec3(.6,.45,.3)*(1.-smoothstep(0.,.2,length(uv-vec2(.7,.78)))); }
        else if(uMode<3.5){ col=vec3(n*.6); if(uImg>.5) col=texture2D(tImg,uv).rgb*1.3; }
        else { col=vec3(.1,.35,.4)*(.5+.5*n)+vec3(.2,.6,.6)*step(.96,fract(uv.y*8.-uT)); if(uImg>.5) col=texture2D(tImg,uv).rgb*vec3(.7,1.,1.1)*1.3; }
        col*=.82+.18*sin(uv.y*400.); col+=n*.04; col*=.94+.06*sin(uT*50.);
        col*=(1.-smoothstep(.35,.75,length(c)));
        gl_FragColor=vec4(col*uK*1.6,1.); }` }));
  m.position.set(...s.p); m.rotation.set(s.tilt || 0, s.yaw, 0, 'YXZ');
  m.translateZ(0.012); m.userData.id = s.id; m.renderOrder = 2;
  return m;
}
