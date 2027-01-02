// Where clutter must not go. Marks floor cells and keeps volumes and sight lines for 3D tests. Pure.
import { K } from './layout.js';
import { F } from './soup.js';
import { TUNE } from './tuning.js';
import { hullDist, hullBox, hullArea, arenasOf } from './arena.js';
import { areaBox, vec, segBox, boxHit, boxDist, dist, clamp } from './util.js';

// Bits that forbid anything with height, and bits that forbid even flat litter.
export const NO_SOLID = K.ROUTE | K.WALK | K.ANCHOR | K.USE | K.FIGHT | K.LIE | K.DOOR | K.STAIR | K.COVER | K.PROP | K.KEEP | K.HARD;
export const NO_FLAT = K.LIE | K.USE | K.PROP | K.KEEP | K.HARD | K.STAIR;
// Low things tucked against a wall may sit at the edge of a route.
export const NO_LOW = NO_SOLID & ~(K.ROUTE | K.WALK);

// Keep-out in any accepted form -> {box, r, c, what}
export function keepOut(k, anchors = {}) {
  if (!k) return null;
  if (typeof k === 'string') k = { at: k };
  if (Array.isArray(k) && k.length === 3) k = { at: k, r: 1 };
  if (Array.isArray(k)) { const box = areaBox(k); return box && { box, what: 'clutter' }; }
  const what = k.what || (k.decals === true ? 'all' : k.only) || 'clutter';
  const w = what === 'both' ? 'all' : what;
  if (k.path) { const pts = k.path.map(p => vec(typeof p === 'string' ? anchors[p] : p)).filter(Boolean); return pts.length > 1 ? { path: pts, r: k.r ?? k.radius ?? (k.width ? k.width / 2 : 0.8), what: w } : null; }
  const at = k.at ?? k.pos ?? k.center ?? k.anchor;
  if (at !== undefined && !k.size && !k.box && !k.min) {
    const c = vec(typeof at === 'string' ? anchors[at] : at); if (!c) return null;
    return { c, r: k.r ?? k.radius ?? 1, h: k.h ?? k.height ?? 2.5, what: w };
  }
  const box = areaBox(k); return box && { box, what: w };
}

