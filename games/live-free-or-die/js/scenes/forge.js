// Close work with sunlight, molten metal, tugs and an axe.
import { Scene, V3, THREE } from '../view.js';
import { Props, pbrSets, grid, prep, patch, star, globe, SUN, COLD, TEAL, VIOLET, RED } from '../gfx/kit.js';
import { lathe, cut, log, logEnd, logFaces } from '../gfx/shapes.js';
import { field, drawField, traffic, drawTraffic, swarm, sunbeam, aimAt, yawTo, body, room, roomCam, clutter } from './common.js';
import { clamp, damp, lerp, rng, smooth, wrap, TAU } from '../util.js';

const K = 100; // world units per unit of the simulation disc
const GREEN = [0.6, 3, 1.2];

export class ForgeScene extends Scene {
  async load() {
    const S = this.S, m = this.m, d = m.def; this.kind = m.kind; this.what = d.body; this.dof = 0.25; this.fxOn = 0;
    if (m.kind === 'chop') return this.loadChop();
    const neural = d.set === 'neural', bay = d.set === 'troybay'; this.neural = neural; this.late = d.set !== 'rock';
    const look = neural ? 'holo' : bay ? 'bay' : d.set;
    // Where the star itself is in frame, its light comes from there.
    const up = m.kind === 'spin' ? -1500 : 700, lit = (d.set === 'rock' || d.set === 'belt') && ['heat', 'spin'].includes(m.kind);
    const sunAt = V3(-2300, up + 500, -4000), wall = d.body === 'wall';
    await Promise.all([S.setLook(look, neural ? { sky: 0.2, stars: 0 } : bay ? { fog: [0.02, 0.03, 0.06, 0.0006], sun: [-0.5, 0.6, 0.6], sunCol: [2.2, 2.5, 3.2] } : { sun: lit ? [-0.95, 0.4, -0.25] : wall ? [-0.8, 0.5, 0.35] : [-0.75, 0.45, 0.5], key: lit ? [0.16, 0.17, 0.22, 1.4] : [0.1, 0.1, 0.12, 1.2], sky: 1.8, vol: [0, 20000, 0, 0.002], ...(lit ? { rim: [0.5, 0.4, 0.3, 3], bounce: [0.08, 0.1, 0.16] } : {}), ...(d.set === 'troy' ? { planet: { dir: [0.8, 0.2, -1], dist: 12, face: [-70, 20] } } : {}) }),
      S.need(['collector', 'vda', 'mirror', 'tug', 'monkey', 'fabber', 'constitution'])]);
    this.focus = V3(); this.focusR = 160;
    if (!neural && !bay) {
      this.rocks = field(S.R.q.lod > 1 ? 140 : 60, 21, 700, 3000, 0.3, 6, 60); this.mirrors = swarm(40, 3, lit ? V3(650, 320, -700) : V3(-650, 300, -700), 260, 20);
      if (d.set === 'rock' || d.set === 'belt') {
        // the star that feeds the work, and a far world for scale
        if (lit) { this.sunAt = sunAt; this.sun = star(S); this.sun.position.copy(this.sunAt); this.sun.scale.setScalar(d.set === 'rock' ? 150 : 70); }
        if (d.set === 'belt' && m.kind !== 'billiards') { const g = await globe(S, 'giant', { r: 500, tint: [1, 0.85, 0.7] }); g.position.set(lit ? 2300 : -2300, up - 1500, -4500); }
        this.traffic = traffic(8, 6, ['tug'], 900);
      }
    }
    this.src = V3(-420, 260, 120);
    const X = await pbrSets('steel', 'plate');
    this.metal = new Props(S, 'box', { set: X.steel, col: [1, 1, 1.05], metal: 0.6, rough: 0.5, seams: 2, wear: 0.6, bevel: 1.6, k: 0.012 }, 160);
    this.rod = new Props(S, 'cyl', { set: X.steel, col: [0.8, 0.8, 0.85], metal: 0.8, rough: 0.4 }, 200);
    this.lit = new Props(S, 'box', { col: [1, 1, 1], rough: 0.4, wear: 0 }, 200);
    this.bits = clutter(60, 7, -260, 260, -160, 160, 6, 26);
    switch (m.kind) {
      case 'heat': {
        this.data = new Uint8Array(m.N * m.M * 4); this.tex = new THREE.DataTexture(this.data, m.N, m.M); this.tex.wrapS = THREE.RepeatWrapping; this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.tex.needsUpdate = true;
        this.b = body(S, { field: this.tex, seed: 1.7, glow: [0.8, 0.8, 0.8] }, this.what === 'balloon' ? S.sphere : S.T.rocks.geos[4]); break;
      }
      case 'trace':
        if (neural) { const r = rng(4); this.nodes = Array.from({ length: 70 }, () => { const a = r() * TAU, u = r.range(-1, 1), s = Math.sqrt(1 - u * u), R = r.range(90, 190); return V3(Math.cos(a) * s * R * 1.3, u * R * 0.8, Math.sin(a) * s * R - 120); }); this.links = []; this.nodes.forEach((a, i) => { const near = this.nodes.map((b, j) => [a.distanceTo(b), j]).sort((p, q) => p[0] - q[0]); for (let k = 1; k < 4; k++) if (near[k][1] > i) this.links.push([i, near[k][1]]); }); this.gems = new Props(S, 'low', { col: [0.3, 0.7, 1], rough: 0.2, sss: [0.4, 0.8, 1], sssK: 1.5, wear: 0 }, 80); this.focus = null; }
        else if (this.what === 'iron') this.b = body(S, { seed: 2.3, nstr: 0.7 });
        else if (this.what === 'troyrock') { this.b = body(S, { seed: 4.1, hole: 0.01, depth: 0.02, nstr: 0.7 }); this.pit = new Props(S, 'disc', { col: [0.05, 0.04, 0.04], rough: 0.9 }, 2); this.wall = new Props(S, new THREE.CylinderGeometry(1, 1, 1, 48, 1, true).rotateX(Math.PI / 2), { set: X.steel, col: [0.5, 0.45, 0.4], metal: 0.6, rough: 0.6, double: true }, 1); }
        else if (this.what === 'wall') { this.b = body(S, { cast: true, a: S.T.ironA, n: S.T.ironN, h: S.T.ironH, glow: [0.4, 0.4, 0.4], seed: 3.1, nstr: 1, depth: 0.012 }); }
        else { this.slab = new Props(S, 'box', { set: X.plate, col: [0.8, 0.82, 0.9], metal: 0.6, rough: 0.5, seams: 1, wear: 0.7, k: 0.04, bevel: 2.5 }, 8); this.back = new Props(S, 'box', { set: X.steel, col: [0.45, 0.47, 0.55], metal: 0.7, rough: 0.55, seams: 1, wear: 0.8, k: 0.01, bevel: 2 }, 2); this.paint = new Props(S, 'box', { set: X.steel, texK: 0.5, col: [1, 1, 1], metal: 0.3, rough: 0.5, wear: 0.8, k: 0.03, bevel: 0.4 }, 60); }
        break;
      case 'spin':
        if (this.what === 'steel') { this.torus = body(S, { seed: 0.7, nstr: 0.6, depth: 0.01 }, prep(new THREE.TorusGeometry(1, 0.07, 16, 128).rotateX(Math.PI / 2))); this.b = body(S, { seed: 0.7 }); }
        else this.b = body(S, { seed: 5.5, nstr: 0.5, glow: [1, 0.95, 0.85], sss: [1, 0.8, 0.6], sssK: 0.6 });
        break;
      case 'pull':
        if (this.what === 'comet') { this.b = body(S, { seed: 4.1, hole: 0.3, depth: 0.03 }); this.ice = body(S, { seed: 8, sss: [0.5, 0.8, 1], sssK: 1.2, rough: 0.5 }, S.T.rocks.geos[2]); this.pit = new Props(S, 'disc', { col: [0.01, 0.01, 0.01], rough: 0.9 }, 2); this.wall = new Props(S, new THREE.CylinderGeometry(1, 1, 1, 48, 1, true).rotateX(Math.PI / 2), { set: X.steel, col: [0.4, 0.36, 0.33], metal: 0.5, rough: 0.7, double: true }, 1); }
        else this.b = body(S, { cast: true, a: S.T.ironA, n: S.T.ironN, h: S.T.ironH, glow: [0.4, 0.4, 0.4], seed: 3.1, nstr: 1, depth: 0.015 });
        this.ang = 0; break;
      case 'billiards': this.b = body(S, { cast: true, a: S.T.ironA, n: S.T.ironN, h: S.T.ironH, glow: [0.4, 0.4, 0.4], seed: 3.1, nstr: 1, depth: 0.015 }); grid(S, 500, 25, [0.2, 0.45, 0.9], 0.25, 1).position.y = -30; this.dof = 0; break;
      case 'align': {
        this.seg = new Props(S, 'hex', { col: [0.1, 0.2, 0.6], metal: 0.6, rough: 0.12, sss: [0.3, 0.5, 1], sssK: 0.8, wear: 0 }, 12);
        this.facet = new Props(S, 'hex', { col: [0.25, 0.4, 0.9], metal: 0.8, rough: 0.08, wear: 0 }, 100);
        this.bezel = new Props(S, 'hex', { set: X.steel, col: [0.9, 0.9, 0.95], metal: 0.9, rough: 0.35, k: 2 }, 12);
        this.frame = new Props(S, 'ring', { set: X.steel, col: [0.7, 0.7, 0.75], metal: 0.9, rough: 0.35 }, 2);
        this.blend = 0; break;
      }
    }
  }
  aim(sx, sy) { return this.aimFront(sx, sy, this.R || K); }
  P(x, y, z = 0) { return V3(x * K, y * K, z); }

