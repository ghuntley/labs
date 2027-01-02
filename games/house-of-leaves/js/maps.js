// Builds a Level for a scene from a layout kind and a theme.
import { Level } from './level.js';
import { STYLES, BIOMES, LIGHTS } from './themes.js';
import { DIMS } from './propdims.js';
import { hash, clamp } from './util.js';

const PI = Math.PI;
const size = n => { const d = DIMS[n]; return { w: d[3] - d[0], h: d[4] - d[1], d: d[5] - d[2], top: d[4], back: -d[2] }; };

// ------------------------------------------------------------------ furnishing
function nearDoor(r, x, z, m = 2.2) { return r.doors.some(d => Math.abs(d.x - x) < d.w / 2 + m && Math.abs(d.z - z) < d.d / 2 + m); }
function overlaps(L, x0, z0, x1, z1) { return L.blocks.some(b => b.x0 < x1 && b.x1 > x0 && b.z0 < z1 && b.z1 > z0) || L.keep.some(k => k.x > x0 - k.r && k.x < x1 + k.r && k.z > z0 - k.r && k.z < z1 + k.r); }

// Place a prop with its back to wall `side` (0 N, 1 E, 2 S, 3 W) at fraction t.
export function onWall(L, r, side, t, name, o = {}) {
  const S = size(name), s = o.s || 1, gap = (o.gap ?? 0.12) + S.back * s, half = S.w * s / 2;
  let x, z, yaw;
  const along = (a, b) => clamp(a + (b - a) * t, a + half + 0.1, b - half - 0.1);
  if (side === 0) { x = along(r.x0, r.x1); z = r.z0 + gap; yaw = 0; }
  else if (side === 2) { x = along(r.x0, r.x1); z = r.z1 - gap; yaw = PI; }
  else if (side === 1) { x = r.x1 - gap; z = along(r.z0, r.z1); yaw = -PI / 2; }
  else { x = r.x0 + gap; z = along(r.z0, r.z1); yaw = PI / 2; }
  if (!o.force) {
    if ((side % 2 ? r.d : r.w) < S.w * s + 0.4) return null;
    if (o.snug) { if (r.doors.some(d => { const across = side % 2 ? d.d : d.w, off = side % 2 ? Math.abs(d.z - z) : Math.abs(d.x - x), out = side % 2 ? Math.abs(d.x - x) : Math.abs(d.z - z); return out < 2.2 && off < across / 2 + half + o.snug; })) return null; }
    else if (nearDoor(r, x, z, o.doorGap ?? 1.3 + half * 0.5)) return null;
    const hw = (side % 2 ? S.d : S.w) * s / 2, hd = (side % 2 ? S.w : S.d) * s / 2, mx = o.snug ? (side % 2 ? 0.1 : -0.06) : 0.1, mz = o.snug ? (side % 2 ? -0.06 : 0.1) : 0.1;
    if (!o.y && overlaps(L, x - hw - mx, z - hd - mz, x + hw + mx, z + hd + mz)) return null;
    if (o.y && L.props.some(p => p.wallMounted && Math.hypot(p.x - x, p.z - z) < (p.placed ? 1.2 : 0.5) + size(p.name).w * p.s / 2 + half)) return null;
    if (o.y && r.wins?.some(w => Math.hypot(w.x - x, w.z - z) < 1.2 + half)) return null;
    // nothing hangs behind a wardrobe
    if (o.y) { const fx = Math.sin(yaw), fz = Math.cos(yaw), ax = fz ? half : 0.5, az = fx ? half : 0.5, cx = x + fx * 0.4, cz = z + fz * 0.4; if (L.blocks.some(b => b.top > r.y + o.y + 0.15 && b.x0 < cx + ax && b.x1 > cx - ax && b.z0 < cz + az && b.z1 > cz - az)) return null; }
    if (!o.y && S.h * s > 1.3 && r.wins?.some(w => Math.hypot(w.x - x, w.z - z) < 1.2 + half)) return null;
  }
  return L.prop(name, x, z, yaw, { ...o, extra: o.y ? { wallMounted: true } : undefined });
}
// Things meant to hang on a wall.
export const HUNG = new Set(['photos', 'photos2', 'print', 'polaroids', 'wallnotes', 'drawings', 'painting', 'painting2', 'painting3', 'painting4', 'frame2', 'flash', 'neon', 'lifebuoy', 'wallcam', 'ivy']);
// The nearest clear stretch of wall in a room: a point on it and the way it faces.
export function wallSpot(L, r, x, z, half = 0.6, o = {}) {
  if (!r || r.out || r.open || r.own || r.round || r.isDoor) return null;
  let best = null, bs = 1e9;
  for (const [wx, wz, ax, az, len, nx, nz] of [[r.x0, r.z0, 1, 0, r.w, 0, 1], [r.x0, r.z1, 1, 0, r.w, 0, -1], [r.x0, r.z0, 0, 1, r.d, 1, 0], [r.x1, r.z0, 0, 1, r.d, -1, 0]]) {
    for (let t = half + 0.3; t <= len - half - 0.3 + 1e-6; t += 0.25) {
      const px = wx + ax * t, pz = wz + az * t; let sc = Math.hypot(px - x, pz - z);
      if (sc >= bs) continue;
      let ok = true;
      for (let u = -half - 0.4; u <= half + 0.41 && ok; u += 0.4) { const q = L.roomAt(px + ax * u - nx * 0.5, pz + az * u - nz * 0.5); if ((q && !q.out) || L.at(px + ax * u + nx * 0.5, pz + az * u + nz * 0.5) !== r.i) ok = false; }
      if (!ok) continue;
      if (r.wins?.some(w => Math.hypot(w.x - px, w.z - pz) < half + 1.1)) { if (!o.over) continue; sc += 20; }
      if (o.taken?.some(q => Math.hypot(q.x - px, q.z - pz) < half + (q.half || 0.8) + 0.2)) continue;
      if (o.stand && !(L.clear(px + nx * o.stand, pz + nz * o.stand, 0.35) && L.reach(px + nx * o.stand, pz + nz * o.stand) && L.clear(px + nx * 1.6, pz + nz * 1.6, 0.3))) continue;
      for (const b of L.blocks) if (b.top > r.y + (o.above ?? 1.1) && px + nx * 0.4 > b.x0 - (ax ? half : 0.4) && px + nx * 0.4 < b.x1 + (ax ? half : 0.4) && pz + nz * 0.4 > b.z0 - (az ? half : 0.4) && pz + nz * 0.4 < b.z1 + (az ? half : 0.4)) { sc += 6; break; }
      if (sc < bs) { bs = sc; best = { x: px, z: pz, nx, nz, yaw: Math.atan2(nx, nz), half }; }
    }
  }
  return best;
}
// Where things may be set down. Chairs, stoves and pianos are not shelves.
const TOPS = { desk: 0.79, writingdesk: 0.77, table: 0.77, smalltable: 0.76, counter: 0.92, cupboard: 0.92, sidetable: 0.55, nightstand: 0.7, dresser: 0.94, console: 0.95, commode: 1.2, cabinet: 1.18, cedartrunk: 0.67, winebarrel: 0.88, plinth: 1, filing: 1.35, schooldesk: 0.75, roundtable: 0.78 };
function onTop(L, p, name, o = {}) {
  if (!p || !TOPS[p.name]) return null;
  const S = size(p.name), c = Math.cos(p.yaw), n = Math.sin(p.yaw), u = clamp(o.dx || 0, -S.w * 0.35, S.w * 0.35), v = 0;
  return L.prop(name, p.x + u * c + v * n, p.z - u * n + v * c, p.yaw + (o.yaw || 0), { y: TOPS[p.name] * p.s, ghost: true, tint: o.tint, s: o.s });
}
// Lay pieces side by side along the walls, starting wherever the first will fit.
function lineUp(L, r, names) {
  const order = [0, 1, 3, 2].sort((a, b) => (b % 2 ? r.d : r.w) - (a % 2 ? r.d : r.w)), got = [];
  let side = 0, at = 0;
  for (const name of names) {
    const w = size(name).w; let p = null;
    for (let k = 0; k < 4 && !p; k++) {
      const sd = order[(side + k) % 4], len = sd % 2 ? r.d : r.w;
      for (let u = k ? 0.1 : Math.max(0.1, at); u + w <= len - 0.05 && !p; u += 0.2) {
        p = onWall(L, r, sd, (u + w / 2) / len, name, { snug: 0.35, gap: 0.04 });
        if (p) { side = (side + k) % 4; at = u + w + 0.02; got.push(p); }
      }
    }
  }
  return got;
}
function put(L, name, x, z, yaw = 0, o = {}) {
  const S = size(name), s = o.s || 1, c = Math.abs(Math.cos(yaw)), n = Math.abs(Math.sin(yaw));
  const hw = (S.w * c + S.d * n) * s / 2, hd = (S.w * n + S.d * c) * s / 2;
  const m = o.m ?? 0.5;
  if (!o.force && overlaps(L, x - hw - m, z - hd - m, x + hw + m, z + hd + m)) return null;
  return L.prop(name, x, z, yaw, o);
}

