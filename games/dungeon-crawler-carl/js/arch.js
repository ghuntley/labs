// Masonry and structure: vaults, arches, caverns and the shells of rooms and halls.
import { inside } from '../core/layout.js';
import { clamp, TAU, rng } from '../core/util.js';

const H2 = Math.PI / 2;
export const noise2 = (x, y) => Math.sin(x * 1.3 + Math.sin(y * 0.7) * 2) * 0.5 + Math.sin(y * 2.1 + x * 0.9 + 1.7) * 0.3 + Math.sin(x * 4.3 - y * 3.7 + 0.4) * 0.2;

/** Where corridors open into rooms. */
export function mouths(L) {
  const out = [], rooms = L.rects.filter(q => q.tag === 'room' || (q.tag === 'nook' && q.x1 - q.x0 === q.z1 - q.z0));
  for (const h of L.rects) {
    if (rooms.includes(h) || !(h.tag === 'hall' || h.tag === 'nook')) continue;
    const along = h.z1 - h.z0 > h.x1 - h.x0, span = along ? h.x1 - h.x0 : h.z1 - h.z0;
    for (const q of rooms) {
      if (q.x1 <= h.x0 || q.x0 >= h.x1 || q.z1 <= h.z0 || q.z0 >= h.z1) continue;
      for (const s of [-1, 1]) {
        const e = along ? (s > 0 ? q.z1 : q.z0) : (s > 0 ? q.x1 : q.x0);
        if (along ? e <= h.z0 + 0.5 || e >= h.z1 - 0.5 : e <= h.x0 + 0.5 || e >= h.x1 - 0.5) continue;
        const c = along ? (h.x0 + h.x1) / 2 : (h.z0 + h.z1) / 2;
        out.push({ x: along ? c : e, z: along ? e : c, span, ry: along ? 0 : H2, along, s, hall: h, room: q });
      }
    }
  }
  return out;
}

/** Runs of corridor between rooms: [{x, z, len, span, along}] */
export function runs(L, M) {
  const out = [];
  for (const h of L.rects) {
    if (h.tag !== 'hall' && !(h.tag === 'nook' && h.x1 - h.x0 !== h.z1 - h.z0)) continue;
    const along = h.z1 - h.z0 > h.x1 - h.x0, ms = M.filter(m => m.hall === h).map(m => along ? m.z : m.x).sort((a, b) => a - b);
    if (ms.length < 2) continue;
    const a = ms[0], b = ms[ms.length - 1], c = (a + b) / 2;
    out.push({ x: along ? (h.x0 + h.x1) / 2 : c, z: along ? c : (h.z0 + h.z1) / 2, len: b - a, span: along ? h.x1 - h.x0 : h.z1 - h.z0, along, ry: along ? 0 : H2 });
  }
  return out;
}

function pilaster(tr, x, H, deep = 0.55, w = 0.8, r = null) {
  tr.block(x, 0, deep / 2 + 0.05, w + 0.3, 0.55, deep + 0.2, 0.06, { lo: 0.6 });
  tr.block(x, 0.55, deep / 2 + 0.02, w + 0.14, 0.14, deep + 0.1, 0.04);
  if (r) { // laid in courses, each stone sitting a little proud or shy of the next
    const n = Math.max(2, Math.round((H - 1.85) / 0.75)), c = (H - 1.85) / n;
    for (let i = 0; i < n; i++) { const o = (i % 2 ? 0.05 : 0) + r() * 0.03; tr.block(x + (r() - 0.5) * 0.03, 0.6 + i * c, deep / 2 - 0.05 + o / 2, w + o * 1.6, c, deep + o, 0.05, { lo: 0.75 + 0.25 * Math.min(1, i / 3), shut: 'bt' }); }
    for (const s of [-1, 1]) tr.block(x + s * w * 0.3, H - 1.6, deep - 0.02, 0.2, 0.36, 0.16, 0.03, { bottom: true }); // corbels under the capital
  } else tr.block(x, 0.6, deep / 2 - 0.05, w, H - 0.6, deep, 0.07, { lo: 0.75 });
  tr.block(x, H - 1.25, deep / 2, w + 0.16, 0.16, deep + 0.12, 0.04, { bottom: true });
  tr.block(x, H - 1.09, deep / 2 + 0.05, w + 0.34, 0.4, deep + 0.24, 0.06, { bottom: true });
}

