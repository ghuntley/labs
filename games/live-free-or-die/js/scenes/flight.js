// Chase camera behind whatever the player is flying, or driving.
import { Scene, V3 } from '../view.js';
import { T } from '../tuning.js';
import { globe, shield, Troy, Ground, Forest, foliage, leaves, SEASONS, pbrSets, Props, COLD, RED, VIOLET, TEAL } from '../gfx/kit.js';
import { field, drawField, yawTo, gate, swarm, traffic, drawTraffic, sunbeam } from './common.js';
import { clamp, damp, turn, fbm, ridge, rng, smooth } from '../util.js';

const LOOK = { ascent: 'earth', earth: 'earth', moonrun: 'moon', moon: 'moon', wolf: 'wolf', gaprun: 'troy', wreck: 'troy', slope: 'winter', range: 'desert' };
const WORLDS = [['giant', [1.2, 0.7, 0.5]], ['giant', [0.8, 0.9, 1.2]], ['earth', [1, 1, 1]], ['earth', [0.9, 1.1, 0.9]], ['earth', [1.1, 0.95, 0.9]], ['giant', [1.1, 1, 0.8]], ['giant', [0.7, 1.1, 1.1]]];

export class FlightScene extends Scene {
  async load() {
    const S = this.S, m = this.m, d = m.def, set = d.set; this.set = set; this.dof = 0.15;
    const need = [d.ship, 'lifepod', 'crate', 'missile'];
    if (d.hazard === 'sat') need.push('sat'); if (d.item === 'mirror') need.push('mirror');
    need.push(...({ ascent: ['monkey', 'mirror', 'collector'], earth: ['monkey', 'collector', 'mirror'], moon: ['horvath', 'raider'], moonrun: ['horvath', 'tub'], gaprun: ['troyfit', 'door', 'devastator', 'gate', 'vda', 'constitution', 'myrmidon'], wreck: ['troyfit', 'door', 'devastator', 'gate', 'tug', 'constitution', 'myrmidon'], wolf: [] }[set] || []));
    const last = m.gates[m.gates.length - 1]; this.last = last;
    const over = {};
    const ahead = last ? V3(last.x, 0, last.z).normalize() : V3(0, 0, -1), side = V3(-ahead.z, 0, ahead.x), toward = (f, s, u) => [ahead.x * f + side.x * s, u, ahead.z * f + side.z * s];
    if (set === 'moonrun') Object.assign(over, { sun: toward(-0.2, -1, 0.3), planet: { dir: toward(1, 0.12, -0.12), dist: 7, face: [0, 0] }, sky: 1.5 });
    if (set === 'ascent') Object.assign(over, { sun: toward(0.3, -1, 0.5), planet: { dir: toward(0.75, 0.1, -1), dist: 1.25, face: [-72, 43] } });
    if (set === 'earth') Object.assign(over, { planet: { dir: [0.1, -1, -0.15], dist: 1.12, face: [-75, 38] } });
    if (set === 'moon') Object.assign(over, { sun: [0.8, 0.45, 0.4], planet: { dir: [0.05, -1, -0.2], dist: 1.14, face: [0, 10] }, key: [0.12, 0.12, 0.15, 1.4], sky: 1.5 });
    if (set === 'wolf') Object.assign(over, { planet: { dir: [0.5, -0.35, -1], dist: 2.6, face: [100, 15] }, sky: 2 });
    if (set === 'gaprun') Object.assign(over, { sun: toward(-0.5, -1, 0.6), planet: { dir: toward(1, 0.6, 0.25), dist: 12, face: [-70, 20] }, key: [0.1, 0.11, 0.15, 1.4], vol: [0, 20000, 0, 0.004] });
    if (set === 'wreck') Object.assign(over, { sun: [-0.6, 0.5, 0.6], planet: { dir: [0.6, -0.1, 1], dist: 8, face: [-70, 20] }, key: [0.12, 0.13, 0.17, 1.4] });
    if (set === 'slope') Object.assign(over, { sun: [-0.8, 0.3, -0.3], sunCol: [4.4, 3.5, 2.8], zenith: [0.08, 0.16, 0.42], horizon: [0.8, 0.7, 0.68], fog: [0.6, 0.62, 0.72, 0.0009], fogSun: [0.5, 0.32, 0.2, 0.001], vol: [0.0008, 200, 0.05, 0.002], grade: { exp: 0.8, con: 1.12, flare: 0.3, rays: 0.3 } });
    if (set === 'range') Object.assign(over, { sun: [0.7, 0.35, 0.5], sunCol: [4.6, 3.8, 3.0], zenith: [0.07, 0.17, 0.5], horizon: [0.7, 0.62, 0.55], fog: [0.66, 0.56, 0.48, 0.00012], grade: { exp: 0.85, con: 1.1, sat: 1.1, flare: 0.3, rays: 0.2 } });
    await Promise.all([S.setLook(LOOK[set] || 'deep', over), S.need(need)]);
    this.R = m.ground ? 1.6 : 11; this.cy = m.p.yaw; this.cp = 0; this.fov = T.flyFovDeg; this.roll = 0; this.focus = V3(); this.focusR = this.R * (m.ground ? 30 : 4);
    this.kick = 0; this.spin = 0;
    const r = rng(17); this.motes = Array.from({ length: 90 }, () => [r() * 600, r() * 600, r() * 600]);
    if (m.ground || set === 'range') await this.land();
    else {
      const c = last ? V3(last.x / 2, last.y / 2, last.z / 2) : V3(0, 0, m.boss ? -1400 : -500);
      const many = S.R.q.lod > 1 ? 1 : 0.5;
      // scenery strung along a course, clear of the flight path
      const along = (n, r0, r1, s0, s1) => Array.from({ length: Math.round(n * many) }, (_, i) => { const G = m.gates[i % m.gates.length], a = r() * 6.283, d = r.range(r0, r1), u = r.range(-0.5, 0.5) * (m.def.gap || 400); return { v: i, x: G.x + G.dx * u + Math.cos(a) * d, y: G.y + G.dy * u + Math.sin(a) * d * 0.6, z: G.z + G.dz * u + Math.sin(a * 3) * d * 0.5, r: s0 + (s1 - s0) * r() ** 3, a: r() * 6, s: (r() - 0.5) * 0.6 }; });
      if (set === 'wolf') { this.far = field(Math.round(200 * many), 3, 2300, 6000, 0.08, 10, 110, c); }
      if (set === 'ascent') { this.junk = along(160, 220, 1400, 2, 14); this.sats = along(24, 350, 1200, 20, 50); this.mirrors = swarm(40, 3, V3(last.x + side.x * 1500, last.y + 500, last.z + side.z * 1500), 600, 45); }
      if (set === 'earth') { this.junk = field(Math.round(80 * many), 5, 300, 2500, 0.2, 2, 8, c); this.mirrors = swarm(50, 3, V3(-1800, 500, -2600), 700, 50); this.traffic = traffic(8, 2, ['tug'], 1900, c); }
      if (set === 'moonrun') { this.junk = along(120, 200, 1200, 2, 10); this.home = await globe(S, 'earth', { r: 1500 }); this.home.position.set(...toward(-20000, 6000, 2000)); }
      if (set === 'moon') { this.junk = field(Math.round(90 * many), 6, 400, 2600, 0.25, 2, 12, c); this.home = await globe(S, 'earth', { r: 1800 }); this.home.position.set(-9000, 5000, -22000); }
      if (set === 'gaprun') { this.junk = along(160, 200, 1300, 3, 18); this.allies = along(10, 500, 1100, 30, 50); }
      if (set === 'wreck') this.traffic = traffic(8, 2, ['tug', 'myrmidon'], 2000, c);
      if (set === 'wreck' || set === 'gaprun') {
        this.bits = field(S.R.q.lod > 1 ? 110 : 50, 4, 200, 3500, 0.25, 3, 20, c);
        this.hulks = Array.from({ length: 7 }, (_, i) => { const a = i * 0.9 + 0.3, R = set === 'wreck' ? 2300 + (i % 3) * 500 : 1500 + (i % 3) * 600; return set === 'wreck' ? { x: Math.cos(a) * R, y: (i % 3 - 1) * 400, z: -500 + Math.sin(a) * R, a, s: 350 } : { x: last.x * (i / 7) + (i % 2 ? 1 : -1) * R, y: last.y * (i / 7) + (i % 3 - 1) * 300, z: last.z * (i / 7), a: Math.atan2(last.x, last.z) + 3.14, s: 400 }; });
        this.troy = new Troy(S);
      }
      if (set === 'wolf') this.globes = await Promise.all(m.items.map((it, i) => { const [k, tint] = WORLDS[i % WORLDS.length]; return globe(S, k, { r: k === 'giant' ? 150 : 100, tint, city: 0, lit: [-it.x - (it.z + 500) * 0.8, 500, -(it.z + 500) + it.x * 0.8] }); }));
      if (m.boss) { this.sh = shield(S, [1, 0.3, 0.3]); this.sh.scale.set(210, 130, 330); this.sh.position.set(m.boss.x, m.boss.y, m.boss.z); }
    }
  }
  async land() {
    const S = this.S, m = this.m, snow = m.ground, X = await pbrSets(snow ? 'snow' : 'mud', snow ? 'crag' : 'cliff', 'bark');
    const pts = [{ x: 0, y: 0, z: 0 }, ...m.gates]; let x0 = 0, x1 = 0, z0 = 0, z1 = 0, y0 = 0;
    for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); y0 = Math.min(y0, p.y); }
    const near = (x, z) => { let best = 1e9, along = 0, acc = 0; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), u = clamp(((x - a.x) * dx + (z - a.z) * dz) / (L * L), 0, 1), d = Math.hypot(x - a.x - dx * u, z - a.z - dz * u); if (d < best) { best = d; along = acc + u * L; } acc += L; } return [best, along]; };
    this.near = near;
    const fn = snow ? (x, z) => { const [d, s] = near(x, z), side = smooth((d - 25) / 220); return s * 0.16 + (fbm(x / 50, z / 50, 3, 3) - 0.5) * 5 + side * (30 + (fbm(x / 400, z / 400, 5, 4) - 0.5) * 300 + ridge(x / 500, z / 500, 2, 3) * 120); }
      : (x, z) => {
        const [d] = near(x, z), base = y0 - 90 + (fbm(x / 300, z / 300, 3, 3) - 0.5) * 30 + (fbm(x / 60, z / 60, 6, 2) - 0.5) * 6;
        // stepped mesas rising out of the basin
        const hgt = smooth((d - 350) / 1300) * (ridge(x / 1500, z / 1500, 4, 4) * 1000 + 120 * smooth((fbm(x / 500, z / 500, 11, 3) - 0.5) * 8)), st = hgt / 110, i = Math.floor(st), u = st - i;
        return base + (i + smooth((u - 0.45) / 0.5) * 0.6 + u * 0.4) * 110;
      };
    this.h = fn; const pad = snow ? 500 : 2500, w = Math.max(x1 - x0, z1 - z0) + pad * 2;
    this.ground = new Ground(S, { fn, w, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, n: S.R.q.lod > 1 ? 240 : 140, look: snow ? { ...SEASONS.snow, open: [0.7, 0.74, 0.82], c1: [0.6, 0.65, 0.75], c2: [0.66, 0.7, 0.8] } : { open: [0.46, 0.35, 0.25], c1: [0.36, 0.29, 0.2], c2: [0.44, 0.34, 0.25], c3: [0.32, 0.27, 0.2] }, tex: [snow ? X.snow : X.mud, snow ? X.crag : X.cliff], detail: snow ? 14 : 60, ms: w, strata: snow ? 0 : 1, drift: snow ? 0.8 : 0 });
    S.fx.air = true; S.fx.smoke.mat.uniforms.uAmb.value.setRGB(0.2, 0.2, 0.25);
    if (snow) {
      S.cam.near = 0.3; S.cam.far = 8000; const N = [500, 900, 1400, 2000, 2600][S.R.q.lod]; this.forest = new Forest(S, N, 1, X.bark, await foliage()); const r = rng(9);
      for (let i = 0; i < N * 3 && this.forest.list.length < N; i++) { const k = 1 + Math.floor(r() * (pts.length - 1)), a = pts[k - 1], b = pts[k], u = r(), off = (r() < 0.5 ? -1 : 1) * r.range(22, 200), dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz); const x = a.x + dx * u - dz / L * off, z = a.z + dz * u + dx / L * off; if (near(x, z)[0] > 21) this.forest.add(x, fn(x, z) - 0.5, z, r.range(10, 24)); }
      this.posts = new Props(S, 'cyl', { col: [0.9, 0.3, 0.05], rough: 0.5 }, 80);
    } else {
      S.cam.far = 20000; this.posts = new Props(S, 'cyl', { col: [0.7, 0.7, 0.72], rough: 0.4, metal: 0.7 }, 40);
      const r = rng(9), N = [200, 400, 700, 1000, 1400][S.R.q.lod]; this.scrub = leaves(S, 'crown', await foliage(), { col: [0.3, 0.3, 0.17], far: true, sssK: 0.6 }, N); this.bushes = []; this.stones = [];
      for (let i = 0; i < N + 160; i++) { const k = 1 + Math.floor(r() * (pts.length - 1)), a = pts[k - 1], b = pts[k], u = r(), off = r.range(-600, 600), dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), x = a.x + dx * u - dz / L * off, z = a.z + dz * u + dx / L * off;
        if (i < N) this.bushes.push([x, fn(x, z), z, r.range(2, 4.5), r.range(0.7, 1.3)]); else this.stones.push([x, fn(x, z), z, 2 + 14 * r() ** 3]); }
      this.pad = new Props(S, 'disc', { col: [0.3, 0.3, 0.3], rough: 0.8, seams: 4, wear: 0.6 }, 12);
    }
  }
  gy(x, y, z) { return this.m.ground ? this.h(x, z) : y; }
  place(k) { return this.m.ground ? { x: k.x, y: this.h(k.x, k.z) + 4, z: k.z } : k; }
  update(dt) {
    const m = this.m, p = m.p, g = m.ground;
    this.cy = turn(this.cy, p.yaw, T.flyCamLagPerS, dt); this.cp = damp(this.cp, p.pitch, T.flyCamLagPerS, dt);
    this.fov = damp(this.fov, T.flyFovDeg + (m.boosting ? T.flyFovBoostDeg * this.v.opts.motion : 0) + (this.tall ? 14 : 0), 4, dt);
    this.roll = damp(this.roll, p.bank * (g ? 0.05 : 0.25) * this.v.opts.motion, 4, dt);
    this.spin = m.dodge > 0 ? (1 - m.dodge / T.flyDodgeS) * Math.PI * 2 * (m.dside || 1) : 0;
    this.kick = damp(this.kick, 0, 10, dt);
    this.v.blur = damp(this.v.blur, m.boosting ? 0.05 : 0, 5, dt);
    const y = this.gy(p.x, p.y, p.z), back = (g ? 7.5 : 42) * (this.tall ? 1.35 : 1) + (m.boosting ? this.R * 0.5 : 0) + this.kick, up = g ? 3 : 11;
    const fx = -Math.sin(this.cy) * Math.cos(this.cp), fy = Math.sin(this.cp), fz = -Math.cos(this.cy) * Math.cos(this.cp);
    let cx = p.x - fx * back, cyy = y - fy * back + up, cz = p.z - fz * back;
    if (g) cyy = Math.max(cyy, this.h(cx, cz) + 1.5);
    this.cam(cx, cyy, cz, p.x + fx * back * 2, y + fy * back * 2 + up * 0.4, p.z + fz * back * 2, this.fov, this.roll);
    this.focus.set(p.x, y, p.z); this.py = y;
    if (this.set === 'moonrun') { const u = this.S.skyU.uPlanet.value, d = V3(u.x, u.y, u.z).normalize().multiplyScalar(u.w * (7 - 4.8 * m.progress)); u.set(d.x, d.y, d.z, u.w); }
    if (this.set === 'ascent') { const u = this.S.skyU.uPlanet.value, d = V3(u.x, u.y, u.z).normalize().multiplyScalar(u.w * (1.25 + 0.35 * m.progress)); u.set(d.x, d.y, d.z, u.w); }
  }
  handle(e) {
    const m = this.m, p = m.p, fx = this.fx, v = this.v, y = this.py ?? p.y;
    switch (e.type) {
      case 'hurt': v.shake(0.6); v.hurt(0.7); fx.sparks(p.x, y, p.z, 30, 60 * this.R / 8, 6, 3, 1, p.vx, p.vy, p.vz, 0.5, this.R * 0.03); break;
      case 'crash': fx.explode(p.x, y, p.z, this.R / 8, 0, 0, 0, m.ground ? { debris: 0 } : {}); v.shake(1); this.dead = !m.ground; break;
      case 'gate': { const g = m.gates[e.i]; fx.ring(g.x, this.gy(g.x, g.y, g.z) + (m.ground ? 5 : 0), g.z, g.r, g.r * 1.6, 0.35, 0.3, 0.8, 1.5, { x: g.dx, y: g.dy, z: g.dz }); break; }
      case 'fire': this.kick = 3; v.shake(0.15); { const f = m.fwd; fx.flash(p.x + f[0] * 14, p.y + f[1] * 14, p.z + f[2] * 14, 14, 3, 1.5, 6, 0.1, 6); } break;
      case 'spark': fx.hit(e.x, e.y, e.z, [0.7, 0.4, 1], 0, 0, 0, 4); break;
      case 'shield': fx.ring(e.x, e.y, e.z, 10, 80, 0.4, 2, 0.6, 0.6); break;
      case 'kill': fx.explode(e.x, e.y, e.z, e.big ? 4 : 2, 0, 0, 0, { ring: e.big }); v.shake(e.big ? 0.4 : 0.2); if (e.big) v.flash(0.2); break;
      case 'pickup': fx.ring(p.x, p.y, p.z, 10, 50, 0.4, 0.5, 1.5, 3); break;
      case 'drop': fx.ring(m.dock.x, m.dock.y, m.dock.z, 40, 200, 0.8, 0.6, 2.5, 1.2); break;
      case 'scanned': { const it = m.items[e.i]; fx.ring(it.x, it.y, it.z, 100, 400, 1, 0.5, 2, 3); break; }
    }
  }
  draw(dt) {
    const S = this.S, m = this.m, p = m.p, fx = this.fx, t = this.t, d = m.def, g = m.ground, y = this.py;
    // the player's craft
    if (!this.dead) {
      let pitch = p.pitch; if (g) { const f = m.fwd; pitch = Math.atan2(this.h(p.x + f[0] * 2, p.z + f[2] * 2) - y, 2); }
      const blink = m.mercy > 0 && Math.sin(t * 40) > 0 ? 0.5 : 0;
      S.ship(d.ship, p.x, y, p.z, this.R, p.yaw, pitch, g ? p.bank * 0.15 : p.bank - this.spin, { thrust: m.boosting ? 1.6 : 0.8, flash: blink, dmg: (1 - m.hp / 100) * 0.6 });
      if (g && Math.random() < 0.7) { const f = m.fwd; fx.puff(p.x - f[0] * 1.5, y + 0.3, p.z - f[2] * 1.5, 0.4, 2.2, 1.2, 0.9, 0.35, p.vx * 0.2, 1.5, p.vz * 0.2); }
      if (!g && m.hp < 50 && Math.random() < 0.3) fx.puff(p.x, p.y, p.z, 2, 8, 1, 0.1, 0.4, p.vx * 0.5, p.vy * 0.5, p.vz * 0.5, 0.5);
      for (let i = 0; i < m.carry; i++) { const f = m.fwd, s = (i % 2 ? 1 : -1) * (17 + (i >> 1) * 9), x = p.x - f[0] * 8 + Math.cos(p.yaw) * s, z = p.z - f[2] * 8 - Math.sin(p.yaw) * s, yy = p.y - f[1] * 8 - 5; S.ship(d.item === 'mirror' ? 'mirror' : 'crate', x, yy, z, 3.5, p.yaw, 0, t, { glow: 0.2 }); fx.beam(p.x, p.y, p.z, x, yy, z, 0.8, COLD, 0.3); }
    }
    for (const q of this.v.peers) { const c = q.rgb || [0.5, 0.8, 1], qy = this.gy(q.x, q.y, q.z); S.ship(d.ship, q.x, qy, q.z, this.R, q.yaw, 0, 0, { thrust: 0.8, tint: c }); fx.sprite(q.x, qy + this.R * 1.5, q.z, this.R * 0.8, c[0] * 2, c[1] * 2, c[2] * 2); }
    // speed motes
    if (!g) { const f = m.fwd, sp = p.speed, B = 600; for (const o of this.motes) { const w = (a, c) => c + ((((a - c) % B) + B * 1.5) % B) - B / 2; fx.streak(w(o[0], p.x), w(o[1], p.y), w(o[2], p.z), f[0], f[1], f[2], sp * 0.06, 0.25, 0.5, 0.6, 0.8, 0.5); } }
    else for (let i = 0; i < 40; i++) { const o = this.motes[i], B = 60, w = (a, c) => c + ((((a - c) % B) + B * 1.5) % B) - B / 2; fx.streak(w(o[0] + t * 3, p.x), w(o[1] - t * 4, y), w(o[2], p.z), 0.3, -0.95, 0, 0.25, 0.03, 1, 1, 1, 0.6); }
    if (this.forest) this.forest.draw(p.x, p.z, 450);
    if (this.scrub) {
      for (const [x, h, z, s, c] of this.bushes) if (Math.abs(x - p.x) < 1500 && Math.abs(z - p.z) < 1500) this.scrub.put(x, h + s * 0.3, z, s * 1.3, s, s * 1.3, x, 0, 0, [c, c, c * 0.9]);
      this.stones.forEach(([x, h, z, s], i) => { if (Math.abs(x - p.x) < 2000 && Math.abs(z - p.z) < 2000) S.rock(i, x, h + s * 0.2, z, s, i, i * 2, { tint: [1.5, 1.05, 0.75] }); });
      for (const G of m.gates) this.pad.put(G.x, this.h(G.x, G.z) + 1, G.z, 36, 6, 36);
    }
    // gates
    if (m.mode !== 'sync') for (let i = m.gi; i < Math.min(m.gates.length, m.gi + 4); i++) {
      const G = m.gates[i], k = (i === m.gi ? 0.8 : 0.3 / (i - m.gi)) * (g ? 1 : clamp((Math.hypot(G.x - p.x, G.y - p.y, G.z - p.z) - 30) / 200, 0.15, 1)), c = G.last ? [3, 2, 0.6] : [0.4, 1.3, 2.8];
      if (g) { const gy = this.h(G.x, G.z); for (const s of [-1, 1]) { const x = G.x - G.dz * G.r * s, z = G.z + G.dx * G.r * s, h = this.h(x, z); this.posts.put(x, h + 3, z, 0.25, 6, 0.25); fx.sprite(x, h + 6.5, z, 3, c[0] * k, c[1] * k, c[2] * k); } fx.beam(G.x - G.dz * G.r, gy + 6, G.z + G.dx * G.r, G.x + G.dz * G.r, gy + 6, G.z - G.dx * G.r, 0.5, c, k * 0.6); }
      else {
        fx.flat(G.x, G.y, G.z, G.r / 0.9, c[0], c[1], c[2], k, 10, 0.012, G.dx, G.dy, G.dz); fx.flat(G.x, G.y, G.z, G.r * 1.2, c[0], c[1], c[2], k * 0.15, 4, 0.04, G.dx, G.dy, G.dz);
        if (i === m.gi) {
          fx.flat(G.x, G.y, G.z, G.r, c[0] * 0.3, c[1] * 0.3, c[2] * 0.3, 0.15 * k, 11, 0, G.dx, G.dy, G.dz);
          // chevrons leading in
          const N = V3(G.dx, G.dy, G.dz), A = V3().crossVectors(N, V3(0, 1, 0)).normalize(), B = V3().crossVectors(A, N);
          for (let j = 0; j < 8; j++) { const a = j * 0.785 + t * 0.8, o = A.clone().multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a)); fx.sprite(G.x + o.x * G.r, G.y + o.y * G.r, G.z + o.z * G.r, 5, c[0] * 1.5, c[1] * 1.5, c[2] * 1.5, k); }
        }
        if (this.set === 'range') { const gy = this.h(G.x, G.z); fx.flat(G.x, gy + 5, G.z, 34, c[0], c[1], c[2], k * 0.6, 10, 0.04); fx.beam(G.x, gy + 4, G.z, G.x, G.y - G.r, G.z, 3, c, k * 0.35, i); for (let j = 0; j < 6; j++) { const a = j * 1.047 + t * 0.5, x = G.x - G.dz * Math.cos(a) * G.r * 1.08, z = G.z + G.dx * Math.cos(a) * G.r * 1.08, yy = G.y + Math.sin(a) * G.r * 1.08; this.posts.put(x, yy, z, 2.5, 5, 2.5, 0, 0, a); fx.sprite(x, yy, z, 7, 3 * k, 0.8 * k, 0.3 * k); } }
      }
    }
    if (m.lead) { const L = m.lead, c = m.inSync ? [0.5, 2.5, 1.5] : [3, 1.2, 0.4]; fx.flat(L.x, L.y, L.z, 30, c[0], c[1], c[2], 1, 10, 0.04, -Math.sin(L.yaw), 0, -Math.cos(L.yaw)); S.ship('tub', L.x, L.y, L.z, this.R * 1.3, L.yaw, L.pitch, -Math.cos(m.t * 0.8) * 0.5, { thrust: 1.2 }); for (let i = 1; i < 8; i++) { const a = m.leadAt(L.s + i * 80); fx.sprite(a[0], a[1], a[2], 8, c[0] * 0.5, c[1] * 0.5, c[2] * 0.5, 1 - i / 8); } }
    // hazards
    for (const o of m.rocks) {
      if (Math.abs(o.x - p.x) + Math.abs(o.z - p.z) > (g ? 700 : 4000)) continue;
      if (d.hazard === 'sat') S.ship('sat', o.x, o.y, o.z, o.r * 1.3, o.spin, o.spin * 0.5, 0, { max: 80 });
      else if (d.hazard === 'wreck') { if (o.v === 0) S.ship('missile', o.x, o.y, o.z, o.r * 1.5, o.spin, 0.4, 0, { dmg: 0.8, max: 64 }); else for (let i = 0; i < 3; i++) S.ship('debris', o.x + (i - 1) * o.r * 0.5, o.y + (i % 2) * o.r * 0.4, o.z, o.r * 0.9, o.spin + i, o.spin * 0.7 + i * 2, i, { max: 256, livery: 'rangora', dmg: 0.5 }); if (o.v === 1) fx.sprite(o.x, o.y, o.z, o.r * 1.5, 1.5, 0.5, 0.1, 0.6); }
      else S.rock(o.v, o.x, g ? this.h(o.x, o.z) + o.r * 0.3 : o.y, o.z, o.r, g ? o.v : o.spin, o.v * 2, g ? { tint: [1.3, 1.3, 1.4], snow: true } : undefined);
    }
    // things to collect
    const goal = m.goalObj;
    for (const it of m.items) {
      if (this.globes) { const G = this.globes[it.i], o = V3(it.x, 0, it.z + 500).normalize().multiplyScalar(G.scale.x + 120); G.position.set(it.x + o.x, it.y - G.scale.x * 0.3, it.z + o.z); G.rotation.y = t * 0.05 + it.i; const R = G.scale.x; const q = G.position; if (!it.taken) { fx.glow.push(it.x, it.y, it.z, 45, 0.4, 1.2, 2.4, it === goal ? 0.9 : 0.4, 0, 0, 3, 0.04); if (it.scan > 0) { fx.beam(p.x, p.y, p.z, q.x, q.y, q.z, 1.5, TEAL, 0.35); fx.flat(q.x, q.y + Math.sin(t * 4) * R, q.z, R * 1.2, 0.5, 2.5, 2, 1, 10, 0.03); } } if (it.i === 5 || it.i === 0) { fx.flat(q.x, q.y, q.z, R * 2.2, 0.8, 0.7, 0.6, 0.8, 4, 0.1, 0.2, 0.97, 0.1); fx.flat(q.x, q.y, q.z, R * 1.8, 0.6, 0.5, 0.45, 0.6, 4, 0.06, 0.2, 0.97, 0.1); } continue; }
      if (it.taken) continue;
      const n = it.kind === 'pod' ? 'lifepod' : it.kind === 'mirror' ? 'mirror' : 'crate';
      S.ship(n, it.x, it.y, it.z, it.r * 0.8, t * 0.4 + it.i, 0.3, 0, { glow: 0.3, livery: it.kind === 'salvage' ? 'rangora' : undefined });
      const c = it.kind === 'pod' ? [0.5, 3, 1] : [2.5, 1.7, 0.5]; fx.sprite(it.x, it.y, it.z, it.r * 2.2, c[0] * 0.4, c[1] * 0.4, c[2] * 0.4, 0.6 + 0.4 * Math.sin(t * 4 + it.i));
      if (Math.hypot(it.x - p.x, it.y - p.y, it.z - p.z) < it.r * 5) fx.beam(p.x, p.y, p.z, it.x, it.y, it.z, 2, COLD, 0.5);
    }
    if (m.dock && m.mode === 'haul') { const D = m.dock, on = goal === D; fx.flat(D.x, D.y, D.z, D.r, 0.5, 2.5, 1.2, on ? 1 : 0.4, 10, 0.03, 0, 0, 1); fx.flat(D.x, D.y, D.z, D.r, 0.5, 2.5, 1.2, on ? 1 : 0.4, 10, 0.03); if (this.set === 'earth') { S.ship('monkey', D.x + 250, D.y - 60, D.z - 200, 260, 0.8); for (let i = 0; i < m.got; i++) S.ship('mirror', D.x - 200 + (i % 4) * 60, D.y + 150 + Math.floor(i / 4) * 55, D.z - 300, 28, 0.3, 0, 0, { glow: 0.15 }); } }
    // scenery
    const L = this.last;
    if (this.set === 'ascent') S.ship('monkey', L.x + L.dx * 500, L.y + L.dy * 500, L.z + L.dz * 500, 400, yawTo(L.dx, L.dz) + 2.4, 0, 0, { thrust: 0.3 });
    if (this.far) drawField(S, this.far);
    if (this.junk) for (const b of this.junk) if (Math.abs(b.x - p.x) + Math.abs(b.z - p.z) < 3500) S.ship('debris', b.x, b.y, b.z, b.r, b.a + t * b.s, b.a * 2 + t * b.s, 0, { max: 256, livery: this.troy ? 'rangora' : 'old' });
    if (this.sats) for (const b of this.sats) S.ship('sat', b.x, b.y, b.z, b.r, b.a + t * 0.1, b.a, 0, { max: 80, dmg: 0.5 });
    if (this.mirrors) for (const q of this.mirrors) S.ship('mirror', q.x, q.y, q.z, q.r, 0.8 + Math.sin(t * 0.3 + q.p) * 0.1, 0.3, 0, { glow: 0.12, max: 64 });
    if (this.traffic) drawTraffic(S, this.traffic);
    if (this.allies) for (const b of this.allies) { const u = (t * 150) % 400; S.ship('myrmidon', b.x + L.dx * u, b.y, b.z + L.dz * u, b.r, yawTo(L.dx, L.dz), 0, Math.sin(t + b.a) * 0.4, { thrust: 1.3 }); }
    if (this.troy) {
      for (const b of this.bits) S.ship('debris', b.x, b.y, b.z, b.r, b.a + t * b.s, b.a, 0, { max: 256, livery: 'rangora' });
      const war = this.set === 'gaprun';
      for (const h of this.hulks) { S.ship('devastator', h.x, h.y, h.z, h.s, h.a, war ? 0 : 0.4, war ? 0 : h.a, { dmg: war ? 0 : 0.9, thrust: war ? 1 : 0, glow: war ? 1 : 0.1 }); if (war && Math.sin(t * 5 + h.x) > 0.85) fx.beam(h.x, h.y, h.z, L.x + Math.sin(h.z) * 500, L.y + 300, L.z, 10, RED, 1); if (!war && Math.random() < 0.01) fx.explode(h.x, h.y, h.z, 3, 0, 0, 0, { debris: 0 }); }
      if (war) {
        const R = 1500, l = Math.hypot(L.dx, L.dz), X = L.x + L.dx / l * (R + 60), Z = L.z + L.dz / l * (R + 60); this.troy.draw(X, L.y, Z, R, yawTo(-L.dx, -L.dz), { door: 0.8 + 0.2 * clamp(1 - m.t / (m.limit || 75), 0, 1), glow: 0.5 }); const M = this.troy.mouth; fx.sprite(M.x, M.y, M.z, 260, 0.08, 0.16, 0.4, 0.5);
        // the defence answers from Troy
        const E = this.troy.emit; this.hulks.forEach((h, i) => { const ph = (t * 0.4 + i * 0.37) % 1; if (ph < 0.25) { const k = Math.sin(ph / 0.25 * Math.PI); sunbeam(fx, E, h, 14, k, i); if (Math.random() < 0.1) fx.explode(h.x + fx.r(-150, 150), h.y + fx.r(-80, 80), h.z + fx.r(-150, 150), 3, 0, 0, 0, { debris: 0 }); } });
        gate(S, -L.dx * 6000, 500, -L.dz * 6000, 1800, yawTo(L.dx, L.dz), 0.8);
      }
      else { this.troy.draw(-3500, 300, -4500, 1800, -2.5, { dmg: 0.3 }); gate(S, 4000, 800, -8000, 2000, 0.5, 0.4); }
    }
    // combat
    if (m.boss) {
      const b = m.boss; S.ship('horvath', b.x, b.y, b.z, 300, b.yaw, 0, 0, { thrust: 0.6, dmg: (1 - b.shield / 100) * 0.6 });
      this.sh.rotation.y = b.yaw; this.sh.visible = b.shield > 0; this.sh.material.uniforms.uK.value = 0.12 + b.shield / 350;
      if (b.charge > 0) fx.sprite(b.x, b.y, b.z, 80 + b.charge * 180, 3 * b.charge, 0.6 * b.charge, 0.3 * b.charge, 1, 6, t);
      for (const n of m.nodes) if (n.hp > 0) { S.ball(n.x, n.y, n.z, n.r * 0.5, { metal: 1, tint: [1.5, 0.6, 0.6], flash: n.flash, heat: 0.5 }); fx.sprite(n.x, n.y, n.z, n.r * 2, 2.5, 0.5, 0.4, 0.8); fx.beam(n.x, n.y, n.z, b.x + (n.x - b.x) * 0.5, b.y + (n.y - b.y) * 0.4, b.z + (n.z - b.z) * 0.5, 5, RED, 0.5, n.i); }
      for (const e of m.foes) S.ship('raider', e.x, e.y, e.z, e.r * 1.3, yawTo(e.vx, e.vz), 0, 0, { thrust: 1 });
      for (const s of m.bolts) { const l = Math.hypot(s.vx, s.vy, s.vz); fx.bolt(s.x, s.y, s.z, s.vx / l, s.vy / l, s.vz / l, s.mine ? 70 : 50, s.mine ? 5 : 7, s.mine ? VIOLET : RED, 1.3); if (!s.mine) fx.sprite(s.x, s.y, s.z, 16, 3, 0.6, 0.3); }
    }
  }
}
