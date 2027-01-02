// The one-off machinery of each place: roads, mirrors, cabins, orreries, the sun and more.
import * as THREE from './three.js';
import { V3, rnd, own, basic, additive, mirrorMat, makeDrop, nebula, points, shellMat, Swarm } from './props.js';
import { glowMat, cu, beamMaterial, paint, flipInside } from './scenery.js';
import { Mesher } from './shapes.js';
import { U, noiseTexture, patch } from './materials.js';
import { picture, cityView } from './paint.js';
import { craft, engines } from './space.js';
import { damp, lerp, rng, smooth } from '../util.js';

export const EXTRA_MODELS = { rocket: ['rocket'], wing: ['airliner'], escorts: ['jet'], ark: ['warship1'], ship: ['warship1', 'warship2', 'warship3'], lift: ['liftcar', 'station'], five: ['warship1', 'warship2', 'warship3'], lenses: ['lens'], assembly: ['floater'], group: ['floater'], scope: ['hubble'] };

const A = a => V3(a[0], a[1], a[2]);
const ring = (r, w = 0.01, n = 128) => new THREE.RingGeometry(r - w, r + w, n).rotateX(-Math.PI / 2);
const done = g => (g.m.done ?? g.progress);
const nDone = g => g.tasks.filter(t => t.done).length;

// Glowing segments.
function lines(parent, P, color, i = 1, a = 0.5) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: new THREE.Color(color).multiplyScalar(i), transparent: true, opacity: a, blending: THREE.AdditiveBlending, depthWrite: false }));
  l.userData.own = l.userData.ownMat = true; l.frustumCulled = false; parent.add(l); return l;
}
const sunMat = () => new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, tNoise: { value: noiseTexture() }, uK: { value: 1 } },
  vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vP=normalize(position); vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
  fragmentShader: `uniform float uTime,uK; uniform sampler2D tNoise; varying vec3 vN; varying vec3 vV; varying vec3 vP;
    float tri(vec3 p, float s){ vec3 w=abs(p); w/=w.x+w.y+w.z; vec2 o=vec2(uTime*.01,uTime*.006); return texture2D(tNoise,p.yz*s+o).r*w.x+texture2D(tNoise,p.zx*s-o).g*w.y+texture2D(tNoise,p.xy*s+o.yx).b*w.z; }
    void main(){ vec3 p=normalize(vP); float a=tri(p,.6), b=tri(p+a*.2,2.5), c=tri(p,7.); float f=clamp(dot(normalize(vN),normalize(vV)),0.,1.);
      float h=a*.5+b*.35+c*.25; vec3 col=mix(vec3(1.,.25,.03),vec3(1.,.75,.35),smoothstep(.35,.75,h)); col*=1.-smoothstep(.68,.75,a)*.7;
      gl_FragColor=vec4(col*(.35+1.6*pow(f,.5))*(.6+h)*uK*1.2,1.); }` });
function makeSun(parent, r) {
  const g = new THREE.Group(); parent.add(g);
  const core = own(new THREE.SphereGeometry(r, 64, 32), sunMat(), g);
  const corona = own(new THREE.SphereGeometry(r * 1.8, 48, 24), glowMat(`void main(){ float f=abs(dot(normalize(vN),normalize(vV))); float e=sqrt(max(1.-f*f,0.))*1.8; float n=texture2D(tNoise,vec2(vUv.x*8.,uTime*.01)).r; float a=exp(-max(e-1.,0.)*6.)*(1.-smoothstep(1.1,1.75,e)); gl_FragColor=vec4(uC*a*(.7+n*.6)*uA,1.); }`, cu(0xff8030, 1.1), { side: THREE.BackSide }), g, 5);
  g.userData.core = core; g.userData.corona = corona; return g;
}

