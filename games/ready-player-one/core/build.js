// Reusable set pieces for zone layouts.
export const PI = Math.PI, N = PI, S = 0, E = PI / 2, W = -PI / 2;
export const face = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
export const tint = (a, b, c) => ({ 1: a || '#808080', 2: b || a || '#808080', 3: c || '#40c0ff' });
export const CARC = ['#8a1c1c', '#1c3a6a', '#c8c0b0', '#2a2a2c', '#5a6a50', '#a08040', '#6a6e74', '#4a2a1a'];
export const ARC = ['#c02020', '#2040c0', '#e0a010', '#8020a0', '#108a50', '#e05010', '#10a0b0'];
export const arcTint = R => tint(R.pick(ARC), R.pick(ARC));

/** Row of arcade cabinets along a wall. */
export function arcades(L, x, z, n, a, gap = 0.8) {
  for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * gap; L.prop(i % 7 === 5 ? 'pinball' : 'arcade', x + Math.cos(a) * o, z - Math.sin(a) * o, { a, tint: arcTint(L.rand) }); }
}
export function ring(n, r, fn, a0 = 0) { for (let i = 0; i < n; i++) { const a = a0 + i / n * PI * 2; fn(Math.sin(a) * r, Math.cos(a) * r, a, i); } }
export function posters(L, list, x, y, z, a, gap = 1.6) {
  list.forEach((t, i) => { const o = (i - (list.length - 1) / 2) * gap; L.sign(t, x + Math.cos(a) * o, y, z - Math.sin(a) * o, { a, w: 0.9, h: 1.3, art: 'poster', c: ARC[(i * 3 + t.length) % ARC.length], glow: 0 }); });
}
export function forest(L, n, kinds, o = {}) {
  L.scatter(n, (x, z, R) => L.tree(R.pick(kinds), x, z, R.range(o.s0 || 0.8, o.s1 || 1.4)), o);
}
export function rocks(L, n, o = {}) { L.scatter(n, (x, z, R) => L.rock(x, z, R.range(o.s0 || 0.6, o.s1 || 2.5), o), o); }
export function lights(L, x, z, w, d, y, c = '#ffd8a8', i = 14, step = 8) {
  const nx = Math.max(1, Math.round(w / step)), nz = Math.max(1, Math.round(d / step));
  for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) L.lamp(x - w / 2 + (a + 0.5) * w / nx, y, z - d / 2 + (b + 0.5) * d / nz, c, i, step * 1.8);
}
export function ceilingLights(L, x, z, w, d, h, c = [3, 2.8, 2.4], step = 6) {
  const nx = Math.max(1, Math.round(w / step)), nz = Math.max(1, Math.round(d / step));
  for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) L.box('glow', x - w / 2 + (a + 0.5) * w / nx, z - d / 2 + (b + 0.5) * d / nz, 1.6, 0.05, 0.6, { y: h - 0.06, c, solid: false });
}
export function pillars(L, x, z, w, d, h, nx, nz, mat = 'castle', r = 0.6) {
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const px = x - w / 2 + i * w / Math.max(1, nx - 1), pz = z - d / 2 + j * d / Math.max(1, nz - 1);
    L.add('pillar', { x: px, y: 0, z: pz, r, h, mat }); L.post(px, pz, r, 0, h);
  }
}
export function street(L, x0, z0, x1, z1, w = 10, mat = 'asphalt', cross = 0) {
  const len = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(x1 - x0, z1 - z0);
  L.add('road', { x: (x0 + x1) / 2, z: (z0 + z1) / 2, y: L.y((x0 + x1) / 2, (z0 + z1) / 2), w, d: len, a, mat, cross });
  L.path([[x0, z0], [x1, z1]], w + 4, mat);
}
export function lampsAlong(L, x0, z0, x1, z1, off, step = 24, kind = 'streetlamp', c = '#ffd0a0') {
  const len = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / len, dz = (z1 - z0) / len;
  for (let t = step / 2, i = 0; t < len; t += step, i++) {
    const s = i % 2 ? 1 : -1, x = x0 + dx * t - dz * off * s, z = z0 + dz * t + dx * off * s, a = face(x, z, x0 + dx * t, z0 + dz * t), y = L.y(x, z);
    L.prop(kind, x, z, { a, solid: 'post', r: 0.2 });
    if (kind === 'streetlamp') L.lamp(x + Math.sin(a) * 1.4, y + 5.4, z + Math.cos(a) * 1.4, c, 40, 22); else L.lamp(x, y + 3.4, z, c, 18, 14);
  }
}
export function cars(L, n, x0, z0, x1, z1, kinds = ['sedan', 'muscle', 'hatch', 'pickup']) {
  const a = Math.atan2(x1 - x0, z1 - z0);
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; L.prop(L.rand.pick(kinds), x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, { a: a + (i % 2 ? PI : 0), tint: tint(L.rand.pick(CARC)) }); }
}
export function skyline(L, n, r0, r1, o = {}) {
  L.scatter(n, (x, z, R) => { const w = R.range(o.w0 || 14, o.w1 || 30); L.tower(x, z, w, w * R.range(0.7, 1.3), R.range(o.h0 || 40, o.h1 || 160), { style: o.style || R.pick(['glass', 'glass', 'office']), glow: o.glow && R.pick(o.glow), solid: false, y: o.y ?? -5, c: o.c }); }, { r0, r1, any: true, if: o.if });
}
export function cityGrid(L, n, block, road, o = {}) {
  const half = n * (block + road) / 2;
  for (let i = 0; i <= n; i++) { const t = -half + i * (block + road); street(L, t, -half, t, half, road, o.mat, block + road); street(L, -half, t, half, t, road, o.mat, block + road); }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = -half + (i + 0.5) * (block + road), z = -half + (j + 0.5) * (block + road);
    L.box(o.walk || 'paving', x, z, block, 0.15, block, { y: 0, solid: false });
    if (o.skip?.(i, j, x, z)) continue;
    const R = L.rand;
    if (R() < 0.5) L.tower(x, z, block - 6, block - 6, R.range(o.h0 || 20, o.h1 || 90), { y: 0, style: R.pick(o.styles || ['glass', 'office']), glow: o.glow && R.pick(o.glow) });
    else for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) L.tower(x + u * block / 4, z + v * block / 4, block / 2 - 4, block / 2 - 4, R.range((o.h0 || 20) * 0.6, (o.h1 || 90) * 0.7), { y: 0, style: R.pick(o.styles || ['glass', 'office', 'brick']), glow: o.glow && R.pick(o.glow) });
  }
  return half;
}
export function stack(L, x, z, n, a = 0) {
  const R = L.rand; let y = L.y(x, z) - 0.2; const y0 = y;
  const cols = ['#b8b0a0', '#8a9aa0', '#a89880', '#7a8a70', '#c0b8a8', '#907868', '#6a7888'];
  for (let i = 0; i < n; i++) {
    const k = R(), ox = R.range(-0.8, 0.8), oz = R.range(-0.5, 0.5), aa = a + R.range(-0.12, 0.12) + (i % 2 && R() < 0.3 ? PI / 2 : 0);
    const px = x + ox, pz = z + oz;
    if (k < 0.6) { L.prop('trailer', px, pz, { y, a: aa, solid: false, tint: tint(R.pick(cols), R.pick(['#6a4a30', '#3a5a7a', '#7a2a20', '#4a6a4a'])) }); y += 3.4; }
    else if (k < 0.85) { for (const s of [-1, 1]) L.prop('container', px + Math.sin(aa) * s * 1.3 + Math.cos(aa) * s * 2, pz + Math.cos(aa) * s * 1.3 - Math.sin(aa) * s * 2, { y, a: aa, solid: false, tint: tint(R.pick(['#7a3020', '#2a4a6a', '#4a6a3a', '#8a6a20'])) }); y += 2.9; }
    else { L.prop(R() < 0.5 ? 'airstream' : 'rv', px, pz, { y, a: aa + PI / 2, solid: false, tint: tint('#7a4a2a', '#c09050') }); y += 3.4; }
  }
  L.add('scaffold', { x, y: y0, z, w: 13, d: 6, h: y - y0, a });
  L.solid(x, z, 12, 4.6, y0, y, a);
  L.keep.push({ x, z, r: 8 });
  return y;
}
export function camp(L, x, z, n = 5, c = '#8a3020') {
  L.prop('campfire', x, z, { solid: false }); L.fire(x, L.y(x, z) + 0.3, z, 1.2);
  ring(n, 9, (dx, dz, a) => L.prop('tent', x + dx, z + dz, { a: a + PI, tint: tint(c, '#c0a040') }), L.rand() * 3);
  L.prop('crate', x + 4, z + 3, { a: 0.4 }); L.prop('keg', x + 5, z + 2); L.prop('weaponrack', x - 4, z - 3, { a: 0.8 });
  L.clear(x, z, 13);
}
export function portal(L, to, x, z, a, label, c = '#40c0ff', o = {}) {
  const y = L.y(x, z, o.y);
  L.prop('portal', x, z, { a, y, tint: tint(c, c, c), solid: false });
  L.emit('portal', x, y + 3, z, { a, c, r: 2.3 }); L.lamp(x, y + 3, z, c, 25, 14);
  return L.exit(to, x, z, a, { label, kind: 'portal', y, ...o });
}
export function door(L, to, x, z, a, label, o = {}) {
  const y = L.y(x, z, o.y);
  if (o.model !== null) L.prop(o.model || 'door', x, z, { a, y, tint: tint(o.c || '#5a3a20', '#5a3a20', '#40c0ff'), solid: false });
  return L.exit(to, x + Math.sin(a) * 0.8, z + Math.cos(a) * 0.8, a, { label, y, ...o });
}
export function telepad(L, x, z) { const y = L.y(x, z); L.prop('telepad', x, z, { y, tint: tint('#40c0ff', 0, '#40c0ff'), solid: false }); L.emit('motes', x, y + 0.3, z, { c: 'cyan', r: 1.2 }); return L.exit('*map', x, z, 0, { label: 'Teleport terminal', kind: 'map', y }); }
export function board(L, x, z, a = 0) { const y = L.y(x, z); L.prop('scoreboard', x, z, { a, y }); L.sign('', x + Math.sin(a) * 0.17, y + 3.6, z + Math.cos(a) * 0.17, { a, w: 5, h: 3.1, art: 'board' }); L.exit('*board', x + Math.sin(a) * 1.5, z + Math.cos(a) * 1.5, a, { label: 'The Scoreboard', kind: 'board', y }); L.clear(x, z, 5); }
export function vendor(L, x, z, a = 0, who = 'merchant') { L.prop('stall', x, z, { a, tint: tint('#a02020', '#e0d0b0') }); L.npc(who, x - Math.sin(a) * 0.3, z - Math.cos(a) * 0.3, a, { shop: 1, name: 'Quartermaster' }); L.clear(x, z, 4); }
export function kiosk(L, x, z, a = 0) { L.prop('vending', x, z, { a, tint: tint('#204080') }); L.exit('*shop', x + Math.sin(a) * 1.2, z + Math.cos(a) * 1.2, a, { label: 'Supply kiosk', kind: 'shop' }); }
export function cabinet(L, game, x, z, a, label, m = 'arcade', c) { L.prop(m, x, z, { a, tint: c ? tint(c, '#f0c020') : arcTint(L.rand) }); L.exit('*' + game, x + Math.sin(a) * 1.1, z + Math.cos(a) * 1.1, a, { label: 'Play ' + label, kind: 'game' }); }
/** The three-dragon fountain, with water running. */
export function fountain(L, x, z, s = 1, a = 0) {
  const y = L.y(x, z); L.prop('fountain', x, z, { s, a, y, solid: 'post', r: 4 * s }); L.emit('fountain', x, y, z, { s, a });
}
/** A curtained window on an inside wall. (x, z) lies on the wall face; a points into the room. */
export function casement(L, x, z, a, o = {}) { L.add('casement', { x, y: o.y ?? 1.1, z, a, ...o }); }
/** A hanging lamp whose cord reaches the ceiling at h. */
export function hang(L, m, x, z, h, drop = 0, s = 1, c) {
  if (drop > 0) L.cyl('darkmetal', x, z, 0.02 * s, drop, { y: h - drop, solid: false, seg: 5 });
  L.prop(m, x, z, { y: h - drop, s, solid: false, tint: c && tint(c) });
}
/** A free-standing screen on legs. */
export function screen(L, text, x, y, z, o = {}) { L.add('screen', { x, y, z, a: o.a || 0, w: o.w, h: o.h }); L.sign(text, x, y, z, o); }
