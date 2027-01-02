// The continental map, drawn in phosphor like a war-room display.
import * as THREE from './three.js';
import { U, LITE } from './materials.js';
import { procPbr, solid, solidMany, marcher } from './pbr.js';
import { loadModels } from './models.js';
import { canvasTex, freeCanvas } from './assets.js';
import { weather } from './fx.js';
import { AMERICA, LAKES, WORLD } from './maps.js';
import { Network, proj } from '../../core/network.js';
import { clamp, damp, rng, sat } from '../../core/util.js';

const C = (c, k = 1) => new THREE.Color(c).multiplyScalar(k);
const OWN = '#60ffa0', OPEN = '#ffc060', DIM = '#5a7a90', RED = '#ff4030', GOAL = '#ffffff';
const TINTS = { midwest: '#e0a040', nation: '#40c890', east: '#50a0ff', world: '#ff6040', west: '#b080ff', coop: '#40d0c0' };
const DEMO = { midwest: 'spread', nation: 'spread', east: 'candy', world: 'spread', west: 'blackout' };

// Region of the texture in map units.
const REG = { x0: -50, y0: -30, x1: 50, y1: 36 };

function mapTex(size, kind) {
  const W = size, H = Math.round(size * (REG.y1 - REG.y0) / (REG.x1 - REG.x0));
  return canvasTex(W, H, (c, w, h) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    const X = x => (x - REG.x0) / (REG.x1 - REG.x0) * w, Y = y => (REG.y1 - y) / (REG.y1 - REG.y0) * h;
    if (kind === 'local') { // a made-up city grid beside a lake
      const r = rng(11); c.fillStyle = '#f00'; c.fillRect(0, 0, w, h);
      c.globalCompositeOperation = 'lighter'; c.strokeStyle = '#060'; c.lineWidth = w / 1400;
      for (let i = -50; i < 50; i += 1.5) { c.globalAlpha = r.range(0.2, 0.6); c.beginPath(); c.moveTo(X(i), 0); c.lineTo(X(i), h); c.stroke(); c.beginPath(); c.moveTo(0, Y(i)); c.lineTo(w, Y(i)); c.stroke(); }
      c.globalAlpha = 1; c.lineWidth = w / 400; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(X(0), Y(0)); c.lineTo(X(-50), Y(-30 + i * 15)); c.stroke(); }
      c.beginPath(); c.moveTo(X(17), 0); for (let y = 36; y >= -30; y -= 2) c.lineTo(X(16 + Math.sin(y * 0.2) * 1.2 + Math.max(0, -y - 8) * 0.5), Y(y)); c.lineTo(w, h); c.lineTo(w, 0); c.closePath(); c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; c.fill(); c.strokeStyle = '#0f0'; c.lineWidth = w / 500; c.stroke();
      c.strokeStyle = '#000'; c.lineWidth = w / 160; c.beginPath(); c.moveTo(X(17), Y(1.5)); c.bezierCurveTo(X(5), Y(0), X(0), Y(-4), X(-10), Y(-30)); c.stroke();
      return;
    }
    const P = kind === 'world' ? (lon, lat) => [X(lon * 0.26), Y((lat - 12) * 0.36)] : (lon, lat) => { const p = proj(lon, lat); return [X(p.x), Y(p.y)]; };
    const path = p => { c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(...P(p[i], p[i + 1])); c.closePath(); };
    const land = kind === 'world' ? WORLD : AMERICA;
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = '#f00'; for (const p of land) { path(p); c.fill(); }
    c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; if (kind !== 'world') for (const p of LAKES) { path(p); c.fill(); }
    c.globalCompositeOperation = 'lighter'; c.strokeStyle = '#0f0'; c.lineWidth = w / 700; c.lineJoin = 'round';
    for (const p of land) { path(p); c.stroke(); } if (kind !== 'world') for (const p of LAKES) { path(p); c.stroke(); }
  }, { srgb: false });
}