const SETS = {
  living(L, r, t) {
    onWall(L, r, 3, 0.36, 'fireplace', { force: true }); const fz = r.z0 + r.d * 0.36;
    const cx = r.x0 + Math.min(3.2, r.w / 2 - 0.8);
    put(L, 'rug', cx, fz, PI / 2, { tint: t, force: true, s: 1.2 });
    put(L, 'couch', cx + 1.5, fz, -PI / 2, { tint: t, force: true });
    put(L, 'armchair', cx - 0.3, fz - 1.9, 0.5); put(L, 'easy', cx - 0.6, fz + 2.0, PI - 0.5, { tint: '#7a6a50' });
    onTop(L, put(L, 'sidetable', cx, fz, 0.2, { force: true }), 'vase');
    put(L, 'floorlamp', r.x0 + 0.6, r.z0 + 0.6);
    L.fx.push({ k: 'fire', x: r.x0 + 0.55, y: r.y + 0.25, z: fz, s: 0.5 });
    L.light(r.x0 + 1.4, r.y + 0.8, fz, LIGHTS.CANDLE, 7, 1.2, { flicker: 1 });
  },
  command(L, r) {
    onWall(L, r, 3, 0.35, 'monitors', { force: true }); onWall(L, r, 3, 0.75, 'desk');
    L.light(r.x0 + 1.5, r.y + 1.5, r.z0 + r.d * 0.35, LIGHTS.BLUE, 6, 1.2);
    put(L, 'sleepbag', r.x1 - 1.5, r.z1 - 1.6, 0.3, { tint: '#6a4a30', ghost: true }); put(L, 'pack', r.x1 - 0.8, r.z0 + 1, 0.5, { tint: '#8a3a20' });
    put(L, 'spool', r.cx + 1, r.z0 + 1.2); put(L, 'halogen', r.x1 - 1, r.cz, -PI / 2);
  },
  kitchen(L, r) {
    // one working run: fridge, worktop, range, sink
    const own = L.props.some(p => p.placed && /fridge/.test(p.name) && L.at(p.x, p.z) === r.i);
    lineUp(L, r, [...(own ? [] : ['fridge']), 'cupboard', 'range', 'counter', 'cupboard', 'cupboard']);
    const tb = put(L, 'table', r.cx, r.cz + 0.6);
    if (tb) { for (const dx of [-0.5, 0.5]) { put(L, 'woodchair', tb.x + dx, tb.z - 0.8, 0, { force: true, ghost: true }); put(L, 'woodchair', tb.x + dx, tb.z + 0.8, PI, { force: true, ghost: true }); } onTop(L, tb, 'fruitbowl'); L.keep.push({ x: tb.x, z: tb.z, r: 2.2 }); }
  },
  bedroom(L, r, t) {
    const side = [0, 1, 3, 2].find(s => onWall(L, r, s, 0.5, 'bed', { tint: t }));
    if (side !== undefined) for (const k of [0.5 - 1.4 / (side % 2 ? r.d : r.w), 0.5 + 1.4 / (side % 2 ? r.d : r.w)]) onTop(L, onWall(L, r, side, k, 'nightstand'), 'tablelamp');
  },
  kids(L, r, t) {
    onWall(L, r, 3, 0.25, 'kidbed', { tint: '#4a6a9a' }); onWall(L, r, 3, 0.75, 'kidbed', { tint: '#a84a4a' });
    onWall(L, r, 1, 0.3, 'kidbed', { tint: t });
    put(L, 'rug', r.cx, r.cz, 0, { tint: '#a08040', force: true, s: 0.8 });
  },
  study(L, r) { const d = put(L, 'writingdesk', r.cx, r.cz - 0.5) || onWall(L, r, 0, 0.5, 'writingdesk'); onTop(L, d, 'tablelamp', { dx: -0.4 }); onTop(L, d, 'paperstack', { dx: 0.3 }); if (d) put(L, 'woodchair', d.x, d.z + 0.8, PI); },
  studio(L, r, t) { onWall(L, r, 3, 0.3, 'mattress', { tint: t }); const d = onWall(L, r, 0, 0.6, 'writingdesk'); onTop(L, d, 'paperstack'); onTop(L, d, 'candle', { dx: 0.5 }); onWall(L, r, 1, 0.5, 'trunkopen'); },
  bar(L, r) {
    const side = [0, 1, 3, 2].find(s => (s % 2 ? r.d : r.w) > 6 && onWall(L, r, s, 0.5, 'backbar'));
    if (side === undefined) return;
    const b = onWall(L, r, side, 0.5, 'bar', { gap: 1.5, force: true });
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    for (let i = -1; i <= 1; i++) L.prop('barstool', b.x + fx * 0.9 + fz * i * 1.2, b.z + fz * 0.9 - fx * i * 1.2, 0, { shrink: 0.15 });
    L.light(b.x + fx, r.y + 2.4, b.z + fz, [1, 0.55, 0.3], 8, 1.3);
  },
  club(L, r) { SETS.bar(L, r); for (const s of [1, 3, 2, 0]) if (onWall(L, r, s, 0.5, 'stage')) break; L.light(r.cx - 2, r.y + 3, r.cz, [0.3, 0.4, 1], 9, 1.5); L.light(r.cx + 2, r.y + 3, r.cz + 1, LIGHTS.NEON, 9, 1.5); },
  church(L, r) {
    put(L, 'altar', r.cx, r.z0 + 2.5, 0, { force: true }); L.light(r.cx, r.y + 3, r.z0 + 3.5, LIGHTS.CANDLE, 12, 1.5);
    for (let z = r.z0 + 7; z < r.z1 - 3; z += 2.2) for (const s of [-1, 1]) if (r.w > 10) put(L, 'pew', r.cx + s * 3.4, z, PI);
  },
  cinema(L, r) {
    // the screen goes on whichever wall has no door, or beside the door
    const clearOf = (sd, u) => !r.doors.some(d => { const along = sd % 2 ? d.z - r.z0 : d.x - r.x0, off = [d.z - r.z0, r.x1 - d.x, r.z1 - d.z, d.x - r.x0][sd]; return off < 1.5 && Math.abs(along - u) < 4.6; });
    const len = sd => (sd % 2 ? r.d : r.w);
    let pick = [0, r.w / 2];
    search: for (const mid of [true, false]) for (const sd of [0, 1, 3, 2]) for (const u of mid ? [len(sd) / 2] : [3.4, len(sd) - 3.4]) if (clearOf(sd, u)) { pick = [sd, u]; break search; }
    const [sd, u] = pick, scr = onWall(L, r, sd, u / len(sd), 'screenproj', { force: true, ghost: true, gap: 0.5, s: 1.8 });
    const fx = Math.round(Math.sin(scr.yaw)), fz = Math.round(Math.cos(scr.yaw)), depth = sd % 2 ? r.w : r.d;
    L.light(scr.x + fx * 3, r.y + 4, scr.z + fz * 3, [0.6, 0.7, 1], 16, 1.6);
    for (let d = 4.5; d < depth - 2; d += 1.5) for (const k of [-1, 1]) {
      const o = k * 4.2, x = scr.x + fx * d + fz * o, z = scr.z + fz * d - fx * o, hx = fx ? 0.4 : 1.5, hz = fx ? 1.5 : 0.4;
      if (x - hx < r.x0 + 0.8 || x + hx > r.x1 - 0.8 || z - hz < r.z0 + 0.8 || z + hz > r.z1 - 0.8 || nearDoor(r, x, z, 1.8)) continue;
      if (!L.blocks.some(b => b.x0 < x + hx && b.x1 > x - hx && b.z0 < z + hz && b.z1 > z - hz)) L.prop('seats', x, z, scr.yaw + PI, { tint: '#8a2a28' });
    }
  },
};

// Things a room has one of.
const ONCE = new Set(['fridge', 'stove', 'bookfridge', 'jukebox', 'piano', 'clock', 'fireplace', 'backbar', 'bar', 'screenproj', 'wardrobe', 'dollhouse', 'mattress', 'writingdesk', 'ladder', 'chalkboard', 'gurney', 'screen']);
function furnish(L, r) {
  const S = STYLES[r.style], R = L.R; if (!S) return;
  const tints = S.tints || ['#7a6a5a', '#5a6a7a', '#7a4a4a', '#5a6a4a'], t = R.pick(tints);
  // lamps
  if (!S.bare && r.lit !== false) {
    const n = Math.max(1, Math.round(r.w * r.d / 60)), col = r.light || S.light || LIGHTS.WARM, k = (S.dim ?? 1) * (L.dim ?? 1);
    for (let i = 0; i < n; i++) {
      const alongX = r.w >= r.d, f = (i + 0.5) / n, x = alongX ? r.x0 + r.w * f : r.cx, z = alongX ? r.cz : r.z0 + r.d * f;
      const y = r.y + Math.min(r.h, 9);
      if (k > 0.05) {
        if (S.lamp && S.lamp !== 'sconce' && S.lamp !== 'lantern') { const ly = Math.min(y - r.y, S.lamp === 'chandelier' ? 6.5 : 9) - (S.lamp === 'chandelier' ? 0.3 : 0), hang = r.h - ly; L.prop(S.lamp, x, z, 0, { y: ly, ghost: true, s: S.lamp === 'chandelier' ? 2 : 1, extra: hang > 0.05 ? { hang } : undefined }); }
        L.light(x, Math.min(y - 0.6, r.y + 4.5), z, col, clamp(Math.max(r.w, r.d) / (alongX ? n : 1) * 0.9 + 4, 7, 16), 1.5 * k);
      }
    }
  }
  if (S.bare || r.empty || r.isDoor) return;
  if (S.set && SETS[S.set]) SETS[S.set](L, r, t);
  const narrow = Math.min(r.w, r.d) <= 4, per = 2 * (r.w + r.d), nSide = S.side?.length ? Math.round(per / 3.2 * (r.fill ?? 1) * (S.fill ?? 1)) : 0; let placed = 0;
  const had = {};
  for (const p of L.props) if (L.at(p.x, p.z) === r.i) had[p.name] = (had[p.name] || 0) + 1;
  for (let i = 0; i < nSide * 4 && placed < nSide; i++) {
    const name = R.pick(S.side), side = R.int(0, 3), u = R(), tint = R.pick(tints);
    if ((had[name] || 0) >= (ONCE.has(name) ? 1 : S.side.length > 3 ? 3 : 99)) continue;
    if (narrow && (side % 2 === 0) === (r.d > r.w)) continue; // keep the ends of a passage clear
    const p = onWall(L, r, side, u, name, { tint });
    if (p) { placed++; had[name] = (had[name] || 0) + 1; }
    if (p && S.top?.length && R() < 0.7) onTop(L, p, R.pick(S.top), { tint: t, dx: R.range(-0.4, 0.4) });
  }
  if (S.hang?.length) for (let i = 0; i < per / 4; i++) {
    const name = R.pick(S.hang), s = r.h > 5 ? 1.5 : 1, h = size(name).top * s, lift = name === 'neon' ? h + 0.3 : 0; // a sign is built about its middle
    onWall(L, r, R.int(0, 3), R(), name, { y: Math.max(1.1, Math.min(r.h > 5 ? 1.8 + (1.2 - h) * 0.5 : 1.65 - h / 2, r.h - 0.3 - h)) + lift, gap: 0.02, ghost: true, tint: R.pick(tints), s });
  }
  if (S.mid?.length && r.w >= 7 && r.d >= 7 && !S.set) {
    const n = Math.floor(r.w * r.d / 45);
    for (let i = 0; i < n; i++) {
      const name = R.pick(S.mid), x = R.range(r.x0 + 3, r.x1 - 3), z = R.range(r.z0 + 3, r.z1 - 3);
      if (name === 'rug') { if (i === 0) L.prop('rug', r.cx, r.cz, 0, { tint: t, s: 1.3 }); continue; }
      const p = put(L, name, x, z, R.pick([0, PI / 2]), { tint: t });
      if (p && name === 'table') { onTop(L, p, R.pick(S.top || ['candle'])); for (const s of [-1, 1]) put(L, 'woodchair', x + Math.sin(p.yaw) * 0.85 * s, z + Math.cos(p.yaw) * 0.85 * s, p.yaw + (s > 0 ? PI : 0), { force: true }); }
      if (p && name === 'desk') { onTop(L, p, 'monitor', { dx: 0.3 }); put(L, 'woodchair', x + Math.sin(p.yaw) * 0.85, z + Math.cos(p.yaw) * 0.85, p.yaw + PI, { force: true, ghost: true }); }
      if (p && name === 'smalltable') for (const s of [-1, 1]) put(L, 'woodchair', x + s * 0.8, z, -s * PI / 2, { force: true });
    }
  }
  if (S.clutter) for (let i = 0; i < r.w * r.d / 14; i++) {
    const name = R.pick(S.clutter), edge = R.int(0, 3), m = R.range(0.6, 1.6);
    const x = edge === 1 ? r.x1 - m : edge === 3 ? r.x0 + m : R.range(r.x0 + 0.6, r.x1 - 0.6), z = edge === 0 ? r.z0 + m : edge === 2 ? r.z1 - m : R.range(r.z0 + 0.6, r.z1 - 0.6);
    if (nearDoor(r, x, z, 1) || overlaps(L, x - 0.3, z - 0.3, x + 0.3, z + 0.3)) continue;
    L.prop(name, x, z, R() * 6.28, { ghost: true });
    if (name === 'candles' && i % 2 === 0) L.light(x, r.y + 0.6, z, LIGHTS.CANDLE, 5, 0.9, { flicker: 1 });
  }
}

