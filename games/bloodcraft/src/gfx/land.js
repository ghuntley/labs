// Terrain, sky, water, grass and the batched static scenery.
import * as THREE from 'three';
import { Kit, col } from './kit.js';
import { painted, U } from './paint.js';
import { model } from './scenery.js';
import { height, props, fbm, noise, areaWeights, WATER_Y } from '../world.js';
import { roadDist, openness, ARENA, CAMPS, rng, clamp } from '../realm.js';

const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const PAL = [ // [grass a, grass b, dirt]
  [0x4a5a34, 0x6e6a3a, 0x7a6458], // town
  [0x4a4a2a, 0x7a5a2a, 0x6e5444], // wood
  [0x2c4034, 0x4a5a3a, 0x4a4640], // fen
  [0x3e4048, 0x5c5862, 0x6e645e], // reach
  [0x2e2834, 0x463a4a, 0x55485a], // sanctum
  [0x2a4a40, 0x4a7a58, 0x5a5a50], // hollow
].map((p) => p.map(col));
const BASE = [col(0x55502e), col(0x7a5a34), col(0x6e5444)], CLIFF = col(0x4a4050), CLIFF2 = col(0x6a5a66);

export function groundColor(x, z, y, slope, out) {
  const n = fbm(x * 0.08, z * 0.08), n2 = noise(x * 0.5, z * 0.5);
  const w = areaWeights(x, z);
  out.c.copy(BASE[0]).lerp(BASE[1], sm(0.35, 0.65, n)); out.d.copy(BASE[2]);
  for (let i = 0; i < 6; i++) if (w[i] > 0.01) { _t.copy(PAL[i][0]).lerp(PAL[i][1], sm(0.35, 0.65, n)); out.c.lerp(_t, w[i]); out.d.lerp(PAL[i][2], w[i]); }
  const rd = roadDist(x, z) + (n2 - 0.5) * 1.6 + (n - 0.5) * 2;
  let road = 1 - sm(1.8, 3.6, rd);
  const plaza = 1 - sm(15, 19, Math.hypot(x - 8, z - 96) + (n - 0.5) * 5);
  let camp = 0; for (const c of CAMPS) camp = Math.max(camp, 1 - sm(4, 9, Math.hypot(x - c.x, z - c.z) + (n2 - 0.5) * 2));
  out.c.lerp(out.d, Math.max(road, camp * 0.8, plaza));
  if (y < WATER_Y + 0.25) out.c.lerp(_t.set(0x1e2420), sm(WATER_Y + 0.25, WATER_Y - 0.4, y));
  const st = sm(0.55, 1.0, slope);
  out.c.lerp(_t.copy(CLIFF).lerp(CLIFF2, n), st);
  out.c.multiplyScalar(0.85 + n2 * 0.3);
  out.steep = st; out.cobble = Math.max(plaza, road * w[0] * 0.9, road * w[4]);
  out.road = Math.max(road, plaza, camp);
  return out;
}
const _t = new THREE.Color();

export function buildTerrain(scene, q) {
  const gc = { c: new THREE.Color(), d: new THREE.Color() };
  const mat = painted('ground', { cheap: q === 'low' });
  const make = (x0, z0, size, n, skip) => {
    const pos = [], colr = [], fx = [], idx = [], H = [];
    const st = size / n;
    for (let j = -1; j <= n + 1; j++) for (let i = -1; i <= n + 1; i++) H.push(height(x0 + i * st, z0 + j * st));
    const at = (i, j) => H[(j + 1) * (n + 3) + i + 1];
    const nor = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const x = x0 + i * st, z = z0 + j * st; let y = at(i, j);
      const dx = (at(i + 1, j) - at(i - 1, j)) / (2 * st), dz = (at(i, j + 1) - at(i, j - 1)) / (2 * st), l = Math.hypot(dx, 1, dz);
      if (skip && skip(x, z)) y -= 6;
      if (Math.hypot(x - ARENA.x, z - ARENA.z) < ARENA.r + 3) y -= 0.3;
      pos.push(x, y, z); nor.push(-dx / l, 1 / l, -dz / l);
      groundColor(x, z, y, Math.hypot(dx, dz), gc);
      colr.push(gc.c.r, gc.c.g, gc.c.b); fx.push(gc.steep, gc.cobble);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); g.setAttribute('fx', new THREE.Float32BufferAttribute(fx, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m);
  };
  const C = 80, n = q === 'low' ? 24 : 40;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) make(-160 + i * C, -180 + j * C, C, n);
  make(-640, -660, 1280, 64, (x, z) => x > -150 && x < 150 && z > -170 && z < 130);
}

