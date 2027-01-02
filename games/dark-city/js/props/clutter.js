// What lies about on the floor of each kind of place, and where it falls.
import { rng, clamp } from '../core/util.js';
import { TUNE } from './tuning.js';

// [id, weight, radius in metres, 'edge' to hug the walls]
export const THEMES = {
  hotel: [['c:newspaper', 3, .25], ['c:butts', 3, .15], ['c:shoes', 2, .2, 'edge'], ['c:bottleDown', 2, .18], ['c:towel', 2, .3], ['c:case', 1, .4, 'edge'], ['c:tray', 1, .3, 'edge'], ['c:hatbox', 1, .25, 'edge'], ['c:scraps', 2, .2], ['c:glass', 1, .08]],
  home: [['c:newspaper', 3, .25], ['c:shoes', 3, .2, 'edge'], ['c:bookpile', 3, .2, 'edge'], ['c:basket', 1, .3, 'edge'], ['c:toys', 1, .25], ['c:rugscrap', 1, .4], ['c:clothes', 2, .3], ['c:bottleUp', 1, .08, 'edge'], ['c:firewood', 1, .3, 'edge'], ['c:scraps', 1, .2]],
  office: [['c:paperball', 5, .12], ['c:sheets', 5, .25], ['c:wastebin', 2, .2, 'edge'], ['c:bookpile', 2, .2, 'edge'], ['c:filebox', 3, .28, 'edge'], ['c:butts', 1, .15], ['c:briefcase', 1, .25, 'edge'], ['c:cupDown', 1, .1]],
  police: [['c:sheets', 5, .25], ['c:paperball', 4, .12], ['c:butts', 4, .15], ['c:filebox', 3, .28, 'edge'], ['c:folders', 3, .25], ['c:wastebin', 2, .2, 'edge'], ['c:cupDown', 2, .1], ['c:newspaper', 1, .25]],
  bar: [['c:bottleDown', 4, .18], ['c:bottleUp', 3, .08, 'edge'], ['c:butts', 5, .15], ['c:glass', 3, .08], ['c:shards', 2, .2], ['c:keg', 1, .3, 'edge'], ['c:bottlecrate', 2, .3, 'edge'], ['c:cards', 1, .2], ['c:scraps', 2, .2]],
  alley: [['c:trashbag', 2, .35, 'edge'], ['c:newspaper', 4, .25], ['c:bottleDown', 3, .18], ['c:tin', 4, .1], ['c:planks', 2, .5, 'edge'], ['c:smallcrate', 2, .3, 'edge'], ['c:rubble', 2, .35], ['c:butts', 3, .15], ['c:cardboard', 2, .35, 'edge'], ['c:shards', 2, .2], ['c:pallet', 1, .55, 'edge']],
  lab: [['c:sheets', 4, .25], ['c:vialspill', 4, .2], ['c:shards', 3, .2], ['c:flask', 2, .12, 'edge'], ['c:cable', 3, .4], ['c:bookpile', 2, .2, 'edge'], ['c:jars', 2, .2, 'edge'], ['c:smallcrate', 1, .3, 'edge'], ['c:coil', 1, .2]],
  bath: [['c:towel', 5, .3], ['c:soap', 3, .08], ['c:slippers', 3, .2], ['c:puddle', 4, .35], ['c:bucket', 1, .2, 'edge'], ['c:towelstack', 2, .25, 'edge'], ['c:mat', 1, .4]],
  derelict: [['c:rubble', 6, .3], ['c:planks', 4, .5], ['c:sheets', 3, .25], ['c:newspaper', 3, .25], ['c:plaster', 5, .3], ['c:tin', 2, .1], ['c:chairDown', 1, .5], ['c:mattress', 1, .8, 'edge'], ['c:bottleDown', 2, .18], ['c:shards', 3, .2], ['c:bricks', 3, .3, 'edge']],
  underworld: [['c:cogs', 5, .25], ['c:cable', 4, .4], ['c:vialspill', 3, .2], ['c:scrapmetal', 4, .3], ['c:conduit', 2, .4, 'edge'], ['c:canister', 2, .2, 'edge'], ['c:bolts', 4, .15]],
};