const BUILD = {
  road(v, e) {
    const C = e.C, M = new Mesher(), d0 = -80, d1 = C.len + 120, n = Math.ceil((d1 - d0) / 5), w = C.w + 0.8;
    M.grid(4, n, (i, j) => { const d = lerp(d0, d1, j / n), o = lerp(-w, w, i / 4), x = C.x(d) + o; return [[x, C.y(d) + 0.08, -d], [0, 1, 0], [x / 5, d / 5], [500, 500, 500, 500]]; });
    const m = new THREE.Mesh(paint(M.build(), e.tint), v.M[e.mat]); m.userData.own = true; m.receiveShadow = true; v.root.add(m);
    if (e.lines) {
      const P = [];
      const strip = (o, a, b, hw) => { const q = (d, s) => [C.x(d) + o + s * hw, C.y(d) + 0.11, -d]; P.push(...q(a, -1), ...q(a, 1), ...q(b, 1), ...q(a, -1), ...q(b, 1), ...q(b, -1)); };
      for (let d = d0; d < d1; d += 5) { strip(-C.w + 0.4, d, d + 5, 0.08); strip(C.w - 0.4, d, d + 5, 0.08); if ((d / 5) % 3 === 0) strip(0, d, d + 5, 0.1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      own(g, basic(0xc8c0a8, 0.5, { side: THREE.DoubleSide }), v.root);
    }
  },

  mirror(v, e) {
    let o;
    if (e.shape === 'drop') { o = makeDrop(v.R, e.r, v.root, e.holo); o.rotation.y = e.holo ? 0.6 : e.yaw || 0; }
    else {
      o = new THREE.Group(); v.root.add(o);
      const geo = e.shape === 'cyl' ? new THREE.CapsuleGeometry(e.r, e.len, 16, 64).rotateZ(Math.PI / 2) : new THREE.SphereGeometry(e.r, 64, 32);
      const m = own(geo, mirrorMat(v.R), o); o.userData.u = m.material.uniforms; o.userData.mesh = m;
      if (e.shape === 'cyl') { // collars and the field that holds the antenna aloft
        const ringG = new THREE.TorusGeometry(e.r * 1.04, e.r * 0.05, 8, 64).rotateY(Math.PI / 2), dark = new THREE.MeshStandardMaterial({ color: 0x30343c, metalness: 0.8, roughness: 0.4 }), glow = basic(0x80c0ff, 2);
        const im = new THREE.InstancedMesh(ringG, dark, 13), im2 = new THREE.InstancedMesh(ringG, glow, 13), M = new THREE.Matrix4();
        for (let i = 0; i < 13; i++) { im.setMatrixAt(i, M.makeScale(4, 1, 1).setPosition((i - 6) * 90, 0, 0)); im2.setMatrixAt(i, M.makeScale(0.5, 1.06, 1.06).setPosition((i - 6) * 90, 0, 0)); }
        for (const q of [im, im2]) { q.userData.ownMat = true; q.frustumCulled = false; o.add(q); } im.userData.own = true;
      }
    }
    o.position.set(e.x, e.y, e.z); if (e.yaw) o.rotation.y = e.yaw;
    if (!e.holo && !v.mirrorAt) v.mirrorAt = e.shape === 'cyl' ? V3(e.x, e.y - e.r - 2, e.z) : o.position.clone();
    (v.mirrors ||= {})[e.id] = o;
    if (e.tag) { v.sc.tag(e, o); v.sc.show(e.tag, false); o.userData.grow = 0; }
    const t = v.g.task(e.id);
    return (dt, T) => {
      if (e.tag && o.parent.visible) { o.userData.grow = Math.min(1, o.userData.grow + dt * 0.8); o.scale.setScalar(Math.max(0.01, smooth(o.userData.grow))); }
      if (e.holo) o.rotation.y = T * 0.3;
      if (!e.shape) o.position.y = e.y + Math.sin(T * 0.8 + e.x) * e.r * 0.06;
      if (t && !e.shape) { const k = t.done ? 0 : t.k; if (k > 0 || t.done) v.glows.add(e.x, e.y, e.z, e.r * 1.5, t.done ? 0x80ffc0 : 0xffc060, t.done ? 0.4 : 1.5 * k, 1); }
    };
  },

  fish(v, e) {
    const geo = new THREE.SphereGeometry(0.5, 10, 6).scale(0.3, 0.4, 1.4), mat = new THREE.MeshStandardMaterial({ color: 0xc0d0e0, metalness: 1, roughness: 0.2 });
    const F = Array.from({ length: 8 }, (_, i) => { const m = new THREE.Mesh(geo, mat); if (!i) m.userData.own = m.userData.ownMat = true; v.root.add(m); return { m, x: e.x + rnd(8), z: e.z + rnd(10), ph: i * 0.7 }; });
    return (dt, T) => { for (const f of F) { const u = ((T * 0.6 + f.ph) % 2); f.m.visible = u < 1; if (u < 1) { f.m.position.set(f.x, e.y + Math.sin(u * Math.PI) * 3 - 0.5, f.z + u * 5); f.m.rotation.x = (u - 0.5) * 2; if (dt && Math.random() < dt * 4) v.fx.burst(f.m.position, { color: 0xc0d8ff, n: 4, speed: 2, size: 0.08, i: 2 }); } } };
  },

  picture(v, e) {
    const map = picture(e.kind), g = new THREE.Group(); g.position.set(e.x, e.y, e.z); g.rotation.y = e.ry; v.root.add(g);
    const mat = e.glow ? basic(0xffffff, e.glow, { map, transparent: e.kind === 'emblem' }) : patch(new THREE.MeshStandardMaterial({ map, roughness: 0.45, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.12 }), 'painting', { rough: 'roughnessFactor = .35 + .3*texture2D(uGrime, vMapUv*2.).r;' });
    own(new THREE.PlaneGeometry(e.w, e.h), mat, g);
    if (e.frame) {
      const t = Math.max(0.06, e.w * 0.05), gold = new THREE.MeshStandardMaterial({ color: 0xb08a40, metalness: 1, roughness: 0.35 });
      [[0, e.h / 2 + t / 2, e.w + t * 2, t], [0, -e.h / 2 - t / 2, e.w + t * 2, t], [-e.w / 2 - t / 2, 0, t, e.h], [e.w / 2 + t / 2, 0, t, e.h]].forEach(([x, y, w, h], i) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), gold); b.position.set(x, y, 0); b.userData.own = true; if (!i) b.userData.ownMat = true; g.add(b); });
    }
  },

  panel(v, e) {
    const m = own(new THREE.PlaneGeometry(e.w, e.h), glowMat(`uniform float uK; uniform vec2 uS;
      float h1(float n){ return fract(sin(n*91.3+uK*7.)*43758.5); }
      void main(){ vec2 p=vUv; vec2 q=(p-.5)*uS; float e=min(min(p.x,1.-p.x)*uS.x,min(p.y,1.-p.y)*uS.y);
        float a=.07+ (1.-smoothstep(.0,.025,e))*1.2; float k=mod(uK,5.);
        vec2 c=vec2(-uS.x*.2,0.); float r=length(q-c)/uS.y, an=atan(q.y-c.y,q.x-c.x);
        if(k<1.5){ a+=exp(-abs(r-.32)*80.)*.8+exp(-abs(r-.2)*80.)*.5+step(.9,fract(an*3.+uTime*.3))*step(abs(r-.38),.02);
          if(k>.5) a+=step(.97,h1(floor(q.x*30.)+floor(q.y*30.)*57.))*step(r,.3)*2.; else a+=exp(-abs(q.y-.1*sin(q.x*12.+uTime*4.))*60.)*step(r,.3); }
        else if(k<2.5){ float b=floor((q.x+uS.x*.5)*12.); a+=step(q.y+uS.y*.4,h1(b)*.5*(.7+.3*sin(uTime+b)))*step(.2,fract((q.x)*12.))*step(q.x,0.)*.6; }
        else if(k<3.5){ a+=exp(-abs(q.y-.15*sin(q.x*9.+uTime*3.)*sin(q.x*2.))*50.)*step(q.x,.1); }
        else { a+=step(abs(r-.3),.04)*step(fract(an/6.283+.5),fract(uTime*.1+.6))*1.2+exp(-abs(r-.15)*60.); }
        vec2 t=vec2(q.x-uS.x*.12,q.y); float row=floor(t.y*14.); a+=step(0.,t.x)*step(t.x,uS.x*.3*(.3+.7*h1(row)))*step(.5,fract(t.y*14.))*step(abs(t.y),uS.y*.38)*.5;
        a*=.85+.15*sin(p.y*300.+uTime*5.);
        gl_FragColor=vec4(uC*a*uA,1.); }`, { ...cu(e.color, v.L.id === 'ward' || v.L.id === 'sphere' ? 2.2 : 1.1), uK: { value: e.kind || 0 }, uS: { value: new THREE.Vector2(e.w, e.h) } }), v.root, 8);
    m.position.set(e.x, e.y, e.z); m.rotation.y = e.ry;
    (v.panels ||= []).push(m);
    const t = e.id && v.g.task(e.id);
    return (dt, T) => { m.position.y = e.y + Math.sin(T + e.x) * 0.03; if (t) m.material.uniforms.uA.value = (t.done ? 1.6 : 1) * (v.L.id === 'sphere' ? 2 : 1); if (v.g.fx.has('alert') && e.id === 'helm') m.material.uniforms.uC.value.set(0xff4030); };
  },

  dome(v, e) {
    const m = own(new THREE.CircleGeometry(e.r, 64).rotateX(Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, tNoise: { value: noiseTexture() } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform float uTime; uniform sampler2D tNoise; varying vec2 vUv; void main(){ vec2 p=vUv*2.-1.; float r=length(p); vec2 g=floor(p*60.); float h=fract(sin(dot(g,vec2(12.9,78.2)))*43758.5);
        float s=step(.93,h)*(1.-smoothstep(0.,.4,length(fract(p*60.)-.5))); float n=texture2D(tNoise,p*.5).r;
        vec3 c=mix(vec3(.05,.1,.25),vec3(.01,.02,.06),r)+vec3(.1,.12,.25)*n*n+s*3.+vec3(.8,.6,.3)*smoothstep(.95,.98,r); gl_FragColor=vec4(c,1.); }` }), v.root);
    m.position.set(e.x, e.y, e.z);
  },

  pools(v, e) {
    for (let i = 0; i < 5; i++) {
      const x = e.x + (i % 3) * 1.6 - 1.6 + (i > 2 ? 0.8 : 0), z = e.z + (i > 2 ? 1.5 : 0), y = v.L.ground(x, z) + 0.06;
      const m = own(new THREE.CircleGeometry(0.6, 24).rotateX(-Math.PI / 2), glowMat('void main(){ vec2 p=vUv*2.-1.; float r=length(p); float moon=1.-smoothstep(.1,.3,length(p-vec2(.15,.15))); float rip=.5+.5*sin(r*20.-uTime*2.); float e=1.-smoothstep(.6,1.,r); gl_FragColor=vec4(vec3(.04,.05,.1)+uC*(moon*1.2+rip*.03*(1.-r)),e*.9); }', cu(0xc8d8ff), { blending: THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -4 }), v.root);
      m.position.set(x, y, z);
    }
  },

  ice(v, e) {
    const mat = patch(new THREE.MeshStandardMaterial({ color: 0x8aa4c0, roughness: 0.15, metalness: 0.1 }), 'lakeice', {
      fhead: 'float crk, sn;',
      color: `vec2 q=vW.xz; float n=texture2D(uNoise,q*.05).r, n2=texture2D(uNoise,q*.4).g; crk=(1.-smoothstep(0.,.012,abs(texture2D(uNoise,q*.08).b-.5)))+(1.-smoothstep(0.,.01,abs(n2-.5)))*.5;
        sn=smoothstep(.5,.7,n+n2*.2); diffuseColor.rgb=mix(vec3(.12,.2,.3)*(.7+.6*n2),vec3(.75,.8,.9),clamp(sn+crk*.6,0.,1.));`,
      rough: 'roughnessFactor=mix(.08+texture2D(uGrime,vW.xz*.3).r*.2,.8,sn);', pre: 'gSSS=vec3(.3,.55,.8);' });
    const m = own(new THREE.PlaneGeometry(e.w, e.d).rotateX(-Math.PI / 2), mat, v.root); m.position.set(e.x, e.y, e.z); m.receiveShadow = true;
  },
  hole(v, e) {
    const g = new THREE.CircleGeometry(e.r, 20), p = g.attributes.position, r = rng(3);
    for (let i = 1; i < p.count; i++) { const k = r.range(0.75, 1.15); p.setXY(i, p.getX(i) * k, p.getY(i) * k); }
    const m = own(g.rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x02060c, roughness: 0.05, metalness: 0.5, polygonOffset: true, polygonOffsetFactor: -4 }), v.root); m.position.set(e.x, e.y + 0.01, e.z);
    const ice = new THREE.MeshStandardMaterial({ color: 0xa0b8d0, roughness: 0.3 }), geo = new THREE.BoxGeometry(0.5, 0.12, 0.4);
    for (let i = 0; i < 12; i++) { const s = new THREE.Mesh(geo, ice); if (!i) s.userData.own = s.userData.ownMat = true; const a = i / 12 * 6.283; s.position.set(e.x + Math.cos(a) * e.r, e.y + 0.05, e.z + Math.sin(a) * e.r); s.rotation.set(rnd(0.4), a, rnd(0.4)); v.root.add(s); }
  },

  rocket(v, e) {
    const o = craft(v, 'rocket', 1); o.position.set(e.x, e.y, e.z); let up = -1, y = 0, vel = 0;
    return (dt, T) => {
      if (up < 0 && v.g.fx.has('launch')) up = 0;
      const ch = v.g.m.charging ? v.g.m.val : 0;
      if (up < 0) { if (dt && Math.random() < dt * (4 + ch * 30)) v.fx.emit(e.x + rnd(6), 4, e.z + rnd(4), { soft: true, k: 1, color: 0xc0c4cc, a: 0.4, vx: rnd(6), vy: 2, vz: rnd(6), life: 4, s0: 4, s1: 12, drag: 0.5 }); return; }
      up += dt; vel += dt * 5; y += vel * dt; o.position.y = e.y + y; v.follow = V3(e.x, y + 30, e.z);
      for (const s of [-6.5, 6.5]) { v.glows.add(e.x + s, y + 2, e.z, 18, 0xffa040, 3); v.beams.add(e.x + s, y + 4, e.z, e.x + s, y - 40, e.z, 5, 0xff9030, 4, 1, 0.5); }
      if (dt) {
        v.fx.emit(e.x + rnd(5), y, e.z, { k: 2, color: 0xff9030, i: 2.5, vy: -30, life: 0.6, s0: 5, s1: 10 });
        for (let i = 0; i < 2; i++) v.fx.emit(e.x + rnd(5), Math.max(3, y - 10), e.z + rnd(5), { soft: true, k: 1, color: 0x6a6058, a: 0.5, vx: rnd(y < 60 ? 25 : 3), vy: 2, vz: rnd(y < 60 ? 25 : 3), life: 6, s0: 8, s1: 26, drag: 0.6, spin: 0.2 });
        if (Math.random() < dt * 8) v.R.flashLight(V3(e.x, y + 5, e.z + 10), 0xff9040, 2500, 300, 0.3);
        if (up < 5) v.trauma = Math.max(v.trauma, 0.35);
      }
    };
  },

  flares(v, e) {
    const r = rng(8), F = Array.from({ length: e.n }, (_, i) => ({ x: r.range(-500, 500), z: r.range(-900, -500), ph: i * 3.1, lean: r.range(-0.3, 0.3) }));
    return (dt, T) => { for (const f of F) { const u = ((T + f.ph * 2) % 14) / 14, y = -60 + u * u * 700, x = f.x + f.lean * y; v.glows.add(x, y, f.z, 14, 0xffb060, 5); v.beams.add(x, y, f.z, x - f.lean * 120, y - 120, f.z, 4, 0xff8030, 2, 0.7); } };
  },

  backdrop(v, e) {
    const g = new THREE.CylinderGeometry(30, 30, 30, 32, 1, true, Math.PI * 0.6, Math.PI * 0.8); g.scale(-1, 1, 1);
    const m = own(g, basic(0xffffff, 1.1, { map: cityView(), side: THREE.DoubleSide }), v.root); m.position.set(0, 2, 0);
  },

  lasers(v, e) {
    return (dt, T) => { for (let i = 0; i < 6; i++) { const x = e.x + (i - 2.5) * 12, a = Math.sin(T * (0.7 + i * 0.13) + i) * 0.6; v.beams.add(x, 2, e.z, x + Math.sin(a) * 200, 200, e.z - 60 + Math.cos(T + i) * 50, 0.6, i % 2 ? 0xff3020 : 0x40ff60, 3, 0.7); } };
  },

  fireworks(v) {
    let next = 0.3; const cols = [0xff5040, 0xffc040, 0x60c0ff, 0x80ff80, 0xff70d0];
    return dt => {
      if ((next -= dt) > 0) return; next = 0.6 + Math.random() * 1.2;
      const p = V3(rnd(60), 50 + Math.random() * 40, -90 - Math.random() * 60), c = cols[Math.floor(Math.random() * 5)];
      for (let i = 0; i < 70 * v.fx.k; i++) { const d = V3(rnd(), rnd(), rnd()).normalize().multiplyScalar(22); v.fx.emit(p.x, p.y, p.z, { color: c, i: 6, vx: d.x, vy: d.y, vz: d.z, drag: 1.5, grav: 4, life: 1.8, s0: 1.1, s1: 0.2 }); }
      v.fx.glowAt(p, c, 30, 0.4, 2); v.R.flashLight(V3(p.x * 0.3, 20, -20), c, 200, 80, 0.8);
      v.onSound?.('firework');
    };
  },

  cabin(v, e) {
    const g = new THREE.Group(); v.root.add(g);
    const u = { uOpen: { value: e.open ? 1 : 0 }, uTint: { value: new THREE.Color(1, 1, 1) } };
    const mat = patch(new THREE.MeshStandardMaterial({ color: e.dim ? 0x505868 : 0xc8ced6, roughness: 0.4, metalness: 0.1 }), 'cabin', {
      uniforms: u, fhead: 'uniform float uOpen; uniform vec3 uTint; float seam, lit, scr, rib;',
      color: `vec3 d=normalize(vW); float n=texture2D(uNoise,d.xy*.8+d.z*.5).r; if(n<uOpen*1.2-.1) discard;
        float lon=atan(d.z,d.x)/6.2832, lat=asin(clamp(d.y,-1.,1.))/3.1416;
        vec2 s=vec2(lon*32., lat*16.); s.x+=mod(floor(s.y),2.)*.5; vec2 id=floor(s), f=fract(s)-.5; vec2 af=abs(f);
        float h=fract(sin(dot(id,vec2(7.1,13.7)))*437.5);
        seam=smoothstep(.465,.485,max(af.x,af.y)); float inset=smoothstep(.36,.38,max(af.x,af.y))*(1.-smoothstep(.39,.41,max(af.x,af.y)));
        rib=1.-smoothstep(.02,.03,abs(abs(d.y)-.42)); float pole=smoothstep(.86,.88,abs(d.y));
        lit=(1.-smoothstep(.004,.008,abs(abs(d.y)-.46)))+(1.-smoothstep(.006,.01,abs(abs(d.y)-.86)));
        scr=step(.9,h)*step(abs(d.y),.4)*(1.-step(.3,max(af.x,af.y*1.4)))*(.4+.6*step(.5,fract(f.y*14.)))*step(f.x+.3,fract(h*91.+floor(f.y*14.)*.37)*.6);
        float eq=1.-smoothstep(.08,.09,abs(d.y));
        diffuseColor.rgb*=uTint*(1.-seam*.4-inset*.08)*(.94+.08*h)*(1.-rib*.5-pole*.4-eq*.2);
        lit+=eq*(1.-smoothstep(.0,.006,abs(d.y)))*step(.3,fract(lon*96.));`,
      rough: 'roughnessFactor=.35+seam*.4+rib*.1+texture2D(uGrime,vW.xy*.2+vW.z*.2).r*.2;',
      metal: 'metalnessFactor=.1+rib*.6;',
      out: 'outgoingLight+=vec3(.5,.75,1.)*(1.-smoothstep(0.,.08,n-(uOpen*1.2-.1)))*step(.01,uOpen)*3.; outgoingLight+=vec3(.45,.7,1.)*uTint*lit*1.6+vec3(.3,.65,1.)*uTint*scr*.9;' });
    const geo = new THREE.SphereGeometry(e.r, 64, 32); flipInside(geo);
    own(geo, mat, g);
    // structural rings and handholds
    const steel = new THREE.MeshStandardMaterial({ color: 0x6a727e, roughness: 0.35, metalness: 0.8 });
    [-0.42, 0.42].forEach((y, i) => { const t = new THREE.Mesh(new THREE.TorusGeometry(e.r * Math.sqrt(1 - y * y) - e.r * 0.01, e.r * 0.015, 8, 96).rotateX(Math.PI / 2), steel); t.position.y = y * e.r; t.userData.own = true; if (!i) t.userData.ownMat = true; g.add(t); });
    for (let i = 0; i < 6; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(e.r * 0.99, e.r * 0.008, 6, 48, Math.PI * 0.28).rotateZ(-Math.PI * 0.14), steel); t.rotation.y = i / 6 * Math.PI * 2; t.userData.own = true; g.add(t); }
    if (!e.open && !e.glass && e.r < 20 && v.g.mode !== 'eva') for (const [x, y, z, c, k] of [[-7, -2, 3, 0x60b0ff, 2], [6.5, 2.5, 4, 0x80e0c0, 0]]) BUILD.panel(v, { x, y, z, w: 2, h: 1.2, ry: Math.atan2(-x, -z), color: e.dim ? 0x806080 : c, kind: k });
    if (e.glass) {
      const gl = own(new THREE.CircleGeometry(Math.sqrt(e.r * e.r - 9), 48), glowMat(`void main(){ vec2 p=vUv*2.-1.; float r=length(p); vec2 h=abs(fract(p*6.)-.5); float f=1.-abs(dot(normalize(vN),normalize(vV)));
        gl_FragColor=vec4(uC*(.03+f*.3+smoothstep(.9,1.,r)*.8+smoothstep(.48,.5,max(h.x,h.y))*.05)*uA,1.); }`, cu(0x80c0ff, 1)), v.root, 8);
      gl.position.z = -3;
      const rim = own(new THREE.TorusGeometry(Math.sqrt(e.r * e.r - 9) - 0.1, 0.12, 8, 64), basic(0x80c0ff, 2), v.root); rim.position.z = -3;
    }
    let flood = null;
    return (dt, T) => {
      const fx = v.g.fx;
      if (fx.has('dissolve')) u.uOpen.value = Math.min(1, u.uOpen.value + dt * 0.4);
      g.visible = u.uOpen.value < 1;
      if (fx.has('alert') || fx.has('alarm')) u.uTint.value.setRGB(1, 0.55 + 0.3 * Math.sin(T * 5), 0.5 + 0.3 * Math.sin(T * 5));
      if (fx.has('flood')) {
        if (!flood) { flood = own(new THREE.CircleGeometry(e.r, 48).rotateX(-Math.PI / 2), glowMat('void main(){ float n=texture2D(tNoise,vUv*3.+uTime*.05).r; gl_FragColor=vec4(uC*(.3+n*.6)*uA,1.); }', cu(0x40a0ff, 0.8)), v.root, 8); flood.userData.y = -e.r; }
        flood.userData.y = Math.min(e.r * 0.3, flood.userData.y + dt * 2); const y = flood.userData.y; flood.position.y = y; flood.scale.setScalar(Math.sqrt(Math.max(0.01, 1 - (y / e.r) ** 2)));
      }
    };
  },

  assembly(v, e) {
    const r = rng(12), n = Math.round(900 * Math.max(0.4, v.R.q.density)), sw = new Swarm(v.root, v.K.floater, n), L = [];
    for (let i = 0; i < n; i++) {
      const d = V3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 0.6)).normalize().multiplyScalar(r.range(16, e.r - 3));
      if (Math.abs(d.x) < 8 && Math.abs(d.y) < 6) continue;
      L.push({ d, ph: r() * 6, c: [[0.5, 0.65, 1], [0.9, 0.7, 0.6], [0.6, 0.9, 0.75], [0.8, 0.8, 0.9], [0.7, 0.7, 1]][Math.floor((Math.atan2(d.y, d.x) + 3.2) / 1.3) % 5] });
    }
    return (dt, T) => {
      const sal = v.g.fx.has('salute');
      for (const q of L) { const y = q.d.y + Math.sin(T * 0.5 + q.ph) * 0.3; sw.add(q.d.x, y, q.d.z, Math.atan2(-q.d.x, -q.d.z), 0, 0, 1.3, ...q.c); if (sal && q.ph < 1) v.glows.add(q.d.x, y + 0.5, q.d.z, 0.8, 0x80c0ff, 2); }
      sw.done();
    };
  },

  wing(v) {
    const o = craft(v, 'airliner', 1.6, false); o.position.set(-20, -8, 2); o.rotation.y = Math.PI;
    return (dt, T) => { o.position.y = -8 + Math.sin(T * 0.5) * 0.2; if (Math.sin(T * 5) > 0.8) v.glows.add(2, o.position.y + 4, 6, 2, 0xff3020, 4); };
  },
  escorts(v, e) {
    const c = A(e.at), J = [0, 1, 2, 3].map(i => { const o = craft(v, 'jet', 1.5, false); o.rotation.y = Math.PI; return { o, p: c.clone().add(V3((i % 2) * 30 + i * 10, (i - 1.5) * 10, -i * 40)) }; });
    return (dt, T) => J.forEach(({ o, p }, i) => { o.position.copy(p); o.position.y += Math.sin(T + i) * 1.5; o.updateMatrixWorld(); engines(v, o, 0.6, 0xffa060, 0.8); v.beams.add(p.x, o.position.y, p.z + 15, p.x, o.position.y, p.z + 1500, 3, 0x8090b0, 0.5, 0.5); if (Math.sin(T * 6 + i) > 0.7) v.glows.add(p.x + 8, o.position.y, p.z, 3, i % 2 ? 0xff3020 : 0x30ff60, 4); });
  },

  orrery(v, e) {
    const g = new THREE.Group(); g.position.set(e.x, e.y, e.z); v.root.add(g);
    const flat = e.kind === 'spiral' || e.kind === 'snow', S = flat ? 1 : 1.2, r = rng(21);
    const sun = makeSun(g, 6 * S);
    const R = [12, 18, 25, 33, 46, 58].map(x => x * S), cols = [0xa09080, 0xd8b080, 0x4080ff, 0xd06030, 0xc8a080, 0xd8c890];
    const planets = R.map((rad, i) => {
      own(ring(rad, 0.12 * S), additive(0x60a0ff, 1, { opacity: 0.5, side: THREE.DoubleSide }), g);
      const p = own(new THREE.SphereGeometry((i > 3 ? 2.6 : 1.4) * S, 24, 16), new THREE.MeshStandardMaterial({ color: cols[i], roughness: 0.7, emissive: cols[i], emissiveIntensity: 0.35 }), g);
      return { p, rad, a: r() * 6.283, w: 0.6 / Math.sqrt(rad) };
    });
    const P = []; for (let i = 0; i < 1500; i++) { const a = r() * 6.283, d = (e.kind === 'truescale' ? r.range(90, 130) : r.range(37, 41)) * S; P.push(Math.cos(a) * d, r.range(-1, 1), Math.sin(a) * d); }
    points(g, P, { color: 0x90b0d0, size: 500, a: 1.2, max: 6 });
    if (e.kind === 'truescale') { const k = v.g.task('kuiper'); if (k) { const Q = []; for (let i = 0; i < 1500; i++) Q.push(k.x + r.range(-500, 500), k.y + r.range(-40, 40), k.z + r.range(-500, 500)); points(v.root, Q, { color: 0x90c0ff, size: 3000, a: 1.5, max: 6 }); } }
    if (!flat) g.rotation.x = 0.25;
    let spiral, charges;
    if (e.kind === 'spiral') {
      const Q = [], C = []; for (let i = 0; i < 5000; i++) { const u = r(), a = u * 11 + (i % 3) * 2.09 + r.range(-0.3, 0.3), d = 6 + u * 60; Q.push(Math.cos(a) * d, r.range(-1.5, 1.5), Math.sin(a) * d); C.push(1, 0.8 - u * 0.6, 0.4 - u * 0.35); }
      spiral = points(g, Q, { colors: C, size: 1500, a: 2, max: 16 });
    }
    if (e.kind === 'snow') {
      charges = [0, 1, 2].map(k => { const Q = []; for (let i = 0; i < 160; i++) { const a = (i / 160) * 6.283 * (k === 2 ? 1 : 0.6) + k * 2, d = 28 + k * 9 + (Math.sin(i * 0.7) * 0.5); Q.push(Math.cos(a) * d, 0, Math.sin(a) * d); } return points(g, Q, { color: 0xe0f0ff, size: 1400, a: 3, max: 10 }); });
    }
    let sp = 0;
    return (dt, T) => {
      const m = v.g.m;
      planets.forEach((q, i) => { let rad = q.rad, a = q.a + T * q.w; if (spiral && i === 0) { const t0 = v.g.tasks[0], k = t0.done ? 1 : t0.k; rad = lerp(q.rad, 4, k); a += k * 8; q.p.visible = k < 1; } q.p.position.set(Math.cos(a) * rad, 0, Math.sin(a) * rad); });
      v.glows.add(e.x, e.y, e.z, 22 * S, 0xffa040, 1.2);
      if (spiral) { const t1 = v.g.tasks[1]; sp = damp(sp, t1.done ? 1 : t1.k, 3, dt || 1); spiral.visible = sp > 0.01; spiral.scale.setScalar(Math.max(0.05, sp)); spiral.rotation.y = -T * 0.5; sun.scale.setScalar(1 + sp * 0.5); }
      if (charges) charges.forEach((c, i) => { const t = v.g.tasks[i]; c.visible = t.done || t === v.g.next; c.position.set(t.done ? 0 : m.cx * 15, 0, t.done ? 0 : -m.cy * 15); c.material.uniforms.uA.value = t.done ? 3 : 1.2; });
    };
  },
  ark(v, e) { const o = craft(v, 'warship1', 1.5, false); o.position.copy(A(e.at)); o.rotation.y = -1.2; o.updateMatrixWorld(); return (dt, T) => { o.rotation.z = T * 0.05; o.updateMatrixWorld(); engines(v, o, 0.6, 0x80b8ff, 3); }; },

  scope(v, e) {
    const o = craft(v, 'hubble', 1);
    return (dt) => { const m = v.g.m, k = v.g.next ? 1 : 0; o.rotation.set(damp(o.rotation.x, -0.2 + m.cy * 0.5 * k, 4, dt || 1), damp(o.rotation.y, Math.PI + m.cx * 0.6 * k, 4, dt || 1), 0, 'YXZ'); };
  },

  brush(v, e) {
    const c = A(e.at), r = rng(5), dir = V3(1, 0.15, 0.3).normalize(), side = V3().crossVectors(dir, V3(0, 0, 1)).normalize(), up = V3().crossVectors(dir, side);
    const L = []; for (let i = 0; i < 400; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 60; L.push({ p: c.clone().addScaledVector(side, Math.cos(a) * d).addScaledVector(up, Math.sin(a) * d).addScaledVector(dir, r.range(-30, 20)), l: r.range(30, 60) }); }
    if (e.probes) for (let i = 0; i < 10; i++) L.push({ p: c.clone().addScaledVector(side, r.range(-30, 30)).addScaledVector(up, r.range(-30, 30)).addScaledVector(dir, 110), l: 110, probe: true });
    nebula(v.root, Array.from({ length: 14 }, () => [c.x + r.range(-120, 120), c.y + r.range(-80, 80), c.z + r.range(-50, 50), r.range(80, 160), 1]), 0x6070a0, 0.12);
    const n = v.lite ? 150 : 300;
    return (dt, T) => {
      const k = 0.6 + nDone(v.g) * 0.4;
      L.forEach((q, i) => { if (i > n && !q.probe) return; const p = q.p; v.beams.add(p.x - dir.x * q.l, p.y - dir.y * q.l, p.z - dir.z * q.l, p.x, p.y, p.z, q.probe ? 0.7 : 0.3, q.probe ? 0xffb080 : 0xa0c0ff, (q.probe ? 1.6 : 0.7) * k, 0.8); });
      v.glows.add(c.x, c.y, c.z, 90, 0x6080c0, 0.3);
    };
  },

  chart(v) {
    const P = [], R = 900;
    for (let i = -2; i <= 2; i++) { const el = i * 0.35; for (let j = 0; j < 96; j++) for (const k of [j, j + 1]) { const a = k / 96 * 6.283; P.push(Math.cos(a) * Math.cos(el) * R, Math.sin(el) * R, Math.sin(a) * Math.cos(el) * R); } }
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; for (let j = 0; j < 24; j++) for (const k of [j, j + 1]) { const el = lerp(-1.2, 1.2, k / 24); P.push(Math.cos(a) * Math.cos(el) * R, Math.sin(el) * R, Math.sin(a) * Math.cos(el) * R); } }
    lines(v.root, P, 0x4080c0, 1, 0.18);
    const S = v.g.tasks.filter(t => t.a?.star);
    return () => { for (let i = 1; i < S.length; i++) if (S[i].done) v.beams.add(S[i - 1].x, S[i - 1].y, S[i - 1].z, S[i].x, S[i].y, S[i].z, 1.5, 0x60a0ff, 1.5, 0.6); };
  },

  spell(v) {
    const r = rng(187), base = Array.from({ length: 30 }, () => V3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).multiplyScalar(14));
    const cube = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(32, 32, 32)), new THREE.LineBasicMaterial({ color: 0x4080c0, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending }));
    cube.userData.own = cube.userData.ownMat = true; v.root.add(cube);
    const faces = [0, 1, 2].map(i => { const f = own(new THREE.PlaneGeometry(32, 32), glowMat('void main(){ vec2 g=abs(fract(vUv*8.)-.5); gl_FragColor=vec4(uC*(.04+smoothstep(.47,.5,max(g.x,g.y))*.3)*uA,1.); }', cu(0x4080ff, 0.8)), cube); if (i === 0) f.position.z = -16; if (i === 1) { f.position.x = -16; f.rotation.y = Math.PI / 2; } if (i === 2) { f.position.y = -16; f.rotation.x = -Math.PI / 2; } return f; });
    const q = V3();
    return (dt, T) => {
      const n = nDone(v.g), m = v.g.m; cube.rotation.set(0.35 + (v.g.next ? m.cy * 0.2 : 0), 0.6 + T * 0.05 + (v.g.next ? m.cx * 0.3 : 0), 0); cube.updateMatrixWorld();
      faces.forEach((f, i) => { f.material.uniforms.uA.value = i < n ? 1.4 : i === n ? 0.8 : 0.2; });
      base.forEach((b, i) => {
        q.copy(b).applyMatrix4(cube.matrixWorld); const mark = i === 7 && n >= 3;
        v.glows.add(q.x, q.y, q.z, mark ? 4 : 1.6, mark ? 0xff4030 : 0xc0d8ff, 3);
        if (mark) { v.glows.add(q.x, q.y, q.z, 4 + Math.sin(T * 4), 0xff4030, 3, 1); const o = q.clone(); for (const p of [V3(b.x, b.y, -16), V3(-16, b.y, b.z), V3(b.x, -16, b.z)]) { p.applyMatrix4(cube.matrixWorld); v.beams.add(o.x, o.y, o.z, p.x, p.y, p.z, 0.15, 0xff4030, 3); } }
      });
    };
  },

  ship(v, e) { const o = craft(v, 'warship' + e.m, e.s, false); o.position.set(e.x, e.y, e.z); o.rotation.y = e.yaw; o.updateMatrixWorld(); return () => engines(v, o, e.lit, 0x80b8ff, 3); },

  sun(v, e) { const s = makeSun(v.root, e.r); s.position.set(e.x, e.y, e.z); v.sun = s; v.sunR = e.r; return (dt, T) => { s.userData.core.rotation.y = T * 0.01; }; },
  broadcast(v, e) {
    const a = A(e.from), b = A(e.to); let pulse = -1; const shells = [];
    return (dt, T) => {
      const fx = v.g.fx, m = v.g.m;
      if (m.charging && !fx.has('beam')) v.glows.add(a.x, a.y, a.z, 10 + m.val * 30, 0x60c0ff, 3);
      if (fx.has('beam')) { v.beams.add(a.x, a.y, a.z, b.x, b.y, b.z, 6, 0x60c0ff, 4, 1, 0.05); v.beams.add(a.x, a.y, a.z, b.x, b.y, b.z, 2, 0xffffff, 5); v.glows.add(a.x, a.y, a.z, 30, 0x60c0ff, 4); }
      if (v.sun) v.sun.userData.core.material.uniforms.uK.value = 1 + (fx.has('beam') && m.charging ? m.val * 0.6 : 0) + (pulse >= 0 ? Math.max(0, 1 - pulse * 0.5) : 0);
      if (fx.has('pulse') && pulse < 0) pulse = 0;
      if (pulse >= 0) {
        pulse += dt;
        if (shells.length < 4 && pulse > shells.length * 0.8) { const s = own(new THREE.SphereGeometry(1, 48, 24), shellMat(0x80c0ff, 2), v.root, 9); s.position.copy(b); s.userData.t = 0; shells.push(s); }
        for (const s of shells) { s.userData.t += dt; const u = s.userData.t / 6; s.visible = u < 1; s.scale.setScalar(500 + u * 3000); s.material.uniforms.uA.value = 2.5 * (1 - u); }
      }
    };
  },

  blast(v, e) {
    const c = V3(e.x, e.y, e.z); let t = -1, dome, col, rocks;
    const r = rng(4);
    return (dt, T) => {
      const m = v.g.m;
      if (t < 0) {
        if (v.g.tasks[0]?.done || m.charging) v.glows.add(c.x, 20, c.z, 30 + (m.val || 0) * 60, 0xff6030, 2 + Math.sin(T * 8));
        if (!v.g.fx.has('quake')) return;
        t = 0;
        dome = own(new THREE.SphereGeometry(1, 48, 24, 0, 6.283, 0, Math.PI / 2), glowMat(`void main(){ float n=texture2D(tNoise,vUv*vec2(4.,2.)+vec2(0.,-uTime*.2)).r, n2=texture2D(tNoise,vUv*vec2(10.,5.)-uTime*.1).g; float f=abs(dot(normalize(vN),normalize(vV)));
          gl_FragColor=vec4(mix(vec3(1.,.3,.05),vec3(1.,.85,.6),n*f)*(n+n2*.5)*(.4+f)*uA,1.); }`, cu(0xffffff, 3), { side: THREE.FrontSide }), v.root, 9); dome.position.copy(c);
        col = own(new THREE.CylinderGeometry(1, 0.5, 1, 32, 1, true).translate(0, 0.5, 0), beamMaterial(0xffa060, 2), v.root, 9); col.position.copy(c);
        rocks = Array.from({ length: 80 }, () => ({ d: V3(r.range(-1, 1), r.range(0.8, 2.5), r.range(-1, 1)).multiplyScalar(120) }));
        v.fx.nova(V3(c.x, 40, c.z), 120, 0xffa040, true);
      }
      t += dt;
      const k = 1 - Math.exp(-t * 0.8);
      dome.scale.set(60 + k * 220, 40 + k * 160, 60 + k * 220); dome.material.uniforms.uA.value = 3 * Math.exp(-t * 0.25) + 0.3;
      col.scale.set(40 + k * 80, 100 + k * 900, 40 + k * 80); col.material.uniforms.uA.value = 2 * Math.exp(-t * 0.3);
      if (t < 4) v.trauma = Math.max(v.trauma, 0.8 * (1 - t / 4));
      for (const q of rocks) { const p = c.clone().addScaledVector(q.d, t); p.y -= 8 * t * t; if (p.y > 0) v.beams.add(p.x, p.y, p.z, p.x - q.d.x * 0.15, p.y - q.d.y * 0.15, p.z - q.d.z * 0.15, 3, 0xff9040, 3, Math.max(0, 1 - t / 12)); }
      if (dt && t < 8 && Math.random() < dt * 10) v.fx.emit(c.x + rnd(100), 20, c.z + rnd(100), { soft: true, k: 1, color: 0x6a5a50, a: 0.6, vx: rnd(60), vy: 30 + Math.random() * 60, vz: rnd(60), life: 6, s0: 50, s1: 150, drag: 0.4 });
    };
  },

  lift(v) {
    const o = craft(v, 'liftcar', 1), st = craft(v, 'station', 3, false); st.position.set(0, 600, 0); st.visible = false;
    const H = v.sc.hooks; let y = 0;
    return (dt, T) => {
      const m = v.g.m, k = done(v.g); y += dt * 60;
      o.position.x = damp(o.position.x, (m.val || 0) * 1.5, 4, dt || 1); o.rotation.z = (m.val || 0) * 0.05; o.rotation.y = T * 0.1;
      v.beams.add(0, -2000, 0, 0, 3000, 0, 0.08, 0xa0c0ff, 1.5, 0.5);
      for (let i = 0; i < 12; i++) { const yy = 300 - ((y + i * 50) % 600); v.glows.add(0, yy, 0, 1.5, 0x80c0ff, 2); }
      if (H.cloudsea) H.cloudsea.position.y = -200 - k * 1500;
      if (k > 0.5 && !v.g.fx.has('orbit')) { v.g.fx.add('orbit'); v.cue('orbit'); }
      st.visible = v.g.fx.has('orbit'); st.position.y = lerp(900, 220, smooth((k - 0.5) * 2)); st.rotation.y = T * 0.05;
    };
  },

  group(v, e) {
    const sw = new Swarm(v.root, v.K.floater, 30), r = rng(9), L = Array.from({ length: 30 }, (_, i) => [(i % 10) * 2.2 - 10, Math.floor(i / 10) * 2.6 - 2.6, r.range(-1, 1)]);
    return (dt, T) => { for (const [x, y, z] of L) sw.add(e.x + x, e.y + y, e.z + z, 0, 0, 0, 1.2); sw.done(); v.glows.add(e.x, e.y, e.z, 30, 0xffd8a0, v.g.fx.has('sunset') ? 0.1 : 0.5); };
  },

  neurons(v, e) {
    const r = rng(31), N = [], P = [], S = [];
    for (let i = 0; i < 260; i++) { const d = V3(r.range(-1, 1), r.range(-0.7, 0.7), r.range(-1, 1)); if (d.length() > 1) d.normalize(); N.push(d.multiplyScalar(e.r)); }
    const E = [];
    N.forEach((a, i) => { P.push(a.x, a.y, a.z); N.map((b, j) => [a.distanceToSquared(b), j]).sort((x, y) => x[0] - y[0]).slice(1, 4).forEach(([, j]) => { if (j > i) { const b = N[j]; S.push(a.x, a.y, a.z, b.x, b.y, b.z); E.push([a, b, r() * 10]); } }); });
    const Q = []; for (let i = 0; i < 4000 * Math.max(0.4, v.R.q.density); i++) { const d = V3(r.range(-1, 1), r.range(-0.7, 0.7), r.range(-1, 1)).multiplyScalar(e.r * 1.3); Q.push(d.x, d.y, d.z); }
    points(v.root, P, { color: 0x90c8ff, size: 900, a: 2.5, max: 40 }); points(v.root, Q, { color: 0x8090c0, size: 200, a: 1.2, max: 8 });
    const web = lines(v.root, S, 0x6080c0, 1, 0.25); let cas = -1; const o = V3(25, -5, -40);
    return (dt, T) => {
      if (cas < 0 && v.g.fx.has('cascade')) cas = 0; if (cas >= 0) cas += dt;
      web.material.opacity = 0.25 + (cas >= 0 ? 0.4 * Math.max(0, 1 - cas / 6) : 0);
      E.forEach(([a, b, ph], i) => {
        const hot = cas >= 0 && Math.abs(a.distanceTo(o) - cas * 30) < 20;
        if (!hot && i % 6) return;
        const u = (T * 0.8 + ph) % 1, u2 = Math.min(1, u + 0.3);
        v.beams.add(lerp(a.x, b.x, u), lerp(a.y, b.y, u), lerp(a.z, b.z, u), lerp(a.x, b.x, u2), lerp(a.y, b.y, u2), lerp(a.z, b.z, u2), hot ? 0.5 : 0.25, hot ? 0xffc080 : 0x80c0ff, 3);
      });
    };
  },

  nebula(v, e) {
    const r = rng(3); nebula(v.root, Array.from({ length: Math.round(e.n * Math.max(0.4, v.R.q.fx)) }, () => [r.range(-e.spread, e.spread) + 200, r.range(-300, 300), r.range(e.z1, e.z0), r.range(250, 500), r.range(0.5, 1)]), e.color, e.a * 1.5);
  },

  insight(v) {
    const r = rng(1871), S = Array.from({ length: 70 }, () => { const a = r.range(-1, 1), b = r.range(-0.5, 0.6), d = r.range(80, 200); return V3(Math.sin(a) * d, Math.sin(b) * d + 10, -Math.cos(a) * d); });
    const links = S.slice(0, 30).map((s, i) => [s, S[(i * 7 + 3) % 70]]); let out = 0;
    return (dt, T) => {
      const n = nDone(v.g); if (n >= 4) out += dt;
      S.forEach((s, i) => { const gone = n >= 4 && i % 5 && out > (i % 10) * 0.3; const big = n >= 3 && i % 9 === 0; if (!gone) v.glows.add(s.x, s.y, s.z, big ? 9 : 3.5, big ? 0xffa060 : 0xc0d8ff, 3); else if (out < (i % 10) * 0.3 + 0.4) v.glows.add(s.x, s.y, s.z, 20, 0xff6030, 4); });
      if (n >= 1 && n < 4) links.slice(0, n * 10).forEach(([a, b], i) => v.beams.add(a.x, a.y, a.z, b.x, b.y, b.z, 0.25, n >= 2 ? 0xff6050 : 0x6090ff, 2, 0.7, n >= 2 ? 0.2 : 0));
    };
  },

  lenses(v) {
    const L = Array.from({ length: 6 }, (_, i) => { const o = craft(v, 'lens', 1.6 - i * 0.12, false); o.position.z = -i * 90; return o; });
    return (dt, T) => {
      const m = v.g.m, t0 = v.g.tasks[0], off = t0.done ? 0 : 1;
      L.forEach((o, i) => { const s = i % 2 ? 1 : -1; o.position.x = damp(o.position.x, m.cx * 40 * s * off * (1 + i * 0.2), 5, dt || 1); o.position.y = damp(o.position.y, m.cy * 40 * s * off, 5, dt || 1); o.rotation.z = T * 0.05 * s; });
      if (t0.done) v.beams.add(0, 0, 40, 0, 0, -500, 3, 0x80c0ff, 2, 0.6, 0.1);
      if (v.g.tasks[1]?.done) { v.beams.add(-300, 100, -900, 400, -50, -1400, 4, 0xff5040, 3, 1, 0.05); v.glows.add(400, -50, -1400, 60, 0xff5040, 3, 1); }
    };
  },

  five(v, e) {
    const S = [[-60, -40, 60, 2], [-230, 40, -300, 2], [-90, -30, -420, 3], [110, 60, -380, 2], [240, -10, -260, 3]].map(([x, y, z, m], i) => { const o = craft(v, 'warship' + m, i ? 3.6 : 2.4, false); o.position.set(x, y, z); o.rotation.y = Math.PI - 0.5; o.updateMatrixWorld(); return o; });
    return (dt, T) => {
      const n = nDone(v.g), m = v.g.m;
      S.forEach((o, i) => {
        engines(v, o, 0.3, 0x80b8ff, 2.5); if (!i) return; const p = o.position, c = S[0].position;
        const red = e.lock ? (n || m.on) : n >= 3;
        if (e.lock) { const off = n ? 0 : 1; v.glows.add(p.x + m.cx * 80 * off, p.y + m.cy * 80 * off, p.z, 70, red ? 0xff3020 : 0xffc060, 1.1, 3); }
        if (!e.lock && n >= 1) v.glows.add(p.x, p.y, p.z, 70, n >= 3 ? 0xff3020 : 0x60a0ff, 0.9, 3);
        if (red || n >= 4) v.beams.add(c.x, c.y, c.z, p.x, p.y, p.z, 1.2, 0xff3020, 2.5, 0.8, 0.1);
        if (!e.lock && n >= 4) { const q = S[1 + (i % 4)].position; v.beams.add(p.x, p.y, p.z, q.x, q.y, q.z, 1, 0xff3020, 2, 0.6, 0.1); }
      });
    };
  },
};

export const BASE_BUILD = { ...BUILD };
export const defineExtras = map => Object.assign(BUILD, map);
export function buildExtras(v) {
  const out = [];
  for (const e of v.sc.hooks.later || []) { const f = BUILD[e.k]?.(v, e); if (f) out.push(f); }
  return out;
}
export const EXTRA_KINDS = Object.keys(BUILD);
