// Layout shared by simulation and scenery. Pure data, no rendering.
// Forward through a course is -z. Models and figures face +z at yaw 0.
import { rng, hashStr, fbm, noise, clamp, smooth, lerp } from './util.js';

// Collision footprints: radius, or [half width, half depth].
export const SOLID = {
  fir: 0.6, fir2: 0.5, spruce: 0.45, pine: 0.4, pine2: 0.35, oak: 0.4, oak2: 0.55, olive: 0.35, autumn: 0.45, bare: 0.35, greatFir: 2, godtree: 2.6,
  rock1: 1.5, rock2: 1.5, rock3: 2, rock4: 1.6, basalt1: 1.6, redrock1: 1.6, redrock2: 1.6, outcrop: 4, log: [2.5, 0.4], hurdle: [2.2, 0.4], stump: 0.4, cairn: 0.6, spire: 7,
  pool: 3.4, lodge1: [2.7, 3.2], lodge2: [4.2, 7.2], barn: [5, 8], haystack: 1.7, fence: [3, 0.15], stoneWall: [4, 0.4], lumber: [1.1, 2], watchtower: [1.8, 1.8],
  brazier: 0.45, barrels: 0.8, crates: 0.9, sacks: 0.8, stall: [1.6, 0.8], woodpile: [1, 0.5], cart: [1, 1.5], well: 1.2, supplies: 0.6, mapTable: 0.5, lantern: 0.2, lampPost: 0.3,
  standard: 0.3, hedge: [2, 0.5], kiosk: [1.4, 1.1], planter: [1.5, 0.6], bench: [1, 0.3], hearthRing: 0.8, pyre: 1.2,
  drillHead: 1.8, holoCan: 1.4, feastTable: [1.6, 1], tavern: [5, 3.5], cargo: [2.6, 2.2], drums: 0.8, workLight: 0.3, loom: [2.4, 1.1], silk: [1.2, 0.7], duct: [1.5, 0.8], tumbler: [1.6, 3],
  gateMars: [13, 4], gateMinerva: [13, 4], gateCeres: [13, 4], gateJupiter: [13, 4], wallMars: [10, 1.8], wallMinerva: [10, 1.8], wallCeres: [10, 1.8], wallJupiter: [10, 1.8], palaceWall: [10, 1.6],
  towerMars: 5, towerMinerva: 4.5, watchKeep: 5.5, crookedTower: 5.5, tentWar: 2.5, leanTo: [1.9, 1.2], palisade: [2.5, 0.8], rack: [1.1, 0.3], dummyPost: 0.4, picnic: [1.5, 0.6], houseStandard: 0.3,
  stable: [6, 3], colonnade: [6, 2.5], fountain: 3, statue: [1, 1], pillar: 1.1, balustrade: [4, 0.3], shuttleCraft: [3, 8],
  shop1: [6, 6], shop2: [7, 6], shop3: [5, 6], bazaarStall: [1.6, 0.8], hoverCar: [1, 2.2], barrier: [2, 0.3], simBlock: [1.2, 1.2],
};
// offset x, height, offset z, colour, strength
const LAMP = { lantern: [0, 3.6, 0, 0xffb060, 10], lampPost: [0, 9, 1.6, 0xffe8c8, 40], brazier: [0, 1.8, 0, 0xff8030, 14], workLight: [0, 3.8, 0.6, 0xffe0a0, 30], holoCan: [0, 6.5, 3, 0xffc070, 20],
  bazaarStall: [0, 2.6, 1.5, 0xffa060, 10], tavern: [0, 2.5, 4.5, 0xff9040, 16], drillHead: [0, 2, 2.5, 0xff6020, 30] };

export const yawTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);