export class Safety {
  constructor(L, o = {}) {
    this.L = L; this.T = { ...TUNE, ...(o.tune || {}) };
    this.vols = [];   // {box, flat} volumes nothing may enter
    this.cams = [];   // {a, b, len}
    this.spots = [];  // {c, r, what} 3D keep-outs
    this.k = o.clearance ?? 1;
    this.routes = [];
    this.cores = new Map();
    this.arenas = [];  // {y, hull, pad} floors kept clear for fights
  }
  addCore(x, y, z) { const k = Math.floor(x) * 65536 + Math.floor(z); let a = this.cores.get(k); if (!a) this.cores.set(k, a = []); a.push([x, y, z]); }
  core(x, y, z, r) {
    const lim = (TUNE.coreClearM + r) ** 2, R = Math.ceil(TUNE.coreClearM + r);
    for (let i = Math.floor(x) - R; i <= Math.floor(x) + R; i++) for (let j = Math.floor(z) - R; j <= Math.floor(z) + R; j++) {
      const a = this.cores.get(i * 65536 + j); if (a) for (const c of a) if (Math.abs(c[1] - y) < 1 && (c[0] - x) ** 2 + (c[2] - z) ** 2 < lim) return true;
    }
    return false;
  }
  mark(x, y, z, r, bit, tol = 1.2) {
    const L = this.L; r = Math.max(r, L.cell * 0.75);
    L.around(x, y, z, r, n => { n.k |= bit; }, tol);
  }
  markBox(b, pad, bit) {
    const L = this.L;
    if (!b.every(Number.isFinite)) return;
    const i0 = Math.max(0, Math.floor((b[0] - pad - L.x0) / L.cell)), i1 = Math.min(L.W - 1, Math.floor((b[3] + pad - L.x0) / L.cell));
    const j0 = Math.max(0, Math.floor((b[2] - pad - L.z0) / L.cell)), j1 = Math.min(L.H - 1, Math.floor((b[5] + pad - L.z0) / L.cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const c = L.cols.get(j * L.W + i); if (!c) continue;
      for (const n of c) {
        if (n.y > b[4] + 0.3 || n.y + 1.8 < b[1]) continue;
        const dx = Math.max(b[0] - n.x, 0, n.x - b[3]), dz = Math.max(b[2] - n.z, 0, n.z - b[5]);
        if (dx * dx + dz * dz <= pad * pad + 1e-9) n.k |= bit;
      }
    }
  }
  markLine(a, b, r, bit) {
    const n = Math.max(1, Math.ceil(dist(a, b) / Math.max(0.2, this.L.cell)));
    for (let i = 0; i <= n; i++) { const t = i / n; this.mark(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, r, bit); }
  }

  // Fill from everything known about play in this set.
  // src: {anchors, colliders, props:[{box,moving,kind}], trace, keepOut, emitters}
  gather(src) {
    const T = this.T, L = this.L;
    // after the fighting nobody plays here: only cameras, doors, stairs and keep-outs still count
    const after = !!src.aftermath;
    const tr = after && src.trace ? { ...src.trace, walk: [], lie: [], fight: [], arenas: [], use: [] } : src.trace;
    if (after) src = { ...src, anchors: {}, allAnchors: src.anchors, routes: false, paths: [], lanes: [], people: [], colliders: (src.colliders || []).filter(c => c.type === 'ramp') };
    // cramped rooms get tighter margins, or nothing would fit at all
    const area = L.nodes.length * L.cell * L.cell;
    const k = this.k *= src.adapt === false ? 1 : clamp(T.crampedK + (1 - T.crampedK) * (area - 40) / 260, T.crampedK, 1);
    const anchors = Object.entries(src.anchors || {}).filter(([, a]) => Array.isArray(a) && a.length >= 3);
    for (const [name, a] of anchors) {
      const door = /door|gate|entry|entrance|exit|lift|hatch/i.test(name);
      this.mark(a[0], a[1], a[2], (door ? T.doorClearM : T.anchorClearM) * k, K.ANCHOR, 1.5);
      this.spots.push({ c: [a[0], a[1], a[2]], r: 0.5 * k, h: 2, what: 'clutter', soft: true });
    }
    if (src.routes !== false) this.route(anchors.map(a => a[1]), T.routeClearM * k);
    // chase lines declared by the set itself
    for (const path of src.paths || []) {
      const pts = path.map(p => vec(p)).filter(Boolean);
      for (let i = 1; i < pts.length; i++) if (dist(pts[i - 1], pts[i]) < 60) this.markLine(pts[i - 1], pts[i], Math.max(src.wide || 0, T.routeClearM * k), K.ROUTE);
    }
    if (tr) {
      if (src.wide) for (const p of tr.walk) this.mark(p[0], p[1], p[2], src.wide, K.COVER, 1.5);
      for (const p of tr.walk) { this.mark(p[0], p[1], p[2], T.walkClearM * k, K.WALK, 1.0); this.addCore(p[0], p[1], p[2]); }
      for (const p of tr.lie) this.mark(p[0], p[1], p[2], T.lieClearM * k, K.LIE, 1.0);
      if (src.arenas !== false) {
        for (const p of tr.fight) this.mark(p[0], p[1], p[2], T.fightClearM * k, K.FIGHT, 1.5);
        // traces without outlines still yield them from the cells
        const found = tr.arenas?.length ? tr.arenas : tr.fight.length > 6 ? arenasOf(tr.fight, 6).filter(a => a.n > 6) : [];
        for (const a of found) this.arena(a);
      }
      for (const u of tr.use) { this.mark(u.pos[0], u.pos[1], u.pos[2], Math.max(u.r, T.useClearM * 0.6) * k, K.USE, 2); this.spots.push({ c: u.pos, r: 0.6 * k, h: 2.2, what: 'clutter' }); }
      for (const b of tr.props) { if ((b[3] - b[0]) * (b[5] - b[2]) > 400) continue; this.markBox(b, 0.3, K.PROP); this.vols.push({ box: b, pad: 0.15 }); }
      for (const c of tr.cams) this.camera(c.pos, c.look);
    }
    if (src.arenas) for (const a of [].concat(Array.isArray(src.arenas) && typeof src.arenas[0] === 'number' ? [src.arenas] : src.arenas)) this.keepArena(a, src.allAnchors || src.anchors);
    for (const p of src.people || []) this.mark(p[0], p[1], p[2], T.crowdClearM, K.WALK, 1.0);
    for (const l of [].concat(src.lanes || [])) {
      const a = vec(l.a || l[0]), b = vec(l.b || l[1]); if (!a || !b) continue;
      const r = (l.w ?? l[2] ?? 2) / 2 + 0.3; this.markLine(a, b, r, K.WALK);
      const n = Math.ceil(dist(a, b) / 0.5); for (let i = 0; i <= n; i++) this.addCore(a[0] + (b[0] - a[0]) * i / n, a[1], a[2] + (b[2] - a[2]) * i / n);
    }
    for (const e of src.emitters || []) {
      const p = vec(e.pos); if (!p || /motes|rain|fog|mist|dust|leaves|ash|snow|ember/.test(e.fx || '')) continue;
      this.spots.push({ c: [p[0], p[1] - 0.5, p[2]], r: 0.6, h: 1.5, what: 'clutter' });
    }
    for (const c of src.colliders || []) this.collider(c);
    // the space an object fills stays taken even where its geometry is missing or sparse
    for (const { c } of src.things || []) {
      const ex = Math.abs(c.cos) * c.hx + Math.abs(c.sin) * c.hz, ez = Math.abs(c.sin) * c.hx + Math.abs(c.cos) * c.hz;
      const square = c.type === 'box' && (Math.abs(c.cos) > 0.99 || Math.abs(c.sin) > 0.99), k2 = square ? 1 : 0.75;
      this.vols.push({ box: [c.x - ex * k2 + 0.05, c.y0 + 0.05, c.z - ez * k2 + 0.05, c.x + ex * k2 - 0.05, c.y1 + 0.3, c.z + ez * k2 - 0.05], pad: 0, what: 'clutter' });
    }
    for (const p of src.props || []) {
      if (!p.box) continue;
      const b = p.box, big = (b[3] - b[0]) * (b[5] - b[2]) > 400; if (big) continue;
      const door = /door|gate|lift|hatch|elevator/i.test(p.kind + ' ' + p.id);
      if (after && src.broken?.has(p.id)) { this.markBox(b, 0.1, K.PROP); this.vols.push({ box: b, pad: 0 }); continue; }
      const pad = (door ? T.doorClearM : p.moving ? T.movingClearM : T.propClearM) * k;
      this.markBox(b, pad, door ? K.DOOR : K.PROP);
      this.vols.push({ box: b, pad: door ? Math.max(0.4, Math.min(0.9, Math.max(b[3] - b[0], b[5] - b[2]) * 0.8)) : p.moving ? 0.3 : 0.08 });
    }
    for (const d of L.doors) this.mark(d.x, d.y, d.z, Math.max(T.doorClearM, d.w * 0.6) * k, K.DOOR);
    const stairs = L.nodes.filter(n => n.k & K.STAIR);
    const st = Math.max(1, Math.floor(stairs.length / 1500));
    for (let i = 0; i < stairs.length; i += st) this.mark(stairs[i].x, stairs[i].y, stairs[i].z, T.stairClearM * 0.7 * k, K.COVER);
    for (const z of [].concat(src.keepOut || [])) this.keep(keepOut(z, src.allAnchors || src.anchors));
    return this;
  }

  // Clear the floor a recorded fight covered, grown outward over connected floor so that it
  // reaches nearby walls and fills small rooms without passing through walls.
  arena(a) {
    const L = this.L, T = this.T, H = a.hull; if (!H?.length) return;
    const b = hullBox(H), rad = Math.sqrt(Math.max(hullArea(H), 1) / Math.PI);
    const pad = a.pad ?? clamp(T.arenaClearM[0] + rad * T.arenaClearK, T.arenaClearM[0], T.arenaClearM[1]);
    this.arenas.push({ y: a.y, hull: H, pad });
    const seen = new Map(), q = [];
    const take = (n, d) => { seen.set(n, d); n.k |= K.FIGHT; q.push(n); };
    const i0 = Math.max(0, Math.floor((b[0] - 1 - L.x0) / L.cell)), i1 = Math.min(L.W - 1, Math.floor((b[2] + 1 - L.x0) / L.cell));
    const j0 = Math.max(0, Math.floor((b[1] - 1 - L.z0) / L.cell)), j1 = Math.min(L.H - 1, Math.floor((b[3] + 1 - L.z0) / L.cell));
    const core = Math.max(0.5, L.cell);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const c = L.cols.get(j * L.W + i); if (!c) continue;
      for (const n of c) if (Math.abs(n.y - a.y) < 1.3 && hullDist(H, n.x, n.z) <= core) take(n, 0);
    }
    if (!q.length) return;
    // doorways the fight did not pass through hold it in
    const doors = L.doors.filter(d => Math.abs(d.y - a.y) < 1.3 && hullDist(H, d.x, d.z) > core);
    const door = n => doors.some(d => Math.abs(d.x - n.x) < d.w && Math.abs(d.z - n.z) < d.w && Math.hypot(d.x - n.x, d.z - n.z) < d.w * 0.6 + L.cell);
    for (let i = 0; i < q.length; i++) {
      const n = q[i], d = seen.get(n) + L.cell;
      if (d > pad * 1.5) continue;
      for (const m of n.nb) if (m && !seen.has(m) && Math.abs(m.y - a.y) < 1.3 && hullDist(H, m.x, m.z) <= pad && !door(m)) take(m, d);
    }
    // no leftover strips against walls
    const snap = Math.round(T.arenaSnapM / L.cell), edge = q.length;
    for (let i = 0; i < edge; i++) for (let e = 0; e < 4; e++) {
      let m = q[i].nb[e]; if (!m || seen.has(m)) continue;
      const run = [];
      while (m && run.length <= snap && !seen.has(m) && !door(m)) { run.push(m); if (m.k & K.OUT) { m = m.nb[e] || m; break; } m = m.nb[e]; }
      if (run.length <= snap && !(m && m.k & K.OUT)) for (const r of run) take(r, pad);
    }
    // a room the fight mostly fills is cleared whole
    const cap = T.arenaRoomM2 / (L.cell * L.cell);
    const room = q.slice(), inRoom = new Set(room); let open = false;
    for (let i = 0; i < room.length && !open; i++) {
      if (room[i].k & K.OUT) { open = true; break; }
      for (const m of room[i].nb) {
        if (!m || inRoom.has(m) || Math.abs(m.y - a.y) > 1.3 || m.k & K.STAIR || door(m)) continue;
        inRoom.add(m); room.push(m);
        if (room.length > cap) { open = true; break; }
      }
    }
    if (!open && q.length >= room.length * T.arenaRoomShare) for (const n of room) { n.k |= K.FIGHT; if (!seen.has(n)) { seen.set(n, pad); q.push(n); } }
    // pockets left between an arena and the walls around it
    const lim = 12 / (L.cell * L.cell), tried = new Set();
    for (let i = 0; i < q.length; i++) for (const s of q[i].nb) {
      if (!s || seen.has(s) || tried.has(s)) continue;
      const P = [s]; tried.add(s); let big = false;
      for (let j = 0; j < P.length && !big; j++) for (const m of P[j].nb) {
        if (!m || seen.has(m) || tried.has(m) || door(m)) continue;
        tried.add(m); P.push(m); if (P.length > lim || m.k & K.OUT) { big = true; break; }
      }
      if (!big) for (const n of P) take(n, pad);
    }
  }

