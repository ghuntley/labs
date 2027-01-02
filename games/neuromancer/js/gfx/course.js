// Renders a Course: the matrix, flights, space crossings and drives.
import * as THREE from './three.js';
import { U, NOISE } from './materials.js';
import { makeSky } from './sky.js';
import { instance, loadModels, geometry, CARDS, PROP_MATS } from './models.js';
import { holoMat, sprite } from './fx.js';
import { Geo } from './geo.js';
import { rng, hashStr, clamp, damp, lerp, sat } from '../../core/util.js';
import { T } from '../../core/tuning.js';

const C = (c, k = 1) => new THREE.Color(c).multiplyScalar(k);

// palettes for the matrix themes
const THEMES = {
  dream: { top: '#050508', hor: '#30343c', neb: '#404650', grid: '#a0a8b8', cols: ['#c0c8d8', '#8090a8', '#e0e0e8'], shapes: 'mix', gate: '#e0e8ff', desat: 0.7 },
  bama: { top: '#000004', hor: '#0a1838', neb: '#102050', grid: '#30c0ff', cols: ['#ff2030', '#20ff60', '#3080ff', '#ffb020', '#c040ff'], shapes: 'bama', gate: '#40e0ff' },
  sensenet: { top: '#06000c', hor: '#300a40', neb: '#401060', grid: '#ff40c0', cols: ['#ff3060', '#ff9020', '#ffe020', '#30ff80', '#30a0ff', '#a040ff'], shapes: 'cards', gate: '#ffe040' },
  spheres: { top: '#000820', hor: '#0a3a90', neb: '#1040a0', grid: '#60a0ff', cols: ['#ff4040', '#ffc020', '#40ff80', '#ff60ff', '#40e0ff'], shapes: 'spheres', gate: '#ffffff', noGrid: true },
  paradise: { top: '#080400', hor: '#40200a', neb: '#603010', grid: '#ffa040', cols: ['#ff8020', '#ffc040', '#ff4040', '#ff60a0'], shapes: 'glyphs', gate: '#3080ff', goal: 'glyph' },
  berne: { top: '#02060a', hor: '#1a3040', neb: '#204050', grid: '#a0e0ff', cols: ['#a0d8ff', '#e0f0ff', '#60a0d0', '#c0c8d0'], shapes: 'spires', gate: '#c0f0ff', goal: 'cube' },
  sikkim: { top: '#080600', hor: '#3a2a08', neb: '#504010', grid: '#ffc040', cols: ['#ffc040', '#ff8020', '#fff0a0'], shapes: 'steps', gate: '#fff0a0' },
  freeside: { top: '#00080a', hor: '#083a40', neb: '#0a5050', grid: '#20ffd0', cols: ['#20ffd0', '#ff50a0', '#ffe060', '#60a0ff'], shapes: 'mix', gate: '#ff60b0' },
  ta: { top: '#000000', hor: '#0c1424', neb: '#18243c', grid: '#5080c0', cols: ['#4060a0', '#8090b0', '#2040a0'], shapes: 'black', gate: '#60c0ff', goal: 'core' },
  kuang: { top: '#000604', hor: '#06301e', neb: '#0a5030', grid: '#30ff90', cols: ['#20ff80', '#60ffc0', '#10c060', '#a0ffd0'], shapes: 'arches', gate: '#80ffc0', goal: 'core' },
  core: { top: '#000408', hor: '#0a2a40', neb: '#104060', grid: '#40c0ff', cols: ['#3080ff', '#40ffc0', '#80c0ff', '#20e0a0'], shapes: 'towers', gate: '#80e0ff', goal: 'towers' },
  shadow: { top: '#00000c', hor: '#061470', neb: '#0c20c0', grid: '#4080ff', cols: ['#2060ff', '#4080ff', '#80a0ff'], shapes: 'spines', gate: '#a0c0ff' },
};