  update(dt) {
    const m = this.m;
    this.fxOn = damp(this.fxOn, m.on && !m.over ? 1 : 0, 14, dt);
    switch (this.kind) {
      case 'chop': roomCam(this, this.tall ? 2.6 : 4.2, 2.6, 0.16, 0.12, 1.1); break;
      case 'spin': { const D = this.fit(390, 280, 40); this.cam(0, D * 0.55, D * 0.84 + 40, 0, 0, 40, 40); break; }
      case 'billiards': this.table(0, 0, 270, 250, 1.15, 40); break;
      case 'pull': this.ang += dt * (1 - m.progress) * 1.2; this.front(this.what === 'levers' ? 420 : 270, 250, 36); break;
      case 'align': this.blend = damp(this.blend, m.firing ? 1 : 0, 2.5, dt); this.front(260, 240, 36); break;
      case 'heat': this.front(250, 240, 32); break;
      default: this.front(250, 230, 36);
    }
  }
  handle(e) {
    const m = this.m, fx = this.fx, v = this.v, c = this.P(m.cx, m.cy, 5);
    switch (e.type) {
      case 'clear': fx.ring(c.x, c.y, c.z, 10, 90, 0.6, 3, 1.5, 0.5); fx.sparks(c.x, c.y, c.z, 50, 120, 6, 2.5, 0.6, 0, 0, 40, 1, 1); for (let i = 0; i < 5; i++) fx.puff(c.x, c.y, c.z, 8, 40, 1.5, 0.3, 0.4, fx.r(-60, 60), fx.r(-60, 60), 40, 0.8); break;
      case 'knot': fx.sparks(c.x, c.y, c.z, 60, 140, 8, 4, 1, 0, 0, 30, 0.8, 1.2); fx.flash(c.x, c.y, c.z, 60, 5, 3, 1, 0.3, 6); v.shake(0.3); break;
      case 'gust': v.shake(0.15); break;
      case 'snap': fx.sparks(c.x, c.y, c.z, 50, 120, 6, 3, 1, 0, 0, 0, 0.8, 1); v.shake(0.5); break;
      case 'impact': { const x = m.hit.hx * K, z = -m.hit.hy * K; fx.explode(x, 0, z, 1.6, 0, 0, 0, { ring: true, n: { x: 0, y: 1, z: 0 }, debris: 20 }); v.shake(0.8); v.flash(0.4); break; }
      case 'lock': { const p = this.segAt(e.i); fx.ring(p.x, p.y, 10, 10, 60, 0.5, 0.6, 1.4, 4); fx.flash(p.x, p.y, 10, 50, 1, 2, 5, 0.3, 6); if (m.firing) { fx.ring(0, 0, 10, 20, 220, 1, 0.6, 1.4, 4); v.flash(0.3); } break; }
      case 'miss': v.shake(0.2); v.hurt(0.3); break;
      case 'vapor': { const p = this.P(e.x, e.y); fx.explode(p.x, p.y, 0, 1.4, 0, 0, 0, { ring: true, debris: 10 }); v.shake(0.35); v.flash(0.15); break; }
      case 'chop':
        this.hitT = 0; this.missed = !!e.miss;
        if (e.miss) { v.shake(0.15); for (let i = 0; i < 3; i++) fx.puff(0, 0.6, 0, 0.08, 0.3, 0.8, 0.5, 0.3, fx.r(-0.5, 0.5), 0.3, fx.r(-0.3, 0.3)); }
        else { this.halves.push({ t: 0, a: fx.r(-0.4, 0.4) }); v.shake(e.perfect ? 0.3 : 0.15); for (let i = 0; i < (e.perfect ? 14 : 8); i++) this.chips.push({ x: 0, y: 0.95, z: 0, vx: fx.r(-1.8, 1.8), vy: fx.r(1, 3), vz: fx.r(-1, 1.5), t: 0, s: fx.r(0.02, 0.05) }); if (e.perfect) fx.flash(0, 1.95, 0.1, 0.6, 2, 1.4, 0.5, 0.3, 6); }
        break;
      case 'won': if (this.kind !== 'chop') { fx.ring(0, 0, 20, 40, 260, 1.2, 2.5, 1.8, 0.8); v.flash(0.15); } break;
      case 'lost': if (this.kind !== 'chop' && !this.neural) { fx.explode(0, 0, 60, 3, 0, 0, 0, { ring: true, debris: 20 }); v.shake(0.8); } break;
    }
  }