export class Layout {
  constructor(id, o = {}) {
    this.id = id; this.o = o; this.seed = hashStr(id) % 9973; this.r = rng(hashStr(id + (o.course || '')));
    this.items = []; this.beasts = []; this.solids = []; this.lights = []; this.fx = []; this.marks = {}; this.crowd = []; this.extras = []; this.floors = [];
    this.height = () => 0; this.bounds = { x0: -20, x1: 20, z0: -20, z1: 20 }; this.focus = { x: 0, y: 6, z: -40 };
    this.ground = null; this.indoor = false; this.clear = [];
  }
  put(m, x, z, o = {}) {
    if (typeof o === 'number') o = { ry: o };
    const s = o.s ?? 1, ry = o.ry ?? 0, y = (o.y ?? this.height(x, z)) + (o.dy || 0);
    const it = { m, x, y, z, ry, s, tint: o.tint, many: o.many, shadow: o.shadow, tag: o.tag };
    this.items.push(it);
    const sol = o.solid === undefined ? SOLID[m] : o.solid;
    if (sol) this.solid(x, z, sol, s, ry);
    const L = LAMP[m];
    if (L && o.light !== false) { const c = Math.cos(ry), n = Math.sin(ry); this.light(x + n * L[2] * s, y + L[1] * s, z + c * L[2] * s, L[3], L[4], 16 + L[1] * 2, m === 'brazier' || m === 'drillHead'); }
    if (m === 'brazier') this.emit('fire', x, y + 1.05 * s, z, 0.8 * s);
    if (m === 'drillHead') this.emit('steam', x, y + 0.5, z, 1.5 * s);
    return it;
  }
  solid(x, z, sol, s = 1, ry = 0) {
    if (typeof sol === 'number') this.solids.push({ x, z, r: sol * s });
    else this.solids.push({ x, z, hw: sol[0] * s, hd: sol[1] * s, c: Math.cos(ry), s: Math.sin(ry) });
  }
  box(mat, x, y, z, w, h, d, o = {}) {
    this.items.push({ prim: 1, m: mat, x, y: y + h / 2, z, w, h, d, ry: o.ry || 0, tint: o.tint, tile: o.tile || 3 });
    if (o.solid) this.solid(x, z, [w / 2, d / 2], 1, o.ry || 0);
  }
  light(x, y, z, color = 0xffb060, i = 16, range = 18, flicker = false) { this.lights.push({ x, y, z, color, i, range, flicker }); }
  emit(kind, x, y, z, s = 1, color) { this.fx.push({ kind, x, y, z, s, color }); }
  campfire(x, z) { this.put('hearthRing', x, z); const y = this.height(x, z); this.emit('fire', x, y + 0.2, z, 0.9); this.light(x, y + 1.8, z, 0xff8030, 6, 16, true); }
  beast(k, x, z, yaw = 0, o = {}) { this.beasts.push({ k, x, z, y: this.height(x, z), yaw, ...o }); }
  fire(x, y, z, s = 1) { this.emit('fire', x, y, z, s); this.light(x, y + s, z, 0xff8030, 16 * s, 14 + 6 * s, true); }
  area(x0, x1, z0, z1) { this.bounds = { x0, x1, z0, z1 }; return this; }
  look(x, y, z) { this.focus = { x, y, z }; return this; }
  mark(n, x, z, yaw, y) { this.marks[n] = { x, z, yaw: yaw ?? yawTo(x, z, this.cx || 0, this.cz || 0), y }; this.clear.push([x, z, 2.5]); return this; }
  // A conversation cluster around (x, z), turned by `rot`.
  cluster(x, z, rot = 0, gap = 1.1) {
    this.cx = x; this.cz = z;
    const P = { a: [-gap, 0], b: [gap, 0], c: [-gap * 0.7, -1.5], d: [gap * 0.7, -1.5], e: [gap * 2.4, 1.2], f: [-gap * 2.4, 1.2] };
    const c = Math.cos(rot), s = Math.sin(rot);
    for (const [n, [px, pz]] of Object.entries(P)) if (!this.marks[n]) this.mark(n, x + px * c + pz * s, z - px * s + pz * c);
    this.clear.push([x, z, 5]);
    return this;
  }
  spots(...p) { for (let i = 0; i < p.length; i += 2) this.mark(`s${i / 2 + 1}`, p[i], p[i + 1]); return this; }
  ends(sx, sz, ex, ez) { this.mark('start', sx, sz, yawTo(sx, sz, this.cx || 0, this.cz || 0)); this.mark('end', ex, ez); return this; }
  folk(n, x0, x1, z0, z1, o = {}) {
    for (let i = 0, k = 0; i < n * 6 && k < n; i++) {
      const x = this.r.range(x0, x1), z = this.r.range(z0, z1);
      if (!this.free(x, z, 0.6)) continue;
      this.crowd.push({ x, z, yaw: o.at ? yawTo(x, z, o.at[0], o.at[1]) + this.r.range(-0.4, 0.4) : o.yaw ?? this.r() * 6.28, ...o.f, walk: o.walk }); k++;
    }
  }
  free(x, z, pad = 1) {
    for (const [cx, cz, r] of this.clear) if (Math.hypot(x - cx, z - cz) < r + pad) return false;
    for (const s of this.solids) if (Math.hypot(x - s.x, z - s.z) < (s.r ?? Math.max(s.hw, s.hd)) + pad) return false;
    return !(this.keep && this.keep(x, z));
  }
  scatter(models, n, [x0, x1, z0, z1], o = {}) {
    const r = this.r, list = [].concat(models); let k = 0;
    for (let i = 0; i < n * 5 && k < n; i++) {
      const x = r.range(x0, x1), z = r.range(z0, z1), m = r.pick(list), s = r.range(o.s0 ?? 0.8, o.s1 ?? 1.25), ry = r() * 6.283;
      if (o.skip && o.skip(x, z)) continue;
      if (!this.free(x, z, o.pad ?? 1.2)) continue;
      const b = this.bounds, inside = x > b.x0 - 2 && x < b.x1 + 2 && z > b.z0 - 2 && z < b.z1 + 2;
      this.put(m, x, z, { s, ry, many: true, solid: inside && !o.ghost ? undefined : false, dy: o.dy ?? -0.1, tint: o.tint, shadow: o.shadow }); k++;
    }
  }
  // Fill in any generic marks a set left out.
  finish() {
    const b = this.bounds;
    if (!this.marks.a) this.cluster((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2);
    const cx = this.cx ?? this.marks.a.x, cz = this.cz ?? this.marks.a.z;
    this.cx = cx; this.cz = cz;
    const rx = Math.min(12, (b.x1 - b.x0) * 0.35), rz = Math.min(14, (b.z1 - b.z0) * 0.35);
    for (let i = 0; i < 6; i++) {
      const n = `s${i + 1}`; if (this.marks[n]) continue;
      const a = i * 2.4 + 0.6, p = this.open(cx + Math.cos(a) * rx, cz + Math.sin(a) * rz);
      this.mark(n, p.x, p.z);
    }
    if (!this.marks.start) { const p = this.open(cx, Math.min(b.z1 - 1, cz + 8)); this.mark('start', p.x, p.z, yawTo(p.x, p.z, cx, cz)); }
    if (!this.marks.end) { const p = this.open(cx, Math.max(b.z0 + 1, cz - 16)); this.mark('end', p.x, p.z); }
    if (!this.marks.far) { const p = this.open(cx, Math.max(b.z0 + 1, cz - 18)); this.mark('far', p.x, p.z); }
    // Proctors hang in the air unless a set gives them somewhere to stand
    if (!this.marks.top) { const p = this.open(cx - 2, cz - 6); this.mark('top', p.x, p.z, 0, this.floorAt(p.x, p.z) + (this.indoor ? 1.2 : 4)); this.marks.top.air = true; }
    if (!this.marks.top2) { const p = this.open(cx + 2.5, cz - 6.5); this.mark('top2', p.x, p.z, 0, this.floorAt(p.x, p.z) + (this.indoor ? 1.2 : 4)); this.marks.top2.air = true; }
    if (!this.arena) { const r = Math.max(3, Math.min(14, (b.x1 - b.x0) / 2 - 1, (b.z1 - b.z0) / 2 - 1)); this.arena = { x: clamp(cx, b.x0 + r, b.x1 - r), z: clamp(cz, b.z0 + r, b.z1 - r), r }; }
    for (const m of Object.values(this.marks)) if (m.y === undefined) m.y = this.floorAt(m.x, m.z);
    return this;
  }
  // Nearest walkable point.
  open(x, z) {
    const b = this.bounds, p = { x: clamp(x, b.x0 + 1, b.x1 - 1), z: clamp(z, b.z0 + 1, b.z1 - 1) };
    for (let i = 0; i < 4; i++) this.collide(p, 0.8);
    return p;
  }
  floorAt(x, z) {
    let y = this.height(x, z);
    for (const f of this.floors) if (x > f[0] && z > f[1] && x < f[2] && z < f[3]) y = Math.max(y, f[4]);
    return y;
  }
  collide(p, r = 0.35) {
    let hit = false;
    for (const s of this.solids) {
      const dx = p.x - s.x, dz = p.z - s.z;
      if (s.r !== undefined) {
        const d = Math.hypot(dx, dz), m = s.r + r;
        if (d < m) { const k = d > 1e-4 ? m / d : 0; p.x = s.x + (k ? dx * k : m); p.z = s.z + dz * k; hit = true; }
      } else {
        if (Math.abs(dx) > s.hw + s.hd + r || Math.abs(dz) > s.hw + s.hd + r) continue;
        // into the box frame (rotation about y)
        let lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c;
        const qx = clamp(lx, -s.hw, s.hw), qz = clamp(lz, -s.hd, s.hd), ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
        if (d >= r) continue;
        if (d > 1e-5) { lx = qx + ex / d * r; lz = qz + ez / d * r; }
        else if (s.hw - Math.abs(lx) < s.hd - Math.abs(lz)) lx = Math.sign(lx || 1) * (s.hw + r);
        else lz = Math.sign(lz || 1) * (s.hd + r);
        p.x = s.x + lx * s.c + lz * s.s; p.z = s.z - lx * s.s + lz * s.c; hit = true;
      }
    }
    return hit;
  }
  // A walkable route on a coarse grid, as a list of waypoints.
  route(ax, az, bx, bz) {
    const b = this.bounds, c = this.indoor ? 0.4 : 1;
    if (!this.grid) {
      const W = Math.ceil((b.x1 - b.x0) / c) + 1, H = Math.ceil((b.z1 - b.z0) / c) + 1, G = new Uint8Array(W * H);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const p = { x: b.x0 + i * c, z: b.z0 + j * c }; G[j * W + i] = this.collide(p, 0.45) ? 1 : 0; }
      this.grid = { W, H, G };
    }
    const { W, H, G } = this.grid, cell = (x, z) => clamp(Math.round((z - b.z0) / c), 0, H - 1) * W + clamp(Math.round((x - b.x0) / c), 0, W - 1);
    const s = cell(ax, az), e = cell(bx, bz), prev = new Int32Array(W * H).fill(-1), q = [s]; prev[s] = s;
    let best = s, bd = Infinity; const ex = e % W, ez = (e / W) | 0;
    for (let h = 0; h < q.length; h++) {
      const k = q[h], i = k % W, j = (k / W) | 0, d = (i - ex) ** 2 + (j - ez) ** 2;
      if (d < bd) { bd = d; best = k; } if (k === e) break;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ni = i + di, nj = j + dj, n = nj * W + ni;
        if (ni < 0 || nj < 0 || ni >= W || nj >= H || prev[n] >= 0) continue;
        if (G[n] && !(Math.abs(ni - (s % W)) <= 1 && Math.abs(nj - ((s / W) | 0)) <= 1)) continue;
        if (di && dj && (G[j * W + ni] || G[nj * W + i])) continue;
        prev[n] = k; q.push(n);
      }
    }
    const out = [{ x: bx, z: bz }];
    for (let k = best, n = 0; k !== s; k = prev[k], n++) if (n % 2 === 0) out.push({ x: b.x0 + (k % W) * c, z: b.z0 + ((k / W) | 0) * c });
    return out.reverse();
  }
  blocked(ax, az, bx, bz) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5);
    for (let i = 1; i < n; i++) {
      const x = lerp(ax, bx, i / n), z = lerp(az, bz, i / n);
      for (const s of this.solids) {
        if (s.r !== undefined ? s.r < 0.9 : Math.min(s.hw, s.hd) < 0.3) continue;
        const dx = x - s.x, dz = z - s.z;
        if (s.r !== undefined) { if (dx * dx + dz * dz < s.r * s.r) return true; }
        else if (Math.abs(dx * s.c - dz * s.s) < s.hw && Math.abs(dx * s.s + dz * s.c) < s.hd) return true;
      }
    }
    return false;
  }
}