function windows(L, r) {
  const S = STYLES[r.style]; r.wins = [];
  if (!S?.win || r.isDoor || r.nowin) return;
  const sides = [[r.x0, r.z0, 1, 0, r.w, 0, -1], [r.x1, r.z0, 0, 1, r.d, 1, 0], [r.x0, r.z1, 1, 0, r.w, 0, 1], [r.x0, r.z0, 0, 1, r.d, -1, 0]];
  for (const [x, z, ax, az, len, nx, nz] of sides) {
    const n = Math.floor(len / 4.5);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) * len / n, wx = x + ax * t, wz = z + az * t;
      if (nearDoor(r, wx, wz, 1.6)) continue;
      // only on exterior walls
      let ext = true; for (let k = 0.5; k < 4; k++) { const o = L.roomAt(wx + nx * k, wz + nz * k); if (o && !o.out) { ext = false; break; } }
      if (ext) r.wins.push({ x: wx, z: wz, nx, nz, kind: S.win });
    }
  }
}

// ------------------------------------------------------------------ layouts
function keep(L, x, z, r = 1.6) { L.keep.push({ x, z, r }); return { x, z }; }

// A chain of rooms joined by corridors, with optional side rooms.
function chain(L, o) {
  const R = L.R, n = o.n || 4, styles = [].concat(o.style || 'home'), [smin, smax] = o.size || [8, 12], [cmin, cmax] = o.corr || [1, 1], cw = o.cw || 2;
  const rects = [];
  const fits = (x, z, w, d, m = 1) => !rects.some(q => x < q.x + q.w + m && x + w + m > q.x && z < q.z + q.d + m && z + d + m > q.z);
  const DIRS = [[0, -1], [1, 0], [-1, 0], [0, 1]];
  const grow = (from, dir, w, d, len) => {
    const [dx, dz] = DIRS[dir]; let x, z, c;
    if (dx === 0) { const cx = from.x + Math.floor(from.w / 2) - (cw >> 1) + (o.jitter ? R.int(-1, 1) * Math.max(0, (from.w >> 1) - 3) : 0); x = cx + (cw >> 1) - (w >> 1); z = dz < 0 ? from.z - len - d : from.z + from.d + len; c = { x: cx, z: dz < 0 ? z + d : from.z + from.d, w: cw, d: len }; }
    else { const cz = from.z + Math.floor(from.d / 2) - (cw >> 1) + (o.jitter ? R.int(-1, 1) * Math.max(0, (from.d >> 1) - 3) : 0); z = cz + (cw >> 1) - (d >> 1); x = dx < 0 ? from.x - len - w : from.x + from.w + len; c = { x: dx < 0 ? x + w : from.x + from.w, z: cz, w: len, d: cw }; }
    return { x, z, w, d, c, from, dir };
  };
  const dim = i => (o.sizes?.[i] || [R.int(smin, smax), R.int(smin, smax)]);
  const main = [{ x: 0, z: 0, w: dim(0)[0], d: dim(0)[1], dir: 0 }]; rects.push(main[0]);
  for (let i = 1; i < n; i++) {
    const prev = main[i - 1], [w, d] = dim(i);
    const order = o.straight ? [0] : R.shuffle(prev.dir === 0 ? [0, 0, 1, 2] : [0, prev.dir, 0, prev.dir === 1 ? 1 : 2]).concat([0, 1, 2, 3]);
    let placed = null;
    for (let tries = 0; tries < 12 && !placed; tries++) for (const dir of order) {
      if ((dir === 1 && prev.dir === 2 && i > 1) || (dir === 2 && prev.dir === 1 && i > 1) || (dir === 3 && prev.dir === 0 && i > 1)) continue;
      const q = grow(prev, dir, w, d, R.int(cmin, cmax) + tries * 3);
      if (fits(q.x, q.z, q.w, q.d) && (q.c.w < 2 || q.c.d < 2 || fits(q.c.x, q.c.z, q.c.w, q.c.d, 0))) { placed = q; break; }
    }
    if (!placed) break;
    main.push(placed); rects.push(placed, placed.c);
  }
  const sides = [], pit = (o.props || []).find(p => p[0] === 'pit'), pitAt = pit ? (pit[1] === 'end' ? n - 1 : pit[1]) : -1;
  for (let i = 0; i < (o.sides ?? 2); i++) {
    for (let tries = 0; tries < 10; tries++) {
      let mi = 1 + ((i + tries) % Math.max(1, main.length - 1)); if (mi === pitAt || o.closed?.includes(mi)) mi = mi > 1 ? mi - 1 : mi + 1;
      const from = main[mi] || main[0], [w, d] = o.sideSize || [R.int(6, 8), R.int(6, 8)];
      const q = grow(from, R.int(0, 3), w, d, R.int(cmin, cmax));
      if (fits(q.x, q.z, q.w, q.d) && fits(q.c.x, q.c.z, q.c.w, q.c.d, 0)) { sides.push(q); rects.push(q, q.c); break; }
    }
  }
  return { main, sides, rects, styles };
}
function realize(spec, o, seed) {
  const { main, sides, rects, styles } = spec, M = (o.props || []).some(p => p[0] === 'pit') ? 36 : 6;
  const x0 = Math.min(...rects.map(q => q.x)) - M, z0 = Math.min(...rects.map(q => q.z)) - M, x1 = Math.max(...rects.map(q => q.x + q.w)) + M, z1 = Math.max(...rects.map(q => q.z + q.d)) + M;
  const L = newLevel(x1 - x0, z1 - z0, seed, o);
  const mk = (q, style, i, side) => {
    const S = STYLES[style]; if (!S) throw new Error('style ' + style);
    const r = q.room = L.room(q.x - x0, q.z - z0, q.w, q.d, { style, h: o.h || S.h, name: side ? '' : o.names?.[i] || '', ...(o.roomOpts?.[i] || {}) });
    if (q.from) {
      const c = q.c;
      if (Math.min(c.w, c.d) && (c.w === 1 || c.d === 1)) L.door(q.from.room, r, c.x - x0, c.z - z0, c.w, c.d, { h: o.doorH });
      else {
        const cs = o.corrStyle || style, cr = L.room(c.x - x0, c.z - z0, c.w, c.d, { style: cs, h: o.corrH || Math.min(STYLES[cs].h, 3.4), corr: true, fill: 0.5, nowin: true });
        const a = { a: q.from.i, b: cr.i, x: c.w > c.d ? (q.dir === 1 ? cr.x0 : cr.x1) : cr.cx, z: c.w > c.d ? cr.cz : (q.dir === 0 ? cr.z1 : cr.z0), w: c.w > c.d ? 1 : c.w, d: c.w > c.d ? c.d : 1 };
        const b = { a: cr.i, b: r.i, x: c.w > c.d ? (q.dir === 1 ? cr.x1 : cr.x0) : cr.cx, z: c.w > c.d ? cr.cz : (q.dir === 0 ? cr.z0 : cr.z1), w: a.w, d: a.d };
        q.from.room.doors.push(a); r.doors.push(b); cr.doors.push(a, b); L.links.push(a, b);
      }
    }
    return r;
  };
  main.forEach((q, i) => { const r = mk(q, styles[Math.min(i, styles.length - 1)], i); L.path.push({ ...keep(L, r.cx, r.cz, 1.8), room: r }); });
  sides.forEach((q, i) => { const r = mk(q, o.sideStyle || styles[styles.length - 1], 99, true); L.sides.push({ ...keep(L, r.cx, r.cz, 1.4), room: r }); });
  return L;
}
function newLevel(w, h, seed, o) { const L = new Level(w, h, seed); L.keep = []; L.path = []; L.sides = []; L.named = {}; L.dim = o.dim ?? 1; L.kind = o.kind; return L; }

