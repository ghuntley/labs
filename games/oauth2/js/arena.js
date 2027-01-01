// The plaza in world units: x to the right, y toward the viewer.
//
//   CLIENT HALL ═══════ back channel: sealed tube on the sea wall ═══ AUTH SERVER
//   [callbacks]  ~~~~~~~~ front channel: the open promenade ~~~~~~~~  [/authorize]
//   ~~~ gap ~~~~ flower beds ~~~~ gap ~~~~ flower beds ~~~~ gap ~~~~
//   café terrace              resource garden: four vaults

export const W = 1600, H = 900;
export const FLOOR = { x0: 70, x1: 1530, y0: 300, y1: 850 };

// One registered redirect URI per valet on the client hall.
export const DOORS = [150, 256, 362, 468].map(x => ({ x, y: 318 }));
export const GATE = { x: 1370, y: 322 };    // /authorize
export const EXIT = { x: 1330, y: 392 };    // where the 302 sets you down
export const HATCH = { x: 1150, y: 236 };   // /token: a port on the server's flank
export const THIEF_HATCH = { x: 1150, y: 326 };
export const TUBE_Y = 236;
// The sealed tube: up inside the hall, along the sea wall, into /token.
export const conduit = door => [{ x: door.x, y: 290 }, { x: door.x, y: TUBE_Y }, { x: HATCH.x, y: TUBE_Y }];

// Flower beds between promenade and garden.
export const DIV_Y = 478;
export const WALLS = [[470, 700], [930, 1160]].map(([x0, x1]) => ({ x0, x1, y0: DIV_Y - 12, y1: DIV_Y + 12 }));
export const GAPS = [300, 815, 1330];
const GAPW = [[90, 450], [720, 910], [1180, 1510]];

export const VAULTS = [{ x: 610, y: 650 }, { x: 880, y: 742 }, { x: 1150, y: 650 }, { x: 1385, y: 735 }];
export const VAULT_R = 42;

// Owners waiting with errands by the café.
export const SPOTS = [{ x: 290, y: 585 }, { x: 165, y: 690 }, { x: 320, y: 770 }, { x: 395, y: 665 }, { x: 190, y: 815 }, { x: 180, y: 575 }, { x: 420, y: 815 }];
export const VIP_SPOTS = [{ x: 815, y: 580 }, { x: 1010, y: 800 }, { x: 700, y: 810 }];

export const POSTS = [{ x: 730, y: 396, r: 26 }, { x: 1010, y: 396, r: 26 }];
export const SOLIDS = [...POSTS, ...VAULTS.map(v => ({ ...v, r: VAULT_R }))];

export const DENS_N = [{ x: 610, y: 318 }, { x: 855, y: 318 }, { x: 1130, y: 452 }, { x: 600, y: 452 }, { x: 860, y: 455 }];
export const DENS_S = [{ x: 1510, y: 560 }, { x: 1020, y: 840 }, { x: 520, y: 840 }, { x: 1280, y: 840 }, { x: 1040, y: 520 }, { x: 760, y: 520 }];
export const SPAWNS = [0, 1, 2, 3].map(i => ({ x: 400 + (i % 2) * 60, y: 400 + i * 50 - (i > 1 ? 20 : 0) }));

export function collide(p, r) {
  let hit = false;
  if (p.x < FLOOR.x0 + r) { p.x = FLOOR.x0 + r; hit = true; }
  if (p.x > FLOOR.x1 - r) { p.x = FLOOR.x1 - r; hit = true; }
  if (p.y < FLOOR.y0 + r) { p.y = FLOOR.y0 + r; hit = true; }
  if (p.y > FLOOR.y1 - r) { p.y = FLOOR.y1 - r; hit = true; }
  for (const w of WALLS) {
    const cx = Math.max(w.x0, Math.min(w.x1, p.x)), cy = Math.max(w.y0, Math.min(w.y1, p.y));
    let dx = p.x - cx, dy = p.y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 >= r * r) continue;
    hit = true;
    if (d2 > 1e-6) { const d = Math.sqrt(d2); p.x = cx + (dx / d) * r; p.y = cy + (dy / d) * r; }
    else { p.y = p.y < DIV_Y ? w.y0 - r : w.y1 + r; }
  }
  for (const s of SOLIDS) {
    const dx = p.x - s.x, dy = p.y - s.y, m = s.r + r, d2 = dx * dx + dy * dy;
    if (d2 >= m * m) continue;
    const d = Math.sqrt(d2) || 1;
    p.x = s.x + (dx / d) * m; p.y = s.y + (dy / d) * m; hit = true;
  }
  return hit;
}

export const blocked = (x, y, r = 20) => { const p = { x, y }; return collide(p, r); };

// Next point to steer toward on the way from a to b.
export function route(ax, ay, bx, by) {
  const na = ay < DIV_Y, nb = by < DIV_Y;
  let tx = bx, ty = by;
  if (na !== nb) {
    // Straight through if the line clears every bed.
    const cx = ax + ((bx - ax) * (DIV_Y - ay)) / (by - ay);
    if (!GAPW.some(([a, b]) => cx > a + 10 && cx < b - 10)) {
      let best = 0, cost = Infinity;
      for (const [a, b] of GAPW) {
        const gx = Math.max(a + 40, Math.min(b - 40, cx));
        const c = Math.hypot(gx - ax, DIV_Y - ay) + Math.hypot(gx - bx, DIV_Y - by);
        if (c < cost) { cost = c; best = gx; }
      }
      const side = na ? -1 : 1;
      if (Math.abs(ax - best) < 36) { tx = best; ty = DIV_Y - side * 50; }
      else { tx = best; ty = DIV_Y + side * 44; }
    }
  }
  // Slide around a solid in the way.
  const dx = tx - ax, dy = ty - ay, len = Math.hypot(dx, dy) || 1;
  for (const s of SOLIDS) {
    const t = ((s.x - ax) * dx + (s.y - ay) * dy) / (len * len);
    if (t <= 0 || t >= 1) continue;
    const px = ax + dx * t - s.x, py = ay + dy * t - s.y, d = Math.hypot(px, py), m = s.r + 30;
    if (d < m && t * len < 260) {
      let nx = px / (d || 1), ny = py / (d || 1);
      if (d < 1) { nx = -dy / len; ny = dx / len; }
      return { x: s.x + nx * (m + 26) + (dx / len) * 30, y: s.y + ny * (m + 26) + (dy / len) * 30 };
    }
  }
  return { x: tx, y: ty };
}

export function pathLength(path) {
  let n = 0;
  for (let i = 1; i < path.length; i++) n += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
  return n;
}
export function along(path, u) {
  let left = Math.max(0, Math.min(1, u)) * pathLength(path);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], l = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= l || i === path.length - 1) { const t = l ? Math.min(1, left / l) : 0; return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; }
    left -= l;
  }
  return { ...path[0] };
}
