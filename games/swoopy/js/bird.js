// The hero: an articulated Australian magpie with individually feathered wings.
import { THREE, Kit, P, col, mixCol, V3 } from './kit.js';
import { surface } from './light.js';
import { T } from './tuning.js';

let MAT;
const material = () => (MAT ??= surface('bird', { side: THREE.DoubleSide }));

// Loft a body along x through rings [x, y, rUp, rDown, rSide].
function loft(rings, seg, paint) {
  return (k) => {
    const base = k.n, n = rings.length;
    // smooth by Catmull-Rom subdivision
    const pts = [];
    const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    for (let i = 0; i < n - 1; i++) for (let s = 0; s < 4; s++) {
      const g = j => rings[Math.max(0, Math.min(n - 1, j))];
      pts.push(rings[i].map((_, m) => cr(g(i - 1)[m], g(i)[m], g(i + 1)[m], g(i + 2)[m], s / 4)));
    }
    pts.push(rings[n - 1]);
    const grid = pts.map(([x, y, ru, rd, rs]) => Array.from({ length: seg + 1 }, (_, j) => {
      const a = (j / seg) * Math.PI * 2, cy = Math.cos(a), sz = Math.sin(a);
      return V3(x, y + cy * Math.max(0, cy > 0 ? ru : rd), sz * Math.max(0, rs));
    }));
    for (let i = 0; i < pts.length; i++) for (let j = 0; j <= seg; j++) {
      const p = grid[i][j];
      const du = grid[Math.min(i + 1, pts.length - 1)][j].clone().sub(grid[Math.max(i - 1, 0)][j]);
      const dv = grid[i][(j + 1) % seg].clone().sub(grid[i][(j + seg - 1) % seg]);
      const nn = dv.cross(du).normalize();
      if (nn.lengthSq() < 0.5) nn.set(i ? 1 : -1, 0, 0);
      const a = (j / seg) * Math.PI * 2;
      const [c, sheen, glow = 0] = paint(i / (pts.length - 1), Math.cos(a), Math.sin(a), p);
      k.pos.push(p.x, p.y, p.z); k.nor.push(nn.x, nn.y, nn.z); k.col.push(...c); k.ext.push(sheen, glow); k.uv.push(0, 0);
    }
    for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < seg; j++) {
      const a = base + i * (seg + 1) + j, b = a + seg + 1;
      k.idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    k.n += pts.length * (seg + 1);
  };
}

// A single feather lying in the xz plane, root at origin, pointing along `ang` from +x toward +z.
// Rows sit either side of `split` so the two-tone edge stays crisp.
function feather(k, x, y, z, ang, len, wid, c0, c1, split = 0.5, droop = 0.04, sheen = 1, curve = 0, fine = 1) {
  const dx = Math.cos(ang), dz = Math.sin(ang), px = -dz, pz = dx;
  const two = c0 !== c1;
  let rows = fine ? [0, 0.14, 0.32, 0.5, 0.66, 0.78, 0.87, 0.94, 0.985, 1] : [0, 0.25, 0.6, 0.82, 0.94, 1];
  if (two) rows = [...rows.filter(u => Math.abs(u - split) > 0.05), split - 0.012, split + 0.012].sort((a, b) => a - b);
  const base = k.n, N = rows.length - 1;
  for (const u of rows) {
    const tipU = Math.max(0, (u - 0.62) / 0.38);
    const w = wid * (u < 0.2 ? 0.55 + (u / 0.2) * 0.45 : Math.sqrt(Math.max(0, 1 - tipU * tipU)) * 0.97 + 0.03);
    const early = two && u < split, c = early ? c0 : c1, bend = curve * u * u * len;
    for (let j = -1; j <= 1; j++) {
      const o = w * j + bend;
      const cx = x + dx * len * u + px * o, cz = z + dz * len * u + pz * o, cy = y - droop * u * u * len + (j === 0 ? wid * 0.16 : 0);
      const sh = (j === 0 ? 1.1 : 0.9) * (early ? 1 : 1 + u * 0.25);
      k.pos.push(cx, cy, cz); k.nor.push(px * j * 0.3 + dx * 0.15, 1, pz * j * 0.3 + dz * 0.15);
      k.col.push(c[0] * sh, c[1] * sh, c[2] * sh); k.ext.push(early ? 0.2 : sheen, 0); k.uv.push(0, 0);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < 2; j++) { const a = base + i * 3 + j; k.idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); }
  k.n += (N + 1) * 3;
}

