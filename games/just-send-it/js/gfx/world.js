// Streams the road and its surroundings in chunks around the camera.
import * as THREE from 'three';
import { Kit, G, toon, canvasTex, shade, mix } from './kit.js';
import { THEMES, dress, tree } from './scenery.js';
import { CUP } from '../cup.js';
import { rng, hash } from '../rng.js';
import { T } from '../tuning.js';

const CH = 60, PI = Math.PI;
const lerpN = (a, b, t) => a + (b - a) * t;
export const ROAD = T.halfWidthM + 0.6;

// Where each district's look begins: halfway across the preceding mega gap.
const SEAM = CUP.megaM * 0.5;
export function themeLeg(course, s) {
  for (let i = course.legs.length - 1; i > 0; i--) { const g = course.legs[i - 1]; if (s >= g.megaAt + SEAM) return i; }
  return 0;
}

const texCache = {};
function roadTex(id) {
  if (texCache[id]) return texCache[id];
  const th = THEMES[id], r = rng(hash(id.length, 9));
  const t = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = th.road[0]; g.fillRect(0, 0, w, h);
    const lane = w / 3;
    if (id === 'beach') {
      for (let i = 0; i < 16; i++) {
        g.fillStyle = mix(th.road[i % 2], r.chance(0.5) ? '#f0b878' : '#b87a40', r() * 0.5); g.fillRect(0, i * 32, w, 32);
        g.fillStyle = '#9a6238'; g.fillRect(0, i * 32, w, 3);
        for (let j = 0; j < 3; j++) { const x = r() * w; g.fillRect(x, i * 32, 3, 32); g.fillStyle = '#7a4a2a'; g.fillRect(x + 8, i * 32 + 14, 4, 4); g.fillRect(x - 12, i * 32 + 14, 4, 4); g.fillStyle = '#9a6238'; }
      }
    } else if (id === 'office') {
      for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { g.fillStyle = (i + j) % 2 ? th.road[0] : th.road[1]; g.fillRect(i * w / 6, j * h / 6, w / 6, h / 6); }
      g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 2;
      for (let i = 0; i <= 6; i++) { g.beginPath(); g.moveTo(i * w / 6, 0); g.lineTo(i * w / 6, h); g.moveTo(0, i * h / 6); g.lineTo(w, i * h / 6); g.stroke(); }
    } else {
      g.fillStyle = th.road[1]; g.fillRect(lane, 0, lane, h);
      for (let i = 0; i < 900; i++) { g.fillStyle = r.chance(0.5) ? 'rgba(255,255,255,0.07)' : 'rgba(30,20,60,0.07)'; const s = id === 'mesa' ? 3 + r() * 9 : 2 + r() * 3; g.fillRect(r() * w, r() * h, s, s * 0.7); }
      if (id === 'mesa') { g.fillStyle = 'rgba(255,220,180,0.10)'; for (let i = 0; i < 4; i++) g.fillRect(0, i * 128, w, 50); }
    }
    // edge lines and lane dashes
    g.fillStyle = th.edge; g.fillRect(14, 0, 12, h); g.fillRect(w - 26, 0, 12, h);
    if (id !== 'beach') { g.fillStyle = th.line; g.globalAlpha = 0.75; for (const x of [lane, lane * 2]) for (let y = 0; y < h; y += 128) g.fillRect(x - 5, y + 20, 10, 70); g.globalAlpha = 1; }
  });
  t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return texCache[id] = new THREE.MeshLambertMaterial({ map: t });
}