function indoor(o, seed) {
  return realize(chain({ R: newLevel(1, 1, seed, o).R }, o), o, seed);
}

// ---- the house on Ash Tree Lane
function house(o, seed) {
  const W = 84, H = 84, L = newLevel(W, H, seed, o), ox = 30, oz = 34;
  const yard = L.room(4, 4, W - 8, H - 8, { out: true, biome: o.biome || 'yard', h: 60, name: 'Yard' });
  L.carve(yard, ox - 1, oz - 1, 26, 19, false);
  const st = (k) => (o.vacant ? 'empty' : k);
  const R = (name, x, z, w, d, style, extra = {}) => { const r = L.room(ox + x, oz + z, w, d, { style: st(style), h: 3.2, name, ...extra }); L.named[name] = r; return r; };
  const living = R('living', 0, 0, 10, 9, o.command ? 'command' : 'living');
  const kitchen = R('kitchen', 11, 0, 7, 9, 'kitchen');
  const study = R('study', 19, 0, 5, 9, 'study');
  const bed = R('bed', 0, 10, 8, 7, 'bedroom');
  const closet = R('closet', 9, 12, 2, 3, 'ash', { h: 2.6 });
  const kids = R('kids', 12, 10, 7, 7, 'kids');
  const foyer = R('foyer', 20, 10, 4, 7, 'home', { fill: 0.4 });
  L.carve(yard, ox + 9, oz + 10, 2, 7, false);
  const D = (a, b, x, z, w, d, e) => L.door(a, b, ox + x, oz + z, w, d, e);
  D(living, kitchen, 10, 3, 1, 3); D(kitchen, study, 18, 4, 1, 2); D(living, bed, 3, 9, 2, 1); D(kitchen, kids, 14, 9, 2, 1); D(study, foyer, 21, 9, 2, 1); D(kids, foyer, 19, 13, 1, 2);
  if (o.closet !== false) { D(bed, closet, 8, 12, 1, 2, { h: 2.3 }); D(closet, kids, 11, 12, 1, 2, { h: 2.3 }); }
  // Ways out that this scene never uses stay shut.
  const way = (d, closed) => { if (closed) { const r = L.rooms[d.room]; Object.assign(d, closed); r.closed = true; L.blocks.push({ x0: r.x0, z0: r.z0, x1: r.x1, z1: r.z1, top: 2.6, fixed: true }); } };
  const shut = o.shut ? { shut: true } : null, climb = (o.route || []).some(k => k === 'west' || k === 'east');
  way(D(yard, foyer, 21, 17, 2, 1, { front: true }), shut); way(D(yard, kitchen, 13, -1, 2, 1), o.glazed ? { glazed: true } : shut);
  for (const d of [D(yard, living, -1, 6, 1, 2, { window: true, h: 2.4 }), D(yard, study, 24, 6, 1, 2, { window: true, h: 2.4 })]) d.seal = !climb;
  // the hallway in the north wall
  const hl = Math.min(o.hall ?? 0, 22);
  if (hl > 0) {
    L.carve(yard, ox + 3, oz - hl - 2, 4, hl + 2, false);
    D(living, living, 4, -1, 2, 1, { dark: true, style: 'ash' });
    L.rooms[L.rooms.length - 1].style = 'ash';
    const hall = L.room(ox + 4, oz - 1 - hl, 2, hl, { style: 'ash', h: 2.8, name: 'hall', hidden: true });
    L.named.hall = hall; L.spots.hallEnd = { x: hall.cx, z: hall.z0 + 1.2 }; L.spots.hallMid = { x: hall.cx, z: hall.cz };
    // keep walkers in the yard from being cut off oddly: the hall is invisible from outside
  }
  L.spots.hallDoor = { x: ox + 5, z: oz + 1.5 };
  L.house = { x0: ox - 1, z0: oz - 1, x1: ox + 25, z1: oz + 18, h: 3.2, chimney: oz + 3.2, porch: { x0: ox + 14, x1: ox + 24.6, z1: oz + 21, h: 3.0, door: ox + 22 } };
  { // porch rails and posts
    const P = L.house.porch, b = (x0, z0, x1, z1) => L.blocks.push({ x0, z0, x1, z1, top: 1, fixed: true });
    b(P.x0, P.z1 - 0.4, P.door - 1.45, P.z1); b(P.x1 - 0.4, P.z1 - 0.4, P.x1, P.z1); b(P.x0, oz + 18, P.x0 + 0.35, P.z1); b(P.x1 - 0.35, oz + 18, P.x1, P.z1);
    b(ox - 1.8, oz + 2.1, ox - 1, oz + 4.3);
  }
  const sp = (k, x, z) => (L.spots[k] = keep(L, ox + x, oz + z, 1.3));
  sp('porch', 22, 23); sp('front', 22, 30); sp('drive', 32, 26); sp('back', 14, -8); sp('east', 29, 7); sp('west', -5, 7); sp('lawn', 8, 25); sp('woods', -14, -14); sp('tree', -8, -10); sp('garden', 30, -6); sp('road', 20, 40);
  for (const k of ['living', 'kitchen', 'study', 'bed', 'kids', 'foyer', 'closet']) { const r = L.named[k]; L.spots[k] = keep(L, r.cx + (k === 'living' ? 2.6 : 0), r.cz + (k === 'kitchen' ? -1.6 : k === 'bed' ? 1.5 : 0), k === 'closet' ? 0.5 : 1.2); }
  L.spots.livingN = keep(L, ox + 6, oz + 2.5, 1); L.spots.studyE = keep(L, ox + 22.5, oz + 2, 0.8);
  const order = o.route || ['front', 'porch', 'foyer', 'kids', 'kitchen', 'living', 'bed', 'study', 'back'];
  L.path = order.map(k => ({ ...L.spots[k], room: L.named[k] || yard, key: k }));
  L.sides = o.shut ? ['study', 'bed', 'kids', 'kitchen', 'foyer', 'living'].filter(k => !order.includes(k)).map(k => ({ ...L.spots[k], room: L.named[k], key: k }))
    : ['woods', 'garden', 'west', 'lawn', 'east', 'drive'].filter(k => !order.includes(k)).map(k => ({ ...L.spots[k], room: yard, key: k }));
  // grounds
  L.patches = [{ x0: ox + 21, z0: oz + 18, x1: ox + 23, z1: oz + 38, mat: ['paving'] }, { x0: ox + 30.5, z0: oz + 15, x1: ox + 34.5, z1: oz + 38, mat: ['dirt', '#7a7068'], soft: true }, { x0: -300, z0: oz + 38, x1: W + 300, z1: oz + 45, mat: ['asphalt'] }];
  L.shell = true;
  const Rn = L.R, B = BIOMES[yard.biome];
  L.prop('ashtree', ox - 10, oz - 13, 0.4, { s: 1.2 }); L.prop('mailbox', ox + 24, oz + 37, 0); L.prop('signpost', ox + 37, oz + 37, 0);
  if (!o.vacant) L.prop('wagon', ox + 32.5, oz + 20, 0.05, { tint: '#6a4a30' });
  for (let i = 0; i < 7; i++) L.prop(o.vacant || i % 3 === 1 ? 'bush' : 'rosebush', ox + 0.5 + i * 2.1, oz + 19, i, { s: 0.8 + (i % 2) * 0.2 });
  for (let i = 0; i < 4; i++) L.prop('flowers', ox + 25.8, oz + 2 + i * 4, i);
  for (let x = 6; x < W - 6; x += 3.2) if (Math.abs(x - ox - 22) > 3 && Math.abs(x - ox - 32) > 4) L.prop('fence', x, oz + 36, 0);
  L.prop('bench', ox - 6, oz - 12, 0.8); L.prop('swing', ox + 28, oz - 12, 0.5);
  const avoid = (x, z, m) => (x > ox - m && x < ox + 24 + m && z > oz - m - (hl ? 0 : 0) && z < oz + 18 + m) || (hl && x > ox && x < ox + 10 && z > oz - hl - 6 && z < oz) || (z > oz + 14 && x > ox + 18 && x < ox + 38) || z > oz + 34;
  for (let i = 0; i < 90; i++) {
    const x = Rn.range(5, W - 5), z = Rn.range(5, H - 5), edge = Math.min(x, z, W - x, H - z);
    if (avoid(x, z, 9) || (z > oz + 16 && x > ox - 8) || (edge > 14 && Rn() < 0.8) || overlaps(L, x - 2, z - 2, x + 2, z + 2)) continue;
    L.prop(Rn.pick(B.trees), x, z, Rn() * 6, { s: Rn.range(0.8, 1.3) });
  }
  scenery(L, B, yard, (x, z) => avoid(x, z, 1.5));
  if (!o.dark) { L.light(ox + 22, 2.8, oz + 19, LIGHTS.WARM, 9, 1.2); L.prop('sconce', ox + 23.6, oz + 18, 0, { y: 2.2, ghost: true }); }
  return L;
}

