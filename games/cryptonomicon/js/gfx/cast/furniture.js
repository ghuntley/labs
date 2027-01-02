// What a finished set offers people: seats, tables and fires. Furniture is measured from its
// own geometry, so replaced models and new ones with telling names are found too.
import { inside } from '../../../core/nav.js';

const SEAT = /chair|sofa|couch|pew|bench|stool|seat|throne|settee|loveseat|monobloc/i;
const TABLE = /table|desk|counter|workbench/i;
const NOT = /turntable|lamp|top|tablet|timetable|stable|cloth/i;
const FIRE = /campfire|bonfire|firepit/i;

// Height of the surface seen from above, on a grid over the model's footprint.
export function heightMap(P, I, cell = 0.04) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, top = 0;
  for (let i = 0; i < P.length; i += 3) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); z0 = Math.min(z0, P[i + 2]); z1 = Math.max(z1, P[i + 2]); top = Math.max(top, P[i + 1]); }
  cell = Math.max(cell, Math.max(x1 - x0, z1 - z0) / 80);
  const w = Math.max(1, Math.ceil((x1 - x0) / cell)), d = Math.max(1, Math.ceil((z1 - z0) / cell)), H = new Float32Array(w * d);
  const n = I ? I.length : P.length / 3;
  for (let t = 0; t < n; t += 3) {
    const a = (I ? I[t] : t) * 3, b = (I ? I[t + 1] : t + 1) * 3, c = (I ? I[t + 2] : t + 2) * 3;
    const ax = (P[a] - x0) / cell, az = (P[a + 2] - z0) / cell, bx = (P[b] - x0) / cell, bz = (P[b + 2] - z0) / cell, cx = (P[c] - x0) / cell, cz = (P[c + 2] - z0) / cell;
    const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    for (const o of [a, b, c]) { const k = Math.min(d - 1, ((P[o + 2] - z0) / cell) | 0) * w + Math.min(w - 1, ((P[o] - x0) / cell) | 0); if (P[o + 1] > H[k]) H[k] = P[o + 1]; }
    if (Math.abs(den) < 1e-9) continue;
    for (let j = Math.max(0, Math.floor(Math.min(az, bz, cz))); j <= Math.min(d - 1, Math.ceil(Math.max(az, bz, cz))); j++)
      for (let i = Math.max(0, Math.floor(Math.min(ax, bx, cx))); i <= Math.min(w - 1, Math.ceil(Math.max(ax, bx, cx))); i++) {
        const px = i + 0.5, pz = j + 0.5, u = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / den, v = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / den, q = 1 - u - v;
        if (u < -0.05 || v < -0.05 || q < -0.05) continue;
        const y = u * P[a + 1] + v * P[b + 1] + q * P[c + 1]; if (y > H[j * w + i]) H[j * w + i] = y;
      }
  }
  return { x0, x1, z0, z1, top, w, d, cell, H, at: (x, z) => { const i = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell); return i < 0 || j < 0 || i >= w || j >= d ? 0 : H[j * w + i]; } };
}
const quantile = (l, q) => { if (!l.length) return 0; l.sort((a, b) => a - b); return l[Math.min(l.length - 1, Math.floor(l.length * q))]; };

// -> { kind, ... } in model space, or null
export function measure(name, P, I) {
  const kind = FIRE.test(name) ? 'fire' : NOT.test(name) ? null : TABLE.test(name) ? 'table' : SEAT.test(name) ? 'seat' : null;
  if (!kind) return null;
  const M = heightMap(P, I), W = M.x1 - M.x0, D = M.z1 - M.z0, cx = (M.x0 + M.x1) / 2, cz = (M.z0 + M.z1) / 2;
  if (kind === 'fire') return { kind, cx, cz, r: Math.max(W, D) / 2 };
  const cells = (f) => { const l = []; for (let j = 0; j < M.d; j++) for (let i = 0; i < M.w; i++) { const h = M.H[j * M.w + i]; if (h > 0.05 && f((i + 0.5) / M.w - 0.5, (j + 0.5) / M.d - 0.5)) l.push(h); } return l; };
  if (kind === 'table') {
    const h = quantile(cells((u, v) => Math.abs(u) < 0.4 && Math.abs(v) < 0.4), 0.5);
    const corner = M.at(cx + W * 0.42, cz + D * 0.42);
    return { kind, cx, cz, hw: W / 2, hd: D / 2, h, round: corner < h * 0.5 && Math.abs(W - D) < 0.2 };
  }
  const soft = /sofa|couch|arm|settee|love/i.test(name), h = quantile(cells((u, v) => Math.abs(u) < 0.2 && Math.abs(v) < 0.2), soft ? 0.15 : 0.25) - (soft ? 0.03 : 0);
  if (h < 0.2) return null;
  // the backrest is the tall side; people face away from it
  let bx = 0, bz = 0, nb = 0;
  for (let j = 0; j < M.d; j++) for (let i = 0; i < M.w; i++) if (M.H[j * M.w + i] > Math.max(h + 0.15, M.top - 0.12)) { bx += (i + 0.5) / M.w - 0.5; bz += (j + 0.5) / M.d - 0.5; nb++; }
  let yaw = null;
  if (nb && M.top > h + 0.18) {
    bx /= nb; bz /= nb;
    if (W > D * 1.6 || Math.abs(bz) >= Math.abs(bx)) { if (Math.abs(bz) > 0.08) yaw = bz < 0 ? 0 : Math.PI; }
    else if (Math.abs(bx) > 0.08) yaw = bx < 0 ? Math.PI / 2 : -Math.PI / 2;
  }
  const f = yaw ?? 0, fx = Math.round(Math.sin(f)), fz = Math.round(Math.cos(f)), len = fx ? D : W, dep = fx ? W : D;
  // walk from the middle to the front edge and back to the backrest
  const along = t => M.at(cx + fx * t, cz + fz * t);
  let front = 0, back = 0;
  for (let t = 0; t < dep / 2; t += M.cell / 2) if (along(t) > h - 0.12) front = t;
  for (let t = 0; t > -dep / 2; t -= M.cell / 2) { if (along(t) > h + 0.15) break; back = t; }
  const n = Math.max(1, Math.floor((len + 0.1) / 0.8)), sit = yaw === null ? 0 : Math.min((front + back) / 2 + 0.03, Math.max(back + 0.16, front - 0.22));
  const spots = [];
  for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * Math.min(0.9, (len - 0.2) / n); spots.push([cx + fx * sit + fz * o, cz + fz * sit - fx * o]); }
  return { kind, cx, cz, hw: W / 2, hd: D / 2, h, yaw, spots, soft };
}