  // An arena declared in the configuration, in any keep-out form.
  keepArena(a, anchors) {
    const z = keepOut(a, anchors); if (!z) return;
    const pad = (a && a.pad) || 0;
    if (z.box) { this.markBox(z.box, pad, K.FIGHT); this.arenas.push({ box: z.box, pad }); }
    else if (z.path) for (let i = 1; i < z.path.length; i++) this.markLine(z.path[i - 1], z.path[i], z.r + pad, K.FIGHT);
    else { this.mark(z.c[0], z.c[1], z.c[2], z.r + pad, K.FIGHT, Math.max(1.2, z.h)); this.arenas.push({ c: z.c, r: z.r + pad }); }
  }

  keep(z) {
    if (!z) return;
    const bit = z.what === 'decals' ? K.NODECAL : z.what === 'all' ? K.KEEP | K.NODECAL : z.what === 'solid' ? K.COVER : K.KEEP;
    if (z.box) { this.markBox(z.box, 0, bit); if (z.what !== 'solid') this.vols.push({ box: z.box, pad: 0, what: z.what }); }
    else if (z.path) for (let i = 1; i < z.path.length; i++) this.markLine(z.path[i - 1], z.path[i], z.r, bit === K.ROUTE ? K.COVER : bit);
    else { this.mark(z.c[0], z.c[1], z.c[2], z.r, bit, Math.max(1.2, z.h)); if (z.what !== 'solid') this.spots.push({ c: z.c, r: z.r, h: z.h, what: z.what }); }
  }

