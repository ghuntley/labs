// The four Blender-built ship classes, dressed in plated, weathered, marked hulls.
import * as THREE from './three.js';
import { loadPack, U, ADD } from './core.js';
import { Library, Materials, Decals, Shells, surface, variant, geometry, solid, prepare } from './pbr.js';

// hull, dark, trim, gold, glow, engine, glass, paint; then wear and age
export const CLASSES = {
  cruiser: { pal: [[.62, .60, .56], [.10, .10, .11], [.62, .62, .64], [1, .70, .32], [1, .78, .5], [.45, .7, 1], [.3, .5, .8], [.42, .06, .05]], tile: 3.6, age: .35, wear: .5, flare: 4 },
  liner: { pal: [[.78, .77, .74], [.11, .11, .12], [.7, .7, .72], [1, .72, .36], [1, .82, .6], [.5, .75, 1], [.3, .5, .8], [.5, .07, .06]], tile: 4, age: .15, wear: .25, flare: 2.6 },
  trader: { pal: [[.60, .55, .47], [.13, .12, .11], [.6, .58, .55], [.85, .55, .25], [1, .75, .45], [1, .55, .25], [.3, .5, .8], [.75, .28, .06]], tile: 3.2, age: .85, wear: 1, flare: 2.6 },
  escort: { pal: [[.34, .37, .41], [.09, .09, .10], [.65, .65, .68], [.95, .66, .3], [1, .8, .55], [.5, .7, 1], [.3, .5, .8], [.6, .09, .07]], tile: 2.4, age: .5, wear: .7, flare: 2.2 },
};
const SLOTS = ['hull', 'dark', 'trim', 'gold', 'glow', 'engine', 'glass', 'paint'];

// Markings, in Blender coordinates (x right, y forward, z up) as the ships were modelled.
const B = (x, y, z) => [x, z, -y];
function mark(D, kind) {
  const s = D.n;
  const top = (cell, x, y, z, size, o) => D.add(cell, B(x, y, z), [0, 1, 0], [0, 0, -1], size, o);
  // on both flanks, reading left to right from either side
  const flanks = (cell, x, y, z, size, o) => { for (const k of [1, -1]) D.add(cell, B(k * x, y, z), [k, 0, 0], [0, 1, 0], size, o); };
  const gold = { a: [.85, .55, .16], b: [.8, .78, .72], metal: .6, rough: .35, worn: .15 };
  const ink = { a: [.05, .05, .06], rough: .5 }, chalk = { a: [.75, .75, .72], rough: .5 };
  const soot = { rough: .9, alpha: .9 };
  if (kind === 'cruiser') {
    for (const k of [1, -1]) top('empire', k * 3.15, -7.3, .36, 1.5, { ...gold, a: [.6, .08, .05], metal: .2, b: [.9, .65, .25], depth: .3 });
    flanks('navy', 1.25, -6.1, 2.25, [2.6, 1.3], { ...ink, depth: .5 });
    flanks('empire', 2.0, 1.6, .55, .62, { ...gold, depth: .9 });
    top('chevron', 0, 8.3, .7, .8, { ...chalk, a: [.5, .07, .05], depth: .5 });
    for (const k of [1, -1]) top('scorch', k * 4.6, -10.6, .8, 2.2, { ...soot, depth: 1.2 });
    flanks('num', 5.5, -6.2, 0, 1.1, { ...ink, depth: .5 });
  } else if (kind === 'liner') {
    flanks('empire', 1.5, 6.6, .75, 1.0, { ...gold, depth: 1 });
    flanks('num', 1.9, -1.2, 1.05, .9, { ...ink, a: [.4, .06, .05], depth: .8 });
    top('scorch', 0, -9.6, 1, 3, { ...soot, alpha: .6, depth: 2.5 });
    top('foundation', 0, 8, 1, 1.0, { a: [.1, .2, .4], b: [.9, .65, .25], depth: .8, worn: .1 });
  } else if (kind === 'trader') {
    flanks('farstar', 4.15, .2, -.25, [3.4, 3.0], { ...chalk, depth: .5, worn: .45 });
    flanks('foundation', 2.2, 4.3, .1, 1.5, { a: [.08, .22, .4], b: [.95, .6, .15], depth: .8, worn: .4 });
    flanks('hazard', 4.15, -3.2, -1.05, [2.4, 1.2], { a: [.8, .55, .05], b: [.04, .04, .04], depth: .5, worn: .5 });
    flanks('cargo', 4.15, -3.2, .1, 1.3, { ...chalk, depth: .5 });
    for (const k of [1, -1]) { top('scorch', k * 4.4, -9.3, 1.6, 2.6, { ...soot, depth: 1.6 }); top('nostep', k * 3.05, 1.2, 1, 1.6, { ...ink, a: [.5, .06, .04], depth: .4 }); }
    top('oil', .8, -3, 1.4, 3, { rough: .3, depth: .8 });
    flanks('drip', 4.15, -1, -.2, [3, 2.4], { rough: .8, alpha: .8, depth: .5 });
  } else {
    for (const k of [1, -1]) top(k > 0 ? 'empire' : 'num', k * 2.9, -3.0, -.4, 1.3, { ...(k > 0 ? gold : chalk), depth: .5 });
    flanks('chevron', 1.2, 1.8, .1, .8, { ...chalk, depth: .8 });
    top('scorch', 0, -4.6, .5, 2.4, { ...soot, depth: 1.2 });
  }
  return [s, D.n - s];
}