  emitter(to, w = 5, k = this.fxOn, src = this.src, i = 0) {
    const [yw, pt] = aimAt(src, to); this.S.ship(this.late ? 'vda' : 'collector', src.x, src.y, src.z, 90, yw, pt, 0, { glow: 0.3 + k });
    if (k > 0.03) { sunbeam(this.fx, src, to, w, k, i); this.fx.addLight(to.x, to.y, to.z + 30, 12 * k, 7 * k, 3 * k, 160); }
  }
  reticle(p, r, c = COLD, a = 1) { this.fx.glow.push(p.x, p.y, p.z, r, c[0] * 0.5, c[1] * 0.5, c[2] * 0.5, a, 0, 0, 3, 0.04); }
  draw(dt) {
    const S = this.S, m = this.m, fx = this.fx;
    if (this.kind === 'chop') return this.drawChop(dt);
    if (this.rocks) drawField(S, this.rocks);
    if (this.traffic) drawTraffic(S, this.traffic);
    if (this.sun) { const p = this.sunAt, r = this.sun.scale.x; fx.sprite(p.x, p.y, p.z, r * 6, 0.8, 0.5, 0.25); fx.sprite(p.x, p.y, p.z, r * 18, 0.12, 0.07, 0.03); }
    if (this.mirrors && this.kind !== 'billiards') for (const q of this.mirrors) S.ship('mirror', q.x, q.y, q.z, q.r, (this.sun ? 2.2 : -2.2) + Math.sin(this.t * 0.3 + q.p) * 0.1, 0.3, 0, { glow: 0.2 });
    this[this.kind](dt);
    for (const q of this.v.peers) { const c = q.rgb || [0.4, 0.8, 1], p = this.P(q.x / 10, q.y / 10, 60); fx.glow.push(p.x, p.y, p.z, 12, c[0] * 2, c[1] * 2, c[2] * 2, 0.8, 0, 0, 3, 0.06); }
    if (m.strain > 0.7 && !m.over) this.v.hurtV = Math.max(this.v.hurtV, (m.strain - 0.7) * 1.2);
  }

  heat() {
    const m = this.m, fx = this.fx, inf = m.def.inflate, R = inf ? K * (0.7 + 0.3 * m.grow) : K * 0.97; this.R = R;
    for (let i = 0; i < m.cells.length; i++) this.data[i * 4] = clamp(m.cells[i] / 1.1, 0, 1) * 255;
    this.tex.needsUpdate = true;
    const x = m.cx, y = m.cy, z = Math.sqrt(Math.max(0.05, 1 - x * x - y * y));
    const d = V3(x, y, z).normalize(), c = Math.cos(m.spin), sn = Math.sin(m.spin);
    this.b.u.uSpot.value.set(d.x * c + d.z * sn, d.y, -d.x * sn + d.z * c, 0.22); this.b.u.uSpotK.value = this.fxOn * 0.5;
    this.b.draw(0, 0, 0, R, R, R, -m.spin, 0, 0, { round: inf ? 1 : 0.55 + 0.45 * m.progress, metal: this.what === 'rock' ? 0.3 : 0.6, tint: [1.15, 1.1, 1.1] });
    const hit = V3(x, y, z).multiplyScalar(R * 1.02);
    this.emitter(hit, 6);
    if (this.late) this.emitter(hit, 4, this.fxOn * 0.7, V3(430, -200, 100), 1);
    if (!m.on) this.reticle(hit.clone().setZ(R + 5), (m.def.spot || 0.5) * R * 0.6, m.cool > 0 ? RED : COLD);
    // marks for sectors still cold on the near side
    for (let j = 1; j < m.M - 1; j++) for (let i = 0; i < m.N; i++) {
      const p = m.cellPos(i, j), h = m.cells[j * m.N + i]; if (p.z < 0.25) continue;
      if (h > m.band[1] + 0.08) { fx.sprite(p.x * R, p.y * R, p.z * R + 5, 22, 4, 3, 2, 0.6 + 0.4 * Math.sin(this.t * 15)); if (Math.random() < 0.2) fx.puff(p.x * R, p.y * R, p.z * R, 6, 30, 1.5, 0.4, 0.4, p.x * 50, p.y * 50, p.z * 30, 1); }
      else if (h < m.band[0]) fx.sprite(p.x * R * 1.03, p.y * R * 1.03, p.z * R * 1.03, 7, 0.2, 0.6, 1.4, 0.5 * p.z);
    }
    const avg = m.avg; fx.sprite(0, 0, -R * 1.2, R * 3.4, 0.9 * avg, 0.3 * avg, 0.06 * avg);
    if (!this.late) this.S.ship('monkey', 300, -150, -250, 110, 1.1, 0, 0, { thrust: 0.3 });
  }

