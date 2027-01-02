// Seeded placement of clutter and decals over an analysed layout. Pure: produces lists of
// placements that index.js turns into meshes.
import { F } from './soup.js';
import { K } from './layout.js';
import { NO_SOLID, NO_FLAT, NO_LOW } from './safety.js';
import { TUNE } from './tuning.js';
import { PROPS, DECALS, propIds, decalIds, parseMix } from './catalog.js';
import { suits } from './surface.js';
import { frame, project, snap, quad } from './project.js';
import { MeshBuilder, catenary, spline } from './mesh.js';
import { rng, clamp, lerp, TAU, trs, xbox, xform, noise2, hash, dist, madd, sub, norm, cross, dot, add, mul, vec, toSrgb, areaBox } from './util.js';

const BLOCK = F.SOLID | F.HIDDEN;
const WORDED = /text|stencil|sign|poster|flyer|notice|memo|tag|graffiti|bills|arrow|plate|spraymark|roadbox/;
const SKIP = {};
// Faces of furniture, speakers and machinery standing free in a room take no fittings or posters.
const furniture = w => w.gear || w.block && /generic|metal|painted|plastic|wood|trim/.test(w.kind) && w.len < 3;
const COMMON = /bag|box|crate|drum|pallet|rubble|brick|cinder|rock|case|greeble|socket|bollard|cone|ac_unit|vent_stack|roof_vent|sandbag|plank|debris|scrap|granite/;
const ROUND = /bag|drum|bin|can|bucket|plant|tyre|spool|coil|stool|bollard|hydrant|rubble|pot|basket|umbrella|cylinder|vent|granite/;

// Resolve a mix into weighted concrete entries.
export function resolveMix(mix, ids, avoid) {
  const out = [];
  for (const e of parseMix(mix)) {
    if (!(e.w > 0)) continue;
    const l = ids(e.name).filter(id => !avoid || !avoid(id));
    for (const id of l) out.push({ ...e, id, w: e.w / l.length });
  }
  return out;
}

export class Placer {
  // o: {L, safety, level, seed, cfg}
  constructor(o) {
    this.L = o.L; this.soup = o.L.soup; this.safe = o.safety; this.lv = o.level; this.cfg = o.cfg || {};
    this.seed = hash(o.seed ?? 1);
    this.props = []; this.decals = [];
    this.tris = 0; this.budget = o.budget ?? this.lv.tris; this.maxDecals = o.maxDecals ?? this.lv.decals;
    this.occ = []; this.occGrid = new Map(); this.marks = [];
    this.counts = {};
    this.why = {};
    this.dtris = 0; this.dtriCap = this.lv.dtris || 1e9;
    const av = [].concat(this.cfg.avoid || []);
    const avP = new Set(av.flatMap(a => [...propIds(a), ...propIds('#' + a)])), avD = new Set(av.flatMap(a => decalIds(a)));
    this.avoidP = av.length ? id => avP.has(id) : null; this.avoidD = av.length ? id => avD.has(id) : null;
    this.wet = o.wet || 0;
  }
  no(why) { this.why[why] = (this.why[why] || 0) + 1; return null; }

  // ------------------------------------------------------------ occupancy
  occupy(x, z, yaw, hx, hz, y0, y1, soft = false) {
    const r = Math.hypot(hx, hz), o = { x, z, c: Math.cos(yaw), s: Math.sin(yaw), hx, hz, y0, y1, r, soft };
    this.occ.push(o);
    for (let i = Math.floor((x - r) / 2); i <= Math.floor((x + r) / 2); i++) for (let j = Math.floor((z - r) / 2); j <= Math.floor((z + r) / 2); j++) {
      const k = i * 65536 + j; let a = this.occGrid.get(k); if (!a) this.occGrid.set(k, a = []); a.push(o);
    }
    return o;
  }
  hits(x, z, yaw, hx, hz, y0, y1, pad = 0, soft = false) {
    const r = Math.hypot(hx, hz) + pad, c = Math.cos(yaw), s = Math.sin(yaw), seen = new Set();
    for (let i = Math.floor((x - r) / 2); i <= Math.floor((x + r) / 2); i++) for (let j = Math.floor((z - r) / 2); j <= Math.floor((z + r) / 2); j++) {
      const a = this.occGrid.get(i * 65536 + j); if (!a) continue;
      for (const o of a) {
        if (seen.has(o)) continue; seen.add(o);
        if (y1 < o.y0 || y0 > o.y1 || (o.soft && !soft)) continue;
        const dx = o.x - x, dz = o.z - z; if (dx * dx + dz * dz > (r + o.r) ** 2) continue;
        // separating axes of two oriented rectangles
        const A = [[c, -s], [s, c]], B = [[o.c, -o.s], [o.s, o.c]];
        let sep = false;
        for (const [ax, az] of [...A, ...B]) {
          const ra = (hx + pad) * Math.abs(A[0][0] * ax + A[0][1] * az) + (hz + pad) * Math.abs(A[1][0] * ax + A[1][1] * az);
          const rb = o.hx * Math.abs(B[0][0] * ax + B[0][1] * az) + o.hz * Math.abs(B[1][0] * ax + B[1][1] * az);
          if (Math.abs(dx * ax + dz * az) > ra + rb) { sep = true; break; }
        }
        if (!sep) return true;
      }
    }
    return false;
  }

  cost(p, far) { return this.useLo(p, far) ? p.lo : p.tris; }
  useLo(p, far) { return !!p.lo && this.lv.lod > 0 && (this.lv.lod >= 1 || !!far || p.tris > 1400 - this.lv.lod * 800); }
  afford(p, far) { return this.tris + this.cost(p, far) <= this.budget; }

  emit(p, m, o = {}) {
    const b = xbox(m, p.b), lo = o.lo ?? this.useLo(p, o.far);
    const size = Math.max(p.size[0], p.size[1], p.size[2]) * (o.scale || 1);
    const it = { id: p.id, p, m, box: b, lo, on: o.on || p.on, tint: o.tint || null, shade: o.shade || null, size, flat: !!o.flat, manual: !!o.manual, layer: o.layer || '', pivot: o.pivot || [m[12], m[13], m[14]], shadow: o.shadow ?? (!!p.shadow && size >= TUNE.shadowMinM), range: o.range, tag: o.tag };
    if (this.mute && !o.manual) it.mute = this.mute;
    this.tris += lo ? p.lo : p.tris;
    this.counts[p.id] = (this.counts[p.id] || 0) + 1;
    this.props.push(it);
    return it;
  }
  vary(p, r, o = {}) {
    const tints = (this.mute && p.quiet) || p.tints, tint = o.tint || (tints ? r.pick(tints) : null);
    const k = o.manual ? 1 : r.range(0.88, 1.06) * (this.dim || 1), m = p.shade || [1, 1, 1];
    return { tint, shade: o.manual ? null : [k * m[0] * r.range(0.97, 1.03), k * m[1], k * m[2] * r.range(0.97, 1.03)] };
  }