// ---------------------------------------------------------------- relief
export const RELIEF = { n: 0, maps: {} };
export function setRelief(pk) {
  RELIEF.n = pk.meta.n;
  for (const [k, ref] of Object.entries(pk.meta.maps)) {
    const d = pk.i16(ref), n = RELIEF.n, h = new Float32Array(n * n);
    for (let j = 0; j < n; j++) { let v = 0; for (let i = 0; i < n; i++) { v += d[j * n + i]; h[j * n + i] = v / 4095; } }
    RELIEF.maps[k] = h;
  }
}
// Mirrored bilinear lookup, 0..1. Falls back to ridged noise before the data loads.
export function relief(name, u, v) {
  const h = RELIEF.maps[name], n = RELIEF.n;
  if (!h) { const a = 1 - Math.abs(fbm(u * 6, v * 6, 3, 5) * 2 - 1); return a * a; }
  const wrapm = t => { t = Math.abs(t) % 2; return (t > 1 ? 2 - t : t) * (n - 1.001); };
  const x = wrapm(u), y = wrapm(v), i = x | 0, j = y | 0, fx = x - i, fy = y - j, k = j * n + i;
  return lerp(lerp(h[k], h[k + 1], fx), lerp(h[k + n], h[k + n + 1], fx), fy);
}