/** A round column from floor to ceiling. */
export function column(g, x, z, H, r = 0.6, seg = 14) {
  g.block(x, 0, z, r * 2.7, 0.5, r * 2.7, 0.08, { lo: 0.6 });
  // the shaft is stacked from drums with a groove at every joint
  const prof = [[r * 1.25, 0.5, 0.7], [r * 1.25, 0.65], [r * 1.05, 0.8], [r, 0.95]], n = Math.max(1, Math.round((H - 2.25) / 1.6)), at = t => [r * (1 - 0.08 * t), 0.95 + (H - 2.25) * t];
  for (let i = 1; i < n; i++) { const [rr, y] = at(i / n); prof.push([rr, y - 0.05], [rr * 0.95, y, 0.6], [rr, y + 0.05]); }
  prof.push([r * 0.92, H - 1.3], [r * 1.05, H - 1.2], [r * 1.05, H - 1.05], [r * 1.35, H - 0.6, 0.8]);
  g.lathe(prof, seg, 0, TAU, { x, z });
  g.block(x, H - 0.62, z, r * 2.9, 0.62, r * 2.9, 0.06, { bottom: true });
}

export function buildShell(w, grid, cells, edgeDist) {
  const L = w.L, H = L.h, d = w.def, E = w.E, seg = w.q.detail ? 1.5 : 3, kind = d.arch || (d.style === 'room' ? 'room' : d.style === 'studio' ? 'studio' : 'stone');
  const fl = w.geo('floor'), ce = w.geo('ceil'), wa = w.geo('wall'), tr = w.geo('trim'), hi = !!w.q.detail, R2 = rng(L.seed * 7 + 13);
  const aoF = (x, y, z) => 0.45 + 0.55 * clamp(edgeDist(E, x, z) / 2.2, 0, 1);
  const C = cells(L);
  for (const c of C) {
    const cw = c.x1 - c.x0, ch = c.z1 - c.z0;
    grid(fl, [c.x0, 0, c.z1], [cw, 0, 0], [0, 0, -ch], Math.max(1, Math.round(cw / seg)), Math.max(1, Math.round(ch / seg)), fl.k, aoF);
  }
  w.piers = []; w.mouths = []; w.runs = []; w.top = H;
  if (kind === 'cave') return cave(w, wa, R2);
  if (kind === 'dome') return dome(w, ce, wa, tr);

  const vault = kind === 'stone' ? (d.vault ?? 1) : 0;
  const single = L.rects.length === 1;
  const M = w.mouths = single ? [] : mouths(L), R = w.runs = single ? [] : runs(L, M);
  const rise = span => Math.min(span * 0.28, 3.2) * vault;
  const flatCeil = () => { for (const c of C) { const cw = c.x1 - c.x0, ch = c.z1 - c.z0; grid(ce, [c.x0, H, c.z0], [cw, 0, 0], [0, 0, ch], Math.ceil(cw / seg / 2), Math.ceil(ch / seg / 2), ce.k, (x, y, z) => 0.5 + 0.4 * clamp(edgeDist(E, x, z) / 3, 0, 1)); } };

  // barrel vault spanning x in [-span/2, span/2], running along z
  const barrel = (x, z, ry, span, len, up, ribs = 5) => {
    ce.push(x, 0, z, ry);
    const n = w.q.detail ? 12 : 6;
    const yAt = a => H + up * (Math.sqrt(Math.max(0, 1 - a * a * 0.9)) - Math.sqrt(0.1)) / (1 - Math.sqrt(0.1));
    ce.sheet(n, Math.max(1, Math.round(len / 4)), (u, v) => { const a = u * 2 - 1; return [a * span / 2, yAt(a), (v - 0.5) * len, 0.55 + 0.3 * (1 - a * a), u * span * 1.2, v * len]; });
    ce.pop();
    if (ribs) {
      tr.push(x, 0, z, ry);
      const k = Math.max(1, Math.round(len / ribs));
      for (let i = 0; i <= k; i++) {
        const zz = -len / 2 + 0.3 + i * (len - 0.6) / k;
        if (!single && (i === 0 || i === k)) continue;
        rib(tr, span, zz, a => yAt(a), 0.5, 0.35, n);
      }
      tr.pop();
    }
    return yAt;
  };
  const cap = (x, z, ry, span, yAt) => { // fills the lunette above an end wall
    wa.push(x, 0, z, ry);
    wa.sheet(10, 1, (u, v) => { const a = u * 2 - 1, y = v ? yAt(a) : H; return [a * span / 2, y, 0, 0.6, a * span / 2, -y]; });
    wa.pop();
  };

  if (vault && single) {
    const q = L.rects[0], cw = q.x1 - q.x0, ch = q.z1 - q.z0, along = ch >= cw, span = along ? cw : ch, len = along ? ch : cw, cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2, up = rise(span);
    const yAt = barrel(cx, cz, along ? 0 : H2, span, len, up, d.style === 'dungeon' ? 6 : 8); w.top = H + up;
    w.ceilAt = (x, z) => yAt(clamp((along ? x - cx : z - cz) / (span / 2), -1, 1));
    if (!L.open) { if (along) { cap(cx, q.z0, 0, span, yAt); cap(cx, q.z1, Math.PI, span, yAt); } else { cap(q.x0, cz, H2, span, yAt); cap(q.x1, cz, -H2, span, yAt); } }
  } else if (vault && R.length) {
    for (const r of R) barrel(r.x, r.z, r.ry, r.span, r.len, rise(r.span), 4.5);
    // rooms: a raised cove
    for (const q of L.rects) {
      if (q.tag === 'hall' || (q.tag === 'nook' && q.x1 - q.x0 !== q.z1 - q.z0)) continue;
      const cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2, hx = (q.x1 - q.x0) / 2, hz = (q.z1 - q.z0) / 2, up = Math.min(2.6, hx * 0.4) * vault, n = w.q.detail ? 8 : 4;
      const y = (a, b) => H + up * Math.pow(Math.max(0, (1 - Math.pow(Math.abs(a), 3)) * (1 - Math.pow(Math.abs(b), 3))), 0.5);
      ce.sheet(n, n, (u, v) => { const a = u * 2 - 1, b = v * 2 - 1; return [cx + a * hx, y(a, b), cz + b * hz, 0.55 + 0.3 * (1 - Math.max(Math.abs(a), Math.abs(b))), cx + a * hx, cz + b * hz]; });
      w.top = Math.max(w.top, H + up);
      // diagonal ribs
      if (w.q.detail && hx > 4) for (const s of [-1, 1]) { const pts = []; for (let i = 0; i <= 10; i++) { const a = i / 5 - 1; pts.push([cx + a * hx * 0.98, y(a * 0.98, s * a * 0.98) - 0.08, cz + s * a * hz * 0.98]); } tr.tube(pts, 0.2, 5); }
      tr.cyl(cx, H + up - 0.35, cz, 0.35, 0.6, 0.4, 8);
    }
    // anything the vaults leave open
    for (const c of C) { const mx = (c.x0 + c.x1) / 2, mz = (c.z0 + c.z1) / 2; if (!R.some(r => Math.abs(mx - r.x) < (r.along ? r.span : r.len) / 2 && Math.abs(mz - r.z) < (r.along ? r.len : r.span) / 2) && !L.rects.some(q => q.tag !== 'hall' && q.x1 - q.x0 === q.z1 - q.z0 && inside({ rects: [q] }, mx, mz))) grid(ce, [c.x0, H, c.z0], [c.x1 - c.x0, 0, 0], [0, 0, c.z1 - c.z0], 1, 1, ce.k); }
  } else flatCeil();

  // archways between corridor and room
  for (const m of M) {
    const stone = kind === 'stone', top = H + (stone && vault ? rise(m.span) + 0.3 : 0), off = 0.35;
    const ox = m.along ? 0 : m.s * off, oz = m.along ? m.s * off : 0;
    tr.push(m.x + ox, 0, m.z + oz, m.ry);
    if (stone) {
      const j = 0.45, spring = H - 1.5;
      for (const s of [-1, 1]) { tr.block(s * (m.span / 2 - j / 2 + 0.05), 0, 0, j + 0.1, spring, 0.9, 0.06, { lo: 0.6 }); tr.block(s * (m.span / 2 - j / 2), 0, 0, j + 0.3, 0.5, 1.1, 0.05, { lo: 0.6 }); tr.block(s * (m.span / 2 - j / 2), spring - 0.25, 0, j + 0.3, 0.25, 1.1, 0.04, { bottom: true }); tr.box(s * (m.span / 2 - j / 2 + 0.1), spring, 0, j + 0.2, top - spring, 0.8); }
      tr.spandrel(m.span - j * 2 + 0.1, spring, 1.35, top, 0.8, w.q.detail ? 11 : 7, { ring: w.q.detail ? 0.4 : 0 });
    } else {
      tr.box(0, H - 0.7, 0, m.span, 0.7, 0.6, { bottom: true });
      for (const s of [-1, 1]) tr.box(s * (m.span / 2 - 0.15), 0, 0, 0.3, H, 0.6, { lo: 0.7, shut: 't' });
    }
    tr.pop();
  }

  const dungeon = kind === 'stone' || kind === 'concrete' || kind === 'timber' || kind === 'shed';
  // quoins wrap the outside corners where one wall turns into the next
  if (kind === 'stone' || kind === 'concrete') for (const e of E) {
    const cx = e.bx, cz = e.bz;
    if (!inside(L, cx + e.dx * 0.3 - e.nx * 0.3, cz + e.dz * 0.3 - e.nz * 0.3) || !inside(L, cx + e.dx * 0.3 + e.nx * 0.3, cz + e.dz * 0.3 + e.nz * 0.3)) continue;
    if (M.some(m => Math.hypot(m.x - cx, m.z - cz) < m.span / 2 + 1.2)) continue;
    const ix = -(e.dx + e.nx), iz = -(e.dz + e.nz), out = 0.12; // toward the inside of the masonry
    const quoin = (y, h, sx, sz, o = out) => tr.block(cx + ix * (sx / 2 - o), y, cz + iz * (sz / 2 - o), sx, h, sz, 0.05, { bottom: y > 0, lo: y < 1 ? 0.7 : 0.95, shut: 'td' });
    if (kind === 'stone' && hi) { const n = Math.round(H / 0.6), c = H / n; for (let i = 0; i < n; i++) quoin(i * c, c, i % 2 ? 1.0 : 0.7, i % 2 ? 0.7 : 1.0); }
    else quoin(0, H, 0.7, 0.7, 0.08);
  }
  for (const e of E) {
    const nu = Math.max(1, Math.round(e.len / seg)), nv = Math.max(2, Math.round(H / seg));
    grid(wa, [e.ax, 0, e.az], [e.bx - e.ax, 0, e.bz - e.az], [0, H, 0], nu, nv, wa.k, (x, y) => 0.55 + 0.45 * clamp(Math.min(y, H - y) / 1.5, 0, 1));
    const ry = Math.atan2(e.nx, e.nz), mx = (e.ax + e.bx) / 2, mz = (e.az + e.bz) / 2;
    const pier = (x, gap) => { const px = mx + Math.cos(ry) * x, pz = mz - Math.sin(ry) * x; w.piers.push({ x: px, z: pz, ry, gap, e }); };
    tr.push(mx, 0, mz, ry);
    const step = d.bay || (d.style === 'dungeon' ? 6 : 8), n = Math.floor(e.len / step + 0.3);
    const bays = fn => { if (e.len < 5 || n < 1) return; const g = (e.len - 0.8) / n; for (let i = 0; i <= n; i++) { const x = -e.len / 2 + 0.4 + i * g; if (d.style !== 'dungeon' && Math.abs(x) < 3 && e.nz < -0.5) continue; fn(x, g); pier(x, g); } };
    if (kind === 'stone') {
      tr.box(0, 0, 0.08, e.len, 0.45, 0.16, { lo: 0.6, shut: 'b' }); tr.box(0, 0.45, 0.05, e.len, 0.08, 0.1);
      tr.box(0, H - 0.45, 0.2, e.len, 0.45, 0.4, { bottom: true, shut: 'bt' }); tr.box(0, H - 0.65, 0.1, e.len, 0.2, 0.2, { bottom: true, shut: 'bt' });
      bays(x => pilaster(tr, x, H, 0.55, 0.8, hi ? R2 : null));
      if (hi) {
        for (let x = -e.len / 2 + 0.5; x < e.len / 2 - 0.3; x += 1.1) tr.box(x, H - 0.95, 0.14, 0.28, 0.32, 0.28, { bottom: true, shut: 'bt', skip: 'tb' }); // dentils under the cornice
        // odd stones standing out of the wall, above head height where nothing is hung or painted
        if (H > 4.8 && e.len > 2) { wa.push(mx, 0, mz, ry);
          for (let i = 0, k = Math.floor(e.len * (H - 4.4) / 2.5); i < k; i++) { const sw = R2.range(0.4, 0.9), sh = R2.range(0.28, 0.45), o = R2.range(0.04, 0.1); wa.box(R2.range(-e.len / 2 + 0.6, e.len / 2 - 0.6), R2.range(3.3, H - 1.5), o / 2 - 0.05, sw, sh, o + 0.1, { bottom: true, shut: 'b', skip: 'b' }); }
          wa.pop(); }
      }
      // blind arcading in the larger halls
      if (d.style !== 'dungeon' && n > 1 && e.len > 12) { const g = (e.len - 0.8) / n; for (let i = 0; i < n; i++) { const x = -e.len / 2 + 0.4 + (i + 0.5) * g; if (Math.abs(x) < 4.5 && e.nz < -0.5) continue; tr.push(x, 0, 0.12); tr.spandrel(g - 0.8, H - 1.2 - (g - 0.8) * 0.3, (g - 0.8) * 0.3, H - 0.6, 0.24, 9, { noBack: true, ring: w.q.detail ? 0.35 : 0 }); tr.pop(); } }
    } else if (kind === 'concrete') {
      tr.box(0, 0, 0.06, e.len, 0.3, 0.12, { lo: 0.7 });
      bays(x => {
        tr.block(x, 0, 0.2, 0.7, H, 0.5, 0.04, { lo: 0.7, shut: 'bt' });
        tr.block(x, 0, 0.24, 0.9, 0.5, 0.58, 0.05, { lo: 0.6, shut: 'b' }); tr.block(x, H - 0.5, 0.3, 0.9, 0.5, 0.7, 0.05, { bottom: true, shut: 'bt' }); // footing and haunch
        if (hi) { const g = w.geo('trim', ['plate', 1, [0.9, 0.7, 0.25]]); g.push(mx, 0, mz, ry); for (const s of [-1, 1]) g.box(x + s * 0.33, 0.5, 0.44, 0.08, 1.3, 0.06, { c: 0.012 }); g.pop(); } // corner guards
      });
      if (d.pipes !== false) {
        const pg = w.geo('trim', ['rust', 2, [0.7, 0.65, 0.6]]); pg.push(mx, 0, mz, ry);
        pg.tube([[-e.len / 2, H - 0.5, 0.62], [e.len / 2, H - 0.5, 0.62]], 0.12, 8); pg.tube([[-e.len / 2, H - 0.85, 0.58], [e.len / 2, H - 0.85, 0.58]], 0.06, 6);
        for (let x = -e.len / 2 + 1.5; x < e.len / 2; x += 3) {
          pg.box(x, H - 1.0, 0.55, 0.06, 0.7, 0.25, { bottom: true });
          if (hi) { pg.box(x, H - 1.0, 0.3, 0.06, 0.06, 0.6, { bottom: true }); pg.push(x + 1.2, H - 0.5, 0.62, 0, 0, H2); pg.lathe([[0, -0.04], [0.17, -0.04], [0.17, 0.04], [0, 0.04]], 10); pg.pop(); } // bracket arm and flange
        }
        if (hi) pg.tube([[-e.len / 2, H - 1.15, 0.5], [e.len / 2, H - 1.15, 0.5]], 0.025, 5); // conduit
        pg.pop();
      }
    } else if (kind === 'timber') {
      tr.box(0, 0, 0.1, e.len, 0.35, 0.2, { lo: 0.6 }); tr.box(0, H * 0.5, 0.1, e.len, 0.3, 0.2, { bottom: true }); tr.box(0, H - 0.4, 0.15, e.len, 0.4, 0.3, { bottom: true });
      if (hi) for (let x = -e.len / 2 + 0.8; x < e.len / 2 - 0.5; x += 1.65) tr.box(x, H * 0.5 + 0.3, 0.06, 0.14, H * 0.5 - 0.7, 0.12, { shut: 'btd', skip: 'b' }); // studs
      bays(x => {
        tr.box(x, 0, 0.18, 0.4, H, 0.36, { lo: 0.6 });
        for (const s of [-1, 1]) if (Math.abs(x + s) < e.len / 2) { tr.push(x + s * 0.75, H - 1.0, 0.18, 0, 0, -s * 0.785); tr.box(0, -0.9, 0, 0.22, 1.8, 0.22, { bottom: true }); tr.pop(); }
      });
    } else if (kind === 'shed') {
      tr.box(0, 0, 0.08, e.len, 0.5, 0.16, { lo: 0.7 });
      bays(x => { tr.box(x, 0, 0.2, 0.12, H, 0.4); tr.box(x, 0, 0.42, 0.5, H, 0.06); tr.box(x, 0, 0.03, 0.5, H, 0.06); });
      tr.box(0, H - 0.5, 0.25, e.len, 0.5, 0.3, { bottom: true }); tr.box(0, H - 0.56, 0.25, e.len, 0.06, 0.42, { bottom: true });
      if (hi) for (let y = 4; y < H - 1; y += 2.5) tr.box(0, y, 0.1, e.len, 0.16, 0.14, { bottom: true }); // girts
    } else if (kind === 'room') {
      // mouldings in stepped profiles
      tr.box(0, 0, 0.03, e.len, 0.16, 0.06, { c: 0.012 }); tr.box(0, 0.16, 0.02, e.len, 0.04, 0.04, { c: 0.01 });
      tr.box(0, H - 0.12, 0.05, e.len, 0.12, 0.1, { bottom: true, c: 0.015 }); tr.box(0, H - 0.05, 0.09, e.len, 0.05, 0.18, { bottom: true, c: 0.012 }); tr.box(0, H - 0.18, 0.025, e.len, 0.06, 0.05, { bottom: true, c: 0.01 });
      if (d.wainscot) { const g = w.geo('trim', d.wainscot); g.push(mx, 0, mz, ry); g.box(0, 0, 0.02, e.len, 1.05, 0.04, { lo: 0.7, flat: true }); g.pop(); tr.box(0, 1.05, 0.04, e.len, 0.07, 0.08, { bottom: true, c: 0.015 }); tr.box(0, 1.1, 0.05, e.len, 0.03, 0.1, { bottom: true, c: 0.01 }); }
      else if (d.rail !== false) tr.box(0, 1.0, 0.03, e.len, 0.08, 0.06, { bottom: true, c: 0.015 });
    }
    tr.pop();
  }

  // roof structure
  if (!(vault && (single || R.length)) && dungeon) for (const q of L.rects) {
    const cw = q.x1 - q.x0, ch = q.z1 - q.z0, along = ch >= cw, len = along ? ch : cw, span = along ? cw : ch, step = d.bay || 6;
    for (let t = step / 2; t < len; t += step) {
      tr.push(along ? (q.x0 + q.x1) / 2 : q.x0 + t, 0, along ? q.z0 + t : (q.z0 + q.z1) / 2, along ? 0 : H2);
      if (kind === 'shed' || (kind === 'timber' && H > 6)) { // open truss
        const dep = Math.min(1.6, span * 0.08), k = Math.round(span / 2.5);
        tr.box(0, H - dep, 0, span, 0.18, 0.2, { bottom: true }); tr.box(0, H - 0.2, 0, span, 0.2, 0.2, { bottom: true });
        if (hi) for (let i = 1; i < k; i++) { const x0 = -span / 2 + i * span / k; tr.box(x0, H - dep, 0, 0.08, dep, 0.08); tr.box(x0, H - dep + (i % 2 ? 0.05 : dep - 0.4), 0, 0.4, 0.3, 0.24, { bottom: true }); } // posts and gusset plates
        for (let i = 0; i < k; i++) { const x0 = -span / 2 + i * span / k, dx = span / k, l = Math.hypot(dx, dep); tr.push(x0 + dx / 2, H - dep / 2, 0, 0, 0, (i % 2 ? 1 : -1) * Math.atan2(dx, dep)); tr.box(0, -l / 2, 0, 0.1, l, 0.1); tr.pop(); }
      } else { tr.box(0, H - 0.45, 0, span, 0.45, 0.5, { bottom: true, skip: 't' }); if (hi && kind === 'concrete') for (const s of [-1, 1]) tr.box(s * (span / 2 - 0.5), H - 0.8, 0, 1.0, 0.36, 0.5, { bottom: true, skip: 't' }); }
      tr.pop();
    }
    if ((kind === 'shed' || kind === 'timber') && single) for (let x = -span / 2 + 3; x < span / 2 - 1; x += 4) { if (along) tr.box((q.x0 + q.x1) / 2 + x, H - 0.2, (q.z0 + q.z1) / 2, 0.15, 0.2, len, { bottom: true }); else tr.box((q.x0 + q.x1) / 2, H - 0.2, (q.z0 + q.z1) / 2 + x, len, 0.2, 0.15, { bottom: true }); }
  }
  if (kind === 'room' && d.beams) { const q = L.rects[0]; for (let x = q.x0 + 1.3; x < q.x1 - 0.5; x += 2.6) tr.box(x, H - 0.3, 0, 0.28, 0.3, q.z1 - q.z0, { bottom: true, skip: 't' }); tr.box(0, H - 0.42, 0, q.x1 - q.x0, 0.42, 0.4, { bottom: true, skip: 't' }); }
  if (kind === 'concrete' && d.ducts !== false) for (const r of (single ? L.rects.map(q => ({ x: (q.x0 + q.x1) / 2, z: (q.z0 + q.z1) / 2, len: Math.max(q.x1 - q.x0, q.z1 - q.z0), span: Math.min(q.x1 - q.x0, q.z1 - q.z0), ry: q.z1 - q.z0 >= q.x1 - q.x0 ? 0 : H2 })) : R)) {
    const g = w.geo('trim', ['plate', 2, [0.8, 0.8, 0.85]]); g.push(r.x, 0, r.z, r.ry);
    for (const o of r.span > 16 ? [-0.25, 0.25] : [0.22]) { g.box(r.span * o, H - 1.0, 0, 0.8, 0.5, r.len, { bottom: true, skip: 't' }); for (let z = -r.len / 2 + 1; z < r.len / 2; z += 2.5) { g.box(r.span * o, H - 1.03, z, 0.86, 0.56, 0.06, { bottom: true, skip: 't' }); if (hi) for (const s of [-1, 1]) g.box(r.span * o + s * 0.46, H - 1.08, z + 0.3, 0.03, 1.08, 0.03); if (hi) g.box(r.span * o, H - 1.1, z + 0.3, 1.0, 0.05, 0.06, { bottom: true }); } }
    g.pop();
  }
}