  collider(c) {
    const T = this.T, k = this.k, tag = c.tag || '';
    if (c.off) return;
    let pad = 0, bit = K.COVER;
    if (c.type === 'ramp') { pad = T.stairClearM; bit = K.STAIR; }
    else if (tag === 'cover') pad = T.coverClearM;
    else if (tag === 'vault' || tag === 'climb') pad = T.vaultClearM;
    else if (tag === 'wallrun') pad = 0.8;
    else if (/stair|step|ladder/i.test(tag + c.id)) { pad = T.stairClearM; bit = K.STAIR; }
    else return;
    if (c.rad > 30 && c.type !== 'ramp') return;
    pad *= k;
    const ex = Math.abs(c.cos) * c.hx + Math.abs(c.sin) * c.hz, ez = Math.abs(c.sin) * c.hx + Math.abs(c.cos) * c.hz;
    const L = this.L, R = Math.max(ex, ez) + pad;
    const i0 = Math.max(0, Math.floor((c.x - R - L.x0) / L.cell)), i1 = Math.min(L.W - 1, Math.floor((c.x + R - L.x0) / L.cell));
    const j0 = Math.max(0, Math.floor((c.z - R - L.z0) / L.cell)), j1 = Math.min(L.H - 1, Math.floor((c.z + R - L.z0) / L.cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const col = L.cols.get(j * L.W + i); if (!col) continue;
      for (const n of col) {
        if (n.y > c.y1 + 0.4 || n.y < c.y0 - 1.5) continue;
        const dx = n.x - c.x, dz = n.z - c.z;
        let d;
        if (c.type === 'cyl') d = Math.hypot(dx, dz) - c.r;
        else { const lx = Math.abs(dx * c.cos - dz * c.sin) - c.hx, lz = Math.abs(dx * c.sin + dz * c.cos) - c.hz; d = Math.hypot(Math.max(lx, 0), Math.max(lz, 0)); }
        if (d <= pad) n.k |= c.type === 'ramp' && d > 0.05 ? K.COVER : bit;
      }
    }
    if (tag === 'wallrun' || tag === 'climb' || tag === 'vault') this.vols.push({ box: [c.x - ex, c.y0, c.z - ez, c.x + ex, c.y1 + (tag === 'vault' ? 1 : 0), c.z + ez], pad: 0.25, what: 'clutter', run: tag === 'wallrun' });
  }

  camera(a, b) {
    const len = dist(a, b); if (len < 0.05) return;
    const r = this.T.camClearM + this.T.sightSpreadMaxM;
    this.cams.push({ a, b, len, box: [Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.min(a[2], b[2]) - r, Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r, Math.max(a[2], b[2]) + r] });
  }

  // Walking routes: a spanning tree over the anchors, traced across the floor grid.
  route(points, r) {
    const L = this.L, nodes = [];
    for (const p of points) { const n = L.near(p[0], p[1], p[2], 1.2, 1.5); if (n && !nodes.includes(n)) nodes.push(n); }
    if (nodes.length < 2) return;
    const list = nodes.length > 48 ? nodes.filter((_, i) => i % Math.ceil(nodes.length / 48) === 0) : nodes;
    // Prim's tree gives the pairs; each pair is then walked on the grid.
    const rest = list.slice(1), pairs = [];
    const gap = (p, q) => Math.hypot(p.x - q.x, (p.y - q.y) * 3, p.z - q.z);
    const best = rest.map(n => [gap(n, list[0]), list[0]]);
    while (rest.length) {
      let bi = 0; for (let i = 1; i < rest.length; i++) if (best[i][0] < best[bi][0]) bi = i;
      const [n] = rest.splice(bi, 1), [d, from] = best.splice(bi, 1)[0];
      if (d < 80) pairs.push([from, n, d]);
      for (let i = 0; i < rest.length; i++) { const e = gap(rest[i], n); if (e < best[i][0]) best[i] = [e, n]; }
    }
    let isl = 0;
    for (const n of list) if (n.isl === undefined) { const q = [n]; n.isl = ++isl; for (let i = 0; i < q.length; i++) for (const m of q[i].nb) if (m && m.isl === undefined) { m.isl = isl; q.push(m); } }
    for (const [a, b, d] of pairs) {
      const path = a.isl === b.isl ? gridPath(L, a, b) : null;
      if (!path) {
        // separate islands, such as rooftops: keep the line of the jump clear
        if (d < 60 && Math.abs(a.y - b.y) < 12) { const p = [a.x, a.y, a.z], q = [b.x, b.y, b.z]; this.markLine(p, q, r * 1.6, K.ROUTE); this.routes.push([a, b]); }
        continue;
      }
      this.routes.push(path);
      const st = Math.max(1, Math.floor(r / L.cell / 2));
      for (let i = 0; i < path.length; i += st) { this.mark(path[i].x, path[i].y, path[i].z, r, K.ROUTE, 0.6); this.addCore(path[i].x, path[i].y, path[i].z); }
    }
  }

  // Is the floor under an oriented footprint free? Returns 0 or the offending bits.
  floor(x, y, z, yaw, hx, hz, mask = NO_SOLID) {
    const L = this.L, c = Math.cos(yaw), s = Math.sin(yaw);
    const n = Math.max(1, Math.ceil(hx * 2 / (L.cell * 0.8))), m = Math.max(1, Math.ceil(hz * 2 / (L.cell * 0.8)));
    let bits = 0;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
      const lx = -hx + 2 * hx * i / n, lz = -hz + 2 * hz * j / m;
      const px = x + lx * c + lz * s, pz = z - lx * s + lz * c;
      const node = L.find(px, y, pz, 0.5);
      if (node) bits |= node.k & mask;
    }
    return bits;
  }