// A plotting table: land in brushed metal under glass, the sea dark and glossy, phosphor light beneath.
function mapMat(tex, tint) {
  return procPbr('map', `uniform sampler2D t; uniform vec3 uC, uO; uniform float uDark, uK; uniform vec3 uN[32];
      const vec2 REG0 = vec2(${REG.x0}.0, ${-REG.y1}.0), REGS = vec2(${REG.x1 - REG.x0}.0, ${REG.y1 - REG.y0}.0);
      vec2 uvAt(vec2 p){ vec2 q = (p-REG0)/REGS; return vec2(q.x, 1.0-q.y); }
      // land stands above the sea in terraced relief
      float field(vec2 p){ float l = textureLod(t, uvAt(p), 1.0).r; float n = textureLod(uNoise, p*0.02, 0.0).r;
        float terr = floor(n*6.0)/6.0; return smoothstep(0.2, 0.8, l)*(0.6+0.4*mix(n, terr, 0.6)); }
      ${marcher()}
      Surf surf(){
        Surf s = blank(); vec2 p = vW.xz; float aa = fwidth(p.x);
        const float DEP = 0.5; vec3 rd = normalize(vW-cameraPosition);
        vec3 hit = march(p, rd.xz/max(-rd.y,0.3)*DEP, 0.6); p = hit.xy;
        vec2 muv = uvAt(p); vec3 m = textureLod(t, muv, 0.0).rgb;
        // the coast is the lip of the raised land
        ${LITE.on ? '' : 'if (uPomOn > 0.0) { float lip = textureLod(t, muv, 1.0).r; m.g = max(m.g*0.5, (1.0-smoothstep(0.1, 0.45, abs(lip-0.6)))*0.8); m.r = max(m.r, smoothstep(0.5,0.8,lip)); }'}
        float f0 = field(p); vec2 grad = vec2(field(p+vec2(0.25,0.0))-f0, field(p+vec2(0.0,0.25))-f0);
        float sh = shade(hit, uSunDir.xz/uSunDir.y*DEP);
        vec3 wr = texture2D(uWear, p*0.05).rgb;
        vec2 g = fract(p*2.0)-0.5; float dot_ = (1.0-smoothstep(0.12, 0.2+aa*2.0, length(g)));
        float near_ = 1.0-smoothstep(0.1,0.3,aa); dot_ = mix(0.15, dot_, near_);
        vec2 gr = abs(fract(p/5.0)-0.5)*5.0; float grid = 1.0-smoothstep(0.02, 0.04+aa, 2.5-max(gr.x,gr.y));
        float own = 0.0; for (int i=0;i<32;i++){ if (uN[i].z>0.0) own += uN[i].z*exp(-length(p-uN[i].xy)*0.35); }
        own = min(own,1.2);
        float n = texture2D(uNoise, p*0.02).r, n2 = texture2D(uNoise, p*0.11).g;
        float sweep = exp(-abs(fract((p.x*0.012)-uTime*0.08)-0.5)*30.0)*0.5;
        vec3 col = mix(uC, uO, clamp(own,0.0,1.0));
        vec3 c = vec3(0.004,0.008,0.012) + uC*grid*0.05;
        c += col*m.r*(0.03+n*0.04+own*0.1) + col*m.r*dot_*(0.2+own*0.7+sweep+uK*0.4) + col*m.g*(0.7+own*0.8+sweep);
        float dark = 1.0-smoothstep(uDark-1.0, uDark+0.5, p.x);
        c = mix(c, c*0.06+vec3(0.02,0.0,0.0)*m.r, dark) + vec3(1.0,0.2,0.1)*exp(-abs(p.x-uDark)*1.5)*0.6;
        vec2 e = min(vU, 1.0-vU); float rim = smoothstep(0.0,0.12,min(e.x,e.y));
        s.emit = c*rim*mix(0.7,1.0,sh); s.occ = mix(0.55,1.0,sh)*(1.0-hit.z*0.3);
        s.alb = mix(vec3(0.01,0.015,0.02), (vec3(0.08)+uC*0.08)*(0.6+0.8*n), m.r)*rim*(1.0-dark*0.9);
        s.rough = clamp(mix(0.5, 0.45+n2*0.25, m.r)+(wr.r-0.5)*0.2+wr.g*0.15, 0.1, 1.0); s.metal = mix(0.0, 0.7, m.r);
        vec2 b = (vec2(n, n2)-0.5)*0.25*m.r + g*dot_*near_*m.r*1.5 - grad*2.5;
        s.n = normalize(vec3(b.x, 1.0, b.y));
        return s;
      }`, { t: { value: tex }, uC: { value: C(tint) }, uO: { value: C(OWN) }, uTime: U.uTime, uNoise: U.uNoise, uDark: { value: -999 }, uK: { value: 0 },
    uN: { value: Array.from({ length: 32 }, () => new THREE.Vector3(0, 0, 0)) } });
}