// Collects quads for ribbons that follow the path.
class Strip {
  constructor() { this.p = []; this.n = []; this.c = []; this.uv = []; this.col = new THREE.Color(); }
  quad(a, b, c, d, color, uv, color2) { // a-b near edge (left,right), c-d far edge; counter-clockwise from above
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const c1 = this.col.set(color ?? '#fff').toArray(), c2 = color2 ? this.col.set(color2).toArray() : c1;
    const P = [a, b, c, b, d, c], C = [c1, c1, c2, c1, c2, c2], U = uv ? [uv[0], uv[1], uv[2], uv[1], uv[3], uv[2]] : null;
    for (let i = 0; i < 6; i++) { this.p.push(...P[i]); this.n.push(nx, ny, nz); this.c.push(...C[i]); if (U) this.uv.push(...U[i]); }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (this.uv.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    return g;
  }
}

export class World {
  constructor(scene, course, quality) {
    this.scene = scene; this.course = course; this.q = quality;
    this.chunks = new Map();
    this.group = new THREE.Group(); scene.add(this.group);
    this.floor = this.makeFloor(); this.floor2 = this.makeFloor();
    this.group.add(this.floor, this.floor2);
  }
  P(s, x, y = 0) { const p = this.course.path; return [p.x(s) + x, p.y(s) + y, -s]; }

  makeFloor() {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uFog: { value: new THREE.Color() }, uTime: { value: 0 }, uWater: { value: 0 }, uFar: { value: 600 }, uRange: { value: new THREE.Vector2(-1e9, 1e9) } },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform vec3 uA,uB,uFog; uniform float uTime,uWater,uFar; uniform vec2 uRange; varying vec3 vW;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        void main(){
          vec2 p=vW.xz; vec3 c; if(-p.y<uRange.x||-p.y>uRange.y) discard;
          if(uWater>0.5){
            float w=sin(p.x*0.35+uTime*1.3+sin(p.y*0.21)*2.)*0.5+sin(p.y*0.5-uTime*1.1+sin(p.x*0.3+uTime)*1.5)*0.5;
            c=mix(uA,uB,smoothstep(-1.,1.,w)*0.7);
            float g=sin(p.x*1.1+sin(p.y*0.9+uTime)*2.+uTime)*sin(p.y*1.3+sin(p.x*0.7-uTime*0.8)*2.);
            c+=vec3(1.)*smoothstep(0.86,0.95,g)*0.35;
          } else {
            vec2 q=floor(p/8.); c=mix(uA,uB,h(q)*0.6);
            vec2 f=abs(fract(p/48.)-0.5); c=mix(c,uB*0.8,step(0.44,max(f.x,f.y))*0.6);
          }
          float d=length(vW.xz-cameraPosition.xz);
          gl_FragColor=vec4(mix(c,uFog,smoothstep(uFar*0.25,uFar,d)),1.);
          #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-PI / 2), mat);
    m.frustumCulled = false; m.renderOrder = -1;
    return m;
  }

  // Solid spans of road inside [a,b): [from, to, startsAtGap, endsAtGap].
  spans(a, b) {
    const out = []; let s = a, cut = false;
    for (const g of this.course.gaps) {
      const e = g.s + g.len;
      if (e <= s) { if (e === s) cut = true; continue; }
      if (g.s >= b) break;
      if (g.s > s) out.push([s, g.s, cut, true]);
      s = e; cut = true;
      if (s >= b) return out;
    }
    out.push([s, b, cut, false]);
    return out;
  }