function scenery(L, B, r, avoid = () => false, dens = 1) {
  const R = L.R;
  if (B.cover.length) for (let i = 0; i < r.w * r.d / 9 * dens * (B.sparse || 1); i++) { const x = R.range(r.x0, r.x1), z = R.range(r.z0, r.z1); if (!avoid(x, z) && L.at(x, z) === r.i) L.prop(R.pick(B.cover), x, z, R() * 6, { s: R.range(0.7, 1.4), extra: { cover: true } }); }
  if (B.bushes.length) for (let i = 0; i < r.w * r.d / 160 * dens; i++) { const x = R.range(r.x0 + 1, r.x1 - 1), z = R.range(r.z0 + 1, r.z1 - 1); if (!avoid(x, z) && L.at(x, z) === r.i && !overlaps(L, x - 1.5, z - 1.5, x + 1.5, z + 1.5)) L.prop(R.pick(B.bushes), x, z, R() * 6, { s: R.range(0.8, 1.3), ghost: true }); }
  // backdrop ring
  const cx = L.w / 2, cz = L.h / 2, rad = Math.max(L.w, L.h) / 2;
  if (B.trees.length) for (let i = 0; i < 110 * (B.dense || 1); i++) {
    const a = R() * 6.283, d = rad + R.range(-4, 45), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    if (L.at(x, z) >= 0 || (L.water && L.water(x, z))) continue;
    L.prop(R.pick(B.trees), x, z, R() * 6, { s: R.range(0.9, 1.6), abs: true, ghost: true, extra: { far: true } });
  }
  if (B.far === 'hill' || B.far === 'peak' || B.far === 'mesa') for (let i = 0; i < 9; i++) {
    const a = i / 9 * 6.283 + R(), d = rad + (B.far === 'hill' ? 110 : 170) + R() * 50, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    if (L.water && L.water(x, z)) continue;
    L.prop(B.far, x, z, a + PI / 2 + (B.far === 'hill' ? 0 : R()), { s: R.range(0.8, 1.5), abs: true, y: -2, ghost: true, tint: B.far === 'hill' ? '#6a7a80' : undefined, extra: { far: true, backdrop: true } });
  }
  if (B.far === 'city') for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283, d = rad + 30 + R() * 20; L.prop(R.pick(['block1', 'block2', 'block2']), cx + Math.cos(a) * d, cz + Math.sin(a) * d, -a - PI / 2, { abs: true, ghost: true, extra: { far: true } }); }
}

// ---- open country: a winding trail of clearings
function open(o, seed) {
  const B = BIOMES[o.biome || 'woods'], n = o.n || 5, gap = o.gap || 20, W = 70, H = n * gap + 40;
  const L = newLevel(W, H, seed, o), R = L.R;
  const g = L.room(3, 3, W - 6, H - 6, { out: true, biome: o.biome || 'woods', h: 60, name: '' });
  if (B.water && o.water !== false) { L.waterX = W - 16; L.water = (x) => x > L.waterX; L.carve(g, L.waterX + 2, 0, W, H, false); }
  const span = (L.waterX || W) - 30;
  let x = 14 + span / 2;
  for (let i = 0; i < n; i++) {
    x = clamp(x + (i ? R.range(-14, 14) : 0), 14, 14 + span);
    if (o.xs?.[i] !== undefined) x = o.xs[i];
    const z = H - 16 - i * gap; L.path.push({ ...keep(L, x, z, o.clear || 6), room: g, name: o.names?.[i] });
  }
  for (let i = 0; i < (o.sides ?? 2); i++) { const p = L.path[1 + (i % (n - 1))], sx = p.x > 14 + span / 2 ? p.x - 13 : p.x + 13; L.sides.push({ ...keep(L, clamp(sx, 7, (L.waterX || W) - 6), p.z + 6, 3), room: g }); }
  const segs = []; for (let i = 1; i < n; i++) segs.push([L.path[i - 1], L.path[i]]); L.sides.forEach((s, i) => segs.push([L.path[1 + (i % (n - 1))], s]));
  const trail = (px, pz) => Math.min(...segs.map(([a, b]) => segD(px, pz, a, b)));
  L.trail = segs;
  const dens = (B.dense || 1) * (o.dense || 1);
  if (B.trees.length) for (let i = 0; i < W * H / 45 * dens; i++) {
    const tx = R.range(4, W - 4), tz = R.range(4, H - 4);
    if (L.at(tx, tz) < 0 || trail(tx, tz) < 4.5 || overlaps(L, tx - 1.5, tz - 1.5, tx + 1.5, tz + 1.5)) continue;
    L.prop(R.pick(B.trees), tx, tz, R() * 6, { s: R.range(0.8, 1.35) });
  }
  for (let i = 0; i < (B.scatter?.length ? W * H / 220 : 0); i++) {
    const tx = R.range(6, W - 6), tz = R.range(6, H - 6);
    if (L.at(tx, tz) < 0 || trail(tx, tz) < 5 || overlaps(L, tx - 3, tz - 3, tx + 3, tz + 3)) continue;
    L.prop(R.pick(B.scatter), tx, tz, R() * 6);
  }
  scenery(L, B, g, (px, pz) => trail(px, pz) < 1.1);
  return L;
}
function segD(px, pz, a, b) { const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(px - a.x - dx * t, pz - a.z - dz * t); }

// ---- a street running north, with cross streets
function street(o, seed) {
  const B = BIOMES[o.biome || 'la'], n = o.n || 5, gap = o.gap || 22, W = 80, H = n * gap + 30;
  const L = newLevel(W, H, seed, o), R = L.R, cx = 40, half = B.narrow ? 6 : 9;
  const g = L.room(cx - half, 6, half * 2, H - 12, { out: true, biome: o.biome || 'la', h: 60, street: true });
  L.street = { cx, half, road: B.narrow ? 0 : 5, cross: [] };
  for (let i = 0; i < n; i++) L.path.push({ ...keep(L, cx + (i % 2 ? 3 : -3) * (B.narrow ? 0.5 : 1), H - 14 - i * gap, 3), room: g, name: o.names?.[i] });
  for (let i = 0; i < (o.sides ?? 2); i++) {
    const z = Math.round(L.path[1 + (i % (n - 1))].z + 9), s = i % 2 ? 1 : -1;
    L.carve(g, s > 0 ? cx + half : cx - half - 16, z - 4, 16, 8); L.street.cross.push({ z, s });
    L.sides.push({ ...keep(L, cx + s * (half + 12), z, 2.5), room: g });
  }
  const blocked = (x, z, r) => { for (let a = -r; a <= r; a += 2) for (let b = -r; b <= r; b += 2) if (L.at(x + a, z + b) >= 0) return true; return false; };
  if (B.blocks.length) for (const s of [-1, 1]) {
    let z = H + 10;
    while (z > -20) {
      const name = R.pick(B.blocks), S = size(name), x = cx + s * (half + 1 + S.d / 2 + (B.rural ? 5 : 0));
      const hit = B.rural ? blocked(x, z - S.w / 2, Math.max(S.w, S.d) / 2 - 1) : L.street.cross.some(c => c.s === s && c.z + 4.5 > z - S.w && c.z - 4.5 < z);
      if (!hit) L.prop(name, x, z - S.w / 2, -s * PI / 2, { abs: true, ghost: true, tint: R.pick(['#8a3a30', '#3a5a7a', '#4a6a4a', '#8a7a40']), extra: { far: true } });
      z -= hit && !B.rural ? 2 : S.w + (B.rural ? R.range(8, 20) : R.range(0.3, 2));
    }
  }
  for (const c of L.street.cross) if (B.blocks.length && !B.rural) L.prop('block1', cx + c.s * (half + 16 + 7), c.z, -c.s * PI / 2, { abs: true, ghost: true, extra: { far: true } });
  if (!B.rural) for (const z of [-2, H + 2]) L.prop(B.blocks[0], cx, z, z < 0 ? 0 : PI, { abs: true, ghost: true, extra: { far: true } });
  for (let z = 12; z < H - 8; z += 16) for (const s of [-1, 1]) {
    const x = cx + s * (half - (B.narrow ? 0.8 : 3.4)), zz = z + (s > 0 ? 8 : 0);
    if (L.street.cross.some(c => c.s === s && Math.abs(c.z - zz) < 6)) continue;
    if (B.rural && o.biome !== 'docks') { if (s > 0 && o.biome === 'road') L.prop('pole', x + 2, zz, 0); continue; }
    L.prop(B.narrow ? 'streetlamp' : 'lamppost', x, zz, -s * PI / 2, { trunk: 0.2 });
    L.light(x - s * (B.narrow ? 0 : 1.4), B.narrow ? 3.6 : 5, zz, [1, 0.7, 0.4], 14, 2.2, { night: true });
  }
  for (let z = 10; z < H - 10; z += R.range(5, 10)) for (const s of [-1, 1]) {
    const x = cx + s * (half - 1), name = R.pick(B.street_props);
    if (name === 'fountain' || overlaps(L, x - 1, z - 1, x + 1, z + 1) || L.street.cross.some(c => c.s === s && Math.abs(c.z - z) < 5)) continue;
    if (R() < 0.5 && B.trees.length && !B.rural) L.prop(R.pick(B.trees), cx + s * (half - 3.3), z, R() * 6, { s: 0.75 });
    else if (name !== 'pole') L.prop(name, x, z, name.includes('fence') || name === 'bench' ? -s * PI / 2 : R() * 6);
  }
  if (B.cars.length) for (let z = 14; z < H - 14; z += R.range(9, 18)) {
    const s = R() < 0.5 ? -1 : 1, name = R.pick(B.cars); if ((name === 'truck' || name === 'bus') && R() < 0.6) continue;
    put(L, name, cx + s * 3.9, z, s > 0 ? PI : 0, { tint: R.pick(['#7a2a24', '#2a3e5a', '#b8b4a8', '#3a4a3a', '#222428', '#8a7a5a']) });
  }
  if (B.rural) {
    if (B.water) { L.waterX = cx + half + 14; L.water = x => x > L.waterX; for (let z = 20; z < H; z += 30) L.prop('boat', L.waterX + 6, z, 0.2, { abs: true, y: -1, ghost: true }); L.prop('ship', L.waterX + 60, H / 2, 0.3, { abs: true, y: -2, ghost: true, extra: { far: true } }); }
    for (let i = 0; i < 160 && B.trees.length; i++) { const x = R.range(-30, W + 30), z = R.range(-30, H + 30); if (Math.abs(x - cx) < half + 3 || blocked(x, z, 2)) continue; L.prop(R.pick(B.trees), x, z, R() * 6, { abs: true, ghost: true, s: R.range(0.9, 1.5), extra: { far: true } }); }
    if (!B.water) for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; L.prop(o.far || 'hill', cx + Math.cos(a) * 200, H / 2 + Math.sin(a) * 220, a, { abs: true, ghost: true, s: 1.4, y: -2, extra: { far: true, backdrop: true } }); }
  } else for (let i = 0; i < 14; i++) { const s = i % 2 ? 1 : -1; L.prop(R.pick(['block2', 'block2', 'block1']), cx + s * R.range(50, 80), R.range(-20, H + 20), 0, { abs: true, ghost: true, extra: { far: true } }); }
  return L;
}