// Airfoil slab running out along +z: sections [z, lead x, trail x, thickness].
function airfoil(k, secs, paint) {
  const seg = 10, base = k.n;
  for (const [z, lead, trail, th] of secs) for (let j = 0; j <= seg; j++) {
    const a = (j / seg) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    const u = 0.5 - ca * 0.5; // 0 at the leading edge
    const x = lead + (trail - lead) * u, y = sa * th * (1.15 - u * 0.9) + Math.sin(u * Math.PI) * th * 0.5;
    const [c, sheen] = paint(u, sa, z);
    k.pos.push(x, y, z); k.nor.push(ca * 0.45, sa, 0); k.col.push(...c); k.ext.push(sheen, 0); k.uv.push(0, 0);
  }
  for (let i = 0; i < secs.length - 1; i++) for (let j = 0; j < seg; j++) {
    const a = base + i * (seg + 1) + j, b = a + seg + 1;
    k.idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  k.n += secs.length * (seg + 1);
}

// Kit helpers write ext = (sway, glow); for the bird x is sheen.
const solid = (k, sheen, glow, fn) => { k.sway = sheen; k.glow = glow; fn(); k.sway = 0; k.glow = 0; };

const geoCache = new Map();

export class Magpie {
  constructor(look, { scarf = true, detail = 1 } = {}) {
    this.root = new THREE.Group();
    this.yawG = new THREE.Group(); this.root.add(this.yawG);
    this.pitchG = new THREE.Group(); this.yawG.add(this.pitchG);
    this.rollG = new THREE.Group(); this.pitchG.add(this.rollG);
    const key = `${look.body}-${look.nape}-${look.scarf}-${scarf}-${detail}`;
    const dark = col(look.body), dark2 = col(look.body, 1.25).map(v => v + 0.006), white = col(look.nape), sc = col(look.scarf);
    const seg = detail ? 24 : 10, fine = detail ? 1 : 0;
    const B = this.rollG;

    const cached = (name, parent, build, x, y, z) => {
      const ck = key + name;
      if (!geoCache.has(ck)) { const k = new Kit(); build(k); geoCache.set(ck, k.geometry()); }
      const m = new THREE.Mesh(geoCache.get(ck), material()); m.castShadow = true;
      const g = new THREE.Group(); g.position.set(x, y, z); g.add(m); parent.add(g); return g;
    };

    // torso
    this.torso = cached('torso', B, k => {
      loft([[-0.42, 0.03, 0.02, 0.02, 0.04], [-0.3, 0.02, 0.08, 0.07, 0.1], [-0.12, 0.0, 0.15, 0.16, 0.165], [0.06, 0.0, 0.175, 0.2, 0.185], [0.2, 0.04, 0.16, 0.17, 0.155], [0.3, 0.09, 0.11, 0.11, 0.11], [0.36, 0.12, 0.05, 0.05, 0.05]], seg,
        (u, up, side) => {
          const nape = u > 0.6 && up > -0.1 + (0.75 - u) * 2.5;
          const rump = u < 0.3 && u > 0.08 && Math.abs(up) > 0.2;
          const scap = u > 0.42 && u < 0.62 && up > 0.55 && Math.abs(side) > 0.45;
          return nape || rump || scap ? [white, 0.15] : [up < -0.3 ? dark2 : dark, 1];
        })(k);
      if (scarf) solid(k, 0.1, 0, () => {
        k.push(0.29, 0.1, 0, 0, 1, 0, -0.75); k.add(P.torus(0.24, 8, 20), sc, 0, 0, 0, 0.118, 0.122, 0.17, 0, Math.PI / 2, 0); k.pop();
        k.add(P.sph(10, 8), sc, 0.215, 0.2, 0, 0.045, 0.038, 0.05);
      });
    }, 0, 0, 0);

    // head
    this.head = cached('head', B, k => {
      loft([[-0.13, -0.02, 0.03, 0.03, 0.03], [-0.09, 0.0, 0.11, 0.1, 0.105], [0.0, 0.015, 0.145, 0.125, 0.135], [0.09, 0.01, 0.115, 0.1, 0.11], [0.16, -0.005, 0.06, 0.055, 0.06], [0.18, -0.01, 0.03, 0.03, 0.03]], seg,
        (u, up) => (u < 0.22 && up > -0.2 ? [white, 0.15] : [dark, 1]))(k);
      // upper beak
      loft([[0.12, 0.0, 0.062, 0.012, 0.058], [0.22, -0.005, 0.045, 0.01, 0.04], [0.33, -0.015, 0.024, 0.008, 0.02], [0.41, -0.04, 0.002, 0.002, 0.002]], detail ? 12 : 8,
        u => [u > 0.68 ? col(0x1a1a1e) : mixCol(0xe8eef5, 0x9aa8b8, u), 0.6])(k);
      for (const s of [-1, 1]) {
        solid(k, 0, 1.15, () => k.add(P.sph(14, 10), 0xffffff, 0.065, 0.035, s * 0.108, 0.05, 0.052, 0.03));
        solid(k, 0, 1.5, () => k.add(P.sph(14, 10), 0xe8501a, 0.075, 0.033, s * 0.126, 0.036, 0.038, 0.02));
        solid(k, 0.5, 0, () => k.add(P.sph(12, 8), 0x0a0a0a, 0.082, 0.033, s * 0.139, 0.02, 0.024, 0.012));
        solid(k, 0, 2.5, () => k.add(P.sph(6, 4), 0xffffff, 0.09, 0.046, s * 0.148, 0.009));
        // fierce brow
        solid(k, 1, 0, () => k.add(P.sph(12, 8), dark, 0.07, 0.088, s * 0.112, 0.075, 0.026, 0.04, 0, 0, -0.42));
      }
      // cheeky crest tuft
      for (let i = 0; i < 3; i++) solid(k, 1, 0, () => k.add(P.sph(8, 6), dark, -0.07 - i * 0.025, 0.135 - i * 0.02, (i - 1) * 0.025, 0.075, 0.02, 0.03, 0, (i - 1) * 0.3, -0.35 + i * 0.12));
    }, 0.37, 0.17, 0);
    this.head.scale.setScalar(1.22);
    this.jaw = cached('jaw', this.head, k => {
      loft([[0.0, 0.0, 0.008, 0.04, 0.05], [0.1, 0.0, 0.008, 0.03, 0.034], [0.24, -0.01, 0.002, 0.004, 0.003]], 8, u => [u > 0.65 ? col(0x1a1a1e) : col(0xc8d0dc), 0.5])(k);
      solid(k, 0, 0, () => k.add(P.sph(6, 4), 0xc04050, 0.08, 0.005, 0, 0.09, 0.012, 0.03));
    }, 0.12, -0.018, 0);

    // tail fan
    this.tail = new THREE.Group(); this.tail.position.set(-0.36, 0.03, 0); B.add(this.tail);
    this.tailF = [];
    const nt = detail ? 7 : 5;
    for (let i = 0; i < nt; i++) {
      const o = i - (nt - 1) / 2;
      const f = cached('tail' + (Math.abs(o) % 2), this.tail, k => feather(k, 0, 0, 0, Math.PI, 0.46, 0.065, white, dark, 0.55, -0.02, 1, 0, fine), 0, -Math.abs(o) * 0.006, 0);
      f.userData.o = o / ((nt - 1) / 2); this.tailF.push(f);
    }

    // wings
    this.wings = [1, -1].map(s => {
      const sh = new THREE.Group(); sh.position.set(0.1, 0.1, s * 0.13); sh.scale.z = s; B.add(sh);
      const inner = cached('inner', sh, k => {
        airfoil(k, [[-0.06, 0.1, -0.16, 0.03], [0.04, 0.13, -0.2, 0.05], [0.18, 0.14, -0.2, 0.045], [0.3, 0.13, -0.17, 0.035], [0.38, 0.1, -0.1, 0.02]],
          (u, up) => (up > -0.2 && u > 0.04 ? [white, 0.15] : [dark, 1]));
        const n = detail ? 9 : 5;
        for (let i = 0; i < n; i++) feather(k, 0.0, -0.005 * (i % 3), -0.02 + (i / n) * 0.38, Math.PI - 0.1 + (i / n) * 0.25, 0.37 + (i / n) * 0.04, detail ? 0.06 : 0.085, white, i % 2 ? dark : dark2, 0.42, 0.08, 1, 0, fine);
        if (detail) for (let i = 0; i < 7; i++) feather(k, 0.02, 0.03 - (i % 2) * 0.004, 0.0 + i * 0.052, Math.PI + i * 0.03, 0.25, 0.05, white, white, 0.5, 0.12, 0.15);
      }, 0, 0, 0);
      const outer = cached('outer', inner, k => {
        airfoil(k, [[-0.06, 0.09, -0.1, 0.02], [0.0, 0.11, -0.15, 0.03], [0.08, 0.11, -0.14, 0.032], [0.18, 0.09, -0.1, 0.024], [0.28, 0.05, -0.02, 0.008]],
          (u, up, z) => (up > -0.2 && z < 0.1 && u > 0.15 ? [white, 0.15] : [dark, 1]));
        const n = detail ? 9 : 5;
        for (let i = 0; i < n; i++) {
          const u = i / (n - 1);
          feather(k, 0.05 - u * 0.03, 0.0025 * (n - i), 0.24 - u * 0.25, Math.PI * 0.5 + 0.3 + u * 1.15, 0.5 - u * 0.13 - (i === 0 ? 0.07 : 0), detail ? 0.058 : 0.08, i % 2 ? dark2 : dark, i % 2 ? dark2 : dark, 0.5, 0.1, 1, -0.06, fine);
        }
      }, 0.02, 0, 0.34);
      return { sh, inner, outer, s };
    });

    // legs
    this.legs = [1, -1].map(s => cached('leg', B, k => solid(k, 0.3, 0, () => {
      k.rod(0x2a2a30, [0, 0, 0], [0.02, -0.17, 0], 0.022, 0.016, 5);
      for (const a of [-0.5, 0, 0.5]) k.rod(0x2a2a30, [0.02, -0.17, 0], [0.1, -0.2, a * 0.08], 0.012, 0.006, 4);
      k.rod(0x2a2a30, [0.02, -0.17, 0], [-0.05, -0.2, 0], 0.012, 0.006, 4);
    }), 0.0, -0.13, s * 0.07));

    // Two scarf tails: ribbon chains simulated in world space.
    if (scarf) {
      const n = this.scarfN = 12;
      this.chains = [0, 1].map(() => Array.from({ length: n }, () => V3()));
      const g = new THREE.BufferGeometry();
      this.sPos = new Float32Array(n * 12); this.sNor = new Float32Array(n * 12);
      const c = [], idx = [], stripe = col(0xffffff), edge = col(look.scarf, 0.82);
      for (let t = 0; t < 2; t++) for (let i = 0; i < n; i++) {
        const cc = i === n - 3 ? stripe : sc, o = (t * n + i) * 2;
        c.push(...cc, ...(cc === sc ? edge : cc));
        if (i < n - 1) idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
      }
      g.setAttribute('position', new THREE.BufferAttribute(this.sPos, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('normal', new THREE.BufferAttribute(this.sNor, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      g.setAttribute('ext', new THREE.Float32BufferAttribute(new Array(n * 8).fill(0), 2));
      g.setIndex(idx);
      this.scarf = new THREE.Mesh(g, material()); this.scarf.frustumCulled = false;
    }
    this.phase = Math.random() * 6; this.yaw = 0; this.pitch = 0; this.roll = 0; this.fold = 0; this.flap = 1; this.squash = 0; this.beak = 0; this.legsOut = 0; this.tumble = 0;
    this.tmp = V3(); this.fresh = true;
  }

  attach(scene) { scene.add(this.root); if (this.scarf) scene.add(this.scarf); return this; }
  show(v) { this.root.visible = v; if (this.scarf) this.scarf.visible = v; if (!v) this.fresh = true; }

  // s: { x,y,z, dir, vx,vy, mode:'hover'|'swoop'|'glide'|'perch', scale }
  update(s, dt, t) {
    const k = r => (this.fresh || !dt ? 1 : 1 - Math.exp(-r * dt));
    const swoop = s.mode === 'swoop';
    const cheat = s.cheat ?? 0.42;
    const yawT = s.yaw ?? (s.dir > 0 ? -cheat : -Math.PI + cheat);
    // turn through the camera side
    this.yaw += (yawT - this.yaw) * k(s.turn ?? 9);
    let pitchT = s.pitch ?? (swoop ? Math.atan2(s.vy, Math.abs(s.vx) + 0.01) * 0.85 : s.mode === 'hover' ? 0.3 : 0.1);
    this.pitch += (pitchT - this.pitch) * k(14);
    const diving = swoop && s.vy < 1.5;
    const foldT = s.fold ?? (diving ? (s.vy < -3 ? 0.5 : 0.12) : 0);
    this.fold += (foldT - this.fold) * k(12);
    const flapT = s.flap ?? (swoop ? (s.vy > 1.5 ? 1 : 0.08) : s.mode === 'glide' ? 0.55 : 1);
    this.flap += (flapT - this.flap) * k(10);
    this.phase += dt * (s.rate ?? (swoop ? 22 : s.mode === 'glide' ? 13 : 15));
    const turnRate = (yawT - this.yaw);
    const rollT = s.roll ?? (Math.max(-0.9, Math.min(0.9, -turnRate * 0.5)) + (s.dir > 0 ? 1 : -1) * (s.bank ?? (swoop ? 0.5 : 0.45)));
    this.roll += (rollT - this.roll) * k(6);
    this.squash *= Math.exp(-T.feel.squashReturnPerSec * dt);
    this.beak += ((s.beak ?? 0) - this.beak) * k(25);
    this.legsOut += ((s.legs ?? 0) - this.legsOut) * k(12);

    const f = Math.sin(this.phase), f2 = Math.sin(this.phase - 0.9);
    const amp = this.flap, bob = -f * 0.035 * amp;
    const sc = s.scale ?? 1;
    this.root.position.set(s.x, s.y + bob * sc, s.z);
    this.root.scale.setScalar(sc);
    this.yawG.rotation.y = this.yaw;
    this.pitchG.rotation.z = this.pitch + (s.spin || 0);
    this.rollG.rotation.x = this.roll;
    const q = this.squash;
    this.rollG.scale.set(1 + q, 1 - q * 0.7, 1 - q * 0.5);

    for (const w of this.wings) {
      const lift = 0.22 + (s.lift || 0) + f * 0.85 * amp + this.fold * 0.1;
      // inner wing: raise about x, sweep back about y
      w.inner.rotation.set(0, 0, 0);
      w.inner.rotation.order = 'YXZ';
      w.inner.rotation.y = -this.fold * 0.8 - Math.max(0, Math.cos(this.phase)) * 0.15 * amp;
      w.inner.rotation.x = -lift;
      w.inner.rotation.z = 0.1 * f2 * amp;
      w.outer.rotation.order = 'YXZ';
      w.outer.rotation.x = -(f2 * 0.6 * amp) + 0.12 - this.fold * 0.1;
      w.outer.rotation.y = -this.fold * 0.9 - Math.max(0, Math.cos(this.phase)) * 0.4 * amp;
    }
    const spread = s.spread ?? (swoop ? (diving ? 0.25 : 0.75) : 0.6);
    this.spread = (this.spread ?? spread) + (spread - (this.spread ?? spread)) * k(8);
    for (const tf of this.tailF) tf.rotation.y = tf.userData.o * this.spread;
    this.tail.rotation.z = 0.12 * Math.sin(this.phase - 1.5) * amp + (swoop ? -s.vy * 0.012 : 0.25) + Math.sin(t * 3) * 0.03;
    this.tail.rotation.x = Math.sin(t * 2.1) * 0.12;

    this.head.rotation.order = 'YZX';
    this.head.rotation.z = -this.pitch * 0.55 + (s.look ?? 0) + (swoop ? -0.1 : 0);
    this.head.rotation.y = (s.headYaw ?? (swoop ? 0 : Math.sin(t * 0.8 + this.phase * 0.01) * 0.35 - s.dir * 0.35));
    this.jaw.rotation.z = -this.beak * 0.5;
    for (const [i, l] of this.legs.entries()) { l.rotation.z = -1.35 + this.legsOut * 2.3 + Math.sin(t * 5 + i) * 0.05 }

    this.root.updateMatrixWorld(true);
    if (this.scarf) this.drape(dt, t, sc, s);
    this.fresh = false;
  }

  drape(dt, t, sc, s) {
    const M = this.rollG.matrixWorld;
    const a = this.tmp.set(0.2, 0.215, 0).applyMatrix4(M);
    const back = (this.back ||= V3()).set(-1, 0.25, 0).transformDirection(M);
    const h = Math.min(dt, 1 / 30), d = (this.d3 ||= V3()), side = (this.d4 ||= V3());
    const wind = (s.wind ?? (s.mode === 'hover' ? 5 : s.mode === 'glide' ? 6 : 2)) * sc;
    this.chains.forEach((ch, ci) => {
      const seg = (ci ? 0.05 : 0.064) * sc, ph = ci * 1.9;
      if (this.fresh || ch[0].distanceTo(a) > 4 * sc) ch.forEach((p, i) => p.copy(a).addScaledVector(back, i * seg));
      ch[0].copy(a);
      for (let i = 1; i < ch.length; i++) {
        const p = ch[i], u = i / ch.length;
        p.addScaledVector(back, wind * h);
        p.y += (Math.sin(t * 10 - i * 0.6 + ph) * (0.8 + u * 3) - (ci ? 1.6 : 0.2)) * h * sc;
        p.z += (Math.cos(t * 8 - i * 0.6 + ph) * 1.3 + (ci ? 1.2 : 0.4)) * h * sc;
        d.subVectors(p, ch[i - 1]); const L = d.length() || 1;
        p.copy(ch[i - 1]).addScaledVector(d, seg / L);
      }
      for (let i = 0; i < ch.length; i++) {
        const p = ch[i], u = i / (ch.length - 1), w = (0.028 + u * 0.03) * sc * (ci ? 0.85 : 1), tw = Math.sin(t * 9 - i * 0.55 + ph) * 0.7;
        d.subVectors(ch[Math.min(i + 1, ch.length - 1)], ch[Math.max(i - 1, 0)]).normalize();
        // Width runs mostly up, twisting along the ribbon.
        side.set(0, Math.cos(tw), Math.sin(tw)).addScaledVector(d, -(d.y * Math.cos(tw) + d.z * Math.sin(tw))).normalize();
        const o = (ci * ch.length + i) * 6;
        this.sPos[o] = p.x + side.x * w; this.sPos[o + 1] = p.y + side.y * w; this.sPos[o + 2] = p.z + side.z * w;
        this.sPos[o + 3] = p.x - side.x * w; this.sPos[o + 4] = p.y - side.y * w; this.sPos[o + 5] = p.z - side.z * w;
        side.cross(d); if (side.z < 0) side.negate();
        this.sNor[o] = this.sNor[o + 3] = side.x; this.sNor[o + 1] = this.sNor[o + 4] = side.y + 0.4; this.sNor[o + 2] = this.sNor[o + 5] = side.z;
      }
    });
    this.scarf.geometry.attributes.position.needsUpdate = true;
    this.scarf.geometry.attributes.normal.needsUpdate = true;
  }

  tip(i, out) { return out.set(-0.2, 0, 0.75).applyMatrix4(this.wings[i].outer.matrixWorld); }
}