  build(i) {
    const a = i * CH, b = a + CH, course = this.course;
    const grp = new THREE.Group();
    const leg = course.legs[themeLeg(course, a + CH / 2)];
    // A chunk never mixes themes on one span because themes change mid-gap.
    const r = rng(hash(course.seed, i + 1000));
    const kit = new Kit(), side = new Strip();
    const dens = this.q.density;
    const spans = this.spans(a, b);
    for (const [s0, s1, cutA, cutB] of spans) {
      const L = course.legs[themeLeg(course, (s0 + s1) / 2)], id = L.district.id, th = THEMES[id];
      const road = new Strip();
      const n = Math.max(1, Math.ceil((s1 - s0) / 4));
      const floorY = this.floorY(s0 + 0.1);
      for (let j = 0; j < n; j++) {
        const u = s0 + ((s1 - s0) * j) / n, v = s0 + ((s1 - s0) * (j + 1)) / n;
        const P = (s, x, y) => this.P(s, x, y);
        road.quad(P(u, -ROAD, 0), P(u, ROAD, 0), P(v, -ROAD, 0), P(v, ROAD, 0), null, [[0, u / 14], [1, u / 14], [0, v / 14], [1, v / 14]]);
        const kc = th.kerb[Math.floor(u / 4) % 2];
        for (const e of [-1, 1]) {
          const x0 = e * ROAD, x1 = e * (ROAD + 0.7), [l, rr] = e < 0 ? [x1, x0] : [x0, x1];
          side.quad(P(u, l, 0.22), P(u, rr, 0.22), P(v, l, 0.22), P(v, rr, 0.22), kc);
          // inner kerb face and outer wall
          const wall = (x, yTop, yBot0, yBot1, cTop, cBot, out) => {
            const A = P(u, x, yTop), B = P(v, x, yTop), C = [A[0], yBot0, A[2]], D = [B[0], yBot1, B[2]];
            if (out > 0) side.quad(C, D, A, B, cBot, null, cTop); else side.quad(D, C, B, A, cBot, null, cTop);
          };
          const yu = course.path.y(u), yv = course.path.y(v);
          wall(x0, 0.22, yu, yv, shade(kc, 0.85), shade(kc, 0.7), -e);
          if (th.solid) {
            const gw = id === 'mesa' ? 20 : 190;
            const [g0, g1] = e < 0 ? [-gw, x1] : [x1, gw];
            const gc = th.ground[Math.floor(u / 8) % 2];
            side.quad(P(u, g0, -0.05), P(u, g1, -0.05), P(v, g0, -0.05), P(v, g1, -0.05), gc);
            wall(x1, 0.22, yu - 0.1, yv - 0.1, shade(kc, 0.8), shade(kc, 0.7), e);
            if (id === 'mesa') {
              wall(e * gw, -0.05, yu - 6, yv - 6, th.cliff[0], mix(th.cliff[0], th.cliff[1], 0.4), e);
              const A = P(u, e * gw, -6), B = P(v, e * gw, -6), C = [A[0] + e * 8, floorY - 5, A[2]], D = [B[0] + e * 8, floorY - 5, B[2]];
              if (e > 0) side.quad(C, D, A, B, th.cliff[1], null, mix(th.cliff[0], th.cliff[1], 0.5)); else side.quad(D, C, B, A, th.cliff[1], null, mix(th.cliff[0], th.cliff[1], 0.5));
            }
          } else {
            const ext = id === 'office' ? 2.6 : 1.2, [k0, k1] = e < 0 ? [x1 - ext + 0.7, x1] : [x1, x1 + ext - 0.7];
            side.quad(P(u, k0, 0.1), P(u, k1, 0.1), P(v, k0, 0.1), P(v, k1, 0.1), id === 'office' ? '#d8dcf8' : '#b87a48');
            wall(x1, 0.22, yu + 0.1, yv + 0.1, shade(kc, 0.8), shade(kc, 0.7), e);
            const ox = e * (ROAD + ext);
            wall(ox, 0.1, yu - 1.6, yv - 1.6, th.side, shade(th.side, 0.6), e);
            // railing
            const rx = e * (ROAD + ext - 0.2);
            const [q0, q1] = [rx - 0.12, rx + 0.12];
            side.quad(P(u, q0, 1.25), P(u, q1, 1.25), P(v, q0, 1.25), P(v, q1, 1.25), '#ffffff');
            wall(rx - e * 0.12, 1.25, yu + 1.0, yv + 1.0, id === 'office' ? '#7cf5ff' : '#fff3d6', id === 'office' ? '#27a8d8' : '#e8d0a8', -e);
            const pp = P(u, rx, 0.65); kit.box(id === 'office' ? '#f4f4ff' : '#9a6238', pp[0], pp[1], pp[2], 0.22, 1.2, 0.22);
            if (Math.floor(u / 4) % 4 === 0) {
              const h = yu - floorY + 2, px = P(u, e * (ROAD - 1), 0);
              if (id === 'beach') kit.cyl('#8a5a34', px[0], yu - 1.5 - h / 2 + 1, px[2], 0.9, h, 0.9, 1, 6);
              else if (Math.floor(u / 4) % 8 === 0) kit.box('#7a80b8', px[0], yu - h / 2, px[2], 2.4, h, 2.4, 0, 0, 0, '#4a4f8a');
            }
          }
        }
      }
      // End caps where the road breaks off.
      const cap = (s, dir) => {
        const y = course.path.y(s), cx = course.path.x(s);
        const w = th.solid ? (id === 'mesa' ? 20 : 190) : ROAD + (id === 'office' ? 2.6 : 1.2);
        const depth = th.solid ? Math.max(12, y - floorY + 6) : 1.8;
        const cuts = th.solid ? [0, 1.2, 5, 14, Math.max(16, depth)] : [0, depth];
        for (let k = 0; k < cuts.length - 1; k++) {
          const c = !th.solid ? th.side : k === 0 ? shade(th.ground[0], 0.75) : mix(th.cliff[0], th.cliff[1], (k - 1) / 2.5);
          const A = [cx - w, y - cuts[k + 1], -s], B = [cx + w, A[1], -s], C = [cx - w, y - cuts[k] - (k ? 0 : 0.02), -s], D = [cx + w, C[1], -s];
          if (dir < 0) side.quad(A, B, C, D, shade(c, 0.8), null, c); else side.quad(B, A, D, C, shade(c, 0.8), null, c);
        }
        // hazard lip
        for (let k = 0; k < 14; k++) kit.box(k % 2 ? '#2a1840' : '#ffd23f', cx - ROAD + (k + 0.5) * (ROAD * 2 / 14), y + 0.03, -s - dir * 0.6, ROAD * 2 / 14, 0.08, 1.2);
      };
      if (cutB) cap(s1, 1);
      if (cutA) cap(s0, -1);
      const rm = new THREE.Mesh(road.build(), roadTex(id)); rm.receiveShadow = true; grp.add(rm);

      if (th.solid && s1 - s0 > 14) this.dressSpan(kit, r, id, th, (s0 + s1) / 2, s1 - s0, dens);
    }
    if (!THEMES[leg.district.id].solid) this.dressSpan(kit, r, leg.district.id, THEMES[leg.district.id], a + CH / 2, CH, dens);
    // Set dressing inside gaps
    for (const g of course.gaps) if (g.s >= a && g.s < b) this.dressGap(kit, r, g);

    if (side.p.length) { const m = new THREE.Mesh(side.build(), toon()); m.receiveShadow = true; grp.add(m); }
    if (!kit.empty) { const m = kit.mesh(); m.castShadow = this.q.shadows > 1; m.receiveShadow = false; grp.add(m); }
    return grp;
  }