const SEG = 14;
export class NetView {
  constructor(view) { this.v = view; this.R = view.R; this.fx = view.fx; this.group = new THREE.Group(); this.t = 0; this.amb = 'core'; this.peers = []; this.cam = new THREE.Vector3(); this.at = new THREE.Vector3(); }
  async load(look, c = null) {
    await loadModels();
    this.look = look; const tint = this.tint = TINTS[look] || TINTS.nation;
    this.kind = c?.L.local ? 'local' : look === 'world' && !c ? 'world' : 'na';
    this.tex = mapTex(this.R.q.detail ? 2048 : 1024, this.kind);
    const w = REG.x1 - REG.x0, h = REG.y1 - REG.y0;
    this.map = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), mapMat(this.tex, tint)); this.map.position.set((REG.x0 + REG.x1) / 2, 0, -(REG.y0 + REG.y1) / 2);
    this.group.add(this.map, weather('motes', Math.round(300 * this.R.q.parts), tint, 50));
    this.dyn = new THREE.Group(); this.group.add(this.dyn); this.R.scene.add(this.group);
    await this.R.setLook({ env: 'hall', envI: 0.15, bg: '#010203', fog: ['#010203', 0.002], sun: ['#c8d8ff', 1.0, [-0.6, 0.8, 0.5]], shadowR: 40, rim: [tint, 0.4], edgeRim: 0.3, bounce: [tint, 0.05], aoScale: 1.5, gi: 0.4, vol: [0.01, 150, 0, 0], grade: { bloom: 0.1, contrast: 1.05, sat: 1.05, vig: 0.55, grain: 0.03, ca: 0.002 } });
    this.map.receiveShadow = true; this.R.lamps = []; this.R.extra = [];
    this.bind(c); return this;
  }
  clearDyn() { this.dyn.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); this.dyn.clear(); }
  bind(c) {
    this.clearDyn(); this.c = c; this.snap = true;
    if (!c && this.kind === 'world') { this.net = this.worldNet(); } else this.net = c || new Network(DEMO[this.look] || 'spread');
    const N = this.net; this.demo = !c;
    if (this.demo) { const r = rng(3); N.nodes.forEach(n => { n.own = r() < 0.55; n.k = n.own ? 1 : 0; n.target = false; }); N.dark = null; N.work = -1; N.cur = -1; }
    const [x0, y0, x1, y1] = N.box; this.s = clamp(Math.max(x1 - x0, (y1 - y0) * 1.6) / 40, 0.6, 2.2);
    const s = this.s;
    // links as arcs
    const pos = [], col = [];
    this.arcs = N.links.map(([a, b]) => {
      const A = N.nodes[a], B = N.nodes[b], d = Math.hypot(B.x - A.x, B.y - A.y), pts = [];
      for (let i = 0; i <= SEG; i++) { const f = i / SEG; pts.push(new THREE.Vector3(A.x + (B.x - A.x) * f, 0.1 + Math.sin(f * Math.PI) * d * 0.12, -(A.y + (B.y - A.y) * f))); }
      for (let i = 0; i < SEG; i++) { pos.push(...pts[i].toArray(), ...pts[i + 1].toArray()); col.push(0, 0, 0, 0, 0, 0); }
      return { a, b, pts, ph: Math.random() };
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.lines.frustumCulled = false; this.dyn.add(this.lines);
    const mat = (glow, metal, rough) => solidMany({ glow, metal, rough, flat: true });
    const lathe = pts => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r * s, y)), 6);
    this.pillars = new THREE.InstancedMesh(lathe([[0.3, 0], [0.28, 0.12], [0.2, 0.16], [0.2, 0.55], [0.25, 0.58], [0.25, 0.64], [0.17, 0.67], [0.15, 0.96], [0.12, 1], [0, 1]]), mat(0.6, 0.8, 0.3), N.nodes.length);
    this.bases = new THREE.InstancedMesh(lathe([[0.66, 0], [0.66, 0.08], [0.6, 0.13], [0.45, 0.13], [0.42, 0.2], [0, 0.2]]), mat(0.5, 0.9, 0.35), N.nodes.length);
    this.lamps = Array.from({ length: 8 }, () => ({ x: 0, y: 2, z: 0, c: C(OWN).toArray(), i: 3, r: 8 * s, real: 0.01, vol: 5, soft: 2 * s }));
    this.R.lamps = this.lamps;
    this.gems = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.42 * s), mat(0.8, 0.3, 0.15), N.nodes.length);
    for (const m of [this.pillars, this.bases, this.gems]) { m.frustumCulled = false; m.castShadow = true; m.setColorAt(0, C('#fff')); this.dyn.add(m); }
    for (const n of N.nodes) { n.h = 0.2; n.pop = 0; }
    this.cursor = new THREE.Mesh(new THREE.RingGeometry(1.0 * s, 1.12 * s, 4, 1).rotateX(-Math.PI / 2), solid('#ffffff', 2)); this.cursor.material.side = THREE.DoubleSide; this.dyn.add(this.cursor);
  }
  worldNet() {
    const pts = [[-100, 40], [-80, 38], [-120, 45], [-60, -15], [-70, 5], [0, 50], [15, 48], [40, 56], [90, 58], [20, 0], [25, -28], [78, 22], [105, 35], [135, 36], [135, -25], [50, 30]];
    const nodes = pts.map(([a, b], i) => ({ i, x: a * 0.26, y: (b - 12) * 0.36, near: [], own: false, k: 0, purge: 0, from: -1 }));
    const links = []; nodes.forEach((n, i) => { const o = nodes.map((m, j) => [Math.hypot(m.x - n.x, m.y - n.y), j]).filter(q => q[1] !== i).sort((p, q) => p[0] - q[0]); for (const [, j] of o.slice(0, 2)) if (!n.near.includes(j)) { links.push([i, j]); n.near.push(j); nodes[j].near.push(i); } });
    return { nodes, links, box: [-36, -18, 36, 18], queue: [], can: () => false, L: {} };
  }
  setPeers(list) { this.peers = list; }
  event(e) {
    const n = this.net.nodes[e.i], fx = this.fx, s = this.s; if (!n && e.type !== 'win' && e.type !== 'won') return;
    const x = n?.x, z = -(n?.y || 0);
    switch (e.type) {
      case 'take': n.pop = 1; fx.wave(x, 0.1, z, OWN, (e.target ? 6 : 3.5) * s, 0.6); fx.burst(x, 1, z, OWN, { n: e.target ? 36 : 16, sp: 6 * s, g: -5, s: 0.12 * s, life: 0.7 }); if (e.target) { this.v.trauma(0.2); this.pulse = 1; } break;
      case 'defend': fx.wave(x, 0.1, z, '#80c0ff', 3 * s, 0.5); fx.flash(x, 1, z, '#80c0ff', 2.5 * s, 0.2); break;
      case 'lost': fx.burst(x, 1, z, RED, { n: 20, sp: 6 * s, g: -6, s: 0.12 * s, life: 0.7 }); this.v.kick('hurt', 0.5); this.v.trauma(0.25); break;
      case 'purge': fx.wave(x, 0.1, z, RED, 3 * s, 0.5); break;
      case 'refuse': n.shake = 1; break;
      case 'reach': fx.wave(x, 0.1, z, OPEN, 1.8 * s, 0.3); break;
      case 'win': case 'won': for (const q of this.net.nodes) if (q.own) fx.wave(q.x, 0.1, -q.y, OWN, 5 * s, 1); this.pulse = 1.5; break;
    }
  }
  arcAt(a, f, out) { const i = clamp(f, 0, 1) * SEG, k = Math.min(SEG - 1, Math.floor(i)); return out.lerpVectors(a.pts[k], a.pts[k + 1], i - k); }
  update(dt, voice = 0) {
    this.t += dt; const t = this.t, N = this.net, fx = this.fx, s = this.s, u = this.map.material.uniforms;
    this.pulse = damp(this.pulse || 0, 0, 2, dt);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    const world = this.kind === 'world';
    const ownC = world ? '#ffb040' : OWN;
    N.nodes.forEach((n, i) => {
      const can = !this.demo && N.can(n), x = n.x, z = -n.y;
      let c = n.dead ? '#301010' : n.purge > 0 ? RED : n.own ? (world && i % 3 === 0 ? RED : ownC) : can ? OPEN : DIM;
      if (n.found) c = '#ffe080';
      n.h = damp(n.h, n.own ? (1.3 + (i % 3) * 0.3) * s : (0.3 + n.k) * s, 6, dt); n.pop = damp(n.pop, 0, 5, dt); n.shake = damp(n.shake || 0, 0, 8, dt);
      const ox = Math.sin(t * 70) * n.shake * 0.3 * s, blink = n.purge > 0 ? 0.5 + 0.5 * Math.sin(t * 14) : 1;
      Q.identity();
      this.pillars.setMatrixAt(i, M.compose(V.set(x + ox, 0, z), Q, S.set(1, n.h, 1)));
      this.bases.setMatrixAt(i, M.compose(V, Q, S.setScalar(1 + n.pop * 0.5)));
      this.gems.setMatrixAt(i, M.compose(V.set(x + ox, n.h + 0.5 * s + Math.sin(t * 2 + i) * 0.08 * s, z), Q.setFromAxisAngle(up, t * (can ? 3 : 1) + i), S.setScalar(n.dead ? 0.01 : (can || n.own || n.target ? 1 : 0.6) * (1 + n.pop))));
      const k = n.own || can ? 1.8 * blink : 0.7;
      this.pillars.setColorAt(i, col.set(c).multiplyScalar(k * 0.6)); this.bases.setColorAt(i, col.set(c).multiplyScalar(k * 0.4)); this.gems.setColorAt(i, col.set(c).multiplyScalar(k * 1.3));
      fx.shadow(x, 0.05, z, 1.1 * s, 0.6);
      if (!n.dead) fx.glow(x, n.h + 0.5 * s, z, (n.own ? 1.6 : can ? 1.3 : 0.7) * s, c, 0.6 * blink, 1.2);
      if (can && !this.demo) fx.ring(x, 0.12, z, (1.0 + 0.15 * Math.sin(t * 4 + i)) * s, OPEN, 0.7, 1.5);
      if (n.k > 0 && !n.own) fx.disc(x, 0.1, z, 1.6 * s * n.k + 0.3, OWN, 0.8, 1.5);
      if (n.target && !n.own) {
        fx.beam(x, 0, z, x, 9 * s, z, 0.25 * s, GOAL, 0.5, 1.5); fx.ring(x, 0.14, z, (1.4 + ((t * 0.8) % 1) * 1.4) * s, GOAL, 1 - (t * 0.8) % 1, 2);
        fx.glow(x, 3.2 * s, z, 0.8 * s, GOAL, 1, 2.5);
      }
      if (n.purge > 0) { const f = sat(n.purge / (n.purgeMax || 4)); fx.ring(x, 0.15, z, (0.8 + f * 2.2) * s, RED, 1, 3); fx.disc(x, 0.1, z, 1.8 * s, RED, 0.5 * blink, 1.5); if (n.guard) fx.disc(x, 0.2, z, 1.6 * s * n.guard, '#80c0ff', 0.8, 2); }
      if (N.queue.includes(i)) fx.ring(x, 0.16, z, 0.7 * s, '#ffffff', 0.9, 2);
      if (i < 32) u.uN.value[i].set(x, z, n.own ? 1 : n.k * 0.5);
    });
    for (let i = N.nodes.length; i < 32; i++) u.uN.value[i].z = 0;
    let li = 0; const stride = Math.max(1, Math.floor(N.nodes.length / 8));
    for (let i = 0; i < N.nodes.length && li < 8; i += stride) { const n = N.nodes[i]; if (!n.own) continue; const l = this.lamps[li++]; l.x = n.x; l.z = -n.y; l.y = 1.5 * s; l.vol = 5; l.noVol = false; }
    for (; li < 8; li++) this.lamps[li].noVol = true;
    for (const m of [this.pillars, this.bases, this.gems]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    const ca = this.lines.geometry.attributes.color;
    this.arcs.forEach((a, j) => {
      const A = N.nodes[a.a], B = N.nodes[a.b], both = A.own && B.own, one = A.own !== B.own && !A.dead && !B.dead;
      const grow = (A.from === a.b && A.k > 0 && !A.own) ? [A, 1] : (B.from === a.a && B.k > 0 && !B.own) ? [B, 0] : null;
      col.set(both ? ownC : one && !this.demo ? OPEN : DIM).multiplyScalar(both ? 2 : one && !this.demo ? 0.8 : A.dead || B.dead ? 0.05 : 0.3);
      for (let i = 0; i < SEG; i++) {
        let r = col.r, g = col.g, b = col.b;
        if (grow) { const f = grow[1] ? 1 - (i + 0.5) / SEG : (i + 0.5) / SEG; if (f < grow[0].k) { r = 0.6; g = 3; b = 1.6; } }
        ca.setXYZ((j * SEG + i) * 2, r, g, b); ca.setXYZ((j * SEG + i) * 2 + 1, r, g, b);
      }
      if (grow) { this.arcAt(a, grow[1] ? 1 - grow[0].k : grow[0].k, V); fx.glow(V.x, V.y, V.z, 0.7 * s, '#ffffff', 0.9, 1.8); fx.glow(V.x, V.y, V.z, 1.5 * s, OWN, 0.6, 1.2); }
      else if (both) { this.arcAt(a, (t * 0.5 + a.ph) % 1, V); fx.glow(V.x, V.y, V.z, 0.5 * s, ownC, 0.9, 2.5); }
    });
    ca.needsUpdate = true;
    for (const p of this.peers) { const n = N.nodes[p.n]; if (!n) continue; const a = t * 3 + p.id; fx.glow(n.x + Math.cos(a) * 1.1 * s, 1.5 * s, -n.y + Math.sin(a) * 1.1 * s, 0.9 * s, p.color, 1, 3); fx.ring(n.x, 0.2, -n.y, 1.3 * s, p.color, 1, 2.5); }
    const cur = !this.demo && this.showCursor && N.nodes[N.cur];
    this.cursor.visible = !!cur; if (cur) { this.cursor.position.set(cur.x, 0.2, -cur.y); this.cursor.rotation.y = t; }
    u.uDark.value = N.dark ?? -999; u.uK.value = this.pulse + voice * 0.5; if (world) u.uO.value.set('#ff9040');
    this.camera(dt);
  }
  camera(dt) {
    const cam = this.R.cam, [x0, y0, x1, y1] = this.net.box, cx = (x0 + x1) / 2, cz = -(y0 + y1) / 2, w = x1 - x0 + 4 * this.s, h = y1 - y0 + 4 * this.s;
    const pos = new THREE.Vector3(), at = new THREE.Vector3(cx, 0, cz); let fov = 40;
    if (this.demo) {
      const a = Math.sin(this.t * 0.07) * 0.5, r = Math.max(w, h * 1.5) * 0.75;
      pos.set(cx + Math.sin(a) * r, r * 0.45, cz + Math.cos(a) * r); fov = cam.aspect < 1 ? 65 : 45;
    } else {
      // fit the whole map between the HUD strips; tall screens turn it on its side
      this.turned = cam.aspect < 0.85;
      const tilt = 0.42, tv = Math.tan(fov / 2 * Math.PI / 180), th = tv * cam.aspect;
      const across = this.turned ? h : w, deep = this.turned ? w : h;
      const d = Math.max(across / 2 / th, deep * Math.cos(tilt) / 2 / (tv * (this.turned ? 0.64 : 0.74)));
      if (this.turned) pos.set(cx - Math.sin(tilt) * d, Math.cos(tilt) * d, cz); else pos.set(cx, Math.cos(tilt) * d, cz + Math.sin(tilt) * d);
    }
    const k = this.v.camHook?.(this); if (k) { pos.fromArray(k.pos); at.fromArray(k.at); fov = k.fov || fov; }
    this.R.fx.dof = k?.dof ?? (this.demo ? 0.4 : 0); this.R.fx.focus = k?.focus || pos.distanceTo(at); this.R.fx.dofNear = 0.5;
    this.v.camPos.copy(pos); this.v.camAt.copy(at); this.v.place(cam, fov, dt); this.R.focus(at);
  }
  // Screen directions to map directions.
  nav(n) { return n && this.turned ? [n[1], -n[0]] : n; }
  pick(px, py) {
    let best = -1, bd = 0.07;
    for (const n of this.net.nodes) {
      const p = this.v.project(n.x, 0.6 * this.s, -n.y), d = Math.hypot((p.x - px) * this.R.cam.aspect, p.y - py) * (this.net.can(n) || n.purge > 0 ? 0.7 : 1);
      if (d < bd) { bd = d; best = n.i; }
    }
    return best;
  }
  dispose() { this.clearDyn(); this.R.lamps = []; this.group.removeFromParent(); freeCanvas(this.tex); for (const o of this.group.children) { o.geometry?.dispose(); o.material?.dispose(); } }
}