function blocked(avoid, x, z, r, y) {
  for (const a of avoid) {
    if (typeof a === 'function') { if (a(x, z, r)) return true; continue; }
    if (Array.isArray(a)) {
      if (a.length >= 4) { if (x > Math.min(a[0], a[2]) - r && x < Math.max(a[0], a[2]) + r && z > Math.min(a[1], a[3]) - r && z < Math.max(a[1], a[3]) + r) return true; }
      else if (Math.hypot(x - a[0], z - a[1]) < (a[2] ?? 0.5) + r) return true;
    } else if (a && a.hw !== undefined) { // a collider of core/world.js
      if (a.on === false || (y != null && (a.y1 < y + 0.05 || a.y0 > y + 0.6))) continue;
      const c = Math.cos(a.yaw || 0), s = Math.sin(a.yaw || 0), dx = x - a.x, dz = z - a.z;
      if (Math.abs(dx * c - dz * s) < a.hw + r && Math.abs(dx * s + dz * c) < a.hd + r) return true;
    } else if (a) {
      const p = a.pos || [a.x, 0, a.z];
      if (a.w && a.d) { if (Math.abs(x - p[0]) < a.w / 2 + r && Math.abs(z - p[2]) < a.d / 2 + r) return true; }
      else if (Math.hypot(x - p[0], z - p[2]) < (a.r ?? a.radius ?? 0.5) + r) return true;
    }
  }
  return false;
}

// Pure placement, so that it can be checked without a renderer.
export function scatter(theme, area, o = {}, has = () => true) {
  let [x0, z0, x1, z1] = Array.isArray(area) ? area : area?.min ? [area.min.x, area.min.z, area.max.x, area.max.z] : [-2, -2, 2, 2];
  if (x0 > x1) [x0, x1] = [x1, x0]; if (z0 > z1) [z0, z1] = [z1, z0];
  const set = (o.items ? o.items.map(i => (Array.isArray(i) ? i : [i, 1, 0.25])) : THEMES[theme] || THEMES.home)
    .map(([id, w, r, e]) => [has('c:' + id) ? 'c:' + id : id, w, r, e]).filter(e => has(e[0]));
  if (!set.length) return [];
  const r = rng(o.seed ?? theme), W = x1 - x0, D = z1 - z0, y = o.y ?? 0;
  const avoid = !o.avoid ? [] : o.avoid.solids ? o.avoid.solids : Array.isArray(o.avoid) && typeof o.avoid[0] !== 'number' ? o.avoid : [o.avoid];
  const count = Math.round(o.count ?? Math.min(TUNE.clutterMax, W * D * TUNE.clutterPerM2 * (o.density ?? 1)) * (o.quality ?? 1));
  const total = set.reduce((s, e) => s + e[1], 0), out = [], seen = {};
  const bias = o.edges ?? TUNE.clutterEdgeBias;
  for (let i = 0, tries = 0; i < count && tries < count * 12; tries++) {
    let pick = r() * total, e = set[0];
    for (const c of set) { pick -= c[1]; if (pick <= 0) { e = c; break; } }
    const [id, , rad, edge] = e, s = 1 + (r() * 2 - 1) * TUNE.clutterScaleJitter, R = Math.min(rad * s, W / 2, D / 2);
    let x = r.range(x0 + R, x1 - R), z = r.range(z0 + R, z1 - R), ry = r() * Math.PI * 2;
    if (edge || r() < bias) {
      const side = r.int(0, 3), off = R + (edge ? r() * 0.1 : r() ** 2 * TUNE.clutterEdgeM);
      if (side === 0) z = z0 + off; else if (side === 1) z = z1 - off; else if (side === 2) x = x0 + off; else x = x1 - off;
      x = clamp(x, x0 + R, x1 - R); z = clamp(z, z0 + R, z1 - R);
      if (edge) ry = [0, Math.PI, Math.PI / 2, -Math.PI / 2][side] + (r() - 0.5) * 0.5;
    }
    if (blocked(avoid, x, z, R, o.floor ?? o.y) || out.some(q => Math.hypot(q.x - x, q.z - z) < (q.rad + R) * 0.8)) continue;
    // bulky things stay rare, since nobody collides with them
    if (!o.items && rad >= 0.3 && (seen[id] || 0) >= Math.max(1, Math.round(count / 12))) continue;
    seen[id] = (seen[id] || 0) + 1;
    out.push({ id, x, y: o.ground ? o.ground(x, z) : y, z, ry, s, rad: R, r: r(), k: 0.85 + r() * 0.25 });
    i++;
  }
  return out;
}