function rib(g, span, z, yAt, wd, th, n) {
  for (let i = 0; i < n; i++) {
    const a = i / n * 2 - 1, b = (i + 1) / n * 2 - 1, xa = a * span / 2, xb = b * span / 2, ya = yAt(a), yb = yAt(b), ia = xa * (1 - th / (span / 2) * Math.abs(a)), ib = xb * (1 - th / (span / 2) * Math.abs(b));
    if (g.solid) { // each length of the rib is a voussoir of its own
      const dx = ib - ia, dy = yb - ya, l = Math.hypot(dx, dy) || 1, nx = -dy / l * th * 0.6, ny = dx / l * th * 0.6;
      g.beam([ia + nx, ya - th + ny, z], [ib + nx, yb - th + ny, z], wd, th * 1.2, { ext: 0.12, shut: 'lrt', skip: 'lrt', c: 0.04, off: i * 0.3 });
      continue;
    }
    const k = g.k, uv = [i * 0.3, 0, i * 0.3 + 0.8 * k, wd * k];
    g.quad([ia, ya - th, z + wd / 2], [ia, ya - th, z - wd / 2], [ib, yb - th, z - wd / 2], [ib, yb - th, z + wd / 2], uv);
    g.quad([ia, ya - th, z + wd / 2], [ib, yb - th, z + wd / 2], [xb, yb + 0.1, z + wd / 2], [xa, ya + 0.1, z + wd / 2], uv);
    g.quad([ib, yb - th, z - wd / 2], [ia, ya - th, z - wd / 2], [xa, ya + 0.1, z - wd / 2], [xb, yb + 0.1, z - wd / 2], uv);
  }
}