export function buildScenery(scene, low) {
  const mat = painted('world', { cheap: !!low }), chunks = new Map(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), R = rng(4);
  const lights = [];
  let nth = 0;
  for (const p of props) {
    if (low && (p.rim || p.small) && nth++ % 2) continue;
    const big = ['cathedral', 'twinSpire', 'heartTree', 'chapel', 'ruinTower'].includes(p.type);
    const key = big ? p.type : `${Math.floor(p.x / 70)},${Math.floor(p.z / 70)}`;
    if (!chunks.has(key)) chunks.set(key, { kit: new Kit(), big });
    const lo = !!p.rim && (p.type === 'redTree' || p.type === 'pine');
    const k = model(p.type, p.type === 'waystone' || p.type === 'banner' ? 0 : p.v, lo);
    m4.compose(new THREE.Vector3(p.x, p.type === 'cathedral' ? 12 : p.y, p.z), q.setFromEuler(new THREE.Euler(0, p.rot, 0)), new THREE.Vector3(p.s, p.s, p.s));
    const tint = p.r !== undefined && /Tree|pine|rock/.test(p.type) || lo ? new THREE.Color().setHSL(0.05 + R() * 0.9, 0.12, 0.82 + R() * 0.15).multiplyScalar(1.15) : null;
    chunks.get(key).kit.merge(k, m4, tint);
    const L = (c, y, i = 20, d = 16, o = {}) => lights.push({ x: p.x + (o.x || 0), y: p.y + y, z: p.z + (o.z || 0), c, i, d, ...o });
    if (p.type === 'campfire') L(0xff7a30, 1.5, 30, 18, { fire: 1 });
    if (p.type === 'lamp') L(0xffa050, 3.4, 14, 14, { x: Math.cos(p.rot) * 0.8 });
    if (p.type === 'waystone') L(0xff3050, 4, 12, 12);
    if (p.type === 'forge') L(0xff5020, 2.5, 26, 14, { fire: 0.6 });
    if (p.type === 'fountain') L(0xff3050, 6, 14, 16);
    if (p.type === 'heartTree') L(0xff3050, 6, 50, 30);
    if (p.type === 'ruinTower') L(0x40ffb0, 8, 40, 28);
    if (p.type === 'twinSpire') L(0xc070ff, 16, 60, 40);
    if (p.type === 'ouroboros') L(0x50ffa0, 6, 50, 26, { z: 4 });
  }
  for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785; lights.push({ x: ARENA.x + Math.sin(a) * 17, y: 18, z: ARENA.z + Math.cos(a) * 17, c: i % 2 ? 0xff6070 : 0xffa070, i: 45, d: 40 }); }
  const meshes = [];
  for (const { kit, big } of chunks.values()) {
    const m = new THREE.Mesh(kit.geometry(), mat); m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; m.userData.big = big; scene.add(m); meshes.push(m);
  }
  return { meshes, lights };
}