  // ------------------------------------------------------------ standing items
  // Try to stand prop p with its footprint centred at (x, z) on ground near y.
  stand(p, x, y, z, yaw, r, o = {}) {
    const sc = o.scale || 1, b = p.b;
    const hx = (b[3] - b[0]) / 2 * sc, hz = (b[5] - b[2]) / 2 * sc, h = (b[4] - b[1]) * sc;
    const flat = o.flat ?? (!!p.flat && h <= Math.max(TUNE.flatM, 0.13));
    const far = o.far || false;
    if (!this.afford(p, far)) return this.no('budget');
    const c = Math.cos(yaw), s = Math.sin(yaw);
    // ground under the footprint
    const g0 = this.soup.below(x, y + 0.3, z, 0.6);
    if (!g0) return this.no('noground');
    const fl = this.soup.flags[g0.t];
    if (fl & (F.NOSTAND | F.MOVING)) return this.no('surface');
    let lo = g0.y, hi = g0.y;
    const inset = flat ? 0.6 : 0.85;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const lx = u * hx * inset, lz = v * hz * inset, px = x + lx * c + lz * s, pz = z - lx * s + lz * c;
      const g = this.soup.below(px, g0.y + 0.12, pz, 0.3);
      if (!g) return this.no('overhang');
      if (this.soup.flags[g.t] & (F.NOSTAND | F.MOVING)) return this.no('surface');
      lo = Math.min(lo, g.y); hi = Math.max(hi, g.y);
    }
    if (hi - lo > (flat ? 0.04 : o.tol ?? 0.05)) return this.no('uneven');
    const gy = flat ? hi : lo + (hi - lo) * 0.3;
    if (!o.top) {
      const low = !flat && o.front && (h <= TUNE.lowM || (Math.min(hx, hz) < 0.13 && h < 1.2));
      const mask = flat ? (h <= TUNE.flatM ? NO_FLAT : NO_FLAT | K.ANCHOR | K.FIGHT | K.DOOR) : (low ? NO_LOW : NO_SOLID) | (o.mask || 0);
      const pad = flat || low ? 0 : Math.min(0.15, h * 0.1);
      if (!o.force && this.safe.floor(x, gy, z, yaw, hx + pad, hz + pad, mask)) return this.no('keepout');
      // low items still keep a body's width from the middle of a route
      if (low && !o.force && this.safe.core(x, gy, z, Math.max(hx, hz))) return this.no('keepout');
    } else if (!o.force && this.safe.floor(x, gy, z, yaw, hx, hz, K.KEEP | K.LIE | K.USE)) return this.no('keepout');
    const shrink = ROUND.test(p.id) ? 0.85 : 0.97;
    if (this.hits(x, z, yaw, hx * shrink, hz * shrink, gy, gy + h, flat ? -0.02 : o.pad ?? 0.03, flat)) return this.no('occupied');
    // nothing solid inside the volume
    const lift = Math.min(0.06, h * 0.5) + (hi - lo);
    if (h > 0.03) {
      const hh = Math.max(0.01, (h - lift) / 2);
      if (this.soup.overlaps(x, gy + lift + hh, z, c, -s, hx * 0.92, hh, hz * 0.92, BLOCK)) return this.no('blocked');
    }
    // origin so that the footprint centre lands on (x, z)
    const ox = (b[0] + b[3]) / 2 * sc, oz = (b[2] + b[5]) / 2 * sc;
    const m = trs([x - (ox * c + oz * s), gy - (flat ? -0.002 : 0.004), z - (-ox * s + oz * c)], yaw, sc);
    const box = xbox(m, b);
    if (!o.force && !this.safe.volume(box, { flat })) return this.no('volume');
    if (o.zone && !o.zone(x, gy, z)) return this.no('zone');
    // keep a way past
    if (!flat && !o.top && !o.force && h > 0.2 && o.front) {
      const need = Math.min(TUNE.passageM, 0.8 + h * 0.4) * (this.cfg.passage ?? 1) * Math.max(0.75, Math.min(1, this.safe.k));
      const fx = o.front[0], fz = o.front[1], d0 = Math.abs(fx * c - fz * s) * hx + Math.abs(fx * s + fz * c) * hz;
      if (this.soup.ray(x + fx * d0, gy + 0.6, z + fz * d0, fx, 0, fz, need, F.SOLID)) return this.no('passage');
      if (this.hits(x + fx * (d0 + need / 2), z + fz * (d0 + need / 2), Math.atan2(fx, fz), Math.min(hx, 0.3), need / 2 - 0.05, gy + 0.2, gy + 1.5)) return this.no('passage');
      const beyond = this.L.find(x + fx * (d0 + need * 0.8), gy, z + fz * (d0 + need * 0.8), 0.4);
      if (!beyond && need > 0.5) return this.no('passage');
    }
    this.occupy(x, z, yaw, hx * shrink, hz * shrink, gy, gy + Math.max(h, 0.05), flat);
    const it = this.emit(p, m, { ...this.vary(p, r, o), scale: sc, flat, far, layer: o.layer, on: o.top ? 'top' : 'floor', pivot: [x, gy, z] });
    if (!flat && h > 0.12 && this.lv.contact && this.cfg.contact !== false) this.contact(it, x, gy, z, yaw, hx, hz, h);
    return it;
  }
  contact(it, x, y, z, yaw, hx, hz, h) {
    const round = ROUND.test(it.id) && Math.abs(hx - hz) < Math.max(hx, hz) * 0.35;
    const d = DECALS[round ? 'contact' : 'contact_box']; if (!d) return;
    const grow = round ? 1.7 : 1.45, extra = Math.min(0.25, 0.06 + h * 0.12);
    const fr = frame([0, 1, 0], { yaw });
    const mesh = project(this.soup, [x, y, z], fr, hx * 2 * grow + extra, hz * 2 * grow + extra, { depth: 0.05, maxTris: 24 });
    if (!mesh) return;
    this.dtris += mesh.pos.length / 9;
    const dc = { d, mesh, t: fr.t, hand: 1, c: [x, y, z], n: fr.n, w: hx * 2 * grow, h: hz * 2 * grow, opacity: TUNE.contactOpacity * clamp(0.5 + h, 0.6, 1), base: mesh.surf.albedo, sink: 0, owner: it, layer: -1, size: Math.max(hx, hz) * 2 };
    it.contact = dc; this.decals.push(dc);
  }

  // ------------------------------------------------------------ wall items
  mount(p, w, u, h, r, o = {}) {
    const sc = o.scale || 1, b = p.b;
    if (!this.afford(p, o.far)) return this.no('budget');
    const x0 = b[0] * sc, x1 = b[3] * sc, y0 = b[1] * sc, y1 = b[4] * sc, dep = b[5] * sc;
    if (u + x0 < 0.05 || u + x1 > w.len - 0.05) return this.no('wallend');
    if (h + y0 < 0.02) return this.no('low');
    if (p.not && p.not.includes(w.kind)) return this.no('unfit');
    // the wall must be there behind the whole item
    let front = -Infinity, back = Infinity;
    const pts = [[0.5, 0.5], [0.08, 0.1], [0.92, 0.1], [0.08, 0.9], [0.92, 0.9], [0.5, 0.1], [0.5, 0.9]];
    const slack = o.slack ?? 0.05;
    for (const [a, c] of pts) {
      const hit = w.hit(u + lerp(x0, x1, a), h + lerp(y0, y1, c), 0.25);
      if (!hit) return this.no('nowall');
      if (hit.flags & (F.GLASS | F.GLOW | F.MOVING | F.SOFT | F.NOSTAND) || hit.s.kind === 'facade' || hit.s.kind === 'grate') return this.no('wallsurf');
      if (hit.n[0] * w.nx + hit.n[2] * w.nz < 0.9) return this.no('nowall');
      if (p.not && p.not.includes(hit.s.kind)) return this.no('unfit');
      front = Math.max(front, 0.4 - hit.d); back = Math.min(back, 0.4 - hit.d);
      if (front - back > slack) return this.no('nowall');
    }
    front = back + (front - back) * 0.6;
    const cu = u + (x0 + x1) / 2, ch = h + (y0 + y1) / 2, hw = (x1 - x0) / 2, hh = (y1 - y0) / 2;
    const ctr = w.at(cu, front, ch);
    if (o.zone && !o.zone(ctr[0], ctr[1], ctr[2])) return this.no('zone');
    // clear space in front, and no authored marks behind
    const mid = w.at(cu, front + 0.03 + dep / 2 + 0.02, ch);
    if (this.soup.overlaps(mid[0], mid[1], mid[2], w.tx, w.tz, hw, hh, dep / 2 + 0.02, BLOCK)) return this.no('blocked');
    if (this.soup.overlaps(ctr[0], ctr[1], ctr[2], w.tx, w.tz, hw + 0.15, hh + 0.15, 0.12, F.MARK)) return this.no('marked');
    const node = this.L.near(ctr[0] + w.nx * 0.4, w.y, ctr[2] + w.nz * 0.4, 0.8);
    if (node && node.k & (K.KEEP | K.DOOR) && h + y0 < 2.2) return this.no('keepout');
    if (node && dep > 0.2 && h + y0 < 1.9 && node.k & (K.WALK | K.ROUTE | K.ANCHOR | K.USE | K.FIGHT | K.COVER)) return this.no('keepout');
    if (node && dep > TUNE.arenaProudM && h + y0 < 2.2 && node.k & K.FIGHT) return this.no('keepout');
    if (node && node.ceil < w.y + h + y1 + 0.03) return this.no('ceiling');
    const oc = w.at(cu, front + dep / 2, ch);
    if (this.hits(oc[0], oc[2], w.yaw, hw, dep / 2 + 0.02, w.y + h + y0 - 0.1, w.y + h + y1 + 0.1, o.pad ?? 0.25)) return this.no('occupied');
    if (this.markNear(ctr, Math.max(hw, hh), true)) return this.no('marked');
    const m = trs(w.at(u, front + 0.002, h), w.yaw, sc);
    const box = xbox(m, b);
    if (!this.safe.volume(box, { mounted: dep < 0.15, flat: dep < 0.04 })) return this.no('volume');
    this.occupy(oc[0], oc[2], w.yaw, hw, dep / 2 + 0.02, w.y + h + y0, w.y + h + y1);
    const it = this.emit(p, m, { ...this.vary(p, r, o), scale: sc, layer: 'wall', on: 'wall', far: o.far, pivot: ctr });
    it.wall = w; it.u = cu; it.off = front; it.bottom = h + y0; it.hw = hw;
    return it;
  }

  // ------------------------------------------------------------ ceiling items
  hang(p, x, z, node, yaw, r, o = {}) {
    if (!this.afford(p, o.far)) return this.no('budget');
    const b = p.b, hx = (b[3] - b[0]) / 2, hz = (b[5] - b[2]) / 2, drop = -b[1];
    const up = this.soup.above(x, node.y + 1.8, z, 10);
    if (!up) return this.no('noceil');
    let cy = up.y;
    const fl = this.soup.flags[up.t], tol = o.slack ? 0.2 : 0.04;
    if (fl & (F.GLASS | F.GLOW | F.MOVING | F.SOFT) || Math.abs(this.soup.N[up.t * 3 + 1]) < (o.slack ? 0.8 : 0.95)) return this.no('ceilsurf');
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const lx = u * hx * 0.9, lz = v * hz * 0.9, q = this.soup.above(x + lx * c + lz * s, node.y + 1.8, z - lx * s + lz * c, 10);
      if (!q || Math.abs(q.y - up.y) > tol || this.soup.flags[q.t] & (F.GLASS | F.GLOW | F.MOVING)) return this.no('ceiluneven');
      if (o.slack) cy = Math.max(cy, q.y);
    }
    if (cy - drop - node.y < (o.clear ?? TUNE.ceilClearM)) return this.no('lowceil');
    // straight lengths of pipe and duct must run into something at both ends
    if (Math.max(hx, hz) > 1.2) {
      const ax = hz > hx ? [s, c] : [c, -s], L2 = Math.max(hx, hz);
      for (const sg of [1, -1]) if (!this.soup.ray(x, cy - drop * 0.6, z, ax[0] * sg, 0, ax[1] * sg, L2 + 0.15)) return this.no('openend');
    }
    if (this.hits(x, z, yaw, hx, hz, cy - drop, cy, 0.3)) return this.no('occupied');
    const skipTop = o.slack ? Math.min(drop * 0.6, 0.25) : 0.03;
    if (this.soup.overlaps(x, cy - skipTop - (drop - skipTop) / 2, z, c, -s, hx, Math.max(0.01, (drop - skipTop) / 2), hz, BLOCK)) return this.no('blocked');
    if (o.zone && !o.zone(x, cy, z)) return this.no('zone');
    const ox = (b[0] + b[3]) / 2, oz = (b[2] + b[5]) / 2;
    const m = trs([x - (ox * c + oz * s), cy, z - (-ox * s + oz * c)], yaw, 1);
    if (!this.safe.volume(xbox(m, b), { mounted: true })) return this.no('volume');
    this.occupy(x, z, yaw, hx, hz, cy - drop, cy);
    return this.emit(p, m, { ...this.vary(p, r, o), layer: 'ceil', on: 'ceil', far: o.far, pivot: [x, cy, z] });
  }

  // ------------------------------------------------------------ decals
  markNear(c, r, hard) {
    for (const m of this.marks) {
      if (!hard && !m.hard) continue;
      const lim = (hard && m.hard ? 1 : 0.6) * (r + m.r) * 0.8;
      if (Math.abs(m.c[0] - c[0]) < lim && Math.abs(m.c[1] - c[1]) < lim && Math.abs(m.c[2] - c[2]) < lim && dist(m.c, c) < lim) return true;
    }
    return false;
  }
  get decalCount() { return this.marks.length; }
  full() { return this.marks.length >= this.maxDecals || this.dtris >= this.dtriCap; }

  // Place decal d centred at c. o: {n, up, yaw, rot, scale, w, h, opacity, tint, flip, anchor, manual, depth}
  decal(d, c, r, o = {}) {
    if (!o.manual && this.full()) return this.no('dbudget');
    const sc = (o.scale || 1) * (o.manual || this.damage ? 1 : d.scale || 1);
    let w = o.w || d.size[0] * sc, h = o.h || (o.w ? o.w * d.size[1] / d.size[0] : d.size[1] * sc);
    const fr = frame(o.n || [0, 1, 0], o);
    const anchor = o.anchor === undefined ? (o.manual ? null : d.anchor) : o.anchor;
    let ctr = c;
    if (anchor === 'top') ctr = madd(c, fr.b, -h / 2); else if (anchor === 'bottom') ctr = madd(c, fr.b, h / 2);
    const hard = (d.hard || 0) >= 0.7, rad = Math.max(w, h) / 2;
    if (!o.manual) {
      if (o.zone && !o.zone(ctr[0], ctr[1], ctr[2])) return this.no('zone');
      if (this.markNear(ctr, Math.min(w, h) * 0.5 + rad * 0.3, hard)) return this.no('doverlap');
      if (!hard && this.marks.some(m => m.g === d.group && dist(m.c, ctr) < (m.r + rad) * 0.7)) return this.no('doverlap');
      if (d.gap && !this.damage && this.marks.some(m => (m.id === d.id ? dist(m.c, ctr) < d.gap : m.g === d.group && d.gap >= 8 && dist(m.c, ctr) < d.gap * 0.4))) return this.no('drepeat');
      const ext = [0, 1, 2].map(k => Math.abs(fr.t[k]) * w / 2 + Math.abs(fr.b[k]) * h / 2 + 0.02);
      if (!this.safe.volume([ctr[0] - ext[0], ctr[1] - ext[1], ctr[2] - ext[2], ctr[0] + ext[0], ctr[1] + ext[1], ctr[2] + ext[2]], { what: 'decals' })) return this.no('dkeep');
      if (hard && fr.n[1] > 0.7 && this.hits(ctr[0], ctr[2], Math.atan2(fr.b[0], fr.b[2]), w / 2, h / 2, ctr[1], ctr[1] + 0.5)) return this.no('dunder');
      if (hard && Math.abs(fr.n[1]) < 0.5 && this.hits(ctr[0] + fr.n[0] * 0.05, ctr[2] + fr.n[2] * 0.05, Math.atan2(fr.n[0], fr.n[2]), w / 2, 0.1, ctr[1] - h / 2, ctr[1] + h / 2, 0.05)) return this.no('dunder');
    }
    const flip = o.flip ?? (!o.manual && !hard && !d.strip && !WORDED.test(d.group) && r() < 0.5);
    const depth = o.depth ?? (hard ? 0.04 : clamp(rad * 0.15, 0.05, TUNE.decalDepthM));
    const accept = o.manual ? null : s => suits(d.group, s.kind, this.damage) && !(hard && s.relief > TUNE.pomHardMaxM);
    let mesh = project(this.soup, ctr, fr, w, h, { depth, flip, accept, facing: hard ? 0.9 : TUNE.decalMinFacing, soft: !hard, lift: TUNE.decalLiftM + (d.layer || 0) * 0.0004, maxTris: o.manual ? 600 : d.mode === 'stain' && !d.relief ? TUNE.decalMaxTris * 0.6 : TUNE.decalMaxTris });
    if (!mesh) return this.no('dsurf');
    if (!o.manual) {
      const need = hard ? Math.max(0.9, d.hard * 0.97) : o.cover ?? 0.45;
      if (mesh.cover < need) return this.no('dcover');
      if (mesh.marked > (hard ? 0.02 : 0.15)) return this.no('dmarked');
      if (mesh.blocked > (hard ? 0.03 : 0.3)) return this.no('dblocked');
      if (hard && mesh.spread > 0.015) return this.no('duneven');
      if (hard && mesh.share < 0.9) return this.no('dmixed');
    }
    const s = mesh.surf;
    let tint = o.tint;
    if (!tint && d.tint && s) tint = s.albedo.map(v => toSrgb(clamp(v * 1.15 / 0.18, 0.15, 1)));
    if (!tint && !o.manual && d.tone) tint = d.tone;
    if (!tint && !o.manual && this.tone?.[d.group]) tint = this.tone[d.group];
    const relief = s?.relief || 0;
    // soft marks follow the mean depth of the relief; rigid plates and paper rest near its top
    const sink = relief > 0.003 ? relief * TUNE.pomSink * (hard ? 0.5 : 1) : 0;
    const dc = { d, mesh, t: fr.t, hand: flip ? -1 : 1, c: ctr, n: fr.n, w, h, tint, opacity: clamp((o.opacity ?? 1) * (d.op ?? 1) * (o.manual ? 1 : this.damage ? 1 : d.auto ?? 1)), base: s ? s.albedo : [0.2, 0.2, 0.2], sink, relief, layer: o.layer ?? d.layer ?? (d.mode === 'over' ? 1 : 0), size: Math.max(w, h), manual: !!o.manual, tag: o.tag, kind: s?.kind };
    if (o.gloss !== undefined) dc.gloss = o.gloss;
    if (this.mute && !o.manual && !o.tint && d.mode === 'over') dc.mute = Math.min(this.mute, d.mute ?? 1);
    this.decals.push(dc); this.dtris += mesh.pos.length / 9;
    this.marks.push({ c: ctr, r: Math.min(w, h) * 0.5 + rad * 0.3, hard, g: d.group, id: d.id });
    return dc;
  }

  // ------------------------------------------------------------ a whole zone
  // theme: resolved recipe. zone(x,y,z) -> bool. k: {clutter, decals}
  dress(theme, k, zone, key = 'main') {
    const L = this.L, R = n => rng(this.seed ^ hash(key + ':' + n));
    const inZ = zone || (() => true);
    const nodes = zone ? L.nodes.filter(n => zone(n.x, n.y, n.z)) : L.nodes;
    if (!nodes.length) return;
    const area = nodes.length * L.cell * L.cell;
    // large areas get proportionally less, so the budget spreads
    const eff = area > 600 ? 600 + (area - 600) * 0.35 : area;
    const walls = zone ? L.walls.filter(w => { const m = w.nodes[w.nodes.length >> 1]; return inZ(m.x, m.y, m.z) || inZ(w.nodes[0].x, w.nodes[0].y, w.nodes[0].z) || inZ(w.nodes[w.nodes.length - 1].x, w.y, w.nodes[w.nodes.length - 1].z); }) : L.walls;
    const wallLen = walls.reduce((s, w) => s + w.len, 0), wEff = wallLen > 150 ? 150 + (wallLen - 150) * 0.4 : wallLen;
    const Z = { theme, nodes, area: eff, walls, wallLen: wEff, zone, k, R, far: n => n && n.d * L.cell > 10 };
    // importance: nearer to play first
    Z.weight = n => 1 / (1 + (n.d * L.cell) / 8);
    Z.pickNode = (r, list = nodes, f) => {
      for (let i = 0; i < 12; i++) { const n = list[Math.floor(r() * list.length)]; if ((!f || f(n)) && r() < Z.weight(n) * 1.3) return n; }
      return null;
    };
    Z.pickWall = (r, list = walls) => (list.length ? r.weighted(list, w => w.len * Z.weight(w.nodes[0])) : null);
    Z.yaw = this.dominantYaw(walls);
    // floor given over to fights takes its share of standing clutter with it, so the rest does not crowd
    let fought = 0; for (const n of nodes) if (n.k & K.FIGHT) fought++;
    Z.room = Math.max(0.25, 1 - fought / nodes.length * 0.9);
    // on a street with pavements, things stand on the pavement
    const paved = (theme.family || theme.name) === 'street' && nodes.some(n => n.kerb && n.s.kind !== 'asphalt');
    Z.offRoad = n => !paved || n.s.kind !== 'asphalt';
    // floor around whatever shed debris
    Z.near = reach => {
      const S = this.sources || []; if (!S.length) return null;
      const key = 'near' + reach;
      return (Z[key] ||= nodes.filter(n => S.some(b => n.y < b[4] && n.y > b[1] - 1.5 && Math.hypot(Math.max(b[0] - n.x, 0, n.x - b[3]), Math.max(b[2] - n.z, 0, n.z - b[5])) < reach)));
    };
    Z.pickFor = (layer, r, list, f) => {
      const near = layer.gather && Z.near(layer.reach || 2.5);
      if (near && near.length && r() < layer.gather) { const n = r.pick(near); if (!f || f(n)) return n; }
      return Z.pickNode(r, list, f);
    };

    this.mute = clamp(this.cfg.mute ?? theme.mute ?? TUNE.mute);
    // one material serves the whole set, so a grimier part of it, such as the alley outside, is darkened here
    const main = this.cfg.recipe?.grime;
    this.dim = main !== undefined && this.cfg.grime === undefined && this.cfg.look?.grime === undefined ? 1 - clamp(((theme.grime || 0) - main) * 0.8, 0, 0.2) : 1;
    if (k.clutter > 0) {
      // share the budget so that no layer starves the rest
      const total = this.budget, start = this.tris, room = Math.max(0, total - start) * (k.share ?? 1) * (theme.budget ?? 1);
      const plan = [['corner', 0.15], ['base', 0.45], ['open', 0.65], ['kerb', 0.7], ['wall', 0.8], ['ceil', 0.86], ['runs', 0.9], ['top', 0.95], ['litter', 1]];
      const live = plan.filter(([n]) => theme[n] || (n === 'litter' && theme.kerbLitter) || (n === 'top' && theme.kitchen));
      live.forEach(([n, upto], i) => {
        this.budget = i === live.length - 1 ? start + room : start + room * Math.min(1, upto + (1 - upto) * 0.3);
        this['L_' + n](Z, theme[n], R(n));
      });
      this.budget = total;
    }
    this.damage = !!theme.damage; this.tone = theme.tone || null;
    if (k.decals > 0 && theme.decals) this.decalsFor(Z, theme.decals);
    this.damage = false; this.tone = null; this.mute = 0; this.dim = 1;
  }

  dominantYaw(walls) {
    let sx = 0, sz = 0;
    for (const w of walls) { const a = w.yaw * 4; sx += Math.cos(a) * w.len; sz += Math.sin(a) * w.len; }
    return Math.atan2(sz, sx) / 4;
  }

  capped(layer, id) {
    const max = layer.max && typeof layer.max === 'object' ? layer.max[id] : undefined;
    return max !== undefined && (this.counts[id] || 0) >= max;
  }
  choose(mix, layer, r, near) {
    let l = layer.max && typeof layer.max === 'object' ? mix.filter(e => !this.capped(layer, e.id)) : mix;
    if (!l.length) return null;
    // distinctive pieces are not repeated within sight of each other
    if (near && l.length > 2) {
      const f = l.filter(e => !this.seen(e.id, near));
      if (f.length) l = f;
    }
    return PROPS[r.weighted(l).id];
  }
  seen(id, c) {
    const p = PROPS[id];
    const gap = COMMON.test(id) ? 0 : Math.max(p.size[0], p.size[1]) > 0.7 ? TUNE.repeatGapM : TUNE.repeatGapM * 0.4;
    return gap > 0 && this.props.some(q => q.id === id && Math.abs(q.pivot[1] - c[1]) < 3 && Math.hypot(q.pivot[0] - c[0], q.pivot[2] - c[2]) < gap);
  }
  scaleFor(p, r) { return p.wall || /fixture|furniture|roof|safety/.test(p.tags) ? 1 : r.range(0.92, 1.08); }

  againstWall(p, w, u, r, Z, layer, extra = 0) {
    const sc = this.scaleFor(p, r), round = ROUND.test(p.id) && !p.wall;
    const jit = p.wall ? 0 : round ? r() * TAU : r.jit(0.12);
    const yaw = w.yaw + jit;
    const hx = p.size[0] / 2 * sc, hz = p.size[2] / 2 * sc;
    const depth = Math.abs(Math.cos(jit)) * hz + Math.abs(Math.sin(jit)) * hx, half = Math.abs(Math.cos(jit)) * hx + Math.abs(Math.sin(jit)) * hz;
    if (u - half < 0 || u + half > w.len) return this.no('wallend');
    if (p.wall && w.h < p.size[1] * 0.8) return this.no('lowwall');
    if (p.real) {
      if (w.h < 2 || furniture(w)) return this.no('lowwall');
      // the wall itself must be right behind, with nothing standing in between
      for (const du of [-half * 0.8, 0, half * 0.8]) for (const hh of [0.4, 1.3]) if (!w.hit(u + du, hh, 0.3)) return this.no('lowwall');
      const q = w.at(u, 0.1, 1.5); if (this.soup.below(q[0], q[1], q[2], 1.2)) return this.no('lowwall');
    }
    if (p.not) { const n = w.nodes[0]; if (p.not.includes(w.kind) || (p.not.includes('tile') && n.s.kind === 'tile' && /tile|check/.test(n.s.lib || n.s.name))) return this.no('unfit'); }
    const at = w.at(u, Math.max(0, w.front) + depth + TUNE.gapM + 0.02 + extra + (p.wall ? 0 : r() * 0.06));
    const n = this.L.near(at[0], w.y, at[2], 1);
    return this.stand(p, at[0], w.y, at[2], yaw, r, { scale: sc, layer, zone: Z.zone, front: [w.nx, w.nz], far: Z.far(n) });
  }

  L_corner(Z, layer, r) {
    const mix = resolveMix(layer.mix, propIds, this.avoidP); if (!mix.length) return;
    for (const C of r.shuffle(this.L.corners.slice())) {
      if (Z.zone && !Z.zone(C.x + C.dx * 0.4, C.y, C.z + C.dz * 0.4)) continue;
      if (!Z.offRoad(this.L.near(C.x + C.dx * 0.4, C.y, C.z + C.dz * 0.4, 1) || { s: {} })) continue;
      if (C.a.gear || C.b.gear) continue;
      if (/office|home|hotel/.test(Z.theme.family || '') && (C.h < 1.9 || furniture(C.a) || furniture(C.b))) continue;
      if (!r.chance(layer.rate * Z.k.clutter * Z.room)) continue;
      for (let t = 0; t < 4; t++) {
        const p = this.choose(mix, layer, r, [C.x, C.y, C.z]); if (!p) return;
        const w = r() < 0.5 ? C.a : C.b, o = w === C.a ? C.b : C.a;
        const half = p.size[0] / 2 + 0.06 + Math.max(0, o.front);
        // step away from the corner along w, into the space in front of the other wall
        const uc = C.x * w.tx + C.z * w.tz - w.u0, dir = o.nx * w.tx + o.nz * w.tz > 0 ? 1 : -1;
        const u = uc + dir * half;
        if (this.againstWall(p, w, clamp(u, half, Math.max(half, w.len - half)), r, Z, 'corner')) break;
      }
    }
  }

  L_base(Z, layer, r) {
    const mix = resolveMix(layer.mix, propIds, this.avoidP); if (!mix.length) return;
    const home = /office|home|hotel/.test(Z.theme.family || '');
    // indoors things go against real walls, not in front of cabinets and sofas
    const walls = Z.walls.filter(w => w.len > 0.6 && w.h > (home ? 1.9 : 0.5) && !w.gear && !(home && (furniture(w) || w.kind === 'cloth')) && this.L.regions[w.nodes[0].region].area > 2.5); if (!walls.length) return;
    const want = r.count(layer.rate * Z.wallLen / 10 * Z.k.clutter * Z.room);
    // candidate spots along the walls where something could stand
    const spots = [];
    for (const w of walls) for (const n of w.nodes) if (!(n.k & NO_LOW) && Z.offRoad(n)) spots.push({ w, n, u: n.x * w.tx + n.z * w.tz - w.u0, wt: Z.weight(n) * (n.k & NO_SOLID ? 0.3 : 1) });
    if (!spots.length) return;
    const len = Math.min(Z.wallLen, walls.reduce((s, w) => s + w.len, 0));
    const goal = Math.min(want, r.count(layer.rate * len / 10 * Z.k.clutter * 1.2 * Z.room));
    let got = 0, fails = 0;
    for (let t = 0; t < goal * 6 + 8 && got < goal && fails < 80; t++) {
      if (this.tris > this.budget - 40) break;
      const sp = r.weighted(spots, s => s.wt), w = sp.w;
      const p = this.choose(mix, layer, r, [sp.n.x, sp.n.y, sp.n.z]); if (!p) break;
      const half = Math.max(p.size[0], p.wall ? 0 : p.size[2] * 0.6) / 2 + 0.05;
      if (w.len < half * 2) continue;
      const u = clamp(sp.u + r.jit(this.L.cell), half, w.len - half);
      const it = this.againstWall(p, w, u, r, Z, 'base');
      if (!it) { fails++; continue; }
      fails = 0;
      got++;
      // companions gather beside it
      const more = layer.cluster ? r.count(r() * layer.cluster * 1.5) : r.chance(0.3) ? 1 : 0;
      let left = u - p.size[0] / 2, right = u + p.size[0] / 2;
      for (let i = 0; i < more && got < goal * 1.3; i++) {
        const q = r.chance(0.4) && COMMON.test(p.id) && !this.capped(layer, p.id) && !p.shadow ? p : this.choose(mix, layer, r, it.pivot); if (!q || q.size[0] > 1.6 || (q.wall && !COMMON.test(q.id))) continue;
        const dir = r.sign(), gap = r.range(0.04, 0.3), u2 = dir > 0 ? right + gap + q.size[0] / 2 : left - gap - q.size[0] / 2;
        if (this.againstWall(q, w, u2, r, Z, 'base', r() * 0.15)) { got++; if (dir > 0) right = u2 + q.size[0] / 2; else left = u2 - q.size[0] / 2; }
      }
    }
  }

  L_open(Z, layer, r) {
    const mix = resolveMix(layer.mix, propIds, this.avoidP); if (!mix.length) return;
    const want = Math.min(layer.max && typeof layer.max === 'number' ? layer.max : layer.cap ?? 40, r.count(layer.rate * Z.area / 100 * Z.k.clutter * Z.room));
    const fits = n => !(n.k & NO_SOLID) && n.clear > (layer.clear ?? 0.6) && this.L.regions[n.region].area > 12;
    let free = Z.nodes.filter(fits);
    // plant tends to stand toward the edges of a roof
    if (layer.align) { const rim = free.filter(n => n.clear < (layer.rim ?? 5)); if (rim.length > 20) free = rim; }
    if (!free.length) return;
    let got = 0;
    for (let t = 0; t < want * 8 && got < want; t++) {
      if (this.tris > this.budget - 40) break;
      const n = Z.pickFor(layer, r, free, layer.gather ? fits : null); if (!n) continue;
      const p = this.choose(mix, layer, r, [n.x, n.y, n.z]); if (!p) break;
      if (n.clear < Math.max(p.size[0], p.size[2]) * 0.5) continue;
      const yaw = layer.align ? Z.yaw + r.int(0, 3) * Math.PI / 2 : r() * TAU;
      if (this.stand(p, n.x + r.jit(0.1), n.y, n.z + r.jit(0.1), yaw, r, { layer: 'open', zone: Z.zone, pad: layer.pad ?? (layer.align ? 0.8 : 0.4), far: Z.far(n), scale: layer.scale ? r.range(layer.scale[0], layer.scale[1]) : this.scaleFor(p, r), mask: K.EDGE })) got++;
    }
  }

  kerbs(Z) { return (Z.kerbs ||= Z.nodes.filter(n => n.kerb && n.y > n.kerb.y && n.y - n.kerb.y < 0.35)); }
  L_kerb(Z, layer, r) {
    const mix = resolveMix(layer.mix, propIds, this.avoidP), ks = this.kerbs(Z); if (!mix.length || !ks.length) return;
    const want = r.count(layer.rate * Math.min(200, ks.length * this.L.cell) / 10 * Z.k.clutter);
    let got = 0;
    for (let t = 0; t < want * 8 && got < want; t++) {
      const n = Z.pickNode(r, ks); if (!n) continue;
      const p = this.choose(mix, layer, r, [n.x, n.y, n.z]); if (!p) break;
      const dx = Math.sign(n.kerb.x - n.x), dz = Math.sign(n.kerb.z - n.z);
      // find the exact edge
      let e = 0; for (; e < this.L.cell; e += 0.04) { const g = this.soup.below(n.x + dx * e, n.y + 0.1, n.z + dz * e, 0.5); if (!g || g.y < n.y - 0.05) break; }
      const back = p.size[2] / 2 + 0.3 - e;
      if (this.stand(p, n.x - dx * back, n.y, n.z - dz * back, Math.atan2(-dx, -dz) + (p.wall ? 0 : r.jit(0.1)), r, { layer: 'kerb', zone: Z.zone, pad: 1.5, front: [-dx, -dz], far: Z.far(n) })) got++;
    }
  }

  L_litter(Z, layer, r) {
    const one = (lay, list, want, edge) => {
      const mix = resolveMix(lay.mix, propIds, this.avoidP); if (!mix.length || !list.length) return;
      let got = 0;
      for (let t = 0; t < want * 3 + 4 && got < want; t++) {
        if (this.tris > this.budget - 30) break;
        const n = Z.pickFor(lay, r, list, edge ? null : n => n.clear < 1.2 || r() < (lay.spread ?? 0.25)); if (!n) continue;
        if (!edge && noise2(n.x / 5, n.z / 5, this.seed & 1023) < 0.3 && r() < 0.7) continue;
        const k = Math.max(1, r.count((lay.clump || 1) * r.range(0.5, 1.5)));
        const first = r.weighted(mix).id;
        for (let i = 0; i < k; i++) {
          const p = PROPS[i === 0 || r.chance(0.35) ? first : r.weighted(mix).id];
          const sp = i ? lay.radius || 0.5 : this.L.cell / 2;
          let x = n.x + r.gauss() * sp * 1.5, z = n.z + r.gauss() * sp * 1.5;
          if (n.wall && !edge) { const d = (x - n.wall.x) * n.wall.nx + (z - n.wall.z) * n.wall.nz, want2 = Math.max(p.size[0], p.size[2]) * 0.5 + 0.03 + r() * 0.3; x += n.wall.nx * (want2 - d); z += n.wall.nz * (want2 - d); }
          const g = this.L.find(x, n.y, z, 0.3) || n;
          if (this.stand(p, x, g.y, z, r() * TAU, r, { layer: 'litter', zone: Z.zone, scale: lay.scale ? r.range(lay.scale[0], lay.scale[1]) : r.range(0.9, 1.1), far: Z.far(n) })) got++;
        }
      }
    };
    if (Z.theme.kerbLitter) {
      const low = Z.nodes.filter(n => n.kerb && n.y < n.kerb.y);
      one({ clump: 3, ...Z.theme.kerbLitter }, low, r.count(Z.theme.kerbLitter.rate * Math.min(200, low.length * this.L.cell) / 10 * Z.k.clutter), true);
    }
    if (layer) one(layer, Z.nodes, Math.min(layer.cap || 400, r.count(layer.rate * Z.area / 100 * Z.k.clutter)), false);
  }

  L_top(Z, layer, r) {
    layer ||= { rate: 0, mix: '' };
    const mix = resolveMix(layer.mix, propIds, this.avoidP), kmix = Z.theme.kitchen ? resolveMix(Z.theme.kitchen, propIds, this.avoidP) : null;
    if (!mix.length) return;
    const cap = Math.round((layer.max || 30) * Math.min(1.5, Z.k.clutter));
    let got = 0;
    const tops = this.L.tops.filter(T => T.h > 0.4 && T.h < 1.7 && T.area < 12 && T.area > 0.08 && !/roof|asphalt|paving|ground|rock|carpet/.test(T.kind) && (!Z.zone || Z.zone(T.x, T.y, T.z)));
    for (const T of tops) {
      if (got >= cap || this.tris > this.budget - 30) break;
      const kitchen = kmix && T.h > 0.82 && T.h < 1.02 && /tile|lino|polished|stone|metal|generic|plastic/.test(T.kind) && (/tile|lino/.test(T.from.s.kind) || /tile|polished/.test(T.kind));
      const M = kitchen ? kmix : mix;
      const want = Math.min(5, r.count(layer.rate * Math.min(T.area, 3) * Z.k.clutter));
      // squared to the nearest wall
      const yaw0 = Math.round((T.yaw - Z.yaw) / (Math.PI / 2)) * (Math.PI / 2) + Z.yaw;
      for (let i = 0, t = 0; i < want && t < want * 4; t++) {
        const p = PROPS[r.weighted(M).id];
        if (Math.min(p.size[0], p.size[2]) > Math.min(T.w, T.d) + 0.02) continue;
        const [x, z] = r.pick(T.cells);
        const yaw = yaw0 + (p.wall ? 0 : r.jit(p.size[0] > 0.25 ? 0.25 : 0.8));
        if (this.stand(p, x + r.jit(T.res / 2), T.y, z + r.jit(T.res / 2), yaw, r, { top: true, flat: false, layer: 'top', tol: 0.02, pad: 0.04, zone: Z.zone })) { i++; got++; }
      }
    }
  }

  L_wall(Z, layer, r) {
    const list = (layer.list || parseMix(layer.mix).map(e => [e.name, e.w, e.h?.[0] ?? 1.3, e.h?.[1] ?? 1.8]))
      .flatMap(([name, w, a, b]) => { const ids = propIds(name).filter(id => !this.avoidP?.(id)); return ids.map(id => ({ id, w: w / ids.length, a, b })); });
    const walls = Z.walls.filter(w => w.h > 1.6 && w.len > 0.5 && w.solid > 0.5 && !furniture(w) && !/facade|glass|cloth|grate/.test(w.kind));
    if (!list.length || !walls.length) return;
    const len = Math.min(Z.wallLen, walls.reduce((s, w) => s + w.len, 0));
    const want = r.count(layer.rate * len / 10 * Z.k.clutter);
    const limit = layer.max || {};
    let got = 0;
    for (let t = 0; t < want * (Z.theme.slack ? 12 : 6) + 4 && got < want; t++) {
      if (this.tris > this.budget - 60) break;
      const w = Z.pickWall(r, walls), e = r.weighted(list), p = PROPS[e.id];
      const max = limit[e.id] ?? (/clock|ext|reel|cctv|bell|board|fuse|hooks|hatch|tank|control|breaker/.test(e.id) ? Math.max(1, Math.round(len / 40)) : /greeble|socket/.test(e.id) ? 99 : Math.max(2, Math.round(len / 18)));
      if ((this.counts[e.id] || 0) >= max) continue;
      const h = r.range(e.a, e.b);
      if (e.b < 1 && this.L.regions[w.nodes[0].region].area < 6) continue;
      if (h + p.b[4] > w.h + 0.3) continue;
      const u0 = 0.1 - p.b[0], u1 = w.len - 0.1 - p.b[3]; if (u1 < u0) continue;
      const u = r.range(u0, u1);
      if (!/greeble/.test(e.id)) { const c = w.at(u, 0, h), gap = e.id === 'socket' ? 2.5 : TUNE.repeatGapM * 0.7; if (this.props.some(q => q.id === e.id && dist(q.pivot, c) < gap)) continue; }
      if (this.mount(p, w, u, h, r, { zone: Z.zone, far: Z.far(w.nodes[0]), slack: Z.theme.slack })) got++;
    }
  }

  L_ceil(Z, layer, r) {
    const mix = resolveMix(layer.mix, propIds, this.avoidP); if (!mix.length) return;
    const list = Z.nodes.filter(n => n.ceil - n.y < 9 && n.ceil - n.y > 2.2); if (!list.length) return;
    const want = Math.min(layer.max || 24, r.count(layer.rate * Math.min(Z.area, list.length * this.L.cell ** 2) / 100 * Z.k.clutter));
    let got = 0;
    for (let t = 0; t < want * 5 && got < want; t++) {
      const n = Z.pickNode(r, list); if (!n) continue;
      const p = PROPS[r.weighted(mix).id];
      if (p.id === 'hanging_cables') { if (this.cables(n, Z, r, layer)) got++; continue; }
      const long = p.size[2] > 2;
      const yaw = Z.yaw + (long ? r.int(0, 1) * Math.PI / 2 : r() * TAU);
      if (this.hang(p, n.x, n.z, n, yaw, r, { zone: Z.zone, far: Z.far(n), slack: Z.theme.slack, clear: layer.clear })) got++;
    }
  }

  // A bundle of cables carried under the ceiling on hangers, parallel to the walls. Each end runs
  // into a wall or turns up into the slab.
  cables(node, Z, r, layer = {}) {
    const soup = this.soup, up = soup.above(node.x, node.y + 1.8, node.z, 10);
    if (!up) return this.no('noceil');
    const cy = up.y, tol = Z.theme.slack ? 0.15 : 0.06, clear = layer.clear ?? TUNE.ceilClearM;
    const room = cy - node.y - clear - tol * 0.5; if (room < 0.3) return this.no('lowceil');
    const flat = (x, z) => { const q = soup.above(x, cy - 0.4, z, 0.8); return q && Math.abs(q.y - cy) <= tol && !(soup.flags[q.t] & (F.GLOW | F.GLASS | F.MOVING | F.SOFT)); };
    if (!flat(node.x, node.z)) return this.no('ceilsurf');
    const drop = Math.min(r.range(0.1, 0.18), room * 0.4), y = cy - drop - tol * 0.5;
    const reach = (dx, dz) => {
      const hit = soup.ray(node.x, y, node.z, dx, 0, dz, 13, BLOCK);
      let d = 0; const lim = Math.min(hit ? hit.d : 13, 12.5);
      while (d + 0.4 <= lim && flat(node.x + dx * (d + 0.4), node.z + dz * (d + 0.4)) && (!Z.zone || Z.zone(node.x + dx * (d + 0.4), cy, node.z + dz * (d + 0.4)))) d += 0.4;
      const wall = !!hit && hit.d - d < 0.45 && !(hit.flags & (F.GLASS | F.MOVING | F.GLOW | F.THING));
      return { d: wall ? hit.d : d, wall };
    };
    // services mostly follow the long way of a room
    const axes = [0, 1].map(i => { const a = Z.yaw + i * Math.PI / 2, dx = Math.sin(a), dz = Math.cos(a), A = reach(-dx, -dz), B = reach(dx, dz); const len = A.d + B.d; return { a, dx, dz, A, B, len, score: Math.min(len, 12) + (A.wall && B.wall && len <= 13 ? 6 : 0) }; });
    axes.sort((p, q) => q.score - p.score);
    const X = axes[r() < 0.75 || axes[1].len < 2.5 ? 0 : 1];
    if (X.len < 2.5) return this.no('short');
    let s0 = -X.A.d, s1 = X.B.d, w0 = X.A.wall, w1 = X.B.wall; const most = w0 && w1 && X.len <= 13 ? 13 : r.range(5, 8);
    if (s1 - s0 > most) {
      if (w0 && (!w1 || r() < 0.5)) { s1 = s0 + most; w1 = false; }
      else if (w1) { s0 = s1 - most; w0 = false; }
      else { const m = clamp(0, s0 + most / 2, s1 - most / 2); s0 = m - most / 2; s1 = m + most / 2; }
    }
    const len = s1 - s0, sx = X.dz, sz = -X.dx;
    const at = (s, o = 0, h = y) => [node.x + X.dx * s + sx * o, h, node.z + X.dz * s + sz * o];
    const mid = at((s0 + s1) / 2), sag = Math.min(r.range(0.1, 0.2), (room - drop - 0.1) / 1.3);
    const extra = Math.max(0, Math.min(0.12, room - drop - sag * 1.3 - 0.06)), low = y - sag * 1.3 - extra - 0.03;
    if (this.hits(mid[0], mid[2], X.a, 0.1, len / 2, low, cy, 1.2)) return this.no('occupied');
    if (soup.overlaps(mid[0], (y + low) / 2, mid[2], sx, sz, 0.09, (y - low) / 2 + 0.03, Math.max(0.1, len / 2 - 0.15), BLOCK)) return this.no('blocked');
    const lo = this.lv.lod >= 0.5, n = lo ? 3 : r.int(4, 5);
    const h0 = s0 + (w0 ? 0.25 : 0.35), h1 = s1 - (w1 ? 0.25 : 0.35), bays = Math.max(1, Math.round((h1 - h0) / r.range(1.2, 1.7))), bay = (h1 - h0) / bays;
    const sags = Array.from({ length: bays }, () => sag * r.range(0.85, 1.1));
    const loose = r.int(0, n - 1), looseBay = r.int(0, bays - 1);
    const parts = sags.map((_, k) => { const a = at(h0 + k * bay, -0.1), b = at(h0 + (k + 1) * bay, 0.1); return [Math.min(a[0], b[0]), low, Math.min(a[2], b[2]), Math.max(a[0], b[0]), cy, Math.max(a[2], b[2])]; });
    const cols = ['#1a1a1a', '#26282b', '#1e1f21', '#2e3033', '#232a30', '#332e29'];
    const it = this.run(b => {
      for (let i = 0; i < n; i++) {
        const an = i / n * TAU, o = Math.cos(an) * 0.04, h = y + Math.sin(an) * 0.018, rad = r.range(0.01, 0.018) * (lo ? 1.3 : 1), slack = 1 + r() * 0.15;
        const P = w0 ? [at(s0 - 0.02, o, h)] : [at(s0, o * 0.8, cy + 0.02), at(s0 + 0.03, o * 0.8, cy - drop * 0.45), at(s0 + 0.14, o, h + 0.02)];
        for (let k = 0; k < bays; k++) {
          const d = sags[k] * slack + (i === loose && k === looseBay ? extra : 0), seg = lo ? 4 : 5;
          for (let j = k ? 1 : 0; j <= seg; j++) { const t = j / seg, w = 4 * t * (1 - t); P.push(at(h0 + (k + t) * bay, o * (1 + 0.4 * w), h - d * w)); }
        }
        if (w1) P.push(at(s1 + 0.02, o, h)); else P.push(at(s1 - 0.14, o, h + 0.02), at(s1 - 0.03, o * 0.8, cy - drop * 0.45), at(s1, o * 0.8, cy + 0.02));
        b.mat('rubber', cols[(i + loose) % cols.length]); b.tube(P, rad, { sides: lo ? 4 : 5, caps: false });
      }
      b.mat('steel', '#3c3e3e');
      const d = cy - y + 0.04;
      for (let k = 0; k <= bays; k++) b.with(trs(at(h0 + k * bay, 0, cy), X.a), () => {
        b.box([0, -d, 0], [0.16, 0.014, 0.03], { bevel: 0 });
        for (const o of [-0.075, 0.075]) b.box([o, -d / 2, 0], [0.012, d, 0.03], { bevel: 0 });
      });
      for (const [s, w] of [[s0, w0], [s1, w1]]) if (!w) b.cyl(at(s, 0, cy), at(s, 0, cy - 0.03), 0.085, { sides: 8, bevel: 0 });
    }, { id: 'hanging_cables', on: 'ceil', parts });
    if (!it) return null;
    it.layer = 'ceil'; it.pivot = [mid[0], cy, mid[2]];
    this.occupy(mid[0], mid[2], X.a, 0.1, len / 2, low, cy);
    return it;
  }

  // ------------------------------------------------------------ generated runs
  run(build, o = {}) {
    const b = new MeshBuilder(); build(b);
    if (!b.tris) return null;
    if (!o.manual && this.tris + b.tris > this.budget) return this.no('budget');
    const src = b.toKit(o.id || 'run'), bx = src.b;
    // long bent runs are tested piece by piece
    const parts = o.parts && o.parts.length > 1 ? o.parts : null;
    if (!o.manual && !(parts || [bx]).every(q => this.safe.volume(q, { mounted: true, flat: !!o.thin }))) return this.no('volume');
    const p = { id: o.id || 'run', b: bx, size: [bx[3] - bx[0], bx[4] - bx[1], bx[5] - bx[2]], tris: b.tris, on: o.on || 'wall', tags: 'run' };
    const it = this.emit(p, trs([0, 0, 0]), { lo: false, layer: 'run', on: p.on, manual: o.manual, shadow: !!o.shadow, pivot: [(bx[0] + bx[3]) / 2, (bx[1] + bx[4]) / 2, (bx[2] + bx[5]) / 2], tag: o.tag });
    it.src = src; it.gen = true; it.parts = parts; it.thin = !!o.thin;
    return it;
  }

  L_runs(Z, layer, r) {
    if (!this.lv.runs) return;
    const walls = Z.walls.filter(w => w.len > 2.5 && w.h > 1.8 && w.solid > 0.6 && !furniture(w) && !/facade|glass|cloth|grate|polished/.test(w.kind));
    if (!walls.length) return;
    const len = walls.reduce((s, w) => s + w.len, 0);
    const want = Math.min(14, r.count(layer.rate * Math.min(len, 150) / 10 * Z.k.clutter));
    const ship = (Z.theme.family || Z.theme.name) === 'ship';
    const pipeCol = ship ? ['#4c5a5c', '#5a4a3c', '#3e4a50', '#6a6a60'] : ['#5c5e5a', '#5e4a40', '#6e6a60', '#3e4a44', '#6e6650'];
    let got = 0;
    for (let t = 0; t < want * 5 && got < want; t++) {
      if (this.tris > this.budget - 100) break;
      const w = Z.pickWall(r, walls), kind = r.pick(layer.kinds);
      const node = w.nodes[w.nodes.length >> 1], ceil = node.ceil - w.y;
      const top = Math.min(w.h, ceil);
      const clearRun = (pts, rad) => {
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1], b = pts[i], d = sub(b, a), L = Math.hypot(...d); if (L < 1e-3) continue;
          if (this.soup.cast(a, mul(d, 1 / L), L, BLOCK)) return false;
          const c = madd(a, d, 0.5);
          if (Z.zone && !Z.zone(c[0], c[1], c[2])) return false;
          if (Math.abs(d[1]) < L * 0.5) { if (this.hits(c[0], c[2], Math.atan2(d[0], d[2]), rad + 0.03, L / 2, c[1] - rad, c[1] + rad, 0.02)) return false; }
          else if (this.hits(c[0], c[2], 0, rad + 0.03, rad + 0.03, Math.min(a[1], b[1]), Math.max(a[1], b[1]), 0.02)) return false;
        }
        return true;
      };
      const claim = pts => { for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], d = sub(b, a), L = Math.hypot(d[0], d[2]), c = madd(a, d, 0.5); this.occupy(c[0], c[2], Math.atan2(d[0], d[2]), 0.08, Math.max(0.08, L / 2), Math.min(a[1], b[1]) - 0.08, Math.max(a[1], b[1]) + 0.08); } };
      const segBoxes = (P, rad) => P.slice(1).map((b, i) => { const a = P[i]; return [0, 1, 2].map(k => Math.min(a[k], b[k]) - rad).concat([0, 1, 2].map(k => Math.max(a[k], b[k]) + rad)); });
      let off = 0, lo = Infinity; const toWall = [-w.nx, 0, -w.nz];
      const probe = (u, h) => { const q = w.hit(u, h, 0.25); if (!q || q.flags & (F.GLASS | F.GLOW | F.MOVING | F.SOFT)) return false; const d = 0.4 - q.d; off = Math.max(off, d); lo = Math.min(lo, d); return off - lo < 0.15; };
      const backed = (u0, u1, h) => { off = -Infinity; lo = Infinity; for (let u = u0; u <= u1 + 1e-6; u += Math.max(0.4, (u1 - u0) / 8)) if (!probe(u, h)) return false; return true; };
      const backedV = (u, h0, h1, fresh) => { if (fresh) { off = -Infinity; lo = Infinity; } for (let h = h0; h <= h1; h += 0.5) if (!probe(u, h)) return false; return true; };
      let it = null, pts = null;
      if (kind === 'downpipe') {
        const u = r.chance(0.5) ? r.range(0.2, 0.6) : w.len - r.range(0.2, 0.6), rad = r.range(0.045, 0.065), h1 = Math.min(top, 7);
        if (h1 < 2.5 || !backedV(u, 0.4, h1 - 0.2, true)) continue;
        const d = off + rad + 0.03;
        pts = [w.at(u, d + 0.12, 0.12), w.at(u, d, 0.3), w.at(u, d, h1)];
        if (ceil > h1 + 0.1) pts.push(w.at(u, lo - 0.02, h1 + 0.1));
        if (!clearRun(pts.slice(0, 3), rad)) continue;
        const col = r.pick(['#3a3c3c', '#5a5c58', '#4a4038', '#6a6e6c']);
        it = this.run(b => { b.mat('paint', col); b.pipe(pts, rad, { flanges: 1.8, sides: 8, wall: toWall, standoff: 0.03 }); }, { id: 'downpipe', thin: true });
      } else if (kind === 'pipe' || kind === 'conduit') {
        const conduit = kind === 'conduit', rad = conduit ? r.range(0.012, 0.02) : r.range(0.03, 0.06);
        const n = conduit ? r.int(1, 3) : r.int(1, ship ? 3 : 2), gapR = rad * 2.8;
        const h = clamp(top - 0.25 - r() * 0.5, 2.1, 6); if (h + gapR * n > top - 0.05) continue;
        const span = Math.min(w.len - 0.4, r.range(3, 9)), u0 = r.range(0.2, Math.max(0.2, w.len - 0.2 - span)), u1 = u0 + span;
        if (span < 2 || !backed(u0, u1, h)) continue;
        let dropEnd = r.chance(0.6); const hd = conduit ? r.range(1.2, 1.6) : 0.05;
        if (dropEnd) { const keep = [off, lo], q = w.at(u1, 0.4); if ((!conduit && this.safe.floor(q[0], w.y, q[2], 0, 0.1, 0.1, K.FIGHT)) || !backedV(u1, hd, h)) { dropEnd = false; [off, lo] = keep; } }
        const d = off + rad + 0.025, inn = lo - 0.02;
        const mk = i => { const hh = h + i * gapR, e = u1 - i * gapR; const P = [w.at(u0, inn, hh), w.at(u0, d, hh), w.at(e, d, hh)]; if (dropEnd) { P.push(w.at(e, d, hd)); if (conduit) P.push(w.at(e, inn, hd)); } else P.push(w.at(e, inn, hh)); return P; };
        const all = Array.from({ length: n }, (_, i) => mk(i)); pts = all[0];
        if (!all.every(P => clearRun(P.slice(1, dropEnd && !conduit && P[2][1] !== P[3][1] ? 4 : 3), rad))) continue;
        const col = conduit ? r.pick(['#767876', '#62645f', '#4a4c4a']) : r.pick(pipeCol);
        it = this.run(b => { b.mat(conduit ? 'galv' : r.chance(0.3) ? 'rust' : 'paint', col); for (const P of all) b.pipe(P, rad, { flanges: conduit ? 2.5 : 1.6, sides: conduit ? 6 : 8, caps: false, wall: toWall, standoff: 0.025 }); }, { id: kind, thin: conduit, parts: segBoxes(all[0], rad + gapR * (n - 1)) });
        if (it) { all.forEach(claim); pts = null; }
      } else if (kind === 'cable') {
        const h = clamp(top - 0.3 - r() * 0.4, 2.3, 5); if (h > top - 0.1) continue;
        const span = Math.min(w.len - 0.4, r.range(3, 8)), u0 = r.range(0.2, Math.max(0.2, w.len - 0.2 - span));
        if (span < 2 || !backed(u0, u0 + span, h)) continue;
        const segs = Math.max(1, Math.round(span / 1.6)), n = r.int(2, 4), d = off + 0.03;
        pts = [w.at(u0, d, h - 0.1), w.at(u0 + span, d, h - 0.1)];
        if (!clearRun(pts, 0.12)) continue;
        it = this.run(b => {
          for (let i = 0; i < n; i++) {
            b.mat('rubber', r.pick(['#1c1c1c', '#26282a', '#3a3a36', ship ? '#28323a' : '#3a2c28']));
            const sag = r.range(0.06, 0.2), P = [];
            for (let s = 0; s < segs; s++) { const c = catenary(w.at(u0 + span * s / segs, d + i * 0.012, h - i * 0.01), w.at(u0 + span * (s + 1) / segs, d + i * 0.012, h - i * 0.01), sag * r.range(0.7, 1.3), 6); P.push(...(s ? c.slice(1) : c)); }
            b.tube(P, r.range(0.007, 0.014), { sides: 5, caps: false });
          }
          b.mat('steel', '#555555');
          for (let s = 0; s <= segs; s++) b.with(trs(w.at(u0 + span * s / segs, off + 0.035, h - 0.015), w.yaw), () => b.box([0, 0, 0], [0.03, 0.07, 0.07], { bevel: 0 }));
        }, { id: 'cables', thin: true });
      } else if (kind === 'span') {
        // cables slung across an alley
        const u = r.range(0.5, w.len - 0.5), h = Math.min(top - 0.3, r.range(3.6, 5.5)); if (h < 3.4) continue;
        const a = w.at(u, 0.05, h), hit = this.soup.ray(a[0], a[1], a[2], w.nx, 0, w.nz, 12);
        if (!hit || hit.d < 2.5 || hit.flags & (F.GLASS | F.MOVING | F.GLOW)) continue;
        const n = r.int(1, 3);
        it = this.run(b => { b.mat('rubber', '#1a1a1a'); for (let i = 0; i < n; i++) { const s = w.at(u + i * 0.3, 0, h + i * 0.1), e = add(hit.p, [w.tx * (i * 0.5 + r.jit(0.8)), r.jit(0.4), w.tz * (i * 0.5 + r.jit(0.8))]); const q = this.soup.cast(s.map((v, k) => v + [w.nx, 0, w.nz][k] * 0.05), norm(sub(e, s)), hit.d + 2); if (q) b.tube(catenary(s, q.p, hit.d * r.range(0.05, 0.1), 12), 0.012, { sides: 5, caps: false }); } }, { id: 'span', on: 'ceil' });
      } else if (kind === 'ceilpipe' || kind === 'droop') {
        if (!(ceil < 7) || ceil < 2.6) continue;
        const span = Math.min(w.len - 0.4, r.range(3, 8)), u0 = r.range(0.2, Math.max(0.2, w.len - 0.2 - span)), d = off + r.range(0.4, 1.4);
        if (span < 2) continue;
        let ok = true;
        for (let u = u0; u <= u0 + span; u += 0.5) { const q = w.at(u, d, 1.8), c = this.soup.above(q[0], q[1], q[2], 8); if (!c || Math.abs(c.y - node.ceil) > 0.05 || this.soup.flags[c.t] & (F.GLOW | F.GLASS | F.MOVING)) { ok = false; break; } }
        if (!ok) continue;
        if (kind === 'ceilpipe') {
          const rad = r.range(0.035, 0.07), h = ceil - rad - 0.12; if (h - rad < TUNE.ceilClearM) continue;
          pts = [w.at(u0, d, ceil + 0.02), w.at(u0, d, h), w.at(u0 + span, d, h), w.at(u0 + span, d, ceil + 0.02)];
          if (!clearRun(pts.slice(1, 3), rad)) continue;
          const col = r.pick(pipeCol);
          it = this.run(b => { b.mat('paint', col); b.pipe(pts, rad, { flanges: 1.8, sides: 8, caps: false, wall: [0, 1, 0], standoff: 0.12 }); }, { id: 'ceilpipe', on: 'ceil' });
        } else {
          const q = w.at(u0 + span / 2, d), g = this.L.find(q[0], w.y, q[2], 0.5);
          if (g && !this.avoidP?.('hanging_cables') && (this.counts.hanging_cables || 0) < (Z.theme.ceil?.max || 2)) it = this.cables(g, Z, r, Z.theme.ceil || {});
          if (it) it.layer = 'run';
        }
      } else if (kind === 'floorpipe') {
        const span = Math.min(w.len - 0.6, r.range(3, 7)), u0 = r.range(0.3, Math.max(0.3, w.len - 0.3 - span)), rad = 0.04, d = Math.max(0, w.front) + 0.25;
        if (span < 2) continue;
        let ok = true; for (let u = u0; u <= u0 + span; u += 0.4) { const q = w.at(u, d); if (this.safe.floor(q[0], w.y, q[2], 0, 0.1, 0.1)) { ok = false; break; } const g = this.soup.below(q[0], w.y + 0.2, q[2], 0.4); if (!g || Math.abs(g.y - w.y) > 0.04) { ok = false; break; } }
        if (!ok) continue;
        pts = [w.at(u0, d, -0.02), w.at(u0, d, 0.16), w.at(u0 + span, d, 0.16), w.at(u0 + span, d, -0.02)];
        if (!clearRun(pts.slice(1, 3), rad)) continue;
        it = this.run(b => { b.mat('galv', '#70706c'); b.pipe(pts, rad, { flanges: 2, sides: 8, caps: false }); b.mat('wood', '#5a4a3a'); for (let u = u0 + 0.5; u < u0 + span; u += 1.5) b.with(trs(w.at(u, d, 0.06), w.yaw), () => b.box([0, 0, 0], [0.1, 0.12, 0.3], { bevel: 0.005 })); }, { id: 'floorpipe', on: 'floor' });
      }
      if (it) { got++; if (pts) claim(pts); }
    }
  }

  // Height on a wall where something overhangs it or the wall ends, searched upward from h0.
  ledgeAbove(w, u, h0, h1) {
    const p = w.at(u, 0.06, h0);
    if (!w.hit(u, h0, 0.15)) return null;
    const up = this.soup.above(p[0], p[1], p[2], h1 - h0);
    const lim = up ? h0 + (up.y - p[1]) : h1;
    let h = h0;
    while (h < lim) {
      const n = Math.min(lim, h + 0.4);
      if (n >= lim - 0.02 && up) break;
      if (!w.hit(u, n, 0.2)) {
        let a = h, b = n; for (let i = 0; i < 4; i++) { const m = (a + b) / 2; if (w.hit(u, m, 0.2)) a = m; else b = m; }
        return a > h0 + 0.2 ? a : null;
      }
      h = n;
    }
    return up ? lim : null;
  }

  // ------------------------------------------------------------ decal layers
  decalsFor(Z, D) {
    const L = this.L;
    const capK = (Z.k.share ?? 1) * (Z.theme.budget ?? 1);
    const total = this.maxDecals, start = this.marks.length, room = Math.max(0, total - start) * capK;
    // thin every layer alike when the request exceeds the budget
    let demand = 0, ground = 0;
    const roadShare = D.road ? Z.nodes.filter(n => n.s.kind === 'asphalt').length / Z.nodes.length : 0;
    const pathShare = D.path ? Z.nodes.filter(n => n.k & (K.WALK | K.ROUTE)).length / Z.nodes.length : 0;
    const ceilShare = D.ceil ? Z.nodes.filter(n => n.ceil - n.y < 8).length / Z.nodes.length : 0;
    const share = { floor: 1 - roadShare, road: roadShare, fixtures: 1, path: pathShare, ceil: ceilShare };
    for (const [n, l] of Object.entries(D)) if (l) {
      const q = n in share ? l.rate * Z.area / 100 * share[n] : l.rate * Z.wallLen / 10 * (n === 'kerb' ? 0.3 : 1);
      demand += q; if (n in share && n !== 'fixtures') ground += q;
    }
    const k = Z.k.decals * Math.min(1, room * 1.2 / Math.max(1, demand * Z.k.decals));
    const cap = start + Math.ceil(room), wallShare = 1 - 1.1 * ground / Math.max(1, demand);
    const tcap = this.dtriCap, t0 = this.dtris, troom = Math.max(0, tcap - t0) * capK;
    this.maxDecals = start + Math.ceil(room * wallShare); this.dtriCap = t0 + troom * wallShare;
    // costly decals on modelled relief: thin what follows so every layer gets some
    const thin = () => { const n = this.marks.length - start; if (n < 8) return 1; const per = (this.dtris - t0) / n; return clamp(troom / Math.max(1, per) / Math.max(1, Math.min(room, demand * k)), 0.35, 1); };
    const mixOf = l => resolveMix(l.mix, decalIds, this.avoidD);
    // when only part of a mix suits the surface, place proportionally less of it
    const pick = (mix, r, kind) => {
      if (!kind) return mix.length ? DECALS[r.weighted(mix).id] : null;
      let all = 0, ok = 0; const l = [];
      for (const e of mix) { all += e.w; if (suits(DECALS[e.id].group, kind, this.damage)) { ok += e.w; l.push(e); } }
      if (!l.length || (ok < all && r() > Math.sqrt(ok / all))) return SKIP;
      return DECALS[r.weighted(l).id];
    };
    const op = (l, r) => (l.op ?? 1) * (this.cfg.opacity ?? 1) * r.range(0.75, 1.05);
    const spin = (d, r, base = 0) => (d.spin === 0 || d.anchor ? base : r() * TAU);
    const scl = (d, r) => (d.hard >= 1 ? r.range(0.95, 1.05) : r.range(0.75, 1.3));
    const isRoad = n => n.s.kind === 'asphalt';
    const wetK = d => (d.group === 'puddle' && this.wet < 0.2 && !Z.theme.puddles ? 0.35 : 1);

    const scatter = (name, l, list, per = 100) => {
      if (!l || !list.length) return;
      const r = Z.R('d' + name), mix = mixOf(l); if (!mix.length) return;
      const a = Math.min(Z.area, list.length * L.cell * L.cell);
      const want = r.count(l.rate * a / per * k * thin());
      let got = 0;
      for (let t = 0; t < want * 4 + 3 && got < want; t++) {
        if (this.full()) break;
        const n = Z.pickFor(l, r, list); if (!n) continue;
        const d = pick(mix, r, n.s.kind); if (d === SKIP || (d && !r.chance(wetK(d)))) { got += 0.5; continue; } if (!d) continue;
        const c = [n.x + r.jit(L.cell / 2), n.y, n.z + r.jit(L.cell / 2)];
        if (this.decal(d, c, r, { n: [0, 1, 0], yaw: spin(d, r, Z.yaw + (d.strip ? 0 : r.int(0, 3) * Math.PI / 2)), scale: scl(d, r) * (l.scale || 1), opacity: d.hard >= 1 ? 1 : op(l, r), zone: Z.zone, anchor: null })) got++;
      }
    };
    const along = (name, l, walls, fn) => {
      if (!l || !walls.length) return;
      const r = Z.R('d' + name), mix = mixOf(l); if (!mix.length) return;
      const len = Math.min(Z.wallLen, walls.reduce((s, w) => s + w.len, 0));
      const want = r.count(l.rate * len / 10 * k * thin());
      let got = 0; const per = {}, lim = Math.max(6, Math.ceil(room * (l.most || 0.1)));
      for (let t = 0; t < want * 4 + 3 && got < want; t++) {
        if (this.full()) break;
        const w = Z.pickWall(r, walls);
        const left = mix.filter(e => (per[DECALS[e.id].group] || 0) < lim); if (!left.length) break;
        const q = fn(w, left, r, l);
        if (q === SKIP) got += 0.5; else if (q) { got++; per[q.d.group] = (per[q.d.group] || 0) + 1; }
      }
    };
    const wallN = w => [w.nx, 0, w.nz];
    const onWall = (w, mix, r, l, h0, h1) => {
      const u = r.range(0.2, Math.max(0.21, w.len - 0.2)), top = Math.min(w.h, w.nodes[0].ceil - w.y);
      const probe = w.hit(u, clamp((h0 + h1) / 2, 0.2, Math.max(0.2, top - 0.2)), 0.25); if (!probe) return null;
      const d = pick(mix, r, probe.s.kind); if (!d || d === SKIP) return d;
      let sc = scl(d, r) * (l.scale || 1);
      if (d.size[0] * sc > w.len) { if (d.hard >= 0.7 && d.size[0] * 0.7 > w.len) return null; sc = Math.max(0.6, w.len / d.size[0]) * (d.hard ? 0.95 : 1.1); }
      const hw = d.size[0] * sc / 2, hh = d.size[1] * sc / 2;
      const uu = w.len > hw * 2 ? clamp(u, hw, w.len - hw) : w.len / 2;
      let h, anchor = d.anchor || null;
      if (anchor === 'bottom') h = 0;
      else if (anchor === 'top') {
        // runs start where water leaves an edge: a ceiling line, a parapet or the underside of a ledge
        h = this.ledgeAbove(w, uu, h1 > 3 ? 1.6 : h0, h1 > 3 ? 9 : h1 + hh);
        if (h === null) return this.no('noledge');
        if (d.size[1] * sc > h - 0.1) sc = Math.max(0.5, (h - 0.1) / d.size[1]);
      }
      else { h = clamp(r.range(h0, h1), Math.min(hh, top / 2), Math.max(top / 2, top - hh)); if (d.hard >= 0.7 && (h - hh < 0.05 || h + hh > top)) return null; }
      const q = w.hit(uu, Math.max(0.05, anchor === 'top' ? h - 0.1 : anchor === 'bottom' ? h + 0.1 : h), 0.25) || probe;
      if (anchor === 'bottom' && !w.hit(uu, 0.12, 0.25)) return null;
      const off = 0.4 - q.d;
      const rot = d.spin === 0 || anchor ? (d.group === 'flyer' || d.group === 'memo' || d.group === 'notice' || d.group === 'poster' ? r.jit(0.05) : 0) : d.strip ? 0 : r.jit(d.group === 'scuff' ? 0.2 : Math.PI);
      return this.decal(d, w.at(uu, Math.abs(off) < 0.25 ? off : 0, h), r, { n: wallN(w), rot, scale: sc, opacity: d.hard >= 1 ? 1 : op(l, r), zone: Z.zone, anchor });
    };

    const road = Z.nodes.filter(isRoad), walk = D.road ? Z.nodes.filter(n => !isRoad(n)) : Z.nodes;
    const walls = Z.walls.filter(w => w.len > 0.8 && w.h > 0.4 && !furniture(w));
    const tall = walls.filter(w => w.h > 1.8 && w.solid > 0.5);

    // fixtures first: they are the most particular
    if (D.fixtures) {
      const l = D.fixtures;
      scatter('fix', l, (l.road ? walk : Z.nodes).filter(n => n.clear > 0.8));
      if (l.road) scatter('fixr', { rate: l.rate, mix: l.road }, road.filter(n => n.clear > 1.5));
    }
    along('wfix', D.wallFix, tall, (w, mix, r, l) => onWall(w, mix, r, l, 0.5, 2.6));
    if (D.kerb) {
      const r = Z.R('dkerb'), mix = mixOf(D.kerb), low = Z.nodes.filter(n => n.kerb && n.y < n.kerb.y);
      const want = r.count(D.kerb.rate * Math.min(200, low.length * L.cell) / 10 * k);
      for (let t = 0, got = 0; t < want * 5 && got < want && low.length && mix.length; t++) {
        const n = r.pick(low), d = DECALS[r.weighted(mix).id], dx = Math.sign(n.kerb.x - n.x), dz = Math.sign(n.kerb.z - n.z);
        let e = 0; for (; e < L.cell; e += 0.03) { const g = this.soup.below(n.x + dx * e, n.y + 0.4, n.z + dz * e, 0.6); if (!g || g.y > n.y + 0.05) break; }
        const back = d.size[1] / 2 + 0.04 - e;
        if (this.decal(d, [n.x - dx * back, n.y, n.z - dz * back], r, { n: [0, 1, 0], up: [dx, 0, dz], zone: Z.zone, anchor: null })) got++;
      }
    }
    if (D.lines) along('lines', D.lines, walls.filter(w => w.len > 3), (w, mix, r, l) => {
      const d = DECALS[r.weighted(mix).id], u = r.range(1.2, w.len - 1.2);
      return this.decal(d, w.at(u, d.strip ? 0.9 : 1.6), r, { n: [0, 1, 0], up: d.strip ? [-w.nx, 0, -w.nz] : [w.nx, 0, w.nz], opacity: op(l, r), zone: Z.zone, anchor: null, cover: 0.9 });
    });

    // drips and rust beneath things mounted on walls
    if (D.upper) {
      const r = Z.R('dunder');
      for (const it of this.props) {
        if (!it.wall || it.bottom < 0.8 || !r.chance((/greeble/.test(it.id) ? 0.2 : 0.5) * Math.min(1, k))) continue;
        if (Z.zone && !Z.zone(...it.pivot)) continue;
        const metal = /ac_|vent|hood|meter|pipe|riser|junction|fuse|greeble|tank/.test(it.id); if (!metal) continue;
        const d = DECALS[r.pick(/ac_/.test(it.id) ? ['leak_drip', 'leak_wet', 'rust1'] : ['rust1', 'rust2', 'leak_drip'])];
        const h = Math.min(it.bottom, r.range(0.7, 1.6));
        this.decal(d, it.wall.at(it.u + r.jit(it.hw * 0.4), it.off || 0, it.bottom + 0.03), r, { n: wallN(it.wall), w: Math.max(0.3, Math.min(it.hw * 1.6, d.size[0] * 1.3)), h, opacity: op(D.upper, r), anchor: 'top' });
      }
    }
    along('mid', D.mid, tall, (w, mix, r, l) => onWall(w, mix, r, l, l.h?.[0] ?? 0.9, l.h?.[1] ?? 2.1));
    along('upper', D.upper, tall, (w, mix, r, l) => onWall(w, mix, r, l, 2, 9));
    along('base', D.base, walls.filter(w => w.h > 1.2 || (w.len > 3 && !/wood|generic|metal/.test(w.kind))), (w, mix, r, l) => onWall(w, mix, r, l, 0.15, 0.45));
    along('edge', D.edge, Z.walls.filter(w => w.len > 1.2 && w.h > 0.4 && !w.gear), (w, mix, r, l) => {
      const d = pick(mix, r, w.nodes[0].s.kind); if (!d || d === SKIP) return d;
      const sc = r.range(0.8, 1.3) * (l.scale || 1), u = r.range(0.3, Math.max(0.31, w.len - 0.3));
      if (d.anchor === 'top') return this.decal(d, w.at(u, 0.01), r, { n: [0, 1, 0], up: [-w.nx, 0, -w.nz], scale: sc, w: Math.min(d.size[0] * sc, w.len + 0.5), h: d.size[1] * sc, opacity: op(l, r), zone: Z.zone, anchor: 'top', cover: 0.35 });
      return this.decal(d, w.at(u, d.size[1] * 0.35), r, { n: [0, 1, 0], yaw: r() * TAU, scale: sc, opacity: op(l, r), zone: Z.zone, anchor: null, cover: 0.35 });
    });
    this.maxDecals = cap; this.dtriCap = t0 + troom;
    scatter('road', D.road, road);
    scatter('floor', D.floor, walk);
    if (D.path) scatter('path', D.path, Z.nodes.filter(n => n.k & (K.WALK | K.ROUTE)));
    if (D.ceil) {
      const r = Z.R('dceil'), mix = mixOf(D.ceil), list = Z.nodes.filter(n => n.ceil - n.y < 8 && n.ct >= 0);
      const want = list.length && mix.length ? r.count(D.ceil.rate * Math.min(Z.area, list.length * L.cell ** 2) / 100 * k) : 0;
      for (let t = 0, got = 0; t < want * 4 && got < want; t++) {
        const n = Z.pickNode(r, list); if (!n) continue;
        const d = pick(mix, r, this.soup.surf(n.ct).kind); if (d === SKIP) { got += 0.5; continue; } if (!d) continue;
        if (this.decal(d, [n.x, n.ceil, n.z], r, { n: [0, -1, 0], yaw: spin(d, r, Z.yaw), scale: scl(d, r) * (D.ceil.scale || 1), opacity: d.hard >= 1 ? 1 : op(D.ceil, r), zone: Z.zone, anchor: null })) got++;
      }
    }
    this.maxDecals = total; this.dtriCap = tcap;
  }
}