// Instanced data solids: dark glass with lit edges and circuitry.
function dataMat(o = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uNoise: U.uNoise, uFog: { value: o.fog ?? 0.0016 }, uK: { value: o.k ?? 1 }, uBody: { value: o.body ?? 0.12 }, uEdge: { value: o.edge ?? 1 }, uRound: { value: o.round ? 1 : 0 } },
    vertexShader: `varying vec3 vL; varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec3 vS; varying vec2 vUv;
      void main(){ vL = position; vUv = uv;
        #ifdef USE_INSTANCING
        mat4 M = modelMatrix*instanceMatrix;
        #else
        mat4 M = modelMatrix;
        #endif
        #ifdef USE_INSTANCING_COLOR
        vC = instanceColor;
        #else
        vC = vec3(1.0);
        #endif
        vS = vec3(length(M[0].xyz), length(M[1].xyz), length(M[2].xyz));
        vec4 w = M*vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(M)*normal); gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float uFog, uK, uBody, uEdge, uRound; varying vec3 vL; varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec3 vS; varying vec2 vUv; ${NOISE}
      void main(){ vec3 V = cameraPosition-vW; float d = length(V); V/=d; vec3 N = normalize(vN);
        float fr = pow(max(1.0-abs(dot(N,V)),0.0),3.0);
        vec2 q = (vUv-0.5);
        vec3 an = abs(N); vec2 p = (an.y>0.5 ? vW.xz : an.x>0.5 ? vW.zy : vW.xy);
        vec2 e2 = min(vUv, 1.0-vUv); float px = fwidth(vUv.x)+fwidth(vUv.y);
        float edge = (1.0-smoothstep(0.0, 0.02+px*1.5, min(e2.x,e2.y)))*uEdge;
        vec2 cell = floor(p/2.0); float r = h21(cell);
        float lines = step(0.92, fract(p.y/4.0))*0.5 + step(0.96, fract(p.x/8.0))*0.3;
        float bits = step(0.82, r)*step(0.3,fract(p.x/2.0))*step(0.4,fract(p.y/2.0))*(0.4+0.6*sin(uTime*2.0+r*50.0));
        float scan = smoothstep(0.96,1.0,fract(vW.y*0.02-uTime*0.25+r*0.0))*1.5;
        float fade = 1.0-smoothstep(150.0,500.0,d);
        vec3 c = vC*(uBody + fr*0.8 + edge*2.5 + (lines*0.5+bits*0.8)*fade*(1.0-uRound*0.7) + scan*0.6);
        c *= exp(-d*uFog)*uK;
        gl_FragColor = vec4(c,1.0); }`,
  });
}
function gridMat(color, o = {}) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uC: { value: C(color, o.k ?? 1) }, uTime: U.uTime, uS: { value: o.s ?? 10 }, uCheck: { value: o.check ?? 0.06 } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 uC; uniform float uTime, uS, uCheck; varying vec3 vW;
      float ln(vec2 p, float s){ vec2 q = p/s; vec2 g = abs(fract(q-0.5)-0.5)/max(fwidth(q),vec2(1e-5)); return 1.0-min(min(g.x,g.y),1.0); }
      void main(){ float d = length(vW-cameraPosition);
        float a = ln(vW.xz,uS)*0.6*(1.0-smoothstep(100.0,400.0,d)) + ln(vW.xz,uS*5.0)*1.2;
        vec2 c = floor(vW.xz/uS); a += mod(c.x+c.y,2.0)*uCheck;
        a += smoothstep(0.98,1.0,fract(length(vW.xz-cameraPosition.xz)*0.004-uTime*0.3))*0.4;
        gl_FragColor = vec4(uC*a*exp(-d*0.0028),1.0); }`,
  });
}
// Wall of ice with a hole.
function iceMat(color, hole, r) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uC: { value: C(color) }, uTime: U.uTime, uNoise: U.uNoise, uH: { value: new THREE.Vector3(hole.x, hole.y, r) }, uA: { value: 1 } },
    vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 uC, uH; uniform float uA; varying vec2 vP; ${NOISE}
      void main(){ float d = length(vP-uH.xy)-uH.z; if (d<0.0) discard;
        vec2 p = vP*0.5; vec2 h = vec2(1.0,1.732); vec2 a = mod(p,h)-h*0.5, b = mod(p-h*0.5,h)-h*0.5; vec2 g = dot(a,a)<dot(b,b)?a:b; vec2 id = p-g;
        float e = max(abs(g.x), dot(abs(g), normalize(h))); float r = h21(id);
        float line = smoothstep(0.42,0.5,e); float rim = exp(-d*1.5);
        float fill = 0.08+0.25*step(0.7,r)*(0.5+0.5*sin(uTime*3.0+r*40.0));
        float out_ = 1.0-smoothstep(25.0,45.0,length(vP));
        gl_FragColor = vec4(uC*(fill+line*0.8+rim*3.0)*out_*uA,1.0); }`,
  });
}
function tubeMat(c1, c2, o = {}) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uA: { value: C(c1) }, uB: { value: C(c2) }, uTime: U.uTime, uNoise: U.uNoise, uM: { value: o.mode || 0 }, uBeat: { value: o.beat || 1.2 } },
    vertexShader: `varying vec3 vW; varying vec3 vL; void main(){ vL=position; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 uA, uB; uniform float uM, uBeat; varying vec3 vW; varying vec3 vL; ${NOISE}
      void main(){ float a = atan(vL.y,vL.x)/6.2832+0.5; float z = vW.z; float d = length(vW-cameraPosition);
        vec2 uv = vec2(a*4.0, z*0.04); float n = texture2D(uNoise, uv).r; float n2 = texture2D(uNoise, uv*3.0+0.3).g;
        float pulse = pow(max(0.5+0.5*sin(z*0.08+uTime*uBeat*6.0),0.0),6.0);
        vec3 c;
        if (uM < 0.5) { float v = 1.0-smoothstep(0.0,0.04,abs(n-0.5)); float v2 = 1.0-smoothstep(0.0,0.03,abs(n2-0.5)); c = uA*(0.1+n*0.3) + uB*(v*1.5+v2*0.6)*(0.5+pulse*2.0); }
        else if (uM < 1.5) { float ring = step(0.9,fract(z/12.0)); float pan = step(0.95,fract(a*16.0)); vec2 cell = floor(vec2(a*16.0,z/12.0)); float r = h21(cell);
          vec2 f = fract(vec2(a*16.0,z/12.0)); float lamp_ = step(0.9,r)*step(abs(f.x-0.5),0.2)*step(abs(f.y-0.5),0.3); c = uA*(0.2+0.3*r)*(0.6+0.8*n2)*(0.5+0.5*sin(f.y*3.14)) + uB*(ring*0.8+pan*0.15) + uB*lamp_*1.5; }
        else { float w = sin(z*0.2+n*8.0+uTime*2.0)*0.5+0.5; float w2 = sin(a*25.13+z*0.05+n*4.0)*0.5+0.5; c = mix(uA*0.15, uB*0.7, pow(max(w*w2+0.15*w,0.0),3.0))*(0.6+pulse*1.2); }
        gl_FragColor = vec4(c*exp(-d*0.012),1.0); }`,
  });
}
const glowM = (c, k = 3, o = {}) => new THREE.MeshBasicMaterial({ color: C(c, k), ...o });
const addM = (c, k = 2, op = 1) => new THREE.MeshBasicMaterial({ color: C(c, k), transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });

export class CourseView {
  constructor(R, fx) { this.R = R; this.fx = fx; this.group = new THREE.Group(); this.views = new Map(); this.ticks = []; this.own = []; this.peers = new Map(); this.cam = new THREE.Vector3(); this.t = 0; this.shake = 0; }