// ------------------------------------------------------------ sky
export function buildSky(scene) {
  const u = { uTime: U.uTime, uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: U.uFogSun, uSunDir: U.uSunDir, uMoon: { value: new THREE.Vector3(0.25, 0.36, -1).normalize() }, uMoonC: { value: new THREE.Color(1, 0.2, 0.15) }, uBrush: U.uBrush };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
    fragmentShader: `uniform vec3 uTop,uMid,uHor,uSun,uSunDir,uMoon,uMoonC; uniform float uTime; uniform sampler2D uBrush; varying vec3 vD;
    float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s;}
    void main(){ vec3 d=normalize(vD); float y=max(d.y,0.);
      vec3 c=mix(uHor,uMid,smoothstep(0.,.28,y)); c=mix(c,uTop,smoothstep(.18,.8,y));
      float sg=max(dot(d,uSunDir),0.); c=mix(c,uSun,pow(sg,5.)*.75*(1.-smoothstep(0.,.6,y))); c+=uSun*pow(sg,40.)*.5;
      // stars
      vec2 sp=d.xz/(d.y+.4)*90.; float st=step(.996,h(floor(sp)))*smoothstep(.25,.6,y); c+=st*(.5+.5*sin(uTime*2.+h(floor(sp)+3.)*90.))*.8*smoothstep(.5,.1,length(fract(sp)-.5));
      // moon
      float md=dot(d,uMoon); vec3 mr=normalize(cross(uMoon,vec3(0,1,0))), mu=cross(mr,uMoon); vec2 mq=vec2(dot(d,mr),dot(d,mu))/.13;
      float r=length(mq);
      c+=uMoonC*(pow(max(md,0.),18.)*.35+pow(max(md,0.),200.)*.5);
      if(md>0.&&r<1.){ float z=sqrt(max(1.-r*r,0.)); float tex=fbm(mq*2.5+3.); float cr=smoothstep(.45,.7,fbm(mq*5.+9.));
        vec3 mc=uMoonC*(.55+.9*tex)*(1.-cr*.45)*(.35+.9*clamp(dot(vec3(mq,z),normalize(vec3(-.5,.4,.75))),0.,1.)); mc+=uMoonC*pow(1.-z,3.)*.8;
        c=mix(c,mc*1.5,smoothstep(1.,.97,r)); }
      // painted cloud bands
      if(d.y>0.){ vec2 cp=d.xz/(d.y+.12); float cl=fbm(cp*vec2(.9,1.8)+vec2(uTime*.012,0.)); float cl2=fbm(cp*3.1-vec2(uTime*.02,0.));
        float cov=smoothstep(.48,.78,cl*.75+cl2*.35)*smoothstep(.0,.14,d.y);
        float brush=texture2D(uBrush,cp*.35).r;
        vec3 cc=mix(uMid*.55,uSun*1.1+uMid*.4,clamp(pow(sg,3.)*.9+(cl2-.4)*1.2+pow(max(md,0.),8.)*.6,0.,1.))*(.75+brush*.5);
        c=mix(c,cc,cov*.85); }
      c=mix(c,uHor,smoothstep(.02,-.05,d.y));
      gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), mat); m.frustumCulled = false; m.renderOrder = -10; scene.add(m);
  return u;
}

export function buildWater(scene, sky) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: U.uTime, uHor: sky.uHor, uTop: sky.uMid, uSun: U.uFogSun, uSunDir: U.uSunDir, uFog: { value: new THREE.Color() }, uDen: { value: 0.01 } },
    vertexShader: `varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: `uniform float uTime,uDen; uniform vec3 uHor,uTop,uSun,uSunDir,uFog; varying vec3 vW;
    void main(){ vec2 p=vW.xz; vec3 v=normalize(cameraPosition-vW);
      vec2 w=vec2(sin(p.x*1.3+uTime)+sin(p.y*2.1-uTime*1.3+p.x), cos(p.y*1.7+uTime*.8)+sin((p.x+p.y)*3.1+uTime*1.7))*.035;
      w+=vec2(sin(p.x*7.+uTime*2.+p.y*3.),cos(p.y*6.-uTime*1.5))*.012;
      vec3 n=normalize(vec3(w.x,1.,w.y)); vec3 r=reflect(-v,n);
      float f=.04+.96*pow(1.-clamp(dot(v,n),0.,1.),4.);
      vec3 refl=mix(uHor,uTop,smoothstep(0.,.5,r.y))+uSun*pow(max(dot(r,uSunDir),0.),30.)*1.5;
      vec3 c=mix(vec3(.012,.03,.03),refl*.8,clamp(f*1.3+.12,0.,1.));
      float d=length(cameraPosition-vW); c=mix(c,uFog,1.-exp(-uDen*uDen*d*d));
      gl_FragColor=vec4(c,.72+.28*f);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
  const m = new THREE.Mesh(new THREE.CircleGeometry(75, 40).rotateX(-Math.PI / 2), mat); m.position.set(60, WATER_Y, 2); m.renderOrder = 1; scene.add(m);
  return m;
}

// ------------------------------------------------------------ grass in chunks around the camera
export class Grass {
  constructor(scene, density) {
    this.scene = scene; this.density = density; this.chunks = new Map(); this.mat = painted('grass', { side: THREE.DoubleSide });
    this.mat.onBeforeCompile = ((f) => (sh, r) => { f(sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); })(this.mat.onBeforeCompile);
    this.S = 24;
  }
  build(ci, cj) {
    const S = this.S, R = rng(ci * 7919 + cj * 104729 + 99999), pos = [], colr = [], nor = [], fx = [], idx = [];
    const gc = { c: new THREE.Color(), d: new THREE.Color() }, c = new THREE.Color();
    const n = Math.floor(260 * this.density);
    for (let i = 0; i < n; i++) {
      const x = (ci + R()) * S, z = (cj + R()) * S;
      if (openness(x, z) < 0 || Math.hypot(x - ARENA.x, z - ARENA.z) < 30) continue;
      const y = height(x, z), patch = noise(x * 0.15, z * 0.15);
      if (patch < 0.3 && R() < 0.8) continue;
      groundColor(x, z, y, 0, gc);
      if (gc.road > 0.25) continue;
      const wet = y < WATER_Y + 0.3, w = areaWeights(x, z);
      if (y < WATER_Y - 0.5) continue;
      const tall = (wet ? 1.1 : 0.28 + patch * 0.42) * (w[3] > 0.5 ? 0.7 : 1);
      const flower = R() < 0.07;
      for (let b = 0; b < 5; b++) {
        const a = R() * 6.28, ox = x + (R() - 0.5) * 0.9, oz = z + (R() - 0.5) * 0.9, h = tall * (0.6 + R() * 0.7), wd = 0.07 + R() * 0.05;
        const dx = Math.cos(a) * wd, dz = Math.sin(a) * wd, lx = (R() - 0.5) * 0.5 * h, lz = (R() - 0.5) * 0.5 * h, base = pos.length / 3;
        const by = y - 0.1;
        pos.push(ox - dx, by, oz - dz, ox + dx, by, oz + dz, ox + lx * 0.4 - dx * 0.7, by + h * 0.55, oz + lz * 0.4 - dz * 0.7, ox + lx * 0.4 + dx * 0.7, by + h * 0.55, oz + lz * 0.4 + dz * 0.7, ox + lx, by + h, oz + lz);
        idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4);
        for (let v = 0; v < 5; v++) {
          const t = v >> 1; c.copy(gc.c).multiplyScalar([0.6, 1.05, 1.4][t]);
          if (t === 2) { if (flower) c.set(w[2] > 0.5 ? 0x60e0b0 : w[3] > 0.5 ? 0xc080ff : 0xff5040); else if (w[1] > 0.4) c.lerp(_t.set(0xd06030), 0.35); else c.lerp(_t.set(0xc8b060), 0.2); }
          colr.push(c.r, c.g, c.b); nor.push(0, 1, 0); fx.push(0, t * 0.5 * (0.6 + h * 0.5));
        }
      }
    }
    if (!idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('fx', new THREE.Float32BufferAttribute(fx, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; m.matrixAutoUpdate = false; this.scene.add(m);
    return m;
  }
  update(x, z, budget = 1) {
    const S = this.S, ci = Math.floor(x / S), cj = Math.floor(z / S), rad = this.density < 0.5 ? 1 : 2;
    for (const [k, c] of this.chunks) if (Math.abs(c.i - ci) > rad + 1 || Math.abs(c.j - cj) > rad + 1) { if (c.m) { c.m.removeFromParent(); c.m.geometry.dispose(); } this.chunks.delete(k); }
    for (let r = 0; r <= rad; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
      const k = `${ci + i},${cj + j}`;
      if (this.chunks.has(k)) continue;
      if (budget-- <= 0) return;
      this.chunks.set(k, { i: ci + i, j: cj + j, m: this.build(ci + i, cj + j) });
    }
  }
}