// ---- the Spiral Staircase, wound around the inside of a shaft
// o.top / o.bottom: 'hall' opens onto the Great Hall, 'floor' ends on solid ground,
// 'room' leaves through a doorway in the wall, 'more' lets the stair run on out of sight,
// 'none' breaks the stair off over the void.
function spiral(o, seed) {
  const W = 110, H = 120, L = newLevel(W, H, seed, o), cx = 55, cz = 50, up = !!o.up;
  const RO = 17, RI = 11.5, turns = 0.75, drop = o.drop || 20, a0 = PI / 2, TAU = 2 * PI, span = TAU * turns, mid = (RI + RO) / 2;
  const top = o.top || 'hall', bottom = o.bottom || (up ? 'floor' : 'more');
  const startK = up ? bottom : top, endK = up ? top : bottom;
  const yAt = t => (up ? -drop + drop * t : -drop * t);
  const entryY = yAt(0), exitY = yAt(1), FULL = 1 / turns;
  // t runs 0..1 along the walked flight; before the first step it is negative
  const tOf = (x, z) => { let t = ((((Math.atan2(z - cz, x - cx) - a0) % TAU) + TAU) % TAU) / span; if (t > (1 + FULL) / 2) t -= FULL; return t; };
  const at = (t, r) => { const a = a0 + t * span; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; };
  const each = f => { for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = i + 0.5, z = j + 0.5; f(x, z, Math.hypot(x - cx, z - cz), tOf(x, z), j * W + i); } };
  const put1 = (r, k) => { L.cell[k] = r.i; L.fy[k] = r.y; };
  const ring = L.room(cx - RO, cz - RO, RO * 2, RO * 2, { style: 'ash', h: 80, nocarve: true, open: true, own: true, y: entryY });
  ring.ramp = (x, z) => yAt(clamp(tOf(x, z), 0, 1));
  // flat landings at either end
  const t0 = startK === 'floor' ? 0.04 : -0.09, t1 = endK === 'floor' ? 1 : 1.09;
  each((x, z, d, t, k) => { if (d <= RO - 0.2 && d >= RI + 0.2 && t >= t0 && t <= t1) { L.cell[k] = ring.i; L.fy[k] = ring.ramp(x, z); } });
  const S = L.spiral = { cx, cz, RI, RO, a0, turns, span, drop, up, y0: entryY, y1: exitY, top, bottom, startK, endK, t0, t1, doors: [], yAt: t => yAt(clamp(t, 0, 1)), tOf, at };
  const open = y => L.room(0, 0, W, H, { style: 'ash', h: 80, nocarve: true, open: true, own: true, y });
  // a doorway through the shaft wall, axis aligned, leading to a chamber
  const doorway = (dx, dz, y, kind) => {
    const R = (along0, along1, half, opt) => { const a = along0, b = along1; return dx ? L.room(cx + (dx > 0 ? a : -b), cz - half, b - a, half * 2, opt) : L.room(cx - half, cz + (dz > 0 ? a : -b), half * 2, b - a, opt); };
    const near = R(RO - 1, RO + 5, 2, { style: 'ash', h: 4, y, corr: true, own: true });
    const far = kind === 'shaft' ? R(RO + 5, RO + 13, 4, { style: 'ash', h: 60, y, own: true, shaft: true, round: 4 }) : R(RO + 5, RO + (kind === 'long' ? 24 : 14), kind === 'long' ? 2 : 5, { style: 'ash', h: kind === 'long' ? 4 : 5, y, corr: kind === 'long', own: true });
    if (kind === 'shaft') { L.carve(far, far.x0, far.z0, far.w, far.d, false); L.disc(far, far.cx, far.cz, 4.2); }
    each((x, z, d, t, k) => { if (L.cell[k] === near.i && d < RO - 0.2 && t >= t0 && t <= t1) { L.cell[k] = ring.i; L.fy[k] = ring.ramp(x, z); } });
    const D = { dx, dz, a: Math.atan2(dz, dx), y, w: 4, h: 4, near, far, kind }; S.doors.push(D); return D;
  };
  // solid ground inside the shaft meets the stair only at its foot
  const ground = (y, lo, hi) => {
    const g = open(y);
    each((x, z, d, t, k) => {
      if (L.cell[k] === ring.i || d > RO - 0.2) return;
      const tt = lo < 0 && t > 1 ? t - FULL : t;
      if (d < RI - 1.3 || (tt >= lo && tt <= hi)) put1(g, k);
    });
    return g;
  };
  // the floor of the Great Hall around the mouth of the shaft
  const hall = (y, a, lo, hi) => {
    const g = open(y), ca = Math.cos(a), sa = Math.sin(a);
    each((x, z, d, t, k) => {
      if (L.cell[k] === ring.i) return;
      const u = (x - cx) * ca + (z - cz) * sa, v = -(x - cx) * sa + (z - cz) * ca;
      if ((d > RO + 1.2 && u > 4 && u < RO + 34 && Math.abs(v) < 28 && x > 3 && z > 3 && x < W - 3 && z < H - 3) || (d > RO - 1 && d < RO + 2 && t >= lo && t <= hi)) put1(g, k);
    });
    return g;
  };

  let land, p0, p1, p2;
  if (startK === 'floor') {
    land = ground(entryY, -0.2, 0.04);
    const D = doorway(0, 1, entryY, 'long');
    p0 = [cx, D.far.z1 - 3, D.far]; p1 = [cx + 2, cz + 2, land]; p2 = [...at(0.06, mid), ring];
  } else if (startK === 'hall') {
    land = hall(entryY, a0, t0, 0.02);
    p0 = [cx + 6, cz + RO + 15, land]; p1 = [cx + 4, cz + RO + 8, land]; p2 = [cx + 2.5, cz + RO + 2.5, land];
  } else if (startK === 'room') {
    const D = doorway(0, 1, entryY, 'long'); land = D.far;
    p0 = [cx, D.far.z1 - 3, land]; p1 = [cx, cz + RO + 3, D.near]; p2 = [...at(0.02, mid), ring];
  } else { land = ring; p0 = [...at(-0.06, mid), ring]; p1 = [...at(0, mid), ring]; p2 = [...at(0.05, mid), ring]; }

  const ea = a0 + span, ca = Math.round(Math.cos(ea)), sa = Math.round(Math.sin(ea));
  let end, pe;
  if (endK === 'floor') { end = ground(exitY, 0.97, 1.2); pe = at(1.12, 6); }
  else if (endK === 'hall') { end = hall(exitY, ea, 0.98, t1); pe = [cx + ca * (RO + 8), cz + sa * (RO + 8)]; }
  else if (endK === 'room') { const D = doorway(ca, sa, exitY, o.shaft ? 'shaft' : 'room'); end = D.far; pe = [end.cx, end.cz]; }
  else { end = ring; pe = at(1.04, mid); }
  S.land = land; S.end = end;

  const P = (x, z, room) => L.path.push({ ...keep(L, x, z, 1.5), room });
  P(...p0); P(...p1); P(...p2);
  for (const t of [0.22, 0.46, 0.7, 0.92]) P(...at(t, mid), ring);
  P(pe[0], pe[1], end);
  for (const t of [0.34, 0.58]) { const [x, z] = at(t, RO - 1.6); L.sides.push({ x, z, room: ring }); }
  if (o.route) L.path = o.route.map(i => L.path[i]);
  // markers left by those who went before
  for (let i = 0; i < 14; i++) {
    const t = (i + 0.5) / 14, [x, z] = at(t, RI + 0.7);
    L.prop('glowstick', x, z, t * 9, { s: 1.6 });
    if (i % 2 === 0) L.light(x, yAt(t) + 1.2, z, i % 4 ? [0.3, 1, 0.5] : LIGHTS.RED, 12, 0.9);
  }
  if (endK === 'hall') L.light(pe[0] + ca * 8, exitY + 3, pe[1] + sa * 8, LIGHTS.WARM, 26, 3);
  if (startK === 'hall') { L.prop('flare', cx + 9, cz + RO + 9, 0.4); L.light(cx + 9, entryY + 1, cz + RO + 9, LIGHTS.RED, 16, 2); L.prop('flare', cx - 8, cz + RO + 11, 1); L.light(cx - 8, entryY + 1, cz + RO + 11, LIGHTS.RED, 16, 1.6); }
  if (startK === 'floor' || endK === 'floor') L.light(cx, Math.min(entryY, exitY) + 2.5, cz, [0.5, 0.6, 1], 20, 0.9);
  return L;
}