// Rolling ground near the play area rising into real ranges beyond.
// o: { amp, freq, flat: [x, z, r], mtn, range, from, to, span, seed, base(x,z), side }
export function land(o = {}) {
  const { amp = 3, freq = 0.02, flat, mtn = 0, range = 'alps', from = 150, to = 900, span = 5000, seed = 1, base, hills = 0 } = o;
  const ox = (seed * 0.137) % 1, oz = (seed * 0.291) % 1;
  // keep ranges far enough off and low enough to read as mountains
  const F0 = o.near ? from : Math.max(from, 350), F1 = o.near ? to : Math.max(to, F0 + 1300), SP = Math.min(span, 4200), M = Math.min(mtn, 900) * 0.75;
  return (x, z) => {
    let h = amp ? (fbm(x * freq, z * freq, seed, 3) - 0.5) * 2 * amp : 0;
    if (flat) h *= smooth((Math.hypot(x - flat[0], z - flat[1]) - flat[2]) / (flat[3] || 30));
    if (o.shape) h = o.shape(x, z, h);
    const d = o.dist ? o.dist(x, z) : Math.hypot(x - (o.cx || 0), z - (o.cz || 0));
    if (hills) h += smooth((d - from * 0.5) / from) * (fbm(x * 0.006, z * 0.006, seed + 9, 4) - 0.3) * hills;
    if (mtn && d > F0) {
      const k = Math.min(1, smooth((d - F0) / (F1 - F0)) * (o.mask ? o.mask(x, z) : 1));
      if (k > 0) {
        const r = relief(range, x / SP + ox, z / SP + oz), ridge = 1 - Math.abs(fbm(x * 0.004, z * 0.004, seed + 5, 3) * 2 - 1);
        h += k * M * (0.05 + r * r * 1.1 + r * 0.35 + ridge * ridge * 0.25 * (0.3 + r));
      }
    }
    return base ? h + base(x, z) : h;
  };
}
export { noise, fbm };