const cache = new WeakMap();
export function measureModel(def) {
  if (!def) return null;
  if (!cache.has(def)) cache.set(def, measure(def.name, def.g.attributes.position.array, def.g.index?.array));
  return cache.get(def);
}

// A table as an oriented box on the floor.
export function tableAt(x, z, ry, hw, hd, h, o = {}) { return { x, z, ry, hw, hd, h, c: Math.cos(ry), s: Math.sin(ry), seats: [], ...o }; }
export const toWorld = (t, lx, lz) => ({ x: t.x + lx * t.c + lz * t.s, z: t.z - lx * t.s + lz * t.c });
export const toLocal = (t, x, z) => { const dx = x - t.x, dz = z - t.z; return [dx * t.c - dz * t.s, dx * t.s + dz * t.c]; };
export const overTable = (t, x, z, pad = 0) => t.round ? Math.hypot(x - t.x, z - t.z) < t.hw + pad : inside(t, x, z, pad);

// S: a built set. lib: Map of model definitions.
export function survey(S, lib) {
  const out = { seats: [], tables: [], fires: [] }, B = S.bounds;
  const near = (x, z, m = 0.3) => x > B.x0 - m && x < B.x1 + m && z > B.z0 - m && z < B.z1 + m;
  const floor = (x, z) => S.height(x, z);
  const items = S.b?.items || [];
  const raw = [];
  for (const it of items) {
    if (it.tilted || !near(it.x, it.z, 3)) continue;
    const m = measureModel(lib.get(it.name)); if (!m) continue;
    const y = floor(it.x, it.z); if (Math.abs(it.y - y) > 0.15) continue;
    const c = Math.cos(it.ry), s = Math.sin(it.ry), W = (lx, lz) => ({ x: it.x + (lx * c + lz * s) * it.s, z: it.z + (-lx * s + lz * c) * it.s });
    const o = W(m.cx, m.cz), h = m.h * it.s;
    if (m.kind === 'fire') { if (near(o.x, o.z)) out.fires.push({ x: o.x, z: o.z, r: m.r * it.s }); }
    else if (m.kind === 'table') {
      // anything large resting on top rules the table out
      const t = tableAt(o.x, o.z, it.ry, m.hw * it.s, m.hd * it.s, h, { round: m.round, name: it.name, y });
      t.on = items.filter(q => q !== it && q.y > y + 0.4 && q.y < y + h + 0.3 && overTable(t, q.x, q.z, 0.05)).map(q => ({ x: q.x, z: q.z, r: Math.max(q.size[0], q.size[2]) * q.s / 2, h: q.size[1] * q.s, name: q.name }));
      if (t.on.some(q => q.r > 0.6 && q.h > 0.2)) continue;
      out.tables.push(t);
    } else if (m.kind === 'seat' && h > 0.3 && h < 0.7 && near(o.x, o.z)) {
      for (const [lx, lz] of m.spots) raw.push({ ...W(lx, lz), y, h, yaw: m.yaw === null ? null : it.ry + m.yaw, soft: m.soft, name: it.name });
    }
  }
  // tables and floor cushions built from boxes
  for (const b of S.indoor ? S.b?.slabs || S.b?.boxes || [] : []) {
    if (Math.abs(b.ax[1][1]) < 0.99 || b.P?.o?.shell) continue;
    const [x, , z] = b.c; if (!near(x, z)) continue;
    const y = floor(x, z), h = b.hi[1] - y, hw = b.half[0], hd = b.half[2], ry = Math.atan2(b.ax[2][0], b.ax[2][2]), lo = Math.min(hw, hd), hi = Math.max(hw, hd);
    if (h > 0.35 && h < 1.0 && lo > 0.25 && lo < 1.2 && hi < 4 && b.half[1] < 0.08 && S.cols.some(c => c.r === undefined && Math.hypot(c.x - x, c.z - z) < 0.05)) {
      if (out.tables.some(t => overTable(t, x, z))) continue;
      out.tables.push(tableAt(x, z, ry, hw, hd, h, { name: 'box', y, on: items.filter(q => q.y > y + 0.3 && Math.abs(q.y - b.hi[1]) < 0.1 && Math.hypot(q.x - x, q.z - z) < hi).map(q => ({ x: q.x, z: q.z, r: Math.max(q.size[0], q.size[2]) * q.s / 2, h: q.size[1] * q.s, name: q.name })) }));
    } else if (h > 0.04 && h < 0.2 && lo > 0.22 && hi < 0.4) raw.push({ x, z, y, h, yaw: null, floor: true, name: 'cushion' });
    else if (S.name === 'plane' && h > 0.4 && h < 0.62 && lo > 0.2 && lo < 0.4 && hi > 1 && S.cols.some(c => c.r === undefined && Math.hypot(c.x - x, c.z - z) < 0.05)) {
      // bench seats along the walls of a carriage, facing the aisle
      const t = tableAt(x, z, ry, hw, hd, h), along = hw > hd, n = Math.floor(hi * 2 / 0.9);
      for (let i = 0; i < n; i++) {
        const o = (i - (n - 1) / 2) * 0.9, p = along ? toWorld(t, o, 0) : toWorld(t, 0, o);
        let yaw = ry + (along ? 0 : Math.PI / 2); const mx = (B.x0 + B.x1) / 2 - x, mz = (B.z0 + B.z1) / 2 - z;
        if (Math.sin(yaw) * mx + Math.cos(yaw) * mz < 0) yaw += Math.PI;
        raw.push({ ...p, y, h, yaw, name: 'bench' });
      }
    }
  }
  for (const q of raw) {
    let best = null;
    for (const t of out.tables) {
      if (t.h < 0.35 || t.h > 1.05 || Math.hypot(t.x - q.x, t.z - q.z) > Math.max(t.hw, t.hd) + 1.5) continue;
      let yaw = q.yaw;
      if (yaw === null || !q.soft) {
        // square up to the nearest edge
        const [lx, lz] = toLocal(t, q.x, q.z);
        const sq = t.round ? Math.atan2(t.x - q.x, t.z - q.z) : t.ry + (Math.abs(lx) - t.hw > Math.abs(lz) - t.hd ? (lx > 0 ? -Math.PI / 2 : Math.PI / 2) : lz > 0 ? Math.PI : 0);
        if (yaw === null || Math.cos(sq - yaw) > 0.9) yaw = sq;
      }
      let gap = -1; for (let d = 0; d <= 1.3; d += 0.03) if (overTable(t, q.x + Math.sin(yaw) * d, q.z + Math.cos(yaw) * d)) { gap = d; break; }
      if (gap >= 0 && (!best || gap < best.gap)) best = { t, gap, yaw };
    }
    if (q.floor && !(best && best.t.h < 0.6 && best.gap < 0.8)) continue;
    if (best && best.gap < 1.0) {
      q.table = best.t; q.gap = best.gap; q.yaw = best.yaw;
      // drawn up close enough to rest the forearms on it
      if (!q.floor) { const mv = best.gap < 0.3 ? best.gap - 0.3 : best.t.h > 0.66 && best.t.h < 0.92 ? Math.min(q.soft ? 0.12 : 0.16, Math.max(0, best.gap - 0.32)) : 0; q.x += Math.sin(q.yaw) * mv; q.z += Math.cos(q.yaw) * mv; q.gap -= mv; }
      best.t.seats.push(q);
    } else if (q.yaw === null) continue;
    // room for the knees
    const kx = q.x + Math.sin(q.yaw) * 0.5, kz = q.z + Math.cos(q.yaw) * 0.5;
    if (!q.table && S.cols.some(c => inside(c, kx, kz, 0.1) && !inside(c, q.x, q.z, 0.1))) continue;
    if (!q.table && !near(kx, kz, 0)) continue;
    q.stand = S.nav.snap(q.table ? q.x - Math.sin(q.yaw) * 0.7 : q.x + Math.sin(q.yaw) * 0.8, q.table ? q.z - Math.cos(q.yaw) * 0.7 : q.z + Math.cos(q.yaw) * 0.8);
    if (Math.hypot(q.stand.x - q.x, q.stand.z - q.z) > 1.8) continue;
    out.seats.push(q);
  }
  for (const t of out.tables) t.seats = t.seats.filter(q => out.seats.includes(q));
  return out;
}