// ---- the Great Hall: one floor without visible end. o.walls closes it in as the Anteroom.
function great(o, seed) {
  const sizes = o.sizes, pit = (o.props || []).find(p => p[0] === 'pit'), pitAt = pit ? (pit[1] === 'end' ? sizes.length - 1 : pit[1]) : -1;
  const R = pit ? Math.round(clamp(9 * (pit[5]?.s || 1), 9, 13)) : 0, W = 84, cx = 42;
  const entry = sizes[0][0] < 20 && pitAt !== 0, exit = !!o.walls && sizes.length > 2 && pitAt < 0;
  const len = sizes.reduce((n, s, i) => n + (i === pitAt ? R * 2 + 10 : entry && !i ? s[1] + 8 : exit && i === sizes.length - 1 ? s[1] + 8 : s[1]), 0), H = len + 24;
  const L = newLevel(W, H, seed, o);
  let z = H - 8;
  const back = entry ? sizes[0][1] + 10 : 0, fore = exit ? sizes[sizes.length - 1][1] + 10 : 0;
  const hall = L.room(6, 6 + fore, W - 12, H - 12 - back - fore, { style: 'ash', h: 120, open: true, great: true, own: true });
  L.great = { room: hall, walls: !!o.walls, lights: o.lights ?? 'red', gates: [] };
  sizes.forEach(([w, d], i) => {
    if (entry && i === 0) {
      const r = L.room(cx - (w >> 1), H - 8 - d, w, d, { style: 'ash', h: 5 });
      const c = L.room(cx - 3, hall.z1, 6, r.z0 - hall.z1, { style: 'ash', h: 7, corr: true });
      L.great.gates.push({ x: cx, z: hall.z1, w: 6, h: 7, nz: -1 });
      L.path.push({ ...keep(L, r.cx, r.cz, 1.8), room: r }); z = c.z0; return;
    }
    if (exit && i === sizes.length - 1) {
      const r = L.room(cx - (w >> 1), 8, w, d, { style: 'ash', h: 5 });
      L.room(cx - 3, r.z1, 6, hall.z0 - r.z1, { style: 'ash', h: 7, corr: true });
      L.great.gates.push({ x: cx, z: hall.z0, w: 6, h: 7, nz: 1 });
      L.path.push({ ...keep(L, r.cx, r.cz, 1.8), room: r }); return;
    }
    if (i === pitAt) {
      const pz = z - R - 6;
      for (let j = pz - R - 1; j <= pz + R + 1; j++) for (let q = cx - R - 1; q <= cx + R + 1; q++) if (Math.hypot(q + 0.5 - cx, j + 0.5 - pz) < R + 0.4) L.cell[L.idx(q, j)] = -1;
      L.pits = [{ x: cx, z: pz, r: R, room: hall, a0: PI / 2 + 0.5 }];
      L.path.push({ x: cx, z: pz + R + 2.5, room: hall });
      L.light(cx, 1.5, pz + R * 0.6, [1, 0.3, 0.2], R + 8, 0.8);
      z = pz - R - 4; return;
    }
    L.path.push({ ...keep(L, cx, z - d / 2, 1.8), room: hall }); z -= d;
  });
  const main = L.path[entry ? 1 : 0], off = o.sideOff || 26;
  for (let i = 0; i < (o.sides ?? 2); i++) L.sides.push({ ...keep(L, cx + (i % 2 ? off : -off), main.z + (i >> 1) * 10, 2), room: hall });
  return L;
}

// ---- vast halls of the labyrinth
function halls(o, seed) {
  if (o.great) return great(o, seed);
  const sizes = o.sizes || [[6, 8], [30, 30], [44, 50], [10, 10]];
  const L = indoor({ ...o, style: 'ash', n: sizes.length, sizes, corr: o.corr || [10, 16], cw: o.cw || 4, sides: o.sides ?? 2, sideSize: [8, 8], straight: o.straight ?? true, corrH: 4 }, seed);
  L.rooms.forEach(r => { if (!r.corr && !r.isDoor) { r.h = r.w > 20 ? 60 : r.w > 12 ? 14 : 4; if (o.boundless && r.w > 20) { r.open = true; r.h = 80; } } });
  if (o.arch !== undefined) { // a colossal arch across the way through one hall
    const r = L.path[o.arch].room, d = r.doors[0]; const dx = Math.sign(Math.round((r.cx - d.x) / 4)), dz = dx ? 0 : Math.sign(r.cz - d.z) || -1;
    const a = { x: r.cx + dx * 8, z: r.cz + dz * 8, dx, dz, w: 7, h: 30, t: 3.5, d: 2 };
    L.arches = [a]; Object.assign(L.path[o.arch], keep(L, r.cx - dx * 8, r.cz - dz * 8, 1.8));
    for (const s of [-1, 1]) { const x = a.x - dz * s * (a.w + a.t / 2), z = a.z + dx * s * (a.w + a.t / 2), hx = dx ? a.d : a.t / 2, hz = dx ? a.t / 2 : a.d; L.blocks.push({ x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, top: 30, fixed: true }); }
  }
  return L;
}
function maze(o, seed) {
  const L = indoor({ style: 'ash', n: 6, size: [6, 11], corr: [6, 14], cw: 3, sides: 4, sideSize: [6, 7], jitter: true, ...o }, seed);
  // pillars and baffles break up the larger rooms
  for (const r of L.rooms) {
    if (r.corr || r.isDoor || r.w < 9 || r.d < 9 || r.style !== 'ash') continue;
    if (r.w >= 20 && r.d >= 20) { r.h = Math.max(r.h, 14); continue; } // an arena, open and high
    for (const [a, b] of [[0.25, 0.25], [0.75, 0.75], [0.25, 0.75], [0.75, 0.25]]) if (L.R() < 0.5) { const x = Math.floor(r.x0 + r.w * a), z = Math.floor(r.z0 + r.d * b); if (!nearDoor(r, x, z, 2.5)) L.carve(r, x, z, 1, 1, false); }
  }
  return L;
}
// ---- the endless corridor of Exploration #5
function run(o, seed) {
  const n = o.n || 6, seg = o.seg || 40, W = 60, H = n * seg + 20, L = newLevel(W, H, seed, o), cx = 30;
  const widths = o.widths || [6, 10, 4, 16, 6, 24, 8], hs = o.hs || [4, 8, 3, 14, 3, 40, 6];
  for (let i = 0; i < n; i++) {
    const w = widths[i % widths.length], z = H - 10 - (i + 1) * seg, h = hs[i % hs.length];
    const r = L.room(cx - w / 2, z, w, seg, { style: o.style || 'ash', h, open: h >= 40, corr: w < 8, empty: true });
    L.path.push({ ...keep(L, cx, i === 0 ? z + seg - 4 : z + seg / 2, 1.5), room: r });
    if (i % 2 === 1 && i < n - 1) { const s = i % 4 === 1 ? 1 : -1, sr = L.room(s > 0 ? cx + w / 2 : cx - w / 2 - 6, z + 10, 6, 5, { style: o.style || 'ash', h: 3.2, empty: true }); L.sides.push({ x: sr.cx, z: sr.cz, room: sr }); }
  }
  const last = L.rooms.filter(r => r.d === seg).pop(); L.path.push({ x: cx, z: last.z0 + 4, room: last });
  return L;
}
// ---- floating in the dark
function abyss(o, seed) {
  const n = o.n || 5, L = newLevel(60, n * 16 + 30, seed, o), r = L.room(5, 5, 50, n * 16 + 20, { style: 'ash', h: 100, open: true, void: true });
  for (let i = 0; i < n; i++) L.path.push({ x: 30 + Math.sin(i * 1.7) * 10, z: L.h - 14 - i * 16, room: r });
  L.sides = [{ x: 12, z: L.h / 2, room: r }, { x: 48, z: L.h / 2 - 10, room: r }];
  L.void = true; return L;
}
// ---- one arena
function arena(o, seed) {
  const s = o.span || 26, style = o.style || 'ash';
  const L = indoor({ ...o, style: [o.entry || style, style], n: 2, sizes: [[8, 8], [s, s]], corr: [6, 6], cw: 4, sides: o.sides ?? 0, straight: true }, seed);
  const r = L.path[1].room; r.h = o.h || Math.max(r.h, 10); if (o.boundless) { r.open = true; r.h = 80; }
  if (o.round) { L.carve(r, r.x0, r.z0, r.w, r.d, false); L.disc(r, r.cx, r.cz, s / 2); L.carve(r, Math.floor(r.cx) - 2, r.z1 - 4, 4, 4); r.round = s / 2; }
  if (o.shaft) { r.h = 160; r.shaft = true; }
  return L;
}

// The mouth of the stairwell: the room opens around a round shaft.
function digPit(L, a, s) {
  const r = a.room || L.roomAt(a.x, a.z); if (!r || r.out) return;
  const door = r.doors[0] || { x: r.cx, z: r.z1 };
  const dx = Math.sign(Math.round((r.cx - door.x) / 3)), dz = dx ? 0 : Math.sign(Math.round((r.cz - door.z) / 3)) || -1;
  const rad = Math.round(clamp(7 * s, 7, 10)), half = rad + 6;
  // grow the room away from its door
  const cx = Math.round(dx ? (dx > 0 ? r.x0 + half : r.x1 - half) : r.cx), cz = Math.round(dz ? (dz > 0 ? r.z0 + half : r.z1 - half) : r.cz);
  const x0 = Math.max(2, cx - half), z0 = Math.max(2, cz - half), x1 = Math.min(L.w - 2, cx + half), z1 = Math.min(L.h - 2, cz + half);
  for (let j = z0; j < z1; j++) for (let i = x0; i < x1; i++) { const k = L.idx(i, j); if (L.cell[k] < 0) { L.cell[k] = r.i; L.fy[k] = r.y; } }
  Object.assign(r, { x0: Math.min(r.x0, x0), z0: Math.min(r.z0, z0), x1: Math.max(r.x1, x1), z1: Math.max(r.z1, z1), h: 60 });
  r.w = r.x1 - r.x0; r.d = r.z1 - r.z0; r.cx = (r.x0 + r.x1) / 2; r.cz = (r.z0 + r.z1) / 2;
  const R = Math.min(rad, (x1 - x0) / 2 - 3, (z1 - z0) / 2 - 3), px = (x0 + x1) / 2, pz = (z0 + z1) / 2;
  for (let j = z0; j < z1; j++) for (let i = x0; i < x1; i++) if (Math.hypot(i + 0.5 - px, j + 0.5 - pz) < R) L.cell[L.idx(i, j)] = -1;
  (L.pits ||= []).push({ x: px, z: pz, r: R, room: r, a0: Math.atan2(-dz, -dx) });
  r.pit = true;
  a.x = px - dx * (R + 2.5); a.z = pz - dz * (R + 2.5);
  L.light(px, 2, pz, [1, 0.3, 0.2], R + 10, 1.6);
}