/** Points and outward normals around a rounded rectangle. */
function outline(X, Z, rc, n) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU, sx = Math.sin(a), sz = Math.cos(a);
    const t = Math.min(Math.abs(sx) > 1e-6 ? X / Math.abs(sx) : 1e9, Math.abs(sz) > 1e-6 ? Z / Math.abs(sz) : 1e9);
    let x = sx * t, z = sz * t; const cx = clamp(x, -X + rc, X - rc), cz = clamp(z, -Z + rc, Z - rc), dx = x - cx, dz = z - cz, l = Math.hypot(dx, dz) || 1;
    x = cx + dx / l * rc; z = cz + dz / l * rc; pts.push([x, z, dx / l, dz / l]);
  }
  return pts;
}

function cave(w, wa, R2) {
  const L = w.L, q = L.rects[0], X = q.x1, Z = q.z1, H = L.h, n = w.q.detail ? 96 : 48, nv = w.q.detail ? 14 : 7, up = w.def.dome ?? 6;
  const P = outline(X + 9, Z + 9, 16, n);
  // floor beyond the walkable square
  w.geo('floor').sheet(1, 1, (u, v) => [(u * 2 - 1) * (X + 14), -0.02, (1 - v * 2) * (Z + 14), 0.6, (u * 2 - 1) * (X + 14), (1 - v * 2) * (Z + 14)]);
  const per = 4 * (X + Z);
  const at = (u, v) => {
    const i = Math.round(u * n) % n, [x, z, nx, nz] = P[i];
    const s = u * per, bulge = noise2(s * 0.12, v * 2.2) * 1.6 + noise2(s * 0.5 + 9, v * 6) * 0.5;
    // walls lean in and close over into a roof
    const k = v < 0.45 ? 1 : Math.cos((v - 0.45) / 0.55 * H2), y = v < 0.45 ? v / 0.45 * H * 0.7 - 0.5 : H * 0.7 - 0.5 + Math.sin((v - 0.45) / 0.55 * H2) * (H * 0.3 + up);
    const o = bulge * (v < 0.05 ? 0.3 : 1) + 1.2;
    return [(x + nx * o) * k, y + (v > 0.45 ? bulge * 0.6 : 0), (z + nz * o) * k, 0.5 + 0.5 * clamp(0.5 - bulge * 0.3, 0, 1), s, -y - (1 - k) * X];
  };
  wa.sheet(n, nv, at, true);
  w.top = H + up; w.outline = P;
  // stalactites and outcrops break up the outline of the cavern
  const k = w.q.detail ? 46 : 16;
  for (let i = 0; i < k; i++) {
    const [x, y, z] = at(R2(), R2.range(0.62, 0.93)), len = R2.range(1.2, 4), r = len * R2.range(0.14, 0.24);
    wa.lathe([[0, -len, 0.9], [r * 0.35, -len * 0.55, 0.8], [r * 0.6, -len * 0.25, 0.7], [r * 1.3, 0.8, 0.5]], 7, 0, TAU, { x, y, z, flat: true });
  }
  for (let i = 0; i < k * 0.6; i++) {
    const [x, , z] = at(R2(), 0.05), len = R2.range(2, 6), r = len * R2.range(0.2, 0.35), f = R2.range(0.93, 0.99);
    wa.lathe([[r * 1.3, -0.5, 0.5], [r, len * 0.3, 0.8], [r * 0.55, len * 0.65, 1], [0, len, 1]], 7, 0, TAU, { x: x * f, z: z * f, flat: true });
  }
}