// Centre and radius of each engine bell that faces aft.
function nozzles(m, slot) {
  const by = new Map();
  for (let i = 0; i < m.slot.length; i++) if (m.slot[i] === slot) {
    let b = by.get(m.part[i]); if (!b) by.set(m.part[i], b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
    for (let c = 0; c < 3; c++) { b[c] = Math.min(b[c], m.pos[i * 3 + c]); b[c + 3] = Math.max(b[c + 3], m.pos[i * 3 + c]); }
  }
  return [...by.values()].map(b => ({ x: (b[0] + b[3]) / 2, y: (b[1] + b[4]) / 2, z: b[5], r: (b[3] - b[0]) / 2 })).filter(j => j.z > 0);
}

let shared = null;
// Geometry, textures and markings are loaded once and shared by every view.
export function fleet(gfx) {
  const size = gfx.q.tex;
  if (shared && shared.size === size) return shared.ready;
  const old = shared;
  const F = shared = { size, geo: {}, dec: {}, jets: {} };
  F.ready = (async () => {
    const kinds = Object.keys(CLASSES);
    const [lib, ...packs] = await Promise.all([new Library(gfx, ['hull', 'trim'], size).load(), ...kinds.map(loadPack)]);
    F.lib = lib; F.mats = new Materials(lib, 32); F.decals = new Decals(64); F.shells = new Shells(4096);
    for (let i = 0; i < kinds.length; i++) {
      const k = kinds[i], C = CLASSES[k], P = C.pal, t = C.tile, d = t * 0.014, sc = (c, f) => c.map(v => v * f);
      const base = F.mats.t.n, common = { wear: C.wear, wearWidth: t * 0.012, imperf: 0.5 + C.age * 0.5 };
      F.mats.add(k + '.hull', { ...common, tex: 'hull', tile: t, depth: d, col: sc(P[0], 1.9), metal: 0.6, rough: 0.8, detail: 0.6, bump: 0.8 });
      F.mats.add(k + '.dark', { ...common, tex: 'hull', tile: t * 0.7, depth: d, col: sc(P[1], 2.2), metal: 1.2, rough: 0.9 });
      F.mats.add(k + '.trim', { ...common, tex: 'trim', tile: t * 0.4, depth: d * 0.3, col: sc(P[2], 1.5), metal: 1, rough: 0.7 });
      F.mats.add(k + '.gold', { ...common, tex: 'trim', tile: t * 0.4, depth: 0, col: sc(P[3], 1.6), metal: 1, rough: 0.55, wear: 0 });
      F.mats.add(k + '.glow', { kind: 'glow', col: P[4], emit: 5 });
      F.mats.add(k + '.engine', { kind: 'glow', col: P[5], emit: 9 });
      F.mats.add(k + '.glass', { kind: 'glass', tex: 'trim', tile: t, col: P[6], emit: 0.35, roughAdd: 0.06, wear: 0, weather: 0, depth: 0 });
      F.mats.add(k + '.paint', { ...common, tex: 'hull', tile: t, depth: d, col: sc(P[7], 2), metal: 0.1, rough: 0.8, wear: C.wear + 0.3 });
      F.dec[k] = mark(F.decals, k);
      const pk = packs[i], map = pk.slots.map(n => SLOTS.indexOf(n));
      const R = prepare(pk.models[k], { depth: s => [0, 1, 7].includes(map[s]) ? d : map[s] === 2 ? d * 0.3 : 0, least: d * 0.3, seed: i * 7 });
      F.geo[k] = geometry(R, F.shells, { mat: s => base + map[s] });
      F.jets[k] = nozzles(pk.models[k], map.indexOf(5));
      await new Promise(r => setTimeout(r, 0)); // let a frame through between hulls
    }
    if (old) old.ready.then(() => { old.lib.dispose(); old.mats.dispose(); old.decals.dispose(); old.shells.dispose(); Object.values(old.geo).forEach(g => g.dispose()); }, () => {});
    return F;
  })();
  F.ready.catch(() => { if (shared === F) shared = null; });
  return F.ready;
}

// Dresses ships for one scene's light.
export class Yard {
  constructor(gfx, F, light) { this.F = F; this.base = surface(gfx, light, F); this.mats = {}; this.own = []; }
  mat(kind) { return this.mats[kind] ||= variant(this.base, { uDec: new THREE.Vector2(...this.F.dec[kind]), uAge: CLASSES[kind].age }); }
  make(kind, own = false) {
    let m = this.mat(kind);
    if (own) { m = variant(m, { uPower: 1 }); this.own.push(m); }
    return solid(this.F.geo[kind], m);
  }
  clear() { this.own.forEach(m => m.dispose()); this.own = []; }
  dispose() { this.clear(); Object.values(this.mats).forEach(m => m.dispose()); this.base.dispose(); }
}

export function flare(color, size) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...ADD, uniforms: { uC: U(new THREE.Color(...color)), uS: U(size), uA: U(1) },
    vertexShader: `uniform float uS; varying vec2 vP; void main(){ vP=position.xy; vec4 c=modelViewMatrix*vec4(0,0,0,1); float sc=length(modelMatrix[0].xyz); c.xy+=position.xy*uS*sc; gl_Position=projectionMatrix*c; }`,
    fragmentShader: `uniform vec3 uC; uniform float uA; varying vec2 vP; void main(){ float r=dot(vP,vP); float g=exp(-r*30.)*3.+exp(-r*6.)*.3+exp(-abs(vP.y)*40.)*exp(-abs(vP.x)*3.)*.4; gl_FragColor=vec4(uC*g*uA*smoothstep(1.,.5,r),1.); }` }));
  m.frustumCulled = false; m.renderOrder = 3; return m;
}