  async load(c) {
    await loadModels();
    this.c = c; const d = this.d = c.def; this.r = rng(hashStr(c.id));
    this.L = Math.min(c.len, 2400); this.loop = !!d.raid;
    this.G = { box: new THREE.BoxGeometry(1, 1, 1), oct: new THREE.OctahedronGeometry(1), ico: new THREE.IcosahedronGeometry(1, 1), sph: new THREE.SphereGeometry(1, 20, 14), cyl: new THREE.CylinderGeometry(1, 1, 1, 12, 1, true), cone: new THREE.ConeGeometry(1, 1, 4) };
    this.gateC = '#40e0ff'; this.bitC = '#60ffd0'; this.foeC = '#ff3050';
    const build = { matrix: 'matrix', nerve: 'tube', tube: 'tube', air: 'air', space: 'space', road: 'road' }[d.kind];
    await this[build]();
    // craft
    const craft = d.craft || (d.kind === 'matrix' ? 'icebreaker' : null);
    this.craft = new THREE.Group(); this.group.add(this.craft);
    this.camD = 9; this.camH = 2.6;
    if (craft) {
      const m = instance(craft, { glow: 1.5, scale: craft === 'garvey' ? 0.3 : 1 }); m.rotation.y = Math.PI; this.craft.add(m); this.model = m;
      const u = m.userData.mat.userData.u; u.uLoc.value.set(0.5, 0.55, 0.7);
      const S = { icebreaker: [1.3, 8, 2.4], kuang: [0.8, 15, 5], nightwing: [0.8, 13, 3.5], scooter: [1.4, 8, 2.6], garvey: [0.9, 20, 6], trike: [1.2, 6.5, 2.4], cart: [1, 6, 2.6] }[craft];
      m.scale.setScalar(S[0]); this.camD = S[1]; this.camH = S[2];
      if (craft === 'icebreaker' || craft === 'kuang' || craft === 'scooter' || craft === 'garvey') { this.engS = { icebreaker: 1.3, kuang: 2.6, scooter: 1.4, garvey: 3.5 }[craft]; this.engine = sprite(craft === 'scooter' || craft === 'garvey' ? '#ffa050' : this.gateC, this.engS, 0.9); this.engine.position.z = { icebreaker: 1.4, kuang: 4.5, scooter: 2, garvey: 4.6 }[craft]; this.craft.add(this.engine); }
    } else { this.camD = 0; this.camH = 0; }
    if (d.chaser) { this.chaser = new THREE.Mesh(new THREE.IcosahedronGeometry(30, 3), new THREE.MeshBasicMaterial({ color: 0x000000 })); const rim = new THREE.Mesh(new THREE.IcosahedronGeometry(34, 3), holoMat('#4060ff', 1.5, { freq: 0.5 })); this.chaser.add(rim); this.group.add(this.chaser); }
    // speed streaks
    this.streaks = Array.from({ length: Math.round(60 * this.R.q.parts) }, () => [this.r.range(-1, 1) * d.w * 1.6, this.r.range(-1, 1) * Math.max(d.h, 3) * 1.6, this.r() * 200]);
    this.R.scene.add(this.group);
    this.cam.set(c.x, c.y + this.camH, -c.s + this.camD);
    return this;
  }
  keep(o) { this.own.push(o); return o; }
  mesh(g, m, x = 0, y = 0, z = 0, parent = this.group) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); parent.add(o); return o; }
  follow(o) { this.ticks.push(() => { o.position.z = -this.c.s; }); return o; }

  // ------------------------------------------------------------ matrix
  async matrix() {
    const th = this.th = THEMES[this.d.theme] || THEMES.bama, r = this.r, d = this.d;
    this.gateC = th.gate; this.bitC = d.theme === 'dream' ? '#ffffff' : '#ffe080';
    await this.R.setLook({ env: 'night', envI: 0.3, bg: th.top, fog: null, grade: { bloom: 0.12, sat: 1.15, contrast: 1.08, streak: 0.8, vig: 0.45, ca: 0.003 } });
    this.R.lamps = [];
    this.group.add(makeSky('matrix', { top: th.top, hor: th.hor, bot: th.neb, sun: th.grid, p: [1.5, 0, 0, 0] }));
    const floor = -d.h - 14; this.floor = floor;
    if (!th.noGrid) { const g = this.follow(this.mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), gridMat(th.grid, { k: 0.8 }), 0, floor, 0)); g.frustumCulled = false; if (th.shapes === 'bama' || th.shapes === 'mix') { const g2 = this.follow(this.mesh(g.geometry, gridMat(th.grid, { k: 0.25, s: 20 }), 0, 160, 0)); g2.frustumCulled = false; } }
    const dens = this.R.q.detail ? 1 : 0.5, L = this.L + 600;
    const field = new THREE.Group(); this.group.add(field); this.field = field;
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Eu = new THREE.Euler();
    const batch = (geo, mat, n, f) => {
      n = Math.max(1, Math.round(n * dens)); const im = new THREE.InstancedMesh(geo, mat, n);
      for (let i = 0; i < n; i++) { Eu.set(0, 0, 0); const col = f(i, P, S, Eu); Q.setFromEuler(Eu); im.setMatrixAt(i, M4.compose(P, Q, S)); im.setColorAt(i, C(col)); }
      im.frustumCulled = false; field.add(im); return im;
    };
    const side = (min, max) => (r() < 0.5 ? -1 : 1) * r.range(min, max);
    const pick = () => r.pick(th.cols);
    const solid = dataMat(), glassy = dataMat({ body: 0.05, k: 1.2 }), round = dataMat({ round: true, edge: 0, body: 0.25 });
    const per = L / 1000;
    const towers = (n, hmax = 80) => batch(this.G.box, solid, n * per, (i, p, s) => { const w = r.range(6, 22), h = r.range(10, hmax); p.set(side(d.w + 14, 320), floor + h / 2, 200 - r() * L); s.set(w, h, w * r.range(0.6, 1.4)); return pick(); });
    const cubes = (n) => batch(this.G.box, glassy, n * per, (i, p, s, e) => { const w = r.range(2, 10); p.set(side(d.w + 8, 150), r.range(floor + 5, 60), 200 - r() * L); s.set(w, w, w); e.set(r() * 3, r() * 3, 0); return pick(); });
    const pyramid = (x, z, s, col, steps = 7) => { const im = batch(this.G.box, dataMat({ body: 0.2, k: 1.3 }), steps / dens, (i, p, sc) => { const w = s * (1 - i / (steps + 1)), h = s / steps * 0.8; p.set(x, floor + h * (i + 0.5), z); sc.set(w, h, w); return col; }); return im; };
    switch (th.shapes) {
      case 'bama': {
        towers(160, 60); cubes(60);
        pyramid(-110, -this.L * 0.35, 120, '#ff1828', 9); pyramid(150, -this.L * 0.9, 90, '#ff1828', 7);
        batch(this.G.box, solid, 60, (i, p, s) => { const w = 14; p.set(70 + (i % 6) * 18, floor + w / 2 + ((i / 36) | 0) * 16, -this.L * 0.6 - (((i / 6) | 0) % 6) * 18); s.set(w, w, w); return '#20ff50'; });
        // spiral arms of military systems
        const sp = batch(this.G.box, glassy, 300, (i, p, s) => { const t = i / 300, a = t * 12 + (i % 3) * 2.09, rr = 20 + t * 220; p.set(-300 + Math.cos(a) * rr + r.range(-8, 8), 180 + r.range(-4, 4), -900 + Math.sin(a) * rr); s.set(4, 4, 4); return '#c0d0ff'; });
        field.remove(sp); this.group.add(sp); this.follow(sp);
        break;
      }
      case 'cards': towers(80, 50); { const cards = batch(this.G.box, dataMat({ body: 0.35, k: 1 }), 220 * per, (i, p, s, e) => { p.set(side(d.w + 6, 120), r.range(floor + 8, 50), 200 - r() * L); s.set(8, 12, 0.3); e.set(r() * 0.6, r() * 3, r() * 0.6); return pick(); }); this.ticks.push(t => { cards.position.y = Math.sin(t) * 1.5; }); } break;
      case 'spheres': batch(this.G.sph, round, 260 * per, (i, p, s) => { const gx = Math.round(r.range(-8, 8)) * 22, gy = Math.round(r.range(-5, 5)) * 22; p.set(Math.abs(gx) < 30 && Math.abs(gy) < 25 ? gx + 66 : gx, gy, 200 - Math.round(r() * L / 22) * 22); s.setScalar(r.range(3, 7)); return pick(); }); break;
      case 'glyphs': towers(60, 40); batch(new THREE.TorusGeometry(1, 0.12, 6, 6), glassy, 120 * per, (i, p, s, e) => { p.set(side(d.w + 8, 140), r.range(floor + 10, 60), 200 - r() * L); s.setScalar(r.range(3, 9)); e.set(r() * 3, r() * 3, 0); return pick(); }); cubes(80); break;
      case 'spires': batch(this.G.cone, glassy, 260 * per, (i, p, s) => { const h = r.range(20, 140), w = r.range(3, 10); p.set(side(d.w + 12, 260), floor + h / 2, 200 - r() * L); s.set(w, h, w); return pick(); }); cubes(60); break;
      case 'steps': for (let i = 0; i < 8 * per; i++) pyramid(side(60, 220), -i * 120, r.range(40, 90), pick(), 6); cubes(60); break;
      case 'black': { const blk = dataMat({ body: 0.02, k: 0.9 }); batch(this.G.box, blk, 140 * per, (i, p, s) => { const w = r.range(10, 30), h = r.range(20, 120); p.set(side(d.w + 20, 300), floor + h / 2, 200 - r() * L); s.set(w, h, w); return pick(); }); cubes(40); } break;
      case 'arches': batch(new THREE.TorusGeometry(1, 0.06, 8, 32, Math.PI), dataMat({ body: 0.3, edge: 0, round: true }), 30 * per, (i, p, s, e) => { const k = r.range(45, 110); p.set(r.range(-10, 10), floor, -i * (1000 / 30) * (1 / dens) - 50); s.set(k, k * 0.8, k * 2); return pick(); }); towers(120, 70); break;
      case 'towers': {
        const tg = geometry('tower')[0].g, tm = instance('tower', { glow: 1.5 }).userData.mat; tm.userData.u.uLoc.value.set(0.1, 0.15, 0.3);
        batch(tg, tm, 70 * per, (i, p, s, e) => { p.set(side(d.w + 20, 260), floor, 200 - r() * L); s.setScalar(r.range(1, 2.5)); e.y = r() * 3; return '#ffffff'; });
        towers(80, 50); break;
      }
      case 'spines': batch(this.G.cone, dataMat({ body: 0.2, k: 1.2 }), 500 * per, (i, p, s) => { const t = i / (500 * per), h = 10 + 120 * t * r(); p.set(side(d.w + 8, 200), floor + h / 2, -t * L); s.set(2 + r() * 3, h, 2 + r() * 3); return pick(); }); break;
      default: towers(140); cubes(80);
    }
    // data traffic
    const tr = batch(this.G.box, glowM('#ffffff', 2), 120, (i, p, s) => { p.set(side(d.w + 5, 200), r.range(floor + 2, 80), -r() * 800); s.set(0.3, 0.3, r.range(10, 40)); return pick(); });
    field.remove(tr); this.group.add(tr); this.ticks.push(t => { tr.position.z = -this.c.s + ((t * 150) % 400) - 200; });
    if (this.loop) { const twin = field.clone(); this.group.add(twin); this.ticks.push(() => { const k = Math.floor(this.c.s / this.L); field.position.z = -k * this.L; twin.position.z = -(k + 1) * this.L; }); }
    // destination
    if (!this.loop) {
      const z = -this.c.len - 260, goal = new THREE.Group(); goal.position.set(0, 0, z); this.group.add(goal); this.goal = goal;
      const one = (geo, col, s, mat = dataMat({ body: 0.3, k: 1.4, fog: 0.0006 })) => { const im = new THREE.InstancedMesh(geo, mat, 1); im.setMatrixAt(0, M4.makeScale(s, s, s)); im.setColorAt(0, C(col)); im.frustumCulled = false; goal.add(im); return im; };
      if (th.goal === 'cube') { one(this.G.box, '#ffffff', 60, glowM('#ffffff', 1.6)); goal.position.y = 60; goal.add(sprite('#c0e0ff', 300, 0.6)); }
      else if (th.goal === 'glyph') { one(new THREE.TorusGeometry(1, 0.1, 8, 6), '#3080ff', 40); one(this.G.oct, '#60a0ff', 18); goal.add(sprite('#3080ff', 200, 0.6)); }
      else if (th.goal === 'core') { for (let i = 0; i < 5; i++) { const m = this.mesh(new THREE.IcosahedronGeometry(60 + i * 22, 1), holoMat(['#ff40a0', '#40c0ff', '#ffc040', '#60ff90', '#a060ff'][i], 0.8, { freq: 0.3, wire: i % 2 === 1 }), 0, 0, 0, goal); this.ticks.push(t => { m.rotation.set(t * 0.05 * (i + 1), t * 0.07 * (i % 2 ? 1 : -1), 0); }); } one(this.G.ico, '#8090c0', 50, dataMat({ body: 0.03, fog: 0.0005 })); goal.position.z -= 150; }
      else if (th.goal === 'towers') { for (let i = -2; i <= 2; i++) { const m = instance('tower', { glow: 2 }); m.scale.setScalar(3 - Math.abs(i) * 0.5); m.position.set(i * 40, floor, -Math.abs(i) * 30); goal.add(m); } goal.add(sprite('#4080ff', 250, 0.5)); }
      else { one(this.G.oct, th.gate, 30); goal.add(sprite(th.gate, 160, 0.5)); }
      this.ticks.push(t => { if (th.goal !== 'towers') goal.rotation.y = t * 0.2; });
    }
  }

  // ------------------------------------------------------------ tunnels
  async tube() {
    const d = this.d, th = d.theme, cfg = { nerve: ['#601018', '#80d0ff', 0, 1.3], axis: ['#404858', '#ffb060', 1, 1], mercury: ['#404a58', '#c8d4e8', 2, 1.25] }[th];
    this.gateC = cfg[1]; this.bitC = th === 'mercury' ? '#ffd040' : '#ffffff';
    await this.R.setLook({ env: 'studio', envI: 0.3, bg: '#000000', fog: null, grade: { bloom: 0.12, vig: 0.55, contrast: 1.08 } }); this.R.lamps = [];
    const R = Math.hypot(d.w, d.h) + 3;
    const g = new THREE.CylinderGeometry(R, R, 600, 32, 1, true).rotateX(Math.PI / 2);
    const m = this.mesh(g, tubeMat(cfg[0], cfg[1], { mode: cfg[2], beat: cfg[3] })); m.frustumCulled = false;
    this.ticks.push(() => { m.position.z = -this.c.s - 250; });
    const end = sprite(cfg[1], 60, 1); this.group.add(end); this.ticks.push(() => { end.position.set(0, 0, -this.c.s - 280); });
    if (th === 'nerve') { // drifting stars
      for (let i = 0; i < 16; i++) { const s = instance('shuriken', { glow: 1 }); s.userData.mat.userData.u.uLoc.value.set(1, 1.2, 1.5); s.scale.setScalar(14); const a = this.r() * 6.28; s.position.set(Math.cos(a) * (R - 2), Math.sin(a) * (R - 2), -this.r() * this.c.len); this.group.add(s); this.ticks.push(t => { s.rotation.z = t * 2 + i; }); }
    }
    if (th === 'mercury') for (let i = 0; i < 40; i++) { const s = this.mesh(this.G.sph, new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 1, roughness: 0.05 }), 0, 0, -this.r() * this.c.len); const a = this.r() * 6.28; s.position.x = Math.cos(a) * (R - 1.5); s.position.y = Math.sin(a) * (R - 1.5); s.scale.setScalar(this.r.range(0.4, 1.4)); }
  }

  // ------------------------------------------------------------ flight
  async air() {
    const d = this.d, r = this.r, sib = d.theme === 'siberia', floor = -d.h - 22; this.floor = floor;
    const g = new Geo(this.R.q.detail ? 1 : 0), L = this.c.len;
    if (sib) {
      this.gateC = '#80ffb0'; this.bitC = '#80ffb0'; this.foeC = '#ff2020';
      await this.R.setLook({ env: 'dawn', envI: 0.18, bg: '#0a1020', fog: ['#141c30', 0.0022], sun: ['#a0b8ff', 1.6, [-0.5, 0.5, -0.6]], shadowR: 30, grade: { bloom: 0.1, sat: 0.8, contrast: 1.1, gain: [0.9, 0.97, 1.1] } });
      this.group.add(makeSky('atmos', { top: '#04070f', hor: '#1c2840', bot: '#101828', sun: '#c0d0ff', sunK: 0.5, dir: [-0.5, 0.3, -0.8], p: [0.35, 0.2, 0, 1] }));
      const river = z => Math.sin(z * 0.004) * 80 + Math.sin(z * 0.011) * 25;
      const H = (x, z) => { const rd = Math.abs(x - river(z)); const hills = Math.sin(x * 0.01 + z * 0.006) * 8 + Math.sin(x * 0.023 - z * 0.017) * 4 + Math.max(0, Math.abs(x) - 150) * 0.25; return floor + Math.max(0, hills + 6) * sat((rd - 10) / 40) - 2; };
      g.set('snow', '#8090b0', { size: 30 }).grid(-600, -L - 600, 600, 200, this.R.q.detail ? 90 : 40, this.R.q.detail ? 160 : 70, H);
      g.set('water', '#0a1020', { r: 0.15, w: 0.3 }).floor(-600, -L - 600, 600, 200, floor - 1, { seg: 1e9 });
      for (let i = 0; i < (this.R.q.detail ? 500 : 150); i++) { const x = r.range(-300, 300), z = r.range(-L - 200, 100), y = H(x, z); if (y < floor) continue; const h = r.range(6, 14); g.plain('#10181c', 0.9).cyl(x, y - 1, z, h * 0.25, h, 5, 0.01, false); }
      // Kirensk complex
      for (let i = 0; i < 30; i++) { const x = r.range(-120, 120), z = -L - r.range(150, 350), h = r.range(10, 50); g.set('concrete', '#404858').box(x - 10, floor, z - 10, x + 10, floor + h, z + 10, 'y', { seg: 1e9 }); g.glow('#ffb060', 3).box(x - 10.2, floor + h * 0.7, z + 10, x + 10.2, floor + h * 0.75, z + 10.2, ''); g.glow('#ff2010', 8, r()).cbox(x, floor + h, z, 1.5, 1.5, 1.5); }
      for (let i = 0; i < 5; i++) g.plain('#8090a0', 0.4, 0.5).sphere(-100 + i * 50, floor, -L - 400, 25, 16);
    } else {
      this.gateC = '#e0e8ff'; this.bitC = '#ffffff';
      await this.R.setLook({ env: 'overcast', envI: 0.6, bg: '#9098a0', fog: ['#9aa0a8', 0.0018], sun: ['#e0e8f0', 1.8, [-0.6, 0.5, -0.5]], shadowR: 30, grade: { bloom: 0.08, sat: 0.5, contrast: 1.05 } });
      this.group.add(makeSky('atmos', { top: '#5a6470', hor: '#b0b4ba', bot: '#9aa0a8', sun: '#ffffff', sunK: 0.5, dir: [-0.6, 0.2, -0.8], p: [1.3, 0.08, 0, 0] }));
      const H = (x, z) => { const s = 20 + Math.sin(z * 0.006) * 30; const dd = x - s; return floor + (dd < 0 ? Math.max(-10, dd * 0.2) : Math.min(dd, 80) * 0.08 + Math.max(0, dd - 80) * 0.2 + Math.sin(z * 0.03 + x * 0.05) * 2 * sat(dd / 60)); };
      g.set('gravel', '#8a8a90', { size: 60 }).grid(-150, -L - 700, 600, 200, 60, this.R.q.detail ? 140 : 60, H);
      g.set('water', '#20262c', { r: 0.25, w: 0.08, m: 0 }).floor(-1500, -L - 1500, 200, 300, floor, { seg: 1e9 });
      for (let i = 0; i < 50; i++) { const x = r.range(0, 400), z = -L - r.range(300, 600), h = r.range(30, 160); g.push(x, floor - 5, z, r() * 3, 1, r.range(-0.08, 0.08)); g.plain('#30343a', 0.9).box(-10, 0, -10, 10, h, 10, 'y', { seg: 1e9 }); g.pop(); }
      g.set('concrete', '#606060').cbox(70, floor + 3, -L * 0.5, 8, 4, 10); g.glow('#ff8030', 8).cbox(65.9, floor + 3, -L * 0.5, 0.3, 2.5, 2);
    }
    this.R.lamps = [];
    this.group.add(await g.build([], { shadow: false }));
    if (sib) for (let i = 0; i < 4; i++) { const w = instance('nightwing'); w.rotation.y = Math.PI; w.scale.setScalar(0.8); w.userData.mat.userData.u.uLoc.value.set(0.2, 0.25, 0.4); this.group.add(w); const ox = (i % 2 ? 1 : -1) * (30 + i * 8), oy = r.range(-4, 8), oz = -30 - i * 25; this.ticks.push(t => { w.position.set(ox + Math.sin(t * 0.5 + i) * 5, oy + Math.sin(t * 0.7 + i) * 2, -this.c.s + oz); w.rotation.z = Math.cos(t * 0.5 + i) * 0.3; w.visible = this.c.progress < 0.6 + i * 0.08; }); }
  }

  // ------------------------------------------------------------ space
  async space() {
    const d = this.d, r = this.r, dock = d.theme === 'dock', L = this.c.len;
    this.gateC = dock ? '#40ff80' : '#ffc040'; this.bitC = '#80c0ff';
    const sun = [0.6, 0.5, 0.4];
    await this.R.setLook({ env: 'studio', envI: 0.25, bg: '#000000', fog: null, sun: ['#fff4e8', 3.5, sun], shadowR: 30, grade: { bloom: 0.08, streak: 0.5, contrast: 1.08, vig: 0.35 } }); this.R.lamps = [];
    this.group.add(makeSky('space', { sun: '#fff4e8', dir: sun, earth: [-0.7, -0.45, -0.6], p: [10, 4.5, 0, 0] }));
    const big = (n, x, y, z, s, ry = 0) => { const m = instance(n, { scale: 0.05, glow: 1.5, shadow: false }); m.position.set(x, y, z); m.scale.setScalar(s); m.rotation.y = ry; this.group.add(m); return m; };
    // Straylight sits on the +z tip, which faces the approaching tug
    // off to the side and angled so that its hull never crosses the flight path
    const fs = big('freeside', dock ? 0 : 330, dock ? 0 : 50, dock ? -L - 60 - 135 * 5 : -L * 0.75, dock ? 5 : 3, dock ? 0 : -0.3);
    this.ticks.push(t => { fs.rotation.z = t * 0.02; });
    if (!dock) {
      big('zion', -150, 10, 220, 2.5);
      const gv = big('garvey', 0, 0, -L - 60, 3, 0.6);
      if (this.c.lines.some(l => /HANIWA/.test(l.text || ''))) big('haniwa', 10, 22, -L - 90, 2.5, 0.6);
      gv.add(sprite('#ffc040', 20, 0.8));
    } else {
      const hn = big('haniwa', 0, 26, 0, 1, Math.PI); this.ticks.push(() => { hn.position.set(this.c.x * 0.7 + 45, this.c.y * 0.7 + 18, -this.c.s - 70); });
      const tgt = this.mesh(new THREE.RingGeometry(14, 16, 4, 1).rotateZ(Math.PI / 4), glowM('#ff3020', 4, { side: THREE.DoubleSide }), 0, 0, -L - 20);
      const tgt2 = this.mesh(new THREE.RingGeometry(14, 15.5, 4, 1).rotateZ(Math.PI / 4), glowM('#40ff60', 4, { side: THREE.DoubleSide }), 0, 0, -L - 19);
      this.ticks.push(() => { tgt2.scale.setScalar(1 + (1 - this.c.progress) * 4); });
      tgt.add(sprite('#ff3020', 60, 0.5));
    }
    // drifting hull debris for parallax
    const n = this.R.q.detail ? 160 : 60, im = new THREE.InstancedMesh(this.G.box, new THREE.MeshStandardMaterial({ color: '#5a5c62', metalness: 0.6, roughness: 0.55 }), n), M = new THREE.Matrix4();
    for (let i = 0; i < n; i++) { const a = r() * 6.28, dd = r.range(60, 220), s = r.range(0.8, 5); M.compose(new THREE.Vector3(Math.cos(a) * dd, Math.sin(a) * dd, 100 - r() * (L + 300)), new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 3, r() * 3, r() * 3)), new THREE.Vector3(s, s * r.range(0.2, 1), s * r.range(0.5, 3))); im.setMatrixAt(i, M); }
    im.frustumCulled = false; this.group.add(im);
  }

  // ------------------------------------------------------------ roads
  async road() {
    const d = this.d, r = this.r, stray = d.theme === 'stray', L = this.c.len, g = new Geo(0), w = d.w + 1.5;
    if (stray) {
      this.gateC = '#ffc060'; this.bitC = '#ffd890';
      await this.R.setLook({ env: 'bar', envI: 0.25, bg: '#080504', fog: ['#0c0806', 0.018], bake: 3, grade: { bloom: 0.1, contrast: 1.08, vig: 0.5 } });
      const lamps = [];
      for (let z = 40; z > -L - 150; z -= 10) {
        const seg = ((z / 80) | 0) & 3;
        g.set('carpet', ['#7a2a28', '#2c3c68', '#5a4830', '#3a4a38'][seg]).floor(-w, z - 10, w, z, 0, { seg: 5 });
        g.set(['panels', 'jacquard', 'stone', 'panels'][seg], ['#ffffff', '#7a6450', '#c0b8b0', '#ffffff'][seg]).quad([-w, 0, z], [0, 0, -10], [0, 5, 0], { seg: 5 }).quad([w, 0, z - 10], [0, 0, 10], [0, 5, 0], { seg: 5 });
        g.set('panels', '#a09080').ceil(-w, z - 10, w, z, 5, { seg: 5 });
        g.set('wood', '#604030').box(-w, 0, z - 0.3, -w + 0.3, 5, z + 0.3, 'y').box(w - 0.3, 0, z - 0.3, w, 5, z + 0.3, 'y').box(-w, 4.6, z - 0.3, w, 5, z + 0.3, '');
        for (const s of [-1, 1]) { g.glow('#ffc080', 5).cbox(s * (w - 0.2), 2.8, z - 5, 0.2, 0.4, 0.2, ''); if (r() < 0.6) { g.plain('#a08040', 0.3, 1).cbox(s * (w - 0.05), 1.4, z - 2.5, 0.1, 1.8, 1.6, ''); g.plain(r.pick(['#3a2a1a', '#1a2a3a', '#4a1a1a', '#2a3a2a']), 0.6).cbox(s * (w - 0.1), 1.55, z - 2.5, 0.1, 1.5, 1.3, ''); } else g.plain('#c0c0c8', 0.3, 1).sphere(s * (w - 0.2), 2.2, z - 7.5, 0.3, 8, 1.3); }
        lamps.push({ x: 0, y: 3, z: z - 5, c: [1, 0.7, 0.4], i: 7, r: 12, f: 0.15 }); g.glow('#ffd8a0', 3).cbox(0, 4.5, z - 5, 0.8, 0.1, 0.8, '');
      }
      this.group.add(await g.build(lamps, { shadow: false }));
    } else {
      this.gateC = '#ff4080'; this.bitC = '#ffe040';
      const sun = [0.4, 0.8, 0.3];
      await this.R.setLook({ env: 'day', envI: 0.8, bg: '#90b0d0', fog: ['#b8d0e4', 0.003], sun: ['#fff0dc', 3, sun], shadowR: 25, grade: { exposure: 0.9, bloom: 0.04, sat: 1.1, contrast: 1.05 } });
      this.group.add(makeSky('spindle', { top: '#4a80c0', hor: '#b8d0e4', sun: '#fff0d8', k: 1.1, p: [0, 1, 0, 0] }));
      const o = { seg: 1e9 };
      for (let z = 60; z > -L - 400; z -= 20) {
        g.set('asphalt', '#505258').floor(-w, z - 20, w, z, 0, o);
        g.plain('#e8e8e0', 0.6).floor(-0.1, z - 8, 0.1, z, 0.02, o).floor(-w + 0.3, z - 20, -w + 0.5, z, 0.02, o).floor(w - 0.5, z - 20, w - 0.3, z, 0.02, o);
        g.set('grass', '#58783c').floor(-300, z - 20, -w, z, -0.05, o).floor(w, z - 20, 300, z, -0.05, o);
        for (const s of [-1, 1]) {
          g.plain('#d8d0c0', 0.7).box(s > 0 ? w : -w - 2, 0, z - 20, s > 0 ? w + 2 : -w, 0.15, z, 'y', o);
          if (r() < 0.7) { const x = s * r.range(16, 40), h = r.range(6, 20), bw = r.range(5, 9); g.set('plaster', r.pick(['#ece6da', '#e8dcc8', '#f0ece4'])).box(x - bw, 0, z - 16, x + bw, h, z - 2, 'y', o); g.plain('#b0603a', 0.8).box(x - bw - 0.3, h, z - 16.3, x + bw + 0.3, h + 0.8, z - 1.7, 'y', o); for (let y = 2; y < h - 2; y += 3.5) for (let q = 0; q < 4; q++) g.plain('#34404c', 0.2, 0.6).box(x - bw - 0.05, y, z - 15 + q * 3.2, x + bw + 0.05, y + 1.8, z - 13.4 + q * 3.2, 'yY', o); }
          const tx = s * (w + 5 + r() * 3), th = r.range(7, 11); g.set('propCut', '#ffffff');
          for (let q = 0; q < 2; q++) { const cd = CARDS[(r() < 0.5 ? 'tree' : 'tree2') + q], b = g.cur.nv; g.panel(tx, th / 2, z - 10, th, th, q * 1.57 + 0.6, cd); for (let j = b; j < g.cur.nv; j++) { g.cur.n[j * 3] = 0; g.cur.n[j * 3 + 1] = 1; g.cur.n[j * 3 + 2] = 0; } }
        }
      }
      g.custom.propCut = PROP_MATS.propCut;
      this.group.add(await g.build([], { shadow: false }));
    }
    this.R.lamps = [];
  }

  // ------------------------------------------------------------ items
  view(it) {
    const d = this.d, k = d.kind;
    let o = new THREE.Group();
    const y0 = d.ground ? 1 : 0;
    switch (it.type) {
      case 'gate': {
        const col = it.wall ? '#ff4060' : this.gateC;
        if (d.ground) {
          const m = glowM(col, 3); for (const s of [-1, 1]) this.mesh(this.G.box, m, s * it.r, 1.5, 0, o).scale.set(0.25, 3, 0.25);
          this.mesh(this.G.box, m, 0, 3, 0, o).scale.set(it.r * 2, 0.2, 0.2); this.mesh(new THREE.PlaneGeometry(it.r * 2, 3), addM(col, 0.5, 0.3), 0, 1.5, 0, o);
          o.userData.m = m;
        } else {
          const seg = k === 'matrix' ? 6 : k === 'space' && d.theme === 'dock' ? 4 : 40;
          const m = glowM(col, 3.5), ring = this.mesh(new THREE.TorusGeometry(it.r, Math.max(0.12, it.r * 0.05), 8, seg), m, 0, 0, 0, o);
          const ring2 = this.mesh(new THREE.TorusGeometry(it.r * 1.18, it.r * 0.02, 4, seg, Math.PI * 1.5), addM(col, 2), 0, 0, 0, o);
          this.mesh(new THREE.CircleGeometry(it.r, seg), holoMat(col, 0.4, { fill: 0.1, freq: 3 }), 0, 0, 0, o);
          if (seg === 4) { ring.rotation.z = ring2.rotation.z = Math.PI / 4; }
          o.userData.m = m; o.userData.spin = ring2;
          if (it.wall) { const wall = this.mesh(new THREE.PlaneGeometry(100, 70), iceMat('#ff3060', it, it.r), -it.x, -it.y, 0, o); o.userData.wall = wall; if (it.hp > 0) o.userData.lock = this.mesh(new THREE.CircleGeometry(it.r * 0.95, 6), addM('#ff3060', 1.2, 0.6), 0, 0, 0, o); }
        }
        break;
      }
      case 'bit': {
        const col = it.gold ? '#ffc030' : this.bitC, s = (d.ground ? 0.35 : 0.7) * (it.cache ? 1.8 : 1);
        const m = this.mesh(this.G.oct, this.bitM(col), 0, y0, 0, o); m.scale.set(s, s * 1.4, s); o.userData.spinY = m;
        const sp = sprite(col, s * 4, 0.4); sp.position.y = y0; o.add(sp);
        break;
      }
      case 'rock': {
        if (d.ground) {
          if (d.theme === 'stray') { const n = ['vitrine', 'statue', 'gcab', 'gclock'][(it.seed * 4) | 0]; const m = instance(n); m.rotation.y = it.seed * 6; if (n === 'gclock') m.scale.setScalar(1.2); o.add(m); }
          else if (it.seed < 0.5) { const m = instance('trike', { tint: ['#80c0ff', '#a0ffa0', '#ffff80'][(it.seed * 6) | 0] }); m.rotation.y = Math.PI; m.scale.setScalar(1.3); o.add(m); }
          else { const m = new THREE.MeshStandardMaterial({ color: '#ff6020', roughness: 0.6 }); for (let i = -1; i <= 1; i++) this.mesh(new THREE.ConeGeometry(0.35, 1.1, 10), m, i * 0.7, 0.55, 0, o); this.mesh(this.G.box, new THREE.MeshStandardMaterial({ color: '#f0f0f0' }), 0, 1.0, 0, o).scale.set(2, 0.3, 0.15); }
          const warn = sprite('#ff4020', 2.5, 0.5); warn.position.y = 2.4; o.add(warn);
        } else if (k === 'space') {
          const m = this.mesh(new THREE.DodecahedronGeometry(it.r, 1), new THREE.MeshStandardMaterial({ color: '#7a7470', roughness: 0.8, metalness: 0.3, flatShading: true }), 0, 0, 0, o); m.scale.set(1, 0.8, 1.2); m.rotation.set(it.seed * 9, it.seed * 5, 0); o.userData.spinY = m;
          o.add(sprite('#ff4020', it.r * 3, 0.25));
        } else {
          const im = new THREE.InstancedMesh(this.th?.shapes === 'spheres' ? this.G.sph : this.G.ico, this.rockM ||= dataMat({ body: 0.35, k: 1.3, round: true, edge: 0.5 }), 1);
          im.setMatrixAt(0, new THREE.Matrix4().makeScale(it.r, it.r, it.r)); im.setColorAt(0, C('#ff3040')); im.frustumCulled = false; o.add(im); o.userData.spinY = im;
          this.mesh(new THREE.IcosahedronGeometry(it.r * 1.15, 1), addM('#ff3040', 1.5, 0.5), 0, 0, 0, o).material.wireframe = true;
        }
        break;
      }
      case 'beam': {
        const len = 200, col = k === 'air' ? '#ff2010' : '#ff3080';
        const core = this.mesh(this.G.cyl, glowM(col, 6), 0, 0, 0, o); core.scale.set(0.25, len, 0.25);
        const halo = this.mesh(this.G.cyl, addM(col, 1.5, 0.35), 0, 0, 0, o); halo.scale.set(it.r, len, it.r);
        if (!it.vert) o.rotation.z = Math.PI / 2;
        break;
      }
      case 'foe': {
        const m = instance('leech', { glow: 1.5 }); m.scale.setScalar(it.r * 1.6); o.add(m); o.userData.spin = m;
        const sh = this.mesh(new THREE.OctahedronGeometry(it.r * 1.3), addM(this.foeC, 2, 0.8), 0, 0, 0, o); sh.material.wireframe = true; o.userData.spinY = sh;
        o.add(sprite(this.foeC, it.r * 5, 0.5));
        break;
      }
      case 'bolt': { this.mesh(this.G.sph, this.boltM ||= glowM('#ff4020', 6), 0, 0, 0, o).scale.set(0.6, 0.6, 3); o.add(sprite('#ff4020', 6, 1)); break; }
      case 'core': {
        const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), dataMat({ body: 0.25, k: 1.5 }), 1); im.setMatrixAt(0, new THREE.Matrix4().makeScale(it.r * 0.7, it.r * 0.7, it.r * 0.7)); im.setColorAt(0, C('#ff4060')); im.frustumCulled = false; o.add(im); o.userData.spinY = im; o.userData.im = im;
        o.userData.shield = this.mesh(new THREE.IcosahedronGeometry(it.r * 1.2, 2), holoMat('#40a0ff', 1.2, { freq: 1 }), 0, 0, 0, o);
        o.userData.rings = [0, 1, 2].map(i => this.mesh(new THREE.TorusGeometry(it.r * (1.4 + i * 0.3), 0.25, 6, 48), addM('#ff6080', 2), 0, 0, 0, o));
        o.add(sprite('#ff4060', 60, 0.4));
        break;
      }
    }
    this.group.add(o); return o;
  }
  bitM(c) { this.bm ||= {}; return this.bm[c] ||= glowM(c, 3); }

  // ------------------------------------------------------------ events
  event(e) {
    const c = this.c, fx = this.fx, P = it => [it.x, it.y + (this.d.ground ? 1 : 0), -it.s], me = [c.x, c.y + (this.d.ground ? 1 : 0), -c.s];
    const sc = this.d.ground ? 0.4 : 1;
    switch (e.type) {
      case 'fire': { const tz = -e.s; for (const s of [-1, 1]) fx.tracer(me[0] + s * 1.2, me[1], me[2] - 1, e.x, e.y, tz, c.furyT > 0 ? '#ff8040' : '#60f0ff', 0.18, 0.09, 6); if (e.hit) fx.burst(e.x, e.y, tz, '#80f0ff', { n: 6, sp: 14, s: 0.4, g: 0, life: 0.3 }); break; }
      case 'bit': fx.burst(...P(e.it), e.it.gold ? '#ffc030' : this.bitC, { n: 10, sp: 10 * sc, s: 0.35 * sc, g: 0, life: 0.35 }); break;
      case 'gate': { const v = this.views.get(e.it.id); if (v) v.userData.hit = 1; fx.burst(...me, this.gateC, { n: 24, sp: 16 * sc, s: 0.3 * sc, g: 0, life: 0.5 }); break; }
      case 'breach': fx.burst(...P(e.it), '#ff4060', { n: 60, sp: 40, s: 0.8, g: 0, life: 0.8 }); break;
      case 'kill': fx.burst(...P(e.it), this.foeC, { n: 40, sp: 30, s: 0.7, g: 0, life: 0.7 }); fx.flash(...P(e.it), '#ff8060', 14, 0.25); this.shake = Math.max(this.shake, 0.2); break;
      case 'hurt': this.shake = 0.6; fx.burst(...me, '#ff6040', { n: 30, sp: 14 * sc, s: 0.4 * sc, g: 0, life: 0.5 }); break;
      case 'bump': this.shake = 0.25; break;
    }
  }

  // other pilots in the same course
  setPeers(list) {
    const seen = new Set();
    for (const p of list) {
      seen.add(p.id); let v = this.peers.get(p.id);
      if (!v) { v = new THREE.Group(); const m = instance(this.d.craft && this.d.craft !== 'garvey' ? this.d.craft : 'icebreaker', { glow: 1.5, tint: p.color }); m.rotation.y = Math.PI; m.scale.setScalar(this.model ? this.model.scale.x : 1.2); m.userData.mat.userData.u.uLoc.value.set(0.3, 0.3, 0.4); v.add(m, sprite(p.color, 5, 0.8)); this.group.add(v); this.peers.set(p.id, v); v.position.set(p.x, p.y, -p.s); }
      v.userData.p = p;
    }
    for (const [id, v] of this.peers) if (!seen.has(id)) { v.removeFromParent(); this.peers.delete(id); }
  }

  update(dt, o = {}) {
    const c = this.c, d = this.d; this.t += dt; const t = this.t;
    for (const f of this.ticks) f(t, dt);
    // items
    const live = new Set();
    for (const it of c.items) {
      const ds = it.s - c.s;
      if (it.dead || ds > 420 || ds < -20 || (it.type === 'bit' && it.gone) || (it.type === 'bolt' && it.gone) || it.hidden) continue;
      live.add(it.id); let v = this.views.get(it.id); if (!v) this.views.set(it.id, v = this.view(it));
      const u = v.userData;
      if (it.type === 'beam') { const b = c.beamPos(it); v.position.set(it.vert ? b : 0, it.vert ? 0 : b, -it.s); }
      else v.position.set(it.x, it.y, -it.s);
      if (u.spin) u.spin.rotation.z = t * 1.5 + it.id;
      if (u.spinY) u.spinY.rotation.y = t * (it.type === 'bit' ? 3 : 0.6) + it.id;
      if (u.hit) { u.hit = Math.max(0.001, u.hit - dt * 3); v.scale.setScalar(1 + (1 - u.hit) * 0.4); v.visible = u.hit > 0.3; }
      if (u.wall) { u.wall.material.uniforms.uA.value = (it.open ? 0.15 : 1) * sat(1 - ds / 400) * (it.flash ? 2 : 1); if (u.lock) u.lock.visible = !it.open; }
      if (it.flash) { it.flash = Math.max(0, it.flash - dt * 6); if (it.type !== 'gate') v.scale.setScalar(1 + it.flash * 0.15); }
      if (it.type === 'core') { u.shield.visible = !!it.shield; u.shield.rotation.y = t * 0.3; u.rings.forEach((r, i) => r.rotation.set(t * (0.4 + i * 0.2), t * 0.3 * (i + 1), 0)); u.im.setColorAt(0, C(it.shield ? '#6080c0' : '#ff4060')); u.im.instanceColor.needsUpdate = true; }
      if (it.type === 'gate' && !u.hit) v.scale.setScalar(1);
    }
    for (const [id, v] of this.views) if (!live.has(id)) { v.removeFromParent(); this.views.delete(id); }

    // craft
    const roll = c.roll > 0 ? (1 - c.roll / T.rollSec) * Math.PI * 2 * -c.rollDir : 0;
    this.craft.position.set(c.x, c.y + (d.ground ? Math.abs(Math.sin(t * 20)) * 0.02 : 0), -c.s);
    this.bank = damp(this.bank || 0, -c.vx * (d.ground ? 0.02 : 0.035), 8, dt);
    this.craft.rotation.set(d.ground ? 0 : c.vy * 0.02, -c.vx * 0.012, this.bank + (d.ground ? 0 : roll));
    this.craft.visible = !(c.safe > 0 && !d.safe && Math.floor(t * 20) % 2 && !o.calm) && !o.hideCraft;
    if (this.engine) this.engine.scale.setScalar(this.engS * (c.boosting ? 1.8 : 1) * (0.9 + Math.sin(t * 40) * 0.1));
    if (this.chaser) this.chaser.position.set(Math.sin(t * 0.4) * 40, 20 + Math.cos(t * 0.3) * 10, -c.s - lerp(400, 60, c.chase));
    for (const v of this.peers.values()) { const p = v.userData.p; v.position.x = damp(v.position.x, p.x, 8, dt); v.position.y = damp(v.position.y, p.y, 8, dt); v.position.z = -p.s; v.visible = !p.down; if (p.fire && Math.random() < 0.3) this.fx.tracer(v.position.x, v.position.y, v.position.z, v.position.x * 0.3, v.position.y * 0.3, v.position.z - 90, p.color, 0.15, 0.08, 4); }

    // streaks
    const sp = c.speed / (d.speed * (c.pace || 1));
    if (d.kind !== 'road') for (const s of this.streaks) { let z = ((s[2] - c.s) % 200 + 200) % 200; const zz = -c.s - z + 10, len = c.speed * 0.06; this.fx.beam(s[0] + c.x * 0.5, s[1], zz, s[0] + c.x * 0.5, s[1], zz - len, 0.04, this.gateC, 0.35 * sp, 1.5); }

    // camera
    const cam = this.R.cam, k = o.snap ? 1000 : 10;
    const tx = c.x * (this.camD ? 0.85 : 1), ty = c.y * (this.camD ? 0.85 : 1) + this.camH;
    this.cam.x = damp(this.cam.x, tx, k, dt); this.cam.y = damp(this.cam.y, ty, k, dt); const tall = cam.aspect < 1 ? 1.5 : 1; this.cam.z = -c.s + (this.camD + (c.boosting ? 1.5 : 0) * (this.camD ? 1 : 0)) * tall;
    this.shake = Math.max(0, this.shake - dt * 1.8); const sh = this.shake * this.shake * (o.shake ?? 1) * (d.ground ? 0.3 : 1.2);
    cam.position.set(this.cam.x + Math.sin(t * 50) * sh, this.cam.y + Math.cos(t * 43) * sh, this.cam.z);
    cam.up.set(0, 1, 0); cam.lookAt(c.x * 0.9, c.y * 0.9 + this.camH * 0.4, -c.s - 40);
    if (!d.ground && o.motion !== 0) cam.rotateZ(this.bank * 0.3 * (o.motion ?? 1));
    const fov = (tall > 1 ? 80 : 68) + (o.motion === 0 ? 0 : clamp((sp - 1) * 22, -6, 14));
    if (Math.abs(cam.fov - fov) > 0.01 || cam.far !== 3000) { cam.fov = o.snap ? fov : damp(cam.fov, fov, 5, dt); cam.near = 0.3; cam.far = 3000; cam.updateProjectionMatrix(); }
    if (o.camHook) o.camHook(cam, this);
    this.R.focus(this.craft.position);
  }

  dispose() {
    this.group.removeFromParent();
    const shared = new Set(); for (const n of ['tower']) for (const g of geometry(n) || []) shared.add(g.g);
    this.group.traverse(o => {
      if (o.isInstancedMesh) { if (!shared.has(o.geometry)) o.geometry.dispose(); o.material.dispose(); o.dispose(); return; }
      if (o.geometry && !o.isSprite && !o.parent?.userData.model) o.geometry.dispose();
      if (o.material && (o.isSprite || o.material.isShaderMaterial && !o.material.uniforms?.uBake || o.material.isMeshBasicMaterial || o.parent?.userData.model && o.material.userData.u)) o.material.dispose();
    });
    for (const g of Object.values(this.G || {})) g.dispose();
  }
}