  floorY(s) {
    const L = this.course.legs[themeLeg(this.course, s)], th = THEMES[L.district.id], p = this.course.path;
    this.floors ??= [];
    return this.floors[L.i] ??= Math.min(p.y(L.s0), p.y(L.megaAt)) - th.floor;
  }

  // Placement: by default on the verge; `down` sits on the district floor
  // (plus that offset); `up` floats above the road.
  dressSpan(kit, r, id, th, mid, len, dens) {
    const path = this.course.path, fy = this.floorY(mid);
    for (const sd of [-1, 1]) {
      const sandy = id === 'beach' && (Math.floor(mid / 240) + (sd > 0 ? 1 : 0)) % 2 === 0;
      if (sandy) for (let d = -len / 2; d < len / 2; d += 15) {
        const s = mid + d + 7;
        kit.add(G.ball(12, 6), '#ffe2a0', path.x(s) + sd * 36, fy - 1.6, -s, 52, 6.4, 34, 0, 0, 0, '#f0c878');
      }
      const at = (dx, ds, fn, o = {}) => {
        const s = mid + Math.max(-len / 2 + 2, Math.min(len / 2 - 2, ds));
        let y = path.y(s), x = dx, ry = o.ry ?? 0;
        if (o.down !== undefined) y = fy + o.down;
        else if (o.up !== undefined) y += o.up;
        else if (!th.solid && this.course.gaps.some(g => s > g.s - 3 && s < g.s + g.len + 3)) return;
        if (id === 'mesa' && x < 20) x = Math.min(x, 18);
        if (o.face === true) ry = -sd * (PI / 2 - (id === 'office' ? 0 : 0.45)); // fronts cheat toward the camera
        if (o.face === 'in') ry = sd < 0 ? 0 : PI;
        kit.at(path.x(s) + sd * x, y, -s, ry, o.s ?? 1);
        fn(kit); kit.end();
      };
      const L = this.course.legs[themeLeg(this.course, mid)];
      dress(id, { r, at, len, dens, drop: Math.round(path.y(mid) - fy), sandy, early: L.i > 0 && mid < L.s0 + 150 });
    }
  }