  trace() {
    const m = this.m, fx = this.fx, S = this.S, t = this.t, W = this.what, T = this.P(m.tx, m.ty, 4), C = this.P(m.cx, m.cy, 6), pr = m.progress;
    const col = this.neural ? TEAL : SUN;
    if (this.neural) {
      const a = t * 0.05, ca = Math.cos(a), sa = Math.sin(a), N = this.nodes.map(n => V3(n.x * ca + (n.z + 120) * sa, n.y, -n.x * sa + (n.z + 120) * ca - 120));
      N.forEach((n, i) => { const on = i / N.length < pr, k = on ? 1 : 0.25; this.gems.put(n.x, n.y, n.z, 3 + (i % 3), 3 + (i % 3), 3 + (i % 3), t + i, 0, 0, on ? [0.6, 1, 1] : [0.8, 0.5, 1], k * 1.5); fx.sprite(n.x, n.y, n.z, 14, 0.2 * k, 0.7 * k, 1 * k); });
      this.links.forEach(([i, j], k) => { const A = N[i], B = N[j], on = i / N.length < pr; fx.beam(A.x, A.y, A.z, B.x, B.y, B.z, 1.2, on ? TEAL : VIOLET, on ? 0.35 : 0.15, k); if (on && k % 3 === 0) { const u = (t * 0.6 + k * 0.37) % 1; fx.sprite(lerp(A.x, B.x, u), lerp(A.y, B.y, u), lerp(A.z, B.z, u), 6, 1, 3, 3); } });
    } else if (W === 'iron') {
      const R = 125 - 25 * pr; { const x = m.cx * K / R, y = m.cy * K / R, z = Math.sqrt(Math.max(0.1, 1 - x * x - y * y)), a = t * 0.25, c = Math.cos(a), s = Math.sin(a), d = V3(x * c + z * s, y, z * c - x * s).normalize(); this.b.u.uSpot.value.set(d.x, d.y, d.z, 0.15); }
      this.b.u.uSpotK.value = 0.6 * this.fxOn; this.b.draw(0, 0, -R + 10, R, R, R, -t * 0.25, 0, 0, { heat: 0.55, metal: 0.9, tint: [1.2, 1.2, 1.25] });
      // the strand drawn off toward the collector
      const E = V3(330, 160, -60); let prev = T;
      for (let i = 1; i <= 24; i++) { const u = i / 24, q = V3().lerpVectors(T, E, u); q.y += Math.sin(u * 9 - t * 4) * 6 * u; q.z += 40 * Math.sin(u * 3); fx.beam(prev.x, prev.y, prev.z + 8, q.x, q.y, q.z + 8, 3.5 * (1 - u * 0.6), [4, 1.6 - u, 0.4], 0.9 * Math.max(0.2, m.lock), i); prev = q; }
      S.ship('tug', E.x, E.y, E.z, 50, ...aimAt(E, T), 0, { thrust: 0.6 });
    } else if (W === 'troyrock') {
      const R = 420, hole = 0.115; this.b.u.uHole.value = hole;
      this.b.draw(0, 0, -R + 4, R, R, R, Math.PI, 0, 0, { metal: 0.3, heat: 0.12 + pr * 0.15, k: 3, tint: [0.6, 0.58, 0.56] });
      const hr = hole * R, depth = 20 + 200 * pr;
      this.wall.put(0, 0, -depth / 2, hr, hr, depth, 0, 0, 0, [1, 1, 1], 0, 0.5);
      this.pit.put(0, 0, -depth, hr, 2, hr, 0, Math.PI / 2);
      fx.addLight(0, 0, -depth * 0.5, 10, 4, 1, 200); fx.sprite(0, 0, -depth + 5, hr * 1.6, 3, 1.2, 0.3); fx.sprite(0, 0, -depth + 8, hr * 0.8, 4, 2.5, 1);
      if (Math.random() < 0.3 * m.lock) fx.puff(fx.r(-20, 20), fx.r(-20, 20), -10, 10, 40, 2, 0.2, 0.3, fx.r(-20, 20), fx.r(-20, 20), 50, 1);
    } else if (W === 'wall') {
      const R = 900; this.b.draw(0, 0, -R, R, R, R, 1.2, 0.3, 0, { metal: 0.6, tint: [0.42, 0.42, 0.44], k: 3.5 });
      for (const b of this.bits.slice(0, 12)) if (Math.abs(b.z) > 60) { const g = Math.sqrt(R * R - b.x * b.x - b.z * b.z) - R; fx.sprite(b.x, b.z, g + 6, b.s, 1.5, 0.4, 0.1, 0.4 + 0.3 * Math.sin(t * 6 + b.x)); if (b.k > 0.8 && Math.random() < 0.02) fx.puff(b.x, b.z, g + 5, 10, 40, 3, 0.1, 0.4, 10, 10, 15, 0.6); }
      fx.addLight(-150, 100, 100, 3, 0.4, 0.2, 260);
    } else {
      this.back.put(0, 0, -30, 900, 600, 20);
      const out = smooth((pr - 0.9) * 10) * 40 + (m.over ? 30 : 0);
      this.slab.put(0, 0, -10 + out, 118, 88, 30, 0, 0, 0, [1.1, 1.05, 1]);
      // ribs, a hatch and hazard paint on the plug
      this.slab.put(0, 0, 6 + out, 84, 56, 4, 0, 0, 0, [0.8, 0.8, 0.85]); this.metal.put(0, 0, 9 + out, 40, 26, 4, 0, 0, 0, [0.9, 0.85, 0.8]);
      for (const s of [-1, 1]) { this.rod.span(s * 30, -20, 10 + out, s * 30, 20, 10 + out, 2.5); for (let i = 0; i < 9; i++) this.paint.put(-48 + i * 12, s * 38, 5.3 + out, 7, 5, 1, 0, 0, 0, i % 2 ? [0.05, 0.05, 0.05] : [1.6, 1.0, 0.1]); for (const o of [-1, 1]) this.rod.put(s * 52, o * 30, 6 + out, 2.5, 3, 2.5, 0, Math.PI / 2); }
      this.lit.put(0, 0, 11.3 + out, 24, 2, 1, 0, 0, 0, [1, 0.5, 0.15], 1.5);
      for (const [x, y, w, h] of [[0, 100, 400, 100], [0, -100, 400, 100], [-135, 0, 140, 100], [135, 0, 140, 100], [-300, 0, 190, 300], [300, 0, 190, 300], [0, 200, 800, 100], [0, -200, 800, 100]]) this.metal.put(x, y, -12, w, h, 26);
      for (const b of this.bits) if ((Math.abs(b.z) > 70 || Math.abs(b.x) > 100) && Math.abs(b.x) < 200 && Math.abs(b.z) < 145) { if (b.k < 0.6) { this.metal.put(b.x, b.z, 4, b.s, b.s * 0.7, 8 * b.h, 0, 0, 0, b.k < 0.1 ? [1.5, 1.0, 0.5] : [1, 1, 1]); if (b.k < 0.2) this.lit.put(b.x, b.z, 4.5 + 4 * b.h, b.s * 0.5, 1.5, 1, 0, 0, 0, [0.4, 0.7, 1], 1.5); } else for (let j = 0; j < 2; j++) this.rod.span(b.x - 30, b.z + j * 8, 5, b.x + 30, b.z + j * 8, 5, 3); }
      for (let i = -6; i <= 6; i++) for (const s of [-1, 1]) this.rod.put(i * 30, s * 56, 2, 2.5, 3, 2.5, 0, Math.PI / 2);
      for (let i = 0; i < 2; i++) { const x = (i ? 1 : -1) * 150, G = V3(x, -20, 90), A = V3(x * 0.3, 0, 8 + out); S.ship('tug', G.x, G.y, G.z, 24, ...aimAt(G, A), 0, { thrust: 0.5 + m.lock * 0.5 }); fx.beam(G.x, G.y, G.z, A.x, A.y, A.z, 1.2, COLD, 0.12 + 0.25 * m.lock, i); }
    }
    // the seam ahead and the cut behind
    const z = W === 'iron' ? 16 : 8;
    for (let i = 1; i < 22; i++) { const s = m.s + i * 0.25; if (s > m.def.work) break; const [x, y] = m.at(s); fx.sprite(x * K, y * K, z, 4, 0.5, 1.2, 2.2, 1 - i / 22); }
    const tr = m.trail, n = tr.length, from = Math.max(1, n - (m.path === 'circle' || m.path === 'spiral' ? 70 : 160));
    for (let i = from; i < n; i++) { const a = tr[i - 1], b = tr[i], age = (n - i) / (n - from), k = 1 - age * 0.8; fx.beam(a[0] * K, a[1] * K, z, b[0] * K, b[1] * K, z, 3, this.neural ? TEAL : [4, 0.6 + 1.6 * k, 0.2 + 0.6 * k * k], k, i); }
    for (const k of m.knots) if (k.hp > 0) { const [x, y] = m.at(k.at * m.def.work); fx.sprite(x * K, y * K, z + 2, 16 * (0.5 + k.hp * 0.5), 3, 0.5, 0.3, 0.8, 6, t); }
    if (m.slag > 0.1) for (let i = 0; i < m.slag * 14; i++) { const a = i * 2.4, r = 8 + i * 1.5; S.rock(i, T.x + Math.cos(a) * r, T.y + Math.sin(a) * r, z + 4, 4 + (i % 3), a, t + i, { heat: 0.8 }); }
    const inside = Math.hypot(m.cx - m.tx, m.cy - m.ty) < m.radius, rc = inside ? GREEN : COLD;
    fx.flat(T.x, T.y, z + 4, m.radius * K / 0.9, rc[0] * 0.6, rc[1] * 0.6, rc[2] * 0.6, 1, 10, 0.04, 0, 0, 1);
    fx.flat(T.x, T.y, z + 4, m.radius * K, rc[0] * 0.3, rc[1] * 0.3, rc[2] * 0.3, 0.6, 11, 0, 0, 0, 1);
    C.z = z + 6;
    if (this.neural) { fx.sprite(C.x, C.y, C.z, 18, 0.5 + this.fxOn, 1.5 + this.fxOn, 2.5, 1, 6, t); if (this.fxOn > 0.1 && inside) fx.beam(C.x, C.y, C.z, T.x, T.y, C.z, 2, TEAL, 1); }
    else {
      if (W === 'plug') { const src = V3(-160, 200, 120); if (this.fxOn > 0.03) { sunbeam(fx, src, C, 3, this.fxOn, 0, COLD); fx.addLight(C.x, C.y, C.z + 20, 6, 8, 14, 150); } }
      else this.emitter(C, 4, this.fxOn * (W === 'wall' ? 0.6 : 1), V3(-300, 260, 220));
      if (this.fxOn > 0.3 && Math.random() < 0.8) fx.sparks(C.x, C.y, C.z, 3, 70, 7, 3, 0.8, 0, 0, 40, 0.6, 0.7);
    }
    if (this.fxOn < 0.5) this.reticle(C, 9, m.on && !inside ? RED : [4, 4, 4]);
  }