// ------------------------------------------------------------------ hand placement
// Turn an author's decal request into placements. Returns the list made.
export function manualDecal(P, d, pos, o, r) {
  const out = [];
  let n = vec(o.normal || o.n || o.facing);
  if (typeof (o.normal || o.facing) === 'string') n = DIRS[o.normal || o.facing] || null;
  if (!n && o.dir) n = mul(norm(vec(o.dir)), -1);
  let c = pos;
  if (o.snap !== false) {
    const hit = snap(P.soup, pos, n, o.reach ?? (n ? 0.5 : 1.0));
    if (hit) { c = hit.p; if (!n || o.align !== false) n = dot(hit.n, n || hit.n) > 0.7 ? hit.n : n; }
    else if (!o.free && o.snap === true) return out;
  }
  n = norm(n || [0, 1, 0]);
  let w, h; const s = o.size;
  if (Array.isArray(s)) [w, h] = s; else if (typeof s === 'number') w = s;
  const base = { n, up: vec(o.up), yaw: o.yaw || 0, rot: o.rot ?? o.rotation ?? 0, scale: o.scale || 1, w, h, opacity: o.opacity ?? o.alpha ?? 1, tint: o.tint || o.color, flip: !!o.flip, anchor: o.anchor ?? null, manual: true, depth: o.depth, layer: o.layer, tag: o.tag, gloss: o.gloss };
  if (o.to) {
    // a strip from pos to `to`, repeated at its natural length
    const e = vec(o.to), dir = sub(e, pos), L = Math.hypot(...dir); if (L < 1e-3) return out;
    const t = mul(dir, 1 / L), seg = d.size[0] * (o.scale || 1), cnt = Math.max(1, Math.round(L / seg)), up = cross(n, t);
    for (let i = 0; i < cnt; i++) {
      let m = madd(pos, t, L * (i + 0.5) / cnt);
      const hit = o.snap !== false && snap(P.soup, m, n, 0.5); if (hit) m = hit.p;
      const dc = place1(P, d, m, { ...base, up, rot: 0, w: L / cnt, h: h || d.size[1] * (o.scale || 1) }, r, o);
      if (dc) out.push(dc);
    }
    return out;
  }
  const dc = place1(P, d, c, base, r, o); if (dc) out.push(dc);
  return out;
}
function place1(P, d, c, base, r, o) {
  let dc = o.free ? null : P.decal(d, c, r, base);
  if (!dc && o.snap !== true) {
    const fr = frame(base.n, base), w = base.w || d.size[0] * base.scale, h = base.h || (base.w ? base.w * d.size[1] / d.size[0] : d.size[1] * base.scale);
    dc = { d, mesh: quad(c, fr, w, h, { flip: base.flip, lift: 0.004 }), t: fr.t, hand: base.flip ? -1 : 1, c, n: fr.n, w, h, tint: base.tint, opacity: clamp(base.opacity * (d.op ?? 1)), base: [0.2, 0.2, 0.2], sink: 0, layer: base.layer ?? d.layer ?? 1, size: Math.max(w, h), manual: true, tag: base.tag };
    P.decals.push(dc);
  }
  return dc;
}
export const DIRS = { up: [0, 1, 0], down: [0, -1, 0], floor: [0, 1, 0], ground: [0, 1, 0], ceiling: [0, -1, 0], ceil: [0, -1, 0], '+x': [1, 0, 0], '-x': [-1, 0, 0], '+y': [0, 1, 0], '-y': [0, -1, 0], '+z': [0, 0, 1], '-z': [0, 0, -1], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

export function manualProp(P, p, pos, o, r) {
  let c = pos.slice(), yaw = o.yaw ?? o.ry ?? 0;
  const sc = o.scale ?? 1, s1 = Array.isArray(sc) ? Math.max(...sc) : sc;
  let n = typeof o.normal === 'string' ? DIRS[o.normal] : vec(o.normal || o.n);
  const doSnap = o.snap ?? true;
  if (p.on === 'wall') {
    if (!n && o.yaw !== undefined) n = [Math.sin(yaw), 0, Math.cos(yaw)];
    if (doSnap) {
      let hit = null;
      if (n) hit = snap(P.soup, c, n, o.reach ?? 0.5);
      else for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, h = P.soup.cast(c, [Math.sin(a), 0, Math.cos(a)], o.reach ?? 1.5); if (h && (!hit || h.d < hit.d)) hit = h; }
      if (hit) { c = hit.p; n = hit.n; }
    }
    if (n) yaw = Math.atan2(n[0], n[2]);
  } else if (o.snap === true || (doSnap && o.pitch === undefined && o.roll === undefined)) {
    if (p.on === 'ceil') { const h = P.soup.above(c[0], c[1] - 0.5, c[2], o.reach ?? 4); if (h) c[1] = h.y; }
    else { const h = P.soup.below(c[0], c[1] + 0.4, c[2], o.reach ?? 3); if (h) c[1] = h.y; }
  }
  const m = trs(c, yaw, sc, o.pitch || 0, o.roll || 0);
  const it = P.emit(p, m, { manual: true, scale: s1, tint: o.tint || o.color || (p.tints ? r.pick(p.tints) : null), shadow: o.shadow, lo: o.lod !== undefined ? !!o.lod && !!p.lo : undefined, layer: 'manual', tag: o.tag, range: o.range });
  if (o.color && !p.tints) it.tintAll = true;
  const b = it.box, hx = p.size[0] / 2 * s1, hz = p.size[2] / 2 * s1, ctr = xform(m, [(p.b[0] + p.b[3]) / 2, 0, (p.b[2] + p.b[5]) / 2]);
  P.occupy(ctr[0], ctr[2], yaw, hx, hz, b[1], b[4]);
  if ((p.on === 'floor' || p.on === 'top') && p.size[1] * s1 > 0.12 && o.contact !== false && P.lv.contact) P.contact(it, ctr[0], c[1], ctr[2], yaw, hx, hz, p.size[1] * s1);
  return it;
}

