// Operations over real relief and over a chart of the world, and the buying of maple land.
import { Scene, V3, THREE } from '../view.js';
import { Ground, Forest, foliage, leaves, canopy, SEASONS, relief, reliefFn, pbrSets, roads, chart, Props, merge, COLD, RED } from '../gfx/kit.js';
import { rng, damp, hashStr, fbm } from '../util.js';

const UP = { x: 0, y: 1, z: 0 }, GOLD = [3, 2, 0.6], GREEN = [0.5, 2.5, 1];

// Frames a w by d map, turning it a quarter on tall screens.
function frame(sc, cx, cz, w, d, pitch = 1.0) {
  if (sc.tall) return sc.table(cx, cz, d, w, pitch, 40, Math.PI / 2);
  return sc.table(cx, cz, w, d, pitch, 40, 0);
}
// A house: walls under a pitched roof.
function house(B, R, x, y, z, s, a, wall, roof) { B.put(x, y + s * 0.35, z, s, s * 0.7, s * 1.3, a, 0, 0, wall); R.put(x, y + s * 0.85, z, s * 0.95, s * 0.6, s * 1.4, a, 0, 0, roof); }
function roof() { const g = merge([new THREE.CylinderGeometry(0.75, 0.75, 1, 3).rotateX(-Math.PI / 2).toNonIndexed()]); g.computeVertexNormals(); return g; }