// Exhaust as a glowing volume, integrated along each view ray inside a bounding cylinder.
// Lies along +z from the nozzle.
export function plume(color, r, len) {
  const g = new THREE.CylinderGeometry(r * 2.2, r * 2.2, len, 12, 1).rotateX(Math.PI / 2).translate(0, 0, len / 2);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, side: THREE.BackSide, uniforms: { uC: U(new THREE.Color(...color)), uA: U(1), uTime: U(0), uDim: U(new THREE.Vector2(r, len)) },
    vertexShader: `varying vec3 vP, vE; void main(){ vP=position; vE=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform vec3 uC; uniform float uA,uTime; uniform vec2 uDim; varying vec3 vP,vE;
    void main(){
      vec3 d=normalize(vP-vE); float R=uDim.x*2.2;
      float a=dot(d.xy,d.xy), b=dot(vE.xy,d.xy), c=dot(vE.xy,vE.xy)-R*R, h=b*b-a*c;
      if(h<=0.||a<1e-8) discard; h=sqrt(h);
      float t0=max((-b-h)/a,0.), t1=(-b+h)/a;
      if(abs(d.z)>1e-5){ float za=-vE.z/d.z, zb=(uDim.y-vE.z)/d.z; t0=max(t0,min(za,zb)); t1=min(t1,max(za,zb)); }
      if(t1<=t0) discard;
      float ds=(t1-t0)/10.; vec3 acc=vec3(0.);
      for(int i=0;i<10;i++){
        vec3 p=vE+d*(t0+ds*(float(i)+.5)); float z=p.z/uDim.y;
        float w=uDim.x*(.75+.9*z)*(.9+.1*sin(z*28.-uTime*20.));
        float k=exp(-dot(p.xy,p.xy)/(w*w*.5))*(1.-z)*(1.-z)*smoothstep(0.,.04,z);
        acc+=mix(uC,vec3(1.),exp(-z*6.)*.6)*k;
      }
      gl_FragColor=vec4(acc*ds/uDim.x*uA*.9,1.);
    }` }));
  m.renderOrder = 3; return m;
}