// Scatter by hand inside an area.
export function manualScatter(P, o, r) {
  const box = areaBox(o.area || o.box || o) || (o.at || o.pos ? areaBox({ at: o.at || o.pos, r: o.r ?? o.radius ?? 2 }) : null);
  if (!box) return [];
  const out = [], isDecal = !!o.decals && !o.mix && !o.props && !o.items;
  const mix = resolveMix(isDecal ? o.decals : o.mix || o.props || o.items || o.what, isDecal ? decalIds : propIds);
  if (!mix.length) return out;
  const area = (box[3] - box[0]) * (box[5] - box[2]);
  const want = Math.round((o.count ?? o.n ?? Math.min(200, area * (o.density ?? 0.5))) * (o.exact ? 1 : Math.max(0.3, Math.min(1.2, P.lv.density || 0.3))));
  const ctr = vec(o.at || o.pos), rad = !o.area && !o.box && ctr ? o.r ?? o.radius ?? 2 : 0;
  // a flat area or a point means the floor at that height, not whatever stands above it
  const open2d = box[4] > 9e3, level = o.y ?? (ctr && rad ? ctr[1] : open2d ? P.floorY ?? 0 : null);
  const yTop = level !== null && (open2d || rad) ? level + (o.up ?? 0.6) : box[4], yBot = box[1] < -9e3 ? Math.min(P.L.box[1], yTop - 4) : box[1];
  const saved = P.budget; P.budget = Math.max(P.budget, P.tris + (o.budget ?? 20000));
  for (let t = 0; t < want * 6 && out.length < want; t++) {
    let x = r.range(box[0], box[3]), z = r.range(box[2], box[5]);
    if (rad && Math.hypot(x - ctr[0], z - ctr[2]) > rad) continue;
    let g = P.soup.below(x, yTop, z, yTop - yBot + 0.5);
    if (!g && open2d && o.y === undefined) g = P.soup.below(x, P.L.box[4], z, P.L.box[4] - P.L.box[1]);
    if (!g) continue;
    const id = r.weighted(mix).id, sc = Array.isArray(o.scale) ? r.range(o.scale[0], o.scale[1]) : o.scale || r.range(0.9, 1.1);
    if (isDecal) { const d = DECALS[id]; const dc = P.decal(d, [x, g.y, z], r, { n: [0, 1, 0], yaw: d.spin === 0 ? o.yaw || 0 : r() * TAU, scale: sc, opacity: o.opacity ?? 1, manual: true, tag: o.tag }); if (dc) out.push(dc); continue; }
    const p = PROPS[id];
    const it = P.stand(p, x, g.y, z, o.yaw !== undefined ? o.yaw + r.jit(o.jitter || 0) : r() * TAU, r, { scale: sc, force: !o.safe, layer: 'scatter', tint: o.tint, pad: o.spacing ?? 0.02, top: !o.safe });
    if (it) { it.manual = !o.safe; it.tag = o.tag; out.push(it); }
  }
  P.budget = saved;
  return out;
}