  spin() {
    const m = this.m, fx = this.fx, S = this.S, pr = m.progress, heat = 0.4 + m.temp * 0.65, steel = this.what === 'steel';
    const R = steel ? 30 + 100 * smooth(pr) : 55 + 70 * smooth(pr), H = steel ? 30 : 55 * (1 - 0.85 * smooth(pr));
    if (steel) {
      if (pr < 0.25) this.b.draw(0, 0, 0, 40 + pr * 200, 40 - pr * 100, 40 + pr * 200, m.ang, 0, 0, { heat, metal: 0.9 });
      if (pr > 0.1) this.torus.draw(0, 0, 0, R, R * (3 - 2 * pr), R, m.ang, 0, 0, { heat, metal: 0.9, tint: [1.3, 1.3, 1.3], k: 3 });
      S.ship('fabber', -420, 60, -500, 260, 0.7);
    } else {
      this.b.draw(0, 0, 0, R, H, R, m.ang, 0, 0, { heat, metal: 0.2 + pr * 0.5, tint: [1.2, 1.0, 0.8] });
      S.ship('monkey', 380, 0, -450, 120, 1.0, 0, 0, { thrust: 0.3 });
    }
    for (let i = 0; i < 10; i++) { const a = m.ang + i * 0.628, r = R * 1.08, x = Math.cos(a) * r, z = -Math.sin(a) * r; fx.streak(x, 0, z, -Math.sin(a), 0, -Math.cos(a), 10 + m.rate * 60, 2.5, 3, 1.2, 0.3, 0.5); }
    for (let i = 0; i < 3; i++) { const a = m.ang * 0.3 + i * 2.09, G = V3(Math.cos(a) * (R + 70), 10, -Math.sin(a) * (R + 70)), E = V3(Math.cos(a) * R, 0, -Math.sin(a) * R); S.ship('tug', G.x, G.y, G.z, 16, -a, 0, 0, { thrust: m.up ? 1.4 : 0.4 }); if (m.up) fx.beam(G.x, G.y, G.z, E.x, 0, E.z, 1.5, COLD, 0.6, i); }
    this.emitter(V3(Math.cos(m.ang) * R * 0.9, steel ? 0 : H * 0.6, -Math.sin(m.ang) * R * 0.9), 5, this.fxOn, V3(-300, 260, -150));
    fx.addLight(0, 60, 0, 10 * heat, 4 * heat, 1 * heat, 350); fx.sprite(0, -H - 60, -R * 0.8, R * 3.2, 0.6 * heat, 0.2 * heat, 0.04 * heat);
    // gauges drawn around the work: outer for spin, inner for heat
    const gauge = (r, v, want, tol, c) => {
      const N = 40; for (let i = 0; i < N; i++) { const u = i / (N - 1), a = Math.PI * (1.15 + 0.7 * u), x = Math.cos(a) * r, z = -Math.sin(a) * r, band = Math.abs(u - want) < tol, on = u <= v; this.lit.put(x, -30, z, 5, band ? 8 : 3, band ? 12 : 7, a + Math.PI / 2, 0, 0, on ? c : band ? [0.2, 1, 0.4] : [0.15, 0.17, 0.2], on ? 2 : band ? 1.2 : 0.2); }
    };
    gauge(175, m.rate, m.want, m.tol, [0.3, 0.6, 1]); gauge(158, m.temp, m.wantT, m.tol * 1.3, [1, 0.45, 0.1]);
    if (m.strain > 0.3 && Math.random() < m.strain) fx.sparks(R, 0, 0, 3, 80, 6, 2.5, 0.5, 0, 0, 0, 0.8, 0.8);
  }