  dressGap(kit, r, g) {
    const path = this.course.path, L = this.course.legs[g.leg], id = L.district.id, th = THEMES[id];
    const mid = g.s + g.len / 2, cx = path.x(mid), y = path.y(g.s);
    if (g.mega) {
      if (!g.final) { // a sea of cloud hides the seam between districts
        const sm = g.s + SEAM, f0 = this.floorY(g.s - 1), f1 = this.floorY(g.s + g.len + 1), lo = Math.min(f0, f1), yEnd = path.y(g.s + g.len);
        const tint = g.leg === 2 ? '#ffe0e8' : '#ffffff', under = g.leg === 2 ? '#d89ac0' : '#b9c4f0';
        for (let x = -240; x <= 240; x += 20) for (let k = -2; k <= 2; k++) {
          if (Math.abs(x) > 120 && k % 2) continue;
          const s = sm + k * 17 + r.range(-6, 6), deck = lerpN(y, yEnd, (s - g.s) / g.len) - 16 - Math.abs(k) * 3 - (Math.abs(x) < 30 ? 3 : 0);
          const w = r.range(24, 38);
          kit.add(G.ball(9, 6), tint, path.x(s) + x + r.range(-8, 8), deck - w * 0.18 + r.range(-3, 3), -s, w * 1.4, w * 0.7, w * 1.1, 0, 0, 0, under);
        }
        const top = yEnd - 22;
        if (top > lo) kit.box(under, path.x(sm), (top + lo) / 2 - 5, -sm, 520, top - lo + 10, 30);
      }
      // Floating islets far below sell the height.
      for (let k = 0; k < 10; k++) {
        const s = g.s + 15 + r() * (g.len - 30), sd = k % 2 ? 1 : -1, x = path.x(s) + sd * r.range(26, 80), yy = y + r.range(-6, 10), w = r.range(6, 12);
        if (g.final && Math.abs(x - path.x(s)) < 30) continue;
        kit.at(x, yy, -s);
        kit.add(G.cone(7), th.cliff[1], 0, -w * 0.6, 0, w, w * 1.2, w, PI, 0, 0, th.cliff[0]);
        kit.add(G.cone(6), th.cliff[1], w * 0.3, -w * 0.45, 0.5, w * 0.5, w * 0.8, w * 0.5, PI, 0, 0.2, th.cliff[0]);
        kit.cyl(id === 'office' ? '#c8ccf0' : id === 'mesa' ? '#f0a060' : '#7ad86a', 0, 0.4, 0, w * 1.04, 1.2, w * 1.04, 1, 7);
        if (id === 'suburb' || id === 'beach') { kit.at(0, 1, 0); tree(kit, r, 0.9); kit.end(); }
        kit.end();
      }
      return;
    }
    if (id === 'suburb') {
      // Somebody's extremely long swimming pool.
      for (let k = 0; k < 7; k++) {
        const s = g.s + 5 + r() * (g.len - 10), x = cx + r.range(-30, 30), fy = this.floorY(g.s);
        if (Math.abs(x - cx) < 5) continue;
        kit.add(G.torus(0.16, PI * 2, 6, 14), r.pick(['#ff6fae', '#ffd23f', '#ff6b5a', '#ffffff']), x, fy + 0.2, -s, 2.6, 2.6, 2.6, PI / 2);
      }
      for (const sd of [-1, 1]) { // diving boards & ladders on the far side
        kit.box('#ffffff', path.x(g.s) + sd * 11, y + 0.5, -g.s - 2, 1.4, 0.2, 5);
        kit.box('#27a8d8', path.x(g.s) + sd * 11, y + 0.2, -g.s + 0.3, 1.2, 0.5, 1);
      }
    }
    if (id === 'office') { // window-cleaner cradle dangling
      const s = g.s + g.len * 0.5;
      for (const sd of [-1, 1]) { kit.box('#ffb000', cx + sd * 13, y - 8, -s, 1.5, 1, 6); for (const d of [-2.5, 2.5]) kit.box('#555566', cx + sd * 13, y + 10, -s + d, 0.08, 36, 0.08); }
    }
  }

