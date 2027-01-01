// Particles, bolts, slashes, ground telegraphs and lingering marks.
import * as THREE from 'three';
import { canvasTex, radialTex, U } from './paint.js';
import { height } from '../world.js';
import { T } from '../tuning.js';

const R = () => Math.random(), rr = (a, b) => a + R() * (b - a);
const _c = new THREE.Color(), _v = new THREE.Vector3(), _s = new THREE.Vector3();

class Particles {
  constructor(scene, max, additive) {
    this.max = max; this.n = 0; this.list = [];
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.c = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.v = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iP', this.a); g.setAttribute('iC', this.c); g.setAttribute('iV', this.v);
    g.instanceCount = 0; this.g = g;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `attribute vec4 iP; attribute vec4 iC; attribute vec4 iV; varying vec4 vC; varying vec2 vU; varying float vK;
        void main(){ vC=iC; vU=position.xy; vK=iV.w; vec4 mv=viewMatrix*vec4(iP.xyz,1.);
          vec2 q=position.xy;
          if(iV.w>0.5&&iV.w<1.5){ vec3 vv=(viewMatrix*vec4(iV.xyz,0.)).xyz; vec2 d=normalize(vv.xy+1e-5); float L=1.+length(vv.xy)*0.12; q=d*position.x*L*2.+vec2(-d.y,d.x)*position.y*0.6; }
          else { float a=iV.x; q=mat2(cos(a),sin(a),-sin(a),cos(a))*q; }
          vC.a*=smoothstep(0.8,3.5,-mv.z); mv.xy+=q*min(iP.w,-mv.z*0.35+0.2); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying vec4 vC; varying vec2 vU; varying float vK;
        void main(){ float d=length(vU); if(d>1.)discard; float a;
          ${additive ? `if(vK>1.5&&vK<2.5){ a=max(0.,1.-abs(vU.x)*5.)*max(0.,1.-abs(vU.y))+max(0.,1.-abs(vU.y)*5.)*max(0.,1.-abs(vU.x)); a+=smoothstep(.5,0.,d); }
            else if(vK>2.5){ a=smoothstep(.5,.9,d)*smoothstep(1.,.9,d); }
            else a=pow(max(1.-d,0.),1.8);
            gl_FragColor=vec4(max(vC.rgb*a*vC.a,0.),1.);
#ifdef TONE_MAPPING
gl_FragColor.rgb=pow(max(gl_FragColor.rgb,0.),vec3(.6))*1.1;
#endif
`
          : `if(vK>1.5){ a=smoothstep(1.,.1,d)*0.55; } else { a=smoothstep(1.,.7,d); }
            vec3 c=vC.rgb*(vK>1.5?1.:(0.65+0.6*smoothstep(.6,-.4,vU.x-vU.y*-1.)));
            gl_FragColor=vec4(c,a*vC.a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
`} }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 12 : 11;
    scene.add(this.mesh);
  }
  add(o) { if (this.list.length < this.max) { o.t = 0; this.list.push(o); } return o; }
  update(dt) {
    const A = this.a.array, Cc = this.c.array, V = this.v.array; let n = 0;
    const L = this.list;
    for (let i = 0; i < L.length; i++) {
      const p = L[i]; p.t += dt;
      if (p.t >= p.life) { L[i] = L[L.length - 1]; L.pop(); i--; continue; }
      if (p.home) { const h = p.home, k = Math.min(1, (p.t / p.life) ** 2 + dt * 2); const pull = Math.min(1, k * dt * 15), dr = Math.exp(-dt * 5); p.x += (h.x - p.x) * pull + (p.vx * dt); p.y += (h.y + 1.3 - p.y) * pull + p.vy * dt; p.z += (h.z - p.z) * pull + p.vz * dt; p.vx *= dr; p.vy *= dr; p.vz *= dr; if (p.t / p.life > 0.7) { const f = Math.min(1, dt * 18); p.x += (h.x - p.x) * f; p.y += (h.y + 1.3 - p.y) * f; p.z += (h.z - p.z) * f; } }
      else {
        const dr = Math.exp(-(p.drag || 0) * dt);
        p.vx *= dr; p.vy = p.vy * dr - (p.g || 0) * dt; p.vz *= dr;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.floor !== undefined && p.y < p.floor) { p.y = p.floor; p.vy *= -0.3; p.vx *= 0.5; p.vz *= 0.5; }
      }
      const u = p.t / p.life, j = n * 4;
      A[j] = p.x; A[j + 1] = p.y; A[j + 2] = p.z; A[j + 3] = p.s + ((p.s1 ?? 0) - p.s) * u;
      Cc[j] = p.r; Cc[j + 1] = p.gr; Cc[j + 2] = p.b; Cc[j + 3] = (p.a ?? 1) * (p.fadeIn ? Math.sin(u * Math.PI) : 1 - u * u);
      if (p.k === 1) { V[j] = p.vx; V[j + 1] = p.vy; V[j + 2] = p.vz; } else { V[j] = (p.rot || 0) + (p.vr || 0) * p.t; V[j + 1] = V[j + 2] = 0; }
      V[j + 3] = p.k || 0; n++;
    }
    this.g.instanceCount = n;
    for (const a of [this.a, this.c, this.v]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
  }
}

const SHAPE_ID = { circle: 0, pool: 0, soak: 4, cone: 1, ring: 2, line: 3 };
const teleMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  uniforms: { uShape: { value: 0 }, uP: { value: 0 }, uR: { value: new THREE.Vector2() }, uCol: { value: new THREE.Color() }, uTime: U.uTime, uLive: { value: 0 }, uA: { value: 1 } },
  vertexShader: `varying vec2 vL; void main(){ vL=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform int uShape; uniform float uP,uTime,uLive,uA; uniform vec2 uR; uniform vec3 uCol; varying vec2 vL;
  void main(){
    float d=length(vL), edge, fill; vec2 q=vL;
    if(uShape==3){ // line: x across, y along
      float ex=uR.x-abs(q.x), ey=min(q.y,uR.y-q.y); edge=min(ex,ey); fill=q.y/uR.y; }
    else if(uShape==1){ float a=abs(atan(q.x,q.y)); edge=min(uR.x-d,(uR.y-a)*d); fill=d/uR.x; }
    else if(uShape==2){ edge=min(uR.x-d,d-uR.y); fill=(d-uR.y)/(uR.x-uR.y); }
    else { edge=uR.x-d; fill=d/uR.x; }
    if(edge<0.)discard;
    float rim=smoothstep(.28,0.,edge), inner=smoothstep(1.4,0.,edge)*.3;
    float a; vec3 c=uCol;
    if(uLive>.5){ float w=.5+.5*sin(d*5.-uTime*5.+sin(atan(q.x,q.y)*6.+uTime)*1.5); a=(.3+.2*w+rim*.6)*uA; c*=1.+w*.5; }
    else {
      float f=step(fill,uP), front=smoothstep(.06,0.,abs(fill-uP));
      float pat = uShape==4 ? .5+.5*sin(d*4.-uTime*-6.) : uShape==3 ? step(.5,fract(q.y*.5-abs(q.x)*.4-uTime*1.5)) : step(.5,fract((q.x+q.y)*.7+uTime*.5));
      if(uShape==2) pat=step(.5,fract(atan(q.x,q.y)*8.+d*.3-uTime));
      a=.10+f*(.13+.09*pat)+rim*.85+inner*.6+front*.6; c=mix(c,vec3(1.,.85,.7),front*.4+rim*.2)*1.1;
    }
    gl_FragColor=vec4(c,clamp(a,0.,.95)*uA);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
});

export class FX {
  constructor(scene) {
    this.scene = scene;
    this.glow = new Particles(scene, T.maxParticles, true);
    this.solid = new Particles(scene, 700, false);
    this.items = []; this.teles = new Map(); this.decals = [];
    this.soft = radialTex([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,0)']]);
    this.ringTex = canvasTex(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 30, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.75, 'rgba(255,255,255,.25)'); g.addColorStop(0.9, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
    this.runeTex = canvasTex(256, 256, (x) => {
      x.translate(128, 128); x.strokeStyle = x.fillStyle = '#fff'; x.shadowColor = '#fff'; x.shadowBlur = 6;
      for (const [r, w] of [[120, 4], [108, 1.5], [78, 3], [40, 2]]) { x.lineWidth = w; x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); }
      x.lineWidth = 2.5; for (let k = 0; k < 2; k++) { x.beginPath(); for (let i = 0; i <= 3; i++) { const a = i * 2.0944 + k * 1.0472; x.lineTo(Math.cos(a) * 108, Math.sin(a) * 108); } x.stroke(); }
      for (let i = 0; i < 24; i++) { x.save(); x.rotate(i * 0.2618); x.translate(0, -93); x.beginPath(); x.moveTo(-4, -7); x.lineTo(4, (i % 3) * 3 - 3); x.lineTo(-3, 7); if (i % 2) x.lineTo(5, 6); x.stroke(); x.restore(); }
    });
    this.slashTex = canvasTex(128, 64, (x) => { const im = x.createImageData(128, 64); for (let j = 0; j < 64; j++) for (let i = 0; i < 128; i++) { const u = i / 127, w = 1 - j / 63; // w=1 outer edge
        const width = 0.15 + 0.85 * u, d = (1 - w) / width; let a = d > 1 ? 0 : (1 - d) ** 1.6 * u ** 1.3; a *= Math.min(1, (1 - u) * 14) * Math.min(1, (1 - w) * 12 + 0.2); a *= 0.8 + 0.2 * Math.sin(j * 1.7);
        const k = (j * 128 + i) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = 255; im.data[k + 3] = Math.min(255, a * 300); } x.putImageData(im, 0, 0); });
    this.beamTex = canvasTex(8, 128, (x) => { const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,1)'); x.fillStyle = g; x.fillRect(0, 0, 8, 128); });
    this.splatTex = [0, 1, 2].map((v) => canvasTex(128, 128, (x) => { x.fillStyle = '#fff'; x.beginPath(); x.arc(64, 64, 26, 0, 7); x.fill(); for (let i = 0; i < 16; i++) { const a = R() * 6.28, d = rr(15, 52), r = rr(3, 12) * (1.2 - d / 70); x.beginPath(); x.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, r, 0, 7); x.fill(); x.lineWidth = r; x.strokeStyle = '#fff'; x.beginPath(); x.moveTo(64, 64); x.lineTo(64 + Math.cos(a) * d * 0.8, 64 + Math.sin(a) * d * 0.8); x.stroke(); } }));
    this.plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.beamGeo = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0);
    this.slashGeo = (() => { const g = new THREE.RingGeometry(0.45, 1, 24, 1, 0, 3.6); const uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < p.count; i++) { let a = Math.atan2(p.getY(i), p.getX(i)); if (a < -0.01) a += Math.PI * 2; uv.setXY(i, a / 3.6, (Math.hypot(p.getX(i), p.getY(i)) - 0.45) / 0.55); } return g; })();
    this.light = new THREE.PointLight(0xff3040, 0, 16, 2); scene.add(this.light);
    this.lightK = 0; this.density = 1;
  }
  clear() { this.glow.list.length = 0; this.solid.list.length = 0; for (const i of this.items) this.kill(i); this.items = []; for (const t of this.teles.values()) this.dropTele(t); this.teles.clear(); for (const d of this.decals) { d.removeFromParent(); d.material.dispose(); } this.decals = []; }

  p(sys, x, y, z, color, o) { _c.set(color); const k = sys === this.glow ? (o.k2 ?? 2.2) * 0.75 : o.k2 ?? 1; return sys.add({ x, y, z, vx: 0, vy: 0, vz: 0, life: 0.6, s: 0.3, r: _c.r * k, gr: _c.g * k, b: _c.b * k, ...o }); }
  burst(x, y, z, color, n = 12, o = {}) {
    n = Math.ceil(n * this.density);
    const sp = o.speed ?? 6;
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, e = rr(-0.3, 1.2), v = sp * rr(0.35, 1.1);
      this.p(this.glow, x + rr(-1, 1) * (o.spread || 0), y + rr(-1, 1) * (o.spread || 0), z + rr(-1, 1) * (o.spread || 0), color, {
        vx: Math.cos(a) * Math.cos(e) * v + (o.dx || 0) * sp, vy: Math.sin(e) * v + (o.up || 0), vz: Math.sin(a) * Math.cos(e) * v + (o.dz || 0) * sp,
        life: (o.life ?? 0.45) * rr(0.6, 1.3), s: (o.size ?? 0.16) * rr(0.6, 1.4), s1: 0, drag: o.drag ?? 3.5, g: o.g ?? 4, k: o.k ?? 1, k2: o.k2 });
    }
  }
  blood(x, y, z, dx, dz, n = 10, floor, color = 0xb0102a) {
    n = Math.ceil(n * this.density);
    for (let i = 0; i < n; i++) { const v = rr(2, 8); this.p(this.solid, x, y, z, i % 3 ? color : 0xe02040, { vx: dx * v + rr(-3, 3), vy: rr(1, 7), vz: dz * v + rr(-3, 3), g: 20, life: rr(0.4, 0.8), s: rr(0.06, 0.15), s1: 0.03, floor, k: 1 }); }
  }
  smoke(x, y, z, color, n = 6, o = {}) {
    for (let i = 0; i < Math.ceil(n * this.density); i++) { const a = R() * 6.283, v = (o.speed ?? 2) * rr(0.4, 1); this.p(this.solid, x + Math.cos(a) * (o.r || 0.3), y, z + Math.sin(a) * (o.r || 0.3), color, { vx: Math.cos(a) * v, vy: rr(0.3, 1.2) * (o.up ?? 1), vz: Math.sin(a) * v, drag: 2.5, life: (o.life ?? 0.7) * rr(0.7, 1.3), s: (o.size ?? 0.4) * 0.6, s1: (o.size ?? 0.4) * 1.5, a: o.a ?? 0.6, k: 2, rot: R() * 6 }); }
  }
  flash(x, y, z, color, size = 1.5, life = 0.18) { this.p(this.glow, x, y, z, color, { s: size, s1: size * 1.4, life, k2: 1.6 }); this.p(this.glow, x, y, z, 0xffffff, { s: size * 0.9, s1: size * 0.3, life: life * 0.8, k: 2, rot: R() * 3, k2: 1.5 }); }
  motes(x, y, z, color, n, r = 1, o = {}) { for (let i = 0; i < Math.ceil(n * this.density); i++) { const a = R() * 6.283, d = Math.sqrt(R()) * r; this.p(this.glow, x + Math.cos(a) * d, y + R() * (o.h ?? 0.5), z + Math.sin(a) * d, color, { vy: (o.up ?? 2) * rr(0.5, 1.4), vx: -Math.sin(a) * (o.swirl || 0), vz: Math.cos(a) * (o.swirl || 0), life: (o.life ?? 1) * rr(0.6, 1.3), s: (o.size ?? 0.14) * rr(0.6, 1.4), s1: 0, k: o.k ?? 0, fadeIn: true, drag: o.drag || 0 }); } }
  drain(from, to, color, n = 14) { for (let i = 0; i < n; i++) this.p(this.glow, from.x, from.y + 1.3, from.z, color, { vx: rr(-7, 7), vy: rr(-2, 8), vz: rr(-7, 7), home: to, life: rr(0.45, 0.8), s: 0.2, s1: 0.1 }); }
  flare(x, y, z, color, k = 30) { this.light.position.set(x, y, z); this.light.color.set(color); this.lightK = Math.max(this.lightK, Math.min(k, 200) * 0.35); }

  // ---- transient meshes
  mat(map, color, k = 2, o = {}) { return new THREE.MeshBasicMaterial({ map, color: new THREE.Color(color).multiplyScalar(k * 0.7), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false, ...o }); }
  add(obj, life, fn, extra) { this.scene.add(obj); const it = { obj, life, t: 0, fn, ...extra }; this.items.push(it); fn(0, it, 0); return it; }
  kill(it) { it.obj.removeFromParent(); it.obj.traverse((o) => { if (o.material) o.material.dispose(); if (o.userData.own) o.geometry.dispose(); }); }
  ring(x, y, z, color, r0, r1, life = 0.45, k = 2) {
    const m = new THREE.Mesh(this.plane, this.mat(this.ringTex, color, k * 0.6)); m.position.set(x, y + 0.15, z); m.renderOrder = 10;
    return this.add(m, life, (u) => { const e = 1 - (1 - u) ** 3; m.scale.setScalar(2 * (r0 + (r1 - r0) * e)); m.material.opacity = 1 - u; });
  }
  rune(x, y, z, color, r, life = 0.8, follow) {
    const m = new THREE.Mesh(this.plane, this.mat(this.runeTex, color, 1.0)); m.position.set(x, y + 0.12, z); m.renderOrder = 10;
    return this.add(m, life, (u, it, dt) => { if (follow) m.position.set(follow.x, follow.y + 0.12, follow.z); m.rotation.y += dt * 2.5; m.scale.setScalar(r * 2 * (0.6 + 0.4 * Math.min(1, u * 5))); m.material.opacity = Math.min(1, u * 6) * (1 - u * u); });
  }
  pillar(x, y, z, color, r = 1, h = 8, life = 0.8, k = 1.6, shell = 1) {
    const m = new THREE.Mesh(this.beamGeo, this.beamMat(color, k, shell)); m.position.set(x, y, z); m.renderOrder = 12;
    return this.add(m, life, (u) => { const e = 1 - (1 - u) ** 3, w = r * (1 - u * 0.5) * (0.5 + e * 0.5); m.scale.set(w, h * (0.3 + e * 0.7), w); m.material.uniforms.uA.value = (1 - u) ** 1.5; });
  }
  // A soft column of light: bright at the core, fading to the silhouette and the top.
  // Varyings are clamped: multisampling extrapolates them past triangle edges, and pow() of a negative is NaN.
  beamMat(color, k = 1.5, shell = 0) {
    return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uC: { value: new THREE.Color(color).multiplyScalar(k * 0.4) }, uA: { value: 1 }, uS: { value: shell }, uTime: U.uTime },
      vertexShader: `varying float vF; varying vec2 vU; void main(){ vU=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vF=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform vec3 uC; uniform float uA,uS,uTime; varying float vF; varying vec2 vU; void main(){ float F=clamp(vF,0.,1.), Y=clamp(vU.y,0.,1.); float s=.72+.28*sin(vU.x*75.398+sin(vU.x*31.416)*3.+uTime*2.); float core=pow(F,3.), rim=pow(1.-F,1.5)*smoothstep(0.,.35,F)*1.6; float a=mix(core,rim,uS)*pow(1.-Y,2.2)*smoothstep(0.,.03,Y)*s; gl_FragColor=vec4(max(uC*a*uA,0.),1.);
#ifdef TONE_MAPPING
gl_FragColor.rgb=pow(max(gl_FragColor.rgb,0.),vec3(.6))*1.1;
#endif
}` });
  }
  slash(x, y, z, yaw, color, size = 1.8, roll = 0, life = 0.22, dir = 1) {
    const g = new THREE.Group(), m = new THREE.Mesh(this.slashGeo, this.mat(this.slashTex, color, 2.6));
    g.position.set(x, y, z); g.rotation.set(0, yaw, roll, 'YXZ');
    const inner = new THREE.Group(); inner.rotation.x = -Math.PI / 2; inner.add(m); g.add(inner); inner.scale.set(dir, 1, 1);
    m.renderOrder = 12;
    return this.add(g, life, (u) => { m.rotation.z = 4.712 - 3.6 - 0.9 + (1 - (1 - u) ** 3) * 1.8 + 1.2; m.scale.setScalar(size * (0.8 + u * 0.35)); m.material.opacity = 1 - u * u; });
  }
  bolt(from, to, color, o = {}) {
    const a = new THREE.Vector3(from.x, from.y, from.z), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.soft, color: new THREE.Color(color).multiplyScalar(3), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
    const size = o.size ?? 1.1; s.scale.setScalar(size * 1.8);
    const d = Math.hypot(to.x - a.x, to.z - a.z), life = o.life ?? Math.max(0.08, Math.min(0.32, d / 70));
    const end = new THREE.Vector3(), arc = o.arc ?? 0.6;
    return this.add(s, life, (u) => {
      end.set(to.x, to.y + (o.ty ?? 1.3), to.z); s.position.lerpVectors(a, end, u); s.position.y += Math.sin(u * Math.PI) * arc; s.scale.setScalar(size * (1.8 - u * 0.6));
      for (let i = 0; i < 2; i++) this.p(this.glow, s.position.x, s.position.y, s.position.z, color, { vx: rr(-1, 1), vy: rr(-1, 1), vz: rr(-1, 1), life: 0.3, s: size * 0.4, s1: 0 });
    }, { done: o.done });
  }
  beam(from, to, color, life = 0.4, w = 0.25) {
    const g = new THREE.CylinderGeometry(w, w, 1, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
    const m = new THREE.Mesh(g, this.mat(null, color, 1.6, { opacity: 0.7 })); m.userData.own = true;
    return this.add(m, life, (u) => { m.position.set(from.x, from.y + 1.4, from.z); _v.set(to.x, to.y + 1.3, to.z); m.lookAt(_v); const k = 1 - u; m.scale.set(k, k, m.position.distanceTo(_v)); });
  }
  spikes(x, y, z, r, color, n = 9) {
    const g = new THREE.Group(); g.position.set(x, y, z);
    const geo = this.spikeGeo ||= (() => { const g = new THREE.ConeGeometry(0.3, 1, 5, 2).translate(0, 0.5, 0).toNonIndexed(); g.computeVertexNormals(); const P = g.attributes.position, N = g.attributes.normal, c = []; for (let i = 0; i < P.count; i++) { const v = (0.35 + P.getY(i) * 1.3) * (0.6 + 0.5 * Math.max(0, N.getX(i) * 0.7 + N.getZ(i) * 0.7 + 0.3)); c.push(v, v, v); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; })();
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.5), vertexColors: true, transparent: true });
    const list = [];
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(geo, mat), a = R() * 6.28, d = Math.sqrt(R()) * r; m.position.set(Math.cos(a) * d, -0.2, Math.sin(a) * d); m.rotation.set(Math.sin(a) * 0.5 * (d / r + 0.2), 0, -Math.cos(a) * 0.5 * (d / r + 0.2)); m.userData.h = rr(1.2, 3); g.add(m); list.push(m); }
    return this.add(g, 0.7, (u) => { const e = u < 0.15 ? u / 0.15 : 1 - Math.max(0, u - 0.5) * 2; for (const m of list) m.scale.set(m.userData.h * 0.55, Math.max(0.01, m.userData.h * e), m.userData.h * 0.55); });
  }
  decal(x, z, size, color = 0x4a0610) {
    if (!T.on.decals) return;
    const m = new THREE.Mesh(this.plane, new THREE.MeshBasicMaterial({ map: this.splatTex[(R() * 3) | 0], color, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    const e = 0.8, hx = height(x + e, z) - height(x - e, z), hz = height(x, z + e) - height(x, z - e);
    m.position.set(x, height(x, z) + 0.1, z);
    m.quaternion.setFromUnitVectors(_s.set(0, 1, 0), _v.set(-hx / (2 * e), 1, -hz / (2 * e)).normalize()); m.rotateY(R() * 6.28);
    m.scale.setScalar(size); m.renderOrder = 2; this.scene.add(m); this.decals.push(m);
    if (this.decals.length > T.maxDecals) { const d = this.decals.shift(); d.removeFromParent(); d.material.dispose(); }
  }

  // ---- telegraphs conform to the ground
  tele(t) {
    const line = t.shape === 'line', ext = line ? Math.max(t.r, t.r2) : t.r, N = Math.min(28, Math.ceil(ext * 1.2));
    const pos = [], uv = [], idx = [], cs = Math.cos(t.yaw), sn = Math.sin(t.yaw);
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const lx = line ? (i / N * 2 - 1) * t.r : (i / N * 2 - 1) * t.r, lz = line ? (j / N) * t.r2 : (j / N * 2 - 1) * t.r;
      // local +z along forward (sin, cos); local x along (cos, -sin)
      const wx = t.x + lx * cs + lz * sn, wz = t.z - lx * sn + lz * cs;
      pos.push(wx, Math.max(height(wx, wz), -0.5) + 0.14, wz); uv.push(lx, lz);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(g, teleMat()), u = m.material.uniforms;
    u.uShape.value = SHAPE_ID[t.shape]; u.uR.value.set(t.r, t.r2);
    u.uCol.value.set(t.shape === 'soak' ? 0xffb020 : t.kind === 'pool' ? 0x70e020 : t.kind === 'ring' ? 0xc040ff : 0xff1830);
    m.renderOrder = 5; m.frustumCulled = false; this.scene.add(m);
    return m;
  }
  dropTele(m) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); }
  syncTeles(list, now) {
    const seen = new Set();
    for (const t of list) {
      seen.add(t.id);
      let m = this.teles.get(t.id); if (!m) { m = this.tele(t); this.teles.set(t.id, m); }
      const age = now - t.start, u = m.material.uniforms;
      u.uP.value = Math.min(1, age / t.dur);
      if (age >= t.dur) { u.uLive.value = 1; u.uA.value = t.shape === 'pool' ? Math.min(1, (t.dur + 6 - age)) * 0.8 : Math.max(0, 1 - (age - t.dur) * 3); }
    }
    for (const [id, m] of this.teles) if (!seen.has(id)) { this.dropTele(m); this.teles.delete(id); }
  }

  update(dt) {
    this.glow.update(dt); this.solid.update(dt);
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i]; it.t += dt;
      if (it.t >= it.life || it.stop) { this.items.splice(i, 1); if (!it.stop) { it.fn(1, it, 0); it.done?.(); } this.kill(it); }
      else it.fn(it.t / it.life, it, dt);
    }
    this.lightK *= Math.exp(-dt * 7); this.light.intensity = this.lightK;
  }
}