  pull() {
    const m = this.m, fx = this.fx, S = this.S, t = this.t, pr = m.progress, C = this.P(m.cx, m.cy, 0), ok = Math.hypot(m.px, m.py) < m.tol, rc = ok ? GREEN : [3, 1.6, 0.4];
    const load = [lerp(1.2, 5, m.flex), lerp(2.4, 0.8, m.flex), lerp(5, 0.5, m.flex)];
    if (this.what === 'comet') {
      const R = 300; this.b.draw(0, 0, -R - 90, R, R, R, Math.PI, 0, 0, { metal: 0.3, heat: 0.2, k: 2.5, tint: [0.6, 0.58, 0.56] });
      this.wall.put(0, 0, -300, 92, 92, 400, 0, 0, 0, [1, 1, 1], 0, 0.3); this.pit.put(0, 0, -500, 110, 2, 110, 0, Math.PI / 2); fx.addLight(0, 0, -320, 6, 2.4, 0.6, 260); fx.sprite(0, 0, -480, 120, 1.0, 0.35, 0.08, 0.4 + pr * 0.5); fx.flat(0, 0, -104, 98, 1.6, 0.6, 0.15, 0.35, 4, 0.06, 0, 0, 1);
      const r = 34 * (1 - 0.6 * pr), z = 20 - 60 * pr;
      this.ice.draw(C.x, C.y, z, r, r, r, t * 0.3, t * 0.2, 0, { tint: [1.3, 1.6, 2.1] });
      fx.sprite(C.x, C.y, z - r * 1.3, r * 3.5, 0.3, 0.55, 0.9);
      const g = Math.hypot(m.gx, m.gy); if (g > 0.05) { fx.plume(C.x, C.y, z, -m.gx / g, -m.gy / g, 0, 60 + g * 80, r * 0.8, 0.5, 0.8, 1.3, 1); if (Math.random() < 0.6) fx.puff(C.x, C.y, z, r * 0.4, r * 1.5, 1.5, 0.8, 0.35, -m.gx * 90, -m.gy * 90, 10); }
      for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.5, G = V3(Math.cos(a) * 125, Math.sin(a) * 115, 30), pull = Math.max(0, Math.cos(a) * (m.ix || 0) + Math.sin(a) * (m.iy || 0)); S.ship('tug', G.x, G.y, G.z, 16, ...aimAt(G, C), 0, { thrust: 0.3 + pull }); fx.beam(G.x, G.y, G.z, C.x, C.y, z, 1.5 + pull * 1.5, COLD, 0.15 + pull * 0.8, i); }
      if (this.fxOn > 0.05) for (let i = 0; i < 4; i++) { const a = i * 1.57; fx.beam(C.x, C.y, z, Math.cos(a) * 40, Math.sin(a) * 40, -200, 3, load, this.fxOn * 0.7, i); }
      fx.flat(0, 0, 40, m.tol * K / 0.9, rc[0] * 0.5, rc[1] * 0.5, rc[2] * 0.5, 1, 10, 0.03, 0, 0, 1);
    } else {
      const R = 62; this.b.draw(0, 0, 0, R, R, R, this.ang, 0.2, 0, { metal: 0.75, k: 1 });
      for (const s of [-1, 1]) {
        let px = s * R * 0.9, py = 0; const bend = (m.py * 60 + (m.flex - 0.3) * 20) * s + m.px * 15;
        this.rod.span(s * R * 0.85, 0, 0, s * R * 1.08, 0, 0, 14); for (let i = 1; i <= 12; i++) { const u = i / 12, x = s * (R * 0.9 + u * 140), y = bend * u * u; this.rod.span(px, py, 0, x, y, 0, 8 - u * 5, [1.2, 1.2, 1.2], 0, m.flex * 0.9 * (1 - u)); this.rod.span(x - 1.5, y, 0, x + 1.5, y, 0, 9.5 - u * 5); if (i % 3 === 0) for (const o of [-1, 1]) { const G = V3(x, y + o * 9, (i % 2) * 6 - 3); S.ship('tug', G.x, G.y, G.z, 10, 0, s * 1.57, 1.2, { thrust: 0.2 + this.fxOn }); } px = x; py = y; }
      }
      fx.flat(0, 0, 70, m.tol * K / 0.9, rc[0] * 0.5, rc[1] * 0.5, rc[2] * 0.5, 1, 10, 0.03, 0, 0, 1);
      fx.sprite(C.x, C.y, 72, 16, rc[0], rc[1], rc[2], 1, 6); fx.beam(0, 0, 72, C.x, C.y, 72, 2, rc, 0.6);
    }
    // warning of the next disturbance
    if (m.next) { const [gx, gy] = m.next, l = Math.hypot(gx, gy), ux = gx / l, uy = gy / l, k = 0.6 + 0.4 * Math.sin(t * 14); for (let i = 0; i < 3; i++) { const d = -95 + i * 14 + ((t * 30) % 14); for (const s of [-1, 1]) fx.beam(ux * d, uy * d, 75, ux * (d - 10) - uy * s * 10, uy * (d - 10) + ux * s * 10, 75, 3, RED, k, i); } }
  }

  billiards() {
    const m = this.m, fx = this.fx, S = this.S, t = this.t, W = (x, y) => V3(x * K, 0, -y * K), O = W(m.obj[0], m.obj[1]), B = W(m.ball[0], m.ball[1]), tol = m.tol;
    this.b.draw(O.x, 0, O.z, m.R * K, m.R * K, m.R * K, t * 0.4, 0.3, 0, { metal: 0.75, k: 1 });
    const dir = (a, l) => V3(Math.cos(a) * l, 0, -Math.sin(a) * l);
    for (const s of [-1, 1]) { const e = dir(m.goalA + s * tol, 150); fx.beam(0, 0, 0, e.x, 0, e.z, 1.2, GREEN, 0.35); }
    for (let i = 0; i < 10; i++) { const e = dir(m.goalA, 30 + ((i * 12 + t * 15) % 120)); fx.sprite(e.x, 0, e.z, 5, 0.4, 2, 0.8); }
    const goal = dir(m.goalA, 150); fx.flat(goal.x, 0, goal.z, 14, 0.5, 2.5, 1, 1, 10, 0.06);
    if (m.phase !== 'roll') {
      S.rock(1, B.x, 0, B.z, m.r2 * K * 1.1, t, t * 0.7);
      const d = dir(m.aimA, 1), G = B.clone().addScaledVector(d, -16); S.ship('tug', G.x, 0, G.z, 9, yawTo(d.x, d.z), 0, 0, { thrust: m.phase === 'fly' ? 1.6 : 0.3 });
      if (m.phase === 'fly') fx.trail(m.hit, B.x, 0, B.z, 4, 3, 8, 1, 0.5, 0.3, 0.6);
    }
    if (m.phase === 'aim') {
      const s = m.solve(m.aimA);
      if (s) {
        const H = W(s.hx, s.hy), good = Math.abs(wrap(s.out - m.goalA)) < tol, c = good ? GREEN : [3, 1.4, 0.4], e = dir(s.out, 140);
        fx.beam(B.x, 0, B.z, H.x, 0, H.z, 1.2, COLD, 0.7); fx.flat(H.x, 0, H.z, m.r2 * K / 0.9, 0.6, 1.2, 2.5, 1, 10, 0.08); fx.beam(0, 2, 0, e.x, 2, e.z, 1.8, c, 0.9);
      } else { const e = B.clone().add(dir(m.aimA, 250)); fx.beam(B.x, 0, B.z, e.x, 0, e.z, 1.2, RED, 0.6); }
    }
  }

  segAt(i) { const a = i / this.m.segs.length * TAU + Math.PI / 2; return V3(Math.cos(a) * 70, Math.sin(a) * 70, 0); }
  align() {
    const m = this.m, fx = this.fx, S = this.S, t = this.t, b = this.blend, z = -b * 900, ox = -b * 900, oy = -b * 420, sc = 1 - b * 0.2;
    this.frame.put(ox, oy, z - 10, 108 * sc, 60 * sc, 108 * sc, 0, Math.PI / 2);
    const M = this.M ||= new THREE.Matrix4(), N = this.N ||= new THREE.Matrix4(), Qt = this.Qt ||= new THREE.Quaternion(), E = this.E ||= new THREE.Euler();
    const tile = (x, y, r, yaw, pitch, tint, em) => {
      M.compose(V3(x, y, z), Qt.setFromEuler(E.set(pitch, yaw, 0, 'YXZ')), V3(r, r, r));
      const put = (P, px, py, pz, s, h, tn, e = 0) => P.raw(N.makeScale(s, h, s).setPosition(px, py, pz).premultiply(M), tn, e);
      put(this.bezel, 0, -0.08, 0, 1.08, 0.22); put(this.seg, 0, 0.04, 0, 1, 0.08, tint, em * 0.5);
      for (let j = 0; j < 7; j++) { const a = j * 1.0472, d = j === 6 ? 0 : 0.56; put(this.facet, Math.cos(a) * d, 0.1, Math.sin(a) * d, 0.3, 0.06, tint, em * (0.5 + 0.5 * ((j * 7) % 3) / 2)); }
    };
    for (let i = 0; i < 6; i++) { const a = i * 1.0472; this.rod.span(ox, oy, z - 12, ox + Math.cos(a) * 105 * sc, oy + Math.sin(a) * 105 * sc, z - 12, 3 * sc); this.metal.put(ox + Math.cos(a) * 108 * sc, oy + Math.sin(a) * 108 * sc, z - 10, 16 * sc, 22 * sc, 16 * sc, 0, 0, a); }
    tile(ox, oy, 34 * sc, 0, Math.PI / 2, [1, 1, 1], 0.1 + m.k / m.segs.length * 1.0);
    for (const s of m.segs) {
      const p = this.segAt(s.i), cur = s === m.seg, wob = s.done ? 0 : Math.sin(s.ph * TAU) * 0.7, x = ox + p.x * sc, y = oy + p.y * sc;
      tile(x, y, 29 * sc, wob * (cur ? 1 : 0.3), Math.PI / 2 + wob * 0.4, cur ? [3, 1.6, 0.4] : s.done ? [1, 1, 1] : [0.5, 0.5, 0.6], s.done ? 0.9 : cur ? 0.6 : 0.05);
      if (s.done && b < 0.5) fx.beam(x, y, z + 8, ox, oy, z + 8, 2, COLD, 0.5, s.i);
      if (cur) {
        // the light runs around the segment; lock it at the top
        const a = Math.PI / 2 - s.ph * TAU, r = 38, tol = 0.12 * m.assist * TAU, near = m.err(s) < 0.12 * m.assist;
        fx.flat(x, y, 12, r / 0.9, 0.3, 0.5, 1, 0.8, 10, 0.03, 0, 0, 1);
        for (let i = -4; i <= 4; i++) { const q = Math.PI / 2 + i / 4 * tol; fx.sprite(x + Math.cos(q) * r, y + Math.sin(q) * r, 13, 7, 0.5, 2.5, 1); }
        fx.beam(x, y + r - 8, 13, x, y + r + 10, 13, 2.5, GREEN, 1);
        fx.sprite(x + Math.cos(a) * r, y + Math.sin(a) * r, 15, near ? 26 : 16, near ? 3 : 4, near ? 4 : 2.5, near ? 2 : 1, 1, 6);
        for (let i = 1; i < 8; i++) { const q = a + i * 0.07; fx.sprite(x + Math.cos(q) * r, y + Math.sin(q) * r, 14, 8, 2, 1.2, 0.4, 1 - i / 8); }
        // a second, wider dial around the whole array
        const R = 112; fx.flat(0, 0, 0, R / 0.9, 0.2, 0.35, 0.7, 0.6, 10, 0.01, 0, 0, 1);
        for (let i = -5; i <= 5; i++) { const q = Math.PI / 2 + i / 5 * tol; fx.sprite(Math.cos(q) * R, Math.sin(q) * R, 2, 8, 0.4, 2, 0.8); }
        fx.sprite(Math.cos(a) * R, Math.sin(a) * R, 3, 18, 4, 2.6, 1, 1, 6);
      }
    }
    if (m.firing) {
      const C = this.P(m.cx, m.cy, 0), src = V3(ox, oy, z);
      m.targets.forEach((g, i) => { const p = this.P(g.x, g.y); S.rock(i + m.kills, p.x, p.y, 0, 11 * (0.6 + 0.4 * g.hp), t + i, t * 0.6 + i, { heat: (1 - g.hp) * 1.2 }); this.reticle(p.setZ(14), 20, [3, 1.5, 0.4], 0.8); });
      if (this.fxOn > 0.03) { sunbeam(fx, src, C, 6, this.fxOn, 0, [2, 3, 6]); fx.addLight(C.x, C.y, 30, 6, 9, 18, 150); if (m.targets.some(g => Math.hypot(g.x - m.cx, g.y - m.cy) < 0.16)) fx.sparks(C.x, C.y, 5, 3, 90, 6, 3, 1, 0, 0, 0, 0.5, 0.8); }
      this.reticle(C.clone().setZ(16), 14, m.dry ? RED : COLD);
    }
  }

  // ------------------------------------------------------------ firewood
  async loadChop() {
    const S = this.S; await room(this, 'woods', { blur: 1.2, gain: 0.95, sun: [-0.7, 0.6, 0.35], sunCol: [3.4, 2.9, 2.3], key: [0.1, 0.1, 0.11, 0.6], vol: [0.012, 20, 0.1, 0.004] });
    const X = await pbrSets('bark', 'timber', 'grain', 'leaves', 'steel');
    const bark = { set: X.bark, col: [1.1, 1.0, 0.9], rough: 0.9, k: 1, depth: 0.06, uv: true }, end = { set: X.grain, col: [0.9, 0.85, 0.8], rough: 0.8, uv: true, wear: 0.15 }, split = { set: X.grain, col: [1, 0.92, 0.8], rough: 0.8, k: 0.25, double: true, wear: 0.1 };
    this.stump = new Props(S, log('stump', 4, Math.PI * 2, 0.35), bark, 2); this.stumpEnd = new Props(S, logEnd('stumpE', 4), end, 2);
    this.round = new Props(S, log('round', 9), bark, 40); this.roundEnd = new Props(S, logEnd('roundE', 9), { ...end, double: true }, 80);
    this.wedge = new Props(S, log('wedge', 9, Math.PI), bark, 80); this.wedgeEnd = new Props(S, logEnd('wedgeE', 9, Math.PI), { ...end, double: true }, 160); this.wedgeFace = new Props(S, logFaces('wedgeF', 9, Math.PI), split, 80);
    patch(S, X.leaves, 4.2, 1.6, [0.7, 0.6, 0.5]).position.z = 0.8;
    this.chip = new Props(S, cut('chip', [[-1, -0.3], [0.6, -0.5], [1, 0.1], [-0.2, 0.5]], 0.3, 0.05), { set: X.grain, col: [1, 0.9, 0.75], rough: 0.8, k: 0.2 }, 160);
    this.head = new Props(S, cut('axe', [[-0.05, -0.035], [0.03, -0.03], [0.1, -0.05], [0.15, -0.085], [0.165, 0], [0.15, 0.085], [0.1, 0.05], [0.03, 0.03], [-0.05, 0.035]], 0.022, 0.006), { set: X.steel, col: [0.55, 0.55, 0.6], metal: 0.8, rough: 0.4, k: 4 }, 2);
    this.edge = new Props(S, cut('edge', [[0.135, -0.078], [0.152, -0.088], [0.168, 0], [0.152, 0.088], [0.135, 0.078], [0.148, 0]], 0.026, 0.003), { col: [0.8, 0.8, 0.82], metal: 1, rough: 0.2, wear: 0 }, 2);
    this.haft = new Props(S, lathe('haft', [[0, -0.5], [0.024, -0.5], [0.026, -0.48], [0.017, -0.42], [0.016, -0.1], [0.019, 0.3], [0.02, 0.5], [0, 0.5]], 12), { set: X.grain, col: [0.95, 0.75, 0.55], rough: 0.45, k: 0.3 }, 2);
    this.rail = new Props(S, 'box', { set: X.timber, col: [0.9, 0.85, 0.8], rough: 0.9, k: 1.5, bevel: 0.008 }, 20);
    this.lit = new Props(S, 'box', { col: [1, 1, 1], rough: 0.4, wear: 0 }, 60);
    this.halves = []; this.chips = []; this.hitT = 9; this.litter = clutter(90, 3, -2.2, 2.2, -1.6, 1.6, 0.015, 0.045);
    this.M = new THREE.Matrix4(); this.M2 = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler();
    this.focus = V3(0, 0.5, 0); this.focusR = 3.5; this.dof = 0; this.fx.air = true; this.fx.smoke.mat.uniforms.uAmb.value.setRGB(0.2, 0.18, 0.15);
  }
  // One piece of wood: bark, both ends and, for a wedge, the split faces.
  piece(kind, x, y, z, r, h, yaw = 0, pitch = 0, roll = 0, order = 'YXZ') {
    const M = this.M.compose(V3(x, y, z), this.Q.setFromEuler(this.E.set(pitch, yaw, roll, order)), V3(r, h, r));
    const [B, E] = kind === 'wedge' ? [this.wedge, this.wedgeEnd] : kind === 'stump' ? [this.stump, this.stumpEnd] : [this.round, this.roundEnd];
    B.raw(M); E.raw(this.M2.makeTranslation(0, 0.5, 0).premultiply(M));
    if (kind !== 'stump') E.raw(this.M2.makeTranslation(0, -0.5, 0).premultiply(M));
    if (kind === 'wedge') this.wedgeFace.raw(M);
  }
  drawChop(dt) {
    const m = this.m, fx = this.fx, t = this.t; this.hitT += dt;
    for (const c of this.litter) { const d = Math.hypot(c.x, c.z); if (d > 0.4 && d < 1 + c.k * 1.6) this.chip.put(c.x, 0.012, c.z, c.s, c.s, c.s, c.a, -Math.PI / 2 + (c.k - 0.5) * 0.4, 0); }
    this.piece('stump', 0, 0.25, 0, 0.36, 0.5, 0.4);
    // unsplit rounds on the left
    const left = m.def.n - m.n;
    for (let i = 0; i < Math.min(left, 12); i++) { const row = i < 5 ? 0 : i < 9 ? 1 : i < 12 ? 2 : 3, j = i - [0, 5, 9, 12][row], x = -2.05 + j * 0.29 + row * 0.145, y = 0.14 + row * 0.25; this.piece('round', x, y, -0.7 + (i % 3) * 0.03, 0.14, 0.46, 0.25, Math.PI / 2, i * 1.7); }
    // a rack filling with split wood on the right
    const rx = 1.55, rz = -0.8;
    for (const s of [-1, 1]) for (const o of [-0.18, 0.18]) this.rail.put(rx + s * 0.72, 0.55, rz + o, 0.07, 1.1, 0.07);
    this.rail.put(rx, 0.04, rz, 1.5, 0.06, 0.44); this.rail.put(rx, 0.9, rz - 0.22, 1.5, 0.08, 0.04);
    for (let i = 0; i < m.n * 2; i++) { const row = Math.floor(i / 6), j = i % 6, up = (i + row) % 2; this.piece('wedge', rx - 0.55 + j * 0.22, 0.08 + row * 0.12 + (up ? 0 : 0.11), rz + ((i * 7) % 3) * 0.02, 0.11, 0.44, up ? Math.PI / 2 : -Math.PI / 2, Math.PI / 2, 0, 'XYZ'); }
    // the round on the block
    if (left > 0) { const k = this.missed ? 1 : smooth((this.hitT - 0.2) / 0.25), y = 0.73 + (1 - k) * 0.5; if (k > 0) this.piece('round', 0, y, 0, 0.16, 0.46, m.n * 1.3); }
    for (const h of this.halves) {
      h.t += dt; const u = Math.min(1, h.t / 0.7), fall = u * u;
      for (const s of [-1, 1]) this.piece('wedge', s * (0.02 + u * 0.62), 0.73 + Math.sin(u * 3.14) * 0.12 - fall * 0.58, 0.1 * u + h.a * 0.2, 0.16, 0.46, s > 0 ? 0 : Math.PI, 0, -u * 1.5);
    }
    this.halves = this.halves.filter(h => h.t < 1.1);
    for (const c of this.chips) { c.t += dt; c.vy -= 9.8 * dt; c.x += c.vx * dt; c.y = Math.max(0.01, c.y + c.vy * dt); c.z += c.vz * dt; this.chip.put(c.x, c.y, c.z, c.s, c.s, c.s, c.t * 9, c.t * 7); }
    this.chips = this.chips.filter(c => c.t < 1);
    // the axe swings about a grip to the right of the block
    const sw = this.hitT < 0.07 ? this.hitT / 0.07 : this.hitT < 0.3 ? 1 : Math.max(0, 1 - (this.hitT - 0.3) / 0.35), e = sw * sw * (3 - 2 * sw);
    const a = lerp(1.0, 0.1, e) + (sw === 0 ? Math.sin(t * 2) * 0.03 : 0), L = 0.8, gx = lerp(0.95, 0.8, e), gy = lerp(1.0, 1.02, e), gz = 0.02;
    const dx = -Math.cos(a), dy = Math.sin(a), hx = gx + dx * L, hy = gy + dy * L;
    this.haft.span(gx, gy, gz, hx + dx * 0.05, hy + dy * 0.05, gz, 1);
    // blade points along the direction of the swing
    const bx = -Math.sin(a), by = -Math.cos(a), roll = Math.atan2(by, bx);
    this.head.put(hx, hy, gz, 1.15, 1.15, 1.15, 0, 0, roll); this.edge.put(hx, hy, gz, 1.15, 1.15, 1.15, 0, 0, roll);
    // timing bar
    const W = 1.5, y = 2.1, w = Math.min(W / 2, 0.16 * m.assist / (m.period / 2) * (Math.PI / 2) * W);
    this.lit.put(0, y, 0, W + 0.08, 0.05, 0.02, 0, 0, 0, [0.03, 0.03, 0.035], 0.1);
    this.lit.put(0, y, 0.01, w * 2, 0.06, 0.02, 0, 0, 0, [0.8, 0.4, 0.05], 0.8);
    this.lit.put(0, y, 0.02, w * 0.75, 0.08, 0.02, 0, 0, 0, [0.15, 0.8, 0.25], 1.0);
    const mx = (m.pos - 0.5) * W, inside = Math.abs(mx) < w; this.lit.put(mx, y, 0.04, 0.07, 0.07, 0.03, 0, 0, Math.PI / 4, [1, 1, 1], 3); fx.sprite(mx, y, 0.08, inside ? 0.3 : 0.18, inside ? 0.6 : 1, inside ? 1.4 : 0.9, 0.7, 0.7);
  }
}
