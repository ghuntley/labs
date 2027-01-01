// Streams course rows into merged static chunks and animates what moves.
import * as THREE from 'three';
import { Kit, G, U, shade, blend } from './kit.js';
import { HALF, rng, isWater, itemX, laneFlow, trainX, trainSignal, diveWarn, diveDepth, mod } from './course.js';
import { LOOKS, obstacle, scenery, tuft, reeds } from './scenery.js';
import { vehicleGeo, trainGeo, floatGeo, turtleGeo, padGeo, flyGeo, wingGeo, anchorGeo, anchorRingGeo } from './models.js';

export const WATER_Y = -0.26;
const CHUNK = 6;
const SPAN = 34;

const waterVert = `
attribute vec3 flow; varying vec3 vW; varying vec3 vFlow; varying float vFogDepth;
void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vFlow = flow;
  vec4 mv = viewMatrix * w; vFogDepth = -mv.z; gl_Position = projectionMatrix * mv; }`;
const waterFrag = `
uniform float uTime; uniform vec3 uShallow; uniform vec3 uDeep; uniform vec3 uFoam; uniform vec3 uSky; uniform vec3 fogColor;
uniform float fogNear; uniform float fogFar; uniform float uNight;
varying vec3 vW; varying vec3 vFlow; varying float vFogDepth;
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
void main(){
  // vFlow: x = signed speed, y = 0..1 across the channel edge distance, z = lane seed
  vec2 p = vW.xz;
  float sp = vFlow.x;
  vec2 q = vec2(p.x - uTime*sp, p.y);
  float n = vn(q*vec2(0.35,1.1)) * 0.65 + vn(q*vec2(0.9,2.2)+7.0) * 0.35;
  float edge = vFlow.y;
  vec3 col = mix(uShallow, uDeep, clamp(smoothstep(0.1, 2.2, edge) * 0.8 + (n-0.5)*0.7, 0.0, 1.0));
  // Long soft streaks ride the current.
  float s = vn(vec2(q.x*0.45, q.y*5.0 + vFlow.z));
  float s2 = vn(vec2(q.x*1.1 + 3.0, q.y*9.0));
  float moving = min(1.0, abs(sp)*0.7);
  float streak = smoothstep(0.70, 0.80, s) * smoothstep(0.35, 0.6, s2) * (0.15 + 0.6*moving);
  // Rounded ripple dashes.
  vec2 cell = vec2(q.x*0.8, q.y*2.0);
  vec2 id = floor(cell); vec2 f = fract(cell) - 0.5;
  float rnd = h21(id);
  f.x += (rnd-0.5)*0.4;
  float dash = smoothstep(0.05, 0.0, abs(length(f*vec2(1.0,2.6)) - 0.22)) * step(0.0, f.y+0.02) * step(0.72, rnd);
  dash *= 0.5 + 0.5*sin(uTime*2.0 + rnd*40.0);
  float lap = edge + (vn(vec2(p.x*1.2 + uTime*0.3, floor(p.y))) - 0.5) * 0.25 + sin(uTime*1.6 + p.x*0.9)*0.05;
  float foam = smoothstep(0.2, 0.15, lap);
  float ring = smoothstep(0.05, 0.0, abs(lap - 0.42 - 0.08*sin(uTime*1.3))) * 0.35;
  col = mix(col, uSky, 0.08 + 0.1*n);
  col = mix(col, uFoam, clamp(streak*0.5 + dash*0.45 + foam*0.8 + ring, 0.0, 1.0));
  float fg = smoothstep(fogNear, fogFar, vFogDepth);
  gl_FragColor = vec4(mix(col, fogColor, fg), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Scenery {
  constructor(scene, mat, { density = 1 } = {}) {
    this.scene = scene;
    this.mat = mat;
    this.density = density;
    this.chunks = new Map();
    this.movers = new Map(); // row -> objects
    this.course = null;
    this.fog = scene.fog;
    this.water = LOOKS.map(L => new THREE.ShaderMaterial({
      vertexShader: waterVert, fragmentShader: waterFrag,
      uniforms: {
        uTime: U.uTime, uShallow: { value: new THREE.Color(L.water) }, uDeep: { value: new THREE.Color(L.deep) },
        uFoam: { value: new THREE.Color(L.foam).multiplyScalar(L.night ? 0.8 : 1) }, uSky: { value: new THREE.Color(L.fog) },
        fogColor: { value: this.fog.color }, fogNear: { value: 30 }, fogFar: { value: 80 }, uNight: { value: L.night },
      },
    }));
    this.pool = new Map();
    this.group = new THREE.Group();
    scene.add(this.group);
    this.knocked = new Map();
    this.shadows = true;
  }

  setCourse(course) {
    if (course === this.course) return;
    this.clear();
    this.course = course;
  }
  clear() {
    for (const c of this.chunks.values()) this.dropChunk(c);
    this.chunks.clear();
    for (const m of this.movers.values()) this.dropMovers(m);
    this.movers.clear();
    this.knocked.clear();
  }
  dropChunk(c) {
    for (const m of c.children) { m.geometry.dispose(); }
    this.group.remove(c);
  }
  take(geo) {
    let list = this.pool.get(geo);
    let m = list?.pop();
    if (!m) { m = new THREE.Mesh(geo, this.mat); }
    m.castShadow = this.shadows;
    m.receiveShadow = false;
    m.visible = true;
    m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1);
    this.group.add(m);
    return m;
  }
  give(m) {
    this.group.remove(m);
    let list = this.pool.get(m.geometry);
    if (!list) this.pool.set(m.geometry, (list = []));
    if (list.length < 30) list.push(m);
  }
  dropMovers(ms) { for (const o of ms.objs) for (const m of o.meshes) this.give(m); }

  // ------------------------------------------------------------ static
  buildChunk(ci) {
    const k = new Kit();
    const grp = new THREE.Group();
    const water = new Map();
    const r0 = ci * CHUNK;
    grp.userData.lights = this.lights = [];
    for (let row = r0; row < r0 + CHUNK; row++) this.buildRow(k, row, water);
    const mesh = new THREE.Mesh(k.build(), this.mat);
    mesh.receiveShadow = true;
    mesh.castShadow = this.shadows;
    grp.add(mesh);
    for (const [b, w] of water) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(w.p, 3));
      g.setAttribute('flow', new THREE.Float32BufferAttribute(w.f, 3));
      g.setIndex(w.i);
      grp.add(new THREE.Mesh(g, this.water[b]));
    }
    this.group.add(grp);
    return grp;
  }

  buildRow(k, row, water) {
    const c = this.course, lane = c.row(row), L = LOOKS[lane.biome];
    const prev = c.row(row - 1), next = c.row(row + 1);
    const z = -row, r = rng(lane.seed);
    const b = lane.biome;
    const W = HALF + 0.5;

    if (lane.type === 'grass') {
      const base = L.grass[mod(row, 2)];
      // Mottled strip.
      const step = 1;
      // Outside the field the ground darkens, framing the play space.
      const outer = blend(base, L.edge, 0.8), deep = blend(L.edge, 0x000000, 0.12);
      k.tileX(outer, base, -W - 1.5, z - 0.5, -W, z + 0.5);
      k.tileX(base, outer, W, z - 0.5, W + 1.5, z + 0.5);
      k.tileX(deep, outer, -W - 12, z - 0.5, -W - 1.5, z + 0.5);
      k.tileX(outer, deep, W + 1.5, z - 0.5, W + 12, z + 0.5);
      k.tile(deep, -SPAN - 30, z - 0.5, -W - 12, z + 0.5, 0);
      k.tile(deep, W + 12, z - 0.5, SPAN + 30, z + 0.5, 0);
      for (let x = -W; x < W; x += step) {
        const wave = Math.sin(x * 0.9 + row * 0.7) * 0.5 + Math.sin(x * 0.37 - row * 1.3) * 0.5;
        let col = blend(base, L.grass[1 - mod(row, 2)], 0.3 + wave * 0.3 + r() * 0.25);
        if (b === 2) {
          col = shade(base, ((x + W + row) % 2 ? 0.96 : 1.03) + r() * 0.03);
          k.tile(shade(base, 0.8), x, z - 0.5, x + step, z + 0.5, 0);
          k.tile(col, x + 0.03, z - 0.47, x + step - 0.03, z + 0.47, 0.004);
        } else k.tile(col, x, z - 0.5, x + step, z + 0.5, 0);
      }
      if (b !== 2) for (const s of [-1, 1]) for (let i = 0; i < 2; i++) k.add(G.cyl(1, 6), blend(L.kerb, base, 0.35), s * (W + 0.15), 0.01, z - 0.25 + i * 0.5, 0.09, 0.03, 0.13);
      if (row < -2) this.home(k, row, z, r, L);
      if (lane.gate) this.gate(k, lane, z, L);
      if (b === 2 && r.chance(0.3)) this.lights.push([r.range(-4, 4), z, r.pick(L.flowers), 4.5, 0.5]);
      if (row === 0) { // start line
        for (let i = 0; i < 22; i++) for (let j = 0; j < 2; j++) k.tile((i + j) % 2 ? 0x2a2a3a : 0xffffff, -W + i * 0.5, z - 0.5 + j * 0.25 - 0.0, -W + i * 0.5 + 0.5, z - 0.25 + j * 0.25, 0.012);
      }
      for (const bx of lane.blocks) { k.push(bx, 0, z); obstacle(k, b, r); k.pop(); }
      // Verges.
      const nearGate = lane.gate || next.gate || prev.gate;
      const dens = this.density;
      for (const s of [-1, 1]) {
        if (!nearGate) {
          // A low border so the edge of the field reads clearly.
          if (b === 2) { k.box(L.kerb, s * (W + 0.12), 0.06, z, 0.24, 0.12, 1); }
          else if (r.chance(0.55)) { k.push(s * (W + 0.35 + r() * 0.2), 0, z + r.range(-0.3, 0.3)); k.add(G.rock(r.int(1, 5)), b === 3 ? 0xffffff : b === 4 ? 0xc8885a : 0xb8b0a0, 0, 0.05, 0, 0.22, 0.16, 0.2); k.pop(); }
        }
        let sx = W + (nearGate ? 2.6 : 1.3) + r() * 1.2;
        const tall = !(isWater(next) || next.type !== 'grass' || prev.type !== 'grass');
        while (sx < 24) {
          const far = Math.min(1, (sx - W) / 16);
          const gap = (b === 2 ? (far < 0.2 ? 3.2 : 4.2) : 2.6 + far * 1.5) / Math.sqrt(dens);
          if (r.chance(b === 2 && far >= 0.2 ? 0.5 : 0.62 * Math.min(1, dens + 0.2)) && (tall || far > 0.25 || r.chance(0.3))) {
            if (!(b === 2 && far >= 0.2 && (isOpen(c, row + 1) || isOpen(c, row + 2) || isOpen(c, row - 1)))) {
              const px = s * (sx + (b === 2 && far >= 0.2 ? 1.5 : 0)), pz = z + r.range(-0.3, 0.3);
              k.push(px, 0, pz);
              const light = scenery(k, b, r, b === 2 ? (sx < W + 3.5 ? 0.1 : Math.max(0.25, far)) : far);
              k.pop();
              if (light && Math.abs(px) < 16) this.lights.push([px - s * 0.8, pz + 0.6, light, far < 0.2 && sx < W + 3.5 ? 5 : 6]);
            }
          }
          sx += gap * r.range(0.8, 1.5);
        }
      }
      if (b === 1) for (let i = 0; i < 16 * dens; i++) {
        // Drifts of fallen leaves.
        k.add(G.cyl(1, 5), r.pick(L.flowers), r.range(-12, 12), 0.012, z + r.range(-0.5, 0.5), 0.09, 0.01, 0.06, 0, r() * 3, 0);
      }
      const tufts = Math.round(9 * dens);
      for (let i = 0; i < tufts; i++) {
        const tx = r.range(-14, 14), tz = z + r.range(-0.45, 0.45);
        if (lane.gate || row === 0 || lane.blocks.includes(Math.round(tx))) continue;
        if (Math.abs(tx) < W && r.chance(0.45)) continue;
        tuft(k, b, r, tx, tz);
      }
      // Banks down to the water.
      for (const [n, d] of [[next, -1], [prev, 1]]) {
        if (!isWater(n)) continue;
        const ez = z + d * 0.5;
        k.box([shade(L.dirt, 0.55), L.dirt], 0, -0.4, ez - d * 0.1, SPAN * 2, 0.8, 0.2);
        if (b === 2) k.box(L.kerb, 0, -0.02, ez - d * 0.1, SPAN * 2, 0.1, 0.28);
        else {
          // Soft, uneven lip of turf over a muddy bank.
          const lip = blend(base, L.edge, 0.45), z0 = d < 0 ? ez : ez - 0.3, z1 = d < 0 ? ez + 0.3 : ez;
          k.tile(d < 0 ? base : lip, -W - 12, z0, W + 12, z1, 0.008, d < 0 ? lip : base);
          for (let x = -16; x < 16; x += r.range(0.5, 0.9) / Math.max(0.6, dens)) {
            k.add(G.ball(6, 3), blend(lip, L.dirt, r() * 0.35), x, -0.07, ez - d * 0.02, r.range(0.35, 0.6), 0.1, 0.13);
          }
        }
        for (let i = 0; i < 10 * dens; i++) {
          const rx = r.range(-20, 20);
          if (Math.abs(rx) < W + 0.3) { if (r.chance(0.5) && b !== 2) k.add(G.rock(r.int(1, 5)), b === 3 ? 0xdfeeff : 0xa89a88, rx, -0.22, ez + d * 0.05, 0.2, 0.14, 0.14); continue; }
          reeds(k, b, r, rx, ez + d * 0.15);
        }
      }
    } else if (lane.type === 'road') {
      const col = blend(L.road, 0x000000, (mod(row, 2)) * 0.06);
      k.tile(col, -90, z - 0.5, 90, z + 0.5, -0.04);
      for (let i = 0; i < 6; i++) { const px = r.range(-20, 20); k.tile(shade(col, r.chance(0.5) ? 0.9 : 1.08), px, z - r.range(0.1, 0.4), px + r.range(0.6, 2), z + r.range(0.1, 0.4), -0.036); }
      if (next.type === 'road') {
        const dbl = next.dir !== lane.dir && lane.style !== 'calm' && b !== 0;
        if (lane.pulse || next.pulse) for (let x = -SPAN; x < SPAN; x += 1) k.tile(0xffc21f, x, z - 0.53, x + 0.5, z - 0.47, -0.03);
        else if (dbl) { k.tile(0xffc94a, -SPAN, z - 0.58, SPAN, z - 0.53, -0.03); k.tile(0xffc94a, -SPAN, z - 0.47, SPAN, z - 0.42, -0.03); }
        else for (let x = -SPAN; x < SPAN; x += 2) k.tile(L.line, x, z - 0.54, x + 1, z - 0.46, -0.03);
      }
      for (const [n, d] of [[next, -1], [prev, 1]]) {
        if (n.type === 'road') continue;
        k.box(L.kerb, 0, -0.01, z + d * 0.5, SPAN * 2, 0.1, 0.16);
        k.tile(L.line, -SPAN, z + d * 0.36 - 0.025, SPAN, z + d * 0.36 + 0.025, -0.03);
      }
      if (lane.style === 'fast') {
        // Chevrons warn that this lane is quick.
        for (let x = -SPAN; x < SPAN; x += 6) for (const s of [-1, 1]) {
          k.push(x, -0.03, z, 0);
          k.box(blend(L.road, 0xffc21f, 0.55), 0, 0, s * 0.13, 0.5, 0.005, 0.1, 0, s * lane.dir * 0.7, 0);
          k.pop();
        }
      }
      // Hatching marks the edge of the field.
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.box(blend(L.road, L.line, 0.35), s * (W + 0.25), -0.032, z - 0.3 + i * 0.3, 0.4, 0.005, 0.08, 0, 0.6, 0);
    } else if (lane.type === 'rail') {
      k.tile(L.bed, -90, z - 0.5, 90, z + 0.5, -0.03);
      for (let x = -SPAN; x < SPAN; x += 0.7) k.box(0x6a4a3a, x + mod(row, 2) * 0.3, 0.0, z, 0.26, 0.07, 0.86);
      for (const s of [-1, 1]) { k.box(0x8a8f9a, 0, 0.08, z + s * 0.27, SPAN * 2, 0.1, 0.07); k.box(0xd8dde6, 0, 0.135, z + s * 0.27, SPAN * 2, 0.02, 0.05); }
      for (const s of [-1, 1]) {
        // Crossing signal.
        const sx = s * (W + 0.7), sz = z + 0.42;
        if (prev.type === 'rail' && s < 0) continue;
        k.cyl(0xeeeeee, sx, 0.8, sz, 0.05, 1.6, 1, 6);
        for (let i = 0; i < 4; i++) k.cyl(0x222222, sx, 0.2 + i * 0.4, sz, 0.055, 0.2, 1, 6);
        k.rbox(0x222222, sx, 1.45, sz, 0.62, 0.28, 0.1, 0.05, 0, 0, 0, 1);
        for (const a of [-0.7, 0.7]) k.box(0xffffff, sx, 1.85, sz, 0.75, 0.13, 0.04, 0, 0, a);
        for (const a of [-0.7, 0.7]) k.box(0xe8402f, sx, 1.85, sz + 0.005, 0.2, 0.14, 0.045, 0, 0, a);
      }
    } else if (isWater(lane)) {
      let w = water.get(b);
      if (!w) water.set(b, (w = { p: [], f: [], i: [] }));
      // Distance to the nearest bank, per vertex row.
      let up = 0, dn = 0;
      while (up < 4 && isWater(c.row(row + up + 1))) up++;
      while (dn < 4 && isWater(c.row(row - dn - 1))) dn++;
      const sp = lane.type === 'river' ? lane.dir * lane.speed : 0.15;
      const n0 = w.p.length / 3;
      const slices = 2;
      for (let j = 0; j <= slices; j++) {
        const v = j / slices; // 0 near edge .. 1 far edge
        const e = Math.min(dn + v, up + 1 - v);
        for (const x of [-90, 90]) { w.p.push(x, WATER_Y, z + 0.5 - v); w.f.push(sp, e, (row % 7) * 3.1); }
      }
      for (let j = 0; j < slices; j++) { const a = n0 + j * 2; w.i.push(a, a + 1, a + 3, a, a + 3, a + 2); }
      // Rocks pinch the channel outside the field.
      for (const s of [-1, 1]) {
        if (r.chance(0.7)) {
          const rc = b === 3 ? 0xdfeeff : b === 2 ? 0x555a88 : b === 4 ? 0xc8703a : 0x9a9488;
          k.add(G.rock(r.int(1, 5)), [shade(rc, 0.6), rc], s * (W + 1.6 + r() * 2.5), WATER_Y, z + r.range(-0.3, 0.3), r.range(0.3, 0.6), r.range(0.3, 0.55), 0.4);
        }
        // Edge buoys mark where the current carries you away.
        k.ball(0xff5a4a, s * (W + 0.55), WATER_Y + 0.05, z, 0.13, 0.13, 0.13, 0, 0, 0, 0);
        k.cyl(0xffffff, s * (W + 0.55), WATER_Y + 0.2, z, 0.04, 0.16, 1, 5);
      }
      if (lane.type === 'pond') for (let i = 0; i < 8; i++) {
        const px = (r.chance(0.5) ? -1 : 1) * r.range(W + 1, 18);
        k.add(G.cyl(1, 9), b === 3 ? 0xcfeaff : b === 2 ? 0x1f7a7a : 0x4a9a48, px, WATER_Y + 0.02, z + r.range(-0.3, 0.3), 0.3, 0.03, 0.3);
      }
    }
  }

  // The home pond and crowd barriers behind the start line.
  home(k, row, z, r, L) {
    if (row === -3) {
      for (let x = -9; x <= 9; x += 1.5) {
        if (Math.abs(x) < 1) continue;
        k.cyl(0xffffff, x, 0.3, z, 0.05, 0.6, 1, 6);
        if (x + 1.5 <= 9 && Math.abs(x + 1.5) >= 1) { k.box(0xff4b6a, x + 0.75, 0.5, z, 1.5, 0.07, 0.05); k.box(0xffffff, x + 0.75, 0.3, z, 1.5, 0.07, 0.05); }
      }
      return;
    }
    if (row === -8) {
      k.add(G.cyl(1, 28), 0xd8c890, 0, 0.0, z, 6.4, 0.03, 3.6);
      k.add(G.cyl(1, 28), 0x3aa8d0, 0, 0.012, z, 6, 0.03, 3.3);
      k.add(G.cyl(1, 28), 0x2a90c4, 0.5, 0.02, z, 4.4, 0.03, 2.3);
      for (let i = 0; i < 12; i++) {
        const a = i * 2.4, d = 1 + (i % 4) * 1.1;
        k.add(G.cyl(1, 10), i % 2 ? 0x4fae48 : 0x62c048, Math.cos(a) * d * 1.2, 0.05, z + Math.sin(a) * d * 0.6, 0.42, 0.04, 0.42);
        if (i % 3 === 0) k.ball(0xffa8d0, Math.cos(a) * d * 1.2, 0.14, z + Math.sin(a) * d * 0.6, 0.14, 0.1, 0.14, 0, 0, 0, 0);
      }
      for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; k.push(Math.cos(a) * 6.3, 0.2, z + Math.sin(a) * 3.5); if (i % 2) reeds(k, 0, r, 0, 0); else k.add(G.rock(1 + (i % 4)), 0xa8a090, 0, -0.15, 0, 0.4, 0.25, 0.3); k.pop(); }
      return;
    }
    if (row < -12 || row === -5) for (let i = 0; i < (row < -12 ? 3 : 0); i++) { k.push(r.range(-8, 8), 0, z); scenery(k, 0, r, row < -14 ? 0.5 : 0.05); k.pop(); }
  }

  gate(k, lane, z, L) {
    const W = HALF + 0.5;
    for (let i = 0; i < 22; i++) for (let j = 0; j < 2; j++) k.tile((i + j) % 2 ? 0x2a2a3a : 0xffffff, -W + i * 0.5, z - 0.25 + j * 0.25, -W + i * 0.5 + 0.5, z + j * 0.25, 0.012);
    const colA = 0xff4b6a, colB = 0xffd21f;
    for (const s of [-1, 1]) {
      const x = s * (W + 0.8);
      k.rbox(0x4a4a6a, x, 0.2, z, 0.9, 0.4, 0.9, 0.08, 0, 0, 0, 1);
      for (let i = 0; i < 8; i++) k.cyl(i % 2 ? 0xffffff : colA, x, 0.6 + i * 0.42, z, 0.2, 0.42, 1, 10);
      k.fx(0.6).ball(colB, x, 4.0, z, 0.36).fx(0);
      // Balloons.
      for (let i = 0; i < 4; i++) {
        const bx = x + s * (0.5 + (i % 2) * 0.4), by = 2.6 + i * 0.35 + (i % 2) * 0.3, bz = z + (i - 1.5) * 0.3;
        k.limb(0xffffff, x, 1.2, z, bx, by - 0.3, bz, 0.012, 0.012, 3);
        k.ball([0x3ad0ff, 0xffd21f, 0xff4b6a, 0xc46bff][i], bx, by, bz, 0.3, 0.36, 0.3);
      }
    }
    // Bunting strung high across the line.
    const N = 22, span = W + 0.8;
    let py = 3.7, px = -span;
    for (let i = 1; i <= N; i++) {
      const x = -span + (i / N) * span * 2, u = x / span;
      const y = 3.7 - (1 - u * u) * 0.7;
      k.limb(0xffffff, px, py, z, x, y, z, 0.02, 0.02, 3);
      k.fx(L.night ? 1.2 : 0.1, 0);
      k.add(G.cone(3), [colA, colB, 0x3ad0ff, 0x7ae04a][i % 4], (x + px) / 2, (y + py) / 2 - 0.2, z, 0.24, 0.4, 0.05, Math.PI, 0, 0);
      k.fx(0);
      px = x; py = y;
    }
  }

  // ------------------------------------------------------------ movers
  moversFor(row) {
    let ms = this.movers.get(row);
    if (ms) return ms;
    const lane = this.course.row(row);
    ms = { lane, objs: [] };
    const add = (o, ...geos) => { o.meshes = geos.map(g => this.take(g)); ms.objs.push(o); return o; };
    if (lane.type === 'road') for (const it of lane.items) add({ t: 'car', it }, vehicleGeo(it.kind, it.tint));
    if (lane.type === 'river') for (const it of lane.items) {
      if (it.kind === 'turtles') add({ t: 'turtles', it }, ...Array.from({ length: it.n }, () => turtleGeo()));
      else add({ t: 'float', it }, floatGeo(it.kind, it.len, it.tint, lane.biome));
      if (it.fly) add({ t: 'fly', kind: 'fly', it, id: -(row * 64 + it.i) - 1 }, flyGeo('fly'), wingGeo('fly'), wingGeo('fly'));
    }
    if (lane.type === 'pond') for (const p of lane.pads) { const o = add({ t: 'pad', it: p }, padGeo(lane.biome, p.sink, p.tint)); o.meshes[0].castShadow = false; }
    if (lane.type === 'rail') {
      add({ t: 'train' }, ...Array.from({ length: lane.cars }, (_, i) => trainGeo(lane.biome, i === 0, i)));
    }
    for (const f of lane.flies) {
      if (f.kind === 'fly' || f.kind === 'gold') add({ t: 'fly', kind: f.kind, f, id: f.id }, flyGeo(f.kind), wingGeo(f.kind), wingGeo(f.kind));
      else add({ t: 'fly', kind: f.kind, f, id: f.id }, flyGeo(f.kind));
    }
    if (lane.anchor) add({ t: 'anchor' }, anchorGeo(lane.biome), anchorRingGeo());
    this.movers.set(row, ms);
    return ms;
  }

  knock(row, it, dir) {
    this.knocked.set(row * 64 + it.i, { t: 0, dir: dir || 1, spin: (it.i % 2 ? 1 : -1) });
  }

  sync(from, to, budget = 2) {
    const c0 = Math.floor(from / CHUNK), c1 = Math.floor(to / CHUNK);
    for (const [ci, c] of this.chunks) if (ci < c0 - 1 || ci > c1 + 1) { this.dropChunk(c); this.chunks.delete(ci); }
    let built = 0;
    // Nearest first.
    for (let ci = c0; ci <= c1; ci++) {
      if (this.chunks.has(ci)) continue;
      if (built >= budget) break;
      this.chunks.set(ci, this.buildChunk(ci));
      built++;
    }
    for (const [row, ms] of this.movers) if (row < from - 2 || row > to + 2) { this.dropMovers(ms); this.movers.delete(row); }
    for (let row = Math.max(0, Math.floor(from)); row <= to; row++) this.moversFor(row);
    for (const m of this.water) { m.uniforms.fogNear.value = this.fog.near; m.uniforms.fogFar.value = this.fog.far; }
  }

  animate(t, dt, view, frog, fx) {
    const lim = view.halfSpan;
    const clock = U.uTime.value;
    for (const c of this.chunks.values()) for (const l of c.userData.lights) fx.pool(l);
    for (const [key, kn] of this.knocked) { kn.t += dt; if (kn.t > 6) this.knocked.delete(key); }
    for (const [row, ms] of this.movers) {
      const lane = ms.lane, z = -row;
      const L = LOOKS[lane.biome];
      for (const o of ms.objs) {
        const m = o.meshes[0];
        switch (o.t) {
          case 'car': {
            const x = itemX(lane, o.it, t);
            const vis = Math.abs(x - view.cx) < lim + o.it.len;
            m.visible = vis;
            if (!vis) break;
            const flow = laneFlow(lane, t);
            const ph = o.it.i * 1.7 + row;
            let y = Math.abs(Math.sin(clock * 18 + ph)) * 0.018 * flow, rz = 0, rx = 0, zz = z, s = 1;
            if (lane.pulse && flow > 0 && flow < 1) rz = 0.03 * Math.sin(flow * Math.PI);
            const kn = this.knocked.get(row * 64 + o.it.i);
            if (kn) {
              if (kn.t < 1.6) { y = kn.t * 9 - kn.t * kn.t * 5; zz = z - kn.t * 7; rx = kn.t * 7; rz = kn.t * 5 * kn.spin; y = Math.max(y, -1); if (kn.t > 1.3) s = Math.max(0.01, (1.6 - kn.t) / 0.3); }
              else if (kn.t < 5.5) { m.visible = false; break; }
              else s = (kn.t - 5.5) * 2;
            }
            if (o.honk > 0) { o.honk -= dt; y += Math.abs(Math.sin(o.honk * 25)) * 0.08; }
            m.position.set(x, y - 0.04, zz);
            m.rotation.set(rx, lane.dir > 0 ? 0 : Math.PI, rz);
            m.scale.setScalar(s);
            if (!kn) {
              fx.shadowCar(x, z, o.it.len);
              if (L.night) fx.headlight(x + lane.dir * (o.it.len / 2 + 0.9), z, lane.dir);
            }
            break;
          }
          case 'float': {
            const x = itemX(lane, o.it, t);
            m.visible = Math.abs(x - view.cx) < lim + o.it.len;
            if (!m.visible) break;
            const dip = o.dip > 0 ? Math.sin(o.dip * 12) * o.dip * 0.12 : 0;
            if (o.dip > 0) o.dip = Math.max(0, o.dip - dt * 1.5);
            const bob = Math.sin(clock * 2 + o.it.i * 1.3 + row) * 0.025;
            const base = o.it.kind === 'log' ? WATER_Y + 0.02 : WATER_Y + 0.1;
            m.position.set(x, base + bob - Math.abs(dip), z);
            m.rotation.set(o.it.kind === 'log' ? Math.sin(clock * 1.3 + o.it.i) * 0.06 : 0, 0, 0);
            fx.wake(x, z, o.it.len, lane.dir);
            break;
          }
          case 'turtles': {
            const x = itemX(lane, o.it, t);
            const vis = Math.abs(x - view.cx) < lim + 3;
            const warn = diveWarn(o.it, t), under = diveDepth(o.it, t);
            o.sink = (o.sink ?? 0) + ((under ? 1 : warn * 0.25) - (o.sink ?? 0)) * (1 - Math.exp(-10 * dt));
            o.meshes.forEach((tm, i) => {
              tm.visible = vis && o.sink < 0.95;
              if (!tm.visible) return;
              const tx = x + (i - (o.it.n - 1) / 2);
              const shake = warn > 0 && !under ? Math.sin(clock * 40 + i) * 0.05 * warn : 0;
              tm.position.set(tx, WATER_Y + 0.02 - o.sink * 0.5 + Math.sin(clock * 3 + i) * 0.02, z + shake);
              tm.rotation.set(0, (lane.dir > 0 ? 0 : Math.PI) + Math.sin(clock * 4 + i * 2) * 0.12, 0);
            });
            if (vis) { fx.wake(x, z, o.it.len, lane.dir); if (warn > 0.05) fx.bubbles(x, z, o.it.len, dt); }
            break;
          }
          case 'pad': {
            const st = frog && o.it.sink ? frog.padState(lane, o.it) : 0;
            let y = WATER_Y + 0.05 + Math.sin(clock * 1.8 + o.it.x + row) * 0.015, tilt = 0;
            if (st >= 2) { o.gone = Math.min(1, (o.gone ?? 0) + dt * 4); } else o.gone = Math.max(0, (o.gone ?? 0) - dt * 2);
            if (st > 0 && st < 2) { y -= st * 0.08; tilt = Math.sin(clock * 35) * 0.12 * st; }
            if (o.dip > 0) { y -= Math.sin(o.dip * 10) * 0.06 * o.dip; o.dip = Math.max(0, o.dip - dt * 2); }
            m.position.set(o.it.x, y - o.gone * 0.4, z);
            m.rotation.set(tilt, 0, tilt * 0.7);
            m.visible = o.gone < 0.98;
            break;
          }
          case 'train': {
            const cx = trainX(lane, t);
            o.meshes.forEach((tm, i) => {
              tm.visible = cx !== null;
              if (cx === null) return;
              const off = lane.len / 2 - (i + 0.5) * lane.carLen;
              tm.position.set(cx + lane.dir * off, 0.05 + Math.abs(Math.sin(clock * 30 + i)) * 0.02, z);
              tm.rotation.y = lane.dir > 0 ? 0 : Math.PI;
            });
            if (cx !== null) fx.train(cx + lane.dir * lane.len / 2, z, lane, dt);
            const sig = trainSignal(lane, t);
            fx.signal(row, z, sig, lane, clock);
            break;
          }
          case 'fly': {
            const x = o.f ? o.f.x : itemX(lane, o.it, t);
            const hidden = (frog && frog.eaten.has(o.id)) || (o.kind === 'gold' && frog?.world.goldTaken.has(lane.stage)) ||
              Math.abs(x) > HALF + 3 || (o.it && diveDepth(o.it, t));
            for (const mm of o.meshes) mm.visible = !hidden;
            if (hidden) break;
            const ph = (o.id * 0.731) % 6.28;
            const big = o.kind !== 'fly';
            const hov = (isWater(lane) ? 0.75 : 0.6) + (big ? 0.25 : 0);
            const fx_ = x + Math.sin(clock * 2.3 + ph) * 0.14, fy = hov + Math.sin(clock * 3.7 + ph) * 0.1, fz = z + Math.cos(clock * 1.9 + ph) * 0.12;
            const yaw = big ? clock * 1.8 + ph : Math.sin(clock * 1.3 + ph) * 1.2;
            m.position.set(fx_, fy, fz);
            m.rotation.set(0, yaw, 0);
            const sc = o.kind === 'fly' ? 1.05 : o.kind === 'gold' ? 1.5 : 1.25 + Math.sin(clock * 6) * 0.08;
            m.scale.setScalar(sc);
            if (o.meshes.length > 1) {
              const flap = Math.sin(clock * 60 + ph) * 0.6 + 0.3;
              for (let i = 1; i <= 2; i++) {
                const w = o.meshes[i];
                w.castShadow = false;
                w.position.set(fx_, fy + 0.08 * sc, fz);
                w.rotation.set(0, yaw + (i === 1 ? 0 : Math.PI), flap, 'YXZ');
                w.scale.setScalar(sc);
              }
            }
            fx.pickup(o.kind, fx_, fy, fz, x, z, clock + ph);
            break;
          }
          case 'anchor': {
            const ring = o.meshes[1];
            m.position.set(lane.anchor.x, 0, z);
            const hot = fx.hotAnchor === row;
            o.hot = (o.hot ?? 0) + ((hot ? 1 : 0) - (o.hot ?? 0)) * (1 - Math.exp(-12 * dt));
            ring.position.set(lane.anchor.x + 0.02, 1.5 + Math.sin(clock * 3) * 0.06, z - 0.18);
            ring.rotation.set(0, Math.sin(clock * 2.2) * 0.6 + (o.hot * clock * 8) % (Math.PI * 2) * (o.hot > 0.5 ? 1 : 0), 0);
            ring.scale.setScalar(1 + o.hot * 0.35 + Math.sin(clock * 5) * 0.05);
            fx.anchorGlow(ring.position, o.hot);
            break;
          }
        }
      }
    }
  }
  find(row, it) { return this.movers.get(row)?.objs.find(o => o.it === it && o.t !== 'fly'); }
}
const isOpen = (c, row) => c.row(row).type !== 'grass';