export class OpsScene extends Scene {
  async load() {
    const S = this.S, m = this.m, set = m.def.set; this.dof = 0.12; this.world = set === 'globe'; this.night = set === 'nightmap'; this.snow = set === 'snowmap';
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const n of m.nodes) { x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); z0 = Math.min(z0, n.z); z1 = Math.max(z1, n.z); }
    this.box = [(x0 + x1) / 2, (z0 + z1) / 2, x1 - x0 + 140, z1 - z0 + 130];
    const r = rng(hashStr(m.id));
    if (this.world) {
      await Promise.all([S.setLook('holo', { sun: [-0.4, 0.8, 0.4], sunCol: [3.2, 3.1, 3], sky: 0.6 }), S.need(['tug', 'horvath', 'myrmidon'])]);
      this.chart = await chart(S, false); this.chart.material.uniforms.uNight.value = m.mode === 'relief' ? 0.35 : 0.8;
      this.h = () => 0; this.dof = 0;
      this.col = new Props(S, 'cyl', { col: [1, 1, 1], rough: 0.3, metal: 0.3, wear: 0 }, 40);
      return;
    }
    const look = this.night ? 'night' : this.snow ? 'winter' : 'day';
    const over = this.night ? { sunCol: [1.1, 1.4, 2.2], key: [0.1, 0.13, 0.2, 0.6], fog: [0.03, 0.05, 0.1, 0.0003], vol: [0, 3000, 0, 0.006] } : { fog: this.snow ? [0.62, 0.64, 0.72, 0.00006] : [0.55, 0.65, 0.8, 0.00006], sun: [-0.7, 0.5, -0.2], vol: [0.00005, 2500, 0.04, 0.002], grade: { flare: 0, rays: 0, exp: this.snow ? 0.75 : 1, con: 1.12, sat: 1.1 } };
    const [, R, X] = await Promise.all([S.setLook(look, over), relief('hills'), pbrSets(this.snow ? 'snow' : 'aerial', 'crag', 'bark', 'wood'), S.need(['truck', 'atv', 'horvath', 'freighter'])]);
    const size = 2600, ox = r.range(-400, 400), oz = r.range(-400, 400), f = reliefFn(R, size, 150, ox, oz), base = f(0, 0);
    this.h = (x, z) => f(x, z) - base;
    const season = this.snow ? { ...SEASONS.snow, open: [0.62, 0.65, 0.72], c1: [0.06, 0.1, 0.09], c2: [0.2, 0.17, 0.16], c3: [0.28, 0.26, 0.27] } : m.id === 'harvest' ? { open: [0.22, 0.2, 0.12], c1: [0.05, 0.09, 0.05], c2: [0.2, 0.14, 0.1], c3: [0.16, 0.18, 0.08] } : SEASONS.autumn;
    this.ground = new Ground(S, { fn: this.h, w: 2000, d: 1700, n: S.R.q.lod > 1 ? 200 : 120, look: season, tex: [this.snow ? X.snow : X.aerial, X.crag], map: R.m, mx: ox, mz: oz, ms: size, detail: 60, canopy: await canopy(), crowns: 380, cover: this.snow ? 0.85 : 1, contour: 25, line: this.night ? [0.3, 0.5, 1] : [0.5, 0.5, 0.5] });
    const paths = []; for (const n of m.nodes) for (const l of n.links) if (l.i > n.i) { const o = m.nodes[l.i]; paths.push([n.x, n.z, o.x, o.z, l.main ? 1.8 : 1]); }
    roads(S, paths, 6, this.h, this.night ? [0.2, 0.25, 0.4] : this.snow ? [0.16, 0.14, 0.12] : [0.3, 0.25, 0.18], this.night ? 0.3 : 0);
    const clear = (x, z) => { for (const [ax, az, bx, bz] of paths) { const dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); if (Math.hypot(x - ax - dx * u, z - az - dz * u) < 16) return false; } return !m.nodes.some(n => Math.hypot(n.x - x, n.z - z) < 40); };
    const N = [150, 250, 400, 600, 800][S.R.q.lod]; const F = await foliage(); this.forest = new Forest(S, N, this.snow ? 1 : 0, X.bark, F, true);
    for (let i = 0; i < N * 20 && this.forest.list.length < N; i++) { const x = r.range(-600, 600), z = r.range(-420, 420); if (fbm(x / 120, z / 120, 4, 2) > 0.6 && clear(x, z)) this.forest.add(x, this.h(x, z) - 1, z, r.range(11, 18)); }
    this.forest.fir.mat.uniforms.uCol.value.setRGB(0.08, 0.13, 0.09);
    this.walls = new Props(S, 'box', { set: X.wood, col: [1, 1, 1], rough: 0.8, texK: 0.5 }, 120);
    this.roofs = new Props(S, roof(), { col: [1, 1, 1], rough: 0.6, wear: 0.4 }, 120);
    this.props = new Props(S, 'cyl', { col: [0.7, 0.7, 0.72], metal: 0.8, rough: 0.4 }, 80);
    this.towns = [];
    for (const n of m.nodes) { const k = n.kind === 'depot' || n.kind === 'start' ? 3 : n.kind === 'way' && r() < 0.5 ? 2 : n.kind === 'exit' || n.kind === 'later' ? 1 : 0; for (let i = 0; i < k; i++) { const a = r() * 6.28, x = n.x + Math.cos(a) * 24, z = n.z + Math.sin(a) * 24; this.towns.push({ x, z, y: this.h(x, z) - 1, s: r.range(9, 14), a: r() * 3, wall: r.pick([[0.9, 0.85, 0.8], [0.7, 0.2, 0.15], [0.6, 0.55, 0.45]]), roof: this.snow ? [0.8, 0.82, 0.9] : r.pick([[0.15, 0.15, 0.17], [0.3, 0.12, 0.1]]) }); } }
    this.stands = m.nodes.filter(n => n.kind === 'site').map(n => ({ n, t: Array.from({ length: 7 }, (_, i) => { const a = i * 0.9 + r(), d = r.range(14, 34); return [n.x + Math.cos(a) * d, n.z + Math.sin(a) * d, r.range(16, 24)]; }) }));
    this.grove = leaves(S, 'crown', F, { snow: this.snow ? 0.5 : 0, col: [0.4, 0.18, 0.05], sss: [1, 0.6, 0.3], sssK: 0.6, far: true }, 80);
    this.fx.air = true; this.fx.smoke.mat.uniforms.uAmb.value.setRGB(0.15, 0.15, 0.18);
    this.focus = V3(); this.focusR = 600; this.scars = [];
  }
  place(k) { return { x: k.x, y: this.h(k.x, k.z) + k.y + (this.world ? 10 : 12), z: k.z }; }
  update() { frame(this, ...this.box, this.world ? 1.15 : 1.0); }
  handle(e) {
    const m = this.m, fx = this.fx, n = m.nodes[e.i], y = n ? this.h(n.x, n.z) + 6 : 0;
    switch (e.type) {
      case 'order': fx.ring(n.x, y, n.z, 30, 10, 0.4, 0.6, 1.4, 3, UP); break;
      case 'arrive': fx.ring(n.x, y, n.z, 10, 90, 0.9, 0.6, 2.5, 1.2, UP); fx.sparks(n.x, y + 10, n.z, 20, 60, 3, 2.5, 1, 0, 30, 0, 0.8, 1.2); break;
      case 'work': fx.ring(n.x, y, n.z, 8, 40, 0.5, 3, 2, 0.6, UP); break;
      case 'decoy': fx.ring(n.x, y, n.z, 10, 200, 1.5, 3, 1.5, 0.4, UP); fx.flash(n.x, y + 20, n.z, 80, 4, 2, 0.5, 1, 6); this.lure = { n, t: 8 }; break;
      case 'drop': fx.ring(n.x, y, n.z, 10, 120, 1.2, 0.6, 2.5, 1.5, UP); fx.flash(n.x, 20, n.z, 80, 1, 3, 2, 0.8, 6); break;
      case 'strike': { const h = this.h(e.x, e.z); fx.explode(e.x, h + 10, e.z, 3.5, 0, 0, 0, { ring: true, n: UP, debris: 10 }); this.v.shake(0.5); this.v.flash(0.15); this.scars.push([e.x, e.z, this.t]); if (this.scars.length > 12) this.scars.shift(); break; }
      case 'hurt': this.v.hurt(0.6); break;
    }
  }
  draw(dt) {
    const S = this.S, m = this.m, fx = this.fx, t = this.t, h = this.h;
    if (this.world) this.drawWorld(); else this.drawLand(dt);
    // planned routes
    for (const u of m.units) {
      if (u.out || u.to === null) continue;
      const pts = [[u.x, u.z], ...[u.to, ...u.path].map(i => [m.nodes[i].x, m.nodes[i].z])], c = u.i === m.sel ? COLD : [0.5, 0.9, 1.6];
      for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az), N = Math.ceil(L / 14); for (let k = 0; k < N; k++) { const q = ((k + (t * 2) % 1) / N), x = ax + (bx - ax) * q, z = az + (bz - az) * q; fx.sprite(x, h(x, z) + 8, z, 6, c[0] * 0.6, c[1] * 0.6, c[2] * 0.6); } }
    }
    for (const u of m.units) if (!u.out) {
      const y = h(u.x, u.z) + 5, c = u.exposed ? RED : u.hide ? [0.6, 0.7, 0.8] : COLD;
      fx.flat(u.x, y, u.z, u.i === m.sel ? 26 : 18, c[0] * 0.6, c[1] * 0.6, c[2] * 0.6, 1, 10, 0.06);
      if (u.work > 0) fx.flat(u.x, y, u.z, 20 + ((t * 30) % 20), 2, 1.5, 0.5, 1 - ((t * 30) % 20) / 20, 10, 0.05);
    }
    for (const p of this.v.peers) { const c = p.rgb || [0.4, 0.8, 1]; fx.flat(p.x, h(p.x, p.z) + 6, p.z, 20, c[0] * 2, c[1] * 2, c[2] * 2, 0.8, 10, 0.08); }
  }
  drawWorld() {
    const S = this.S, m = this.m, fx = this.fx, t = this.t, relief_ = m.mode === 'relief';
    for (const n of m.nodes) {
      for (const l of n.links) if (l.i > n.i && l.d < 260) { const o = m.nodes[l.i]; fx.beam(n.x, 2, n.z, o.x, 2, o.z, 1.2, COLD, 0.08); }
      if (n.kind === 'depot') {
        fx.flat(n.x, 3, n.z, 30, 0.5, 1.2, 2.5, 1, 11); this.col.put(n.x, 4, n.z, 14, 8, 14, 0, 0, 0, relief_ ? [0.6, 0.8, 1] : [0.8, 0.2, 0.2], 0.3);
        if (!relief_) { S.ship('horvath', n.x, 110 + Math.sin(t) * 5, n.z, 45, t * 0.2, 0, 0, { thrust: 0.4 }); fx.beam(n.x, 100, n.z, n.x, 5, n.z, 5, RED, 0.5); }
      } else if (n.v > 0) {
        if (relief_) { const H = 10 + n.sev * 70, c = [1, 0.8 - n.sev * 0.7, 0.15]; this.col.put(n.x, H / 2, n.z, 7, H, 7, 0, 0, 0, c, 0.8); fx.flat(n.x, 3, n.z, 20 + n.sev * 50, c[0] * 1.5, c[1] * 1.5, c[2] * 1.5, 0.8, 11); }
        else { const H = 8 + n.v * 10; this.col.put(n.x, H / 2, n.z, 7, H, 7, 0, 0, 0, [1, 0.75, 0.3], 0.5); fx.sprite(n.x, H + 4, n.z, 16, 1.5, 1, 0.3); }
      } else fx.flat(n.x, 3, n.z, 14, 0.4, 1.8, 0.8, 0.7, 10, 0.08);
    }
    for (const u of m.units) if (!u.out) {
      const y = u.to !== null ? 30 : 16; S.ship(relief_ ? 'myrmidon' : 'tug', u.x, y, u.z, 18, u.hd || 0, 0, 0, { thrust: u.to !== null ? 1 : 0.3, livery: relief_ ? 'glatun' : undefined });
      if (u.load) fx.sprite(u.x, y + 12, u.z, 12, 3, 2, 0.5);
      if (u.work > 0) fx.beam(u.x, y, u.z, u.x, 0, u.z, 4, relief_ ? GREEN : GOLD, 0.8);
    }
  }
  drawLand(dt) {
    const S = this.S, m = this.m, fx = this.fx, t = this.t, h = this.h, U = this.ground.u.uMarks.value;
    this.forest.draw();
    for (const b of this.towns) { house(this.walls, this.roofs, b.x, b.y, b.z, b.s, b.a, b.wall, b.roof); if (this.night) fx.sprite(b.x, b.y + 5, b.z + 8, 10, 2, 1.3, 0.5); }
    for (const { n, t: T } of this.stands) for (const [x, z, s] of T) { const y = h(x, z); this.props.put(x, y + s * 0.3, z, 1.2, s * 0.6, 1.2, 0, 0, 0, [0.3, 0.25, 0.2]); this.grove.put(x, y + s * 0.8, z, s * 0.42, s * 0.45, s * 0.42, x, 0, 0, n.v > 0 ? (this.snow ? [0.6, 0.9, 1.6] : [1.3, 1, 0.8]) : [0.4, 0.5, 0.6], n.v > 0 ? 0.15 : 0); if (n.v > 0) this.props.put(x + 2.5, y + 5, z, 2, 4, 2); }
    for (const n of m.nodes) {
      const y = h(n.x, n.z) + 5;
      if (n.kind === 'exit') { fx.flat(n.x, y, n.z, 40, 2.5, 1.7, 0.5, 1, 11); fx.beam(n.x, y, n.z, n.x, y + 200, n.z, 6, GOLD, 0.5); if (this.night) { S.ship('freighter', n.x, y + 70 + Math.sin(t) * 4, n.z, 60, 0.8, 0, 0, { glow: 1.5 }); fx.addLight(n.x, y + 40, n.z, 3, 10, 9, 250); } }
      else if (n.kind === 'depot') { fx.flat(n.x, y, n.z, 36, 0.5, 1.2, 2.5, 0.8, 10, 0.04); if (Math.random() < 0.08) fx.puff(n.x + 15, y + 15, n.z, 6, 25, 4, 0.9, 0.4, 6, 14, 0); }
      else if (n.kind === 'site' && n.v > 0) fx.flat(n.x, y, n.z, 40, 2, 1.3, 0.4, 0.6, 10, 0.03);
      else if (n.kind === 'later') fx.flat(n.x, y, n.z, 25, 0.8, 0.8, 0.8, 0.6, 10, 0.05);
    }
    U.forEach(v => v.set(0, 0, 1, 0)); let k = 0;
    for (const e of m.eyes) {
      const y = h(e.x, e.z); if (k < 8) U[k++].set(e.x, e.z, e.r, this.night ? 0.4 : 0.7);
      fx.flat(e.x, y + 12, e.z, e.r, 2, 0.4, 0.2, 0.5, 10, 0.02);
      if (this.night) { // a searchlight from above
        const a = t * 0.5 + e.i; S.ship('horvath', e.x + Math.cos(a) * 10, y + 220, e.z, 30, -a, 0, 0, { thrust: 0.5 });
        fx.plume(e.x, y + 210, e.z, 0, -1, 0, 220, 30, 0.5, 0.2, 0.12, e.i); fx.addLight(e.x, y + 60, e.z, 5, 2, 1.2, e.r * 2);
      } else { S.ship('truck', e.x, y, e.z, 20, e.hd || 0, 0, 0, { tint: [0.6, 0.7, 0.5] }); fx.sprite(e.x, y + 24, e.z, 14, 3, 0.3, 0.2, 0.5 + 0.5 * Math.sin(t * 8)); }
    }
    for (const s of m.strikes) {
      const y = h(s.x, s.z), u = 1 - s.t / 4; if (k < 8) U[k++].set(s.x, s.z, s.r, 1 + u);
      fx.flat(s.x, y + 15, s.z, s.r * Math.max(0.1, 1 - u), 3, 0.5, 0.2, 1, 10, 0.04);
      if (s.t < 0.8) { const H = s.t * 900; fx.bolt(s.x + H * 0.3, y + H, s.z, -0.29, -0.96, 0, 200, 12, RED, 1.5); }
    }
    for (const [x, z, t0] of this.scars) { const a = Math.max(0, 1 - (t - t0) / 30); if (a > 0) { const y = h(x, z); fx.sprite(x, y + 8, z, 40, 2 * a, 0.6 * a, 0.1 * a); if (Math.random() < 0.06) fx.puff(x, y + 10, z, 15, 50, 5, 0.08, 0.5 * a, 10, 25, 0, 0.6); } }
    if (m.def.strikes) S.ship('horvath', Math.sin(t * 0.05) * 300, 450, -650, 160, -1.57, 0, 0, { thrust: 0.5 });
    if (this.lure && (this.lure.t -= dt) > 0) { const n = this.lure.n, y = h(n.x, n.z); fx.sprite(n.x, y + 20, n.z, 40, 3, 1.5, 0.4, 0.5 + 0.5 * Math.sin(t * 10), 6); }
    const model = m.def.unit === 'Truck' || m.id === 'harvest' ? 'truck' : 'atv';
    for (const u of m.units) if (!u.out) {
      const y = h(u.x, u.z), hd = u.hd || 0, s = model === 'truck' ? 20 : 14;
      S.ship(model, u.x, y + 1, u.z, s, hd, 0, 0, { tint: u.hide ? [0.4, 0.45, 0.4] : [1.2, 1.2, 1.4], flash: u.exposed ? 0.4 : 0 });
      if (this.night && !u.hide) { const fx_ = -Math.sin(hd), fz = -Math.cos(hd); fx.plume(u.x + fx_ * 15, y + 6, u.z + fz * 15, fx_, -0.1, fz, 60, 14, 1.2, 1.1, 0.8, u.i); fx.addLight(u.x + fx_ * 30, y + 15, u.z + fz * 30, 6, 5.5, 4, 120); }
      for (let i = 0; i < u.load; i++) fx.sprite(u.x + (i - 1) * 8, y + 28, u.z, 6, 3, 1.8, 0.4);
    }
  }
}