// Hand-made cables and pipes.
export function manualRun(P, kind, o, r) {
  let pts = (o.path || o.points || [o.from || o.a, o.to || o.b]).map(p => vec(p)).filter(Boolean);
  if (pts.length < 2) return null;
  const rad = o.r ?? o.radius ?? (kind === 'cable' ? 0.012 : 0.04);
  return P.run(b => {
    if (kind === 'cable') {
      const n = o.count || 1;
      for (let i = 0; i < n; i++) {
        b.mat(o.surface || 'rubber', Array.isArray(o.color) && typeof o.color[0] === 'string' ? o.color[i % o.color.length] : o.color || '#1e1e1e');
        const j = () => (i ? [r.jit(0.05), r.jit(0.03), r.jit(0.05)] : [0, 0, 0]);
        let P2;
        if (pts.length === 2) P2 = catenary(add(pts[0], j()), add(pts[1], j()), (o.sag ?? dist(pts[0], pts[1]) * 0.08) * (i ? r.range(0.7, 1.3) : 1), clamp(Math.round(dist(pts[0], pts[1]) * 4), 6, 24));
        else if (o.sag) { P2 = []; for (let s = 1; s < pts.length; s++) { const c = catenary(pts[s - 1], pts[s], o.sag, 8); P2.push(...(s > 1 ? c.slice(1) : c)); } }
        else P2 = spline(pts.map(p => add(p, j())), 6);
        b.tube(P2, rad, { sides: o.sides || 6, caps: false });
      }
    } else {
      b.mat(o.surface || 'paint', o.color || '#5c5e5a', { rough: o.rough, metal: o.metal });
      b.pipe(pts, rad, { sides: o.sides || 10, flanges: o.flanges ?? 1.5, bend: o.bend, wall: vec(o.wall), standoff: o.standoff });
    }
  }, { id: kind, manual: true, on: 'wall', shadow: o.shadow ?? rad > 0.05, tag: o.tag });
}