  update(s, cam, time, budget = 1) {
    const ahead = this.q.view, i0 = Math.floor((s - 70) / CH), i1 = Math.floor((s + ahead) / CH);
    for (const [i, g] of this.chunks) if (i < i0 - 1 || i > i1 + 1) this.drop(i, g);
    let built = 0;
    // nearest first; the title and teleports pass a large budget
    const want = [];
    for (let i = Math.max(-2, i0); i <= i1; i++) if (!this.chunks.has(i) && i * CH < CUP.finishM + 400) want.push(i);
    want.sort((p, q) => Math.abs(p * CH - s) - Math.abs(q * CH - s));
    for (const i of want) {
      if (built >= budget && i * CH > s + 90) break;
      const g = this.build(i); this.chunks.set(i, g); this.group.add(g); built++;
    }
    // Each district has its own floor; near a border draw both, split at the seam.
    const legs = this.course.legs, seam = i => (i <= 0 ? -1e9 : i >= legs.length ? 1e9 : legs[i - 1].megaAt + SEAM);
    let L = 0; while (L < legs.length - 1 && s - 150 > seam(L + 1)) L++;
    [this.floor, this.floor2].forEach((m, j) => {
      const i = L + j; m.visible = i < legs.length && (j === 0 || seam(i) - s < 700);
      if (!m.visible) return;
      const id = legs[i].district.id, th = THEMES[id], u = m.material.uniforms;
      if (th.water) { u.uA.value.set(th.water); u.uB.value.set(mix(th.water, '#bff8ff', 0.45)); u.uWater.value = 1; }
      else { u.uA.value.set(th.under); u.uB.value.set(shade(th.under, 0.86)); u.uWater.value = 0; }
      u.uRange.value.set(seam(i), seam(i + 1));
      u.uTime.value = time; u.uFog.value.copy(this.scene.fog.color); u.uFar.value = this.scene.fog.far * 1.25;
      m.position.set(cam.x, this.floorY(legs[i].s0 + 1), cam.z - 500);
    });
  }
  drop(i, g) {
    this.group.remove(g);
    g.traverse(o => { if (o.geometry && !o.userData.keep) o.geometry.dispose(); });
    this.chunks.delete(i);
  }
  dispose() { for (const [i, g] of this.chunks) this.drop(i, g); for (const m of [this.floor, this.floor2]) { m.geometry.dispose(); m.material.dispose(); } this.scene.remove(this.group); }
}