const KIND = { listed: [0.5, 0.6, 0.7], corp: [0.9, 0.5, 0.2], family: [0.7, 0.3, 0.3], cranshaw: [1, 0.8, 0.2] };
export class LandScene extends Scene {
  async load() {
    const S = this.S, m = this.m; this.dof = 0.15;
    const [, R, X] = await Promise.all([S.setLook('day', { fog: [0.55, 0.65, 0.8, 0.0008], fogSun: [0.3, 0.25, 0.2, 0.01], sun: [-0.7, 0.5, -0.3], vol: [0.001, 200, 0.04, 0.002], grade: { flare: 0, rays: 0 } }), relief('region'), pbrSets('aerial', 'crag', 'wood', 'bark', 'grass', 'mud')]);
    const f = reliefFn(R, 300, 22, 30, 20), base = f(0, 0); this.h = (x, z) => f(x, z) - base;
    new Ground(S, { fn: this.h, w: 220, n: S.R.q.lod > 1 ? 160 : 100, look: SEASONS.autumn, tex: [X.aerial, X.crag], map: R.m, mx: 30, mz: 20, ms: 300, detail: 8, canopy: await canopy(), crowns: 40 });
    S.cam.near = 1; S.cam.far = 3000;
    this.hex = new Props(S, 'hex', { set: X.mud, col: [0.9, 0.8, 0.7], rough: 0.9, k: 0.8 }, 40);
    this.turf = new Props(S, 'hex', { set: X.grass, col: [1.1, 1.1, 0.9], rough: 0.9, k: 0.7 }, 40);
    this.rim = new Props(S, 'hex', { col: [1, 1, 1], rough: 0.4, metal: 0.3, wear: 0 }, 40);
    this.walls = new Props(S, 'box', { set: X.wood, rough: 0.8, texK: 0.5 }, 80); this.roofs = new Props(S, roof(), { col: [1, 1, 1], rough: 0.6 }, 80);
    this.post = new Props(S, 'cyl', { col: [0.8, 0.8, 0.8], metal: 0.7, rough: 0.4 }, 80);
    this.tree = leaves(S, 'crown', await foliage(), { col: [1, 1, 1], sss: [1, 0.6, 0.3], sssK: 0.6, far: true }, 900);
    const r = rng(11); this.cells = m.p.map(p => { let y = -1e9; for (let i = 0; i < 7; i++) y = Math.max(y, this.h(p.x + Math.cos(i) * 4, p.z + Math.sin(i) * 4)); return { y: y + 0.3, lift: 0, trees: Array.from({ length: Math.round(p.acres / 2.5) }, () => { const a = r() * 6.28, d = r.range(1.8, 4.3); return [Math.cos(a) * d, Math.sin(a) * d, r.range(0.7, 1.2), r.pick([[0.5, 0.1, 0.03], [0.6, 0.26, 0.03], [0.55, 0.4, 0.05], [0.07, 0.14, 0.06]])]; }) }; });
    this.focus = V3(); this.focusR = 50; this.fx.air = true;
  }
  place(k) { const c = this.cells[k.id]; return { x: k.x, y: c.y + c.lift + 3, z: k.z }; }
  update(dt) { frame(this, 0, 1, 80, 52, 1.0); this.m.p.forEach((p, i) => { const c = this.cells[i]; c.lift = damp(c.lift, (p.own ? 0.8 : 0) + (i === this.m.sel ? 1.2 : 0), 10, dt); }); }
  handle(e) { if (e.type === 'bought') { const p = this.m.p[e.i], y = this.cells[e.i].y + 1; this.fx.ring(p.x, y, p.z, 3, 10, 0.6, 0.6, 2.5, 1, UP); this.fx.sparks(p.x, y + 2, p.z, 16, 8, 4, 3, 1, 0, 4, 0, 0.6, 0.12); this.cells[e.i].lift = 3; } }
  draw() {
    const m = this.m, fx = this.fx;
    m.p.forEach((p, i) => {
      const c = this.cells[i], y = c.y + c.lift, k = p.own ? [0.2, 0.75, 0.35] : KIND[p.kind], sel = i === m.sel;
      this.hex.put(p.x, y - 6.3, p.z, 5.4, 12, 5.4);
      const tr = p.own || sel ? 5.0 : 5.25; this.rim.put(p.x, y - 0.25, p.z, 5.55, 0.5, 5.55, 0, 0, 0, [k[0] * 0.6, k[1] * 0.6, k[2] * 0.6], sel ? 1.2 : p.own ? 0.6 : 0.1);
      this.turf.put(p.x, y - 0.1, p.z, tr, 0.5, tr, 0, 0, 0, p.own ? [0.75, 1.15, 0.75] : [0.9, 0.9, 0.85]);
      for (const [x, z, s, col] of c.trees) this.tree.put(p.x + x, y + s * 1.0, p.z + z, s, s * 1.15, s, x, 0, 0, col);
      if (p.kind === 'family') house(this.walls, this.roofs, p.x, y, p.z, 1.6, 0.5, [0.7, 0.15, 0.1], [0.2, 0.2, 0.22]);
      if (p.kind === 'cranshaw') { house(this.walls, this.roofs, p.x, y, p.z, 2.6, 0.3, [0.95, 0.92, 0.85], [0.15, 0.2, 0.3]); house(this.walls, this.roofs, p.x + 2.5, y, p.z + 1.5, 1.2, 1, [0.7, 0.15, 0.1], [0.2, 0.2, 0.2]); }
      if (p.kind === 'corp') { this.walls.put(p.x, y + 0.7, p.z, 3, 1.4, 1.8, 0.4, 0, 0, [0.6, 0.6, 0.6]); this.post.put(p.x + 1, y + 1.5, p.z - 0.5, 0.25, 3, 0.25); }
      if (p.own) { this.post.put(p.x - 1.5, y + 2, p.z + 1, 0.08, 4, 0.08); this.walls.put(p.x - 0.9, y + 3.6, p.z + 1, 1.2, 0.7, 0.08, Math.sin(this.t * 3 + i) * 0.3, 0, 0, [0.2, 1, 0.4], 0.6); }
      if (sel) fx.flat(p.x, y + 0.3, p.z, 6.3, 2.5, 2, 0.8, 1, 10, 0.04);
    });
  }
}