  // Is a volume clear of cameras, moving things and keep-outs?
  volume(b, o = {}) {
    const T = this.T, what = o.what || 'clutter';
    for (const v of this.vols) {
      const w = v.what || 'clutter';
      if (w !== 'all' && w !== what) continue;
      if (v.run && (o.flat || o.mounted)) continue; // flush fittings do not spoil a wall run
      if (boxHit(b, v.box, v.pad)) return false;
    }
    const cx = (b[0] + b[3]) / 2, cz = (b[2] + b[5]) / 2, rad = Math.hypot(b[3] - b[0], b[5] - b[2]) / 2;
    for (const s of this.spots) {
      if (s.what !== 'all' && s.what !== what) continue;
      if (s.soft && (o.flat || o.mounted)) continue;
      if (b[1] > s.c[1] + s.h || b[4] < s.c[1] - 0.6) continue;
      const dx = Math.max(b[0] - s.c[0], 0, s.c[0] - b[3]), dz = Math.max(b[2] - s.c[2], 0, s.c[2] - b[5]);
      if (dx * dx + dz * dz < s.r * s.r) return false;
    }
    if (what === 'clutter' && !o.flat && o.cams !== false) {
      for (const c of this.cams) {
        if (!boxHit(b, c.box)) continue;
        if (boxDist(c.a, b) < T.camClearM * this.k) return false;
        // clearance grows along the sight line
        const t = clamp(((cx - c.a[0]) * (c.b[0] - c.a[0]) + ((b[1] + b[4]) / 2 - c.a[1]) * (c.b[1] - c.a[1]) + (cz - c.a[2]) * (c.b[2] - c.a[2])) / (c.len * c.len));
        const r = (T.sightClearM + Math.min(T.sightSpreadMaxM, t * c.len * T.sightSpread)) * this.k * (o.mounted ? 0.6 : 1);
        if (segBox(c.a, c.b, b, Math.min(r, 0.2 + rad + 0.5))) return false;
      }
    }
    return true;
  }
}

