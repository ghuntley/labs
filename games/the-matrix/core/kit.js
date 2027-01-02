// Helpers for describing set collision. All sizes in metres.
// Walls around an interior whose floor spans x0..x1, z0..z1.
// gaps: [{side:'n'|'s'|'e'|'w', at, w, h}] where n = -Z, s = +Z, e = +X, w = -X; `at` is the centre along that wall.
export function room(x0, z0, x1, z1, h = 3, o = {}) {
  const y = o.y || 0, t = o.t || 0.2, mat = o.mat || 'plaster', out = [];
  const side = (s, a0, a1, fixed, alongX) => {
    const gaps = (o.gaps || []).filter(g => g.side === s).sort((p, q) => p.at - q.at);
    const seg = (a, b, ya, yb) => { if (b - a < 0.01 || yb - ya < 0.01) return; out.push(alongX ? { min: [a, ya, fixed - t / 2], max: [b, yb, fixed + t / 2], mat, wall: s } : { min: [fixed - t / 2, ya, a], max: [fixed + t / 2, yb, b], mat, wall: s }); };
    let a = a0;
    for (const g of gaps) { const w = (g.w || 1.2) / 2; seg(a, g.at - w, y, y + h); seg(g.at - w, g.at + w, y + (g.h || 2.3), y + h); if (g.sill) seg(g.at - w, g.at + w, y, y + g.sill); a = g.at + w; }
    seg(a, a1, y, y + h);
  };
  if (!o.skip?.includes('n')) side('n', x0, x1, z0 - t / 2, true);
  if (!o.skip?.includes('s')) side('s', x0, x1, z1 + t / 2, true);
  if (!o.skip?.includes('w')) side('w', z0, z1, x0 - t / 2, false);
  if (!o.skip?.includes('e')) side('e', z0, z1, x1 + t / 2, false);
  if (o.ceiling !== false) out.push({ min: [x0, y + h, z0], max: [x1, y + h + t, z1], mat, tag: 'ceiling' });
  if (o.floor) out.push({ min: [x0, y - t, z0], max: [x1, y, z1], mat: o.floorMat || 'concrete', tag: 'floor' });
  return out;
}
// A solid block standing on y.
export const block = (x, z, sx, sy, sz, o = {}) => ({ box: [x, (o.y || 0) + sy / 2, z, sx, sy, sz], ...o });
export const pillar = (x, z, r, h, o = {}) => ({ cyl: [x, o.y || 0, z, r, h], ...o });
export const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2; // yaws facing -Z, +Z, +X, -X