function dome(w, ce, wa, tr) {
  const L = w.L, q = L.rects[0], R = Math.hypot(q.x1, q.z1) + 1, H = L.h * 0.6, up = w.def.dome ?? 10, n = w.q.detail ? 64 : 32;
  w.geo('floor').sheet(1, 1, (u, v) => [(u * 2 - 1) * R, -0.02, (1 - v * 2) * R, 0.6, (u * 2 - 1) * R, (1 - v * 2) * R]);
  wa.lathe([[R, 0, 0.6], [R, H * 0.5, 1], [R, H, 0.8]], n, 0, TAU, { flip: true });
  const prof = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * H2; prof.push([Math.max(0.01, R * Math.cos(a)), H + up * Math.sin(a), 0.8 - i * 0.03]); }
  ce.lathe(prof, n, 0, TAU, { flip: true, smooth: true });
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, s = Math.sin(a), c = Math.cos(a); tr.tube([[s * (R - 0.3), 0, c * (R - 0.3)], ...prof.slice(0, 10).map(([r, y]) => [s * (r - 0.3), y - 0.2, c * (r - 0.3)])], 0.45, 6); }
  tr.lathe([[R - 0.1, H - 0.4], [R - 0.6, H - 0.2], [R - 0.6, H + 0.3], [R - 0.1, H + 0.5]], n, 0, TAU, { flip: true });
  w.top = H + up; w.domeR = R; w.domeH = H;
}