// A* over the floor grid, preferring the middle of passages.
export function gridPath(L, a, b, limit = 20000) {
  const g = new Map([[a, 0]]), from = new Map(), heap = [[0, a]];
  const h = n => Math.hypot(n.x - b.x, n.z - b.z) + Math.abs(n.y - b.y);
  const push = e => { heap.push(e); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let m = i; const l = 2 * i + 1, r = l + 1; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  let n = 0; const done = new Set();
  while (heap.length && n++ < limit) {
    const [, c] = pop();
    if (c === b) { const out = []; for (let p = b; p; p = from.get(p)) out.push(p); return out.reverse(); }
    if (done.has(c)) continue; done.add(c);
    const gc = g.get(c);
    for (const m of c.nb) {
      if (!m || done.has(m)) continue;
      const cost = gc + L.cell * (1 + Math.max(0, 1.2 - m.clear) * 2);
      if (cost < (g.get(m) ?? Infinity)) { g.set(m, cost); from.set(m, c); push([cost + h(m) * 1.2, m]); }
    }
  }
  return null;
}

// What a collider stands for when it is an object in the set rather than part of the building.
// 'vehicle' for car, van and lorry shapes in metal, 'cover' for low cover and things to vault.
export function thingOf(c) {
  if (c.off || c.type === 'ramp' || c.src?.clip || c.walk === false) return null;
  const a = Math.min(c.hx, c.hz) * 2, b = Math.max(c.hx, c.hz) * 2, h = c.y1 - c.y0;
  if (/(^|[_-])(car|van|bus|truck|lorry|taxi|vehicle|heli)\d*($|[_-])/i.test(c.id || '') || c.tag === 'vehicle') return 'vehicle';
  if (c.type === 'box' && c.mat === 'metal' && a >= 1.5 && a <= 2.8 && b >= 3.4 && b <= 14 && b / a > 1.8 && h >= 1.1 && h <= 4.2) return 'vehicle';
  if ((c.tag === 'cover' || c.tag === 'vault') && h <= 2.6 && b <= 8 && a >= 0.25) return 'cover';
  return null;
}

// Geometry merged into the set's static mesh is told apart by the colliders around it. Nothing is
// put on top of such objects, their sides are not walls, and vehicles take no decals.
export function markThings(soup, colliders) {
  const P = soup.P, out = [];
  for (const c of colliders || []) {
    const kind = thingOf(c); if (!kind) continue;
    out.push({ c, kind });
    const pad = kind === 'vehicle' ? 0.3 : 0.15, up = kind === 'vehicle' ? 0.6 : 1.5, R = c.rad + pad;
    soup.each(c.x - R, c.y0, c.z - R, c.x + R, c.y1 + up, c.z + R, t => {
      const o = t * 9;
      if (Math.max(P[o + 1], P[o + 4], P[o + 7]) < c.y0 + 0.08) return; // the ground beneath
      for (let k = 0; k < 9; k += 3) {
        const x = P[o + k] - c.x, y = P[o + k + 1], z = P[o + k + 2] - c.z;
        if (y < c.y0 - 0.3 || y > c.y1 + up) return;
        if (c.type === 'cyl' ? Math.hypot(x, z) > c.r + pad : Math.abs(x * c.cos - z * c.sin) > c.hx + pad || Math.abs(x * c.sin + z * c.cos) > c.hz + pad) return;
      }
      soup.flags[t] = (soup.flags[t] | F.THING | F.NOSTAND) & (kind === 'vehicle' ? ~F.DECAL : ~0);
    }, F.SOLID);
  }
  return out;
}