// The nearest place along the walls of a room where a large thing stands clear of every way in.
// turn: extra quarter turns, for things that lie along the wall.
function aside(L, r, name, x, z, s, turn = 0) {
  const D = DIMS[name]; let best = null, bs = 1e9;
  for (const [wx, wz, ax, az, len, nx, nz] of [[r.x0, r.z0, 1, 0, r.w, 0, 1], [r.x0, r.z1, 1, 0, r.w, 0, -1], [r.x0, r.z0, 0, 1, r.d, 1, 0], [r.x1, r.z0, 0, 1, r.d, -1, 0]]) {
    const yaw = Math.atan2(nx, nz) + turn * PI / 2, c = Math.round(Math.cos(yaw)), n = Math.round(Math.sin(yaw));
    const xs = [], zs = []; for (const [a, b] of [[D[0], D[2]], [D[3], D[2]], [D[0], D[5]], [D[3], D[5]]]) { xs.push((a * c + b * n) * s); zs.push((b * c - a * n) * s); }
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const lo = ax ? -x0 : -z0, hi = ax ? x1 : z1, off = 0.3 + (nx > 0 ? -x0 : nx < 0 ? x1 : nz > 0 ? -z0 : z1);
    for (let t = lo + 0.3; t <= len - hi - 0.3 + 1e-6; t += 0.25) {
      const px = wx + ax * t + nx * off, pz = wz + az * t + nz * off, B = [px + x0, pz + z0, px + x1, pz + z1];
      const sc = Math.hypot(px - x, pz - z); if (sc >= bs) continue;
      if (r.doors.some(d => d.x + d.w / 2 + 1.6 > B[0] && d.x - d.w / 2 - 1.6 < B[2] && d.z + d.d / 2 + 1.6 > B[1] && d.z - d.d / 2 - 1.6 < B[3])) continue;
      if (L.blocks.some(b => b.x0 < B[2] && b.x1 > B[0] && b.z0 < B[3] && b.z1 > B[1])) continue;
      if ([[B[0], B[1]], [B[2], B[1]], [B[0], B[3]], [B[2], B[3]], [px, pz]].some(([a, b]) => L.at(a, b) !== r.i)) continue;
      bs = sc; best = { x: px, z: pz, yaw };
    }
  }
  return best;
}

const KINDS = { rooms: indoor, house, open, street, spiral, halls, maze, run, abyss, arena };

export function buildLevel(spec, key = 'x') {
  const o = typeof spec === 'string' ? { kind: spec } : spec, seed = hash(o.seed || key);
  const L = KINDS[o.kind || 'rooms'](o, seed);
  L.spec = o;
  // set dressing supplied by the scene: [prop, anchor, dx, dz, yawDeg, opts]
  for (let [name, at, dx = 0, dz = 0, yaw = 0, po = {}] of o.props || []) {
    const a = anchor(L, at); let x = a.x + dx, z = a.z + dz;
    if (po.aside !== undefined && a.room) { const q = aside(L, a.room, name, x, z, po.s || 1, po.aside); if (q) { x = q.x; z = q.z; yaw = q.yaw * 180 / PI; } }
    for (const q of L.pits || []) { const d = Math.hypot(x - q.x, z - q.z); if (d < q.r + 2.5) { const k = (q.r + 3) / (d || 1); x = q.x + (x - q.x) * k; z = q.z + (z - q.z) * k; } }
    if (po.light) { L.light(x, L.floor(x, z) + (po.ly || 2), z, LIGHTS[po.light] || po.light, po.lr || 10, po.lk || 1.5, { flicker: po.fx === 'fire' }); }
    if (po.fx) L.fx.push({ k: po.fx, x, y: L.floor(x, z) + (po.fy || 0.3), z, s: po.fs || 1 });
    if (!name) continue;
    if (name === 'pit') { if (!L.great) digPit(L, a, po.s || 1); continue; }
    // scene props win over generated ones
    const S = size(name), rad = Math.max(S.w, S.d) * (po.s || 1) / 2;
    if (!po.keep && rad < 12) { L.props = L.props.filter(p => { if (p.placed || p.backdrop || Math.hypot(p.x - x, p.z - z) > rad + 0.8 || p.y > L.floor(x, z) + 2.5) return true; if (p.box) L.blocks.splice(L.blocks.indexOf(p.box), 1); return false; }); }
    const p = L.prop(name, x, z, yaw * PI / 180, { abs: L.at(x, z) < 0, ...po, extra: { placed: true, ...(po.extra || {}) } });
    p.placed = true;
    if (name === 'campfire' || name === 'firepit') { L.fx.push({ k: 'fire', x, y: p.y + 0.2, z, s: 1 }); L.light(x, p.y + 1.2, z, LIGHTS.CANDLE, 12, 2, { flicker: 1 }); }
    if (name === 'candles' || name === 'candle') L.light(x, p.y + 0.8, z, LIGHTS.CANDLE, 6, 1, { flicker: 1 });
    if (name === 'halogen') L.light(x, p.y + 2.2, z, [1, 0.95, 0.85], 16, 2.2);
    if (name === 'flare') L.light(x, p.y + 0.8, z, LIGHTS.RED, 10, 2, { flicker: 1 });
  }
  for (const k of o.nowin || []) L.named[k].nowin = true;
  for (const r of L.rooms) if (!r.out) windows(L, r);
  for (const [at, dx, dz, w] of o.vista || []) { // nothing grows across the view
    const a = anchor(L, at), b = { x: a.x + dx, z: a.z + dz };
    L.props = L.props.filter(p => { if (p.placed || p.cover || segD(p.x, p.z, a, b) > w) return true; if (p.box) L.blocks.splice(L.blocks.indexOf(p.box), 1); return false; });
  }
  // pictures a scene calls for find a wall of their own
  const hung = [];
  for (const p of L.props) if (p.placed && HUNG.has(p.name)) {
    const r = L.roomAt(p.x, p.z) || L.rooms.find(r => !r.out && !r.isDoor && p.x > r.x0 - 1.5 && p.x < r.x1 + 1.5 && p.z > r.z0 - 1.5 && p.z < r.z1 + 1.5);
    if (!r || r.out) { if (r?.out) p.stand = true; continue; }
    const S = size(p.name), w = wallSpot(L, r, p.x, p.z, Math.min(S.w * p.s / 2, Math.min(r.w, r.d) / 2 - 1), { taken: hung, over: true }); if (!w) continue;
    hung.push(w); const up = Math.max(0, Math.min(p.y - r.y, r.h - 0.25 - S.top * p.s));
    Object.assign(p, { x: w.x + w.nx * 0.05, z: w.z + w.nz * 0.05, y: r.y + up, yaw: w.yaw, wallMounted: true });
    L.keep.push({ x: w.x + w.nx * 0.3, z: w.z + w.nz * 0.3, r: w.half * 0.8 });
  }
  for (const r of L.rooms) if (!r.out && !r.isDoor) furnish(L, r);
  // no two neighbours alike
  let nth = seed % 7;
  for (const p of L.props) if (!p.placed && (p.name === 'painting' || p.name === 'photos')) { nth++; p.name = p.name === 'photos' ? (nth % 2 ? 'photos2' : 'photos') : ['painting', 'painting2', 'painting3', 'painting4'][nth % 4]; }
  // Casements nobody climbs through become plain windows. Sealing them late leaves the furniture where it was.
  for (const d of L.links.filter(d => d.seal)) {
    const c = L.rooms[d.room], r = L.rooms[d.b], nx = d.x < r.cx ? -1 : 1, x = nx < 0 ? r.x0 : r.x1;
    L.carve(c, c.x0, c.z0, c.w, c.d, false);
    L.links.splice(L.links.indexOf(d), 1); for (const q of [L.rooms[d.a], r]) q.doors.splice(q.doors.indexOf(d), 1);
    const hidden = L.props.some(p => Math.abs(p.x - x) < 1.2 && Math.abs(p.z - d.z) < 1.3 + size(p.name).w * p.s / 2 && (p.wallMounted || (p.box && p.box.top > 1.3)));
    if (!r.nowin && !hidden) r.wins.push({ x, z: d.z, nx, nz: 0, kind: true });
  }
  L.bake();
  const s0 = L.path[0], st = L.nearestFree(s0.x, s0.z, 0.5);
  L.connect(st.x, st.z);
  // drop generated clutter that seals off part of the route
  const lost = [...L.path, ...L.sides, ...Object.values(L.spots)].filter(p => { if (o.shut && L.roomAt(p.x, p.z)?.out) return false; const q = L.nearestFree(p.x, p.z, 0.3); return Math.hypot(q.x - p.x, q.z - p.z) > 4; });
  if (lost.length) {
    L.props = L.props.filter(p => p.placed || !p.box); L.blocks = L.blocks.filter(b => b.fixed || L.props.some(p => p.box === b));
    L.bake(); L.comp = null; L.connect(st.x, st.z); L.pruned = true;
  }
  for (const p of [...L.path, ...L.sides]) Object.assign(p, L.nearestFree(p.x, p.z, 0.5));
  L.start = { x: L.path[0].x, z: L.path[0].z };
  const nx = L.path[1] || { x: st.x, z: st.z - 1 };
  const pth = L.findPath(st.x, st.z, nx.x, nx.z)?.[0] || nx;
  L.start.yaw = Math.atan2(pth.x - st.x, pth.z - st.z);
  return L;
}

// anchor: index on the path, 'end', 's0' (side), or a named spot
export function anchor(L, at) {
  if (at && typeof at === 'object') return at.x !== undefined ? at : { x: anchor(L, at[0]).x + at[1], z: anchor(L, at[0]).z + at[2] };
  if (typeof at === 'number') return L.path[clamp(at < 0 ? L.path.length + at : at, 0, L.path.length - 1)];
  if (at === 'end') return L.path[L.path.length - 1];
  if (at === 'start') return L.path[0];
  if (/^s\d$/.test(at)) return L.sides[+at[1] % Math.max(1, L.sides.length)] || L.path[Math.min(L.path.length - 1, 1 + +at[1])];
  if (L.spots[at]) return L.spots[at];
  throw new Error('unknown anchor ' + at);
}
